// Cảnh đua 3D dùng chung cho máy học sinh và màn hình trình chiếu:
// trình kết xuất, camera (đi theo, bay dọc đường, toàn cảnh, nhóm dẫn đầu), nhân vật các bạn (nội suy mượt), thẻ tên, hạt hiệu ứng.
import * as THREE from 'three';
import { CourseView } from './courseView.js';
import { Hero, ANIM } from './hero.js';
import { Particles } from './fx.js';
import { glowTexture } from './toon.js';
import { audioSettings } from '../audio.js';

export const QUALITY_KEY = 'dd_quality';
export function defaultQuality() {
  const saved = localStorage.getItem(QUALITY_KEY); if (saved) return saved;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  return mobile || (navigator.hardwareConcurrency || 4) <= 4 ? 'medium' : 'high';
}
const INTERP_MS = 140;
const TEAM_COLORS = ['#ff5fa2', '#5aa9ff', '#ffb347', '#4fd1c5', '#7bdc6b', '#ffd23f', '#a78bfa', '#ff7a59'];

export class RaceScene {
  constructor(container, { quality = defaultQuality(), host = false } = {}) {
    this.container = container; this.quality = quality; this.host = host;
    const r = new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = quality !== 'low'; r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement); r.domElement.className = 'race-canvas';
    this.renderer = r; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1400);
    this.camera.position.set(0, 8, -12);
    this.tags = document.createElement('div'); this.tags.className = 'tag-layer'; container.appendChild(this.tags);
    this.particles = new Particles(this.scene);
    this.remotes = new Map(); this.roster = new Map(); this.view = null; this.local = null; this.localId = null;
    this.camYaw = 0; this.camPitch = 0.32; this.camDist = 8.5; this.camPos = new THREE.Vector3(0, 8, -12); this.camLook = new THREE.Vector3(0, 1, 0);
    this.shake = 0; this.tmp = new THREE.Vector3();
    this.resize(); this._onResize = () => this.resize(); window.addEventListener('resize', this._onResize);
    new ResizeObserver(() => this.resize()).observe(container);
  }
  resize() { const w = this.container.clientWidth || innerWidth, h = this.container.clientHeight || innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 72 : 60; this.camera.updateProjectionMatrix(); this.w = w; this.h = h; }
  setCourse(course) {
    if (this.view) this.view.dispose();
    this.course = course; this.view = new CourseView(this.scene, course, { quality: this.quality });
    for (const rm of this.remotes.values()) rm.snaps = [];
  }
  setLocal(look, id) {
    if (this.local) this.scene.remove(this.local.group);
    this.local = new Hero(look, { lod: 'high' }); this.scene.add(this.local.group); this.localId = id;
    this.localShield = this.shieldMesh(); this.local.group.add(this.localShield);
    this.localTag = this.makeTag('Em', -1, true);
  }
  shieldMesh() { const m = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 14), new THREE.MeshPhongMaterial({ color: '#9fe8ff', transparent: true, opacity: 0.28, shininess: 140, specular: '#ffffff', depthWrite: false })); m.position.y = 0.8; m.visible = false; return m; }
  makeTag(name, team, me = false) { const el = document.createElement('div'); el.className = 'hero-tag' + (me ? ' me' : ''); el.textContent = name; if (team >= 0) el.style.borderColor = TEAM_COLORS[team]; this.tags.appendChild(el); return el; }
  setRoster(list) {
    const ids = new Set();
    for (const p of list) {
      ids.add(p.id); const old = this.roster.get(p.id); this.roster.set(p.id, p);
      if (p.id === this.localId) { if (this.localTag) this.localTag.textContent = p.name; continue; }
      const rm = this.remotes.get(p.id);
      if (rm && old && JSON.stringify(old.look) !== JSON.stringify(p.look)) rm.hero.setLook(p.look);
      if (rm) { rm.tag.textContent = p.name; if (p.team >= 0) rm.tag.style.borderColor = TEAM_COLORS[p.team]; }
    }
    for (const [id, rm] of this.remotes) if (!ids.has(id)) this.removeRemote(id);
  }
  removeRemote(id) { const rm = this.remotes.get(id); if (!rm) return; this.scene.remove(rm.hero.group); rm.tag.remove(); this.remotes.delete(id); }
  ensureRemote(id) {
    let rm = this.remotes.get(id); if (rm) return rm;
    const info = this.roster.get(id) || { name: '…', look: {}, team: -1 };
    const hero = new Hero(info.look, { lod: this.host && this.remotes.size < 12 ? 'high' : 'low' }); this.scene.add(hero.group);
    const shield = this.shieldMesh(); hero.group.add(shield);
    rm = { id, hero, shield, tag: this.makeTag(info.name, info.team), snaps: [], last: null, seen: 0 };
    this.remotes.set(id, rm); return rm;
  }
  // gói vị trí từ máy chủ: [id, x, y, z, yaw, anim, flags]
  pushPos(t, list) {
    for (const e of list) {
      if (e[0] === this.localId) continue;
      const rm = this.ensureRemote(e[0]); rm.seen = t;
      rm.snaps.push({ t, x: e[1], y: e[2], z: e[3], yaw: e[4], anim: e[5], flags: e[6] }); if (rm.snaps.length > 12) rm.snaps.shift();
    }
  }
  sample(rm, rt) {
    const s = rm.snaps; if (!s.length) return null;
    if (rt <= s[0].t) return s[0];
    for (let i = s.length - 1; i >= 0; i--) if (s[i].t <= rt) {
      const a = s[i], b = s[i + 1]; if (!b) return a;
      const k = (rt - a.t) / Math.max(1, b.t - a.t); let dy = b.yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: a.yaw + dy * k, anim: k < 0.5 ? a.anim : b.anim, flags: b.flags };
    }
    return s[s.length - 1];
  }
  burst(kind, p) {
    const P = this.particles; const pos = { x: p.x, y: p.y + 0.6, z: p.z };
    if (kind === 'coin') P.burst(pos, 14, { color: 0xffd23f, spread: 3, vel: [0, 4, 0], life: 0.7, size: 0.5, gravity: 9 });
    else if (kind === 'dust') P.burst({ x: p.x, y: p.y + 0.1, z: p.z }, 8, { color: 0xffffff, spread: 1.6, vel: [0, 0.8, 0], life: 0.5, size: 0.7, gravity: 0 });
    else if (kind === 'item') P.burst(pos, 26, { color: 0x9fe8ff, spread: 4, vel: [0, 3, 0], life: 0.9, size: 0.6, gravity: 2 });
    else if (kind === 'gift') P.burst(pos, 30, { color: 0xc9a8ff, spread: 5, vel: [0, 5, 0], life: 1, size: 0.7, gravity: 6 });
    else if (kind === 'hit') { P.burst(pos, 18, { color: 0xffffff, spread: 5, vel: [0, 2, 0], life: 0.5, size: 0.6 }); this.shake = Math.max(this.shake, 0.35); }
    else if (kind === 'confetti') for (let i = 0; i < 70; i++) P.emit({ x: p.x + (Math.random() - 0.5) * 6, y: p.y + 6, z: p.z + (Math.random() - 0.5) * 6 }, { color: [0xff5fa2, 0xffd23f, 0x5aa9ff, 0x7bdc6b, 0xa78bfa][i % 5], spread: 2, vel: [0, 2, 0], life: 2.2, size: 0.45, gravity: 4, drag: 0.97 });
    else if (kind === 'gate') P.burst(pos, 40, { color: 0x8dffb8, spread: 6, vel: [0, 3, 0], life: 1, size: 0.6, gravity: 1 });
    else if (kind === 'speed') P.emit({ x: p.x, y: p.y + 0.3, z: p.z }, { color: 0xffe066, spread: 0.3, vel: [0, 0.5, 0], life: 0.35, size: 0.6 });
  }
  // frame: { dt, serverNow, t (giây vòng), st (trạng thái đường đua), local:{x,y,z,yaw,anim,speed,scale,flags,hidden}, cam:{mode,...} }
  update(f) {
    const dt = Math.min(0.05, f.dt); const st = f.st || {};
    if (this.view) this.view.update(dt, f.t || 0, st);
    // nhân vật của em
    if (this.local) {
      const L = f.local;
      this.local.group.visible = !!L && !L.hidden;
      if (L) { this.local.group.position.set(L.x, L.y, L.z); this.local.group.rotation.y = L.yaw; this.local.update(dt, { anim: L.anim, speed: L.speed, scale: L.scale }); this.localShield.visible = !!(L.flags & 1); if (L.flags & 2 && Math.random() < 0.5) this.burst('speed', L); }
    }
    // các bạn: hiển thị trễ ~140 ms để chuyển động mượt
    const rt = f.serverNow - INTERP_MS; const camZ = this.camera.position.z;
    for (const rm of this.remotes.values()) {
      const s = this.sample(rm, rt);
      const stale = f.serverNow - rm.seen > 3000;
      rm.hero.group.visible = !!s && !stale && !(this.host ? false : Math.abs(s.z - camZ) > 120);
      if (!s || stale) { rm.tag.style.display = 'none'; continue; }
      const g = rm.hero.group; const last = rm.last || s;
      const sp = Math.hypot(s.x - last.x, s.z - last.z) / Math.max(dt, 1e-3);
      g.position.set(s.x, s.y, s.z); g.rotation.y = s.yaw;
      if (rm.hero.group.visible) rm.hero.update(dt, { anim: s.anim, speed: Math.min(12, sp), scale: s.flags & 8 ? 1.35 : s.flags & 16 ? 0.7 : 1 });
      rm.shield.visible = !!(s.flags & 1);
      rm.last = { x: s.x, z: s.z };
    }
    this.updateCamera(dt, f);
    if (this.view && this.camLook) this.view.follow(this.camLook);
    this.particles.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.updateTags(f);
  }
  updateCamera(dt, f) {
    const c = f.cam || { mode: 'follow' }; const cam = this.camera; const L = f.local;
    let pos = this.tmp.set(0, 0, 0), look = new THREE.Vector3();
    const course = this.course;
    if (c.mode === 'follow' && L) {
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
      // màn hình dọc (điện thoại): camera cao hơn để lan can, tường thấp không che nhân vật
      const portrait = this.h > this.w;
      const pitch = this.camPitch + (portrait ? 0.22 : 0), d = this.camDist + (portrait ? 1.5 : 0), h = 2.2 + Math.sin(pitch) * d;
      look.set(L.x, L.y + 1.3, L.z + fz * (portrait ? 3 : 1.5));
      pos.set(L.x - fx * d * Math.cos(pitch), L.y + h, L.z - fz * d * Math.cos(pitch));
    } else if (c.mode === 'front' && L) { // nhìn nhân vật từ phía trước (đang ở trạm, khi ăn mừng)
      const a = (c.spin || 0) + Math.PI; look.set(L.x, L.y + 1.1, L.z); pos.set(L.x + Math.sin(a) * 5.5, L.y + 2.6, L.z + Math.cos(a) * 5.5 + (c.spin ? 0 : 0));
      if (!c.spin) pos.set(L.x + 1.5, L.y + 2.4, L.z + 5.6);
    } else if (c.mode === 'flyover' && course) {
      const k = Math.min(1, Math.max(0, c.k || 0)); const z = course.length * (1 - k) - 4; const zz = Math.max(0, z);
      const y = this.yAt(zz);
      look.set(0, y + 1, zz + 6); pos.set(Math.sin(k * 3) * 14, y + 12 + (1 - k) * 8, zz - 14);
    } else if (c.mode === 'overview' && course) {
      const z0 = c.z0 ?? 0, z1 = c.z1 ?? course.length; const zc = (z0 + z1) / 2; const span = Math.max(30, z1 - z0);
      const y = this.yAt(zc);
      look.set(0, y, zc); pos.set(span * 0.55 + 12, y + span * 0.42 + 10, zc - span * 0.1);
    } else if (c.mode === 'leaders' && course) {
      const z = c.z ?? 10; const y = this.yAt(z); look.set(c.x || 0, y + 1, z + 3); pos.set((c.x || 0) * 0.5 + 6, y + 9, z - 13);
    } else if (c.mode === 'orbit') {
      const p = c.at || { x: 0, y: 0, z: 0 }; const a = performance.now() / 1000 * 0.25; look.set(p.x, p.y + 1.2, p.z); pos.set(p.x + Math.sin(a) * (c.r || 9), p.y + (c.h || 4), p.z + Math.cos(a) * (c.r || 9));
    } else { look.copy(this.camLook); pos.copy(this.camPos); }
    const k = c.snap ? 1 : 1 - Math.exp(-dt * (c.mode === 'follow' ? 8 : 2.6));
    this.camPos.lerp(pos, k); this.camLook.lerp(look, k);
    cam.position.copy(this.camPos);
    if (this.shake > 0 && !audioSettings.calm) { cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake; }
    this.shake = Math.max(0, this.shake - dt * 1.5);
    cam.lookAt(this.camLook);
  }
  yAt(z) {
    const c = this.course; if (!c) return 0;
    for (const s of c.stations) if (z >= s.z0 && z <= s.z1) return s.y;
    for (const s of c.sections) if (z >= s.z0 && z <= s.z1) { const f = (z - s.z0) / Math.max(1, s.z1 - s.z0); return s.y0 + (s.y1 - s.y0) * f; }
    return c.finish.y;
  }
  updateTags(f) {
    const v = new THREE.Vector3(); const max = this.host ? 60 : 24; let n = 0;
    const list = [...this.remotes.values()].filter(r => r.hero.group.visible).map(r => ({ r, d: r.hero.group.position.distanceToSquared(this.camera.position) })).sort((a, b) => a.d - b.d);
    for (const { r, d } of list) {
      const show = n < max && d < (this.host ? 160 * 160 : 45 * 45) && !f.hideTags;
      if (show) { v.copy(r.hero.group.position); v.y += 1.95 * r.hero.group.scale.y; v.project(this.camera); show && v.z < 1 ? this.placeTag(r.tag, v) : (r.tag.style.display = 'none'); n++; }
      else r.tag.style.display = 'none';
    }
    for (const r of this.remotes.values()) if (!r.hero.group.visible) r.tag.style.display = 'none';
    if (this.localTag && this.local) { if (!f.local || f.local.hidden || f.hideTags) this.localTag.style.display = 'none'; else { v.copy(this.local.group.position); v.y += 2.0; v.project(this.camera); this.placeTag(this.localTag, v); } }
  }
  placeTag(el, v) {
    if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) { el.style.display = 'none'; return; }
    el.style.display = ''; el.style.transform = `translate(${(v.x * 0.5 + 0.5) * this.w}px, ${(-v.y * 0.5 + 0.5) * this.h}px) translate(-50%, -100%)`;
  }
  // chiếu toạ độ thế giới ra màn hình (dùng cho chữ nổi)
  project(p) { const v = new THREE.Vector3(p.x, p.y, p.z).project(this.camera); return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, on: v.z < 1 }; }
  dispose() { window.removeEventListener('resize', this._onResize); this.renderer.dispose(); this.container.innerHTML = ''; }
}
export { ANIM };
