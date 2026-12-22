// Màn hình trình chiếu của giáo viên: điều khiển phòng + đường đua 3D trực tiếp (toàn cảnh / nhóm dẫn đầu),
// câu hỏi, đồng hồ, số bạn đã trả lời, biểu đồ đáp án, đáp án và giải thích, bảng xếp hạng, bục vinh quang.
import { io } from '/socket.io/socket.io.esm.min.js';
import * as C from './shared/course.mjs';
import { $, $$, esc, api, toast, icon, copyText, rich, renderMath, confirmBox } from './common.js';
import { RaceScene } from './game3d/raceScene.js';
import { heroPortrait } from './game3d/hero.js';
import { sfx, playMusic, setIntensity, audioSettings, setVolume, setMuted, ensureAudio } from './audio.js';
import { renderQuestionDisplay } from './qrender.js';
import { svg } from './raceui.js';

const code = new URLSearchParams(location.search).get('code');
if (!code) location.href = '/giao-vien';
const MODE_NAMES = { individual: 'Chế độ cá nhân', team: 'Chế độ đồng đội', class: 'Chế độ cả lớp hợp sức' };
const OPT_COLORS = ['#e8455a', '#2f86e8', '#e8a21f', '#23a85d', '#b27cff', '#ff8a3d', '#3bc4ff', '#ff4f8b'];

const scene = new RaceScene($('#stage'), { quality: new URLSearchParams(location.search).get('q') || 'high', host: true });
window.__scene = scene;
let st = null, ph = null, offset = 0, info = null, course = null, courseKey = '', events = [], broken = new Set(), safe = new Set(), taken = new Set(), crownTaken = false;
let camMode = 'leaders', qShown = true, timerInt = null, lastPhaseKey = '';
const serverNow = () => Date.now() + offset;

// sảnh chờ: một hòn đảo nhỏ trên trời
course = C.buildCourse('hammer', 1, 3); scene.setCourse(course);

const socket = io({ transports: ['websocket', 'polling'] });
socket.on('connect', () => socket.emit('host:join', code, (r) => { if (r?.error) { toast(r.error, 'err'); setTimeout(() => { location.href = '/giao-vien'; }, 2000); } }));
socket.on('disconnect', () => toast('Mất kết nối máy chủ – đang kết nối lại…', 'err'));
api(`/api/rooms/${code}/info`).then(r => { info = r; $('#qrImg').src = r.qr; $('#joinHost').textContent = r.url.replace(/^https?:\/\//, '').replace(/\/play.*/, '') + '/play'; $('#bigCode').textContent = r.code; $('#tCode').textContent = r.code; }).catch(e => toast(e.message, 'err'));

socket.on('state', (s) => {
  const prevCount = st?.players.length || 0; st = s;
  $('#tPlayers').textContent = s.connectedCount;
  $('#tAnswered').textContent = `${s.answeredCount}/${s.connectedCount}`;
  $('#tArrived').textContent = `${s.arrivals}/${s.connectedCount}`;
  scene.setRoster(s.players.map(p => ({ id: p.id, name: p.name, look: p.look, team: p.team })));
  if (s.players.length > prevCount && ph?.phase === 'lobby') sfx.join();
  renderSteps(); renderLobby(); renderControls(); renderBoard();
});
socket.on('phase', (p) => { const prev = ph; ph = p; offset = p.serverNow - Date.now(); onPhase(p, prev); });
socket.on('pos', (d) => scene.pushPos(d.t, d.l));
socket.on('tiles', (d) => { (d.broken || []).forEach(id => broken.add(id)); (d.safe || []).forEach(id => safe.add(id)); });
socket.on('picked', (d) => taken.add(d.id));
socket.on('event', (e) => { events.push(e); const i = C.EVENT_INFO[e.type]; if (i) { banner(i.name, i.desc); sfx.event(); } });
socket.on('crown', (d) => { crownTaken = true; banner(`${d.name} chạm vương miện!`, 'Nhà vô địch đường đua'); sfx.fanfare(); const rm = scene.remotes.get(d.id); scene.burst('confetti', rm ? rm.hero.group.position : { x: 0, y: course.endY, z: course.length - 6 }); });
socket.on('fx', (e) => {
  if (e.type === 'arrive' && e.order <= 3) { sfx.arrive(); const p = st?.players.find(x => x.id === e.id); if (p && e.order === 1) banner(e.last ? `${p.name} về đích đầu tiên!` : `${p.name} tới trạm đầu tiên!`, ''); }
  if (e.type === 'item') { const rm = scene.remotes.get(e.id); if (rm) scene.burst('item', rm.hero.group.position); }
});

function renderSteps() {
  if (!st) return;
  $('#tSteps').innerHTML = st.rounds.map((r, i) => `<span class="${i < st.roundIdx ? 'done' : i === st.roundIdx ? 'on' : ''}">${esc(r.name)}${r.count ? ` (${r.count})` : ''}</span>`).join('');
}

// ---------- phòng chờ ----------
function renderLobby() {
  if (!st) return;
  $('#lobby').classList.toggle('hidden', !(ph?.phase === 'lobby'));
  $('#setTitle').textContent = st.setTitle; $('#modeText').textContent = MODE_NAMES[st.settings.mode] + (st.locked ? ' • Phòng đang khóa' : '');
  $('#roundChips').innerHTML = st.rounds.map((r, i) => `<span>${i + 1}. ${esc(r.name)}</span>`).join('');
  const team = st.settings.mode === 'team';
  $('#teamTools').innerHTML = team ? `<button class="btn sm blue" id="autoTeams">Chia đội tự động</button><span class="small">Hoặc chọn đội cho từng học sinh bên dưới.</span>` : '';
  if (team) $('#autoTeams').onclick = () => socket.emit('host:autoTeams');
  $('#plist').innerHTML = st.players.map(p => `<span class="pchip ${p.connected ? '' : 'off'}"><img src="${heroPortrait(p.look, 64)}" alt="">${esc(p.name)}${team ? `<select data-team="${p.id}"><option value="-1">–</option>${st.teamNames.map((n, i) => `<option value="${i}" ${p.team === i ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}<span class="x" data-kick="${p.id}" title="Mời rời phòng">${icon('x', 'ico')}</span></span>`).join('') || '<div class="panel">Đang chờ học sinh tham gia…</div>';
  $$('[data-team]').forEach(s => s.onchange = () => socket.emit('host:setTeam', { id: +s.dataset.team, team: +s.value }));
  $$('[data-kick]').forEach(x => x.onclick = async () => { if (await confirmBox('Mời học sinh này rời phòng? (ví dụ khi tên chưa phù hợp)', 'Mời rời')) socket.emit('host:kick', +x.dataset.kick); });
}
$('#copyLink').onclick = () => info && copyText(info.url).then(() => toast('Đã sao chép link tham gia', 'ok'));
const zoomQr = () => { if (!info) return; const d = document.createElement('div'); d.className = 'qr-full'; d.innerHTML = `<img src="${info.qr}" alt="QR"><div class="code">${info.code}</div><div>${esc(info.url)}</div><div class="small">Bấm vào bất kỳ đâu để đóng</div>`; d.onclick = () => d.remove(); document.body.appendChild(d); };
$('#zoomQr').onclick = zoomQr; $('#qrImg').onclick = zoomQr;

// ---------- nút điều khiển ----------
function renderControls() {
  if (!st) return; const p = ph?.phase || st.phase; const c = $('#controls');
  const b = (id, cls, ic, txt, show = true) => show ? `<button class="btn sm ${cls}" id="${id}">${icon(ic)}${txt}</button>` : '';
  const live = !['lobby', 'ended', 'final'].includes(p);
  const nextTxt = { question: 'Công bố đáp án', run: 'Câu tiếp theo', intro: 'Bỏ qua giới thiệu', round_intro: 'Vào câu hỏi', round_end: 'Vòng tiếp theo' }[p];
  const evOpts = ph?.round && p === 'run' ? C.EVENTS_BY_ROUND[ph.round.type].map(k => `<option value="${k}">${esc(C.EVENT_INFO[k].name)}</option>`).join('') : '';
  const html = [
    b('cStart', 'green', 'play', 'Bắt đầu', p === 'lobby'),
    b('cLock', 'ghost', st.locked ? 'unlock' : 'lock', st.locked ? 'Mở khóa' : 'Khóa phòng', !['ended', 'final'].includes(p)),
    b('cPause', 'ghost', 'pause', 'Tạm dừng', !st.paused && live),
    b('cResume', 'gold', 'play', 'Tiếp tục', st.paused),
    b('cNext', 'blue', 'next', nextTxt || 'Tiếp theo', !!nextTxt && !st.paused),
    b('cExtend', 'ghost', 'plus', 'Thêm 15 giây', p === 'run' && !!ph?.runUntil),
    live ? `<label class="tgl"><input type="checkbox" id="cAuto" ${st.settings.autoAdvance ? 'checked' : ''}><span>Tự chuyển câu</span></label>` : '',
    live || p === 'lobby' ? `<label class="tgl"><input type="checkbox" id="cForce" ${st.settings.forceAuto ? 'checked' : ''}><span>Tự động điều khiển cả lớp</span></label>` : '',
    evOpts ? `<select class="input sm-sel" id="cEvent"><option value="">Tạo sự kiện bất ngờ…</option>${evOpts}</select>` : '',
    b('cSkip', 'ghost', 'next', 'Bỏ qua vòng', live && p !== 'intro'),
    b('cBoard', 'ghost', 'trophy', st.leaderboardVisible ? 'Ẩn bảng xếp hạng' : 'Hiện bảng xếp hạng', p !== 'lobby'),
    b('cQ', 'ghost', 'eye', qShown ? 'Thu nhỏ câu hỏi' : 'Hiện câu hỏi', p === 'run'),
    b('cSound', 'ghost', audioSettings.muted ? 'mute' : 'sound', audioSettings.muted ? 'Bật âm thanh' : 'Tắt âm thanh'),
    b('cFull', 'ghost', 'full', 'Toàn màn hình'),
    b('cEnd', 'red', 'stop', 'Kết thúc', live),
    b('cReport', 'gold', 'report', 'Xem báo cáo', ['final', 'ended'].includes(p)),
    b('cFinish', 'ghost', 'x', 'Đóng phòng', p === 'final'),
  ].join('');
  if (html === c._html) return; c._html = html; c.innerHTML = html;
  const on = (id, fn) => { const e = $('#' + id); if (e) e.onclick = fn; };
  const ack = (r) => { if (r?.error) toast(r.error, 'err'); };
  on('cStart', () => { ensureAudio(); socket.emit('host:start', ack); });
  on('cLock', () => socket.emit('host:lock', !st.locked));
  on('cPause', () => socket.emit('host:pause'));
  on('cResume', () => socket.emit('host:resume'));
  on('cNext', () => socket.emit('host:next', ack));
  on('cExtend', () => socket.emit('host:extend', 15));
  on('cSkip', async () => { if (await confirmBox('Bỏ qua phần còn lại của vòng này?', 'Bỏ qua')) socket.emit('host:skipRound'); });
  on('cBoard', () => socket.emit('host:leaderboard', !st.leaderboardVisible));
  on('cQ', () => { qShown = !qShown; $('#qpanel').classList.toggle('mini', !qShown); renderControls(); });
  on('cSound', () => { setMuted(!audioSettings.muted); renderControls(); });
  on('cFull', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); });
  on('cEnd', async () => { if (await confirmBox('Kết thúc cuộc đua và trao giải ngay?', 'Kết thúc')) socket.emit('host:end'); });
  on('cReport', () => { window.open(`/giao-vien#bao-cao-${st.sessionId}`, '_blank'); });
  on('cFinish', async () => { if (await confirmBox('Đóng phòng? Học sinh sẽ không vào lại được nữa.', 'Đóng phòng')) socket.emit('host:finish'); });
  const a = $('#cAuto'); if (a) a.onchange = () => socket.emit('host:auto', a.checked);
  const f = $('#cForce'); if (f) f.onchange = () => socket.emit('host:forceAuto', f.checked);
  const e = $('#cEvent'); if (e) e.onchange = () => { if (e.value) socket.emit('host:event', e.value, ack); e.value = ''; };
}
let idleT = 0; addEventListener('mousemove', () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 4000); });

// ---------- bảng xếp hạng ----------
function renderBoard() {
  const el = $('#sideBoard'); if (!st) return;
  const show = st.leaderboardVisible && ph && !['lobby', 'final', 'ended', 'question'].includes(ph.phase) && st.leaderboard;
  el.classList.toggle('hidden', !show); document.body.classList.toggle('board', !!show); if (!show) return;
  const row = (p, v, sub) => `<div class="lb-row"><span class="r">${p.rank}</span><img src="${heroPortrait((st.players.find(x => x.id === p.id) || {}).look || {}, 64)}" alt=""><span class="grow">${esc(p.name)}</span><b>${v}</b>${sub || ''}</div>`;
  el.innerHTML = `${st.teams ? `<h3>Đồng đội</h3>${st.teams.map((t, i) => `<div class="lb-row"><span class="r" style="background:${t.color}">${i + 1}</span><span class="grow">${esc(t.name)}</span><b>${t.avg}</b></div>`).join('')}` : ''}
    <h3>Điểm kiến thức</h3>${st.leaderboard.slice(0, 8).map(p => row(p, p.knowledge)).join('')}
    <h3 style="margin-top:10px">Đường đua</h3>${(st.raceBoard || []).slice(0, 5).map(p => row(p, p.race)).join('')}
    <div class="small" style="margin-top:6px">Điểm kiến thức chỉ tính từ câu trả lời. Điểm đường đua là thành tích vui khi chạy.</div>`;
}

// ---------- các bước ----------
function onPhase(p, prev) {
  if (p.round && `${p.round.roundIdx}:${p.round.seed}` !== courseKey) {
    courseKey = `${p.round.roundIdx}:${p.round.seed}`;
    course = C.buildCourse(p.round.type, p.round.stations, p.round.seed); scene.setCourse(course);
    events = p.round.events.slice(); broken = new Set(p.round.broken); safe = new Set(p.round.safe); taken = new Set(p.round.taken); crownTaken = !!p.round.crownBy;
    buildTrack();
  }
  document.body.dataset.phase = p.phase;
  const key = `${p.phase}:${p.qIndex}:${p.roundIdx}:${p.paused}`; const fresh = key !== lastPhaseKey; lastPhaseKey = key;
  $('#tAnsweredBox').classList.toggle('hidden', p.phase !== 'question');
  $('#tArrivedBox').classList.toggle('hidden', p.phase !== 'run');
  $('#hTrack').classList.toggle('hidden', !['run', 'question', 'round_end'].includes(p.phase));
  $('#camSwitch').classList.toggle('hidden', p.phase !== 'run');
  $('#center').classList.add('hidden');
  if (p.paused) { showCenter(`<h2>Tạm dừng</h2><p>Trò chơi đang tạm dừng. Bấm "Tiếp tục" khi lớp sẵn sàng.</p>`); renderControls(); return; }
  if (!fresh) { renderControls(); renderBoard(); return; }
  switch (p.phase) {
    case 'lobby': playMusic('lobby'); $('#qpanel').classList.add('hidden'); break;
    case 'intro': playMusic('start'); $('#qpanel').classList.add('hidden'); banner('Cuộc đua bắt đầu!', p.rounds.map(r => r.name).join(' • ')); break;
    case 'round_intro': { $('#qpanel').classList.add('hidden'); const i = C.ROUNDS[p.round.type]; playMusic(i.music); banner(`Vòng ${p.roundIdx + 1}: ${i.name}`, i.desc); sfx.drumroll(1.5); break; }
    case 'question': showQuestion(p); sfx.event(); break;
    case 'run': showReveal(p); playMusic(p.station >= p.round.stations - 1 ? 'tension' : C.ROUNDS[p.round.type].music); sfx.gate(); break;
    case 'round_end': { $('#qpanel').classList.add('hidden'); const r = p.result || {}; sfx.applause(3); showCenter(`<h2>Hoàn thành vòng: ${esc(r.name || '')}</h2>
      <div class="podium">${[1, 0, 2].map(i => r.ranking?.[i] ? `<div class="pd p${i + 1}"><img src="${heroPortrait((st?.players.find(x => x.id === r.ranking[i].id) || {}).look || {}, 96)}" alt=""><div class="nm">${esc(r.ranking[i].name)}</div><div class="blk">${i + 1}</div></div>` : '<div class="pd empty"></div>').join('')}</div>
      <p>${r.finished || 0}/${r.total || 0} học sinh đã về đích. ${p.last ? 'Chuẩn bị lễ trao giải!' : 'Vòng tiếp theo sắp bắt đầu…'}</p>`); scene.burst('confetti', { x: 0, y: course.endY, z: course.finish.z0 + 4 }); break; }
    case 'final': showFinal(p); break;
    case 'ended': $('#qpanel').classList.add('hidden'); showCenter(`<h2>Buổi chơi đã kết thúc</h2><p>Kết quả đã được lưu. Thầy cô có thể xem báo cáo chi tiết và xuất Excel, CSV, PDF.</p><button class="btn gold" onclick="window.open('/giao-vien#bao-cao-${st?.sessionId}','_blank')">Xem báo cáo</button>`); break;
  }
  renderControls(); renderBoard();
}
function showCenter(html) { const c = $('#center'); c.innerHTML = html; c.classList.remove('hidden'); }
function banner(t, s) { const b = document.createElement('div'); b.className = 'race-banner'; b.innerHTML = `<div class="t">${esc(t)}</div>${s ? `<div class="s">${esc(s)}</div>` : ''}`; $('#bigBanner').appendChild(b); setTimeout(() => b.classList.add('out'), 3600); setTimeout(() => b.remove(), 4200); }

function showQuestion(p) {
  const q = p.question; const el = $('#qpanel'); qShown = true; el.classList.remove('mini', 'hidden');
  const opts = ['single', 'media', 'multiple'].includes(q.type) ? `<div class="opts host-opts">${q.options.map((o, i) => `<div class="opt" style="--oc:${OPT_COLORS[i % 8]}"><span class="key">${String.fromCharCode(65 + i)}</span><span class="rich">${rich(o.text, { inline: true })}</span></div>`).join('')}</div>` : q.type === 'truefalse' ? '<div class="tf-row"><div class="opt t">Đúng</div><div class="opt f">Sai</div></div>' : '';
  el.innerHTML = `<div class="qmeta"><span class="badge gold">Câu ${p.qNumber}/${p.qGrand} • Trạm ${p.station + 1}</span><span class="badge l${q.level}">${{ 1: 'Nhận biết', 2: 'Thông hiểu', 3: 'Vận dụng' }[q.level] || ''}</span><div class="grow"></div>
    <div class="answer-count"><b id="qAns">0/0</b>đã trả lời</div><div class="timer-ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="3.5"/><circle id="ring" cx="18" cy="18" r="15.5" fill="none" stroke="#ffd23f" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="97.4" stroke-dashoffset="0"/></svg><div class="n" id="ringN"></div></div></div>
    <div id="qDisp"></div>${opts}<div class="small center" style="margin-top:6px">Học sinh trả lời trên thiết bị của mình. Nhân vật đang chờ an toàn tại trạm tri thức.</div>`;
  renderQuestionDisplay($('#qDisp'), q);
  clearInterval(timerInt);
  const tick = () => {
    const total = p.deadline - p.startsAt; const left = Math.max(0, p.deadline - serverNow());
    const r = $('#ring'); if (!r || ph.phase !== 'question') return clearInterval(timerInt);
    r.style.strokeDashoffset = 97.4 * (1 - left / total); r.style.stroke = left < 5000 ? '#ff5f6d' : '#ffd23f'; $('#ringN').textContent = Math.ceil(left / 1000);
    if (st) $('#qAns').textContent = `${st.answeredCount}/${st.connectedCount}`;
  };
  tick(); timerInt = setInterval(tick, 250);
}
function showReveal(p) {
  const s = p.summary; const el = $('#qpanel'); if (!s || !p.question) { el.classList.add('hidden'); return; }
  const q = p.question; el.classList.remove('hidden', 'mini'); qShown = true;
  const d = s.dist; let cols = [];
  if (['single', 'media', 'multiple'].includes(q.type)) cols = q.options.map((o, i) => ({ k: String.fromCharCode(65 + i), v: d.counts[o.id] || 0, ok: s.reveal?.correct?.includes(o.id), c: OPT_COLORS[i % 8] }));
  else if (q.type === 'truefalse') cols = [{ k: 'Đúng', v: d.counts.true || 0, ok: s.reveal?.correct === true || s.reveal?.correct?.[0] === true, c: '#23a85d' }, { k: 'Sai', v: d.counts.false || 0, ok: s.reveal?.correct === false, c: '#e8455a' }];
  else cols = [{ k: 'Đúng', v: d.correct, ok: true, c: '#23a85d' }, { k: 'Một phần', v: d.partial, c: '#e8a21f' }, { k: 'Chưa đúng', v: d.wrong, c: '#e8455a' }, ...(d.pending ? [{ k: 'Chờ chấm', v: d.pending, c: '#8f7bff' }] : [])];
  cols.push({ k: 'Chưa trả lời', v: d.noAnswer, c: '#7a86b8' });
  const max = Math.max(1, ...cols.map(c => c.v));
  el.innerHTML = `<div class="qmeta"><span class="badge gold">Câu ${p.qNumber}/${p.qGrand} • Đáp án</span><div class="grow"></div><div class="answer-count"><b>${s.correctRate}%</b>trả lời đúng</div></div>
    <div class="q-text rich mini-q">${rich(q.text || '', { inline: false })}</div>
    <div class="dist">${cols.map(c => `<div class="col"><span class="v">${c.v}</span><i style="height:${c.v / max * 100}%;background:${c.c};${c.ok ? 'outline:4px solid #8dffb8' : ''}"></i><span class="k">${esc(c.k)}${c.ok ? ' ✓' : ''}</span></div>`).join('')}</div>
    <div class="explain"><b>Đáp án đúng:</b> <span class="rich">${rich(s.answerText || '', { inline: true })}</span>${s.explanation ? `<div class="rich" style="margin-top:6px">${rich(s.explanation)}</div>` : ''}</div>
    ${s.unity ? '<div class="unity-msg">Cả lớp đạt mục tiêu! Cổng mở cho tất cả và cầu vồng đoàn kết xuất hiện.</div>' : ''}
    ${s.teamBonus?.length ? `<div class="unity-msg">Đội nhận khiên bong bóng: ${s.teamBonus.map(i => esc(p.teamNames[i])).join(', ')}</div>` : ''}`;
  renderMath(el);
  // tự thu nhỏ sau một lúc để lớp xem cuộc đua
  setTimeout(() => { if (ph === p && qShown) { qShown = false; el.classList.add('mini'); renderControls(); } }, 9000);
}
function showFinal(p) {
  $('#qpanel').classList.add('hidden'); playMusic('victory'); sfx.fanfare(); setTimeout(() => sfx.applause(4), 800);
  const tt = (p.titles || []).map(t => `<div class="ttl"><img src="${heroPortrait((st?.players.find(x => x.id === t.ids[0]) || {}).look || {}, 96)}" alt=""><div><div class="tn">${svg('crown')} ${esc(t.title)}</div><div class="nm">${esc(t.names.join(', '))}</div><div class="small">${esc(t.value)}</div></div></div>`).join('');
  showCenter(`<h2>Lễ trao giải Đường Đua Tri Thức</h2>
    <div class="titles-grid">${tt || '<p>Cảm ơn cả lớp đã tham gia!</p>'}</div>
    <div class="goal ${p.goalReached ? 'ok' : ''}">Độ chính xác cả lớp: <b>${p.classAccuracy}%</b> (mục tiêu ${p.classGoal}%) ${p.goalReached ? '– Cả lớp đã đạt mục tiêu, tuyệt vời!' : '– Cả lớp đã cố gắng rất nhiều, lần sau sẽ còn tốt hơn!'}</div>`);
  for (let i = 0; i < (p.goalReached ? 4 : 1); i++) setTimeout(() => scene.burst('confetti', { x: (Math.random() - 0.5) * 10, y: course.endY + 2, z: course.finish.z0 + 6 }), i * 700);
}

// ---------- thanh tiến độ & camera ----------
function buildTrack() { $('#hMarks').innerHTML = course.stations.map(s => `<i style="left:${s.z0 / course.length * 100}%"></i>`).join('') + `<i class="fin" style="left:${course.finish.lineZ / course.length * 100}%"></i>`; }
let dotsT = 0;
function updateTrack() {
  if (performance.now() - dotsT < 300 || $('#hTrack').classList.contains('hidden')) return; dotsT = performance.now();
  const box = $('#hDots'); box.innerHTML = [...scene.remotes.values()].filter(r => r.hero.group.visible).map(r => `<b class="o" style="left:${Math.max(0, Math.min(1, r.hero.group.position.z / course.length)) * 100}%"></b>`).join('');
}
$$('#camSwitch button').forEach(b => b.onclick = () => { camMode = b.dataset.cam; $$('#camSwitch button').forEach(x => x.classList.toggle('on', x === b)); });
function camera() {
  if (!ph || ph.phase === 'lobby') return { mode: 'orbit', at: { x: 0, y: 0, z: 5 }, r: 16, h: 7 };
  if (ph.phase === 'round_intro') return { mode: 'flyover', k: Math.min(1, (performance.now() - (camera.t0 ||= performance.now())) / Math.max(2000, (ph.duration || 7000) - 600)) };
  camera.t0 = 0;
  if (ph.phase === 'question' || ph.phase === 'intro') { const s = course.stations[Math.max(0, ph.station)] || course.stations[0]; return { mode: 'orbit', at: { x: 0, y: s.y, z: s.z0 + 5 }, r: 15, h: 8 }; }
  if (ph.phase === 'round_end' || ph.phase === 'final' || ph.phase === 'ended') return { mode: 'orbit', at: { x: 0, y: course.finish.y, z: course.finish.z0 + 5 }, r: 14, h: 6 };
  const vis = [...scene.remotes.values()].filter(r => r.hero.group.visible).map(r => r.hero.group.position);
  if (!vis.length || camMode === 'overview') { const s = course.stations[Math.max(0, ph.station)]; const z0 = s ? s.z0 : 0; const nx = course.stations[ph.station + 1]; return { mode: 'overview', z0, z1: nx ? nx.z1 : course.length }; }
  const zs = vis.map(v => v.z).sort((a, b) => b - a); const pick = camMode === 'last' ? zs.slice(-5) : zs.slice(0, 5); const z = pick.reduce((a, b) => a + b, 0) / pick.length;
  return { mode: 'leaders', z, x: 0 };
}
let lastT = performance.now();
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now(); const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  const t = ph?.round ? (serverNow() - ph.round.roundStart) / 1000 : now / 1000;
  scene.update({ dt, serverNow: serverNow(), t, st: { gateOpen: gateSet(), secretOpen: new Set(), broken, safe, hint: new Set(), taken, events, crownTaken }, local: null, cam: camera(), hideTags: ph?.phase === 'lobby' });
  updateTrack();
  if (ph?.phase === 'run' && ph.runUntil) { $('#tTimerBox').classList.remove('hidden'); $('#tTimer').textContent = `${Math.ceil(Math.max(0, ph.runUntil - serverNow()) / 1000)} giây`; } else $('#tTimerBox').classList.add('hidden');
  if (ph?.round && st) setIntensity(Math.min(1, (st.arrivals || 0) / Math.max(1, st.connectedCount)));
}
// màn hình trình chiếu: cổng hiển thị mở khi đang chạy (mỗi học sinh có cổng riêng trên máy của mình)
function gateSet() { const s = new Set(); if (!ph || !course) return s; const lim = ph.phase === 'run' ? ph.station + 1 : ph.phase === 'round_end' ? 99 : ph.station; for (let i = 0; i < Math.min(lim, course.stations.length); i++) s.add(i); return s; }
requestAnimationFrame(loop);
$('#qpanel').addEventListener('click', () => { if ($('#qpanel').classList.contains('mini')) { qShown = true; $('#qpanel').classList.remove('mini'); renderControls(); } });
