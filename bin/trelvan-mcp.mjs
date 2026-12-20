#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { verifyDossierOffline } from '../src/verify-dossier.mjs';
import { callRemoteTool, fetchRemoteTools, fetchSampleDossier } from '../src/x402-client.mjs';

const PROTOCOL_VERSION = '2025-06-18';
const PACKAGE_VERSION = '0.1.0';

const LOCAL_TOOLS = [
  {
    name: 'trelvan_get_sample_dossier',
    title: 'Free Signed Sample Proof Dossier',
    description:
      'Fetches a free cached, NIST P-256 signed TRELVAN Proof Dossier from GET /v1/sample. Price: $0.00 (no API key or wallet required). Use this to inspect the response schema and test offline verification before calling paid endpoints.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'trelvan_verify_dossier_offline',
    title: 'Offline NIST P-256 Proof Dossier Verifier',
    description:
      'Verifies a TRELVAN SignedProofDossier JSON string completely offline using Node.js built-in crypto (schema, canonical SHA-256 digest, NIST P-256 ECDSA signature, optional pinned public key, and internal check flags). Price: $0.00 (100% local).',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['dossierJson'],
      properties: {
        dossierJson: { type: 'string', description: 'Raw JSON string of the SignedProofDossier to verify.' },
        expectedPublicKeyHex: {
          type: 'string',
          description: 'Optional compressed SEC1 NIST P-256 public key hex (66 chars) to pin issuer identity.',
        },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

// CLI subcommands: --help, --version, verify-dossier <file> [--pinned-key <hex>]
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  process.stdout.write(
    [
      '@ahawissenschaft/trelvan-mcp v' + PACKAGE_VERSION,
      'Thin MIT stdio MCP bridge & offline NIST P-256 Proof Dossier verifier.',
      '',
      'Usage:',
      '  npx -y @ahawissenschaft/trelvan-mcp                     Start stdio MCP bridge',
      '  npx -y @ahawissenschaft/trelvan-mcp verify-dossier <file> [--pinned-key <sec1-hex>]',
      '  npx -y @ahawissenschaft/trelvan-mcp --help              Show this help',
      '  npx -y @ahawissenschaft/trelvan-mcp --version           Show version',
      '',
      'Env vars:',
      '  TRELVAN_API_URL              Base URL (default: https://trelvan-core-api.fly.dev)',
      '  TRELVAN_API_KEY              Optional prepaid Bearer API key (dual-rail)',
      '  X402_PRIVATE_KEY             Optional EVM key for local Base USDC EIP-3009 signing',
      '  TRELVAN_TRUSTED_PUBLIC_KEY   Optional pinned NIST P-256 compressed SEC1 hex key',
      '',
    ].join('\n'),
  );
  process.exit(0);
}
if (args.includes('--version') || args.includes('-v')) {
  process.stdout.write(`${PACKAGE_VERSION}\n`);
  process.exit(0);
}
if (args[0] === 'verify-dossier') {
  const filePath = args[1];
  if (!filePath) {
    process.stderr.write('Usage: trelvan-mcp verify-dossier <dossier.json> [--pinned-key <sec1-hex>]\n');
    process.exit(1);
  }
  const pinIdx = args.indexOf('--pinned-key');
  const pinnedKey =
    (pinIdx !== -1 ? args[pinIdx + 1] : undefined) || process.env.TRELVAN_TRUSTED_PUBLIC_KEY;
  const result = verifyDossierOffline(readFileSync(filePath, 'utf8'), pinnedKey);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exit(result.valid ? 0 : 1);
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handleRequest(rpc) {
  if (!rpc || typeof rpc !== 'object' || rpc.jsonrpc !== '2.0') return;
  const id = rpc.id ?? null;
  if (!('id' in rpc) || rpc.method?.startsWith('notifications/')) return;

  try {
    if (rpc.method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
      return;
    }
    if (rpc.method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'trelvan-mcp', version: PACKAGE_VERSION },
          instructions:
            'Thin MIT stdio MCP bridge to https://trelvan-core-api.fly.dev plus free local tools (trelvan_get_sample_dossier, trelvan_verify_dossier_offline). Set TRELVAN_API_KEY (Bearer) or X402_PRIVATE_KEY (Base Mainnet USDC EIP-3009) for paid calls.',
        },
      });
      return;
    }
    if (rpc.method === 'tools/list') {
      let remoteTools = [];
      try {
        remoteTools = await fetchRemoteTools();
      } catch {
        remoteTools = [];
      }
      send({ jsonrpc: '2.0', id, result: { tools: [...remoteTools, ...LOCAL_TOOLS] } });
      return;
    }
    if (rpc.method === 'tools/call') {
      const name = rpc.params?.name;
      const toolArgs = rpc.params?.arguments ?? {};
      if (name === 'trelvan_get_sample_dossier') {
        const dossier = await fetchSampleDossier();
        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(dossier) }],
            structuredContent: dossier,
          },
        });
        return;
      }
      if (name === 'trelvan_verify_dossier_offline') {
        const res = verifyDossierOffline(
          String(toolArgs.dossierJson ?? ''),
          toolArgs.expectedPublicKeyHex || process.env.TRELVAN_TRUSTED_PUBLIC_KEY,
        );
        send({
          jsonrpc: '2.0',
          id,
          result: {
            isError: !res.valid,
            content: [{ type: 'text', text: JSON.stringify(res) }],
            structuredContent: res,
          },
        });
        return;
      }
      const remoteResult = await callRemoteTool(String(name ?? ''), toolArgs);
      send({ jsonrpc: '2.0', id, result: remoteResult });
      return;
    }
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
  } catch (err) {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        isError: true,
        content: [{ type: 'text', text: JSON.stringify({ error: err instanceof Error ? err.message : String(err) }) }],
      },
    });
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    handleRequest(JSON.parse(trimmed));
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
  }
});
