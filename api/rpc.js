// Read-only JSON-RPC relay for the Keel page, used only if the browser cannot reach the Atlantic
// RPC directly. It forwards a short list of read methods and refuses everything else, so it can
// never broadcast a transaction. Set ATLANTIC_RPC_URL in Vercel to use a dedicated endpoint.
const UPSTREAM = process.env.ATLANTIC_RPC_URL || "https://atlantic.dplabs-internal.com";

export const READ_METHODS = new Set([
  "eth_chainId",
  "eth_blockNumber",
  "eth_getBlockByNumber",
  "eth_getBalance",
  "eth_getCode",
  "eth_getTransactionCount",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
  "eth_call",
  "eth_estimateGas",
  "eth_gasPrice",
  "eth_maxPriorityFeePerGas",
  "eth_feeHistory",
  "net_version",
]);

export function checkRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "Send one JSON-RPC request object.";
  if (typeof body.method !== "string" || !READ_METHODS.has(body.method)) return `Method not allowed: ${String(body.method)}. This relay only reads.`;
  if (body.params !== undefined && !Array.isArray(body.params)) return "params must be an array.";
  return null;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Allow", "POST");
    return res.end(JSON.stringify({ error: "POST a JSON-RPC request." }));
  }
  let body = req.body;
  try {
    if (typeof body === "string") body = JSON.parse(body);
    if (body === undefined) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "null");
    }
  } catch {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: "Body is not JSON." }));
  }
  const problem = checkRequest(body);
  if (problem) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ jsonrpc: "2.0", id: body?.id ?? null, error: { code: -32601, message: problem } }));
  }
  try {
    const upstream = await fetch(UPSTREAM, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: body.id ?? 1, method: body.method, params: body.params ?? [] }),
    });
    const text = await upstream.text();
    res.statusCode = upstream.status;
    res.setHeader("Content-Type", "application/json");
    return res.end(text);
  } catch (error) {
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id ?? null, error: { code: -32000, message: `Upstream RPC unreachable: ${error.message}` } }));
  }
}
