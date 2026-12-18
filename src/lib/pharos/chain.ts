import { ATLANTIC, FAUCET_SETTLEMENT_TOPIC, QUOTA_RESERVED_TOPIC, SELECTORS, SPONSORS } from "./constants.ts";
import type { QuotaSlot, Report, Settlement } from "./types";

type RpcTx = {
  from?: string;
  to?: string;
  gas?: string;
  input?: string;
  value?: string;
  type?: string;
  payer?: string;
  payerData?: string;
  maxFeePerGas?: string;
  gasPrice?: string;
  blockNumber?: string;
};

type RpcLog = {
  topics?: string[];
  data?: string;
};

type RpcReceipt = {
  status?: string;
  gasUsed?: string;
  effectiveGasPrice?: string;
  from?: string;
  to?: string;
  payer?: string;
  type?: string;
  blockNumber?: string;
  logs?: RpcLog[];
};

export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const response = await fetch(ATLANTIC.rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    throw new Error(`Atlantic RPC returned ${response.status}.`);
  }
  const body = (await response.json()) as { result?: T; error?: { message?: string } };
  if (body.error) {
    throw new Error(body.error.message || "Atlantic RPC rejected the request.");
  }
  return body.result as T;
}

function hexQty(hex: string | undefined, fallback = "0"): string {
  if (!hex || hex === "0x") return fallback;
  return BigInt(hex).toString();
}

export function padAddress(addr: string): string {
  return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

export function decodeAllowance(data: string | null): { remaining: string; marker: string } | null {
  if (!data || data === "0x" || data.length < 130) return null;
  const remaining = BigInt(`0x${data.slice(2, 66)}`).toString();
  const marker = BigInt(`0x${data.slice(66, 130)}`).toString();
  return { remaining, marker };
}

export async function allowanceAt(sponsor: string, account: string, block: string): Promise<string | null> {
  try {
    const data = await rpc<string>("eth_call", [
      { to: sponsor, data: `${SELECTORS.allowanceOf}${padAddress(account)}` },
      block,
    ]);
    return data;
  } catch {
    return null;
  }
}

export async function readBudget(
  sponsor: string,
  account: string,
  block: string,
): Promise<{ remaining: string; marker: string | null } | null> {
  if (sponsor.toLowerCase() === SPONSORS.challenge) {
    try {
      const data = await rpc<string>("eth_call", [
        { to: sponsor, data: `${SELECTORS.remainingBudget}${padAddress(account)}` },
        block,
      ]);
      if (!data || data === "0x" || data.length < 66) return null;
      return { remaining: BigInt(data).toString(), marker: null };
    } catch {
      return null;
    }
  }
  return decodeAllowance(await allowanceAt(sponsor, account, block));
}

function decodeSettlement(logs: RpcLog[] | undefined, sender: string): Settlement | null {
  if (!logs) return null;
  for (const log of logs) {
    const topics = log.topics ?? [];
    const data = log.data ?? "0x";
    if (topics[0] === QUOTA_RESERVED_TOPIC && topics.length >= 3 && data.length >= 130) {
      const user = `0x${topics[1].slice(26)}`.toLowerCase();
      if (user !== sender) continue;
      return {
        user,
        period: BigInt(topics[2]).toString(),
        charged: BigInt(`0x${data.slice(2, 66)}`).toString(),
        remaining: BigInt(`0x${data.slice(66, 130)}`).toString(),
      };
    }
    if (topics[0] !== FAUCET_SETTLEMENT_TOPIC || topics.length < 3 || data.length < 194) continue;
    const user = `0x${topics[1].slice(26)}`.toLowerCase();
    if (user !== sender) continue;
    return {
      user,
      period: BigInt(topics[2]).toString(),
      charged: BigInt(`0x${data.slice(66, 130)}`).toString(),
      remaining: BigInt(`0x${data.slice(130, 194)}`).toString(),
    };
  }
  return null;
}

export async function loadReport(hash: string): Promise<Report> {
  const tx = await rpc<RpcTx | null>("eth_getTransactionByHash", [hash]);
  if (!tx || !tx.blockNumber) {
    throw new Error("No mined transaction with that hash on Atlantic.");
  }
  const receipt = await rpc<RpcReceipt | null>("eth_getTransactionReceipt", [hash]);
  if (!receipt) {
    throw new Error("Atlantic has the transaction but not the receipt yet.");
  }
  const block = BigInt(tx.blockNumber);
  const previous = `0x${(block - 1n).toString(16)}`;
  const sender = (tx.from || receipt.from || "").toLowerCase();
  const payer = (tx.payer || receipt.payer || "").toLowerCase();
  const [before, after, budgetBefore, budgetAfter] = await Promise.all([
    rpc<string>("eth_getBalance", [sender, previous]),
    rpc<string>("eth_getBalance", [sender, tx.blockNumber]),
    payer ? readBudget(payer, sender, previous) : Promise.resolve(null),
    payer ? readBudget(payer, sender, tx.blockNumber) : Promise.resolve(null),
  ]);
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
    allowanceBefore: budgetBefore?.remaining ?? null,
    allowanceAfter: budgetAfter?.remaining ?? null,
    allowanceMarker: budgetAfter?.marker ?? budgetBefore?.marker ?? null,
    settlement: decodeSettlement(receipt.logs, sender),
    blockNumber: Number(block),
    input: tx.input || "0x",
  };
}

export async function readAllowance(sponsor: string, account: string): Promise<QuotaSlot> {
  const decoded = await readBudget(sponsor, account, "latest");
  return {
    account: account.toLowerCase(),
    remaining: decoded?.remaining ?? null,
    period: decoded?.marker ?? null,
  };
}
