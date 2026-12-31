import { acquire, Fault, CASES } from './sources.mjs';
import { normalize, analyze, verify, decide } from './agents.mjs';
import { scope, rulePlan, compileProposal } from './plan.mjs';

export const STEPS = ['planning','data','analysis','verification','decision','review'];
const terminal = ['approved','rejected','blocked','failed'];
const targets = {
  planning:'Planning Agent',data:'Data Agent', analysis:'Analysis Agent', verification:'Verification Agent', decision:'Decision Agent'
};
const now = ()=>new Date().toISOString();

export function create(id, mode='multi') {
  if (id!=='live'&&!CASES.some(c=>c.id===id)) throw new Error('Unknown scenario');
  if (!['multi','single'].includes(mode)) throw new Error('Unknown workflow');
  return {
    version:1, id:crypto.randomUUID(), scenario:id, mode, created:now(), state:'data',
    attempts:{data:0,analysis:0}, manualRetries:0, externalCalls:0, events:[], evidence:{}
  };
}

export function createTask(task, mode='multi', planner='rules') {
  const study=scope(task);
  if(!['rules','llm'].includes(planner)||planner==='llm'&&mode!=='multi')throw new Fault('Model planning requires multi-agent mode.');
  const run=create('live',mode);
  return {...run,scenario:'custom',state:'planning',task,study,planner};
}

function emit(run, save, from,to,type,data={}) {
  const seq=run.events.length+1;
  run.events.push({version:1, runId:run.id, id:run.id+':'+seq, seq, time:now(), from,to,type,data});
  save(run);
}

async function tool(agent, name, invoke, log, timeout) {
  const start=performance.now();
  const abort=new AbortController();
  let timer;
  log(agent,'tool.start',{name});
  try {
    const value=await Promise.race([
      new Promise((_,reject)=>{
        timer=setTimeout(()=>{
          const fault=new Fault('Tool deadline exceeded: '+name,true);
          abort.abort(fault);
          reject(fault);
        },timeout);
      }),
      Promise.resolve().then(()=>invoke(abort.signal))
    ]);
    log(agent,'tool.ok',{name,ms:performance.now()-start});
    return value;
  } catch (error) {
    log(agent,'tool.error',{name,ms:performance.now()-start,message:error.message});
    throw error;
  } finally {
    clearTimeout(timer);
    abort.abort();
  }
}

export async function execute(run, save=()=>{}, {timeout=['live','custom'].includes(run.scenario)?10000:1500, afterStep,planner,benchmarkFault}={}) {
  const orchestrator=run.mode==='multi'?'Orchestrator Agent':'Single Agent';
  const actor=step=>run.mode==='multi'?targets[step]:'Single Agent';
  const log=(from,type,data)=>emit(run,save,from,orchestrator,type,data);
  const call=(step,name,fn)=>tool(actor(step),name,fn,log,timeout);
  if (!run.events.length) log(orchestrator,'task.plan',{stages:STEPS.filter(x=>(x!=='planning'||run.task)&&(x!=='verification'||run.mode==='multi'))});
  if (run.inflight) {
    log(orchestrator,'checkpoint.recovered',{step:run.inflight});
    run.inflight=null;
    save(run);
  }
  while (![...terminal,'review'].includes(run.state)) {
    const step=run.state;
    run.inflight=step;
    emit(run,save,orchestrator,actor(step),'task.dispatch',{step,artifacts:Object.keys(run.evidence)});
    try {
      switch(step) {
        case 'planning': {
          if(run.planner==='llm'&&planner&&!run.modelRequested){
            run.modelRequested=true;
            save(run);
            try {
              const result=await tool(actor(step),'model.generate-plan',signal=>planner(run.task,signal),log,45000);
              const plan=compileProposal(result.proposal,run.study,run.task);
              const thresholdGrounded=plan.thresholdMm!==result.proposal.thresholdMm;
              run.plan={...plan,origin:'llm',proposal:result.proposal,thresholdGrounded,telemetry:result.telemetry};
            } catch(error) {
              run.plan={...rulePlan(run.task,run.study),origin:'rules-fallback',cause:error.message,telemetry:error.telemetry??null};
            }
          } else {
            run.plan={...rulePlan(run.task,run.study),origin:run.planner==='llm'?'rules-fallback':'rules',
              ...(run.planner==='llm'?{cause:run.modelRequested?'Model attempt already consumed before restart.':'Model endpoint unavailable.'}:{})};
          }
          log(actor(step),'planner.selected',{plan:run.plan,study:run.study});
          run.state='data';
          break;
        }
        case 'data': {
          const attempt=run.attempts.data+1;
          const source=await call(step,'source.acquire',signal=>acquire({
            id:run.scenario,attempt,signal,study:run.study,external:()=>{run.externalCalls++;save(run);}
          }));
          const panel=await call(step,'panel.normalize',()=>normalize(source));
          run.attempts.data=attempt;
          delete run.error;
          run.evidence.source=source;
          run.evidence.panel=panel;
          run.state='analysis';
          break;
        }
        case 'analysis': {
          const assessment=await call(step,run.plan?.objective==='precipitation-screen'?'statistical-screen':'spatial-and-statistical-screen',
            ()=>analyze(run.evidence.panel,run.plan));
          const attempt=++run.attempts.analysis;
          if (attempt===1 && run.scenario==='bad-analysis') {
            assessment.signals[0].flag=!assessment.signals[0].flag;
            log(actor(step),'fixture.injection',{type:'boolean corruption',site:assessment.signals[0].site});
          }
          if (attempt===1 && run.scenario==='reference') {
            assessment.signals[1].evidence[0]='unresolvable';
            log(actor(step),'fixture.injection',{type:'dangling citation',site:assessment.signals[1].site});
          }
          if(attempt===1&&benchmarkFault==='analysis-citation'){
            assessment.signals[0].evidence[0]='unresolvable';
            log(actor(step),'benchmark.injection',{type:'dangling citation after acquisition'});
          }
          run.evidence.assessment=assessment;
          run.state=run.mode==='multi'?'verification':'decision';
          break;
        }
        case 'verification': {
          const check=await call(step,'independent-reconstruction',()=>verify(run.evidence.source,run.evidence.panel,run.evidence.assessment,run.plan));
          (run.evidence.verifications??=[]).push(check);
          if (!check.ok) {
            (run.evidence.rejected??=[]).push(run.evidence.assessment);
            delete run.evidence.assessment;
            run.state=run.attempts.analysis<2?'analysis':'blocked';
          } else run.state='decision';
          break;
        }
        case 'decision':
          run.report=await call(step,'evidence-bound-policy',()=>decide(run.evidence.panel,run.evidence.assessment,run.evidence.verifications?.at(-1),run.plan));
          if(run.plan)run.report.planOrigin=run.plan.origin;
          run.state='review';
          break;
        default: throw new Error('Unknown checkpoint state');
      }
      run.inflight=null;
      log(actor(step),'task.result',{step,next:run.state,artifacts:Object.keys(run.evidence),
        ...(step==='verification'?{...run.evidence.verifications.at(-1)}:{})});
    } catch (error) {
      run.inflight=null;
      run.error=error.message;
      if (step==='data') run.attempts.data++;
      const retry=run.mode==='multi'&&step==='data'&&error.retryable&&run.attempts.data<2;
      run.state=retry?'data':error instanceof Fault && !error.retryable?'blocked':'failed';
      log(actor(step),retry?'task.retry':'task.stopped',{step,message:error.message,next:run.state});
    }
    if (afterStep && await afterStep(run)) return run;
  }
  return run;
}

export function review(run, approved, note, save=()=>{}) {
  if (run.state!=='review' || !run.report) throw new Error('No report awaiting review');
  if (!note.trim() || note.length>800) throw new Error('Enter a 1–800 character review note.');
  run.state=approved?'approved':'rejected';
  run.review={decision:run.state,note:note.trim(),time:now()};
  emit(run,save,'Human reviewer',run.mode==='multi'?'Orchestrator Agent':'Single Agent','review.recorded',run.review);
}

export function retry(run, save=()=>{}) {
  if (run.state!=='failed'||run.manualRetries>=3) throw new Error('Retry is unavailable');
  run.manualRetries++;
  run.state='data';
  run.attempts={data:0,analysis:0};
  run.evidence={};
  delete run.error;
  emit(run,save,'Human reviewer','Orchestrator Agent','retry.requested',{count:run.manualRetries});
}
