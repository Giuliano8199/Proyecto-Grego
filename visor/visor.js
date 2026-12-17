// Visor 3D de propiedades: lee un JSON (medidas en metros) y arma el modelo recorrible.
// Funciona en compu (teclado + mouse) y en celular (joystick + arrastrar para mirar).
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const $ = (s) => document.querySelector(s);
const isTouch = matchMedia('(pointer: coarse)').matches;
const fmt = (n) => n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const EYE = 1.62, RADIO = 0.28, SKY = 0xbcd7ee, PLAN_BG = 0x14161a;

// ---------- Render base ----------
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.5 : 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 120);
camera.rotation.order = 'YXZ';
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7f72, 1.45);
const sun = new THREE.DirectionalLight(0xfff3e0, 0.7);
sun.position.set(-6, 10, -4);
scene.add(hemi, sun);
const controls = new OrbitControls(camera, canvas);
controls.enabled = false;
controls.enableDamping = true;
controls.maxPolarAngle = 1.45;
controls.minDistance = 3;
controls.maxDistance = 30;

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- Texturas procedurales (sin imágenes externas: carga instantánea) ----------
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function tex(size, metros, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size, rng(12345));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.repeat.set(1 / metros, 1 / metros);
  return t;
}
const shade = (base, r, amp) => `hsl(${base[0]} ${base[1]}% ${base[2] + (r() - 0.5) * amp}%)`;
const TEX = {
  // Parquet en cuadrados de 40 cm con tablitas alternadas
  parquet: () => tex(512, 0.8, (g, S, r) => {
    const q = S / 2, n = 4, w = q / n;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < n; k++) {
      g.fillStyle = shade([32, 52, 55], r, 10);
      if ((i + j) % 2) g.fillRect(i * q, j * q + k * w, q, w - 1.5);
      else g.fillRect(i * q + k * w, j * q, w - 1.5, q);
    }
    g.strokeStyle = 'rgba(70,40,15,.55)'; g.lineWidth = 3;
    g.strokeRect(0, 0, S, S); g.strokeRect(q, 0, 0, S); g.strokeRect(0, q, S, 0);
  }),
  // Cerámica de 60 cm con junta
  ceramica: () => tex(512, 1.2, (g, S, r) => {
    const q = S / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = shade([40, 8, 84], r, 4); g.fillRect(i * q, j * q, q, q); }
    g.strokeStyle = '#a9a59c'; g.lineWidth = 4;
    g.strokeRect(0, 0, S, S); g.beginPath(); g.moveTo(q, 0); g.lineTo(q, S); g.moveTo(0, q); g.lineTo(S, q); g.stroke();
  }),
  // Tablas de madera de 14 cm
  madera: () => tex(512, 1, (g, S, r) => {
    const h = S / 7;
    for (let i = 0; i < 7; i++) {
      g.fillStyle = shade([30, 38, 58], r, 12); g.fillRect(0, i * h, S, h);
      g.strokeStyle = 'rgba(60,35,15,.25)'; g.lineWidth = 1;
      for (let k = 0; k < 5; k++) { const y = i * h + r() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + (r() - 0.5) * 6); g.stroke(); }
      g.strokeStyle = 'rgba(40,22,10,.6)'; g.lineWidth = 2; g.strokeRect(0, i * h, S, 0);
      const x = r() * S; g.beginPath(); g.moveTo(x, i * h); g.lineTo(x, (i + 1) * h); g.stroke();
    }
  }),
  cemento: () => tex(256, 1, (g, S, r) => {
    g.fillStyle = '#9a9a98'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.08})`; g.fillRect(r() * S, r() * S, 2, 2); }
  }),
};
const floorMats = {};
function floorMat(tipo) {
  const k = TEX[tipo] ? tipo : 'cemento';
  return floorMats[k] ||= new THREE.MeshLambertMaterial({ map: TEX[k]() });
}
const wallMats = {};
const wallMat = (c) => wallMats[c] ||= new THREE.MeshLambertMaterial({ color: c });
const M = {
  trim: new THREE.MeshLambertMaterial({ color: 0x3a2416 }),
  base: new THREE.MeshLambertMaterial({ color: 0x4a3426 }),
  hoja: new THREE.MeshLambertMaterial({ color: 0x6b4426 }),
  vent: new THREE.MeshLambertMaterial({ color: 0x2a2d31 }),
  vidrio: new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
  techo: new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x6e6b66 }),
};

// ---------- Modelo ----------
let data, H;
const world = new THREE.Group();   // todo el modelo
const wallsG = new THREE.Group();  // paredes (se bajan en modo plano)
const ceilG = new THREE.Group();
const pick = [];                   // superficies donde se puede medir
const blockers = [];               // colisiones 2D: cajas orientadas
const rooms = [];
scene.add(world);
world.add(wallsG, ceilG);

function addBox(g, u0, u1, y0, y1, mat, th, solid = true) {
  const len = u1 - u0, h = y1 - y0;
  if (len < 0.004 || h < 0.004) return null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, th), mat);
  m.position.set((u0 + u1) / 2, (y0 + y1) / 2, 0);
  g.add(m);
  if (solid) pick.push(m);
  return m;
}

function buildWall(w, idx) {
  const t = w.espesor ?? 0.14, h = H - idx * 0.0004;
  const [ax, az] = w.a, [bx, bz] = w.b;
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const g = new THREE.Group();
  g.position.set(ax, 0, az);
  g.rotation.y = -Math.atan2(dz, dx);
  wallsG.add(g);
  const mat = wallMat(w.color || data.colorPared || '#f1efe9');
  const block = (u0, u1) => { const uc = (u0 + u1) / 2; blockers.push({ cx: ax + ux * uc, cz: az + uz * uc, ux, uz, hw: (u1 - u0) / 2, hd: t / 2 }); };
  const solid = (u0, u1) => { addBox(g, u0, u1, 0, h, mat, t); addBox(g, u0, u1, 0, 0.1, M.base, t + 0.02, false); block(u0, u1); };

  let cur = -t / 2;
  for (const o of [...(w.aberturas || [])].sort((p, q) => p.pos - q.pos)) {
    const u0 = o.pos - o.ancho / 2, u1 = o.pos + o.ancho / 2, ya = o.alfeizar || 0, top = ya + o.alto;
    solid(cur, u0);
    addBox(g, u0, u1, top, h, mat, t);                       // dintel
    if (ya > 0) { addBox(g, u0, u1, 0, ya, mat, t); block(u0, u1); } // parapeto de ventana
    if (o.tipo === 'puerta') {
      const f = 0.07, th = t + 0.03;
      addBox(g, u0, u0 + f, 0, top, M.trim, th, false);
      addBox(g, u1 - f, u1, 0, top, M.trim, th, false);
      addBox(g, u0, u1, top - f, top, M.trim, th, false);
      if (o.hoja) {                                         // hoja entreabierta
        const pivot = new THREE.Group(); pivot.position.set(u0 + f, 0, 0); pivot.rotation.y = -1.35;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(o.ancho - 2 * f, top - f, 0.04), M.hoja);
        leaf.position.set((o.ancho - 2 * f) / 2, (top - f) / 2, 0); pivot.add(leaf); g.add(pivot);
      }
    } else if (o.tipo === 'ventana') {
      const f = 0.05, th = t + 0.02;
      addBox(g, u0, u1, ya, ya + f, M.vent, th, false);
      addBox(g, u0, u1, top - f, top, M.vent, th, false);
      addBox(g, u0, u0 + f, ya, top, M.vent, th, false);
      addBox(g, u1 - f, u1, ya, top, M.vent, th, false);
      if (o.ancho > 1.3) addBox(g, o.pos - 0.02, o.pos + 0.02, ya, top, M.vent, th, false);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(o.ancho, o.alto), M.vidrio);
      gl.position.set(o.pos, ya + o.alto / 2, 0); g.add(gl);
    }
    cur = u1;
  }
  solid(cur, L + t / 2);
}

function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length]; a += x1 * z2 - x2 * z1; } return a / 2; }
function polyCentroid(p) {
  const A = polyArea(p); let cx = 0, cz = 0;
  for (let i = 0; i < p.length; i++) { const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length]; const c = x1 * z2 - x2 * z1; cx += (x1 + x2) * c; cz += (z1 + z2) * c; }
  return [cx / (6 * A), cz / (6 * A)];
}

function buildRoom(a) {
  const shape = new THREE.Shape(a.poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(geo, floorMat(a.piso)); world.add(floor); pick.push(floor);
  const cgeo = new THREE.ShapeGeometry(new THREE.Shape(a.poly.map(([x, z]) => new THREE.Vector2(x, z)))); cgeo.rotateX(Math.PI / 2);
  const ceil = new THREE.Mesh(cgeo, M.techo); ceil.position.y = H; ceilG.add(ceil);
  const area = Math.abs(polyArea(a.poly)), [cx, cz] = polyCentroid(a.poly);
  const xs = a.poly.map((p) => p[0]), zs = a.poly.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), d = Math.max(...zs) - Math.min(...zs);
  const rect = a.poly.length === 4 && Math.abs(w * d - area) < 0.01;
  const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0xcfcac0 }));
  lamp.rotation.x = Math.PI / 2; lamp.position.set(cx, H - 0.01, cz); ceilG.add(lamp);
  const light = new THREE.PointLight(0xffd9a8, 0, 7, 1.2); light.position.set(cx, H - 0.35, cz); world.add(light);
  const el = document.createElement('div'); el.className = 'lbl';
  el.innerHTML = `<b>${a.nombre}</b><small>${rect ? `${fmt(w)} × ${fmt(d)} m · ` : ''}${fmt(area)} m²</small>`;
  $('#labels').append(el);
  rooms.push({ a, cx, cz, el, lamp, light, area, labelPos: new THREE.Vector3(cx, 0.35, cz) });
}

// ---------- Colisiones (círculo contra cajas orientadas) ----------
function resolve(p) {
  for (let it = 0; it < 2; it++) for (const b of blockers) {
    const dx = p.x - b.cx, dz = p.z - b.cz;
    const lu = dx * b.ux + dz * b.uz, lv = -dx * b.uz + dz * b.ux;
    const cu = Math.max(-b.hw, Math.min(b.hw, lu)), cv = Math.max(-b.hd, Math.min(b.hd, lv));
    let du = lu - cu, dv = lv - cv, dist = Math.hypot(du, dv);
    if (dist >= RADIO) continue;
    if (dist < 1e-6) { // el centro quedó dentro de la caja: salir por el lado más cercano
      const pu = b.hw - Math.abs(lu), pv = b.hd - Math.abs(lv);
      if (pu < pv) { du = Math.sign(lu || 1); dv = 0; dist = -pu; } else { du = 0; dv = Math.sign(lv || 1); dist = -pv; }
    } else { du /= dist; dv /= dist; }
    const push = RADIO - dist;
    p.x += (du * b.ux - dv * b.uz) * push;
    p.z += (du * b.uz + dv * b.ux) * push;
  }
}

// ---------- Estado, modos y controles ----------
const walker = { x: 1, z: 1, yaw: 0, pitch: 0 };
let mode = 'walk', measure = false, luces = false, wallsTarget = 1, brightBase = 1;
const keys = {};
const joy = { x: 0, y: 0 };
const saved = { plan: null };

function setMode(m) {
  if (mode === 'plan' && m === 'walk') saved.plan = { pos: camera.position.clone(), tgt: controls.target.clone() };
  mode = m; hideHint();
  const walk = m === 'walk';
  $('#bWalk').classList.toggle('on', walk); $('#bPlan').classList.toggle('on', !walk);
  controls.enabled = !walk;
  ceilG.visible = walk; wallsTarget = walk ? 1 : 0.3;
  scene.background.set(walk ? SKY : PLAN_BG);
  $('#joy').style.display = walk && isTouch ? 'block' : 'none';
  for (const r of rooms) r.el.style.display = walk ? 'none' : 'block';
  if (walk) {
    camera.fov = isTouch ? 75 : 70; camera.updateProjectionMatrix();
    camera.rotation.set(walker.pitch, walker.yaw, 0);
  } else {
    camera.fov = 40; camera.updateProjectionMatrix();
    const c = data.centro;
    controls.target.copy(saved.plan?.tgt || new THREE.Vector3(c[0], 0, c[1]));
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    const d = Math.max(data.tam * 1.35, (data.tam * 1.15) / (0.728 * camera.aspect)); // que entre completo, también en vertical
    controls.maxDistance = d * 1.8;
    camera.position.copy(saved.plan?.pos || new THREE.Vector3(c[0], d * 0.75, c[1] + d * 0.66));
    controls.update();
  }
}

function goTo(r) {
  if (mode === 'walk') { walker.x = r.cx; walker.z = r.cz; resolve(walker); }
  else { const d = new THREE.Vector3(r.cx, 0, r.cz).sub(controls.target); controls.target.add(d); camera.position.add(d); }
}

addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// Mirar: arrastrar con mouse o dedo (el joystick tiene su propio puntero)
let look = null;
canvas.addEventListener('pointerdown', (e) => {
  hideHint();
  if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() };
});
canvas.addEventListener('pointermove', (e) => {
  if (!look || look.id !== e.pointerId) return;
  if (mode === 'walk') {
    const k = e.pointerType === 'mouse' ? 0.0042 : 0.0055;
    walker.yaw -= (e.clientX - look.x) * k;
    walker.pitch = Math.max(-1.25, Math.min(1.25, walker.pitch - (e.clientY - look.y) * k));
  }
  look.x = e.clientX; look.y = e.clientY;
});
const endLook = (e) => {
  if (!look || look.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - look.x0, e.clientY - look.y0);
  if (e.type === 'pointerup' && moved < 8 && performance.now() - look.t0 < 450) tap(e.clientX, e.clientY);
  look = null;
};
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', endLook);

// Joystick virtual
const joyEl = $('#joy'), knob = joyEl.querySelector('i');
let joyId = null;
function joyMove(e) {
  const r = joyEl.getBoundingClientRect(), R = r.width / 2;
  let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
  const d = Math.hypot(dx, dy); if (d > R * 0.8) { dx *= R * 0.8 / d; dy *= R * 0.8 / d; }
  joy.x = dx / (R * 0.8); joy.y = -dy / (R * 0.8);
  knob.style.transform = `translate(${dx}px,${dy}px)`;
}
joyEl.addEventListener('pointerdown', (e) => { hideHint(); joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = (e) => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; knob.style.transform = ''; };
joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);

// ---------- Medir ----------
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
const mGroup = new THREE.Group(); scene.add(mGroup);
const mdot = new THREE.MeshBasicMaterial({ color: 0xe8a33d, depthTest: false });
let mpts = [], mLabel = null;
function clearMeasure() { mGroup.clear(); mpts = []; mLabel?.remove(); mLabel = null; }
function tap(x, y) {
  if (!measure) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(pick, false)[0];
  if (!hit) return;
  if (mpts.length >= 2) clearMeasure();
  mpts.push(hit.point.clone());
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), mdot);
  dot.position.copy(hit.point); dot.renderOrder = 10; mGroup.add(dot);
  if (mpts.length === 2) {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(mpts), new THREE.LineBasicMaterial({ color: 0xe8a33d, depthTest: false }));
    line.renderOrder = 9; mGroup.add(line);
    mLabel = document.createElement('div'); mLabel.className = 'lbl m';
    mLabel.textContent = `${fmt(mpts[0].distanceTo(mpts[1]))} m`; mLabel.style.display = 'block';
    $('#labels').append(mLabel);
  }
}
const v3 = new THREE.Vector3();
function place(el, pos) {
  v3.copy(pos).project(camera);
  if (v3.z > 1) { el.style.visibility = 'hidden'; return; }
  el.style.visibility = 'visible';
  el.style.transform = `translate(${(v3.x * 0.5 + 0.5) * innerWidth}px,${(-v3.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%)`;
}

// ---------- UI ----------
function hideHint() { $('#hint').classList.add('hide'); }
$('#bWalk').onclick = () => mode !== 'walk' && setMode('walk');
$('#bPlan').onclick = () => mode !== 'plan' && setMode('plan');
$('#bMeasure').onclick = (e) => { measure = !measure; e.currentTarget.classList.toggle('on', measure); if (!measure) clearMeasure(); };
$('#bLights').onclick = (e) => {
  luces = !luces; e.currentTarget.classList.toggle('on', luces);
  for (const r of rooms) { r.light.intensity = luces ? 3.2 : 0; r.lamp.material.color.set(luces ? 0xfff1c9 : 0xcfcac0); }
};
$('#bright').oninput = (e) => { const k = +e.target.value; hemi.intensity = 1.45 * k; sun.intensity = 0.7 * k; };

// ---------- Carga ----------
async function init() {
  const name = (new URLSearchParams(location.search).get('p') || 'ejemplo').replace(/[^a-z0-9_-]/gi, '');
  try {
    data = await (await fetch(`./propiedades/${name}.json`)).json();
  } catch { $('#msg').textContent = 'No se pudo cargar la propiedad.'; return; }
  H = data.altura || 2.6;
  $('#titulo').textContent = data.nombre; $('#sub').textContent = data.direccion || '';
  document.title = `${data.nombre} · Visor 3D`;
  data.paredes.forEach(buildWall);
  data.ambientes.forEach(buildRoom);
  const xs = data.ambientes.flatMap((a) => a.poly.map((p) => p[0])), zs = data.ambientes.flatMap((a) => a.poly.map((p) => p[1]));
  data.centro = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  data.tam = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  for (const r of rooms) {
    const b = document.createElement('button'); b.textContent = r.a.nombre; b.onclick = () => goTo(r); $('#chips').append(b);
  }
  const s = data.inicio || { x: rooms[0].cx, z: rooms[0].cz, mirando: 0 };
  Object.assign(walker, { x: s.x, z: s.z, yaw: -(s.mirando || 0) * Math.PI / 180, pitch: 0 });
  $('#hintTxt').innerHTML = isTouch
    ? '👆 Arrastrá para mirar<br>🕹️ Usá el joystick para caminar'
    : '🖱️ Arrastrá para mirar<br>⌨️ Mové con W A S D (Shift corre)';
  $('#msg').remove();
  setMode('walk');
  renderer.setAnimationLoop(frame);
  setTimeout(hideHint, 6000);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  wallsG.scale.y += (wallsTarget - wallsG.scale.y) * Math.min(1, dt * 8);
  if (mode === 'walk') {
    let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + joy.y;
    let s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x;
    walker.yaw += ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * 1.8 * dt;
    const n = Math.hypot(f, s); if (n > 1) { f /= n; s /= n; }
    const sp = keys.ShiftLeft || keys.ShiftRight ? 3.2 : 1.7;
    const sy = Math.sin(walker.yaw), cy = Math.cos(walker.yaw);
    walker.x += (-sy * f + cy * s) * sp * dt;
    walker.z += (-cy * f - sy * s) * sp * dt;
    resolve(walker);
    camera.position.set(walker.x, EYE, walker.z);
    camera.rotation.set(walker.pitch, walker.yaw, 0);
  } else {
    controls.update();
    for (const r of rooms) place(r.el, r.labelPos);
  }
  if (mLabel && mpts.length === 2) place(mLabel, mpts[0].clone().lerp(mpts[1], 0.5));
  renderer.render(scene, camera);
}

window.visor = { setMode, goTo: (i) => goTo(rooms[i]), walker, get rooms() { return rooms; }, tap, camera };
init();
