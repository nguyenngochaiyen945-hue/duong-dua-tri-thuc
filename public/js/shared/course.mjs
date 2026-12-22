// Bản đồ đường đua, chướng ngại vật và vật lý nhân vật – dùng chung cho trình duyệt (mô phỏng) và máy chủ (kiểm tra hợp lệ).
// Hệ trục: Y hướng lên, đường đua chạy theo chiều +Z, tâm đường ở x = 0. Đơn vị: mét, giây.

export const PHYS = { R: 0.45, H: 1.5, STEP: 0.5, G: 32, JUMP: 11.5, RUN: 8.2, ACC: 55, AIRACC: 22, FRICT: 14, DIVE: 13, PAD: 17 };
export const STATION_LEN = 10, STATION_W = 16, FINISH_LEN = 16;

export const ROUNDS = {
  hammer: { name: 'Búa khổng lồ', short: 'Vòng búa', sky: 'day', music: 'r1', reward: 'Cổng mở ngay và tích chuỗi đúng nhận vật phẩm', desc: 'Chạy qua những chiếc búa xoay khổng lồ. Bị trúng búa thì rơi xuống đệm mềm và quay về trạm.' },
  bridge: { name: 'Cây cầu bí ẩn', short: 'Vòng cầu', sky: 'sunset', music: 'r2', reward: 'Gợi ý ô an toàn trên cầu', desc: 'Cầu gồm nhiều ô màu, có ô an toàn và ô sẽ biến mất. Trả lời đúng để nhận gợi ý đường đi.' },
  balls: { name: 'Cơn mưa bóng khổng lồ', short: 'Vòng bóng', sky: 'day', music: 'r3', reward: 'Khiên bong bóng hoặc giày tăng tốc', desc: 'Leo dốc và né những quả bóng lớn lăn xuống. Trả lời đúng nhận khiên hoặc giày tăng tốc.' },
  maze: { name: 'Mê cung biến hình', short: 'Vòng mê cung', sky: 'dusk', music: 'r4', reward: 'Bản đồ mê cung và cửa bí mật', desc: 'Tường xoay, tường trượt. Trả lời đúng để xem bản đồ và mở cánh cửa bí mật.' },
  tower: { name: 'Chạm đến vương miện', short: 'Vòng tháp', sky: 'gold', music: 'r5', reward: 'Mở khóa tầng tháp, cơ hội chạm vương miện', desc: 'Leo tháp qua bậc nhảy và sàn di động. Trả lời đúng để mở khóa từng tầng.' },
};
export const ROUND_KEYS = Object.keys(ROUNDS);

// ---------------- Số ngẫu nhiên có hạt giống ----------------
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------- Dựng bản đồ một vòng ----------------
// stations: số trạm kiến thức (= số câu hỏi của vòng). Mỗi trạm i có cổng ở mép trước; đoạn i nối trạm i với trạm i+1 (hoặc đích).
export function buildCourse(type, stations, seed) {
  const R = rng(seed ^ hashStr(type));
  const c = { type, name: ROUNDS[type]?.name, seed, boxes: [], hazards: [], stations: [], sections: [], pickups: [], tiles: [], decor: [], checkpoints: [], minX: -9, maxX: 9 };
  let z = 0, y = 0;
  const box = (o) => { const b = { yaw: 0, kind: 'solid', ...o }; b.c = Math.cos(b.yaw); b.s = Math.sin(b.yaw); b.id = c.boxes.length; c.boxes.push(b); return b; };
  c.box = box;
  for (let i = 0; i < stations; i++) {
    // trạm kiến thức (khu vực an toàn)
    const st = { index: i, z0: z, z1: z + STATION_LEN, y, gateZ: z + STATION_LEN };
    box({ x: 0, y: y - 0.5, z: z + STATION_LEN / 2, hx: STATION_W / 2, hy: 0.5, hz: STATION_LEN / 2, kind: 'station', station: i });
    box({ x: 0, y: y + 2, z: st.gateZ - 0.25, hx: STATION_W / 2, hy: 2.5, hz: 0.25, kind: 'gate', gate: i });
    // lan can hai bên trạm
    box({ x: -STATION_W / 2 - 0.3, y: y + 0.6, z: z + STATION_LEN / 2, hx: 0.3, hy: 0.6, hz: STATION_LEN / 2, kind: 'rail' });
    box({ x: STATION_W / 2 + 0.3, y: y + 0.6, z: z + STATION_LEN / 2, hx: 0.3, hy: 0.6, hz: STATION_LEN / 2, kind: 'rail' });
    if (i === 0) box({ x: 0, y: y + 0.6, z: z - 0.3, hx: STATION_W / 2 + 0.6, hy: 0.6, hz: 0.3, kind: 'rail' });
    c.stations.push(st);
    c.checkpoints.push({ x: 0, y, z: z + 3, station: i, sec: i });
    z += STATION_LEN;
    const sec = { index: i, z0: z, y0: y, type };
    const out = SECTION[type](c, box, sec, z, y, R, i);
    sec.z1 = out.z; sec.y1 = out.y; sec.killY = Math.min(y, out.y) - (type === 'balls' ? 10 : 12);
    sec.waypoints = out.waypoints || [];
    c.sections.push(sec);
    z = out.z; y = out.y;
  }
  // đích (hoặc đỉnh tháp có vương miện)
  c.finish = { z0: z, z1: z + FINISH_LEN, y, lineZ: z + 3 };
  box({ x: 0, y: y - 0.5, z: z + FINISH_LEN / 2, hx: STATION_W / 2 + 1, hy: 0.5, hz: FINISH_LEN / 2, kind: type === 'tower' ? 'summit' : 'finish' });
  box({ x: -STATION_W / 2 - 1.3, y: y + 0.6, z: z + FINISH_LEN / 2, hx: 0.3, hy: 0.6, hz: FINISH_LEN / 2, kind: 'rail' });
  box({ x: STATION_W / 2 + 1.3, y: y + 0.6, z: z + FINISH_LEN / 2, hx: 0.3, hy: 0.6, hz: FINISH_LEN / 2, kind: 'rail' });
  box({ x: 0, y: y + 0.6, z: z + FINISH_LEN + 0.3, hx: STATION_W / 2 + 1.6, hy: 0.6, hz: 0.3, kind: 'rail' });
  if (type === 'tower') c.crown = { x: 0, y: y + 1.6, z: z + FINISH_LEN / 2 + 2, r: 1.6 };
  c.length = z + FINISH_LEN;
  c.endY = y;
  // điểm kiểm tra giữa các đoạn dài
  c.sections.forEach(s => { if (s.mid) c.checkpoints.push({ ...s.mid, sec: s.index, mid: true }); });
  c.checkpoints.sort((a, b) => a.z - b.z);
  c.checkpoints.forEach((cp, k) => { cp.id = k; });
  return c;
}

const SECTION = {
  // Vòng 1: lối đi hẹp, búa con lắc, thanh quét sát sàn, sàn trượt, cầu nhảy và sàn di động
  hammer(c, box, sec, z, y, R, i) {
    const L = 40;
    box({ x: 0, y: y - 0.5, z: z + 13, hx: 4, hy: 0.5, hz: 13, kind: 'path' });
    // sàn trượt (băng) ở đoạn giữa
    box({ x: 0, y: y - 0.48, z: z + 20, hx: 4, hy: 0.5, hz: 3, kind: 'ice' });
    // cầu nhảy trước khoảng trống
    box({ x: 0, y: y - 0.3, z: z + 25, hx: 1.6, hy: 0.35, hz: 1, kind: 'pad', power: PHYS.PAD });
    // sàn di động bắc qua khoảng trống (chạy ngang)
    box({ x: 0, y: y - 0.4, z: z + 29.5, hx: 2, hy: 0.4, hz: 2.4, kind: 'mover', move: { ax: 1, ay: 0, az: 0, amp: 3.2, period: 4.5, phase: R() * 6 } });
    box({ x: 0, y: y - 0.5, z: z + 36, hx: 4, hy: 0.5, hz: 4, kind: 'path' });
    // đệm mềm bên dưới
    box({ x: 0, y: y - 9, z: z + 20, hx: 16, hy: 0.6, hz: 21, kind: 'cushion' });
    const ph = R() * 6;
    [6, 11.5, 17].forEach((dz, k) => c.hazards.push({ type: 'hammer', sec: i, px: 0, py: y + 8.2, pz: z + dz, arm: 6.6, r: 1.35, amp: 1.05, w: 1.7 + k * 0.18, ph: ph + k * 2.1 }));
    c.hazards.push({ type: 'sweeper', sec: i, x: 0, y: y + 0.55, z: z + 22.5, len: 4.2, th: 0.35, w: 2.2, ph: R() * 6 });
    sec.mid = { x: 0, y, z: z + 36 };
    addCoins(c, i, [[0, y + 1, z + 3], [0, y + 1, z + 8.8], [0, y + 1, z + 14.3], [-2, y + 1, z + 20], [2, y + 1, z + 20], [0, y + 1, z + 34]]);
    c.pickups.push({ id: `b${i}_0`, kind: 'box', x: R() < 0.5 ? -2.5 : 2.5, y: y + 1, z: z + 2.5 });
    return { z: z + L, y, waypoints: [[0, z + 1], [0, z + 24], [0, z + 25, 'pad'], [0, z + 33], [0, z + L]] };
  },
  // Vòng 2: cầu ô màu; máy chủ giữ bí mật ô nào an toàn
  bridge(c, box, sec, z, y, R, i) {
    const rows = 8, pitch = 3.1, cols = [-3.3, 0, 3.3];
    box({ x: 0, y: y - 0.5, z: z + 1.5, hx: 6, hy: 0.5, hz: 1.5, kind: 'path' });
    for (let r = 0; r < rows; r++) cols.forEach((x, k) => {
      const id = `${i}-${r}-${k}`;
      const b = box({ x, y: y - 0.35, z: z + 3 + pitch * r + pitch / 2, hx: 1.42, hy: 0.35, hz: 1.42, kind: 'tile', tile: id, color: (r + k) % 5 });
      c.tiles.push({ id, sec: i, row: r, col: k, box: b.id, x, z: b.z, y });
    });
    const zEnd = z + 3 + rows * pitch;
    box({ x: 0, y: y - 0.5, z: zEnd + 2, hx: 6, hy: 0.5, hz: 2, kind: 'path' });
    // ô sàn biến mất (sự kiện) ở đầu đoạn kế tiếp dùng chung lối đi
    addCoins(c, i, cols.map((x, k) => [x, y + 1, z + 3 + pitch * (2 + k * 2) + pitch / 2]));
    c.pickups.push({ id: `b${i}_0`, kind: 'box', x: 0, y: y + 1, z: zEnd + 2 });
    sec.rows = rows; sec.pitch = pitch; sec.cols = cols;
    return { z: zEnd + 4, y, waypoints: [[0, z + 1]] };
  },
  // Vòng 3: dốc lên, bóng khổng lồ lăn xuống; cột chắn để nấp
  balls(c, box, sec, z, y, R, i) {
    const L = 38, rise = 6, z0 = z + 2, z1 = z + 34;
    box({ x: 0, y: y - 0.5, z: z + 1, hx: 6, hy: 0.5, hz: 1, kind: 'path' });
    box({ x: 0, y, z: (z0 + z1) / 2, hx: 6, hz: (z1 - z0) / 2, kind: 'ramp', y0: y, y1: y + rise, thick: 1 });
    box({ x: 0, y: y + rise - 0.5, z: z + 36, hx: 6, hy: 0.5, hz: 2, kind: 'path' });
    // tường thấp hai bên dốc
    [-1, 1].forEach(s => box({ x: s * 6.3, y: y + rise / 2 + 0.3, z: (z0 + z1) / 2, hx: 0.3, hy: rise / 2 + 1.4, hz: (z1 - z0) / 2 + 1, kind: 'rail' }));
    // cột chắn
    for (let k = 0; k < 3; k++) {
      const pz = z0 + 7 + k * 8, px = (k % 2 ? 1 : -1) * (1.5 + R() * 2.5);
      const py = y + rise * ((pz - z0) / (z1 - z0));
      box({ x: px, y: py + 0.9, z: pz, hx: 0.8, hy: 1.4, hz: 0.6, kind: 'bumper' });
    }
    c.hazards.push({ type: 'balls', sec: i, z0, z1, y0: y, y1: y + rise, hw: 5.2, period: 2.1, seed: Math.floor(R() * 1e9), off: 0 });
    c.hazards.push({ type: 'balls', sec: i, z0, z1, y0: y, y1: y + rise, hw: 5.2, period: 2.9, seed: Math.floor(R() * 1e9), off: 1.05 });
    addCoins(c, i, [[-3, y + 2, z0 + 6], [3, y + 3, z0 + 14], [-3, y + 4.5, z0 + 22], [0, y + rise + 1, z + 36]]);
    c.pickups.push({ id: `b${i}_0`, kind: 'box', x: 0, y: y + 1, z: z + 1 });
    sec.mid = { x: 0, y: y + rise, z: z + 36 };
    sec.ramp = { z0, z1, y0: y, y1: y + rise };
    return { z: z + L, y: y + rise, waypoints: [[0, z + 1], [0, z1], [0, z + L]] };
  },
  // Vòng 4: mê cung lưới 8×10 ô (3 m), tường xoay, tường trượt, cửa bí mật
  maze(c, box, sec, z, y, R, i) {
    const W = 8, Hh = 10, cell = 3, x0 = -W * cell / 2, zz0 = z + 2;
    box({ x: 0, y: y - 0.5, z: z + 1, hx: W * cell / 2 + 0.5, hy: 0.5, hz: 1, kind: 'path' });
    box({ x: 0, y: y - 0.5, z: zz0 + Hh * cell / 2, hx: W * cell / 2 + 0.5, hy: 0.5, hz: Hh * cell / 2, kind: 'path' });
    box({ x: 0, y: y - 0.5, z: zz0 + Hh * cell + 2, hx: W * cell / 2 + 0.5, hy: 0.5, hz: 2, kind: 'path' });
    const m = makeMaze(W, Hh, R);
    const wallH = 1.4, th = 0.25;
    const entryCol = Math.floor(W / 2) - 1 + Math.floor(R() * 2), exitCol = Math.floor(R() * W);
    // tường ngoài
    for (let cx = 0; cx < W; cx++) {
      if (cx !== entryCol) box({ x: x0 + cx * cell + cell / 2, y: y + wallH, z: zz0, hx: cell / 2 + th, hy: wallH, hz: th, kind: 'wall' });
      if (cx !== exitCol) box({ x: x0 + cx * cell + cell / 2, y: y + wallH, z: zz0 + Hh * cell, hx: cell / 2 + th, hy: wallH, hz: th, kind: 'wall' });
    }
    [-1, 1].forEach(s => box({ x: s * W * cell / 2, y: y + wallH, z: zz0 + Hh * cell / 2, hx: th, hy: wallH, hz: Hh * cell / 2 + th, kind: 'wall' }));
    // tường trong: tìm một bức tường làm "cửa bí mật" rút ngắn đường đi nhiều nhất
    const start = [entryCol, 0], goal = [exitCol, Hh - 1];
    const base = bfs(m, W, Hh, start, goal);
    let best = null, gain = 0;
    for (const w of m.walls) {
      if (w.edge || w.open) continue;
      w.open = true; const p = bfs(m, W, Hh, start, goal); w.open = false;
      if (p && base && base.length - p.length > gain) { gain = base.length - p.length; best = w; }
    }
    for (const w of m.walls) {
      if (w.open || w.edge) continue;
      const cx = x0 + w.x * cell, cz = zz0 + w.z * cell;
      if (w.dir === 'h') box({ x: cx + cell / 2, y: y + wallH, z: cz, hx: cell / 2 + th, hy: wallH, hz: th, kind: w === best ? 'secret' : 'wall', secret: w === best ? i : undefined });
      else box({ x: cx, y: y + wallH, z: cz + cell / 2, hx: th, hy: wallH, hz: cell / 2 + th, kind: w === best ? 'secret' : 'wall', secret: w === best ? i : undefined });
    }
    // tường xoay (cánh quạt) và tường trượt
    const rot = [];
    for (let k = 0; k < 2; k++) rot.push([1 + Math.floor(R() * (W - 2)), 2 + k * 4 + Math.floor(R() * 3)]);
    rot.forEach(([gx, gz], k) => c.hazards.push({ type: 'rotor', sec: i, x: x0 + gx * cell, y: y + wallH, z: zz0 + gz * cell, len: cell * 0.5, th: 0.3, hy: wallH, period: 5, turn: 1.1, ph: k * 2.5 }));
    const sz = zz0 + (3 + Math.floor(R() * 4)) * cell + cell / 2;
    box({ x: x0 + cell, y: y + wallH, z: sz, hx: cell / 2, hy: wallH, hz: th * 1.4, kind: 'slider', move: { ax: 1, ay: 0, az: 0, amp: cell * 1.5, period: 6, phase: R() * 6 } });
    sec.maze = { W, H: Hh, cell, x0, z0: zz0, walls: m.walls.filter(w => !w.open).map(w => ({ x: w.x, z: w.z, dir: w.dir, edge: !!w.edge, secret: w === best })), entryCol, exitCol };
    const toWp = (path) => path.map(([gx, gz]) => [x0 + gx * cell + cell / 2, zz0 + gz * cell + cell / 2]);
    sec.mazePath = base ? toWp(base) : [];
    if (best) { best.open = true; const p = bfs(m, W, Hh, start, goal); best.open = false; sec.mazePathSecret = p ? toWp(p) : sec.mazePath; }
    // đồng xu trong các ô trên đường đi
    const coins = (base || []).filter((_, k) => k % 4 === 2).slice(0, 6).map(([gx, gz]) => [x0 + gx * cell + cell / 2, y + 1, zz0 + gz * cell + cell / 2]);
    addCoins(c, i, coins);
    const bc = base ? base[Math.floor(base.length / 2)] : [0, 5];
    c.pickups.push({ id: `b${i}_0`, kind: 'box', x: x0 + bc[0] * cell + cell / 2, y: y + 1, z: zz0 + bc[1] * cell + cell / 2 });
    const zEnd = zz0 + Hh * cell + 4;
    sec.mid = { x: 0, y, z: zEnd - 2 };
    return { z: zEnd, y, waypoints: [[x0 + entryCol * cell + cell / 2, z + 1]] };
  },
  // Vòng 5: tháp – bậc nhảy đi lên, sàn di động, cầu nhảy lên tầng mới
  tower(c, box, sec, z, y, R, i) {
    const rise = 7;
    const steps = [];
    let sx = 0;
    for (let k = 0; k < 5; k++) {
      sx = clamp(sx + (R() < 0.5 ? -1 : 1) * (1.2 + R() * 1.6), -4, 4);
      const sy = y + 1.05 * (k + 1), sz = z + 2.6 + k * 3.3;
      box({ x: sx, y: sy - 0.4, z: sz, hx: 1.6, hy: 0.4, hz: 1.4, kind: k === 2 ? 'ice' : 'step' });
      steps.push([sx, sz, 'jump']);
    }
    const topY = y + 1.05 * 5;
    box({ x: 0, y: topY - 0.4, z: z + 20.5, hx: 2.6, hy: 0.4, hz: 1.6, kind: 'step' });
    // sàn di động tiến – lùi qua khoảng trống
    box({ x: 0, y: topY - 0.35, z: z + 25.5, hx: 1.8, hy: 0.35, hz: 1.8, kind: 'mover', move: { ax: 0, ay: 0, az: 1, amp: 2.2, period: 5, phase: R() * 6 } });
    box({ x: 0, y: topY - 0.4, z: z + 32, hx: 2.8, hy: 0.4, hz: 3, kind: 'step' });
    box({ x: 0, y: topY - 0.15, z: z + 31.6, hx: 1.4, hy: 0.3, hz: 1, kind: 'pad', power: PHYS.PAD + 1.5 });
    // búa con lắc trên bậc nhảy thứ ba
    const st3 = steps[2];
    c.hazards.push({ type: 'hammer', sec: i, px: st3[0], py: y + 1.05 * 3 + 7.9, pz: st3[1], arm: 6.6, r: 1.2, amp: 1.0, w: 1.5, ph: R() * 6 });
    box({ x: 0, y: y - 7, z: z + 17, hx: 14, hy: 0.6, hz: 18, kind: 'cushion' });
    // thân tháp (trang trí, không va chạm)
    c.decor.push({ type: 'towerBody', x: 0, y: y - 7, z: z + 17, top: y + rise, r: 13 });
    addCoins(c, i, steps.slice(1, 4).map(([x, zz], k) => [x, y + 1.05 * (k + 2) + 1, zz]));
    c.pickups.push({ id: `b${i}_0`, kind: 'box', x: 0, y: topY + 1, z: z + 20.5 });
    sec.mid = null;
    return { z: z + 35, y: y + rise, waypoints: [...steps, [0, z + 20.5, 'jump'], [0, z + 23.4, 'mover'], [0, z + 25.5, 'ride'], [0, z + 30.4], [0, z + 31.6, 'pad'], [0, z + 38]] };
  },
};

function addCoins(c, sec, list) { list.forEach(([x, y, z], k) => c.pickups.push({ id: `c${sec}_${k}`, kind: 'coin', x, y, z })); }

// mê cung hoàn hảo (DFS) rồi mở thêm vài bức tường để có nhiều lối đi
function makeMaze(W, H, R) {
  const walls = []; const key = (x, z, d) => `${x},${z},${d}`; const map = new Map();
  for (let z = 0; z <= H; z++) for (let x = 0; x < W; x++) { const w = { x, z, dir: 'h', edge: z === 0 || z === H, open: false }; walls.push(w); map.set(key(x, z, 'h'), w); }
  for (let z = 0; z < H; z++) for (let x = 0; x <= W; x++) { const w = { x, z, dir: 'v', edge: x === 0 || x === W, open: false }; walls.push(w); map.set(key(x, z, 'v'), w); }
  const seen = new Set(); const stack = [[0, 0]]; seen.add('0,0');
  while (stack.length) {
    const [x, z] = stack[stack.length - 1];
    const nb = [[x + 1, z, key(x + 1, z, 'v')], [x - 1, z, key(x, z, 'v')], [x, z + 1, key(x, z + 1, 'h')], [x, z - 1, key(x, z, 'h')]].filter(([a, b]) => a >= 0 && b >= 0 && a < W && b < H && !seen.has(`${a},${b}`));
    if (!nb.length) { stack.pop(); continue; }
    const [a, b, k] = nb[Math.floor(R() * nb.length)];
    map.get(k).open = true; seen.add(`${a},${b}`); stack.push([a, b]);
  }
  const inner = walls.filter(w => !w.edge && !w.open);
  for (let k = 0; k < Math.floor(inner.length * 0.12); k++) inner[Math.floor(R() * inner.length)].open = true;
  return { walls, map, key };
}
function bfs(m, W, H, [sx, sz], [gx, gz]) {
  const open = (x, z, d) => { const w = m.map.get(m.key(x, z, d)); return w && w.open; };
  const prev = new Map(); const q = [[sx, sz]]; prev.set(`${sx},${sz}`, null);
  while (q.length) {
    const [x, z] = q.shift();
    if (x === gx && z === gz) { const path = []; let k = `${x},${z}`; while (k) { path.unshift(k.split(',').map(Number)); k = prev.get(k); } return path; }
    const nb = [];
    if (x + 1 < W && open(x + 1, z, 'v')) nb.push([x + 1, z]);
    if (x - 1 >= 0 && open(x, z, 'v')) nb.push([x - 1, z]);
    if (z + 1 < H && open(x, z + 1, 'h')) nb.push([x, z + 1]);
    if (z - 1 >= 0 && open(x, z, 'h')) nb.push([x, z - 1]);
    for (const n of nb) { const k = `${n[0]},${n[1]}`; if (!prev.has(k)) { prev.set(k, `${x},${z}`); q.push(n); } }
  }
  return null;
}

// ---------------- Thời gian và sự kiện ----------------
// Các sự kiện làm thay đổi tốc độ chướng ngại vật được tích phân để chuyển động luôn liên tục.
export function warpTime(t, events, kind) {
  let tt = t;
  for (const e of events || []) {
    if (e.type !== kind) continue;
    const over = clamp(t - e.t0, 0, e.dur);
    tt += over * ((e.factor || 1.8) - 1);
  }
  return tt;
}
export function moverOffset(b, t) {
  const m = b.move; if (!m) return [0, 0, 0];
  const k = m.amp * Math.sin((2 * Math.PI * t) / m.period + m.phase);
  return [m.ax * k, m.ay * k, m.az * k];
}

// trạng thái chướng ngại vật động tại thời điểm t (giây kể từ khi vòng bắt đầu)
export function hammerHead(h, t, events) {
  const tt = warpTime(t, events, 'hammer_fast');
  const a = h.amp * Math.sin(h.w * tt + h.ph);
  const av = h.amp * h.w * Math.cos(h.w * tt + h.ph);
  return { x: h.px + Math.sin(a) * h.arm, y: h.py - Math.cos(a) * h.arm, z: h.pz, a, av };
}
export function sweeperAngle(s, t, events) { return s.w * warpTime(t, events, 'hammer_fast') + s.ph; }
export function rotorAngle(r, t, events) {
  const tt = warpTime(t, events, 'maze_spin');
  const rev = (events || []).some(e => e.type === 'maze_spin' && t >= e.t0) ? -1 : 1;
  const n = Math.floor((tt + r.ph) / r.period); const f = ((tt + r.ph) % r.period) / r.period;
  const k = clamp((f * r.period - (r.period - r.turn)) / r.turn, 0, 1);
  const e = k * k * (3 - 2 * k);
  return rev * (n + e) * Math.PI / 2;
}
// Bóng khổng lồ: thời điểm xuất phát được xác định bằng hạt giống nên mọi thiết bị thấy giống nhau.
export function ballsAt(h, t, events) {
  const out = [];
  const zig = (events || []).filter(e => e.type === 'ball_zigzag' && t >= e.t0 && t <= e.t0 + e.dur).length > 0;
  const len = h.z1 - h.z0;
  const first = Math.max(0, Math.floor((t - 6 - h.off) / h.period));
  const last = Math.floor((t - h.off) / h.period);
  for (let k = first; k <= last; k++) {
    const t0 = k * h.period + h.off; const tau = t - t0; if (tau < 0) continue;
    const R = rng(h.seed + k * 7919);
    const r = 1.05 + R() * 0.75; const v0 = 3 + R() * 2; const acc = 3.2;
    const d = v0 * tau + 0.5 * acc * tau * tau;
    if (d > len + 2) continue;
    const xBase = (R() * 2 - 1) * (h.hw - r);
    const wob = (zig ? 3.2 : 0.8 + R()) * Math.sin(tau * (zig ? 2.4 : 1.3) + R() * 6);
    const x = clamp(xBase + wob, -h.hw + r * 0.6, h.hw - r * 0.6);
    const z = h.z1 - d;
    const f = clamp((z - h.z0) / len, 0, 1);
    const bounce = Math.abs(Math.sin(tau * 3.1 + k)) * 0.5;
    const y = h.y0 + (h.y1 - h.y0) * f + r + bounce;
    const vz = -(v0 + acc * tau);
    out.push({ id: k, x, y, z, r, vz, roll: d / r, fade: d > len ? (d - len) / 2 : 0 });
  }
  return out;
}

// Sự kiện bất ngờ: mô tả hình học xác định từ hạt giống
export const EVENT_INFO = {
  banana: { name: 'Vỏ chuối!', desc: 'Những vỏ chuối xuất hiện trên đường – giẫm phải là trượt chân.' },
  tornado: { name: 'Gió lốc!', desc: 'Cơn lốc đi ngang đường đua, cuốn nhân vật lên cao.' },
  hammer_fast: { name: 'Búa quay nhanh!', desc: 'Búa và thanh quét bất ngờ xoay nhanh hơn.' },
  crumble: { name: 'Sàn biến mất!', desc: 'Các ô sàn lần lượt rơi xuống rồi trở lại.' },
  bubbles: { name: 'Bong bóng bay!', desc: 'Bong bóng lớn nhấc nhân vật lên không trung.' },
  chicken: { name: 'Gà khổng lồ!', desc: 'Một chú gà khổng lồ chạy ngang đường đua.' },
  resize: { name: 'Thu nhỏ – phóng to!', desc: 'Nhân vật bị thu nhỏ hoặc phóng to trong ít phút.' },
  low_gravity: { name: 'Trọng lực thay đổi!', desc: 'Một vùng trọng lực thấp – nhảy cao như trên Mặt Trăng.' },
  rainbow: { name: 'Cầu vồng xuất hiện!', desc: 'Cầu vồng mở ra một lối đi tắt.' },
  coin_rain: { name: 'Mưa vàng và vật phẩm!', desc: 'Đồng vàng và hộp quà rơi xuống đường đua.' },
  maze_spin: { name: 'Mê cung xoay hướng!', desc: 'Các bức tường xoay đổi chiều và quay nhanh hơn.' },
  ball_zigzag: { name: 'Bóng đổi hướng!', desc: 'Những quả bóng khổng lồ bất ngờ lăn zích zắc.' },
};
export const EVENTS_BY_ROUND = {
  hammer: ['banana', 'tornado', 'hammer_fast', 'crumble', 'bubbles', 'chicken', 'resize', 'low_gravity', 'rainbow', 'coin_rain'],
  bridge: ['tornado', 'crumble', 'bubbles', 'chicken', 'resize', 'low_gravity', 'rainbow', 'coin_rain'],
  balls: ['banana', 'tornado', 'bubbles', 'resize', 'low_gravity', 'coin_rain', 'ball_zigzag', 'chicken'],
  maze: ['banana', 'maze_spin', 'resize', 'coin_rain', 'chicken', 'bubbles'],
  tower: ['tornado', 'hammer_fast', 'bubbles', 'resize', 'low_gravity', 'rainbow', 'coin_rain'],
};
// dựng chi tiết sự kiện (vị trí, vật thể) trong đoạn sec
export function eventGeometry(course, e) {
  const sec = course.sections[e.sec]; if (!sec) return {};
  const R = rng(e.seed);
  const z0 = sec.z0, z1 = sec.z1, len = z1 - z0;
  const yAt = (z) => sectionFloorY(course, sec, z);
  switch (e.type) {
    case 'banana': return { peels: Array.from({ length: 7 }, (_, k) => { const z = z0 + 2 + R() * (len - 4); return { id: k, x: (R() * 2 - 1) * 3, z, y: yAt(z) }; }) };
    case 'tornado': { const z = z0 + len * (0.3 + R() * 0.4); return { z, y: yAt(z), r: 2.6, speed: 2.2 + R(), from: R() < 0.5 ? -1 : 1 }; }
    case 'crumble': { const z = course.stations[Math.min(e.sec + 1, course.stations.length - 1)]?.z0; const s = course.stations[e.sec + 1]; const zz = s ? s.z0 : course.finish.z0; const tiles = []; for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) tiles.push({ id: r * 4 + k, x: -6 + k * 4, z: zz + 1.5 + r * 2.4, y: (s ? s.y : course.finish.y), delay: (r * 4 + k) * 0.35 + R() * 0.3 }); return { tiles, z }; }
    case 'bubbles': return { bubbles: Array.from({ length: 6 }, (_, k) => { const z = z0 + 3 + R() * (len - 6); return { id: k, x0: (R() < 0.5 ? -1 : 1) * 11, z, y: yAt(z) + 1.4, speed: 1.4 + R() * 1.2, delay: k * 1.8 + R() }; }) };
    case 'chicken': { const z = z0 + len * (0.25 + R() * 0.5); return { z, y: yAt(z), speed: 5.5, from: R() < 0.5 ? -1 : 1, laps: 3 }; }
    case 'resize': return { big: R() < 0.5 };
    case 'low_gravity': return { z0: z0 + len * 0.15, z1: z0 + len * 0.85 };
    case 'rainbow': { const za = z0 + 1, zb = z1 - 1; const ya = yAt(za), yb = yAt(zb); return { za, zb, ya, yb, x: (R() < 0.5 ? -1 : 1) * 6.5 }; }
    case 'coin_rain': return { items: Array.from({ length: 14 }, (_, k) => { const z = z0 + 2 + R() * (len - 4); return { id: `e${e.id}_${k}`, kind: k % 5 === 0 ? 'box' : 'coin', x: (R() * 2 - 1) * 3.5, z, y: yAt(z) + 1, delay: R() * 3 }; }) };
    default: return {};
  }
}
// cao độ sàn chính trong một đoạn tại z (dùng cho sự kiện, camera, tự động điều khiển)
export function sectionFloorY(course, sec, z) {
  if (sec.ramp && z >= sec.ramp.z0 && z <= sec.ramp.z1) return sec.ramp.y0 + (sec.ramp.y1 - sec.ramp.y0) * (z - sec.ramp.z0) / (sec.ramp.z1 - sec.ramp.z0);
  if (sec.ramp && z > sec.ramp.z1) return sec.ramp.y1;
  if (course.type === 'tower') return sec.y0 + clamp((z - sec.z0) / (sec.z1 - sec.z0 - 4), 0, 1) * (sec.y1 - sec.y0);
  return sec.y0;
}
export function sectionAt(course, z) {
  for (const s of course.sections) if (z >= s.z0 - STATION_LEN && z < s.z1) return s;
  return course.sections[course.sections.length - 1];
}
export function killY(course, z) {
  if (z >= course.finish.z0 - 1) return course.finish.y - 12;
  const s = sectionAt(course, z); return s ? s.killY : -20;
}

// ---------------- Vị trí xuất phát tại trạm ----------------
export function spawnPoint(course, station, slot) {
  const st = station >= course.stations.length ? { z0: course.finish.z0 + 2, y: course.finish.y } : course.stations[station];
  const cols = 11, col = slot % cols, row = Math.floor(slot / cols) % 6;
  return { x: -6 + col * 1.2 + (row % 2) * 0.6, y: st.y + 0.02, z: st.z0 + 1.4 + row * 1.35 };
}
export function respawnPoint(course, cp, slot = 0) {
  const p = course.checkpoints[cp] || course.checkpoints[0];
  return { x: p.x + ((slot % 5) - 2) * 1.1, y: p.y + 0.05, z: p.z + Math.floor(slot / 5) % 3 * 0.9 };
}

// ---------------- Vật lý nhân vật ----------------
export function newChar(x, y, z) { return { x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: false, groundId: -1, groundKind: '', stun: 0, coyote: 0, jumpBuf: 0, dive: 0, diveCd: 0, float: 0, glide: 0, fell: false, landed: 0, hitAt: -9, bounced: 0, scale: 1 }; }

// world: { course, t, events, ctx:{ gateOpen:Set, secretOpen:Set, broken:Set, crumbleEv, rainbowEv, lowGravEv } }
function boxActive(b, w) {
  const ctx = w.ctx || {};
  if (b.kind === 'gate') return !(ctx.gateOpen && ctx.gateOpen.has(b.gate));
  if (b.kind === 'secret') return !(ctx.secretOpen && ctx.secretOpen.has(b.secret));
  if (b.kind === 'tile') return !(ctx.broken && ctx.broken.has(b.tile));
  if (b.kind === 'rainbow') return w.t >= b.t0 && w.t <= b.t1;
  if (b.kind === 'crumble') return !(w.t >= b.t0 + b.delay + 0.6 && w.t <= b.t0 + b.dur);
  return true;
}
function boxPos(b, t) { if (!b.move) return [b.x, b.y, b.z]; const o = moverOffset(b, t); return [b.x + o[0], b.y + o[1], b.z + o[2]]; }
function boxTop(b, lz) { if (b.kind === 'ramp') return b.y0 + (lz + b.hz) / (2 * b.hz) * (b.y1 - b.y0); return null; }

// danh sách hộp va chạm (tĩnh + sự kiện) – lưu bộ đệm theo đoạn để nhanh
export function worldBoxes(w) {
  const extra = w.extraBoxes || [];
  return extra.length ? w.course.boxes.concat(extra) : w.course.boxes;
}
// hộp tạm thời do sự kiện sinh ra (cầu vồng, ô sàn biến mất)
export function eventBoxes(course, events) {
  const out = [];
  for (const e of events || []) {
    if (e.type === 'rainbow') {
      const g = eventGeometry(course, e); const len = g.zb - g.za; const pitch = Math.atan2(g.yb - g.ya, len);
      const n = Math.max(1, Math.ceil(len / 4));
      for (let k = 0; k < n; k++) {
        const za = g.za + (len * k) / n, zb = g.za + (len * (k + 1)) / n; const ya = g.ya + (g.yb - g.ya) * (k / n), yb = g.ya + (g.yb - g.ya) * ((k + 1) / n);
        out.push({ kind: 'rainbow', x: g.x, y: (ya + yb) / 2, z: (za + zb) / 2, hx: 1.6, hz: (zb - za) / 2, y0: ya, y1: yb, ramp: true, t0: e.t0, t1: e.t0 + e.dur, c: 1, s: 0, yaw: 0, id: `rb${e.id}_${k}`, pitch });
      }
    } else if (e.type === 'crumble') {
      const g = eventGeometry(course, e);
      for (const tl of g.tiles) out.push({ kind: 'crumble', x: tl.x, y: tl.y + 0.02, z: tl.z, hx: 1.9, hy: 0.06, hz: 1.1, t0: e.t0, dur: e.dur, delay: tl.delay, c: 1, s: 0, yaw: 0, id: `cr${e.id}_${tl.id}`, overlay: true });
    }
  }
  return out;
}

// Một bước mô phỏng. inp: { mx, mz (hướng thế giới, |m| ≤ 1), jump, dive }. mods: { speed, jump, grav, shield, glide }
export function stepChar(ch, inp, dt, w, mods = {}) {
  const P = PHYS; const t = w.t; const events = w.events || [];
  const boxes = worldBoxes(w);
  const res = { hit: null, landedOn: null, fell: false, pad: false, tile: null };
  const sc = ch.scale || 1; const R = P.R * sc; const H = P.H * sc;
  // mang theo sàn di động
  if (ch.grounded && ch.groundId >= 0) {
    const b = w.course.boxes[ch.groundId];
    if (b && b.move) { const a = moverOffset(b, t - dt), c2 = moverOffset(b, t); ch.x += c2[0] - a[0]; ch.y += c2[1] - a[1]; ch.z += c2[2] - a[2]; }
  }
  // trọng lực (vùng trọng lực thấp)
  let grav = P.G * (mods.grav || 1);
  for (const e of events) if (e.type === 'low_gravity' && t >= e.t0 && t <= e.t0 + e.dur) { const g = e._geo || (e._geo = eventGeometry(w.course, e)); if (ch.z >= g.z0 && ch.z <= g.z1) grav *= 0.38; }
  if (ch.float > 0) { ch.float -= dt; grav = -2.2; ch.vy = Math.min(ch.vy, 2.6); }
  if (ch.glide > 0 && ch.vy < 0) { ch.glide -= dt; grav *= 0.18; ch.vy = Math.max(ch.vy, -2.2); }

  // điều khiển
  const ctrl = ch.stun > 0 ? 0 : 1; ch.stun = Math.max(0, ch.stun - dt);
  const onIce = ch.grounded && ch.groundKind === 'ice';
  const speed = P.RUN * (mods.speed || 1) * (sc < 1 ? 0.92 : sc > 1 ? 0.9 : 1);
  const tx = inp.mx * speed * ctrl, tz = inp.mz * speed * ctrl;
  const acc = (ch.grounded ? (onIce ? 9 : P.ACC) : P.AIRACC) * dt;
  if (ch.dive > 0) { ch.dive -= dt; }
  else {
    let dx = tx - ch.vx, dz = tz - ch.vz; const dl = Math.hypot(dx, dz);
    if (dl > acc) { dx *= acc / dl; dz *= acc / dl; }
    if (ctrl || !ch.grounded) { ch.vx += dx; ch.vz += dz; }
    if (!ctrl && ch.grounded) { const f = Math.max(0, 1 - P.FRICT * dt * 0.4); ch.vx *= f; ch.vz *= f; }
  }
  if (Math.hypot(inp.mx, inp.mz) > 0.1 && ctrl) ch.yaw = Math.atan2(inp.mx, inp.mz);
  // nhảy (có bộ đệm và thời gian "coyote")
  ch.coyote = ch.grounded ? 0.12 : Math.max(0, ch.coyote - dt);
  ch.jumpBuf = inp.jump ? 0.14 : Math.max(0, ch.jumpBuf - dt);
  if (ch.jumpBuf > 0 && ch.coyote > 0 && ctrl) { ch.vy = P.JUMP * (mods.jump || 1) * (sc < 1 ? 0.85 : 1); ch.grounded = false; ch.coyote = 0; ch.jumpBuf = 0; res.jumped = true; }
  // lao người (kỹ năng)
  ch.diveCd = Math.max(0, ch.diveCd - dt);
  if (inp.dive && ch.diveCd <= 0 && ctrl) { const fx = Math.sin(ch.yaw), fz = Math.cos(ch.yaw); ch.vx = fx * P.DIVE; ch.vz = fz * P.DIVE; if (ch.grounded) ch.vy = 4; ch.dive = 0.55; ch.diveCd = 2.5; res.dived = true; }

  ch.vy -= grav * dt;
  if (ch.vy < -40) ch.vy = -40;
  const prevY = ch.y;
  // di chuyển ngang rồi đẩy ra khỏi tường
  ch.x += ch.vx * dt; ch.z += ch.vz * dt;
  for (const b of boxes) {
    if (b.kind === 'ramp' || b.ramp || b.overlay || b.kind === 'cushion') continue;
    if (!boxActive(b, w)) continue;
    const [bx, by, bz] = boxPos(b, t);
    const top = by + b.hy, bot = by - b.hy;
    if (top <= ch.y + P.STEP || bot >= ch.y + H) continue;
    const dx = ch.x - bx, dz = ch.z - bz; const lx = dx * b.c + dz * b.s, lz = -dx * b.s + dz * b.c;
    const px = b.hx + R - Math.abs(lx), pz = b.hz + R - Math.abs(lz);
    if (px <= 0 || pz <= 0) continue;
    let nx, nz, pen;
    if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; pen = px; } else { nx = 0; nz = Math.sign(lz) || 1; pen = pz; }
    const wx = nx * b.c - nz * b.s, wz = nx * b.s + nz * b.c;
    ch.x += wx * pen; ch.z += wz * pen;
    const vn = ch.vx * wx + ch.vz * wz; if (vn < 0) { ch.vx -= vn * wx; ch.vz -= vn * wz; }
    if (b.move) { const a = moverOffset(b, t - dt), c2 = moverOffset(b, t); const mvx = (c2[0] - a[0]) / dt, mvz = (c2[2] - a[2]) / dt; if (mvx * wx + mvz * wz > 0) { ch.x += (c2[0] - a[0]); ch.z += (c2[2] - a[2]); } }
    if (b.kind === 'gate') res.gateBlocked = b.gate;
    if (b.kind === 'secret') res.secretBlocked = b.secret;
  }
  // tường xoay trong mê cung: đoạn thẳng đặc
  for (const h of w.course.hazards) {
    if (h.type !== 'rotor') continue;
    if (Math.abs(ch.z - h.z) > h.len + 2 || Math.abs(ch.x - h.x) > h.len + 2) continue;
    if (ch.y > h.y + h.hy || ch.y + H < h.y - h.hy) continue;
    const a = rotorAngle(h, t, events);
    for (const s of [1, -1]) {
      const ex = h.x + Math.sin(a) * h.len * s, ez = h.z + Math.cos(a) * h.len * s;
      const q = closestOnSeg(ch.x, ch.z, h.x, h.z, ex, ez); const dx = ch.x - q[0], dz = ch.z - q[1]; const d = Math.hypot(dx, dz);
      if (d < R + h.th && d > 1e-6) { const pen = R + h.th - d; ch.x += dx / d * pen; ch.z += dz / d * pen; const vn = (ch.vx * dx + ch.vz * dz) / d; if (vn < 0) { ch.vx -= vn * dx / d; ch.vz -= vn * dz / d; } }
    }
  }
  // chuyển động dọc + tìm mặt đất
  ch.y += ch.vy * dt;
  let ground = -Infinity, gBox = null;
  const holes = [];
  for (const b of boxes) if (b.kind === 'crumble' && t >= b.t0 + b.delay + 0.6 && t <= b.t0 + b.dur) holes.push(b);
  for (const b of boxes) {
    if (b.kind === 'crumble' || !boxActive(b, w)) continue;
    const [bx, by, bz] = boxPos(b, t);
    const dx = ch.x - bx, dz = ch.z - bz; const lx = dx * b.c + dz * b.s, lz = -dx * b.s + dz * b.c;
    const m = R * 0.55;
    if (Math.abs(lx) > b.hx + m || Math.abs(lz) > b.hz + m) continue;
    let top;
    if (b.kind === 'ramp' || b.ramp) top = (b.y0 + (clamp(lz, -b.hz, b.hz) + b.hz) / (2 * b.hz) * (b.y1 - b.y0));
    else top = by + (b.hy || 0);
    const reach = Math.max(prevY, ch.y) + P.STEP;
    if (top > reach) {
      // trần
      const bot = (b.kind === 'ramp' || b.ramp) ? top - (b.thick || 0.5) : by - b.hy;
      if (ch.vy > 0 && ch.y + H > bot && prevY + H <= bot + 0.05 && Math.abs(lx) < b.hx && Math.abs(lz) < b.hz) { ch.y = bot - H; ch.vy = 0; }
      continue;
    }
    if (holes.length && !(b.kind === 'ramp' || b.ramp) && holes.some(hl => Math.abs(ch.x - hl.x) < hl.hx && Math.abs(ch.z - hl.z) < hl.hz && Math.abs(top - (hl.y - 0.02)) < 0.3)) continue;
    if (top > ground) { ground = top; gBox = b; }
  }
  const wasGrounded = ch.grounded;
  if (gBox && ch.vy <= 0 && (ch.y <= ground + 0.001 || (wasGrounded && ch.y - ground < P.STEP * 0.8))) {
    if (!wasGrounded && prevY - ground > 0.15) { res.landedOn = gBox.kind; ch.landed = Math.min(1, -ch.vy / 20); }
    ch.y = ground; ch.vy = 0; ch.grounded = true; ch.groundId = typeof gBox.id === 'number' && gBox.move ? gBox.id : -1; ch.groundKind = gBox.kind;
    if (gBox.kind === 'tile') res.tile = gBox.tile;
    if (gBox.kind === 'pad') { ch.vy = gBox.power || P.PAD; ch.grounded = false; ch.vz = Math.max(ch.vz, 7.5); ch.vx *= 0.5; res.pad = true; }
    if (gBox.kind === 'cushion') { ch.vy = 9; ch.grounded = false; res.fell = 'cushion'; ch.bounced++; }
  } else { ch.grounded = false; ch.groundId = -1; ch.groundKind = ''; }
  // chướng ngại vật nguy hiểm
  if (t - ch.hitAt > 0.8) {
    const hit = hazardHit(ch, w, mods);
    if (hit) {
      ch.hitAt = t;
      if (mods.shield) { res.blocked = hit.type; ch.vx += hit.ix * 0.25; ch.vz += hit.iz * 0.25; }
      else { ch.vx = hit.ix; ch.vy = hit.iy; ch.vz = hit.iz; ch.stun = hit.stun ?? 0.9; ch.grounded = false; res.hit = hit.type; }
    }
  }
  if (ch.y < killY(w.course, ch.z)) res.fell = 'void';
  return res;
}
function closestOnSeg(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az; const l2 = vx * vx + vz * vz || 1;
  const k = clamp(((px - ax) * vx + (pz - az) * vz) / l2, 0, 1); return [ax + vx * k, az + vz * k];
}
export function hazardHit(ch, w, mods = {}) {
  const t = w.t, ev = w.events || []; const R = PHYS.R * (ch.scale || 1); const cy = ch.y + 0.75 * (ch.scale || 1);
  const tl = mods.slowHazards ? t - mods.slowHazards : t; // đồng hồ thần kỳ: chướng ngại vật chậm lại với người dùng
  for (const h of w.course.hazards) {
    if (h.type === 'hammer') {
      if (Math.abs(ch.z - h.pz) > 3) continue;
      const p = hammerHead(h, tl, ev); const d = Math.hypot(ch.x - p.x, cy - p.y, ch.z - p.z);
      if (d < R + h.r) { const s = Math.sign(p.av) || 1; return { type: 'hammer', ix: s * 15, iy: 9, iz: 2, stun: 1.2 }; }
    } else if (h.type === 'sweeper') {
      if (Math.abs(ch.z - h.z) > h.len + 1 || ch.y > h.y + 0.6 || ch.y + 0.4 < h.y - 0.6) continue;
      const a = sweeperAngle(h, tl, ev);
      for (const s of [1, -1]) {
        const ex = h.x + Math.cos(a) * h.len * s, ez = h.z + Math.sin(a) * h.len * s; const q = closestOnSeg(ch.x, ch.z, h.x, h.z, ex, ez);
        const d = Math.hypot(ch.x - q[0], ch.z - q[1]);
        if (d < R + h.th) { const tx = -Math.sin(a) * s, tz = Math.cos(a) * s; return { type: 'sweeper', ix: tx * 11, iy: 8, iz: tz * 11, stun: 0.9 }; }
      }
    } else if (h.type === 'balls') {
      if (ch.z < h.z0 - 3 || ch.z > h.z1 + 3) continue;
      for (const b of ballsAt(h, tl, ev)) { if (b.fade > 0.5) continue; const d = Math.hypot(ch.x - b.x, cy - b.y, ch.z - b.z); if (d < R + b.r) return { type: 'ball', ix: (ch.x - b.x) * 3, iy: 8, iz: b.vz * 1.4 - 4, stun: 1.1 }; }
    }
  }
  // sự kiện: gà khổng lồ, lốc xoáy, vỏ chuối, bong bóng
  for (const e of ev) {
    if (t < e.t0 || t > e.t0 + e.dur) continue;
    const g = e._geo || (e._geo = eventGeometry(w.course, e)); const k = t - e.t0;
    if (e.type === 'chicken') { const p = chickenPos(g, k); if (Math.hypot(ch.x - p.x, ch.z - p.z) < R + 1.6 && ch.y < p.y + 3) return { type: 'chicken', ix: p.dir * 13, iy: 10, iz: 3, stun: 1.2 }; }
    if (e.type === 'tornado') { const p = tornadoPos(g, k); if (Math.hypot(ch.x - p.x, ch.z - p.z) < R + g.r && ch.y < p.y + 6) return { type: 'tornado', ix: p.dir * 4, iy: 17, iz: 2, stun: 1.6 }; }
    if (e.type === 'banana' && ch.grounded) for (const pl of g.peels) if (Math.hypot(ch.x - pl.x, ch.z - pl.z) < R + 0.35 && Math.abs(ch.y - pl.y) < 0.6 && !(e._used && e._used.has(pl.id))) { (e._used || (e._used = new Set())).add(pl.id); return { type: 'banana', ix: ch.vx * 1.6 + 2, iy: 6, iz: ch.vz * 1.6 + 2, stun: 1.0, peel: pl.id }; }
    if (e.type === 'bubbles') for (const bb of g.bubbles) { const p = bubblePos(g, bb, k); if (p && Math.hypot(ch.x - p.x, cy - p.y, ch.z - p.z) < R + 1.1) { ch.float = 2.6; return { type: 'bubble', ix: ch.vx * 0.3, iy: 3, iz: ch.vz * 0.3 + 1, stun: 2.4 }; } }
  }
  return null;
}
export function chickenPos(g, k) {
  const span = 26; const run = (k * g.speed) % (span * 2); const dir0 = g.from;
  const fwd = run < span; const x = dir0 * (-span / 2 + (fwd ? run : span * 2 - run));
  return { x, y: g.y, z: g.z + Math.sin(k * 1.7) * 2, dir: dir0 * (fwd ? 1 : -1) };
}
export function tornadoPos(g, k) {
  const span = 22; const run = (k * g.speed) % (span * 2); const fwd = run < span;
  return { x: g.from * (-span / 2 + (fwd ? run : span * 2 - run)), y: g.y, z: g.z + Math.sin(k * 0.8) * 4, dir: g.from * (fwd ? 1 : -1) };
}
export function bubblePos(g, bb, k) {
  const kk = k - bb.delay; if (kk < 0) return null;
  const x = bb.x0 - Math.sign(bb.x0) * kk * bb.speed; if (Math.abs(x) > 12) return null;
  return { x, y: bb.y + Math.sin(kk * 2) * 0.4, z: bb.z };
}

// ---------------- Kiểm tra hợp lệ phía máy chủ ----------------
export const MAX_SPEED = 26; // m/s – đã tính cú văng do va chạm và cầu nhảy
export function legalMove(course, prev, next, dtSec, ctx) {
  if (!Number.isFinite(next.x) || !Number.isFinite(next.y) || !Number.isFinite(next.z)) return 'nan';
  if (Math.abs(next.x) > 22 || next.z < -8 || next.z > course.length + 8 || next.y > course.endY + 40 || next.y < -80) return 'bounds';
  const dh = Math.hypot(next.x - prev.x, next.z - prev.z);
  if (dh > MAX_SPEED * Math.max(0.05, dtSec) * (ctx.speedMul || 1) + 2.5) return 'speed';
  if (next.y - prev.y > 22 * Math.max(0.1, dtSec) + 3) return 'fly';
  // không được vượt qua cổng còn đóng
  for (const st of course.stations) {
    if (ctx.gateOpen.has(st.index)) continue;
    if (next.z > st.gateZ + 0.6 && next.y > st.y - 6) return 'gate';
    break;
  }
  return null;
}
export function progressOf(course, p) { return clamp(p.z / course.length, 0, 1); }

// Tự động điều khiển: trả về đầu vào { mx, mz, jump } hướng tới điểm mốc tiếp theo
export function autoPilot(ch, course, w, mem) {
  const sec = sectionAt(course, ch.z);
  const ctx = w.ctx || {};
  if (!mem.sec || mem.sec !== sec) { mem.sec = sec; mem.wp = buildAutoPath(course, sec, ctx, mem); mem.i = 0; mem.wait = 0; }
  const st = course.stations[sec.index];
  let target;
  if (st && ch.z < st.gateZ - 0.3) target = [clamp(ch.x, -2, 2), st.gateZ + 1];
  if (!target) {
    if (course.type === 'bridge') {
      mem.wp = buildAutoPath(course, sec, ctx, mem);
      let j = 0, bd = 1e9; mem.wp.forEach((p, k) => { const d = dist2(ch, p); if (d < bd) { bd = d; j = k; } });
      const a = mem.wp[j], b = mem.wp[j + 1];
      mem.i = j;
      if (b && (bd < 0.7 || (ch.x - a[0]) * (b[0] - a[0]) + (ch.z - a[1]) * (b[1] - a[1]) > 0)) mem.i = j + 1;
    } else while (mem.i < mem.wp.length - 1 && (mem.wp[mem.i][2] === 'ride' ? rideDone(ch, course, mem.wp[mem.i], w) : dist2(ch, mem.wp[mem.i]) < 1.1 && Math.abs(ch.z - mem.wp[mem.i][1]) < 1.2)) mem.i++;
    if (mem.i > 0 && mem.wp[mem.i - 1] && ch.z < mem.wp[mem.i - 1][1] - 4) mem.i = nearestWp(ch, mem.wp);
    target = mem.wp[mem.i] || [0, sec.z1 + 4];
  }
  let dx = target[0] - ch.x, dz = target[1] - ch.z; const d = Math.hypot(dx, dz) || 1;
  let mx = dx / d, mz = dz / d; let jump = false;
  const tag = target[2];
  // chờ búa đi qua
  if (course.type === 'hammer' || course.type === 'tower') {
    for (const h of course.hazards) {
      if (h.type === 'hammer' && h.pz - ch.z > 0.5 && h.pz - ch.z < 3.2) { const p = hammerHead(h, w.t + 0.35, w.events); if (Math.abs(p.x - ch.x) < 3.2) { mx = 0; mz = 0; } }
      if (h.type === 'sweeper' && Math.abs(h.z - ch.z) < h.len + 0.6 && Math.abs(h.x - ch.x) < h.len + 0.6 && ch.grounded && Math.abs(ch.y + 0.55 - h.y) < 0.5) {
        const a = sweeperAngle(h, w.t + 0.22, w.events);
        for (const sg of [1, -1]) { const q = closestOnSeg(ch.x, ch.z, h.x, h.z, h.x + Math.cos(a) * h.len * sg, h.z + Math.sin(a) * h.len * sg); if (Math.hypot(ch.x - q[0], ch.z - q[1]) < PHYS.R + h.th + 0.35) jump = true; }
      }
    }
  }
  if (course.type === 'balls') {
    for (const h of course.hazards) if (h.type === 'balls') for (const b of ballsAt(h, w.t + 0.4, w.events)) {
      if (b.z > ch.z && b.z - ch.z < 7 && Math.abs(b.x - ch.x) < b.r + 1.3) { mx = Math.sign(ch.x - b.x || 1) * 1; mz = 0.15; }
    }
  }
  if (tag === 'jump' && d < 2.2 && ch.grounded && target[1] > ch.z + 1) jump = true;
  // sắp hụt chân ở mép: nhảy
  if (ch.grounded && (mx || mz)) {
    const gy = groundAt(w, ch.x + mx * 0.75, ch.z + mz * 0.75, ch.y); if (gy < ch.y - 1.2) jump = true;
    const hy = groundAt(w, ch.x + mx * 0.9, ch.z + mz * 0.9, ch.y + 2.2); if (hy > ch.y + PHYS.STEP && hy < ch.y + 2) jump = true;
  }
  if (tag === 'mover') { const b = course.boxes.find(bb => bb.kind === 'mover' && Math.abs(bb.z - target[1] - 2.1) < 3); if (b) { const o = moverOffset(b, w.t); if (o[2] > -1.6) { mx = 0; mz = 0; } else { mx *= 0.5; mz *= 0.5; if (d < 1.6) jump = true; } } }
  if (tag === 'ride') { if (ch.grounded && ch.groundKind === 'mover') { mx = (target[0] - ch.x) * 0.5; mz = 0; } else { mx *= 0.5; mz *= 0.5; if (d < 1.6 && ch.grounded) jump = true; } }
  if (course.type === 'hammer' && Math.abs(ch.z - (sec.z0 + 27.5)) < 1 && ch.grounded) jump = true;
  if (ch.grounded && ch.stun <= 0) { mem.stuckT = (mem.lastZ !== undefined && Math.abs(ch.z - mem.lastZ) < 0.01 && (mx || mz)) ? (mem.stuckT || 0) + w.dt : 0; mem.lastZ = ch.z; if (mem.stuckT > 0.8) { jump = true; mem.stuckT = 0; } }
  // mê cung: bị tường xoay đẩy sang ô khác thì tìm đường lại
  if (course.type === 'maze' && sec.maze && w.t - (mem.replan || 0) > 0.5) {
    mem.replan = w.t; const M = sec.maze;
    const gx = Math.floor((ch.x - M.x0) / M.cell), gz = Math.floor((ch.z - M.z0) / M.cell);
    if (gx >= 0 && gx < M.W && gz >= 0 && gz < M.H) {
      const cx = M.x0 + gx * M.cell + M.cell / 2, cz = M.z0 + gz * M.cell + M.cell / 2;
      if (!mem.wp.some(p => Math.abs(p[0] - cx) < 0.1 && Math.abs(p[1] - cz) < 0.1)) { mem.cx = ch.x; mem.cz = ch.z; mem.wp = buildAutoPath(course, sec, ctx, mem); mem.i = 0; }
    }
  }
  return { mx, mz, jump, dive: false };
}
export function groundAt(w, x, z, y) {
  let best = -Infinity;
  for (const b of worldBoxes(w)) {
    if (b.kind === 'crumble' || b.kind === 'cushion' || !boxActive(b, w)) continue;
    const [bx, by, bz] = boxPos(b, w.t); const dx = x - bx, dz = z - bz; const lx = dx * b.c + dz * b.s, lz = -dx * b.s + dz * b.c;
    if (Math.abs(lx) > b.hx || Math.abs(lz) > b.hz) continue;
    const top = (b.kind === 'ramp' || b.ramp) ? b.y0 + (lz + b.hz) / (2 * b.hz) * (b.y1 - b.y0) : by + b.hy;
    if (top <= y + PHYS.STEP && top > best) best = top;
  }
  return best;
}
function mazeRoute(M, start, secret) {
  const closed = new Set(M.walls.filter(w => !(secret && w.secret)).map(w => `${w.x},${w.z},${w.dir}`));
  const open = (x, z, d) => !closed.has(`${x},${z},${d}`);
  const goal = [M.exitCol, M.H - 1]; const prev = new Map([[start.join(','), null]]); const q = [start];
  while (q.length) {
    const [x, z] = q.shift();
    if (x === goal[0] && z === goal[1]) { const out = []; let k = `${x},${z}`; while (k) { const [a, b] = k.split(',').map(Number); out.unshift([M.x0 + a * M.cell + M.cell / 2, M.z0 + b * M.cell + M.cell / 2]); k = prev.get(k); } return out; }
    const nb = [];
    if (x + 1 < M.W && open(x + 1, z, 'v')) nb.push([x + 1, z]);
    if (x > 0 && open(x, z, 'v')) nb.push([x - 1, z]);
    if (z + 1 < M.H && open(x, z + 1, 'h')) nb.push([x, z + 1]);
    if (z > 0 && open(x, z, 'h')) nb.push([x, z - 1]);
    for (const n of nb) { const k = n.join(','); if (!prev.has(k)) { prev.set(k, `${x},${z}`); q.push(n); } }
  }
  return null;
}
function rideDone(ch, course, wp, w) {
  if (wp[2] !== 'ride') return true;
  const b = course.boxes.find(bb => bb.kind === 'mover' && Math.abs(bb.z - wp[1]) < 1); if (!b) return true;
  return ch.grounded && ch.groundKind === 'mover' && moverOffset(b, w.t)[2] > 1.4;
}
const dist2 = (ch, p) => Math.hypot(ch.x - p[0], ch.z - p[1]);
function nearestWp(ch, wp) { let b = 0, bd = 1e9; wp.forEach((p, i) => { const d = dist2(ch, p); if (d < bd && p[1] >= ch.z - 1) { bd = d; b = i; } }); return b; }
function buildAutoPath(course, sec, ctx, mem) {
  if (course.type === 'maze') {
    const M = sec.maze; const gx = ((mem.cx ?? -99) - M.x0) / M.cell, gz = ((mem.cz ?? -99) - M.z0) / M.cell;
    if (gx >= 0 && gx < M.W && gz >= 0 && gz < M.H) {
      const r = mazeRoute(M, [Math.floor(gx), Math.floor(gz)], ctx.secretOpen && ctx.secretOpen.has(sec.index));
      if (r) return [...r, [r[r.length - 1][0], M.z0 + M.H * M.cell + 1], [0, sec.z1 + 4]];
    }
    if (gz >= M.H) return [[mem.cx, mem.cz + 0.5], [0, sec.z1 + 4]];
    const path = ctx.secretOpen && ctx.secretOpen.has(sec.index) ? sec.mazePathSecret : sec.mazePath;
    return [...sec.waypoints, [path[0]?.[0] ?? 0, sec.maze.z0 - 0.5], ...path, [path[path.length - 1]?.[0] ?? 0, sec.maze.z0 + sec.maze.H * sec.maze.cell + 1], [0, sec.z1 + 4]];
  }
  if (course.type === 'bridge') {
    // Dijkstra trên lưới ô (4 hướng): ưu tiên ô đã biết an toàn / được gợi ý, tránh ô đã vỡ
    const R = rng((mem.seed || 1) + sec.index * 31);
    const rows = sec.rows, id = (r, k) => `${sec.index}-${r}-${k}`;
    const cost = (r, k) => { const t = id(r, k); if (ctx.broken && ctx.broken.has(t)) return Infinity; if ((ctx.safe && ctx.safe.has(t)) || (ctx.hint && ctx.hint.has(t))) return 1; return 4 + ((mem.noise || (mem.noise = {}))[t] ??= R() * 2); };
    const dist = new Map(), prev = new Map(), open = [];
    for (let k = 0; k < 3; k++) { const c = cost(0, k); if (c < Infinity) { dist.set(`0,${k}`, c); open.push([c, 0, k]); } }
    let end = null;
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]); const [d, r, k] = open.shift();
      if (d > (dist.get(`${r},${k}`) ?? Infinity)) continue;
      if (r === rows - 1) { end = [r, k]; break; }
      for (const [nr, nk, extra] of [[r + 1, k, 0], [r, k - 1, 0], [r, k + 1, 0], [r - 1, k, 0], [r + 1, k - 1, 1.5], [r + 1, k + 1, 1.5]]) {
        if (nr < 0 || nr >= rows || nk < 0 || nk > 2) continue;
        const nd = d + cost(nr, nk) + extra; if (nd === Infinity) continue;
        if (nd < (dist.get(`${nr},${nk}`) ?? Infinity)) { dist.set(`${nr},${nk}`, nd); prev.set(`${nr},${nk}`, `${r},${k}`); open.push([nd, nr, nk]); }
      }
    }
    const pts = [];
    let cur = end ? `${end[0]},${end[1]}` : null;
    while (cur) { const [r, k] = cur.split(',').map(Number); pts.unshift([sec.cols[k], sec.z0 + 3 + sec.pitch * r + sec.pitch / 2]); cur = prev.get(cur); }
    if (pts.length) pts.unshift([pts[0][0], sec.z0 + 1.6]);
    pts.push([pts.length ? pts[pts.length - 1][0] : 0, sec.z1 - 2], [0, sec.z1 + 4]);
    return pts;
  }
  return [...sec.waypoints, [0, sec.z1 + 4]];
}

// Bí mật của cây cầu (chỉ máy chủ biết hạt giống): đường an toàn liền mạch, mỗi hàng lệch tối đa 1 cột so với hàng trước
export function bridgeSecret(course, secretSeed) {
  const R = rng(secretSeed);
  const safe = new Set();
  for (const s of course.sections) {
    if (!s.rows) continue;
    let k = Math.floor(R() * 3);
    for (let r = 0; r < s.rows; r++) {
      if (r > 0) k = clamp(k + Math.floor(R() * 3) - 1, 0, 2);
      safe.add(`${s.index}-${r}-${k}`);
      if (R() < 0.22) safe.add(`${s.index}-${r}-${clamp(k + (R() < 0.5 ? -1 : 1), 0, 2)}`);
    }
  }
  return safe;
}
