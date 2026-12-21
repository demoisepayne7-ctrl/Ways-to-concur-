'use strict';
const http = require('node:http');
const { randomBytes, randomInt, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const TTL = 4 * 60 * 60 * 1000;
const idle = 90 * 1000;
const fail = (status, message) => Object.assign(new Error(message), { status });
const roomCode = () => Array.from({length: 7}, () => alphabet[randomInt(alphabet.length)]).join('');
const token = () => randomBytes(32).toString('hex');
function cleanName(value) {
  if (typeof value !== 'string') throw fail(400, 'Enter a player name.');
  const result = value.trim().replace(/\s+/g, ' ');
  if (!result || result.length > 24 || /[\u0000-\u001f\u007f]/.test(result)) throw fail(400, 'Use a player name of 1–24 characters.');
  return result;
}
function createService() {
  const rooms = new Map();
  function purge(now = Date.now()) {
    for (const [code, room] of rooms) if (now - room.activity > TTL) rooms.delete(code);
  }
  function requireRoom(code) {
    purge();
    const room = rooms.get(code);
    if (!room) throw fail(404, 'Room not found or expired.');
    return room;
  }
  function player(room, auth) {
    const found = typeof auth === 'string' && /^[a-f0-9]{64}$/.test(auth) && room.players.find(p => timingSafeEqual(Buffer.from(p.token), Buffer.from(auth)));
    if (!found) throw fail(401, 'Your room session is missing or invalid.');
    return found;
  }
  function view(room, me, now = Date.now()) {
    const online = p => now - p.seen <= idle;
    const ready = room.players.length === 4 && room.players.every(p => p.ready && online(p)) &&
      ['blue','gold'].every(team => room.players.filter(p => p.team === team).length === 2);
    return { code: room.code, phase: room.phase, revision: room.revision, self: me.id, host: room.host,
      canStart: room.phase === 'lobby' && ready,
      players: room.players.map(p => ({id:p.id, name:p.name, team:p.team, ready:p.ready, online:online(p)})) };
  }
  function add(room, name, team) {
    if (room.players.length >= 4) throw fail(409, 'Room is full.');
    if (!['blue', 'gold'].includes(team)) throw fail(400, 'Choose a valid team.');
    if (room.players.filter(p => p.team === team).length >= 2) throw fail(409, 'That team already has two players.');
    if (room.players.some(p => p.name.toLocaleLowerCase() === name.toLocaleLowerCase())) throw fail(409, 'Choose a different player name.');
    const p = {id:randomBytes(8).toString('hex'),token:token(),name,team,ready:false,seen:Date.now()};
    room.players.push(p); room.revision++; room.activity = p.seen;
    return p;
  }
  function dispatch(method, body, auth, code, action) {
    if (method === 'POST' && action === 'create') {
      purge();
      if (rooms.size >= 300) throw fail(503, 'Room capacity reached; try again later.');
      let code; do { code = roomCode(); } while (rooms.has(code));
      const room = {code,phase:'lobby',players:[],revision:0,activity:Date.now(),host:null};
      const p = add(room, cleanName(body.name), body.team ?? 'blue'); room.host = p.id; rooms.set(code, room);
      return {session:p.token,room:view(room,p)};
    }
    const room = requireRoom(code);
    if (method === 'POST' && action === 'join') {
      if (room.phase !== 'lobby') throw fail(409, 'This room has already started.');
      const p = add(room,cleanName(body.name),body.team);
      return {session:p.token,room:view(room,p)};
    }
    const p = player(room,auth); p.seen = Date.now(); room.activity = p.seen;
    if (method === 'GET' && action === 'state') return {room:view(room,p)};
    if (method !== 'POST') throw fail(405, 'Method not allowed.');
    if (action === 'leave') {
      room.players = room.players.filter(x => x !== p);
      if (!room.players.length) rooms.delete(code);
      else { if(room.host === p.id) room.host=room.players[0].id; room.phase='lobby'; room.players.forEach(x=>x.ready=false); room.revision++; }
      return {left:true};
    }
    if (room.phase !== 'lobby') throw fail(409, 'The ready check is locked.');
    if (action === 'ready') {
      if (typeof body.ready !== 'boolean') throw fail(400, 'Ready must be true or false.');
      p.ready=body.ready; room.revision++;
    } else if (action === 'team') {
      if (!['blue','gold'].includes(body.team)) throw fail(400, 'Choose a valid team.');
      if (body.team!==p.team && room.players.filter(x=>x.team===body.team).length>=2) throw fail(409,'That team is full.');
      if (p.team!==body.team) {p.team=body.team;p.ready=false;room.revision++;}
    } else if (action === 'start') {
      if (p.id !== room.host) throw fail(403,'Only the room host can start.');
      if (!view(room,p).canStart) throw fail(409,'Four connected players must be ready, with two per team.');
      room.phase='match-ready'; room.revision++;
    } else throw fail(404,'Unknown room action.');
    return {room:view(room,p)};
  }
  return {dispatch};
}
function createServer({root = path.resolve(__dirname,'..')} = {}) {
  const service = createService();
  const buckets = new Map();
  function limited(key, weight) {
    const now=Date.now();
    if (buckets.size>5000) for(const [k,v] of buckets) if(now-v.at>60000) buckets.delete(k);
    if (!buckets.has(key) && buckets.size>=10000) return true;
    let b=buckets.get(key);
    if(!b||now-b.at>60000) {b={at:now,n:0};buckets.set(key,b);}
    b.n+=weight;return b.n>400;
  }
  function response(res, status, data) {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));
  }
  async function body(req) {
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) throw fail(415,'Use application/json.');
    let n=0, chunks=[];
    for await(const chunk of req){n+=chunk.length;if(n>4096)throw fail(413,'Request too large.');chunks.push(chunk);}
    try {const v=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v;}
    catch {throw fail(400,'Invalid JSON body.');}
  }
  const server=http.createServer(async(req,res)=>{
    try {
      const url=new URL(req.url,'http://localhost');
      if(req.method==='GET' && ['/','/lobby','/lobby.html','/game','/public/index.html'].includes(url.pathname)){
        const file= ['/game','/public/index.html'].includes(url.pathname)?path.join(root,'public','index.html'):path.join(__dirname,'lobby.html');
        const html=await fs.promises.readFile(file);
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store'});return res.end(html);
      }
      if(!url.pathname.startsWith('/api/')) throw fail(404,'Not found.');
      if(limited(req.socket.remoteAddress||'unknown',req.method==='POST'?4:1)) throw fail(429,'Too many requests. Wait a minute.');
      if(!['GET','POST'].includes(req.method))throw fail(405,'Method not allowed.');
      let code, action;
      if(url.pathname==='/api/rooms' && req.method==='POST') action='create';
      else { const m=url.pathname.match(/^\/api\/rooms\/([A-Z2-9]{7})(?:\/(join|ready|team|start|leave))?$/);if(!m)throw fail(404,'Unknown route.');code=m[1];action=m[2]||'state';}
      if(action==='state' && req.method!=='GET' || action!=='state' && req.method!=='POST')throw fail(405,'Method not allowed.');
      const auth=(req.headers.authorization||'').replace(/^Bearer /,'');
      const data=service.dispatch(req.method,req.method==='POST'?await body(req):{},auth,code,action);
      response(res,200,data);
    }catch(err){ if(!res.headersSent)response(res,err.status||500,{error:err.status?err.message:'Server error.'});else res.end(); }
  });
  server.requestTimeout=15000; server.headersTimeout=10000;
  return server;
}
if(require.main===module){const port=Number(process.env.PORT||3000);createServer().listen(port,'0.0.0.0',()=>console.log('Ways to Concur lobby on port '+port));}
module.exports={createService,createServer};
