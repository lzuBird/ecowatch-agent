export const STATIONS = {
  ridge: [30.32, 120.08], river: [30.28, 120.13], east: [30.25, 120.18]
};
export const DAYS = 15;
const START = Date.UTC(2026, 6, 1);
export const dateAt = i => new Date(START + i * 86400000).toISOString().slice(0, 10);
export const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
export const CASES = [
  ['quiet', 'Quiet baseline', [], null],
  ['river', 'Localized extreme', ['river'], null],
  ['cluster', 'Adjacent extremes', ['ridge', 'river'], null],
  ['dispersed', 'Dispersed extremes', ['ridge', 'east'], null],
  ['wide', 'Three-site extremes', ['ridge', 'river', 'east'], null],
  ['duplicate', 'Duplicate record', ['east'], null],
  ['shuffle', 'Unsorted input', ['ridge'], null],
  ['transient', 'First read fails', ['river'], 'acquire'],
  ['timeout', 'First read exceeds deadline', ['ridge', 'river'], 'acquire'],
  ['bad-analysis', 'Analysis result integrity fault', ['east'], 'verify'],
  ['reference', 'Dangling analysis evidence', ['river'], 'verify'],
  ['missing', 'Incomplete sampling', null, null],
  ['conflict', 'Conflicting measurements', null, null],
  ['unavailable', 'Source remains unavailable', null, null],
  ['boundary', 'Flag threshold boundary', ['ridge'], null]
].map(([id, label, truth, recovery]) => ({id,label,truth,recovery}));

export function fixture(id) {
  const selected = CASES.find(c => c.id === id);
  if (!selected) throw new Fault('Unknown scenario');
  const rows = Object.keys(STATIONS).flatMap((site, k) => Array.from({length:DAYS}, (_, i) => ({
    site, date:dateAt(i), mm:i === DAYS-1 && selected.truth?.includes(site)
      ? (id === 'boundary' ? 45 : 76 + k * 5) : 8 + ((i * 7 + k * 3) % 12)
  })));
  if (id === 'duplicate') rows.unshift({...rows[4]});
  if (id === 'shuffle') rows.reverse();
  if (id === 'missing') rows.splice(2, 1);
  if (id === 'conflict') rows.push({...rows[4], mm:81});
  return {id:'synthetic:'+id, kind:'synthetic', rows, references:['Bundled deterministic fixture / '+id]};
}

export class Fault extends Error {
  constructor(message, retryable=false) { super(message); this.retryable=retryable; }
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const onAbort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    signal.addEventListener('abort', onAbort, {once:true});
  });
}

export async function acquire({id, attempt, signal, external,study}) {
  if (id !== 'live' && id!=='custom') {
    if (id === 'unavailable' || (id === 'transient' && attempt === 1)) throw new Fault('Synthetic source fault injected', true);
    if (id === 'timeout' && attempt === 1) await delay(60000, signal);
    return fixture(id);
  }
  const references = [];
  const siteReferences={};
  const window=study??{start:dateAt(0),end:dateAt(DAYS-1),days:Array.from({length:DAYS},(_,i)=>dateAt(i)),stations:STATIONS};
  const groups = await Promise.all(Object.entries(window.stations).map(async ([site, [lat,lon]]) => {
    const url = ARCHIVE + '?' + new URLSearchParams({
      latitude:lat, longitude:lon, start_date:window.start, end_date:window.end,
      daily:'precipitation_sum', precipitation_unit:'mm', timezone:'UTC'
    });
    external();
    let response;
    try { response = await fetch(url, {signal}); }
    catch (error) { if(signal.aborted) throw error; throw new Fault('Archive fetch failed', true); }
    if (!response.ok) throw new Fault('Archive HTTP '+response.status, response.status===429||response.status>=500);
    const payload = await response.json();
    const daily = payload.daily;
    if (!Array.isArray(daily?.time) || !Array.isArray(daily?.precipitation_sum) ||
        daily.time.length!==window.days.length || daily.precipitation_sum.length!==window.days.length ||
        payload.daily_units?.precipitation_sum!=='mm') throw new Fault('Archive schema or units mismatch');
    references.push(url);
    siteReferences[site]=url;
    return daily.time.map((date,i)=>({site,date,mm:daily.precipitation_sum[i]}));
  }));
  return {id:id==='live'?'open-meteo:hangzhou:2026-07':'open-meteo:custom:'+window.start+'/'+window.end,
    kind:'reanalysis',rows:groups.flat(),references:references.sort(),siteReferences,...(study?{study}: {})};
}
