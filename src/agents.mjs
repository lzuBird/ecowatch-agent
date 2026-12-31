import { STATIONS, DAYS, dateAt, Fault } from './sources.mjs';

export const THRESHOLD = 45;
export const policy = {thresholdMm:THRESHOLD, adjacentKm:8, version:'precip-screen/1'};
const defaultStudy={stations:STATIONS,days:Array.from({length:DAYS},(_,i)=>dateAt(i))};
const policyFor=plan=>({...policy,thresholdMm:plan?.thresholdMm??THRESHOLD,spatial:plan?.objective!=='precipitation-screen'});
const rowId = (site,date) => site+'/'+date;
const round = n=>Math.round(n*1000)/1000;
// The wire format is rounded to 0.001. Tolerance is only for binary representation noise.
const sameMetric = (wire, calculated) => Number.isFinite(wire) && Number.isFinite(calculated) &&
  Math.abs(wire-round(calculated)) <= Number.EPSILON*8*Math.max(1,Math.abs(wire),Math.abs(calculated));
const median = seq => {
  const sorted = [...seq].sort((a,b)=>a-b);
  const mid = Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;
};

export function normalize(source) {
  if (!source.references?.length) throw new Fault('Missing provenance');
  const study=source.study??defaultStudy, days=new Set(study.days), count=Object.keys(study.stations).length*days.size;
  const byId = new Map();
  let duplicates = 0;
  for (const row of source.rows) {
    if (!Object.hasOwn(study.stations,row.site) || !Number.isFinite(row.mm) || row.mm<0 || row.mm>2000 ||
        !days.has(row.date)) throw new Fault('Invalid observation');
    const id = rowId(row.site,row.date);
    if (byId.has(id)) {
      if (byId.get(id).mm!==row.mm) throw new Fault('Conflicting observation '+id);
      duplicates++;
    } else byId.set(id,{...row,id});
  }
  if (byId.size!==count) throw new Fault('Incomplete panel: '+byId.size+'/'+count);
  return {id:source.id,kind:source.kind,references:source.references,siteReferences:source.siteReferences,duplicates,study,
    rows:[...byId.values()].sort((a,b)=>a.id.localeCompare(b.id))};
}

function distance(a,b,stations) {
  const rad = n=>n*Math.PI/180;
  const [lat1,lon1]=stations[a].map(rad), [lat2,lon2]=stations[b].map(rad);
  const h=Math.sin((lat2-lat1)/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin((lon2-lon1)/2)**2;
  return 6371*2*Math.asin(Math.sqrt(h));
}

export function analyze(data,plan) {
  const {stations}=data.study??defaultStudy, active=policyFor(plan);
  const signals = Object.keys(stations).map(site=>{
    const samples=data.rows.filter(r=>r.site===site);
    const baseline=samples.slice(0,-1), latest=samples.at(-1);
    const center=median(baseline.map(r=>r.mm));
    const mad=median(baseline.map(r=>Math.abs(r.mm-center)));
    return {site,mm:latest.mm,median:round(center),mad:round(mad),robustZ:round((latest.mm-center)/Math.max(1,mad*1.4826)),
      flag:latest.mm>=active.thresholdMm, evidence:[latest.id,...baseline.map(r=>r.id)]};
  });
  const flagged=signals.filter(x=>x.flag), edges=[];
  if(active.spatial)flagged.forEach((a,i)=>flagged.slice(i+1).forEach(b=>{
    const km=distance(a.site,b.site,stations);
    if (km<=active.adjacentKm) edges.push({from:a.site,to:b.site,km:round(km)});
  }));
  return {signals,edges};
}

// Verification reconstructs the keyed panel and expected statistics from raw input.
export function verify(source,data,assessment,plan) {
  const study=source.study??defaultStudy, sites=Object.keys(study.stations), active=policyFor(plan);
  const raw=new Map();
  const problems=[];
  for (const row of source.rows) {
    const key=rowId(row.site,row.date);
    if (raw.has(key)&&raw.get(key)!==row.mm) problems.push('Raw conflict '+key);
    raw.set(key,row.mm);
  }
  if (data.id!==source.id || data.kind!==source.kind || !source.references?.length ||
      JSON.stringify(data.references)!==JSON.stringify(source.references)||
      JSON.stringify(data.siteReferences)!==JSON.stringify(source.siteReferences)||
      JSON.stringify(data.study??defaultStudy)!==JSON.stringify(study)) problems.push('Provenance mismatch');
  if (data.rows.length!==study.days.length*sites.length || raw.size!==data.rows.length ||
      new Set(data.rows.map(row=>row.id)).size!==raw.size ||
      data.rows.some(row=>raw.get(row.id)!==row.mm)) problems.push('Canonical panel differs from source');
  const flagged=[];
  for (const site of sites) {
    const matches=assessment.signals.filter(s=>s.site===site);
    const s=matches[0], ids=study.days.map(date=>rowId(site,date));
    if (matches.length!==1 || !ids.every(id=>raw.has(id))) { problems.push('Incomplete site record '+site); continue; }
    const values=ids.map(id=>raw.get(id)), latest=values.pop();
    const mid=series=>{
      const ordered=series.toSorted((a,b)=>a-b), middle=Math.floor(ordered.length/2);
      return ordered.length%2?ordered[middle]:(ordered[middle-1]+ordered[middle])/2;
    };
    const center=mid(values), deviation=mid(values.map(v=>Math.abs(v-center)));
    const expectedZ=round((latest-center)/Math.max(1,1.4826*deviation));
    if (latest>=active.thresholdMm) flagged.push(site);
    if (s.mm!==latest || s.flag!==(latest>=active.thresholdMm) || !sameMetric(s.median,center) || !sameMetric(s.mad,deviation) ||
        !sameMetric(s.robustZ,expectedZ) || !Array.isArray(s.evidence) || s.evidence.length!==ids.length || new Set(s.evidence).size!==ids.length ||
        s.evidence[0]!==ids.at(-1)||!ids.every(id=>s.evidence.includes(id))) problems.push('Signal or citation mismatch at '+site);
  }
  // Independent great-circle formula using the vector dot product.
  const rad=Math.PI/180, edgeKeys=[];
  if(active.spatial)flagged.forEach((a,i)=>flagged.slice(i+1).forEach(b=>{
    const [x,p]=study.stations[a].map(v=>v*rad), [y,q]=study.stations[b].map(v=>v*rad);
    const km=6371*Math.acos(Math.max(-1,Math.min(1,Math.sin(x)*Math.sin(y)+Math.cos(x)*Math.cos(y)*Math.cos(p-q))));
    if(km<=policy.adjacentKm) edgeKeys.push(a+'/'+b+'/'+round(km));
  }));
  if (assessment.signals.length!==sites.length ||
    JSON.stringify(assessment.edges.map(e=>e.from+'/'+e.to+'/'+e.km).sort())!==JSON.stringify(edgeKeys.sort())) problems.push('Spatial graph mismatch');
  return {ok:!problems.length,problems,checks:['raw provenance','panel integrity','independent signal calculation','row citations','independent geodesic graph']};
}

export function decide(data,assessment,verification,plan) {
  if (verification && !verification.ok) throw new Fault('Verification gate refused the report');
  const flags=assessment.signals.filter(s=>s.flag);
  return {
    level:flags.length===0?'LOW':assessment.edges.length?'ELEVATED':'WATCH',
    rationale:flags.length+' threshold exceedance(s); '+assessment.edges.length+' adjacent pair(s).',
    recommendation:flags.length?'Cross-check against local gauges before considering a field review.':'Continue routine monitoring and check the coverage window.',
    uncertainty:['Thresholds are screening assumptions, with no local calibration.','Median/MAD uses '+((data.study??defaultStudy).days.length-1)+' baseline days; this is no forecast.',
      data.kind==='synthetic'?'Synthetic scenario.':'Modelled historical precipitation; no independent gauge confirmation.'],
    source:data.id,references:data.references,siteReferences:data.siteReferences,verification:verification?'verified':'single-pass',
    policy:policyFor(plan),study:data.study,signals:assessment.signals,edges:assessment.edges
  };
}
