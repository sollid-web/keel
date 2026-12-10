export type FeeClass =
  | "sponsor-paid"
  | "sender-charged-rejection"
  | "sponsored-revert"
  | "not-sponsored"
  | "quota-intact-unclear"
  | "incomplete";

export type Settlement = {
  user: string;
  period: string;
  charged: string;
  remaining: string;
};

export type Report = {
  hash: string;
  live: boolean;
  type: string;
  status: number;
  from: string;
  to: string;
  payer: string | null;
  payerData: string;
  gasLimit: string;
  gasUsed: string;
  maxFeePerGas: string;
  effectiveGasPrice: string;
  value: string;
  senderBefore: string;
  senderAfter: string;
  allowanceBefore: string | null;
  allowanceAfter: string | null;
  allowanceMarker: string | null;
  settlement: Settlement | null;
  blockNumber: number;
  input: string;
};

export type Attribution = {
  feeClass: FeeClass;
  headline: string;
  detail: string;
  actualFee: string;
  quotedQuota: string;
  senderDebit: string;
  allowanceDebit: string | null;
  notes: string[];
};

export type ProofCheck = {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
};

export type PreflightInput = {
  sponsor: string;
  from: string;
  to: string;
  data: string;
  gasLimit: string;
  maxFeeGwei: string;
};

export type PreflightResult = {
  action: "send" | "refuse" | "warn";
  title: string;
  reasons: string[];
  callReverted: boolean;
  revertMessage: string | null;
  remaining: string | null;
  quotedQuota: string;
  estimatedGas: string | null;
  recommendedGas: string | null;
  wastedQuota: string;
  targetAllowed: boolean | null;
};

export type QuotaSlot = {
  account: string;
  remaining: string | null;
  period: string | null;
};

export type QuotaRead = {
  sponsor: string;
  a: QuotaSlot;
  b: QuotaSlot;
};

export type PackResult = {
  reports: Report[];
  slots: QuotaSlot[];
};
