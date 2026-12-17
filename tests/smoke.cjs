// Dependency-free game-logic regression tests. This is a DOM test double, not a browser renderer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
assert.equal(scripts.length,1);
const nodes = new Map();
class Node {
  constructor(tag='div',attrs=''){
    this.tagName=tag.toUpperCase(); this.children=[];this._html='';this._text='';this._value='';
    this.attrs=new Map([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
    this._value=this.attrs.get('value')||'';this.hidden=/\bhidden\b/.test(attrs);
    this.dataset={};for(const [k,v] of this.attrs)if(k.startsWith('data-'))this.dataset[k.slice(5)]=v;
    this.classes=new Set((this.attrs.get('class')||'').split(/\s+/));this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),contains:x=>this.classes.has(x),toggle:(x,b)=>b===undefined?(this.classes.has(x)?(this.classes.delete(x),false):(this.classes.add(x),true)):(b?this.classes.add(x):this.classes.delete(x),b)};
    this.listeners={};this.disabled=false;this.width=800;this.height=450;
  }
  set textContent(s){this._text=String(s);this._html='';this.children=[];}get textContent(){return this._text}
  set innerHTML(s){this._html=String(s);this.children=[];this._text='';if(this.tagName==='SELECT'){this._value='';for(const m of this._html.matchAll(/<option\s+value="([^"]*)"[^>]*>/g)){const o=new Node('option');o.value=m[1];this.append(o)}}}
  get innerHTML(){return this._html}
  set value(v){this._value=String(v);}get value(){return this._value}
  append(o){this.children.push(o);if(this.tagName==='SELECT'&&this.children.length===1)this.value=o.value}
  addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)}
  click(){if(this.disabled)return;const e={target:this};this.onclick?.(e);for(const fn of this.listeners.click||[])fn(e)}
  getAttribute(k){return this.attrs.get(k)??null}setAttribute(k,v){this.attrs.set(k,String(v))}
  querySelectorAll(){return []}querySelector(){return null}focus(){}getClientRects(){return []}
}
for(const match of html.matchAll(/<([a-z][a-z0-9-]*)\s+([^<>]*?\bid="([^"]+)"[^<>]*?)>/gi)){
  nodes.set(match[3],new Node(match[1],match[2]));
}
for(const match of html.matchAll(/<select\s+([^>]*\bid="([^"]+)"[^>]*)>([\s\S]*?)<\/select>/gi)){
  const n=nodes.get(match[2]);n.innerHTML=match[3];
}
const builds=[...html.matchAll(/<button\s+[^>]*data-build="([^"]+)"/g)].map(m=>new Node('button','data-build="'+m[1]+'"'));
const saved=new Map();
const ctx=vm.createContext({console,window:{addEventListener:()=>{}},document:{getElementById:id=>{assert(nodes.has(id),'Missing DOM ID '+id);return nodes.get(id)},createElement:t=>new Node(t),querySelectorAll:q=>q==='[data-build]'?builds:[],querySelector:()=>null},localStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,String(v))},confirm:()=>true});
const run=code=>vm.runInContext(code,ctx);
run(scripts[0]);
const check=(name,fn)=>{fn();console.log('PASS',name)};
check('launch all seven campaigns',()=>{
  for(const key of run('Object.keys(campaigns)')){nodes.get('campaign').value=key;run('launch()');assert.equal(run('world.length'),run('currentCampaign.map.length'));assert.equal(run('turnNo'),1);assert(run('world.every(t=>t.neighbors.every(n=>!!tile(n)))'));assert(nodes.get('setup').classList.contains('hidden'));}
});
nodes.get('campaign').value='frontier';run('launch()');
check('recruit troop, build, and research',()=>{
  const gold=run('state.gold'), troops=run('here().troops');
  nodes.get('reinforce').click();assert.equal(run('here().troops'),troops+1);assert.equal(run('state.gold'),gold-20);
  builds.find(b=>b.dataset.build==='culture').click();assert.equal(run('here().culture'),1);
  run('research("agriculture")');assert(run('researched.has("agriculture")'));
});
check('turn and AI stay consistent',()=>{
  run('Math.random=()=>0.25');
  for(let i=0;i<4;i++){nodes.get('endTurn').click();assert(run('world.every(t=>Object.values(t.units).reduce((a,b)=>a+b,0)===t.troops)'));}
  assert.equal(run('turnNo'),5);
});
check('campaign save loads and preserves turn/resources',()=>{
  const before=run('JSON.stringify({state,turnNo,world})');nodes.get('saveGame').click();run('turnNo=999;state.gold=0;loadGame()');assert.equal(run('JSON.stringify({state,turnNo,world})'),before);
});
check('malformed save rejected without changing the active game',()=>{
  const prev=saved.get('waysToConcurSave');saved.set('waysToConcurSave',JSON.stringify({version:'0.7',campaignKey:'frontier'}));
  const turn=run('turnNo');run('loadGame()');assert.equal(run('turnNo'),turn);assert(run('logLines[0].includes("damaged")'));saved.set('waysToConcurSave',prev);
});
check('new campaign clears prior treaty expiry',()=>{
  run('pactTurns={ai:2};launch()');assert.equal(run('Object.keys(pactTurns).length'),0);
});
check('Sunspire six mission checkpoints award supplies once and persist',()=>{
  assert(run('startSun()'));assert.equal(run('sun.phase'),0);
  const start=run('state.gold');const troops=run('tile(1).troops');
  for(let n=0;n<6;n++)assert(run('Object.assign(sun.person,{x:sunObjective().x,z:sunObjective().z});sunInteract()'));
  assert.equal(run('sun.phase'),6);assert.equal(run('state.gold'),start+15);assert.equal(run('tile(1).troops'),troops+1);
  run('stopSun();loadGame();startSun()');assert.equal(run('sun.phase'),6);run('stopSun()');
});
check('vehicle interaction: car, motorcycle and helicopter',()=>{
  run('launch();startSun()');
  for(const key of ['car','bike','heli']){assert(run(`Object.assign(sun.person,{x:sun.${key}.x,z:sun.${key}.z});sunInteract()`));assert.equal(run('sun.driver'),key);assert(run('sunInteract()'));assert.equal(run('sun.driver'),false);}
  run('stopSun()');
});
check('all Sunspire touch controls initialize and release',()=>{
  for(const key of ['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyR','ShiftLeft']){
    const node=nodes.get(key==='ShiftLeft'?'sunKeyShiftLeft':'sun'+key);
    assert.equal(node.listeners.pointerdown.length,1);
    node.listeners.pointerdown[0]({preventDefault(){},pointerId:1});
    assert(run('sun.touch.has('+JSON.stringify(key)+')'));
    node.listeners.pointerup[0]();
    assert(!run('sun.touch.has('+JSON.stringify(key)+')'));
  }
});
console.log('All game-logic smoke tests passed.');
