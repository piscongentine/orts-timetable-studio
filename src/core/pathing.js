'use strict';
// .pat reader and path -> track walk: which track nodes a path runs over, which stations it passes,
// platform lengths and the speed limits along it.
const { readText, Reader } = require('./stf');

function readPat(file) {
  const r = new Reader(readText(file));
  const pat = { pdps: [], nodes: [], name: null, start: null, end: null };
  const walk = () => r.children((name) => {
    switch (name) {
      case 'trackpdps':
        r.children((n2) => {
          if (n2 !== 'trackpdp') return false;
          const v = []; for (;;) { const t = r.next(); if (t === null || t === ')') break; v.push(t); }
          const tx = parseInt(v[0], 10); const tz = parseInt(v[1], 10);
          const x = parseFloat(v[2]); const y = parseFloat(v[3]); const z = parseFloat(v[4]);
          pat.pdps.push({ tx, tz, x, y, z, junction: v[5] === '2', broken: v[6] === '1', wx: tx * 2048 + x, wz: tz * 2048 + z });
          return true;
        });
        return true;
      case 'trackpath': walk(); return true;
      case 'trpathname': pat.name = r.str(); r.skipBlock(); return true;
      case 'trpathstart': pat.start = r.str(); r.skipBlock(); return true;
      case 'trpathend': pat.end = r.str(); r.skipBlock(); return true;
      case 'trpathnodes':
        r.next();
        r.children((n2) => {
          if (n2 !== 'trpathnode') return false;
          const flags = r.hex(); const next = r.next(); const sid = r.next(); const pdp = r.int();
          r.skipBlock();
          pat.nodes.push({ flags, next: parseInt(next, 10) >>> 0, siding: parseInt(sid, 10) >>> 0, pdp });
          return true;
        });
        return true;
      default: return false;
    }
  });
  for (;;) {
    const t = r.next();
    if (t === null) break;
    if (r.peek() !== '(') continue;
    r.next();
    if (t.toLowerCase() === 'trackpdps' || t.toLowerCase() === 'trackpath') {
      // re-enter as child of a virtual root
      r.i -= 0;
      if (t.toLowerCase() === 'trackpdps') {
        r.children((n2) => {
          if (n2 !== 'trackpdp') return false;
          const v = []; for (;;) { const u = r.next(); if (u === null || u === ')') break; v.push(u); }
          const tx = parseInt(v[0], 10); const tz = parseInt(v[1], 10);
          const x = parseFloat(v[2]); const y = parseFloat(v[3]); const z = parseFloat(v[4]);
          pat.pdps.push({ tx, tz, x, y, z, junction: v[5] === '2', broken: v[6] === '1', wx: tx * 2048 + x, wz: tz * 2048 + z });
          return true;
        });
      } else walk();
    } else r.skipBlock();
  }
  return pat;
}

// ---------- spatial index over vector sections and junctions ----------
function buildIndex(tdb) {
  if (tdb._index) return tdb._index;
  const cell = 256;
  const grid = new Map();
  const key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  const add = (x, z, v) => { const k = key(x, z); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(v); };
  for (const n of tdb.nodes) {
    if (!n) continue;
    if (n.type === 'vector') {
      for (let k = 0; k < n.sections.length; k++) {
        const s = n.sections[k];
        const e = segEnd(tdb, n, k);
        // add along the chord every cell/2 so long sections are found
        const L = Math.hypot(e.wx - s.wx, e.wz - s.wz); const steps = Math.max(1, Math.ceil(L / (cell / 2)));
        const seen = new Set();
        for (let q = 0; q <= steps; q++) {
          const x = s.wx + (e.wx - s.wx) * q / steps; const z = s.wz + (e.wz - s.wz) * q / steps;
          const kk = key(x, z); if (seen.has(kk)) continue; seen.add(kk);
          add(x, z, { node: n.id, k });
        }
      }
    } else if (n.wx != null) add(n.wx, n.wz, { node: n.id, k: -1 });
  }
  tdb._index = { grid, cell, key };
  return tdb._index;
}

function segEnd(tdb, n, k) {
  const nx = n.sections[k + 1];
  if (nx) return nx;
  const end = tdb.nodes[n.endNode];
  if (end && end.wx != null) return end;
  return n.sections[k];
}

function nearby(tdb, x, z, radius) {
  const idx = buildIndex(tdb);
  const out = [];
  const r = Math.ceil(radius / idx.cell);
  const cx = Math.floor(x / idx.cell); const cz = Math.floor(z / idx.cell);
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    const a = idx.grid.get((cx + i) + ',' + (cz + j)); if (a) for (const v of a) out.push(v);
  }
  return out;
}

// Locate a path point: junction / end node, or a position on a vector node
function locate(tdb, p) {
  let best = null;
  const cands = nearby(tdb, p.wx, p.wz, 60);
  if (p.junction) {
    for (const c of cands) {
      if (c.k !== -1) continue;
      const n = tdb.nodes[c.node];
      const d = Math.hypot(n.wx - p.wx, n.wz - p.wz);
      if (d < 4 && (!best || d < best.d)) best = { type: 'J', node: n.id, d };
    }
    if (best) return best;
  }
  for (const c of cands) {
    if (c.k === -1) continue;
    const n = tdb.nodes[c.node]; const s = n.sections[c.k]; const e = segEnd(tdb, n, c.k);
    const dx = e.wx - s.wx; const dz = e.wz - s.wz; const L2 = dx * dx + dz * dz;
    let t = L2 > 0 ? ((p.wx - s.wx) * dx + (p.wz - s.wz) * dz) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = s.wx + dx * t; const qz = s.wz + dz * t;
    const d = Math.hypot(p.wx - qx, p.wz - qz);
    if (!best || d < best.d) best = { type: 'V', node: n.id, off: s.off + t * s.len, d };
  }
  if (!p.junction) {
    // a non-junction point could still coincide with a junction (path start at junction)
    for (const c of cands) {
      if (c.k !== -1) continue;
      const n = tdb.nodes[c.node];
      const d = Math.hypot(n.wx - p.wx, n.wz - p.wz);
      if (d < 0.5 && (!best || d < best.d)) best = { type: 'J', node: n.id, d };
    }
  }
  return best && best.d < 30 ? best : null;
}

// Shortest walk between two located points. Returns [{node, from, to}] (vector parts, in travel order) or null
function walkBetween(tdb, a, b, maxCost) {
  const segs = [];
  if (a.type === 'V' && b.type === 'V' && a.node === b.node) {
    segs.push({ node: a.node, from: a.off, to: b.off });
    return segs;
  }
  // Dijkstra over junction/end nodes
  const dist = new Map(); const prev = new Map();
  const heap = [];
  const push = (id, d, via) => {
    if (d > maxCost) return;
    const cur = dist.get(id);
    if (cur !== undefined && cur <= d) return;
    dist.set(id, d); prev.set(id, via); heap.push([d, id]);
  };
  if (a.type === 'J') push(a.node, 0, null);
  else {
    const n = tdb.nodes[a.node];
    if (n.startNode >= 0) push(n.startNode, a.off, { seg: { node: n.id, from: a.off, to: 0 }, from: null });
    if (n.endNode >= 0) push(n.endNode, n.length - a.off, { seg: { node: n.id, from: a.off, to: n.length }, from: null });
  }
  const target = (jid) => {
    if (b.type === 'J') return jid === b.node ? { extra: 0, seg: null } : null;
    const m = tdb.nodes[b.node];
    if (m.startNode === jid) return { extra: b.off, seg: { node: m.id, from: 0, to: b.off } };
    if (m.endNode === jid) return { extra: m.length - b.off, seg: { node: m.id, from: m.length, to: b.off } };
    return null;
  };
  let bestEnd = null;
  let guard = 0;
  while (heap.length && guard++ < 20000) {
    let mi = 0; for (let q = 1; q < heap.length; q++) if (heap[q][0] < heap[mi][0]) mi = q;
    const [d, id] = heap[mi]; heap[mi] = heap[heap.length - 1]; heap.pop();
    if (d > dist.get(id)) continue;
    if (bestEnd && d >= bestEnd.cost) break;
    const t = target(id);
    if (t && (!bestEnd || d + t.extra < bestEnd.cost)) bestEnd = { cost: d + t.extra, at: id, seg: t.seg };
    const J = tdb.nodes[id];
    if (!J) continue;
    for (const pin of J.pins) {
      const v = tdb.nodes[pin.node];
      if (!v || v.type !== 'vector') continue;
      // which end of v is this junction?
      if (v.startNode === id && v.endNode >= 0) push(v.endNode, d + v.length, { seg: { node: v.id, from: 0, to: v.length }, from: id });
      if (v.endNode === id && v.startNode >= 0) push(v.startNode, d + v.length, { seg: { node: v.id, from: v.length, to: 0 }, from: id });
    }
  }
  if (!bestEnd) return null;
  const chain = [];
  if (bestEnd.seg) chain.push(bestEnd.seg);
  let cur = bestEnd.at;
  for (let g = 0; g < 100000; g++) {
    const via = prev.get(cur);
    if (!via) break;
    chain.push(via.seg);
    if (via.from === null) break;
    cur = via.from;
  }
  chain.reverse();
  return chain;
}

// Walk a whole path. Returns { segments:[{node,from,to,start}], length, problems:[] }
function walkPath(tdb, pat) {
  const problems = [];
  const order = [];
  if (!pat.nodes.length) return { segments: [], length: 0, problems: ['Path has no nodes'] };
  const seen = new Set();
  let i = 0;
  while (i !== 0xffffffff && i < pat.nodes.length && !seen.has(i)) {
    seen.add(i); order.push(pat.nodes[i]);
    i = pat.nodes[i].next;
  }
  const locs = [];
  for (const pn of order) {
    const p = pat.pdps[pn.pdp];
    if (!p) { problems.push('Path point ' + pn.pdp + ' missing'); continue; }
    const loc = locate(tdb, p);
    if (!loc) { problems.push('Path point ' + pn.pdp + ' is not on the track'); continue; }
    const last = locs[locs.length - 1];
    if (last && last.type === loc.type && last.node === loc.node && (loc.type === 'J' || Math.abs(last.off - loc.off) < 0.5)) continue;
    locs.push(loc);
  }
  const segments = [];
  let total = 0;
  for (let k = 0; k + 1 < locs.length; k++) {
    const a = locs[k]; const b = locs[k + 1];
    const straight = Math.hypot(posOf(tdb, a).wx - posOf(tdb, b).wx, posOf(tdb, a).wz - posOf(tdb, b).wz);
    const w = walkBetween(tdb, a, b, Math.max(4000, straight * 3 + 3000));
    if (!w) { problems.push('Could not follow the track between path points ' + k + ' and ' + (k + 1)); continue; }
    for (const s of w) {
      const L = Math.abs(s.to - s.from);
      if (L < 0.001) continue;
      const last = segments[segments.length - 1];
      if (last && last.node === s.node && Math.abs(last.to - s.from) < 0.01 && Math.sign(last.to - last.from) === Math.sign(s.to - s.from)) {
        last.to = s.to; total += L; continue;
      }
      segments.push({ node: s.node, from: s.from, to: s.to, start: total });
      total += L;
    }
  }
  return { segments, length: total, problems };
}

function posOf(tdb, loc) {
  const n = tdb.nodes[loc.node];
  if (loc.type === 'J') return { wx: n.wx, wz: n.wz };
  let s = n.sections[0];
  for (const q of n.sections) if (q.off <= loc.off) s = q;
  return { wx: s.wx, wz: s.wz };
}

// Heading (radians, MSTS AY) of the track at offset `off` on vector node n
function headingAt(n, off) {
  let s = n.sections[0];
  for (const q of n.sections) if (q.off <= off) s = q;
  return s ? s.ay : 0;
}

const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

// Distance along the walked path of an item on node `node` at node offset `off`; null if not on the path
function pathDistances(walk, node, off) {
  const out = [];
  for (const s of walk.segments) {
    if (s.node !== node) continue;
    const lo = Math.min(s.from, s.to) - 0.01; const hi = Math.max(s.from, s.to) + 0.01;
    if (off < lo || off > hi) continue;
    out.push(s.start + Math.abs(off - s.from));
  }
  return out;
}

// Stations along a walked path, in travel order
function stationsOnPath(tdb, walk) {
  const byStation = new Map();
  const seenItem = new Set();
  for (const s of walk.segments) {
    const n = tdb.nodes[s.node];
    for (const id of n.items) {
      const it = tdb.items[id];
      if (!it || it.kind !== 'platform' || seenItem.has(id)) continue;
      const ds = pathDistances(walk, s.node, it.sdata);
      if (!ds.length) continue;
      seenItem.add(id);
      const mate = tdb.items[it.linked];
      let len = null; let mateDist = null;
      if (mate) {
        if (mate.node === it.node) len = Math.abs(mate.sdata - it.sdata);
        else if (mate.wx != null && it.wx != null) len = Math.hypot(mate.wx - it.wx, mate.wz - it.wz);
        const md = pathDistances(walk, mate.node, mate.sdata);
        if (md.length) { mateDist = md[0]; seenItem.add(it.linked); }
      }
      const station = clean(it.station) || clean(it.name) || 'Platform ' + id;
      const d1 = ds[0];
      const near = mateDist == null ? d1 : Math.min(d1, mateDist);
      const far = mateDist == null ? d1 : Math.max(d1, mateDist);
      let st = byStation.get(station.toLowerCase());
      if (!st) byStation.set(station.toLowerCase(), st = { name: station, platforms: [], first: near, stopAt: far, minWait: it.minWait || 0 });
      st.platforms.push({ name: clean(it.name), length: len == null ? null : Math.round(len * 10) / 10, from: near, to: far });
      st.first = Math.min(st.first, near);
      st.stopAt = Math.max(st.stopAt, far);
      st.minWait = Math.max(st.minWait, it.minWait || 0);
    }
  }
  const list = [...byStation.values()];
  // A station visited twice (reversal) keeps its first visit; sort by first platform reached
  list.sort((a, b) => a.first - b.first);
  for (const st of list) {
    const lens = st.platforms.map((p) => p.length).filter((x) => x != null);
    st.platformLength = lens.length ? Math.max(...lens) : null;
    st.distance = st.stopAt;
  }
  return list;
}

function clean(s) { return s == null ? '' : String(s).trim(); }

// Speed limits along the path (metres from start -> limit m/s). Uses passenger limits, direction aware.
function speedProfile(tdb, walk, routeLimit) {
  const events = [];
  for (const s of walk.segments) {
    const n = tdb.nodes[s.node];
    const forward = s.to >= s.from;
    for (const id of n.items) {
      const it = tdb.items[id];
      if (!it || it.kind !== 'speedpost' || it.mile || it.warn) continue;
      if (!it.resume && !(it.pass || !it.freight)) continue;
      const lo = Math.min(s.from, s.to); const hi = Math.max(s.from, s.to);
      if (it.sdata < lo || it.sdata > hi) continue;
      const ay = headingAt(n, it.sdata);
      const appliesForward = Math.abs(wrap(ay + Math.PI / 2 + it.angle)) >= Math.PI / 2;
      if (appliesForward !== forward) continue;
      const at = s.start + Math.abs(it.sdata - s.from);
      let v = null;
      if (it.resume) v = routeLimit;
      else if (it.speed > 0) v = it.mph ? it.speed * 0.44704 : it.speed / 3.6;
      if (v) events.push({ at, v });
    }
  }
  events.sort((a, b) => a.at - b.at);
  return events;
}

module.exports = { readPat, walkPath, stationsOnPath, speedProfile, locate };
