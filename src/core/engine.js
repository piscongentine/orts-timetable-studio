'use strict';
// Engine: all file work for the app. Runs inside a worker thread (see worker.js) so the window never freezes,
// and keeps the parsed track database of the current route in memory.
const fs = require('fs');
const path = require('path');
const { readText, Reader } = require('./stf');
const { readSections, readTdb, sectionFiles, findCi } = require('./tdb');
const P = require('./pathing');
const { readConsist } = require('./consist');
const { Timetable, toSeconds, parseStop } = require('./timetable');
const { autofill, CLASSES } = require('./autofill');

const routeCache = new Map(); // dir -> { mtime, tdb, sections, speedLimit, stationPlatforms }
const consistCache = new Map(); // file -> { mtime, info }

function listDirs(dir) { try { return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch (e) { return []; } }

function readTrk(routeDir) {
  let trk = null;
  try { trk = fs.readdirSync(routeDir).find((f) => /\.trk$/i.test(f)); } catch (e) { return null; }
  if (!trk) return null;
  const info = { file: path.join(routeDir, trk), name: null, id: null, speedLimit: null, fileName: null };
  try {
    const t = readText(info.file);
    const g = (re) => { const m = re.exec(t); return m ? m[1] : null; };
    info.name = g(/\bName\s*\(\s*"([^"]*)"/i) || g(/\bName\s*\(\s*([^\s)]+)/i);
    info.id = g(/\bRouteID\s*\(\s*"?([^")]+?)"?\s*\)/i);
    info.fileName = g(/\bFileName\s*\(\s*"?([^")]+?)"?\s*\)/i);
    const sl = g(/\bSpeedLimit\s*\(\s*([^\s)]+)/i);
    info.speedLimit = sl ? parseFloat(sl) : null;
  } catch (e) { /* unreadable trk */ }
  return info;
}

function routes(roots) {
  const out = [];
  const seen = new Set();
  for (const root of roots) {
    const rd = findCi(root, 'ROUTES');
    if (!rd) continue;
    for (const name of listDirs(rd)) {
      const dir = path.join(rd, name);
      const key = dir.toLowerCase();
      if (seen.has(key)) continue;
      const trk = readTrk(dir);
      if (!trk) continue;
      seen.add(key);
      out.push({ folder: name, dir, root, title: trk.name || name, id: trk.id || name });
    }
  }
  out.sort((a, b) => a.title.localeCompare(b.title));
  return out;
}

function tdbFile(routeDir, trk) {
  const base = trk && trk.fileName ? trk.fileName : null;
  if (base) { const f = findCi(routeDir, base + '.tdb'); if (f) return f; }
  try { const f = fs.readdirSync(routeDir).find((x) => /\.tdb$/i.test(x)); if (f) return path.join(routeDir, f); } catch (e) { /* none */ }
  return null;
}

function activitiesDir(routeDir, create) {
  let act = findCi(routeDir, 'ACTIVITIES');
  let created = false;
  if (!act) {
    if (!create) return { dir: null, created };
    act = path.join(routeDir, 'ACTIVITIES'); fs.mkdirSync(act); created = true;
  }
  let or = findCi(act, 'OpenRails');
  if (!or) {
    if (!create) return { dir: null, created };
    or = path.join(act, 'OpenRails'); fs.mkdirSync(or); created = true;
  }
  return { dir: or, created };
}

function loadRoute(routeDir, root, progress) {
  const trk = readTrk(routeDir);
  const file = tdbFile(routeDir, trk);
  if (!file) throw new Error('No track database (.tdb) in ' + routeDir);
  const st = fs.statSync(file);
  const c = routeCache.get(routeDir.toLowerCase());
  if (c && c.mtime === st.mtimeMs) { progress && progress('tdb', 1, 'Track database already loaded'); return c; }
  progress && progress('sections', 0.05, 'Reading track sections');
  const sections = readSections(sectionFiles(routeDir, root));
  progress && progress('tdb', 0.1, 'Reading ' + path.basename(file) + ' (' + (st.size / 1048576).toFixed(1) + ' MB)');
  const tdb = readTdb(file, sections, (f) => progress && progress('tdb', 0.1 + f * 0.75, 'Reading track database'));
  progress && progress('index', 0.88, 'Indexing stations and platforms');
  const stationPlatforms = new Map();
  for (const it of tdb.items) {
    if (!it || it.kind !== 'platform') continue;
    const name = ((it.station || '').trim() || (it.name || '').trim()).toLowerCase();
    let s = stationPlatforms.get(name); if (!s) stationPlatforms.set(name, s = new Set());
    s.add((it.name || '').trim().toLowerCase() + '#' + Math.min(it.id, it.linked != null ? it.linked : it.id));
  }
  const entry = { mtime: st.mtimeMs, tdb, tdbFile: file, speedLimit: trk && trk.speedLimit > 0 ? trk.speedLimit : 33.3, stationPlatforms, trk };
  routeCache.clear(); // keep one route in memory (Imperial alone is ~200 MB)
  routeCache.set(routeDir.toLowerCase(), entry);
  return entry;
}

function listPaths(routeDir) {
  const pd = findCi(routeDir, 'PATHS');
  if (!pd) return [];
  const out = [];
  for (const f of fs.readdirSync(pd)) {
    if (!/\.pat$/i.test(f)) continue;
    const file = path.join(pd, f);
    const id = f.replace(/\.pat$/i, '');
    let name = null; let start = null; let end = null;
    try {
      const t = readText(file);
      const g = (re) => { const m = re.exec(t); return m ? m[1] : null; };
      name = g(/TrPathName\s*\(\s*"([^"]*)"/i); start = g(/TrPathStart\s*\(\s*"([^"]*)"/i); end = g(/TrPathEnd\s*\(\s*"([^"]*)"/i);
    } catch (e) { /* unreadable */ }
    out.push({ id, file, name: name || id, start: start || '', end: end || '' });
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  return out;
}

function listTimetables(routeDir) {
  const { dir } = activitiesDir(routeDir, false);
  if (!dir) return [];
  const out = [];
  for (const f of fs.readdirSync(dir)) {
    if (!/\.timetable[-_]or$/i.test(f)) continue;
    const file = path.join(dir, f);
    let trains = 0; let error = null;
    try { trains = Timetable.load(file).trains().length; } catch (e) { error = e.message; }
    const st = fs.statSync(file);
    out.push({ file, name: f.replace(/\.timetable[-_]or$/i, ''), trains, modified: st.mtimeMs, error });
  }
  out.sort((a, b) => b.modified - a.modified);
  return out;
}

function scanRoute(routeDir, root, progress) {
  progress && progress('start', 0.02, 'Opening route');
  const r = loadRoute(routeDir, root, progress);
  progress && progress('folder', 0.92, 'Checking ACTIVITIES\\OpenRails');
  const act = activitiesDir(routeDir, true);
  progress && progress('paths', 0.96, 'Listing train paths');
  const paths = listPaths(routeDir);
  const nodes = r.tdb.nodes.filter(Boolean);
  const stats = {
    trackNodes: nodes.length,
    platforms: r.tdb.items.filter((i) => i && i.kind === 'platform').length / 2,
    stations: r.stationPlatforms.size,
    speedPosts: r.tdb.items.filter((i) => i && i.kind === 'speedpost' && !i.mile).length,
  };
  progress && progress('done', 1, 'Route ready');
  return {
    routeDir, title: (r.trk && r.trk.name) || path.basename(routeDir), tdbFile: r.tdbFile,
    speedLimitKmh: Math.round(r.speedLimit * 3.6), openRailsDir: act.dir, createdFolder: act.created,
    paths, timetables: listTimetables(routeDir), stats,
  };
}

function pathInfo(routeDir, root, patFile) {
  const r = loadRoute(routeDir, root);
  const pat = P.readPat(patFile);
  const walk = P.walkPath(r.tdb, pat);
  const stations = P.stationsOnPath(r.tdb, walk).map((s) => ({
    name: s.name, distance: Math.round(s.distance), platformLength: s.platformLength,
    platforms: s.platforms.length, platformCount: (r.stationPlatforms.get(s.name.toLowerCase()) || new Set()).size || s.platforms.length,
    minWait: s.minWait || 0,
  }));
  const events = P.speedProfile(r.tdb, walk, r.speedLimit);
  return {
    id: path.basename(patFile).replace(/\.pat$/i, ''), routeKey: path.basename(routeDir).toLowerCase(), name: pat.name, start: pat.start, end: pat.end,
    length: Math.round(walk.length), stations, events, routeLimit: r.speedLimit, problems: walk.problems,
  };
}

function trainsDirs(roots) {
  const out = [];
  for (const root of roots) { const t = findCi(root, 'TRAINS'); if (t) out.push(t); }
  return out;
}

function consists(roots) {
  const out = [];
  for (const td of trainsDirs(roots)) {
    const cd = findCi(td, 'CONSISTS');
    if (!cd) continue;
    for (const f of fs.readdirSync(cd)) {
      if (!/\.con$/i.test(f)) continue;
      const file = path.join(cd, f);
      let info;
      try {
        const st = fs.statSync(file);
        const c = consistCache.get(file);
        if (c && c.mtime === st.mtimeMs) info = c.info;
        else {
          const con = readConsist(file, td);
          info = { id: con.id, file, name: con.name || con.id, length: con.length, units: con.units.length, engines: con.engines, wagons: con.wagons, missing: con.missingUnits, maxKmh: con.trainMaxSpeed ? Math.round(con.trainMaxSpeed * 3.6) : null };
          consistCache.set(file, { mtime: st.mtimeMs, info });
        }
      } catch (e) {
        info = { id: f.replace(/\.con$/i, ''), file, name: f, length: null, units: 0, error: e.message };
      }
      out.push(info);
    }
  }
  out.sort((a, b) => a.id.localeCompare(b.id));
  return out;
}

function loadTimetable(file) {
  const tt = Timetable.load(file);
  const name = path.basename(file).replace(/\.timetable[-_]or$/i, '');
  return { file, name, description: tt.description(name), rows: tt.rows, sep: tt.sep, encoding: tt.encoding, trains: tt.trains(), stations: tt.stationRows() };
}

function backupDir() {
  const base = process.env.LOCALAPPDATA || require('os').homedir();
  const d = path.join(base, 'ORTS Timetable Studio', 'Backups');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

// req: { file?, routeDir, newName?, trains:[train], removeCols?:[], comment? }
function saveTimetable(req) {
  let tt; let file = req.file;
  if (file && fs.existsSync(file)) {
    tt = Timetable.load(file);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(file, path.join(backupDir(), path.basename(file) + '.' + stamp + '.bak'));
  } else {
    const { dir } = activitiesDir(req.routeDir, true);
    const safe = String(req.newName || 'New timetable').replace(/[\\/:*?"<>|]/g, '_').trim() || 'New timetable';
    file = path.join(dir, safe + '.timetable-or');
    if (fs.existsSync(file) && !req.overwrite) throw new Error('A timetable called "' + safe + '" already exists in ACTIVITIES\\OpenRails. Pick another name.');
    tt = Timetable.create({ title: safe, comment: req.comment });
  }
  // Writes first (they never move columns; new trains are appended), removals last (right to left)
  for (const t of req.trains) {
    for (const s of t.stops || []) {
      if (s.cell == null) {
        if (s.arr && toSeconds(s.arr) == null) throw new Error(t.name + ' at ' + s.station + ': arrival "' + s.arr + '" is not a 24-hour time');
        if (s.dep && toSeconds(s.dep) == null) throw new Error(t.name + ' at ' + s.station + ': departure "' + s.dep + '" is not a 24-hour time');
      }
    }
    if (t.start && toSeconds(String(t.start).split(/\s|\$/)[0]) == null && !/\$/.test(t.start)) throw new Error(t.name + ': start time "' + t.start + '" is not a 24-hour time');
    const back = timeline(t.start, t.stops || []).problems[0];
    if (back) throw new Error(t.name + ' at ' + back.station + ': ' + back.text);
    tt.writeTrain(t);
  }
  const remove = (req.removeCols || []).slice().sort((a, b) => b - a);
  for (const c of remove) tt.removeTrain(c);
  tt.save(file);
  return loadTimetable(file);
}

// ---- midnight: a train's times only move forward. A time that is more than 12 h "earlier" than the one
// before it is the next day (23:55 start, 00:45 stop = +1 day), which is how ORTS reads plain HH:MM too.
// A time a little earlier (10:20 then 10:05) is a typing mistake.
// stops: [{station, arr, dep}] in running order; returns per stop {arrDay, depDay, arrAbs, depAbs} + problems
function timeline(start, stops) {
  const out = []; const problems = [];
  let prev = null; let day = 0;
  const step = (t, station, what) => {
    const s = toSeconds(t);
    if (s == null) return { abs: null, day: null };
    if (prev == null) { prev = s; return { abs: s, day: 0 }; }
    let abs = day * 86400 + s;
    if (abs < prev) {
      if (prev - abs > 12 * 3600) { day += 1; abs += 86400; } else problems.push({ station, text: what + ' ' + t + ' is earlier than the time before it (' + fromSecondsLocal(prev) + ')' });
    }
    prev = Math.max(prev, abs);
    return { abs, day };
  };
  const st = start && toSeconds(String(start).split(/\s|\$/)[0]) != null ? String(start).split(/\s|\$/)[0] : null;
  if (st) step(st, '#start', 'start');
  for (const s0 of stops) {
    const s = s0.cell != null && s0.arr == null && s0.dep == null ? { station: s0.station, ...parseStop(s0.cell) } : s0;
    const a = s.arr ? step(s.arr, s.station, 'arrival') : { abs: null, day: null };
    const d = s.dep && s.dep !== s.arr ? step(s.dep, s.station, 'departure') : a;
    out.push({ arrDay: a.day, depDay: d.day, arrAbs: a.abs, depAbs: d.abs });
  }
  return { stops: out, problems, days: day };
}
function fromSecondsLocal(abs) { const s = ((abs % 86400) + 86400) % 86400; const p = (x) => String(x).padStart(2, '0'); return p(Math.floor(s / 3600)) + ':' + p(Math.floor((s % 3600) / 60)); }

// shift every time of a train by minutes (wraps through midnight; commands like $next kept)
function shiftTime(t, min) {
  if (!t) return t;
  const m = /^(\d{1,2}:\d{2}(?::\d{2})?)(.*)$/.exec(String(t).trim());
  if (!m) return t;
  const s = toSeconds(m[1]);
  if (s == null) return t;
  const n = (((s + Math.round(min * 60)) % 86400) + 86400) % 86400;
  const p = (x) => String(x).padStart(2, '0');
  const hasSec = m[1].split(':').length === 3;
  return p(Math.floor(n / 3600)) + ':' + p(Math.floor((n % 3600) / 60)) + (hasSec ? ':' + p(n % 60) : '') + m[2];
}

// ---- launch ORTS INDIA (or any Open Rails) straight into a timetable
function findRunActivity(dir) {
  const cands = [dir, 'C:\\OR\\ORTS INDIA', path.join(process.env.ProgramFiles || 'C:\\Program Files', 'ORTS INDIA')].filter(Boolean);
  for (const d of cands) { const f = path.join(d, 'RunActivity.exe'); if (fs.existsSync(f)) return f; }
  return null;
}
function launchTimetable({ ortsDir, file, train, day, season, weather }) {
  const exe = findRunActivity(ortsDir);
  if (!exe) throw new Error('RunActivity.exe was not found. Pick your ORTS INDIA folder.');
  const tt = Timetable.load(file);
  const name = path.basename(file).replace(/\.timetable[-_]or$/i, '');
  const desc = tt.description(name);
  if (desc.includes(':') || String(train).includes(':')) throw new Error('Open Rails cannot start a train whose timetable or train name contains ":"');
  const args = ['-start', '-timetable', file, desc + ':' + train, String(day | 0), String(season | 0), String(weather | 0)];
  const { spawn } = require('child_process');
  const p = spawn(exe, args, { cwd: path.dirname(exe), detached: true, stdio: 'ignore', windowsHide: false });
  p.unref();
  return { exe, args };
}

module.exports = { routes, scanRoute, pathInfo, consists, listTimetables, loadTimetable, saveTimetable, autofill, CLASSES, activitiesDir, listPaths, timeline, shiftTime, launchTimetable, findRunActivity };
