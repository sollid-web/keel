import type { Attribution, FeeClass, PreflightResult, ProofCheck, Report } from "./types";

function bi(value: string): bigint {
  return BigInt(value);
}

export function attribute(report: Report): Attribution {
  const gasLimit = bi(report.gasLimit);
  const gasUsed = bi(report.gasUsed);
  const maxFee = bi(report.maxFeePerGas);
  const price = bi(report.effectiveGasPrice);
  const value = bi(report.value);
  const valueMoved = report.status === 1 ? value : 0n;
  const quotedQuota = gasLimit * maxFee;
  const actualFee = gasUsed * price;
  const senderDebit = bi(report.senderBefore) - bi(report.senderAfter) - valueMoved;
  const allowanceDebit =
    report.allowanceBefore !== null && report.allowanceAfter !== null
      ? bi(report.allowanceBefore) - bi(report.allowanceAfter)
      : null;

  const sponsored = report.type === "0x53";
  const quotaLocked = allowanceDebit !== null && allowanceDebit === quotedQuota && quotedQuota > 0n;
  const quotaUntouched = allowanceDebit === 0n;
  const senderPaidFee = senderDebit === actualFee && actualFee > 0n;
  const senderUntouched = senderDebit === 0n;

  let feeClass: FeeClass = "incomplete";
  let headline = "Mixed signals. Read the raw numbers before you write this up.";
  let detail =
    "Sender balance and allowance do not match the two outcomes Pharos reviewers look for.";

  if (!sponsored) {
    feeClass = "not-sponsored";
    headline = "This is not a type 0x53 sponsored transaction.";
    detail = "The sender pays this one the ordinary way. Keel only attributes native Pharos sponsorship.";
  } else if (report.status === 1 && quotaLocked && senderUntouched) {
    feeClass = "sponsor-paid";
    headline = "Sponsor paid. Quota locked the gas limit, not the gas used.";
    detail =
      "The call succeeded and the sender's PROS did not move. Allowance fell by gasLimit × maxFeePerGas. Execution burned less than that, but the quota was reserved up front.";
  } else if (report.status === 1 && senderUntouched && allowanceDebit !== null && allowanceDebit > 0n) {
    feeClass = "sponsor-paid";
    headline = "Sponsor paid. The sender's balance held still.";
    detail =
      "Allowance dropped, but not by exactly gasLimit × maxFeePerGas. Check the price fields before you treat the quota math as settled.";
  } else if (report.status === 0 && quotaLocked) {
    feeClass = "sponsored-revert";
    headline = "The sponsor approved it, then the call reverted. Quota burned anyway.";
    detail = senderUntouched
      ? "Allowance fell by gasLimit × maxFeePerGas and the sender's balance did not move. An application revert is not a free transaction. Preflight is supposed to stop this before you sign."
      : "Allowance fell by the gas limit, and the sender's balance also moved. This is not a clean rejection. The quota burn is the allowance drop.";
  } else if (report.status === 0 && quotaUntouched && senderPaidFee) {
    feeClass = "sender-charged-rejection";
    headline = "Rejected. The sender paid, and the quota did not move.";
    detail =
      "The sponsor refused this transaction, so the allowance is unchanged. It was still included, and the sender was charged gasUsed × price.";
  } else if (report.status === 0 && quotaUntouched) {
    feeClass = "quota-intact-unclear";
    headline = "Quota held. The sender's balance move is not a clean fee.";
    detail =
      "The sponsor did not take allowance. Compare the sender debit with gas used before calling this a rejection charge.";
  }

  const notes: string[] = [];
  if (report.status === 1 && quotedQuota > actualFee) {
    notes.push(
      "Shrink the gas limit before you broadcast. Approved sponsorship debits the limit, then execution uses less.",
    );
  }
  if (allowanceDebit === null) {
    notes.push(
      "This sponsor did not answer allowanceOf. A shared vault balance is not attribution — the brief says so.",
    );
  }
  notes.push(
    "The sponsor proxy's own PROS balance often stays at zero. The pool sits locked in the registry, so that balance is not proof of who paid.",
  );

  return {
    feeClass,
    headline,
    detail,
    actualFee: actualFee.toString(),
    quotedQuota: quotedQuota.toString(),
    senderDebit: senderDebit.toString(),
    allowanceDebit: allowanceDebit === null ? null : allowanceDebit.toString(),
    notes,
  };
}

export function decidePreflight(input: {
  callReverted: boolean;
  remaining: bigint | null;
  gasLimit: bigint;
  maxFeePerGas: bigint;
  estimatedGas: bigint | null;
  targetAllowed: boolean | null;
}): Pick<PreflightResult, "action" | "title" | "reasons"> {
  const quoted = input.gasLimit * input.maxFeePerGas;
  const reasons: string[] = [];

  if (input.callReverted) {
    reasons.push(
      "The call reverts. If a sponsor still approves it, an application revert burns quota and charges the payer. Do not broadcast.",
    );
  }
  if (input.remaining !== null && quoted > input.remaining) {
    reasons.push(
      "gasLimit × maxFeePerGas is larger than the remaining allowance. A rejection that lands on-chain charges the sender, not the pool.",
    );
  }
  if (input.targetAllowed === false) {
    reasons.push("This sponsor does not list that target. The request should be rejected.");
  }

  if (reasons.length > 0) {
    return {
      action: "refuse",
      title: "Do not send.",
      reasons,
    };
  }

  if (input.remaining === null) {
    return {
      action: "warn",
      title: "Not safe. This sponsor did not show a per-account quota.",
      reasons: [
        "allowanceOf did not answer. The sponsor proxy balance and the registry vault are not a quota.",
        "The call itself does not revert. That only means the contract would run. It does not mean a sponsor will pay.",
      ],
    };
  }

  if (input.estimatedGas === null) {
    return {
      action: "warn",
      title: "The quote fits, but gas could not be estimated.",
      reasons: [
        "The quoted charge is inside the remaining allowance, and the call does not revert.",
        "Without an estimate, an oversized gas limit still reserves the whole limit. Estimate, then shrink it, before you sign.",
      ],
    };
  }

  if (input.gasLimit > input.estimatedGas * 3n) {
    return {
      action: "warn",
      title: "Sendable, but the gas limit is wasting quota.",
      reasons: [
        "The call looks like it would succeed, and it fits the allowance. Approved sponsorship still debits gasLimit × price, not gas used. Lower the limit before you sign.",
      ],
    };
  }

  const fit = "The quoted charge fits the remaining allowance.";

  return {
    action: "send",
    title: "Safe to send as a sponsored transaction.",
    reasons: [
      "The call does not revert.",
      fit,
      "Keep the gas limit close to the estimate. The quota moves by the limit.",
    ],
  };
}

export function proofChecks(report: Report): ProofCheck[] {
  const verdict = attribute(report);
  const quoted = bi(verdict.quotedQuota);
  const actual = bi(verdict.actualFee);
  const senderDebit = bi(verdict.senderDebit);
  const allowanceDebit = verdict.allowanceDebit === null ? null : bi(verdict.allowanceDebit);
  const checks: ProofCheck[] = [];

  checks.push({
    id: "type",
    label: "Type 0x53",
    pass: report.type === "0x53",
    detail: report.type === "0x53" ? "Native sponsored transaction." : `Type is ${report.type}.`,
  });

  const senderClean = senderDebit === 0n || senderDebit === actual;
  checks.push({
    id: "sender",
    label: "Sender balance",
    pass: senderClean,
    detail: senderClean
      ? senderDebit === 0n
        ? "Unchanged. The sender did not pay."
        : "Debited exactly gas used × price."
      : "The debit is neither zero nor the execution fee. Another transfer in this block may be mixed in.",
  });

  if (allowanceDebit === null) {
    checks.push({
      id: "allowance",
      label: "Per-account allowance",
      pass: false,
      detail: "allowanceOf did not answer. The vault balance is not a substitute.",
    });
  } else {
    const clean = allowanceDebit === 0n || allowanceDebit === quoted;
    checks.push({
      id: "allowance",
      label: "Allowance moved by the quote, or not at all",
      pass: clean,
      detail: clean
        ? allowanceDebit === 0n
          ? "Unchanged."
          : "Debited gas limit × max fee, not gas used."
        : "The allowance change is not the quoted reservation.",
    });
  }

  if (report.settlement) {
    const charged = bi(report.settlement.charged);
    const remOk = report.allowanceAfter !== null && report.settlement.remaining === report.allowanceAfter;
    const chargeOk = allowanceDebit !== null && charged === allowanceDebit && charged === quoted;
    checks.push({
      id: "log",
      label: "Settlement log agrees with storage",
      pass: chargeOk && remOk,
      detail:
        chargeOk && remOk
          ? "Charged word equals the allowance debit and the quote. Remaining word equals allowance after."
          : "The log and allowanceOf disagree. Do not file this receipt.",
    });
  } else if (report.status === 1 && report.type === "0x53") {
    checks.push({
      id: "log",
      label: "Settlement log on success",
      pass: false,
      detail: "A successful sponsored call left no settlement log.",
    });
  } else if (report.status === 0 && allowanceDebit === 0n) {
    checks.push({
      id: "log",
      label: "No settlement on rejection",
      pass: true,
      detail: "The sponsor did not write a settlement log, and the allowance did not move.",
    });
  }

  const named =
    verdict.feeClass === "sponsor-paid" ||
    verdict.feeClass === "sender-charged-rejection" ||
    verdict.feeClass === "sponsored-revert";
  checks.push({
    id: "class",
    label: "Outcome matches a fee rule",
    pass: named,
    detail: named
      ? verdict.headline
      : "The numbers do not match sponsor-paid, a sender-charged rejection, or a sponsored revert.",
  });

  return checks;
}

export function step2Covered(reports: Report[]): boolean {
  const classes = new Set(reports.map((report) => attribute(report).feeClass));
  const senders = new Set(reports.map((report) => report.from.toLowerCase()));
  return (
    classes.has("sponsor-paid") &&
    classes.has("sender-charged-rejection") &&
    classes.has("sponsored-revert") &&
    senders.size >= 3
  );
}

export function runsAreIndependent(reports: Report[]): boolean {
  const first = reports[0];
  const second = reports[2];
  if (!first || !second) return false;
  if (first.from.toLowerCase() === second.from.toLowerCase()) return false;
  if (first.allowanceAfter === null || second.allowanceBefore === null) return false;
  if (first.allowanceMarker === null || first.allowanceMarker !== second.allowanceMarker) return false;
  return first.allowanceAfter !== second.allowanceBefore;
}

export function controlSeparates(slots: { remaining: string | null }[]): boolean {
  if (slots.length < 3) return false;
  const values = slots.map((slot) => (slot.remaining === null ? null : BigInt(slot.remaining)));
  const control = values[2];
  const spent = values.slice(0, 2);
  if (control === null || spent.some((value) => value === null)) return false;
  return spent.every((value) => control > (value as bigint));
}

export function describeQuotaSplit(input: {
  aRemaining: bigint | null;
  bRemaining: bigint | null;
  sameAccount: boolean;
}): { independent: boolean; headline: string; detail: string } {
  if (input.sameAccount) {
    return {
      independent: false,
      headline: "That's one account, entered twice.",
      detail:
        "Account B has to be a different address. The control only counts if B can still send after A's quota is used up.",
    };
  }
  if (input.aRemaining === null || input.bRemaining === null) {
    return {
      independent: false,
      headline: "This sponsor does not expose a per-account allowance.",
      detail:
        "Do not treat the sponsor proxy balance, or the registry vault, as the quota. Who paid still comes from the sender's own balance and the payer field on the receipt.",
    };
  }
  if (input.aRemaining !== input.bRemaining) {
    const lower = input.aRemaining < input.bRemaining ? "A" : "B";
    return {
      independent: true,
      headline: "Separate quotas. A charge on one left the other alone.",
      detail: `${lower} has less remaining. One shared pool would have moved both numbers. B stays usable after A's boundary transactions.`,
    };
  }
  return {
    independent: true,
    headline: "Both accounts still show the same remaining.",
    detail:
      "The slots are still separate. They match because neither has been charged differently yet. After a boundary transaction, only the sender's number should move.",
  };
}
