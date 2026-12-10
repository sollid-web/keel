import assert from "node:assert/strict";
import { test } from "node:test";
import { attribute, decidePreflight, proofChecks, runsAreIndependent } from "./classify.ts";
import {
  APPROVED_SNAPSHOT,
  REJECTED_SNAPSHOT,
  REPEAT_APPROVED_SNAPSHOT,
  REPEAT_REJECTED_SNAPSHOT,
} from "./samples.ts";

test("an approved sponsorship debits the gas limit, not the gas used", () => {
  const verdict = attribute(APPROVED_SNAPSHOT);
  assert.equal(verdict.feeClass, "sponsor-paid");
  assert.equal(verdict.allowanceDebit, verdict.quotedQuota);
  assert.equal(verdict.senderDebit, "0");
  assert.notEqual(verdict.quotedQuota, verdict.actualFee);
  assert.equal(APPROVED_SNAPSHOT.settlement?.charged, verdict.quotedQuota);
  assert.ok(proofChecks(APPROVED_SNAPSHOT).every((check) => check.pass));
});

test("a rejected inclusion charges the sender and leaves the allowance", () => {
  const verdict = attribute(REJECTED_SNAPSHOT);
  assert.equal(verdict.feeClass, "sender-charged-rejection");
  assert.equal(verdict.allowanceDebit, "0");
  assert.equal(verdict.senderDebit, verdict.actualFee);
  assert.equal(REJECTED_SNAPSHOT.settlement, null);
  assert.ok(proofChecks(REJECTED_SNAPSHOT).every((check) => check.pass));
});

test("the second sender repeats both rules and is not debited by the first", () => {
  const approved = attribute(REPEAT_APPROVED_SNAPSHOT);
  const rejected = attribute(REPEAT_REJECTED_SNAPSHOT);
  assert.equal(approved.feeClass, "sponsor-paid");
  assert.equal(approved.allowanceDebit, attribute(APPROVED_SNAPSHOT).allowanceDebit);
  assert.equal(rejected.feeClass, "sender-charged-rejection");
  assert.equal(rejected.senderDebit, attribute(REJECTED_SNAPSHOT).senderDebit);
  assert.equal(
    runsAreIndependent([
      APPROVED_SNAPSHOT,
      REJECTED_SNAPSHOT,
      REPEAT_APPROVED_SNAPSHOT,
      REPEAT_REJECTED_SNAPSHOT,
    ]),
    true,
  );
});

test("preflight refuses a revert and an over-quota gas limit", () => {
  const revert = decidePreflight({
    callReverted: true,
    remaining: 10_000_000_000_000_000n,
    gasLimit: 60_000n,
    maxFeePerGas: 1_000_000_000n,
    estimatedGas: 40_000n,
    targetAllowed: true,
  });
  assert.equal(revert.action, "refuse");

  const over = decidePreflight({
    callReverted: false,
    remaining: 1_000n,
    gasLimit: 15_000_000n,
    maxFeePerGas: 1_000_000_000n,
    estimatedGas: 40_000n,
    targetAllowed: true,
  });
  assert.equal(over.action, "refuse");

  const waste = decidePreflight({
    callReverted: false,
    remaining: 10_000_000_000_000_000n,
    gasLimit: 200_000n,
    maxFeePerGas: 1_000_000_000n,
    estimatedGas: 40_000n,
    targetAllowed: true,
  });
  assert.equal(waste.action, "warn");

  const fit = decidePreflight({
    callReverted: false,
    remaining: 10_000_000_000_000_000n,
    gasLimit: 60_000n,
    maxFeePerGas: 1_000_000_000n,
    estimatedGas: 40_000n,
    targetAllowed: true,
  });
  assert.equal(fit.action, "send");
});
