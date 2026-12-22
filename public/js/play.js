// Thiết bị học sinh: tham gia không cần tài khoản, tạo nhân vật, điều khiển nhân vật trên đường đua 3D,
// trả lời câu hỏi tại trạm tri thức, nhặt vàng và vật phẩm, gặp sự kiện bất ngờ.
// Nhân vật được mô phỏng ngay trên máy (60 lần/giây) để mượt; máy chủ kiểm tra mọi vị trí, cổng, điểm và vật phẩm.
import { io } from '/socket.io/socket.io.esm.min.js';
import * as C from './shared/course.mjs';
import { $, $$, esc, api, toast, modal, rich, renderMath } from './common.js';
import { sfx, playMusic, ensureAudio, audioSettings, setMuted, setVolume, setCalm, setDuck, setIntensity } from './audio.js';
import { renderAnswerUI, questionHeader } from './qrender.js';
import { svg, ITEM_NAMES, mountCustomizer, savedLook } from './raceui.js';

const qs = new URLSearchParams(location.search);
let code = qs.get('code') || ''; const practice = qs.get('tuhoc') || qs.get('practice') || '';
let meta = null, sock = null, myKey = null, me = null, ph = null, offset = 0, roster = [];
let scene = null, course = null, courseKey = '', RS = null;
let ch = null, mem = {}, events = [], extra = [], broken = new Set(), safe = new Set(), taken = new Set(), pendingPick = new Set(), crownTaken = false;
let cp = 0, maxZ = 0, lastSafe = null, respawning = false, lastTile = null, getupT = 0, slipT = 0, celebrate = false, clockStart = 0, clockOff = 0;
let qUI = null, qIdx = -1, submitted = false, lastResult = null, timerInt = null, mapOpen = false, mapUntil = 0;
const keyFor = (c) => `dd_key_${c}`;
const ENCOURAGE = ['Không sao cả! Mỗi lần sai là một lần học thêm điều mới.', 'Cố lên! Câu sau em sẽ làm được.', 'Cùng xem lời giải nhé – cổng sẽ mở ngay thôi!', 'Gần đúng rồi! Đọc kỹ phần giải thích nào.', 'Tri thức tích lũy từng chút một – tiếp tục chạy nào!'];
const serverNow = () => Date.now() + offset;
const icoFill = (root = document) => $$('[data-ico]', root).forEach(i => { i.outerHTML = svg(i.dataset.ico); });
icoFill();

api('/api/meta').then(m => { meta = m; if (!$('#stepHero').classList.contains('hidden')) showProfile(); });
import('./game3d/raceScene.js').then(m => { RS = m; }).catch(e => console.warn('Không tải được đồ họa 3D', e));

// ---------------- bước tham gia ----------------
$('#inCode').value = code;
$('#btnCode').onclick = checkCode;
$('#inCode').addEventListener('keydown', e => { if (e.key === 'Enter') checkCode(); });
let cust = null, roomInfo = null;
async function checkCode() {
  ensureAudio();
  code = $('#inCode').value.replace(/\D/g, '');
  if (code.length !== 6) return toast('Mã phòng gồm 6 chữ số', 'err');
  const r = await api(`/api/public/room/${code}`).catch(() => ({}));
  if (!r.exists) return toast('Không tìm thấy phòng. Kiểm tra lại mã nhé.', 'err');
  history.replaceState(null, '', `/play?code=${code}`);
  if (localStorage.getItem(keyFor(code))) return connect({ key: localStorage.getItem(keyFor(code)) });
  if (r.locked) return toast('Phòng đã khóa. Nhờ giáo viên mở khóa nhé.', 'err');
  roomInfo = r; showProfile();
}
function showProfile() {
  $('#stepCode').classList.add('hidden'); $('#stepHero').classList.remove('hidden');
  $('#roomTitle').textContent = roomInfo?.title || '';
  if (roomInfo?.requireStudentCode) { $('#codeLbl').textContent = 'Mã học sinh (bắt buộc)'; $('#inSid').placeholder = 'Nhập mã học sinh'; }
  $('#inName').value = $('#inName').value || localStorage.getItem('dd_name') || '';
  if (meta && !cust) cust = mountCustomizer($('#custBox'), meta.looks, savedLook());
  if (practice && meta) {
    $('#practiceRounds').classList.remove('hidden');
    $('#roundPick').innerHTML = Object.entries(meta.rounds).map(([k, r]) => `<button type="button" class="on" data-v="${k}">${esc(r.name)}</button>`).join('');
    $$('#roundPick button').forEach(b => b.onclick = () => { b.classList.toggle('on'); if (!$$('#roundPick .on').length) b.classList.add('on'); });
  }
}
if (practice) {
  api(`/api/practice/${encodeURIComponent(practice)}`).then(p => { roomInfo = { title: `Tự luyện: ${p.title}` }; $('#stepCode').classList.add('hidden'); showProfile(); }).catch(e => toast(e.message, 'err'));
} else if (code.length === 6) checkCode();
$('#btnJoin').onclick = () => {
  ensureAudio();
  const name = $('#inName').value.trim(); if (!name) return toast('Em hãy nhập họ tên nhé', 'err');
  localStorage.setItem('dd_name', name);
  const look = cust ? cust.get() : savedLook();
  if (practice) return connect({ solo: true, name, look, studentCode: $('#inSid').value.trim(), rounds: $$('#roundPick .on').map(b => b.dataset.v) });
  connect({ name, studentCode: $('#inSid').value.trim(), look });
};

function connect(data) {
  if (sock) sock.disconnect();
  sock = io({ transports: ['websocket', 'polling'], reconnectionDelay: 500, reconnectionDelayMax: 3000 });
  let first = true;
  sock.on('connect', () => {
    if (data.solo) {
      if (!first) { showOverlay(`<h2>Mất kết nối</h2><p>Phiên tự luyện đã dừng. Em hãy bắt đầu lại nhé.</p><button class="btn gold" onclick="location.reload()">Chơi lại</button>`); return; }
      sock.emit('solo:join', { practiceCode: practice, name: data.name, look: data.look, studentCode: data.studentCode, rounds: data.rounds }, (r) => { if (r.error) { toast(r.error, 'err'); return; } myKey = r.key; enterGame(r.playerId); });
    } else {
      const payload = first ? { code, ...data } : { code, key: myKey };
      sock.emit('player:join', payload, (r) => {
        if (r.error) { if (data.key && first) { localStorage.removeItem(keyFor(code)); location.reload(); return; } toast(r.error, 'err'); return; }
        myKey = r.key; localStorage.setItem(keyFor(code), r.key); if (first) enterGame(r.playerId); else toast('Đã kết nối lại', 'ok');
        first = false;
      });
      return;
    }
    first = false;
  });
  sock.on('disconnect', () => { if (ph?.phase !== 'ended') toast('Mất kết nối… đang thử kết nối lại', 'err'); });
  sock.on('kicked', (d) => { localStorage.removeItem(keyFor(code)); showOverlay(`<h2>Đã rời phòng</h2><p>${esc(d.reason)}</p><button class="btn gold" onclick="location.href='/play'">Tham gia lại</button>`); sock.disconnect(); });
  sock.on('phase', onPhase);
  sock.on('self', (s) => { const first = !me; me = s; offset = s.serverNow - Date.now(); renderHud(); if (ph?.phase === 'lobby' && (first || $('#ov .lobby-card h2')?.textContent !== `Chào ${s.name}!`)) { showOverlay(lobbyHtml(), 'lobby'); bindLobby(); } if (first && scene?.local) scene.local.setLook(s.look); });
  sock.on('roster', (list) => { roster = list; scene?.setRoster(list); });
  sock.on('pos', (d) => scene?.pushPos(d.t, d.l));
  sock.on('snap', (p) => { if (!ch) return; Object.assign(ch, C.newChar(p.x, p.y, p.z)); mem = {}; if (p.reason === 'portal') { scene?.burst('item', p); sfx.magic(); } });
  sock.on('tiles', (d) => { (d.broken || []).forEach(id => { broken.add(id); sfx.slip(); }); (d.safe || []).forEach(id => safe.add(id)); });
  sock.on('picked', (d) => { taken.add(d.id); pendingPick.delete(d.id); });
  sock.on('gotPick', (d) => { if (d.kind === 'coin') { sfx.coin(); scene?.burst('coin', ch); } else { sfx.chest(); scene?.burst('gift', ch); if (d.item) popText(`+ ${ITEM_NAMES[d.item]}`, 'gold'); else popText('+3 vàng', 'gold'); } });
  sock.on('event', (e) => { events.push(e); extra = C.eventBoxes(course, events); announceEvent(e); });
  sock.on('crown', (d) => { crownTaken = true; banner(d.id === me?.id ? 'EM ĐÃ CHẠM VƯƠNG MIỆN!' : `${d.name} chạm vương miện!`, 'Nhà vô địch đường đua', 'gold'); sfx.fanfare(); scene?.burst('confetti', ch || { x: 0, y: 0, z: 0 }); });
  sock.on('arrived', (d) => { sfx.arrive(); popText(d.last ? `Về đích hạng ${d.order}!` : `Tới trạm – hạng ${d.order}`, 'green'); popText(`+${d.points} điểm đường đua`, 'gold'); if (d.last) { celebrate = true; sfx.cheer(); scene?.burst('confetti', ch); } });
  sock.on('result', onResult);
  sock.on('fxp', (d) => { if (d.type === 'item' && d.id !== me?.id) { const rm = scene?.remotes.get(d.id); if (rm) scene.burst('item', rm.hero.group.position); } });
  sock.on('final', (d) => showFinal(d));
}

// ---------------- vào trò chơi ----------------
let started = false;
async function enterGame(playerId) {
  $('#joinView').classList.add('hidden'); $('#gameView').classList.remove('hidden');
  cust?.destroy();
  if (!RS) RS = await import('./game3d/raceScene.js');
  if (!scene) {
    scene = new RS.RaceScene($('#stage'));
    scene.setLocal(cust ? cust.get() : savedLook(), playerId); scene.setRoster(roster);
    setupInput();
    if (!started) { started = true; requestAnimationFrame(loop); }
    if (ph) { const p = ph; ph = null; courseKey = ''; onPhase(p); }
  }
  if ('wakeLock' in navigator) navigator.wakeLock.request('screen').catch(() => {});
}

// ---------------- các bước của trò chơi ----------------
function onPhase(p) {
  const prev = ph; ph = p; offset = p.serverNow - Date.now();
  // đường đua mới
  if (p.round && `${p.round.roundIdx}:${p.round.seed}` !== courseKey) {
    courseKey = `${p.round.roundIdx}:${p.round.seed}`;
    course = C.buildCourse(p.round.type, p.round.stations, p.round.seed);
    events = p.round.events.slice(); extra = C.eventBoxes(course, events); broken = new Set(p.round.broken); safe = new Set(p.round.safe); taken = new Set(p.round.taken); crownTaken = !!p.round.crownBy;
    pendingPick.clear(); cp = 0; maxZ = 0; lastTile = null; celebrate = false;
    const sp = C.spawnPoint(course, Math.max(0, p.station), (me?.slot ?? 0) % 66); ch = C.newChar(sp.x, sp.y, sp.z); mem = {}; lastSafe = { ...sp };
    scene?.setCourse(course); buildTrack();
  } else if (!p.round && scene && !scene.course) { // sảnh chờ: một hòn đảo nhỏ để nhân vật đứng
    course = C.buildCourse(p.rounds?.[0]?.type || 'hammer', 1, 7); scene.setCourse(course); const sp = C.spawnPoint(course, 0, 27); ch = C.newChar(sp.x, sp.y, sp.z);
  }
  document.body.dataset.phase = p.phase;
  const titleR = p.round ? `Vòng ${p.roundIdx + 1}/${p.rounds.length}: ${p.round.name}` : 'Đường Đua Tri Thức';
  $('#hRound').textContent = titleR;
  $('#hStation').textContent = p.round && p.station >= 0 ? (p.phase === 'round_end' ? 'Hoàn thành vòng' : `Trạm ${p.station + 1}/${p.round.stations}`) : '';
  if (p.paused) { showOverlay(`<h2>Tạm dừng</h2><p>Giáo viên đang tạm dừng trò chơi. Em chờ một chút nhé.</p>`, 'pause'); setDuck(true); return; }
  if (prev?.paused && !p.paused) hideOverlay();
  setDuck(false);
  switch (p.phase) {
    case 'lobby': playMusic('lobby'); showOverlay(lobbyHtml(), 'lobby'); bindLobby(); break;
    case 'intro': playMusic('start'); hideOverlay(); banner('Cuộc đua sắp bắt đầu!', p.rounds.map(r => r.name).join(' • '), 'gold'); break;
    case 'round_intro': {
      hideOverlay(); hideQuestion(); playMusic(C.ROUNDS[p.round.type].music); setIntensity(0);
      const info = C.ROUNDS[p.round.type];
      showOverlay(`<div class="round-card"><div class="rn">Vòng ${p.roundIdx + 1}</div><h2>${esc(info.name)}</h2><p>${esc(info.desc)}</p><div class="tips">${tipsFor(p.round.type)}</div></div>`, 'round');
      setTimeout(() => { if (ph.phase === 'round_intro') hideOverlay(); }, Math.max(2000, (p.duration || 6000) - 1800));
      break;
    }
    case 'question': hideOverlay(); showQuestion(p); break;
    case 'run': {
      hideOverlay();
      if (prev?.phase === 'question') { setTimeout(() => { if (ph.phase === 'run') hideQuestion(); }, lastResult ? 4200 : 300); sfx.whoosh(); }
      else hideQuestion();
      playMusic(p.round && p.station >= p.round.stations - 1 ? 'tension' : C.ROUNDS[p.round.type].music);
      break;
    }
    case 'round_end': hideQuestion(); showRoundEnd(p); break;
    case 'final': hideQuestion(); playMusic('victory'); break;
    case 'ended': hideQuestion(); if (!$('#ov').classList.contains('final')) showOverlay(`<h2>Buổi chơi đã kết thúc</h2><p>Cảm ơn em đã tham gia Đường Đua Tri Thức!</p>`, 'end'); localStorage.removeItem(keyFor(code)); break;
  }
}
const lobbyHtml = () => `<div class="lobby-card panel fancy"><h2>Chào ${esc(me?.name || 'em')}!</h2><p>Em đã vào phòng. Hãy chờ giáo viên bắt đầu cuộc đua nhé.</p>
  ${me?.team ? `<p>Em thuộc <b style="color:${me.team.color}">${esc(me.team.name)}</b></p>` : ''}
  <div class="row" style="justify-content:center"><button class="btn blue" id="btnLook">Đổi trang phục</button><button class="btn ghost" id="btnHow">Cách chơi</button></div>
  <div class="how small muted">Máy tính: W A S D hoặc phím mũi tên để chạy • Space để nhảy • E dùng vật phẩm • Q lao người • kéo chuột để xoay camera.<br>Điện thoại: cần điều khiển bên trái • nút nhảy, vật phẩm, lao người bên phải.</div></div>`;
function bindLobby() {
  const b = $('#btnLook'); if (!b) return;
  b.onclick = () => {
    if (!meta) return; let cur = me?.look || savedLook();
    const m = modal(`<header><h3>Đổi trang phục</h3><button class="btn sm ghost" data-close>Đóng</button></header><div id="mCust"></div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn gold" id="mSave">Lưu</button></div>`, { wide: true });
    const c = mountCustomizer($('#mCust', m.el), meta.looks, cur, (l) => { cur = l; });
    $('#mSave', m.el).onclick = () => { sock.emit('player:look', cur); scene?.local?.setLook(cur); c.destroy(); m.close(); sfx.upgrade(); };
  };
  $('#btnHow').onclick = () => modal(`<header><h3>Cách chơi</h3><button class="btn sm ghost" data-close>Đóng</button></header>
    <ol class="how-list"><li>Tại mỗi <b>trạm tri thức</b>, câu hỏi hiện trên máy của em. Nhân vật đứng yên ở vùng an toàn nên em cứ bình tĩnh đọc kỹ.</li>
    <li>Trả lời đúng: <b>cổng mở ngay</b> và em có thể nhận gợi ý, bản đồ hay vật phẩm. Chưa đúng: em xem giải thích, cổng mở sau vài giây – không ai bị loại.</li>
    <li>Chạy qua chướng ngại vật tới trạm kế tiếp. Rơi xuống thì quay lại điểm kiểm tra gần nhất, không bị trừ điểm.</li>
    <li><b>Điểm kiến thức</b> chỉ tính từ câu trả lời. Điểm đường đua, vàng và vật phẩm là phần thưởng vui, không ảnh hưởng điểm kiến thức.</li></ol>`);
}
function tipsFor(t) {
  return {
    hammer: 'Canh nhịp búa rồi chạy qua. Bị búa đánh trúng thì rơi xuống đệm mềm và quay lại điểm kiểm tra.',
    bridge: 'Ô có viền vàng là gợi ý đường an toàn khi em trả lời đúng. Ô xanh là ô bạn khác đã thử an toàn.',
    balls: 'Nấp sau cột chắn và né sang hai bên. Khiên bong bóng giúp em không bị bóng hất văng.',
    maze: 'Nhấn M hoặc nút bản đồ để xem đường đi khi em được thưởng bản đồ. Cửa bí mật mở cho người trả lời đúng.',
    tower: 'Nhảy từng bậc một, chờ sàn di động đến gần rồi mới nhảy. Chạm vương miện trên đỉnh tháp!',
  }[t] || '';
}

// ---------------- câu hỏi ----------------
function showQuestion(p) {
  const q = p.question; if (!q) return;
  if (qIdx === p.qIndex && !$('#qwrap').classList.contains('hidden')) return;
  qIdx = p.qIndex; submitted = !!me?.answeredCurrent; lastResult = null;
  setDuck(true); sfx.event();
  const box = $('#qcard');
  const lv = { 1: 'Nhận biết', 2: 'Thông hiểu', 3: 'Vận dụng' }[q.level] || '';
  box.innerHTML = `<div class="q-top"><span class="badge gold">Câu ${p.qNumber}/${p.qGrand}</span>${lv ? `<span class="badge l${q.level}">${lv}</span>` : ''}<span class="badge">${q.points || 100} điểm</span><span class="grow"></span><div class="q-timer"><i id="qBar"></i><b id="qSec"></b></div></div>
    <div class="q-body">${questionHeader(q)}<div id="qAns"></div></div>
    <div class="q-foot"><button class="btn gold lg" id="qSubmit" disabled>Gửi đáp án</button></div>`;
  renderMath(box);
  qUI = renderAnswerUI($('#qAns'), q, { onChange: (ok) => { $('#qSubmit').disabled = !ok || submitted; } });
  $('#qSubmit').onclick = submit;
  if (submitted) waitingState();
  $('#qwrap').classList.remove('hidden'); $('#qwrap').scrollTop = 0;
  clearInterval(timerInt);
  const tick = () => {
    const total = p.deadline - p.startsAt; const left = Math.max(0, p.deadline - serverNow());
    const bar = $('#qBar'); if (!bar) return clearInterval(timerInt);
    bar.style.width = (left / total * 100) + '%'; $('#qSec').textContent = Math.ceil(left / 1000);
    bar.classList.toggle('low', left < 5000);
    if (left < 5000 && left > 0 && Math.ceil(left / 1000) !== tick.last) { tick.last = Math.ceil(left / 1000); sfx.tick(); }
    if (left <= 0) { clearInterval(timerInt); if (!submitted) { qUI.lock(); $('#qSubmit').disabled = true; $('#qSubmit').textContent = 'Hết giờ'; } }
  };
  tick(); timerInt = setInterval(tick, 200);
}
function submit() {
  if (submitted || !qUI) return;
  submitted = true; $('#qSubmit').disabled = true; sfx.submit();
  sock.emit('player:answer', { qIndex: qIdx, answer: qUI.getAnswer() }, (r) => {
    if (r.error) { toast(r.error, 'err'); if (!/đã gửi/.test(r.error)) { submitted = false; $('#qSubmit').disabled = false; } return; }
    waitingState();
  });
}
function waitingState() { qUI?.lock(); const f = $('#qSubmit'); if (f) { f.disabled = true; f.textContent = 'Đã gửi – chờ các bạn…'; } }
function onResult(r) {
  lastResult = r; setDuck(false);
  if (!r.answered) { sfx.encourage(); }
  else if (r.pending) sfx.submit(); else if (r.correct) { sfx.correct(); } else sfx.encourage();
  if (r.reveal && qUI) try { qUI.reveal(r.reveal); } catch { /* bỏ qua */ }
  const box = $('#qcard'); if (!box || $('#qwrap').classList.contains('hidden')) { if (r.restored) return; }
  const rewards = (r.rewards || []).map(x => { const [a, b] = x.split(':'); const k = b || a; if (k === 'hint') return `<span class="rw">${svg('flag')} Gợi ý ô an toàn</span>`; if (k === 'map') return `<span class="rw">${svg('map')} Bản đồ mê cung + cửa bí mật</span>`; return `<span class="rw">${svg(k)} ${esc(ITEM_NAMES[k] || k)}${a === 'team' ? ' (thưởng đồng đội)' : ''}</span>`; }).join('');
  const head = !r.answered ? `<h3 class="res-h warn">Em chưa kịp trả lời</h3>` : r.pending ? `<h3 class="res-h">Đã ghi nhận bài làm</h3><p>Giáo viên sẽ chấm câu tự luận sau.</p>` : r.correct ? `<h3 class="res-h ok">Chính xác! +${Math.round(r.knowledge)} điểm kiến thức</h3>` : r.ratio > 0 ? `<h3 class="res-h part">Đúng một phần: +${Math.round(r.knowledge)} điểm</h3>` : `<h3 class="res-h warn">${ENCOURAGE[Math.floor(Math.random() * ENCOURAGE.length)]}</h3>`;
  const res = document.createElement('div'); res.className = 'result-card';
  res.innerHTML = `${head}${r.unity ? '<p class="unity">Cả lớp đồng lòng! Cổng mở cho tất cả và cầu vồng xuất hiện.</p>' : ''}
    ${r.answerText && !r.correct ? `<div class="ans-line"><b>Đáp án:</b> <span class="rich">${rich(r.answerText, { inline: true })}</span></div>` : ''}
    ${r.explanation ? `<div class="explain rich">${rich(r.explanation)}</div>` : ''}
    ${rewards ? `<div class="rewards">${rewards}</div>` : ''}
    <div class="row" style="justify-content:center"><button class="btn green lg" id="qGo">${r.gateIn > 0 ? `Cổng mở sau ${Math.ceil(r.gateIn / 1000)} giây` : 'Chạy thôi!'}</button></div>`;
  box.querySelector('.q-foot')?.replaceWith(res);
  $('#qGo').onclick = hideQuestion;
  renderMath(res);
  if ((r.rewards || []).includes('map')) { mapUntil = performance.now() + 7000; }
  if (r.correct && $('#qwrap')) $('#qwrap').scrollTop = $('#qwrap').scrollHeight;
}
function hideQuestion() { $('#qwrap').classList.add('hidden'); clearInterval(timerInt); setDuck(false); }

// ---------------- kết thúc vòng & tổng kết ----------------
function showRoundEnd(p) {
  const r = p.result || {}; const mine = (r.ranking || []).find(x => x.id === me?.id);
  celebrate = true; sfx.applause(2);
  showOverlay(`<div class="podium-card panel fancy"><h2>Hoàn thành vòng ${esc(r.name || '')}</h2>
    <div class="podium">${[1, 0, 2].map(i => r.ranking?.[i] ? `<div class="pd p${i + 1}"><div class="nm">${esc(r.ranking[i].name)}</div><div class="blk">${i + 1}</div></div>` : '<div class="pd empty"></div>').join('')}</div>
    <p>${mine ? `Em về đích hạng <b>${mine.rank}</b> trong vòng này. Tuyệt vời!` : 'Em đã cố gắng rất tốt – vòng sau sẽ còn hay hơn!'}</p>
    <p class="muted small">${r.finished || 0}/${r.total || 0} bạn đã về đích • ${p.last ? 'Sắp đến lễ trao giải!' : 'Chuẩn bị vòng tiếp theo…'}</p></div>`, 'podium');
}
function showFinal(d) {
  hideQuestion(); playMusic('victory'); sfx.fanfare(); celebrate = true; scene?.burst('confetti', ch || { x: 0, y: 0, z: 0 });
  const titles = (d.titles || []).map(t => `<div class="title-badge">${svg('crown')} ${esc(t)}</div>`).join('');
  showOverlay(`<div class="final-card panel fancy"><h2>Chúc mừng em đã hoàn thành đường đua!</h2>
    ${titles ? `<div class="titles">${titles}</div>` : ''}
    <div class="final-grid">
      <div><b>${d.knowledge}</b><span>Điểm kiến thức</span></div>
      <div><b>${d.correct}/${d.total}</b><span>Câu đúng</span></div>
      <div><b>${d.bestStreak}</b><span>Chuỗi đúng dài nhất</span></div>
      <div><b>${d.racePoints}</b><span>Điểm đường đua</span></div>
      <div><b>${d.coins}</b><span>Đồng vàng</span></div>
      <div><b>${d.finishes}</b><span>Lần về đích</span></div>
    </div>
    ${d.rank ? `<p>Em đứng thứ <b>${d.rank}</b> về điểm kiến thức. Giỏi lắm!</p>` : '<p>Mỗi câu hỏi em trả lời là một bước tiến trên con đường tri thức!</p>'}
    ${practice ? '<div class="row" style="justify-content:center"><button class="btn gold lg" onclick="location.reload()">Luyện tập lại</button></div>' : ''}</div>`, 'final');
}

// ---------------- lớp phủ, thông báo ----------------
function showOverlay(html, kind = '') { const o = $('#ov'); o.className = `overlay ${kind}`; o.innerHTML = html; icoFill(o); }
function hideOverlay() { $('#ov').className = 'overlay hidden'; }
function banner(t, s = '', kind = '') { const b = document.createElement('div'); b.className = `race-banner ${kind}`; b.innerHTML = `<div class="t">${esc(t)}</div>${s ? `<div class="s">${esc(s)}</div>` : ''}`; $('#banners').appendChild(b); setTimeout(() => b.classList.add('out'), 2600); setTimeout(() => b.remove(), 3200); }
function popText(t, kind = '') { const p = document.createElement('div'); p.className = `pop-t ${kind}`; p.textContent = t; $('#pops').appendChild(p); setTimeout(() => p.remove(), 1700); }
function announceEvent(e) {
  const info = C.EVENT_INFO[e.type]; if (!info) return;
  banner(info.name, info.desc, 'event'); sfx.event();
  setTimeout(() => ({ tornado: sfx.wind, chicken: sfx.cluck, bubbles: sfx.pop, coin_rain: () => sfx.coins(8), hammer_fast: sfx.swing, ball_zigzag: sfx.roll, rainbow: sfx.magic, crumble: sfx.door, low_gravity: sfx.magic, resize: sfx.boing, banana: sfx.slip, maze_spin: sfx.door }[e.type] || (() => {}))(), 900);
}

// ---------------- HUD ----------------
function renderHud() {
  if (!me) return;
  $('#hKnow').textContent = me.knowledge; $('#hRace').textContent = me.racePoints; $('#hCoin').textContent = me.coins;
  $('#items').innerHTML = [0, 1, 2].map(i => { const k = me.items[i]; return `<button class="slot ${k ? '' : 'empty'}" data-i="${i}" title="${k ? ITEM_NAMES[k] : 'Ô trống'}">${k ? svg(k) : ''}${i === 0 && k ? '<small>E</small>' : ''}</button>`; }).join('');
  $$('#items .slot').forEach(b => b.onclick = () => useItem(+b.dataset.i));
  const can = ph?.allowAuto || ph?.forceAuto;
  $('#bAuto').classList.toggle('hidden', !can); $('#bAuto').classList.toggle('on', !!me.auto);
  $('#bAuto').disabled = !!ph?.forceAuto;
}
function renderEffects() {
  if (!me) return; const t = serverNow();
  const list = Object.entries(me.effects || {}).filter(([, v]) => v > t);
  $('#effects').innerHTML = list.map(([k, v]) => `<span class="eff">${svg(k)}<b>${Math.ceil((v - t) / 1000)}</b></span>`).join('');
}
let trackDots = null;
function buildTrack() {
  if (!course) return;
  $('#ptMarks').innerHTML = course.stations.map(s => `<i style="left:${s.z0 / course.length * 100}%"></i>`).join('') + `<i class="fin" style="left:${course.finish.lineZ / course.length * 100}%"></i>`;
  $('#ptDots').innerHTML = '<b class="me"></b>'; trackDots = null;
}
function updateTrack() {
  if (!course || !ch) return;
  const me1 = $('#ptDots .me'); if (me1) me1.style.left = (Math.max(0, Math.min(1, ch.z / course.length)) * 100) + '%';
  if (!trackDots || performance.now() - trackDots > 500) {
    trackDots = performance.now();
    const box = $('#ptDots'); const rem = [...(scene?.remotes.values() || [])].slice(0, 40);
    box.querySelectorAll('.o').forEach(e => e.remove());
    for (const r of rem) { if (!r.hero.group.visible) continue; const e = document.createElement('b'); e.className = 'o'; e.style.left = (Math.max(0, Math.min(1, r.hero.group.position.z / course.length)) * 100) + '%'; box.appendChild(e); }
  }
}
$('#btnSettings').onclick = () => {
  const q = localStorage.getItem('dd_quality') || 'auto';
  const m = modal(`<header><h3>Cài đặt</h3><button class="btn sm ghost" data-close>Đóng</button></header>
    <div class="stack"><label class="f">Nhạc nền</label><input type="range" min="0" max="1" step="0.05" id="sMusic" value="${audioSettings.music}">
    <label class="f">Hiệu ứng âm thanh</label><input type="range" min="0" max="1" step="0.05" id="sSfx" value="${audioSettings.sfx}">
    <label class="check"><input type="checkbox" id="sMute" ${audioSettings.muted ? 'checked' : ''}> Tắt toàn bộ âm thanh</label>
    <label class="check"><input type="checkbox" id="sCalm" ${audioSettings.calm ? 'checked' : ''}> Giảm rung lắc màn hình</label>
    <label class="f">Chất lượng đồ họa (áp dụng khi tải lại trang)</label><select class="input" id="sQ"><option value="auto">Tự động</option><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Nhẹ (máy yếu)</option></select>
    <button class="btn ghost" id="sFull">Toàn màn hình</button></div>`);
  $('#sQ', m.el).value = q;
  $('#sMusic', m.el).oninput = (e) => setVolume('music', +e.target.value);
  $('#sSfx', m.el).oninput = (e) => setVolume('sfx', +e.target.value);
  $('#sMute', m.el).onchange = (e) => setMuted(e.target.checked);
  $('#sCalm', m.el).onchange = (e) => setCalm(e.target.checked);
  $('#sQ', m.el).onchange = (e) => { if (e.target.value === 'auto') localStorage.removeItem('dd_quality'); else localStorage.setItem('dd_quality', e.target.value); toast('Tải lại trang để áp dụng', 'ok'); };
  $('#sFull', m.el).onclick = () => { document.documentElement.requestFullscreen?.().catch(() => {}); };
};
$('#btnMap').onclick = () => { mapOpen = !mapOpen; };
$('#bAuto').onclick = () => { sock.emit('player:auto', !me?.auto, (r) => { if (r.error) toast(r.error, 'err'); }); };

// ---------------- điều khiển ----------------
const keys = new Set(); const touch = { x: 0, y: 0, on: false }; let jumpPress = false, divePress = false;
function setupInput() {
  addEventListener('keydown', (e) => {
    if (!$('#qwrap').classList.contains('hidden') || e.target.closest?.('input,textarea,select')) return; // không cản trở việc đọc và trả lời câu hỏi
    keys.add(e.code);
    if (e.code === 'Space') { jumpPress = true; e.preventDefault(); }
    if (e.code === 'KeyQ') divePress = true;
    if (e.code === 'KeyE') useItem(0);
    if (e.code === 'KeyM') mapOpen = !mapOpen;
    if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  // cần điều khiển ảo (bên trái) + kéo để xoay camera (bên phải)
  const pad = $('#touchPad'), joy = $('#joy'); let joyId = null, cx = 0, cy = 0, camId = null, lx = 0;
  const stage = $('#stage');
  pad.addEventListener('pointerdown', (e) => { joyId = e.pointerId; pad.setPointerCapture(e.pointerId); const r = pad.getBoundingClientRect(); cx = e.clientX; cy = e.clientY; joy.style.left = (cx - r.left) + 'px'; joy.style.top = (cy - r.top) + 'px'; joy.classList.add('on'); touch.on = true; });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId !== joyId) return; let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy), m = 56; if (d > m) { dx *= m / d; dy *= m / d; } touch.x = dx / m; touch.y = dy / m; joy.firstElementChild.style.transform = `translate(${dx}px, ${dy}px)`; });
  const end = (e) => { if (e.pointerId !== joyId) return; joyId = null; touch.x = touch.y = 0; touch.on = false; joy.classList.remove('on'); joy.firstElementChild.style.transform = ''; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  stage.addEventListener('pointerdown', (e) => { camId = e.pointerId; lx = e.clientX; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => { if (e.pointerId !== camId || !scene) return; scene.camYaw -= (e.clientX - lx) * 0.006; lx = e.clientX; });
  stage.addEventListener('pointerup', () => { camId = null; });
  stage.addEventListener('wheel', (e) => { if (scene) scene.camDist = Math.max(5, Math.min(14, scene.camDist + e.deltaY * 0.01)); }, { passive: true });
  const hold = (el, fn) => { el.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); }); };
  hold($('#bJump'), () => { jumpPress = true; }); hold($('#bDive'), () => { divePress = true; });
}
function useItem(i) {
  if (!me?.items?.[i]) return;
  const k = me.items[i];
  if (k === 'revive') return toast('Vé hồi sinh tự dùng khi em bị rơi', 'ok');
  sock.emit('player:item', i, (r) => {
    if (r.error) return toast(r.error, 'err');
    sfx.item(); scene?.burst('item', ch); popText(ITEM_NAMES[k], 'gold');
    if (k === 'wings' && ch) { ch.glide = 3; if (ch.grounded) { ch.vy = 9; ch.grounded = false; } }
    if (k === 'clock') clockStart = performance.now();
    if (r.got) setTimeout(() => popText(`Hộp quà: ${ITEM_NAMES[r.got]}`, 'gold'), 500);
  });
}

// ---------------- vòng lặp mô phỏng & hiển thị ----------------
const DT = 1 / 60; let acc = 0, lastT = performance.now(), sendT = 0, stepT = 0, lastAnim = 0, lastGrounded = true;
function canMove() { return ph && ['run', 'round_end'].includes(ph.phase) && !ph.paused && !respawning && course; }
function courseTime() { return ph?.round ? (serverNow() - ph.round.roundStart) / 1000 : performance.now() / 1000; }
function ctxNow() {
  const t = serverNow(); const open = new Set();
  for (const [k, at] of Object.entries(me?.gates || {})) if (t >= at) open.add(+k);
  for (let i = 0; i < (ph?.station ?? 0); i++) open.add(i);
  if (ph?.phase === 'round_end') course.stations.forEach(s => open.add(s.index));
  return { gateOpen: open, secretOpen: new Set(me?.secretOpen || []), broken, safe, hint: new Set(me?.hints || []) };
}
function mods() {
  const t = serverNow(); const e = me?.effects || {};
  return { speed: e.speed > t ? 1.45 : 1, jump: e.spring > t ? 1.3 : 1, shield: e.bubble > t, slowHazards: clockOff };
}
function step(dt, t, ctx) {
  const w = { course, t, dt, events, ctx, extraBoxes: extra };
  // sự kiện thu nhỏ – phóng to
  const rs = events.find(e => e.type === 'resize' && t >= e.t0 && t <= e.t0 + e.dur);
  ch.scale = rs ? (C.eventGeometry(course, rs).big ? 1.35 : 0.7) : 1;
  let inp;
  if (me?.auto) inp = C.autoPilot(ch, course, w, mem);
  else {
    let f = 0, s = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) s += 1; if (keys.has('KeyD') || keys.has('ArrowRight')) s -= 1;
    if (touch.on) { f = -touch.y; s = -touch.x; }
    const yaw = scene?.camYaw || 0; const fx = Math.sin(yaw), fz = Math.cos(yaw);
    let mx = fx * f + fz * s, mz = fz * f - fx * s; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    inp = { mx, mz, jump: jumpPress, dive: divePress };
  }
  if (me?.auto && (jumpPress || divePress)) { inp.jump = inp.jump || jumpPress; }
  jumpPress = false; divePress = false;
  const r = C.stepChar(ch, inp, dt, w, mods());
  if (r.jumped) sfx.jump();
  if (r.dived) sfx.whoosh();
  if (r.landedOn) { if (ch.landed > 0.3) { sfx.land(); scene?.burst('dust', ch); } }
  if (r.pad) sfx.boing();
  if (r.blocked) { sfx.shield(); }
  if (r.hit) { const k = r.hit; scene?.burst('hit', ch); if (k === 'banana') { sfx.slip(); slipT = 1; } else if (k === 'tornado') sfx.wind(); else if (k === 'bubble') sfx.pop(); else if (k === 'chicken') { sfx.cluck(); sfx.bonk(); } else sfx.bonk(); getupT = 0; }
  if (r.tile && r.tile !== lastTile && !safe.has(r.tile) && !broken.has(r.tile)) { lastTile = r.tile; sock.emit('tile', r.tile); }
  if (ch.grounded) {
    if (ch.z > maxZ) maxZ = ch.z;
    course.checkpoints.forEach((c, k) => { if (c.z <= maxZ + 0.5 && Math.abs(ch.y - c.y) < 3 && k > cp) cp = k; });
    if (['station', 'path', 'step', 'finish', 'summit', 'ramp'].includes(ch.groundKind) || (ch.groundKind === 'tile' && safe.has(lastTile))) lastSafe = { x: ch.x, y: ch.y, z: ch.z };
  }
  if (!lastGrounded && ch.grounded && ch.stun <= 0 && Math.abs(ch.vy) < 0.1) getupT = 0;
  lastGrounded = ch.grounded;
  if (r.fell) fallDown(r.fell);
  // nhặt đồng vàng / hộp quà (máy chủ kiểm tra khoảng cách)
  const reach = (me?.effects?.magnet > serverNow()) ? 8 : 1.7;
  const tryPick = (it) => { if (taken.has(it.id) || pendingPick.has(it.id)) return; if (Math.hypot(it.x - ch.x, it.z - ch.z) < reach && Math.abs(it.y - ch.y) < 3) { pendingPick.add(it.id); sock.emit('pick', it.id); setTimeout(() => pendingPick.delete(it.id), 3000); } };
  for (const it of course.pickups) tryPick(it);
  for (const e of events) if (e.type === 'coin_rain' && t >= e.t0 && t <= e.t0 + e.dur) for (const it of C.eventGeometry(course, e).items) if (t >= e.t0 + it.delay + 1.5) tryPick(it);
  if (course.crown && !crownTaken && Math.hypot(ch.x - course.crown.x, ch.z - course.crown.z) < course.crown.r + 1 && Math.abs(ch.y + 1.6 - course.crown.y) < 2.6) { if (!step.crownSent || performance.now() - step.crownSent > 1500) { step.crownSent = performance.now(); sock.emit('crown'); } }
  // tiếng bước chân
  const sp = Math.hypot(ch.vx, ch.vz);
  if (ch.grounded && sp > 2) { stepT += dt * sp; if (stepT > 2.6) { stepT = 0; sfx.step(); } }
}
function fallDown(kind) {
  if (respawning) return; respawning = true;
  sfx.fall(); popText(kind === 'cushion' ? 'Bịch! Rơi xuống đệm mềm' : 'Ối! Rơi mất rồi', 'warn');
  const hasRevive = me?.items?.includes('revive') && lastSafe && kind === 'void';
  setTimeout(() => {
    const req = hasRevive ? { revive: true, ...lastSafe } : { cp };
    sock.emit('player:respawn', req, (r) => {
      respawning = false;
      if (r.pos) { Object.assign(ch, C.newChar(r.pos.x, r.pos.y + 0.02, r.pos.z)); mem = {}; getupT = 0.6; if (hasRevive) popText('Vé hồi sinh!', 'green'); }
    });
  }, kind === 'cushion' ? 900 : 500);
}
function animCode() {
  const A = RS.ANIM;
  if (celebrate && (ph?.phase === 'round_end' || ph?.phase === 'final' || (ch && course && ch.z >= course.finish.lineZ))) return A.celebrate;
  if (!ch) return A.idle;
  if (ch.float > 0) return A.float;
  if (ch.stun > 0) return slipT > 0 ? A.slip : A.stun;
  if (ch.dive > 0) return A.dive;
  if (!ch.grounded) return ch.vy > 0 ? A.jump : A.fall;
  if (getupT > 0) return A.getup;
  if (ph?.phase === 'question' || ph?.phase === 'lobby') return ph.phase === 'lobby' && Math.sin(performance.now() / 1400) > 0.6 ? A.wave : A.idle;
  return Math.hypot(ch.vx, ch.vz) > 0.8 ? A.run : A.idle;
}
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now(); let dt = (now - lastT) / 1000; lastT = now; if (dt > 0.25) dt = 0.25;
  if (!scene || !RS) return;
  const t = courseTime();
  // đồng hồ thần kỳ: chướng ngại vật chậm một nửa với riêng em
  if (me?.effects?.clock > serverNow()) clockOff += dt * 0.5;
  const moving = canMove() && ch;
  if (moving) {
    const ctx = ctxNow(); acc += dt;
    while (acc >= DT) { step(DT, t - acc + DT, ctx); acc -= DT; }
    getupT = Math.max(0, getupT - dt); slipT = Math.max(0, slipT - dt);
    sendT += dt;
    if (sendT > 1 / 12 && !respawning) { sendT = 0; const fl = (mods().shield ? 1 : 0) | (mods().speed > 1 ? 2 : 0) | (ch.scale > 1 ? 8 : ch.scale < 1 ? 16 : 0) | (me?.auto ? 4 : 0); sock.volatile.emit('s', [round2(ch.x), round2(ch.y), round2(ch.z), round2(ch.yaw), animCode(), fl]); }
  } else acc = 0;
  // camera
  let cam = { mode: 'follow' };
  if (ph?.phase === 'round_intro' && course) cam = { mode: 'flyover', k: Math.min(1, (performance.now() - (loop.introT ||= performance.now())) / Math.max(2000, (ph.duration || 6000) - 800)) };
  else loop.introT = 0;
  if (ph?.phase === 'question' || ph?.phase === 'lobby') cam = { mode: 'front' };
  if (ph?.phase === 'round_end' || ph?.phase === 'final' || ph?.phase === 'ended') cam = { mode: 'orbit', at: ch || { x: 0, y: 0, z: 0 }, r: 7, h: 3 };
  if (ph?.phase === 'question' && ch) { const st = course?.stations[ph.station]; if (st && (ch.z < st.z0 || ch.z > st.z1)) { const sp = C.spawnPoint(course, ph.station, (me?.slot ?? 0) % 66); Object.assign(ch, C.newChar(sp.x, sp.y, sp.z)); } }
  const ctx = course ? ctxNow() : {};
  scene.update({
    dt, serverNow: serverNow(), t,
    st: { ...ctx, taken, events, crownTaken, hazardT: t - clockOff, showSecret: !!(me?.secretOpen?.length && course?.type === 'maze') },
    local: ch ? { x: ch.x, y: ch.y, z: ch.z, yaw: ch.yaw, anim: animCode(), speed: Math.hypot(ch.vx, ch.vz), scale: ch.scale || 1, flags: (mods().shield ? 1 : 0) | (mods().speed > 1 ? 2 : 0) } : null,
    cam, hideTags: !$('#qwrap').classList.contains('hidden'),
  });
  // hướng nhân vật quay theo camera khi đứng yên lúc bắt đầu chạy
  if (ph?.phase === 'round_intro' && scene) scene.camYaw = 0;
  renderGateMsg(); updateTrack(); drawMaze();
  if ((now | 0) % 6 === 0) renderEffects();
  setIntensity(course && ch ? Math.min(1, ch.z / course.length) : 0);
}
const round2 = (v) => Math.round(v * 100) / 100;
function renderGateMsg() {
  const el = $('#gateMsg'); if (!ph || ph.phase !== 'run' || !me) { el.classList.add('hidden'); $('#hTimer').classList.add('hidden'); return; }
  const at = me.gates?.[ph.station]; const left = at ? at - serverNow() : 0;
  if (left > 0) { el.classList.remove('hidden'); el.innerHTML = `Cổng của em mở sau <b>${Math.ceil(left / 1000)}</b> giây – em xem lại lời giải nhé`; if (Math.ceil(left / 1000) !== renderGateMsg.l) { renderGateMsg.l = Math.ceil(left / 1000); sfx.beep(false); } }
  else { if (!el.classList.contains('hidden') && renderGateMsg.l) { sfx.gate(); scene?.burst('gate', ch); renderGateMsg.l = 0; } el.classList.add('hidden'); }
  if (ph.runUntil) { const r = Math.max(0, ph.runUntil - serverNow()); $('#hTimer').classList.remove('hidden'); $('#hTimer').textContent = `${Math.ceil(r / 1000)} giây`; $('#hTimer').classList.toggle('low', r < 10000); }
  else $('#hTimer').classList.add('hidden');
}
// bản đồ mê cung (phần thưởng khi trả lời đúng ở vòng mê cung)
function drawMaze() {
  const cv = $('#mazeMap'); const show = course?.type === 'maze' && (mapOpen || performance.now() < mapUntil) && ch && ph?.phase !== 'lobby';
  $('#btnMap').classList.toggle('hidden', course?.type !== 'maze');
  cv.classList.toggle('hidden', !show); if (!show) return;
  const sec = C.sectionAt(course, ch.z); const M = sec?.maze; const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  if (!M) { g.fillStyle = '#fff'; g.font = '700 16px Nunito'; g.textAlign = 'center'; g.fillText('Bản đồ hiện khi em ở trong mê cung', cv.width / 2, cv.height / 2); return; }
  const has = me?.secretOpen?.includes(sec.index);
  const s = Math.min((cv.width - 20) / M.W, (cv.height - 20) / M.H); const ox = (cv.width - s * M.W) / 2, oy = cv.height - 10;
  const X = (x) => ox + (x - M.x0) / M.cell * s, Y = (z) => oy - (z - M.z0) / M.cell * s;
  g.fillStyle = 'rgba(20,40,110,.85)'; g.fillRect(0, 0, cv.width, cv.height);
  g.lineCap = 'round';
  for (const w of M.walls) {
    const x = M.x0 + w.x * M.cell, z = M.z0 + w.z * M.cell;
    g.strokeStyle = w.secret ? (has ? '#ffd23f' : '#6fe08a') : '#6fe08a'; g.lineWidth = w.secret && has ? 4 : 3; g.setLineDash(w.secret && has ? [4, 4] : []);
    g.beginPath(); if (w.dir === 'h') { g.moveTo(X(x), Y(z)); g.lineTo(X(x + M.cell), Y(z)); } else { g.moveTo(X(x), Y(z)); g.lineTo(X(x), Y(z + M.cell)); } g.stroke();
  }
  g.setLineDash([]);
  if (has || performance.now() < mapUntil) { const p = has ? sec.mazePathSecret : sec.mazePath; g.strokeStyle = 'rgba(255,95,162,.9)'; g.lineWidth = 3; g.setLineDash([2, 5]); g.beginPath(); p.forEach(([x, z], i) => i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))); g.stroke(); g.setLineDash([]); }
  g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(X(M.x0 + M.exitCol * M.cell + M.cell / 2), Y(M.z0 + M.H * M.cell) - 4, 6, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.strokeStyle = '#ff5fa2'; g.lineWidth = 3; g.beginPath(); g.arc(X(ch.x), Y(ch.z), 6, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.font = '800 13px Nunito'; g.textAlign = 'left'; g.fillText(has ? 'Đường vàng: cửa bí mật đã mở cho em' : 'Bản đồ mê cung', 10, 18);
}
