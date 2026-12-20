# TRELVAN MCP · Find regressions in numerical rewrites

A code generator replaces ReLU with `return x`. Every test using inputs between 0 and 1 still passes. Try **−1.5** and the rewrite returns **−1.5** where the reference returns **0**.

[See the six recorded cases](examples/kernelbench-relu-dossier.json) · [Watch the 10-second demo](https://ahawissenschaft.github.io/trelvan/assets/trelvan-demo.mp4) · [Request a pilot](https://github.com/AhaWissenschaft/trelvan-mcp/issues/new?template=pilot.yml)

### Replay the example locally

With Node.js 20+ and Git, run these commands. No wallet, npm install or API key is needed.

```bash
git clone --depth 1 https://github.com/AhaWissenschaft/trelvan-mcp.git
cd trelvan-mcp
node examples/replay.mjs
```

The script recomputes both formulas in JavaScript and checks them against the recorded outputs. Three inputs reveal the bug. This finite test does not establish equivalence for all inputs. The CLI below checks the signed dossier payload separately.

### B2B pilot · One regression test for your CI

Have a numerical rewrite that passes your tests but changes results? For one small function and a synthetic input range, the proposed **€249 pilot** covers a reproducible test script, observed differences and a CI command. If the tested cases agree, the report lists the cases and limits. Scope and final price are agreed before work begins.

**Deutsch** · Wir vergleichen für eine kleine Rechenfunktion Original und Änderung mit synthetischen Testdaten. Für den Pilot sind **249 €** vorgesehen. Sie erhalten ein Testskript, die Ergebnisse und den Befehl für Ihre CI. Umfang und Preis vereinbaren wir vorab.

[Unverbindlich anfragen / Request a pilot](https://github.com/AhaWissenschaft/trelvan-mcp/issues/new?template=pilot.yml) · Public GitHub issue. Bitte keine vertraulichen Daten posten.

## @ahawissenschaft/trelvan-mcp

MIT-licensed stdio MCP bridge and offline P-256 dossier verifier for the [TRELVAN API](https://ahawissenschaft.github.io/trelvan/).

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
npm ci --ignore-scripts --no-audit --no-fund
curl -fsS https://trelvan-core-api.fly.dev/v1/sample -o sample-dossier.json
node bin/trelvan-mcp.mjs verify-dossier sample-dossier.json
# Optional with an independently trusted key
# node bin/trelvan-mcp.mjs verify-dossier sample-dossier.json --pinned-key <66-char-sec1-p256-hex>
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
