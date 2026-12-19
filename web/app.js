// Keel's page. Every live result comes from Keel's own sdk/ (the same code the CLI runs),
// reading Pharos Atlantic from the browser. Nothing here signs or sends a transaction.
import { JsonRpcProvider, Network } from "ethers";
import { CHALLENGE_SPONSOR, REFERENCE_APP, preflight, inspect, pros, gwei } from "./sdk/index.mjs";

const CHAIN_ID = 688689n;
const DEFAULT_RPC = "https://atlantic.dplabs-internal.com";
const RELAY = "/api/rpc";
const EXPLORER = "https://atlantic.pharosscan.xyz";
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (sel, root = document) => root.querySelector(sel);

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "style") node.setAttribute("style", v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}
const short = (h) => (h ? `${h.slice(0, 6)}…${h.slice(-4)}` : "");
const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));

/* ---------------------------------------------------------------- RPC */

let connection = null; // { provider, url, label }

function userRpc() {
  try { return localStorage.getItem("keel.rpc") || DEFAULT_RPC; } catch { return DEFAULT_RPC; }
}

async function chainIdAt(url) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  if (!body.result) throw new Error(body.error?.message ?? "no result");
  return BigInt(body.result);
}

function makeProvider(url) {
  const network = Network.from(CHAIN_ID);
  return new JsonRpcProvider(url, network, { staticNetwork: network, batchMaxCount: 1 });
}

async function connect() {
  if (connection) return connection;
  const direct = userRpc();
  const relay = new URL(RELAY, location.href).href;
  const tried = [];
  for (const [url, label] of [[direct, "direct"], [relay, "relay"]]) {
    try {
      const id = await chainIdAt(url);
      if (id !== CHAIN_ID) { tried.push(`${label}: chain ${id}, not 688689`); continue; }
      connection = { provider: makeProvider(url), url, label };
      return connection;
    } catch (error) {
      tried.push(`${label}: ${error.message}`);
    }
  }
  throw new Error(`Couldn't reach Pharos Atlantic (${tried.join("; ")}). Try another RPC in the footer.`);
}

function resetConnection() {
  if (connection) connection.provider.destroy();
  connection = null;
}

/* ---------------------------------------------------------------- live badge */

async function refreshBlock() {
  const badge = $("#live-badge");
  const text = $("#live-text");
  try {
    const { provider } = await connect();
    const block = await provider.getBlockNumber();
    badge.classList.add("on");
    badge.classList.remove("err");
    text.textContent = `Atlantic · block ${block.toLocaleString("en-US")}`;
  } catch {
    badge.classList.remove("on");
    badge.classList.add("err");
    text.textContent = "Atlantic unreachable";
  }
}

/* ---------------------------------------------------------------- reveal + counters */

function setupReveal() {
  const targets = document.querySelectorAll(".reveal, [data-bars], [data-flow], #pipeline, #stats");
  if (!("IntersectionObserver" in window) || reduceMotion) {
    targets.forEach((t) => t.classList.add("in-view"));
    document.querySelectorAll("[data-count]").forEach((n) => (n.textContent = `${n.dataset.count}${n.dataset.suffix ?? ""}`));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("in-view");
      entry.target.querySelectorAll?.("[data-bars], [data-flow]").forEach((n) => n.classList.add("in-view"));
      if (entry.target.id === "stats") countUp();
      io.unobserve(entry.target);
    }
  }, { threshold: 0.18 });
  targets.forEach((t) => io.observe(t));
}

function countUp() {
  document.querySelectorAll("[data-count]").forEach((node) => {
    const target = Number(node.dataset.count);
    const decimals = (node.dataset.count.split(".")[1] ?? "").length;
    const suffix = node.dataset.suffix ?? "";
    const start = performance.now();
    const dur = 1400;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      node.textContent = `${(target * eased).toFixed(decimals)}${suffix}`;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/* ---------------------------------------------------------------- hero terminal */

const SCRIPTS = [
  [
    ["cmd", 'keel preflight --sender 0x6bbb…9804 --fn "run(uint256)" --args 0'],
    ["bad", "✗ Do not send."],
    ["", ""],
    ["bad", "  ✗ The call reverts (ZeroInput()). If the sponsor approves it,"],
    ["bad", "    the reserved budget is burned anyway: a sponsored revert."],
    ["dim", "      fix: Fix the call before you sign. A revert is not a free transaction."],
    ["warn", "  ✓ Sponsor says Approved, and willPay returns true as the signer."],
    ["dim", "    The sponsor would pay for it. Keel is the one that says no."],
  ],
  [
    ["cmd", 'keel preflight --sender 0x6bbb…9804 --fn "run(uint256)" --args 1'],
    ["ok", "✓ Safe to send as a sponsored transaction."],
    ["", ""],
    ["ok", "  ✓ Sponsor says Approved, and willPay returns true as the signer."],
    ["ok", "  ✓ Gas limit 53477 covers the sponsored estimate (44564)."],
    ["dim", "  gas limit  53477  (Keel suggests 53477)"],
  ],
  [
    ["cmd", "keel inspect 0x81b1f096…db03"],
    ["ok", "✓ 0x81b1f09637389e99…db03"],
    ["warn", "  The sponsor approved it, then the call reverted. The reservation was burned anyway."],
    ["dim", "  class      sponsored-revert (paid by sponsor)"],
    ["dim", "  quoted     0.0015 PROS  (gasLimit 150000 × 10 gwei)"],
    ["dim", "  charged    0.000034233 PROS"],
    ["warn", "  · Budget locked 43.8× what the network charged."],
  ],
];

async function runTerminal() {
  const term = $("#term");
  if (!term) return;
  const write = (cls, text) => {
    const span = el("span", { class: cls ? `t-${cls}` : null }, text);
    term.append(span);
    return span;
  };
  if (reduceMotion) {
    for (const [cls, text] of SCRIPTS[1]) { write(cls === "cmd" ? "cmd" : cls, cls === "cmd" ? `$ ${text}` : text); term.append("\n"); }
    return;
  }
  for (let round = 0; ; round = (round + 1) % SCRIPTS.length) {
    term.textContent = "";
    for (const [cls, text] of SCRIPTS[round]) {
      if (cls === "cmd") {
        write("p", "$ ");
        const span = write("cmd", "");
        const caret = el("span", { class: "caret" });
        term.append(caret);
        for (const ch of text) { span.textContent += ch; await sleep(22 + Math.random() * 30); }
        caret.remove();
        term.append("\n");
        await sleep(420);
      } else {
        write(cls, text);
        term.append("\n");
        await sleep(110);
      }
    }
    term.append(el("span", { class: "caret" }));
    await sleep(3600);
  }
}

/* ---------------------------------------------------------------- shared result UI */

const MARK = { refuse: "✗", warn: "!", pass: "✓", info: "·" };

function progress(out, steps) {
  out.replaceChildren();
  const list = el("ul", { class: "run-steps" }, steps.map((s) => el("li", {}, el("span", { class: "spin" }), s)));
  out.append(list);
  const items = [...list.children];
  let i = 0;
  items[0]?.classList.add("active");
  let stopped = false;
  (async () => {
    while (!stopped && i < items.length - 1) {
      await sleep(520);
      if (stopped) break;
      items[i].classList.replace("active", "done");
      i += 1;
      items[i].classList.add("active");
    }
  })();
  return async () => {
    stopped = true;
    for (const item of items) { item.classList.remove("active"); item.classList.add("done"); }
    await sleep(260);
  };
}

function errorBox(out, title, message) {
  out.replaceChildren(el("div", { class: "err-box result" }, el("b", {}, title), message));
}

function verdictBlock(kind, title, subtitle) {
  const icon = { send: "✓", warn: "!", refuse: "✗", neutral: "·" }[kind];
  return el("div", { class: `verdict ${kind}` }, el("span", { class: "vi" }, icon), el("div", {}, el("h3", {}, title), subtitle ? el("p", {}, subtitle) : null));
}

function checksList(checks) {
  return el("ul", { class: "checks" }, checks.map((c, i) =>
    el("li", { class: `lv-${c.level}`, style: `animation-delay:${reduceMotion ? 0 : i * 90}ms` },
      el("span", { class: "mk" }, MARK[c.level] ?? "·"),
      el("div", {}, el("span", { class: "id" }, c.id), c.message, c.fix && c.level !== "pass" ? el("span", { class: "fix" }, `Fix: ${c.fix}`) : null))));
}

/* ---------------------------------------------------------------- preflight tool */

const RUN = (n) => `0xa444f5e9${BigInt(n).toString(16).padStart(64, "0")}`;
const SCENARIOS = {
  ok: { data: RUN(1), args: "--args 1" },
  revert: { data: RUN(0), args: "--args 0" },
  value: { data: RUN(1), value: 1n, args: "--args 1 --value 1" },
  low: { data: RUN(1), gasLimit: 25_000n, args: "--args 1 --gas-limit 25000" },
  padded: { data: RUN(1), gasLimit: 250_000n, args: "--args 1 --gas-limit 250000" },
};
let scenario = "ok";

function updateCli() {
  const sender = $("#pf-sender").value.trim();
  $("#pf-cli").textContent = `keel preflight --sender ${sender ? short(sender) : "0x…"} --fn "run(uint256)" ${SCENARIOS[scenario].args}`;
}

function setupPreflight() {
  const sender = $("#pf-sender");
  $("#pf-accounts").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-addr]");
    if (!b) return;
    sender.value = b.dataset.addr;
    document.querySelectorAll("#pf-accounts button").forEach((x) => x.classList.toggle("active", x === b));
    updateCli();
  });
  $("#pf-scenarios").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-s]");
    if (!b) return;
    scenario = b.dataset.s;
    document.querySelectorAll("#pf-scenarios button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    updateCli();
  });
  sender.addEventListener("input", () => {
    document.querySelectorAll("#pf-accounts button").forEach((x) => x.classList.remove("active"));
    updateCli();
  });
  $("#pf-run").addEventListener("click", runPreflight);
  sender.addEventListener("keydown", (e) => { if (e.key === "Enter") runPreflight(); });
  // Start with Account A selected so one press shows a live result.
  $("#pf-accounts button").click();
}

async function runPreflight() {
  const out = $("#pf-out");
  const btn = $("#pf-run");
  const sender = $("#pf-sender").value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(sender)) {
    errorBox(out, "That isn't an address.", "Paste a 0x address with 40 hex characters, or pick Account A, B or C.");
    return;
  }
  const s = SCENARIOS[scenario];
  btn.disabled = true;
  const done = progress(out, [
    "Connecting to Pharos Atlantic",
    "Checking chain, sponsor and target code",
    "Simulating run() as the sender",
    "Asking the node for the sponsored gas estimate",
    "Asking ChallengeSponsor: checkPayment, willPay as signer",
    "Checking budget, price cap and pool",
  ]);
  try {
    const { provider } = await connect();
    const r = await preflight(provider, { sponsor: CHALLENGE_SPONSOR, sender, to: REFERENCE_APP, data: s.data, value: s.value ?? 0n, gasLimit: s.gasLimit });
    await done();
    renderPreflight(out, r);
  } catch (error) {
    await done();
    errorBox(out, "Keel couldn't finish this check.", error?.shortMessage ?? error?.message ?? String(error));
  } finally {
    btn.disabled = false;
  }
}

function renderPreflight(out, r) {
  const q = r.quote;
  const kind = r.verdict;
  const sub = r.sponsorDecision ? `Sponsor's own answer: ${r.sponsorDecision.name}` : r.willPay === true ? "willPay returned true as the signer" : "The sponsor did not approve";
  const node = el("div", { class: "result" });
  node.append(verdictBlock(kind, r.title, sub));
  node.append(checksList(r.checks));

  const quote = el("div", { class: "quote" },
    el("div", { class: "q" }, el("span", {}, "Gas limit"), el("b", {}, q.gasLimit.toLocaleString("en-US")), el("small", {}, q.suggestedGasLimit !== null ? `Keel suggests ${q.suggestedGasLimit.toLocaleString("en-US")}` : "no suggestion: the call reverts")),
    el("div", { class: "q" }, el("span", {}, "Max fee"), el("b", {}, gwei(q.maxFeePerGas)), el("small", {}, q.sponsoredEstimate ? `sponsored estimate ${q.sponsoredEstimate.toLocaleString("en-US")} gas` : "")),
  );
  if (q.remainingWei !== null && q.remainingWei !== undefined) {
    const remaining = BigInt(q.remainingWei);
    const pct = remaining > 0n ? Number((q.reserveWei * 10000n) / remaining) / 100 : 100;
    const over = q.reserveWei > remaining;
    const fill = el("i", { class: `fill ${over ? "fill-red" : "fill-teal"}`, style: `--w:${Math.min(100, Math.max(pct, 0.8))}%` });
    quote.append(el("div", { class: "q meter" },
      el("span", {}, "Approval would reserve, out of this account's budget"),
      el("b", {}, `${pros(q.reserveWei)} of ${pros(remaining)}`),
      el("div", { class: "bar" }, fill)));
    requestAnimationFrame(() => requestAnimationFrame(() => fill.parentElement.parentElement.classList.add("in-view")));
  }
  node.append(quote);
  out.replaceChildren(node);
}

/* ---------------------------------------------------------------- who paid tool */

let receipts = [];

async function loadReceipts() {
  try {
    const res = await fetch("data/atlantic-receipts.json");
    receipts = (await res.json()).receipts;
  } catch {
    receipts = [];
  }
}

function setupWhoPaid() {
  const chips = $("#wp-samples");
  for (const r of receipts) {
    const b = el("button", { type: "button", "data-hash": r.hash }, r.label);
    chips.append(b);
  }
  chips.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-hash]");
    if (!b) return;
    $("#wp-hash").value = b.dataset.hash;
    chips.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
    runWhoPaid();
  });
  const input = $("#wp-hash");
  const btn = $("#wp-run");
  const sync = () => { btn.disabled = input.value.trim() === ""; };
  input.addEventListener("input", () => { chips.querySelectorAll("button").forEach((x) => x.classList.remove("active")); sync(); });
  btn.addEventListener("click", runWhoPaid);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && input.value.trim()) runWhoPaid(); });
  // Start on B's control receipt so the first press, or the first look, shows a real answer.
  const first = chips.querySelector("button");
  if (first) { input.value = first.dataset.hash; first.classList.add("active"); }
  sync();
}

const CLASS_COPY = {
  "sponsor-paid": { kind: "send", title: "The sponsor paid", who: "sponsor" },
  "sponsored-revert": { kind: "warn", title: "The sponsor paid for a call that failed", who: "burn" },
  "sender-charged-rejection": { kind: "refuse", title: "The sender paid", who: "sender" },
  "not-sponsored": { kind: "neutral", title: "Not a sponsored transaction", who: null },
  unclear: { kind: "neutral", title: "The numbers fit no fee rule", who: null },
};

async function runWhoPaid() {
  const out = $("#wp-out");
  const btn = $("#wp-run");
  const hash = $("#wp-hash").value.trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
    errorBox(out, "That isn't a transaction hash.", "Paste 0x followed by 64 hex characters, or pick a recorded receipt.");
    return;
  }
  btn.disabled = true;
  const done = progress(out, [
    "Reading the transaction and receipt",
    "Reading the sender's balance before and after",
    "Reading the sponsor's per-account budget before and after",
    "Decoding QuotaReserved and matching the fee rules",
  ]);
  try {
    const { provider } = await connect();
    const { receipt, attribution } = await inspect(provider, hash, { sponsor: CHALLENGE_SPONSOR });
    await done();
    renderWhoPaid(out, hash, receipt, attribution);
  } catch (error) {
    await done();
    errorBox(out, "Keel couldn't read that transaction.", error?.shortMessage ?? error?.message ?? String(error));
  } finally {
    btn.disabled = $("#wp-hash").value.trim() === "";
  }
}

function renderWhoPaid(out, hash, r, a) {
  const copy = CLASS_COPY[a.feeClass] ?? CLASS_COPY.unclear;
  const node = el("div", { class: "result" });
  node.append(verdictBlock(copy.kind, copy.title, a.headline));

  const senderNode = el("div", { class: `pnode${copy.who === "sender" ? " paid sender" : ""}` },
    el("b", {}, "Sender"), el("small", {}, short(r.from)), el("small", {}, "paid"), el("small", { class: "amt" }, pros(a.senderDebitWei)));
  const sponsorNode = el("div", { class: `pnode${copy.who === "sponsor" ? " paid sponsor" : copy.who === "burn" ? " paid burn" : ""}` },
    el("b", {}, "Sponsor budget"), el("small", {}, r.payer ? short(r.payer) : "no payer"), el("small", {}, "budget moved"), el("small", { class: "amt" }, a.budgetDebitWei === null ? "n/a" : pros(a.budgetDebitWei)));
  const link = el("div", { class: `plink ${copy.who === "sender" ? "to-right" : "to-left"}` }, copy.who ? el("i") : null);
  node.append(el("div", { class: "payflow" }, sponsorNode, link, senderNode));

  for (const n of a.notes) node.append(el("p", { class: "note-line" }, n));

  node.append(el("div", { class: "quote" },
    el("div", { class: "q" }, el("span", {}, "Quoted (gasLimit × maxFee)"), el("b", {}, pros(a.quotedWei)), el("small", {}, `${r.gasLimit.toLocaleString("en-US")} × ${gwei(r.maxFeePerGas)}`)),
    el("div", { class: "q" }, el("span", {}, "Charged (gasUsed × price)"), el("b", {}, pros(a.actualFeeWei)), el("small", {}, `${r.gasUsed.toLocaleString("en-US")} × ${gwei(r.effectiveGasPrice)}`)),
  ));
  const checks = a.checks.map((c) => ({ id: c.id, level: c.pass ? "pass" : "refuse", message: c.label }));
  node.append(el("div", { style: "margin-top:16px" }, el("span", { class: "class-tag" }, a.feeClass), el("span", { class: "class-tag" }, `type ${r.type}`), el("span", { class: "class-tag" }, `status ${r.status}`)));
  node.append(el("div", { style: "margin-top:12px" }, checksList(checks)));
  node.append(el("a", { class: "ext", href: `${EXPLORER}/tx/${hash}`, target: "_blank", rel: "noopener" }, `Open ${short(hash)} on the explorer ↗`));
  out.replaceChildren(node);
}

/* ---------------------------------------------------------------- proof */

function setupProof() {
  const list = $("#proof-list");
  for (const r of receipts) {
    list.append(el("li", { "data-hash": r.hash },
      el("span", { class: "st" }, ""),
      el("div", { class: "pl-label" }, el("b", {}, r.label), el("a", { href: `${EXPLORER}/tx/${r.hash}`, target: "_blank", rel: "noopener" }, `${short(r.hash)} · block ${Number(r.blockNumber).toLocaleString("en-US")} ↗`)),
      el("span", { class: "pl-class" }, r.expect),
      el("span", { class: "pl-live" }, "recorded")));
  }
  $("#proof-run").addEventListener("click", runProof);
}

async function runProof() {
  const btn = $("#proof-run");
  const summary = $("#proof-summary");
  btn.disabled = true;
  const rows = [...document.querySelectorAll("#proof-list li")];
  rows.forEach((row) => { row.className = ""; row.querySelector(".st").textContent = ""; row.querySelector(".pl-live").textContent = "waiting"; });
  let passed = 0;
  try {
    const { provider } = await connect();
    for (const [i, row] of rows.entries()) {
      const expected = receipts[i];
      row.classList.add("checking");
      row.querySelector(".pl-live").textContent = "reading Atlantic…";
      try {
        const { attribution } = await inspect(provider, expected.hash, { sponsor: CHALLENGE_SPONSOR });
        const ok = attribution.ok && attribution.feeClass === expected.expect;
        row.classList.remove("checking");
        row.classList.add(ok ? "pass" : "fail");
        row.querySelector(".st").textContent = ok ? "✓" : "✗";
        row.querySelector(".pl-live").textContent = ok ? `live: ${attribution.feeClass}, ${attribution.checks.length} checks pass` : `live: ${attribution.feeClass}`;
        if (ok) passed += 1;
      } catch (error) {
        row.classList.remove("checking");
        row.classList.add("fail");
        row.querySelector(".st").textContent = "!";
        row.querySelector(".pl-live").textContent = error?.shortMessage ?? error?.message ?? "error";
      }
      await sleep(150);
    }
    summary.textContent = passed === rows.length ? `PASS · ${passed}/${rows.length} re-read live from Atlantic` : `${passed}/${rows.length} matched`;
  } catch (error) {
    summary.textContent = error.message;
  } finally {
    btn.disabled = false;
  }
}

/* ---------------------------------------------------------------- copy + rpc setting */

function setupCopy() {
  document.querySelectorAll("[data-copy]").forEach((b) => {
    b.addEventListener("click", async () => {
      const text = document.getElementById(b.dataset.copy).textContent;
      try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = "Select and copy"; }
      setTimeout(() => (b.textContent = "Copy"), 1600);
    });
  });
}

function setupRpcSetting() {
  const input = $("#rpc-url");
  const status = $("#rpc-status");
  input.value = userRpc();
  const show = () => { status.textContent = connection ? `Connected ${connection.label === "relay" ? "through this site's read-only relay" : "directly"} to ${connection.url}` : ""; };
  $("#rpc-save").addEventListener("click", async () => {
    try { localStorage.setItem("keel.rpc", input.value.trim() || DEFAULT_RPC); } catch { /* private mode */ }
    resetConnection();
    status.textContent = "Checking…";
    await refreshBlock();
    show();
  });
  $("#rpc-reset").addEventListener("click", async () => {
    try { localStorage.removeItem("keel.rpc"); } catch { /* private mode */ }
    input.value = DEFAULT_RPC;
    resetConnection();
    await refreshBlock();
    show();
  });
  setTimeout(show, 2500);
}

/* ---------------------------------------------------------------- run a tool once when it is first seen */

function autoRunWhenSeen(selector, run) {
  const target = $(selector);
  if (!target || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    run();
  }, { threshold: 0.35 });
  io.observe(target);
}

/* ---------------------------------------------------------------- start */

async function main() {
  setupReveal();
  runTerminal();
  setupCopy();
  setupRpcSetting();
  setupPreflight();
  await loadReceipts();
  setupWhoPaid();
  setupProof();
  autoRunWhenSeen("#check", runPreflight);
  autoRunWhenSeen("#who", () => { if ($("#wp-hash").value.trim()) runWhoPaid(); });
  await refreshBlock();
  setInterval(() => { if (!document.hidden) refreshBlock(); }, 20_000);
}

main();
