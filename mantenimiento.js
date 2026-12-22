// Mantenimiento: máquinas, instalaciones y herramientas · actuaciones (limpieza, preventivo, correctivo, revisión) con documentos
// Encargado y team leader (y SuperAdmin) gestionan todo y ven costes y facturas. El resto registra limpiezas y averías desde el QR.
const TIPOS = ["Limpieza", "Preventivo", "Correctivo", "Revisión", "Otros"];
const COLT = { Limpieza: ["#E2F6F7", "#0B5C61"], Preventivo: ["#EAF6D2", "#3E5A00"], Correctivo: ["#FBE6D8", "#7A3A10"], "Revisión": ["#ECEFF2", "#33414D"], Otros: ["#F1EEF7", "#4B3F72"] };
const BUCKET = "mantenimiento";
const eur = n => n == null || n === "" ? "—" : (+n).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
const fdt = ts => new Date(ts).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit" });
const diasDesde = ts => Math.floor((Date.now() - new Date(ts)) / 864e5);
const pill = t => `<span class="pill" style="background:${(COLT[t] || COLT["Revisión"])[0]};color:${(COLT[t] || COLT["Revisión"])[1]}">${t}</span>`;
const urlQR = ms => `https://doinnsoluciones.github.io/Etiquetas/?p=MAQ&n=${encodeURIComponent("MANTENIMIENTO")}&e=${encodeURIComponent(ms.map(m => [m.codigo, (m.nombre || "").replace(/[~|]/g, " "), 1].join("~")).join("|"))}`;

// QR de máquina: «DOINN|MAQ|MAQ-05|…» o el código escrito «MAQ-05»
export const esCodigoMaq = txt => {
  const t = (txt || "").trim(), p = t.split(/[|º!¡ª]/);
  if (/^DOINN$/i.test((p[0] || "").trim()) && /^MAQ$/i.test((p[1] || "").trim())) return (p[2] || "").trim().toUpperCase();
  if (/^MAQ-\d{1,3}$/i.test(t)) return t.toUpperCase();
  return null;
};

async function datos(sb) {
  const [m, a, d] = await Promise.all([
    sb.from("maquinas").select("*").order("num"),
    sb.from("mant_actuaciones").select("*").order("fecha", { ascending: false }).limit(2000),
    sb.from("mant_docs").select("*").order("created_at", { ascending: false }),
  ]);
  if (m.error) throw m.error;
  return { maq: m.data, act: a.data || [], docs: d.data || [] };
}
function estadoDe(m, act) {
  const mine = act.filter(x => x.maquina_id === m.id);
  const lim = mine.find(x => x.tipo === "Limpieza"), prev = mine.find(x => x.tipo === "Preventivo" || x.tipo === "Revisión");
  const abiertas = mine.filter(x => x.tipo === "Correctivo" && x.estado !== "Cerrada");
  const limT = m.limpieza_dias ? (!lim ? ["Limpieza sin registrar", "warn"] : diasDesde(lim.fecha) >= m.limpieza_dias ? ["Limpieza: toca", "warn"] : [`Limpieza hace ${diasDesde(lim.fecha)} d`, "ok"]) : lim ? [`Limpieza hace ${diasDesde(lim.fecha)} d`, ""] : null;
  const prevT = m.preventivo_dias ? (!prev ? ["Preventivo sin registrar", "warn"] : diasDesde(prev.fecha) >= m.preventivo_dias ? ["Preventivo vencido", "bad"] : [`Preventivo en ${m.preventivo_dias - diasDesde(prev.fecha)} d`, "ok"]) : null;
  const anio = String(new Date().getFullYear());
  return { abiertas, limT, prevT, coste: mine.filter(x => x.coste && String(x.fecha).startsWith(anio)).reduce((s, x) => s + +x.coste, 0) };
}

// Imágenes: se reducen a 1800 px (JPEG) antes de subir; PDF tal cual
async function prepara(f) {
  if (!/^image\//.test(f.type)) return { blob: f, nombre: f.name, tipo: f.type || "application/pdf" };
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(f); });
  const k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.8));
  return { blob, nombre: f.name.replace(/\.[^.]+$/, "") + ".jpg", tipo: "image/jpeg" };
}
async function subeDocs(ctx, files, maquina_id, actuacion_id) {
  const { sb, S } = ctx; let n = 0;
  for (const f of files) {
    const { blob, nombre, tipo } = await prepara(f);
    const path = `${maquina_id}/${actuacion_id || "ficha"}/${Date.now()}-${nombre.replace(/[^\w.\-]+/g, "_")}`;
    const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: tipo });
    if (up.error) throw up.error;
    const r = await sb.from("mant_docs").insert({ maquina_id, actuacion_id: actuacion_id || null, nombre, path, tipo, tamano: blob.size, autor: (S.perfilReal || S.perfil || {}).nombre || null });
    if (r.error) throw r.error; n++;
  }
  return n;
}
async function abreDoc(ctx, path) {
  // Documento enlazado (p. ej. la factura en SharePoint): se abre tal cual
  if (/^https?:\/\//i.test(path)) { window.open(path, "_blank", "noopener"); return; }
  const w = window.open("", "_blank");
  const { data, error } = await ctx.sb.storage.from(BUCKET).createSignedUrl(path, 600);
  if (error) { if (w) w.close(); return ctx.toast("No se pudo abrir: " + error.message); }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
}

// ---------- Formulario de actuación (Said / Oscar) ----------
function formActuacion(ctx, maq, m0, act, fin) {
  const { esc, toast, sb, S } = ctx;
  const x = act || { tipo: "Preventivo", fecha: new Date().toISOString(), estado: "Cerrada" };
  const dl = new Date(x.fecha); const fl = new Date(dl - dl.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const md = document.createElement("div"); md.className = "modal";
  md.innerHTML = `<form class="card frm mbox" id="maf" style="max-width:520px">
    <h2>${act ? "Editar actuación" : "Registrar actuación"}</h2>
    <label>Máquina<select id="ma_m">${maq.map(m => `<option value="${m.id}" ${m.id === (x.maquina_id || m0) ? "selected" : ""}>${esc(m.codigo)} · ${esc(m.nombre)}</option>`).join("")}</select></label>
    <div class="g2"><label>Tipo<select id="ma_t">${TIPOS.map(t => `<option ${t === x.tipo ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <label>Fecha<input id="ma_f" type="datetime-local" value="${fl}"></label></div>
    <label>Qué se ha hecho / qué pasa<textarea id="ma_d" rows="2" placeholder="Ej. Cambio de filtros · El carro no guía bien">${esc(x.descripcion || "")}</textarea></label>
    <div class="g2"><label>Coste (€)<input id="ma_c" type="number" step="0.01" min="0" value="${x.coste ?? ""}" placeholder="Sin IVA"></label>
    <label>Proveedor / servicio técnico<input id="ma_p" value="${esc(x.proveedor || "")}"></label></div>
    <div class="g2"><label>¿Máquina parada?<select id="ma_pa"><option value="">No</option><option value="1" ${x.parada ? "selected" : ""}>Sí</option></select></label>
    <label>Horas de parada<input id="ma_h" type="number" step="0.5" min="0" value="${x.horas_parada ?? ""}"></label></div>
    <label>Estado<select id="ma_e"><option ${x.estado !== "Abierta" ? "selected" : ""}>Cerrada</option><option ${x.estado === "Abierta" ? "selected" : ""}>Abierta</option></select></label>
    <label>Enlace a SharePoint (opcional)<input id="ma_sp" value="${esc(x.enlace_sp || "")}" placeholder="https://somosfirm.sharepoint.com/…"></label>
    <label>📎 Adjuntar facturas, partes o fotos<input id="ma_doc" type="file" accept="application/pdf,image/*" multiple></label>
    <div class="row" style="justify-content:flex-end;gap:8px;margin-top:8px"><button type="button" class="btn ghost" id="ma_x">Cancelar</button><button class="btn lime" id="ma_ok">Guardar</button></div>
  </form>`;
  document.body.appendChild(md);
  const $ = id => md.querySelector("#" + id), cierra = () => md.remove();
  $("ma_x").onclick = cierra; md.onclick = e => { if (e.target === md) cierra(); };
  $("ma_t").onchange = () => { if ($("ma_t").value === "Correctivo" && !act) $("ma_e").value = "Abierta"; };
  $("maf").onsubmit = async ev => {
    ev.preventDefault(); $("ma_ok").disabled = true; $("ma_ok").textContent = "Guardando…";
    const row = { maquina_id: +$("ma_m").value, tipo: $("ma_t").value, fecha: new Date($("ma_f").value).toISOString(), descripcion: $("ma_d").value.trim().toUpperCase() || null,
      coste: $("ma_c").value === "" ? null : +$("ma_c").value, proveedor: $("ma_p").value.trim().toUpperCase() || null, parada: !!$("ma_pa").value,
      horas_parada: $("ma_h").value === "" ? null : +$("ma_h").value, estado: $("ma_e").value, enlace_sp: $("ma_sp").value.trim() || null };
    let r = act ? await sb.from("mant_actuaciones").update(row).eq("id", act.id).select("id").single()
      : await sb.from("mant_actuaciones").insert({ ...row, autor: (S.perfilReal || S.perfil || {}).nombre || null }).select("id").single();
    if (r.error) { $("ma_ok").disabled = false; $("ma_ok").textContent = "Guardar"; return toast("No se pudo guardar: " + r.error.message); }
    // Si al editar se cambia de máquina (p. ej. un gasto de «Mantenimiento general» que se asigna después), sus documentos la acompañan
    if (act && act.maquina_id !== row.maquina_id) await sb.from("mant_docs").update({ maquina_id: row.maquina_id }).eq("actuacion_id", act.id);
    try { const fs = [...$("ma_doc").files]; if (fs.length) { $("ma_ok").textContent = "Subiendo documentos…"; await subeDocs(ctx, fs, row.maquina_id, r.data.id); } }
    catch (e) { toast("Actuación guardada, pero falló un documento: " + e.message); }
    cierra(); toast("Actuación guardada"); fin && fin();
  };
}

// ---------- Plan de mantenimiento (columna maquinas.plan) ----------
// Cada tarea: { t: tarea, f: frecuencia, k: L|P|E|R, q: quién, b: manual|factura|propuesta|legal, m: [meses], n: nota }
const KPL = { L: ["Limpieza", "#1DCAD3"], P: ["Preventivo interno", "#7FB800"], E: ["Servicio externo", "#E8922A"], R: ["Revisión legal", "#7C6BB0"] };
const FREQ = ["diaria", "semanal", "quincenal", "mensual", "trimestral", "semestral", "anual"];
const FREQ_T = { diaria: "Cada día", semanal: "Cada semana", quincenal: "Cada 15 días", mensual: "Cada mes", trimestral: "Cada 3 meses", semestral: "Cada 6 meses", anual: "Una vez al año" };
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MES3 = MESES.map(m => m.slice(0, 3));
const TODOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const mesesDe = x => Array.isArray(x.m) && x.m.length ? x.m : ["quincenal", "mensual"].includes(x.f) ? TODOS : [];
const planDe = m => (Array.isArray(m.plan) ? m.plan : []).slice().sort((a, b) => FREQ.indexOf(a.f) - FREQ.indexOf(b.f));
const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch { } return null; };
const ptag = (esc, b) => b ? `<span class="ptag ${esc(b)}">${esc(b)}</span>` : "";
const kdot = k => `<i class="kdot" style="background:${(KPL[k] || KPL.P)[1]}" title="${(KPL[k] || KPL.P)[0]}"></i>`;
const isoD = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const pdD = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const fLarga = s => pdD(s).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
// Citas de mantenimiento (tabla mant_citas): colores por tipo
const TIPO_CITA = ["Preventivo", "Revisión", "Limpieza", "Correctivo", "Otros"];
const COL_CITA = { Preventivo: "#5FA82A", "Revisión": "#7C6BB0", Limpieza: "#1DCAD3", Correctivo: "#D37B3E", Otros: "#8A949C" };
const tipoDeTarea = k => k === "L" ? "Limpieza" : k === "R" ? "Revisión" : "Preventivo";

// Cabecera común: título, selector Máquinas · Calendario · Historial (como en Planificación) y botones
function cabMant(ctx, d, on) {
  return `<h1>Mantenimiento</h1>
  <div class="pnav"><div class="seg2">${[["maq", "Máquinas", "#/mant"], ["nave", "Nave", "#/mant/nave"], ["cal", "Calendario", "#/mant/cal"], ["his", "Historial", "#/mant/historial"]].map(([k, l, h]) => `<a class="${k === on ? "on" : ""}" href="${h}">${l}</a>`).join("")}</div>
    <div class="row mt-acts">${on === "maq" ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="${urlQR(d.maq.filter(m => m.activa && m.num > 0))}">Imprimir QR</a>` : ""}${on === "cal" ? `<button class="btn sm" id="mc_new">+ Nuevo mantenimiento</button>` : ""}<button class="btn lime sm" id="mnew">+ Registrar actuación</button></div></div>`;
}
const zonasDe = d => [...new Set(d.maq.filter(m => m.activa).map(m => m.zona || "Otros"))];
// Pestañas de zona (solo en Máquinas): Todas · General · Madera · Metal…
const tabsZona = (esc, zonas, z, cuenta) => `<div class="ftabs mzt" role="tablist">${["Todas", ...zonas].map(n => `<button type="button" class="ftab ${n === z ? "on" : ""}" data-z="${esc(n)}" role="tab">${esc(n)}${cuenta ? ` <span class="mtn">${cuenta(n)}</span>` : ""}</button>`).join("")}</div>`;

// ---------- Pantalla principal (menú ⋯ › Mantenimiento) ----------
let N3 = null; // módulo de la vista 3D de la nave (se carga al abrir la pestaña Nave)
export async function vMant(ctx, sub, id) {
  const { $app, esc, can, sb } = ctx;
  if (!can("mant")) { $app.innerHTML = `<div class="empty">Mantenimiento lo gestionan el encargado, el team leader y Administración. Para registrar una limpieza o avería, escanea el QR de la máquina.</div>`; return; }
  $app.innerHTML = `<div class="loading">Cargando…</div>`;
  let d; try { d = await datos(sb); } catch (e) { $app.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (sub === "m" && id) return fichaMaq(ctx, d, +id);
  const recarga = () => vMant(ctx, sub, id);
  const vista = sub === "historial" ? "his" : sub === "cal" ? "cal" : sub === "nave" ? "nave" : "maq";
  const zonas = zonasDe(d);
  let z = ss("mant_zona") || "Todas"; if (z !== "Todas" && !zonas.includes(z)) z = "Todas";
  const abiertas = d.act.filter(x => x.tipo === "Correctivo" && x.estado !== "Cerrada");
  const tarjeta = m => { const e = estadoDe(m, d.act); const borde = e.abiertas.length ? "border:2px solid #D37B3E" : ""; return `
    <a class="card mcard" href="#/mant/m/${m.id}" style="${borde}">
      <div class="pj-top"><b>${esc(m.nombre)}</b><span class="code nw">${esc(m.codigo)}</span></div>
      <div class="code">${esc(m.tipo || m.categoria)}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        ${e.abiertas.length ? `<span class="pill bad">${e.abiertas.length} avería${e.abiertas.length > 1 ? "s" : ""} abierta${e.abiertas.length > 1 ? "s" : ""}</span>` : `<span class="pill ok">En servicio</span>`}
        ${e.limT ? `<span class="pill ${e.limT[1]}">${e.limT[0]}</span>` : ""}${e.prevT ? `<span class="pill ${e.prevT[1]}">${e.prevT[0]}</span>` : ""}
      </div>
      <div class="code">Coste este año: <b>${eur(e.coste)}</b></div>
    </a>`; };
  let cuerpo = "";
  if (vista === "maq") {
    const nZ = n => d.maq.filter(m => m.activa && (n === "Todas" || (m.zona || "Otros") === n)).length;
    cuerpo = `${abiertas.length ? `<div class="card avisos" style="border-color:#E62643">${abiertas.map(x => { const m = d.maq.find(k => k.id === x.maquina_id) || {}; return `<div>⚠ <a href="#/mant/m/${m.id}"><b>${esc(m.nombre || "")}</b></a> · ${esc(x.descripcion || "avería")} · ${fdt(x.fecha)}${x.parada ? " · <b>parada</b>" : ""}${x.autor ? " · " + esc(x.autor) : ""}</div>`; }).join("")}</div>` : ""}
    <div class="ftw mtw">${tabsZona(esc, zonas, z, nZ)}<div class="fpanel">
    ${zonas.map(n => `<section data-zs="${esc(n)}" ${z === "Todas" || z === n ? "" : "hidden"}>${z === "Todas" ? `<h2 class="mz-h">${esc(n)}</h2>` : ""}<div class="mgrid2">${d.maq.filter(m => (m.zona || "Otros") === n && m.activa).map(tarjeta).join("")}</div></section>`).join("")}</div></div>`;
  } else if (vista === "nave") { N3 = N3 || await import("./nave3d.js" + new URL(import.meta.url).search); cuerpo = N3.htmlNave(); }
  else if (vista === "cal") cuerpo = await calendario(ctx, d, id);
  else cuerpo = historial(ctx, d);
  $app.innerHTML = cabMant(ctx, d, vista) + cuerpo;
  $app.querySelector("#mnew").onclick = () => formActuacion(ctx, d.maq, null, null, recarga);
  if (vista === "maq") $app.querySelectorAll(".mzt [data-z]").forEach(b => b.onclick = () => {
    ss("mant_zona", b.dataset.z);
    $app.querySelectorAll(".mzt [data-z]").forEach(x => x.classList.toggle("on", x === b));
    $app.querySelectorAll("[data-zs]").forEach(s => { s.hidden = !(b.dataset.z === "Todas" || s.dataset.zs === b.dataset.z); const h = s.querySelector(".mz-h"); if (b.dataset.z === "Todas" && !h) s.insertAdjacentHTML("afterbegin", `<h2 class="mz-h">${esc(s.dataset.zs)}</h2>`); if (b.dataset.z !== "Todas" && h) h.remove(); });
  });
  if (vista === "nave") { const n = await N3.montaNave($app, ctx, d, estadoDe); if (n && id) n.enfoca(decodeURIComponent(id).toUpperCase()); return; }
  if (vista === "cal") enganchaCal(ctx, d);
  if (vista === "his") enganchaHist(ctx, d, recarga);
  else enganchaTabla(ctx, d, recarga);
}

// ---------- Historial con filtros ----------
function historial(ctx, d) {
  const { esc } = ctx;
  const f = (() => { try { return JSON.parse(ss("mant_hf") || "{}"); } catch { return {}; } })();
  const provs = [...new Set(d.act.map(x => x.proveedor).filter(Boolean))].sort();
  return `<div class="card hfil">
    <input id="hf_q" type="search" placeholder="Buscar en descripción, proveedor o factura…" value="${esc(f.q || "")}">
    <select id="hf_m"><option value="">Todas las máquinas</option>${d.maq.map(m => `<option value="${m.id}" ${+f.m === m.id ? "selected" : ""}>${esc(m.codigo)} · ${esc(m.nombre)}</option>`).join("")}</select>
    <select id="hf_t"><option value="">Todos los tipos</option>${TIPOS.map(t => `<option ${f.t === t ? "selected" : ""}>${t}</option>`).join("")}</select>
    <select id="hf_p"><option value="">Todos los proveedores</option>${provs.map(p => `<option ${f.p === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select>
    <label>Desde<input id="hf_d" type="date" value="${esc(f.d || "")}"></label>
    <label>Hasta<input id="hf_h" type="date" value="${esc(f.h || "")}"></label>
    <button type="button" class="link" id="hf_x">Quitar filtros</button>
  </div>
  <div id="hf_res"></div>`;
}
function enganchaHist(ctx, d, recarga) {
  const { $app } = ctx;
  const $ = id => $app.querySelector("#" + id);
  const pinta = () => {
    const f = { q: $("hf_q").value.trim(), m: $("hf_m").value, t: $("hf_t").value, p: $("hf_p").value, d: $("hf_d").value, h: $("hf_h").value };
    ss("mant_hf", JSON.stringify(f));
    const q = f.q.toUpperCase();
    const L = d.act.filter(x => (!f.m || x.maquina_id === +f.m) && (!f.t || x.tipo === f.t) && (!f.p || x.proveedor === f.p)
      && (!f.d || String(x.fecha).slice(0, 10) >= f.d) && (!f.h || String(x.fecha).slice(0, 10) <= f.h)
      && (!q || [x.descripcion, x.proveedor, x.autor].some(v => (v || "").toUpperCase().includes(q))));
    const tot = L.reduce((s, x) => s + (+x.coste || 0), 0);
    $("hf_res").innerHTML = `<div class="hf-sum"><b>${L.length}</b> actuacion${L.length === 1 ? "" : "es"} · <b>${eur(tot)}</b>${L.length > 300 ? " · se muestran las 300 más recientes" : ""}</div>${tablaAct(ctx, d, L.slice(0, 300), true)}`;
    enganchaTabla(ctx, d, recarga);
  };
  ["hf_q", "hf_m", "hf_t", "hf_p", "hf_d", "hf_h"].forEach(id => $(id).addEventListener(id === "hf_q" ? "input" : "change", pinta));
  $("hf_x").onclick = () => { ["hf_q", "hf_m", "hf_t", "hf_p", "hf_d", "hf_h"].forEach(id => $(id).value = ""); pinta(); };
  pinta();
}

// ---------- Calendario de mantenimiento: rejilla por semanas como el Muelle ----------
// Citas con fecha y hora (mant_citas) + tareas del plan del mes pendientes de agendar
async function calendario(ctx, d, ini) {
  const { esc, sb } = ctx;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const base = ini && /^\d{4}-\d{2}$/.test(ini) ? pdD(ini + "-01") : new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const y = base.getFullYear(), mo = base.getMonth();
  const p1 = new Date(y, mo, 1), pn = new Date(y, mo + 1, 0);
  const lun = new Date(p1); lun.setDate(lun.getDate() - ((lun.getDay() + 6) % 7));
  const dom = new Date(pn); dom.setDate(dom.getDate() + (7 - ((dom.getDay() + 6) % 7) - 1));
  const dias = []; for (let x = new Date(lun); x <= dom; x.setDate(x.getDate() + 1)) dias.push(isoD(x));
  const { data: cit, error } = await sb.from("mant_citas").select("*").gte("fecha", dias[0]).lte("fecha", dias[dias.length - 1]).order("hora", { ascending: true });
  const C = error ? [] : (cit || []);
  d.citas = C; d.calIni = `${y}-${String(mo + 1).padStart(2, "0")}`;
  const hoyS = isoD(hoy);
  const M = id => d.maq.find(m => m.id === id) || {};
  const tarj = x => `<button class="mu-m mc ${x.estado === "Hecha" ? "ok" : x.estado === "Cancelada" ? "canc" : x.fecha < hoyS ? "retr" : ""}" data-cita="${x.id}" style="--cc:${COL_CITA[x.tipo] || COL_CITA.Otros}" title="${esc([x.titulo, M(x.maquina_id).nombre, x.empresa].filter(Boolean).join(" · "))}">
      <div class="mu-h"><b>${esc(x.hora || "--:--")}${x.hora_fin ? "–" + esc(x.hora_fin) : ""}</b><span>${x.estado === "Hecha" ? "✓ Hecho" : x.estado === "Cancelada" ? "Cancelado" : x.estado === "Confirmada" ? "Confirmado" : esc(x.tipo)}</span></div>
      <div class="mu-n">${esc(M(x.maquina_id).nombre || x.titulo)}</div>
      <div class="mu-s">${esc([x.titulo !== M(x.maquina_id).nombre ? x.titulo : "", x.empresa || "Interno"].filter(Boolean).join(" · "))}</div></button>`;
  // Tareas del plan de este mes (no diarias ni semanales) que aún no tienen cita en el mes
  const mesN = mo + 1;
  const agendadas = new Set(C.filter(x => x.fecha.slice(0, 7) === d.calIni && x.estado !== "Cancelada").map(x => x.maquina_id + "|" + (x.titulo || "").toUpperCase()));
  const pend = d.maq.filter(m => m.activa).flatMap(m => planDe(m).filter(t => !["diaria", "semanal"].includes(t.f) && mesesDe(t).includes(mesN)).map(t => ({ ...t, maq: m })))
    .filter(t => !agendadas.has(t.maq.id + "|" + t.t.toUpperCase()))
    .sort((a, b) => ("ER".includes(b.k) - "ER".includes(a.k)));
  d.pendPlan = pend;
  const rutinas = d.maq.filter(m => m.activa).flatMap(m => planDe(m).filter(t => ["diaria", "semanal"].includes(t.f)).map(t => ({ ...t, maq: m })));
  const nSem = dias.length / 7;
  const sig = new Date(y, mo + 1, 1), ant = new Date(y, mo - 1, 1), ym = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
  return `<div class="calbar">
    <div class="calnav"><a class="cnb" href="#/mant/cal/${ym(ant)}" aria-label="Mes anterior">‹</a><b>${MESES[mo]} ${y}</b><a class="cnb" href="#/mant/cal/${ym(sig)}" aria-label="Mes siguiente">›</a><a class="btn ghost sm" href="#/mant/cal">Hoy</a></div>
    <div class="mu-res">${TIPO_CITA.map(t => `<span><i class="mu-k" style="background:${COL_CITA[t]}"></i>${t}</span>`).join("")}<span>${C.filter(x => x.estado !== "Cancelada").length} citas en pantalla</span></div>
  </div>
  <div id="mc_panel"></div>
  <div class="mc-lay"><div class="mc-main"><div class="mu-cal mc-cal">
    <div class="mu-hd"><div></div>${["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"].map((n, i) => `<div class="${i > 4 ? "we" : ""}">${n}</div>`).join("")}</div>
    ${Array.from({ length: nSem }, (_, w) => { const ds = dias.slice(w * 7, w * 7 + 7); const n = C.filter(x => ds.includes(x.fecha) && x.estado !== "Cancelada").length; const act = ds.includes(hoyS); return `
    <div class="mu-sem ${act ? "actual" : ""}"><div class="mu-sl"><b>S${semISO(pdD(ds[0]))}</b><span>${pdD(ds[0]).getDate()} ${MES3[pdD(ds[0]).getMonth()].toLowerCase()} – ${pdD(ds[6]).getDate()} ${MES3[pdD(ds[6]).getMonth()].toLowerCase()}</span><small>${n ? n + (n === 1 ? " cita" : " citas") : "—"}</small></div>
      ${ds.map((s, i) => { const dd = pdD(s), L = C.filter(x => x.fecha === s); return `<div class="mu-d ${i > 4 ? "we" : ""} ${s === hoyS ? "hoy" : ""} ${s < hoyS ? "pas" : ""} ${dd.getMonth() !== mo ? "fuera" : ""} ${L.length ? "" : "vacio"}" data-dia="${s}">
        <div class="mu-dn"><span class="mu-dw">${["L", "M", "X", "J", "V", "S", "D"][i]}</span><b>${dd.getDate()}</b>${dd.getDate() === 1 ? `<span class="mu-mes">${MES3[dd.getMonth()]}</span>` : ""}${s === hoyS ? `<span class="mu-hoy">Hoy</span>` : ""}<button class="mc-add" data-nd="${s}" title="Nuevo mantenimiento el ${dd.getDate()}" aria-label="Nuevo mantenimiento este día">+</button></div>
        ${L.map(tarj).join("")}</div>`; }).join("")}</div>`; }).join("")}
  </div></div>
  <aside class="mc-side">${pend.length ? `<details class="card mc-pend" ${(ss("mc_pend") || (innerWidth >= 1200 ? "1" : "0")) === "1" ? "open" : ""}><summary><b>Del plan para ${MESES[mo].toLowerCase()} · sin fecha</b> <span class="code">${pend.length}</span><span class="hint">Toca «Agendar» para darle día y hora.</span></summary>
    <div class="mc-pl">${pend.map((t, i) => `<div class="ctask">${kdot(t.k)}<div class="ct-b"><b>${esc(t.t)}</b><span><a href="#/mant/m/${t.maq.id}">${esc(t.maq.codigo)} · ${esc(t.maq.nombre)}</a> · ${esc(t.q || "")} · ${esc(FREQ_T[t.f] || t.f)}</span></div>${ptag(esc, t.b)}<button class="btn ghost sm" data-agenda="${i}">Agendar</button></div>`).join("")}</div></details>` : ""}</aside></div>
  <details class="card mc-rut"><summary><b>Rutinas diarias y semanales</b> <span class="code">${rutinas.length}</span><span class="hint">No ocupan el calendario; las hace cada responsable.</span></summary>
    <div class="calgrid" style="margin-top:8px">${["diaria", "semanal"].map(f => `<div><h3 class="mc-h3">${FREQ_T[f]}</h3>${rutinas.filter(t => t.f === f).map(t => `<div class="ctask">${kdot(t.k)}<div class="ct-b"><b>${esc(t.t)}</b><span><a href="#/mant/m/${t.maq.id}">${esc(t.maq.codigo)} · ${esc(t.maq.nombre)}</a> · ${esc(t.q || "")}</span></div>${ptag(esc, t.b)}</div>`).join("")}</div>`).join("")}</div></details>`;
}
const semISO = d => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const dn = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - dn); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 864e5 + 1) / 7); };

function enganchaCal(ctx, d) {
  const { $app, esc, sb, toast, S } = ctx;
  const panel = $app.querySelector("#mc_panel");
  const re = () => vMant(ctx, "cal", d.calIni);
  const yo = (S.perfilReal || S.perfil || {}).nombre || "";
  const M = id => d.maq.find(m => m.id === id) || {};
  const empresas = [...new Set([...d.act.map(x => x.proveedor), ...d.maq.flatMap(m => planDe(m).filter(t => "ER".includes(t.k)).map(t => (t.q || "").toUpperCase()))].filter(Boolean))].sort();
  const form = x => {
    x = x || {};
    panel.innerHTML = `<form class="card frm mu-pf" id="mc_f"><div class="pj-top"><h2>${x.id ? "Editar mantenimiento" : "Nuevo mantenimiento"}</h2><button type="button" class="link" id="mc_x">Cerrar ✕</button></div>
      <div class="three"><label>Día<input id="mc_fe" type="date" required value="${esc(x.fecha || isoD(new Date()))}"></label><label>Hora de inicio<input id="mc_h" type="time" value="${esc(x.hora || "")}"></label><label>Hora de fin<input id="mc_hf" type="time" value="${esc(x.hora_fin || "")}"></label></div>
      <div class="two"><label>Máquina<select id="mc_m" required>${d.maq.filter(m => m.activa || m.id === x.maquina_id).map(m => `<option value="${m.id}" ${m.id === x.maquina_id ? "selected" : ""}>${esc(m.codigo)} · ${esc(m.nombre)}</option>`).join("")}</select></label>
        <label>Tipo<select id="mc_t">${TIPO_CITA.map(t => `<option ${t === (x.tipo || "Preventivo") ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
      <label>Qué se va a hacer<input id="mc_ti" required value="${esc(x.titulo || "")}" placeholder="Ej. REVISIÓN ANUAL DEL COMPRESOR"></label>
      <div class="three"><label>Empresa subcontratada<input id="mc_e" list="mc_el" value="${esc(x.empresa || "")}" placeholder="Vacío si lo hace el taller"><datalist id="mc_el">${empresas.map(e => `<option value="${esc(e)}">`).join("")}</datalist></label>
        <label>Persona de contacto<input id="mc_c" value="${esc(x.contacto || "")}"></label><label>Teléfono<input id="mc_tel" type="tel" value="${esc(x.telefono || "")}"></label></div>
      <div class="two"><label>Estado<select id="mc_es">${["Programada", "Confirmada"].map(s => `<option ${s === (x.estado || "Programada") ? "selected" : ""}>${s}</option>`).join("")}${x.estado && !["Programada", "Confirmada"].includes(x.estado) ? `<option selected>${esc(x.estado)}</option>` : ""}</select></label>
        <label>Coste previsto (€, sin IVA)<input id="mc_co" type="number" min="0" step="0.01" value="${x.coste_previsto ?? ""}"></label></div>
      <label>Notas<input id="mc_n" value="${esc(x.notas || "")}" placeholder="Ej. parar la máquina a las 8:00, traer filtros"></label>
      <div class="row"><button class="btn lime">Guardar</button><button type="button" class="btn ghost" id="mc_x2">Cancelar</button></div></form>`;
    panel.scrollIntoView({ block: "start", behavior: "smooth" });
    const $ = id => panel.querySelector("#" + id);
    $("mc_x").onclick = $("mc_x2").onclick = () => { panel.innerHTML = ""; };
    $("mc_f").onsubmit = async ev => {
      ev.preventDefault();
      const row = { fecha: $("mc_fe").value, hora: $("mc_h").value || null, hora_fin: $("mc_hf").value || null, maquina_id: +$("mc_m").value, tipo: $("mc_t").value,
        titulo: $("mc_ti").value.trim().toUpperCase(), empresa: $("mc_e").value.trim().toUpperCase() || null, contacto: $("mc_c").value.trim() || null, telefono: $("mc_tel").value.trim() || null,
        estado: $("mc_es").value, coste_previsto: $("mc_co").value === "" ? null : +$("mc_co").value, notas: $("mc_n").value.trim() || null };
      const r = x.id ? await sb.from("mant_citas").update({ ...row, updated_at: new Date().toISOString() }).eq("id", x.id) : await sb.from("mant_citas").insert({ ...row, creado_por: yo });
      if (r.error) return toast("No se pudo guardar: " + r.error.message);
      toast(x.id ? "Mantenimiento actualizado" : "Mantenimiento añadido al calendario");
      const ym = row.fecha.slice(0, 7);
      if (ym !== d.calIni) location.hash = "#/mant/cal/" + ym; else re();
    };
  };
  const ficha = id => {
    const x = d.citas.find(c => c.id === +id); if (!x) return;
    const m = M(x.maquina_id);
    panel.innerHTML = `<div class="card frm mu-pd" style="border-left:5px solid ${COL_CITA[x.tipo] || COL_CITA.Otros}"><div class="pj-top"><h2>${esc(x.titulo)}</h2><span class="pill ${x.estado === "Hecha" ? "ok" : x.estado === "Cancelada" ? "" : x.estado === "Confirmada" ? "info" : "warn"}">${esc(x.estado)}</span></div>
      <div class="mu-dl">
        <span>Cuándo</span><b>${esc(fLarga(x.fecha))}${x.hora ? " · " + esc(x.hora) + (x.hora_fin ? "–" + esc(x.hora_fin) : "") : ""}</b>
        <span>Máquina</span><b><a href="#/mant/m/${m.id}">${esc(m.codigo || "")} · ${esc(m.nombre || "")}</a></b>
        <span>Tipo</span><b>${esc(x.tipo)}</b>
        <span>Empresa</span><b>${esc(x.empresa || "Interno (taller)")}</b>
        ${x.contacto || x.telefono ? `<span>Contacto</span><b>${esc(x.contacto || "")}${x.telefono ? ` · <a href="tel:${esc(x.telefono.replace(/\s/g, ""))}">${esc(x.telefono)}</a>` : ""}</b>` : ""}
        ${x.coste_previsto != null ? `<span>Coste previsto</span><b>${eur(x.coste_previsto)}</b>` : ""}
        ${x.notas ? `<span>Notas</span><b>${esc(x.notas)}</b>` : ""}
        <span>Creado por</span><b>${esc(x.creado_por || "—")}</b>
      </div>
      <div class="row" style="flex-wrap:wrap">
        ${x.estado !== "Hecha" && x.estado !== "Cancelada" ? `<button class="btn lime" id="mc_ok">✓ Hecho · pasar al historial</button>${x.estado === "Programada" ? `<button class="btn ghost" data-est="Confirmada">Confirmado con la empresa</button>` : ""}` : ""}
        ${x.estado === "Hecha" ? `<span class="code">Registrado en el historial de la máquina.</span>` : ""}
        ${x.estado === "Cancelada" ? `<button class="btn ghost" data-est="Programada">Reactivar</button>` : ""}
      </div>
      <div class="row mu-pda"><button class="link" id="mc_ed">Editar</button>${x.estado !== "Cancelada" && x.estado !== "Hecha" ? `<button class="link" data-est="Cancelada">Cancelar cita</button>` : ""}<button class="link" id="mc_del">Eliminar</button><button class="link" id="mc_cx">Cerrar</button></div></div>`;
    panel.scrollIntoView({ block: "start", behavior: "smooth" });
    const $ = s => panel.querySelector(s);
    $("#mc_cx").onclick = () => { panel.innerHTML = ""; };
    $("#mc_ed").onclick = () => form(x);
    $("#mc_del").onclick = async ev => {
      const b = ev.currentTarget; if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = "¿Seguro? Pulsa otra vez para eliminar"; b.style.color = "var(--red)"; return; }
      const { error } = await sb.from("mant_citas").delete().eq("id", x.id); if (error) return toast("No se pudo eliminar: " + error.message); toast("Cita eliminada"); re();
    };
    panel.querySelectorAll("[data-est]").forEach(b => b.onclick = async () => { const { error } = await sb.from("mant_citas").update({ estado: b.dataset.est, updated_at: new Date().toISOString() }).eq("id", x.id); if (error) return toast(error.message); toast("Guardado"); re(); });
    const ok = $("#mc_ok"); if (ok) ok.onclick = async () => {
      ok.disabled = true;
      const a = await sb.from("mant_actuaciones").insert({ maquina_id: x.maquina_id, tipo: x.tipo, fecha: new Date(x.fecha + "T" + (x.hora || "09:00") + ":00").toISOString(), descripcion: x.titulo, proveedor: x.empresa, coste: x.coste_previsto, estado: "Cerrada", autor: yo || null }).select("id").single();
      if (a.error) { ok.disabled = false; return toast("No se pudo registrar: " + a.error.message); }
      await sb.from("mant_citas").update({ estado: "Hecha", actuacion_id: a.data.id, updated_at: new Date().toISOString() }).eq("id", x.id);
      toast("Hecho: registrado en el historial. Revisa el coste real y adjunta la factura desde la máquina."); re();
    };
  };
  const nb = $app.querySelector("#mc_new"); if (nb) nb.onclick = () => form();
  $app.querySelectorAll("[data-nd]").forEach(b => b.onclick = ev => { ev.stopPropagation(); form({ fecha: b.dataset.nd }); });
  $app.querySelectorAll("[data-cita]").forEach(b => b.onclick = () => ficha(b.dataset.cita));
  $app.querySelectorAll("[data-agenda]").forEach(b => b.onclick = () => { const t = d.pendPlan[+b.dataset.agenda]; form({ maquina_id: t.maq.id, tipo: tipoDeTarea(t.k), titulo: t.t.toUpperCase(), empresa: "ER".includes(t.k) && !/^(encargado|pendiente)/i.test(t.q || "") ? (t.q || "").toUpperCase() : "", notas: t.n || "", fecha: d.calIni === isoD(new Date()).slice(0, 7) ? isoD(new Date()) : `${d.calIni}-01` }); });
  const det = $app.querySelector(".mc-pend"); if (det) det.addEventListener("toggle", () => ss("mc_pend", det.open ? "1" : "0"));
}
function tablaAct(ctx, d, lista, conMaq) {
  const { esc } = ctx;
  if (!lista.length) return `<div class="card"><div class="empty">Sin actuaciones registradas.</div></div>`;
  return `<div class="card" style="overflow-x:auto"><table class="f tact" style="min-width:760px"><tr><th>Fecha</th>${conMaq ? "<th>Máquina</th>" : ""}<th>Tipo</th><th>Qué</th><th>Quién</th><th style="text-align:right">Coste</th><th>Docs</th><th></th></tr>
    ${lista.map(x => { const m = d.maq.find(k => k.id === x.maquina_id) || {}; const docs = d.docs.filter(k => k.actuacion_id === x.id); return `<tr>
      <td class="nw">${fdt(x.fecha)}</td>${conMaq ? `<td class="tmaq"><a href="#/mant/m/${m.id}">${esc(m.nombre || "")}</a></td>` : ""}<td class="nw">${pill(x.tipo)}${x.tipo === "Correctivo" && x.estado !== "Cerrada" ? ` <span class="pill bad">Abierta</span>` : ""}</td>
      <td>${esc(x.descripcion || "")}${x.parada ? ` <span class="code">· parada${x.horas_parada ? " " + x.horas_parada + " h" : ""}</span>` : ""}${x.proveedor ? `<div class="code">${esc(x.proveedor)}</div>` : ""}</td>
      <td class="code tquien">${esc(x.autor || "")}</td><td class="nw tcos">${eur(x.coste)}</td>
      <td>${docs.map(k => `<button class="link" data-doc="${esc(k.path)}" title="${esc(k.nombre)}">📎</button>`).join("")}${x.enlace_sp ? `<a href="${esc(x.enlace_sp)}" target="_blank" rel="noopener" title="SharePoint">↗</a>` : ""}</td>
      <td class="nw"><button class="link" data-edit="${x.id}">Editar</button></td></tr>`; }).join("")}</table></div>`;
}
function enganchaTabla(ctx, d, recarga) {
  ctx.$app.querySelectorAll("[data-doc]").forEach(b => b.onclick = () => abreDoc(ctx, b.dataset.doc));
  ctx.$app.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => formActuacion(ctx, d.maq, null, d.act.find(x => x.id === +b.dataset.edit), recarga));
}
function fichaMaq(ctx, d, id) {
  const { $app, esc, sb, toast } = ctx;
  const m = d.maq.find(x => x.id === id); if (!m) { $app.innerHTML = `<div class="empty">Máquina no encontrada.</div>`; return; }
  const e = estadoDe(m, d.act), acts = d.act.filter(x => x.maquina_id === id), docsF = d.docs.filter(k => k.maquina_id === id && !k.actuacion_id);
  const recarga = () => vMant(ctx, "m", id);
  // Pestañas de zona arriba (la de esta máquina activa) y, dentro, las máquinas de esa zona para saltar de una a otra
  const zonas = zonasDe(d), zm = m.zona || "Otros";
  const deZona = d.maq.filter(x => (x.activa || x.id === id) && (x.zona || "Otros") === zm);
  const strip = `<div class="mstrip" role="tablist">${deZona.map(x => `<a class="mchip ${x.id === id ? "on" : ""}" href="#/mant/m/${x.id}" role="tab"><b>${esc(x.codigo)}</b><span>${esc(x.nombre)}</span></a>`).join("")}</div>`;
  $app.innerHTML = cabMant(ctx, d, "maq") + `<div class="ftw mtw">${tabsZona(esc, zonas, zm)}<div class="fpanel">` + strip + `
  <h2 class="mq-h1">${esc(m.nombre)}</h2>
  <div class="code">${esc(m.codigo)} · ${esc(m.tipo || "")} · ${esc(m.zona || "")}${m.serie ? " · Serie " + esc(m.serie) : ""} · <a href="#/mant/nave/${encodeURIComponent(m.codigo || "")}">Ver en la nave</a></div>
  <div class="kgrid" style="margin-top:12px">
    <div class="card k kt"><b>${e.abiertas.length}</b><span>Averías abiertas</span></div>
    <div class="card k kt"><b>${eur(e.coste)}</b><span>Coste este año</span></div>
    <div class="card k kt"><b>${e.limT ? esc(e.limT[0].replace(/^Limpieza:? ?/, "")) : "—"}</b><span>Limpieza</span></div>
    <div class="card k kt"><b>${e.prevT ? esc(e.prevT[0].replace(/^Preventivo:? ?/, "")) : "—"}</b><span>Preventivo</span></div>
  </div>
  ${(() => {
    // Pestañas: cada bloque de información se elige arriba en lugar de bajar con el scroll
    const nWeb = Array.isArray(m.enlaces) ? m.enlaces.length : 0;
    const tabs = [["act", "Actuaciones", acts.length], ["plan", "Plan", planDe(m).length], ["car", "Características", ""], ["doc", "Documentación", nWeb + docsF.length]];
    const pan = {
      act: tablaAct(ctx, d, acts, false),
      plan: `${planDe(m).length ? `<div class="card"><h2>Tareas planificadas <span class="code">${planDe(m).length}</span></h2>${planDe(m).map(x => `<div class="ctask">${kdot(x.k)}<div class="ct-b"><b>${esc(x.t)}</b><span>${esc(FREQ_T[x.f] || x.f)}${mesesDe(x).length && mesesDe(x).length < 12 ? " · " + mesesDe(x).map(i => MES3[i - 1]).join(", ") : ""} · ${esc(x.q || "")}</span>${x.n ? `<small>${esc(x.n)}</small>` : ""}</div>${ptag(esc, x.b)}</div>`).join("")}<p class="hint" style="margin:10px 0 0">Propuesta pendiente de validar. Se ve junto al resto de máquinas en la pestaña <a href="#/mant/cal" style="color:var(--lime-d)">Calendario</a>.</p></div>` : `<div class="card"><div class="code">Sin tareas planificadas.</div></div>`}
      <div class="card"><h2>Avisos de la app</h2><p class="hint">Cada cuántos días avisa la app si nadie registra una limpieza o un preventivo de esta máquina.</p>
    <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <label class="frm" style="margin:0">Limpieza cada (días)<input id="mf_l" type="number" min="0" value="${m.limpieza_dias ?? ""}" style="width:120px"></label>
      <label class="frm" style="margin:0">Preventivo cada (días)<input id="mf_p" type="number" min="0" value="${m.preventivo_dias ?? ""}" style="width:120px"></label>
      <label class="frm" style="margin:0;flex:1;min-width:200px">Notas<input id="mf_n" value="${esc(m.notas || "")}"></label>
      <button class="btn sm" id="mf_ok">Guardar plan</button></div></div>`,
      car: `<div class="card"><h2>Características técnicas</h2>${m.caracteristicas ? `<div style="white-space:pre-line;line-height:1.55;max-width:900px">${esc(m.caracteristicas)}</div>` : `<div class="code">Sin características registradas.</div>`}</div>`,
      doc: `<div class="mdocs"><div class="card"><h2>Documentación en la web</h2><p class="hint">Manuales, catálogos y fichas del fabricante. Se abren en una pestaña nueva.</p>${nWeb ? m.enlaces.map(l => `<div class="crow"><a href="${esc(l.u)}" target="_blank" rel="noopener">↗ ${esc(l.t)}</a></div>`).join("") : `<div class="code">—</div>`}</div>
  <div class="card"><div class="pj-top"><h2>Documentación de la máquina</h2><label class="btn ghost sm" style="cursor:pointer">📎 Adjuntar<input id="mf_doc" type="file" accept="application/pdf,image/*" multiple hidden></label></div>
    <p class="hint">Manual, certificados, garantía, ficha técnica…</p>
    ${docsF.length ? docsF.map(k => `<div class="crow"><button class="link" data-doc="${esc(k.path)}">📎 ${esc(k.nombre)}</button><span class="code">${fdt(k.created_at)}</span></div>`).join("") : `<div class="code">—</div>`}</div></div>`
    };
    let on = "act"; try { on = sessionStorage.getItem("mant_tab") || "act"; } catch { }
    if (!pan[on]) on = "act";
    return `<div class="stabs" role="tablist">${tabs.map(([k, l, n]) => `<button type="button" class="${k === on ? "on" : ""}" role="tab" data-mt="${k}">${l}${n !== "" ? ` <span class="mtn">${n}</span>` : ""}</button>`).join("")}</div>
    ${tabs.map(([k]) => `<div data-mp="${k}" ${k === on ? "" : "hidden"}>${pan[k]}</div>`).join("")}`;
  })()}</div></div>`;
  $app.querySelectorAll(".mzt [data-z]").forEach(b => b.onclick = () => { ss("mant_zona", b.dataset.z); location.hash = "#/mant"; });
  { const on = $app.querySelector(".mchip.on"); if (on) on.scrollIntoView({ block: "nearest", inline: "center" }); }
  $app.querySelector("#mnew").onclick = () => formActuacion(ctx, d.maq, id, null, recarga);
  $app.querySelector("#mf_ok").onclick = async () => { const v = s => $app.querySelector(s).value; const r = await sb.from("maquinas").update({ limpieza_dias: v("#mf_l") === "" ? null : +v("#mf_l"), preventivo_dias: v("#mf_p") === "" ? null : +v("#mf_p"), notas: v("#mf_n").trim() || null }).eq("id", id); toast(r.error ? r.error.message : "Plan guardado"); if (!r.error) recarga(); };
  $app.querySelector("#mf_doc").onchange = async ev => { try { const n = await subeDocs(ctx, [...ev.target.files], id, null); toast(`${n} documento${n > 1 ? "s" : ""} subido${n > 1 ? "s" : ""}`); recarga(); } catch (e) { toast("No se pudo subir: " + e.message); } };
  $app.querySelectorAll("[data-mt]").forEach(t => t.onclick = () => {
    const k = t.dataset.mt; try { sessionStorage.setItem("mant_tab", k); } catch { }
    $app.querySelectorAll("[data-mt]").forEach(x => x.classList.toggle("on", x === t));
    $app.querySelectorAll("[data-mp]").forEach(p => p.hidden = p.dataset.mp !== k);
  });
  enganchaTabla(ctx, d, recarga);
}

// ---------- Pantalla del QR de la máquina (cualquier usuario) ----------
export async function vMaqQR(ctx, codigo) {
  const { $app, esc, sb, toast, can, S } = ctx;
  $app.innerHTML = `<div class="loading">Cargando…</div>`;
  const { data: m } = await sb.from("maquinas").select("*").eq("codigo", (codigo || "").toUpperCase()).maybeSingle();
  if (!m) { $app.innerHTML = `<div class="empty">No encuentro la máquina ${esc(codigo || "")}.</div>`; return; }
  const est = await sb.rpc("estado_maquina", { mid: m.id });
  const s = (est.data && est.data[0]) || {};
  const autor = (S.perfilReal || S.perfil || {}).nombre || S.user.email.split("@")[0];
  const reg = async row => { const r = await sb.from("mant_actuaciones").insert({ maquina_id: m.id, autor, ...row }); if (r.error) return toast("No se pudo guardar: " + r.error.message); return true; };
  $app.innerHTML = `<div style="max-width:460px;margin:0 auto;display:flex;flex-direction:column;gap:12px">
    <div class="card"><div class="code" style="letter-spacing:.1em;font-weight:600">MÁQUINA · ${esc(m.codigo)}</div><b style="font-size:24px">${esc(m.nombre)}</b>
      <div class="code">${esc(m.tipo || "")}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${s.abiertas ? `<span class="pill bad">${s.abiertas} avería${s.abiertas > 1 ? "s" : ""} abierta${s.abiertas > 1 ? "s" : ""}</span>` : `<span class="pill ok">En servicio</span>`}
      <span class="pill">${s.ultima_limpieza ? "Última limpieza: " + fdt(s.ultima_limpieza) : "Sin limpiezas registradas"}</span></div></div>
    <b style="padding:0 4px">¿Qué has hecho?</b>
    <button class="btn lime" id="qlim" style="height:76px;font-size:19px;font-weight:700">✓ Limpieza hecha</button>
    <button class="btn ghost" id="qave" style="height:64px;font-size:17px;font-weight:700;border:2px solid #D37B3E">⚠ Avería o problema</button>
    ${can("mant") ? `<button class="btn ghost" id="qman" style="height:56px;font-weight:700">Mantenimiento / revisión (con coste y factura)</button><a class="link" href="#/mant/m/${m.id}" style="text-align:center">Ver ficha e historial</a>` : ""}
    <form id="qf" class="card frm" hidden><b>Avería · ¿qué pasa?</b><input id="q_d" placeholder="Ej. El cabezal no arranca" required>
      <div class="row" style="gap:8px"><button type="button" class="btn ghost" data-par="" style="flex:1">Sigue funcionando</button><button type="button" class="btn" data-par="1" style="flex:1;background:#E62643;border:0">Máquina parada</button></div>
      <p class="hint">Se avisa a Said y Oscar. El coste y la reparación los completan ellos.</p></form>
  </div>`;
  $app.querySelector("#qlim").onclick = async ev => { ev.currentTarget.disabled = true; if (await reg({ tipo: "Limpieza", descripcion: "LIMPIEZA", estado: "Cerrada" })) { toast("Limpieza registrada ✓"); vMaqQR(ctx, codigo); } };
  $app.querySelector("#qave").onclick = () => { $app.querySelector("#qf").hidden = false; $app.querySelector("#q_d").focus(); };
  $app.querySelectorAll("[data-par]").forEach(b => b.onclick = async () => { const t = $app.querySelector("#q_d").value.trim(); if (!t) return toast("Escribe qué pasa"); if (await reg({ tipo: "Correctivo", descripcion: t.toUpperCase(), parada: !!b.dataset.par, estado: "Abierta" })) { toast("Avería registrada: se avisa al encargado"); vMaqQR(ctx, codigo); } });
  const qm = $app.querySelector("#qman"); if (qm) qm.onclick = async () => { const d = await datos(sb); formActuacion(ctx, d.maq, m.id, null, () => vMaqQR(ctx, codigo)); };
}

// ---------- Bloque de costes para Panel › Dirección ----------
export async function bloqueDireccion(ctx, el, mes) {
  const { sb, esc } = ctx;
  if (!el) return;
  const y = mes.slice(0, 4);
  const [a, m] = await Promise.all([sb.from("mant_actuaciones").select("maquina_id,tipo,fecha,coste,parada,horas_parada,estado").gte("fecha", y + "-01-01").lte("fecha", y + "-12-31T23:59:59"), sb.from("maquinas").select("id,nombre")]);
  if (a.error) { el.innerHTML = ""; return; }
  const M = new Map((m.data || []).map(x => [x.id, x.nombre])), L = a.data || [];
  const delMes = L.filter(x => String(x.fecha).startsWith(mes)), suma = rs => rs.reduce((s, x) => s + (+x.coste || 0), 0);
  const porTipo = TIPOS.map(t => [t, suma(L.filter(x => x.tipo === t))]).filter(x => x[1] > 0);
  const tA = suma(L), porMaq = [...new Set(L.map(x => x.maquina_id))].map(id => [M.get(id) || "—", suma(L.filter(x => x.maquina_id === id)), L.filter(x => x.maquina_id === id && x.tipo === "Correctivo").length]).sort((p, q) => q[1] - p[1]);
  const COL = { Limpieza: "#1DCAD3", Preventivo: "#93D500", Correctivo: "#D37B3E", "Revisión": "#9AA5AE", Otros: "#7C6BB0" };
  el.innerHTML = `<h2 style="margin:18px 2px 8px">Mantenimiento</h2>
  <div class="kgrid">
    <div class="card k kt"><b>${eur(suma(delMes))}</b><span>Coste del mes</span></div>
    <div class="card k kt"><b>${eur(tA)}</b><span>Coste del año ${y}</span></div>
    <div class="card k kt"><b>${delMes.filter(x => x.tipo === "Correctivo").length}</b><span>Averías del mes</span></div>
    <div class="card k kt"><b>${delMes.reduce((s, x) => s + (x.parada ? +x.horas_parada || 0 : 0), 0).toLocaleString("es-ES")} h</b><span>Horas de máquina parada (mes)</span></div>
  </div>
  <div class="card"><h2>Coste por tipo y máquina <small class="code">año ${y}</small></h2>
    ${tA ? `<div style="display:flex;height:20px;border-radius:999px;overflow:hidden;margin:6px 0">${porTipo.map(([t, v]) => `<div title="${t}" style="width:${v / tA * 100}%;background:${COL[t]}"></div>`).join("")}</div>
    <div class="row" style="gap:14px;flex-wrap:wrap;font-size:13px">${porTipo.map(([t, v]) => `<span><b style="color:${COL[t]}">■</b> ${t} ${eur(v)}</span>`).join("")}</div>
    <table class="f" style="margin-top:8px"><tr><th>Máquina</th><th style="text-align:right">Averías</th><th style="text-align:right">Coste</th></tr>${porMaq.map(([n, v, k]) => `<tr><td>${esc(n)}</td><td style="text-align:right">${k}</td><td style="text-align:right"><b>${eur(v)}</b></td></tr>`).join("")}</table>`
    : `<div class="empty">Aún no hay costes de mantenimiento registrados este año.</div>`}
  </div>`;
}
