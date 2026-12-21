// Horas extra: parte diario (encargado y team leader) y KPIs de Dirección (solo SuperAdmin real)
// Solo taller y externos. Se pagan: no hay compensación ni coste por ahora.
const iso = d => d.toLocaleDateString("sv-SE");
const pd = s => new Date(s + "T00:00:00");
const suma = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const AUS = { VA: "Vacaciones", BA: "Baja", LIC: "Permiso", SJ: "Ausencia sin justificar", ND: "No disponible" };
const nf = n => (Math.round(n * 10) / 10).toLocaleString("es-ES", { maximumFractionDigits: 1 });
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
// Iconos de línea (mismo trazo que la cabecera)
const svg = d => `<svg class="ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  cal: svg(`<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>`),
  tot: svg(`<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>`),
  bajar: svg(`<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>`),
  reloj: svg(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`),
  per: svg(`<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>`),
};
// Píldora de fecha: botón visible que abre el calendario del navegador
const pildoraFecha = (id, txt, val) => `<label class="chip hx-pill" for="${id}">${IC.cal}${txt}<input type="date" id="${id}" value="${val}" tabindex="-1"></label>`;
const abreFecha = (el, cb) => { if (!el) return; const lab = el.closest("label"); lab.onclick = ev => { ev.preventDefault(); try { el.showPicker(); } catch { el.focus(); el.click(); } }; el.onchange = () => { if (/^\d{4}-\d{2}-\d{2}$/.test(el.value)) cb(el.value); }; };
const fcorta = d => pd(d).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
export const esDireccion = S => !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);

// ---------- Personas que deberían tener parte cada día ----------
// Desde el arranque del registro. Laborable (lun-vie, no festivo): todos menos ausentes.
// Fin de semana o festivo: solo quien tenga jornada o asignación ese día.
const ARRANQUE = "2026-12-01";
// Personas cuyas horas revisa el usuario: según «horas_revisores» (SuperAdmin, todas las que tienen revisor).
// Said (jefe de taller) no hace parte de horas extra.
async function misPersonas(ctx) {
  const { S, sb } = ctx;
  if (!S.horasRevTodas) { const { data } = await sb.from("horas_revisores").select("*"); S.horasRevTodas = data || []; }
  const yo = S.perfil && S.perfil.operario_id, sup = S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo;
  const reglas = S.horasRevTodas.filter(r => sup || r.revisor_id === yo);
  return S.operarios.filter(o => o.activo !== false && !/jefe de taller/i.test(o.puesto || "") && !/^said\b/i.test(o.nombre || "")
    && reglas.some(r => r.operario_id === o.id || (r.grupo && r.grupo === o.grupo)));
}
async function esperados(ctx, desde, hasta) {
  const { S, sb } = ctx;
  const [jo, as, fe] = await Promise.all([
    sb.from("jornadas").select("operario_id,fecha,codigo,proyecto_id").gte("fecha", desde).lte("fecha", hasta),
    sb.from("asignaciones").select("operario_id,proyecto_id,fase,fecha_inicio,fecha_fin").lte("fecha_inicio", hasta).gte("fecha_fin", desde),
    sb.from("festivos").select("fecha,ambito").gte("fecha", desde).lte("fecha", hasta),
  ]);
  const fest = new Set((fe.data || []).map(f => f.fecha));
  // Said (jefe de taller) no hace parte de horas extra
  const gente = await misPersonas(ctx);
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
// Aviso en la pantalla de inicio (revisores de horas extra: ver esRevisorHoras en app.js)
export async function avisoHoras(ctx, el) {
  try {
    const p = await pendientesHoras(ctx); if (!p.length || !document.body.contains(el)) return;
    const n = p.reduce((a, x) => a + x.pen.length, 0);
    el.innerHTML = `<a class="card avisos" href="#/plan/horas/${p[0].d}" style="display:block;border-color:var(--amber)">${IC.reloj} <b>Horas extra pendientes de validar:</b> ${n} parte${n === 1 ? "" : "s"} en ${p.length} día${p.length === 1 ? "" : "s"} (${p.map(x => pd(x.d).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })).join(", ")}). Pulsa para completarlos.</a>`;
  } catch { }
}

// ---------- Parte diario ----------
// Cada persona se VALIDA aunque tenga 0 h: así se distingue «0 horas» de «sin apuntar».
export async function vHoras(ctx, dia) {
  const { $app, S, sb, esc, toast, can } = ctx;
  if (!can("horasExtra")) { $app.innerHTML = `<div class="empty">Las horas extra las apuntan el encargado y el team leader.</div>`; return; }
  if (dia === "resumen") return vResumen(ctx);
  if (dia === "persona") return vPersona(ctx);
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
  const filas = (E.get(dia) || []).map(f => ({ ...f, dond: f.aus ? f.aus : f.pid && P.get(f.pid) ? `${f.fase ? f.fase + " · " : ""}${P.get(f.pid).nombre}` : f.o.grupo === "OT" ? "Oficina técnica" : "Fábrica" }))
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
      <div style="flex:1;min-width:0"><a class="hx-nom" href="#/plan/horas/persona/${id}" title="Ver y meter horas solo de esta persona"><b>${esc(f.o.nombre)}</b></a><div class="code">${f.o.grupo === "Externos" ? "Externo · " : ""}${esc(f.dond)}</div></div>
      <span class="code">${f.aus ? "No cuenta" : "Libre"}</span><button class="btn ghost sm" data-add="${id}">Añadir</button></div>`;
    return `<div class="crow hx-f${ok ? " hx-ok" : ""}" data-fila="${id}">
      <div style="flex:1;min-width:0"><a class="hx-nom" href="#/plan/horas/persona/${id}" title="Ver y meter horas solo de esta persona"><b>${esc(f.o.nombre)}</b></a><div class="code">${f.o.grupo === "Externos" ? "Externo · " : ""}${esc(f.dond)}${ok ? ` · <span class="hx-st">validado</span>` : f.espera ? ` · <span class="hx-pe">${cambiando ? "sin validar" : "pendiente"}</span>` : ""}</div></div>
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
      ${otros.length ? `<div class="card avisos" style="border-color:var(--amber)">${IC.reloj} <b>Días con partes sin validar:</b> ${otros.map(x => `<a href="#/plan/horas/${x.d}">${pd(x.d).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })} (${x.pen.length})</a>`).join(" · ")}</div>` : ""}
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <a class="btn ghost" href="#/plan/horas/${suma(dia, -1)}" aria-label="Día anterior" style="min-width:44px">‹</a>
        <div style="text-align:center"><b style="font-size:17px">${esc(larga)}</b><div class="code">${dia === hoy ? "Hoy · " : ""}horas extra del día</div></div>
        <a class="btn ghost" href="#/plan/horas/${suma(dia, 1)}" aria-label="Día siguiente" style="min-width:44px">›</a>
      </div>
      <div class="hx-pills">${pildoraFecha("hdia", "Ir a fecha", dia)}${dia === hoy ? "" : `<a class="chip" href="#/plan/horas">Hoy</a>`}<a class="chip" href="#/plan/horas/persona">${IC.per}Por persona</a><a class="chip hx-pill-v" href="#/plan/horas/resumen">${IC.tot}Totales y descarga</a></div>
      <div class="ayuda" style="margin:10px 0 0">${IC.reloj} <b>Solo se apuntan las horas extra</b> (lo que se trabaja por encima de la jornada normal), no la jornada completa. Ajusta con − / + y pulsa <b>✓</b> para validar a cada persona, también si ha hecho 0 h. <b>En verde, validadas</b>; sin fondo, pendientes.</div>
      <div class="row" style="gap:8px;margin:10px 0">
        <button class="btn ghost" id="hresto" style="flex:1">Validar a 0 h los pendientes que no están en montaje</button>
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
    abreFecha($app.querySelector("#hdia"), v => { location.hash = `#/plan/horas/${v}`; });
    $app.querySelectorAll("[data-p]").forEach(b => b.onclick = () => cambia(+b.dataset.p, 0.5));
    $app.querySelectorAll("[data-m]").forEach(b => b.onclick = () => cambia(+b.dataset.m, -0.5));
    $app.querySelectorAll("[data-add]").forEach(b => b.onclick = () => { borr.set(+b.dataset.add, 0); pinta(); });
    $app.querySelectorAll("[data-val]").forEach(b => b.onclick = async () => { b.disabled = true; if (await guarda([+b.dataset.val])) pinta(); else b.disabled = false; });
    $app.querySelector("#hresto").onclick = async ev => {
      const ids = filas.filter(f => f.espera && !okFila(f.o.id) && !borr.has(f.o.id) && !f.pid).map(f => f.o.id);
      if (!ids.length) return toast("No quedan pendientes fuera de montaje");
      ev.currentTarget.disabled = true; if (await guarda(ids)) { toast(`${ids.length} validados a 0 h. Los que están en montaje siguen pendientes.`); pinta(); }
    };
  };
  pinta();
}

// ---------- Por persona: revisar y meter las horas de UNA persona en un periodo ----------
// Lista de días del periodo con − / + y ✓ por día, y relleno rápido de los días pendientes.
async function vPersona(ctx) {
  const { $app, S, sb, esc, toast, can } = ctx;
  const hoy = iso(new Date());
  const lunes = d => suma(d, -((pd(d).getDay() + 6) % 7));
  const y = new Date().getFullYear(), m = new Date().getMonth();
  const PRE = [["sem", "Esta semana", () => [lunes(hoy), hoy]], ["sant", "Semana anterior", () => [suma(lunes(hoy), -7), suma(lunes(hoy), -1)]], ["14", "Últimos 14 días", () => [suma(hoy, -13), hoy]], ["mes", "Este mes", () => [iso(new Date(y, m, 1)), hoy]], ["mant", "Mes anterior", () => [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]]];
  const st = S.hxPer = S.hxPer || { desde: lunes(hoy), hasta: hoy };
  const idH = +(location.hash.split("/")[4] || 0);
  if (idH) st.per = idH;
  if (ctx.cabNav) ctx.cabNav({ label: "Horas extra · por persona" });
  const gente = (await misPersonas(ctx)).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const o = gente.find(x => x.id === st.per) || null;
  const P = new Map(S.proyectos.map(p => [p.id, p]));
  const autor = (S.perfilReal && S.perfilReal.nombre) || (S.perfil && S.perfil.nombre) || S.user.email.split("@")[0];
  const cab = `<div class="pnav"><div class="seg2"><a href="#/plan/proyectos">Proyectos</a><a href="#/plan/personal">Recursos</a><a class="on" href="#/plan/horas">Horas</a>${can("stats") ? `<a href="#/plan/stats">Estadísticas</a>` : ""}</div><a class="btn ghost sm" href="#/plan/horas">‹ Parte diario</a></div>`;
  const filtros = () => `<div class="card hr-fil">
      <label style="flex:1 1 100%">Persona<select id="hp_p"><option value="">Elige a quién…</option>${gente.map(x => `<option value="${x.id}" ${o && x.id === o.id ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></label>
      <div class="hr-fech"><span class="code">Periodo</span>${pildoraFecha("hp_d", `Desde <b>${fcorta(st.desde)}</b>`, st.desde)}<span class="code">→</span>${pildoraFecha("hp_h", `Hasta <b>${fcorta(st.hasta)}</b>`, st.hasta)}</div>
      <div class="hr-pre">${PRE.map(([k, t]) => { const [d, h] = PRE.find(x => x[0] === k)[2](); return `<button class="chip sm ${d === st.desde && h === st.hasta ? "on" : ""}" data-pre="${k}">${t}</button>`; }).join("")}</div></div>`;
  const ir = id => { location.hash = id ? `#/plan/horas/persona/${id}` : "#/plan/horas/persona"; };
  const bindFiltros = () => {
    const q = id => $app.querySelector(id);
    q("#hp_p").onchange = () => { st.per = +q("#hp_p").value || null; ir(st.per); };
    const fechas = (d, h) => { if (d > h) return toast("La fecha «desde» es posterior a «hasta»"); if ((pd(h) - pd(d)) / 864e5 > 62) return toast("Elige como mucho dos meses"); st.desde = d; st.hasta = h; vPersona(ctx); };
    abreFecha(q("#hp_d"), v => fechas(v, st.hasta)); abreFecha(q("#hp_h"), v => fechas(st.desde, v));
    $app.querySelectorAll("[data-pre]").forEach(b => b.onclick = () => { const [d, h] = PRE.find(x => x[0] === b.dataset.pre)[2](); fechas(d, h); });
  };
  if (!o) {
    $app.innerHTML = `${cab}<div style="max-width:640px;margin:0 auto">${filtros()}<div class="card"><div class="empty">${idH && !gente.some(x => x.id === idH) ? "No revisas las horas de esa persona." : "Elige una persona para ver y meter sus horas extra día a día."}</div>
      ${gente.length ? `<div class="hp-gente">${gente.map(x => `<a class="chip" href="#/plan/horas/persona/${x.id}">${esc(x.nombre)}</a>`).join("")}</div>` : ""}</div></div>`;
    bindFiltros(); return;
  }
  $app.innerHTML = `${cab}<div class="loading">Cargando…</div>`;
  const [he, E] = await Promise.all([
    sb.from("horas_extra").select("*").eq("operario_id", o.id).gte("fecha", st.desde).lte("fecha", st.hasta),
    esperados(ctx, st.desde, st.hasta),
  ]);
  if (he.error) { $app.innerHTML = `<div class="empty">${esc(he.error.message)}</div>`; return; }
  const dias = [...E.keys()].sort().reverse().map(d => { const f = (E.get(d) || []).find(x => x.o.id === o.id) || { espera: false }; return { d, ...f, dond: f.aus ? f.aus : f.pid && P.get(f.pid) ? `${f.fase ? f.fase + " · " : ""}${P.get(f.pid).nombre}` : o.grupo === "OT" ? "Oficina técnica" : "Fábrica" }; });
  const guardado = new Map((he.data || []).map(r => [r.fecha, +r.horas])), borr = new Map();
  let relleno = S.hxRelleno ?? 0;
  const valor = d => borr.has(d) ? borr.get(d) : guardado.has(d) ? guardado.get(d) : null;
  const ok = d => guardado.has(d) && !borr.has(d);
  const guarda = async ds => {
    const up = ds.map(d => { const f = dias.find(x => x.d === d); return { operario_id: o.id, fecha: d, horas: valor(d) ?? 0, proyecto_id: (f && f.pid) || null, autor, actualizado: new Date().toISOString() }; });
    const { error } = await sb.from("horas_extra").upsert(up);
    if (error) { toast("No se pudo validar: " + error.message); return false; }
    up.forEach(r => { guardado.set(r.fecha, r.horas); borr.delete(r.fecha); }); return true;
  };
  const dLarga = d => { const t = pd(d).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" }); return t.charAt(0).toUpperCase() + t.slice(1); };
  const fila = f => { const d = f.d, v = valor(d), k = ok(d), cam = borr.has(d), fin = [0, 6].includes(pd(d).getDay());
    if (!f.espera && v === null) return `<div class="crow hx-f" style="opacity:.55"><div style="flex:1;min-width:0"><b>${dLarga(d)}</b><div class="code">${esc(f.aus || (fin ? "Fin de semana" : "Festivo"))}</div></div>
      <span class="code">${f.aus ? "No cuenta" : "Libre"}</span><button class="btn ghost sm" data-add="${d}">Añadir</button></div>`;
    return `<div class="crow hx-f${k ? " hx-ok" : ""}${d > hoy ? " hx-fut" : ""}"><div style="flex:1;min-width:0"><b>${dLarga(d)}</b><div class="code">${esc(f.dond)}${k ? ` · <span class="hx-st">validado</span>` : f.espera ? ` · <span class="hx-pe">${cam ? "sin validar" : "pendiente"}</span>` : ""}</div></div>
      <button class="btn ghost hx-b" data-m="${d}" aria-label="Quitar media hora">−</button><b class="hx-v">${v === null ? "—" : nf(v)}</b><button class="btn lime hx-b" data-p="${d}" aria-label="Sumar media hora">+</button>
      <button class="btn ${k ? "ghost" : ""} sm hx-val" data-val="${d}" ${k ? "disabled" : ""} aria-label="Validar">${k ? "✓" : `${v === null ? "0" : nf(v)} ✓`}</button></div>`; };
  const pinta = () => {
    const pend = dias.filter(f => f.espera && !ok(f.d) && f.d <= hoy), cambios = [...borr.keys()];
    const tot = [...guardado.values()].reduce((a, h) => a + h, 0), conExtra = [...guardado.values()].filter(h => h > 0).length;
    $app.innerHTML = `${cab}<div style="max-width:640px;margin:0 auto">${filtros()}
      <div class="card hp-res"><div><div class="code">${esc(o.grupo === "Externos" ? "Externo" : o.grupo || "")}</div><b style="font-size:18px">${esc(o.nombre)}</b><div class="code">${fcorta(st.desde)} → ${fcorta(st.hasta)}</div></div>
        <div style="text-align:right"><b style="font-size:20px">${nf(tot)} h</b><div class="code">${conExtra} día${conExtra === 1 ? "" : "s"} con extra · ${pend.length ? `<span class="hx-pe">${pend.length} pendiente${pend.length === 1 ? "" : "s"}</span>` : "todo validado ✓"}</div></div></div>
      ${pend.length ? `<div class="card hp-rap"><div><b>Relleno rápido</b><div class="code">Pone estas horas a los ${pend.length} días pendientes y los valida. Luego puedes corregir cualquier día suelto.</div></div>
        <div class="hp-rap-c"><button class="btn ghost hx-b" id="hp_rm" aria-label="Quitar media hora">−</button><b class="hx-v">${nf(relleno)}</b><button class="btn lime hx-b" id="hp_rp" aria-label="Sumar media hora">+</button>
        <button class="btn sm" id="hp_rok" style="height:44px">Validar ${pend.length} día${pend.length === 1 ? "" : "s"}</button></div></div>` : ""}
      ${cambios.length ? `<button class="btn" id="hp_vall" style="width:100%;margin-bottom:10px">Validar los ${cambios.length} día${cambios.length === 1 ? "" : "s"} cambiados</button>` : ""}
      <div class="card" style="padding:0">${dias.map(fila).join("")}</div>
      <p class="hint">Del día más reciente al más antiguo. Tramos de media hora; cada ✓ se guarda al momento. Solo horas extra, no la jornada completa. Los días de ausencia y los fines de semana sin trabajo salen atenuados: pulsa «Añadir» si hubo extra.</p></div>`;
    bindFiltros();
    const cambia = (d, x) => { const v = valor(d) ?? 0; borr.set(d, Math.max(0, Math.min(16, Math.round((v + x) * 2) / 2))); if (guardado.has(d) && borr.get(d) === guardado.get(d)) borr.delete(d); pinta(); };
    $app.querySelectorAll("[data-p]").forEach(b => b.onclick = () => cambia(b.dataset.p, 0.5));
    $app.querySelectorAll("[data-m]").forEach(b => b.onclick = () => cambia(b.dataset.m, -0.5));
    $app.querySelectorAll("[data-add]").forEach(b => b.onclick = () => { borr.set(b.dataset.add, 0); pinta(); });
    $app.querySelectorAll("[data-val]").forEach(b => b.onclick = async () => { b.disabled = true; if (await guarda([b.dataset.val])) pinta(); else b.disabled = false; });
    const q = id => $app.querySelector(id);
    if (q("#hp_rm")) { q("#hp_rm").onclick = () => { relleno = S.hxRelleno = Math.max(0, relleno - 0.5); pinta(); }; q("#hp_rp").onclick = () => { relleno = S.hxRelleno = Math.min(16, relleno + 0.5); pinta(); };
      q("#hp_rok").onclick = async ev => { ev.currentTarget.disabled = true; const ds = pend.map(f => f.d); ds.forEach(d => borr.set(d, relleno)); if (await guarda(ds)) { toast(`${ds.length} días validados a ${nf(relleno)} h`); } pinta(); }; }
    if (q("#hp_vall")) q("#hp_vall").onclick = async ev => { ev.currentTarget.disabled = true; const n = borr.size; if (await guarda([...borr.keys()])) toast(`${n} días validados`); pinta(); };
  };
  pinta();
}

// ---------- Totales entre fechas (con filtros y descarga en Excel o PDF) ----------
async function vResumen(ctx) {
  const { $app, S, sb, esc, toast, can } = ctx;
  const hoy = iso(new Date()), y = new Date().getFullYear(), m = new Date().getMonth();
  const R0 = S.hxRango || { desde: iso(new Date(y, m, 1)), hasta: hoy, per: "", proy: "", ver: "persona" };
  const f = S.hxRango = { ...R0 };
  if (ctx.cabNav) ctx.cabNav({ label: "Horas extra · totales" });
  const O = new Map(S.operarios.map(o => [o.id, o])), P = new Map(S.proyectos.map(p => [p.id, p]));
  const nomP = id => id && P.get(id) ? P.get(id).nombre : "Fábrica (sin proyecto)";
  const nomO = id => (O.get(id) || {}).nombre || "—";
  const fe = d => pd(d).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
  const PRESETS = [["mes", "Este mes", () => [iso(new Date(y, m, 1)), hoy]], ["ant", "Mes anterior", () => [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]], ["7", "Últimos 7 días", () => [suma(hoy, -6), hoy]], ["30", "Últimos 30 días", () => [suma(hoy, -29), hoy]], ["anio", "Este año", () => [`${y}-01-01`, hoy]]];
  let D = [];
  const carga = async () => {
    $app.querySelector("#hr_res").innerHTML = `<div class="loading">Cargando…</div>`;
    const out = []; for (let i = 0; ; i += 1000) { const { data, error } = await sb.from("horas_extra").select("operario_id,fecha,horas,proyecto_id").gte("fecha", f.desde).lte("fecha", f.hasta).order("fecha").range(i, i + 999); if (error) { toast(error.message); break; } out.push(...data); if (data.length < 1000) break; }
    D = out; tabla();
  };
  const filtrados = () => D.filter(r => mios.has(r.operario_id) && (!f.per || r.operario_id === +f.per) && (!f.proy || String(r.proyecto_id || 0) === f.proy));
  const agrupa = (rs, k) => { const M = new Map(); rs.forEach(r => { const g = M.get(k(r)) || { h: 0, dias: 0 }; g.h += +r.horas; if (+r.horas > 0) g.dias++; M.set(k(r), g); }); return [...M.entries()].sort((a, b) => b[1].h - a[1].h); };
  const datos = () => {
    const rs = filtrados(), tot = rs.reduce((a, r) => a + +r.horas, 0);
    const per = agrupa(rs, r => r.operario_id).map(([id, g]) => [nomO(id), (O.get(id) || {}).grupo || "", g.h, g.dias]);
    const pro = agrupa(rs, r => r.proyecto_id || 0).map(([id, g]) => [nomP(id), g.h, g.dias]);
    const det = rs.filter(r => +r.horas > 0).sort((a, b) => a.fecha.localeCompare(b.fecha) || nomO(a.operario_id).localeCompare(nomO(b.operario_id), "es")).map(r => [r.fecha, nomO(r.operario_id), +r.horas, nomP(r.proyecto_id)]);
    return { rs, tot, per, pro, det, personas: new Set(rs.filter(r => +r.horas > 0).map(r => r.operario_id)).size };
  };
  const titulo = () => `Horas extra del ${fe(f.desde)} al ${fe(f.hasta)}${f.per ? " · " + nomO(+f.per) : ""}${f.proy ? " · " + nomP(+f.proy) : ""}`;
  const tabla = () => {
    const { tot, per, pro, det, personas } = datos();
    const el = $app.querySelector("#hr_res");
    el.innerHTML = `<div class="kgrid"><div class="card k kt"><b>${nf(tot)} h</b><span>Horas extra</span></div><div class="card k kt"><b>${personas}</b><span>Personas con horas extra</span></div><div class="card k kt"><b>${personas ? nf(tot / personas) : "—"} h</b><span>Media por persona</span></div></div>
      <div class="card"><div class="pj-top"><h2>${esc(titulo())}</h2></div>
      <div class="seg2" style="margin:6px 0 10px">${[["persona", "Por persona"], ["proyecto", "Por proyecto"], ["detalle", "Detalle por día"]].map(([k, t]) => `<a href="javascript:void 0" data-ver="${k}" class="${f.ver === k ? "on" : ""}">${t}</a>`).join("")}</div>
      ${f.ver === "persona" ? (per.length ? `<table class="f"><tr><th>Persona</th><th style="text-align:right">Días con extra</th><th style="text-align:right">Horas</th></tr>${per.map(([n, g, h, d]) => `<tr><td>${esc(n)}${g === "Externos" ? ` <span class="code">externo</span>` : ""}</td><td style="text-align:right">${d}</td><td style="text-align:right"><b>${nf(h)} h</b></td></tr>`).join("")}<tr><td><b>Total</b></td><td></td><td style="text-align:right"><b>${nf(tot)} h</b></td></tr></table>` : `<div class="empty">Sin horas extra en estas fechas.</div>`)
      : f.ver === "proyecto" ? (pro.length ? `<table class="f"><tr><th>Proyecto</th><th style="text-align:right">Partes con extra</th><th style="text-align:right">Horas</th></tr>${pro.map(([n, h, d]) => `<tr><td>${esc(n)}</td><td style="text-align:right">${d}</td><td style="text-align:right"><b>${nf(h)} h</b></td></tr>`).join("")}<tr><td><b>Total</b></td><td></td><td style="text-align:right"><b>${nf(tot)} h</b></td></tr></table>` : `<div class="empty">Sin horas extra en estas fechas.</div>`)
      : (det.length ? `<div style="overflow-x:auto"><table class="f"><tr><th>Fecha</th><th>Persona</th><th style="text-align:right">Horas</th><th>Proyecto</th></tr>${det.map(([d, n, h, p]) => `<tr><td><a href="#/plan/horas/${d}">${pd(d).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" })}</a></td><td>${esc(n)}</td><td style="text-align:right">${nf(h)} h</td><td>${esc(p)}</td></tr>`).join("")}</table></div>` : `<div class="empty">Sin horas extra en estas fechas.</div>`)}
      <p class="hint">Solo cuentan las horas extra apuntadas (los días validados a 0 h no suman).</p></div>`;
    el.querySelectorAll("[data-ver]").forEach(a => a.onclick = () => { f.ver = a.dataset.ver; tabla(); });
  };
  const nombre = () => `horas-extra_${f.desde}_${f.hasta}`;
  const excel = async () => {
    try {
      const XLSX = await import("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");
      const { tot, per, pro, det } = datos(), wb = XLSX.utils.book_new();
      const hoja = (filas, anchos) => { const ws = XLSX.utils.aoa_to_sheet(filas); ws["!cols"] = anchos.map(w => ({ wch: w })); return ws; };
      XLSX.utils.book_append_sheet(wb, hoja([[titulo()], [], ["Persona", "Grupo", "Horas extra", "Días con extra"], ...per, [], ["TOTAL", "", tot]], [32, 12, 12, 14]), "Por persona");
      XLSX.utils.book_append_sheet(wb, hoja([[titulo()], [], ["Proyecto", "Horas extra", "Partes con extra"], ...pro, [], ["TOTAL", tot]], [44, 12, 16]), "Por proyecto");
      XLSX.utils.book_append_sheet(wb, hoja([[titulo()], [], ["Fecha", "Persona", "Horas extra", "Proyecto"], ...det.map(([d, n, h, p]) => [fe(d), n, h, p])], [12, 32, 12, 44]), "Detalle");
      XLSX.writeFile(wb, nombre() + ".xlsx");
    } catch (e) { toast("No se pudo generar el Excel: " + e.message); }
  };
  const pdf = () => {
    const { tot, per, pro, det } = datos(), e = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
    const t = (cab, filas, der) => `<table><tr>${cab.map((c, i) => `<th${der.includes(i) ? ' class="r"' : ""}>${c}</th>`).join("")}</tr>${filas.map(f2 => `<tr>${f2.map((c, i) => `<td${der.includes(i) ? ' class="r"' : ""}>${e(c)}</td>`).join("")}</tr>`).join("")}</table>`;
    const w = window.open("", "_blank");
    if (!w) return toast("Permite las ventanas emergentes para descargar el PDF");
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${e(nombre())}</title><style>body{font-family:Arial,sans-serif;color:#131E29;margin:24px;font-size:11px}h1{font-size:16px;margin:0 0 4px}h2{font-size:13px;margin:18px 0 6px}p{margin:0 0 10px;color:#5B6770}table{border-collapse:collapse;width:100%;margin-bottom:8px}th,td{border-bottom:1px solid #D5DCDC;padding:4px 6px;text-align:left}th{background:#F1F4F4}.r{text-align:right}.tot td{font-weight:bold;border-top:2px solid #131E29}@page{size:A4;margin:14mm}h2{page-break-after:avoid}</style></head><body>
      <h1>${e(titulo())}</h1><p>Doinn · generado el ${new Date().toLocaleDateString("es-ES")} · total ${nf(tot)} h</p>
      <h2>Por persona</h2>${t(["Persona", "Días con extra", "Horas"], [...per.map(([n, , h, d]) => [n, d, nf(h) + " h"]), ["TOTAL", "", nf(tot) + " h"]], [1, 2])}
      <h2>Por proyecto</h2>${t(["Proyecto", "Partes con extra", "Horas"], [...pro.map(([n, h, d]) => [n, d, nf(h) + " h"]), ["TOTAL", "", nf(tot) + " h"]], [1, 2])}
      <h2>Detalle por día</h2>${t(["Fecha", "Persona", "Horas", "Proyecto"], det.map(([d, n, h, p]) => [fe(d), n, nf(h) + " h", p]), [2])}
      <script>document.querySelectorAll("table").forEach(t=>{const r=t.rows[t.rows.length-1];if(r.cells[0].textContent==="TOTAL")r.className="tot"});setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  };
  const gente = (await misPersonas(ctx)).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")), mios = new Set(gente.map(o => o.id));
  const proys = S.proyectos.filter(p => !p.archivado).sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
  $app.innerHTML = `<div class="pnav"><div class="seg2"><a href="#/plan/proyectos">Proyectos</a><a href="#/plan/personal">Recursos</a><a class="on" href="#/plan/horas">Horas</a>${can("stats") ? `<a href="#/plan/stats">Estadísticas</a>` : ""}</div><a class="btn ghost sm" href="#/plan/horas">‹ Parte diario</a></div>
    <div class="card hr-fil">
      <div class="hr-fech"><span class="code">Fechas</span>${pildoraFecha("hr_d", `Desde <b>${fcorta(f.desde)}</b>`, f.desde)}<span class="code">→</span>${pildoraFecha("hr_h", `Hasta <b>${fcorta(f.hasta)}</b>`, f.hasta)}
        <span class="hr-desc"><button class="chip hx-pill-v" id="hr_xl">${IC.bajar}Descargar Excel</button><button class="chip hx-pill-v" id="hr_pdf">${IC.bajar}Descargar PDF</button></span></div>
      <div class="hr-pre">${PRESETS.map(([k, t]) => `<button class="chip sm" data-pre="${k}">${t}</button>`).join("")}</div>
      <label>Persona<select id="hr_p"><option value="">Todas</option>${gente.map(o => `<option value="${o.id}" ${String(o.id) === f.per ? "selected" : ""}>${esc(o.nombre)}</option>`).join("")}</select></label>
      <label>Proyecto<select id="hr_y"><option value="">Todos</option><option value="0" ${f.proy === "0" ? "selected" : ""}>Fábrica (sin proyecto)</option>${proys.map(p => `<option value="${p.id}" ${String(p.id) === f.proy ? "selected" : ""}>${esc(p.codigo || "")} · ${esc(p.nombre)}</option>`).join("")}</select></label></div>
    <div id="hr_res"></div>`;
  const q = id => $app.querySelector(id);
  const fechas = (d, h) => { if (!d || !h) return; if (d > h) return toast("La fecha «desde» es posterior a «hasta»"); f.desde = d; f.hasta = h; vResumen(ctx); };
  abreFecha(q("#hr_d"), v => fechas(v, f.hasta)); abreFecha(q("#hr_h"), v => fechas(f.desde, v));
  q("#hr_xl").onclick = excel; q("#hr_pdf").onclick = pdf;
  q("#hr_p").onchange = () => { f.per = q("#hr_p").value; tabla(); };
  q("#hr_y").onchange = () => { f.proy = q("#hr_y").value; tabla(); };
  $app.querySelectorAll("[data-pre]").forEach(b => { const [d, h] = PRESETS.find(x => x[0] === b.dataset.pre)[2](); if (d === f.desde && h === f.hasta) b.classList.add("on"); b.onclick = () => fechas(d, h); });
  carga();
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
  <div class="pnav"><div class="seg2"><a href="#/panel">Producción</a><a class="on" href="#/panel/direccion/${mes}">Dirección</a><a href="#/panel/reunion">Pulso de fábrica</a><a href="#/panel/acuerdos">Acuerdos</a></div><span class="code">Solo dirección · solo lectura</span></div>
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
