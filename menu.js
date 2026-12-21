// Menú general: todas las secciones de Roubo agrupadas por área. Cada perfil ve solo las suyas.
// Algunas tarjetas muestran un dato vivo (proyectos en riesgo, facturas por revisar, acuerdos abiertos).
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

  const card = ([k, t, d, h]) => `<a class="mn-card" href="${h}" data-k="${k}">${icon(k)}<span class="mn-tx"><b>${esc(t)}</b><span>${esc(d)}</span><span class="mn-dato" id="mn_${k}">${k === "proyectos" && nRiesgo ? `<i class="rojo">${nRiesgo} en riesgo</i>` : ""}</span></span></a>`;
  $app.innerHTML = `<div class="mn">
    <h1>Menú</h1>
    <p class="hint">Todas las secciones de Roubo que puedes usar, agrupadas por área.</p>
    ${AREAS.map(([t, it]) => `<section class="mn-area"><h2>${esc(t)}</h2><div class="mn-grid">${it.map(card).join("")}</div></section>`).join("")}
  </div>`;

  // «Mi perfil» abre la ficha del usuario (la misma que el botón de la cabecera)
  const mp = $app.querySelector('[data-k="perfil"]');
  if (mp) mp.onclick = e => { e.preventDefault(); const b = document.getElementById("hperfil"); if (b) b.click(); };

  // Facturas por revisar: misma regla que la pestaña «Pendientes de revisión» (todo lo no validado)
  // Datos vivos que hay que pedir a la base de datos (no bloquean la pantalla)
  const pon = (k, html) => { const el = document.getElementById("mn_" + k); if (el) el.innerHTML = html; };
  if (can("compras")) sb.from("compras_facturas").select("id", { count: "exact", head: true }).neq("estado", "Validada")
    .then(({ count, error }) => { if (!error && count) pon("compras", `<i class="ambar">${count.toLocaleString("es-ES")} por revisar</i>`); }, () => { });
  sb.from("acuerdos").select("*").eq("estado", "abierto")
    .then(({ data, error }) => {
      if (error || !data) return;
      const hoy = new Date().toLocaleDateString("sv-SE"), vence = a => a.fecha_limite && a.fecha_limite < hoy;
      const dato = (l, txt) => `<i>${l.length} ${txt}</i>${l.filter(vence).length ? `<i class="rojo">${l.filter(vence).length} vencida${l.filter(vence).length > 1 ? "s" : ""}</i>` : ""}`;
      const pulso = data.filter(a => a.origen !== "personal");
      if (can("panel") && pulso.length) pon("acuerdos", dato(pulso, "abiertos").replace(/vencida/g, "vencido"));
      const mias = T.misClaves(S.perfilReal || S.perfil, S.operarios || []), mis = data.filter(a => T.esMia(a, mias, S.user && S.user.id));
      if (mis.length) pon("tareas", dato(mis, mis.length > 1 ? "abiertas" : "abierta"));
    }, () => { });
}
