# Installing `trelvan-mcp`

`trelvan-mcp` is a thin MIT-licensed stdio MCP bridge and standalone offline NIST P-256 Proof Dossier verifier for `https://trelvan-core-api.fly.dev`.

## Option 1: Remote Streamable HTTP (no install)
Point any Streamable HTTP MCP client at:
```
https://trelvan-core-api.fly.dev/mcp
```
- `initialize` and `tools/list` are free.
- `tools/call` supports x402 v2 Base Mainnet USDC (`params._meta["x402/payment"]`) or optional `Authorization: Bearer <TRELVAN_API_KEY>`.
- Static discovery manifest: `https://trelvan-core-api.fly.dev/.well-known/mcp.json`
- Free signed sample dossier: `https://trelvan-core-api.fly.dev/v1/sample`

## Option 2: Local stdio MCP bridge (`npx`)
```json
{
  "mcpServers": {
    "trelvan": {
      "command": "npx",
      "args": ["-y", "trelvan-mcp"],
      "env": {
        "TRELVAN_API_KEY": "",
        "X402_PRIVATE_KEY": ""
      }
    }
  }
}
```

## Option 3: Standalone offline verifier CLI
```bash
npx -y trelvan-mcp verify-dossier ./sample-dossier.json
npx -y trelvan-mcp verify-dossier ./sample-dossier.json --pinned-key 03D6E610F9504C6BCC4FC5BAE630C1EABB348CBE5DD5EFD270B5821E8DDB3D886C
```
