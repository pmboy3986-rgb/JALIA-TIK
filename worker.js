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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return new Response(
        JSON.stringify({
          app: "JALIA TIK 🇹🇿",
          guard: "TRUST AI",
          online: true,
          timestamp: new Date().toISOString()
        }),
        {
          headers: { "content-type": "application/json; charset=utf-8" }
        }
      );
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

    if (env.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status !== 404) {
        return assetResponse;
      }
      if (!url.pathname.includes(".")) {
        const indexReq = new Request(new URL("/index.html", url.origin), request);
        return env.ASSETS.fetch(indexReq);
      }
      return assetResponse;
    }

    return new Response(
      "ASSETS haipatikani. Hakikisha wrangler.toml ina [assets] directory = \"./\" na binding = \"ASSETS\".",
      { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } }
    );
  }
};
