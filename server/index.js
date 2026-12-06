import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHash } from 'node:crypto';
import { pipeline, env } from '@huggingface/transformers';
import '../assets/js/project-data.js';
import '../assets/js/search-core.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.PORTFOLIO_DATA_DIR || resolve(ROOT, 'server/data');
await mkdir(DATA, { recursive: true });
env.cacheDir = resolve(ROOT, 'server/models');
const MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const projects = globalThis.PortfolioProjects;
const searchCore = globalThis.PortfolioSearch;
const db = new DatabaseSync(resolve(DATA, 'portfolio.sqlite'));
db.exec(`PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, data TEXT NOT NULL, hash TEXT NOT NULL, embedding TEXT);
  CREATE TABLE IF NOT EXISTS runs(token TEXT PRIMARY KEY, game TEXT NOT NULL, started INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS scores(game TEXT NOT NULL, name_key TEXT NOT NULL, nickname TEXT NOT NULL, score REAL NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(game,name_key));`);
const indexText = p => `${p.tags.join(', ')}. ${p.en.title}. ${p.en.description} ${p.pt.description}`;
for (const project of projects) {
    const hash = createHash('sha256').update(MODEL + indexText(project)).digest('hex');
    db.prepare(`INSERT INTO projects(id,data,hash) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, embedding=CASE WHEN hash=excluded.hash THEN embedding ELSE NULL END, hash=excluded.hash`).run(project.id, JSON.stringify(project), hash);
}
let extractor, ai = process.env.PORTFOLIO_AI === 'off' ? 'off' : 'loading', busy = false;
const vectors = new Map();
async function warmup() {
    if (ai === 'off') return;
    try {
        console.log('Preparing multilingual search model (first launch downloads its files)…');
        extractor = await pipeline('feature-extraction', MODEL, { dtype: 'q8', session_options: { intraOpNumThreads: 2 } });
        for (const p of projects) {
            const saved = db.prepare('SELECT embedding FROM projects WHERE id=?').get(p.id);
            const vector = saved.embedding ? JSON.parse(saved.embedding) : Array.from((await extractor(indexText(p), { pooling: 'mean', normalize: true })).data);
            vectors.set(p.id, vector);
            if (!saved.embedding) db.prepare('UPDATE projects SET embedding=? WHERE id=?').run(JSON.stringify(vector), p.id);
        }
        ai = 'ready'; console.log('AI search ready. Project vectors saved in SQLite.');
    } catch (error) { ai = 'unavailable'; console.error('AI search unavailable:', error.message); }
}

const games = new Set(['snake', 'pong', 'dodge']);
const buckets = new Map();
function permitted(req) {
    const key = req.socket.remoteAddress;
    const now = Date.now();
    if (buckets.size > 1000) for (const [key, item] of buckets) if (now > item.until) buckets.delete(key);
    const bucket = buckets.get(key);
    if (!bucket || now > bucket.until) { buckets.set(key, { until: now + 60000, count: 1 }); return true; }
    return ++bucket.count <= 90;
}
function reply(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(JSON.stringify(data));
}
async function body(req) {
    let size = 0; const chunks = [];
    for await (const chunk of req) { size += chunk.length; if (size > 8192) throw new Error('body'); chunks.push(chunk); }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function validScore(game, value, seconds) {
    if (!Number.isFinite(value) || value < 0) return false;
    if (game === 'snake') return Number.isInteger(value) && value <= 279 && value <= Math.floor(seconds / .055) + 1;
    if (game === 'dodge') return value <= Math.min(seconds + 2, 1800) && Math.abs(value * 10 - Math.round(value * 10)) < .0001;
    const player = Math.floor(value / 100), opponent = 5 - value % 100;
    return Number.isInteger(value) && seconds >= 1 && player <= 5 && opponent >= 0 && opponent <= 5 && ((player === 5 && opponent < 5) || (opponent === 5 && player < 5));
}
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.pdf':'application/pdf' };
export const server = http.createServer(async (req, res) => {
    try {
        const origin = `http://${req.headers.host}`;
        const url = new URL(req.url, origin);
        // Keep the default service same-origin. Optional public frontend origin is explicit.
        const allowed = process.env.PORTFOLIO_ORIGIN;
        if (allowed && req.headers.origin === allowed) res.setHeader('Access-Control-Allow-Origin', allowed);
        if (req.method === 'OPTIONS') {
            if (allowed && req.headers.origin === allowed) { res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST'); res.writeHead(204); res.end(); }
            else reply(res, 403, { error: 'origin' });
            return;
        }
        if (url.pathname.startsWith('/api/')) {
            if (!permitted(req)) return reply(res, 429, { error: 'rate_limit' });
            if (req.method === 'POST' && req.headers.origin && req.headers.origin !== origin && req.headers.origin !== `https://${req.headers.host}` && req.headers.origin !== allowed) return reply(res, 403, { error: 'origin' });
            if (req.method === 'GET' && url.pathname === '/api/status') return reply(res, 200, { database: true, ai });
            if (req.method === 'POST' && url.pathname === '/api/search') {
                const { query } = await body(req);
                if (typeof query !== 'string' || !query.trim() || query.length > 200) return reply(res, 400, { error: 'query' });
                const lexical = searchCore.search(projects, query);
                if (ai !== 'ready') return reply(res, 200, { mode: 'keywords', results: lexical });
                if (busy) return reply(res, 429, { error: 'busy' });
                busy = true;
                try {
                    const q = (await extractor(query, { pooling: 'mean', normalize: true })).data;
                    const results = projects.map(p => {
                        const v = vectors.get(p.id);
                        const similarity = v.reduce((total, x, i) => total + x * q[i], 0);
                        const exact = lexical.find(item => item.id === p.id);
                        return { id: p.id, score: similarity + (exact ? Math.min(exact.score, 4) * .035 : 0) };
                    }).sort((a,b) => b.score-a.score);
                    const threshold = Math.max(.36, results[0].score * .7);
                    return reply(res, 200, { mode: 'semantic', results: results.filter(p => p.score >= threshold).slice(0,4) });
                } finally { busy = false; }
            }
            if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
                const game = url.searchParams.get('game');
                if (!games.has(game)) return reply(res, 400, { error: 'game' });
                return reply(res, 200, { entries: db.prepare('SELECT nickname,score,created FROM scores WHERE game=? ORDER BY score DESC,created ASC LIMIT 10').all(game) });
            }
            if (req.method === 'POST' && url.pathname === '/api/runs') {
                const { game } = await body(req);
                if (!games.has(game)) return reply(res, 400, { error: 'game' });
                db.prepare('DELETE FROM runs WHERE started < ?').run(Date.now() - 1800000);
                const token = randomBytes(24).toString('hex');
                db.prepare('INSERT INTO runs(token,game,started) VALUES(?,?,?)').run(token, game, Date.now());
                return reply(res, 201, { token });
            }
            if (req.method === 'POST' && url.pathname === '/api/scores') {
                const { token, nickname, score } = await body(req);
                if (typeof token !== 'string' || token.length !== 48 || typeof nickname !== 'string' || !/^[\p{L}\p{N}_ -]{2,20}$/u.test(nickname.trim())) return reply(res, 400, { error: 'nickname' });
                const run = db.prepare('SELECT * FROM runs WHERE token=?').get(token);
                if (!run || run.used || Date.now()-run.started > 1800000 || !validScore(run.game, score, (Date.now()-run.started)/1000)) return reply(res, 400, { error: 'score' });
                const name = nickname.trim().replace(/\s+/g,' '), key = name.normalize('NFKC').toLowerCase();
                db.exec('BEGIN IMMEDIATE');
                try {
                    db.prepare('UPDATE runs SET used=1 WHERE token=?').run(token);
                    db.prepare(`INSERT INTO scores(game,name_key,nickname,score,created) VALUES(?,?,?,?,?) ON CONFLICT(game,name_key) DO UPDATE SET nickname=excluded.nickname,score=excluded.score,created=excluded.created WHERE excluded.score>scores.score`).run(run.game,key,name,score,Date.now());
                    db.exec('COMMIT');
                } catch(error) { db.exec('ROLLBACK'); throw error; }
                return reply(res, 201, { saved: true, game: run.game });
            }
            return reply(res, 404, { error: 'route' });
        }
        if (!['GET','HEAD'].includes(req.method)) return reply(res, 405, { error: 'method' });
        const pathname = decodeURIComponent(url.pathname);
        if (pathname !== '/' && pathname !== '/index.html' && !pathname.startsWith('/assets/')) return reply(res,404,{error:'file'});
        const file = resolve(ROOT, '.' + (pathname === '/' ? '/index.html' : pathname));
        if (!file.startsWith(ROOT + sep) || (pathname.startsWith('/assets/') && !file.startsWith(resolve(ROOT,'assets') + sep))) return reply(res,404,{error:'file'});
        const data = await readFile(file);
        res.writeHead(200, { 'Content-Type': (mime[extname(file)] || 'application/octet-stream') + (['.html','.js','.css','.json'].includes(extname(file)) ? '; charset=utf-8' : ''), 'X-Content-Type-Options':'nosniff' });
        res.end(req.method === 'HEAD' ? undefined : data);
    } catch(error) { reply(res, error.code === 'ENOENT' ? 404 : error instanceof SyntaxError || error.message === 'body' ? 400 : 500, { error:'request' }); }
});
const port = Number(process.env.PORT || 8787);
server.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Portfolio: http://localhost:${server.address().port}`));
warmup();
function shutdown() { server.close(() => { db.close(); process.exit(0); }); }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
