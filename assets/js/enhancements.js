(function () {
  const root = document.documentElement;
  const THEME_KEY = 'qb-theme';
  const ACCENT_KEY = 'qb-accent';

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    root.setAttribute('data-theme', t);
    document.querySelectorAll('[data-set-theme]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-set-theme') === t));
    });
  }
  function applyAccent(accent) {
    const a = accent || 'green';
    root.setAttribute('data-accent', a);
    document.querySelectorAll('[data-accent]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-accent') === a));
    });
  }

  try {
    applyTheme(localStorage.getItem(THEME_KEY) || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    applyAccent(localStorage.getItem(ACCENT_KEY) || 'green');
  } catch (e) { applyTheme('light'); applyAccent('green'); }

  document.addEventListener('click', (e) => {
    const themeBtn = e.target.closest('[data-set-theme]');
    if (themeBtn) {
      const t = themeBtn.getAttribute('data-set-theme');
      applyTheme(t);
      try { localStorage.setItem(THEME_KEY, t); } catch (err) {}
      return;
    }
    const accentBtn = e.target.closest('[data-accent]');
    if (accentBtn) {
      const a = accentBtn.getAttribute('data-accent');
      applyAccent(a);
      try { localStorage.setItem(ACCENT_KEY, a); } catch (err) {}
      return;
    }
    const toggle = e.target.closest('.nav-toggle');
    if (toggle) {
      const nav = document.getElementById('site-nav');
      const open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      nav && nav.classList.toggle('is-open', !open);
      return;
    }
  });

  // Close mobile nav on outside click / link click
  document.addEventListener('click', (e) => {
    const nav = document.getElementById('site-nav');
    const toggle = document.querySelector('.nav-toggle');
    if (!nav || !toggle) return;
    if (!nav.classList.contains('is-open')) return;
    if (e.target.closest('#site-nav a')) {
      toggle.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open'); return;
    }
    if (!e.target.closest('#site-nav') && !e.target.closest('.nav-toggle')) {
      toggle.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open');
    }
  });

  // Existing Quran reciter/player enhancements (kept)
  const status = document.querySelector('[data-qv-status]');
  const player = document.getElementById('qv-player');
  const playlist = document.getElementById('qv-playlist');
  if (!status || !player || !playlist) return;

  const raw = playlist.textContent || '[]';
  let tracks = [];
  try { tracks = JSON.parse(raw); } catch (e) { tracks = []; }
  if (!Array.isArray(tracks) || tracks.length === 0) {
    status.textContent = 'لا توجد تلاوات متاحة لهذا المقرئ حالياً.';
    return;
  }

  const list = document.createElement('div');
  list.className = 'qv-list';
  const now = document.createElement('p');
  now.className = 'qv-now muted';
  now.textContent = 'اختر سورة للتشغيل.';

  let active = -1;
  function setActive(index, autoplay) {
    const track = tracks[index];
    if (!track || !track.url) return;
    active = index;
    player.src = track.url;
    now.innerHTML = 'السورة الحالية: <strong>' + escapeHtml(track.name || '') + '</strong>';
    status.textContent = 'جاهز للتشغيل.';
    list.querySelectorAll('button[data-index]').forEach(btn => {
      btn.classList.toggle('is-active', Number(btn.dataset.index) === index);
    });
    if (autoplay) {
      const playPromise = player.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => { status.textContent = 'اضغط تشغيل للمتابعة.'; });
      }
    }
  }

  tracks.forEach((track, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'qv-track';
    btn.dataset.index = String(index);
    btn.innerHTML = '<span class="qv-track__num">' + String(track.number || index + 1) + '</span><span class="qv-track__name">' + escapeHtml(track.name || 'سورة') + '</span><span class="qv-track__play" aria-hidden="true">▶</span>';
    btn.addEventListener('click', () => setActive(index, true));
    list.appendChild(btn);
  });

  playlist.replaceWith(list);
  list.before(now);

  player.addEventListener('ended', () => {
    if (active >= 0 && active + 1 < tracks.length) setActive(active + 1, true);
    else status.textContent = 'اكتملت قائمة التشغيل.';
  });
  player.addEventListener('error', () => { status.textContent = 'تعذر تشغيل هذا الملف الصوتي.'; });

  setActive(0, false);

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();

// Quran reader controls (mushaf pages)
(() => {
  const root = document.querySelector('[data-quran-reader]');
  if (!root) return;
  const toolbar = document.querySelector('[data-quran-toolbar]');
  const ayahs = root.querySelector('#q-ayahs') || root.querySelector('.q-ayahs');
  const audio = root.querySelector('[data-q-audio]');
  const reciter = root.querySelector('[data-q-reciter]');
  let fontScale = Number(localStorage.getItem('qb-q-font-scale') || '100');
  let fontAlt = localStorage.getItem('qb-q-font') === 'alt';
  let showTrans = localStorage.getItem('qb-q-trans') === '1';

  function applyFont() {
    fontScale = Math.max(85, Math.min(160, fontScale));
    root.style.setProperty('--q-ar-size', (fontScale / 100 * 2.05) + 'rem');
    localStorage.setItem('qb-q-font-scale', String(fontScale));
  }
  function applyFontFamily() {
    root.classList.toggle('q-font-alt', fontAlt);
    localStorage.setItem('qb-q-font', fontAlt ? 'alt' : 'default');
  }
  function applyTrans() {
    root.querySelectorAll('.q-en').forEach(el => { el.hidden = !showTrans; });
    const btn = toolbar && toolbar.querySelector('[data-q-action="toggle-trans"]');
    if (btn) { btn.setAttribute('aria-pressed', showTrans ? 'true' : 'false'); btn.textContent = showTrans ? 'إخفاء الترجمة' : 'إظهار الترجمة'; }
    localStorage.setItem('qb-q-trans', showTrans ? '1' : '0');
  }
  applyFont(); applyFontFamily(); applyTrans();

  if (toolbar) {
    toolbar.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-q-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-q-action');
      if (action === 'font-inc') { fontScale += 8; applyFont(); }
      else if (action === 'font-dec') { fontScale -= 8; applyFont(); }
      else if (action === 'font-toggle') { fontAlt = !fontAlt; applyFontFamily(); }
      else if (action === 'toggle-trans') { showTrans = !showTrans; applyTrans(); }
      else if (action === 'copy') {
        const parts = [];
        root.querySelectorAll('.q-ayah').forEach(row => {
          const ar = row.querySelector('.q-ar-text');
          const num = row.querySelector('.q-ayah-num');
          const en = row.querySelector('.q-en');
          if (ar) parts.push(ar.textContent.trim() + ' ' + (num ? num.textContent.trim() : ''));
          if (showTrans && en && en.textContent.trim()) parts.push(en.textContent.trim());
        });
        const text = parts.join('\n');
        try {
          await navigator.clipboard.writeText(text);
          const old = btn.textContent; btn.textContent = 'تم النسخ'; setTimeout(()=>{ btn.textContent = old; }, 1400);
        } catch (_) {
          const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select();
          try { document.execCommand('copy'); const old = btn.textContent; btn.textContent = 'تم النسخ'; setTimeout(()=>{ btn.textContent = old; }, 1400); } catch(e) {}
          ta.remove();
        }
      }
    });
  }

  if (reciter && audio) {
    const playBtn = root.querySelector('[data-q-audio-action="play"]');
    const repeatBtn = root.querySelector('[data-q-audio-action="repeat"]');
    const seek = root.querySelector('[data-q-seek]');
    const time = root.querySelector('[data-q-time]');
    const speed = root.querySelector('[data-q-speed]');
    const vol = root.querySelector('[data-q-vol]');
    const download = root.querySelector('[data-q-download]');

    const stored = localStorage.getItem('qb-q-reciter');
    if (stored && [...reciter.options].some(o => o.value === stored)) reciter.value = stored;
    const storedSpeed = localStorage.getItem('qb-q-speed');
    if (speed && storedSpeed && [...speed.options].some(o => o.value === storedSpeed)) speed.value = storedSpeed;
    const storedVol = localStorage.getItem('qb-q-vol');
    if (vol && storedVol !== null && !Number.isNaN(Number(storedVol))) { vol.value = storedVol; audio.volume = Number(storedVol); }
    const storedRepeat = localStorage.getItem('qb-q-repeat') === '1';
    audio.loop = storedRepeat;
    if (repeatBtn) { repeatBtn.classList.toggle('is-active', storedRepeat); repeatBtn.setAttribute('aria-pressed', String(storedRepeat)); }

    const srcFor = () => `https://cdn.islamic.network/quran/audio-surah/128/${encodeURIComponent(reciter.value)}/${encodeURIComponent(surah)}.mp3`;
    const fmt = (sec) => {
      if (!Number.isFinite(sec) || sec < 0) return '0:00';
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${m}:${String(s).padStart(2,'0')}`;
    };
    const syncTime = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      if (time) time.textContent = `${fmt(cur)} / ${fmt(dur)}`;
      if (seek) seek.value = dur > 0 ? String(Math.round((cur / dur) * 1000)) : '0';
    };
    const syncPlay = () => { if (playBtn) { playBtn.textContent = audio.paused ? '▶' : '⏸'; playBtn.setAttribute('aria-label', audio.paused ? 'تشغيل' : 'إيقاف مؤقت'); playBtn.title = audio.paused ? 'تشغيل' : 'إيقاف مؤقت'; } };
    const applySpeed = () => { const r = speed ? Number(speed.value) : 1; audio.playbackRate = Number.isFinite(r) && r > 0 ? r : 1; };

    const setSrc = (autoplay) => {
      const wasPlaying = autoplay || !audio.paused;
      audio.src = srcFor();
      audio.load();
      applySpeed();
      localStorage.setItem('qb-q-reciter', reciter.value);
      if (download) { download.href = audio.src; download.setAttribute('download', `surah-${surah}.mp3`); }
      syncTime();
      if (wasPlaying) audio.play().catch(()=>{});
    };

    // Initial state
    audio.src = srcFor();
    applySpeed();
    if (download) { download.href = audio.src; download.setAttribute('download', `surah-${surah}.mp3`); }
    syncTime(); syncPlay();

    reciter.addEventListener('change', () => setSrc(false));
    if (playBtn) playBtn.addEventListener('click', () => { if (audio.paused) audio.play().catch(()=>{}); else audio.pause(); });
    if (repeatBtn) repeatBtn.addEventListener('click', () => { audio.loop = !audio.loop; repeatBtn.classList.toggle('is-active', audio.loop); repeatBtn.setAttribute('aria-pressed', String(audio.loop)); localStorage.setItem('qb-q-repeat', audio.loop ? '1' : '0'); });
    if (seek) seek.addEventListener('input', () => { const dur = Number.isFinite(audio.duration) ? audio.duration : 0; if (dur > 0) audio.currentTime = (Number(seek.value) / 1000) * dur; syncTime(); });
    if (speed) speed.addEventListener('change', () => { applySpeed(); localStorage.setItem('qb-q-speed', speed.value); });
    if (vol) vol.addEventListener('input', () => { audio.volume = Number(vol.value); localStorage.setItem('qb-q-vol', String(audio.volume)); });
    audio.addEventListener('timeupdate', syncTime);
    audio.addEventListener('loadedmetadata', () => { syncTime(); applySpeed(); });
    audio.addEventListener('play', syncPlay);
    audio.addEventListener('pause', syncPlay);
    audio.addEventListener('ended', syncPlay);
  }
})();
