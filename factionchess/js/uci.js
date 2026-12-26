// A UCI client. The game only ever talks to an engine through this class, so any UCI engine
// that runs in a Web Worker, or sits behind a WebSocket, can be the opponent. See engines.json.
export class UciEngine {
  constructor(def) {
    this.def = def; this.lines = []; this.name = def.name;
    this.ready = new Promise((ok, no) => {
      const timer = setTimeout(() => no(new Error(def.name + ' did not answer')), def.timeout || 20000), fail = e => { clearTimeout(timer); no(new Error(def.name + ': ' + (e?.message || 'could not start'))); };
      const recv = t => String(t).split('\n').forEach(l => this.recv(l.trim()));
      if (/^wss?:/.test(def.url)) { const s = this.sock = new WebSocket(def.url); s.onmessage = e => recv(e.data); s.onerror = fail; s.onclose = () => this.dead?.(new Error('connection closed')); this.post = m => s.send(m); s.onopen = () => this.post('uci'); }
      else { const w = this.worker = new Worker(new URL(def.url, document.baseURI), def.module ? { type: 'module' } : undefined); w.onmessage = e => recv(e.data?.data ?? e.data); w.onerror = e => { fail(e); this.dead?.(new Error('engine crashed')); }; this.post = m => w.postMessage(m); this.post('uci'); }
      this.expect(/^uciok/).then(() => { for (const [k, v] of Object.entries(def.options || {})) this.post(`setoption name ${k} value ${v}`); return this.sync(); }).then(() => { clearTimeout(timer); ok(this); });
    });
  }
  recv(l) { const m = /^id name (.+)/.exec(l); if (m) this.reported = m[1]; if (/^info .*score/.test(l)) this.info = l; this.waits = (this.waits || []).filter(w => { if (!w.re.test(l)) return true; w.ok(l); return false; }); }
  expect(re) { return new Promise(ok => (this.waits ||= []).push({ re, ok })); }
  sync() { const p = this.expect(/^readyok/); this.post('isready'); return p; }
  async newGame() { await this.ready; this.post('ucinewgame'); await this.sync(); }
  // moves: UCI strings from the starting position. level: { skill, ms, depth, elo }
  async best(moves, level) {
    await this.ready; const gone = new Promise((_, no) => this.dead = no);
    if (level.skill !== undefined) this.post(`setoption name Skill Level value ${level.skill}`);
    await this.sync(); const p = this.expect(/^bestmove/);
    this.post('position startpos' + (moves.length ? ' moves ' + moves.join(' ') : ''));
    this.post(`go movetime ${level.ms}` + (level.depth ? ` depth ${level.depth}` : ''));
    const l = await Promise.race([p, gone]); return l.split(/\s+/)[1];
  }
  stop() { this.post?.('stop'); }
  quit() { try { this.post('quit'); } catch { } this.worker?.terminate(); this.sock?.close(); }
}
