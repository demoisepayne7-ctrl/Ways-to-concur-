const {test}=require('node:test');const assert=require('node:assert/strict');const {createServer}=require('./server.cjs');
test('four independent clients coordinate a private 2v2 room',async t=>{
 const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 async function call(route,body,token,status=200){const options={method:body===undefined?'GET':'POST',headers:{}};if(token)options.headers.Authorization='Bearer '+token;if(body!==undefined){options.headers['Content-Type']='application/json';options.body=JSON.stringify(body);}const res=await fetch(base+route,options);const data=await res.json();assert.equal(res.status,status,JSON.stringify(data));return data;}
 const ui=await fetch(base+'/');assert.equal(ui.status,200);assert.match(await ui.text(),/2v2 command room/);
 const a=await call('/api/rooms',{name:'Commander 1',team:'blue'});const room='/api/rooms/'+a.room.code;
 await call(room,undefined,null,401);await call(room+'/start',{},a.session,409);
 const b=await call(room+'/join',{name:'Commander 2',team:'blue'});
 await call(room+'/join',{name:'Extra Blue',team:'blue'},null,409);
 const c=await call(room+'/join',{name:'Commander 3',team:'gold'});
 const d=await call(room+'/join',{name:'Commander 4',team:'gold'});
 await call(room+'/join',{name:'Extra',team:'gold'},null,409);
 await call(room+'/team',{team:'blue'},d.session,409);
 for(const p of [a,b,c,d])await call(room+'/ready',{ready:true},p.session);
 const v=await call(room,undefined,a.session);assert(v.room.canStart);assert(!JSON.stringify(v).includes(b.session));assert.equal(v.room.players.length,4);
 await call(room+'/start',{},b.session,403);
 await call(room+'/start',{},a.session);
 for(const p of [a,b,c,d]){const v=await call(room,undefined,p.session);assert.equal(v.room.phase,'match-ready');}
 await call(room+'/join',{name:'Late',team:'blue'},null,409);
 await call(room+'/leave',{},a.session);
 const next=await call(room,undefined,b.session);assert.equal(next.room.host,b.room.self);assert.equal(next.room.phase,'lobby');assert(!next.room.players.some(p=>p.ready));
 for(const p of [b,c,d])await call(room+'/leave',{},p.session);
 await call(room,undefined,b.session,404);
});
