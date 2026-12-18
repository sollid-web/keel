// Runs Keel against the real ChallengeSponsor policy code on a local chain with chain id 688689.
// No keys, no Atlantic access needed. `npm test` runs this.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { parseUnits } from "ethers";
import { budgets, inspect, preflight, runBoundaries } from "../sdk/index.mjs";
import { GAS_CAP, startLocalChain } from "./localchain.mjs";

const run1 = `0xa444f5e9${"1".padStart(64, "0")}`;
const run0 = `0xa444f5e9${"0".padStart(64, "0")}`;
const cli = fileURLToPath(new URL("../cli/keel.mjs", import.meta.url));
const exec = promisify(execFile);

/** Atlantic receipt for B's control transaction: gasUsed 34266 for run(1) through ChallengeSponsor. */
const ATLANTIC_CONTROL_GAS_USED = 34_266n;

let lc;
let draft;
before(async () => {
  lc = await startLocalChain();
  draft = (over = {}) => ({ sponsor: lc.addresses.sponsor, sender: lc.addresses.a, to: lc.addresses.app, data: run1, ...over });
});
after(async () => {
  await lc?.stop();
});

const ids = (r, level) => r.checks.filter((c) => !level || c.level === level).map((c) => c.id);

test("allowed call with Keel's own sizing: send", async () => {
  const r = await preflight(lc.provider, draft());
  assert.equal(r.verdict, "send", JSON.stringify(r.checks));
  assert.equal(r.sponsorDecision.name, "Approved");
  assert.equal(r.willPay, true);
  assert.equal(r.quote.gasLimit, r.quote.suggestedGasLimit);
  assert.equal(r.quote.reserveWei, r.quote.gasLimit * r.quote.maxFeePerGas);
});

test("local fallback gas measurement is within 0.5% of the recorded control gasUsed", async () => {
  const r = await preflight(lc.provider, draft());
  const measured = r.quote.targetGas + r.quote.sponsorOverhead;
  const diff = measured > ATLANTIC_CONTROL_GAS_USED ? measured - ATLANTIC_CONTROL_GAS_USED : ATLANTIC_CONTROL_GAS_USED - measured;
  assert.ok(diff * 200n <= ATLANTIC_CONTROL_GAS_USED, `measured ${measured}, Atlantic used ${ATLANTIC_CONTROL_GAS_USED}`);
});

test("B's real draft (53477 gas at 10 gwei) is sendable but flagged for wasting budget", async () => {
  const r = await preflight(lc.provider, draft({ sender: lc.addresses.b, gasLimit: 53_477n, maxFeePerGas: parseUnits("10", "gwei") }));
  assert.equal(r.verdict, "warn");
  assert.ok(ids(r, "warn").includes("FEE_PADDING"));
  assert.ok(r.quote.suggestedGasLimit < 53_477n);
});

test("a padded gas limit is flagged with the budget it wastes", async () => {
  const r = await preflight(lc.provider, draft({ gasLimit: 250_000n }));
  assert.equal(r.verdict, "warn");
  assert.ok(ids(r, "warn").includes("GAS_PADDING"));
});

test("run(0): the sponsor would approve and burn budget; Keel refuses before signing", async () => {
  const r = await preflight(lc.provider, draft({ data: run0 }));
  assert.equal(r.sponsorDecision.name, "Approved");
  assert.equal(r.verdict, "refuse");
  const c = r.checks.find((x) => x.id === "TARGET_REVERTS");
  assert.match(c.message, /ZeroInput/);
});

test("account C was never granted: refused for budget", async () => {
  const r = await preflight(lc.provider, draft({ sender: lc.addresses.c }));
  assert.equal(r.verdict, "refuse");
  assert.equal(r.sponsorDecision.name, "InsufficientBudget");
  assert.ok(ids(r, "refuse").includes("BUDGET"));
});

test("C naming A in payerData still spends C's empty budget, not A's", async () => {
  const payerData = `0x${lc.addresses.a.slice(2).toLowerCase().padStart(64, "0")}${"1".padStart(64, "0")}`;
  const r = await preflight(lc.provider, draft({ sender: lc.addresses.c, payerData }));
  assert.equal(r.verdict, "refuse");
  assert.equal(r.sponsorDecision.name, "InsufficientBudget");
  assert.ok(ids(r, "info").includes("PAYER_DATA"));
});

test("wrong target, wrong function, value and gas over the cap are each refused", async () => {
  const cases = [
    [{ to: lc.addresses.registry }, "WrongTarget"],
    [{ data: `0xdeadbeef${"1".padStart(64, "0")}` }, "WrongSelector"],
    [{ value: 1n }, "NonZeroValue"],
    [{ gasLimit: GAS_CAP + 1n }, "GasLimitTooHigh"],
  ];
  for (const [over, name] of cases) {
    const r = await preflight(lc.provider, draft(over));
    assert.equal(r.verdict, "refuse", name);
    assert.equal(r.sponsorDecision.name, name);
  }
});

test("a draft signed for another chain is refused", async () => {
  const r = await preflight(lc.provider, draft({ chainId: 1n }));
  assert.equal(r.verdict, "refuse");
  assert.ok(ids(r, "refuse").includes("CHAIN"));
  assert.equal(r.sponsorDecision.name, "WrongChain");
});

test("a max fee above the registry cap is refused", async () => {
  const r = await preflight(lc.provider, draft({ maxFeePerGas: parseUnits("25", "gwei") }));
  assert.equal(r.verdict, "refuse");
  assert.ok(ids(r, "refuse").includes("VAULT_PRICE_CAP"));
});

test("a gas limit below what the call needs is refused", async () => {
  const r = await preflight(lc.provider, draft({ gasLimit: 21_100n }));
  assert.equal(r.verdict, "refuse");
  assert.ok(ids(r, "refuse").includes("GAS_FLOOR"));
});

test("a gas limit that covers the call but not willPay on top is refused", async () => {
  const probe = await preflight(lc.provider, draft());
  const between = probe.quote.targetGas + probe.quote.sponsorOverhead / 2n;
  const r = await preflight(lc.provider, draft({ gasLimit: between }));
  assert.equal(r.verdict, "refuse", JSON.stringify(r.checks));
  assert.ok(ids(r, "refuse").includes("GAS_FLOOR"));
});

test("a fresh account with budget but no PROS is not held back", async () => {
  const fresh = "0x00000000000000000000000000000000000f2e5a";
  await (await lc.contracts.sponsor.grantInitialBudget([fresh], 10n ** 16n)).wait();
  const r = await preflight(lc.provider, draft({ sender: fresh }));
  assert.equal(r.verdict, "send", JSON.stringify(r.checks));
  assert.ok(ids(r, "info").includes("SENDER_NEW"));
});

test("a sponsor with no code is refused", async () => {
  const r = await preflight(lc.provider, draft({ sponsor: lc.addresses.empty }));
  assert.equal(r.verdict, "refuse");
  assert.ok(ids(r, "refuse").includes("SPONSOR_CODE"));
});

test("all isolation boundaries hold, read-only", async () => {
  const before = await budgets(lc.provider, lc.addresses.sponsor, [lc.addresses.a, lc.addresses.b, lc.addresses.c]);
  const blockBefore = await lc.provider.getBlockNumber();
  const report = await runBoundaries(lc.provider, { sponsor: lc.addresses.sponsor, a: lc.addresses.a, b: lc.addresses.b, c: lc.addresses.c });
  assert.equal(report.ok, true, JSON.stringify(report.results.filter((r) => !r.pass), null, 1));
  assert.equal(report.passed, 9);
  const after = await budgets(lc.provider, lc.addresses.sponsor, [lc.addresses.a, lc.addresses.b, lc.addresses.c]);
  assert.deepEqual(after.accounts.map((x) => x.remainingWei), before.accounts.map((x) => x.remainingWei));
  assert.equal(await lc.provider.getBlockNumber(), blockBefore, "boundaries must not send anything");
});

test("inspect calls an ordinary mined transaction not-sponsored", async () => {
  const tx = await lc.signers.a.sendTransaction({ to: lc.addresses.app, data: run1 });
  await tx.wait();
  const { attribution } = await inspect(lc.provider, tx.hash, { sponsor: lc.addresses.sponsor });
  assert.equal(attribution.feeClass, "not-sponsored");
});

test("a paused sponsor is refused, then accepted after unpause", async () => {
  await (await lc.contracts.sponsor.setPaused(true)).wait();
  try {
    const r = await preflight(lc.provider, draft());
    assert.equal(r.verdict, "refuse");
    assert.equal(r.sponsorDecision.name, "Paused");
  } finally {
    await (await lc.contracts.sponsor.setPaused(false)).wait();
  }
  assert.equal((await preflight(lc.provider, draft())).verdict, "send");
});

test("CLI exit codes: 0 send, 2 warn, 3 refuse; --json parses", async () => {
  const base = ["--rpc", lc.rpc, "--sponsor", lc.addresses.sponsor];
  const code = async (args) => {
    try {
      const { stdout } = await exec("node", [cli, ...args, ...base]);
      return { code: 0, stdout };
    } catch (e) {
      return { code: e.code, stdout: e.stdout };
    }
  };
  assert.equal((await code(["preflight", "--sender", lc.addresses.a, "--fn", "run(uint256)", "--args", "1"])).code, 0);
  assert.equal((await code(["preflight", "--sender", lc.addresses.a, "--fn", "run(uint256)", "--args", "1", "--max-fee", "10"])).code, 2);
  assert.equal((await code(["preflight", "--sender", lc.addresses.a, "--fn", "run(uint256)", "--args", "0"])).code, 3);
  const j = await code(["boundaries", "--a", lc.addresses.a, "--b", lc.addresses.b, "--c", lc.addresses.c, "--json"]);
  assert.equal(j.code, 0);
  assert.equal(JSON.parse(j.stdout).ok, true);
  const bad = await code(["preflight", "--sender", "nope"]);
  assert.equal(bad.code, 1);
});

test("check-raw: a signed 0x53 envelope is audited for its real signer, payer and nonce", async () => {
  const { Wallet } = await import("ethers");
  const { preflightRaw, signSponsoredTransaction } = await import("../sdk/index.mjs");
  // The local chain's own throwaway key for A, generated by ganache at start-up. Not a real account.
  const wallet = new Wallet(lc.testKeyFor(lc.addresses.a));
  assert.equal(wallet.address, lc.addresses.a);
  const nonce = BigInt(await lc.provider.getTransactionCount(wallet.address, "pending"));
  const base = { chainId: 688689n, nonce, maxPriorityFeePerGas: 0n, maxFeePerGas: parseUnits("2", "gwei"), gasLimit: 42_000n, to: lc.addresses.app, value: 0n, data: run1, payer: lc.addresses.sponsor };

  const good = await preflightRaw(lc.provider, signSponsoredTransaction(wallet, base).raw, { sponsor: lc.addresses.sponsor });
  assert.equal(good.verdict, "send", JSON.stringify(good.checks));
  assert.equal(good.quote.sender, lc.addresses.a);

  const stale = await preflightRaw(lc.provider, signSponsoredTransaction(wallet, { ...base, nonce: nonce === 0n ? 0n : nonce - 1n }).raw);
  if (nonce > 0n) assert.ok(stale.checks.some((c) => c.id === "NONCE" && c.level === "refuse"));

  const wrongPayer = await preflightRaw(lc.provider, signSponsoredTransaction(wallet, { ...base, payer: lc.addresses.registry }).raw, { sponsor: lc.addresses.sponsor });
  assert.equal(wrongPayer.verdict, "refuse");
  assert.ok(wrongPayer.checks.some((c) => c.id === "PAYER"));

  const revert = await preflightRaw(lc.provider, signSponsoredTransaction(wallet, { ...base, data: run0 }).raw);
  assert.equal(revert.verdict, "refuse");
});
