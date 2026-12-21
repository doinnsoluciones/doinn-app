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
  p.innerHTML = `<div class="av-cab"><b>Avisos</b><span class="av-sp"></span><button class="av-x" aria-label="Cerrar" title="Cerrar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div id="av_acc"></div></div><div class="av-lista" id="av_lista"><div class="av-vacio">Cargando…</div></div>`;
  document.body.appendChild(p);
  p.querySelector(".av-x").onclick = cierraPanel;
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
