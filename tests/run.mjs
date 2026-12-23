/* Local test of the whole truck flow with the fake Supabase (tests/fake-supabase.js) in headless Chrome.
   Run: node tests/run.mjs        Needs Node 22+ and Google Chrome. Touches no real Supabase project. */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {spawn} from 'node:child_process';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..'),PORT=8765,CDP=9333;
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
 r.writeHead(200,{'content-type':type[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(PORT,'0.0.0.0');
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
 for(let i=1;i<=60;i++){const n=++seq;trucks.push({id:n,truck_no:`OLD ${String(i).padStart(4,'0')}`,truck_key:`OLD${String(i).padStart(4,'0')}`,direction:'in',unit_id:U1,gate_id:G1,parking_id:P1,unit_name:'Unit-01',gate_name:'MG-1',parking_name:'Birla',driver_name:'Old Driver',driver_mobile:'9000000000',gps:null,safety:'ok',sales:null,qad:null,priority:0,priority_by:null,entered_at:ago(3+i/100),called_at:ago(3+i/200),closed_at:ago(3-i/1000)});truck_products.push({truck_id:n,product_id:products[3].id,product_name:'Salt - domestic'})}
 {const n=++seq;trucks.push({id:n,truck_no:'GJ01 ZZ 9876',truck_key:'GJ01ZZ9876',direction:'in',unit_id:U1,gate_id:G1,parking_id:P1,unit_name:'Unit-01',gate_name:'MG-1',parking_name:'Birla',driver_name:'Ramesh Old',driver_mobile:'9000000001',gps:null,safety:'ok',sales:null,qad:null,priority:0,priority_by:null,entered_at:ago(10),called_at:ago(10),closed_at:ago(9.9)})}
 return{rev:0,seq,users,profiles,parkings:[{id:P1,name:'Birla'},{id:P2,name:'Kota'},{id:P3,name:'Empty yard'}],units:[{id:U1,name:'Unit-01'},{id:U3,name:'Unit-03'},{id:U4,name:'Unit-4'}],
  parking_units:[{parking_id:P1,unit_id:U1},{parking_id:P1,unit_id:U3},{parking_id:P2,unit_id:U1},{parking_id:P2,unit_id:U4}],gates:[{id:G1,unit_id:U1,name:'MG-1'},{id:G2,unit_id:U1,name:'MG-2'},{id:G3,unit_id:U4,name:'Unit-4 gate'}],
  products,settings:{id:1,need_guard_photo:true,need_gps_photo:false,need_safety_photo:false,tone:true},trucks,truck_products,truck_photos:[],truck_log:[],popup_seen:[],objects:[]}}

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
const chrome=spawn('/usr/bin/google-chrome',['--headless=new',`--remote-debugging-port=${CDP}`,`--user-data-dir=${path.join(TMP,'profile')}`,'--no-first-run','--no-default-browser-check','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','about:blank'],{stdio:'ignore'});
let wsUrl;for(let i=0;i<50&&!wsUrl;i++){try{wsUrl=(await (await fetch(`http://127.0.0.1:${CDP}/json/version`)).json()).webSocketDebuggerUrl}catch(e){await sleep(200)}}
function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
const ws=new WebSocket(wsUrl);await new Promise(r=>ws.onopen=r);
let n=0;const wait={},events=[];
ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&wait[d.id]){const w=wait[d.id];delete wait[d.id];d.error?w[1](Error(JSON.stringify(d.error))):w[0](d.result)}else events.push(d)};
const send=(method,params={},sessionId)=>new Promise((a,b)=>{const i=++n;wait[i]=[a,b];ws.send(JSON.stringify({id:i,method,params,sessionId}))});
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

try{
 /* seed the fake database */
 const admin=await page('admin');await send('Page.navigate',{url:BASE+'/__blank'},admin.s);await until(admin,`document.readyState=='complete'&&location.pathname=='/__blank'`);
 await ev(admin,`localStorage.setItem('fakedb',${JSON.stringify(JSON.stringify(seed()))});localStorage.setItem('vms-data-v1','{"trucks":[{"id":1}]}')`);

 /* ---------- sign in with a User ID through the form ---------- */
 const guard=await page('guard',360,740);await open(guard);
 ok('old localStorage truck key is removed',await ev(guard,`localStorage.getItem('vms-data-v1')===null`));
 await ev(guard,`T.type('lid','GUARD1');T.type('lpw','Test@1234');T.click('#loginForm [type=submit]')`);
 ok('guard signs in with the User ID',await until(guard,`!!document.querySelector('nav')`));
 await ev(guard,HELP);
 ok('guard sees the dashboard, not the old "not open yet" screen',await until(guard,`document.querySelector('main').textContent.includes('New truck entry')&&!document.body.textContent.includes('not open yet')`),await ev(guard,`document.querySelector('main')?.textContent.slice(0,120)+' / '+errorsOfPage()`).catch(e=>e.message));

 /* ---------- admin: no client list button, products added by hand ---------- */
 await open(admin,'vmsadmin');
 await ev(admin,`T.nav('products')`);
 ok('admin: "Load client list" is gone',await ev(admin,`!document.body.textContent.includes('Load client list')&&typeof CLIENT_LIST=='undefined'&&typeof loadClientList=='undefined'`));
 await ev(admin,`T.type('pname','ECH');document.getElementById('pgate').value=T.db().gates[0].id;T.click('[data-a=addProduct]')`);
 ok('admin adds a product by hand',await until(admin,`T.db().products.some(p=>p.name=='ECH')&&T.toast().includes('ECH added')`));
 ok('admin dashboard shows real truck numbers',await until(admin,`(T.nav('home'),document.querySelector('.stats').textContent.includes('Completed today'))`));

 /* ---------- guard: new outward entry, step by step ---------- */
 await ev(guard,`T.nav('entry')`);
 ok('step 2 is closed before step 1',await ev(guard,`T.qa('.steps button')[1].disabled`));
 await ev(guard,`T.click('[data-a=dir][data-id=out]')`);
 await ev(guard,`T.click('.opt[data-a=unit]','Unit-014 products')`).catch(async()=>ev(guard,`T.qa('.opt[data-a=unit]')[0].click()`));
 ok('products are listed by unit and type',await until(guard,`T.qa('#plist input').length==4`),await ev(guard,`T.qa('#plist label').map(l=>l.textContent).join('|')`));
 await ev(guard,`(()=>{const i=T.qa('#plist input').find(i=>i.parentNode.textContent.includes('Flakes'));i.click();return 1})()`);
 ok('product of another gate is closed after one is chosen',await until(guard,`T.qa('#plist label').find(l=>l.textContent.includes('Chlorine')).querySelector('input').disabled`));
 ok('product is sent by id',await ev(guard,`U.draft.items.length==1&&/^[0-9a-f-]{36}$/.test(U.draft.items[0])`));
 await ev(guard,`T.click('#next')`);
 await ev(guard,`T.type('no','gj16 ab 1234');T.type('driver','Raju');T.type('phone','98765 43210')`);
 /* another user changes data while the guard types: the typed text must stay */
 await ev(guard,`document.getElementById('driver').focus();document.getElementById('driver').setSelectionRange(2,2)`);
 const sales=await page('sales');await open(sales,'sales1');
 await ev(sales,`sb.rpc('set_priority',{p_truck:1,p_priority:0})`);   /* closed truck: just causes a change event */
 await ev(admin,`T.nav('setup');document.getElementById('need-tone').click()`);await sleep(300);await ev(admin,`document.getElementById('need-tone').click()`);
 await sleep(1200);
 ok('typed text stays after a live update',await ev(guard,`document.getElementById('no').value=='gj16 ab 1234'&&document.getElementById('driver').value=='Raju'&&document.activeElement.id=='driver'`),await ev(guard,`[document.getElementById('no')?.value,document.activeElement?.id]`));
 await ev(guard,`T.click('#next')`);
 ok('photo step: Next closed until a photo is added (rule from Setup)',await until(guard,`document.getElementById('next')?.disabled===true`));
 await upload(guard,'#file-draft',BIGPDF);
 ok('PDF over 5 MB is refused',await until(guard,`T.toast().includes('5 MB')`));
 await upload(guard,'#file-draft',PNG);
 ok('photo is shrunk to JPEG and shown',await until(guard,`(PICS.draft||[]).length==1&&PICS.draft[0].type=='image/jpeg'&&!!document.querySelector('.pics img')`));
 await ev(guard,`T.click('#next')`);
 /* first save fails after the upload: the second save must not upload again */
 await ev(guard,`__fake.fail='create_entry';__fake.failCode='P0001'`);
 await ev(guard,`T.click('[data-a=saveEntry]')`);
 ok('save button is closed while saving',await ev(guard,`T.q('[data-a=saveEntry]')?.disabled===true`));
 ok('database message (P0001) is shown as it is',await until(guard,`T.q('.stepb .err')?.textContent=='Fake database message.'`));
 ok('one upload so far',await ev(guard,`__fake.uploads==1&&!!PICS.draft[0].path&&PICS.draft[0].path.startsWith(ME.id+'/')`),await ev(guard,`__fake.uploads`));
 await ev(guard,`__fake.fail='create_entry';__fake.failCode='XX000'`);
 await ev(guard,`T.click('[data-a=saveEntry]')`);
 ok('other errors get a short clean message',await until(guard,`T.q('.stepb .err')?.textContent=='Something went wrong. Try again.'`));
 await ev(guard,`(()=>{const b=T.q('[data-a=saveEntry]');b.click();b.click();T.q('[data-a=saveEntry]')?.click();return 1})()`);
 ok('entry saved',await until(guard,`T.toast().includes('GJ16 AB 1234 saved')`),await ev(guard,`T.toast()+'|'+(T.q('.stepb .err')?.textContent||'')`));
 ok('double tap made only one entry',await ev(guard,`__fake.rpc.filter(x=>x=='create_entry').length==3&&T.db().trucks.filter(t=>t.truck_key=='GJ16AB1234').length==1`),await ev(guard,`__fake.rpc.join()`));
 ok('the photo was not uploaded again',await ev(guard,`__fake.uploads==1&&T.db().truck_photos.length==1`),await ev(guard,`__fake.uploads`));
 const T1=await ev(guard,`T.db().trucks.find(t=>t.truck_key=='GJ16AB1234').id`);
 ok('truck saved with ids and names (unit, gate, product)',await ev(guard,`(()=>{const d=T.db(),t=d.trucks.find(t=>t.id==${T1});return t.gate_name=='MG-1'&&t.unit_name=='Unit-01'&&d.truck_products.some(p=>p.truck_id==t.id&&p.product_name=='Flakes'&&p.product_id)})()`));
 ok('no truck data written to localStorage by the app',await ev(guard,`Object.keys(localStorage).every(k=>k=='fakedb')`),await ev(guard,`Object.keys(localStorage).join()`));
 /* same truck again */
 await ev(guard,`T.click('[data-a=dir][data-id=out]')`);await ev(guard,`T.qa('.opt[data-a=unit]')[0].click()`);await ev(guard,`T.qa('#plist input')[0].click()`);await ev(guard,`T.click('#next')`);
 await ev(guard,`T.type('no','GJ16AB1234');T.type('driver','X');T.type('phone','9876543210');T.click('#next')`);
 ok('same truck number cannot get a second open entry',await until(guard,`T.q('.stepb .err')?.textContent=='This truck already has an open entry.'`));

 /* ---------- GPS, Safety, QAD, Sales, Marketing on live data ---------- */
 const gps=await page('gps',360,740);await open(gps,'gps1');
 ok('GPS sees the new truck in To do',await until(gps,`(T.nav('todo'),T.qa('.card .plate').some(p=>p.textContent=='GJ16 AB 1234'))`));
 const safety=await page('safety',360,740);await open(safety,'safety1');await ev(safety,`T.nav('todo')`);
 ok('Safety sees the truck',await until(safety,`T.qa('.card .plate').some(p=>p.textContent=='GJ16 AB 1234')`));
 await ev(safety,`T.click('[data-a=qadsend][data-id="${T1}"]')`);
 ok('sent to QAD, Safety OK is closed until QAD is done',await until(safety,`T.q('[data-a=safety][data-id="${T1}"][data-v=ok]')?.disabled===true&&T.toast().includes('sent to QAD')`));
 const qad=await page('qad');await open(qad,'qad1');await ev(qad,`T.nav('todo')`);
 ok('QAD sees only the truck sent by Safety',await until(qad,`T.qa('.card .plate').length==1`));
 await ev(qad,`T.click('[data-a=qaddone]')`);
 ok('QAD done',await until(qad,`T.toast().includes('QAD done')`));
 ok('Safety gets the QAD result live, OK is open again',await until(safety,`T.q('[data-a=safety][data-id="${T1}"][data-v=ok]')?.disabled===false`));
 await ev(gps,`T.click('[data-a=gps][data-id="${T1}"][data-v=yes]')`);
 ok('GPS Yes saved',await until(gps,`T.toast().includes('GPS marked Yes')`));
 await upload(safety,`#file-${T1}-safety`,PDF);
 ok('Safety adds a PDF',await until(safety,`(PICS['${T1}-safety']||[]).length==1`));
 await ev(safety,`T.click('[data-a=safety][data-id="${T1}"][data-v=ok]')`);
 ok('Safety OK saved with its file',await until(safety,`T.toast().includes('Safety marked OK')&&T.db().truck_photos.some(p=>p.stage=='safety'&&p.path.endsWith('.pdf'))`));
 await ev(sales,`T.nav('all')`);
 await ev(sales,`T.click('[data-a=prio][data-id="${T1}"][data-v="1"]')`);
 ok('Sales sets High',await until(sales,`T.toast().includes('priority is High')`));
 const gate=await page('gate');await open(gate,'gate1');
 ok('gate does not see the truck before Sales OK',await ev(gate,`(T.nav('ready'),!T.qa('.plate').some(p=>p.textContent=='GJ16 AB 1234'))`));
 await ev(sales,`T.nav('todo')`);await ev(sales,`T.click('[data-a=sales][data-id="${T1}"][data-v=ok]')`);
 ok('Sales OK: message says the gate can see it',await until(sales,`T.toast().includes('MG-1 can see GJ16 AB 1234')`),await ev(sales,`T.toast()`));
 ok('gate gets the High truck popup live, with tone',await until(gate,`document.getElementById('dlg').open&&document.getElementById('dlg').dataset.k=='pop'&&window.__beeps>0`));
 const gate2=await page('gate2');await open(gate2,'gate2');
 ok('the other gate gets no popup',await ev(gate2,`!document.getElementById('dlg').open`));
 await sleep(4300);
 ok('popup tone repeats until Call or Later',await ev(gate,`window.__beeps>=2`),await ev(gate,`window.__beeps`));
 await ev(gate,`T.click('#dlg [data-a=later]')`);
 ok('Later is saved with popup_later and the popup closes',await until(gate,`!document.getElementById('dlg').open&&T.db().popup_seen.some(x=>x.truck_id==${T1}&&x.priority==1)`));
 const mkt=await page('mkt');await open(mkt,'mkt1');
 await ev(mkt,`T.nav('prio')`);await ev(mkt,`T.click('[data-a=prio][data-id="${T1}"][data-v="2"]')`);
 ok('High to Urgent opens the popup again',await until(gate,`document.getElementById('dlg').open&&document.getElementById('dlg').textContent.includes('Urgent')`));
 const beeps=await ev(guard,`window.__beeps`);
 await ev(gate,`T.click('#dlg [data-a=call]')`);
 ok('Call to gate from the popup',await until(gate,`!document.getElementById('dlg').open&&T.db().trucks.find(t=>t.id==${T1}).called_at`));
 ok('guard gets the call live: tone and message with unit and gate',await until(guard,`window.__beeps>${beeps}&&T.toast().includes('called to MG-1, Unit-01')`),await ev(guard,`T.toast()`));
 await ev(guard,`T.nav('calls')`);
 ok('guard sees the called truck',await until(guard,`T.qa('.card .plate').some(p=>p.textContent=='GJ16 AB 1234')`));
 ok('priority cannot change after the call',await until(mkt,`(T.nav('prio'),!T.q('[data-a=prio][data-id="${T1}"]'))`));
 await ev(sales,`sb.rpc('set_priority',{p_truck:${T1},p_priority:0}).then(r=>window.__r=r.error?.message)`);
 ok('database refuses priority after the call',await until(sales,`window.__r=='This truck is already called.'`));
 await ev(gate,`T.nav('called')`);await ev(gate,`T.click('[data-a=close][data-id="${T1}"]')`);
 ok('gate entry closes the record',await until(gate,`T.toast().includes('is closed')&&T.db().trucks.find(t=>t.id==${T1}).closed_at`));
 ok('gate dashboard counts it as completed today',await until(gate,`(T.nav('home'),[...document.querySelectorAll('.stats button')].find(b=>b.textContent.includes('Completed today')).querySelector('b').textContent=='1')`));

 /* ---------- details with signed photo links ---------- */
 await ev(sales,`T.nav('all')`);await ev(sales,`T.click('.plate[data-id="${T1}"]')`);
 ok('truck details: history and photos with short-lived links',await until(sales,`document.querySelectorAll('#dbody .log li').length>=8&&!!document.querySelector('#dbody img[src*="exp=300"]')&&!!document.querySelector('#dbody a.f[href*="exp=300"]')`),await ev(sales,`document.getElementById('dbody').innerText.slice(0,300)`));
 await ev(sales,`T.click('#dbody [data-a=shut]')`);

 /* ---------- old trucks: only by Load more or search ---------- */
 ok('old completed trucks are not loaded at first',await ev(sales,`S.trucks.filter(t=>t.no.startsWith('OLD')).length==0`));
 await ev(sales,`T.click('.chip[data-id=closed]')`);
 await ev(sales,`T.click('[data-a=more]')`);
 ok('Load more brings 50 older trucks',await until(sales,`S.trucks.filter(t=>t.closed&&!today(t.closed)).length==50`));
 await ev(sales,`T.click('[data-a=more]')`);
 ok('second Load more brings the rest, then the button goes',await until(sales,`S.trucks.filter(t=>t.closed&&!today(t.closed)).length==61&&!T.q('[data-a=more]')`),await ev(sales,`S.trucks.length`));
 const sales2=await page('sales2');await open(sales2,'sales1');await ev(sales2,`T.nav('all')`);
 await ev(sales2,`T.type('q','zz98')`);
 ok('search finds an old completed truck in the database',await until(sales2,`T.qa('#list .plate').some(p=>p.textContent=='GJ01 ZZ 9876')`));

 /* ---------- inward truck and reject (stays on hold) ---------- */
 await ev(guard,`T.nav('entry')`);await ev(guard,`T.qa('.steps button')[0].click()`);await ev(guard,`T.click('[data-a=dir][data-id=in]')`);await ev(guard,`T.qa('.opt[data-a=unit]')[0].click()`);
 ok('inward shows only inward products',await until(guard,`T.qa('#plist label').length==1&&T.q('#plist').textContent.includes('Salt')`));
 await ev(guard,`T.qa('#plist input')[0].click()`);await ev(guard,`T.click('#next')`);
 await ev(guard,`T.type('no','MH04 CD 5678');T.type('driver','Shyam');T.type('phone','9123456780');T.click('#next')`);
 await upload(guard,'#cam-draft',PNG);await until(guard,`(PICS.draft||[]).length==1`);await ev(guard,`T.click('#next')`);await ev(guard,`T.click('[data-a=saveEntry]')`);
 ok('inward entry saved',await until(guard,`T.toast().includes('MH04 CD 5678 saved. The safety team')`));
 const T2=await ev(guard,`T.db().trucks.find(t=>t.truck_key=='MH04CD5678').id`);
 ok('GPS does not see the inward truck',await until(gps,`(T.nav('todo'),!T.qa('.plate').some(p=>p.textContent=='MH04 CD 5678'))`));
 await ev(safety,`T.nav('todo')`);await until(safety,`!!T.q('[data-a=safety][data-id="${T2}"]')`);
 await ev(safety,`T.click('[data-a=safety][data-id="${T2}"][data-v=no]')`);
 ok('Safety reject: truck on hold, gate does not see it',await until(safety,`T.toast().includes('on hold')`)&&await ev(gate,`(T.nav('ready'),!T.qa('.plate').some(p=>p.textContent=='MH04 CD 5678'))`));
 await ev(safety,`T.nav('done')`);await ev(safety,`T.click('[data-a=safety][data-id="${T2}"][data-v=ok]')`);
 ok('Safety can change the answer until called; inward is ready with Safety OK',await until(gate,`(T.nav('ready'),T.qa('.plate').some(p=>p.textContent=='MH04 CD 5678'))`));
 ok('no popup for a Normal truck',await ev(gate,`!document.getElementById('dlg').open`));

 /* ---------- a role cannot do the work of another role (fake copies the SQL rules) ---------- */
 const tries=[['guard','set_gps',{p_truck:T2,p_ok:true}],['gps','call_to_gate',{p_truck:T2}],['sales','create_entry',{p_direction:'in',p_products:[],p_truck_no:'X',p_driver_name:'x',p_driver_mobile:'1'}],['gate2','call_to_gate',{p_truck:T2}],['qad','set_sales',{p_truck:T2,p_ok:true}]];
 for(const [who,fn,args] of tries){const m=await ev(pages[who],`sb.rpc('${fn}',${JSON.stringify(args)}).then(r=>r.error?.message||'ALLOWED')`);ok(`${who} cannot run ${fn} (${m})`,m!='ALLOWED')}
 ok('browser cannot change the trucks table directly',await ev(guard,`sb.from('trucks').update({safety:'ok'}).eq('id',${T2}).then(r=>!!r.error)`));

 /* ---------- connection lost and back ---------- */
 await ev(gate,`__fake.liveOff=true;dispatchEvent(new Event('offline'))`);
 await ev(mkt,`sb.rpc('set_priority',{p_truck:${T2},p_priority:1})`);
 await sleep(800);
 ok('without live updates the gate has not seen the change yet',await ev(gate,`!document.getElementById('dlg').open`));
 await ev(gate,`__fake.liveOff=false;dispatchEvent(new Event('online'))`);
 ok('internet back: data loads again and the popup opens',await until(gate,`document.getElementById('dlg').open&&document.getElementById('dlg').textContent.includes('MH04 CD 5678')`));
 await ev(gate,`document.getElementById('dlg').dispatchEvent(new Event('cancel',{cancelable:true}))`);
 ok('Esc on the popup counts as Later',await until(gate,`!document.getElementById('dlg').open&&T.db().popup_seen.some(x=>x.truck_id==${T2})`));
 await send('Page.reload',{},gate.s);await until(gate,`document.readyState=='complete'&&typeof S!='undefined'&&S.ready`);await ev(gate,HELP);
 ok('app opened again: data loads, the seen popup stays closed',await until(gate,`(T.nav('ready'),T.qa('.plate').some(p=>p.textContent=='MH04 CD 5678'))`)&&await ev(gate,`!document.getElementById('dlg').open`));

 /* ---------- sign out clears the data ---------- */
 await ev(qad,`T.click('[data-a=logout]')`);
 ok('sign out shows the login and clears trucks',await until(qad,`!!document.getElementById('loginForm')&&S.trucks.length==0`));

 /* ---------- each parking has its own units ---------- */
 const unitsShown=async p=>{await ev(p,`T.nav('entry');U.draft=blankDraft();U.draft.dir='out';U.draft.step=2;draw(1)`);return ev(p,`T.qa('.opt[data-a=unit]').map(b=>b.firstChild.textContent).join(',')`)};
 let u=await unitsShown(guard);ok('Birla guard sees only the units of Birla',u=='Unit-01,Unit-03',u);
 const guard2=await page('guard2',360,740);await open(guard2,'guard2');
 u=await unitsShown(guard2);ok('Kota guard sees the units of Kota; Unit-01 is in both parkings',u=='Unit-01,Unit-4',u);
 const guard3=await page('guard3',360,740);await open(guard3,'guard3');
 u=await unitsShown(guard3);ok('parking without units: guard gets the message, no unit buttons',u==''&&await ev(guard3,`T.q('.stepb').textContent.includes('No units are assigned to your parking. Ask the admin.')`),u);
 await ev(admin,`T.nav('setup')`);
 ok('Setup: parking without units shows "No units assigned"',await until(admin,`(()=>{const pk=T.qa('.pk');const of=n=>pk.find(x=>x.querySelector('strong').textContent==n);return of('Empty yard').textContent.includes('No units assigned')&&!of('Birla').textContent.includes('No units assigned')&&of('Birla').querySelectorAll('input:checked').length==2})()`));
 ok('database refuses a truck for a unit not assigned to the parking',await ev(guard,`sb.rpc('create_entry',{p_direction:'in',p_products:[T.db().products.find(p=>p.name=='SAND').id],p_truck_no:'RJ14 AA 1111',p_driver_name:'A',p_driver_mobile:'9000000009',p_photos:[]}).then(r=>r.error?.message)`)=='This unit is not assigned to your parking.');
 const pid=n=>`T.db().parkings.find(p=>p.name=='${n}').id`,unid=n=>`T.db().units.find(u=>u.name=='${n}').id`;
 await ev(admin,`document.getElementById('pu-'+${pid('Birla')}+'-'+${unid('Unit-4')}).click()`);
 ok('tick adds the unit (insert)',await until(admin,`T.db().parking_units.some(x=>x.parking_id==${pid('Birla')}&&x.unit_id==${unid('Unit-4')})&&T.toast().includes('Unit-4 added to Birla')`));
 ok('Birla guard gets the new unit live',await until(guard,`T.qa('.opt[data-a=unit]').map(b=>b.firstChild.textContent).join(',')=='Unit-01,Unit-03,Unit-4'`),await ev(guard,`T.qa('.opt[data-a=unit]').map(b=>b.firstChild.textContent).join(',')`));
 await ev(admin,`document.getElementById('pu-'+${pid('Birla')}+'-'+${unid('Unit-03')}).click()`);
 ok('untick removes the unit (delete)',await until(admin,`!T.db().parking_units.some(x=>x.parking_id==${pid('Birla')}&&x.unit_id==${unid('Unit-03')})&&T.toast().includes('Unit-03 removed from Birla')`));
 ok('Birla guard loses the unit live; Kota keeps its own',await until(guard,`T.qa('.opt[data-a=unit]').map(b=>b.firstChild.textContent).join(',')=='Unit-01,Unit-4'`)&&(await unitsShown(guard2))=='Unit-01,Unit-4');
 await ev(admin,`T.type('kname','Nagda');document.getElementById('nu-'+${unid('Unit-03')}).click();T.click('[data-a=addParking]')`);
 ok('new parking is saved with the units ticked in the form',await until(admin,`(()=>{const p=T.db().parkings.find(p=>p.name=='Nagda');return p&&T.db().parking_units.filter(x=>x.parking_id==p.id).map(x=>x.unit_id).join()==${unid('Unit-03')}&&T.toast().includes('Nagda added')})()`));
 ok('the form is empty again after the new parking',await ev(admin,`!document.getElementById('kname').value&&!T.qa('[data-nu]').some(i=>i.checked)`));
 await ev(admin,`(()=>{const b=T.qa('.pk').find(x=>x.querySelector('strong').textContent=='Nagda').querySelector('[data-a=del]');b.click();return 1})()`);
 await ev(admin,`(()=>{T.qa('.pk').find(x=>x.querySelector('strong').textContent=='Nagda').querySelector('[data-a=del]').click();return 1})()`);
 ok('deleting a parking removes its unit assignments too (fake copies on delete cascade)',await until(admin,`!T.db().parkings.some(p=>p.name=='Nagda')&&T.db().parking_units.every(x=>T.db().parkings.some(p=>p.id==x.parking_id))`));
 await ev(guard3,`sessionStorage.setItem('fakeFailTable','parking_units')`);await send('Page.reload',{},guard3.s);await until(guard3,`document.readyState=='complete'&&typeof D!='undefined'`);
 ok('units of the parking cannot load: error shown, no units listed',await until(guard3,`document.querySelector('main')?.textContent.includes('Cannot load the data')&&!document.querySelector('.opt[data-a=unit]')`),await ev(guard3,`document.querySelector('main')?.textContent.slice(0,80)`));

 /* ---------- http on a phone (192.168.x.x): no crypto.randomUUID ---------- */
 /* the page is opened over plain http on this computer's network address, like a phone on Wi-Fi */
 const LAN=Object.values(os.networkInterfaces()).flat().find(a=>a&&a.family=='IPv4'&&!a.internal)?.address;
 if(!LAN)ok('http on a LAN address: no network address on this computer, check skipped',true);
 else{const lan=await page('lan',360,740),LB=`http://${LAN}:${PORT}`;
  await send('Page.navigate',{url:LB+'/__blank'},lan.s);await until(lan,`location.pathname=='/__blank'&&document.readyState=='complete'`);
  await ev(lan,`localStorage.setItem('fakedb',${JSON.stringify(JSON.stringify(seed()))});sessionStorage.setItem('fakesession',JSON.parse(localStorage.getItem('fakedb')).users.find(u=>u.email.startsWith('guard1')).id)`);
  await send('Page.navigate',{url:LB+'/__test.html'},lan.s);await until(lan,`document.readyState=='complete'&&typeof sb!='undefined'`);await ev(lan,HELP);
  ok('http LAN page: not a secure context, crypto.randomUUID missing',await ev(lan,`!isSecureContext&&typeof crypto.randomUUID!='function'`));
  ok('http LAN page: guard is signed in and the app loads',await until(lan,`!!document.querySelector('nav')&&S.ready&&D.ready`));
  await ev(lan,`T.nav('entry')`);await ev(lan,`T.click('[data-a=dir][data-id=out]')`);await ev(lan,`T.qa('.opt[data-a=unit]')[0].click()`);await ev(lan,`T.qa('#plist input')[0].click()`);await ev(lan,`T.click('#next')`);
  await ev(lan,`T.type('no','KA01 HT 4321');T.type('driver','Lan');T.type('phone','9988776655');T.click('#next')`);
  await upload(lan,'#cam-draft',PNG);await until(lan,`(PICS.draft||[]).length==1`);await ev(lan,`T.click('#next')`);await ev(lan,`T.click('[data-a=saveEntry]')`);
  ok('http LAN page: photo uploads with a random name and the entry is saved',await until(lan,`T.toast().includes('KA01 HT 4321 saved')&&T.db().truck_photos.some(p=>new RegExp('^'+ME.id+'/[0-9a-f]{32}\\.jpg$').test(p.path))`),await ev(lan,`T.toast()+' | '+(T.q('.stepb .err')?.textContent||'')+' | '+JSON.stringify(T.db().objects)`));}
 /* ---------- 360 px: no sideways scroll ---------- */
 const tabs={guard:['home','entry','calls','mine'],gps:['home','todo','done'],safety:['home','todo','done'],sales:['home','todo','done','all'],mkt:['home','prio','all'],gate:['home','ready','called','closed'],admin:['home','setup','products','users']};
 for(const [name,list] of Object.entries(tabs)){const p=pages[name];
  await send('Emulation.setDeviceMetricsOverride',{width:360,height:740,deviceScaleFactor:1,mobile:true},p.s);await sleep(150);
  for(const t of list){await ev(p,`T.nav('${t}')`);await sleep(60);const o=await ev(p,`T.overflow()`);ok(`360 px ${name}/${t}: no sideways scroll`,o===0,o)}}
 for(const st of [1,2,3,4,5,6]){await ev(guard,`T.nav('entry');U.draft.step=${st};draw(1)`);const o=await ev(guard,`T.overflow()`);ok(`360 px guard entry step ${st}: no sideways scroll`,o===0,o)}
 ok('self-check: the width test does catch a too wide element',await ev(guard,`(()=>{const d=document.createElement('div');d.style.width='420px';d.style.height='1px';document.querySelector('main').append(d);const o=T.overflow();d.remove();return o!==0})()`));
 await ev(guard,`T.nav('home')`);
 ok('guard buttons are big on phone (at least 48 px)',await ev(guard,`T.qa('main .btn').every(b=>b.getBoundingClientRect().height>=48)`));
 ok('GPS buttons are big on phone',await ev(gps,`(T.nav('home'),T.qa('main .card .btn').every(b=>b.getBoundingClientRect().height>=48))`));

 for(const name of Object.keys(pages)){const e=errorsOf(name).filter(x=>!/favicon|ERR_|Failed to load resource/.test(x||''));ok(`no script errors in the ${name} tab`,!e.length,e.join(' || ').slice(0,400))}
}catch(e){ok('test run finished without a crash',false,e.stack)}
console.log(results.join('\n'));console.log(`\n${results.length-failed} passed, ${failed} failed`);
ws.close();server.close();chrome.kill();await new Promise(r=>chrome.exitCode!=null?r():chrome.once('exit',r));try{fs.rmSync(TMP,{recursive:true,force:true})}catch(e){}process.exit(failed?1:0);
