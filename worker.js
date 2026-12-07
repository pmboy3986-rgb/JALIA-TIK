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

      if (request.method === "GET" && url.pathname === "/api/videos") {
        const { results } = await env.DB.prepare(
          "SELECT * FROM videos ORDER BY created_at DESC"
        ).all();

        const formatted = (results || []).map((row) => ({
          id: row.id,
          handle: row.handle,
          caption: row.caption,
          tags: row.tags,
          sound: row.sound,
          soundId: row.sound_id,
          videoUrl: row.video_url,
          poster: row.poster,
          views: row.views,
          likes: row.likes,
          createdAt: row.created_at,
          comments: []
        }));

        return Response.json({ videos: formatted }, { headers: corsHeaders });
      }

      if (request.method === "POST" && url.pathname === "/api/videos/upload") {
        const formData = await request.formData();
        const id = "vid_" + Date.now();
        const handle = String(formData.get("handle") || "@trust.music.baby");
        const caption = String(formData.get("caption") || "Video mpya kwenye JALIA TIK");
        const tags = String(formData.get("tags") || "#JaliaTik");
        const sound = String(formData.get("sound") || "JALIA Original Sound");
        const soundId = formData.get("soundId") ? String(formData.get("soundId")) : null;
        const poster = String(formData.get("poster") || "");
        const videoUrl = String(formData.get("videoUrl") || "");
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

      return Response.json({ error: "Endpoint haijapatikana" }, { status: 404, headers: corsHeaders });
    } catch (err) {
      return Response.json(
        { ok: false, error: err?.message || "Kosa la server" },
        { status: 500, headers: corsHeaders }
      );
    }
  }
};
