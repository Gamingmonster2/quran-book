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
