'use strict';
// Minimal, fast reader for MSTS / Open Rails text files (.tdb, .pat, .con, .eng, .wag, tsection.dat).
// Files are UTF-16 LE (with BOM) or UTF-8 / ANSI. Tokens: "(" ")" words, numbers and quoted strings.
const fs = require('fs');

function readText(file) {
  const buf = fs.readFileSync(file);
  return decode(buf);
}

function decode(buf) {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le', 2);
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const sw = Buffer.from(buf.subarray(2));
    sw.swap16();
    return sw.toString('utf16le');
  }
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.toString('utf8', 3);
  // UTF-16 LE without BOM: every second byte zero in the first characters
  if (buf.length > 8 && buf[1] === 0 && buf[3] === 0 && buf[5] === 0) return buf.toString('utf16le');
  return buf.toString('latin1');
}

// Tokenizer with a cursor. Comments ("comment ( ... )" blocks and "//" lines) are skipped by callers where needed.
class Reader {
  constructor(text) {
    this.s = text;
    this.i = 0;
    this.n = text.length;
    // Skip the SIMISA@@@... header line if present
    if (text.startsWith('SIMISA')) {
      const nl = text.indexOf('\n');
      this.i = nl < 0 ? this.n : nl + 1;
    }
  }
  // Returns next token or null at end
  next() {
    const s = this.s; let i = this.i; const n = this.n;
    for (;;) {
      while (i < n) {
        const c = s.charCodeAt(i);
        if (c === 32 || c === 9 || c === 10 || c === 13 || c === 0xfeff) i++; else break;
      }
      if (i >= n) { this.i = i; return null; }
      if (s.charCodeAt(i) === 47 && s.charCodeAt(i + 1) === 47) { // // comment line
        const nl = s.indexOf('\n', i); i = nl < 0 ? n : nl + 1; continue;
      }
      break;
    }
    const c = s.charCodeAt(i);
    if (c === 40) { this.i = i + 1; return '('; }
    if (c === 41) { this.i = i + 1; return ')'; }
    if (c === 34) { // quoted string, may continue with + "..."
      let out = '';
      for (;;) {
        let j = i + 1; let part = '';
        while (j < n) {
          const d = s.charCodeAt(j);
          if (d === 92 && j + 1 < n) { // escape
            const e = s[j + 1];
            part += e === 'n' ? '\n' : e === 't' ? '\t' : e;
            j += 2; continue;
          }
          if (d === 34) break;
          part += s[j]; j++;
        }
        out += part; i = j + 1;
        // concatenation: "a" + "b"
        let k = i; while (k < n && /\s/.test(s[k])) k++;
        if (s[k] === '+') { k++; while (k < n && /\s/.test(s[k])) k++; if (s[k] === '"') { i = k; continue; } }
        break;
      }
      this.i = i; this.lastQuoted = true; return out;
    }
    let j = i;
    while (j < n) {
      const d = s.charCodeAt(j);
      if (d === 32 || d === 9 || d === 10 || d === 13 || d === 40 || d === 41) break;
      j++;
    }
    this.i = j; this.lastQuoted = false;
    return s.substring(i, j);
  }
  peek() { const save = this.i; const t = this.next(); this.i = save; return t; }
  // Skip the rest of a block whose "(" has already been read
  skipBlock() {
    let depth = 1;
    while (depth > 0) {
      const t = this.next();
      if (t === null) return;
      if (t === '(') depth++; else if (t === ')') depth--;
    }
  }
  // Expect "(" next; returns false otherwise
  open() { const t = this.next(); return t === '('; }
  num() { const t = this.next(); return parseFloat(t); }
  int() { const t = this.next(); return parseInt(t, 10); }
  hex() { const t = this.next(); return parseInt(t, 16); }
  str() { return this.next(); }
  // Iterate named children of current block until ")"; cb(name) must consume the child's block (after its "(")
  children(cb) {
    for (;;) {
      const t = this.next();
      if (t === null || t === ')') return;
      if (t === '(') { this.skipBlock(); continue; }
      const p = this.peek();
      if (p === '(') {
        this.next();
        const lower = t.toLowerCase();
        if (lower === 'comment' || lower === 'skip') { this.skipBlock(); continue; }
        if (cb(lower, t) === false) this.skipBlock();
      }
      // bare value inside block: ignore
    }
  }
}

// Parse a value with units ("22.5m", "75ft", "3.2") into metres
function metres(v) {
  if (v == null) return NaN;
  const m = /^(-?[\d.eE+-]+)\s*([a-zA-Z]*)$/.exec(String(v).trim());
  if (!m) return parseFloat(v);
  const x = parseFloat(m[1]); const u = m[2].toLowerCase();
  if (!u || u === 'm') return x;
  if (u === 'cm') return x / 100;
  if (u === 'mm') return x / 1000;
  if (u === 'km') return x * 1000;
  if (u === 'ft') return x * 0.3048;
  if (u === 'in') return x * 0.0254;
  if (u === 'in/2') return x * 0.0127;
  if (u === 'mi') return x * 1609.344;
  return x;
}

module.exports = { readText, decode, Reader, metres };
