import {ok,seed,seedInto,page,open,ev,until,upload,send,sleep,run,pages,HELP,PNG,BIGPDF,PDF,PORT,os} from './lib.mjs';
/* Truck flow of all roles, photos, live updates, http on a phone */
run(async()=>{
 const admin=await page('admin');await seedInto(admin,seed());await ev(admin,`localStorage.setItem('vms-data-v1','{"trucks":[{"id":1}]}')`);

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
 ok('outward: Customer step after Product, can be left empty',await until(guard,`T.q('.steps [aria-current] span').textContent=='Customer'&&!document.getElementById('next').disabled`));
 await ev(guard,`T.click('#next')`);
 await ev(guard,`T.type('no','gj16 ab 1234');T.type('driver','Raju');T.type('phone','98765 43210')`);
 /* another user changes data while the guard types: the typed text must stay */
 await ev(guard,`document.getElementById('driver').focus();document.getElementById('driver').setSelectionRange(2,2)`);
 const sales=await page('sales');await open(sales,'sales1');
 await ev(sales,`sb.rpc('set_priority',{p_truck:1,p_priority:0})`);   /* closed truck: just causes a change event */
 await ev(admin,`T.nav('setup');T.click('[data-a=stab][data-id=rules]');document.getElementById('need-tone').click()`);await sleep(300);await ev(admin,`document.getElementById('need-tone').click()`);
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
 await ev(guard,`T.click('[data-a=dir][data-id=out]')`);await ev(guard,`T.qa('.opt[data-a=unit]')[0].click()`);await ev(guard,`T.qa('#plist input')[0].click()`);await ev(guard,`T.click('#next')`);await ev(guard,`T.click('#next')`);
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
 ok('call message: the parking name is not doubled',await until(gate,`T.toast().includes('The guard of Birla Parking can see it now.')`),await ev(gate,`T.toast()`));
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
  await ev(lan,`T.nav('entry')`);await ev(lan,`T.click('[data-a=dir][data-id=out]')`);await ev(lan,`T.qa('.opt[data-a=unit]')[0].click()`);await ev(lan,`T.qa('#plist input')[0].click()`);await ev(lan,`T.click('#next')`);await ev(lan,`T.click('#next')`);
  await ev(lan,`T.type('no','KA01 HT 4321');T.type('driver','Lan');T.type('phone','9988776655');T.click('#next')`);
  await upload(lan,'#cam-draft',PNG);await until(lan,`(PICS.draft||[]).length==1`);await ev(lan,`T.click('#next')`);await ev(lan,`T.click('[data-a=saveEntry]')`);
  ok('http LAN page: photo uploads with a random name and the entry is saved',await until(lan,`T.toast().includes('KA01 HT 4321 saved')&&T.db().truck_photos.some(p=>new RegExp('^'+ME.id+'/[0-9a-f]{32}\\.jpg$').test(p.path))`),await ev(lan,`T.toast()+' | '+(T.q('.stepb .err')?.textContent||'')+' | '+JSON.stringify(T.db().objects)`));}
});
