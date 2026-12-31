import { Fault } from './sources.mjs';

const dayMs=86400000;
export const PLAN_TOOLS=['archive.acquire','precipitation.screen','spatial.adjacency','verify.independent','decision.review'];
const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
export function calendar(start,end){
  const parse=v=>{
    if(typeof v!=='string'||!dayPattern.test(v))throw new Fault('Dates must use YYYY-MM-DD.');
    const t=new Date(v+'T00:00:00Z');
    if(!Number.isFinite(+t)||t.toISOString().slice(0,10)!==v)throw new Fault('Invalid calendar date.');
    return +t;
  };
  const first=parse(start), last=parse(end);
  const days=(last-first)/dayMs+1;
  if(days<5||days>31||first<Date.UTC(1940,0,1)||last>Date.now())throw new Fault('Choose 5–31 consecutive historical days since 1940.');
  return Array.from({length:days},(_,i)=>new Date(first+i*dayMs).toISOString().slice(0,10));
}

export function scope(task) {
  if(typeof task!=='string'||!task.trim()||task.length>900)throw new Fault('Enter a task between 1 and 900 characters.');
  const dates=[...task.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].map(m=>m[0]);
  const points=[...task.matchAll(/(?<![\d.])(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)(?![\d.])/g)]
    .map(m=>[Number(m[1]),Number(m[2])]);
  if(dates.length!==2||points.length<1||points.length>5)throw new Fault('Specify two ISO dates and one to five latitude,longitude pairs.');
  if(points.some(([lat,lon])=>Math.abs(lat)>90||Math.abs(lon)>180)||new Set(points.map(p=>p.join(','))).size!==points.length)
    throw new Fault('Coordinates must be valid and unique.');
  const days=calendar(...dates);
  return {start:dates[0],end:dates[1],days,stations:Object.fromEntries(points.map((p,i)=>['site-'+(i+1),p]))};
}

function selectedTools(spatial){
  return PLAN_TOOLS.filter(tool=>spatial||tool!=='spatial.adjacency');
}
export const proposalSchema={
  type:'object', additionalProperties:false,
  properties:{
    profile:{type:'string',enum:['statistical','spatial']},
    thresholdMm:{type:'number'}
  },
  required:['profile','thresholdMm']
};
export function checkPlan(raw,study){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==4||
    !['precipitation-screen','spatial-screen'].includes(raw.objective)||
    !Number.isFinite(raw.thresholdMm)||raw.thresholdMm<1||raw.thresholdMm>500||
    typeof raw.summary!=='string'||!raw.summary.trim()||raw.summary.length>230||
    !Array.isArray(raw.tools)||JSON.stringify(raw.tools)!==JSON.stringify(selectedTools(raw.objective==='spatial-screen'))||
    raw.objective==='spatial-screen'&&Object.keys(study.stations).length<2)throw new Fault('Planner response failed the tool and policy contract.');
  return {objective:raw.objective,tools:[...raw.tools],thresholdMm:raw.thresholdMm,summary:raw.summary.trim()};
}
export function taskThreshold(task) {
  const match=task.match(/(?:threshold|limit|阈值)\s*(?:of|[:=为])?\s*(\d+(?:\.\d+)?)\s*mm/i);
  return match?Number(match[1]):45;
}

export function compileProposal(proposal,study,task){
  if(!proposal||typeof proposal!=='object'||Object.keys(proposal).length!==2||
    !['statistical','spatial'].includes(proposal.profile)||!Number.isFinite(proposal.thresholdMm)||
    proposal.thresholdMm<1||proposal.thresholdMm>500)throw new Fault('Planner proposal failed the profile contract.');
  const spatial=proposal.profile==='spatial';
  return checkPlan({objective:spatial?'spatial-screen':'precipitation-screen',tools:selectedTools(spatial),
    thresholdMm:taskThreshold(task),summary:spatial?'Screen precipitation and test adjacency among flags.':'Screen precipitation per site.'},study);
}
export function rulePlan(task,study=scope(task)){
  const spatial=Object.keys(study.stations).length>1&&/cluster|adjacen|nearby|spatial|compare|相邻|空间|聚集|对比/i.test(task);
  return checkPlan({objective:spatial?'spatial-screen':'precipitation-screen',tools:selectedTools(spatial),
    thresholdMm:taskThreshold(task),
    summary:spatial?'Screen site exceedances and evaluate proximity between flagged sites.':'Screen latest-day exceedances against site histories.'},study);
}
