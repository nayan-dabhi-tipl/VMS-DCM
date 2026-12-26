/* All local tests with the fake Supabase (tests/fake-supabase.js) in headless Chrome.
   Run: node tests/run.mjs        One part only: node tests/run.mjs setup
   Needs Node 22+ and Google Chrome. Touches no real Supabase project.
   flow: truck flow of all roles. setup: admin setup and the units of each parking. customers: customer list, priority rules and the Customer step. layout: every screen at 360, 768 and 1440 px.
   The parts do not depend on each other and run at the same time, each with its own browser and data. */
import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';
const ALL=['flow','setup','customers','layout'],want=process.argv.slice(2),parts=want.length?want:ALL;
if(parts.some(p=>!ALL.includes(p))){console.error('Parts: '+ALL.join(', '));process.exit(2)}
const out=await Promise.all(parts.map(p=>new Promise(done=>{let t='';const c=spawn(process.execPath,[fileURLToPath(new URL(p+'.mjs',import.meta.url))]);
 c.stdout.on('data',d=>t+=d);c.stderr.on('data',d=>t+=d);c.on('close',code=>done({p,t,code}))})));
let pass=0,fail=0;
for(const {p,t,code} of out){const f=(t.match(/^FAIL/gm)||[]).length;pass+=(t.match(/^PASS/gm)||[]).length;fail+=f||(code?1:0);console.log(`--- ${p}\n${t.trim()}${code&&!f?'\nFAIL  '+p+' stopped with code '+code:''}\n`)}
console.log(`${pass} passed, ${fail} failed`);process.exit(fail?1:0);
