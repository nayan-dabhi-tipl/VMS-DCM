/* All reading and writing of data is here. Everything comes from Supabase; nothing about trucks is kept in the browser.
   Only this tab's screen state (open tab, search, the half-filled entry form) stays in sessionStorage. */
const SESSION_KEY='vms-session-v1';
try{localStorage.removeItem('vms-data-v1')}catch(e){}   /* trucks of the old test version, no longer used */

const blankDraft=()=>({dir:'',unit:'',items:[],customer:'',no:'',driver:'',phone:'',err:''});
let U={tab:'home',q:'',f:'all',draft:blankDraft()};   /* this tab only */
function saveSession(){try{sessionStorage.setItem(SESSION_KEY,JSON.stringify({...U,busy:undefined}))}catch(e){}}
try{U=Object.assign(U,JSON.parse(sessionStorage.getItem(SESSION_KEY)))}catch(e){}
{const uuid=/^[0-9a-f-]{36}$/i;U.draft=Object.assign(blankDraft(),U.draft);U.draft.items=(U.draft.items||[]).filter(x=>uuid.test(x));delete U.draft.docs;delete U.pics}

/* ---------- Sign in with Supabase Auth ---------- */
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
let ME=null;   /* profile of the signed-in user */
const WRONG='User ID or password is wrong.',OFFLINE='Cannot connect. Check the internet and try again.';
/* A User ID becomes the internal email; an email stays as it is. */
const toEmail=s=>{s=s.trim().toLowerCase();return s.includes('@')?s:s+'@'+ID_DOMAIN};
const authMsg=e=>e?.status==429?'Too many tries. Wait a few minutes and try again.':e?.status==400||e?.code=='invalid_credentials'?WRONG:OFFLINE;

/* Reads the own profile. A missing or disabled profile signs out. */
async function loadMe(){
 const {data:{session}}=await sb.auth.getSession();
 if(!session){ME=null;return null}
 const {data,error}=await sb.from('profiles').select('id,user_id,name,role,parking_id,gate_id,active,must_change_password').eq('id',session.user.id).maybeSingle();
 if(error)throw error;
 if(!data?.active){await sb.auth.signOut({scope:'local'});ME=null;return null}
 return ME=data}
async function signIn(id,password){
 const {error}=await sb.auth.signInWithPassword({email:toEmail(id),password});
 if(error)throw Error(authMsg(error));
 let p;try{p=await loadMe()}catch(e){await sb.auth.signOut({scope:'local'});ME=null;throw Error(OFFLINE)}
 if(!p)throw Error(WRONG)}
/* Signs out on this device only. */
async function signOut(){
 const {error}=await sb.auth.signOut({scope:'local'});
 if(error)throw Error('Cannot sign out without internet. Try again.');
 ME=null}
/* The server function checks the passwords, sets the new one, clears the flag and signs out other devices.
   Setting the password removes every session, this device too, so sign in again with the new password.
   If that fails, this device is signed out and Error.relogin is true. */
const RELOGIN='Password changed. Please sign in again.';
async function changePassword(current,password){
 const {data:{session}}=await sb.auth.getSession(),email=session?.user?.email;
 const {error}=await sb.functions.invoke('change-password',{body:{current,password}});
 if(error){let m='';try{m=(await error.context.json()).error}catch(e){}throw Error(m||OFFLINE)}
 let ok=false;
 if(email)try{ok=!(await sb.auth.signInWithPassword({email,password})).error&&!!await loadMe()}catch(e){}
 if(!ok){ME=null;await sb.auth.signOut({scope:'local'}).catch(()=>{});ME=null;throw Object.assign(Error(RELOGIN),{relogin:true})}}
/* The session ended (signed out in another tab, or removed by a password change on another device). */
function onSignedOut(fn){sb.auth.onAuthStateChange(ev=>{if(ev=='SIGNED_OUT'&&ME){ME=null;setTimeout(fn)}})}

/* ---------- Errors ---------- */
const offline=e=>!e?.code&&/fetch|network|load failed|timed? ?out/i.test(e?.message||'');
/* Database error to a short message. used: message for a row that is still in use. */
function dbError(e,used){const c=e?.code||'';
 return Error(c=='P0001'?e.message:c=='23505'?'This name already exists.':c=='23503'?(used||'Cannot delete. It is still in use.'):c=='23514'?'Enter a valid name.'
  :c=='PGRST301'||c=='PGRST303'?'Please sign in again.':c=='42501'||c.startsWith('PGRST3')?'You are not allowed to do this.':offline(e)?OFFLINE:'Something went wrong. Try again.')}
const must=r=>{if(r.error)throw dbError(r.error);return r.data};
/* Truck actions: the message of the database function (code P0001) is shown as it is. */
async function rpc(fn,args){const {data,error}=await sb.rpc(fn,args);
 if(error)throw Error(error.code=='P0001'?error.message:error.code=='PGRST301'||error.code=='PGRST303'?'Please sign in again.':offline(error)?OFFLINE:'Something went wrong. Try again.');
 return data}

/* ---------- Setup data: parking and its units, units, gates, products, customers, priority rules, rules, users ----------
   If any of it cannot load (the units of a parking too), nothing is shown and the screen says so. */
const NEED_COL={guard:'need_guard_photo',gps:'need_gps_photo',safety:'need_safety_photo',customer:'need_customer',tone:'tone'};
const blankSetup=()=>({ready:false,loading:false,failed:false,parkings:[],parkingUnits:[],units:[],gates:[],products:[],customers:[],prioRules:[],users:[],need:{guard:true,gps:false,safety:false,customer:false,tone:true}});
let D=blankSetup();
const clearSetup=()=>{D=blankSetup()};
/* Supabase returns at most 1000 rows at a time, so a long list is read page by page. order: columns that are unique together. */
async function allRows(table,cols,order){
 const rows=[];
 for(;;){let q=sb.from(table).select(cols,{count:'exact'});for(const c of order)q=q.order(c);
  const r=await q.range(rows.length,rows.length+999);if(r.error)return r;
  rows.push(...r.data);if(!r.data.length||rows.length>=(r.count||0))return{data:rows,error:null}}}
async function loadSetup(){
 const q=(t,c)=>sb.from(t).select(c),admin=ME?.role=='admin',who=ME,no=Promise.resolve({data:[]});
 const rules=['guard','marketing'].includes(ME?.role);   /* only these screens need the priority rules; the admin needs the customers too */
 const r=await Promise.all([q('parkings','id,name'),q('units','id,name'),q('gates','id,unit_id,name'),q('products','id,gate_id,direction,name'),
  q('parking_units','parking_id,unit_id'),q('settings','need_guard_photo,need_gps_photo,need_safety_photo,need_customer,tone').maybeSingle(),
  admin?q('profiles','id,user_id,name,role,parking_id,gate_id,active,must_change_password'):no,
  rules||admin?allRows('customers','id,name,added_by',['id']):no,rules?allRows('customer_priorities','customer_id,product_id,priority',['customer_id','product_id']):no]);
 if(ME!==who)return;   /* signed out or another user meanwhile */
 const [p,u,g,pr,pu,s,us,cu,cp]=r.map(must),by=(a,b)=>a.name.localeCompare(b.name,'en',{numeric:true,sensitivity:'base'});
 const gates=g.map(x=>({id:x.id,unit:x.unit_id,name:x.name})).sort(by),gate=id=>gates.find(x=>x.id==id);
 Object.assign(D,{ready:true,failed:false,parkings:p.sort(by),parkingUnits:pu.map(x=>({parking:x.parking_id,unit:x.unit_id})),units:u.sort(by),gates,
  products:pr.map(x=>({id:x.id,name:x.name,dir:x.direction,gateId:x.gate_id,gate:gate(x.gate_id)?.name||'',unit:gate(x.gate_id)?.unit||''})).sort(by),
  customers:cu.sort(by).map(x=>({id:x.id,name:x.name,by:x.added_by||''})),prioRules:cp.map(x=>({customer:x.customer_id,product:x.product_id,prio:x.priority})),
  users:us.sort(by),need:s?{guard:s.need_guard_photo,gps:s.need_gps_photo,safety:s.need_safety_photo,customer:s.need_customer,tone:s.tone}:D.need})}
async function dbAdd(table,row){must(await sb.from(table).insert(row))}
async function dbDelete(table,id,used){const r=await sb.from(table).delete().eq('id',id);if(r.error)throw dbError(r.error,used)}
/* The parking of a unit. One unit has one parking (unique unit_id), so this adds it or moves it. */
async function dbUnitParking(unit_id,parking_id){must(await sb.from('parking_units').upsert({parking_id,unit_id},{onConflict:'unit_id'}))}
/* A new unit with its parking. The unit is saved first, then its parking.
   Error.saved is true when the unit is there but its parking is not. */
async function dbAddUnit(name,parking_id){
 const u=must(await sb.from('units').insert({name}).select('id').single());
 try{await dbUnitParking(u.id,parking_id)}catch(e){throw Object.assign(Error(`${name} is added, but its parking was not saved (${e.message}) Select the parking in the table below.`),{saved:true})}}
/* Priority of a customer and product together: 1 High, 2 Urgent. No row means Normal. */
async function dbPrioRule(customer_id,product_id,priority){const r=await sb.from('customer_priorities').upsert({customer_id,product_id,priority},{onConflict:'customer_id,product_id'});
 if(r.error)throw dbError(r.error,'This customer or product was deleted. Select again.')}
async function dbDeletePrioRule(customer_id,product_id){must(await sb.from('customer_priorities').delete().eq('customer_id',customer_id).eq('product_id',product_id))}
async function dbSetting(k,v){must(await sb.from('settings').update({[NEED_COL[k]]:v}).eq('id',1))}
/* Server function for users: create, reset, set_active. The password goes only in this request. */
async function adminUsers(action,body){
 const {error}=await sb.functions.invoke('admin-users',{body:{action,...body}});
 if(error){let m='';try{m=(await error.context.json()).error}catch(e){}throw Error(m||OFFLINE)}}

/* ---------- Trucks ----------
   Loaded: every open truck and every truck closed today. Older closed trucks come only with "Load more" or a search.
   The database decides which trucks this user may see. */
const TRUCK_COLS='id,truck_no,direction,unit_id,gate_id,parking_id,unit_name,gate_name,parking_name,customer_name,driver_name,driver_mobile,gps,safety,sales,qad,priority,priority_by,entered_at,called_at,closed_at,truck_products(product_id,product_name)';
const blankTrucks=()=>({ready:false,failed:false,trucks:[],old:new Map(),seen:{},more:true,moreN:0,oldDone:0,at:0});
let S=blankTrucks();
const clearTrucks=()=>{S=blankTrucks()};
const ms=s=>s?Date.parse(s):0;
const dayStart=()=>{const d=new Date();d.setHours(0,0,0,0);return d.toISOString()};
const toTruck=r=>{const m=r.driver_mobile||'',pr=(r.truck_products||[]).slice().sort((a,b)=>a.product_name.localeCompare(b.product_name));
 return{id:r.id,no:r.truck_no,dir:r.direction,unit:r.unit_id,unitName:r.unit_name,gateId:r.gate_id,gate:r.gate_name,parkingId:r.parking_id,parking:r.parking_name,
  items:pr.map(p=>p.product_name),itemIds:pr.map(p=>p.product_id),customer:r.customer_name||'',driver:r.driver_name,phone:m.slice(0,5)+' '+m.slice(5),t:ms(r.entered_at),
  gps:r.gps,safety:r.safety,sales:r.sales,qad:r.qad,prio:r.priority,prioBy:r.priority_by||'',called:ms(r.called_at),closed:ms(r.closed_at)}};
const mergeTrucks=fresh=>{const ids=new Set(fresh.map(t=>t.id));S.trucks=fresh.concat([...S.old.values()].filter(t=>!ids.has(t.id)))};
async function loadTrucks(){
 const day=dayStart(),gate=ME?.role=='gate',who=ME,st=S;
 const [r,s,c]=await Promise.all([sb.from('trucks').select(TRUCK_COLS).or(`closed_at.is.null,closed_at.gte."${day}"`).order('entered_at').limit(1000),
  gate?sb.from('popup_seen').select('truck_id,priority'):Promise.resolve({data:[]}),
  sb.from('trucks').select('id',{count:'exact',head:true}).not('closed_at','is',null).lt('closed_at',day)]);
 if(ME!==who||S!==st)return;
 const rows=must(r).map(toTruck),seen={};must(s).forEach(x=>seen[x.truck_id]=x.priority);
 if(c.error)throw Error(OFFLINE);S.oldDone=c.count||0;   /* completed before today, counted by the database */
 /* a truck closed before today that was loaded today stays in the "old" list */
 rows.filter(t=>t.closed&&t.closed<Date.parse(day)).forEach(t=>S.old.set(t.id,t));
 S.seen=seen;S.ready=true;S.failed=false;S.at=Date.now();mergeTrucks(rows.filter(t=>!t.closed||t.closed>=Date.parse(day)))}
/* Next 50 trucks closed before today, newest first. */
async function loadMore(){
 const st=S,r=must(await sb.from('trucks').select(TRUCK_COLS).not('closed_at','is',null).lt('closed_at',dayStart()).order('closed_at',{ascending:false}).range(S.moreN,S.moreN+49));
 if(S!==st)return 0;
 r.map(toTruck).forEach(t=>S.old.set(t.id,t));S.moreN+=r.length;if(r.length<50)S.more=false;mergeTrucks(S.trucks.filter(t=>!S.old.has(t.id)));return r.length}
/* Search older closed trucks by truck number, customer, driver, gate or unit. */
async function searchOld(q){
 const name=q.trim().replace(/[^\p{L}\p{N} .-]/gu,'_');   /* in a customer name a sign like & matches any one character */
 q=q.replace(/[^A-Za-z0-9 .-]/g,' ').replace(/\s+/g,' ').trim();const k=q.toUpperCase().replace(/[^A-Z0-9]/g,'');
 const f=[];if(name.length>=3&&/[\p{L}\p{N}]/u.test(name))f.push(`customer_name.ilike."*${name}*"`);
 if(q.length>=3)f.push(`driver_name.ilike."*${q}*"`,`gate_name.ilike."*${q}*"`,`unit_name.ilike."*${q}*"`);if(!f.length)return 0;
 if(k.length>=3)f.unshift(`truck_key.ilike."*${k}*"`);
 const st=S,r=must(await sb.from('trucks').select(TRUCK_COLS).not('closed_at','is',null).lt('closed_at',dayStart()).or(f.join(',')).order('closed_at',{ascending:false}).limit(50));
 if(S!==st)return 0;
 r.map(toTruck).forEach(t=>S.old.set(t.id,t));mergeTrucks(S.trucks.filter(t=>!S.old.has(t.id)));return r.length}
/* Log and photos of one truck, with short-lived links to the photos (5 minutes). */
async function truckDetails(id){
 const [l,p]=await Promise.all([sb.from('truck_log').select('user_name,action,at').eq('truck_id',id).order('at'),sb.from('truck_photos').select('path,name,stage,added_by,added_at').eq('truck_id',id).order('added_at')]);
 const log=must(l),photos=must(p);
 if(photos.length){const {data,error}=await sb.storage.from('truck-photos').createSignedUrls(photos.map(x=>x.path),300);
  if(error)throw Error(offline(error)?OFFLINE:'Cannot open the photos. Try again.');
  photos.forEach(x=>x.url=data.find(d=>d.path==x.path&&!d.error)?.signedUrl||'')}
 return{log,photos}}

/* ---------- Photos ----------
   A photo is made smaller first, then uploaded to the private bucket at <user id>/<random>.jpg.
   After the upload the path is kept on the photo, so a second Save does not upload it again. */
const MAX_PDF=5*1024*1024;
/* crypto.randomUUID works only on https or localhost; on http://192.168.x.x use getRandomValues (works everywhere) */
const randomName=()=>crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
async function uploadPic(p){
 if(p.path)return;
 const path=`${ME.id}/${randomName()}.${p.type=='application/pdf'?'pdf':'jpg'}`;
 const {error}=await sb.storage.from('truck-photos').upload(path,p.blob,{contentType:p.type,upsert:false,cacheControl:'3600'});
 if(error)throw Error(/too large|exceed|413/i.test(error.message+(error.statusCode||''))?'The file is too large. The maximum is 5 MB.':offline(error)?OFFLINE:'Photo upload failed. Try again.');
 p.path=path}
async function uploadAll(list){for(const p of list)await uploadPic(p);return list.map(p=>({path:p.path,name:p.name}))}

/* ---------- Live updates ---------- */
let LIVE=null;
async function startLive(onChange,onStatus){
 stopLive();
 const {data:{session}}=await sb.auth.getSession();if(!session)return;
 try{await sb.realtime.setAuth(session.access_token)}catch(e){}
 if(LIVE||!ME)return;   /* started twice, or signed out meanwhile */
 const ch=LIVE=sb.channel('vms-live');
 for(const table of ['trucks','popup_seen','settings','parkings','parking_units','units','gates','products','customers','customer_priorities'])ch.on('postgres_changes',{event:'*',schema:'public',table},()=>{if(ch===LIVE)onChange(table)});
 ch.subscribe(s=>onStatus(s,ch))}
function stopLive(){if(LIVE){sb.removeChannel(LIVE).catch(()=>{});LIVE=null}}
