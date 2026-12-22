// Menú general: todas las secciones de Roubo agrupadas por área. Cada perfil ve solo las suyas.
// Tablero por áreas: cada sección es una tarjeta con su descripción (en móvil, cuadrícula de iconos sin descripción) y hay un buscador.
// Algunas secciones muestran un dato vivo: solo el más urgente (vencidos, en riesgo, por revisar…).
const V = new URL(import.meta.url).search;
const { semaforo } = await import("./estados.js" + V);
const T = await import("./tareas-lib.js" + V);

// Iconos de línea (mismo estilo que la barra inferior)
const P = {
  escanear: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>',
  contactos: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M7.5 17c.8-2 2.5-3 4.5-3s3.7 1 4.5 3M2 7h2M2 12h2M2 17h2"/>',
  tareas: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11"/><circle cx="5" cy="18" r="1.6"/>',
  acuerdos: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  proyectos: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  plan: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  muelle: '<path d="M3 17h13V7H3zM16 10h3l2 3v4h-5"/><circle cx="7" cy="18" r="1.6"/><circle cx="18" cy="18" r="1.6"/>',
  historial: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pulso: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  mant: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  inventario: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  incidencias: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  calculadora: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18M12 3v18"/>',
  tv: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  compras: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h8"/>',
  cartera: '<path d="M3 7h18v13H3z"/><path d="M16 7V4H8v3M3 12h18"/>',
  indicadores: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  horas: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  usuarios: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c1-3.5 3.8-5.5 7-5.5s6 2 7 5.5"/><path d="M16 4a3.5 3.5 0 0 1 0 7M18 14.5c2 .7 3.3 2.6 4 5.5"/>',
  perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
};
// Nombre corto para la cuadrícula del móvil (los que no caben enteros)
const CORTO = { historial: "Historial", pulso: "Pulso", incidencias: "Incidencias", calculadora: "Calculadora", tv: "Pantalla TV" };
// Reparto en columnas en ordenador (en móvil salen seguidas, en el orden de AREAS); Ajustes va debajo, en una tira
const COLS = [["Mi día", "Administración"], ["Producción", "Dirección"], ["Fábrica"]];
const norm = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const icon = k => `<svg class="mn-ic" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;

export function vMenu(ctx) {
  const { $app, S, sb, can, esc, stats } = ctx;
  const sa = !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);
  // Áreas y secciones: [clave, nombre, para qué sirve, ruta, ¿la ve este perfil?]
  const AREAS = [
    ["Mi día", [
      ["escanear", "Escanear", "Marca el avance de una pieza o carga el camión leyendo su QR.", "#/escanear", can("escaner")],
      ["tareas", "Mis tareas", "Lo que tienes que hacer: tus tareas y los acuerdos del Pulso en los que participas.", "#/tareas", true],
      ["acuerdos", "Acuerdos", "Acciones que salen del Pulso de fábrica: quién, qué y para cuándo.", "#/panel/acuerdos", can("panel")],
    ]],
    ["Producción", [
      ["proyectos", "Proyectos", "Estado de cada proyecto, qué falta y quién lo resuelve.", "#/", true],
      ["plan", "Planificación", "Calendario de proyectos y del personal: montajes, viajes y ausencias.", "#/plan", true],
      ["muelle", "Muelle", "Cargas, descargas y llegadas de material por día.", "#/muelle", can("muelleVer")],
      ["historial", "Historial de producción", "Cada avance marcado en taller, con la hora y quién lo hizo.", "#/historial", can("historial")],
    ]],
    ["Fábrica", [
      ["pulso", "Pulso de fábrica", "La reunión diaria de 15 minutos: asistencia, situación y riesgos.", "#/panel/reunion", can("panel")],
      ["mant", "Mantenimiento", "Máquinas, revisiones y actuaciones, con su coste.", "#/mant", can("mant")],
      ["inventario", "Inventario", "Material de almacén: entradas, salidas y reservas por proyecto.", "#/inventario", can("invVer")],
      ["incidencias", "Incidencias y aprendizajes", "Lo que falló en cada proyecto y cómo evitarlo la próxima vez.", "#/incidencias", can("incidVer")],
      ["calculadora", "Calculadora de paneles", "Aprovechamiento de tableros y desperdicio del corte.", "#/melamina", can("calculadora")],
      ["tv", "Pantalla de taller (TV)", "La planificación a pantalla completa para la TV del taller.", "#/tv", true],
    ]],
    ["Administración", [
      ["compras", "Compras", "Facturas de proveedores, revisión e imputación a proyectos.", "#/compras", can("compras")],
      ["contactos", "Contactos", "Clientes y proveedores: datos de empresa y personas de contacto.", "#/contactos", can("contactos")],
      ["cartera", "Cartera", "Venta y coste por proyecto, sincronizada con el Excel de planificación.", "#/cartera", can("cartera")],
    ]],
    ["Dirección", [
      ["indicadores", "Indicadores", "Proyectos activos, saturación del taller y próximas cargas.", "#/panel", can("panel")],
      ["horas", "Horas extra", sa ? "Registro y validación del día, y resumen del mes por persona." : "Registro y validación de las horas extra del día.", "#/plan/horas", can("horasExtra")],
    ]],
    ["Ajustes", [
      ["usuarios", "Usuarios", "Quién entra en Roubo y con qué perfil.", "#/usuarios", can("usuarios")],
      ["perfil", "Mi perfil", "Tu nombre, tu ficha y tu contraseña.", "#perfil", true],
    ]],
  ].map(([t, it]) => [t, it.filter(x => x[4])]).filter(([, it]) => it.length);

  // Dato vivo que ya está en memoria: proyectos en riesgo (misma regla que Proyectos y Panel)
  const act = S.proyectos.filter(p => p.estado !== "Cerrado" && !p.archivado && ((p.estado_com || "Confirmado") === "Confirmado" || (p.estado_com === "Pendiente" && p.fecha_carga)));
  const nRiesgo = act.filter(p => semaforo(p, stats(p.id)).n === "rojo").length;

  const dato = (n, txt, tono = "") => `<i class="${tono}"><b>${n.toLocaleString("es-ES")}</b><span> ${txt}</span></i>`;
  const fila = ([k, t, d, h]) => `<a class="mn-it" href="${h}" data-k="${k}">${icon(k)}<span class="mn-n">${CORTO[k] ? `<span class="mn-l">${esc(t)}</span><span class="mn-c">${esc(CORTO[k])}</span>` : esc(t)}</span><span class="mn-dato" id="mn_${k}">${k === "proyectos" && nRiesgo ? dato(nRiesgo, "en riesgo", "rojo") : ""}</span><span class="mn-d">${esc(d)}</span></a>`;
  const area = ([t, it]) => `<section class="mn-area${t === "Ajustes" ? " mn-tira" : ""}" style="order:${AREAS.findIndex(a => a[0] === t)}"><h2>${esc(t)}</h2><div class="mn-its">${it.map(fila).join("")}</div></section>`;
  const cols = COLS.map(c => AREAS.filter(([t]) => c.includes(t))).filter(c => c.length);
  $app.innerHTML = `<div class="mn">
    <div class="mn-cab"><h1>Menú</h1><label class="mn-bus"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/></svg><input id="mn_q" type="search" placeholder="Buscar sección" aria-label="Buscar sección" autocomplete="off" enterkeyhint="go"></label></div>
    <p class="mn-nada" id="mn_nada" role="status" hidden>Ninguna sección se llama así.</p>
    <div class="mn-cols">${cols.map(c => `<div class="mn-col">${c.map(area).join("")}</div>`).join("")}${AREAS.filter(([t]) => t === "Ajustes").map(area).join("")}</div>
  </div>`;

  // Buscador: filtra por nombre, descripción o área, sin tildes; Intro abre la primera que quede
  const q = document.getElementById("mn_q"), txt = new Map(AREAS.flatMap(([a, it]) => it.map(([k, t, d]) => [k, norm(`${t} ${d} ${a}`)])));
  const its = [...$app.querySelectorAll(".mn-it")];
  q.oninput = () => {
    const b = norm(q.value);
    its.forEach(a => a.hidden = !txt.get(a.dataset.k).includes(b));
    $app.querySelectorAll(".mn-area,.mn-col").forEach(s => s.hidden = !s.querySelector(".mn-it:not([hidden])"));
    document.getElementById("mn_nada").hidden = its.some(a => !a.hidden);
  };
  q.onkeydown = e => {
    if (e.key !== "Enter" || !q.value.trim()) return;
    const b = norm(q.value), vis = its.filter(a => !a.hidden);
    const a = vis.find(x => norm(x.querySelector(".mn-n").textContent).includes(b)) || vis[0];
    if (a) a.click();
  };

  // «Mi perfil» abre la ficha del usuario (la misma que el botón de la cabecera)
  const mp = $app.querySelector('[data-k="perfil"]');
  if (mp) mp.onclick = e => { e.preventDefault(); const b = document.getElementById("hperfil"); if (b) b.click(); };

  // Facturas por revisar: misma regla que la pestaña «Pendientes de revisión» (todo lo no validado)
  // Datos vivos que hay que pedir a la base de datos (no bloquean la pantalla)
  const pon = (k, html) => { const el = document.getElementById("mn_" + k); if (el) el.innerHTML = html; };
  if (can("compras")) sb.from("compras_facturas").select("id", { count: "exact", head: true }).neq("estado", "Validada")
    .then(({ count, error }) => { if (!error && count) pon("compras", dato(count, "por revisar", "ambar")); }, () => { });
  // Horas extra: partes sin validar, solo para sus revisores (mismo criterio que el aviso de Proyectos)
  if (can("horasExtra") && !S.verComo && S.horasRev && S.horasRev.length) import("./horas.js" + V).then(m => m.pendientesHoras(ctx))
    .then(p => { const n = p.reduce((a, x) => a + x.pen.length, 0); if (n) pon("horas", dato(n, "por validar", "ambar")); }).catch(() => { });
  sb.from("acuerdos").select("*").eq("estado", "abierto")
    .then(({ data, error }) => {
      if (error || !data) return;
      const hoy = new Date().toLocaleDateString("sv-SE"), vence = a => a.fecha_limite && a.fecha_limite < hoy;
      const pinta = (k, l, abiertas, vencida) => { const v = l.filter(vence).length; if (l.length) pon(k, v ? dato(v, vencida + (v > 1 ? "s" : ""), "rojo") : dato(l.length, abiertas + (l.length > 1 ? "s" : ""))); };
      if (can("panel")) pinta("acuerdos", data.filter(a => a.origen !== "personal"), "abierto", "vencido");
      const mias = T.misClaves(S.perfilReal || S.perfil, S.operarios || []);
      pinta("tareas", data.filter(a => T.esMia(a, mias, S.user && S.user.id)), "abierta", "vencida");
    }, () => { });
}
