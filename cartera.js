// Cartera comercial (sustituye a la pestaña «2026» del Excel). Solo Fronts y dirección (permiso «ve_cartera»).
// Los importes viven en «proyectos_comercial», protegida en la base de datos: OT y taller no la pueden leer.
const V = new URL(import.meta.url).search;
const { COL_COM } = await import("./estados.js" + V);
const { COMERCIAL, reparte, actuales, iguales, lineas, delicado } = await import("./cartera-lib.js" + V);

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const ESTADOS = ["Pendiente", "Confirmado", "Cancelado"];
const FILTROS = [["Confirmado", ["Confirmado"]], ["Pendiente", ["Pendiente"]], ["Cancelado", ["Cancelado"]]];
// importes siempre en formato español: 1.234.567,89 (punto de miles, coma decimal, dos decimales)
const num = n => { if (n == null || n === "" || isNaN(n)) return ""; const [e, d] = Math.abs(Number(n)).toFixed(2).split("."); return (Number(n) < 0 ? "-" : "") + e.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + d; };
const eur = n => { const t = num(n); return t ? t + " €" : ""; };
// lee lo que escriba el usuario: «1.234,5», «1234,50», «1234.5» o «1.234»
const leeNum = t => { t = String(t).replace(/[€\s]/g, ""); if (!t) return null; if (t.includes(",")) t = t.replace(/\./g, "").replace(",", "."); else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, ""); const n = Number(t); return isFinite(n) ? Math.round(n * 100) / 100 : NaN; };
// importe corto para la tira de meses: 1,2 M€ · 345 k€ · 900 €
const eurK = n => { n = Number(n) || 0; const a = Math.abs(n); return a >= 1e6 ? (n / 1e6).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " M€" : a >= 1e3 ? Math.round(n / 1e3).toLocaleString("es-ES") + " k€" : Math.round(n) + " €"; };
const pct = n => n == null || !isFinite(n) ? "" : Math.round(n * 100) + " %";
const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };

const ICO_HIST = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;
// valor de un campo tal como se lee en pantalla
const verValor = (campo, x) => x == null || x === "" ? "vacío" : COMERCIAL.includes(campo) ? eur(x) : campo.startsWith("evento_") ? new Date(x + "T00:00").toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" }) : String(x);

// Pregunta con botones propios; devuelve true solo si se pulsa el botón de aceptar
function confirma(esc, titulo, texto, si) {
  return new Promise(ok => {
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div class="card mbox" role="alertdialog" aria-modal="true" aria-label="${esc(titulo)}"><h2 style="margin:0 0 8px">${esc(titulo)}</h2><p style="margin:0 0 16px">${esc(texto)}</p>
      <div class="row" style="gap:8px;justify-content:flex-end"><button class="btn ghost" data-r="">No, dejarlo como estaba</button><button class="btn lime" data-r="1">${esc(si)}</button></div></div>`;
    const fin = v => { removeEventListener("keydown", tecla); m.remove(); ok(v); };
    const tecla = e => { if (e.key === "Escape") fin(false); };
    addEventListener("keydown", tecla);
    m.onclick = e => { if (e.target === m) fin(false); };
    m.querySelectorAll("[data-r]").forEach(b => b.onclick = () => fin(!!b.dataset.r));
    document.body.appendChild(m); m.querySelector("[data-r='']").focus();
  });
}

export async function vCartera(ctx) {
  const { $app, S, sb, esc, toast } = ctx;
  $app.innerHTML = `<div class="loading">Cargando cartera…</div>`;
  const { data: com, error } = await sb.from("proyectos_comercial").select("*");
  if (error) { $app.innerHTML = `<div class="empty">No se pudo leer la cartera: ${esc(error.message)}</div>`; return; }
  const C = new Map(com.map(c => [c.proyecto_id, c]));
  // sincronización con el Excel: último registro y si ya está activa (hubo una sincronización real correcta)
  const { data: logs } = await sb.from("sync_log").select("*").order("inicio", { ascending: false }).limit(20);
  const L = logs || [];
  const ultReal = L.find(l => l.modo !== "prueba" && l.ok);
  const vivo = !!ultReal;
  const esSuper = S.perfil.rol === "superadmin";
  // Fronts, Administración y superadmin pueden editar todos los campos aunque la sincronización con el Excel esté activa
  const editaTodo = esSuper || (ctx.can && ctx.can("carteraEditar"));
  const ult = L.find(l => l.fin) || null;
  const fronts = S.operarios.filter(o => o.grupo === "Fronts" && o.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const PAL = ["#2E7CF6", "#E8833A", "#8B5CF6", "#16A085", "#D9467A", "#C9A227", "#0EA5C6", "#7C9A2E"];
  const colF = new Map(fronts.slice().sort((a, b) => a.id - b.id).map((f, i) => [f.id, PAL[i % PAL.length]]));
  const cF = p => colF.get(p.front_id) || "#A0A8B0";
  const corto = f => { const [n, a] = f.nombre.split(" "); return fronts.filter(x => x.nombre.split(" ")[0] === n).length > 1 && a ? `${n} ${a[0]}.` : n; };
  const yo = S.perfil.operario_id && fronts.find(f => f.id === S.perfil.operario_id);
  S.cart = S.cart || { anio: String(new Date().getFullYear()), front: "", est: ["Confirmado", "Pendiente"], q: "", cli: "", meses: [], desde: "", hasta: "", ord: "fecha", dir: 1, pleg: ls.get("doinn_cart_pleg", []) };
  const st = S.cart;
  if (st.solo == null) st.solo = ls.get("doinn_cart_solo", false); // parte superior plegada: solo se ve el listado
  if (st.verFront == null) st.verFront = ls.get("doinn_cart_vfront", false);
  const anios = [...new Set(S.proyectos.filter(p => C.has(p.id) && p.evento_inicio).map(p => p.evento_inicio.slice(0, 4)))].sort();
  const hoy = new Date().toISOString().slice(0, 10);
  const v = p => { const c = C.get(p.id); return c && c.venta != null ? Number(c.venta) : null; };
  const k = p => { const c = C.get(p.id); return c && c.coste_est != null ? Number(c.coste_est) : null; };
  const suma = (arr, f) => arr.reduce((s, p) => s + (f(p) || 0), 0);
  const sumaK = arr => arr.some(p => k(p) != null) ? eur(suma(arr, k)) : "";
  const ORD = { fecha: p => p.evento_inicio || "9999", nombre: p => p.nombre || "", cliente: p => p.cliente || "", front: p => p.front_nombre || "", estado: p => ESTADOS.indexOf(p.estado_com), venta: p => v(p) ?? -1, coste: p => k(p) ?? -1, margen: p => v(p) != null && k(p) != null ? v(p) - k(p) : -1e12, pct: p => v(p) && k(p) != null ? (v(p) - k(p)) / v(p) : -1e12 };

  const cuando = t => { if (!t) return ""; const d = new Date(t), h = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }); const dd = d.toDateString() === new Date().toDateString() ? "hoy" : d.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" }); return `${dd} ${h}`; };
  const graphOk = L.some(l => l.ok && !String(l.quien || "").endsWith("(archivo)")); // ya hay conexión directa con SharePoint
  const barraSync = () => {
    const r = ult && ult.resumen || {};
    const est = !ult ? `<b>Excel:</b> sin sincronizar todavía`
      : !ult.ok ? `<b class="neg">Excel: la última sincronización falló</b> (${cuando(ult.inicio)})`
      : `<b>Excel</b> · ${ult.modo === "prueba" ? "prueba" : "actualizado"} ${cuando(ult.fin)}${ult.modo === "auto" ? "" : String(ult.quien || "").endsWith("(archivo)") ? " (archivo)" : " (manual)"} · ${r.nuevas || 0} nuevos · ${r.cambios || 0} cambios${(ult.avisos || []).length ? ` · <b class="warn">${ult.avisos.length} aviso${ult.avisos.length > 1 ? "s" : ""}</b>` : ""}`;
    return `<div class="csync">${est}${ult ? ` <button class="link" id="csdet">Ver detalle</button>` : ""}
      <button class="btn sm lime" id="csxl" title="Elige el archivo «Planificación proyectos 2026.xlsx» de tu carpeta de SharePoint">📄 Cargar Excel</button><input type="file" id="csfile" accept=".xlsx,.xlsm" hidden>
      ${graphOk ? `<button class="btn sm ghost" id="csnow" title="Lee ahora el Excel de SharePoint y actualiza la app">⟳ Sincronizar ahora</button>` : S.perfil.rol === "superadmin" ? `<button class="link" id="csnow" title="Comprueba la conexión directa con SharePoint (necesita los permisos de IT). No cambia nada.">Probar SharePoint</button>` : ""}
      ${!vivo && graphOk && ult && ult.modo === "prueba" && S.perfil.rol === "superadmin" ? `<button class="btn sm lime" id="csact">Activar sincronización</button>` : ""}</div>`;
  };
  const detalleSync = (l = ult, aplicar = null) => {
    if (!l) return;
    const m = document.createElement("div"); m.className = "modal";
    const lista = (t, arr, f) => arr && arr.length ? `<h3>${t} (${arr.length})</h3><ul class="slist">${arr.slice(0, 300).map(f).join("")}</ul>` : "";
    const camp = c => Object.entries({ ...(c.proyecto || {}), ...(c.comercial || {}) }).map(([k, v]) => `${({ evento_inicio: "fecha", evento_fin: "fin", estado_com: "estado", coste_est: "coste", front_id: "", front_nombre: "Front" })[k] ?? k}${k === "front_id" ? "" : ": " + esc(k === "venta" || k === "coste_est" ? eur(v) || "—" : v ?? "—")}`).filter(x => x).join(" · ");
    const prueba = l.modo === "prueba";
    m.innerHTML = `<div class="card mbox"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${aplicar ? "Revisa antes de aplicar" : "Actualización desde el Excel"}</h2><button class="link" id="sx">${aplicar ? "Cancelar" : "Cerrar"}</button></div>
      <p class="hint">${aplicar ? "Esto es lo que cambiaría en la app. Todavía no se ha tocado nada." : (prueba ? "Prueba (no se cambió nada)" : (l.modo === "auto" ? "Sincronización programada" : "Actualización de " + esc(l.quien || ""))) + " · " + cuando(l.inicio)}${l.excel ? ` · <a href="${esc(l.excel)}" target="_blank" rel="noopener">Abrir el Excel</a>` : ""}</p>
      ${l.error ? `<p class="neg">${esc(l.error)}</p>` : ""}
      ${lista("Avisos", l.avisos, a => `<li class="warn">${esc(a.texto)}</li>`)}
      ${lista(prueba ? "Proyectos que se crearían" : "Proyectos nuevos", l.nuevos, n => `<li><b>${esc(n.codigo)}</b> ${esc(n.nombre)} · ${esc(n.fecha || "")} · ${esc(n.estado_com || "")}</li>`)}
      ${lista(prueba ? "Cambios que se harían" : "Cambios", l.cambios, c => `<li><b>${esc(c.codigo)}</b> ${esc(c.nombre || "")} — ${camp(c)}</li>`)}
      ${!l.error && !(l.avisos || []).length && !(l.nuevos || []).length && !(l.cambios || []).length ? `<p>Todo coincide: no hay cambios.</p>` : ""}
      <p class="hint">${(l.resumen || {}).filas ?? 0} filas leídas · ${(l.resumen || {}).sinCambios ?? 0} sin cambios${(l.resumen || {}).codigosEscritos ? ` · ${l.resumen.codigosEscritos} códigos escritos en el Excel` : ""}</p>
      ${aplicar && !l.error ? `${!vivo ? `<p class="hint"><b>Primera vez:</b> a partir de ahora el Excel manda. Fecha, cliente, Front, estado, venta y coste se editan solo en el Excel y en Cartera quedan de solo lectura.</p>` : ""}<button class="btn lime wide" id="sap">Aplicar ${((l.nuevos || []).length + (l.cambios || []).length) || ""} cambios</button>` : ""}</div>`;
    document.body.appendChild(m);
    m.querySelector("#sx").onclick = () => m.remove(); m.onclick = e => { if (e.target === m) m.remove(); };
    if (aplicar && m.querySelector("#sap")) m.querySelector("#sap").onclick = async () => { const b = m.querySelector("#sap"); b.disabled = true; b.textContent = "Aplicando…"; await aplicar(); m.remove(); };
  };
  const llama = async body => {
    const { data, error } = await sb.functions.invoke("sync-excel", { body });
    if (error) { let t = error.message; try { const j = await error.context.json(); t = j.error || t; } catch { } return { ok: false, error: t }; }
    return data || { ok: false, error: "sin respuesta" };
  };
  const recarga = async () => { const { data: ps } = await sb.from("proyectos").select("*"); if (ps) S.proyectos = ps; vCartera(ctx); };
  const lanza = async modo => {
    const b = document.getElementById("csnow"); if (b) { b.disabled = true; b.textContent = "Leyendo el Excel…"; }
    const data = await llama({ modo });
    if (!data.ok) toast("La sincronización falló: " + data.error); else toast(modo === "prueba" ? "Prueba hecha: revisa el detalle" : `Sincronizado: ${data.resumen.nuevas} nuevos, ${data.resumen.cambios} cambios`);
    S.cartAbreDetalle = true; modo !== "prueba" && data.ok ? recarga() : vCartera(ctx);
  };
  // Puente sin permisos de IT: el usuario elige el .xlsx y la app lo lee en el navegador
  const cargaArchivo = async file => {
    const b = document.getElementById("csxl"); if (b) { b.disabled = true; b.textContent = "Leyendo…"; }
    const fin = () => { if (b) { b.disabled = false; b.textContent = "📄 Cargar Excel"; } };
    try {
      const XLSX = await import("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const nom = wb.SheetNames.find(n => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() === "planificacion");
      if (!nom) { fin(); return toast("El archivo no tiene la pestaña «Planificación». ¿Es el Excel de planificación de proyectos?"); }
      const ws = wb.Sheets[nom]; const rg = XLSX.utils.decode_range(ws["!ref"] || "A1"); rg.s = { r: 0, c: 0 };
      let valores = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "", blankrows: true, range: rg });
      while (valores.length > 1 && valores[valores.length - 1].every(x => x === "" || x == null)) valores.pop();
      const pre = await llama({ modo: "prueba", valores });
      fin();
      if (!pre.ok) return toast("No se pudo leer: " + pre.error);
      detalleSync({ ...pre, modo: "prueba", inicio: new Date().toISOString() }, async () => {
        const r = await llama({ modo: "manual", valores });
        if (!r.ok) return toast("No se pudo aplicar: " + r.error);
        toast(`Cartera actualizada desde el Excel: ${r.resumen.nuevas} nuevos, ${r.resumen.cambios} cambios`);
        await recarga();
      });
    } catch (e) { fin(); toast("No se pudo leer el archivo: " + (e.message || e)); }
  };
  const pinta = () => {
    if (st.anio !== "todos" && !anios.includes(st.anio)) { anios.push(st.anio); anios.sort(); }
    const scroll = document.querySelector(".cart-wrap")?.scrollTop || 0;
    // base: año + Front + texto + cliente (sin mes ni fechas ni estado) → alimenta la tira mensual
    const base = S.proyectos.filter(p => !p.archivado)
      .filter(p => st.anio === "todos" || (p.evento_inicio || "").startsWith(st.anio) || (!p.evento_inicio && st.anio === String(new Date().getFullYear())))
      .filter(p => !st.front || (st.front === "otros" ? !p.front_id : String(p.front_id) === st.front))
      .filter(p => !st.cli || (p.cliente || "") === st.cli)
      .filter(p => !st.q || [p.nombre, p.cliente, p.codigo, p.front_nombre].some(x => (x || "").toLowerCase().includes(st.q.toLowerCase())));
    // filas: además mes(es) y rango de días
    const filas = base.filter(p => !st.meses.length || (p.evento_inicio && st.meses.includes(p.evento_inicio.slice(5, 7))))
      .filter(p => !st.desde || (p.evento_inicio && p.evento_inicio >= st.desde))
      .filter(p => !st.hasta || (p.evento_inicio && p.evento_inicio <= st.hasta));
    const conf = filas.filter(p => p.estado_com === "Confirmado"), pend = filas.filter(p => p.estado_com === "Pendiente"), canc = filas.filter(p => p.estado_com === "Cancelado");
    const real = conf.filter(p => p.evento_inicio && p.evento_inicio <= hoy);
    const conCoste = conf.filter(p => k(p) != null && v(p));
    const margen = conCoste.length ? (suma(conCoste, v) - suma(conCoste, k)) / suma(conCoste, v) : null;
    const decididos = conf.length + canc.length;
    // Venta por Front (solo superadmin): confirmado y pendiente de cada Front con los filtros actuales
    const porFront = S.perfil.rol !== "superadmin" ? "" : (() => {
      const g = new Map();
      for (const p of [...conf, ...pend]) { const key = p.front_id || 0; if (!g.has(key)) g.set(key, { c: 0, pe: 0, n: 0 }); const x = g.get(key); x[p.estado_com === "Confirmado" ? "c" : "pe"] += v(p) || 0; x.n++; }
      const filasF = [...g.entries()].map(([id, x]) => ({ id, ...x, f: fronts.find(f => f.id === id) })).sort((a, b) => b.c - a.c || b.pe - a.pe);
      if (!filasF.length) return "";
      const max = Math.max(...filasF.map(x => x.c + x.pe), 1);
      return `<div class="card vfront"><div class="pj-top"><h2>Venta por Front</h2></div>
        <div class="vfr vfh"><span></span><span></span><span class="vfv"><span>Confirmado</span><i></i><span>Pendiente</span></span></div>
        ${filasF.map(x => `<div class="vfr"><span class="vfn"><i style="background:${x.f ? colF.get(x.f.id) : "#A0A8B0"}"></i>${esc(x.f ? corto(x.f) : "Externos y antiguos")}</span>
          <div class="vfb"><i class="c" style="width:${(x.c / max * 100).toFixed(1)}%"></i><i class="p" style="width:${(x.pe / max * 100).toFixed(1)}%"></i></div>
          <span class="vfv"><b>${eur(x.c)}</b><i>·</i><span>${eur(x.pe)}</span></span></div>`).join("")}</div>`;
    })();
    const extras = [porFront].filter(Boolean);
    const estSel = FILTROS.filter(f => st.est.includes(f[0])).flatMap(f => f[1]);
    const of = ORD[st.ord] || ORD.fecha;
    const vis = filas.filter(p => estSel.includes(p.estado_com)).sort((a, b) => { const x = of(a), y = of(b); return (x < y ? -1 : x > y ? 1 : (a.evento_inicio || "").localeCompare(b.evento_inicio || "")) * st.dir; });
    const grupos = []; vis.forEach(p => { const m = p.evento_inicio ? p.evento_inicio.slice(0, 7) : "sin"; let g = grupos.find(x => x.m === m); if (!g) grupos.push(g = { m, ps: [] }); g.ps.push(p); });
    grupos.sort((a, b) => a.m.localeCompare(b.m) * (st.ord === "fecha" ? st.dir : 1));
    const rot = m => m === "sin" ? "Sin fecha" : `${MESES[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
    // Un solo criterio para todos los importes: los estados marcados (por defecto Confirmado + Pendiente); lo cancelado no suma
    const EST_SUMA = st.est.filter(e => e !== "Cancelado"), suma_ = p => EST_SUMA.includes(p.estado_com);
    const txtSuma = EST_SUMA.length === 2 ? "confirmada + pendiente" : EST_SUMA.length ? EST_SUMA[0].toLowerCase() : "";
    // tira mes a mes (solo con un año concreto)
    const mesHoy = hoy.slice(0, 7);
    const tira = st.anio === "todos" ? "" : `<div class="cmes">${MESES.map((n, i) => {
      const mm = String(i + 1).padStart(2, "0"), clave = `${st.anio}-${mm}`;
      const ps = base.filter(p => (p.evento_inicio || "").startsWith(clave) && p.estado_com === "Confirmado");
      const re = ps.filter(p => p.evento_inicio <= hoy).length, prev = ps.length - re;
      const psSuma = base.filter(p => (p.evento_inicio || "").startsWith(clave) && suma_(p)), imp = suma(psSuma, v);
      // Meses futuros: resumen de confirmados y pendientes
      const nPend = base.filter(p => (p.evento_inicio || "").startsWith(clave) && p.estado_com === "Pendiente").length;
      const resumen = clave > mesHoy
        ? (ps.length || nPend ? `<small>Confirmados: <b class="cn">${ps.length}</b></small><small>Pendientes: <b class="cn">${nPend}</b></small>` : `<small>sin eventos</small>`)
        : `<small>${re ? `${re} realizado${re > 1 ? "s" : ""}` : ""}${re && prev ? " · " : ""}${prev ? `${prev} previsto${prev > 1 ? "s" : ""}` : ""}${!ps.length ? "sin eventos" : ""}</small>`;
      return `<button class="cm ${st.meses.includes(mm) ? "on" : ""} ${clave === mesHoy ? "hoy" : ""} ${clave > mesHoy ? "fut" : ""}" data-mes="${mm}" title="Filtrar ${n}">
        <span>${n.slice(0, 3)}</span><b title="${psSuma.length ? eur(imp) + " · venta " + txtSuma : ""}">${psSuma.length ? eurK(imp) : "—"}</b>${resumen}</button>`;
    }).join("")}</div>`;
    const selFront = p => `<select data-f="front" data-id="${p.id}" class="cfr" style="--c:${cF(p)}"><option value="">${p.front_id ? "—" : esc(p.front_nombre || "—")}</option>${fronts.map(f => `<option value="${f.id}" ${p.front_id === f.id ? "selected" : ""}>${esc(f.nombre)}</option>`).join("")}</select>`;
    // Por defecto la tabla es de solo lectura; «✎ Editar» activa los campos (salvo en modo Excel vivo)
    const editable = !!st.editar && (!vivo || editaTodo);
    const fdc = d => d ? new Date(d + "T00:00").toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
    const fila = p => {
      const vv = v(p), kk = k(p), mg = vv != null && kk != null ? vv - kk : null;
      if (!editable) {
        const fr = fronts.find(f => f.id === p.front_id);
        return `<tr class="cro ${p.estado_com === "Cancelado" ? "canc" : ""}" style="--fc:${cF(p)}">
        <td>${fdc(p.evento_inicio)}</td>
        <td class="cn"><a href="#/p/${p.id}">${esc(p.nombre || p.codigo)}</a><small class="code">${esc(p.codigo)}</small><button class="chb" data-hist="${p.id}" type="button" title="Historial de cambios" aria-label="Historial de cambios de ${esc(p.nombre || p.codigo)}">${ICO_HIST}</button></td>
        <td>${esc(p.cliente || "—")}</td>
        <td><span class="cfr-ro"><i style="background:${cF(p)}"></i>${esc(fr ? fr.nombre : p.front_nombre || "—")}</span></td>
        <td><span class="pill" style="background:${COL_COM[p.estado_com] || "#ccc"}26;color:var(--ink)">${esc(p.estado_com || "—")}</span></td>
        <td class="nr">${eur(vv) || "—"}</td><td class="nr">${eur(kk) || "—"}</td>
        <td class="nr">${eur(mg)}</td><td class="nr">${vv && mg != null ? pct(mg / vv) : ""}</td></tr>`;
      }
      return `<tr class="${p.estado_com === "Cancelado" ? "canc" : ""}" style="--fc:${cF(p)}">
        <td><input type="date" data-f="fecha" data-id="${p.id}" value="${p.evento_inicio || ""}"></td>
        <td class="cn"><input data-f="nombre" data-id="${p.id}" value="${esc(p.nombre || "")}" aria-label="Nombre del proyecto"><small class="code"><a href="#/p/${p.id}">${esc(p.codigo)}</a></small><button class="chb" data-hist="${p.id}" type="button" title="Historial de cambios" aria-label="Historial de cambios de ${esc(p.nombre || p.codigo)}">${ICO_HIST}</button></td>
        <td><input data-f="cliente" data-id="${p.id}" value="${esc(p.cliente || "")}"></td>
        <td>${selFront(p)}</td>
        <td><select data-f="estado" data-id="${p.id}" class="cest" style="--c:${COL_COM[p.estado_com] || "#ccc"}">${ESTADOS.map(e => `<option ${e === p.estado_com ? "selected" : ""}>${e}</option>`).join("")}</select></td>
        <td class="nr"><input inputmode="decimal" data-f="venta" data-id="${p.id}" value="${num(vv)}" placeholder="—"><span class="eu">€</span></td>
        <td class="nr"><input inputmode="decimal" data-f="coste" data-id="${p.id}" value="${num(kk)}" placeholder="—"><span class="eu">€</span></td>
        <td class="nr">${eur(mg)}</td><td class="nr">${vv && mg != null ? pct(mg / vv) : ""}</td></tr>`;
    };
    const th = (c, t, cls = "") => `<th class="so ${cls} ${st.ord === c ? "act" : ""}" data-ord="${c}">${t}<i>${st.ord === c ? (st.dir > 0 ? "▲" : "▼") : ""}</i></th>`;
    const clientes = [...new Set(S.proyectos.filter(p => C.has(p.id) && p.cliente).map(p => p.cliente))].sort();
    const anioHoy = String(new Date().getFullYear());
    const hayFil = st.meses.length || st.desde || st.hasta || st.q || st.cli || st.front || st.anio !== anioHoy || st.est.join() !== "Confirmado,Pendiente";
    const todosPleg = grupos.length && grupos.every(g => st.pleg.includes(g.m));
    const grupo = g => {
      const cerr = st.pleg.includes(g.m), cf = g.ps.filter(p => p.estado_com === "Confirmado"), pe = g.ps.filter(p => p.estado_com === "Pendiente"), sm = g.ps.filter(suma_);
      return `<tr class="mes" data-g="${g.m}"><td colspan="5"><span class="tg">${cerr ? "▸" : "▾"}</span> ${rot(g.m)} <small class="code">${g.ps.length} proyecto${g.ps.length > 1 ? "s" : ""}${EST_SUMA.length === 2 && cf.length && pe.length ? ` · confirmado ${eur(suma(cf, v))} · pendiente ${eur(suma(pe, v))}` : ""}</small></td><td class="nr">${eur(suma(sm, v))}</td><td class="nr">${sumaK(g.ps)}</td><td colspan="2"></td></tr>${cerr ? "" : g.ps.map(fila).join("")}`;
    };
    // Con la parte superior plegada, lo que no debe quedar oculto: filtros puestos y edición abierta
    const dia = d => new Date(d + "T00:00").toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "2-digit" });
    const frontSel = st.front === "otros" ? "Externos y antiguos" : (fronts.find(f => String(f.id) === st.front) || {}).nombre;
    const filtrosTxt = !hayFil ? "" : [st.anio === "todos" ? "todos los años" : st.anio !== anioHoy ? st.anio : "", st.meses.map(m => MESES[+m - 1].slice(0, 3)).join(", "), st.desde && "desde " + dia(st.desde), st.hasta && "hasta " + dia(st.hasta), frontSel, st.cli, st.q && `«${st.q}»`, st.est.join() !== "Confirmado,Pendiente" && (st.est.join(" + ") || "ningún estado")].filter(Boolean).join(" · ");
    const barraPlegar = `<div class="cpl ${st.solo ? "solo" : ""}">
      <div class="cpl-f">${st.solo && hayFil ? `<span title="${esc(filtrosTxt)}"><b>Filtros:</b> ${esc(filtrosTxt)}</span><button class="link" id="climp2" type="button">Borrar</button>` : ""}</div>
      <button class="cpl-b" id="csolo" type="button" aria-expanded="${!st.solo}" aria-controls="carriba"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${st.solo ? "M6 9l6 6 6-6" : "M6 15l6-6 6 6"}"/></svg>${st.solo ? "Mostrar resumen y filtros" : "Ver solo el listado"}</button>
      <div class="cpl-e">${st.solo && st.editar ? `<button class="btn sm" id="cedit2" type="button">Terminar edición</button>` : ""}</div></div>`;
    $app.innerHTML = `<div id="carriba" ${st.solo ? "hidden" : ""}><div class="cart-top">${barraSync()}<div class="row" style="gap:8px;margin-left:auto"><button class="btn sm ghost" id="chist" title="Quién cambió qué y cuándo">Historial</button><button class="btn sm ghost" id="ccsv">Descargar Excel (CSV)</button>${vivo && !editaTodo ? "" : `<button class="btn sm ${st.editar ? "" : "lime"}" id="cedit">${st.editar ? "Terminar edición" : `<svg class="ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>Editar`}</button>`}${!ctx.can("carteraCrear") ? "" : `<button class="btn sm lime" id="cnew">+ Oportunidad</button>`}</div></div>
    <div class="kpis">
      <div class="kpi"><span>Venta ${txtSuma || "(marca Confirmado o Pendiente)"}</span><b>${eur(suma(vis.filter(suma_), v))}</b><small>${EST_SUMA.length === 2 ? `${eur(suma(conf, v))} confirmado · ${eur(suma(pend, v))} pendiente` : `${vis.filter(suma_).length} proyectos`}</small></div>
      <div class="kpi"><span>Eventos realizados</span><b>${real.length}</b><small>${eur(suma(real, v))} · ${conf.length - real.length} previstos</small></div>
      <div class="kpi"><span>Cartera pendiente</span><b>${eur(suma(pend, v))}</b><small>${pend.length} proyecto${pend.length === 1 ? "" : "s"} pendiente${pend.length === 1 ? "" : "s"}</small></div>
    </div>
    ${extras.length ? `<div class="kmas"><button class="kdots ${st.verFront ? "on" : ""}" id="bkmas" type="button" title="Más indicadores">•••</button></div><div id="kextra" ${st.verFront ? "" : "hidden"}>${extras.join("")}</div>` : ""}
    ${tira}
    <div class="cart-fil">
      <select id="canio">${anios.map(a => `<option ${a === st.anio ? "selected" : ""}>${a}</option>`).join("")}<option value="todos" ${st.anio === "todos" ? "selected" : ""}>Todos los años</option></select>
      <select id="cfront"><option value="">Todos los Fronts</option>${fronts.map(f => `<option value="${f.id}" ${String(f.id) === st.front ? "selected" : ""}>${esc(f.nombre)}${yo && yo.id === f.id ? " (yo)" : ""}</option>`).join("")}<option value="otros" ${st.front === "otros" ? "selected" : ""}>Externos y antiguos</option></select>
      <select id="ccli"><option value="">Todos los clientes</option>${clientes.map(c => `<option ${c === st.cli ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <label class="cdate">Desde<input type="date" id="cdes" value="${st.desde}"></label>
      <label class="cdate">Hasta<input type="date" id="chas" value="${st.hasta}"></label>
      <input id="cq" class="cq" placeholder="Buscar proyecto, código o cliente…" value="${esc(st.q)}">
    </div>
    <div class="cart-fil cleg">${fronts.map(f => `<button class="chip sm ${String(f.id) === st.front ? "on" : ""}" data-fr="${f.id}"><i style="background:${colF.get(f.id)}"></i>${esc(corto(f))}</button>`).join("")}<button class="chip sm ${st.front === "otros" ? "on" : ""}" data-fr="otros"><i style="background:#A0A8B0"></i>Externos y antiguos</button></div>
    <div class="cart-fil">
      <span class="cfl" title="Lo marcado decide qué proyectos se ven y qué suman todos los importes (tira de meses, totales y KPI). Lo cancelado se ve pero no suma.">Importes de:</span>${FILTROS.map(([f]) => `<button class="chip sm ${st.est.includes(f) ? "on" : ""}" data-est="${f}">${f}</button>`).join("")}
      ${st.meses.length ? `<span class="cfm">Meses: ${st.meses.map(m => MESES[+m - 1].slice(0, 3)).join(", ")}</span>` : ""}
      <button class="btn sm ghost cbor" id="climp" ${hayFil ? "" : "disabled"}>✕ Borrar filtros</button>
      <span style="flex:1"></span>
      ${grupos.length ? `<button class="link" id="cpleg">${todosPleg ? "▾ Desplegar meses" : "▸ Plegar meses"}</button>` : ""}
    </div></div>
    ${barraPlegar}
    <div class="gwrap cart-wrap"><table class="cart"><thead><tr>${th("fecha", "Fecha evento")}${th("nombre", "Proyecto")}${th("cliente", "Cliente")}${th("front", "Front")}${th("estado", "Estado")}${th("venta", "Venta", "nr")}${th("coste", "Coste est.", "nr")}${th("margen", "Margen", "nr")}${th("pct", "%", "nr")}</tr></thead>
    <tbody>${grupos.map(grupo).join("") || `<tr><td colspan="9" class="empty">No hay proyectos con estos filtros.</td></tr>`}</tbody>
    <tfoot><tr><td colspan="5">Total venta ${txtSuma} (${vis.filter(suma_).length})</td><td class="nr">${eur(suma(vis.filter(suma_), v))}</td><td class="nr">${sumaK(vis)}</td><td colspan="2"></td></tr></tfoot></table></div>`;

    const $ = id => document.getElementById(id);
    const w = $app.querySelector(".cart-wrap");
    const alto = () => { if (w && innerWidth > 700) w.style.maxHeight = Math.max(380, innerHeight - w.getBoundingClientRect().top - 14) + "px"; };
    alto(); window._cartAlto = alto; if (!window._cartRs) { window._cartRs = 1; addEventListener("resize", () => document.querySelector(".cart-wrap") && window._cartAlto()); } if (w) w.scrollTop = scroll;
    $("csolo").onclick = () => { st.solo = !st.solo; ls.set("doinn_cart_solo", st.solo); pinta(); scrollTo(0, 0); $("csolo").focus({ preventScroll: true }); };
    if ($("climp2")) $("climp2").onclick = () => $("climp").click();
    if ($("cedit2")) $("cedit2").onclick = () => $("cedit").click();
    $("canio").onchange = e => { st.anio = e.target.value; st.meses = []; pinta(); };
    $("cfront").onchange = e => { st.front = e.target.value; pinta(); };
    $app.querySelectorAll("[data-fr]").forEach(b => b.onclick = () => { st.front = st.front === b.dataset.fr ? "" : b.dataset.fr; pinta(); });
    $("ccli").onchange = e => { st.cli = e.target.value; pinta(); };
    $("cdes").onchange = e => { st.desde = e.target.value; pinta(); };
    $("chas").onchange = e => { st.hasta = e.target.value; pinta(); };
    $app.querySelectorAll("[data-mes]").forEach(b => b.onclick = () => { const m = b.dataset.mes; st.meses = st.meses.includes(m) ? st.meses.filter(x => x !== m) : [...st.meses, m].sort(); pinta(); });
    $app.querySelectorAll("[data-est]").forEach(b => b.onclick = () => { const e = b.dataset.est; st.est = st.est.includes(e) ? st.est.filter(x => x !== e) : [...st.est, e]; ls.set("doinn_cart_est", st.est); pinta(); });
    // Indicadores extra (Venta por Front y los que vengan): ocultos tras los tres puntos; se recuerda si los abres
    const bk = document.getElementById("bkmas"); if (bk) bk.onclick = () => { st.verFront = !st.verFront; ls.set("doinn_cart_vfront", st.verFront); bk.classList.toggle("on", st.verFront); document.getElementById("kextra").hidden = !st.verFront; };
    $app.querySelectorAll("[data-ord]").forEach(h => h.onclick = () => { const c = h.dataset.ord; if (st.ord === c) st.dir = -st.dir; else { st.ord = c; st.dir = ["venta", "coste", "margen", "pct"].includes(c) ? -1 : 1; } pinta(); });
    $app.querySelectorAll("tr.mes").forEach(r => r.onclick = () => { const g = r.dataset.g; st.pleg = st.pleg.includes(g) ? st.pleg.filter(x => x !== g) : [...st.pleg, g]; ls.set("doinn_cart_pleg", st.pleg); pinta(); });
    if ($("cpleg")) $("cpleg").onclick = () => { st.pleg = todosPleg ? st.pleg.filter(m => !grupos.some(g => g.m === m)) : [...new Set([...st.pleg, ...grupos.map(g => g.m)])]; ls.set("doinn_cart_pleg", st.pleg); pinta(); };
    $("climp").onclick = () => { Object.assign(st, { anio: anioHoy, front: "", est: ["Confirmado", "Pendiente"], meses: [], desde: "", hasta: "", q: "", cli: "" }); ls.set("doinn_cart_est", st.est); pinta(); };
    let tq; $("cq").oninput = e => { clearTimeout(tq); tq = setTimeout(() => { st.q = e.target.value; pinta(); const i = $("cq"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
    if ($("csdet")) $("csdet").onclick = () => detalleSync();
    if ($("csnow")) $("csnow").onclick = () => lanza(graphOk && vivo ? "manual" : "prueba");
    $("csxl").onclick = () => $("csfile").click();
    $("csfile").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) cargaArchivo(f); };
    if ($("csact")) $("csact").onclick = () => { if (confirm("A partir de ahora el Excel manda: fecha, cliente, Front, estado, venta y coste solo se editan en el Excel y la app se actualiza a las 12:00 y a las 00:00. ¿Activar y hacer la primera sincronización ahora?")) lanza("manual"); };
    if (vivo && !editaTodo) $app.querySelectorAll("[data-f]").forEach(el => { el.disabled = true; el.title = "Se edita en el Excel y se trae a la app con «Cargar Excel» o la sincronización"; });
    $("ccsv").onclick = () => csv(vis, v, k);
    if ($("cnew")) $("cnew").onclick = () => nueva(ctx, fronts, yo, C, pinta);
    if ($("cedit")) $("cedit").onclick = () => { st.editar = !st.editar; pinta(); };
    if ($("chist")) $("chist").onclick = () => historial();
    $app.querySelectorAll("[data-hist]").forEach(b => b.onclick = () => historial(+b.dataset.hist));
    // edición en la tabla
    $app.querySelectorAll("[data-f]").forEach(el => el.onchange = async () => {
      const p = S.proyectos.find(x => x.id === +el.dataset.id), f = el.dataset.f, val = el.value;
      let cambios;
      if (f === "venta" || f === "coste") {
        const nv = leeNum(val);
        if (Number.isNaN(nv)) { toast("Importe no válido: usa 1.234,56"); el.value = num(f === "venta" ? v(p) : k(p)); return; }
        cambios = { [f === "venta" ? "venta" : "coste_est"]: nv };
      } else {
        cambios = f === "estado" ? { estado_com: val }
          : f === "cliente" ? { cliente: val.trim().toUpperCase() || null }
          : f === "nombre" ? { nombre: val.trim().toUpperCase() || p.nombre }
          : f === "fecha" ? { evento_inicio: val || null, evento_fin: !p.evento_fin || p.evento_fin === p.evento_inicio || (val && p.evento_fin < val) ? (val || null) : p.evento_fin }
          : { front_id: val ? +val : null, front_nombre: val ? fronts.find(x => x.id === +val).nombre : p.front_nombre };
      }
      await cambia(p.id, cambios);
    });
  };
  // Guarda solo si los datos siguen como los veía el usuario («esperado»): así nadie pisa sin querer lo que acaba de cambiar otra persona.
  // Devuelve "" si se guardó o el motivo por el que no.
  const guarda = async (pid, cambios, esperado) => {
    const { proyecto, comercial } = reparte(cambios), vista = S.cartVista;
    const filtra = (q, campos) => Object.keys(campos).reduce((x, c) => esperado[c] == null ? x.is(c, null) : x.eq(c, esperado[c]), q);
    for (const [tabla, id, campos] of [["proyectos", "id", proyecto], ["proyectos_comercial", "proyecto_id", comercial]]) {
      if (!Object.keys(campos).length) continue;
      const com = tabla === "proyectos_comercial";
      const fila = com ? { ...campos, updated_at: new Date().toISOString(), updated_por: S.perfil.nombre || S.user.email } : campos;
      const local = x => { if (com) vista.C.set(pid, { ...vista.C.get(pid), ...x }); else Object.assign(S.proyectos.find(y => y.id === pid) || {}, x); };
      let r = await filtra(sb.from(tabla).update(fila).eq(id, pid), campos).select();
      if (!r.error && !r.data.length) {
        const a = await sb.from(tabla).select("*").eq(id, pid).maybeSingle();
        if (a.error) return a.error.message;
        if (a.data) {
          if (iguales(actuales(campos, a.data, a.data), esperado)) return "tu perfil no tiene permiso para cambiarlo";
          local(a.data); return "otra persona lo acaba de cambiar. Ya ves el dato actual";
        }
        if (!com) return "el proyecto ya no existe";
        r = await sb.from(tabla).insert({ proyecto_id: pid, ...fila }).select();
      }
      if (r.error) return r.error.message;
      local(r.data[0]);
    }
    return "";
  };
  const repinta = () => { if (document.querySelector("table.cart")) S.cartVista.pinta(); if (S.cartVista.hist) S.cartVista.hist(); };
  // Cambia datos de un proyecto: confirma si es delicado, guarda y ofrece «Deshacer»
  const cambia = async (pid, cambios) => {
    const p = S.proyectos.find(x => x.id === pid), antes = actuales(cambios, p, S.cartVista.C.get(pid));
    if (iguales(antes, cambios)) return repinta();
    const que = delicado(antes, cambios), l = lineas(antes, cambios), nom = p.nombre || p.codigo;
    if (que && !await confirma(esc, que === "cancelar" ? "¿Cancelar el proyecto?" : "¿Es correcto este importe?",
      que === "cancelar" ? `«${nom}» pasará a Cancelado: deja de sumar en la cartera y de salir en Proyectos y Planificación.` : `«${nom}» · ${l.map(x => `${x.etiqueta}: de ${verValor(x.campo, x.antes)} a ${verValor(x.campo, x.despues)}`).join(" · ")}`,
      que === "cancelar" ? "Sí, cancelar proyecto" : "Sí, guardar")) return repinta();
    const mal = await guarda(pid, cambios, antes);
    repinta();
    if (mal) return toast("No se pudo guardar: " + mal, { ms: 5000 });
    toast(cambios.estado_com === "Confirmado" ? "Confirmado: ya aparece en Proyectos y Planificación" : "Guardado", {
      texto: "Deshacer", ms: 8000, fn: async () => {
        const e = await guarda(pid, antes, cambios);
        repinta();
        toast(e ? "No se pudo deshacer: " + e : "Deshecho · " + l.map(x => `${x.etiqueta}: ${verValor(x.campo, x.antes)}`).join(" · "), { ms: 5000 });
      },
    });
  };
  // Historial: de un proyecto, o los últimos cambios de toda la cartera (sin pid)
  const historial = pid => {
    const m = document.createElement("div"); m.className = "modal";
    const p0 = pid && S.proyectos.find(x => x.id === pid), puedeVolver = !vivo || editaTodo;
    m.innerHTML = `<div class="card mbox chist" role="dialog" aria-modal="true" aria-label="Historial de cambios"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Historial de cambios</h2><button class="link" id="hx">Cerrar</button></div>
      <p class="hint">${p0 ? `<b>${esc(p0.nombre || "")}</b> · ${esc(p0.codigo)}` : "Últimos 200 cambios de toda la cartera."}</p><div id="hl"><p class="code">Cargando…</p></div></div>`;
    document.body.appendChild(m);
    const cierra = () => { S.cartVista.hist = null; removeEventListener("hashchange", cierra); m.remove(); };
    addEventListener("hashchange", cierra);
    m.querySelector("#hx").onclick = cierra; m.onclick = e => { if (e.target === m) cierra(); };
    const carga = async () => {
      let q = sb.from("cartera_historial").select("*").order("fecha", { ascending: false }).order("id", { ascending: false }).limit(200);
      if (pid) q = q.eq("proyecto_id", pid);
      const { data, error } = await q, hl = m.querySelector("#hl");
      if (error) { hl.innerHTML = `<p>${["42P01", "PGRST205"].includes(error.code) ? "El historial todavía no está activado en la base de datos." : "No se pudo leer el historial: " + esc(error.message)}</p>`; return; }
      hl.innerHTML = data.map((h, i) => {
        const p = S.proyectos.find(x => x.id === h.proyecto_id), l = lineas(h.antes, h.despues);
        const vuelve = puedeVolver && h.tipo === "cambio" && p && !iguales(h.antes, actuales(h.antes, p, S.cartVista.C.get(p.id)));
        const f = new Date(h.fecha);
        return `<div class="chi"><div class="chi-q"><b>${esc(h.quien || "—")}</b> · ${f.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "2-digit" })} ${f.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}${pid ? "" : `<br><span class="chi-p">${esc(h.nombre || h.codigo || "")}</span> <small class="code">${esc(h.codigo || "")}</small>`}</div>
          ${h.tipo === "alta" ? `<div>Proyecto creado</div>` : h.tipo === "borrado" ? `<div class="neg">Proyecto borrado</div>` : ""}
          ${h.tipo === "alta" ? "" : l.map(x => `<div class="chi-l"><span>${x.etiqueta}</span> ${h.tipo === "borrado" ? esc(verValor(x.campo, x.antes)) : `<s>${esc(verValor(x.campo, x.antes))}</s> → <b>${esc(verValor(x.campo, x.despues))}</b>`}</div>`).join("")}
          ${vuelve ? `<button class="btn sm ghost" data-v="${i}">${l.length === 1 ? (l[0].antes == null ? "Volver a dejarlo vacío" : "Volver a " + esc(verValor(l[0].campo, l[0].antes))) : "Volver a los valores de antes"}</button>` : ""}</div>`;
      }).join("") || `<p>Sin cambios desde que se activó el historial (22/12/2026).</p>`;
      hl.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { b.disabled = true; const h = data[+b.dataset.v]; cambia(h.proyecto_id, h.antes); });
    };
    S.cartVista.hist = carga; carga();
  };
  S.cartVista = { C, pinta, hist: null };
  pinta();
  if (S.cartAbreDetalle) { S.cartAbreDetalle = false; detalleSync(); }
}

function csv(vis, v, k) {
  const q = s => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const n = x => x == null ? "" : Number(x).toFixed(2).replace(".", ",");
  const lin = [["Fecha evento", "Mes", "Proyecto", "Código", "Cliente", "Front", "Estado", "Venta", "Coste estimado", "Margen"].map(q).join(";"),
    ...vis.map(p => [p.evento_inicio || "", p.evento_inicio ? MESES[+p.evento_inicio.slice(5, 7) - 1] : "", p.nombre, p.codigo, p.cliente, p.front_nombre, p.estado_com, n(v(p)), n(k(p)), v(p) != null && k(p) != null ? n(v(p) - k(p)) : ""].map((x, i) => i >= 7 ? x : q(x)).join(";"))];
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + lin.join("\n")], { type: "text/csv" })); a.download = "cartera_doinn.csv"; a.click();
}

// Nueva oportunidad: crea el proyecto (código provisional OP-aammdd.nn) y su línea de cartera
function nueva(ctx, fronts, yo, C, pinta) {
  const { S, sb, esc, toast } = ctx;
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<form class="card mbox frm" id="fop"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Nueva oportunidad</h2><button type="button" class="link" id="ox">Cerrar ✕</button></div>
    <label>Proyecto<input id="o_nom" required placeholder="Nombre del proyecto"></label>
    <div class="two"><label>Cliente<input id="o_cli"></label><label>Fecha del evento<input id="o_fec" type="date"></label></div>
    <div class="two"><label>Front<select id="o_fr">${fronts.map(f => `<option value="${f.id}" ${yo && yo.id === f.id ? "selected" : ""}>${esc(f.nombre)}</option>`).join("")}</select></label>
    <label>Estado<select id="o_est">${ESTADOS.map(e => `<option ${e === "Pendiente" ? "selected" : ""}>${e}</option>`).join("")}</select></label></div>
    <div class="two"><label>Venta (€)<input id="o_ven" inputmode="decimal" placeholder="0,00"></label><label>Coste estimado (€)<input id="o_cos" inputmode="decimal" placeholder="0,00"></label></div>
    <p class="hint">Se crea con un código provisional (OP-…). Cuando se confirme, pon el código definitivo en la ficha del proyecto.</p>
    <button class="btn lime wide">Crear oportunidad</button></form>`;
  document.body.appendChild(m);
  const $ = id => m.querySelector("#" + id);
  const cierra = () => m.remove();
  $("ox").onclick = cierra; m.onclick = e => { if (e.target === m) cierra(); };
  $("o_nom").focus();
  $("fop").onsubmit = async ev => {
    ev.preventDefault();
    const fec = $("o_fec").value || null, f = fronts.find(x => x.id === +$("o_fr").value);
    const base = "OP-" + (fec ? fec.slice(2).replace(/-/g, "") : new Date().toISOString().slice(2, 10).replace(/-/g, ""));
    let n = 1; while (S.proyectos.some(p => p.codigo === `${base}.${String(n).padStart(2, "0")}`)) n++;
    const est = $("o_est").value;
    const row = { codigo: `${base}.${String(n).padStart(2, "0")}`, nombre: $("o_nom").value.trim().toUpperCase(), cliente: $("o_cli").value.trim().toUpperCase() || null, front_id: f ? f.id : null, front_nombre: f ? f.nombre : null, evento_inicio: fec, evento_fin: fec, estado_com: est, estado: "En preparación" };
    const ven = leeNum($("o_ven").value), cos = leeNum($("o_cos").value);
    if (Number.isNaN(ven) || Number.isNaN(cos)) return toast("Importe no válido: usa 1.234,56");
    const crear = m.querySelector("button.wide"); crear.disabled = true; // evita crear dos veces con doble clic
    const { data: p, error } = await sb.from("proyectos").insert(row).select().single();
    if (error) { crear.disabled = false; return toast("No se pudo crear: " + error.message); }
    const c = { proyecto_id: p.id, venta: ven, coste_est: cos, updated_at: new Date().toISOString(), updated_por: S.perfil.nombre || S.user.email };
    const r = await sb.from("proyectos_comercial").insert(c);
    S.proyectos.push(p); if (!r.error) C.set(p.id, c);
    // deja a la vista lo recién creado, aunque sea de otro año o hubiera filtros puestos
    const st = S.cart, anio = fec ? fec.slice(0, 4) : String(new Date().getFullYear());
    Object.assign(st, { anio: st.anio === "todos" ? "todos" : anio, front: "", cli: "", q: "", meses: [], desde: "", hasta: "", est: st.est.includes(est) ? st.est : [...st.est, est] });
    const mes = fec ? fec.slice(0, 7) : "sin"; st.pleg = st.pleg.filter(x => x !== mes);
    toast(r.error ? "Proyecto creado, pero no se guardó el importe: " + r.error.message : "Oportunidad creada", { ms: r.error ? 6000 : 2600 }); cierra(); pinta();
  };
}
