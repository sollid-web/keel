// Pure checks: no chain needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Interface, id } from "ethers";
import { DECISIONS, SPONSOR_ABI, QUOTA_RESERVED_TOPIC, attribute, buildContext, describeDecision, decodeSettlement, nameRevert, pros, gwei } from "../sdk/index.mjs";
import { PINNED } from "../cli/pinned.mjs";

const { receipts } = JSON.parse(readFileSync(new URL("../fixtures/atlantic-receipts.json", import.meta.url), "utf8"));
const sponsorSource = readFileSync(new URL("../fixtures/contracts/ChallengeSponsor.sol", import.meta.url), "utf8");

test("ABI matches the Pharos ISponsor interface", () => {
  const iface = new Interface(SPONSOR_ABI);
  assert.equal(iface.getFunction("willPay").selector, "0x1e0cf379");
  assert.equal(iface.getEvent("QuotaReserved").topicHash, QUOTA_RESERVED_TOPIC);
  assert.equal(QUOTA_RESERVED_TOPIC, id("QuotaReserved(address,uint64,uint256,uint256)"));
});

test("decision table follows ChallengeSponsor.Decision in order", () => {
  const body = sponsorSource.match(/enum Decision \{([^}]*)\}/)[1];
  const names = body.split(",").map((s) => s.trim()).filter(Boolean);
  assert.deepEqual(DECISIONS.map((d) => d.name), names);
  for (const d of DECISIONS.slice(1)) assert.ok(d.fix, `${d.name} needs a fix`);
  assert.equal(describeDecision(42).name, "Unknown(42)");
});

for (const r of receipts) {
  test(`Atlantic receipt classifies: ${r.label} → ${r.expect}`, () => {
    const a = attribute(r);
    assert.equal(a.feeClass, r.expect);
    assert.equal(a.ok, true, JSON.stringify(a.checks));
  });
}

test("sponsor-paid locks the quote, not the fee: B control locked 15.6× the charge", () => {
  const a = attribute(receipts[0]);
  assert.equal(a.quotedWei, 534_770_000_000_000n);
  assert.equal(a.actualFeeWei, 34_266_000_000_000n);
  assert.equal(a.budgetDebitWei, a.quotedWei);
  assert.equal(a.senderDebitWei, 0n);
  assert.match(a.notes[0], /15\.6×/);
});

test("sponsored revert burns the full reservation: run(0) locked 43.8× the charge", () => {
  const a = attribute(receipts[3]);
  assert.equal(a.paidBy, "sponsor");
  assert.match(a.notes[0], /43\.8×/);
});

test("rejection leaves the budget alone and charges the sender exactly gasUsed × price", () => {
  const a = attribute(receipts[1]);
  assert.equal(a.budgetDebitWei, 0n);
  assert.equal(a.senderDebitWei, 29_120n * 1_000_000_000n);
  assert.equal(a.paidBy, "sender");
});

test("a doctored receipt is caught", () => {
  const forged = { ...receipts[0], budgetAfter: "9500000000000000" };
  const a = attribute(forged);
  assert.equal(a.ok, false);
  assert.notEqual(a.feeClass, "sponsor-paid");
});

test("a log that disagrees with storage fails the log check", () => {
  const forged = { ...receipts[0], settlement: { ...receipts[0].settlement, charged: "1" } };
  const a = attribute(forged);
  assert.equal(a.checks.find((c) => c.id === "log").pass, false);
});

test("a normal transaction is not called sponsored", () => {
  const a = attribute({ ...receipts[0], type: "0x2", settlement: null, budgetAfter: receipts[0].budgetBefore });
  assert.equal(a.feeClass, "not-sponsored");
  assert.equal(a.ok, false);
});

test("decodeSettlement reads QuotaReserved for the sender only", () => {
  const log = {
    address: "0xfa219F1493D5ee63cEbC266327E40F0A299D431B",
    topics: [QUOTA_RESERVED_TOPIC, `0x${"0".repeat(24)}3a8216111948cbaa4b0a7dec2864754ae1cd520c`, `0x${"1".padStart(64, "0")}`],
    data: `0x${(534770000000000n).toString(16).padStart(64, "0")}${(9465230000000000n).toString(16).padStart(64, "0")}`,
  };
  const s = decodeSettlement([log], "0x3A8216111948cbAA4b0a7dec2864754Ae1Cd520c");
  assert.equal(s.charged, 534770000000000n);
  assert.equal(s.remaining, 9465230000000000n);
  assert.equal(decodeSettlement([log], "0x0A1E9b2e4667C92ae7650beAED7191EaE70998BC"), null);
});

test("buildContext produces the 8-field tuple the node builds", () => {
  const ctx = buildContext({ chainId: 688689, sender: "0x6bbb0a68a299f7ba0d6e68f46680fdca877c9804", nonce: 3, gasLimit: 41072, maxFeePerGas: 2n * 10n ** 9n, to: "0x8c8bd92385a2945b1c9dc3e6e33b4b24e09c0983", data: "0xa444f5e9" });
  assert.equal(ctx.sender, "0x6bbb0A68a299f7BA0D6E68f46680FDca877C9804");
  assert.equal(ctx.calls.length, 1);
  assert.equal(ctx.calls[0].value, 0n);
  assert.equal(ctx.payerData, "0x");
  assert.throws(() => buildContext({ ...ctx, sender: "not-an-address", to: ctx.calls[0].to }));
});

test("revert names and units read plainly", () => {
  assert.equal(nameRevert("0xaf458c07"), "ZeroInput()");
  assert.equal(nameRevert("0x"), "no reason given");
  assert.equal(nameRevert("0x08c379a0" + "20".padStart(64, "0") + "4".padStart(64, "0") + Buffer.from("nope").toString("hex").padEnd(64, "0")), '"nope"');
  assert.match(nameRevert("0x12345678"), /custom error 0x12345678/);
  assert.equal(pros(534770000000000n), "0.00053477 PROS");
  assert.equal(gwei(1_500_000_000n), "1.5 gwei");
});

test("keel prove pins the same receipts as the fixtures", () => {
  assert.deepEqual(PINNED.map((p) => [p.hash, p.expect]), receipts.map((r) => [r.hash, r.expect]));
});

test("evidence/quota-snapshots.json agrees with the recorded Atlantic receipts", () => {
  const snap = JSON.parse(readFileSync(new URL("../evidence/quota-snapshots.json", import.meta.url), "utf8"));
  const byHash = Object.fromEntries(receipts.map((r) => [r.hash, r]));
  for (const row of snap.initial) {
    const r = byHash[row.txHash];
    assert.ok(r, row.txHash);
    assert.equal(row.address, r.from);
    assert.equal(row.block, r.blockNumber - 1);
    assert.equal(row.budgetWei, r.budgetBefore);
    assert.equal(row.balanceWei, r.senderBefore);
  }
  for (const row of snap.after) {
    const r = byHash[row.txHash];
    assert.equal(row.block, r.blockNumber);
    assert.equal(row.budgetWei, r.budgetAfter);
    assert.equal(row.balanceWei, r.senderAfter);
  }
  assert.deepEqual(snap.initial.map((x) => [x.account, x.budgetWei]), [["C", snap.grants.C], ["A", snap.grants.A], ["B", snap.grants.B]]);
});
