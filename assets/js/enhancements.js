(function () {
  const root = document.documentElement;
  const THEME_KEY = 'qb-theme';
  const ACCENT_KEY = 'qb-accent';

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    root.setAttribute('data-theme', t);
    document.querySelectorAll('button[data-set-theme]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-set-theme') === t));
    });
  }
  function applyAccent(accent) {
    const a = ['graphite', 'steel', 'charcoal', 'green', 'orange', 'blue', 'olive'].includes(accent) ? accent : 'graphite';
    root.setAttribute('data-accent', a);
    document.querySelectorAll('button[data-accent]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-accent') === a));
    });
  }

  try {
    applyTheme(localStorage.getItem(THEME_KEY) || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    applyAccent(localStorage.getItem(ACCENT_KEY) || 'graphite');
  } catch (e) { applyTheme('light'); applyAccent('graphite'); }

  // --- Mobile drawer (slide-in) -----------------------------------------
  function setNav(open) {
    const nav = document.getElementById('site-nav');
    const scrim = document.getElementById('nav-scrim');
    const on = !!open;
    document.querySelectorAll('.nav-toggle').forEach((t) => t.setAttribute('aria-expanded', String(on)));
    if (nav) nav.classList.toggle('is-open', on);
    if (scrim) scrim.classList.toggle('is-open', on);
    document.body.classList.toggle('nav-open', on);
    document.documentElement.classList.toggle('nav-open', on);
  }

  document.addEventListener('click', (e) => {
    // Scope every closest() to <button> so it can never walk up to <html>,
    // which carries data-accent / data-theme for CSS theming.
    const themeBtn = e.target.closest('button[data-set-theme]');
    if (themeBtn) {
      const t = themeBtn.getAttribute('data-set-theme');
      applyTheme(t);
      try { localStorage.setItem(THEME_KEY, t); } catch (err) {}
      return;
    }
    const accentBtn = e.target.closest('button[data-accent]');
    if (accentBtn) {
      const a = accentBtn.getAttribute('data-accent');
      applyAccent(a);
      try { localStorage.setItem(ACCENT_KEY, a); } catch (err) {}
      return;
    }
    const toggle = e.target.closest('button.nav-toggle');
    if (toggle) {
      setNav(toggle.getAttribute('aria-expanded') !== 'true');
      return;
    }
  });

  // Close mobile nav on outside click / scrim / link click
  document.addEventListener('click', (e) => {
    const nav = document.getElementById('site-nav');
    if (!nav || !nav.classList.contains('is-open')) return;
    if (e.target.closest('#site-nav a')) { setNav(false); return; }
    if (!e.target.closest('#site-nav') && !e.target.closest('.nav-toggle')) setNav(false);
  });

  // Close mobile nav on outside touch (scrim taps)
  document.addEventListener('touchstart', (e) => {
    const nav = document.getElementById('site-nav');
    if (!nav || !nav.classList.contains('is-open')) return;
    if (!e.target.closest('#site-nav') && !e.target.closest('.nav-toggle')) setNav(false);
  }, { passive: false });

  // Close mobile nav on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const nav = document.getElementById('site-nav');
      if (nav && nav.classList.contains('is-open')) setNav(false);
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

    const surah = root.getAttribute('data-surah') || '1';
  if (reciter && audio) {
    const optionFor = (val) => [...reciter.options].find(o => o.value === val);
    const srcForOption = (opt) => {
      if (!opt) return '';
      const ds = opt.getAttribute('data-src');
      if (ds) return ds;
      return `https://cdn.islamic.network/quran/audio-surah/128/${encodeURIComponent(opt.value)}/${encodeURIComponent(surah)}.mp3`;
    };
    const ensureValid = () => {
      if (!optionFor(reciter.value) && reciter.options.length) reciter.value = reciter.options[0].value;
    };

    const stored = localStorage.getItem('qb-q-reciter');
    if (stored && optionFor(stored)) reciter.value = stored;
    ensureValid();

    const setSrc = (autoplay) => {
      const wasPlaying = autoplay || !audio.paused;
      const src = srcForOption(optionFor(reciter.value));
      if (!src) return;
      audio.pause();
      audio.src = src;
      audio.load();
      localStorage.setItem('qb-q-reciter', reciter.value);
      if (wasPlaying) audio.play().catch(()=>{});
    };

    setSrc(false);
    reciter.addEventListener('change', () => setSrc(false));
  }
})();

// TVQuran native audio player (playlist, prev/next, download)
(() => {
  const players = document.querySelectorAll('[data-tvq-player]');
  players.forEach((player) => {
    const audio = player.querySelector('[data-tvq-audio]');
    const select = player.querySelector('[data-tvq-select]');
    const now = player.querySelector('[data-tvq-now]');
    const dl = player.querySelector('[data-tvq-download]');
    const prev = player.querySelector('[data-tvq-prev]');
    const next = player.querySelector('[data-tvq-next]');
    if (!audio || !select) return;
    const options = [...select.options];
    const setIndex = (i, autoplay) => {
      if (i < 0 || i >= options.length) return;
      const opt = options[i];
      select.value = opt.value;
      audio.src = opt.getAttribute('data-src') || '';
      if (now) now.textContent = opt.getAttribute('data-title') || opt.textContent.trim();
      if (dl && opt.getAttribute('data-src')) dl.href = opt.getAttribute('data-src');
      if (autoplay) audio.play().catch(() => {});
    };
    select.addEventListener('change', () => setIndex(select.selectedIndex, true));
    if (prev) prev.addEventListener('click', () => setIndex(Math.max(0, select.selectedIndex - 1), true));
    if (next) next.addEventListener('click', () => setIndex(Math.min(options.length - 1, select.selectedIndex + 1), true));
    audio.addEventListener('ended', () => {
      if (select.selectedIndex + 1 < options.length) setIndex(select.selectedIndex + 1, true);
    });
  });
})();

// Quranic Library: instant client-side search over the static index
(() => {
  const rootEl = document.querySelector('[data-library]');
  if (!rootEl) return;
  const search = rootEl.querySelector('[data-lib-search]');
  const results = rootEl.querySelector('[data-lib-results]');
  const count = rootEl.querySelector('[data-lib-count]');
  const more = rootEl.querySelector('[data-lib-more]');
  const lang = rootEl.querySelector('[data-lib-lang]');
  const chips = [...rootEl.querySelectorAll('[data-lib-type]')];
  const PAGE = 30;
  const TYPE_LABELS = { surah: 'سورة', article: 'مقالة', tafsir: 'تفسير', translation: 'ترجمة', pdf: 'PDF', page: 'صفحة' };
  let all = [];
  let filtered = [];
  let shown = PAGE;
  let type = 'mushaf';

  const norm = (v) => String(v || '').toLowerCase()
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
  const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function render() {
    const slice = filtered.slice(0, shown);
    results.innerHTML = slice.map((it) => `<a class="lib-card" href="${esc(it.url)}">
      <span class="lib-card__badge lib-card__badge--${esc(it.type)}">${esc(TYPE_LABELS[it.type] || it.type)}</span>
      <span class="lib-card__title">${esc(it.title)}</span>
      ${it.excerpt ? `<span class="lib-card__desc">${esc(it.excerpt)}</span>` : ''}
      <span class="lib-card__meta"><span>${esc(it.date)}</span><span>${it.lang === 'ar' ? 'العربية' : 'English'}</span></span>
    </a>`).join('');
    count.textContent = filtered.length ? `${filtered.length} نتيجة` : 'لا توجد نتائج مطابقة.';
    more.hidden = shown >= filtered.length;
  }

  function apply() {
    const q = norm(search.value).trim();
    filtered = all.filter((it) =>
      (type === 'mushaf' ? it.type === 'surah' : it.type === type) &&
      (lang.value === 'all' || it.lang === lang.value) &&
      (!q || norm(it.title + ' ' + it.excerpt).includes(q)));
    shown = PAGE;
    render();
  }

  chips.forEach((chip) => chip.addEventListener('click', () => {
    type = chip.getAttribute('data-lib-type');
    chips.forEach((c) => c.classList.toggle('is-active', c === chip));
    apply();
  }));
  search.addEventListener('input', apply);
  lang.addEventListener('change', apply);
  more.addEventListener('click', () => { shown += PAGE; render(); });

  fetch('/assets/data/library-index.json')
    .then((r) => r.json())
    .then((items) => { all = Array.isArray(items) ? items : []; apply(); })
    .catch(() => { count.textContent = 'تعذر تحميل فهرس المكتبة.'; });
})();

// Bilingual switch for about/contact pages
(() => {
  const switcher = document.querySelector('[data-page-lang]');
  if (!switcher) return;
  const blocks = [...document.querySelectorAll('[data-page-lang-block]')];
  const buttons = [...switcher.querySelectorAll('[data-page-lang-btn]')];
  const KEY = 'qb-page-lang';
  const apply = (lang) => {
    blocks.forEach((b) => { b.hidden = b.getAttribute('data-page-lang-block') !== lang; });
    buttons.forEach((b) => {
      const on = b.getAttribute('data-page-lang-btn') === lang;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    try { localStorage.setItem(KEY, lang); } catch (err) {}
  };
  let initial = 'ar';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'ar' || saved === 'en') initial = saved;
  } catch (err) {}
  buttons.forEach((b) => b.addEventListener('click', () => apply(b.getAttribute('data-page-lang-btn'))));
  apply(initial);
})();

// Blog index tools: sort and filter the cards on this page
(() => {
  const tools = document.querySelector('[data-blog-tools]');
  if (!tools) return;
  const grid = document.querySelector('.grid');
  const sort = tools.querySelector('[data-blog-sort]');
  const filter = tools.querySelector('[data-blog-filter]');
  if (!grid || !sort || !filter) return;
  const original = [...grid.querySelectorAll('.card')];
  const apply = () => {
    const q = String(filter.value || '').trim().toLowerCase();
    const mode = sort.value;
    const list = [...original];
    list.sort((a, b) => {
      if (mode === 'newest') return String(b.dataset.date || '').localeCompare(String(a.dataset.date || ''));
      if (mode === 'oldest') return String(a.dataset.date || '').localeCompare(String(b.dataset.date || ''));
      const at = a.dataset.title || '';
      const bt = b.dataset.title || '';
      return mode === 'az' ? at.localeCompare(bt, 'ar') : bt.localeCompare(at, 'ar');
    });
    for (const el of list) grid.appendChild(el);
    for (const el of list) {
      el.hidden = q ? !(el.dataset.title || '').toLowerCase().includes(q) : false;
    }
  };
  sort.addEventListener('change', apply);
  filter.addEventListener('input', apply);
})();
