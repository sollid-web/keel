// The judges' web page: it builds from sdk/ unchanged, and its RPC relay only ever reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import handler, { checkRequest } from "../api/rpc.js";

const root = fileURLToPath(new URL("..", import.meta.url));

test("web build copies the page, sdk/ unchanged, the ethers bundle and the receipts", async () => {
  await promisify(execFile)("node", ["scripts/build-web.mjs"], { cwd: root });
  for (const f of ["index.html", "app.js", "styles.css", "vendor/ethers.min.js", "sdk/index.mjs", "data/atlantic-receipts.json"]) {
    assert.ok(existsSync(`${root}dist/${f}`), f);
  }
  assert.equal(readFileSync(`${root}dist/sdk/preflight.mjs`, "utf8"), readFileSync(`${root}sdk/preflight.mjs`, "utf8"));
  const html = readFileSync(`${root}dist/index.html`, "utf8");
  assert.match(html, /"ethers": "\.\/vendor\/ethers\.min\.js"/);
});

test("RPC relay refuses anything that is not a read", () => {
  assert.equal(checkRequest({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [] }), null);
  assert.match(checkRequest({ jsonrpc: "2.0", id: 1, method: "eth_sendRawTransaction", params: ["0x"] }), /not allowed/);
  assert.match(checkRequest({ method: "eth_sendTransaction" }), /not allowed/);
  assert.match(checkRequest([{ method: "eth_call" }]), /one JSON-RPC request/);
  assert.match(checkRequest({ method: "eth_call", params: "x" }), /array/);
});

test("RPC relay forwards a read to the upstream node", async () => {
  const upstream = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const { id, method } = JSON.parse(body);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ jsonrpc: "2.0", id, result: method === "eth_chainId" ? "0xa8231" : null }));
    });
  });
  await new Promise((r) => upstream.listen(0, "127.0.0.1", r));
  process.env.ATLANTIC_RPC_URL = `http://127.0.0.1:${upstream.address().port}`;
  const { default: fresh } = await import(`../api/rpc.js?u=${Date.now()}`);
  const relay = http.createServer((req, res) => fresh(req, res));
  await new Promise((r) => relay.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${relay.address().port}`;
  const post = (body) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const ok = await (await post({ jsonrpc: "2.0", id: 7, method: "eth_chainId", params: [] })).json();
  assert.equal(BigInt(ok.result), 688689n);
  const refused = await post({ jsonrpc: "2.0", id: 8, method: "eth_sendRawTransaction", params: ["0x00"] });
  assert.equal(refused.status, 400);
  relay.close();
  upstream.close();
  delete process.env.ATLANTIC_RPC_URL;
  assert.equal(typeof handler, "function");
});
