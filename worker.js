export default {
  async fetch(request, env) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);

    try {
      if (!env.DB) {
        return Response.json(
          { ok: false, error: "D1 Binding 'DB' haijaunganishwa kwenye Worker." },
          { status: 500, headers: corsHeaders }
        );
      }

      // Hakikisha jadwali la videos lipo kwenye trust-ai-database
      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS videos (
          id TEXT PRIMARY KEY,
          handle TEXT NOT NULL,
          caption TEXT,
          tags TEXT,
          sound TEXT,
          sound_id TEXT,
          video_url TEXT,
          poster TEXT,
          views INTEGER DEFAULT 1,
          likes INTEGER DEFAULT 0,
          created_at INTEGER NOT NULL
        )`
      ).run();

      // Afya ya Worker (ukifungua link kuu moja kwa moja kwenye browser)
      if (request.method === "GET" && url.pathname === "/") {
        return Response.json(
          {
            ok: true,
            service: "JALIA TIK Worker API",
            endpoints: ["GET /api/videos", "POST /api/videos/upload"]
          },
          { headers: corsHeaders }
        );
      }

      // 1. Kuvuta orodha ya video zote kutoka D1
      if (request.method === "GET" && url.pathname === "/api/videos") {
        const { results } = await env.DB.prepare(
          "SELECT * FROM videos ORDER BY created_at DESC LIMIT 100"
        ).all();

        const formatted = (results || []).map((row) => ({
          id: row.id,
          handle: row.handle,
          caption: row.caption,
          tags: row.tags,
          sound: row.sound,
          soundId: row.sound_id,
          videoUrl: row.video_url || "",
          poster: row.poster || "",
          views: row.views ?? 1,
          likes: row.likes ?? 0,
          createdAt: row.created_at,
          comments: []
        }));

        return Response.json({ ok: true, videos: formatted }, { headers: corsHeaders });
      }

      // 2. Kupokea video mpya kutoka script.js (FormData) na kuihifadhi D1
      if (request.method === "POST" && url.pathname === "/api/videos/upload") {
        const contentType = request.headers.get("content-type") || "";
        if (!contentType.includes("multipart/form-data")) {
          return Response.json(
            { ok: false, error: "Ombi lazima litumwe kama multipart/form-data" },
            { status: 400, headers: corsHeaders }
          );
        }

        const formData = await request.formData();
        const id = "vid_" + Date.now();
        const handle = String(formData.get("handle") || "@trust.music.baby").trim();
        const caption = String(formData.get("caption") || "Video mpya kwenye JALIA TIK").trim();
        const tags = String(formData.get("tags") || "#JaliaTik").trim();
        const sound = String(formData.get("sound") || "JALIA Original Sound").trim();
        const soundId = formData.get("soundId") ? String(formData.get("soundId")) : null;
        const poster = String(formData.get("poster") || "");
        let videoUrl = String(formData.get("videoUrl") || "").trim();

        // Kama faili la video limetumwa na kuna R2 bucket (env.VIDEOS_BUCKET), lihifadhi huko
        const videoFile = formData.get("video");
        if (videoFile && typeof videoFile === "object" && "arrayBuffer" in videoFile) {
          if (env.VIDEOS_BUCKET) {
            const ext = (videoFile.name && videoFile.name.split(".").pop()) || "mp4";
            const objectKey = `videos/${id}.${ext}`;
            await env.VIDEOS_BUCKET.put(objectKey, await videoFile.arrayBuffer(), {
              httpMetadata: { contentType: videoFile.type || "video/mp4" }
            });
            videoUrl = `${url.origin}/media/${objectKey}`;
          }
        }

        const createdAt = Date.now();

        await env.DB.prepare(
          `INSERT INTO videos (id, handle, caption, tags, sound, sound_id, video_url, poster, views, likes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`
        )
          .bind(id, handle, caption, tags, sound, soundId, videoUrl, poster, createdAt)
          .run();

        return Response.json(
          {
            ok: true,
            video: {
              id,
              handle,
              caption,
              tags,
              sound,
              soundId,
              videoUrl,
              poster,
              views: 1,
              likes: 0,
              createdAt,
              comments: []
            }
          },
          { status: 201, headers: corsHeaders }
        );
      }

      // 3. Kusoma faili la video ikiwa R2 bucket (VIDEOS_BUCKET) imeunganishwa
      if (request.method === "GET" && url.pathname.startsWith("/media/")) {
        if (!env.VIDEOS_BUCKET) {
          return Response.json(
            { ok: false, error: "R2 storage haijaunganishwa" },
            { status: 404, headers: corsHeaders }
          );
        }
        const key = url.pathname.replace("/media/", "");
        const obj = await env.VIDEOS_BUCKET.get(key);
        if (!obj) {
          return new Response("Video haijapatikana", { status: 404, headers: corsHeaders });
        }
        const headers = new Headers(corsHeaders);
        obj.writeHttpMetadata(headers);
        headers.set("etag", obj.httpEtag);
        return new Response(obj.body, { headers });
      }

      return Response.json(
        { ok: false, error: "Endpoint haijapatikana" },
        { status: 404, headers: corsHeaders }
      );
    } catch (err) {
      return Response.json(
        { ok: false, error: err?.message || "Kosa la ndani la server" },
        { status: 500, headers: corsHeaders }
      );
    }
  }
};
