# Keel

**Know before you sign whether a Pharos sponsor will pay, and how much of its budget the transaction will lock. After it is mined, know who paid.**

**Try it live: [keel-eight-olive.vercel.app](https://keel-eight-olive.vercel.app)** runs Keel's real preflight and fee attribution against Pharos Atlantic from your browser. Read-only: no wallet, no key, nothing is sent.

Keel is a preflight guard and fee-attribution tool for Pharos native sponsored transactions (type `0x53`). It is a command-line tool and a small JavaScript library. It reads the chain and asks the sponsor contract itself. It never needs a private key, and nothing it checks costs gas.

Pharos "Build Gasless" challenge. This implementation is Track 2 only: a reusable preflight tool and SDK. It is not a sponsor policy and not a gasless app.

## Implementation

The brief asks for one reusable deliverable, then three proofs. This implementation answers them in that order.

| What the brief asks | This implementation |
| --- | --- |
| Track 2. A preflight tool or SDK. | `keel` on the command line, and the `keel-pharos` library. It reads Atlantic. It does not sign. |
| Two boundaries. At least one on chain. | On chain: C is declined and pays, budget unchanged. On chain: A's `run(0)` is approved, then reverts, and the budget still drops. Before signing: `keel preflight` refuses that revert, an ungranted sender, the wrong contract, the wrong function, attached value, and gas over the cap. |
| One successful control from B. Not a boundary. | [`0x3a8d…3258`](https://atlantic.pharosscan.xyz/tx/0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258). Sponsor paid. Sender unchanged. |
| Source, `SUBMISSION_PROOF.md`, no private keys. | This repository. The proof file uses the brief's filename. `npm test` and `npm run prove` re-check it. No key is committed. |

An unchanged copy of the starter kit is not this implementation. The kit broadcasts. This implementation decides before a signature and attributes the receipt after.

## Why anyone would use it

On Pharos a sponsor contract pays gas for its users. That budget is real money, and three things quietly waste it. Keel's own receipts on Atlantic show each one:

| What happens | Real receipt | Cost |
| --- | --- | --- |
| Approval reserves `gasLimit × maxFeePerGas`, not the gas used. A padded draft locks far more than the chain charges. | B's control, [`0x3a8d…3258`](https://atlantic.pharosscan.xyz/tx/0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258) | Locked 0.00053477 PROS for a 0.000034266 PROS fee: **15.6×** |
| The sponsor approves, then the target call reverts. The reservation is burned anyway. | A's `run(0)`, [`0x81b1…db03`](https://atlantic.pharosscan.xyz/tx/0x81b1f09637389e99d6a9e96afbc7c89f53cdc343944968f3d8bed5a62748db03) | Locked 0.0015 PROS for a failed call: **43.8×** the fee |
| The sponsor refuses, but the transaction is still included, and the **sender** pays. | C's call, [`0xf640…be41`](https://atlantic.pharosscan.xyz/tx/0xf64029d9a33b53a0b232e4d220982fa95f6f99c40fd58e579442985a7cfcbe41) | The user pays for a "gasless" app |

A status of `0` does not tell you which of the last two happened. Keel does, before and after.

Who it is for:

- **Teams running a sponsor.** Put `keel preflight` in front of your relayer so bad drafts never reach the chain, and size gas so budgets last longer.
- **Apps and wallets that send sponsored transactions.** Tell the user "this one won't be sponsored, here's why" instead of charging them.
- **AI agents.** Gate every transaction an agent proposes. See [the agent gate](#agent-gate-builder-and-strict-auditor).
- **Support and ops.** `keel inspect <hash>` answers "who paid for this, and why did the budget move?"

## Quick start

Node 20 or later.

```bash
git clone https://github.com/sollid-web/keel && cd keel
npm ci                      # or: npm ci --omit=dev  for the CLI alone (only ethers)
npm test                    # 40 tests, offline, no keys
```

Point it at your own accounts on Atlantic. Every command below is read-only.

```bash
# Budgets: your A, B, C at ChallengeSponsor
node cli/keel.mjs budget 0xA... 0xB... 0xC...

# Should A send run(1)? Keel sizes gas and fee for you.
node cli/keel.mjs preflight --sender 0xA... --fn "run(uint256)" --args 1

# The isolation boundaries from the brief, against live state
node cli/keel.mjs boundaries --a 0xA... --b 0xB... --c 0xC...

# Who paid for a mined transaction
node cli/keel.mjs inspect 0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258

# Audit a signed 0x53 envelope before you broadcast it
node cli/keel.mjs check-raw 0x53f8...

# Re-read Keel's own four Atlantic receipts
npm run prove
```

`npm link` (or `npx .`) gives you a `keel` command. Use `--sponsor` and `--rpc` for any other sponsor or endpoint. `--json` on every command gives machine-readable output.

Exit codes: `0` safe to send or every check passed, `2` sendable but wasting budget, `3` do not send or a check failed, `1` Keel could not run.

## Documentation

| Guide | For |
| --- | --- |
| [docs/SETUP.md](docs/SETUP.md) | Install, RPC endpoint, and reproducing the results with fresh A/B/C accounts |
| [docs/USAGE.md](docs/USAGE.md) | Every command, option, output and exit code, JSON output, and the library API |
| [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md) | How preflight decides, how gas is sized, how fees are attributed, and what Keel adds to the starter kit's guard |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Error messages and their fixes |
| [Live page](https://keel-eight-olive.vercel.app) | Preflight, who paid and the four receipts, live in the browser. How it's built: [docs/USAGE.md](docs/USAGE.md#web-page) |
| [SUBMISSION_PROOF.md](SUBMISSION_PROOF.md), [evidence/](evidence/) | Receipts, quota snapshots and the fee-attribution write-up |

**Reviewers:** the public RPC allows 500 requests every five minutes, and `boundaries` uses a few hundred. Set `KEEL_RPC` to a dedicated Atlantic endpoint before running the live commands.

## What preflight checks

Keel builds the same 8-field `PaymentContext` the Pharos node builds from a signed `0x53` transaction, then asks the sponsor.

| Check | Refuses or warns when |
| --- | --- |
| `SPONSOR_DECISION` | ChallengeSponsor's `checkPayment` says anything but Approved, or `willPay` (called as the signer, the way the node calls it) returns false or reverts. Works on any `ISponsor`, not only ChallengeSponsor. |
| `TARGET_REVERTS` | The call itself reverts. A sponsored revert burns the reservation, so Keel refuses even when the sponsor would approve. |
| `GAS_FLOOR` | The gas limit is below what the whole sponsored transaction needs, the call plus `willPay`. Refused: it would run out of gas. |
| `GAS_PADDING` | The gas limit is more than twice what Keel measured, with the budget it wastes. |
| `FEE_PADDING`, `FEE_TOO_LOW` | Max fee far above what the chain charges (it is part of the reservation), or below the base fee. |
| `GAS_CAP` | Gas limit above the sponsor's per-transaction cap. |
| `BUDGET` | `gasLimit × maxFeePerGas` is more than the sender has left with this sponsor. |
| `VAULT_PRICE_CAP`, `VAULT_EMPTY` | Max fee above the sponsor's registry gas-price cap, or the sponsor's locked pool cannot cover the reservation. |
| `CHAIN`, `SPONSOR_CODE`, `TARGET_CODE` | Wrong chain, no sponsor contract, or no target contract. |
| `SENDER_NEW` | (info only) A sender with no PROS and no history: a refusal on chain would charge an account that cannot pay. |
| `NONCE`, `PAYER` | (`check-raw`) The envelope's nonce is used or ahead, or it names a payer other than the one you expect. |

**How Keel sizes gas.** It asks the node to estimate the sponsored transaction itself: `eth_estimateGas` with the payer set, and with `gas` held inside the sponsor's cap. Without that cap the same call reverts, because the node's default gas limit fails `GasLimitTooHigh`. On Atlantic, 18 December 2026, that estimate for `run(1)` was 44564. Keel adds 20% and suggests 53477. That is the gas limit on B's control receipt ([`0x3a8d…3258`](https://atlantic.pharosscan.xyz/tx/0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258)), which then used 34266. The node estimates about 30% above the gas that was used. Keel does not claim the estimate equals gas used. Adding the plain-call estimate to a separate `willPay` estimate suggested 63171 for the same draft and would lock more budget, so Keel uses it only when the node has no sponsored estimate. A local chain has no sponsored estimate; its fallback measurement is checked offline to within 0.5% of 34266, and that check is not the Atlantic result.

## Isolation boundaries

`keel boundaries` runs the brief's required boundaries without sending anything. For each case it records what the sponsor itself answers and what Keel decides:

| Boundary | Case | Sponsor answers | Keel |
| --- | --- | --- | --- |
| Control | A sends `run(1)` | Approved | send |
| Control | B sends `run(1)`, independent of A | Approved | send |
| A. Identity | C names A in `payerData` to spend A's budget | InsufficientBudget (budget is keyed to the signer) | refuse |
| A. Identity | C submits a context that claims sender A | `willPay` = false | n/a |
| A. Call isolation | Wrong target | WrongTarget | refuse |
| A. Call isolation | Wrong function | WrongSelector | refuse |
| A. Call isolation | 1 wei of value | NonZeroValue | refuse |
| A. Call isolation | Gas limit above the 300000 cap | GasLimitTooHigh | refuse |
| B. Fee attribution | `run(0)` | Approved | refuse: the call reverts |

The last row is the one that matters most. The sponsor would pay for it, and the budget would burn. Only a preflight that simulates the call catches it.

All nine hold in `npm test`, against the starter kit's ChallengeSponsor and ReferenceApp deployed on a local chain with chain id 688689. The test also checks that no budget moved and no block was produced. [SUBMISSION_PROOF.md](SUBMISSION_PROOF.md) has the live Atlantic receipts.

## Fee attribution

For a mined transaction Keel reads the type, gas limit, gas used, max fee and effective price, the sender's balance at the block before and the inclusion block, the payer's per-account budget at both blocks, and any `QuotaReserved` log.

```text
quoted        = gasLimit × maxFeePerGas
fee           = gasUsed × effectiveGasPrice
sender debit  = balance before − balance after − value (only if status is success)
budget debit  = budget before − budget after
```

| Class | Status | Budget debit | Sender debit | `QuotaReserved` |
| --- | --- | --- | --- | --- |
| `sponsor-paid` | 1 | = quoted | 0 | yes, and it equals the budget debit |
| `sender-charged-rejection` | 0 | 0 | = fee | no |
| `sponsored-revert` | 0 | = quoted | 0 | yes |

Anything else is reported as `unclear`, and a doctored number fails the checks. The shared registry vault is never used as evidence: it is one pool for every sponsored user and moves when anyone is sponsored.

## Agent gate: builder and strict auditor

[`examples/agent-gate.mjs`](examples/agent-gate.mjs) shows Keel as the auditor for an agent that proposes transactions. The builder makes the mistakes real planners make. The auditor is strict: it only ever fixes gas and fee sizing, re-checks once, and blocks everything else with Keel's reason. It never falls back to paying from the agent's own balance.

Output of `npm run demo`, trimmed:

```text
builder  → Record result 7  (copied a generous gas default)
auditor  ! GAS_PADDING, FEE_PADDING: resizing to Keel's suggestion and re-checking
auditor  ✓ approved: gas 41072, reserves 0.000082144 PROS

builder  → Record result 0  (0 is a value the app rejects)
auditor  ✗ blocked: The call reverts (ZeroInput()). If the sponsor approves it, the reserved budget is burned anyway: a sponsored revert.

builder  → Tip the app 1 wei  (attached value)
auditor  ✗ blocked: Sponsor says NonZeroValue. The call sends PROS along with it. The sponsor only pays for zero-value calls.

builder  → Health check  (a function the sponsor does not pay for)
auditor  ✗ blocked: Sponsor says WrongSelector. The sponsor does not pay for this function.

builder  → Record result 42
auditor  ✓ approved: gas 41072, reserves 0.000082144 PROS

2 approved, 3 blocked. Keel kept 0.002617856 PROS of sponsor budget from being locked for nothing.
```

That run is offline. On Atlantic: `node examples/agent-gate.mjs --sender 0xYou` for a dry run, or `KEEL_PRIVATE_KEY=... node examples/agent-gate.mjs --broadcast` to sign and send the approved calls with your own key, then attribute each receipt.

## Library

```js
import { connect, preflight, inspect, runBoundaries, CHALLENGE_SPONSOR } from "keel-pharos";

const provider = connect(); // Atlantic, chain id pinned
const r = await preflight(provider, {
  sponsor: CHALLENGE_SPONSOR,
  sender: "0xYourAccount",
  to: "0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983",
  data: "0xa444f5e9" + "1".padStart(64, "0"),
});
if (r.verdict !== "send") throw new Error(r.checks[0].message);
// r.quote.gasLimit and r.quote.maxFeePerGas are Keel's sizing; r.quote.reserveWei is what approval will lock.
```

Also exported: `preflightRaw`, `inspect`, `attribute` (pure), `budgets`, `askSponsor`, `buildContext`, and the starter kit's `signSponsoredTransaction` / `decodeSponsoredTransaction`.

## Limits

- `checkPayment` and `willPay` read the latest state. Another transaction from the same sender in the same block can still change the answer. Send one sponsored transaction per account at a time.
- The sponsor overhead is measured on the approval path. For a refused context Keel does not report gas sizing.
- Budget, cap, target and selector come from ChallengeSponsor's public getters. On another sponsor Keel falls back to `willPay` alone and says so.
- Keel does not yet check the registry's water level or a pending sponsor withdrawal. The node rejects a transaction before inclusion in either case, even when Keel says send. See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md#keel-said-send-but-the-transaction-was-rejected).

## Layout

```text
cli/        keel command
sdk/        library (ethers is the only runtime dependency)
examples/   agent gate
test/       unit tests on real Atlantic receipts, integration tests on a local chain
fixtures/   the starter kit's contracts, compiled, plus Keel's Atlantic receipts
docs/       setup, usage, how it works, troubleshooting
web/        the live page (static; loads sdk/ unchanged in the browser)
api/        read-only RPC relay for the page, refuses every write
scripts/    build-web.mjs, which builds the page into dist/
evidence/   quota snapshots and an index of the submission evidence
```

## Credits

`sdk/vendor/sponsored_tx.js` and the contracts in `fixtures/contracts/` come from the official [Pharos starter kit](https://github.com/code-tsao/pharos-sponsored-tx-challenge-starter-kit) under Apache-2.0. See [NOTICE](NOTICE). Everything else is Keel's.
