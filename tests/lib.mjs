/* Shared by the test parts: web server with the fake Supabase, seed data and headless Chrome. Touches no real Supabase project. */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {spawn} from 'node:child_process';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'vms-test-'));
const results=[];let failed=0;
const ok=(name,cond,info='')=>{results.push(`${cond?'PASS':'FAIL'}  ${name}${!cond&&info?'  -> '+info:''}`);if(!cond)failed++};

/* ---------- web server: the real files, plus a test page that loads the fake instead of the CDN library ---------- */
const testPage=()=>fs.readFileSync(path.join(ROOT,'index.html'),'utf8').replace(/<script src="https:\/\/cdn[^>]*><\/script>/,'<script src="tests/fake-supabase.js"></script>').replace(/<link[^>]*fonts.googleapis[^>]*>/,'');
const type={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const server=http.createServer((q,r)=>{const u=q.url.split('?')[0];
 if(u=='/__test.html'){r.writeHead(200,{'content-type':'text/html'});return r.end(testPage())}
 if(u=='/__blank'){r.writeHead(200,{'content-type':'text/html'});return r.end('<!doctype html><title>blank</title>')}
 const f=path.join(ROOT,path.normalize(u).replace(/^(\.\.[/\\])+/,''));
 if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
 r.writeHead(200,{'content-type':type[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0,'0.0.0.0');
await new Promise(r=>server.listening?r():server.once('listening',r));const PORT=server.address().port;   /* a free port, so the parts can run at the same time */
const BASE=`http://localhost:${PORT}`;

/* ---------- seed data ---------- */
const id=()=>crypto.randomUUID(),ago=d=>new Date(Date.now()-d*864e5).toISOString();
function seed(){
 const P1=id(),P2=id(),P3=id(),U1=id(),U3=id(),U4=id(),G1=id(),G2=id(),G3=id();
 const prod=(g,dir,name)=>({id:id(),gate_id:g,direction:dir,name});
 const products=[prod(G1,'out','Flakes'),prod(G1,'out','HCL'),prod(G2,'out','Chlorine'),prod(G1,'in','Salt - domestic'),prod(G3,'in','SAND')];
 const users=[],profiles=[];
 const user=(uidv,role,extra={},email)=>{const i=id();users.push({id:i,email:email||uidv+'@vms.tavishinfotech.com',password:'Test@1234'});profiles.push({id:i,user_id:uidv,name:uidv.replace(/\d/,' $&').replace(/^./,c=>c.toUpperCase()),role,parking_id:null,gate_id:null,active:true,must_change_password:false,...extra});return i};
 user('admin','admin',{},'vmsadmin@gmail.com');user('guard1','guard',{parking_id:P1});user('guard2','guard',{parking_id:P2});user('guard3','guard',{parking_id:P3});user('gps1','gps',{parking_id:P1});
 user('safety1','safety',{parking_id:P1});user('qad1','qad');user('sales1','sales');user('mkt1','marketing');user('gate1','gate',{gate_id:G1});user('gate2','gate',{gate_id:G2});
 const trucks=[],truck_products=[];let seq=0;
 for(let i=1;i<=60;i++){const n=++seq;trucks.push({id:n,truck_no:`OLD ${String(i).padStart(4,'0')}`,truck_key:`OLD${String(i).padStart(4,'0')}`,direction:'in',unit_id:U1,gate_id:G1,parking_id:P1,unit_name:'Unit-01',gate_name:'MG-1',parking_name:'Birla Parking',driver_name:'Old Driver',driver_mobile:'9000000000',gps:null,safety:'ok',sales:null,qad:null,priority:0,priority_by:null,entered_at:ago(3+i/100),called_at:ago(3+i/200),closed_at:ago(3-i/1000)});truck_products.push({truck_id:n,product_id:products[3].id,product_name:'Salt - domestic'})}
 {const n=++seq;trucks.push({id:n,truck_no:'GJ01 ZZ 9876',truck_key:'GJ01ZZ9876',direction:'in',unit_id:U1,gate_id:G1,parking_id:P1,unit_name:'Unit-01',gate_name:'MG-1',parking_name:'Birla Parking',driver_name:'Ramesh Old',driver_mobile:'9000000001',gps:null,safety:'ok',sales:null,qad:null,priority:0,priority_by:null,entered_at:ago(10),called_at:ago(10),closed_at:ago(9.9)})}
 return{rev:0,seq,users,profiles,parkings:[{id:P1,name:'Birla Parking'},{id:P2,name:'Kota'},{id:P3,name:'Empty yard'}],units:[{id:U1,name:'Unit-01'},{id:U3,name:'Unit-03'},{id:U4,name:'Unit-4'}],
  parking_units:[{parking_id:P1,unit_id:U1},{parking_id:P1,unit_id:U3},{parking_id:P2,unit_id:U4}],gates:[{id:G1,unit_id:U1,name:'MG-1'},{id:G2,unit_id:U1,name:'MG-2'},{id:G3,unit_id:U4,name:'Unit-4 gate'}],
  products,customers:[{id:id(),name:'Agro Chem'},{id:id(),name:'M&M Traders'},{id:id(),name:'Shakti Dyes'}],customer_priorities:[],settings:{id:1,need_customer:false,need_guard_photo:true,need_gps_photo:false,need_safety_photo:false,tone:true},trucks,truck_products,truck_photos:[],truck_log:[],popup_seen:[],objects:[]}}

/* ---------- files to upload ---------- */
const PNG=path.join(TMP,'letter.png'),BIGPDF=path.join(TMP,'big.pdf'),PDF=path.join(TMP,'small.pdf');
{/* a real 300x200 PNG made with zlib, so the browser can decode and shrink it */
 const zlib=await import('node:zlib');const w=300,h=200,raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++){raw[y*(w*3+1)]=0;for(let x=0;x<w;x++){const o=y*(w*3+1)+1+x*3;raw[o]=x%256;raw[o+1]=y%256;raw[o+2]=128}}
 const crc=b=>{let c,t=[];for(let n=0;n<256;n++){c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}c=0xffffffff;for(const x of b)c=t[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0};
 const chunk=(ty,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(ty),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])};
 const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=2;
 fs.writeFileSync(PNG,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]))}
fs.writeFileSync(BIGPDF,Buffer.concat([Buffer.from('%PDF-1.4\n'),Buffer.alloc(6*1024*1024,32)]));
fs.writeFileSync(PDF,'%PDF-1.4\n%%EOF\n');

/* ---------- Chrome over the DevTools protocol ---------- */
const chrome=spawn('/usr/bin/google-chrome',['--headless=new','--remote-debugging-port=0',`--user-data-dir=${path.join(TMP,'profile')}`,'--no-first-run','--no-default-browser-check','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','about:blank'],{stdio:'ignore'});
let wsUrl;for(let i=0;i<75&&!wsUrl;i++){try{const [port,p]=fs.readFileSync(path.join(TMP,'profile','DevToolsActivePort'),'utf8').trim().split('\n');wsUrl=`ws://127.0.0.1:${port}${p}`}catch(e){await sleep(200)}}
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
const ws=new WebSocket(wsUrl);await new Promise(r=>ws.onopen=r);
let msgId=0;const wait={},events=[];
ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&wait[d.id]){const w=wait[d.id];delete wait[d.id];d.error?w[1](Error(JSON.stringify(d.error))):w[0](d.result)}else events.push(d)};
const send=(method,params={},sessionId)=>new Promise((a,b)=>{const i=++msgId;wait[i]=[a,b];ws.send(JSON.stringify({id:i,method,params,sessionId}))});
const pages={};
async function page(name,w=1280,h=900){
 const {targetId}=await send('Target.createTarget',{url:'about:blank'});const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
 const p={name,s:sessionId,targetId};pages[name]=p;
 await send('Runtime.enable',{},sessionId);await send('Page.enable',{},sessionId);
 await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<500},sessionId);
 await send('Emulation.setFocusEmulationEnabled',{enabled:true},sessionId);
 return p}
const ev=async(p,expr)=>{const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true},p.s);if(r.exceptionDetails)throw Error(p.name+': '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text));return r.result.value};
async function until(p,expr,ms=6000){const t=Date.now();let v;while(Date.now()-t<ms){try{v=await ev(p,expr)}catch(e){v=null}if(v)return v;await sleep(100)}return v}
const HELP=`window.T={q:s=>document.querySelector(s),qa:s=>[...document.querySelectorAll(s)],
 click(sel,text){const el=[...document.querySelectorAll(sel)].find(e=>text==null||e.textContent.trim()==text);if(!el)throw Error('not found: '+sel+' '+(text||''));el.click();return true},
 type(id,v){const e=document.getElementById(id);e.focus();e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));return true},
 toast(){const t=document.getElementById('toast');return t.hidden?'':t.querySelector('span').textContent},
 nav(t){return T.click('nav [data-a=tab][data-id='+t+']')},
 db(){return JSON.parse(localStorage.getItem('fakedb'))},
 overflow(){const m=document.querySelector('main')||document.querySelector('.login');let worst=Math.max(document.documentElement.scrollWidth-innerWidth,m?m.scrollWidth-m.clientWidth:0),who='';
  for(const e of document.querySelectorAll('#view *')){const r=e.getBoundingClientRect();if(r.width&&r.right-innerWidth>worst){worst=r.right-innerWidth;who=e.tagName+'.'+e.className+' '+(e.textContent||'').slice(0,30)}}
  return worst>0?worst+' '+who:0}};
 window.__beeps=0;window.beep=()=>window.__beeps++;window.__errs=[];addEventListener('error',e=>__errs.push(e.message));window.errorsOfPage=()=>__errs.join(';');`;
async function open(p,who){
 await send('Page.navigate',{url:BASE+'/__blank'},p.s);await until(p,`location.pathname=='/__blank'&&document.readyState=='complete'`);
 if(who)await ev(p,`sessionStorage.setItem('fakesession',JSON.parse(localStorage.getItem('fakedb')).users.find(u=>u.email.startsWith('${who}')).id)`);
 await send('Page.navigate',{url:BASE+'/__test.html'},p.s);await until(p,`document.readyState=='complete'&&typeof sb!='undefined'`);await ev(p,HELP);
 if(who)await until(p,`!!document.querySelector('nav')&&!document.querySelector('main').textContent.startsWith('Loading')`)}
async function upload(p,sel,file){const {result}=await send('Runtime.evaluate',{expression:`document.querySelector('${sel}')`},p.s);await send('DOM.setFileInputFiles',{files:[file],objectId:result.objectId},p.s)}
const errorsOf=name=>events.filter(e=>(e.method=='Runtime.exceptionThrown'||(e.method=='Runtime.consoleAPICalled'&&e.params.type=='error'))&&e.sessionId==pages[name]?.s).map(e=>e.params.exceptionDetails?.exception?.description||e.params.args?.map(a=>a.value||a.description).join(' '));

/* fresh database in this browser */
async function seedInto(p,db){await send('Page.navigate',{url:BASE+'/__blank'},p.s);await until(p,`document.readyState=='complete'&&location.pathname=='/__blank'`);
 await ev(p,`localStorage.setItem('fakedb',${JSON.stringify(JSON.stringify(db))})`)}
const resize=(p,w,h=900)=>send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:w<500},p.s);
/* runs one part, prints its lines and closes the browser */
async function run(work){
 try{await work();for(const name of Object.keys(pages)){const e=errorsOf(name).filter(x=>!/favicon|ERR_|Failed to load resource/.test(x||''));ok(`no script errors in the ${name} tab`,!e.length,e.join(' || ').slice(0,400))}}
 catch(e){ok('this part finished without a crash',false,e.stack)}
 console.log(results.join('\n'));
 ws.close();server.close();chrome.kill();await new Promise(r=>chrome.exitCode!=null||chrome.signalCode?r():chrome.once('exit',r));try{fs.rmSync(TMP,{recursive:true,force:true})}catch(e){}process.exit(failed?1:0)}
export{ok,seed,seedInto,page,open,ev,until,upload,send,sleep,resize,run,pages,HELP,PNG,BIGPDF,PDF,PORT,id,os,fs,path};
