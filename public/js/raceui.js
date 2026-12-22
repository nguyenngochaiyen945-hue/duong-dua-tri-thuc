// Thành phần giao diện dùng chung cho đường đua: biểu tượng vật phẩm (SVG tự vẽ), bộ tùy chỉnh nhân vật có xem trước 3D
import * as THREE from 'three';
import { esc } from './common.js';
import { Hero, ANIM, COLORS } from './game3d/hero.js';

export const ITEM_SVG = {
  speed: '<path d="M3 15c3 0 5-1 7-4l2-3c1-1 3-1 4 0l3 3c1 1 2 1 3 1v4c0 1-1 2-2 2H5c-1 0-2-1-2-2z" fill="#ff7a59"/><path d="M3 17h19v2H3z" fill="#fff"/><path d="M1 8h6M0 11h5M2 5h5" stroke="#ffe066" stroke-width="1.8" stroke-linecap="round"/>',
  bubble: '<circle cx="12" cy="12" r="9" fill="#9fe8ff" opacity=".55" stroke="#5aa9ff" stroke-width="1.6"/><path d="M7 9a5 5 0 0 1 4-3" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/>',
  spring: '<path d="M6 20h12" stroke="#7b4dff" stroke-width="2.4" stroke-linecap="round"/><path d="M7 17l10-2-10-2 10-2-10-2 10-2" stroke="#ffb347" stroke-width="2" fill="none" stroke-linejoin="round"/><path d="M8 4h8" stroke="#ff5fa2" stroke-width="2.4" stroke-linecap="round"/>',
  clock: '<circle cx="12" cy="13" r="8" fill="#ffe066" stroke="#ff9a3d" stroke-width="1.8"/><path d="M12 8v5l3 2" stroke="#7b4dff" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M9 3h6" stroke="#ff9a3d" stroke-width="2.2" stroke-linecap="round"/>',
  portal: '<ellipse cx="12" cy="12" rx="7" ry="9" fill="none" stroke="#a78bfa" stroke-width="2.6"/><ellipse cx="12" cy="12" rx="3.6" ry="5.4" fill="#5aa9ff" opacity=".7"/><path d="M12 5v2M12 17v2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  magnet: '<path d="M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0z" fill="#ff5f6d"/><path d="M5 4h4v3H5zM15 4h4v3h-4z" fill="#e8e8f0"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="2" fill="#8f7bff"/><rect x="3" y="7" width="18" height="4" rx="1.5" fill="#a78bfa"/><path d="M11 7h2v13h-2z" fill="#ffd23f"/><path d="M12 7c-2-4-6-3-4 0m4 0c2-4 6-3 4 0" stroke="#ffd23f" stroke-width="1.8" fill="none"/>',
  wings: '<path d="M12 12C9 6 4 5 2 7c2 1 3 3 3 5 2 0 4 1 7 0zM12 12c3-6 8-7 10-5-2 1-3 3-3 5-2 0-4 1-7 0z" fill="#bfe8ff" stroke="#5aa9ff" stroke-width="1.2"/><circle cx="12" cy="13" r="2" fill="#ffd23f"/>',
  revive: '<rect x="3" y="7" width="18" height="10" rx="2" fill="#7bdc6b"/><circle cx="3" cy="12" r="2" fill="#fff"/><circle cx="21" cy="12" r="2" fill="#fff"/><path d="M12 9v6M9 12h6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>',
  dive: '<path d="M3 15c4-1 7-4 9-8l2 2c-2 4-6 7-11 8z" fill="#5aa9ff"/><circle cx="16" cy="6" r="3" fill="#ffd23f"/><path d="M14 17h7M16 20h5" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
  jump: '<path d="M12 3l6 7h-4v6h-4v-6H6z" fill="#7bdc6b"/><path d="M6 20h12" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>',
  auto: '<circle cx="12" cy="12" r="8" fill="none" stroke="#ffd23f" stroke-width="2"/><path d="M9 8l7 4-7 4z" fill="#ffd23f"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="#ffe8a8" stroke="#c9a860" stroke-width="1.2"/><path d="M6 9h3v3h3v3h4" stroke="#ff5f6d" stroke-width="1.8" fill="none" stroke-dasharray="2 1.5"/>',
  coin: '<circle cx="12" cy="12" r="9" fill="#ffd23f" stroke="#ff9a3d" stroke-width="1.8"/><path d="M12 7l1.5 3 3.3.5-2.4 2.3.6 3.2L12 14.5 9 16l.6-3.2-2.4-2.3 3.3-.5z" fill="#fff3b0"/>',
  book: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z" fill="#8dffb8" stroke="#1fbf6a" stroke-width="1.4"/><path d="M12 6v14" stroke="#1fbf6a" stroke-width="1.4"/>',
  flag: '<path d="M5 3v18" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M6 4h12l-3 4 3 4H6z" fill="#ff5fa2"/>',
  crown: '<path d="M3 18l2-10 5 4 2-7 2 7 5-4 2 10z" fill="#ffd23f" stroke="#ff9a3d" stroke-width="1.4"/><circle cx="12" cy="15" r="1.6" fill="#ff5f6d"/>',
};
export const svg = (k, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ITEM_SVG[k] || ''}</svg>`;
export const ITEM_NAMES = { speed: 'Giày siêu tốc', bubble: 'Khiên bong bóng', spring: 'Giày lò xo', clock: 'Đồng hồ thần kỳ', portal: 'Cổng dịch chuyển', magnet: 'Nam châm', gift: 'Hộp quà bí ẩn', wings: 'Cánh thần kỳ', revive: 'Vé hồi sinh' };

export const LOOK_KEY = 'dd_look';
export function savedLook() { try { return JSON.parse(localStorage.getItem(LOOK_KEY)) || randomLook(); } catch { return randomLook(); } }
export function randomLook(looks) {
  const pick = (o) => { const k = Object.keys(o || { none: 1 }); return k[Math.floor(Math.random() * k.length)]; };
  return { color: Math.floor(Math.random() * 12), color2: Math.floor(Math.random() * 12), outfit: looks ? pick(looks.outfits) : 'tee', hair: looks ? pick(looks.hairs) : 'tuft', hat: looks ? pick(looks.hats) : 'none', acc: looks ? pick(looks.accs) : 'none' };
}

// bộ tùy chỉnh nhân vật: xem trước 3D xoay được + các lựa chọn
export function mountCustomizer(box, looks, look, onChange = () => {}) {
  look = { ...look };
  box.innerHTML = `<div class="cust">
    <div class="cust-prev"><canvas></canvas><div class="cust-hint">Kéo để xoay</div><button class="btn sm ghost cust-rand" type="button">Ngẫu nhiên</button></div>
    <div class="cust-opts">
      <div class="cust-row"><label>Màu thân</label><div class="sw" data-k="color">${COLORS.map((c, i) => `<button type="button" style="--c:${c}" data-v="${i}" aria-label="Màu ${i + 1}"></button>`).join('')}</div></div>
      <div class="cust-row"><label>Màu trang phục</label><div class="sw" data-k="color2">${COLORS.map((c, i) => `<button type="button" style="--c:${c}" data-v="${i}" aria-label="Màu ${i + 1}"></button>`).join('')}</div></div>
      ${[['outfit', 'Trang phục', looks.outfits], ['hair', 'Kiểu tóc', looks.hairs], ['hat', 'Mũ', looks.hats], ['acc', 'Phụ kiện', looks.accs]].map(([k, l, o]) => `<div class="cust-row"><label>${l}</label><div class="ch" data-k="${k}">${Object.entries(o).map(([v, n]) => `<button type="button" data-v="${v}">${esc(n)}</button>`).join('')}</div></div>`).join('')}
    </div></div>`;
  const cv = box.querySelector('canvas');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#ffffff', '#8877bb', 1.5)); const d = new THREE.DirectionalLight('#ffffff', 2); d.position.set(2, 4, 3); sc.add(d);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 0.2, 32), new THREE.MeshToonMaterial({ color: '#7ddc6a' })); disc.position.y = -0.1; sc.add(disc);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 30); cam.position.set(0, 1.4, 4.4); cam.lookAt(0, 0.85, 0);
  let hero = new Hero(look); sc.add(hero.group); let rot = -0.35, drag = null, alive = true, t0 = performance.now(), wave = 0;
  const fit = () => { const w = cv.clientWidth || 240, h = cv.clientHeight || 240; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(fit).observe(cv); fit();
  cv.addEventListener('pointerdown', e => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (drag != null) { rot += (e.clientX - drag) * 0.012; drag = e.clientX; } });
  cv.addEventListener('pointerup', () => { drag = null; });
  const loop = () => { if (!alive || !box.isConnected) { r.dispose(); return; } const t = performance.now(); const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; if (drag == null) rot = -0.35 + Math.sin(t / 2600) * 0.6; hero.group.rotation.y = rot; wave = Math.max(0, wave - dt); hero.update(dt, { anim: wave > 0 ? ANIM.celebrate : ANIM.idle }); r.render(sc, cam); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const sync = () => {
    box.querySelectorAll('[data-k]').forEach(g => g.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(look[g.dataset.k]) === b.dataset.v)));
  };
  const apply = () => { hero.setLook(look); wave = 1.2; sync(); localStorage.setItem(LOOK_KEY, JSON.stringify(look)); onChange({ ...look }); };
  box.querySelectorAll('[data-k] button').forEach(b => b.onclick = () => { const k = b.parentElement.dataset.k; look[k] = k.startsWith('color') ? +b.dataset.v : b.dataset.v; apply(); });
  box.querySelector('.cust-rand').onclick = () => { look = randomLook(looks); apply(); };
  sync();
  return { get: () => ({ ...look }), destroy: () => { alive = false; } };
}
