import { getAddress, Interface } from "ethers";
import { QUOTA_RESERVED_TOPIC } from "./constants.mjs";

/** Older Pharos faucet sponsor settlement: (user indexed, period indexed; value, charged, remaining). */
export const FAUCET_SETTLEMENT_TOPIC = "0x7aeb3a6fc5527c1e9210b99d13a68b8456610b8d2d24aa64cf8ae060a911f372";

const budgetReaders = new Interface([
  "function remainingBudgetWei(address) view returns (uint256)",
  "function allowanceOf(address) view returns (uint256 remaining, uint256 period)",
]);

const qty = (hex) => (hex && hex !== "0x" ? BigInt(hex) : 0n);

/** Per-account budget at a block, from whichever reader the sponsor implements. */
export async function budgetAt(provider, sponsor, account, blockTag) {
  for (const fn of ["remainingBudgetWei", "allowanceOf"]) {
    try {
      const raw = await provider.call({ to: sponsor, data: budgetReaders.encodeFunctionData(fn, [account]), blockTag });
      if (!raw || raw === "0x") continue;
      const out = budgetReaders.decodeFunctionResult(fn, raw);
      return { remaining: out[0], marker: fn === "allowanceOf" ? out[1] : null };
    } catch {
      // try the next reader
    }
  }
  return null;
}

export function decodeSettlement(logs, sender) {
  const who = sender.toLowerCase();
  for (const log of logs ?? []) {
    const topics = log.topics ?? [];
    const data = log.data ?? "0x";
    if (topics.length < 3) continue;
    const user = `0x${topics[1].slice(26)}`.toLowerCase();
    if (user !== who) continue;
    if (topics[0] === QUOTA_RESERVED_TOPIC && data.length >= 130) {
      return {
        sponsor: log.address ? getAddress(log.address) : null,
        user,
        nonce: BigInt(topics[2]),
        charged: BigInt(`0x${data.slice(2, 66)}`),
        remaining: BigInt(`0x${data.slice(66, 130)}`),
      };
    }
    if (topics[0] === FAUCET_SETTLEMENT_TOPIC && data.length >= 194) {
      return {
        sponsor: log.address ? getAddress(log.address) : null,
        user,
        nonce: BigInt(topics[2]),
        charged: BigInt(`0x${data.slice(66, 130)}`),
        remaining: BigInt(`0x${data.slice(130, 194)}`),
      };
    }
  }
  return null;
}

/** Everything attribution needs, read from the node. No keys. */
export async function loadReceipt(provider, hash, { sponsor } = {}) {
  const tx = await provider.send("eth_getTransactionByHash", [hash]);
  if (!tx || !tx.blockNumber) throw new Error(`No mined transaction ${hash} on this chain.`);
  const receipt = await provider.send("eth_getTransactionReceipt", [hash]);
  if (!receipt) throw new Error(`The node has ${hash} but not its receipt yet.`);

  const block = BigInt(tx.blockNumber);
  const before = `0x${(block - 1n).toString(16)}`;
  const after = tx.blockNumber;
  const sender = getAddress(tx.from || receipt.from);
  const payerRaw = tx.payer || receipt.payer || sponsor || null;
  const payer = payerRaw ? getAddress(payerRaw) : null;

  const [balBefore, balAfter, budgetBefore, budgetAfter] = await Promise.all([
    provider.send("eth_getBalance", [sender, before]),
    provider.send("eth_getBalance", [sender, after]),
    payer ? budgetAt(provider, payer, sender, before) : null,
    payer ? budgetAt(provider, payer, sender, after) : null,
  ]);

  return {
    hash,
    type: tx.type || receipt.type || "0x0",
    status: Number(qty(receipt.status)),
    from: sender,
    to: tx.to ? getAddress(tx.to) : null,
    payer,
    payerData: tx.payerData || "0x",
    input: tx.input || "0x",
    blockNumber: block,
    gasLimit: qty(tx.gas),
    gasUsed: qty(receipt.gasUsed),
    maxFeePerGas: qty(tx.maxFeePerGas || tx.gasPrice),
    effectiveGasPrice: qty(receipt.effectiveGasPrice || tx.gasPrice),
    value: qty(tx.value),
    senderBefore: qty(balBefore),
    senderAfter: qty(balAfter),
    budgetBefore: budgetBefore?.remaining ?? null,
    budgetAfter: budgetAfter?.remaining ?? null,
    settlement: decodeSettlement(receipt.logs, sender),
  };
}

const big = (v) => (v === null || v === undefined ? null : BigInt(v));

/**
 * Who paid for a mined transaction, and how much. Pure: give it numbers, get a verdict.
 *
 * Classes:
 *   sponsor-paid              status 1, budget fell by gasLimit × maxFeePerGas, sender untouched
 *   sender-charged-rejection  status 0, budget untouched, sender paid gasUsed × price
 *   sponsored-revert          status 0, budget fell by the quote anyway, sender untouched
 */
export function attribute(r) {
  const gasLimit = big(r.gasLimit);
  const gasUsed = big(r.gasUsed);
  const price = big(r.effectiveGasPrice);
  const quoted = gasLimit * big(r.maxFeePerGas);
  const actualFee = gasUsed * price;
  const moved = r.status === 1 ? big(r.value ?? 0n) : 0n;
  const senderDebit = big(r.senderBefore) - big(r.senderAfter) - moved;
  const before = big(r.budgetBefore);
  const after = big(r.budgetAfter);
  const budgetDebit = before !== null && after !== null ? before - after : null;
  const sponsored = String(r.type).toLowerCase() === "0x53";

  const quoteTaken = budgetDebit !== null && quoted > 0n && budgetDebit === quoted;
  const budgetUntouched = budgetDebit === 0n;
  const senderUntouched = senderDebit === 0n;
  const senderPaidFee = actualFee > 0n && senderDebit === actualFee;

  let feeClass = "unclear";
  let headline = "The numbers match none of the three fee rules. Read them before you write this up.";
  if (!sponsored) {
    feeClass = "not-sponsored";
    headline = "Not a type 0x53 sponsored transaction. The sender paid the ordinary way.";
  } else if (r.status === 1 && quoteTaken && senderUntouched) {
    feeClass = "sponsor-paid";
    headline = "Sponsor paid. Budget fell by gasLimit × maxFeePerGas; the sender paid nothing.";
  } else if (r.status === 0 && quoteTaken && senderUntouched) {
    feeClass = "sponsored-revert";
    headline = "The sponsor approved it, then the call reverted. The reservation was burned anyway.";
  } else if (r.status === 0 && budgetUntouched && senderPaidFee) {
    feeClass = "sender-charged-rejection";
    headline = "The sponsor refused. Budget untouched; the sender paid gasUsed × price.";
  }

  const notes = [];
  if (feeClass === "sponsor-paid" || feeClass === "sponsored-revert") {
    if (quoted > actualFee && actualFee > 0n) {
      const ratio = Number((quoted * 10n) / actualFee) / 10;
      notes.push(`Budget locked ${ratio}× what the network charged. Lower gasLimit and maxFeePerGas next time; keel preflight suggests both.`);
    }
  }
  if (budgetDebit === null && sponsored) {
    notes.push("The payer does not publish a per-account budget, so Keel cannot prove whose budget moved.");
  }

  const checks = [];
  checks.push({ id: "type", pass: sponsored, label: "Type 0x53" });
  checks.push({ id: "sender", pass: senderUntouched || senderPaidFee, label: "Sender moved by 0 or exactly gasUsed × price" });
  checks.push({ id: "budget", pass: budgetDebit !== null && (budgetUntouched || quoteTaken), label: "Budget moved by 0 or exactly gasLimit × maxFeePerGas" });
  if (r.settlement) {
    const s = r.settlement;
    checks.push({
      id: "log",
      pass: budgetDebit !== null && big(s.charged) === budgetDebit && big(s.charged) === quoted && after !== null && big(s.remaining) === after,
      label: "QuotaReserved log agrees with storage",
    });
  } else {
    checks.push({ id: "log", pass: !(r.status === 1 && sponsored) && budgetDebit === 0n, label: "No reservation log, and no budget moved" });
  }
  checks.push({ id: "class", pass: ["sponsor-paid", "sponsored-revert", "sender-charged-rejection"].includes(feeClass), label: "Matches one fee rule" });

  return {
    feeClass,
    headline,
    paidBy: feeClass === "sender-charged-rejection" ? "sender" : feeClass === "sponsor-paid" || feeClass === "sponsored-revert" ? "sponsor" : null,
    quotedWei: quoted,
    actualFeeWei: actualFee,
    senderDebitWei: senderDebit,
    budgetDebitWei: budgetDebit,
    checks,
    ok: checks.every((c) => c.pass),
    notes,
  };
}

export async function inspect(provider, hash, options) {
  const receipt = await loadReceipt(provider, hash, options);
  return { receipt, attribution: attribute(receipt) };
}
