// Panel › Dirección › Seguimiento de la reunión diaria (solo SuperAdmin): KPIs de la reunión,
// puntualidad por persona, historial de reuniones y de acuerdos. Se pinta dentro de la hoja de Dirección.
const V = new URL(import.meta.url).search;
const L = await import("./reunion-lib.js" + V);
const MIN = 15;
const falta = e => !!e && /does not exist|schema cache|42P01|PGRST20[45]|Could not find/i.test((e.message || "") + (e.code || ""));

export async function bloqueSeguimiento(ctx, el) {
  const { sb, esc, S } = ctx;
  if (!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo)) { el.innerHTML = ""; return; } // solo SuperAdmin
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
    <p class="hint">Las ausencias justificadas no cuentan. Solo lo ve dirección. El historial de reuniones está en Reunión › Historial y los acuerdos en la pestaña Acuerdos.</p></div>`;
}
