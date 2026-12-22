// Dựng hình đường đua từ dữ liệu buildCourse(): quần đảo bay trên trời, trạm tri thức, cổng năng lượng,
// búa con lắc, thanh quét, bóng khổng lồ, mê cung hàng rào, tháp, vật phẩm, vương miện và các sự kiện bất ngờ.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as C from '../shared/course.mjs';
import { toon, mesh, G, canvasTex, skyMaterial, glowTexture } from './toon.js';

export const SKIES = {
  day: { top: '#3d8bff', mid: '#aee3ff', bottom: '#fff4e0', fog: '#cfeeff', sun: '#fff6e0', hemi: ['#dff4ff', '#7a8f6a'] },
  sunset: { top: '#5b4bd8', mid: '#ffb38a', bottom: '#ffe3b0', fog: '#ffc9a8', sun: '#ffd9a8', hemi: ['#ffe0d0', '#7a6a8f'] },
  dusk: { top: '#2a1f6b', mid: '#a77bff', bottom: '#ffc4e8', fog: '#c8a8ff', sun: '#ffe0ff', hemi: ['#e8dcff', '#5a5a8f'] },
  gold: { top: '#ff9a3d', mid: '#ffe08a', bottom: '#fff7d6', fog: '#ffe9b8', sun: '#fff0c8', hemi: ['#fff1d0', '#8f7a5a'] },
};
const TILE_COLORS = ['#ff7ab6', '#ffd25e', '#6fe0ff', '#9b8cff', '#7dea8f'];
const rb = (w, h, d, r = 0.12, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));

// kết cấu sinh bằng canvas
const texCache = {};
function tex(name, fn, repeat) { const k = name + (repeat ? repeat.join('x') : ''); if (!texCache[k]) texCache[k] = canvasTex(256, 256, fn, { repeat }); return texCache[k]; }
const T = {
  path: (rx, rz) => tex('path', (g, w) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w); g.fillStyle = '#f1e6ff'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * 64, j * 64, 64, 64); g.strokeStyle = 'rgba(160,120,220,.35)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, w - 4); }, [rx, rz]),
  grass: () => tex('grass', (g, w) => { g.fillStyle = '#7ddc6a'; g.fillRect(0, 0, w, w); for (let i = 0; i < 380; i++) { g.fillStyle = Math.random() < 0.5 ? '#6ccf5c' : '#8fe57a'; g.fillRect(Math.random() * w, Math.random() * w, 3, 6); } }, [3, 3]),
  hedge: () => tex('hedge', (g, w) => { g.fillStyle = '#3fae5a'; g.fillRect(0, 0, w, w); for (let i = 0; i < 140; i++) { g.fillStyle = ['#56c46c', '#349a4c', '#69d07c'][i % 3]; g.beginPath(); g.arc(Math.random() * w, Math.random() * w, 6 + Math.random() * 12, 0, 7); g.fill(); } }, [1, 1]),
  stripes: () => tex('stripes', (g, w) => { g.fillStyle = '#ffd23f'; g.fillRect(0, 0, w, w); g.fillStyle = '#ff7a59'; for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 32, 0); g.lineTo(i * 64 + 32 + w, w); g.lineTo(i * 64 + w, w); g.fill(); } }, [2, 1]),
  pad: () => tex('pad', (g, w) => { g.fillStyle = '#ff5fa2'; g.fillRect(0, 0, w, w); g.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) { g.beginPath(); const y = 200 - k * 70; g.moveTo(128, y - 60); g.lineTo(200, y); g.lineTo(170, y); g.lineTo(128, y - 30); g.lineTo(86, y); g.lineTo(56, y); g.fill(); } }),
  ice: () => tex('ice', (g, w) => { const gr = g.createLinearGradient(0, 0, w, w); gr.addColorStop(0, '#dff7ff'); gr.addColorStop(1, '#9fe3ff'); g.fillStyle = gr; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(Math.random() * w, Math.random() * w); g.lineTo(Math.random() * w, Math.random() * w); g.stroke(); } }, [2, 2]),
  cushion: () => tex('cushion', (g, w) => { g.fillStyle = '#ffb3d1'; g.fillRect(0, 0, w, w); g.fillStyle = '#ff8fbd'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(32 + i * 64, 32 + j * 64, 7, 0, 7); g.fill(); } }, [6, 8]),
  ball: () => tex('ball', (g, w) => { const cs = ['#ff5f6d', '#ffd23f', '#4fd1c5', '#8f7bff', '#ffffff', '#ff8fd1']; for (let i = 0; i < 6; i++) { g.fillStyle = cs[i]; g.fillRect(i * w / 6, 0, w / 6 + 1, w); } }),
  rock: () => tex('rock', (g, w) => { g.fillStyle = '#a9886a'; g.fillRect(0, 0, w, w); for (let i = 0; i < 90; i++) { g.fillStyle = ['#94755a', '#b8987a', '#8a6b52'][i % 3]; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * w, 8 + Math.random() * 20, 5 + Math.random() * 10, Math.random() * 3, 0, 7); g.fill(); } }, [3, 1]),
  gate: () => tex('gate', (g, w) => { const gr = g.createLinearGradient(0, 0, 0, w); gr.addColorStop(0, 'rgba(120,220,255,.15)'); gr.addColorStop(0.5, 'rgba(160,240,255,.55)'); gr.addColorStop(1, 'rgba(120,220,255,.15)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, i * 32 + 16 + Math.sin(x / 20 + i) * 6); g.stroke(); } }, [4, 1]),
  finish: () => tex('finish', (g, w) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#222' : '#fff'; g.fillRect(i * 32, j * 32, 32, 32); } }, [8, 1]),
  secret: () => tex('secret', (g, w) => { g.fillStyle = '#3fae5a'; g.fillRect(0, 0, w, w); for (let i = 0; i < 120; i++) { g.fillStyle = ['#56c46c', '#349a4c', '#62c97a'][i % 3]; g.beginPath(); g.arc(Math.random() * w, Math.random() * w, 6 + Math.random() * 12, 0, 7); g.fill(); } g.strokeStyle = 'rgba(255,230,120,.35)'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 60, 0, 7); g.stroke(); }),
};
function signTexture(text, sub, bg = '#7b4dff') {
  return canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = bg; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 40); g.fill(); g.lineWidth = 10; g.strokeStyle = '#ffffff'; g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = '900 64px "Baloo 2", "Segoe UI", sans-serif'; g.fillText(text, w / 2, sub ? 78 : 102);
    if (sub) { g.font = '700 34px "Baloo 2", "Segoe UI", sans-serif'; g.fillStyle = '#fff3b0'; g.fillText(sub, w / 2, 128); }
  });
}

export class CourseView {
  constructor(scene, course, { quality = 'high', sky } = {}) {
    this.scene = scene; this.course = course; this.quality = quality; this.root = new THREE.Group(); scene.add(this.root);
    this.boxMeshes = new Map(); this.gates = []; this.secrets = []; this.tiles = new Map(); this.movers = []; this.hazards = []; this.pickups = new Map(); this.eventViews = new Map();
    this.skyKey = sky || C.ROUNDS[course.type]?.sky || 'day';
    this.R = C.rng(course.seed ^ 77);
    this.buildEnv(); this.buildBoxes(); this.buildHazards(); this.buildPickups(); this.buildDecor();
  }
  add(o) { this.root.add(o); return o; }
  m(geo, mat, o = {}) { return mesh(geo, mat, { cast: this.quality !== 'low' && o.cast !== false, receive: o.receive ?? true, out: this.quality === 'high' ? (o.out || 0) : 0 }); }

  // ---------- bầu trời, ánh sáng, mây, đảo xa ----------
  buildEnv() {
    const S = SKIES[this.skyKey]; const sc = this.scene; const c = this.course;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMaterial(S.top, S.mid, S.bottom)); sky.renderOrder = -10; this.add(sky); this.sky = sky;
    sc.fog = new THREE.Fog(S.fog, 70, 330);
    const hemi = new THREE.HemisphereLight(S.hemi[0], S.hemi[1], 1.25); this.add(hemi);
    const sun = new THREE.DirectionalLight(S.sun, 2.2); sun.position.set(30, 60, -20);
    if (this.quality !== 'low') { sun.castShadow = true; sun.shadow.mapSize.set(this.quality === 'high' ? 2048 : 1024, this.quality === 'high' ? 2048 : 1024); const cam = sun.shadow.camera; cam.left = -36; cam.right = 36; cam.top = 36; cam.bottom = -36; cam.near = 1; cam.far = 160; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; }
    this.add(sun); this.add(sun.target); this.sun = sun;
    // mặt trời phát sáng
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: S.sun, transparent: true, depthWrite: false, fog: false })); glow.scale.set(160, 160, 1); glow.position.set(260, 220, c.length + 300); this.add(glow);
    // biển mây bên dưới
    const cloudTex = canvasTex(512, 512, (g, w) => { g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, w, w); for (let i = 0; i < 70; i++) { const x = Math.random() * w, y = Math.random() * w, r = 30 + Math.random() * 70; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } }, { repeat: [6, 6] });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.9, depthWrite: false, color: S.bottom })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -46, c.length / 2); this.add(sea); this.sea = sea;
    const under = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshBasicMaterial({ color: S.bottom, fog: true })); under.rotation.x = -Math.PI / 2; under.position.set(0, -60, c.length / 2); this.add(under);
    // đám mây bồng bềnh
    const cm = toon('#ffffff', { rim: 0.5 }); this.clouds = [];
    const R = this.R;
    for (let i = 0; i < (this.quality === 'low' ? 14 : 30); i++) {
      const g = new THREE.Group(); const n = 4 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) { const s = new THREE.Mesh(G.sphere(1, 12, 9), cm); const r = 2 + R() * 3; s.scale.set(r, r * 0.75, r); s.position.set((k - n / 2) * 2.6, R() * 1.5, R() * 2); g.add(s); }
      const side = R() < 0.5 ? -1 : 1; g.position.set(side * (30 + R() * 120), -18 + R() * 50, -60 + R() * (c.length + 160)); g.userData.v = 0.3 + R() * 0.6; this.add(g); this.clouds.push(g);
    }
    // đảo bay xa (trang trí)
    for (let i = 0; i < (this.quality === 'low' ? 6 : 14); i++) {
      const side = R() < 0.5 ? -1 : 1; const s = 4 + R() * 10;
      const isl = this.island(s, s * (1.3 + R()), R() < 0.6);
      isl.position.set(side * (26 + R() * 70), -12 + R() * 26, -20 + R() * (c.length + 40)); isl.userData.bob = R() * 6; this.add(isl); (this.floaters ||= []).push(isl);
    }
  }
  island(r, depth, trees = true) {
    const g = new THREE.Group();
    const top = this.m(G.cyl(r, r * 0.92, 1.2, 18), toon('#7ddc6a', {}), { out: 0.04 }); top.material = new THREE.MeshToonMaterial({ map: T.grass(), gradientMap: toon('#fff').gradientMap }); top.position.y = -0.6; g.add(top);
    const rock = this.m(G.cone(r * 0.95, depth, 9), new THREE.MeshToonMaterial({ map: T.rock(), gradientMap: toon('#fff').gradientMap }), { cast: false }); rock.rotation.x = Math.PI; rock.position.y = -1.2 - depth / 2; g.add(rock);
    if (trees) { const n = Math.max(1, Math.floor(r / 2.5)); for (let k = 0; k < n; k++) { const tr = this.tree(0.8 + this.R() * 0.8); const a = this.R() * 6.28, d = this.R() * r * 0.7; tr.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); g.add(tr); } }
    return g;
  }
  tree(s = 1) {
    const g = new THREE.Group();
    const trunk = this.m(G.cyl(0.18 * s, 0.26 * s, 1.6 * s, 8), toon('#9b6b4a')); trunk.position.y = 0.8 * s; g.add(trunk);
    const col = ['#5fd16a', '#ff9ccf', '#ffd25e', '#7fd4ff'][Math.floor(this.R() * 4)];
    [0, 1, 2].forEach(k => { const b = this.m(G.sphere(1, 12, 9), toon(col), { out: 0.03 }); b.scale.setScalar((1.1 - k * 0.25) * s); b.position.set((k - 1) * 0.35 * s, (1.9 + k * 0.55) * s, (k % 2) * 0.3 * s); g.add(b); });
    return g;
  }

  // ---------- các khối của đường đua ----------
  buildBoxes() {
    const gm = toon('#fff').gradientMap;
    const mat = {
      station: new THREE.MeshToonMaterial({ map: T.grass(), gradientMap: gm }),
      path: (b) => new THREE.MeshToonMaterial({ map: T.path(Math.max(1, b.hx / 2), Math.max(1, b.hz / 2)), gradientMap: gm }),
      ice: new THREE.MeshToonMaterial({ map: T.ice(), gradientMap: gm, transparent: true, opacity: 0.92 }),
      pad: new THREE.MeshToonMaterial({ map: T.pad(), gradientMap: gm }),
      mover: new THREE.MeshToonMaterial({ map: T.stripes(), gradientMap: gm }),
      slider: new THREE.MeshToonMaterial({ map: T.stripes(), gradientMap: gm }),
      cushion: new THREE.MeshToonMaterial({ map: T.cushion(), gradientMap: gm }),
      wall: new THREE.MeshToonMaterial({ map: T.hedge(), gradientMap: gm }),
      secret: new THREE.MeshToonMaterial({ map: T.secret(), gradientMap: gm }),
      rail: toon('#ffffff'), glass: new THREE.MeshStandardMaterial({ color: '#cfeaff', transparent: true, opacity: 0.28, roughness: 0.1, depthWrite: false }), bumper: toon('#ff7ab6'), step: toon('#b9a3ff'), finish: toon('#ffd23f'), summit: toon('#ffe58a'),
    };
    for (const b of this.course.boxes) {
      let o = null;
      const W = b.hx * 2, H = (b.hy || 0.5) * 2, D = b.hz * 2;
      switch (b.kind) {
        case 'station': o = this.station(b); break;
        case 'gate': o = this.gate(b); break;
        case 'tile': o = this.tile(b); break;
        case 'ramp': { const dy = b.y1 - b.y0; const len = Math.hypot(D, dy); const th = b.thick || 1; o = this.m(rb(W, th, len, 0.2), new THREE.MeshToonMaterial({ map: T.path(3, 8), gradientMap: gm }), { out: 0.03 }); o.rotation.x = -Math.atan2(dy, D); o.position.set(b.x, (b.y0 + b.y1) / 2 - th / 2 * Math.cos(o.rotation.x), b.z); const side = this.m(G.box(W + 0.02, th * 0.5, len), toon('#c9b3ff')); side.position.y = -th * 0.5; o.add(side); break; }
        case 'cushion': { o = this.m(rb(W, H, D, 0.5, 3), mat.cushion, { cast: false }); o.position.set(b.x, b.y, b.z); break; }
        case 'path': case 'finish': case 'summit': {
          const top = b.kind === 'path' ? mat.path(b) : mat[b.kind];
          o = this.m(rb(W, H, D, 0.18), top, { out: 0.03 }); o.position.set(b.x, b.y, b.z);
          const under = this.m(G.box(W - 0.6, 0.8, D - 0.6), toon('#c9b3ff'), { cast: false }); under.position.y = -H / 2 - 0.35; o.add(under);
          if (b.kind !== 'path') this.finishDeco(b);
          break;
        }
        case 'wall': case 'secret': { o = this.m(rb(W, H, D, 0.22), b.kind === 'secret' ? mat.secret : mat.wall, { out: 0.02 }); o.position.set(b.x, b.y, b.z); if (b.kind === 'secret') { o.material = mat.secret.clone(); this.secrets.push({ b, o }); } break; }
        case 'rail': { // lan can chắn ngang dạng kính trong để không che nhân vật khi camera ở phía sau
          const cross = W > D * 3; o = this.m(rb(W, H, D, Math.min(0.25, W / 2)), cross ? mat.glass : mat.rail, { out: cross ? 0 : 0.02 }); if (cross) o.castShadow = false; o.position.set(b.x, b.y, b.z); break; }
        case 'step': { o = this.m(rb(W, H, D, 0.25), mat.step, { out: 0.03 }); o.position.set(b.x, b.y, b.z); const rk = this.m(G.cone(Math.min(W, D) * 0.45, 2.2, 7), new THREE.MeshToonMaterial({ map: T.rock(), gradientMap: gm }), { cast: false }); rk.rotation.x = Math.PI; rk.position.y = -H / 2 - 1.1; o.add(rk); break; }
        case 'bumper': { o = this.m(rb(W, H, D, 0.3), mat.bumper, { out: 0.03 }); o.position.set(b.x, b.y, b.z); const st = this.m(G.sphere(0.25, 10, 8), toon('#ffe066', { emissive: '#ffcc33', ei: 0.3 })); st.position.set(0, H / 2 + 0.2, 0); o.add(st); break; }
        default: { const mm = mat[b.kind] || toon('#e0d4ff'); o = this.m(rb(W, H, D, 0.15), typeof mm === 'function' ? mm(b) : mm, { out: 0.03 }); o.position.set(b.x, b.y, b.z); }
      }
      if (!o) continue;
      if (b.yaw) o.rotation.y = -b.yaw;
      this.add(o); this.boxMeshes.set(b.id, o);
      if (b.move) this.movers.push({ b, o, base: o.position.clone() });
    }
    // đảo dưới mỗi trạm và đích
    for (const st of this.course.stations) { const isl = this.island(9.5, 14, false); isl.position.set(0, st.y - 1.0, (st.z0 + st.z1) / 2); isl.scale.set(1, 1, 0.62); this.add(isl); }
    const f = this.course.finish; const isl = this.island(11, 18, true); isl.position.set(0, f.y - 1.0, (f.z0 + f.z1) / 2); isl.scale.set(1, 1, 0.85); this.add(isl);
  }
  station(b) {
    const g = new THREE.Group(); g.position.set(b.x, b.y, b.z);
    const top = this.m(rb(b.hx * 2, b.hy * 2, b.hz * 2, 0.3), new THREE.MeshToonMaterial({ map: T.grass(), gradientMap: toon('#fff').gradientMap }), { out: 0.03 }); g.add(top);
    // vòng tròn tri thức trên sàn
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.9, 40), new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0.85 })); ring.rotation.x = -Math.PI / 2; ring.position.y = b.hy + 0.02; g.add(ring);
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.44), new THREE.MeshBasicMaterial({ map: signTexture(`TRẠM ${b.station + 1}`, 'TRI THỨC', '#6a4cff'), transparent: true })); disc.rotation.x = -Math.PI / 2; disc.rotation.z = Math.PI; disc.position.set(0, b.hy + 0.03, -b.hz + 2.2); g.add(disc);
    // cột đèn và bụi hoa
    [-1, 1].forEach(s => { [-1, 1].forEach(zz => { const bush = this.m(G.sphere(0.7, 12, 9), toon(['#ff9ccf', '#ffd25e'][(s + zz + 2) % 2]), { out: 0.02 }); bush.position.set(s * (b.hx - 0.9), b.hy + 0.4, zz * (b.hz - 1)); g.add(bush); }); });
    return g;
  }
  gate(b) {
    const g = new THREE.Group(); g.position.set(b.x, b.y, b.z);
    const pm = toon('#ffffff'), am = toon('#7b4dff');
    [-1, 1].forEach(s => { const p = this.m(rb(0.9, 6.2, 0.9, 0.3), pm, { out: 0.03 }); p.position.set(s * (b.hx + 0.45), 1.1 - 2 + 1, 0); g.add(p); const orb = this.m(G.sphere(0.5, 14, 10), toon('#ffe066', { emissive: '#ffcc33', ei: 0.5 })); orb.position.set(s * (b.hx + 0.45), 4.4 - 2 + 1, 0); g.add(orb); });
    const beam = this.m(rb(b.hx * 2 + 2.2, 1.2, 1.0, 0.4), am, { out: 0.03 }); beam.position.y = 3.2 - 2 + 1 + 1.4; g.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.9), new THREE.MeshBasicMaterial({ map: signTexture('CỔNG TRI THỨC', `Trạm ${b.gate + 1}`), transparent: true })); sign.position.set(0, beam.position.y, -0.52); sign.rotation.y = Math.PI; g.add(sign);
    const sign2 = sign.clone(); sign2.position.z = 0.52; sign2.rotation.y = 0; g.add(sign2);
    const barrierMat = new THREE.MeshBasicMaterial({ map: T.gate(), transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, color: '#9feaff' });
    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(b.hx * 2, b.hy * 2), barrierMat); g.add(barrier);
    this.gates.push({ b, g, barrier, open: 0, target: 0 });
    return g;
  }
  tile(b) {
    const o = this.m(rb(b.hx * 2, b.hy * 2, b.hz * 2, 0.2), toon(TILE_COLORS[b.color % 5], { unique: true }), { out: 0.03 }); o.position.set(b.x, b.y, b.z);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(b.hx * 2.1, b.hz * 2.1), new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#8dffb8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.rotation.x = -Math.PI / 2; glow.position.y = b.hy + 0.04; o.add(glow);
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 })); mark.rotation.x = -Math.PI / 2; mark.position.y = b.hy + 0.05; o.add(mark);
    this.tiles.set(b.tile, { b, o, glow, mark, base: o.position.clone(), breakAt: 0, state: 'idle' });
    return o;
  }
  finishDeco(b) {
    const g = new THREE.Group(); const f = this.course.finish;
    if (b.kind === 'finish') {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(b.hx * 2, 1.2), new THREE.MeshBasicMaterial({ map: T.finish(), transparent: false })); line.rotation.x = -Math.PI / 2; line.position.set(0, f.y + 0.03, f.lineZ); g.add(line);
      const arch = new THREE.Group(); arch.position.set(0, f.y, f.lineZ);
      const am = toon('#ff5fa2'); const tor = this.m(G.torus(8.6, 0.55, 10, 40, Math.PI), am, { out: 0.03 }); arch.add(tor);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.2), new THREE.MeshBasicMaterial({ map: signTexture('VỀ ĐÍCH!', 'Đường Đua Tri Thức', '#ff5fa2'), transparent: true })); sign.position.set(0, 7.4, -0.05); sign.rotation.y = Math.PI; arch.add(sign); const back = sign.clone(); back.position.z = 0.05; back.rotation.y = 0; arch.add(back);
      g.add(arch);
    } else {
      // đỉnh tháp: bệ vương miện
      const cr = this.course.crown; const ped = this.m(G.cyl(1.6, 2.1, 1.4, 20), toon('#ffffff'), { out: 0.03 }); ped.position.set(cr.x, f.y + 0.7, cr.z); g.add(ped);
      const crown = this.crownMesh(); crown.position.set(cr.x, cr.y + 0.6, cr.z); g.add(crown); this.crown = crown;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffe066', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.set(7, 7, 1); halo.position.copy(crown.position); g.add(halo); this.crownHalo = halo;
    }
    this.add(g);
  }
  crownMesh() {
    const g = new THREE.Group(); const gold = toon('#ffd23f', { emissive: '#ffb300', ei: 0.35 });
    const band = this.m(G.cyl(0.9, 0.8, 0.6, 24, 1), gold, { out: 0.03 }); g.add(band);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const sp = this.m(G.cone(0.22, 0.7, 8), gold, { out: 0.02 }); sp.position.set(Math.cos(a) * 0.82, 0.6, Math.sin(a) * 0.82); g.add(sp); const gem = this.m(G.sphere(0.11, 10, 8), toon(['#ff5f6d', '#4fd1c5', '#8f7bff'][k % 3], { emissive: '#ffffff', ei: 0.2 })); gem.position.set(Math.cos(a) * 0.92, 0.05, Math.sin(a) * 0.92); g.add(gem); }
    return g;
  }

  // ---------- chướng ngại vật động ----------
  buildHazards() {
    for (const h of this.course.hazards) {
      if (h.type === 'hammer') {
        const g = new THREE.Group(); g.position.set(h.px, h.py, h.pz);
        const swing = new THREE.Group(); g.add(swing);
        const arm = this.m(G.cyl(0.16, 0.16, h.arm, 10), toon('#8b6b4a'), { out: 0.02 }); arm.position.y = -h.arm / 2; swing.add(arm);
        const head = new THREE.Group(); head.position.y = -h.arm; swing.add(head);
        const barrel = this.m(G.cyl(h.r, h.r, h.r * 2.6, 22), toon('#ff5f6d'), { out: 0.04 }); barrel.rotation.x = Math.PI / 2; head.add(barrel);
        [-1, 1].forEach(s => { const cap = this.m(G.cyl(h.r * 1.06, h.r * 1.06, 0.3, 22), toon('#ffffff'), { out: 0.02 }); cap.rotation.x = Math.PI / 2; cap.position.z = s * h.r * 1.2; head.add(cap); });
        const bandM = this.m(G.cyl(h.r * 1.02, h.r * 1.02, 0.4, 22), toon('#ffd23f')); bandM.rotation.x = Math.PI / 2; head.add(bandM);
        // khung treo
        const fm = toon('#ffffff'); [-1, 1].forEach(s => { const post = this.m(G.cyl(0.18, 0.24, h.arm + 2.6, 10), fm, { out: 0.02 }); post.position.set(s * 7.4, -(h.arm + 2.6) / 2 + 0.3, 0); g.add(post); const foot = this.m(G.sphere(0.5, 10, 8), toon('#7b4dff')); foot.position.set(s * 7.4, 0.35, 0); g.add(foot); });
        const cross = this.m(G.cyl(0.2, 0.2, 14.8, 10), toon('#7b4dff'), { out: 0.02 }); cross.rotation.z = Math.PI / 2; cross.position.y = 0.3; g.add(cross);
        const hub = this.m(G.sphere(0.45, 12, 10), toon('#ffd23f')); g.add(hub);
        this.add(g); this.hazards.push({ h, g, swing, head });
      } else if (h.type === 'sweeper') {
        const g = new THREE.Group(); g.position.set(h.x, h.y, h.z);
        const hub = this.m(G.cyl(0.6, 0.8, 1.3, 16), toon('#7b4dff'), { out: 0.03 }); hub.position.y = -0.05; g.add(hub);
        const bar = this.m(G.cyl(h.th, h.th, h.len * 2, 14), toon('#ffd23f'), { out: 0.03 }); bar.rotation.z = Math.PI / 2; const rot = new THREE.Group(); rot.add(bar);
        [-1, 1].forEach(s => { const pad = this.m(G.sphere(h.th * 1.6, 12, 10), toon('#ff5f6d')); pad.position.x = s * h.len; rot.add(pad); });
        const stripes = this.m(G.cyl(h.th * 1.05, h.th * 1.05, h.len * 2 * 0.2, 14), toon('#ff7a59')); stripes.rotation.z = Math.PI / 2; rot.add(stripes);
        g.add(rot); this.add(g); this.hazards.push({ h, g, rot });
      } else if (h.type === 'balls') {
        const pool = []; const mat = new THREE.MeshToonMaterial({ map: T.ball(), gradientMap: toon('#fff').gradientMap });
        for (let k = 0; k < 8; k++) { const b = this.m(G.sphere(1, 24, 16), mat, { out: 0.03 }); b.visible = false; this.add(b); pool.push(b); }
        // máng phóng bóng trên đỉnh dốc
        const chute = this.m(rb(h.hw * 2 + 1, 3.5, 2, 0.5), toon('#8f7bff'), { out: 0.03 }); chute.position.set(0, h.y1 + 3.2, h.z1 + 1.2); this.add(chute);
        const mouth = this.m(G.torus(2, 0.35, 10, 24), toon('#ffd23f')); mouth.position.set(0, h.y1 + 2, h.z1 + 0.2); this.add(mouth);
        this.hazards.push({ h, pool, ids: new Map() });
      } else if (h.type === 'rotor') {
        const g = new THREE.Group(); g.position.set(h.x, h.y, h.z);
        const post = this.m(G.cyl(0.35, 0.35, h.hy * 2 + 0.4, 12), toon('#ffd23f'), { out: 0.02 }); g.add(post);
        const rot = new THREE.Group(); const w = this.m(rb(h.th * 2, h.hy * 2, h.len * 2, 0.12), new THREE.MeshToonMaterial({ map: T.stripes(), gradientMap: toon('#fff').gradientMap }), { out: 0.02 }); rot.add(w);
        g.add(rot); this.add(g); this.hazards.push({ h, g, rot });
      }
    }
  }
  buildPickups() {
    const coinM = toon('#ffd23f', { emissive: '#ffb300', ei: 0.35 });
    for (const p of this.course.pickups) this.pickups.set(p.id, this.pickupMesh(p, coinM));
  }
  pickupMesh(p, coinM = toon('#ffd23f', { emissive: '#ffb300', ei: 0.35 })) {
    let o;
    if (p.kind === 'coin') { o = new THREE.Group(); const c = this.m(G.cyl(0.42, 0.42, 0.12, 20), coinM, { out: 0.02, cast: false }); c.rotation.x = Math.PI / 2; o.add(c); const s = this.m(G.cyl(0.2, 0.2, 0.14, 5), toon('#fff3b0'), { cast: false }); s.rotation.x = Math.PI / 2; o.add(s); }
    else { o = new THREE.Group(); const box = this.m(rb(0.9, 0.9, 0.9, 0.15), toon('#8f7bff'), { out: 0.03 }); o.add(box); const r1 = this.m(G.box(0.95, 0.95, 0.2), toon('#ffd23f')); o.add(r1); const r2 = this.m(G.box(0.2, 0.95, 0.95), toon('#ffd23f')); o.add(r2); const bow = this.m(G.torus(0.18, 0.06, 6, 12), toon('#ffd23f')); bow.position.y = 0.55; o.add(bow); }
    o.position.set(p.x, p.y, p.z); o.userData = { p, ph: Math.random() * 6, gone: 0 }; this.add(o);
    return o;
  }
  buildDecor() {
    for (const d of this.course.decor) {
      if (d.type === 'towerBody') {
        const g = new THREE.Group(); g.position.set(d.x, d.y, d.z);
        const body = this.m(G.cyl(5, 7, 34, 14), new THREE.MeshToonMaterial({ map: T.rock(), gradientMap: toon('#fff').gradientMap }), { cast: false }); body.position.y = -17.5; g.add(body);
        for (let k = 0; k < 5; k++) { const ring = this.m(G.torus(5.4 + k * 0.3, 0.25, 6, 30), toon(['#ff7ab6', '#ffd25e', '#6fe0ff', '#9b8cff', '#7dea8f'][k])); ring.rotation.x = Math.PI / 2; ring.position.y = -4 - k * 6; g.add(ring); }
        this.add(g);
      }
    }
    // cây hai bên các trạm
    for (const st of this.course.stations) for (const s of [-1, 1]) { const tr = this.tree(1.1); tr.position.set(s * 10.5, st.y, st.z0 + 3 + this.R() * 4); this.add(tr); }
  }

  // ---------- sự kiện bất ngờ ----------
  eventView(e) {
    if (this.eventViews.has(e.id)) return this.eventViews.get(e.id);
    const g = C.eventGeometry(this.course, e); const grp = new THREE.Group(); this.add(grp); const v = { e, g, grp, items: [] };
    switch (e.type) {
      case 'banana': for (const pl of g.peels) { const p = new THREE.Group(); const m = toon('#ffe066'); for (let k = 0; k < 3; k++) { const s = this.m(G.capsule(0.09, 0.32, 6), m, { out: 0.015 }); s.rotation.set(Math.PI / 2 - 0.3, k * 2.1, 0); s.position.set(Math.sin(k * 2.1) * 0.18, 0.06, Math.cos(k * 2.1) * 0.18); p.add(s); } const tip = this.m(G.sphere(0.08, 8, 6), toon('#8b6b4a')); tip.position.y = 0.12; p.add(tip); p.position.set(pl.x, pl.y + 0.05, pl.z); grp.add(p); v.items.push(p); } break;
      case 'tornado': { const t = new THREE.Group(); for (let k = 0; k < 7; k++) { const r = new THREE.Mesh(G.torus(0.6 + k * 0.42, 0.14, 6, 22), new THREE.MeshBasicMaterial({ color: '#e8f4ff', transparent: true, opacity: 0.55 - k * 0.04, depthWrite: false })); r.rotation.x = Math.PI / 2; r.position.y = k * 0.9; t.add(r); } grp.add(t); v.tw = t; break; }
      case 'bubbles': for (const bb of g.bubbles) { const s = new THREE.Mesh(G.sphere(1.1, 20, 14), new THREE.MeshPhongMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.35, shininess: 120, specular: '#ffffff', depthWrite: false })); s.visible = false; grp.add(s); v.items.push(s); } break;
      case 'chicken': v.ch = this.chicken(); grp.add(v.ch); break;
      case 'rainbow': { for (const b of C.eventBoxes(this.course, [e])) { const seg = new THREE.Group(); const len = b.hz * 2 / Math.cos(b.pitch); ['#ff5f6d', '#ffb347', '#ffe066', '#7bdc6b', '#5aa9ff', '#8f7bff'].forEach((c, k) => { const st = new THREE.Mesh(G.box(3.2 / 6, 0.25, len), toon(c, { emissive: c, ei: 0.25 })); st.position.x = -1.6 + (k + 0.5) * 3.2 / 6; seg.add(st); }); seg.rotation.x = -b.pitch; seg.position.set(b.x, b.y - 0.12, b.z); seg.scale.x = 0.01; grp.add(seg); v.items.push(seg); } break; }
      case 'crumble': for (const tl of g.tiles) { const o = this.m(rb(3.8, 0.12, 2.2, 0.05), toon(['#ffb347', '#ff7ab6', '#6fe0ff'][tl.id % 3], { unique: true, opacity: 0.9 }), { cast: false }); o.position.set(tl.x, tl.y + 0.06, tl.z); o.userData.tl = tl; grp.add(o); v.items.push(o); } break;
      case 'coin_rain': for (const it of g.items) { const o = this.pickupMesh({ ...it }); o.visible = false; this.root.remove(o); grp.add(o); v.items.push(o); this.pickups.set(it.id, o); o.userData.rain = it; } break;
      case 'low_gravity': { const col = new THREE.Mesh(G.cyl(9, 9, 14, 28, 1), new THREE.MeshBasicMaterial({ color: '#c9a8ff', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })); const zc = (g.z0 + g.z1) / 2; const sec = this.course.sections[e.sec]; col.scale.z = (g.z1 - g.z0) / 18; col.position.set(0, C.sectionFloorY(this.course, sec, zc) + 6, zc); grp.add(col); v.col = col; break; }
      default: break;
    }
    this.eventViews.set(e.id, v); return v;
  }
  chicken() {
    // gà khổng lồ nguyên bản: thân tròn, mào đỏ, chân cam
    const g = new THREE.Group(); const w = toon('#ffffff'), o = toon('#ff9a3d'), r = toon('#ff4f5e');
    const body = this.m(G.sphere(1.6, 18, 14), w, { out: 0.04 }); body.scale.set(1, 0.9, 1.2); body.position.y = 2.4; g.add(body);
    const head = this.m(G.sphere(0.9, 16, 12), w, { out: 0.04 }); head.position.set(0, 3.9, 1.3); g.add(head);
    const beak = this.m(G.cone(0.28, 0.6, 10), o); beak.rotation.x = Math.PI / 2; beak.position.set(0, 3.8, 2.3); g.add(beak);
    for (let k = 0; k < 3; k++) { const c = this.m(G.sphere(0.22, 10, 8), r); c.position.set(0, 4.75 + (k === 1 ? 0.1 : 0), 1.0 + k * 0.3); g.add(c); }
    [-1, 1].forEach(s => { const e = this.m(G.sphere(0.14, 10, 8), toon('#2a1840')); e.position.set(s * 0.42, 4.05, 1.95); g.add(e); const wg = this.m(G.sphere(0.8, 12, 9), w, { out: 0.03 }); wg.scale.set(0.35, 0.8, 1); wg.position.set(s * 1.55, 2.5, -0.1); g.add(wg); });
    g.userData.legs = [-1, 1].map(s => { const l = new THREE.Group(); l.position.set(s * 0.6, 1.2, 0); const leg = this.m(G.cyl(0.12, 0.12, 1.2, 8), o); leg.position.y = -0.6; l.add(leg); const ft = this.m(G.box(0.6, 0.12, 0.7), o); ft.position.set(0, -1.2, 0.2); l.add(ft); g.add(l); return l; });
    return g;
  }

  // ---------- cập nhật mỗi khung hình ----------
  // st: { gateOpen:Set, secretOpen:Set, broken:Map(id→time ms) | Set, safe:Set, hint:Set, taken:Set, events:[] }
  update(dt, t, st) {
    const now = performance.now();
    for (const c of this.clouds) { c.position.x += c.userData.v * dt * Math.sign(c.position.x || 1) * 0.2; }
    if (this.floaters) for (const f of this.floaters) f.position.y += Math.sin(t * 0.5 + f.userData.bob) * dt * 0.15;
    for (const m of this.movers) { const off = C.moverOffset(m.b, t); m.o.position.set(m.base.x + off[0], m.base.y + off[1], m.base.z + off[2]); }
    for (const g of this.gates) {
      g.target = st.gateOpen?.has(g.b.gate) ? 1 : 0; g.open += (g.target - g.open) * Math.min(1, dt * 4);
      g.barrier.scale.y = Math.max(0.001, 1 - g.open); g.barrier.position.y = -g.b.hy * g.open; g.barrier.visible = g.open < 0.99;
      g.barrier.material.map.offset.x = (t * 0.25) % 1; g.barrier.material.color.set(g.target ? '#8dffb8' : '#9feaff');
    }
    for (const s of this.secrets) {
      const open = st.secretOpen?.has(s.b.secret); const target = open ? s.b.y - s.b.hy * 2 - 0.2 : s.b.y; s.o.position.y += (target - s.o.position.y) * Math.min(1, dt * 3);
      s.o.material.emissive = s.o.material.emissive || new THREE.Color(); s.o.material.emissive.set(st.showSecret ? '#ffcc33' : '#000000'); s.o.material.emissiveIntensity = st.showSecret ? 0.35 + Math.sin(t * 4) * 0.2 : 0;
    }
    for (const [id, tl] of this.tiles) {
      const broken = st.broken?.has(id);
      if (broken && tl.state !== 'broken') { tl.state = 'broken'; tl.breakAt = now; }
      if (tl.state === 'broken') { const k = (now - tl.breakAt) / 1000; tl.o.position.y = tl.base.y - (k < 0.25 ? 0 : (k - 0.25) * (k - 0.25) * 18); tl.o.position.x = tl.base.x + (k < 0.25 ? Math.sin(k * 90) * 0.08 : 0); tl.o.rotation.z = Math.max(0, k - 0.25) * 1.5; tl.o.visible = k < 2.5; }
      const safe = st.safe?.has(id), hint = st.hint?.has(id);
      tl.glow.material.opacity = safe ? 0.65 : hint ? 0.45 + Math.sin(t * 5) * 0.25 : 0;
      tl.glow.material.color.set(safe ? '#8dffb8' : '#fff3a0');
      tl.mark.material.opacity = hint && !safe ? 0.85 : 0;
    }
    const th = st.hazardT ?? t; // đồng hồ thần kỳ làm chướng ngại vật chậm lại với riêng người dùng
    for (const hz of this.hazards) {
      const h = hz.h;
      if (h.type === 'hammer') { const p = C.hammerHead(h, th, st.events); hz.swing.rotation.z = p.a; hz.speed = Math.abs(p.av); }
      else if (h.type === 'sweeper') hz.rot.rotation.y = -C.sweeperAngle(h, th, st.events);
      else if (h.type === 'rotor') hz.rot.rotation.y = C.rotorAngle(h, t, st.events);
      else if (h.type === 'balls') {
        const list = C.ballsAt(h, th, st.events); hz.list = list; hz.pool.forEach(b => { b.visible = false; });
        list.slice(0, hz.pool.length).forEach((bl, k) => { const m = hz.pool[k]; m.visible = bl.fade < 1; m.position.set(bl.x, bl.y - bl.fade * 6, bl.z); m.scale.setScalar(bl.r); m.rotation.set(-bl.roll, 0, 0); });
      }
    }
    for (const [id, o] of this.pickups) {
      const ud = o.userData; const taken = st.taken?.has(id);
      if (ud.rain) { const it = ud.rain; const ev = st.events?.find(e => `e${e.id}_` === id.slice(0, id.indexOf('_') + 1)); if (!ev) { o.visible = false; continue; } const k = t - ev.t0 - it.delay; if (k < 0 || t > ev.t0 + ev.dur) { o.visible = false; continue; } const fallY = Math.max(it.y, it.y + 16 - k * k * 9); o.position.y = fallY; }
      if (taken) { ud.gone = Math.min(1, ud.gone + dt * 4); o.scale.setScalar(Math.max(0.001, 1 - ud.gone)); o.position.y += dt * 3; if (ud.gone >= 1) { o.visible = false; continue; } }
      else if (!ud.rain || o.position.y <= ud.rain.y + 0.01) o.position.y = ud.p.y + Math.sin(t * 2.5 + ud.ph) * 0.15;
      o.visible = true; o.rotation.y = t * 2.4 + ud.ph;
    }
    if (this.crown) { this.crown.rotation.y = t * 0.8; this.crown.position.y = this.course.crown.y + 0.6 + Math.sin(t * 2) * 0.15; this.crown.visible = !st.crownTaken; this.crownHalo.material.opacity = 0.6 + Math.sin(t * 3) * 0.25; }
    // sự kiện
    for (const e of st.events || []) {
      const v = this.eventView(e); const k = t - e.t0; const active = k >= 0 && k <= e.dur; v.grp.visible = active || (k > e.dur && k < e.dur + 1);
      if (!v.grp.visible) continue;
      const g = v.g; const fade = Math.min(1, Math.max(0, Math.min(k, e.dur - k)) * 2);
      if (e.type === 'tornado' && v.tw) { const p = C.tornadoPos(g, Math.max(0, k)); v.tw.position.set(p.x, p.y, p.z); v.tw.rotation.y = t * 9; v.tw.scale.setScalar(Math.max(0.05, fade)); v.tw.children.forEach((r, i) => { r.position.x = Math.sin(t * 5 + i) * 0.3; }); }
      if (e.type === 'bubbles') g.bubbles.forEach((bb, i) => { const p = C.bubblePos(g, bb, k); const s = v.items[i]; s.visible = !!p && active; if (p) { s.position.set(p.x, p.y, p.z); s.scale.setScalar(1 + Math.sin(t * 6 + i) * 0.04); } });
      if (e.type === 'chicken' && v.ch) { const p = C.chickenPos(g, Math.max(0, k)); v.ch.position.set(p.x, p.y, p.z); v.ch.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2; v.ch.position.y = p.y + Math.abs(Math.sin(t * 10)) * 0.4; v.ch.userData.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 12 + i * Math.PI) * 0.8; }); v.ch.scale.setScalar(Math.max(0.05, fade)); }
      if (e.type === 'rainbow') v.items.forEach((s, i) => { s.scale.x = Math.max(0.01, Math.min(1, (k * 2 - i * 0.15))) * (active ? 1 : Math.max(0.01, 1 - (k - e.dur))); });
      if (e.type === 'crumble') v.items.forEach(o => { const tl = o.userData.tl; const kk = k - tl.delay; o.position.y = tl.y + 0.06 - (kk > 0.6 && k < e.dur ? Math.min(20, (kk - 0.6) * (kk - 0.6) * 14) : 0); o.position.x = tl.x + (kk > 0 && kk < 0.6 ? Math.sin(kk * 80) * 0.06 : 0); o.material.opacity = kk > 0.6 && k < e.dur ? Math.max(0, 1 - (kk - 0.6)) : 0.9; });
      if (e.type === 'banana') v.items.forEach((p, i) => { p.visible = !(e._used && e._used.has(i)); p.scale.setScalar(Math.max(0.05, fade)); });
      if (e.type === 'low_gravity' && v.col) { v.col.material.opacity = 0.16 * fade + Math.sin(t * 3) * 0.03; v.col.rotation.y = t * 0.3; }
    }
    // dọn sự kiện cũ
    for (const [id, v] of this.eventViews) if (!(st.events || []).some(e => e.id === id)) { this.root.remove(v.grp); this.eventViews.delete(id); }
  }
  // ánh nắng và bóng đổ đi theo vùng camera đang nhìn
  follow(target) { this.sun.position.set(target.x + 30, target.y + 60, target.z - 20); this.sun.target.position.set(target.x, target.y, target.z); }
  dispose() {
    this.scene.remove(this.root);
    this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.scene.fog = null;
  }
}
