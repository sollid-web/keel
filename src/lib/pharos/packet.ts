import { ATLANTIC, SPONSORS } from "./constants.ts";
import { attribute, proofChecks, runsAreIndependent } from "./classify.ts";
import type { QuotaSlot, Report } from "./types";

export function renderPacket(input: { reports: Report[]; slots: QuotaSlot[]; live: boolean }): string {
  const lines = [
    "Keel boundary pack",
    `Chain ${ATLANTIC.chainId}  ${ATLANTIC.rpc}`,
    input.live
      ? "Source: re-read from Atlantic in this session."
      : "Source: verified snapshots. Re-verify before you submit.",
    `Sponsor ${SPONSORS.faucet}`,
    "Rule: an approved sponsorship debits allowance by gasLimit × maxFeePerGas. The sender balance stays. The settlement log's charged word matches that debit.",
    "Rule: a rejected transaction that is still included leaves the allowance unchanged and charges the sender gasUsed × effectiveGasPrice. There is no settlement log.",
    "Rule: if the sponsor approves a call that then reverts, the quota still burns. Preflight refuses a reverting eth_call so that case is not broadcast.",
    "The sponsor proxy balance is not used. The registry vault is not used.",
    "",
  ];

  for (const report of input.reports) {
    const verdict = attribute(report);
    const checks = proofChecks(report);
    const passed = checks.filter((check) => check.pass).length;
    lines.push(report.hash);
    lines.push(`  block ${report.blockNumber}  status ${report.status}  from ${report.from}`);
    lines.push(
      `  gasLimit ${report.gasLimit}  gasUsed ${report.gasUsed}  maxFeePerGas ${report.maxFeePerGas}`,
    );
    lines.push(
      `  quoted ${verdict.quotedQuota}  allowanceDebit ${verdict.allowanceDebit ?? "n/a"}  senderDebit ${verdict.senderDebit}  fee ${verdict.actualFee}`,
    );
    lines.push(
      report.settlement
        ? `  settlement charged ${report.settlement.charged}  remaining ${report.settlement.remaining}`
        : "  settlement none",
    );
    lines.push(`  class ${verdict.feeClass}  checks ${passed}/${checks.length}`);
    lines.push("");
  }

  if (input.reports.length >= 3 && runsAreIndependent(input.reports)) {
    lines.push(
      "Independence: run 2 started the same period with a full allowance after run 1 had already been charged. Different sender. Not one shared pool.",
    );
    lines.push("");
  }

  if (input.slots.length > 0) {
    lines.push("Allowances at read time (separate storage, same sponsor):");
    for (const slot of input.slots) {
      lines.push(`  ${slot.account}  ${slot.remaining ?? "not exposed"}  period ${slot.period ?? "-"}`);
    }
    lines.push("");
  }

  lines.push(`${ATLANTIC.explorer}/tx/${input.reports[0]?.hash ?? ""}`);
  return lines.join("\n");
}
