// Historial de avances de producción: cada corte, fabricación, pintura, carga y fase marcada, con fecha y quién.
// Lo rellena la base de datos sola (tabla «avances»); solo lo ven superadmin, Oficina técnica, encargado y team leader.
const TIPOS = [
  ["fases", "Fases", /^(Empieza|Termina|Desmarca) /, "#2F7FD8"],
  ["doc", "Documentación", /^Documentaci/, "#8E9C9C"],
  ["inc", "Incidencias", /incidencia/i, "#E62643"],
  ["corte", "Corte", /cort|etiquet/i, "#5B6770"],
  ["pint", "Pintura", /pintura/i, "#E8833A"],
  ["carga", "Carga", /carg/i, "#1F3A5F"],
  ["fab", "Fabricación", /fabric|terminad/i, "#7BB13C"],
];
const tipoDe = a => (TIPOS.find(t => t[2].test(a || "")) || ["otro", "Otro", null, "#AEB9B9"]);
const iso = d => d.toISOString().slice(0, 10);
const st = { desde: "", hasta: "", proy: "", tipo: "", q: "" };

export async function vHistorial(ctx) {
  const { $app, S, sb, esc, toast } = ctx;
  if (!st.desde) { const h = new Date(), d = new Date(); d.setDate(d.getDate() - 7); st.desde = iso(d); st.hasta = iso(h); }
  const pN = id => { const p = S.proyectos.find(x => x.id === id); return p ? [p.codigo, p.nombre] : ["—", "Proyecto borrado"]; };
  const proys = S.proyectos.filter(p => !p.archivado).slice().sort((a, b) => (a.codigo || "").localeCompare(b.codigo || ""));
  $app.innerHTML = `
    <div class="pj-top"><h1 class="h1">Historial de producción<span class="cur">_</span></h1></div>
    <p class="hint">Cada avance que se marca en taller (corte, fabricación, pintura, carga, fases y documentación), con la hora y quién lo hizo. Se guarda solo; aquí solo se consulta.</p>
    <div class="card frm hv-fil">
      <label>Desde<input type="date" id="hv_d" value="${st.desde}"></label>
      <label>Hasta<input type="date" id="hv_h" value="${st.hasta}"></label>
      <label class="hv-p">Proyecto<select id="hv_p"><option value="">Todos</option>${proys.map(p => `<option value="${p.id}" ${String(p.id) === st.proy ? "selected" : ""}>${esc(p.codigo || "")} · ${esc(p.nombre)}</option>`).join("")}</select></label>
      <label class="hv-q">Buscar<input id="hv_q" placeholder="Persona, referencia, elemento…" value="${esc(st.q)}"></label>
    </div>
    <div class="hv-tipos" id="hv_t"></div>
    <div id="hv_res"><div class="card"><div class="code">Cargando…</div></div></div>`;
  let filas = [];
  const pinta = () => {
    const q = st.q.trim().toLowerCase();
    const vis = filas.filter(f => (!st.tipo || tipoDe(f.accion)[0] === st.tipo) && (!q || [f.quien, f.detalle, f.accion, ...pN(f.proyecto_id)].join(" ").toLowerCase().includes(q)));
    const cuenta = t => filas.filter(f => tipoDe(f.accion)[0] === t).length;
    $app.querySelector("#hv_t").innerHTML = `<button class="chip ${!st.tipo ? "on" : ""}" data-t="">Todo · ${filas.length}</button>` +
      TIPOS.map(([k, t, , c]) => `<button class="chip ${st.tipo === k ? "on" : ""}" data-t="${k}"><i class="hv-dot" style="background:${c}"></i>${t} · ${cuenta(k)}</button>`).join("") +
      `<button class="chip" id="hv_csv">⬇ CSV</button>`;
    $app.querySelectorAll("#hv_t [data-t]").forEach(b => b.onclick = () => { st.tipo = b.dataset.t; pinta(); });
    $app.querySelector("#hv_csv").onclick = () => {
      const L = [["Fecha", "Hora", "Proyecto", "Nombre proyecto", "Nivel", "Detalle", "Acción", "Quién"], ...vis.map(f => { const d = new Date(f.fecha), [c, n] = pN(f.proyecto_id); return [d.toLocaleDateString("es-ES"), d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }), c, n, f.nivel, f.detalle || "", f.accion, f.quien || ""]; })];
      const csv = "﻿" + L.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `historial-produccion-${st.desde}-${st.hasta}.csv`; a.click();
    };
    if (!vis.length) { $app.querySelector("#hv_res").innerHTML = `<div class="card"><div class="code">No hay avances con estos filtros.</div></div>`; return; }
    const porDia = {}; vis.forEach(f => { const k = new Date(f.fecha).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }); (porDia[k] = porDia[k] || []).push(f); });
    $app.querySelector("#hv_res").innerHTML = Object.entries(porDia).map(([dia, l]) => `<div class="card hv-dia"><h2>${dia[0].toUpperCase() + dia.slice(1)} <small class="code">${l.length} avance${l.length > 1 ? "s" : ""}</small></h2>
      ${l.map(f => { const [, , , col] = tipoDe(f.accion), [c, n] = pN(f.proyecto_id); return `<div class="hv-f">
        <span class="hv-h">${new Date(f.fecha).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span>
        <span class="hv-a" style="--c:${col}">${esc(f.accion)}</span>
        <span class="hv-d"><b>${esc(f.detalle || "—")}</b><i>${esc(f.nivel || "")} · ${esc(c)} ${esc(n)}</i></span>
        <span class="hv-w">${esc(f.quien || "—")}${f.origen && f.origen !== "app" ? ` <i class="code" title="Recuperado de fechas ya guardadas antes de crear el historial">histórico</i>` : ""}</span>
      </div>`; }).join("")}</div>`).join("") + (filas.length >= 3000 ? `<p class="hint">Se muestran los 3.000 avances más recientes del periodo; acota las fechas para ver el resto.</p>` : "");
  };
  const carga = async () => {
    let q = sb.from("avances").select("*").gte("fecha", st.desde + "T00:00:00").lte("fecha", st.hasta + "T23:59:59").order("fecha", { ascending: false }).limit(3000);
    if (st.proy) q = q.eq("proyecto_id", +st.proy);
    const { data, error } = await q;
    if (error) { toast("No se pudo leer el historial: " + error.message); return; }
    filas = data || []; pinta();
  };
  $app.querySelector("#hv_d").onchange = e => { st.desde = e.target.value; carga(); };
  $app.querySelector("#hv_h").onchange = e => { st.hasta = e.target.value; carga(); };
  $app.querySelector("#hv_p").onchange = e => { st.proy = e.target.value; carga(); };
  let tq; $app.querySelector("#hv_q").oninput = e => { clearTimeout(tq); tq = setTimeout(() => { st.q = e.target.value; pinta(); }, 200); };
  carga();
}
