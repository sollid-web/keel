# Using Keel

Keel has two faces: the `keel` command and the `keel-pharos` JavaScript library. Both are read-only. Nothing in them signs or sends a transaction, and no private key is read.

- [Command line](#command-line)
- [Exit codes](#exit-codes)
- [Checks and what they mean](#checks-and-what-they-mean)
- [JSON output](#json-output)
- [Library](#library)
- [Agent gate example](#agent-gate-example)
- [Web page](#web-page)

## Command line

```text
keel preflight --sender <addr> [--to <addr>] (--data <hex> | --fn <sig> [--args a,b])
               [--value <wei>] [--gas-limit <n>] [--max-fee <gwei>] [--max-priority-fee <gwei>]
               [--nonce <n>] [--payer-data <hex>]
keel check-raw <signed 0x53 hex> [--sponsor <addr>]
keel inspect <txhash> [--sponsor <addr>]
keel budget <addr> [<addr> ...]
keel boundaries --a <addr> --b <addr> --c <addr> [--to <addr>] [--selector <0x...>] [--wrong-target <addr>]
keel prove
```

Options every command takes:

| Option | Default | Meaning |
| --- | --- | --- |
| `--sponsor <addr>` | ChallengeSponsor `0xfa219F1493D5ee63cEbC266327E40F0A299D431B` | The sponsor contract that would pay |
| `--rpc <url>` | `$KEEL_RPC`, else `https://atlantic.dplabs-internal.com` | JSON-RPC endpoint |
| `--chain-id <n>` | `688689` | Chain the endpoint must be on. Keel stops if the endpoint reports another. |
| `--json` | off | Print machine-readable JSON instead of text |
| `-h`, `--help` | | Print usage |

### preflight

Decides, before anything is signed, whether a sponsored (`0x53`) call should be sent, and how to size it.

```bash
# The allowed call, with Keel choosing gas limit and fee
node cli/keel.mjs preflight --sender 0xA... --fn "run(uint256)" --args 1

# Raw calldata instead of a signature
node cli/keel.mjs preflight --sender 0xA... --data 0xa444f5e90000000000000000000000000000000000000000000000000000000000000001

# Check a draft you already sized
node cli/keel.mjs preflight --sender 0xA... --fn "run(uint256)" --args 1 --gas-limit 53477 --max-fee 10
```

| Option | Meaning |
| --- | --- |
| `--sender` | Required. The account that will sign. Its budget is the one spent. |
| `--to` | Target contract. Omit it and Keel uses the sponsor's published allowed target. |
| `--fn`, `--args` | Function signature such as `run(uint256)` and comma-separated arguments. Keel encodes the calldata. |
| `--data` | Calldata as hex, instead of `--fn`. |
| `--value` | Value in wei. Default 0. |
| `--gas-limit` | Gas limit to check. Omit it and Keel uses its own suggestion. |
| `--max-fee`, `--max-priority-fee` | Fees in gwei. Omit them and Keel suggests a fee from the latest block. |
| `--nonce` | Nonce to check. Default: the sender's next pending nonce. |
| `--payer-data` | `payerData` bytes for the envelope. |

Text output starts with a verdict line, then one line per check, then the quote:

```text
✓ Safe to send as a sponsored transaction.

  ✓ Sponsor says Approved, and willPay returns true when called as the signer.
  ✓ Gas limit 53477 covers the sponsored estimate (44564).
  ✓ Reserves 0.00053477 PROS of 0.0185 PROS. ...

  sender     0x6bbb...
  sponsor    0xfa21... (Approved)
  call       0x8C8b... 0xa444f5e9
  gas limit  53477  (Keel suggests 53477)
  max fee    10 gwei  (Keel suggests 10 gwei)
  reserves   0.00053477 PROS of 0.0185 PROS
```

The figures depend on the chain at the time you run it.

### check-raw

Audits a signed `0x53` envelope before you broadcast it. Keel recovers the real signer from the signature, runs the full preflight with the envelope's own gas, fee, nonce and payer, then checks the nonce against the sender's next pending nonce.

```bash
node cli/keel.mjs check-raw 0x53f8... --sponsor 0xfa219F1493D5ee63cEbC266327E40F0A299D431B
```

With `--sponsor`, Keel also refuses an envelope that names a different payer. Contract-creation envelopes (no `to`) are not supported.

### inspect

Says who paid for a mined transaction and how much budget moved.

```bash
node cli/keel.mjs inspect 0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258
```

It reads the transaction type, gas limit, gas used, max fee and effective price, the sender's balance at the block before and the inclusion block, the payer's per-account budget at both blocks, and any `QuotaReserved` log. The class is one of:

| Class | Means |
| --- | --- |
| `sponsor-paid` | Status 1. Budget fell by gasLimit × maxFeePerGas. Sender paid nothing. |
| `sender-charged-rejection` | Status 0. The sponsor refused. Budget untouched. Sender paid gasUsed × price. |
| `sponsored-revert` | Status 0. The sponsor approved, the call reverted, and the reservation was burned anyway. |
| `not-sponsored` | Not a type `0x53` transaction. |
| `unclear` | The numbers fit none of the rules. See [TROUBLESHOOTING.md](TROUBLESHOOTING.md#inspect-says-unclear). |

### budget

A read-only snapshot of several accounts at one sponsor: each account's remaining budget, whether it was ever granted, its own PROS balance and nonce, plus the sponsor's pause state, allowed call, gas cap and registry pool.

```bash
node cli/keel.mjs budget 0xA... 0xB... 0xC...
node cli/keel.mjs budget 0xA... 0xB... 0xC... --json > quota-snapshot.json
```

### boundaries

Runs the challenge brief's isolation boundaries against live state without sending anything. For each case it records what the sponsor answers (`checkPayment`, and `willPay` called as the signer) and what Keel decides.

```bash
node cli/keel.mjs boundaries --a 0xA... --b 0xB... --c 0xC...
```

| Case | Sponsor should answer | Keel should say |
| --- | --- | --- |
| A sends the allowed call | Approved | send |
| B sends the allowed call | Approved | send |
| C names A in `payerData` | InsufficientBudget (budgets follow the signer) | refuse |
| C submits a context claiming sender A | `willPay` false | n/a |
| A calls another contract | WrongTarget | refuse |
| A calls another function | WrongSelector | refuse |
| A attaches 1 wei | NonZeroValue | refuse |
| A asks for gas above the cap | GasLimitTooHigh | refuse |
| A sends `run(0)` | Approved | refuse (the call reverts) |

`--to` and `--selector` override the sponsor's published target and function. `--wrong-target` picks the contract used for the wrong-target case (default: the sponsor itself).

### prove

Re-reads Keel's four recorded Atlantic receipts and checks each still classifies as recorded. Exits 0 only if all four pass. The hashes are in `cli/pinned.mjs` and `fixtures/atlantic-receipts.json`.

```bash
npm run prove
```

## Exit codes

| Code | preflight, check-raw | inspect, boundaries, prove | budget |
| --- | --- | --- | --- |
| 0 | Safe to send | Every check passed | Always, when it ran |
| 2 | Sendable, but it wastes budget (warn) | | |
| 3 | Do not send | A check failed | |
| 1 | Keel could not run: bad input, RPC down, wrong chain | same | same |

A relayer can gate on these: send on 0, resize on 2, block on 3, retry or alert on 1.

## Checks and what they mean

Each preflight check has a level: `refuse`, `warn`, `pass` or `info`. Any refuse makes the verdict "Do not send". Otherwise any warn makes it "Sendable, with a cost you can avoid".

| Check | Level when it fires | Meaning |
| --- | --- | --- |
| `SPONSOR_DECISION` | refuse | The sponsor's `checkPayment` said anything but Approved, or `willPay` returned false or reverted. The message carries the sponsor's own reason. |
| `TARGET_REVERTS` | refuse | The call itself reverts. A sponsored revert burns the reservation, so Keel refuses even when the sponsor would approve. |
| `GAS_FLOOR` | refuse | The gas limit is below what the whole sponsored transaction needs (the call plus `willPay`). It would run out of gas. |
| `GAS_CAP` | refuse | The gas limit is above the sponsor's per-transaction cap. |
| `BUDGET` | refuse | gasLimit × maxFeePerGas is more than the sender has left with this sponsor. |
| `FEE_TOO_LOW` | refuse | The max fee is below the current base fee. |
| `VAULT_PRICE_CAP` | refuse | The max fee is above the sponsor's gas-price cap in the registry. |
| `VAULT_EMPTY` | refuse | The sponsor's locked pool cannot cover this reservation. |
| `CHAIN` | refuse | The draft names another chain id than the endpoint's. |
| `SPONSOR_CODE` | refuse | There is no contract at the sponsor address. |
| `NONCE`, `PAYER` | refuse or warn | (`check-raw` only) The nonce is used or ahead, or the envelope names another payer. |
| `GAS_PADDING` | warn | The gas limit is more than twice Keel's suggestion. The extra is locked for nothing. |
| `FEE_PADDING` | warn | The max fee is more than three times what the chain charges now. |
| `TARGET_CODE` | warn | There is no contract at the target address. |
| `SENDER_NEW` | info | The sender has no PROS and has never sent. If the sponsor refused on chain, the sender could not pay the fee. |
| `PAYER_DATA` | info | `payerData` is set. Keel checked the signer's budget, which is the one a signer-keyed sponsor spends. |

## JSON output

`--json` prints one JSON document. Big numbers are decimal strings.

| Command | Top-level keys |
| --- | --- |
| preflight | `verdict`, `title`, `checks[]` (`id`, `level`, `message`, `fix`), `quote` (gas, fee, reserve, suggestions, `sponsoredEstimate`), `sponsorDecision`, `willPay` |
| check-raw | as preflight, plus `envelope` (`hash`, `sender`, `payer`, `upfrontMaxCostWei`) |
| inspect | `receipt` (the raw facts), `attribution` (`feeClass`, `paidBy`, `quotedWei`, `actualFeeWei`, `senderDebitWei`, `budgetDebitWei`, `checks[]`, `ok`, `notes[]`) |
| budget | `sponsor`, `block`, `paused`, `allowedTarget`, `allowedSelector`, `maxGasLimitPerTx`, `vault`, `accounts[]` |
| boundaries | `sponsor`, `target`, `selector`, `chainId`, `accounts`, `budgets`, `results[]`, `passed`, `total`, `ok` |
| prove | `ok`, `rows[]` |

## Library

```js
import { connect, preflight, preflightRaw, inspect, attribute, budgets, runBoundaries, CHALLENGE_SPONSOR } from "keel-pharos";

const provider = connect(); // Atlantic. connect({ rpc, chainId }) for another endpoint.

const r = await preflight(provider, {
  sponsor: CHALLENGE_SPONSOR,
  sender: "0xYourAccount",
  to: "0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983",
  data: "0xa444f5e9" + "1".padStart(64, "0"),
});
if (r.verdict === "refuse") throw new Error(r.checks[0].message);
// Sign with r.quote.gasLimit and r.quote.maxFeePerGas. r.quote.reserveWei is what approval locks.
```

| Export | What it does |
| --- | --- |
| `preflight(provider, draft)` | The preflight above. `draft`: `sponsor`, `sender`, `to`, `data`, optional `value`, `gasLimit`, `maxFeePerGas`, `maxPriorityFeePerGas`, `nonce`, `chainId`, `payerData`. |
| `preflightRaw(provider, rawHex, { sponsor })` | `check-raw` as a function. |
| `inspect(provider, hash, { sponsor })` | Loads a receipt and attributes it. Returns `{ receipt, attribution }`. |
| `attribute(receipt)` | Pure fee attribution from numbers you already have. No RPC. |
| `budgets(provider, sponsor, accounts)` | The `budget` snapshot. |
| `runBoundaries(provider, { sponsor, a, b, c, target, selector, wrongTarget })` | The `boundaries` report. |
| `askSponsor(provider, sponsor, ctx, { from })` | Calls `willPay` (as `from`) and `checkPayment` for a context. |
| `buildContext(fields)` | Builds the 8-field `PaymentContext` the node builds from a `0x53` envelope. |
| `readSponsorState(provider, sponsor, account)` | Everything a sponsor publishes about itself and one account. |
| `signSponsoredTransaction`, `decodeSponsoredTransaction` | The starter kit's `0x53` encoder and decoder, unchanged. |
| `connect({ rpc, chainId })` | An ethers provider pinned to the chain id. It does not check the endpoint's chain id itself; call `provider.send("eth_chainId", [])` once if that matters, as the CLI does. |

## Agent gate example

[`examples/agent-gate.mjs`](../examples/agent-gate.mjs) puts Keel in front of an agent that proposes transactions. Keel audits each proposal before it is signed: it resizes only gas and fee, re-checks once, and blocks everything else with Keel's reason.

```bash
npm run demo                                                   # offline, local copy of the sponsor
node examples/agent-gate.mjs --sender 0xYou                    # live Atlantic, dry run, no key
KEEL_PRIVATE_KEY=0x... node examples/agent-gate.mjs --broadcast  # live Atlantic, signs and sends approved calls
```

Options: `--sponsor`, `--target`, `--rpc` (or `KEEL_RPC`). `--broadcast` reads the key from `KEEL_PRIVATE_KEY` only, never prints or stores it, and spends real sponsor budget. The local chain cannot run `0x53` transactions, so `--broadcast` does not work with `--local`. Unlike the CLI, the example does not check the endpoint's chain id.

## Web page

The live page at [keel-eight-olive.vercel.app](https://keel-eight-olive.vercel.app) runs the same `sdk/` code in the browser. It has four live parts:

- **Live check** (top of the page). Runs `preflight` on four fixed cases: A's normal call, A's `run(0)`, C (never approved) and A with a 250,000 gas limit, and shows the verdict in plain words.
- **Before you sign.** Runs `preflight` for Account A, B, C or any address, on `run(1)`, `run(0)`, `run(1)` with value, a too-small gas limit, or a padded one.
- **After it lands.** Runs `inspect` on any Atlantic hash, or on the four recorded receipts.
- **Evidence.** Re-reads the four recorded receipts from Atlantic, like `npm run prove`.

How it's built and served:

| Piece | Where | Notes |
| --- | --- | --- |
| Page | `web/index.html`, `web/styles.css`, `web/app.js` | Plain HTML, CSS and a JavaScript module. No framework. Fonts in `web/fonts/` (Funnel Display and Funnel Sans, SIL Open Font License, `web/fonts/OFL.txt`). |
| Library | `sdk/`, copied unchanged | Loaded through an import map that points `ethers` at `vendor/ethers.min.js`. |
| Build | `node scripts/build-web.mjs` (or `npm run build:web`) | Writes `dist/`. Needs `ethers` installed. |
| RPC | the browser calls Atlantic directly | If that fails, the page falls back to `/api/rpc` on the same site. |
| Relay | `api/rpc.js` | A Vercel function that forwards only read methods (`eth_call`, `eth_getBalance`, `eth_getTransactionReceipt` and similar) and refuses everything else, including `eth_sendRawTransaction`. Set `ATLANTIC_RPC_URL` to use a dedicated endpoint. |
| Hosting | `vercel.json` | Install `npm ci --omit=dev`, build `node scripts/build-web.mjs`, output `dist`, no framework. |

To preview it on your machine:

```bash
npm run build:web
npx serve dist        # or any static file server; the relay only runs on Vercel
```

The footer's RPC setting lets a visitor point the page at another Atlantic endpoint. It is stored in their own browser only.

