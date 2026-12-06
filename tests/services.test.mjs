import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import '../assets/js/project-data.js';
import '../assets/js/search-core.js';

test('technology fallback finds known work and does not invent projects',()=>{
    const search=q=>globalThis.PortfolioSearch.search(globalThis.PortfolioProjects,q);
    assert.equal(search('C++ e redes')[0].id,'chat');
    assert.equal(search('Java')[0].id,'robocode');
    assert.equal(search('interfaces e Figma')[0].id,'hero');
    assert.deepEqual(search('banana receita bolo'),[]);
});

test('real SQLite API saves records across restarts, rejects reused tokens and keeps server files private',async()=>{
    const folder=await mkdtemp(join(tmpdir(),'portfolio-services-test-'));
    let processHandle;
    async function start(){
        processHandle=spawn(process.execPath,['server/index.js'],{cwd:resolve(import.meta.dirname,'..'),env:{...process.env,PORT:'0',PORTFOLIO_AI:'off',PORTFOLIO_DATA_DIR:folder},stdio:['ignore','pipe','pipe']});
        return await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(new Error('API startup timeout')),15000);
            processHandle.stdout.on('data',chunk=>{const match=String(chunk).match(/http:\/\/localhost:(\d+)/);if(match){clearTimeout(timer);resolve('http://127.0.0.1:'+match[1]);}});
            processHandle.once('exit',code=>{clearTimeout(timer);reject(new Error('API exited '+code));});
        });
    }
    async function stop(){if(processHandle&&!processHandle.killed){processHandle.kill();await once(processHandle,'exit');}}
    try{
        let base=await start();
        const post=(path,data)=>fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        assert.equal((await(await fetch(base+'/api/status')).json()).database,true);
        assert.equal((await fetch(base+'/server/data/portfolio.sqlite')).status,404);
        assert.equal((await fetch(base+'/assets/%2f../server/index.js')).status,404);
        assert.equal((await post('search',{query:'C++ e redes'})).status,200);
        assert.equal((await post('search',{query:'x'.repeat(201)})).status,400);
        const run=await(await post('runs',{game:'snake'})).json();
        assert.equal((await post('scores',{token:run.token,nickname:'<script>',score:0})).status,400);
        assert.equal((await post('scores',{token:run.token,nickname:'Tester',score:-5})).status,400);
        assert.equal((await post('scores',{token:run.token,nickname:'Tester',score:0})).status,201);
        assert.equal((await post('scores',{token:run.token,nickname:'Tester',score:0})).status,400);
        await stop();base=await start();
        const records=await(await fetch(base+'/api/leaderboard?game=snake')).json();
        assert.equal(records.entries.length,1);
        assert.equal(records.entries[0].nickname,'Tester');
        assert.equal(records.entries[0].score,0);
    }finally{await stop();await rm(folder,{recursive:true,force:true});}
});
