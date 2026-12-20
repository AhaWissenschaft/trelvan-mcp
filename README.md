# trelvan-mcp

Thin **MIT-licensed** stdio MCP bridge and standalone **offline NIST P-256 Proof Dossier verifier** for the [TRELVAN v5.3 Verifier API](https://ahawissenschaft.github.io/trelvan/).

> **Zero proprietary core code:** This repository contains only HTTP/MCP client glue, local EIP-3009 signing helpers, and a standalone offline verifier built on Node.js `node:crypto`.

## Endpoints & Docs
- **MCP Streamable HTTP:** `https://trelvan-core-api.fly.dev/mcp`
- **MCP Discovery Manifest:** `https://trelvan-core-api.fly.dev/.well-known/mcp.json`
- **OpenAPI 3.1:** `https://trelvan-core-api.fly.dev/openapi.json`
- **x402 Discovery:** `https://trelvan-core-api.fly.dev/.well-known/x402.json`
- **Free Signed Sample Dossier:** `https://trelvan-core-api.fly.dev/v1/sample`
- **Public Documentation:** https://ahawissenschaft.github.io/trelvan/

## Usage

### 1. Offline Proof Dossier Verification (CLI)
```bash
node bin/trelvan-mcp.mjs verify-dossier sample-dossier.json
node bin/trelvan-mcp.mjs verify-dossier sample-dossier.json --pinned-key <66-char-sec1-p256-hex>
```

### 2. Local stdio MCP Server
```json
{
  "mcpServers": {
    "trelvan": {
      "command": "npx",
      "args": ["-y", "trelvan-mcp"],
      "env": {
        "TRELVAN_API_KEY": "optional-prepaid-bearer-key",
        "X402_PRIVATE_KEY": "optional-0x-evm-key-for-base-usdc-eip3009"
      }
    }
  }
}
```

### Tools Exposed
- `trelvan_verify_equivalence` (`$0.05` USDC on Base Mainnet)
- `trelvan_verify_sat_bounds` (`$0.04` USDC on Base Mainnet)
- `trelvan_optimize_wasm_ir` (`$0.12` USDC on Base Mainnet)
- `trelvan_verify_ec_zk_receipt` (`$0.03` USDC on Base Mainnet)
- `trelvan_get_sample_dossier` (`$0.00`, free cached sample from `GET /v1/sample`)
- `trelvan_verify_dossier_offline` (`$0.00`, 100% local `node:crypto` verifier)

## License
MIT © 2026 AhaWissenschaft
