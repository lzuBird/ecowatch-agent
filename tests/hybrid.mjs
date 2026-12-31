import { writeFile } from 'node:fs/promises';
import { createTask,execute } from '../src/engine.mjs';
import { available,generatePlan } from '../src/model-server.mjs';

const cases=[
  {id:'individual',prompt:'Screen daily rainfall at 30.32,120.08 from 2026-07-01 to 2026-07-15. Use a threshold of 40 mm.',
    objective:'precipitation-screen',threshold:40},
  {id:'compare',prompt:'Compare nearby rainfall exceedances at 30.32,120.08 and 30.28,120.13 from 2026-07-01 to 2026-07-15.',
    objective:'spatial-screen',threshold:45},
  {id:'recover',prompt:'Check spatial clustering of rainfall exceedances at 30.32,120.08 and 30.28,120.13 from 2026-07-01 to 2026-07-15.',
    objective:'spatial-screen',threshold:45,fault:'analysis-citation'},
  {id:'semantic',prompt:'Do the flagged sites form a connected group at 30.32,120.08 and 30.28,120.13 from 2026-07-01 to 2026-07-10?',
    objective:'spatial-screen',threshold:45}
];
const rows=[];
for(const mode of ['single','deterministic','llm'])for(const c of cases){
  if(mode==='llm'&&!available()){rows.push({mode,case:c.id,state:'not-run',reason:'No real provider was configured'});continue;}
  const start=performance.now();
  const run=createTask(c.prompt,mode==='single'?'single':'multi',mode==='llm'?'llm':'rules');
  await execute(run,undefined,{planner:mode==='llm'?generatePlan:undefined,benchmarkFault:c.fault});
  const ms=performance.now()-start;
  const byId=new Map((run.evidence.source?.rows??[]).map(r=>[r.site+'/'+r.date,r]));
  const cited=(run.report?.signals??[]).flatMap(s=>s.evidence.map((id,i)=>{
    const row=byId.get(id);
    return !!row&&row.site===s.site&&s.evidence.indexOf(id)===i&&
      (i!==0||row.date===run.study.end&&row.mm===s.mm);
  }));
  rows.push({mode,case:c.id,state:run.state,origin:run.plan?.origin??null,
    planValid:!!run.plan&&(mode!=='llm'||run.plan.origin==='llm'),
    intentMatch:run.plan?.objective===c.objective&&run.plan?.thresholdMm===c.threshold,
    plan:run.plan??null,citations:cited.length,citationsCorrect:cited.filter(Boolean).length,
    fault:c.fault??null,recovered:c.fault?run.state==='review'&&cited.length>0&&cited.every(Boolean):null,
    weatherRequests:run.externalCalls,model:run.plan?.telemetry??null,ms,
    eventTypes:run.events.map(e=>e.type),error:run.error??null});
}
const aggregate=Object.fromEntries(['single','deterministic','llm'].map(mode=>{
  const group=rows.filter(r=>r.mode===mode), attempted=group.filter(r=>r.state!=='not-run');
  const sum=k=>attempted.reduce((total,r)=>total+(r[k]??0),0);
  const usage=attempted.filter(r=>r.model?.attempted);
  return [mode,{attempted:attempted.length,plannedCases:group.length,reports:attempted.filter(r=>r.state==='review').length,
    valid:sum('planValid'),intentMatch:sum('intentMatch'),citations:sum('citations'),citationsCorrect:sum('citationsCorrect'),
    recoveryScenarios:attempted.filter(r=>r.fault).length,recovered:sum('recovered'),
    averageMs:attempted.length?sum('ms')/attempted.length:null,
    modelCalls:usage.length,modelInputTokens:usage.reduce((n,r)=>n+(r.model.promptTokens??0),0),
    modelOutputTokens:usage.reduce((n,r)=>n+(r.model.completionTokens??0),0),
    apiUsd:usage.some(r=>r.model.costUsd===null)||!attempted.length?null:usage.reduce((n,r)=>n+r.model.costUsd,0),
    weatherRequests:sum('weatherRequests')}];
}));
const results={utc:new Date().toISOString(),caseDefinitions:cases,aggregate,rows};
await writeFile(process.argv[2]??new URL('../docs/hybrid-results.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(aggregate,null,2));
