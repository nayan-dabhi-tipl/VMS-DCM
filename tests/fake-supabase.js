/* Fake Supabase for local tests only. Never loaded by the real app (index.html).
   The data lives in localStorage key "fakedb" so several tabs (one user each) share it,
   and a change in one tab reaches the others like Supabase Realtime.
   The truck functions copy the rules of supabase/migrations/. */
(()=>{
const KEY='fakedb';
const load=()=>JSON.parse(localStorage.getItem(KEY));
const save=(db,tables)=>{db.rev=(db.rev||0)+1;db.changed=tables;localStorage.setItem(KEY,JSON.stringify(db));emitLocal(tables)};
const stats=window.__fake={rpc:[],uploads:0,fail:null,failCode:'P0001',failWrite:null,failTable:sessionStorage.getItem('fakeFailTable')};
const err=(message,code='P0001')=>({message,code,details:null,hint:null});
const now=()=>new Date().toISOString();
const uid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));

/* ---------- auth ---------- */
const sessionUser=()=>sessionStorage.getItem('fakesession');
const authListeners=[];
const auth={
 async getSession(){const id=sessionUser();return{data:{session:id?{access_token:'fake-'+id,user:{id,email:load().users.find(u=>u.id==id)?.email}}:null},error:null}},
 async signInWithPassword({email,password}){const u=load().users.find(x=>x.email==email&&x.password==password);
  if(!u)return{data:null,error:{status:400,code:'invalid_credentials',message:'Invalid login credentials'}};
  sessionStorage.setItem('fakesession',u.id);authListeners.forEach(f=>f('SIGNED_IN',{}));return{data:{},error:null}},
 async signOut(){sessionStorage.removeItem('fakesession');authListeners.forEach(f=>f('SIGNED_OUT',null));return{error:null}},
 onAuthStateChange(f){authListeners.push(f);return{data:{subscription:{unsubscribe(){}}}}}};

/* ---------- who is signed in (private.my_role, can_see) ---------- */
const prof=db=>db.profiles.find(p=>p.id==sessionUser()&&p.active&&!p.must_change_password);
const isReady=t=>t.safety=='ok'&&(t.direction=='in'||(t.gps=='yes'&&t.sales=='ok'));
function canSee(db,t){const p=prof(db);if(!p)return false;
 switch(p.role){case 'admin':case 'sales':case 'marketing':return true;
  case 'guard':case 'safety':return t.parking_id==p.parking_id;
  case 'gps':return t.parking_id==p.parking_id&&t.direction=='out';
  case 'qad':return t.qad!=null;
  case 'gate':return t.gate_id==p.gate_id&&(t.called_at!=null||isReady(t));}return false}
function visible(db,table){
 const me=db.profiles.find(p=>p.id==sessionUser());
 if(table=='profiles')return db.profiles.filter(p=>p.id==sessionUser()||prof(db)?.role=='admin');
 if(!prof(db))return [];
 if(table=='settings')return [db.settings];
 if(table=='trucks')return db.trucks.filter(t=>canSee(db,t));
 if(['truck_products','truck_photos','truck_log','popup_seen'].includes(table))return db[table].filter(x=>{const t=db.trucks.find(t=>t.id==x.truck_id);return t&&canSee(db,t)});
 return db[table]}

/* ---------- query builder (only what the app uses) ---------- */
const splitTop=s=>{const out=[];let cur='',q=false,d=0;for(const c of s){if(c=='"')q=!q;if(!q&&c=='(')d++;if(!q&&c==')')d--;if(c==','&&!q&&!d){out.push(cur);cur=''}else cur+=c}if(cur)out.push(cur);return out};
const like=(v,pat)=>new RegExp('^'+pat.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/%/g,'.*').replace(/_/g,'.')+'$','i').test(v??'');
function cond(expr){const i=expr.indexOf('.'),j=expr.indexOf('.',i+1);const col=expr.slice(0,i),op=expr.slice(i+1,j);let val=expr.slice(j+1);if(val.startsWith('"'))val=val.slice(1,-1);
 return r=>op=='is'?(val=='null'?r[col]==null:r[col]==val):op=='gte'?r[col]>=val:op=='lt'?r[col]<val:op=='eq'?String(r[col])==val:op=='ilike'?like(r[col],val):false}
class Q{
 constructor(table){this.table=table;this.f=[];this.op='select';this.cols='*'}
 select(c,o={}){if(this.op=='select'){this.cols=c||'*';this.head=o.head;this.count=o.count}else this.ret=c;return this}
 eq(c,v){this.f.push(r=>String(r[c])==String(v));return this}
 lt(c,v){this.f.push(r=>r[c]!=null&&r[c]<v);return this}
 gte(c,v){this.f.push(r=>r[c]!=null&&r[c]>=v);return this}
 not(c,op,v){this.f.push(r=>!(op=='is'&&v===null?r[c]==null:false));return this}
 or(s){const cs=splitTop(s).map(cond);this.f.push(r=>cs.some(c=>c(r)));return this}
 order(c,o={}){(this.ord=this.ord||[]).push([c,o.ascending!==false]);return this}
 limit(n){this.lim=n;return this}
 range(a,b){this.rng=[a,b];return this}
 maybeSingle(){this.one=true;return this}
 single(){this.one=true;return this}
 insert(rows){this.op='insert';this.rows=Array.isArray(rows)?rows:[rows];return this}
 update(v){this.op='update';this.vals=v;return this}
 upsert(rows,o={}){this.op='upsert';this.rows=Array.isArray(rows)?rows:[rows];this.conflict=o.onConflict;return this}
 delete(){this.op='delete';return this}
 then(ok,no){return this.run().then(ok,no)}
 async run(){await new Promise(r=>setTimeout(r,15));const db=load(),T=this.table;
  if(stats.offline)return{data:null,error:{message:'TypeError: Failed to fetch'}};
  if(stats.failTable==T)return{data:null,error:err('permission denied for table '+T,'42501')};
  if(this.op!='select'){
   const p=prof(db);
   if(T=='settings'){if(p?.role!='admin')return{data:null,error:err('permission denied','42501')};Object.assign(db.settings,this.vals);save(db,[T]);return{data:null,error:null}}
   /* RLS: a delete by a role without the right gives no error, it deletes nothing */
   if(this.op=='delete'&&p?.role!=(T=='customer_priorities'?'marketing':'admin'))return{data:null,error:null};
   /* customers: only the admin writes to the table; the guard adds with add_customer. customer_priorities: only Marketing. */
   if(T=='customer_priorities'){if(p?.role!='marketing')return{data:null,error:err('new row violates row-level security policy','42501')};
    if(stats.failWrite==T)return{data:null,error:{message:'boom',code:'XX000'}};
    if(this.op=='delete')db[T]=db[T].filter(r=>!this.f.every(f=>f(r)));
    else if(this.op=='upsert'&&this.conflict=='customer_id,product_id')for(const r of this.rows){
     if(!db.customers.some(y=>y.id==r.customer_id)||!db.products.some(y=>y.id==r.product_id))return{data:null,error:err('foreign key','23503')};
     if(![1,2].includes(r.priority))return{data:null,error:err('check','23514')};
     const x=db[T].find(y=>y.customer_id==r.customer_id&&y.product_id==r.product_id);if(x)x.priority=r.priority;else db[T].push({...r})}
    else return{data:null,error:err('permission denied for table '+T,'42501')};
    save(db,[T]);return{data:null,error:null}}
   if(p?.role!='admin'||!['customers','parkings','units','gates','products','parking_units'].includes(T))return{data:null,error:err('new row violates row-level security policy','42501')};
   if(stats.failWrite==T)return{data:null,error:{message:'boom',code:'XX000'}};
   /* only parking_units may be updated: grant update (parking_id, unit_id) and policy admin_edit */
   if(this.op=='upsert'){if(T!='parking_units'||this.conflict!='unit_id')return{data:null,error:err('permission denied for table '+T,'42501')};
    for(const r of this.rows){if(!db.parkings.some(y=>y.id==r.parking_id)||!db.units.some(y=>y.id==r.unit_id))return{data:null,error:err('foreign key','23503')};
     const x=db[T].find(y=>y.unit_id==r.unit_id);if(x)x.parking_id=r.parking_id;else db[T].push({parking_id:r.parking_id,unit_id:r.unit_id})}
    save(db,[T]);return{data:null,error:null}}
   if(this.op=='insert'){const made=[];for(const r of this.rows){const x=T=='parking_units'?{...r}:{id:uid(),...r};
     if(T=='parking_units'&&(!db.parkings.some(y=>y.id==x.parking_id)||!db.units.some(y=>y.id==x.unit_id)))return{data:null,error:err('foreign key','23503')};
     const dup=T=='parking_units'?db.parking_units.some(y=>y.unit_id==x.unit_id)   /* parking_units_one_parking: unique (unit_id) */
     :T=='products'?db.products.some(y=>y.gate_id==x.gate_id&&y.direction==x.direction&&y.name.toLowerCase()==x.name.toLowerCase()):db[T].some(y=>y.name.toLowerCase()==x.name.toLowerCase());
     if(dup)return{data:null,error:err('duplicate key','23505')};made.push(x)}
    db[T].push(...made);save(db,[T]);return{data:this.ret?(this.one?made[0]:made):null,error:null}}
   if(this.op=='delete'){const keep=db[T].filter(r=>!this.f.every(f=>f(r)));const gone=db[T].filter(r=>this.f.every(f=>f(r)));
    const used=gone.some(g=>T=='parkings'?db.profiles.some(p=>p.parking_id==g.id)||db.trucks.some(t=>t.parking_id==g.id):T=='units'?db.gates.some(x=>x.unit_id==g.id):T=='gates'?db.products.some(x=>x.gate_id==g.id)||db.profiles.some(p=>p.gate_id==g.id)||db.trucks.some(t=>t.gate_id==g.id):false);
    if(used)return{data:null,error:err('foreign key','23503')};db[T]=keep;
    /* on delete cascade: the units of a deleted parking, the parkings of a deleted unit */
    const ids=gone.map(g=>g.id),col=T=='parkings'?'parking_id':T=='units'?'unit_id':null;
    if(col)db.parking_units=db.parking_units.filter(x=>!ids.includes(x[col]));
    /* the rules of a deleted customer or product go too; a truck keeps the customer name */
    const rc=T=='customers'?'customer_id':T=='products'?'product_id':null;if(rc)db.customer_priorities=db.customer_priorities.filter(x=>!ids.includes(x[rc]));
    if(T=='customers')db.trucks.forEach(t=>{if(ids.includes(t.customer_id))t.customer_id=null});
    save(db,[T,...(col?['parking_units']:[]),...(rc?['customer_priorities']:[])]);return{data:null,error:null}}}
  let rows=visible(db,T).filter(r=>this.f.every(f=>f(r)));
  const total=rows.length;
  if(this.ord)rows=rows.slice().sort((a,b)=>{for(const [c,asc] of this.ord){const n=(a[c]>b[c]?1:a[c]<b[c]?-1:0)*(asc?1:-1);if(n)return n}return 0});
  if(this.rng)rows=rows.slice(this.rng[0],this.rng[1]+1);if(this.lim)rows=rows.slice(0,this.lim);rows=rows.slice(0,1000);   /* Supabase: 1000 rows at most */
  const emb=/(\w+)\(([^)]*)\)/.exec(this.cols);
  rows=rows.map(r=>{const o={};const cols=this.cols.replace(/,?\w+\([^)]*\)/,'').split(',').map(s=>s.trim()).filter(Boolean);
   for(const c of cols)if(c=='*')Object.assign(o,r);else o[c]=r[c];
   if(emb)o[emb[1]]=db[emb[1]].filter(x=>x.truck_id==r.id).map(x=>Object.fromEntries(emb[2].split(',').map(k=>[k,x[k]])));return o});
  if(this.head)return{data:null,count:rows.length,error:null};
  if(this.one)return{data:rows[0]||null,error:null};
  return{data:rows,count:this.count?total:null,error:null}}}

/* ---------- truck functions, same rules as the SQL ---------- */
function needRole(db,...roles){const p=prof(db);if(!p)throw err('Please sign in again.');if(!roles.includes(p.role))throw err('Your role cannot do this.');return p}
function openTruck(db,id,p){const t=db.trucks.find(t=>t.id==id);
 if(!t||(p.parking_id&&t.parking_id!=p.parking_id)||(p.gate_id&&t.gate_id!=p.gate_id))throw err('Truck not found.');
 if(t.closed_at)throw err('This record is already closed.');return t}
const notCalled=t=>{if(t.called_at)throw err('This truck is already called.')};
const log=(db,id,p,a)=>db.truck_log.push({id:db.truck_log.length+1,truck_id:id,user_id:p.id,user_name:p.name,action:a,at:now()});
function addPhotos(db,id,p,photos){
 for(const f of photos||[]){if(f.path.split('/')[0]!=p.id||!db.objects.includes(f.path))throw err('Photo upload is not complete.');
  if(db.truck_photos.some(x=>x.path==f.path))throw err('duplicate key value violates unique constraint','23505');
  db.truck_photos.push({id:db.truck_photos.length+1,truck_id:id,path:f.path,name:(f.name||'photo').slice(0,200),stage:p.role,added_by:p.name,added_at:now()})}
 const need={guard:db.settings.need_guard_photo,gps:db.settings.need_gps_photo,safety:db.settings.need_safety_photo}[p.role];
 if(need&&!db.truck_photos.some(x=>x.truck_id==id&&x.stage==p.role))throw err('Add a photo or file first.')}
const F={
 add_customer(db,{p_name}){const p=needRole(db,'guard'),n=(p_name||'').replace(/\s+/g,' ').trim();if(n.length<2||n.length>120)throw err('Enter the full customer name.');
  let c=db.customers.find(x=>x.name.trim().toLowerCase()==n.toLowerCase());if(!c){c={id:uid(),name:n,added_by:p.name};db.customers.push(c)}return c.id},
 create_entry(db,{p_direction,p_products,p_truck_no,p_driver_name,p_driver_mobile,p_photos,p_customer}){const p=needRole(db,'guard');
  /* customer only for outward; the highest priority of the customer and its products */
  const out=p_direction=='out',cu=p_customer?db.customers.find(x=>x.id==p_customer):null;
  if(p_customer){if(!out)throw err('Customer is only for outward trucks.');if(!cu)throw err('Select the customer again.')}
  else if(out&&db.settings.need_customer)throw err('Select the customer.');
  const no=(p_truck_no||'').toUpperCase().replace(/\s+/g,' ').trim();
  if(no.replace(/[^A-Z0-9]/g,'').length<6)throw err('Enter the full truck number.');
  if(!(p_driver_name||'').trim())throw err('Enter the driver name.');
  if(!/^[0-9]{10}$/.test(p_driver_mobile||''))throw err('Enter a 10 digit mobile number.');
  const pr=db.products.filter(x=>p_products.includes(x.id)&&x.direction==p_direction);
  if(!pr.length||pr.length!=new Set(p_products).size)throw err('Select the products again.');
  if(new Set(pr.map(x=>x.gate_id)).size>1)throw err('Products of two gates cannot go in one entry.');
  const g=db.gates.find(x=>x.id==pr[0].gate_id),u=db.units.find(x=>x.id==g.unit_id),k=no.replace(/[^A-Z0-9]/g,'');
  /* trigger check_parking_unit (before insert on trucks) */
  if(!db.parking_units.some(x=>x.parking_id==p.parking_id&&x.unit_id==u.id))throw err('This unit is not assigned to your parking.');
  if(db.trucks.some(t=>!t.closed_at&&t.truck_key==k))throw err('This truck already has an open entry.');
  const prio=cu?Math.max(0,...db.customer_priorities.filter(r=>r.customer_id==cu.id&&p_products.includes(r.product_id)).map(r=>r.priority)):0;
  const id=++db.seq;
  db.trucks.push({id,truck_no:no,truck_key:k,direction:p_direction,unit_id:u.id,gate_id:g.id,parking_id:p.parking_id,unit_name:u.name,gate_name:g.name,parking_name:db.parkings.find(x=>x.id==p.parking_id).name,
   driver_name:p_driver_name.trim(),driver_mobile:p_driver_mobile,gps:out?'pending':null,safety:'pending',sales:out?'pending':null,qad:null,customer_id:cu?.id??null,customer_name:cu?.name??null,priority:prio,priority_by:prio?'customer and product rule':null,entered_at:now(),called_at:null,closed_at:null});
  pr.forEach(x=>db.truck_products.push({truck_id:id,product_id:x.id,product_name:x.name}));
  addPhotos(db,id,p,p_photos);log(db,id,p,'Entry saved');
  if(prio)log(db,id,p,`Priority: ${['','High','Urgent'][prio]} (customer and product rule)`);return id},
 set_gps(db,{p_truck,p_ok,p_photos}){const p=needRole(db,'gps'),t=openTruck(db,p_truck,p);notCalled(t);if(p_ok==null)throw err('Choose Yes or No.');
  if(t.direction!='out')throw err('GPS is only for outward trucks.');addPhotos(db,t.id,p,p_photos);t.gps=p_ok?'yes':'no';log(db,t.id,p,p_ok?'GPS: Yes':'GPS: No')},
 set_safety(db,{p_truck,p_ok,p_photos}){const p=needRole(db,'safety'),t=openTruck(db,p_truck,p);notCalled(t);if(p_ok==null)throw err('Choose OK or Reject.');
  if(p_ok&&t.qad=='sent')throw err('Wait for QAD.');addPhotos(db,t.id,p,p_photos);t.safety=p_ok?'ok':'no';log(db,t.id,p,p_ok?'Safety OK':'Safety rejected')},
 send_to_qad(db,{p_truck}){const p=needRole(db,'safety'),t=openTruck(db,p_truck,p);notCalled(t);if(t.safety!='pending'||t.qad!=null)throw err('This truck cannot be sent to QAD now.');t.qad='sent';log(db,t.id,p,'Sent to QAD')},
 qad_done(db,{p_truck}){const p=needRole(db,'qad'),t=openTruck(db,p_truck,p);if(t.qad!='sent')throw err('No QAD is pending for this truck.');t.qad='done';log(db,t.id,p,'QAD done')},
 set_sales(db,{p_truck,p_ok}){const p=needRole(db,'sales'),t=openTruck(db,p_truck,p);notCalled(t);if(p_ok==null)throw err('Choose OK or Reject.');if(t.direction!='out')throw err('Sales check is only for outward trucks.');t.sales=p_ok?'ok':'no';log(db,t.id,p,p_ok?'Sales OK':'Sales rejected')},
 set_priority(db,{p_truck,p_priority}){const p=needRole(db,'sales','marketing'),t=openTruck(db,p_truck,p);notCalled(t);if(!(p_priority>=0&&p_priority<=2))throw err('Choose a priority.');t.priority=p_priority;t.priority_by=p.name;log(db,t.id,p,'Priority: '+['Normal','High','Urgent'][p_priority])},
 call_to_gate(db,{p_truck}){const p=needRole(db,'gate'),t=openTruck(db,p_truck,p);notCalled(t);if(!isReady(t))throw err('This truck is not ready.');t.called_at=now();log(db,t.id,p,'Called to '+t.gate_name)},
 gate_entry(db,{p_truck}){const p=needRole(db,'gate'),t=openTruck(db,p_truck,p);if(!t.called_at)throw err('Call this truck first.');t.closed_at=now();log(db,t.id,p,'Gate entry done, record closed')},
 popup_later(db,{p_truck}){const p=needRole(db,'gate'),t=openTruck(db,p_truck,p);db.popup_seen=db.popup_seen.filter(x=>x.truck_id!=t.id);db.popup_seen.push({truck_id:t.id,priority:t.priority,seen_by:p.name,at:now()})}};
async function rpc(fn,args){await new Promise(r=>setTimeout(r,60));stats.rpc.push(fn);
 if(stats.offline)return{data:null,error:{message:'TypeError: Failed to fetch'}};
 if(stats.fail==fn){stats.fail=null;return{data:null,error:stats.failCode=='P0001'?err('Fake database message.'):{message:'boom',code:stats.failCode}}}
 const db=load();
 try{const data=F[fn](db,args||{});save(db,fn=='add_customer'?['customers']:['trucks','popup_seen']);return{data:data??null,error:null}}catch(e){return{data:null,error:e.code?e:err(String(e))}}}

/* ---------- storage ---------- */
const storage={from:b=>({
 async upload(path,blob,o){await new Promise(r=>setTimeout(r,40));stats.uploads++;const db=load(),p=prof(db);
  if(b!='truck-photos'||!p||!['guard','gps','safety'].includes(p.role)||path.split('/')[0]!=p.id)return{data:null,error:{message:'new row violates row-level security policy',statusCode:'403'}};
  if(blob.size>5242880)return{data:null,error:{message:'Payload too large',statusCode:'413'}};
  if(db.objects.includes(path))return{data:null,error:{message:'The resource already exists',statusCode:'409'}};
  db.objects.push(path);save(db,[]);return{data:{path},error:null}},
 async createSignedUrls(paths,exp){const db=load();
  return{data:paths.map(path=>db.truck_photos.some(x=>x.path==path)&&visible(db,'truck_photos').some(x=>x.path==path)?{path,signedUrl:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#1f4068"/></svg>')+'#exp='+exp,error:null}:{path,signedUrl:null,error:'not found'}),error:null}}})};

/* ---------- realtime ---------- */
const channels=[];
function emitLocal(tables){setTimeout(()=>channels.forEach(c=>c.fire(tables)),30)}
addEventListener('storage',e=>{if(e.key==KEY&&e.newValue){const t=JSON.parse(e.newValue).changed||[];emitLocal(t)}});
class Ch{constructor(n){this.n=n;this.l=[]}
 on(type,f,cb){this.l.push([f.table,cb]);return this}
 subscribe(cb){channels.push(this);this.cb=cb;setTimeout(()=>cb&&cb('SUBSCRIBED'),20);return this}
 fire(tables){if(stats.liveOff)return;this.l.forEach(([t,cb])=>{if(tables.includes(t))cb({table:t})})}
 async unsubscribe(){const i=channels.indexOf(this);if(i>=0)channels.splice(i,1);this.cb&&this.cb('CLOSED');return 'ok'}}

window.supabase={createClient:()=>({auth,from:t=>new Q(t),rpc,storage,channel:n=>new Ch(n),removeChannel:c=>c.unsubscribe(),
 realtime:{setAuth:async()=>{}},functions:{invoke:async()=>({error:{context:{json:async()=>({error:'Not in the fake.'})}}})}})};
})();
