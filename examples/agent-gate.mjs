#!/usr/bin/env node
/**
 * Builder + strict auditor: an agent proposes sponsored calls, Keel audits every one before
 * anything is signed.
 *
 *   node examples/agent-gate.mjs --local                 offline, on a local copy of the sponsor
 *   node examples/agent-gate.mjs --sender 0xYourAddress  live Atlantic, dry run, no key
 *   KEEL_PRIVATE_KEY=0x... node examples/agent-gate.mjs --broadcast
 *                                                        live Atlantic, signs with your own key
 *
 * The auditor is strict on purpose:
 *   - send   → the call goes ahead as proposed
 *   - warn   → only budget sizing is wrong; the auditor applies Keel's suggested gas and fee,
 *              re-audits once, and sends only if the second answer is send
 *   - refuse → blocked, with Keel's reason handed back to the builder. The auditor never edits
 *              the call itself, and never falls back to paying from the agent's own balance.
 * The key is read from the environment only, used to sign, and never printed or stored.
 */
import { parseArgs } from "node:util";
import { Interface, Wallet, getAddress } from "ethers";
import { CHALLENGE_SPONSOR, REFERENCE_APP, connect, inspect, preflight, pros, signSponsoredTransaction } from "../sdk/index.mjs";

const { values: v } = parseArgs({
  options: {
    local: { type: "boolean", default: false },
    broadcast: { type: "boolean", default: false },
    sender: { type: "string" },
    sponsor: { type: "string" },
    target: { type: "string" },
    rpc: { type: "string" },
  },
});

const app = new Interface(["function run(uint256 input)", "function ping()"]);

/** The builder. A stand-in for an LLM planner, with the mistakes such planners make. */
function builder(target) {
  return [
    { intent: "Record result 7", to: target, data: app.encodeFunctionData("run", [7n]), gasLimit: 250_000n, maxFeePerGas: 10_000_000_000n, note: "copied a generous gas default" },
    { intent: "Record result 0", to: target, data: app.encodeFunctionData("run", [0n]), note: "0 is a value the app rejects" },
    { intent: "Tip the app 1 wei", to: target, data: app.encodeFunctionData("run", [1n]), value: 1n, note: "attached value" },
    { intent: "Health check", to: target, data: app.encodeFunctionData("ping"), note: "a function the sponsor does not pay for" },
    { intent: "Record result 42", to: target, data: app.encodeFunctionData("run", [42n]) },
  ];
}

const say = (s = "") => process.stdout.write(`${s}\n`);

async function main() {
  let provider;
  let sponsor;
  let sender;
  let target;
  let wallet = null;
  let stop = async () => {};

  if (v.local) {
    const { startLocalChain } = await import("../test/localchain.mjs");
    const lc = await startLocalChain();
    provider = lc.provider;
    sponsor = lc.addresses.sponsor;
    sender = lc.addresses.a;
    target = lc.addresses.app;
    stop = () => lc.stop();
    if (v.broadcast) throw new Error("--broadcast needs the live chain; the local chain cannot run 0x53 transactions.");
  } else {
    provider = connect({ rpc: v.rpc ?? process.env.KEEL_RPC });
    sponsor = getAddress(v.sponsor ?? CHALLENGE_SPONSOR);
    target = getAddress(v.target ?? REFERENCE_APP);
    if (v.broadcast) {
      const key = process.env.KEEL_PRIVATE_KEY;
      if (!key) throw new Error("--broadcast reads your key from KEEL_PRIVATE_KEY. Nothing was sent.");
      wallet = new Wallet(key, provider);
      sender = wallet.address;
    } else {
      if (!v.sender) throw new Error("Pass --sender <address> for a dry run, or --local to run offline.");
      sender = getAddress(v.sender);
    }
    stop = async () => provider.destroy();
  }

  say(`Builder + strict auditor. Sender ${sender}, sponsor ${sponsor}. ${v.broadcast ? "BROADCAST: approved calls are signed and sent." : "Dry run: nothing is signed or sent."}`);
  say();

  let sent = 0;
  let blocked = 0;
  let savedWei = 0n;
  let nonceOffset = 0n;

  for (const proposal of builder(target)) {
    say(`builder  → ${proposal.intent}${proposal.note ? `  (${proposal.note})` : ""}`);
    const base = { sponsor, sender, to: proposal.to, data: proposal.data, value: proposal.value ?? 0n, gasLimit: proposal.gasLimit, maxFeePerGas: proposal.maxFeePerGas };
    let pending = BigInt(await provider.getTransactionCount(sender, "pending"));
    if (!v.broadcast) pending += nonceOffset;
    let audit = await preflight(provider, { ...base, nonce: pending });

    if (audit.verdict === "warn") {
      const sizingOnly = audit.checks.filter((c) => c.level === "warn").every((c) => ["GAS_PADDING", "FEE_PADDING"].includes(c.id));
      const before = audit.quote.reserveWei;
      if (sizingOnly) {
        say(`auditor  ! ${audit.checks.filter((c) => c.level === "warn").map((c) => c.id).join(", ")}: resizing to Keel's suggestion and re-checking`);
        audit = await preflight(provider, { ...base, nonce: pending, gasLimit: audit.quote.suggestedGasLimit, maxFeePerGas: audit.quote.suggestedMaxFeePerGas });
        if (audit.verdict === "send") savedWei += before - audit.quote.reserveWei;
      }
    }

    if (audit.verdict !== "send") {
      blocked += 1;
      const reason = audit.checks.find((c) => c.level === "refuse") ?? audit.checks.find((c) => c.level === "warn");
      if (audit.sponsorDecision?.name === "Approved" && audit.checks.some((c) => c.id === "TARGET_REVERTS")) savedWei += audit.quote.reserveWei;
      say(`auditor  ✗ blocked: ${reason?.message ?? audit.title}`);
      if (reason?.fix) say(`           back to builder: ${reason.fix}`);
      if (audit.checks.some((c) => c.id === "BUDGET" && c.level === "refuse")) {
        say("auditor  ■ budget is spent. Stopping here; the agent does not pay from its own balance.");
        break;
      }
      say();
      continue;
    }

    say(`auditor  ✓ approved: gas ${audit.quote.gasLimit}, reserves ${pros(audit.quote.reserveWei)}`);
    if (wallet) {
      const signed = signSponsoredTransaction(wallet, {
        chainId: audit.quote.chainId,
        nonce: audit.quote.nonce,
        maxPriorityFeePerGas: audit.quote.maxPriorityFeePerGas,
        maxFeePerGas: audit.quote.maxFeePerGas,
        gasLimit: audit.quote.gasLimit,
        to: audit.quote.to,
        value: 0n,
        data: proposal.data,
        payer: sponsor,
      });
      const hash = await provider.send("eth_sendRawTransaction", [signed.raw]);
      say(`sent     ${hash}`);
      await provider.waitForTransaction(hash, 1, 120_000);
      const { attribution } = await inspect(provider, hash, { sponsor });
      say(`keel     ${attribution.feeClass}: ${attribution.headline}`);
    } else {
      nonceOffset += 1n;
    }
    sent += 1;
    say();
  }

  say(`${sent} approved, ${blocked} blocked. Keel kept ${pros(savedWei)} of sponsor budget from being locked for nothing.`);
  await stop();
}

main().catch((error) => {
  process.stderr.write(`agent-gate: ${error.shortMessage ?? error.message}\n`);
  process.exit(1);
});
