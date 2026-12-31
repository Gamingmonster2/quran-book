// Quran Book Mushaf reader — standalone Qaloon-style web app (/mushaf/).
// Printed 604-page mushaf layout, slim top bar, index drawer (surahs / juz /
// marks + surah search and full-text Quran search), tap-ayah floating toolbar
// + bottom sheet (tafsir / translation / actions), audio player with
// memorization tools (repeat, range, speed, auto-next, 20 reciters), reading
// position resume and bookmarks.
// Data pulled directly from upstream repositories (api.alquran.cloud, cpfair/quran-tajweed, everyayah.com).
(() => {
  const root = document.querySelector('[data-mushaf]');
  if (!root) return;

  const BASE = '/assets/data/mushaf/';
  const cache = new Map();
  let meta = null;
  let juzData = [];
  let pageMap = [];
  let gToSA = [];
  const juzJson = root.querySelector('[data-m-juz-data]');
  if (juzJson) { try { juzData = JSON.parse(juzJson.textContent || '[]') || []; } catch {} }
  const pageMapJson = root.querySelector('[data-m-page-map]');
  if (pageMapJson) { try { pageMap = JSON.parse(pageMapJson.textContent || '[]') || []; } catch {} }

  const LAST_KEY = 'qb-mushaf-last';
  const MARKS_KEY = 'qb-mushaf-marks';
  const PREFS_KEY = 'qb-mushaf-prefs';

  const state = {
    page: 1, curJuz: 1, font: 28, tajweed: true, tafsir: false,
    translation: false, trLang: 0, reciter: 'alafasy', fontFamily: 'amiriquran',
    speed: 1, repeat: 0, autoNext: true, repeatRange: false, tafsirEdition: 'ar.muyassar'
  };
  try { Object.assign(state, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')); } catch {}
  state.font = Number(state.font) || 28;
  if (state.font < 18 || state.font > 52) state.font = 28;
  state.speed = Number(state.speed) || 1;
  if (![0.75, 1, 1.25, 1.5, 1.75, 2].includes(state.speed)) state.speed = 1;
  state.repeat = Number.isFinite(Number(state.repeat)) ? Number(state.repeat) : 0;
  if (!(state.repeat === -1 || (state.repeat >= 0 && state.repeat <= 20))) state.repeat = 0;
  state.autoNext = state.autoNext !== false;
  state.repeatRange = !!state.repeatRange;
  state.trLang = Number(state.trLang) || 0;
  if (!['amiriquran', 'scheherazade', 'naskh'].includes(state.fontFamily)) state.fontFamily = 'amiriquran';

  const el = (sel) => root.querySelector(sel);
  const els = (sel) => [...root.querySelectorAll(sel)];
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clean = (v) => String(v || '').replace(/^\uFEFF/, '');
  const audio = () => el('[data-m-audio]');
  const reader = () => el('[data-m-body]');
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const arNum = (n) => String(n == null ? '' : n).replace(/\d/g, d => AR_DIGITS[+d]);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || lo));

  let marks = { pages: [], ayahs: [] };
  try {
    const stored = JSON.parse(localStorage.getItem(MARKS_KEY) || 'null');
    if (stored && Array.isArray(stored.pages) && Array.isArray(stored.ayahs)) marks = stored;
  } catch {}
  const saveMarks = () => { try { localStorage.setItem(MARKS_KEY, JSON.stringify(marks)); } catch {} };

  const savePrefs = () => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        font: state.font, tajweed: state.tajweed, tafsir: state.tafsir,
        translation: state.translation, trLang: state.trLang, reciter: state.reciter,
        fontFamily: state.fontFamily, speed: state.speed, repeat: state.repeat,
        autoNext: state.autoNext, repeatRange: state.repeatRange,
        tafsirEdition: state.tafsirEdition
      }));
    } catch {}
  };
  const saveLast = () => {
    try { localStorage.setItem(LAST_KEY, JSON.stringify({ mode: 'page', page: state.page })); } catch {}
  };
  function readLast() {
    try {
      const v = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
      return v && typeof v === 'object' ? v : null;
    } catch { return null; }
  }

  async function load(rel) {
    if (!cache.has(rel)) {
      cache.set(rel, (async () => {
        if (window.__MUSHAF_LOCAL__ && window.__MUSHAF_BUNDLE__ && window.__MUSHAF_BUNDLE__[rel] !== undefined) {
          const raw = window.__MUSHAF_BUNDLE__[rel];
          return typeof raw === 'string' ? JSON.parse(raw) : raw;
        }
        const r = await fetch(BASE + rel);
        if (!r.ok) throw new Error(`HTTP ${r.status} for ${rel}`);
        return r.json();
      })());
    }
    return cache.get(rel);
  }

  function injectTajweedCss(rules) {
    if (document.getElementById('qb-tajweed-css')) return;
    // Night mode stays strictly black & white: Tajweed rules use a neutral gray lightness ramp
    // (plus subtle underline for madd) instead of green/blue/orange/red hues.
    const darkByGroup = {
      madd: '#f0f0ee',
      qalqalah: '#dededb',
      ghunnah: '#d0d0cd',
      idgham: '#bdbdba',
      ikhfa: '#b0b0ad',
      iqlab: '#a4a4a1',
      silent: '#8e8e8b'
    };
    const style = document.createElement('style');
    style.id = 'qb-tajweed-css';
    style.textContent = rules.map(r => {
      const dc = darkByGroup[r.group] || '#c8c8c5';
      const deco = r.group === 'madd' || r.group === 'qalqalah'
        ? ';text-decoration:underline;text-decoration-color:rgba(229,229,227,.32);text-underline-offset:.18em'
        : '';
      return `.tj-${r.id}{color:${r.color}}` +
        `:root[data-theme="dark"] .tj-${r.id}{color:${dc}${deco}}`;
    }).join('\n');
    document.head.appendChild(style);
  }

  function colorAyah(text, anns) {
    const chars = [...clean(text)];
    let out = '', pos = 0;
    for (const [s, e, ri] of (anns || [])) {
      const rule = meta.tajweedRules[ri];
      if (!rule || s < pos || e > chars.length || s >= e) continue;
      if (s > pos) out += esc(chars.slice(pos, s).join(''));
      out += `<span class="tj tj-${esc(rule.id)}" title="${esc(rule.label)}">${esc(chars.slice(s, e).join(''))}</span>`;
      pos = e;
    }
    out += esc(chars.slice(pos).join(''));
    return out;
  }

  function surahStartGlobal(surahNo) {
    let n = 1;
    for (let i = 0; i < surahNo - 1; i++) n += meta.surahs[i].numberOfAyahs;
    return n;
  }
  function buildGlobalIndex() {
    gToSA = new Array(6237);
    meta.surahs.forEach((m) => {
      const start = surahStartGlobal(m.number);
      for (let a = 1; a <= m.numberOfAyahs; a++) gToSA[start + a - 1] = { surah: m.number, ayah: a };
    });
  }
  function surahAyahOf(g) {
    return gToSA[g] || { surah: 1, ayah: 1 };
  }
  function globalOf(s, a) {
    return surahStartGlobal(s) + (a - 1);
  }
  function surahOfPage(p) {
    let best = meta.surahs[0];
    for (const m of meta.surahs) { if (m.startPage <= p) best = m; else break; }
    return best;
  }
  function juzOfPage(p) {
    let j = 1;
    for (const d of juzData) { if (d.page <= p) j = d.j; else break; }
    return j;
  }
  function pageOfGlobal(g) {
    const p = Number(pageMap[g]);
    if (p >= 1 && p <= 604) return p;
    const sa = surahAyahOf(g);
    return (sa && meta.surahs[sa.surah - 1] && meta.surahs[sa.surah - 1].startPage) || 1;
  }
  function fontFamilyCss() {
    if (state.fontFamily === 'scheherazade') return '"Scheherazade New","Amiri","Traditional Arabic",serif';
    if (state.fontFamily === 'naskh') return '"Noto Naskh Arabic","Amiri","Traditional Arabic",serif';
    return '"Amiri Quran","Amiri","Traditional Arabic",serif';
  }
  function currentTranslation() {
    if (!state.translation) return null;
    const list = meta.translations.slice(1);
    const idx = clamp(state.trLang, 0, Math.max(0, list.length - 1));
    const t = list[idx];
    return t ? { ...t, idx, dir: ['ar', 'ur'].includes(t.code) ? 'rtl' : 'ltr' } : null;
  }
  function reciter() { return meta.reciters.find(r => r.id === state.reciter) || meta.reciters[0]; }
  function audioUrl(surahNo, ayahNo) {
    return reciter().cdnPrefix + String(surahNo).padStart(3, '0') + String(ayahNo).padStart(3, '0') + '.mp3';
  }
  function normAr(s) {
    return String(s || '')
      // strip harakat + Quranic annotation signs (e.g. U+06E1 sukun) + tatweel
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ا/g, '') // drop every alef so رحمن/رحمان and الفاتحة/الفاتحه match alike
      .replace(/^سوره\s*/, '')
      .toLowerCase();
  }

  // Load uthmani + tajweed text for a set of surah numbers (light: only surahs on a page).
  async function loadSurahTexts(surahNumbers) {
    const map = new Map();
    await Promise.all(surahNumbers.map(async (s) => {
      const [u, t] = await Promise.all([load(`uthmani/${s}.json`), load(`tajweed/${s}.json`)]);
      const start = surahStartGlobal(s);
      const count = meta.surahs[s - 1] ? meta.surahs[s - 1].numberOfAyahs : 0;
      for (let i = 0; i < count; i++) {
        map.set(start + i, { text: clean(u.ayahs[i] || ''), anns: t.ayahs[i] || [] });
      }
    }));
    return map;
  }

  // The upstream Uthmani text prefixes the basmala to ayah 1 of every surah (except 1 and 9),
  // while the basmala itself is not a counted ayah. We show it once above the surah and strip
  // it from ayah 1 (shifting Tajweed annotation indexes to match).
  const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
  const AR_MARK = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
  const BASMALA_NORM = 'بسم الله الرحمن الرحيم ';
  function stripBasmala(text, anns) {
    const t = clean(text);
    let norm = '', cut = 0;
    // Compare diacritic-insensitively: the upstream text orders shadda/kasra differently in a few surahs.
    for (let i = 0; i < t.length && i < 80 && norm.length < BASMALA_NORM.length; i++) {
      const ch = t[i];
      if (AR_MARK.test(ch)) continue;
      norm += ch === 'ٱ' ? 'ا' : ch;
      cut = i + 1;
    }
    if (norm !== BASMALA_NORM) return { text: t, anns: anns || [] };
    const stripped = t.slice(cut).replace(/^\s+/, '');
    if (!stripped) return { text: t, anns: anns || [] };
    const shift = t.length - stripped.length;
    const shifted = [];
    for (const [s, e, ri] of (anns || [])) {
      if (e <= shift) continue;
      const ns = Math.max(0, s - shift), ne = e - shift;
      if (ne > ns) shifted.push([ns, ne, ri]);
    }
    return { text: stripped, anns: shifted };
  }


  // ---- bookmarks (pages + ayahs) ----
  function isPageMarked(p) { return marks.pages.includes(p); }
  function isAyahMarked(g) { return marks.ayahs.some(m => m.g === g); }
  function togglePageMark(p) {
    if (isPageMarked(p)) marks.pages = marks.pages.filter(x => x !== p);
    else marks.pages.push(p);
    saveMarks();
  }
  function toggleAyahMark(m) {
    if (isAyahMarked(m.g)) marks.ayahs = marks.ayahs.filter(x => x.g !== m.g);
    else marks.ayahs.push(m);
    saveMarks();
  }
  function syncMarkUi() {
    const pageBtn = el('[data-m-bookmark-page]');
    if (pageBtn) {
      const on = isPageMarked(state.page);
      pageBtn.setAttribute('aria-pressed', String(on));
      pageBtn.classList.toggle('is-on', on);
      pageBtn.textContent = on ? '✓ إزالة علامة الصفحة' : '⚑ حفظ علامة لهذه الصفحة';
    }
    const barMark = el('[data-m-aybar-mark]');
    if (barMark) {
      const on = selectedG ? isAyahMarked(selectedG) : false;
      barMark.setAttribute('aria-pressed', String(on));
      barMark.classList.toggle('is-on', on);
      barMark.title = on ? 'إزالة علامة الآية' : 'حفظ علامة';
    }
    const sheetBtn = root.querySelector('[data-m-act="bookmark"]');
    if (sheetBtn && sheet.data) {
      const on = isAyahMarked(sheet.data.g);
      sheetBtn.textContent = on ? '✓ إزالة العلامة' : '⚑ حفظ علامة';
      sheetBtn.classList.toggle('is-on', on);
    }
  }

  // ---- selection + floating ayah toolbar ----
  let selectedG = null;
  let selectedNode = null;
  let renderSeq = 0;
  let currentRows = [];

  function aybarEl() { return el('[data-m-aybar]'); }
  function hideAybar() { const b = aybarEl(); if (b) b.hidden = true; }
  function positionAybar() {
    const b = aybarEl();
    if (!b || b.hidden) return;
    const pager = el('[data-m-pager]');
    const player = el('[data-m-player]');
    const bottom = (pager ? pager.offsetHeight : 0) + (player && !player.hidden ? player.offsetHeight : 0) + 10;
    b.style.bottom = bottom + 'px';
  }
  function showAybar(node) {
    const b = aybarEl();
    if (!b || !node) return;
    const g = Number(node.getAttribute('data-g'));
    const surah = Number(node.getAttribute('data-surah'));
    const ayah = Number(node.getAttribute('data-ayah'));
    const sm = meta.surahs[surah - 1];
    const ref = el('[data-m-aybar-ref]');
    if (ref) ref.textContent = `${sm ? sm.name : ''} · آية ${arNum(ayah)}`;
    b.hidden = false;
    syncMarkUi();
    requestAnimationFrame(positionAybar);
  }
  function clearSelection() {
    root.querySelectorAll('.m-ayah.is-selected').forEach(n => n.classList.remove('is-selected'));
    selectedG = null;
    selectedNode = null;
    hideAybar();
    syncMarkUi();
  }
  function selectAyah(node, opts = {}) {
    if (!node) return;
    root.querySelectorAll('.m-ayah.is-selected').forEach(n => n.classList.remove('is-selected'));
    node.classList.add('is-selected');
    selectedG = Number(node.getAttribute('data-g'));
    selectedNode = node;
    if (opts.showBar !== false) showAybar(node);
    syncMarkUi();
  }
  function focusAyahNode(g, opts = {}) {
    const node = root.querySelector(`.m-ayah[data-g="${g}"]`);
    if (!node) return false;
    selectAyah(node, opts);
    if (opts.scroll !== false) {
      try { node.scrollIntoView({ block: 'center', behavior: 'auto' }); }
      catch { node.scrollIntoView(); }
    }
    return true;
  }

  // ---- page rendering (printed 604-page mushaf) ----
  function applyView() {
    root.style.setProperty('--m-font', state.font + 'px');
    root.style.setProperty('--m-font-family', fontFamilyCss());
    els('[data-m-font-val]').forEach(n => { n.textContent = String(state.font); });
  }

  function ayahHtml(text, anns, opts) {
    const body = state.tajweed ? colorAyah(text, anns) : esc(clean(text));
    const notes = [];
    if (opts.tafsir) notes.push(`<span class="m-ayah__note"><strong>التفسير:</strong> ${esc(opts.tafsir)}</span>`);
    if (opts.translation) notes.push(`<span class="m-ayah__note m-ayah__note--tr" dir="${opts.trDir}"><strong>${esc(opts.trName)}:</strong> ${esc(opts.translation)}</span>`);
    const g = Number(opts.g);
    const playing = play.visible && play.g === g && audio() && !audio().paused;
    return `<span class="m-ayah${playing ? ' is-playing' : ''}" data-g="${g}" data-surah="${opts.surah}" data-ayah="${opts.ayah}" data-page="${opts.page}" role="button" tabindex="0" aria-label="الآية ${opts.ayah}">` +
      `<span class="m-ayah__text">${body}<span class="m-ayah__num" aria-label="الآية ${opts.ayah}">﴿${arNum(opts.ayah)}﴾</span></span>` +
      `${notes.join('')}</span>`;
  }

  async function renderPage(opts = {}) {
    const seq = ++renderSeq;
    const p = clamp(state.page, 1, 604);
    state.page = p;
    let pData;
    try { pData = await load(`pages/${p}.json`); }
    catch (e) {
      if (seq !== renderSeq) return;
      const wrap = el('[data-m-ayahs]');
      if (wrap) wrap.innerHTML = '<p class="m-muted">تعذر تحميل صفحة المصحف. حاول تحديث الصفحة.</p>';
      return;
    }
    if (seq !== renderSeq) return;
    const rows = pData.ayahs || [];
    currentRows = rows;
    const surahNos = [...new Set(rows.map(r => Number(r[2])))];
    let gmap;
    try { gmap = await loadSurahTexts(surahNos); }
    catch (e) {
      if (seq !== renderSeq) return;
      gmap = new Map();
    }
    const needExtra = state.tafsir || state.translation;
    const sdata = new Map();
    if (needExtra) {
      await Promise.all(surahNos.map(async s => {
        try { sdata.set(s, await load(`surahs/${s}.json`)); } catch {}
      }));
    }
    if (seq !== renderSeq) return;
    const tr = currentTranslation();
    const parts = [];
    rows.forEach((row) => {
      const g = Number(row[0]);
      const surah = Number(row[2]);
      const ayah = Number(row[3]);
      const mapped = gmap.get(g) || { text: clean(row[1]), anns: [] };
      let mText = mapped.text, mAnns = mapped.anns;
      if (ayah === 1 && surah !== 1 && surah !== 9) {
        const sp = stripBasmala(mText, mAnns);
        mText = sp.text; mAnns = sp.anns;
      }
      let tafsir = '', translation = '';
      if (needExtra) {
        const sd = sdata.get(surah);
        const srow = sd ? (sd.ayahs || []).find(r => Number(r[0]) === g) : null;
        if (state.tafsir) {
          const rawTafsir = clean(srow?.[6] || '');
          tafsir = tafsirFor(surah, ayah, rawTafsir);
        }
        if (tr) translation = srow?.[7 + tr.idx] || '';
      }
      if (ayah === 1) {
        const sm = meta.surahs[surah - 1];
        if (sm) {
          const rev = sm.revelationType === 'Meccan' ? 'مكية' : 'مدنية';
          parts.push(`<div class="m-page-surah"><span class="m-page-surah__num">${arNum(surah)}</span><span class="m-page-surah__name">${esc(sm.name)}</span><small>${rev} · ${arNum(sm.numberOfAyahs)} آية</small><button type="button" class="m-page-surah__play" data-m-play-surah-start="${surah}" aria-label="استماع من بداية سورة ${esc(sm.name)}" title="استماع من بداية السورة">▶</button></div>`);
        }
        if (surah !== 1 && surah !== 9) parts.push(`<div class="m-bismillah">${BISMILLAH}</div>`);
      }
      parts.push(ayahHtml(mText, mAnns, {
        g, surah, ayah, page: p, tafsir, translation,
        trDir: tr ? tr.dir : '', trName: tr ? tr.native : ''
      }));
    });
    const juz = Number(rows[0]?.[4]) || juzOfPage(p);
    state.curJuz = juz;
    const names = surahNos.map(n => (meta.surahs[n - 1] && meta.surahs[n - 1].name) || '').filter(Boolean);
    const head = el('[data-m-page-head]');
    if (head) head.innerHTML = `<span class="m-page__names">${esc(names.join(' · '))}</span><span class="m-page__juz">الجزء ${arNum(juz)}</span>`;
    const foot = el('[data-m-page-foot]');
    if (foot) foot.innerHTML = `<span class="m-page__folio">${arNum(p)}</span>`;
    const title = el('[data-m-title]');
    if (title) title.innerHTML = `${esc(names[0] || 'المصحف الشريف')}<small>صفحة ${arNum(p)} · الجزء ${arNum(juz)}</small>`;
    const pos = el('[data-m-nav-pos]');
    if (pos) pos.textContent = `صفحة ${arNum(p)} / ${arNum(604)}`;
    const prev = el('[data-m-prev]'), next = el('[data-m-next]');
    if (prev) prev.disabled = p <= 1;
    if (next) next.disabled = p >= 604;
    const wrap = el('[data-m-ayahs]');
    if (wrap) {
      wrap.classList.toggle('has-notes', !!(state.translation || state.tafsir));
      wrap.innerHTML = parts.join('') || '<p class="m-muted">لا توجد آيات في هذه الصفحة.</p>';
    }
    applyView();
    syncMarkUi();
    if (indexTab === 'marks' && !el('[data-m-drawer]').hidden) renderMarksList();
    if (opts.keepSelected && selectedG) {
      const sel = root.querySelector(`.m-ayah[data-g="${selectedG}"]`);
      if (sel) { selectedNode = sel; sel.classList.add('is-selected'); showAybar(sel); }
    }
  }

  async function openPage(p, opts = {}) {
    const next = clamp(p, 1, 604);
    const changed = next !== state.page;
    state.page = next;
    saveLast();
    closeDrawer();
    closeSheet({ restoreBar: false });
    clearSelection();
    await renderPage();
    if (opts.focusG) {
      focusAyahNode(opts.focusG, { showBar: opts.showBar !== false, scroll: true });
    } else if (changed) {
      const r = reader();
      if (r) r.scrollTop = 0;
    }
    syncPageUrl(next);
  }

  // ---- index drawer (tabs: surahs / juz / marks) ----
  let indexTab = 'surahs';
  function openDrawer(tab) {
    closeSettings();
    hideAybar();
    if (tab) setIndexTab(tab); else setIndexTab(indexTab);
    el('[data-m-drawer]').hidden = false;
    el('[data-m-backdrop]').hidden = false;
    el('[data-m-drawer-open]').setAttribute('aria-expanded', 'true');
  }
  function closeDrawer() {
    const d = el('[data-m-drawer]'), b = el('[data-m-backdrop]');
    if (d) d.hidden = true;
    if (b) b.hidden = true;
    const openBtn = el('[data-m-drawer-open]');
    if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
  }
  function setIndexTab(tab) {
    indexTab = tab || 'surahs';
    els('[data-m-index-tab]').forEach(b => {
      const on = b.getAttribute('data-m-index-tab') === indexTab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    els('[data-m-index-panel]').forEach(p => { p.hidden = p.getAttribute('data-m-index-panel') !== indexTab; });
    if (indexTab === 'surahs') renderDrawerList(el('[data-m-search]') ? el('[data-m-search]').value : '');
    else if (indexTab === 'juz') renderJuzList();
    else if (indexTab === 'marks') renderMarksList();
  }

  function surahRowHtml(m) {
    const rev = m.revelationType === 'Meccan' ? 'مكية' : 'مدنية';
    const active = surahOfPage(state.page).number === m.number;
    return `<button type="button" class="m-drawer__item${active ? ' is-active' : ''}" data-m-open-surah="${m.number}" data-m-start-page="${m.startPage || 1}">
      <span class="m-drawer__num">${arNum(m.number)}</span>
      <span class="m-drawer__name">${esc(m.name)}<small>${rev} · ${arNum(m.numberOfAyahs)} آية</small></span>
      <span class="m-drawer__meta">${arNum(m.startPage || '')}</span>
    </button>`;
  }
  function renderDrawerList(filter = '') {
    const list = el('[data-m-list]');
    if (!list) return;
    const raw = String(filter || '').trim();
    const q = normAr(raw);
    if (q) {
      const hits = meta.surahs.filter(m =>
        String(m.number) === raw ||
        normAr(m.name).includes(q) ||
        m.englishName.toLowerCase().includes(raw.toLowerCase())
      );
      list.innerHTML = hits.length ? hits.map(surahRowHtml).join('') : '<p class="m-muted m-marks__empty">لا توجد سور مطابقة.</p>';
      return;
    }
    const placed = new Set();
    let html = '';
    for (const d of juzData) {
      html += `<button type="button" class="m-juzhead" data-m-juz-go="${d.page}"><span>الجزء ${arNum(d.j)}</span><span class="m-juzhead__p">${arNum(d.page)}</span></button>`;
      meta.surahs.filter(m => !placed.has(m.number) && (Number(m.startJuz) || 1) === d.j).forEach(m => {
        placed.add(m.number);
        html += surahRowHtml(m);
      });
    }
    meta.surahs.filter(m => !placed.has(m.number)).forEach(m => { html += surahRowHtml(m); });
    list.innerHTML = html || '<p class="m-muted m-marks__empty">لا توجد بيانات.</p>';
  }
  function renderJuzList() {
    const host = el('[data-m-juz-list]');
    if (!host) return;
    if (!juzData.length) { host.innerHTML = '<p class="m-muted m-marks__empty">بيانات الأجزاء غير متاحة.</p>'; return; }
    host.innerHTML = juzData.map(d => {
      const sm = meta.surahs[d.surah - 1];
      const active = state.curJuz === d.j ? ' is-active' : '';
      return `<button type="button" class="m-juzrow${active}" data-m-juz-go="${d.page}">
        <span class="m-drawer__num">${arNum(d.j)}</span>
        <span class="m-drawer__name"><span class="m-juzrow__text">${esc(d.text)}…</span><small>${esc(sm ? sm.name : '')} · آية ${arNum(d.ayah)}</small></span>
        <span class="m-drawer__meta">${arNum(d.page)}</span>
      </button>`;
    }).join('');
  }
  function renderMarksList() {
    const host = el('[data-m-marks-list]');
    if (!host) return;
    const last = readLast();
    let html = '';
    if (last && Number(last.page) >= 1) {
      const p = clamp(last.page, 1, 604);
      html += `<p class="m-marks__head">القراءة الحالية</p>
        <button type="button" class="m-markrow__go" data-m-mark-current="${p}">
          <span class="m-drawer__num">▶</span>
          <span class="m-drawer__name">صفحة ${arNum(p)} · ${esc(surahOfPage(p).name)}<small>اضغط للمتابعة من حيث توقفت</small></span>
          <span class="m-drawer__meta">${arNum(p)}</span>
        </button>`;
    }
    html += '<p class="m-marks__head">علامات الصفحات</p>';
    if (!marks.pages.length) {
      html += '<p class="m-muted m-marks__empty">لا توجد علامات صفحات بعد — من الإعدادات اضغط «حفظ علامة لهذه الصفحة».</p>';
    } else {
      html += [...marks.pages].sort((a, b) => a - b).map(p =>
        `<div class="m-markrow">
          <button type="button" class="m-markrow__go" data-m-mark-page="${p}">
            <span class="m-drawer__num">${arNum(p)}</span>
            <span class="m-drawer__name">${esc(surahOfPage(p).name)}<small>الجزء ${arNum(juzOfPage(p))}</small></span>
            <span class="m-drawer__meta">${arNum(p)}</span>
          </button>
          <button type="button" class="m-markrow__del" data-m-mark-del-page="${p}" aria-label="حذف علامة الصفحة" title="حذف">✕</button>
        </div>`).join('');
    }
    html += '<p class="m-marks__head">علامات الآيات</p>';
    if (!marks.ayahs.length) {
      html += '<p class="m-muted m-marks__empty">لا توجد علامات آيات بعد — اضغط على أي آية ثم «حفظ علامة».</p>';
    } else {
      html += [...marks.ayahs].sort((a, b) => a.g - b.g).map(m => {
        const sm = meta.surahs[m.s - 1];
        return `<div class="m-markrow">
          <button type="button" class="m-markrow__go" data-m-mark-ayah="${m.g}">
            <span class="m-drawer__num">${arNum(m.a)}</span>
            <span class="m-drawer__name">${esc(sm ? sm.name : '')}<small>آية ${arNum(m.a)}${m.p ? ' · صفحة ' + arNum(m.p) : ''}</small></span>
            <span class="m-drawer__meta">${arNum(m.p || '')}</span>
          </button>
          <button type="button" class="m-markrow__del" data-m-mark-del-ayah="${m.g}" aria-label="حذف علامة الآية" title="حذف">✕</button>
        </div>`;
      }).join('');
    }
    host.innerHTML = html;
  }

  // ---- full-text search across all 6,236 ayahs (Arabic + English) ----
  let qRows = null, qNorm = null, qToken = 0;
  async function loadQIndex() {
    if (!qRows) {
      qRows = await load('search.json');
      qNorm = qRows.map(r => normAr(r[3]) + '\u0001' + normAr(r[4]));
    }
    return qRows;
  }
  async function runQSearch(raw) {
    const qr = el('[data-m-qresults]'), qh = el('[data-m-qhead]'), list = el('[data-m-list]');
    if (!qr || !qh || !list) return;
    const nq = normAr(String(raw || '').trim());
    if (nq.length < 2) {
      qToken++;
      qr.hidden = true; qh.hidden = true; qr.innerHTML = '';
      list.hidden = false;
      return;
    }
    const token = ++qToken;
    qh.hidden = false; qh.textContent = 'جارٍ البحث في القرآن…';
    qr.hidden = true; list.hidden = true;
    let rows;
    try { rows = await loadQIndex(); }
    catch (e) { if (token === qToken) qh.textContent = 'تعذّر تحميل فهرس البحث.'; return; }
    if (token !== qToken) return;
    const hits = [];
    let total = 0;
    for (let i = 0; i < rows.length; i++) {
      if (!qNorm[i].includes(nq)) continue;
      total++;
      if (hits.length < 40) hits.push(rows[i]);
    }
    if (token !== qToken) return;
    if (!total) {
      qh.textContent = `لا نتائج لـ «${String(raw).trim()}»`;
      qr.hidden = true; qr.innerHTML = '';
      list.hidden = true;
      return;
    }
    qh.textContent = `${arNum(total)} نتيجة${total > 40 ? ' — أول ' + arNum(40) : ''}`;
    qr.innerHTML = hits.map(r => {
      const g = Number(r[0]), s = Number(r[1]), a = Number(r[2]);
      const name = (meta.surahs[s - 1] && meta.surahs[s - 1].name) || '';
      const snip = String(r[3] || '').replace(/\s+/g, ' ').slice(0, 90);
      return `<button type="button" class="m-drawer__item" data-m-go-g="${g}">
        <span class="m-drawer__num">${arNum(a)}</span>
        <span class="m-drawer__name">${esc(name)}</span>
        <span class="m-drawer__meta">${esc(snip)}…</span>
      </button>`;
    }).join('');
    qr.hidden = false;
  }

  // ---- ayah bottom sheet ----
  const sheet = { data: null, tab: 'tafsir' };
  const sheetEl = () => el('[data-m-sheet]');
  function sheetOpen() { const s = sheetEl(); return !!s && !s.hidden; }

  function ayahPlainText(node) {
    const t = node && node.querySelector('.m-ayah__text');
    if (!t) return '';
    let out = '';
    t.childNodes.forEach(n => {
      if (n.nodeType === 3) out += n.textContent;
      else if (n.nodeType === 1 && !n.classList.contains('m-ayah__num')) out += n.textContent;
    });
    return out.replace(/\s+/g, ' ').trim();
  }
  function setSheetTab(tab) {
    sheet.tab = tab || 'tafsir';
    els('[data-m-sheet-tab]').forEach(b => {
      const on = b.getAttribute('data-m-sheet-tab') === sheet.tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    els('[data-m-sheet-panel]').forEach(p => { p.hidden = p.getAttribute('data-m-sheet-panel') !== sheet.tab; });
  }
  function renderSheetTranslation() {
    if (!sheet.data) return;
    const list = meta.translations.slice(1);
    const idx = clamp(state.trLang, 0, Math.max(0, list.length - 1));
    const tr = list[idx] || {};
    const body = el('[data-m-sheet-tr]');
    if (body) {
      body.textContent = sheet.data.tr[idx] || '—';
      body.dir = ['ar', 'ur'].includes(tr.code) ? 'rtl' : 'ltr';
    }
  }
  function showSheet() {
    const bd = el('[data-m-sheet-backdrop]'), sh = sheetEl();
    if (!bd || !sh) return;
    const wasHidden = sh.hidden;
    bd.hidden = false; sh.hidden = false;
    if (wasHidden) requestAnimationFrame(() => { bd.classList.add('is-open'); sh.classList.add('is-open'); });
    else { bd.classList.add('is-open'); sh.classList.add('is-open'); }
  }
  function closeSheet(opts = {}) {
    const bd = el('[data-m-sheet-backdrop]'), sh = sheetEl();
    if (!sh || sh.hidden) return;
    if (bd) bd.classList.remove('is-open');
    sh.classList.remove('is-open');
    sheet.data = null;
    setTimeout(() => {
      if (sh.classList.contains('is-open')) return;
      sh.hidden = true;
      if (bd) bd.hidden = true;
      if (opts.restoreBar !== false && selectedNode) showAybar(selectedNode);
    }, 200);
  }
  // ---- Tafsir editions: built-in Muyassar + on-device downloaded packs ----
  const TAFSIR_EDITIONS = [
    { id: 'ar.muyassar', name: 'التفسير الميسر', builtin: true },
    { id: 'ar.jalalayn', name: 'تفسير الجلالين' },
    { id: 'ar.miqbas', name: 'تنوير المقباس من تفسير ابن عباس' },
    { id: 'ar.baghawi', name: 'تفسير البغوي' },
    { id: 'ar.waseet', name: 'التفسير الوسيط للطنطاوي' },
    { id: 'ar.qurtubi', name: 'تفسير القرطبي' }
  ];
  const tafsirPacks = new Map();
  const tafsirDownloaded = new Set();
  let pendingTafsirId = null;
  let tafsirDbPromise = null;

  function tafsirDb() {
    if (tafsirDbPromise) return tafsirDbPromise;
    tafsirDbPromise = new Promise((resolve, reject) => {
      let req;
      try { req = indexedDB.open('qb-mushaf-db', 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('tafsir')) db.createObjectStore('tafsir', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return tafsirDbPromise;
  }
  function idbTafsirAll() {
    return tafsirDb().then(db => new Promise((res, rej) => {
      const rq = db.transaction('tafsir', 'readonly').objectStore('tafsir').getAll();
      rq.onsuccess = () => res(rq.result || []);
      rq.onerror = () => rej(rq.error);
    }));
  }
  function idbTafsirPut(pack) {
    return tafsirDb().then(db => new Promise((res, rej) => {
      const tx = db.transaction('tafsir', 'readwrite');
      tx.objectStore('tafsir').put(pack);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    }));
  }
  function idbTafsirDel(id) {
    return tafsirDb().then(db => new Promise((res, rej) => {
      const tx = db.transaction('tafsir', 'readwrite');
      tx.objectStore('tafsir').delete(id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    }));
  }
  async function initTafsirStore() {
    try {
      const all = await idbTafsirAll();
      for (const p of all) {
        if (p && p.id && Array.isArray(p.surahs ? Object.keys(p.surahs) : null)) {
          tafsirPacks.set(p.id, p);
          tafsirDownloaded.add(p.id);
        }
      }
    } catch { /* private mode / unavailable: downloads stay in-memory */ }
    if (!TAFSIR_EDITIONS.some(e => e.id === state.tafsirEdition)) state.tafsirEdition = 'ar.muyassar';
    if (state.tafsirEdition !== 'ar.muyassar' && !tafsirPacks.has(state.tafsirEdition)) state.tafsirEdition = 'ar.muyassar';
  }
  function tafsirFor(surah, ayah, fallback) {
    const id = state.tafsirEdition || 'ar.muyassar';
    if (!id || id === 'ar.muyassar') return fallback || '';
    const pack = tafsirPacks.get(id);
    const t = pack && pack.surahs ? pack.surahs[String(surah)]?.[ayah - 1] : '';
    return (t && String(t).trim()) ? String(t) : (fallback || '');
  }
  function updateTafsirSelectOptions() {
    const sel = el('[data-m-tafsir-edition]');
    if (!sel) return;
    const cur = state.tafsirEdition || 'ar.muyassar';
    sel.innerHTML = TAFSIR_EDITIONS.map(e => {
      const suffix = e.builtin ? ' (مدمج)' : (tafsirDownloaded.has(e.id) ? ' (مُنزَّل ✓)' : ' (تنزيل)');
      return `<option value="${esc(e.id)}">${esc(e.name)}${suffix}</option>`;
    }).join('');
    sel.value = TAFSIR_EDITIONS.some(e => e.id === cur) ? cur : 'ar.muyassar';
  }
  function refreshTafsirDlRow() {
    const row = el('[data-m-tafsir-dl]');
    if (!row) return;
    const selectedId = el('[data-m-tafsir-edition]')?.value;
    const id = pendingTafsirId || selectedId;
    const ed = TAFSIR_EDITIONS.find(e => e.id === id);
    const needDownload = !!(ed && !ed.builtin && !tafsirPacks.has(id));
    row.hidden = !needDownload;
    const msg = el('[data-m-tafsir-dl-msg]');
    const btn = el('[data-m-tafsir-dl-btn]');
    const rm = el('[data-m-tafsir-rm]');
    if (rm) rm.hidden = !(ed && !ed.builtin && tafsirDownloaded.has(id) && state.tafsirEdition === id);
    if (needDownload) {
      if (msg) msg.textContent = `«${ed.name}» غير محفوظ على جهازك — اضغط تنزيل ليُحفظ محليًا ويعمل دون اتصال.`;
      if (btn) { btn.disabled = false; btn.textContent = 'تنزيل التفسير'; }
    }
  }
  function renderActiveTafsir() {
    const box = el('[data-m-sheet-tafsir]');
    if (box && sheet.data) {
      box.textContent = tafsirFor(sheet.data.surah, sheet.data.ayah, sheet.data.tafsirRaw) || 'لا يتوفر تفسير لهذه الآية.';
    }
  }
  async function fetchTafsirPack(ed) {
    const res = await fetch(`https://api.alquran.cloud/v1/quran/${ed.id}`);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    const surahs = {};
    for (const s of (j.data?.surahs || [])) {
      surahs[String(s.number)] = (s.ayahs || []).map(a => String(a.text || ''));
    }
    return { id: ed.id, name: ed.name, savedAt: Date.now(), surahs };
  }

  async function openAyahSheet(node, opts = {}) {
    if (!node) return;
    const g = Number(node.getAttribute('data-g'));
    const surah = Number(node.getAttribute('data-surah'));
    const ayah = Number(node.getAttribute('data-ayah'));
    selectAyah(node, { showBar: false });
    hideAybar();
    if (opts.scroll) {
      try { node.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch {}
    }
    let row = null;
    try {
      const sData = await load(`surahs/${surah}.json`);
      row = (sData.ayahs || []).find(r => Number(r[0]) === g) || null;
    } catch {}
    const sm = meta.surahs[surah - 1] || {};
    const tafsirRaw = row ? clean(row[6]) : '';
    sheet.data = {
      g, surah, ayah,
      text: ayahPlainText(node),
      tafsirRaw,
      tafsir: tafsirFor(surah, ayah, tafsirRaw),
      tr: row ? meta.translations.slice(1).map((t, i) => row[7 + i] || '') : [],
      page: Number(node.getAttribute('data-page')) || state.page
    };
    const ref = el('[data-m-sheet-ref]');
    if (ref) ref.textContent = `${sm.name || ''} · آية ${arNum(ayah)}`;
    const ayahBox = el('[data-m-sheet-ayah]'); if (ayahBox) ayahBox.textContent = sheet.data.text;
    updateTafsirSelectOptions();
    refreshTafsirDlRow();
    const tafsirBox = el('[data-m-sheet-tafsir]'); if (tafsirBox) tafsirBox.textContent = sheet.data.tafsir || 'لا يتوفر تفسير لهذه الآية.';
    const sel = el('[data-m-sheet-lang]'); if (sel) sel.value = String(clamp(state.trLang, 0, Math.max(0, meta.translations.length - 2)));
    renderSheetTranslation();
    const spos = el('[data-m-sheet-pos]');
    if (spos) spos.textContent = `الآية ${arNum(ayah)} من ${arNum(sm.numberOfAyahs || '')}`;
    syncMarkUi();
    setSheetTab(sheet.tab || 'tafsir');
    showSheet();
  }
  async function sheetStep(dir) {
    if (!sheet.data) return;
    const nodes = [...root.querySelectorAll('.m-ayah')];
    const idx = nodes.findIndex(n => Number(n.getAttribute('data-g')) === sheet.data.g);
    const next = nodes[idx + dir];
    if (next) { openAyahSheet(next, { scroll: true }); return; }
    const ng = sheet.data.g + dir;
    if (ng < 1 || ng > 6236) return;
    const curTab = sheet.tab;
    await openPage(pageOfGlobal(ng), { showBar: false });
    const node = root.querySelector(`.m-ayah[data-g="${ng}"]`);
    if (node) {
      try { node.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch {}
      sheet.tab = curTab;
      openAyahSheet(node);
    }
  }


  // ---- audio player + memorization tools ----
  const play = {
    visible: false,
    mode: 'single', // 'single' | 'seq' | 'range'
    g: null, surah: null, ayah: null,
    range: null, // { surah, fromAyah, toAyah, fromG, toG }
    repeatDone: 0,
    token: 0
  };

  function firstAyahOnPage() {
    const n = root.querySelector('.m-ayah');
    return n ? Number(n.getAttribute('data-g')) : null;
  }
  function setPlayingHighlight(g) {
    root.querySelectorAll('.m-ayah.is-playing').forEach(n => n.classList.remove('is-playing'));
    if (g == null) return;
    const node = root.querySelector(`.m-ayah[data-g="${g}"]`);
    if (node) node.classList.add('is-playing');
  }
  function ensureVisible(node) {
    const r = reader();
    if (!r || !node) return;
    const nr = node.getBoundingClientRect(), rr = r.getBoundingClientRect();
    if (nr.top < rr.top + 12 || nr.bottom > rr.bottom - 12) {
      try { node.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch {}
    }
  }
  function rangeSurahContext() {
    if (play.g && play.surah) return play.surah;
    if (selectedNode) {
      const s = Number(selectedNode.getAttribute('data-surah'));
      if (s) return s;
    }
    return surahOfPage(state.page).number;
  }
  function updateRangeLabel() {
    const label = el('[data-m-range-label]');
    if (!label || !meta) return;
    const s = rangeSurahContext();
    const sm = meta.surahs[s - 1];
    label.textContent = `نطاق الحفظ في ${sm ? sm.name : ''} (من آية إلى آية)`;
    const from = el('[data-m-range-from]'), to = el('[data-m-range-to]');
    if (sm) {
      [from, to].forEach(inp => { if (inp) { inp.max = String(sm.numberOfAyahs); inp.min = '1'; } });
    }
  }
  function updateRangeInputs() {
    const from = el('[data-m-range-from]'), to = el('[data-m-range-to]');
    if (!from || !to) return;
    if (play.range) {
      from.value = String(play.range.fromAyah);
      to.value = String(play.range.toAyah);
    }
  }
  function syncPlayerUi() {
    const p = el('[data-m-player]');
    if (p) p.hidden = !play.visible;
    root.classList.toggle('has-player', !!play.visible);
    const a = audio();
    const paused = !a || a.paused;
    if (play.g && play.surah) {
      const sm = meta && meta.surahs[play.surah - 1];
      const ref = el('[data-m-player-ref]');
      if (ref) ref.textContent = `${sm ? sm.name : ''} · آية ${arNum(play.ayah)}`;
    }
    const rec = el('[data-m-player-reciter]');
    if (rec && meta) rec.textContent = reciter().name;
    const toggle = el('[data-m-audio-toggle]');
    if (toggle) {
      toggle.textContent = !paused && play.g ? '⏸' : '▶';
      toggle.setAttribute('aria-label', !paused && play.g ? 'إيقاف مؤقت' : 'تشغيل');
    }
    const topPlay = el('[data-m-play-surah]');
    if (topPlay) {
      const seqPlaying = play.visible && play.mode === 'seq' && play.g && !paused;
      topPlay.textContent = seqPlaying ? '⏸' : '▶';
      const rn = meta ? reciter().name : '';
      topPlay.title = `استماع من بداية الصفحة — ${rn}`;
      topPlay.setAttribute('aria-label', topPlay.title);
    }
    updateRangeLabel();
    requestAnimationFrame(positionAybar);
  }
  function updateRangeInputsOnOpen() {
    const p = el('[data-m-player-opts]');
    if (p && !p.hidden) updateRangeInputs();
  }

  async function startGlobal(g, opts = {}) {
    if (!meta) return;
    g = clamp(g, 1, 6236);
    const mode = opts.mode || play.mode || 'single';
    if (opts.range !== undefined) play.range = opts.range;
    if (mode !== 'range') play.range = opts.keepRange ? play.range : null;
    const token = ++play.token;
    const sa = surahAyahOf(g);
    play.mode = mode;
    play.g = g;
    play.surah = sa.surah;
    play.ayah = sa.ayah;
    play.repeatDone = 0;
    play.visible = true;
    const targetPage = pageOfGlobal(g);
    if (state.page !== targetPage) {
      await openPage(targetPage, { focusG: g, showBar: false });
      if (token !== play.token) return;
    } else {
      const node = root.querySelector(`.m-ayah[data-g="${g}"]`);
      if (node) ensureVisible(node);
    }
    setPlayingHighlight(g);
    syncPlayerUi();
    const a = audio();
    if (!a) return;
    a.src = audioUrl(sa.surah, sa.ayah);
    a.playbackRate = state.speed;
    try {
      const pr = a.play();
      if (pr && pr.catch) pr.catch(() => {});
    } catch {}
  }

  function stopPlayback(opts = {}) {
    play.token++;
    const a = audio();
    if (a) a.pause();
    setPlayingHighlight(null);
    if (!opts.keepVisible) {
      play.visible = false;
      play.g = null; play.surah = null; play.ayah = null;
      play.range = null; play.repeatDone = 0;
      if (a) {
        try { a.removeAttribute('src'); a.load(); } catch {}
      }
      setPlayerOptions(false);
    }
    syncPlayerUi();
  }

  function togglePlayPause() {
    const a = audio();
    if (!a) return;
    if (!play.g) {
      const first = firstAyahOnPage();
      if (first) startGlobal(first, { mode: 'single' });
      return;
    }
    if (a.getAttribute('src') && !a.paused) {
      a.pause();
      return;
    }
    if (a.getAttribute('src') && !a.error) {
      if (a.ended || (a.duration && a.currentTime >= a.duration - 0.05)) {
        try { a.currentTime = 0; } catch {}
      }
      a.playbackRate = state.speed;
      try {
        const pr = a.play();
        if (pr && pr.catch) pr.catch(() => {});
      } catch {}
      syncPlayerUi();
      return;
    }
    startGlobal(play.g, { mode: play.mode, keepRange: true });
  }

  function playStep(dir) {
    let g = play.g;
    if (!g) {
      g = selectedG || firstAyahOnPage();
      if (!g) return;
    }
    if (play.mode === 'range' && play.range) {
      const next = g + dir;
      if (next < play.range.fromG || next > play.range.toG) return;
      startGlobal(next, { mode: 'range' });
      return;
    }
    const next = clamp(g + dir, 1, 6236);
    if (next === g) return;
    startGlobal(next, { mode: play.mode });
  }

  function handleEnded() {
    if (!play.g) { syncPlayerUi(); return; }
    const rep = Number(state.repeat);
    if (rep === -1 || play.repeatDone < rep) {
      play.repeatDone++;
      const a = audio();
      if (a) {
        try { a.currentTime = 0; } catch {}
        a.playbackRate = state.speed;
        try {
          const pr = a.play();
          if (pr && pr.catch) pr.catch(() => {});
        } catch {}
      }
      syncPlayerUi();
      return;
    }
    play.repeatDone = 0;
    if (play.mode === 'range' && play.range) {
      const next = play.g + 1;
      if (next <= play.range.toG) startGlobal(next, { mode: 'range' });
      else if (state.repeatRange) startGlobal(play.range.fromG, { mode: 'range' });
      else stopPlayback({ keepVisible: true });
      return;
    }
    if (play.mode === 'seq' || state.autoNext) {
      const next = play.g + 1;
      if (next <= 6236) startGlobal(next, { mode: play.mode });
      else stopPlayback({ keepVisible: true });
    } else {
      stopPlayback({ keepVisible: true });
    }
  }

  function togglePageListen() {
    const a = audio();
    if (!a || !meta) return;
    // An active page-listening session toggles pause/resume only while its
    // ayah is still on the page the user is viewing; after manual navigation
    // the topbar button starts listening from the currently viewed page.
    const sessionOnThisPage = play.g && pageOfGlobal(play.g) === state.page;
    if (play.visible && play.mode === 'seq' && play.g && sessionOnThisPage && a.getAttribute('src')) {
      if (a.paused) {
        if (a.ended) { try { a.currentTime = 0; } catch {} }
        a.playbackRate = state.speed;
        try {
          const pr = a.play();
          if (pr && pr.catch) pr.catch(() => {});
        } catch {}
      } else {
        a.pause();
      }
      return;
    }
    startPageListen();
  }

  // ---- choose where page listening starts (page top vs a surah boundary) ----
  function buildPageStartChoices() {
    const rows = currentRows || [];
    const choices = [];
    const firstRow = rows[0];
    if (firstRow) {
      const g0 = Number(firstRow[0]), s0 = Number(firstRow[2]), a0 = Number(firstRow[3]);
      const sm0 = meta.surahs[s0 - 1];
      choices.push({
        g: g0,
        icon: '▤',
        title: 'أول الصفحة',
        sub: `${sm0 ? sm0.name : ''} · آية ${arNum(a0)}`
      });
    }
    rows.forEach((row) => {
      const g = Number(row[0]), s = Number(row[2]), a = Number(row[3]);
      if (a !== 1 || choices.some(c => c.g === g)) return;
      const sm = meta.surahs[s - 1];
      const j = Number(row[4]) || juzOfPage(state.page);
      choices.push({
        g,
        icon: '▶',
        title: `بداية سورة ${sm ? sm.name : ''}`,
        sub: `الآية ١ · الجزء ${arNum(j)}`
      });
    });
    return choices;
  }

  function startPageListen() {
    if (!meta) return;
    const choices = buildPageStartChoices();
    if (!choices.length) return;
    if (choices.length === 1) { startGlobal(choices[0].g, { mode: 'seq' }); return; }
    openPlayChooser(choices);
  }

  function chooserEl() { return el('[data-m-chooser]'); }
  function openPlayChooser(choices) {
    const c = chooserEl(), bd = el('[data-m-chooser-backdrop]');
    const list = el('[data-m-chooser-list]'), sub = el('[data-m-chooser-sub]');
    if (!c || !list) { startGlobal(choices[0].g, { mode: 'seq' }); return; }
    playChooser.choices = choices;
    if (sub) sub.textContent = `صفحة ${arNum(state.page)} — اختر نقطة بداية التلاوة`;
    list.innerHTML = choices.map((ch, i) => `
      <button type="button" class="m-chooser__item" data-m-chooser-i="${i}">
        <span class="m-chooser__item-ic" aria-hidden="true">${ch.icon || '▶'}</span>
        <span class="m-chooser__item-body">
          <strong>${esc(ch.title)}</strong>
          <small>${esc(ch.sub || '')}</small>
        </span>
      </button>`).join('');
    c.hidden = false;
    if (bd) bd.hidden = false;
    requestAnimationFrame(() => {
      c.classList.add('is-open');
      if (bd) bd.classList.add('is-open');
      const firstBtn = c.querySelector('[data-m-chooser-i]');
      if (firstBtn) { try { firstBtn.focus({ preventScroll: true }); } catch {} }
    });
  }
  function closePlayChooser() {
    const c = chooserEl(), bd = el('[data-m-chooser-backdrop]');
    if (c) { c.classList.remove('is-open'); setTimeout(() => { if (!c.classList.contains('is-open')) c.hidden = true; }, 180); }
    if (bd) { bd.classList.remove('is-open'); setTimeout(() => { if (!bd.classList.contains('is-open')) bd.hidden = true; }, 180); }
    playChooser.choices = [];
  }
  const playChooser = { choices: [] };

  // ---- player options panel ----
  function setPlayerOptions(open, focusReciter) {
    const popts = el('[data-m-player-opts]');
    const po = el('[data-m-player-options]');
    if (!popts || !po) return;
    popts.hidden = !open;
    po.setAttribute('aria-expanded', String(open));
    const ar = el('[data-m-player-options-ar]');
    if (ar) ar.textContent = open ? '▴' : '▾';
    if (open) {
      updateRangeInputs();
      requestAnimationFrame(() => {
        positionAybar();
        updateRangeInputs();
        if (focusReciter) {
          const r = popts.querySelector('[data-m-reciter]');
          if (r) { try { r.focus(); } catch {} }
        }
      });
    } else {
      requestAnimationFrame(positionAybar);
    }
  }

  function applyRange() {
    if (!meta) return;
    const fromIn = el('[data-m-range-from]'), toIn = el('[data-m-range-to]');
    if (!fromIn || !toIn) return;
    let fromA = Math.round(Number(fromIn.value));
    let toA = Math.round(Number(toIn.value));
    if (!fromA || !toA) return;
    const s = rangeSurahContext();
    const sm = meta.surahs[s - 1];
    if (!sm) return;
    fromA = clamp(fromA, 1, sm.numberOfAyahs);
    toA = clamp(toA, 1, sm.numberOfAyahs);
    if (fromA > toA) { const t = fromA; fromA = toA; toA = t; }
    const range = { surah: s, fromAyah: fromA, toAyah: toA, fromG: globalOf(s, fromA), toG: globalOf(s, toA) };
    fromIn.value = String(fromA);
    toIn.value = String(toA);
    startGlobal(range.fromG, { mode: 'range', range });
  }
  function clearRange() {
    const fromIn = el('[data-m-range-from]'), toIn = el('[data-m-range-to]');
    if (fromIn) fromIn.value = '';
    if (toIn) toIn.value = '';
    play.range = null;
    if (play.mode === 'range') play.mode = 'single';
    syncPlayerUi();
  }

  // ---- theme / settings sync ----
  function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function setTheme(t) {
    const theme = t === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('qb-theme', theme); } catch {}
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#161616' : '#3a3a38');
    syncSettingsUi();
  }
  function closeSettings() {
    const p = el('[data-m-settings]');
    if (!p || p.hidden) return;
    p.hidden = true;
    const b = el('[data-m-settings-toggle]');
    if (b) b.setAttribute('aria-expanded', 'false');
  }
  function toggleSettings() {
    const p = el('[data-m-settings]');
    if (!p) return;
    const open = p.hidden;
    p.hidden = !open;
    const b = el('[data-m-settings-toggle]');
    if (b) b.setAttribute('aria-expanded', String(open));
    if (open) {
      hideAybar();
      updateRangeLabel();
    }
  }
  function syncSettingsUi() {
    const theme = currentTheme();
    els('[data-m-theme-set]').forEach(b => {
      const on = b.getAttribute('data-m-theme-set') === theme;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const ff = el('[data-m-font-family]'); if (ff) ff.value = state.fontFamily;
    const tj = el('[data-m-tajweed]'); if (tj) tj.checked = !!state.tajweed;
    const tr = el('[data-m-translation]'); if (tr) tr.checked = !!state.translation;
    const trl = el('[data-m-translation-lang]');
    if (trl) {
      trl.hidden = !state.translation;
      trl.value = String(clamp(state.trLang, 0, Math.max(0, (meta ? meta.translations.length - 2 : 0))));
    }
    const tf = el('[data-m-tafsir]'); if (tf) tf.checked = !!state.tafsir;
    els('[data-m-reciter]').forEach(sel => { sel.value = state.reciter; });
    const rep = el('[data-m-repeat]'); if (rep) rep.value = String(state.repeat);
    const sp = el('[data-m-speed]'); if (sp) sp.value = String(state.speed);
    const an = el('[data-m-auto-next]'); if (an) an.checked = !!state.autoNext;
    const rr = el('[data-m-repeat-range]'); if (rr) rr.checked = !!state.repeatRange;
    els('[data-m-font-val]').forEach(n => { n.textContent = String(state.font); });
    updateRangeLabel();
  }
  function renderTech() {
    const src = el('[data-m-sources]');
    if (src) {
      const items = (meta.licenses || []).map(l => `<li>${esc(l.source)} — ${esc(l.license)}</li>`).join('');
      src.innerHTML = `<p>المصحف من مصادره الأصلية: AlQuran Cloud، cpfair/quran-tajweed (CC BY 4.0)، نص Tanzil، وتلاوة EveryAyah.</p><ul>${items}</ul>`;
    }
    const guide = el('[data-m-tajweed-guide]');
    if (guide) {
      guide.innerHTML = `<p>ألوان التجويد: ${(meta.tajweedRules || []).slice(0, 8).map(r => `<span class="tj tj-${esc(r.id)}">${esc(r.label)}</span>`).join(' · ')}</p>`;
    }
  }

  async function exportCurrent() {
    try {
      const p = state.page;
      const pData = await load(`pages/${p}.json`);
      const surahNos = [...new Set(pData.ayahs.map(r => Number(r[2])))];
      const gmap = await loadSurahTexts(surahNos);
      const lines = [`صفحة المصحف ${arNum(p)}`, 'الرواية: حفص عن عاصم — النص العثماني', ''];
      pData.ayahs.forEach((row) => {
        const [g, text, surah, ayah] = row;
        const mapped = gmap.get(Number(g)) || { text: clean(text) };
        let txt = clean(mapped.text);
        if (Number(ayah) === 1 && Number(surah) !== 1 && Number(surah) !== 9) txt = stripBasmala(txt, []).text;
        lines.push(`${txt} ﴿${arNum(ayah)}﴾`);
      });
      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `mushaf-page-${p}.txt`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) { /* ignore */ }
  }


  // ---- event bindings ----
  function bind() {
    el('[data-m-drawer-open]').addEventListener('click', () => openDrawer());
    el('[data-m-drawer-close]').addEventListener('click', closeDrawer);
    el('[data-m-backdrop]').addEventListener('click', closeDrawer);
    el('[data-m-settings-toggle]').addEventListener('click', toggleSettings);
    const sc = el('[data-m-settings-close]');
    if (sc) sc.addEventListener('click', closeSettings);
    el('[data-m-play-surah]').addEventListener('click', togglePageListen);

    document.addEventListener('click', (e) => {
      const p = el('[data-m-settings]');
      if (p && !p.hidden) {
        const tg = el('[data-m-settings-toggle]');
        if (!p.contains(e.target) && !(tg && tg.contains(e.target))) closeSettings();
      }
      const ab = el('[data-m-aybar]');
      if (ab && !ab.hidden) {
        if (!ab.contains(e.target) && !(e.target.closest && e.target.closest('.m-ayah'))) clearSelection();
      }
    });

    els('[data-m-theme-set]').forEach(b => b.addEventListener('click', () => setTheme(b.getAttribute('data-m-theme-set'))));
    root.querySelectorAll('[data-m-index-tab]').forEach(b => b.addEventListener('click', () => setIndexTab(b.getAttribute('data-m-index-tab'))));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const ch = chooserEl();
        if (ch && !ch.hidden) { closePlayChooser(); return; }
        if (sheetOpen()) { closeSheet(); return; }
        if (!el('[data-m-drawer]').hidden) { closeDrawer(); return; }
        const sp = el('[data-m-settings]');
        if (sp && !sp.hidden) { closeSettings(); return; }
        const ab = el('[data-m-aybar]');
        if (ab && !ab.hidden) { clearSelection(); return; }
        return;
      }
      const tag = (e.target && e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea' || e.altKey || e.ctrlKey || e.metaKey) return;
      const ch0 = chooserEl();
      if ((ch0 && !ch0.hidden) || sheetOpen() || !el('[data-m-drawer]').hidden) return;
      if (e.key === 'ArrowLeft' || e.key === 'PageDown') { e.preventDefault(); openPage(state.page + 1); }
      else if (e.key === 'ArrowRight' || e.key === 'PageUp') { e.preventDefault(); openPage(state.page - 1); }
    });

    const sIn = el('[data-m-search]');
    if (sIn) sIn.addEventListener('input', (e) => {
      const v = e.target.value;
      const qIn2 = el('[data-m-qsearch]');
      if (v && qIn2 && qIn2.value) { qIn2.value = ''; runQSearch(''); }
      renderDrawerList(v);
    });
    const qIn = el('[data-m-qsearch]');
    let qTimer = 0;
    if (qIn) qIn.addEventListener('input', (e) => {
      const v = e.target.value;
      if (v.trim().length >= 2) {
        const sIn2 = el('[data-m-search]');
        if (sIn2 && sIn2.value) { sIn2.value = ''; renderDrawerList(''); }
      }
      clearTimeout(qTimer);
      qTimer = setTimeout(() => runQSearch(v), 220);
    });

    el('[data-m-drawer]').addEventListener('click', async (e) => {
      const openS = e.target.closest('[data-m-open-surah]');
      if (openS) {
        const sNum = Number(openS.getAttribute('data-m-open-surah'));
        const sm = meta.surahs[sNum - 1];
        if (sm) await openPage(sm.startPage || 1, { focusG: globalOf(sNum, 1), showBar: false });
        return;
      }
      const goG = e.target.closest('[data-m-go-g]');
      if (goG) {
        const g = Number(goG.getAttribute('data-m-go-g'));
        await openPage(pageOfGlobal(g), { focusG: g });
        return;
      }
      const juzGo = e.target.closest('[data-m-juz-go]');
      if (juzGo) { openPage(Number(juzGo.getAttribute('data-m-juz-go'))); return; }
      const cur = e.target.closest('[data-m-mark-current]');
      if (cur) { openPage(Number(cur.getAttribute('data-m-mark-current'))); return; }
      const markPage = e.target.closest('[data-m-mark-page]');
      if (markPage) { openPage(Number(markPage.getAttribute('data-m-mark-page'))); return; }
      const markAyah = e.target.closest('[data-m-mark-ayah]');
      if (markAyah) {
        const g = Number(markAyah.getAttribute('data-m-mark-ayah'));
        await openPage(pageOfGlobal(g), { focusG: g });
        return;
      }
      const delPage = e.target.closest('[data-m-mark-del-page]');
      if (delPage) {
        togglePageMark(Number(delPage.getAttribute('data-m-mark-del-page')));
        renderMarksList(); syncMarkUi();
        return;
      }
      const delAyah = e.target.closest('[data-m-mark-del-ayah]');
      if (delAyah) {
        toggleAyahMark({ g: Number(delAyah.getAttribute('data-m-mark-del-ayah')) });
        renderMarksList(); syncMarkUi();
        return;
      }
    });

    const pageGo = el('[data-m-page-go]');
    if (pageGo) pageGo.addEventListener('click', () => openPage(clamp(el('[data-m-page-input]').value, 1, 604)));
    const pageInput = el('[data-m-page-input]');
    if (pageInput) pageInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') openPage(clamp(e.target.value, 1, 604)); });
    el('[data-m-prev]').addEventListener('click', () => openPage(state.page - 1));
    el('[data-m-next]').addEventListener('click', () => openPage(state.page + 1));

    // Settings panel
    const setFont = (next) => {
      state.font = clamp(Math.round(next), 18, 52);
      applyView();
      savePrefs();
    };
    root.querySelectorAll('[data-m-font-minus]').forEach(b => b.addEventListener('click', () => setFont(state.font - 2)));
    root.querySelectorAll('[data-m-font-plus]').forEach(b => b.addEventListener('click', () => setFont(state.font + 2)));
    const ff = el('[data-m-font-family]');
    if (ff) ff.addEventListener('change', (e) => { state.fontFamily = e.target.value; applyView(); savePrefs(); });
    const tj = el('[data-m-tajweed]');
    if (tj) tj.addEventListener('change', (e) => { state.tajweed = e.target.checked; savePrefs(); renderPage({ keepSelected: true }); });
    const tf = el('[data-m-tafsir]');
    if (tf) tf.addEventListener('change', (e) => { state.tafsir = e.target.checked; savePrefs(); renderPage({ keepSelected: true }); });
    const tr = el('[data-m-translation]');
    if (tr) tr.addEventListener('change', (e) => {
      state.translation = e.target.checked;
      savePrefs();
      syncSettingsUi();
      renderPage({ keepSelected: true });
    });
    const trl = el('[data-m-translation-lang]');
    if (trl) trl.addEventListener('change', (e) => {
      state.trLang = Number(e.target.value) || 0;
      savePrefs();
      const sl = el('[data-m-sheet-lang]'); if (sl) sl.value = String(state.trLang);
      renderPage({ keepSelected: true });
    });
    const bp = el('[data-m-bookmark-page]');
    if (bp) bp.addEventListener('click', () => {
      togglePageMark(state.page);
      syncMarkUi();
      if (indexTab === 'marks' && !el('[data-m-drawer]').hidden) renderMarksList();
    });
    const ex = el('[data-m-export]');
    if (ex) ex.addEventListener('click', exportCurrent);

    // Player
    const ap = el('[data-m-audio-prev]'); if (ap) ap.addEventListener('click', () => playStep(-1));
    const an = el('[data-m-audio-next]'); if (an) an.addEventListener('click', () => playStep(1));
    const at = el('[data-m-audio-toggle]'); if (at) at.addEventListener('click', togglePlayPause);
    const pc = el('[data-m-player-close]');
    if (pc) pc.addEventListener('click', () => stopPlayback());
    const po = el('[data-m-player-options]');
    const popts = el('[data-m-player-opts]');
    if (po && popts) po.addEventListener('click', () => setPlayerOptions(popts.hidden));
    const recOpen = el('[data-m-reciter-open]');
    if (recOpen) recOpen.addEventListener('click', () => setPlayerOptions(true, true));
    const onReciterChange = (e) => {
      state.reciter = e.target.value;
      savePrefs();
      syncSettingsUi();
      const a = audio();
      if (a && play.g && play.visible) {
        if (!a.paused && a.getAttribute('src')) {
          startGlobal(play.g, { mode: play.mode, keepRange: true });
        } else if (a.getAttribute('src')) {
          try { a.removeAttribute('src'); a.load(); } catch {}
          play.repeatDone = 0;
          syncPlayerUi();
        }
      } else {
        syncPlayerUi();
      }
    };
    els('[data-m-reciter]').forEach(sel => sel.addEventListener('change', onReciterChange));

    // Play-start chooser (page top vs surah boundary)
    const chooser = chooserEl();
    if (chooser) chooser.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-m-chooser-close]');
      if (closeBtn) { closePlayChooser(); return; }
      const item = e.target.closest('[data-m-chooser-i]');
      if (item) {
        const i = Number(item.getAttribute('data-m-chooser-i'));
        const choice = playChooser.choices[i];
        closePlayChooser();
        if (choice) startGlobal(choice.g, { mode: 'seq' });
      }
    });
    const chooserBd = el('[data-m-chooser-backdrop]');
    if (chooserBd) chooserBd.addEventListener('click', closePlayChooser);
    const rep = el('[data-m-repeat]');
    if (rep) rep.addEventListener('change', (e) => { state.repeat = Number(e.target.value); savePrefs(); });
    const spd = el('[data-m-speed]');
    if (spd) spd.addEventListener('change', (e) => {
      state.speed = Number(e.target.value) || 1;
      const a = audio();
      if (a) { try { a.playbackRate = state.speed; a.defaultPlaybackRate = state.speed; } catch {} }
      savePrefs();
    });
    const autoN = el('[data-m-auto-next]');
    if (autoN) autoN.addEventListener('change', (e) => { state.autoNext = e.target.checked; savePrefs(); });
    const repR = el('[data-m-repeat-range]');
    if (repR) repR.addEventListener('change', (e) => { state.repeatRange = e.target.checked; savePrefs(); });
    const rApply = el('[data-m-range-apply]');
    if (rApply) rApply.addEventListener('click', applyRange);
    const rClear = el('[data-m-range-clear]');
    if (rClear) rClear.addEventListener('click', clearRange);
    ['[data-m-range-from]', '[data-m-range-to]'].forEach(sel => {
      const inp = el(sel);
      if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applyRange(); } });
    });

    // Reader body: surah-header play + ayah selection
    el('[data-m-body]').addEventListener('click', (e) => {
      const surahPlay = e.target.closest('[data-m-play-surah-start]');
      if (surahPlay) {
        e.stopPropagation();
        const s = Number(surahPlay.getAttribute('data-m-play-surah-start'));
        if (s) startGlobal(globalOf(s, 1), { mode: 'seq' });
        return;
      }
      const ayah = e.target.closest('.m-ayah');
      if (ayah) selectAyah(ayah);
      else if (!sheetOpen()) clearSelection();
    });
    el('[data-m-body]').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const ayah = e.target.closest && e.target.closest('.m-ayah');
      if (!ayah) return;
      e.preventDefault();
      selectAyah(ayah);
    });

    // Floating ayah toolbar
    const abPlay = el('[data-m-aybar-play]');
    if (abPlay) abPlay.addEventListener('click', () => {
      if (!selectedG) return;
      startGlobal(selectedG, { mode: 'single' });
    });
    const abTrans = el('[data-m-aybar-trans]');
    if (abTrans) abTrans.addEventListener('click', () => {
      if (!selectedNode) return;
      sheet.tab = 'translation';
      openAyahSheet(selectedNode);
    });
    const abMark = el('[data-m-aybar-mark]');
    if (abMark) abMark.addEventListener('click', () => {
      if (!selectedG || !selectedNode) return;
      toggleAyahMark({
        g: selectedG,
        s: Number(selectedNode.getAttribute('data-surah')),
        a: Number(selectedNode.getAttribute('data-ayah')),
        p: Number(selectedNode.getAttribute('data-page')) || state.page
      });
      syncMarkUi();
      if (indexTab === 'marks' && !el('[data-m-drawer]').hidden) renderMarksList();
    });
    const abMore = el('[data-m-aybar-more]');
    if (abMore) abMore.addEventListener('click', () => {
      if (!selectedNode) return;
      sheet.tab = 'actions';
      openAyahSheet(selectedNode);
    });

    // Ayah sheet
    const sh = sheetEl();
    if (sh) {
      sh.addEventListener('click', async (e) => {
        const tabBtn = e.target.closest('[data-m-sheet-tab]');
        if (tabBtn) { setSheetTab(tabBtn.getAttribute('data-m-sheet-tab')); return; }
        const closeBtn = e.target.closest('[data-m-sheet-close]');
        if (closeBtn) { closeSheet(); return; }
        if (e.target.closest('[data-m-sheet-prev]')) { sheetStep(-1); return; }
        if (e.target.closest('[data-m-sheet-next]')) { sheetStep(1); return; }
        const act = e.target.closest('[data-m-act]');
        if (act && sheet.data) {
          const a = act.getAttribute('data-m-act');
          const d = sheet.data;
          if (a === 'bookmark') {
            toggleAyahMark({ g: d.g, s: d.surah, a: d.ayah, p: d.page });
            updateSheetBookmarkBtnSafe();
            syncMarkUi();
            if (indexTab === 'marks' && !el('[data-m-drawer]').hidden) renderMarksList();
          } else if (a === 'play') {
            closeSheet({ restoreBar: false });
            startGlobal(d.g, { mode: 'single' });
          } else if (a === 'copy') {
            try {
              await navigator.clipboard.writeText(`${d.text} ﴿${arNum(d.ayah)}﴾`);
              act.textContent = '✓ تم النسخ';
              setTimeout(() => { if (act.getAttribute('data-m-act') === 'copy') act.textContent = '⧉ نسخ الآية'; }, 1200);
            } catch {}
          } else if (a === 'share') {
            const sm = meta.surahs[d.surah - 1];
            const text = `${d.text} ﴿${arNum(d.ayah)}﴾\n${sm ? sm.name : ''} — quranbook.org`;
            try {
              if (navigator.share) await navigator.share({ title: 'القرآن الكريم', text });
              else await navigator.clipboard.writeText(text);
              act.textContent = '✓ تمت المشاركة';
              setTimeout(() => { if (act.getAttribute('data-m-act') === 'share') act.textContent = '↗ مشاركة'; }, 1200);
            } catch {}
          }
        }
      });
      const langSel = el('[data-m-sheet-lang]');
      if (langSel) langSel.addEventListener('change', (e) => {
        state.trLang = Number(e.target.value) || 0;
        savePrefs();
        const sl = el('[data-m-translation-lang]');
        if (sl) sl.value = String(state.trLang);
        renderSheetTranslation();
        renderPage({ keepSelected: true }).then(() => { if (sheetOpen()) hideAybar(); });
      });
      const tafSel = el('[data-m-tafsir-edition]');
      if (tafSel) tafSel.addEventListener('change', (e) => {
        const id = e.target.value;
        const ed = TAFSIR_EDITIONS.find(x => x.id === id);
        if (!ed) return;
        if (ed.builtin || tafsirPacks.has(id)) {
          state.tafsirEdition = id;
          pendingTafsirId = null;
          savePrefs();
          updateTafsirSelectOptions();
          refreshTafsirDlRow();
          renderActiveTafsir();
          renderPage({ keepSelected: true });
        } else {
          pendingTafsirId = id;
          refreshTafsirDlRow();
        }
      });
      const tafDl = el('[data-m-tafsir-dl-btn]');
      if (tafDl) tafDl.addEventListener('click', async () => {
        const id = pendingTafsirId || el('[data-m-tafsir-edition]')?.value;
        const ed = TAFSIR_EDITIONS.find(x => x.id === id);
        const msg = el('[data-m-tafsir-dl-msg]');
        if (!ed || ed.builtin) return;
        const oldLabel = tafDl.textContent;
        tafDl.disabled = true;
        tafDl.textContent = 'جارٍ التنزيل…';
        try {
          const pack = await fetchTafsirPack(ed);
          try { await idbTafsirPut(pack); } catch { /* IDB unavailable: keep in memory */ }
          tafsirPacks.set(id, pack);
          tafsirDownloaded.add(id);
          state.tafsirEdition = id;
          pendingTafsirId = null;
          savePrefs();
          updateTafsirSelectOptions();
          refreshTafsirDlRow();
          renderActiveTafsir();
          renderPage({ keepSelected: true });
        } catch (err) {
          tafDl.disabled = false;
          tafDl.textContent = oldLabel;
          if (msg) msg.textContent = 'تعذّر تنزيل التفسير. تحقق من الاتصال ثم أعد المحاولة.';
        }
      });
      const tafRm = el('[data-m-tafsir-rm]');
      if (tafRm) tafRm.addEventListener('click', async () => {
        const id = state.tafsirEdition;
        if (!id || id === 'ar.muyassar') return;
        try { await idbTafsirDel(id); } catch {}
        tafsirPacks.delete(id);
        tafsirDownloaded.delete(id);
        state.tafsirEdition = 'ar.muyassar';
        pendingTafsirId = null;
        savePrefs();
        updateTafsirSelectOptions();
        refreshTafsirDlRow();
        renderActiveTafsir();
        renderPage({ keepSelected: true });
      });
      // swipe down on grab bar / header to close
      let sy = 0, dy = 0, dragging = false;
      const handles = [el('[data-m-sheet-grab]'), sh.querySelector('.m-sheet__head')].filter(Boolean);
      handles.forEach(h => {
        h.addEventListener('touchstart', (e) => { dragging = true; sy = e.touches[0].clientY; dy = 0; e.stopPropagation(); }, { passive: true });
        h.addEventListener('touchmove', (e) => {
          if (!dragging) return;
          dy = Math.max(0, e.touches[0].clientY - sy);
          sh.style.transition = 'none';
          sh.style.transform = `translateY(${dy}px)`;
        }, { passive: true });
        h.addEventListener('touchend', () => {
          if (!dragging) return;
          dragging = false;
          sh.style.transition = '';
          sh.style.transform = '';
          if (dy > 80) closeSheet();
        });
      });
    }
    const shBd = el('[data-m-sheet-backdrop]');
    if (shBd) shBd.addEventListener('click', () => closeSheet());

    const a = audio();
    if (a) {
      a.addEventListener('play', () => {
        if (play.g != null) setPlayingHighlight(play.g);
        syncPlayerUi();
      });
      a.addEventListener('pause', syncPlayerUi);
      a.addEventListener('ended', handleEnded);
      a.addEventListener('error', () => {
        if (!a.getAttribute('src')) return;
        stopPlayback({ keepVisible: true });
      });
    }
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => positionAybar());
      [el('[data-m-player]'), el('[data-m-pager]')].forEach(n => { if (n) ro.observe(n); });
    }
    window.addEventListener('resize', () => requestAnimationFrame(positionAybar));
  }

  function updateSheetBookmarkBtnSafe() {
    // syncMarkUi() updates the sheet bookmark button using sheet.data
    syncMarkUi();
  }

  // Deep links from articles / shared URLs:
  // ?surah=2 | ?page=293 | ?g=2141 | ?juz=30 | ?font=44 | ?tafsir=1 | ?translation=1
  function readDeepLink() {
    let q;
    try { q = new URLSearchParams(window.location.search); } catch { return null; }
    const out = {};
    const g = parseInt(q.get('g') || q.get('ayah'), 10);
    const surah = parseInt(q.get('surah'), 10);
    const juz = parseInt(q.get('juz'), 10);
    const page = parseInt(q.get('page'), 10);
    const font = parseInt(q.get('font') || q.get('size'), 10);
    if (font >= 18 && font <= 52) out.font = font;
    else if (q.get('size') === 'xl') out.font = 46;
    else if (q.get('size') === 'large') out.font = 40;
    if (q.get('tafsir') === '1') out.tafsir = true;
    if (q.get('translation') === '1' || q.get('tr') === '1') out.translation = true;
    if (g >= 1 && g <= 6236) { out.page = pageOfGlobal(g); out.focusG = g; }
    else if (surah >= 1 && surah <= 114) {
      const sm = meta.surahs[surah - 1];
      if (sm) { out.page = sm.startPage; out.focusG = globalOf(surah, 1); }
    } else if (juz >= 1 && juz <= 30) {
      const jd = (juzData || []).find(j => Number(j.j) === juz);
      if (jd) out.page = jd.page;
    } else if (page >= 1 && page <= 604) {
      out.page = page;
    }
    return Object.keys(out).length ? out : null;
  }
  function syncPageUrl(p) {
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('page', String(p));
      ['surah', 'juz', 'g', 'ayah'].forEach(k => u.searchParams.delete(k));
      window.history.replaceState(null, '', u.pathname + '?' + u.searchParams.toString());
    } catch {}
  }

  async function init() {
    try { meta = await load('meta.json'); }
    catch (e) {
      const wrap = el('[data-m-ayahs]');
      if (wrap) wrap.innerHTML = '<p class="m-muted">تعذر تحميل بيانات المصحف. تحقق من الاتصال ثم أعد المحاولة.</p>';
      return;
    }
    buildGlobalIndex();
    injectTajweedCss(meta.tajweedRules || []);
    const trOptions = meta.translations.slice(1).map((t, i) => `<option value="${i}">${esc(t.native)}</option>`).join('');
    const trSel = el('[data-m-translation-lang]'); if (trSel) trSel.innerHTML = trOptions;
    const sheetLang = el('[data-m-sheet-lang]'); if (sheetLang) sheetLang.innerHTML = trOptions;
    const recOptionsHtml = meta.reciters.map(r => `<option value="${esc(r.id)}">${esc(r.name)}${r.style ? ' — ' + esc(r.style) : ''}</option>`).join('');
    els('[data-m-reciter]').forEach(sel => { sel.innerHTML = recOptionsHtml; });
    state.trLang = clamp(state.trLang, 0, Math.max(0, meta.translations.length - 2));
    await initTafsirStore();
    updateTafsirSelectOptions();
    const deep = readDeepLink();
    if (deep) {
      if (deep.font) state.font = deep.font;
      if (deep.tafsir) state.tafsir = true;
      if (deep.translation) state.translation = true;
      if (deep.page) state.page = clamp(deep.page, 1, 604);
      savePrefs();
    }
    syncSettingsUi();
    renderTech();
    applyView();
    bind();
    setIndexTab('surahs');
    if (!deep || !deep.page) {
      const last = readLast();
      if (last && Number(last.page) >= 1) state.page = clamp(last.page, 1, 604);
    }
    await renderPage();
    if (deep && deep.focusG) focusAyahNode(deep.focusG, { showBar: false, scroll: true });
    saveLast();
    syncPlayerUi();
    positionAybar();
    syncPageUrl(state.page);
  }

  init();
})();
