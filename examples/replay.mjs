import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const { kernelBenchComparison: record } = JSON.parse(
  readFileSync(new URL('./kernelbench-relu-dossier.json', import.meta.url), 'utf8')
);
const cases = [...record.positiveInputDomainCheck.results, ...record.negativeInputDomainCheck.results];
const rows = cases.map(({ x, referenceOutput, buggyOutput }) => {
  const reference = Math.max(0, x);
  const rewrite = x;
  assert.equal(reference, referenceOutput);
  assert.equal(rewrite, buggyOutput);
  return { x, reference, rewrite, matches: reference === rewrite };
});
console.table(rows);
assert.equal(rows.length, 6);
assert.equal(rows.filter(row => !row.matches).length, 3);
console.log('Three regressions reproduced. Try x = -1.5 in your own test suite.');
