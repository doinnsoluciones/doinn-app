// Carga y Retorno (por proyecto) y Muelle (calendario de cargas y descargas)
const FAM = ["Material extra", "Subcontratado", "Herramienta"];
const CAMIONES = ["Camión 1", "Camión 2", "Camión 3", "Furgoneta"];
const DESTINOS = ["Almacén", "Reutilizable", "Desechar", "Revisión"];
const MAY = s => String(s ?? "").replace(/\s+/g, " ").trim().toUpperCase();
const iso = d => d.toLocaleDateString("sv-SE");
const pd = s => s ? new Date(s + "T00:00:00") : null;
const suma = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const fdl = s => pd(s).toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "2-digit" });
// Número visible: 001, 002… (fabricación) y A01, A02… (cargas adicionales, num_item 901, 902…)
export const numTxt = x => x.adicional ? "A" + String((x.num_item || 900) - 900).padStart(2, "0") : String(x.num_item ?? "").padStart(3, "0");
// Mismas etiquetas Dymo que el despiece (página de impresión propia)
const urlEtiq = (p, els) => `https://doinnsoluciones.github.io/Etiquetas/?p=${encodeURIComponent(p.codigo)}&n=${encodeURIComponent(p.nombre || "")}&e=${encodeURIComponent(els.map(x => [x.referencia, (x.elemento || "").replace(/[~|]/g, " "), x.cantidad || 1].join("~")).join("|"))}`;

async function datos(sb, pid) {
  const [e, z, c, pe] = await Promise.all([
    sb.from("elementos").select("*").eq("proyecto_id", pid).order("num_item"),
    sb.from("piezas").select("id,elemento_id,num_pieza,cargada").eq("proyecto_id", pid),
    sb.from("cargas").select("*").eq("proyecto_id", pid).order("id"),
    sb.from("pedidos_material").select("id,proveedor,material,fecha_prevista,hora,estado").or(`proyecto_id.eq.${pid},proyectos.cs.{${pid}}`).order("fecha_prevista"),
  ]);
  for (const r of [e, z, c]) if (r.error) throw r.error;
  return { els: e.data, pz: z.data, cargas: c.data, ped: pe.error ? [] : pe.data };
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
  // Cargas adicionales: lo que va en el camión y no fabrica Doinn. Al cerrar, cada línea es un elemento con QR propio (A01, A02…)
  const ad = d.els.filter(x => x.adicional), propios = d.els.filter(x => !x.adicional);
  const elsC = propios.filter(x => x.estado_carga === "Cargado").length;
  const adC = ad.filter(x => x.estado_carga === "Cargado").length;
  const recarga = () => vCarga(ctx, p, cont);
  const hoyS = iso(new Date());
  // Estado del bloque: Cerrado (cerrado a mano o proyecto ya cargado) · Fuera de plazo (pasó la fecha límite) · Abierto
  const yaCargado = !p.listado_cerrado && ((p.fecha_carga && p.fecha_carga < hoyS) || (propios.length > 0 && elsC === propios.length));
  const fueraPlazo = !p.listado_cerrado && !yaCargado && limite && hoyS > limite;
  const estAd = p.listado_cerrado || yaCargado ? ["Cerrado", "ok"] : fueraPlazo ? ["Fuera de plazo", "bad"] : ["Abierto", "warn"];
  const pedDe = id => d.ped.find(x => x.id === id);
  const REC = { Pendiente: ["Pendiente de recibir", "warn"], Parcial: ["Recibido parcial", "warn"], Incidencia: ["Recibido con incidencia", "bad"], Cancelado: ["Pedido cancelado", "bad"], Recibido: ["Recibido", "ok"] };
  const avisosAd = d.cargas.filter(c => c.pedido_id).map(c => {
    const pe = pedDe(c.pedido_id); if (!pe || pe.estado === "Recibido") return null;
    if (pe.estado === "Cancelado") return `<b>${esc(c.descripcion)}</b>: su pedido está cancelado.`;
    if (p.fecha_carga && pe.fecha_prevista > p.fecha_carga) return `<b>${esc(c.descripcion)}</b> llega el ${fd(pe.fecha_prevista)} y la carga es el ${fd(p.fecha_carga)}.`;
    if (pe.estado === "Pendiente" && pe.fecha_prevista < hoyS) return `<b>${esc(c.descripcion)}</b>: debía llegar el ${fd(pe.fecha_prevista)} y no consta recibido en el Muelle.`;
    if (pe.estado !== "Pendiente") return `<b>${esc(c.descripcion)}</b>: ${esc(REC[pe.estado] ? REC[pe.estado][0].toLowerCase() : pe.estado)}.`;
    return null;
  }).filter(Boolean);
  const pedOpts = sel => `<option value="">Sin pedido</option>${d.ped.filter(x => x.estado !== "Cancelado").map(x => `<option value="${x.id}" ${+sel === x.id ? "selected" : ""}>${esc(x.proveedor)} · ${esc(x.material)} · llega ${fd(x.fecha_prevista)}</option>`).join("")}`;
  const elDe = c => ad.find(x => x.carga_id === c.id);
  const pzDe = x => d.pz.filter(z => z.elemento_id === x.id);
  const fila = x => { const pz = pzDe(x); const n = pz.filter(z => z.cargada).length; const ok = x.estado_carga === "Cargado"; const rc = x.adicional && x.recepcion && x.recepcion !== "Recibido" ? REC[x.recepcion] : null; return `
      <div class="lrow2" data-id="${x.id}"${x.adicional ? ` style="border-left:4px solid var(--amber);padding-left:8px"` : ""}>
        <div class="lr-main"><a href="#/p/${p.id}/el/${x.id}"><span class="num">${numTxt(x)}</span> <b>${esc(x.elemento)}</b></a>
          <div class="code">${pz.length ? `QR ${n}/${pz.length}` : ""} ${x.adicional ? (rc ? `· <span style="color:var(--amber)">${rc[0]}</span>` : "· listo para cargar") : x.estado_fab === "Hecho" ? "· fabricado" : "· <span style='color:var(--amber)'>sin fabricar</span>"}</div></div>
        <div class="lr-ctl">
          <select data-f="camion" ${editaLog ? "" : "disabled"}><option value="">Camión</option>${CAMIONES.map(c => `<option ${c === x.camion ? "selected" : ""}>${c}</option>`).join("")}</select>
          <input data-f="orden_carga" type="number" min="1" placeholder="Orden" value="${x.orden_carga ?? ""}" ${editaLog ? "" : "disabled"}>
          <input data-f="ubicacion_nave" placeholder="Ubicación nave" value="${esc(x.ubicacion_nave || "")}" ${editaLog ? "" : "disabled"}>
          ${puede("superadmin") ? `<button class="fzb ${ok ? "on" : ""}" data-car="${x.id}" title="Corrección manual (solo SuperAdmin)">${ok ? "✓ Cargado" : x.estado_carga === "Parcial" ? "Parcial" : "Cargar a mano"}</button>` : `<span class="fzb ${ok ? "on" : ""}" style="cursor:default">${ok ? "✓ Cargado" : x.estado_carga === "Parcial" ? "Parcial" : "Pendiente"}</span>`}
        </div>
      </div>`; };

  const pal = paletTxt(p);
  cont.innerHTML = `
  ${pal ? `<div class="card avisos pm-av"><div>⚠ <b>Palet máximo en destino:</b> ${esc(pal)}</div></div>` : ""}
  <div class="kpis">
    <div class="card k"><span>Elementos cargados</span><b>${elsC}/${propios.length}</b></div>
    <div class="card k"><span>Cargas adicionales</span><b>${ad.length ? `${adC}/${ad.length}` : `${d.cargas.length} línea${d.cargas.length === 1 ? "" : "s"}`}</b></div>
    <div class="card k"><span>Carga</span><b style="font-size:18px">${p.fecha_carga ? fd(p.fecha_carga) : "—"}${p.hora_carga ? " · " + esc(p.hora_carga) : ""}</b></div>
  </div>
  <div class="card">
    <div class="pj-top"><h2>Cargas adicionales</h2><span class="pill ${estAd[1]}">${estAd[0]}</span></div>
    <p class="hint">Lo que va en el camión y no fabrica Doinn: material extra, subcontratado y herramientas. Al cerrar, cada línea se convierte en un elemento del proyecto con su QR (A01, A02…), que expediciones etiqueta y carga escaneando.${yaCargado ? ` <b>El proyecto ya está cargado.</b>` : limite && !p.listado_cerrado ? ` Fecha límite para cerrarlo: <b${fueraPlazo ? ' style="color:var(--red)"' : ""}>${fd(limite)}</b> (48 h antes de la carga)${fueraPlazo ? ` · <b style="color:var(--red)">fuera de plazo</b>` : ""}.` : ""}${p.listado_cerrado && p.fecha_cierre_listado ? ` Cerrado el ${new Date(p.fecha_cierre_listado).toLocaleDateString("es-ES")}.` : ""}</p>
    ${avisosAd.length ? `<div class="card avisos" style="border-color:var(--red);margin:8px 0">${avisosAd.map(a => `<div>⚠ ${a}</div>`).join("")}</div>` : ""}
    ${FAM.map(f => { const its = d.cargas.filter(c => c.familia === f); return `
      <div class="fam"><div class="code">${f} · ${its.length}</div>
      ${its.map(c => { const x = elDe(c), pe = c.pedido_id && pedDe(c.pedido_id), rc = x && x.recepcion && x.recepcion !== "Recibido" ? REC[x.recepcion] : null; return `<div class="crow"><span>${x ? `<span class="num">${numTxt(x)}</span> ` : ""}<b>${esc(c.descripcion)}</b> <span class="code">${c.cantidad ? c.cantidad + " " + esc(c.unidad || "") + " · " : ""}${c.bultos || 1} bulto${(c.bultos || 1) > 1 ? "s" : ""}${c.proveedor ? " · " + esc(c.proveedor) : ""}${pe ? " · pedido: " + esc(pe.proveedor) + " (" + esc(pe.estado) + ")" : ""}</span>
        ${x ? ` <span class="pill ${x.estado_carga === "Cargado" ? "ok" : rc ? rc[1] : "info"}">${x.estado_carga === "Cargado" ? "Cargado" : rc ? rc[0] : "Listo para cargar"}</span>` : !p.listado_cerrado ? "" : ` <span class="pill warn">Sin QR</span>`}</span>
        ${editaPM && !p.listado_cerrado ? `<button class="link" data-cdel="${c.id}">Quitar</button>` : ""}</div>`; }).join("") || `<div class="code" style="padding:4px 0">—</div>`}</div>`; }).join("")}
    ${editaPM && !p.listado_cerrado ? `<form id="fc" class="frm addca">
      <label class="ca-tip">Tipo<select id="c_fam">${FAM.map(f => `<option>${f}</option>`).join("")}</select></label>
      <label class="ca-desc">Descripción<input id="c_desc" placeholder="Ej. TIRA LED 24 V" required></label>
      <label>Cantidad<input id="c_cant" type="number" min="0" step="any" inputmode="decimal"></label>
      <label>Unidad<input id="c_ud" placeholder="m, ud, kg…"></label>
      <label>Bultos<input id="c_bul" type="number" min="1" step="1" value="1" inputmode="numeric" title="Una etiqueta QR por bulto"></label>
      <label class="ca-prov">Proveedor<input id="c_prov"></label>
      <label class="ca-ped">Pedido del Muelle<select id="c_ped" title="Si viene de un pedido del Muelle, no estará listo hasta que logística registre su llegada">${pedOpts("")}</select></label>
      <button class="btn sm">Añadir</button></form>
      <p class="hint" style="margin:4px 0 0">Bultos: una etiqueta por bulto (20 m de LED en una caja = 1 bulto). Si viene de un pedido del Muelle, elígelo: no estará listo para cargar hasta que logística registre su llegada.</p>` : ""}
    ${editaPM && p.listado_cerrado && d.cargas.some(c => !elDe(c)) ? `<button class="btn wide" id="cgenera" style="margin-top:10px">Generar QR de las líneas sin código (${d.cargas.filter(c => !elDe(c)).length})</button>` : ""}
    ${editaPM ? `<button class="btn ${p.listado_cerrado ? "ghost" : ""} wide" id="ccerrar" style="margin-top:10px">${p.listado_cerrado ? "Reabrir cargas adicionales" : "Cerrar y generar elementos con QR"}</button>` : ""}
    ${ad.length && (editaLog || editaPM) ? `<a class="btn ghost wide" style="margin-top:8px" target="_blank" rel="noopener" href="${urlEtiq(p, ad)}">Imprimir etiquetas de cargas adicionales (${ad.reduce((a, x) => a + (x.cantidad || 1), 0)})</a>` : ""}
  </div>
  <div class="card"><h2>Elementos</h2>
    ${propios.map(fila).join("") || `<div class="code">Sin elementos de fabricación.</div>`}
    ${ad.length ? `<div class="code" style="margin:14px 0 4px;font-weight:700;color:var(--amber);letter-spacing:.06em">CARGAS ADICIONALES</div>${ad.map(fila).join("")}` : ""}
    <p class="hint" style="margin-top:8px">La carga se valida escaneando la etiqueta de cada unidad en <b>Escanear</b>.</p>
  </div>`;

  const $ = id => document.getElementById(id);
  const fc = $("fc");
  if (fc) fc.onsubmit = async ev => {
    ev.preventDefault();
    const row = { proyecto_id: p.id, familia: $("c_fam").value, descripcion: MAY($("c_desc").value), cantidad: parseFloat($("c_cant").value) || null, unidad: MAY($("c_ud").value) || null, proveedor: MAY($("c_prov").value) || null, bultos: Math.max(1, parseInt($("c_bul").value, 10) || 1), pedido_id: +$("c_ped").value || null };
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
  const cg = $("cgenera");
  if (cg) cg.onclick = async () => { cg.disabled = true; cg.textContent = "Generando…"; const r = await generaAdicionales(ctx, p, d); if (r.error) { cg.disabled = false; return toast("No se pudieron generar: " + r.error); } S.dirty = true; toast(r.aviso || "Elementos y QR generados"); recarga(); };
  const cc = $("ccerrar");
  if (cc) cc.onclick = async () => {
    const cerrar = !p.listado_cerrado;
    if (cerrar && !confirm("¿Cerrar las cargas adicionales? Cada línea se convertirá en un elemento con su QR para que expediciones lo etiquete y lo cargue.")) return;
    cc.disabled = true; cc.textContent = cerrar ? "Generando elementos…" : "Reabriendo…";
    if (cerrar) { const r = await generaAdicionales(ctx, p, d); if (r.error) { cc.disabled = false; return toast("No se pudieron generar los elementos: " + r.error); } if (r.aviso) toast(r.aviso); }
    const cambios = { listado_cerrado: cerrar, fecha_cierre_listado: cerrar ? new Date().toISOString() : null };
    const { error } = await sb.from("proyectos").update(cambios).eq("id", p.id);
    if (error) return toast(error.message);
    Object.assign(p, cambios); S.dirty = true; toast(cerrar ? "Cargas adicionales cerradas: elementos y QR generados" : "Cargas adicionales reabiertas"); recarga();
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

// Convierte cada línea de «Cargas adicionales» en un elemento del proyecto (A01, A02…) con una unidad QR por bulto.
// Se puede repetir (al reabrir y volver a cerrar): actualiza lo que cambió y no toca lo ya cargado.
async function generaAdicionales(ctx, p, d) {
  const { sb } = ctx;
  const ahora = new Date().toISOString();
  const ad = d.els.filter(x => x.adicional);
  let max = Math.max(900, ...ad.map(x => x.num_item || 900));
  const avisos = [];
  for (const c of d.cargas) {
    const pe = c.pedido_id ? d.ped.find(x => x.id === c.pedido_id) : null;
    const bultos = Math.max(1, c.bultos || 1);
    let el = ad.find(x => x.carga_id === c.id);
    if (el && el.estado_carga === "Cargado") continue;
    const n = el ? el.num_item : ++max;
    const ref = `${p.codigo}-A${String(n - 900).padStart(2, "0")}`;
    const row = {
      proyecto_id: p.id, adicional: true, carga_id: c.id, pedido_id: c.pedido_id || null, recepcion: pe ? pe.estado : null,
      num_item: n, referencia: ref, elemento: c.descripcion, cantidad: bultos, num_etiquetas: bultos, origen: "Adicional", material: c.familia,
      observaciones: [c.cantidad ? `${c.cantidad} ${c.unidad || ""}`.trim() : "", c.proveedor || ""].filter(Boolean).join(" · ") || null,
      estado_doc: "Hecho", estado_fab: "Hecho", fases: null, updated_at: ahora,
    };
    if (el) { const r = await sb.from("elementos").update(row).eq("id", el.id); if (r.error) return { error: r.error.message }; }
    else { const r = await sb.from("elementos").insert(row).select("id").single(); if (r.error) return { error: r.error.message }; el = { id: r.data.id }; }
    // Unidades (una por bulto): se crean las que faltan y se borran las sobrantes no cargadas
    const pz = d.pz.filter(z => z.elemento_id === el.id);
    const sobran = pz.filter(z => z.num_pieza > bultos && !z.cargada);
    if (sobran.length) await sb.from("piezas").delete().in("id", sobran.map(z => z.id));
    if (pz.some(z => z.num_pieza > bultos && z.cargada)) avisos.push(`${c.descripcion}: hay bultos ya cargados por encima de los nuevos`);
    const nuevas = [];
    for (let i = 1; i <= bultos; i++) if (!pz.some(z => z.num_pieza === i)) nuevas.push({ elemento_id: el.id, proyecto_id: p.id, num_pieza: i, total_piezas: bultos, referencia: `${ref}-P${i}`, desc_pieza: c.descripcion, cortada: true, fabricada: true, fecha_fab: ahora, operario_fab: "Adicional" });
    if (nuevas.length) { const r = await sb.from("piezas").insert(nuevas); if (r.error) return { error: r.error.message }; }
    await sb.from("piezas").update({ total_piezas: bultos, desc_pieza: c.descripcion }).eq("elemento_id", el.id);
    if (c.elemento_id !== el.id) await sb.from("cargas").update({ elemento_id: el.id }).eq("id", c.id);
  }
  // Líneas quitadas del listado: se borra su elemento si no se ha cargado nada
  for (const x of ad.filter(x => !d.cargas.some(c => c.id === x.carga_id))) {
    if (x.estado_carga !== "Pendiente" || d.pz.some(z => z.elemento_id === x.id && z.cargada)) { avisos.push(`${x.elemento}: ya se ha cargado, no se borra`); continue; }
    await sb.from("piezas").delete().eq("elemento_id", x.id);
    await sb.from("elementos").delete().eq("id", x.id);
  }
  return { aviso: avisos.length ? "Aviso: " + avisos.join(" · ") : "" };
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
    <div class="lrow2"><div class="lr-main"><span class="num">${numTxt(x)}</span> <b>${esc(x.elemento)}</b> <span class="code">×${x.cantidad || 1}</span></div>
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
// Líneas de un pedido: [{material, cantidad, ok}]. Los pedidos antiguos (sin líneas) se leen como una sola línea.
const lineasPed = x => Array.isArray(x.lineas) && x.lineas.length ? x.lineas : [{ material: x.material || "", cantidad: x.cantidad || "", ok: x.estado === "Recibido" }];
const proysPed = x => Array.isArray(x.proyectos) && x.proyectos.length ? x.proyectos : x.proyecto_id ? [x.proyecto_id] : [];
const resumenPed = ls => { const ms = [...new Set(ls.map(l => l.material))]; const t = ms.join(" · "); return t.length > 120 ? t.slice(0, 117) + "…" : t; };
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
  const cod = id => (S.proyectos.find(p => p.id === id) || {}).codigo || "";
  const cods = x => { const ps = proysPed(x); const st = lineasPed(x).some(l => !l.proyecto_id) && (Array.isArray(x.lineas) && x.lineas.length ? true : !ps.length); return [...ps.map(cod).filter(Boolean), ...(st ? ["Stock"] : [])].join(", "); };
  const pNom = id => { const p = S.proyectos.find(x => x.id === id); return p ? `${p.codigo} · ${p.nombre}` : ""; };
  const movs = dia => {
    const out = [];
    for (const p of S.proyectos) {
      if (p.archivado || !((p.estado_com || "Confirmado") === "Confirmado" || (p.estado_com === "Pendiente" && p.fecha_carga)) || (p.estado === "Cerrado" && !(p.fecha_descarga && p.fecha_descarga >= dias[0]))) continue;
      // Carga: si los vehículos tienen fecha propia, cada día lleva solo sus vehículos
      const vc = (Array.isArray(p.vehiculos) ? p.vehiculos : []).filter(x => x && (x.fase || "Carga") === "Carga");
      if (p.hay_carga !== false && vc.some(x => x.fecha)) {
        const hoyV = vc.filter(x => (x.fecha || p.fecha_carga) === dia);
        if (hoyV.length) out.push({ t: "Carga", p, h: hoyV.map(x => x.hora).filter(Boolean).sort()[0] || p.hora_carga, tr: hoyV.map(x => [x.tipo, x.hora, x.proveedor].filter(Boolean).join(" · ")).join(" + ") });
      } else if (p.hay_carga !== false && enRango(dia, p.fecha_carga, p.fecha_carga_fin)) out.push({ t: "Carga", p, h: p.hora_carga, tr: p.transporte_ida });
      if (p.hay_retorno !== false && enRango(dia, p.fecha_descarga, p.fecha_descarga_fin)) out.push({ t: "Descarga", p, h: p.hora_descarga, tr: p.transporte_vuelta || (Array.isArray(p.vehiculos) && p.vehiculos.length ? null : p.transporte_ida) });
    }
    return out.sort((a, b) => (a.h || "99").localeCompare(b.h || "99"));
  };
  const hoyI = iso(new Date());
  const M = Object.fromEntries(dias.map(d => [d, movs(d)]));
  const choques = d => { const hs = M[d].map(x => x.h).filter(Boolean); return new Set(hs.filter((h, i) => hs.indexOf(h) !== i)); };
  const todos = dias.flatMap(d => M[d]);
  const PD = Object.fromEntries(dias.map(d => [d, PED.filter(x => x.fecha_prevista === d)]));
  const tarjetaPed = x => `<button class="mu-m m ${x.estado === "Pendiente" ? (x.fecha_prevista < hoyS ? "retr" : "") : x.estado === "Cancelado" ? "canc" : "ok"}" data-ped="${x.id}" title="${esc(EST_PED[x.estado] + " · " + x.proveedor + "\n" + lineasPed(x).map(l => (l.ok ? "✓ " : "· ") + l.material + (l.cantidad ? " — " + l.cantidad : "")).join("\n"))}">
      <div class="mu-h"><b>${esc(x.hora || "--:--")}</b><span>${x.estado === "Pendiente" ? "📦 Llegada" : x.estado === "Cancelado" ? "Cancelado" : "✓ " + (x.estado === "Recibido" ? "Recibido" : x.estado === "Parcial" ? "Parcial" : "Incidencia")}</span></div>
      <div class="mu-n">${esc(x.material)}</div>
      <div class="mu-s">${[x.proveedor, lineasPed(x).length > 1 ? `${lineasPed(x).length} materiales${x.estado === "Parcial" ? ` · ${lineasPed(x).filter(l => !l.ok).length} sin llegar` : ""}` : x.cantidad, cods(x)].filter(Boolean).map(esc).join(" · ")}</div></button>`;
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
  ${RETR.length ? `<div class="card mu-retr"><b>⚠ ${RETR.length} pedido${RETR.length > 1 ? "s" : ""} sin llegar con la fecha pasada</b>${RETR.map(x => `<button class="mu-rl" data-ped="${x.id}">${fdl(x.fecha_prevista)} · ${esc(x.material)} · ${esc(x.proveedor)}${proysPed(x).length ? " · " + esc(proysPed(x).map(cod).join(", ")) : ""}</button>`).join("")}</div>` : ""}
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
      <div class="three"><label>Proveedor<input id="pf_pv" required value="${esc(x.proveedor || "")}" placeholder="Ej. GABARRÓ"></label><label>Llega el<input id="pf_f" type="date" required value="${x.fecha_prevista || hoyS}"></label><label>Hora o franja<input id="pf_h" value="${esc(x.hora || "")}" placeholder="Ej. 09:00 o mañana"></label></div>
      <div class="pf-lh"><span>Material</span><span>Cantidad</span><span>Proyecto</span><span></span></div>
      <div class="pf-ls" id="pf_ls"></div>
      <div class="row pf-la"><button type="button" class="btn ghost sm" id="pf_add">+ Añadir material</button><span class="hint">Una línea por material, cada una con su proyecto (o Stock). Si pegas una lista (una por renglón), se reparte sola en líneas.</span></div>
      <label>Nº de pedido o albarán<input id="pf_r" value="${esc(x.referencia || "")}"></label>
      <label>Notas para logística<input id="pf_n" value="${esc(x.notas || "")}" placeholder="Ej. viene en tráiler, hace falta carretilla"></label>
      <div class="row"><button class="btn">Guardar</button><button type="button" class="btn ghost" id="pf_x">Cancelar</button></div></form>`;
    panel.scrollIntoView({ block: "nearest" });
    $app.querySelector("#pf_x").onclick = () => { panel.innerHTML = ""; };
    const ls = $app.querySelector("#pf_ls");
    const optP = sel => `<option value="">Stock / general</option>${proys.concat(sel && !proys.some(p => p.id === sel) ? S.proyectos.filter(p => p.id === sel) : []).map(p => `<option value="${p.id}" ${p.id === sel ? "selected" : ""}>${esc(p.codigo || "")} · ${esc(p.nombre)}</option>`).join("")}`;
    const ultP = () => { const u = [...ls.querySelectorAll(".pl-p")].pop(); return u ? +u.value || null : null; };
    const addL = (l = {}, foco) => {
      const r = document.createElement("div"); r.className = "pf-l"; r.dataset.ok = l.ok ? "1" : "";
      r.innerHTML = `<input class="pl-m" value="${esc(l.material || "")}" placeholder="Ej. TABLERO DM 19 MM (3,66 × 2,07)" aria-label="Material"><input class="pl-c" value="${esc(l.cantidad || "")}" placeholder="Ej. 10 tableros" aria-label="Cantidad"><select class="pl-p" aria-label="Proyecto">${optP(l.proyecto_id)}</select><button type="button" class="pl-x" title="Quitar línea" aria-label="Quitar línea">×</button>`;
      r.querySelector(".pl-x").onclick = () => { if (ls.children.length > 1) r.remove(); else { r.querySelector(".pl-m").value = ""; r.querySelector(".pl-c").value = ""; } };
      r.querySelector(".pl-m").addEventListener("paste", ev => {
        const t = (ev.clipboardData || window.clipboardData).getData("text"); const rs = t.split(/\r?\n/).map(z => z.trim()).filter(Boolean);
        if (rs.length < 2) return; ev.preventDefault(); r.querySelector(".pl-m").value = rs[0]; let prev = r;
        rs.slice(1).forEach(z => { const n = addL({ material: z, proyecto_id: +r.querySelector(".pl-p").value || null }); ls.insertBefore(n, prev.nextSibling); prev = n; });
      });
      ls.appendChild(r); if (foco) r.querySelector(".pl-m").focus(); return r;
    };
    (x.id ? lineasPed(x).map(l => Array.isArray(x.lineas) && x.lineas.length ? l : { ...l, proyecto_id: x.proyecto_id || null }) : [{}]).forEach(l => addL(l));
    $app.querySelector("#pf_add").onclick = () => addL({ proyecto_id: ultP() }, true);
    $app.querySelector("#mu_f").onsubmit = async e => {
      e.preventDefault();
      const v = id => $app.querySelector(id).value;
      const lineas = [...ls.querySelectorAll(".pf-l")].map(r => ({ material: MAY(r.querySelector(".pl-m").value.trim()), cantidad: r.querySelector(".pl-c").value.trim() || null, ok: r.dataset.ok === "1", proyecto_id: +r.querySelector(".pl-p").value || null })).filter(l => l.material);
      if (!lineas.length) { toast("Añade al menos un material"); ls.querySelector(".pl-m").focus(); return; }
      const proyectos = [...new Set(lineas.map(l => l.proyecto_id).filter(Boolean))];
      const row = { proveedor: MAY(v("#pf_pv")), material: resumenPed(lineas), cantidad: lineas.length > 1 ? `${lineas.length} materiales` : lineas[0].cantidad, lineas, proyectos: proyectos.length ? proyectos : null, fecha_prevista: v("#pf_f"), hora: v("#pf_h").trim() || null, proyecto_id: proyectos.length === 1 ? proyectos[0] : null, referencia: v("#pf_r").trim() || null, notas: v("#pf_n").trim() || null };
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
    const LS = lineasPed(x), multi = LS.length > 1, multiP = new Set(LS.map(l => l.proyecto_id || 0)).size > 1, marca = puedeRec && x.estado !== "Cancelado";
    panel.innerHTML = `<div class="card frm mu-pd"><div class="pj-top"><h2>📦 ${esc(x.material)}</h2><span class="pill ${x.estado === "Pendiente" ? (x.fecha_prevista < hoyS ? "bad" : "warn") : x.estado === "Cancelado" ? "" : "ok"}">${x.estado === "Pendiente" && x.fecha_prevista < hoyS ? "Retrasado" : EST_PED[x.estado]}</span></div>
      <div class="mu-dl">
        <span>Proveedor</span><b>${esc(x.proveedor)}</b>
        ${LS.length === 1 ? `<span>Cantidad</span><b>${esc(x.cantidad || "—")}</b>` : ""}
        <span>Llega</span><b>${fdl(x.fecha_prevista)}${x.hora ? " · " + esc(x.hora) : ""}</b>
        <span>Proyecto${proysPed(x).length > 1 ? "s" : ""}</span><b>${proysPed(x).length ? proysPed(x).map(id => `<a href="#/p/${id}">${esc(pNom(id))}</a>`).join("<br>") : "Stock / general"}${proysPed(x).length && cods(x).includes("Stock") ? "<br>Stock / general" : ""}</b>
        ${x.referencia ? `<span>Pedido / albarán</span><b>${esc(x.referencia)}</b>` : ""}
        ${x.notas ? `<span>Notas</span><b>${esc(x.notas)}</b>` : ""}
        <span>Pedido por</span><b>${esc(x.pedido_por || "—")}</b>
        ${x.fecha_recibido ? `<span>Recepción</span><b>${new Date(x.fecha_recibido).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · ${esc(x.recibido_por || "")}${x.nota_recepcion ? " · " + esc(x.nota_recepcion) : ""}</b>` : ""}
      </div>
      ${multi ? `<div class="pd-ls"><div class="pd-lh">${LS.length} materiales${marca ? " · marca lo que ha llegado" : ""}</div>${LS.map((l, i) => `<label class="pd-l ${l.ok ? "ok" : ""}"><input type="checkbox" data-li="${i}" ${l.ok ? "checked" : ""} ${marca ? "" : "disabled"}><b>${esc(l.material)}${multiP ? `<small>${l.proyecto_id ? esc(cod(l.proyecto_id)) : "Stock"}</small>` : ""}</b><span>${esc(l.cantidad || "")}</span></label>`).join("")}</div>` : ""}
      ${puedeRec && x.estado !== "Cancelado" ? `<label class="mu-nr">Nota de recepción (opcional)<input id="pd_nr" value="${esc(x.nota_recepcion || "")}" placeholder="Ej. faltan 5 tableros, 2 golpeados"></label>
      <div class="row">${multi ? `<button class="btn" data-est="Marcadas">Guardar lo marcado</button><button class="btn ghost" data-est="Recibido">✓ Todo recibido</button>` : `<button class="btn" data-est="Recibido">✓ Recibido completo</button><button class="btn ghost" data-est="Parcial">Recibido parcial</button>`}<button class="btn ghost" data-est="Incidencia">Con incidencia</button>${x.estado !== "Pendiente" ? `<button class="btn ghost" data-est="Pendiente">Deshacer recepción</button>` : ""}</div>` : ""}
      <div class="row mu-pda">${puedePed ? `<button class="link" id="pd_ed">Editar</button>${x.estado === "Pendiente" ? `<button class="link" data-est="Cancelado">Cancelar pedido</button>` : x.estado === "Cancelado" ? `<button class="link" data-est="Pendiente">Reactivar</button>` : ""}` : ""}<button class="link" id="pd_x">Cerrar</button></div></div>`;
    panel.scrollIntoView({ block: "nearest" });
    $app.querySelector("#pd_x").onclick = () => { panel.innerHTML = ""; };
    const ed = $app.querySelector("#pd_ed"); if (ed) ed.onclick = () => form(x);
    panel.querySelectorAll("[data-est]").forEach(b => b.onclick = async () => {
      let est = b.dataset.est;
      const nr = $app.querySelector("#pd_nr");
      const marcadas = [...panel.querySelectorAll("[data-li]")].map(c => c.checked);
      let lineas = null;
      if (multi) {
        if (est === "Marcadas") { const n = marcadas.filter(Boolean).length; if (!n) return toast("Marca al menos un material recibido"); est = n === LS.length ? "Recibido" : "Parcial"; lineas = LS.map((l, i) => ({ ...l, ok: marcadas[i] })); }
        else if (est === "Recibido") lineas = LS.map(l => ({ ...l, ok: true }));
        else if (est === "Pendiente") lineas = LS.map(l => ({ ...l, ok: false }));
        else if (est === "Incidencia") lineas = LS.map((l, i) => ({ ...l, ok: marcadas[i] }));
      }
      const rec = ["Recibido", "Parcial", "Incidencia"].includes(est);
      if ((est === "Incidencia" || (est === "Parcial" && !multi)) && !(nr && nr.value.trim())) { toast("Escribe en la nota qué falta o qué ha pasado."); nr && nr.focus(); return; }
      const cambios = { estado: est, updated_at: new Date().toISOString(), recibido_por: rec ? yo : null, fecha_recibido: rec ? new Date().toISOString() : null, nota_recepcion: rec ? ((nr && nr.value.trim()) || null) : null, ...(lineas ? { lineas } : {}) };
      const { error } = await sb.from("pedidos_material").update(cambios).eq("id", x.id);
      if (error) return toast("No se pudo guardar: " + error.message);
      toast(est === "Pendiente" ? "Vuelve a pendiente" : est === "Cancelado" ? "Pedido cancelado" : est === "Parcial" && multi ? `Recepción parcial: faltan ${lineas.filter(l => !l.ok).length} materiales` : "Recepción registrada");
      re();
    });
  };
  const np = $app.querySelector("#mu_np"); if (np) np.onclick = () => form();
  $app.querySelectorAll("[data-ped]").forEach(b => b.onclick = () => ficha(b.dataset.ped));
  if (abierto) ficha(abierto);
}
