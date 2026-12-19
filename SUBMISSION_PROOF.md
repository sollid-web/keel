# Keel proof

Track 2. Preflight guard and fee attribution on Pharos Atlantic. No private key is in this repository.

Re-verify from a clean clone:

```bash
npm ci
npm test          # offline: unit tests on the receipts below, integration tests on the starter kit's contracts
npm run prove     # live: re-reads the four receipts below from Atlantic, exits 0 only if each still classifies as recorded
```

Checked against Atlantic on 18 December 2026, with no key:

- `npm run prove` printed `PASS` for all four receipts below.
- `node cli/keel.mjs boundaries` with accounts A, B and C printed `9/9` at block 34980936. Nothing was sent. Budgets were A 0.0185 PROS, B 0.00946523 PROS, C 0.
- After this revision, `preflight` for A's `run(1)` uses Atlantic's sponsored estimate. That estimate is 44564. Keel suggests gas limit 53477 at 10 gwei, the gas limit on B's control receipt, which then used 34266. The node estimates about 30% high. This file does not call that gap 0.2%.

The official starter kit's `./lab proof-pack` returned `PROOF_PACK_READY` with `secretScanPassed: true` and five confirmed transactions. The fifth is Account A's direct, self-paid `willPay` call ([`0xd3e6…0ce8`](https://atlantic.pharosscan.xyz/tx/0xd3e6cf7032c8574f955ae53d4a604a49287958107667cabd800b306a332f0ce8), type `0x02`), not a sponsored receipt.

## What the challenge asks for, and where it is

| Required | Where |
| --- | --- |
| Reusable source code | `cli/`, `sdk/` (MIT). [README](README.md) |
| README: what it is, intended use, how to run | [README.md](README.md), with [docs/SETUP.md](docs/SETUP.md), [docs/USAGE.md](docs/USAGE.md), [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) |
| Verification scripts and exact commands | `npm test`, `npm run prove`, `node cli/keel.mjs boundaries ...` (below) |
| Initial account and quota snapshots | [Snapshots](#initial-account-and-quota-snapshots) below, and [evidence/quota-snapshots.json](evidence/quota-snapshots.json) |
| Confirmed hashes, including B's control | [Control](#control) and the boundaries below, and [evidence/README.md](evidence/README.md) |
| Two boundaries, at least one on chain | Three on chain: C declined, A with value declined, A's `run(0)` approved then reverted. Plus preflight refusals before signing. |
| Fee-attribution write-up | [Fee attribution](#fee-attribution) below |
| No private keys | None in the repository |

## Read-only boundaries, live

With the same three accounts, these commands check every isolation boundary against Atlantic's current state without sending anything:

```bash
node cli/keel.mjs budget 0x6bbb0A68a299f7BA0D6E68f46680FDca877C9804 0x3A8216111948cbAA4b0a7dec2864754Ae1Cd520c 0x0A1E9b2e4667C92ae7650beAED7191EaE70998BC
node cli/keel.mjs boundaries --a 0x6bbb0A68a299f7BA0D6E68f46680FDca877C9804 --b 0x3A8216111948cbAA4b0a7dec2864754Ae1Cd520c --c 0x0A1E9b2e4667C92ae7650beAED7191EaE70998BC
```

A reviewer can run the same two commands with fresh accounts.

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

## Initial account and quota snapshots

Read from Atlantic at the block before the first of Keel's recorded receipts for each account. Budget is `remainingBudgetWei` on ChallengeSponsor. Balance is the account's own PROS, which pays the fee when the sponsor declines.

| Account | Block | Budget | Own balance |
| --- | --- | --- | --- |
| C | 34618156 | 0 (never granted) | 0.019979 PROS |
| A | 34618182 | 0.02 PROS | 0.019979 PROS |
| B | 34618199 | 0.01 PROS | 0.019979 PROS |

After the receipts below: A 0.0185 PROS (only `run(0)` reserved budget), B 0.00946523 PROS (the control), C 0. The same values, with the blocks after each receipt, are in [evidence/quota-snapshots.json](evidence/quota-snapshots.json), and `npm test` checks that file against the receipts.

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

## Boundaries that do not need a transaction

The Step 2 guide allows the second boundary to be "a reproducible preflight decision: inputs, decision, and reason". Keel records each one that way. Every row is read-only: run the command and you get the same decision and reason. Sponsor is ChallengeSponsor `0xfa219F1493D5ee63cEbC266327E40F0A299D431B`, target is ReferenceApp `0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983`, chain 688689.

| Inputs | Decision | Reason Keel gives |
| --- | --- | --- |
| Sender A, `run(0)` | refuse (exit 3) | `TARGET_REVERTS`: the call reverts (`ZeroInput()`), so an approval would burn the reservation. The sponsor itself would approve it. |
| Sender C, `run(1)` | refuse (exit 3) | `SPONSOR_DECISION` InsufficientBudget and `BUDGET`: C was never granted |
| Sender C, `run(1)`, `payerData` naming A | refuse (exit 3) | InsufficientBudget: the budget is the signer's (C), not the account named in `payerData` |
| Sender A, `run(1)` with 1 wei | refuse (exit 3) | `SPONSOR_DECISION` NonZeroValue |
| Sender A, `ping()` (another function) | refuse (exit 3) | `SPONSOR_DECISION` WrongSelector |
| Sender A, `run(1)` sent to another contract | refuse (exit 3) | `SPONSOR_DECISION` WrongTarget |
| Sender A, `run(1)`, gas limit 300001 | refuse (exit 3) | `SPONSOR_DECISION` GasLimitTooHigh and `GAS_CAP` |
| Sender A, `run(1)`, gas limit 25000 | refuse (exit 3) | `GAS_FLOOR`: below what the call plus `willPay` need, so it would run out of gas |
| Sender A, `run(1)`, Keel's own sizing | send (exit 0) | Sponsor Approved, `willPay` true as the signer, budget covers the reservation |

To reproduce, with A and C from the table in [Network](#network):

```bash
node cli/keel.mjs preflight --sender <A> --fn "run(uint256)" --args 0
node cli/keel.mjs preflight --sender <C> --fn "run(uint256)" --args 1
node cli/keel.mjs preflight --sender <A> --fn "run(uint256)" --args 1 --value 1
node cli/keel.mjs preflight --sender <A> --fn "ping()"
node cli/keel.mjs preflight --sender <A> --fn "run(uint256)" --args 1 --gas-limit 25000
node cli/keel.mjs boundaries --a <A> --b <B> --c <C>     # all of the isolation cases at once
```

`npm test` runs the same decisions against the starter kit's ChallengeSponsor and ReferenceApp on a local chain with chain id 688689, and checks that no budget moved and no block was produced. The live page runs the `run(0)`, Account C, value and 25000-gas rows in the browser.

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

Keel v2 is a reusable command-line tool and library. It refuses a bad sponsored draft before a signature (ungranted sender, reverting call, wrong target, wrong function, value, gas over the cap, budget too small, fee above the registry cap), sizes gas and fee so approval does not lock budget for nothing, audits a signed `0x53` envelope for its real signer, nonce and payer, and classifies a mined receipt as sponsor-paid, sender-charged decline, or approved-then-reverted. The attribution uses the sender balance, the per-account budget and `QuotaReserved`. It does not use the registry vault.

The cohort transactions above were broadcast once, with starter kit v0.20.0. Keel's own commands never sign. The agent gate example signs only when you run it with `--broadcast` and your own key in `KEEL_PRIVATE_KEY`.
