// Mis tareas: las tareas de cada persona en un solo sitio. Es la misma tabla que los acuerdos del Pulso de fábrica:
// lo que se acuerda en el pulso aparece aquí solo a su responsable e implicados, y además cada uno puede crear tareas propias
// y asignarlas a otros. El SuperAdmin ve las de todo el equipo.
const V = new URL(import.meta.url).search;
const L = await import("./reunion-lib.js" + V);
const T = await import("./tareas-lib.js" + V);

const PRI_TXT = { alta: "Alta", normal: "Normal", baja: "Baja" };
const PILL = { "vencida": "bad", "vence hoy": "warn", "hecha": "ok", "hecha tarde": "ok", "programada": "info" };

export async function vTareas(ctx) {
  const { $app, S, sb, esc, fd, toast } = ctx;
  const real = S.perfilReal || S.perfil || {};
  const esSuper = !!(real.rol === "superadmin" && !S.verComo);
  const pf = S.perfil && (S.perfil.perfil || (S.perfil.rol === "superadmin" ? "superadmin" : null));
  const soloLee = pf === "lectura";
  const gestionaPulso = L.puedeReunion(S);
  const uid = S.user && S.user.id;
  const mias = T.misClaves(real, S.operarios || []);
  const op = real.operario_id ? (S.operarios || []).find(o => o.id === real.operario_id) : null;
  const miNombre = (op && op.nombre) || real.nombre || "";
  const autor = real.nombre || (S.user && S.user.email.split("@")[0]) || "";
  const hoy = L.isoLocal(), P = new Map(S.proyectos.map(p => [p.id, p]));
  const act = S.proyectos.filter(p => p.estado !== "Cerrado" && !p.archivado);
  const nombresOrg = L.nombresOrg(S);

  $app.innerHTML = `<div class="loading">Cargando tareas…</div>`;
  const [r, col, ase] = await Promise.all([
    sb.from("acuerdos").select("*").order("id", { ascending: false }).limit(1000),
    sb.from("acuerdos").select("origen", { head: true, count: "exact" }).limit(1),
    sb.from("reunion_asistentes").select("nombre").order("orden"),
  ]);
  if (r.error) { $app.innerHTML = `<div class="empty">No se pudieron cargar las tareas: ${esc(r.error.message)}</div>`; return; }
  // Hasta que se ejecute sql/047_tareas.sql solo se ven los acuerdos del pulso (sin tareas propias ni anotaciones)
  const sinSQL = !!col.error;
  const nombres = [...new Set([...((ase.data || []).map(a => a.nombre)), ...nombresOrg])].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
  let A = (r.data || []).map(t => ({ origen: "pulso", prioridad: "normal", ...t }));
  let vista = null, quien = "mias", abierto = null;
  const notas = new Map();

  const puedeEditar = t => !soloLee && (T.esPersonal(t) ? (esSuper || t.creado_por === uid || T.esMia(t, mias)) : gestionaPulso);
  const puedeBorrar = t => esSuper || (T.esPersonal(t) && t.creado_por === uid && !soloLee);
  const puedeAnotar = () => !soloLee && !sinSQL;

  const base = () => {
    if (quien === "todas") return A.filter(t => t.estado !== "reserva");
    if (quien === "encargadas") return A.filter(t => T.esPersonal(t) && t.creado_por === uid && !T.soyResponsable(t, mias));
    if (quien.startsWith("p:")) { const k = [T.clave(quien.slice(2))]; return A.filter(t => T.soyResponsable(t, k) || T.soyImplicado(t, k)); }
    return A.filter(t => T.esMia(t, mias, uid));
  };

  const fila = t => {
    const e = T.estado(t, hoy), p = P.get(t.proyecto_id), ab = abierto === t.id;
    const yoResp = T.soyResponsable(t, mias);
    const fechas = [T.inicio(t) ? `inicio ${fd(T.inicio(t))}` : "", t.fecha_limite ? `límite ${fd(t.fecha_limite)}` : "sin fecha límite"].filter(Boolean).join(" · ");
    return `<div class="tk pri-${esc(t.prioridad || "normal")} ${ab ? "abierta" : ""}" data-id="${t.id}">
      <button class="tk-cab" type="button" aria-expanded="${ab}" data-tg="${t.id}">
        <span class="tk-tx"><b>${esc(t.texto)}</b>
        <span class="code"><span class="tk-or">${T.esPersonal(t) ? "Tarea" : "Pulso"}</span>${yoResp ? "" : ` · ${esc(t.responsable || "Sin responsable")}`}${!yoResp && T.soyImplicado(t, mias) ? " (te implica)" : ""}${p ? " · " + esc(p.nombre) : ""} · ${fechas}${t.prioridad === "alta" ? ' · <span class="tk-alta">prioridad alta</span>' : ""}</span></span>
        <span class="pill ${PILL[e] || ""}">${esc(e)}</span>
      </button>
      ${ab ? detalle(t) : ""}
    </div>`;
  };

  const detalle = t => {
    const p = P.get(t.proyecto_id), n = notas.get(t.id), ed = puedeEditar(t);
    const campo = (tit, v) => v ? `<div class="tk-campo"><div class="code"><b>${tit}</b></div><div class="tk-largo">${esc(v)}</div></div>` : "";
    return `<div class="tk-det">
      <div class="tk-meta code">
        <span><b>Responsable</b> ${esc(t.responsable || "—")}</span>
        ${(t.implicados || []).length ? `<span><b>Implicados</b> ${esc(t.implicados.join(", "))}</span>` : ""}
        ${p ? `<span><b>Proyecto</b> <a href="#/p/${p.id}">${esc(p.codigo || "")} · ${esc(p.nombre)}</a></span>` : ""}
        <span><b>Prioridad</b> ${PRI_TXT[t.prioridad || "normal"]}</span>
        <span><b>Creada por</b> ${esc(t.autor || "—")}${T.esPersonal(t) ? "" : " en el Pulso de fábrica"}</span>
      </div>
      ${campo("Descripción", t.descripcion)}${campo("Observaciones", t.observaciones)}
      ${sinSQL ? "" : `<div class="tk-campo"><div class="code"><b>Anotaciones</b></div>
        ${n == null ? `<div class="code">Cargando…</div>` : n.length ? n.map(x => `<div class="tk-nota"><div class="code">${esc(x.autor || "—")} · ${new Date(x.creado).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}${x.autor_uid === uid || esSuper ? ` · <button class="link" type="button" data-nx="${x.id}">Borrar</button>` : ""}</div><div class="tk-largo">${esc(x.texto)}</div></div>`).join("") : `<div class="code">Todavía no hay anotaciones.</div>`}
        ${puedeAnotar() ? `<form class="tk-nf" data-nf="${t.id}"><input maxlength="500" placeholder="Añadir una anotación (avance, bloqueo, qué falta…)" aria-label="Nueva anotación" required><button class="btn sm" type="submit">Anotar</button></form>` : ""}</div>`}
      <div class="tk-acc">
        ${ed ? `<button class="btn ghost sm" type="button" data-ed="${t.id}">Editar</button>` : ""}
        ${ed && t.estado === "abierto" ? `<button class="btn lime sm" type="button" data-es="hecho" data-i="${t.id}">Hecha</button><button class="btn ghost sm" type="button" data-es="descartado" data-i="${t.id}">Descartar</button>` : ""}
        ${ed && ["hecho", "descartado"].includes(t.estado) ? `<button class="btn ghost sm" type="button" data-es="abierto" data-i="${t.id}">Reabrir</button>` : ""}
        ${puedeBorrar(t) ? `<button class="btn ghost sm" type="button" data-x="${t.id}">Eliminar</button>` : ""}
        ${!ed && !T.esPersonal(t) && !soloLee ? `<span class="code">Este acuerdo se cierra en el Pulso de fábrica. Puedes dejar anotaciones.</span>` : ""}
      </div>
    </div>`;
  };

  const pinta = () => {
    const B = base(), c = T.cuenta(B, hoy);
    if (!vista) vista = c.hoy ? "hoy" : "todas";
    const l = T.ordena(B.filter(t => T.enVista(t, vista, hoy)), hoy);
    const personas = esSuper ? [...new Set(A.flatMap(t => [t.responsable, ...(t.implicados || [])]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" })) : [];
    const vacio = { hoy: "Nada para hoy.", semana: "Nada pendiente esta semana.", vencidas: "No hay tareas vencidas.", todas: "No hay tareas abiertas.", cerradas: "Todavía no hay tareas cerradas." }[vista];
    $app.innerHTML = `<div class="tk-page">
      <div class="pj-top"><h1>Mis tareas</h1>${!soloLee && !sinSQL ? `<button class="btn" type="button" id="tk_n">Nueva tarea</button>` : ""}</div>
      <p class="hint">Tus tareas y los acuerdos del Pulso de fábrica en los que eres responsable o estás implicado.</p>
      ${sinSQL ? `<div class="card tk-aviso"><b>Falta un paso en la base de datos.</b> Mientras tanto ves tus acuerdos del Pulso; crear tareas propias y anotar estará disponible en cuanto se ejecute <span class="code">sql/047_tareas.sql</span>.</div>` : ""}
      <div class="kgrid">
        <div class="card k kt ${c.hoy ? "" : "okc"}"><b>${c.hoy}</b><span>Para hoy</span></div>
        <div class="card k kt"><b>${c.semana}</b><span>Esta semana</span></div>
        <div class="card k kt ${c.vencidas ? "badc" : "okc"}"><b>${c.vencidas}</b><span>Vencidas</span></div>
      </div>
      <div class="card">
        <div class="tk-fil">
          <div class="chips" role="tablist">${T.VISTAS.map(([k, t]) => `<button class="chip sm ${vista === k ? "on" : ""}" type="button" role="tab" aria-selected="${vista === k}" data-v="${k}">${t}${k !== "cerradas" ? ` <small>${c[k]}</small>` : ""}</button>`).join("")}</div>
          ${sinSQL && !esSuper ? "" : `<select id="tk_q" aria-label="De quién">
            <option value="mias" ${quien === "mias" ? "selected" : ""}>Mis tareas</option>
            ${sinSQL ? "" : `<option value="encargadas" ${quien === "encargadas" ? "selected" : ""}>Encargadas por mí a otros</option>`}
            ${esSuper ? `<option value="todas" ${quien === "todas" ? "selected" : ""}>Todo el equipo</option>${personas.map(n => `<option value="p:${esc(n)}" ${quien === "p:" + n ? "selected" : ""}>${esc(n)}</option>`).join("")}` : ""}
          </select>`}
        </div>
        ${l.length ? l.map(fila).join("") : `<p class="hint" style="margin:10px 0 0">${vacio}</p>`}
      </div></div>`;
    bind();
  };

  const cargaNotas = async id => {
    if (sinSQL || notas.has(id)) return;
    const { data, error } = await sb.from("tarea_notas").select("*").eq("acuerdo_id", id).order("creado");
    notas.set(id, error ? [] : data || []);
    if (abierto === id) pinta();
  };

  const guarda = async (id, c, msg) => {
    const { error } = await sb.from("acuerdos").update({ ...c, actualizado: new Date().toISOString() }).eq("id", id);
    if (error) { toast("No se pudo guardar: " + error.message); return false; }
    A = A.map(t => t.id === id ? { ...t, ...c } : t); if (msg) toast(msg); pinta(); return true;
  };

  const bind = () => {
    $app.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { vista = b.dataset.v; pinta(); });
    const q = $app.querySelector("#tk_q"); if (q) q.onchange = () => { quien = q.value; pinta(); };
    $app.querySelectorAll("[data-tg]").forEach(b => b.onclick = () => { const id = +b.dataset.tg; abierto = abierto === id ? null : id; pinta(); if (abierto) cargaNotas(id); });
    $app.querySelectorAll("[data-es]").forEach(b => b.onclick = () => {
      const e = b.dataset.es;
      guarda(+b.dataset.i, { estado: e, cerrado_en: e === "abierto" ? null : hoy }, e === "hecho" ? "Tarea hecha" : e === "abierto" ? "Tarea reabierta" : "Tarea descartada");
    });
    $app.querySelectorAll("[data-x]").forEach(b => b.onclick = async () => {
      if (!confirm("¿Eliminar esta tarea y sus anotaciones? No se puede deshacer.")) return;
      const id = +b.dataset.x, { error } = await sb.from("acuerdos").delete().eq("id", id);
      if (error) return toast("No se pudo eliminar: " + error.message);
      A = A.filter(t => t.id !== id); abierto = null; toast("Tarea eliminada"); pinta();
    });
    $app.querySelectorAll("[data-nf]").forEach(f => f.onsubmit = async ev => {
      ev.preventDefault();
      const id = +f.dataset.nf, i = f.querySelector("input"), texto = i.value.trim(); if (!texto) return;
      const { data, error } = await sb.from("tarea_notas").insert({ acuerdo_id: id, texto, autor }).select().single();
      if (error) return toast("No se pudo anotar: " + error.message);
      notas.set(id, [...(notas.get(id) || []), data]); pinta();
    });
    $app.querySelectorAll("[data-nx]").forEach(b => b.onclick = async () => {
      if (!confirm("¿Borrar esta anotación?")) return;
      const nid = +b.dataset.nx, { error } = await sb.from("tarea_notas").delete().eq("id", nid);
      if (error) return toast("No se pudo borrar: " + error.message);
      notas.forEach((v, k) => notas.set(k, v.filter(x => x.id !== nid))); pinta();
    });
    $app.querySelectorAll("[data-ed]").forEach(b => b.onclick = () => formulario(A.find(t => t.id === +b.dataset.ed)));
    const n = $app.querySelector("#tk_n"); if (n) n.onclick = () => formulario(null);
  };

  // Alta y edición. En los acuerdos del pulso la fecha de inicio es la del pulso y no se cambia aquí.
  const formulario = t => {
    const nueva = !t, pulso = !!t && !T.esPersonal(t);
    const v = t || { texto: "", responsable: miNombre, implicados: [], fecha_inicio: hoy, prioridad: "normal" };
    const box = document.createElement("div");
    box.innerHTML = `<div class="modal" id="tk_m"><form class="card mbox frm tk-form" aria-labelledby="tk_h">
      <h2 id="tk_h" style="margin:0 0 10px">${nueva ? "Nueva tarea" : pulso ? "Editar acuerdo del pulso" : "Editar tarea"}</h2>
      <label>Título<input id="tf_t" maxlength="200" required value="${esc(v.texto || "")}" placeholder="Qué hay que hacer, en una frase"></label>
      <label>Descripción<textarea id="tf_d" rows="3" maxlength="2000" placeholder="Detalle de la tarea (opcional)">${esc(v.descripcion || "")}</textarea></label>
      <label>Observaciones<textarea id="tf_o" rows="2" maxlength="2000" placeholder="Notas fijas: contexto, condiciones… (opcional)">${esc(v.observaciones || "")}</textarea></label>
      <div class="two"><label>Responsable<input id="tf_r" list="tf_rl" value="${esc(v.responsable || "")}" placeholder="Nombre y primer apellido"></label>
        <label>Prioridad<select id="tf_p">${["alta", "normal", "baja"].map(k => `<option value="${k}" ${(v.prioridad || "normal") === k ? "selected" : ""}>${PRI_TXT[k]}</option>`).join("")}</select></label></div>
      <datalist id="tf_rl">${nombres.map(n => `<option value="${esc(n)}">`).join("")}</datalist>
      <div class="code" style="margin-bottom:4px">Implicados</div>${L.impHTML(esc, nombresOrg, v.implicados || [])}
      <div class="two" style="margin-top:10px">${pulso ? `<label>Fecha de inicio<input value="${fd(v.creado)}" disabled><small>La del pulso</small></label>` : `<label>Fecha de inicio<input id="tf_i" type="date" value="${v.fecha_inicio || ""}"></label>`}
        <label>Fecha límite<input id="tf_l" type="date" value="${v.fecha_limite || ""}"></label></div>
      <label>Proyecto<select id="tf_pr"><option value="">Sin proyecto</option>${act.map(p => `<option value="${p.id}" ${p.id === v.proyecto_id ? "selected" : ""}>${esc(p.codigo || "")} · ${esc(p.nombre)}</option>`).join("")}</select></label>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px"><button type="button" class="btn ghost" id="tf_x">Cancelar</button><button class="btn" type="submit">${nueva ? "Crear tarea" : "Guardar cambios"}</button></div>
    </form></div>`;
    document.body.appendChild(box);
    const f = box.querySelector("form"), cierra = () => { box.remove(); document.removeEventListener("keydown", esc_); };
    const esc_ = e => { if (e.key === "Escape") cierra(); };
    document.addEventListener("keydown", esc_);
    L.impBind(f, esc, nombresOrg);
    box.querySelector("#tf_x").onclick = cierra;
    box.querySelector(".modal").onclick = e => { if (e.target.id === "tk_m") cierra(); };
    f.querySelector("#tf_t").focus();
    f.onsubmit = async ev => {
      ev.preventDefault();
      const texto = f.querySelector("#tf_t").value.trim(); if (!texto) return toast("Escribe el título de la tarea.");
      const ini = pulso ? v.creado : (f.querySelector("#tf_i").value || null), lim = f.querySelector("#tf_l").value || null;
      if (ini && lim && lim < ini) return toast("La fecha límite no puede ser anterior a la de inicio.");
      const c = { texto, descripcion: f.querySelector("#tf_d").value.trim() || null, observaciones: f.querySelector("#tf_o").value.trim() || null,
        responsable: f.querySelector("#tf_r").value.trim() || null, prioridad: f.querySelector("#tf_p").value, implicados: L.impLee(f),
        fecha_limite: lim, proyecto_id: +f.querySelector("#tf_pr").value || null };
      if (!pulso) c.fecha_inicio = ini;
      if (nueva) {
        const { data, error } = await sb.from("acuerdos").insert({ ...c, origen: "personal", estado: "abierto", creado: hoy, autor, creado_por: uid }).select().single();
        if (error) return toast("No se pudo crear la tarea: " + error.message);
        A = [data, ...A]; cierra();
        toast(T.soyResponsable(data, mias) ? "Tarea creada" : "Tarea creada. La verás también en «Encargadas por mí a otros».");
        vista = T.enVista(data, vista, hoy) ? vista : "todas"; pinta();
      } else if (await guarda(t.id, c, "Cambios guardados")) cierra();
    };
  };

  pinta();
}
