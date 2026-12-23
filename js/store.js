/* All reading and writing of data is here.
   Trucks: still in this browser (localStorage) until Step 4.
   Parking, units, gates, products, rules and users: only from the database (see D below). */
const DATA_KEY='vms-data-v1',SESSION_KEY='vms-session-v1';

const blankData=()=>({trucks:[],ack:{}});

let S=blankData();   /* shared data, same for every user */
let U={tab:'home',q:'',f:'all',pics:{},draft:{dir:'',unit:'',items:[],no:'',driver:'',phone:'',docs:[],err:''}};   /* this tab only */
let undoData=null,lastSaved=null;

/* Only trucks are read from the browser; old lists saved here before Step 3 are ignored and dropped at the next save. */
function loadData(){try{const d=JSON.parse(localStorage.getItem(DATA_KEY));S={trucks:Array.isArray(d?.trucks)?d.trucks:[],ack:d?.ack||{}}}catch(e){S=blankData()}}
function saveData(before){
 const now=JSON.stringify(S);
 try{localStorage.setItem(DATA_KEY,now)}catch(e){S=JSON.parse(before);return false}
 undoData=before;lastSaved=now;return true}
function undoLast(){
 if(!undoData||localStorage.getItem(DATA_KEY)!==lastSaved)return false;
 localStorage.setItem(DATA_KEY,undoData);undoData=null;loadData();return true}
function onDataChange(fn){addEventListener('storage',e=>{if(e.key===DATA_KEY)fn()})}

function saveSession(){try{sessionStorage.setItem(SESSION_KEY,JSON.stringify(U))}catch(e){}}
try{U=Object.assign(U,JSON.parse(sessionStorage.getItem(SESSION_KEY)))}catch(e){}
loadData();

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

/* ---------- Setup data from the database: parking, units, gates, products, rules, users ---------- */
const NEED_COL={guard:'need_guard_photo',gps:'need_gps_photo',safety:'need_safety_photo',tone:'tone'};
const blankSetup=()=>({ready:false,loading:false,failed:false,parkings:[],units:[],gates:[],products:[],users:[],need:{guard:true,gps:false,safety:false,tone:true}});
let D=blankSetup();
const clearSetup=()=>{D=blankSetup()};
/* Database error to a short message. used: message for a row that is still in use. */
function dbError(e,used){const c=e?.code||'';
 return Error(c=='23505'?'This name already exists.':c=='23503'?(used||'Cannot delete. It is still in use.'):c=='23514'?'Enter a valid name.'
  :c=='42501'||c.startsWith('PGRST3')?'Only the admin can do this.':!c&&/fetch|network|load failed/i.test(e?.message||'')?OFFLINE:'Something went wrong. Try again.')}
const must=r=>{if(r.error)throw dbError(r.error);return r.data};
async function loadSetup(){
 const q=(t,c)=>sb.from(t).select(c),admin=ME?.role=='admin';
 const r=await Promise.all([q('parkings','id,name'),q('units','id,name'),q('gates','id,unit_id,name'),q('products','id,gate_id,direction,name'),
  q('settings','need_guard_photo,need_gps_photo,need_safety_photo,tone').maybeSingle(),
  admin?q('profiles','id,user_id,name,role,parking_id,gate_id,active,must_change_password'):Promise.resolve({data:[]})]);
 const [p,u,g,pr,s,us]=r.map(must),by=(a,b)=>a.name.localeCompare(b.name,'en',{numeric:true,sensitivity:'base'});
 const gates=g.map(x=>({id:x.id,unit:x.unit_id,name:x.name})).sort(by),gate=id=>gates.find(x=>x.id==id);
 Object.assign(D,{ready:true,failed:false,parkings:p.sort(by),units:u.sort(by),gates,
  products:pr.map(x=>({id:x.id,name:x.name,dir:x.direction,gateId:x.gate_id,gate:gate(x.gate_id)?.name||'',unit:gate(x.gate_id)?.unit||''})).sort(by),
  users:us.sort(by),need:s?{guard:s.need_guard_photo,gps:s.need_gps_photo,safety:s.need_safety_photo,tone:s.tone}:D.need})}
async function dbAdd(table,row){must(await sb.from(table).insert(row))}
async function dbDelete(table,id,used){const r=await sb.from(table).delete().eq('id',id);if(r.error)throw dbError(r.error,used)}
async function dbSetting(k,v){must(await sb.from('settings').update({[NEED_COL[k]]:v}).eq('id',1))}
/* Adds the units, gates and products of the client list that are not there yet. Returns the number of new products. */
async function loadClientList(list){
 const low=s=>s.trim().toLowerCase();
 let units=[...D.units];
 const newU=[...new Set(list.map(x=>x[0]))].filter(n=>!units.some(u=>low(u.name)==low(n)));
 if(newU.length)units=units.concat(must(await sb.from('units').insert(newU.map(name=>({name}))).select('id,name')));
 let gates=D.gates.map(g=>({id:g.id,name:g.name}));const newG=[];
 for(const [u,g] of list)if(!gates.some(x=>low(x.name)==low(g))&&!newG.some(x=>low(x.name)==low(g)))newG.push({name:g,unit_id:units.find(x=>low(x.name)==low(u)).id});
 if(newG.length)gates=gates.concat(must(await sb.from('gates').insert(newG).select('id,name')));
 const have=new Set(D.products.map(p=>p.gateId+'|'+p.dir+'|'+low(p.name))),rows=[];
 for(const [,g,dir,names] of list){const gid=gates.find(x=>low(x.name)==low(g)).id;
  for(const name of names.split('|')){const k=gid+'|'+dir+'|'+low(name);if(!have.has(k)){have.add(k);rows.push({gate_id:gid,direction:dir,name})}}}
 if(rows.length)must(await sb.from('products').insert(rows));
 return rows.length}
/* Server function for users: create, reset, set_active. The password goes only in this request. */
async function adminUsers(action,body){
 const {error}=await sb.functions.invoke('admin-users',{body:{action,...body}});
 if(error){let m='';try{m=(await error.context.json()).error}catch(e){}throw Error(m||OFFLINE)}}
