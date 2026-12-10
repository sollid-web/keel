import { n as TSS_SERVER_FUNCTION, t as createServerFn } from "./ssr.mjs";
import { _ as proveBoundaries, b as rpc, c as allowanceAt, d as decidePreflight, f as decodeAllowance, h as padAddress, m as loadReport, o as SELECTORS, y as readAllowance } from "./prove-DUETdR0W.mjs";
import { i as string, r as object } from "../_libs/zod.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/inspect-DvONPlTY.js
var createServerRpc = (serverFnMeta, splitImportFn) => {
	const url = "/_serverFn/" + serverFnMeta.id;
	return Object.assign(splitImportFn, {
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
var inspectTx_createServerFn_handler = createServerRpc({
	id: "f588d92a417b9b5b9bccadc82f1cd44c054855ce8eee964ea690783dd0b359b6",
	name: "inspectTx",
	filename: "src/lib/pharos/inspect.ts"
}, (opts) => inspectTx.__executeServer(opts));
var inspectTx = createServerFn({ method: "POST" }).validator((input) => hashInput.parse(input)).handler(inspectTx_createServerFn_handler, async ({ data }) => loadReport(data.hash));
var preflightTx_createServerFn_handler = createServerRpc({
	id: "bafd775a7cc95df9f1829f0e5cdc485d9082c3f6edfddc0e813e05969db53a60",
	name: "preflightTx",
	filename: "src/lib/pharos/inspect.ts"
}, (opts) => preflightTx.__executeServer(opts));
var preflightTx = createServerFn({ method: "POST" }).validator((input) => preflightInput.parse(input)).handler(preflightTx_createServerFn_handler, async ({ data }) => {
	const gasLimit = BigInt(data.gasLimit);
	const maxFeePerGas = BigInt(data.maxFeeGwei) * 1000000000n;
	const call = {
		from: data.from,
		to: data.to,
		data: data.data,
		gas: `0x${gasLimit.toString(16)}`
	};
	let callReverted = false;
	let revertMessage = null;
	try {
		await rpc("eth_call", [call, "latest"]);
	} catch (error) {
		callReverted = true;
		revertMessage = error instanceof Error ? error.message : "The call reverted.";
	}
	let estimatedGas = null;
	if (!callReverted) try {
		const estimate = await rpc("eth_estimateGas", [call]);
		estimatedGas = BigInt(estimate);
	} catch {
		estimatedGas = null;
	}
	const allowanceRaw = await allowanceAt(data.sponsor, data.from, "latest");
	const decoded = decodeAllowance(allowanceRaw);
	const remaining = decoded ? BigInt(decoded.remaining) : null;
	let targetAllowed = null;
	try {
		const listed = await rpc("eth_call", [{
			to: data.sponsor,
			data: `${SELECTORS.sponsoredTarget}${padAddress(data.to)}`
		}, "latest"]);
		if (listed && listed !== "0x" && listed.length >= 66) targetAllowed = `0x${listed.slice(-40)}`.toLowerCase() === data.to.toLowerCase();
	} catch {
		targetAllowed = null;
	}
	const decision = decidePreflight({
		callReverted,
		remaining,
		gasLimit,
		maxFeePerGas,
		estimatedGas,
		targetAllowed
	});
	const buffered = estimatedGas === null ? null : estimatedGas * 6n / 5n;
	const recommended = buffered !== null && gasLimit > buffered && buffered > 0n ? buffered : null;
	const wasted = estimatedGas !== null && gasLimit > estimatedGas ? (gasLimit - estimatedGas) * maxFeePerGas : 0n;
	return {
		...decision,
		callReverted,
		revertMessage,
		remaining: remaining === null ? null : remaining.toString(),
		quotedQuota: (gasLimit * maxFeePerGas).toString(),
		estimatedGas: estimatedGas === null ? null : estimatedGas.toString(),
		recommendedGas: recommended === null ? null : recommended.toString(),
		wastedQuota: wasted.toString(),
		targetAllowed
	};
});
var quotaInput = object({
	sponsor: address,
	accountA: address,
	accountB: address
});
var readQuotas_createServerFn_handler = createServerRpc({
	id: "baf10f717602ad83e7862bad3844e9a1623d13e40efbec40540307f7d8821447",
	name: "readQuotas",
	filename: "src/lib/pharos/inspect.ts"
}, (opts) => readQuotas.__executeServer(opts));
var readQuotas = createServerFn({ method: "POST" }).validator((input) => quotaInput.parse(input)).handler(readQuotas_createServerFn_handler, async ({ data }) => {
	const [a, b] = await Promise.all([readAllowance(data.sponsor, data.accountA), readAllowance(data.sponsor, data.accountB)]);
	return {
		sponsor: data.sponsor.toLowerCase(),
		a,
		b
	};
});
var verifyPack_createServerFn_handler = createServerRpc({
	id: "8ad95f6b9e9eaccf4df75e8ec22b36e7c68d722eacd1292809c1da92931e72db",
	name: "verifyPack",
	filename: "src/lib/pharos/inspect.ts"
}, (opts) => verifyPack.__executeServer(opts));
var verifyPack = createServerFn({ method: "POST" }).validator((input) => object({}).parse(input ?? {})).handler(verifyPack_createServerFn_handler, async () => {
	const proved = await proveBoundaries();
	return {
		reports: proved.reports,
		slots: proved.slots
	};
});
//#endregion
export { inspectTx_createServerFn_handler, preflightTx_createServerFn_handler, readQuotas_createServerFn_handler, verifyPack_createServerFn_handler };
