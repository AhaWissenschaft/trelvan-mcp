import { randomBytes } from 'node:crypto';
import { privateKeyToAccount } from 'viem/accounts';

export const DEFAULT_API_URL = 'https://trelvan-core-api.fly.dev';

export function getApiBaseUrl() {
  return (process.env.TRELVAN_API_URL || DEFAULT_API_URL).replace(/\/$/, '');
}

async function signEip3009Payment(challenge, privateKey) {
  const accepted = challenge?.accepts?.[0];
  if (!accepted) {
    throw new Error('Server returned HTTP 402 without usable payment requirements');
  }
  const account = privateKeyToAccount(privateKey);
  const chainId = Number(String(accepted.network).split(':')[1]);
  const now = Math.floor(Date.now() / 1000);
  const authorization = {
    from: account.address,
    to: accepted.payTo,
    value: accepted.amount,
    validAfter: String(now - 5),
    validBefore: String(now + Math.min(accepted.maxTimeoutSeconds ?? 60, 60)),
    nonce: '0x' + randomBytes(32).toString('hex'),
  };
  const signature = await account.signTypedData({
    domain: {
      name: accepted.extra?.name || 'USD Coin',
      version: accepted.extra?.version || '2',
      chainId,
      verifyingContract: accepted.asset,
    },
    primaryType: 'TransferWithAuthorization',
    types: {
      TransferWithAuthorization: [
        { name: 'from', type: 'address' },
        { name: 'to', type: 'address' },
        { name: 'value', type: 'uint256' },
        { name: 'validAfter', type: 'uint256' },
        { name: 'validBefore', type: 'uint256' },
        { name: 'nonce', type: 'bytes32' },
      ],
    },
    message: {
      from: authorization.from,
      to: authorization.to,
      value: BigInt(authorization.value),
      validAfter: BigInt(authorization.validAfter),
      validBefore: BigInt(authorization.validBefore),
      nonce: authorization.nonce,
    },
  });
  return {
    x402Version: 2,
    accepted,
    resource: challenge.resource,
    payload: { authorization, signature },
  };
}

export async function fetchSampleDossier() {
  const res = await fetch(`${getApiBaseUrl()}/v1/sample`, {
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Failed to fetch /v1/sample (HTTP ${res.status})`);
  return res.json();
}

export async function fetchRemoteTools() {
  const res = await fetch(`${getApiBaseUrl()}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Failed to fetch remote tools (HTTP ${res.status})`);
  const data = await res.json();
  return data?.result?.tools ?? [];
}

export async function callRemoteTool(name, args) {
  const baseUrl = getApiBaseUrl();
  const apiKey = process.env.TRELVAN_API_KEY?.trim();
  const privateKey = process.env.X402_PRIVATE_KEY?.trim();

  const headers = {
    'content-type': 'application/json',
    ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
  };

  // First call (succeeds immediately with Bearer key, otherwise returns x402 challenge)
  const firstRes = await fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args ?? {} },
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!firstRes.ok) {
    throw new Error(`Remote MCP call failed with HTTP ${firstRes.status}`);
  }
  const firstRpc = await firstRes.json();
  if (firstRpc.error) {
    throw new Error(firstRpc.error.message || 'Remote MCP error');
  }

  const result = firstRpc.result;
  if (!result?.isError || result?.structuredContent?.x402Version !== 2 || apiKey || !privateKey) {
    return result;
  }

  // Sign EIP-3009 payment locally using X402_PRIVATE_KEY (never leaves client except signed auth)
  const paymentPayload = await signEip3009Payment(result.structuredContent, privateKey);
  const paidRes = await fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name,
        arguments: args ?? {},
        _meta: { 'x402/payment': paymentPayload },
      },
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!paidRes.ok) {
    throw new Error(`Paid remote MCP call failed with HTTP ${paidRes.status}`);
  }
  const paidRpc = await paidRes.json();
  if (paidRpc.error) {
    throw new Error(paidRpc.error.message || 'Paid remote MCP error');
  }
  return paidRpc.result;
}
