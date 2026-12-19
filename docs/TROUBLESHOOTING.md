# Troubleshooting

Find the message you see, then the fix. Keel writes its own errors as `keel: <message>` on stderr and exits 1.

## Install and tests

| Problem | Cause | Fix |
| --- | --- | --- |
| Errors as soon as Keel starts | Node older than 20 | Install Node 20 or later. `node -v` to check. |
| `npm test` fails with `Cannot find package 'ganache'` or `'solc'` | Installed with `npm ci --omit=dev` | Run `npm ci` without `--omit=dev`. The tests and the offline demo need the dev dependencies. |
| `npm ci` says the lock file is out of sync | `package.json` was edited without updating the lock file | Use the committed files as they are, or run `npm install` once to refresh the lock. |
| A native-module warning from ganache during tests | ganache falls back to plain Node | Harmless. The tests mute it. |
| `npm audit` lists vulnerabilities | `ethers` depends on `ws`, and the dev tools have their own | `ws` is only used for WebSocket providers. Keel uses HTTP. The dev tools never run in the CLI. Nothing here blocks use. |
| Vercel fails with `vite: command not found` | The Vercel project still has the old Vite preset or build command saved. | `vercel.json` sets the build. If Vercel still runs Vite, set Framework Preset to **Other** and clear the Build Command and Output Directory overrides in the project settings, then redeploy. |

## Network and RPC

| Message | Cause | Fix |
| --- | --- | --- |
| `getaddrinfo ENOTFOUND`, `ECONNREFUSED`, `fetch failed`, timeouts | The RPC endpoint can't be reached | Check your connection. Try another endpoint with `--rpc <url>` or `export KEEL_RPC=<url>`. |
| HTTP 429, `Too Many Requests`, or commands that stall after a few runs | The public endpoint allows 500 requests every five minutes. `boundaries` alone makes a few hundred. | Use a dedicated ZAN or Alchemy Atlantic endpoint (`KEEL_RPC`), or wait five minutes. |
| `the RPC is chain N, not 688689` | `--rpc` points at another network | Point `--rpc` at Atlantic. Use `--chain-id` only if you mean to use another network. |
| `npm run prove` prints `FAIL` or errors on historical blocks | The endpoint isn't Atlantic, or it can't serve balances at past blocks | Use an Atlantic endpoint that serves historical state. |

## Input errors

| Message | Fix |
| --- | --- |
| `preflight needs --sender.` | Add `--sender 0x...`. |
| `invalid address` or `bad address checksum` | Check the address. Use all lower case, or the correct mixed-case checksum. |
| `run(uint256) takes 1 argument(s); got 0.` | Pass `--args` with one value per parameter, comma-separated. |
| `This sponsor does not publish an allowed target. Pass --to.` | Add `--to <target contract>`. |
| `Pass --selector; this sponsor does not publish one.` | For `boundaries` on a non-Challenge sponsor, add `--selector 0x12345678` and `--to`. |
| `check-raw needs a signed type 0x53 transaction` | Pass the raw signed envelope as hex starting `0x53`, not a hash. |
| `Expected 14 RLP fields in 0x53 envelope` | The hex isn't a complete signed `0x53` envelope. Re-export it from the signer. |
| `invalid address` from `check-raw` | The envelope has no `to` (contract creation). Keel does not support that. |
| `The node gave no fee data. Pass maxFeePerGas.` | Add `--max-fee <gwei>`. |
| `inspect needs a transaction hash.` | Pass a 32-byte hash: `0x` and 64 hex characters. |
| `No mined transaction 0x... on this chain.` | The hash is on another network, or not mined yet. Check `--rpc`, then wait and retry. |

## Preflight said "Do not send"

Read the first `✗` line. It is the most serious reason, and the sponsor's own reason comes first. The `fix:` line under it says what to change.

| Reason | What to do |
| --- | --- |
| Sponsor says `Paused` | Wait for the operator to unpause, or use another sponsor. |
| Sponsor says `WrongChain` | Sign for chain 688689. |
| Sponsor says `SenderMismatch` | Sign with the account whose budget you mean to use. |
| Sponsor says `NotSingleCall` | Send one call per transaction. |
| Sponsor says `WrongTarget` | Call the sponsor's allowed contract (`keel budget` shows it), or pay yourself. |
| Sponsor says `NonZeroValue` | Set value to 0. |
| Sponsor says `WrongSelector` | Call the sponsor's allowed function, or pay yourself. |
| Sponsor says `GasLimitTooHigh` or `GAS_CAP` | Lower the gas limit to the cap or below. Keel's suggestion is far smaller. |
| Sponsor says `InsufficientBudget` or `BUDGET` | Lower the gas limit or max fee so the reservation fits, or ask the operator for a top-up. An account that was never granted (C) always gets this. |
| `TARGET_REVERTS` | Fix the call first. If the sponsor approves a reverting call, the reservation is burned anyway. With value attached and no revert reason, the function is probably not payable. |
| `GAS_FLOOR` | Use Keel's suggested gas limit. A smaller one runs out of gas inside `willPay` or the call. |
| `FEE_TOO_LOW` | Raise the max fee to at least the base fee. Keel's suggestion is shown. |
| `VAULT_PRICE_CAP` | Lower the max fee to the sponsor's registry cap or below. |
| `VAULT_EMPTY` | The sponsor's pool is too low. Wait for the operator to refill it. |
| `NONCE` (check-raw) | Re-sign with the nonce Keel names. |
| `PAYER` (check-raw) | Re-sign naming the sponsor you expect as payer. |

## Preflight said "Sendable, with a cost you can avoid" (exit 2)

The transaction would work, but it locks more budget than it needs.

| Reason | What to do |
| --- | --- |
| `GAS_PADDING` | Use Keel's suggested gas limit. Approval reserves the limit, not the gas used. |
| `FEE_PADDING` | Use Keel's suggested max fee. The reservation uses the max fee. |
| `TARGET_CODE` | Check the target address. There is no contract there, so the call does nothing. |

`SENDER_NEW` and `PAYER_DATA` are information only and don't change the verdict.

## Keel said send, but the transaction was rejected

| What you see | Cause |
| --- | --- |
| The RPC refuses it with `TX_SPONSOR_BELOW_WATER_LEVEL` | The sponsor's locked pool is below the registry's water level (about 400 PROS at a 20 gwei cap). Keel does not check this yet. Not a policy decision. |
| `TX_SPONSOR_WITHDRAW_PENDING` | The sponsor started withdrawing its pool. Sponsorship stops until that ends. Keel does not check this yet. |
| `TX_DECODE_FAILED` | The envelope's `r` or `s` kept a leading zero byte. Sign with the starter kit's encoder (`signSponsoredTransaction`), which strips it. |
| Included with status 0 and the sponsor refused | State changed between preflight and inclusion, for example another transaction from the same account in the same block. Send one sponsored transaction per account at a time. |

## Boundaries didn't hold 9/9

| Failing case | Cause and fix |
| --- | --- |
| C names A in `payerData` | Expects C's budget to be zero. If C was granted or topped up, it returns Approved. Use an account the sponsor never granted as C. |
| Control A or B | That account has no budget left, or the sponsor is paused. Check `keel budget`. |
| Gas above the cap | Shown only when the sponsor publishes a cap. |
| Any case, after an RPC error | Rate limit. See HTTP 429 above. |

## Inspect says "unclear"

| Cause | What to do |
| --- | --- |
| Another transaction from the same sender in the same block | Balances moved for both. Attribute by hand from each receipt. |
| The payer has no per-account budget getter | Keel can't prove whose budget moved. It says so in the notes. |
| The endpoint can't read balances at past blocks | Use an endpoint with historical state. |

## Agent gate example

| Problem | Fix |
| --- | --- |
| `--broadcast reads your key from KEEL_PRIVATE_KEY` | Set `KEEL_PRIVATE_KEY` in your shell for that one command. Never commit it. |
| `--broadcast needs the live chain` | The local chain can't run `0x53` transactions. Drop `--local`. |
| `Pass --sender <address> for a dry run, or --local to run offline.` | Add one of them. |
| Waiting for a receipt times out | Atlantic is slow or the RPC dropped the transaction. Run `keel inspect <hash>` later before resending. |

Still stuck? Run the command again with `--json` and look at `checks[].message` and `checks[].fix` for every check, not only the first.

## Live page

| Problem | Fix |
| --- | --- |
| The badge says "Atlantic unreachable" | The public RPC is down or rate-limited. Open the footer's RPC setting and enter another Atlantic endpoint. The page also tries the site's own read-only relay. |
| A tool says "Couldn't reach Pharos Atlantic" | Same as above. The message lists what it tried. |
| Results differ from the README's numbers | The page reads the chain now. Budgets and fees change as accounts spend. |

