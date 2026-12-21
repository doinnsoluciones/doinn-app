// Mantenimiento › Nave: vista 3D de la nave de Getafe (calle Herreros) con las máquinas en su sitio.
// Contorno y pilares del plano NAVE_GETAFE_CALLE_HERREROS.dwg (metros, origen en la esquina de la calle Herreros).
// Distribución actual según el croquis de Rafa (21/12/2026): pilares H1-H18 como referencia. Alturas: muros 7,88 m,
// cumbrera 9,33 m, naves de 14,5 m. Lo que no sale ni en el plano ni en el croquis va marcado como aproximado (f: "a").
// Las máquinas se enlazan con la tabla maquinas por su código (MAQ-NN): color según su estado y botón a su ficha.
// Versión clásica (window.THREE + THREE.OrbitControls): así ambos usan la misma copia de three
const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js";
const ORBIT_URL = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js";
const script = src => new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko(new Error("No se pudo cargar " + src)); document.head.appendChild(s); });
async function cargaThree() {
  if (!window.THREE) await script(THREE_URL);
  if (!window.THREE.OrbitControls) await script(ORBIT_URL);
  return window.THREE;
}

const H = 7.88, CUMBRE = 9.33; // croquis de Rafa: altura a muros/pilares y a cumbrera
// Pilares del eje central H1 (fachada) a H18; H7 y H13 son dobles
const PIL = [8.4, 14.95, 20.8, 27.05, 32.85, 39.05, 44.95, 51.15, 57.05, 63.25, 69.15, 75.35, 81.25, 87.45, 93.25, 99.55, 105.35, 110.95];
const DOBLES = [7, 13];
const CRUCES = [[2, 3], [6, 7], [7, 8], [12, 13], [13, 14], [17, 18]]; // arriostramientos en X entre pilares
export const GRUPOS = { "Madera": "#C98A3C", "Metal": "#5F7389", "Bancos de carpintería": "#4E7300", "Pintura y secado": "#3F9A86", "Almacén y logística": "#C9A400", "Instalaciones": "#8A6FB0", "Oficinas": "#7D8B99" };
// f: c = del croquis de Rafa · p = del plano · a = aproximado
// p: piezas [x1, x2, y1, y2, alto, (altura base)] · zona: suelo · sala: recinto translúcido [x1, x2, y1, y2, alto, (base)] · cil: [x, y, radio, alto]
export const ELEMENTOS = [
  { c: "MAQ-01", n: "Centro de mecanizado CNC", g: "Madera", f: "c", p: [[39.5,47.5,26.5,29.6,1.6],[39.5,47.5,24.8,26.5,0.9]] },
  { c: "PUESTO CNC", n: "Puesto del operario de CNC", g: "Madera", f: "a", p: [[37.4,39.2,26.6,28.6,1.0]] },
  { c: "MAQ-18", n: "Polipasto (pluma giratoria)", g: "Madera", f: "c", p: [[49.2,49.6,26.4,26.8,4.4]], brazo: [49.4,26.6,19.6] },
  { c: "MAQ-17", n: "Succionadora (ventosa de vacío del polipasto)", g: "Madera", f: "a", p: [[48.9,49.9,20.4,21.4,0.25,2.6]] },
  { c: "SILO", n: "Aspiración", g: "Instalaciones", f: "c", cil: [51.7,28.5,1.2,7.5] },
  { c: "MAQ-02", n: "Seccionadora SELCO SK3", g: "Madera", f: "c", p: [[55,62.2,27.6,29.6,1.8],[55.4,61.8,24.6,27.6,0.9]] },
  { c: "MAQ-03", n: "Escuadradora SCM si400 class (la de pantalla)", g: "Madera", f: "c", p: [[69,76.3,26.7,27.3,0.9],[70,74.5,27.3,28.9,0.9],[72,72.5,23.4,26.7,0.9]] },
  { c: "MAQ-05", n: "Canteadora CEHISA FLEXY", g: "Madera", f: "c", p: [[78.3,81.7,27.8,28.9,1.3]] },
  { c: "MAQ-04", n: "Tupí KENBILL", g: "Madera", f: "c", p: [[84.3,85.7,27.3,28.6,0.9]] },
  { c: "MAQ-06", n: "Escuadradora SCM Si400e", g: "Madera", f: "c", p: [[86.4,89.2,23.4,25.6,0.9],[85.6,86.2,22.3,26.6,0.9],[86.2,89.6,22.3,22.8,0.9]] },
  { c: "MAQ-14", n: "Compresor BOGE C20 (en su sala)", g: "Instalaciones", f: "c", p: [[90.6,92.4,27.4,28.8,1.6]], sala: [89.9,93.2,23.4,29.8,3] },
  { c: "CERRAJERÍA", n: "Cerrajería", g: "Metal", f: "c", zona: [25.7,36.8,1.8,7.7], grande: 1 },
  { c: "MAQ-07", n: "Soldadura MIG", g: "Metal", f: "a", p: [[27,27.6,2.4,3.2,0.9]] },
  { c: "MAQ-08", n: "Soldadura", g: "Metal", f: "a", p: [[28,28.6,2.4,3.2,0.9]] },
  { c: "MAQ-11", n: "Sierra de cinta para metal", g: "Metal", f: "a", p: [[30,32.2,2.4,3.2,1.3]] },
  { c: "MAQ-09", n: "Curvadora", g: "Metal", f: "a", p: [[33,34.4,5.5,6.6,1.2]] },
  { c: "MAQ-10", n: "Taladro de columna", g: "Metal", f: "a", p: [[35.5,36.2,6.4,7.1,1.8]] },
  { c: "BANCO METAL", n: "Mesa de trabajo de cerrajería", g: "Metal", f: "a", p: [[27,30,5.5,7,0.9]] },
  { c: "BANCOS", n: "Bancos de trabajo de carpintería (6)", g: "Bancos de carpintería", f: "c", grande: 1, p: [[38,40.2,3,6.5,0.9],[41.2,43.4,3,6.5,0.9],[44.4,46.6,3,6.5,0.9],[47.6,49.8,3,6.5,0.9],[50.8,53,3,6.5,0.9],[54,56.2,3,6.5,0.9]] },
  { c: "MAQ-12", n: "Ingletadora (lateral de los bancos)", g: "Bancos de carpintería", f: "a", p: [[44,44.7,7.4,8,1]] },
  { c: "MAQ-13", n: "Ingletadora (lateral de los bancos)", g: "Bancos de carpintería", f: "a", p: [[50.6,51.3,7.4,8,1]] },
  { c: "OFICINA TALLER", n: "Oficina de taller", g: "Oficinas", f: "c", sala: [57.6,61.15,1.8,7.7,3] },
  { c: "ALM. PINTURAS", n: "Almacén de pinturas", g: "Pintura y secado", f: "c", sala: [61.15,64.4,1.8,7.7,3] },
  { c: "MAQ-16", n: "Cabina de pintura", g: "Pintura y secado", f: "c", sala: [64.4,74.5,1.8,7.7,3.4] },
  { c: "CABINA SECADO", n: "Cabina de secado", g: "Pintura y secado", f: "c", sala: [82,93.2,0.6,7.7,3.4] },
  { c: "ALMACÉN", n: "Almacén (tras el tabique de H15)", g: "Almacén y logística", f: "c", zona: [93.5,114.5,0.6,29.8], grande: 1 },
  { c: "MAQ-15", n: "Carretilla elevadora (móvil)", g: "Almacén y logística", f: "a", p: [[96,98.2,9,10.2,1.2],[96.2,97.2,9.1,10.1,2.2]] },
  { c: "OFICINAS", n: "Oficinas en planta superior, acceso abajo", g: "Oficinas", f: "c", grande: 1, sala: [0.2,8.2,0.6,29.8,3,3.2] }
];
const ORIGEN = { c: "Posición tomada del croquis de Rafa.", p: "Posición tomada del plano.", a: "Posición aproximada: por confirmar." };

// Estado de cada máquina para colorearla: "bad" avería abierta · "warn" toca limpieza o preventivo · "ok"
export function estadoColor(est) {
  if (!est) return "ok";
  if (est.abiertas && est.abiertas.length) return "bad";
  if ((est.prevT && est.prevT[1] === "bad") || (est.limT && est.limT[1] === "warn") || (est.prevT && est.prevT[1] === "warn")) return "warn";
  return "ok";
}

export function htmlNave() {
  return `<div class="card n3d">
    <div class="n3d-v" id="n3d_v"><canvas id="n3d_c" aria-label="Vista 3D de la nave"></canvas><div class="n3d-l" id="n3d_l">Cargando la nave en 3D…</div><div class="n3d-f" id="n3d_f" hidden></div></div>
    <div class="n3d-bar">
      <span class="n3d-ley"><i style="background:#E62643"></i>Avería abierta <i style="background:#E8A33D"></i>Toca limpieza o preventivo <i style="background:#C9CED3;outline:1px dashed #8E9C9C"></i>Posición aproximada</span>
      <span class="n3d-sp"></span>
      <button type="button" class="btn ghost sm" id="n3d_pl">Planta</button><button type="button" class="btn ghost sm" id="n3d_et">Ocultar rótulos</button><button type="button" class="btn ghost sm" id="n3d_in">Vista inicial</button>
    </div>
    <p class="code n3d-nota">Nave de Getafe (116 × 30 m) según el plano y el croquis de Rafa. Toca una máquina para ver su estado y abrir su ficha.</p>
  </div>`;
}

// ctx: { esc }, d: datos de Mantenimiento, estadoDe: función de mantenimiento.js
export async function montaNave(root, ctx, d, estadoDe) {
  const { esc } = ctx;
  const v = root.querySelector("#n3d_v"), cv = root.querySelector("#n3d_c"), aviso = root.querySelector("#n3d_l"), ficha = root.querySelector("#n3d_f");
  let THREE, OrbitControls;
  try { THREE = await cargaThree(); OrbitControls = THREE.OrbitControls; }
  catch (e) { aviso.textContent = "No se pudo cargar el visor 3D. Comprueba la conexión y vuelve a entrar."; return; }
  aviso.remove();
  const porCod = new Map(d.maq.map(m => [String(m.codigo || "").toUpperCase(), m]));
  const CX = 58, CY = 15.2, P = (x, y) => [x - CX, CY - y];
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true;
  const S = new THREE.Scene(); S.background = new THREE.Color(0xe9eded);
  const cam = new THREE.PerspectiveCamera(38, 1, 0.5, 600);
  const INI0 = [40, 70, 85];
  const ini = () => { const k = Math.max(1, 1.3 / (cam.aspect || 1)); return INI0.map(x => x * k); };
  cam.position.set(...INI0);
  const ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI / 2.05; ctl.minDistance = 6; ctl.maxDistance = 220;
  S.add(new THREE.HemisphereLight(0xffffff, 0x8a97a5, 0.8));
  const sol = new THREE.DirectionalLight(0xffffff, 0.6);
  sol.position.set(30, 60, 25); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -65, right: 65, top: 25, bottom: -25, far: 200 }); S.add(sol);
  const M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7 }, o || {}));

  const shp = new THREE.Shape([[-0.2,0],[116.1,0],[110.9,30.4],[-0.6,30.4]].map(([x, y]) => new THREE.Vector2(x - CX, y - CY)));
  const suelo = new THREE.Mesh(new THREE.ShapeGeometry(shp), M(0xc4c8cc)); suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; S.add(suelo);
  const franja = (x1, x2, y1, y2, col, op, yy) => { const [a, b] = P(x1, y1), [c, e] = P(x2, y2); const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(c - a), Math.abs(e - b)), M(col, { transparent: true, opacity: op })); m.rotation.x = -Math.PI / 2; m.position.set((a + c) / 2, yy || 0.015, (b + e) / 2); m.receiveShadow = true; return m; };
  S.add(franja(8.6, 74.5, 0.5, 1.8, 0x3aa35b, 0.55)); // pasillo de salida de emergencia
  const contorno = [[-0.2,0],[116.1,0],[110.9,30.4],[-0.6,30.4],[-0.2,0]].map(([x, y]) => { const [a, b] = P(x, y); return new THREE.Vector3(a, 0.03, b); });
  S.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(contorno), new THREE.LineBasicMaterial({ color: 0x222222 })));
  const muroM = M(0xf2efe9, { transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
  [[-0.2,0,116.1,0],[116.1,0,110.9,30.4],[110.9,30.4,-0.6,30.4],[-0.6,30.4,-0.2,0],[8.4,0.5,8.4,29.9],[93.25,0.5,93.25,29.9]].forEach(([x1, y1, x2, y2]) => {
    const [a, b] = P(x1, y1), [c, e] = P(x2, y2); const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(c - a, e - b), H), muroM);
    m.position.set((a + c) / 2, H / 2, (b + e) / 2); m.rotation.y = -Math.atan2(e - b, c - a); S.add(m); });
  const etqs = []; let etqOn = true;
  const pilM = M(0xeeeeee);
  // Pilares IPN 300 (300 × 125 mm); en H7 y H13 van dobles. Cruces de San Andrés en IPN 120.
  PIL.forEach((x, i) => { const [a, b] = P(x, 15.35), dob = DOBLES.includes(i + 1);
    (dob ? [-0.16, 0.16] : [0]).forEach(dx => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, 0.125), pilM); m.position.set(a + dx, H / 2, b); m.castShadow = true; S.add(m); });
    if (i > 0) { const l = etiqueta("H" + (i + 1), "#8E9C9C"); l.position.set(a, H + 0.6, b); S.add(l); } });
  const cruzM = M(0x6d7a86);
  const barra = (p1, p2) => { const v = new THREE.Vector3().subVectors(p2, p1), m = new THREE.Mesh(new THREE.BoxGeometry(0.12, v.length(), 0.064), cruzM); m.position.copy(p1).addScaledVector(v, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()); S.add(m); };
  CRUCES.forEach(([i, j]) => { const [a] = P(PIL[i - 1], 0), [c] = P(PIL[j - 1], 0), z = P(0, 15.35)[1], y0 = 0.3, y1 = H - 0.4;
    barra(new THREE.Vector3(a, y0, z), new THREE.Vector3(c, y1, z)); barra(new THREE.Vector3(a, y1, z), new THREE.Vector3(c, y0, z)); });
  // Cubierta a dos aguas en cada nave: muros a H, cumbrera a CUMBRE
  const arcoM = new THREE.LineBasicMaterial({ color: 0x8b98a6 });
  [...PIL, 115].forEach(x => [[0.5, 15.35], [15.35, 29.9]].forEach(([y1, y2]) => {
    const xx = Math.min(x, 116 - (y1 + y2) / 2 * 0.17), q = [];
    for (let k = 0; k <= 2; k++) { const u = k / 2; const [a, b] = P(xx, y1 + (y2 - y1) * u); q.push(new THREE.Vector3(a, k === 1 ? CUMBRE : H, b)); }
    S.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(q), arcoM)); }));

  // Rótulos de tamaño fijo en pantalla
  function etiqueta(txt, col, big) {
    const c = document.createElement("canvas"), g = c.getContext("2d"), f = big ? 44 : 32, font = `600 ${f}px "Source Sans 3", Arial, sans-serif`;
    g.font = font; c.width = Math.ceil(g.measureText(txt).width) + 24; c.height = f + 18; g.font = font;
    g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#fff"; g.textBaseline = "middle"; g.fillText(txt, 12, c.height / 2 + 1);
    const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false }));
    sp.userData = { wh: [c.width, c.height], big: !!big }; sp.renderOrder = 10; etqs.push(sp); return sp;
  }
  const escala = () => { const h = v.clientHeight || 600; etqs.forEach(s => { const [w, hh] = s.userData.wh, k = (s.userData.big ? 0.4 : 0.34) / h; s.scale.set(w * k, hh * k, 1); }); };
  const tmp = new THREE.Vector3();
  const verEtq = () => etqs.forEach(s => { s.visible = etqOn && (s.userData.big || cam.position.distanceTo(s.getWorldPosition(tmp)) < 48); });

  const COL_EST = { bad: 0xe62643, warn: 0xe8a33d };
  const objs = [];
  const caja = (g, [x1, x2, y1, y2, h, b0], mat, y0) => { const [a, b] = P(x1, y1), [c, e] = P(x2, y2); const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(c - a), h, Math.abs(e - b)), mat); m.position.set((a + c) / 2, (y0 || b0 || 0) + h / 2, (b + e) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  ELEMENTOS.forEach(el => {
    const m = porCod.get(el.c), est = m ? estadoColor(estadoDe(m, d.act)) : "ok";
    const g = new THREE.Group(), hit = [], aprox = el.f === "a";
    const base = new THREE.Color(COL_EST[est] || GRUPOS[el.g]);
    const mat = M(est === "ok" ? base.clone().multiplyScalar(0.85) : base, aprox ? { transparent: true, opacity: 0.7 } : {});
    let top = 0;
    if (el.p) el.p.forEach(pp => { hit.push(caja(g, pp, el.rack ? M(0xd2552b) : mat)); top = Math.max(top, pp[4] + (pp[5] || 0)); });
    if (el.rack) el.p.forEach(([x1, x2, y1, y2, h]) => [1, 2, 3].forEach(k => caja(g, [x1 + 0.1, x2 - 0.1, y1 + 0.1, y2 - 0.1, 0.5], M(0xcfae7d), h * k / 3.4)));
    if (el.zona) { const [x1, x2, y1, y2] = el.zona; const z = franja(x1, x2, y1, y2, base, 0.3, 0.02); g.add(z); hit.push(z); top = 0.2; }
    if (el.sala) { const [x1, x2, y1, y2, h, b0] = el.sala; const sm = caja(g, [x1, x2, y1, y2, h, b0], M(base, { transparent: true, opacity: 0.4, depthWrite: false })); sm.castShadow = false; hit.push(sm);
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(sm.geometry), new THREE.LineBasicMaterial({ color: base.clone().multiplyScalar(0.6) })); ed.position.copy(sm.position); g.add(ed); top = Math.max(top, h + (b0 || 0)); }
    if (el.cil) { const [x, y, r, h] = el.cil; const [a, b] = P(x, y); const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), M(0xb9c0c7, { metalness: 0.4, roughness: 0.4 })); c.position.set(a, h / 2, b); c.castShadow = true; g.add(c); hit.push(c); top = h; }
    if (el.brazo) { const [x, y1, y2] = el.brazo; const [a, b1] = P(x, y1), [, b2] = P(x, y2); const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, Math.abs(b2 - b1)), M(0xf0a020)); arm.position.set(a, 4.2, (b1 + b2) / 2); arm.castShadow = true; g.add(arm); hit.push(arm); }
    const ctr = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
    const l = etiqueta(el.c, est === "bad" ? "#E62643" : aprox ? "#55606B" : "#131E29", !!el.grande); l.position.set(ctr.x, Math.max(top, 0.3) + 1.2, ctr.z); g.add(l);
    g.userData = { el, m, est, hit, ctr }; S.add(g); objs.push(g);
  });
  const calle = etiqueta("CALLE HERREROS", "#55606B", true); { const [a, b] = P(4, -5); calle.position.set(a, 0.5, b); } S.add(calle);

  const resize = () => { const w = v.clientWidth, h = v.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); escala(); };
  const ro = new ResizeObserver(resize); ro.observe(v);

  const ray = new THREE.Raycaster(), pv = new THREE.Vector2(); let sel = null;
  const marca = (g, on) => g.userData.hit.forEach(x => x.material.emissive && x.material.emissive.setHex(on ? 0x5a1d00 : 0));
  const TXT_EST = { bad: "Avería abierta", warn: "Toca limpieza o preventivo", ok: "En servicio" };
  const elegir = g => {
    if (sel) marca(sel, false); sel = g;
    if (!g) { ficha.hidden = true; return; }
    marca(g, true);
    const { el, m, est } = g.userData;
    const e = m ? estadoDe(m, d.act) : null;
    ficha.innerHTML = m
      ? `<b>${esc(m.nombre)}</b> <span class="code">${esc(m.codigo)}</span><div class="code">${esc(m.tipo || m.categoria || "")}</div>
         <div class="row" style="gap:6px;flex-wrap:wrap;margin:6px 0"><span class="pill ${est === "bad" ? "bad" : est === "warn" ? "warn" : "ok"}">${TXT_EST[est]}</span>${e && e.limT ? `<span class="pill ${e.limT[1]}">${esc(e.limT[0])}</span>` : ""}${e && e.prevT ? `<span class="pill ${e.prevT[1]}">${esc(e.prevT[0])}</span>` : ""}</div>
         <div class="code">${ORIGEN[el.f]}</div><a class="btn sm" style="margin-top:8px;display:inline-flex;align-items:center" href="#/mant/m/${m.id}">Abrir ficha</a>`
      : `<b>${esc(el.n)}</b><div class="code">${esc(el.g)}</div><div class="code">${ORIGEN[el.f]}</div>`;
    ficha.hidden = false;
  };
  let down = null;
  cv.addEventListener("pointerdown", ev => down = [ev.clientX, ev.clientY]);
  cv.addEventListener("pointerup", ev => {
    if (!down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 6) return;
    const r = cv.getBoundingClientRect(); pv.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(pv, cam);
    const hits = ray.intersectObjects(objs.flatMap(o => o.userData.hit));
    const h0 = hits.find(h => !h.object.material.transparent || h.object.material.opacity > 0.5) || hits[0];
    elegir(h0 ? objs.find(o => o.userData.hit.includes(h0.object)) : null);
  });
  const vuela = (p, t) => { cam.position.set(...p); ctl.target.set(...(t || [0, 0, 0])); };
  root.querySelector("#n3d_in").onclick = () => { vuela(ini()); elegir(null); };
  root.querySelector("#n3d_pl").onclick = () => vuela([0, 115, 0.01]);
  const bEt = root.querySelector("#n3d_et"); bEt.onclick = () => { etqOn = !etqOn; bEt.textContent = etqOn ? "Ocultar rótulos" : "Mostrar rótulos"; };
  // Ir a una máquina desde fuera (p. ej. #/mant/nave/MAQ-05)
  const enfoca = cod => { const g = objs.find(o => o.userData.el.c === cod); if (!g) return; const c = g.userData.ctr; elegir(g); vuela([c.x + 9, 13, c.z + 16], [c.x, 0, c.z]); };
  const loop = () => {
    if (!cv.isConnected) { ro.disconnect(); ctl.dispose(); R.dispose(); return; } // se salió de la pantalla
    ctl.update(); verEtq(); R.render(S, cam); requestAnimationFrame(loop);
  };
  resize(); cam.position.set(...ini()); loop();
  return { enfoca };
}
