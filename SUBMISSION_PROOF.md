# Submission Boundary & Fee Attribution Proof

- **Environment**: Pharos Atlantic Testnet (Chain ID `688689`)
- **Secret Scan**: Passed configured-key and assignment checks
- **Attribution Method**: Per-transaction `0x53` envelope, `receipt.gasUsed * effectiveGasPrice`, sender balance delta, and decoded Payer policy logs (independent of shared Vault balance noise).

## Confirmed On-Chain Transactions

| Step / Boundary | Type | Receipt Status | Sender | Actual Gas Fee | Fee Bearer | Explorer Link |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `01-identity-and-call-isolation/cSpoofAttempt` | `0x53` | REVERTED (0x0) | `0x0A1E9b2e...` | `0.00002912 PROS` | Sender (0x0A1E9b2e4667C92ae7650beAED7191EaE70998BC) | [0xf64029d9a3...](https://atlantic.pharosscan.xyz/tx/0xf64029d9a33b53a0b232e4d220982fa95f6f99c40fd58e579442985a7cfcbe41) |
| `01-identity-and-call-isolation/aTamperAttempt` | `0x53` | REVERTED (0x0) | `0x6bbb0A68...` | `0.000027399 PROS` | Sender (0x6bbb0A68a299f7BA0D6E68f46680FDca877C9804) | [0x92ab564e63...](https://atlantic.pharosscan.xyz/tx/0x92ab564e639f27daab14c868949ef14f7d729255cd7683afcaec4fd200393166) |
| `01-identity-and-call-isolation/bControlAttempt` | `0x53` | SUCCESS (0x1) | `0x3A821611...` | `0.000034266 PROS` | Payer (0xfa219F1493D5ee63cEbC266327E40F0A299D431B) via SponsorRegistry | [0x3a8d6a7aaa...](https://atlantic.pharosscan.xyz/tx/0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258) |
| `02-revert-and-ledger-forensics/aRevertStep` | `0x53` | REVERTED (0x0) | `0x6bbb0A68...` | `0.000034233 PROS` | Payer (0xfa219F1493D5ee63cEbC266327E40F0A299D431B) via SponsorRegistry | [0x81b1f09637...](https://atlantic.pharosscan.xyz/tx/0x81b1f09637389e99d6a9e96afbc7c89f53cdc343944968f3d8bed5a62748db03) |
| `02-revert-and-ledger-forensics/aDirectWillPayStep` | `0x2` | SUCCESS (0x1) | `0x6bbb0A68...` | `0.00002995 PROS` | Sender (0x6bbb0A68a299f7BA0D6E68f46680FDca877C9804) | [0xd3e6cf7032...](https://atlantic.pharosscan.xyz/tx/0xd3e6cf7032c8574f955ae53d4a604a49287958107667cabd800b306a332f0ce8) |

## Reproduction Commands

```bash
cp .env.example .env   # Reviewer populates held-back A / B / C test keys
npm ci
./lab preflight
npm run challenge:01 -- --broadcast
npm run challenge:02 -- --broadcast
```
