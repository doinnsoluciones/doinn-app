// Pestaña Reunión › Historial: lo ven todos los que asisten a la reunión (y el SuperAdmin).
// Solo el SuperAdmin puede abrir una reunión pasada para corregirla o eliminarla.
const V = new URL(import.meta.url).search;
const L = await import("./reunion-lib.js" + V);
const MIN = 15;
const falta = e => !!e && /does not exist|schema cache|42P01|PGRST20[45]|Could not find/i.test((e.message || "") + (e.code || ""));

export async function vHistorial(ctx) {
  const { $app, S, sb, esc, toast } = ctx;
  if (!L.puedeReunion(S)) { $app.innerHTML = `<div class="empty">El historial es para quienes asisten al pulso de fábrica.</div>`; return; }
  const esSuper = !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);
  $app.innerHTML = `<div class="loading">Cargando el historial…</div>`;
  const desde = L.suma(L.isoLocal(), -180);
  const [dias, asi, ase, ext] = await Promise.all([
    sb.from("reunion_dia").select("*").gte("fecha", desde).order("fecha", { ascending: false }),
    sb.from("reunion_asistencia").select("fecha,asistente_id,estado").gte("fecha", desde),
    sb.from("reunion_asistentes").select("id,nombre").order("orden"),
    sb.from("pulso_externos").select("fecha,operario_id,estado").gte("fecha", desde).in("estado", ["presente", "tarde"]),
  ]);
  if ([dias, asi, ase].some(r => falta(r.error))) { $app.innerHTML = `${L.pnav(S, "reunion")}<div class="card">Faltan las tablas de la reunión.</div>`; return; }
  const D = dias.data || [], AS = asi.data || [], N = new Map((ase.data || []).map(a => [a.id, a.nombre]));
  const fl = f => new Date(f + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const pres0 = f => AS.filter(x => x.fecha === f && (x.estado === "presente" || x.estado === "tarde")).map(x => N.get(x.asistente_id) || "").filter(Boolean);
  const pres = f => { const d = D.find(x => x.fecha === f) || {}; return [...pres0(f), ...(Array.isArray(d.invitados) ? d.invitados.map(n => n + " (invitado)") : [])]; };
  const O = new Map((S.operarios || []).map(o => [o.id, o.nombre]));
  const exts = f => (ext.data || []).filter(x => x.fecha === f).map(x => O.get(x.operario_id) || "Externo dado de baja");
  const fila = d => { const p = pres(d.fecha), x = exts(d.fecha); return `<tr><td><b>${esc(fl(d.fecha))}</b></td><td>${esc(d.modera || "—")}</td>
    <td>${d.cerrada ? `<span class="pill ${d.duracion_min > MIN ? "bad" : "ok"}">${d.duracion_min} min</span>` : d.hora_inicio ? `<span class="pill warn">sin cerrar</span>` : `<span class="code">sin empezar</span>`}</td>
    <td title="${esc(p.join(", "))}">${p.length || "—"}</td><td title="${esc(x.join(", "))}">${x.length || "—"}</td><td>${esc((d.notas || "").slice(0, 140))}</td>
    <td style="white-space:nowrap"><a class="btn ghost sm" href="#/panel/reunion/${d.fecha}">${esSuper ? "Abrir / editar" : "Ver"}</a>${esSuper ? ` <button class="btn ghost sm" data-del="${d.fecha}">Eliminar</button>` : ""}</td></tr>`; };
  $app.innerHTML = `${L.pnav(S, "reunion")}
    <div class="card"><div class="pj-top"><h2>Historial del pulso de fábrica <small class="code">últimos 6 meses</small></h2><a class="btn sm" href="#/panel/reunion">← Pulso de hoy</a></div>
    ${D.length ? `<div style="overflow-x:auto"><table class="f"><tr><th>Día</th><th>Dirige</th><th>Duración</th><th>Asistentes</th><th>Externos</th><th>Notas</th><th></th></tr>${D.map(fila).join("")}</table></div>` : `<p class="hint">Aún no hay reuniones guardadas. Aparecerán aquí al pulsar «Empezar» en la pestaña Reunión.</p>`}
    <p class="hint">«Asistentes» cuenta los presentes, los que llegaron tarde y los invitados; «Externos», los externos y subcontratas que vinieron a fábrica (pasa el ratón para ver los nombres).${esSuper ? " Como SuperAdmin puedes abrir cualquier día para corregirlo o eliminarlo." : " Para corregir un día, habla con dirección."}</p></div>`;
  $app.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
    const f = b.dataset.del;
    if (!confirm(`¿Eliminar el pulso del ${f}?\n\nSe borran su asistencia, sus notas y su foto de KPIs. Los acuerdos NO se borran. No se puede deshacer.`)) return;
    for (const t of ["reunion_asistencia", "pulso_externos", "kpi_diario", "reunion_dia"]) {
      const { error } = await sb.from(t).delete().eq("fecha", f);
      if (error && !(t === "pulso_externos" && falta(error))) return toast("No se pudo eliminar: " + error.message);
    }
    toast("Pulso eliminado"); vHistorial(ctx);
  });
}
