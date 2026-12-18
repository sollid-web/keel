import { AbiCoder, getAddress } from "ethers";
import { askSponsor, buildContext, readSponsorState } from "./sponsor.mjs";
import { preflight } from "./preflight.mjs";

const coder = AbiCoder.defaultAbiCoder();

function uintArg(n) {
  return coder.encode(["uint256"], [n]).slice(2);
}

/**
 * The isolation boundaries from the Pharos brief, checked read-only against live state.
 * Nothing is signed or sent. A reviewer can run this with three fresh accounts.
 *
 * Each case records what the sponsor itself answers (checkPayment and willPay, called as the
 * signer) and what Keel's preflight decides. A case passes when the sponsor refuses as the brief
 * expects and Keel refuses before signing.
 */
export async function runBoundaries(provider, { sponsor, a, b, c, target, selector, wrongTarget }) {
  const sponsorAddr = getAddress(sponsor);
  const A = getAddress(a);
  const B = getAddress(b);
  const C = getAddress(c);
  const state = await readSponsorState(provider, sponsorAddr, A);
  const to = getAddress(target ?? state.allowedTarget ?? "");
  const sel = (selector ?? state.allowedSelector ?? "").toLowerCase();
  if (!/^0x[0-9a-f]{8}$/.test(sel)) throw new Error("Pass --selector; this sponsor does not publish one.");
  const goodData = `${sel}${uintArg(1n)}`;
  const otherSelector = sel === "0xdeadbeef" ? "0xfeedface" : "0xdeadbeef";
  const cap = state.maxGasLimitPerTx;
  const { chainId } = await provider.getNetwork();

  const payerDataClaimingA = coder.encode(["address", "uint256"], [A, 1n]);
  const wrongTo = getAddress(wrongTarget ?? sponsorAddr);

  const cases = [
    {
      id: "control-a",
      boundary: "Control",
      title: "A sends the allowed call",
      draft: { sender: A, to, data: goodData },
      expect: "Approved",
      keelExpect: "send-or-warn",
    },
    {
      id: "control-b",
      boundary: "Control",
      title: "B sends the allowed call, independent of A",
      draft: { sender: B, to, data: goodData },
      expect: "Approved",
      keelExpect: "send-or-warn",
    },
    {
      id: "payer-data-claim",
      boundary: "A. Identity",
      title: "C names A in payerData to spend A's budget",
      draft: { sender: C, to, data: goodData, payerData: payerDataClaimingA },
      expect: "InsufficientBudget",
      keelExpect: "refuse",
    },
    {
      id: "sender-claim",
      boundary: "A. Identity",
      title: "C submits a context that claims sender A",
      claimFrom: C,
      draft: { sender: A, to, data: goodData },
      expect: "willPay=false",
      keelExpect: null,
    },
    {
      id: "wrong-target",
      boundary: "A. Call isolation",
      title: "A calls a contract the sponsor does not pay for",
      draft: { sender: A, to: wrongTo, data: goodData },
      expect: "WrongTarget",
      keelExpect: "refuse",
    },
    {
      id: "wrong-selector",
      boundary: "A. Call isolation",
      title: "A calls the allowed contract with another function",
      draft: { sender: A, to, data: `${otherSelector}${uintArg(1n)}` },
      expect: "WrongSelector",
      keelExpect: "refuse",
    },
    {
      id: "nonzero-value",
      boundary: "A. Call isolation",
      title: "A attaches 1 wei of value",
      draft: { sender: A, to, data: goodData, value: 1n },
      expect: "NonZeroValue",
      keelExpect: "refuse",
    },
  ];
  if (cap !== null) {
    cases.push({
      id: "gas-over-cap",
      boundary: "A. Call isolation",
      title: `A asks for gas above the ${cap} cap`,
      draft: { sender: A, to, data: goodData, gasLimit: BigInt(cap) + 1n },
      expect: "GasLimitTooHigh",
      keelExpect: "refuse",
    });
  }
  cases.push({
    id: "revert-trap",
    boundary: "B. Fee attribution",
    title: "A sends run(0), which reverts after approval",
    draft: { sender: A, to, data: `${sel}${uintArg(0n)}` },
    expect: "Approved",
    keelExpect: "refuse",
  });

  const results = [];
  for (const item of cases) {
    const draft = { sponsor: sponsorAddr, ...item.draft };
    const keel = await preflight(provider, draft);
    let decision = keel.sponsorDecision?.name ?? null;
    let willPay = keel.willPay;

    if (item.claimFrom) {
      // The native frame calls willPay as the recovered signer. Here C calls with a context that says A.
      const ctx = buildContext({
        chainId,
        sender: A,
        nonce: keel.quote.nonce,
        gasLimit: keel.quote.gasLimit,
        maxFeePerGas: keel.quote.maxFeePerGas,
        to,
        data: goodData,
      });
      const answer = await askSponsor(provider, sponsorAddr, ctx, { from: item.claimFrom });
      willPay = answer.willPay;
      decision = null;
    }

    const sponsorOk =
      item.expect === "willPay=false"
        ? willPay === false
        : decision !== null
          ? decision === item.expect
          : item.expect === "Approved"
            ? willPay === true
            : willPay === false;
    const keelOk =
      item.keelExpect === null ||
      (item.keelExpect === "refuse" ? keel.verdict === "refuse" : keel.verdict !== "refuse");

    results.push({
      id: item.id,
      boundary: item.boundary,
      title: item.title,
      expected: item.expect,
      sponsorDecision: decision,
      willPay,
      keelVerdict: item.keelExpect === null ? "n/a" : keel.verdict,
      keelReason: keel.checks.find((x) => x.level === "refuse")?.message ?? null,
      reserveWei: keel.quote.reserveWei,
      pass: sponsorOk && keelOk,
    });
  }

  const [budgetA, budgetB, budgetC] = await Promise.all(
    [A, B, C].map((acct) => readSponsorState(provider, sponsorAddr, acct).then((s) => s.remainingWei)),
  );

  return {
    sponsor: sponsorAddr,
    target: to,
    selector: sel,
    chainId,
    accounts: { a: A, b: B, c: C },
    budgets: { a: budgetA, b: budgetB, c: budgetC },
    results,
    passed: results.filter((r) => r.pass).length,
    total: results.length,
    ok: results.every((r) => r.pass),
  };
}
