/* Vehicle Management System: screens and actions. Data functions are in store.js, fixed lists in config.js. */
const $=i=>document.getElementById(i),E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const MIN=6e4;
const ATPARK=['guard','gps','safety'];
const NAV={guard:[['home','Dashboard','home'],['entry','New entry','plus'],['calls','Called','phone'],['mine','My parking','list']],
gps:[['home','Dashboard','home'],['todo','To do','check'],['done','Done','list']],
safety:[['home','Dashboard','home'],['todo','To check','check'],['done','Done','list']],
qad:[['home','Dashboard','home'],['todo','To do','check'],['done','Done','list']],
sales:[['home','Dashboard','home'],['todo','To verify','check'],['done','Verified','list'],['all','All trucks','truck']],
marketing:[['home','Dashboard','home'],['prio','Priority','star'],['all','All trucks','truck']],
gate:[['home','Dashboard','home'],['ready','Ready','truck'],['called','Gate entry','gate'],['closed','Completed','list']],
admin:[['home','Dashboard','home'],['setup','Setup','gate'],['products','Products','box'],['users','Users','user']]};
const ICON={home:'M4 11l8-7 8 7v9h-5v-6H9v6H4z',plus:'M12 5v14M5 12h14',phone:'M6 3h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2',list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',check:'M4 12l5 5L20 6',star:'M12 3l3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 10l6-1z',truck:'M2 6h12v11H2zM14 10h4l4 4v3h-8M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4',gate:'M4 21V4M4 9h17M9 9v4M15 9v4M2 21h5',user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',box:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'};
const blank=()=>({dir:'',unit:'',items:[],no:'',driver:'',phone:'',docs:[],err:''});

const unitName=id=>D.units.find(u=>u.id==id)?.name||'';
const me=()=>ME&&!ME.must_change_password?{id:ME.id,name:ME.name,role:ME.role,parking:'',gate:''}:null,truck=id=>S.trucks.find(t=>t.id==id);
const isReady=t=>t.safety=='ok'&&(t.dir=='in'||(t.gps=='yes'&&t.sales=='ok'));
const isHeld=t=>[t.gps,t.safety,t.sales].includes('no');
const stat=t=>t.closed?['Completed','ok']:t.called?['Called to '+t.gate,'info']:isHeld(t)?['On hold','no']:isReady(t)?['Ready','ok']:['In progress','wait'];
const order=(a,b)=>b.prio-a.prio||a.t-b.t;
const time=ms=>new Date(ms).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
const waited=t=>{const m=Math.max(0,Math.round(((t.closed||Date.now())-t.t)/MIN));return m<60?m+' min':Math.floor(m/60)+' h '+m%60+' min'};
const pn=n=>n.startsWith('(EXPORT)')?`<span class="exp">Export</span>${E(n.slice(8))}`:E(n);
const items=t=>t.items.map(pn).join(', ');
const dirTag=t=>`<span class="tag info">${t.dir=='out'?'Outward':'Inward'}</span>`;
const tag=([a,b])=>`<span class="tag ${b}">${E(a)}</span>`;
const prioTag=t=>t.prio?`<span class="tag ${t.prio==2?'no':'wait'}">${PRIO[t.prio]}</span>`:'';
const btn=(a,id,l,c='',x='')=>`<button class="btn ${c}" data-a="${a}" data-id="${E(id)}" ${x}>${l}</button>`;
const DL=o=>`<dl>${o.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const none=(b,p)=>`<div class="empty"><b>${b}</b>${p}</div>`;
const plate=(t,open)=>open?`<button class="plate" data-a="open" data-id="${t.id}" aria-label="Details of ${E(t.no)}">${E(t.no)}</button>`:`<span class="plate">${E(t.no)}</span>`;
const card=(t,side,info,acts,open)=>`<article class="card"><div class="top">${plate(t,open)}${side}</div>${DL(info)}${acts?`<div class="acts">${acts}</div>`:''}</article>`;
let limit=0;
const cards=(l,f,b,p)=>l.length?`<div class="cards">${(limit?l.slice(0,limit):l).map(f).join('')}</div>`:none(b,p);
function track(t){
 const c=v=>v=='yes'||v=='ok'||v===true?'d':v=='no'?'x':'',s=[['Entry',true]];
 if(t.dir=='out')s.push(['GPS',t.gps]);if(t.qad)s.push(['QAD',t.qad=='done']);s.push(['Safety',t.safety]);if(t.dir=='out')s.push(['Sales',t.sales]);
 s.push(['Called',!!t.called],['Gate',!!t.closed]);
 return`<ol class="track">${s.map(([l,v])=>`<li class="${c(v)}">${l}<span hidden>${c(v)=='d'?' done':c(v)=='x'?' not OK':' pending'}</span></li>`).join('')}</ol>`}
const prioCtl=t=>t.called?`<div class="sub">${t.prio?'Priority was '+PRIO[t.prio]:'Normal priority'}</div>`:`<div><div class="prio" role="group" aria-label="Priority of ${E(t.no)}">${PRIO.map((p,i)=>`<button data-a="prio" data-id="${t.id}" data-v="${i}" aria-pressed="${t.prio==i}">${p}</button>`).join('')}</div>${t.prioBy?`<div class="sub">Set by ${E(t.prioBy)}</div>`:''}</div>`;
const row=(t,p)=>`<article class="row"><div>${plate(t,1)}<div class="sub">${t.dir=='out'?'Outward':'Inward'}, ${waited(t)}</div></div><div><strong>${items(t)}</strong><div class="sub">${E(unitName(t.unit))}, ${E(t.gate)}</div></div>${track(t)}${p?prioCtl(t):`<div>${tag(stat(t))}</div>`}</article>`;
const wideRow=t=>`<article class="row"><div>${plate(t,1)}<div class="sub">${t.dir=='out'?'Outward':'Inward'}, ${waited(t)}</div></div><div><strong>${items(t)}</strong><div class="sub">${E(unitName(t.unit))}, ${E(t.gate)}, ${E(t.parking)} parking</div></div>${track(t)}<div>${tag(stat(t))} ${prioTag(t)}</div></article>`;

/* what each role still has to do */
function scope(){const u=me();return S.trucks.filter(t=>!ATPARK.includes(u.role)||t.parking==u.parking)}
function queue(role,tab){
 const T=scope(),u=me(),open=t=>!t.closed&&!t.called;
 return({
 'guard/calls':()=>T.filter(t=>t.called&&!t.closed).sort((a,b)=>a.called-b.called),
 'gps/todo':()=>T.filter(t=>t.dir=='out'&&open(t)&&t.gps=='pending'),'gps/done':()=>T.filter(t=>t.dir=='out'&&open(t)&&t.gps!='pending'),
 'safety/todo':()=>T.filter(t=>open(t)&&t.safety=='pending'),'safety/done':()=>T.filter(t=>open(t)&&t.safety!='pending'),
 'qad/todo':()=>T.filter(t=>t.qad=='sent'),'qad/done':()=>T.filter(t=>t.qad=='done'),
 'sales/todo':()=>T.filter(t=>t.dir=='out'&&open(t)&&t.sales=='pending'),'sales/done':()=>T.filter(t=>t.dir=='out'&&open(t)&&t.sales!='pending'),
 'marketing/prio':()=>T.filter(open),
 'gate/ready':()=>T.filter(t=>t.gate==u.gate&&open(t)&&isReady(t)),'gate/called':()=>T.filter(t=>t.gate==u.gate&&t.called&&!t.closed),'gate/closed':()=>T.filter(t=>t.gate==u.gate&&t.closed)
 }[role+'/'+tab]||(()=>[]))().sort(tab=='calls'?(a,b)=>a.called-b.called:order)}
const BADGE=['calls','todo','ready','called'];

const HEAD={'guard/calls':['Called trucks','A gate has asked for these trucks. Call the driver and send the truck.'],'guard/mine':['My parking','Every truck entered at this parking and where it stands.'],
'gps/todo':['GPS to do','Finish the GPS work on the truck, then choose Yes or No.'],'gps/done':['GPS done','You can change the answer until the truck is called.'],
'safety/todo':['Safety check','Check the truck. Send it to QAD first if it needs QAD.'],'safety/done':['Safety done','You can change the answer until the truck is called.'],
'qad/todo':['QAD to do','Trucks the safety team sent for QAD.'],'qad/done':['QAD done','The safety team can see these results.'],
'sales/todo':['Verify trucks','Match the product with your own system, then mark it OK.'],'sales/done':['Verified trucks','You can change the answer until the truck is called.'],
'sales/all':['All trucks','Live status of every truck. Set priority until it is called.'],'marketing/prio':['Set priority','Trucks not called yet. Sales can also change this priority.'],'marketing/all':['All trucks','Live status of every truck, in both parkings.'],
'gate/ready':['Ready trucks','All approvals are done. The highest priority is on top.'],'gate/called':['Gate entry','Called trucks. Save the entry when the truck reaches your gate.'],'gate/closed':['Completed','Trucks with a closed record at this gate.'],
'admin/setup':['Setup','Add parking, units and gates first. Products and users come after this.'],'admin/users':['Users','The parking or gate is fixed when the user is created.'],'admin/products':['Products','Unit, gate and type here decide what the guard can select.']};

const listOf=()=>{const q=U.q.toLowerCase().replace(/\s/g,''),hit=t=>!q||(t.no+t.driver+t.items.join('')+t.gate).toLowerCase().replace(/\s/g,'').includes(q);
 const f={all:()=>1,wait:t=>!t.called&&!isReady(t)&&!isHeld(t),hold:t=>!t.called&&isHeld(t),ready:t=>!t.called&&isReady(t),called:t=>t.called&&!t.closed,closed:t=>t.closed}[U.f]||(()=>1);
 const l=scope().filter(t=>hit(t)&&f(t)).sort((a,b)=>(!!a.closed-!!b.closed)||order(a,b)),p=me().role=='sales';
 return l.length?l.map(t=>me().role=='sales'?row(t,1):wideRow(t)).join(''):none('No trucks found','Change the search or the filter.')};
const allView=()=>`<div class="filters"><input id="q" type="search" placeholder="Search truck, driver, product or gate" aria-label="Search trucks" value="${E(U.q)}">${[['all','All'],['wait','In progress'],['hold','On hold'],['ready','Ready'],['called','Called'],['closed','Completed']].map(([k,l])=>`<button class="chip" data-a="filter" data-id="${k}" aria-pressed="${U.f==k}">${l}</button>`).join('')}</div><div class="rows" id="list">${listOf()}</div>`;

function plist(){
 const d=U.draft,q=U.pq?.toLowerCase()||'',all=D.products.filter(p=>p.unit==d.unit&&p.dir==d.dir),g=all.find(p=>d.items.includes(p.name))?.gate;
 const l=all.filter(p=>p.name.toLowerCase().includes(q));
 return l.map(p=>`<label><input type="checkbox" data-c="item" value="${E(p.name)}" ${d.items.includes(p.name)?'checked':''} ${g&&g!=p.gate?'disabled':''}><span>${pn(p.name)}</span><i>${E(p.gate)}</i></label>`).join('')||'<p>No product with this name.</p>'}
const dgate=()=>{const d=U.draft;return D.products.find(p=>p.unit==d.unit&&p.dir==d.dir&&d.items.includes(p.name))?.gate||''};
/* photo and file upload: camera on phone and tablet, or a file */
const pics=(docs,where)=>docs.length?`<div class="pics">${docs.map((d,i)=>`<figure>${d.src.startsWith('data:image')?`<img src="${E(d.src)}" alt="${E(d.name)}">`:`<a class="f" href="${E(d.src)}" download="${E(d.name)}">PDF</a>`}${where?`<button data-a="unpic" data-id="${where}" data-v="${i}">Remove</button>`:`<figcaption>${E(d.by||'')}</figcaption>`}</figure>`).join('')}</div>`:'';
const uploader=(where,docs)=>`<div><div class="up"><label>Take photo<input type="file" id="cam-${where}" data-up="${where}" accept="image/*" capture="environment"></label><label>Choose file<input type="file" id="file-${where}" data-up="${where}" accept="image/*,application/pdf" multiple></label></div>${pics(docs,where)}</div>`;
const mine=(t,role)=>U.pics[t.id+'-'+role]||[];
const read=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});
async function shrink(f){
 if(f.type=='application/pdf'){if(f.size>4e5)throw Error('PDF must be smaller than 400 KB in this test version.');return read(f)}
 const img=new Image();img.src=await read(f);try{await img.decode()}catch(e){throw Error('This file is not a photo or PDF.')}
 const k=Math.min(1,1000/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.6)}

const STEPS=['Type','Unit','Product','Truck','Photo','Review'];
const key=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),digits=s=>s.replace(/\D/g,'');
function problem(n){const d=U.draft;
 return n==1?(d.dir?'':'Select outward or inward.'):n==2?(d.unit?'':'Select a unit.'):n==3?(d.items.length?'':'Select at least one product.'):n==4?(key(d.no).length<6?'Enter the full truck number.':S.trucks.some(t=>!t.closed&&key(t.no)==key(d.no))?'This truck already has an open entry.':!d.driver.trim()?'Enter the driver name.':digits(d.phone).length!=10?'Enter a 10 digit mobile number.':''):n==5?(D.need.guard&&!d.docs.length?'Add a photo or file of the letter / PO.':''):''}
const reach=()=>{let n=1;while(n<6&&!problem(n))n++;return n};
function entry(){
 const d=U.draft,max=reach(),st=Math.min(d.step||1,max),n=u=>D.products.filter(p=>p.unit==u&&p.dir==d.dir).length,type=d.dir=='out'?'Outward':'Inward';d.step=st;
 const many=new Set(D.products.filter(p=>p.unit==d.unit&&p.dir==d.dir).map(p=>p.gate)).size>1;
 const f=(k,l,x)=>`<label><span class="lab">${l} *</span><input id="${k}" data-d="${k}" required autocomplete="off" ${x} value="${E(d[k])}"></label>`;
 const B=[()=>`<h2 id="sh" tabindex="-1">Is the truck outward or inward?</h2><p>Select one to continue.</p><div class="pick two">${[['out','Outward','Came to pick up material'],['in','Inward','Came to deliver material']].map(([k,a,b])=>`<button class="opt" data-a="dir" data-id="${k}" aria-pressed="${d.dir==k}">${a}<small>${b}</small></button>`).join('')}</div>`,
 ()=>`<h2 id="sh" tabindex="-1">Which unit is the truck going to?</h2><p>${type} truck. If the driver does not know, check the product on the letter or PO.</p><div class="pick">${D.units.map(({id:k,name:l})=>`<button class="opt" data-a="unit" data-id="${k}" aria-pressed="${d.unit==k}" ${n(k)?'':'disabled'}>${l}<small>${n(k)?n(k)+(n(k)>1?' products':' product'):'No products'}</small></button>`).join('')}</div>`,
 ()=>`<h2 id="sh" tabindex="-1">Which product?</h2><p>${type} products of ${E(unitName(d.unit))}. Select one or more.</p><input id="pq" type="search" placeholder="Search product" aria-label="Search product" value="${E(U.pq||'')}"><div class="plist" id="plist">${plist()}</div>${many?'<p style="color:var(--mute);font-size:14px;margin-top:12px">Products of one gate can go together. The rule for two gates is waiting for the client.</p>':''}`,
 ()=>`<h2 id="sh" tabindex="-1">Truck and driver details</h2><p>All fields are required.</p><div class="fields">${f('no','Truck number','autocapitalize="characters" placeholder="GJ16 AB 1234"')}${f('driver','Driver name','')}${f('phone','Driver mobile','type="tel" inputmode="numeric" placeholder="10 digits"')}</div>`,
 ()=>`<h2 id="sh" tabindex="-1">Photo of the letter / PO</h2><p>${D.need.guard?'At least one photo or file is required.':'Optional.'}</p>${uploader('draft',d.docs)}`,
 ()=>`<h2 id="sh" tabindex="-1">Check and save</h2><p>${E(me().parking)} parking</p><div class="rev">${[['Type',type,1],['Unit',E(unitName(d.unit)),2],['Product',d.items.map(pn).join(', '),3],['Gate',E(dgate()),0],['Truck',E(d.no.trim().toUpperCase()),4],['Driver',E(d.driver),4],['Mobile',E(d.phone),4],['Photos',d.docs.length,5]].map(([a,b,k])=>`<div><span>${a}</span><strong>${b}</strong>${k?`<button data-a="step" data-id="${k}" aria-label="Edit ${a}">Edit</button>`:''}</div>`).join('')}</div>`];
 return`<header><h1>New truck entry</h1></header><section class="wiz"><ol class="steps">${STEPS.map((l,i)=>`<li><button data-a="step" data-id="${i+1}" class="${i+1<max&&i+1!=st?'done':''}" ${i+1==st?'aria-current="step"':''} ${i+1>max?'disabled':''}><i>${i+1}</i>${l}</button></li>`).join('')}</ol><div class="stepb">${B[st-1]()}${d.err?`<p class="err" role="alert" style="margin-top:14px">${E(d.err)}</p>`:''}</div><div class="foot">${st>1?`<button class="btn" data-a="step" data-id="${st-1}">Back</button>`:''}${st<6?`<button class="btn pri" id="next" data-a="next" ${st!=4&&problem(st)?'disabled':''}>Next</button>`:'<button class="btn pri" data-a="saveEntry">Save entry</button>'}</div></section>`}

const change=(t,k,y)=>t[k]=='no'?btn(k,t.id,y,'yes','data-v="'+(k=='gps'?'yes':'ok')+'"'):btn(k,t.id,k=='gps'?'Change to No':'Change to reject','rej','data-v="no"');
function body(role,tab){
 const L=queue(role,tab),k=role+'/'+tab;
 if(k=='guard/calls')return cards(L,t=>card(t,prioTag(t),[['Go to',E(unitName(t.unit))+', '+E(t.gate)],['Driver',E(t.driver)],['Mobile',`<a href="tel:${E(t.phone.replace(/\s/g,''))}" style="color:var(--link)">${E(t.phone)}</a>`],['Called at',time(t.called)]],'',1),'No truck is called right now','A truck appears here as soon as a gate calls it.');
 if(tab=='mine'||tab=='all')return allView();
 if(role=='gps')return cards(L,t=>card(t,tab=='done'?tag(t.gps=='yes'?['Yes','ok']:['No','no']):'',[['Driver',E(t.driver)],['Mobile',E(t.phone)],['Waiting',waited(t)]],tab=='todo'?uploader(t.id+'-gps',mine(t,'gps'))+btn('gps',t.id,'Yes','yes','data-v="yes"')+btn('gps',t.id,'No','rej','data-v="no"'):change(t,'gps','Change to Yes')),tab=='todo'?'All GPS work is done':'Nothing here yet','New outward trucks appear after the guard saves the entry.');
 if(role=='safety')return cards(L,t=>card(t,tab=='done'?tag(t.safety=='ok'?['OK','ok']:['Rejected','no']):t.qad?tag(t.qad=='sent'?['With QAD','wait']:['QAD done','ok']):dirTag(t),[['Product',items(t)],['Driver',E(t.driver)],['QAD',t.qad?t.qad=='sent'?'In progress':'Done':'Not sent'],['Waiting',waited(t)]],tab=='todo'?uploader(t.id+'-safety',mine(t,'safety'))+btn('safety',t.id,'Safety OK','yes','data-v="ok" '+(t.qad=='sent'?'disabled title="Wait for QAD"':''))+(t.qad?'':btn('qadsend',t.id,'Send to QAD'))+btn('safety',t.id,'Reject','rej','data-v="no"'):change(t,'safety','Change to OK')),tab=='todo'?'All trucks are checked':'Nothing here yet','New trucks appear after the guard saves the entry.');
 if(role=='qad')return cards(L,t=>card(t,tag(t.qad=='done'?['Done','ok']:['Pending','wait']),[['Product',items(t)],['Parking',E(t.parking)],['Unit',E(unitName(t.unit))]],tab=='todo'?btn('qaddone',t.id,'QAD done','yes'):''),'No truck here','Trucks appear when the safety team sends them.');
 if(role=='sales')return cards(L,t=>card(t,tab=='done'?tag(t.sales=='ok'?['OK','ok']:['Rejected','no']):prioTag(t),[['Product',items(t)],['Unit',E(unitName(t.unit))],['Gate',E(t.gate)],['Waiting',waited(t)]],tab=='todo'?btn('sales',t.id,'Verified, OK','yes','data-v="ok"')+btn('sales',t.id,'Reject','rej','data-v="no"'):change(t,'sales','Change to OK'),1),tab=='todo'?'All trucks are verified':'Nothing here yet','New outward trucks appear after the guard saves the entry.');
 if(role=='marketing')return L.length?`<div class="rows">${(limit?L.slice(0,limit):L).map(t=>row(t,1)).join('')}</div>`:none('No truck is waiting','Trucks leave this list once a gate calls them.');
 if(k=='gate/ready'){const o=L.filter(t=>t.dir=='out').length,f=['out','in'].includes(U.gf)?U.gf:'';return`<div class="stats">${[['out',o,'Outward, to pick up'],['in',L.length-o,'Inward, to deliver']].map(([d,n,l])=>`<button data-a="gf" data-id="${d}" aria-pressed="${f==d}"><b>${n}</b>${l}</button>`).join('')}</div>`+cards(L.filter(t=>!f||t.dir==f),t=>card(t,dirTag(t)+prioTag(t),[['Product',items(t)],['Parking',E(t.parking)],['Waiting',waited(t)]],btn('call',t.id,'Call to gate','pri')),'No truck is ready','A truck appears here when its approvals are complete.')}
 if(role=='gate')return cards(L,t=>card(t,t.closed?tag(['Completed','ok']):dirTag(t),[['Product',items(t)],['Driver',E(t.driver)],['Called at',time(t.called)],...(t.closed?[['Entry at',time(t.closed)]]:[])],t.closed?'':btn('close',t.id,'Save gate entry','pri')),'No truck here',tab=='called'?'Call a truck from the ready list.':'Completed trucks appear after gate entry.');
 if(!D.ready)return notReady();
 const opt=(l,v)=>l.map(x=>`<option value="${E(x[0])}" ${v==x[0]?'selected':''}>${E(x[1])}</option>`).join(''),err=k=>U.err==k?`<p class="err" role="alert" style="margin-top:10px">${E(U.msg)}</p>`:'',keep=id=>E(U.keep?.[id]||'');
 const del=(k,id,l)=>`<button class="del" data-a="del" data-id="${E(id)}" data-v="${k}" aria-label="Delete ${E(l)}">${U.sure==k+id?'Tap again to delete':'Delete'}</button>`;
 if(tab=='setup')return`<div class="cards">
 <section class="card"><h2 class="sec" style="margin:0">Parking</h2><div class="add"><input id="kname" aria-label="Parking name" placeholder="Parking name" value="${keep('kname')}"><button class="btn pri" data-a="addParking">Add</button></div>${err('p')}<div>${D.parkings.map(p=>`<div class="li"><strong>${E(p.name)}</strong>${del('parking',p.id,p.name)}</div>`).join('')||'No parking added yet.'}</div></section>
 <section class="card"><h2 class="sec" style="margin:0">Units</h2><div class="add"><input id="nname" aria-label="Unit name" placeholder="Unit name" value="${keep('nname')}"><button class="btn pri" data-a="addUnit">Add</button></div>${err('u')}<div>${D.units.map(u=>`<div class="li"><strong>${E(u.name)}</strong>${del('unit',u.id,u.name)}</div>`).join('')||'No unit added yet.'}</div></section>
 <section class="card"><h2 class="sec" style="margin:0">Gates</h2><div class="add"><select id="gunit" aria-label="Unit of the gate">${opt(D.units.map(u=>[u.id,u.name]),U.gunit)}</select><input id="gname" aria-label="Gate name" placeholder="Gate name" value="${keep('gname')}"><button class="btn pri" data-a="addGate" ${D.units.length?'':'disabled'}>Add</button></div>${err('g')}<div>${D.gates.map(g=>`<div class="li"><span><strong>${E(g.name)}</strong>, ${E(unitName(g.unit))}</span>${del('gate',g.id,g.name)}</div>`).join('')||'No gate added yet.'}</div></section>
 <section class="card"><h2 class="sec" style="margin:0">Rules</h2>${[['guard','Guard must add a photo or file'],['gps','GPS team must add a photo or file'],['safety','Safety team must add a photo or file'],['tone','Play a tone for new work and priority trucks']].map(([k,l])=>`<label class="sw"><input type="checkbox" id="need-${k}" data-need="${k}" ${D.need[k]?'checked':''}>${l}</label>`).join('')}</section></div>`;
 if(tab=='users'){const gateOf=id=>D.gates.find(g=>g.id==id),where=u=>u.gate_id?(g=>g?g.name+', '+unitName(g.unit):'')(gateOf(u.gate_id)):u.parking_id?(D.parkings.find(p=>p.id==u.parking_id)?.name||'')+' parking':'All';
  return`<div class="panel"><form id="userForm" class="fields" novalidate autocomplete="off"><label><span class="lab">Name</span><input id="uname" autocomplete="off" maxlength="80"></label><label><span class="lab">User ID</span><input id="uid" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="40" placeholder="e.g. guard.p1"></label><label><span class="lab">Role</span><select id="urole">${opt(Object.entries(ROLES),'guard')}</select></label><label id="wpark"><span class="lab">Parking</span><select id="upark">${opt(D.parkings.map(p=>[p.id,p.name]))}</select></label><label id="wgate" hidden><span class="lab">Gate</span><select id="ugate">${opt(D.gates.map(g=>[g.id,g.name+', '+unitName(g.unit)]))}</select></label>${pwField('upw','Temporary password','new-password')}${showBtn}<button class="btn pri" type="submit">Add user</button><p class="err" role="alert" style="grid-column:1/-1;margin:0"></p></form><p style="color:var(--mute);font-size:14px;margin-top:12px">User ID: 3 to 40 characters, only a-z, 0-9, dot, _ and -. The user must change the temporary password at the first sign-in. Parking and gate cannot be changed later.</p></div>
 <table class="stack"><thead><tr><th>Name</th><th>User ID</th><th>Role</th><th>Works at</th><th>Status</th><th></th></tr></thead><tbody>${D.users.map(u=>`<tr><td data-l="Name"><strong>${E(u.name)}</strong></td><td data-l="User ID">${E(u.user_id)}</td><td data-l="Role">${E(ROLES[u.role]||u.role)}</td><td data-l="Works at">${E(where(u))}</td><td data-l="Status">${tag(!u.active?['Disabled','no']:u.must_change_password?['New password due','wait']:['Active','ok'])}</td><td>${u.id==ME.id?'<span style="color:var(--mute)">You</span>':`<span class="acts">${btn('resetpw',u.id,'Reset password')}${u.active?btn('active',u.id,U.sure=='off'+u.id?'Tap again to disable':'Disable','rej','data-v="off"'):btn('active',u.id,'Enable','','data-v="on"')}</span>`}</td></tr>`).join('')}</tbody></table>`}
 return`<div class="panel"><div class="fields"><label><span class="lab">Product name</span><input id="pname" autocomplete="off" value="${keep('pname')}"></label><label><span class="lab">Gate</span><select id="pgate">${opt(D.gates.map(g=>[g.id,unitName(g.unit)+', '+g.name]),U.pgate)}</select></label><label><span class="lab">Type</span><select id="pdir">${opt([['out','Outward'],['in','Inward']],U.pdir)}</select></label><button class="btn pri" data-a="addProduct" ${D.gates.length?'':'disabled'}>Add product</button></div>${err('d')}${D.gates.length?'':'<p style="margin-top:10px">Add a unit and a gate in Setup first.</p>'}</div>${D.products.length?`<div class="filters"><input id="q" type="search" placeholder="Search product or gate" aria-label="Search products" value="${E(U.q)}"></div><table class="stack"><thead><tr><th>Product</th><th>Unit</th><th>Gate</th><th>Type</th><th></th></tr></thead><tbody id="list">${prodRows()}</tbody></table>`:`<div class="empty"><b>No products yet</b>Add them one by one, or load the client list with its units and gates.<div class="acts" style="justify-content:center;margin-top:16px"><button class="btn" style="flex:0 1 240px" data-a="load">Load client list</button></div></div>`}`}
const prodRows=()=>{const q=U.q.toLowerCase();return D.products.filter(p=>(p.name+p.gate+unitName(p.unit)).toLowerCase().includes(q)).map(p=>`<tr><td data-l="Product"><strong>${pn(p.name)}</strong></td><td data-l="Unit">${E(unitName(p.unit))}</td><td data-l="Gate">${E(p.gate)}</td><td data-l="Type">${p.dir=='out'?'Outward':'Inward'}</td><td><button class="del" data-a="del" data-v="product" data-id="${E(p.id)}" aria-label="Delete ${E(p.name)}">${U.sure=='product'+p.id?'Tap again to delete':'Delete'}</button></td></tr>`).join('')};
/* admin data is loading, or could not load */
const notReady=()=>D.failed?`<div class="empty"><b>Cannot load the data</b>Check the internet and try again.<div class="acts" style="justify-content:center;margin-top:16px"><button class="btn" style="flex:0 1 200px" data-a="reload">Try again</button></div></div>`:'<p style="color:var(--mute)">Loading...</p>';
/* database actions of the admin: one at a time, then load the data again */
let BUSY=false;
async function syncSetup(){D.loading=true;try{await loadSetup()}catch(e){D.failed=true;D.ready=false}D.loading=false}
async function dbDo(work,ok,errKey){if(BUSY)return;BUSY=true;const f=U.focus;let msg='';
 try{const r=await work();U.keep={};msg=typeof ok=='function'?ok(r):ok}catch(x){if(errKey){U.err=errKey;U.msg=x.message}else msg=x.message}
 await syncSetup();BUSY=false;draw(1);if(msg)toast(msg,false);if(f)$(f)?.focus({preventScroll:true})}
function addRow(k,field,table,row,exists){const n=$(field).value.trim();U.err='';U.focus=field;U.keep={[field]:n};
 if(!n){U.err=k;U.msg='Enter a name.';return}
 if(exists?exists(n):D[table].some(x=>same(x.name,n))){U.err=k;U.msg='This name already exists.';return}
 return dbDo(()=>dbAdd(table,{...row,name:n}),n+' added.',k)}
/* users other than the admin: trucks come in Step 4 */
const waitView=u=>`<div class="login"><div><h1>${E(u.name)}</h1><p>${E(ROLES[u.role])}. You are signed in.</p><p class="note" role="status" style="max-width:560px">Truck work is not open yet. It starts with the next update of this app. Please do not record any truck here until then.</p><div class="acts" style="max-width:420px"><button class="btn" data-a="tab" data-id="password">Change password</button><button class="btn" data-a="logout">Sign out</button></div></div></div>`;

/* dashboards */
const today=ms=>ms&&new Date(ms).toDateString()==new Date().toDateString();
const bars=(title,rows)=>{const m=Math.max(1,...rows.map(r=>r[1]));return`<section class="card"><h2 class="sec" style="margin:0">${title}</h2><div>${rows.map(([l,n])=>`<div class="bar"><span>${E(l)}</span><i><b style="width:${n/m*100}%"></b></i><strong>${n}</strong></div>`).join('')||'No data yet.'}</div></section>`};
function home(){
 const u=me(),T=scope(),r=u.role,open=T.filter(t=>!t.closed),wait=open.filter(t=>!t.called),n=(l,f)=>l.filter(f).length,ready=n(wait,isReady),hold=n(wait,isHeld),called=n(open,t=>t.called),doneToday=n(T,t=>today(t.closed)),out=wait.filter(t=>t.dir=='out'),G=T.filter(t=>t.gate==u.gate);
 const tiles={guard:[['At parking now',wait.length,'mine'],['Called by gate',called,'calls',1],['Entered today',n(T,t=>today(t.t)),'mine'],['Completed today',doneToday,'mine']],
 gps:[['To do',n(out,t=>t.gps=='pending'),'todo'],['Marked Yes',n(out,t=>t.gps=='yes'),'done'],['Marked No',n(out,t=>t.gps=='no'),'done',1]],
 safety:[['To check',n(wait,t=>t.safety=='pending'),'todo'],['With QAD',n(wait,t=>t.qad=='sent'),'todo'],['Safety OK',n(wait,t=>t.safety=='ok'),'done'],['Rejected',n(wait,t=>t.safety=='no'),'done',1]],
 qad:[['To do',queue('qad','todo').length,'todo'],['Done',queue('qad','done').length,'done']],
 sales:[['To verify',n(out,t=>t.sales=='pending'),'todo'],['On hold',hold,'all',1],['Ready',ready,'all'],['Called',called,'all'],['Completed today',doneToday,'all']],
 marketing:[['Not called yet',wait.length,'prio'],['Urgent',n(wait,t=>t.prio==2),'prio',1],['High',n(wait,t=>t.prio==1),'prio'],['Called',called,'all'],['Completed today',doneToday,'all']],
 gate:[['Ready trucks',queue('gate','ready').length,'ready'],['High and Urgent',n(queue('gate','ready'),t=>t.prio),'ready',1],['Called',queue('gate','called').length,'called'],['Completed today',n(G,t=>today(t.closed)),'closed']],
 admin:[['Not called yet',wait.length,'home'],['On hold',hold,'home',1],['Ready',ready,'home'],['Called',called,'home'],['Completed today',doneToday,'home']]}[r];
 const main={guard:'calls',gps:'todo',safety:'todo',qad:'todo',sales:'todo',marketing:'prio',gate:'called'}[r],title={guard:'Trucks to send now',gate:'Trucks on the way to your gate',marketing:'Next in line'}[r]||'Work waiting for you';
 let h=`<header><h1>${E(u.name)}</h1><p>${E(u.gate||(u.parking?u.parking+' parking':'All units'))}</p></header><div class="stats">${tiles.map(([l,c,t,hot])=>`<button data-a="tab" data-id="${t}" class="${hot&&c?'hot':''}"><b>${c}</b>${l}</button>`).join('')}</div>`;
 if(r=='guard')h+=`<button class="btn pri" style="width:100%;max-width:340px" data-a="tab" data-id="entry">New truck entry</button>`;
 if(r=='admin'&&!(D.parkings.length&&D.gates.length&&D.products.length&&D.users.length>1))h+=`<section class="card"><h2 class="sec" style="margin:0">Finish the setup</h2>${[['Add parking',D.parkings.length,'setup'],['Add units',D.units.length,'setup'],['Add gates',D.gates.length,'setup'],['Add products',D.products.length,'products'],['Add users',D.users.length-1,'users']].map(([l,c,t])=>`<div class="li"><span class="tag ${c?'ok':'wait'}">${c?c+' added':'Pending'}</span><strong>${l}</strong><button class="btn" style="flex:none" data-a="tab" data-id="${t}">Open</button></div>`).join('')}</section>`;
 if(main){limit=4;h+=`<h2 class="sec">${title}</h2>`+body(r,main);limit=0}
 if(['sales','marketing','admin'].includes(r))h+=`<div class="duo">${bars('Trucks by status',[['In progress',n(wait,t=>!isReady(t)&&!isHeld(t))],['On hold',hold],['Ready',ready],['Called',called],['Completed today',doneToday]])}${bars('Open trucks by unit',D.units.map(x=>[x.name,n(open,t=>t.unit==x.id)]))}</div>`;
 return h}

/* sign in, first password change, change password */
let AUTH={ready:false,down:false,note:''};   /* note: message shown on the sign-in screen */
const pwField=(id,l,ac)=>`<label><span class="lab">${l}</span><input id="${id}" type="password" autocomplete="${ac}" autocapitalize="none" spellcheck="false" required></label>`;
const showBtn='<button type="button" class="plain" data-a="showpw" aria-pressed="false">Show password</button>';
const loginView=()=>`<div class="login"><div><h1>Vehicle Management System</h1><p>DCM Shree Ram. Sign in with your User ID or email.</p><form id="loginForm" class="pwform" novalidate><label><span class="lab">User ID or email</span><input id="lid" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>${pwField('lpw','Password','current-password')}${showBtn}<p class="err" role="alert">${E(AUTH.note)}</p><button class="btn pri" type="submit">Sign in</button></form></div></div>`;
function pwView(first){
 const f=`<form id="pwForm" class="pwform" novalidate>${first?'':pwField('pcur','Current password','current-password')}${pwField('pnew','New password','new-password')}${pwField('pnew2','New password again','new-password')}${showBtn}<p class="err" role="alert"></p><div class="acts">${first?'<button class="btn" type="button" data-a="logout">Sign out</button>':'<button class="btn" type="button" data-a="tab" data-id="home">Cancel</button>'}<button class="btn pri" type="submit">Save new password</button></div></form>`;
 return first?`<div class="login"><div><h1>Set a new password</h1><p>Hi ${E(ME.name)}. Choose your own password before you start. Use at least 8 characters, different from the password you were given.</p>${f}</div></div>`
 :`<header><h1>Change password</h1><p>Use at least 8 characters. After the change, your other devices are signed out.</p></header><section class="card" style="max-width:460px">${f}</section>`}
const shut=()=>{if($('dlg').open)$('dlg').close()};

function draw(keep){
 saveSession();
 if(!AUTH.ready){$('view').innerHTML=`<div class="login"><div><h1>Vehicle Management System</h1><p>${AUTH.down?'Cannot connect. Check the internet and try again.':'Loading...'}</p>${AUTH.down?'<button class="btn pri" data-a="retry">Try again</button>':''}</div></div>`;return}
 if(!ME){shut();$('view').innerHTML=loginView();return}
 if(ME.must_change_password){shut();$('view').innerHTML=pwView(true);return}
 const u=me();
 if(u.role!='admin'){shut();$('view').innerHTML=U.tab=='password'?`<div class="login"><div>${pwView(false)}</div></div>`:waitView(u);return}
 if(!D.ready&&!D.loading&&!D.failed)syncSetup().then(()=>draw(1));
 const N=NAV[u.role];if(U.tab!='password'&&!N.some(n=>n[0]==U.tab))U.tab=N[0][0];
 const y=keep?document.querySelector('main')?.scrollTop:0,h=HEAD[u.role+'/'+U.tab];
 $('view').innerHTML=`<div class="shell"><div class="side"><div class="brand">VMS<small>DCM Shree Ram</small></div><div class="me">${E(u.name)}<small>${E(u.gate||(u.parking?u.parking+' parking':'All units'))}</small><button data-a="tab" data-id="password">Change password</button><button data-a="logout">Sign out</button></div></div><nav aria-label="Menu">${N.map(([k,l,i])=>{const c=BADGE.includes(k)?queue(u.role,k).length:0;return`<button data-a="tab" data-id="${k}" ${U.tab==k?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[i]}"/></svg>${l}${c?`<b>${c}</b>`:''}</button>`}).join('')}</nav><main>${U.tab=='home'?(D.ready?home():notReady()):''}${h?`<header><h1>${h[0]}</h1><p>${h[1]}</p></header>`:''}${U.tab=='password'?pwView(false):U.tab=='entry'?entry():U.tab=='home'?'':body(u.role,U.tab)}</main></div>`;
 if(y)document.querySelector('main').scrollTop=y;pop()}

/* popup for High and Urgent trucks that are ready at this gate */
const alerts=()=>{const u=me();return u?.role=='gate'?queue('gate','ready').filter(t=>t.prio&&(S.ack?.[t.id]||0)<t.prio):[]};
function pop(){const l=alerts(),dl=$('dlg');
 if(!l.length){if(dl.dataset.k=='pop'&&dl.open)dl.close();return}
 $('dbody').innerHTML=`<div><h2 style="font-size:20px;font-weight:600">${l.length>1?l.length+' priority trucks are ready':'Priority truck is ready'}</h2><p style="color:var(--mute)">All approvals are done for ${E(me().gate)}.</p></div>${l.map(t=>`<section class="pt ${t.prio==2?'u':''}"><div class="top"><span class="plate">${E(t.no)}</span>${dirTag(t)}${prioTag(t)}</div>${DL([['Product',items(t)],['Parking',E(t.parking)],['Waiting',waited(t)],['Priority by',E(t.prioBy)]])}${btn('call',t.id,'Call to gate','pri')}</section>`).join('')}<button class="btn" data-a="later">Later</button>`;
 dl.dataset.k='pop';dl.setAttribute('aria-label','Priority truck');if(!dl.open)dl.showModal();ring()}
const later=()=>{S.ack=S.ack||{};alerts().forEach(t=>S.ack[t.id]=t.prio)};
$('dlg').addEventListener('cancel',()=>{if($('dlg').dataset.k=='pop'){const was=JSON.stringify(S);later();saveData(was)}});

function toast(msg,undo=true){$('toast').innerHTML=`<span>${E(msg)}</span>${undo?'<button data-a="undo">Undo</button>':''}`;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,8000)}
let timer;
const note=(t,m)=>t.log.push([Date.now(),me().name,m]);
const after=(t,m)=>isReady(t)?toast(`${m} All approvals are done, ${t.gate} can see ${t.no}.`):toast(m);
const start=(tab)=>{U.q='';U.f='all';U.gf='';U.pq='';if(tab)U.tab=tab};
const same=(a,b)=>a.trim().toLowerCase()==b.trim().toLowerCase();
const A={
 logout:async()=>{try{await signOut()}catch(x){return toast(x.message,false)}reset();draw()},
 retry:async()=>{AUTH.down=false;draw();await boot()},
 tab:id=>start(id),filter:id=>{U.f=id},gf:id=>{U.gf=U.gf==id?'':id},
 undo:()=>{if(!undoLast())toast('Someone else has changed the data, so this cannot be undone.',false);else $('toast').hidden=true},
 dir:id=>{const d=U.draft;if(d.dir!=id){Object.assign(d,{dir:id,unit:'',items:[]});U.pq=''}d.err='';d.step=2},
 unit:id=>{const d=U.draft;if(d.unit!=id){Object.assign(d,{unit:id,items:[]});U.pq=''}d.err='';d.step=3},
 step:id=>{U.draft.err='';U.draft.step=+id},next:()=>{const d=U.draft;d.err=problem(d.step);if(!d.err)d.step++},
 saveEntry:()=>{const d=U.draft,bad=[1,2,3,4].find(problem);if(bad){d.step=bad;d.err=problem(bad);return}
  const no=d.no.trim().toUpperCase().replace(/\s+/g,' '),ph=digits(d.phone);const out=d.dir=='out',p=me().parking;
  const t={id:Math.max(0,...S.trucks.map(t=>t.id))+1,no,dir:d.dir,unit:d.unit,gate:dgate(),items:d.items,driver:d.driver.trim(),phone:ph.slice(0,5)+' '+ph.slice(5),parking:p,t:Date.now(),gps:out?'pending':null,safety:'pending',sales:out?'pending':null,qad:null,docs:d.docs.map(x=>({...x,by:me().name})),prio:0,prioBy:'',called:0,closed:0,log:[]};
  note(t,'Entry saved');S.trucks.push(t);U.draft=blank();U.pq='';toast(out?`${no} saved. GPS, Safety, Sales and Marketing can see it now.`:`${no} saved. The safety team can see it now.`)},
 gps:(id,v)=>{const t=truck(id),p=mine(t,'gps');if(t.gps=='pending'&&D.need.gps&&!p.length)return toast('Add a photo or file first.',false);t.docs=[...(t.docs||[]),...p.map(x=>({...x,by:me().name}))];delete U.pics[id+'-gps'];t.gps=v;note(t,'GPS: '+(v=='yes'?'Yes':'No'));after(t,v=='yes'?'GPS marked Yes.':t.no+' is on hold. It will not go to the gate.')},
 safety:(id,v)=>{const t=truck(id),p=mine(t,'safety');if(t.safety=='pending'&&D.need.safety&&!p.length)return toast('Add a photo or file first.',false);t.docs=[...(t.docs||[]),...p.map(x=>({...x,by:me().name}))];delete U.pics[id+'-safety'];t.safety=v;note(t,v=='ok'?'Safety OK':'Safety rejected');after(t,v=='ok'?'Safety marked OK.':t.no+' is on hold. It will not go to the gate.')},
 sales:(id,v)=>{const t=truck(id);t.sales=v;note(t,v=='ok'?'Sales OK':'Sales rejected');after(t,v=='ok'?'Sales marked OK.':t.no+' is on hold. It will not go to the gate.')},
 qadsend:id=>{const t=truck(id);t.qad='sent';note(t,'Sent to QAD');toast(t.no+' sent to QAD.')},
 qaddone:id=>{const t=truck(id);t.qad='done';note(t,'QAD done');toast('QAD done. Safety can see it now.')},
 prio:(id,v)=>{const t=truck(id);t.prio=+v;t.prioBy=me().name;note(t,'Priority: '+PRIO[v]);toast(`${t.no} priority is ${PRIO[v]}.`)},
 call:id=>{const t=truck(id);t.called=Date.now();note(t,'Called to '+t.gate);toast(`${t.no} called. The ${t.parking} parking guard can see it now.`)},
 close:id=>{const t=truck(id);t.closed=Date.now();note(t,'Gate entry done, record closed');toast(`Gate entry saved. The record of ${t.no} is closed.`)},
 open:id=>{const t=truck(id);$('dbody').innerHTML=`<div class="top"><span class="plate">${E(t.no)}</span>${dirTag(t)}${tag(stat(t))}</div>${track(t)}${DL([['Product',items(t)],['Going to',E(unitName(t.unit))+', '+E(t.gate)],['Parking',E(t.parking)],['Driver',E(t.driver)+', '+E(t.phone)],['Priority',PRIO[t.prio]]])}<ul class="log">${[...t.log].sort((a,b)=>a[0]-b[0]).map(([m,w,x])=>`<li><time>${time(m)}</time><span><strong>${E(x)}</strong> by ${E(w)}</span></li>`).join('')}</ul>${pics(t.docs||[])}<button class="btn" data-a="shut">Close</button>`;$('dlg').dataset.k='truck';$('dlg').setAttribute('aria-label','Truck details');$('dlg').showModal()},
 shut:()=>$('dlg').close(),later,
 unpic:(id,i)=>{const l=id=='draft'?U.draft.docs:U.pics[id];l.splice(+i,1)},
 reload:()=>{D.failed=false},
 addParking:()=>addRow('p','kname','parkings',{}),
 addUnit:()=>addRow('u','nname','units',{}),
 addGate:()=>{const unit=$('gunit').value;U.gunit=unit;return addRow('g','gname','gates',{unit_id:unit})},
 addProduct:()=>{const gate=$('pgate').value,dir=$('pdir').value;U.pgate=gate;U.pdir=dir;return addRow('d','pname','products',{gate_id:gate,direction:dir},n=>D.products.some(p=>same(p.name,n)&&p.gateId==gate&&p.dir==dir))},
 del:(id,k)=>{if(U.sure!=k+id){U.sure=k+id;return}U.sure='';
  const [table,used]={parking:['parkings','Cannot delete. Users or trucks use this parking.'],unit:['units','Cannot delete. Remove its gates first.'],gate:['gates','Cannot delete. Remove its products and users first. Trucks may also use this gate.'],product:['products','']}[k];
  return dbDo(()=>dbDelete(table,id,used),'Deleted.')},
 load:()=>{toast('Loading the client list...',false);return dbDo(()=>loadClientList(CLIENT_LIST),n=>n?n+' products added with their units and gates.':'The client list is already loaded.')},
 resetpw:id=>{const u=D.users.find(x=>x.id==id);if(!u||u.id==ME.id)return;
  $('dbody').innerHTML=`<form id="resetForm" class="pwform" data-id="${E(id)}" novalidate><div><h2 style="font-size:20px;font-weight:600">Reset password</h2><p style="color:var(--mute)">${E(u.name)} (${E(u.user_id)}) is signed out on every device and must change this password at the next sign-in.</p></div>${pwField('rpw','New temporary password','new-password')}${showBtn}<p class="err" role="alert"></p><div class="acts"><button class="btn" type="button" data-a="shut">Cancel</button><button class="btn pri" type="submit">Reset password</button></div></form>`;
  $('dlg').dataset.k='reset';$('dlg').setAttribute('aria-label','Reset password');$('dlg').showModal();$('rpw').focus()},
 active:(id,v)=>{if(v=='off'&&U.sure!='off'+id){U.sure='off'+id;return}U.sure='';const u=D.users.find(x=>x.id==id);
  return dbDo(()=>adminUsers('set_active',{id,active:v=='on'}),`${u?.name||'The user'} is ${v=='on'?'enabled':'disabled'}.`)}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||b.disabled){if(e.target==$('dlg')&&$('dlg').dataset.k!='pop')$('dlg').close();return}
 const {a,id,v}=b.dataset;
 if(a=='showpw'){const on=b.getAttribute('aria-pressed')!='true';b.closest('form').querySelectorAll('input[autocomplete$="password"]').forEach(i=>i.type=on?'text':'password');b.setAttribute('aria-pressed',on);b.textContent=on?'Hide password':'Show password';return}
 wake();if(!['del','active'].includes(a))U.sure='';U.focus='';loadData();const was=JSON.stringify(S);A[a](id,v);if(a=='open'||a=='shut'||a=='resetpw')return;
 if(a!='undo'&&JSON.stringify(S)!=was&&!saveData(was)){loadData();toast('Browser storage is full. This change was not saved.',false)}
 draw(!['tab','login','logout','undo','dir','unit','step','next'].includes(a)&&!(a=='saveEntry'&&!U.draft.err));
 const f=[...document.querySelectorAll(`[data-a="${a}"]`)].find(x=>x.dataset.id==id&&x.dataset.v==v);if(['dir','unit','step','next'].includes(a)&&!U.draft.err)$('sh')?.focus({preventScroll:true});else(U.focus&&$(U.focus)||f)?.focus({preventScroll:true})});
document.addEventListener('keydown',e=>{if(e.key=='Enter'&&$('next')&&e.target.dataset.d)$('next').click()});
document.addEventListener('input',e=>{const t=e.target;
 if(t.dataset.d){U.draft[t.dataset.d]=t.value;saveSession()}
 else if(t.id=='pq'){U.pq=t.value;$('plist').innerHTML=plist();saveSession()}
 else if(t.id=='uid'&&/[A-Z]/.test(t.value)){const p=t.selectionStart;t.value=t.value.toLowerCase();t.setSelectionRange(p,p)}
 else if(t.id=='q'){U.q=t.value;$('list').innerHTML=U.tab=='products'?prodRows():listOf();saveSession()}});
document.addEventListener('change',e=>{const t=e.target;
 if(t.dataset.up){const w=t.dataset.up,files=[...t.files];(async()=>{for(const f of files)try{const d={name:f.name,src:await shrink(f)};if(w=='draft'){U.draft.docs.push(d);U.draft.err=''}else(U.pics[w]=U.pics[w]||[]).push(d)}catch(x){toast(x.message,false)}draw(1)})()}
 else if(t.dataset.need){U.focus=t.id;dbDo(()=>dbSetting(t.dataset.need,t.checked),'Rule saved.')}
 else if(t.id=='urole'){$('wpark').hidden=!ATPARK.includes(t.value);$('wgate').hidden=t.value!='gate'}
 else if(t.dataset.c){const d=U.draft;d.items=t.checked?[...d.items,t.value]:d.items.filter(x=>x!=t.value);d.err='';const v=t.value;$('plist').innerHTML=plist();$('next').disabled=!d.items.length;saveSession();[...$('plist').querySelectorAll('input')].find(x=>x.value==v)?.focus({preventScroll:true})}
 else if(t.dataset.s){U[t.dataset.s]=t.value;draw(1);$(t.id)?.focus()}});
/* tone: one short sound for new work, repeated while a priority popup is open */
let audio,ringer;
function wake(){try{audio=audio||new AudioContext();audio.resume()}catch(e){}}
function beep(){if(!D.need.tone||audio?.state!='running')return;[0,.22].forEach((d,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+d;o.frequency.value=i?1175:880;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.35,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.2);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.22)})}
function ring(){if(ringer)return;beep();ringer=setInterval(()=>{if($('dlg').open&&$('dlg').dataset.k=='pop')beep();else{clearInterval(ringer);ringer=0}},4000)}

/* another user changed the data: redraw and tell this user about new work */
const work=()=>{const u=me();return u?NAV[u.role].filter(n=>BADGE.includes(n[0])||n[0]=='prio').flatMap(n=>queue(u.role,n[0]).map(t=>n[0]+t.id)):[]};
onDataChange(()=>{if(!me()||me().role!='admin'||['password','users'].includes(U.tab))return;const old=work(),e=document.activeElement,id=e?.id,keep=/^(kname|nname|gname|pname|uname)$/.test(id||'')?e.value:null;loadData();draw(1);
 const n=$(id);if(id&&n){if(keep!==null)n.value=keep;n.focus({preventScroll:true})}
 const add=work().filter(x=>!old.includes(x));if(add.length){beep();const t=truck(add[0].replace(/\D/g,''));toast(add.length>1?add.length+' new trucks for you.':t.no+(t.called?' is called to '+t.gate+'.':' is waiting for you.'),false)}});

/* forms: sign in and password change. Errors show in the form, so typed values stay. */
const reset=()=>{clearSetup();U.keep={};U.err='';U.tab='home';U.draft=blank();U.pics={};start();$('toast').hidden=true};
document.addEventListener('submit',async e=>{const f=e.target;e.preventDefault();
 const b=f.querySelector('[type=submit]'),err=f.querySelector('.err'),label=b.textContent;
 const say=(m,focus)=>{err.textContent=m;b.disabled=false;b.textContent=label;focus?.focus()};
 err.textContent='';AUTH.note='';
 if(f.id=='userForm'){
  const v=id=>$(id).value,name=v('uname').trim(),uid=v('uid').trim().toLowerCase(),role=v('urole'),pw=$('upw');
  const parking=ATPARK.includes(role)?v('upark'):'',gate=role=='gate'?v('ugate'):'';
  const m=!name?['Enter the name.',$('uname')]:!USER_ID_RULE.test(uid)?['User ID: 3 to 40 characters, only a-z, 0-9, dot, _ and -.',$('uid')]
   :D.users.some(x=>x.user_id==uid)?['This User ID already exists.',$('uid')]:ATPARK.includes(role)&&!parking?['Add a parking in Setup first.',$('urole')]
   :role=='gate'&&!gate?['Add a gate in Setup first.',$('urole')]:pw.value.length<8?['The temporary password must have at least 8 characters.',pw]:null;
  if(m)return say(...m);
  b.disabled=true;b.textContent='Adding...';
  try{await adminUsers('create',{name,user_id:uid,role,parking_id:parking||null,gate_id:gate||null,password:pw.value})}catch(x){pw.value='';return say(x.message,pw)}
  pw.value='';await syncSetup();draw(1);toast(`${name} added. User ID: ${uid}. The user must change the password at the first sign-in.`,false);return}
 if(f.id=='resetForm'){
  const pw=$('rpw');if(pw.value.length<8)return say('The temporary password must have at least 8 characters.',pw);
  b.disabled=true;b.textContent='Saving...';
  try{await adminUsers('reset',{id:f.dataset.id,password:pw.value})}catch(x){pw.value='';return say(x.message,pw)}
  pw.value='';$('dlg').close();await syncSetup();draw(1);toast('Password reset. The user must change it at the next sign-in.',false);return}
 if(f.id=='loginForm'){
  const id=$('lid'),pw=$('lpw');
  if(!id.value.trim())return say('Enter your User ID or email.',id);
  if(!pw.value)return say('Enter your password.',pw);
  b.disabled=true;b.textContent='Signing in...';
  try{await signIn(id.value,pw.value)}catch(x){pw.value='';return say(x.message,pw)}
  reset();draw()}
 if(f.id=='pwForm'){
  const first=ME.must_change_password,cur=first?'':$('pcur').value,n1=$('pnew'),n2=$('pnew2');
  const m=!first&&!cur?['Enter your current password.',$('pcur')]:n1.value.length<8?['The new password must have at least 8 characters.',n1]:n1.value!=n2.value?['The two new passwords do not match.',n2]:!first&&n1.value==cur?['The new password must be different from the old one.',n1]:null;
  if(m)return say(...m);
  b.disabled=true;b.textContent='Saving...';
  try{await changePassword(cur,n1.value)}catch(x){if(!x.relogin)return say(x.message);AUTH.note=x.message;reset();draw();return}
  reset();draw();if(ME)toast('Password changed. Your other devices are signed out.',false)}});
async function boot(){
 try{await loadMe();AUTH.ready=true}catch(e){AUTH.down=true}
 draw()}
onSignedOut(()=>{reset();draw()});
draw();boot();
