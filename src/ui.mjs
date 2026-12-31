import { CASES } from './sources.mjs';
import { STEPS, create, createTask, execute, retry, review } from './engine.mjs';

const $=id=>document.getElementById(id);
const key='ecowatch-agent.checkpoint.v1';
let run, busy=false;
const stageNames={planning:'Planning',data:'Data',analysis:'Analysis',verification:'Verification',decision:'Decision',review:'Human review'};
function make(tag,text) {
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
}
function list(title,content) {
  const detail=make('details');
  detail.append(make('summary',title),content);
  return detail;
}
function table(headers,rows) {
  const root=make('table'), head=root.createTHead().insertRow();
  headers.forEach(text=>head.append(make('th',text)));
  const body=root.createTBody();
  rows.forEach(values=>{const row=body.insertRow();values.forEach(text=>row.append(make('td',text)));});
  return root;
}
const sourceLink=(url,label)=>{const a=make('a',label);a.href=url;a.rel='noopener noreferrer';return a;};
function notice(text,isError=false) {
  $('status').textContent=text;
  $('status').dataset.error=isError;
}
function load() {
  const raw=localStorage.getItem(key);
  if(!raw)return null;
  const value=JSON.parse(raw);
  if(value.version!==1||typeof value.id!=='string'||!Array.isArray(value.events)||!value.evidence||
    ![...STEPS,'approved','rejected','failed','blocked'].includes(value.state)) throw Error('Checkpoint format is invalid');
  return value;
}
function save(value) {
  localStorage.setItem(key,JSON.stringify(value));
  render();
}
function render() {
  const state=run?.state??'idle';
  $('state').textContent=state.toUpperCase();
  $('run-id').textContent=run ? run.scenario+' · '+run.id.slice(0,8)+' · '+run.externalCalls+' external requests':'Awaiting a run';
  const graph=STEPS.filter(step=>step!=='planning'||run?.task).map(step=>{
    const isSingle=step==='verification'&&run?.mode==='single';
    const finished=run?.events.some(e=>e.type==='task.result'&&e.data.step===step)||
      (step==='review'&&['approved','rejected'].includes(state));
    const item=make('li',stageNames[step]);
    item.dataset.state=isSingle?'skipped':state===step?'current':finished?'done':'waiting';
    item.append(make('small',item.dataset.state));
    return item;
  });
  $('graph').replaceChildren(...graph);
  const messages=(run?.events??[]).toReversed().map(e=>{
    const item=make('li');
    item.append(make('b','#'+e.seq+' '+e.type),
      make('small',e.time.slice(11,23)+' UTC · '+e.from+' → '+e.to),
      make('div',JSON.stringify(e.data)));
    return item;
  });
  $('events').replaceChildren(...messages);
  $('resume').hidden=busy||!['planning','data','analysis','verification','decision'].includes(state);
  $('retry').hidden=busy||state!=='failed'||run?.manualRetries>=3;
  $('review').hidden=busy||state!=='review';
  $('export').disabled=!run;
  for(const id of ['run','demo','mode','scenario','task'])$(id).disabled=busy;
  const custom=$('scenario').value==='custom';
  $('task-box').hidden=!custom;
  $('mode').querySelector('[value=llm]').disabled=!custom;
  $('demo').disabled=busy||$('mode').value==='single';
  $('planning-card').hidden=!run?.task;
  $('plan').replaceChildren();
  if(run?.task){
    $('plan').append(make('p',run.task));
    if(run.plan)$('plan').append(make('b',run.plan.origin),make('p',run.plan.summary),
      ...(run.plan.cause?[make('p',run.plan.cause)]:[]),
      ...(run.plan.thresholdGrounded?[make('p','The threshold was grounded in the task or default policy. The model proposal is retained below.')]:[]),
      list('Structured plan and model usage',make('pre',JSON.stringify(run.plan,null,2))));
  }
  const report=run?.report, data=run?.evidence.panel;
  const pane=$('report');
  pane.replaceChildren();
  if(report) {
    pane.append(make('h3',report.level+' · '+report.verification),make('p',report.rationale),
      make('p',report.recommendation),make('p',report.uncertainty.join(' ')),
      table(['Site','Latest mm','Median mm','Robust z','Flag'],report.signals.map(s=>[s.site,s.mm,s.median,s.robustZ,s.flag?'Yes':'No'])));
    if(run.review)pane.append(make('p','Reviewer '+run.review.decision+': '+run.review.note));
  } else pane.append(make('p',run?.error||'Findings appear after the workflow reaches review.'));
  const evidence=$('evidence');
  evidence.replaceChildren();
  if(data) {
    evidence.append(make('p',data.id+' · '+data.kind+' · '+data.rows.length+' observations · '+data.duplicates+' duplicate(s) removed'));
    if(data.kind==='reanalysis'){
      const links=make('ul');
      Object.entries(data.siteReferences??Object.fromEntries(data.references.map((url,i)=>[i+1,url])))
        .sort(([a],[b])=>a.localeCompare(b)).forEach(([site,url])=>{const item=make('li');item.append(sourceLink(url,'Open-Meteo · '+site));links.append(item);});
      evidence.append(links,sourceLink('https://open-meteo.com/en/license','Weather data by Open-Meteo (CC BY 4.0)'));
    }
    evidence.append(list('Canonical observations',table(['Record ID','Precipitation (mm)'],data.rows.map(r=>[r.id,r.mm]))));
    if(run.study)evidence.append(list('Study coordinates and dates',make('pre',JSON.stringify(run.study,null,2))));
  }
  if(run?.evidence.assessment)evidence.append(list('Analysis citations and spatial graph',make('pre',JSON.stringify(run.evidence.assessment,null,2))));
  if(run?.evidence.verifications)evidence.append(list('Verification checks and reroutes',make('pre',JSON.stringify(run.evidence.verifications,null,2))));
}

async function requestPlan(task,signal) {
  if(location.hostname.endsWith('.github.io'))throw Error('The static Pages deployment has no model server.');
  const response=await fetch('./api/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task}),signal});
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('The deployment has no model endpoint.');
  const data=await response.json();
  if(!response.ok)throw Object.assign(Error(data.error||'Planner request failed.'),{telemetry:data.telemetry});
  return data;
}
const canLock=!!navigator.locks;
async function action(operation) {
  if(busy)return;
  busy=true;
  render();
  try {
    const perform=async lock=>{
      if(canLock&&!lock)throw Error('This browser has an active task in another tab.');
      run=load();
      await operation();
    };
    if(canLock) await navigator.locks.request(key,{ifAvailable:true},perform);
    else await perform(null);
    notice('Task '+run.state+' · '+(canLock?'checkpoint saved in this browser':'checkpoint saved; use one tab on this origin'));
  } catch(e){notice(e.message,true);}
  finally{busy=false;render();}
}
function launch(pause=false) {
  action(async ()=>{
    const mode=$('mode').value;
    run=$('scenario').value==='custom'?createTask($('task').value,mode==='llm'?'multi':mode,mode==='llm'?'llm':'rules'):create($('scenario').value,mode);
    save(run);
    notice('Running '+run.scenario+'…');
    await execute(run,save,{planner:requestPlan,afterStep:async value=>{
      await new Promise(resolve=>setTimeout(resolve,120));
      return pause&&value.state==='verification';
    }});
  });
}

CASES.forEach(c=>{const option=make('option',c.label+' · synthetic');option.value=c.id;$('scenario').append(option);});
const live=make('option','Hangzhou precipitation · Open-Meteo archive');
live.value='live';
$('scenario').append(live);
const custom=make('option','Custom task · historical reanalysis');
custom.value='custom';
$('scenario').append(custom);
$('scenario').value='bad-analysis';
$('mode').addEventListener('change',render);
$('scenario').addEventListener('change',()=>{if($('scenario').value!=='custom'&&$('mode').value==='llm')$('mode').value='multi';render();});
$('run').onclick=()=>launch();
$('demo').onclick=()=>launch(true);
$('resume').onclick=()=>action(()=>execute(run,save,{planner:requestPlan}));
$('retry').onclick=()=>action(()=>{retry(run,save);return execute(run,save,{planner:requestPlan});});
$('review').onsubmit=e=>{
  e.preventDefault();
  const note=$('note').value, approved=e.submitter?.value==='approve';
  action(()=>{review(run,approved,note,save);$('note').value='';});
};
$('export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(run,null,2)],{type:'application/json'}));
  const a=make('a');
  a.href=url;a.download='ecowatch-'+run.id+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.addEventListener('storage',e=>{if(e.key===key&&!busy){try{run=load();render();}catch(error){notice(error.message,true);}}});
try {
  run=load();
  if(run){$('scenario').value=run.scenario;$('mode').value=run.planner==='llm'?'llm':run.mode;if(run.task)$('task').value=run.task;notice('Restored '+run.state+' checkpoint from this browser.');}
} catch(error){notice(error.message,true);}
render();
