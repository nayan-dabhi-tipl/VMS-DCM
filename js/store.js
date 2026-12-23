/* All reading and writing of data is here.
   Test version: data stays in this browser (localStorage), shared by its tabs.
   To use a real database, replace loadData, saveData, undoLast and onDataChange only. */
const DATA_KEY='vms-data-v1',SESSION_KEY='vms-session-v1';

const blankData=()=>({parkings:[],units:[],gates:[],products:[],trucks:[],ack:{},
 users:[{id:'admin',name:'Admin',role:'admin',parking:'',gate:''}],
 need:{guard:true,gps:false,safety:false,tone:true}});

let S=blankData();   /* shared data, same for every user */
let U={tab:'home',q:'',f:'all',pics:{},draft:{dir:'',unit:'',items:[],no:'',driver:'',phone:'',docs:[],err:''}};   /* this tab only */
let undoData=null,lastSaved=null;

function loadData(){try{const d=JSON.parse(localStorage.getItem(DATA_KEY));if(d?.users)S=d}catch(e){}}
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
