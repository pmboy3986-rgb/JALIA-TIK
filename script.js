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
          mediaId: existing?.mediaId || null,
          videoUrl: sv.videoUrl || existing?.videoUrl || "",
          poster: sv.poster || existing?.poster || INITIAL_VIDEOS[0].poster
        };
      });
      INITIAL_VIDEOS.forEach((iv) => {
        if (!merged.some((m) => m.id === iv.id)) merged.push(iv);
      });
      state.videos = merged;
      persistState();
      renderFeed();
      renderDiscover();
      renderProfileGrid();
    }
  } catch (e) {
    console.warn("Sync videos error:", e);
  }
}

const API_BASE_URL = "https://jalia-tik.pmboy3986.workers.dev";
const UPLOAD_VIDEO_ENDPOINT = `${API_BASE_URL}/api/videos/upload`;

https://jalia-tik.pmboy3986.workers.dev/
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
          const data = JSON.parse(xhr.responseText || "{}");
          resolve(data);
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
  if (isPublishingVideo) return;
  if (!needLogin("kuchapisha video")) return;

  isPublishingVideo = true;
  setPublishProgress(5, "Inaandaa video...");

  const cap = document.getElementById("pub-cap-input")?.value.trim() || "Video mpya kwenye JALIA TIK 🇹🇿";
  const tags = document.getElementById("pub-tag-input")?.value.trim() || "#JaliaTik #Tanzania";
  const chosen = state.sounds.find((s) => s.id === state.selectedSoundId);
  const palette = [
    ["#f59e0b", "#b45309"],
    ["#0d9488", "#115e59"],
    ["#7c3aed", "#4c1d95"],
    ["#ff2d55", "#9f1239"]
  ];
  const pair = palette[state.videos.length % palette.length];
  const mediaId = recordedVideoBlob ? "vidm_" + Date.now() : null;

  try {
    let serverVideo = null;

    if (recordedVideoBlob) {
      const formData = new FormData();
      formData.append("video", recordedVideoBlob, `jalia_${Date.now()}.webm`);
      formData.append("handle", state.profile.handle);
      formData.append("caption", cap);
      formData.append("tags", tags);
      formData.append("sound", chosen ? chosen.title : "JALIA Original Sound");
      if (chosen?.id) formData.append("soundId", chosen.id);

      setPublishProgress(10, "Inapakia video kwenye server...");
      const res = await uploadVideoToServer(formData, (pct) => {
        const mapped = 10 + Math.round((pct / 100) * 75);
        setPublishProgress(mapped, `Inapakia video... ${pct}%`);
      });

      serverVideo = res?.video || res?.data || null;
      if (mediaId) {
        await idbPut(STORE_MEDIA, mediaId, recordedVideoBlob);
      }
    }

    setPublishProgress(90, "Inasasisha feed na wasifu...");
    state.videos.unshift({
      id: serverVideo?.id || "vid_" + Date.now(),
      handle: serverVideo?.handle || state.profile.handle,
      soundId: chosen ? chosen.id : null,
      sound: serverVideo?.sound || (chosen ? chosen.title : "JALIA Original Sound"),
      caption: serverVideo?.caption || cap,
      tags: serverVideo?.tags || tags,
      views: serverVideo?.views ?? 1,
      likes: serverVideo?.likes ?? 0,
      pinned: false,
      createdAt: Date.now(),
      mediaId,
      videoUrl: serverVideo?.videoUrl || recordedVideoUrl,
      poster: serverVideo?.poster || svgPoster("JALIA TIK", pair[0], pair[1]),
      comments: []
    });

    state.profile.coins = (Number(state.profile.coins) || 0) + 15;
    state.inbox.unshift({
      icon: "🎬",
      bg: "#fef3c7",
      title: "Video imechapishwa (+15 Coins)",
      desc: `${state.profile.handle} ameweka: "${cap}"`
    });

    recordedVideoUrl = null;
    recordedVideoBlob = null;
    persistState();

    setPublishProgress(100, "Imepakiwa kwenye server!");
    await new Promise((r) => setTimeout(r, 350));

    isPublishingVideo = false;
    resetPublishProgressUI();
    document.getElementById("publish-modal")?.classList.remove("open");
    showToast("Video imepakiwa kikamilifu! (+15 Coins)");
    switchScreen("home");
  } catch (err) {
    console.warn("Server upload error:", err);
    isPublishingVideo = false;
    resetPublishProgressUI();
    showToast(err?.message || "Imeshindwa kupakia video kwenye server.");
  }
}


/* ============================================================================
   JALIA TIK - FULL DATA ENGINE (script.js)
   Inaoana moja kwa moja na index.html + style.css
============================================================================ */

const DB_KEY = "jalia_tik_full_data_v2";
const LEGACY_DB_KEY = "jalia_tik_ultimate_v1";
const IDB_NAME = "JaliaTikUltimateDB";
const IDB_VERSION = 2;
const STORE_AUDIO = "audioStore";
const STORE_MEDIA = "mediaStore";

/* ============================================================================
   1. USAFI WA MAANDISHI & POSTERS
============================================================================ */
function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function svgPoster(label, c1, c2) {
  return (
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="680" viewBox="0 0 480 680">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c1}"/>
            <stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
        </defs>
        <rect width="480" height="680" fill="url(#bg)"/>
        <circle cx="240" cy="270" r="95" fill="#ffffff" opacity="0.15"/>
        <text x="240" y="540" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="24" font-weight="bold">${escHtml(label)}</text>
      </svg>`
    )
  );
}

const INITIAL_VIDEOS = [
  {
    id: "vid1",
    handle: "@trust.music.baby",
    soundId: null,
    mediaId: null,
    sound: "JALIA Original Beat",
    caption: "Karibu kwenye JALIA TIK 🇹🇿 Vibe mpya ya kila siku.",
    tags: "#JaliaTik #Tanzania",
    views: 104,
    likes: 24,
    pinned: true,
    createdAt: Date.now() - 86400000 * 3,
    poster: svgPoster("JALIA TIK", "#f59e0b", "#9a3412"),
    comments: [{ author: "@JaliaTik", text: "Karibu sana kwenye jukwaa!" }]
  },
  {
    id: "vid2",
    handle: "@trust.music.baby",
    soundId: null,
    mediaId: null,
    sound: "Bongo Acoustic Vibe",
    caption: "Muziki mpya kwa wanafamilia wote wa JALIA TIK.",
    tags: "#JaliaTik #Music",
    views: 97,
    likes: 19,
    pinned: true,
    createdAt: Date.now() - 86400000 * 2,
    poster: svgPoster("MUSIC TZ", "#0d9488", "#134e4a"),
    comments: []
  },
  {
    id: "vid3",
    handle: "@JaliaTik",
    soundId: null,
    mediaId: null,
    sound: "Trust AI Future Sound",
    caption: "Ubunifu wa kidijitali na burudani kwa pamoja.",
    tags: "#JaliaTik #TrustAI",
    views: 181,
    likes: 53,
    pinned: false,
    createdAt: Date.now() - 86400000,
    poster: svgPoster("TRUST AI", "#7c3aed", "#312e81"),
    comments: []
  }
];

function freshState() {
  return {
    isLoggedIn: false,
    profile: {
      name: "Trust Music baby 🇹🇿",
      handle: "@trust.music.baby",
      bio: "*FOLLOW ME *",
      avatarDataUrl: "",
      following: 44,
      followers: 658,
      likes: 2428,
      coins: 250
    },
    settings: {
      privateAccount: false,
      allowComments: true,
      autoPlaySound: true
    },
    videos: INITIAL_VIDEOS,
    likedIds: [],
    savedIds: [],
    followingHandles: ["@trust.music.baby"],
    sounds: [],
    stories: [],
    selectedSoundId: null,
    inbox: [
      { icon: "❤️", bg: "#ffe4e6", title: "Likes", desc: "Watu waliopenda video zako wataonekana hapa." },
      { icon: "💬", bg: "#dbeafe", title: "Comments", desc: "Maoni kwenye video zako yataonekana hapa." },
      { icon: "👤", bg: "#d1fae5", title: "Followers", desc: "Wafuasi wapya wataonekana hapa." }
    ],
    dms: [
      { fromMe: false, text: "Karibu kwenye JALIA TIK! Unaweza kuandika ujumbe hapa." }
    ],
    feedMode: "for-you",
    profileTab: "videos",
    activeCommentId: null,
    authMode: "login"
  };
}

function readState() {
  try {
    const raw = localStorage.getItem(DB_KEY) || localStorage.getItem(LEGACY_DB_KEY);
    if (!raw) return freshState();
    const p = JSON.parse(raw);
    const f = freshState();
    return {
      ...f,
      ...p,
      profile: { ...f.profile, ...(p.profile || {}) },
      settings: { ...f.settings, ...(p.settings || {}) },
      videos: Array.isArray(p.videos) && p.videos.length ? p.videos : f.videos,
      likedIds: Array.isArray(p.likedIds) ? p.likedIds : [],
      savedIds: Array.isArray(p.savedIds) ? p.savedIds : [],
      followingHandles: Array.isArray(p.followingHandles) ? p.followingHandles : f.followingHandles,
      sounds: Array.isArray(p.sounds) ? p.sounds : [],
      stories: Array.isArray(p.stories) ? p.stories : [],
      inbox: Array.isArray(p.inbox) ? p.inbox : f.inbox,
      dms: Array.isArray(p.dms) ? p.dms : f.dms
    };
  } catch {
    return freshState();
  }
}

/* ============================================================================
   2. GLOBAL STATE & RUNTIME HANDLES
============================================================================ */
let state = readState();
let toastTimer = null;
let feedObserver = null;

// Camera & video recorder
let camStream = null;
let camFacing = "user";
let videoRecorder = null;
let videoChunks = [];
let recording = false;
let recordedVideoUrl = null;
let recordedVideoBlob = null;

// Audio recorder
let audioRecorder = null;
let audioChunks = [];
let recordingAudio = false;

// Story & filter & discover
let stagedStoryMediaUrl = null;
let stagedStoryMediaBlob = null;
let stagedStoryMediaType = "gradient";
let selectedTag = "";
let filterIdx = 0;

// Audio playback
let activeAudio = null;
let activeAudioId = null;
let activeAudioUrl = null;

// Publish upload state
let isPublishingVideo = false;

const FILTERS = [
  { name: "Normal", css: "none" },
  { name: "Vivid", css: "contrast(1.22) saturate(1.35)" },
  { name: "Warm", css: "sepia(0.28) saturate(1.25)" },
  { name: "Cool", css: "hue-rotate(15deg) saturate(1.15)" },
  { name: "B&W", css: "grayscale(1) contrast(1.15)" }
];

function persistState() {
  try {
    const safeVideos = state.videos.map((v) => {
      const item = { ...v };
      if (item.videoUrl && item.videoUrl.startsWith("blob:")) delete item.videoUrl;
      return item;
    });
    const safeStories = state.stories.map((s) => {
      const item = { ...s };
      if (item.mediaUrl && item.mediaUrl.startsWith("blob:")) delete item.mediaUrl;
      return item;
    });
    const payload = JSON.stringify({ ...state, videos: safeVideos, stories: safeStories });
    localStorage.setItem(DB_KEY, payload);
    localStorage.setItem(LEGACY_DB_KEY, payload);
  } catch (e) {
    console.warn("Persist error:", e);
  }
}

/* ============================================================================
   3. INDEXEDDB (AUDIO & VIDEO BLOBS)
============================================================================ */
function openMediaDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(storeName, id, blob) {
  if (!id || !blob) return;
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put({ id, blob });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(storeName, id) {
  if (!id) return null;
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve(req.result ? req.result.blob : null);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(storeName, id) {
  if (!id) return;
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function resolveVideoSrc(vid) {
  if (vid.videoUrl && !vid.videoUrl.startsWith("blob:")) return vid.videoUrl;
  if (vid.mediaId) {
    if (vid.videoUrl && vid.videoUrl.startsWith("blob:")) {
      URL.revokeObjectURL(vid.videoUrl);
      vid.videoUrl = "";
    }
    const blob = await idbGet(STORE_MEDIA, vid.mediaId);
    if (blob) {
      const url = URL.createObjectURL(blob);
      vid.videoUrl = url;
      return url;
    }
  }
  return vid.videoUrl || "";
}

async function resolveStoryMediaSrc(st) {
  if (st.mediaUrl && !st.mediaUrl.startsWith("blob:")) return st.mediaUrl;
  if (st.mediaId) {
    if (st.mediaUrl && st.mediaUrl.startsWith("blob:")) {
      URL.revokeObjectURL(st.mediaUrl);
      st.mediaUrl = "";
    }
    const blob = await idbGet(STORE_MEDIA, st.mediaId);
    if (blob) {
      const url = URL.createObjectURL(blob);
      st.mediaUrl = url;
      return url;
    }
  }
  return st.mediaUrl || "";
}

/* ============================================================================
   4. TOAST, AUTH GUARD & AUDIO PLAYBACK
============================================================================ */
function showToast(text) {
  const el = document.getElementById("toast-bar");
  if (!el) return;
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2300);
}

function needLogin(action) {
  if (state.isLoggedIn) return true;
  showToast(action ? `Ingia kwanza ili ${action}.` : "Tafadhali ingia kwenye akaunti yako kwanza.");
  openAuth("login");
  return false;
}

function stopPlayingAudio() {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  activeAudioId = null;
}

function pauseAllFeedVideos() {
  document.querySelectorAll("#feed-list video").forEach((v) => v.pause());
}

async function playSoundById(soundId, fallbackLabel) {
  if (!soundId) {
    showToast(`♪ ${fallbackLabel || "Sauti Yangu"}`);
    return;
  }
  if (activeAudioId === soundId && activeAudio) {
    stopPlayingAudio();
    showToast("Sauti imesimamishwa");
    return;
  }
  stopPlayingAudio();
  const blob = await idbGet(STORE_AUDIO, soundId);
  if (!blob) {
    showToast(`♪ ${fallbackLabel || "Sauti Yangu"}`);
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = new Audio(url);
  activeAudio = a;
  activeAudioId = soundId;
  activeAudioUrl = url;
  a.play().catch(() => {});
  a.onended = () => {
    if (activeAudioId === soundId) {
      stopPlayingAudio();
    }
  };
  showToast(`Inacheza: ${fallbackLabel || "Sauti yako"}`);
}

/* ============================================================================
   5. NAVIGATION & SCREENS
============================================================================ */
function switchScreen(screen) {
  if (screen !== "camera") stopCam();
  if (screen !== "home") {
    pauseAllFeedVideos();
    stopPlayingAudio();
  }

  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById(`screen-${screen}`)?.classList.add("active");

  document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
  document.getElementById(`nav-${screen}`)?.classList.add("active");

  const bar = document.getElementById("bottom-bar");
  if (bar) {
    bar.style.display = screen === "camera" ? "none" : "grid";
    bar.classList.toggle("home-dark", screen === "home");
  }

  if (screen === "home") {
    renderStoriesStrip();
    renderFeed();
  }
  if (screen === "discover") renderDiscover();
  if (screen === "camera") enableCamera();
  if (screen === "inbox") renderInbox();
  if (screen === "profile") renderProfile();
}

/* ============================================================================
   6. STORIES
============================================================================ */
function renderStoriesStrip() {
  const strip = document.getElementById("stories-strip");
  if (!strip) return;
  strip.textContent = "";

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "story-bubble-item";
  addBtn.onclick = () => openStoryComposer();
  addBtn.innerHTML = `
    <span class="story-avatar-ring add-ring">
      <span class="story-avatar-inner">♪</span>
      <span class="story-plus-tag">+</span>
    </span>
    <span class="story-label">Your Story</span>
  `;
  strip.appendChild(addBtn);

  state.stories.forEach((st) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "story-bubble-item";
    btn.onclick = () => openStoryViewer(st);
    const initial = ((st.author || "T").replace(/^@/, "")[0] || "T").toUpperCase();
    btn.innerHTML = `
      <span class="story-avatar-ring">
        <span class="story-avatar-inner">${escHtml(initial)}</span>
      </span>
      <span class="story-label">${escHtml(st.text || "Story")}</span>
    `;
    strip.appendChild(btn);
  });
}

function openStoryComposer() {
  updateStorySoundLabel();
  document.getElementById("story-text-input").value = "";
  document.getElementById("story-modal")?.classList.add("open");
}

function closeStoryComposer() {
  document.getElementById("story-modal")?.classList.remove("open");
}

function onStoryMediaPicked(e) {
  const f = e.target?.files?.[0];
  if (!f) return;
  if (stagedStoryMediaUrl) URL.revokeObjectURL(stagedStoryMediaUrl);
  stagedStoryMediaBlob = f;
  stagedStoryMediaUrl = URL.createObjectURL(f);
  stagedStoryMediaType = f.type.startsWith("video/") ? "video" : "image";
  showToast(`Media imechaguliwa: ${f.name}`);
  e.target.value = "";
}

function updateStorySoundLabel() {
  const chosen = state.sounds.find((s) => s.id === state.selectedSoundId);
  const lbl = document.getElementById("story-chosen-sound");
  if (lbl) {
    lbl.textContent = chosen ? `♪ Sauti: ${chosen.title}` : "♪ Sauti: Chagua au rekodi";
  }
}

async function publishStory() {
  const txt = document.getElementById("story-text-input")?.value.trim() || "Story yangu ya JALIA TIK";
  const chosen = state.sounds.find((s) => s.id === state.selectedSoundId);
  const palette = ["#7c3aed", "#0d9488", "#be123c", "#b45309"];
  const mediaId = stagedStoryMediaBlob ? "stm_" + Date.now() : null;

  if (mediaId && stagedStoryMediaBlob) {
    await idbPut(STORE_MEDIA, mediaId, stagedStoryMediaBlob);
  }

  state.stories.unshift({
    id: "sty_" + Date.now(),
    author: state.profile.handle,
    text: txt,
    soundId: chosen ? chosen.id : null,
    soundName: chosen ? chosen.title : "Sauti Yangu",
    mediaId,
    mediaUrl: stagedStoryMediaUrl,
    mediaType: stagedStoryMediaBlob ? stagedStoryMediaType : "gradient",
    color: palette[state.stories.length % palette.length],
    createdAt: Date.now()
  });

  stagedStoryMediaUrl = null;
  stagedStoryMediaBlob = null;
  stagedStoryMediaType = "gradient";
  persistState();
  closeStoryComposer();
  renderStoriesStrip();
  showToast("Story imechapishwa pamoja na sauti!");
}

async function openStoryViewer(st) {
  const modal = document.getElementById("story-viewer");
  const stage = document.getElementById("sv-stage");
  const capEl = document.getElementById("sv-caption-overlay");
  document.getElementById("sv-author").textContent = st.author || state.profile.handle;
  document.getElementById("sv-sound-name").textContent = `♪ ${st.soundName || "Sauti Yangu"}`;
  if (capEl) capEl.textContent = st.text || "";

  stage.querySelectorAll(".sv-media-bg").forEach((el) => el.remove());
  stage.style.background = st.color || "#18181b";

  const srcUrl = await resolveStoryMediaSrc(st);
  if (srcUrl) {
    if (st.mediaType === "video") {
      const v = document.createElement("video");
      v.className = "sv-media-bg";
      v.src = srcUrl;
      v.autoplay = true;
      v.playsInline = true;
      v.loop = true;
      v.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;";
      stage.prepend(v);
    } else {
      const img = document.createElement("img");
      img.className = "sv-media-bg";
      img.src = srcUrl;
      img.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;";
      stage.prepend(img);
    }
  }

  modal?.classList.add("open");
  if (st.soundId) {
    await playSoundById(st.soundId, st.soundName);
  }
}

function closeStoryViewer() {
  stopPlayingAudio();
  document.getElementById("story-viewer")?.classList.remove("open");
}

/* ============================================================================
   7. FEED, FOLLOW, LIKE, SAVE & COMMENTS
============================================================================ */
function setFeedMode(mode) {
  state.feedMode = mode;
  document.getElementById("ftab-for-you")?.classList.toggle("active", mode === "for-you");
  document.getElementById("ftab-following")?.classList.toggle("active", mode === "following");
  renderFeed();
}

function triggerHeartPop() {
  const h = document.getElementById("double-heart");
  if (!h) return;
  h.classList.add("show");
  setTimeout(() => h.classList.remove("show"), 550);
}

async function renderFeed() {
  const list = document.getElementById("feed-list");
  const chip = document.getElementById("home-user-chip");
  if (!list) return;

  if (chip) {
    chip.textContent = state.isLoggedIn ? state.profile.handle : "Kwa ajili yako";
  }

  if (feedObserver) {
    feedObserver.disconnect();
    feedObserver = null;
  }

  const items =
    state.feedMode === "following"
      ? state.videos.filter((v) => state.followingHandles.includes(v.handle))
      : state.videos;

  list.textContent = "";
  if (!items.length) {
    list.innerHTML = `<div style="height:100%;display:flex;align-items:center;justify-content:center;color:#94a3b8;padding:20px;text-align:center;">Bado huna video za watu unaowafuata. Gusa For You au Follow akaunti.</div>`;
    return;
  }

  for (const vid of items) {
    const slide = document.createElement("article");
    slide.className = "video-slide";
    slide.ondblclick = () => {
      if (!needLogin("kupenda video")) return;
      if (!state.likedIds.includes(vid.id)) {
        toggleLike(vid.id);
      }
      triggerHeartPop();
    };

    const resolvedSrc = await resolveVideoSrc(vid);
    if (resolvedSrc) {
      const vEl = document.createElement("video");
      vEl.src = resolvedSrc;
      vEl.controls = true;
      vEl.playsInline = true;
      vEl.loop = true;
      slide.appendChild(vEl);
    } else {
      const img = document.createElement("img");
      img.className = "poster-media";
      img.src = vid.poster || "";
      img.alt = vid.caption || "";
      slide.appendChild(img);
    }

    const grad = document.createElement("div");
    grad.className = "video-gradient";
    slide.appendChild(grad);

    const isFollowing = state.followingHandles.includes(vid.handle);
    const meta = document.createElement("div");
    meta.className = "video-meta";
    meta.innerHTML = `
      <div class="creator-row">
        <span class="video-handle">${escHtml(vid.handle)}</span>
        <button type="button" class="follow-pill-btn ${isFollowing ? "following" : ""}" id="fbtn-${escHtml(vid.id)}">
          ${isFollowing ? "Following ✓" : "+ Follow"}
        </button>
      </div>
      <div class="video-caption">${escHtml(vid.caption)}</div>
      <div class="video-tags">${escHtml(vid.tags || "#JaliaTik")}</div>
    `;

    const sndBtn = document.createElement("button");
    sndBtn.type = "button";
    sndBtn.className = "sound-ticker";
    sndBtn.textContent = `♪ ${vid.sound || "JALIA Original Sound"}`;
    sndBtn.onclick = (e) => {
      e.stopPropagation();
      playSoundById(vid.soundId, vid.sound);
    };
    meta.appendChild(sndBtn);
    slide.appendChild(meta);

    const liked = state.likedIds.includes(vid.id);
    const saved = state.savedIds.includes(vid.id);
    const actions = document.createElement("div");
    actions.className = "video-actions";

    const likeBtn = document.createElement("button");
    likeBtn.type = "button";
    likeBtn.className = "action-btn";
    likeBtn.innerHTML = `<span class="action-icon">${liked ? "❤️" : "🤍"}</span><span class="action-count">${vid.likes || 0}</span>`;
    likeBtn.onclick = (e) => {
      e.stopPropagation();
      toggleLike(vid.id);
    };

    const cmtBtn = document.createElement("button");
    cmtBtn.type = "button";
    cmtBtn.className = "action-btn";
    cmtBtn.innerHTML = `<span class="action-icon">💬</span><span class="action-count">${vid.comments?.length || 0}</span>`;
    cmtBtn.onclick = (e) => {
      e.stopPropagation();
      openComments(vid.id);
    };

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "action-btn";
    saveBtn.innerHTML = `<span class="action-icon">${saved ? "🔖" : "📑"}</span><span class="action-count">${saved ? "Saved" : "Save"}</span>`;
    saveBtn.onclick = (e) => {
      e.stopPropagation();
      toggleSave(vid.id);
    };

    const shareBtn = document.createElement("button");
    shareBtn.type = "button";
    shareBtn.className = "action-btn";
    shareBtn.innerHTML = `<span class="action-icon">↗</span><span class="action-count">Share</span>`;
    shareBtn.onclick = (e) => {
      e.stopPropagation();
      if (!needLogin("kushiriki video")) return;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(window.location.href).catch(() => {});
      }
      showToast("Kiungo cha video kimenakiliwa.");
    };

    const discBtn = document.createElement("button");
    discBtn.type = "button";
    discBtn.className = "disc-spin";
    discBtn.textContent = "♪";
    discBtn.onclick = (e) => {
      e.stopPropagation();
      playSoundById(vid.soundId, vid.sound);
    };

    actions.appendChild(likeBtn);
    actions.appendChild(cmtBtn);
    actions.appendChild(saveBtn);
    actions.appendChild(shareBtn);
    actions.appendChild(discBtn);
    slide.appendChild(actions);

    list.appendChild(slide);

    const fBtn = slide.querySelector(`#fbtn-${CSS.escape(vid.id)}`);
    if (fBtn) {
      fBtn.onclick = (e) => {
        e.stopPropagation();
        toggleFollow(vid.handle);
      };
    }
  }

  feedObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const v = entry.target.querySelector("video");
        if (v && !entry.isIntersecting) v.pause();
      });
    },
    { threshold: 0.5 }
  );
  list.querySelectorAll(".video-slide").forEach((s) => feedObserver.observe(s));
}

function toggleFollow(handle) {
  if (!needLogin("kumfuata mtumiaji")) return;
  const idx = state.followingHandles.indexOf(handle);
  if (idx >= 0) {
    state.followingHandles.splice(idx, 1);
    state.profile.following = Math.max(0, (state.profile.following || 1) - 1);
    showToast(`Umeacha kumfuata ${handle}`);
  } else {
    state.followingHandles.push(handle);
    state.profile.following = (state.profile.following || 0) + 1;
    state.inbox.unshift({
      icon: "👤",
      bg: "#d1fae5",
      title: "Following mpya",
      desc: `Umeanza kumfuata ${handle}.`
    });
    showToast(`Unamfuata ${handle}`);
  }
  persistState();
  renderFeed();
}

function toggleLike(id) {
  if (!needLogin("kupenda video")) return;
  const vid = state.videos.find((v) => v.id === id);
  if (!vid) return;

  const idx = state.likedIds.indexOf(id);
  if (idx >= 0) {
    state.likedIds.splice(idx, 1);
    vid.likes = Math.max(0, (vid.likes || 1) - 1);
    state.profile.likes = Math.max(0, (state.profile.likes || 1) - 1);
  } else {
    state.likedIds.push(id);
    vid.likes = (vid.likes || 0) + 1;
    state.profile.likes = (state.profile.likes || 0) + 1;
    state.inbox.unshift({
      icon: "❤️",
      bg: "#ffe4e6",
      title: "Like mpya",
      desc: `${state.profile.handle} amependa video ya ${vid.handle}.`
    });
  }
  persistState();
  renderFeed();
}

function toggleSave(id) {
  if (!needLogin("kuhifadhi video")) return;
  const idx = state.savedIds.indexOf(id);
  if (idx >= 0) {
    state.savedIds.splice(idx, 1);
    showToast("Imeondolewa kwenye Saved");
  } else {
    state.savedIds.push(id);
    showToast("Imehifadhiwa kwenye Saved");
  }
  persistState();
  renderFeed();
}

function openComments(id) {
  if (!needLogin("kuona au kuandika maoni")) return;
  state.activeCommentId = id;
  const vid = state.videos.find((v) => v.id === id);
  document.getElementById("comment-sheet-title").textContent = `Comments (${vid?.comments?.length || 0})`;
  const list = document.getElementById("comment-sheet-list");
  list.textContent = "";
  const cs = vid?.comments || [];
  if (!cs.length) {
    list.innerHTML = `<div style="text-align:center;color:#6b7280;padding:20px;">Bado hakuna maoni.</div>`;
  } else {
    cs.forEach((c) => {
      const d = document.createElement("div");
      d.className = "msg-bubble";
      d.innerHTML = `<strong style="font-size:12px;color:#4f46e5;">${escHtml(c.author)}</strong><div>${escHtml(c.text)}</div>`;
      list.appendChild(d);
    });
  }
  document.getElementById("backdrop-comments")?.classList.add("open");
  document.getElementById("comment-sheet")?.classList.add("open");
}

function closeCommentSheet() {
  document.getElementById("comment-sheet")?.classList.remove("open");
  document.getElementById("backdrop-comments")?.classList.remove("open");
}

function sendComment(e) {
  e.preventDefault();
  if (!needLogin("kuandika maoni")) return;
  const inp = document.getElementById("comment-sheet-input");
  const txt = inp?.value.trim();
  if (!txt || !state.activeCommentId) return;
  const vid = state.videos.find((v) => v.id === state.activeCommentId);
  if (!vid) return;
  vid.comments = vid.comments || [];
  vid.comments.push({ author: state.profile.handle, text: txt });
  state.inbox.unshift({
    icon: "💬",
    bg: "#dbeafe",
    title: "Maoni mapya",
    desc: `${state.profile.handle}: "${txt}"`
  });
  inp.value = "";
  persistState();
  openComments(vid.id);
}

/* ============================================================================
   8. DISCOVER & DELETE VIDEO
============================================================================ */
function pickTag(tag, btn) {
  selectedTag = tag.toLowerCase();
  document.querySelectorAll(".tag-pill").forEach((p) => p.classList.remove("active"));
  btn?.classList.add("active");
  renderDiscover();
}

function makeGridTile(vid) {
  const tile = document.createElement("div");
  tile.className = "grid-tile";
  tile.onclick = async () => {
    vid.views = (Number(vid.views) || 0) + 1;
    persistState();
    switchScreen("home");
  };

  if (vid.videoUrl) {
    const vEl = document.createElement("video");
    vEl.src = vid.videoUrl;
    vEl.muted = true;
    tile.appendChild(vEl);
  } else {
    const img = document.createElement("img");
    img.src = vid.poster || "";
    img.alt = vid.caption || "";
    tile.appendChild(img);
  }

  if (vid.pinned) {
    const pin = document.createElement("span");
    pin.className = "pinned-tag";
    pin.textContent = "Pinned";
    tile.appendChild(pin);
  }

  const views = document.createElement("span");
  views.className = "views-tag";
  views.textContent = `▷ ${vid.views || vid.likes || 0}`;
  tile.appendChild(views);

  return tile;
}

async function deleteVideoById(vidId) {
  const vid = state.videos.find((v) => v.id === vidId);
  if (!vid) return;
  if (vid.videoUrl && vid.videoUrl.startsWith("blob:")) {
    URL.revokeObjectURL(vid.videoUrl);
  }
  if (vid.mediaId) {
    await idbDelete(STORE_MEDIA, vid.mediaId);
  }
  state.videos = state.videos.filter((v) => v.id !== vidId);
  state.likedIds = state.likedIds.filter((id) => id !== vidId);
  state.savedIds = state.savedIds.filter((id) => id !== vidId);
  persistState();
  renderDiscover();
  renderProfileGrid();
  showToast("Video imefutwa.");
}

function renderDiscover() {
  const q = (document.getElementById("discover-search")?.value || "").trim().toLowerCase();
  const grid = document.getElementById("discover-grid");
  if (!grid) return;
  grid.textContent = "";

  const matches = state.videos.filter((v) => {
    const hay = `${v.handle} ${v.caption} ${v.tags || ""} ${v.sound || ""}`.toLowerCase();
    return (!q || hay.includes(q)) && (!selectedTag || hay.includes(selectedTag));
  });

  if (!matches.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:24px;font-size:13.5px;">Hakuna video iliyopatikana kwa utafutaji huo.</div>`;
    return;
  }

  matches.forEach((v) => grid.appendChild(makeGridTile(v)));
}

/* ============================================================================
   9. CAMERA STUDIO + VIDEO RECORDING
============================================================================ */
function ensureCameraStatusElement() {
  const idle = document.getElementById("cam-idle-layer");
  if (!idle) return null;
  let el = document.getElementById("cam-status-msg");
  if (!el) {
    el = document.createElement("div");
    el.id = "cam-status-msg";
    el.style.cssText = "font-size:12px;color:#fcd34d;max-width:280px;min-height:16px;";
    idle.appendChild(el);
  }
  return el;
}

async function enableCamera() {
  const vEl = document.getElementById("cam-live-video");
  const idle = document.getElementById("cam-idle-layer");
  const statusEl = ensureCameraStatusElement();

  const setStatus = (msg, notify = false) => {
    if (statusEl) statusEl.textContent = msg || "";
    if (notify && msg) showToast(msg);
  };

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    setStatus("Kivinjari hiki hakiauni getUserMedia.", true);
    return;
  }

  const isLocal =
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1" ||
    location.hostname === "[::1]";
  if (!window.isSecureContext && !isLocal) {
    setStatus("Kamera inahitaji HTTPS au localhost (sio file://).", true);
    return;
  }

  try {
    stopCam();
    setStatus("Inawasha kamera...");

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: camFacing } },
        audio: true
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: camFacing } },
        audio: false
      });
    }

    camStream = stream;
    if (vEl) {
      vEl.srcObject = camStream;
      vEl.muted = true;
      vEl.style.display = "block";
      await vEl.play().catch(() => {});
    }
    if (idle) idle.style.display = "none";
    setStatus("");
  } catch (err) {
    if (vEl) vEl.style.display = "none";
    if (idle) idle.style.display = "flex";

    const code = err && err.name ? err.name : "";
    if (code === "NotAllowedError" || code === "PermissionDeniedError") {
      setStatus("Ruhusa ya kamera imekataliwa. Washa kwenye Settings.", true);
    } else if (code === "NotFoundError" || code === "DevicesNotFoundError") {
      setStatus("Hakuna kamera iliyopatikana kwenye kifaa hiki.", true);
    } else if (code === "NotReadableError" || code === "TrackStartError") {
      setStatus("Kamera inatumiwa na app nyingine.", true);
    } else {
      setStatus(`Imeshindwa kuwasha kamera (${code || "kosa"}).`, true);
    }
  }
}

function stopCam() {
  if (camStream) {
    camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
  }
}

function flipCam() {
  camFacing = camFacing === "user" ? "environment" : "user";
  enableCamera();
  showToast("Kamera imegeuzwa");
}

function cycleFilter() {
  filterIdx = (filterIdx + 1) % FILTERS.length;
  const f = FILTERS[filterIdx];
  const vEl = document.getElementById("cam-live-video");
  const idle = document.getElementById("cam-idle-layer");
  if (vEl) vEl.style.filter = f.css;
  if (idle) idle.style.filter = f.css;
  showToast(`Filter: ${f.name}`);
}

function setDur(btn, lbl) {
  document.querySelectorAll(".dur-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  showToast(`Hali: ${lbl}`);
}

function toggleRecord() {
  if (!needLogin("kurekodi video")) return;
  const ring = document.getElementById("shutter-ring");
  if (!recording) {
    if (camStream && typeof MediaRecorder !== "undefined") {
      try {
        videoChunks = [];
        videoRecorder = new MediaRecorder(camStream);
        videoRecorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) videoChunks.push(ev.data);
        };
        videoRecorder.onstop = () => {
          const blob = new Blob(videoChunks, { type: "video/webm" });
          if (recordedVideoUrl) URL.revokeObjectURL(recordedVideoUrl);
          recordedVideoBlob = blob;
          recordedVideoUrl = URL.createObjectURL(blob);
          const vEl = document.getElementById("cam-live-video");
          if (vEl) {
            vEl.srcObject = null;
            vEl.src = recordedVideoUrl;
            vEl.muted = false;
            vEl.controls = true;
            vEl.play().catch(() => {});
          }
          openPublishModal(recordedVideoUrl, "Video iliyorekodiwa kwenye Kamera");
        };
        videoRecorder.start();
      } catch {}
    }
    recording = true;
    ring?.classList.add("recording");
    showToast("Inarekodi... gusa tena kumaliza");
  } else {
    recording = false;
    ring?.classList.remove("recording");
    if (videoRecorder && videoRecorder.state !== "inactive") {
      videoRecorder.stop();
    } else {
      openPublishModal(recordedVideoUrl, "Video iliyorekodiwa kwenye Kamera");
    }
  }
}

function exitCamera() {
  recording = false;
  document.getElementById("shutter-ring")?.classList.remove("recording");
  switchScreen("home");
}

function onCamFile(e) {
  const file = e.target?.files?.[0];
  if (!file) return;
  if (!needLogin("kuweka video")) return;
  if (recordedVideoUrl) URL.revokeObjectURL(recordedVideoUrl);
  recordedVideoBlob = file;
  recordedVideoUrl = URL.createObjectURL(file);
  openPublishModal(recordedVideoUrl, `Faili: ${file.name}`);
  e.target.value = "";
}

/* ============================================================================
   10. AUDIO STUDIO (RECORD + UPLOAD + LIST)
============================================================================ */
function openSoundManager() {
  renderSoundLibrary();
  document.getElementById("backdrop-sound")?.classList.add("open");
  document.getElementById("sound-sheet")?.classList.add("open");
}

function closeSoundManager() {
  document.getElementById("sound-sheet")?.classList.remove("open");
  document.getElementById("backdrop-sound")?.classList.remove("open");
}

async function onAudioFilePicked(e) {
  const f = e.target?.files?.[0];
  if (!f) return;
  const id = "snd_up_" + Date.now();
  const title = f.name.replace(/\.[^/.]+$/, "");
  await idbPut(STORE_AUDIO, id, f);

  state.sounds.unshift({ id, title, source: "Uploaded Audio", createdAt: Date.now() });
  state.selectedSoundId = id;
  persistState();

  const tester = document.getElementById("audio-tester");
  if (tester) {
    tester.src = URL.createObjectURL(f);
    tester.style.display = "block";
  }

  syncSoundLabels();
  renderSoundLibrary();
  showToast(`Audio "${title}" imepakiwa!`);
  e.target.value = "";
}

async function toggleAudioRecord() {
  const btn = document.getElementById("audio-rec-btn");
  const st = document.getElementById("audio-rec-state");

  if (!recordingAudio) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      showToast("Kifaa hakiauni kurekodi audio; tumia 'Pakia Sauti'.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      audioRecorder = new MediaRecorder(stream);
      audioRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
      };
      audioRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunks, { type: "audio/webm" });
        const id = "snd_rec_" + Date.now();
        const title = `Sauti Niliyorekodi #${state.sounds.length + 1}`;
        await idbPut(STORE_AUDIO, id, blob);

        state.sounds.unshift({ id, title, source: "Recorded Audio", createdAt: Date.now() });
        state.selectedSoundId = id;
        persistState();

        const tester = document.getElementById("audio-tester");
        if (tester) {
          tester.src = URL.createObjectURL(blob);
          tester.style.display = "block";
        }

        syncSoundLabels();
        renderSoundLibrary();
        showToast(`"${title}" imehifadhiwa!`);
      };

      audioRecorder.start();
      recordingAudio = true;
      if (btn) btn.textContent = "■ Simamisha";
      if (st) st.textContent = "Inarekodi sauti yako...";
    } catch {
      showToast("Ruhusa ya mic haikuruhusiwa.");
    }
  } else {
    recordingAudio = false;
    if (btn) btn.textContent = "● Rekodi";
    if (st) st.textContent = "Gusa kurekodi sauti yako";
    if (audioRecorder && audioRecorder.state !== "inactive") {
      audioRecorder.stop();
    }
  }
}

function renderSoundLibrary() {
  const list = document.getElementById("sound-library-list");
  if (!list) return;
  list.textContent = "";

  if (!state.sounds.length) {
    list.innerHTML = `<div style="font-size:12.5px;color:#64748b;">Bado huna sauti. Pakia MP3/WAV au rekodi na mic hapo juu.</div>`;
    return;
  }

  state.sounds.forEach((s) => {
    const active = state.selectedSoundId === s.id;
    const row = document.createElement("div");
    row.className = "sound-track-card" + (active ? " selected" : "");

    const left = document.createElement("div");
    left.innerHTML = `<div style="font-weight:700;font-size:13px;">♪ ${escHtml(s.title)}</div><div style="font-size:11px;color:#64748b;">${escHtml(s.source)}</div>`;

    const right = document.createElement("div");
    right.style.display = "flex";
    right.style.gap = "5px";

    const playB = document.createElement("button");
    playB.type = "button";
    playB.className = "mini-btn";
    playB.style.background = "#e4e4e7";
    playB.textContent = "▶";
    playB.onclick = () => playSoundById(s.id, s.title);

    const pickB = document.createElement("button");
    pickB.type = "button";
    pickB.className = "mini-btn";
    pickB.style.background = active ? "#10b981" : "#18181b";
    pickB.style.color = "#ffffff";
    pickB.textContent = active ? "Imechaguliwa ✓" : "Tumia";
    pickB.onclick = () => {
      state.selectedSoundId = s.id;
      persistState();
      syncSoundLabels();
      renderSoundLibrary();
      showToast(`Sauti imechaguliwa: ${s.title}`);
    };

    const delB = document.createElement("button");
    delB.type = "button";
    delB.className = "mini-btn";
    delB.style.background = "#fee2e2";
    delB.style.color = "#b91c1c";
    delB.textContent = "✕";
    delB.onclick = async () => {
      if (activeAudioId === s.id) stopPlayingAudio();
      await idbDelete(STORE_AUDIO, s.id);
      state.sounds = state.sounds.filter((x) => x.id !== s.id);
      if (state.selectedSoundId === s.id) state.selectedSoundId = null;
      persistState();
      syncSoundLabels();
      renderSoundLibrary();
    };

    right.appendChild(playB);
    right.appendChild(pickB);
    right.appendChild(delB);
    row.appendChild(left);
    row.appendChild(right);
    list.appendChild(row);
  });
}

function syncSoundLabels() {
  const chosen = state.sounds.find((s) => s.id === state.selectedSoundId);
  const text = chosen ? chosen.title : "Add sound";
  const camLbl = document.getElementById("cam-sound-txt");
  const pubInfo = document.getElementById("pub-meta-info");
  const sndCnt = document.getElementById("ui-p-snd-cnt");
  if (camLbl) camLbl.textContent = text;
  if (pubInfo) {
    pubInfo.textContent = chosen ? `♪ Sauti: ${chosen.title}` : "Video mpya ya JALIA TIK";
  }
  if (sndCnt) sndCnt.textContent = String(state.sounds.length);
  updateStorySoundLabel();
}

/* ============================================================================
   11. PUBLISH VIDEO & UPLOAD PROGRESS
============================================================================ */
function setPublishProgress(percent, statusText) {
  const box = document.getElementById("pub-upload-box");
  const bar = document.getElementById("pub-upload-bar");
  const pct = document.getElementById("pub-upload-percent");
  const st = document.getElementById("pub-upload-status");
  const btn = document.getElementById("pub-submit-btn");

  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  if (box) box.style.display = "flex";
  if (bar) bar.style.width = `${clamped}%`;
  if (pct) pct.textContent = `${clamped}%`;
  if (st && statusText) st.textContent = statusText;
  if (btn) {
    btn.disabled = isPublishingVideo;
    btn.classList.toggle("uploading", isPublishingVideo);
    if (isPublishingVideo) btn.textContent = `Inapakia (${clamped}%)...`;
  }
}

function resetPublishProgressUI() {
  isPublishingVideo = false;
  const box = document.getElementById("pub-upload-box");
  const bar = document.getElementById("pub-upload-bar");
  const pct = document.getElementById("pub-upload-percent");
  const st = document.getElementById("pub-upload-status");
  const btn = document.getElementById("pub-submit-btn");

  if (box) box.style.display = "none";
  if (bar) bar.style.width = "0%";
  if (pct) pct.textContent = "0%";
  if (st) st.textContent = "Inapakia video...";
  if (btn) {
    btn.disabled = false;
    btn.classList.remove("uploading");
    btn.textContent = "Publish";
  }
}

function openPublishModal(url, info) {
  if (!needLogin("kuchapisha video")) return;
  resetPublishProgressUI();
  recordedVideoUrl = url || recordedVideoUrl;
  syncSoundLabels();
  if (info) {
    document.getElementById("pub-meta-info").textContent = info;
  }
  document.getElementById("pub-cap-input").value = "";
  document.getElementById("publish-modal")?.classList.add("open");
}

function closePublishModal() {
  if (isPublishingVideo) {
    showToast("Subiri video imalize kupakiwa kwanza.");
    return;
  }
  resetPublishProgressUI();
  document.getElementById("publish-modal")?.classList.remove("open");
}

async function publishNewVideo() {
  if (isPublishingVideo) return;
  if (!needLogin("kuchapisha video")) return;

  isPublishingVideo = true;
  setPublishProgress(15, "Inaandaa video...");

  const cap = document.getElementById("pub-cap-input")?.value.trim() || "Video mpya kwenye JALIA TIK 🇹🇿";
  const tags = document.getElementById("pub-tag-input")?.value.trim() || "#JaliaTik #Tanzania";
  const chosen = state.sounds.find((s) => s.id === state.selectedSoundId);
  const palette = [
    ["#f59e0b", "#b45309"],
    ["#0d9488", "#115e59"],
    ["#7c3aed", "#4c1d95"],
    ["#ff2d55", "#9f1239"]
  ];
  const pair = palette[state.videos.length % palette.length];
  const mediaId = recordedVideoBlob ? "vidm_" + Date.now() : null;

  try {
    if (mediaId && recordedVideoBlob) {
      setPublishProgress(45, "Inahifadhi faili la video...");
      await idbPut(STORE_MEDIA, mediaId, recordedVideoBlob);
    }

    setPublishProgress(78, "Inasasisha feed na wasifu...");
    state.videos.unshift({
      id: "vid_" + Date.now(),
      handle: state.profile.handle,
      soundId: chosen ? chosen.id : null,
      sound: chosen ? chosen.title : "JALIA Original Sound",
      caption: cap,
      tags,
      views: 1,
      likes: 0,
      pinned: false,
      createdAt: Date.now(),
      mediaId,
      videoUrl: recordedVideoUrl,
      poster: svgPoster("JALIA TIK", pair[0], pair[1]),
      comments: []
    });

    state.profile.coins = (Number(state.profile.coins) || 0) + 15;
    state.inbox.unshift({
      icon: "🎬",
      bg: "#fef3c7",
      title: "Video imechapishwa (+15 Coins)",
      desc: `${state.profile.handle} ameweka: "${cap}"`
    });

    recordedVideoUrl = null;
    recordedVideoBlob = null;
    persistState();

    setPublishProgress(100, "Imepakiwa kikamilifu!");
    await new Promise((r) => setTimeout(r, 350));

    isPublishingVideo = false;
    resetPublishProgressUI();
    document.getElementById("publish-modal")?.classList.remove("open");
    showToast("Video imechapishwa! (+15 Coins)");
    switchScreen("home");
  } catch (err) {
    console.warn("Publish error:", err);
    isPublishingVideo = false;
    resetPublishProgressUI();
    showToast("Imeshindwa kupakia video. Jaribu tena.");
  }
}

/* ============================================================================
   12. INBOX, DM, WALLET & DATA BACKUP
============================================================================ */
function renderInbox() {
  const list = document.getElementById("inbox-list");
  if (!list) return;
  list.textContent = "";

  const summaryCard = document.createElement("div");
  summaryCard.className = "inbox-card";
  summaryCard.innerHTML = `
    <div class="inbox-left">
      <span class="inbox-icon-box" style="background:#fef3c7;">♪</span>
      <div>
        <div style="font-weight:700;font-size:14.5px;color:#1e1b4b;">Sauti, Stories &amp; Wallet</div>
        <div style="font-size:12px;color:#4b5563;margin-top:2px;">Sauti: ${state.sounds.length} • Stories: ${state.stories.length} • Coins: ${state.profile.coins || 0}</div>
      </div>
    </div>
    <button type="button" class="dm-btn" onclick="openSoundManager()">Sauti</button>
  `;
  list.appendChild(summaryCard);

  if (!state.inbox.length) {
    const empty = document.createElement("div");
    empty.style.cssText = "text-align:center;color:#4f46e5;padding:20px;font-weight:600;";
    empty.textContent = "Bado huna taarifa nyingine mpya.";
    list.appendChild(empty);
    return;
  }

  state.inbox.forEach((item) => {
    const card = document.createElement("div");
    card.className = "inbox-card";
    card.innerHTML = `
      <div class="inbox-left">
        <span class="inbox-icon-box" style="background:${escHtml(item.bg || "#e0e7ff")};">${escHtml(item.icon || "🔔")}</span>
        <div>
          <div style="font-weight:700;font-size:14.5px;color:#1e1b4b;">${escHtml(item.title)}</div>
          <div style="font-size:12.5px;color:#4b5563;margin-top:2px;">${escHtml(item.desc)}</div>
        </div>
      </div>
      <button type="button" class="dm-btn" onclick="openDmSheet()">Chat</button>
    `;
    list.appendChild(card);
  });
}

function clearInboxItems() {
  state.inbox = [];
  persistState();
  renderInbox();
  showToast("Taarifa zimefutwa.");
}

function openDmSheet() {
  if (!needLogin("kutuma ujumbe")) return;
  renderDmMessages();
  document.getElementById("backdrop-dm")?.classList.add("open");
  document.getElementById("dm-sheet")?.classList.add("open");
}

function closeDmSheet() {
  document.getElementById("dm-sheet")?.classList.remove("open");
  document.getElementById("backdrop-dm")?.classList.remove("open");
}

function renderDmMessages() {
  const box = document.getElementById("dm-list");
  if (!box) return;
  box.textContent = "";
  state.dms.forEach((m) => {
    const b = document.createElement("div");
    b.className = "msg-bubble" + (m.fromMe ? " me" : "");
    b.textContent = m.text;
    box.appendChild(b);
  });
}

function sendDmMessage(e) {
  e.preventDefault();
  if (!needLogin("kutuma ujumbe")) return;
  const inp = document.getElementById("dm-input");
  const txt = inp?.value.trim();
  if (!txt) return;
  state.dms.push({ fromMe: true, text: txt });
  inp.value = "";
  persistState();
  renderDmMessages();
}

function exportAppBackup() {
  try {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jalia-tik-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup ya data imepakuliwa.");
  } catch {
    showToast("Imeshindwa kupakua backup.");
  }
}

function resetAllAppData() {
  stopPlayingAudio();
  localStorage.removeItem(DB_KEY);
  localStorage.removeItem(LEGACY_DB_KEY);
  state = freshState();
  persistState();
  renderStoriesStrip();
  renderFeed();
  renderDiscover();
  renderInbox();
  renderProfile();
  showToast("Data zote zimerejeshwa upya.");
}

/* ============================================================================
   13. PROFILE, AVATAR & AUTH
============================================================================ */
function applyAvatarVisual(avatarEl, nameOrHandle) {
  if (!avatarEl) return;
  if (state.profile.avatarDataUrl) {
    avatarEl.innerHTML = `<img src="${escHtml(state.profile.avatarDataUrl)}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
  } else {
    avatarEl.textContent = ((nameOrHandle || "T").trim()[0] || "T").toUpperCase();
  }
}

function renderProfile() {
  const guest = document.getElementById("guest-view");
  const logged = document.getElementById("logged-view");
  const authTxt = document.getElementById("drawer-auth-txt");
  if (authTxt) authTxt.textContent = state.isLoggedIn ? "Log out" : "Log in";

  if (!state.isLoggedIn) {
    if (guest) guest.style.display = "flex";
    if (logged) logged.style.display = "none";
    return;
  }

  if (guest) guest.style.display = "none";
  if (logged) logged.style.display = "flex";

  document.getElementById("ui-p-name").textContent = state.profile.name;
  document.getElementById("ui-p-handle").textContent = state.profile.handle;
  document.getElementById("ui-p-bio").textContent = state.profile.bio;
  document.getElementById("ui-p-following").textContent = String(state.profile.following);
  document.getElementById("ui-p-followers").textContent = String(state.profile.followers);
  document.getElementById("ui-p-likes").textContent = Number(state.profile.likes || 0).toLocaleString();
  document.getElementById("ui-p-snd-cnt").textContent = String(state.sounds.length);
  applyAvatarVisual(document.getElementById("ui-p-avatar"), state.profile.name);

  renderProfileGrid();
}

function setPTab(tab) {
  state.profileTab = tab;
  document.querySelectorAll(".p-tab").forEach((t) => t.classList.remove("active"));
  if (tab === "videos") document.getElementById("tab-v")?.classList.add("active");
  if (tab === "saved") document.getElementById("tab-s")?.classList.add("active");
  if (tab === "liked") document.getElementById("tab-l")?.classList.add("active");
  renderProfileGrid();
}

function renderProfileGrid() {
  const grid = document.getElementById("profile-grid");
  const empty = document.getElementById("profile-empty");
  if (!grid || !empty) return;
  grid.textContent = "";

  let list = [];
  if (state.profileTab === "videos") {
    list = state.videos.filter((v) => v.handle === state.profile.handle || v.pinned);
  } else if (state.profileTab === "saved") {
    list = state.videos.filter((v) => state.savedIds.includes(v.id));
  } else if (state.profileTab === "liked") {
    list = state.videos.filter((v) => state.likedIds.includes(v.id));
  }

  if (!list.length) {
    empty.style.display = "block";
  } else {
    empty.style.display = "none";
    list.forEach((v) => {
      const tile = makeGridTile(v);
      if (v.handle === state.profile.handle && !v.pinned) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.textContent = "✕";
        delBtn.title = "Futa video";
        delBtn.style.cssText =
          "position:absolute;top:6px;right:6px;z-index:3;width:24px;height:24px;border-radius:50%;border:none;background:rgba(185,28,28,0.9);color:#fff;font-size:12px;font-weight:800;cursor:pointer;";
        delBtn.onclick = (e) => {
          e.stopPropagation();
          deleteVideoById(v.id);
        };
        tile.appendChild(delBtn);
      }
      grid.appendChild(tile);
    });
  }
}

function openMenu() {
  document.getElementById("drawer-heading").textContent = "Menu";
  document.getElementById("drawer-home-list").style.display = "block";
  document.getElementById("drawer-settings-list").style.display = "none";
  document.getElementById("backdrop-main")?.classList.add("open");
  document.getElementById("menu-drawer")?.classList.add("open");
}

function openSettingsList() {
  document.getElementById("drawer-heading").textContent = "Settings and privacy";
  document.getElementById("drawer-home-list").style.display = "none";
  document.getElementById("drawer-settings-list").style.display = "block";
}

function closeMenu() {
  document.getElementById("menu-drawer")?.classList.remove("open");
  document.getElementById("backdrop-main")?.classList.remove("open");
}

function toggleAuthFromDrawer() {
  closeMenu();
  if (state.isLoggedIn) {
    state.isLoggedIn = false;
    persistState();
    renderProfile();
    renderFeed();
    showToast("Umetoka kwenye akaunti.");
  } else {
    openAuth("login");
  }
}

function openAuth(mode) {
  state.authMode = mode === "register" ? "register" : "login";
  const reg = state.authMode === "register";
  document.getElementById("auth-heading").textContent = reg ? "Jisajili JALIA TIK" : "Log in to JALIA TIK";
  document.getElementById("login-form").style.display = reg ? "none" : "flex";
  document.getElementById("reg-form").style.display = reg ? "flex" : "none";
  document.getElementById("auth-mode-toggle").textContent = reg ? "Una akaunti? Log in" : "Huna akaunti? Jisajili";
  document.getElementById("l-err").textContent = "";
  document.getElementById("r-err").textContent = "";
  document.getElementById("auth-modal")?.classList.add("open");
}

function closeAuth() {
  document.getElementById("auth-modal")?.classList.remove("open");
}

function flipAuthMode() {
  openAuth(state.authMode === "login" ? "register" : "login");
}

function doLogin(e) {
  e.preventDefault();
  const u = document.getElementById("l-user")?.value.trim();
  const p = document.getElementById("l-pass")?.value || "";
  if (!u || p.length < 4) {
    document.getElementById("l-err").textContent = "Weka taarifa sahihi za kuingia.";
    return;
  }
  state.isLoggedIn = true;
  state.profile.handle = "@" + u.replace(/^@+/, "");
  persistState();
  closeAuth();
  renderProfile();
  renderFeed();
  showToast(`Karibu ${state.profile.handle}`);
}

function doRegister(e) {
  e.preventDefault();
  const name = document.getElementById("r-name")?.value.trim();
  const handle = document.getElementById("r-handle")?.value.trim().replace(/^@+/, "");
  const pass = document.getElementById("r-pass")?.value || "";
  if (!name || !handle || pass.length < 6) {
    document.getElementById("r-err").textContent = "Jaza taarifa zote na nenosiri la angalau herufi 6.";
    return;
  }
  state.isLoggedIn = true;
  state.profile.name = name;
  state.profile.handle = "@" + handle;
  persistState();
  closeAuth();
  renderProfile();
  renderFeed();
  showToast("Akaunti imefunguliwa!");
}

function ensureAvatarPickerInEditModal() {
  const box = document.querySelector("#edit-modal .modal-box");
  const saveBtn = document.querySelector("#edit-modal .btn-coral");
  if (!box || !saveBtn || document.getElementById("ed-avatar-file")) return;

  const lbl = document.createElement("label");
  lbl.htmlFor = "ed-avatar-file";
  lbl.style.cssText =
    "border:1.5px dashed #7c3aed;background:#f5f3ff;color:#4c1d95;padding:9px;border-radius:8px;text-align:center;font-weight:700;font-size:12.5px;cursor:pointer;";
  lbl.textContent = "🖼️ Chagua Picha ya Wasifu (Avatar)";

  const inp = document.createElement("input");
  inp.type = "file";
  inp.id = "ed-avatar-file";
  inp.accept = "image/*";
  inp.style.display = "none";
  inp.onchange = (e) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.profile.avatarDataUrl = typeof reader.result === "string" ? reader.result : "";
      showToast("Picha ya wasifu imechaguliwa.");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  box.insertBefore(lbl, saveBtn);
  box.insertBefore(inp, saveBtn);
}

function openEditProfile() {
  if (!needLogin("kuhariri wasifu")) return;
  ensureAvatarPickerInEditModal();
  document.getElementById("ed-name").value = state.profile.name;
  document.getElementById("ed-handle").value = state.profile.handle.replace(/^@+/, "");
  document.getElementById("ed-bio").value = state.profile.bio;
  document.getElementById("edit-modal")?.classList.add("open");
}

function closeEditProfile() {
  document.getElementById("edit-modal")?.classList.remove("open");
}

function saveProfile() {
  const n = document.getElementById("ed-name")?.value.trim();
  const h = document.getElementById("ed-handle")?.value.trim().replace(/^@+/, "");
  const b = document.getElementById("ed-bio")?.value.trim();
  if (n) state.profile.name = n;
  if (h) state.profile.handle = "@" + h;
  if (b !== undefined) state.profile.bio = b;
  persistState();
  closeEditProfile();
  renderProfile();
  renderFeed();
  showToast("Wasifu umehifadhiwa.");
}

function shareMyProfile() {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(window.location.href).catch(() => {});
  }
  showToast(`Wasifu wa ${state.profile.handle} uko tayari kushirikishwa.`);
}

/* ============================================================================
   14. INITIALIZATION
============================================================================ */
window.addEventListener("DOMContentLoaded", () => {
  ensureCameraStatusElement();
  syncSoundLabels();
    syncVideosFromServer();

  renderStoriesStrip();
  renderFeed();
  renderDiscover();
  renderInbox();
  renderProfile();
});
