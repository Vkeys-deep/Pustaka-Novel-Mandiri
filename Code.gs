/**
 * NOVEL READER - Backend JSON API (Google Apps Script)
 * Pasang di dalam Google Sheet (Extensions > Apps Script).
 * Sheet "Novels" = perpustakaan (menyimpan Judul, Cover, Bio, List Doc lanjutan, posisi baca).
 * Tiap novel & dokumen lanjutan punya sheet daftar bab sendiri.
 */
const DOC_ID = '1rSgx45TqFFNRGC2_yYSM0ROza2jjmGa15WAX_so1tOg';   // novel bawaan
const NOVEL_TITLE = 'The Problematic Child of the Magic Tower';
const SHEET_ID = '';            // kosongkan jika script ter-bind ke Sheet
const NOVELS_SHEET = 'Novels';
const CHARS_SHEET = 'Characters';
const STYLES_SHEET = 'Styles';
const API_KEY = '989900Loop';   // sama dengan API_KEY di webapp
// WAJIB diisi untuk tambah/hapus/sync/verifikasi doc baru dari web. Jangan taruh di GitHub:
// kunci ini hanya diketik di halaman web saat menambah atau sync novel.
const ADMIN_KEY = '';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('📖 Novel Reader')
    .addItem('Sync semua novel', 'syncAll')
    .addItem('Bersihkan cache', 'clearCache')
    .addToUi();
}

function ss_() { return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet(); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/**
 * GET action: novels | list | chapter | styles | add | remove | sync | verifydoc | updatemeta | progress | chars | setchar
 * Semua butuh k=API_KEY. add/remove/sync/verifydoc butuh admin=ADMIN_KEY.
 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (API_KEY && p.k !== API_KEY) return json_({ ok: false, error: 'Tidak diizinkan (API key salah).' });
  try {
    const doc = p.doc ? docId_(p.doc) : DOC_ID;
    switch (p.action) {
      case 'novels':     return json_({ ok: true, novels: getNovels_() });
      case 'list':       requireNovel_(doc); return json_({ ok: true, list: getChapterList_(doc) });
      case 'chapter':    requireNovel_(doc); return json_(getChapter_(doc, p.id, p.fmt === '1'));
      case 'styles':     requireNovel_(doc); return json_({ ok: true, global: getStyle_('global'), novel: getStyle_(doc) });
      case 'add':        admin_(p); return json_(addNovel_(doc, p.title, p.cover, p.bio, p.extraDocs, p.sortChaptersNumeric));
      case 'remove':     admin_(p); return json_(removeNovel_(doc));
      case 'sync':       admin_(p); requireNovel_(doc); syncChapters_(doc); clearCache(); return json_({ ok: true, list: getChapterList_(doc) });
      case 'verifydoc':  admin_(p); return json_(verifyExtraDoc_(doc));
      case 'updatemeta': requireNovel_(doc); return json_(updateNovelMeta_(doc, p));
      case 'progress':   requireNovel_(doc); return json_(saveProgress_(doc, p));
      case 'chars':      requireNovel_(doc); return json_({ ok: true, chars: getChars_(doc) });
      case 'setchar':    requireNovel_(doc); return json_(setChar_(doc, p.name, p.g));
      default:           return json_({ ok: true, msg: 'Novel API aktif' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

/**
 * POST (teks polos JSON):
 * - {k, action:'setstyles', scope:'global'|'novel', doc, json}
 * - {k, action:'updatemeta', doc, title, cover, bio, extraDocs, sortChaptersNumeric}
 * - {k, action:'add', doc, title, cover, bio, extraDocs, sortChaptersNumeric, admin}
 */
function doPost(e) {
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (API_KEY && b.k !== API_KEY) return json_({ ok: false, error: 'Tidak diizinkan (API key salah).' });

    if (b.action === 'setstyles') {
      const doc = b.doc ? docId_(b.doc) : DOC_ID;
      requireNovel_(doc);
      return json_(setStyle_(b.scope === 'global' ? 'global' : doc, String(b.json || 'null')));
    }

    if (b.action === 'updatemeta') {
      const doc = b.doc ? docId_(b.doc) : DOC_ID;
      requireNovel_(doc);
      return json_(updateNovelMeta_(doc, b));
    }

    if (b.action === 'add') {
      admin_(b);
      const doc = b.doc ? docId_(b.doc) : DOC_ID;
      return json_(addNovel_(doc, b.title, b.cover, b.bio, b.extraDocs, b.sortChaptersNumeric));
    }

    return json_({ ok: false, error: 'Aksi tidak dikenal.' });
  } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
}

function docId_(x) {
  const m = String(x).match(/\/d\/([\w-]+)/);
  const id = m ? m[1] : String(x).trim();
  if (!/^[\w-]{20,}$/.test(id)) throw new Error('Link/ID Google Doc tidak valid.');
  return id;
}

function admin_(p) {
  if (!ADMIN_KEY) throw new Error('ADMIN_KEY belum diisi di Code.gs.');
  if (p.admin !== ADMIN_KEY) throw new Error('Kunci admin salah.');
}

/* ---------- perpustakaan ---------- */
const NOVEL_HEAD = [
  'Judul',        // 1
  'DocId',        // 2
  'Ditambah',     // 3
  'DetikBaca',    // 4
  'PosTabId',     // 5
  'PosJudulBab',  // 6
  'PosParagraf',  // 7
  'PosUpdate',    // 8
  'CoverUrl',     // 9
  'Bio',          // 10
  'ExtraDocs',    // 11 (JSON array ID dokumen lanjutan)
  'SortNumeric',  // 12 (true/false urutkan nomor bab otomatis)
  'PosDocId'      // 13 (DocId tempat bab terakhir dibaca)
];

function novelsSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(NOVELS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(NOVELS_SHEET);
    sh.getRange(1, 1, 1, NOVEL_HEAD.length).setValues([NOVEL_HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.appendRow([NOVEL_TITLE, DOC_ID, new Date(), 0, '', '', 0, 0, '', '', '[]', false, DOC_ID]);
  } else if (
    sh.getLastColumn() < NOVEL_HEAD.length ||
    sh.getRange(1, 4).getValue() !== 'DetikBaca' ||
    sh.getRange(1, 9).getValue() !== 'CoverUrl' ||
    sh.getRange(1, 13).getValue() !== 'PosDocId'
  ) {
    // Auto-upgrade sheet lama tanpa menghapus data lama di kolom 1-8
    sh.getRange(1, 1, 1, NOVEL_HEAD.length).setValues([NOVEL_HEAD]).setFontWeight('bold');
  }
  return sh;
}

function parseExtraDocs_(raw) {
  if (!raw) return [];
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else {
    try {
      const parsed = JSON.parse(String(raw));
      if (Array.isArray(parsed)) list = parsed;
      else list = String(raw).split(/[\s,]+/);
    } catch (e) {
      list = String(raw).split(/[\s,]+/);
    }
  }
  const seen = {};
  const out = [];
  list.forEach(function (item) {
    const s = String(item || '').trim();
    if (!s) return;
    const m = s.match(/\/d\/([\w-]+)/);
    const id = m ? m[1] : s;
    if (/^[\w-]{20,}$/.test(id) && !seen[id]) {
      seen[id] = true;
      out.push(id);
    }
  });
  return out;
}

function toBool_(v) {
  return v === true || String(v).toLowerCase() === 'true' || String(v) === '1';
}

function getNovels_() {
  const sh = novelsSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, NOVEL_HEAD.length).getValues()
    .filter(function (r) { return r[1]; })
    .map(function (r) {
      const id = String(r[1]);
      return {
        title: String(r[0]),
        id: id,
        secs: Number(r[3]) || 0,
        pos: {
          tab: String(r[4] || ''),
          title: String(r[5] || ''),
          para: Number(r[6]) || 0,
          ts: Number(r[7]) || 0,
          docId: String(r[12] || '') || id
        },
        cover: String(r[8] || ''),
        bio: String(r[9] || ''),
        extraDocs: parseExtraDocs_(r[10]),
        sortChaptersNumeric: toBool_(r[11])
      };
    });
}

function allKnownDocIds_() {
  const seen = {};
  const ids = [];
  getNovels_().forEach(function (n) {
    if (n.id && !seen[n.id]) { seen[n.id] = true; ids.push(n.id); }
    (n.extraDocs || []).forEach(function (exId) {
      if (exId && !seen[exId]) { seen[exId] = true; ids.push(exId); }
    });
  });
  return ids;
}

function requireNovel_(id) {
  if (allKnownDocIds_().indexOf(id) < 0) throw new Error('Novel/dokumen belum terdaftar.');
}

function addNovel_(id, title, cover, bio, extraDocs, sortNumeric) {
  if (getNovels_().some(function (n) { return n.id === id; })) {
    return { ok: true, novels: getNovels_(), msg: 'Novel sudah ada.' };
  }
  let doc;
  try { doc = DocumentApp.openById(id); }
  catch (e) { throw new Error('Doc tidak bisa dibuka. Bagikan Doc ke akun pemilik Apps Script (minimal Viewer).'); }

  const extras = parseExtraDocs_(extraDocs).filter(function (x) { return x !== id; });
  novelsSheet_().appendRow([
    String(title || '').trim() || doc.getName(),
    id,
    new Date(),
    0,
    '',
    '',
    0,
    0,
    String(cover || '').trim(),
    String(bio || ''),
    JSON.stringify(extras),
    toBool_(sortNumeric),
    id
  ]);
  syncChapters_(id);
  extras.forEach(function (exId) {
    try { syncChapters_(exId); } catch (e) {}
  });
  clearCache();
  return { ok: true, novels: getNovels_() };
}

function verifyExtraDoc_(id) {
  let doc;
  try { doc = DocumentApp.openById(id); }
  catch (e) { throw new Error('Doc lanjutan tidak bisa dibuka. Bagikan Doc ke akun pemilik Apps Script (minimal Viewer).'); }
  const count = syncChapters_(id);
  clearCache();
  return { ok: true, id: id, title: doc.getName(), count: count };
}

function updateNovelMeta_(id, p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(8000);
  try {
    const sh = novelsSheet_();
    const last = sh.getLastRow();
    if (last < 2) throw new Error('Novel belum terdaftar.');
    const ids = sh.getRange(2, 2, last - 1, 1).getValues();
    let row = -1;
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === id) { row = i + 2; break; }
    }
    if (row < 0) throw new Error('Novel belum terdaftar.');

    if (p.title !== undefined && String(p.title).trim()) {
      sh.getRange(row, 1).setValue(String(p.title).trim().slice(0, 200));
    }
    if (p.cover !== undefined) {
      sh.getRange(row, 9).setValue(String(p.cover || '').trim().slice(0, 1000));
    }
    if (p.bio !== undefined) {
      sh.getRange(row, 10).setValue(String(p.bio || '').slice(0, 15000));
    }
    if (p.extraDocs !== undefined) {
      const extras = parseExtraDocs_(p.extraDocs).filter(function (x) { return x !== id; });
      sh.getRange(row, 11).setValue(JSON.stringify(extras));
      extras.forEach(function (exId) {
        const chSh = ss_().getSheetByName(chSheet_(exId));
        if (!chSh || chSh.getLastRow() < 2) {
          try { syncChapters_(exId); } catch (e) {}
        }
      });
    }
    if (p.sortChaptersNumeric !== undefined) {
      sh.getRange(row, 12).setValue(toBool_(p.sortChaptersNumeric));
    }
    clearCache();
    return { ok: true, novels: getNovels_() };
  } finally {
    lock.releaseLock();
  }
}

function removeNovel_(id) {
  if (id === DOC_ID) throw new Error('Novel bawaan tidak bisa dihapus.');
  const sh = novelsSheet_();
  const rows = sh.getDataRange().getValues();
  for (let i = rows.length - 1; i >= 1; i--) if (String(rows[i][1]) === id) sh.deleteRow(i + 1);
  return { ok: true, novels: getNovels_() };
}

/* ---------- daftar bab ---------- */
function chSheet_(id) { return id === DOC_ID ? 'Chapters' : 'Ch_' + id.slice(0, 10); }
function flattenTabs_(tabs, out) { tabs.forEach(function (t) { out.push(t); flattenTabs_(t.getChildTabs(), out); }); return out; }

function syncChapters_(id) {
  const tabs = flattenTabs_(DocumentApp.openById(id).getTabs(), []);
  const ss = ss_(), name = chSheet_(id);
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clear();
  const rows = [['No', 'Judul', 'TabId']].concat(tabs.map(function (t, i) { return [i + 1, t.getTitle(), t.getId()]; }));
  sh.getRange(1, 1, rows.length, 3).setValues(rows);
  sh.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#e2e8f0');
  sh.setFrozenRows(1);
  return rows.length - 1;
}
function syncChapters() { syncChapters_(DOC_ID); clearCache(); }        // novel bawaan
function syncAll() { allKnownDocIds_().forEach(function (id) { syncChapters_(id); }); clearCache(); }

function ver_() { return PropertiesService.getScriptProperties().getProperty('cv') || '0'; }
function clearCache() { PropertiesService.getScriptProperties().setProperty('cv', String(Date.now())); }

function getChapterList_(id) {
  const cache = CacheService.getScriptCache(), key = 'cl_' + ver_() + '_' + id.slice(0, 12);
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  let sh = ss_().getSheetByName(chSheet_(id));
  if (!sh || sh.getLastRow() < 2) { syncChapters_(id); sh = ss_().getSheetByName(chSheet_(id)); }
  const list = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues()
    .filter(function (r) { return r[2]; })
    .map(function (r) { return { n: r[0], title: String(r[1]), id: String(r[2]) }; });
  try { cache.put(key, JSON.stringify(list), 3600); } catch (e) {}
  return list;
}

/* ---------- isi bab ---------- */
function getChapter_(docId, tabId, fmt) {
  const cache = CacheService.getScriptCache(), key = 'c_' + ver_() + (fmt ? 'f' : 'p') + '_' + docId.slice(0, 8) + '_' + tabId;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  try {
    const tab = DocumentApp.openById(docId).getTab(tabId);
    if (!tab) return { ok: false, error: 'Tab tidak ditemukan. Jalankan sync.' };
    const title = tab.getTitle();
    const raw = tab.asDocumentTab().getBody().getParagraphs().map(function (p) { return fmt ? paraWithMarks_(p) : p.getText(); });
    const res = { ok: true, title: title, paragraphs: clean_(raw, title) };
    try { cache.put(key, JSON.stringify(res), 21600); } catch (e) {}
    return res;
  } catch (e) { return { ok: false, error: String(e) }; }
}

function clean_(paras, title) {
  const out = [];
  const norm = function (s) { return s.toLowerCase().replace(/[^a-z0-9]/g, ''); };
  paras.forEach(function (p) {
    let t = String(p)
      .replace(/<(az\d+)[^>]*>[\s\S]*?<\/\1>/gi, ' ')            // sisipan situs: <az1234>...</az1234>
      .replace(/<\/?(?:az\d+|p|br|div|span|a|b|i|em|strong)\b[^>]*>/gi, ' ')  // tag HTML; <Nama Skill> dibiarkan
      .replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
    if (!t) return;
    if (/^\[(penerjemah|pemeriksa|editor|proofreader|translator|tl|pr)[^\]]*\]$/i.test(t)) return;
    if (out.length === 0 && /^bab\s*\d+/i.test(t) && norm(t) === norm(title)) return;
    out.push(t);
  });
  return out;
}

/* ---------- progres baca & total waktu (tersimpan di Sheet "Novels", tidak hilang walau bab dihapus) ---------- */
function saveProgress_(id, p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(8000);
  try {
    const sh = novelsSheet_(), last = sh.getLastRow();
    const ids = sh.getRange(2, 2, Math.max(1, last - 1), 1).getValues();
    let row = -1;
    for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) { row = i + 2; break; }
    if (row < 0) throw new Error('Novel belum terdaftar.');
    const secs = Math.max(0, Math.min(900, Number(p.secs) || 0));
    let total = Number(sh.getRange(row, 4).getValue()) || 0;
    if (secs) { total += secs; sh.getRange(row, 4).setValue(total); }
    if (p.tab) {
      sh.getRange(row, 5, 1, 4).setValues([[String(p.tab), String(p.title || '').slice(0, 120), Number(p.para) || 0, Date.now()]]);
      sh.getRange(row, 13).setValue(String(p.docId || id));
    }
    return { ok: true, secs: total };
  } finally { lock.releaseLock(); }
}

/* ---------- pengaturan suara tokoh ---------- */
function charsSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(CHARS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(CHARS_SHEET);
    sh.getRange(1, 1, 1, 3).setValues([['DocId', 'Nama', 'Suara']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function getChars_(id) {
  const sh = charsSheet_(), out = {};
  if (sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(function (r) {
    if (String(r[0]) === id) out[String(r[1])] = String(r[2]);
  });
  return out;
}
function setChar_(id, name, g) {
  name = String(name || '').trim().slice(0, 40);
  if (!name) throw new Error('Nama tokoh kosong.');
  g = ['pria', 'wanita', 'auto'].indexOf(g) >= 0 ? g : 'auto';
  const lock = LockService.getScriptLock();
  lock.waitLock(8000);
  try {
    const sh = charsSheet_(), last = sh.getLastRow();
    if (last >= 2) {
      const rows = sh.getRange(2, 1, last - 1, 2).getValues();
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === id && String(rows[i][1]) === name) { sh.getRange(i + 2, 3).setValue(g); return { ok: true }; }
      }
    }
    sh.appendRow([id, name, g]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/* ---------- huruf miring dari Google Docs: dibungkus penanda \uE000 ... \uE001 (hanya bila ada aturan "Miring") ---------- */
function paraWithMarks_(par) {
  const t = par.editAsText(), txt = t.getText();
  if (!txt) return '';
  const idx = t.getTextAttributeIndices();
  let out = '', open = false;
  for (let k = 0; k < idx.length; k++) {
    const s = idx[k], e = (k + 1 < idx.length) ? idx[k + 1] : txt.length;
    const it = t.isItalic(s) === true;
    if (it && !open) { out += '\uE000'; open = true; }
    else if (!it && open) { out += '\uE001'; open = false; }
    out += txt.slice(s, e);
  }
  if (open) out += '\uE001';
  return out;
}

/* ---------- aturan gaya teks (Sheet "Styles": Scope | Json | Updated) ---------- */
function stylesSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(STYLES_SHEET);
  if (!sh) {
    sh = ss.insertSheet(STYLES_SHEET);
    sh.getRange(1, 1, 1, 3).setValues([['Scope', 'Json', 'Updated']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function getStyle_(scope) {
  const sh = stylesSheet_();
  if (sh.getLastRow() < 2) return null;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === scope) return String(rows[i][1]);
  return null;
}
function setStyle_(scope, json) {
  if (json.length > 45000) throw new Error('Aturan terlalu besar.');
  const lock = LockService.getScriptLock();
  lock.waitLock(8000);
  try {
    const sh = stylesSheet_(), last = sh.getLastRow();
    if (last >= 2) {
      const rows = sh.getRange(2, 1, last - 1, 1).getValues();
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i][0]) === scope) { sh.getRange(i + 2, 2, 1, 2).setValues([[json, new Date()]]); return { ok: true }; }
      }
    }
    sh.appendRow([scope, json, new Date()]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}
