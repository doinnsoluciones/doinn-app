// Mantenimiento › Nave: vista 3D de la nave de Getafe (calle Herreros) con las máquinas en su sitio.
// Contorno y pilares del plano NAVE_GETAFE_CALLE_HERREROS.dwg (metros, origen en la esquina de la calle Herreros).
// Distribución actual según el croquis de Rafa (21/12/2026): pilares H1-H18 como referencia. Alturas: muros 7,88 m,
// cumbrera 9,33 m, naves de 14,5 m. Lo que no sale ni en el plano ni en el croquis va marcado como aproximado (f: "a").
// Las máquinas se enlazan con la tabla maquinas por su código (MAQ-NN): color según su estado y botón a su ficha.
// three.js r170 en módulos ES (jsDelivr +esm: todos los complementos importan la misma copia de three).
// Acabado realista: entorno de estudio para reflejos del metal, sombras suaves y oclusión ambiental (GTAO).
const T3 = "https://cdn.jsdelivr.net/npm/three@0.170.0/";
const add = p => import(T3 + "examples/jsm/" + p + ".js/+esm");
async function cargaThree() {
  const [THREE, oc, ec, rp, gt, op, re] = await Promise.all([import(T3 + "+esm"), add("controls/OrbitControls"), add("postprocessing/EffectComposer"),
    add("postprocessing/RenderPass"), add("postprocessing/GTAOPass"), add("postprocessing/OutputPass"), add("environments/RoomEnvironment")]);
  return { THREE, OrbitControls: oc.OrbitControls, EffectComposer: ec.EffectComposer, RenderPass: rp.RenderPass, GTAOPass: gt.GTAOPass, OutputPass: op.OutputPass, RoomEnvironment: re.RoomEnvironment };
}

const H = 7.88, CUMBRE = 9.33; // croquis de Rafa: altura a muros/pilares y a cumbrera (pórticos IPN 300)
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
  { c: "PUESTO CNC", n: "Puesto del operario de CNC", g: "Madera", f: "a", mod: "puesto", x: 38.6, y: 24.6, r: -90 },
  { c: "MAQ-18", n: "Polipasto (pluma giratoria)", g: "Madera", f: "c", mod: "pluma", x: 49.4, y: 26.6 },
  { c: "MAQ-17", n: "Succionadora: ventosa de vacío colgada del polipasto", g: "Madera", f: "a", mod: "ventosa", x: 49.4, y: 23.3 },
  { c: "ASPIRACIÓN", n: "Aspiración (filtro de mangas)", g: "Instalaciones", f: "c", mod: "aspiracion", x: 52, y: 29.05 },
  { c: "MAQ-02", n: "Seccionadora SELCO SK3 · línea de corte 3,2 m", g: "Madera", f: "c", mod: "seccionadora", x: 58.6, y: 27.25 },
  { c: "BANCO SELCO", n: "Banco de trabajo entre la seccionadora y la escuadradora", g: "Bancos de carpintería", f: "c", mod: "bancoMadera", x: 65.6, y: 26.6 },
  { c: "MAQ-03", n: "Escuadradora SCM si400 class (la de pantalla) · carro 3,2 m", g: "Madera", f: "c", mod: "escuadradora", pantalla: 1, x: 72.4, y: 28.2 },
  { c: "MAQ-05", n: "Canteadora CEHISA FLEXY · 2,69 × 0,63 × 1,38 m", g: "Madera", f: "c", mod: "canteadora", x: 80, y: 28.4 },
  { c: "MAQ-04", n: "Tupí KENBILL", g: "Madera", f: "c", mod: "tupi", x: 85, y: 28 },
  { c: "MAQ-06", n: "Escuadradora SCM Si400e · carro 3,2 m", g: "Madera", f: "c", mod: "escuadradora", x: 87.7, y: 24.6, r: 90 },
  { c: "MAQ-14", n: "Compresor BOGE C20 LDR-500 (con depósito de 500 l y secador), en su sala", g: "Instalaciones", f: "c", mod: "compresor", x: 91.5, y: 28.3, sala: [89.9,93.2,23.4,29.8,3] },
  // Metal
  { c: "CERRAJERÍA", n: "Cerrajería", g: "Metal", f: "c", zona: [25.7,36.8,1.8,7.7], grande: 1 },
  { c: "PERFILES", n: "Estantería de perfiles de metal", g: "Metal", f: "a", mod: "cantilever", carga: "perfiles", x: 29.5, y: 2.45, L: 7, D: 0.9, H: 1.8, col: 0x7d8b99 },
  { c: "CAJAS METAL", n: "Cajas palet de recortes y piezas", g: "Metal", f: "a", mod: "cajas", x: 28.6, y: 3.75, n2: 4 },
  { c: "MAQ-11", n: "Sierra de cinta para metal", g: "Metal", f: "a", mod: "cinta", x: 32.6, y: 3.4 },
  { c: "SOLDADURA", n: "Zona de soldadura con cortinas", g: "Metal", f: "a", mod: "cortinas", x: 35, y: 3.4 },
  { c: "MAQ-07", n: "Soldadura MIG Hugong PMIG 200 (0,49 × 0,19 × 0,34 m) en su carro", g: "Metal", f: "a", mod: "soldadura", x: 34.6, y: 3.1 },
  { c: "MAQ-08", n: "Soldadura Derby 285", g: "Metal", f: "a", mod: "soldadura", grande2: 1, x: 35.6, y: 3.9 },
  { c: "BANCO METAL", n: "Mesas de trabajo de cerrajería", g: "Metal", f: "a", mod: "mesasMetal", x: 30.4, y: 6.1 },
  { c: "MAQ-09", n: "Curvadora PK-35", g: "Metal", f: "a", mod: "curvadora", x: 34.6, y: 6.9 },
  { c: "MAQ-10", n: "Taladro de columna", g: "Metal", f: "a", mod: "taladro", x: 35.9, y: 7.2 },
  { c: "CAJONERA", n: "Cajoneras y panel de herramientas", g: "Metal", f: "a", mod: "cajonera", x: 36.45, y: 5.2, r: 90 },
  { c: "BASTIDORES", n: "Estantería alta de bastidores", g: "Metal", f: "a", mod: "rack", x: 26.45, y: 6.3, L: 1.1, D: 2.6, H: 4.5, niveles: 3, col: 0xd2552b, r: 0 },
  // Bancos de carpintería
  { c: "BANCOS", n: "Bancos de trabajo de carpintería (6)", g: "Bancos de carpintería", f: "c", grande: 1, mod: "bancos", x: 47.1, y: 4.75 },
  { c: "MAQ-12", n: "Ingletadora Festool KS 60 E en su banco largo (lateral de los bancos)", g: "Bancos de carpintería", f: "a", mod: "ingletadora", x: 43.5, y: 7.75 },
  { c: "MAQ-13", n: "Ingletadora Makita LS0816F en su banco largo (lateral de los bancos)", g: "Bancos de carpintería", f: "a", mod: "ingletadora", x: 51.5, y: 7.75 },
  // Pintura y oficinas
  { c: "OFICINA TALLER", n: "Oficina de taller", g: "Oficinas", f: "c", sala: [57.6,61.15,1.8,7.7,3] },
  { c: "ALM. PINTURAS", n: "Almacén de pinturas", g: "Pintura y secado", f: "c", sala: [61.15,64.4,1.8,7.7,3] },
  { c: "MAQ-16", n: "Cabina de pintura", g: "Pintura y secado", f: "c", mod: "cabina", sala: [64.4,74.5,1.8,7.7,3.4] },
  { c: "CABINA SECADO", n: "Cabina de secado", g: "Pintura y secado", f: "c", mod: "secado", sala: [82,93.2,0.6,7.7,3.4] },
  // Almacén y oficinas
  { c: "ALMACÉN", n: "Almacén (tras el tabique de H15)", g: "Almacén y logística", f: "c", zona: [93.5,114.5,0.6,29.8], grande: 1 },
  { c: "MAQ-15", n: "Carretilla Jungheinrich EFG 425k · 2.400 kg", g: "Almacén y logística", f: "a", mod: "carretilla", x: 96.8, y: 8.6, r: 90 },
  { c: "RACKS ALMACÉN", n: "Estanterías de palés del almacén", g: "Almacén y logística", f: "a", mod: "racks", x: 102, y: 29.05, lista: [[102,29.05,16,1.1,5.4,4],[103.5,1.3,19,1.1,5.4,4]] },
  // Estanterías del almacén según el croquis de Rafa (22/12): una transversal en cada nave hacia H17 y una longitudinal junto al eje hasta el fondo; medidas aproximadas
  { c: "RACKS CENTRALES", n: "Estanterías de palés: una transversal en cada nave y una longitudinal junto al eje", g: "Almacén y logística", f: "a", mod: "racks", x: 105, y: 24, lista: [[105,24,7.6,1.1,5.4,4,90],[105,10.4,7.6,1.1,5.4,4,90],[108.9,16,5.8,1.1,5.4,4,0]] },
  { c: "RACK FONDO", n: "Estanterías de palés en el muro del fondo del almacén", g: "Almacén y logística", f: "a", mod: "rack", x: 113, y: 15.2, L: 26, D: 1.1, H: 5.4, niveles: 4, r: 99.7 },
  // Delante, junto a la entrada (plano antiguo y fotos)
  { c: "ESTANTERÍAS", n: "Estanterías de palés junto al muro norte", g: "Almacén y logística", f: "p", mod: "rack", x: 19.7, y: 28.25, L: 17, D: 1.1, H: 4.5, niveles: 3, col: 0xd2552b },
  { c: "TABLEROS", n: "Estantería de tableros (cantilever)", g: "Almacén y logística", f: "a", mod: "cantilever", carga: "tableros", x: 33, y: 28.6, L: 7, D: 1.6, H: 3.4, col: 0x2f5fa8 },
  { c: "PILAS TABLEROS", n: "Pilas de tableros", g: "Almacén y logística", f: "a", mod: "tableros", x: 31, y: 23.4 },
  { c: "STOCK SELCO", n: "Stock de tableros junto a la seccionadora", g: "Almacén y logística", f: "a", mod: "tableros", x: 53.8, y: 23.4 },
  { c: "STOCK CENTRAL", n: "Stock de tableros y material junto al pasillo central", g: "Almacén y logística", f: "a", mod: "stock", x: 70.6, y: 13.5 },
  { c: "TUBOS Y EMBALAJE", n: "Tubos de cartón y material de embalaje", g: "Almacén y logística", f: "a", mod: "tubos", x: 11.5, y: 27.1 },
  { c: "CONTENEDOR", n: "Contenedor (plano: 30 m²)", g: "Almacén y logística", f: "p", mod: "contenedor", x: 17.9, y: 17.5 },
  { c: "CONTENEDOR RESIDUOS", n: "Contenedor de residuos junto a la entrada", g: "Almacén y logística", f: "a", mod: "residuos", x: 11.2, y: 18.3 },
  { c: "PT-1", n: "Producto terminado 1", g: "Almacén y logística", f: "p", mod: "pt", x: 21.3, y: 4.75, L: 7.4, D: 4.5, sem: 1 },
  { c: "PT-2", n: "Producto terminado 2", g: "Almacén y logística", f: "p", mod: "pt", x: 13.7, y: 4.65, L: 6.4, D: 4.5, sem: 2 },
  { c: "PT-3", n: "Producto terminado (junto al eje)", g: "Almacén y logística", f: "a", mod: "pt", x: 18, y: 13.4, L: 8, D: 2.6, sem: 3 },
  { c: "OFICINAS", n: "Oficinas en planta superior, acceso abajo", g: "Oficinas", f: "c", grande: 1, sala: [0.2,8.2,0.6,29.8,3,3.2] }
];
// Propuesta de flujos de trabajo y zonas de estocaje (21/12/2026, pendiente de validar con Rafa).
// Zonas: rectángulos en planta [x1, x2, y1, y2]. Flujos: tramos (polilíneas en planta) por los pasillos; carriles del pasillo central en y 9,3-11.
export const ZONAS = [
  { c: "Z1", n: "RECEPCIÓN", r: [[21, 27, 22.2, 27.5]], d: "Material recién descargado del camión, pendiente de revisar y ubicar." },
  { c: "Z2", n: "STOCK TABLERO", r: [[27, 37.5, 22.2, 29.8]], d: "Tablero en cantilever y en pilas, entre la entrada y la CNC." },
  { c: "Z3", n: "STOCK METAL", r: [[25.7, 33.5, 1.8, 3.2]], d: "Perfiles y chapa en la estantería de la calderería." },
  { c: "Z4", n: "PIEZAS CORTADAS", r: [[62, 70, 22.2, 24.9]], d: "Piezas cortadas, mecanizadas y canteadas que esperan montaje." },
  { c: "Z5", n: "PENDIENTE DE PINTURA", r: [[63.2, 80, 12, 15]], d: "Muebles montados y piezas de calderería listas para pintar." },
  { c: "Z6", n: "SECADO", r: [[82, 93.2, 0.6, 7.7]], d: "Piezas pintadas secando en la cabina de secado." },
  { c: "Z7", n: "PRODUCTO TERMINADO", r: [[10.4, 25, 2.4, 7], [14, 22, 12.1, 14.7]], d: "Palés embalados esperando camión, junto a la entrada." },
  { c: "Z8", n: "ALMACÉN", r: [[93.5, 114.5, 0.6, 29.8]], d: "Inventario reutilizable: bastidores, mesas, tarimas, barandillas, etc." }
];
// Camiones: entran por la puerta izquierda de la fachada (vista desde la calle), en la nave norte (Rafa, 21/12). Posición exacta aproximada.
export const PUERTA = { y1: 20.5, y2: 25.5 };
export const FLUJOS = [
  { n: "Recepción y stock", col: 0x5f6b78, t: [[[0.5, 23], [22, 23]], [[25, 25.8], [29.5, 25.8]], [[23, 22.2], [23, 20.6], [30, 20.6], [30, 10.4], [28, 10.4], [28, 3.4]]] },
  { n: "Corte y mecanizado", col: 0xe8781e, t: [[[33, 22.4], [33, 20.6], [50, 20.6], [50, 23.6], [58.6, 23.6], [58.6, 25]], [[50, 20.6], [43.5, 20.6], [43.5, 23.5]], [[58.6, 24.6], [58.6, 21.8], [72.4, 21.8], [72.4, 26.6]], [[72.4, 21.8], [80, 21.8], [80, 27.6]], [[80, 21.8], [84, 21.8], [84, 20.2], [66, 20.2], [66, 22.2]]] },
  { n: "Carpintería", col: 0x3c9a3c, t: [[[62.2, 23.5], [60.15, 23.5], [60.15, 9.3], [47, 9.3], [47, 6.5]], [[50.5, 6.5], [50.5, 9.3], [64.5, 9.3], [64.5, 11.9]]] },
  { n: "Calderería", col: 0x17a2b8, t: [[[29.5, 3.4], [32.6, 4.4], [34.6, 6.2], [35.2, 4.6], [37.2, 4.6], [37.2, 9.9], [66, 9.9], [66, 11.9]]] },
  { n: "Pintura y secado", col: 0x8a5cc2, t: [[[69, 12], [69, 7.9]], [[73, 7.9], [73, 10.4], [86, 10.4], [86, 7.9]]] },
  { n: "Expedición y carga", col: 0xd6332b, t: [[[89, 7.9], [89, 11.1], [18, 11.1], [18, 7.2]], [[13, 7.2], [13, 12], [9, 12], [9, 24.2], [0.5, 24.2]]] },
  { n: "Inventario reutilizable", col: 0x9c6b30, t: [[[95, 21.6], [13.6, 21.6], [13.6, 25], [0.5, 25]], [[0.5, 21], [8.8, 21], [8.8, 19.6], [95, 19.6]]] }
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
      <button type="button" class="btn sm" id="n3d_tr">Recorrido</button><button type="button" class="btn sm" id="n3d_vf">Visita de flujos</button><button type="button" class="btn ghost sm" id="n3d_fl">Flujos</button><button type="button" class="btn ghost sm" id="n3d_pl">Planta</button><button type="button" class="btn ghost sm" id="n3d_cu">Ocultar cubierta</button><button type="button" class="btn ghost sm" id="n3d_et">Ocultar rótulos</button><button type="button" class="btn ghost sm" id="n3d_in">Vista inicial</button>
    </div>
    <p class="code n3d-nota">Nave de Getafe (116 × 30 m) según el plano y el croquis de Rafa. Toca una máquina para ver su estado y abrir su ficha.</p>
  </div>`;
}

// ctx: { esc }, d: datos de Mantenimiento, estadoDe: función de mantenimiento.js
export async function montaNave(root, ctx, d, estadoDe) {
  const { esc } = ctx;
  const v = root.querySelector("#n3d_v"), cv = root.querySelector("#n3d_c"), aviso = root.querySelector("#n3d_l"), ficha = root.querySelector("#n3d_f");
  let THREE, OrbitControls, K;
  try { K = await cargaThree(); THREE = K.THREE; OrbitControls = K.OrbitControls; }
  catch (e) { aviso.textContent = "No se pudo cargar el visor 3D. Comprueba la conexión y vuelve a entrar."; return; }
  aviso.remove();
  const porCod = new Map(d.maq.map(m => [String(m.codigo || "").toUpperCase(), m]));
  const CX = 58, CY = 15.2, P = (x, y) => [x - CX, CY - y];
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 1.5)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; // el sol no se mueve: las sombras se calculan una vez
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.9;
  const S = new THREE.Scene(); S.background = new THREE.Color(0xe9eded);
  { const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new K.RoomEnvironment(), 0.04).texture; S.environmentIntensity = 0.3; pm.dispose(); }
  let sucio = true; const pinta = () => { sucio = true; }; // se dibuja solo cuando algo cambia
  const cam = new THREE.PerspectiveCamera(38, 1, 0.5, 600);
  const INI0 = [40, 70, 85];
  const ini = () => { const k = Math.max(1, 1.3 / (cam.aspect || 1)); return INI0.map(x => x * k); };
  cam.position.set(...INI0);
  const ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI / 2.05; ctl.minDistance = 6; ctl.maxDistance = 220;
  S.add(new THREE.HemisphereLight(0xffffff, 0x8a97a5, 0.9));
  const sol = new THREE.DirectionalLight(0xfff4e6, 1.9);
  sol.position.set(30, 60, 25); sol.castShadow = true; sol.shadow.mapSize.set(4096, 4096); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.03;
  Object.assign(sol.shadow.camera, { left: -65, right: 65, top: 25, bottom: -25, far: 200 }); S.add(sol);
  const hormigon = () => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), im = g.createImageData(256, 256);
    for (let i = 0; i < im.data.length; i += 4) { const n = 158 + (Math.random() * 18 | 0) + (Math.random() < 0.01 ? -22 : 0); im.data[i] = n; im.data[i + 1] = n + 2; im.data[i + 2] = n + 4; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.25, 0.25); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const M = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7 }, o || {}));

  const shp = new THREE.Shape([[-0.2,0],[116.1,0],[110.9,30.4],[-0.6,30.4]].map(([x, y]) => new THREE.Vector2(x - CX, y - CY)));
  const suelo = new THREE.Mesh(new THREE.ShapeGeometry(shp), M(0xb4b8bb, { map: hormigon(), roughness: 0.85 })); // hormigón gris
  suelo.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; S.add(suelo);
  const franja = (x1, x2, y1, y2, col, op, yy) => { const [a, b] = P(x1, y1), [c, e] = P(x2, y2); const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(c - a), Math.abs(e - b)), M(col, { transparent: true, opacity: op })); m.rotation.x = -Math.PI / 2; m.position.set((a + c) / 2, yy || 0.015, (b + e) / 2); m.receiveShadow = true; return m; };
  // Pasillos como en las fotos: azul con bordes amarillos en la nave sur; delimitados en amarillo en la nave norte y el de emergencia
  const linea = (x1, y1, x2, y2) => { const [a, b] = P(x1, y1), [c, e] = P(x2, y2), L = Math.hypot(c - a, e - b); const m = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.1), M(0xf2c200)); m.rotation.set(-Math.PI / 2, 0, Math.atan2(-(e - b), c - a)); m.position.set((a + c) / 2, 0.03, (b + e) / 2); S.add(m); };
  // hueco = [xa, xb]: tramo sin línea en un borde (donde se une con el pasillo de enlace)
  // huecos = [[xa, xb], ...]: tramos sin línea en un borde (donde se une con un pasillo de enlace)
  const borde = (x1, x2, y, huecos) => { let a = x1; (huecos || []).forEach(([h0, h1]) => { if (h0 > a) linea(a, y, h0, y); a = h1; }); if (x2 > a) linea(a, y, x2, y); };
  const pasillo = (x1, x2, y1, y2, col, h1, h2) => { if (col) S.add(franja(x1, x2, y1, y2, col, 0.95, 0.018)); borde(x1, x2, y1, h1); borde(x1, x2, y2, h2); };
  // Enlaces entre las dos naves (Rafa): entre H4 y H5 y entre H9 y H10
  const AZUL = 0x2f6db3, ENLS = [[27.6, 32.3], [57.6, 62.7]];
  pasillo(8.6, 82, 8.6, 11.6, AZUL, null, ENLS);  // pasillo central de la nave sur
  pasillo(27.6, 93, 19.1, 22.1, AZUL, ENLS);      // pasillo de la nave norte (máquinas de corte), en espejo con el sur
  ENLS.forEach(([e0, e1]) => { S.add(franja(e0, e1, 11.6, 19.1, AZUL, 0.95, 0.018)); linea(e0, 11.6, e0, 19.1); linea(e1, 11.6, e1, 19.1); });
  pasillo(8.6, 74.5, 0.6, 1.8, 0);       // salida de emergencia junto al muro sur
  const contorno = [[-0.2,0],[116.1,0],[110.9,30.4],[-0.6,30.4],[-0.2,0]].map(([x, y]) => { const [a, b] = P(x, y); return new THREE.Vector3(a, 0.03, b); });
  S.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(contorno), new THREE.LineBasicMaterial({ color: 0x222222 })));
  const muroM = M(0xf2efe9, { transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
  [[-0.2,0,116.1,0],[116.1,0,110.9,30.4],[110.9,30.4,-0.6,30.4],[-0.6,30.4,-0.2,0],[8.4,0.5,8.4,29.9]].forEach(([x1, y1, x2, y2]) => {
    const [a, b] = P(x1, y1), [c, e] = P(x2, y2); const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(c - a, e - b), H), muroM);
    m.position.set((a + c) / 2, H / 2, (b + e) / 2); m.rotation.y = -Math.atan2(e - b, c - a); S.add(m); });
  // Tabique que separa almacén y fabricación en H15, en la nave sur (croquis de Rafa, 22/12). Altura: la mitad de la de los pilares (Rafa, 22/12)
  { const ht = H / 2, [a, b1] = P(93.25, 0.6), [, b2] = P(93.25, 15.2); const t = new THREE.Mesh(new THREE.BoxGeometry(0.2, ht, Math.abs(b2 - b1)), M(0xd6d9dc, { roughness: 0.8 })); t.position.set(a, ht / 2, (b1 + b2) / 2); t.castShadow = t.receiveShadow = true; S.add(t); }
  // Zona de carga y descarga de camiones pintada en el suelo, desde la puerta izquierda de la fachada hasta el pilar H3 (Rafa, 22/12)
  { const ZX = [0.3, 20.6], ZY = [20.5, 25.5], L = ZX[1] - ZX[0], D = ZY[1] - ZY[0], k = 80;
    const c = document.createElement("canvas"); c.width = L * k; c.height = D * k; const g = c.getContext("2d");
    g.fillStyle = "rgba(242,194,0,0.32)"; g.fillRect(0, 0, c.width, c.height);
    g.save(); g.beginPath(); g.rect(0, 0, c.width, c.height); g.rect(40, 40, c.width - 80, c.height - 80); g.clip("evenodd");
    for (let x = -c.height; x < c.width; x += 48) { g.fillStyle = (x / 48) % 2 ? "#1d1d1b" : "#f2c200"; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 24, 0); g.lineTo(x + 24 + c.height, c.height); g.lineTo(x + c.height, c.height); g.fill(); }
    g.restore(); g.fillStyle = "#1d1d1b"; g.font = "800 96px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("CARGA Y DESCARGA", c.width / 2, c.height / 2 - 34); g.font = "700 46px Arial, sans-serif"; g.fillText("CAMIONES", c.width / 2, c.height / 2 + 40);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L, D), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8 }));
    const [a, b] = P((ZX[0] + ZX[1]) / 2, (ZY[0] + ZY[1]) / 2); m.rotation.x = -Math.PI / 2; m.position.set(a, 0.025, b); m.receiveShadow = true; S.add(m); }
  const etqs = []; let etqOn = true;
  const pilM = M(0xeeeeee);
  // Estructura: pórticos de perfil IPN 300 en cada eje H1-H18 (pilar de muro, dintel hasta cumbrera, pilar central y
  // lo mismo en la otra nave); en H7 y H13 el pórtico es doble. Cruces de San Andrés en IPN 120 entre pilares centrales.
  const IPN = { 300: [0.300, 0.125, 0.0108, 0.0162], 120: [0.120, 0.058, 0.0051, 0.0077] }; // canto, ala, alma, espesor de ala (m)
  const formaI = ([h, b, tw, tf]) => { const sh = new THREE.Shape(); [[-b/2,-h/2],[b/2,-h/2],[b/2,-h/2+tf],[tw/2,-h/2+tf],[tw/2,h/2-tf],[b/2,h/2-tf],[b/2,h/2],[-b/2,h/2],[-b/2,h/2-tf],[-tw/2,h/2-tf],[-tw/2,-h/2+tf],[-b/2,-h/2+tf]].forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y)); sh.closePath(); return sh; };
  const FORMA = { 300: formaI(IPN[300]), 120: formaI(IPN[120]) };
  const aceroM = M(0xcfd5da, { metalness: 0.7, roughness: 0.38 }), cruzM = M(0x5d6873, { metalness: 0.7, roughness: 0.42 });
  // Perfil I de p1 a p2; el alma queda en el plano perpendicular a N (N = eje X para pórticos, eje Z para cruces)
  const cubierta = []; // dinteles y correas: se pueden ocultar
  const perfil = (p1, p2, tipo, N, mat) => {
    const d = new THREE.Vector3().subVectors(p2, p1), L = d.length(); d.normalize();
    const t = new THREE.Vector3().crossVectors(N, d).normalize(), s2 = new THREE.Vector3().crossVectors(t, d).normalize();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(FORMA[tipo], { depth: L, bevelEnabled: false }), mat);
    m.matrixAutoUpdate = false; m.matrix.makeBasis(s2, t, d).setPosition(p1); m.castShadow = true; S.add(m); return m; };
  const V3 = (x, y, h) => { const [a, b] = P(x, y); return new THREE.Vector3(a, h, b); };
  const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
  const YS = 0.65, YC = 15.35, YN = 29.75; // pilares de muro sur, central y muro norte
  PIL.forEach((x, i) => { const dob = DOBLES.includes(i + 1);
    (dob ? [-0.16, 0.16] : [0]).forEach(dx => { const xx = x + dx, yn = Math.min(YN, 29.75 - Math.max(0, xx - 110.5) * 5.8);
      perfil(V3(xx, YS, 0), V3(xx, YS, H), 300, X, aceroM); perfil(V3(xx, YC, 0), V3(xx, YC, H), 300, X, aceroM); perfil(V3(xx, yn, 0), V3(xx, yn, H), 300, X, aceroM);
      [[YS, YC], [YC, yn]].forEach(([y1, y2]) => { const ym = (y1 + y2) / 2; cubierta.push(perfil(V3(xx, y1, H), V3(xx, ym, CUMBRE), 300, X, aceroM), perfil(V3(xx, ym, CUMBRE), V3(xx, y2, H), 300, X, aceroM)); }); });
    if (i > 0) { const l = etiqueta("H" + (i + 1), "#8E9C9C"); l.position.copy(V3(x, YC, H + 0.7)); S.add(l); } });
  CRUCES.forEach(([i, j]) => { const x1 = PIL[i - 1], x2 = PIL[j - 1];
    perfil(V3(x1, YC, 0.3), V3(x2, YC, H - 0.4), 120, Z, cruzM); perfil(V3(x1, YC, H - 0.4), V3(x2, YC, 0.3), 120, Z, cruzM); });
  // Correas longitudinales en cumbreras y cabezas de pilar (líneas finas)
  const correaM = new THREE.LineBasicMaterial({ color: 0x9aa5b0 });
  [[YS, H], [(YS + YC) / 2, CUMBRE], [YC, H], [(YC + YN) / 2, CUMBRE], [YN, H]].forEach(([y, h]) => cubierta.push(S.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(8.4, y, h), V3(110.9, y, h)]), correaM)).children.at(-1)));

  // Rótulos de tamaño fijo en pantalla
  function etiqueta(txt, col, big) {
    const c = document.createElement("canvas"), g = c.getContext("2d"), f = big ? 44 : 32, font = `600 ${f}px "Source Sans 3", Arial, sans-serif`;
    g.font = font; c.width = Math.ceil(g.measureText(txt).width) + 24; c.height = f + 18; g.font = font;
    g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#fff"; g.textBaseline = "middle"; g.fillText(txt, 12, c.height / 2 + 1);
    const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false, toneMapped: false }));
    sp.userData = { wh: [c.width, c.height], big: !!big, cerca: 48 }; sp.renderOrder = 10; etqs.push(sp); return sp;
  }
  const escala = () => { const h = v.clientHeight || 600; etqs.forEach(s => { const [w, hh] = s.userData.wh, k = (s.userData.big ? 0.4 : 0.34) / h; s.scale.set(w * k, hh * k, 1); }); };
  const tmp = new THREE.Vector3();
  const verEtq = () => etqs.forEach(s => { s.visible = etqOn && !(s.userData.area && capa.visible) && (s.userData.big || cam.position.distanceTo(s.getWorldPosition(tmp)) < s.userData.cerca); });

  const COL_EST = { bad: 0xe62643, warn: 0xe8a33d };
  const objs = [];
  const caja = (g, [x1, x2, y1, y2, h, b0], mat, y0) => { const [a, b] = P(x1, y1), [c, e] = P(x2, y2); const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(c - a), h, Math.abs(e - b)), mat); m.position.set((a + c) / 2, (y0 || b0 || 0) + h / 2, (b + e) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // ---- Modelos sencillos de máquina, en metros. Coordenadas locales: u a lo largo (x de planta), v hacia el muro (y de planta), h arriba; origen en el centro.
  const MAT = { gris: M(0xa7aeb3, { metalness: 0.55, roughness: 0.38 }), osc: M(0x4a5258, { metalness: 0.4, roughness: 0.5 }), blanco: M(0xeeeeea), verde: M(0x4caf50), rojo: M(0xc8102e), azul: M(0x2f7fc1), naranja: M(0xf0a020), amarillo: M(0xf2c200), madera: M(0xc8a06a), negro: M(0x222222), crema: M(0xe8e4d8), mesa: M(0xd9d4c7) };
  const bx = (g, mat, u, v, h, L, D, Hh) => { const m = new THREE.Mesh(new THREE.BoxGeometry(L, Hh, D), mat); m.position.set(u, h + Hh / 2, -v); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const cy = (g, mat, u, v, h, r, Hh, eje) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Hh, 20), mat); if (eje === "u") { m.rotation.z = Math.PI / 2; m.position.set(u, h, -v); } else if (eje === "v") { m.rotation.x = Math.PI / 2; m.position.set(u, h, -v); } else m.position.set(u, h + Hh / 2, -v); m.castShadow = true; g.add(m); return m; };
  const patas = (g, u, v, L, D, Hh, mat) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => bx(g, mat || MAT.osc, u + a * (L / 2 - 0.05), v + b * (D / 2 - 0.05), 0, 0.06, 0.06, Hh));
  const mesa = (g, u, v, L, D, Hh, top) => { bx(g, top || MAT.madera, u, v, Hh - 0.05, L, D, 0.05); patas(g, u, v, L, D, Hh - 0.05); };
  const rnd = sem => { let i = Math.abs(Math.floor(sem * 1000)) % 233280 || 1; return () => (i = (i * 9301 + 49297) % 233280) / 233280; };
  // Carga en palé: palé de madera y bulto (embalado, caja o caja de madera)
  const carga = (g, u, v, h0, L, D, alto, r) => { bx(g, MAT.madera, u, v, h0, L, D, 0.14); const t = r(); bx(g, t < 0.35 ? M(0xe9eef0, { transparent: true, opacity: 0.85 }) : t < 0.7 ? M(0xc9a173) : M(0xb07a45), u, v, h0 + 0.14, L - 0.1 * r(), D - 0.1, alto); };
  const MOD = {
    cnc: g => { // Biesse Skill 2243 G FT: bancada, mesa 4,3 × 2,2, pórtico y armario
      bx(g, MAT.osc, 0, 0.6, 0, 5.4, 2.6, 0.55); bx(g, MAT.mesa, 0, 0.6, 0.55, 4.3, 2.2, 0.3);
      [-1, 1].forEach(k => bx(g, MAT.verde, 0.4, 0.6 + k * 1.45, 0.55, 0.5, 0.3, 1.7));
      bx(g, MAT.verde, 0.4, 0.6, 2.05, 0.6, 3.2, 0.45); bx(g, MAT.gris, 0.4, 0.3, 1.2, 0.5, 0.6, 0.9); bx(g, MAT.osc, 0.15, 0.3, 1.0, 0.3, 0.3, 0.3);
      bx(g, MAT.gris, 3.4, 2.6, 0, 0.8, 0.6, 2.0); bx(g, MAT.blanco, 3.4, 2.25, 1.4, 0.5, 0.12, 0.45);
      // Barandillas de seguridad en los laterales: postes cada ~1,5 m y dos pasamanos a 0,5 y 1,1 m
      [-3.9, 3.9].forEach(u => { for (let v = -3.05; v <= 3.06; v += 6.1 / 4) bx(g, MAT.amarillo, u, v, 0, 0.06, 0.06, 1.1); [0.5, 1.05].forEach(h => bx(g, MAT.amarillo, u, 0, h, 0.05, 6.1, 0.05)); });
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
    bancoMadera: g => { mesa(g, 0, 0, 1.6, 3.2, 0.9); bx(g, MAT.madera, 0, 0, 0.2, 1.4, 3.0, 0.03); }, // igual que los 6 bancos de carpintería
    bancos: g => [-8.1, -4.86, -1.62, 1.62, 4.86, 8.1].forEach(u => { mesa(g, u, 0, 1.6, 3.2, 0.9); bx(g, MAT.madera, u, 0, 0.2, 1.4, 3.0, 0.03); }),
    ingletadora: g => { mesa(g, 0, 0, 3.2, 0.6, 0.85); bx(g, MAT.gris, 0, 0, 0.85, 0.5, 0.45, 0.1); bx(g, M(0x1a9aa0), 0, 0.12, 0.95, 0.25, 0.25, 0.38); bx(g, MAT.gris, 0.05, -0.05, 1.18, 0.12, 0.5, 0.1); bx(g, MAT.madera, -1.0, 0, 0.9, 1.0, 0.15, 0.1); },
    rack: (g, el) => { // estantería de palés: puntales cada 2,7 m, largueros y cargas
      const L = el.L, D = el.D, H = el.H, n = el.niveles || 3, col = M(el.col || 0xd2552b), azul = M(0x2f5fa8), r = rnd(el.x * 7 + el.y);
      for (let u = -L / 2; u <= L / 2 + 0.01; u += L / Math.max(1, Math.round(L / 2.7))) [-1, 1].forEach(k => bx(g, azul, u, k * (D / 2 - 0.04), 0, 0.08, 0.08, H));
      for (let i = 1; i <= n; i++) { const h = i * H / (n + 0.4); [-1, 1].forEach(k => bx(g, col, 0, k * (D / 2 - 0.04), h, L, 0.06, 0.12)); }
      for (let i = 0; i <= n; i++) { const h0 = i ? i * H / (n + 0.4) + 0.12 : 0, alto = H / (n + 0.4) - 0.35;
        for (let u = -L / 2 + 0.7; u < L / 2 - 0.5; u += 1.35) if (r() > 0.15) carga(g, u, 0, h0, 1.2, D - 0.1, Math.max(0.3, alto * (0.5 + 0.5 * r())), r); } },
    racks: (g, el) => el.lista.forEach(([x, y, L, D, H, n, giro]) => { const q = new THREE.Group(); MOD.rack(q, { x, y, L, D, H, niveles: n }); q.rotation.y = (giro || 0) * Math.PI / 180; const [a, b] = P(x, y), [a0, b0] = P(el.lista[0][0], el.lista[0][1]); q.position.set(a - a0, 0, b - b0); g.add(q); }),
    cantilever: (g, el) => { const L = el.L, D = el.D, H = el.H, col = M(el.col || 0x2f5fa8), r = rnd(el.x);
      for (let u = -L / 2 + 0.3; u <= L / 2; u += 1.6) { bx(g, col, u, D / 2 - 0.1, 0, 0.15, 0.2, H); bx(g, col, u, 0, 0, 0.15, D, 0.1); [0.9, 1.8, 2.7].filter(h => h < H).forEach(h => bx(g, col, u, 0, h, 0.1, D, 0.08)); }
      [0.1, 0.98, 1.88, 2.78].filter(h => h < H).forEach(h => { const k = 0.15 + 0.5 * r();
        if (el.carga === "perfiles") for (let j = 0; j < 6; j++) bx(g, MAT.gris, 0, -D / 2 + 0.15 + j * (D - 0.3) / 5, h + 0.08, L + 0.4, 0.06, 0.06 + 0.08 * r());
        else bx(g, r() > 0.5 ? MAT.madera : MAT.crema, 0, 0, h + 0.08, L - 0.2, D - 0.15, k); }); },
    pt: (g, el) => { const r = rnd(el.sem || 1);
      for (let u = -el.L / 2 + 0.7; u < el.L / 2 - 0.5; u += 1.35) for (let v = -el.D / 2 + 0.6; v < el.D / 2 - 0.4; v += 1.15) if (r() > 0.2) carga(g, u, v, 0, 1.2, 1.0, 0.6 + 2.2 * r(), r); },
    tableros: g => { const r = rnd(5); [[-2.2, 0], [1, 0], [-0.6, 2.6]].forEach(([u, v]) => { bx(g, MAT.madera, u, v, 0, 2.9, 2.1, 0.12); bx(g, r() > 0.5 ? MAT.crema : M(0x6b5a45), u, v, 0.12, 2.8, 2.07, 0.3 + 0.9 * r()); }); },
    stock: g => { const r = rnd(11); for (let i = 0; i < 4; i++) { const u = -6 + i * 3.6; bx(g, MAT.madera, u, 0, 0, 2.9, 2.1, 0.12); bx(g, [MAT.crema, M(0x6b5a45), MAT.blanco, M(0x2b2b2b)][i], u, 0, 0.12, 2.8, 2.07, 0.4 + 1.1 * r()); }
      bx(g, MAT.madera, 8.2, 0, 0, 2.5, 1.2, 0.12); for (let j = 0; j < 5; j++) bx(g, MAT.madera, 8.2, -0.5 + j * 0.25, 0.12, 2.4, 0.12, 0.8); },
    tubos: g => { for (let j = 0; j < 3; j++) for (let k = 0; k < 6 - j; k++) cy(g, M(0xc29a62), 0, -0.9 + k * 0.32 + j * 0.16, 0.16 + j * 0.28, 0.15, 3.2, "u"); bx(g, M(0xc9a173), 0, 1.6, 0, 2.4, 1.2, 1.1); },
    contenedor: g => { const c = M(0x5f7389); bx(g, c, 0, 0, 0, 6.06, 2.44, 2.59); for (let u = -2.8; u <= 2.8; u += 0.4) [-1, 1].forEach(k => bx(g, c, u, k * 1.24, 0.1, 0.12, 0.05, 2.4)); bx(g, MAT.osc, 3.04, 0, 0.1, 0.03, 2.2, 2.3); },
    residuos: g => { bx(g, MAT.amarillo, 0, 0, 0.1, 3.4, 1.8, 1.1); bx(g, MAT.madera, 0.2, 0, 1.2, 2.6, 1.4, 0.3); bx(g, MAT.crema, -0.6, 0.2, 1.5, 1.0, 0.8, 0.25); },
    cajas: (g, el) => { for (let i = 0; i < (el.n2 || 3); i++) { const c = i % 2 ? MAT.azul : MAT.gris; bx(g, c, -1.8 + i * 1.25, 0, 0, 1.15, 1.0, 0.8); bx(g, MAT.gris, -1.8 + i * 1.25, 0, 0.8, 1.0, 0.85, 0.1); } },
    cortinas: g => { const c = M(0xb3202a, { transparent: true, opacity: 0.75, side: THREE.DoubleSide }); bx(g, c, 0, -1.2, 0.15, 2.4, 0.03, 1.9); bx(g, c, -1.2, 0, 0.15, 0.03, 2.4, 1.9); [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2]].forEach(([u, v]) => bx(g, MAT.osc, u, v, 0, 0.04, 0.04, 2.1)); },
    mesasMetal: g => [[-1.8, 0, 3.4, 1.3], [1.9, 0, 3.0, 1.2]].forEach(([u, v, L, D]) => { mesa(g, u, v, L, D, 0.9, MAT.osc); bx(g, MAT.rojo, u, v, 0.9, L - 0.6, 0.1, 0.06); bx(g, MAT.gris, u + L / 2 - 0.2, v - D / 2 + 0.15, 0.9, 0.2, 0.25, 0.2); }),
    cajonera: g => { bx(g, MAT.madera, 0, 0, 0, 4, 0.6, 0.9); bx(g, MAT.gris, 0, 0, 0.9, 4, 0.62, 0.04); bx(g, MAT.madera, 0, 0.28, 1.2, 2.4, 0.04, 1.0); for (let i = 0; i < 8; i++) bx(g, MAT.negro, -1 + i * 0.28, 0.25, 1.6 + (i % 2) * 0.25, 0.05, 0.03, 0.22); },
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
    if (el.zona) { const [x1, x2, y1, y2] = el.zona; g.add(franja(x1, x2, y1, y2, base, el.c === "ALMACÉN" ? 0.12 : 0.25, 0.02)); }
    if (el.sala) { const [x1, x2, y1, y2, h, b0] = el.sala; const sm = caja(g, [x1, x2, y1, y2, h, b0], M(base, { transparent: true, opacity: el.mod === "compresor" ? 0.18 : 0.38, depthWrite: false })); sm.castShadow = false;
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(sm.geometry), new THREE.LineBasicMaterial({ color: base.clone().multiplyScalar(0.6) })); ed.position.copy(sm.position); g.add(ed); extraSala(g, el); }
    const bb = new THREE.Box3().setFromObject(g), ctr = bb.getCenter(new THREE.Vector3()); top = el.zona ? 0.2 : bb.max.y;
    // Estado: placa de color en el suelo bajo la máquina
    if (est !== "ok") { const sz = bb.getSize(new THREE.Vector3()); const pl = new THREE.Mesh(new THREE.PlaneGeometry(sz.x + 0.8, sz.z + 0.8), M(COL_EST[est], { transparent: true, opacity: 0.6 })); pl.rotation.x = -Math.PI / 2; pl.position.set(ctr.x, 0.025, ctr.z); g.add(pl); }
    const hit = []; g.traverse(o => { if (o.isMesh) { if (o.material.emissive) o.material = o.material.clone(); hit.push(o); } });
    const l = etiqueta(el.c, est === "bad" ? "#E62643" : est === "warn" ? "#B87A12" : aprox ? "#55606B" : "#131E29", !!el.grande); l.position.set(ctr.x, Math.max(top, 0.3) + 0.9, ctr.z); if (!m && !el.grande) l.userData.cerca = 24; l.userData.area = !!el.grande; g.add(l);
    g.userData = { el, m, est, hit, ctr }; S.add(g); objs.push(g);
  });
  const calle = etiqueta("CALLE HERREROS", "#55606B", true); { const [a, b] = P(4, -5); calle.position.set(a, 0.5, b); } S.add(calle);

  // ---- Capa de flujos y zonas de estocaje (botón "Flujos")
  const capa = new THREE.Group(); capa.visible = false; S.add(capa);
  { const pm = M(0xf2c200), [, z1] = P(0, PUERTA.y1), [, z2] = P(0, PUERTA.y2), [x0] = P(-0.2, 0), hp = 4.5;
    [z1, z2].forEach(z => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, hp, 0.25), pm); m.position.set(x0, hp / 2, z); capa.add(m); });
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, Math.abs(z2 - z1)), pm); d.position.set(x0, hp, (z1 + z2) / 2); capa.add(d);
    const l = etiqueta("PUERTA CAMIONES", "#8A6400"); l.position.set(x0 - 1, hp + 1, (z1 + z2) / 2); l.userData.cerca = 140; capa.add(l); }
  const hex = c => "#" + c.toString(16).padStart(6, "0");
  ZONAS.forEach(z => z.r.forEach(([x1, x2, y1, y2], i) => {
    capa.add(franja(x1, x2, y1, y2, 0xf2b632, z.c === "Z8" ? 0.08 : 0.22, 0.035));
    const pts = [[x1, y1], [x2, y1], [x2, y2], [x1, y2], [x1, y1]].map(([x, y]) => { const [a, b] = P(x, y); return new THREE.Vector3(a, 0.06, b); });
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xb07d00, dashSize: 0.6, gapSize: 0.35 })); ln.computeLineDistances(); capa.add(ln);
    if (!i) { const l = etiqueta(z.c + " " + z.n, "#8A6400"); const [a, b] = P((x1 + x2) / 2, (y1 + y2) / 2); l.position.set(a, 0.9, b); l.userData.cerca = 140; capa.add(l); } }));
  const hilos = []; // por flujo: materiales de cinta y puntos que avanzan
  const bola = new THREE.SphereGeometry(0.22, 10, 8), punta = new THREE.ConeGeometry(0.45, 1.1, 3);
  FLUJOS.forEach((f, fi) => {
    const mat = M(f.col, { transparent: true, opacity: 0.9, emissive: f.col, emissiveIntensity: 0.25 }), h = { mat, tr: [], pts: null };
    f.t.forEach(t => {
      const v3 = t.map(([x, y]) => { const [a, b] = P(x, y); return new THREE.Vector3(a, 0.07 + fi * 0.004, b); });
      let L = 0; const seg = [];
      for (let i = 1; i < v3.length; i++) { const a = v3[i - 1], b = v3[i], d = a.distanceTo(b); seg.push([a, b, L, d]); L += d;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(d + 0.45, 0.45), mat); m.rotation.set(-Math.PI / 2, 0, Math.atan2(-(b.z - a.z), b.x - a.x)); m.position.copy(a).lerp(b, 0.5); capa.add(m); }
      const [a, b] = seg.at(-1), cn = new THREE.Mesh(punta, mat); cn.position.copy(b); cn.position.y = 0.3; cn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); capa.add(cn);
      const n = Math.max(1, Math.floor(L / 4)), im = new THREE.InstancedMesh(bola, mat, n); capa.add(im); h.tr.push({ seg, L, n, im }); });
    hilos.push(h); });
  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3();
  const mueveFlujos = t => hilos.forEach(h => h.tr.forEach(({ seg, L, n, im }) => { for (let k = 0; k < n; k++) { const s = ((t * 2.2 + k * L / n) % L);
    const g = seg.find(q => s <= q[2] + q[3]) || seg.at(-1); pos.copy(g[0]).lerp(g[1], Math.min(1, (s - g[2]) / g[3])); pos.y = 0.3; im.setMatrixAt(k, m4.makeTranslation(pos.x, pos.y, pos.z)); } im.instanceMatrix.needsUpdate = true; }));
  const resalta = fi => hilos.forEach((h, i) => { const on = fi == null || fi < 0 || fi === i; h.mat.opacity = on ? 0.9 : 0.12; h.tr.forEach(q => q.im.visible = on); });
  const leyenda = document.createElement("div"); leyenda.className = "n3d-flu"; leyenda.hidden = true; v.appendChild(leyenda);
  leyenda.innerHTML = `<b>Propuesta de flujos</b><span class="code">pendiente de validar</span>` + FLUJOS.map((f, i) => `<div><i style="background:${hex(f.col)}"></i>${i + 1}. ${esc(f.n)}</div>`).join("") + `<div><i style="background:#F2B632;outline:1px dashed #B07D00"></i>Zonas de estocaje Z1-Z8</div>`;
  const verFlujos = on => { capa.visible = on; leyenda.hidden = !on; bFl.textContent = on ? "Ocultar flujos" : "Flujos"; if (!on) resalta(null); pinta(); };

  // Postproceso: oclusión ambiental (sombras de contacto en rincones y bajo las máquinas). Si falla, se dibuja sin él.
  let comp = null;
  try { comp = new K.EffectComposer(R); comp.addPass(new K.RenderPass(S, cam)); const ao = new K.GTAOPass(S, cam, 2, 2);
    ao.blendIntensity = 0.85; ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1 }); comp.addPass(ao); comp.addPass(new K.OutputPass()); }
  catch (e) { comp = null; }
  // Calidad automática: si el equipo va lento al mover, baja la resolución y, si hace falta, quita la oclusión
  let quieto = 0, ao = true, nivel = 0, tf = [], tAnt = 0, movAnt = false;
  const NIV = [Math.min(devicePixelRatio, 1.5), 1, 0.75];
  const mide = ms => { tf.push(ms); if (tf.length < 20) return; tf.sort((a, b) => a - b); const med = tf[10]; tf = [];
    if (med > 28 && nivel < NIV.length - 1) { nivel++; R.setPixelRatio(NIV[nivel]); if (comp) comp.setPixelRatio(NIV[nivel]); resize(); if (nivel === NIV.length - 1) ao = false; } };
  const resize = () => { const w = v.clientWidth, h = v.clientHeight; if (!w || !h) return; R.setSize(w, h, false); if (comp) comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); escala(); pinta(); };
  const ro = new ResizeObserver(resize); ro.observe(v);

  const ray = new THREE.Raycaster(), pv = new THREE.Vector2(); let sel = null;
  const marca = (g, on) => g.userData.hit.forEach(x => x.material.emissive && x.material.emissive.setHex(on ? 0x2a1400 : 0));
  const TXT_EST = { bad: "Avería abierta", warn: "Toca limpieza o preventivo", ok: "En servicio" };
  const elegir = g => {
    pinta(); if (sel) marca(sel, false); sel = g;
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
  // Movimiento de cámara suave (1,4 s) hacia una posición y un punto de mira
  let viaje = null;
  const suave = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const vuela = (p, t) => { viaje = { t0: performance.now(), p0: cam.position.clone(), q0: ctl.target.clone(), p1: new THREE.Vector3(...p), q1: new THREE.Vector3(...(t || [0, 0, 0])) }; pinta(); };
  root.querySelector("#n3d_in").onclick = () => { vuela(ini()); elegir(null); };
  root.querySelector("#n3d_pl").onclick = () => vuela([0, 115, 0.01]);
  const bEt = root.querySelector("#n3d_et"); bEt.onclick = () => { etqOn = !etqOn; pinta(); bEt.textContent = etqOn ? "Ocultar rótulos" : "Mostrar rótulos"; };
  const bCu = root.querySelector("#n3d_cu"); let cuOn = true;
  bCu.onclick = () => { cuOn = !cuOn; R.shadowMap.needsUpdate = true; pinta(); cubierta.forEach(o => o.visible = cuOn); bCu.textContent = cuOn ? "Ocultar cubierta" : "Mostrar cubierta"; };
  // Recorrido guiado: paradas con la cámara en movimiento suave. o = desplazamiento de la cámara respecto al punto (escena)
  const PARADAS = [
    { t: "La nave", x: 58, y: 15, o: null, d: "Nave de la calle Herreros: 116 × 30 m, dos naves de 14,5 m y pórticos de IPN 300 de H1 a H18 (dobles en H7 y H13)." },
    { t: "Fachada y oficinas", x: 6, y: 15, o: [-12, 12, 16], d: "Entrada por la calle Herreros y oficinas junto a la fachada." },
    { t: "Cerrajería", x: 31, y: 5, o: [12, 7.5, -8], d: "Zona de metal entre H3 y H6: soldadura, curvadora, taladro, sierra de cinta y mesas de trabajo. Posiciones aproximadas." },
    { t: "Bancos de carpintería", x: 47, y: 5, o: [12, 7.5, -8], d: "Seis bancos de montaje con las ingletadoras en el lateral. Pasillo central azul delante." },
    { t: "CNC y polipasto", x: 46, y: 25, o: [-12, 7.5, 9], d: "Centro de mecanizado CNC Biesse entre H6 y H7. Polipasto con ventosa de vacío para mover tableros entre la CNC y la seccionadora." },
    { t: "Seccionadora y escuadradora", x: 64, y: 26, o: [-12, 7.5, 9], d: "Selco SK3 entre H8 y H10, banco de trabajo y SCM si400 class. Aquí se une el pasillo de la nave de corte con el central (H9-H10)." },
    { t: "Canteadora, tupí y Si400e", x: 84, y: 26, o: [-12, 7.5, 9], d: "Canteadora Cehisa Flexy, tupí y escuadradora SCM Si400e." },
    { t: "Pintura y secado", x: 76, y: 5, o: [-14, 7.5, -8], d: "Oficina de taller, almacén de pinturas, cabina de pintura y cabina de secado (H13-H15)." },
    { t: "Compresor", x: 91.5, y: 26.5, o: [-11, 7, 9], d: "Compresor Boge en su sala, entre H14 y H15." },
    { t: "Almacén", x: 104, y: 15, o: [-16, 14, 6], d: "Almacén detrás del tabique de H15, con la carretilla elevadora. Las estanterías están pendientes del croquis." },
  ];
  const tour = document.createElement("div"); tour.className = "n3d-tour"; tour.hidden = true; v.appendChild(tour);
  const VISITA = [
    { t: "Flujos de la nave", f: -1, x: 58, y: 15, o: null, d: "Propuesta: el camión entra por la puerta izquierda de la fachada. El material se corta en la nave norte, se monta en la sur, se pinta y se seca al fondo y vuelve a la entrada para cargar. Las bolas avanzan en el sentido del flujo." },
    { t: "1. Recepción y stock", f: 0, x: 16, y: 16, o: [-12, 22, 18], d: "El camión entra por la puerta izquierda de la fachada y descarga en Z1. El tablero va a Z2 (nave norte) y los perfiles a Z3 (calderería)." },
    { t: "2. Corte y mecanizado", f: 1, x: 60, y: 22, o: [-14, 18, 16], d: "De Z2 al polipasto con ventosa y a la Selco. Después CNC o escuadradoras, canteadora y tupí. Las piezas esperan en Z4, junto al enlace de pasillos." },
    { t: "3. Carpintería", f: 2, x: 55, y: 10, o: [-6, 18, 18], d: "De Z4 bajan por el enlace H9-H10 y el pasillo central a los 6 bancos. Lo montado espera en Z5, delante de la cabina de pintura." },
    { t: "4. Calderería", f: 3, x: 40, y: 7, o: [-8, 16, 16], d: "Perfil de Z3 a la sierra de cinta, curvadora y taladro, soldadura y, por el pasillo central, a Z5." },
    { t: "5. Pintura y secado", f: 4, x: 76, y: 8, o: [-8, 16, 16], d: "De Z5 a la cabina de pintura y a la cabina de secado (Z6)." },
    { t: "6. Expedición y carga", f: 5, x: 50, y: 10, o: [0, 30, 26], d: "Del secado, por el pasillo central, al producto terminado (Z7) junto a la fachada, y de ahí al camión en la puerta de la nave norte." },
    { t: "7. Inventario reutilizable", f: 6, x: 55, y: 20.6, o: [0, 32, 24], d: "Bastidores, mesas, tarimas y barandillas salen del almacén por el pasillo de la nave norte hasta el camión, y a la vuelta del montaje regresan por el mismo pasillo al almacén (Z8)." },
    { t: "Zonas de estocaje", f: -1, planta: 1, d: "Ocho zonas marcadas en el suelo: Z1 recepción, Z2 tablero, Z3 metal, Z4 piezas cortadas, Z5 pendiente de pintura, Z6 secado, Z7 producto terminado y Z8 almacén de inventario reutilizable." },
  ];
  let paso = 0, LISTA = PARADAS;
  const parada = i => { paso = (i + LISTA.length) % LISTA.length; const s = LISTA[paso]; elegir(null);
    if (s.f != null) resalta(s.f);
    if (s.planta) vuela([0, 115, 0.01]); else if (!s.o) vuela(ini()); else { const [a, b] = P(s.x, s.y); vuela([a + s.o[0], s.o[1], b + s.o[2]], [a, 0, b]); }
    tour.innerHTML = `<div class="n3d-tour-h"><b>${esc(s.t)}</b><span class="code">${paso + 1} / ${LISTA.length}</span></div><p>${esc(s.d)}</p>
      <div class="row" style="gap:6px"><button type="button" class="btn ghost sm" data-k="-1">Anterior</button><button type="button" class="btn sm" data-k="1">${paso === LISTA.length - 1 ? "Volver al inicio" : "Siguiente"}</button><span class="n3d-sp"></span><button type="button" class="btn ghost sm" data-k="0">Salir</button></div>`; };
  tour.addEventListener("click", e => { const b = e.target.closest("button[data-k]"); if (!b) return; const k = +b.dataset.k; if (!k) { tour.hidden = true; resalta(null); pinta(); return; } parada(paso + k); });
  const abre = lista => { const ya = !tour.hidden && LISTA === lista; LISTA = lista; tour.hidden = false; parada(ya ? paso : 0); };
  root.querySelector("#n3d_tr").onclick = () => { resalta(null); abre(PARADAS); };
  const bFl = root.querySelector("#n3d_fl"); bFl.onclick = () => verFlujos(!capa.visible);
  root.querySelector("#n3d_vf").onclick = () => { verFlujos(true); abre(VISITA); };
  // Ir a una máquina desde fuera (p. ej. #/mant/nave/MAQ-05)
  const enfoca = cod => { const g = objs.find(o => o.userData.el.c === cod); if (!g) return; const c = g.userData.ctr; elegir(g); vuela([c.x + 9, 13, c.z + 16], [c.x, 0, c.z]); };
  const loop = () => {
    if (!cv.isConnected) { ro.disconnect(); ctl.dispose(); R.dispose(); return; } // se salió de la pantalla
    if (viaje) { const k = Math.min(1, (performance.now() - viaje.t0) / 1400), e = suave(k);
      cam.position.lerpVectors(viaje.p0, viaje.p1, e); ctl.target.lerpVectors(viaje.q0, viaje.q1, e); sucio = true; if (k === 1) viaje = null; }
    const mueve = ctl.update() || !!viaje;
    if (capa.visible) { mueveFlujos(performance.now() / 1000); sucio = true; if (!mueve) { verEtq(); R.render(S, cam); sucio = false; } }
    // En movimiento se dibuja sin oclusión ambiental; al parar, un fotograma con todo el acabado
    const ahora = performance.now(), dt = ahora - tAnt; tAnt = ahora;
    if (mueve) { verEtq(); R.render(S, cam); if (movAnt) mide(dt); quieto = 0; sucio = true; }
    else if (sucio && ++quieto > 2) { sucio = false; verEtq(); if (comp && ao) comp.render(); else R.render(S, cam); }
    movAnt = mueve;
    requestAnimationFrame(loop);
  };
  resize(); cam.position.set(...ini()); loop();
  return { enfoca };
}
