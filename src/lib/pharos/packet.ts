import { ATLANTIC, SPONSORS } from "./constants.ts";
import { attribute, proofChecks, step2Covered } from "./classify.ts";
import type { QuotaSlot, Report } from "./types";

export function renderPacket(input: { reports: Report[]; slots: QuotaSlot[]; live: boolean }): string {
  const lines = [
    "Keel boundary pack",
    `Chain ${ATLANTIC.chainId}  ${ATLANTIC.rpc}`,
    input.live
      ? "Source: re-read from Atlantic in this session."
      : "Source: verified snapshots. Re-verify before you submit.",
    `Sponsor ${SPONSORS.challenge}`,
    "Rule: an approved sponsorship reserves gasLimit × maxFeePerGas from that account's budget. The sender balance stays. The QuotaReserved log matches that reservation.",
    "Rule: a decline is still included. The budget does not move, there is no QuotaReserved log, and the sender pays gasUsed × effectiveGasPrice.",
    "Rule: if willPay approves and the target then reverts, the budget still drops by the reservation. The sender balance stays. A failed receipt alone cannot tell this from a decline.",
    "B's successful control is not a boundary. The registry vault balance is not used.",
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

  if (step2Covered(input.reports)) {
    lines.push(
      "Step 2: B was sponsored, a decline left the budget untouched and charged the sender, and an approved revert still reserved quota. Three different accounts.",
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
