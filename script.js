const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const inr=n=>'₹'+n.toLocaleString('en-IN');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- data ---------- */
const PRODUCTS=[
 {id:'aurora',name:'Aurora X1',price:54999,ram:16,storage:512,weight:1.4,battery:10},
 {id:'nimbus',name:'Nimbus Pro',price:69999,ram:16,storage:1024,weight:1.3,battery:14},
 {id:'vertex',name:'Vertex 5',price:44999,ram:8,storage:256,weight:1.8,battery:8},
 {id:'pulse',name:'Pulse Air',price:79999,ram:32,storage:1024,weight:1.1,battery:16}];
const REASONS=[['INSUFFICIENT_FUNDS','Account balance was lower than the amount.','Ask the customer to retry with another method or top up.'],
 ['CARD_EXPIRED','The card’s expiry date has passed.','Request a new card or switch to UPI.'],
 ['BANK_TIMEOUT','The issuing bank did not respond in time.','Safe to retry in a few minutes.']];
const PAYMENTS=Array.from({length:18},(_,i)=>{
  const fail=i%4===2,day=i<15?2+i*2:i-14;
  return{id:1030+i,date:(i<15?'2026-11-':'2026-12-')+String(day).padStart(2,'0'),amount:800+(i*937)%9000,
   method:['UPI','Card','NetBanking'][i%3],status:fail?'failed':'success',reason:fail?REASONS[Math.floor(i/4)%3]:null};});
const PERMS={admin:['product:read','payment:read','report:generate','report:export'],analyst:['product:read','payment:read','report:generate'],viewer:['product:read']};
const MANUAL={compare:6,payment:7,report:8};

/* ---------- real app state ---------- */
const state={view:'products',selected:[],payId:null,report:null,csv:null};
let role='analyst',busy=false;
const audit=[];

/* ---------- project checklist ---------- */
const REQ=[['intent','Understand user intent','Parser turns text into a goal and parameters'],['convert','Convert intent into executable actions','Goal becomes a list of app actions'],['perm','Validate permissions','Role is checked before any action'],['flow','Construct a workflow','Shortest valid step list is built'],['exec','Execute permitted actions','Steps change the real app state'],['fail','Detect failures','Bad IDs, blocked roles and mismatches are caught'],['recover','Recover or request clarification','Retry buttons and clarifying questions'],['audit','Provide an auditable action trail','Every step is logged with time and role']];
const OUT=[['interp','Intent interpretation','Understood intent panel'],['wf','Workflow generation','Workflow panel with live step status'],['pv','Permission validation','Admin, Analyst and Viewer roles'],['api','Application/API execution','Products, payments and report views update'],['sv','State verification','Final step checks the screen matches the goal'],['fh','Failure handling','Failed step stops the rest and explains why'],['ah','Action history','Action trail panel']];
const got=new Set();
function hit(...k){k.forEach(x=>got.add(x));renderCaps()}
function stepHit(t){if(t==='Validate permission')hit('perm','pv');else if(t==='Verify state')hit('sv');else if(/^(Open|Aggregate|Find)/.test(t))hit('exec','api')}
function renderCaps(){const e=$('#caps');if(!e)return;
 const li=a=>a.map(([k,t,w])=>`<li class="${got.has(k)?'done':''}"><span class="tick">${got.has(k)?'✓':''}</span><div>${t}<small>${w}</small></div></li>`).join('');
 const n=a=>a.filter(x=>got.has(x[0])).length+'/'+a.length;
 e.innerHTML=`<div><h3>Required capabilities <span>${n(REQ)}</span></h3><ul>${li(REQ)}</ul></div><div><h3>Expected output <span>${n(OUT)}</span></h3><ul>${li(OUT)}</ul></div>`}

/* ---------- intent understanding ---------- */
function parse(t){
  const s=t.toLowerCase();
  if(/compar|\bvs\b|versus|difference/.test(s)){
    const ids=PRODUCTS.filter(p=>s.includes(p.id)||s.includes(p.name.toLowerCase())).map(p=>p.id);
    if(ids.length<2)return{ask:'Which products should I compare?',opts:['Compare Aurora, Nimbus and Vertex','Compare Nimbus and Pulse','Compare Aurora and Vertex']};
    return{type:'compare',params:{products:ids}};}
  if(/payment|transaction|charge/.test(s)&&/fail|why|reason|declin|error/.test(s)){
    const m=s.match(/\b(10\d\d)\b/);
    if(!m)return{ask:'Which payment failed?',opts:PAYMENTS.filter(p=>p.status==='failed').slice(-3).map(p=>'Find why payment '+p.id+' failed')};
    return{type:'payment',params:{id:+m[1]}};}
  if(/report|summary|export/.test(s)){
    const month=/last month|previous month|november|nov\b/.test(s)?'2026-11':/this month|december|dec\b/.test(s)?'2026-12':null;
    if(!month)return{ask:'Which period should the report cover?',opts:['Prepare report using last month’s data','Prepare report using this month’s data']};
    return{type:'report',params:{month,export:/export|csv/.test(s)}};}
  return{ask:'I couldn’t map that to an action yet. Try one of these:',opts:['Compare Aurora, Nimbus and Vertex','Find why payment 1036 failed','Prepare report using last month’s data']};}

/* ---------- workflow builder ---------- */
const can=p=>{if(!PERMS[role].includes(p))throw Error(`Role “${role}” lacks permission ${p}.`)};
function plan(i){
  const p=i.params;
  if(i.type==='compare')return[
   {t:'Resolve products',d:()=>p.products.map(id=>PRODUCTS.find(x=>x.id===id).name).join(', ')},
   {t:'Validate permission',d:()=>{can('product:read');return'product:read granted'}},
   {t:'Open compare view',d:()=>{state.view='compare';state.selected=p.products;return'View set to compare'}},
   {t:'Verify state',d:()=>{if(state.view!=='compare'||state.selected.length!==p.products.length)throw Error('State mismatch');return state.selected.length+' products on screen'}}];
  if(i.type==='payment')return[
   {t:'Find payment #'+p.id,d:()=>{const x=PAYMENTS.find(y=>y.id===p.id);if(!x)throw Error('Payment #'+p.id+' does not exist.');return'Found, status '+x.status}},
   {t:'Validate permission',d:()=>{can('payment:read');return'payment:read granted'}},
   {t:'Open payment and read failure reason',d:()=>{const x=PAYMENTS.find(y=>y.id===p.id);if(x.status!=='failed')throw Error('Payment #'+p.id+' did not fail — it succeeded.');state.view='payments';state.payId=p.id;return x.reason[0]}},
   {t:'Verify state',d:()=>{if(state.payId!==p.id)throw Error('State mismatch');return'Payment highlighted'}}];
  if(i.type==='report')return[
   {t:'Resolve period',d:()=>p.month},
   {t:'Validate permission',d:()=>{can('report:generate');if(p.export)can('report:export');return'report:generate'+(p.export?' + export':'')+' granted'}},
   {t:'Aggregate data',d:()=>{const r=PAYMENTS.filter(x=>x.date.startsWith(p.month));if(!r.length)throw Error('No data for '+p.month);
      const ok=r.filter(x=>x.status==='success');
      state.report={month:p.month,rows:r,total:r.length,failed:r.length-ok.length,revenue:ok.reduce((a,x)=>a+x.amount,0),
        by:['UPI','Card','NetBanking'].map(m=>[m,ok.filter(x=>x.method===m).reduce((a,x)=>a+x.amount,0)])};
      state.csv=p.export?'id,date,method,amount,status\n'+r.map(x=>[x.id,x.date,x.method,x.amount,x.status].join(',')).join('\n'):null;
      return r.length+' payments read'}},
   {t:'Open report view',d:()=>{state.view='report';return'View set to report'}},
   {t:'Verify state',d:()=>{if(!state.report||state.view!=='report')throw Error('State mismatch');return'Report is on screen'}}];
}

/* ---------- executor ---------- */
function log(txt,cls=''){hit('audit','ah');audit.unshift({t:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'}),txt,cls,role});
  $('#log').innerHTML=audit.map(a=>`<div><span class="t">${a.t}</span><span>[${a.role}] ${esc(a.txt)}</span></div>`).join('')}
function renderSteps(steps,st,notes){
  $('#steps').className='';
  $('#steps').innerHTML=steps.map((s,k)=>`<div class="step s-${st[k]}"><div class="dot">${st[k]==='ok'?'✓':st[k]==='fail'?'!':''}</div><div>${esc(s.t)}<small>${esc(notes[k]||'')}</small></div></div>`).join('')}
async function run(text){
  if(busy||!text.trim())return;
  busy=true;$('#msg').innerHTML='';$('#gain').textContent='';
  log('Intent received: “'+text.trim()+'”');
  const i=parse(text);
  if(i.ask){
    $('#intent').textContent='needs clarification';$('#steps').className='empty';$('#steps').textContent='Workflow paused.';
    $('#msg').innerHTML=`<div class="banner b-ask">${esc(i.ask)}<div class="chips">${i.opts.map(o=>`<button class="chip" data-q="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`;
    log('Clarification requested: '+i.ask);hit('recover');busy=false;return;}
  $('#intent').textContent=JSON.stringify({goal:i.type,...i.params,role},null,1);
  const steps=plan(i),st=steps.map(()=>'wait'),notes=[];hit('intent','interp','convert','wf','flow');
  renderSteps(steps,st,notes);
  let failed=null;
  for(let k=0;k<steps.length;k++){
    st[k]='run';renderSteps(steps,st,notes);await sleep(380);
    try{notes[k]=steps[k].d();st[k]='ok';log(steps[k].t+' → ok');stepHit(steps[k].t)}
    catch(e){st[k]='fail';notes[k]=e.message;failed=e.message;hit('fail','fh');if(/permission/.test(e.message))hit('perm','pv');log(steps[k].t+' → FAILED: '+e.message);
      for(let j=k+1;j<steps.length;j++)st[j]='skip';renderSteps(steps,st,notes);break;}
    renderSteps(steps,st,notes);
  }
  if(failed){
    let rec='';
    if(/permission/.test(failed))rec=`<div class="chips"><button class="chip" data-role="${role==='viewer'?'analyst':'admin'}">Switch to ${role==='viewer'?'Analyst':'Admin'} and retry</button></div>`;
    else if(/does not exist/.test(failed))rec=`<div class="chips">${PAYMENTS.filter(p=>p.status==='failed').slice(-3).map(p=>`<button class="chip" data-q="Find why payment ${p.id} failed">Try #${p.id}</button>`).join('')}</div>`;
    $('#msg').innerHTML=`<div class="banner b-bad">${esc(failed)} Nothing was changed past this step.${rec}</div>`;
    state.lastText=text;if(rec)hit('recover');
  }else{
    $('#msg').innerHTML='<div class="banner b-ok">Done. State verified.</div>';
    $('#gain').innerHTML=`<span>1 command, ${steps.length} automated steps</span><span>≈ ${MANUAL[i.type]} manual clicks saved</span>`;
    log('Workflow complete');
  }
  busy=false;draw();
}

/* ---------- app views ---------- */
const TABS=[['products','Products'],['payments','Payments'],['report','Report']];
function draw(){
  const group=state.view==='compare'?'products':state.view;
  $('#tabs').innerHTML=TABS.map(([k,l])=>`<button class="tab ${group===k?'on':''}" data-tab="${k}">${l}</button>`).join('');
  let h='';
  if(state.view==='products'){
    h=`<div class="prods">${PRODUCTS.map(p=>`<div class="prod ${state.selected.includes(p.id)?'sel':''}" data-p="${p.id}" tabindex="0"><b>${p.name}</b><span class="price">${inr(p.price)}</span><div class="mono">${p.ram}GB · ${p.storage>=1024?'1TB':p.storage+'GB'}</div></div>`).join('')}</div><p class="empty">Click cards to select by hand, or just ask for a comparison above.</p>`;
  }else if(state.view==='compare'){
    const ps=state.selected.map(id=>PRODUCTS.find(p=>p.id===id));
    const best=(k,low)=>Math[low?'min':'max'](...ps.map(p=>p[k]));
    const row=(l,k,f,low)=>`<tr><th>${l}</th>${ps.map(p=>`<td class="${p[k]===best(k,low)?'best':''}">${f(p[k])}</td>`).join('')}</tr>`;
    h=`<div class="tblw"><table><tr><th></th>${ps.map(p=>`<th>${p.name}</th>`).join('')}</tr>
      ${row('Price','price',inr,true)}${row('Memory','ram',v=>v+' GB')}${row('Storage','storage',v=>v>=1024?'1 TB':v+' GB')}${row('Weight','weight',v=>v+' kg',true)}${row('Battery','battery',v=>v+' h')}</table></div>
      <p class="empty">Green marks the best value in each row.</p>`;
  }else if(state.view==='payments'){
    const x=PAYMENTS.find(p=>p.id===state.payId);
    h=(x&&x.reason?`<div class="banner b-bad" style="margin:0 0 12px"><b>Payment #${x.id} failed: ${x.reason[0]}</b><br>${x.reason[1]}<br><span style="color:var(--ink)">Next step: ${x.reason[2]}</span></div>`:'')+
      `<div class="tblw"><table><tr><th>ID</th><th>Date</th><th>Method</th><th>Amount</th><th>Status</th></tr>${PAYMENTS.slice().reverse().map(p=>`<tr class="${p.id===state.payId?'hl':''}"><td>#${p.id}</td><td>${p.date}</td><td>${p.method}</td><td>${inr(p.amount)}</td><td><span class="pill ${p.status==='failed'?'p-bad':'p-ok'}">${p.status}</span></td></tr>`).join('')}</table></div>`;
  }else{
    const r=state.report;
    h=!r?'<div class="empty">No report yet. Try “Prepare report using last month’s data”.</div>':
     `<div class="kpis"><div class="kpi"><b>${r.total}</b><span>Payments</span></div><div class="kpi"><b>${inr(r.revenue)}</b><span>Revenue</span></div><div class="kpi"><b>${Math.round(r.failed/r.total*100)}%</b><span>Failure rate</span></div></div>
      <div class="tblw"><table><tr><th>Method</th><th>Revenue (${r.month})</th></tr>${r.by.map(([m,v])=>`<tr><td>${m}</td><td>${inr(v)}</td></tr>`).join('')}</table></div>
      ${state.csv?`<button class="btn" id="copy" style="margin-top:12px">Copy CSV</button><pre class="mono" id="csv">${esc(state.csv)}</pre>`:'<p class="empty">Add “export” to your goal to get a CSV (admin only).</p>'}`;
  }
  $('#view').innerHTML=h;
}

/* ---------- wiring ---------- */
const EX=['Compare Aurora, Nimbus and Vertex','Find why payment 1036 failed','Prepare report using last month’s data and export it','Find why payment 1099 failed','Compare these three products'];
$('#ex').innerHTML=EX.map(e=>`<button class="chip" data-q="${esc(e)}">${esc(e)}</button>`).join('');
const go=t=>{$('#q').value=t;run(t)};
$('#go').onclick=()=>run($('#q').value);
$('#q').onkeydown=e=>{if(e.key==='Enter')run($('#q').value)};
$('#role').onchange=e=>{role=e.target.value;log('Role changed to '+role)};
document.addEventListener('click',e=>{
  const q=e.target.closest('[data-q]');if(q)return go(q.dataset.q);
  const r=e.target.closest('[data-role]');if(r){role=r.dataset.role;$('#role').value=role;log('Role changed to '+role);return go(state.lastText)}
  const t=e.target.closest('[data-tab]');if(t){state.view=t.dataset.tab;draw();log('Manual: opened '+t.dataset.tab+' tab');return}
  const p=e.target.closest('[data-p]');if(p){const id=p.dataset.p,a=state.selected;state.selected=a.includes(id)?a.filter(x=>x!==id):[...a,id];draw();return}
  if(e.target.id==='copy'){const c=$('#csv').textContent;(navigator.clipboard?navigator.clipboard.writeText(c):Promise.reject()).then(()=>e.target.textContent='Copied').catch(()=>{const s=getSelection(),g=document.createRange();g.selectNodeContents($('#csv'));s.removeAllRanges();s.addRange(g);e.target.textContent='Selected — press copy'})}
});
draw();renderCaps();
