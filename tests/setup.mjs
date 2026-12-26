import {ok,seed,seedInto,page,open,ev,until,send,sleep,run} from './lib.mjs';
/* Admin setup (Parking, Units, Gates, Rules) and the rule "one unit belongs to one parking" */
run(async()=>{
 const admin=await page('admin');await seedInto(admin,seed());await open(admin,'vmsadmin');
 const st=t=>ev(admin,`T.nav('setup');T.click('[data-a=stab][data-id=${t}]')`);
 const row=n=>`T.qa('main tbody tr').find(r=>r.querySelector('strong')?.textContent=='${n}')`;
 const cells=n=>ev(admin,`(r=>r?[...r.querySelectorAll('td')].slice(0,-1).map(c=>c.querySelector('select')?.selectedOptions[0].textContent??c.textContent).join(' | '):'')(${row(n)})`);
 const pid=n=>`T.db().parkings.find(p=>p.name=='${n}')?.id`,uid=n=>`T.db().units.find(u=>u.name=='${n}')?.id`;
 const parkOf=n=>`T.db().parking_units.filter(x=>x.unit_id==${uid(n)}).map(x=>T.db().parkings.find(p=>p.id==x.parking_id).name).join()`;
 const err=()=>ev(admin,`T.q('.panel .err')?.textContent||''`);
 const pickUnitParking=(u,p)=>ev(admin,`(()=>{const s=document.getElementById('up-'+${uid(u)});s.value=${pid(p)};s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
 const del=async n=>{await ev(admin,`${row(n)}.querySelector('[data-a=del]').click()`);await ev(admin,`${row(n)}.querySelector('[data-a=del]').click()`)};

 /* ---------- tabs and tables ---------- */
 await ev(admin,`T.nav('setup')`);
 ok('Setup has 4 tabs in order',await ev(admin,`T.qa('.tabs button').map(b=>b.textContent).join()`)=='Parking,Units,Gates,Rules');
 ok('the menu order is Setup, Products, Customers, Users',await ev(admin,`T.qa('nav button').map(b=>b.dataset.id).join()`)=='home,setup,products,customers,users');
 await st('parking');
 ok('Parking: the form has only the name, no checkbox',await ev(admin,`T.qa('.panel input,.panel select').map(i=>i.id).join()`)=='kname'&&await ev(admin,`!T.q('main input[type=checkbox]')`));
 ok('Parking table: name and its units',await cells('Birla Parking')=='Birla Parking | Unit-01, Unit-03'&&await cells('Empty yard')=='Empty yard | No units yet',await cells('Birla Parking'));
 await st('units');ok('Units table: unit, parking, gates',await cells('Unit-01')=='Unit-01 | Birla Parking | MG-1, MG-2'&&await cells('Unit-03')=='Unit-03 | Birla Parking | No gates yet',await cells('Unit-01'));
 await st('gates');ok('Gates table: gate, unit, parking, number of products',await cells('MG-1')=='MG-1 | Unit-01 | Birla Parking | 3',await cells('MG-1'));
 await st('rules');ok('Rules tab has the 5 rules',await ev(admin,`T.qa('main input[type=checkbox]').length`)==5);

 /* ---------- add ---------- */
 await st('parking');await ev(admin,`T.type('kname','Nagda');T.click('[data-a=addParking]')`);
 ok('a parking is added by name',await until(admin,`!!${pid('Nagda')}&&T.toast()=='Nagda added.'&&!document.getElementById('kname').value`));
 await ev(admin,`T.type('kname','nagda');T.click('[data-a=addParking]')`);ok('the same parking name is refused',await err()=='This name already exists.');
 await st('units');ok('the error does not stay on another tab',await err()=='');
 await ev(admin,`T.type('nname','Unit-07');document.getElementById('npark').value='';T.click('[data-a=addUnit]')`);
 ok('a unit without a parking is not saved',await err()=='Select a parking.'&&await ev(admin,`!${uid('Unit-07')}&&document.getElementById('nname').value=='Unit-07'`),await err());
 await ev(admin,`document.getElementById('npark').value=${pid('Nagda')};T.click('[data-a=addUnit]')`);
 ok('a unit is saved together with its parking',await until(admin,`${uid('Unit-07')}&&${parkOf('Unit-07')}=='Nagda'&&T.toast()=='Unit-07 added.'`));
 await ev(admin,`__fake.failWrite='parking_units';T.type('nname','Unit-08');document.getElementById('npark').value=${pid('Nagda')};T.click('[data-a=addUnit]')`);
 ok('unit saved but its parking not: a clear error',await until(admin,`(T.q('.panel .err')?.textContent||'').startsWith('Unit-08 is added, but its parking was not saved')`),await err());
 ok('the unit is in the table with "Select parking" and the form is empty',await cells('Unit-08')=='Unit-08 | Select parking | No gates yet'&&await ev(admin,`!document.getElementById('nname').value`),await cells('Unit-08'));
 await pickUnitParking('Unit-08','Nagda');
 ok('a failed change shows an error and "Select parking" again',await until(admin,`T.toast()=='Something went wrong. Try again.'`)&&await cells('Unit-08')=='Unit-08 | Select parking | No gates yet');
 await ev(admin,`__fake.failWrite=null`);await pickUnitParking('Unit-08','Birla Parking');
 ok('an old unit gets its parking from the table',await until(admin,`${parkOf('Unit-08')}=='Birla Parking'&&T.toast()=='Unit-08 is now in Birla Parking.'`),await ev(admin,`T.toast()`));
 await st('gates');await ev(admin,`T.type('gname','G-7');document.getElementById('gunit').value='';T.click('[data-a=addGate]')`);
 ok('a gate without a unit is not saved',await err()=='Select a unit.');
 await ev(admin,`document.getElementById('gunit').value=${uid('Unit-07')};T.click('[data-a=addGate]')`);
 ok('a gate is added with its unit',await until(admin,`T.db().gates.some(g=>g.name=='G-7'&&g.unit_id==${uid('Unit-07')})&&T.toast()=='G-7 added.'`)&&await cells('G-7')=='G-7 | Unit-07 | Nagda | 0',await cells('G-7'));

 /* ---------- one unit, one parking: seen live by the guards ---------- */
 const guard=await page('guard',360,740);await open(guard,'guard1');const guard2=await page('guard2',360,740);await open(guard2,'guard2');const guard3=await page('guard3',360,740);await open(guard3,'guard3');
 const UNITS=`T.qa('.opt[data-a=unit]').map(b=>b.firstChild.textContent).join()`;
 for(const g of [guard,guard2,guard3])await ev(g,`T.nav('entry');U.draft=blankDraft();U.draft.dir='out';U.draft.step=2;draw(1)`);
 ok('each guard sees only the units of the own parking',await ev(guard,UNITS)=='Unit-01,Unit-03,Unit-08'&&await ev(guard2,UNITS)=='Unit-4',await ev(guard,UNITS)+' / '+await ev(guard2,UNITS));
 ok('parking without units: message, no unit buttons',await ev(guard3,UNITS)==''&&await ev(guard3,`T.q('.stepb').textContent.includes('No units are assigned to your parking. Ask the admin.')`));
 ok('the parking name is not doubled: "Birla Parking", "Kota parking"',await ev(guard,`T.q('.me small').textContent`)=='Birla Parking'&&await ev(guard2,`T.q('.me small').textContent`)=='Kota parking'&&await ev(admin,`!/parking parking/i.test(T.nav('users')&&T.q('main').textContent)`));
 const sand=()=>ev(guard,`sb.rpc('create_entry',{p_direction:'in',p_products:[T.db().products.find(p=>p.name=='SAND').id],p_truck_no:'RJ14 AA 1111',p_driver_name:'A',p_driver_mobile:'9000000009',p_photos:[]}).then(r=>r.error?.message)`);
 ok('database refuses a truck for a unit of another parking',await sand()=='This unit is not assigned to your parking.');
 await st('units');await pickUnitParking('Unit-4','Birla Parking');
 ok('moving a unit changes its row, it never gets two parkings',await until(admin,`${parkOf('Unit-4')}=='Birla Parking'`));
 ok('both guards see the move live',await until(guard,UNITS+`.split(',').includes('Unit-4')`)&&await until(guard2,UNITS+`==''`),await ev(guard,UNITS)+' / '+await ev(guard2,UNITS));
 ok('database refuses a second parking for a unit (unique unit_id)',await ev(admin,`sb.from('parking_units').insert({parking_id:${pid('Kota')},unit_id:${uid('Unit-4')}}).then(r=>r.error?.code)`)=='23505');
 ok('only the admin can change the parking of a unit',await ev(guard2,`sb.from('parking_units').upsert({parking_id:${pid('Kota')},unit_id:${uid('Unit-4')}},{onConflict:'unit_id'}).then(r=>r.error?.code)`)=='42501');
 /* another admin changes the parking: the dropdown must follow, typed text must stay */
 await ev(admin,`T.type('nname','half typed')`);await ev(admin,`(()=>{const d=T.db();d.parking_units.find(x=>x.unit_id==${uid('Unit-4')}).parking_id=${pid('Kota')};d.changed=['parking_units'];localStorage.setItem('fakedb',JSON.stringify(d));return refresh({setup:true})})()`);
 ok('a change by another admin shows in the dropdown, typed text stays',await until(admin,`document.getElementById('up-'+${uid('Unit-4')}).selectedOptions[0].textContent=='Kota'&&document.getElementById('nname').value=='half typed'`));

 /* ---------- delete ---------- */
 await del('Unit-01');ok('a unit with gates cannot be deleted',await until(admin,`T.toast().startsWith('Cannot delete. Remove its gates first.')`));
 await st('parking');await del('Nagda');
 ok('deleting a parking: its units stay, without a parking',await until(admin,`!${pid('Nagda')}&&!!${uid('Unit-07')}&&${parkOf('Unit-07')}==''`));
 await st('units');ok('that unit shows "Select parking"',(await cells('Unit-07')).startsWith('Unit-07 | Select parking'),await cells('Unit-07'));
 await st('gates');ok('its gate shows that no parking is selected',(await cells('G-7'))=='G-7 | Unit-07 | Not selected | 0',await cells('G-7'));
 await ev(admin,`T.nav('home')`);ok('dashboard: units without a parking are pending work',await ev(admin,`T.q('main').textContent.includes('1 without parking')`));
 await ev(admin,`T.click('main [data-a=tab][data-v=units]')`);ok('Open goes to the right Setup tab',await ev(admin,`T.q('.tabs [aria-pressed=true]').textContent`)=='Units');

 /* ---------- load error ---------- */
 await ev(guard3,`sessionStorage.setItem('fakeFailTable','parking_units')`);await send('Page.reload',{},guard3.s);await until(guard3,`document.readyState=='complete'&&typeof D!='undefined'`);
 ok('units of the parking cannot load: error shown, no units listed',await until(guard3,`document.querySelector('main')?.textContent.includes('Cannot load the data')&&!document.querySelector('.opt[data-a=unit]')`));

 /* ---------- blank database, as on the first day ---------- */
 const db=seed();for(const k of ['parkings','units','gates','products','parking_units','trucks','truck_products'])db[k]=[];db.profiles=db.profiles.filter(p=>p.role=='admin');
 await seedInto(admin,db);await open(admin,'vmsadmin');await ev(admin,`T.nav('home')`);
 ok('dashboard: setup steps in order',await ev(admin,`T.qa('main .li strong').map(x=>x.textContent).join()`)=='Add parking,Add units,Add gates,Add products,Add customers,Add users');
 const shut=`T.qa('.panel input,.panel select,.panel .btn').every(x=>x.disabled)`;
 await st('units');ok('no parking: the Units form is closed, "Add a parking first."',await ev(admin,shut)&&await ev(admin,`T.q('.panel .note').textContent`)=='Add a parking first.');
 await st('gates');ok('no unit: the Gates form is closed, "Add a unit first."',await ev(admin,shut)&&await ev(admin,`T.q('.panel .note').textContent`)=='Add a unit first.');
 await ev(admin,`T.nav('products')`);ok('no gate: the Products form is closed, "Add a gate first."',await ev(admin,shut)&&await ev(admin,`T.q('.panel .note').textContent`)=='Add a gate first.');
});
