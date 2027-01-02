'use strict';

(() => {
  const Engine = globalThis.LastTrainEngine;
  const AudioFx = globalThis.LastTrainAudio;
  const el = id => document.getElementById(id);

  const STORAGE = {
    lang: 'last-train.language',
    theme: 'last-train.theme',
    muted: 'last-train.muted',
    best: 'last-train.best'
  };

  const language = el('language');
  const dialog = document.querySelector('dialog');
  const toast = el('toast');
  let toastTimer = 0;

  function showToast(message, durationMs = 1800) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = String(message ?? '');
    if (typeof toast.showPopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      try { toast.showPopover(); } catch {}
    }
    toast.classList.add('show');
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      if (typeof toast.hidePopover === 'function') {
        try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      }
    }, durationMs);
  }

  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { choice ||= matchLanguage(localStorage.getItem(STORAGE.lang)); } catch {}
  el('version').textContent = RELEASE;
  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    language.add(new Option(text.name, code));
  }

  function currentT() {
    const code = choice || detectLanguage(navigator.languages, navigator.language);
    return { code, t: messages[code] || messages.en };
  }
  function readStore(key, fallback = '') {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; }
  }
  function writeStore(key, val) { try { localStorage.setItem(key, String(val)); } catch {} }

  let theme = readStore(STORAGE.theme, 'geo') === 'lcd' ? 'lcd' : 'geo';
  let muted = readStore(STORAGE.muted, '0') === '1';
  AudioFx.setMuted(muted);

  function getBest() { return parseInt(readStore(STORAGE.best, '0'), 10) || 0; }
  function saveBest(score) {
    if (score > getBest()) { writeStore(STORAGE.best, score); return true; }
    return false;
  }

  let state = Engine.createInitialState();
  let isNewBest = false;

  globalThis.webAppCanReload = () => state.status === 'summary' || state.pos < 10;

  function applyTheme() {
    document.body.dataset.theme = theme;
    el('themeToggle').textContent = theme === 'lcd' ? 'LCD' : 'GEO';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'lcd' ? '#d9dfc9' : '#f5f3ec');
  }
  function applyMuteUI() {
    el('muteBtn').setAttribute('aria-pressed', String(muted));
    el('iconSoundOn').hidden = muted;
    el('iconSoundOff').hidden = !muted;
  }

  const notchBtns = [
    el('btnB3'), el('btnB2'), el('btnB1'), el('btnN0'), el('btnP1'), el('btnP2'), el('btnP3')
  ];

  function renderStopLog() {
    const listEl = el('stopList');
    const emptyEl = el('stopEmpty');
    listEl.textContent = '';
    emptyEl.hidden = state.results.length > 0;
    for (const r of state.results) {
      const li = document.createElement('li');
      const left = document.createElement('span');
      left.textContent = `#${r.station} · ${r.grade}`;
      const right = document.createElement('strong');
      right.className = 'num';
      right.dir = 'ltr';
      const sign = r.errorM > 0 ? '+' : '';
      right.textContent = `${sign}${r.errorM.toFixed(1)}m (${r.score})`;
      li.append(left, right);
      listEl.append(li);
    }
  }

  function syncUI() {
    const remain = state.targetDist - state.pos;
    const kmh = Math.round(state.speed * 3.6);
    const best = Math.max(state.totalScore, getBest());

    el('stationVal').textContent = `${state.stationIdx + 1} / ${Engine.STATIONS.length}`;
    el('bestVal').textContent = String(best);
    el('remainVal').textContent = `${remain >= 0 ? '' : '+'}${Math.abs(remain).toFixed(1)}m`;
    el('speedVal').textContent = `${kmh} km/h`;
    const slopePct = Math.round(state.slope * 10);
    el('slopeVal').textContent = slopePct === 0 ? '0%' : `${slopePct > 0 ? '+' : ''}${slopePct}%`;

    el('mStationVal').textContent = `${state.stationIdx + 1}/${Engine.STATIONS.length}`;
    el('mRemainVal').textContent = `${Math.round(remain)}m`;
    el('mSpeedVal').textContent = `${kmh} km/h`;

    for (const btn of notchBtns) {
      const n = Number(btn.dataset.notch);
      btn.classList.toggle('active', state.notch === n);
      btn.setAttribute('aria-pressed', String(state.notch === n));
      btn.disabled = state.status !== 'playing';
    }

    el('stageOverlay').hidden = state.status === 'playing';
    el('panelStation').hidden = state.status !== 'stationResult';
    el('panelSummary').hidden = state.status !== 'summary';

    if (state.status === 'stationResult' && state.results.length) {
      const last = state.results[state.results.length - 1];
      el('stopGradeBadge').textContent = last.grade;
      el('stopErrorVal').textContent = `${last.errorM > 0 ? '+' : ''}${last.errorM.toFixed(1)}m`;
      el('stopScoreVal').textContent = String(last.score);
    }
    if (state.status === 'summary') {
      el('newBestBadge').hidden = !isNewBest;
      el('totalScoreVal').textContent = String(state.totalScore);
      el('totalErrVal').textContent = `${state.totalAbsError.toFixed(1)}m`;
    }
    renderStopLog();
  }

  function translate() {
    const { code, t } = currentT();
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle || 'Last Train';
    language.options[0].textContent = t.auto;
    language.value = choice || 'auto';
    for (const id of ['language', 'help', 'close']) {
      if (el(id) && t[id]) el(id).setAttribute('aria-label', t[id]);
    }
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key] !== undefined) node.textContent = t[key];
    }
    const moreApps = el('moreApps');
    if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'last-train', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    syncUI();
  }

  language.onchange = () => {
    choice = matchLanguage(language.value);
    try {
      if (choice) localStorage.setItem(STORAGE.lang, choice);
      else localStorage.removeItem(STORAGE.lang);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!choice) translate(); });

  function selectNotch(n) {
    if (Engine.setNotch(state, n)) {
      AudioFx.notch(state.notch);
      syncUI();
    }
  }

  function resetLine() {
    isNewBest = false;
    state = Engine.createInitialState();
    syncUI();
  }

  async function handleShare() {
    const { t } = currentT();
    let url = '';
    if (/^https?:$/.test(location.protocol)) {
      url = new URL(location.origin + location.pathname).toString();
    }
    const title = t.appTitle || 'Last Train';
    const text = `${title} — ${state.totalScore} (${t.totalErr}: ${state.totalAbsError.toFixed(1)}m)`;
    const summary = url ? `${text}\n${url}` : text;
    if (typeof navigator.share === 'function') {
      try { await navigator.share(url ? { title, text, url } : { title, text }); return; } catch (err) { if (err?.name === 'AbortError') return; }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(summary); showToast(t.shareCopied); return; } catch {}
    }
    try {
      const area = document.createElement('textarea');
      area.value = summary;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      showToast(ok ? t.shareCopied : t.shareFailed);
    } catch { showToast(t.shareFailed); }
  }

  for (const btn of notchBtns) {
    btn.onclick = () => selectNotch(Number(btn.dataset.notch));
  }

  el('help').onclick = () => dialog.showModal();
  el('themeToggle').onclick = () => { theme = theme === 'geo' ? 'lcd' : 'geo'; writeStore(STORAGE.theme, theme); applyTheme(); };
  el('muteBtn').onclick = () => { muted = !muted; AudioFx.setMuted(muted); writeStore(STORAGE.muted, muted ? '1' : '0'); applyMuteUI(); };
  el('nextStationBtn').onclick = () => { if (Engine.advanceStation(state)) syncUI(); };
  el('restartBtn').onclick = () => resetLine();
  el('retryBtn').onclick = () => resetLine();
  el('share').onclick = () => handleShare();
  el('overlayShareBtn').onclick = () => handleShare();

  window.addEventListener('keydown', e => {
    if (dialog.open) return;
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); selectNotch(state.notch - 1); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); selectNotch(state.notch + 1); }
    else if (e.key === ' ') { e.preventDefault(); selectNotch(0); }
    else if (e.key === 'Enter') {
      if (state.status === 'stationResult') { e.preventDefault(); if (Engine.advanceStation(state)) syncUI(); }
      else if (state.status === 'summary') { e.preventDefault(); resetLine(); }
    } else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); resetLine(); }
    else if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey) { el('muteBtn').click(); }
  });

  const canvas = el('track');
  const ctx = canvas.getContext('2d');

  function getPalette() {
    if (theme === 'lcd') {
      return { bg: '#b4c096', rail: '#43503d', plat: '#8d9b72', mark: '#1e271b', train: '#1e271b', win: '#b4c096', warn: '#1e271b', text: '#1e271b' };
    }
    return { bg: '#1c2023', rail: '#55605b', plat: '#2a332f', mark: '#49a078', train: '#f5f3ec', win: '#1c2023', warn: '#d9534f', text: '#f5f3ec' };
  }

  function render() {
    const pal = getPalette();
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);

    const remain = state.targetDist - state.pos;
    const kmh = Math.round(state.speed * 3.6);
    const limitKmh = Math.round(state.limitSpeed * 3.6);
    const overSpeed = state.speed > state.limitSpeed;

    // Top instrument bar: remaining distance + speed bar
    ctx.fillStyle = overSpeed ? pal.warn : pal.text;
    ctx.font = '700 28px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${remain >= 0 ? '' : '+'}${Math.abs(remain).toFixed(1)} m`, 18, 42);

    ctx.textAlign = 'right';
    ctx.fillText(`${kmh} km/h`, w - 18, 42);

    // Speed gauge bar
    ctx.fillStyle = pal.plat;
    ctx.fillRect(18, 56, w - 36, 10);
    const speedRatio = Math.min(1, state.speed / (state.limitSpeed * 1.2));
    ctx.fillStyle = overSpeed ? pal.warn : pal.mark;
    ctx.fillRect(18, 56, (w - 36) * speedRatio, 10);
    // Speed limit tick
    const limX = 18 + (w - 36) * (1 / 1.2);
    ctx.fillStyle = pal.text;
    ctx.fillRect(limX - 1, 52, 2, 18);

    // Zoomed side-view track: train nose sits at x = 220; station mark scrolls in from right
    const noseX = 220;
    const pxPerMeter = remain < 50 ? 6.0 : 2.2;
    const markX = noseX + remain * pxPerMeter;

    // Platform zone around mark (±18m)
    const platY = 182;
    ctx.fillStyle = pal.plat;
    ctx.fillRect(markX - 24 * pxPerMeter, platY - 12, 34 * pxPerMeter, 14);

    // Track rail + moving sleepers
    ctx.fillStyle = pal.rail;
    ctx.fillRect(0, platY, w, 5);
    const sleeperStep = 28;
    const offset = (state.pos * 10) % sleeperStep;
    for (let sx = -offset; sx < w + sleeperStep; sx += sleeperStep) {
      ctx.fillRect(sx, platY + 5, 6, 6);
    }

    // Precision Stop Mark (0.0m) + ±1.5m zone
    ctx.fillStyle = pal.mark;
    ctx.fillRect(markX - 2, 118, 4, 68);
    ctx.fillRect(markX - 10, 118, 20, 6);

    // Minimalist train silhouette (nose at noseX)
    const trainW = 148;
    const trainH = 38;
    const trainX = noseX - trainW;
    const trainY = platY - trainH - 2;
    ctx.fillStyle = pal.train;
    ctx.fillRect(trainX, trainY, trainW, trainH);
    ctx.fillStyle = pal.win;
    for (let wx = trainX + 12; wx < noseX - 26; wx += 28) {
      ctx.fillRect(wx, trainY + 8, 18, 14);
    }
    // Cab front window
    ctx.fillRect(noseX - 16, trainY + 6, 12, 16);

    // Bottom progress overview bar (0 .. targetDist)
    const barX = 18, barY = h - 26, barW = w - 36;
    ctx.fillStyle = pal.plat;
    ctx.fillRect(barX, barY, barW, 8);
    const prog = Math.max(0, Math.min(1, state.pos / state.targetDist));
    ctx.fillStyle = pal.mark;
    ctx.fillRect(barX, barY, barW * prog, 8);
    ctx.fillStyle = pal.text;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LIM ${limitKmh} km/h`, barX, barY - 6);
    ctx.textAlign = 'right';
    ctx.fillText(`ST ${state.stationIdx + 1}/${Engine.STATIONS.length}`, barX + barW, barY - 6);
  }

  let lastTime = performance.now();
  let accumulator = 0;
  let lastUiSync = 0;

  function frame(now) {
    const rawDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += rawDt;

    let changed = false;
    while (accumulator >= Engine.FIXED_DT) {
      Engine.stepFixed(state, Engine.FIXED_DT);
      accumulator -= Engine.FIXED_DT;
      for (const ev of state.events) {
        if (ev.type === 'stop') {
          if (ev.entry.grade === 'S' || ev.entry.grade === 'A') AudioFx.stopGood();
          else AudioFx.stopMiss();
          changed = true;
        } else if (ev.type === 'summary') {
          isNewBest = saveBest(state.totalScore);
          if (ev.entry.grade === 'S' || ev.entry.grade === 'A') AudioFx.stopGood();
          else AudioFx.stopMiss();
          changed = true;
        }
      }
    }

    render();
    if (changed || (state.status === 'playing' && now - lastUiSync >= 80)) {
      syncUI();
      lastUiSync = now;
    }
    requestAnimationFrame(frame);
  }

  applyTheme();
  applyMuteUI();
  translate();
  requestAnimationFrame(frame);
})();

;(function () {
  const fsBtn = document.getElementById('fullscreenBtn');
  const fsExitBtn = document.getElementById('fsExitBtn');
  const fsTarget = document.querySelector('.play-col, .stage-col, main');
  if (!fsBtn || !fsTarget) return;
  if (!document.fullscreenEnabled) {
    fsBtn.hidden = true;
    return;
  }
  function toggleFs() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(function () {});
    } else {
      fsTarget.requestFullscreen().catch(function () {});
    }
  }
  function syncFs() {
    const isFs = !!document.fullscreenElement;
    if (fsExitBtn) fsExitBtn.hidden = !isFs;
  }
  fsBtn.addEventListener('click', toggleFs);
  if (fsExitBtn) fsExitBtn.addEventListener('click', toggleFs);
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFs();
    }
  });
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { const ta = document.createElement('textarea'); ta.value = u; ta.setAttribute('readonly',''); ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} document.body.removeChild(ta); }
  });
})();

/* Retro Encyclopedia Fullscreen Max-Fill Fit v2 */
;(function () {
  function fitFsCanvas() {
    const fsEl = document.fullscreenElement;
    const all = document.querySelectorAll('canvas:not(#contactSheet)');
    if (!fsEl) {
      all.forEach(function (cv) {
        cv.style.removeProperty('width');
        cv.style.removeProperty('height');
      });
      return;
    }
    const cv = fsEl.querySelector('canvas:not(#contactSheet)');
    if (!cv) return;
    const wrap = cv.parentElement || fsEl;
    const availW = Math.max(100, wrap.clientWidth);
    const availH = Math.max(100, wrap.clientHeight);
    const cw = cv.width || 480;
    const ch = cv.height || 320;
    const scale = Math.min(availW / cw, availH / ch);
    cv.style.setProperty('width', Math.floor(cw * scale) + 'px', 'important');
    cv.style.setProperty('height', Math.floor(ch * scale) + 'px', 'important');
  }
  function scheduleFit() {
    fitFsCanvas();
    requestAnimationFrame(fitFsCanvas);
    setTimeout(fitFsCanvas, 120);
  }
  document.addEventListener('fullscreenchange', scheduleFit);
  window.addEventListener('resize', function () {
    if (document.fullscreenElement) fitFsCanvas();
  });
})();
