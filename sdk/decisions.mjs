// ChallengeSponsor.Decision, in enum order, with words a developer can act on.
export const DECISIONS = Object.freeze([
  { name: "Approved", says: "The sponsor will pay.", fix: null },
  {
    name: "Paused",
    says: "The sponsor is paused. Nothing it would pay for goes through right now.",
    fix: "Wait for the operator to unpause, or use another sponsor.",
  },
  {
    name: "WrongChain",
    says: "The transaction names a different chain id than the one the sponsor runs on.",
    fix: "Sign for chain 688689 (Pharos Atlantic).",
  },
  {
    name: "SenderMismatch",
    says: "The context claims a sender that did not sign the transaction.",
    fix: "Each account spends only its own budget. Sign with the account whose budget you mean to use.",
  },
  {
    name: "NotSingleCall",
    says: "The sponsor only pays for exactly one call per transaction.",
    fix: "Split the batch into one call per transaction.",
  },
  {
    name: "WrongTarget",
    says: "The sponsor does not pay for calls to this contract.",
    fix: "Point the call at the sponsor's allowed target, or pay for it yourself.",
  },
  {
    name: "NonZeroValue",
    says: "The call sends PROS along with it. The sponsor only pays for zero-value calls.",
    fix: "Set value to 0.",
  },
  {
    name: "WrongSelector",
    says: "The sponsor does not pay for this function.",
    fix: "Call the sponsor's allowed function, or pay for it yourself.",
  },
  {
    name: "GasLimitTooHigh",
    says: "The gas limit is above the sponsor's per-transaction cap.",
    fix: "Lower the gas limit to the cap or below. Keel's suggested limit is usually far smaller.",
  },
  {
    name: "InsufficientBudget",
    says: "This account's sponsor budget cannot cover gasLimit × maxFeePerGas.",
    fix: "Lower the gas limit or max fee to fit, or ask the sponsor operator for a top-up.",
  },
]);

export function describeDecision(code) {
  const index = Number(code);
  const entry = DECISIONS[index];
  if (!entry) {
    return { code: index, name: `Unknown(${index})`, says: "The sponsor returned a decision Keel does not know.", fix: null };
  }
  return { code: index, ...entry };
}
