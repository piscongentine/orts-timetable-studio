'use strict';
// "Small Brain": physics-based timing. Runs the train over the path in 25 m steps with the line speed
// limits, class acceleration / braking, then adds class recovery margin and station dwell.
const { toSeconds, fromSeconds } = require('./timetable');

const CLASSES = {
  vandebharat: { label: 'Vande Bharat', accel: 0.85, brake: 0.9, cap: 160, use: 0.97, margin: 0.03, dwell: { minor: 1, mid: 2, major: 2 }, terminalReady: 5 },
  rajdhani: { label: 'Rajdhani', accel: 0.45, brake: 0.6, cap: 130, use: 0.95, margin: 0.05, dwell: { minor: 2, mid: 2, major: 5 }, terminalReady: 10 },
  superfast: { label: 'Superfast (SF)', accel: 0.35, brake: 0.5, cap: 130, use: 0.9, margin: 0.08, dwell: { minor: 2, mid: 3, major: 5 }, terminalReady: 10 },
  express: { label: 'Express', accel: 0.28, brake: 0.45, cap: 110, use: 0.85, margin: 0.12, dwell: { minor: 2, mid: 5, major: 10 }, terminalReady: 15 },
};

function stationSize(st) {
  const n = (st.name || '').toLowerCase();
  const plats = st.platformCount || (st.platforms ? st.platforms.length : 1);
  if (/\b(central|terminus|cantt|junction|jn\.?|jct)\b/.test(n) && plats >= 3) return 'major';
  if (plats >= 5) return 'major';
  if (/\b(junction|jn\.?|jct|road)\b/.test(n) || plats >= 3) return 'mid';
  return 'minor';
}

// limit at distance d (m/s), from sorted events [{at, v}]
function limitFn(events, routeLimit) {
  return (d) => {
    let v = routeLimit;
    for (const e of events) { if (e.at <= d) v = e.v; else break; }
    return v;
  };
}

// Run time (s) from d0 to d1 standing start / stop
function runTime(d0, d1, opt) {
  const step = 25;
  const L = Math.abs(d1 - d0);
  if (L < 1) return 0;
  const n = Math.max(2, Math.ceil(L / step) + 1);
  const dx = L / (n - 1);
  const vmax = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const d = d0 + (i * dx) * Math.sign(d1 - d0 || 1);
    // limit ahead of the train front applies to the whole train length behind it: take the lowest over the train length
    let v = opt.limit(d);
    if (opt.trainLength > 0) {
      for (let back = step; back < opt.trainLength; back += step) v = Math.min(v, opt.limit(d - back * Math.sign(d1 - d0 || 1)));
    }
    vmax[i] = Math.min(v * opt.use, opt.cap);
  }
  const v = new Float64Array(n);
  v[0] = 0;
  for (let i = 1; i < n; i++) {
    // acceleration falls with speed (traction power limit)
    const a = opt.accel / (1 + v[i - 1] / 30);
    v[i] = Math.min(vmax[i], Math.sqrt(v[i - 1] * v[i - 1] + 2 * a * dx));
  }
  v[n - 1] = 0;
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * opt.brake * dx));
  let t = 0;
  for (let i = 1; i < n; i++) {
    const avg = (v[i] + v[i - 1]) / 2;
    t += dx / Math.max(avg, 0.5);
  }
  return t + 20; // creep in to the stop / starting reaction
}

// stops: [{name, distance, platformCount, dwellMin?}] in path order (only selected stoppages)
// opts: { klass, startTime "HH:MM[:SS]", leadMin, routeLimit m/s, trainMax m/s, trainLength m, events, withSeconds }
function autofill(stops, opts) {
  const k = CLASSES[opts.klass] || CLASSES.express;
  const start = toSeconds(opts.startTime);
  if (start == null) throw new Error('Start time must be HH:MM or HH:MM:SS (24-hour clock)');
  const limit = limitFn(opts.events || [], opts.routeLimit || 30);
  const cap = Math.min(k.cap / 3.6, opts.trainMax > 0 ? opts.trainMax : Infinity);
  const run = { limit, use: k.use, cap, accel: k.accel, brake: k.brake, trainLength: opts.trainLength || 0 };
  const lead = (opts.leadMin != null ? opts.leadMin : 0) * 60;
  const out = [];
  let t = start + lead;
  let total = 0;
  for (let i = 0; i < stops.length; i++) {
    const s = stops[i];
    if (i === 0) {
      // origin: the train is on the platform at #start and leaves after the lead time
      out.push({ name: s.name, arr: lead > 0 ? start : null, dep: t, dwell: lead });
      continue;
    }
    const rt = runTime(stops[i - 1].distance, s.distance, run);
    const withMargin = rt * (1 + k.margin);
    total += withMargin;
    let arr = t + withMargin;
    arr = Math.ceil(arr / 60) * 60; // public times are whole minutes
    const last = i === stops.length - 1;
    const size = stationSize(s);
    let dwell = s.dwellMin != null ? s.dwellMin * 60 : k.dwell[size] * 60;
    if (s.minWait > 0) dwell = Math.max(dwell, Math.min(s.minWait, k.dwell.major * 60));
    const dep = last ? null : arr + dwell;
    out.push({ name: s.name, arr, dep, dwell: last ? 0 : dwell, run: withMargin, size });
    t = last ? arr : dep;
  }
  const fmt = (x) => (x == null ? null : fromSeconds(x, !!opts.withSeconds));
  return {
    klass: k.label,
    start: fmt(start),
    rows: out.map((r) => ({ name: r.name, arr: fmt(r.arr), dep: fmt(r.dep), dwellMin: Math.round(r.dwell / 60), runMin: r.run ? Math.round(r.run / 60) : 0, size: r.size })),
    runningMinutes: Math.round(total / 60),
    journeyMinutes: Math.round(((out.length ? (out[out.length - 1].arr || out[out.length - 1].dep) : start) - start) / 60),
  };
}

module.exports = { autofill, CLASSES, stationSize, runTime };
