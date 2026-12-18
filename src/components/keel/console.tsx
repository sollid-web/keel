import { useState } from "react";
import { Anchor, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { attribute, describeQuotaSplit, proofChecks, step2Covered } from "@/lib/pharos/classify";
import {
  ATLANTIC,
  COHORT,
  REFERENCE_APP,
  RUN_REVERT,
  RUN_SUCCESS,
  SAMPLES,
  SPONSORS,
} from "@/lib/pharos/constants";
import { formatGwei, formatPhrs, shortAddr, shortHash } from "@/lib/pharos/format";
import { inspectTx, preflightTx, readQuotas, verifyPack } from "@/lib/pharos/inspect";
import { renderPacket } from "@/lib/pharos/packet";
import {
  CONTROL_SNAPSHOT,
  DECLINED_SNAPSHOT,
  REVERT_SNAPSHOT,
  TAMPER_SNAPSHOT,
} from "@/lib/pharos/samples";
import type { FeeClass, PackResult, PreflightResult, QuotaRead, Report } from "@/lib/pharos/types";

type Draft = {
  sponsor: string;
  from: string;
  to: string;
  data: string;
  gasLimit: string;
  maxFeeGwei: string;
};

const CASES: { id: string; label: string; hash: string; run: string; snapshot: Report }[] = [
  { id: "control", label: "B control", run: "Control", hash: SAMPLES.control, snapshot: CONTROL_SNAPSHOT },
  { id: "declined", label: "C declined", run: "Boundary", hash: SAMPLES.declined, snapshot: DECLINED_SNAPSHOT },
  { id: "tamper", label: "A value refused", run: "Boundary", hash: SAMPLES.tamper, snapshot: TAMPER_SNAPSHOT },
  { id: "revert", label: "A revert burned quota", run: "Boundary", hash: SAMPLES.revert, snapshot: REVERT_SNAPSHOT },
];

type Tone = "ok" | "bad" | "warn" | "neutral";

function toneFor(feeClass: FeeClass): Tone {
  if (feeClass === "sponsor-paid") return "ok";
  if (feeClass === "sender-charged-rejection" || feeClass === "sponsored-revert") return "bad";
  if (feeClass === "not-sponsored" || feeClass === "quota-intact-unclear") return "warn";
  return "neutral";
}

const toneClass: Record<Tone, string> = {
  ok: "bg-ok-bg text-ok",
  bad: "bg-bad-bg text-bad",
  warn: "bg-warn-bg text-warn",
  neutral: "bg-signal-bg text-signal",
};

export function KeelConsole() {
  const [hash, setHash] = useState<string>(SAMPLES.control);
  const [report, setReport] = useState<Report>(CONTROL_SNAPSHOT);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [preflight, setPreflight] = useState<PreflightResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({
    sponsor: SPONSORS.challenge,
    from: COHORT.b,
    to: REFERENCE_APP,
    data: RUN_SUCCESS,
    gasLimit: "60000",
    maxFeeGwei: "10",
  });
  const [accountA, setAccountA] = useState<string>(COHORT.a);
  const [accountB, setAccountB] = useState<string>(COHORT.b);
  const [quotaSponsor, setQuotaSponsor] = useState<string>(SPONSORS.challenge);
  const [quota, setQuota] = useState<QuotaRead | null>(null);
  const [readingQuota, setReadingQuota] = useState(false);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [pack, setPack] = useState<PackResult | null>(null);
  const [packing, setPacking] = useState(false);
  const [packError, setPackError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function read(nextHash: string) {
    setReading(true);
    setReadError(null);
    try {
      const live = await inspectTx({ data: { hash: nextHash } });
      setReport(live);
    } catch (error) {
      const known = CASES.find((item) => item.hash === nextHash);
      if (known) setReport(known.snapshot);
      setReadError(error instanceof Error ? error.message : "Atlantic did not answer.");
    } finally {
      setReading(false);
    }
  }

  function applyPreset(kind: "fit" | "over" | "revert") {
    setDraft({
      sponsor: SPONSORS.challenge,
      from: kind === "revert" ? COHORT.a : kind === "over" ? COHORT.c : COHORT.b,
      to: REFERENCE_APP,
      data: kind === "revert" ? RUN_REVERT : RUN_SUCCESS,
      gasLimit: kind === "over" ? "150000" : "60000",
      maxFeeGwei: "10",
    });
    setPreflight(null);
    setCheckError(null);
  }

  async function compareAccounts() {
    setReadingQuota(true);
    setQuotaError(null);
    try {
      const live = await readQuotas({
        data: { sponsor: quotaSponsor, accountA, accountB },
      });
      setQuota(live);
    } catch (error) {
      setQuota(null);
      setQuotaError(error instanceof Error ? error.message : "Atlantic did not answer.");
    } finally {
      setReadingQuota(false);
    }
  }
  async function check() {
    setChecking(true);
    setCheckError(null);
    try {
      const result = await preflightTx({ data: draft });
      setPreflight(result);
    } catch (error) {
      setPreflight(null);
      setCheckError(error instanceof Error ? error.message : "Preflight failed.");
    } finally {
      setChecking(false);
    }
  }

  async function runPack() {
    setPacking(true);
    setPackError(null);
    try {
      const live = await verifyPack({ data: {} });
      setPack(live);
    } catch (error) {
      setPackError(error instanceof Error ? error.message : "Atlantic did not answer.");
    } finally {
      setPacking(false);
    }
  }

  async function copyPacket(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  const ledger = CASES.map((item) => pack?.reports.find((report) => report.hash === item.hash) ?? item.snapshot);
  const ledgerChecks = ledger.flatMap((report) => proofChecks(report));
  const ledgerPassed = ledgerChecks.filter((check) => check.pass).length;
  const controlOk = step2Covered(ledger);
  const packet = renderPacket({
    reports: ledger,
    slots: pack?.slots ?? [],
    live: pack !== null,
  });

  const verdict = attribute(report);
  const tone = toneFor(verdict.feeClass);
  const quoted = BigInt(verdict.quotedQuota);
  const remaining = report.allowanceBefore ? BigInt(report.allowanceBefore) : null;
  const bar =
    remaining && remaining > 0n ? Number((quoted * 100n) / remaining) : quoted > 0n ? 100 : 0;
  const over = remaining !== null && quoted > remaining;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 font-mono text-sm tracking-wide text-signal uppercase">
            <Anchor className="size-4" aria-hidden />
            Atlantic testnet
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">Keel</h1>
          <p className="mt-3 max-w-2xl text-lg leading-snug text-muted">
            An approved call on ChallengeSponsor reserves the gas limit, not the gas used. A decline still lands and charges the sender. If the sponsor approves a call that then reverts, the quota burns anyway. These four receipts are your A, B, and C.
          </p>
          <button
            type="button"
            onClick={() => void runPack()}
            disabled={packing}
            className="mt-5 min-h-11 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-bg transition-colors duration-150 hover:bg-signal disabled:opacity-60"
          >
            {packing ? "Re-reading four receipts…" : "Re-verify on Atlantic"}
          </button>
          <p className="mt-3 font-mono text-sm text-muted">
            {ledgerPassed}/{ledgerChecks.length} checks
            {pack ? " · just read from Atlantic" : " · from verified snapshots"}
            {controlOk ? " · B, C, and the revert are all present" : " · a required outcome is missing"}
          </p>
          {packError ? <p className="mt-2 text-sm text-bad">{packError}. The snapshots stay on screen.</p> : null}
        </div>
      </header>

      <section className="mt-8">
        <h2 className="text-2xl font-semibold">Your three accounts</h2>
        <p className="mt-2 max-w-2xl text-muted">
          B’s success is the control, not a boundary. C had no budget, so the same call was declined and C paid
          the gas. A’s attached value was refused the same way. A’s <span className="font-mono">run(0)</span> was
          approved, then reverted, and the budget still dropped by the gas limit.
        </p>
        <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
          {CASES.map((item) => (
            <BoundaryRow
              key={item.id}
              run={item.run}
              kind={item.label}
              report={ledger.find((report) => report.hash === item.hash) ?? item.snapshot}
            />
          ))}
        </div>
        {pack ? (
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Allowances right now:{" "}
            {pack.slots
              .map((slot) => `${shortAddr(slot.account)} ${slot.remaining === null ? "n/a" : formatPhrs(slot.remaining)}`)
              .join(" · ")}
            .{" "}
            {controlOk
              ? "A, B, and C are separate grants. C is still at zero."
              : "The four receipts do not yet show a sponsored success, a decline, and an approved revert."}
          </p>
        ) : null}
      </section>

      <section className="mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block min-w-0 flex-1">
            <span className="text-sm font-semibold">Transaction hash</span>
            <input
              value={hash}
              onChange={(event) => setHash(event.target.value.trim())}
              spellCheck={false}
              className="mt-2 w-full rounded-xl border border-line bg-bg px-3 py-3 font-mono text-sm text-ink outline-none focus:border-signal"
            />
          </label>
          <button
            type="button"
            onClick={() => void read(hash)}
            disabled={reading}
            className="min-h-11 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-bg disabled:opacity-60"
          >
            {reading ? "Reading Atlantic…" : "Attribute"}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {CASES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setHash(item.hash);
                setReport(item.snapshot);
                setReadError(null);
                void read(item.hash);
              }}
              className="min-h-11 rounded-full border border-line bg-bg px-3 py-2 text-sm font-semibold"
            >
              {item.label}
            </button>
          ))}
        </div>
        {readError ? (
          <p className="mt-3 text-sm text-bad">
            Live read failed ({readError}). Showing the last verified snapshot for this hash when we have one.
          </p>
        ) : null}

        <div className={`mt-5 rounded-xl px-4 py-4 ${toneClass[tone]}`}>
          <p className="text-xs font-semibold tracking-wide uppercase">
            {report.live ? "Confirmed on Atlantic just now" : "Verified snapshot"} · block {report.blockNumber}
          </p>
          <h2 className="mt-1 text-xl font-semibold leading-snug">{verdict.headline}</h2>
          <p className="mt-2 max-w-3xl leading-relaxed">{verdict.detail}</p>
        </div>

        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          <Stat k="Type" v={report.type} />
          <Stat k="Status" v={report.status === 1 ? "Success" : "Reverted / rejected"} />
          <Stat k="Sender" v={shortAddr(report.from)} full={report.from} />
          <Stat k="Payer" v={report.payer ? shortAddr(report.payer) : "none"} full={report.payer ?? ""} />
          <Stat k="Gas limit" v={Number(report.gasLimit).toLocaleString()} />
          <Stat k="Gas used" v={Number(report.gasUsed).toLocaleString()} />
          <Stat k="Quota reserved" v={formatPhrs(verdict.quotedQuota)} />
          <Stat k="Fee actually burned" v={formatPhrs(verdict.actualFee)} />
          <Stat k="Sender debit" v={formatPhrs(verdict.senderDebit)} />
          <Stat
            k="Allowance debit"
            v={verdict.allowanceDebit === null ? "not exposed" : formatPhrs(verdict.allowanceDebit)}
          />
          <Stat k="Max fee" v={formatGwei(report.maxFeePerGas)} />
          <Stat k="Calldata" v={report.input} />
        </dl>

        {remaining !== null ? (
          <div className="mt-5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">Allowance before this tx vs quoted charge</span>
              <span className="font-mono text-muted">
                {formatPhrs(verdict.quotedQuota)} / {formatPhrs(remaining.toString())}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg">
              <div
                className={`h-full ${over ? "bg-bad" : "bg-ok"}`}
                style={{ width: `${Math.min(bar, 100)}%` }}
              />
            </div>
            {over ? (
              <p className="mt-2 text-sm text-bad">Quoted charge is bigger than the allowance that was left.</p>
            ) : null}
          </div>
        ) : null}

        <ul className="mt-5 divide-y divide-line border-t border-line">
          {proofChecks(report).map((check) => (
            <li key={check.id} className="flex items-start justify-between gap-4 py-3 text-sm">
              <div>
                <p className="font-semibold">{check.label}</p>
                <p className="mt-1 text-muted">{check.detail}</p>
              </div>
              <span className={`shrink-0 font-mono text-xs font-semibold ${check.pass ? "text-ok" : "text-bad"}`}>
                {check.pass ? "Pass" : "Fail"}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">
          The sponsor proxy’s own balance is not an input. It often stays at zero because the pool sits locked
          in the registry.
        </p>
        <a
          className="mt-4 inline-flex min-h-11 items-center font-mono text-sm text-signal underline"
          href={`${ATLANTIC.explorer}/tx/${report.hash}`}
          target="_blank"
          rel="noreferrer"
        >
          {shortHash(report.hash)} on the explorer
        </a>
      </section>

      <section className="mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <h2 className="text-2xl font-semibold">Preflight</h2>
        <p className="mt-2 max-w-2xl text-muted">
          Checks the call, the gas limit, and the remaining allowance before anything is signed. A warning
          here is cheaper than a quota debit.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Preset label="B would succeed" onClick={() => applyPreset("fit")} />
          <Preset label="C has no budget" onClick={() => applyPreset("over")} />
          <Preset label="A run(0) reverts" onClick={() => applyPreset("revert")} />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Sponsor" value={draft.sponsor} onChange={(sponsor) => setDraft({ ...draft, sponsor })} />
          <Field label="From" value={draft.from} onChange={(from) => setDraft({ ...draft, from })} />
          <Field label="To" value={draft.to} onChange={(to) => setDraft({ ...draft, to })} />
          <Field label="Calldata" value={draft.data} onChange={(data) => setDraft({ ...draft, data })} />
          <Field label="Gas limit" value={draft.gasLimit} onChange={(gasLimit) => setDraft({ ...draft, gasLimit })} />
          <Field
            label="Max fee (gwei)"
            value={draft.maxFeeGwei}
            onChange={(maxFeeGwei) => setDraft({ ...draft, maxFeeGwei })}
          />
        </div>
        <button
          type="button"
          onClick={() => void check()}
          disabled={checking}
          className="mt-4 min-h-11 rounded-xl bg-signal px-4 py-3 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {checking ? "Checking…" : "Check before send"}
        </button>
        {checkError ? <p className="mt-3 text-sm text-bad">{checkError}</p> : null}
        {preflight ? (
          <PreflightCard
            result={preflight}
            onUseGas={(gasLimit) => {
              setDraft((current) => ({ ...current, gasLimit }));
              setPreflight(null);
            }}
          />
        ) : null}
      </section>

      <section className="mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <h2 className="text-2xl font-semibold">Account B stays usable</h2>
        <p className="mt-2 max-w-2xl text-muted">
          These are the ChallengeSponsor grants. A started at 0.02 PROS, B at 0.01, and C at zero. A decline
          leaves C at zero. B’s control did not move A.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Sponsor" value={quotaSponsor} onChange={setQuotaSponsor} />
          <Field label="Account A" value={accountA} onChange={setAccountA} />
          <Field label="Account B" value={accountB} onChange={setAccountB} />
        </div>
        <button
          type="button"
          onClick={() => void compareAccounts()}
          disabled={readingQuota}
          className="mt-4 min-h-11 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {readingQuota ? "Reading allowances…" : "Compare A and B"}
        </button>
        {quotaError ? <p className="mt-3 text-sm text-bad">{quotaError}</p> : null}
        {quota ? <QuotaCard read={quota} /> : null}
      </section>

      <section className="mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold">Packet for the submission</h2>
            <p className="mt-2 max-w-2xl text-muted">
              The numbers a reviewer can check without trusting this page. Re-verify first if the line above
              still says snapshots.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void copyPacket(packet)}
            className="min-h-11 shrink-0 rounded-xl border border-line bg-bg px-4 py-3 text-sm font-semibold transition-colors duration-150 hover:border-signal"
          >
            {copied ? "Copied" : "Copy packet"}
          </button>
        </div>
        <pre className="mt-4 overflow-x-auto rounded-xl bg-bg p-4 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap">
          {packet}
        </pre>
        <p className="mt-4 text-sm leading-relaxed text-muted">
          A reviewer reruns this without the page.{" "}
          <a className="text-signal underline" href="/api/prove">
            /api/prove
          </a>{" "}
          re-reads the four receipts and returns the same checks as JSON. One hash is{" "}
          <span className="font-mono">/api/prove?hash=0x…</span>. In the repository,{" "}
          <span className="font-mono">npm run prove</span> is that read, and it exits only if every check passes.
        </p>
      </section>

      <section className="mt-8 mb-6 text-sm leading-relaxed text-muted">
        <p>
          Chain {ATLANTIC.chainId}. ChallengeSponsor {shortAddr(SPONSORS.challenge)}. ReferenceApp{" "}
          {shortAddr(REFERENCE_APP)}. The faucet sponsor is only the warmup. Paste a ChallengeSponsor hash above.
        </p>
        <p className="mt-3">
          <a className="text-signal underline" href="https://forms.gle/7hU3vY5B9r3NMEKi7" target="_blank" rel="noreferrer">
            Register accounts A, B, and C
          </a>
          <span> before you spend a shared quota. It does not refill. </span>
          <a className="text-signal underline" href="https://forms.gle/MZh3wVj4VYKg8qb36" target="_blank" rel="noreferrer">
            Submit the entry
          </a>
          .
        </p>
      </section>
    </main>
  );
}

function BoundaryRow({ run, kind, report }: { run: string; kind: string; report: Report }) {
  const verdict = attribute(report);
  const tone = toneFor(verdict.feeClass);
  const label =
    verdict.feeClass === "sponsor-paid"
      ? "Sponsor paid"
      : verdict.feeClass === "sender-charged-rejection"
        ? "Sender charged"
        : verdict.feeClass === "sponsored-revert"
          ? "Quota burned"
          : "Unresolved";
  return (
    <article className="grid gap-2 border-t border-line px-4 py-4 first:border-t-0 sm:grid-cols-[7rem_1fr_auto] sm:items-center">
      <p className="font-mono text-xs tracking-wide text-muted uppercase">
        {run}
        <span className="mt-1 block text-ink normal-case">{kind.replace(`${run} `, "")}</span>
      </p>
      <div className="min-w-0">
        <p className="font-mono text-sm break-all">{shortAddr(report.from)}</p>
        <p className="mt-1 text-sm text-muted">
          Block {report.blockNumber.toLocaleString()} · quota{" "}
          {verdict.allowanceDebit === null ? "n/a" : formatPhrs(verdict.allowanceDebit)} · sender{" "}
          {formatPhrs(verdict.senderDebit)}
          {report.settlement ? " · log agrees" : " · no settlement log"}
        </p>
      </div>
      <p className={`justify-self-start rounded-full px-2.5 py-1 text-xs font-semibold sm:justify-self-end ${toneClass[tone]}`}>
        {label}
      </p>
    </article>
  );
}

function Stat({ k, v, full }: { k: string; v: string; full?: string }) {
  return (
    <div className="rounded-xl bg-bg px-3 py-3">
      <dt className="text-xs font-semibold tracking-wide text-muted uppercase">{k}</dt>
      <dd className="mt-1 font-mono text-sm break-all" title={full || v}>
        {v}
      </dd>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
        spellCheck={false}
        className="mt-2 w-full rounded-xl border border-line bg-bg px-3 py-3 font-mono text-sm outline-none focus:border-signal"
      />
    </label>
  );
}

function Preset({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 rounded-full border border-line px-3 py-2 text-sm font-semibold"
    >
      {label}
    </button>
  );
}

function QuotaCard({ read }: { read: QuotaRead }) {
  const same = read.a.account.toLowerCase() === read.b.account.toLowerCase();
  const split = describeQuotaSplit({
    aRemaining: read.a.remaining === null ? null : BigInt(read.a.remaining),
    bRemaining: read.b.remaining === null ? null : BigInt(read.b.remaining),
    sameAccount: same,
  });
  const tone: Tone = split.independent ? "ok" : "warn";
  return (
    <div className="mt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <QuotaSlot label="A" slot={read.a} />
        <QuotaSlot label="B" slot={read.b} />
      </div>
      <div className={`mt-3 rounded-xl px-4 py-4 ${toneClass[tone]}`}>
        <p className="text-lg font-semibold">{split.headline}</p>
        <p className="mt-2 text-sm leading-relaxed">{split.detail}</p>
      </div>
    </div>
  );
}

function QuotaSlot({
  label,
  slot,
}: {
  label: string;
  slot: QuotaRead["a"];
}) {
  return (
    <div className="rounded-xl bg-bg px-3 py-3">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Account {label}</p>
      <p className="mt-1 font-mono text-sm break-all">{shortAddr(slot.account)}</p>
      <p className="mt-2 text-lg font-semibold">
        {slot.remaining === null ? "Not exposed" : formatPhrs(slot.remaining)}
      </p>
      {slot.period ? <p className="mt-1 font-mono text-xs text-muted">Period {slot.period}</p> : null}
    </div>
  );
}

function PreflightCard({
  result,
  onUseGas,
}: {
  result: PreflightResult;
  onUseGas: (gas: string) => void;
}) {
  const tone: Tone = result.action === "send" ? "ok" : result.action === "warn" ? "warn" : "bad";
  const Icon = result.action === "send" ? ShieldCheck : result.action === "warn" ? TriangleAlert : ShieldAlert;
  const recommend =
    result.recommendedGas !== null && /^[1-9][0-9]{0,8}$/.test(result.recommendedGas)
      ? result.recommendedGas
      : null;
  return (
    <div className={`mt-4 rounded-xl px-4 py-4 ${toneClass[tone]}`}>
      <p className="flex items-center gap-2 text-lg font-semibold">
        <Icon className="size-5" aria-hidden />
        {result.title}
      </p>
      <ul className="mt-2 space-y-1 text-sm leading-relaxed">
        {result.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
      <p className="mt-3 font-mono text-xs">
        Quoted {formatPhrs(result.quotedQuota)}
        {result.remaining ? ` · remaining ${formatPhrs(result.remaining)}` : " · allowance not exposed"}
        {result.estimatedGas ? ` · estimate ${Number(result.estimatedGas).toLocaleString()} gas` : ""}
      </p>
      {result.wastedQuota !== "0" ? (
        <p className="mt-2 text-sm leading-relaxed">
          Above the estimate, this limit reserves an extra {formatPhrs(result.wastedQuota)}. Approved
          sponsorship does not give that back.
        </p>
      ) : null}
      {recommend ? (
        <button
          type="button"
          onClick={() => onUseGas(recommend)}
          className="mt-3 min-h-11 rounded-xl border border-current px-3 py-2 text-sm font-semibold"
        >
          Use {Number(recommend).toLocaleString()} gas
        </button>
      ) : null}
    </div>
  );
}
