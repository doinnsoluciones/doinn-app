// Panel › Acuerdos: lo que sale de la reunión diaria. Lo ve todo el mundo; lo gestionan quienes asisten a la reunión.
const V = new URL(import.meta.url).search;
const L = await import("./reunion-lib.js" + V);
const falta = e => !!e && /does not exist|schema cache|42P01|PGRST20[45]|Could not find/i.test((e.message || "") + (e.code || ""));

export async function vAcuerdos(ctx) {
  const { $app, S, sb, esc, fd, toast } = ctx;
  const gestiona = L.puedeReunion(S), esSuper = !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);
  const autor = (S.perfilReal && S.perfilReal.nombre) || (S.perfil && S.perfil.nombre) || S.user.email.split("@")[0];
  const hoy = L.isoLocal(), P = new Map(S.proyectos.map(p => [p.id, p]));
  $app.innerHTML = `<div class="loading">Cargando acuerdos…</div>`;
  const [r, ase] = await Promise.all([sb.from("acuerdos").select("*").order("creado", { ascending: false }).limit(500), sb.from("reunion_asistentes").select("nombre").order("orden")]);
  if (falta(r.error)) { $app.innerHTML = `${L.pnav(S, "acuerdos")}<div class="card">Faltan las tablas de la reunión.</div>`; return; }
  if (r.error) { $app.innerHTML = `<div class="empty">${esc(r.error.message)}</div>`; return; }
  let A = (r.data || []).filter(a => a.origen !== "personal"), filtro = "abiertos", resp = "";
  const nombres = (ase.data || []).map(a => a.nombre), nombresOrg = L.nombresOrg(S);
  const act = S.proyectos.filter(p => p.estado !== "Cerrado" && !p.archivado);
  const orden = { vencido: 0, hoy: 1, abierto: 2 };
  const pinta = () => {
    const est = a => L.estadoAcuerdo(a, hoy);
    const cartera = A.filter(a => a.estado === "reserva");
    const abiertos = A.filter(a => a.estado === "abierto"), venc = abiertos.filter(a => est(a) === "vencido");
    const resps = [...new Set(A.map(a => a.responsable).filter(Boolean))].sort((x, y) => x.localeCompare(y, "es"));
    let l = A.filter(a => (filtro === "todos" || (filtro === "abiertos" ? a.estado === "abierto" : ["hecho", "descartado"].includes(a.estado))) && (!resp || a.responsable === resp));
    l = filtro === "abiertos" ? l.sort((x, y) => (orden[est(x)] - orden[est(y)]) || (x.fecha_limite || "9").localeCompare(y.fecha_limite || "9")) : l;
    const pill = a => { const e = est(a); return `<span class="pill ${e === "vencido" ? "bad" : e === "hoy" ? "warn" : e.startsWith("hecho") ? "ok" : ""}">${esc(e)}</span>`; };
    $app.innerHTML = `${L.pnav(S, "acuerdos")}
      <div class="kgrid"><div class="card k kt"><b>${abiertos.length}</b><span>Acuerdos abiertos</span></div><div class="card k kt ${venc.length ? "badc" : "okc"}"><b>${venc.length}</b><span>Vencidos</span></div><div class="card k kt"><b>${cartera.length}</b><span>En cartera</span></div></div>
      <div class="card"><div class="pj-top"><h2>Acuerdos del pulso de fábrica</h2><div class="rn-ch" style="display:flex;gap:6px;flex-wrap:wrap">
        ${[["abiertos", "Abiertos"], ["cartera", `Cartera (${cartera.length})`], ["cerrados", "Cerrados"], ["todos", "Todos"]].map(([k, t]) => `<button class="chip sm ${filtro === k ? "on" : ""}" data-f="${k}">${t}</button>`).join("")}
        <select id="ac_r" aria-label="Responsable"><option value="">Todos los responsables</option>${resps.map(x => `<option ${x === resp ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></div></div>
      ${filtro === "cartera" ? L.carteraHTML(cartera.filter(a => !resp || a.responsable === resp), { esc, fd, P, edita: gestiona, lim: "", nombres, abierta: true }) : l.length ? `<div style="overflow-x:auto"><table class="f"><tr><th>Acuerdo</th><th>Responsable</th><th>Implicados</th><th>Proyecto</th><th title="Cuando se creó la acción o se lanzó al equipo">Inicio</th><th title="Cuándo tiene que estar hecho">Fecha objetivo</th><th>Estado</th>${gestiona ? "<th></th>" : ""}</tr>
      ${l.map(a => { const p = P.get(a.proyecto_id); return `<tr><td><b>${esc(a.texto)}</b>${a.cerrado_en ? `<div class="code">cerrado ${fd(a.cerrado_en)}</div>` : ""}</td><td>${esc(a.responsable || "—")}</td><td>${esc((a.implicados || []).join(", ") || "—")}</td><td>${p ? `<a href="#/p/${p.id}">${esc(p.nombre)}</a>` : "—"}</td><td>${a.creado ? fd(a.creado) : "—"}</td><td>${a.fecha_limite ? fd(a.fecha_limite) : "—"}</td><td>${pill(a)}</td>
        ${gestiona ? `<td style="white-space:nowrap"><button class="btn ghost sm" data-ed="${a.id}">Editar</button> ${a.estado === "reserva" ? `<button class="btn sm" data-a="${a.id}" data-e="abierto">Activar</button>` : a.estado === "abierto" ? `<button class="btn lime sm" data-a="${a.id}" data-e="hecho">Hecho</button> <button class="btn ghost sm" data-a="${a.id}" data-e="descartado">Descartar</button>` : `<button class="btn ghost sm" data-a="${a.id}" data-e="abierto">Reabrir</button>`}${esSuper ? ` <button class="btn ghost sm" data-x="${a.id}" aria-label="Eliminar">Eliminar</button>` : ""}</td>` : ""}</tr>`; }).join("")}</table></div><p class="hint"><b>Inicio</b>: el día en que se crea la acción o se lanza al equipo desde la cartera. <b>Fecha objetivo</b>: el día en que tiene que estar hecha; si pasa sin cerrarse, sale como vencida.</p>` : `<p class="hint">No hay acuerdos con este filtro.</p>`}
      ${gestiona ? `<form class="rn-form" id="ac_f" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:12px"><input id="ac_t" placeholder="Nuevo acuerdo (una acción concreta)" required maxlength="200" style="grid-column:1/-1">
        <input id="ac_re" list="ac_rl" placeholder="Responsable"><datalist id="ac_rl">${nombres.map(n => `<option value="${esc(n)}">`).join("")}</datalist>
        ${L.impHTML(esc, nombresOrg)}
        <label class="code ac-fo">Fecha objetivo <input id="ac_d" type="date"></label><select id="ac_p"><option value="">Proyecto (opcional)</option>${act.map(p => `<option value="${p.id}">${esc(p.codigo || "")} · ${esc(p.nombre)}</option>`).join("")}</select>
        ${L.carteraCheck()}
        <button class="btn" type="submit">Añadir acuerdo</button></form>` : `<p class="hint">Vista de consulta. Los acuerdos los gestionan quienes asisten al pulso.</p>`}</div>`;
    $app.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filtro = b.dataset.f; pinta(); });
    const sr = $app.querySelector("#ac_r"); if (sr) sr.onchange = () => { resp = sr.value; pinta(); };
    $app.querySelectorAll("[data-a]").forEach(b => b.onclick = async () => {
      const id = +b.dataset.a, e = b.dataset.e, c = { estado: e, cerrado_en: e === "abierto" ? null : hoy, actualizado: new Date().toISOString() };
      if ((A.find(a => a.id === id) || {}).estado === "reserva") c.creado = hoy; // activar desde la cartera
      const { error } = await sb.from("acuerdos").update(c).eq("id", id);
      if (error) return toast("No se pudo guardar: " + error.message);
      A = A.map(a => a.id === id ? { ...a, ...c } : a); pinta();
    });
    $app.querySelectorAll("[data-x]").forEach(b => b.onclick = async () => {
      if (!confirm("¿Eliminar este acuerdo? No se puede deshacer.")) return;
      const id = +b.dataset.x, { error } = await sb.from("acuerdos").delete().eq("id", id);
      if (error) return toast("No se pudo eliminar: " + error.message);
      A = A.filter(a => a.id !== id); pinta();
    });
    L.bindEditar($app, () => A, { sb, esc, fd, nombres, nombresOrg, proyectos: act, toast, onOk: (id, c) => { A = A.map(a => a.id === id ? { ...a, ...c } : a); pinta(); } });
    const ct = $app.querySelector(".rn-cart");
    if (ct) L.carteraBind(ct, { sb, hoy, toast, onCambio: (id, c) => { A = A.map(a => a.id === id ? { ...a, ...c } : a); pinta(); } });
    const f = $app.querySelector("#ac_f");
    if (f) L.impBind(f, esc, nombresOrg);
    if (f) f.onsubmit = async ev => {
      ev.preventDefault();
      const texto = f.querySelector("#ac_t").value.trim(); if (!texto) return;
      const fila = L.filaCartera({ texto, responsable: f.querySelector("#ac_re").value.trim() || null, fecha_limite: f.querySelector("#ac_d").value || null, proyecto_id: +f.querySelector("#ac_p").value || null, implicados: L.impLee(f), creado: hoy, autor }, f, hoy);
      const { data, error } = await sb.from("acuerdos").insert(fila).select().single();
      if (error) return toast("No se pudo guardar el acuerdo: " + error.message);
      A = [data, ...A]; pinta();
    };
  };
  pinta();
}
