//#region node_modules/.nitro/vite/services/ssr/assets/prove-DUETdR0W.js
var ATLANTIC = {
	chainId: 688689,
	rpc: "https://atlantic.dplabs-internal.com",
	explorer: "https://atlantic.pharosscan.xyz",
	gasToken: "PHRS"
};
var SPONSORS = {
	faucet: "0x0873e89858d3b08da1b7bd63a8846a12ffdb1356",
	core: "0x78e4f60a08118f57b63f063bac296cc38a4ada66",
	registry: "0x6971878d08a820dcd2ac83a879752788ade4f6c5"
};
var SELECTORS = {
	allowanceOf: "0xbfd2385e",
	sponsoredTarget: "0x2819f26b",
	currentPeriod: "0x06040618"
};
var SAMPLES = {
	approved: "0x0a8de4509bf86c3f62e23668287d95c62336f1812935018d70d73ff7bfbf8b27",
	rejected: "0x8f416069eeb4e46aaba316880df30a5713783a879d02f846c745046a40a790c8",
	repeatApproved: "0xd20fad2767151d959e517411ab390c3ad60983144b1d21ef59d97bc279fb7834",
	repeatRejected: "0xefd87b782823d05d3cd7a2fd344757b305deb66f0757950877f7d5fe6bbbe844"
};
var KNOWN_SENDER = "0x72e01ef2de1e44aff77e2f7a8c0ad19e0301b17d";
var SECOND_SPENDER = "0xbf0c0f6571c562d40f75044672bf8100fd2cc37f";
var DEMO_ACCOUNTS = {
	spent: KNOWN_SENDER,
	repeat: SECOND_SPENDER,
	untouched: "0x1111111111111111111111111111111111111111"
};
var BOUNDARY_HASHES = [
	SAMPLES.approved,
	SAMPLES.rejected,
	SAMPLES.repeatApproved,
	SAMPLES.repeatRejected
];
async function rpc(method, params) {
	const response = await fetch(ATLANTIC.rpc, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: 1,
			method,
			params
		}),
		signal: AbortSignal.timeout(12e3)
	});
	if (!response.ok) throw new Error(`Atlantic RPC returned ${response.status}.`);
	const body = await response.json();
	if (body.error) throw new Error(body.error.message || "Atlantic RPC rejected the request.");
	return body.result;
}
function hexQty(hex, fallback = "0") {
	if (!hex || hex === "0x") return fallback;
	return BigInt(hex).toString();
}
function padAddress(addr) {
	return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}
function decodeAllowance(data) {
	if (!data || data === "0x" || data.length < 130) return null;
	return {
		remaining: BigInt(`0x${data.slice(2, 66)}`).toString(),
		marker: BigInt(`0x${data.slice(66, 130)}`).toString()
	};
}
async function allowanceAt(sponsor, account, block) {
	try {
		return await rpc("eth_call", [{
			to: sponsor,
			data: `${SELECTORS.allowanceOf}${padAddress(account)}`
		}, block]);
	} catch {
		return null;
	}
}
function decodeSettlement(logs, sender) {
	if (!logs) return null;
	for (const log of logs) {
		const topics = log.topics ?? [];
		const data = log.data ?? "0x";
		if (topics[0] !== "0x7aeb3a6fc5527c1e9210b99d13a68b8456610b8d2d24aa64cf8ae060a911f372" || topics.length < 3 || data.length < 194) continue;
		const user = `0x${topics[1].slice(26)}`.toLowerCase();
		if (user !== sender) continue;
		return {
			user,
			period: BigInt(topics[2]).toString(),
			charged: BigInt(`0x${data.slice(66, 130)}`).toString(),
			remaining: BigInt(`0x${data.slice(130, 194)}`).toString()
		};
	}
	return null;
}
async function loadReport(hash) {
	const tx = await rpc("eth_getTransactionByHash", [hash]);
	if (!tx || !tx.blockNumber) throw new Error("No mined transaction with that hash on Atlantic.");
	const receipt = await rpc("eth_getTransactionReceipt", [hash]);
	if (!receipt) throw new Error("Atlantic has the transaction but not the receipt yet.");
	const block = BigInt(tx.blockNumber);
	const previous = `0x${(block - 1n).toString(16)}`;
	const sender = (tx.from || receipt.from || "").toLowerCase();
	const payer = (tx.payer || receipt.payer || "").toLowerCase();
	const [before, after, allowanceBeforeRaw, allowanceAfterRaw] = await Promise.all([
		rpc("eth_getBalance", [sender, previous]),
		rpc("eth_getBalance", [sender, tx.blockNumber]),
		payer ? allowanceAt(payer, sender, previous) : Promise.resolve(null),
		payer ? allowanceAt(payer, sender, tx.blockNumber) : Promise.resolve(null)
	]);
	const beforeDecoded = decodeAllowance(allowanceBeforeRaw);
	const afterDecoded = decodeAllowance(allowanceAfterRaw);
	return {
		hash,
		live: true,
		type: tx.type || receipt.type || "0x0",
		status: Number(BigInt(receipt.status || "0x0")),
		from: sender,
		to: (tx.to || receipt.to || "").toLowerCase(),
		payer: payer || null,
		payerData: tx.payerData || "0x",
		gasLimit: hexQty(tx.gas),
		gasUsed: hexQty(receipt.gasUsed),
		maxFeePerGas: hexQty(tx.maxFeePerGas || tx.gasPrice),
		effectiveGasPrice: hexQty(receipt.effectiveGasPrice || tx.gasPrice),
		value: hexQty(tx.value),
		senderBefore: hexQty(before),
		senderAfter: hexQty(after),
		allowanceBefore: beforeDecoded?.remaining ?? null,
		allowanceAfter: afterDecoded?.remaining ?? null,
		allowanceMarker: afterDecoded?.marker ?? beforeDecoded?.marker ?? null,
		settlement: decodeSettlement(receipt.logs, sender),
		blockNumber: Number(block),
		input: tx.input || "0x"
	};
}
async function readAllowance(sponsor, account) {
	const decoded = decodeAllowance(await allowanceAt(sponsor, account, "latest"));
	return {
		account: account.toLowerCase(),
		remaining: decoded?.remaining ?? null,
		period: decoded?.marker ?? null
	};
}
function bi(value) {
	return BigInt(value);
}
function attribute(report) {
	const gasLimit = bi(report.gasLimit);
	const gasUsed = bi(report.gasUsed);
	const maxFee = bi(report.maxFeePerGas);
	const price = bi(report.effectiveGasPrice);
	const value = bi(report.value);
	const quotedQuota = gasLimit * maxFee;
	const actualFee = gasUsed * price;
	const senderDebit = bi(report.senderBefore) - bi(report.senderAfter) - value;
	const allowanceDebit = report.allowanceBefore !== null && report.allowanceAfter !== null ? bi(report.allowanceBefore) - bi(report.allowanceAfter) : null;
	const sponsored = report.type === "0x53";
	const quotaLocked = allowanceDebit !== null && allowanceDebit === quotedQuota && quotedQuota > 0n;
	const quotaUntouched = allowanceDebit === 0n;
	const senderPaidFee = senderDebit === actualFee && actualFee > 0n;
	const senderUntouched = senderDebit === 0n;
	let feeClass = "incomplete";
	let headline = "Mixed signals. Read the raw numbers before you write this up.";
	let detail = "Sender balance and allowance do not match the two outcomes Pharos reviewers look for.";
	if (!sponsored) {
		feeClass = "not-sponsored";
		headline = "This is not a type 0x53 sponsored transaction.";
		detail = "The sender pays this one the ordinary way. Keel only attributes native Pharos sponsorship.";
	} else if (report.status === 1 && quotaLocked && senderUntouched) {
		feeClass = "sponsor-paid";
		headline = "Sponsor paid. Quota locked the gas limit, not the gas used.";
		detail = "The call succeeded and the sender's PHRS did not move. Allowance fell by gasLimit × maxFeePerGas. Execution burned less than that, but the quota was reserved up front.";
	} else if (report.status === 1 && senderUntouched && allowanceDebit !== null && allowanceDebit > 0n) {
		feeClass = "sponsor-paid";
		headline = "Sponsor paid. The sender's balance held still.";
		detail = "Allowance dropped, but not by exactly gasLimit × maxFeePerGas. Check the price fields before you treat the quota math as settled.";
	} else if (report.status === 0 && quotaLocked) {
		feeClass = "sponsored-revert";
		headline = "The sponsor approved it, then the call reverted. Quota burned anyway.";
		detail = senderUntouched ? "Allowance fell by gasLimit × maxFeePerGas and the sender's balance did not move. An application revert is not a free transaction. Preflight is supposed to stop this before you sign." : "Allowance fell by the gas limit, and the sender's balance also moved. This is not a clean rejection. The quota burn is the allowance drop.";
	} else if (report.status === 0 && quotaUntouched && senderPaidFee) {
		feeClass = "sender-charged-rejection";
		headline = "Rejected. The sender paid, and the quota did not move.";
		detail = "The sponsor refused this transaction, so the allowance is unchanged. It was still included, and the sender was charged gasUsed × price.";
	} else if (report.status === 0 && quotaUntouched) {
		feeClass = "quota-intact-unclear";
		headline = "Quota held. The sender's balance move is not a clean fee.";
		detail = "The sponsor did not take allowance. Compare the sender debit with gas used before calling this a rejection charge.";
	}
	const notes = [];
	if (report.status === 1 && quotedQuota > actualFee) notes.push("Shrink the gas limit before you broadcast. Approved sponsorship debits the limit, then execution uses less.");
	if (allowanceDebit === null) notes.push("This sponsor did not answer allowanceOf. A shared vault balance is not attribution — the brief says so.");
	notes.push("The sponsor proxy's own PHRS balance often stays at zero. The pool sits locked in the registry, so that balance is not proof of who paid.");
	return {
		feeClass,
		headline,
		detail,
		actualFee: actualFee.toString(),
		quotedQuota: quotedQuota.toString(),
		senderDebit: senderDebit.toString(),
		allowanceDebit: allowanceDebit === null ? null : allowanceDebit.toString(),
		notes
	};
}
function decidePreflight(input) {
	const quoted = input.gasLimit * input.maxFeePerGas;
	const reasons = [];
	if (input.callReverted) reasons.push("The call reverts. If a sponsor still approves it, an application revert burns quota and charges the payer. Do not broadcast.");
	if (input.remaining !== null && quoted > input.remaining) reasons.push("gasLimit × maxFeePerGas is larger than the remaining allowance. A rejection that lands on-chain charges the sender, not the pool.");
	if (input.targetAllowed === false) reasons.push("This sponsor does not list that target. The request should be rejected.");
	if (reasons.length > 0) return {
		action: "refuse",
		title: "Do not send.",
		reasons
	};
	if (input.remaining === null) return {
		action: "warn",
		title: "Not safe. This sponsor did not show a per-account quota.",
		reasons: ["allowanceOf did not answer. The sponsor proxy balance and the registry vault are not a quota.", "The call itself does not revert. That only means the contract would run. It does not mean a sponsor will pay."]
	};
	if (input.estimatedGas === null) return {
		action: "warn",
		title: "The quote fits, but gas could not be estimated.",
		reasons: ["The quoted charge is inside the remaining allowance, and the call does not revert.", "Without an estimate, an oversized gas limit still reserves the whole limit. Estimate, then shrink it, before you sign."]
	};
	if (input.gasLimit > input.estimatedGas * 3n) return {
		action: "warn",
		title: "Sendable, but the gas limit is wasting quota.",
		reasons: ["The call looks like it would succeed, and it fits the allowance. Approved sponsorship still debits gasLimit × price, not gas used. Lower the limit before you sign."]
	};
	return {
		action: "send",
		title: "Safe to send as a sponsored transaction.",
		reasons: [
			"The call does not revert.",
			"The quoted charge fits the remaining allowance.",
			"Keep the gas limit close to the estimate. The quota moves by the limit."
		]
	};
}
function proofChecks(report) {
	const verdict = attribute(report);
	const quoted = bi(verdict.quotedQuota);
	const actual = bi(verdict.actualFee);
	const senderDebit = bi(verdict.senderDebit);
	const allowanceDebit = verdict.allowanceDebit === null ? null : bi(verdict.allowanceDebit);
	const checks = [];
	checks.push({
		id: "type",
		label: "Type 0x53",
		pass: report.type === "0x53",
		detail: report.type === "0x53" ? "Native sponsored transaction." : `Type is ${report.type}.`
	});
	const senderClean = senderDebit === 0n || senderDebit === actual;
	checks.push({
		id: "sender",
		label: "Sender balance",
		pass: senderClean,
		detail: senderClean ? senderDebit === 0n ? "Unchanged. The sender did not pay." : "Debited exactly gas used × price." : "The debit is neither zero nor the execution fee. Another transfer in this block may be mixed in."
	});
	if (allowanceDebit === null) checks.push({
		id: "allowance",
		label: "Per-account allowance",
		pass: false,
		detail: "allowanceOf did not answer. The vault balance is not a substitute."
	});
	else {
		const clean = allowanceDebit === 0n || allowanceDebit === quoted;
		checks.push({
			id: "allowance",
			label: "Allowance moved by the quote, or not at all",
			pass: clean,
			detail: clean ? allowanceDebit === 0n ? "Unchanged." : "Debited gas limit × max fee, not gas used." : "The allowance change is not the quoted reservation."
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
			detail: chargeOk && remOk ? "Charged word equals the allowance debit and the quote. Remaining word equals allowance after." : "The log and allowanceOf disagree. Do not file this receipt."
		});
	} else if (report.status === 1 && report.type === "0x53") checks.push({
		id: "log",
		label: "Settlement log on success",
		pass: false,
		detail: "A successful sponsored call left no settlement log."
	});
	else if (report.status === 0 && allowanceDebit === 0n) checks.push({
		id: "log",
		label: "No settlement on rejection",
		pass: true,
		detail: "The sponsor did not write a settlement log, and the allowance did not move."
	});
	const named = verdict.feeClass === "sponsor-paid" || verdict.feeClass === "sender-charged-rejection" || verdict.feeClass === "sponsored-revert";
	checks.push({
		id: "class",
		label: "Outcome matches a fee rule",
		pass: named,
		detail: named ? verdict.headline : "The numbers do not match sponsor-paid, a sender-charged rejection, or a sponsored revert."
	});
	return checks;
}
function runsAreIndependent(reports) {
	const first = reports[0];
	const second = reports[2];
	if (!first || !second) return false;
	if (first.from.toLowerCase() === second.from.toLowerCase()) return false;
	if (first.allowanceAfter === null || second.allowanceBefore === null) return false;
	if (first.allowanceMarker === null || first.allowanceMarker !== second.allowanceMarker) return false;
	return first.allowanceAfter !== second.allowanceBefore;
}
function controlSeparates(slots) {
	if (slots.length < 3) return false;
	const values = slots.map((slot) => slot.remaining === null ? null : BigInt(slot.remaining));
	const control = values[2];
	const spent = values.slice(0, 2);
	if (control === null || spent.some((value) => value === null)) return false;
	return spent.every((value) => control > value);
}
function describeQuotaSplit(input) {
	if (input.sameAccount) return {
		independent: false,
		headline: "That's one account, entered twice.",
		detail: "Account B has to be a different address. The control only counts if B can still send after A's quota is used up."
	};
	if (input.aRemaining === null || input.bRemaining === null) return {
		independent: false,
		headline: "This sponsor does not expose a per-account allowance.",
		detail: "Do not treat the sponsor proxy balance, or the registry vault, as the quota. Who paid still comes from the sender's own balance and the payer field on the receipt."
	};
	if (input.aRemaining !== input.bRemaining) return {
		independent: true,
		headline: "Separate quotas. A charge on one left the other alone.",
		detail: `${input.aRemaining < input.bRemaining ? "A" : "B"} has less remaining. One shared pool would have moved both numbers. B stays usable after A's boundary transactions.`
	};
	return {
		independent: true,
		headline: "Both accounts still show the same remaining.",
		detail: "The slots are still separate. They match because neither has been charged differently yet. After a boundary transaction, only the sender's number should move."
	};
}
async function proveHash(hash) {
	const report = await loadReport(hash);
	const checks = proofChecks(report);
	return {
		ok: checks.every((check) => check.pass),
		report,
		attribution: attribute(report),
		checks
	};
}
async function proveBoundaries() {
	const reports = [];
	for (const hash of BOUNDARY_HASHES) reports.push(await loadReport(hash));
	const slots = await Promise.all([
		readAllowance(SPONSORS.faucet, DEMO_ACCOUNTS.spent),
		readAllowance(SPONSORS.faucet, DEMO_ACCOUNTS.repeat),
		readAllowance(SPONSORS.faucet, DEMO_ACCOUNTS.untouched)
	]);
	const checks = reports.map((report) => ({
		hash: report.hash,
		items: proofChecks(report)
	}));
	const flat = checks.flatMap((row) => row.items);
	const passed = flat.filter((item) => item.pass).length;
	const independent = runsAreIndependent(reports);
	return {
		ok: passed === flat.length && independent,
		passed,
		total: flat.length,
		independent,
		sponsor: SPONSORS.faucet,
		reports,
		slots,
		checks
	};
}
//#endregion
export { proveBoundaries as _, SECOND_SPENDER as a, rpc as b, allowanceAt as c, decidePreflight as d, decodeAllowance as f, proofChecks as g, padAddress as h, SAMPLES as i, attribute as l, loadReport as m, DEMO_ACCOUNTS as n, SELECTORS as o, describeQuotaSplit as p, KNOWN_SENDER as r, SPONSORS as s, ATLANTIC as t, controlSeparates as u, proveHash as v, runsAreIndependent as x, readAllowance as y };
