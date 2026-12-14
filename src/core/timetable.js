'use strict';
// Open Rails .timetable-or reader / writer. Keeps every cell it does not change, the separator,
// the encoding and the line endings, so files stay loadable by Open Rails and the old editor.
const fs = require('fs');
const { decode } = require('./stf');

const META = ['#comment', '#path', '#consist', '#start', '#note', '#dispose', '#direction', '#restartdelay', '#speed', '#speedmph', '#speedkph', '#briefing'];

class Timetable {
  constructor() {
    this.rows = [['', '#comment']];
    this.sep = ';';
    this.encoding = 'utf16le';
    this.bom = true;
    this.eol = '\r\n';
    this.file = null;
  }

  static parse(buf, file) {
    const tt = new Timetable();
    tt.file = file || null;
    if (buf[0] === 0xff && buf[1] === 0xfe) { tt.encoding = 'utf16le'; tt.bom = true; }
    else if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) { tt.encoding = 'utf8'; tt.bom = true; }
    else if (buf.length > 4 && buf[1] === 0 && buf[3] === 0) { tt.encoding = 'utf16le'; tt.bom = false; }
    else { tt.encoding = 'utf8'; tt.bom = false; }
    let text = decode(buf);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    tt.eol = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.split(/\r?\n/);
    if (lines.length && lines[lines.length - 1] === '') lines.pop();
    const first = lines[0] || '';
    const sep = first[0];
    if (!';,\t'.includes(sep || 'x')) throw new Error('This is not an Open Rails timetable: the first line must start with ; , or a tab.');
    tt.sep = sep;
    tt.rows = lines.map((l) => l.split(sep));
    return tt;
  }

  static load(file) { return Timetable.parse(fs.readFileSync(file), file); }

  toBuffer() {
    const width = Math.max(...this.rows.map((r) => r.length));
    // Pad ragged rows only up to their own length (keep original shape); new columns are padded when added
    void width;
    const text = this.rows.map((r) => r.join(this.sep)).join(this.eol) + this.eol;
    if (this.encoding === 'utf16le') {
      const body = Buffer.from(text, 'utf16le');
      return this.bom ? Buffer.concat([Buffer.from([0xff, 0xfe]), body]) : body;
    }
    const body = Buffer.from(text, 'utf8');
    return this.bom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]) : body;
  }

  save(file) {
    const target = file || this.file;
    const buf = this.toBuffer();
    const tmp = target + '.tmp-tts';
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, target);
    this.file = target;
  }

  // ---------- structure ----------
  cell(r, c) { const row = this.rows[r]; return row && row[c] != null ? row[c].trim() : ''; }
  setCell(r, c, v) {
    const row = this.rows[r];
    while (row.length <= c) row.push('');
    row[c] = v == null ? '' : String(v).split(this.sep).join(' ');
  }
  get width() { return Math.max(...this.rows.map((r) => r.length)); }

  rowType(r) {
    if (r === 0) return 'header';
    let d = this.cell(r, 0).toLowerCase();
    if (d.includes('/')) d = d.split('/')[0].trim();
    if (!d) return this.isStationRow(r - 1) || this.rowType(r - 1) === 'station-extra' ? 'station-extra' : 'blank';
    if (META.includes(d)) return d.slice(1);
    if (d[0] === '#') return 'invalid';
    return 'station';
  }
  isStationRow(r) { return r > 0 && this.rowType(r) === 'station'; }

  columnType(c) {
    if (c === 0) return 'station';
    const h = this.cell(0, c);
    if (!h) {
      const p = this.columnType(c - 1);
      return p === 'train' || p === 'train-extra' ? 'train-extra' : p === 'comment' ? 'comment' : 'station-extra';
    }
    if (h.toLowerCase() === '#comment') return 'comment';
    if (h[0] === '#') return 'invalid';
    return 'train';
  }

  findRow(type) { for (let r = 1; r < this.rows.length; r++) if (this.rowType(r) === type) return r; return -1; }

  stationRows() {
    const out = [];
    for (let r = 1; r < this.rows.length; r++) if (this.rowType(r) === 'station') out.push({ row: r, name: this.cell(r, 0) });
    return out;
  }

  trains() {
    const out = [];
    const w = this.width;
    const rowOf = (t) => this.findRow(t);
    const pr = rowOf('path'); const cr = rowOf('consist'); const sr = rowOf('start'); const nr = rowOf('note'); const dr = rowOf('dispose');
    const stations = this.stationRows();
    for (let c = 1; c < w; c++) {
      if (this.columnType(c) !== 'train') continue;
      const stops = [];
      for (const s of stations) {
        const v = this.cell(s.row, c);
        if (v) stops.push({ row: s.row, station: s.name, value: v, ...parseStop(v) });
      }
      out.push({
        col: c, name: this.cell(0, c),
        path: pr > 0 ? this.cell(pr, c) : '', consist: cr > 0 ? this.cell(cr, c) : '',
        start: sr > 0 ? this.cell(sr, c) : '', note: nr > 0 ? this.cell(nr, c) : '', dispose: dr > 0 ? this.cell(dr, c) : '',
        stops,
      });
    }
    return out;
  }

  // Ensure a meta row exists; returns its index
  ensureMetaRow(type) {
    let r = this.findRow(type);
    if (r > 0) return r;
    const row = ['#' + type];
    if (type === 'dispose') { this.rows.push(row); return this.rows.length - 1; }
    // path / consist / start / note: after the last existing meta row near the top
    let at = 1;
    for (let k = 1; k < this.rows.length; k++) {
      const t = this.rowType(k);
      if (t === 'station' || t === 'dispose') break;
      if (t !== 'blank' && t !== 'station-extra') at = k + 1;
    }
    const order = ['path', 'consist', 'start', 'note'];
    // keep #path before #consist before #start before #note
    for (let k = 1; k < at; k++) {
      const t = this.rowType(k);
      if (order.includes(t) && order.indexOf(t) > order.indexOf(type)) { at = k; break; }
    }
    this.rows.splice(at, 0, row);
    return at;
  }

  addTrain(name) {
    const c = this.width;
    for (const row of this.rows) while (row.length < c) row.push('');
    this.rows[0][c] = name;
    for (let r = 1; r < this.rows.length; r++) this.rows[r][c] = '';
    return c;
  }

  removeTrain(col) {
    // remove the train column and its continuation columns
    let end = col + 1;
    while (end < this.width && this.columnType(end) === 'train-extra') end++;
    for (const row of this.rows) if (row.length > col) row.splice(col, end - col);
  }

  // Find a station row by name (case-insensitive) or create one at a sensible place.
  // `before`/`after` are names of stations on the same train's path, used to place a new row.
  // `pathOrder`: every station of the train's path in travel order. A new row goes next to the nearest
  // station of that path that already has a row, on the correct side even when the file lists the line
  // in the opposite direction.
  ensureStationRow(name, pathOrder) {
    const want = name.trim().toLowerCase();
    for (const s of this.stationRows()) if (s.name.toLowerCase() === want) return s.row;
    const stations = this.stationRows();
    const rowOf = (n) => { const s = n && stations.find((x) => x.name.toLowerCase() === n.trim().toLowerCase()); return s ? s.row : -1; };
    let at;
    const order = pathOrder || [];
    const i = order.findIndex((n) => n.trim().toLowerCase() === want);
    if (i >= 0) {
      const known = order.map(rowOf).filter((r) => r > 0);
      const reversed = known.length >= 2 && known[known.length - 1] < known[0];
      for (let j = i - 1; j >= 0 && at == null; j--) { const r = rowOf(order[j]); if (r > 0) at = reversed ? r : r + 1; }
      for (let j = i + 1; j < order.length && at == null; j++) { const r = rowOf(order[j]); if (r > 0) at = reversed ? r + 1 : r; }
    }
    if (at != null) { /* placed by neighbours */ }
    else if (stations.length) at = stations[stations.length - 1].row + 1;
    else {
      const d = this.findRow('dispose');
      at = d > 0 ? d : this.rows.length;
    }
    const row = [name];
    this.rows.splice(at, 0, row);
    return at;
  }

  // Write a train's data. train = { col?, name, path, consist, start, note?, dispose?, stops:[{station, arr, dep, cell?}] }
  // Station cells of this train that are not in `stops` are cleared (only for this train's column).
  writeTrain(train) {
    let c = train.col;
    if (c == null || this.columnType(c) !== 'train') c = this.addTrain(train.name);
    this.rows[0][c] = train.name;
    const set = (type, v) => { if (v == null) return; const r = this.ensureMetaRow(type); this.setCell(r, c, v); };
    set('path', train.path);
    set('consist', train.consist);
    set('start', train.start);
    if (train.note != null) set('note', train.note);
    if (train.dispose != null && (train.dispose !== '' || this.findRow('dispose') > 0)) set('dispose', train.dispose);
    // 1. make sure every stop has a station row (new rows go next to their neighbours on this path)
    const names = train.stops.map((s) => s.station);
    const order = train.pathOrder && train.pathOrder.length ? train.pathOrder : names;
    names.forEach((n) => this.ensureStationRow(n, order.some((o) => o.trim().toLowerCase() === n.trim().toLowerCase()) ? order : names));
    // 2. write this train's column: stops get times, every other station cell of this train is cleared
    const want = new Map(train.stops.map((s) => [s.station.trim().toLowerCase(), s]));
    for (const s of this.stationRows()) {
      const stop = want.get(s.name.toLowerCase());
      if (stop) this.setCell(s.row, c, stop.cell != null ? stop.cell : formatStop(stop.arr, stop.dep));
      else if (this.cell(s.row, c)) this.setCell(s.row, c, '');
    }
    // pad every row up to the widest so columns line up in spreadsheets
    const w = this.width;
    for (const row of this.rows) while (row.length < w) row.push('');
    return c;
  }

  static create(opts) {
    const tt = new Timetable();
    // ORTS shows the first #comment row / first #comment column as the timetable's name in its menu
    tt.rows = [['', '#comment'], ['#comment', (opts && opts.title) || 'Made with ORTS Timetable Studio']];
    if (opts && opts.title) tt.rows.push(['#comment', (opts && opts.comment) || 'Made with ORTS Timetable Studio']);
    return tt;
  }

  // The name ORTS gives this timetable (TTDescription): first #comment row at the first #comment column,
  // else the file name. The player train is chosen as "<description>:<train name>".
  description(fileName) {
    const head = this.rows[0] || [];
    const col = head.findIndex((c, i) => i > 0 && String(c).trim().toLowerCase() === '#comment');
    const row = this.rows.findIndex((r, i) => i > 0 && String(r[0] || '').trim().toLowerCase() === '#comment');
    if (col > 0 && row > 0) return String(this.rows[row][col] || '');
    return fileName;
  }
}

// "07:50-07:55", "7:19", "08:25-end", "P08:10", "*", "x" ...
function parseStop(v) {
  const s = String(v).trim();
  if (!s || s === '-') return { kind: 'none' };
  const cmd = s.indexOf('$');
  const core = (cmd >= 0 ? s.slice(0, cmd) : s).trim();
  const m = /^(\d{1,2}:\d{2}(?::\d{2})?)\s*-\s*(\d{1,2}:\d{2}(?::\d{2})?)$/.exec(core);
  if (m) return { kind: 'stop', arr: norm(m[1]), dep: norm(m[2]), extra: cmd >= 0 ? s.slice(cmd) : '' };
  const one = /^(\d{1,2}:\d{2}(?::\d{2})?)/.exec(core);
  if (one && core.length === one[1].length) return { kind: 'stop', arr: norm(one[1]), dep: norm(one[1]), extra: cmd >= 0 ? s.slice(cmd) : '' };
  if (one) return { kind: 'stop', arr: norm(one[1]), dep: null, raw: true, extra: s.slice(one[1].length) };
  if (/^P/i.test(core)) return { kind: 'pass', arr: norm(core.slice(1)), dep: null };
  return { kind: 'other' };
}

function norm(t) {
  if (!t) return t;
  const p = t.split(':');
  return p.map((x, i) => (i === 0 ? x.padStart(2, '0') : x)).join(':');
}

function formatStop(arr, dep) {
  if (arr && dep && arr !== dep) return arr + '-' + dep;
  return arr || dep || '';
}

// "HH:MM" or "HH:MM:SS" (24 h, hours may run past 24 for next-day) -> seconds
function toSeconds(t) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(t || '').trim());
  if (!m) return null;
  const h = +m[1]; const mi = +m[2]; const s = m[3] ? +m[3] : 0;
  if (mi > 59 || s > 59 || h > 47) return null;
  return h * 3600 + mi * 60 + s;
}

function fromSeconds(sec, withSeconds) {
  sec = Math.round(sec);
  sec = ((sec % 86400) + 86400) % 86400;
  const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); const s = sec % 60;
  const p = (x) => String(x).padStart(2, '0');
  return withSeconds && s ? `${p(h)}:${p(m)}:${p(s)}` : `${p(h)}:${p(m)}`;
}

module.exports = { Timetable, parseStop, formatStop, toSeconds, fromSeconds };
