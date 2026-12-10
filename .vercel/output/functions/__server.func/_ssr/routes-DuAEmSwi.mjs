import { i as __toESM } from "../_runtime.mjs";
import { b as require_jsx_runtime, q as require_react } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as TSS_SERVER_FUNCTION, r as getServerFnById, t as createServerFn } from "./ssr.mjs";
import { a as SECOND_SPENDER, g as proofChecks, i as SAMPLES, l as attribute, n as DEMO_ACCOUNTS, o as SELECTORS, p as describeQuotaSplit, r as KNOWN_SENDER, s as SPONSORS, t as ATLANTIC, u as controlSeparates, x as runsAreIndependent } from "./prove-DUETdR0W.mjs";
import { i as string, r as object } from "../_libs/zod.mjs";
import { i as Anchor, n as ShieldCheck, r as ShieldAlert, t as TriangleAlert } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-DuAEmSwi.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function formatPhrs(wei) {
	const negative = wei.startsWith("-");
	const raw = negative ? wei.slice(1) : wei;
	const value = BigInt(raw);
	const base = 10n ** 18n;
	const whole = value / base;
	const frac = (value % base).toString().padStart(18, "0").replace(/0+$/, "");
	const body = frac ? `${whole.toString()}.${frac}` : whole.toString();
	return `${negative ? "-" : ""}${body} PHRS`;
}
function formatGwei(wei) {
	const value = BigInt(wei);
	const base = 10n ** 9n;
	const whole = value / base;
	const frac = (value % base).toString().padStart(9, "0").replace(/0+$/, "");
	return frac ? `${whole.toString()}.${frac} gwei` : `${whole.toString()} gwei`;
}
function shortAddr(addr) {
	if (addr.length < 12) return addr;
	return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}
function shortHash(hash) {
	if (hash.length < 16) return hash;
	return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}
var createSsrRpc = (functionId) => {
	const url = "/_serverFn/" + functionId;
	const serverFnMeta = { id: functionId };
	const fn = async (...args) => {
		return (await getServerFnById(functionId, { origin: "server" }))(...args);
	};
	return Object.assign(fn, {
		url,
		serverFnMeta,
		[TSS_SERVER_FUNCTION]: true
	});
};
var address = string().regex(/^0x[a-fA-F0-9]{40}$/);
var hash = string().regex(/^0x[a-fA-F0-9]{64}$/);
var hashInput = object({ hash });
var preflightInput = object({
	sponsor: address,
	from: address,
	to: address,
	data: string().regex(/^0x[a-fA-F0-9]*$/),
	gasLimit: string().regex(/^[1-9][0-9]{0,8}$/),
	maxFeeGwei: string().regex(/^[1-9][0-9]{0,4}$/)
});
var inspectTx = createServerFn({ method: "POST" }).validator((input) => hashInput.parse(input)).handler(createSsrRpc("f588d92a417b9b5b9bccadc82f1cd44c054855ce8eee964ea690783dd0b359b6"));
var preflightTx = createServerFn({ method: "POST" }).validator((input) => preflightInput.parse(input)).handler(createSsrRpc("bafd775a7cc95df9f1829f0e5cdc485d9082c3f6edfddc0e813e05969db53a60"));
var quotaInput = object({
	sponsor: address,
	accountA: address,
	accountB: address
});
var readQuotas = createServerFn({ method: "POST" }).validator((input) => quotaInput.parse(input)).handler(createSsrRpc("baf10f717602ad83e7862bad3844e9a1623d13e40efbec40540307f7d8821447"));
var verifyPack = createServerFn({ method: "POST" }).validator((input) => object({}).parse(input ?? {})).handler(createSsrRpc("8ad95f6b9e9eaccf4df75e8ec22b36e7c68d722eacd1292809c1da92931e72db"));
function renderPacket(input) {
	const lines = [
		"Keel boundary pack",
		`Chain ${ATLANTIC.chainId}  ${ATLANTIC.rpc}`,
		input.live ? "Source: re-read from Atlantic in this session." : "Source: verified snapshots. Re-verify before you submit.",
		`Sponsor ${SPONSORS.faucet}`,
		"Rule: an approved sponsorship debits allowance by gasLimit × maxFeePerGas. The sender balance stays. The settlement log's charged word matches that debit.",
		"Rule: a rejected transaction that is still included leaves the allowance unchanged and charges the sender gasUsed × effectiveGasPrice. There is no settlement log.",
		"Rule: if the sponsor approves a call that then reverts, the quota still burns. Preflight refuses a reverting eth_call so that case is not broadcast.",
		"The sponsor proxy balance is not used. The registry vault is not used.",
		""
	];
	for (const report of input.reports) {
		const verdict = attribute(report);
		const checks = proofChecks(report);
		const passed = checks.filter((check) => check.pass).length;
		lines.push(report.hash);
		lines.push(`  block ${report.blockNumber}  status ${report.status}  from ${report.from}`);
		lines.push(`  gasLimit ${report.gasLimit}  gasUsed ${report.gasUsed}  maxFeePerGas ${report.maxFeePerGas}`);
		lines.push(`  quoted ${verdict.quotedQuota}  allowanceDebit ${verdict.allowanceDebit ?? "n/a"}  senderDebit ${verdict.senderDebit}  fee ${verdict.actualFee}`);
		lines.push(report.settlement ? `  settlement charged ${report.settlement.charged}  remaining ${report.settlement.remaining}` : "  settlement none");
		lines.push(`  class ${verdict.feeClass}  checks ${passed}/${checks.length}`);
		lines.push("");
	}
	if (input.reports.length >= 3 && runsAreIndependent(input.reports)) {
		lines.push("Independence: run 2 started the same period with a full allowance after run 1 had already been charged. Different sender. Not one shared pool.");
		lines.push("");
	}
	if (input.slots.length > 0) {
		lines.push("Allowances at read time (separate storage, same sponsor):");
		for (const slot of input.slots) lines.push(`  ${slot.account}  ${slot.remaining ?? "not exposed"}  period ${slot.period ?? "-"}`);
		lines.push("");
	}
	lines.push(`${ATLANTIC.explorer}/tx/${input.reports[0]?.hash ?? ""}`);
	return lines.join("\n");
}
/** Verified against Atlantic at the blocks these transactions landed in. */
var APPROVED_SNAPSHOT = {
	hash: SAMPLES.approved,
	live: false,
	type: "0x53",
	status: 1,
	from: KNOWN_SENDER,
	to: SPONSORS.faucet,
	payer: SPONSORS.faucet,
	payerData: "0x",
	gasLimit: "120000",
	gasUsed: "60527",
	maxFeePerGas: "1000000000",
	effectiveGasPrice: "1000000000",
	value: "0",
	senderBefore: "1000000000000000",
	senderAfter: "1000000000000000",
	allowanceBefore: "10000000000000000",
	allowanceAfter: "9880000000000000",
	allowanceMarker: "20794",
	settlement: {
		user: KNOWN_SENDER,
		period: "20794",
		charged: "120000000000000",
		remaining: "9880000000000000"
	},
	blockNumber: 34123383,
	input: "0x06040618"
};
var REJECTED_SNAPSHOT = {
	hash: SAMPLES.rejected,
	live: false,
	type: "0x53",
	status: 0,
	from: KNOWN_SENDER,
	to: SPONSORS.faucet,
	payer: SPONSORS.faucet,
	payerData: "0x",
	gasLimit: "15000000",
	gasUsed: "31070",
	maxFeePerGas: "1000000000",
	effectiveGasPrice: "1000000000",
	value: "0",
	senderBefore: "1000000000000000",
	senderAfter: "968930000000000",
	allowanceBefore: "9880000000000000",
	allowanceAfter: "9880000000000000",
	allowanceMarker: "20794",
	settlement: null,
	blockNumber: 34123397,
	input: "0x06040618"
};
/** Same gas figures, later blocks, a different sender. Not a replay of the first pair. */
var REPEAT_APPROVED_SNAPSHOT = {
	hash: SAMPLES.repeatApproved,
	live: false,
	type: "0x53",
	status: 1,
	from: SECOND_SPENDER,
	to: SPONSORS.faucet,
	payer: SPONSORS.faucet,
	payerData: "0x",
	gasLimit: "120000",
	gasUsed: "60527",
	maxFeePerGas: "1000000000",
	effectiveGasPrice: "1000000000",
	value: "0",
	senderBefore: "9685000000000000",
	senderAfter: "9685000000000000",
	allowanceBefore: "10000000000000000",
	allowanceAfter: "9880000000000000",
	allowanceMarker: "20794",
	settlement: {
		user: SECOND_SPENDER,
		period: "20794",
		charged: "120000000000000",
		remaining: "9880000000000000"
	},
	blockNumber: 34139284,
	input: "0x06040618"
};
var REPEAT_REJECTED_SNAPSHOT = {
	hash: SAMPLES.repeatRejected,
	live: false,
	type: "0x53",
	status: 0,
	from: SECOND_SPENDER,
	to: SPONSORS.faucet,
	payer: SPONSORS.faucet,
	payerData: "0x",
	gasLimit: "15000000",
	gasUsed: "31070",
	maxFeePerGas: "1000000000",
	effectiveGasPrice: "1000000000",
	value: "0",
	senderBefore: "9685000000000000",
	senderAfter: "9653930000000000",
	allowanceBefore: "9880000000000000",
	allowanceAfter: "9880000000000000",
	allowanceMarker: "20794",
	settlement: null,
	blockNumber: 34139297,
	input: "0x06040618"
};
SAMPLES.approved, SAMPLES.rejected, SAMPLES.repeatApproved, SAMPLES.repeatRejected;
var CASES = [
	{
		id: "approved",
		label: "Run 1 approved",
		run: "Run 1",
		hash: SAMPLES.approved,
		snapshot: APPROVED_SNAPSHOT
	},
	{
		id: "rejected",
		label: "Run 1 rejected",
		run: "Run 1",
		hash: SAMPLES.rejected,
		snapshot: REJECTED_SNAPSHOT
	},
	{
		id: "repeat-approved",
		label: "Run 2 approved",
		run: "Run 2",
		hash: SAMPLES.repeatApproved,
		snapshot: REPEAT_APPROVED_SNAPSHOT
	},
	{
		id: "repeat-rejected",
		label: "Run 2 rejected",
		run: "Run 2",
		hash: SAMPLES.repeatRejected,
		snapshot: REPEAT_REJECTED_SNAPSHOT
	}
];
function toneFor(feeClass) {
	if (feeClass === "sponsor-paid") return "ok";
	if (feeClass === "sender-charged-rejection" || feeClass === "sponsored-revert") return "bad";
	if (feeClass === "not-sponsored" || feeClass === "quota-intact-unclear") return "warn";
	return "neutral";
}
var toneClass = {
	ok: "bg-ok-bg text-ok",
	bad: "bg-bad-bg text-bad",
	warn: "bg-warn-bg text-warn",
	neutral: "bg-signal-bg text-signal"
};
function KeelConsole() {
	const [hash, setHash] = (0, import_react.useState)(SAMPLES.approved);
	const [report, setReport] = (0, import_react.useState)(APPROVED_SNAPSHOT);
	const [reading, setReading] = (0, import_react.useState)(false);
	const [readError, setReadError] = (0, import_react.useState)(null);
	const [preflight, setPreflight] = (0, import_react.useState)(null);
	const [checking, setChecking] = (0, import_react.useState)(false);
	const [checkError, setCheckError] = (0, import_react.useState)(null);
	const [draft, setDraft] = (0, import_react.useState)({
		sponsor: SPONSORS.faucet,
		from: KNOWN_SENDER,
		to: SPONSORS.faucet,
		data: SELECTORS.currentPeriod,
		gasLimit: "60000",
		maxFeeGwei: "1"
	});
	const [accountA, setAccountA] = (0, import_react.useState)(DEMO_ACCOUNTS.spent);
	const [accountB, setAccountB] = (0, import_react.useState)(DEMO_ACCOUNTS.untouched);
	const [quotaSponsor, setQuotaSponsor] = (0, import_react.useState)(SPONSORS.faucet);
	const [quota, setQuota] = (0, import_react.useState)(null);
	const [readingQuota, setReadingQuota] = (0, import_react.useState)(false);
	const [quotaError, setQuotaError] = (0, import_react.useState)(null);
	const [pack, setPack] = (0, import_react.useState)(null);
	const [packing, setPacking] = (0, import_react.useState)(false);
	const [packError, setPackError] = (0, import_react.useState)(null);
	const [copied, setCopied] = (0, import_react.useState)(false);
	async function read(nextHash) {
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
	function applyPreset(kind) {
		setDraft({
			sponsor: SPONSORS.faucet,
			from: KNOWN_SENDER,
			to: SPONSORS.faucet,
			data: kind === "revert" ? "0xdeadbeef" : SELECTORS.currentPeriod,
			gasLimit: kind === "over" ? "15000000" : "60000",
			maxFeeGwei: "1"
		});
		setPreflight(null);
		setCheckError(null);
	}
	async function compareAccounts() {
		setReadingQuota(true);
		setQuotaError(null);
		try {
			const live = await readQuotas({ data: {
				sponsor: quotaSponsor,
				accountA,
				accountB
			} });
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
	async function copyPacket(text) {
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
	const controlOk = pack ? controlSeparates(pack.slots) : null;
	const independent = runsAreIndependent(ledger);
	const packet = renderPacket({
		reports: ledger,
		slots: pack?.slots ?? [],
		live: pack !== null
	});
	const verdict = attribute(report);
	const tone = toneFor(verdict.feeClass);
	const quoted = BigInt(verdict.quotedQuota);
	const remaining = report.allowanceBefore ? BigInt(report.allowanceBefore) : null;
	const bar = remaining && remaining > 0n ? Number(quoted * 100n / remaining) : quoted > 0n ? 100 : 0;
	const over = remaining !== null && quoted > remaining;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("header", {
				className: "flex items-start justify-between gap-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "flex items-center gap-2 font-mono text-sm tracking-wide text-signal uppercase",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Anchor, {
							className: "size-4",
							"aria-hidden": true
						}), "Atlantic testnet"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
						className: "mt-2 text-4xl font-semibold tracking-tight sm:text-5xl",
						children: "Keel"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-3 max-w-2xl text-lg leading-snug text-muted",
						children: "An approved sponsor on Atlantic is charged for the gas limit, not the gas used. A rejection that still lands charges the sender. Keel proves both rules on two accounts, and it refuses a reverting call before you sign."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => void runPack(),
						disabled: packing,
						className: "mt-5 min-h-11 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-bg transition-colors duration-150 hover:bg-signal disabled:opacity-60",
						children: packing ? "Re-reading four receipts…" : "Re-verify on Atlantic"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-3 font-mono text-sm text-muted",
						children: [
							ledgerPassed,
							"/",
							ledgerChecks.length,
							" checks",
							pack ? " · just read from Atlantic" : " · from verified snapshots",
							independent ? " · run 2 was not debited by run 1" : " · the two runs are not independent"
						]
					}),
					packError ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-2 text-sm text-bad",
						children: [packError, ". The snapshots stay on screen."]
					}) : null
				] })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "mt-8",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-2xl font-semibold",
						children: "Same boundaries, second account"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2 max-w-2xl text-muted",
						children: "Run 2 is a later block and a different sender, with the same gas limit and the same price. The allowance debit and the sender debit match run 1 to the wei. That is the rule, not one lucky receipt."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-4 overflow-hidden rounded-2xl border border-line bg-surface",
						children: CASES.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BoundaryRow, {
							run: item.run,
							kind: item.label,
							report: ledger.find((report) => report.hash === item.hash) ?? item.snapshot
						}, item.id))
					}),
					pack ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-3 text-sm leading-relaxed text-muted",
						children: [
							"Allowances right now:",
							" ",
							pack.slots.map((slot) => `${shortAddr(slot.account)} ${slot.remaining === null ? "n/a" : formatPhrs(slot.remaining)}`).join(" · "),
							".",
							" ",
							controlOk ? "The untouched account is still ahead of both spenders." : "They match. That is a new period refilling each slot, not one shared pool. The receipts above are unchanged, and run 2 still started full after run 1 had already been charged."
						]
					}) : null
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-6",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-3 sm:flex-row sm:items-end",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block min-w-0 flex-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-sm font-semibold",
								children: "Transaction hash"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: hash,
								onChange: (event) => setHash(event.target.value.trim()),
								spellCheck: false,
								className: "mt-2 w-full rounded-xl border border-line bg-bg px-3 py-3 font-mono text-sm text-ink outline-none focus:border-signal"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => void read(hash),
							disabled: reading,
							className: "min-h-11 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-bg disabled:opacity-60",
							children: reading ? "Reading Atlantic…" : "Attribute"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-3 flex flex-wrap gap-2",
						children: CASES.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => {
								setHash(item.hash);
								setReport(item.snapshot);
								setReadError(null);
								read(item.hash);
							},
							className: "min-h-11 rounded-full border border-line bg-bg px-3 py-2 text-sm font-semibold",
							children: item.label
						}, item.id))
					}),
					readError ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-3 text-sm text-bad",
						children: [
							"Live read failed (",
							readError,
							"). Showing the last verified snapshot for this hash when we have one."
						]
					}) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `mt-5 rounded-xl px-4 py-4 ${toneClass[tone]}`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-xs font-semibold tracking-wide uppercase",
								children: [
									report.live ? "Confirmed on Atlantic just now" : "Verified snapshot",
									" · block ",
									report.blockNumber
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "mt-1 text-xl font-semibold leading-snug",
								children: verdict.headline
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-2 max-w-3xl leading-relaxed",
								children: verdict.detail
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
						className: "mt-5 grid gap-3 sm:grid-cols-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Type",
								v: report.type
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Status",
								v: report.status === 1 ? "Success" : "Reverted / rejected"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Sender",
								v: shortAddr(report.from),
								full: report.from
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Payer",
								v: report.payer ? shortAddr(report.payer) : "none",
								full: report.payer ?? ""
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Gas limit",
								v: Number(report.gasLimit).toLocaleString()
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Gas used",
								v: Number(report.gasUsed).toLocaleString()
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Quota reserved",
								v: formatPhrs(verdict.quotedQuota)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Fee actually burned",
								v: formatPhrs(verdict.actualFee)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Sender debit",
								v: formatPhrs(verdict.senderDebit)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Allowance debit",
								v: verdict.allowanceDebit === null ? "not exposed" : formatPhrs(verdict.allowanceDebit)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Max fee",
								v: formatGwei(report.maxFeePerGas)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Stat, {
								k: "Calldata",
								v: report.input
							})
						]
					}),
					remaining !== null ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-baseline justify-between gap-3 text-sm",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-semibold",
									children: "Allowance before this tx vs quoted charge"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "font-mono text-muted",
									children: [
										formatPhrs(verdict.quotedQuota),
										" / ",
										formatPhrs(remaining.toString())
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "mt-2 h-2 overflow-hidden rounded-full bg-bg",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: `h-full ${over ? "bg-bad" : "bg-ok"}`,
									style: { width: `${Math.min(bar, 100)}%` }
								})
							}),
							over ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-2 text-sm text-bad",
								children: "Quoted charge is bigger than the allowance that was left."
							}) : null
						]
					}) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
						className: "mt-5 divide-y divide-line border-t border-line",
						children: proofChecks(report).map((check) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
							className: "flex items-start justify-between gap-4 py-3 text-sm",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-semibold",
								children: check.label
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1 text-muted",
								children: check.detail
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `shrink-0 font-mono text-xs font-semibold ${check.pass ? "text-ok" : "text-bad"}`,
								children: check.pass ? "Pass" : "Fail"
							})]
						}, check.id))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-3 text-sm text-muted",
						children: "The sponsor proxy’s own balance is not an input. It often stays at zero because the pool sits locked in the registry."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
						className: "mt-4 inline-flex min-h-11 items-center font-mono text-sm text-signal underline",
						href: `${ATLANTIC.explorer}/tx/${report.hash}`,
						target: "_blank",
						rel: "noreferrer",
						children: [shortHash(report.hash), " on the explorer"]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-6",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-2xl font-semibold",
						children: "Preflight"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2 max-w-2xl text-muted",
						children: "Checks the call, the gas limit, and the remaining allowance before anything is signed. A warning here is cheaper than a quota debit."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 flex flex-wrap gap-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Preset, {
								label: "Fits the quota",
								onClick: () => applyPreset("fit")
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Preset, {
								label: "15,000,000 gas",
								onClick: () => applyPreset("over")
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Preset, {
								label: "Call will revert",
								onClick: () => applyPreset("revert")
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 grid gap-3 sm:grid-cols-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "Sponsor",
								value: draft.sponsor,
								onChange: (sponsor) => setDraft({
									...draft,
									sponsor
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "From",
								value: draft.from,
								onChange: (from) => setDraft({
									...draft,
									from
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "To",
								value: draft.to,
								onChange: (to) => setDraft({
									...draft,
									to
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "Calldata",
								value: draft.data,
								onChange: (data) => setDraft({
									...draft,
									data
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "Gas limit",
								value: draft.gasLimit,
								onChange: (gasLimit) => setDraft({
									...draft,
									gasLimit
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "Max fee (gwei)",
								value: draft.maxFeeGwei,
								onChange: (maxFeeGwei) => setDraft({
									...draft,
									maxFeeGwei
								})
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => void check(),
						disabled: checking,
						className: "mt-4 min-h-11 rounded-xl bg-signal px-4 py-3 text-sm font-semibold text-bg disabled:opacity-60",
						children: checking ? "Checking…" : "Check before send"
					}),
					checkError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-3 text-sm text-bad",
						children: checkError
					}) : null,
					preflight ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PreflightCard, {
						result: preflight,
						onUseGas: (gasLimit) => {
							setDraft((current) => ({
								...current,
								gasLimit
							}));
							setPreflight(null);
						}
					}) : null
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-6",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "text-2xl font-semibold",
						children: "Account B stays usable"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2 max-w-2xl text-muted",
						children: "Quota is stored per address on the warmup sponsor. A and the second spender have already been charged 0.00012 PHRS each. The control address has not. If this were one pool, the control would have moved with them."
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 grid gap-3 sm:grid-cols-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "Sponsor",
								value: quotaSponsor,
								onChange: setQuotaSponsor
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "Account A",
								value: accountA,
								onChange: setAccountA
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
								label: "Account B",
								value: accountB,
								onChange: setAccountB
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => void compareAccounts(),
						disabled: readingQuota,
						className: "mt-4 min-h-11 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-bg disabled:opacity-60",
						children: readingQuota ? "Reading allowances…" : "Compare A and B"
					}),
					quotaError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-3 text-sm text-bad",
						children: quotaError
					}) : null,
					quota ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(QuotaCard, { read: quota }) : null
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-6",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "text-2xl font-semibold",
							children: "Packet for the submission"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 max-w-2xl text-muted",
							children: "The numbers a reviewer can check without trusting this page. Re-verify first if the line above still says snapshots."
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => void copyPacket(packet),
							className: "min-h-11 shrink-0 rounded-xl border border-line bg-bg px-4 py-3 text-sm font-semibold transition-colors duration-150 hover:border-signal",
							children: copied ? "Copied" : "Copy packet"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
						className: "mt-4 overflow-x-auto rounded-xl bg-bg p-4 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap",
						children: packet
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-4 text-sm leading-relaxed text-muted",
						children: [
							"A reviewer reruns this without the page.",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
								className: "text-signal underline",
								href: "/api/prove",
								children: "/api/prove"
							}),
							" ",
							"re-reads the four receipts and returns the same checks as JSON. One hash is",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "font-mono",
								children: "/api/prove?hash=0x…"
							}),
							". In the repository,",
							" ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "font-mono",
								children: "npm run prove"
							}),
							" is that read, and it exits only if every check passes."
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "mt-8 mb-6 text-sm leading-relaxed text-muted",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
					"Chain ",
					ATLANTIC.chainId,
					". Warmup sponsor ",
					shortAddr(SPONSORS.faucet),
					". Core sponsor",
					" ",
					shortAddr(SPONSORS.core),
					". The core sponsor does not expose allowanceOf — paste it above and Keel will say so, instead of guessing from the vault."
				] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mt-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
							className: "text-signal underline",
							href: "https://forms.gle/7hU3vY5B9r3NMEKi7",
							target: "_blank",
							rel: "noreferrer",
							children: "Register accounts A, B, and C"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: " before you spend a shared quota. It does not refill. " }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
							className: "text-signal underline",
							href: "https://forms.gle/MZh3wVj4VYKg8qb36",
							target: "_blank",
							rel: "noreferrer",
							children: "Submit the entry"
						}),
						"."
					]
				})]
			})
		]
	});
}
function BoundaryRow({ run, kind, report }) {
	const verdict = attribute(report);
	const tone = toneFor(verdict.feeClass);
	const label = verdict.feeClass === "sponsor-paid" ? "Sponsor paid" : verdict.feeClass === "sender-charged-rejection" ? "Sender charged" : verdict.feeClass === "sponsored-revert" ? "Quota burned" : "Unresolved";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
		className: "grid gap-2 border-t border-line px-4 py-4 first:border-t-0 sm:grid-cols-[7rem_1fr_auto] sm:items-center",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "font-mono text-xs tracking-wide text-muted uppercase",
				children: [run, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "mt-1 block text-ink normal-case",
					children: kind.replace(`${run} `, "")
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "min-w-0",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "font-mono text-sm break-all",
					children: shortAddr(report.from)
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "mt-1 text-sm text-muted",
					children: [
						"Block ",
						report.blockNumber.toLocaleString(),
						" · quota",
						" ",
						verdict.allowanceDebit === null ? "n/a" : formatPhrs(verdict.allowanceDebit),
						" · sender",
						" ",
						formatPhrs(verdict.senderDebit),
						report.settlement ? " · log agrees" : " · no settlement log"
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: `justify-self-start rounded-full px-2.5 py-1 text-xs font-semibold sm:justify-self-end ${toneClass[tone]}`,
				children: label
			})
		]
	});
}
function Stat({ k, v, full }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-xl bg-bg px-3 py-3",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
			className: "text-xs font-semibold tracking-wide text-muted uppercase",
			children: k
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
			className: "mt-1 font-mono text-sm break-all",
			title: full || v,
			children: v
		})]
	});
}
function Field({ label, value, onChange }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "block",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-sm font-semibold",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			value,
			onChange: (event) => onChange(event.target.value.trim()),
			spellCheck: false,
			className: "mt-2 w-full rounded-xl border border-line bg-bg px-3 py-3 font-mono text-sm outline-none focus:border-signal"
		})]
	});
}
function Preset({ label, onClick }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
		type: "button",
		onClick,
		className: "min-h-11 rounded-full border border-line px-3 py-2 text-sm font-semibold",
		children: label
	});
}
function QuotaCard({ read }) {
	const same = read.a.account.toLowerCase() === read.b.account.toLowerCase();
	const split = describeQuotaSplit({
		aRemaining: read.a.remaining === null ? null : BigInt(read.a.remaining),
		bRemaining: read.b.remaining === null ? null : BigInt(read.b.remaining),
		sameAccount: same
	});
	const tone = split.independent ? "ok" : "warn";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mt-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid gap-3 sm:grid-cols-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(QuotaSlot, {
				label: "A",
				slot: read.a
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(QuotaSlot, {
				label: "B",
				slot: read.b
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: `mt-3 rounded-xl px-4 py-4 ${toneClass[tone]}`,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-lg font-semibold",
				children: split.headline
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-sm leading-relaxed",
				children: split.detail
			})]
		})]
	});
}
function QuotaSlot({ label, slot }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-xl bg-bg px-3 py-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "text-xs font-semibold tracking-wide text-muted uppercase",
				children: ["Account ", label]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1 font-mono text-sm break-all",
				children: shortAddr(slot.account)
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-lg font-semibold",
				children: slot.remaining === null ? "Not exposed" : formatPhrs(slot.remaining)
			}),
			slot.period ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-1 font-mono text-xs text-muted",
				children: ["Period ", slot.period]
			}) : null
		]
	});
}
function PreflightCard({ result, onUseGas }) {
	const tone = result.action === "send" ? "ok" : result.action === "warn" ? "warn" : "bad";
	const Icon = result.action === "send" ? ShieldCheck : result.action === "warn" ? TriangleAlert : ShieldAlert;
	const recommend = result.recommendedGas !== null && /^[1-9][0-9]{0,8}$/.test(result.recommendedGas) ? result.recommendedGas : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `mt-4 rounded-xl px-4 py-4 ${toneClass[tone]}`,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "flex items-center gap-2 text-lg font-semibold",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, {
					className: "size-5",
					"aria-hidden": true
				}), result.title]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				className: "mt-2 space-y-1 text-sm leading-relaxed",
				children: result.reasons.map((reason) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: reason }, reason))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-3 font-mono text-xs",
				children: [
					"Quoted ",
					formatPhrs(result.quotedQuota),
					result.remaining ? ` · remaining ${formatPhrs(result.remaining)}` : " · allowance not exposed",
					result.estimatedGas ? ` · estimate ${Number(result.estimatedGas).toLocaleString()} gas` : ""
				]
			}),
			result.wastedQuota !== "0" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-2 text-sm leading-relaxed",
				children: [
					"Above the estimate, this limit reserves an extra ",
					formatPhrs(result.wastedQuota),
					". Approved sponsorship does not give that back."
				]
			}) : null,
			recommend ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => onUseGas(recommend),
				className: "mt-3 min-h-11 rounded-xl border border-current px-3 py-2 text-sm font-semibold",
				children: [
					"Use ",
					Number(recommend).toLocaleString(),
					" gas"
				]
			}) : null
		]
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeelConsole, {});
}
//#endregion
export { Home as component };
