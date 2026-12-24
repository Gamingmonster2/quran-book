// Quran Book Mushaf reader — simple UX for ordinary readers.
// Data pulled directly from upstream repositories (api.alquran.cloud, cpfair/quran-tajweed, everyayah.com).
(() => {
  const root = document.querySelector('[data-mushaf]');
  if (!root) return;

  const BASE = '/assets/data/mushaf/';
  const cache = new Map();
  let meta = null;
  let globalMap = null;
  let state = {
    mode: 'surah', surah: 1, page: 1,
    font: 34, tajweed: true, tafsir: false, translation: false, trLang: 0, reciter: 'alafasy',
    audioSurah: null, audioAyah: null, continuous: false
  };
  try { Object.assign(state, JSON.parse(localStorage.getItem('qb-mushaf-prefs') || '{}')); } catch {}

  const el = (sel) => root.querySelector(sel);
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clean = (v) => String(v || '').replace(/^\uFEFF/, '');
  const audio = () => el('[data-m-audio]');
  const savePrefs = () => {
    try {
      localStorage.setItem('qb-mushaf-prefs', JSON.stringify({
        font: state.font, tajweed: state.tajweed, tafsir: state.tafsir,
        translation: state.translation, trLang: state.trLang, reciter: state.reciter
      }));
    } catch {}
  };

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

  function reciter() { return meta.reciters.find(r => r.id === state.reciter) || meta.reciters[0]; }
  function audioUrl(surahNo, ayahNo) {
    return reciter().cdnPrefix + String(surahNo).padStart(3, '0') + String(ayahNo).padStart(3, '0') + '.mp3';
  }
  function syncAudioButtons() {
    const a = audio();
    const playing = a && !a.paused;
    const surahBtn = el('[data-m-play-surah]');
    if (surahBtn) surahBtn.textContent = playing && state.continuous ? '⏸' : '▶';
    root.querySelectorAll('[data-m-play-ayah]').forEach(b => {
      const s = Number(b.getAttribute('data-m-surah')) || state.surah;
      const ay = Number(b.getAttribute('data-m-play-ayah'));
      const active = playing && state.audioSurah === s && state.audioAyah === ay;
      b.textContent = active ? '⏸' : '▶';
      b.classList.toggle('is-playing', !!active);
    });
  }
  function playAyah(surahNo, ayahNo, continuous = false) {
    const a = audio();
    state.audioSurah = surahNo;
    state.audioAyah = ayahNo;
    state.continuous = continuous;
    a.src = audioUrl(surahNo, ayahNo);
    a.play().catch(() => {});
    syncAudioButtons();
  }
  function toggleSurahAudio() {
    const a = audio();
    if (state.continuous && !a.paused) { a.pause(); return; }
    playAyah(state.surah, 1, true);
  }

  async function buildGlobalMap() {
    if (globalMap) return globalMap;
    globalMap = new Map();
    let n = 1;
    for (const m of meta.surahs) {
      const [u, t] = await Promise.all([load(`uthmani/${m.number}.json`), load(`tajweed/${m.number}.json`)]);
      for (let i = 0; i < m.numberOfAyahs; i++) {
        globalMap.set(n + i, { text: clean(u.ayahs[i] || ''), anns: t.ayahs[i] || [] });
      }
      n += m.numberOfAyahs;
    }
    return globalMap;
  }

  function ayahHtml(text, anns, opts) {
    const { g, surah, ayah, tafsir, translation } = opts;
    const body = state.tajweed ? colorAyah(text, anns) : esc(clean(text));
    return `<div class="m-ayah" data-g="${g}">
      <div class="m-ayah__text">${body}<span class="m-ayah__num" aria-label="الآية ${ayah}">﴿${ayah}﴾</span></div>
      ${tafsir ? `<div class="m-ayah__note"><strong>التفسير:</strong> ${esc(tafsir)}</div>` : ''}
      ${translation ? `<div class="m-ayah__note m-ayah__note--tr" dir="${opts.trDir}"><strong>${esc(opts.trName)}:</strong> ${esc(translation)}</div>` : ''}
      <div class="m-ayah__actions">
        <button type="button" class="m-ayah__btn" data-m-play-ayah="${ayah}" data-m-surah="${surah}" aria-label="استماع للآية">▶</button>
        <button type="button" class="m-ayah__btn" data-m-copy="${g}" aria-label="نسخ الآية" title="نسخ الآية">⧉</button>
      </div>
    </div>`;
  }

  function currentTranslation() {
    if (!state.translation) return null;
    const t = meta.translations.slice(1)[Number(state.trLang) || 0];
    return t ? { ...t, dir: ['ar', 'ur'].includes(t.code) ? 'rtl' : 'ltr' } : null;
  }

  async function renderSurah() {
    const n = state.surah;
    const m = meta.surahs[n - 1];
    const [sData, uData, tData] = await Promise.all([
      load(`surahs/${n}.json`), load(`uthmani/${n}.json`), load(`tajweed/${n}.json`)
    ]);
    const tr = currentTranslation();
    el('[data-m-title]').innerHTML = `<span class="m-badge">${n}</span>${esc(m.name)}`;
    el('[data-m-ayahs]').innerHTML = sData.ayahs.map((row, i) => ayahHtml(uData.ayahs[i] || row[1], tData.ayahs[i] || [], {
      g: row[0], surah: n, ayah: i + 1,
      tafsir: state.tafsir ? clean(row[6]) : '',
      translation: tr ? row[7 + Number(state.trLang || 0)] : '',
      trDir: tr ? tr.dir : '', trName: tr ? tr.native : ''
    })).join('');
    el('[data-m-prev]').disabled = n <= 1;
    el('[data-m-next]').disabled = n >= 114;
    el('[data-m-play-surah]').hidden = false;
    el('[data-m-ayahs]').style.setProperty('--m-font', state.font + 'px');
    markActiveSurah(n);
    syncAudioButtons();
  }

  async function renderPage() {
    const p = state.page;
    const [pData, gmap] = await Promise.all([load(`pages/${p}.json`), buildGlobalMap()]);
    const tr = currentTranslation();
    const parts = await Promise.all(pData.ayahs.map(async (row) => {
      const [g, text, surah, ayah, juz, , sajda] = row;
      const mapped = gmap.get(g) || { text: clean(text), anns: [] };
      let tafsir = '', translation = '';
      if (state.tafsir || tr) {
        const sData = await load(`surahs/${surah}.json`);
        const rowInSurah = sData.ayahs.find(r => r[0] === g);
        if (state.tafsir) tafsir = clean(rowInSurah?.[6] || '');
        if (tr) translation = rowInSurah?.[7 + Number(state.trLang || 0)] || '';
      }
      return ayahHtml(mapped.text, mapped.anns, {
        g, surah, ayah, tafsir, translation,
        trDir: tr ? tr.dir : '', trName: tr ? tr.native : ''
      });
    }));
    el('[data-m-title]').innerHTML = `<span class="m-badge">${p}</span>الصفحة ${p}<small>الجزء ${pData.ayahs[0]?.[4] || ''}</small>`;
    el('[data-m-ayahs]').innerHTML = parts.join('');
    el('[data-m-prev]').disabled = p <= 1;
    el('[data-m-next]').disabled = p >= 604;
    el('[data-m-play-surah]').hidden = true;
    el('[data-m-ayahs]').style.setProperty('--m-font', state.font + 'px');
    syncAudioButtons();
  }

  function renderCurrent() { return state.mode === 'surah' ? renderSurah() : renderPage(); }
  function openSurah(n) {
    state.mode = 'surah'; state.surah = Math.min(114, Math.max(1, Number(n) || 1));
    closeDrawer(); renderSurah();
  }
  function openPage(p) {
    state.mode = 'page'; state.page = Math.min(604, Math.max(1, Number(p) || 1));
    closeDrawer(); renderPage();
  }
  function openDrawer() {
    el('[data-m-drawer]').hidden = false;
    el('[data-m-backdrop]').hidden = false;
    el('[data-m-drawer-open]').setAttribute('aria-expanded', 'true');
  }
  function closeDrawer() {
    el('[data-m-drawer]').hidden = true;
    el('[data-m-backdrop]').hidden = true;
    el('[data-m-drawer-open]').setAttribute('aria-expanded', 'false');
  }
  function markActiveSurah(n) {
    root.querySelectorAll('[data-m-open-surah]').forEach(b => b.classList.toggle('is-active', Number(b.getAttribute('data-m-open-surah')) === n));
  }
  function normAr(s) {
    return String(s || '')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/^سوره\s*/, '')
      .toLowerCase();
  }
  function renderDrawerList(filter = '') {
    const q = normAr(filter.trim());
    el('[data-m-list]').innerHTML = meta.surahs.filter(m =>
      !q || String(m.number) === q || normAr(m.name).includes(q) || m.englishName.toLowerCase().includes(q.toLowerCase())
    ).map(m => `<button type="button" class="m-drawer__item${state.mode === 'surah' && state.surah === m.number ? ' is-active' : ''}" data-m-open-surah="${m.number}">
      <span class="m-drawer__num">${m.number}</span>
      <span class="m-drawer__name">${esc(normAr(m.name))}</span>
      <span class="m-drawer__meta">${m.numberOfAyahs} آية · ص ${m.startPage ?? ''}</span>
    </button>`).join('');
  }
  function renderTech() {
    const items = meta.licenses.map(l => `<li>${esc(l.source)} — ${esc(l.license)}</li>`).join('');
    el('[data-m-sources]').innerHTML = `<p>المصحف من مصادره الأصلية: AlQuran Cloud، cpfair/quran-tajweed (CC BY 4.0)، نص Tanzil، وتلاوة EveryAyah.</p><ul>${items}</ul>`;
    el('[data-m-tajweed-guide]').innerHTML = `<p>ألوان التجويد: ${meta.tajweedRules.slice(0, 8).map(r => `<span class="tj tj-${esc(r.id)}">${esc(r.label)}</span>`).join(' · ')}</p>`;
  }

  function bind() {
    el('[data-m-drawer-open]').addEventListener('click', openDrawer);
    el('[data-m-drawer-close]').addEventListener('click', closeDrawer);
    el('[data-m-backdrop]').addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
    el('[data-m-settings-toggle]').addEventListener('click', () => {
      const s = el('[data-m-settings]');
      s.hidden = !s.hidden;
      el('[data-m-settings-toggle]').setAttribute('aria-expanded', String(!s.hidden));
    });
    el('[data-m-search]').addEventListener('input', (e) => renderDrawerList(e.target.value));
    el('[data-m-list]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-m-open-surah]');
      if (b) openSurah(Number(b.getAttribute('data-m-open-surah')));
    });
    el('[data-m-page-go]').addEventListener('click', () => openPage(el('[data-m-page-input]').value));
    el('[data-m-page-input]').addEventListener('keydown', (e) => { if (e.key === 'Enter') openPage(e.target.value); });
    el('[data-m-prev]').addEventListener('click', () => state.mode === 'surah' ? openSurah(state.surah - 1) : openPage(state.page - 1));
    el('[data-m-next]').addEventListener('click', () => state.mode === 'surah' ? openSurah(state.surah + 1) : openPage(state.page + 1));
    el('[data-m-font-minus]').addEventListener('click', () => { state.font = Math.max(22, state.font - 3); el('[data-m-ayahs]').style.setProperty('--m-font', state.font + 'px'); savePrefs(); });
    el('[data-m-font-plus]').addEventListener('click', () => { state.font = Math.min(54, state.font + 3); el('[data-m-ayahs]').style.setProperty('--m-font', state.font + 'px'); savePrefs(); });
    el('[data-m-tajweed]').addEventListener('change', (e) => { state.tajweed = e.target.checked; savePrefs(); renderCurrent(); });
    el('[data-m-tafsir]').addEventListener('change', (e) => { state.tafsir = e.target.checked; savePrefs(); renderCurrent(); });
    el('[data-m-translation]').addEventListener('change', (e) => {
      state.translation = e.target.checked;
      el('[data-m-translation-lang]').hidden = !state.translation;
      savePrefs(); renderCurrent();
    });
    el('[data-m-translation-lang]').addEventListener('change', (e) => { state.trLang = Number(e.target.value); savePrefs(); renderCurrent(); });
    el('[data-m-reciter]').addEventListener('change', (e) => { state.reciter = e.target.value; audio().pause(); savePrefs(); syncAudioButtons(); });
    el('[data-m-play-surah]').addEventListener('click', toggleSurahAudio);
    el('[data-m-body]').addEventListener('click', async (e) => {
      const play = e.target.closest('[data-m-play-ayah]');
      if (play) {
        playAyah(Number(play.getAttribute('data-m-surah')) || state.surah, Number(play.getAttribute('data-m-play-ayah')), false);
        return;
      }
      const copy = e.target.closest('[data-m-copy]');
      if (copy) {
        const text = copy.closest('.m-ayah')?.querySelector('.m-ayah__text')?.innerText || '';
        try { await navigator.clipboard.writeText(text); copy.textContent = '✓'; setTimeout(() => { copy.textContent = '⧉'; }, 1200); } catch {}
      }
    });
    const a = audio();
    a.addEventListener('play', syncAudioButtons);
    a.addEventListener('pause', syncAudioButtons);
    a.addEventListener('ended', () => {
      if (!state.continuous) { syncAudioButtons(); return; }
      const m = meta.surahs[state.audioSurah - 1];
      if (state.audioAyah < m.numberOfAyahs) playAyah(state.audioSurah, state.audioAyah + 1, true);
      else syncAudioButtons();
    });
  }

  async function init() {
    try { meta = await load('meta.json'); }
    catch (e) { el('[data-m-ayahs]').innerHTML = `<p class="mushaf__muted">تعذر تحميل المصحف.</p>`; return; }
    injectTajweedCss(meta.tajweedRules);
    el('[data-m-translation-lang]').innerHTML = meta.translations.slice(1).map((t, i) =>
      `<option value="${i}">${esc(t.native)}</option>`).join('');
    el('[data-m-reciter]').innerHTML = meta.reciters.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
    el('[data-m-tajweed]').checked = state.tajweed;
    el('[data-m-tafsir]').checked = state.tafsir;
    el('[data-m-translation]').checked = state.translation;
    el('[data-m-translation-lang]').hidden = !state.translation;
    el('[data-m-translation-lang]').value = String(state.trLang || 0);
    el('[data-m-reciter]').value = state.reciter;
    bind();
    renderDrawerList();
    renderTech();
    renderSurah(); // Always open on Al-Fatiha, ready to read
  }
  init();
})();
