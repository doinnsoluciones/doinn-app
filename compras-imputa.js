// Compras › Imputación a proyectos.
// Cada carpeta de proyecto de SharePoint (…/AAAAMMDD_CLIENTE_NOMBRE/COSTES/) se asocia una vez a un proyecto de Roubo
// y la base de datos imputa sus facturas (y las que lleguen después). Si una factura está en varias carpetas, se reparte.
const V = new URL(import.meta.url).search;
const L = await import("./compras-lib.js" + V);
const { eur } = L;

const N = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
const STOP = new Set(["SOMOS", "STAND", "PARA", "CON", "DEL", "LAS", "LOS", "EVENTO", "MADRID", "IFEMA", "FERIA", "DOINN", "PROYECTO"]);
const tok = s => new Set(N(s).split(/[^A-Z0-9]+/).filter(w => w.length >= 3 && !STOP.has(w) && !/^G\d+$/.test(w) && !/^\d+$/.test(w)));
const fechaCarpeta = c => { const m = String(c).match(/^(\d{4})(\d{2})(\d{2})_/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
const nombreCarpeta = c => String(c).replace(/^\d{8}_?/, "").replace(/\s+G\d{4,6}\s*$/, "").replace(/_/g, " · ");
const ALMACEN = /MADERA|FERRETER|PINTURA|PNTURA/i;
const st = { vista: "rev" };

// Mejor proyecto de Roubo para una carpeta (mismo criterio que la asignación automática)
function sugiere(c, proyectos) {
  const m = String(c).match(/^(\d{4})(\d{2})(\d{2})_?(.*)$/); if (!m) return null;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00`), tk = tok(m[4]); let best = null;
  for (const p of proyectos) {
    const ds = [p.fecha_carga, p.fecha_montaje, p.evento_inicio, p.evento_fin].filter(Boolean).map(x => new Date(x + "T00:00:00"));
    const dd = ds.length ? Math.min(...ds.map(x => Math.abs(x - d) / 864e5)) : 999, pt = tok(`${p.nombre} ${p.cliente || ""}`), ov = [...tk].filter(w => pt.has(w)).length;
    const sc = ov * 10 - (dd <= 3 ? 0 : dd <= 10 ? 3 : dd <= 40 ? 8 : 30);
    if (sc > 0 && (!best || sc > best.sc)) best = { sc, id: p.id };
  }
  return best;
}

export async function vImputacion(ctx, D, cabecera) {
  const { $app, S, sb, esc, toast, can } = ctx;
  const ed = can("comprasEditar");
  $app.innerHTML = cabecera + `<div class="loading">Cargando carpetas…</div>`;
  let car, arc;
  try {
    const todas = async (t, cols) => { const out = []; for (let i = 0; ; i += 1000) { const { data, error } = await sb.from(t).select(cols).range(i, i + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } return out; };
    [car, arc] = await Promise.all([todas("compras_carpetas", "*"), todas("compras_archivos", "factura_id,carpeta,carpeta_tipo")]);
  } catch (e) { $app.innerHTML = cabecera + `<div class="card"><div class="empty">${esc(e.message || e)}</div></div>`; return; }
  const F = new Map(D.fac.map(f => [f.id, f])), P = new Map(S.proyectos.map(p => [p.id, p]));
  const pNom = id => { const p = P.get(id); return p ? `${p.codigo} · ${p.nombre}` : ""; };
  // Facturas por carpeta y bolsas de gasto
  const porCarpeta = new Map(), mes = { alm: new Set(), gen: new Set() };
  for (const a of arc) {
    if (a.carpeta_tipo === "Proyecto") { if (!porCarpeta.has(a.carpeta)) porCarpeta.set(a.carpeta, new Set()); porCarpeta.get(a.carpeta).add(a.factura_id); }
    else (ALMACEN.test(a.carpeta || "") ? mes.alm : mes.gen).add(a.factura_id);
  }
  const suma = ids => [...ids].reduce((s, id) => s + (Number((F.get(id) || {}).base) || 0), 0);
  const rep = D.rep || new Map();
  const imputadas = D.fac.filter(f => f.proyecto_id || rep.has(f.id));
  const kpi = (t, n, imp, cls = "") => `<div class="imp-k ${cls}"><small>${t}</small><b>${eur(imp)}</b><span>${L.miles(n, 0)} factura${n === 1 ? "" : "s"}</span></div>`;
  const C = car.map(c => ({ ...c, ids: porCarpeta.get(c.carpeta) || new Set() })).map(c => ({ ...c, n: c.ids.size, base: suma(c.ids), nRep: [...c.ids].filter(id => rep.has(id)).length }));
  const cuenta = e => C.filter(c => e.includes(c.estado));
  const REV = ["Pendiente", "Sugerida"];
  const pinta = () => {
    const lista = (st.vista === "rev" ? cuenta(REV) : st.vista === "imp" ? cuenta(["Imputada"]) : st.vista === "his" ? cuenta(["Histórico", "Sin proyecto"]) : C)
      .sort((a, b) => String(b.carpeta).localeCompare(String(a.carpeta)));
    const proyOpts = S.proyectos.slice().sort((a, b) => (b.evento_inicio || "").localeCompare(a.evento_inicio || "")).map(p => `<option value="${esc(p.codigo + " · " + p.nombre)}">`).join("");
    const fila = c => {
      const sug = c.estado === "Sugerida" && c.sugerido_id ? pNom(c.sugerido_id) : "", asig = c.proyecto_id ? pNom(c.proyecto_id) : "";
      const pill = { Imputada: "ok", Sugerida: "warn", Pendiente: "bad", "Histórico": "", "Sin proyecto": "" }[c.estado] ?? "";
      return `<tr data-c="${esc(c.carpeta)}"><td data-l="Fecha" class="nw mono">${fechaCarpeta(c.carpeta)}</td>
        <td data-l="Carpeta" class="cdesc imp-cn" title="${esc(c.ruta || c.carpeta)}"><b>${esc(nombreCarpeta(c.carpeta))}</b>${c.nRep ? ` <span class="ptag" title="Facturas guardadas también en otras carpetas de proyecto: se reparten a partes iguales">${c.nRep} repartida${c.nRep > 1 ? "s" : ""}</span>` : ""}</td>
        <td data-l="Facturas" class="cn">${c.n}</td><td data-l="Base" class="cn">${eur(c.base)}</td>
        <td data-l="Proyecto de Roubo">${ed && c.estado !== "Imputada" ? `<input class="imp-in" list="imp_pl" placeholder="${sug ? "Sugerido: " + esc(sug) : "Buscar proyecto…"}" value="${esc(sug)}">` : asig ? esc(asig) : `<span class="code">${c.estado === "Histórico" ? "Anterior a Roubo" : "—"}</span>`}</td>
        <td data-l="Estado"><span class="pill ${pill}">${esc(c.estado)}</span></td>
        ${ed ? `<td class="nw">${c.estado === "Imputada" ? `<button class="link" data-a="quitar">Cambiar</button>` : `<button class="btn sm lime" data-a="imputar">Imputar</button> ${c.estado === "Histórico" || c.estado === "Sin proyecto" ? "" : `<button class="link" data-a="sin">Sin proyecto</button>`}`}</td>` : ""}</tr>`;
    };
    document.getElementById("imp_body").innerHTML = `
      <div class="seg imp-seg">${[["rev", `Por revisar · ${cuenta(REV).length}`], ["imp", `Imputadas · ${cuenta(["Imputada"]).length}`], ["his", `Históricas · ${cuenta(["Histórico", "Sin proyecto"]).length}`], ["all", `Todas · ${C.length}`]].map(([k, t]) => `<button class="${st.vista === k ? "on" : ""}" data-v="${k}">${t}</button>`).join("")}</div>
      ${lista.length ? `<div class="card ctab-w"><table class="f ctab"><thead><tr><th>Fecha</th><th>Carpeta de SharePoint</th><th class="cn">Facturas</th><th class="cn">Base</th><th>Proyecto de Roubo</th><th>Estado</th>${ed ? "<th></th>" : ""}</tr></thead>
        <tbody>${lista.map(fila).join("")}</tbody></table><datalist id="imp_pl">${proyOpts}</datalist></div>` : `<div class="card"><div class="empty">${st.vista === "rev" ? "No hay carpetas pendientes de imputar. 👌" : "No hay carpetas en esta vista."}</div></div>`}`;
    document.querySelectorAll("#imp_body [data-v]").forEach(b => b.onclick = () => { st.vista = b.dataset.v; pinta(); });
    document.querySelectorAll("#imp_body [data-a]").forEach(b => b.onclick = async () => {
      const tr = b.closest("tr"), c = C.find(x => x.carpeta === tr.dataset.c), a = b.dataset.a, yo = (S.perfil && S.perfil.nombre) || S.user.email;
      let cambio;
      if (a === "imputar") {
        const v = tr.querySelector(".imp-in")?.value.trim(); const p = S.proyectos.find(x => `${x.codigo} · ${x.nombre}` === v);
        if (!p) return toast("Elige un proyecto de la lista");
        cambio = { estado: "Imputada", proyecto_id: p.id, sugerido_id: null };
      } else if (a === "sin") cambio = { estado: "Sin proyecto", proyecto_id: null, sugerido_id: null };
      else cambio = { estado: "Pendiente", proyecto_id: null };
      b.disabled = true;
      const { error } = await sb.from("compras_carpetas").update({ ...cambio, updated_at: new Date().toISOString(), updated_por: yo }).eq("carpeta", c.carpeta);
      if (error) { b.disabled = false; return toast("No se pudo guardar: " + error.message); }
      toast(a === "imputar" ? `${c.n} factura${c.n === 1 ? "" : "s"} imputada${c.n === 1 ? "" : "s"} a ${pNom(cambio.proyecto_id)}` : "Guardado");
      ctx.recarga();
    });
  };
  // Sugerencias para carpetas nuevas sin revisar (se calculan aquí; no se guardan hasta imputar)
  for (const c of C) if (c.estado === "Pendiente" && !c.sugerido_id) { const s = sugiere(c.carpeta, S.proyectos); if (s && s.sc >= 10) { c.estado = "Sugerida"; c.sugerido_id = s.id; } }
  const almIds = new Set([...mes.alm].filter(id => !F.get(id)?.proyecto_id)), genIds = new Set([...mes.gen].filter(id => !F.get(id)?.proyecto_id));
  const histIds = new Set(cuenta(["Histórico", "Sin proyecto"]).flatMap(c => [...c.ids]));
  const pendIds = new Set(cuenta(REV).flatMap(c => [...c.ids]));
  $app.innerHTML = cabecera + `
    <p class="hint">Cada carpeta de proyecto de SharePoint se asocia una vez a su proyecto de Roubo; sus facturas, y las que lleguen después a esa carpeta, se imputan solas. Si una misma factura está en varias carpetas de proyecto, se reparte a partes iguales.</p>
    <div class="imp-ks">${kpi("Imputado a proyectos", imputadas.length, imputadas.reduce((s, f) => s + (Number(f.base) || 0), 0), "ok")}${kpi("Por imputar", pendIds.size, suma(pendIds), pendIds.size ? "warn" : "")}${kpi("Proyectos anteriores a Roubo", histIds.size, suma(histIds))}${kpi("Almacén (madera, ferretería, pintura)", almIds.size, suma(almIds))}${kpi("Gastos generales y estructura", genIds.size, suma(genIds))}</div>
    <div id="imp_body"></div>`;
  pinta();
}
