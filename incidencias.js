// Incidencias y aprendizajes de proyecto (sustituye al Excel «Trazabilidad_Doinn») + fichas de venues.
// Registran y cierran: Fronts y SuperAdmin. Las lecciones salen solas en la pestaña «Incidencias» del proyecto:
// mismo venue, mismo cliente o marca, y mismo tipo de elemento del despiece.
const V = new URL(import.meta.url).search;
const { reduceFoto } = await import("./elementos.js" + V);

export const ETAPAS = ["Diseño/OT", "Preproducción", "Compras/proveedor", "Fabricación", "Pintura", "Carga/envío", "Montaje", "Evento", "Desmontaje", "Retorno"];
export const TIPOS = ["Falta pieza / material", "Medida", "Plano / documentación", "Error de fabricación", "Acabado", "Golpe / daño", "Embalaje / carga", "Transporte", "Cambio o petición del cliente", "Información del cliente", "Proveedor / subcontrata", "Venue / accesos", "Montaje / personal", "Plazos / planificación", "Otro"];
export const ORIGENES = ["Cliente/agencia", "Front", "Oficina técnica", "Taller", "Proveedor", "Venue", "Transporte"];
const GRAV = ["Leve", "Media", "Grave"];
const ESTADOS = ["Abierta", "Solucionada", "No solucionada"];
const MEJ = ["Propuesta", "Aprobada", "Implantada", "Descartada"];
// Tipos de elemento para cruzar el despiece con incidencias anteriores
const TIPOS_EL = ["MOSTRADOR", "TARIMA", "CAJA DE LUZ", "CAJAS DE LUZ", "TÓTEM", "TOTEM", "ATRIL", "PODIUM", "BASTIDOR", "LONA", "ESCALERA", "TRASERA", "PANTALLA", "LACADO", "METACRILATO", "DIBOND", "MOQUETA", "VINILO", "FRONTIS", "PETO", "LED", "MESA", "CORPÓREO", "ESCENARIO", "RAMPA", "BARANDILLA"];
const NO_CLAVE = new Set(["STAND", "EVENTO", "MADRID", "BARCELONA", "NAVIDAD", "SANTANDER", "JGA", "EXTRAORDINARIA", "FERIA", "MONTAJE", "PROYECTO", "TIENDA", "EXPERIENCE", "CHRISTMAS", "GENERAL", "JUNTA", "CONVENCION", "CONVENCIÓN", "IFEMA", "XMAS", "2026", "2027", "2025"]);
const norm = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
const fdt = d => d ? new Date(d).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
const eur = n => n == null || n === "" ? "" : (+n).toLocaleString("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const tonoE = e => e === "Solucionada" ? "ok" : e === "No solucionada" ? "bad" : "warn";
const tonoG = g => g === "Grave" ? "bad" : g === "Media" ? "warn" : "";

let CACHE = null;
async function datos(sb, forzar) {
  if (CACHE && !forzar && Date.now() - CACHE.t < 60e3) return CACHE;
  const [i, v, c] = await Promise.all([
    sb.from("incidencias").select("id,elemento_id,proyecto_id,proyecto_nombre,front_nombre,fecha,texto,solucion,mejora,mejora_estado,etapa,origen,gravedad,estado,resuelta,horas,venue_id,registro,usuario,foto,tipo,para").order("fecha", { ascending: false }).limit(5000),
    sb.from("venues").select("*").order("nombre"),
    sb.from("incidencias_coste").select("*"),
  ]);
  if (i.error) throw i.error;
  const coste = new Map((c.data || []).map(x => [x.incidencia_id, x.coste]));
  CACHE = { t: Date.now(), inc: i.data || [], ven: v.data || [], coste, veCoste: !c.error };
  return CACHE;
}
const puedeReg = ctx => ctx.puede("superadmin") || ctx.can("incidReg");
const nomProy = (ctx, i) => { const p = i.proyecto_id && ctx.S.proyectos.find(x => x.id === i.proyecto_id); return p ? (p.nombre || p.codigo) : (i.proyecto_nombre || "—"); };
const venNom = (D, id) => (D.ven.find(v => v.id === id) || {}).nombre || "";

// Tarjeta de una incidencia (lista general, ficha de proyecto y lecciones)
function tarjeta(ctx, D, i, { proyecto = true, editar = false } = {}) {
  const { esc } = ctx, est = i.estado || (i.resuelta ? "Solucionada" : "Abierta"), c = D.coste.get(i.id);
  return `<div class="inc-c" data-inc="${i.id}">
    <div class="inc-h"><span class="mono">${fdt(i.fecha)}</span>${proyecto ? `<b>${esc(nomProy(ctx, i))}</b>` : ""}
      ${i.tipo && TIPOS.includes(i.tipo) ? `<span class="pill tipo">${esc(i.tipo)}</span>` : ""}${i.etapa ? `<span class="pill info">${esc(i.etapa)}</span>` : ""}${i.origen ? `<span class="pill">${esc(i.origen)}</span>` : ""}
      ${i.gravedad ? `<span class="pill ${tonoG(i.gravedad)}">${esc(i.gravedad)}</span>` : ""}<span class="pill ${tonoE(est)}">${est}</span>
      ${i.venue_id ? `<span class="code">📍 ${esc(venNom(D, i.venue_id))}</span>` : ""}${i.front_nombre ? `<span class="code">${esc(i.front_nombre)}</span>` : ""}
      ${editar ? `<button class="link" data-incedit="${i.id}">Editar</button>` : ""}</div>
    <p>${esc(i.texto || "—")}</p>
    ${i.solucion ? `<p class="inc-s"><b>Solución:</b> ${esc(i.solucion)}</p>` : ""}
    ${i.mejora ? `<p class="inc-m"><b>Mejora${i.mejora_estado ? ` · ${esc(i.mejora_estado)}` : ""}:</b> ${esc(i.mejora)}</p>` : ""}
    ${i.horas || c ? `<p class="code">${i.horas ? `${String(i.horas).replace(".", ",")} h` : ""}${i.horas && c ? " · " : ""}${c ? eur(c) : ""}</p>` : ""}
  </div>`;
}

// Formulario (alta y edición) · Fronts y SuperAdmin
function formulario(ctx, D, p, i = {}) {
  const { esc, S } = ctx, opt = (l, v) => l.map(x => `<option ${x === v ? "selected" : ""}>${x}</option>`).join("");
  const els = p ? S.elementos.filter(e => e.proyecto_id === p.id) : [];
  return `<div class="card frm incf" id="incform"><h2>${i.id ? "Editar incidencia" : "Nueva incidencia"}</h2>
    <div class="inc-g">
      <label>Tipo<select id="if_ti"><option value="">—</option>${opt(TIPOS, i.tipo)}</select></label>
      <label>Etapa<select id="if_et"><option value="">—</option>${opt(ETAPAS, i.etapa)}</select></label>
      <label>Origen<select id="if_or"><option value="">—</option>${opt(ORIGENES, i.origen)}</select></label>
      <label>Gravedad<select id="if_gr">${opt(GRAV, i.gravedad || "Leve")}</select></label>
      <label>Estado<select id="if_es">${opt(ESTADOS, i.estado || "Abierta")}</select></label>
      ${!p && !i.id ? `<label>Proyecto<select id="if_pr"><option value="">Sin proyecto</option>${[...S.proyectos].filter(x => !x.archivado).sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es")).map(x => `<option value="${x.id}">${esc([x.nombre, x.codigo].filter(Boolean).join(" · "))}</option>`).join("")}</select></label>` : ""}
      ${p ? `<label>Elemento (opcional)<select id="if_el"><option value="">—</option>${els.map(e => `<option value="${e.id}" ${e.id === i.elemento_id ? "selected" : ""}>${esc([e.referencia, e.elemento].filter(Boolean).join(" · "))}</option>`).join("")}</select></label>` : ""}
      <label>Venue<select id="if_ve"><option value="">—</option>${D.ven.map(v => `<option value="${v.id}" ${v.id === (i.venue_id ?? (p && p.venue_id)) ? "selected" : ""}>${esc(v.nombre)}</option>`).join("")}</select></label>
    </div>
    <label>Qué ha pasado<textarea id="if_tx" rows="3" placeholder="Describe la incidencia">${esc(i.texto || "")}</textarea></label>
    <label>Cómo se resolvió<textarea id="if_so" rows="2">${esc(i.solucion || "")}</textarea></label>
    <label>Propuesta de mejora para próximos proyectos<textarea id="if_me" rows="2" placeholder="Obligatoria para cerrar una incidencia media o grave">${esc(i.mejora || "")}</textarea></label>
    <div class="inc-g">
      <label>Estado de la mejora<select id="if_ms"><option value="">—</option>${opt(MEJ, i.mejora_estado)}</select></label>
      <label>Horas que supuso<input id="if_h" type="number" step="0.5" min="0" value="${i.horas ?? ""}"></label>
      ${D.veCoste ? `<label>Coste (€)<input id="if_c" type="number" step="1" min="0" value="${D.coste.get(i.id) ?? ""}"></label>` : ""}
      ${i.id ? "" : `<label>Foto (opcional)<input id="if_f" type="file" accept="image/*" capture="environment"></label>`}
    </div>
    <div class="row"><button class="btn" id="if_ok">${i.id ? "Guardar cambios" : "Guardar incidencia"}</button><button class="btn ghost" id="if_no">Cancelar</button></div>
  </div>`;
}
function bindForm(ctx, D, p, i, alTerminar) {
  const { sb, toast, S } = ctx, $ = id => document.getElementById(id);
  $("if_no").onclick = () => alTerminar(false);
  $("if_ok").onclick = async () => {
    if (!p && !i.id && $("if_pr") && $("if_pr").value) p = S.proyectos.find(x => x.id === +$("if_pr").value) || null;
    const v = { tipo: $("if_ti").value || null, etapa: $("if_et").value || null, origen: $("if_or").value || null, gravedad: $("if_gr").value, estado: $("if_es").value, texto: $("if_tx").value.trim() || null, solucion: $("if_so").value.trim() || null, mejora: $("if_me").value.trim() || null, mejora_estado: $("if_ms").value || null, horas: $("if_h").value === "" ? null : +$("if_h").value, venue_id: $("if_ve").value ? +$("if_ve").value : null };
    if ($("if_el")) v.elemento_id = $("if_el").value ? +$("if_el").value : null;
    if (!v.texto) return toast("Describe qué ha pasado");
    if (!v.tipo || !v.etapa || !v.origen) return toast("Indica el tipo, la etapa y el origen");
    if (v.estado !== "Abierta" && v.gravedad !== "Leve" && !v.mejora) return toast("Para cerrar una incidencia media o grave hace falta una propuesta de mejora");
    if (v.mejora && !v.mejora_estado) v.mejora_estado = "Propuesta";
    v.resuelta = v.estado !== "Abierta"; v.actualizado = new Date().toISOString();
    const b = $("if_ok"); b.disabled = true; b.textContent = "Guardando…";
    try {
      let id = i.id;
      if (id) { const { error } = await sb.from("incidencias").update(v).eq("id", id); if (error) throw error; }
      else {
        let foto = null; const f = $("if_f") && $("if_f").files[0];
        if (f && p) { foto = `incidencias/${p.id}/proy/${Date.now()}.jpg`; const { error } = await sb.storage.from("fotos").upload(foto, await reduceFoto(f), { contentType: "image/jpeg" }); if (error) throw error; }
        Object.assign(v, { proyecto_id: p ? p.id : null, front_nombre: p ? p.front_nombre : null, usuario: (S.perfil && S.perfil.nombre) || S.user.email, foto, registro: "app", fecha: new Date().toISOString(), para: "Front" });
        const { data, error } = await sb.from("incidencias").insert(v).select("id").single(); if (error) throw error; id = data.id;
      }
      if (D.veCoste && $("if_c")) {
        const c = $("if_c").value === "" ? null : +$("if_c").value;
        if (c != null) { const { error } = await sb.from("incidencias_coste").upsert({ incidencia_id: id, coste: c }); if (error) throw error; }
        else if (D.coste.has(id)) await sb.from("incidencias_coste").delete().eq("incidencia_id", id);
      }
      if (p && v.venue_id && !p.venue_id) { await sb.from("proyectos").update({ venue_id: v.venue_id }).eq("id", p.id); p.venue_id = v.venue_id; }
      CACHE = null; toast(i.id ? "Incidencia actualizada" : "Incidencia guardada"); alTerminar(true);
    } catch (e) { toast("No se pudo guardar: " + (e.message || e)); b.disabled = false; b.textContent = "Guardar"; }
  };
}

// Lecciones aplicables a un proyecto: mismo venue, mismo cliente/marca y mismo tipo de elemento
export function lecciones(ctx, D, p) {
  const otras = D.inc.filter(i => i.proyecto_id !== p.id && (i.texto || i.mejora));
  const porVenue = p.venue_id ? otras.filter(i => i.venue_id === p.venue_id) : [];
  const claves = [...new Set(norm(`${p.cliente || ""} ${p.nombre || ""}`).split(/[^A-Z0-9&]+/).filter(w => w.length >= 4 && !NO_CLAVE.has(w)))];
  const porCliente = claves.length ? otras.filter(i => !porVenue.includes(i) && claves.some(k => norm(nomProy(ctx, i)).split(/[^A-Z0-9&]+/).includes(k))) : [];
  const desp = norm(ctx.S.elementos.filter(e => e.proyecto_id === p.id).map(e => `${e.elemento || ""} ${e.descripcion || ""}`).join(" "));
  const tipos = TIPOS_EL.filter(t => desp.includes(norm(t)));
  const porTipo = tipos.length ? otras.filter(i => !porVenue.includes(i) && !porCliente.includes(i) && i.mejora && tipos.some(t => norm(i.texto + " " + i.mejora).includes(norm(t)))) : [];
  return { porVenue, porCliente, porTipo, claves, tipos };
}

// Pestaña «Incidencias» de la ficha de proyecto
export async function vIncProyecto(ctx, p, el) {
  const { esc, sb, toast } = ctx;
  el.innerHTML = `<div class="empty">Cargando incidencias…</div>`;
  let D; try { D = await datos(sb); } catch (e) { el.innerHTML = `<div class="card empty">No se pudieron cargar las incidencias: ${esc(e.message || e)}</div>`; return; }
  const reg = puedeReg(ctx), mias = D.inc.filter(i => i.proyecto_id === p.id), L = lecciones(ctx, D, p), V = D.ven.find(v => v.id === p.venue_id);
  const bloque = (tit, arr, max = 6) => arr.length ? `<h3 class="inc-l">${tit} <span class="code">${arr.length}</span></h3>${arr.slice(0, max).map(i => tarjeta(ctx, D, i)).join("")}${arr.length > max ? `<a class="link" href="#/incidencias">Ver las ${arr.length} en Incidencias ›</a>` : ""}` : "";
  const nLec = L.porVenue.length + L.porCliente.length + L.porTipo.length;
  el.innerHTML = `
    <div class="card"><div class="pj-top"><h2>Venue</h2>${reg ? `<span><select id="ip_ve"><option value="">Sin venue</option>${D.ven.map(v => `<option value="${v.id}" ${v.id === p.venue_id ? "selected" : ""}>${esc(v.nombre)}</option>`).join("")}</select> <a class="link" href="#/incidencias/venues">+ Nuevo venue</a></span>` : ""}</div>
      ${V ? fichaVenueCorta(ctx, V) : `<p class="hint">${reg ? "Elige el venue del proyecto para ver sus accesos y las incidencias que ha habido allí." : "Sin venue asignado."}</p>`}</div>
    <div class="card"><div class="pj-top"><h2>Incidencias de este proyecto <span class="code">${mias.length}</span></h2>${reg ? `<button class="btn sm" id="ip_new">+ Nueva incidencia</button>` : ""}</div>
      <div id="ip_form"></div>${mias.length ? mias.map(i => tarjeta(ctx, D, i, { proyecto: false, editar: reg })).join("") : `<p class="hint">Sin incidencias registradas.</p>`}</div>
    <div class="card"><div class="pj-top"><h2>Lecciones de proyectos anteriores <span class="code">${nLec}</span></h2></div>
      ${nLec ? "" : `<p class="hint">No hay incidencias anteriores con este venue, cliente o tipo de elemento.</p>`}
      ${bloque(`En este venue${V ? ` · ${esc(V.nombre)}` : ""}`, L.porVenue)}
      ${bloque(`Mismo cliente o marca · ${esc(L.claves.join(", "))}`, L.porCliente)}
      ${bloque(`Mismo tipo de elemento · ${esc(L.tipos.join(", ").toLowerCase())}`, L.porTipo)}
    </div>`;
  const re = () => vIncProyecto(ctx, p, el);
  const ve = document.getElementById("ip_ve");
  if (ve) ve.onchange = async () => { const id = ve.value ? +ve.value : null; const { error } = await sb.from("proyectos").update({ venue_id: id }).eq("id", p.id); if (error) return toast("No se pudo guardar: " + error.message); p.venue_id = id; toast("Venue guardado"); re(); };
  const abrir = i => { const f = document.getElementById("ip_form"); f.innerHTML = formulario(ctx, D, p, i); f.scrollIntoView({ block: "nearest" }); bindForm(ctx, D, p, i, ok => ok ? re() : (f.innerHTML = "")); };
  const bn = document.getElementById("ip_new"); if (bn) bn.onclick = () => abrir({});
  el.querySelectorAll("[data-incedit]").forEach(b => b.onclick = () => abrir(D.inc.find(i => i.id === +b.dataset.incedit)));
}

function fichaVenueCorta(ctx, v) {
  const { esc } = ctx, sn = (x, t) => x == null ? "" : `<span class="pill ${x ? (t === "Parking" ? "ok" : "warn") : (t === "Parking" ? "warn" : "ok")}">${t}: ${x ? "Sí" : "No"}</span>`;
  return `<div class="ven-c"><div class="inc-h"><b>${esc(v.nombre)}</b><span class="code">${esc(v.direccion || "")}</span>${sn(v.parking, "Parking")}${sn(v.escaleras, "Escaleras")}${sn(v.montacargas, "Montacargas")}${v.camion_max ? `<span class="pill">Camión máx. ${esc(v.camion_max)}</span>` : ""}<a class="link" href="#/incidencias/v/${v.id}">Ficha ›</a></div>
    ${v.accesos ? `<p><b>Accesos:</b> ${esc(v.accesos)}</p>` : ""}${v.observaciones ? `<p><b>Observaciones:</b> ${esc(v.observaciones)}</p>` : ""}</div>`;
}

// Página «Incidencias»: todas las incidencias, venues y ficha de venue
export async function vIncidencias(ctx, sub = "", id = "") {
  const { $app, esc, sb, toast, S } = ctx;
  $app.innerHTML = `<div class="empty">Cargando…</div>`;
  let D; try { D = await datos(sb, true); } catch (e) { $app.innerHTML = `<div class="card empty">No se pudieron cargar las incidencias: ${esc(e.message || e)}</div>`; return; }
  const reg = puedeReg(ctx);
  const nav = `<div class="pj-top inc-nav"><h1 class="h1">Incidencias y aprendizajes<span class="cur">_</span></h1></div>
    <div class="pnav"><div class="seg2"><a class="${sub === "" || sub === "mejoras" ? "on" : ""}" href="#/incidencias">Incidencias</a><a class="${sub === "venues" || sub === "v" ? "on" : ""}" href="#/incidencias/venues">Venues</a></div></div>`;
  if (sub === "v") return fichaVenue(ctx, D, +id, nav, reg);
  if (sub === "venues") return listaVenues(ctx, D, nav, reg);
  const f = S.incF || (S.incF = { q: "", ti: "", et: "", or: "", es: "", gr: "", fr: "", an: "", me: "" });
  if (sub === "mejoras" && !f.me) f.me = "Solo con mejora";
  const anios = [...new Set(D.inc.map(i => (i.fecha || "").slice(0, 4)).filter(Boolean))].sort().reverse();
  const fronts = [...new Set(D.inc.map(i => i.front_nombre).filter(Boolean))].sort();
  const sel = (k, l, lista) => `<select data-f="${k}"><option value="">${l}</option>${lista.map(x => `<option ${x === f[k] ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
  const pinta = () => {
    const q = norm(f.q);
    let L = D.inc.filter(i => (!f.ti || i.tipo === f.ti) && (!f.et || i.etapa === f.et) && (!f.or || i.origen === f.or) && (!f.es || (i.estado || "Abierta") === f.es) && (!f.gr || i.gravedad === f.gr) && (!f.fr || i.front_nombre === f.fr) && (!f.an || (i.fecha || "").startsWith(f.an)) && (!q || norm([nomProy(ctx, i), i.texto, i.solucion, i.mejora, venNom(D, i.venue_id)].join(" ")).includes(q)));
    if (f.me) L = L.filter(i => i.mejora && (f.me === "Solo con mejora" || i.mejora_estado === f.me));
    const cnt = (k, lista) => lista.map(x => [x, L.filter(i => i[k] === x).length]).filter(([, n]) => n);
    const res = (t, k, arr) => { arr = arr.sort((a, b) => b[1] - a[1]); const max = arr.length ? arr[0][1] : 1, todo = (f.resAll || "").includes(k), ver = todo ? arr : arr.slice(0, 5);
      return `<div class="inc-col"><div class="inc-ct">${t}</div>${ver.map(([x, n]) => `<button class="inc-bar ${f[k] === x ? "on" : ""}" data-fk="${k}" data-fv="${esc(x)}" title="${f[k] === x ? "Quitar filtro" : "Ver solo estas"}"><span class="inc-bl">${esc(x)}</span><span class="inc-bb"><i style="width:${Math.max(4, Math.round(n / max * 100))}%"></i></span><b class="mono">${n}</b></button>`).join("") || `<span class="hint">—</span>`}
        ${arr.length > 5 ? `<button class="link inc-mas" data-mas="${k}">${todo ? "Ver menos" : `Ver ${arr.length - 5} más`}</button>` : ""}</div>`; };
    const box = document.getElementById("inc_res"); box.hidden = !!f.resOff;
    document.getElementById("inc_rtog").textContent = f.resOff ? "Mostrar" : "Ocultar";
    box.innerHTML = `${res("Tipo", "ti", cnt("tipo", TIPOS))}${res("Etapa", "et", cnt("etapa", ETAPAS))}${res("Origen", "or", cnt("origen", ORIGENES))}`;
    box.querySelectorAll("[data-mas]").forEach(b => b.onclick = () => { const k = b.dataset.mas; f.resAll = (f.resAll || "").includes(k) ? f.resAll.replace(k, "") : (f.resAll || "") + k; pinta(); });
    const act = ["an", "ti", "et", "or", "gr", "es", "fr", "me"].some(k => f[k]) || f.q; document.getElementById("inc_clr").hidden = !act;
    document.querySelectorAll("#inc_res [data-fk]").forEach(b => b.onclick = () => { const k = b.dataset.fk; f[k] = f[k] === b.dataset.fv ? "" : b.dataset.fv; const s = document.querySelector(`select[data-f="${k}"]`); if (s) s.value = f[k]; pinta(); });
    document.getElementById("inc_n").textContent = `${L.length} incidencia${L.length === 1 ? "" : "s"}${L.length > 300 ? " · se muestran las 300 primeras, afina con los filtros o la búsqueda" : ""}`;
    const [oc, oa] = f.ord || ["fecha", false], GV = { Leve: 1, Media: 2, Grave: 3 };
    const val = i => oc === "proyecto" ? nomProy(ctx, i) : oc === "gravedad" ? GV[i.gravedad] || 0 : oc === "estado" ? i.estado || "Abierta" : i[oc] ?? "";
    L = L.slice().sort((a, b) => { const x = val(a), y = val(b); const c = typeof x === "number" ? x - y : String(x).localeCompare(String(y), "es"); return oa ? c : -c; });
    const th = (c, t) => `<th><button class="cth" data-ord="${c}">${t}${oc === c ? (oa ? " ▲" : " ▼") : ""}</button></th>`;
    const td = (l, v, cls = "") => `<td data-l="${l}" class="${cls}">${cls === "ix" && v ? `<div class="cl">${v}</div>` : v}</td>`;
    const fila = i => { const est = i.estado || (i.resuelta ? "Solucionada" : "Abierta");
      return `<tr data-row="${i.id}">${td("Fecha", `<span class="mono">${fdt(i.fecha)}</span>`, "cref")}${td("Proyecto", esc(nomProy(ctx, i)), "ip")}${td("Front", esc(i.front_nombre || ""))}${td("Tipo", i.tipo ? `<b>${esc(i.tipo)}</b>` : "")}${td("Etapa", esc(i.etapa || ""))}${td("Origen", esc(i.origen || ""))}
        ${td("Gravedad", i.gravedad ? `<span class="pill ${tonoG(i.gravedad)}">${esc(i.gravedad)}</span>` : "")}${td("Estado", `<span class="pill ${tonoE(est)}">${est}</span>`)}
        ${td("Incidencia", esc(i.texto || "—"), "ix")}${td("Solución", esc(i.solucion || ""), "ix")}${td("Mejora", i.mejora ? `${i.mejora_estado ? `<small class="code">${esc(i.mejora_estado)}</small> ` : ""}${esc(i.mejora)}` : "", "ix")}
        ${reg ? `<td class="cchk"><button class="link" data-incedit="${i.id}">Editar</button></td>` : ""}</tr>`; };
    document.getElementById("inc_l").innerHTML = L.length ? `<div class="card ctab-w itab-w"><table class="f ctab itab"><thead><tr>${th("fecha", "Fecha")}${th("proyecto", "Proyecto")}${th("front_nombre", "Front")}${th("tipo", "Tipo")}${th("etapa", "Etapa")}${th("origen", "Origen")}${th("gravedad", "Grav.")}${th("estado", "Estado")}<th>Incidencia</th><th>Solución</th><th>Mejora</th>${reg ? "<th></th>" : ""}</tr></thead>
      <tbody>${L.slice(0, 300).map(fila).join("")}</tbody></table></div>` : `<div class="empty">No hay incidencias con esos filtros.</div>`;
    const alto = () => { const w = document.querySelector("#inc_l .itab-w"), hd = document.getElementById("top"), nv = document.getElementById("tabs");
      if (w && innerWidth > 760) { const arr = document.body.classList.contains("menu-arriba"), hn = nv && getComputedStyle(nv).display !== "none" && !document.body.classList.contains("menu-lat") ? nv.getBoundingClientRect().height : 0, t = (hd ? hd.getBoundingClientRect().height : 48) + (arr ? hn : 0) + 8, b = (arr ? 0 : hn) + 70;
        w.style.top = t + "px"; w.style.maxHeight = `calc(100vh - ${t + b}px)`; } };
    alto(); window._incAlto = alto; if (!window._incRs) { window._incRs = 1; addEventListener("resize", () => window._incAlto()); }
    document.querySelectorAll("#inc_l [data-ord]").forEach(b => b.onclick = () => { const c = b.dataset.ord; f.ord = [c, oc === c ? !oa : !["fecha", "gravedad"].includes(c)]; pinta(); });
    document.querySelectorAll("#inc_l tr[data-row]").forEach(tr => tr.onclick = e => { if (!e.target.closest("button")) tr.classList.toggle("abre"); });
    document.querySelectorAll("#inc_l [data-incedit]").forEach(b => b.onclick = () => {
      const i = D.inc.find(x => x.id === +b.dataset.incedit), p = S.proyectos.find(x => x.id === i.proyecto_id) || null;
      const box = document.getElementById("inc_form"); box.innerHTML = formulario(ctx, D, p, i); box.scrollIntoView({ block: "start" });
      bindForm(ctx, D, p, i, ok => ok ? vIncidencias(ctx, sub) : (box.innerHTML = ""));
    });
  };
  $app.innerHTML = `${nav}
    <div class="search"><input id="inc_q" type="search" placeholder="Buscar por proyecto, texto o venue…" value="${esc(f.q)}">${reg ? `<button class="btn lime" id="inc_new">+ Nueva</button>` : ""}</div>
    <div class="card inc-top"><div class="inc-fil">${sel("an", "Año", anios)}${sel("ti", "Tipo", TIPOS)}${sel("et", "Etapa", ETAPAS)}${sel("or", "Origen", ORIGENES)}${sel("gr", "Gravedad", GRAV)}${sel("es", "Estado", ESTADOS)}${sel("fr", "Front", fronts)}${sel("me", "Mejora", ["Solo con mejora", ...MEJ])}</div>
      <div class="inc-rh"><span>Dónde fallamos más <small>· pulsa una barra para filtrar</small></span><button class="link" id="inc_rtog">Ocultar</button></div><div id="inc_res" class="inc-res"></div></div>
    <div class="inc-cnt"><b id="inc_n"></b><button class="link" id="inc_clr" hidden>Quitar filtros</button></div>
    ${ctx.puede("superadmin") && !D.inc.some(i => i.registro === "excel") ? `<div class="card"><div class="pj-top"><span>Importa una vez el Excel <b>Trazabilidad_Doinn.xlsx</b> (incidencias y venues). Después se registra todo aquí.</span><button class="btn sm lime" id="inc_imp">📄 Importar Excel de trazabilidad</button><input type="file" id="inc_file" accept=".xlsx" hidden></div></div>` : ""}
    <div id="inc_form"></div><div id="inc_l"></div>`;
  const bi = document.getElementById("inc_imp");
  if (bi) { const fi = document.getElementById("inc_file"); bi.onclick = () => fi.click(); fi.onchange = async () => { const fl = fi.files[0]; if (!fl) return; bi.disabled = true;
    try { const r = await importarTraz(ctx, fl, t => bi.textContent = t); toast(`Importado: ${r.incidencias} incidencias (${r.enlazadas} enlazadas a proyectos de Roubo) y ${r.venues} venues`); vIncidencias(ctx, sub); }
    catch (e) { toast("No se pudo importar: " + (e.message || e)); bi.disabled = false; bi.textContent = "📄 Importar Excel de trazabilidad"; } }; }
  document.getElementById("inc_q").oninput = e => { f.q = e.target.value; pinta(); };
  const bn = document.getElementById("inc_new");
  if (bn) bn.onclick = () => { const box = document.getElementById("inc_form"); box.innerHTML = formulario(ctx, D, null, {}); box.scrollIntoView({ block: "start" }); document.getElementById("if_pr")?.focus();
    bindForm(ctx, D, null, {}, ok => ok ? vIncidencias(ctx, sub) : (box.innerHTML = "")); };
  document.getElementById("inc_rtog").onclick = () => { f.resOff = !f.resOff; pinta(); };
  document.getElementById("inc_clr").onclick = () => { ["q", "an", "ti", "et", "or", "gr", "es", "fr", "me"].forEach(k => f[k] = ""); $app.querySelectorAll("[data-f]").forEach(s => s.value = ""); document.getElementById("inc_q").value = ""; pinta(); };
  $app.querySelectorAll("[data-f]").forEach(s => s.onchange = () => { f[s.dataset.f] = s.value; pinta(); });
  pinta();
}

function listaVenues(ctx, D, nav, reg) {
  const { $app, esc } = ctx, n = id => D.inc.filter(i => i.venue_id === id).length, np = id => ctx.S.proyectos.filter(p => p.venue_id === id).length;
  $app.innerHTML = `${nav}<p class="hint">Accesos, descarga y limitaciones de cada espacio. Se enlazan desde la pestaña «Incidencias» de cada proyecto.</p>
    <div class="search"><input id="ven_q" type="search" placeholder="Buscar venue…">${reg ? `<a class="btn lime" href="#/incidencias/v/0">+ Nuevo</a>` : ""}</div>
    <div class="card"><div class="tblw"><table class="mbt"><thead><tr><th>Venue</th><th>Dirección</th><th>Parking</th><th>Escaleras</th><th>Montacargas</th><th>Incidencias</th><th>Proyectos</th></tr></thead><tbody id="ven_b"></tbody></table></div></div>`;
  const sn = x => x == null ? "—" : x ? "Sí" : "No";
  const pinta = () => { const q = norm(document.getElementById("ven_q").value); document.getElementById("ven_b").innerHTML = D.ven.filter(v => !q || norm(v.nombre + " " + (v.direccion || "")).includes(q)).map(v => `<tr><td><a href="#/incidencias/v/${v.id}"><b>${esc(v.nombre)}</b></a></td><td>${esc(v.direccion || "")}</td><td>${sn(v.parking)}</td><td>${sn(v.escaleras)}</td><td>${sn(v.montacargas)}</td><td class="mono">${n(v.id) || ""}</td><td class="mono">${np(v.id) || ""}</td></tr>`).join(""); };
  document.getElementById("ven_q").oninput = pinta; pinta();
}

function fichaVenue(ctx, D, id, nav, reg) {
  const { $app, esc, sb, toast } = ctx, v = D.ven.find(x => x.id === id) || { id: 0 };
  if (!v.id && !reg) { $app.innerHTML = `${nav}<div class="empty">Venue no encontrado.</div>`; return; }
  const incs = D.inc.filter(i => i.venue_id === v.id), proys = ctx.S.proyectos.filter(p => p.venue_id === v.id && v.id);
  const sn = (k, l) => `<label>${l}<select id="vf_${k}" ${reg ? "" : "disabled"}><option value="">—</option><option value="1" ${v[k] === true ? "selected" : ""}>Sí</option><option value="0" ${v[k] === false ? "selected" : ""}>No</option></select></label>`;
  const tx = (k, l, r = 2) => `<label>${l}<textarea id="vf_${k}" rows="${r}" ${reg ? "" : "readonly"}>${esc(v[k] || "")}</textarea></label>`;
  $app.innerHTML = `${nav}<a class="back" href="#/incidencias/venues">‹ Venues</a>
    <div class="card frm"><h2>${v.id ? esc(v.nombre) : "Nuevo venue"}</h2>
      <div class="inc-g"><label>Nombre<input id="vf_nombre" value="${esc(v.nombre || "")}" ${reg ? "" : "readonly"}></label><label>Dirección<input id="vf_direccion" value="${esc(v.direccion || "")}" ${reg ? "" : "readonly"}></label><label>Camión máximo<input id="vf_camion_max" value="${esc(v.camion_max || "")}" placeholder="p. ej. 6 m" ${reg ? "" : "readonly"}></label></div>
      <div class="inc-g">${sn("parking", "Parking")}${sn("escaleras", "Escaleras obligatorias")}${sn("montacargas", "Montacargas")}</div>
      ${tx("accesos", "Posibles limitaciones en accesos", 3)}${tx("observaciones", "Observaciones (descarga, aparcamiento, horarios, suelos…)", 4)}${tx("fotos", "Fotos de referencia (dónde están)", 1)}
      ${reg ? `<div class="row"><button class="btn" id="vf_ok">Guardar</button></div>` : ""}</div>
    ${v.id ? `<div class="card"><h2>Proyectos en este venue <span class="code">${proys.length}</span></h2>${proys.map(p => `<a class="link" href="#/p/${p.id}/incidencias">${esc(p.nombre || p.codigo)}</a>`).join(" · ") || `<p class="hint">Ninguno enlazado todavía.</p>`}</div>
    <div class="card"><h2>Incidencias en este venue <span class="code">${incs.length}</span></h2>${incs.map(i => tarjeta(ctx, D, i)).join("") || `<p class="hint">Sin incidencias enlazadas.</p>`}</div>` : ""}`;
  const ok = document.getElementById("vf_ok");
  if (ok) ok.onclick = async () => {
    const g = k => document.getElementById("vf_" + k).value, yn = k => g(k) === "" ? null : g(k) === "1";
    const r = { nombre: g("nombre").trim().toUpperCase(), direccion: g("direccion").trim() || null, camion_max: g("camion_max").trim() || null, parking: yn("parking"), escaleras: yn("escaleras"), montacargas: yn("montacargas"), accesos: g("accesos").trim() || null, observaciones: g("observaciones").trim() || null, fotos: g("fotos").trim() || null, updated_at: new Date().toISOString(), autor: (ctx.S.perfil && ctx.S.perfil.nombre) || ctx.S.user.email };
    if (!r.nombre) return toast("Pon el nombre del venue");
    const q = v.id ? sb.from("venues").update(r).eq("id", v.id).select("id").single() : sb.from("venues").insert(r).select("id").single();
    const { data, error } = await q; if (error) return toast("No se pudo guardar: " + error.message);
    CACHE = null; toast("Venue guardado"); location.hash = `#/incidencias/v/${data.id}`;
  };
}

// Importación única del Excel «Trazabilidad_Doinn.xlsx» (pestañas «Incidencias» y «Venues»). Solo SuperAdmin.
const ET_CLAVES = [["Desmontaje", ["DESMONTAJE", "RESIDUOS"]], ["Pintura", ["PINTURA"]], ["Carga/envío", ["ENVIO", "CARGA", "TRANSPORTE", "LOGISTICA", "EMBALAJE"]],
  ["Diseño/OT", ["DISENO", "PLANO", "DESPIECE", "FRONT/OFICINA", "ARTE FINAL", "PODIUM PANTALLA"]], ["Compras/proveedor", ["PROVEEDOR", "MATERIAL", "GRAFICA", "CORPOREO", "RECEPCION"]],
  ["Montaje", ["MONTAJE", "FERIA", "ESPACIO", "VENUE", "SOLARUCO", "AVL"]], ["Fabricación", ["PRODUC", "FABRIC", "TALLER", "TALER", "MANIPULADO", "ATRIL"]], ["Evento", ["EVENTO", "POSTEVENTO"]],
  ["Preproducción", ["PREPRODUC", "PRE", "PRESUPUESTO", "PROSPECC", "GESTION", "COORDINACION", "AGENCIA", "CLIENTE", "REVISION", "PREPARACION"]]];
const VENUE_ET = ["PALACIO MUNICIPAL", "AUDITORIO SUR", "PABELLON CONVENCIONES CASA DE CAMPO", "HOTEL PUENTE ROMANO", "TELEFONICA"];
const OR_CLAVES = [["Cliente/agencia", ["AGENCIA", "CLIENTE", "CAMBIO", "SOMOS", "ESTUDIO", "NOS HACEN", "NOS PIDEN", "SOLICITA"]], ["Venue", ["VENUE", "ASCENSOR", "MONTACARGAS", "ACCESO", "FERIA", "ESPACIO", "PUERTA", "PROPIEDAD", "RECINTO"]],
  ["Proveedor", ["PROVEEDOR", "LONA", "GRAFICA", "IMPRES", "VINILO", "ENERGY", "MOQUETA"]], ["Transporte", ["CAMION", "TRANSPORT", "WILD", "FURGONETA", "CONDUCTOR"]],
  ["Oficina técnica", ["PLANO", "DESPIECE", "OFICINA TECNICA", "COTA", "MEDIDA ERRONEA"]], ["Taller", ["LACAD", "PINTAD", "FABRIC", "TALLER", "MAL CORTAD", "MAL HECH", "NO VIENE", "NO VENIA", "SIN TIRADORES"]]];
const U = s => String(s ?? "").replace(/\s+/g, " ").trim();
function etapaDe(e) {
  const k = norm(U(e)); if (!k || k === "ETAPA DEL PROCESO") return [null, null];
  if (VENUE_ET.includes(k)) return ["Montaje", U(e)];
  const first = k.split(/[\/\-\n]/)[0].trim();
  for (const c of [first, k]) { if (c === "PRE" || c.startsWith("PREPRODUC")) return ["Preproducción", null]; for (const [et, ws] of ET_CLAVES) if (ws.some(w => c.includes(w))) return [et, null]; }
  return [null, null];
}
function origenDe(et, raw, desc) { const t = norm(`${raw || ""} ${desc || ""}`); for (const [o, ws] of OR_CLAVES) if (ws.some(w => t.includes(w))) return o; return { "Fabricación": "Taller", "Pintura": "Taller", "Diseño/OT": "Oficina técnica" }[et] || null; }
function estadoDe(s) { const k = norm(U(s)); if (k.startsWith("SOLUC") || k.startsWith("APAN")) return "Solucionada"; if (k.includes("NO SOLUC") || k.includes("MAL SOLUC")) return "No solucionada"; return "Abierta"; }
const fechaDe = v => typeof v === "number" ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : v instanceof Date ? v.toISOString().slice(0, 10) : null;
export async function importarTraz(ctx, file, avisa) {
  const { sb, S } = ctx;
  const XLSX = await import("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const hoja = n => wb.Sheets[wb.SheetNames.find(x => norm(x) === n)];
  const wi = hoja("INCIDENCIAS"), wv = hoja("VENUES");
  if (!wi || !wv) throw new Error("El archivo no tiene las pestañas «Incidencias» y «Venues»");
  const filas = ws => { const rg = XLSX.utils.decode_range(ws["!ref"] || "A1"); rg.s = { r: 0, c: 0 }; return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, range: rg }); };
  const { count } = await sb.from("incidencias").select("id", { count: "exact", head: true }).eq("registro", "excel");
  if (count) throw new Error(`Ya hay ${count} incidencias importadas del Excel. No se importa otra vez para no duplicar.`);
  // Venues
  const yn = x => norm(U(x)) === "SI" ? true : norm(U(x)) === "NO" ? false : null;
  const ven = filas(wv).slice(3).filter(r => r[2] && norm(U(r[2])) !== "ESPACIO").map(r => ({ nombre: U(r[2]).toUpperCase(), direccion: U(r[3]) || null, parking: yn(r[4]), escaleras: yn(r[5]), montacargas: yn(r[6]), accesos: U(r[7]) || null, observaciones: U(r[8]) || null, fotos: U(r[9]) || null, autor: "Importado del Excel de trazabilidad" }));
  const vistos = new Set(), venU = ven.filter(v => !vistos.has(norm(v.nombre)) && vistos.add(norm(v.nombre)));
  avisa(`Venues: ${venU.length}…`);
  const { data: ya } = await sb.from("venues").select("nombre"); const yaN = new Set((ya || []).map(v => norm(v.nombre)));
  const nuevos = venU.filter(v => !yaN.has(norm(v.nombre)));
  if (nuevos.length) { const { error: ev } = await sb.from("venues").insert(nuevos); if (ev) throw ev; }
  const { data: venAll } = await sb.from("venues").select("id,nombre");
  const venId = t => { const k = norm(t); const v = (venAll || []).find(x => norm(x.nombre) === k || norm(x.nombre).includes(k) || k.includes(norm(x.nombre))); return v ? v.id : null; };
  // Incidencias
  const proy = new Map(S.proyectos.map(p => [norm(p.nombre), p.id]));
  const inc = filas(wi).slice(3).filter(r => (r[2] || r[5]) && norm(U(r[2])) !== "NOMBRE DEL PROYECTO" && norm(U(r[4])) !== "ETAPA DEL PROCESO").map(r => {
    const [etapa, vt] = etapaDe(r[4]), est = estadoDe(r[9]); let sol = U(r[6]) || null;
    if (norm(U(r[9])).startsWith("APAN")) sol = `(Apañado) ${sol || ""}`.trim();
    const pn = U(r[2]).toUpperCase() || null, f = fechaDe(r[1]);
    return { fecha: f ? f + "T12:00:00Z" : null, proyecto_nombre: pn, proyecto_id: (pn && proy.get(norm(pn))) || null, front_nombre: U(r[3]) ? U(r[3]).replace(/\b\w/g, c => c.toUpperCase()).replace(/\B\w/g, c => c.toLowerCase()) : null,
      etapa, origen: origenDe(etapa, r[4], r[5]), estado: est, resuelta: est !== "Abierta", texto: U(r[5]) || null, solucion: sol, mejora: U(r[7]) || null, mejora_estado: U(r[7]) ? (U(r[8]) ? "Aprobada" : "Propuesta") : null,
      venue_id: vt ? venId(vt) : null, registro: "excel", usuario: "Importado del Excel de trazabilidad", tipo: null, para: "Front" };
  });
  for (let i = 0; i < inc.length; i += 200) { avisa(`Incidencias: ${Math.min(i + 200, inc.length)} de ${inc.length}…`); const { error } = await sb.from("incidencias").insert(inc.slice(i, i + 200)); if (error) throw error; }
  CACHE = null;
  return { venues: venU.length, incidencias: inc.length, enlazadas: inc.filter(x => x.proyecto_id).length };
}
