/* NotePlus - ad-free notepad with Markdown preview and export */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const N = window.Native || null;
  const ed = $('#ed'), pv = $('#pv'), main = $('#main'), edwrap = $('#edwrap'), hlc = $('#hlc'), hlpre = $('#hl');

  // ---------- settings ----------
  const DEF = { fs: 20, lh: 1.6, ff: 'sans', theme: 'dark', wrap: true, suggest: false, autosave: false,
    status: true, mdbar: true, dir: 'auto', hlEdit: true };
  let S = Object.assign({}, DEF, load('np_settings', {}));
  const FONTS = {
    sans: 'system-ui, "Roboto", "Noto Sans", "Noto Sans Arabic", sans-serif',
    serif: '"Noto Serif", "Noto Naskh Arabic", Georgia, serif',
    mono: 'ui-monospace, "Roboto Mono", "Droid Sans Mono", monospace'
  };

  function load(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toastMsg('Storage full: draft not saved'); } }

  function applySettings() {
    const r = document.documentElement.style;
    S.fs = Math.max(10, Math.min(60, Math.round(S.fs)));
    r.setProperty('--fs', S.fs + 'px');
    r.setProperty('--lh', S.lh);
    r.setProperty('--ff', FONTS[S.ff] || FONTS.sans);
    document.body.className = S.theme === 'dark' ? '' : 't-' + S.theme;
    edwrap.classList.toggle('nowrap', !S.wrap);
    const sug = S.suggest ? 'on' : 'off';
    ed.setAttribute('autocomplete', sug); ed.setAttribute('autocorrect', sug);
    ed.setAttribute('spellcheck', S.suggest ? 'true' : 'false');
    ed.setAttribute('autocapitalize', S.suggest ? 'sentences' : 'off');
    $('#status').classList.toggle('hidden', !S.status);
    updateBars(); updateHL();
    store('np_settings', S);
  }

  // ---------- tabs ----------
  let tabs = load('np_tabs', []);
  let cur = load('np_cur', null);
  let recent = load('np_recent', []);
  let untitledN = load('np_un', 1);

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  const LANGS = { py: 'python', pyw: 'python', java: 'java', js: 'javascript', mjs: 'javascript', ts: 'typescript', kt: 'kotlin', kts: 'kotlin', gradle: 'kotlin',
    c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', hpp: 'cpp', cs: 'csharp', go: 'go', rs: 'rust', rb: 'ruby', php: 'php', sh: 'bash', bash: 'bash',
    sql: 'sql', json: 'json', xml: 'xml', html: 'xml', htm: 'xml', svg: 'xml', css: 'css', scss: 'scss', yaml: 'yaml', yml: 'yaml',
    ini: 'ini', toml: 'ini', cfg: 'ini', swift: 'swift', lua: 'lua', r: 'r', pl: 'perl', diff: 'diff', patch: 'diff' };
  const LANG_MENU = [['md', '', 'Markdown'], ['txt', '', 'Plain text'], ['code', 'python', 'Python'], ['code', 'java', 'Java'],
    ['code', 'javascript', 'JavaScript'], ['code', 'typescript', 'TypeScript'], ['code', 'kotlin', 'Kotlin'], ['code', 'c', 'C'],
    ['code', 'cpp', 'C++'], ['code', 'csharp', 'C#'], ['code', 'xml', 'HTML / XML'], ['code', 'css', 'CSS'], ['code', 'json', 'JSON'],
    ['code', 'sql', 'SQL'], ['code', 'bash', 'Shell'], ['code', 'yaml', 'YAML'], ['code', 'go', 'Go'], ['code', 'rust', 'Rust'], ['code', 'php', 'PHP']];
  function detect(name) {
    const m = (name || '').match(/\.([a-z0-9]+)$/i); const e = m ? m[1].toLowerCase() : '';
    if (!e || /^(md|markdown|mdown|mkd|mdx)$/.test(e)) return { kind: 'md', lang: '' };
    if (LANGS[e]) return { kind: 'code', lang: LANGS[e] };
    return { kind: 'txt', lang: '' };
  }
  function langLabel(t) { const x = LANG_MENU.find(l => l[0] === t.kind && l[1] === (t.lang || '')); return x ? x[2] : t.kind; }
  function T() { return tabs.find(t => t.id === cur); }
  function modified(t) { return t.text !== t.saved; }

  function newTab(o) {
    const t = Object.assign({ id: uid(), title: 'Untitled ' + (untitledN++), uri: null, text: '', saved: '', kind: 'md',
      mode: 'edit', sel: 0, scroll: 0 }, o || {});
    t.undo = []; t.redo = [];
    tabs.push(t); store('np_un', untitledN);
    switchTo(t.id);
    return t;
  }

  function saveCurState() {
    const t = T(); if (!t) return;
    t.text = ed.value; t.sel = ed.selectionStart; t.scroll = ed.scrollTop;
  }

  function persist() {
    saveCurState();
    store('np_tabs', tabs.map(t => ({ id: t.id, title: t.title, uri: t.uri, text: t.text, saved: t.saved, kind: t.kind, lang: t.lang || '', mode: t.mode, sel: t.sel, scroll: t.scroll })));
    store('np_cur', cur);
  }

  function switchTo(id) {
    saveCurState();
    cur = id;
    const t = T(); if (!t) return;
    if (!t.undo) { t.undo = []; t.redo = []; }
    ed.value = t.text;
    setMode(t.mode, true);
    requestAnimationFrame(() => { ed.scrollTop = t.scroll || 0; try { ed.setSelectionRange(t.sel || 0, t.sel || 0); } catch (e) {} });
    lastSnap = { text: t.text, sel: t.sel || 0 }; lastSnapT = 0;
    renderTabs(); updateStatus(); updateHL(); persist();
  }

  function renderTabs() {
    const box = $('#tabs'); box.innerHTML = '';
    tabs.forEach(t => {
      const d = document.createElement('div');
      d.className = 'tab' + (t.id === cur ? ' on' : '') + (modified(t) ? ' mod' : '');
      const n = document.createElement('span'); n.className = 'tn'; n.textContent = t.title;
      const x = document.createElement('button'); x.className = 'tx'; x.textContent = '\u2715';
      x.onclick = (e) => { e.stopPropagation(); closeTab(t.id); };
      d.onclick = () => { if (t.id !== cur) switchTo(t.id); };
      d.append(n, x); box.append(d);
      if (t.id === cur) setTimeout(() => d.scrollIntoView({ inline: 'nearest', block: 'nearest' }), 0);
    });
    const t = T();
    $('#title').textContent = t ? t.title : '';
    $('#miKind').innerHTML = '&#127912; Language: ' + (t ? langLabel(t) : '');
  }

  function closeTab(id, force) {
    const t = tabs.find(x => x.id === id); if (!t) return;
    if (id === cur) saveCurState();
    if (!force && modified(t)) {
      dialog('Unsaved changes', '<p>Save changes to <b>' + esc(t.title) + '</b>?</p>', [
        ['Cancel', null], ['Discard', () => closeTab(id, true)], ['Save', () => saveTab(t, () => closeTab(id, true)), true]
      ]);
      return;
    }
    const i = tabs.indexOf(t); tabs.splice(i, 1);
    if (!tabs.length) { cur = null; newTab(); return; }
    if (id === cur) { cur = null; switchTo(tabs[Math.max(0, i - 1)].id); } else { renderTabs(); persist(); }
  }

  // ---------- modes / preview ----------
  function setMode(m, quiet) {
    const t = T(); if (!t) return;
    if (t.kind !== 'md' && m === 'split') m = 'preview';
    t.mode = m;
    main.className = 'mode-' + m;
    $('#bMode').innerHTML = m === 'edit' ? '&#128065;' : (m === 'preview' && t.kind === 'md' ? '&#9707;' : '&#9998;');
    if (m !== 'edit') renderPreview();
    updateBars(); updateHL();
    if (!quiet) persist();
  }
  function cycleMode() {
    const t = T(); if (!t) return;
    const order = t.kind === 'md' ? ['edit', 'preview', 'split'] : ['edit', 'preview'];
    setMode(order[(order.indexOf(t.mode) + 1) % order.length]);
    if (t.mode !== 'edit') ed.blur();
  }
  function updateBars() {
    const t = T();
    $('#mdbar').classList.toggle('hidden', !S.mdbar || !t || t.mode === 'preview');
  }

  function sanitize(root) {
    root.querySelectorAll('script,iframe,object,embed,style,link,meta').forEach(n => n.remove());
    root.querySelectorAll('*').forEach(el => {
      [...el.attributes].forEach(a => {
        if (/^on/i.test(a.name)) el.removeAttribute(a.name);
        if ((a.name === 'href' || a.name === 'src') && /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
      });
    });
    root.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,td,th,blockquote,dd,dt').forEach(el => el.setAttribute('dir', 'auto'));
    root.querySelectorAll('input[type=checkbox]').forEach(c => c.setAttribute('disabled', ''));
  }
  function mdToHtml(text) {
    try { return marked.parse(text, { gfm: true, breaks: true }); }
    catch (e) { return '<pre>' + esc(text) + '</pre>'; }
  }
  const AUTO = ['python', 'java', 'javascript', 'typescript', 'bash', 'json', 'sql', 'xml', 'css', 'cpp', 'csharp', 'kotlin', 'yaml'];
  function hlText(text, lang) {
    try { if (window.hljs && lang && hljs.getLanguage(lang)) return hljs.highlight(text, { language: lang, ignoreIllegals: true }).value; } catch (e) {}
    return esc(text);
  }
  function highlightBlocks(el) {
    if (!window.hljs) return;
    el.querySelectorAll('pre code').forEach(c => {
      const m = (c.className.match(/language-([\w+#-]+)/) || [])[1];
      try {
        const r = m && hljs.getLanguage(m) ? hljs.highlight(c.textContent, { language: m, ignoreIllegals: true }) : hljs.highlightAuto(c.textContent, AUTO);
        c.innerHTML = r.value; c.classList.add('hljs');
      } catch (e) {}
    });
  }
  function codeView(el, t) {
    const n = t.text.split('\n').length;
    let g = ''; for (let i = 1; i <= n; i++) g += i + '\n';
    el.innerHTML = '<div class="cv"><pre class="gut">' + g + '</pre><pre class="cvc"><code class="hljs">' + hlText(t.text, t.lang) + '</code></pre></div>';
  }
  function renderInto(el, t) {
    if (t.kind === 'md') { el.innerHTML = mdToHtml(t.text); sanitize(el); highlightBlocks(el); }
    else if (t.kind === 'code') codeView(el, t);
    else { el.innerHTML = ''; const p = document.createElement('div'); p.setAttribute('dir', 'auto'); p.style.whiteSpace = S.wrap ? 'pre-wrap' : 'pre'; p.style.overflowWrap = 'anywhere'; p.textContent = t.text; el.append(p); }
  }
  let pvTimer = 0;
  function renderPreview() { const t = T(); if (!t) return; saveCurState(); renderInto(pv, t); }

  // ---------- code coloring in the editor ----------
  function updateHL() {
    const t = T();
    const on = !!(S.hlEdit && t && t.kind === 'code' && t.mode !== 'preview' && ed.value.length < 150000 && window.hljs);
    edwrap.classList.toggle('hlon', on);
    ed.setAttribute('dir', on ? 'ltr' : S.dir);
    if (!on) { hlc.innerHTML = ''; return; }
    hlc.innerHTML = hlText(ed.value, t.lang) + '\n ';
    syncScroll();
  }
  function syncScroll() { hlpre.scrollTop = ed.scrollTop; hlpre.scrollLeft = ed.scrollLeft; }
  ed.addEventListener('scroll', syncScroll, { passive: true });

  // ---------- editing / undo ----------
  let lastSnap = { text: '', sel: 0 }, lastSnapT = 0, persistTimer = 0, fileTimer = 0;
  function pushUndo(snap) {
    const t = T(); if (!t) return;
    t.undo.push(snap); if (t.undo.length > 300) t.undo.shift();
    t.redo = [];
  }
  ed.addEventListener('beforeinput', () => {
    const now = Date.now();
    if (now - lastSnapT > 900) { pushUndo({ text: ed.value, sel: ed.selectionStart }); }
    lastSnapT = now;
  });
  ed.addEventListener('input', onChange);
  function onChange() {
    const t = T(); if (!t) return;
    const wasMod = modified(t);
    t.text = ed.value;
    if (wasMod !== modified(t)) renderTabs();
    updateStatus(); if (edwrap.classList.contains('hlon') || (S.hlEdit && t.kind === 'code')) updateHL();
    if (t.mode === 'split') { clearTimeout(pvTimer); pvTimer = setTimeout(renderPreview, 250); }
    clearTimeout(persistTimer); persistTimer = setTimeout(persist, 700);
    if (S.autosave && t.uri) { clearTimeout(fileTimer); fileTimer = setTimeout(() => { if (modified(t)) saveTab(t, null, true); }, 2500); }
  }
  function setText(val, s0, s1) {
    pushUndo({ text: ed.value, sel: ed.selectionStart });
    ed.value = val; ed.focus();
    ed.setSelectionRange(s0, s1 == null ? s0 : s1);
    lastSnapT = 0; onChange();
  }
  function undo() {
    const t = T(); if (!t || !t.undo.length) return toastMsg('Nothing to undo');
    t.redo.push({ text: ed.value, sel: ed.selectionStart });
    const s = t.undo.pop(); ed.value = s.text; ed.setSelectionRange(s.sel, s.sel); lastSnapT = 0; onChange();
  }
  function redo() {
    const t = T(); if (!t || !t.redo.length) return toastMsg('Nothing to redo');
    t.undo.push({ text: ed.value, sel: ed.selectionStart });
    const s = t.redo.pop(); ed.value = s.text; ed.setSelectionRange(s.sel, s.sel); lastSnapT = 0; onChange();
  }

  function wrapSel(a, b, ph) {
    const v = ed.value, s = ed.selectionStart, e = ed.selectionEnd;
    const mid = v.slice(s, e) || ph;
    setText(v.slice(0, s) + a + mid + b + v.slice(e), s + a.length, s + a.length + mid.length);
  }
  function linePrefix(fn) {
    const v = ed.value; let s = ed.selectionStart, e = ed.selectionEnd;
    const ls = v.lastIndexOf('\n', s - 1) + 1; let le = v.indexOf('\n', e); if (le < 0) le = v.length;
    const lines = v.slice(ls, le).split('\n').map(fn);
    const out = lines.join('\n');
    setText(v.slice(0, ls) + out + v.slice(le), ls, ls + out.length);
  }
  function insert(txt, selOff) {
    const v = ed.value, s = ed.selectionStart, e = ed.selectionEnd;
    setText(v.slice(0, s) + txt + v.slice(e), s + (selOff == null ? txt.length : selOff));
  }
  const ACT = {
    undo, redo,
    b: () => wrapSel('**', '**', 'bold'), i: () => wrapSel('*', '*', 'italic'), s: () => wrapSel('~~', '~~', 'text'),
    code: () => wrapSel('`', '`', 'code'),
    block: () => wrapSel('\n```\n', '\n```\n', 'code'),
    h: () => linePrefix(l => { const m = l.match(/^(#{1,6})\s/); if (!m) return '# ' + l; return m[1].length >= 6 ? l.replace(/^#+\s/, '') : '#' + l; }),
    ul: () => linePrefix(l => /^\s*[-*+]\s/.test(l) ? l.replace(/^(\s*)[-*+]\s/, '$1') : '- ' + l),
    ol: () => { let n = 1; linePrefix(l => /^\s*\d+\.\s/.test(l) ? l.replace(/^(\s*)\d+\.\s/, '$1') : (n++) + '. ' + l); },
    task: () => linePrefix(l => /^\s*- \[[ xX]\]\s/.test(l) ? l.replace(/^(\s*)- \[[ xX]\]\s/, '$1') : '- [ ] ' + l),
    quote: () => linePrefix(l => /^>\s?/.test(l) ? l.replace(/^>\s?/, '') : '> ' + l),
    link: () => { const v = ed.value, s = ed.selectionStart, e = ed.selectionEnd; const txt = v.slice(s, e) || 'text'; const ins = '[' + txt + '](https://)'; setText(v.slice(0, s) + ins + v.slice(e), s + txt.length + 3, s + ins.length - 1); },
    table: () => insert('\n| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |\n', 3),
    hr: () => insert('\n\n---\n\n'),
    find: openFind
  };
  document.querySelectorAll('#mdbar button').forEach(b => {
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => { const f = ACT[b.dataset.a]; if (f) f(); });
  });

  // Enter continues lists (like most Markdown editors; not code completion)
  ed.addEventListener('keydown', e => {
    const t = T();
    if (e.key === 'Enter' && t && t.kind === 'md' && ed.selectionStart === ed.selectionEnd) {
      const v = ed.value, s = ed.selectionStart, ls = v.lastIndexOf('\n', s - 1) + 1, line = v.slice(ls, s);
      const m = line.match(/^(\s*)([-*+] \[[ xX]\] |[-*+] |(\d+)\. )/);
      if (m) {
        e.preventDefault();
        if (line.trim() === m[2].trim()) { setText(v.slice(0, ls) + v.slice(s), ls); return; }
        let p = m[2]; if (m[3]) p = (parseInt(m[3], 10) + 1) + '. '; if (/\[[xX]\]/.test(p)) p = p.replace(/\[[xX]\]/, '[ ]');
        insert('\n' + m[1] + p);
      }
    }
  });

  // ---------- status ----------
  function updateStatus() {
    const v = ed.value, s = ed.selectionStart;
    const before = v.slice(0, s); const ln = before.split('\n').length; const col = s - before.lastIndexOf('\n');
    const words = (v.match(/\S+/g) || []).length;
    $('#stPos').textContent = 'Ln ' + ln + ', Col ' + col;
    $('#stCount').textContent = words + ' words \u00b7 ' + v.length + ' chars';
    const t = T(); $('#stMod').textContent = t && modified(t) ? 'Unsaved' : (t && t.uri ? 'Saved' : '');
  }
  ed.addEventListener('keyup', updateStatus); ed.addEventListener('click', updateStatus);
  document.addEventListener('selectionchange', () => { if (document.activeElement === ed) updateStatus(); });

  // ---------- font size (buttons + pinch) ----------
  function bump(d) { S.fs += d; applySettings(); toastMsg('Text size ' + S.fs); }
  $('#bSmaller').onclick = () => bump(-2);
  $('#bBigger').onclick = () => bump(2);
  let pinch = null;
  main.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: dist(e.touches), fs: S.fs }; }, { passive: true });
  main.addEventListener('touchmove', e => {
    if (pinch && e.touches.length === 2) {
      e.preventDefault();
      const nf = Math.round(pinch.fs * dist(e.touches) / pinch.d);
      if (nf !== S.fs) { S.fs = Math.max(10, Math.min(60, nf)); document.documentElement.style.setProperty('--fs', S.fs + 'px'); }
    }
  }, { passive: false });
  main.addEventListener('touchend', e => { if (pinch && e.touches.length < 2) { pinch = null; applySettings(); toastMsg('Text size ' + S.fs); } });
  function dist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1; }

  // ---------- files ----------
  function addRecent(uri, name) {
    recent = recent.filter(r => r.uri !== uri); recent.unshift({ uri, name, at: Date.now() });
    recent = recent.slice(0, 15); store('np_recent', recent); renderRecent();
  }
  function renderRecent() {
    const box = $('#recent'); box.innerHTML = '';
    if (!recent.length) { box.innerHTML = '<div class="rc"><small>No recent files</small></div>'; return; }
    recent.forEach(r => {
      const b = document.createElement('button'); b.className = 'rc';
      b.innerHTML = esc(r.name) + '<small>' + new Date(r.at).toLocaleString() + '</small>';
      b.onclick = () => { closeDrawer(); openUri(r.uri); };
      box.append(b);
    });
  }
  function openUri(uri) {
    const ex = tabs.find(t => t.uri === uri); if (ex) { switchTo(ex.id); return; }
    if (!N) return toastMsg('Files need the Android app');
    let r; try { r = JSON.parse(N.read(uri)); } catch (e) { r = { ok: false, error: String(e) }; }
    if (!r.ok) {
      recent = recent.filter(x => x.uri !== uri); store('np_recent', recent); renderRecent();
      return toastMsg('Could not open file: ' + (r.error || 'unknown error'));
    }
    const text = r.text.replace(/\r\n/g, '\n');
    const t0 = T();
    const reuse = t0 && !t0.uri && !t0.text && !modified(t0);
    const dk = detect(r.name);
    const o = { title: r.name, uri, text, saved: text, kind: dk.kind, lang: dk.lang, mode: dk.kind === 'md' ? 'preview' : 'edit' };
    if (reuse) { Object.assign(t0, o); ed.value = text; switchTo(t0.id); }
    else newTab(o);
    untitledN = Math.max(1, untitledN); addRecent(uri, r.name);
  }
  window.onPicked = (uri) => openUri(uri);

  function saveTab(t, after, silent) {
    if (t.id === cur) saveCurState();
    if (!t.uri) return saveAsDialog(t, after);
    const res = N ? N.write(t.uri, t.text) : 'no native';
    if (res === 'ok') { t.saved = t.text; renderTabs(); updateStatus(); persist(); if (!silent) toastMsg('Saved'); addRecent(t.uri, t.title); if (after) after(); }
    else { toastMsg('Could not save: ' + res + '. Use Save as.'); }
  }
  let afterSave = {};
  function saveAsDialog(t, after) {
    let base = t.title.replace(/\.[^.]+$/, '');
    const curExt = (t.title.match(/\.([^.]+)$/) || [0, ''])[1];
    const defExt = curExt || (t.kind === 'code' ? (Object.keys(LANGS).find(k => LANGS[k] === t.lang) || 'txt') : t.kind === 'md' ? 'md' : 'txt');
    const quick = ['md', 'txt', 'py', 'java', 'csv', 'json', 'html'];
    dialog('Save as', '<label>File name</label><input type="text" id="dName" value="' + esc(base) + '">' +
      '<label>Extension (type any)</label><input type="text" id="dExtIn" value="' + esc(defExt) + '" autocapitalize="off" autocorrect="off">' +
      '<div class="seg" id="dExt" style="margin-top:8px">' + quick.map(x => '<button data-x="' + x + '">.' + x + '</button>').join('') + '</div>',
      [['Cancel', null], ['Save', () => {
        const ext = ($('#dExtIn').value.trim().replace(/^\.+/, '') || 'txt').toLowerCase();
        const nm = ($('#dName').value.trim() || 'note') + '.' + ext;
        afterSave[t.id] = after;
        N.saveAs(t.id, nm, mimeFor(ext), t.text, 'text');
      }, true]]);
    $('#dExt').onclick = e => { const b = e.target.closest('button'); if (b) $('#dExtIn').value = b.dataset.x; };
  }
  window.onSavedAs = (id, uri, name, kind) => {
    const t = tabs.find(x => x.id === id);
    if (t && (kind === 'md' || kind === 'text')) {
      const dk = detect(name);
      t.uri = uri; t.title = name; t.saved = t.text; t.kind = dk.kind; t.lang = dk.lang;
      addRecent(uri, name); renderTabs(); updateStatus(); persist(); setMode(t.mode, true);
      const a = afterSave[id]; delete afterSave[id]; if (a) a();
    }
    toastMsg('Saved ' + name);
  };
  window.onSaveCancelled = (id) => { delete afterSave[id]; };

  // ---------- export ----------
  function baseName(t) { return t.title.replace(/\.[^.]+$/, '') || 'note'; }
  function htmlDoc(t) {
    const tmp = document.createElement('div'); renderInto(tmp, t);
    const css = 'body{font-family:system-ui,Roboto,"Noto Sans","Noto Sans Arabic",sans-serif;font-size:15px;line-height:1.6;max-width:820px;margin:24px auto;padding:0 16px;color:#111}' +
      'h1,h2{border-bottom:1px solid #ddd;padding-bottom:.2em}pre{background:#f4f4f4;padding:12px;border-radius:6px;overflow-x:auto;direction:ltr;text-align:left;white-space:pre-wrap}' +
      'code{font-family:monospace;background:#f4f4f4;padding:.1em .3em;border-radius:4px}pre code{background:none;padding:0}blockquote{border-inline-start:4px solid #4da3ff;margin:0;padding:.2em 1em;color:#555}' +
      'table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:6px 10px}th{background:#f0f0f0}img{max-width:100%}';
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(baseName(t)) + '</title><style>' + css + '</style></head><body dir="auto">' + tmp.innerHTML + '</body></html>';
  }
  function exportAs(fmt) {
    saveCurState(); const t = T(); if (!t) return;
    if (!N) return toastMsg('Export needs the Android app');
    const nm = baseName(t);
    if (fmt === 'txt') N.saveAs('x', nm + '.txt', 'text/plain', t.kind === 'md' ? mdPlain(t.text) : t.text, 'export');
    else if (fmt === 'md') N.saveAs('x', nm + '.md', 'text/markdown', t.text, 'export');
    else if (fmt === 'html') N.saveAs('x', nm + '.html', 'text/html', htmlDoc(t), 'export');
    else if (fmt === 'pdf') { toastMsg('Choose "Save as PDF" as the printer'); N.printPdf(htmlDoc(t), nm); }
    else if (fmt === 'docx') { const tmp = document.createElement('div'); renderInto(tmp, t); if (t.kind === 'code') { tmp.innerHTML = ''; const pre = document.createElement('pre'); pre.textContent = t.text; tmp.append(pre); } N.saveAs('x', nm + '.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', toDocx(tmp), 'docx'); }
    else if (fmt === 'xlsx') { const g = getTables(t); N.saveAs('x', nm + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', JSON.stringify(g.tables.map((rows, i) => ({ name: g.tables.length > 1 ? 'Table ' + (i + 1) : 'Sheet1', rows }))), 'xlsx'); }
    else if (fmt === 'csv') N.saveAs('x', nm + '.csv', 'text/csv', '\uFEFF' + toDelim(getTables(t).tables, ','), 'export');
    else if (fmt === 'tsv') N.saveAs('x', nm + '.tsv', 'text/tab-separated-values', '\uFEFF' + toDelim(getTables(t).tables, '\t'), 'export');
    else if (fmt === 'json') N.saveAs('x', nm + '.json', 'application/json', toJson(t), 'export');
    else if (fmt === 'rtf') N.saveAs('x', nm + '.rtf', 'application/rtf', toRtf(t.kind === 'md' ? mdPlain(t.text) : t.text), 'export');
    else if (fmt === 'xml') N.saveAs('x', nm + '.xml', 'application/xml', toXml(t), 'export');
    else if (fmt === 'other') otherExport(t);
  }
  function mimeFor(ext) {
    return ({ md: 'text/markdown', txt: 'text/plain', csv: 'text/csv', html: 'text/html', htm: 'text/html', json: 'application/json', xml: 'application/xml' })[ext] || 'application/octet-stream';
  }
  function otherExport(t) {
    let content = 'raw';
    dialog('Other format', '<p>Save with any file extension you need.</p><label>Extension</label><input type="text" id="oExt" placeholder="e.g. log, ini, yaml, srt" autocapitalize="off" autocorrect="off">' +
      '<label>Content</label><div class="seg" id="oKind"><button data-v="raw" class="on">Original text</button><button data-v="plain">Plain text (no Markdown)</button><button data-v="html">HTML</button><button data-v="csv">Table (comma)</button></div>',
      [['Cancel', null], ['Save', () => {
        const ext = ($('#oExt').value.trim().replace(/^\.+/, '') || 'txt').toLowerCase();
        const body = content === 'plain' ? (t.kind === 'md' ? mdPlain(t.text) : t.text) : content === 'html' ? htmlDoc(t) : content === 'csv' ? toDelim(getTables(t).tables, ',') : t.text;
        N.saveAs('x', baseName(t) + '.' + ext, 'application/octet-stream', body, 'export');
      }, true]]);
    $('#oKind').onclick = e => { const b = e.target.closest('button'); if (!b) return; content = b.dataset.v; $('#oKind').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  }
  // Tables: Markdown tables first; otherwise split lines by tab, comma or |
  function parseCsvLine(l) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out.map(x => x.trim());
  }
  function getTables(t) {
    const tables = [];
    if (t.kind === 'md') {
      const tmp = document.createElement('div'); tmp.innerHTML = mdToHtml(t.text);
      tmp.querySelectorAll('table').forEach(tb => { const rows = [...tb.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.textContent.trim())); if (rows.length) tables.push(rows); });
      if (tables.length) return { tables, structured: true };
    }
    const lines = t.text.replace(/\n+$/, '').split('\n');
    const half = Math.max(1, lines.length / 2);
    const sep = lines.some(l => l.includes('\t')) ? '\t' : lines.filter(l => l.includes(',')).length >= half ? ',' : lines.filter(l => l.includes('|')).length >= half ? '|' : null;
    let rows = lines.map(l => sep === ',' ? parseCsvLine(l) : sep === '|' ? l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(x => x.trim()) : sep ? l.split(sep) : [l]);
    if (sep === '|') rows = rows.filter(r => !r.every(c => /^:?-{2,}:?$/.test(c) || c === ''));
    return { tables: [rows], structured: !!sep };
  }
  function toDelim(tables, d) {
    return tables.map(rows => rows.map(r => r.map(c => (/["\r\n]/.test(c) || c.includes(d)) ? '"' + c.replace(/"/g, '""') + '"' : c).join(d)).join('\r\n')).join('\r\n\r\n') + '\r\n';
  }
  function toJson(t) {
    const g = getTables(t);
    if (g.structured) {
      const objs = g.tables.map(rows => { const h = rows[0] || []; return rows.slice(1).map(r => { const o = {}; h.forEach((k, i) => { o[k || 'col' + (i + 1)] = r[i] == null ? '' : r[i]; }); return o; }); });
      return JSON.stringify(objs.length === 1 ? objs[0] : objs, null, 2);
    }
    return JSON.stringify({ title: baseName(t), type: langLabel(t), text: t.text, lines: t.text.split('\n') }, null, 2);
  }
  function toXml(t) {
    const g = getTables(t), x = s => xe(String(s));
    let o = '<?xml version="1.0" encoding="UTF-8"?>\n<document title="' + x(baseName(t)) + '">\n';
    if (g.structured) g.tables.forEach(rows => { o += '  <table>\n' + rows.map(r => '    <row>' + r.map(c => '<cell>' + x(c) + '</cell>').join('') + '</row>\n').join('') + '  </table>\n'; });
    else t.text.split('\n').forEach(l => { o += '  <line>' + x(l) + '</line>\n'; });
    return o + '</document>\n';
  }
  function toRtf(text) {
    let o = '{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\fswiss Arial;}}\\f0\\fs24\n';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], c = text.charCodeAt(i);
      if (ch === '\\' || ch === '{' || ch === '}') o += '\\' + ch;
      else if (ch === '\n') o += '\\par\n';
      else if (ch === '\t') o += '\\tab ';
      else if (c < 128) o += ch;
      else o += '\\u' + (c > 32767 ? c - 65536 : c) + '?';
    }
    return o + '}';
  }

  function mdPlain(md) {
    const tmp = document.createElement('div'); tmp.innerHTML = mdToHtml(md); sanitize(tmp);
    tmp.querySelectorAll('li').forEach(li => { const cb = li.querySelector('input[type=checkbox]'); li.prepend(cb ? (cb.checked ? '[x]' : '[ ]') : (li.parentElement.tagName === 'OL' ? '' : '\u2022 ')); });
    tmp.querySelectorAll('table,thead,tbody').forEach(el => [...el.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); }));
    tmp.querySelectorAll('tr').forEach(tr => { tr.textContent = [...tr.children].map(c => c.textContent.trim()).join('\t'); });
    tmp.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,pre,blockquote,tr,hr').forEach(el => el.append('\n'));
    return tmp.textContent.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  // HTML (rendered preview) -> WordprocessingML body
  function xe(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  function toDocx(root) {
    let out = '';
    const runs = (node, st, acc) => {
      node.childNodes.forEach(n => {
        if (n.nodeType === 3) { if (n.nodeValue) acc.push({ t: n.nodeValue, st }); return; }
        if (n.nodeType !== 1) return;
        const tg = n.tagName; const s2 = Object.assign({}, st);
        if (tg === 'BR') { acc.push({ br: true }); return; }
        if (tg === 'INPUT') { acc.push({ t: n.checked ? '\u2611 ' : '\u2610 ', st }); return; }
        if (tg === 'IMG') { acc.push({ t: '[' + (n.alt || 'image') + ']', st }); return; }
        if (tg === 'STRONG' || tg === 'B') s2.b = 1;
        if (tg === 'EM' || tg === 'I') s2.i = 1;
        if (tg === 'DEL' || tg === 'S') s2.s = 1;
        if (tg === 'CODE') s2.code = 1;
        if (tg === 'A') { s2.u = 1; s2.color = '1155CC'; }
        if (tg === 'UL' || tg === 'OL') return; // nested lists handled by block walker
        runs(n, s2, acc);
      });
      return acc;
    };
    const runXml = (list, base, rtl) => list.map(r => {
      if (r.br) return '<w:r><w:br/></w:r>';
      const st = Object.assign({}, base, r.st);
      let p = '';
      if (st.code) p += '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>';
      if (st.b) p += '<w:b/><w:bCs/>';
      if (st.i) p += '<w:i/><w:iCs/>';
      if (st.s) p += '<w:strike/>';
      if (st.color) p += '<w:color w:val="' + st.color + '"/>';
      if (st.sz) p += '<w:sz w:val="' + st.sz + '"/><w:szCs w:val="' + st.sz + '"/>';
      if (st.u) p += '<w:u w:val="single"/>';
      if (st.code) p += '<w:shd w:val="clear" w:color="auto" w:fill="EEEEEE"/>';
      if (rtl) p += '<w:rtl/>';
      return '<w:r>' + (p ? '<w:rPr>' + p + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + xe(r.t) + '</w:t></w:r>';
    }).join('');
    const para = (list, o) => {
      o = o || {};
      const txt = list.map(r => r.t || '').join('');
      const rtl = RTL.test(txt);
      let pp = '';
      if (o.style) pp += '<w:pStyle w:val="' + o.style + '"/>';
      if (o.border) pp += '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="1" w:color="999999"/></w:pBdr>';
      if (o.shade) pp += '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>';
      pp += '<w:spacing w:after="' + (o.after == null ? 120 : o.after) + '"/>';
      if (o.ind) pp += '<w:ind w:left="' + o.ind + '" w:hanging="' + (o.hang || 0) + '"/>';
      if (rtl) pp += '<w:bidi/><w:jc w:val="right"/>';
      return '<w:p><w:pPr>' + pp + '</w:pPr>' + runXml(list, o.base || {}, rtl) + '</w:p>';
    };
    const HS = { H1: 40, H2: 34, H3: 30, H4: 27, H5: 25, H6: 24 };
    const walk = (node, ctx) => {
      node.childNodes.forEach(n => {
        if (n.nodeType === 3) { if (n.nodeValue.trim()) out += para([{ t: n.nodeValue, st: {} }], { ind: ctx.ind, base: ctx.base }); return; }
        if (n.nodeType !== 1) return;
        const tg = n.tagName;
        if (HS[tg]) out += para(runs(n, {}, []), { base: { b: 1, sz: HS[tg] }, after: 160, border: tg === 'H1' || tg === 'H2' });
        else if (tg === 'P') out += para(runs(n, {}, []), { ind: ctx.ind, base: ctx.base });
        else if (tg === 'UL' || tg === 'OL') {
          let k = parseInt(n.getAttribute('start') || '1', 10);
          [...n.children].forEach(li => {
            if (li.tagName !== 'LI') return;
            const lvl = (ctx.lvl || 0);
            const hasCb = li.querySelector(':scope > input[type=checkbox], :scope > p > input[type=checkbox]');
            const bullet = hasCb ? '' : (tg === 'OL' ? (k++) + '. ' : '\u2022 ');
            const inl = []; const blocks = [];
            li.childNodes.forEach(c => { if (c.nodeType === 1 && /^(UL|OL|PRE|BLOCKQUOTE|TABLE)$/.test(c.tagName)) blocks.push(c); else if (c.nodeType === 1 && c.tagName === 'P') { runs(c, {}, inl); inl.push({ t: ' ', st: {} }); } else { const w = document.createElement('span'); w.append(c.cloneNode(true)); runs(w, {}, inl); } });
            out += para([{ t: bullet, st: {} }].concat(inl), { ind: 400 + lvl * 400, hang: 300, after: 60, base: ctx.base });
            blocks.forEach(b => { const w = document.createElement('div'); w.append(b.cloneNode(true)); walk(w, { lvl: lvl + 1, ind: 400 + (lvl + 1) * 400, base: ctx.base }); });
          });
        }
        else if (tg === 'PRE') n.textContent.replace(/\n$/, '').split('\n').forEach((l, i, a) => { out += para([{ t: l || ' ', st: { code: 1 } }], { shade: 1, after: i === a.length - 1 ? 160 : 0, ind: ctx.ind }); });
        else if (tg === 'BLOCKQUOTE') walk(n, { ind: (ctx.ind || 0) + 500, base: Object.assign({}, ctx.base, { i: 1, color: '555555' }), lvl: ctx.lvl });
        else if (tg === 'HR') out += para([], { border: 1 });
        else if (tg === 'TABLE') {
          let x = '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => '<w:' + s + ' w:val="single" w:sz="4" w:color="999999"/>').join('') + '</w:tblBorders></w:tblPr>';
          n.querySelectorAll('tr').forEach(tr => {
            x += '<w:tr>';
            tr.querySelectorAll('th,td').forEach(c => { x += '<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>' + (c.tagName === 'TH' ? '<w:shd w:val="clear" w:color="auto" w:fill="EDEDED"/>' : '') + '</w:tcPr>' + para(runs(c, {}, []), { after: 0, base: c.tagName === 'TH' ? { b: 1 } : {} }) + '</w:tc>'; });
            x += '</w:tr>';
          });
          out += x + '</w:tbl>' + para([], { after: 120 });
        }
        else if (/^(DIV|SECTION|DETAILS|SUMMARY|DL|DD|DT|FIGURE)$/.test(tg)) {
          if (n.querySelector('p,ul,ol,pre,table,h1,h2,h3,blockquote')) walk(n, ctx);
          else if (n.textContent.trim()) { const style = n.style.whiteSpace; if (style === 'pre-wrap' || style === 'pre') n.textContent.split('\n').forEach(l => { out += para([{ t: l, st: {} }], { after: 0 }); }); else out += para(runs(n, {}, []), { ind: ctx.ind, base: ctx.base }); }
        }
        else out += para(runs(n, {}, []), { ind: ctx.ind, base: ctx.base });
      });
    };
    walk(root, {});
    return out || para([{ t: ' ', st: {} }]);
  }

  // ---------- find & replace ----------
  let fCase = false;
  function openFind() { closeDrawer(); const t = T(); if (t && t.mode === 'preview') setMode('edit'); $('#findbar').classList.remove('hidden'); const s = ed.value.slice(ed.selectionStart, ed.selectionEnd); if (s && s.length < 80) $('#fFind').value = s; $('#fFind').focus(); countMatches(); }
  function closeFind() { $('#findbar').classList.add('hidden'); }
  function norm(s) { return fCase ? s : s.toLowerCase(); }
  function countMatches() {
    const q = $('#fFind').value; if (!q) { $('#fInfo').textContent = ''; return; }
    const v = norm(ed.value), qq = norm(q); let n = 0, i = 0; while ((i = v.indexOf(qq, i)) >= 0) { n++; i += qq.length; }
    $('#fInfo').textContent = n + ' match' + (n === 1 ? '' : 'es');
  }
  function findNext(back) {
    const q = $('#fFind').value; if (!q) return;
    const v = norm(ed.value), qq = norm(q);
    let i = back ? v.lastIndexOf(qq, ed.selectionStart - 1) : v.indexOf(qq, ed.selectionEnd);
    if (i < 0) i = back ? v.lastIndexOf(qq) : v.indexOf(qq);
    if (i < 0) return toastMsg('Not found');
    ed.focus(); ed.setSelectionRange(i, i + q.length); scrollToSel();
  }
  function scrollToSel() {
    const before = ed.value.slice(0, ed.selectionStart).split('\n').length;
    const lh = S.fs * S.lh; ed.scrollTop = Math.max(0, (before - 3) * lh);
  }
  $('#fFind').addEventListener('input', countMatches);
  $('#fFind').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); findNext(false); } });
  $('#fNext').onclick = () => findNext(false); $('#fPrev').onclick = () => findNext(true);
  $('#fCase').onclick = () => { fCase = !fCase; $('#fCase').classList.toggle('on', fCase); countMatches(); };
  $('#fClose').onclick = closeFind;
  $('#fOne').onclick = () => {
    const q = $('#fFind').value; if (!q) return;
    const sel = ed.value.slice(ed.selectionStart, ed.selectionEnd);
    if (norm(sel) === norm(q)) { const s = ed.selectionStart, r = $('#fRep').value; setText(ed.value.slice(0, s) + r + ed.value.slice(ed.selectionEnd), s + r.length); }
    findNext(false); countMatches();
  };
  $('#fAll').onclick = () => {
    const q = $('#fFind').value; if (!q) return;
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), fCase ? 'g' : 'gi');
    const n = (ed.value.match(re) || []).length; if (!n) return toastMsg('Not found');
    const r = $('#fRep').value; setText(ed.value.replace(re, () => r), 0); countMatches(); toastMsg('Replaced ' + n);
  };

  // ---------- drawer / dialogs ----------
  function openDrawer() { renderRecent(); $('#drawer').classList.remove('hidden'); $('#shade').classList.remove('hidden'); ed.blur(); }
  function closeDrawer() { $('#drawer').classList.add('hidden'); $('#shade').classList.add('hidden'); }
  $('#bMenu').onclick = openDrawer; $('#shade').onclick = closeDrawer;
  $('#bMode').onclick = cycleMode;
  $('#bSave').onclick = () => { const t = T(); if (t) saveTab(t); };
  $('#drawer').addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const m = b.dataset.m; closeDrawer(); const t = T();
    if (m === 'new') newTab();
    else if (m === 'open') N ? N.openFile() : toastMsg('Needs the Android app');
    else if (m === 'save') t && saveTab(t);
    else if (m === 'saveas') t && saveAsDialog(t);
    else if (m.startsWith('ex-')) exportAs(m.slice(3));
    else if (m === 'share') { saveCurState(); N && N.share(t.text, t.title); }
    else if (m === 'find') openFind();
    else if (m === 'kind') chooseLang(t);
    else if (m === 'close') t && closeTab(t.id);
    else if (m === 'settings') openSettings();
  });

  function chooseLang(t) {
    dialog('Language / file type', '<p style="font-size:15px;color:var(--muted)">Colors code and changes how the preview works. The file itself is not changed.</p><div class="seg" id="lSeg">' +
      LANG_MENU.map((l, i) => '<button data-i="' + i + '"' + (l[0] === t.kind && l[1] === (t.lang || '') ? ' class="on"' : '') + '>' + l[2] + '</button>').join('') + '</div>', [['Close', null]]);
    $('#lSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; const l = LANG_MENU[+b.dataset.i]; t.kind = l[0]; t.lang = l[1]; closeModal(); setMode(t.mode); renderTabs(); persist(); toastMsg(l[2]); };
  }

  function dialog(title, html, btns) {
    $('#mbox').innerHTML = '<h3>' + esc(title) + '</h3>' + html + '<div class="mbtns"></div>';
    const box = $('#mbox .mbtns');
    btns.forEach(([label, fn, pri]) => {
      const b = document.createElement('button'); b.textContent = label; if (pri) b.className = 'pri';
      b.onclick = () => { closeModal(); if (fn) fn(); }; box.append(b);
    });
    $('#modal').classList.remove('hidden');
  }
  function closeModal() { $('#modal').classList.add('hidden'); }

  function openSettings() {
    const seg = (id, opts, val) => '<div class="seg" id="' + id + '">' + opts.map(([v, l]) => '<button data-v="' + v + '"' + (String(v) === String(val) ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div>';
    const tg = (id, label, on) => '<div class="tg"><span>' + label + '</span><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '></div>';
    dialog('Settings',
      '<label>Default text size</label><div class="fsrow"><button class="sb" id="sMinus" style="font-size:22px">A&minus;</button><input type="range" id="sFs" min="10" max="60" value="' + S.fs + '"><button class="sb" id="sPlus" style="font-size:22px">A+</button><b id="sFsV">' + S.fs + '</b></div>' +
      '<div class="sample" id="sSample" dir="auto">The quick brown fox. \u0633\u0644\u0627\u0645\u060c \u0627\u06cc\u0646 \u06cc\u06a9 \u0646\u0645\u0648\u0646\u0647 \u0627\u0633\u062a.</div>' +
      '<label>Font</label>' + seg('sFf', [['sans', 'Sans'], ['serif', 'Serif'], ['mono', 'Mono']], S.ff) +
      '<label>Line spacing</label>' + seg('sLh', [[1.3, 'Tight'], [1.6, 'Normal'], [1.9, 'Wide'], [2.2, 'Extra']], S.lh) +
      '<label>Theme</label>' + seg('sTh', [['dark', 'Dark'], ['light', 'Light'], ['sepia', 'Sepia'], ['contrast', 'High contrast']], S.theme) +
      '<label>Text direction</label>' + seg('sDir', [['auto', 'Auto'], ['ltr', 'Left to right'], ['rtl', 'Right to left']], S.dir) +
      '<label>Options</label>' +
      tg('sWrap', 'Word wrap', S.wrap) + tg('sHl', 'Color code while editing (Python, Java...)', S.hlEdit) + tg('sSug', 'Keyboard suggestions / spellcheck', S.suggest) +
      tg('sAuto', 'Auto-save opened files', S.autosave) + tg('sMd', 'Show Markdown toolbar', S.mdbar) + tg('sSt', 'Show status bar', S.status) +
      '<p style="font-size:14px;color:var(--muted)">Tip: pinch the page with two fingers to resize text. The size is remembered.</p>',
      [['Reset', () => { S = Object.assign({}, DEF); applySettings(); }], ['Done', null, true]]);
    const live = () => { applySettings(); $('#sFsV').textContent = S.fs; $('#sFs').value = S.fs; const sm = $('#sSample'); sm.style.fontSize = S.fs + 'px'; sm.style.fontFamily = FONTS[S.ff]; sm.style.lineHeight = S.lh; };
    $('#sFs').oninput = e => { S.fs = +e.target.value; live(); };
    $('#sMinus').onclick = () => { S.fs -= 1; live(); }; $('#sPlus').onclick = () => { S.fs += 1; live(); };
    const segBind = (id, key, num) => $('#' + id).onclick = e => { const b = e.target.closest('button'); if (!b) return; S[key] = num ? +b.dataset.v : b.dataset.v; $('#' + id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); live(); };
    segBind('sFf', 'ff'); segBind('sLh', 'lh', true); segBind('sTh', 'theme'); segBind('sDir', 'dir');
    const tgBind = (id, key) => $('#' + id).onchange = e => { S[key] = e.target.checked; live(); };
    tgBind('sWrap', 'wrap'); tgBind('sHl', 'hlEdit'); tgBind('sSug', 'suggest'); tgBind('sAuto', 'autosave'); tgBind('sMd', 'mdbar'); tgBind('sSt', 'status');
    live();
  }

  // ---------- misc ----------
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  let toastT = 0;
  function toastMsg(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 1800); }
  window.toastMsg = toastMsg;
  window.onAppPause = persist;
  window.onBack = () => {
    if (!$('#modal').classList.contains('hidden')) { closeModal(); return true; }
    if (!$('#drawer').classList.contains('hidden')) { closeDrawer(); return true; }
    if (!$('#findbar').classList.contains('hidden')) { closeFind(); return true; }
    persist(); return false;
  };
  window.checkLaunch = () => {
    if (!N) return;
    let o = {}; try { o = JSON.parse(N.takeLaunch()); } catch (e) {}
    if (o.uri) openUri(o.uri);
    else if (o.text) newTab({ text: o.text, kind: 'md' });
  };

  // ---------- init ----------
  applySettings();
  if (!tabs.length) newTab();
  else { tabs.forEach(t => { t.undo = []; t.redo = []; }); switchTo(tabs.find(t => t.id === cur) ? cur : tabs[0].id); }
  renderRecent();
  window.checkLaunch();
})();
