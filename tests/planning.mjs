import assert from 'node:assert/strict';
import { calendar,scope,rulePlan,checkPlan,compileProposal } from '../src/plan.mjs';
import { createTask,execute } from '../src/engine.mjs';
import { analyze,normalize,verify } from '../src/agents.mjs';

const task='Compare stations 30.32,120.08 and 30.28,120.13 from 2026-07-01 to 2026-07-05, threshold of 40 mm.';
const study=scope(task), plan=rulePlan(task,study);
assert.equal(plan.objective,'spatial-screen');
assert.equal(plan.thresholdMm,40);
assert.equal(rulePlan(task.replace('Compare','Screen')).objective,'precipitation-screen');
assert.throws(()=>scope(task.replace('30.32','93.32')),/valid and unique/);
assert.throws(()=>scope(task.replace('30.32,120.08','30.28,120.13')),/valid and unique/);
assert.throws(()=>calendar('2026-02-30','2026-03-05'),/calendar/);
assert.throws(()=>calendar('2026-07-01','2026-08-15'),/consecutive/);
assert.throws(()=>checkPlan({...plan,tools:plan.tools.filter(x=>x!=='verify.independent')},study),/contract/);
assert.throws(()=>checkPlan({...plan,tools:['filesystem.read',...plan.tools]},study),/contract/);
assert.throws(()=>checkPlan({...plan,thresholdMm:Infinity},study),/contract/);
assert.throws(()=>checkPlan({...plan,url:'https://example.test'},study),/contract/);
assert.deepEqual(compileProposal({profile:'spatial',thresholdMm:40},study,task).tools,plan.tools);
assert.equal(compileProposal({profile:'spatial',thresholdMm:30.32},study,task).thresholdMm,40);
assert.equal(compileProposal({profile:'spatial',thresholdMm:30.32},study,task.replace('threshold of 40 mm.','')).thresholdMm,45);
assert.throws(()=>compileProposal({profile:'filesystem',thresholdMm:40},study,task),/contract/);
assert.throws(()=>compileProposal({profile:'spatial',thresholdMm:40},scope(task.replace(' and 30.28,120.13','')),task),/contract/);
assert.throws(()=>createTask(task,'single','llm'),/requires multi-agent/);
for(const end of ['2026-07-05','2026-07-06','2026-07-31']){
  const window=scope(task.replace('2026-07-05',end));
  const sample={kind:'synthetic',id:'multi-date-precision',references:['explicitly synthetic fixture'],study:window,
    rows:Object.keys(window.stations).flatMap(site=>window.days.map((date,i)=>({site,date,mm:[0.1,0.2,50,99][i%4]})))};
  const panel=normalize(sample);
  const result=analyze(panel,plan);
  assert.equal(verify(sample,panel,result,plan).ok,true);
  result.signals[0].evidence.reverse();
  assert.equal(verify(sample,panel,result,plan).ok,false);
}
const offline=createTask(task,'multi','llm');
await execute(offline,undefined,{afterStep:run=>run.state==='data'});
assert.equal(offline.plan.origin,'rules-fallback');
assert.equal(offline.externalCalls,0);
assert.equal(offline.events.filter(e=>e.data.name==='model.generate-plan').length,0);
const restarted=createTask(task,'multi','llm');
restarted.modelRequested=true;
await execute(restarted,undefined,{afterStep:run=>run.state==='data'});
assert.match(restarted.plan.cause,/already consumed/);
console.log('Planning contracts passed: geographic bounds, date and tool allowlists, dynamic windows, citation ordering, honest fallback and model budget after reload.');
