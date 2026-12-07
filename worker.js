const BANNED_WORDS = [
  "mjinga", "mpumbavu", "pumbavu", "kuma", "mkundu", "shenzi",
  "bwege", "takataka", "nitakuua", "kukuua", "scam", "tapeli", "phishing"
];

function checkTrustPolicy(text) {
  const clean = String(text || "").trim();
  const lower = clean.toLowerCase();
  const reasons = [];

  for (const word of BANNED_WORDS) {
    if (lower.includes(word)) {
      reasons.push(`Neno lisiloruhusiwa limegunduliwa: "${word}"`);
    }
  }

  if (/https?:\/\/\S+/i.test(clean)) {
    reasons.push("Viungo vya nje vinahitaji ukaguzi wa usalama");
  }

  return {
    ok: reasons.length === 0,
    status: reasons.length === 0 ? "approved" : "blocked",
    reasons
  };
}

const APP_HTML = `<!DOCTYPE html>
<html lang="sw">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>JALIA TIK 🇹🇿 + TRUST AI</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, sans-serif;
      background: #070b14;
      color: #ffffff;
      min-height: 100dvh;
      display: flex;
      justify-content: center;
    }
    .app {
      width: 100%;
      max-width: 540px;
      min-height: 100dvh;
      background: #0b1120;
      display: flex;
      flex-direction: column;
      padding-bottom: 64px;
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 14px;
      background: rgba(15, 23, 42, 0.95);
      border-bottom: 1px solid #1e293b;
      position: sticky;
      top: 0;
      z-index: 10;
    }
    .brand { font-weight: 900; font-size: 16px; }
    .brand span { color: #f59e0b; }
    .icon-btn {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 1px solid #334155;
      background: #1e293b;
      color: #fff;
      cursor: pointer;
      font-size: 14px;
    }
    .page { display: none; padding: 14px; flex-direction: column; gap: 12px; }
    .page.active { display: flex; }
    .card {
      background: #111827;
      border: 1px solid #1f2937;
      border-radius: 14px;
      padding: 14px;
    }
    .btn {
      border: none;
      border-radius: 10px;
      padding: 10px 14px;
      font-weight: 700;
      cursor: pointer;
      color: #fff;
      background: #fe2c55;
    }
    .btn-sec { background: #1e293b; border: 1px solid #334155; }
    input, textarea {
      width: 100%;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid #334155;
      background: #0f172a;
      color: #fff;
      font-size: 14px;
    }
    .nav {
      position: fixed;
      bottom: 0;
      left: 50%;
      transform: translateX(-50%);
      width: 100%;
      max-width: 540px;
      height: 56px;
      background: #000;
      border-top: 1px solid #1e293b;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
    }
    .nav button {
      background: none;
      border: none;
      color: #94a3b8;
      font-weight: 700;
      font-size: 11px;
      cursor: pointer;
    }
    .nav button.active { color: #fff; }
    .sheet {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.7);
      z-index: 30;
      align-items: flex-end;
      justify-content: center;
    }
    .sheet.open { display: flex; }
    .sheet-box {
      width: 100%;
      max-width: 540px;
      background: #111827;
      border-top-left-radius: 18px;
      border-top-right-radius: 18px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .share-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
    }
    .share-item {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 10px 6px;
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      text-align: center;
    }
    .toast {
      position: fixed;
      bottom: 66px;
      left: 50%;
      transform: translateX(-50%);
      background: #1e293b;
      color: #fff;
      padding: 8px 14px;
      border-radius: 999px;
      font-size: 12px;
      display: none;
      z-index: 50;
    }
    .toast.show { display: block; }
  </style>
</head>
<body>
  <div class="app">
    <div class="top">
      <div class="brand">JALIA <span>TIK</span> 🇹🇿</div>
      <div style="display:flex;gap:8px;">
        <button class="icon-btn" onclick="goPage('discover')" title="Search">🔍</button>
        <button class="icon-btn" onclick="openShare()" title="Share">↗</button>
      </div>
    </div>

    <div id="page-home" class="page active">
      <div class="card">
        <div style="font-weight:800;font-size:15px;">@trust.music.baby</div>
        <p style="color:#cbd5e1;font-size:13.5px;">Karibu kwenye JALIA TIK 🇹🇿 + TRUST AI. Mifumo na ulinzi wa sheria vimeunganishwa.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn" onclick="likePost()">❤️ Like (<span id="like-cnt">24</span>)</button>
          <button class="btn btn-sec" onclick="openShare()">↗ Share</button>
          <button class="btn btn-sec" onclick="goPage('trust')">🛡️ TRUST AI</button>
        </div>
      </div>
      <div class="card">
        <div style="font-weight:800;margin-bottom:8px;">Maoni</div>
        <div id="cmt-list" style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;font-size:13px;"></div>
        <div style="display:flex;gap:8px;">
          <input id="cmt-input" placeholder="Andika maoni (TRUST AI itakagua)..." />
          <button class="btn" onclick="addComment()">Tuma</button>
        </div>
      </div>
    </div>

    <div id="page-discover" class="page">
      <div class="card" style="display:flex;flex-direction:column;gap:10px;">
        <div style="font-weight:800;">Tafuta Wasanii &amp; Video</div>
        <input id="search-box" placeholder="Andika @trust.music.baby, music, au #JaliaTik..." oninput="runSearch()" />
        <div id="search-results" style="font-size:13px;color:#cbd5e1;">@trust.music.baby • @JaliaTik • #JaliaTik #Tanzania</div>
      </div>
    </div>

    <div id="page-camera" class="page">
      <div class="card" style="display:flex;flex-direction:column;gap:10px;">
        <div style="font-weight:800;">Kamera ya JALIA TIK</div>
        <video id="cam-vid" playsinline muted autoplay style="width:100%;border-radius:12px;background:#000;max-height:300px;"></video>
        <div id="cam-msg" style="font-size:12px;color:#fcd34d;">Gusa Washa Kamera (inahitaji HTTPS/localhost na ruhusa).</div>
        <div style="display:flex;gap:8px;">
          <button class="btn" onclick="startCam()">📷 Washa Kamera</button>
          <button class="btn btn-sec" onclick="stopCam()">■ Zima</button>
        </div>
      </div>
    </div>

    <div id="page-trust" class="page">
      <div class="card" style="display:flex;flex-direction:column;gap:10px;">
        <div style="font-weight:800;">🛡️ TRUST AI — Mifumo &amp; Sheria</div>
        <div id="trust-status" style="font-size:13px;color:#86efac;">Hali: Inafanya kazi • Score: 100/100</div>
        <input id="trust-test" placeholder="Jaribu sentensi au kiungo kukagua sheria..." />
        <button class="btn" onclick="checkTrustServer()">Kagua na TRUST AI</button>
        <div id="trust-out" style="font-size:13px;color:#e2e8f0;"></div>
      </div>
    </div>

    <div id="share-sheet" class="sheet" onclick="closeShare(event)">
      <div class="sheet-box" onclick="event.stopPropagation()">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>Shiriki JALIA TIK</strong>
          <button class="icon-btn" onclick="closeShare()">✕</button>
        </div>
        <div class="share-grid">
          <button class="share-item" onclick="shareTo('wa')">💬 WhatsApp</button>
          <button class="share-item" onclick="shareTo('tg')">✈️ Telegram</button>
          <button class="share-item" onclick="shareTo('fb')">f Facebook</button>
          <button class="share-item" onclick="shareTo('x')">𝕏 X</button>
          <button class="share-item" onclick="shareTo('sms')">📩 SMS</button>
          <button class="share-item" onclick="shareTo('mail')">✉️ Email</button>
          <button class="share-item" onclick="shareTo('sys')">📱 Simu</button>
          <button class="share-item" onclick="shareTo('copy')">🔗 Copy</button>
        </div>
      </div>
    </div>

    <div id="toast" class="toast"></div>

    <nav class="nav">
      <button id="n-home" class="active" onclick="goPage('home')">⌂ Home</button>
      <button id="n-discover" onclick="goPage('discover')">🔍 Search</button>
      <button id="n-camera" onclick="goPage('camera')">📷 Camera</button>
      <button id="n-trust" onclick="goPage('trust')">🛡️ TRUST AI</button>
    </nav>
  </div>

  <script>
    let likes = 24;
    let stream = null;
    const comments = ["Karibu kwenye JALIA TIK 🇹🇿!"];

    function toast(msg) {
      const el = document.getElementById("toast");
      el.textContent = msg;
      el.classList.add("show");
      setTimeout(() => el.classList.remove("show"), 2200);
    }

    function goPage(name) {
      if (name !== "camera") stopCam();
      document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
      document.getElementById("page-" + name).classList.add("active");
      document.querySelectorAll(".nav button").forEach(b => b.classList.remove("active"));
      document.getElementById("n-" + name).classList.add("active");
    }

    function likePost() {
      likes += 1;
      document.getElementById("like-cnt").textContent = likes;
      toast("Umependa chapisho ❤️");
    }

    function renderComments() {
      const box = document.getElementById("cmt-list");
      box.innerHTML = comments.map(c => "<div style='padding:6px 8px;background:#0f172a;border-radius:8px;'>" + c + "</div>").join("");
    }

    async function addComment() {
      const inp = document.getElementById("cmt-input");
      const txt = inp.value.trim();
      if (!txt) return;
      const res = await fetch("/api/trust-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: txt })
      });
      const data = await res.json();
      if (!data.ok) {
        toast("TRUST AI imezuia: " + data.reasons[0]);
        return;
      }
      comments.push(txt);
      inp.value = "";
      renderComments();
      toast("Maoni yamechapishwa ✓");
    }

    function runSearch() {
      const q = document.getElementById("search-box").value.trim().toLowerCase();
      const items = [
        "@trust.music.baby — Music TZ (#JaliaTik #Tanzania)",
        "@JaliaTik — Official Platform (#TrustAI)",
        "JALIA Original Beat — Audio & Stories"
      ];
      const found = items.filter(i => !q || i.toLowerCase().includes(q));
      document.getElementById("search-results").textContent = found.length ? found.join(" • ") : "Hakuna matokeo.";
    }

    async function startCam() {
      const msg = document.getElementById("cam-msg");
      const vid = document.getElementById("cam-vid");
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        msg.textContent = "Kivinjari hakiauni kamera.";
        return;
      }
      try {
        stopCam();
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        vid.srcObject = stream;
        msg.textContent = "Kamera imewaka ✓";
      } catch (e) {
        msg.textContent = "Imeshindwa kuwasha kamera: " + (e.name || "kosa");
      }
    }

    function stopCam() {
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
        stream = null;
      }
    }

    function openShare() {
      document.getElementById("share-sheet").classList.add("open");
    }

    function closeShare() {
      document.getElementById("share-sheet").classList.remove("open");
    }

    async function shareTo(kind) {
      const url = location.href;
      const text = encodeURIComponent("Tazama JALIA TIK 🇹🇿 + TRUST AI: " + url);
      const u = encodeURIComponent(url);
      if (kind === "wa") window.open("https://wa.me/?text=" + text, "_blank");
      else if (kind === "tg") window.open("https://t.me/share/url?url=" + u + "&text=" + text, "_blank");
      else if (kind === "fb") window.open("https://www.facebook.com/sharer/sharer.php?u=" + u, "_blank");
      else if (kind === "x") window.open("https://twitter.com/intent/tweet?url=" + u, "_blank");
      else if (kind === "sms") location.href = "sms:?body=" + text;
      else if (kind === "mail") location.href = "mailto:?subject=JALIA%20TIK&body=" + text;
      else if (kind === "sys" && navigator.share) {
        try { await navigator.share({ title: "JALIA TIK", url }); } catch {}
      } else {
        if (navigator.clipboard) { try { await navigator.clipboard.writeText(url); } catch {} }
        toast("Kiungo kimenakiliwa!");
      }
      closeShare();
    }

    async function checkTrustServer() {
      const txt = document.getElementById("trust-test").value;
      const res = await fetch("/api/trust-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: txt })
      });
      const data = await res.json();
      document.getElementById("trust-out").textContent = data.ok
        ? "✅ Salama: Maudhui yamepitishwa na TRUST AI."
        : "⛔ Yamezuiwa: " + data.reasons.join(" | ");
    }

    renderComments();
  </script>
</body>
</html>`;

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return new Response(JSON.stringify({ ok: true, app: "JALIA TIK", guard: "TRUST AI" }), {
        headers: { "content-type": "application/json; charset=utf-8" }
      });
    }

    if (url.pathname === "/api/trust-check") {
      let text = url.searchParams.get("text") || "";
      if (request.method === "POST") {
        try {
          const body = await request.json();
          if (body && typeof body.text === "string") text = body.text;
        } catch {}
      }
      const result = checkTrustPolicy(text);
      return new Response(JSON.stringify(result), {
        status: result.ok ? 200 : 422,
        headers: { "content-type": "application/json; charset=utf-8" }
      });
    }

    return new Response(APP_HTML, {
      headers: { "content-type": "text/html; charset=utf-8" }
    });
  }
};
