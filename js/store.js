/* All reading and writing of data is here.
   Test version: data stays in this browser (localStorage), shared by its tabs.
   To use a real database, replace loadData, saveData, undoLast and onDataChange only. */
const DATA_KEY='vms-data-v1',SESSION_KEY='vms-session-v1';

const blankData=()=>({parkings:[],units:[],gates:[],products:[],trucks:[],ack:{},
 users:[{id:'admin',name:'Admin',role:'admin',parking:'',gate:''}],
 need:{guard:true,gps:false,safety:false,tone:true}});

let S=blankData();   /* shared data, same for every user */
let U={uid:'',tab:'home',q:'',f:'all',pics:{},draft:{dir:'',unit:'',items:[],no:'',driver:'',phone:'',docs:[],err:''}};   /* this tab only */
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
