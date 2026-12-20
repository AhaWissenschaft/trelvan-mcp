import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { verifyDossierOffline } from '../src/verify-dossier.mjs';

const BIN_PATH = fileURLToPath(new URL('../bin/trelvan-mcp.mjs', import.meta.url));
const API_URL = process.env.TRELVAN_API_URL || 'https://trelvan-core-api.fly.dev';

test('verifyDossierOffline validates live /v1/sample and rejects 1-byte tamper', async () => {
  const res = await fetch(`${API_URL}/v1/sample`);
  assert.equal(res.status, 200);
  const jsonText = await res.text();
  const valid = verifyDossierOffline(jsonText);
  assert.equal(valid.valid, true, valid.error);
  assert.equal(valid.signatureValid, true);
  assert.equal(valid.payloadHashMatches, true);

  // Tamper payload field
  const tampered = JSON.parse(jsonText);
  tampered.payload.locallyProven.equivalence.mismatches = 1;
  const bad = verifyDossierOffline(JSON.stringify(tampered));
  assert.equal(bad.valid, false);
  assert.equal(bad.payloadHashMatches, false);

  // Wrong pinned key
  const wrongKey = verifyDossierOffline(
    jsonText,
    '02' + '1'.repeat(64),
  );
  assert.equal(wrongKey.valid, false);
  assert.equal(wrongKey.issuerPinned, true);
  assert.equal(wrongKey.signatureValid, false);
});

test('stdio MCP bridge serves initialize, tools/list, free sample, and offline verifier', async (t) => {
  const child = spawn(process.execPath, [BIN_PATH], {
    env: { ...process.env, TRELVAN_API_URL: API_URL },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  t.after(() => child.kill());

  const rl = createInterface({ input: child.stdout });
  const pending = new Map();
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    const resolve = pending.get(msg.id);
    if (resolve) {
      pending.delete(msg.id);
      resolve(msg);
    }
  });

  const rpc = (id, method, params = {}) =>
    new Promise((resolve) => {
      pending.set(id, resolve);
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });

  const init = await rpc(1, 'initialize');
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.equal(init.result.serverInfo.name, 'trelvan-mcp');

  const list = await rpc(2, 'tools/list');
  assert.equal(list.result.tools.length, 6);

  const sample = await rpc(3, 'tools/call', { name: 'trelvan_get_sample_dossier', arguments: {} });
  assert.equal(sample.result.isError, undefined);
  const sampleJson = sample.result.content[0].text;

  const verifyOk = await rpc(4, 'tools/call', {
    name: 'trelvan_verify_dossier_offline',
    arguments: { dossierJson: sampleJson },
  });
  assert.equal(verifyOk.result.isError, false);
  assert.equal(verifyOk.result.structuredContent.valid, true);
});
