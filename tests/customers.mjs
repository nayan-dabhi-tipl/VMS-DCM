import {ok,seed,seedInto,page,open,ev,until,sleep,run,id} from './lib.mjs';
/* Customers (Admin), priority rules (Marketing), the Customer step of the guard and the priority of a new truck */
run(async()=>{
 const admin=await page('admin'),db=seed(),P=n=>db.products.find(p=>p.name==n).id;await seedInto(admin,db);
 const guard=await page('guard',360,740),mkt=await page('mkt'),sales=await page('sales'),gate=await page('gate');
 await Promise.all([open(admin,'vmsadmin'),open(guard,'guard1'),open(mkt,'mkt1'),open(sales,'sales1'),open(gate,'gate1')]);
 const cid=n=>ev(admin,`T.db().customers.find(c=>c.name=='${n}')?.id`);
 const row=n=>`T.qa('main tbody tr').find(r=>r.querySelector('strong')?.textContent=='${n}')`;
 const err=p=>ev(p,`T.q('.panel .err')?.textContent||''`);

 /* ---------- Admin: customers ---------- */
 await ev(admin,`T.nav('customers')`);
 ok('Customers: a name form and a table with Customer and Delete',await ev(admin,`T.qa('.panel input').length==1&&T.qa('main thead th').map(t=>t.textContent).join()=='Customer,Added by,'&&T.qa('main tbody tr').length==3`));
 await ev(admin,`T.type('cname','Zenith Paper');T.click('[data-a=addCustomer]')`);
 ok('the admin adds a customer',await until(admin,`T.db().customers.some(c=>c.name=='Zenith Paper')&&T.toast()=='Zenith Paper added.'&&!document.getElementById('cname').value`));
 await ev(admin,`T.type('cname','zenith paper');T.click('[data-a=addCustomer]')`);ok('the same customer name is refused',await err(admin)=='This name already exists.');
 await ev(admin,`T.type('q','zen')`);ok('search finds the customer',await ev(admin,`T.qa('main tbody tr').length==1&&!!${row('Zenith Paper')}`));
 ok('a new customer reaches Marketing live',await until(mkt,`D.customers.some(c=>c.name=='Zenith Paper')`));
 await ev(admin,`${row('Zenith Paper')}.querySelector('[data-a=del]').click()`);
 ok('Delete asks first: "Tap again to delete"',await ev(admin,`${row('Zenith Paper')}.querySelector('[data-a=del]').textContent=='Tap again to delete'&&T.db().customers.length==4`));
 await ev(admin,`${row('Zenith Paper')}.querySelector('[data-a=del]').click()`);
 ok('the second tap deletes',await until(admin,`T.db().customers.length==3&&T.toast()=='Deleted.'`));

 /* ---------- Marketing: priority rules ---------- */
 await ev(mkt,`T.nav('rules')`);
 ok('Marketing menu has Priority rules, with the note',await ev(mkt,`T.q('main').textContent.includes('Rules apply to new entries. Sales and Marketing can still change the priority of a truck.')`));
 ok('only outward products, with unit and gate; only High and Urgent',await ev(mkt,`T.qa('#rprod option').slice(1).map(o=>o.textContent).join(';')=='Chlorine, Unit-01, MG-2;Flakes, Unit-01, MG-1;HCL, Unit-01, MG-1'&&T.qa('#rprio option').map(o=>o.textContent).join()=='High,Urgent'`),await ev(mkt,`T.qa('#rprod option').map(o=>o.textContent).join(';')`));
 const rule=(c,p,v)=>ev(mkt,`(()=>{for(const [i,x] of [['rcust','${c}'],['rprod','${p}'],['rprio','${v}']])document.getElementById(i).value=x;T.click('[data-a=addRule]')})()`);
 const agro=await cid('Agro Chem'),mm=await cid('M&M Traders'),sh=await cid('Shakti Dyes');
 const saved=(c,p,v)=>until(mkt,`!BUSY&&T.db().customer_priorities.filter(r=>r.customer_id=='${c}'&&r.product_id=='${p}').map(r=>r.priority).join()=='${v}'`);
 await rule('',P('Flakes'),1);ok('a rule needs a customer',await err(mkt)=='Select a customer.');
 await rule(agro,'',1);ok('a rule needs a product',await err(mkt)=='Select a product.');
 await rule(agro,P('Flakes'),1);ok('rule saved: High',await saved(agro,P('Flakes'),1));
 await rule(agro,P('HCL'),1);ok('second rule saved',await saved(agro,P('HCL'),1));
 await rule(agro,P('HCL'),2);ok('the same customer and product again changes the rule, no second row',await saved(agro,P('HCL'),2));
 await rule(mm,P('Flakes'),1);await saved(mm,P('Flakes'),1);
 const RS=(c,p)=>`document.getElementById('rp-${c}|${p}')`;
 await ev(mkt,`(s=>{s.value='2';s.dispatchEvent(new Event('change',{bubbles:true}))})(${RS(mm,P('Flakes'))})`);
 ok('the priority can be changed in the table',await saved(mm,P('Flakes'),2)&&await until(mkt,`${RS(mm,P('Flakes'))}?.value=='2'&&T.toast()=='Rule saved. Priority is Urgent.'`));
 await ev(mkt,`T.type('q','mg-1')`);ok('rules search by gate',await ev(mkt,`T.qa('main tbody tr').length==3`));
 await ev(mkt,`T.type('q','m&m')`);ok('rules search by customer',await ev(mkt,`T.qa('main tbody tr').length==1`));
 await ev(mkt,`T.q('main tbody [data-a=del]').click()`);await ev(mkt,`T.q('main tbody [data-a=del]').click()`);
 ok('a rule is deleted after the second tap',await until(mkt,`T.db().customer_priorities.length==2&&!BUSY`));

 /* ---------- who may change what (the fake copies the SQL rules; a refused delete gives no error but deletes nothing) ---------- */
 const code=(p,x)=>ev(p,`sb.from(${x}).then(r=>r.error?.code||'ALLOWED')`);
 for(const [n,p] of [['guard',guard],['sales',sales],['marketing',mkt]]){ok(`${n} cannot add a customer`,await code(p,`'customers').insert({name:'X'}`)=='42501');await code(p,`'customers').delete().eq('id','${agro}'`);ok(`${n} cannot delete a customer`,await ev(p,`T.db().customers.length==3`))}
 for(const [n,p] of [['guard',guard],['sales',sales],['admin',admin]]){ok(`${n} cannot save a priority rule`,await code(p,`'customer_priorities').upsert({customer_id:'${agro}',product_id:'${P('Flakes')}',priority:2},{onConflict:'customer_id,product_id'}`)=='42501');await code(p,`'customer_priorities').delete().eq('customer_id','${agro}'`);ok(`${n} cannot delete a priority rule`,await ev(p,`T.db().customer_priorities.length==2`))}

 /* ---------- guard: the Customer step ---------- */
 const cur=`T.q('.steps [aria-current] span').textContent`,steps=`T.qa('.steps li span').map(s=>s.textContent).join()`;
 const next=()=>ev(guard,`T.click('#next')`);
 const start=async(dir,products)=>{await ev(guard,`U.draft=blankDraft();U.tab='entry';draw();T.click('[data-a=dir][data-id=${dir}]')`);await ev(guard,`T.qa('.opt[data-a=unit]')[0].click()`);
  for(const x of products)await ev(guard,`document.getElementById('pi-${P(x)}').click()`);await next()};
 const pick=c=>ev(guard,`document.getElementById('cu-${c}').click()`);
 const truck=async no=>{await ev(guard,`T.type('no','${no}');T.type('driver','Raju');T.type('phone','9876543210');T.click('#next')`);
  if(await ev(guard,`${cur}=='Photo'`))await ev(guard,`(PICS.draft=[{name:'a.jpg',type:'image/jpeg',blob:new Blob(['x'],{type:'image/jpeg'}),url:''}],draw(1),T.click('#next'))`)};
 const save=async no=>{await ev(guard,`T.click('[data-a=saveEntry]')`);await until(guard,`T.toast().includes('${no} saved')`);return ev(guard,`T.db().trucks.find(t=>t.truck_no=='${no}')||null`)};
 const review=l=>ev(guard,`T.qa('.rev div').find(d=>d.querySelector('span').textContent=='${l}')?.querySelector('strong').textContent??null`);
 await start('out',['Flakes','HCL']);
 ok('outward: Customer comes after Product',await ev(guard,steps)=='Type,Unit,Product,Customer,Truck,Photo,Review'&&await ev(guard,cur)=='Customer');
 await ev(guard,`T.type('cq','agro')`);ok('customer search in the step',await ev(guard,`T.qa('#clist input').map(i=>i.parentNode.textContent).join()`)=='Agro Chem');
 await ev(guard,`T.type('cq','')`);await pick(mm);await pick(agro);
 ok('only one customer can be selected',await ev(guard,`T.qa('#clist input:checked').length==1&&U.draft.customer=='${agro}'`));
 await ev(guard,`T.qa('.steps button')[2].click()`);await ev(guard,`document.getElementById('pi-${P('HCL')}').click()`);await ev(guard,`document.getElementById('pi-${P('HCL')}').click()`);
 ok('the customer stays when the product changes',await ev(guard,`U.draft.customer=='${agro}'`));
 await next();await next();await truck('GJ16 CU 0001');
 ok('Review shows the customer and the priority of the rule',await review('Customer')=='Agro Chem'&&await review('Priority')=='Urgent (customer and product rule)',await review('Priority'));
 const t1=await save('GJ16 CU 0001');
 ok('two products: the higher priority is saved, with id and name of the customer',t1?.priority==2&&t1.customer_id==agro&&t1.customer_name=='Agro Chem',JSON.stringify(t1));
 ok('the history says that a rule set the priority',await ev(guard,`T.db().truck_log.some(l=>l.truck_id==${t1.id}&&l.action=='Priority: Urgent (customer and product rule)')`));
 await start('out',['Flakes']);await pick(agro);await next();await truck('GJ16 CU 0002');ok('Review: High',await review('Priority')=='High (customer and product rule)');
 ok('one product with a High rule: High',(await save('GJ16 CU 0002'))?.priority==1);
 await start('out',['Flakes']);await pick(sh);await next();await truck('GJ16 CU 0003');ok('Review: Normal without a rule',await review('Priority')=='Normal');
 {const t=await save('GJ16 CU 0003');ok('customer without a rule: Normal',t?.priority===0&&t.customer_name=='Shakti Dyes')}
 await start('out',['Flakes']);await next();await truck('GJ16 CU 0004');
 {const t=await save('GJ16 CU 0004');ok('need_customer off: the step can be left empty, Normal',t?.priority===0&&t.customer_id===null)}
 /* unit change keeps the customer, Inward removes it */
 await start('out',['Flakes']);await pick(agro);
 await ev(guard,`T.qa('.steps button')[1].click()`);await ev(guard,`A.unit(D.units.find(u=>u.name=='Unit-03').id);draw()`);
 ok('the customer stays when the unit changes',await ev(guard,`U.draft.customer=='${agro}'&&!U.draft.items.length`));
 await ev(guard,`T.qa('.steps button')[0].click()`);await ev(guard,`T.click('[data-a=dir][data-id=in]')`);
 ok('Inward: no Customer step, the customer is removed',await ev(guard,steps)=='Type,Unit,Product,Truck,Photo,Review'&&await ev(guard,`U.draft.customer===''`));
 await ev(guard,`T.qa('.opt[data-a=unit]')[0].click()`);await ev(guard,`document.getElementById('pi-${P('Salt - domestic')}').click()`);await next();await truck('GJ16 CU 0005');
 ok('Inward Review has no customer line',await review('Customer')===null);
 {const t=await save('GJ16 CU 0005');ok('Inward is saved without a customer, Normal',t?.priority===0&&t.customer_name===null)}

 /* ---------- where the customer is shown ---------- */
 const has=(p,no,text,sel='.card,.row')=>until(p,`T.qa('${sel}').find(c=>c.querySelector('.plate')?.textContent=='${no}')?.textContent.includes('${text}')`);
 await ev(guard,`T.nav('mine')`);ok('My parking shows the customer',await has(guard,'GJ16 CU 0001','Agro Chem'));
 ok('no customer line on a truck without one',await ev(guard,`!T.qa('.row').find(c=>c.querySelector('.plate').textContent=='GJ16 CU 0004').textContent.includes('Customer')`));
 await ev(sales,`T.nav('todo')`);ok('Sales verify shows the customer',await has(sales,'GJ16 CU 0001','Agro Chem'));
 await ev(sales,`T.nav('all')`);ok('All trucks shows the customer',await has(sales,'GJ16 CU 0001','Agro Chem'));
 ok('a priority from a rule says so',await has(sales,'GJ16 CU 0001','Set by customer and product rule'));
 await ev(sales,`T.type('q','shakti')`);ok('search by customer',await ev(sales,`T.qa('#list .plate').map(p=>p.textContent).join()`)=='GJ16 CU 0003');
 await ev(admin,`(()=>{const d=T.db(),t=d.trucks.find(t=>t.truck_no=='OLD 0007');t.customer_name='R&D Papers';localStorage.setItem('fakedb',JSON.stringify(d))})()`);
 await ev(sales,`T.type('q','r&d papers')`);ok('an old completed truck is found by customer, with & in the name',await until(sales,`T.qa('#list .plate').map(p=>p.textContent).join()=='OLD 0007'`));
 await ev(sales,`T.click('.plate')`);ok('truck details show the customer',await until(sales,`T.q('#dbody dl').textContent.includes('CustomerR&D Papers')`));await ev(sales,`T.click('#dbody [data-a=shut]')`);
 await ev(mkt,`T.nav('prio')`);ok('Marketing priority shows the customer',await has(mkt,'GJ16 CU 0001','Agro Chem'));

 /* ---------- Sales and Marketing change the priority later ---------- */
 const T2=(await ev(guard,`T.db().trucks.find(t=>t.truck_no=='GJ16 CU 0002').id`)),pr=`T.db().trucks.find(t=>t.id==${T2}).priority`;
 await ev(mkt,`T.click('[data-a=prio][data-id="${T2}"][data-v="2"]')`);ok('Marketing changes the priority of a rule',await until(mkt,`${pr}==2&&!BUSY`));
 await ev(sales,`T.type('q','');T.nav('all')`);await until(sales,`truck(${T2}).prio==2`);await ev(sales,`T.click('[data-a=prio][data-id="${T2}"][data-v="0"]')`);
 ok('Sales changes it too, back to Normal',await until(sales,`${pr}===0&&!BUSY`)&&await has(sales,'GJ16 CU 0002','Set by Sales 1'));

 /* ---------- popup at the gate as soon as the truck is ready ---------- */
 const approve=async t=>{for(const [who,fn] of [['gps1','set_gps'],['safety1','set_safety'],['sales1','set_sales']])await ev(admin,`(async()=>{const k=sessionStorage.fakesession;sessionStorage.fakesession=T.db().users.find(u=>u.email.startsWith('${who}')).id;const r=await sb.rpc('${fn}',{p_truck:${t},p_ok:true});sessionStorage.fakesession=k;if(r.error)throw Error(r.error.message)})()`)};
 ok('no popup before the truck is ready',await ev(gate,`!document.getElementById('dlg').open`));
 await approve(t1.id);
 ok('Urgent by rule: popup at the gate when ready, with the customer',await until(gate,`(d=>d.open&&d.dataset.k=='pop'&&d.textContent.includes('GJ16 CU 0001')&&d.textContent.includes('Urgent')&&d.textContent.includes('Agro Chem'))(document.getElementById('dlg'))`));
 ok('the popup names the rule, not an empty line',await ev(gate,`T.q('#dbody').textContent.includes('Priority byCustomer and product rule')`));
 await ev(gate,`T.click('#dlg [data-a=later]')`);await until(gate,`!document.getElementById('dlg').open&&!BUSY`);
 await ev(gate,`T.nav('ready')`);ok('Ready list shows the customer',await has(gate,'GJ16 CU 0001','Agro Chem'));
 await ev(gate,`T.click('[data-a=call][data-id="${t1.id}"]')`);await until(gate,`truck(${t1.id})?.called&&!BUSY`);
 await ev(gate,`T.nav('called')`);ok('Gate entry shows the customer',await has(gate,'GJ16 CU 0001','Agro Chem'));

 /* ---------- need_customer on ---------- */
 await ev(admin,`T.nav('setup');T.click('[data-a=stab][data-id=rules]')`);
 ok('Setup > Rules has the checkbox',await ev(admin,`document.getElementById('need-customer').parentNode.textContent=='Guard must select a customer for outward trucks'&&!document.getElementById('need-customer').checked`));
 await ev(admin,`document.getElementById('need-customer').click()`);
 ok('the rule is saved and reaches the guard live',await until(admin,`T.db().settings.need_customer===true`)&&await until(guard,`D.need.customer===true`));
 await start('out',['Flakes']);
 ok('need_customer on: Next is closed without a customer',await ev(guard,`${cur}=='Customer'&&document.getElementById('next').disabled&&T.qa('.steps button')[4].disabled&&!document.getElementById('cu-')`));
 const direct=(dir,c=null)=>ev(guard,`(async()=>{const path=ME.id+'/'+randomName()+'.jpg';await sb.storage.from('truck-photos').upload(path,new Blob(['x']),{});return(await sb.rpc('create_entry',{p_direction:'${dir}',p_products:['${dir=='out'?P('Flakes'):P('Salt - domestic')}'],p_truck_no:'GJ16 DI ${dir=='out'?1111:2222}',p_driver_name:'A',p_driver_mobile:'9000000009',p_photos:[{path,name:'a'}],p_customer:${JSON.stringify(c)}})).error?.message||'ALLOWED'})()`);
 ok('the database refuses it too',await direct('out')=='Select the customer.');ok('the database refuses a customer on an inward truck',await direct('in',agro)=='Customer is only for outward trucks.');ok('Inward still needs no customer',await direct('in')=='ALLOWED');
 await pick(sh);ok('Next opens with a customer',await ev(guard,`!document.getElementById('next').disabled`));
 await ev(admin,`T.nav('customers');${row('Shakti Dyes')}.querySelector('[data-a=del]').click()`);await ev(admin,`${row('Shakti Dyes')}.querySelector('[data-a=del]').click()`);
 ok('the selected customer is deleted: the guard must choose again',await until(guard,`!D.customers.some(c=>c.id=='${sh}')&&U.draft.customer===''&&document.getElementById('next').disabled`));
 ok('an old truck keeps the name of a deleted customer',await ev(admin,`T.db().trucks.find(t=>t.truck_no=='GJ16 CU 0003').customer_name=='Shakti Dyes'`));

 /* ---------- the guard adds a customer that is not in the list ---------- */
 await start('out',['Flakes']);await ev(guard,`T.type('cq','agro')`);
 ok('part of a name: the customer is listed, and the new name can be added too',await ev(guard,`T.q('#clist').textContent.includes('Agro Chem')&&T.q('.newc').textContent=='Add "agro" as a new customer'`));
 await ev(guard,`T.type('cq',' AGRO  chem ')`);ok('an existing name in other letters cannot be added again',await ev(guard,`!T.q('.newc')&&T.q('#clist').textContent.includes('Agro Chem')`));
 await ev(guard,`T.type('cq','  New   Firm <b> ')`);await ev(guard,`T.click('[data-a=newCust]')`);
 ok('the new customer is saved with the guard name and selected',await until(guard,`(c=>c&&c.added_by=='Guard 1'&&U.draft.customer==c.id&&!BUSY&&!document.getElementById('next').disabled)(T.db().customers.find(c=>c.name=='New Firm <b>'))`));
 ok('the admin sees it live, with who added it',await until(admin,`${row('New Firm <b>')}?.textContent.includes('Guard 1')`));
 ok('no list yet: the search box is still there',await ev(guard,`(()=>{const k=D.customers;D.customers=[];D.need.customer=true;draw(1);const r=!!document.getElementById('cq')&&T.q('#clist').textContent.includes('Type a name above');D.customers=k;draw(1);return r})()`));

 /* ---------- more than 1000 rows ---------- */
 const big=seed();big.customers=Array.from({length:2300},(_,i)=>({id:id(),name:'Customer '+String(i+1).padStart(4,'0')}));const fl=big.products[0].id;
 big.customer_priorities=big.customers.slice(0,1500).map(c=>({customer_id:c.id,product_id:fl,priority:1}));await seedInto(admin,big);
 await Promise.all([open(admin,'vmsadmin'),open(guard,'guard1'),open(mkt,'mkt1')]);
 ok('all 2300 customers and 1500 rules load',await until(mkt,`D.customers.length==2300&&new Set(D.customers.map(c=>c.id)).size==2300&&D.prioRules.length==1500`)&&await until(guard,`D.customers.length==2300&&D.prioRules.length==1500`),await ev(mkt,`D.customers.length+' '+D.prioRules.length`));
 await ev(admin,`T.nav('customers')`);ok('a long table shows 200 rows and says so',await ev(admin,`T.qa('main tbody tr').length==201&&T.q('main tbody').textContent.includes('Showing 200 of 2300.')`));
 await ev(admin,`T.type('q','2299')`);ok('search finds a customer after row 1000',await ev(admin,`!!${row('Customer 2299')}`));
 await ev(guard,`U.draft=Object.assign(blankDraft(),{dir:'out',unit:D.units.find(u=>u.name=='Unit-01').id,items:['${fl}'],step:4});U.tab='entry';draw()`);
 await ev(guard,`T.type('cq','1499')`);await ev(guard,`T.qa('#clist label').find(l=>l.textContent=='Customer 1499').querySelector('input').click()`);
 ok('the rule of a customer after row 1000 counts',await ev(guard,`rulePrio(U.draft)==1`));
});
