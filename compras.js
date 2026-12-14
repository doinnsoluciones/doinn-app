// Compras: todas las facturas de proveedores (una fila = una factura) para analizar el gasto por proyecto, familia, proveedor y periodo.
// Ver: superadmin, front y administración. Editar, alta y edición en lote: superadmin y administración.
const V = new URL(import.meta.url).search;
const L = await import("./compras-lib.js" + V);
const { eur, fecha: fF, r2 } = L;

const ESTADOS = ["Pendiente", "Validada", "Posible duplicado"];
const TIPOS = ["Factura", "Abono", "Rectificativa"];
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const POR_PAG = 50;
const ss = (k, v) => { try { if (v === undefined) return JSON.parse(sessionStorage.getItem(k) || "null"); sessionStorage.setItem(k, JSON.stringify(v)); } catch { } return null; };
const st = Object.assign({ f: {}, orden: ["fecha", false], pag: 0 }, ss("compras_st") || {});
const guarda = () => ss("compras_st", { f: st.f, orden: st.orden, pag: st.pag });
const sel = new Set();

async function todas(sb, tabla, cols, f) {
  const out = []; for (let i = 0; ; i += 1000) { let q = sb.from(tabla).select(cols).range(i, i + 999); if (f) q = f(q); const { data, error } = await q; if (error) throw error; out.push(...data); if (data.length < 1000) break; } return out;
}

export async function vCompras(ctx, sub) {
  const { $app, S, sb, esc, can } = ctx;
  if (!can("compras")) { $app.innerHTML = `<div class="empty">No tienes acceso a Compras.</div>`; return; }
  $app.innerHTML = `<div class="loading">Cargando…</div>`;
  let D;
  try {
    const [fac, prov, fam, rep] = await Promise.all([
      todas(sb, "compras_facturas", "*", q => q.order("fecha", { ascending: false, nullsFirst: false })),
      todas(sb, "proveedores", "*"), todas(sb, "compras_familias", "*", q => q.order("orden")),
      todas(sb, "compras_reparto", "*").catch(() => []),
    ]);
    // Las líneas solo se cargan en la vista por artículo
    const lin = sub === "lineas" ? await todas(sb, "compras_lineas", "*").catch(() => []) : null;
    D = { fac, prov, fam, lin, rep: rep.reduce((m, r) => m.set(r.factura_id, [...(m.get(r.factura_id) || []), r]), new Map()) };
  } catch (e) {
    $app.innerHTML = `<h1>Compras</h1><div class="card"><div class="empty">${/does not exist|relation/i.test(e.message) ? "La base de datos de Compras aún no está creada." : esc(e.message)}</div></div>`; return;
  }
  if (sub === "imputacion") {
    const nPend = D.fac.filter(x => x.estado !== "Validada").length;
    return (await import("./compras-imputa.js" + V)).vImputacion({ ...ctx, recarga: () => vCompras(ctx, "imputacion") }, D, `<h1>Compras</h1>${navHTML("imp", nPend)}`);
  }
  const vista = sub === "pendientes" ? "pend" : sub === "resumen" ? "res" : sub === "lineas" ? "lin" : "fac";
  pinta(ctx, D, vista);
}

// Pestañas de Compras
const navHTML = (vista, nPend, extra = "") => `<div class="pnav"><div class="seg2">${[["fac", "Facturas", "#/compras"], ["lin", "Por artículo", "#/compras/lineas"], ["pend", `Pendientes de revisión${nPend ? ` <span class="mtn">${nPend}</span>` : ""}`, "#/compras/pendientes"], ["imp", "Imputación a proyectos", "#/compras/imputacion"], ["res", "Resumen", "#/compras/resumen"]].map(([k, l, h]) => `<a class="${k === vista ? "on" : ""}" href="${h}">${l}</a>`).join("")}</div>${extra}</div>`;

// Nombres para mostrar
const mapas = (S, D) => {
  const P = new Map(S.proyectos.map(p => [p.id, p])), PR = new Map(D.prov.map(p => [p.id, p])), FA = new Map(D.fam.map(f => [f.id, f]));
  return { P, PR, FA, pNom: id => { const p = P.get(id); return p ? `${p.codigo} · ${p.nombre}` : ""; }, prNom: id => (PR.get(id) || {}).nombre || "", faNom: id => (FA.get(id) || {}).nombre || "" };
};

function pinta(ctx, D, vista) {
  const { $app, S, esc, can } = ctx;
  const ed = can("comprasEditar");
  const M = mapas(S, D);
  const f = st.f;
  const lin = vista === "lin";
  const base = vista === "pend" ? D.fac.filter(x => x.estado !== "Validada") : lin ? L.lineasPlanas(D.lin || [], D.fac) : D.fac;
  const vis = L.filtra(base, f, { provNom: M.prNom });
  const val = (x, c) => c === "proveedor" ? M.prNom(x.proveedor_id) : c === "proyecto" ? M.pNom(x.proyecto_id) : c === "familia" ? M.faNom(x.familia_id) : ["base", "iva", "total", "unidades", "precio"].includes(c) ? (x[c] === null || x[c] === undefined ? null : Number(x[c])) : x[c];
  const ord = L.ordena(vis, lin && st.orden[0] === "base" ? "total" : st.orden[0], st.orden[1], val);
  const npag = Math.max(1, Math.ceil(ord.length / POR_PAG)); if (st.pag >= npag) st.pag = 0;
  const pagina = ord.slice(st.pag * POR_PAG, st.pag * POR_PAG + POR_PAG);
  const T = L.totales(vis);
  const anios = [...new Set(D.fac.map(x => (x.fecha || "").slice(0, 4)).filter(Boolean))].sort().reverse();
  const nPend = D.fac.filter(x => x.estado !== "Validada").length;
  const proyOpts = S.proyectos.slice().sort((a, b) => (b.evento_inicio || "").localeCompare(a.evento_inicio || "")).map(p => `<option value="${esc(p.codigo + " · " + p.nombre)}">`).join("");
  const provOpts = D.prov.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)).map(p => `<option value="${esc(p.nombre)}">`).join("");
  const th = (c, t, cls = "") => `<th class="${cls}"><button class="cth" data-ord="${c}">${t}${st.orden[0] === c ? (st.orden[1] ? " ▲" : " ▼") : ""}</button></th>`;
  const pillE = e => `<span class="pill ${e === "Validada" ? "ok" : e === "Posible duplicado" ? "bad" : "warn"}">${esc(e)}</span>`;
  const filtrosActivos = Object.entries(f).filter(([, v]) => v !== "" && v !== false && v !== null && v !== undefined).length;

  const cab = `<h1>Compras</h1>
  ${navHTML(vista, nPend, `<div class="row mt-acts"><button class="btn ghost sm" id="cx_xls">⬇ Exportar Excel</button>${ed ? `<button class="btn lime sm" id="cx_new">+ Nueva factura</button>` : ""}</div>`)}
  <details class="card cfil" ${filtrosActivos || innerWidth > 760 ? "open" : ""}><summary><b>Filtros</b>${filtrosActivos ? ` <span class="mtn">${filtrosActivos}</span>` : ""}</summary>
    <div class="cfil-g">
      <input id="cf_q" type="search" placeholder="${lin ? "Buscar artículo: «DM 19», «bisagra», «vinilo»…" : "Buscar referencia, descripción, observaciones, proveedor…"}" value="${esc(f.q || "")}">
      <label>Desde<input id="cf_desde" type="date" value="${esc(f.desde || "")}"></label>
      <label>Hasta<input id="cf_hasta" type="date" value="${esc(f.hasta || "")}"></label>
      <select id="cf_anio"><option value="">Todos los años</option>${anios.map(a => `<option ${String(f.anio) === a ? "selected" : ""}>${a}</option>`).join("")}</select>
      <select id="cf_mes"><option value="">Todos los meses</option>${MESES.map((m, i) => `<option value="${String(i + 1).padStart(2, "0")}" ${f.mes === String(i + 1).padStart(2, "0") ? "selected" : ""}>${m}</option>`).join("")}</select>
      <input id="cf_proy" list="cl_proy" placeholder="Proyecto" value="${esc(f.proyecto ? M.pNom(+f.proyecto) : "")}"><datalist id="cl_proy">${proyOpts}</datalist>
      <input id="cf_prov" list="cl_prov" placeholder="Proveedor" value="${esc(f.proveedor ? M.prNom(+f.proveedor) : "")}"><datalist id="cl_prov">${provOpts}</datalist>
      <select id="cf_fam"><option value="">Todas las familias</option>${D.fam.map(x => `<option value="${x.id}" ${String(f.familia) === String(x.id) ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select>
      <select id="cf_est"><option value="">Todos los estados</option>${ESTADOS.map(e => `<option ${f.estado === e ? "selected" : ""}>${e}</option>`).join("")}</select>
      <label>${lin ? "Importe de" : "Total de"}<input id="cf_min" type="number" step="0.01" value="${esc(f.min ?? "")}" placeholder="mín."></label>
      <label>a<input id="cf_max" type="number" step="0.01" value="${esc(f.max ?? "")}" placeholder="máx."></label>
      <label class="chk"><input id="cf_sin" type="checkbox" ${f.sinProyecto ? "checked" : ""}> Sin proyecto asignado</label>
      <button class="link" id="cf_x">Quitar filtros</button>
    </div></details>`;

  const resumenTot = `<div class="ctot"><span><b>${L.miles(T.n, 0)}</b> factura${T.n === 1 ? "" : "s"}</span><span>Base <b>${eur(T.base)}</b></span><span>IVA <b>${eur(T.iva)}</b></span><span>Total <b>${eur(T.total)}</b></span></div>`;

  let cuerpo;
  if (lin) cuerpo = lineasHTML(ctx, D, vis, ord, M, th, filtrosActivos, npag, pagina);
  else if (vista === "res") cuerpo = resumenHTML(ctx, D, vis, M) ;
  else cuerpo = `${resumenTot}
  ${ed ? `<div class="card cbatch" id="cb" ${sel.size ? "" : "hidden"}><b id="cb_n">${sel.size} seleccionada${sel.size === 1 ? "" : "s"}</b>
    <input id="cb_proy" list="cl_proy" placeholder="Asignar proyecto…"><select id="cb_fam"><option value="">Asignar familia…</option>${D.fam.map(x => `<option value="${x.id}">${esc(x.nombre)}</option>`).join("")}</select>
    <select id="cb_est"><option value="">Cambiar estado…</option>${ESTADOS.map(e => `<option>${e}</option>`).join("")}</select>
    <button class="btn lime sm" id="cb_ok">Aplicar</button><button class="link" id="cb_x">Quitar selección</button></div>` : ""}
  ${ord.length ? `<div class="card ctab-w"><table class="f ctab"><thead><tr>${ed ? `<th class="cchk"><input type="checkbox" id="c_all" title="Seleccionar las de esta página"></th>` : ""}${th("fecha", "Fecha")}${th("referencia", "Referencia")}${th("proveedor", "Proveedor")}${th("proyecto", "Proyecto")}${th("familia", "Familia")}${th("descripcion", "Descripción")}${th("base", "Base", "cn")}${th("iva", "IVA", "cn")}${th("total", "Total", "cn")}${th("estado", "Estado")}</tr></thead>
    <tbody>${pagina.map(x => `<tr data-id="${x.id}" class="${x.total < 0 ? "neg" : ""}">${ed ? `<td class="cchk"><input type="checkbox" data-sel="${x.id}" ${sel.has(x.id) ? "checked" : ""}></td>` : ""}
      <td data-l="Fecha" class="nw">${fF(x.fecha) || "—"}</td><td data-l="Referencia" class="cref"><b>${esc(x.referencia)}</b>${x.tipo !== "Factura" ? ` <span class="ptag">${esc(x.tipo)}</span>` : ""}${x.inmovilizado ? ` <span class="ptag">Inmov.</span>` : ""}</td>
      <td data-l="Proveedor">${esc(M.prNom(x.proveedor_id)) || "—"}</td><td data-l="Proyecto">${x.proyecto_id ? esc(M.pNom(x.proyecto_id)) : D.rep.has(x.id) ? `<span title="${esc(D.rep.get(x.id).map(r => `${M.pNom(r.proyecto_id)}: ${eur(r.importe)}`).join("\n"))}">Repartida entre ${D.rep.get(x.id).length} proyectos</span>` : `<span class="code">Sin asignar</span>`}</td>
      <td data-l="Familia">${esc(M.faNom(x.familia_id)) || "—"}</td><td data-l="Descripción" class="cdesc">${esc(x.descripcion || "")}</td>
      <td data-l="Base" class="cn">${eur(x.base)}</td><td data-l="IVA" class="cn">${eur(x.iva)}</td><td data-l="Total" class="cn"><b>${eur(x.total)}</b></td>
      <td data-l="Estado">${pillE(x.estado)}${x.confianza === "Baja" ? ` <span class="ptag propuesta" title="Lectura con confianza baja">Revisar</span>` : ""}</td></tr>`).join("")}</tbody>
    <tfoot><tr>${ed ? "<td></td>" : ""}<td colspan="6"><b>Total ${L.miles(T.n, 0)} factura${T.n === 1 ? "" : "s"}${filtrosActivos ? " (con los filtros)" : ""}</b></td><td class="cn"><b>${eur(T.base)}</b></td><td class="cn"><b>${eur(T.iva)}</b></td><td class="cn"><b>${eur(T.total)}</b></td><td></td></tr></tfoot></table></div>
    ${npag > 1 ? `<div class="cpag"><button class="btn ghost sm" data-pag="${st.pag - 1}" ${st.pag ? "" : "disabled"}>‹ Anterior</button><span>Página ${st.pag + 1} de ${npag} · ${L.miles(ord.length, 0)} facturas</span><button class="btn ghost sm" data-pag="${st.pag + 1}" ${st.pag < npag - 1 ? "" : "disabled"}>Siguiente ›</button></div>` : ""}`
    : `<div class="card"><div class="empty">${D.fac.length ? "Ninguna factura cumple los filtros." : vista === "pend" ? "No hay facturas pendientes de revisión." : "Todavía no hay facturas."}</div></div>`}`;

  $app.innerHTML = cab + cuerpo + `<div id="c_modal"></div>`;
  engancha(ctx, D, vista, M, vis, ord, pagina);
}

// Vista por artículo: una fila por línea de factura, con los filtros de siempre y precio medio / mínimo / máximo
function lineasHTML(ctx, D, vis, ord, M, th, filtrosActivos, npag, pagina) {
  const { esc } = ctx;
  if (!(D.lin || []).length) return `<div class="card"><div class="empty">Todavía no hay líneas de detalle cargadas.<br><span class="code">Se rellenan al importar las facturas de SharePoint o a mano, en la ficha de cada factura («Líneas de detalle»).</span></div></div>`;
  const s = L.statsLineas(vis);
  const p4 = n => n === null ? "" : L.miles(n, n % 1 && String(n).split(".")[1]?.length > 2 ? 4 : 2) + " €";
  const tot = `<div class="ctot"><span><b>${L.miles(s.n, 0)}</b> línea${s.n === 1 ? "" : "s"}</span><span>Importe <b>${eur(s.importe)}</b></span>${s.pMedio !== null ? `<span>Unidades <b>${L.miles(s.unidades, s.unidades % 1 ? 2 : 0)} ${esc(s.unidad.toLowerCase())}</b></span><span>Precio medio <b>${p4(s.pMedio)}</b></span><span>Mín. <b>${p4(s.pMin)}</b> · Máx. <b>${p4(s.pMax)}</b></span>` : ""}</div>`;
  if (!ord.length) return tot + `<div class="card"><div class="empty">Ninguna línea cumple los filtros.</div></div>`;
  return `${tot}<div class="card ctab-w"><table class="f ctab clt"><thead><tr>${th("fecha", "Fecha")}${th("descripcion", "Artículo")}${th("proveedor", "Proveedor")}${th("proyecto", "Proyecto")}${th("familia", "Familia")}${th("unidades", "Unidades", "cn")}${th("precio", "Precio", "cn")}${th("total", "Importe", "cn")}${th("referencia", "Factura")}</tr></thead>
    <tbody>${pagina.map(x => `<tr data-id="${x.id}" data-fac="${x.factura_id}" class="${x.total < 0 ? "neg" : ""}"><td data-l="Fecha" class="nw">${fF(x.fecha) || "—"}</td><td data-l="Artículo" class="cart"><b>${esc(x.descripcion) || "—"}</b></td>
      <td data-l="Proveedor">${esc(M.prNom(x.proveedor_id)) || "—"}</td><td data-l="Proyecto">${x.proyecto_id ? esc(M.pNom(x.proyecto_id)) : `<span class="code">Sin asignar</span>`}</td><td data-l="Familia">${esc(M.faNom(x.familia_id)) || "—"}</td>
      <td data-l="Unidades" class="cn">${x.unidades === null ? "" : L.miles(x.unidades, x.unidades % 1 ? 2 : 0) + " " + esc((x.unidad || "").toLowerCase())}</td><td data-l="Precio" class="cn">${p4(x.precio)}</td><td data-l="Importe" class="cn"><b>${eur(x.total)}</b></td>
      <td data-l="Factura" class="cref">${esc(x.referencia)}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td colspan="7"><b>Total ${L.miles(s.n, 0)} línea${s.n === 1 ? "" : "s"}${filtrosActivos ? " (con los filtros)" : ""}</b></td><td class="cn"><b>${eur(s.importe)}</b></td><td></td></tr></tfoot></table></div>
    ${npag > 1 ? `<div class="cpag"><button class="btn ghost sm" data-pag="${st.pag - 1}" ${st.pag ? "" : "disabled"}>‹ Anterior</button><span>Página ${st.pag + 1} de ${npag} · ${L.miles(ord.length, 0)} líneas</span><button class="btn ghost sm" data-pag="${st.pag + 1}" ${st.pag < npag - 1 ? "" : "disabled"}>Siguiente ›</button></div>` : ""}`;
}

// Resumen: gasto por familia, proyecto, proveedor y mes (barras + tabla) con los filtros activos
function resumenHTML(ctx, D, vis, M) {
  const { esc } = ctx;
  const T = L.totales(vis);
  const bloque = (tit, filas, nom, max = 12) => {
    const top = filas.slice(0, max), resto = filas.slice(max), mx = Math.max(...top.map(x => Math.abs(x.total)), 1);
    return `<section class="card cres"><h3>${tit}</h3>${top.map(x => `<div class="cbar"><span class="cbar-n" title="${esc(nom(x.k))}">${esc(nom(x.k))}</span><span class="cbar-b"><i style="width:${Math.max(1, Math.abs(x.total) / mx * 100)}%"></i></span><span class="cbar-v">${eur(x.total)}<small>${x.n} fra${x.n === 1 ? "" : "s"} · ${T.total ? Math.round(x.total / T.total * 100) : 0} %</small></span></div>`).join("")}
      ${resto.length ? `<div class="code" style="margin-top:6px">+ ${resto.length} más · ${eur(r2(resto.reduce((s, x) => s + x.total, 0)))}</div>` : ""}</section>`;
  };
  const porMes = L.resumen(vis, f => (f.fecha || "").slice(0, 7) || null).sort((a, b) => String(a.k).localeCompare(String(b.k)));
  const mx = Math.max(...porMes.map(x => Math.abs(x.total)), 1);
  return `<div class="ctot"><span><b>${L.miles(T.n, 0)}</b> facturas</span><span>Base <b>${eur(T.base)}</b></span><span>IVA <b>${eur(T.iva)}</b></span><span>Total <b>${eur(T.total)}</b></span></div>
  <section class="card cres"><h3>Gasto por mes</h3>${porMes.length ? `<div class="cgmes">${porMes.map(x => `<div class="cgmes-c" title="${x.k === "—" ? "Sin fecha" : MESES[+x.k.slice(5, 7) - 1] + " " + x.k.slice(0, 4)}: ${eur(x.total)} (${x.n} facturas)"><i style="height:${Math.max(2, Math.abs(x.total) / mx * 100)}%"></i><span>${x.k === "—" ? "s/f" : MESES[+x.k.slice(5, 7) - 1].slice(0, 3) + " " + x.k.slice(2, 4)}</span></div>`).join("")}</div>` : `<div class="code">Sin datos.</div>`}</section>
  <div class="cres-g">
    ${bloque("Por familia", L.resumen(vis, f => f.familia_id), k => k === "—" ? "Sin familia" : M.faNom(k))}
    ${bloque("Por proveedor", L.resumen(vis, f => f.proveedor_id), k => k === "—" ? "Sin proveedor" : M.prNom(k))}
    ${bloque("Por proyecto", L.resumen(vis, f => f.proyecto_id), k => k === "—" ? "Sin asignar" : M.pNom(k))}
  </div>`;
}

function engancha(ctx, D, vista, M, vis, ord, pagina) {
  const { $app, sb, toast, can, S } = ctx;
  const ed = can("comprasEditar");
  const $ = id => $app.querySelector("#" + id);
  const re = () => pinta(ctx, D, vista);
  const proyDe = t => { t = (t || "").trim(); if (!t) return ""; const p = S.proyectos.find(p => `${p.codigo} · ${p.nombre}` === t || p.codigo === t); return p ? String(p.id) : null; };
  const provDe = t => { t = L.norm(t); if (!t) return ""; const p = D.prov.find(p => L.norm(p.nombre) === t || (p.alias || []).some(a => L.norm(a) === t)); return p ? String(p.id) : null; };
  // Filtros
  const lee = () => {
    const pr = proyDe($("cf_proy").value), pv = provDe($("cf_prov").value);
    st.f = { q: $("cf_q").value.trim(), desde: $("cf_desde").value, hasta: $("cf_hasta").value, anio: $("cf_anio").value, mes: $("cf_mes").value,
      proyecto: pr || "", proveedor: pv || "", familia: $("cf_fam").value, estado: $("cf_est").value, min: $("cf_min").value, max: $("cf_max").value, sinProyecto: $("cf_sin").checked };
    st.pag = 0; guarda(); re();
  };
  ["cf_desde", "cf_hasta", "cf_anio", "cf_mes", "cf_fam", "cf_est", "cf_sin", "cf_proy", "cf_prov", "cf_min", "cf_max"].forEach(id => $(id) && $(id).addEventListener("change", lee));
  let tq; $("cf_q").addEventListener("input", () => { clearTimeout(tq); tq = setTimeout(() => { lee(); const q = $("cf_q"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 350); });
  $("cf_x").onclick = () => { st.f = {}; st.pag = 0; guarda(); re(); };
  // Orden y páginas
  $app.querySelectorAll("[data-ord]").forEach(b => b.onclick = () => { const c = b.dataset.ord; st.orden = [c, st.orden[0] === c ? !st.orden[1] : ["fecha", "base", "iva", "total", "unidades", "precio"].includes(c) ? false : true]; guarda(); re(); });
  $app.querySelectorAll("[data-pag]").forEach(b => b.onclick = () => { st.pag = +b.dataset.pag; guarda(); re(); scrollTo(0, 0); });
  // Ficha
  $app.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = ev => { if (ev.target.closest(".cchk")) return; ficha(ctx, D, +(tr.dataset.fac || tr.dataset.id), re); });
  if ($("cx_new")) $("cx_new").onclick = () => ficha(ctx, D, null, re);
  // Exportar a Excel lo que se está viendo (todas las páginas, con los filtros)
  $("cx_xls").onclick = async () => {
    const XLSX = await import("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");
    if (vista === "lin") {
      const fl = ord.map(x => ({ Fecha: x.fecha ? new Date(x.fecha + "T12:00:00") : "", Artículo: x.descripcion, Unidad: x.unidad, Unidades: x.unidades ?? "", Precio: x.precio ?? "", Importe: x.total ?? "",
        Proveedor: M.prNom(x.proveedor_id), Proyecto: M.pNom(x.proyecto_id) || "Sin asignar", Familia: M.faNom(x.familia_id), Factura: x.referencia, Estado: x.estado }));
      const ws = XLSX.utils.json_to_sheet(fl, { cellDates: true, dateNF: "dd/mm/yyyy" });
      const rg = XLSX.utils.decode_range(ws["!ref"] || "A1");
      for (let r = 1; r <= rg.e.r; r++) for (const c of [4, 5]) { const a = XLSX.utils.encode_cell({ r, c }); if (ws[a] && typeof ws[a].v === "number") ws[a].z = "#,##0.00## €"; }
      ws["!cols"] = [10, 48, 8, 10, 12, 12, 28, 36, 22, 18, 12].map(w => ({ wch: w }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Artículos");
      return XLSX.writeFile(wb, `compras_articulos_doinn_${new Date().toISOString().slice(0, 10)}.xlsx`);
    }
    const filas = ord.map(x => ({ Fecha: x.fecha ? new Date(x.fecha + "T12:00:00") : "", Referencia: x.referencia, Proveedor: M.prNom(x.proveedor_id), NIF: (M.PR.get(x.proveedor_id) || {}).nif || "",
      Proyecto: M.pNom(x.proyecto_id) || "Sin asignar", Familia: M.faNom(x.familia_id), Descripción: x.descripcion || "", Base: x.base === null ? "" : Number(x.base), "% IVA": x.iva_pct === null ? "" : Number(x.iva_pct),
      IVA: x.iva === null ? "" : Number(x.iva), Total: x.total === null ? "" : Number(x.total), Tipo: x.tipo, Inmovilizado: x.inmovilizado ? "Sí" : "", Estado: x.estado, Confianza: x.confianza || "", "Código contable": x.codigo_contable || "", Observaciones: x.observaciones || "" }));
    const ws = XLSX.utils.json_to_sheet(filas, { cellDates: true, dateNF: "dd/mm/yyyy" });
    const rg = XLSX.utils.decode_range(ws["!ref"] || "A1");
    for (let r = 1; r <= rg.e.r; r++) for (const c of [7, 9, 10]) { const a = XLSX.utils.encode_cell({ r, c }); if (ws[a] && typeof ws[a].v === "number") ws[a].z = "#,##0.00 €"; }
    ws["!cols"] = [10, 18, 28, 14, 36, 22, 40, 12, 7, 12, 12, 12, 10, 14, 10, 14, 30].map(w => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Compras");
    XLSX.writeFile(wb, `compras_doinn_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };
  if (!ed || vista === "lin") return;
  // Selección y edición en lote
  const cb = $("cb");
  const pintaSel = () => { if (!cb) return; cb.hidden = !sel.size; $("cb_n").textContent = `${sel.size} seleccionada${sel.size === 1 ? "" : "s"}`; };
  $app.querySelectorAll("[data-sel]").forEach(c => c.onchange = () => { c.checked ? sel.add(+c.dataset.sel) : sel.delete(+c.dataset.sel); pintaSel(); });
  if ($("c_all")) $("c_all").onchange = e => { pagina.forEach(x => e.target.checked ? sel.add(x.id) : sel.delete(x.id)); $app.querySelectorAll("[data-sel]").forEach(c => c.checked = e.target.checked); pintaSel(); };
  if ($("cb_x")) $("cb_x").onclick = () => { sel.clear(); re(); };
  if ($("cb_ok")) $("cb_ok").onclick = async () => {
    const cambios = {};
    const pt = $("cb_proy").value.trim();
    if (pt) { const p = proyDe(pt); if (!p) return toast("Ese proyecto no existe. Elígelo de la lista."); cambios.proyecto_id = +p; }
    if ($("cb_fam").value) cambios.familia_id = +$("cb_fam").value;
    if ($("cb_est").value) cambios.estado = $("cb_est").value;
    if (!Object.keys(cambios).length) return toast("Elige qué asignar a las facturas seleccionadas.");
    const yo = (S.perfil && (S.perfil.nombre || S.perfil.email)) || null;
    const ids = [...sel];
    const { error } = await sb.from("compras_facturas").update({ ...cambios, editado_por: yo, updated_at: new Date().toISOString() }).in("id", ids);
    if (error) return toast("No se pudo aplicar: " + error.message);
    D.fac.forEach(x => { if (sel.has(x.id)) Object.assign(x, cambios); });
    toast(`${ids.length} factura${ids.length === 1 ? "" : "s"} actualizada${ids.length === 1 ? "" : "s"}`); sel.clear(); re();
  };
}

// Ficha de factura: ver y editar todos los campos, archivos y líneas
async function ficha(ctx, D, id, re) {
  const { $app, S, sb, esc, toast, can } = ctx;
  const ed = can("comprasEditar");
  const M = mapas(S, D);
  const x = id ? D.fac.find(f => f.id === id) : { tipo: "Factura", estado: "Pendiente", origen: "Manual", iva_pct: 21 };
  if (!x) return;
  const [arch, lin] = id ? await Promise.all([sb.from("compras_archivos").select("*").eq("factura_id", id), sb.from("compras_lineas").select("*").eq("factura_id", id).order("orden")]) : [{ data: [] }, { data: [] }];
  const archivos = arch.data || [], lineas = (lin.data || []).map(l => ({ ...l }));
  const box = $app.querySelector("#c_modal");
  const dis = ed ? "" : "disabled";
  const proyOpts = S.proyectos.slice().sort((a, b) => (b.evento_inicio || "").localeCompare(a.evento_inicio || "")).map(p => `<option value="${esc(p.codigo + " · " + p.nombre)}">`).join("");
  const provOpts = D.prov.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)).map(p => `<option value="${esc(p.nombre)}">`).join("");
  const num = v => v === null || v === undefined ? "" : String(v);
  const pintaLin = () => `<table class="f clin"><thead><tr><th>Descripción</th><th>Ud.</th><th class="cn">Unidades</th><th class="cn">Precio</th><th class="cn">Importe</th><th>Familia</th>${ed ? "<th></th>" : ""}</tr></thead><tbody>
    ${lineas.map((l, i) => `<tr><td><input data-li="${i}" data-k="descripcion" value="${esc(l.descripcion || "")}" ${dis}></td><td><input data-li="${i}" data-k="unidad" value="${esc(l.unidad || "")}" style="width:56px" ${dis}></td>
      <td><input data-li="${i}" data-k="unidades" type="number" step="0.001" value="${num(l.unidades)}" style="width:80px" ${dis}></td><td><input data-li="${i}" data-k="precio" type="number" step="0.0001" value="${num(l.precio)}" style="width:90px" ${dis}></td>
      <td><input data-li="${i}" data-k="importe" type="number" step="0.01" value="${num(l.importe)}" style="width:100px" ${dis}></td>
      <td><select data-li="${i}" data-k="familia_id" ${dis}><option value="">(la de la factura)</option>${D.fam.map(f => `<option value="${f.id}" ${l.familia_id === f.id ? "selected" : ""}>${esc(f.nombre)}</option>`).join("")}</select></td>${ed ? `<td><button type="button" class="link" data-ldel="${i}">✕</button></td>` : ""}</tr>`).join("")}</tbody></table>
    ${ed ? `<button type="button" class="link" id="fl_add">+ Añadir línea</button>` : ""}${lineas.length ? ` <span class="code">Suma de líneas: ${eur(r2(lineas.reduce((s, l) => s + (Number(l.importe) || 0), 0)))}</span>` : ""}`;
  box.innerHTML = `<div class="modal" id="fm"><form class="card mbox cfm frm" id="ff" novalidate>
    <div class="pj-top"><h2>${id ? esc(x.referencia) : "Nueva factura"}</h2><button type="button" class="link" id="ff_x">Cerrar ✕</button></div>
    ${x.confianza === "Baja" ? `<p class="hint neg">Leída con confianza baja: revisa los datos con el archivo original.</p>` : ""}
    <div id="ff_err"></div>
    <div class="two"><label>Referencia de la factura *<input id="ff_ref" required value="${esc(x.referencia || "")}" ${dis}></label>
      <label>Proveedor *<input id="ff_prov" list="fl_prov" value="${esc(M.prNom(x.proveedor_id))}" placeholder="Elige o escribe uno nuevo" ${dis}><datalist id="fl_prov">${provOpts}</datalist></label></div>
    <div class="three"><label>Fecha de factura<input id="ff_fecha" type="date" value="${esc(x.fecha || "")}" ${dis}></label>
      <label>Tipo<select id="ff_tipo" ${dis}>${TIPOS.map(t => `<option ${x.tipo === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Estado<select id="ff_est" ${dis}>${ESTADOS.map(e => `<option ${x.estado === e ? "selected" : ""}>${e}</option>`).join("")}</select></label></div>
    <div class="two"><label>Proyecto<input id="ff_proy" list="fl_proy" value="${esc(M.pNom(x.proyecto_id))}" placeholder="Sin asignar" ${dis}><datalist id="fl_proy">${proyOpts}</datalist></label>
      <label>Familia<select id="ff_fam" ${dis}><option value="">—</option>${D.fam.filter(f => f.activa || f.id === x.familia_id).map(f => `<option value="${f.id}" ${x.familia_id === f.id ? "selected" : ""}>${esc(f.nombre)}</option>`).join("")}</select></label></div>
    <label>Descripción (resumen de lo comprado)<input id="ff_desc" value="${esc(x.descripcion || "")}" ${dis}></label>
    <div class="four"><label>Base imponible<input id="ff_base" type="number" step="0.01" value="${num(x.base)}" ${dis}></label><label>% IVA<input id="ff_pct" type="number" step="0.01" value="${num(x.iva_pct)}" ${dis}></label>
      <label>IVA<input id="ff_iva" type="number" step="0.01" value="${num(x.iva)}" ${dis}></label><label>Total<input id="ff_tot" type="number" step="0.01" value="${num(x.total)}" ${dis}></label></div>
    <div class="two"><label class="chk"><input id="ff_inm" type="checkbox" ${x.inmovilizado ? "checked" : ""} ${dis}> Inmovilizado</label><label>Código contable<input id="ff_cc" value="${esc(x.codigo_contable || "")}" placeholder="G0…" ${dis}></label></div>
    <label>Observaciones<textarea id="ff_obs" rows="2" ${dis}>${esc(x.observaciones || "")}</textarea></label>
    <h3>Archivo original</h3>
    ${archivos.length ? archivos.map(a => `<div class="crow"><a href="${esc(a.url || "#")}" target="_blank" rel="noopener">📄 ${esc(a.ruta.split("/").pop())}</a><span class="code">${esc(a.carpeta_tipo || "")}${a.carpeta ? " · " + esc(a.carpeta) : ""}</span></div>`).join("") : `<div class="code">Sin archivo.</div>`}
    ${ed ? `<label>Enlace al archivo en SharePoint<input id="ff_url" type="url" placeholder="https://somosfirm.sharepoint.com/…"></label>` : ""}
    <details class="clin-w" ${lineas.length ? "open" : ""}><summary><b>Líneas de detalle</b> <span class="code">${lineas.length || "opcional"}</span></summary><div id="fl">${pintaLin()}</div></details>
    <p class="code">${x.origen === "SharePoint" ? "Importada de SharePoint" : "Alta manual"}${x.creado_por ? " por " + esc(x.creado_por) : ""}${x.created_at ? " el " + fF(x.created_at.slice(0, 10)) : ""}${x.editado_por ? ` · editada por ${esc(x.editado_por)}${x.updated_at ? " el " + fF(x.updated_at.slice(0, 10)) : ""}` : ""}${x.confianza ? ` · confianza ${esc(x.confianza.toLowerCase())}` : ""}</p>
    ${ed ? `<div class="row"><button class="btn lime">Guardar</button><button type="button" class="btn ghost" id="ff_c">Cancelar</button>${id ? `<button type="button" class="link" id="ff_del" style="margin-left:auto">Eliminar factura</button>` : ""}</div>` : ""}
  </form></div>`;
  const q = s => box.querySelector(s);
  const cierra = () => { box.innerHTML = ""; };
  q("#ff_x").onclick = cierra; q("#fm").onclick = e => { if (e.target.id === "fm") cierra(); };
  if (!ed) return;
  q("#ff_c").onclick = cierra;
  // Cálculo automático: base × % = IVA; base + IVA = total
  const calc = () => { const b = q("#ff_base").value, p = q("#ff_pct").value; if (b !== "" && p !== "") { const iva = r2(Number(b) * Number(p) / 100); q("#ff_iva").value = iva.toFixed(2); q("#ff_tot").value = r2(Number(b) + iva).toFixed(2); } };
  q("#ff_base").addEventListener("input", calc); q("#ff_pct").addEventListener("input", calc);
  // Líneas
  const engLin = () => {
    box.querySelectorAll("[data-li]").forEach(i => i.oninput = i.onchange = () => { const l = lineas[+i.dataset.li]; const k = i.dataset.k; l[k] = ["unidades", "precio", "importe", "familia_id"].includes(k) ? (i.value === "" ? null : Number(i.value)) : i.value;
      if ((k === "unidades" || k === "precio") && l.unidades !== null && l.precio !== null) { l.importe = r2(l.unidades * l.precio); const imp = box.querySelector(`[data-li="${i.dataset.li}"][data-k="importe"]`); if (imp) imp.value = l.importe.toFixed(2); } });
    box.querySelectorAll("[data-ldel]").forEach(b => b.onclick = () => { lineas.splice(+b.dataset.ldel, 1); q("#fl").innerHTML = pintaLin(); engLin(); });
    const a = q("#fl_add"); if (a) a.onclick = () => { lineas.push({ descripcion: "", unidad: "ud", unidades: null, precio: null, importe: null, familia_id: null }); q("#fl").innerHTML = pintaLin(); engLin(); };
  };
  engLin();
  if (q("#ff_del")) q("#ff_del").onclick = async ev => {
    const b = ev.currentTarget; if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = "¿Seguro? Pulsa otra vez para eliminar"; b.style.color = "var(--red)"; return; }
    const { error } = await sb.from("compras_facturas").delete().eq("id", id); if (error) return toast("No se pudo eliminar: " + error.message);
    D.fac = D.fac.filter(f => f.id !== id); toast("Factura eliminada"); cierra(); re();
  };
  q("#ff").onsubmit = async ev => {
    ev.preventDefault();
    const v = s => q(s).value.trim();
    const n = s => v(s) === "" ? null : Number(v(s));
    const datos = { referencia: v("#ff_ref").toUpperCase(), proveedor: v("#ff_prov"), fecha: v("#ff_fecha") || null, tipo: v("#ff_tipo"), base: n("#ff_base"), iva_pct: n("#ff_pct"), iva: n("#ff_iva"), total: n("#ff_tot") };
    const errs = L.valida(datos);
    const pt = v("#ff_proy"); let proyecto_id = null;
    if (pt) { const p = S.proyectos.find(p => `${p.codigo} · ${p.nombre}` === pt || p.codigo === pt); if (!p) errs.push("Ese proyecto no existe: elígelo de la lista o déjalo vacío."); else proyecto_id = p.id; }
    if (errs.length) { q("#ff_err").innerHTML = `<div class="card avisos">${errs.map(e => `<div>⚠ ${esc(e)}</div>`).join("")}</div>`; q("#ff_err").scrollIntoView({ block: "nearest" }); return; }
    // Proveedor: el existente (por nombre o alias) o uno nuevo
    let prov = D.prov.find(p => L.norm(p.nombre) === L.norm(datos.proveedor) || (p.alias || []).some(a => L.norm(a) === L.norm(datos.proveedor)));
    if (!prov) { const r = await sb.from("proveedores").insert({ nombre: datos.proveedor.toUpperCase() }).select("*").single(); if (r.error) return toast("No se pudo crear el proveedor: " + r.error.message); prov = r.data; D.prov.push(prov); }
    const yo = (S.perfil && (S.perfil.nombre || S.perfil.email)) || null;
    const row = { referencia: datos.referencia, proveedor_id: prov.id, fecha: datos.fecha, tipo: datos.tipo, base: datos.base, iva_pct: datos.iva_pct, iva: datos.iva, total: datos.total,
      proyecto_id, familia_id: v("#ff_fam") ? +v("#ff_fam") : null, descripcion: v("#ff_desc") || null, estado: v("#ff_est"), inmovilizado: q("#ff_inm").checked, codigo_contable: v("#ff_cc") || null, observaciones: v("#ff_obs") || null };
    const r = id ? await sb.from("compras_facturas").update({ ...row, editado_por: yo, updated_at: new Date().toISOString() }).eq("id", id).select("*").single()
      : await sb.from("compras_facturas").insert({ ...row, origen: "Manual", creado_por: yo }).select("*").single();
    if (r.error) return toast(/compras_facturas_clave|duplicate/i.test(r.error.message) ? "Ya existe una factura de ese proveedor con esa referencia e importe." : "No se pudo guardar: " + r.error.message);
    const fid = r.data.id;
    // Líneas: se reescriben completas
    if (id) await sb.from("compras_lineas").delete().eq("factura_id", fid);
    const ls = lineas.filter(l => l.descripcion || l.importe !== null).map((l, i) => ({ factura_id: fid, orden: i, descripcion: l.descripcion || null, unidad: l.unidad || null, unidades: l.unidades, precio: l.precio, importe: l.importe, familia_id: l.familia_id || null }));
    if (ls.length) { const e = await sb.from("compras_lineas").insert(ls); if (e.error) toast("Factura guardada, pero las líneas no: " + e.error.message); }
    const url = q("#ff_url") && v("#ff_url");
    if (url) await sb.from("compras_archivos").insert({ factura_id: fid, ruta: decodeURIComponent(url.replace(/^https?:\/\/[^/]+/, "")), url, carpeta_tipo: "Manual" });
    if (id) Object.assign(x, r.data); else D.fac.unshift(r.data);
    toast(id ? "Factura guardada" : "Factura añadida"); cierra(); re();
  };
}
