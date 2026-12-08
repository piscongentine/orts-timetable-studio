'use strict';
// Consist (.con) reader: units, total length (from each .eng/.wag Size), max speed.
const fs = require('fs');
const path = require('path');
const { readText, Reader, metres } = require('./stf');

const unitCache = new Map(); // file -> { mtime, length, maxSpeed, mass }

function speedToMps(v) {
  if (v == null) return NaN;
  const m = /^(-?[\d.eE+-]+)\s*([a-zA-Z/]*)$/.exec(String(v).trim());
  if (!m) return parseFloat(v);
  const x = parseFloat(m[1]); const u = m[2].toLowerCase();
  if (u === 'kmh' || u === 'km/h' || u === 'kph') return x / 3.6;
  if (u === 'mph') return x * 0.44704;
  return x; // m/s
}

function readUnit(file) {
  let st;
  try { st = fs.statSync(file); } catch (e) { return null; }
  const c = unitCache.get(file);
  if (c && c.mtime === st.mtimeMs) return c;
  let text;
  try { text = readText(file); } catch (e) { return null; }
  // Size is inside the Wagon block; the first Size ( ) in the file is the one Open Rails uses
  const size = /\bSize\s*\(\s*([^\s()]+)\s+([^\s()]+)\s+([^\s()]+)/i.exec(text);
  const length = size ? metres(size[3]) : NaN;
  const vmax = /\bMaxVelocity\s*\(\s*([^\s()]+)/i.exec(text);
  const mass = /\bMass\s*\(\s*([^\s()]+)/i.exec(text);
  const info = { mtime: st.mtimeMs, length, maxSpeed: vmax ? speedToMps(vmax[1]) : NaN, mass: mass ? parseFloat(mass[1]) : NaN };
  unitCache.set(file, info);
  return info;
}

function findFile(trainsetDir, folder, name, ext) {
  const dir = path.join(trainsetDir, folder);
  const f = path.join(dir, name + ext);
  if (fs.existsSync(f)) return f;
  try {
    const want = (name + ext).toLowerCase();
    for (const e of fs.readdirSync(dir)) if (e.toLowerCase() === want) return path.join(dir, e);
  } catch (e) { /* missing folder */ }
  return null;
}

function readConsist(file, trainsDir) {
  const r = new Reader(readText(file));
  const con = { file, id: path.basename(file, path.extname(file)), name: null, units: [], maxSpeed: NaN };
  const unit = (kind) => {
    const u = { kind, name: null, folder: null, flip: false };
    r.children((n) => {
      if (n === 'enginedata' || n === 'wagondata') { u.name = r.str(); u.folder = r.str(); r.skipBlock(); return true; }
      if (n === 'flip') { u.flip = true; r.skipBlock(); return true; }
      return false;
    });
    con.units.push(u);
  };
  const cfg = () => r.children((n) => {
    if (n === 'name') { con.name = r.str(); r.skipBlock(); return true; }
    if (n === 'maxvelocity') { con.maxSpeed = parseFloat(r.str()); r.skipBlock(); return true; }
    if (n === 'engine') { unit('engine'); return true; }
    if (n === 'wagon') { unit('wagon'); return true; }
    return false;
  });
  for (;;) {
    const t = r.next(); if (t === null) break;
    if (r.peek() !== '(') continue;
    r.next();
    if (t.toLowerCase() === 'train') r.children((n) => { if (n === 'traincfg') { cfg(); return true; } return false; });
    else r.skipBlock();
  }
  const trainset = path.join(trainsDir, 'TRAINSET');
  let length = 0; let missing = 0; let locoMax = Infinity;
  for (const u of con.units) {
    if (!u.name || !u.folder) { missing++; continue; }
    const f = findFile(trainset, u.folder, u.name, u.kind === 'engine' ? '.eng' : '.wag');
    const info = f ? readUnit(f) : null;
    u.found = !!info;
    if (!info || !(info.length > 0)) { missing++; continue; }
    u.length = info.length;
    length += info.length;
    if (u.kind === 'engine' && info.maxSpeed > 0) locoMax = Math.min(locoMax, info.maxSpeed);
  }
  con.length = Math.round(length * 10) / 10;
  con.missingUnits = missing;
  con.engines = con.units.filter((u) => u.kind === 'engine').length;
  con.wagons = con.units.length - con.engines;
  const speeds = [con.maxSpeed > 0 ? con.maxSpeed : Infinity, locoMax].filter((v) => isFinite(v));
  con.trainMaxSpeed = speeds.length ? Math.min(...speeds) : null;
  return con;
}

module.exports = { readConsist, readUnit };
