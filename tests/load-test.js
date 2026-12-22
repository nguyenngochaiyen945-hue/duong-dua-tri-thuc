// Kiểm thử tải: 1 giáo viên + N học sinh mô phỏng chơi trọn các vòng đua qua HTTP và Socket.IO thật.
// Mỗi học sinh mô phỏng chạy vật lý nhân vật thật (cùng mô-đun với trình duyệt) bằng chế độ tự động điều khiển,
// gửi vị trí lên máy chủ, trả lời câu hỏi, giẫm ô cầu, nhặt vàng, dùng vật phẩm, rơi và hồi sinh.
// Chỉ dùng cho kiểm thử – các phòng chơi thực tế không bao giờ có học sinh ảo.
// Cách dùng: node tests/load-test.js [URL] [số học sinh]   (mặc định http://localhost:3000, 45)
// Biến môi trường: ROUNDS=hammer,bridge  PER_ROUND=2  RUN_SECONDS=40
'use strict';
const { io } = require('socket.io-client');
const C = require('../public/js/shared/course.mjs');

const BASE = process.argv[2] || process.env.TEST_URL || 'http://localhost:3000';
const N = +(process.argv[3] || process.env.PLAYERS || 45);
const ROUNDS = (process.env.ROUNDS || 'hammer,bridge,balls,maze,tower').split(',');
const PER_ROUND = +(process.env.PER_ROUND || 2);
const AGENT = process.env.HTTPS_AGENT ? require(process.env.HTTPS_AGENT) : null; // tác tử proxy (nếu cần)
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const lat = { answer: [], join: [], pos: [] };
const stats = { answers: 0, rejected: 0, errors: [], reconnects: 0, phases: {}, dupBlocked: 0, snaps: {}, falls: 0, tiles: 0, picks: 0, items: 0, arrivals: 0, finished: 0, events: 0, posMsgs: 0 };

let cookie = '';
async function http(path, opts = {}) {
  const r = await fetch(BASE + path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json', cookie }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.arrayBuffer();
  if (!r.ok) throw new Error(`${path}: ${data.error || r.status}`);
  return { data, ct };
}
const emit = (s, ev, arg) => new Promise((res) => { const to = setTimeout(() => res({ error: 'timeout' }), 15000); s.emit(ev, arg, (x) => { clearTimeout(to); res(x); }); });

function randomAnswer(q) {
  switch (q.type) {
    case 'single': case 'media': return pick(q.options).id;
    case 'multiple': return q.options.filter(() => Math.random() < 0.5).map(o => o.id).concat(q.options[0].id).filter((v, i, a) => a.indexOf(v) === i);
    case 'truefalse': return Math.random() < 0.5;
    case 'tfgroup': return q.statements.map(() => Math.random() < 0.5);
    case 'short': return Math.random() < 0.6 ? '96' : 'không biết';
    case 'fill': return Array(q.blankCount).fill(0).map(() => pick(['Hà Nội', 'Hồ Chí Minh', 'abc']));
    case 'match': { const rights = q.rights.map(x => x.id).sort(() => Math.random() - 0.5); return Object.fromEntries(q.lefts.map((l, i) => [l.id, rights[i]])); }
    case 'dragdrop': return Object.fromEntries(q.items.map(it => [it.id, Math.floor(Math.random() * q.categories.length)]));
    case 'order': return q.items.map(i => i.id).sort(() => Math.random() - 0.5);
    case 'hotspot': return { x: Math.random() * 100, y: Math.random() * 100 };
    case 'essay': return 'Em sẽ nhặt rác và tiết kiệm điện ở lớp học.';
  }
  return null;
}

// ---------- một học sinh mô phỏng ----------
class Bot {
  constructor(i, code) {
    this.i = i; this.code = code; this.offset = 0; this.phase = null; this.self = null; this.course = null; this.seedKey = '';
    this.ch = null; this.mem = {}; this.events = []; this.broken = new Set(); this.safe = new Set(); this.taken = new Set();
    this.lastSend = 0; this.maxZ = 0; this.cp = 0; this.respawning = false; this.answeredQ = -1; this.others = 0;
    this.s = io(BASE, { transports: ['websocket'], reconnectionDelay: 300, ...(AGENT ? { agent: AGENT } : {}) });
    const s = this.s;
    s.on('phase', ph => { this.offset = ph.serverNow - Date.now(); this.phase = ph; this.onPhase(ph); });
    s.on('self', x => { this.self = x; });
    s.on('snap', p => { if (process.env.DEBUG && p.reason !== 'station') console.log('snap', p.reason, this.i, this.phase?.phase, this.ch && [this.ch.x, this.ch.y, this.ch.z].map(v => v.toFixed(1)).join(','), '->', [p.x, p.y, p.z].map(v => v.toFixed(1)).join(',')); if (this.ch) { Object.assign(this.ch, C.newChar(p.x, p.y, p.z)); this.mem = {}; } stats.snaps[p.reason] = (stats.snaps[p.reason] || 0) + 1; });
    s.on('tiles', d => { (d.broken || []).forEach(id => this.broken.add(id)); (d.safe || []).forEach(id => this.safe.add(id)); });
    s.on('picked', d => this.taken.add(d.id));
    s.on('event', e => { this.events.push(e); });
    s.on('arrived', d => { stats.arrivals++; if (d.last) stats.finished++; });
    s.on('pos', d => { stats.posMsgs++; this.others = d.l.length; const lag = Date.now() + this.offset - d.t; if (lag >= 0 && Math.random() < 0.02) lat.pos.push(lag); });
    s.on('kicked', d => stats.errors.push('bị mời ra: ' + d.reason));
  }
  now() { return Date.now() + this.offset; }
  onPhase(ph) {
    const r = ph.round;
    if (r && `${r.roundIdx}:${r.seed}` !== this.seedKey) {
      this.seedKey = `${r.roundIdx}:${r.seed}`;
      this.course = C.buildCourse(r.type, r.stations, r.seed);
      this.broken = new Set(r.broken); this.safe = new Set(r.safe); this.taken = new Set(r.taken); this.events = r.events.slice(); this.cp = 0; this.maxZ = 0;
      const sp = C.spawnPoint(this.course, 0, (this.self?.slot ?? this.i) % 66); this.ch = C.newChar(sp.x, sp.y, sp.z); this.mem = {};
    }
    if (ph.phase === 'question' && ph.qIndex !== this.answeredQ) this.answer(ph);
  }
  async answer(ph) {
    this.answeredQ = ph.qIndex;
    const q = ph.question;
    if (JSON.stringify(q).match(/"correct"|"accepted"|"regions"/)) stats.errors.push('LỘ ĐÁP ÁN trong câu hỏi gửi học sinh!');
    await sleep(800 + Math.random() * 2500);
    const t = Date.now(); const r = await emit(this.s, 'player:answer', { qIndex: ph.qIndex, answer: randomAnswer(q) });
    lat.answer.push(Date.now() - t);
    if (r.error) stats.rejected++; else stats.answers++;
    if (this.i < 3 && !r.error) { const dup = await emit(this.s, 'player:answer', { qIndex: ph.qIndex, answer: randomAnswer(q) }); if (dup.error) stats.dupBlocked++; else stats.errors.push('Gửi đáp án 2 lần được chấp nhận!'); }
  }
  ctx() {
    const t = this.now(); const self = this.self || {};
    const open = new Set();
    for (const [k, at] of Object.entries(self.gates || {})) if (t >= at) open.add(+k);
    for (let i = 0; i < (this.phase?.station ?? 0); i++) open.add(i);
    if (this.phase?.phase === 'round_end') this.course.stations.forEach(s => open.add(s.index));
    return { gateOpen: open, secretOpen: new Set(self.secretOpen || []), broken: this.broken, safe: this.safe, hint: new Set(self.hints || []) };
  }
  step(dt) {
    const ph = this.phase; if (!this.course || !ph || !this.ch || this.respawning) return;
    if (!['run', 'round_end'].includes(ph.phase) || ph.paused) { return; }
    const t = (this.now() - ph.round.roundStart) / 1000;
    const w = { course: this.course, t, dt, events: this.events, ctx: this.ctx() };
    const eff = this.self?.effects || {}; const nowS = this.now();
    const mods = { speed: eff.speed > nowS ? 1.45 : 1, jump: eff.spring > nowS ? 1.3 : 1, shield: eff.bubble > nowS, slowHazards: eff.clock > nowS };
    const inp = C.autoPilot(this.ch, this.course, w, this.mem);
    const r = C.stepChar(this.ch, inp, dt, w, mods);
    const ch = this.ch;
    if (r.tile && !this.safe.has(r.tile) && !this.broken.has(r.tile) && this.lastTile !== r.tile) { this.lastTile = r.tile; this.s.emit('tile', r.tile); stats.tiles++; }
    if (process.env.DEBUG && r.fell) console.log('fell', this.i, r.fell, ch.z.toFixed(1));
    if (ch.grounded) { this.maxZ = Math.max(this.maxZ, ch.z); this.course.checkpoints.forEach((cp, k) => { if (cp.z <= this.maxZ + 0.5 && Math.abs(ch.y - cp.y) < 3) this.cp = Math.max(this.cp, k); }); }
    for (const it of this.course.pickups) if (!this.taken.has(it.id) && Math.hypot(it.x - ch.x, it.z - ch.z) < 1.6 && Math.abs(it.y - ch.y) < 2.5) { this.taken.add(it.id); this.s.emit('pick', it.id); stats.picks++; }
    if (this.course.crown && Math.hypot(ch.x - this.course.crown.x, ch.z - this.course.crown.z) < this.course.crown.r + 1) this.s.emit('crown');
    if (r.fell) {
      stats.falls++; this.respawning = true;
      emit(this.s, 'player:respawn', { cp: this.cp }).then(res => { this.respawning = false; if (res.pos) { Object.assign(this.ch, C.newChar(res.pos.x, res.pos.y, res.pos.z)); this.mem = {}; } });
      return;
    }
    if (this.self?.items?.length && Math.random() < 0.004) emit(this.s, 'player:item', 0).then(x => { if (x.ok) stats.items++; });
  }
  send() {
    if (!this.ch || this.respawning || !this.phase || !['run', 'round_end'].includes(this.phase.phase)) return;
    const c = this.ch; this.s.emit('s', [c.x, c.y, c.z, c.yaw, c.grounded ? 1 : 2, 0]);
  }
}

async function main() {
  console.log(`Máy chủ: ${BASE} • Học sinh mô phỏng: ${N} • Vòng: ${ROUNDS.join(', ')}`);
  if (process.env.TEACHER_EMAIL) await http('/api/auth/login', { method: 'POST', body: { email: process.env.TEACHER_EMAIL, password: process.env.TEACHER_PASS } });
  else await http('/api/auth/register', { method: 'POST', body: { email: `kiemthu${Date.now()}@truong.edu.vn`, name: 'Giáo viên kiểm thử', password: 'matkhau123' } });
  const sets = (await http('/api/sets')).data; const set = sets[0];
  console.log(`Bộ câu hỏi: "${set.title}" – ${set.count} câu`);
  const settings = { mode: process.env.MODE || 'team', teamCount: 4, rounds: ROUNDS, perRound: PER_ROUND, autoAdvance: true, runSeconds: +(process.env.RUN_SECONDS || 40), wrongDelay: 4, randomEvents: true, allowAuto: true };
  const room = (await http('/api/rooms', { method: 'POST', body: { setId: set.id, settings } })).data;
  const info = (await http(`/api/rooms/${room.code}/info`)).data;
  console.log(`Phòng ${room.code} • link ${info.url} • QR ${info.qr.length} ký tự`);

  const host = io(BASE, { transports: ['websocket'], extraHeaders: { cookie }, ...(AGENT ? { agent: AGENT } : {}) });
  let hostPhase = null; let hostState = null; let hostPos = 0;
  host.on('phase', p => { hostPhase = p; stats.phases[p.phase] = (stats.phases[p.phase] || 0) + 1; });
  host.on('state', s => { hostState = s; });
  host.on('pos', () => { hostPos++; });
  host.on('event', () => { stats.events++; });
  await new Promise(r => host.on('connect', r));
  const hj = await emit(host, 'host:join', room.code); if (hj.error) throw new Error(hj.error);

  const bots = [];
  await Promise.all([...Array(N)].map(async (_, i) => {
    await sleep(i * 20);
    const b = new Bot(i, room.code);
    await new Promise(r => b.s.on('connect', r));
    const t = Date.now();
    const r = await emit(b.s, 'player:join', { code: room.code, name: `Học sinh ${String(i + 1).padStart(2, '0')}`, studentCode: `HS${1000 + i}`, look: { color: i % 12, outfit: pick(['tee', 'overall', 'cape']), hair: 'tuft', hat: pick(['none', 'cap', 'conical']), acc: 'none' } });
    lat.join.push(Date.now() - t);
    if (r.error) stats.errors.push('join: ' + r.error); else b.key = r.key;
    b.s.on('connect', async () => { stats.reconnects++; await emit(b.s, 'player:join', { code: room.code, key: b.key }); });
    bots.push(b);
  }));
  await sleep(800);
  console.log(`Đã tham gia: ${hostState?.players.length} / ${N} (kết nối ${hostState?.connectedCount})`);
  if (hostState.players.length !== N) stats.errors.push('Thiếu người chơi trong phòng');
  const forged = await emit(bots[0].s, 'host:start'); if (!forged.error) stats.errors.push('Học sinh gọi được lệnh giáo viên!');
  // gửi vị trí giả mạo (dịch chuyển xa) phải bị từ chối
  const st = await emit(host, 'host:start'); if (st?.error) throw new Error(st.error);

  // vòng lặp vật lý chung 30 Hz, gửi vị trí 10 Hz
  const DT = 1 / 30; let k = 0;
  const loop = setInterval(() => { k++; for (const b of bots) { b.step(DT); if ((k + b.i) % 3 === 0) b.send(); } }, 1000 / 30);

  const t0 = Date.now(); let paused = false, cheated = false, dropped = false, evented = false, lastLog = 0;
  while (Date.now() - t0 < 25 * 60e3) {
    await sleep(250);
    const ph = hostPhase; if (!ph) continue;
    if (ph.phase === 'run' && !paused && ph.roundIdx === 0) { paused = true; await sleep(1500); await emit(host, 'host:pause'); await sleep(1500); await emit(host, 'host:resume'); }
    if (ph.phase === 'run' && !evented && ph.roundIdx === 0) { evented = true; const e = await emit(host, 'host:event', 'coin_rain'); if (e.error) stats.errors.push('sự kiện: ' + e.error); }
    if (ph.phase === 'run' && !cheated && ph.roundIdx >= 0 && Date.now() - ph.serverNow > 3000) {
      cheated = true; const b = bots[N - 1]; const cnt = () => (stats.snaps.speed || 0) + (stats.snaps.bounds || 0) + (stats.snaps.gate || 0); const before = cnt();
      b.s.emit('s', [0, b.ch.y, b.ch.z + 30, 0, 1, 0]); await sleep(600);
      if (cnt() <= before) stats.errors.push('Máy chủ không chặn vị trí dịch chuyển gian lận');
    }
    if (ph.phase === 'question' && !dropped && ph.roundIdx === 1) { dropped = true; bots.slice(0, 5).forEach(b => b.s.io.engine.close()); }
    if (Date.now() - lastLog > 10000) { lastLog = Date.now(); const s = hostState; console.log(`  ${((Date.now() - t0) / 1000).toFixed(0)}s • ${ph.phase} • vòng ${ph.roundIdx + 1}/${ph.rounds.length} trạm ${ph.station + 1} • đã tới ${s?.arrivals ?? 0} • rơi ${stats.falls} • gói vị trí GV ${hostPos}`); }
    if (ph.phase === 'final' || ph.phase === 'ended') break;
  }
  clearInterval(loop);
  await sleep(1500);
  const fin = hostPhase;
  if (fin.phase !== 'final' && fin.phase !== 'ended') stats.errors.push('Trò chơi không kết thúc trong thời gian cho phép');
  else console.log('Danh hiệu:', fin.titles.map(t => `${t.title}: ${t.names.join(', ')} (${t.value})`).join(' | '));
  const report = (await http(`/api/sessions/${room.sessionId}/report`)).data;
  for (const fmt of ['xlsx', 'csv', 'pdf']) { const r = await http(`/api/sessions/${room.sessionId}/export.${fmt}`); if (!r.data.byteLength) stats.errors.push('xuất ' + fmt + ' rỗng'); }
  await emit(host, 'host:finish');
  const q = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? `trung vị ${s[Math.floor(s.length / 2)]} ms • p95 ${s[Math.floor(s.length * 0.95)]} ms • max ${s[s.length - 1]} ms` : '-'; };
  console.log('\n===== KẾT QUẢ =====');
  console.log(`Thời gian: ${((Date.now() - t0) / 1000).toFixed(0)} s • Các bước: ${JSON.stringify(stats.phases)}`);
  console.log(`Đáp án nhận: ${stats.answers} • từ chối: ${stats.rejected} • chặn gửi trùng: ${stats.dupBlocked}`);
  console.log(`Lượt tới trạm: ${stats.arrivals} • về đích: ${stats.finished} • rơi/hồi sinh: ${stats.falls} • ô cầu giẫm: ${stats.tiles} • nhặt: ${stats.picks} • dùng vật phẩm: ${stats.items} • sự kiện: ${stats.events}`);
  console.log(`Kéo về vị trí hợp lệ: ${JSON.stringify(stats.snaps)} • kết nối lại: ${stats.reconnects}`);
  console.log(`Báo cáo: ${report.players.length} học sinh • độ chính xác cả lớp ${report.summary?.accuracy ?? '?'}%`);
  console.log(`Độ trễ tham gia: ${q(lat.join)}`);
  console.log(`Độ trễ gửi đáp án: ${q(lat.answer)}`);
  console.log(`Độ trễ gói vị trí: ${q(lat.pos)} • gói vị trí học sinh nhận: ${stats.posMsgs}`);
  console.log(stats.errors.length ? `LỖI (${stats.errors.length}):\n - ` + [...new Set(stats.errors)].join('\n - ') : 'Không có lỗi.');
  bots.forEach(b => b.s.close()); host.close();
  process.exit(stats.errors.length ? 1 : 0);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { Bot, stats };
