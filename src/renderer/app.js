'use strict';
/* ORTS Timetable Studio - renderer */
const api = window.tts;

// ---------------------------------------------------------------- helpers
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(9)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const svgIcon = (d, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra || ''}>${d}</svg>`;
const I = {
  plus: svgIcon('<path d="M12 5v14M5 12h14"/>'),
  open: svgIcon('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  arrow: svgIcon('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  back: svgIcon('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  chev: svgIcon('<path d="M6 9l6 6 6-6"/>'),
  search: svgIcon('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  x: svgIcon('<path d="M6 6l12 12M18 6L6 18"/>'),
  bolt: svgIcon('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
  chart: svgIcon('<path d="M3 17h18M5 17V9M10 17V5M15 17v-6M20 17v-9"/>'),
  edit: svgIcon('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>'),
  save: svgIcon('<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>'),
  folder: svgIcon('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  train: svgIcon('<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l2-4M16 21l-2-4"/><circle cx="9" cy="14" r=".8"/><circle cx="15" cy="14" r=".8"/>'),
  trash: svgIcon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  refresh: svgIcon('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
  check: svgIcon('<path d="M5 12l5 5 9-10"/>'),
  gear: svgIcon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  grid: svgIcon('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>'),
  play: svgIcon('<path d="M7 4.5v15l12-7.5z"/>'),
  share: svgIcon('<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
};
const icon = (name, cls) => { const s = h('span', { class: cls || '', style: 'display:inline-flex', html: I[name] }); return s; };

const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const validTime = (t) => TIME_RE.test(String(t || '').trim());
function toSec(t) { if (!validTime(t)) return null; const p = t.trim().split(':').map(Number); return p[0] * 3600 + p[1] * 60 + (p[2] || 0); }
function fromSec(s) { s = ((Math.round(s) % 86400) + 86400) % 86400; const p = (x) => String(x).padStart(2, '0'); return p(Math.floor(s / 3600)) + ':' + p(Math.floor((s % 3600) / 60)); }
const normTime = (t) => { if (!validTime(t)) return t; const p = t.trim().split(':'); return [p[0].padStart(2, '0'), ...p.slice(1)].join(':'); };
const km = (m) => (m / 1000).toFixed(m < 10000 ? 2 : 1);
const lc = (s) => String(s || '').trim().toLowerCase();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseCell(v) {
  const s = String(v || '').trim();
  if (!s || s === '-') return { kind: 'none' };
  const cmd = s.indexOf('$');
  const core = (cmd >= 0 ? s.slice(0, cmd) : s).trim();
  const extra = cmd >= 0 ? s.slice(cmd).trim() : '';
  let m = /^(\d{1,2}:\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}:\d{2}(?::\d{2})?)$/.exec(core);
  if (m) return { kind: 'stop', arr: normTime(m[1]), dep: normTime(m[2]), extra };
  m = /^(\d{1,2}:\d{2}(?::\d{2})?)$/.exec(core);
  if (m) return { kind: 'stop', arr: normTime(m[1]), dep: normTime(m[1]), extra, single: true };
  m = /^(\d{1,2}:\d{2}(?::\d{2})?)/.exec(core);
  if (m) return { kind: 'stop', arr: normTime(m[1]), dep: '', extra, odd: true };
  if (/^P\d/i.test(core)) return { kind: 'pass', arr: normTime(core.slice(1)), dep: '', extra };
  return { kind: 'other' };
}
function formatCell(arr, dep, extra) {
  let s = arr && dep && arr !== dep ? arr + '-' + dep : (arr || dep || '');
  if (extra) s += (s ? ' ' : '') + extra;
  return s;
}
// ---- stop notes: "$note=<text>" commands in a station cell, shown to the driver in ORTS INDIA (0.009.1DI+).
// Other Open Rails versions ignore unknown commands, so the file stays loadable everywhere.
function splitNotes(extra) {
  const notes = []; const rest = [];
  String(extra || '').split('$').map((x) => x.trim()).filter(Boolean).forEach((p) => {
    if (/^note\s*=/i.test(p)) { const t = p.slice(p.indexOf('=') + 1).trim(); if (t) notes.push(t); } else rest.push(p);
  });
  return { notes, rest: rest.length ? '$' + rest.join(' $') : '' };
}
const cleanNote = (t) => String(t || '').replace(/[;$\t\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
function joinExtra(rest, notes) {
  const n = (notes || []).map(cleanNote).filter(Boolean).map((t) => '$note=' + t).join(' ');
  return [String(rest || '').trim(), n].filter(Boolean).join(' ');
}
const REVERSAL_PRESET = [
  'Locopilot: uncouple the loco from the coaches (F9 Train Operations, click the coupler behind the loco)',
  'Loco only: drive ahead over the points to the reversal point and stop (Tab for permission if the signal is red)',
  'Change direction and run along the loop line past the rake, stop clear of the points',
  'Change direction again and come back onto the rake, touch it at walking speed to couple',
  'Coupled: release brakes, do the brake test and depart in the opposite direction',
];
const safeName = (s) => String(s || '').replace(/[;,\t]/g, ' ').replace(/^#+/, '').trim();

// ---- midnight (same rule as engine.timeline): times only move forward; a time more than 12 h "earlier"
// than the one before it is the next day (23:55 start, 00:45 stop = +1), a little earlier is a mistake.
// stops: [{station, arr, dep}] in running order → {days:[{a, d}], problems:[{station, text}], last}
function trainDays(start, stops) {
  let prev = null; let day = 0; const problems = [];
  const step = (t, station, what) => {
    const s = toSec(t); if (s == null) return null;
    if (prev == null) { prev = s; return 0; }
    let abs = day * 86400 + s;
    if (abs < prev) {
      if (prev - abs > 12 * 3600) { day++; abs += 86400; } else problems.push({ station, text: what + ' ' + t + ' is earlier than ' + fromSec(prev) + ' before it' });
    }
    prev = Math.max(prev, abs); return day;
  };
  const st = String(start || '').split(/\s|\$/)[0];
  if (validTime(st)) step(st, '#start', 'Start');
  const days = stops.map((s) => {
    const a = s.arr ? step(s.arr, s.station, 'Arrival') : null;
    const d = s.dep && s.dep !== s.arr ? step(s.dep, s.station, 'Departure') : a;
    return { a, d };
  });
  return { days, problems, last: day };
}
const dayBadge = (n) => (n ? h('span', { class: 'pill day plain', title: n === 1 ? 'Next day: after midnight from the start' : n + ' days after the start' }, '+' + n) : '');
// "+1" marks as plain text, for exports
const dayTxt = (n) => (n ? ' (+' + n + ')' : '');
function shiftT(t, min) {
  const m = /^(\d{1,2}:\d{2}(?::\d{2})?)(.*)$/.exec(String(t || '').trim());
  if (!m || !validTime(m[1])) return t;
  const n = ((((toSec(m[1]) + Math.round(min * 60)) % 86400) + 86400) % 86400);
  const p = (x) => String(x).padStart(2, '0');
  return p(Math.floor(n / 3600)) + ':' + p(Math.floor((n % 3600) / 60)) + (m[1].split(':').length === 3 ? ':' + p(n % 60) : '') + m[2];
}

// ---------------------------------------------------------------- toasts, modal
function toast(title, text, err) {
  const t = h('div', { class: 'toast glass' + (err ? ' err' : '') }, h('span', { class: 'ti' }), h('div', null, h('b', null, title), text ? h('span', { class: 'muted' }, text) : null));
  $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 500); }, err ? 9000 : 5200);
}
function report(where, e) {
  const msg = e && e.message ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e);
  toast('Something went wrong', msg, true);
  api.logError(where, (e && e.stack) || msg);
}
const modals = [];
function modal({ title, eyebrow, body, foot, narrow, onClose }) {
  const close = () => { back.remove(); const i = modals.indexOf(close); if (i >= 0) modals.splice(i, 1); onClose && onClose(); };
  const back = h('div', { class: 'modal-back', onmousedown: (e) => { if (e.target === back) close(); } },
    h('div', { class: 'modal glass' + (narrow ? ' narrow' : '') },
      h('div', { class: 'modal-head' }, h('div', null, eyebrow ? h('div', { class: 'eyebrow' }, eyebrow) : null, h('h2', null, title)),
        h('button', { class: 'btn ghost small x', onclick: close, title: 'Close (Esc)' }, icon('x'))),
      h('div', { class: 'modal-body scroll' }, body),
      foot ? h('div', { class: 'modal-foot' }, foot) : null));
  $('#modal-root').append(back);
  modals.push(close);
  return { close, el: back };
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modals.length && !document.querySelector('.combo.open')) modals[modals.length - 1](); });

// ---------------------------------------------------------------- engine + progress
const progressHandlers = new Map();
api.onProgress((p) => { const f = progressHandlers.get(p.id); if (f) f(p); });
let tagSeq = 0;
async function E(op, args, onProgress) {
  const tag = 'p' + (++tagSeq);
  if (onProgress) progressHandlers.set(tag, onProgress);
  try { return await api.engine(op, args, tag); } finally { progressHandlers.delete(tag); }
}

function morphBar() {
  const fill = h('div', { class: 'fill' }); const node = h('div', { class: 'node' });
  const el = h('div', { class: 'morph' }, fill, node);
  return {
    el,
    set(p) { el.classList.remove('idle'); const v = Math.max(0, Math.min(1, p)) * 100; fill.style.width = v + '%'; node.style.left = v + '%'; if (p >= 1) el.classList.add('done'); },
    idle() { el.classList.add('idle'); node.style.display = 'none'; },
  };
}

// ---------------------------------------------------------------- combobox
function combo({ placeholder, items, value, onPick, empty }) {
  const input = h('input', { class: 'input', placeholder: placeholder || 'Search…', spellcheck: 'false' });
  const chev = h('span', { class: 'chev', html: I.chev });
  const wrap = h('div', { class: 'combo' }, input, chev);
  let list = null; let active = -1; let shown = []; let current = value || null;
  const label = (it) => (it ? it.label : '');
  if (current) input.value = label(current);
  const hl = (text, q) => {
    if (!q) return esc(text);
    const i = text.toLowerCase().indexOf(q.toLowerCase());
    return i < 0 ? esc(text) : esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  };
  const close = () => { if (list) { list.remove(); list = null; } wrap.classList.remove('open'); if (current) input.value = label(current); };
  const render = (q) => {
    const all = typeof items === 'function' ? items() : items;
    const ql = lc(q);
    shown = !ql ? all : all.filter((it) => lc(it.label).includes(ql) || lc(it.sub).includes(ql) || lc(it.meta).includes(ql));
    if (!list) { list = h('div', { class: 'combo-list glass scroll' }); wrap.append(list); wrap.classList.add('open'); }
    list.innerHTML = '';
    if (!shown.length) { list.append(h('div', { class: 'combo-empty' }, empty || 'Nothing matches')); return; }
    shown.slice(0, 400).forEach((it, i) => {
      const o = h('div', { class: 'opt' + (i === active ? ' active' : ''), style: 'animation-delay:' + Math.min(i, 14) * 18 + 'ms', onmousedown: (e) => { e.preventDefault(); pick(it); } },
        h('div', { class: 'grow' }, h('div', { class: 't', html: hl(it.label, q) }), it.sub ? h('div', { class: 's', html: hl(it.sub, q) }) : null),
        it.meta ? h('div', { class: 'm' }, it.meta) : null);
      list.append(o);
    });
  };
  const pick = (it) => { current = it; input.value = label(it); close(); input.blur(); onPick && onPick(it); };
  input.addEventListener('focus', () => { input.select(); active = -1; render(''); });
  input.addEventListener('input', () => { active = 0; render(input.value); });
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (e) => {
    if (!list) return;
    if (e.key === 'ArrowDown') { active = Math.min(shown.length - 1, active + 1); render(input.value); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = Math.max(0, active - 1); render(input.value); e.preventDefault(); }
    else if (e.key === 'Enter') { if (shown[active < 0 ? 0 : active]) pick(shown[active < 0 ? 0 : active]); e.preventDefault(); }
    else if (e.key === 'Escape') { close(); input.blur(); }
  });
  wrap.set = (it) => { current = it; input.value = label(it); };
  wrap.get = () => current;
  wrap.input = input;
  return wrap;
}

// ---------------------------------------------------------------- app state
const S = { roots: [], routes: [], consists: null, classes: null, info: null };
async function ensureConsists(force) {
  if (!S.consists || force) S.consists = await E('consists', { roots: S.roots });
  return S.consists;
}
function consistById(id) { return (S.consists || []).find((c) => lc(c.id) === lc(id)) || null; }
const consistItems = () => (S.consists || []).map((c) => ({ value: c.id, label: c.id, sub: c.name !== c.id ? c.name : (c.units + ' units'), meta: c.length ? c.length.toFixed(1) + ' m' : '? m', data: c }));

function setCrumbs(parts) {
  const el = $('#crumbs'); el.innerHTML = '';
  parts.forEach((p, i) => { if (i) el.append(h('span', { class: 'sep' }, '›')); el.append(h('span', { class: i === parts.length - 1 ? 'cur' : '' }, p)); });
}
function show(node) { const v = $('#view'); v.innerHTML = ''; v.scrollTop = 0; v.append(node); }

const tickClock = () => { const d = new Date(); $('#clock').textContent = [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, '0')).join(':'); };
tickClock(); setInterval(tickClock, 1000);
$('#brand').addEventListener('click', () => { modals.slice().forEach((c) => c()); renderHub(); });

// ---------------------------------------------------------------- hub
function flapText(text, delay) {
  const wrap = h('div', { class: 'flap' });
  [...text].forEach((ch, i) => wrap.append(h('span', { class: ch === ' ' ? 'gap' : '', style: 'animation-delay:' + (delay + i * 45) + 'ms' }, ch === ' ' ? '' : ch)));
  return wrap;
}
function renderHub() {
  setCrumbs(['Home']);
  const card = (ico, title, text, go, onclick, delay) => h('div', { class: 'hub-card glass levitate float-in', style: 'animation-delay:' + delay + 'ms', onclick },
    h('div', { class: 'ico', html: I[ico] }), h('h2', null, title), h('p', null, text), h('div', { class: 'go' }, go, h('span', { html: I.arrow, style: 'display:inline-flex' })), h('div', { class: 'trackline' }));
  const rootsText = S.roots.length ? S.roots.join('  ·  ') : 'No Open Rails content folder found';
  show(h('div', { class: 'hub' },
    h('div', { class: 'board float-in' }, h('div', { class: 'eyebrow' }, 'Open Rails · ORTS INDIA'), flapText('TIMETABLE STUDIO', 150),
      h('p', null, 'Build Open Rails timetables from your own routes: paths, consists, platforms and real running times.')),
    h('div', { class: 'hub-cards' },
      card('plus', 'New Timetable', 'Start a fresh .timetable-or: pick a route, a path and a consist, choose stoppages and let the Small Brain time it.', 'Create', () => startWizard('new'), 250),
      card('open', 'Open Timetable', 'Load a timetable from a route, see every train in one matrix, edit trains or add new ones.', 'Open', () => renderOpen(), 380)),
    h('div', { class: 'hub-foot float-in', style: 'animation-delay:520ms' },
      h('span', null, 'Content: ', h('span', { class: 'mono' }, rootsText)),
      h('button', { class: 'btn small', onclick: chooseRoot }, icon('gear'), 'Content folder…'))));
}
async function chooseRoot() {
  const p = await api.pickFolder();
  if (!p) return;
  const cur = (await api.getSetting('roots')) || [];
  S.roots = await api.setRoots([p, ...cur.filter((x) => lc(x) !== lc(p))]);
  S.routes = await E('routes', { roots: S.roots });
  S.consists = null;
  toast('Content folder set', p);
  renderHub();
}
const routeItems = () => S.routes.map((r) => ({ value: r.dir, label: r.title, sub: r.folder + (S.roots.length > 1 ? '  ·  ' + r.root : ''), data: r }));

// ---------------------------------------------------------------- wizard (new timetable / add train)
let W = null;
const STEPS = { new: ['Route', 'Path & Consist', 'Stoppages', 'Timing', 'Save'], add: ['Path & Consist', 'Stoppages', 'Timing', 'Preview & Save'] };

function startWizard(mode, ctx) {
  W = { mode, step: 0, route: null, scan: null, path: null, pathInfo: null, consist: null, stations: [], klass: 'superfast', startTime: '', leadMin: 5, startFromAutofill: false, timingMode: 'auto', trainName: '', fileName: '', note: '', dispose: '', auto: null, ctx: ctx || null };
  if (mode === 'add') { W.route = ctx.route; W.scan = ctx.scan; W.extraTrains = ctx.pending || []; W.edits = ctx.edits || new Map(); }
  renderWizard();
}
function stepKey() { return STEPS[W.mode][W.step]; }

function renderWizard() {
  const steps = STEPS[W.mode];
  setCrumbs(W.mode === 'new' ? ['Home', 'New Timetable', steps[W.step]] : ['Home', 'Open Timetable', W.ctx.data.name, 'Add New Train', steps[W.step]]);
  const bar = h('div', { class: 'steps glass' }, steps.map((s, i) => h('div', { class: 'step' + (i < W.step ? ' done' : i === W.step ? ' cur' : ''), onclick: i < W.step ? () => { W.step = i; renderWizard(); } : null }, h('span', { class: 'n' }, i < W.step ? '✓' : i + 1), h('span', { class: 'l' }, s))));
  const body = h('div', { id: 'wiz-body', class: 'col' });
  const back = h('button', { class: 'btn ghost', onclick: () => { if (W.step === 0) { if (W.mode === 'add') openMatrix(W.ctx.route, W.ctx.scan, W.ctx.data.file); else renderHub(); } else { W.step--; renderWizard(); } } }, icon('back'), W.step === 0 ? 'Cancel' : 'Back');
  const next = h('button', { class: 'btn primary', id: 'wiz-next' }, 'Next', icon('arrow'));
  const foot = h('div', { class: 'wizard-foot' }, back, h('div', { class: 'spacer' }), h('span', { class: 'note', id: 'wiz-hint' }), next);
  const title = W.mode === 'new' ? 'New Timetable' : 'Add New Train';
  const sub = W.route ? W.route.title : 'Choose a route to begin';
  show(h('div', { class: 'page' }, h('div', { class: 'page-head float-in' }, h('div', null, h('div', { class: 'eyebrow' }, sub), h('h1', null, title))), bar, body, foot));
  const k = stepKey();
  const setNext = (enabled, hint, label, fn) => {
    next.disabled = !enabled; $('#wiz-hint').textContent = hint || '';
    next.innerHTML = ''; next.append(label || 'Next', icon(label ? 'save' : 'arrow'));
    next.onclick = fn || (() => { W.step++; renderWizard(); });
  };
  if (k === 'Route') stepRoute(body, setNext);
  else if (k === 'Path & Consist') stepPathConsist(body, setNext);
  else if (k === 'Stoppages') stepStops(body, setNext);
  else if (k === 'Timing') stepTiming(body, setNext);
  else if (k === 'Save') stepSave(body, setNext);
  else if (k === 'Preview & Save') stepPreview(body, setNext);
}

// ---- step: route
function stepRoute(body, setNext) {
  const scanBox = h('div', { class: 'col' });
  const pick = combo({ placeholder: 'Search routes…', items: routeItems, value: W.route ? routeItems().find((r) => r.value === W.route.dir) : null, onPick: (it) => scan(it.data), empty: 'No routes found in the content folder' });
  body.append(h('div', { class: 'panel glass float-in' },
    h('div', { class: 'panel-title' }, h('h3', null, 'Route')),
    h('div', { class: 'grid2' }, h('div', { class: 'field' }, h('label', null, 'Route name'), pick), h('div', { class: 'note', style: 'align-self:end' }, S.routes.length + ' routes found. The track database (.tdb) is read and ACTIVITIES\\OpenRails is checked as soon as you pick one.')),
    scanBox));
  setNext(!!W.scan, W.scan ? '' : 'Pick a route');
  if (W.scan) renderScan(scanBox, W.scan, null);
  async function scan(route) {
    W.route = route; W.scan = null; W.path = null; W.pathInfo = null; W.stations = [];
    setNext(false, 'Reading route…');
    scanBox.innerHTML = '';
    const bar = morphBar(); const label = h('div', { class: 'note' }, 'Starting…');
    scanBox.append(h('div', { class: 'col', style: 'margin-top:18px' }, bar.el, label));
    try {
      const res = await E('scanRoute', { routeDir: route.dir, root: route.root }, (p) => { bar.set(p.pct); label.textContent = p.text; });
      bar.set(1);
      await sleep(350);
      W.scan = res;
      renderScan(scanBox, res, bar);
      setNext(true, '');
    } catch (e) { report('scan', e); label.textContent = 'Could not read this route.'; }
  }
}
function renderScan(box, res) {
  box.innerHTML = '';
  const items = [
    ['Track database', h('span', null, h('b', null, res.tdbFile.split(/[\\/]/).pop()), ' read: ', res.stats.trackNodes.toLocaleString(), ' track nodes')],
    ['Stations', h('span', null, h('b', null, res.stats.stations), ' stations, ', Math.round(res.stats.platforms), ' platforms, ', res.stats.speedPosts, ' speed posts')],
    ['Folder', h('span', null, h('b', null, 'ACTIVITIES\\OpenRails'), res.createdFolder ? ' was missing and has been created' : ' is ready', ' (', res.timetables.length, ' timetables)')],
    ['Paths', h('span', null, h('b', null, res.paths.length), ' train paths in PATHS')],
  ];
  box.append(h('div', { class: 'stats', style: 'margin-top:18px' },
    statCard(res.stats.stations, '', 'Stations'), statCard(Math.round(res.stats.platforms), '', 'Platforms'), statCard(res.paths.length, '', 'Train paths'), statCard(res.speedLimitKmh, 'km/h', 'Line speed')));
  box.append(h('div', { class: 'scan-list' }, items.map(([k, v], i) => h('div', { class: 'scan-item' + (k === 'Folder' && res.createdFolder ? ' warn' : ''), style: 'animation-delay:' + i * 90 + 'ms' }, h('span', { class: 'dot' }), v))));
}
const statCard = (v, unit, k) => h('div', { class: 'stat float-in' }, h('div', { class: 'v' }, String(v), unit ? h('small', null, unit) : null), h('div', { class: 'k' }, k));

// ---- step: path & consist
function pathItems(scan) { return scan.paths.map((p) => ({ value: p.id, label: p.id, sub: (p.start || '?') + '  →  ' + (p.end || '?') + (p.name && p.name !== p.id ? '   ·  ' + p.name : ''), data: p })); }

function stepPathConsist(body, setNext) {
  const info = h('div', { class: 'col' }); const cinfo = h('div', { class: 'col' });
  const pPick = combo({ placeholder: 'Search train paths…', items: () => pathItems(W.scan), value: W.path ? pathItems(W.scan).find((x) => x.value === W.path.id) : null, onPick: (it) => loadPath(it.data), empty: 'This route has no paths' });
  const cPick = combo({ placeholder: 'Loading consists…', items: consistItems, value: null, onPick: (it) => { W.consist = it.data; if (!W.trainName) W.trainName = ''; renderConsist(); refresh(); }, empty: 'No consists in TRAINS\\CONSISTS' });
  body.append(h('div', { class: 'grid2' },
    h('div', { class: 'panel glass float-in' }, h('div', { class: 'panel-title' }, h('h3', null, 'Train path')), h('div', { class: 'field' }, h('label', null, 'Path (.pat)'), pPick), info),
    h('div', { class: 'panel glass float-in', style: 'animation-delay:90ms' }, h('div', { class: 'panel-title' }, h('h3', null, 'Consist')), h('div', { class: 'field' }, h('label', null, 'Consist (.con)'), cPick), cinfo)));
  ensureConsists().then(() => { cPick.input.placeholder = 'Search ' + S.consists.length + ' consists…'; if (W.consist) cPick.set(consistItems().find((c) => c.value === W.consist.id)); renderConsist(); }).catch((e) => report('consists', e));
  if (W.pathInfo) renderPath();
  refresh();
  function refresh() {
    const ok = W.pathInfo && W.pathInfo.stations.length >= 2 && W.consist;
    setNext(!!ok, !W.pathInfo ? 'Pick a path' : W.pathInfo.stations.length < 2 ? 'This path passes fewer than 2 stations' : !W.consist ? 'Pick a consist' : '');
  }
  async function loadPath(p) {
    W.path = p; W.pathInfo = null; info.innerHTML = '';
    const bar = morphBar(); bar.idle();
    info.append(h('div', { class: 'col', style: 'margin-top:16px' }, bar.el, h('div', { class: 'note' }, 'Following the path over the track and collecting platforms on it…')));
    refresh();
    try {
      const pi = await E('pathInfo', { routeDir: W.route.dir, root: W.route.root, patFile: p.file });
      W.pathInfo = pi;
      W.stations = pi.stations.map((s) => ({ ...s, sel: false, arr: '', dep: '' }));
      W.auto = null;
      renderPath();
    } catch (e) { report('path', e); info.innerHTML = ''; }
    refresh();
  }
  function renderPath() {
    const pi = W.pathInfo; info.innerHTML = '';
    info.append(h('div', { class: 'stats', style: 'margin-top:16px;grid-template-columns:repeat(3,1fr)' }, statCard(km(pi.length), 'km', 'Path length'), statCard(pi.stations.length, '', 'Stations on path'), statCard(pi.events.length, '', 'Speed limits')));
    info.append(ribbon(pi, W.stations.filter((s) => s.sel).map((s) => s.name)));
    if (pi.problems.length) info.append(h('div', { class: 'warnbox' }, pi.problems.slice(0, 3).join(' · ')));
    if (pi.stations.length < 2) info.append(h('div', { class: 'warnbox' }, 'Only stations whose platforms lie on this path are listed. This path passes ' + pi.stations.length + '.'));
  }
  function renderConsist() {
    cinfo.innerHTML = '';
    const c = W.consist; if (!c) return;
    cinfo.append(h('div', { class: 'stats', style: 'margin-top:16px;grid-template-columns:repeat(3,1fr)' }, statCard(c.length ? c.length.toFixed(1) : '?', 'm', 'Train length'), statCard(c.units, '', c.engines + ' loco · ' + c.wagons + ' coach'), statCard(c.maxKmh || '?', 'km/h', 'Max speed')));
    cinfo.append(h('div', { class: 'note' }, 'Length = sum of every .eng and .wag Size in ', h('b', null, c.id + '.con'), '.'));
    if (c.missing) cinfo.append(h('div', { class: 'warnbox' }, c.missing + ' unit(s) of this consist are missing from TRAINS\\TRAINSET, so the length is too short.'));
  }
}

function ribbon(pi, stopNames) {
  const L = pi.length || 1;
  const set = new Set(stopNames.map(lc));
  const el = h('div', { class: 'ribbon' }, h('div', { class: 'rail' }));
  const stops = pi.stations.filter((s) => set.has(lc(s.name)));
  const run = h('div', { class: 'run', style: 'width:0' });
  el.append(run);
  pi.stations.forEach((s) => el.append(h('div', { class: 'stn' + (set.has(lc(s.name)) ? ' stop' : ''), style: 'left:' + (s.distance / L * 100) + '%', title: s.name + '  ·  ' + km(s.distance) + ' km' })));
  const ends = stops.length >= 2 ? [stops[0], stops[stops.length - 1]] : [pi.stations[0], pi.stations[pi.stations.length - 1]];
  ends.forEach((s) => s && el.append(h('div', { class: 'lbl end', style: 'left:' + Math.min(92, Math.max(6, s.distance / L * 100)) + '%' }, s.name)));
  if (stops.length >= 2) {
    run.style.left = (stops[0].distance / L * 100) + '%';
    requestAnimationFrame(() => requestAnimationFrame(() => { run.style.width = ((stops[stops.length - 1].distance - stops[0].distance) / L * 100) + '%'; }));
  }
  return el;
}

// ---- step: stoppages
function fitPill(platLen, trainLen) {
  if (platLen == null) return h('span', { class: 'pill warn' }, 'Length unknown');
  if (!trainLen) return h('span', { class: 'pill info' }, platLen.toFixed(0) + ' m');
  const d = platLen - trainLen;
  return d >= 0 ? h('span', { class: 'pill ok' }, 'Fits  +' + d.toFixed(0) + ' m') : h('span', { class: 'pill bad' }, 'Short  ' + d.toFixed(0) + ' m');
}
function magnetic(wrap) {
  const glow = h('div', { class: 'row-glow' });
  wrap.append(glow);
  wrap.addEventListener('mouseover', (e) => {
    const tr = e.target.closest('tbody tr'); if (!tr) return;
    glow.style.top = tr.offsetTop + 'px'; glow.style.height = tr.offsetHeight + 'px';
  });
}
function timeInput(value, onChange, placeholder, disabled) {
  const inp = h('input', { class: 'input time', value: value || '', placeholder: placeholder || 'HH:MM', maxlength: 8, spellcheck: 'false', disabled });
  const check = () => { const v = inp.value.trim(); inp.classList.toggle('bad', !!v && !validTime(v)); };
  inp.addEventListener('input', () => { check(); onChange(inp.value.trim()); });
  inp.addEventListener('blur', () => { if (validTime(inp.value)) { inp.value = normTime(inp.value.trim()); onChange(inp.value); } check(); });
  check();
  return inp;
}

function stepStops(body, setNext) {
  const trainLen = W.consist ? W.consist.length : 0;
  const ribbonBox = h('div');
  const tbody = h('tbody');
  const filter = h('input', { class: 'input', placeholder: 'Filter stations…', style: 'width:220px' });
  const countEl = h('span', { class: 'note' });
  const draw = () => {
    ribbonBox.innerHTML = ''; ribbonBox.append(ribbon(W.pathInfo, W.stations.filter((s) => s.sel).map((s) => s.name)));
    const sel = W.stations.filter((s) => s.sel);
    countEl.textContent = sel.length + ' of ' + W.stations.length + ' stations selected';
    tbody.innerHTML = '';
    const q = lc(filter.value);
    const boxes = new Map();
    const refreshDays = () => {
      const r = trainDays(W.startTime, sel.map((s, i) => ({ station: s.name, arr: s.arr, dep: i < sel.length - 1 ? s.dep : '' })));
      sel.forEach((s, i) => { const b = boxes.get(s); if (!b) return; b.a.replaceChildren(dayBadge(r.days[i].a) || ''); b.d.replaceChildren(dayBadge(r.days[i].d) || ''); });
    };
    W.stations.forEach((s, i) => {
      if (q && !lc(s.name).includes(q)) return;
      const first = sel[0] === s; const last = sel[sel.length - 1] === s && sel.length > 1;
      const aB = h('span', { class: 'daybox' }); const dB = h('span', { class: 'daybox' });
      if (s.sel) boxes.set(s, { a: aB, d: dB });
      const cb = h('input', { type: 'checkbox', class: 'check', checked: s.sel, onchange: () => { s.sel = cb.checked; W.auto = null; draw(); } });
      tbody.append(h('tr', { class: 'anim' + (s.sel ? ' on' : ' off'), style: 'animation-delay:' + Math.min(i, 30) * 14 + 'ms' },
        h('td', { style: 'width:44px' }, cb),
        h('td', null, h('span', { class: 'node-dot' }), h('span', { class: 'stn-name' }, s.name), first ? h('span', { class: 'pill info plain', style: 'margin-left:10px' }, 'Origin') : last ? h('span', { class: 'pill info plain', style: 'margin-left:10px' }, 'Destination') : null),
        h('td', { class: 'km' }, km(s.distance)),
        h('td', { class: 'km' }, s.platformLength == null ? '—' : s.platformLength.toFixed(0) + ' m'),
        h('td', null, fitPill(s.platformLength, trainLen)),
        h('td', { class: 'nowrap' }, s.sel ? [timeInput(s.arr, (v) => { s.arr = v; refreshDays(); }, first ? 'optional' : 'HH:MM'), aB] : h('span', { class: 'dim' }, '—')),
        h('td', { class: 'nowrap' }, s.sel ? [timeInput(s.dep, (v) => { s.dep = v; refreshDays(); }, last ? '—' : 'HH:MM', last), dB] : h('span', { class: 'dim' }, '—'))));
    });
    refreshDays();
    setNext(sel.length >= 2, sel.length < 2 ? 'Select at least an origin and a destination' : 'Times can be typed here or filled by the Small Brain in the next step');
  };
  filter.addEventListener('input', draw);
  const recommend = () => {
    let n = 0;
    W.stations.forEach((s, i) => {
      const ends = i === 0 || i === W.stations.length - 1;
      s.sel = ends || (s.platformLength != null && s.platformLength >= trainLen);
      if (s.sel) n++;
    });
    W.auto = null; draw();
    toast('Stoppages recommended', n + ' stations whose platform fits ' + (trainLen ? trainLen.toFixed(0) + ' m' : 'the train') + ' (origin and destination always kept).');
  };
  const wrap = h('div', { class: 'table-wrap scroll', style: 'max-height:calc(100vh - 470px)' }, h('table', { class: 'tt' }, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Station'), h('th', null, 'Km'), h('th', null, 'Platform'), h('th', null, 'Consist fit'), h('th', null, 'Arrival'), h('th', null, 'Departure'))), tbody));
  magnetic(wrap);
  body.append(h('div', { class: 'panel glass float-in' },
    h('div', { class: 'panel-title' }, h('h3', null, 'Stoppages along ' + W.path.id), h('span', { class: 'spacer' }), countEl),
    ribbonBox,
    h('div', { class: 'toolbar', style: 'margin:14px 0' },
      h('button', { class: 'btn primary', onclick: recommend }, icon('bolt'), 'Auto-recommend stoppages'),
      h('button', { class: 'btn', onclick: () => { W.stations.forEach((s) => { s.sel = true; }); draw(); } }, 'Select all'),
      h('button', { class: 'btn', onclick: () => { W.stations.forEach((s) => { s.sel = false; }); draw(); } }, 'Clear'),
      h('button', { class: 'btn', onclick: () => openChart(W.pathInfo, W.stations.filter((s) => s.sel), W.path.id, W.startTime) }, icon('chart'), 'Distance chart'),
      h('span', { class: 'spacer' }), filter),
    h('div', { class: 'note', style: 'margin-bottom:10px' }, 'Consist length ', h('b', { class: 'mono' }, trainLen ? trainLen.toFixed(1) + ' m' : '?'), '. Recommend picks every station whose platform is at least that long. Times are 24-hour HH:MM or HH:MM:SS.'),
    wrap));
  draw();
}

// ---- step: timing
const CLASS_INFO = {
  vandebharat: { d: 'Fastest acceleration and braking, uses nearly all of the line speed, 1–2 min halts.', p: 1.0, pills: ['≤160 km/h', 'buffer 3%'] },
  rajdhani: { d: 'High priority, high sectional speed, little slack, short technical halts.', p: 0.82, pills: ['≤130 km/h', 'buffer 5%'] },
  superfast: { d: 'Higher average speed with a moderate buffer, 2–5 min halts.', p: 0.66, pills: ['≤130 km/h', 'buffer 8%'] },
  express: { d: 'Standard speed profile, generous recovery margin, 2–10 min halts by station size.', p: 0.5, pills: ['≤110 km/h', 'buffer 12%'] },
};
function classCards(get, setK) {
  const box = h('div', { class: 'classes' });
  const draw = () => {
    box.innerHTML = '';
    Object.keys(CLASS_INFO).forEach((k, i) => {
      const c = S.classes[k]; const ci = CLASS_INFO[k];
      box.append(h('div', { class: 'klass float-in' + (get() === k ? ' sel' : ''), style: 'animation-delay:' + i * 70 + 'ms', onclick: () => { setK(k); draw(); } },
        h('div', { class: 'kn' }, c.label), h('div', { class: 'kd' }, ci.d), h('div', { class: 'kb' }, ci.pills.map((p) => h('span', { class: 'pill plain info' }, p))),
        h('div', { class: 'bar' }, h('i', { style: 'width:' + ci.p * 100 + '%' }))));
    });
  };
  draw();
  return box;
}

// "Shift all times by ±N min": start time and every stop move together, through midnight if needed
function shiftControl(onShift) {
  const inp = h('input', { class: 'input mono', type: 'number', step: 1, value: 0, style: 'width:90px', title: 'Minutes, negative = earlier' });
  const go = (sign) => {
    const n = Math.round(+inp.value || 0) * sign;
    if (!n) { inp.classList.add('bad'); toast('Minutes needed', 'Type how many minutes to move the train, e.g. 30.', true); return; }
    inp.classList.remove('bad');
    onShift(n);
    toast('Train shifted', (n > 0 ? '+' : '−') + Math.abs(n) + ' min: start time and every stop moved together.');
  };
  return h('div', { class: 'field' }, h('label', null, 'Shift whole train (minutes)'),
    h('div', { class: 'row', style: 'gap:8px' }, inp,
      h('button', { class: 'btn small', title: 'Earlier', onclick: () => go(-1) }, '− Earlier'),
      h('button', { class: 'btn small', title: 'Later', onclick: () => go(1) }, '+ Later')));
}

async function runAutofill(stations, opts) {
  const stops = stations.map((s) => ({ name: s.name, distance: s.distance, platformCount: s.platformCount, platforms: [], minWait: s.minWait }));
  return E('autofill', { stops, opts });
}

function stepTiming(body, setNext) {
  const sel = W.stations.filter((s) => s.sel);
  const resultBox = h('div', { class: 'col' });
  const seg = h('div', { class: 'seg' });
  const autoPanel = h('div', { class: 'col' }); const manualPanel = h('div', { class: 'col' });
  const start = timeInput(W.startTime, (v) => { W.startTime = v; W.startFromAutofill = false; validate(); }, 'HH:MM');
  const lead = h('input', { class: 'input mono', type: 'number', min: 0, max: 60, value: W.leadMin, style: 'width:90px', oninput: () => { W.leadMin = Math.max(0, +lead.value || 0); } });
  const go = h('button', { class: 'btn primary', onclick: fill }, icon('bolt'), 'Autofill timetable');
  autoPanel.append(
    h('div', { class: 'note' }, 'The Small Brain runs the train over ', h('b', null, km(sel[sel.length - 1].distance - sel[0].distance) + ' km'), ' of track in 25 m steps with the line speed limits, the class acceleration and braking curves, its buffer margin and the halt time at each station.'),
    classCards(() => W.klass, (k) => { W.klass = k; }),
    h('div', { class: 'row', style: 'align-items:flex-end;gap:18px' },
      h('div', { class: 'field' }, h('label', null, 'Start time (#start, 24-hour)'), start),
      h('div', { class: 'field' }, h('label', null, 'Minutes from start to departure'), lead),
      go),
    resultBox);
  const manualStart = timeInput(W.startTime, (v) => { W.startTime = v; W.startFromAutofill = false; validate(); }, 'HH:MM');
  const doShift = (n) => {
    if (validTime(W.startTime)) W.startTime = shiftT(W.startTime, n);
    sel.forEach((s) => { if (validTime(s.arr)) s.arr = shiftT(s.arr, n); if (validTime(s.dep)) s.dep = shiftT(s.dep, n); });
    if (W.auto) { W.auto.start = W.startTime; W.auto.rows.forEach((r) => { if (r.arr) r.arr = shiftT(r.arr, n); if (r.dep) r.dep = shiftT(r.dep, n); }); showResult(W.auto); }
    start.value = W.startTime || ''; manualStart.value = W.startTime || '';
    validate();
  };
  manualPanel.append(h('div', { class: 'note' }, 'Use the times you typed in Stoppages. Set the train\'s start time (#start): when Open Rails creates it at the start of its path.'),
    h('div', { class: 'row', style: 'gap:28px;align-items:flex-end' }, h('div', { class: 'field', style: 'width:220px' }, h('label', null, 'Start time (#start, 24-hour)'), manualStart), shiftControl(doShift)));
  autoPanel.append(h('div', { class: 'row', style: 'margin-top:4px' }, shiftControl(doShift)));
  const setMode = (m) => { W.timingMode = m; [...seg.children].forEach((b) => b.classList.toggle('on', b.dataset.m === m)); autoPanel.classList.toggle('hidden', m !== 'auto'); manualPanel.classList.toggle('hidden', m !== 'manual'); validate(); };
  seg.append(h('button', { 'data-m': 'auto', onclick: () => setMode('auto') }, 'Autofill (Small Brain)'), h('button', { 'data-m': 'manual', onclick: () => setMode('manual') }, 'Manual times'));
  body.append(h('div', { class: 'panel glass float-in' }, h('div', { class: 'panel-title' }, h('h3', null, 'Timing'), h('span', { class: 'spacer' }), seg), autoPanel, manualPanel));
  setMode(W.timingMode);
  if (W.auto) showResult(W.auto);
  async function fill() {
    if (!validTime(W.startTime)) { start.classList.add('bad'); toast('Start time needed', 'Type the start time as HH:MM (24-hour).', true); return; }
    go.disabled = true;
    try {
      const res = await runAutofill(sel, { klass: W.klass, startTime: W.startTime, leadMin: W.leadMin, routeLimit: W.pathInfo.routeLimit, trainMax: W.consist && W.consist.maxKmh ? W.consist.maxKmh / 3.6 : 0, trainLength: W.consist ? W.consist.length : 0, events: W.pathInfo.events });
      res.rows.forEach((r, i) => { sel[i].arr = r.arr || ''; sel[i].dep = r.dep || ''; });
      W.auto = res; W.startFromAutofill = true; W.startTime = normTime(W.startTime);
      showResult(res);
      toast('Timetable filled', res.klass + ': ' + res.rows.length + ' stops, ' + Math.floor(res.journeyMinutes / 60) + ' h ' + (res.journeyMinutes % 60) + ' min from start. #start stays ' + W.startTime + '.');
    } catch (e) { report('autofill', e); }
    go.disabled = false; validate();
  }
  function showResult(res) {
    resultBox.innerHTML = '';
    const dist = (sel[sel.length - 1].distance - sel[0].distance) / 1000;
    const runH = Math.max(1, res.journeyMinutes) / 60;
    resultBox.append(h('div', { class: 'stats' }, statCard(Math.floor(res.journeyMinutes / 60) + 'h ' + String(res.journeyMinutes % 60).padStart(2, '0'), '', 'Journey time'), statCard((dist / runH).toFixed(0), 'km/h', 'Average speed'), statCard(res.rows.length, '', 'Stops'), statCard(res.start, '', '#start (synced)')));
    const tb = h('tbody');
    const rd = trainDays(res.start, res.rows.map((r) => ({ station: r.name, arr: r.arr, dep: r.dep }))).days;
    res.rows.forEach((r, i) => tb.append(h('tr', { class: 'anim on', style: 'animation-delay:' + Math.min(i, 30) * 16 + 'ms' }, h('td', null, h('span', { class: 'node-dot' }), h('span', { class: 'stn-name' }, r.name)), h('td', { class: 'km' }, km(sel[i].distance)), h('td', { class: 'mono' }, r.runMin ? r.runMin + ' min' : '—'), h('td', { class: 'mono', style: 'color:var(--cyan)' }, r.arr || '—', r.arr ? dayBadge(rd[i].a) : null), h('td', { class: 'mono', style: 'color:var(--em-3)' }, r.dep || '—', r.dep ? dayBadge(rd[i].d) : null), h('td', { class: 'mono dim' }, r.dwellMin ? r.dwellMin + ' min' : '—'))));
    const wrap = h('div', { class: 'table-wrap scroll', style: 'max-height:340px' }, h('table', { class: 'tt' }, h('thead', null, h('tr', null, h('th', null, 'Station'), h('th', null, 'Km'), h('th', null, 'Run'), h('th', null, 'Arrival'), h('th', null, 'Departure'), h('th', null, 'Halt'))), tb));
    magnetic(wrap);
    resultBox.append(wrap);
  }
  function validate() {
    const missing = sel.filter((s, i) => (i > 0 && !validTime(s.arr)) || (i < sel.length - 1 && !validTime(s.dep)));
    const tdays = trainDays(W.startTime, sel.map((s, i) => ({ station: s.name, arr: s.arr, dep: i < sel.length - 1 ? s.dep : '' })));
    const back = tdays.problems[0];
    const ok = validTime(W.startTime) && !missing.length && !back;
    setNext(ok, !validTime(W.startTime) ? 'Set the start time' : missing.length ? missing.length + ' stop(s) still need times: run Autofill or type them in Stoppages' : back ? back.station + ': ' + back.text : tdays.last ? 'Runs past midnight: times marked +1 are the next day' : '');
  }
}

// ---- train object from wizard
function wizTrain() {
  const sel = W.stations.filter((s) => s.sel);
  return {
    name: safeName(W.trainName), path: W.path.id, consist: W.consist.id, start: W.startTime, note: W.note || '', dispose: W.dispose || '',
    pathOrder: W.pathInfo.stations.map((s) => s.name),
    stops: sel.map((s, i) => ({ station: s.name, arr: normTime(s.arr) || null, dep: i === sel.length - 1 ? null : normTime(s.dep) })),
  };
}
function defaultTrainName() { return safeName(W.consist ? W.consist.id : W.path.id); }

// ---- step: save (new)
function stepSave(body, setNext) {
  if (!W.trainName) W.trainName = defaultTrainName();
  if (!W.fileName) W.fileName = safeName(W.path.id + ' ' + (W.consist ? W.consist.id : ''));
  const nameIn = h('input', { class: 'input', value: W.trainName, oninput: () => { W.trainName = nameIn.value; preview(); } });
  const fileIn = h('input', { class: 'input', value: W.fileName, oninput: () => { W.fileName = fileIn.value; } });
  const startIn = timeInput(W.startTime, (v) => { W.startTime = v; W.startFromAutofill = false; preview(); });
  const noteIn = h('input', { class: 'input', value: W.note, placeholder: 'e.g. $stable or $nodisplay (optional)', oninput: () => { W.note = noteIn.value; } });
  const dispIn = h('input', { class: 'input', value: W.dispose, placeholder: 'e.g. $forms=train or $stable (optional)', oninput: () => { W.dispose = dispIn.value; } });
  const pv = h('div');
  body.append(h('div', { class: 'grid2' },
    h('div', { class: 'panel glass float-in col' }, h('h3', null, 'Train'),
      h('div', { class: 'field' }, h('label', null, 'Train name (column header)'), nameIn),
      h('div', { class: 'grid2' }, h('div', { class: 'field' }, h('label', null, 'Start time #start'), startIn, W.startFromAutofill ? h('span', { class: 'pill ok', style: 'align-self:flex-start' }, 'Synced from Autofill') : null), h('div', { class: 'field' }, h('label', null, 'Path · Consist'), h('div', { class: 'mono note', style: 'padding-top:10px' }, W.path.id + ' · ' + W.consist.id))),
      h('div', { class: 'field' }, h('label', null, '#note'), noteIn), h('div', { class: 'field' }, h('label', null, '#dispose'), dispIn)),
    h('div', { class: 'panel glass float-in col', style: 'animation-delay:80ms' }, h('h3', null, 'File'),
      h('div', { class: 'field' }, h('label', null, 'Timetable name'), fileIn),
      h('div', { class: 'note' }, 'Saved as ', h('b', { class: 'mono' }, 'ACTIVITIES\\OpenRails\\<name>.timetable-or'), ' in ', h('b', null, W.route.title), '. Open Rails lists it under Timetable mode.'),
      h('div', { class: 'note' }, 'Separator ; · UTF-16 with BOM, like the Open Rails timetable editor.'))),
    h('div', { class: 'panel glass float-in', style: 'animation-delay:140ms' }, h('div', { class: 'panel-title' }, h('h3', null, 'Preview'), h('span', { class: 'spacer' }), h('button', { class: 'btn small', onclick: () => openChart(W.pathInfo, W.stations.filter((s) => s.sel), W.path.id, W.startTime) }, icon('chart'), 'Distance chart')), pv));
  const preview = () => { pv.innerHTML = ''; pv.append(matrixTable([wizTrain()], null, { compact: true })); };
  preview();
  setNext(true, '', 'Save timetable', save);
  async function save() {
    const t = wizTrain();
    if (!t.name) { toast('Train name needed', '', true); return; }
    if (!validTime(t.start)) { toast('Start time needed', 'Type #start as HH:MM.', true); return; }
    try {
      const res = await E('saveTimetable', { routeDir: W.route.dir, newName: W.fileName || t.name, trains: [t] });
      toast('Timetable saved', res.file);
      openMatrix(W.route, W.scan, res.file);
    } catch (e) { report('save', e); }
  }
}

// ---- step: preview (add train to open timetable)
function stepPreview(body, setNext) {
  if (!W.trainName) W.trainName = uniqueTrainName(defaultTrainName());
  const t = () => wizTrain();
  const nameIn = h('input', { class: 'input', value: W.trainName, oninput: () => { W.trainName = nameIn.value; draw(); } });
  const startIn = timeInput(W.startTime, (v) => { W.startTime = v; draw(); });
  const noteIn = h('input', { class: 'input', value: W.note, placeholder: 'optional', oninput: () => { W.note = noteIn.value; } });
  const dispIn = h('input', { class: 'input', value: W.dispose, placeholder: 'optional', oninput: () => { W.dispose = dispIn.value; } });
  const chips = h('div', { class: 'toolbar' });
  const filter = h('input', { class: 'input', placeholder: 'Filter trains…', style: 'width:220px' });
  const tableBox = h('div');
  const hiddenTrains = new Set();
  body.append(h('div', { class: 'panel glass float-in col' }, h('h3', null, 'New train'),
    h('div', { class: 'grid3' }, h('div', { class: 'field' }, h('label', null, 'Train name'), nameIn), h('div', { class: 'field' }, h('label', null, 'Start time #start'), startIn), h('div', { class: 'field' }, h('label', null, 'Path · Consist'), h('div', { class: 'mono note', style: 'padding-top:10px' }, W.path.id + ' · ' + W.consist.id))),
    h('div', { class: 'grid2' }, h('div', { class: 'field' }, h('label', null, '#note'), noteIn), h('div', { class: 'field' }, h('label', null, '#dispose'), dispIn))));
  body.append(h('div', { class: 'panel glass float-in', style: 'animation-delay:90ms' },
    h('div', { class: 'panel-title' }, h('h3', null, 'All trains in ' + W.ctx.data.name), h('span', { class: 'spacer' }), filter),
    h('div', { class: 'note', style: 'margin-bottom:10px' }, 'Click a train to hide or show it in the preview. Each column has an Edit button for last changes before saving.'),
    chips, tableBox));
  filter.addEventListener('input', draw);
  const allTrains = () => {
    const existing = W.ctx.data.trains.map((x) => W.edits.get(x.col) || toEditable(x));
    return [...existing, ...W.extraTrains, { ...t(), _new: true, _current: true }];
  };
  function draw() {
    const trains = allTrains();
    chips.innerHTML = '';
    trains.forEach((tr) => {
      const key = tr._current ? '__current' : tr.col != null ? 'c' + tr.col : 'n' + tr.name;
      chips.append(h('button', { class: 'btn small' + (hiddenTrains.has(key) ? ' ghost' : ''), onclick: () => { if (hiddenTrains.has(key)) hiddenTrains.delete(key); else hiddenTrains.add(key); draw(); } }, tr._new ? icon('plus') : icon('train'), tr.name || '(unnamed)'));
    });
    const q = lc(filter.value);
    const visible = trains.filter((tr) => !hiddenTrains.has(tr._current ? '__current' : tr.col != null ? 'c' + tr.col : 'n' + tr.name) && (!q || lc(tr.name).includes(q) || lc(tr.path).includes(q) || lc(tr.consist).includes(q)));
    tableBox.innerHTML = '';
    tableBox.append(matrixTable(visible, W.ctx.data, { onEdit: (tr) => editFromPreview(tr) }));
  }
  function editFromPreview(tr) {
    if (tr._current) {
      openEditor({ ...tr }, { route: W.route, scan: W.scan, title: 'Edit new train', onSave: (nt) => {
        W.trainName = nt.name; nameIn.value = nt.name; W.startTime = nt.start; startIn.value = nt.start; W.note = nt.note; W.dispose = nt.dispose;
        // write the edited stops back into the wizard stations
        const byName = new Map(nt.stops.map((s) => [lc(s.station), s]));
        W.stations.forEach((s) => { const st = byName.get(lc(s.name)); s.sel = !!st; if (st) { s.arr = st.arr || ''; s.dep = st.dep || ''; } });
        if (nt.consist !== W.consist.id) W.consist = consistById(nt.consist) || W.consist;
        draw(); return true;
      } });
    } else if (tr._new) {
      openEditor({ ...tr }, { route: W.route, scan: W.scan, title: 'Edit train', onSave: (nt) => { const i = W.extraTrains.indexOf(tr); W.extraTrains[i] = { ...nt, _new: true }; draw(); return true; } });
    } else {
      openEditor({ ...tr }, { route: W.route, scan: W.scan, title: 'Edit ' + tr.name, onSave: (nt) => { W.edits.set(tr.col, { ...nt, col: tr.col }); draw(); return true; } });
    }
  }
  draw();
  setNext(true, '', 'Save timetable', save);
  async function save() {
    const cur = t();
    if (!cur.name) { toast('Train name needed', '', true); return; }
    if (!validTime(cur.start)) { toast('Start time needed', '', true); return; }
    const names = allTrains().map((x) => lc(x.name));
    if (names.filter((n) => n === lc(cur.name)).length > 1) { toast('Train names must be unique', '"' + cur.name + '" is already in this timetable.', true); return; }
    const trains = [...[...W.edits.values()].map(fromEditable), ...W.extraTrains.map(fromEditable), cur];
    try {
      const res = await E('saveTimetable', { file: W.ctx.data.file, routeDir: W.route.dir, trains });
      toast('Timetable saved', trains.length + ' train(s) written to ' + res.name + '.timetable-or');
      openMatrix(W.route, W.scan, res.file);
    } catch (e) { report('save', e); }
  }
}
function uniqueTrainName(base) {
  const names = new Set((W.ctx ? W.ctx.data.trains : []).map((t) => lc(t.name)));
  if (!names.has(lc(base))) return base;
  for (let i = 2; ; i++) if (!names.has(lc(base + ' ' + i))) return base + ' ' + i;
}

// ---------------------------------------------------------------- editable train model
// stop: { station, arr, dep, extra, orig (raw cell), dirty, kind }
function toEditable(t) {
  return {
    col: t.col, name: t.name, path: t.path, consist: t.consist, start: t.start, note: t.note, dispose: t.dispose,
    stops: t.stops.map((s) => {
      const p = parseCell(s.value);
      const sn = splitNotes(p.extra);
      return { station: s.station, arr: p.arr || '', dep: p.dep || '', extra: sn.rest, notes: sn.notes, orig: s.value, kind: p.kind, odd: !!p.odd || p.kind === 'other' || p.kind === 'pass', dirty: false };
    }),
  };
}
function fromEditable(t) {
  const real = t.stops;
  return {
    col: t.col, name: safeName(t.name), path: t.path, consist: t.consist, start: t.start, note: t.note, dispose: t.dispose, pathOrder: t.pathOrder,
    stops: real.map((s, i) => {
      if (s.orig != null && !s.dirty) return { station: s.station, cell: s.orig };
      const first = i === 0; const last = i === real.length - 1;
      return { station: s.station, cell: formatCell(normTime(s.arr), last ? '' : normTime(s.dep), joinExtra(s.extra, s.notes)) };
    }),
  };
}
const isTimeStop = (s) => s.kind === 'stop' || s.kind == null;

// ---------------------------------------------------------------- open timetable
function renderOpen(preRoute) {
  setCrumbs(['Home', 'Open Timetable']);
  const listBox = h('div', { class: 'col' });
  const pick = combo({ placeholder: 'Search routes…', items: routeItems, onPick: (it) => load(it.data), empty: 'No routes found' });
  show(h('div', { class: 'page' }, h('div', { class: 'page-head float-in' }, h('div', null, h('div', { class: 'eyebrow' }, 'Inspect · edit · expand'), h('h1', null, 'Open Timetable'))),
    h('div', { class: 'panel glass float-in' }, h('div', { class: 'grid2' }, h('div', { class: 'field' }, h('label', null, 'Route'), pick), h('div', { class: 'note', style: 'align-self:end' }, 'Timetables are read from ', h('b', { class: 'mono' }, 'ACTIVITIES\\OpenRails'), ' of the route.')), listBox),
    h('div', { class: 'wizard-foot' }, h('button', { class: 'btn ghost', onclick: renderHub }, icon('back'), 'Home'))));
  if (preRoute) { pick.set(routeItems().find((r) => r.value === preRoute.dir)); load(preRoute); }
  async function load(route) {
    listBox.innerHTML = '';
    const bar = morphBar(); const label = h('div', { class: 'note' }, 'Reading route…');
    listBox.append(h('div', { class: 'col', style: 'margin-top:18px' }, bar.el, label));
    try {
      const scan = await E('scanRoute', { routeDir: route.dir, root: route.root }, (p) => { bar.set(p.pct); label.textContent = p.text; });
      bar.set(1); await sleep(250);
      listBox.innerHTML = '';
      const search = h('input', { class: 'input', placeholder: 'Search ' + scan.timetables.length + ' timetables…' });
      const list = h('div', { class: 'col', style: 'margin-top:12px' });
      const draw = () => {
        list.innerHTML = '';
        const q = lc(search.value);
        const items = scan.timetables.filter((t) => !q || lc(t.name).includes(q));
        if (!items.length) list.append(h('div', { class: 'empty' }, scan.timetables.length ? 'No timetable matches.' : 'This route has no timetables yet. Make one with New Timetable.'));
        items.forEach((t, i) => list.append(h('div', { class: 'list-card', style: 'animation-delay:' + Math.min(i, 20) * 30 + 'ms', onclick: () => openMatrix(route, scan, t.file) },
          h('span', { html: I.train, style: 'width:22px;color:var(--em-3);display:inline-flex' }),
          h('div', { class: 'grow' }, h('div', { class: 'lt' }, t.name), h('div', { class: 'ls' }, t.error ? 'Cannot read: ' + t.error : t.trains + ' train' + (t.trains === 1 ? '' : 's') + '  ·  changed ' + new Date(t.modified).toLocaleString())),
          h('span', { html: I.arrow, style: 'width:18px;color:var(--muted);display:inline-flex' }))));
      };
      search.addEventListener('input', draw);
      listBox.append(h('div', { style: 'margin-top:18px' }, search), list);
      draw();
    } catch (e) { report('open', e); label.textContent = 'Could not read this route.'; }
  }
}

// ---------------------------------------------------------------- matrix view
// Day of each stop of a train (0 = start day, 1 = after midnight …). Station rows can run either way in a
// file, so the running order is the one in which the times move forward with the fewest jumps.
function matrixDays(t, cellOf) {
  const seq = t.stops.map((s) => { const p = parseCell(cellOf(t, s)); return { station: s.station, arr: p.arr || '', dep: p.dep || '' }; }).filter((x) => x.arr || x.dep);
  const score = (r) => r.problems.length * 100 + r.last;
  const fw = trainDays(t.start, seq); const rvSeq = seq.slice().reverse(); const rv = trainDays(t.start, rvSeq);
  const use = score(rv) < score(fw) ? { r: rv, s: rvSeq } : { r: fw, s: seq };
  const map = new Map();
  use.s.forEach((x, i) => map.set(lc(x.station), use.r.days[i]));
  return map;
}
function cellView(v, day) {
  const p = parseCell(v);
  if (p.kind === 'stop' && !p.odd) {
    const td = h('td', { class: 't' });
    if (p.arr && p.dep && p.arr !== p.dep) td.append(h('span', { class: 'a' }, p.arr), dayBadge(day && day.a), ' – ', h('span', { class: 'd' }, p.dep), dayBadge(day && day.d));
    else td.append(h('span', { class: 'd' }, p.arr || p.dep), dayBadge(day && (day.a || day.d)));
    const sn = splitNotes(p.extra);
    if (sn.rest) td.append(h('span', { class: 'dim' }, ' ' + sn.rest));
    if (sn.notes.length) td.append(h('span', { class: 'note-tag', title: sn.notes.map((n, i) => (i + 1) + ') ' + n).join('\n') }, 'note' + (sn.notes.length > 1 ? ' ×' + sn.notes.length : '')));
    return td;
  }
  return h('td', { class: v ? 'o' : '' }, v || '');
}
// Same placement rule as the engine (timetable.js ensureStationRow): next to the nearest station of the
// train's path that is already listed, on the right side even when the list runs the other way.
function placeStation(order, name, pathOrder) {
  if (order.some((o) => lc(o) === lc(name))) return;
  const idx = (n) => order.findIndex((o) => lc(o) === lc(n));
  const i = pathOrder.findIndex((n) => lc(n) === lc(name));
  const known = pathOrder.map(idx).filter((r) => r >= 0);
  const reversed = known.length >= 2 && known[known.length - 1] < known[0];
  let at = null;
  for (let j = i - 1; j >= 0 && at == null; j--) { const r = idx(pathOrder[j]); if (r >= 0) at = reversed ? r : r + 1; }
  for (let j = i + 1; j < pathOrder.length && at == null && i >= 0; j++) { const r = idx(pathOrder[j]); if (r >= 0) at = reversed ? r + 1 : r; }
  order.splice(at == null ? order.length : at, 0, name);
}
// trains: editable or plain train objects (with stops [{station, value|cell|arr/dep}])
function matrixTable(trains, data, opts) {
  opts = opts || {};
  const cellOf = (t, s) => (s.cell != null ? s.cell : s.value != null ? s.value : s.orig != null && !s.dirty ? s.orig : formatCell(s.arr, s.dep, s.extra));
  // station order: file order first, then new stations in each train's order next to neighbours
  const order = data ? data.stations.map((s) => s.name) : [];
  for (const t of trains) {
    const names = t.stops.map((s) => s.station);
    names.forEach((n) => placeStation(order, n, t.pathOrder && t.pathOrder.some((o) => lc(o) === lc(n)) ? t.pathOrder : names));
  }
  const thead = h('tr', null, h('th', { class: 'rl' }, ''));
  trains.forEach((t) => thead.append(h('th', { class: opts.selected === t ? 'sel' : '', onclick: opts.onSelect ? () => opts.onSelect(t) : null, ondblclick: opts.onOpen ? () => opts.onOpen(t) : null },
    h('div', { class: 'tn' }, t.name || '(unnamed)', t._new ? h('span', { class: 'pill ok plain', style: 'margin-left:8px' }, 'NEW') : null),
    h('div', { class: 'ts' }, t.consist || ''),
    opts.onEdit ? h('button', { class: 'btn small', style: 'margin-top:6px', onclick: (e) => { e.stopPropagation(); opts.onEdit(t); } }, icon('edit'), 'Edit') : null)));
  const tb = h('tbody');
  const meta = [['#path', 'path'], ['#consist', 'consist'], ['#start', 'start'], ['#note', 'note'], ['#dispose', 'dispose']];
  meta.forEach(([label, k]) => tb.append(h('tr', { class: 'meta' }, h('td', { class: 'rl' }, label), trains.map((t) => h('td', { class: opts.selected === t ? 'sel' : '' }, t[k] || '')))));
  tb.append(h('tr', { class: 'blank' }, h('td', { class: 'rl' }), trains.map(() => h('td'))));
  const sq = lc(opts.stationFilter);
  const days = new Map(trains.map((t) => [t, matrixDays(t, cellOf)]));
  order.forEach((name) => {
    if (sq && !lc(name).includes(sq)) return;
    const cells = trains.map((t) => { const s = t.stops.find((x) => lc(x.station) === lc(name)); const td = cellView(s ? cellOf(t, s) : '', days.get(t).get(lc(name))); if (opts.selected === t) td.classList.add('sel'); return td; });
    if (opts.compact && cells.every((c) => !c.textContent)) return;
    tb.append(h('tr', { class: 'stn' }, h('td', { class: 'rl' }, name), cells));
  });
  const wrap = h('div', { class: 'table-wrap scroll matrix-wrap', style: opts.compact ? 'max-height:420px' : '' }, h('table', { class: 'matrix' }, h('thead', null, thead), tb));
  magnetic(wrap);
  return wrap;
}

async function openMatrix(route, scan, file) {
  modals.slice().forEach((c) => c());
  let data;
  try { data = await E('loadTimetable', { file }); } catch (e) { report('load', e); return; }
  const M = { route, scan, data, selected: null, filter: '', stationFilter: '' };
  setCrumbs(['Home', 'Open Timetable', route.title, data.name]);
  const box = h('div');
  const trainFilter = h('input', { class: 'input', placeholder: 'Filter trains…', style: 'width:220px' });
  const stnFilter = h('input', { class: 'input', placeholder: 'Filter stations…', style: 'width:220px' });
  const editBtn = h('button', { class: 'btn', disabled: true, onclick: () => M.selected && editTrain(M.selected) }, icon('edit'), 'Edit Train');
  const addBtn = h('button', { class: 'btn primary', onclick: () => startWizard('add', { route, scan, data, pending: [], edits: new Map() }) }, icon('plus'), 'Add New Train');
  const comments = data.rows[0].filter((c, i) => i > 0 && lc(c) === '#comment').length;
  show(h('div', { class: 'page', style: 'max-width:none' },
    h('div', { class: 'page-head float-in' }, h('div', null, h('div', { class: 'eyebrow' }, route.title + '  ·  ACTIVITIES\\OpenRails'), h('h1', null, data.name)),
      h('div', { class: 'head-actions' }, h('button', { class: 'btn small ghost', onclick: () => renderOpen(route) }, icon('back'), 'All timetables'),
      h('span', { class: 'pill info plain' }, data.trains.length + ' trains'), h('span', { class: 'pill plain info' }, data.stations.length + ' station rows'),
      h('button', { class: 'btn small', onclick: () => openExport(route, scan, data) }, icon('share'), 'Export'),
      h('button', { class: 'btn small primary', onclick: () => openLaunch(route, data, file, M.selected) }, icon('play'), 'Run in ORTS INDIA'),
      h('button', { class: 'btn small', onclick: () => api.reveal(file) }, icon('folder'), 'Show file'),
      h('button', { class: 'btn small', onclick: () => openMatrix(route, scan, file) }, icon('refresh'), 'Reload'))),
    h('div', { class: 'panel glass float-in', style: 'padding:16px' },
      h('div', { class: 'toolbar', style: 'margin-bottom:14px' }, editBtn, addBtn, h('span', { class: 'spacer' }), h('span', { class: 'note' }, comments ? comments + ' comment column(s) are kept as they are.  ' : '', 'Double-click a train to edit.'), trainFilter, stnFilter),
      box),
    h('div', { class: 'wizard-foot' }, h('button', { class: 'btn ghost', onclick: () => renderOpen(route) }, icon('back'), 'All timetables'))));
  const draw = () => {
    box.innerHTML = '';
    const trains = data.trains.map(toEditable);
    const q = lc(trainFilter.value);
    const vis = trains.filter((t) => !q || lc(t.name).includes(q) || lc(t.path).includes(q) || lc(t.consist).includes(q));
    const sel = M.selected ? vis.find((t) => t.col === M.selected.col) : null;
    if (!vis.length) { box.append(h('div', { class: 'empty' }, data.trains.length ? 'No train matches the filter.' : 'This timetable has no trains yet. Use Add New Train.')); return; }
    box.append(matrixTable(vis, data, { selected: sel, stationFilter: stnFilter.value, onSelect: (t) => { M.selected = t; editBtn.disabled = false; draw(); }, onOpen: (t) => editTrain(t) }));
  };
  trainFilter.addEventListener('input', draw); stnFilter.addEventListener('input', draw);
  draw();
  function editTrain(t) {
    openEditor(t, { route, scan, title: 'Edit ' + t.name, onSave: async (nt) => {
      if (data.trains.some((x) => x.col !== t.col && lc(x.name) === lc(nt.name))) { toast('Train names must be unique', '"' + nt.name + '" is already used.', true); return false; }
      try {
        await E('saveTimetable', { file, routeDir: route.dir, trains: [fromEditable({ ...nt, col: t.col })] });
        toast('Saved', nt.name + ' written to ' + data.name + '.timetable-or');
        openMatrix(route, scan, file);
        return true;
      } catch (e) { report('save', e); return false; }
    } });
  }
}

// ---------------------------------------------------------------- export (PDF · picture · Excel)
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
async function exportModel(route, scan, data) {
  const trains = data.trains.map(toEditable);
  const cellOf = (t, s) => s.orig;
  const order = data.stations.map((s) => s.name);
  // km column from the path most trains use (track km; real km too if the user typed them for this route)
  const count = new Map(); trains.forEach((t) => count.set(lc(t.path), (count.get(lc(t.path)) || 0) + 1));
  const best = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  let kmOf = null; let realOf = null; let kmPath = null;
  const p = best && scan.paths.find((x) => lc(x.id) === best[0]);
  if (p) {
    try {
      const pi = await E('pathInfo', { routeDir: route.dir, root: route.root, patFile: p.file });
      kmPath = p.id;
      const base = pi.stations.length ? pi.stations[0].distance : 0;
      const dm = new Map(pi.stations.map((s) => [lc(s.name), s.distance]));
      kmOf = (n) => (dm.has(lc(n)) ? (dm.get(lc(n)) - base) / 1000 : null);
      const anchors = ((await api.getSetting('realKm')) || {})[pi.routeKey] || {};
      const pts = pi.stations.filter((s) => anchors[lc(s.name)] != null).map((s) => [s.distance, anchors[lc(s.name)]]);
      if (pts.length >= 2) {
        const R = (d) => { let i = 0; while (i < pts.length - 2 && d > pts[i + 1][0]) i++; const [d0, r0] = pts[i]; const [d1, r1] = pts[i + 1]; return d1 === d0 ? r0 : r0 + (r1 - r0) * (d - d0) / (d1 - d0); };
        const r0 = R(base);
        realOf = (n) => (dm.has(lc(n)) ? Math.abs(R(dm.get(lc(n))) - r0) : null);
      }
    } catch (e) { /* km column is optional */ }
  }
  const days = new Map(trains.map((t) => [t, matrixDays(t, cellOf)]));
  const cell = (t, name) => {
    const s = t.stops.find((x) => lc(x.station) === lc(name));
    if (!s || !s.orig) return null;
    const pc = parseCell(s.orig); const d = days.get(t).get(lc(name)) || {};
    if (pc.kind === 'stop' && !pc.odd) return { arr: pc.arr, dep: pc.arr !== pc.dep ? pc.dep : '', ad: d.a || 0, dd: d.d || 0, extra: (() => { const sn = splitNotes(pc.extra); return [sn.rest, sn.notes.length ? 'Note: ' + sn.notes.join(' / ') : ''].filter(Boolean).join(' '); })() };
    return { raw: s.orig };
  };
  const rows = order.filter((n) => trains.some((t) => cell(t, n)));
  return { trains, rows, cell, kmOf, realOf, kmPath };
}

function exportHtml(M, route, data) {
  const { trains, rows, cell, kmOf, realOf, kmPath } = M;
  const n = trains.length;
  const fs = n > 14 ? 8 : n > 9 ? 9 : 10.5;
  const e = esc;
  const timeHtml = (c) => {
    if (!c) return '';
    if (c.raw) return `<span class="raw">${e(c.raw)}</span>`;
    const sup = (d) => (d ? `<sup>+${d}</sup>` : '');
    return (c.dep ? `<div class="ar">${e(c.arr)}${sup(c.ad)}</div><div class="dp">${e(c.dep)}${sup(c.dd)}</div>` : `<div class="dp">${e(c.arr)}${sup(c.ad)}</div>`) + (c.extra ? `<div class="ex">${e(c.extra)}</div>` : '');
  };
  const head = trains.map((t) => `<th><div class="tn">${e(t.name)}</div><div class="tm">${e(t.consist || '')}</div><div class="tm">Path ${e(t.path || '')} · start ${e(t.start || '—')}</div></th>`).join('');
  const body = rows.map((r, i) => `<tr class="${i % 2 ? 'b' : ''}"><td class="st">${e(r)}</td>${kmOf ? `<td class="km">${kmOf(r) == null ? '' : kmOf(r).toFixed(1)}</td>` : ''}${realOf ? `<td class="km">${realOf(r) == null ? '' : realOf(r).toFixed(0)}</td>` : ''}${trains.map((t) => `<td class="c">${timeHtml(cell(t, r))}</td>`).join('')}</tr>`).join('');
  const now = new Date();
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${e(data.name)}</title><style>
@page { size: A4 landscape; margin: 10mm; }
* { box-sizing: border-box; }
body { margin: 0; padding: 18px 22px; font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; background: #fff; font-size: ${fs}px; }
.top { display: flex; align-items: flex-end; border-bottom: 3px double #0f5132; padding-bottom: 8px; margin-bottom: 10px; }
.top h1 { margin: 0; font-size: 20px; letter-spacing: .02em; } .top .sub { color: #475569; font-size: 11px; margin-top: 2px; }
.top .rt { margin-left: auto; text-align: right; font-size: 10px; color: #475569; }
.badge { display: inline-block; background: #0f5132; color: #fff; font-weight: 700; letter-spacing: .12em; font-size: 9px; padding: 3px 8px; border-radius: 3px; margin-bottom: 4px; }
table { border-collapse: collapse; width: ${n > 6 ? '100%' : 'auto'}; min-width: ${Math.min(100, 30 + n * 12)}%; }
td.c, thead th:not(.l) { min-width: 92px; }
th, td { border: 1px solid #94a3b8; padding: 3px 5px; }
thead th { background: #e6f4ec; vertical-align: bottom; text-align: center; }
thead th.l { text-align: left; }
.tn { font-weight: 700; font-size: 1.05em; } .tm { color: #475569; font-size: .85em; font-weight: 400; }
td.st { font-weight: 600; white-space: nowrap; } td.km { text-align: right; font-family: Consolas, monospace; color: #334155; }
td.c { text-align: center; font-family: Consolas, "Courier New", monospace; white-space: nowrap; }
.ar { color: #475569; } .dp { font-weight: 700; } .ex { color: #64748b; font-size: .85em; } .raw { color: #7c2d12; }
sup { color: #b45309; font-weight: 700; font-size: .75em; margin-left: 1px; }
tr.b td { background: #f8fafc; }
thead { display: table-header-group; } tr { page-break-inside: avoid; }
.foot { margin-top: 8px; font-size: 9px; color: #64748b; display: flex; gap: 18px; }
</style></head><body>
<div class="top"><div><div class="badge">WORKING TIME TABLE</div><h1>${e(data.description && data.description !== data.name ? data.description : data.name)}</h1><div class="sub">${e(route.title)} · ${n} train${n === 1 ? '' : 's'} · ${rows.length} stations</div></div>
<div class="rt">${e(data.name)}.timetable-or<br>${now.toLocaleDateString()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}</div></div>
<table><thead><tr><th class="l">Station</th>${kmOf ? '<th>Track km</th>' : ''}${realOf ? '<th>Real km</th>' : ''}${head}</tr></thead><tbody>${body}</tbody></table>
<div class="foot"><span>Upper time = arrival, bold = departure. <b>+1</b> = next day (after midnight).</span>${kmOf ? `<span>Km along path ${e(kmPath)}.</span>` : ''}<span>Made with ORTS Timetable Studio</span></div>
</body></html>`;
}

function exportSheets(M, data) {
  const { trains, rows, cell, kmOf, realOf } = M;
  const B = (v) => ({ v, s: 1 });
  const lead = ['Station'].concat(kmOf ? ['Track km'] : [], realOf ? ['Real km'] : []);
  const r1 = lead.map(B); const r2 = lead.map(() => B(''));
  trains.forEach((t) => { r1.push(B(t.name), B('')); r2.push(B('Arr'), B('Dep')); });
  const out = [r1, r2];
  rows.forEach((r) => {
    const row = [r];
    if (kmOf) row.push(kmOf(r) == null ? '' : Math.round(kmOf(r) * 100) / 100);
    if (realOf) row.push(realOf(r) == null ? '' : Math.round(realOf(r) * 10) / 10);
    trains.forEach((t) => {
      const c = cell(t, r);
      if (!c) row.push('', '');
      else if (c.raw) row.push(c.raw, '');
      else row.push(c.arr ? { v: c.arr + dayTxt(c.ad), s: c.ad ? 3 : 0 } : '', { v: (c.dep || c.arr) + dayTxt(c.dep ? c.dd : c.ad) + (c.extra ? ' ' + c.extra : ''), s: (c.dep ? c.dd : c.ad) ? 3 : 0 });
    });
    out.push(row);
  });
  const info = [['Train', 'Path', 'Consist', '#start', '#note', '#dispose'].map(B)].concat(trains.map((t) => [t.name, t.path || '', t.consist || '', t.start || '', t.note || '', t.dispose || '']));
  return [
    { name: 'Timetable', rows: out, freeze: [lead.length, 2], widths: [24].concat(kmOf ? [10] : [], realOf ? [10] : [], trains.flatMap(() => [11, 11])) },
    { name: 'Trains', rows: info, freeze: [1, 1], widths: [24, 16, 26, 12, 30, 30] },
  ];
}

async function openExport(route, scan, data) {
  const status = h('div', { class: 'note' }, 'Reading distances…');
  let M = null;
  const card = (kind, title, sub, ic) => h('div', { class: 'klass float-in', onclick: () => run(kind) }, h('div', { class: 'kn' }, icon(ic), ' ', title), h('div', { class: 'kd' }, sub));
  const body = h('div', { class: 'col' },
    h('div', { class: 'classes', style: 'grid-template-columns:repeat(3,1fr)' },
      card('pdf', 'PDF', 'Printable working time table, A4 landscape, header repeats on every page.', 'save'),
      card('png', 'Picture', 'One PNG image of the whole table, for sharing on WhatsApp, Discord or forums.', 'chart'),
      card('xlsx', 'Excel', 'Workbook with Arr/Dep columns per train plus a Trains sheet. Opens in Excel, LibreOffice, Google Sheets.', 'grid')),
    status);
  const m = modal({ title: 'Export ' + data.name, eyebrow: 'Export', body, narrow: false });
  try { M = await exportModel(route, scan, data); status.textContent = M.trains.length + ' trains, ' + M.rows.length + ' stations' + (M.kmOf ? ', km along path ' + M.kmPath : '') + (M.realOf ? ' (with your real km)' : '') + '. Times after midnight are marked +1.'; } catch (e) { report('export', e); }
  async function run(kind) {
    if (!M) return;
    status.textContent = 'Exporting…';
    try {
      const file = await api.exportFile({ kind, name: data.name, html: kind !== 'xlsx' ? exportHtml(M, route, data) : null, sheets: kind === 'xlsx' ? exportSheets(M, data) : null });
      if (!file) { status.textContent = 'Cancelled.'; return; }
      status.textContent = 'Saved ' + file;
      toast('Exported', file);
      if (!S.info.test) { api.reveal(file); m.close(); }
    } catch (e) { report('export', e); status.textContent = 'Export failed: ' + e.message; }
  }
  return m;
}

// ---------------------------------------------------------------- run in ORTS INDIA
async function openLaunch(route, data, file, preTrain) {
  let dir = (await api.getSetting('ortsDir')) || null;
  let exe = await E('findOrts', { dir }).catch(() => null);
  const exeNote = h('div', { class: 'note' });
  const showExe = () => { exeNote.replaceChildren(exe ? h('span', null, 'Starts ', h('b', { class: 'mono' }, exe)) : h('span', { class: 'pill warn' }, 'RunActivity.exe not found: choose the ORTS INDIA folder')); };
  showExe();
  const trains = data.trains.map((t) => ({ value: t.name, label: t.name, sub: (t.consist || '') + '  ·  path ' + (t.path || '') + '  ·  start ' + (t.start || '—'), data: t }));
  let train = (preTrain && trains.find((t) => t.value === preTrain.name)) || trains[0] || null;
  const pick = combo({ placeholder: 'Search trains…', items: () => trains, value: train, onPick: (it) => { train = it; } });
  const sel = (opts, v) => { const s = h('select', { class: 'input' }, opts.map((o, i) => h('option', { value: i }, o))); s.value = String(v); return s; };
  const today = (new Date().getDay() + 6) % 7;
  const month = new Date().getMonth();
  const daySel = sel(DAYS, today);
  const seasonSel = sel(['Spring', 'Summer', 'Autumn', 'Winter'], month >= 2 && month <= 4 ? 0 : month <= 7 ? 1 : month <= 10 ? 2 : 3);
  const weatherSel = sel(['Clear', 'Snow', 'Rain'], month >= 5 && month <= 8 ? 2 : 0);
  const body = h('div', { class: 'col' },
    h('div', { class: 'field' }, h('label', null, 'Train you drive'), pick),
    h('div', { class: 'grid3' }, h('div', { class: 'field' }, h('label', null, 'Day'), daySel), h('div', { class: 'field' }, h('label', null, 'Season'), seasonSel), h('div', { class: 'field' }, h('label', null, 'Weather'), weatherSel)),
    h('div', { class: 'note' }, 'Every other train in ', h('b', null, data.name), ' runs as AI traffic, exactly like Timetable mode in the ORTS INDIA menu. Save your changes first: the file on disk is what starts.'),
    h('div', { class: 'row', style: 'gap:10px' }, exeNote, h('span', { class: 'spacer' }), h('button', { class: 'btn small', onclick: async () => { const d = await api.pickOrts(); if (!d) return; const f = await E('findOrts', { dir: d }).catch(() => null); if (!f) { toast('No RunActivity.exe there', d, true); return; } dir = d; exe = f; api.setSetting('ortsDir', d); showExe(); } }, icon('folder'), 'Change')));
  const go = h('button', { class: 'btn primary', onclick: start }, icon('play'), 'Start in ORTS INDIA');
  const m = modal({ title: 'Run ' + data.name, eyebrow: 'Timetable mode', body, foot: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), go] });
  async function start() {
    if (!train) { toast('Pick a train', '', true); return; }
    if (!exe) { toast('ORTS INDIA not found', 'Use Change to pick the folder that has RunActivity.exe.', true); return; }
    go.disabled = true;
    try {
      const r = await E('launch', { ortsDir: dir || require_dir(exe), file, train: train.value, day: +daySel.value, season: +seasonSel.value, weather: +weatherSel.value });
      toast('Starting ORTS INDIA', train.value + ' · ' + DAYS[+daySel.value] + '. The sim window opens in a few seconds.');
      m.close();
    } catch (e) { report('launch', e); go.disabled = false; }
  }
  return m;
}
const require_dir = (exe) => String(exe).replace(/[\\/][^\\/]+$/, '');

// ---------------------------------------------------------------- train editor
async function openEditor(train, ctx) {
  const T = JSON.parse(JSON.stringify(train));
  T.stops = (T.stops || []).map((s) => (s.kind ? s : { station: s.station, arr: s.arr || '', dep: s.dep || '', extra: '', orig: null, kind: 'stop', dirty: true }));
  let PI = null; let consist = null;
  await ensureConsists().catch(() => {});
  consist = consistById(T.consist);
  const stopsBox = h('div'); const pathNote = h('div', { class: 'note' });
  const addBox = h('div', { class: 'grow' });
  const nameIn = h('input', { class: 'input', value: T.name, oninput: () => { T.name = nameIn.value; } });
  let refreshDays = () => {};
  const dayNote = h('span');
  const startIn = timeInput(String(T.start || '').split(/\s/)[0], (v) => { T.start = v + (String(T.start || '').includes(' ') ? String(T.start).slice(String(T.start).indexOf(' ')) : ''); refreshDays(); });
  const editorShift = shiftControl((n) => {
    if (validTime(String(T.start || '').split(/\s/)[0])) { T.start = shiftT(T.start, n); startIn.value = String(T.start).split(/\s/)[0]; autoStart.value = startIn.value; }
    let kept = 0;
    T.stops.forEach((s) => {
      if (!isTimeStop(s) || (s.odd && !s.dirty)) { kept++; return; }
      if (validTime(s.arr)) s.arr = shiftT(s.arr, n);
      if (validTime(s.dep)) s.dep = shiftT(s.dep, n);
      s.dirty = true;
    });
    drawStops();
    if (kept) toast('Some cells kept', kept + ' custom cell(s) (pass times, commands) were not moved. Check them.', true);
  });
  const noteIn = h('input', { class: 'input', value: T.note || '', oninput: () => { T.note = noteIn.value; } });
  const dispIn = h('input', { class: 'input', value: T.dispose || '', oninput: () => { T.dispose = dispIn.value; } });
  const pPick = combo({ placeholder: 'Search paths…', items: () => pathItems(ctx.scan), value: pathItems(ctx.scan).find((p) => lc(p.value) === lc(T.path)) || null, onPick: (it) => { T.path = it.value; loadPI(); } });
  if (!pPick.get()) pPick.input.value = T.path || '';
  const cPick = combo({ placeholder: 'Search consists…', items: consistItems, value: consist ? consistItems().find((c) => c.value === consist.id) : null, onPick: (it) => { T.consist = it.value; consist = it.data; drawStops(); toast('Consist changed', it.value + ': ' + (consist.length ? consist.length.toFixed(1) + ' m' : 'length unknown') + '. Platform fit re-checked.'); } });
  if (!consist) cPick.input.value = T.consist || '';
  let klass = 'superfast'; let lead = 5;
  const autoStart = timeInput(String(T.start || '').split(/\s/)[0], () => {});
  const leadIn = h('input', { class: 'input mono', type: 'number', min: 0, max: 60, value: lead, style: 'width:80px', oninput: () => { lead = Math.max(0, +leadIn.value || 0); } });
  const kSeg = h('div', { class: 'seg' }, Object.keys(CLASS_INFO).map((k) => h('button', { class: k === klass ? 'on' : '', onclick: (e) => { klass = k; [...kSeg.children].forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); } }, S.classes[k].label)));
  const body = h('div', { class: 'col' },
    h('div', { class: 'grid3' }, h('div', { class: 'field' }, h('label', null, 'Train name'), nameIn), h('div', { class: 'field' }, h('label', null, 'Path'), pPick), h('div', { class: 'field' }, h('label', null, 'Consist'), cPick)),
    h('div', { class: 'grid3' }, h('div', { class: 'field' }, h('label', null, 'Start time #start'), startIn), h('div', { class: 'field' }, h('label', null, '#note'), noteIn), h('div', { class: 'field' }, h('label', null, '#dispose'), dispIn)),
    pathNote,
    h('div', { class: 'glass', style: 'padding:14px 16px;border-radius:14px' }, h('div', { class: 'row', style: 'flex-wrap:wrap;gap:14px;align-items:flex-end' },
      h('div', { class: 'field' }, h('label', null, 'AI Autofill · class'), kSeg),
      h('div', { class: 'field' }, h('label', null, 'Start'), autoStart),
      h('div', { class: 'field' }, h('label', null, 'Min to depart'), leadIn),
      h('button', { class: 'btn primary', onclick: () => autofillEditor() }, icon('bolt'), 'Autofill times'),
      editorShift,
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: () => PI && openChart(PI, T.stops.filter(isTimeStop).map((s) => ({ name: s.station, arr: s.arr, dep: s.dep })), T.path, T.start) }, icon('chart'), 'Distance chart'))),
    h('div', { class: 'row', style: 'gap:12px' }, h('h3', null, 'Stops'), dayNote, h('span', { class: 'spacer' }), addBox),
    stopsBox);
  const saveBtn = h('button', { class: 'btn primary', onclick: save }, icon('save'), 'Save train');
  const m = modal({ title: ctx.title || 'Train Editor', eyebrow: 'Train Editor', body, foot: [h('span', { class: 'note' }, 'Times are 24-hour HH:MM or HH:MM:SS. Cells you do not touch are saved exactly as they were.'), h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Cancel'), saveBtn] });
  loadPI();

  async function loadPI() {
    PI = null; pathNote.textContent = 'Reading path ' + (T.path || '') + '…';
    const p = ctx.scan.paths.find((x) => lc(x.id) === lc(T.path));
    if (!p) { pathNote.innerHTML = ''; pathNote.append(h('span', { class: 'pill warn' }, 'Path "' + (T.path || '') + '" not found in PATHS'), ' Stops can still be edited; Add stop and Autofill need the path.'); drawStops(); return; }
    try {
      PI = await E('pathInfo', { routeDir: ctx.route.dir, root: ctx.route.root, patFile: p.file });
      pathNote.innerHTML = ''; pathNote.append('Path ', h('b', { class: 'mono' }, p.id), ': ', km(PI.length) + ' km, ' + PI.stations.length + ' stations on the path.');
      // order stops by distance along the path
      T.pathOrder = PI.stations.map((s) => s.name);
      const dist = new Map(PI.stations.map((s) => [lc(s.name), s.distance]));
      T.stops = T.stops.map((s, i) => ({ s, i, d: dist.has(lc(s.station)) ? dist.get(lc(s.station)) : null }))
        .sort((a, b) => (a.d != null && b.d != null ? a.d - b.d : a.i - b.i)).map((x) => x.s);
    } catch (e) { report('path', e); pathNote.textContent = ''; }
    drawStops();
  }
  function drawStops() {
    const info = PI ? new Map(PI.stations.map((s) => [lc(s.name), s])) : new Map();
    const tl = consist ? consist.length : 0;
    stopsBox.innerHTML = '';
    const tb = h('tbody');
    const timeStops = T.stops.filter(isTimeStop);
    const boxes = new Map();
    refreshDays = () => {
      const r = trainDays(T.start, timeStops.map((s, i) => ({ station: s.station, arr: s.arr, dep: i < timeStops.length - 1 ? s.dep : '' })));
      timeStops.forEach((s, i) => { const b = boxes.get(s); if (!b) return; b.a.replaceChildren(dayBadge(r.days[i].a) || ''); b.d.replaceChildren(dayBadge(r.days[i].d) || ''); });
      dayNote.replaceChildren(r.problems.length ? h('span', { class: 'pill warn' }, r.problems[0].station + ': ' + r.problems[0].text) : r.last ? h('span', { class: 'pill info plain' }, 'Runs past midnight · +1 = next day') : '');
    };
    T.stops.forEach((s, i) => {
      const st = info.get(lc(s.station));
      const ti = timeStops.indexOf(s);
      const first = ti === 0; const last = ti === timeStops.length - 1 && timeStops.length > 1;
      // origin with one time: that time is the departure; the arrival box starts empty
      if (first && !last && (!s.dep || s.dep === s.arr)) { s.dep = s.dep || s.arr; s.arr = ''; }
      const mark = () => { s.dirty = true; refreshDays(); };
      const aB = h('span', { class: 'daybox' }); const dB = h('span', { class: 'daybox' });
      if (isTimeStop(s)) boxes.set(s, { a: aB, d: dB });
      const del = h('button', { class: 'iconbtn', title: 'Remove stop', html: I.trash, onclick: () => { T.stops.splice(T.stops.indexOf(s), 1); drawStops(); } });
      const timeCells = isTimeStop(s) ? [
        h('td', { class: 'nowrap' }, timeInput(s.arr, (v) => { s.arr = v; mark(); }, first ? 'optional' : 'HH:MM'), aB, first ? h('span', { class: 'origin-tag' }, 'Origin arrival') : ''),
        h('td', { class: 'nowrap' }, last ? h('span', { class: 'pill info plain' }, 'Destination') : [timeInput(s.dep, (v) => { s.dep = v; mark(); }, 'HH:MM'), dB])]
        : [h('td', { colspan: 2 }, h('span', { class: 'pill warn plain' }, 'Kept as written: ' + s.orig))];
      tb.append(h('tr', { class: 'anim on', style: 'animation-delay:' + Math.min(i, 30) * 14 + 'ms' },
        h('td', null, h('span', { class: 'node-dot' }), h('span', { class: 'stn-name' }, s.station), s.odd && isTimeStop(s) && !s.dirty ? h('span', { class: 'pill warn plain', style: 'margin-left:8px', title: 'Original cell: ' + s.orig }, 'custom cell') : null, !st && PI ? h('span', { class: 'pill warn plain', style: 'margin-left:8px' }, 'not on path') : null),
        h('td', { class: 'km' }, st ? km(st.distance) : '—'),
        h('td', { class: 'km' }, st && st.platformLength != null ? st.platformLength.toFixed(0) + ' m' : '—'),
        h('td', null, st ? fitPill(st.platformLength, tl) : h('span', { class: 'dim' }, '—')),
        timeCells,
        h('td', { class: 'nowrap' }, isTimeStop(s) ? h('button', { class: 'note-btn' + (s.notes && s.notes.length ? ' on' : ''), title: (s.notes || []).join('\n') || 'Add a note for the driver at this stop', onclick: () => editNotes(s) }, s.notes && s.notes.length ? 'Note ×' + s.notes.length : '+ Note') : ''),
        h('td', { style: 'width:40px' }, del)));
    });
    const wrap = h('div', { class: 'table-wrap scroll', style: 'max-height:42vh' }, h('table', { class: 'tt' }, h('thead', null, h('tr', null, h('th', null, 'Station'), h('th', null, 'Km'), h('th', null, 'Platform'), h('th', null, 'Consist fit'), h('th', null, 'Arrival'), h('th', null, 'Departure'), h('th', null, 'Driver note'), h('th', null, ''))), tb));
    magnetic(wrap);
    stopsBox.append(T.stops.length ? wrap : h('div', { class: 'empty' }, 'No stops yet. Add stations from the path.'));
    refreshDays();
    // add-stop: only stations on the path that do not already have a stop
    addBox.innerHTML = '';
    if (PI) {
      const used = new Set(T.stops.map((s) => lc(s.station)));
      const free = PI.stations.filter((s) => !used.has(lc(s.name)));
      const add = combo({ placeholder: free.length ? 'Add a stop: ' + free.length + ' stations left on this path…' : 'Every station on this path already has a stop', items: free.map((s) => ({ value: s.name, label: s.name, sub: km(s.distance) + ' km', meta: s.platformLength != null ? s.platformLength.toFixed(0) + ' m' : '? m', data: s })), onPick: (it) => {
        const d = it.data.distance;
        const stop = { station: it.data.name, arr: '', dep: '', extra: '', notes: [], orig: null, kind: 'stop', dirty: true };
        const dist = new Map(PI.stations.map((s) => [lc(s.name), s.distance]));
        let at = T.stops.findIndex((s) => dist.has(lc(s.station)) && dist.get(lc(s.station)) > d);
        if (at < 0) at = T.stops.length;
        T.stops.splice(at, 0, stop);
        drawStops();
      } });
      addBox.append(add);
    }
  }
  // Note for the driver at a stop: one step per line, written as $note= commands in the station cell
  function editNotes(s) {
    const area = h('textarea', { class: 'input note-area', placeholder: 'One step per line, e.g.\nLocopilot: uncouple the loco\nRun round on the loop line\nCouple at the other end' });
    area.value = (s.notes || []).join('\n');
    const body = h('div', { class: 'col' },
      h('div', { class: 'note' }, 'Shown in ORTS INDIA when the train reaches ', h('b', null, s.station), ' (message on arrival and in the F10 Station window). Each line is one step.'),
      area,
      h('div', { class: 'row', style: 'gap:10px;flex-wrap:wrap' },
        h('button', { class: 'btn small', onclick: () => { area.value = REVERSAL_PRESET.join('\n'); } }, icon('refresh'), 'Loco reversal (run round) steps'),
        h('button', { class: 'btn small ghost', onclick: () => { area.value = ''; } }, icon('trash'), 'Clear')),
      h('div', { class: 'note' }, 'Loco reversal in timetable mode: ORTS INDIA lets the player uncouple while stopped (F9) and couples again when the loco touches the coaches at walking speed. Build the run-round moves into the path with reversal points.'));
    const nm = modal({ title: 'Driver note · ' + s.station, eyebrow: 'Stop note', body, narrow: true, foot: [h('span', { class: 'spacer' }), h('button', { class: 'btn ghost', onclick: () => nm.close() }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => {
      s.notes = area.value.split(/\r?\n/).map(cleanNote).filter(Boolean);
      s.dirty = true; nm.close(); drawStops();
    } }, icon('check'), 'Use note')] });
  }
  async function autofillEditor() {
    if (!PI) { toast('Path needed', 'Autofill needs the train path to measure distances.', true); return; }
    if (!validTime(autoStart.value)) { autoStart.classList.add('bad'); toast('Start time needed', 'Type the start time as HH:MM.', true); return; }
    const info = new Map(PI.stations.map((s) => [lc(s.name), s]));
    const stops = T.stops.filter((s) => isTimeStop(s) && info.has(lc(s.station)));
    if (stops.length < 2) { toast('Need two stops on the path', '', true); return; }
    try {
      const res = await runAutofill(stops.map((s) => info.get(lc(s.station))), { klass, startTime: autoStart.value, leadMin: lead, routeLimit: PI.routeLimit, trainMax: consist && consist.maxKmh ? consist.maxKmh / 3.6 : 0, trainLength: consist ? consist.length : 0, events: PI.events });
      res.rows.forEach((r, i) => { stops[i].arr = r.arr || ''; stops[i].dep = r.dep || ''; stops[i].dirty = true; });
      T.start = normTime(autoStart.value); startIn.value = T.start;
      drawStops();
      toast('Times filled', res.klass + ' · #start synced to ' + T.start);
    } catch (e) { report('autofill', e); }
  }
  async function save() {
    T.name = safeName(T.name);
    if (!T.name) { toast('Train name needed', '', true); return; }
    const startCore = String(T.start || '').split(/\s/)[0];
    if (startCore && !validTime(startCore)) { toast('Start time is not a 24-hour time', T.start, true); return; }
    const ts = T.stops.filter(isTimeStop);
    for (let i = 0; i < ts.length; i++) {
      const s = ts[i]; if (!s.dirty) continue;
      if (i > 0 && s.arr && !validTime(s.arr)) { toast('Bad arrival time', s.station + ': ' + s.arr, true); return; }
      if (i < ts.length - 1 && s.dep && !validTime(s.dep)) { toast('Bad departure time', s.station + ': ' + s.dep, true); return; }
      if (!s.arr && !s.dep) { toast('Stop without a time', s.station + ' needs an arrival or departure time.', true); return; }
    }
    const tdays = trainDays(T.start, ts.map((s, i) => ({ station: s.station, arr: s.arr, dep: i < ts.length - 1 ? s.dep : '' })));
    if (tdays.problems.length) { toast('Time goes backwards', tdays.problems[0].station + ': ' + tdays.problems[0].text + '. A time after midnight is fine (it counts as the next day); this one is only a little earlier, so it looks like a typo.', true); return; }
    const ok = await ctx.onSave(T);
    if (ok !== false) m.close();
  }
}

// ---------------------------------------------------------------- distance chart
// Track km = metres of track actually laid in the route (what the sim drives and what autofill uses).
// Many routes are compressed, so the user can type the real railway km (chainage) for a few stations;
// the others are interpolated along the track and marked "≈".
async function openChart(pi, stops, title, start) {
  const set = new Map(stops.map((s) => [lc(s.name || s.station), s]));
  const stations = pi.stations;
  const st = stations.filter((s) => set.has(lc(s.name)));
  const key = pi.routeKey || 'route';
  const all = (await api.getSetting('realKm').catch(() => null)) || {};
  const anchors = Object.assign({}, all[key] || {});
  let mode = Object.keys(anchors).length >= 2 ? 'real' : 'track';
  const saveAnchors = () => { all[key] = anchors; api.setSetting('realKm', all); };

  // real km at any track distance, from anchor stations (linear between them, edge ratio outside)
  function realFn() {
    const pts = stations.filter((s) => anchors[lc(s.name)] != null).map((s) => [s.distance, anchors[lc(s.name)]]).sort((a, b) => a[0] - b[0]);
    if (pts.length < 2) return null;
    return (d) => {
      let i = 0; while (i < pts.length - 2 && d > pts[i + 1][0]) i++;
      const [d0, r0] = pts[i]; const [d1, r1] = pts[i + 1];
      return d1 === d0 ? r0 : r0 + (r1 - r0) * (d - d0) / (d1 - d0);
    };
  }

  const body = h('div', { class: 'col' });
  const m = modal({ title: 'Distance chart · ' + title, eyebrow: 'Path ' + km(pi.length || 0) + ' km of track', body });

  function render() {
    const R = realFn();
    if (mode === 'real' && !R) mode = 'track';
    const real = mode === 'real';
    // D(s) = distance in km along the chosen scale, measured from the first station on the path
    const base = stations.length ? stations[0].distance : 0;
    const r0 = R ? R(base) : 0;
    const D = (d) => real ? Math.abs(R(d) - r0) : (d - base) / 1000;
    const Lk = Math.max(0.001, ...stations.map((s) => D(s.distance)), real ? 0 : (pi.length - base) / 1000);
    const W0 = Math.max((body.clientWidth || Math.min(window.innerWidth * 0.94, 1240) - 60) - 4, st.length * 60 + 160);
    const pad = 70;
    const x = (d) => pad + D(d) / Lk * (W0 - 2 * pad);
    const isAnchor = (s) => anchors[lc(s.name)] != null;
    const rowsEnd = []; const lab = [];
    st.forEach((s) => {
      const w = s.name.length * 7 + 14; const cx = x(s.distance);
      const left = Math.max(4, Math.min(W0 - w - 4, cx - w / 2));
      let r = 0; while (rowsEnd[r] != null && left < rowsEnd[r] + 8) r++;
      rowsEnd[r] = left + w; lab.push({ s, left, w, r, cx });
    });
    const nRows = Math.max(1, rowsEnd.length);
    const y = 70 + nRows * 22; const H = y + 120;
    const step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((q) => Lk / q <= 14) || 500;
    const fmt = (v) => v.toFixed(v < 10 ? 1 : 0);
    let svg = `<svg width="${W0}" height="${H}" viewBox="0 0 ${W0} ${H}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="rlg" x1="0" x2="1"><stop offset="0" stop-color="#059669"/><stop offset=".6" stop-color="#34d399"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>`;
    for (let k = 0; k * step <= Lk + 1e-9; k++) {
      const xx = pad + k * step / Lk * (W0 - 2 * pad);
      svg += `<line class="grid" x1="${xx}" x2="${xx}" y1="${y - 6}" y2="${H - 40}"/><g class="tick"><text x="${xx}" y="${H - 20}" text-anchor="middle">${k * step} km</text></g>`;
    }
    svg += `<line class="axis" x1="${pad}" x2="${W0 - pad}" y1="${y}" y2="${y}" stroke-width="2"/>`;
    if (st.length >= 2) svg += `<line class="lineA draw" x1="${x(st[0].distance)}" x2="${x(st[st.length - 1].distance)}" y1="${y}" y2="${y}"/>`;
    for (let i = 1; i < st.length; i++) {
      const a = x(st[i - 1].distance); const b = x(st[i].distance); const gap = Math.abs(D(st[i].distance) - D(st[i - 1].distance));
      const yb = y + 24;
      svg += `<path class="bracket" d="M${a + 3} ${yb - 6} V${yb} H${b - 3} V${yb - 6}"/>`;
      if (Math.abs(b - a) > 30) svg += `<text class="gap-lbl" x="${(a + b) / 2}" y="${yb + 16}" text-anchor="middle">${fmt(gap)}</text>`;
    }
    stations.forEach((s) => { if (!set.has(lc(s.name))) svg += `<circle class="s-dot" cx="${x(s.distance)}" cy="${y}" r="3.5"><title>${esc(s.name)} · ${fmt(D(s.distance))} km</title></circle>`; });
    lab.forEach((l, i) => {
      const ly = y - 22 - l.r * 22;
      svg += `<line x1="${l.cx}" x2="${l.cx}" y1="${y - 8}" y2="${ly + 5}" stroke="rgba(52,211,153,.35)" stroke-width="1"/>`;
      svg += `<rect x="${l.left}" y="${ly - 12}" width="${l.w}" height="18" rx="9" fill="rgba(6,11,28,.92)" stroke="rgba(52,211,153,.35)"/>`;
      svg += `<text class="s-lbl stop" x="${l.left + l.w / 2}" y="${ly + 1}" text-anchor="middle">${esc(l.s.name)}</text>`;
      svg += `<circle class="s-stop" cx="${l.cx}" cy="${y}" r="7"><title>${esc(l.s.name)} · ${fmt(D(l.s.distance))} km</title><animate attributeName="r" from="0" to="7" dur=".6s" begin="${(0.4 + i * 0.05).toFixed(2)}s" fill="freeze"/></circle>`;
    });
    svg += '</svg>';

    const tb = h('tbody');
    const cd = trainDays(start, st.map((s, i) => { const t = set.get(lc(s.name)) || {}; return { station: s.name, arr: i ? t.arr : '', dep: i < st.length - 1 ? t.dep : '' }; })).days;
    st.forEach((s, i) => {
      const t = set.get(lc(s.name)) || {};
      const fromO = Math.abs(D(s.distance) - D(st[0].distance));
      const fromP = i ? Math.abs(D(s.distance) - D(st[i - 1].distance)) : null;
      const approx = real && !isAnchor(s) ? '≈ ' : '';
      const inp = h('input', { class: 'input mono', style: 'width:96px;padding:4px 8px', placeholder: R ? (R(s.distance)).toFixed(1) : 'real km', value: anchors[lc(s.name)] != null ? String(anchors[lc(s.name)]) : '' });
      inp.addEventListener('change', () => {
        const v = inp.value.trim();
        if (v === '') delete anchors[lc(s.name)];
        else if (/^\d+(\.\d+)?$/.test(v)) anchors[lc(s.name)] = parseFloat(v);
        else { toast('Not a number', 'Real km must be a number, e.g. 412 or 412.5', true); inp.value = ''; return; }
        saveAnchors();
        if (Object.keys(anchors).length >= 2 && mode === 'track') mode = 'real';
        render();
      });
      tb.append(h('tr', null, h('td', { class: 'mono dim' }, String(i + 1)), h('td', null, h('span', { class: 'node-dot' }), h('span', { class: 'stn-name' }, s.name)),
        h('td', { class: 'km' }, approx + fmt(fromO)), h('td', { class: 'km', style: 'color:var(--cyan)' }, fromP == null ? '—' : approx + fmt(fromP)),
        h('td', { class: 'km dim' }, km(s.distance - st[0].distance)),
        h('td', null, inp),
        h('td', { class: 'km' }, s.platformLength != null ? s.platformLength.toFixed(0) + ' m' : '—'),
        h('td', { class: 'mono nowrap', style: 'color:var(--cyan)' }, i ? (t.arr || '—') : '—', i && t.arr ? dayBadge(cd[i].a) : null), h('td', { class: 'mono nowrap', style: 'color:var(--em-3)' }, i < st.length - 1 ? (t.dep || '—') : '—', i < st.length - 1 && t.dep ? dayBadge(cd[i].d) : null)));
    });
    const total = st.length >= 2 ? Math.abs(D(st[st.length - 1].distance) - D(st[0].distance)) : 0;
    const trackTotal = st.length >= 2 ? (st[st.length - 1].distance - st[0].distance) / 1000 : 0;
    const seg = h('div', { class: 'seg' },
      h('button', { class: mode === 'track' ? 'on' : '', onclick: () => { mode = 'track'; render(); } }, 'Track km (in-game)'),
      h('button', { class: mode === 'real' ? 'on' : '', disabled: !R, title: R ? '' : 'Type the real km of at least two stations in the table first', onclick: () => { mode = 'real'; render(); } }, 'Real km'));
    const scale = R && trackTotal > 0 ? (Math.abs(R(st[st.length - 1].distance) - R(st[0].distance)) / trackTotal) : null;
    const note = real
      ? `Real railway km from your entries (${Object.keys(anchors).length} stations typed, the rest interpolated along the track, marked ≈). This route is built at about 1 : ${scale.toFixed(1)} of real length.`
      : 'Track km = length of track actually laid in this route, measured from the .tdb. It is exact for the sim (autofill uses it), but compressed routes are shorter than the real line. Type real km for two or more stations in the "Real km" column to see real distances.';
    body.replaceChildren(
      h('div', { class: 'row', style: 'gap:12px;align-items:center' }, seg, h('span', { class: 'spacer' }),
        Object.keys(anchors).length ? h('button', { class: 'btn ghost small', onclick: () => { for (const k of Object.keys(anchors)) delete anchors[k]; saveAnchors(); mode = 'track'; render(); } }, icon('trash'), 'Clear real km') : null),
      h('div', { class: 'stats' }, statCard((real ? '≈ ' : '') + fmt(total), 'km', real ? 'Origin → destination (real)' : 'Origin → destination (track)'), statCard(st.length, '', 'Stoppages'), statCard(stations.length, '', 'Stations on path'), statCard(st.length > 1 ? fmt(total / (st.length - 1)) : '—', 'km', 'Average between stops')),
      h('div', { class: 'chart-wrap scroll chart', html: svg }),
      h('div', { class: 'note' }, note),
      st.length ? h('div', { class: 'table-wrap scroll', style: 'max-height:300px' }, h('table', { class: 'tt' }, h('thead', null, h('tr', null, h('th', null, '#'), h('th', null, 'Stoppage'), h('th', null, real ? 'Real km from origin' : 'Km from origin'), h('th', null, real ? 'Real km from previous' : 'Km from previous'), h('th', null, 'Track km'), h('th', null, 'Real km (type)'), h('th', null, 'Platform'), h('th', null, 'Arrival'), h('th', null, 'Departure'))), tb))
        : h('div', { class: 'empty' }, 'No stoppages selected yet.'));
  }
  render();
  return m;
}

// ---------------------------------------------------------------- boot
// ---------------------------------------------------------------- updates
async function checkUpdates(quiet) {
  const btn = $('#updBtn');
  try {
    if (!quiet) btn.textContent = 'Checking…';
    const u = await api.checkUpdate();
    if (!u.newer) { btn.textContent = 'Updates'; btn.classList.remove('has'); if (!quiet) toast('You have the latest version', 'ORTS Timetable Studio ' + u.current); return; }
    btn.textContent = 'Update ' + u.latest; btn.classList.add('has');
    if (quiet) { toast('Update available', 'ORTS Timetable Studio ' + u.latest + ' is out. Click the Update button at the top.'); return; }
    const status = h('div', { class: 'note' }, u.asset ? 'Setup: ' + u.asset.name + (u.asset.size ? ' (' + (u.asset.size / 1048576).toFixed(1) + ' MB)' : '') : 'No setup file on the release; open the release page.');
    const body = h('div', { class: 'col' }, h('div', null, 'You have ', h('b', null, u.current), ', the latest is ', h('b', null, u.latest), '.'), h('pre', { class: 'note', style: 'white-space:pre-wrap;max-height:40vh;overflow:auto' }, u.notes || ''), status);
    const m = modal({ title: 'Update to ' + u.latest, eyebrow: 'Updates', body, narrow: true, foot: [
      h('button', { class: 'btn ghost', onclick: () => api.openExternal(u.page) }, 'Release page'), h('span', { class: 'spacer' }),
      h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Later'),
      u.asset ? h('button', { class: 'btn primary', onclick: async () => { status.textContent = 'Downloading… the Studio closes and the setup starts when done. Save your work first.'; try { await api.installUpdate(u.asset.url, u.asset.name); } catch (e) { status.textContent = 'Download failed: ' + e.message; } } }, icon('save'), 'Download and install') : null] });
  } catch (e) {
    btn.textContent = 'Updates';
    if (!quiet) toast('Could not check for updates', e.message + ' (are you online?)', true);
  }
}
$('#updBtn').addEventListener('click', () => checkUpdates(false));

async function boot() {
  try {
    S.info = await api.appInfo();
    S.roots = await api.roots();
    S.classes = await E('classes', {});
    S.routes = S.roots.length ? await E('routes', { roots: S.roots }) : [];
  } catch (e) { report('boot', e); }
  renderHub();
  if (!S.info.test) setTimeout(() => checkUpdates(true), 4000);
  // Opened from ORTS INDIA (Tools → Timetable Editor) or with a timetable file: go straight there
  try {
    const st = S.info.test ? null : await api.startup();
    if (st && (st.file || st.routeDir)) {
      const norm = (p) => lc(String(p || '').replace(/\//g, '\\').replace(/\\+$/, ''));
      const target = st.file ? norm(st.file) : norm(st.routeDir);
      const route = S.routes.find((r) => (st.file ? target.startsWith(norm(r.dir) + '\\') : target === norm(r.dir)));
      if (route && st.file) {
        const scan = await E('scanRoute', { routeDir: route.dir, root: route.root });
        openMatrix(route, scan, st.file);
      } else if (route) renderOpen(route);
      else toast('Route not in your content folders', (st.file || st.routeDir) + ' — add its content folder on the start screen.', true);
    }
  } catch (e) { report('startup', e); }
}
window.addEventListener('error', (e) => api.logError('window', (e.error && e.error.stack) || e.message));
window.addEventListener('unhandledrejection', (e) => api.logError('promise', (e.reason && e.reason.stack) || String(e.reason)));

// ---------------------------------------------------------------- test tour (--shots)
window.__startTour = async (o) => {
  const rep = { steps: [], errors: [] };
  const shot = async (n) => { await sleep(2200); await api.shot(n); rep.steps.push(n); };
  const waitFor = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 30000)) { const v = fn(); if (v) return v; await sleep(150); } throw new Error('timeout'); };
  try {
    await waitFor(() => $('.hub-cards'));
    await shot('01-hub');
    const route = S.routes.find((r) => lc(r.folder) === lc(o.route || 'Del'));
    startWizard('new');
    W.route = route;
    W.scan = await E('scanRoute', { routeDir: route.dir, root: route.root });
    renderWizard();
    await shot('02-route');
    W.step = 1; renderWizard();
    await ensureConsists();
    const p = W.scan.paths.find((x) => lc(x.id) === lc(o.path || '26570'));
    W.path = p; W.pathInfo = await E('pathInfo', { routeDir: route.dir, root: route.root, patFile: p.file });
    W.stations = W.pathInfo.stations.map((s) => ({ ...s, sel: false, arr: '', dep: '' }));
    W.consist = consistById(o.consist || 'VandeBharat BSB') || S.consists[0];
    renderWizard();
    await shot('03-path-consist');
    W.step = 2; renderWizard();
    $$('.btn.primary', $('#wiz-body'))[0].click();
    await shot('04-stoppages');
    $$('.btn', $('#wiz-body')).find((b) => b.textContent.includes('Distance chart')).click();
    await shot('05-chart');
    { const ins = $$('.modal input.input'); ins[0].value = '0'; ins[0].dispatchEvent(new Event('change')); }
    { const ins = $$('.modal input.input'); const last = ins[ins.length - 1]; last.value = '787'; last.dispatchEvent(new Event('change')); }
    await shot('05b-chart-real');
    $$('.modal .btn').find((b) => b.textContent.includes('Clear real km')).click();
    modals.slice().forEach((c) => c());
    W.step = 3; W.klass = 'vandebharat'; W.startTime = '05:00'; renderWizard();
    $$('.btn.primary', $('#wiz-body')).find((b) => b.textContent.includes('Autofill')).click();
    await waitFor(() => W.auto);
    await shot('06-autofill');
    W.step = 4; W.fileName = 'zz TTS selftest'; renderWizard();
    await shot('07-save');
    $('#wiz-next').click();
    await waitFor(() => $('table.matrix') && $('.page-head h1') && $('.page-head h1').textContent === 'zz TTS selftest');
    await shot('08-matrix');
    $('table.matrix thead th:nth-child(2)').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await waitFor(() => $('.modal'));
    await sleep(1500);
    await shot('09-editor');
    modals.slice().forEach((c) => c());
    $$('.btn.primary').find((b) => b.textContent.includes('Add New Train')).click();
    await sleep(300);
    W.path = p; W.pathInfo = await E('pathInfo', { routeDir: route.dir, root: route.root, patFile: p.file });
    W.stations = W.pathInfo.stations.map((s, i, a) => ({ ...s, sel: i === 0 || i === a.length - 1 || i % 4 === 0, arr: '', dep: '' }));
    W.consist = S.consists.find((c) => c.length > 0) || S.consists[0];
    W.step = 2; W.klass = 'express'; W.startTime = '23:40'; renderWizard();
    const sel = W.stations.filter((s) => s.sel);
    const res = await runAutofill(sel, { klass: 'express', startTime: '23:40', leadMin: 5, routeLimit: W.pathInfo.routeLimit, trainMax: 0, trainLength: W.consist.length, events: W.pathInfo.events });
    res.rows.forEach((r, i) => { sel[i].arr = r.arr || ''; sel[i].dep = r.dep || ''; });
    W.step = 3; renderWizard();
    await shot('10-add-preview');
    $('#wiz-next').click();
    await waitFor(() => $('table.matrix') && $$('table.matrix thead th').length >= 3);
    await shot('11-matrix-two-trains');
    $$('.btn').find((b) => b.textContent.includes('Export')).click();
    await waitFor(() => $('.modal .klass') && !$('.modal .note').textContent.includes('Reading'));
    await shot('12-export');
    for (const k of ['PDF', 'Picture', 'Excel']) {
      $$('.modal .klass').find((c) => c.querySelector('.kn').textContent.trim() === k).click();
      await waitFor(() => /Saved|failed/.test($('.modal .note').textContent), 60000);
      rep.steps.push('export ' + k + ': ' + $('.modal .note').textContent);
    }
    modals.slice().forEach((c) => c());
    $$('.btn').find((b) => b.textContent.includes('Run in ORTS INDIA')).click();
    await waitFor(() => $('.modal select'));
    await sleep(600);
    await shot('13-launch');
    modals.slice().forEach((c) => c());
    $('table.matrix thead th:nth-child(3)').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await waitFor(() => $('.modal .daybox'));
    await sleep(1800);
    await shot('14-editor-midnight');
    { const mb = $('.modal .modal-body'); if (mb) mb.scrollTop = 520; }
    await shot('15-editor-stops');
    modals.slice().forEach((c) => c());
    rep.file = (await E('timetables', { routeDir: route.dir })).find((t) => t.name === 'zz TTS selftest');
  } catch (e) { rep.errors.push(String(e && e.stack || e)); }
  await api.tourDone(rep);
};

boot();
