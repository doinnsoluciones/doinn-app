// Horas extra: parte diario (encargado y team leader) y KPIs de Dirección (solo SuperAdmin real)
// Solo taller y externos. Se pagan: no hay compensación ni coste por ahora.
const iso = d => d.toLocaleDateString("sv-SE");
const pd = s => new Date(s + "T00:00:00");
const suma = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const AUS = { VA: "Vacaciones", BA: "Baja", LIC: "Permiso", ND: "No disponible" };
const nf = n => (Math.round(n * 10) / 10).toLocaleString("es-ES", { maximumFractionDigits: 1 });
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const esDireccion = S => !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);

// ---------- Parte diario ----------
export async function vHoras(ctx, dia) {
  const { $app, S, sb, esc, toast, can } = ctx;
  if (!can("horasExtra")) { $app.innerHTML = `<div class="empty">Las horas extra las apuntan el encargado y el team leader.</div>`; return; }
  const hoy = iso(new Date());
  dia = /^\d{4}-\d{2}-\d{2}$/.test(dia || "") ? dia : hoy;
  const larga = pd(dia).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
  if (ctx.cabNav) ctx.cabNav({ label: larga.charAt(0).toUpperCase() + larga.slice(1), prev: `#/plan/horas/${suma(dia, -1)}`, next: `#/plan/horas/${suma(dia, 1)}`, hoy: "#/plan/horas" });
  $app.innerHTML = `<div class="loading">Cargando…</div>`;
  const [he, prev, jo, as] = await Promise.all([
    sb.from("horas_extra").select("*").eq("fecha", dia),
    sb.from("horas_extra").select("operario_id,fecha,horas").lt("fecha", dia).gte("fecha", suma(dia, -14)).order("fecha", { ascending: false }),
    sb.from("jornadas").select("operario_id,codigo,proyecto_id").eq("fecha", dia),
    sb.from("asignaciones").select("operario_id,proyecto_id,fase,fecha_inicio,fecha_fin").lte("fecha_inicio", dia).gte("fecha_fin", dia),
  ]);
  if (he.error) { $app.innerHTML = `<div class="empty">${esc(he.error.message)}</div>`; return; }
  const P = new Map(S.proyectos.map(p => [p.id, p]));
  const gente = S.operarios.filter(o => o.activo !== false && (o.grupo === "Taller" || o.grupo === "Externos"))
    .sort((a, b) => (a.grupo === b.grupo ? 0 : a.grupo === "Taller" ? -1 : 1) || a.nombre.localeCompare(b.nombre, "es"));
  const H = new Map(he.data.map(r => [r.operario_id, +r.horas]));
  const ult = prev.data && prev.data.length ? prev.data[0].fecha : null;
  const deUlt = ult ? prev.data.filter(r => r.fecha === ult) : [];
  const fila = o => {
    const j = (jo.data || []).find(x => x.operario_id === o.id), a = (as.data || []).find(x => x.operario_id === o.id);
    const aus = j && AUS[j.codigo];
    const pid = (j && j.proyecto_id) || (a && a.proyecto_id) || null;
    const dond = aus ? aus : pid && P.get(pid) ? `${a && a.fase ? a.fase + " · " : ""}${P.get(pid).nombre}` : "Fábrica";
    return { o, aus, pid, dond };
  };
  const filas = gente.map(fila);
  const est = new Map(filas.map(f => [f.o.id, H.get(f.o.id) || 0]));
  const total = () => { let t = 0, n = 0; est.forEach(v => { if (v > 0) { t += v; n++; } }); return [t, n]; };
  const pinta = () => {
    const [t, n] = total();
    $app.innerHTML = `
    <div class="pnav"><div class="seg2"><a href="#/plan/proyectos">Proyectos</a><a href="#/plan/personal">Recursos</a><a class="on" href="#/plan/horas/${dia}">Horas</a>${can("stats") ? `<a href="#/plan/stats">Estadísticas</a>` : ""}</div></div>
    <div style="max-width:640px;margin:0 auto">
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <a class="btn ghost" href="#/plan/horas/${suma(dia, -1)}" aria-label="Día anterior" style="min-width:44px">‹</a>
        <div style="text-align:center"><b style="font-size:17px">${esc(larga)}</b><div class="code">${dia === hoy ? "Hoy · " : ""}horas extra del día</div></div>
        <a class="btn ghost" href="#/plan/horas/${suma(dia, 1)}" aria-label="Día siguiente" style="min-width:44px">›</a>
      </div>
      <div class="ayuda" style="margin:10px 0 0">⏱ <b>Solo se apuntan las horas extra</b> (lo que se trabaja por encima de la jornada normal), no la jornada completa.</div>
      <div class="row" style="gap:8px;margin:10px 0">
        <button class="btn ghost" id="hcop" style="flex:1" ${deUlt.length ? "" : "disabled"}>${deUlt.length ? `Copiar del ${pd(ult).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })}` : "Nada que copiar"}</button>
        <button class="btn ghost" id="hcero" style="flex:1">Poner todo a 0</button>
      </div>
      <div class="card" style="padding:0">
        ${filas.map(f => { const v = est.get(f.o.id); return `<div class="crow" style="padding:10px 14px;gap:10px;align-items:center${f.aus ? ";opacity:.55" : ""}">
          <div style="flex:1;min-width:0"><b>${esc(f.o.nombre)}</b><div class="code">${f.o.grupo === "Externos" ? "Externo · " : ""}${esc(f.dond)}</div></div>
          ${f.aus && !v ? `<span class="code">No cuenta</span>` : `<button class="btn ghost" data-m="${f.o.id}" aria-label="Quitar media hora" style="width:44px;height:44px;padding:0;font-size:20px">−</button>
          <b data-v="${f.o.id}" style="width:44px;text-align:center;font-size:20px;${v ? "" : "color:var(--muted2)"}">${nf(v)}</b>
          <button class="btn lime" data-p="${f.o.id}" aria-label="Sumar media hora" style="width:44px;height:44px;padding:0;font-size:20px">+</button>`}
        </div>`; }).join("") || `<div class="empty">No hay personas de taller ni externos activas.</div>`}
      </div>
      <p class="hint">Tramos de media hora. El proyecto de cada persona sale de Planificación (o «Fábrica»). Solo taller y externos.</p>
      <div class="card" style="position:sticky;bottom:calc(70px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:12px">
        <div style="flex:1"><div class="code">Total del día</div><b id="htot" style="font-size:20px">${nf(t)} h · ${n} persona${n === 1 ? "" : "s"}</b></div>
        <button class="btn" id="hgua" style="height:52px;padding:0 26px;font-size:16px">Guardar</button>
      </div>
    </div>`;
    const tot = () => { const [t2, n2] = total(); $app.querySelector("#htot").textContent = `${nf(t2)} h · ${n2} persona${n2 === 1 ? "" : "s"}`; };
    const pon = (id, v) => { v = Math.max(0, Math.min(16, Math.round(v * 2) / 2)); est.set(id, v); const b = $app.querySelector(`[data-v="${id}"]`); if (b) { b.textContent = nf(v); b.style.color = v ? "" : "var(--muted2)"; } tot(); };
    $app.querySelectorAll("[data-p]").forEach(b => b.onclick = () => pon(+b.dataset.p, est.get(+b.dataset.p) + 0.5));
    $app.querySelectorAll("[data-m]").forEach(b => b.onclick = () => pon(+b.dataset.m, est.get(+b.dataset.m) - 0.5));
    $app.querySelector("#hcero").onclick = () => est.forEach((_, id) => pon(id, 0));
    const cp = $app.querySelector("#hcop"); if (cp) cp.onclick = () => { deUlt.forEach(r => { if (est.has(r.operario_id) && !filas.find(f => f.o.id === r.operario_id).aus) pon(r.operario_id, +r.horas); }); toast("Copiado: revisa y pulsa Guardar"); };
    $app.querySelector("#hgua").onclick = async ev => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = "Guardando…";
      const autor = (S.perfilReal && S.perfilReal.nombre) || (S.perfil && S.perfil.nombre) || S.user.email.split("@")[0];
      const ahora = new Date().toISOString();
      const up = filas.filter(f => est.get(f.o.id) > 0).map(f => ({ operario_id: f.o.id, fecha: dia, horas: est.get(f.o.id), proyecto_id: f.pid, autor, actualizado: ahora }));
      const borra = filas.filter(f => !(est.get(f.o.id) > 0) && H.has(f.o.id)).map(f => f.o.id);
      let error = null;
      if (up.length) error = (await sb.from("horas_extra").upsert(up)).error;
      if (!error && borra.length) error = (await sb.from("horas_extra").delete().eq("fecha", dia).in("operario_id", borra)).error;
      if (error) { b.disabled = false; b.textContent = "Guardar"; return toast("No se pudo guardar: " + error.message); }
      toast(`Guardado: ${nf(total()[0])} h`); vHoras(ctx, dia);
    };
  };
  pinta();
}

// ---------- Panel › Dirección (solo Rafa Radillo y Rafa Villar: SuperAdmin real) ----------
export async function vDireccion(ctx, mes) {
  const { $app, S, sb, esc } = ctx;
  if (!esDireccion(S)) { $app.innerHTML = `<div class="empty">Este panel es solo para dirección.</div>`; return; }
  const hoy = new Date();
  mes = /^\d{4}-\d{2}$/.test(mes || "") ? mes : iso(hoy).slice(0, 7);
  const [y, m] = mes.split("-").map(Number);
  const mesDe = (yy, mm) => `${yy}-${String(mm).padStart(2, "0")}`;
  const ant = m === 1 ? mesDe(y - 1, 12) : mesDe(y, m - 1), sig = m === 12 ? mesDe(y + 1, 1) : mesDe(y, m + 1);
  const meses = []; for (let i = 11; i >= 0; i--) { const d = new Date(y, m - 1 - i, 1); meses.push(mesDe(d.getFullYear(), d.getMonth() + 1)); }
  const desde = meses[0] + "-01", hasta = iso(new Date(y, m, 0));
  const nomMes = new Date(y, m - 1, 1).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  if (ctx.cabNav) ctx.cabNav({ label: nomMes.charAt(0).toUpperCase() + nomMes.slice(1), prev: `#/panel/direccion/${ant}`, next: `#/panel/direccion/${sig}`, hoy: "#/panel/direccion" });
  $app.innerHTML = `<div class="loading">Cargando…</div>`;
  const { data, error } = await sb.from("horas_extra").select("operario_id,fecha,horas,proyecto_id").gte("fecha", desde).lte("fecha", hasta);
  if (error) { $app.innerHTML = `<div class="empty">${esc(error.message)}</div>`; return; }
  const O = new Map(S.operarios.map(o => [o.id, o])), P = new Map(S.proyectos.map(p => [p.id, p]));
  const sumH = rs => rs.reduce((a, r) => a + +r.horas, 0);
  const delMes = data.filter(r => r.fecha.startsWith(mes)), delAnt = data.filter(r => r.fecha.startsWith(ant)), delAnio = data.filter(r => r.fecha.startsWith(String(y)));
  const tMes = sumH(delMes), tAnt = sumH(delAnt);
  const var_ = tAnt ? Math.round((tMes - tAnt) / tAnt * 100) : null;
  const porMes = meses.map(k => sumH(data.filter(r => r.fecha.startsWith(k))));
  const maxM = Math.max(1, ...porMes);
  const agrupa = (rs, k) => { const M = new Map(); rs.forEach(r => M.set(k(r), (M.get(k(r)) || 0) + +r.horas)); return [...M.entries()].sort((a, b) => b[1] - a[1]); };
  const porPersona = agrupa(delMes, r => r.operario_id), anioP = new Map(agrupa(delAnio, r => r.operario_id));
  const porProy = agrupa(delMes, r => r.proyecto_id || 0);
  const personas = new Set(delMes.map(r => r.operario_id)).size;
  $app.innerHTML = `
  <div class="pnav"><div class="seg2"><a href="#/panel">Producción</a><a class="on" href="#/panel/direccion/${mes}">Dirección</a></div><span class="code">Solo dirección · solo lectura</span></div>
  <div class="kgrid">
    <div class="card k kt"><b>${nf(tMes)} h</b><span>Horas extra · ${esc(nomMes)}</span></div>
    <div class="card k kt"><b>${var_ === null ? "—" : (var_ > 0 ? "+" : "") + var_ + " %"}</b><span>vs. mes anterior (${nf(tAnt)} h)</span></div>
    <div class="card k kt"><b>${personas}</b><span>Personas con horas extra</span></div>
    <div class="card k kt"><b>${personas ? nf(tMes / personas) : "—"} h</b><span>Media por persona</span></div>
  </div>
  <div class="card"><h2>Horas extra por mes <small class="code">12 meses</small></h2>
    <div style="display:flex;align-items:flex-end;gap:8px;height:180px;border-bottom:1px solid var(--line);padding-bottom:4px">
      ${porMes.map((v, i) => `<a href="#/panel/direccion/${meses[i]}" title="${nf(v)} h" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;gap:4px;text-decoration:none">
        <span class="code" style="font-size:11px">${v ? nf(v) : ""}</span>
        <span style="width:100%;height:${Math.round(v / maxM * 100)}%;min-height:${v ? 3 : 0}px;border-radius:6px 6px 0 0;background:${meses[i] === mes ? "#93D500" : "#C9D2DA"}"></span></a>`).join("")}
    </div>
    <div style="display:flex;gap:8px">${meses.map(k => `<span class="code" style="flex:1;text-align:center;font-size:11px">${MESES[+k.slice(5) - 1]}</span>`).join("")}</div>
  </div>
  <div class="card"><div class="pj-top"><h2>Por persona</h2><button class="btn sm ghost" id="dcsv">Descargar CSV del mes</button></div>
    ${porPersona.length ? `<table class="f"><tr><th>Persona</th><th style="text-align:right">${esc(MESES[m - 1])}</th><th style="text-align:right">Año ${y}</th></tr>
      ${porPersona.map(([id, h]) => `<tr data-per="${id}" style="cursor:pointer"><td>${esc((O.get(id) || {}).nombre || "—")}${(O.get(id) || {}).grupo === "Externos" ? ` <span class="code">externo</span>` : ""}</td><td style="text-align:right"><b>${nf(h)} h</b></td><td style="text-align:right">${nf(anioP.get(id) || 0)} h</td></tr>
        <tr data-det="${id}" hidden><td colspan="3"><div class="code">${delMes.filter(r => r.operario_id === id).sort((a, b) => a.fecha.localeCompare(b.fecha)).map(r => `${pd(r.fecha).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })}: ${nf(+r.horas)} h · ${esc(r.proyecto_id && P.get(r.proyecto_id) ? P.get(r.proyecto_id).nombre : "Fábrica")}`).join("<br>")}</div></td></tr>`).join("")}</table>` : `<div class="empty">Sin horas extra este mes.</div>`}
  </div>
  <div class="card"><h2>Por proyecto</h2>
    ${porProy.length ? `<table class="f">${porProy.map(([id, h]) => `<tr><td>${id && P.get(id) ? `<a href="#/p/${id}">${esc(P.get(id).nombre)}</a>` : "Fábrica (sin proyecto)"}</td><td style="text-align:right"><b>${nf(h)} h</b></td></tr>`).join("")}</table>` : `<div class="empty">—</div>`}
  </div>`;
  $app.querySelectorAll("[data-per]").forEach(tr => tr.onclick = () => { const d = $app.querySelector(`[data-det="${tr.dataset.per}"]`); d.hidden = !d.hidden; });
  $app.querySelector("#dcsv").onclick = () => {
    const filas = [["Fecha", "Persona", "Grupo", "Horas", "Proyecto"]].concat(delMes.sort((a, b) => a.fecha.localeCompare(b.fecha)).map(r => [r.fecha, (O.get(r.operario_id) || {}).nombre || "", (O.get(r.operario_id) || {}).grupo || "", String(r.horas).replace(".", ","), r.proyecto_id && P.get(r.proyecto_id) ? P.get(r.proyecto_id).nombre : "Fábrica"]));
    const csv = "\ufeff" + filas.map(f => f.map(c => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `horas-extra-${mes}.csv`; a.click();
  };
}
