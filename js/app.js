(() => {
  "use strict";

  const MUTE_KEY = "ccc_mute";

  const state = {
    cards: [],
    query: "",
    dupesOnly: false,
    open: false,
    groupIndex: 0,
    copyIndex: 0,
    lastActive: null,
    muted: false,
  };

  const els = {
    grid: document.getElementById("grid"),
    empty: document.getElementById("empty"),
    search: document.getElementById("search"),
    dupesBtn: document.getElementById("dupes-btn"),
    muteBtn: document.getElementById("mute-btn"),
    viewerMuteBtn: document.getElementById("viewer-mute-btn"),
    speakBtn: document.getElementById("speak-btn"),
    viewer: document.getElementById("viewer"),
    stage: document.getElementById("stage"),
    imgWrap: document.getElementById("img-wrap"),
    img: document.getElementById("viewer-img"),
    hotspots: document.getElementById("hotspots"),
    name: document.getElementById("viewer-name"),
    copies: document.getElementById("viewer-copies"),
    closeBtn: document.getElementById("close-btn"),
    prevBtn: document.getElementById("prev-btn"),
    nextBtn: document.getElementById("next-btn"),
  };

  const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

  let currentAudio = null;
  let flashTimer = 0;

  function stopSpeech() {
    if (currentAudio) {
      try {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch {
        /* ignore */
      }
      currentAudio = null;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  function pickVoice() {
    if (!window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    const en = voices.filter((v) => /^en\b/i.test(v.lang));
    return (
      en.find((v) => /samantha|google us english|siri|karen|moira|daniel/i.test(v.name)) ||
      en.find((v) => v.localService) ||
      en[0] ||
      null
    );
  }

  function speakTTS(text, rate) {
    if (!window.speechSynthesis || !text) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = rate == null ? 1 : rate;
    utter.pitch = 1;
    const voice = pickVoice();
    if (voice) utter.voice = voice;
    window.speechSynthesis.speak(utter);
  }

  function speakName(group, { force = false } = {}) {
    if (!group) return;
    if (state.muted && !force) return;
    if (force && state.muted) setMuted(false);
    stopSpeech();
    const clip = group.audio;
    if (clip) {
      const audio = new Audio(clip);
      currentAudio = audio;
      const play = audio.play();
      if (play && typeof play.catch === "function") {
        play.catch(() => {
          if (currentAudio === audio) speakTTS(group.speak || group.name, 1);
        });
      }
      return;
    }
    speakTTS(group.speak || group.name, 1);
  }

  function speakMove(name, { force = false } = {}) {
    if (!name) return;
    if (state.muted && !force) return;
    if (force && state.muted) setMuted(false);
    stopSpeech();
    speakTTS(name, 0.95);
  }

  function setMuted(muted) {
    state.muted = !!muted;
    try {
      localStorage.setItem(MUTE_KEY, state.muted ? "1" : "0");
    } catch {
      /* ignore */
    }
    [els.muteBtn, els.viewerMuteBtn].forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle("is-muted", state.muted);
      btn.setAttribute("aria-pressed", state.muted ? "true" : "false");
      btn.setAttribute("aria-label", state.muted ? "Unmute names" : "Mute names");
      btn.setAttribute("title", state.muted ? "Unmute names" : "Mute names");
    });
    if (state.muted) stopSpeech();
  }

  function visibleCards() {
    const q = state.query.trim().toLowerCase();
    const nq = normalize(state.query);
    return state.cards.filter((card) => {
      if (state.dupesOnly && card.copies.length < 2) return false;
      if (!q) return true;
      return (
        card.name.toLowerCase().includes(q) ||
        card.slug.includes(q) ||
        normalize(card.name).includes(nq) ||
        (card.speak && card.speak.toLowerCase().includes(q))
      );
    });
  }

  function renderGrid() {
    const cards = visibleCards();
    els.grid.replaceChildren();
    els.empty.hidden = cards.length > 0;
    const frag = document.createDocumentFragment();
    cards.forEach((card, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tile";
      btn.dataset.slug = card.slug;
      const copy = card.copies[0];
      const art = document.createElement("span");
      art.className = "tile-art";
      const img = document.createElement("img");
      img.src = copy.thumb;
      img.alt = card.name;
      img.loading = "lazy";
      img.decoding = "async";
      if (copy.thumbW && copy.thumbH) {
        img.width = copy.thumbW;
        img.height = copy.thumbH;
      }
      art.appendChild(img);
      if (card.copies.length > 1) {
        const badge = document.createElement("span");
        badge.className = "badge";
        badge.textContent = "x" + card.copies.length;
        art.appendChild(badge);
      }
      const name = document.createElement("span");
      name.className = "tile-name";
      name.textContent = card.name;
      btn.append(art, name);
      btn.addEventListener("click", () => openViewer(index, 0, btn));
      frag.appendChild(btn);
    });
    els.grid.appendChild(frag);
  }

  function current() {
    const cards = visibleCards();
    const group = cards[state.groupIndex];
    if (!group) return null;
    const copy = group.copies[state.copyIndex] || group.copies[0];
    return { cards, group, copy };
  }

  function preloadNeighbors() {
    const now = current();
    if (!now) return;
    const urls = [];
    const prev = step(-1, now);
    const next = step(1, now);
    if (prev) {
      urls.push(prev.copy.full, prev.copy.thumb);
      if (prev.group.audio) urls.push(prev.group.audio);
    }
    if (next) {
      urls.push(next.copy.full, next.copy.thumb);
      if (next.group.audio) urls.push(next.group.audio);
    }
    now.group.copies.forEach((c) => urls.push(c.full));
    urls.forEach((src) => {
      if (!src) return;
      if (/\.mp3($|\?)/i.test(src)) {
        const a = new Audio();
        a.preload = "auto";
        a.src = src;
      } else {
        const im = new Image();
        im.src = src;
      }
    });
  }

  function step(dir, now) {
    const base = now || current();
    if (!base) return null;
    let g = base.groupIndex ?? state.groupIndex;
    let c = base.copyIndex ?? state.copyIndex;
    const cards = base.cards;
    if (!cards.length) return null;
    if (dir > 0) {
      if (c + 1 < cards[g].copies.length) c += 1;
      else {
        g = (g + 1) % cards.length;
        c = 0;
      }
    } else if (c > 0) c -= 1;
    else {
      g = (g - 1 + cards.length) % cards.length;
      c = cards[g].copies.length - 1;
    }
    return { cards, groupIndex: g, copyIndex: c, group: cards[g], copy: cards[g].copies[c] };
  }

  function inBox(x, y, box) {
    if (!box || box.length < 4) return false;
    const [bx, by, bw, bh] = box;
    return x >= bx && y >= by && x <= bx + bw && y <= by + bh;
  }

  function hitHotspot(clientX, clientY) {
    const wrap = els.imgWrap;
    if (!wrap) return null;
    const r = wrap.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    const x = ((clientX - r.left) / r.width) * 100;
    const y = ((clientY - r.top) / r.height) * 100;
    if (x < 0 || y < 0 || x > 100 || y > 100) return null;
    const now = current();
    if (!now) return null;
    const copy = now.copy;
    const moves = copy.moves || [];
    for (let i = moves.length - 1; i >= 0; i--) {
      if (inBox(x, y, moves[i].box)) {
        return { type: "move", name: moves[i].name, kind: moves[i].kind, box: moves[i].box };
      }
    }
    if (inBox(x, y, copy.name_box)) {
      return { type: "name", name: now.group.speak || now.group.name, box: copy.name_box };
    }
    return null;
  }

  function flashBox(box) {
    if (!els.hotspots || !box) return;
    [...els.hotspots.querySelectorAll(".hotspot")].forEach((el) => el.classList.remove("flash"));
    const btn = [...els.hotspots.children].find((el) => el.dataset.box === box.join(","));
    if (btn) {
      btn.classList.add("flash");
      if (flashTimer) window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => btn.classList.remove("flash"), 450);
    }
  }

  function activateHotspot(hit, { force = true } = {}) {
    if (!hit) return;
    flashBox(hit.box);
    if (hit.type === "name") {
      const now = current();
      if (now) speakName(now.group, { force });
    } else {
      speakMove(hit.name, { force });
    }
  }

  function layoutImage() {
    const img = els.img;
    const wrap = els.imgWrap;
    const stage = els.stage;
    if (!img || !wrap || !stage || !state.open) return;
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    if (!nw || !nh) return;
    const style = window.getComputedStyle(stage);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const sw = Math.max(0, stage.clientWidth - padX);
    const sh = Math.max(0, stage.clientHeight - padY);
    if (sw < 2 || sh < 2) return;
    const scale = Math.min(sw / nw, sh / nh);
    wrap.style.width = Math.round(nw * scale) + "px";
    wrap.style.height = Math.round(nh * scale) + "px";
  }

  function buildHotspots() {
    if (!els.hotspots) return;
    els.hotspots.replaceChildren();
    const now = current();
    if (!now) return;
    const copy = now.copy;
    const frag = document.createDocumentFragment();
    const add = (box, label, kind) => {
      if (!box) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hotspot";
      btn.style.left = box[0] + "%";
      btn.style.top = box[1] + "%";
      btn.style.width = box[2] + "%";
      btn.style.height = box[3] + "%";
      btn.dataset.box = box.join(",");
      btn.dataset.kind = kind;
      btn.setAttribute("aria-label", label);
      frag.appendChild(btn);
    };
    if (copy.name_box) add(copy.name_box, now.group.name, "name");
    (copy.moves || []).forEach((m) => add(m.box, m.name, m.kind || "move"));
    els.hotspots.appendChild(frag);
  }

  function showCurrent() {
    const now = current();
    if (!now) return;
    const { group, copy } = now;
    const onReady = () => {
      layoutImage();
      buildHotspots();
    };
    if (els.img.src && els.img.src.endsWith(copy.full.replace(/^\.\//, "")) && els.img.complete && els.img.naturalWidth) {
      els.img.alt = group.name;
    } else {
      els.img.onload = onReady;
    }
    els.img.src = copy.full;
    els.img.alt = group.name;
    els.name.textContent = group.name;
    const n = group.copies.length;
    if (n > 1) {
      els.copies.hidden = false;
      els.copies.replaceChildren();
      const label = document.createElement("span");
      label.className = "copy-label";
      label.textContent = "x" + n;
      els.copies.appendChild(label);
      group.copies.forEach((_, i) => {
        const dot = document.createElement("span");
        dot.className = "dot" + (i === state.copyIndex ? " on" : "");
        els.copies.appendChild(dot);
      });
    } else {
      els.copies.hidden = true;
      els.copies.replaceChildren();
    }
    resetDrag(0, 0, false);
    if (els.img.complete && els.img.naturalWidth) onReady();
    preloadNeighbors();
  }

  function openViewer(groupIndex, copyIndex, fromEl) {
    state.lastActive = fromEl || document.activeElement;
    state.groupIndex = groupIndex;
    state.copyIndex = copyIndex;
    state.open = true;
    els.viewer.hidden = false;
    document.body.classList.add("locked");
    showCurrent();
    els.closeBtn.focus();
  }

  function closeViewer() {
    if (!state.open) return;
    state.open = false;
    els.viewer.hidden = true;
    document.body.classList.remove("locked");
    resetDrag(0, 0, false);
    stopSpeech();
    if (state.lastActive && typeof state.lastActive.focus === "function") {
      state.lastActive.focus();
    }
  }

  function go(dir) {
    const next = step(dir);
    if (!next) return;
    state.groupIndex = next.groupIndex;
    state.copyIndex = next.copyIndex;
    showCurrent();
  }

  let drag = null;

  function resetDrag(x, y, animate) {
    const el = els.imgWrap || els.img;
    el.style.transition = animate ? "transform 180ms ease, opacity 180ms ease" : "none";
    el.style.transform = `translate(${x}px, ${y}px)`;
    el.style.opacity = y > 0 ? String(Math.max(0.35, 1 - y / 420)) : "1";
    els.viewer.style.background = y > 0
      ? `rgba(20, 12, 12, ${Math.max(0.45, 1 - y / 900)})`
      : "#140c0c";
  }

  function onPointerDown(e) {
    if (!state.open) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest(".viewer-meta, .close-btn, .viewer-mute-btn, .speak-btn, .meta-nav")) return;
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      dx: 0,
      dy: 0,
      t: Date.now(),
      axis: null,
    };
    els.stage.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dx = e.clientX - drag.x;
    drag.dy = e.clientY - drag.y;
    if (!drag.axis) {
      const ax = Math.abs(drag.dx);
      const ay = Math.abs(drag.dy);
      if (ax < 8 && ay < 8) return;
      drag.axis = ay > ax * 1.1 ? "y" : "x";
    }
    if (drag.axis === "x") resetDrag(drag.dx, 0, false);
    else if (drag.dy > 0) resetDrag(0, drag.dy, false);
    else resetDrag(0, drag.dy * 0.25, false);
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const { dx, dy, axis, t, x, y } = drag;
    const dt = Math.max(16, Date.now() - t);
    const vx = dx / dt;
    const vy = dy / dt;
    drag = null;
    const goH = axis === "x" && (Math.abs(dx) > 56 || Math.abs(vx) > 0.45);
    const closeV = axis === "y" && dy > 80 && vy >= 0;
    if (goH) {
      const dir = dx < 0 ? 1 : -1;
      resetDrag(dir * -window.innerWidth, 0, true);
      window.setTimeout(() => {
        go(dir);
      }, 160);
      return;
    }
    if (closeV) {
      resetDrag(0, window.innerHeight, true);
      window.setTimeout(closeViewer, 160);
      return;
    }
    resetDrag(0, 0, true);
    // A still (or nearly still) pointer up is a tap, not a swipe.
    if (!axis && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      const hit = hitHotspot(x, y);
      if (hit) activateHotspot(hit, { force: true });
    }
  }

  function onKey(e) {
    if (e.target === els.search && e.key !== "Escape") return;
    if (!state.open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeViewer();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    }
  }

  function bind() {
    els.search.addEventListener("input", () => {
      state.query = els.search.value;
      if (state.open) closeViewer();
      renderGrid();
    });
    els.dupesBtn.addEventListener("click", () => {
      state.dupesOnly = !state.dupesOnly;
      els.dupesBtn.setAttribute("aria-pressed", state.dupesOnly ? "true" : "false");
      if (state.open) closeViewer();
      renderGrid();
    });
    [els.muteBtn, els.viewerMuteBtn].forEach((btn) => {
      if (btn) btn.addEventListener("click", () => setMuted(!state.muted));
    });
    if (els.speakBtn) {
      els.speakBtn.addEventListener("click", () => {
        const now = current();
        if (now) speakName(now.group, { force: true });
      });
    }
    els.closeBtn.addEventListener("click", closeViewer);
    els.prevBtn.addEventListener("click", () => go(-1));
    els.nextBtn.addEventListener("click", () => go(1));
    els.stage.addEventListener("pointerdown", onPointerDown);
    els.stage.addEventListener("pointermove", onPointerMove);
    els.stage.addEventListener("pointerup", onPointerUp);
    els.stage.addEventListener("pointercancel", onPointerUp);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", () => {
      if (state.open) layoutImage();
    });
    if (window.ResizeObserver && els.stage) {
      new ResizeObserver(() => {
        if (state.open) layoutImage();
      }).observe(els.stage);
    }
  }

  function registerSw() {
    if (!("serviceWorker" in navigator)) return;
    const isSafe =
      location.protocol === "https:" ||
      location.hostname === "localhost" ||
      location.hostname === "127.0.0.1";
    if (!isSafe) return;
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  async function boot() {
    try {
      state.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      state.muted = false;
    }
    setMuted(state.muted);
    bind();
    const res = await fetch("cards.json");
    if (!res.ok) throw new Error("Could not load cards.json");
    const data = await res.json();
    state.cards = data.cards || [];
    renderGrid();
    registerSw();
  }

  boot().catch((err) => {
    console.error(err);
    els.empty.hidden = false;
  });
})();
