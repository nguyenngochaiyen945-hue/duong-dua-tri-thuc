// Mô phỏng: nhân vật tự động điều khiển phải đi hết từng vòng (kiểm tra bản đồ có thể vượt qua và vật lý ổn định)
'use strict';
const C = require('../public/js/shared/course.mjs');

function run(type, stations, seed, { events = [], log = false } = {}) {
  const course = C.buildCourse(type, stations, seed);
  const sp = C.spawnPoint(course, 0, 5);
  const ch = C.newChar(sp.x, sp.y, sp.z);
  const ctx = { gateOpen: new Set(course.stations.map(s => s.index)), secretOpen: new Set(), broken: new Set(), safe: new Set(), hint: new Set() };
  // bí mật của cầu: mỗi hàng có 1 ô an toàn
  const safeTiles = C.bridgeSecret(course, seed * 13 + 7);
  const mem = { seed };
  const dt = 1 / 60; let t = 0; let falls = 0, hits = 0, maxZ = ch.z; let lastCp = 0;
  const extra = C.eventBoxes(course, events);
  while (t < 60 * stations + 60) {
    const w = { course, t, dt, events, ctx, extraBoxes: extra };
    const inp = C.autoPilot(ch, course, w, mem);
    const r = C.stepChar(ch, inp, dt, w, {});
    if (r.tile && !ctx.safe.has(r.tile) && !ctx.broken.has(r.tile)) { if (safeTiles.has(r.tile)) ctx.safe.add(r.tile); else ctx.broken.add(r.tile); }
    if (r.hit) hits++;
    if (ch.grounded) { maxZ = Math.max(maxZ, ch.z); course.checkpoints.forEach((cp, k) => { if (cp.z <= maxZ + 0.5 && Math.abs(ch.y - cp.y) < 3) lastCp = Math.max(lastCp, k); }); }
    if (r.fell) {
      falls++;
      const p = C.respawnPoint(course, lastCp, falls); Object.assign(ch, C.newChar(p.x, p.y, p.z)); mem.sec = null;
      if (log) console.log(`  ngã (${r.fell}) t=${t.toFixed(1)} → cp ${lastCp}`);
    }
    if (ch.z >= course.finish.lineZ && ch.y > course.finish.y - 1) return { ok: true, t, falls, hits, course };
    t += dt;
  }
  return { ok: false, t, falls, hits, z: ch.z, y: ch.y, course, maxZ };
}

let fail = 0;
for (const type of C.ROUND_KEYS) {
  for (const seed of [1, 77, 4242]) {
    const r = run(type, 3, seed);
    const msg = `${type.padEnd(7)} seed ${String(seed).padEnd(5)} ${r.ok ? 'VỀ ĐÍCH' : 'KẸT'} sau ${r.t.toFixed(1)} s • ngã ${r.falls} • trúng ${r.hits}` + (r.ok ? '' : ` • z=${r.z.toFixed(1)} y=${r.y.toFixed(1)} maxZ=${r.maxZ.toFixed(1)}/${r.course.length.toFixed(0)}`);
    console.log(msg);
    if (!r.ok) fail++;
  }
}
// sự kiện bất ngờ không làm kẹt vĩnh viễn
const evs = [{ id: 1, type: 'rainbow', sec: 0, t0: 1, dur: 20, seed: 5 }, { id: 2, type: 'crumble', sec: 0, t0: 1, dur: 12, seed: 9 }, { id: 3, type: 'low_gravity', sec: 1, t0: 0, dur: 60, seed: 3 }, { id: 4, type: 'hammer_fast', sec: 0, t0: 0, dur: 30, factor: 1.8, seed: 1 }];
const r = run('hammer', 2, 99, { events: evs });
console.log(`hammer + sự kiện: ${r.ok ? 'VỀ ĐÍCH' : 'KẸT'} sau ${r.t.toFixed(1)} s • ngã ${r.falls}`);
if (!r.ok) fail++;
console.log(fail ? `\n${fail} lần chạy bị kẹt` : '\nTất cả các vòng đều vượt qua được.');
process.exit(fail ? 1 : 0);
