// Horas extra: parte diario (encargado y team leader) y KPIs de Dirección (solo SuperAdmin real)
// Solo taller y externos. Se pagan: no hay compensación ni coste por ahora.
const iso = d => d.toLocaleDateString("sv-SE");
const pd = s => new Date(s + "T00:00:00");
const suma = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const AUS = { VA: "Vacaciones", BA: "Baja", LIC: "Permiso", ND: "No disponible" };
const nf = n => (Math.round(n * 10) / 10).toLocaleString("es-ES", { maximumFractionDigits: 1 });
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const esDireccion = S => !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);

// ---------- Personas que deberían tener parte cada día ----------
// Desde el arranque del registro. Laborable (lun-vie, no festivo): todos menos ausentes.
// Fin de semana o festivo: solo quien tenga jornada o asignación ese día.
const ARRANQUE = "2026-12-01";
async function esperados(ctx, desde, hasta) {
  const { S, sb } = ctx;
  const [jo, as, fe] = await Promise.all([
    sb.from("jornadas").select("operario_id,fecha,codigo,proyecto_id").gte("fecha", desde).lte("fecha", hasta),
    sb.from("asignaciones").select("operario_id,proyecto_id,fase,fecha_inicio,fecha_fin").lte("fecha_inicio", hasta).gte("fecha_fin", desde),
    sb.from("festivos").select("fecha,ambito").gte("fecha", desde).lte("fecha", hasta),
  ]);
  const fest = new Set((fe.data || []).filter(f => f.ambito !== "Comunidad de Madrid").map(f => f.fecha));
  // Said (jefe de taller) no hace parte de horas extra
  const gente = S.operarios.filter(o => o.activo !== false && (o.grupo === "Taller" || o.grupo === "Externos") && !/jefe de taller/i.test(o.puesto || "") && !/^said\b/i.test(o.nombre || ""));
  const dias = []; for (let d = desde; d <= hasta; d = suma(d, 1)) dias.push(d);
  const R = new Map();
  dias.forEach(d => {
    const lab = ![0, 6].includes(pd(d).getDay()) && !fest.has(d);
    R.set(d, gente.map(o => {
      const j = (jo.data || []).find(x => x.operario_id === o.id && x.fecha === d);
      const a = (as.data || []).find(x => x.operario_id === o.id && x.fecha_inicio <= d && x.fecha_fin >= d);
      const aus = j && AUS[j.codigo];
      const pid = (j && j.proyecto_id) || (a && a.proyecto_id) || null;
      const espera = !aus && (lab || (j && !aus) || !!a);
      return { o, aus, pid, fase: a && a.fase, espera };
    }));
  });
  return R;
}
// Días anteriores con personas sin validar (para avisos)
export async function pendientesHoras(ctx) {
  const hoy = iso(new Date()), hasta = suma(hoy, -1);
  let desde = suma(hoy, -14); if (desde < ARRANQUE) desde = ARRANQUE;
  if (hasta < desde) return [];
  const [E, he] = await Promise.all([esperados(ctx, desde, hasta), ctx.sb.from("horas_extra").select("operario_id,fecha").gte("fecha", desde).lte("fecha", hasta)]);
  const V = new Set((he.data || []).map(r => r.operario_id + "|" + r.fecha));
  const out = [];
  E.forEach((fs, d) => { const pen = fs.filter(f => f.espera && !V.has(f.o.id + "|" + d)); if (pen.length) out.push({ d, pen }); });
  return out;
}
// Aviso en la pantalla de inicio (encargado y team leader)
export async function avisoHoras(ctx, el) {
  try {
    const p = await pendientesHoras(ctx); if (!p.length || !document.body.contains(el)) return;
    const n = p.reduce((a, x) => a + x.pen.length, 0);
    el.innerHTML = `<a class="card avisos" href="#/plan/horas/${p[0].d}" style="display:block;border-color:var(--amber)">⏱ <b>Horas extra pendientes de validar:</b> ${n} parte${n === 1 ? "" : "s"} en ${p.length} día${p.length === 1 ? "" : "s"} (${p.map(x => pd(x.d).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })).join(", ")}). Pulsa para completarlos.</a>`;
  } catch { }
}

// ---------- Parte diario ----------
// Cada persona se VALIDA aunque tenga 0 h: así se distingue «0 horas» de «sin apuntar».
export async function vHoras(ctx, dia) {
  const { $app, S, sb, esc, toast, can } = ctx;
  if (!can("horasExtra")) { $app.innerHTML = `<div class="empty">Las horas extra las apuntan el encargado y el team leader.</div>`; return; }
  const hoy = iso(new Date());
  dia = /^\d{4}-\d{2}-\d{2}$/.test(dia || "") ? dia : hoy;
  const larga = pd(dia).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
  if (ctx.cabNav) ctx.cabNav({ label: larga.charAt(0).toUpperCase() + larga.slice(1), prev: `#/plan/horas/${suma(dia, -1)}`, next: `#/plan/horas/${suma(dia, 1)}`, hoy: "#/plan/horas" });
  $app.innerHTML = `<div class="loading">Cargando…</div>`;
  const [he, prev, E, pend] = await Promise.all([
    sb.from("horas_extra").select("*").eq("fecha", dia),
    sb.from("horas_extra").select("operario_id,fecha,horas").lt("fecha", dia).gte("fecha", suma(dia, -14)).order("fecha", { ascending: false }),
    esperados(ctx, dia, dia),
    pendientesHoras(ctx).catch(() => []),
  ]);
  if (he.error) { $app.innerHTML = `<div class="empty">${esc(he.error.message)}</div>`; return; }
  const P = new Map(S.proyectos.map(p => [p.id, p]));
  const H = new Map(he.data.map(r => [r.operario_id, +r.horas]));
  const ult = prev.data && prev.data.length ? prev.data[0].fecha : null;
  const deUlt = ult ? prev.data.filter(r => r.fecha === ult) : [];
  const filas = (E.get(dia) || []).map(f => ({ ...f, dond: f.aus ? f.aus : f.pid && P.get(f.pid) ? `${f.fase ? f.fase + " · " : ""}${P.get(f.pid).nombre}` : "Fábrica" }))
    .sort((a, b) => (a.espera === b.espera ? 0 : a.espera ? -1 : 1) || (a.o.grupo === b.o.grupo ? 0 : a.o.grupo === "Taller" ? -1 : 1) || a.o.nombre.localeCompare(b.o.nombre, "es"));
  // guardado = lo validado en la base de datos (también 0 h) · borr = lo que se está tocando con − / + antes de validar
  const guardado = new Map(H), borr = new Map();
  const valor = id => borr.has(id) ? borr.get(id) : guardado.has(id) ? guardado.get(id) : null;
  const okFila = id => guardado.has(id) && !borr.has(id);
  const cuenta = () => { let t = 0, n = 0, pen = 0; filas.forEach(f => { const id = f.o.id; if (!okFila(id)) { if (f.espera) pen++; } else if (guardado.get(id) > 0) { t += guardado.get(id); n++; } }); return [t, n, pen]; };
  const otros = pend.filter(x => x.d !== dia);
  const autor = (S.perfilReal && S.perfilReal.nombre) || (S.perfil && S.perfil.nombre) || S.user.email.split("@")[0];
  const fila = f => { const id = f.o.id, v = valor(id), ok = okFila(id), cambiando = borr.has(id);
    if (!f.espera && v === null) return `<div class="crow hx-f" data-fila="${id}" style="opacity:.55">
      <div style="flex:1;min-width:0"><b>${esc(f.o.nombre)}</b><div class="code">${f.o.grupo === "Externos" ? "Externo · " : ""}${esc(f.dond)}</div></div>
      <span class="code">${f.aus ? "No cuenta" : "Libre"}</span><button class="btn ghost sm" data-add="${id}">Añadir</button></div>`;
    return `<div class="crow hx-f${ok ? " hx-ok" : ""}" data-fila="${id}">
      <div style="flex:1;min-width:0"><b>${esc(f.o.nombre)}</b><div class="code">${f.o.grupo === "Externos" ? "Externo · " : ""}${esc(f.dond)}${ok ? ` · <span class="hx-st">validado</span>` : f.espera ? ` · <span class="hx-pe">${cambiando ? "sin validar" : "pendiente"}</span>` : ""}</div></div>
      <button class="btn ghost hx-b" data-m="${id}" aria-label="Quitar media hora">−</button>
      <b class="hx-v">${v === null ? "—" : nf(v)}</b>
      <button class="btn lime hx-b" data-p="${id}" aria-label="Sumar media hora">+</button>
      <button class="btn ${ok ? "ghost" : ""} sm hx-val" data-val="${id}" ${ok ? "disabled" : ""} aria-label="Validar">${ok ? "✓" : `${v === null ? "0" : nf(v)} ✓`}</button>
    </div>`; };
  const guarda = async ids => {
    const up = ids.map(id => { const f = filas.find(x => x.o.id === id); return { operario_id: id, fecha: dia, horas: valor(id) ?? 0, proyecto_id: f.pid, autor, actualizado: new Date().toISOString() }; });
    const { error } = await sb.from("horas_extra").upsert(up);
    if (error) { toast("No se pudo validar: " + error.message); return false; }
    up.forEach(r => { guardado.set(r.operario_id, r.horas); borr.delete(r.operario_id); }); return true;
  };
  const pinta = () => {
    const [t, n, pen] = cuenta();
    $app.innerHTML = `
    <div class="pnav"><div class="seg2"><a href="#/plan/proyectos">Proyectos</a><a href="#/plan/personal">Recursos</a><a class="on" href="#/plan/horas/${dia}">Horas</a>${can("stats") ? `<a href="#/plan/stats">Estadísticas</a>` : ""}</div></div>
    <div style="max-width:640px;margin:0 auto">
      ${otros.length ? `<div class="card avisos" style="border-color:var(--amber)">⏱ <b>Días con partes sin validar:</b> ${otros.map(x => `<a href="#/plan/horas/${x.d}">${pd(x.d).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })} (${x.pen.length})</a>`).join(" · ")}</div>` : ""}
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <a class="btn ghost" href="#/plan/horas/${suma(dia, -1)}" aria-label="Día anterior" style="min-width:44px">‹</a>
        <div style="text-align:center"><b style="font-size:17px">${esc(larga)}</b><div class="code">${dia === hoy ? "Hoy · " : ""}horas extra del día</div></div>
        <a class="btn ghost" href="#/plan/horas/${suma(dia, 1)}" aria-label="Día siguiente" style="min-width:44px">›</a>
      </div>
      <div class="ayuda" style="margin:10px 0 0">⏱ <b>Solo se apuntan las horas extra</b> (lo que se trabaja por encima de la jornada normal), no la jornada completa. Ajusta con − / + y pulsa <b>✓</b> para validar a cada persona, también si ha hecho 0 h. <b>En verde, validadas</b>; sin fondo, pendientes.</div>
      <div class="row" style="gap:8px;margin:10px 0">
        <button class="btn ghost" id="hresto" style="flex:1">Validar a 0 h los pendientes de fábrica</button>
      </div>
      <div class="card" style="padding:0">
        ${filas.map(fila).join("") || `<div class="empty">No hay personas de taller ni externos activas.</div>`}
      </div>
      <p class="hint">Tramos de media hora. Cada ✓ se guarda al momento. Los montadores salen con su proyecto; si no sabes sus horas, déjalos pendientes y la app te lo recordará mañana.</p>
      <div class="card hx-tot">
        <div style="flex:1"><div class="code">${pen ? `<span style="color:var(--amber);font-weight:600">${pen} pendiente${pen === 1 ? "" : "s"} de validar</span>` : "Todo validado ✓"}</div><b style="font-size:20px">${nf(t)} h · ${n} persona${n === 1 ? "" : "s"}</b></div>
      </div>
    </div>`;
    const cambia = (id, d) => { const v = valor(id) ?? 0; borr.set(id, Math.max(0, Math.min(16, Math.round((v + d) * 2) / 2))); if (guardado.has(id) && borr.get(id) === guardado.get(id)) borr.delete(id); pinta(); };
    $app.querySelectorAll("[data-p]").forEach(b => b.onclick = () => cambia(+b.dataset.p, 0.5));
    $app.querySelectorAll("[data-m]").forEach(b => b.onclick = () => cambia(+b.dataset.m, -0.5));
    $app.querySelectorAll("[data-add]").forEach(b => b.onclick = () => { borr.set(+b.dataset.add, 0); pinta(); });
    $app.querySelectorAll("[data-val]").forEach(b => b.onclick = async () => { b.disabled = true; if (await guarda([+b.dataset.val])) pinta(); else b.disabled = false; });
    $app.querySelector("#hresto").onclick = async ev => {
      const ids = filas.filter(f => f.espera && !okFila(f.o.id) && !borr.has(f.o.id) && !f.pid).map(f => f.o.id);
      if (!ids.length) return toast("No quedan pendientes de fábrica");
      ev.currentTarget.disabled = true; if (await guarda(ids)) { toast(`${ids.length} validados a 0 h. Los que están en montaje siguen pendientes.`); pinta(); }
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
  const { data: bruto, error } = await sb.from("horas_extra").select("operario_id,fecha,horas,proyecto_id").gte("fecha", desde).lte("fecha", hasta);
  if (error) { $app.innerHTML = `<div class="empty">${esc(error.message)}</div>`; return; }
  const data = (bruto || []).filter(r => +r.horas > 0); // los 0 h validados no cuentan en los indicadores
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
  <div class="pnav"><div class="seg2"><a href="#/panel">Producción</a><a class="on" href="#/panel/direccion/${mes}">Dirección</a><a href="#/panel/reunion">Reunión</a><a href="#/panel/acuerdos">Acuerdos</a></div><span class="code">Solo dirección · solo lectura</span></div>
  <div class="kgrid">
    <div class="card k kt"><b>${nf(tMes)} h</b><span>Horas extra · ${esc(nomMes)}</span></div>
    <div class="card k kt"><b>${var_ === null ? "—" : (var_ > 0 ? "+" : "") + var_ + " %"}</b><span>vs. mes anterior (${nf(tAnt)} h)</span></div>
    <div class="card k kt"><b>${personas}</b><span>Personas con horas extra</span></div>
    <div class="card k kt"><b>${personas ? nf(tMes / personas) : "—"} h</b><span>Media por persona</span></div>
  </div>
  <div class="card"><h2>Horas extra por mes <small class="code">12 meses</small></h2>
    ${porMes.some(v => v) ? "" : `<div class="empty">Sin horas extra registradas todavía.</div>`}
    <div style="display:${porMes.some(v => v) ? "flex" : "none"};align-items:flex-end;gap:8px;height:180px;border-bottom:1px solid var(--line);padding-bottom:4px">
      ${porMes.map((v, i) => `<a href="#/panel/direccion/${meses[i]}" title="${nf(v)} h" style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;gap:4px;text-decoration:none">
        <span class="code" style="font-size:11px">${v ? nf(v) : ""}</span>
        <span style="width:100%;height:${Math.round(v / maxM * 100)}%;min-height:${v ? 3 : 0}px;border-radius:6px 6px 0 0;background:${meses[i] === mes ? "#93D500" : "#C9D2DA"}"></span></a>`).join("")}
    </div>
    <div style="display:${porMes.some(v => v) ? "flex" : "none"};gap:8px">${meses.map(k => `<span class="code" style="flex:1;text-align:center;font-size:11px">${MESES[+k.slice(5) - 1]}</span>`).join("")}</div>
  </div>
  <div class="card"><div class="pj-top"><h2>Por persona</h2><button class="btn sm ghost" id="dcsv">Descargar CSV del mes</button></div>
    ${porPersona.length ? `<table class="f"><tr><th>Persona</th><th style="text-align:right">${esc(MESES[m - 1])}</th><th style="text-align:right">Año ${y}</th></tr>
      ${porPersona.map(([id, h]) => `<tr data-per="${id}" style="cursor:pointer"><td>${esc((O.get(id) || {}).nombre || "—")}${(O.get(id) || {}).grupo === "Externos" ? ` <span class="code">externo</span>` : ""}</td><td style="text-align:right"><b>${nf(h)} h</b></td><td style="text-align:right">${nf(anioP.get(id) || 0)} h</td></tr>
        <tr data-det="${id}" hidden><td colspan="3"><div class="code">${delMes.filter(r => r.operario_id === id).sort((a, b) => a.fecha.localeCompare(b.fecha)).map(r => `${pd(r.fecha).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })}: ${nf(+r.horas)} h · ${esc(r.proyecto_id && P.get(r.proyecto_id) ? P.get(r.proyecto_id).nombre : "Fábrica")}`).join("<br>")}</div></td></tr>`).join("")}</table>` : `<div class="empty">Sin horas extra este mes.</div>`}
  </div>
  <div class="card"><h2>Por proyecto</h2>
    ${porProy.length ? `<table class="f">${porProy.map(([id, h]) => `<tr><td>${id && P.get(id) ? `<a href="#/p/${id}">${esc(P.get(id).nombre)}</a>` : "Fábrica (sin proyecto)"}</td><td style="text-align:right"><b>${nf(h)} h</b></td></tr>`).join("")}</table>` : `<div class="empty">Sin horas extra este mes.</div>`}
  </div>`;
  // Costes de mantenimiento (mismo año que el mes elegido)
  { const dm = document.createElement("div"); $app.appendChild(dm); import("./mantenimiento.js" + new URL(import.meta.url).search).then(m => m.bloqueDireccion(ctx, dm, mes)).catch(() => { }); }
  { const ds = document.createElement("div"); $app.appendChild(ds); import("./reunion-seguimiento.js" + new URL(import.meta.url).search).then(m => m.bloqueSeguimiento(ctx, ds)).catch(() => { }); }
  $app.querySelectorAll("[data-per]").forEach(tr => tr.onclick = () => { const d = $app.querySelector(`[data-det="${tr.dataset.per}"]`); d.hidden = !d.hidden; });
  $app.querySelector("#dcsv").onclick = () => {
    const filas = [["Fecha", "Persona", "Grupo", "Horas", "Proyecto"]].concat(delMes.sort((a, b) => a.fecha.localeCompare(b.fecha)).map(r => [r.fecha, (O.get(r.operario_id) || {}).nombre || "", (O.get(r.operario_id) || {}).grupo || "", String(r.horas).replace(".", ","), r.proyecto_id && P.get(r.proyecto_id) ? P.get(r.proyecto_id).nombre : "Fábrica"]));
    const csv = "\ufeff" + filas.map(f => f.map(c => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `horas-extra-${mes}.csv`; a.click();
  };
}
