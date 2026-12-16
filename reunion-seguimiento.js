// Panel › Dirección › Seguimiento de la reunión diaria (solo SuperAdmin): KPIs de la reunión,
// puntualidad por persona, historial de reuniones y de acuerdos. Se pinta dentro de la hoja de Dirección.
const V = new URL(import.meta.url).search;
const L = await import("./reunion-lib.js" + V);
const MIN = 15;
const falta = e => !!e && /does not exist|schema cache|42P01|PGRST20[45]|Could not find/i.test((e.message || "") + (e.code || ""));

export async function bloqueSeguimiento(ctx, el) {
  const { sb, esc, fd, S } = ctx;
  const hoy = L.isoLocal(), desde30 = L.suma(hoy, -30), desde90 = L.suma(hoy, -90);
  el.innerHTML = `<div class="card"><h2>Seguimiento de la reunión diaria</h2><div class="loading">Cargando…</div></div>`;
  const [ase, dias, asi, acu] = await Promise.all([
    sb.from("reunion_asistentes").select("*").order("orden"),
    sb.from("reunion_dia").select("*").gte("fecha", desde90).order("fecha", { ascending: false }),
    sb.from("reunion_asistencia").select("*").gte("fecha", desde30),
    sb.from("acuerdos").select("*").order("creado", { ascending: false }).limit(300),
  ]);
  if ([ase, dias, asi, acu].some(r => falta(r.error))) { el.innerHTML = `<div class="card"><h2>Seguimiento de la reunión diaria</h2><p class="hint">Faltan las tablas de la reunión (sql/040_reunion.sql).</p></div>`; return; }
  const A = ase.data || [], D = dias.data || [], AS = asi.data || [], AC = acu.data || [];
  const P = new Map(S.proyectos.map(p => [p.id, p]));
  const tile = (n, l, c = "") => `<div class="card k kt ${c}"><b>${n}</b><span>${l}</span></div>`;
  const D30 = D.filter(d => d.fecha >= desde30);
  const du = L.duraciones(D30, MIN), cu = L.cumplimientoAcuerdos(AC, desde30), pu = L.puntualidad(AS, A);
  const abiertos = AC.filter(a => a.estado === "abierto");
  const asisDia = f => AS.filter(x => x.fecha === f && (x.estado === "presente" || x.estado === "tarde")).length;
  const pillE = a => { const e = L.estadoAcuerdo(a, hoy); return `<span class="pill ${e === "vencido" ? "bad" : e === "hecho" ? "ok" : e === "descartado" ? "" : "warn"}">${esc(e)}</span>`; };
  el.innerHTML = `
  <div class="card"><h2>Seguimiento de la reunión diaria <small class="code">últimos 30 días · solo SuperAdmin</small></h2>
    <div class="kgrid">${tile(du.media === null ? "—" : du.media + "'", "Duración media", du.media > MIN ? "badc" : "")}${tile(du.n ? `${du.enTiempo}/${du.n}` : "—", `Reuniones de ≤ ${MIN} min`)}${tile(cu.pct === null ? "—" : cu.pct + "%", `Acuerdos cumplidos en plazo ${cu.n ? `(${cu.ok}/${cu.n})` : ""}`, cu.pct !== null && cu.pct < 70 ? "badc" : "")}${tile(abiertos.length, "Acuerdos abiertos")}</div>
    <table class="f"><tr><th>Asistente</th><th>Reuniones</th><th>A tiempo</th><th>Tarde</th><th>Ausente</th><th>Puntualidad</th></tr>
    ${pu.map(x => `<tr><td>${esc(x.s.nombre)}</td><td>${x.n}</td><td>${x.aTiempo}</td><td>${x.tarde}</td><td>${x.aus}</td><td>${x.pct === null ? "—" : x.pct + "%"}</td></tr>`).join("")}</table>
    <p class="hint">Las ausencias justificadas no cuentan. Solo lo ve dirección.</p></div>
  <div class="card"><h2>Historial de reuniones <small class="code">últimos 90 días</small></h2>
    ${D.length ? `<div style="overflow-x:auto"><table class="f"><tr><th>Día</th><th>Dirige</th><th>Duración</th><th>Asistentes</th><th>Notas</th><th></th></tr>
    ${D.map(d => `<tr><td>${fd(d.fecha)}</td><td>${esc(d.modera || "—")}</td><td>${d.cerrada ? `<span class="pill ${d.duracion_min > MIN ? "bad" : "ok"}">${d.duracion_min} min</span>` : `<span class="pill warn">sin cerrar</span>`}</td><td>${asisDia(d.fecha) || "—"}</td><td>${esc((d.notas || "").slice(0, 120))}</td><td><a href="#/panel/reunion/${d.fecha}">Abrir</a></td></tr>`).join("")}</table></div>` : `<p class="hint">Aún no hay reuniones guardadas. Aparecerán aquí al pulsar «Empezar» en la pestaña Reunión.</p>`}</div>
  <div class="card"><h2>Acuerdos de la reunión <small class="code">${abiertos.length} abiertos · ${AC.length} en total</small></h2>
    ${AC.length ? `<div style="overflow-x:auto"><table class="f"><tr><th>Acuerdo</th><th>Responsable</th><th>Proyecto</th><th>Creado</th><th>Límite</th><th>Cerrado</th><th>Estado</th></tr>
    ${AC.map(a => { const p = P.get(a.proyecto_id); return `<tr><td>${esc(a.texto)}</td><td>${esc(a.responsable || "—")}</td><td>${p ? `<a href="#/p/${p.id}">${esc(p.nombre)}</a>` : "—"}</td><td>${a.creado ? fd(a.creado) : "—"}</td><td>${a.fecha_limite ? fd(a.fecha_limite) : "—"}</td><td>${a.cerrado_en ? fd(a.cerrado_en) : "—"}</td><td>${pillE(a)}</td></tr>`; }).join("")}</table></div>` : `<p class="hint">Aún no hay acuerdos. Se crean en el bloque «Acuerdos» de la reunión.</p>`}</div>`;
}
