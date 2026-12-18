import { Contract, Interface, getAddress } from "ethers";
import { PAYMENT_CONTEXT, REGISTRY_ABI, SPONSOR_ABI } from "./constants.mjs";
import { describeDecision } from "./decisions.mjs";

export const sponsorInterface = new Interface(SPONSOR_ABI);
const registryInterface = new Interface(REGISTRY_ABI);

/**
 * The PaymentContext the Pharos node builds from a signed 0x53 transaction.
 * Keel builds the same tuple so it can ask the sponsor before anything is signed.
 */
export function buildContext({
  chainId,
  sender,
  nonce,
  gasLimit,
  maxFeePerGas,
  maxPriorityFeePerGas = 0n,
  to,
  value = 0n,
  data = "0x",
  calls,
  payerData = "0x",
}) {
  const list = calls ?? [{ to, value, data }];
  return {
    chainId: BigInt(chainId),
    sender: getAddress(sender),
    nonce: BigInt(nonce),
    gasLimit: BigInt(gasLimit),
    maxFeePerGas: BigInt(maxFeePerGas),
    effectivePriorityFeePerGas: BigInt(maxPriorityFeePerGas),
    calls: list.map((call) => ({ to: getAddress(call.to), value: BigInt(call.value ?? 0n), data: call.data ?? "0x" })),
    payerData,
  };
}

export function contextTuple(ctx) {
  return [
    ctx.chainId,
    ctx.sender,
    ctx.nonce,
    ctx.gasLimit,
    ctx.maxFeePerGas,
    ctx.effectivePriorityFeePerGas,
    ctx.calls.map((c) => [c.to, c.value, c.data]),
    ctx.payerData,
  ];
}

export function encodeWillPay(ctx) {
  return sponsorInterface.encodeFunctionData("willPay", [contextTuple(ctx)]);
}

async function optional(promise) {
  try {
    return { ok: true, value: await promise };
  } catch (error) {
    return { ok: false, error };
  }
}

/**
 * Ask the sponsor what it would do. Read-only, costs nothing.
 *
 *  - `willPay` is part of the ISponsor interface, so it works on any sponsor. Keel calls it with
 *    `from` set to the signer, exactly as the native frame does. The state change is thrown away.
 *  - `checkPayment` is ChallengeSponsor's preview. When present it also says why, and how much
 *    it would reserve.
 */
export async function askSponsor(provider, sponsorAddress, ctx, { from = ctx.sender, blockTag = "latest" } = {}) {
  const sponsor = getAddress(sponsorAddress);
  const willPayCall = optional(
    provider.call({ from: getAddress(from), to: sponsor, data: encodeWillPay(ctx), blockTag }),
  );
  const checkCall = optional(
    provider.call({
      to: sponsor,
      data: sponsorInterface.encodeFunctionData("checkPayment", [contextTuple(ctx)]),
      blockTag,
    }),
  );
  const [wp, cp] = await Promise.all([willPayCall, checkCall]);

  let willPay = null;
  let willPayError = null;
  if (wp.ok) {
    try {
      [willPay] = sponsorInterface.decodeFunctionResult("willPay", wp.value);
    } catch (error) {
      willPayError = error;
    }
  } else {
    willPayError = wp.error;
  }

  let preview = null;
  if (cp.ok && cp.value && cp.value !== "0x") {
    try {
      const [decision, reserveWei, remainingWei] = sponsorInterface.decodeFunctionResult("checkPayment", cp.value);
      preview = { ...describeDecision(decision), reserveWei, remainingWei };
    } catch {
      preview = null;
    }
  }

  return { willPay, willPayReverted: willPayError !== null, willPayError, preview };
}

/** Everything a sponsor will tell a stranger about itself. Missing fields come back null. */
export async function readSponsorState(provider, sponsorAddress, account) {
  const sponsor = getAddress(sponsorAddress);
  const c = new Contract(sponsor, SPONSOR_ABI, provider);
  const [code, paused, allowedTarget, allowedSelector, maxGas, registryAddr, remaining, granted] = await Promise.all([
    provider.getCode(sponsor),
    optional(c.paused()),
    optional(c.allowedTarget()),
    optional(c.allowedSelector()),
    optional(c.maxGasLimitPerTx()),
    optional(c.registry()),
    account ? optional(c.remainingBudgetWei(getAddress(account))) : Promise.resolve({ ok: false }),
    account ? optional(c.granted(getAddress(account))) : Promise.resolve({ ok: false }),
  ]);

  const state = {
    sponsor,
    hasCode: code !== "0x",
    paused: paused.ok ? paused.value : null,
    allowedTarget: allowedTarget.ok ? allowedTarget.value : null,
    allowedSelector: allowedSelector.ok ? allowedSelector.value : null,
    maxGasLimitPerTx: maxGas.ok ? maxGas.value : null,
    registry: registryAddr.ok ? registryAddr.value : null,
    remainingWei: remaining.ok ? remaining.value : null,
    granted: granted.ok ? granted.value : null,
    vault: null,
  };

  if (state.registry) {
    const reg = new Contract(state.registry, registryInterface, provider);
    const [locked, cap] = await Promise.all([optional(reg.lockedBalanceOf(sponsor)), optional(reg.maxGasPriceOf(sponsor))]);
    state.vault = {
      lockedWei: locked.ok ? locked.value : null,
      maxGasPriceWei: cap.ok ? cap.value : null,
    };
  }
  return state;
}
