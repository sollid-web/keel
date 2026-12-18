# Keel

Track 2 preflight and fee attribution for the Pharos Atlantic sponsored-transaction challenge.

Keel answers two questions the receipt status bit does not:

1. Will ChallengeSponsor approve this draft, and how much of this account's budget will it reserve?
2. After the transaction is mined, who paid, and did the budget move?

An included failure is not enough. A decline and an approved revert both come back as status `0`. Keel separates them by reading the sender's balance and that account's `remainingBudgetWei` on ChallengeSponsor, then checking the `QuotaReserved` log.

Keel does not sign or broadcast type `0x53`. The cohort transactions were sent with the official starter kit. Keel re-reads those receipts from Atlantic. No private key is required to verify them.

## What a reviewer can check

| Outcome | Account | Hash | Budget | Sender |
| --- | --- | --- | --- | --- |
| Control. `run(1)` succeeded. Not a boundary. | B | [`0x3a8d…3258`](https://atlantic.pharosscan.xyz/tx/0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258) | Reserved `gasLimit × maxFeePerGas` | Unchanged |
| Boundary. Same call, no grant. | C | [`0xf640…be41`](https://atlantic.pharosscan.xyz/tx/0xf64029d9a33b53a0b232e4d220982fa95f6f99c40fd58e579442985a7cfcbe41) | Untouched | Paid `gasUsed × effectiveGasPrice` |
| Boundary. `run(1)` with 1 wei attached. | A | [`0x92ab…3166`](https://atlantic.pharosscan.xyz/tx/0x92ab564e639f27daab14c868949ef14f7d729255cd7683afcaec4fd200393166) | Untouched | Paid the inclusion fee |
| Boundary. `run(0)` approved, then reverted. | A | [`0x81b1…db03`](https://atlantic.pharosscan.xyz/tx/0x81b1f09637389e99d6a9e96afbc7c89f53cdc343944968f3d8bed5a62748db03) | Reserved the full gas limit | Unchanged |

The numbers, blocks, and the fee-attribution write-up are in [SUBMISSION_PROOF.md](SUBMISSION_PROOF.md).

## Reproduce

Node 22 or newer. No `.env` and no keys.

```bash
npm ci
npm test
npm run prove
```

`npm test` locks the classification rules against stored snapshots. `npm run prove` re-reads the four receipts and the three live budgets from Atlantic and exits 0 only when all 20 checks pass. The last run printed `PASS`.

One receipt, without the browser:

```bash
curl -sS "http://127.0.0.1:8080/api/prove?hash=0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258"
```

`GET /api/prove` with no hash re-runs the whole pack and returns JSON.

The interface is `npm run dev`, then open the site. The four receipts are the ledger. The preflight form refuses three drafts before anyone signs: C, who has no budget; `run(0)`, whose `eth_call` reverts; and a gas limit that reserves more than the remaining budget. Those decisions are the off-chain boundary. The receipts are the on-chain one.

## Network

| | |
| --- | --- |
| Chain | Pharos Atlantic, id `688689` |
| RPC | `https://atlantic.dplabs-internal.com` |
| Explorer | https://atlantic.pharosscan.xyz |
| Gas token | PROS |
| ChallengeSponsor | [`0xfa219F1493D5ee63cEbC266327E40F0A299D431B`](https://atlantic.pharosscan.xyz/address/0xfa219F1493D5ee63cEbC266327E40F0A299D431B) |
| ReferenceApp | [`0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983`](https://atlantic.pharosscan.xyz/address/0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983) |
| Account A | `0x6bbb0A68a299f7BA0D6E68f46680FDca877C9804` |
| Account B | `0x3A8216111948cbAA4b0a7dec2864754Ae1Cd520c` |
| Account C | `0x0A1E9b2e4667C92ae7650beAED7191EaE70998BC` |

A, B, and C are the cohort_67 grants on ChallengeSponsor. A started at 0.02 PROS, B at 0.01, C at 0. C is not a misconfiguration. An ungranted account is the decline case.

## Rules Keel enforces

ChallengeSponsor calls `willPay` (`0x1e0cf379`) before the target. Inside that call the gas used is not known, so an approval reserves `gasLimit × maxFeePerGas` from that sender's budget. Unused gas is not returned to the budget. The registry later settles `gasUsed × effectiveGasPrice` from the locked vault. Keel does not treat the vault balance as proof. It is a shared pool.

Three outcomes follow:

- **Sponsor paid.** Status `1`, sender balance unchanged, budget down by the reservation, `QuotaReserved` log present and equal to that reservation. This is B's control. It is not a boundary.
- **Decline.** Status `0`, no `QuotaReserved` log, budget unchanged, sender balance down by `gasUsed × effectiveGasPrice`. A failed receipt alone cannot establish this. C's missing grant and A's 1-wei value are both this class. On a revert the attached value is not subtracted from the sender, because it never moved.
- **Approved, then the target reverted.** Status `0`, but the budget still falls by the reservation and the sender balance does not. `run(0)` on ReferenceApp is this class. Preflight is meant to stop it. The receipt shows what it costs if it is not stopped.

ReferenceApp's allowed selector is `run(uint256)` (`0xa444f5e9`). `run(n)` succeeds for `n > 0` and reverts for `n = 0`.

## Where the code is

| Path | Role |
| --- | --- |
| `src/lib/pharos/classify.ts` | Fee class, proof checks, preflight decision. Pure. No RPC. |
| `src/lib/pharos/classify.test.ts` | Snapshot locks, including a reverted value transfer. |
| `src/lib/pharos/chain.ts` | Atlantic reader. Balances, `remainingBudgetWei`, `QuotaReserved`. |
| `src/lib/pharos/prove.ts` | Re-reads the pinned hashes and the three grants. |
| `src/lib/pharos/samples.ts` | The same four receipts, frozen, for tests and the first paint. |
| `scripts/keel-prove.mjs` | `npm run prove`. Exit 0 on pass, 1 on fail. |
| `src/routes/api/prove.ts` | Same result over HTTP. |
| `src/components/keel/console.tsx` | Ledger, hash lookup, preflight, grant reader. |

Faucet receipts from the warmup stay in `samples.ts`. They are not the Step 2 pack. `npm run prove` uses ChallengeSponsor only.

## Limits

Keel will not build a type `0x53` transaction. Signing, `payerData`, and broadcast belong to the starter kit at [github.com/code-tsao/pharos-sponsored-tx-challenge-starter-kit](https://github.com/code-tsao/pharos-sponsored-tx-challenge-starter-kit) (v0.20.0). Submitting that kit unchanged is not this entry.

The public Atlantic RPC is rate-limited. `npm run prove` makes a short burst of reads. If it returns 503, run it again. The receipts are already mined.

## Submit

Track 2. Account B is `0x3A8216111948cbAA4b0a7dec2864754Ae1Cd520c`. Point the form at this repository, the commit you pushed, and [SUBMISSION_PROOF.md](SUBMISSION_PROOF.md). Do not commit a private key. This repository does not contain one.
