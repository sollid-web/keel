# Keel submission proof

Track 2. Preflight guard and fee attribution on Pharos Atlantic.

Re-verify with no keys, from this repository:

```bash
npm ci
npm test
npm run prove
```

`npm run prove` exits 0 only when the four receipts below still classify as recorded. The last check was 20/20 against Atlantic, sponsor `0xfa219F1493D5ee63cEbC266327E40F0A299D431B`.

The official starter kit's `./lab proof-pack` also returned `PROOF_PACK_READY` with `secretScanPassed: true` and 5 confirmed transactions. The fifth is Account A's direct, self-paid `willPay` call. It is type `0x02`, not a sponsored receipt, and it is not one of the two boundaries.

| | |
| --- | --- |
| Hash | [`0xd3e6cf7032c8574f955ae53d4a604a49287958107667cabd800b306a332f0ce8`](https://atlantic.pharosscan.xyz/tx/0xd3e6cf7032c8574f955ae53d4a604a49287958107667cabd800b306a332f0ce8) |
| Type / status | `0x02` / success |
| Sender | A, `0x6bbb0A68a299f7BA0D6E68f46680FDca877C9804` |
| Sender paid | 0.00002995 PROS |
| ChallengeSponsor budget | unchanged |

No private key is in this repository.

## Network

| | |
| --- | --- |
| Chain | Atlantic testnet, id `688689` |
| RPC | `https://atlantic.dplabs-internal.com` |
| Token | PROS |
| ChallengeSponsor | [`0xfa219F1493D5ee63cEbC266327E40F0A299D431B`](https://atlantic.pharosscan.xyz/address/0xfa219F1493D5ee63cEbC266327E40F0A299D431B) |
| ReferenceApp | [`0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983`](https://atlantic.pharosscan.xyz/address/0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983) |
| Allowed call | `run(uint256)`, selector `0xa444f5e9` |
| Account A | `0x6bbb0A68a299f7BA0D6E68f46680FDca877C9804` |
| Account B | `0x3A8216111948cbAA4b0a7dec2864754Ae1Cd520c` |
| Account C | `0x0A1E9b2e4667C92ae7650beAED7191EaE70998BC` |

A was granted 0.02 PROS, B 0.01 PROS, C nothing. Each wallet also holds about 0.02 PROS of its own, which is what pays the fee when the sponsor declines.

## Control

Account B, one clean success. This is not a boundary.

| | |
| --- | --- |
| Hash | [`0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258`](https://atlantic.pharosscan.xyz/tx/0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258) |
| Block | 34618200 |
| Call | `run(1)` on ReferenceApp |
| Type / status | `0x53` / success |
| Gas limit / gas used | 53477 / 34266 |
| maxFeePerGas | 10 gwei |
| Budget reserved | 0.00053477 PROS (`53477 × 10 gwei`) |
| Fee the registry settled | 0.000034266 PROS |
| Sender balance | unchanged, 0.019979 PROS |
| Budget | 0.01 → 0.00946523 PROS |
| Log | `QuotaReserved` for 0.00053477 PROS |
| Class | `sponsor-paid` |

The reservation is the gas limit times the max fee. The gas used is smaller. The budget does not get the difference back.

## Boundary 1. Decline, on chain

Same `run(1)`, from an account with no grant. The sponsor refused it. The transaction was still included.

| | |
| --- | --- |
| Hash | [`0xf64029d9a33b53a0b232e4d220982fa95f6f99c40fd58e579442985a7cfcbe41`](https://atlantic.pharosscan.xyz/tx/0xf64029d9a33b53a0b232e4d220982fa95f6f99c40fd58e579442985a7cfcbe41) |
| Block | 34618157 |
| Sender | C |
| Type / status | `0x53` / reverted |
| Gas used | 29120 |
| Sender paid | 0.00002912 PROS |
| Budget before and after | 0 |
| `QuotaReserved` | absent |
| Class | `sender-charged-rejection` |

A second decline, from A, attached 1 wei to `run(1)`. ChallengeSponsor refuses a non-zero value. The budget stayed 0.02 PROS. Because the transaction reverted, that 1 wei did not leave A. The sender debit is the gas fee only, 0.000027399 PROS.

| | |
| --- | --- |
| Hash | [`0x92ab564e639f27daab14c868949ef14f7d729255cd7683afcaec4fd200393166`](https://atlantic.pharosscan.xyz/tx/0x92ab564e639f27daab14c868949ef14f7d729255cd7683afcaec4fd200393166) |
| Block | 34618183 |
| Class | `sender-charged-rejection` |

Both declines are included failures with an unchanged budget. That is the opposite of the next receipt, which is also an included failure.

## Boundary 2. Approved call, then the target reverted

Account A called `run(0)`. `willPay` approved it. ReferenceApp then reverted. The budget still dropped by the full reservation. A's own balance did not move.

| | |
| --- | --- |
| Hash | [`0x81b1f09637389e99d6a9e96afbc7c89f53cdc343944968f3d8bed5a62748db03`](https://atlantic.pharosscan.xyz/tx/0x81b1f09637389e99d6a9e96afbc7c89f53cdc343944968f3d8bed5a62748db03) |
| Block | 34618227 |
| Type / status | `0x53` / reverted |
| Gas limit / gas used | 150000 / 34233 |
| Budget reserved | 0.0015 PROS |
| Fee the registry settled | 0.000034233 PROS |
| Sender balance | unchanged |
| Budget | 0.02 → 0.0185 PROS |
| Log | `QuotaReserved` for 0.0015 PROS |
| Class | `sponsored-revert` |

A status of `0` does not say who paid. C's receipt and this one look alike until the budget and the sender balance are read. C paid and the budget held. A paid nothing and the budget burned.

## Boundary that does not need a transaction

Preflight, from `src/lib/pharos/classify.ts`, refuses a draft when:

- `eth_call` of the target reverts, which `run(0)` does
- `gasLimit × maxFeePerGas` is greater than `remainingBudgetWei`, which is C on every call and A or B once the grant is too small
- the target is not ReferenceApp, or the selector is not `run`

A draft inside the grant, aimed at `run(1)`, with a limit near the estimate, is allowed through. `npm test` locks those four decisions. The interface shows the same three presets: "B would succeed", "C has no budget", "A run(0) reverts".

## Fee attribution

Do not use the SponsorRegistry vault as proof. Its locked balance is a shared pool (about 409.99 PROS at the time of these receipts) and moves when anyone is sponsored.

For each receipt Keel reads:

- transaction type `0x53`, gas limit, gas used, max fee, effective gas price
- the sender's PROS balance at the block before and at the inclusion block
- `remainingBudgetWei(sender)` on ChallengeSponsor at those same two blocks
- a `QuotaReserved` log, if one was emitted

Then:

```text
quoted     = gasLimit × maxFeePerGas
actual fee = gasUsed × effectiveGasPrice
sender debit = balanceBefore − balanceAfter − (value, only if status is success)
budget debit = remainingBefore − remainingAfter
```

| Class | Status | Budget debit | Sender debit | Log |
| --- | --- | --- | --- | --- |
| `sponsor-paid` | 1 | equals `quoted` | 0 | `QuotaReserved` equals `quoted` |
| `sender-charged-rejection` | 0 | 0 | equals `actual fee` | none |
| `sponsored-revert` | 0 | equals `quoted` | 0 | `QuotaReserved` equals `quoted` |

The accounts are not one pool. After these receipts, A, B, and C still have different remaining budgets. C is still zero. B's control did not reduce A's grant.

## What was built

Keel is a reusable preflight and attribution tool. It refuses an ungranted sender and a reverting call before a signature, and it classifies a mined ChallengeSponsor receipt as sponsor-paid, sender-charged decline, or approved-then-reverted. The attribution uses the sender balance, `remainingBudgetWei`, and `QuotaReserved`. It does not use the registry vault.

Keel does not sign type `0x53`. Broadcast of the cohort transactions was done once, with starter kit v0.20.0, and is not repeated from this repository.
