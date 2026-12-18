# Setting up Keel

This guide takes you from a fresh machine to a working `keel` command, then shows how a reviewer reproduces Keel's results with fresh challenge accounts.

## Requirements

| Need | Version or value |
| --- | --- |
| Node.js | 20 or later (tested on 22) |
| npm | the one that ships with Node |
| Network | Pharos Atlantic testnet, chain id `688689` |
| Keys | none. Keel never reads a private key. Only the optional `--broadcast` mode of the agent example signs. |

## Install

```bash
git clone https://github.com/sollid-web/keel
cd keel
npm ci
```

`npm ci` installs `ethers` (the only runtime dependency) plus `ganache` and `solc`, which the offline tests use. If you only want the command-line tool, `npm ci --omit=dev` is enough, but `npm test` and `npm run demo` then will not run.

Check the install offline. This needs no network and no keys:

```bash
npm test
```

Expected: `# pass 37`, `# fail 0`. The tests deploy the starter kit's own `ChallengeSponsor` and `ReferenceApp` on a local chain with chain id 688689 and run every check against them.

## Make `keel` a command (optional)

```bash
npm link          # then: keel --help
# or, without linking:
node cli/keel.mjs --help
npx . --help
```

Every example in these docs uses `node cli/keel.mjs`, which works without linking.

## Choose an RPC endpoint

Keel reads Atlantic through JSON-RPC. The default is the public endpoint `https://atlantic.dplabs-internal.com`.

The public endpoint allows 500 requests every five minutes. One `keel boundaries` run makes a few hundred requests, so a reviewer running several commands in a row can hit that limit. The challenge page recommends a dedicated ZAN or Alchemy endpoint for verification scripts. Set it once:

```bash
export KEEL_RPC="https://your-atlantic-endpoint"
```

or pass `--rpc <url>` on any command. Keel checks the endpoint's chain id against `688689` before it does anything else and stops if they differ. Use `--chain-id` only if you deliberately point Keel at another network.

## Confirm the live proof

```bash
npm run prove
```

This re-reads Keel's four recorded Atlantic receipts (B's control and three boundaries) and exits 0 only if each still classifies as recorded. Expected last line: `PASS`.

## Reproduce with fresh accounts

Reviewers reproduce entries with their own A, B and C accounts. Every command below is read-only: nothing is signed or sent, and no budget moves.

Replace the addresses with your own:

```bash
A=0xYourAccountA
B=0xYourAccountB
C=0xYourAccountC

# 1. Starting budgets and balances (your initial quota snapshot)
node cli/keel.mjs budget $A $B $C
node cli/keel.mjs budget $A $B $C --json > my-quota-snapshot.json

# 2. Should A send run(1)? Keel sizes gas and fee and asks the sponsor.
node cli/keel.mjs preflight --sender $A --fn "run(uint256)" --args 1

# 3. A revert the sponsor would still charge for: Keel refuses before signing
node cli/keel.mjs preflight --sender $A --fn "run(uint256)" --args 0

# 4. All isolation boundaries from the brief at once
node cli/keel.mjs boundaries --a $A --b $B --c $C

# 5. Who paid for any mined transaction, including your own B control
node cli/keel.mjs inspect 0xYourTxHash
```

What to expect:

- `budget` shows A and B with their grants and C with `budget 0.0 PROS (never granted)`.
- Step 2 prints `Safe to send` (exit 0).
- Step 3 prints `Do not send` with `The call reverts (ZeroInput())` (exit 3).
- Step 4 prints `9/9 boundaries hold`. It needs C to be an account the sponsor never granted, which is how the challenge sets C up.
- Step 5 classifies the receipt as `sponsor-paid`, `sender-charged-rejection`, `sponsored-revert` or `not-sponsored`.

## Run the agent example

```bash
npm run demo                                         # offline, on a local copy of the sponsor
node examples/agent-gate.mjs --sender $A             # live Atlantic, dry run, no key
```

Expected offline result: `2 approved, 3 blocked`. To sign and send the approved calls with your own key, see [USAGE.md](USAGE.md#agent-gate-example). That mode spends real sponsor budget.

## Next

- [USAGE.md](USAGE.md): every command, option, output and exit code, and the library API.
- [HOW-IT-WORKS.md](HOW-IT-WORKS.md): how preflight decides, how gas is sized, how fees are attributed.
- [TROUBLESHOOTING.md](TROUBLESHOOTING.md): error messages and their fixes.
