'use strict';
// Worker thread: runs engine calls off the main thread and streams progress.
const { parentPort } = require('worker_threads');
const engine = require('../core/engine');

parentPort.on('message', (msg) => {
  const { id, op, args } = msg;
  const progress = (phase, pct, text) => parentPort.postMessage({ id, progress: { phase, pct, text } });
  try {
    let result;
    switch (op) {
      case 'routes': result = engine.routes(args.roots); break;
      case 'scanRoute': result = engine.scanRoute(args.routeDir, args.root, progress); break;
      case 'pathInfo': result = engine.pathInfo(args.routeDir, args.root, args.patFile); break;
      case 'consists': result = engine.consists(args.roots); break;
      case 'timetables': result = engine.listTimetables(args.routeDir); break;
      case 'loadTimetable': result = engine.loadTimetable(args.file); break;
      case 'saveTimetable': result = engine.saveTimetable(args); break;
      case 'autofill': result = engine.autofill(args.stops, args.opts); break;
      case 'classes': result = engine.CLASSES; break;
      case 'launch': result = engine.launchTimetable(args); break;
      case 'findOrts': result = engine.findRunActivity(args.dir); break;
      case 'xlsx': result = require('../core/xlsx').writeXlsx(args.file, args.sheets); break;
      default: throw new Error('Unknown operation ' + op);
    }
    parentPort.postMessage({ id, ok: true, result });
  } catch (e) {
    parentPort.postMessage({ id, ok: false, error: e && e.message ? e.message : String(e), stack: e && e.stack });
  }
});
