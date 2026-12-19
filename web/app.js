// Keel's page. Every live result comes from Keel's own sdk/ (the same code the CLI runs),
// reading Pharos Atlantic from the browser. Nothing here signs or sends a transaction.
import { JsonRpcProvider, Network } from "ethers";
import { CHALLENGE_SPONSOR, REFERENCE_APP, preflight, inspect, pros, gwei } from "./sdk/index.mjs";

const CHAIN_ID = 688689n;
const DEFAULT_RPC = "https://atlantic.dplabs-internal.com";
const RELAY = "/api/rpc";
const EXPLORER = "https://atlantic.pharosscan.xyz";
const ACCOUNTS = {
  A: "0x6bbb0A68a299f7BA0D6E68f46680FDca877C9804",
  B: "0x3A8216111948cbAA4b0a7dec2864754Ae1Cd520c",
  C: "0x0A1E9b2e4667C92ae7650beAED7191EaE70998BC",
};
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const still = () => motionQuery.matches;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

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
const sleep = (ms) => new Promise((r) => setTimeout(r, still() ? 0 : ms));
const num = (n) => Number(n).toLocaleString("en-US");
const errText = (error) => error?.shortMessage ?? error?.message ?? String(error);

/* ---------------------------------------------------------------- RPC */

let connection = null; // { provider, url, label }
let connecting = null;

function userRpc() {
  try { return localStorage.getItem("keel.rpc") || DEFAULT_RPC; } catch { return DEFAULT_RPC; }
}

async function chainIdAt(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { method: "POST", signal: ctrl.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    if (!body.result) throw new Error(body.error?.message ?? "no result");
    return BigInt(body.result);
  } finally {
    clearTimeout(timer);
  }
}

function makeProvider(url) {
  const network = Network.from(CHAIN_ID);
  return new JsonRpcProvider(url, network, { staticNetwork: network, batchMaxCount: 1 });
}

async function connect() {
  if (connection) return connection;
  if (connecting) return connecting;
  connecting = (async () => {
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
    throw new Error(`Couldn't reach Pharos Atlantic (${tried.join("; ")}). Try another RPC under Network setting at the bottom of the page.`);
  })();
  try { return await connecting; } finally { connecting = null; }
}

function resetConnection() {
  if (connection) connection.provider.destroy();
  connection = null;
  preflightCache.clear();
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
    text.textContent = `Atlantic live, block ${num(block)}`;
    badge.title = `Read live from Pharos Atlantic testnet, block ${num(block)}`;
    $("#hero-block").textContent = `Atlantic block ${num(block)}`;
  } catch {
    badge.classList.remove("on");
    badge.classList.add("err");
    text.textContent = "Atlantic unreachable";
  }
}

/* ---------------------------------------------------------------- shared preflight runs */

const RUN = (n) => `0xa444f5e9${BigInt(n).toString(16).padStart(64, "0")}`;
const SCENARIOS = {
  ok: { data: RUN(1), args: "--args 1" },
  revert: { data: RUN(0), args: "--args 0" },
  value: { data: RUN(1), value: 1n, args: "--args 1 --value 1" },
  low: { data: RUN(1), gasLimit: 25_000n, args: "--args 1 --gas-limit 25000" },
  padded: { data: RUN(1), gasLimit: 250_000n, args: "--args 1 --gas-limit 250000" },
};

// The public RPC allows about 500 requests in 5 minutes, so the same check is reused for a minute.
const preflightCache = new Map();
function runCheck(sender, key) {
  const id = `${sender.toLowerCase()}|${key}`;
  const hit = preflightCache.get(id);
  if (hit && Date.now() - hit.at < 60_000) return hit.promise;
  const s = SCENARIOS[key];
  const promise = (async () => {
    const { provider } = await connect();
    return preflight(provider, { sponsor: CHALLENGE_SPONSOR, sender, to: REFERENCE_APP, data: s.data, value: s.value ?? 0n, gasLimit: s.gasLimit });
  })();
  preflightCache.set(id, { at: Date.now(), promise });
  promise.catch(() => preflightCache.delete(id));
  return promise;
}

/* Plain-English reading of a preflight result. */
const SPONSOR_WORDS = {
  Approved: "Yes, approved",
  InsufficientBudget: "No, no budget for this account",
  WrongTarget: "No, wrong contract",
  WrongSelector: "No, function not allowed",
  NonZeroValue: "No, it sends PROS along",
  GasLimitTooHigh: "No, gas above the cap",
  Paused: "No, the sponsor is paused",
};
const LEVEL = { refuse: "stop", warn: "warn", pass: "pass", info: "skip" };
const RANK = { stop: 3, warn: 2, pass: 1, skip: 0 };
const worst = (checks) => checks.map((c) => LEVEL[c.level] ?? "skip").reduce((w, s) => (RANK[s] > RANK[w] ? s : w), "skip");
const byIds = (r, ids) => r.checks.filter((c) => ids.includes(c.id));

function readRows(r) {
  const q = r.quote;
  const rows = {};

  const sponsor = byIds(r, ["SPONSOR_DECISION"]);
  if (sponsor.length) {
    const state = worst(sponsor);
    const name = r.sponsorDecision?.name;
    rows.sponsor = { state, value: state === "pass" ? "Yes, approved" : SPONSOR_WORDS[name] ?? (name ? `No: ${name}` : "No") };
  } else {
    rows.sponsor = { state: "skip", value: "Not asked" };
  }

  const reverts = byIds(r, ["TARGET_REVERTS"]);
  rows.call = reverts.length ? { state: "stop", value: "No, it reverts" } : { state: "pass", value: "Yes, in simulation" };

  const gas = byIds(r, ["GAS_FLOOR", "GAS_PADDING", "GAS_LIMIT", "GAS_CAP", "FEE_TOO_LOW", "FEE_PADDING"]);
  if (gas.length) {
    const state = worst(gas);
    const ids = gas.map((c) => c.id);
    let value = `${num(q.gasLimit)} gas`;
    if (ids.includes("GAS_CAP") && state === "stop") value = "Above the 300,000 cap";
    else if (ids.includes("GAS_FLOOR")) value = `Too low, needs ${q.suggestedGasLimit !== null ? num(q.suggestedGasLimit) : "more"}`;
    else if (ids.includes("GAS_PADDING") && q.suggestedGasLimit) value = `${num(q.gasLimit)}, needs ${num(q.suggestedGasLimit)}`;
    else if (ids.includes("FEE_TOO_LOW")) value = "Fee below the network price";
    rows.gas = { state, value };
  } else {
    rows.gas = { state: "skip", value: reverts.length ? "Not measured, call fails" : "Not measured" };
  }

  const budget = byIds(r, ["BUDGET", "VAULT_PRICE_CAP", "VAULT_EMPTY"]);
  const state = budget.length ? worst(budget) : "skip";
  if (state === "pass" && q.remainingWei !== null) rows.budget = { state, value: `${pros(q.reserveWei).replace(" PROS", "")} of ${pros(q.remainingWei)}` };
  else if (state === "stop") rows.budget = { state, value: q.remainingWei !== null && BigInt(q.remainingWei) === 0n ? "No budget left" : "Not enough" };
  else if (state === "warn") rows.budget = { state, value: "Tight" };
  else rows.budget = { state: "skip", value: "Not checked" };
  return rows;
}

const VERDICT_WORD = { send: "Safe to send", warn: "Works, but wastes budget", refuse: "Stop. Don't send it." };
const KIND = { send: "send", warn: "warn", refuse: "stop" };

function explain(r) {
  const q = r.quote;
  const has = (id, level) => r.checks.some((c) => c.id === id && (!level || c.level === level));
  if (r.verdict === "send") {
    return q.remainingWei !== null
      ? `The sponsor will pay. Approval locks ${pros(q.reserveWei)} of this account's ${pros(q.remainingWei)} budget.`
      : "The sponsor will pay for this exact transaction.";
  }
  if (r.verdict === "warn") {
    if (has("GAS_PADDING") && q.suggestedGasLimit) {
      const ratio = Number((q.gasLimit * 10n) / q.suggestedGasLimit) / 10;
      return `The sponsor would pay, but ${num(q.gasLimit)} gas locks about ${ratio}× the budget the call needs. Keel suggests ${num(q.suggestedGasLimit)}.`;
    }
    return r.checks.find((c) => c.level === "warn")?.message ?? "";
  }
  if (has("TARGET_REVERTS")) return "The sponsor would approve it, then the call fails. The budget it reserved is lost anyway.";
  if (has("SPONSOR_DECISION", "refuse")) return "The sponsor won't pay for this. Sent anyway, it can still land and charge the user.";
  if (has("GAS_FLOOR", "refuse")) return `Too little gas: it runs out and fails. Keel suggests ${q.suggestedGasLimit !== null ? num(q.suggestedGasLimit) : "a higher limit"}.`;
  return r.checks.find((c) => c.level === "refuse")?.message ?? "";
}

/* ---------------------------------------------------------------- hero: the live verdict card */

const HERO = {
  ok: { sender: ACCOUNTS.A, key: "ok", what: "Account A makes the call the sponsor allows." },
  revert: { sender: ACCOUNTS.A, key: "revert", what: "Account A sends a call the app will reject." },
  stranger: { sender: ACCOUNTS.C, key: "ok", what: "Account C, never approved by the sponsor, sends the same call." },
  padded: { sender: ACCOUNTS.A, key: "padded", what: "Account A sends a normal call with a 250,000 gas limit." },
};
let heroToken = 0;
// The card walks through the four cases once on its own, so a judge sees every verdict without a
// click. Any tap stops it; reduced motion and an off-screen card skip it. One pass keeps RPC use low.
const TOUR = ["ok", "revert", "stranger", "padded"];
let touring = !still();
let heroVisible = true;

function setRow(li, state, value) {
  li.dataset.state = state;
  const mk = $(".mk", li);
  mk.textContent = { pass: "✓", warn: "!", stop: "✕", skip: "–" }[state] ?? "";
  $(".rv", li).textContent = value ?? "";
}

async function runHero(name) {
  const token = ++heroToken;
  const pick = HERO[name];
  $$(".seg button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.hero === name)));
  $("#hero-what").textContent = pick.what;
  const rows = $$("#hero-rows li");
  rows.forEach((li) => setRow(li, "pending", ""));
  const box = $("#hero-verdict");
  box.removeAttribute("data-kind");
  box.classList.remove("landed");
  $(".vv-word", box).textContent = "Checking";
  $(".vv-why", box).textContent = "Asking the sponsor and simulating the call on Atlantic.";
  try {
    const r = await runCheck(pick.sender, pick.key);
    if (token !== heroToken) return;
    const read = readRows(r);
    for (const li of rows) {
      const row = read[li.dataset.row];
      setRow(li, row.state, row.value);
      await sleep(150);
      if (token !== heroToken) return;
    }
    box.dataset.kind = KIND[r.verdict];
    $(".vv-word", box).textContent = VERDICT_WORD[r.verdict];
    $(".vv-why", box).textContent = explain(r);
    void box.offsetWidth;
    box.classList.add("landed");
    const next = TOUR[TOUR.indexOf(name) + 1];
    if (touring && next) {
      setTimeout(function step() {
        if (!touring || token !== heroToken) return;
        if (!heroVisible || document.hidden) { setTimeout(step, 1500); return; }
        runHero(next);
      }, 5200);
    }
  } catch (error) {
    if (token !== heroToken) return;
    rows.forEach((li) => setRow(li, "skip", ""));
    $(".vv-word", box).textContent = "Couldn't reach Atlantic";
    $(".vv-why", box).textContent = errText(error);
  }
}

function setupHero() {
  $(".seg").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-hero]");
    if (!b) return;
    touring = false;
    runHero(b.dataset.hero);
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => { heroVisible = entries[0].isIntersecting; }, { threshold: 0.4 }).observe($("#hero-card"));
  }
  runHero("ok");
}

/* ---------------------------------------------------------------- tabs */

const seen = new Set();
function selectTab(name, focus = false) {
  for (const tab of $$('.tabs [role="tab"]')) {
    const on = tab.dataset.tab === name;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute("aria-controls"));
    panel.hidden = !on;
    if (on) {
      panel.classList.remove("entering");
      void panel.offsetWidth;
      panel.classList.add("entering");
      if (focus) tab.focus();
    }
  }
  if (!seen.has(name) && trySeen) {
    seen.add(name);
    if (name === "after" && $("#wp-hash").value.trim()) runWhoPaid();
    if (name === "before") runPreflight();
  }
}

function setupTabs(listSel, attr, onSelect) {
  const tabs = $$(`${listSel} [role="tab"]`);
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => onSelect(tab.dataset[attr]));
    tab.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const next = tabs[(i + d + tabs.length) % tabs.length];
      onSelect(next.dataset[attr], true);
    });
  });
}

let trySeen = false;
function setupTry() {
  setupTabs(".tabs", "tab", selectTab);
  $$("[data-tab-link]").forEach((a) => a.addEventListener("click", () => selectTab(a.dataset.tabLink)));
  const target = $("#try");
  if (!("IntersectionObserver" in window)) { trySeen = true; return; }
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    trySeen = true;
    const current = $('.tabs [aria-selected="true"]').dataset.tab;
    selectTab(current);
  }, { threshold: 0.25 });
  io.observe(target);
}

/* ---------------------------------------------------------------- result building blocks */

function progress(out, steps) {
  out.replaceChildren();
  const list = el("ul", { class: "run-steps" }, steps.map((s) => el("li", { "data-state": "skip" }, el("span", { class: "mk", "aria-hidden": "true" }), s)));
  out.append(list);
  const items = [...list.children];
  let i = 0;
  let stopped = false;
  const mark = (item, state, cls) => { item.dataset.state = state; item.className = cls; $(".mk", item).textContent = state === "pass" ? "✓" : ""; };
  mark(items[0], "pending", "active");
  (async () => {
    while (!stopped && i < items.length - 1) {
      await sleep(480);
      if (stopped) break;
      mark(items[i], "pass", "done");
      i += 1;
      mark(items[i], "pending", "active");
    }
  })();
  return async () => {
    stopped = true;
    items.forEach((item) => mark(item, "pass", "done"));
    await sleep(200);
  };
}

function errorBox(out, title, message) {
  out.replaceChildren(el("div", { class: "err-box result", role: "alert" }, el("b", {}, title), el("p", {}, message)));
}

function verdictBlock(kind, title, subtitle) {
  const icon = { send: "✓", warn: "!", refuse: "✕", neutral: "·" }[kind];
  return el("div", { class: `verdict ${kind}` }, el("span", { class: "vi", "aria-hidden": "true" }, icon), el("div", {}, el("h3", {}, title), subtitle ? el("p", {}, subtitle) : null));
}

const MARK = { refuse: "✕", warn: "!", pass: "✓", info: "i" };
function checksList(checks) {
  return el("ul", { class: "checks" }, checks.map((c) =>
    el("li", { class: `lv-${c.level}` },
      el("span", { class: "ck", "aria-hidden": "true" }, MARK[c.level] ?? "·"),
      el("div", {}, c.message, c.fix && c.level !== "pass" ? el("span", { class: "fix" }, `Fix: ${c.fix}`) : null, el("span", { class: "cid" }, c.id)))));
}

function bar(pct, tone) {
  const b = el("div", { class: `bar${tone ? ` ${tone}` : ""}`, role: "presentation" }, el("i", { style: `--w:${Math.min(100, Math.max(pct, pct > 0 ? 1.2 : 0))}%` }));
  requestAnimationFrame(() => requestAnimationFrame(() => b.classList.add("on")));
  return b;
}

/* ---------------------------------------------------------------- before you sign */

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
    $$("#pf-accounts button").forEach((x) => x.classList.toggle("active", x === b));
    updateCli();
  });
  const radios = $$("#pf-scenarios button");
  const choose = (b, focus) => {
    scenario = b.dataset.s;
    radios.forEach((x) => { x.setAttribute("aria-checked", String(x === b)); x.tabIndex = x === b ? 0 : -1; });
    if (focus) b.focus();
    updateCli();
  };
  radios.forEach((b, i) => {
    b.tabIndex = b.getAttribute("aria-checked") === "true" ? 0 : -1;
    b.addEventListener("click", () => choose(b));
    b.addEventListener("keydown", (e) => {
      const d = ["ArrowDown", "ArrowRight"].includes(e.key) ? 1 : ["ArrowUp", "ArrowLeft"].includes(e.key) ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      choose(radios[(i + d + radios.length) % radios.length], true);
    });
  });
  sender.addEventListener("input", () => {
    $$("#pf-accounts button").forEach((x) => x.classList.toggle("active", x.dataset.addr.toLowerCase() === sender.value.trim().toLowerCase()));
    updateCli();
  });
  $("#pf-run").addEventListener("click", () => runPreflight(true));
  sender.addEventListener("keydown", (e) => { if (e.key === "Enter") runPreflight(true); });
  $("#pf-accounts button").click();
}

// On a phone the result sits under the form, so a tap scrolls it into view.
function bringIntoView(out) {
  if (window.matchMedia("(max-width: 900px)").matches) out.scrollIntoView({ behavior: still() ? "auto" : "smooth", block: "start" });
}

async function runPreflight(userAction = false) {
  const out = $("#pf-out");
  const btn = $("#pf-run");
  const sender = $("#pf-sender").value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(sender)) {
    errorBox(out, "That isn't an address.", "Paste 0x followed by 40 hex characters, or pick account A, B or C.");
    return;
  }
  btn.disabled = true;
  if (userAction === true) bringIntoView(out);
  const done = progress(out, [
    "Connecting to Pharos Atlantic",
    "Checking the sponsor and the app are real",
    "Running the call in simulation",
    "Measuring the gas a sponsored transaction needs",
    "Asking the sponsor if it will pay",
    "Comparing the cost with the budget left",
  ]);
  try {
    const r = await runCheck(sender, scenario);
    await done();
    renderPreflight(out, r);
  } catch (error) {
    await done();
    errorBox(out, "Keel couldn't finish this check.", errText(error));
  } finally {
    btn.disabled = false;
  }
}

function renderPreflight(out, r) {
  const q = r.quote;
  const node = el("div", { class: "result" });
  node.append(verdictBlock(r.verdict, VERDICT_WORD[r.verdict], explain(r)));
  node.append(checksList(r.checks));

  const figures = el("div", { class: "figures" },
    el("div", { class: "fig" }, el("span", {}, "Gas limit"), el("b", {}, num(q.gasLimit)), el("small", {}, q.suggestedGasLimit !== null ? `Keel suggests ${num(q.suggestedGasLimit)}` : "No suggestion: the call fails")),
    el("div", { class: "fig" }, el("span", {}, "Max fee"), el("b", {}, gwei(q.maxFeePerGas)), el("small", {}, q.sponsoredEstimate ? `Network estimate ${num(q.sponsoredEstimate)} gas` : "From the network's fee data")),
  );
  if (q.remainingWei !== null && q.remainingWei !== undefined) {
    const remaining = BigInt(q.remainingWei);
    const pct = remaining > 0n ? Number((q.reserveWei * 10000n) / remaining) / 100 : 100;
    const over = q.reserveWei > remaining;
    figures.append(el("div", { class: "fig wide" },
      el("span", {}, "Approval would lock, out of this account's budget"),
      el("b", {}, `${pros(q.reserveWei)} of ${pros(remaining)}`),
      bar(pct, over ? "hot" : "")));
  }
  node.append(figures);
  out.replaceChildren(node);
}

/* ---------------------------------------------------------------- after it lands */

let receipts = [];
const PLAIN_LABEL = {
  "B control": "B's normal call",
  "C names A in payerData": "C tries to use A's budget",
  "A attaches value": "A sends PROS along",
  "A run(0)": "A's call that fails",
};
const plain = (r) => PLAIN_LABEL[r.label] ?? r.label;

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
  for (const r of receipts) chips.append(el("button", { type: "button", "data-hash": r.hash }, plain(r)));
  chips.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-hash]");
    if (!b) return;
    $("#wp-hash").value = b.dataset.hash;
    chips.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
    sync();
    runWhoPaid(true);
  });
  const input = $("#wp-hash");
  const btn = $("#wp-run");
  const sync = () => { btn.disabled = input.value.trim() === ""; };
  input.addEventListener("input", () => { chips.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x.dataset.hash === input.value.trim())); sync(); });
  btn.addEventListener("click", () => runWhoPaid(true));
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && input.value.trim()) runWhoPaid(true); });
  const first = chips.querySelector("button");
  if (first) { input.value = first.dataset.hash; first.classList.add("active"); }
  sync();
}

const CLASS_COPY = {
  "sponsor-paid": { kind: "send", title: "Paid from the sponsor's budget", who: "sponsor" },
  "sponsored-revert": { kind: "warn", title: "Sponsor budget spent on a call that failed", who: "burn" },
  "sender-charged-rejection": { kind: "refuse", title: "The user was charged", who: "sender" },
  "not-sponsored": { kind: "neutral", title: "Not a sponsored transaction", who: null },
  unclear: { kind: "neutral", title: "The numbers fit no fee rule", who: null },
};

async function runWhoPaid(userAction = false) {
  const out = $("#wp-out");
  const btn = $("#wp-run");
  const hash = $("#wp-hash").value.trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
    errorBox(out, "That isn't a transaction hash.", "Paste 0x followed by 64 hex characters, or pick an example.");
    return;
  }
  btn.disabled = true;
  if (userAction === true) bringIntoView(out);
  const done = progress(out, [
    "Reading the transaction and its receipt",
    "Reading the user's balance before and after",
    "Reading the sponsor's budget for this account, before and after",
    "Matching the numbers to Pharos fee rules",
  ]);
  try {
    const { provider } = await connect();
    const { receipt, attribution } = await inspect(provider, hash, { sponsor: CHALLENGE_SPONSOR });
    await done();
    renderWhoPaid(out, hash, receipt, attribution);
  } catch (error) {
    await done();
    errorBox(out, "Keel couldn't read that transaction.", errText(error));
  } finally {
    btn.disabled = $("#wp-hash").value.trim() === "";
  }
}

function renderWhoPaid(out, hash, r, a) {
  const copy = CLASS_COPY[a.feeClass] ?? CLASS_COPY.unclear;
  const node = el("div", { class: "result" });
  node.append(verdictBlock(copy.kind, copy.title, a.headline));

  const budget = a.budgetDebitWei === null ? null : BigInt(a.budgetDebitWei);
  const user = BigInt(a.senderDebitWei ?? 0n);
  const top = [budget ?? 0n, user].reduce((m, x) => (x > m ? x : m), 1n);
  const pct = (x) => Number((x * 10000n) / top) / 100;
  node.append(el("div", { class: "trace" },
    el("div", { class: `trace-row${copy.who === "burn" ? " burn" : ""}` },
      el("span", {}, "Sponsor's budget"),
      bar(budget === null ? 0 : pct(budget), copy.who === "burn" ? "burn" : ""),
      el("b", {}, budget === null ? "n/a" : pros(budget))),
    el("div", { class: `trace-row${copy.who === "sender" ? " hot" : ""}` },
      el("span", {}, "User's balance"),
      bar(pct(user), copy.who === "sender" ? "hot" : ""),
      el("b", {}, pros(user)))));

  for (const n of a.notes) node.append(el("p", { class: "note-line" }, n));

  node.append(el("div", { class: "figures" },
    el("div", { class: "fig" }, el("span", {}, "Most it could lock"), el("b", {}, pros(a.quotedWei)), el("small", {}, `${num(r.gasLimit)} gas × ${gwei(r.maxFeePerGas)}`)),
    el("div", { class: "fig" }, el("span", {}, "Charged by the network"), el("b", {}, pros(a.actualFeeWei)), el("small", {}, `${num(r.gasUsed)} gas × ${gwei(r.effectiveGasPrice)}`)),
  ));
  const checks = a.checks.map((c) => ({ id: c.id, level: c.pass ? "pass" : "refuse", message: c.label }));
  node.append(checksList(checks));
  node.append(el("div", { class: "tags" }, el("span", { class: "tag" }, a.feeClass), el("span", { class: "tag" }, `type ${r.type}`), el("span", { class: "tag" }, `status ${r.status}`), el("span", { class: "tag" }, `from ${short(r.from)}`)));
  node.append(el("a", { class: "ext", href: `${EXPLORER}/tx/${hash}`, target: "_blank", rel: "noopener" }, `Open ${short(hash)} on PharosScan`));
  out.replaceChildren(node);
}

/* ---------------------------------------------------------------- evidence */

function setupProof() {
  const list = $("#proof-list");
  for (const r of receipts) {
    list.append(el("li", { "data-hash": r.hash, "data-state": "skip" },
      el("span", { class: "mk", "aria-hidden": "true" }),
      el("div", { class: "pl-label" }, el("b", {}, plain(r)), el("a", { href: `${EXPLORER}/tx/${r.hash}`, target: "_blank", rel: "noopener" }, `${short(r.hash)}, block ${num(r.blockNumber)}`)),
      el("span", { class: "pl-class" }, r.expect),
      el("span", { class: "pl-live" }, "Recorded")));
  }
  $("#proof-run").addEventListener("click", runProof);
}

async function runProof() {
  const btn = $("#proof-run");
  const summary = $("#proof-summary");
  btn.disabled = true;
  summary.classList.remove("ok");
  const rows = $$("#proof-list li");
  rows.forEach((row) => { row.className = ""; row.dataset.state = "skip"; $(".mk", row).textContent = ""; $(".pl-live", row).textContent = "Waiting"; });
  let passed = 0;
  try {
    const { provider } = await connect();
    for (const [i, row] of rows.entries()) {
      const expected = receipts[i];
      row.dataset.state = "pending";
      $(".pl-live", row).textContent = "Reading Atlantic";
      try {
        const { attribution } = await inspect(provider, expected.hash, { sponsor: CHALLENGE_SPONSOR });
        const ok = attribution.ok && attribution.feeClass === expected.expect;
        row.dataset.state = ok ? "pass" : "stop";
        row.classList.add(ok ? "pass" : "fail");
        $(".mk", row).textContent = ok ? "✓" : "✕";
        $(".pl-live", row).textContent = ok ? `Matches live, ${attribution.checks.length} checks pass` : `Live reads ${attribution.feeClass}`;
        if (ok) passed += 1;
      } catch (error) {
        row.dataset.state = "stop";
        row.classList.add("fail");
        $(".mk", row).textContent = "!";
        $(".pl-live", row).textContent = errText(error);
      }
      await sleep(120);
    }
    summary.textContent = passed === rows.length ? `All ${passed} match, read live from Atlantic` : `${passed} of ${rows.length} match`;
    summary.classList.toggle("ok", passed === rows.length);
  } catch (error) {
    summary.textContent = error.message;
  } finally {
    btn.disabled = false;
  }
}

/* ---------------------------------------------------------------- code tabs, copy, network setting, meters */

function setupCode() {
  const show = (name, focus) => {
    for (const tab of $$('.code-tabs [role="tab"]')) {
      const on = tab.dataset.code === name;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !on;
      if (on && focus) tab.focus();
    }
  };
  setupTabs(".code-tabs", "code", show);
  const copy = $("#code-copy");
  copy.addEventListener("click", async () => {
    const visible = $$(".code-card pre").find((p) => !p.hidden);
    try { await navigator.clipboard.writeText(visible.textContent); copy.textContent = "Copied"; } catch { copy.textContent = "Select and copy"; }
    setTimeout(() => (copy.textContent = "Copy"), 1600);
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
    status.textContent = "Checking";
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
  setTimeout(show, 3000);
}

function setupMeters() {
  const targets = $$("[data-bars]");
  if (!("IntersectionObserver" in window) || still()) { targets.forEach((t) => t.classList.add("in-view")); return; }
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("in-view");
      io.unobserve(entry.target);
    }
  }, { threshold: 0.3 });
  targets.forEach((t) => io.observe(t));
}

/* ---------------------------------------------------------------- start */

async function main() {
  setupMeters();
  setupCode();
  setupRpcSetting();
  setupPreflight();
  setupHero();
  await loadReceipts();
  setupWhoPaid();
  setupProof();
  setupTry();
  await refreshBlock();
  setInterval(() => { if (!document.hidden) refreshBlock(); }, 20_000);
}

main();
