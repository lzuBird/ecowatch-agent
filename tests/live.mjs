import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { create, execute } from '../src/engine.mjs';
const run=create('live');
await execute(run);
const summary={utc:new Date().toISOString(),state:run.state,error:run.error??null,externalCalls:run.externalCalls,
  source:run.report?.source??null,risk:run.report?.level??null,rows:run.evidence.panel?.rows.length??0,
  verification:run.evidence.verifications?.at(-1)??null,requests:run.evidence.source?.references??[]};
console.log(JSON.stringify(summary,null,2));
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(summary,null,2)+'\n');
assert.equal(run.state,'review');
assert.equal(summary.rows,45);
assert.ok(summary.verification?.ok);
