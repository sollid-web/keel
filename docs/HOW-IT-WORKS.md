# How Keel works

## The problem

On Pharos a sponsor contract pays gas for its users through native type `0x53` transactions. Three behaviours make that budget leak, and a receipt's status bit does not tell them apart:

1. Approval reserves `gasLimit × maxFeePerGas` from the sender's budget, not the gas actually used, and the difference is not returned.
2. If the sponsor approves and the target call then reverts, the reservation is still spent (a sponsored revert).
3. If the sponsor refuses, the transaction is still included and the **sender** pays the gas.

Keel answers the questions those raise: before signing, will the sponsor pay, how much will it lock, and will the transaction fail anyway? After mining, who paid?

## Preflight, step by step

`preflight` takes a draft (sender, sponsor, target, calldata, and optionally gas, fee, nonce, value, payerData) and makes only read calls.

1. **Chain and code.** Compares the draft's chain id with the endpoint's, and checks that the sponsor and target addresses hold contract code.
2. **Fee.** Without a fee in the draft, suggests `max(2 × baseFee + priority, eth_gasPrice)` from the latest block.
3. **Simulate the call.** `eth_call` and `eth_estimateGas` of the target, from the sender, exactly as the sender would call it. A revert here becomes `TARGET_REVERTS`, with the revert reason decoded where Keel can (for example `ZeroInput()`).
4. **Size the gas.** Asks the node to estimate the whole sponsored transaction: `eth_estimateGas` with `payer` and `payerData` set and `gas` held inside the sponsor's cap. Without that cap, Atlantic's default estimate limit fails the sponsor's `GasLimitTooHigh` rule and the estimate reverts. If the node gives no sponsored estimate (a local chain, or a node that ignores `payer`), Keel adds the plain call estimate to a separate estimate of the sponsor's `willPay` frame instead. Keel then adds 20% head-room. On Atlantic on 18 December 2026 the sponsored estimate for `run(1)` was 44564, so Keel suggested 53477, the gas limit on B's control receipt. That transaction used 34266: the node's estimate is the gas limit needed to run, not the gas finally charged.
5. **Ask the sponsor.** Builds the same 8-field `PaymentContext` the node builds from a signed envelope, then calls `checkPayment` (ChallengeSponsor's read-only preview, which gives a reason) and `willPay` with `from` set to the signer, the way the native frame calls it. The state change from `willPay` is thrown away.
6. **Gas checks** (only when the sponsor approves): `GAS_FLOOR` refuses a limit below what the sponsored transaction needs, because `willPay` runs first on the transaction's own gas and the transaction would run out of gas. `GAS_PADDING` warns when the limit is more than twice the suggestion. `GAS_CAP` refuses a limit above the sponsor's cap.
7. **Fee checks.** `FEE_TOO_LOW` below the base fee, `FEE_PADDING` above three times the suggestion.
8. **Budget.** Compares the reservation with the sender's remaining budget at this sponsor.
9. **Pool.** Compares the max fee with the sponsor's gas-price cap in the registry, and the locked pool with the reservation.
10. **Verdict.** Any refusal means "Do not send". Otherwise any warning means "Sendable, with a cost you can avoid". Otherwise "Safe to send".

`check-raw` decodes a signed envelope with the starter kit's own decoder, recovers the signer from the signature, and runs the same preflight with the envelope's own fields, plus nonce and payer checks.

## Fee attribution

`inspect` reads, for one mined transaction:

- type, gas limit, gas used, max fee and effective gas price
- the sender's PROS balance at the block before and at the inclusion block
- the payer's per-account budget (`remainingBudgetWei`, or `allowanceOf` on the older faucet sponsor) at those two blocks
- any `QuotaReserved` log for the sender

Then:

```text
quoted        = gasLimit × maxFeePerGas
fee           = gasUsed × effectiveGasPrice
sender debit  = balance before − balance after − value (value only if status is success)
budget debit  = budget before − budget after
```

| Class | Status | Budget debit | Sender debit | `QuotaReserved` |
| --- | --- | --- | --- | --- |
| `sponsor-paid` | 1 | = quoted | 0 | present, equals the budget debit |
| `sender-charged-rejection` | 0 | 0 | = fee | absent |
| `sponsored-revert` | 0 | = quoted | 0 | present |

Anything else is `unclear`, and a doctored number fails the checks. The shared registry pool is never used as evidence, because it is one pool for every sponsored user and moves whenever anyone is sponsored.

## What Keel adds to the starter kit's guard

The starter kit ships `SponsoredPreflightGuard` in `tracks/02-preflight-guard/`. It checks that the sender is activated and the sponsor pool is above a watermark, sizes gas from the sponsored estimate plus 20%, simulates, then signs.

Keel keeps the same gas method and adds:

- the sponsor's own decision and reason (`checkPayment`), and `willPay` called as the signer
- the sender's per-account budget against the reservation
- fee padding, the registry gas-price cap, and the per-transaction gas cap
- a gas floor that refuses limits too small for the call plus `willPay`
- audit of an already-signed envelope: real signer, nonce and payer
- fee attribution of any mined receipt
- the brief's isolation boundaries as one read-only command
- exit codes for CI and relayers, JSON output, and a library API
- it never signs, so it can sit in front of any signer

## Limits

- `checkPayment` and `willPay` read the latest state. Another transaction from the same sender in the same block can still change the answer. Send one sponsored transaction per account at a time.
- Budget, cap, target and selector come from ChallengeSponsor's public getters. On another sponsor Keel relies on `willPay` alone and says so.
- Sponsors that price from `block.basefee` instead of `ctx.maxFeePerGas` can look cheaper in an unpriced `eth_call` than on chain. ChallengeSponsor prices from `maxFeePerGas`, so this does not affect it.
- Keel does not check the registry's water level (about 400 PROS at a 20 gwei cap) or a pending sponsor withdrawal. The node rejects a transaction before inclusion in either case (`TX_SPONSOR_BELOW_WATER_LEVEL`, `TX_SPONSOR_WITHDRAW_PENDING`) even when Keel says send. These are not sponsor policy decisions.
- `inspect` compares balances between the block before and the inclusion block. Two transactions from the same sender in one block make the result `unclear`.
