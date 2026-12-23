import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
// Carga los módulos con la misma versión que app.js (evita versiones viejas en caché)
const V = new URL(import.meta.url).search;
const { CONFIG } = await import("./config.js" + V);
const { vFicha } = await import("./ficha.js" + V);
const { vElementos, vElemento } = await import("./elementos.js" + V);
const { vEscanear } = await import("./escanear.js" + V);
const { vPanel } = await import("./panel.js" + V);
const { vDespiece, vElementoForm } = await import("./despiece.js" + V);
const { vCarga, vRetorno, vMuelle, paletTxt } = await import("./carga.js" + V);
const { vPlan, vEquipo, vTv } = await import("./plan.js" + V);
const { vMelamina } = await import("./melamina.js" + V);
const { vHistorial } = await import("./historial.js" + V);
const { vInventario } = await import("./inventario.js" + V);
const { vPresupuestos } = await import("./presupuestos.js" + V);
const { COL_COM, estadoCom, confirmado, riesgos, neonOn, ordenProyectos, ESTADOS_OP, COL_OP, estadoAuto, estadoOp, avanceFab, semaforo, rutaProyecto } = await import("./estados.js" + V);
const { iniciaCabecera, pintaUsuario, pintaNav } = await import("./cabecera.js" + V);
const { aplicaMenu, pintaBarra } = await import("./barra.js" + V);
const { esPcTaller, rutaPcTaller } = await import("./reunion-lib.js" + V);
const { vCartera } = await import("./cartera.js" + V);

const sb = createClient(CONFIG.url, CONFIG.anonKey, { auth: { persistSession: true, detectSessionInUrl: true } });
const $app = document.getElementById("app");
const S = { user: null, perfil: null, proyectos: [], elementos: [], operarios: [], verCerrados: false, q: "" };

// ---------- utilidades ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const pd = s => s ? new Date(s + "T00:00:00") : null;
const fd = s => s ? pd(s).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" }) : "—";
const dias = s => s ? Math.round((pd(s) - hoy()) / 864e5) : null;
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
// Aviso breve. Opcional: { texto, fn } añade un botón (p. ej. «Deshacer») y { ms } cambia cuánto dura
function toast(m, { texto, fn, ms = 2600 } = {}) {
  const t = document.getElementById("toast"), fuera = () => t.classList.remove("on", "conbot");
  t.textContent = m; t.classList.toggle("conbot", !!fn); t.classList.add("on");
  if (fn) { const b = document.createElement("button"); b.type = "button"; b.textContent = texto; b.onclick = () => { clearTimeout(toast.t); fuera(); fn(); }; t.append(b); }
  clearTimeout(toast.t); toast.t = setTimeout(fuera, ms);
}
// Perfiles de usuario: deciden qué ve y qué hace cada persona. El rol técnico (para la base de datos) se deriva del perfil.
const PERFILES = [
  ["superadmin", "SuperAdmin", "Control total: usuarios, proyectos y cualquier marca"],
  ["front", "Front", "Crea, edita y elimina proyectos; equipo, retorno, extras de carga, cartera y presupuestos"],
  ["ot", "Oficina técnica", "Coordinación, despiece, documentación y fases; crea y edita proyectos; marca y deshace fabricación y marca carga (escaneando o a mano)"],
  ["encargado", "Encargado de taller", "Fabricación, carga, inventario y producción del personal de taller"],
  ["team_leader", "Team leader", "Mismos permisos que el encargado"],
  ["logistica", "Logística", "Carga (escanear, camiones, ubicación) e inventario"],
  ["administracion", "Administración", "Edita la cartera; mantenimiento, compras, contactos, presupuestador, calculadora e inventario"],
  ["operario", "Operario de taller", "Marca su fabricación y sus vacaciones o bajas"],
  ["lectura", "Lectura", "Solo consulta"],
  ["tv", "Pantalla TV", "Solo la planificación de taller a pantalla completa; no ve nada más de la app"],
  ["pc_taller", "PC de taller", "Cuenta compartida del ordenador de taller: consulta la planificación y lleva el Pulso de fábrica y sus acuerdos; no ve nada más"],
];
const PERFIL_TXT = Object.fromEntries(PERFILES.map(([k, l]) => [k, l]));
const DERIVA = { superadmin: ["superadmin", true, true], front: ["admin", false, true], ot: ["admin", false, false], encargado: ["taller", true, false], team_leader: ["taller", true, false],
  logistica: ["taller", false, false], administracion: ["lectura", false, true], operario: ["taller", false, false], lectura: ["lectura", false, false], pc_taller: ["taller", false, false] };
// «Pantalla TV» es Lectura en la base de datos, limitada a la página «tv» (columna paginas).
// «PC de taller» es Logística (el perfil con menos permisos que puede escribir en el Pulso), limitado a Planificación y Pulso
const deriva = pf => { if (pf === "tv") return { ...deriva("lectura"), paginas: ["tv"] }; if (pf === "pc_taller") return { ...deriva("logistica"), paginas: ["plan", "pulso"] }; const [rol, gestiona_taller, ve_cartera] = DERIVA[pf] || DERIVA.lectura; return { perfil: pf, rol, gestiona_taller, ve_cartera, paginas: null }; };
const esTv = x => x.perfil === "lectura" && Array.isArray(x.paginas) && x.paginas.length === 1 && x.paginas[0] === "tv";
const perfilDe = x => x ? esTv(x) ? "tv" : esPcTaller(x) ? "pc_taller" : x.perfil || ({ superadmin: "superadmin", admin: "front", taller: "operario" }[x.rol] || "lectura") : null;
const miPerfil = () => S.perfil && S.perfil.aprobado ? perfilDe(S.perfil) : null;
// Qué puede hacer cada perfil (el superadmin lo puede todo). "*" = todos menos lectura; "-op" = todos menos operario
const CAP = {
  proyEditar: ["front", "ot"], proyCrear: ["front", "ot"], proyBorrar: ["front"], coord: ["front", "ot"], despiece: ["ot"],
  fabricar: ["encargado", "team_leader", "operario", "ot"], fabEscaner: ["encargado", "team_leader", "operario", "ot"], fabDeshacer: ["encargado", "team_leader", "ot"],
  cargar: ["encargado", "team_leader", "logistica", "ot"], cargaExtras: ["front"], retorno: ["front"], equipo: ["front"],
  incidencias: "*", escaner: "*", marcarProd: ["front", "encargado", "team_leader"],
  panel: "-op", muelleVer: "-op", invVer: "-op", invEditar: ["front", "ot", "encargado", "team_leader", "logistica", "administracion"], invForzar: ["front", "encargado", "team_leader"],
  cartera: ["front", "administracion"], carteraEditar: ["front", "administracion"], carteraCrear: ["front", "administracion"], contactos: ["front", "administracion"], compras: ["front", "administracion"], comprasEditar: ["administracion"], presupuestos: ["front", "administracion"], calculadora: ["front", "administracion", "ot", "encargado", "team_leader"],
  capacidad: ["encargado", "team_leader"], incidVer: "-op", incidReg: ["front"], usuarios: [], stats: [], horasExtra: ["encargado", "team_leader"], mant: ["encargado", "team_leader", "administracion"],
  historial: ["ot", "encargado", "team_leader"],
  pedidos: ["front", "administracion", "encargado", "team_leader"], recibir: ["logistica", "encargado", "team_leader"],
};
const can = k => { const p = miPerfil(); if (!p) return false; if (p === "superadmin") return true; if (p === "tv") return false; if (p === "pc_taller") return k === "panel"; if (k === "horasExtra") return !!(S.horasRev && S.horasRev.length); const v = CAP[k]; return v === "*" ? p !== "lectura" : v === "-op" ? p !== "operario" : (v || []).includes(p); };
// Compatibilidad: puede("admin") incluye al superadmin (rol técnico)
const puede = (...roles) => !!(S.perfil && S.perfil.aprobado && (roles.includes(S.perfil.rol) || (S.perfil.rol === "superadmin" && roles.includes("admin"))));
// Pestañas y páginas según el perfil
const TODAS = ["proyectos", "plan", "escanear", "muelle", "panel", "ficha", "elementos", "despiece", "carga", "retorno", "equipo", "incidencias"];
const VER = { incidencias: "incidVer", escanear: "escaner", panel: "panel", muelle: "muelleVer", despiece: "despiece", retorno: "panel", equipo: "panel", cartera: "cartera", contactos: "contactos", compras: "compras", presupuestos: "presupuestos", melamina: "calculadora", historial: "historial", inventario: "invVer", inv: "invVer", usuarios: "usuarios" };
const NOM_PAG = { incidencias: "Incidencias", escanear: "Escanear", panel: "Panel", despiece: "Despiece", retorno: "Retorno", equipo: "Equipo", cartera: "Cartera", contactos: "Contactos", compras: "Compras", presupuestos: "Presupuestador", melamina: "Calculadora de paneles", historial: "Historial de producción", inventario: "Inventario", inv: "Inventario" };
const ver = pg => !!miPerfil() && (miPerfil() !== "tv" || pg === "tv") && (miPerfil() !== "pc_taller" || ["plan", "panel"].includes(pg)) && (VER[pg] ? can(VER[pg]) : true);
const verCartera = () => can("cartera"), verHerr = () => can("calculadora"), verInv = () => can("invVer"), verPres = () => can("presupuestos");
// Proyectos en producción: confirmados o pre-confirmados (o con trabajo ya hecho); el resto solo se ve en Cartera y Planificación
// Filtro por estado comercial (Proyectos). Un Pendiente «con actividad» es el que ya tiene fecha de carga, coordinación OK o despiece;
// Por defecto solo se ve lo confirmado; los pendientes (con o sin actividad) se activan con su botón
// La selección no se guarda: al abrir la app, todos los usuarios vuelven a «Confirmado»
const COMS = ["Confirmado", "Pendiente", "Cancelado"];
const conActividad = p => !!p.coordinacion_ok || !!p.fecha_carga || S.elementos.some(e => e.proyecto_id === p.id);
const pasaCom = p => { const e = estadoCom(p); return S.fCom.includes(e); };
const enProduccion = p => pasaCom(p);

// ---------- datos ----------
async function cargar() {
  const [p, e, o] = await Promise.all([
    sb.from("proyectos").select("*").order("fecha_carga", { ascending: true, nullsFirst: false }),
    sb.from("elementos").select("id,proyecto_id,cantidad,estado_doc,estado_fab,estado_carga,incidencia,elemento,num_item,adicional,recepcion,fases,fases_hechas,fases_curso"),
    sb.from("operarios").select("id,nombre,grupo,subgrupo,activo,codigo,puesto").order("nombre"),
  ]);
  for (const r of [p, e, o]) if (r.error) throw r.error;
  S.proyectos = p.data; S.elementos = e.data; S.operarios = o.data;
  // Nº de líneas de cargas adicionales por proyecto (la alerta «sin cerrar» solo sale si hay líneas)
  try { const r = await sb.from("cargas").select("proyecto_id"); S.nCargas = new Map(); (r.data || []).forEach(x => S.nCargas.set(x.proyecto_id, (S.nCargas.get(x.proyecto_id) || 0) + 1)); } catch { S.nCargas = new Map(); }
  // Solo incidencias de producción (escáner). Las de trazabilidad/aprendizaje (Excel y página Incidencias) van aparte
  try { const r = await sb.from("incidencias").select("id,elemento_id,proyecto_id,tipo,para,texto,fecha,usuario").eq("resuelta", false).eq("registro", "escaner").order("fecha", { ascending: false }); S.incs = r.data || []; } catch { S.incs = []; }
  await autoArchivar();
}
// Proyectos con todas sus fechas pasadas → Cerrado (como en Power Apps)
async function autoArchivar() {
  if (!puede("admin")) return;
  const t = hoy();
  const viejos = S.proyectos.filter(p => p.estado !== "Cerrado").filter(p => {
    const u = p.fecha_descarga || p.fecha_desmontaje_fin || p.fecha_desmontaje || p.evento_fin || p.evento_inicio || p.fecha_carga;
    return u && pd(u) < t;
  });
  if (!viejos.length) return;
  const { error } = await sb.from("proyectos").update({ estado: "Cerrado" }).in("id", viejos.map(p => p.id));
  if (!error) viejos.forEach(p => p.estado = "Cerrado");
}
const ctx = () => ({ $app, S, sb, esc, toast, puede, can, recargar: cargar, stats, salud, fd, dias, cabNav: pintaNav, marcaCoordinacion, soloTv: miPerfil() === "tv", pcTaller: miPerfil() === "pc_taller" });
function stats(pid) {
  const els = S.elementos.filter(x => x.proyecto_id === pid);
  // Doc. y fabricación: solo lo que fabrica Doinn. Carga: también las cargas adicionales (A01…)
  const prop = els.filter(x => !x.adicional), n = prop.length, nC = els.length;
  const doc = prop.filter(x => x.estado_doc === "Hecho").length;
  const fab = prop.filter(x => x.estado_fab === "Hecho").length;
  const car = els.filter(x => x.estado_carga === "Cargado").length;
  // Barra «Fab»: avance por fases (un elemento a medias suma su parte); «faltan por fabricar» sigue contando solo los terminados
  const pctF = n ? Math.round(100 * prop.reduce((a, x) => a + avanceFab(x), 0) / n) : 0;
  return { n, nC, docN: doc, carN: car, faltaFab: n - fab, faltaCar: nC - car, doc: pct(doc, n), fab: pctF, car: pct(car, nC), av: nC ? Math.round((pct(doc, n) + pctF + pct(car, nC)) / 3) : 0, fabHechos: fab, inc: els.some(x => x.incidencia), fabIni: prop.some(x => x.estado_fab === "Hecho" || x.estado_fab === "En curso"), sinRecibir: els.filter(x => x.adicional && x.recepcion && x.recepcion !== "Recibido").length };
}
// Regla única de riesgo (etiqueta, aviso y Panel):
//  · Sin despiece y la carga en 7 días o menos → riesgo
//  · Faltan elementos por fabricar y la carga en 3 días o menos → riesgo
//  · Carga ya pasada: no es riesgo, se dice qué falta registrar
function salud(p, st) {
  if (p.estado === "Cerrado") return ["Cerrado", ""];
  const d = dias(p.fecha_carga);
  if (st.n && st.av === 100) return ["Listo", "ok"];
  if (d !== null && d < 0) return st.n && st.faltaCar ? [`Carga pasada · ${st.faltaCar} sin registrar`, "warn"] : st.n ? ["Cargado", "ok"] : ["Carga pasada", ""];
  if (!st.n) return d !== null && d <= 7 ? ["En riesgo · sin despiece", "bad"] : ["Sin despiece", ""];
  if (d !== null && d <= 3 && st.faltaFab) return [`En riesgo · faltan ${st.faltaFab} por fabricar`, "bad"];
  return [p.estado || "En preparación", "info"];
}

// ---------- vistas ----------
// Marco visual de las pantallas de acceso (Doinn · powered by roubo). Solo presentación: los formularios y su lógica van dentro tal cual.
const marcoAcceso = inner => `<div class="acc">
  <section class="acc-izq">
    <img class="acc-logo" src="marca-doinn-blanco.svg" alt="Doinn">
    <div class="acc-msg">
      <div class="acc-ceja">Diseño · Producción · Equipo</div>
      <div class="acc-raya"></div>
      <p class="acc-h">Todo tu trabajo,<br>en un mismo lugar.</p>
      <p class="acc-sub">Un espacio común para dar forma<br>a cada proyecto.</p>
    </div>
    <div class="acc-movil"><p class="acc-hm">Tu espacio de trabajo.</p><p class="acc-subm">El trabajo toma forma.</p></div>
    <img class="acc-agua" src="marca-doinn-blanco.svg" alt="" aria-hidden="true">
    <div class="acc-pie"><span>Doinn</span><span>El trabajo toma forma.</span></div>
  </section>
  <section class="acc-der">
    <div class="auth">${inner}</div>
    <div class="acc-firma"><div class="acc-pby"><span>powered by</span><img src="marca-roubo-oscuro.svg" alt="roubo"></div><small>Sistema de gestión para Doinn</small></div>
  </section>
</div>`;
const flecha = `<svg class="acc-fl" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>`;
function vLogin(msg = "") {
  document.body.classList.add("noauth");
  pintaUsuario(); pintaNav(null);
  $app.innerHTML = marcoAcceso(`
    <div class="acc-ceja2">Acceso al equipo</div>
    <h1 class="auth-t"><span class="acc-d">Tu espacio<br>de trabajo.</span><span class="acc-m">Bienvenido a Doinn</span></h1>
    <p class="acc-intro">Accede con tu correo de empresa y tu contraseña.</p>
    <form id="f" class="frm">
      <label>Usuario<input id="em" type="email" required placeholder="nombre@doinn.es" autocomplete="username"></label>
      <label>Contraseña<span class="pwbox"><input id="pw" type="password" required minlength="8" placeholder="Mínimo 8 caracteres" autocomplete="current-password"><button type="button" class="pweye" id="beye" aria-label="Mostrar contraseña" title="Mostrar contraseña"><svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>
      <div class="auth-olv"><button class="link" id="bolv" type="button">¿Has olvidado tu contraseña?</button></div>
      <button class="btn acc-btn" id="bin"><span>Entrar</span>${flecha}</button>
      <p id="msg" class="auth-msg" role="status">${esc(msg)}</p>
      <div class="auth-inv">¿Te han invitado y es tu primera vez? <button class="link" id="bup" type="button">Activa tu cuenta</button></div>
    </form>`);
  document.getElementById("beye").onclick = () => { const i = document.getElementById("pw"); i.type = i.type === "password" ? "text" : "password"; };
  const m = t => document.getElementById("msg").textContent = t;
  const datos = () => ({ email: document.getElementById("em").value.trim().toLowerCase(), password: document.getElementById("pw").value });
  const traduce = e => /Invalid login/i.test(e.message) ? "Email o contraseña incorrectos." : /already registered/i.test(e.message) ? "Ese email ya tiene cuenta: pulsa «Entrar»." : /least 8|Password should/i.test(e.message) ? "La contraseña debe tener al menos 8 caracteres." : /Database error|SIN_INVITACION/i.test(e.message) ? "Ese email no tiene invitación. Pide acceso a un administrador de Doinn." : e.message;
  document.getElementById("f").onsubmit = async ev => {
    ev.preventDefault(); m("Entrando…");
    const { error } = await sb.auth.signInWithPassword(datos());
    if (error) m(traduce(error));
  };
  document.getElementById("bup").onclick = async () => {
    const d = datos();
    if (!d.email || d.password.length < 8) return m("Escribe tu email y una contraseña de al menos 8 caracteres.");
    m("Creando cuenta…");
    const { data, error } = await sb.auth.signUp(d);
    if (error) return m(traduce(error));
    if (!data.session) m("Cuenta creada. Revisa tu correo para confirmarla y luego pulsa «Entrar».");
  };
  document.getElementById("bolv").onclick = () => vRecuperar(document.getElementById("em").value.trim().toLowerCase());
}
// Recuperar contraseña con código de 6 cifras (sin enlaces: el filtro de Microsoft los consume)
function vRecuperar(email = "") {
  $app.innerHTML = marcoAcceso(`
    <div class="acc-ceja2">Recuperar contraseña</div>
    <p>Te enviamos un <b>código de 6 cifras</b> por correo. Escríbelo aquí junto con tu nueva contraseña.</p>
    <form id="f1"><input id="em" type="email" required placeholder="tu@email.com" value="${esc(email)}" autocomplete="email">
    <button class="btn acc-btn" id="benv"><span>Enviar código</span>${flecha}</button></form>
    <form id="f2" hidden><input id="cod" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="Código de 6 cifras" autocomplete="one-time-code">
    <input id="pw" type="password" required minlength="8" placeholder="Nueva contraseña (mínimo 8)" autocomplete="new-password" style="margin-top:0">
    <button class="btn acc-btn"><span>Cambiar contraseña</span>${flecha}</button></form>
    <p id="msg" role="status"></p><button class="link" id="bvol" type="button">Volver</button>`);
  const $ = id => document.getElementById(id);
  const m = t => { const e = $("msg"); if (e) e.textContent = t; };
  $("bvol").onclick = () => vLogin();
  $("f1").onsubmit = async ev => {
    ev.preventDefault(); m("Enviando…");
    const { error } = await sb.auth.resetPasswordForEmail($("em").value.trim().toLowerCase());
    if (error) return m(/rate limit|seconds/i.test(error.message) ? "Espera un minuto antes de pedir otro código." : error.message);
    $("f1").hidden = true; $("f2").hidden = false; $("cod").focus();
    m("Código enviado a " + $("em").value + ". Mira también en correo no deseado.");
  };
  $("f2").onsubmit = async ev => {
    ev.preventDefault(); m("Comprobando…");
    const email = $("em").value.trim().toLowerCase(), password = $("pw").value;
    S.recuperando = true;
    const { error } = await sb.auth.verifyOtp({ email, token: $("cod").value.trim(), type: "recovery" });
    if (error) { S.recuperando = false; return m(/expired|invalid/i.test(error.message) ? "Código incorrecto o caducado. Pide otro." : error.message); }
    const r = await sb.auth.updateUser({ password });
    S.recuperando = false;
    toast(r.error ? "No se pudo cambiar: " + r.error.message : "Contraseña cambiada");
    arrancar((await sb.auth.getSession()).data.session);
  };
}
function vPendiente() {
  $app.innerHTML = marcoAcceso(`<div class="acc-ceja2">Acceso al equipo</div>
  <p>Tu acceso a la app está <b>desactivado</b>. Si crees que es un error, habla con el administrador.</p>
  <button class="btn ghost" id="rl">Volver a comprobar</button>`);
  document.getElementById("rl").onclick = () => location.reload();
}
// Incidencias abiertas que le tocan al usuario: OT ve las de «Oficina técnica», cada Front las de sus proyectos, SuperAdmin todas
// Aviso a dirección (SuperAdmin): proyectos cuya fecha de carga ya pasó con elementos sin escanear como cargados
function sinCargarLista() {
  // Lo ven SuperAdmin (todos), el encargado/team leader (todos) y cada Front (sus proyectos)
  const yo = S.perfil && S.perfil.operario_id, todo = puede("superadmin") || !!(S.perfil && S.perfil.gestiona_taller);
  if (!todo && !yo) return [];
  const hoy = new Date().toLocaleDateString("sv-SE"), d = new Date(); d.setDate(d.getDate() - 30); const lim = d.toLocaleDateString("sv-SE");
  const ps = S.proyectos.filter(p => !p.archivado && p.estado_com !== "Cancelado" && p.hay_carga !== false && p.fecha_carga && p.fecha_carga < hoy && p.fecha_carga >= lim && (todo || p.front_id === yo))
    .map(p => ({ p, n: S.elementos.filter(e => e.proyecto_id === p.id && e.estado_carga !== "Cargado").length })).filter(x => x.n).sort((a, b) => b.p.fecha_carga.localeCompare(a.p.fecha_carga));
  return ps;
}
function sinCargar() {
  const ps = sinCargarLista();
  if (!ps.length) return "";
  return `<div class="card incaviso carav"><div class="pj-top"><b>🚚 Sin cargar tras la fecha de carga · ${ps.length} proyecto${ps.length > 1 ? "s" : ""}</b></div>
    ${ps.slice(0, 6).map(x => `<a class="incl" href="#/p/${x.p.id}/carga"><b>${esc(x.p.nombre || x.p.codigo)}</b><span class="code">carga ${fd(x.p.fecha_carga)} · ${x.n} elemento${x.n > 1 ? "s" : ""} sin escanear como cargado${x.n > 1 ? "s" : ""}</span></a>`).join("")}
    ${ps.length > 6 ? `<div class="code">y ${ps.length - 6} más</div>` : ""}</div>`;
}
function incidenciasParaMi() {
  const yo = S.perfil && S.perfil.operario_id, op = (S.operarios || []).find(o => o.id === yo);
  const P = id => S.proyectos.find(p => p.id === id) || {};
  const mias = (S.incs || []).filter(i => puede("superadmin") || (i.para === "Oficina técnica" && op && op.grupo === "OT") || (i.para === "Front" && yo && P(i.proyecto_id).front_id === yo) || (i.para === "Taller" && puede("taller") && !puede("admin")));
  if (!mias.length) return "";
  const E = id => S.elementos.find(e => e.id === id) || {};
  const hace = t => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
  return `<div class="card incaviso"><div class="pj-top"><b>⚠ Incidencias abiertas${puede("superadmin") ? "" : " para ti"} · ${mias.length}</b></div>
    ${mias.slice(0, 6).map(i => `<a class="incl" href="#/p/${i.proyecto_id}/el/${i.elemento_id}"><span class="pill bad">${esc(i.tipo || "Incidencia")}</span><b>${esc(E(i.elemento_id).elemento || "Elemento")}</b><span class="code">${esc(P(i.proyecto_id).nombre || "")} · ${hace(i.fecha)}${i.para && i.para !== "Nadie" ? " · → " + esc(i.para) : ""}</span><span class="incx">${esc((i.texto || "").slice(0, 80))}</span></a>`).join("")}
    ${mias.length > 6 ? `<div class="code">y ${mias.length - 6} más</div>` : ""}</div>`;
}
// Lista de proyectos agrupada por cuándo se carga, con filtros rápidos
// «Cargados · en montaje» va arriba del todo (plegado por defecto)
const GRUPOS_P = [["carg", "Cargados · en montaje"], ["urg", "Hoy y mañana"], ["sem", "Esta semana"], ["prox", "Próxima semana"], ["mas", "Más adelante"], ["sinf", "Sin fecha de carga"], ["term", "Terminados"]];
const lsP = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };
function grupoDe(p, st) {
  if (p.estado === "Cerrado") return "term";
  const d = dias(p.fecha_carga);
  if (d === null) return st.n && st.car === 100 ? "carg" : "sinf";
  if (d < 0 || (st.n && st.car === 100)) return "carg";
  if (d <= 1) return "urg";
  const dow = (hoy().getDay() + 6) % 7, finSem = 6 - dow; // días hasta el domingo
  return d <= finSem ? "sem" : d <= finSem + 7 ? "prox" : "mas";
}
function vProyectos() {
  const q = S.q.toLowerCase();
  if (S.fP === undefined) S.fP = lsP.get("doinn_fp") || "";
  if (!Array.isArray(S.fCom)) S.fCom = ["Confirmado"];
  const yo = S.perfil && S.perfil.operario_id;
  let ps = S.verArch ? S.proyectos.filter(p => p.archivado) : S.proyectos.filter(p => !p.archivado && enProduccion(p) && (S.verCerrados || p.estado !== "Cerrado"));
  if (q) ps = ps.filter(p => [p.codigo, p.nombre, p.cliente, p.front_nombre].some(v => (v || "").toLowerCase().includes(q)));
  const info = new Map(ps.map(p => { const st = stats(p.id), g = grupoDe(p, st), d = dias(p.fecha_carga);
    const sem = semaforo(p, st, { cargasSinCerrar: !p.listado_cerrado && S.nCargas && S.nCargas.get(p.id) && d !== null && d >= 0 && d <= 2 && g !== "carg" });
    return [p.id, { st, g, sl: salud(p, st), sem }]; }));
  const FIL = [["", "Todos"], ...(yo ? [["mios", "Mis proyectos"]] : []), ["riesgo", "En riesgo"], ["sincoord", "Sin coordinar"], ["semana", "Esta semana"]];
  const pasa = p => { const x = info.get(p.id);
    return S.fP === "mios" ? p.front_id === yo : S.fP === "riesgo" ? x.sem.n === "rojo" : S.fP === "sincoord" ? !p.coordinacion_ok && x.g !== "carg" && x.g !== "term" : S.fP === "semana" ? x.g === "urg" || x.g === "sem" : true; };
  const cuenta = k => { const o = S.fP; S.fP = k; const n = ps.filter(pasa).length; S.fP = o; return n; };
  const vis0 = ps.filter(pasa).sort(ordenProyectos);
  // Filtro del panel superior (día de carga); se suma a los de arriba
  const vis = vis0.filter(p => !S.fDia || p.fecha_carga === S.fDia);
  const nCerr = S.proyectos.filter(p => p.estado === "Cerrado" && !p.archivado && enProduccion(p)).length, nArch = S.proyectos.filter(p => p.archivado).length;
  const vivo = p => !p.archivado && (S.verCerrados || p.estado !== "Cerrado");
  const nCom = e => S.proyectos.filter(p => vivo(p) && estadoCom(p) === e && true).length;
  // Pendientes que ya tienen trabajo en curso (coordinación, fecha de carga o despiece): el caso de riesgo
  const nPendAct = S.proyectos.filter(p => vivo(p) && estadoCom(p) === "Pendiente" && conActividad(p)).length;
  if (S.verCarg === undefined) S.verCarg = lsP.get("doinn_vcarg") === "1";
  const bloques = GRUPOS_P.map(([k, t]) => { const l = vis.filter(p => info.get(p.id).g === k); if (!l.length) return "";
    const plegado = k === "carg" && !S.verCarg && !q;
    return `<div class="pjt-g ${k}"><b>${t}</b><span class="mono">· ${l.length}</span>${k === "carg" ? `<button class="link" id="vcarg">${plegado ? "Mostrar ▾" : "Ocultar ▴"}</button>` : ""}</div>
      ${plegado ? "" : l.map(p => filaP(p, info.get(p.id))).join("")}`; }).join("");
  // Panel superior: cargas de los próximos 14 días
  const d0 = hoy(), dias14 = Array.from({ length: 14 }, (_, i) => { const x = new Date(d0); x.setDate(x.getDate() + i); return x; });
  const isoD = x => x.toLocaleDateString("sv-SE"), DS = ["D", "L", "M", "X", "J", "V", "S"];
  const scl = sinCargarLista();
  const panelSup = S.verArch ? "" : `<div class="pjtop">
    <div class="card pjk"><div class="pjk-h"><span>Cargas · próximos 14 días</span>${scl.length ? `<button class="link pjk-al" id="vscar">⚠ ${scl.length} sin cargar tras la fecha ${S.verSinCar ? "▴" : "▾"}</button>` : ""}</div>
      <div class="pjk-d">${dias14.map((x, i) => { const di = isoD(x), l = ps.filter(p => p.fecha_carga === di && !caidoP(p)).sort(ordenProyectos);
        return `<button class="${i === 0 ? "hoy" : ""} ${S.fDia === di ? "on" : ""}" data-fdia="${di}" title="${esc(l.map(p => p.nombre).join(" · ") || "Sin cargas")}"><span class="mono">${DS[x.getDay()]}${x.getDate()}</span><em>${l.slice(0, 4).map(p => `<i class="s-${info.has(p.id) ? info.get(p.id).sem.n : "gris"}"></i>`).join("")}${l.length > 4 ? `<small>+${l.length - 4}</small>` : ""}</em></button>`; }).join("")}</div></div>
  </div>
  ${S.fDia ? `<div class="pjk-f">Filtrando: carga el ${fd(S.fDia)} <button class="link" id="qsem">✕ Quitar</button></div>` : ""}`;
  $app.innerHTML = `
  <div class="search fija"><input id="q" placeholder="Buscar por código, proyecto, cliente o Front…" value="${esc(S.q)}">
  ${can("proyCrear") ? `<button class="btn lime" id="nuevo">+ Nuevo</button>` : ""}</div>
  ${S.verArch ? "" : `<div class="pjf">${FIL.map(([k, t]) => `<button class="chip ${S.fP === k ? "on" : ""}" data-fp="${k}">${t}<span class="pjf-n">${cuenta(k)}</span></button>`).join("")}</div>
  <div class="pjf pjcom"><span class="pjcom-t">Estado comercial</span>${COMS.map(e => `<button class="chip ${S.fCom.includes(e) ? "on" : ""}" data-fcom="${e}"><i class="dot" style="background:${COL_COM[e]}"></i>${e}<span class="pjf-n">${nCom(e)}</span></button>`).join("")}
  ${!S.fCom.includes("Pendiente") && nPendAct ? `<button class="link" data-fcom="Pendiente" style="color:#C8651B;font-weight:600">⚠ ${nPendAct} pendiente${nPendAct > 1 ? "s" : ""} con trabajo en curso · ver</button>` : ""}</div>`}
  <div class="row" style="gap:14px">${S.verArch ? "" : `<button class="link" id="vc">${S.verCerrados ? "Ocultar" : "Ver"} proyectos terminados (${nCerr}) ▾</button>`}
  ${nArch || S.verArch ? `<button class="link" id="va">${S.verArch ? "‹ Volver a los proyectos activos" : `Ver archivados (${nArch})`}</button>` : ""}</div>
  ${panelSup}
  ${S.verArch ? "" : (S.verSinCar ? sinCargar() : "") + incidenciasParaMi()}
  ${!S.verArch && esRevisorHoras() ? `<div id="avisoHx"></div>` : ""}
  ${S.verArch ? `<p class="hint"><b>Proyectos archivados.</b> No aparecen en planificación, panel ni muelle. Ábrelos para desarchivarlos.</p>` : ""}
  ${bloques ? `<div class="pjt"><div class="pjt-h"><span>Carga</span><span>Proyecto · cliente</span><span>Front</span><span class="pjr-r"><span>Coord.</span><span>Despiece</span><span>Fabric.</span><span>Carga</span></span><span>Bloqueo · siguiente paso</span></div>${bloques}</div>
  <p class="hint pjt-ley">Fecha en rojo: no llega · ámbar: va justo · gris: normal. Avance: verde = hecho · naranja = en proceso · gris = sin empezar. La columna «Bloqueo» dice qué falta y quién lo resuelve.</p>` : `<div class="empty">No hay proyectos que coincidan.</div>`}`;
  const qi = document.getElementById("q");
  qi.oninput = () => { S.q = qi.value; const pos = qi.selectionStart; vProyectos(); const n = document.getElementById("q"); n.focus(); n.setSelectionRange(pos, pos); };
  $app.querySelectorAll("[data-fp]").forEach(b => b.onclick = () => { S.fP = b.dataset.fp; lsP.set("doinn_fp", S.fP); vProyectos(); });
  $app.querySelectorAll("[data-fcom]").forEach(b => b.onclick = () => { const e = b.dataset.fcom, on = S.fCom.includes(e);
    if (on && S.fCom.length === 1) return toast("Deja al menos un estado comercial marcado");
    S.fCom = on ? S.fCom.filter(x => x !== e) : COMS.filter(x => x === e || S.fCom.includes(x)); vProyectos(); });
  $app.querySelectorAll("[data-fdia]").forEach(b => b.onclick = () => { S.fDia = S.fDia === b.dataset.fdia ? "" : b.dataset.fdia; vProyectos(); });
  const qs = document.getElementById("qsem"); if (qs) qs.onclick = () => { S.fDia = ""; vProyectos(); };
  const vsc = document.getElementById("vscar"); if (vsc) vsc.onclick = () => { S.verSinCar = !S.verSinCar; vProyectos(); };
  const vg = document.getElementById("vcarg"); if (vg) vg.onclick = () => { S.verCarg = !S.verCarg; lsP.set("doinn_vcarg", S.verCarg ? "1" : "0"); vProyectos(); };
  const vcb = document.getElementById("vc"); if (vcb) vcb.onclick = () => { S.verCerrados = !S.verCerrados; vProyectos(); };
  const vab = document.getElementById("va"); if (vab) vab.onclick = () => { S.verArch = !S.verArch; vProyectos(); };
  const nb = document.getElementById("nuevo"); if (nb) nb.onclick = () => location.hash = "#/nuevo";
  const ahx = document.getElementById("avisoHx"); if (ahx) import("./horas.js" + V).then(m => m.avisoHoras(ctx(), ahx)).catch(() => { });
}
// Aviso de horas extra pendientes en el inicio: solo para los revisores de «horas_revisores» (Óscar, Said, Rubén), con su propia cuenta
const esRevisorHoras = () => !S.verComo && !!(S.horasRev && S.horasRev.length) && !!miPerfil();
// Columnas de la línea de datos: estado, código, Front y elementos miden lo que su texto más largo; el cliente se queda el resto
function anchoCols() {
  const filas = [...$app.querySelectorAll(".pjc-s")]; if (!filas.length) return;
  // Se mide el valor más largo que puede tener cada columna (todos los estados, códigos OP-, todos los Fronts), no solo lo visible
  const posibles = {
    0: ESTADOS_OP.concat(["Parado", "Cancelado"]).map(e => e + " ✎"),
    2: ["OP-000000.00", ...S.proyectos.map(p => p.codigo || "")],
    3: ["Sin Front", ...(S.operarios || []).filter(o => o.grupo === "Fronts").map(o => o.nombre), ...S.proyectos.map(p => p.front_nombre || "")],
    4: ["000 elem."],
  };
  const f0 = filas[0], ws = {};
  [0, 2, 3, 4].forEach(i => { const ref = f0.children[i]; const m = ref.cloneNode(false); m.style.cssText = "position:absolute;visibility:hidden;width:auto;overflow:visible"; f0.appendChild(m);
    ws[i] = Math.max(...posibles[i].map(t => { m.textContent = t; return m.getBoundingClientRect().width + (i === 0 ? 14 : 0); })); m.remove(); });
  [0, 2, 3, 4].forEach(i => $app.style.setProperty("--pc" + i, Math.ceil(ws[i]) + 1 + "px"));
}
// Alinea en columna los datos de todas las tarjetas: cada columna mide lo que su texto más largo
function alineaMeta() {
  for (const c of ["m-cod", "m-car", "m-fr", "m-el", "m-cu"]) {
    const els = [...$app.querySelectorAll(".pj-meta ." + c)]; if (!els.length) continue;
    els.forEach(e => e.style.width = "");
    const w = Math.min(Math.max(...els.map(e => e.getBoundingClientRect().width)), c === "m-fr" ? 160 : 999);
    els.forEach(e => e.style.width = Math.ceil(w) + "px");
  }
  // Si la línea se parte (móvil), el dato que empieza renglón no lleva «·» delante
  $app.querySelectorAll(".pj-meta").forEach(m => { let top = null; [...m.children].forEach(e => { e.classList.remove("nl"); const t = e.offsetTop; if (top !== null && t > top + 2) e.classList.add("nl"); top = t; }); });
}
let _alineaT; addEventListener("resize", () => { clearTimeout(_alineaT); _alineaT = setTimeout(() => document.querySelector(".pj-meta") && alineaMeta(), 150); });
const MES3 = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const caidoP = p => estadoCom(p) === "Cancelado";
// Cuenta atrás hasta la carga: D-3 = faltan 3 días (D+2 = hace 2 días)
const cuentaAtras = p => { const d = dias(p.fecha_carga); return d === null ? "sin fecha" : d < 0 ? `D+${-d}` : `D-${d}`; };
const celdasRuta = (p, st) => rutaProyecto(p, st).map(c => `<span class="rt ${c.s}" title="${c.k}">${esc(c.v)}</span>`).join("");
// Fila del tablero de proyectos: fecha en color (semáforo) · proyecto · Front · ruta · bloqueo
// Hora y transportista de la carga (vehículos de la fase Carga; si no hay, los datos antiguos de la ficha)
function lineaCarga(p) {
  if (p.hay_carga === false) return "";
  const vs = (Array.isArray(p.vehiculos) ? p.vehiculos : []).filter(x => x && (x.fase || "Carga") === "Carga" && (x.hora || x.proveedor || x.tipo));
  const dm = f => f && f !== p.fecha_carga ? f.slice(8, 10) + "/" + f.slice(5, 7) : "";
  const tr = vs.length ? [...vs].sort((a, b) => ((a.fecha || "") + (a.hora || "")).localeCompare((b.fecha || "") + (b.hora || ""))).map(x => [dm(x.fecha), x.hora || p.hora_carga, x.proveedor || x.tipo].filter(Boolean).join(" · ")).filter(Boolean)
    : [[p.hora_carga, p.transporte_ida].filter(Boolean).join(" · ")].filter(Boolean);
  const falta = [!(p.hora_carga || vs.some(x => x.hora)) ? "sin hora" : "", !(vs.some(x => x.proveedor) || p.transporte_ida) ? "sin transportista" : ""].filter(Boolean);
  return `<div class="pjr-tr${falta.length ? " falta" : ""}" title="${esc(["Carga", ...tr, ...falta].join(" · "))}"><svg class="pjr-tr-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v9H3zM14 9h4l3 3v3h-7M7.5 18.5a1.5 1.5 0 1 0 0-.01M17.5 18.5a1.5 1.5 0 1 0 0-.01"/></svg><span class="pjr-tr-l">${[...tr, falta.join(" · ")].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join("")}</span></div>`;
}
function filaP(p, x) {
  const st = x.st, sem = x.sem, f = p.fecha_carga ? pd(p.fecha_carga) : null, d = dias(p.fecha_carga);
  const tile = sem.n === "rojo" || sem.n === "ambar" ? sem.n : "gris";
  const sub = cuentaAtras(p);
  const pills = [p.archivado ? "ARCHIVADO" : "", estadoCom(p) === "Pendiente" ? (conActividad(p) ? "PENDIENTE · TRABAJO EN CURSO" : "PENDIENTE") : "", estadoCom(p) === "Cancelado" ? "CANCELADO" : "", p.estado_forzado ? "✎ " + p.estado_forzado.toUpperCase() : ""].filter(Boolean);
  return `<a class="pjr" href="#/p/${p.id}">
    <div class="pjr-f ${tile}">${f ? `<b>${String(f.getDate()).padStart(2, "0")}</b><span>${MES3[f.getMonth()]}</span>` : `<b>—</b>`}<small class="mono">${sub}</small></div>
    <div class="pjr-p"><div class="pjr-n"><b>${esc(p.nombre || p.codigo)}</b>${pills.map(t => `<span class="pjr-tag">${esc(t)}</span>`).join("")}</div><div class="pjr-c"><span class="mono">${esc(p.codigo || "")}</span> · ${esc(p.cliente || "—")}<span class="pjr-fm"> · ${esc(p.front_nombre || "Sin Front")}</span></div>${lineaCarga(p)}</div>
    <div class="pjr-fr">${esc(p.front_nombre || "Sin Front")}</div>
    <div class="pjr-r">${celdasRuta(p, st)}</div>
    <div class="pjr-b t-${sem.n}"><b>${esc(sem.txt)}</b><small>${[sem.resp, sem.avisos.length ? `<span title="${esc(sem.avisos.join(" · "))}">+${sem.avisos.length} aviso${sem.avisos.length > 1 ? "s" : ""}</span>` : ""].filter(Boolean).join(" · ")}</small></div></a>`;
}
// Cabecera compacta de la ficha de proyecto (estado de un vistazo, encima de las pestañas)
function cabeceraEstado(p) {
  const st = stats(p.id), sem = semaforo(p, st), f = p.fecha_carga ? pd(p.fecha_carga) : null, d = dias(p.fecha_carga);
  const tile = sem.n === "rojo" || sem.n === "ambar" ? sem.n : "gris";
  const rango = (a, b) => a ? fd(a) + (b && b !== a ? "–" + fd(b) : "") : "";
  const fases = [p.hay_montaje !== false && p.fecha_montaje ? "Montaje " + rango(p.fecha_montaje, p.fecha_montaje_fin) : "", p.hay_evento !== false && p.evento_inicio ? "Evento " + rango(p.evento_inicio, p.evento_fin) : "", p.hay_desmontaje !== false && p.fecha_desmontaje ? "Desmontaje " + rango(p.fecha_desmontaje, p.fecha_desmontaje_fin) : ""].filter(Boolean);
  const rt = rutaProyecto(p, st);
  const subs = [p.coordinacion_ok && p.fecha_coordinacion ? new Date(p.fecha_coordinacion).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" }) : p.coordinacion_ok ? "hecha" : "pendiente", st.n ? `${st.docN}/${st.n} elem.` : "sin despiece", st.n ? `${st.fabHechos}/${st.n} terminados` : "—", st.nC ? `${st.carN}/${st.nC} cargados` : "—"];
  const com = estadoCom(p);
  return `<div class="pjh">
    <div class="pjr-f ${tile}">${f ? `<b>${String(f.getDate()).padStart(2, "0")}</b><span>${MES3[f.getMonth()]}</span>` : `<b>—</b>`}<small class="mono">${cuentaAtras(p)}${p.hora_carga && d !== null && d >= 0 ? `<span class="pjr-hh"> · ${esc(p.hora_carga)}</span>` : ""}</small></div>
    <div class="pjh-m"><div class="pjh-t"><h1>${esc(p.nombre || p.codigo)}</h1><span class="mono">${esc(p.codigo || "")}</span><span class="pjr-tag ${com === "Confirmado" ? "ok" : com === "Cancelado" ? "bad" : ""}">${com.toUpperCase()}</span>${p.archivado ? `<span class="pjr-tag">ARCHIVADO</span>` : ""}</div>
      <div class="pjh-s">${[esc(p.cliente || "—"), "Front: " + esc(p.front_nombre || "Sin Front"), ...fases.map(esc)].join(" · ")}</div>
      <div class="pjh-b t-${sem.n}"><b>${esc(sem.txt)}</b>${sem.resp ? ` <span>· ${esc(sem.resp)}</span>` : ""}${sem.avisos.length ? ` <span title="${esc(sem.avisos.join(" · "))}">· +${sem.avisos.length} aviso${sem.avisos.length > 1 ? "s" : ""}</span>` : ""}</div></div>
    <div class="pjh-r">${rt.map((c, i) => `<div class="rt2 ${c.s}"><small>${c.k}</small><b class="mono">${esc(c.v)}</b><span class="mono">${esc(subs[i])}</span></div>`).join("")}</div>
  </div>`;
}
function vProyecto(id, tab = "") {
  const p = S.proyectos.find(x => x.id === +id);
  if (!p) { $app.innerHTML = `<div class="empty">Proyecto no encontrado.</div>`; return; }
  // «Elementos» es la pestaña de entrada; los datos de siempre del proyecto pasan a «Datos del proyecto», al final
  const nEl = S.elementos.filter(e => e.proyecto_id === p.id && !e.adicional).length;
  const tabs = [["elementos", `Elementos${nEl ? ` <span class="mono">${nEl}</span>` : ""}`], ["despiece", "Despiece"], ["carga", "Carga"], ["retorno", "Retorno"], ["equipo", "Equipo"], ["incidencias", "Incidencias"], ["ficha", "Datos del proyecto"]].filter(([k]) => ver(k));
  if (!tabs.length) { $app.innerHTML = `<div class="empty">No tienes acceso a las fichas de proyecto.</div>`; return; }
  if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
  let body = "";
  if (tab === "ficha") body = fichaLectura(p);
  else if (["elementos", "despiece", "carga", "retorno", "equipo", "incidencias"].includes(tab)) body = `<div id="tabc"></div>`;
  else body = `<div class="card empty">Esta pestaña llega en los próximos días.</div>`;
  $app.innerHTML = `<a class="back" href="#/">‹ Proyectos</a>${cabeceraEstado(p)}
  <div class="ftw"><div class="ftabs">${tabs.map(([k, l]) => `<a href="#/p/${p.id}/${k}" class="ftab ${k === tab ? "on" : ""}">${l}</a>`).join("")}</div><div class="fpanel">${body}</div></div>`;
  const ba = document.getElementById("barch");
  if (ba) ba.onclick = async () => {
    const ok = !p.archivado;
    if (ok && !confirm(`¿Archivar «${p.nombre || p.codigo}»?\n\nDejará de verse en Proyectos, Planificación, Panel y Muelle. No se borra nada y se puede desarchivar desde «Ver archivados».`)) return;
    const cambios = { archivado: ok, fecha_archivado: ok ? new Date().toISOString() : null, archivado_por: ok ? ((S.perfil && S.perfil.nombre) || S.user.email) : null };
    const { error } = await sb.from("proyectos").update(cambios).eq("id", p.id);
    if (error) return toast("No se pudo guardar: " + error.message);
    Object.assign(p, cambios); toast(ok ? "Proyecto archivado" : "Proyecto recuperado");
    if (ok) { S.verArch = false; location.hash = "#/"; } else vProyecto(id, tab);
  };
  const bc = document.getElementById("bcoord");
  if (bc) bc.onclick = async () => { bc.disabled = true; if (await marcaCoordinacion(p, !p.coordinacion_ok)) vProyecto(id, tab); else bc.disabled = false; };
  if (tab === "elementos") { S.dirty = true; vElementos(ctx(), p, document.getElementById("tabc")); }
  if (tab === "despiece") vDespiece(ctx(), p, document.getElementById("tabc"));
  if (tab === "carga") vCarga(ctx(), p, document.getElementById("tabc"));
  if (tab === "retorno") vRetorno(ctx(), p, document.getElementById("tabc"));
  if (tab === "equipo") vEquipo(ctx(), p, document.getElementById("tabc"));
  if (tab === "incidencias") import("./incidencias.js" + V).then(m => m.vIncProyecto(ctx(), p, document.getElementById("tabc")));
}
const opNom = id => (id && (S.operarios.find(o => o.id === id) || {}).nombre) || "—";
// Correo de invitación: se abre en el programa de correo de quien invita (Outlook), ya redactado
function correoInvitacion(inv) {
  if (!inv) return;
  const url = location.origin + location.pathname;
  const nombre = (inv.nombre || "").split(" ")[0];
  const de = (S.perfil && S.perfil.nombre) || "";
  const asunto = "Acceso a la app de Doinn";
  const cuerpo = `Hola${nombre ? " " + nombre : ""}:

Te he dado acceso a la app de Doinn (proyectos, planificación y taller).

Para entrar la primera vez:
1. Abre ${url}
2. Escribe tu email: ${inv.email}
3. Elige una contraseña (mínimo 8 caracteres).
4. Pulsa «Activa tu cuenta».

A partir de ahí entra con tu email y tu contraseña. Si la olvidas, pulsa «¿Has olvidado tu contraseña?» y te llegará un código por correo.

Te recomiendo guardarla en favoritos del navegador o añadirla a la pantalla de inicio del móvil.

Un saludo${de ? ",\n" + de : ""}`;
  location.href = `mailto:${encodeURIComponent(inv.email)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
}
// Coordinación OK (Front ↔ oficina técnica): quién y cuándo
async function marcaCoordinacion(p, ok) {
  const cambios = { coordinacion_ok: ok, fecha_coordinacion: ok ? new Date().toISOString() : null, coordinacion_por: ok ? ((S.perfil && S.perfil.nombre) || S.user.email) : null };
  const { error } = await sb.from("proyectos").update(cambios).eq("id", p.id);
  if (error) { toast("No se pudo guardar: " + error.message); return false; }
  Object.assign(p, cambios); toast(ok ? "Coordinación marcada como OK" : "Coordinación desmarcada"); return true;
}
function fichaLectura(p) {
  const rs = riesgos(p, S.elementos.filter(e => e.proyecto_id === p.id).length);
  const fila = (on, l, a, b, h, ev) => on === false ? "" : `<tr class="${ev ? "ev" : ""}"><td>${l}</td><td>${fd(a)}${b && b !== a ? "–" + fd(b) : ""}</td><td>${esc(h || "—")}</td></tr>`;
  // Desglose por vehículo debajo de Carga y de Desmontaje: camión · proveedor, su fecha y su hora
  const vehs = (on, fase, f0) => on === false ? "" : (Array.isArray(p.vehiculos) ? p.vehiculos : []).filter(x => x && (x.fase || "Carga") === fase && (x.tipo || x.proveedor || x.hora || x.fecha))
    .map(x => ({ ...x, fecha: x.fecha || f0 })).sort((a, b) => ((a.fecha || "") + (a.hora || "")).localeCompare((b.fecha || "") + (b.hora || "")))
    .map((x, i) => `<tr class="veh"><td><span class="veh-n">Vehículo ${i + 1}</span> ${esc(x.tipo || "Sin tipo")} · ${x.proveedor ? esc(x.proveedor) : `<span class="veh-f">sin proveedor</span>`}</td><td>${fd(x.fecha)}</td><td>${x.hora ? esc(x.hora) : `<span class="veh-f">sin hora</span>`}</td></tr>`).join("");
  return `${rs.length ? `<div class="card avisos ${neonOn() ? "neon" : ""}">${rs.map(r => `<div>⚠ ${esc(r)}</div>`).join("")}</div>` : ""}<div class="fgrid"><div class="card"><dl class="kv">
    <dt>Estado</dt><dd>${(() => { const st = stats(p.id), eo = estadoOp(p, st), au = estadoAuto(p, st); return `<span class="pill" style="background:${COL_OP[eo]}26;color:var(--ink)">${esc(eo)}</span>${p.estado_forzado ? ` <span class="code">✎ puesto a mano${p.estado_forzado_nota ? ": " + esc(p.estado_forzado_nota) : ""} · automático sería «${esc(au)}»</span>` : ` <span class="code">automático</span>`}`; })()}</dd>
    <dt>Estado comercial</dt><dd><span class="pill" style="background:${COL_COM[estadoCom(p)]}26;color:var(--ink)">${estadoCom(p)}</span></dd>
    <dt>Front</dt><dd>${esc(p.front_nombre || "—")}</dd>
    <dt>Coordinación</dt><dd class="coord">${p.coordinacion_ok ? `<span class="pill ok">✓ Coordinado</span> <span class="code">${esc(p.coordinacion_por || "")}${p.fecha_coordinacion ? " · " + new Date(p.fecha_coordinacion).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""}</span>` : `<span class="pill warn">Sin coordinar</span>`}
      ${can("coord") ? `<button class="btn sm ${p.coordinacion_ok ? "ghost" : "lime"}" id="bcoord">${p.coordinacion_ok ? "Quitar coordinación OK" : "Marcar coordinación OK"}</button>` : ""}</dd>
    <dt>Cliente</dt><dd>${p.cliente && can("contactos") ? `<a href="#/contactos/buscar/${encodeURIComponent(p.cliente)}" style="color:var(--lime-d)" title="Ver la ficha de contacto">${esc(p.cliente)}</a>` : esc(p.cliente || "—")}</dd>
    <dt>Ubicación</dt><dd>${esc(p.ubicacion || "—")}</dd>
    <dt>Vehículos carga</dt><dd>${esc(p.transporte_ida || "—")}</dd>
    <dt>Vehículos desmontaje</dt><dd>${esc(p.transporte_vuelta || (Array.isArray(p.vehiculos) && p.vehiculos.length ? "" : p.transporte_ida) || "—")}</dd>
    ${!(Array.isArray(p.vehiculos) && p.vehiculos.length) && p.tipo_vehiculo ? `<dt>Vehículo</dt><dd>${esc(p.tipo_vehiculo)}</dd>` : ""}
    <dt>Necesidades</dt><dd>${esc(p.necesidades || "—")}</dd>
    <dt>Palet máximo</dt><dd>${paletTxt(p) ? esc(paletTxt(p)) : "Sin límite indicado"}</dd>
    <dt>Carpeta</dt><dd>${p.carpeta ? `<a href="${esc(p.carpeta)}" target="_blank" rel="noopener" style="color:var(--lime-d)">Abrir en SharePoint ↗</a>` : "—"}</dd>
  </dl></div>
  <div class="card"><table class="f"><tr><th>Fase</th><th>Fecha</th><th>Hora</th></tr>
    ${fila(p.hay_carga, "Carga en fábrica", p.fecha_carga, p.fecha_carga_fin, p.hora_carga)}${vehs(p.hay_carga, "Carga", p.fecha_carga)}
    ${fila(p.hay_montaje, "Montaje", p.fecha_montaje, p.fecha_montaje_fin, p.hora_montaje)}
    ${fila(p.hay_evento, "Evento", p.evento_inicio, p.evento_fin, p.hora_evento, true)}
    ${fila(p.hay_desmontaje, "Desmontaje", p.fecha_desmontaje, p.fecha_desmontaje_fin, p.hora_desmontaje)}${vehs(p.hay_desmontaje, "Desmontaje", p.fecha_desmontaje)}
    ${fila(p.hay_retorno, "Descarga en fábrica", p.fecha_descarga, p.fecha_descarga_fin, p.hora_descarga)}
  </table></div></div>
  ${can("proyEditar") ? `<a class="btn ghost wide" href="#/p/${p.id}/editar">Editar ficha del proyecto</a>
  <button class="btn ${p.archivado ? "lime" : "ghost"} wide" id="barch" style="margin-top:8px">${p.archivado ? "Desarchivar proyecto" : "🗄 Archivar proyecto"}</button>
  ${p.archivado ? `<p class="hint" style="text-align:center">Archivado${p.archivado_por ? " por " + esc(p.archivado_por) : ""}${p.fecha_archivado ? " el " + new Date(p.fecha_archivado).toLocaleDateString("es-ES") : ""}</p>` : ""}` : ""}`;
}
// ---------- Conexiones (historial de uso; se guardan 90 días, solo SuperAdmin ve las de todos) ----------
// Una línea por cada vez que se abre la app; mientras está abierta y a la vista, «última actividad» se actualiza cada 5 min.
// Si vuelve tras más de 30 min sin usarla, cuenta como conexión nueva.
function registraConexion() {
  if (S.conex) return;
  const disp = /iPad|Tablet/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "Tableta" : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? "Móvil" : "Ordenador";
  const nueva = () => { const id = crypto.randomUUID(); S.conex = { id, t: Date.now() }; sb.from("conexiones").insert({ id, dispositivo: disp }).then(() => { }, () => { }); };
  const latido = () => {
    if (document.visibilityState !== "visible" || !S.user) return;
    if (Date.now() - S.conex.t > 30 * 60e3) return nueva();
    S.conex.t = Date.now();
    sb.from("conexiones").update({ ultima: new Date().toISOString() }).eq("id", S.conex.id).then(() => { }, () => { });
  };
  nueva();
  setInterval(latido, 5 * 60e3);
  document.addEventListener("visibilitychange", latido);
}
const haceTxt = ts => {
  if (!ts) return "Nunca";
  const d = new Date(ts), m = Math.round((Date.now() - d) / 60e3);
  if (m < 2) return "Ahora";
  if (m < 60) return `Hace ${m} min`;
  const hh = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  const dias = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  if (dias === 0) return `Hoy ${hh}`;
  if (dias === 1) return `Ayer ${hh}`;
  if (dias < 7) return `Hace ${dias} días`;
  return d.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: dias > 300 ? "numeric" : undefined });
};
async function historialConexiones(uid, nombre) {
  const { data, error } = await sb.from("conexiones").select("inicio,ultima,dispositivo").eq("user_id", uid).order("inicio", { ascending: false }).limit(60);
  const m = document.createElement("div"); m.className = "modal";
  const f = ts => new Date(ts).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const dur = (a, b) => { const min = Math.round((new Date(b) - new Date(a)) / 60e3); return min < 5 ? "" : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`; };
  m.innerHTML = `<div class="card mbox"><h2>Conexiones · ${esc(nombre)}</h2><p class="hint">Últimos 90 días (máximo 60). Cada línea es una vez que abrió la app.</p>
    <div style="max-height:60vh;overflow:auto">${error ? `<div class="empty">${esc(error.message)}</div>` : (data || []).length ? data.map(x => `<div class="crow"><div><b>${esc(f(x.inicio))}</b><div class="code">${esc(x.dispositivo || "")}${dur(x.inicio, x.ultima) ? " · activo " + dur(x.inicio, x.ultima) : ""}</div></div></div>`).join("") : `<div class="empty">Sin conexiones registradas.</div>`}</div>
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" id="hcx">Cerrar</button></div></div>`;
  document.body.appendChild(m);
  const cerrar = () => m.remove();
  m.querySelector("#hcx").onclick = cerrar; m.onclick = e => { if (e.target === m) cerrar(); };
}

async function vUsuarios() {
  if (!can("usuarios")) { $app.innerHTML = `<div class="empty">Solo el SuperAdmin gestiona usuarios.</div>`; return; }
  const [u, inv, cx] = await Promise.all([sb.from("perfiles").select("*").order("email"), sb.from("invitaciones").select("*").is("usada", null).order("creada"), sb.rpc("resumen_conexiones")]);
  const CX = new Map(((cx && cx.data) || []).map(r => [r.user_id, r]));
  const ultTxt = id => { const r = CX.get(id); return `<button class="link" data-hist="${id}" title="Ver historial de conexiones">🕘 ${r ? `${esc(haceTxt(r.ultima))}${r.dispositivo && r.dispositivo !== "Inicio de sesión" ? " · " + esc(r.dispositivo) : ""}${r.sesiones_30d ? ` · ${r.sesiones_30d} en 30 días` : ""}` : "Sin conexiones"}</button>`; };
  if (u.error || inv.error) { $app.innerHTML = `<div class="empty">${esc((u.error || inv.error).message)}</div>`; return; }
  const optPf = pf => PERFILES.map(([k, l]) => `<option value="${k}" ${k === pf ? "selected" : ""}>${l}</option>`).join("");
  const desc = pf => (PERFILES.find(x => x[0] === pf) || [])[2] || "";
  // Perfil sugerido según el grupo de su ficha en planificación
  const sugerido = o => o && ({ Fronts: "front", OT: "ot", Taller: "operario", Externos: "operario" }[o.grupo]);
  const ops = S.operarios.filter(o => o.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const selOp = (id, val) => `<select ${id}><option value="">— Sin vincular —</option>${ops.map(o => `<option value="${o.id}" ${o.id === val ? "selected" : ""}>${esc(o.nombre)} · ${esc(o.grupo || "")}</option>`).join("")}</select>`;
  const opNomU = id => (S.operarios.find(o => o.id === id) || {}).nombre;
  const yo = S.user.id;
  const orden = Object.fromEntries(PERFILES.map(([k], i) => [k, i]));
  // Orden: primero los activos, del último acceso más reciente al más antiguo (sin conexiones al final); después los que no tienen acceso
  const ult = x => (CX.get(x.user_id) || {}).ultima || "";
  const lista = [...u.data].sort((a, b) => (!!b.aprobado - !!a.aprobado) || ult(b).localeCompare(ult(a)) || (a.nombre || a.email).localeCompare(b.nombre || b.email));
  const abiertos = S.uAbiertos || (S.uAbiertos = new Set());
  $app.innerHTML = `<h1>Usuarios</h1>
  <p class="hint">Solo entran las personas invitadas. Invita con su email y elige su perfil: el perfil decide qué ve y qué puede hacer. Al guardar se abre un correo en tu Outlook ya redactado con el enlace y las instrucciones: solo tienes que pulsar Enviar.</p>
  <details class="card"><summary class="link">Qué puede hacer cada perfil</summary><div class="pfl">${PERFILES.map(([k, l, d]) => `<div class="crow"><b>${l}</b><span class="code">${d}</span></div>`).join("")}</div></details>
  <form id="finv" class="card frm"><h2>+ Invitar</h2>
    <div class="two"><label>Email<input id="iem" type="email" required placeholder="nombre@doinn.es"></label>
    <label>Nombre<input id="inom" placeholder="Nombre y primer apellido"></label></div>
    <div class="two"><label>Su ficha en planificación${selOp('id="iop"', null)}</label>
    <label>Perfil<select id="ipf">${optPf("operario")}</select></label></div>
    <div class="code" id="ipfd" style="margin:2px 0 10px">${desc("operario")}</div>
    <button class="btn lime wide">Guardar invitación y preparar correo</button></form>
  ${inv.data.length ? `<div class="card"><h2>Invitaciones pendientes <small class="code">${inv.data.length}</small></h2>${inv.data.map(x => `<div class="crow"><div><b>${esc(x.email)}</b> <span class="pill">${esc(PERFIL_TXT[perfilDe(x)] || "")}</span><div class="code">${esc(x.nombre || "")}${x.operario_id ? " · ficha: " + esc(opNomU(x.operario_id) || "") : ""} · aún no ha creado su cuenta</div></div><div class="row" style="gap:10px"><button class="link" data-icor="${esc(x.email)}">✉ Enviar correo</button><button class="link" data-idel="${esc(x.email)}">Anular</button></div></div>`).join("")}</div>` : ""}
  <h2 style="margin-top:18px">Con acceso <small class="code">${u.data.length}</small></h2>
  ${lista.map(x => { const pf = perfilDe(x); const ab = abiertos.has(x.user_id); return `<div class="card u ${ab ? "abierta" : ""}" data-id="${x.user_id}"><div class="crow u-cab" style="border:0;padding:0"><div><b>${esc(x.nombre || x.email)}</b> <span class="pill">${esc(PERFIL_TXT[pf] || pf)}</span><div class="code">${esc(x.email)} · ${x.aprobado ? "Activo" : "Sin acceso"}${x.operario_id ? " · ficha: " + esc(opNomU(x.operario_id) || "") : " · sin ficha vinculada"}</div><div class="code" style="margin-top:2px">Última conexión: ${ultTxt(x.user_id)}</div></div>
    ${x.user_id === yo ? `<span class="pill">Tú</span>` : `<div class="row u-acc"><button class="btn sm ${x.aprobado ? "ghost" : "lime"}" data-acc>${x.aprobado ? "Quitar acceso" : "Dar acceso"}</button><button class="u-tog" data-tog aria-expanded="${ab}" title="${ab ? "Ocultar" : "Ver perfil y ficha"}">▾</button></div>`}</div>
    ${x.user_id === yo ? "" : `<div class="u-det" ${ab ? "" : "hidden"}><div class="two frm" style="margin-top:10px"><label>Perfil<select data-pf>${optPf(pf)}</select></label><label>Su ficha en planificación${selOp("data-op", x.operario_id)}</label></div>
    <div class="code">${desc(pf)}</div></div>`}</div>`; }).join("")}`;
  const $ = id => document.getElementById(id);
  $("ipf").onchange = () => $("ipfd").textContent = desc($("ipf").value);
  $("iop").onchange = () => { const s = sugerido(S.operarios.find(x => x.id === +$("iop").value)); if (s) { $("ipf").value = s; $("ipfd").textContent = desc(s); } };
  $("finv").onsubmit = async ev => {
    ev.preventDefault();
    const d = deriva($("ipf").value);
    const row = { email: $("iem").value.trim().toLowerCase(), nombre: $("inom").value.trim() || null, ...d, invitado_por: S.user.email, usada: null, operario_id: $("iop").value ? +$("iop").value : null };
    if (u.data.some(x => x.email === row.email)) return toast("Ese email ya tiene cuenta: cambia su perfil abajo.");
    const { error } = await sb.from("invitaciones").upsert(row);
    if (error) return toast(error.message);
    toast("Invitación guardada. Se abre tu correo para enviársela."); correoInvitacion(row); vUsuarios();
  };
  $app.querySelectorAll("[data-hist]").forEach(b => b.onclick = () => { const x = u.data.find(z => z.user_id === b.dataset.hist); historialConexiones(b.dataset.hist, (x && (x.nombre || x.email)) || ""); });
  $app.querySelectorAll("[data-icor]").forEach(b => b.onclick = () => correoInvitacion(inv.data.find(x => x.email === b.dataset.icor)));
  $app.querySelectorAll("[data-idel]").forEach(b => b.onclick = async () => { await sb.from("invitaciones").delete().eq("email", b.dataset.idel); vUsuarios(); });
  $app.querySelectorAll(".u").forEach(el => {
    const id = el.dataset.id, x = u.data.find(z => z.user_id === id);
    const upd = async (c, msg) => { const { error } = await sb.from("perfiles").update(c).eq("user_id", id); toast(error ? error.message : msg); if (!error) vUsuarios(); };
    const a = el.querySelector("[data-acc]"); if (a) a.onclick = () => upd({ aprobado: !x.aprobado }, x.aprobado ? "Acceso retirado" : "Acceso activado");
    const r = el.querySelector("[data-pf]"); if (r) r.onchange = () => upd(deriva(r.value), `Perfil: ${PERFIL_TXT[r.value]}`);
    const so = el.querySelector("[data-op]"); if (so) so.onchange = () => upd({ operario_id: so.value ? +so.value : null }, "Ficha vinculada");
    // Desplegar: con la flecha o pulsando en la cabecera de la tarjeta (fuera de botones y enlaces)
    const det = el.querySelector(".u-det"), tog = el.querySelector("[data-tog]");
    if (det && tog) {
      const abre = v => { det.hidden = !v; el.classList.toggle("abierta", v); tog.setAttribute("aria-expanded", v); tog.title = v ? "Ocultar" : "Ver perfil y ficha"; v ? abiertos.add(id) : abiertos.delete(id); };
      tog.onclick = () => abre(det.hidden);
      el.querySelector(".u-cab").onclick = ev => { if (!ev.target.closest("button,a,select,input")) abre(det.hidden); };
    }
  });
}
function vProximamente(t) {
  $app.innerHTML = `<h1>${t}</h1><div class="card empty">Esta pantalla llega en los próximos días.</div>`;
}

// ---------- router ----------
// ---------- Ver como… (solo SuperAdmin): muestra la app con los permisos de otro perfil ----------
// Es solo de visualización: lo que se guarde se guarda con los permisos reales (SuperAdmin) en la base de datos.
function aplicaVerComo(k) {
  const real = S.perfilReal;
  if (!real || real.rol !== "superadmin" || !k || k === "superadmin" || !DERIVA[k]) { S.verComo = null; S.perfil = real; sessionStorage.removeItem("doinn_vercomo"); }
  else { S.verComo = k; S.perfil = { ...real, ...deriva(k), aprobado: true }; sessionStorage.setItem("doinn_vercomo", k); }
  // El aviso «Viendo como…» lo pinta la cabecera (pintaUsuario), junto al nombre: así no tapa el menú inferior
}
function verComo(k) { aplicaVerComo(k); pintaUsuario(); S.dirty = true; route(); }
// Barra de menú: marca la página actual y oculta lo que el perfil no ve
function pintaTabs() {
  pintaBarra(); // en el ordenador puede llevar los botones que haya elegido el usuario
  const h = location.hash.replace(/^#\/?/, "").split("/");
  document.querySelectorAll("#tabs a[data-t]").forEach(a => a.classList.toggle("on", (a.dataset.t === (h[0] || "proyectos")) || (h[0] === "p" && a.dataset.t === "proyectos")));
  document.querySelectorAll("#tabs a[data-t]").forEach(a => a.hidden = !ver(a.dataset.t));
  // Escanear siempre en el centro de la barra, tenga el perfil las pestañas que tenga
  { const vis = [...document.querySelectorAll("#tabs a[data-t]")].filter(a => !a.hidden && a.dataset.t !== "menu"), esc = vis.find(a => a.dataset.t === "escanear");
    if (esc) { const otras = vis.filter(a => a !== esc); otras.splice(Math.floor(vis.length / 2), 0, esc); otras.forEach((a, i) => a.style.order = i); } }
}
async function route() {
  if (!S.user) return;
  // La cuenta de la tele solo ve la pantalla de taller, escriba lo que escriba en la dirección
  if (miPerfil() === "tv") { if (location.hash !== "#/tv") { history.replaceState(null, "", "#/tv"); } else if (document.body.classList.contains("tv")) return; pintaTabs(); return vTv(ctx()); }
  // El PC de taller solo ve Planificación, Pulso y Acuerdos; cualquier otra dirección vuelve a Planificación
  document.body.classList.toggle("pc-taller", miPerfil() === "pc_taller");
  if (miPerfil() === "pc_taller" && !rutaPcTaller(location.hash)) history.replaceState(null, "", "#/plan");
  pintaNav(null);
  $app.classList.remove("ancho"); document.body.classList.remove("plan-min");
  const h = location.hash.replace(/^#\/?/, "").split("/");
  // Presencia (solo oficina): quién más tiene abierto este proyecto o la planificación
  import("./presencia.js" + V).then(m => m.presencia({ sb, S, esc, perfil: perfilDe(S.perfilReal) }, h[0] === "p" && h[1] ? "p:" + h[1] : h[0] === "plan" ? "plan" : null)).catch(() => { });
  // Cartera: al entrar desde otra página se abre sin filtros (todos los Fronts, sin cliente ni meses)
  if (h[0] !== S._pagAnt) { if (h[0] === "cartera") S.cart = null; S._pagAnt = h[0]; }
  pintaTabs();
  // Ancho de página: las listas y tablas ocupan toda la pantalla; formularios, fichas de detalle y escáner se quedan en un ancho cómodo de leer
  $app.dataset.w = h[0] === "nuevo" || (h[0] === "p" && ["editar", "desp"].includes(h[2])) ? "form" : h[0] === "escanear" ? "scan" : (h[0] === "p" && h[2] === "el") || h[0] === "inv" || h[0] === "melamina" || h[0] === "usuarios" || h[0] === "presupuestos" ? "det" : h[0] === "compras" || h[0] === "incidencias" ? "ancho" : "";
  const pag = h[0] === "p" ? (h[2] && ["editar", "desp", "el"].includes(h[2]) ? (h[2] === "editar" ? "ficha" : h[2] === "desp" ? "despiece" : "elementos") : null) : (h[0] === "tv" ? "plan" : h[0] || "proyectos");
  if (pag && pag !== "usuarios" && pag !== "nuevo" && !ver(pag)) { const pri = TODAS.find(x => ver(x) && ["proyectos", "plan", "escanear", "muelle", "panel"].includes(x)); if (pri && pri !== pag) { toast(`Tu perfil no tiene acceso a «${NOM_PAG[pag] || pag}».`); location.hash = pri === "proyectos" ? "#/" : "#/" + pri; return; } $app.innerHTML = `<div class="empty">No tienes acceso a esta página.</div>`; return; }
  if (h[0] === "nuevo") return can("proyCrear") ? vFicha(ctx(), null) : vProyectos();
  if (h[0] === "p" && h[2] === "editar") { const p = S.proyectos.find(x => x.id === +h[1]); return p && can("proyEditar") ? vFicha(ctx(), p) : vProyecto(h[1]); }
  if (h[0] === "p" && h[2] === "desp") { const p = S.proyectos.find(x => x.id === +h[1]); return p ? vElementoForm(ctx(), p, h[3]) : vProyectos(); }
  if (h[0] === "p" && h[2] === "el") { const p = S.proyectos.find(x => x.id === +h[1]); S.dirty = true; return p ? vElemento(ctx(), p, h[3]) : vProyectos(); }
  if (h[0] === "p") return vProyecto(h[1], h[2] || "");
  if (h[0] === "menu") return (await import("./menu.js" + V)).vMenu(ctx());
  if (h[0] === "contactos") return (await import("./contactos.js" + V)).vContactos(ctx(), h[1] || "", h[2] || "");
  if (h[0] === "tareas") return (await import("./tareas.js" + V)).vTareas(ctx());
  if (h[0] === "usuarios") return vUsuarios();
  if (h[0] === "cartera") return vCartera(ctx());
  if (h[0] === "compras") return (await import("./compras.js" + V)).vCompras(ctx(), h[1] || "");
  if (h[0] === "melamina") return vMelamina(ctx());
  if (h[0] === "mant") return (await import("./mantenimiento.js" + V)).vMant(ctx(), h[1] || "", h[2] || "");
  if (h[0] === "maq") return (await import("./mantenimiento.js" + V)).vMaqQR(ctx(), h[1] || "");
  if (h[0] === "incidencias") return (await import("./incidencias.js" + V)).vIncidencias(ctx(), h[1] || "", h[2] || "");
  if (h[0] === "historial") return vHistorial(ctx());
  if (h[0] === "inventario") return vInventario(ctx(), h[1] || "lista");
  if (h[0] === "inv") return vInventario(ctx(), h[1] || "lista", h[2], h[3]);
  if (h[0] === "presupuestos") return vPresupuestos(ctx());
  if (h[0] === "plan") return vPlan(ctx(), h[1] || "proyectos", h[2] || "");
  if (h[0] === "tv") return vTv(ctx());
  if (h[0] === "escanear") return vEscanear(ctx());
  if (h[0] === "muelle") return vMuelle(ctx(), h[1] || "");
  if (h[0] === "panel" && h[1] === "direccion") return (await import("./horas.js" + V)).vDireccion(ctx(), h[2] || "");
  if (h[0] === "panel") { if (S.dirty) { S.dirty = false; try { await cargar(); } catch { } } return vPanel(ctx(), h[1] || ""); }
  if (S.dirty) { S.dirty = false; try { await cargar(); } catch { } }
  return vProyectos();
}
window.addEventListener("hashchange", route);
iniciaCabecera({ S, sb, esc, toast, puede, can, pintaTabs, perfilTxt: () => PERFIL_TXT[miPerfil()] || "", verHerr, verInv, verPres, verCartera, verCompras: () => can("compras"), verMant: () => can("mant"), verIncid: () => can("incidVer"), verHist: () => can("historial"), verTv: () => ver("plan"), pcTaller: () => miPerfil() === "pc_taller", rerender: () => route(),
  verComo: { real: () => !!(S.perfilReal && S.perfilReal.rol === "superadmin"), actual: () => S.verComo || "superadmin", opciones: PERFILES.filter(([k]) => k !== "tv").map(([k, l]) => [k, l]), set: k => verComo(k) } });

async function arrancar(session) {
  S.user = session?.user || null;
  if (!S.user) return vLogin();
  document.body.classList.remove("noauth");
  const { data: perfil } = await sb.from("perfiles").select("*").eq("user_id", S.user.id).maybeSingle();
  S.perfil = perfil; S.perfilReal = perfil;
  aplicaVerComo(sessionStorage.getItem("doinn_vercomo"));
  pintaUsuario();
  if (!perfil || !perfil.aprobado) return vPendiente();
  registraConexion();
  // Preferencias de la cuenta cambiadas en otro dispositivo (la sesión guardada puede ir con retraso)
  sb.auth.getUser().then(({ data }) => { if (data?.user && data.user.id === S.user?.id) { S.user = data.user; aplicaMenu(); } }).catch(() => { });
  // Horas extra: personas que revisa este usuario (Óscar y Said, fábrica; Rubén, Alfonso y Marco)
  try { const { data } = await sb.from("horas_revisores").select("*").eq("revisor_id", perfil.operario_id || -1); S.horasRev = data || []; } catch { S.horasRev = []; }
  try { await cargar(); } catch (e) { $app.innerHTML = `<div class="empty">Error cargando datos: ${esc(e.message)}</div>`; return; }
  // Pantalla al entrar (sin enlace directo): el operario va a Escanear; oficina y dirección, al Menú
  if (!location.hash.replace(/^#\/?/, "")) history.replaceState(null, "", miPerfil() === "tv" ? "#/tv" : miPerfil() === "pc_taller" ? "#/plan" : miPerfil() === "operario" && can("escaner") ? "#/escanear" : "#/menu");
  route();
}
sb.auth.onAuthStateChange((ev, session) => {
  if (S.recuperando) return;
  // Al volver a la pestaña, Supabase repite «SIGNED_IN» con la misma sesión: no volvemos a pintar (se perdería lo que se esté rellenando)
  if (ev !== "SIGNED_OUT" && S.user && S.perfil && session?.user?.id === S.user.id) { S.user = session.user; return; }
  if (ev === "SIGNED_IN" || ev === "SIGNED_OUT" || ev === "INITIAL_SESSION") setTimeout(() => arrancar(session), 0);
});
// Avisa a quien tenga abierta una versión anterior a la publicada
import("./version.js" + V).then(m => m.vigilaVersion()).catch(() => { });
