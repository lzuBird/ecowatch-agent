import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { CASES, fixture } from '../src/sources.mjs';
import { create, execute, review, retry } from '../src/engine.mjs';

const repetitions=5;
const rows=[];
for(const c of CASES){
  for(const mode of ['single','multi']){
    for(let iteration=1;iteration<=repetitions;iteration++){
      const start=performance.now();
      const run=create(c.id,mode);
      await execute(run,undefined,{timeout:45});
      const ms=performance.now()-start;
      const refs=new Map(fixture(c.id).rows.map(r=>[r.site+'/'+r.date,r]));
      const observed=run.report?.signals.filter(s=>s.flag).map(s=>s.site).sort()??null;
      const truth=c.truth?.toSorted()??null;
      const siteCorrect=truth&&observed?['ridge','river','east'].filter(s=>truth.includes(s)===observed.includes(s)).length:null;
      const signals=run.report?.signals??[];
      const citations=signals.flatMap(s=>s.evidence.map((id,i)=>{
        const row=refs.get(id);
        return !!row&&row.site===s.site&&s.evidence.indexOf(id)===i&&
          (i!==0||row.date==='2026-07-15'&&row.mm===s.mm);
      }));
      const recovered=c.recovery?run.state==='review'&&siteCorrect===3&&citations.every(Boolean):null;
      rows.push({case:c.id,mode,iteration,state:run.state,ms,externalCalls:run.externalCalls,apiUsd:0,
        tools:run.events.filter(x=>x.type==='tool.start').length,siteCorrect,citationCorrect:citations.filter(Boolean).length,
        citationTotal:citations.length,recovered,observed,truth,risk:run.report?.level??null,
        events:run.events.map(e=>({type:e.type,actor:e.from,data:e.data}))});
      if(mode==='multi'){
        assert.equal(run.state,c.id==='unavailable'?'failed':truth?'review':'blocked',c.id);
        if(truth){
          assert.deepEqual(observed,truth,c.id);
          assert.equal(citations.length,45);
          assert.ok(citations.every(Boolean),c.id);
          const expectedRisk={cluster:'ELEVATED',wide:'ELEVATED',timeout:'ELEVATED',dispersed:'WATCH'}[c.id]??(truth.length?'WATCH':'LOW');
          assert.equal(run.report.level,expectedRisk,c.id);
        }
        if(c.recovery)assert.equal(recovered,true,c.id);
      }
    }
  }
}

const paused=create('bad-analysis');
let checkpoint;
await execute(paused,r=>{checkpoint=JSON.stringify(r);},{afterStep:r=>r.state==='verification'});
const restored=JSON.parse(checkpoint);
assert.equal(restored.state,'verification');
assert.equal(restored.attempts.data,1);
// Simulate a browser process stopping after dispatch and before the next checkpoint.
restored.inflight='verification';
await execute(restored);
assert.equal(restored.attempts.data,1);
assert.equal(restored.attempts.analysis,2);
assert.equal(restored.evidence.rejected.length,1);
assert.equal(restored.events.filter(e=>e.type==='checkpoint.recovered').length,1);
assert.equal(restored.state,'review');
assert.throws(()=>review(restored,true,' '),/review note/);
review(restored,true,'Benchmark reviewer confirmed scenario evidence.');
assert.equal(restored.state,'approved');
assert.throws(()=>review(restored,false,'second disposition'),/No report/);
const rejected=create('quiet');
await execute(rejected);
review(rejected,false,'Benchmark reviewer declined release.');
assert.equal(rejected.state,'rejected');
const failed=create('unavailable');
await execute(failed);
for(let i=0;i<3;i++){retry(failed);await execute(failed);}
assert.throws(()=>retry(failed),/unavailable/);

const aggregate=Object.fromEntries(['single','multi'].map(mode=>{
  const sample=rows.filter(r=>r.mode===mode);
  const latency=sample.map(x=>x.ms).sort((a,b)=>a-b);
  const sum=key=>sample.reduce((n,r)=>n+(r[key]??0),0);
  return [mode,{runs:sample.length,reports:sample.filter(r=>r.state==='review').length,
    labelledTasks:sample.filter(r=>r.truth!==null).length,scoredTasks:sample.filter(r=>r.siteCorrect!==null).length,
    siteCorrect:sum('siteCorrect'),siteTotal:sample.filter(r=>r.siteCorrect!==null).length*3,
    citationCorrect:sum('citationCorrect'),citationTotal:sum('citationTotal'),recoveryCorrect:sample.filter(r=>r.recovered).length,
    recoveryTotal:sample.filter(r=>r.recovered!==null).length,medianMs:latency[Math.ceil(latency.length*.5)-1],
    p95Ms:latency[Math.ceil(latency.length*.95)-1],externalCalls:sum('externalCalls'),apiUsd:sum('apiUsd')}];
}));
const results={recorded:new Date().toISOString(),node:process.version,platform:process.platform,repetitions,
  fixtureToolTimeoutMs:45,aggregate,checkpointReviewAndRetry:'passed',rows};
await writeFile(process.argv[2]??new URL('../docs/benchmark-results.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(aggregate,null,2));
