/* Issue Command Center – plain JavaScript, no build step, no server.
   All data is kept in this browser's localStorage. */
(function () {
'use strict';

/* ---------- constants ---------- */
var KEY = 'icc_data_v1';
var THEMES = { 'Ocean': '#0A66E6', 'Sunset Peach': '#C2410C', 'Crimson Red': '#DC2626', 'Mint Fresh': '#047857', 'Lavender': '#6D28D9' };
var PRIOS = ['Critical', 'High', 'Medium', 'Low'];
var STATUSES = ['Open', 'In Progress', 'Reopen', 'On Hold', 'Closed'];
var PCOL = { Critical: '#DC2626', High: '#EA580C', Medium: '#CA8A04', Low: '#2563EB' };
var SCOL = { Open: '#2563EB', 'In Progress': '#4F46E5', Reopen: '#D97706', 'On Hold': '#64748B', Closed: '#16A34A' };

var DEFAULTS = {
  appName: 'Issue Command Center',
  modules: ['Frontend', 'Backend', 'Mobile', 'Design'],
  categories: ['Bug', 'Feature', 'Improvement', 'Design', 'Change Request'],
  people: [],
  theme: 'Ocean',
  dark: false,
  seq: {},
  last: null,
  issues: []
};

/* ---------- storage ---------- */
var D = load();
function load() {
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) { var d = JSON.parse(raw); for (var k in DEFAULTS) if (!(k in d)) d[k] = JSON.parse(JSON.stringify(DEFAULTS[k])); return d; }
  } catch (e) { /* fall through */ }
  return JSON.parse(JSON.stringify(DEFAULTS));
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(D)); return true; }
  catch (e) { toast('Storage is full – remove some photos or export a backup'); return false; }
}

/* ---------- view state (not saved) ---------- */
var S = { view: 'list', q: '', mods: [], pris: [], status: 'All', kpi: null, chipMod: null, chipPri: null,
  date: { field: 'closed', from: '', to: '' }, sort: 'default' };

/* ---------- helpers ---------- */
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function pd(s) { if (!s) return null; var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
function today() { var t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
var MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fd(d) { return d ? String(d.getDate()).padStart(2, '0') + ' ' + MN[d.getMonth()] + ' ' + d.getFullYear() : '—'; }
function toast(msg) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function prefix(mod) { return (String(mod).replace(/[^A-Za-z]/g, '').slice(0, 3) || 'ISS').toUpperCase(); }
function nextId(mod) { var p = prefix(mod); D.seq[p] = (D.seq[p] || 0) + 1; return p + '-' + String(D.seq[p]).padStart(4, '0'); }

/* derived fields */
function enrich(x) {
  x._open = pd(x.opened); x._target = pd(x.target); x._closed = pd(x.closed);
  x._active = x.status !== 'Closed';
  if (x._open) { var end = (!x._active && x._closed) ? x._closed : today(); x.daysOpen = Math.max(0, Math.round((end - x._open) / 864e5)); } else x.daysOpen = null;
  x._overdue = x._active && x._target && x._target < today();
  return x;
}
function all() { return D.issues.map(enrich); }

/* ---------- filtering ---------- */
function base() {
  var q = S.q.toLowerCase().trim();
  return all().filter(function (x) {
    if (q && (x.id + ' ' + x.desc + ' ' + x.module + ' ' + x.assignedTo + ' ' + x.raisedBy + ' ' + x.category).toLowerCase().indexOf(q) < 0) return false;
    if (S.mods.length && S.mods.indexOf(x.module) < 0) return false;
    if (S.pris.length && S.pris.indexOf(x.priority) < 0) return false;
    if (S.status !== 'All' && x.status !== S.status) return false;
    if (S.kpi === 'active' && !(x.status === 'Open' || x.status === 'Reopen' || x.status === 'In Progress')) return false;
    if (S.kpi === 'critical' && !(x.priority === 'Critical' && x._active)) return false;
    if (S.kpi === 'overdue' && !x._overdue) return false;
    if (S.kpi === 'closed' && x.status !== 'Closed') return false;
    if (S.date.from || S.date.to) {
      var dv = { closed: x._closed, opened: x._open, target: x._target }[S.date.field];
      if (!dv) return false;
      if (S.date.from && dv < pd(S.date.from)) return false;
      if (S.date.to && dv > pd(S.date.to)) return false;
    }
    return true;
  });
}
function filtered() {
  var l = base().filter(function (x) { return (!S.chipMod || x.module === S.chipMod) && (!S.chipPri || x.priority === S.chipPri); });
  var pr = function (p) { var i = PRIOS.indexOf(p); return i < 0 ? 9 : i; };
  var dd = function (x) { return x.daysOpen == null ? -1 : x.daysOpen; };
  if (S.sort === 'oldest') l.sort(function (a, b) { return dd(b) - dd(a); });
  else if (S.sort === 'newest') l.sort(function (a, b) { return dd(a) - dd(b); });
  else if (S.sort === 'priority') l.sort(function (a, b) { return pr(a.priority) - pr(b.priority) || dd(b) - dd(a); });
  else l.sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
  return l;
}

/* ---------- render pieces ---------- */
function ring(p, color) {
  var c = 2 * Math.PI * 18, off = c * (1 - Math.min(1, p));
  return '<svg class="ring" viewBox="0 0 46 46"><circle cx="23" cy="23" r="18" fill="none" stroke="var(--track)" stroke-width="5"/><circle cx="23" cy="23" r="18" fill="none" stroke="' + color + '" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + c + '" data-off="' + off + '" transform="rotate(-90 23 23)" style="transition:stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)"/><text x="23" y="26.5" text-anchor="middle">' + Math.round(p * 100) + '%</text></svg>';
}
function icon(path, bg) { return '<div class="kicon" style="background:' + bg + '"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg></div>'; }
function countUp(el, n) {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = n; return; }
  var t0 = null; function step(t) { if (!t0) t0 = t; var p = Math.min(1, (t - t0) / 700); el.textContent = Math.round(n * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); } requestAnimationFrame(step);
}
function renderKpis(a) {
  var t = a.length || 1;
  var act = a.filter(function (x) { return x.status === 'Open' || x.status === 'Reopen' || x.status === 'In Progress'; }).length;
  var crit = a.filter(function (x) { return x.priority === 'Critical' && x._active; }).length;
  var od = a.filter(function (x) { return x._overdue; }).length;
  var cl = a.filter(function (x) { return x.status === 'Closed'; }).length;
  var K = [
    { k: null, n: a.length, l: 'Total Issues', s: 'All modules', p: a.length ? 1 : 0, c: 'var(--accent)', i: icon('<path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>', 'linear-gradient(135deg,var(--g1),var(--g2))') },
    { k: 'active', n: act, l: 'Active', s: 'Open, in progress, reopened', p: act / t, c: '#F59E0B', i: icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 'linear-gradient(135deg,#FBBF24,#F59E0B)') },
    { k: 'critical', n: crit, l: 'Critical Active', s: 'High-impact', p: crit / t, c: '#DC2626', i: icon('<path d="M12 3c1 3 4 4 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-7z"/>', 'linear-gradient(135deg,#F87171,#DC2626)'), alert: crit > 0 },
    { k: 'overdue', n: od, l: 'Overdue', s: 'Past target date', p: od / t, c: '#EA580C', i: icon('<path d="m12 3 10 18H2L12 3z"/><path d="M12 10v4"/><path d="M12 17h.01"/>', 'linear-gradient(135deg,#FB923C,#EA580C)'), alert: od > 0 },
    { k: 'closed', n: cl, l: 'Closed', s: 'Resolved', p: cl / t, c: '#16A34A', i: icon('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>', 'linear-gradient(135deg,#4ADE80,#16A34A)') }
  ];
  $('kpis').innerHTML = K.map(function (x, i) {
    return '<div class="panel kpi' + (x.alert ? ' alert' : '') + (S.kpi === x.k && x.k ? ' on' : '') + '" data-k="' + (x.k || '') + '" style="animation-delay:' + (i * 60) + 'ms"><div class="top">' + x.i + ring(x.p, x.c) + '</div><div class="num" data-n="' + x.n + '">0</div><div class="lab">' + x.l + '</div><div class="s">' + x.s + '</div></div>';
  }).join('');
  requestAnimationFrame(function () {
    document.querySelectorAll('.ring circle[data-off]').forEach(function (c) { c.style.strokeDashoffset = c.getAttribute('data-off'); });
    document.querySelectorAll('.kpi .num').forEach(function (el) { countUp(el, +el.getAttribute('data-n')); });
  });
}
function renderStatus() {
  $('statusRow').innerHTML = '<span class="lbl">▽ STATUS:</span>' + ['All'].concat(STATUSES).map(function (s) {
    return '<button class="chip' + (S.status === s ? ' on' : '') + '" data-st="' + s + '">' + (s === 'All' ? '' : '<span class="dot" style="background:' + SCOL[s] + '"></span>') + s + '</button>';
  }).join('');
}
function renderActive() {
  var a = [];
  if (S.date.from || S.date.to) {
    var n = { closed: 'Closed Date', opened: 'Date Opened', target: 'Target Date' }[S.date.field];
    a.push('<span class="achip">📅 ' + n + ': ' + (S.date.from ? fd(pd(S.date.from)) : '…') + ' to ' + (S.date.to ? fd(pd(S.date.to)) : '…') + ' <button data-clear="date">×</button></span>');
  }
  if (S.kpi) a.push('<span class="achip">' + { active: 'Active only', critical: 'Critical active', overdue: 'Overdue only', closed: 'Closed only' }[S.kpi] + ' <button data-clear="kpi">×</button></span>');
  $('activeChips').innerHTML = a.join('');
  var set = function (id, txt, on) { var b = $(id); b.innerHTML = txt + ' ▾'; b.classList.toggle('active', !!on); };
  set('fMod', S.mods.length ? (S.mods.length === 1 ? esc(S.mods[0]) : S.mods.length + ' Modules') : 'All Modules', S.mods.length);
  set('fPri', S.pris.length ? (S.pris.length === 1 ? S.pris[0] : S.pris.length + ' Priorities') : 'All Priorities', S.pris.length);
  set('fDate', '📅 Date Range', S.date.from || S.date.to);
  set('fSort', '⇅ Sort: ' + { default: 'Default', oldest: 'Oldest first', newest: 'Newest first', priority: 'Priority' }[S.sort], S.sort !== 'default');
}
function renderSummary() {
  var b = base(), cnt = function (f) { return b.filter(f).length; };
  var h = '<button class="chip' + (!S.chipMod && !S.chipPri ? ' on' : '') + '" data-chip="all"><b>Total issues: ' + b.length + '</b></button><span class="sep"></span>';
  h += D.modules.map(function (m) { var n = cnt(function (x) { return x.module === m; }); return '<button class="chip' + (S.chipMod === m ? ' on' : '') + '" data-chip="m:' + esc(m) + '"' + (n ? '' : ' disabled') + '>' + (S.chipMod === m ? '✓ ' : '') + esc(m) + ': ' + n + '</button>'; }).join('');
  h += '<span class="sep"></span>' + PRIOS.map(function (p) {
    var n = cnt(function (x) { return x.priority === p; }), on = S.chipPri === p;
    return '<button class="chip' + (on ? ' on' : '') + '" data-chip="p:' + p + '"' + (n ? '' : ' disabled') + (on ? ' style="background:' + PCOL[p] + ';border-color:' + PCOL[p] + '"' : '') + '><span class="dot" style="background:' + (on ? '#fff' : PCOL[p]) + '"></span>' + p + ': ' + n + '</button>';
  }).join('');
  $('summary').innerHTML = h;
}
function age(x) { if (x.daysOpen == null) return '<span class="age n">—</span>'; if (!x._active) return '<span class="age n">' + x.daysOpen + 'd</span>'; var c = x.daysOpen >= 14 ? 'r' : x.daysOpen >= 7 ? 'a' : 'g'; return '<span class="age ' + c + '">' + x.daysOpen + 'd</span>'; }
function pill(p) { return p ? '<span class="p ' + p + '">● ' + esc(p) + '</span>' : ''; }
function spill(s) { return '<span class="p s ' + String(s).replace(/\s+/g, '-') + '">' + esc(s) + '</span>'; }
function meta(x) { return esc(x.category || '') + (x._overdue ? ' · <span class="od">Overdue</span>' : '') + (x.photo ? ' · 📷' : ''); }

function welcome() {
  return '<div class="panel welcome"><div class="big">＋</div><h2>No issues yet</h2><p>Log your first issue to start tracking. Everything stays in this browser.</p><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn-new" data-act="new">＋ New Issue</button><button class="fbtn" data-act="import">⬆ Import Excel / CSV</button></div></div>';
}
function renderList(l) {
  if (!D.issues.length) return welcome();
  if (!l.length) return '<div class="panel empty">No issues match these filters.</div>';
  var rows = l.map(function (x, i) {
    return '<tr data-id="' + x.uid + '" style="animation-delay:' + Math.min(i, 20) * 25 + 'ms"><td class="muted">' + (i + 1) + '</td><td><span class="idc">' + esc(x.id) + '</span></td><td><span class="mod">' + esc(x.module) + '</span></td><td><div class="desc">' + esc(x.desc) + '</div><div class="meta">' + meta(x) + '</div></td><td>' + pill(x.priority) + '</td><td>' + spill(x.status) + '</td><td>' + esc(x.assignedTo || '—') + '</td><td class="muted">' + fd(x._open) + '</td><td class="muted">' + fd(x._closed) + '</td><td>' + age(x) + '</td><td class="rowact"><button class="mini" data-edit="' + x.uid + '" title="Edit">✎</button></td></tr>';
  }).join('');
  var cards = l.map(function (x, i) {
    return '<div class="icard" data-id="' + x.uid + '" style="animation-delay:' + Math.min(i, 20) * 25 + 'ms"><div class="r1"><span class="idc">' + esc(x.id) + '</span><span class="pills">' + pill(x.priority) + spill(x.status) + '</span></div><div class="desc">' + esc(x.desc) + '</div><div class="meta">' + esc(x.module) + ' · ' + meta(x) + '</div><div class="r3"><span>👤 ' + esc(x.assignedTo || 'Unassigned') + '</span><span>Opened ' + fd(x._open) + (x._closed ? ' · Closed ' + fd(x._closed) : '') + '</span>' + age(x) + '</div></div>';
  }).join('');
  return '<div class="panel tablewrap"><table><thead><tr><th>#</th><th>Issue <small style="color:var(--accent)">' + l.length + '</small></th><th>Module</th><th>Description</th><th>Priority</th><th>Status</th><th>Assigned to</th><th>Opened</th><th>Closed date</th><th>Days open</th><th></th></tr></thead><tbody>' + rows + '</tbody></table><div class="cards">' + cards + '</div></div>';
}
function renderBoard(l) {
  if (!D.issues.length) return welcome();
  return '<div class="board">' + ['Open', 'In Progress', 'On Hold', 'Closed'].map(function (s) {
    var items = l.filter(function (x) { return s === 'Open' ? (x.status === 'Open' || x.status === 'Reopen') : x.status === s; });
    return '<div class="panel col"><div class="colh" style="border-bottom-color:' + SCOL[s] + '"><span><span class="dot" style="background:' + SCOL[s] + '"></span> ' + (s === 'Open' ? 'Open / Reopen' : s) + '</span><span class="count">' + items.length + '</span></div>' +
      items.map(function (x, i) { return '<div class="bcard" data-id="' + x.uid + '" style="animation-delay:' + Math.min(i, 15) * 30 + 'ms"><div class="r1"><span class="idc">' + esc(x.id) + '</span>' + pill(x.priority) + '</div><div class="desc">' + esc(x.desc) + '</div><div class="r3"><span>' + esc(x.module) + (x._overdue ? ' · <span class="od">Overdue</span>' : '') + '</span>' + age(x) + '</div></div>'; }).join('') + '</div>';
  }).join('') + '</div>';
}
function renderInsights(l) {
  if (!D.issues.length) return welcome();
  var h = '<div class="ins">';
  h += '<div class="panel card"><h3>Closed vs open by priority</h3><div class="cs">Share of issues resolved at each priority</div>' + PRIOS.map(function (p) {
    var a = l.filter(function (x) { return x.priority === p; }), c = a.filter(function (x) { return !x._active; }).length, n = a.length, pc = n ? Math.round(c / n * 100) : 0;
    return '<div class="brow"><div class="bl"><span><span class="dot" style="background:' + PCOL[p] + '"></span> ' + p + '</span><span><b style="color:var(--text)">' + pc + '% resolved</b> (' + c + ' closed, ' + (n - c) + ' open)</span></div><div class="track"><div class="fill" data-w="' + pc + '"></div></div></div>';
  }).join('') + '</div>';
  var tot = l.length || 1, acc = 0, C = 2 * Math.PI * 48;
  var segs = STATUSES.map(function (s) { var n = l.filter(function (x) { return x.status === s; }).length, len = n / tot * C, seg = '<circle cx="60" cy="60" r="48" fill="none" stroke="' + SCOL[s] + '" stroke-width="16" stroke-dasharray="0 ' + C + '" data-da="' + len + ' ' + (C - len) + '" stroke-dashoffset="' + (-acc) + '" transform="rotate(-90 60 60)" style="transition:stroke-dasharray 1s cubic-bezier(.2,.8,.2,1)"/>'; acc += len; return seg; }).join('');
  h += '<div class="panel card"><h3>Status distribution</h3><div class="cs">Where the issues are right now</div><div class="donutwrap"><svg class="donut" width="130" height="130" viewBox="0 0 120 120"><circle cx="60" cy="60" r="48" fill="none" stroke="var(--track)" stroke-width="16"/>' + segs + '<text x="60" y="60" text-anchor="middle" font-size="22" font-weight="800">' + l.length + '</text><text x="60" y="76" text-anchor="middle" font-size="10" fill="var(--sec)">issues</text></svg><div class="legend">' + STATUSES.map(function (s) { var n = l.filter(function (x) { return x.status === s; }).length, pc = Math.round(n / tot * 100); return '<div class="brow"><div class="bl"><span><span class="dot" style="background:' + SCOL[s] + '"></span> ' + s + '</span><span>' + n + ' (' + pc + '%)</span></div><div class="track"><div class="fill" data-w="' + pc + '" style="background:' + SCOL[s] + '"></div></div></div>'; }).join('') + '</div></div></div>';
  h += '<div class="panel card full"><h3>Module health</h3><div class="cs">Active, closed and overdue issues per module</div><div class="mods">' + D.modules.map(function (m) {
    var a = l.filter(function (x) { return x.module === m; });
    return '<div class="mbox"><div class="mh"><span>' + esc(m) + '</span><span class="count">' + a.length + '</span></div><div class="mstats"><div><b style="color:#2563EB">' + a.filter(function (x) { return x._active; }).length + '</b><span>Active</span></div><div><b style="color:#16A34A">' + a.filter(function (x) { return !x._active; }).length + '</b><span>Closed</span></div><div><b style="color:#DC2626">' + a.filter(function (x) { return x._overdue; }).length + '</b><span>Overdue</span></div></div></div>';
  }).join('') + '</div></div>';
  var wk = [], t = today(), mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  for (var i = 5; i >= 0; i--) { var s = new Date(mon); s.setDate(mon.getDate() - 7 * i); var e = new Date(s); e.setDate(s.getDate() + 7);
    wk.push({ s: s, o: l.filter(function (x) { return x._open && x._open >= s && x._open < e; }).length, c: l.filter(function (x) { return x._closed && x._closed >= s && x._closed < e; }).length }); }
  var mx = Math.max.apply(null, wk.map(function (w) { return Math.max(w.o, w.c); }).concat([1]));
  h += '<div class="panel card full"><h3>Weekly opened vs closed</h3><div class="cs"><span class="dot" style="background:var(--accent)"></span> Opened &nbsp; <span class="dot" style="background:#16A34A"></span> Closed</div><div class="weeks">' + wk.map(function (w) { return '<div class="wk"><div class="wbars"><div style="background:var(--accent)" data-h="' + (w.o / mx * 120) + '"></div><div style="background:#16A34A" data-h="' + (w.c / mx * 120) + '"></div></div><small>' + fd(w.s).slice(0, 6) + '</small><small>' + w.o + ' / ' + w.c + '</small></div>'; }).join('') + '</div></div>';
  return h + '</div>';
}
function render() {
  var a = all();
  $('appName').textContent = D.appName; document.title = D.appName;
  renderKpis(a); renderStatus(); renderActive(); renderSummary();
  var l = filtered();
  $('showing').innerHTML = 'Showing <b>' + l.length + '</b> of <b>' + a.length + '</b> issues';
  var v = $('view');
  v.innerHTML = S.view === 'board' ? renderBoard(l) : S.view === 'insights' ? renderInsights(l) : renderList(l);
  v.style.animation = 'none'; void v.offsetHeight; v.style.animation = 'fade .3s both';
  requestAnimationFrame(function () {
    v.querySelectorAll('.fill').forEach(function (f) { f.style.width = f.getAttribute('data-w') + '%'; });
    v.querySelectorAll('[data-da]').forEach(function (c) { c.setAttribute('stroke-dasharray', c.getAttribute('data-da')); });
    v.querySelectorAll('[data-h]').forEach(function (b) { b.style.height = b.getAttribute('data-h') + 'px'; });
  });
  moveInd();
}
function moveInd() { var on = document.querySelector('.tab.on'), ind = $('ind'); if (on) { ind.style.left = on.offsetLeft + 'px'; ind.style.width = on.offsetWidth + 'px'; } }

/* ---------- theme ---------- */
function applyTheme() {
  document.documentElement.setAttribute('data-theme', D.theme);
  document.documentElement.setAttribute('data-dark', D.dark ? '1' : '0');
  $('btnDark').innerHTML = D.dark
    ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    : '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
}

/* ---------- popovers ---------- */
var openPop = null;
function closePop() { if (openPop) { openPop.remove(); openPop = null; } }
function pop(btn, html, onclick) {
  closePop(); var p = document.createElement('div'); p.className = 'pop'; p.innerHTML = html; document.body.appendChild(p);
  var r = btn.getBoundingClientRect(), w = p.offsetWidth;
  p.style.left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - w - 8)) + 'px';
  p.style.top = (window.scrollY + r.bottom + 8) + 'px';
  p.addEventListener('click', function (e) { e.stopPropagation(); if (onclick) onclick(e, p); }); openPop = p;
}
function multi(btn, title, items, sel, colors) {
  var draw = function () { return '<h4>' + title + '</h4>' + (items.length ? items.map(function (m) { var on = sel.indexOf(m) >= 0; return '<div class="opt' + (on ? ' on' : '') + '" data-v="' + esc(m) + '"><span>' + (colors ? '<span class="dot" style="background:' + colors[m] + '"></span> ' : '') + esc(m) + '</span><span class="ck">' + (on ? '✓' : '') + '</span></div>'; }).join('') : '<div class="hint" style="padding:6px">Nothing here yet</div>') + '<div class="pactions"><button class="pbtn" data-clear="1">Clear</button></div>'; };
  pop(btn, draw(), function (e, p) {
    var o = e.target.closest('.opt');
    if (o) { var v = o.getAttribute('data-v'), i = sel.indexOf(v); if (i >= 0) sel.splice(i, 1); else sel.push(v); p.innerHTML = draw(); S.chipMod = S.chipPri = null; render(); }
    if (e.target.getAttribute('data-clear')) { sel.length = 0; p.innerHTML = draw(); render(); }
  });
}

/* ---------- modal ---------- */
function modal(html, onReady) {
  var sc = document.createElement('div'); sc.className = 'scrim';
  sc.innerHTML = '<div class="panel modal">' + html + '</div>';
  document.body.appendChild(sc);
  var close = function () { sc.remove(); document.removeEventListener('keydown', kd); };
  var kd = function (e) { if (e.key === 'Escape') close(); };
  sc.addEventListener('mousedown', function (e) { if (e.target === sc) close(); });
  sc.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = close; });
  document.addEventListener('keydown', kd);
  if (onReady) onReady(sc, close);
  return close;
}
function opts(list, val, blank) {
  return (blank ? '<option value="">' + blank + '</option>' : '') + list.map(function (o) { return '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('');
}

/* photo: shrink to max 1000px JPEG so localStorage lasts */
function compress(file, cb) {
  var img = new Image(), url = URL.createObjectURL(file);
  img.onload = function () {
    var s = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url); cb(c.toDataURL('image/jpeg', 0.8));
  };
  img.onerror = function () { URL.revokeObjectURL(url); toast('Could not read that image'); };
  img.src = url;
}

function issueForm(x) {
  var isNew = !x;
  var prev = isNew && D.last ? D.last : {};
  x = x || { module: prev.module || D.modules[0] || '', category: prev.category || D.categories[0] || '', priority: prev.priority || 'Medium', status: 'Open', raisedBy: prev.raisedBy || '', assignedTo: prev.assignedTo || '', opened: iso(today()), target: '', closed: '', desc: '', comments: '', photo: '' };
  var photo = x.photo || '';
  var html = '<div class="mhead"><div style="display:flex;gap:8px;align-items:center"><h2 style="font-size:18px">' + (isNew ? 'New issue' : 'Edit ' + esc(x.id)) + '</h2></div><button class="x" data-close aria-label="Close">×</button></div>' +
    '<form class="form" id="f" autocomplete="off">' +
    '<div class="full"><label>Description *</label><textarea name="desc" required placeholder="What is wrong, or what is needed?">' + esc(x.desc) + '</textarea></div>' +
    '<div><label>Module</label><select name="module">' + opts(D.modules, x.module) + '</select></div>' +
    '<div><label>Category</label><select name="category">' + opts(D.categories, x.category) + '</select></div>' +
    '<div><label>Priority</label><select name="priority">' + opts(PRIOS, x.priority) + '</select></div>' +
    '<div><label>Status</label><select name="status">' + opts(STATUSES, x.status) + '</select></div>' +
    '<div><label>Raised by</label><select name="raisedBy">' + opts(D.people, x.raisedBy, '—') + '<option value="__add">＋ Add new name…</option></select></div>' +
    '<div><label>Assigned to</label><select name="assignedTo">' + opts(D.people, x.assignedTo, 'Unassigned') + '<option value="__add">＋ Add new name…</option></select></div>' +
    '<div><label>Date opened</label><input type="date" name="opened" value="' + esc(x.opened) + '"></div>' +
    '<div><label>Target date</label><input type="date" name="target" value="' + esc(x.target) + '"></div>' +
    '<div><label>Closed date</label><input type="date" name="closed" value="' + esc(x.closed) + '"><div class="hint">Filled in automatically when status is set to Closed</div></div>' +
    '<div class="full"><label>Screenshot</label><div class="drop" id="drop" tabindex="0">' + (photo ? '<img src="' + photo + '" alt="">' : '') + '<div id="dropTxt">' + (photo ? 'Click to replace · ' : '') + 'Click, drop or paste (Ctrl+V) an image</div></div><input type="file" accept="image/*" id="file" hidden>' + (photo ? '<button type="button" class="pbtn" id="rmPhoto" style="margin-top:6px">Remove photo</button>' : '') + '</div>' +
    '<div class="full"><label>Comments / resolution</label><textarea name="comments" placeholder="Notes, steps to reproduce, how it was fixed…">' + esc(x.comments) + '</textarea></div>' +
    '</form><div class="mfoot">' + (isNew ? (D.last ? '<span class="hint">Pre-filled from your last issue</span>' : '') : '<button class="pbtn danger" id="del">Delete</button>') +
    '<div class="r"><button class="pbtn" data-close>Cancel</button><button class="pbtn pri" id="saveBtn">' + (isNew ? 'Create issue' : 'Save changes') + '</button></div></div>';

  modal(html, function (sc, close) {
    var f = sc.querySelector('#f'), drop = sc.querySelector('#drop'), file = sc.querySelector('#file');
    var setPhoto = function (u) { photo = u; drop.innerHTML = (u ? '<img src="' + u + '" alt="">' : '') + '<div>' + (u ? 'Click to replace · ' : '') + 'Click, drop or paste (Ctrl+V) an image</div>'; };
    var take = function (fl) { if (fl && /^image\//.test(fl.type)) compress(fl, setPhoto); };
    drop.onclick = function () { file.click(); };
    file.onchange = function () { take(file.files[0]); };
    drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = function () { drop.classList.remove('over'); };
    drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); };
    sc.addEventListener('paste', function (e) { var it = [].slice.call(e.clipboardData.items || []).filter(function (i) { return /^image\//.test(i.type); })[0]; if (it) { e.preventDefault(); take(it.getAsFile()); } });
    var rm = sc.querySelector('#rmPhoto'); if (rm) rm.onclick = function () { setPhoto(''); rm.remove(); };
    ['raisedBy', 'assignedTo'].forEach(function (n) {
      var sel = f.elements[n], keep = sel.value;
      sel.onchange = function () {
        if (sel.value !== '__add') { keep = sel.value; return; }
        var name = (prompt('New name') || '').trim();
        if (name) {
          if (D.people.indexOf(name) < 0) { D.people.push(name); save(); }
          ['raisedBy', 'assignedTo'].forEach(function (m) { var s = f.elements[m], v = s.value === '__add' ? '' : s.value; s.innerHTML = opts(D.people, v, m === 'raisedBy' ? '—' : 'Unassigned') + '<option value="__add">＋ Add new name…</option>'; });
          sel.value = name; keep = name;
        } else sel.value = keep;
      };
    });
    f.elements.status.onchange = function () { if (this.value === 'Closed' && !f.elements.closed.value) f.elements.closed.value = iso(today()); if (this.value !== 'Closed') f.elements.closed.value = ''; };
    sc.querySelector('#saveBtn').onclick = function () {
      var v = {}; ['desc', 'module', 'category', 'priority', 'status', 'raisedBy', 'assignedTo', 'opened', 'target', 'closed', 'comments'].forEach(function (k) { v[k] = (f.elements[k].value || '').trim(); });
      if (!v.desc) { f.elements.desc.focus(); toast('Please add a description'); return; }
      if (v.status === 'Closed' && !v.closed) v.closed = iso(today());
      if (v.status !== 'Closed') v.closed = '';
      v.photo = photo;
      if (isNew) {
        v.uid = uid(); v.created = Date.now(); v.id = nextId(v.module);
        D.issues.push(v);
        D.last = { module: v.module, category: v.category, priority: v.priority, raisedBy: v.raisedBy, assignedTo: v.assignedTo };
      } else {
        var t = D.issues.filter(function (i) { return i.uid === x.uid; })[0];
        Object.keys(v).forEach(function (k) { t[k] = v[k]; });
      }
      if (!save()) { if (isNew) D.issues.pop(); return; }
      close(); render(); toast(isNew ? 'Issue ' + v.id + ' created' : 'Changes saved');
    };
    var del = sc.querySelector('#del');
    if (del) del.onclick = function () {
      if (del.dataset.sure) { D.issues = D.issues.filter(function (i) { return i.uid !== x.uid; }); save(); close(); render(); toast(x.id + ' deleted'); }
      else { del.dataset.sure = '1'; del.textContent = 'Tap again to delete'; }
    };
    setTimeout(function () { f.elements.desc.focus(); }, 50);
  });
}

function viewIssue(id) {
  var x = all().filter(function (i) { return i.uid === id; })[0]; if (!x) return;
  modal('<div class="mhead"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="idc">' + esc(x.id) + '</span>' + pill(x.priority) + spill(x.status) + (x._overdue ? '<span class="p" style="background:#FEE2E2;color:#B91C1C">Overdue</span>' : '') + '</div><button class="x" data-close aria-label="Close">×</button></div>' +
    (x.photo ? '<div class="photo"><img alt="Screenshot" src="' + x.photo + '"></div>' : '') +
    '<h2 style="font-size:19px;line-height:1.3">' + esc(x.desc) + '</h2><div class="meta" style="font-size:13px">' + esc(x.module) + ' · ' + esc(x.category || '') + '</div>' +
    '<div class="dgrid"><div><small>Raised by</small>' + esc(x.raisedBy || '—') + '</div><div><small>Assigned to</small>' + esc(x.assignedTo || '—') + '</div><div><small>Days open</small>' + age(x) + '</div><div><small>Opened</small>' + fd(x._open) + '</div><div><small>Target</small>' + fd(x._target) + '</div><div><small>Closed</small>' + fd(x._closed) + '</div></div>' +
    (x.comments ? '<div class="comments"><b>Comments / resolution</b><br>' + esc(x.comments) + '</div>' : '') +
    '<div class="mfoot"><div class="r">' + (x._active ? '<button class="pbtn" id="qClose">✓ Mark closed</button>' : '<button class="pbtn" id="qReopen">↺ Reopen</button>') + '<button class="pbtn pri" id="qEdit">✎ Edit</button></div></div>',
  function (sc, close) {
    sc.querySelector('#qEdit').onclick = function () { close(); issueForm(D.issues.filter(function (i) { return i.uid === id; })[0]); };
    var t = D.issues.filter(function (i) { return i.uid === id; })[0];
    var qc = sc.querySelector('#qClose'); if (qc) qc.onclick = function () { t.status = 'Closed'; t.closed = iso(today()); save(); close(); render(); toast(t.id + ' closed'); };
    var qr = sc.querySelector('#qReopen'); if (qr) qr.onclick = function () { t.status = 'Reopen'; t.closed = ''; save(); close(); render(); toast(t.id + ' reopened'); };
  });
}

/* ---------- settings ---------- */
function settings() {
  var lists = [['modules', 'Modules'], ['categories', 'Categories'], ['people', 'Team members']];
  var block = function (k, label) {
    return '<div class="full"><label>' + label + '</label><div class="listedit" data-list="' + k + '">' + D[k].map(function (v, i) { return '<div class="li"><span>' + esc(v) + '</span><button data-rm="' + k + ':' + i + '" title="Remove">×</button></div>'; }).join('') + '</div><div class="addrow"><input placeholder="Add to ' + label.toLowerCase() + '…" data-add="' + k + '"><button class="pbtn" data-addbtn="' + k + '">Add</button></div></div>';
  };
  var html = '<div class="mhead"><h2 style="font-size:18px">Settings</h2><button class="x" data-close aria-label="Close">×</button></div>' +
    '<div class="form"><div class="full"><label>App name</label><input id="sName" value="' + esc(D.appName) + '"></div>' +
    lists.map(function (l) { return block(l[0], l[1]); }).join('') +
    '<div class="full"><label>Backup</label><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pbtn" id="exJson">⬇ Export backup (.json)</button><button class="pbtn" id="exXlsx">⬇ Export Excel</button><button class="pbtn" id="exCsv">⬇ Export CSV</button><button class="pbtn" id="imJson">⬆ Import backup</button><input type="file" id="imFile" accept="application/json" hidden></div><div class="hint">Data lives only in this browser. Export regularly, or import a backup on another device.</div></div>' +
    '<div class="full"><label>Danger zone</label><button class="pbtn danger" id="wipe">Delete all issues</button></div></div>' +
    '<div class="mfoot"><div class="r"><button class="pbtn pri" data-close>Done</button></div></div>';
  var close = modal(html, function (sc) {
    var redraw = function () { close(); render(); settings(); };
    sc.querySelector('#sName').onchange = function () { D.appName = this.value.trim() || DEFAULTS.appName; save(); render(); };
    sc.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-rm').split(':'); D[p[0]].splice(+p[1], 1); save(); redraw(); }; });
    var add = function (k) { var inp = sc.querySelector('[data-add="' + k + '"]'), v = inp.value.trim(); if (v && D[k].indexOf(v) < 0) { D[k].push(v); save(); redraw(); } };
    sc.querySelectorAll('[data-addbtn]').forEach(function (b) { b.onclick = function () { add(b.getAttribute('data-addbtn')); }; });
    sc.querySelectorAll('[data-add]').forEach(function (i) { i.onkeydown = function (e) { if (e.key === 'Enter') add(i.getAttribute('data-add')); }; });
    sc.querySelector('#exJson').onclick = function () { download('issues-backup-' + iso(today()) + '.json', JSON.stringify(D, null, 2), 'application/json'); };
    sc.querySelector('#exXlsx').onclick = function () { if (D.issues.length) exportExcel(D.issues.slice()); else toast('There are no issues to export yet'); };
    sc.querySelector('#exCsv').onclick = function () { if (D.issues.length) exportCsv(D.issues.slice()); else toast('There are no issues to export yet'); };
    var imFile = sc.querySelector('#imFile');
    sc.querySelector('#imJson').onclick = function () { imFile.click(); };
    imFile.onchange = function () {
      var r = new FileReader();
      r.onload = function () { try { var d = JSON.parse(r.result); if (!Array.isArray(d.issues)) throw 0; for (var k in DEFAULTS) if (!(k in d)) d[k] = DEFAULTS[k]; D = d; save(); applyTheme(); redraw(); toast('Backup imported: ' + d.issues.length + ' issues'); } catch (e) { toast('That file is not a valid backup'); } };
      r.readAsText(imFile.files[0]);
    };
    var wipe = sc.querySelector('#wipe');
    wipe.onclick = function () { if (wipe.dataset.sure) { D.issues = []; D.seq = {}; D.last = null; save(); redraw(); toast('All issues deleted'); } else { wipe.dataset.sure = '1'; wipe.textContent = 'Tap again – this cannot be undone'; } };
  });
}
function download(name, text, type) {
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}


/* ---------- Excel (.xlsx) export – no library needed ---------- */
var CRC = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(files) { // files: [{name, text}] – stored (no compression), valid for Excel
  var enc = new TextEncoder(), parts = [], central = [], off = 0;
  var u16 = function (v) { return [v & 255, (v >>> 8) & 255]; }, u32 = function (v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; };
  files.forEach(function (f) {
    var name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
    var head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
    parts.push(new Uint8Array(head), name, data);
    central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), name);
    off += head.length + name.length + data.length;
  });
  var csize = central.reduce(function (a, b) { return a + b.length; }, 0);
  var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(csize), u32(off), u16(0)));
  return new Blob(parts.concat(central, [end]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function xml(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''); }
function colName(i) { var s = ''; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
var EXPORT_COLS = [['id', 'Issue ID', 12], ['module', 'Module', 14], ['desc', 'Description', 50], ['category', 'Category', 16], ['priority', 'Priority', 11], ['status', 'Status', 12], ['raisedBy', 'Raised By', 16], ['assignedTo', 'Assigned To', 16], ['opened', 'Date Opened', 13], ['target', 'Target Date', 13], ['closed', 'Date Closed', 13], ['daysOpen', 'Days Open', 10], ['overdue', 'Overdue', 9], ['comments', 'Comments / Resolution', 45]];
function exportRows(list) {
  return list.map(function (x) { x = enrich(x); return EXPORT_COLS.map(function (c) { if (c[0] === 'overdue') return x._overdue ? 'Yes' : 'No'; if (/^(opened|target|closed)$/.test(c[0])) return x['_' + { opened: 'open', target: 'target', closed: 'closed' }[c[0]]] || ''; return x[c[0]] == null ? '' : x[c[0]]; }); });
}
function exportExcel(list) {
  var rows = exportRows(list), n = rows.length + 1, last = colName(EXPORT_COLS.length - 1);
  var serial = function (d) { return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5); };
  var cell = function (v, r, c, st) {
    var ref = colName(c) + r;
    if (v instanceof Date) return '<c r="' + ref + '" s="2"><v>' + serial(v) + '</v></c>';
    if (typeof v === 'number') return '<c r="' + ref + '"><v>' + v + '</v></c>';
    return '<c r="' + ref + '" t="inlineStr"' + (st ? ' s="' + st + '"' : ' s="3"') + '><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
  };
  var sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
    EXPORT_COLS.map(function (c, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + c[2] + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' +
    '<row r="1">' + EXPORT_COLS.map(function (c, i) { return cell(c[1], 1, i, 1); }).join('') + '</row>' +
    rows.map(function (r, ri) { return '<row r="' + (ri + 2) + '">' + r.map(function (v, ci) { return v === '' ? '' : cell(v, ri + 2, ci); }).join('') + '</row>'; }).join('') +
    '</sheetData><autoFilter ref="A1:' + last + n + '"/></worksheet>';
  var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd-mmm-yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0A66E6"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  var blob = zip([
    { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Issues" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Issues!$A$1:$' + last + '$' + n + '</definedName></definedNames></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', text: sheet },
    { name: 'xl/styles.xml', text: styles }
  ]);
  saveBlob('issues-' + iso(today()) + '.xlsx', blob);
}
function exportCsv(list) {
  var q = function (v) { if (v instanceof Date) v = iso(v); v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var text = '\ufeff' + [EXPORT_COLS.map(function (c) { return c[1]; }).join(',')].concat(exportRows(list).map(function (r) { return r.map(q).join(','); })).join('\r\n');
  saveBlob('issues-' + iso(today()) + '.csv', new Blob([text], { type: 'text/csv' }));
}
function saveBlob(name, blob) {
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function exportMenu(btn) {
  var shown = filtered().length, total = D.issues.length;
  pop(btn, '<h4>Export issues</h4>' +
    '<label style="display:flex;gap:8px;align-items:center;margin:2px 6px 8px;cursor:pointer"><input type="checkbox" id="exOnly"' + (shown !== total ? ' checked' : '') + '> Only what is shown now (' + shown + ' of ' + total + ')</label>' +
    '<div class="opt" data-x="xlsx"><span>📗 Excel sheet (.xlsx)</span></div>' +
    '<div class="opt" data-x="csv"><span>📄 CSV file (.csv)</span></div>' +
    '<div class="opt" data-x="json"><span>💾 Backup file (.json)</span></div>' +
    '<div class="hint" style="margin:6px">Load an Excel or CSV file back with the ⬆ Import button. The backup file also keeps screenshots (Settings → Import backup).</div>',
  function (e) {
    var o = e.target.closest('[data-x]'); if (!o) return;
    var x = o.getAttribute('data-x');
    if (!total) { toast('There are no issues to export yet'); return; }
    var only = document.getElementById('exOnly').checked, list = only ? filtered() : D.issues.slice();
    if (x === 'xlsx') exportExcel(list); else if (x === 'csv') exportCsv(list);
    else saveBlob('issues-backup-' + iso(today()) + '.json', new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' }));
    closePop(); toast(x === 'json' ? 'Backup downloaded' : 'Exported ' + (x === 'json' ? total : list.length) + ' issues');
  });
}


/* ---------- Import from Excel (.xlsx) or CSV ---------- */
function unzip(buf) { // returns {name: Uint8Array}; handles stored + deflated entries
  var u8 = new Uint8Array(buf), dv = new DataView(buf), e = u8.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return Promise.reject(new Error('Not an Excel file'));
  var count = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), jobs = [], dec = new TextDecoder();
  for (var i = 0; i < count; i++) {
    var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true),
        xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    var name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    var start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), data = u8.subarray(start, start + csize);
    jobs.push((function (name, method, data) {
      if (method === 0) return Promise.resolve([name, data]);
      if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('Please use an up-to-date browser'));
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return [name, new Uint8Array(b)]; });
    })(name, method, data));
    p += 46 + nlen + xlen + clen;
  }
  return Promise.all(jobs).then(function (l) { var o = {}; l.forEach(function (x) { o[x[0]] = x[1]; }); return o; });
}
function readXlsx(buf) {
  return unzip(buf).then(function (z) {
    var dec = new TextDecoder(), P = new DOMParser(), doc = function (n) { return z[n] ? P.parseFromString(dec.decode(z[n]), 'application/xml') : null; };
    var tags = function (d, t) { return [].slice.call(d.getElementsByTagNameNS('*', t)); };
    var shared = [], ss = doc('xl/sharedStrings.xml');
    if (ss) tags(ss, 'si').forEach(function (si) { shared.push(tags(si, 't').map(function (t) { return t.textContent; }).join('')); });
    var sheetName = Object.keys(z).filter(function (n) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(n); }).sort()[0];
    if (!sheetName) throw new Error('No sheet found in this file');
    var rows = [];
    tags(doc(sheetName), 'row').forEach(function (r) {
      var row = [];
      tags(r, 'c').forEach(function (c) {
        var ref = c.getAttribute('r') || '', col = 0, m = ref.match(/^[A-Z]+/);
        if (m) for (var i = 0; i < m[0].length; i++) col = col * 26 + m[0].charCodeAt(i) - 64; else col = row.length + 1;
        var t = c.getAttribute('t'), v = tags(c, 'v')[0], val;
        if (t === 's') val = shared[+v.textContent];
        else if (t === 'inlineStr') val = tags(c, 't').map(function (x) { return x.textContent; }).join('');
        else if (v) val = t === 'str' || t === 'b' || t === 'e' ? v.textContent : (isNaN(+v.textContent) ? v.textContent : +v.textContent);
        row[col - 1] = val;
      });
      rows.push(row);
    });
    return rows;
  });
}
function readCsv(text) {
  var rows = [], row = [], f = '', q = false;
  text = text.replace(/^\ufeff/, '');
  for (var i = 0; i < text.length; i++) {
    var c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function toIsoDate(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'number' && v > 20000 && v < 80000) { var d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }
  var s = String(v).trim(), m;
  if (m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  if (m = s.match(/^(\d{1,2})[-\s\/]([A-Za-z]{3})[A-Za-z]*[-\s\/](\d{4})/)) { var mi = MN.map(function (x) { return x.toLowerCase(); }).indexOf(m[2].toLowerCase()); if (mi >= 0) return m[3] + '-' + String(mi + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
  if (m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/)) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  return '';
}
var HEADER_MAP = { 'issue id': 'id', 'issue number': 'id', 'id': 'id', 'module': 'module', 'description': 'desc', 'category': 'category', 'priority': 'priority', 'status': 'status',
  'raised by': 'raisedBy', 'assigned to': 'assignedTo', 'date opened': 'opened', 'opened': 'opened', 'target date': 'target', 'target': 'target', 'date closed': 'closed', 'closed date': 'closed', 'closed': 'closed',
  'comments / resolution': 'comments', 'comments': 'comments', 'resolution': 'comments' };
function importRows(rows) {
  var h = -1, map = {};
  for (var r = 0; r < Math.min(10, rows.length); r++) {
    var m = {}; (rows[r] || []).forEach(function (v, i) { var k = HEADER_MAP[String(v == null ? '' : v).trim().toLowerCase()]; if (k && !(k in m)) m[k] = i; });
    if ('desc' in m) { h = r; map = m; break; }
  }
  if (h < 0) throw new Error('Could not find a "Description" column');
  var pick = function (val, list) { var v = String(val == null ? '' : val).trim(); var f = list.filter(function (x) { return x.toLowerCase() === v.toLowerCase(); })[0]; return f || v; };
  var added = 0, updated = 0;
  rows.slice(h + 1).forEach(function (row) {
    var g = function (k) { return k in map ? row[map[k]] : ''; };
    var desc = String(g('desc') == null ? '' : g('desc')).trim(); if (!desc) return;
    var v = {
      desc: desc, module: pick(g('module'), D.modules), category: pick(g('category'), D.categories),
      priority: pick(g('priority') || 'Medium', PRIOS), status: pick(g('status') || 'Open', STATUSES),
      raisedBy: String(g('raisedBy') || '').trim(), assignedTo: String(g('assignedTo') || '').trim(),
      opened: toIsoDate(g('opened')) || iso(today()), target: toIsoDate(g('target')), closed: toIsoDate(g('closed')),
      comments: String(g('comments') || '').trim()
    };
    if (v.status === 'Closed' && !v.closed) v.closed = iso(today());
    [['module', 'modules'], ['category', 'categories']].forEach(function (k) { if (v[k[0]] && D[k[1]].indexOf(v[k[0]]) < 0) D[k[1]].push(v[k[0]]); });
    ['raisedBy', 'assignedTo'].forEach(function (k) { if (v[k] && D.people.indexOf(v[k]) < 0) D.people.push(v[k]); });
    var id = String(g('id') || '').trim(), ex = id && D.issues.filter(function (i) { return i.id === id; })[0];
    if (ex) { Object.keys(v).forEach(function (k) { ex[k] = v[k]; }); updated++; }
    else {
      v.uid = uid(); v.created = Date.now() + added; v.photo = '';
      if (id) { v.id = id; var mm = id.match(/^([A-Za-z]+)-(\d+)$/); if (mm) { var pf = mm[1].toUpperCase(); D.seq[pf] = Math.max(D.seq[pf] || 0, +mm[2]); } }
      else v.id = nextId(v.module || 'ISS');
      D.issues.push(v); added++;
    }
  });
  return { added: added, updated: updated };
}
function importFile(file) {
  if (!file) return;
  var isCsv = /\.csv$/i.test(file.name), r = new FileReader();
  r.onload = function () {
    Promise.resolve().then(function () { return isCsv ? readCsv(r.result) : readXlsx(r.result); })
      .then(function (rows) {
        var res = importRows(rows);
        if (!res.added && !res.updated) { toast('No issues found in that file'); return; }
        save(); render(); toast('Imported: ' + res.added + ' new, ' + res.updated + ' updated');
      })
      .catch(function (e) { toast('Could not import: ' + (e && e.message || 'unknown file')); });
  };
  if (isCsv) r.readAsText(file); else r.readAsArrayBuffer(file);
}
function pickImport() {
  var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.csv';
  inp.onchange = function () { importFile(inp.files[0]); }; inp.click();
}

/* ---------- events ---------- */
$('btnNew').onclick = function () { issueForm(null); };
$('btnImport').onclick = pickImport;
$('btnExport').onclick = function (e) { e.stopPropagation(); exportMenu(this); };
$('btnSettings').onclick = settings;
$('btnDark').onclick = function () { D.dark = !D.dark; save(); applyTheme(); render(); };
$('btnTheme').onclick = function (e) {
  e.stopPropagation();
  pop(this, '<h4>Colour theme</h4>' + Object.keys(THEMES).map(function (t) { return '<div class="opt' + (D.theme === t ? ' on' : '') + '" data-v="' + t + '"><span style="display:flex;gap:8px;align-items:center"><span class="sw" style="background:' + THEMES[t] + '"></span>' + t + '</span><span class="ck">' + (D.theme === t ? '✓' : '') + '</span></div>'; }).join(''),
    function (e) { var o = e.target.closest('.opt'); if (o) { D.theme = o.getAttribute('data-v'); save(); applyTheme(); closePop(); render(); } });
};
$('fMod').onclick = function (e) { e.stopPropagation(); multi(this, 'Modules', D.modules, S.mods); };
$('fPri').onclick = function (e) { e.stopPropagation(); multi(this, 'Priorities', PRIOS, S.pris, PCOL); };
$('fSort').onclick = function (e) {
  e.stopPropagation();
  var o = [['default', 'Newest added'], ['oldest', 'Oldest first (most days open)'], ['newest', 'Fewest days open'], ['priority', 'Priority (Critical → Low)']];
  pop(this, '<h4>Sort by</h4>' + o.map(function (x) { return '<div class="opt' + (S.sort === x[0] ? ' on' : '') + '" data-v="' + x[0] + '"><span>' + x[1] + '</span><span class="ck">' + (S.sort === x[0] ? '✓' : '') + '</span></div>'; }).join(''),
    function (e) { var t = e.target.closest('.opt'); if (t) { S.sort = t.getAttribute('data-v'); closePop(); render(); } });
};
$('fDate').onclick = function (e) {
  e.stopPropagation(); var d = S.date;
  pop(this, '<h4>Date range</h4><label>Date field</label><select id="dfF"><option value="closed">Closed Date</option><option value="opened">Date Opened</option><option value="target">Target Date</option></select><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label>From</label><input type="date" id="dfA" value="' + d.from + '"></div><div><label>To</label><input type="date" id="dfB" value="' + d.to + '"></div></div><div class="pres"><button data-p="today">Today</button><button data-p="7">Last 7 days</button><button data-p="tw">This week</button><button data-p="lw">Last week</button><button data-p="tm">This month</button><button data-p="lm">Last month</button></div><div class="pactions"><button class="pbtn" data-a="clear">Clear</button><button class="pbtn pri" data-a="apply">Apply</button></div>',
    function (e) {
      var a = $('dfA'), b = $('dfB'), t = today(), x = e.target.getAttribute('data-p');
      if (x) { var s = new Date(t), en = new Date(t), dow = (t.getDay() + 6) % 7;
        if (x === '7') s.setDate(t.getDate() - 6); else if (x === 'tw') s.setDate(t.getDate() - dow); else if (x === 'lw') { s.setDate(t.getDate() - dow - 7); en = new Date(s); en.setDate(s.getDate() + 6); }
        else if (x === 'tm') s = new Date(t.getFullYear(), t.getMonth(), 1); else if (x === 'lm') { s = new Date(t.getFullYear(), t.getMonth() - 1, 1); en = new Date(t.getFullYear(), t.getMonth(), 0); }
        a.value = iso(s); b.value = iso(en); }
      var act = e.target.getAttribute('data-a');
      if (act === 'apply') { S.date = { field: $('dfF').value, from: a.value, to: b.value }; closePop(); render(); }
      if (act === 'clear') { S.date = { field: 'closed', from: '', to: '' }; closePop(); render(); }
    });
  $('dfF').value = d.field;
};
document.addEventListener('click', closePop);
window.addEventListener('resize', function () { closePop(); moveInd(); });
$('q').addEventListener('input', function () { S.q = this.value; render(); });
$('tabs').addEventListener('click', function (e) { var t = e.target.closest('.tab'); if (!t) return; document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x === t); }); S.view = t.getAttribute('data-view'); render(); });
$('statusRow').addEventListener('click', function (e) { var c = e.target.closest('[data-st]'); if (c) { S.status = c.getAttribute('data-st'); render(); } });
$('activeChips').addEventListener('click', function (e) { var c = e.target.getAttribute('data-clear'); if (c === 'date') S.date = { field: 'closed', from: '', to: '' }; if (c === 'kpi') S.kpi = null; render(); });
$('kpis').addEventListener('click', function (e) { var k = e.target.closest('.kpi'); if (!k) return; var v = k.getAttribute('data-k') || null; S.kpi = S.kpi === v ? null : v; render(); });
$('summary').addEventListener('click', function (e) {
  var c = e.target.closest('[data-chip]'); if (!c || c.disabled) return; var v = c.getAttribute('data-chip');
  if (v === 'all') { S.chipMod = S.chipPri = null; } else if (v.indexOf('m:') === 0) { var m = v.slice(2); S.chipMod = S.chipMod === m ? null : m; } else { var p = v.slice(2); S.chipPri = S.chipPri === p ? null : p; }
  render();
});
$('view').addEventListener('click', function (e) {
  if (e.target.closest('[data-act="new"]')) return issueForm(null);
  if (e.target.closest('[data-act="import"]')) return pickImport();
  var ed = e.target.closest('[data-edit]'); if (ed) { e.stopPropagation(); return issueForm(D.issues.filter(function (i) { return i.uid === ed.getAttribute('data-edit'); })[0]); }
  var r = e.target.closest('[data-id]'); if (r) viewIssue(r.getAttribute('data-id'));
});
document.addEventListener('keydown', function (e) { if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !/input|textarea|select/i.test(document.activeElement.tagName) && !document.querySelector('.scrim')) { e.preventDefault(); issueForm(null); } });

applyTheme(); render();
})();
