// Nhân vật linh vật nguyên bản "Hạt Giống Tri Thức": thân tròn như hạt đậu, mầm lá trên đầu,
// tay chân ngắn có khớp. Tùy chỉnh màu, trang phục, tóc, mũ, phụ kiện. Hoạt ảnh theo thủ tục:
// đứng chờ, chạy, nhảy, rơi, lao người, trượt chân, bị choáng, đứng dậy, ăn mừng.
import * as THREE from 'three';
import { toon, mesh, G, canvasTex } from './toon.js';

export const COLORS = ['#ff6b8a', '#ffb347', '#ffe066', '#7bdc6b', '#4fd1c5', '#5aa9ff', '#8f7bff', '#d77bff', '#ff8fd1', '#ffffff', '#9b6b4a', '#3a3a5a'];
export const ANIM = { idle: 0, run: 1, jump: 2, fall: 3, dive: 4, stun: 5, celebrate: 6, getup: 7, slip: 8, float: 9, wave: 10 };

const darker = (hex, k = 0.72) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return c; };
let eyeTex = null;
function eyeTexture() {
  if (eyeTex) return eyeTex;
  eyeTex = canvasTex(128, 128, (g, w) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#2a1840'; g.beginPath(); g.ellipse(64, 70, 34, 42, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5b3fa0'; g.beginPath(); g.ellipse(64, 78, 22, 26, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(50, 52, 12, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(76, 88, 6, 0, Math.PI * 2); g.fill();
  });
  return eyeTex;
}

export class Hero {
  // lod: 'high' cho nhân vật của em và màn hình xem trước; 'low' cho bạn cùng lớp (ít chi tiết, không viền)
  constructor(look = {}, { lod = 'high' } = {}) {
    this.lod = lod; this.group = new THREE.Group(); this.group.name = 'hero';
    this.root = new THREE.Group(); this.group.add(this.root); // xoay cả thân khi lao / ngã
    this.phase = 0; this.t = Math.random() * 10; this.squash = 0; this.blinkT = 2 + Math.random() * 3; this.animT = 0; this.lastAnim = 0; this.wasAir = false;
    this.setLook(look);
  }
  get seg() { return this.lod === 'high' ? 1 : 0.55; }
  m(geo, mat, out = 0) { return mesh(geo, mat, { cast: this.lod === 'high', out: this.lod === 'high' ? out : 0 }); }
  setLook(look) {
    this.look = { color: 0, color2: 5, outfit: 'tee', hair: 'tuft', hat: 'none', acc: 'none', ...look };
    while (this.root.children.length) this.root.remove(this.root.children[0]);
    this.build();
  }
  build() {
    const L = this.look; const S = this.seg; const seg = (n) => Math.max(8, Math.round(n * S));
    const body = COLORS[L.color] || COLORS[0], cloth = COLORS[L.color2] || COLORS[5];
    const mBody = toon(body), mDark = toon(darker(body).getStyle()), mCloth = toon(cloth), mWhite = toon('#ffffff'), mShoe = toon(darker(cloth, 0.55).getStyle());
    const mLeaf = toon('#5fd16a'), mLeafD = toon('#3aa24a'), mBlush = toon('#ff8fa8', { opacity: 0.75 });
    const R = this.root;
    // thân hạt (hình giọt tròn)
    const torso = new THREE.Group(); torso.position.y = 0.32; R.add(torso); this.torso = torso;
    const prof = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI; const r = Math.sin(a) * (0.5 - 0.04 * Math.cos(a)); prof.push([Math.max(0.001, r), 0.58 - Math.cos(a) * 0.58]); }
    const bodyM = this.m(G.lathe(prof, seg(28)), mBody, 0.03); torso.add(bodyM); this.bodyMesh = bodyM;
    // bụng sáng màu
    const belly = this.m(G.sphere(0.36, seg(20), seg(14)), toon(new THREE.Color(body).lerp(new THREE.Color('#fff'), 0.45).getStyle())); belly.scale.set(1, 1.05, 0.45); belly.position.set(0, 0.42, 0.29); torso.add(belly);
    // mặt
    const face = new THREE.Group(); face.position.set(0, 0.78, 0.38); torso.add(face); this.face = face;
    const eyeM = new THREE.MeshBasicMaterial({ map: eyeTexture() });
    this.eyes = [-1, 1].map(s => { const e = new THREE.Mesh(G.sphere(0.115, seg(16), seg(12)), eyeM); e.scale.set(0.85, 1.05, 0.5); e.position.set(s * 0.15, 0.02, 0.04); e.rotation.y = s * 0.25; face.add(e); return e; });
    [-1, 1].forEach(s => { const b = new THREE.Mesh(G.sphere(0.06, 10, 8), mBlush); b.scale.set(1.3, 0.7, 0.3); b.position.set(s * 0.27, -0.12, 0.0); face.add(b); });
    const mouth = new THREE.Mesh(G.torus(0.055, 0.016, 6, 14, Math.PI), toon('#4a1f3a')); mouth.rotation.z = Math.PI; mouth.position.set(0, -0.12, 0.06); face.add(mouth); this.mouth = mouth;
    // mầm lá trên đầu (biểu tượng của nhân vật)
    const sprout = new THREE.Group(); sprout.position.set(0, 1.14, -0.02); torso.add(sprout); this.sprout = sprout;
    const stem = this.m(G.cyl(0.025, 0.035, 0.22, 6), mLeafD); stem.position.y = 0.1; sprout.add(stem);
    [-1, 1].forEach(s => { const lf = this.m(G.sphere(0.12, seg(12), 8), s < 0 ? mLeaf : mLeafD, 0.02); lf.scale.set(1.25, 0.22, 0.6); lf.position.set(s * 0.12, 0.22, 0); lf.rotation.z = s * 0.45; sprout.add(lf); });
    // tay (khớp ở vai)
    this.arms = [-1, 1].map(s => {
      const sh = new THREE.Group(); sh.position.set(s * 0.47, 0.5, 0); torso.add(sh);
      const up = this.m(G.capsule(0.085, 0.2, seg(8)), mBody, 0.02); up.position.y = -0.17; sh.add(up);
      const hand = this.m(G.sphere(0.11, seg(12), 8), mWhite, 0.02); hand.position.y = -0.36; sh.add(hand);
      sh.rotation.z = s * 0.35; return sh;
    });
    // chân (khớp ở hông) + giày
    this.legs = [-1, 1].map(s => {
      const hip = new THREE.Group(); hip.position.set(s * 0.19, 0.36, 0); R.add(hip);
      const lg = this.m(G.capsule(0.09, 0.14, seg(8)), mDark); lg.position.y = -0.15; hip.add(lg);
      const shoe = this.m(G.sphere(0.14, seg(12), 8), mShoe, 0.02); shoe.scale.set(1, 0.62, 1.35); shoe.position.set(0, -0.3, 0.05); hip.add(shoe);
      return hip;
    });
    this.buildOutfit(mCloth, torso); this.buildHair(mBody, torso); this.buildHat(torso); this.buildAcc(torso, mCloth);
    // bóng đổ giả (vòng tròn mờ) cho nhân vật ít chi tiết
    if (this.lod !== 'high') { const sh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; this.group.add(sh); this.blob = sh; }
  }
  buildOutfit(mC, torso) {
    const o = this.look.outfit; if (o === 'none') return;
    const band = (t0, t1, sc = 1.04) => { const g = new THREE.SphereGeometry(0.5, Math.round(26 * this.seg), 10, 0, Math.PI * 2, t0 * Math.PI, (t1 - t0) * Math.PI); const m = this.m(g, mC); m.scale.set(sc, 1.16 * sc, sc); m.position.y = 0.58; torso.add(m); return m; };
    if (o === 'tee' || o === 'hoodie' || o === 'suit') band(0.42, o === 'suit' ? 1 : 0.86);
    if (o === 'overall') { band(0.6, 1); [-1, 1].forEach(s => { const st = this.m(G.box(0.07, 0.42, 0.04), mC); st.position.set(s * 0.17, 0.66, 0.4); st.rotation.x = -0.32; torso.add(st); const bt = this.m(G.sphere(0.04, 8, 6), toon('#ffe066')); bt.position.set(s * 0.17, 0.52, 0.45); torso.add(bt); }); }
    if (o === 'dress') { const d = this.m(G.cone(0.62, 0.6, Math.round(24 * this.seg)), mC, 0.02); d.position.y = 0.2; d.scale.y = -1; d.position.y = 0.26; torso.add(d); band(0.45, 0.62); }
    if (o === 'cape') { const g = new THREE.PlaneGeometry(0.8, 0.95, 4, 6); const c = new THREE.Mesh(g, toon(COLORS[this.look.color2], { side: THREE.DoubleSide })); c.position.set(0, 0.42, -0.42); torso.add(c); this.cape = c; this.capePos = g.attributes.position.array.slice(); const coll = this.m(G.torus(0.3, 0.06, 6, 16), mC); coll.rotation.x = Math.PI / 2; coll.position.y = 0.9; torso.add(coll); }
    if (o === 'hoodie') { const h = this.m(G.torus(0.34, 0.1, 8, 18, Math.PI * 1.2), mC); h.position.set(0, 0.95, -0.12); h.rotation.set(-0.3, 0, Math.PI * 1.4); torso.add(h); }
    if (o === 'suit') { const belt = this.m(G.torus(0.47, 0.04, 6, 26), toon('#e8e8f0')); belt.rotation.x = Math.PI / 2; belt.position.y = 0.36; torso.add(belt); const pk = this.m(G.box(0.22, 0.14, 0.05), toon('#e8e8f0')); pk.position.set(0, 0.52, 0.47); torso.add(pk); }
    if (o === 'tee') { const star = this.m(G.cyl(0.07, 0.07, 0.02, 5), toon('#ffffff')); star.rotation.x = Math.PI / 2; star.position.set(0, 0.5, 0.5); torso.add(star); }
  }
  buildHair(mBody, torso) {
    const h = this.look.hair; if (h === 'none' || ['helmet', 'beanie', 'wizard'].includes(this.look.hat)) return;
    const mH = toon(['#3b2a20', '#2b2b38', '#7a4a2a', '#c98a3a'][this.look.color % 4]);
    const head = new THREE.Group(); head.position.y = 1.0; torso.add(head);
    if (h === 'tuft') [-0.12, 0, 0.12].forEach((x, k) => { const t = this.m(G.cone(0.06, 0.2, 8), mH); t.position.set(x, 0.1 + (k === 1 ? 0.04 : 0), 0.22); t.rotation.x = 0.6; t.rotation.z = -x * 2; head.add(t); });
    if (h === 'bob') { const b = this.m(G.sphere(0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), mH, 0.02); b.scale.set(1.05, 0.9, 1.05); b.position.y = -0.12; head.add(b); }
    if (h === 'pony') { const b = this.m(G.sphere(0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.32), mH); b.position.y = -0.1; head.add(b); const p = this.m(G.capsule(0.08, 0.28, 8), mH, 0.02); p.position.set(0, -0.15, -0.5); p.rotation.x = 0.5; head.add(p); this.pony = p; }
    if (h === 'curly') for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; const c = this.m(G.sphere(0.12, 10, 8), mH); c.position.set(Math.cos(a) * 0.3, 0.06 + Math.sin(k) * 0.03, Math.sin(a) * 0.3 - 0.04); head.add(c); }
    if (h === 'spiky') for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; const c = this.m(G.cone(0.08, 0.28, 6), mH); c.position.set(Math.cos(a) * 0.22, 0.12, Math.sin(a) * 0.22); c.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); head.add(c); }
  }
  buildHat(torso) {
    const h = this.look.hat; if (h === 'none') return;
    const hc = toon(COLORS[(this.look.color2 + 3) % COLORS.length]); const top = 1.08;
    const g = new THREE.Group(); g.position.y = top; torso.add(g); this.hat = g;
    if (h === 'cap') { const d = this.m(G.sphere(0.42, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), hc, 0.02); d.position.y = -0.12; g.add(d); const b = this.m(G.cyl(0.3, 0.3, 0.04, 16), hc); b.scale.z = 0.7; b.position.set(0, -0.1, 0.34); g.add(b); }
    if (h === 'beanie') { const d = this.m(G.sphere(0.46, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), hc, 0.02); d.position.y = -0.2; g.add(d); const r = this.m(G.torus(0.44, 0.07, 6, 20), toon('#ffffff')); r.rotation.x = Math.PI / 2; r.position.y = -0.18; g.add(r); const p = this.m(G.sphere(0.1, 10, 8), toon('#ffffff')); p.position.y = 0.3; g.add(p); }
    if (h === 'wizard') { const c = this.m(G.cone(0.36, 0.75, 18), hc, 0.02); c.position.y = 0.26; c.rotation.z = -0.15; g.add(c); const b = this.m(G.cyl(0.6, 0.6, 0.04, 20), hc); b.position.y = -0.1; g.add(b); const s = this.m(G.sphere(0.06, 8, 6), toon('#ffe066', { emissive: '#ffcc33', ei: 0.6 })); s.position.set(-0.08, 0.58, 0.05); g.add(s); }
    if (h === 'helmet') { const d = this.m(G.sphere(0.56, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), toon('#e8f0ff', { opacity: 0.5 })); d.position.y = -0.5; g.add(d); const r = this.m(G.torus(0.5, 0.05, 6, 22), toon('#c8d0e0')); r.rotation.x = Math.PI / 2; r.position.y = -0.62; g.add(r); }
    if (h === 'bunny') [-1, 1].forEach(s => { const e = this.m(G.capsule(0.08, 0.36, 8), hc, 0.02); e.position.set(s * 0.16, 0.24, -0.04); e.rotation.z = -s * 0.2; g.add(e); const i = this.m(G.capsule(0.04, 0.26, 6), toon('#ffc0d0')); i.position.set(s * 0.16, 0.25, 0.02); i.rotation.z = -s * 0.2; g.add(i); });
    if (h === 'conical') { const c = this.m(G.cone(0.72, 0.42, 22), toon('#f2dba0'), 0.02); c.position.y = 0.0; g.add(c); for (let k = 1; k < 4; k++) { const r = new THREE.Mesh(G.torus(0.72 * (1 - k / 4.2), 0.008, 4, 24), toon('#c9a860')); r.rotation.x = Math.PI / 2; r.position.y = 0.42 * (k / 4) - 0.21 + 0.0; g.add(r); } const strap = new THREE.Mesh(G.torus(0.42, 0.012, 4, 20, Math.PI), toon('#c9504a')); strap.position.set(0, -0.35, 0.05); strap.rotation.set(0, Math.PI / 2, Math.PI); g.add(strap); }
    if (h === 'flower') for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; const f = this.m(G.sphere(0.08, 10, 8), toon(['#ff8fd1', '#ffe066', '#ffffff', '#ffb347'][k % 4])); f.position.set(Math.cos(a) * 0.36, -0.16, Math.sin(a) * 0.36); g.add(f); }
  }
  buildAcc(torso, mC) {
    const a = this.look.acc; if (a === 'none') return;
    if (a === 'glasses') { const mF = toon('#2a2a3a'); [-1, 1].forEach(s => { const r = new THREE.Mesh(G.torus(0.1, 0.018, 6, 18), mF); r.position.set(s * 0.15, 0.8, 0.47); torso.add(r); }); const b = new THREE.Mesh(G.box(0.1, 0.02, 0.02), mF); b.position.set(0, 0.82, 0.48); torso.add(b); }
    if (a === 'scarf') { const s = this.m(G.torus(0.4, 0.08, 8, 22), toon('#ff5f6d'), 0.02); s.rotation.x = Math.PI / 2; s.position.y = 0.66; s.scale.set(1.05, 1.05, 1); torso.add(s); const tail = this.m(G.box(0.12, 0.32, 0.05), toon('#ff5f6d')); tail.position.set(0.18, 0.5, 0.42); tail.rotation.z = 0.2; torso.add(tail); this.scarf = tail; }
    if (a === 'backpack') { const b = this.m(G.capsule(0.22, 0.18, 10), toon('#ffb347'), 0.02); b.scale.set(1.15, 1, 0.65); b.position.set(0, 0.5, -0.5); torso.add(b); const p = this.m(G.box(0.26, 0.14, 0.06), toon('#ff8a3d')); p.position.set(0, 0.42, -0.66); torso.add(p); }
    if (a === 'wingsAcc') { this.wings = [-1, 1].map(s => { const w = new THREE.Mesh(G.sphere(0.3, 14, 8), toon('#bfe8ff', { opacity: 0.8, side: THREE.DoubleSide })); w.scale.set(1, 1.4, 0.08); w.position.set(s * 0.3, 0.7, -0.48); w.rotation.y = s * 0.6; torso.add(w); return w; }); }
    if (a === 'bowtie') { const m = toon('#ff4f7b'); [-1, 1].forEach(s => { const c = this.m(G.cone(0.09, 0.16, 8), m); c.rotation.z = s * Math.PI / 2; c.position.set(s * 0.08, 0.62, 0.47); torso.add(c); }); const k = this.m(G.sphere(0.04, 8, 6), m); k.position.set(0, 0.62, 0.5); torso.add(k); }
    if (a === 'star') { const s = this.m(G.cyl(0.11, 0.11, 0.04, 5), toon('#ffd23f', { emissive: '#ffb300', ei: 0.35 }), 0.015); s.rotation.x = Math.PI / 2; s.position.set(0.22, 0.56, 0.45); torso.add(s); }
  }
  // s: { anim, speed (m/s ngang), vy, grounded, scale, dt }
  update(dt, s = {}) {
    this.t += dt; const t = this.t;
    const anim = s.anim ?? 0;
    if (anim !== this.lastAnim) { this.animT = 0; this.lastAnim = anim; } else this.animT += dt;
    const air = anim === ANIM.jump || anim === ANIM.fall || anim === ANIM.float;
    if (this.wasAir && !air && anim !== ANIM.dive) this.squash = Math.min(0.35, this.squash + 0.3);
    this.wasAir = air;
    this.squash = Math.max(0, this.squash - dt * 2.2);
    const sp = Math.min(1.4, (s.speed || 0) / 8.2);
    this.phase += dt * (4 + sp * 9) * (anim === ANIM.run ? 1 : 0.4);
    const ph = this.phase;
    const L = this.legs, A = this.arms, T = this.torso, R = this.root;
    // mặc định
    let lx = [0, 0], ax = [0, 0], az = [0.35, -0.35], rx = 0, rz = 0, ry = 0, bob = 0, lean = 0, sy = 1;
    switch (anim) {
      case ANIM.run: {
        const sw = Math.sin(ph) * (0.6 + sp * 0.5);
        lx = [sw, -sw]; ax = [-sw * 0.9, sw * 0.9]; az = [0.45, -0.45]; bob = Math.abs(Math.sin(ph)) * 0.09 * sp; lean = 0.12 + sp * 0.1; rz = Math.sin(ph) * 0.05; break;
      }
      case ANIM.jump: lx = [-0.7, 0.3]; ax = [-2.6, -2.4]; az = [0.5, -0.5]; sy = 1.08; lean = 0.05; break;
      case ANIM.fall: { const f = Math.sin(t * 22) * 0.6; lx = [0.4 + f, 0.4 - f]; ax = [-2.2 + f, -2.2 - f]; az = [1.1, -1.1]; sy = 0.97; break; }
      case ANIM.float: { const f = Math.sin(t * 4) * 0.3; lx = [0.3 + f, 0.3 - f]; ax = [-2.9, -2.9]; az = [0.3, -0.3]; ry = t * 1.5; break; }
      case ANIM.dive: rx = Math.min(1.35, this.animT * 8); ax = [-3.0, -3.0]; az = [0.2, -0.2]; lx = [0.25, 0.25]; break;
      case ANIM.slip: rx = -Math.min(1.1, this.animT * 6); lx = [-1.3, -0.9]; ax = [-1.8, -1.2]; az = [1.2, -1.2]; break;
      case ANIM.stun: { rx = Math.sin(this.animT * 3) * 0.3 + (this.animT < 0.5 ? this.animT * 2.4 : 1.2 - Math.min(1.2, (this.animT - 0.5) * 1.5)); rz = Math.sin(t * 9) * 0.25; const f = Math.sin(t * 16) * 0.8; ax = [-1.6 + f, -1.6 - f]; az = [1.3, -1.3]; lx = [f * 0.6, -f * 0.6]; break; }
      case ANIM.getup: { const k = Math.min(1, this.animT / 0.6); rx = 1.4 * (1 - k * k); lx = [0.8 * (1 - k), 0.8 * (1 - k)]; ax = [-1 * (1 - k), -1 * (1 - k)]; break; }
      case ANIM.celebrate: { const j = Math.abs(Math.sin(t * 5.5)); bob = j * 0.45; ax = [-2.8 + Math.sin(t * 11) * 0.3, -2.8 - Math.sin(t * 11) * 0.3]; az = [0.6, -0.6]; lx = [-j * 0.5, -j * 0.5]; ry = Math.sin(t * 2.2) * 0.6; sy = 1 + j * 0.06; break; }
      case ANIM.wave: ax = [0, -2.6 + Math.sin(t * 9) * 0.4]; az = [0.3, -0.7 + Math.sin(t * 9) * 0.3]; bob = Math.abs(Math.sin(t * 3)) * 0.04; break;
      default: { // đứng chờ: thở nhẹ, đung đưa tay
        bob = Math.sin(t * 2.2) * 0.015; ax = [Math.sin(t * 1.6) * 0.08, -Math.sin(t * 1.6) * 0.08]; sy = 1 + Math.sin(t * 2.2) * 0.02;
      }
    }
    const sq = this.squash;
    const k = 1 - Math.exp(-dt * 18); const lerp = (a, b) => a + (b - a) * k;
    for (let i = 0; i < 2; i++) { L[i].rotation.x = lerp(L[i].rotation.x, lx[i]); A[i].rotation.x = lerp(A[i].rotation.x, ax[i]); A[i].rotation.z = lerp(A[i].rotation.z, az[i]); }
    R.rotation.x = lerp(R.rotation.x, rx + lean); R.rotation.z = lerp(R.rotation.z, rz);
    T.rotation.y = lerp(T.rotation.y, ry);
    R.position.y = lerp(R.position.y, bob + (rx > 0.6 ? 0.25 : 0));
    const ys = sy * (1 - sq), xs = 1 + sq * 0.6;
    T.scale.set(lerp(T.scale.x, xs), lerp(T.scale.y, ys), lerp(T.scale.z, xs));
    // chớp mắt
    this.blinkT -= dt; const blink = this.blinkT < 0.12 ? 0.1 : 1; if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 4;
    const eyeY = anim === ANIM.stun ? 0.4 : blink; for (const e of this.eyes) e.scale.y = 1.05 * eyeY;
    this.mouth.scale.setScalar(anim === ANIM.celebrate || anim === ANIM.jump ? 1.6 : anim === ANIM.stun || anim === ANIM.fall ? 1.3 : 1);
    this.mouth.rotation.z = anim === ANIM.stun || anim === ANIM.fall ? 0 : Math.PI;
    // mầm lá đung đưa theo quán tính
    this.sprout.rotation.x = Math.sin(t * 3) * 0.12 - (anim === ANIM.run ? sp * 0.35 : 0) + (anim === ANIM.fall ? -0.6 : 0);
    this.sprout.rotation.z = Math.sin(t * 2.3) * 0.15;
    if (this.cape) { const p = this.cape.geometry.attributes.position; const o = this.capePos; for (let i = 0; i < p.count; i++) { const y = o[i * 3 + 1]; const f = (0.48 - y); p.array[i * 3 + 2] = o[i * 3 + 2] - f * (0.2 + sp * 0.55) + Math.sin(t * 8 + o[i * 3] * 3 + y * 4) * 0.05 * f; } p.needsUpdate = true; }
    if (this.wings) this.wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.6 + Math.sin(t * (air ? 18 : 4)) * (air ? 0.5 : 0.15)); });
    if (this.pony) this.pony.rotation.x = 0.5 + Math.sin(ph) * 0.2 * sp + (air ? -0.5 : 0);
    if (this.scarf) this.scarf.rotation.x = -sp * 0.8 + Math.sin(t * 6) * 0.1;
    const sc = s.scale || 1; this.group.scale.setScalar(lerp(this.group.scale.x, sc));
    if (this.blob) { this.blob.visible = !air; }
  }
}

// ảnh chân dung nhân vật (dùng cho danh sách người chơi, bảng xếp hạng)
let pRenderer = null, pScene = null, pCam = null;
const portraitCache = new Map();
export function heroPortrait(look, size = 128) {
  const key = JSON.stringify(look) + size; if (portraitCache.has(key)) return portraitCache.get(key);
  if (!pRenderer) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    pRenderer = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }); pRenderer.outputColorSpace = THREE.SRGBColorSpace;
    pScene = new THREE.Scene(); pScene.add(new THREE.HemisphereLight(0xffffff, 0x8866aa, 1.6)); const d = new THREE.DirectionalLight(0xffffff, 1.8); d.position.set(2, 3, 4); pScene.add(d);
    pCam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); pCam.position.set(0, 1.25, 3.6); pCam.lookAt(0, 0.95, 0);
  }
  const h = new Hero(look, { lod: 'high' }); h.update(0.016, { anim: ANIM.idle }); h.group.rotation.y = 0.35; pScene.add(h.group);
  pRenderer.setSize(size, size, false); pRenderer.render(pScene, pCam);
  const url = pRenderer.domElement.toDataURL('image/png'); pScene.remove(h.group);
  portraitCache.set(key, url); return url;
}
