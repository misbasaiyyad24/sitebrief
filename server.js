require("dotenv").config();
const express = require("express");
const cheerio = require("cheerio");
const dns = require("dns").promises;
const net = require("net");
const crypto = require("crypto");

const app = express();
app.set("trust proxy", 1); // needed on Render so req.ip is the real visitor
app.use(express.json({ limit: "20kb" }));

/* ------------------------------------------------------------------ */
/*  FRONT END (HTML + CSS + JS) – all inside this one file             */
/*  (String.raw keeps backslashes intact in the browser code)          */
/* ------------------------------------------------------------------ */
const PAGE = String.raw`<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>SiteBrief – AI Website Analyzer</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;600;700&display=swap" rel="stylesheet" />
<script>
  try {
    var t = localStorage.getItem("sb-theme");
    if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
  } catch (e) {}
</script>
<style>
:root {
  --bg: linear-gradient(135deg, #0f0c29, #302b63, #24243e);
  --text: #ffffff;
  --muted: #d0d0e8;
  --faint: #a9a9c8;
  --card: rgba(255, 255, 255, 0.08);
  --card-strong: rgba(255, 255, 255, 0.14);
  --border: rgba(255, 255, 255, 0.2);
  --shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
  --blob-opacity: 0.5;
  --body-text: #ececff;
  --good: #4ade80;
  --warn: #fbbf24;
  --bad: #ff6b6b;
}
:root[data-theme="light"] {
  --bg: linear-gradient(135deg, #f5f3ff, #e6e9ff, #fde9f5);
  --text: #1d1b3a;
  --muted: #55527a;
  --faint: #7a77a0;
  --card: rgba(255, 255, 255, 0.7);
  --card-strong: rgba(255, 255, 255, 0.95);
  --border: rgba(80, 70, 160, 0.2);
  --shadow: 0 10px 40px rgba(80, 70, 160, 0.15);
  --blob-opacity: 0.35;
  --body-text: #2b2950;
  --good: #16a34a;
  --warn: #d97706;
  --bad: #dc2626;
}

* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  font-family: "Poppins", sans-serif;
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow-x: hidden;
  position: relative;
  transition: background 0.4s, color 0.4s;
}

.blob { position: fixed; border-radius: 50%; filter: blur(90px); opacity: var(--blob-opacity); z-index: 0; animation: float 10s ease-in-out infinite; pointer-events: none; }
.blob1 { width: 350px; height: 350px; background: #ff6ec4; top: -80px; left: -80px; }
.blob2 { width: 400px; height: 400px; background: #7873f5; bottom: -100px; right: -100px; animation-delay: 3s; }
.blob3 { width: 250px; height: 250px; background: #4ade80; top: 50%; left: 60%; opacity: 0.25; animation-delay: 6s; }
@keyframes float { 0%, 100% { transform: translateY(0) scale(1); } 50% { transform: translateY(30px) scale(1.08); } }

.theme-toggle {
  position: fixed; top: 18px; right: 18px; z-index: 5;
  width: 46px; height: 46px; border-radius: 50%;
  border: 1px solid var(--border); background: var(--card-strong);
  backdrop-filter: blur(10px); font-size: 1.2rem; cursor: pointer;
  box-shadow: var(--shadow); transition: transform 0.2s;
}
.theme-toggle:hover { transform: rotate(20deg) scale(1.08); }

.container { position: relative; z-index: 1; width: 92%; max-width: 820px; text-align: center; padding: 56px 0 30px; }

.badge { display: inline-block; padding: 6px 16px; font-size: 0.8rem; border-radius: 50px; background: var(--card); border: 1px solid var(--border); backdrop-filter: blur(10px); margin-bottom: 18px; }
h1 { font-size: clamp(2.6rem, 8vw, 4.2rem); font-weight: 700; letter-spacing: -1px; }
h1 span { background: linear-gradient(90deg, #ff6ec4, #7873f5); -webkit-background-clip: text; background-clip: text; color: transparent; }
.subtitle { margin: 12px 0 26px; font-weight: 300; color: var(--muted); font-size: 1.02rem; }

/* toolbar: tabs + language */
.toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
.tabs { display: inline-flex; background: var(--card); border: 1px solid var(--border); border-radius: 40px; padding: 4px; backdrop-filter: blur(10px); }
.tab { border: none; background: transparent; color: var(--text); font-family: inherit; font-size: 0.9rem; padding: 9px 22px; border-radius: 30px; cursor: pointer; transition: background 0.2s; }
.tab.active { background: linear-gradient(90deg, #ff6ec4, #7873f5); color: #fff; }

select {
  background: var(--card-strong); color: var(--text);
  border: 1px solid var(--border); border-radius: 30px;
  padding: 8px 14px; font-family: inherit; font-size: 0.85rem; cursor: pointer; outline: none;
}
option { background: #24243e; color: #fff; }
:root[data-theme="light"] option { background: #fff; color: #1d1b3a; }

.search-box { display: flex; background: var(--card); border: 1px solid var(--border); backdrop-filter: blur(14px); border-radius: 60px; padding: 7px; box-shadow: var(--shadow); transition: box-shadow 0.3s; }
.search-box:focus-within { box-shadow: 0 0 0 3px rgba(120, 115, 245, 0.5), var(--shadow); }
.search-box input { flex: 1; min-width: 0; background: transparent; border: none; outline: none; color: var(--text); font-size: 1rem; font-family: inherit; padding: 0 22px; }
.search-box input::placeholder { color: var(--faint); }
.search-box button, .btn-main {
  border: none; cursor: pointer; padding: 14px 30px; border-radius: 50px;
  font-weight: 600; font-size: 0.95rem; font-family: inherit; color: #fff;
  background: linear-gradient(90deg, #ff6ec4, #7873f5); transition: transform 0.2s, opacity 0.2s;
}
.search-box button:hover, .btn-main:hover { transform: scale(1.05); }
.search-box button:disabled, .btn-main:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

.options { margin-top: 16px; display: flex; justify-content: center; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.85rem; color: var(--muted); }
.pill { border: 1px solid var(--border); background: var(--card); color: var(--text); padding: 7px 16px; border-radius: 30px; cursor: pointer; font-family: inherit; font-size: 0.85rem; transition: transform 0.2s; }
.pill:hover { transform: translateY(-1px); }
.pill.active { background: linear-gradient(90deg, #ff6ec4, #7873f5); border-color: transparent; color: #fff; }

.loader { margin-top: 36px; }
.spinner { width: 44px; height: 44px; margin: 0 auto 12px; border: 4px solid var(--border); border-top-color: #ff6ec4; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.panel { margin-top: 22px; text-align: left; padding: 24px 28px; background: var(--card); border: 1px solid var(--border); backdrop-filter: blur(14px); border-radius: 22px; box-shadow: var(--shadow); animation: fadeUp 0.5s ease; }
.panel h2 { font-size: 1.15rem; margin-bottom: 4px; }
.panel h3 { font-size: 1rem; margin-bottom: 12px; }
.source { font-size: 0.8rem; color: var(--faint); margin-bottom: 12px; word-break: break-all; }
.text { line-height: 1.8; color: var(--body-text); font-weight: 300; white-space: pre-wrap; }

.actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 18px; }
.mini-btn { background: var(--card-strong); color: var(--text); border: 1px solid var(--border); padding: 8px 18px; border-radius: 20px; cursor: pointer; font-family: inherit; font-size: 0.85rem; transition: opacity 0.2s; }
.mini-btn:hover { opacity: 0.75; }

.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
.tile { background: var(--card-strong); border: 1px solid var(--border); border-radius: 14px; padding: 12px 14px; }
.tile .label { font-size: 0.72rem; color: var(--faint); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px; }
.tile .value { font-size: 0.92rem; line-height: 1.5; color: var(--body-text); }

.score-row { margin-bottom: 14px; }
.score-top { display: flex; justify-content: space-between; font-size: 0.9rem; margin-bottom: 6px; }
.bar { height: 9px; border-radius: 9px; background: var(--border); overflow: hidden; }
.bar > i { display: block; height: 100%; border-radius: 9px; background: linear-gradient(90deg, #ff6ec4, #7873f5); transition: width 0.8s ease; }
.reason { font-size: 0.8rem; color: var(--faint); margin-top: 5px; }

.signal { font-size: 0.9rem; margin: 6px 0; color: var(--body-text); }
.signal.ok::before { content: "✅ "; }
.signal.no::before { content: "⚠️ "; }
.signal.flag::before { content: "🚩 "; }
.note { font-size: 0.75rem; color: var(--faint); margin-top: 10px; }

.chips { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.chat-log { max-height: 340px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px; }
.bubble { padding: 10px 14px; border-radius: 16px; max-width: 88%; line-height: 1.6; font-size: 0.9rem; white-space: pre-wrap; }
.bubble.user { align-self: flex-end; background: linear-gradient(90deg, #ff6ec4, #7873f5); color: #fff; }
.bubble.bot { align-self: flex-start; background: var(--card-strong); border: 1px solid var(--border); color: var(--body-text); }
.chat-form { padding: 5px; }
.chat-form button { padding: 10px 22px; }

.compare-form { display: flex; flex-direction: column; gap: 10px; align-items: stretch; }
.compare-form input { background: var(--card); border: 1px solid var(--border); border-radius: 40px; color: var(--text); font-family: inherit; font-size: 1rem; padding: 14px 22px; outline: none; }
.compare-form input::placeholder { color: var(--faint); }
.compare-form input:focus { box-shadow: 0 0 0 3px rgba(120, 115, 245, 0.5); }
.vs { font-weight: 700; color: var(--faint); font-size: 0.85rem; }
.two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.diff { margin-bottom: 14px; }
.diff .aspect { font-weight: 600; font-size: 0.9rem; margin-bottom: 6px; }
.verdict { margin-top: 16px; padding: 14px 16px; border-radius: 14px; background: var(--card-strong); border: 1px solid var(--border); }

.error { margin-top: 26px; padding: 14px 20px; background: rgba(255, 80, 80, 0.15); border: 1px solid rgba(255, 80, 80, 0.4); border-radius: 14px; color: var(--bad); }

.history { margin-top: 40px; text-align: left; }
.history-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.history-head h3 { font-size: 1.05rem; }
.link-btn { background: none; border: none; color: var(--faint); cursor: pointer; font-family: inherit; font-size: 0.8rem; text-decoration: underline; }
.link-btn:hover { color: var(--text); }
.history-item { display: flex; align-items: center; gap: 12px; padding: 12px 16px; margin-bottom: 10px; background: var(--card); border: 1px solid var(--border); border-radius: 16px; cursor: pointer; transition: transform 0.2s, background 0.2s; }
.history-item:hover { transform: translateX(4px); background: var(--card-strong); }
.history-item .info { flex: 1; min-width: 0; }
.history-item .host { font-weight: 600; font-size: 0.95rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.history-item .meta { font-size: 0.75rem; color: var(--faint); }
.history-item .del { background: none; border: none; color: var(--faint); font-size: 1.1rem; cursor: pointer; padding: 4px 8px; }
.history-item .del:hover { color: var(--bad); }
.history-empty { color: var(--faint); font-size: 0.85rem; text-align: center; padding: 10px; }

.toast { position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 10; background: var(--card-strong); border: 1px solid var(--border); backdrop-filter: blur(12px); padding: 10px 20px; border-radius: 30px; font-size: 0.85rem; box-shadow: var(--shadow); }

.hidden { display: none !important; }
@keyframes fadeUp { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }

footer { position: relative; z-index: 1; padding: 20px; font-size: 0.8rem; color: var(--faint); }

@media (max-width: 560px) {
  .search-box { flex-direction: column; border-radius: 24px; gap: 8px; }
  .search-box input { padding: 14px 16px; }
  .two-col { grid-template-columns: 1fr; }
  .toolbar { justify-content: center; }
}
</style>
</head>
<body>
  <div class="blob blob1"></div>
  <div class="blob blob2"></div>
  <div class="blob blob3"></div>

  <button id="themeBtn" class="theme-toggle" title="Switch theme" aria-label="Switch theme">🌙</button>

  <main class="container">
    <span class="badge">✨ AI Powered</span>
    <h1>Site<span>Brief</span></h1>
    <p class="subtitle">Summarize, score, chat with, and compare any website.</p>

    <div class="toolbar">
      <div class="tabs">
        <button class="tab active" data-view="summarize" type="button">🔎 Summarize</button>
        <button class="tab" data-view="compare" type="button">⚖️ Compare</button>
      </div>
      <label>🌐
        <select id="langSel">
          <option value="English" data-code="en-US">English</option>
          <option value="Hindi" data-code="hi-IN">हिन्दी (Hindi)</option>
          <option value="Marathi" data-code="mr-IN">मराठी (Marathi)</option>
          <option value="Bengali" data-code="bn-IN">বাংলা (Bengali)</option>
          <option value="Tamil" data-code="ta-IN">தமிழ் (Tamil)</option>
          <option value="Spanish" data-code="es-ES">Español</option>
          <option value="French" data-code="fr-FR">Français</option>
          <option value="German" data-code="de-DE">Deutsch</option>
          <option value="Arabic" data-code="ar-SA">العربية</option>
        </select>
      </label>
    </div>

    <!-- ============ SUMMARIZE ============ -->
    <section id="viewSummarize">
      <form id="searchForm" class="search-box">
        <input type="text" id="urlInput" placeholder="https://example.com" required autocomplete="off" />
        <button type="submit" id="submitBtn">Analyze</button>
      </form>

      <div class="options" id="lengthPicker">
        <span>Length:</span>
        <button type="button" class="pill" data-len="short">Short</button>
        <button type="button" class="pill active" data-len="medium">Medium (5–6 lines)</button>
        <button type="button" class="pill" data-len="detailed">Detailed</button>
        <label>🎭
          <select id="toneSel">
            <option value="standard">Standard</option>
            <option value="kid">Like I'm 10</option>
            <option value="investor">For an investor</option>
            <option value="proscons">Pros &amp; cons</option>
          </select>
        </label>
      </div>

      <div id="loader" class="loader hidden"><div class="spinner"></div><p>Reading and analyzing the website...</p></div>
      <p id="error" class="error hidden"></p>

      <div id="resultWrap" class="hidden">
        <section class="panel">
          <h2>📌 Conclusion</h2>
          <p id="sourceText" class="source"></p>
          <p id="summaryText" class="text"></p>
          <div class="actions">
            <button id="copyBtn" class="mini-btn" type="button">📋 Copy</button>
            <button id="listenBtn" class="mini-btn" type="button">🔊 Listen</button>
            <button id="cardBtn" class="mini-btn" type="button">🖼️ Download card</button>
          </div>
        </section>

        <section class="panel">
          <h3>🧾 Key facts</h3>
          <div id="factsGrid" class="facts"></div>
        </section>

        <section class="panel">
          <h3>📊 Scorecard</h3>
          <div id="scoreBox"></div>
        </section>

        <section class="panel">
          <h3>🛡️ Trust check</h3>
          <div id="trustBox"></div>
          <p class="note">Automatic hints based on the page text. Not a guarantee that a site is safe or unsafe.</p>
        </section>

        <section class="panel" id="chatPanel">
          <h3>💬 Ask about this website</h3>
          <div class="chips" id="chips"></div>
          <div class="chat-log" id="chatLog"></div>
          <form id="chatForm" class="search-box chat-form">
            <input type="text" id="chatInput" placeholder="Ask anything about this page..." autocomplete="off" maxlength="500" />
            <button type="submit" id="chatBtn">Send</button>
          </form>
        </section>
      </div>

      <section class="history">
        <div class="history-head">
          <h3>🕘 History</h3>
          <button id="clearHistory" class="link-btn" type="button">Clear all</button>
        </div>
        <div id="historyList"></div>
      </section>
    </section>

    <!-- ============ COMPARE ============ -->
    <section id="viewCompare" class="hidden">
      <form id="compareForm" class="compare-form">
        <input type="text" id="urlA" placeholder="First website (e.g. https://site-one.com)" required autocomplete="off" />
        <span class="vs">VS</span>
        <input type="text" id="urlB" placeholder="Second website (e.g. https://site-two.com)" required autocomplete="off" />
        <button type="submit" id="compareBtn" class="btn-main">Compare</button>
      </form>
      <div id="cLoader" class="loader hidden"><div class="spinner"></div><p>Reading both websites...</p></div>
      <p id="cError" class="error hidden"></p>
      <section id="cResult" class="panel hidden"></section>
    </section>
  </main>

  <footer>Made with ❤️ using HTML, CSS &amp; JavaScript</footer>
  <div id="toast" class="toast hidden"></div>

<script>
var MAX_HISTORY = 10;
var $ = function (id) { return document.getElementById(id); };

function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
function store(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function normalizeUrl(u) {
  u = u.trim();
  return u.toLowerCase().indexOf("http") !== 0 ? "https://" + u : u;
}
function hostOf(url) {
  try { return new URL(url).hostname.replace("www.", ""); } catch (e) { return url; }
}
var toastTimer = null;
function toast(msg) {
  var t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.add("hidden"); }, 2600);
}
async function postJSON(path, body) {
  var res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  var data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

/* ---------- Theme ---------- */
var themeBtn = $("themeBtn");
function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  themeBtn.textContent = theme === "dark" ? "🌙" : "☀️";
  store("sb-theme", theme);
}
setTheme(document.documentElement.getAttribute("data-theme") || "dark");
themeBtn.addEventListener("click", function () {
  setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
});

/* ---------- Tabs ---------- */
var tabs = document.querySelectorAll(".tab");
var views = { summarize: $("viewSummarize"), compare: $("viewCompare") };
tabs.forEach(function (t) {
  t.addEventListener("click", function () {
    var name = t.getAttribute("data-view");
    tabs.forEach(function (x) { x.classList.toggle("active", x === t); });
    Object.keys(views).forEach(function (k) { views[k].classList.toggle("hidden", k !== name); });
  });
});

/* ---------- Options (length, language, tone) ---------- */
var langSel = $("langSel");
var toneSel = $("toneSel");
var pills = document.querySelectorAll("#lengthPicker .pill");
var selectedLength = "medium";

var savedLen = read("sb-length");
if (savedLen === "short" || savedLen === "medium" || savedLen === "detailed") selectedLength = savedLen;
function paintPills() {
  pills.forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-len") === selectedLength); });
}
paintPills();
pills.forEach(function (p) {
  p.addEventListener("click", function () {
    selectedLength = p.getAttribute("data-len");
    store("sb-length", selectedLength);
    paintPills();
  });
});

var savedLang = read("sb-lang");
if (savedLang) langSel.value = savedLang;
if (!langSel.value) langSel.value = "English";
langSel.addEventListener("change", function () { store("sb-lang", langSel.value); });

var savedTone = read("sb-tone");
if (savedTone) toneSel.value = savedTone;
if (!toneSel.value) toneSel.value = "standard";
toneSel.addEventListener("change", function () { store("sb-tone", toneSel.value); });

function langCode(name) {
  var opts = langSel.options;
  for (var i = 0; i < opts.length; i++) {
    if (opts[i].value === name) return opts[i].getAttribute("data-code");
  }
  return "en-US";
}

/* ---------- Rendering an analysis ---------- */
var currentUrl = "";
var currentData = null;
var chatHistory = [];
var speaking = false;

function renderFacts(facts) {
  var grid = $("factsGrid");
  grid.textContent = "";
  facts = facts || {};
  var offerings = Array.isArray(facts.offerings) ? facts.offerings.join(", ") : facts.offerings;
  var rows = [
    ["🏷️ Type", facts.type],
    ["👥 Audience", facts.audience],
    ["🛍️ Offerings", offerings],
    ["💰 Pricing", facts.pricing],
    ["📞 Contact", facts.contact]
  ];
  rows.forEach(function (r) {
    var tile = el("div", "tile");
    tile.appendChild(el("div", "label", r[0]));
    tile.appendChild(el("div", "value", r[1] ? String(r[1]) : "—"));
    grid.appendChild(tile);
  });
}

function renderScores(scores) {
  var box = $("scoreBox");
  box.textContent = "";
  scores = scores || {};
  [["clarity", "Clarity"], ["trust", "Trust"], ["usefulness", "Usefulness"]].forEach(function (k) {
    var item = scores[k[0]] || {};
    var n = Math.max(0, Math.min(10, Number(item.score) || 0));
    var row = el("div", "score-row");
    var top = el("div", "score-top");
    top.appendChild(el("span", "", k[1]));
    top.appendChild(el("strong", "", n + "/10"));
    var bar = el("div", "bar");
    var fill = el("i");
    fill.style.width = "0%";
    bar.appendChild(fill);
    row.appendChild(top);
    row.appendChild(bar);
    if (item.reason) row.appendChild(el("div", "reason", String(item.reason)));
    box.appendChild(row);
    setTimeout(function () { fill.style.width = n * 10 + "%"; }, 50);
  });
}

function renderTrust(signals, flags) {
  var box = $("trustBox");
  box.textContent = "";
  (signals || []).forEach(function (s) {
    box.appendChild(el("div", "signal " + (s.ok ? "ok" : "no"), s.label));
  });
  (flags || []).forEach(function (f) {
    box.appendChild(el("div", "signal flag", String(f)));
  });
  if ((!flags || flags.length === 0) && (signals || []).every(function (s) { return s.ok; })) {
    box.appendChild(el("div", "signal", "No obvious red flags found."));
  }
}

function addBubble(kind, text) {
  var b = el("div", "bubble " + kind, text);
  $("chatLog").appendChild(b);
  $("chatLog").scrollTop = $("chatLog").scrollHeight;
  return b;
}

function renderChips() {
  var chips = $("chips");
  chips.textContent = "";
  ["What does it cost?", "How can I contact them?", "What are the main features?"].forEach(function (q) {
    var c = el("button", "pill", q);
    c.type = "button";
    c.addEventListener("click", function () { sendChat(q); });
    chips.appendChild(c);
  });
}

function renderAnalysis(url, data) {
  currentUrl = url;
  currentData = data;
  stopSpeaking();

  $("error").classList.add("hidden");
  $("sourceText").textContent = url;
  $("summaryText").textContent = data.summary || "";
  renderFacts(data.facts);
  renderScores(data.scores);
  renderTrust(data.signals, data.trust_flags);

  chatHistory = [];
  $("chatLog").textContent = "";
  $("chatPanel").classList.toggle("hidden", !data.pageId);
  renderChips();

  $("resultWrap").classList.remove("hidden");
}

/* ---------- History ---------- */
function loadHistory() {
  try {
    var arr = JSON.parse(read("sb-history") || "[]");
    if (!Array.isArray(arr)) return [];
    return arr.filter(function (i) {
      return i && typeof i.url === "string" && i.data && typeof i.data === "object";
    });
  } catch (e) { return []; }
}
function saveHistory(arr) { store("sb-history", JSON.stringify(arr)); }

var historyList = $("historyList");
var clearHistoryBtn = $("clearHistory");

function renderHistory() {
  var items = loadHistory();
  historyList.textContent = "";
  clearHistoryBtn.classList.toggle("hidden", items.length === 0);

  if (items.length === 0) {
    historyList.appendChild(el("div", "history-empty", "Your analyses will appear here."));
    return;
  }

  items.forEach(function (item, index) {
    var row = el("div", "history-item");
    var info = el("div", "info");
    info.appendChild(el("div", "host", hostOf(item.url)));
    info.appendChild(el("div", "meta", item.length + " · " + (item.data.language || "English") + " · " + new Date(item.time).toLocaleString()));

    var del = el("button", "del", "✕");
    del.type = "button";
    del.title = "Delete";
    del.addEventListener("click", function (e) {
      e.stopPropagation();
      var all = loadHistory();
      all.splice(index, 1);
      saveHistory(all);
      renderHistory();
    });

    row.addEventListener("click", function () {
      $("urlInput").value = item.url;
      renderAnalysis(item.url, item.data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    row.appendChild(info);
    row.appendChild(del);
    historyList.appendChild(row);
  });
}

function addToHistory(url, data, length) {
  var items = loadHistory().filter(function (i) { return !(i.url === url && i.length === length); });
  items.unshift({ url: url, data: data, length: length, time: Date.now() });
  saveHistory(items.slice(0, MAX_HISTORY));
  renderHistory();
}
clearHistoryBtn.addEventListener("click", function () { saveHistory([]); renderHistory(); });
renderHistory();

/* ---------- Analyze ---------- */
$("searchForm").addEventListener("submit", async function (e) {
  e.preventDefault();
  var url = normalizeUrl($("urlInput").value);

  $("resultWrap").classList.add("hidden");
  $("error").classList.add("hidden");
  $("loader").classList.remove("hidden");
  $("submitBtn").disabled = true;

  try {
    var data = await postJSON("/api/analyze", {
      url: url,
      length: selectedLength,
      language: langSel.value,
      tone: toneSel.value
    });
    renderAnalysis(url, data);
    addToHistory(url, data, selectedLength);
  } catch (err) {
    $("error").textContent = "⚠️ " + err.message;
    $("error").classList.remove("hidden");
  } finally {
    $("loader").classList.add("hidden");
    $("submitBtn").disabled = false;
  }
});

/* ---------- Copy / Listen / Card ---------- */
$("copyBtn").addEventListener("click", function () {
  navigator.clipboard.writeText($("summaryText").textContent);
  toast("Copied ✓");
});

function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  speaking = false;
  $("listenBtn").textContent = "🔊 Listen";
}
$("listenBtn").addEventListener("click", function () {
  if (!("speechSynthesis" in window)) { toast("Your browser does not support voice."); return; }
  if (speaking) { stopSpeaking(); return; }
  if (!currentData) return;

  var code = langCode(currentData.language || langSel.value);
  var voices = window.speechSynthesis.getVoices();
  var prefix = code.slice(0, 2).toLowerCase();
  if (voices.length && !voices.some(function (v) { return v.lang.toLowerCase().indexOf(prefix) === 0; })) {
    toast("No voice for this language is installed on your device.");
    return;
  }
  var u = new SpeechSynthesisUtterance(currentData.summary || "");
  u.lang = code;
  u.onend = stopSpeaking;
  u.onerror = stopSpeaking;
  speaking = true;
  $("listenBtn").textContent = "⏹ Stop";
  window.speechSynthesis.speak(u);
});

function wrapLines(ctx, text, maxW) {
  var out = [];
  text.split("\n").forEach(function (para) {
    var words = para.split(" ");
    var line = "";
    words.forEach(function (w) {
      var test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; }
      else { line = test; }
    });
    out.push(line);
  });
  return out;
}

$("cardBtn").addEventListener("click", function () {
  if (!currentData) return;
  var W = 1080, pad = 70, maxW = W - pad * 2;
  var c = document.createElement("canvas");
  var ctx = c.getContext("2d");
  ctx.font = "300 30px Poppins, sans-serif";
  var lines = wrapLines(ctx, currentData.summary || "", maxW);
  var H = 330 + lines.length * 46 + 200;
  c.width = W;
  c.height = H;
  ctx = c.getContext("2d");

  var g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#0f0c29");
  g.addColorStop(0.5, "#302b63");
  g.addColorStop(1, "#24243e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ff6ec4";
  ctx.font = "700 54px Poppins, sans-serif";
  ctx.fillText("SiteBrief", pad, 120);

  ctx.fillStyle = "#ffffff";
  ctx.font = "600 38px Poppins, sans-serif";
  ctx.fillText(hostOf(currentUrl), pad, 195);
  ctx.fillStyle = "#a9a9c8";
  ctx.font = "300 24px Poppins, sans-serif";
  ctx.fillText("Conclusion", pad, 240);

  ctx.fillStyle = "#ececff";
  ctx.font = "300 30px Poppins, sans-serif";
  var y = 305;
  lines.forEach(function (ln) { ctx.fillText(ln, pad, y); y += 46; });

  var s = currentData.scores || {};
  var parts = [];
  [["clarity", "Clarity"], ["trust", "Trust"], ["usefulness", "Usefulness"]].forEach(function (k) {
    if (s[k[0]] && s[k[0]].score !== undefined) parts.push(k[1] + " " + s[k[0]].score + "/10");
  });
  y += 30;
  if (parts.length) {
    ctx.fillStyle = "#4ade80";
    ctx.font = "600 28px Poppins, sans-serif";
    ctx.fillText(parts.join("    "), pad, y);
  }
  ctx.fillStyle = "#7873f5";
  ctx.font = "300 22px Poppins, sans-serif";
  ctx.fillText("Made with SiteBrief", pad, H - 50);

  c.toBlob(function (blob) {
    if (!blob) { toast("Could not create the image."); return; }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = hostOf(currentUrl) + "-sitebrief.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast("Card downloaded ✓");
  }, "image/png");
});

/* ---------- Chat with the website ---------- */
var chatBusy = false;
async function sendChat(question) {
  question = (question || "").trim();
  if (!question || chatBusy || !currentData || !currentData.pageId) return;
  chatBusy = true;
  $("chatBtn").disabled = true;
  addBubble("user", question);
  var waiting = addBubble("bot", "…");
  try {
    var data = await postJSON("/api/chat", {
      pageId: currentData.pageId,
      question: question,
      history: chatHistory.slice(-6),
      language: currentData.language || langSel.value
    });
    waiting.textContent = data.answer;
    chatHistory.push({ role: "user", content: question });
    chatHistory.push({ role: "assistant", content: data.answer });
  } catch (err) {
    waiting.textContent = "⚠️ " + err.message;
  } finally {
    chatBusy = false;
    $("chatBtn").disabled = false;
    $("chatLog").scrollTop = $("chatLog").scrollHeight;
  }
}
$("chatForm").addEventListener("submit", function (e) {
  e.preventDefault();
  var q = $("chatInput").value;
  $("chatInput").value = "";
  sendChat(q);
});

/* ---------- Compare ---------- */
function renderCompare(data) {
  var box = $("cResult");
  box.textContent = "";

  var cols = el("div", "two-col");
  ["a", "b"].forEach(function (k) {
    var side = data[k] || {};
    var tile = el("div", "tile");
    tile.appendChild(el("div", "label", k === "a" ? "Website A" : "Website B"));
    var name = el("div", "value", side.name || "—");
    name.style.fontWeight = "600";
    tile.appendChild(name);
    tile.appendChild(el("div", "value", side.oneLiner || ""));
    cols.appendChild(tile);
  });
  box.appendChild(cols);

  box.appendChild(el("h3", "", "🔍 Key differences")).style.marginTop = "20px";
  (data.differences || []).forEach(function (d) {
    var wrap = el("div", "diff");
    wrap.appendChild(el("div", "aspect", d.aspect || ""));
    var two = el("div", "two-col");
    two.appendChild(el("div", "tile", d.a || "—"));
    two.appendChild(el("div", "tile", d.b || "—"));
    wrap.appendChild(two);
    box.appendChild(wrap);
  });

  if (data.bestFor) {
    box.appendChild(el("h3", "", "🎯 Best for")).style.marginTop = "6px";
    var best = el("div", "two-col");
    best.appendChild(el("div", "tile", "A: " + (data.bestFor.a || "—")));
    best.appendChild(el("div", "tile", "B: " + (data.bestFor.b || "—")));
    box.appendChild(best);
  }

  var v = el("div", "verdict");
  v.appendChild(el("strong", "", "Verdict: "));
  v.appendChild(document.createTextNode(data.verdict || ""));
  box.appendChild(v);
  box.classList.remove("hidden");
}

$("compareForm").addEventListener("submit", async function (e) {
  e.preventDefault();
  $("cResult").classList.add("hidden");
  $("cError").classList.add("hidden");
  $("cLoader").classList.remove("hidden");
  $("compareBtn").disabled = true;
  try {
    var data = await postJSON("/api/compare", {
      urlA: normalizeUrl($("urlA").value),
      urlB: normalizeUrl($("urlB").value),
      language: langSel.value
    });
    renderCompare(data);
  } catch (err) {
    $("cError").textContent = "⚠️ " + err.message;
    $("cError").classList.remove("hidden");
  } finally {
    $("cLoader").classList.add("hidden");
    $("compareBtn").disabled = false;
  }
});
</script>
</body>
</html>`;

app.get("/", (req, res) => res.type("html").send(PAGE));
app.get("/health", (req, res) => res.send("ok"));

/* ------------------------------------------------------------------ */
/*  BACK END                                                           */
/* ------------------------------------------------------------------ */

// ---------- Rate limiting (per visitor, per minute) ----------
function makeLimiter(max) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [ip, times] of hits) {
      if (!times.some((t) => now - t < 60000)) hits.delete(ip);
    }
  }, 300000).unref();

  return (req, res, next) => {
    const now = Date.now();
    const recent = (hits.get(req.ip) || []).filter((t) => now - t < 60000);
    if (recent.length >= max) {
      return res.status(429).json({ error: "Too many requests. Please wait a minute and try again." });
    }
    recent.push(now);
    hits.set(req.ip, recent);
    next();
  };
}
const limitAnalyze = makeLimiter(10);
const limitChat = makeLimiter(20);

// ---------- Safety: block private/internal addresses ----------
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === "::1" || l === "::") return true;
    if (l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80")) return true;
    if (l.startsWith("::ffff:")) return isPrivateIp(l.slice(7));
    return false;
  }
  return true;
}

async function assertPublic(u) {
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw badRequest("That address is not allowed.");
  }
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
    throw badRequest("That address is not allowed.");
  }
}

function badRequest(msg) {
  const e = new Error(msg);
  e.status = 400;
  return e;
}

function parseUrl(url) {
  try {
    const p = new URL(url);
    if (!["http:", "https:"].includes(p.protocol)) throw new Error();
    return p;
  } catch {
    throw badRequest("Please enter a valid URL (include https://).");
  }
}

// ---------- Fetch a page, follow redirects safely, extract text + trust signals ----------
const PAGE_CHARS = 10000;

async function getPage(startUrl, maxChars = PAGE_CHARS) {
  let current = new URL(startUrl);
  let res;

  for (let i = 0; i <= 4; i++) {
    await assertPublic(current);
    res = await fetch(current.href, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SiteSummarizer/1.0)" },
      signal: AbortSignal.timeout(15000),
    });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      current = new URL(loc, current);
      if (!["http:", "https:"].includes(current.protocol)) throw badRequest("Bad redirect.");
      if (i === 4) throw badRequest("Too many redirects.");
      continue;
    }
    break;
  }

  if (!res.ok) throw badRequest(`Website returned status ${res.status}`);
  const type = res.headers.get("content-type") || "";
  if (!/text|html/i.test(type)) throw badRequest("That link is not a normal web page.");

  const html = await res.text();
  const $ = cheerio.load(html);

  // Trust signals (computed before nav/footer are removed)
  const rawText = $("body").text().replace(/\s+/g, " ").trim();
  const hasContact =
    /[\w.+-]+@[\w-]+\.[\w.-]+/.test(rawText) ||
    $('a[href^="mailto:"], a[href^="tel:"]').length > 0 ||
    $("a").toArray().some((a) => /contact/i.test($(a).text()));
  const hasPolicy = $("a").toArray().some((a) => /privacy|terms/i.test($(a).text()));
  const description = $('meta[name="description"]').attr("content") || "";

  const signals = [
    { label: current.protocol === "https:" ? "Uses a secure connection (HTTPS)" : "Does not use HTTPS", ok: current.protocol === "https:" },
    { label: hasContact ? "Contact details or a contact link found" : "No contact details found", ok: hasContact },
    { label: hasPolicy ? "Privacy policy or terms link found" : "No privacy policy or terms link found", ok: hasPolicy },
    { label: description ? "Has a page description" : "No page description", ok: !!description },
    { label: rawText.length > 500 ? "Has a healthy amount of content" : "Very little readable content", ok: rawText.length > 500 },
  ];

  $("script, style, noscript, nav, footer, header, svg, iframe").remove();
  const title = $("title").text().trim();
  const body = $("body").text().replace(/\s+/g, " ").trim();
  const text = `Title: ${title}\nDescription: ${description}\nContent: ${body}`.slice(0, maxChars);

  return { text, signals, finalUrl: current.href };
}

// ---------- Short-lived page cache (powers "chat with the website") ----------
const pageCache = new Map();
function savePage(text, url) {
  const now = Date.now();
  for (const [id, v] of pageCache) if (now - v.time > 30 * 60 * 1000) pageCache.delete(id);
  while (pageCache.size >= 100) pageCache.delete(pageCache.keys().next().value);
  const id = crypto.randomUUID();
  pageCache.set(id, { text, url, time: now });
  return id;
}

// ---------- Groq helpers ----------
let cachedModel = null;
async function pickModel() {
  if (process.env.GROQ_MODEL) return process.env.GROQ_MODEL;
  if (cachedModel) return cachedModel;
  const r = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error?.message || "Could not list Groq models.");
  const ids = d.data
    .map((m) => m.id)
    .filter((id) => !/whisper|tts|guard|safeguard|embed|orpheus/i.test(id));
  const prefer = [/llama-3\.1-8b/i, /llama/i, /gpt-oss/i, /qwen/i];
  for (const p of prefer) {
    const f = ids.find((id) => p.test(id));
    if (f) return (cachedModel = f);
  }
  if (!ids.length) throw new Error("No chat models available on your Groq account.");
  return (cachedModel = ids[0]);
}

function needKey() {
  if (!process.env.GROQ_API_KEY) {
    const e = new Error("GROQ_API_KEY is missing. Add it to your .env file.");
    e.status = 500;
    throw e;
  }
}

async function callAI(messages, temperature = 0.3, maxTokens = 1400) {
  const aiRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: await pickModel(),
      temperature,
      max_tokens: maxTokens,
      messages,
    }),
  });
  const data = await aiRes.json();
  if (!aiRes.ok) throw new Error(data.error?.message || "AI request failed.");
  return data.choices[0].message.content.trim();
}

function parseJSON(text) {
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  if (s < 0 || e < s) throw new Error("bad json");
  return JSON.parse(text.slice(s, e + 1));
}

// Ask for JSON; retry once if the model replies with something unparseable
async function callJSON(messages) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await callAI(messages, attempt === 0 ? 0.3 : 0.1);
    try {
      return parseJSON(raw);
    } catch {
      /* try again */
    }
  }
  const e = new Error("The AI gave an unexpected answer. Please try again.");
  e.status = 502;
  throw e;
}

function sendError(res, err) {
  let msg = err.message || "Something went wrong.";
  if (err.name === "TimeoutError") msg = "The website took too long to respond.";
  else if (msg === "fetch failed") msg = "Could not reach that website. Check the spelling of the URL.";
  else if (/ENOTFOUND|EAI_AGAIN/.test(msg + (err.code || ""))) msg = "That website address does not exist. Check the spelling.";
  else if (/rate limit|rate_limit|tokens per minute/i.test(msg)) msg = "The AI is busy (free-plan limit). Wait a few seconds and try again.";
  res.status(err.status || 500).json({ error: msg });
}

// ---------- Options ----------
const LANGUAGES = ["English", "Hindi", "Marathi", "Bengali", "Tamil", "Spanish", "French", "German", "Arabic"];
const LENGTHS = {
  short: "one short paragraph of 2-3 lines",
  medium: "one paragraph of 5-6 lines",
  detailed: "a detailed conclusion of 8-10 lines, in one or two paragraphs",
};
const TONES = {
  standard: "in a neutral, clear tone",
  kid: "in very simple words, as if explaining to a 10-year-old",
  investor: "from an investor's point of view: business model, market, strengths and risks",
};
const PROS_CONS = "exactly 3 pros and 3 cons, each on its own line; pros start with ✅ and cons start with ❌; no other text";

// ---------- /api/analyze ----------
app.post("/api/analyze", limitAnalyze, async (req, res) => {
  try {
    const { url, length, language, tone } = req.body || {};
    const parsed = parseUrl(url);
    needKey();

    const lang = LANGUAGES.includes(language) ? language : "English";
    const instruction =
      tone === "proscons"
        ? PROS_CONS
        : `${LENGTHS[length] || LENGTHS.medium}, written ${TONES[tone] || TONES.standard}`;

    const page = await getPage(parsed.href);

    const system = `You analyze websites. Reply with ONLY one JSON object: no markdown, no code fences, no extra text.
Write every text value in ${lang}. Keep the JSON keys in English exactly as shown.
Schema:
{
  "summary": "the conclusion of the website as ${instruction}. Say what it is, who it is for and its main offerings. No bullet points unless the format above asks for lines.",
  "facts": {
    "type": "what kind of site this is, max 6 words",
    "audience": "who it is for, short",
    "offerings": ["up to 4 short items"],
    "pricing": "pricing mentioned on the page, or 'Not mentioned'",
    "contact": "contact details mentioned on the page, or 'Not mentioned'"
  },
  "scores": {
    "clarity": {"score": 1-10 integer, "reason": "one short sentence"},
    "trust": {"score": 1-10 integer, "reason": "one short sentence"},
    "usefulness": {"score": 1-10 integer, "reason": "one short sentence"}
  },
  "trust_flags": ["up to 4 short red flags found in the text, such as pushy urgency, unrealistic promises or missing company info; empty array if none"]
}
Use only the provided page text. Never invent facts.`;

    const out = await callJSON([
      { role: "system", content: system },
      { role: "user", content: page.text },
    ]);

    const flags = Array.isArray(out.trust_flags) ? out.trust_flags.slice(0, 4).map(String) : [];
    res.json({
      summary: String(out.summary || "").trim(),
      facts: out.facts && typeof out.facts === "object" ? out.facts : {},
      scores: out.scores && typeof out.scores === "object" ? out.scores : {},
      trust_flags: flags,
      signals: page.signals,
      pageId: savePage(page.text, page.finalUrl),
      language: lang,
    });
  } catch (err) {
    sendError(res, err);
  }
});

// ---------- /api/chat ----------
app.post("/api/chat", limitChat, async (req, res) => {
  try {
    const { pageId, question, history, language } = req.body || {};
    needKey();

    const q = String(question || "").trim().slice(0, 500);
    if (!q) throw badRequest("Please type a question.");
    const page = pageCache.get(pageId);
    if (!page) throw badRequest("This session expired. Please analyze the website again to chat with it.");

    const lang = LANGUAGES.includes(language) ? language : "English";
    const past = (Array.isArray(history) ? history : [])
      .slice(-6)
      .filter((m) => m && ["user", "assistant"].includes(m.role))
      .map((m) => ({ role: m.role, content: String(m.content || "").slice(0, 1500) }));

    const system = `You answer questions about one website, using ONLY the page text below.
If the answer is not in the text, say you could not find it on that page. Do not guess.
Answer in ${lang}, in at most 5 short sentences.

PAGE (${page.url}):
${page.text}`;

    const answer = await callAI([{ role: "system", content: system }, ...past, { role: "user", content: q }], 0.2, 500);
    res.json({ answer });
  } catch (err) {
    sendError(res, err);
  }
});

// ---------- /api/compare ----------
app.post("/api/compare", limitAnalyze, async (req, res) => {
  try {
    const { urlA, urlB, language } = req.body || {};
    const a = parseUrl(urlA);
    const b = parseUrl(urlB);
    needKey();
    const lang = LANGUAGES.includes(language) ? language : "English";

    const [pa, pb] = await Promise.all([getPage(a.href, 5000), getPage(b.href, 5000)]);

    const system = `You compare two websites. Reply with ONLY one JSON object: no markdown, no code fences.
Write every text value in ${lang}. Keep JSON keys in English exactly as shown.
Schema:
{
  "a": {"name": "short name of website A", "oneLiner": "one sentence about it"},
  "b": {"name": "short name of website B", "oneLiner": "one sentence about it"},
  "differences": [ {"aspect": "short topic", "a": "how A handles it", "b": "how B handles it"} ],
  "bestFor": {"a": "who should choose A", "b": "who should choose B"},
  "verdict": "2-3 sentence balanced conclusion"
}
Give 4 or 5 differences. Use only the provided text. Never invent facts.`;

    const out = await callJSON([
      { role: "system", content: system },
      { role: "user", content: `WEBSITE A (${pa.finalUrl}):\n${pa.text}\n\n---\n\nWEBSITE B (${pb.finalUrl}):\n${pb.text}` },
    ]);

    res.json({
      a: out.a || {},
      b: out.b || {},
      differences: Array.isArray(out.differences) ? out.differences.slice(0, 6) : [],
      bestFor: out.bestFor || null,
      verdict: String(out.verdict || ""),
    });
  } catch (err) {
    sendError(res, err);
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Running at http://localhost:${PORT}`));