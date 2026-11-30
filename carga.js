// Carga y Retorno (por proyecto) y Muelle (calendario de cargas y descargas)
const FAM = ["Material extra", "Subcontratado", "Herramienta"];
const CAMIONES = ["Camión 1", "Camión 2", "Camión 3", "Furgoneta"];
const DESTINOS = ["Almacén", "Reutilizable", "Desechar", "Revisión"];
const MAY = s => String(s ?? "").replace(/\s+/g, " ").trim().toUpperCase();
const iso = d => d.toLocaleDateString("sv-SE");
const pd = s => s ? new Date(s + "T00:00:00") : null;
const suma = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const fdl = s => pd(s).toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "2-digit" });

async function datos(sb, pid) {
  const [e, z, c] = await Promise.all([
    sb.from("elementos").select("*").eq("proyecto_id", pid).order("num_item"),
    sb.from("piezas").select("id,elemento_id,cargada").eq("proyecto_id", pid),
    sb.from("cargas").select("*").eq("proyecto_id", pid).order("id"),
  ]);
  for (const r of [e, z, c]) if (r.error) throw r.error;
  return { els: e.data, pz: z.data, cargas: c.data };
}

// ---------- pestaña Carga ----------
// Palet máximo en destino: «120 × 80 × 180 cm · máx. 500 kg · por Acceso, Manipulación · detalle»
export function paletTxt(p) {
  const m = [p.palet_largo, p.palet_ancho, p.palet_alto].map(x => x || "—");
  const med = m.some(x => x !== "—") ? m.join(" × ") + " cm" : "";
  const t = [med, p.palet_peso ? `máx. ${p.palet_peso} kg` : "", (p.palet_motivo || []).length ? "por " + p.palet_motivo.join(", ").toLowerCase() : "", p.palet_nota || ""].filter(Boolean);
  return t.length ? t.join(" · ") : "";
}
export async function vCarga(ctx, p, cont) {
  const { sb, esc, toast, puede, can, S, fd } = ctx;
  const editaPM = can("cargaExtras");
  const editaLog = can("cargar");
  cont.innerHTML = `<div class="loading">Cargando…</div>`;
  let d; try { d = await datos(sb, p.id); } catch (e) { cont.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  const yo = (S.perfil && S.perfil.nombre) || S.user.email.split("@")[0];
  const limite = p.fecha_carga ? suma(p.fecha_carga, -2) : null;
  const elsC = d.els.filter(x => x.estado_carga === "Cargado").length;
  const famC = d.cargas.filter(c => c.cargado).length;
  const recarga = () => vCarga(ctx, p, cont);

  const pal = paletTxt(p);
  cont.innerHTML = `
  ${pal ? `<div class="card avisos pm-av"><div>⚠ <b>Palet máximo en destino:</b> ${esc(pal)}</div></div>` : ""}
  <div class="kpis">
    <div class="card k"><span>Elementos cargados</span><b>${elsC}/${d.els.length}</b></div>
    <div class="card k"><span>Listado del Front</span><b>${famC}/${d.cargas.length}</b></div>
    <div class="card k"><span>Carga</span><b style="font-size:18px">${p.fecha_carga ? fd(p.fecha_carga) : "—"}${p.hora_carga ? " · " + esc(p.hora_carga) : ""}</b></div>
  </div>
  <div class="card">
    <div class="pj-top"><h2>Listado de carga del Front</h2><span class="pill ${p.listado_cerrado ? "ok" : "warn"}">${p.listado_cerrado ? "Cerrado" : "Abierto"}</span></div>
    <p class="hint">Materiales extra, subcontratados y herramientas que van en el camión.${limite && !p.listado_cerrado ? ` Fecha límite para cerrarlo: <b>${fd(limite)}</b> (48 h antes de la carga).` : ""}${p.listado_cerrado && p.fecha_cierre_listado ? ` Cerrado el ${new Date(p.fecha_cierre_listado).toLocaleDateString("es-ES")}.` : ""}</p>
    ${FAM.map(f => { const its = d.cargas.filter(c => c.familia === f); return `
      <div class="fam"><div class="code">${f} · ${its.filter(c => c.cargado).length}/${its.length}</div>
      ${its.map(c => `<div class="crow"><label class="ck2"><input type="checkbox" data-cc="${c.id}" ${c.cargado ? "checked" : ""} ${editaLog ? "" : "disabled"}><span><b>${esc(c.descripcion)}</b> <span class="code">${c.cantidad ? c.cantidad + " " + esc(c.unidad || "") : ""}${c.proveedor ? " · " + esc(c.proveedor) : ""}${c.cargado && c.operario_carga ? " · cargado por " + esc(c.operario_carga) : ""}</span></span></label>
        ${editaPM && !p.listado_cerrado ? `<button class="link" data-cdel="${c.id}">Quitar</button>` : ""}</div>`).join("") || `<div class="code" style="padding:4px 0">—</div>`}</div>`; }).join("")}
    ${editaPM && !p.listado_cerrado ? `<form id="fc" class="frm addc">
      <select id="c_fam">${FAM.map(f => `<option>${f}</option>`).join("")}</select>
      <input id="c_desc" placeholder="Descripción" required>
      <input id="c_cant" type="number" min="0" step="any" placeholder="Cant.">
      <input id="c_ud" placeholder="Ud.">
      <input id="c_prov" placeholder="Proveedor">
      <button class="btn sm">Añadir</button></form>` : ""}
    ${editaPM ? `<button class="btn ${p.listado_cerrado ? "ghost" : ""} wide" id="ccerrar" style="margin-top:10px">${p.listado_cerrado ? "Reabrir listado" : "Cerrar listado y avisar a Logística"}</button>` : ""}
  </div>
  <div class="card"><h2>Elementos</h2>
    ${d.els.map(x => { const pz = d.pz.filter(z => z.elemento_id === x.id); const n = pz.filter(z => z.cargada).length; const ok = x.estado_carga === "Cargado"; return `
      <div class="lrow2" data-id="${x.id}">
        <div class="lr-main"><a href="#/p/${p.id}/el/${x.id}"><span class="num">${String(x.num_item ?? "").padStart(3, "0")}</span> <b>${esc(x.elemento)}</b></a>
          <div class="code">${pz.length ? `QR ${n}/${pz.length}` : ""} ${x.estado_fab === "Hecho" ? "· fabricado" : "· <span style='color:var(--amber)'>sin fabricar</span>"}</div></div>
        <div class="lr-ctl">
          <select data-f="camion" ${editaLog ? "" : "disabled"}><option value="">Camión</option>${CAMIONES.map(c => `<option ${c === x.camion ? "selected" : ""}>${c}</option>`).join("")}</select>
          <input data-f="orden_carga" type="number" min="1" placeholder="Orden" value="${x.orden_carga ?? ""}" ${editaLog ? "" : "disabled"}>
          <input data-f="ubicacion_nave" placeholder="Ubicación nave" value="${esc(x.ubicacion_nave || "")}" ${editaLog ? "" : "disabled"}>
          ${puede("superadmin") ? `<button class="fzb ${ok ? "on" : ""}" data-car="${x.id}" title="Corrección manual (solo SuperAdmin)">${ok ? "✓ Cargado" : x.estado_carga === "Parcial" ? "Parcial" : "Cargar a mano"}</button>` : `<span class="fzb ${ok ? "on" : ""}" style="cursor:default">${ok ? "✓ Cargado" : x.estado_carga === "Parcial" ? "Parcial" : "📷 Escanear"}</span>`}
        </div>
      </div>`; }).join("") || `<div class="code">Sin elementos.</div>`}
    <p class="hint" style="margin-top:8px">La carga se valida escaneando la etiqueta de cada unidad en <b>Escanear</b>.</p>
  </div>`;

  const $ = id => document.getElementById(id);
  const fc = $("fc");
  if (fc) fc.onsubmit = async ev => {
    ev.preventDefault();
    const row = { proyecto_id: p.id, familia: $("c_fam").value, descripcion: MAY($("c_desc").value), cantidad: parseFloat($("c_cant").value) || null, unidad: MAY($("c_ud").value) || null, proveedor: MAY($("c_prov").value) || null };
    const { error } = await sb.from("cargas").insert(row);
    if (error) return toast("No se pudo añadir: " + error.message);
    recarga();
  };
  cont.querySelectorAll("[data-cc]").forEach(ch => ch.onchange = async () => {
    const on = ch.checked;
    const { error } = await sb.from("cargas").update({ cargado: on, fecha_cargado: on ? new Date().toISOString() : null, operario_carga: on ? yo : null }).eq("id", +ch.dataset.cc);
    if (error) toast(error.message); else recarga();
  });
  cont.querySelectorAll("[data-cdel]").forEach(b => b.onclick = async () => { if (!confirm("¿Quitar esta línea del listado?")) return; await sb.from("cargas").delete().eq("id", +b.dataset.cdel); recarga(); });
  const cc = $("ccerrar");
  if (cc) cc.onclick = async () => {
    const cerrar = !p.listado_cerrado;
    if (cerrar && !confirm("¿Cerrar el listado de carga? Logística lo verá como definitivo.")) return;
    const cambios = { listado_cerrado: cerrar, fecha_cierre_listado: cerrar ? new Date().toISOString() : null };
    const { error } = await sb.from("proyectos").update(cambios).eq("id", p.id);
    if (error) return toast(error.message);
    Object.assign(p, cambios); toast(cerrar ? "Listado cerrado" : "Listado reabierto"); recarga();
  };
  cont.querySelectorAll(".lrow2 [data-f]").forEach(inp => inp.onchange = async () => {
    const id = +inp.closest(".lrow2").dataset.id, f = inp.dataset.f;
    let v = inp.value; if (f === "orden_carga") v = v ? +v : null; else if (f === "ubicacion_nave") v = MAY(v) || null; else v = v || null;
    const { error } = await sb.from("elementos").update({ [f]: v }).eq("id", id);
    toast(error ? error.message : "Guardado");
  });
  cont.querySelectorAll("[data-car]").forEach(b => b.onclick = async () => {
    const x = d.els.find(e => e.id === +b.dataset.car), on = x.estado_carga !== "Cargado";
    if (!puede("superadmin")) return toast("La carga se valida escaneando cada unidad.");
    if (on && x.estado_fab !== "Hecho") return toast("Este elemento aún no está fabricado: no se puede cargar.");
    const now = new Date().toISOString();
    const { error } = await sb.from("elementos").update(on ? { estado_carga: "Cargado", fecha_cargado: now, operario_carga: yo } : { estado_carga: "Pendiente", fecha_cargado: null, operario_carga: null, piezas_cargadas: 0 }).eq("id", x.id);
    if (error) return toast(error.message);
    await sb.from("piezas").update(on ? { cargada: true, fecha_cargada: now, operario_carga: yo } : { cargada: false, fecha_cargada: null, operario_carga: null }).eq("elemento_id", x.id);
    S.dirty = true; recarga();
  });
}

// ---------- pestaña Retorno ----------
export async function vRetorno(ctx, p, cont) {
  const { sb, esc, toast, puede, fd } = ctx;
  const edita = ctx.can("retorno");
  cont.innerHTML = `<div class="loading">Cargando…</div>`;
  let d; try { d = await datos(sb, p.id); } catch (e) { cont.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  const cuenta = k => d.els.filter(x => x.destino_retorno === k).length;
  cont.innerHTML = `
  <div class="card"><h2>Retorno a fábrica</h2>
    <p class="hint">${p.hay_retorno === false ? "Este proyecto no tiene retorno." : `Descarga en fábrica: <b>${p.fecha_descarga ? fd(p.fecha_descarga) : "sin fecha"}</b>${p.hora_descarga ? " · " + esc(p.hora_descarga) : ""}${p.transporte_vuelta ? " · " + esc(p.transporte_vuelta) : ""}. Indica qué se hace con cada elemento al volver.`}</p>
    <div class="chips">${DESTINOS.map(k => `<span class="chip">${k} · ${cuenta(k)}</span>`).join("")}<span class="chip">Sin decidir · ${d.els.filter(x => !x.destino_retorno).length}</span></div>
  </div>
  <div class="card">${d.els.map(x => `
    <div class="lrow2"><div class="lr-main"><span class="num">${String(x.num_item ?? "").padStart(3, "0")}</span> <b>${esc(x.elemento)}</b> <span class="code">×${x.cantidad || 1}</span></div>
    <div class="lr-ctl"><select data-ret="${x.id}" ${edita ? "" : "disabled"}><option value="">Destino al volver…</option>${DESTINOS.map(k => `<option ${k === x.destino_retorno ? "selected" : ""}>${k}</option>`).join("")}</select></div></div>`).join("") || `<div class="code">Sin elementos.</div>`}</div>`;
  cont.querySelectorAll("[data-ret]").forEach(s => s.onchange = async () => {
    const { error } = await sb.from("elementos").update({ destino_retorno: s.value || null }).eq("id", +s.dataset.ret);
    if (error) toast(error.message); else vRetorno(ctx, p, cont);
  });
}

// ---------- Muelle: calendario de cargas y descargas ----------
// Rejilla por semanas (lunes a domingo): se distinguen días, fines de semana, hoy y semanas.
const MES3 = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const semanaISO = d => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const dn = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - dn); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 864e5 + 1) / 7); };
// Pedidos de material: llegadas previstas al muelle (tabla «pedidos_material»)
const EST_PED = { Pendiente: "Pendiente de llegar", Recibido: "Recibido", Parcial: "Recibido parcial", Incidencia: "Recibido con incidencia", Cancelado: "Cancelado" };
export async function vMuelle(ctx, ini, abierto) {
  const { $app, S, esc, sb, toast, can } = ctx;
  const NSEM = 3;
  const b0 = ini ? pd(ini) : new Date(new Date().setHours(0, 0, 0, 0));
  const lun = new Date(b0); lun.setDate(lun.getDate() - ((lun.getDay() + 6) % 7));
  const dias = Array.from({ length: NSEM * 7 }, (_, i) => { const d = new Date(lun); d.setDate(d.getDate() + i); return iso(d); });
  const enRango = (dia, a, b) => a && dia >= a && dia <= (b || a);
  const hoyS = iso(new Date());
  const [{ data: pr, error: pe }, { data: atr }] = await Promise.all([
    sb.from("pedidos_material").select("*").gte("fecha_prevista", dias[0]).lte("fecha_prevista", dias[dias.length - 1]).order("hora", { ascending: true }),
    sb.from("pedidos_material").select("*").eq("estado", "Pendiente").lt("fecha_prevista", hoyS).order("fecha_prevista"),
  ]);
  const PED = pe ? [] : (pr || []), RETR = atr || [];
  const puedePed = can("pedidos"), puedeRec = can("recibir");
  const pNom = id => { const p = S.proyectos.find(x => x.id === id); return p ? `${p.codigo} · ${p.nombre}` : ""; };
  const movs = dia => {
    const out = [];
    for (const p of S.proyectos) {
      if (p.archivado || !((p.estado_com || "Confirmado") === "Confirmado" || (p.estado_com === "Pendiente" && p.fecha_carga)) || (p.estado === "Cerrado" && !(p.fecha_descarga && p.fecha_descarga >= dias[0]))) continue;
      if (p.hay_carga !== false && enRango(dia, p.fecha_carga, p.fecha_carga_fin)) out.push({ t: "Carga", p, h: p.hora_carga, tr: p.transporte_ida });
      if (p.hay_retorno !== false && enRango(dia, p.fecha_descarga, p.fecha_descarga_fin)) out.push({ t: "Descarga", p, h: p.hora_descarga, tr: p.transporte_vuelta || (Array.isArray(p.vehiculos) && p.vehiculos.length ? null : p.transporte_ida) });
    }
    return out.sort((a, b) => (a.h || "99").localeCompare(b.h || "99"));
  };
  const hoyI = iso(new Date());
  const M = Object.fromEntries(dias.map(d => [d, movs(d)]));
  const choques = d => { const hs = M[d].map(x => x.h).filter(Boolean); return new Set(hs.filter((h, i) => hs.indexOf(h) !== i)); };
  const todos = dias.flatMap(d => M[d]);
  const PD = Object.fromEntries(dias.map(d => [d, PED.filter(x => x.fecha_prevista === d)]));
  const tarjetaPed = x => `<button class="mu-m m ${x.estado === "Pendiente" ? (x.fecha_prevista < hoyS ? "retr" : "") : x.estado === "Cancelado" ? "canc" : "ok"}" data-ped="${x.id}" title="${esc(EST_PED[x.estado] + " · " + x.proveedor + " · " + x.material)}">
      <div class="mu-h"><b>${esc(x.hora || "--:--")}</b><span>${x.estado === "Pendiente" ? "📦 Llegada" : x.estado === "Cancelado" ? "Cancelado" : "✓ " + (x.estado === "Recibido" ? "Recibido" : x.estado === "Parcial" ? "Parcial" : "Incidencia")}</span></div>
      <div class="mu-n">${esc(x.material)}</div>
      <div class="mu-s">${[x.proveedor, x.cantidad, x.proyecto_id ? (S.proyectos.find(p => p.id === x.proyecto_id) || {}).codigo : "Stock"].filter(Boolean).map(esc).join(" · ")}</div></button>`;
  const nChoq = dias.filter(d => choques(d).size).length;
  const fcorta = s => { const d = pd(s); return `${d.getDate()} ${MES3[d.getMonth()]}`; };
  if (ctx.cabNav) ctx.cabNav({ label: `${fcorta(dias[0])} – ${fcorta(dias[dias.length - 1])}`, prev: `#/muelle/${suma(dias[0], -7)}`, next: `#/muelle/${suma(dias[0], 7)}`, hoy: "#/muelle" });
  const tarjeta = (x, ch) => `<a class="mu-m ${x.t === "Carga" ? "c" : "d"} ${ch.has(x.h) ? "choque" : ""}" href="#/p/${x.p.id}/carga" title="${esc(x.t + " · " + x.p.nombre + (x.tr ? " · " + x.tr : ""))}">
      <div class="mu-h"><b>${esc(x.h || "--:--")}</b><span>${x.t}</span></div>
      <div class="mu-n">${esc(x.p.nombre)}</div>
      <div class="mu-s">${[x.p.codigo, x.tr, x.p.tipo_vehiculo].filter(Boolean).map(esc).join(" · ")}</div></a>`;
  $app.classList.add("ancho");
  $app.innerHTML = `<div class="mu-top">
    <div class="mu-res"><span><i class="mu-k c"></i>${todos.filter(x => x.t === "Carga").length} cargas</span><span><i class="mu-k d"></i>${todos.filter(x => x.t === "Descarga").length} descargas</span><span><i class="mu-k m"></i>${PED.filter(x => x.estado !== "Cancelado").length} llegadas de material</span>${nChoq ? `<span class="mu-al">⚠ ${nChoq} día${nChoq > 1 ? "s" : ""} con horas que coinciden</span>` : ""}</div>
    ${puedePed ? `<button class="btn sm" id="mu_np">+ Pedido de material</button>` : ""}</div>
  ${RETR.length ? `<div class="card mu-retr"><b>⚠ ${RETR.length} pedido${RETR.length > 1 ? "s" : ""} sin llegar con la fecha pasada</b>${RETR.map(x => `<button class="mu-rl" data-ped="${x.id}">${fdl(x.fecha_prevista)} · ${esc(x.material)} · ${esc(x.proveedor)}${x.proyecto_id ? " · " + esc((S.proyectos.find(p => p.id === x.proyecto_id) || {}).codigo || "") : ""}</button>`).join("")}</div>` : ""}
  <div id="mu_panel"></div>
  <div class="mu-cal">
    <div class="mu-hd"><div></div>${["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"].map((n, i) => `<div class="${i > 4 ? "we" : ""}">${n}</div>`).join("")}</div>
    ${Array.from({ length: NSEM }, (_, w) => { const ds = dias.slice(w * 7, w * 7 + 7); const n = ds.reduce((s, d) => s + M[d].length, 0); const actual = ds.includes(hoyI); return `
    <div class="mu-sem ${actual ? "actual" : ""}"><div class="mu-sl"><b>S${semanaISO(pd(ds[0]))}</b><span>${fcorta(ds[0])}<em class="mu-gu"> – </em><br>${fcorta(ds[6])}</span><small>${n || "—"}${n ? " mov." : ""}</small></div>
      ${ds.map((d, i) => { const ch = choques(d); const dd = pd(d); return `<div class="mu-d ${i > 4 ? "we" : ""} ${d === hoyI ? "hoy" : ""} ${d < hoyI ? "pas" : ""} ${M[d].length || PD[d].length ? "" : "vacio"}">
        <div class="mu-dn"><span class="mu-dw">${["L", "M", "X", "J", "V", "S", "D"][i]}</span><b>${dd.getDate()}</b>${dd.getDate() === 1 || (w === 0 && i === 0) ? `<span class="mu-mes">${MES3[dd.getMonth()]}</span>` : ""}${d === hoyI ? `<span class="mu-hoy">Hoy</span>` : ""}${ch.size ? `<span class="mu-ch" title="Horas que coinciden">⚠</span>` : ""}</div>
        ${M[d].map(x => tarjeta(x, ch)).join("")}${PD[d].map(tarjetaPed).join("")}</div>`; }).join("")}</div>`; }).join("")}
  </div>`;
  const re = id => vMuelle(ctx, ini, id);
  const panel = $app.querySelector("#mu_panel");
  const yo = (S.perfil && S.perfil.nombre) || "";
  const proys = S.proyectos.filter(p => !p.archivado && p.estado !== "Cerrado").slice().sort((a, b) => (a.fecha_carga || "9").localeCompare(b.fecha_carga || "9"));
  // Alta y edición de un pedido
  const form = x => {
    x = x || { fecha_prevista: hoyS, estado: "Pendiente" };
    panel.innerHTML = `<form class="card frm mu-pf" id="mu_f"><h2>${x.id ? "Editar pedido de material" : "Nuevo pedido de material"}</h2>
      <div class="two"><label>Proveedor<input id="pf_pv" required value="${esc(x.proveedor || "")}" placeholder="Ej. GABARRÓ"></label><label>Material<input id="pf_m" required value="${esc(x.material || "")}" placeholder="Ej. TABLERO DM 19 MM"></label></div>
      <div class="three"><label>Cantidad<input id="pf_c" value="${esc(x.cantidad || "")}" placeholder="Ej. 40 tableros"></label><label>Llega el<input id="pf_f" type="date" required value="${x.fecha_prevista || hoyS}"></label><label>Hora o franja<input id="pf_h" value="${esc(x.hora || "")}" placeholder="Ej. 09:00 o mañana"></label></div>
      <div class="two"><label>Proyecto<select id="pf_p"><option value="">Stock / general</option>${proys.map(p => `<option value="${p.id}" ${p.id === x.proyecto_id ? "selected" : ""}>${esc(p.codigo || "")} · ${esc(p.nombre)}</option>`).join("")}</select></label><label>Nº de pedido o albarán<input id="pf_r" value="${esc(x.referencia || "")}"></label></div>
      <label>Notas para logística<input id="pf_n" value="${esc(x.notas || "")}" placeholder="Ej. viene en tráiler, hace falta carretilla"></label>
      <div class="row"><button class="btn">Guardar</button><button type="button" class="btn ghost" id="pf_x">Cancelar</button></div></form>`;
    panel.scrollIntoView({ block: "nearest" });
    $app.querySelector("#pf_x").onclick = () => { panel.innerHTML = ""; };
    $app.querySelector("#mu_f").onsubmit = async e => {
      e.preventDefault();
      const v = id => $app.querySelector(id).value;
      const row = { proveedor: MAY(v("#pf_pv")), material: MAY(v("#pf_m")), cantidad: v("#pf_c").trim() || null, fecha_prevista: v("#pf_f"), hora: v("#pf_h").trim() || null, proyecto_id: +v("#pf_p") || null, referencia: v("#pf_r").trim() || null, notas: v("#pf_n").trim() || null };
      const r = x.id ? await sb.from("pedidos_material").update({ ...row, updated_at: new Date().toISOString() }).eq("id", x.id) : await sb.from("pedidos_material").insert({ ...row, pedido_por: yo });
      if (r.error) return toast("No se pudo guardar: " + r.error.message);
      toast(x.id ? "Pedido actualizado" : "Pedido añadido al muelle");
      const d = pd(row.fecha_prevista), l = new Date(d); l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
      if (row.fecha_prevista < dias[0] || row.fecha_prevista > dias[dias.length - 1]) location.hash = "#/muelle/" + iso(l); else re();
    };
  };
  // Ficha de un pedido: detalle y recepción
  const ficha = id => {
    const x = PED.concat(RETR).find(y => y.id === +id); if (!x) return;
    panel.innerHTML = `<div class="card frm mu-pd"><div class="pj-top"><h2>📦 ${esc(x.material)}</h2><span class="pill ${x.estado === "Pendiente" ? (x.fecha_prevista < hoyS ? "bad" : "warn") : x.estado === "Cancelado" ? "" : "ok"}">${x.estado === "Pendiente" && x.fecha_prevista < hoyS ? "Retrasado" : EST_PED[x.estado]}</span></div>
      <div class="mu-dl">
        <span>Proveedor</span><b>${esc(x.proveedor)}</b>
        <span>Cantidad</span><b>${esc(x.cantidad || "—")}</b>
        <span>Llega</span><b>${fdl(x.fecha_prevista)}${x.hora ? " · " + esc(x.hora) : ""}</b>
        <span>Proyecto</span><b>${x.proyecto_id ? `<a href="#/p/${x.proyecto_id}">${esc(pNom(x.proyecto_id))}</a>` : "Stock / general"}</b>
        ${x.referencia ? `<span>Pedido / albarán</span><b>${esc(x.referencia)}</b>` : ""}
        ${x.notas ? `<span>Notas</span><b>${esc(x.notas)}</b>` : ""}
        <span>Pedido por</span><b>${esc(x.pedido_por || "—")}</b>
        ${x.fecha_recibido ? `<span>Recepción</span><b>${new Date(x.fecha_recibido).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · ${esc(x.recibido_por || "")}${x.nota_recepcion ? " · " + esc(x.nota_recepcion) : ""}</b>` : ""}
      </div>
      ${puedeRec && x.estado !== "Cancelado" ? `<label class="mu-nr">Nota de recepción (opcional)<input id="pd_nr" value="${esc(x.nota_recepcion || "")}" placeholder="Ej. faltan 5 tableros, 2 golpeados"></label>
      <div class="row"><button class="btn" data-est="Recibido">✓ Recibido completo</button><button class="btn ghost" data-est="Parcial">Recibido parcial</button><button class="btn ghost" data-est="Incidencia">Con incidencia</button>${x.estado !== "Pendiente" ? `<button class="btn ghost" data-est="Pendiente">Deshacer recepción</button>` : ""}</div>` : ""}
      <div class="row mu-pda">${puedePed ? `<button class="link" id="pd_ed">Editar</button>${x.estado === "Pendiente" ? `<button class="link" data-est="Cancelado">Cancelar pedido</button>` : x.estado === "Cancelado" ? `<button class="link" data-est="Pendiente">Reactivar</button>` : ""}` : ""}<button class="link" id="pd_x">Cerrar</button></div></div>`;
    panel.scrollIntoView({ block: "nearest" });
    $app.querySelector("#pd_x").onclick = () => { panel.innerHTML = ""; };
    const ed = $app.querySelector("#pd_ed"); if (ed) ed.onclick = () => form(x);
    panel.querySelectorAll("[data-est]").forEach(b => b.onclick = async () => {
      const est = b.dataset.est, rec = ["Recibido", "Parcial", "Incidencia"].includes(est);
      const nr = $app.querySelector("#pd_nr");
      if ((est === "Parcial" || est === "Incidencia") && !(nr && nr.value.trim())) { toast("Escribe en la nota qué falta o qué ha pasado."); nr && nr.focus(); return; }
      const cambios = { estado: est, updated_at: new Date().toISOString(), recibido_por: rec ? yo : null, fecha_recibido: rec ? new Date().toISOString() : null, nota_recepcion: rec ? ((nr && nr.value.trim()) || null) : null };
      const { error } = await sb.from("pedidos_material").update(cambios).eq("id", x.id);
      if (error) return toast("No se pudo guardar: " + error.message);
      toast(est === "Pendiente" ? "Vuelve a pendiente" : est === "Cancelado" ? "Pedido cancelado" : "Recepción registrada");
      re();
    });
  };
  const np = $app.querySelector("#mu_np"); if (np) np.onclick = () => form();
  $app.querySelectorAll("[data-ped]").forEach(b => b.onclick = () => ficha(b.dataset.ped));
  if (abierto) ficha(abierto);
}
