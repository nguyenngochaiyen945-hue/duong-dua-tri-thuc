// Phòng đua thời gian thực. Máy chủ là nơi duy nhất quyết định: thời gian, đáp án, điểm kiến thức,
// cổng mở cho ai, ô cầu nào an toàn, vị trí hợp lệ, ai về trạm trước, vật phẩm và sự kiện.
'use strict';
const crypto = require('crypto');
const { db } = require('../db');
const Q = require('../questions');
const C = require('../../public/js/shared/course.mjs');
const { ITEMS, ITEM_KEYS, sanitizeLook, TEAM_NAMES, TEAM_COLORS, DEFAULT_SETTINGS } = require('./catalog');

const GRACE_MS = 1500; // bù độ trễ mạng khi nộp đáp án
const INTRO_MS = 7000;
const ROUND_INTRO_MS = 7000;
const ROUND_END_MS = 9000;
const TICK_MS = 100; // tần suất gửi vị trí
const NEAR = 30; // số nhân vật gần nhất gửi cho mỗi học sinh

const stmt = {
  insPlayer: db.prepare(`INSERT INTO session_players (session_id, player_key, name, student_code, hero, team, joined_at) VALUES (?,?,?,?,?,?,?)`),
  updPlayer: db.prepare(`UPDATE session_players SET name=?, hero=?, team=?, knowledge=?, xp=?, gold=?, level=?, power=?, correct=?, wrong=?, answered=?, total_time_ms=?, race_points=?, coins=?, falls=?, arrivals=?, finishes=?, crowns=?, best_streak=?, race_detail=? WHERE id=?`),
  delPlayer: db.prepare(`DELETE FROM session_players WHERE id=?`),
  insAnswer: db.prepare(`INSERT INTO answers (session_id, player_id, q_index, question_id, round, answer, ratio, is_correct, points, speed_bonus, time_ms, needs_grading, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`),
  sessPlayed: db.prepare('UPDATE game_sessions SET settings=? WHERE id=?'),
  sessStatus: db.prepare(`UPDATE game_sessions SET status=?, started_at=COALESCE(started_at, ?), ended_at=?, boss_defeated=? WHERE id=?`),
};
const now = () => Date.now();
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const r1 = (v) => Math.round(v * 10) / 10;

class RaceRoom {
  constructor({ io, code, sessionId, teacherId, setTitle, questions, settings, solo = false }) {
    this.io = io; this.code = code; this.sessionId = sessionId; this.teacherId = teacherId; this.setTitle = setTitle; this.solo = solo;
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.questions = questions;
    this.players = new Map(); this.byKey = new Map();
    this.phase = 'lobby'; this.phaseExtra = {}; this.phaseAt = now(); this.locked = false; this.paused = false; this.pausedRemain = 0; this.pausedAt = 0;
    this.plan = this.buildPlan(); this.plannedCount = this.plan.reduce((a, p) => a + p.qs.length, 0); this.roundIdx = -1; this.station = -1; this.qIndex = -1;
    this.answersThisQ = new Map(); this.qStartedAt = 0; this.deadline = 0; this.runStartedAt = 0; this.runUntil = 0;
    this.course = null; this.roundStart = 0; this.events = []; this.eventSeq = 0;
    this.broken = new Set(); this.safeKnown = new Set(); this.secret = new Set(); this.taken = new Set();
    this.arrivals = []; this.crownBy = null; this.classCorrect = { sum: 0, n: 0 };
    this.createdAt = now(); this.lastActivity = now(); this.timer = null; this.timerFn = null; this.timerAt = 0;
    this.leaderboardVisible = this.settings.showLeaderboard; this.history = []; this.lastReveal = null; this.unity = false;
    this._stateTimer = null; this.tickTimer = setInterval(() => this.tick(), TICK_MS); this.tickTimer.unref?.();
  }
  get rid() { return `room:${this.code}`; }
  get hostRoom() { return `host:${this.code}`; }
  dbOn() { return !!this.sessionId; }

  // ---------------- Kế hoạch: chia câu hỏi cho các vòng ----------------
  buildPlan() {
    let idx = this.questions.map((q, i) => i);
    if (this.settings.shuffleQuestions) idx.sort(() => Math.random() - 0.5);
    else idx.sort((a, b) => this.questions[a].level - this.questions[b].level || a - b); // dễ trước, vận dụng ở tháp cuối
    let rounds = (this.settings.rounds || []).filter(r => C.ROUNDS[r]);
    if (!rounds.length) rounds = ['hammer'];
    rounds = rounds.slice(0, Math.max(1, idx.length));
    const plan = rounds.map(type => ({ type, qs: [] }));
    const per = +this.settings.perRound || 0;
    if (per > 0) { let k = 0; for (const p of plan) { p.qs = idx.slice(k, k + per); k += per; } }
    else { const base = Math.floor(idx.length / plan.length); let extra = idx.length % plan.length; let k = 0; for (const p of plan) { const n = base + (extra-- > 0 ? 1 : 0); p.qs = idx.slice(k, k + n); k += n; } }
    return plan.filter(p => p.qs.length);
  }
  get round() { return this.plan[this.roundIdx] || null; }
  get currentQ() { return this.qIndex >= 0 ? this.questions[this.qIndex] : null; }
  qkey(i = this.qIndex) { return `${this.code}:${this.sessionId || 'solo'}:${i}`; }
  connectedPlayers() { return [...this.players.values()].filter(p => p.connected); }
  activeCount() { return Math.max(1, this.connectedPlayers().length || this.players.size); }
  courseT(t = now()) { return (t - this.roundStart) / 1000; }

  // ---------------- Người chơi ----------------
  newPlayer({ name, studentCode, look }) {
    const key = crypto.randomBytes(18).toString('base64url');
    const team = this.settings.mode === 'team' && this.phase !== 'lobby' ? this.smallestTeam() : -1;
    let id;
    if (this.dbOn()) id = Number(stmt.insPlayer.run(this.sessionId, key, name, studentCode || '', JSON.stringify(look), team, now()).lastInsertRowid);
    else id = this.players.size + 1;
    const p = {
      id, key, name, studentCode: studentCode || '', look, team, slot: this.players.size,
      socketId: null, connected: false, knowledge: 0, correct: 0, wrong: 0, answered: 0, totalTime: 0, streak: 0, bestStreak: 0,
      racePoints: 0, coins: 0, falls: 0, arrivalsCount: 0, finishes: 0, crowns: 0, detail: [], firstHalf: [0, 0], secondHalf: [0, 0],
      pos: null, posAt: 0, maxZ: 0, maxCp: 0, reached: -1, items: [], effects: {}, gates: {}, hints: [], secretOpen: [], auto: false, lastAnswer: null, anim: 0, yaw: 0, flags: 0, rateN: 0, rateT: 0, snaps: 0,
    };
    this.players.set(p.id, p); this.byKey.set(key, p);
    return p;
  }
  smallestTeam() {
    const counts = Array(this.settings.teamCount).fill(0);
    for (const p of this.players.values()) if (p.team >= 0) counts[p.team]++;
    return counts.indexOf(Math.min(...counts));
  }
  autoTeams() {
    const list = [...this.players.values()].sort(() => Math.random() - 0.5);
    list.forEach((p, i) => { p.team = i % this.settings.teamCount; });
    this.persistAll(); this.pushState(); this.pushRoster(); this.broadcastSelves();
  }
  persist(p) {
    if (!this.dbOn()) return;
    stmt.updPlayer.run(p.name, JSON.stringify(p.look), p.team, Math.round(p.knowledge * 100) / 100, 0, p.coins, 1, Math.round(p.racePoints), p.correct, p.wrong, p.answered, p.totalTime,
      Math.round(p.racePoints * 10) / 10, p.coins, p.falls, p.arrivalsCount, p.finishes, p.crowns, p.bestStreak, JSON.stringify(p.detail).slice(0, 8000), p.id);
  }
  persistAll() { if (!this.dbOn()) return; db.exec('BEGIN'); try { for (const p of this.players.values()) this.persist(p); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); console.error(e); } }

  join(socket, { name, studentCode, look, key }) {
    this.lastActivity = now();
    let p = key ? this.byKey.get(key) : null;
    if (!p) {
      if (this.phase === 'ended') return { error: 'Trò chơi đã kết thúc.' };
      if (this.locked) return { error: 'Phòng đã khóa. Hãy nhờ giáo viên mở khóa.' };
      name = String(name || '').trim().slice(0, 40);
      if (!name) return { error: 'Vui lòng nhập họ tên.' };
      if (this.settings.requireStudentCode && !String(studentCode || '').trim()) return { error: 'Vui lòng nhập mã học sinh.' };
      if (this.players.size >= (this.solo ? 1 : 200)) return { error: 'Phòng đã đủ người chơi.' };
      p = this.newPlayer({ name, studentCode: String(studentCode || '').trim().slice(0, 30), look: sanitizeLook(look) });
      if (this.course) this.placeAtStation(p, Math.max(0, this.station), true);
    }
    if (p.socketId && p.socketId !== socket.id) {
      const old = this.io.sockets.sockets.get(p.socketId);
      if (old) { old.emit('kicked', { reason: 'Tài khoản này vừa vào từ thiết bị khác.' }); old.leave(this.rid); old.data.playerId = null; }
    }
    p.socketId = socket.id; p.connected = true;
    socket.join(this.rid); socket.data.room = this.code; socket.data.playerId = p.id;
    this.fx({ type: 'join', id: p.id });
    this.pushState(); this.pushRoster();
    setTimeout(() => socket.emit('roster', this.rosterPayload()), 60);
    return { ok: true, key: p.key, playerId: p.id };
  }
  leave(socket) {
    const p = this.players.get(socket.data.playerId);
    if (p && p.socketId === socket.id) { p.connected = false; this.pushState(); this.maybeAllAnswered(); this.maybeAllArrived(); }
  }
  kick(id) {
    const p = this.players.get(id); if (!p) return;
    const s = p.socketId && this.io.sockets.sockets.get(p.socketId);
    if (s) { s.emit('kicked', { reason: 'Giáo viên đã mời em rời phòng (có thể do tên chưa đúng). Hãy tham gia lại.' }); s.leave(this.rid); }
    this.players.delete(id); this.byKey.delete(p.key);
    if (this.phase === 'lobby' && this.dbOn()) stmt.delPlayer.run(id);
    this.pushState(); this.pushRoster();
  }
  setLook(p, look) { if (this.phase === 'lobby' || this.phase === 'intro' || this.phase === 'round_end') { p.look = sanitizeLook(look); this.persist(p); this.pushState(); this.pushRoster(); this.sendSelf(p); this.fx({ type: 'look', id: p.id, look: p.look }); } }
  setAuto(p, v) { if (!this.settings.allowAuto && !this.settings.forceAuto) return { error: 'Giáo viên chưa cho phép chế độ tự động.' }; p.auto = !!v; this.sendSelf(p); return { ok: true }; }

  // ---------------- Điều khiển của giáo viên ----------------
  start() {
    if (this.phase !== 'lobby') return;
    if (!this.players.size) return { error: 'Chưa có học sinh nào tham gia.' };
    if (!this.plan.length) return { error: 'Bộ câu hỏi chưa có câu hỏi.' };
    if (this.settings.mode === 'team') [...this.players.values()].filter(p => p.team < 0 || p.team >= this.settings.teamCount).sort(() => Math.random() - 0.5).forEach(p => { p.team = this.smallestTeam(); });
    if (this.dbOn()) stmt.sessStatus.run('running', now(), null, 0, this.sessionId);
    this.persistAll(); this.pushRoster(true);
    const ms = this.solo ? 2500 : INTRO_MS;
    this.setPhase('intro', { duration: ms });
    this.schedule(ms, () => this.nextRound());
  }
  schedule(ms, fn) { clearTimeout(this.timer); this.timerFn = fn; this.timerAt = now() + ms; this.timer = setTimeout(() => { this.timer = null; if (!this.paused) fn(); }, ms); }
  pause() {
    if (this.paused || ['lobby', 'ended', 'final'].includes(this.phase)) return;
    this.paused = true; this.pausedAt = now(); this.pausedRemain = this.timerAt ? Math.max(0, this.timerAt - now()) : -1; clearTimeout(this.timer);
    this.broadcastPhase(); this.pushState();
  }
  resume() {
    if (!this.paused) return;
    const dur = now() - this.pausedAt; this.paused = false;
    this.roundStart += dur; // chướng ngại vật đứng yên khi tạm dừng
    if (this.phase === 'question') { this.deadline += dur; this.qStartedAt += dur; }
    if (this.phase === 'run') { this.runUntil += dur; this.runStartedAt += dur; for (const p of this.players.values()) for (const k of Object.keys(p.gates)) if (p.gates[k] > this.pausedAt) p.gates[k] += dur; }
    for (const e of this.events) if (e.at > this.pausedAt - 60000) { /* thời điểm sự kiện tính theo đồng hồ vòng nên tự dịch */ }
    if (this.timerFn && this.pausedRemain >= 0) this.schedule(this.pausedRemain, this.timerFn);
    this.broadcastPhase(); this.pushState(); this.broadcastSelves();
  }
  setLock(v) { this.locked = !!v; this.pushState(); }
  next() {
    if (this.paused) return;
    if (now() - this.phaseAt < 1500 && ['question', 'run'].includes(this.phase)) return { error: 'Vừa chuyển bước, vui lòng bấm lại sau giây lát.' };
    if (['intro', 'round_intro', 'round_end', 'run'].includes(this.phase)) { clearTimeout(this.timer); this.timerFn && this.timerFn(); }
    else if (this.phase === 'question') this.doReveal();
  }
  skipRound() {
    if (!this.round || ['lobby', 'ended', 'final'].includes(this.phase)) return;
    clearTimeout(this.timer); this.endRound();
  }
  end() { clearTimeout(this.timer); if (this.phase !== 'final' && this.phase !== 'ended') this.finalCeremony(); }
  finish() {
    clearTimeout(this.timer); this.phase = 'ended'; this.persistAll();
    if (this.dbOn()) stmt.sessStatus.run('ended', now(), now(), this.crownBy ? 1 : 0, this.sessionId);
    this.broadcastPhase(); this.pushState();
  }
  destroy() { clearInterval(this.tickTimer); clearTimeout(this.timer); clearTimeout(this.eventTimer); }

  // ---------------- Vòng chơi ----------------
  nextRound() {
    this.roundIdx++;
    const r = this.round;
    if (!r) return this.finalCeremony();
    this.course = C.buildCourse(r.type, r.qs.length, crypto.randomInt(1, 2 ** 30));
    this.secretSeed = crypto.randomInt(1, 2 ** 30);
    this.secret = C.bridgeSecret(this.course, this.secretSeed);
    this.broken = new Set(); this.safeKnown = new Set(); this.taken = new Set(); this.events = []; this.arrivals = []; this.station = 0; this.crownBy = this.crownBy || null;
    this.roundStart = now() + (this.solo ? 2500 : ROUND_INTRO_MS);
    for (const p of this.players.values()) { p.gates = {}; p.hints = []; p.secretOpen = []; p.effects = {}; p.reached = -1; p.maxCp = 0; this.placeAtStation(p, 0, true); }
    const ms = this.solo ? 2500 : ROUND_INTRO_MS;
    this.setPhase('round_intro', { duration: ms });
    this.broadcastSelves();
    this.schedule(ms, () => this.askQuestion(0));
  }
  placeAtStation(p, station, snap) {
    if (!this.course) return;
    const sp = C.spawnPoint(this.course, station, p.slot % 66);
    p.pos = { x: sp.x, y: sp.y, z: sp.z }; p.posAt = now(); p.maxZ = Math.max(p.maxZ, sp.z);
    const cp = this.course.checkpoints.findIndex(c => c.station === station && !c.mid); if (cp >= 0) p.maxCp = Math.max(p.maxCp, cp);
    if (snap && p.socketId) this.io.to(p.socketId).emit('snap', { ...p.pos, reason: 'station' });
  }
  askQuestion(station) {
    const r = this.round; if (!r) return;
    this.station = station; this.qIndex = r.qs[station];
    // ai còn ở phía sau được đưa tới trạm hiện tại (không ai bị bỏ lại)
    const st = this.course.stations[station];
    for (const p of this.players.values()) {
      if (!p.pos || p.pos.z < st.z0 - 0.2 || p.pos.y < st.y - 3 || p.pos.z > st.gateZ + 0.5) this.placeAtStation(p, station, true);
    }
    this.answersThisQ = new Map();
    const q = this.currentQ;
    this.qStartedAt = now() + 600;
    this.deadline = this.qStartedAt + q.time_limit * 1000;
    this.setPhase('question', {});
    this.schedule(this.deadline - now() + GRACE_MS, () => this.doReveal());
    this.broadcastSelves();
  }

  // ---------------- Nhận đáp án ----------------
  submit(p, { qIndex, answer }) {
    if (this.phase !== 'question' || this.paused) return { error: 'Hiện chưa nhận đáp án.' };
    if (qIndex !== this.qIndex) return { error: 'Câu hỏi đã thay đổi.' };
    if (this.answersThisQ.has(p.id)) return { error: 'Em đã gửi đáp án cho câu này.' };
    const t = now();
    if (t > this.deadline + GRACE_MS) return { error: 'Đã hết thời gian.' };
    let ansStr;
    try { ansStr = JSON.stringify(answer ?? null); } catch { return { error: 'Đáp án không hợp lệ.' }; }
    if (ansStr.length > 20000) return { error: 'Đáp án quá dài.' };
    const q = this.currentQ;
    const g = Q.grade(q, this.qkey(), answer);
    const timeMs = Math.max(0, Math.min(t, this.deadline) - this.qStartedAt);
    let points = 0, speed = 0;
    if (!g.needsGrading) {
      points = q.points * g.ratio;
      if (this.settings.speedBonus && g.correct) speed = Math.round(q.points * 0.2 * Math.max(0, (this.deadline - t) / (q.time_limit * 1000)));
    }
    if (this.dbOn()) {
      try { stmt.insAnswer.run(this.sessionId, p.id, this.qIndex, q.id || null, 'main', ansStr, g.ratio, g.correct ? 1 : 0, points, speed, timeMs, g.needsGrading ? 1 : 0, t); }
      catch (e) { if (String(e.message).includes('UNIQUE')) return { error: 'Em đã gửi đáp án cho câu này.' }; throw e; }
    }
    this.answersThisQ.set(p.id, { ...g, points, speed, timeMs, at: t, answer });
    this.lastActivity = t;
    this.fx({ type: 'answered', id: p.id });
    this.pushState();
    this.maybeAllAnswered();
    return { ok: true };
  }
  maybeAllAnswered() {
    if (this.phase !== 'question' || !this.settings.endWhenAllAnswered) return;
    const conn = this.connectedPlayers();
    if (conn.length && conn.every(p => this.answersThisQ.has(p.id))) { clearTimeout(this.timer); this.schedule(1000, () => this.doReveal()); }
  }

  // ---------------- Công bố: mở cổng, phần thưởng, rồi chạy ----------------
  doReveal() {
    if (this.phase !== 'question') return;
    clearTimeout(this.timer);
    const q = this.currentQ; const type = this.round.type; const t = now(); const st = this.station;
    const n = this.activeCount(); let correctCount = 0;
    const results = [];
    const half = this.history.length < this.questions.length / 2 ? 'firstHalf' : 'secondHalf';
    for (const p of this.players.values()) {
      const a = this.answersThisQ.get(p.id);
      const r = { id: p.id, answered: !!a, ratio: 0, correct: false, knowledge: 0, pending: false, rewards: [], gateIn: 0 };
      if (a) {
        p.answered++; p.totalTime += a.timeMs; r.pending = a.needsGrading; r.ratio = a.ratio; r.correct = a.correct;
        p.knowledge += a.points + a.speed; r.knowledge = a.points + a.speed;
        if (!a.needsGrading) { if (a.correct) { p.correct++; p.streak++; p.bestStreak = Math.max(p.bestStreak, p.streak); correctCount++; } else { p.wrong++; p.streak = 0; } p[half][0] += a.ratio; p[half][1]++; }
      } else p.streak = 0;
      results.push(r); p.lastAnswer = r;
    }
    const correctRate = Math.round(correctCount / n * 100);
    this.classCorrect.sum += correctCount; this.classCorrect.n += n;
    const unity = this.settings.mode === 'class' && correctRate >= this.settings.unityThreshold;
    this.unity = unity;
    // đội: ≥ 70% thành viên đúng → cả đội nhận khiên bong bóng
    const teamBonus = new Set();
    if (this.settings.mode === 'team') for (let k = 0; k < this.settings.teamCount; k++) {
      const m = results.filter(r => this.players.get(r.id)?.team === k); if (!m.length) continue;
      if (m.filter(r => r.correct).length / m.length >= 0.7) teamBonus.add(k);
    }
    for (const r of results) {
      const p = this.players.get(r.id);
      // cổng: đúng → mở ngay; đúng một phần → chờ nửa thời gian; chưa đúng → chờ rồi vẫn được đi tiếp
      let delay = r.correct || r.pending ? 0 : r.ratio > 0 ? this.settings.wrongDelay * 500 : this.settings.wrongDelay * 1000;
      if (unity) delay = 0;
      p.gates[st] = t + delay; r.gateIn = delay;
      if (r.correct || r.pending) {
        if (type === 'bridge') { const hint = []; const sec = this.course.sections[st]; for (let row = 0; row < sec.rows; row++) { const k = [0, 1, 2].find(c => this.secret.has(`${st}-${row}-${c}`)); if (k !== undefined) hint.push(`${st}-${row}-${k}`); } p.hints = hint; r.rewards.push('hint'); }
        if (type === 'maze') { p.secretOpen.push(st); r.rewards.push('map'); }
        if (type === 'balls') this.giveItem(p, Math.random() < 0.5 ? 'bubble' : 'speed', r);
        if (p.streak >= 2 && p.streak % 2 === 0) this.giveItem(p, rnd(ITEM_KEYS.filter(k => k !== 'revive')), r);
      }
      if (teamBonus.has(p.team)) this.giveItem(p, 'bubble', r, 'team');
      if (r.encourage = (!r.correct && !r.pending)) { /* lời khích lệ hiển thị ở máy học sinh */ }
    }
    const dist = this.distribution(q);
    const summary = {
      qIndex: this.qIndex, station: st, answeredCount: results.filter(r => r.answered).length, correctCount, correctRate, unity, dist,
      reveal: Q.reveal(q, this.qkey()), explanation: this.settings.showExplanation ? q.data.explanation || '' : '', answerText: Q.answerText(q, true),
      teamBonus: [...teamBonus],
    };
    this.lastReveal = summary;
    this.history.push({ qIndex: this.qIndex, correctRate, answeredCount: summary.answeredCount, round: this.roundIdx, station: st });
    if (this.dbOn()) stmt.sessPlayed.run(JSON.stringify({ ...this.settings, played: this.history.map(h => h.qIndex) }), this.sessionId); // báo cáo chỉ tính các câu đã thực sự hỏi
    this.persistAll();
    // chạy: tới trạm kế tiếp hoặc đích
    this.runStartedAt = t; this.runUntil = this.settings.autoAdvance || this.solo ? t + this.settings.runSeconds * 1000 + this.settings.wrongDelay * 1000 : 0;
    this.arrivals = [];
    if (unity) this.addEvent('rainbow', { dur: 30, unity: true });
    this.setPhase('run', { summary });
    for (const r of results) {
      const p = this.players.get(r.id);
      if (p?.socketId) this.io.to(p.socketId).emit('result', { ...r, explanation: summary.explanation, reveal: summary.reveal, answerText: summary.answerText, unity, streak: p.streak });
    }
    this.broadcastSelves();
    if (this.runUntil) this.schedule(this.runUntil - t, () => this.afterRun());
    else { this.timerFn = () => this.afterRun(); this.timerAt = 0; }
    this.scheduleEvent();
  }
  giveItem(p, key, r, why) {
    if (p.items.length >= 3) return false;
    p.items.push(key); if (r) r.rewards.push(why ? `${why}:${key}` : key);
    return true;
  }
  distribution(q) {
    const counts = {}; let correct = 0, partial = 0, wrong = 0, pending = 0;
    for (const a of this.answersThisQ.values()) {
      if (a.needsGrading) pending++; else if (a.correct) correct++; else if (a.ratio > 0) partial++; else wrong++;
      if (['single', 'media'].includes(q.type)) counts[a.answer] = (counts[a.answer] || 0) + 1;
      else if (q.type === 'multiple' && Array.isArray(a.answer)) a.answer.forEach(t => { counts[t] = (counts[t] || 0) + 1; });
      else if (q.type === 'truefalse') { const k = String(a.answer === true || a.answer === 'true'); counts[k] = (counts[k] || 0) + 1; }
    }
    return { counts, correct, partial, wrong, pending, noAnswer: this.players.size - this.answersThisQ.size };
  }
  afterRun() {
    if (this.phase !== 'run') return;
    const next = this.station + 1;
    if (next < this.round.qs.length) this.askQuestion(next);
    else this.endRound();
  }
  maybeAllArrived() {
    if (this.phase !== 'run') return;
    const conn = this.connectedPlayers(); if (!conn.length) return;
    const target = this.station + 1;
    if (conn.every(p => p.reached >= target)) {
      if (this.settings.autoAdvance || this.solo || target >= this.round.qs.length) this.schedule(this.solo ? 1200 : 2500, () => this.afterRun());
    }
  }
  endRound() {
    clearTimeout(this.eventTimer);
    const ranking = this.arrivalsAt(this.round.qs.length);
    this.lastRoundResult = { type: this.round.type, name: C.ROUNDS[this.round.type].name, ranking: ranking.slice(0, 10), finished: ranking.length, total: this.players.size };
    const last = this.roundIdx >= this.plan.length - 1;
    const ms = this.solo ? 3500 : ROUND_END_MS;
    this.persistAll();
    this.setPhase('round_end', { duration: ms, result: this.lastRoundResult, last });
    this.schedule(ms, () => (last ? this.finalCeremony() : this.nextRound()));
  }
  arrivalsAt(target) {
    return [...this.players.values()].filter(p => p.detail.some(d => d.r === this.roundIdx && d.s === target))
      .map(p => ({ id: p.id, name: p.name, team: p.team, t: p.detail.find(d => d.r === this.roundIdx && d.s === target).t }))
      .sort((a, b) => a.t - b.t).map((x, i) => ({ ...x, rank: i + 1 }));
  }

  // ---------------- Vị trí & kiểm tra hợp lệ ----------------
  gateCtx(p, t = now()) {
    const open = new Set();
    for (const [k, at] of Object.entries(p.gates)) if (t + 300 >= at) open.add(+k);
    if (this.phase === 'run' || this.phase === 'round_end') for (let i = 0; i < this.station; i++) open.add(i);
    if (this.phase === 'round_end') this.course?.stations.forEach(s => open.add(s.index));
    return { gateOpen: open, speedMul: p.effects.speed > t ? 1.7 : 1 };
  }
  onState(p, d) {
    if (!this.course || !Array.isArray(d) || d.length < 6) return;
    const t = now();
    if (t - p.rateT > 1000) { p.rateT = t; p.rateN = 0; }
    if (++p.rateN > 30) return; // tối đa 30 gói/giây
    const next = { x: +d[0], y: +d[1], z: +d[2] };
    p.yaw = +d[3] || 0; p.anim = d[4] | 0; p.flags = d[5] | 0;
    if (this.phase === 'question' || this.phase === 'round_intro' || this.paused) return; // đứng yên tại trạm khi đang trả lời
    if (!['run', 'round_end'].includes(this.phase)) return;
    const prev = p.pos || next;
    const bad = C.legalMove(this.course, prev, next, (t - (p.posAt || t)) / 1000, this.gateCtx(p, t));
    if (bad) {
      p.snaps++;
      if (p.socketId && t - (p.lastSnap || 0) > 400) { p.lastSnap = t; this.io.to(p.socketId).emit('snap', { ...prev, reason: bad }); }
      return;
    }
    p.pos = next; p.posAt = t;
    if (next.y > (C.killY(this.course, next.z) + 6)) {
      if (next.z > p.maxZ) p.maxZ = next.z;
      this.course.checkpoints.forEach((cp, k) => { if (cp.z <= p.maxZ + 0.6 && Math.abs(next.y - cp.y) < 3 && k > p.maxCp) p.maxCp = k; });
    }
    this.checkArrival(p);
  }
  checkArrival(p) {
    if (this.phase !== 'run') return;
    const target = this.station + 1; if (p.reached >= target) return;
    const last = target >= this.round.qs.length;
    const line = last ? this.course.finish.lineZ : this.course.stations[target].z0 + 0.4;
    const y = last ? this.course.finish.y : this.course.stations[target].y;
    if (p.pos.z >= line && Math.abs(p.pos.y - y) < 3) {
      p.reached = target;
      const order = this.arrivals.length + 1; this.arrivals.push(p.id);
      const pts = Math.max(20, 100 - (order - 1) * 6) + (last ? 30 : 0);
      p.racePoints += pts; p.arrivalsCount++; if (last) p.finishes++;
      p.detail.push({ r: this.roundIdx, s: target, t: now() - this.runStartedAt, o: order });
      this.fx({ type: 'arrive', id: p.id, order, last, station: target });
      if (p.socketId) this.io.to(p.socketId).emit('arrived', { order, points: pts, last, station: target });
      this.sendSelf(p);
      this.maybeAllArrived();
    }
  }
  respawn(p, d) {
    if (!this.course) return { error: 'Chưa có đường đua.' };
    let pos;
    if (d && d.revive) {
      const k = p.items.indexOf('revive'); if (k < 0) return { error: 'Không có vé hồi sinh.' };
      const x = +d.x, y = +d.y, z = +d.z;
      if (!p.pos || Math.hypot(x - p.pos.x, z - p.pos.z) > 18 || !Number.isFinite(y)) return { error: 'Vị trí không hợp lệ.' };
      p.items.splice(k, 1); pos = { x, y, z };
      this.fx({ type: 'item', id: p.id, item: 'revive' });
    } else {
      const cp = Math.min(Math.max(0, d?.cp | 0), p.maxCp);
      pos = C.respawnPoint(this.course, cp, p.slot);
    }
    p.pos = pos; p.posAt = now(); p.falls++;
    this.fx({ type: 'fall', id: p.id });
    this.sendSelf(p);
    return { ok: true, pos };
  }
  tile(p, id) {
    if (!this.course || this.course.type !== 'bridge') return;
    const tl = this.course.tiles.find(x => x.id === id); if (!tl || this.broken.has(id) || this.safeKnown.has(id)) return;
    if (!p.pos || Math.abs(p.pos.x - tl.x) > 2.6 || Math.abs(p.pos.z - tl.z) > 2.6) return;
    if (this.secret.has(id)) { this.safeKnown.add(id); this.io.to(this.rid).emit('tiles', { safe: [id] }); this.io.to(this.hostRoom).emit('tiles', { safe: [id] }); }
    else { this.broken.add(id); this.io.to(this.rid).emit('tiles', { broken: [id], by: p.id }); this.io.to(this.hostRoom).emit('tiles', { broken: [id], by: p.id }); }
  }
  pick(p, id) {
    if (!this.course || this.taken.has(id) || !p.pos) return;
    let it = this.course.pickups.find(x => x.id === id);
    if (!it) for (const e of this.events) if (e.type === 'coin_rain') { const g = C.eventGeometry(this.course, e); const f = g.items.find(x => x.id === id); if (f && this.courseT() >= e.t0 + f.delay) { it = f; break; } }
    if (!it) return;
    const reach = p.effects.magnet > now() ? 8.5 : 2.8;
    if (Math.hypot(p.pos.x - it.x, p.pos.z - it.z) > reach + 1.5 || Math.abs(p.pos.y - it.y) > 4) return;
    this.taken.add(id);
    let got = null;
    if (it.kind === 'coin') { p.coins++; p.racePoints += 2; }
    else { got = rnd(ITEM_KEYS); if (!this.giveItem(p, got)) { p.coins += 3; got = null; } }
    this.io.to(this.rid).emit('picked', { id, by: p.id }); this.io.to(this.hostRoom).emit('picked', { id, by: p.id });
    if (p.socketId) this.io.to(p.socketId).emit('gotPick', { kind: it.kind, item: got });
    this.sendSelf(p);
  }
  useItem(p, slot) {
    if (!this.course || !['run', 'round_end'].includes(this.phase)) return { error: 'Chỉ dùng vật phẩm khi đang chạy.' };
    slot = Math.max(0, Math.min(p.items.length - 1, slot | 0));
    const key = p.items[slot]; if (!key) return { error: 'Em chưa có vật phẩm.' };
    if (key === 'revive') return { error: 'Vé hồi sinh tự dùng khi em gặp sự cố.' };
    p.items.splice(slot, 1);
    const t = now(); const res = { ok: true, item: key };
    if (key === 'gift') { const g = rnd(ITEM_KEYS.filter(k => k !== 'gift')); p.items.push(g); res.got = g; }
    else if (key === 'portal') {
      const ctx = this.gateCtx(p, t); let lim = this.course.length - 2;
      for (const s of this.course.stations) if (!ctx.gateOpen.has(s.index)) { lim = s.gateZ - 1.2; break; }
      const z = Math.min((p.pos?.z || 0) + 12, lim);
      const sec = C.sectionAt(this.course, z);
      const target = this.safeLanding(z, sec);
      p.pos = target; p.posAt = t; res.pos = target;
      if (p.socketId) this.io.to(p.socketId).emit('snap', { ...target, reason: 'portal' });
    } else if (ITEMS[key].dur) p.effects[key] = t + ITEMS[key].dur * 1000;
    this.fx({ type: 'item', id: p.id, item: key });
    this.io.to(this.rid).emit('fxp', { type: 'item', id: p.id, item: key });
    this.sendSelf(p);
    return res;
  }
  // điểm đáp an toàn gần z (trên sàn chính hoặc ô cầu an toàn)
  safeLanding(z, sec) {
    const c = this.course;
    for (const s of c.stations) if (z >= s.z0 && z <= s.z1) return { x: 0, y: s.y + 0.05, z };
    if (c.type === 'bridge' && sec.rows) {
      const row = Math.max(0, Math.min(sec.rows - 1, Math.floor((z - sec.z0 - 3) / sec.pitch)));
      if (z > sec.z0 + 3 && z < sec.z0 + 3 + sec.rows * sec.pitch) { const k = [0, 1, 2].find(c2 => this.secret.has(`${sec.index}-${row}-${c2}`)) ?? 1; return { x: sec.cols[k], y: sec.y0 + 0.05, z: sec.z0 + 3 + row * sec.pitch + sec.pitch / 2 }; }
    }
    if (c.type === 'maze' && sec.mazePath?.length) { let best = sec.mazePath[0]; for (const p of sec.mazePath) if (Math.abs(p[1] - z) < Math.abs(best[1] - z)) best = p; return { x: best[0], y: sec.y0 + 0.05, z: best[1] }; }
    if (c.type === 'tower') { const s = c.stations.find(s2 => s2.z0 > z) || null; if (s) return { x: 0, y: s.y + 0.05, z: s.z0 + 1.5 }; return { x: 0, y: c.finish.y + 0.05, z: c.finish.z0 + 2 }; }
    if (c.type === 'hammer') { const rel = z - sec.z0; const zz = rel > 25 && rel < 32 ? sec.z0 + 33 : z; return { x: 0, y: sec.y0 + 0.05, z: zz }; }
    return { x: 0, y: C.sectionFloorY(c, sec, z) + 0.05, z };
  }
  crown(p) {
    if (!this.course?.crown || this.crownBy || !p.pos) return;
    if (this.roundIdx !== this.plan.length - 1) return;
    const cr = this.course.crown;
    if (Math.hypot(p.pos.x - cr.x, p.pos.z - cr.z) > cr.r + 1.6 || Math.abs(p.pos.y - (cr.y - 1.6)) > 2.5) return;
    if (p.reached < this.round.qs.length) return;
    this.crownBy = { id: p.id, name: p.name }; p.crowns++; p.racePoints += 50;
    this.io.to(this.rid).emit('crown', this.crownBy); this.io.to(this.hostRoom).emit('crown', this.crownBy);
    this.sendSelf(p);
  }

  // ---------------- Sự kiện bất ngờ ----------------
  scheduleEvent() {
    clearTimeout(this.eventTimer);
    if (!this.settings.randomEvents || this.solo && Math.random() < 0.3) return;
    const delay = 5000 + Math.random() * 6000;
    this.eventTimer = setTimeout(() => { if (this.phase === 'run' && !this.paused && Math.random() < 0.75) this.addEvent(rnd(C.EVENTS_BY_ROUND[this.round.type])); }, delay);
  }
  addEvent(type, opts = {}) {
    if (!this.course || !C.EVENT_INFO[type]) return { error: 'Sự kiện không hợp lệ.' };
    const durs = { banana: 20, tornado: 12, hammer_fast: 14, crumble: 12, bubbles: 14, chicken: 12, resize: 14, low_gravity: 16, rainbow: 20, coin_rain: 16, maze_spin: 16, ball_zigzag: 14 };
    const remain = this.runUntil ? (this.runUntil - now()) / 1000 - 2 : 30;
    const dur = Math.max(6, Math.min(opts.dur || durs[type], remain));
    const sec = Math.min(Math.max(0, this.station), this.course.sections.length - 1);
    const e = { id: ++this.eventSeq, type, sec, t0: r1(this.courseT() + 1.2), dur, seed: crypto.randomInt(1, 2 ** 30), factor: type === 'hammer_fast' ? 1.9 : type === 'maze_spin' ? 1.6 : undefined, unity: !!opts.unity, at: now() };
    this.events.push(e);
    this.io.to(this.rid).emit('event', e); this.io.to(this.hostRoom).emit('event', e);
    return { ok: true };
  }

  // ---------------- Tổng kết ----------------
  titles() {
    const ps = [...this.players.values()]; if (!ps.length) return [];
    const by = (f) => ps.slice().sort(f)[0];
    const out = [];
    const k = by((a, b) => b.knowledge - a.knowledge || b.correct - a.correct || a.totalTime - b.totalTime); if (k && k.knowledge > 0) out.push({ key: 'knowledge', title: 'Nhà vô địch tri thức', ids: [k.id], names: [k.name], value: `${Math.round(k.knowledge)} điểm kiến thức` });
    const race = this.crownBy ? ps.find(p => p.id === this.crownBy.id) : by((a, b) => b.racePoints - a.racePoints);
    if (race && race.racePoints > 0) out.push({ key: 'race', title: 'Nhà vô địch đường đua', ids: [race.id], names: [race.name], value: this.crownBy ? 'Chạm vương miện đầu tiên' : `${Math.round(race.racePoints)} điểm đường đua` });
    const minAns = Math.max(1, Math.ceil(this.history.length * 0.6));
    const acc = ps.filter(p => p.answered >= minAns && p.correct + p.wrong > 0).sort((a, b) => b.correct / (b.correct + b.wrong) - a.correct / (a.correct + a.wrong) || b.knowledge - a.knowledge)[0];
    if (acc) out.push({ key: 'accuracy', title: 'Bậc thầy chính xác', ids: [acc.id], names: [acc.name], value: `Đúng ${Math.round(acc.correct / (acc.correct + acc.wrong) * 100)}%` });
    if (this.settings.mode === 'team') { const tb = this.teamBoard(); if (tb?.length) { const t = tb[0]; const m = ps.filter(p => p.team === t.team); out.push({ key: 'team', title: 'Đồng đội xuất sắc', ids: m.map(p => p.id), names: [t.name], value: `${t.avg} điểm trung bình` }); } }
    else if (this.settings.mode === 'class') out.push({ key: 'team', title: 'Đồng đội xuất sắc', ids: ps.map(p => p.id), names: ['Cả lớp'], value: `Độ chính xác cả lớp ${this.classAccuracy()}%` });
    else { const s = by((a, b) => b.bestStreak - a.bestStreak || b.coins - a.coins); if (s && s.bestStreak >= 2) out.push({ key: 'team', title: 'Chuỗi đúng bền bỉ', ids: [s.id], names: [s.name], value: `${s.bestStreak} câu đúng liên tiếp` }); }
    const imp = ps.filter(p => p.firstHalf[1] && p.secondHalf[1]).map(p => ({ p, d: p.secondHalf[0] / p.secondHalf[1] - p.firstHalf[0] / p.firstHalf[1] })).sort((a, b) => b.d - a.d)[0];
    if (imp && imp.d > 0) out.push({ key: 'progress', title: 'Người chơi tiến bộ', ids: [imp.p.id], names: [imp.p.name], value: `Tiến bộ ${Math.round(imp.d * 100)}% ở nửa sau` });
    return out;
  }
  classAccuracy() { return this.classCorrect.n ? Math.round(this.classCorrect.sum / this.classCorrect.n * 100) : 0; }
  finalCeremony() {
    clearTimeout(this.timer); clearTimeout(this.eventTimer);
    this.persistAll();
    const titles = this.titles();
    const goal = this.classAccuracy() >= this.settings.classGoal;
    this.setPhase('final', { titles, classAccuracy: this.classAccuracy(), classGoal: this.settings.classGoal, goalReached: goal, crownBy: this.crownBy });
    for (const p of this.players.values()) if (p.socketId) this.io.to(p.socketId).emit('final', this.personalFinal(p, titles));
    if (this.dbOn()) stmt.sessStatus.run('finished', now(), now(), this.crownBy ? 1 : 0, this.sessionId);
    if (this.solo) setTimeout(() => this.finish(), 1000);
  }
  personalFinal(p, titles) {
    const rank = this.leaderboard(1000).findIndex(x => x.id === p.id) + 1;
    return { knowledge: Math.round(p.knowledge), correct: p.correct, wrong: p.wrong, answered: p.answered, bestStreak: p.bestStreak, racePoints: Math.round(p.racePoints), coins: p.coins, finishes: p.finishes, falls: p.falls, rank: rank <= 10 ? rank : null, titles: titles.filter(t => t.ids.includes(p.id)).map(t => t.title), total: this.history.length };
  }
  leaderboard(limit = 10) {
    return [...this.players.values()].sort((a, b) => b.knowledge - a.knowledge || b.correct - a.correct || a.totalTime - b.totalTime)
      .slice(0, limit).map((p, i) => ({ rank: i + 1, id: p.id, name: p.name, knowledge: Math.round(p.knowledge), correct: p.correct, team: p.team, race: Math.round(p.racePoints) }));
  }
  raceBoard(limit = 10) {
    return [...this.players.values()].sort((a, b) => b.racePoints - a.racePoints || b.coins - a.coins).slice(0, limit).map((p, i) => ({ rank: i + 1, id: p.id, name: p.name, race: Math.round(p.racePoints), coins: p.coins, team: p.team }));
  }
  teamBoard() {
    if (this.settings.mode !== 'team') return null;
    const teams = [];
    for (let t = 0; t < this.settings.teamCount; t++) {
      const m = [...this.players.values()].filter(p => p.team === t); if (!m.length) continue;
      teams.push({ team: t, name: TEAM_NAMES[t], color: TEAM_COLORS[t], members: m.length, avg: Math.round(m.reduce((s, p) => s + p.knowledge, 0) / m.length), race: Math.round(m.reduce((s, p) => s + p.racePoints, 0) / m.length) });
    }
    return teams.sort((a, b) => b.avg - a.avg);
  }

  // ---------------- Đồng bộ ----------------
  roundPayload() {
    if (!this.course) return null;
    return {
      type: this.course.type, name: C.ROUNDS[this.course.type].name, seed: this.course.seed, stations: this.course.stations.length, roundStart: this.roundStart,
      events: this.events, broken: [...this.broken], safe: [...this.safeKnown], taken: [...this.taken], crownBy: this.crownBy, roundIdx: this.roundIdx,
    };
  }
  phasePayload(extra = {}) {
    const q = this.currentQ;
    const base = {
      phase: this.phase, paused: this.paused, serverNow: now(), mode: this.settings.mode, locked: this.locked, solo: this.solo,
      rounds: this.plan.map(p => ({ type: p.type, name: C.ROUNDS[p.type].name, count: p.qs.length })), roundIdx: this.roundIdx, station: this.station,
      round: this.roundPayload(), qNumber: this.history.length + (this.phase === 'question' ? 1 : 0), qGrand: this.plannedCount,
      teamNames: TEAM_NAMES.slice(0, this.settings.teamCount), teamColors: TEAM_COLORS.slice(0, this.settings.teamCount), setTitle: this.setTitle,
      leaderboardVisible: this.leaderboardVisible, runUntil: this.runUntil, runStartedAt: this.runStartedAt, wrongDelay: this.settings.wrongDelay,
      allowAuto: this.settings.allowAuto, forceAuto: this.settings.forceAuto, classAccuracy: this.classAccuracy(), classGoal: this.settings.classGoal,
      ...extra,
    };
    if ((this.phase === 'question' || this.phase === 'run') && q) {
      base.qIndex = this.qIndex; base.question = Q.sanitize(q, this.qkey());
      base.startsAt = this.qStartedAt; base.deadline = this.deadline;
    }
    if (this.paused) base.remaining = this.pausedRemain;
    return base;
  }
  setPhase(phase, extra) { this.phase = phase; this.phaseExtra = extra || {}; this.phaseAt = now(); this.broadcastPhase(); this.pushState(true); }
  broadcastPhase() {
    const payload = this.phasePayload(this.phaseExtra);
    this.io.to(this.rid).emit('phase', payload);
    this.io.to(this.hostRoom).emit('phase', payload);
  }
  selfPayload(p) {
    const t = now();
    const team = p.team >= 0 ? { index: p.team, name: TEAM_NAMES[p.team], color: TEAM_COLORS[p.team] } : null;
    return {
      id: p.id, name: p.name, look: p.look, knowledge: Math.round(p.knowledge), correct: p.correct, wrong: p.wrong, streak: p.streak,
      racePoints: Math.round(p.racePoints), coins: p.coins, items: p.items, effects: Object.fromEntries(Object.entries(p.effects).filter(([, v]) => v > t)),
      gates: p.gates, hints: p.hints, secretOpen: p.secretOpen, team, auto: p.auto || this.settings.forceAuto, reached: p.reached, maxCp: p.maxCp, slot: p.slot,
      answeredCurrent: this.answersThisQ.has(p.id) && this.phase === 'question', serverNow: t,
    };
  }
  sendSelf(p) { if (p.socketId) this.io.to(p.socketId).emit('self', this.selfPayload(p)); }
  broadcastSelves() { for (const p of this.players.values()) this.sendSelf(p); }
  fx(ev) { this.io.to(this.hostRoom).emit('fx', ev); }
  // danh sách bạn cùng phòng cho học sinh: chỉ tên hiển thị, ngoại hình, đội (không gửi mã học sinh)
  rosterPayload() { return [...this.players.values()].map(p => ({ id: p.id, name: p.name, look: p.look, team: p.team })); }
  pushRoster(immediate) {
    if (immediate) { clearTimeout(this._rosterTimer); this._rosterTimer = null; this.io.to(this.rid).emit('roster', this.rosterPayload()); return; }
    if (this._rosterTimer) return;
    this._rosterTimer = setTimeout(() => { this._rosterTimer = null; this.io.to(this.rid).emit('roster', this.rosterPayload()); }, 800);
  }

  // gửi vị trí: giáo viên nhận tất cả, học sinh nhận những bạn ở gần
  tick() {
    if (!this.course || ['lobby', 'ended', 'final'].includes(this.phase)) return;
    const list = [];
    for (const p of this.players.values()) if (p.pos && p.connected) list.push([p.id, Math.round(p.pos.x * 100) / 100, Math.round(p.pos.y * 100) / 100, Math.round(p.pos.z * 100) / 100, Math.round(p.yaw * 100) / 100, p.anim, p.flags]);
    if (!list.length) return;
    const t = now();
    this.io.to(this.hostRoom).volatile.emit('pos', { t, l: list });
    if (this.solo) return;
    if (list.length <= NEAR + 1) { this.io.to(this.rid).volatile.emit('pos', { t, l: list }); return; }
    for (const p of this.players.values()) {
      if (!p.socketId || !p.connected || !p.pos) continue;
      const z = p.pos.z;
      const near = list.filter(e => e[0] !== p.id).sort((a, b) => Math.abs(a[3] - z) - Math.abs(b[3] - z)).slice(0, NEAR);
      this.io.to(p.socketId).volatile.emit('pos', { t, l: near });
    }
  }
  hostState() {
    return {
      code: this.code, sessionId: this.sessionId, setTitle: this.setTitle, settings: this.settings, phase: this.phase, paused: this.paused, locked: this.locked,
      rounds: this.plan.map(p => ({ type: p.type, name: C.ROUNDS[p.type].name, count: p.qs.length })), roundIdx: this.roundIdx, station: this.station,
      players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, look: p.look, team: p.team, connected: p.connected, answered: this.answersThisQ.has(p.id), studentCode: p.studentCode, reached: p.reached, auto: p.auto || this.settings.forceAuto, items: p.items.length, z: p.pos ? Math.round(p.pos.z) : 0 })),
      answeredCount: this.answersThisQ.size, connectedCount: this.connectedPlayers().length,
      leaderboard: this.leaderboardVisible ? this.leaderboard(10) : null, raceBoard: this.leaderboardVisible ? this.raceBoard(8) : null, teams: this.teamBoard(),
      teamNames: TEAM_NAMES.slice(0, this.settings.teamCount), teamColors: TEAM_COLORS.slice(0, this.settings.teamCount),
      history: this.history, classAccuracy: this.classAccuracy(), arrivals: this.arrivals.length, leaderboardVisible: this.leaderboardVisible, crownBy: this.crownBy,
    };
  }
  pushState(immediate) {
    if (immediate) { clearTimeout(this._stateTimer); this._stateTimer = null; this.io.to(this.hostRoom).emit('state', this.hostState()); return; }
    if (this._stateTimer) return;
    this._stateTimer = setTimeout(() => { this._stateTimer = null; this.io.to(this.hostRoom).emit('state', this.hostState()); }, 300);
  }
}

module.exports = { RaceRoom, TEAM_NAMES };
