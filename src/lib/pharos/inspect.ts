import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { allowanceAt, decodeAllowance, loadReport, padAddress, readAllowance, rpc } from "./chain.ts";
import { decidePreflight } from "./classify.ts";
import { SELECTORS } from "./constants.ts";
import { proveBoundaries } from "./prove.ts";
import type { PackResult, PreflightResult, QuotaRead, Report } from "./types";

const address = z.string().regex(/^0x[a-fA-F0-9]{40}$/);
const hash = z.string().regex(/^0x[a-fA-F0-9]{64}$/);

const hashInput = z.object({ hash });
const preflightInput = z.object({
  sponsor: address,
  from: address,
  to: address,
  data: z.string().regex(/^0x[a-fA-F0-9]*$/),
  gasLimit: z.string().regex(/^[1-9][0-9]{0,8}$/),
  maxFeeGwei: z.string().regex(/^[1-9][0-9]{0,4}$/),
});

export const inspectTx = createServerFn({ method: "POST" })
  .validator((input: unknown) => hashInput.parse(input))
  .handler(async ({ data }): Promise<Report> => loadReport(data.hash));

export const preflightTx = createServerFn({ method: "POST" })
  .validator((input: unknown) => preflightInput.parse(input))
  .handler(async ({ data }): Promise<PreflightResult> => {
    const gasLimit = BigInt(data.gasLimit);
    const maxFeePerGas = BigInt(data.maxFeeGwei) * 1_000_000_000n;
    const call = {
      from: data.from,
      to: data.to,
      data: data.data,
      gas: `0x${gasLimit.toString(16)}`,
    };

    let callReverted = false;
    let revertMessage: string | null = null;
    try {
      await rpc<string>("eth_call", [call, "latest"]);
    } catch (error) {
      callReverted = true;
      revertMessage = error instanceof Error ? error.message : "The call reverted.";
    }

    let estimatedGas: bigint | null = null;
    if (!callReverted) {
      try {
        const estimate = await rpc<string>("eth_estimateGas", [call]);
        estimatedGas = BigInt(estimate);
      } catch {
        estimatedGas = null;
      }
    }

    const allowanceRaw = await allowanceAt(data.sponsor, data.from, "latest");
    const decoded = decodeAllowance(allowanceRaw);
    const remaining = decoded ? BigInt(decoded.remaining) : null;

    let targetAllowed: boolean | null = null;
    try {
      const listed = await rpc<string>("eth_call", [
        { to: data.sponsor, data: `${SELECTORS.sponsoredTarget}${padAddress(data.to)}` },
        "latest",
      ]);
      if (listed && listed !== "0x" && listed.length >= 66) {
        const got = `0x${listed.slice(-40)}`.toLowerCase();
        targetAllowed = got === data.to.toLowerCase();
      }
    } catch {
      targetAllowed = null;
    }

    const decision = decidePreflight({
      callReverted,
      remaining,
      gasLimit,
      maxFeePerGas,
      estimatedGas,
      targetAllowed,
    });
    const buffered = estimatedGas === null ? null : (estimatedGas * 6n) / 5n;
    const recommended = buffered !== null && gasLimit > buffered && buffered > 0n ? buffered : null;
    const wasted =
      estimatedGas !== null && gasLimit > estimatedGas ? (gasLimit - estimatedGas) * maxFeePerGas : 0n;

    return {
      ...decision,
      callReverted,
      revertMessage,
      remaining: remaining === null ? null : remaining.toString(),
      quotedQuota: (gasLimit * maxFeePerGas).toString(),
      estimatedGas: estimatedGas === null ? null : estimatedGas.toString(),
      recommendedGas: recommended === null ? null : recommended.toString(),
      wastedQuota: wasted.toString(),
      targetAllowed,
    };
  });

const quotaInput = z.object({
  sponsor: address,
  accountA: address,
  accountB: address,
});

export const readQuotas = createServerFn({ method: "POST" })
  .validator((input: unknown) => quotaInput.parse(input))
  .handler(async ({ data }): Promise<QuotaRead> => {
    const [a, b] = await Promise.all([
      readAllowance(data.sponsor, data.accountA),
      readAllowance(data.sponsor, data.accountB),
    ]);
    return { sponsor: data.sponsor.toLowerCase(), a, b };
  });

export const verifyPack = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({}).parse(input ?? {}))
  .handler(async (): Promise<PackResult> => {
    const proved = await proveBoundaries();
    return { reports: proved.reports, slots: proved.slots };
  });
