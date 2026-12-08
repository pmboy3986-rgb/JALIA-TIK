const API_BASE_URL = "https://jalia-tik.pmboy3986.workers.dev";
const UPLOAD_VIDEO_ENDPOINT = `${API_BASE_URL}/api/videos/upload`;
const STORAGE_KEY = "jalia_tik_state_v1";

const INITIAL_VIDEOS = [
  {
    id: "vid_welcome_1",
    handle: "@trust.music.baby",
    caption: "Karibu kwenye JALIA TIK 🇹🇿 Vibe mpya ya kila siku.",
    tags: "#JaliaTik #Tanzania",
    sound: "JALIA Original Sound",
    videoUrl: "",
    poster: "",
    views: 120,
    likes: 24,
    liked: false,
    saved: false,
    comments: [{ user: "@jalia.tz", text: "Karibu sana!" }],
    createdAt: Date.now() - 3600000
  }
];

let state = loadState();
let currentTab = "forYou";
let mediaStream = null;
let mediaRecorder = null;
let recordedChunks = [];
let selectedVideoBlob = null;
let selectedVideoName = "";
let facingMode = "environment";
let recordInterval = null;
let recordSeconds = 0;
const MAX_RECORD_SECONDS = 60;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.videos) && parsed.videos.length) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn("State load error:", e);
  }
  return {
    handle: "@trust.music.baby",
    videos: [...INITIAL_VIDEOS]
  };
}

function persistState() {
  try {
    const safeVideos = state.videos.map((v) => ({
      ...v,
      // Epuka kuhifadhi blob URL za muda kwenye localStorage
      videoUrl: v.videoUrl && v.videoUrl.startsWith("blob:") ? "" : v.videoUrl
    }));
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ handle: state.handle, videos: safeVideos })
    );
  } catch (e) {
    console.warn("Persist state error:", e);
  }
}

function renderFeed() {
  const feedContainer = document.getElementById("feedContainer");
  if (!feedContainer) return;

  const list =
    currentTab === "following"
      ? state.videos.filter((v) => v.handle === state.handle)
      : state.videos;

  if (!list.length) {
    feedContainer.innerHTML = `
      <div class="video-card">
        <div style="text-align:center; padding:24px;">
          <h3>Hakuna video bado</h3>
          <p style="color:#9ca3af;">Bofya kitufe cha + chini kurekodi au kupakia video yako ya kwanza.</p>
        </div>
      </div>
    `;
    return;
  }

  feedContainer.innerHTML = list
    .map(
      (v) => `
      <article class="video-card" data-id="${v.id}">
        ${
          v.videoUrl
            ? `<video src="${v.videoUrl}" playsinline loop muted autoplay></video>`
            : `<div style="width:140px;height:140px;border-radius:50%;background:rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:center;font-weight:700;color:#fbbf24;">JALIA TIK</div>`
        }
        <div class="video-overlay-info">
          <div class="video-handle">${escapeHtml(v.handle)}</div>
          <div class="video-caption">${escapeHtml(v.caption || "")}</div>
          <div class="video-tags">${escapeHtml(v.tags || "#JaliaTik")}</div>
        </div>
        <div class="video-actions">
          <div>
            <button type="button" class="action-btn like-btn" data-id="${v.id}">
              ${v.liked ? "❤️" : "🤍"}
            </button>
            <div class="action-count">${v.likes || 0}</div>
          </div>
          <div>
            <button type="button" class="action-btn comment-btn" data-id="${v.id}">💬</button>
            <div class="action-count">${(v.comments || []).length}</div>
          </div>
          <div>
            <button type="button" class="action-btn save-btn" data-id="${v.id}">
              ${v.saved ? "🔖" : "📑"}
            </button>
            <div class="action-count">Save</div>
          </div>
          <div>
            <button type="button" class="action-btn share-btn" data-id="${v.id}">↗️</button>
            <div class="action-count">Share</div>
          </div>
        </div>
      </article>
    `
    )
    .join("");

  bindFeedEvents();
}

function bindFeedEvents() {
  document.querySelectorAll(".video-card video").forEach((vid) => {
    vid.addEventListener("click", () => {
      vid.muted = !vid.muted;
      if (vid.paused) vid.play().catch(() => {});
    });
  });

  document.querySelectorAll(".like-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const vid = state.videos.find((v) => v.id === btn.dataset.id);
      if (!vid) return;
      vid.liked = !vid.liked;
      vid.likes = Math.max(0, (vid.likes || 0) + (vid.liked ? 1 : -1));
      persistState();
      renderFeed();
    });
  });

  document.querySelectorAll(".save-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const vid = state.videos.find((v) => v.id === btn.dataset.id);
      if (!vid) return;
      vid.saved = !vid.saved;
      persistState();
      renderFeed();
    });
  });

  document.querySelectorAll(".comment-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const vid = state.videos.find((v) => v.id === btn.dataset.id);
      if (!vid) return;
      const text = prompt("Andika maoni yako:");
      if (text && text.trim()) {
        vid.comments = vid.comments || [];
        vid.comments.push({ user: state.handle, text: text.trim() });
        persistState();
        renderFeed();
      }
    });
  });

  document.querySelectorAll(".share-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const shareData = {
        title: "JALIA TIK 🇹🇿",
        text: "Angalia video hii kwenye JALIA TIK!",
        url: window.location.href
      };
      if (navigator.share) {
        try {
          await navigator.share(shareData);
        } catch {}
      } else {
        alert("Link imenakiliwa: " + window.location.href);
      }
    });
  });
}

function renderSecondaryScreens() {
  const discoverGrid = document.getElementById("discoverGrid");
  const profileGrid = document.getElementById("profileGrid");
  const profileHandle = document.getElementById("profileHandle");

  if (profileHandle) profileHandle.textContent = state.handle;

  if (discoverGrid) {
    discoverGrid.innerHTML = state.videos
      .map(
        (v) => `
        <div style="padding:12px;margin-bottom:10px;border-radius:12px;background:rgba(255,255,255,0.06);">
          <strong>${escapeHtml(v.handle)}</strong>
          <p style="margin:6px 0;font-size:13px;">${escapeHtml(v.caption || "")}</p>
          <small style="color:#fbbf24;">${escapeHtml(v.tags || "")}</small>
        </div>
      `
      )
      .join("");
  }

  if (profileGrid) {
    const mine = state.videos.filter((v) => v.handle === state.handle);
    profileGrid.innerHTML = mine.length
      ? mine
          .map(
            (v) => `
            <div style="padding:12px;margin-bottom:10px;border-radius:12px;background:rgba(255,255,255,0.06);">
              <div>${escapeHtml(v.caption || "Video")}</div>
              <small style="color:#9ca3af;">Likes: ${v.likes || 0}</small>
            </div>
          `
          )
          .join("")
      : `<p style="color:#9ca3af;">Hujapakia video bado.</p>`;
  }
}

function setStatus(text) {
  const el = document.getElementById("progressStatus");
  if (el) el.textContent = text;
}

async function startCamera() {
  const preview = document.getElementById("cameraPreview");
  if (!preview) return;

  stopCamera();
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode },
      audio: true
    });
    preview.srcObject = mediaStream;
    preview.muted = true;
    await preview.play();
    setStatus("Kamera tayari • 0%");
  } catch (err) {
    console.warn("Camera error:", err);
    setStatus("Chagua faili • 0%");
  }
}

function stopCamera() {
  clearInterval(recordInterval);
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
}

function toggleRecording() {
  const recordBtn = document.getElementById("recordBtn");
  const preview = document.getElementById("cameraPreview");

  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
    recordBtn?.classList.remove("recording");
    clearInterval(recordInterval);
    return;
  }

  if (!mediaStream) {
    alert("Kamera haijawashwa. Unaweza kuchagua video kutoka kwenye simu kupitia kitufe cha Faili / Simu.");
    return;
  }

  recordedChunks = [];
  selectedVideoBlob = null;
  recordSeconds = 0;

  try {
    mediaRecorder = new MediaRecorder(mediaStream);
  } catch {
    mediaRecorder = new MediaRecorder(mediaStream);
  }

  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) recordedChunks.push(e.data);
  };

  mediaRecorder.onstop = () => {
    selectedVideoBlob = new Blob(recordedChunks, { type: "video/webm" });
    selectedVideoName = `jalia_${Date.now()}.webm`;
    const localUrl = URL.createObjectURL(selectedVideoBlob);
    if (preview) {
      preview.srcObject = null;
      preview.src = localUrl;
      preview.muted = false;
      preview.loop = true;
      preview.play().catch(() => {});
    }
    setStatus("Imerekodiwa • 100% (Bofya Publish)");
  };

  mediaRecorder.start();
  recordBtn?.classList.add("recording");
  setStatus("Inarekodi... 0s • 0%");

  recordInterval = setInterval(() => {
    recordSeconds += 1;
    const pct = Math.min(100, Math.round((recordSeconds / MAX_RECORD_SECONDS) * 100));
    setStatus(`Inarekodi... ${recordSeconds}s • ${pct}%`);
    if (recordSeconds >= MAX_RECORD_SECONDS && mediaRecorder?.state === "recording") {
      mediaRecorder.stop();
      recordBtn?.classList.remove("recording");
      clearInterval(recordInterval);
    }
  }, 1000);
}

function uploadVideoToServer(formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", UPLOAD_VIDEO_ENDPOINT, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === "function") {
        const pct = Math.round((event.loaded / event.total) * 100);
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          resolve({});
        }
      } else {
        reject(new Error(`Server imerudisha status ${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error("Imeshindwa kuwasiliana na server"));
    xhr.send(formData);
  });
}

async function publishNewVideo() {
  if (!selectedVideoBlob) {
    alert("Rekodi video kwanza au chagua video kutoka kwenye simu (Faili / Simu).");
    return;
  }

  const captionInput = document.getElementById("videoCaptionInput");
  const tagsInput = document.getElementById("videoTagsInput");
  const publishBtn = document.getElementById("publishVideoBtn");

  const caption = captionInput?.value.trim() || "Video mpya kwenye JALIA TIK 🇹🇿";
  const tags = tagsInput?.value.trim() || "#JaliaTik";
  const localPreviewUrl = URL.createObjectURL(selectedVideoBlob);

  const formData = new FormData();
  formData.append("video", selectedVideoBlob, selectedVideoName || "video.mp4");
  formData.append("handle", state.handle);
  formData.append("caption", caption);
  formData.append("tags", tags);
  formData.append("sound", "JALIA Original Sound");
  formData.append("videoUrl", "");

  if (publishBtn) publishBtn.disabled = true;
  setStatus("Inapakia... 0%");

  try {
    const res = await uploadVideoToServer(formData, (pct) => {
      setStatus(`Inapakia... ${pct}%`);
    });

    const newVideo = {
      id: res?.video?.id || "vid_" + Date.now(),
      handle: state.handle,
      caption,
      tags,
      sound: "JALIA Original Sound",
      videoUrl: res?.video?.videoUrl || localPreviewUrl,
      poster: "",
      views: 1,
      likes: 0,
      liked: false,
      saved: false,
      comments: [],
      createdAt: Date.now()
    };

    state.videos.unshift(newVideo);
    persistState();
    renderFeed();
    renderSecondaryScreens();

    setStatus("Imepakiwa • 100%");
    setTimeout(() => {
      closeCreatorModal();
    }, 600);
  } catch (err) {
    alert("Hitilafu wakati wa kupakia: " + err.message);
    setStatus("Imeshindikana • Jaribu tena");
  } finally {
    if (publishBtn) publishBtn.disabled = false;
  }
}

function openCreatorModal() {
  const modal = document.getElementById("creatorModal");
  if (!modal) return;
  selectedVideoBlob = null;
  selectedVideoName = "";
  modal.classList.remove("hidden");
  startCamera();
}

function closeCreatorModal() {
  const modal = document.getElementById("creatorModal");
  const preview = document.getElementById("cameraPreview");
  stopCamera();
  if (preview) {
    preview.srcObject = null;
    preview.removeAttribute("src");
  }
  modal?.classList.add("hidden");
}

async function syncVideosFromServer() {
  try {
    const res = await fetch(`${API_BASE_URL}/api/videos`);
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.videos) && data.videos.length) {
      const localById = new Map(state.videos.map((v) => [v.id, v]));
      const merged = data.videos.map((sv) => {
        const existing = localById.get(sv.id);
        return {
          ...sv,
          videoUrl: sv.videoUrl || existing?.videoUrl || "",
          liked: existing?.liked || false,
          saved: existing?.saved || false,
          comments: existing?.comments || sv.comments || []
        };
      });

      INITIAL_VIDEOS.forEach((iv) => {
        if (!merged.some((m) => m.id === iv.id)) merged.push(iv);
      });

      state.videos = merged;
      persistState();
      renderFeed();
      renderSecondaryScreens();
    }
  } catch (e) {
    console.warn("Sync videos error:", e);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

window.addEventListener("DOMContentLoaded", () => {
  renderFeed();
  renderSecondaryScreens();
  syncVideosFromServer();

  // Navigation Tabs (Home, Discover, Inbox, Profile)
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      const targetId = btn.dataset.target;
      document.querySelectorAll(".screen").forEach((s) => s.classList.add("hidden"));
      document.getElementById(targetId)?.classList.remove("hidden");
      renderSecondaryScreens();
    });
  });

  // Feed Filter Tabs (Following / For You)
  const tabFollowing = document.getElementById("tabFollowing");
  const tabForYou = document.getElementById("tabForYou");

  tabFollowing?.addEventListener("click", () => {
    currentTab = "following";
    tabFollowing.classList.add("active");
    tabForYou?.classList.remove("active");
    renderFeed();
  });

  tabForYou?.addEventListener("click", () => {
    currentTab = "forYou";
    tabForYou.classList.add("active");
    tabFollowing?.classList.remove("active");
    renderFeed();
  });

  // Creator Modal Controls
  document.getElementById("openCreatorBtn")?.addEventListener("click", openCreatorModal);
  document.getElementById("closeCreatorBtn")?.addEventListener("click", closeCreatorModal);
  document.getElementById("recordBtn")?.addEventListener("click", toggleRecording);
  document.getElementById("publishVideoBtn")?.addEventListener("click", publishNewVideo);

  document.getElementById("flipCameraBtn")?.addEventListener("click", () => {
    facingMode = facingMode === "environment" ? "user" : "environment";
    startCamera();
  });

  // Kuchagua video kutoka kwenye simu (Gallery / File Picker)
  const pickVideoBtn = document.getElementById("pickVideoBtn");
  const videoFileInput = document.getElementById("videoFileInput");

  pickVideoBtn?.addEventListener("click", () => {
    videoFileInput?.click();
  });

  videoFileInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    stopCamera();
    selectedVideoBlob = file;
    selectedVideoName = file.name;

    const preview = document.getElementById("cameraPreview");
    if (preview) {
      preview.srcObject = null;
      preview.src = URL.createObjectURL(file);
      preview.muted = false;
      preview.loop = true;
      preview.play().catch(() => {});
    }

    setStatus(`Faili tayari • 100% (${file.name.slice(0, 16)})`);
  });
});
