'use strict';
// Track database (.tdb) + track sections (tsection.dat) reader.
// Keeps only what Timetable Studio needs: node graph, vector sections (positions + lengths),
// and track items (platforms, sidings, speed posts).
const fs = require('fs');
const path = require('path');
const { readText, Reader } = require('./stf');

// ---------- tsection.dat ----------
function readSections(files) {
  const sec = new Map(); // id -> length in metres
  for (const f of files) {
    if (!f || !fs.existsSync(f)) continue;
    let r;
    try { r = new Reader(readText(f)); } catch (e) { continue; }
    const readTrackSection = () => {
      // TrackSection ( id SectionSize ( gauge length ) [SectionCurve ( radius angle )] )
      // Route-local form: TrackSection ( SectionCurve ( isCurve ) id a b )
      //   isCurve 0: a = length; isCurve 1: a = angle (radians), b = radius
      let id = NaN; let len = 0; let curve = null; let routeForm = null; const bare = [];
      for (;;) {
        const t = r.next();
        if (t === null || t === ')') break;
        if (t === '(') { r.skipBlock(); continue; }
        const lower = t.toLowerCase();
        if (r.peek() === '(') {
          r.next();
          if (lower === 'sectionsize') { r.num(); len = r.num(); r.skipBlock(); }
          else if (lower === 'sectioncurve') {
            const vals = []; for (;;) { const u = r.next(); if (u === null || u === ')') break; vals.push(parseFloat(u)); }
            if (vals.length === 1) routeForm = vals[0]; else curve = { rad: vals[0], ang: vals[1] };
          }
          else r.skipBlock();
        } else bare.push(parseFloat(t));
      }
      if (routeForm !== null) {
        id = bare[0];
        len = routeForm === 1 ? Math.abs(bare[1] * bare[2]) : bare[1];
        curve = null;
      } else id = bare[0];
      if (!isNaN(id)) {
        const L = curve ? Math.abs(curve.rad * curve.ang * Math.PI / 180) : len;
        sec.set(id, L);
      }
    };
    const walk = () => {
      r.children((name) => {
        if (name === 'tracksections') { r.next(); /* count */ walkSections(); return true; }
        if (name === 'tracksection') { readTrackSection(); return true; }
        return false; // skip TrackShapes etc.
      });
    };
    const walkSections = () => {
      r.children((name) => {
        if (name === 'tracksection') { readTrackSection(); return true; }
        return false;
      });
    };
    try {
      for (;;) {
        const t = r.next();
        if (t === null) break;
        const lower = t.toLowerCase();
        if (r.peek() !== '(') continue;
        r.next();
        if (lower === 'tracksections') {
          // global: TrackSections ( count TrackSection ( ... ) ... )
          const p = r.peek();
          if (p !== null && p !== '(' && /^\d+$/.test(p)) r.next();
          walkSections();
        } else if (lower === 'tracksection') readTrackSection();
        else r.skipBlock();
      }
    } catch (e) { /* tolerate broken files */ }
    void walk;
  }
  return sec;
}

// ---------- .tdb ----------
function readTdb(file, sections, onProgress) {
  const r = new Reader(readText(file));
  const nodes = [];
  const items = [];
  let tick = 0;
  const progress = () => { if (onProgress && (++tick & 1023) === 0) onProgress(r.i / r.n); };

  const readUiD = () => { // UiD ( wfTX wfTZ wfUID 0 tileX tileZ X Y Z AX AY AZ )
    const v = []; for (;;) { const t = r.next(); if (t === null || t === ')') break; v.push(parseFloat(t)); }
    return { tx: v[4], tz: v[5], x: v[6], y: v[7], z: v[8] };
  };

  const readTrackNode = () => {
    progress();
    const id = r.int();
    const node = { id, type: '?', pins: [], inPins: 0, outPins: 0 };
    r.children((name) => {
      if (name === 'trvectornode') {
        node.type = 'vector'; node.sections = []; node.items = [];
        r.children((n2) => {
          if (n2 === 'trvectorsections') {
            const count = r.int();
            for (let k = 0; k < count; k++) {
              const sid = r.int(); r.int(); // section index, shape index
              r.next(); r.next(); r.next(); r.next(); r.next(); r.next(); // wf tile x z, uid, flag1, flag2, flags str
              const tx = r.int(); const tz = r.int();
              const x = r.num(); const y = r.num(); const z = r.num();
              r.num(); const ay = r.num(); r.num();
              node.sections.push({ sid, tx, tz, x, y, z, ay, len: sections.get(sid) });
            }
            r.skipBlock();
            return true;
          }
          if (n2 === 'tritemrefs') {
            r.int();
            r.children((n3) => { if (n3 === 'tritemref') { node.items.push(r.int()); r.skipBlock(); return true; } return false; });
            return true;
          }
          return false;
        });
        return true;
      }
      if (name === 'trjunctionnode') { node.type = 'junction'; r.skipBlock(); return true; }
      if (name === 'trendnode') { node.type = 'end'; r.skipBlock(); return true; }
      if (name === 'uid') { node.pos = readUiD(); return true; }
      if (name === 'trpins') {
        node.inPins = r.int(); node.outPins = r.int();
        r.children((n2) => { if (n2 === 'trpin') { node.pins.push({ node: r.int(), dir: r.int() }); r.skipBlock(); return true; } return false; });
        return true;
      }
      return false;
    });
    nodes[id] = node;
  };

  const readItem = (kind) => {
    progress();
    const it = { kind };
    r.children((name) => {
      switch (name) {
        case 'tritemid': it.id = r.int(); r.skipBlock(); return true;
        case 'tritemsdata': it.sdata = r.num(); r.skipBlock(); return true;
        case 'tritemrdata': it.x = r.num(); it.y = r.num(); it.z = r.num(); it.tx = r.int(); it.tz = r.int(); r.skipBlock(); return true;
        case 'platformtritemdata':
        case 'sidingtritemdata': r.next(); it.linked = r.int(); r.skipBlock(); return true;
        case 'platformname': it.name = r.str(); r.skipBlock(); return true;
        case 'sidingname': it.name = r.str(); r.skipBlock(); return true;
        case 'station': it.station = r.str(); r.skipBlock(); return true;
        case 'platformminwaitingtime': it.minWait = r.num(); r.skipBlock(); return true;
        case 'speedposttritemdata': {
          const vals = []; for (;;) { const t = r.next(); if (t === null || t === ')') break; vals.push(t); }
          const flags = parseInt(vals[0], 10) >>> 0;
          let warn = (flags & 1) !== 0; const limit = (flags & 2) !== 0;
          let resume = false; let mile = false;
          if (!warn && !limit) mile = true; else if (warn && limit) { warn = false; resume = true; }
          let pass = false; let freight = false;
          if (!mile) {
            if (flags & (1 << 5)) pass = true;
            if (flags & (1 << 6)) freight = true;
            if (flags & (1 << 7)) pass = freight = true;
          }
          const mph = !mile && (flags & (1 << 8)) !== 0;
          let k = 1; let speed = null;
          if (!resume) { speed = parseFloat(vals[k]); k++; }
          const showNumber = !mile && (flags & (1 << 4)) !== 0;
          if (showNumber) k++;
          const angle = parseFloat(vals[k]);
          Object.assign(it, { warn, limit, resume, mile, pass, freight, mph, speed, angle });
          return true;
        }
        default: return false;
      }
    });
    if (it.id != null) items[it.id] = it;
  };

  let routeName = null;
  for (;;) {
    const t = r.next();
    if (t === null) break;
    if (r.peek() !== '(') continue;
    r.next();
    const lower = t.toLowerCase();
    if (lower === 'trackdb') {
      r.children((name) => {
        if (name === 'tracknodes') {
          r.int();
          r.children((n2) => { if (n2 === 'tracknode') { readTrackNode(); return true; } return false; });
          return true;
        }
        if (name === 'tritemtable') {
          r.int();
          r.children((n2) => {
            if (n2 === 'platformitem') { readItem('platform'); return true; }
            if (n2 === 'sidingitem') { readItem('siding'); return true; }
            if (n2 === 'speedpostitem') { readItem('speedpost'); return true; }
            return false;
          });
          return true;
        }
        return false;
      });
    } else r.skipBlock();
  }

  // Lengths and cumulative offsets of vector sections. Missing section ids fall back to chord distance.
  const world = (tx, tz, x, z) => ({ X: tx * 2048 + x, Z: tz * 2048 + z });
  for (const n of nodes) {
    if (!n) continue;
    if (n.pos) { const w = world(n.pos.tx, n.pos.tz, n.pos.x, n.pos.z); n.wx = w.X; n.wz = w.Z; }
    if (n.type !== 'vector') continue;
    for (const s of n.sections) { const w = world(s.tx, s.tz, s.x, s.z); s.wx = w.X; s.wz = w.Z; }
    let off = 0;
    for (let k = 0; k < n.sections.length; k++) {
      const s = n.sections[k];
      s.off = off;
      let L = s.len;
      if (!(L > 0)) {
        const nx = n.sections[k + 1];
        L = nx ? Math.hypot(nx.wx - s.wx, nx.wz - s.wz) : 0;
      }
      s.len = L;
      off += L;
    }
    n.length = off;
    // ends: start = pins[0], end = pins[1]
    n.startNode = n.pins[0] ? n.pins[0].node : -1;
    n.endNode = n.pins[1] ? n.pins[1].node : -1;
  }
  for (const it of items) {
    if (!it) continue;
    if (it.tx != null) { const w = world(it.tx, it.tz, it.x, it.z); it.wx = w.X; it.wz = w.Z; }
  }
  // item -> node
  for (const n of nodes) {
    if (!n || n.type !== 'vector') continue;
    for (const id of n.items) if (items[id]) items[id].node = n.id;
  }
  return { nodes, items, routeName };
}

function sectionFiles(routeDir, contentRoot) {
  const files = [];
  const globalDirs = [];
  if (contentRoot) globalDirs.push(path.join(contentRoot, 'GLOBAL'));
  globalDirs.push(path.join(routeDir, '..', '..', 'GLOBAL'));
  for (const g of globalDirs) {
    const f = findCi(g, 'tsection.dat');
    if (f) { files.push(f); break; }
  }
  const local = findCi(routeDir, 'tsection.dat');
  if (local) files.push(local);
  // Open Rails extension folder
  const or = findCi(routeDir, 'OpenRails');
  if (or) { const f = findCi(or, 'tsection.dat'); if (f) files.push(f); }
  return files;
}

function findCi(dir, name) {
  try {
    const want = name.toLowerCase();
    for (const e of fs.readdirSync(dir)) if (e.toLowerCase() === want) return path.join(dir, e);
  } catch (e) { /* missing */ }
  return null;
}

module.exports = { readSections, readTdb, sectionFiles, findCi };
