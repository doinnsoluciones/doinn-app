// Menú general: todas las secciones de Roubo agrupadas por área. Cada perfil ve solo las suyas.
// Tablero por áreas: cada sección es una tarjeta con su descripción (en móvil, cuadrícula de iconos sin descripción) y hay un buscador.
// Algunas secciones muestran un dato vivo: solo el más urgente (vencidos, en riesgo, por revisar…).
const V = new URL(import.meta.url).search;
const { semaforo } = await import("./estados.js" + V);
const T = await import("./tareas-lib.js" + V);
const { P, areas } = await import("./secciones.js" + V);

// Nombre corto para la cuadrícula del móvil (los que no caben enteros)
const CORTO = { historial: "Historial", pulso: "Pulso", incidencias: "Incidencias", calculadora: "Calculadora", tv: "Pantalla TV" };
// Reparto en columnas en ordenador (en móvil salen seguidas, en el orden de AREAS); Ajustes va debajo, en una tira
const COLS = [["Mi día", "Administración"], ["Producción", "Dirección"], ["Fábrica"]];
const norm = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const icon = k => `<svg class="mn-ic" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;

export function vMenu(ctx) {
  const { $app, S, sb, can, esc, stats } = ctx;
  const sa = !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);
  const AREAS = areas(can, sa);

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
