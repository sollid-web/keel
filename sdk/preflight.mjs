import { AbiCoder, getAddress, isHexString } from "ethers";
import { GAS_HEADROOM_PERCENT, KNOWN_ERRORS } from "./constants.mjs";
import { askSponsor, buildContext, encodeWillPay, readSponsorState } from "./sponsor.mjs";
import { ceilDiv, gwei, pros } from "./format.mjs";

const INTRINSIC_GAS = 21_000n;

function calldataGas(hex) {
  let gas = 0n;
  for (let i = 2; i < hex.length; i += 2) gas += hex.slice(i, i + 2) === "00" ? 4n : 16n;
  return gas;
}

/** Pull revert bytes out of whatever ethers or the node threw. */
export function revertData(error) {
  const seen = new Set();
  const queue = [error];
  while (queue.length) {
    const e = queue.shift();
    if (!e || typeof e !== "object" || seen.has(e)) continue;
    seen.add(e);
    if (typeof e.data === "string" && isHexString(e.data)) return e.data;
    queue.push(e.error, e.info, e.info?.error, e.cause);
  }
  return null;
}

export function nameRevert(data) {
  if (!data || data === "0x") return "no reason given";
  const selector = data.slice(0, 10).toLowerCase();
  if (selector === "0x08c379a0") {
    try {
      const [message] = AbiCoder.defaultAbiCoder().decode(["string"], `0x${data.slice(10)}`);
      return `"${message}"`;
    } catch {
      // fall through to the generic name
    }
  }
  return KNOWN_ERRORS[selector] ?? `custom error ${selector}`;
}

function check(list, id, level, message, fix = null) {
  list.push({ id, level, message, fix });
}

/**
 * Decide, before anything is signed, whether a sponsored (0x53) call should be sent.
 *
 * @param {import("ethers").Provider} provider
 * @param {object} draft
 * @param {string} draft.sponsor   Sponsor contract that would pay.
 * @param {string} draft.sender    Account that will sign. Its budget is the one spent.
 * @param {string} draft.to        Target contract.
 * @param {string} [draft.data]    Calldata.
 * @param {bigint} [draft.value]
 * @param {bigint} [draft.gasLimit]       Omit to use Keel's suggested limit.
 * @param {bigint} [draft.maxFeePerGas]   Omit to use Keel's suggested fee.
 * @param {bigint} [draft.maxPriorityFeePerGas]
 * @param {bigint} [draft.nonce]
 * @param {bigint} [draft.chainId]  Chain the draft will be signed for. Defaults to the node's.
 * @param {string} [draft.payerData]
 */
export async function preflight(provider, draft) {
  const sender = getAddress(draft.sender);
  const sponsorAddr = getAddress(draft.sponsor);
  const to = getAddress(draft.to);
  const data = draft.data ?? "0x";
  const value = BigInt(draft.value ?? 0n);
  const payerData = draft.payerData ?? "0x";
  const checks = [];

  const [network, balance, pendingNonce, feeData, latest, targetCode, state] = await Promise.all([
    provider.getNetwork(),
    provider.getBalance(sender),
    provider.getTransactionCount(sender, "pending"),
    provider.getFeeData(),
    provider.getBlock("latest"),
    provider.getCode(to),
    readSponsorState(provider, sponsorAddr, sender),
  ]);

  const nodeChain = network.chainId;
  const chainId = draft.chainId === undefined ? nodeChain : BigInt(draft.chainId);
  const nonce = draft.nonce === undefined ? BigInt(pendingNonce) : BigInt(draft.nonce);

  if (chainId !== nodeChain) {
    check(checks, "CHAIN", "refuse", `The draft is for chain ${chainId}, but this node is chain ${nodeChain}.`, "Sign for the chain the sponsor runs on.");
  }

  if (!state.hasCode) {
    check(checks, "SPONSOR_CODE", "refuse", `${sponsorAddr} has no contract code. Nothing there can pay.`, "Check the sponsor address.");
  }
  if (targetCode === "0x") {
    check(checks, "TARGET_CODE", "warn", `${to} has no contract code. The call will do nothing.`, "Check the target address.");
  }

  // Fees. Approval reserves gasLimit × maxFeePerGas, so an inflated fee burns budget too.
  const baseFee = latest?.baseFeePerGas ?? null;
  const priority = BigInt(draft.maxPriorityFeePerGas ?? feeData.maxPriorityFeePerGas ?? 0n);
  const fromBase = baseFee !== null ? baseFee * 2n + priority : null;
  const nodePrice = feeData.gasPrice ?? feeData.maxFeePerGas ?? null;
  const candidates = [fromBase, nodePrice].filter((x) => x !== null && x > 0n);
  const suggestedMaxFee = candidates.length ? candidates.reduce((m, x) => (x > m ? x : m)) : null;
  if (draft.maxFeePerGas === undefined && suggestedMaxFee === null) {
    throw new Error("The node gave no fee data. Pass maxFeePerGas.");
  }
  const maxFeePerGas = BigInt(draft.maxFeePerGas ?? suggestedMaxFee);

  // Simulate the target exactly as the sender would call it.
  let targetGas = null;
  let targetReverts = false;
  try {
    await provider.call({ from: sender, to, data, value });
    targetGas = await provider.estimateGas({ from: sender, to, data, value });
  } catch (error) {
    targetReverts = true;
    const bytes = revertData(error);
    const reason = value > 0n && (!bytes || bytes === "0x") ? "it does not accept PROS; the function is not payable" : nameRevert(bytes);
    check(
      checks,
      "TARGET_REVERTS",
      "refuse",
      `The call reverts (${reason}). If the sponsor approves it, the reserved budget is burned anyway: a sponsored revert.`,
      "Fix the call before you sign. A revert is not a free transaction.",
    );
  }

  // Measure what the sponsor's own willPay frame costs on top of the call.
  const provisional = targetGas ?? 100_000n;
  let sponsorOverhead = null;
  if (state.hasCode) {
    const probe = buildContext({ chainId, sender, nonce, gasLimit: provisional, maxFeePerGas, maxPriorityFeePerGas: priority, to, value, data, payerData });
    const probeData = encodeWillPay(probe);
    try {
      const est = await provider.estimateGas({ from: sender, to: sponsorAddr, data: probeData });
      const overhead = est - INTRINSIC_GAS - calldataGas(probeData);
      sponsorOverhead = overhead > 0n ? overhead : 0n;
    } catch {
      sponsorOverhead = null;
    }
  }

  const split = targetGas !== null ? targetGas + (sponsorOverhead ?? 0n) : null;
  // Atlantic's eth_estimateGas understands `payer` only when `gas` is inside the sponsor's cap.
  // That figure is the whole sponsored transaction. A node that ignores `payer` returns about the
  // plain call, which would under-size the limit, so that answer is discarded.
  let sponsoredEstimate = null;
  if (state.hasCode && !targetReverts && targetGas !== null) {
    const cap = state.maxGasLimitPerTx !== null && state.maxGasLimitPerTx > 21_000n ? state.maxGasLimitPerTx : 300_000n;
    try {
      const hex = await provider.send("eth_estimateGas", [
        {
          from: sender,
          to,
          data,
          value: `0x${value.toString(16)}`,
          payer: sponsorAddr,
          payerData,
          gas: `0x${cap.toString(16)}`,
          maxFeePerGas: `0x${maxFeePerGas.toString(16)}`,
          maxPriorityFeePerGas: `0x${priority.toString(16)}`,
        },
      ]);
      const estimated = BigInt(hex);
      if (estimated > targetGas + 1_000n && estimated <= cap) sponsoredEstimate = estimated;
    } catch {
      sponsoredEstimate = null;
    }
  }

  const measured = sponsoredEstimate ?? split;
  const suggestedGasLimit = measured !== null ? ceilDiv(measured * (100n + GAS_HEADROOM_PERCENT), 100n) : null;
  const gasLimit = BigInt(draft.gasLimit ?? suggestedGasLimit ?? provisional);
  const reserveWei = gasLimit * maxFeePerGas;

  // The sponsor's own answer, for this exact context.
  const ctx = buildContext({ chainId, sender, nonce, gasLimit, maxFeePerGas, maxPriorityFeePerGas: priority, to, value, data, payerData });
  const answer = state.hasCode ? await askSponsor(provider, sponsorAddr, ctx) : { willPay: null, willPayReverted: true, preview: null };

  if (answer.preview && answer.preview.name !== "Approved") {
    check(checks, "SPONSOR_DECISION", "refuse", `Sponsor says ${answer.preview.name}. ${answer.preview.says}`, answer.preview.fix);
  } else if (answer.willPayReverted && state.hasCode) {
    check(checks, "SPONSOR_DECISION", "refuse", "The sponsor's willPay reverts for this transaction. The node treats that as a no.", "Read the sponsor's rules, or use another sponsor.");
  } else if (answer.willPay === false) {
    check(checks, "SPONSOR_DECISION", "refuse", "The sponsor's willPay returns false for this exact transaction.", "Read the sponsor's rules, or use another sponsor.");
  } else if (answer.willPay === true) {
    check(checks, "SPONSOR_DECISION", "pass", answer.preview ? "Sponsor says Approved, and willPay returns true when called as the signer." : "willPay returns true when called as the signer.");
  }

  // Gas limit against what the call needs. Measured on the approval path only: a refused
  // context exits willPay early, so its overhead would read low.
  const approved = answer.willPay === true;
  if (measured !== null && !targetReverts && approved) {
    if (gasLimit < measured) {
      // willPay runs on the transaction's own gas, before the call. Below what the whole sponsored
      // transaction needs, it runs out of gas: in willPay the sender pays for a decline, in the call
      // the reservation burns. Either way it fails, so this is a refusal, not a warning.
      check(checks, "GAS_FLOOR", "refuse", `Gas limit ${gasLimit} is below what the sponsored transaction needs (${measured}: the call plus the sponsor's willPay check). It will run out of gas and fail.`, `Use ${suggestedGasLimit}.`);
    } else if (suggestedGasLimit !== null && gasLimit > suggestedGasLimit * 2n) {
      const wasted = (gasLimit - suggestedGasLimit) * maxFeePerGas;
      check(checks, "GAS_PADDING", "warn", `Gas limit ${gasLimit} is ${(gasLimit * 10n) / suggestedGasLimit / 10n}× Keel's suggestion. Approval reserves the limit, not the gas used, so ${pros(wasted)} of budget is locked for nothing.`, `Use ${suggestedGasLimit}.`);
    } else {
      const message = sponsoredEstimate !== null
        ? `Gas limit ${gasLimit} covers the sponsored estimate (${sponsoredEstimate}).`
        : `Gas limit ${gasLimit} covers the call (${targetGas}) and the sponsor check (${sponsorOverhead ?? "unmeasured"}).`;
      check(checks, "GAS_LIMIT", "pass", message);
    }
  }

  if (state.maxGasLimitPerTx !== null && gasLimit > state.maxGasLimitPerTx) {
    check(checks, "GAS_CAP", "refuse", `Gas limit ${gasLimit} is above this sponsor's cap of ${state.maxGasLimitPerTx}.`, "Lower the gas limit.");
  }

  if (baseFee !== null && maxFeePerGas < baseFee) {
    check(checks, "FEE_TOO_LOW", "refuse", `Max fee ${gwei(maxFeePerGas)} is below the current base fee ${gwei(baseFee)}. It will not be included.`, `Use ${gwei(suggestedMaxFee)}.`);
  } else if (suggestedMaxFee && maxFeePerGas > suggestedMaxFee * 3n) {
    const wasted = gasLimit * (maxFeePerGas - suggestedMaxFee);
    check(checks, "FEE_PADDING", "warn", `Max fee ${gwei(maxFeePerGas)} is far above what the chain charges now (${gwei(suggestedMaxFee)} is plenty). The reservation uses the max fee, so ${pros(wasted)} is locked for nothing.`, `Use ${gwei(suggestedMaxFee)}.`);
  }

  // Budget.
  const remainingWei = answer.preview?.remainingWei ?? state.remainingWei;
  if (remainingWei !== null && remainingWei !== undefined) {
    if (reserveWei > remainingWei) {
      check(checks, "BUDGET", "refuse", `This transaction would reserve ${pros(reserveWei)}, but ${sender} has ${pros(remainingWei)} left with this sponsor.`, "Lower the gas limit or the max fee, or get a top-up.");
    } else {
      check(checks, "BUDGET", "pass", `Reserves ${pros(reserveWei)} of ${pros(remainingWei)}. ${pros(remainingWei - reserveWei)} left after.`);
    }
  } else {
    check(checks, "BUDGET", "info", "This sponsor does not publish a per-account budget. Keel relied on willPay alone.");
  }

  // The pool behind the sponsor.
  if (state.vault) {
    const { lockedWei, maxGasPriceWei } = state.vault;
    if (maxGasPriceWei !== null && maxGasPriceWei > 0n && maxFeePerGas > maxGasPriceWei) {
      check(checks, "VAULT_PRICE_CAP", "refuse", `Max fee ${gwei(maxFeePerGas)} is above the sponsor's registry cap of ${gwei(maxGasPriceWei)}. The network will not let this sponsor pay that price.`, `Use ${gwei(maxGasPriceWei)} or less.`);
    }
    if (lockedWei !== null && lockedWei < reserveWei) {
      check(checks, "VAULT_EMPTY", "refuse", `The sponsor's locked pool (${pros(lockedWei)}) cannot cover ${pros(reserveWei)}.`, "Wait for the operator to refill the pool.");
    }
  }

  if (BigInt(balance) === 0n && BigInt(pendingNonce) === 0n) {
    check(checks, "SENDER_NEW", "info", `${sender} has no PROS and has never sent. If the sponsor refuses on-chain, the sender pays the fee, and this account cannot.`, "Keep a small balance on accounts that send sponsored transactions.");
  }

  if (payerData && payerData !== "0x") {
    check(checks, "PAYER_DATA", "info", `payerData is set. Keel checked the budget of the signer, ${sender}. A sponsor that keys budgets to the signer ignores any account named in payerData.`);
  }

  // Most serious first; within refusals, the sponsor's own reason leads.
  const rank = { refuse: 0, warn: 1, pass: 2, info: 3 };
  checks.sort((x, y) => rank[x.level] - rank[y.level] || (y.id === "SPONSOR_DECISION") - (x.id === "SPONSOR_DECISION"));

  const verdict = checks.some((c) => c.level === "refuse") ? "refuse" : checks.some((c) => c.level === "warn") ? "warn" : "send";
  const title = { refuse: "Do not send.", warn: "Sendable, with a cost you can avoid.", send: "Safe to send as a sponsored transaction." }[verdict];

  return {
    verdict,
    title,
    checks,
    quote: {
      chainId,
      sponsor: sponsorAddr,
      sender,
      to,
      selector: data.length >= 10 ? data.slice(0, 10) : null,
      value,
      nonce,
      gasLimit,
      maxFeePerGas,
      maxPriorityFeePerGas: priority,
      reserveWei,
      remainingWei: remainingWei ?? null,
      targetGas,
      sponsorOverhead,
      sponsoredEstimate,
      suggestedGasLimit,
      suggestedMaxFeePerGas: suggestedMaxFee,
    },
    sponsorDecision: answer.preview ? { code: answer.preview.code, name: answer.preview.name } : null,
    willPay: answer.willPay,
  };
}
