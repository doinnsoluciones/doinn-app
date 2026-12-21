// Mantenimiento › Nave: vista 3D de la nave de Getafe (calle Herreros) con las máquinas en su sitio.
// Geometría tomada del plano NAVE_GETAFE_CALLE_HERREROS.dwg (metros, origen en la esquina de la calle Herreros).
// Lo que no sale en el plano se situó con las fotos de Rafa (21/12/2026) y va marcado como aproximado (f: "a").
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

// Líneas del plano (x1, y1, x2, y2)
const SEG = [[116.07,0.0,-0.17,0.0],[110.91,30.35,116.07,0.0],[-0.57,30.35,-0.17,0.0],[110.91,30.35,-0.57,30.35],[7.88,30.35,8.27,0.0],[110.48,29.85,8.38,29.85],[110.48,29.85,115.48,0.5],[115.48,0.5,8.76,0.5],[8.26,0.5,0.32,0.5],[8.38,29.85,8.76,0.5],[105.52,15.55,105.52,15.25],[105.52,15.25,105.22,15.24],[105.22,15.24,105.22,15.54],[105.22,15.54,105.52,15.55],[99.65,15.55,99.66,15.25],[99.66,15.25,99.36,15.24],[99.36,15.24,99.35,15.54],[99.35,15.54,99.65,15.55],[93.44,15.55,93.44,15.25],[93.44,15.25,93.14,15.24],[93.14,15.24,93.14,15.54],[93.14,15.54,93.44,15.55],[87.57,15.55,87.58,15.25],[87.58,15.25,87.28,15.24],[87.28,15.24,87.27,15.54],[87.27,15.54,87.57,15.55],[81.36,15.55,81.36,15.25],[81.36,15.25,81.06,15.24],[81.06,15.24,81.06,15.54],[81.06,15.54,81.36,15.55],[75.49,15.55,75.49,15.25],[75.49,15.25,75.19,15.24],[75.19,15.24,75.19,15.54],[75.19,15.54,75.49,15.55],[69.27,15.55,69.28,15.25],[69.28,15.25,68.98,15.24],[68.98,15.24,68.97,15.54],[68.97,15.54,69.27,15.55],[63.41,15.55,63.41,15.25],[63.41,15.25,63.11,15.24],[63.11,15.24,63.11,15.54],[63.11,15.54,63.41,15.55],[57.19,15.55,57.2,15.25],[57.2,15.25,56.9,15.24],[56.9,15.24,56.89,15.54],[56.89,15.54,57.19,15.55],[51.33,15.55,51.33,15.25],[51.33,15.25,51.03,15.24],[51.03,15.24,51.03,15.54],[51.03,15.54,51.33,15.55],[45.11,15.55,45.11,15.25],[45.11,15.25,44.81,15.24],[44.81,15.24,44.81,15.54],[44.81,15.54,45.11,15.55],[39.24,15.55,39.25,15.25],[39.25,15.25,38.95,15.24],[38.95,15.24,38.94,15.54],[38.94,15.54,39.24,15.55],[33.03,15.55,33.03,15.25],[33.03,15.25,32.73,15.24],[32.73,15.24,32.73,15.54],[32.73,15.54,33.03,15.55],[27.16,15.55,27.17,15.25],[27.17,15.25,26.87,15.24],[26.87,15.24,26.86,15.54],[26.86,15.54,27.16,15.55],[20.95,15.55,20.95,15.25],[20.95,15.25,20.65,15.24],[20.65,15.24,20.65,15.54],[20.65,15.54,20.95,15.55],[15.08,15.55,15.08,15.25],[15.08,15.25,14.78,15.24],[14.78,15.24,14.78,15.54],[14.78,15.54,15.08,15.55],[111.11,15.55,111.11,15.25],[111.11,15.25,110.81,15.24],[110.81,15.24,110.81,15.54],[110.81,15.54,111.11,15.55],[7.88,30.35,-0.57,30.35],[7.88,29.85,-0.06,29.85],[-0.06,29.85,0.32,0.5],[6.96,28.4,7.03,23.53],[7.03,23.53,3.48,23.48],[3.48,23.48,3.41,28.35],[3.41,28.35,6.96,28.4],[7.88,30.35,8.27,0.0],[8.27,0.0,116.07,0.0],[116.07,0.0,110.91,30.35],[110.91,30.35,7.88,30.35],[8.38,29.85,8.76,0.5],[8.76,0.5,115.48,0.5],[115.48,0.5,110.48,29.85],[110.48,29.85,8.38,29.85],[44.57,29.85,44.65,23.85],[44.65,23.85,36.65,23.74],[36.65,23.74,36.57,29.74],[36.57,29.74,44.57,29.85],[78.32,27.93,78.34,25.93],[78.34,25.93,81.12,25.96],[81.12,25.96,81.09,27.96],[81.09,27.96,78.32,27.93],[88.95,28.81,88.97,27.61],[88.97,27.61,90.97,27.63],[90.97,27.63,90.95,28.83],[90.95,28.83,88.95,28.81],[73.96,26.88,64.71,26.76],[73.96,26.88,70.66,26.83],[70.66,26.83,70.64,28.2],[70.64,28.2,69.13,28.18],[69.12,28.97,69.13,28.18],[69.13,28.18,65.75,28.14],[65.75,28.14,65.76,26.77],[67.44,28.16,67.43,28.95],[67.43,28.95,69.12,28.97],[68.31,26.32,68.35,22.96],[68.35,22.96,68.84,22.97],[68.84,22.97,68.8,26.33],[69.13,28.18,69.12,28.97],[20.88,18.73,20.91,16.23],[20.91,16.23,26.91,16.31],[26.91,16.31,26.88,18.81],[26.88,18.81,20.88,18.73],[20.65,15.54,20.65,15.24],[20.65,15.24,15.08,15.25],[15.08,15.25,15.08,15.55],[15.08,15.55,20.65,15.54],[44.81,15.54,44.81,15.24],[44.81,15.24,39.25,15.25],[39.25,15.25,39.24,15.55],[39.24,15.55,44.81,15.54],[51.03,15.54,45.11,15.55],[51.03,15.24,45.11,15.25],[81.06,15.54,75.49,15.55],[81.06,15.24,75.49,15.25],[87.22,15.55,81.36,15.55],[87.23,15.24,81.36,15.25],[110.81,15.54,105.52,15.55],[110.81,15.24,105.52,15.25],[41.96,7.54,41.96,2.16],[41.96,2.16,31.96,2.16],[31.96,2.16,31.96,7.54],[31.96,7.54,41.96,7.54],[92.95,29.85,93.33,0.5],[8.75,1.7,78.75,1.7],[78.75,1.7,78.75,0.5],[78.75,0.5,8.75,0.5],[8.75,0.5,8.75,1.7],[17.99,19.38,18.04,15.73],[17.99,19.38,18.04,15.73],[18.04,15.73,20.04,15.75],[20.04,15.75,19.99,19.4],[19.99,19.4,17.99,19.38],[17.48,20.34,17.5,18.28],[17.5,18.28,20.5,18.31],[20.5,18.31,20.48,20.38],[20.48,20.38,17.48,20.34],[23.15,29.54,23.16,27.04],[23.16,27.04,28.16,27.04],[28.16,27.04,28.15,29.54],[28.15,29.54,23.15,29.54],[44.65,23.85,44.67,21.85],[44.67,21.85,36.68,21.74],[36.65,23.74,36.68,21.74],[87.44,7.31,87.53,0.81],[87.53,0.81,82.53,0.75],[82.53,0.75,82.44,7.25],[82.44,7.25,87.44,7.31],[60.36,4.41,60.36,8.41],[60.36,8.41,62.86,8.41],[62.86,8.41,62.86,4.41],[62.86,4.41,60.36,4.41],[36.44,28.51,36.48,25.51],[36.48,25.51,34.48,25.48],[34.48,25.48,34.44,28.48],[34.44,28.48,36.44,28.51],[15.15,29.54,15.16,27.04],[15.16,27.04,19.16,27.03],[19.16,27.03,19.15,29.54],[19.15,29.54,15.15,29.54],[19.15,29.54,19.16,27.04],[19.16,27.04,23.16,27.04],[23.16,27.04,23.15,29.54],[23.15,29.54,19.15,29.54],[11.15,29.54,11.16,27.04],[11.16,27.04,15.16,27.04],[15.16,27.04,15.15,29.54],[15.15,29.54,11.15,29.54],[1.95,23.22,1.99,20.22],[1.99,20.22,13.99,20.37],[13.99,20.37,13.95,23.37],[13.95,23.37,1.95,23.22],[30.89,7.03,30.83,2.54],[30.83,2.54,24.42,2.54],[24.42,2.54,24.48,7.03],[24.48,7.03,30.89,7.03],[14.27,12.25,14.31,9.25],[14.31,9.25,26.31,9.41],[26.31,9.41,26.27,12.41],[26.27,12.41,14.27,12.25],[23.96,6.98,23.9,2.49],[23.9,2.49,17.49,2.49],[17.49,2.49,17.55,6.98],[17.55,6.98,23.96,6.98],[16.95,6.91,16.88,2.42],[16.88,2.42,10.47,2.42],[10.47,2.42,10.53,6.91],[10.53,6.91,16.95,6.91],[73.97,26.39,73.96,26.88],[73.96,26.88,64.71,26.76],[64.71,26.76,64.72,26.27],[64.72,26.27,73.97,26.39],[62.77,26.73,53.52,26.61],[62.77,26.73,59.46,26.69],[59.46,26.69,59.45,28.05],[59.45,28.05,57.94,28.03],[57.94,28.03,57.93,28.82],[57.93,28.82,57.94,28.03],[57.94,28.03,54.55,27.99],[54.55,27.99,54.57,26.62],[56.24,28.01,56.23,28.8],[56.23,28.8,57.93,28.82],[62.77,26.73,53.52,26.61],[53.52,26.61,53.53,26.13],[53.53,26.13,62.78,26.25],[57.11,26.17,57.16,22.81],[57.16,22.81,57.65,22.82],[57.65,22.82,57.6,26.18],[55.24,4.34,55.24,8.34],[55.24,8.34,57.74,8.34],[57.74,8.34,57.74,4.34],[57.74,4.34,55.24,4.34],[50.12,4.28,50.12,8.28],[50.12,8.28,52.62,8.28],[52.62,8.28,52.62,4.28],[52.62,4.28,50.12,4.28],[45.0,4.21,45.0,8.21],[45.0,8.21,47.5,8.21],[47.5,8.21,47.5,4.21],[47.5,4.21,45.0,4.21],[34.13,31.08,34.18,27.22],[48.71,31.27,48.76,27.41],[63.72,31.46,63.77,27.61],[84.23,31.73,84.28,27.87],[90.04,31.8,90.09,27.95],[81.76,1.72,81.81,-2.13],[71.42,2.85,71.47,-1.01],[53.98,3.27,54.03,-0.58],[36.94,2.89,36.99,-0.97],[8.57,15.18,11.83,15.22],[50.68,1.69,58.47,1.79],[58.47,1.79,58.46,2.79],[58.46,2.79,50.67,2.69],[50.67,2.69,50.68,1.69],[82.74,29.19,86.44,29.24],[86.44,29.24,86.47,27.5],[86.47,27.5,82.76,27.45],[82.76,27.45,82.74,29.19],[78.75,2.01,64.75,1.83],[64.75,1.83,64.67,7.83],[64.67,7.83,78.67,8.01],[78.67,8.01,78.75,2.01],[67.67,7.87,67.75,1.87],[92.95,29.85,87.72,29.78],[87.72,29.78,87.79,24.25],[87.79,24.25,93.02,24.31],[93.02,24.31,92.95,29.85],[87.09,21.34,85.87,21.32],[85.87,21.32,85.9,19.07],[85.9,19.07,87.12,19.09],[87.12,19.09,87.09,21.34],[85.91,18.17,84.88,18.15],[84.88,18.15,84.82,22.73],[84.82,22.73,85.85,22.74],[85.85,22.74,85.91,18.17]];
const H = 7; // altura de muros estimada: pendiente de confirmar
const PIL = [14.95, 20.8, 27.05, 32.85, 39.05, 44.95, 51.15, 57.05, 63.25, 69.15, 75.35, 81.25, 87.45, 93.25, 99.55, 105.35, 110.95];
export const GRUPOS = { "Madera": "#C98A3C", "Metal": "#5F7389", "Pintura y lijado": "#3F9A86", "Ensamblaje": "#4E7300", "Almacén y logística": "#C9A400", "Instalaciones": "#8A6FB0" };
// f: p = del plano · c = confirmado por Rafa · a = aproximado (fotos)
// p: piezas [x1, x2, y1, y2, alto] · zona: suelo · sala: recinto translúcido · cil: [x, y, radio, alto]
export const ELEMENTOS = [
  { c: "MAQ-01", n: "Centro de mecanizado CNC", g: "Madera", f: "p", p: [[36.6,44.6,23.7,29.8,1.6],[36.7,44.7,21.7,23.8,0.9]] },
  { c: "PUESTO CNC", n: "Puesto del operario de CNC", g: "Madera", f: "p", p: [[34.4,36.5,25.5,28.5,1.0]] },
  { c: "MAQ-18", n: "Polipasto manual", g: "Madera", f: "a", p: [[43.9,44.3,19.6,20,3.5]] },
  { c: "MAQ-02", n: "Seccionadora horizontal", g: "Madera", f: "a", p: [[44.8,51.5,15.9,18.1,1.8],[45.3,51,18.1,21.9,0.9]] },
  { c: "MAQ-17", n: "Pluma con ventosa de vacío", g: "Madera", f: "a", p: [[52.2,52.6,20.6,21,4.2]], pluma: [52.4, 20.8] },
  { c: "MAQ-06", n: "Escuadradora (cuál de las dos, por confirmar)", g: "Madera", f: "p", p: [[53.5,62.8,26.1,26.7,0.9],[54.6,59.5,26.6,28.1,0.9],[56.2,57.9,28,28.8,0.9],[57.1,57.6,22.8,26.2,0.9]] },
  { c: "MAQ-03", n: "Escuadradora (cuál de las dos, por confirmar)", g: "Madera", f: "p", p: [[64.7,74,26.3,26.9,0.9],[65.7,70.7,26.8,28.2,0.9],[67.4,69.1,28.2,29,0.9],[68.3,68.8,23,26.3,0.9]] },
  { c: "MAQ-05", n: "Canteadora", g: "Madera", f: "p", p: [[78.3,81.1,25.9,28,1.3]] },
  { c: "MAQ-04", n: "Tupí", g: "Madera", f: "c", p: [[84.8,85.9,18.2,22.7,0.9],[85.9,87.1,19.1,21.3,0.9]] },
  { c: "SILO", n: "Silo de aspiración · 19 kW", g: "Instalaciones", f: "p", cil: [50.76,27.78,1.49,7.5] },
  { c: "MAQ-14", n: "Compresor (en su sala)", g: "Instalaciones", f: "p", p: [[89,91,27.6,28.8,1.6]], sala: [87.7,93,24.2,29.8,3] },
  { c: "CARGADOR", n: "Cargador de la carretilla · 40 kW", g: "Almacén y logística", f: "p", p: [[82.7,86.5,27.5,29.2,1.4]] },
  { c: "MAQ-15", n: "Carretilla elevadora (junto a su cargador)", g: "Almacén y logística", f: "a", p: [[83.4,85.6,25.4,26.6,1.2],[83.6,84.6,25.5,26.5,2.2]] },
  { c: "CERRAJERÍA", n: "Zona de cerrajería", g: "Metal", f: "p", zona: [32,42,2.2,7.5], grande: 1 },
  { c: "MAQ-09", n: "Curvadora", g: "Metal", f: "p", p: [[36.1,37.5,5.5,6.6,1.2]] },
  { c: "MAQ-07", n: "Soldadura MIG", g: "Metal", f: "p", p: [[34.4,35,3,3.8,0.9]] },
  { c: "MAQ-08", n: "Soldadura", g: "Metal", f: "a", p: [[35.4,36,3,3.8,0.9]] },
  { c: "MAQ-10", n: "Taladro de columna", g: "Metal", f: "a", p: [[39.6,40.3,6.2,6.9,1.8]] },
  { c: "MAQ-11", n: "Sierra de cinta para metal", g: "Metal", f: "a", p: [[38.6,40.8,3,3.8,1.3]] },
  { c: "P-1", n: "Puesto de ensamblaje 1", g: "Ensamblaje", f: "p", p: [[45,47.5,4.2,8.2,0.9]] },
  { c: "P-2", n: "Puesto de ensamblaje 2", g: "Ensamblaje", f: "p", p: [[50.1,52.6,4.3,8.3,0.9]] },
  { c: "P-3", n: "Puesto de ensamblaje 3", g: "Ensamblaje", f: "p", p: [[55.2,57.7,4.3,8.3,0.9]] },
  { c: "P-4", n: "Puesto de ensamblaje 4", g: "Ensamblaje", f: "p", p: [[60.4,62.9,4.4,8.4,0.9]] },
  { c: "MAQ-12", n: "Ingletadora (lateral de los bancos)", g: "Ensamblaje", f: "a", p: [[63.6,64.3,5,5.6,1]] },
  { c: "MAQ-13", n: "Ingletadora (lateral de los bancos)", g: "Ensamblaje", f: "a", p: [[63.6,64.3,7,7.6,1]] },
  { c: "CORTA PALO", n: "Máquina corta palo · 1,2 kW", g: "Ensamblaje", f: "p", p: [[50.7,58.5,1.7,2.8,1.0]] },
  { c: "BOX PINTURA", n: "Box de pintura", g: "Pintura y lijado", f: "p", sala: [64.7,67.7,1.8,7.9,3.2] },
  { c: "MAQ-16", n: "Cabina de pintura", g: "Pintura y lijado", f: "p", sala: [67.7,78.7,1.8,8,3.4] },
  { c: "LIJADO", n: "Zona de lijado", g: "Pintura y lijado", f: "p", sala: [82.4,87.5,0.7,7.3,3] },
  { c: "ESTANTERÍAS", n: "Estanterías", g: "Almacén y logística", f: "p", rack: 1, p: [[11.2,15.2,27,29.5,4.5],[15.2,19.2,27,29.5,4.5],[19.2,23.2,27,29.5,4.5],[23.2,28.2,27,29.5,4.5]] },
  { c: "PT-1", n: "Producto terminado 1", g: "Almacén y logística", f: "p", zona: [24.4,30.9,2.5,7] },
  { c: "PT-2", n: "Producto terminado 2", g: "Almacén y logística", f: "p", zona: [17.5,24,2.5,7] },
  { c: "PT-3", n: "Producto terminado 3", g: "Almacén y logística", f: "p", zona: [10.5,16.9,2.4,6.9] },
  { c: "CONTENEDOR", n: "Contenedor de 30 m²", g: "Almacén y logística", f: "p", p: [[20.9,26.9,16.2,18.8,2.6]] },
  { c: "ALMACÉN", n: "Almacenamiento · 744 m²", g: "Almacén y logística", f: "p", zona: [93.2,114.5,0.6,29.8], grande: 1 },
  { c: "ENTRADA", n: "Entrada de camiones (oficinas arriba)", g: "Almacén y logística", f: "p", zona: [0.2,7.9,0.6,29.8], grande: 1 }
];
const ORIGEN = { p: "Posición tomada del plano.", c: "Posición del plano, confirmada por Rafa.", a: "Posición aproximada (no está en el plano): por confirmar." };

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
    <p class="code n3d-nota">Plano de la nave de Getafe (116 × 30 m). Toca una máquina para ver su estado y abrir su ficha. La altura (7 m) es estimada.</p>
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
  const INI = [40, 70, 85];
  cam.position.set(...INI);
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
  S.add(franja(8.8, 78.8, 0.5, 1.7, 0x3aa35b, 0.55)); // pasillo de evacuación
  const pts = []; SEG.forEach(([a, b, c, e]) => { const [x1, z1] = P(a, b), [x2, z2] = P(c, e); pts.push(x1, 0.03, z1, x2, 0.03, z2); });
  const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  S.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x222222 })));
  const muroM = M(0xf2efe9, { transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
  [[-0.2,0,116.1,0],[116.1,0,110.9,30.4],[110.9,30.4,-0.6,30.4],[-0.6,30.4,-0.2,0],[8.1,0,8.1,30.4]].forEach(([x1, y1, x2, y2]) => {
    const [a, b] = P(x1, y1), [c, e] = P(x2, y2); const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(c - a, e - b), H), muroM);
    m.position.set((a + c) / 2, H / 2, (b + e) / 2); m.rotation.y = -Math.atan2(e - b, c - a); S.add(m); });
  const pilM = M(0xeeeeee);
  PIL.forEach(x => { const [a, b] = P(x, 15.35); const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, H + 1.2, 0.35), pilM); m.position.set(a, (H + 1.2) / 2, b); m.castShadow = true; S.add(m); });
  const arcoM = new THREE.LineBasicMaterial({ color: 0x8b98a6 });
  [8.4, ...PIL, 115].forEach(x => [[0.5, 15.35], [15.35, 29.9]].forEach(([y1, y2]) => {
    const xx = Math.min(x, 116 - (y1 + y2) / 2 * 0.17), q = [];
    for (let i = 0; i <= 24; i++) { const u = i / 24; const [a, b] = P(xx, y1 + (y2 - y1) * u); q.push(new THREE.Vector3(a, H + 2.2 * Math.sin(Math.PI * u), b)); }
    S.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(q), arcoM)); }));

  // Rótulos de tamaño fijo en pantalla
  const etqs = []; let etqOn = true;
  const etiqueta = (txt, col, big) => {
    const c = document.createElement("canvas"), g = c.getContext("2d"), f = big ? 44 : 32, font = `600 ${f}px "Source Sans 3", Arial, sans-serif`;
    g.font = font; c.width = Math.ceil(g.measureText(txt).width) + 24; c.height = f + 18; g.font = font;
    g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#fff"; g.textBaseline = "middle"; g.fillText(txt, 12, c.height / 2 + 1);
    const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false }));
    sp.userData = { wh: [c.width, c.height], big: !!big }; sp.renderOrder = 10; etqs.push(sp); return sp;
  };
  const escala = () => { const h = v.clientHeight || 600; etqs.forEach(s => { const [w, hh] = s.userData.wh, k = (s.userData.big ? 0.4 : 0.34) / h; s.scale.set(w * k, hh * k, 1); }); };
  const tmp = new THREE.Vector3();
  const verEtq = () => etqs.forEach(s => { s.visible = etqOn && (s.userData.big || cam.position.distanceTo(s.getWorldPosition(tmp)) < 48); });

  const COL_EST = { bad: 0xe62643, warn: 0xe8a33d };
  const objs = [];
  const caja = (g, [x1, x2, y1, y2, h], mat, y0) => { const [a, b] = P(x1, y1), [c, e] = P(x2, y2); const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(c - a), h, Math.abs(e - b)), mat); m.position.set((a + c) / 2, (y0 || 0) + h / 2, (b + e) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  ELEMENTOS.forEach(el => {
    const m = porCod.get(el.c), est = m ? estadoColor(estadoDe(m, d.act)) : "ok";
    const g = new THREE.Group(), hit = [], aprox = el.f === "a";
    const base = new THREE.Color(COL_EST[est] || GRUPOS[el.g]);
    const mat = M(est === "ok" ? base.clone().multiplyScalar(0.85) : base, aprox ? { transparent: true, opacity: 0.7 } : {});
    let top = 0;
    if (el.p) el.p.forEach(pp => { hit.push(caja(g, pp, el.rack ? M(0xd2552b) : mat)); top = Math.max(top, pp[4]); });
    if (el.rack) el.p.forEach(([x1, x2, y1, y2, h]) => [1, 2, 3].forEach(k => caja(g, [x1 + 0.1, x2 - 0.1, y1 + 0.1, y2 - 0.1, 0.5], M(0xcfae7d), h * k / 3.4)));
    if (el.zona) { const [x1, x2, y1, y2] = el.zona; const z = franja(x1, x2, y1, y2, base, 0.3, 0.02); g.add(z); hit.push(z); top = 0.2; }
    if (el.sala) { const [x1, x2, y1, y2, h] = el.sala; const sm = caja(g, [x1, x2, y1, y2, h], M(base, { transparent: true, opacity: 0.4, depthWrite: false })); sm.castShadow = false; hit.push(sm);
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(sm.geometry), new THREE.LineBasicMaterial({ color: base.clone().multiplyScalar(0.6) })); ed.position.copy(sm.position); g.add(ed); top = Math.max(top, h); }
    if (el.cil) { const [x, y, r, h] = el.cil; const [a, b] = P(x, y); const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28), M(0xb9c0c7, { metalness: 0.4, roughness: 0.4 })); c.position.set(a, h / 2, b); c.castShadow = true; g.add(c); hit.push(c); top = h; }
    if (el.pluma) { const [a, b] = P(...el.pluma); const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 5), M(0xf0a020)); arm.position.set(a + 0.6, 4.1, b + 2.2); g.add(arm); hit.push(arm); }
    const ctr = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
    const l = etiqueta(el.c, est === "bad" ? "#E62643" : aprox ? "#55606B" : "#131E29", !!el.grande); l.position.set(ctr.x, Math.max(top, 0.3) + 1.2, ctr.z); g.add(l);
    g.userData = { el, m, est, hit, ctr }; S.add(g); objs.push(g);
  });
  const calle = etiqueta("CALLE HERREROS", "#55606B", true); { const [a, b] = P(-15, 15); calle.position.set(a, 0.5, b); } S.add(calle);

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
  root.querySelector("#n3d_in").onclick = () => { vuela(INI); elegir(null); };
  root.querySelector("#n3d_pl").onclick = () => vuela([0, 115, 0.01]);
  const bEt = root.querySelector("#n3d_et"); bEt.onclick = () => { etqOn = !etqOn; bEt.textContent = etqOn ? "Ocultar rótulos" : "Mostrar rótulos"; };
  // Ir a una máquina desde fuera (p. ej. #/mant/nave/MAQ-05)
  const enfoca = cod => { const g = objs.find(o => o.userData.el.c === cod); if (!g) return; const c = g.userData.ctr; elegir(g); vuela([c.x + 9, 13, c.z + 16], [c.x, 0, c.z]); };
  const loop = () => {
    if (!cv.isConnected) { ro.disconnect(); ctl.dispose(); R.dispose(); return; } // se salió de la pantalla
    ctl.update(); verEtq(); R.render(S, cam); requestAnimationFrame(loop);
  };
  resize(); loop();
  return { enfoca };
}
