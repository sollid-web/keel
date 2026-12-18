import { getAddress } from "ethers";
import { decodeSponsoredTransaction } from "./vendor/sponsored_tx.js";
import { preflight } from "./preflight.mjs";

/**
 * Audit a signed 0x53 envelope before it is broadcast. Keel recovers the signer from the
 * signature, so it checks the budget that will really be spent, then runs the full preflight
 * with the envelope's own gas, fee, nonce and payer. No key is needed.
 */
export async function preflightRaw(provider, raw, { sponsor } = {}) {
  const tx = decodeSponsoredTransaction(raw);
  const result = await preflight(provider, {
    sponsor: tx.payer,
    sender: tx.sender,
    to: tx.to,
    data: tx.data,
    value: tx.value,
    gasLimit: tx.gasLimit,
    maxFeePerGas: tx.maxFeePerGas,
    maxPriorityFeePerGas: tx.maxPriorityFeePerGas,
    nonce: tx.nonce,
    chainId: tx.chainId,
    payerData: tx.payerData,
  });

  const extra = [];
  if (sponsor && getAddress(sponsor) !== tx.payer) {
    extra.push({ id: "PAYER", level: "refuse", message: `The envelope names payer ${tx.payer}, not the sponsor you expected (${getAddress(sponsor)}).`, fix: "Re-sign with the right payer." });
  }
  const pending = BigInt(await provider.getTransactionCount(tx.sender, "pending"));
  if (tx.nonce < pending) {
    extra.push({ id: "NONCE", level: "refuse", message: `Nonce ${tx.nonce} is already used; the next one for ${tx.sender} is ${pending}.`, fix: "Re-sign with the current nonce." });
  } else if (tx.nonce > pending) {
    extra.push({ id: "NONCE", level: "warn", message: `Nonce ${tx.nonce} is ahead of the next one (${pending}). It will wait in the pool until the gap is filled.`, fix: `Re-sign with nonce ${pending}.` });
  }
  if (extra.length) {
    result.checks.push(...extra);
    if (extra.some((c) => c.level === "refuse")) {
      result.verdict = "refuse";
      result.title = "Do not send.";
    } else if (result.verdict === "send") {
      result.verdict = "warn";
      result.title = "Sendable, with a cost you can avoid.";
    }
  }
  return { ...result, envelope: { hash: tx.hash, sender: tx.sender, payer: tx.payer, upfrontMaxCostWei: tx.upfrontMaxCostWei } };
}
