import '../assets/js/project-data.js';
import '../assets/js/search-core.js';

const projects = globalThis.PortfolioProjects;
const fallback = globalThis.PortfolioSearch;
const MODEL = '@cf/baai/bge-m3';
const games = new Set(['snake', 'pong', 'dodge']);
const textFor = p => `${p.tags.join(', ')}. ${p.en.title}. ${p.en.description} ${p.pt.description}`;
async function digest(value) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
}
let revisionPromise;
const revision = () => revisionPromise ||= digest(MODEL + JSON.stringify(projects));
const sql = (db, statement, ...values) => db.prepare(statement).bind(...values);
function validScore(game, value, seconds) {
    if (!Number.isFinite(value) || value < 0) return false;
    if (game === 'snake') return Number.isInteger(value) && value <= 279 && value <= Math.floor(seconds/.055)+1;
    if (game === 'dodge') return value <= Math.min(seconds+2,1800) && Math.abs(value*10-Math.round(value*10)) < .0001;
    const player=Math.floor(value/100), opponent=5-value%100;
    return Number.isInteger(value) && seconds>=1 && player<=5 && opponent>=0 && opponent<=5 && ((player===5&&opponent<5)||(opponent===5&&player<5));
}
function cosine(a,b) {
    if (a.length!==b.length || !a.length) return 0;
    let dot=0, aa=0, bb=0;
    for (let i=0;i<a.length;i++) {dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}
    return dot/Math.sqrt(aa*bb||1);
}
async function search(env, query) {
    const lexical=fallback.search(projects,query);
    const local=()=>({mode:'keywords',fallback:true,results:lexical});
    if (!env.AI) return local();
    const rev=await revision(), now=Date.now();
    const key=await digest(rev+fallback.normalize(query.trim()));
    const cached=await sql(env.DB,'SELECT results FROM query_cache WHERE key=? AND expires>?',key,now).first();
    if(cached)return {mode:'semantic',results:JSON.parse(cached.results)};
    const day=new Date(now).toISOString().slice(0,10);
    const configuredLimit=Number(env.AI_DAILY_LIMIT ?? 200);
    const dailyLimit=Number.isFinite(configuredLimit)?Math.min(200,Math.max(0,configuredLimit)):200;
    if(dailyLimit<1)return local();
    const budget=await sql(env.DB,`INSERT INTO daily_usage(day,count) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET count=count+1 WHERE count<? RETURNING count`,day,dailyLimit).first();
    if(!budget)return local();
    try {
        const stored=await sql(env.DB,'SELECT project_id,vector FROM embeddings WHERE revision=?',rev).all();
        const vectors=new Map(stored.results.map(row=>[row.project_id,JSON.parse(row.vector)]));
        const missing=projects.filter(p=>!vectors.has(p.id));
        const response=await env.AI.run(MODEL,{text:[query,...missing.map(textFor)]});
        if(!Array.isArray(response.data)||response.data.length!==missing.length+1)throw new Error('embeddings');
        const queryVector=response.data[0];
        const writes=[];
        missing.forEach((p,index)=>{
            const vector=response.data[index+1];vectors.set(p.id,vector);
            writes.push(sql(env.DB,'INSERT OR REPLACE INTO embeddings(project_id,revision,vector) VALUES(?,?,?)',p.id,rev,JSON.stringify(vector)));
        });
        if(writes.length)await env.DB.batch(writes);
        const ranked=projects.map(p=>({id:p.id,score:cosine(queryVector,vectors.get(p.id)) + Math.min(4,lexical.find(m=>m.id===p.id)?.score||0)*.035})).sort((a,b)=>b.score-a.score);
        const threshold=Math.max(.42,ranked[0].score*.76);
        const results=ranked.filter(p=>p.score>=threshold).slice(0,4);
        await sql(env.DB,'INSERT OR REPLACE INTO query_cache(key,results,expires) VALUES(?,?,?)',key,JSON.stringify(results),now+7*86400000).run();
        return {mode:'semantic',results};
    } catch {return local();}
}
async function payload(request) {
    if(!request.headers.get('content-type')?.includes('application/json'))throw new Error('body');
    const reader=request.body?.getReader();if(!reader)throw new Error('body');
    let size=0;const chunks=[];
    while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();throw new Error('body');}chunks.push(value);}
    const combined=new Uint8Array(size);let offset=0;
    for(const chunk of chunks){combined.set(chunk,offset);offset+=chunk.length;}
    return JSON.parse(new TextDecoder().decode(combined));
}
export default {
    async fetch(request,env) {
        const origin=env.PORTFOLIO_ORIGIN||'https://valencosilva.github.io';
        const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
        if(request.headers.get('Origin')===origin)headers['Access-Control-Allow-Origin']=origin;
        const reply=(code,data)=>new Response(JSON.stringify(data),{status:code,headers});
        if(request.method==='OPTIONS'){
            if(request.headers.get('Origin')!==origin)return reply(403,{error:'origin'});
            return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Content-Type'}});
        }
        if(request.headers.get('Origin')&&request.headers.get('Origin')!==origin)return reply(403,{error:'origin'});
        if(!env.DB)return reply(503,{error:'database'});
        try {
            const now=Date.now(), url=new URL(request.url);
            const ip=request.headers.get('CF-Connecting-IP')||'local';
            const rateKey=await digest(new Date(now).toISOString().slice(0,10)+ip+Math.floor(now/60000));
            const rate=await sql(env.DB,`INSERT INTO rate_limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE count<40 RETURNING count`,rateKey,now+120000).first();
            if(!rate)return reply(429,{error:'rate_limit'});
            if(request.method==='GET'&&url.pathname==='/api/status')return reply(200,{database:true,ai:env.AI?'ready':'unavailable',hosting:'cloudflare-free'});
            if(request.method==='POST'&&url.pathname==='/api/search'){
                const {query}=await payload(request);
                if(typeof query!=='string'||!query.trim()||query.length>200)return reply(400,{error:'query'});
                return reply(200,await search(env,query));
            }
            if(request.method==='GET'&&url.pathname==='/api/leaderboard'){
                const game=url.searchParams.get('game');if(!games.has(game))return reply(400,{error:'game'});
                const rows=await sql(env.DB,'SELECT nickname,score,created FROM scores WHERE game=? ORDER BY score DESC,created ASC LIMIT 10',game).all();
                return reply(200,{entries:rows.results});
            }
            if(request.method==='POST'&&url.pathname==='/api/runs'){
                const {game}=await payload(request);if(!games.has(game))return reply(400,{error:'game'});
                const token=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
                await sql(env.DB,'INSERT INTO runs(token,game,started) VALUES(?,?,?)',token,game,now).run();
                return reply(201,{token});
            }
            if(request.method==='POST'&&url.pathname==='/api/scores'){
                const {token,nickname,score}=await payload(request);
                if(typeof token!=='string'||token.length!==48||typeof nickname!=='string'||!/^[\p{L}\p{N}_ -]{2,20}$/u.test(nickname.trim()))return reply(400,{error:'nickname'});
                const run=await sql(env.DB,'SELECT * FROM runs WHERE token=?',token).first();
                if(!run||run.used||now-run.started>1800000||!validScore(run.game,score,(now-run.started)/1000))return reply(400,{error:'score'});
                const name=nickname.trim().replace(/\s+/g,' '), key=name.normalize('NFKC').toLowerCase();
                const result=await env.DB.batch([
                    sql(env.DB,`INSERT INTO scores(game,name_key,nickname,score,created) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM runs WHERE token=? AND used=0) ON CONFLICT(game,name_key) DO UPDATE SET nickname=excluded.nickname,score=excluded.score,created=excluded.created WHERE excluded.score>scores.score`,run.game,key,name,score,now,token),
                    sql(env.DB,'UPDATE runs SET used=1 WHERE token=? AND used=0',token),
                ]);
                return result[1].meta.changes===1?reply(201,{saved:true,game:run.game}):reply(409,{error:'used'});
            }
            return reply(404,{error:'route'});
        }catch(error){return reply(error instanceof SyntaxError||error.message==='body'?400:503,{error:'service'});}
    },
    async scheduled(event,env) {
        const now=Date.now();
        await env.DB.batch([
            sql(env.DB,'DELETE FROM runs WHERE started<?',now-1800000),
            sql(env.DB,'DELETE FROM rate_limits WHERE expires<?',now),
            sql(env.DB,'DELETE FROM query_cache WHERE expires<?',now),
            sql(env.DB,'DELETE FROM daily_usage WHERE day<?',new Date(now-2*86400000).toISOString().slice(0,10)),
            sql(env.DB,'DELETE FROM embeddings WHERE revision<>?',await revision()),
        ]);
    },
};
