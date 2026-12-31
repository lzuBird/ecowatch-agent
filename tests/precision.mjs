import assert from 'node:assert/strict';
import { fixture } from '../src/sources.mjs';
import { normalize, analyze, verify } from '../src/agents.mjs';

const field = (a,b,latest=45) => {
  const source=fixture('quiet');
  source.rows.forEach((row,i)=>{row.mm=i%15===14?latest:i%2?a:b;});
  const normalized=normalize(source);
  return [source,normalized,analyze(normalized)];
};
for (const args of [[0.1,0.2],[0.10000000000000002,0.19999999999999998],[0.10048,0.10052],[0,0,2000],[44.999,45.001,44.99999999999999]]) {
  const tuple=field(...args);
  assert.equal(verify(...tuple).ok,true,JSON.stringify(args));
}
for (const key of ['median','mad','robustZ']) {
  const tuple=field(0.1,0.2);
  tuple[2].signals[0][key]+=0.001;
  assert.equal(verify(...tuple).ok,false,key);
}
for (const value of [NaN,Infinity,-Infinity,-0.001,null,2000.001,'0.1']) {
  const source=fixture('quiet');
  source.rows[0].mm=value;
  assert.throws(()=>normalize(source),/Invalid observation/);
}
for (const metric of [NaN,Infinity,null,'0.15']) {
  const tuple=field(0.1,0.2);
  tuple[2].signals[0].median=metric;
  assert.equal(verify(...tuple).ok,false);
}
const epsilon=field(0.1,0.2);
epsilon[2].signals[0].median+=Number.EPSILON;
assert.equal(verify(...epsilon).ok,true);
console.log('Precision regression passed: decimal medians/MAD, floating-point boundaries, material tampering and invalid measurements.');
