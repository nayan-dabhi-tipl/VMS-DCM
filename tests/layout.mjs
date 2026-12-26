import {ok,seed,seedInto,page,open,ev,until,send,sleep,resize,run,HELP,id,fs,path} from './lib.mjs';
/* Every screen at 360, 768 and 1440 px: nothing cut at the side, form fields and buttons in one line.
   Pictures too: SHOTS=/some/folder node tests/run.mjs layout
   Only some users: WHO=guard1,mkt1 (pictures are faster when several runs share the users) */
const SHOTS=process.env.SHOTS;if(SHOTS)fs.mkdirSync(SHOTS,{recursive:true});
function data(){
 const d=seed(),P=d.parkings[0],[U1]=d.units,[G1]=d.gates,pr=d.products,ago=m=>new Date(Date.now()-m*6e4).toISOString();
 d.units.push({id:id(),name:'Unit-05 Chlor Alkali'});d.gates.push({id:id(),unit_id:d.units.at(-1).id,name:'Chlor Alkali main gate'});
 pr.push({id:id(),gate_id:G1.id,direction:'out',name:'(EXPORT)Caustic Soda Flakes 25 kg bags'});
 const [C1,C2]=d.customers;C1.name='Gujarat Narmada Valley Fertilizers and Chemicals Limited';
 d.customer_priorities.push({customer_id:C1.id,product_id:pr.at(-1).id,priority:2},{customer_id:C2.id,product_id:pr[0].id,priority:1});
 const add=(no,dir,x={})=>{const n=++d.seq,out=dir=='out',p=out?pr.at(-1):pr[3];
  d.trucks.push({id:n,truck_no:no,truck_key:no.replace(/ /g,''),direction:dir,unit_id:U1.id,gate_id:G1.id,parking_id:P.id,unit_name:U1.name,gate_name:G1.name,parking_name:P.name,driver_name:'Rameshbhai Parmar',driver_mobile:'9876543210',gps:out?'pending':null,safety:'pending',sales:out?'pending':null,qad:null,customer_id:out?C1.id:null,customer_name:out?C1.name:null,priority:0,priority_by:null,entered_at:ago(n*7),called_at:null,closed_at:null,...x});
  d.truck_products.push({truck_id:n,product_id:p.id,product_name:p.name})};
 add('GJ16 AB 1001','out');add('GJ16 AB 1002','out',{qad:'sent',priority:1,priority_by:'Sales 1'});add('GJ16 AB 1003','in',{qad:'done'});
 add('GJ16 AB 1004','out',{gps:'yes',safety:'ok',sales:'no',qad:'done'});add('GJ16 AB 1005','out',{gps:'no'});add('GJ16 AB 1006','out',{gps:'yes',safety:'ok',sales:'ok',priority:2});
 add('MH04 CD 1007','in',{safety:'ok'});add('MH04 CD 1008','in',{safety:'ok',called_at:ago(3)});add('GJ16 AB 1009','out',{gps:'yes',safety:'ok',sales:'ok',called_at:ago(20),closed_at:ago(1)});
 return d}
/* cut: text or a control that does not fit in its own box or in the page */
const CUT=`(()=>{const o=T.overflow();if(o)return o;const bad=T.qa('#view button,#view td,#view th,#view strong,#view .tag,#view label,#view dd').find(e=>e.getClientRects().length&&!e.closest('[hidden]')&&getComputedStyle(e).position!='absolute'&&getComputedStyle(e).display!='inline'&&e.scrollWidth>e.clientWidth+1);return bad?'cut: '+bad.tagName+'.'+bad.className+' '+bad.textContent.slice(0,40):0})()`;
/* line: controls that share a row of the form have the same top and bottom; the labels are above */
const LINE=`(()=>{for(const f of T.qa('.fields,.filters')){const c=[...f.querySelectorAll('input:not([type=checkbox]),select,.btn')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());
 for(const a of c)for(const b of c)if(a.top<b.bottom-1&&b.top<a.bottom-1&&(Math.abs(a.top-b.top)>1||Math.abs(a.bottom-b.bottom)>1))return 'not in one line: '+[a.top,a.bottom,b.top,b.bottom].map(Math.round).join()}
 for(const l of T.qa('.fields label')){const t=l.querySelector('.lab'),i=l.querySelector('input,select');if(t&&i&&t.getClientRects().length&&t.getBoundingClientRect().bottom>i.getBoundingClientRect().top)return 'label not above '+i.id}return 0})()`;
const SIZES=[[360,740],[768,1024],[1440,900]];
const TABS={guard1:['home','calls','mine'],gps1:['home','todo','done'],safety1:['home','todo','done'],qad1:['home','todo','done'],sales1:['home','todo','done','all'],mkt1:['home','prio','rules','all'],gate1:['home','ready','called','closed'],
 vmsadmin:['home','setup/parking','setup/units','setup/gates','setup/rules','products','customers','users']};
const WHO=process.env.WHO?.split(','),USERS=Object.entries(TABS).filter(([w])=>!WHO||WHO.includes(w));
run(async()=>{
 const first=await page('login');await seedInto(first,data());
 const look=async(p,name)=>{for(const [w,h] of SIZES){await resize(p,w,h);await sleep(80);
  const c=await ev(p,CUT),l=await ev(p,LINE);ok(`${w} px ${name}: nothing cut`,c===0,c);if(l!==0||/setup|products|customers|rules|users|entry 5|all/.test(name))ok(`${w} px ${name}: fields and buttons in one line`,l===0,l);
  if(SHOTS){const full=await ev(p,`(m=>m?Math.max(innerHeight,innerHeight+m.scrollHeight-m.clientHeight):innerHeight)(document.querySelector('main'))`);await resize(p,w,Math.min(full,2600));await send('Page.bringToFront',{},p.s);
   const {data}=await send('Page.captureScreenshot',{format:'png'},p.s);fs.writeFileSync(path.join(SHOTS,`${name.replace(/[^a-z0-9]+/g,'-')}-${w}.png`),Buffer.from(data,'base64'))}}};
 await open(first);await look(first,'login');
 const user=async([who,tabs])=>{const p=await page(who);await open(p,who);await ev(p,`pop=()=>{};$('dlg').open&&$('dlg').close()`);
  for(const t of tabs){const [a,b]=t.split('/');await ev(p,`T.nav('${a}')${b?`;T.click('[data-a=stab][data-id=${b}]')`:''}`);await look(p,who+' '+t)}
  if(who=='vmsadmin'){await resize(p,360,740);await ev(p,`T.nav('users');T.qa('main [data-a=active]')[0].click()`);await look(p,'users, tap again');
   await ev(p,`T.nav('setup');T.click('[data-a=stab][data-id=units]')`);await resize(p,360,740);
   ok('360 px: each table row is a card, the head is hidden',await ev(p,`getComputedStyle(T.q('main thead')).display=='none'&&T.qa('main tbody tr').every(r=>parseFloat(getComputedStyle(r).borderTopWidth)==1)`));
   await resize(p,1440,900);ok('1440 px: a normal table',await ev(p,`getComputedStyle(T.q('main thead')).display=='table-header-group'`))}
  if(who=='guard1'){for(const s of [1,2,3,4,5,6,7]){await ev(p,`T.nav('entry');Object.assign(U.draft,{dir:'out',unit:D.units[0].id,items:[prodId()],customer:D.customers.find(c=>c.name.startsWith('Gujarat')).id,no:'GJ16 ZZ 4321',driver:'Raju',phone:'9876543210',step:${s}});D.need.guard=false;draw(1);function prodId(){return D.products.find(p=>p.name.startsWith('(EXPORT)')).id}`);await look(p,'entry '+s)}
   await ev(p,`T.nav('password')`).catch(()=>ev(p,`T.click('[data-a=tab][data-id=password]')`));await look(p,'change password');
   await resize(p,360,740);await ev(p,`T.nav('home')`);ok('guard buttons are big on phone (at least 48 px)',await ev(p,`T.qa('main .btn').every(b=>b.getBoundingClientRect().height>=48)`));
   ok('self-check: the width test does catch a too wide element',await ev(p,`(()=>{const d=document.createElement('div');d.style.width='420px';d.style.height='1px';document.querySelector('main').append(d);const o=T.overflow();d.remove();return o!==0})()`))}
  if(who=='gate1'){await resize(p,360,740);await ev(p,`location.reload()`);await sleep(300);await until(p,`document.readyState=='complete'&&typeof S!='undefined'&&S.ready&&document.getElementById('dlg').open`);await ev(p,HELP);
   for(const [w,h] of SIZES){await resize(p,w,h);await sleep(80);const c=await ev(p,`(d=>d.scrollWidth>d.clientWidth+1?'popup is cut':d.textContent.includes('Gujarat Narmada')?0:'no customer')(document.getElementById('dlg'))`);ok(`${w} px popup with a customer: nothing cut`,c===0,c);
    if(SHOTS){await send('Page.bringToFront',{},p.s);const {data}=await send('Page.captureScreenshot',{format:'png'},p.s);fs.writeFileSync(path.join(SHOTS,`popup-${w}.png`),Buffer.from(data,'base64'))}}}
  if(who=='gps1'){await resize(p,360,740);await ev(p,`T.nav('todo')`);ok('GPS buttons are big on phone',await ev(p,`T.qa('main .card .btn').every(b=>b.getBoundingClientRect().height>=48)`))}};
 /* a picture needs its tab in front, so with SHOTS one user after the other */
 if(SHOTS)for(const x of USERS)await user(x);else await Promise.all(USERS.map(user));
});
