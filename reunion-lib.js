// Reunión diaria: funciones puras (sin DOM ni base de datos) para el reparto de personal, la regla de montaje,
// el día laborable anterior, los acuerdos y la puntualidad. Se usan en reunion.js y en tests/reunion.test.mjs.

const pd = s => new Date(s + "T12:00:00Z");
export const iso = d => d.toISOString().slice(0, 10);
export const suma = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const isoLocal = (d = new Date()) => d.toLocaleDateString("sv-SE");
export const esLaborable = (s, festivos = new Set()) => ![0, 6].includes(pd(s).getUTCDay()) && !festivos.has(s);
export const diaAnterior = (s, festivos = new Set()) => { let d = suma(s, -1); for (let i = 0; i < 15 && !esLaborable(d, festivos); i++) d = suma(d, -1); return d; };
export const diaSiguiente = (s, festivos = new Set()) => { let d = suma(s, 1); for (let i = 0; i < 15 && !esLaborable(d, festivos); i++) d = suma(d, 1); return d; };

// Códigos de jornada (los mismos que la Planificación)
export const AUSENCIA = new Set(["VA", "BA", "LIC", "SJ", "ND", "LB"]);
export const MONTAJE = new Set(["MO", "DM", "VI", "VV", "PV"]);
export const FASES_MONTAJE = new Set(["Montaje", "Desmontaje"]);

// Dónde está cada persona en un día. Prioridad: ausencia > jornada de montaje > asignación de montaje > fábrica.
// Los días de fábrica no se marcan, así que «fábrica» es lo que sobra.
export function ubicaPersona(o, fecha, jornadas = [], asignaciones = []) {
  const j = jornadas.find(x => x.operario_id === o.id && x.fecha === fecha);
  const cod = j && (j.codigo === "PV" ? "MO" : j.codigo);
  if (cod && AUSENCIA.has(cod)) return { donde: "ausente", cod, pid: null };
  if (cod && MONTAJE.has(cod)) return { donde: "montaje", cod, pid: j.proyecto_id || null };
  const a = asignaciones.find(x => x.operario_id === o.id && x.fecha_inicio <= fecha && x.fecha_fin >= fecha && FASES_MONTAJE.has(x.fase));
  if (a) return { donde: "montaje", cod: a.fase === "Desmontaje" ? "DM" : "MO", pid: a.proyecto_id || null };
  if (cod === "RE" || cod === "FO") return { donde: "otros", cod, pid: j.proyecto_id || null };
  return { donde: "fabrica", cod: cod || null, pid: null };
}

// Reparto del personal en un día: fijos de Doinn (grupo Taller) frente a externos y subcontratas
export function repartoPersonal({ operarios = [], jornadas = [], asignaciones = [], fecha, proyectos = [] }) {
  const activos = operarios.filter(o => o.activo !== false);
  const fijos = activos.filter(o => o.grupo === "Taller");
  const ext = activos.filter(o => o.grupo === "Externos" || o.grupo === "Subcontratas");
  const R = { fecha, fijos: { fabrica: [], montaje: [], ausente: [], otros: [] }, porProyecto: new Map() };
  const pr = pid => { if (!R.porProyecto.has(pid)) R.porProyecto.set(pid, { pid, fijos: [], externos: [] }); return R.porProyecto.get(pid); };
  fijos.forEach(o => { const u = ubicaPersona(o, fecha, jornadas, asignaciones); R.fijos[u.donde].push({ o, ...u }); if (u.donde === "montaje") pr(u.pid || 0).fijos.push(o); });
  ext.forEach(o => { const u = ubicaPersona(o, fecha, jornadas, asignaciones); if (u.donde === "montaje") pr(u.pid || 0).externos.push(o); });
  const P = new Map(proyectos.map(p => [p.id, p]));
  R.montajes = [...R.porProyecto.values()].map(m => {
    const p = P.get(m.pid) || null, grande = !!(p && p.montaje_grande), max = grande ? 2 : 1;
    return { ...m, p, grande, max, exceso: m.pid ? Math.max(0, m.fijos.length - max) : 0, sinProyecto: !m.pid };
  }).sort((a, b) => b.exceso - a.exceso || (a.p ? a.p.nombre : "~").localeCompare(b.p ? b.p.nombre : "~", "es"));
  R.exceso = R.montajes.reduce((a, m) => a + m.exceso, 0);
  R.total = fijos.length;
  return R;
}

// Externos y subcontratas en un día. «lista»: a quién se le pasa asistencia en fábrica; «fuera»: en montaje o ausentes según Planificación.
// Los Externos se esperan en fábrica salvo que se marque otra cosa; las Subcontratas, solo si están planificadas en fábrica ese día.
// Quien ya tiene marca sale siempre, aunque luego cambie la planificación o se desactive. «otras»: subcontratas que se pueden añadir a mano.
export function externosDia({ operarios = [], jornadas = [], asignaciones = [], marcas = [], fecha }) {
  const con = new Set(marcas.filter(m => m.fecha === fecha).map(m => m.operario_id)), R = { lista: [], fuera: [], otras: [] };
  operarios.filter(o => ["Externos", "Subcontratas"].includes(o.grupo) && (o.activo !== false || con.has(o.id))).forEach(o => {
    const u = ubicaPersona(o, fecha, jornadas, asignaciones), sub = o.grupo === "Subcontratas";
    const enFabrica = u.donde === "fabrica" || u.donde === "otros";
    const plan = !!u.cod || asignaciones.some(a => a.operario_id === o.id && a.fase === "Fábrica" && a.fecha_inicio <= fecha && a.fecha_fin >= fecha);
    if (con.has(o.id) || (enFabrica && (!sub || plan))) R.lista.push({ o, ...u });
    else if (!enFabrica) R.fuera.push({ o, ...u });
    if (sub && !con.has(o.id) && !R.lista.some(x => x.o === o)) R.otras.push(o);
  });
  const ord = (a, b) => (a.grupo === "Subcontratas") - (b.grupo === "Subcontratas") || a.nombre.localeCompare(b.nombre, "es", { numeric: true });
  R.lista.sort((a, b) => ord(a.o, b.o)); R.fuera.sort((a, b) => ord(a.o, b.o)); R.otras.sort(ord);
  return R;
}

// Acuerdos: estado visible según la fecha límite
export function estadoAcuerdo(a, hoy) {
  if (a.estado === "hecho") return a.cerrado_en && a.fecha_limite && a.cerrado_en > a.fecha_limite ? "hecho tarde" : "hecho";
  if (a.estado === "descartado") return "descartado";
  if (a.estado === "reserva") return "en cartera";
  if (!a.fecha_limite) return "abierto";
  return a.fecha_limite < hoy ? "vencido" : a.fecha_limite === hoy ? "hoy" : "abierto";
}
export function cumplimientoAcuerdos(acuerdos, desde) {
  const l = acuerdos.filter(a => a.estado !== "descartado" && a.fecha_limite && a.fecha_limite >= desde && (a.estado === "hecho" || a.fecha_limite < isoLocal()));
  const ok = l.filter(a => a.estado === "hecho" && (!a.cerrado_en || a.cerrado_en <= a.fecha_limite)).length;
  return { n: l.length, ok, pct: l.length ? Math.round(100 * ok / l.length) : null };
}

// Puntualidad y duración (solo la ve el superadmin)
export function puntualidad(asistencia = [], asistentes = []) {
  return asistentes.map(s => {
    const f = asistencia.filter(x => x.asistente_id === s.id), n = f.length, c = e => f.filter(x => x.estado === e).length;
    const aTiempo = c("presente"), tarde = c("tarde"), aus = c("ausente"), just = c("justificado");
    const exigibles = n - just;
    return { s, n, aTiempo, tarde, aus, just, pct: exigibles ? Math.round(100 * aTiempo / exigibles) : null };
  });
}
export function duraciones(dias = [], max = 15) {
  const d = dias.filter(x => x.cerrada && x.duracion_min != null);
  return { n: d.length, media: d.length ? Math.round(d.reduce((a, x) => a + x.duracion_min, 0) / d.length) : null, enTiempo: d.filter(x => x.duracion_min <= max).length };
}

// Foto de KPIs que se guarda al cerrar la reunión
export function fotoKpi({ fabAyer = 0, cargAyer = 0, cargasPrev = 0, cargasOk = 0, rojos = 0, ambar7 = 0, inc = 0, reparto = null, acuerdos = [], hoy }) {
  return {
    fab_ayer: fabAyer, carg_ayer: cargAyer, cargas_prev_ayer: cargasPrev, cargas_ok_ayer: cargasOk, rojos, ambar7, inc_abiertas: inc,
    fijos_total: reparto ? reparto.total : null, fijos_fabrica: reparto ? reparto.fijos.fabrica.length : null, fijos_montaje: reparto ? reparto.fijos.montaje.length : null,
    fijos_ausentes: reparto ? reparto.fijos.ausente.length : null, exceso_montaje: reparto ? reparto.exceso : null,
    acuerdos_abiertos: acuerdos.filter(a => a.estado === "abierto").length, acuerdos_vencidos: acuerdos.filter(a => estadoAcuerdo(a, hoy) === "vencido").length,
  };
}

// Cartera de acciones: acuerdos en reserva (estado «reserva») que se activan en un pulso cuando se crea conveniente
export const carteraHTML = (items, { esc, fd, P, edita, lim, nombres = [], abierta = false }) => `<details class="rn-cart" ${abierta ? "open" : ""}><summary><b>Cartera de acciones</b> <small class="code">${items.length} en reserva · se activan cuando convenga</small></summary>
  ${items.length ? items.map(a => { const p = P.get(a.proyecto_id); return `<div class="lrow rn-ac" data-cart="${a.id}"><div style="flex:1"><b>${esc(a.texto)}</b><div class="code">${esc(a.responsable || "Sin responsable")}${(a.implicados || []).length ? " · Implicados: " + esc(a.implicados.join(", ")) : ""}${p ? " · " + esc(p.nombre) : ""} · en cartera desde ${fd(a.cartera_desde || a.creado)}</div>
    ${edita ? `<div class="cart-act" hidden><input class="ca-r" list="ca_rl" placeholder="Responsable" value="${esc(a.responsable || "")}"><label class="code ac-fo">Fecha objetivo <input class="ca-d" type="date" value="${lim || ""}"></label><button class="btn lime sm" data-cok="${a.id}">Activar ahora</button><button class="link" type="button" data-cno>Cancelar</button></div>` : ""}</div>
    ${edita ? `<div class="r rn-ch"><button class="btn ghost sm" data-ed="${a.id}">Editar</button><button class="btn sm" data-cact="${a.id}">Activar</button><button class="btn ghost sm" data-cdes="${a.id}">Descartar</button></div>` : ""}</div>`; }).join("") : `<div class="code" style="padding:8px 0">No hay acciones en reserva. Al crear un acuerdo, marca «Guardar en la cartera» para dejarlo aquí sin activarlo.</div>`}
  ${edita ? `<datalist id="ca_rl">${nombres.map(n => `<option value="${esc(n)}">`).join("")}</datalist>` : ""}</details>`;
export function carteraBind(root, { sb, hoy, toast, onCambio }) {
  root.querySelectorAll("[data-cact]").forEach(b => b.onclick = () => { const f = root.querySelector(`[data-cart="${b.dataset.cact}"] .cart-act`); if (f) { f.hidden = !f.hidden; if (!f.hidden) f.querySelector(".ca-r").focus(); } });
  root.querySelectorAll("[data-cno]").forEach(b => b.onclick = () => { b.closest(".cart-act").hidden = true; });
  root.querySelectorAll("[data-cok]").forEach(b => b.onclick = async () => {
    const f = b.closest(".cart-act"), id = +b.dataset.cok;
    const c = { estado: "abierto", responsable: f.querySelector(".ca-r").value.trim() || null, fecha_limite: f.querySelector(".ca-d").value || null, creado: hoy, cerrado_en: null, actualizado: new Date().toISOString() };
    const { error } = await sb.from("acuerdos").update(c).eq("id", id);
    if (error) return toast("No se pudo activar: " + error.message);
    toast("Acción activada: ya es un acuerdo abierto"); onCambio(id, c);
  });
  root.querySelectorAll("[data-cdes]").forEach(b => b.onclick = async () => {
    if (!confirm("¿Descartar esta acción de la cartera?")) return;
    const id = +b.dataset.cdes, c = { estado: "descartado", cerrado_en: hoy, actualizado: new Date().toISOString() };
    const { error } = await sb.from("acuerdos").update(c).eq("id", id);
    if (error) return toast("No se pudo descartar: " + error.message);
    onCambio(id, c);
  });
}
// Casilla del formulario de acuerdos: guardarlo en la cartera en lugar de activarlo
export const carteraCheck = () => `<label class="code" style="grid-column:1/-1;display:flex;align-items:center;gap:6px"><input type="checkbox" class="ac-cart" style="width:16px;height:16px"> Guardar en la cartera de acciones (sin activar: se activará en un pulso cuando convenga)</label>`;
export const filaCartera = (fila, root, hoy) => { const c = root.querySelector(".ac-cart"); return c && c.checked ? { ...fila, estado: "reserva", fecha_limite: null, cartera_desde: hoy } : fila; };

// Barra de pestañas del Panel (la misma en todas las pantallas)
export const pnav = (S, on, mes = "") => {
  const dir = !!(S && S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);
  const a = (k, h, t) => `<a ${on === k ? 'class="on" ' : ""}href="${h}">${t}</a>`;
  return `<div class="pnav"><div class="seg2">${esPcTaller(S && S.perfil) ? "" : a("panel", "#/panel", "Producción")}${dir ? a("direccion", "#/panel/direccion" + (mes ? "/" + mes : ""), "Dirección") : ""}${puedeReunion(S) ? a("reunion", "#/panel/reunion", "Pulso de fábrica") : ""}${a("acuerdos", "#/panel/acuerdos", "Acuerdos")}</div></div>`;
};

// Cuenta compartida del PC de taller: Logística limitada a Planificación y Pulso (columna paginas)
export const esPcTaller = p => !!p && p.perfil === "logistica" && Array.isArray(p.paginas) && p.paginas.join() === "plan,pulso";
export const rutaPcTaller = hash => /^#\/(plan(\/(proyectos|personal)(\/[\d-]*)?)?|panel\/(reunion(\/(historial|\d{4}-\d{2}-\d{2}))?|acuerdos))\/?$/.test(hash);

// Quién ve la pestaña: SuperAdmin, OT, encargado, team leader y logística (perfil aprobado)
export const ROLES_REUNION = ["ot", "encargado", "team_leader", "logistica"];
export const puedeReunion = S => { const p = S && S.perfil; if (!p || !p.aprobado) return false; const pf = p.perfil || (p.rol === "superadmin" ? "superadmin" : null); return p.rol === "superadmin" || pf === "superadmin" || ROLES_REUNION.includes(pf); };

// Personas implicadas en un acuerdo: desplegable con la plantilla (orden alfabético por nombre de pila) u «Otro (externo)» con texto libre; se pueden añadir varias
export const nombresOrg = S => [...new Set((S.operarios || []).filter(o => o.activo !== false).map(o => (o.nombre || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
const impFila = (esc, nombres, val = "") => { const ext = !!val && !nombres.includes(val); return `<div class="imp-f" style="display:flex;gap:6px;align-items:center"><select class="imp-s" aria-label="Persona implicada"><option value="">Implicado (opcional)</option>${nombres.map(n => `<option ${n === val ? "selected" : ""}>${esc(n)}</option>`).join("")}<option value="__ext" ${ext ? "selected" : ""}>Otro (externo)…</option></select><input class="imp-x" placeholder="Nombre y empresa del externo" maxlength="80" value="${ext ? esc(val) : ""}" style="${ext ? "" : "display:none"}"></div>`; };
export const impHTML = (esc, nombres, vals = []) => `<div class="imp" style="grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px;align-items:center"><div class="imp-l" style="display:flex;flex-wrap:wrap;gap:6px">${(vals.length ? vals : [""]).map(v => impFila(esc, nombres, v)).join("")}</div><button type="button" class="link imp-a">+ Añadir otro implicado</button></div>`;
export const impBind = (root, esc, nombres) => root.querySelectorAll(".imp").forEach(w => {
  const bind = f => { const s = f.querySelector(".imp-s"), x = f.querySelector(".imp-x"); s.onchange = () => { x.style.display = s.value === "__ext" ? "" : "none"; if (s.value === "__ext") x.focus(); }; };
  w.querySelectorAll(".imp-f").forEach(bind);
  w.querySelector(".imp-a").onclick = () => { const l = w.querySelector(".imp-l"); l.insertAdjacentHTML("beforeend", impFila(esc, nombres)); bind(l.lastElementChild); };
});
export const impLee = root => [...new Set([...root.querySelectorAll(".imp-f")].map(f => { const s = f.querySelector(".imp-s").value; return s === "__ext" ? f.querySelector(".imp-x").value.trim() : s; }).filter(Boolean))];

// ---------- Semanas ISO (lunes a domingo) ----------
export const semanaISO = s => { const d = pd(s); const dn = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - dn); const y = d.getUTCFullYear(), y0 = new Date(Date.UTC(y, 0, 1, 12)); return { w: Math.ceil(((d - y0) / 864e5 + 1) / 7), y }; };
export const lunesDe = s => { const d = pd(s); return suma(s, -((d.getUTCDay() + 6) % 7)); };
export const MSG_SEMANA = s => { const { w, y } = semanaISO(s); return `Ahora estamos en la semana ${w} del año ${y}`; };

// ---------- Editar un acuerdo (pulso y pestaña Acuerdos) ----------
// Inicio = cuando se crea la acción o se lanza al equipo desde la cartera (campo «creado»). Objetivo = fecha en que debe estar hecho.
export const fechasTxt = (a, fd) => a.estado === "reserva" ? `en cartera desde ${fd(a.cartera_desde || a.creado)}` : `inicio ${a.creado ? fd(a.creado) : "—"}`;
export function editaAcuerdo(a, { sb, esc, fd, nombres = [], nombresOrg = [], proyectos = [], toast, onOk }) {
  const box = document.createElement("div");
  const res = a.estado === "reserva";
  box.innerHTML = `<div class="modal" id="ac_ed"><form class="card mbox frm rn-form ac-ed" style="max-width:560px;display:grid;grid-template-columns:1fr 1fr;gap:10px">
    <h2 style="grid-column:1/-1;margin:0">Editar acuerdo</h2>
    <label class="code" style="grid-column:1/-1">Acuerdo<textarea id="ae_t" rows="2" maxlength="200" required>${esc(a.texto || "")}</textarea></label>
    <label class="code">Responsable<input id="ae_r" list="ae_rl" value="${esc(a.responsable || "")}"></label><datalist id="ae_rl">${[...new Set([...nombres, ...nombresOrg])].map(n => `<option value="${esc(n)}">`).join("")}</datalist>
    <label class="code">Proyecto<select id="ae_p"><option value="">Sin proyecto</option>${proyectos.map(p => `<option value="${p.id}" ${p.id === a.proyecto_id ? "selected" : ""}>${esc(p.codigo || "")} · ${esc(p.nombre)}</option>`).join("")}</select></label>
    <div class="code" style="grid-column:1/-1">Implicados</div>${impHTML(esc, nombresOrg, a.implicados || [])}
    <div class="code"><b>${res ? "En cartera desde" : "Fecha de inicio"}</b><div style="height:40px;display:flex;align-items:center">${fd(res ? (a.cartera_desde || a.creado) : a.creado) || "—"}</div><small>${res ? "Empieza a contar al activarlo" : "Cuando se creó o se lanzó al equipo"}</small></div>
    ${res ? `<div class="code"><b>Fecha objetivo</b><div style="height:40px;display:flex;align-items:center">Se pone al activarlo</div></div>` : `<label class="code"><b>Fecha objetivo</b><input id="ae_d" type="date" value="${a.fecha_limite || ""}"><small>Cuándo tiene que estar hecho</small></label>`}
    <div style="grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end;margin-top:4px"><button type="button" class="btn ghost" id="ae_x">Cancelar</button><button class="btn" type="submit">Guardar cambios</button></div></form></div>`;
  document.body.appendChild(box);
  const f = box.querySelector("form"), cierra = () => box.remove();
  impBind(f, esc, nombresOrg);
  box.querySelector("#ae_x").onclick = cierra;
  box.querySelector(".modal").onclick = e => { if (e.target.id === "ac_ed") cierra(); };
  f.querySelector("#ae_t").focus();
  f.onsubmit = async ev => {
    ev.preventDefault();
    const texto = f.querySelector("#ae_t").value.trim(); if (!texto) return toast("Escribe el acuerdo.");
    const d = f.querySelector("#ae_d");
    const c = { texto, responsable: f.querySelector("#ae_r").value.trim() || null, proyecto_id: +f.querySelector("#ae_p").value || null, implicados: impLee(f), actualizado: new Date().toISOString() };
    if (d) { if (d.value && a.creado && d.value < a.creado) return toast("La fecha objetivo no puede ser anterior a la de inicio."); c.fecha_limite = d.value || null; }
    const { error } = await sb.from("acuerdos").update(c).eq("id", a.id);
    if (error) return toast("No se pudo guardar: " + error.message);
    cierra(); toast("Acuerdo actualizado"); onOk && onOk(a.id, c);
  };
}
export const bindEditar = (root, lista, opts) => root.querySelectorAll("[data-ed]").forEach(b => b.onclick = ev => { ev.preventDefault(); const a = lista().find(x => x.id === +b.dataset.ed); if (a) editaAcuerdo(a, opts); });
