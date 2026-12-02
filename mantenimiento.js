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

// ---------- Pantalla principal (menú ⋯ › Mantenimiento) ----------
export async function vMant(ctx, sub, id) {
  const { $app, esc, can, sb, toast } = ctx;
  if (!can("mant")) { $app.innerHTML = `<div class="empty">Mantenimiento lo gestionan el encargado y el team leader. Para registrar una limpieza o avería, escanea el QR de la máquina.</div>`; return; }
  $app.innerHTML = `<div class="loading">Cargando…</div>`;
  let d; try { d = await datos(sb); } catch (e) { $app.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (sub === "m" && id) return fichaMaq(ctx, d, +id);
  const recarga = () => vMant(ctx, sub, id);
  const zonas = [...new Set(d.maq.map(m => m.zona || "Otros"))];
  const abiertas = d.act.filter(x => x.tipo === "Correctivo" && x.estado !== "Cerrada");
  const vista = sub === "historial" ? "historial" : "maquinas";
  const tarjeta = m => { const e = estadoDe(m, d.act); const borde = e.abiertas.length ? "border:2px solid #D37B3E" : ""; return `
    <a class="card" href="#/mant/m/${m.id}" style="display:flex;flex-direction:column;gap:6px;text-decoration:none;${borde}">
      <div class="pj-top"><b style="font-size:16px">${esc(m.nombre)}</b><span class="code nw">${esc(m.codigo)}</span></div>
      <div class="code">${esc(m.tipo || m.categoria)}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">
        ${e.abiertas.length ? `<span class="pill bad">${e.abiertas.length} avería${e.abiertas.length > 1 ? "s" : ""} abierta${e.abiertas.length > 1 ? "s" : ""}</span>` : `<span class="pill ok">En servicio</span>`}
        ${e.limT ? `<span class="pill ${e.limT[1]}">${e.limT[0]}</span>` : ""}${e.prevT ? `<span class="pill ${e.prevT[1]}">${e.prevT[0]}</span>` : ""}
      </div>
      <div class="code">Coste este año: <b>${eur(e.coste)}</b></div>
    </a>`; };
  $app.innerHTML = `
  <div class="pnav"><div class="seg2"><a class="${vista === "maquinas" ? "on" : ""}" href="#/mant">Máquinas e instalaciones</a><a class="${vista === "historial" ? "on" : ""}" href="#/mant/historial">Historial</a></div>
    <div class="row" style="gap:8px"><a class="btn ghost sm" target="_blank" rel="noopener" href="${urlQR(d.maq.filter(m => m.activa && m.num > 0))}">Imprimir QR de máquinas</a><button class="btn lime sm" id="mnew">+ Registrar actuación</button></div></div>
  ${abiertas.length ? `<div class="card avisos" style="border-color:#E62643">${abiertas.map(x => { const m = d.maq.find(k => k.id === x.maquina_id) || {}; return `<div>⚠ <a href="#/mant/m/${m.id}"><b>${esc(m.nombre || "")}</b></a> · ${esc(x.descripcion || "avería")} · ${fdt(x.fecha)}${x.parada ? " · <b>parada</b>" : ""}${x.autor ? " · " + esc(x.autor) : ""}</div>`; }).join("")}</div>` : ""}
  ${vista === "maquinas" ? zonas.map(z => `<h2 style="margin:14px 2px 8px">${esc(z)}</h2><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px">${d.maq.filter(m => (m.zona || "Otros") === z && m.activa).map(tarjeta).join("")}</div>`).join("")
    : tablaAct(ctx, d, d.act.slice(0, 200), true)}`;
  $app.querySelector("#mnew").onclick = () => formActuacion(ctx, d.maq, null, null, recarga);
  enganchaTabla(ctx, d, recarga);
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
  $app.innerHTML = `
  <a class="link" href="#/mant">‹ Mantenimiento</a>
  <h1 style="margin:6px 0">${esc(m.nombre)}<span style="color:var(--lime)">_</span></h1>
  <div class="code">${esc(m.codigo)} · ${esc(m.tipo || "")} · ${esc(m.zona || "")}${m.serie ? " · Serie " + esc(m.serie) : ""}${m.notas ? " · " + esc(m.notas) : ""}</div>
  <div class="kgrid" style="margin-top:12px">
    <div class="card k kt"><b>${e.abiertas.length}</b><span>Averías abiertas</span></div>
    <div class="card k kt"><b>${eur(e.coste)}</b><span>Coste este año</span></div>
    <div class="card k kt"><b>${e.limT ? esc(e.limT[0].replace(/^Limpieza:? ?/, "")) : "—"}</b><span>Limpieza</span></div>
    <div class="card k kt"><b>${e.prevT ? esc(e.prevT[0].replace(/^Preventivo:? ?/, "")) : "—"}</b><span>Preventivo</span></div>
  </div>
  ${(() => {
    // Pestañas: cada bloque de información se elige arriba en lugar de bajar con el scroll
    const nWeb = Array.isArray(m.enlaces) ? m.enlaces.length : 0;
    const tabs = [["act", "Actuaciones", acts.length], ["plan", "Plan", ""], ["car", "Características", ""], ["doc", "Documentación", nWeb + docsF.length]];
    const pan = {
      act: `<div class="pnav" style="margin:0 0 8px"><h2 style="margin:0">Actuaciones</h2><button class="btn lime sm" id="mnew">+ Registrar actuación</button></div>${tablaAct(ctx, d, acts, false)}`,
      plan: `<div class="card"><h2>Plan de mantenimiento</h2>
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
    return `<div class="ftw mqtabs"><div class="ftabs" role="tablist">${tabs.map(([k, l, n]) => `<button type="button" class="ftab ${k === on ? "on" : ""}" role="tab" data-mt="${k}">${l}${n !== "" ? ` <span class="mtn">${n}</span>` : ""}</button>`).join("")}</div>
    <div class="fpanel">${tabs.map(([k]) => `<div data-mp="${k}" ${k === on ? "" : "hidden"}>${pan[k]}</div>`).join("")}</div></div>`;
  })()}`;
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
    <div class="card"><div class="code" style="letter-spacing:.1em;font-weight:700">MÁQUINA · ${esc(m.codigo)}</div><b style="font-size:24px">${esc(m.nombre)}</b>
      <div class="code">${esc(m.tipo || "")}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px">${s.abiertas ? `<span class="pill bad">${s.abiertas} avería${s.abiertas > 1 ? "s" : ""} abierta${s.abiertas > 1 ? "s" : ""}</span>` : `<span class="pill ok">En servicio</span>`}
      <span class="pill">${s.ultima_limpieza ? "Última limpieza: " + fdt(s.ultima_limpieza) : "Sin limpiezas registradas"}</span></div></div>
    <b style="padding:0 4px">¿Qué has hecho?</b>
    <button class="btn lime" id="qlim" style="height:76px;font-size:19px;font-weight:800">✓ Limpieza hecha</button>
    <button class="btn ghost" id="qave" style="height:64px;font-size:17px;font-weight:800;border:2px solid #D37B3E">⚠ Avería o problema</button>
    ${can("mant") ? `<button class="btn ghost" id="qman" style="height:56px;font-weight:800">Mantenimiento / revisión (con coste y factura)</button><a class="link" href="#/mant/m/${m.id}" style="text-align:center">Ver ficha e historial</a>` : ""}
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
