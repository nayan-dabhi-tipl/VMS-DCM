/* Vehicle Management System: screens and actions. Data functions are in store.js, fixed lists in config.js. */
const $=i=>document.getElementById(i),E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const MIN=6e4;
const ATPARK=['guard','gps','safety'];
const NAV={guard:[['home','Dashboard','home'],['entry','New entry','plus'],['calls','Called','phone'],['mine','My parking','list']],
gps:[['home','Dashboard','home'],['todo','To do','check'],['done','Done','list']],
safety:[['home','Dashboard','home'],['todo','To check','check'],['done','Done','list']],
qad:[['home','Dashboard','home'],['todo','To do','check'],['done','Done','list']],
sales:[['home','Dashboard','home'],['todo','To verify','check'],['done','Verified','list'],['all','All trucks','truck']],
marketing:[['home','Dashboard','home'],['prio','Priority','star'],['rules','Priority rules','list'],['all','All trucks','truck']],
gate:[['home','Dashboard','home'],['ready','Ready','truck'],['called','Gate entry','gate'],['closed','Completed','list']],
admin:[['home','Dashboard','home'],['setup','Setup','gate'],['products','Products','box'],['customers','Customers','firm'],['users','Users','user']]};
const ICON={home:'M4 11l8-7 8 7v9h-5v-6H9v6H4z',plus:'M12 5v14M5 12h14',phone:'M6 3h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2',list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',check:'M4 12l5 5L20 6',star:'M12 3l3 6 6 1-4.5 4.5 1 6.5-5.5-3-5.5 3 1-6.5L3 10l6-1z',truck:'M2 6h12v11H2zM14 10h4l4 4v3h-8M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4',gate:'M4 21V4M4 9h17M9 9v4M15 9v4M2 21h5',user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',firm:'M4 21V5l9-2v18M13 9h7v12M2 21h20M8 8v.01M8 12v.01M8 16v.01M17 13v.01M17 17v.01',box:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'};
/* buttons that change data: one at a time, closed while the work runs */
const DBA=new Set(['gps','safety','sales','qadsend','qaddone','prio','call','close','saveEntry','later','more','unpic','addParking','addUnit','addGate','addProduct','addCustomer','newCust','addRule','del','active']);
const STAGE={guard:'Guard',gps:'GPS',safety:'Safety'};

const unitName=id=>D.units.find(u=>u.id==id)?.name||'';
const parkingOf=uid=>D.parkings.find(p=>p.id==D.parkingUnits.find(x=>x.unit==uid)?.parking);
/* "Kota" becomes "Kota parking"; "Birla Parking" stays as it is */
const parkName=n=>!n||/parking/i.test(n)?n||'':n+' parking';
/* units of a parking; one unit belongs to one parking only */
const unitsOf=pid=>D.units.filter(u=>D.parkingUnits.some(x=>x.parking==pid&&x.unit==u.id));
const me=()=>{if(!ME||ME.must_change_password)return null;const g=D.gates.find(x=>x.id==ME.gate_id);
 return{id:ME.id,name:ME.name,role:ME.role,parkingId:ME.parking_id,gateId:ME.gate_id,parking:D.parkings.find(p=>p.id==ME.parking_id)?.name||'',gate:g?.name||'',gateUnit:g?unitName(g.unit):''}};
const place=u=>u.gate?u.gate+(u.gateUnit?', '+u.gateUnit:''):u.parking?parkName(u.parking):u.role=='gate'||ATPARK.includes(u.role)?'':'All units';
const truck=id=>S.trucks.find(t=>t.id==id);
const isReady=t=>t.safety=='ok'&&(t.dir=='in'||(t.gps=='yes'&&t.sales=='ok'));
const isHeld=t=>[t.gps,t.safety,t.sales].includes('no');
const stat=t=>t.closed?['Completed','ok']:t.called?['Called to '+t.gate,'info']:isHeld(t)?['On hold','no']:isReady(t)?['Ready','ok']:['In progress','wait'];
const order=(a,b)=>b.prio-a.prio||a.t-b.t;
const time=ms=>new Date(ms).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
const when=ms=>new Date(ms).toDateString()==new Date().toDateString()?time(ms):new Date(ms).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
const waited=t=>{const m=Math.max(0,Math.round(((t.closed||Date.now())-t.t)/MIN));return m<60?m+' min':Math.floor(m/60)+' h '+m%60+' min'};
const pn=n=>n.startsWith('(EXPORT)')?`<span class="exp">Export</span>${E(n.slice(8))}`:E(n);
const items=t=>t.items.map(pn).join(', ')||'-';
/* the customer line of a truck; no line without a customer */
const custInfo=t=>t.customer?[['Customer',E(t.customer)]]:[];
const custSub=t=>t.customer?`<div class="sub">Customer: ${E(t.customer)}</div>`:'';
/* create_entry saves this text in priority_by when a priority rule was used */
const RULE='customer and product rule';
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
const row=(t,p)=>`<article class="row"><div>${plate(t,1)}<div class="sub">${t.dir=='out'?'Outward':'Inward'}, ${waited(t)}</div></div><div><strong>${items(t)}</strong><div class="sub">${E(t.unitName)}, ${E(t.gate)}</div>${custSub(t)}</div>${track(t)}${p&&!t.closed?prioCtl(t):`<div>${tag(stat(t))} ${prioTag(t)}</div>`}</article>`;
const wideRow=t=>`<article class="row"><div>${plate(t,1)}<div class="sub">${t.dir=='out'?'Outward':'Inward'}, ${t.closed&&!today(t.closed)?'closed '+when(t.closed):waited(t)}</div></div><div><strong>${items(t)}</strong><div class="sub">${E(t.unitName)}, ${E(t.gate)}, ${E(parkName(t.parking))}</div>${custSub(t)}</div>${track(t)}<div>${tag(stat(t))} ${prioTag(t)}</div></article>`;

/* the database sends only the trucks this user may see; this keeps the screens to the own parking or gate */
function scope(){const u=me();return S.trucks.filter(t=>ATPARK.includes(u.role)?t.parkingId==u.parkingId&&(u.role!='gps'||t.dir=='out'):u.role=='gate'?t.gateId==u.gateId:u.role=='qad'?!!t.qad:true)}
/* what each role still has to do */
function queue(role,tab){
 const T=scope(),open=t=>!t.closed&&!t.called;
 return({
 'guard/calls':()=>T.filter(t=>t.called&&!t.closed),
 'gps/todo':()=>T.filter(t=>t.dir=='out'&&open(t)&&t.gps=='pending'),'gps/done':()=>T.filter(t=>t.dir=='out'&&open(t)&&t.gps!='pending'),
 'safety/todo':()=>T.filter(t=>open(t)&&t.safety=='pending'),'safety/done':()=>T.filter(t=>open(t)&&t.safety!='pending'),
 'qad/todo':()=>T.filter(t=>t.qad=='sent'),'qad/done':()=>T.filter(t=>t.qad=='done'),
 'sales/todo':()=>T.filter(t=>t.dir=='out'&&open(t)&&t.sales=='pending'),'sales/done':()=>T.filter(t=>t.dir=='out'&&open(t)&&t.sales!='pending'),
 'marketing/prio':()=>T.filter(open),
 'gate/ready':()=>T.filter(t=>open(t)&&isReady(t)),'gate/called':()=>T.filter(t=>t.called&&!t.closed),'gate/closed':()=>T.filter(t=>t.closed)
 }[role+'/'+tab]||(()=>[]))().sort(tab=='calls'||tab=='called'?(a,b)=>a.called-b.called:tab=='closed'?(a,b)=>b.closed-a.closed:order)}
const BADGE=['calls','todo','ready','called'];

const HEAD={'guard/calls':['Called trucks','A gate has asked for these trucks. Call the driver and send the truck.'],'guard/mine':['My parking','Every truck entered at this parking and where it stands.'],
'gps/todo':['GPS to do','Finish the GPS work on the truck, then choose Yes or No.'],'gps/done':['GPS done','You can change the answer until the truck is called.'],
'safety/todo':['Safety check','Check the truck. Send it to QAD first if it needs QAD.'],'safety/done':['Safety done','You can change the answer until the truck is called.'],
'qad/todo':['QAD to do','Trucks the safety team sent for QAD.'],'qad/done':['QAD done','Open trucks and trucks closed today. The safety team can see these results.'],
'sales/todo':['Verify trucks','Match the product with your own system, then mark it OK.'],'sales/done':['Verified trucks','You can change the answer until the truck is called.'],
'sales/all':['All trucks','Live status of every truck. Set priority until it is called.'],'marketing/prio':['Set priority','Trucks not called yet. Sales can also change this priority.'],'marketing/rules':['Priority rules','Rules apply to new entries. Sales and Marketing can still change the priority of a truck.'],'marketing/all':['All trucks','Live status of every truck, in every parking.'],
'gate/ready':['Ready trucks','All approvals are done. The highest priority is on top.'],'gate/called':['Gate entry','Called trucks. Save the entry when the truck reaches your gate.'],'gate/closed':['Completed','Trucks with a closed record at this gate. Today first; older ones with Load more.'],
'admin/setup':['Setup','Work in this order: Parking, Units, Gates, then Products, Customers and Users.'],'admin/users':['Users','The parking or gate is fixed when the user is created.'],'admin/customers':['Customers','The guard selects a customer for outward trucks, and can add a new one during the entry. Marketing uses customers in its priority rules.'],'admin/products':['Products','Unit, gate and type here decide what the guard can select.']};

const moreBtn=()=>S.more?`<div class="acts more"><button class="btn" data-a="more">Load older completed trucks</button></div>`:'';
const listOf=()=>{const q=U.q.toLowerCase().replace(/\s/g,''),hit=t=>!q||(t.no+t.customer+t.driver+t.items.join('')+t.gate+t.unitName).toLowerCase().replace(/\s/g,'').includes(q);
 const f={all:()=>1,wait:t=>!t.called&&!isReady(t)&&!isHeld(t),hold:t=>!t.called&&isHeld(t),ready:t=>!t.called&&isReady(t),called:t=>t.called&&!t.closed,closed:t=>t.closed}[U.f]||(()=>1);
 const l=scope().filter(t=>hit(t)&&f(t)).sort((a,b)=>(!!a.closed-!!b.closed)||(a.closed?b.closed-a.closed:order(a,b))),p=me().role=='sales';
 return l.length?l.map(t=>p?row(t,1):wideRow(t)).join(''):none('No trucks found',q.length>=3?'Older completed trucks are searched too. Change the search or the filter.':'Change the search or the filter.')};
const allView=()=>`<div class="filters"><input id="q" type="search" placeholder="Search truck, customer or product" aria-label="Search trucks" value="${E(U.q)}" autocomplete="off">${[['all','All'],['wait','In progress'],['hold','On hold'],['ready','Ready'],['called','Called'],['closed','Completed']].map(([k,l])=>`<button class="chip" data-a="filter" data-id="${k}" aria-pressed="${U.f==k}">${l}</button>`).join('')}</div><div class="rows" id="list">${listOf()}</div>${moreBtn()}`;

/* new entry: products are sent by id, the gate comes from the product */
const prodOf=()=>{const d=U.draft;return D.products.filter(p=>p.unit==d.unit&&p.dir==d.dir)};
function plist(){
 const d=U.draft,q=U.pq?.toLowerCase()||'',all=prodOf(),g=all.find(p=>d.items.includes(p.id))?.gateId;
 const l=all.filter(p=>p.name.toLowerCase().includes(q));
 return l.map(p=>`<label><input type="checkbox" id="pi-${E(p.id)}" data-c="item" value="${E(p.id)}" ${d.items.includes(p.id)?'checked':''} ${g&&g!=p.gateId?'disabled':''}><span>${pn(p.name)}</span><i>${E(p.gate)}</i></label>`).join('')||'<p>No product with this name.</p>'}
const dgate=()=>{const d=U.draft;return D.products.find(p=>d.items.includes(p.id))?.gate||''};

/* customer of an outward truck: one or none. A long list shows the first 100; the search finds the others.
   A name that is not in the list can be added by the guard (add_customer in the database). */
const custName=()=>(U.cq||'').trim().replace(/\s+/g,' ');
function clist(){
 const d=U.draft,n=custName(),q=n.toLowerCase(),l=D.customers.filter(c=>c.id!=d.customer&&c.name.toLowerCase().includes(q)),sel=D.customers.filter(c=>c.id==d.customer);
 const one=(id,n)=>`<label><input type="radio" name="cust" id="cu-${E(id)}" data-c="cust" value="${E(id)}" ${d.customer==id?'checked':''}><span>${E(n)}</span></label>`;
 const add=n.length>(l.length?2:1)&&!D.customers.some(c=>same(c.name,n))?`<button type="button" class="newc" data-a="newCust">Add "${E(n)}" as a new customer</button>`:'';
 return(!l.length&&q?`<p>${add?'This customer is not in the list.':'No other customer with this name.'}</p>`:'')+(l.length?'':add)+(D.need.customer||q?'':one('','No customer'))+sel.concat(l.slice(0,100)).map(c=>one(c.id,c.name)).join('')+(l.length>100?`<p>Showing 100 of ${l.length}. Search to find the others.</p>`:'')+(l.length?add:'')
  ||'<p>No customers yet. Type a name above to add one.</p>'}
/* the database gives a new truck the highest priority of its customer and products */
const rulePrio=d=>d.dir=='out'&&d.customer?Math.max(0,...D.prioRules.filter(r=>r.customer==d.customer&&d.items.includes(r.product)).map(r=>r.prio)):0;

/* photos and PDF files: camera on phone and tablet, or a file. Kept in memory only until they are saved. */
const PICS={};
const dropPics=k=>{(PICS[k]||[]).forEach(p=>p.url&&URL.revokeObjectURL(p.url));delete PICS[k]};
const pics=(docs,where)=>docs.length?`<div class="pics">${docs.map((d,i)=>`<figure>${d.url?`<img src="${E(d.url)}" alt="${E(d.name)}">`:'<span class="f">PDF</span>'}<button data-a="unpic" data-id="${where}" data-v="${i}" aria-label="Remove ${E(d.name)}">Remove</button></figure>`).join('')}</div>`:'';
const uploader=(where,docs)=>`<div class="upw"><div class="up"><label>Take photo<input type="file" id="cam-${where}" data-up="${where}" accept="image/*" capture="environment"></label><label>Choose file<input type="file" id="file-${where}" data-up="${where}" accept="image/*,application/pdf" multiple></label></div>${pics(docs,where)}</div>`;
const mine=(t,role)=>PICS[t.id+'-'+role]||[];
/* a photo becomes a JPEG of at most 1280 px; a PDF stays as it is, up to 5 MB */
async function shrink(f){
 if(f.type=='application/pdf'){if(f.size>MAX_PDF)throw Error('A PDF can be 5 MB at most.');return{name:f.name,blob:f,type:f.type,url:''}}
 if(!f.type.startsWith('image/'))throw Error('Choose a photo or a PDF file.');
 const src=URL.createObjectURL(f),img=new Image();img.src=src;
 try{await img.decode()}catch(e){URL.revokeObjectURL(src);throw Error('This photo cannot be opened. Take it again or choose another file.')}
 const k=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(src);
 const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.7));
 if(!blob||blob.size>MAX_PDF)throw Error('This photo cannot be used. Take it again.');
 return{name:(f.name||'photo').replace(/\.[^.]*$/,'')+'.jpg',blob,type:'image/jpeg',url:URL.createObjectURL(blob)}}
const shown=l=>l.length?`<div class="pics">${l.map(p=>`<figure>${!p.url?'<span class="f">Not available</span>':/\.pdf$/i.test(p.path)?`<a class="f" href="${E(p.url)}" target="_blank" rel="noopener">Open PDF</a>`:`<a href="${E(p.url)}" target="_blank" rel="noopener"><img src="${E(p.url)}" alt="${E(p.name)}"></a>`}<figcaption>${E(STAGE[p.stage]||'')}, ${E(p.added_by)}</figcaption></figure>`).join('')}</div>`:'<p style="color:var(--mute)">No photos or files.</p>';

/* the Customer step is only for outward trucks */
const stepsOf=()=>['Type','Unit','Product',...(U.draft.dir=='out'?['Customer']:[]),'Truck','Photo','Review'];
const key=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),digits=s=>s.replace(/\D/g,'');
function problem(n){const d=U.draft;n=stepsOf()[n-1];
 return n=='Type'?(d.dir?'':'Select outward or inward.'):n=='Unit'?(d.unit?'':'Select a unit.'):n=='Product'?(d.items.length?'':'Select at least one product.'):n=='Customer'?(D.need.customer&&!d.customer?'Select a customer.':''):n=='Truck'?(key(d.no).length<6?'Enter the full truck number.':S.trucks.some(t=>!t.closed&&key(t.no)==key(d.no))?'This truck already has an open entry.':!d.driver.trim()?'Enter the driver name.':digits(d.phone).length!=10?'Enter a 10 digit mobile number.':''):n=='Photo'?(D.need.guard&&!(PICS.draft||[]).length?'Add a photo or file of the letter / PO.':''):''}
const reach=()=>{let n=1;while(n<stepsOf().length&&!problem(n))n++;return n};
function entry(){
 const d=U.draft;
 const myUnits=unitsOf(me().parkingId);
 if(d.unit&&!myUnits.some(u=>u.id==d.unit))Object.assign(d,{unit:'',items:[]});
 d.items=d.items.filter(id=>prodOf().some(p=>p.id==id));
 if(d.customer&&(d.dir!='out'||!D.customers.some(c=>c.id==d.customer)))d.customer='';
 const STEPS=stepsOf(),at=l=>STEPS.indexOf(l)+1,out=d.dir=='out',pr=rulePrio(d);
 const max=reach(),st=Math.min(d.step||1,max),n=u=>D.products.filter(p=>p.unit==u&&p.dir==d.dir).length,type=d.dir=='out'?'Outward':'Inward';d.step=st;
 const many=new Set(prodOf().map(p=>p.gateId)).size>1,np=(PICS.draft||[]).length;
 const f=(k,l,x)=>`<label><span class="lab">${l} *</span><input id="${k}" data-d="${k}" required autocomplete="off" ${x} value="${E(d[k])}"></label>`;
 const B={Type:()=>`<h2 id="sh" tabindex="-1">Is the truck outward or inward?</h2><p>Select one to continue.</p><div class="pick two">${[['out','Outward','Came to pick up material'],['in','Inward','Came to deliver material']].map(([k,a,b])=>`<button class="opt" data-a="dir" data-id="${k}" aria-pressed="${d.dir==k}">${a}<small>${b}</small></button>`).join('')}</div>`,
 Unit:()=>`<h2 id="sh" tabindex="-1">Which unit is the truck going to?</h2><p>${type} truck. If the driver does not know, check the product on the letter or PO.</p>${myUnits.length?`<div class="pick">${myUnits.map(({id:k,name:l})=>`<button class="opt" data-a="unit" data-id="${k}" aria-pressed="${d.unit==k}" ${n(k)?'':'disabled'}>${E(l)}<small>${n(k)?n(k)+(n(k)>1?' products':' product'):'No products'}</small></button>`).join('')}</div>`:'<p class="note" role="status">No units are assigned to your parking. Ask the admin.</p>'}`,
 Product:()=>`<h2 id="sh" tabindex="-1">Which product?</h2><p>${type} products of ${E(unitName(d.unit))}. Select one or more.</p><input id="pq" type="search" placeholder="Search product" aria-label="Search product" autocomplete="off" value="${E(U.pq||'')}"><div class="plist" id="plist">${plist()}</div>${many?'<p style="color:var(--mute);font-size:14px;margin-top:12px">Products of one gate can go together.</p>':''}`,
 Customer:()=>`<h2 id="sh" tabindex="-1">Which customer?</h2><p>${D.need.customer?'':'Optional. '}Search and select the customer. If the name is not in the list, type it and add it.</p><input id="cq" type="search" placeholder="Search or type customer name" aria-label="Search or type customer name" autocomplete="off" maxlength="120" value="${E(U.cq||'')}"><div class="plist drop" id="clist">${clist()}</div>`,
 Truck:()=>`<h2 id="sh" tabindex="-1">Truck and driver details</h2><p>All fields are required.</p><div class="fields">${f('no','Truck number','autocapitalize="characters" placeholder="GJ16 AB 1234"')}${f('driver','Driver name','autocapitalize="words"')}${f('phone','Driver mobile','type="tel" inputmode="numeric" maxlength="14" placeholder="10 digits"')}</div>`,
 Photo:()=>`<h2 id="sh" tabindex="-1">Photo of the letter / PO</h2><p>${D.need.guard?'At least one photo or file is required.':'Optional.'} A PDF can be 5 MB at most.</p>${uploader('draft',PICS.draft||[])}`,
 Review:()=>`<h2 id="sh" tabindex="-1">Check and save</h2><p>${E(parkName(me().parking))}</p><div class="rev">${[['Type',type,'Type'],['Unit',E(unitName(d.unit)),'Unit'],['Product',D.products.filter(p=>d.items.includes(p.id)).map(p=>pn(p.name)).join(', '),'Product'],['Gate',E(dgate()),''],...(out?[['Customer',E(D.customers.find(c=>c.id==d.customer)?.name||'Not selected'),'Customer'],['Priority',PRIO[pr]+(pr?` (${RULE})`:''),'']]:[]),['Truck',E(d.no.trim().toUpperCase().replace(/\s+/g,' ')),'Truck'],['Driver',E(d.driver),'Truck'],['Mobile',E(d.phone),'Truck'],['Photos',np,'Photo']].map(([a,b,k])=>`<div><span>${a}</span><strong>${b}</strong>${k?`<button data-a="step" data-id="${at(k)}" aria-label="Edit ${a}">Edit</button>`:''}</div>`).join('')}</div>`};
 return`<header><h1>New truck entry</h1></header><section class="wiz"><ol class="steps">${STEPS.map((l,i)=>`<li><button data-a="step" data-id="${i+1}" class="${i+1<max&&i+1!=st?'done':''}" ${i+1==st?'aria-current="step"':''} ${i+1>max?'disabled':''}><i>${i+1}</i><span>${l}</span></button></li>`).join('')}</ol><div class="stepb">${B[STEPS[st-1]]()}${d.err?`<p class="err" role="alert" style="margin-top:14px">${E(d.err)}</p>`:''}</div><div class="foot">${st>1?`<button class="btn" data-a="step" data-id="${st-1}">Back</button>`:''}${st<STEPS.length?`<button class="btn pri" id="next" data-a="next" ${STEPS[st-1]!='Truck'&&problem(st)?'disabled':''}>Next</button>`:'<button class="btn pri" data-a="saveEntry">Save entry</button>'}</div></section>`}

const change=(t,k,y)=>t[k]=='no'?btn(k,t.id,y,'yes','data-v="'+(k=='gps'?'yes':'ok')+'"'+(k=='safety'&&t.qad=='sent'?' disabled title="Wait for QAD"':'')):btn(k,t.id,k=='gps'?'Change to No':'Change to reject','rej','data-v="no"');
function body(role,tab){
 const L=queue(role,tab),k=role+'/'+tab;
 if(k=='guard/calls')return cards(L,t=>card(t,prioTag(t),[['Go to',E(t.unitName)+', '+E(t.gate)],['Driver',E(t.driver)],['Mobile',`<a href="tel:${E(t.phone.replace(/\s/g,''))}" style="color:var(--link)">${E(t.phone)}</a>`],['Called at',time(t.called)]],'',1),'No truck is called right now','A truck appears here as soon as a gate calls it.');
 if(tab=='mine'||tab=='all')return allView();
 if(role=='gps')return cards(L,t=>card(t,tab=='done'?tag(t.gps=='yes'?['Yes','ok']:['No','no']):'',[['Driver',E(t.driver)],['Mobile',E(t.phone)],['Waiting',waited(t)]],tab=='todo'?uploader(t.id+'-gps',mine(t,'gps'))+btn('gps',t.id,'Yes','yes','data-v="yes"')+btn('gps',t.id,'No','rej','data-v="no"'):change(t,'gps','Change to Yes'),1),tab=='todo'?'All GPS work is done':'Nothing here yet','New outward trucks appear after the guard saves the entry.');
 if(role=='safety')return cards(L,t=>card(t,tab=='done'?tag(t.safety=='ok'?['OK','ok']:['Rejected','no']):t.qad?tag(t.qad=='sent'?['With QAD','wait']:['QAD done','ok']):dirTag(t),[['Product',items(t)],['Driver',E(t.driver)],['QAD',t.qad?t.qad=='sent'?'In progress':'Done':'Not sent'],['Waiting',waited(t)]],tab=='todo'?uploader(t.id+'-safety',mine(t,'safety'))+btn('safety',t.id,'Safety OK','yes','data-v="ok" '+(t.qad=='sent'?'disabled title="Wait for QAD"':''))+(t.qad?'':btn('qadsend',t.id,'Send to QAD'))+btn('safety',t.id,'Reject','rej','data-v="no"'):change(t,'safety','Change to OK'),1),tab=='todo'?'All trucks are checked':'Nothing here yet','New trucks appear after the guard saves the entry.');
 if(role=='qad')return cards(L,t=>card(t,tag(t.qad=='done'?['Done','ok']:['Pending','wait']),[['Product',items(t)],['Parking',E(t.parking)],['Unit',E(t.unitName)]],tab=='todo'?btn('qaddone',t.id,'QAD done','yes'):'',1),'No truck here','Trucks appear when the safety team sends them.');
 if(role=='sales')return cards(L,t=>card(t,tab=='done'?tag(t.sales=='ok'?['OK','ok']:['Rejected','no']):prioTag(t),[['Product',items(t)],...custInfo(t),['Unit',E(t.unitName)],['Gate',E(t.gate)],['Waiting',waited(t)]],tab=='todo'?btn('sales',t.id,'Verified, OK','yes','data-v="ok"')+btn('sales',t.id,'Reject','rej','data-v="no"'):change(t,'sales','Change to OK'),1),tab=='todo'?'All trucks are verified':'Nothing here yet','New outward trucks appear after the guard saves the entry.');
 if(k=='marketing/prio')return L.length?`<div class="rows">${(limit?L.slice(0,limit):L).map(t=>row(t,1)).join('')}</div>`:none('No truck is waiting','Trucks leave this list once a gate calls them.');
 if(k=='gate/ready'){const o=L.filter(t=>t.dir=='out').length,f=['out','in'].includes(U.gf)?U.gf:'';return`<div class="stats">${[['out',o,'Outward, to pick up'],['in',L.length-o,'Inward, to deliver']].map(([d,n,l])=>`<button data-a="gf" data-id="${d}" aria-pressed="${f==d}"><b>${n}</b>${l}</button>`).join('')}</div>`+cards(L.filter(t=>!f||t.dir==f),t=>card(t,dirTag(t)+prioTag(t),[['Product',items(t)],...custInfo(t),['Parking',E(t.parking)],['Waiting',waited(t)]],btn('call',t.id,'Call to gate','pri'),1),'No truck is ready','A truck appears here when its approvals are complete.')}
 if(role=='gate')return cards(L,t=>card(t,t.closed?tag(['Completed','ok']):dirTag(t),[['Product',items(t)],...custInfo(t),['Driver',E(t.driver)],['Called at',when(t.called)],...(t.closed?[['Entry at',when(t.closed)]]:[])],t.closed?'':btn('close',t.id,'Save gate entry','pri'),1),'No truck here',tab=='called'?'Call a truck from the ready list.':'Completed trucks appear after gate entry.')+(tab=='closed'&&!limit?moreBtn():'');
 if(!D.ready)return notReady();
 const opt=(l,v)=>l.map(x=>`<option value="${E(x[0])}" ${v==x[0]?'selected':''}>${E(x[1])}</option>`).join(''),err=k=>U.err==k?`<p class="err" role="alert">${E(U.msg)}</p>`:'',keep=id=>E(U.keep?.[id]||'');
 if(tab=='setup')return setup(opt,err,keep);
 if(tab=='rules')return rulesView(opt,err);
 if(tab=='customers')return`${panel('Add a customer',`<label><span class="lab">Customer name</span><input id="cname" autocomplete="off" value="${keep('cname')}"></label><button class="btn pri" data-a="addCustomer">Add customer</button>`,err('c'))}${D.customers.length?finder('Search customer','Search customers')+table(['Customer','Added by',''],custRows()):none('No customers yet','Add the customers one by one with the form above.')}`;
 if(tab=='users'){const gateOf=id=>D.gates.find(g=>g.id==id),where=u=>u.gate_id?(g=>g?g.name+', '+unitName(g.unit):'')(gateOf(u.gate_id)):u.parking_id?parkName(D.parkings.find(p=>p.id==u.parking_id)?.name):'All';
  return`<section class="panel"><h2 class="sec">Add a user</h2><form id="userForm" class="fields" novalidate autocomplete="off"><label><span class="lab">Name</span><input id="uname" autocomplete="off" maxlength="80"></label><label><span class="lab">User ID</span><input id="uid" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="40" placeholder="e.g. guard.p1"></label><label><span class="lab">Role</span><select id="urole">${opt(Object.entries(ROLES),'guard')}</select></label><label id="wpark"><span class="lab">Parking</span><select id="upark">${opt(D.parkings.map(p=>[p.id,p.name]))}</select></label><label id="wgate" hidden><span class="lab">Gate</span><select id="ugate">${opt(D.gates.map(g=>[g.id,g.name+', '+unitName(g.unit)]))}</select></label><div class="pwbox"><label for="upw"><span class="lab">Temporary password</span></label><input id="upw" type="password" autocomplete="new-password" autocapitalize="none" spellcheck="false" required><button type="button" class="plain" data-a="showpw" data-short="1" aria-label="Show password" aria-pressed="false">Show</button></div><button class="btn pri" type="submit">Add user</button><p class="err" role="alert"></p></form><p class="hint">User ID: 3 to 40 characters, only a-z, 0-9, dot, _ and -. The user must change the temporary password at the first sign-in. Parking and gate cannot be changed later.</p></section>
 ${table(['Name','User ID','Role','Works at','Status',''],D.users.map(u=>`<tr><td data-l="Name"><strong>${E(u.name)}</strong></td><td data-l="User ID">${E(u.user_id)}</td><td data-l="Role">${E(ROLES[u.role]||u.role)}</td><td data-l="Works at">${E(where(u))}</td><td data-l="Status">${tag(!u.active?['Disabled','no']:u.must_change_password?['New password due','wait']:['Active','ok'])}</td><td class="do">${u.id==ME.id?'<span class="you">You</span>':`<span class="acts">${btn('resetpw',u.id,'Reset password')}${u.active?btn('active',u.id,U.sure=='off'+u.id?'Tap again to disable':'Disable','rej','data-v="off"'):btn('active',u.id,'Enable','','data-v="on"')}</span>`}</td></tr>`).join(''))}`}
 const no=D.gates.length?'':'disabled';
 return`${panel('Add a product',`<label><span class="lab">Product name</span><input id="pname" autocomplete="off" value="${keep('pname')}" ${no}></label><label><span class="lab">Gate</span><select id="pgate" ${no}>${opt(D.gates.map(g=>[g.id,unitName(g.unit)+', '+g.name]),U.pgate)}</select></label><label><span class="lab">Type</span><select id="pdir" ${no}>${opt([['out','Outward'],['in','Inward']],U.pdir)}</select></label><button class="btn pri" data-a="addProduct" ${no}>Add product</button>`,no?'<p class="note">Add a gate first.</p>':err('d'))}${D.products.length?finder('Search product or gate','Search products')+table(['Product','Unit','Gate','Type',''],prodRows()):none('No products yet','Add the products one by one with the form above. Each product needs its gate and type.')}`}
/* admin forms and tables: the same look on Setup, Products and Users */
const panel=(title,fields,below)=>`<section class="panel"><h2 class="sec">${title}</h2><div class="fields">${fields}</div>${below}</section>`;
const table=(heads,rows)=>`<div class="tbl"><table class="stack"><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody id="list">${rows}</tbody></table></div>`;
const finder=(p,l)=>`<div class="filters"><input id="q" type="search" placeholder="${p}" aria-label="${l}" value="${E(U.q)}" autocomplete="off"></div>`;
const delBtn=(k,id,l)=>btn('del',id,U.sure==k+id?'Tap again to delete':'Delete','rej',`data-v="${k}" aria-label="${U.sure==k+id?'Tap again to delete':'Delete'} ${E(l)}"`);
/* Setup: one tab for each list. Order everywhere: Parking, Units, Gates, Products, Customers, Users. */
const SETUP=[['parking','Parking'],['units','Units'],['gates','Gates'],['rules','Rules']];
function setup(opt,err,keep){
 const st=SETUP.some(x=>x[0]==U.st)?U.st:'parking',name=(id,l,x='')=>`<label><span class="lab">${l}</span><input id="${id}" autocomplete="off" maxlength="80" value="${keep(id)}" ${x}></label>`;
 const pick=(id,l,list,v,x)=>`<label><span class="lab">${l}</span><select id="${id}" ${x}><option value="">Select ${l.toLowerCase()}</option>${opt(list.map(o=>[o.id,o.name]),v)}</select></label>`;
 const add=(a,l,x='')=>`<button class="btn pri" data-a="${a}" ${x}>${l}</button>`,first=l=>`<p class="note">Add a ${l} first.</p>`,mute=s=>`<span class="nou">${s}</span>`;
 const T={
 parking:()=>panel('Add a parking',name('kname','Parking name')+add('addParking','Add parking'),err('p'))
  +(D.parkings.length?table(['Parking','Units',''],D.parkings.map(p=>`<tr><td data-l="Parking"><strong>${E(p.name)}</strong></td><td data-l="Units">${E(unitsOf(p.id).map(u=>u.name).join(', '))||mute('No units yet')}</td><td class="do">${delBtn('parking',p.id,p.name)}</td></tr>`).join('')):none('No parking yet','Add the first parking with the form above.')),
 units:()=>{const no=D.parkings.length?'':'disabled';return panel('Add a unit',name('nname','Unit name',no)+pick('npark','Parking',D.parkings,U.npark,no)+add('addUnit','Add unit',no),(no?first('parking'):'')+err('u'))
  +(D.units.length?table(['Unit','Parking','Gates',''],D.units.map(u=>{const p=parkingOf(u.id);return`<tr><td data-l="Unit"><strong>${E(u.name)}</strong></td><td data-l="Parking"><select id="up-${E(u.id)}" data-pu="${E(u.id)}" class="${p?'':'due'}" aria-label="Parking of ${E(u.name)}" ${no}>${p?'':'<option value="" selected disabled>Select parking</option>'}${opt(D.parkings.map(x=>[x.id,x.name]),p?.id)}</select></td><td data-l="Gates">${E(D.gates.filter(g=>g.unit==u.id).map(g=>g.name).join(', '))||mute('No gates yet')}</td><td class="do">${delBtn('unit',u.id,u.name)}</td></tr>`}).join('')):none('No units yet','Each unit belongs to one parking.'))},
 gates:()=>{const no=D.units.length?'':'disabled';return panel('Add a gate',name('gname','Gate name',no)+pick('gunit','Unit',D.units,U.gunit,no)+add('addGate','Add gate',no),(no?first('unit'):'')+err('g'))
  +(D.gates.length?table(['Gate','Unit','Parking','Products',''],D.gates.map(g=>`<tr><td data-l="Gate"><strong>${E(g.name)}</strong></td><td data-l="Unit">${E(unitName(g.unit))}</td><td data-l="Parking">${E(parkingOf(g.unit)?.name)||mute('Not selected')}</td><td data-l="Products">${D.products.filter(p=>p.gateId==g.id).length}</td><td class="do">${delBtn('gate',g.id,g.name)}</td></tr>`).join('')):none('No gates yet','Each gate belongs to one unit.'))},
 rules:()=>`<section class="panel"><h2 class="sec">Rules</h2><div>${[['guard','Guard must add a photo or file'],['gps','GPS team must add a photo or file'],['safety','Safety team must add a photo or file'],['customer','Guard must select a customer for outward trucks'],['tone','Play a tone for new work and priority trucks']].map(([k,l])=>`<label class="sw"><input type="checkbox" id="need-${k}" data-need="${k}" ${D.need[k]?'checked':''}>${l}</label>`).join('')}</div></section>`};
 return`<div class="tabs" role="group" aria-label="Setup">${SETUP.map(([k,l])=>`<button data-a="stab" data-id="${k}" aria-pressed="${st==k}">${l}</button>`).join('')}</div>${T[st]()}`}
const prodRows=()=>{const q=U.q.toLowerCase();return D.products.filter(p=>(p.name+p.gate+unitName(p.unit)).toLowerCase().includes(q)).map(p=>`<tr><td data-l="Product"><strong>${pn(p.name)}</strong></td><td data-l="Unit">${E(unitName(p.unit))}</td><td data-l="Gate">${E(p.gate)}</td><td data-l="Type">${p.dir=='out'?'Outward':'Inward'}</td><td class="do">${delBtn('product',p.id,p.name)}</td></tr>`).join('')||'<tr><td colspan="5" class="nou">No product found. Change the search.</td></tr>'};
/* long tables show the first 200 rows; the search finds the others */
const rowsOf=(l,f,cols,what)=>l.slice(0,200).map(f).join('')+(l.length>200?`<tr><td colspan="${cols}" class="nou">Showing 200 of ${l.length}. Search to find the others.</td></tr>`:'')||`<tr><td colspan="${cols}" class="nou">No ${what} found. Change the search.</td></tr>`;
const custRows=()=>{const q=U.q.trim().toLowerCase();return rowsOf(D.customers.filter(c=>c.name.toLowerCase().includes(q)),c=>`<tr><td data-l="Customer"><strong>${E(c.name)}</strong></td><td data-l="Added by">${E(c.by||'Admin')}</td><td class="do">${delBtn('customer',c.id,c.name)}</td></tr>`,3,'customer')};
/* Marketing: priority of a customer and product together. The database uses it when the guard saves an entry. */
const plain=n=>n.replace(/^\(EXPORT\)\s*/,'Export: ');
const ruleList=()=>{const c=new Map(D.customers.map(x=>[x.id,x.name])),p=new Map(D.products.map(x=>[x.id,x])),cmp=(a,b)=>a.localeCompare(b,'en',{numeric:true,sensitivity:'base'});
 return D.prioRules.filter(r=>c.has(r.customer)&&p.has(r.product)).map(r=>({...r,id:r.customer+'|'+r.product,name:c.get(r.customer),p:p.get(r.product)})).sort((a,b)=>cmp(a.name,b.name)||cmp(a.p.name,b.p.name))};
const HIGH=[[1,PRIO[1]],[2,PRIO[2]]];
const ruleRows=()=>{const q=U.q.trim().toLowerCase();
 return rowsOf(ruleList().filter(r=>[r.name,r.p.name,unitName(r.p.unit),r.p.gate].join(' ').toLowerCase().includes(q)),r=>`<tr><td data-l="Customer"><strong>${E(r.name)}</strong></td><td data-l="Product"><span>${pn(r.p.name)}</span></td><td data-l="Unit" class="nw">${E(unitName(r.p.unit))}</td><td data-l="Gate" class="nw">${E(r.p.gate)}</td><td data-l="Priority" class="nw"><select id="rp-${E(r.id)}" data-rp="${E(r.id)}" aria-label="Priority of ${E(r.name)}, ${E(plain(r.p.name))}">${HIGH.map(([v,l])=>`<option value="${v}" ${r.prio==v?'selected':''}>${l}</option>`).join('')}</select></td><td class="do">${delBtn('rule',r.id,r.name+', '+plain(r.p.name))}</td></tr>`,6,'rule')};
function rulesView(opt,err){
 const prods=D.products.filter(p=>p.dir=='out'),no=D.customers.length&&prods.length?'':'disabled';
 const pick=(id,l,list,v)=>`<label><span class="lab">${l}</span><select id="${id}" ${no}><option value="">Select ${l.toLowerCase()}</option>${opt(list,v)}</select></label>`;
 return panel('Add a rule',pick('rcust','Customer',D.customers.map(c=>[c.id,c.name]),U.rcust)+pick('rprod','Product',prods.map(p=>[p.id,[plain(p.name),unitName(p.unit),p.gate].join(', ')]),U.rprod)+`<label><span class="lab">Priority</span><select id="rprio" ${no}>${opt(HIGH,U.rprio)}</select></label><button class="btn pri" data-a="addRule" ${no}>Save rule</button>`,(no?`<p class="note">${D.customers.length?'No outward products yet.':'No customers yet.'} The admin adds them.</p>`:'')+err('r'))
  +(D.prioRules.length?finder('Search customer or product','Search rules')+table(['Customer','Product','Unit','Gate','Priority',''],ruleRows()):none('No rules yet','Without a rule, a new truck gets Normal priority.'))}
/* tabs whose table is searched on the screen only */
const FIND={products:prodRows,customers:custRows,rules:ruleRows};
/* data is loading, or could not load */
const notReady=()=>(D.failed&&!D.ready)||(S.failed&&!S.ready)?`<div class="empty"><b>Cannot load the data</b>Check the internet and try again.<div class="acts" style="justify-content:center;margin-top:16px"><button class="btn" style="flex:0 1 200px" data-a="reload">Try again</button></div></div>`:'<p style="color:var(--mute)">Loading...</p>';

/* ---------- loading and live updates ---------- */
let BUSY=false,STARTED=false,LOAD=null,NEXT=null,WARNED=false,DRAWN=0;
/* a background load redraws only when something changed (or once a minute, for the waiting times) */
const sig=()=>JSON.stringify([S.ready,S.failed,D.ready,D.failed,S.trucks,S.seen,D.parkings,D.parkingUnits,D.units,D.gates,D.products,D.customers,D.prioRules,D.users,D.need]);
const ACTED={};   /* trucks this user just changed: no "new work" tone for them */
async function syncSetup(){D.loading=true;try{await loadSetup()}catch(e){if(!D.ready)D.failed=true}D.loading=false}
/* Loads the trucks again (and the setup if asked), then redraws without losing typed text.
   detect: tell the user about new work with a tone and a message. */
function refresh(o={}){
 if(!me())return Promise.resolve();
 if(LOAD){NEXT={setup:!!(NEXT?.setup||o.setup),detect:!!(NEXT?.detect||o.detect)};return LOAD}
 LOAD=(async()=>{const before=work(),who=ME,s0=sig();
  try{if(o.setup||!D.ready){D.loading=true;await loadSetup()}await loadTrucks();WARNED=false}
  catch(e){if(!D.ready)D.failed=true;if(!S.ready)S.failed=true;if(D.ready&&S.ready&&!WARNED){WARNED=true;toast('Cannot update the data. Check the internet.')}}
  D.loading=false;
  if(ME!==who||!me())return;
  if(sig()!=s0||Date.now()-DRAWN>6e4)redraw();if(o.detect)tellNew(before)})().finally(()=>{LOAD=null;if(NEXT){const n=NEXT;NEXT=null;refresh(n)}});
 return LOAD}
let liveT=0,liveSetup=false,LIVE_DOWN=false;
const SETUP_TABLES=['settings','parkings','parking_units','units','gates','products','customers','customer_priorities'];
function goLive(){startLive(table=>{if(SETUP_TABLES.includes(table))liveSetup=true;clearTimeout(liveT);liveT=setTimeout(()=>{const s=liveSetup;liveSetup=false;refresh({setup:s,detect:true})},400)},
 (s,ch)=>{if(!me()||ch!==LIVE)return;
  if(s=='SUBSCRIBED'){if(LIVE_DOWN){LIVE_DOWN=false;refresh({setup:true,detect:true})}}
  else if(s=='CHANNEL_ERROR'||s=='TIMED_OUT'||s=='CLOSED'){if(!LIVE_DOWN){LIVE_DOWN=true;if(navigator.onLine)toast('Live updates stopped. Trying again...')}if(s=='CLOSED')setTimeout(()=>{if(me()&&LIVE_DOWN&&ch===LIVE)goLive()},5000)}})}
addEventListener('online',()=>{if(!me())return;toast('Back online. Loading the latest data.');goLive();refresh({setup:true,detect:true})});
addEventListener('offline',()=>{if(me())toast('No internet. The screen updates again when it is back.')});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me()&&Date.now()-S.at>10000)refresh({setup:true,detect:true})});
addEventListener('pageshow',e=>{if(e.persisted&&me())refresh({setup:true,detect:true})});
/* a gate does not get a live message when a truck stops being ready for it, so check every 45 seconds as well */
setInterval(()=>{if(!document.hidden&&me()&&STARTED)refresh({detect:true})},45000);

/* redraw after a background load: typed text, focus and cursor stay as they were */
function redraw(){
 const v=$('view'),a=document.activeElement,fid=a&&v.contains(a)?a.id:'',vals={};let s0=null,s1=null;
 try{s0=a.selectionStart;s1=a.selectionEnd}catch(e){}
 v.querySelectorAll('input[id],select[id],textarea[id]').forEach(i=>{if(!['checkbox','radio','file'].includes(i.type)&&!i.dataset.pu&&!i.dataset.rp)vals[i.id]=i.value});
 draw(1);
 for(const [id,val] of Object.entries(vals)){const i=$(id);if(i&&!['checkbox','radio','file'].includes(i.type)&&(i.tagName!='SELECT'||[...i.options].some(o=>o.value==val)))i.value=val}
 if($('urole')){$('wpark').hidden=!ATPARK.includes($('urole').value);$('wgate').hidden=$('urole').value!='gate'}
 if(fid){const i=$(fid);if(i){i.focus({preventScroll:true});try{if(s0!=null)i.setSelectionRange(s0,s1)}catch(e){}}}}
/* while a change is saved, every button that changes data stays closed */
function markBusy(){document.querySelectorAll('[data-a],[data-pu],[data-rp],[data-need]').forEach(b=>{if(b.dataset.a&&!DBA.has(b.dataset.a))return;
 if(BUSY&&!b.disabled){b.disabled=true;b.dataset.busy=1;if(U.busy==[b.dataset.a,b.dataset.id,b.dataset.v].join('|')&&b.classList.contains('btn'))b.textContent='Saving...'}
 else if(!BUSY&&b.dataset.busy){b.disabled=false;delete b.dataset.busy}})}
/* runs one change; the database decides, then everything is loaded again */
async function act(b,work){
 if(BUSY)return;BUSY=true;U.busy=b?[b.dataset.a,b.dataset.id,b.dataset.v].join('|'):'';if(b?.dataset.id)ACTED[b.dataset.id]=Date.now();
 markBusy();let r,err='';
 try{r=await work()}catch(x){err=x.message||OFFLINE}
 BUSY=false;U.busy='';if(b?.dataset.id)ACTED[b.dataset.id]=Date.now();
 await refresh();while(LOAD)await LOAD;if(!BUSY&&me())redraw();
 const msg=err||(typeof r=='function'?r():r);if(msg)toast(msg);
 const f=b&&[...document.querySelectorAll(`[data-a="${b.dataset.a}"]`)].find(x=>x.dataset.id==b.dataset.id&&x.dataset.v==b.dataset.v);
 if(f&&!document.activeElement?.closest?.('input,select'))f.focus({preventScroll:true})}

/* dashboards */
const today=ms=>ms&&new Date(ms).toDateString()==new Date().toDateString();
const bars=(title,rows)=>{const m=Math.max(1,...rows.map(r=>r[1]));return`<section class="card"><h2 class="sec">${title}</h2><div>${rows.map(([l,n])=>`<div class="bar"><span>${E(l)}</span><i><b style="width:${n/m*100}%"></b></i><strong>${n}</strong></div>`).join('')||'No data yet.'}</div></section>`};
function home(){
 const u=me(),T=scope(),r=u.role,open=T.filter(t=>!t.closed),wait=open.filter(t=>!t.called),n=(l,f)=>l.filter(f).length,ready=n(wait,isReady),hold=n(wait,isHeld),called=n(open,t=>t.called),doneToday=n(T,t=>today(t.closed)),doneAll=S.oldDone+doneToday,out=wait.filter(t=>t.dir=='out');
 const tiles={guard:[['At parking now',wait.length,'mine'],['Called by gate',called,'calls',1],['Entered today',n(T,t=>today(t.t)),'mine'],['Completed today',doneToday,'mine'],['Completed, all days',doneAll,'mine']],
 gps:[['To do',n(out,t=>t.gps=='pending'),'todo'],['Marked Yes',n(out,t=>t.gps=='yes'),'done'],['Marked No',n(out,t=>t.gps=='no'),'done',1]],
 safety:[['To check',n(wait,t=>t.safety=='pending'),'todo'],['With QAD',n(wait,t=>t.qad=='sent'),'todo'],['Safety OK',n(wait,t=>t.safety=='ok'),'done'],['Rejected',n(wait,t=>t.safety=='no'),'done',1]],
 qad:[['To do',queue('qad','todo').length,'todo'],['Done',queue('qad','done').length,'done']],
 sales:[['To verify',n(out,t=>t.sales=='pending'),'todo'],['On hold',hold,'all',1],['Ready',ready,'all'],['Called',called,'all'],['Completed today',doneToday,'all'],['Completed, all days',doneAll,'all']],
 marketing:[['Not called yet',wait.length,'prio'],['Urgent',n(wait,t=>t.prio==2),'prio',1],['High',n(wait,t=>t.prio==1),'prio'],['Called',called,'all'],['Completed today',doneToday,'all'],['Completed, all days',doneAll,'all']],
 gate:[['Ready trucks',queue('gate','ready').length,'ready'],['High and Urgent',n(queue('gate','ready'),t=>t.prio),'ready',1],['Called',queue('gate','called').length,'called'],['Completed today',doneToday,'closed'],['Completed, all days',doneAll,'closed']],
 admin:[['Not called yet',wait.length,'home'],['On hold',hold,'home',1],['Ready',ready,'home'],['Called',called,'home'],['Completed today',doneToday,'home'],['Completed, all days',doneAll,'home']]}[r];
 const main={guard:'calls',gps:'todo',safety:'todo',qad:'todo',sales:'todo',marketing:'prio',gate:'called'}[r],title={guard:'Trucks to send now',gate:'Trucks on the way to your gate',marketing:'Next in line'}[r]||'Work waiting for you';
 let h=`<header><h1>${E(u.name)}</h1><p>${E(ROLES[r])}${place(u)?', '+E(place(u)):''}</p></header><div class="stats">${tiles.map(([l,c,t,hot])=>`<button data-a="tab" data-id="${t}" class="${hot&&c?'hot':''}"><b>${c}</b>${l}</button>`).join('')}</div>`;
 if(r=='guard')h+=`<button class="btn pri big" data-a="tab" data-id="entry">New truck entry</button>`;
 if(r=='admin'&&!(D.parkings.length&&D.units.length&&D.units.every(u=>parkingOf(u.id))&&D.gates.length&&D.products.length&&(D.customers.length||!D.need.customer)&&D.users.length>1))h+=`<section class="card"><h2 class="sec">Finish the setup</h2><div>${[['Add parking',D.parkings.length,'setup','parking'],['Add units',D.units.length,'setup','units'],['Add gates',D.gates.length,'setup','gates'],['Add products',D.products.length,'products'],['Add customers',D.customers.length,'customers'],['Add users',D.users.length-1,'users']].map(([l,c,t,v])=>{const due=v=='units'?D.units.filter(u=>!parkingOf(u.id)).length:0;return`<div class="li"><strong>${l}</strong><span class="tag ${c&&!due?'ok':'wait'}">${due?due+' without parking':c?c+' added':'Pending'}</span><button class="btn" data-a="tab" data-id="${t}" data-v="${v||''}">Open</button></div>`}).join('')}</div></section>`;
 if(main){limit=4;h+=`<h2 class="sec">${title}</h2>`+body(r,main);limit=0}
 if(['sales','marketing','admin'].includes(r))h+=`<div class="duo">${bars('Trucks by status',[['In progress',n(wait,t=>!isReady(t)&&!isHeld(t))],['On hold',hold],['Ready',ready],['Called',called],['Completed today',doneToday]])}${bars('Open trucks by unit',[...new Set(open.map(t=>t.unitName))].sort().map(x=>[x,n(open,t=>t.unitName==x)]))}</div>`;
 return h}

/* sign in, first password change, change password */
let AUTH={ready:false,down:false,note:''};   /* note: message shown on the sign-in screen */
const pwField=(id,l,ac)=>`<label><span class="lab">${l}</span><input id="${id}" type="password" autocomplete="${ac}" autocapitalize="none" spellcheck="false" required></label>`;
const showBtn='<button type="button" class="plain" data-a="showpw" aria-pressed="false">Show password</button>';
/* the page before the app: a navy panel with the name of the system, and the form beside it (above it on a phone) */
const YARD='<svg class="yard" viewBox="0 0 600 270" aria-hidden="true"><path class="ln" d="M2 4v146M66 4v146M130 4v146M194 4v146M258 4v146M322 4v146M386 4v146"/><path class="tr" d="M18 22h32v22h-32zM18 50h32v84h-32zM146 22h32v22h-32zM146 50h32v84h-32zM210 22h32v22h-32zM210 50h32v84h-32zM338 22h32v22h-32zM338 50h32v84h-32z"/><path class="rt" d="M98 150v32q0 28 28 28h424"/><path class="go" d="M340 192h88v36h-88zM434 192h24v36h-24z"/><path class="gt" d="M520 4v164M520 252v14"/><path class="un" d="M548 4h50v262h-50v-34h20v-44h-20z"/></svg>';
const gateway=x=>`<div class="login"><section class="lside"><div class="lname"><strong>Vehicle Management System</strong><span>DCM Shree Ram</span></div>${YARD}<p>From parking to unit gate, every truck in one place.</p></section><div class="lform"><div>${x}</div></div></div>`;
const pwOne=(id,l,ac)=>`<div class="pwbox"><label for="${id}"><span class="lab">${l}</span></label><input id="${id}" type="password" autocomplete="${ac}" autocapitalize="none" spellcheck="false" required><button type="button" class="plain" data-a="showpw" data-short="1" aria-pressed="false" aria-label="Show password">Show</button></div>`;
const loginView=()=>gateway(`<h1>Sign in</h1><p>Use the User ID and password given by your administrator.</p><form id="loginForm" class="pwform" novalidate><label><span class="lab">User ID or email</span><input id="lid" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>${pwOne('lpw','Password','current-password')}<p class="err" role="alert">${E(AUTH.note)}</p><button class="btn pri" type="submit">Sign in</button></form>`);
function pwView(first){
 const f=`<form id="pwForm" class="pwform" novalidate>${first?'':pwField('pcur','Current password','current-password')}${pwField('pnew','New password','new-password')}${pwField('pnew2','New password again','new-password')}${showBtn}<p class="err" role="alert"></p><div class="acts">${first?'<button class="btn" type="button" data-a="logout">Sign out</button>':'<button class="btn" type="button" data-a="tab" data-id="home">Cancel</button>'}<button class="btn pri" type="submit">Save new password</button></div></form>`;
 return first?gateway(`<h1>Set a new password</h1><p>Hi ${E(ME.name)}. Choose your own password before you start. Use at least 8 characters, different from the password you were given.</p>${f}`)
 :`<header><h1>Change password</h1><p>Use at least 8 characters. After the change, your other devices are signed out.</p></header><section class="card" style="max-width:460px">${f}</section>`}
const shut=()=>{if($('dlg').open)$('dlg').close()};

function draw(keep){
 saveSession();
 if(!AUTH.ready){$('view').innerHTML=gateway(`<h1>${AUTH.down?'No connection':'Please wait'}</h1><p>${AUTH.down?'Cannot connect. Check the internet and try again.':'Loading...'}</p>${AUTH.down?'<button class="btn pri" data-a="retry">Try again</button>':''}`);return}
 if(!ME){shut();$('view').innerHTML=loginView();return}
 if(ME.must_change_password){shut();$('view').innerHTML=pwView(true);return}
 if(!STARTED){STARTED=true;refresh({setup:true});goLive()}
 const u=me(),N=NAV[u.role],ok=D.ready&&S.ready;if(U.tab!='password'&&!N.some(n=>n[0]==U.tab))U.tab=N[0][0];
 const y=keep?document.querySelector('main')?.scrollTop:0,h=HEAD[u.role+'/'+U.tab];
 $('view').innerHTML=`<div class="shell"><div class="side"><div class="brand">VMS<small>DCM Shree Ram</small></div><div class="me">${E(u.name)}<small>${E(place(u)||ROLES[u.role])}</small><button data-a="tab" data-id="password">Change password</button><button data-a="logout">Sign out</button></div></div><nav aria-label="Menu">${N.map(([k,l,i])=>{const c=ok&&BADGE.includes(k)?queue(u.role,k).length:0;return`<button data-a="tab" data-id="${k}" ${U.tab==k?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[i]}"/></svg>${l}${c?`<b>${c}</b>`:''}</button>`}).join('')}</nav><main>${U.tab=='password'?pwView(false):!ok?notReady():`${U.tab=='home'?home():''}${h?`<header><h1>${h[0]}</h1><p>${h[1]}</p></header>`:''}${U.tab=='entry'?entry():U.tab=='home'?'':body(u.role,U.tab)}`}</main></div>`;
 if(y)document.querySelector('main').scrollTop=y;DRAWN=Date.now();pop();markBusy()}

/* popup for High and Urgent trucks that are ready at this gate. It rings until Call or Later. */
const alerts=()=>{const u=me();return u?.role=='gate'&&S.ready?queue('gate','ready').filter(t=>t.prio&&(S.seen[t.id]||0)<t.prio):[]};
function pop(){const l=alerts(),dl=$('dlg');
 if(!l.length){if(dl.dataset.k=='pop'&&dl.open)dl.close();return}
 const h=`<div><h2 style="font-size:20px;font-weight:600">${l.length>1?l.length+' priority trucks are ready':'Priority truck is ready'}</h2><p style="color:var(--mute)">All approvals are done for ${E(me().gate)}.</p></div>${l.map(t=>`<section class="pt ${t.prio==2?'u':''}"><div class="top"><span class="plate">${E(t.no)}</span>${dirTag(t)}${prioTag(t)}</div>${DL([['Product',items(t)],...custInfo(t),['Parking',E(t.parking)],['Waiting',waited(t)],['Priority by',t.prioBy==RULE?'Customer and product rule':E(t.prioBy)]])}${btn('call',t.id,'Call to gate','pri')}</section>`).join('')}<button class="btn" data-a="later">Later</button>`;
 if(!(dl.open&&dl.dataset.k=='pop'&&dl.dataset.h==h)){$('dbody').innerHTML=h;dl.dataset.h=h}
 dl.dataset.k='pop';dl.setAttribute('aria-label','Priority truck');if(!dl.open)dl.showModal();ring()}
/* Esc on the popup counts as Later */
$('dlg').addEventListener('cancel',e=>{if($('dlg').dataset.k=='pop'){e.preventDefault();if(!BUSY)A.later('','',null)}});
$('dlg').addEventListener('close',()=>{$('dlg').dataset.k='';$('dlg').dataset.h=''});

function toast(msg){$('toast').innerHTML=`<span>${E(msg)}</span><button data-a="hide" aria-label="Close message">OK</button>`;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,8000)}
let timer;
const after=(id,m)=>()=>{const t=truck(id);return t&&!t.called&&isReady(t)?`${m} All approvals are done, ${t.gate} can see ${t.no}.`:m};
const start=(tab)=>{U.q='';U.f='all';U.gf='';U.pq='';U.cq='';if(tab)U.tab=tab};
const same=(a,b)=>a.trim().toLowerCase()==b.trim().toLowerCase();
/* photos are uploaded first, then the action gets their paths */
const withPics=(id,role,need,fn)=>async()=>{const t=truck(id),k=id+'-'+role,p=PICS[k]||[];if(!t)throw Error('Truck not found.');
 if(t[role]=='pending'&&need&&!p.length)throw Error('Add a photo or file first.');
 const photos=await uploadAll(p);await fn(t,photos);dropPics(k);return t};
const A={
 logout:async()=>{try{await signOut()}catch(x){return toast(x.message)}reset();draw()},
 retry:async()=>{AUTH.down=false;draw();await boot()},
 hide:()=>{$('toast').hidden=true},
 tab:(id,v)=>{start(id);U.err='';U.keep={};if(v)U.st=v},stab:id=>{U.st=id;U.err='';U.keep={}},filter:id=>{U.f=id},gf:id=>{U.gf=U.gf==id?'':id},
 dir:id=>{const d=U.draft;if(d.dir!=id){Object.assign(d,{dir:id,unit:'',items:[]});U.pq='';if(id=='in'){d.customer='';U.cq=''}}d.err='';d.step=2},
 unit:id=>{const d=U.draft;if(d.unit!=id){Object.assign(d,{unit:id,items:[]});U.pq=''}d.err='';d.step=3},
 step:id=>{U.draft.err='';U.draft.step=+id},next:()=>{const d=U.draft;d.err=problem(d.step);if(!d.err)d.step++},
 saveEntry:(id,v,b)=>{const d=U.draft,bad=stepsOf().findIndex((s,i)=>problem(i+1))+1;if(bad){d.step=bad;d.err=problem(bad);return}
  return act(b,async()=>{d.err='';const out=d.dir=='out',no=d.no.trim().toUpperCase().replace(/\s+/g,' ');
   try{const photos=await uploadAll(PICS.draft||[]);
    await rpc('create_entry',{p_direction:d.dir,p_products:d.items,p_truck_no:no,p_driver_name:d.driver.trim(),p_driver_mobile:digits(d.phone),p_photos:photos,p_customer:out&&d.customer||null})}
   catch(x){d.err=x.message;return ''}
   dropPics('draft');U.draft=blankDraft();U.pq='';U.cq='';
   return out?`${no} saved. GPS, Safety, Sales and Marketing can see it now.`:`${no} saved. The safety team can see it now.`})},
 newCust:(id,v,b)=>{const n=custName();return act(b,async()=>{const c=await rpc('add_customer',{p_name:n});await syncSetup();
  if(!D.customers.some(x=>x.id==c))D.customers.push({id:c,name:n,by:''});
  U.draft.customer=c;U.draft.err='';U.cq='';if($('cq'))$('cq').value='';return ''})},
 gps:(id,v,b)=>act(b,async()=>{const t=await withPics(id,'gps',D.need.gps,(t,p)=>rpc('set_gps',{p_truck:t.id,p_ok:v=='yes',p_photos:p}))();
  return v=='yes'?after(id,'GPS marked Yes.'):`${t.no} is on hold. It will not go to the gate.`}),
 safety:(id,v,b)=>act(b,async()=>{const t=await withPics(id,'safety',D.need.safety,(t,p)=>rpc('set_safety',{p_truck:t.id,p_ok:v=='ok',p_photos:p}))();
  return v=='ok'?after(id,'Safety marked OK.'):`${t.no} is on hold. It will not go to the gate.`}),
 sales:(id,v,b)=>act(b,async()=>{const t=truck(id);await rpc('set_sales',{p_truck:+id,p_ok:v=='ok'});return v=='ok'?after(id,'Sales marked OK.'):`${t?.no} is on hold. It will not go to the gate.`}),
 qadsend:(id,v,b)=>act(b,async()=>{await rpc('send_to_qad',{p_truck:+id});return truck(id)?.no+' sent to QAD.'}),
 qaddone:(id,v,b)=>act(b,async()=>{await rpc('qad_done',{p_truck:+id});return 'QAD done. Safety can see it now.'}),
 prio:(id,v,b)=>act(b,async()=>{await rpc('set_priority',{p_truck:+id,p_priority:+v});return `${truck(id)?.no} priority is ${PRIO[v]}.`}),
 call:(id,v,b)=>act(b,async()=>{const t=truck(id);await rpc('call_to_gate',{p_truck:+id});return `${t?.no} called. The guard of ${parkName(t?.parking)} can see it now.`}),
 close:(id,v,b)=>act(b,async()=>{await rpc('gate_entry',{p_truck:+id});return `Gate entry saved. The record of ${truck(id)?.no} is closed.`}),
 later:(id,v,b)=>act(b,async()=>{for(const t of alerts()){ACTED[t.id]=Date.now();await rpc('popup_later',{p_truck:t.id})}return ''}),
 more:(id,v,b)=>act(b,async()=>(await loadMore())?'':'There are no older completed trucks.'),
 open:id=>{const t=truck(id),dl=$('dlg');if(!t)return;
  const head=`<div class="top"><span class="plate">${E(t.no)}</span>${dirTag(t)}${tag(stat(t))}</div>${track(t)}${DL([['Product',items(t)],...custInfo(t),['Going to',E(t.unitName)+', '+E(t.gate)],['Parking',E(t.parking)],['Driver',E(t.driver)+', '+E(t.phone)],['Priority',PRIO[t.prio]],['Entered',when(t.t)]])}`;
  const fill=x=>{if(dl.open&&dl.dataset.k=='truck'&&dl.dataset.id==id)$('dbody').innerHTML=head+x+'<button class="btn" data-a="shut">Close</button>'};
  dl.dataset.k='truck';dl.dataset.id=id;dl.dataset.h='';dl.setAttribute('aria-label','Truck details');$('dbody').innerHTML='';if(!dl.open)dl.showModal();fill('<p style="color:var(--mute)">Loading the history and photos...</p>');
  truckDetails(+id).then(({log,photos})=>fill(`<ul class="log">${log.map(x=>`<li><time>${when(Date.parse(x.at))}</time><span><strong>${E(x.action)}</strong> by ${E(x.user_name)}</span></li>`).join('')}</ul>${shown(photos)}`),x=>fill(`<p class="err">${E(x.message)}</p>`))},
 shut:()=>$('dlg').close(),
 unpic:(id,i)=>{const l=PICS[id]||[],[p]=l.splice(+i,1);if(p?.url)URL.revokeObjectURL(p.url);if(!l.length)delete PICS[id]},
 reload:()=>{D.failed=false;S.failed=false;refresh({setup:true})},
 addParking:()=>addRow('p','kname','parkings',{}),
 addUnit:()=>{const n=$('nname').value.trim(),parking=$('npark').value;U.npark=parking;
  return addRow('u','nname','units',{},null,parking?'':'Select a parking.','npark',()=>dbAddUnit(n,parking))},
 addGate:()=>{const unit=$('gunit').value;U.gunit=unit;return addRow('g','gname','gates',{unit_id:unit},null,unit?'':'Select a unit.','gunit')},
 addProduct:()=>{const gate=$('pgate').value,dir=$('pdir').value;U.pgate=gate;U.pdir=dir;return addRow('d','pname','products',{gate_id:gate,direction:dir},n=>D.products.some(p=>same(p.name,n)&&p.gateId==gate&&p.dir==dir))},
 addCustomer:()=>addRow('c','cname','customers',{}),
 addRule:()=>{const c=$('rcust').value,p=$('rprod').value,v=+$('rprio').value,m=!c?['Select a customer.','rcust']:!p?['Select a product.','rprod']:null;
  Object.assign(U,{rcust:c,rprod:p,rprio:v,err:'',focus:m?m[1]:'rprod'});if(m){U.err='r';U.msg=m[0];return}
  return dbDo(async()=>{await dbPrioRule(c,p,v);U.rprod=''},`Rule saved. Priority is ${PRIO[v]}.`,'r')},
 del:(id,k)=>{if(U.sure!=k+id){U.sure=k+id;return}U.sure='';
  if(k=='rule')return dbDo(()=>dbDeletePrioRule(...id.split('|')),'Deleted.');
  const [table,used]={parking:['parkings','Cannot delete. Users or trucks use this parking.'],unit:['units','Cannot delete. Remove its gates first. Trucks may also use this unit.'],gate:['gates','Cannot delete. Remove its products and users first. Trucks may also use this gate.'],product:['products',''],customer:['customers','']}[k];
  return dbDo(()=>dbDelete(table,id,used),'Deleted.')},
 resetpw:id=>{const u=D.users.find(x=>x.id==id);if(!u||u.id==ME.id)return;
  $('dbody').innerHTML=`<form id="resetForm" class="pwform" data-id="${E(id)}" novalidate><div><h2 style="font-size:20px;font-weight:600">Reset password</h2><p style="color:var(--mute)">${E(u.name)} (${E(u.user_id)}) is signed out on every device and must change this password at the next sign-in.</p></div>${pwField('rpw','New temporary password','new-password')}${showBtn}<p class="err" role="alert"></p><div class="acts"><button class="btn" type="button" data-a="shut">Cancel</button><button class="btn pri" type="submit">Reset password</button></div></form>`;
  $('dlg').dataset.k='reset';$('dlg').setAttribute('aria-label','Reset password');$('dlg').showModal();$('rpw').focus()},
 active:(id,v)=>{if(v=='off'&&U.sure!='off'+id){U.sure='off'+id;return}U.sure='';const u=D.users.find(x=>x.id==id);
  return dbDo(()=>adminUsers('set_active',{id,active:v=='on'}),`${u?.name||'The user'} is ${v=='on'?'enabled':'disabled'}.`)}
};
/* database actions of the admin: one at a time, then load the data again */
async function dbDo(work,ok,errKey){if(BUSY)return;BUSY=true;markBusy();const f=U.focus;let msg='';
 try{const r=await work();U.keep={};msg=typeof ok=='function'?ok(r):ok}catch(x){if(x.saved)U.keep={};if(errKey){U.err=errKey;U.msg=x.message}else msg=x.message}
 await syncSetup();BUSY=false;draw(1);if(msg)toast(msg);if(f)$(f)?.focus({preventScroll:true})}
/* need: message when the dropdown (id needId) is empty; save: own save function */
function addRow(k,field,table,row,exists,need,needId,save){const n=$(field).value.trim();U.err='';U.focus=field;U.keep={[field]:n};
 if(!n){U.err=k;U.msg='Enter a name.';return}
 if(exists?exists(n):D[table].some(x=>same(x.name,n))){U.err=k;U.msg='This name already exists.';return}
 if(need){U.err=k;U.msg=need;U.focus=needId;return}
 return dbDo(save||(()=>dbAdd(table,{...row,name:n})),n+' added.',k)}

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||b.disabled){if(e.target==$('dlg')&&!['pop','reset'].includes($('dlg').dataset.k))$('dlg').close();return}
 const {a,id,v}=b.dataset;
 if(a=='showpw'){const on=b.getAttribute('aria-pressed')!='true';b.closest('form').querySelectorAll('input[autocomplete$="password"]').forEach(i=>i.type=on?'text':'password');b.setAttribute('aria-pressed',on);const l=on?'Hide password':'Show password';b.textContent=b.dataset.short?l.split(' ')[0]:l;if(b.dataset.short)b.setAttribute('aria-label',l);return}
 wake();if(BUSY&&DBA.has(a))return;
 if(!['del','active'].includes(a))U.sure='';U.focus='';
 const r=A[a]?.(id,v,b);if(['open','shut','resetpw','hide'].includes(a))return;
 if(r?.then&&!['del','active','addParking','addUnit','addGate','addProduct','addCustomer','addRule','logout','retry'].includes(a))return;   /* act() draws when it is done */
 draw(!['tab','logout','dir','unit','step','next','saveEntry'].includes(a));
 const f=[...document.querySelectorAll(`[data-a="${a}"]`)].find(x=>x.dataset.id==id&&x.dataset.v==v);if(['dir','unit','step','next','saveEntry'].includes(a)&&!U.draft.err)$('sh')?.focus({preventScroll:true});else(U.focus&&$(U.focus)||f)?.focus({preventScroll:true})});
document.addEventListener('keydown',e=>{if(e.key=='Enter'&&$('next')&&e.target.dataset.d)$('next').click()});
let findT=0;
document.addEventListener('input',e=>{const t=e.target;
 if(t.dataset.d){U.draft[t.dataset.d]=t.value;saveSession()}
 else if(t.id=='pq'){U.pq=t.value;$('plist').innerHTML=plist();saveSession()}
 else if(t.id=='cq'){U.cq=t.value;$('clist').innerHTML=clist();saveSession()}
 else if(t.id=='uid'&&/[A-Z]/.test(t.value)){const p=t.selectionStart;t.value=t.value.toLowerCase();t.setSelectionRange(p,p)}
 else if(t.id=='q'){U.q=t.value;$('list').innerHTML=FIND[U.tab]?FIND[U.tab]():listOf();saveSession();
  /* older completed trucks are searched in the database */
  if(!FIND[U.tab]){clearTimeout(findT);const q=U.q.trim();if(q.length>=3)findT=setTimeout(()=>searchOld(q).then(n=>{if(n&&U.q.trim()==q&&$('list'))$('list').innerHTML=listOf()}).catch(()=>{}),500)}}});
document.addEventListener('change',e=>{const t=e.target;
 if(t.dataset.up){const w=t.dataset.up,files=[...t.files];t.value='';if(!files.length)return;
  (async()=>{for(const f of files){if((PICS[w]||[]).length>=10){toast('10 photos or files at most.');break}
   try{const p=await shrink(f);(PICS[w]=PICS[w]||[]).push(p);if(w=='draft')U.draft.err=''}catch(x){toast(x.message)}}redraw()})()}
 else if(t.dataset.need){U.focus=t.id;dbDo(()=>dbSetting(t.dataset.need,t.checked),'Rule saved.')}
 else if(t.dataset.pu){if(BUSY){t.value=parkingOf(t.dataset.pu)?.id||'';return}const u=D.units.find(x=>x.id==t.dataset.pu),p=D.parkings.find(x=>x.id==t.value);if(!u||!p)return;U.err='';U.sure='';U.focus=t.id;
  dbDo(()=>dbUnitParking(u.id,p.id),`${u.name} is now in ${parkName(p.name)}.`)}
 else if(t.dataset.rp){const [c,p]=t.dataset.rp.split('|'),v=+t.value;if(BUSY){t.value=D.prioRules.find(r=>r.customer==c&&r.product==p)?.prio;return}U.err='';U.sure='';U.focus=t.id;
  dbDo(()=>dbPrioRule(c,p,v),`Rule saved. Priority is ${PRIO[v]}.`)}
 else if(t.dataset.c=='cust'){const d=U.draft;d.customer=t.value;d.err='';const y=t.id;$('clist').innerHTML=clist();$('next').disabled=!!problem(d.step);saveSession();$(y)?.focus({preventScroll:true})}
 else if(t.id=='urole'){$('wpark').hidden=!ATPARK.includes(t.value);$('wgate').hidden=t.value!='gate'}
 else if(t.dataset.c){const d=U.draft;d.items=t.checked?[...d.items,t.value]:d.items.filter(x=>x!=t.value);d.err='';const v=t.value;$('plist').innerHTML=plist();$('next').disabled=!d.items.length;saveSession();[...$('plist').querySelectorAll('input')].find(x=>x.value==v)?.focus({preventScroll:true})}});
/* tone: one short sound for new work, repeated while a priority popup is open */
let audio,ringer;
function wake(){try{audio=audio||new AudioContext();audio.resume()}catch(e){}}
function beep(){if(!D.need.tone||audio?.state!='running')return;[0,.22].forEach((d,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+d;o.frequency.value=i?1175:880;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.35,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.2);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.22)})}
function ring(){if(ringer)return;beep();ringer=setInterval(()=>{if($('dlg').open&&$('dlg').dataset.k=='pop')beep();else{clearInterval(ringer);ringer=0}},4000)}

/* another user changed the data: tell this user about new work */
const work=()=>{const u=me();return u&&S.ready?NAV[u.role].filter(n=>BADGE.includes(n[0])||n[0]=='prio').flatMap(n=>queue(u.role,n[0]).map(t=>n[0]+':'+t.id)):[]};
function tellNew(before){
 const add=work().filter(x=>!before.includes(x)&&!(Date.now()-(ACTED[x.split(':')[1]]||0)<30000));if(!add.length)return;
 const [k,id]=add[0].split(':'),t=truck(id);beep();
 toast(add.length>1?add.length+' new trucks for you.':k=='calls'||k=='called'?`${t.no} is called to ${t.gate}, ${t.unitName}.`:k=='ready'?`${t.no} is ready for your gate.`:`${t.no} is waiting for you.`)}

/* forms: sign in and password change. Errors show in the form, so typed values stay. */
const reset=()=>{stopLive();STARTED=false;LIVE_DOWN=false;clearSetup();clearTrucks();Object.keys(PICS).forEach(dropPics);U.keep={};U.err='';U.tab='home';U.draft=blankDraft();U.busy='';start();$('toast').hidden=true;shut()};
document.addEventListener('submit',async e=>{const f=e.target;e.preventDefault();
 const b=f.querySelector('[type=submit]'),err=f.querySelector('.err'),label=b.textContent;
 if(b.disabled)return;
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
  pw.value='';await syncSetup();draw(1);toast(`${name} added. User ID: ${uid}. The user must change the password at the first sign-in.`);return}
 if(f.id=='resetForm'){
  const pw=$('rpw');if(pw.value.length<8)return say('The temporary password must have at least 8 characters.',pw);
  b.disabled=true;b.textContent='Saving...';
  try{await adminUsers('reset',{id:f.dataset.id,password:pw.value})}catch(x){pw.value='';return say(x.message,pw)}
  pw.value='';$('dlg').close();await syncSetup();draw(1);toast('Password reset. The user must change it at the next sign-in.');return}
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
  reset();draw();if(ME)toast('Password changed. Your other devices are signed out.')}});
async function boot(){
 try{await loadMe();AUTH.ready=true}catch(e){AUTH.down=true}
 draw()}
onSignedOut(()=>{reset();draw()});
draw();boot();
