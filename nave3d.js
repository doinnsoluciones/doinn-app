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
  // Madera (lado norte, contra el muro). mod: modelo sencillo · x, y: centro en planta · r: giro en grados
  { c: "MAQ-01", n: "Centro de mecanizado CNC Biesse Skill 2243 G FT · mesa 2,2 × 4,3 m · huella 7,8 × 6,2 m", g: "Madera", f: "c", mod: "cnc", x: 43.5, y: 26.7 },
  { c: "PUESTO CNC", n: "Puesto del operario de CNC", g: "Madera", f: "a", mod: "puesto", x: 38.6, y: 24.6 },
  { c: "MAQ-18", n: "Polipasto (pluma giratoria)", g: "Madera", f: "c", mod: "pluma", x: 49.4, y: 26.6 },
  { c: "MAQ-17", n: "Succionadora: ventosa de vacío colgada del polipasto", g: "Madera", f: "a", mod: "ventosa", x: 49.4, y: 21.2 },
  { c: "ASPIRACIÓN", n: "Aspiración (filtro de mangas)", g: "Instalaciones", f: "c", mod: "aspiracion", x: 52, y: 29.05 },
  { c: "MAQ-02", n: "Seccionadora SELCO SK3 · línea de corte 3,2 m", g: "Madera", f: "c", mod: "seccionadora", x: 58.6, y: 27.25 },
  { c: "MAQ-03", n: "Escuadradora SCM si400 class (la de pantalla) · carro 3,2 m", g: "Madera", f: "c", mod: "escuadradora", pantalla: 1, x: 72.4, y: 28.2 },
  { c: "MAQ-05", n: "Canteadora CEHISA FLEXY · 2,69 × 0,63 × 1,38 m", g: "Madera", f: "c", mod: "canteadora", x: 80, y: 28.4 },
  { c: "MAQ-04", n: "Tupí KENBILL", g: "Madera", f: "c", mod: "tupi", x: 85, y: 28 },
  { c: "MAQ-06", n: "Escuadradora SCM Si400e · carro 3,2 m", g: "Madera", f: "c", mod: "escuadradora", x: 87.7, y: 24.6, r: 90 },
  { c: "MAQ-14", n: "Compresor BOGE C20 LDR-500 (con depósito de 500 l y secador), en su sala", g: "Instalaciones", f: "c", mod: "compresor", x: 91.5, y: 28.3, sala: [89.9,93.2,23.4,29.8,3] },
  // Metal
  { c: "CERRAJERÍA", n: "Cerrajería", g: "Metal", f: "c", zona: [25.7,36.8,1.8,7.7], grande: 1 },
  { c: "MAQ-07", n: "Soldadura MIG Hugong PMIG 200 (0,49 × 0,19 × 0,34 m) en su carro", g: "Metal", f: "a", mod: "soldadura", x: 27.3, y: 2.9 },
  { c: "MAQ-08", n: "Soldadura Derby 285", g: "Metal", f: "a", mod: "soldadura", grande2: 1, x: 28.6, y: 2.9 },
  { c: "MAQ-11", n: "Sierra de cinta para metal", g: "Metal", f: "a", mod: "cinta", x: 31.3, y: 2.9 },
  { c: "MAQ-09", n: "Curvadora PK-35", g: "Metal", f: "a", mod: "curvadora", x: 33.8, y: 6.1 },
  { c: "MAQ-10", n: "Taladro de columna", g: "Metal", f: "a", mod: "taladro", x: 35.8, y: 6.9 },
  { c: "BANCO METAL", n: "Mesa de trabajo de cerrajería", g: "Metal", f: "a", mod: "banco", x: 28.6, y: 6.2, L: 3, D: 1.5 },
  // Bancos de carpintería
  { c: "BANCOS", n: "Bancos de trabajo de carpintería (6)", g: "Bancos de carpintería", f: "c", grande: 1, mod: "bancos", x: 47.1, y: 4.75 },
  { c: "MAQ-12", n: "Ingletadora Festool KS 60 E (lateral de los bancos)", g: "Bancos de carpintería", f: "a", mod: "ingletadora", x: 44.3, y: 7.6 },
  { c: "MAQ-13", n: "Ingletadora Makita LS0816F (lateral de los bancos)", g: "Bancos de carpintería", f: "a", mod: "ingletadora", x: 50.9, y: 7.6 },
  // Pintura y oficinas
  { c: "OFICINA TALLER", n: "Oficina de taller", g: "Oficinas", f: "c", sala: [57.6,61.15,1.8,7.7,3] },
  { c: "ALM. PINTURAS", n: "Almacén de pinturas", g: "Pintura y secado", f: "c", sala: [61.15,64.4,1.8,7.7,3] },
  { c: "MAQ-16", n: "Cabina de pintura", g: "Pintura y secado", f: "c", mod: "cabina", sala: [64.4,74.5,1.8,7.7,3.4] },
  { c: "CABINA SECADO", n: "Cabina de secado", g: "Pintura y secado", f: "c", mod: "secado", sala: [82,93.2,0.6,7.7,3.4] },
  // Almacén y oficinas
  { c: "ALMACÉN", n: "Almacén (tras el tabique de H15)", g: "Almacén y logística", f: "c", zona: [93.5,114.5,0.6,29.8], grande: 1 },
  { c: "MAQ-15", n: "Carretilla Jungheinrich EFG 425k · 2.400 kg", g: "Almacén y logística", f: "a", mod: "carretilla", x: 97, y: 9.6, r: 90 },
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
  // ---- Modelos sencillos de máquina, en metros. Coordenadas locales: u a lo largo (x de planta), v hacia el muro (y de planta), h arriba; origen en el centro.
  const MAT = { gris: M(0xa7aeb3), osc: M(0x4a5258), blanco: M(0xeeeeea), verde: M(0x4caf50), rojo: M(0xc8102e), azul: M(0x2f7fc1), naranja: M(0xf0a020), amarillo: M(0xf2c200), madera: M(0xc8a06a), negro: M(0x222222), crema: M(0xe8e4d8), mesa: M(0xd9d4c7) };
  const bx = (g, mat, u, v, h, L, D, Hh) => { const m = new THREE.Mesh(new THREE.BoxGeometry(L, Hh, D), mat); m.position.set(u, h + Hh / 2, -v); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const cy = (g, mat, u, v, h, r, Hh, eje) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Hh, 20), mat); if (eje === "u") { m.rotation.z = Math.PI / 2; m.position.set(u, h, -v); } else if (eje === "v") { m.rotation.x = Math.PI / 2; m.position.set(u, h, -v); } else m.position.set(u, h + Hh / 2, -v); m.castShadow = true; g.add(m); return m; };
  const patas = (g, u, v, L, D, Hh, mat) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => bx(g, mat || MAT.osc, u + a * (L / 2 - 0.05), v + b * (D / 2 - 0.05), 0, 0.06, 0.06, Hh));
  const mesa = (g, u, v, L, D, Hh, top) => { bx(g, top || MAT.madera, u, v, Hh - 0.05, L, D, 0.05); patas(g, u, v, L, D, Hh - 0.05); };
  const MOD = {
    cnc: g => { // Biesse Skill 2243 G FT: bancada, mesa 4,3 × 2,2, pórtico y armario
      bx(g, MAT.osc, 0, 0.6, 0, 5.4, 2.6, 0.55); bx(g, MAT.mesa, 0, 0.6, 0.55, 4.3, 2.2, 0.3);
      [-1, 1].forEach(k => bx(g, MAT.verde, 0.4, 0.6 + k * 1.45, 0.55, 0.5, 0.3, 1.7));
      bx(g, MAT.verde, 0.4, 0.6, 2.05, 0.6, 3.2, 0.45); bx(g, MAT.gris, 0.4, 0.3, 1.2, 0.5, 0.6, 0.9); bx(g, MAT.osc, 0.15, 0.3, 1.0, 0.3, 0.3, 0.3);
      bx(g, MAT.gris, 3.4, 2.6, 0, 0.8, 0.6, 2.0); bx(g, MAT.blanco, 3.4, 2.25, 1.4, 0.5, 0.12, 0.45);
      const cerco = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(7.8, 0.02, 6.2)), new THREE.LineBasicMaterial({ color: 0xe0b000 })); cerco.position.set(0, 0.03, 0); g.add(cerco); },
    puesto: g => { mesa(g, 0, 0, 1.4, 0.7, 0.9, MAT.blanco); bx(g, MAT.negro, 0, 0.2, 0.9, 0.55, 0.05, 0.38); bx(g, MAT.osc, 0.5, 0, 0, 0.25, 0.5, 0.5); },
    pluma: g => { cy(g, MAT.verde, 0, 0, 0, 0.15, 4.6); const arm = bx(g, MAT.naranja, 0, -3.4, 4.25, 0.25, 7, 0.3); bx(g, MAT.osc, 0, -5.4, 3.95, 0.3, 0.4, 0.3); },
    ventosa: g => { cy(g, MAT.rojo, 0, 0, 2.6, 0.05, 1.3); bx(g, MAT.osc, 0, 0, 2.45, 1.2, 0.6, 0.15); bx(g, MAT.negro, 0, 0, 2.38, 1.1, 0.5, 0.07); },
    aspiracion: g => { bx(g, MAT.gris, 0, 0, 0.9, 3.8, 1.4, 3.6); bx(g, MAT.madera, 0, -0.1, 0, 3.6, 1.2, 0.9); cy(g, MAT.azul, -2.2, -0.2, 3.2, 0.45, 0.5, "u"); cy(g, MAT.gris, 1.2, 0, 4.5, 0.3, 2.4); },
    seccionadora: g => { // Selco SK3: mesa trasera de carga, viga de corte y mesas de aire delante
      bx(g, MAT.mesa, 0, 1.4, 0, 4.4, 2.4, 0.9);
      bx(g, MAT.gris, 0, -0.2, 0, 5.4, 0.9, 1.05); bx(g, MAT.gris, 0, -0.2, 1.05, 5.4, 0.5, 0.45); bx(g, MAT.verde, -2.95, -0.2, 0, 0.6, 1.0, 1.9); bx(g, MAT.blanco, -2.95, -0.75, 1.2, 0.45, 0.06, 0.35);
      [-1.8, -0.6, 0.6, 1.8].forEach(u => { bx(g, MAT.gris, u, -1.6, 0.86, 0.9, 1.9, 0.06); bx(g, MAT.osc, u, -1.6, 0, 0.35, 0.35, 0.86); }); },
    escuadradora: (g, el) => { // SCM SI 400: cuerpo, carro de 3,2 m, brazo escuadrador, mesa derecha, protector y pantalla
      bx(g, MAT.crema, 0, 0, 0, 1.2, 1.0, 0.86); bx(g, MAT.rojo, 0, -0.51, 0.55, 1.2, 0.02, 0.06);
      bx(g, MAT.gris, -0.9, -0.2, 0.82, 3.2, 0.4, 0.08); bx(g, MAT.gris, -1.8, -1.0, 0.86, 0.12, 1.5, 0.08); bx(g, MAT.osc, -1.8, -1.75, 0, 0.08, 0.08, 0.86);
      bx(g, MAT.gris, 1.1, 0.1, 0.82, 1.0, 0.8, 0.06); cy(g, MAT.gris, 0.2, 0.4, 0.88, 0.04, 1.2); bx(g, MAT.crema, 0.2, 0.0, 1.95, 0.35, 0.5, 0.18);
      if (el.pantalla) { cy(g, MAT.osc, 0.9, 0.5, 0.9, 0.03, 0.9); bx(g, MAT.negro, 0.9, 0.35, 1.75, 0.5, 0.06, 0.35); } },
    canteadora: g => { bx(g, MAT.blanco, 0, 0, 0, 2.69, 0.63, 1.0); bx(g, MAT.blanco, 0.2, 0.05, 1.0, 2.2, 0.5, 0.38); bx(g, MAT.rojo, 0, -0.32, 0.88, 2.69, 0.02, 0.05); cy(g, MAT.osc, -1.15, 0.1, 1.05, 0.3, 0.05); bx(g, MAT.gris, -1.65, -0.15, 0.85, 0.6, 0.4, 0.05); },
    tupi: g => { bx(g, MAT.crema, 0, 0, 0, 0.8, 0.7, 0.85); bx(g, MAT.gris, 0, 0, 0.85, 1.0, 0.85, 0.05); bx(g, MAT.osc, 0, 0.15, 0.9, 0.7, 0.18, 0.18); mesa(g, -1.25, 0, 1.5, 0.85, 0.9); },
    compresor: g => { cy(g, MAT.azul, -0.2, 0, 0.45, 0.4, 1.8, "u"); [-0.8, 0.4].forEach(u => bx(g, MAT.osc, u, 0, 0, 0.1, 0.6, 0.1)); bx(g, MAT.azul, -0.2, 0, 0.85, 1.0, 0.7, 0.9); bx(g, MAT.gris, 0.95, 0, 0, 0.5, 0.6, 1.1); },
    soldadura: (g, el) => { const k = el.grande2 ? 1.4 : 1; mesa(g, 0, 0, 0.6, 0.45, 0.7, MAT.osc); bx(g, el.grande2 ? MAT.rojo : MAT.azul, 0, 0, 0.7, 0.49 * k, 0.19 * k + 0.1, 0.34 * k); cy(g, MAT.verde, 0.2, 0.15, 0, 0.1, 1.2); },
    cinta: g => { bx(g, MAT.azul, 0, 0, 0, 1.2, 0.5, 0.6); bx(g, MAT.azul, 0.1, 0, 0.75, 1.3, 0.2, 0.35); bx(g, MAT.gris, -0.5, -0.15, 0.6, 0.25, 0.25, 0.15); bx(g, MAT.gris, -1.2, 0, 0.6, 1.0, 0.15, 0.05); },
    curvadora: g => { bx(g, MAT.azul, 0, 0, 0, 0.6, 0.6, 1.0); [-0.18, 0.18].forEach(u => cy(g, MAT.gris, u, -0.1, 1.0, 0.12, 0.06)); cy(g, MAT.gris, 0, -0.25, 1.15, 0.12, 0.06); },
    taladro: g => { bx(g, MAT.gris, 0, 0, 0, 0.5, 0.4, 0.08); cy(g, MAT.gris, 0, 0.12, 0.08, 0.05, 1.6); bx(g, MAT.gris, 0, -0.05, 0.75, 0.35, 0.35, 0.04); bx(g, MAT.osc, 0, 0.02, 1.35, 0.3, 0.55, 0.35); },
    banco: (g, el) => mesa(g, 0, 0, el.L || 2.2, el.D || 1, 0.9, MAT.gris),
    bancos: g => [-8.1, -4.86, -1.62, 1.62, 4.86, 8.1].forEach(u => { mesa(g, u, 0, 1.6, 3.2, 0.9); bx(g, MAT.madera, u, 0, 0.2, 1.4, 3.0, 0.03); }),
    ingletadora: g => { mesa(g, 0, 0, 0.7, 0.6, 0.85, MAT.osc); bx(g, MAT.verde, 0, 0, 0.85, 0.45, 0.45, 0.12); bx(g, MAT.gris, 0, 0.12, 0.97, 0.12, 0.2, 0.35); },
    carretilla: g => { // Jungheinrich EFG 425k: chasis, contrapeso, tejadillo, mástil y horquillas
      bx(g, MAT.amarillo, 0.15, 0, 0.15, 1.9, 1.05, 0.95); bx(g, MAT.osc, 0.95, 0, 0.15, 0.35, 1.05, 0.75);
      [[-0.6, -0.45], [-0.6, 0.45], [0.75, -0.45], [0.75, 0.45]].forEach(([u, v]) => cy(g, MAT.negro, u, v, 0.25, 0.25, 0.22, "v"));
      [[-0.55, -0.48], [-0.55, 0.48], [0.6, -0.48], [0.6, 0.48]].forEach(([u, v]) => bx(g, MAT.osc, u, v, 1.1, 0.05, 0.05, 1.0)); bx(g, MAT.osc, 0.02, 0, 2.1, 1.25, 1.05, 0.05);
      [-0.3, 0.3].forEach(v => bx(g, MAT.osc, -0.95, v, 0, 0.1, 0.1, 2.2)); [-0.3, 0.3].forEach(v => bx(g, MAT.gris, -1.65, v, 0.05, 1.2, 0.12, 0.05)); }
  };
  // Detalles dentro de recintos (en coordenadas de planta)
  const extraSala = (g, el) => {
    if (el.mod === "cabina") { const [x1, x2, y1, y2, h] = el.sala; caja(g, [x1 + 0.3, x2 - 0.3, y1 + 0.3, y2 - 0.3, 0.9], MAT.gris, h); [0, 1, 2].forEach(k => caja(g, [x1 + 1 + k * 3, x1 + 3.6 + k * 3, y2 - 0.05, y2 + 0.02, 2.6], MAT.negro)); }
    if (el.mod === "secado") { const [x1, , y1] = el.sala; for (let i = 0; i < 6; i++) caja(g, [x1 + 1 + i * 1.6, x1 + 2.2 + i * 1.6, y1 + 1, y1 + 1.6, 1.8], M(0x3c3c3c)); }
  };
  ELEMENTOS.forEach(el => {
    const m = porCod.get(el.c), est = m ? estadoColor(estadoDe(m, d.act)) : "ok";
    const g = new THREE.Group(), aprox = el.f === "a";
    const base = new THREE.Color(GRUPOS[el.g]);
    let top = 0;
    if (el.mod && MOD[el.mod]) {
      const q = new THREE.Group(); MOD[el.mod](q, el); const [a, b] = P(el.x, el.y); q.position.set(a, 0, b); q.rotation.y = (el.r || 0) * Math.PI / 180; g.add(q);
    }
    if (el.zona) { const [x1, x2, y1, y2] = el.zona; g.add(franja(x1, x2, y1, y2, base, 0.3, 0.02)); }
    if (el.sala) { const [x1, x2, y1, y2, h, b0] = el.sala; const sm = caja(g, [x1, x2, y1, y2, h, b0], M(base, { transparent: true, opacity: el.mod === "compresor" ? 0.18 : 0.38, depthWrite: false })); sm.castShadow = false;
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(sm.geometry), new THREE.LineBasicMaterial({ color: base.clone().multiplyScalar(0.6) })); ed.position.copy(sm.position); g.add(ed); extraSala(g, el); }
    const bb = new THREE.Box3().setFromObject(g), ctr = bb.getCenter(new THREE.Vector3()); top = el.zona ? 0.2 : bb.max.y;
    // Estado: placa de color en el suelo bajo la máquina
    if (est !== "ok") { const sz = bb.getSize(new THREE.Vector3()); const pl = new THREE.Mesh(new THREE.PlaneGeometry(sz.x + 0.8, sz.z + 0.8), M(COL_EST[est], { transparent: true, opacity: 0.6 })); pl.rotation.x = -Math.PI / 2; pl.position.set(ctr.x, 0.025, ctr.z); g.add(pl); }
    const hit = []; g.traverse(o => { if (o.isMesh) { if (o.material.emissive) o.material = o.material.clone(); hit.push(o); } });
    const l = etiqueta(el.c, est === "bad" ? "#E62643" : est === "warn" ? "#B87A12" : aprox ? "#55606B" : "#131E29", !!el.grande); l.position.set(ctr.x, Math.max(top, 0.3) + 0.9, ctr.z); g.add(l);
    g.userData = { el, m, est, hit, ctr }; S.add(g); objs.push(g);
  });
  const calle = etiqueta("CALLE HERREROS", "#55606B", true); { const [a, b] = P(4, -5); calle.position.set(a, 0.5, b); } S.add(calle);

  const resize = () => { const w = v.clientWidth, h = v.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); escala(); };
  const ro = new ResizeObserver(resize); ro.observe(v);

  const ray = new THREE.Raycaster(), pv = new THREE.Vector2(); let sel = null;
  const marca = (g, on) => g.userData.hit.forEach(x => x.material.emissive && x.material.emissive.setHex(on ? 0x2a1400 : 0));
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
