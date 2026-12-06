import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../cloudflare/worker.mjs';

// D1-compatible adapter executes the real migration and prepared SQL in SQLite.
function database(){
    const db=new DatabaseSync(':memory:');
    db.exec(readFileSync(new URL('../cloudflare/migrations/0001_records.sql',import.meta.url),'utf8'));
    function prepared(query,values=[]){return {
        bind(...args){return prepared(query,args);},
        async first(){return db.prepare(query).get(...values)||null;},
        async all(){return {results:db.prepare(query).all(...values)};},
        async run(){return {meta:{changes:db.prepare(query).run(...values).changes}};},
    };}
    return {raw:db,prepare:prepared,async batch(statements){db.exec('BEGIN');try{const result=[];for(const s of statements)result.push(await s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};
}
function setup(){
    const DB=database();let calls=0;
    const env={DB,PORTFOLIO_ORIGIN:'https://valencosilva.github.io',AI_DAILY_LIMIT:'200',AI:{async run(model,input){
        calls++;assert.equal(model,'@cf/baai/bge-m3');
        return {data:input.text.map(value=>value==='C++ e redes'||value.includes('TCP')?[1,0,0]:[0,1,0])};
    }}};
    const request=(path,data,origin=env.PORTFOLIO_ORIGIN)=>worker.fetch(new Request('https://portfolio.example/api/'+path,{method:data?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'127.0.0.1'},body:data?JSON.stringify(data):undefined}),env);
    return {env,request,get calls(){return calls;}};
}
test('Cloudflare semantic binding, persisted vectors and cache respect the daily budget',async()=>{
    const h=setup();try{
        const response=await h.request('search',{query:'C++ e redes'});const data=await response.json();
        assert.equal(response.headers.get('Access-Control-Allow-Origin'),'https://valencosilva.github.io');
        assert.equal(data.mode,'semantic');assert.equal(data.results[0].id,'chat');assert.equal(h.calls,1);
        assert.equal(h.env.DB.raw.prepare('SELECT count(*) n FROM embeddings').get().n,8);
        await h.request('search',{query:'C++ e redes'});assert.equal(h.calls,1,'cached search must not call AI');
        h.env.DB.raw.prepare('UPDATE daily_usage SET count=200').run();
        const limited=await(await h.request('search',{query:'Java'})).json();
        assert.equal(limited.mode,'keywords');assert.equal(limited.fallback,true);assert.equal(limited.results[0].id,'robocode');assert.equal(h.calls,1);
        assert.equal(h.env.DB.raw.prepare('SELECT count(*) n FROM query_cache').get().n,1);
    }finally{h.env.DB.raw.close();}
});
test('Cloudflare D1 score submission uses a single atomic batch and prevents duplicate results',async()=>{
    const h=setup();try{
        assert.equal((await h.request('runs',{game:'invalid'})).status,400);
        const {token}=await(await h.request('runs',{game:'snake'})).json();
        assert.equal((await h.request('scores',{token,nickname:'<script>',score:0})).status,400);
        assert.equal((await h.request('scores',{token,nickname:'Recruiter',score:0})).status,201);
        assert.equal((await h.request('scores',{token,nickname:'Recruiter',score:0})).status,400);
        const board=await(await h.request('leaderboard?game=snake')).json();
        assert.equal(board.entries.length,1);assert.equal(board.entries[0].nickname,'Recruiter');
        assert.equal((await h.request('status',null,'https://untrusted.example')).status,403);
        await worker.scheduled({},h.env);
        assert.equal(h.env.DB.raw.prepare('SELECT count(*) n FROM scores').get().n,1,'maintenance preserves records');
    }finally{h.env.DB.raw.close();}
});
test('Cloudflare per-minute rate limit rejects additional requests without calling AI',async()=>{
    const h=setup();try{
        for(let i=0;i<40;i++)assert.equal((await h.request('status')).status,200);
        assert.equal((await h.request('status')).status,429);assert.equal(h.calls,0);
    }finally{h.env.DB.raw.close();}
});
