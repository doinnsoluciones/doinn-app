// Avisos (notificaciones) · campana de la cabecera.
// Los avisos los crea la base de datos (sql/049_notificaciones.sql); aquí solo se ven, se marcan como leídos y llevan al sitio.
// Cada usuario ve solo los suyos. El SuperAdmin puede ver además los de todos («Todos»), solo para revisar.

const ic = {
  campana: `<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg>`,
  asignacion: `<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 21c1.2-3.6 3.8-5.5 7-5.5s5.8 1.9 7 5.5M19 8v6M16 11h6"/></svg>`,
  planificacion: `<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>`,
  acuerdo: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/></svg>`,
  vence: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  incidencia: `<svg viewBox="0 0 24 24"><path d="M12 3l10 18H2zM12 10v5M12 18v.01"/></svg>`,
  proyecto: `<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
};
ic.tarea = ic.acuerdo;
ic.ajustes = `<svg viewBox="0 0 24 24"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>`;
ic.movil = `<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>`;
ic.compartir = `<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>`;
ic.mas = `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`;

// Tipos de aviso (para las preferencias)
const TIPOS = [
  ["asignacion", "Asignaciones a proyectos"], ["planificacion", "Cambios en tu planificación"], ["acuerdo", "Acuerdos del Pulso a tu nombre"],
  ["tarea", "Tareas que te asignan"], ["vence", "Acuerdos y tareas que vencen mañana"], ["incidencia", "Incidencias que te toca resolver"],
  ["proyecto", "Proyectos confirmados o cancelados"],
];

// ---------- Avisos en el móvil (push web) ----------
const pushSoportado = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalada = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const b64 = s => { const p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, c => c.charCodeAt(0)); };
async function miSuscripcion() {
  if (!pushSoportado()) return null;
  const reg = await navigator.serviceWorker.getRegistration("./");
  return reg ? reg.pushManager.getSubscription() : null;
}
// ¿Este dispositivo recibe avisos? "si" · "no" · "bloqueado" · "iphone" (falta instalarla) · "no-soportado"
async function estadoPush() {
  if (!pushSoportado()) return esIOS() && !instalada() ? "iphone" : "no-soportado";
  if (Notification.permission === "denied") return "bloqueado";
  return Notification.permission === "granted" && await miSuscripcion() ? "si" : "no";
}
async function activaPush() {
  const { sb, toast } = A;
  try {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { toast(perm === "denied" ? "Has bloqueado los avisos. Actívalos en los ajustes del navegador." : "No se han activado los avisos."); return false; }
    const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    await navigator.serviceWorker.ready;
    const { data, error } = await sb.functions.invoke("enviar-push", { body: { accion: "clave" } });
    if (error || !data || !data.clave) { toast("Los avisos en el móvil aún no están configurados. Avisa al administrador."); return false; }
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(data.clave) });
    const j = sub.toJSON();
    const r = await sb.rpc("push_registrar", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_agente: navigator.userAgent });
    if (r.error) throw r.error;
    toast("Avisos activados en este dispositivo"); return true;
  } catch (e) { toast("No se han podido activar: " + (e.message || e)); return false; }
}
async function desactivaPush() {
  const sub = await miSuscripcion();
  if (sub) { const ep = sub.endpoint; try { await sub.unsubscribe(); } catch { } await A.sb.from("push_suscripciones").delete().eq("endpoint", ep); }
  A.toast("Avisos desactivados en este dispositivo");
}
// Al entrar: si este dispositivo ya estaba suscrito, se asegura de que quede a nombre del usuario conectado
async function renuevaPush() {
  try {
    if (!pushSoportado() || Notification.permission !== "granted") return;
    const sub = await miSuscripcion(); if (!sub) return;
    const j = sub.toJSON();
    await A.sb.rpc("push_registrar", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_agente: navigator.userAgent });
  } catch { }
}
// Al pulsar un aviso del móvil con la app ya abierta, el service worker pide ir al sitio del aviso
if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => {
  const d = e.data || {};
  if (d.tipo === "ir" && typeof d.url === "string") { const i = d.url.indexOf("#/"); if (i >= 0) location.hash = d.url.slice(i); }
});

let A = null;            // { sb, S, esc } de la app
let uid = null, canal = null, sondeo = null, noLeidas = 0, verTodos = false, nombres = null;

const hace = t => {
  const m = Math.max(0, Math.round((Date.now() - new Date(t)) / 6e4));
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  if (m < 1440) return `hace ${Math.round(m / 60)} h`;
  const d = Math.round(m / 1440);
  return d < 7 ? `hace ${d} d` : new Date(t).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" });
};
const esSuper = () => !!(A?.S?.perfilReal && A.S.perfilReal.rol === "superadmin");

// Se llama al entrar (y al salir, con usuario null)
export function iniciaAvisos(api) {
  A = api;
  const nuevo = api.S.user && api.S.perfil && api.S.perfil.aprobado ? api.S.user.id : null;
  if (nuevo === uid) return pinta();
  para();
  uid = nuevo;
  if (!uid) return pinta();
  cuenta();
  renuevaPush();
  // Tiempo real; y por si la conexión se corta, un repaso cada 60 s y al volver a la pestaña
  try {
    canal = A.sb.channel("avisos-" + uid)
      .on("postgres_changes", { event: "*", schema: "public", table: "notificaciones", filter: `destinatario=eq.${uid}` }, () => { cuenta(); refrescaPanel(); })
      .subscribe();
  } catch { canal = null; }
  sondeo = setInterval(cuenta, 60000);
  document.addEventListener("visibilitychange", alVolver);
}
function alVolver() { if (document.visibilityState === "visible" && uid) cuenta(); }
function para() {
  if (canal) { try { A.sb.removeChannel(canal); } catch { } canal = null; }
  clearInterval(sondeo); sondeo = null;
  document.removeEventListener("visibilitychange", alVolver);
  noLeidas = 0; verTodos = false;
  cierraPanel();
}

async function cuenta() {
  if (!uid) return;
  const { count, error } = await A.sb.from("notificaciones").select("id", { count: "exact", head: true }).eq("destinatario", uid).is("leida_en", null);
  if (!error) { noLeidas = count || 0; pinta(); }
}

// Botón de la campana en la cabecera (siempre visible, también en el móvil)
function pinta() {
  const el = document.getElementById("hbell"); if (!el) return;
  if (!uid) { el.innerHTML = ""; return; }
  const n = noLeidas > 99 ? "99+" : noLeidas;
  const txt = noLeidas ? `${noLeidas} aviso${noLeidas > 1 ? "s" : ""} sin leer` : "Avisos";
  el.innerHTML = `<button class="hd-bell" id="hbellb" title="${txt}" aria-label="${txt}">${ic.campana}${noLeidas ? `<span class="hd-badge">${n}</span>` : ""}</button>`;
  el.querySelector("button").onclick = e => { e.stopPropagation(); document.querySelector(".av-panel") ? cierraPanel() : abrePanel(); };
}

function cierraPanel() {
  document.querySelector(".av-panel")?.remove();
  document.removeEventListener("click", fuera);
}
function fuera(e) { const p = document.querySelector(".av-panel"); if (p && !p.contains(e.target)) cierraPanel(); }

async function abrePanel() {
  cierraPanel();
  const p = document.createElement("div");
  p.className = "av-panel"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Avisos");
  p.innerHTML = `<div class="av-cab"><b>Avisos</b><span class="av-sp"></span><button class="av-x" aria-label="Cerrar" title="Cerrar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div id="av_acc"></div></div><div id="av_push"></div><div class="av-lista" id="av_lista"><div class="av-vacio">Cargando…</div></div>
    <div class="av-pie"><button class="link" id="av_aj">${ic.ajustes} Ajustes de avisos</button></div>`;
  document.body.appendChild(p);
  p.querySelector(".av-x").onclick = cierraPanel;
  p.querySelector("#av_aj").onclick = e => { e.stopPropagation(); cierraPanel(); ajustes(); };
  franjaPush();
  setTimeout(() => document.addEventListener("click", fuera), 0);
  await refrescaPanel();
}

async function refrescaPanel() {
  const p = document.querySelector(".av-panel"); if (!p || !uid) return;
  const { esc } = A;
  let q = A.sb.from("notificaciones").select("id,destinatario,tipo,titulo,texto,enlace,actualizada,leida_en,autor,origen").order("actualizada", { ascending: false }).limit(verTodos ? 100 : 40);
  if (!verTodos) q = q.eq("destinatario", uid);
  const { data, error } = await q;
  const L = p.querySelector("#av_lista"), acc = p.querySelector("#av_acc");
  acc.innerHTML = (`${esSuper() ? `<span class="av-modo"><button data-m="mios" class="${verTodos ? "" : "on"}">Míos</button><button data-m="todos" class="${verTodos ? "on" : ""}">Todos</button></span>` : ""}
    ${!verTodos && noLeidas ? `<button class="link" id="av_todo">Marcar todo como leído</button>` : ""}`).trim();
  acc.querySelectorAll("[data-m]").forEach(b => b.onclick = async e => { e.stopPropagation(); verTodos = b.dataset.m === "todos"; if (verTodos && !nombres) await cargaNombres(); refrescaPanel(); });
  const bt = acc.querySelector("#av_todo");
  if (bt) bt.onclick = async e => {
    e.stopPropagation();
    await A.sb.from("notificaciones").update({ leida_en: new Date().toISOString() }).eq("destinatario", uid).is("leida_en", null);
    await cuenta(); refrescaPanel();
  };
  if (error) { L.innerHTML = `<div class="av-vacio">No se han podido cargar los avisos.</div>`; return; }
  if (!data.length) { L.innerHTML = `<div class="av-vacio">${ic.campana}<div>No tienes avisos.</div><small>Aquí verás lo que te afecte: asignaciones, cambios en tu planificación, acuerdos e incidencias.</small></div>`; return; }
  L.innerHTML = data.map(n => {
    const mio = n.destinatario === uid, nueva = !n.leida_en;
    const para = verTodos ? `<span class="av-para">Para ${esc((nombres && nombres.get(n.destinatario)) || "—")}</span>` : "";
    return `<button class="av-it ${nueva ? "nueva" : ""}" data-id="${n.id}" data-mio="${mio ? 1 : ""}" data-h="${esc(n.enlace || "")}">
      <span class="av-ic t-${esc(n.tipo)}">${ic[n.tipo] || ic.campana}</span>
      <span class="av-tx"><b>${esc(n.titulo)}</b>${n.texto ? `<span>${esc(n.texto)}</span>` : ""}
        <small>${para}${hace(n.actualizada)}${n.autor ? ` · ${esc(n.autor)}` : ""}</small></span>
      ${nueva ? `<span class="av-punto" aria-label="Sin leer"></span>` : ""}</button>`;
  }).join("");
  L.querySelectorAll(".av-it").forEach(b => b.onclick = async e => {
    e.stopPropagation();
    if (b.dataset.mio && b.classList.contains("nueva")) {
      b.classList.remove("nueva"); b.querySelector(".av-punto")?.remove();
      await A.sb.from("notificaciones").update({ leida_en: new Date().toISOString() }).eq("id", +b.dataset.id);
      cuenta();
    }
    const h = b.dataset.h;
    if (h && h.startsWith("#/")) { cierraPanel(); if (location.hash === h) window.dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = h; }
  });
}

async function cargaNombres() {
  const { data } = await A.sb.from("perfiles").select("user_id,nombre,email");
  nombres = new Map((data || []).map(x => [x.user_id, x.nombre || x.email]));
}

// Franja en el panel para activar los avisos en este dispositivo (solo si aún no están)
async function franjaPush() {
  const el = document.getElementById("av_push"); if (!el) return;
  const st = await estadoPush();
  if (st === "si" || st === "no-soportado") { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="av-franja">${ic.movil}<span>${st === "iphone" ? "Para recibir los avisos en el iPhone, añade Roubo a la pantalla de inicio." : st === "bloqueado" ? "Los avisos están bloqueados en este navegador." : "Recibe estos avisos también en este dispositivo."}</span>
    <button class="btn sm" id="av_act">${st === "iphone" ? "Cómo" : st === "bloqueado" ? "Ayuda" : "Activar"}</button></div>`;
  el.querySelector("#av_act").onclick = async e => {
    e.stopPropagation();
    if (st === "no") { if (await activaPush()) franjaPush(); }
    else { cierraPanel(); ajustes(); }
  };
}

// Ajustes de avisos: este dispositivo, tipos y horario silencioso
async function ajustes() {
  const { sb, esc, toast } = A;
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div class="card mbox av-aj"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Ajustes de avisos</h2><button class="link" id="aj_x">Cerrar</button></div><div class="av-vacio">Cargando…</div></div>`;
  document.body.appendChild(m);
  const cierra = () => m.remove();
  m.onclick = e => { if (e.target === m) cierra(); };
  m.querySelector("#aj_x").onclick = cierra;
  const [{ data: pf }, st] = await Promise.all([sb.from("notif_preferencias").select("*").eq("user_id", uid).maybeSingle(), estadoPush()]);
  const P = pf || { tipos_off: [], silencio: true, silencio_desde: "20:00:00", silencio_hasta: "07:00:00" };
  const hhmm = t => String(t || "").slice(0, 5);
  const disp = st === "si" ? `<p class="hint">Este dispositivo <b>recibe</b> los avisos.</p><button class="btn sm red" id="aj_off">Dejar de recibirlos aquí</button>`
    : st === "no" ? `<p class="hint">Este dispositivo todavía no recibe los avisos.</p><button class="btn sm" id="aj_on">Activar en este dispositivo</button>`
    : st === "bloqueado" ? `<p class="hint">Has bloqueado los avisos de Roubo en este navegador. Para activarlos: abre los ajustes del navegador, busca <b>Notificaciones</b> y permite las de este sitio. Después vuelve aquí.</p>`
    : st === "iphone" ? guiaIphone()
    : `<p class="hint">Este navegador no admite avisos fuera de la app. Seguirás viéndolos en la campana.</p>`;
  m.querySelector(".mbox").innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="margin:0">Ajustes de avisos</h2><button class="link" id="aj_x">Cerrar</button></div>
    <div class="pf-sec"><b>En este dispositivo</b>${disp}</div>
    <div class="pf-sec"><b>Qué avisos quieres en el móvil</b><p class="hint" style="margin:4px 0 6px">En la campana verás siempre todos.</p>
      ${TIPOS.map(([k, l]) => `<label class="m-row av-row"><span>${esc(l)}</span><input type="checkbox" class="sw" data-t="${k}" ${(P.tipos_off || []).includes(k) ? "" : "checked"}></label>`).join("")}</div>
    <div class="pf-sec"><label class="m-row av-row"><span><b>Horario silencioso</b><br><small class="code">Sin avisos en el móvil; se quedan en la campana</small></span><input type="checkbox" class="sw" id="aj_sil" ${P.silencio ? "checked" : ""}></label>
      <div class="frm" style="margin-top:8px"><div class="two"><label>Desde<input type="time" id="aj_de" value="${hhmm(P.silencio_desde)}"></label><label>Hasta<input type="time" id="aj_ha" value="${hhmm(P.silencio_hasta)}"></label></div></div></div>
    <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn sm" id="aj_ok">Guardar</button></div>
    <div id="aj_conf"></div>`;
  m.querySelector("#aj_x").onclick = cierra;
  const on = m.querySelector("#aj_on"); if (on) on.onclick = async () => { if (await activaPush()) { cierra(); ajustes(); } };
  const off = m.querySelector("#aj_off"); if (off) off.onclick = async () => { await desactivaPush(); cierra(); ajustes(); };
  if (esSuper()) configuracion(m.querySelector("#aj_conf"));
  m.querySelector("#aj_ok").onclick = async () => {
    const fila = { user_id: uid, tipos_off: [...m.querySelectorAll("[data-t]")].filter(x => !x.checked).map(x => x.dataset.t),
      silencio: m.querySelector("#aj_sil").checked, silencio_desde: m.querySelector("#aj_de").value || "20:00", silencio_hasta: m.querySelector("#aj_ha").value || "07:00", actualizada: new Date().toISOString() };
    const { error } = await sb.from("notif_preferencias").upsert(fila);
    toast(error ? error.message : "Ajustes guardados"); if (!error) cierra();
  };
}

// Guía corta para iPhone: el push solo funciona con Roubo instalada en la pantalla de inicio (iOS 16.4 o posterior)
function guiaIphone() {
  return `<p class="hint">En el iPhone, los avisos solo llegan si Roubo está en la pantalla de inicio. Es un momento:</p>
    <ol class="av-guia">
      <li>${ic.compartir}<span>Abre Roubo en <b>Safari</b> y pulsa el botón <b>Compartir</b> (abajo).</span></li>
      <li>${ic.mas}<span>Elige <b>Añadir a pantalla de inicio</b> y pulsa <b>Añadir</b>.</span></li>
      <li>${ic.movil}<span>Abre Roubo desde el <b>icono nuevo</b>, entra en la campana y pulsa <b>Activar</b>.</span></li>
    </ol>`;
}

// Solo SuperAdmin y solo mientras falten: generar las claves VAPID en este navegador para guardarlas como secretos en Supabase.
// Las claves se crean aquí (WebCrypto) y no se envían a ningún sitio: se copian a mano en Supabase.
async function configuracion(el) {
  const { data } = await A.sb.functions.invoke("enviar-push", { body: { accion: "clave" } }).catch(() => ({ data: null }));
  if (data && data.clave) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="pf-sec"><b>Configurar los avisos en el móvil (solo SuperAdmin)</b>
    <p class="hint">Falta un paso único: crear dos claves y guardarlas en Supabase. Se crean en este navegador y no se envían a ningún sitio.</p>
    <button class="btn sm" id="cf_gen">Generar claves</button><div id="cf_out"></div></div>`;
  el.querySelector("#cf_gen").onclick = async () => {
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const raw = new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey));
    const pub = btoa(String.fromCharCode(...raw)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const priv = (await crypto.subtle.exportKey("jwk", k.privateKey)).d;
    const fila = (n, v) => `<label class="cf-k"><span class="code">${n}</span><span class="cf-v"><input readonly value="${v}"><button class="btn sm" data-c="${v}">Copiar</button></span></label>`;
    el.querySelector("#cf_out").innerHTML = `<ol class="av-guia cf-pasos">
      <li><span>En Supabase, abre <b>Edge Functions › Secrets</b>.</span></li>
      <li><span>Añade estos dos secretos con su nombre exacto y pulsa <b>Save</b>:</span></li></ol>
      ${fila("VAPID_PUBLIC_KEY", pub)}${fila("VAPID_PRIVATE_KEY", priv)}
      <p class="hint">No cierres esta ventana hasta guardarlos. Si la cierras, vuelve a generar otras.</p>`;
    el.querySelectorAll("[data-c]").forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.c); A.toast("Copiada"); } catch { A.toast("Selecciónala y cópiala a mano"); } });
    el.querySelector("#cf_gen").remove();
  };
}
