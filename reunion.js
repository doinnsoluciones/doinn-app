// Pulso de fábrica, antes «reunión diaria» (15 min, de oficina técnica a la carga del camión; sin montaje ni horas).
// Orden del día: asistencia · fijos en fábrica frente a montaje · ayer · situación de fábrica · riesgos e incidencias · cargas de las 5 próximas semanas · acuerdos.
// Los KPIs salen solos de lo que ya se escanea y se planifica; la reunión solo añade asistencia, acuerdos y notas.
// La asistencia de externos y subcontratas necesita además sql/054_pulso_externos.sql.
// Requiere ejecutar sql/040_reunion.sql una vez. Sin esas tablas la pantalla funciona en solo lectura.
const V = new URL(import.meta.url).search;
const { ordenProyectos, semaforo, enMarcha, caido: caidoR, confirmado: confirmadoR } = await import("./estados.js" + V);
const L = await import("./reunion-lib.js" + V);

const MIN = 15; // duración objetivo
const ESTADOS = [["presente", "Presente"], ["tarde", "Tarde"], ["ausente", "Ausente"]];
const FALLBACK = ["Juan Pedro Belmonte", "Oscar Lobato", "Rafa Villar", "Rubén Escrich", "Said Harbi"];
// Estilos propios de la pestaña (se inyectan una vez)
const CSS = `.rn{--c-v:#93D500;--c-a:#F2C200;--c-o:#F58A2E;--c-r:#C8102E;--c-g:#8E9C9C;--c-n:var(--ink)}
.rn .as-presente{--c:var(--c-v);--on:#fff}.rn .as-tarde{--c:var(--c-o);--on:#fff}.rn .as-ausente{--c:var(--c-r);--on:#fff}
.rn .chip.as{background:color-mix(in srgb,var(--c) 5%,transparent);border-color:color-mix(in srgb,var(--c) 22%,transparent);color:var(--muted2)}
.rn .chip.as.on{background:var(--c);border-color:var(--c);color:var(--on);font-weight:600;text-shadow:0 1px 1px rgba(0,0,0,.28)}
.rn .kt.tn-v{--c:var(--c-v)}.rn .kt.tn-a{--c:var(--c-a)}.rn .kt.tn-o{--c:var(--c-o)}.rn .kt.tn-r{--c:var(--c-r)}.rn .kt.tn-g{--c:var(--c-g)}.rn .kt.tn-n{--c:var(--c-n)}
.rn .kt[class*="tn-"]{background:color-mix(in srgb,var(--c) 9%,var(--card));border:1px solid color-mix(in srgb,var(--c) 32%,transparent);border-left:6px solid var(--c)}
.rn-np{display:inline-block;margin:3px 4px 0 0;padding:3px 10px;border-radius:999px;font-size:12.5px;background:color-mix(in srgb,var(--c) 11%,transparent);border:1px solid color-mix(in srgb,var(--c) 40%,transparent)}
.rn-np.tn-v{--c:var(--c-v)}.rn-np.tn-a{--c:var(--c-a)}.rn-np.tn-o{--c:var(--c-o)}.rn-np.tn-g{--c:var(--c-g)}
.rn .pill.warn{background:color-mix(in srgb,var(--c-o) 18%,transparent);color:var(--s-o-t,#A2490B)}
.rn-fb{display:grid;grid-template-columns:150px 1fr 52px;gap:10px;align-items:center;margin:8px 0}.rn-fn{display:flex;flex-direction:column}.rn-fbar{position:relative;height:22px;background:#EEF1F4;border-radius:6px}.rn-fseg{display:flex;height:100%;border-radius:6px;overflow:hidden}.rn-fseg i{display:block;height:100%}.rn-fnum{font-size:20px;text-align:right}@media(max-width:560px){.rn-fb{grid-template-columns:1fr 52px}.rn-fbar{grid-column:1/3}}
.rn-cab{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}
.rn h2{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.rn-min{background:var(--ink);color:var(--on-ink)}
.rn-fila{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid var(--line)}
.rn-ch{display:flex;flex-wrap:wrap;gap:6px}
.rn .chip.sm{height:36px;padding:0 12px;font-size:13px}
.rn .chip:disabled{opacity:.45}
.rn .chip.rn-w{background:var(--amber);border-color:var(--amber);color:#fff}
.rn-tm{font-size:22px;font-variant-numeric:tabular-nums}
.rn-tm.rn-late{color:var(--red)}
.rn-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:12px}
.rn-form input,.rn-form select,.rn textarea{height:40px;border:1px solid var(--line);border-radius:10px;padding:0 10px;font:inherit;background:var(--field);color:var(--ink)}
.rn textarea{height:auto;width:100%;padding:8px 10px;box-sizing:border-box}
.rn-form #rn_t{grid-column:1/-1}
.rn-ac .r{display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.rn-cerr{margin-top:10px}
.rn-kper{align-items:stretch}.rn-kper .kt{display:flex;flex-direction:column;justify-content:flex-start}.rn-tnom{display:flex;flex-wrap:wrap;gap:4px;margin-top:10px}.rn-tnom .rn-np{margin:0;background:var(--card)}
.rn-titems{display:flex;flex-direction:column;gap:6px;margin-top:10px}.rn-it{background:var(--card);border:1px solid color-mix(in srgb,var(--c) 35%,transparent);border-radius:8px;padding:7px 9px;font-size:13px}.rn-it b,.rn-it a{font-size:13px!important;line-height:1.3!important;font-weight:700}.rn-it .code b{font-weight:700}.rn-it-m{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-top:4px}
.rn-semhoy{font-size:15px;font-weight:600;margin:2px 0 10px}
.rn-sem{background:color-mix(in srgb,#93D500 var(--a),transparent);border:1px solid color-mix(in srgb,#93D500 calc(var(--a) + 14%),transparent);border-radius:12px;padding:8px 12px;margin:8px 0}
.rn-sem-h{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:4px}.rn-sem-h b{font-size:15px}
.rn-semt{background:transparent;table-layout:fixed;width:100%}.rn-semt th:nth-child(1){width:110px}.rn-semt th:nth-child(3){width:15%}.rn-semt th:nth-child(4){width:26%}.rn-semt th:nth-child(5){width:170px}.rn-semt td{overflow-wrap:anywhere}.rn-semt .pill{white-space:normal;line-height:1.25}.rn-semt td,.rn-semt th{background:transparent}
.rn-semt tr.rn-pas{opacity:.5}
.ac-fo{display:flex;flex-direction:column;gap:2px}.ac-fo input{width:100%;box-sizing:border-box}
.ac-ed textarea,.ac-ed input,.ac-ed select{width:100%;box-sizing:border-box;margin-top:3px}.ac-ed label{display:flex;flex-direction:column}
@media(max-width:640px){.rn-semt th:nth-child(3),.rn-semt td:nth-child(3),.rn-semt th:nth-child(5),.rn-semt td:nth-child(5){display:none}.rn-semt th:nth-child(1){width:72px}.rn-semt th:nth-child(4){width:34%}.ac-ed{grid-template-columns:1fr!important}}`;
const falta = e => !!e && /does not exist|schema cache|42P01|PGRST20[45]|Could not find/i.test((e.message || "") + (e.code || ""));

export async function vReunion(ctx, fechaParam) {
  const { $app, S, sb, esc, toast, can, stats, fd, dias } = ctx;
  if (!document.getElementById("rn-css")) { const st = document.createElement("style"); st.id = "rn-css"; st.textContent = CSS; document.head.appendChild(st); }
  if (!fechaParam) fechaParam = location.hash.replace(/^#\/?/, "").split("/")[2] || "";
  if (!L.puedeReunion(S)) { $app.innerHTML = `<div class="empty">El pulso de fábrica es para oficina técnica, encargado, team leader y logística.</div>`; return; }
  const hoy = L.isoLocal();
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(fechaParam || "") ? fechaParam : hoy;
  if (fechaParam === "historial") return (await import("./reunion-historial.js" + V)).vHistorial(ctx);
  const esSuper = !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);
  const edita = fecha === hoy || esSuper;
  const autor = (S.perfilReal && S.perfilReal.nombre) || (S.perfil && S.perfil.nombre) || S.user.email.split("@")[0];
  $app.innerHTML = `<div class="loading">Preparando el pulso de fábrica…</div>`;
  if (window.__rnRef) { clearInterval(window.__rnRef); window.__rnRef = null; }
  try { if (ctx.recargar) await ctx.recargar(); } catch { } // el PC de la sala está siempre abierto: datos frescos al entrar
  window.__rnRef = setInterval(() => { // cada 5 min, sin molestar si se está escribiendo
    if (!/^#\/panel\/reunion(\/\d{4}-\d{2}-\d{2})?$/.test(location.hash)) { clearInterval(window.__rnRef); window.__rnRef = null; return; }
    const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest(".rn")) return;
    vReunion(ctx, fechaParam);
  }, 300000);

  // ---------- carga de datos ----------
  const [fe0] = await Promise.all([sb.from("festivos").select("fecha,ambito").gte("fecha", L.suma(fecha, -12)).lte("fecha", L.suma(fecha, 12))]);
  const fest = new Set((fe0.data || []).map(f => f.fecha));
  const ayer = L.diaAnterior(fecha, fest), sig = L.diaSiguiente(fecha, fest), desde30 = L.suma(fecha, -30);
  const ini = ayer + "T00:00:00", fin = fecha + "T00:00:00";
  const [fab, car, jor, asg, ase, dia, asi, acu, kpi, ext] = await Promise.all([
    sb.from("elementos").select("id,proyecto_id,cantidad").eq("estado_fab", "Hecho").gte("fecha_fab", ini).lt("fecha_fab", fin),
    sb.from("elementos").select("id,proyecto_id,cantidad").eq("estado_carga", "Cargado").gte("fecha_cargado", ini).lt("fecha_cargado", fin),
    sb.from("jornadas").select("operario_id,fecha,codigo,proyecto_id").gte("fecha", fecha).lte("fecha", sig),
    sb.from("asignaciones").select("operario_id,proyecto_id,fase,fecha_inicio,fecha_fin").lte("fecha_inicio", sig).gte("fecha_fin", fecha),
    sb.from("reunion_asistentes").select("*").eq("activo", true).order("orden"),
    sb.from("reunion_dia").select("*").eq("fecha", fecha).maybeSingle(),
    sb.from("reunion_asistencia").select("*").eq("fecha", fecha),
    sb.from("acuerdos").select("*").or(`estado.eq.abierto,estado.eq.reserva,cerrado_en.gte.${desde30}`).order("fecha_limite", { ascending: true, nullsFirst: false }),
    sb.from("kpi_diario").select("*").lt("fecha", fecha).order("fecha", { ascending: false }).limit(7),
    sb.from("pulso_externos").select("*").eq("fecha", fecha),
  ]);
  const sinTablas = [ase, dia, asi, acu, kpi].some(r => falta(r.error));
  const lee = r => (r && !r.error && r.data) || null;
  const E = {
    asistentes: lee(ase) && lee(ase).length ? lee(ase) : FALLBACK.map((n, i) => ({ id: -(i + 1), nombre: n })),
    dia: lee(dia) || { fecha }, asistencia: lee(asi) || [], acuerdos: (lee(acu) || []).filter(a => a.origen !== "personal"), kpi: lee(kpi) || [], externos: lee(ext) || [],
  };
  const fallbackAsist = !(lee(ase) && lee(ase).length);
  const sinInvit = !!(lee(dia) && !("invitados" in lee(dia))) && !!lee(dia);
  const invit = () => Array.isArray(E.dia.invitados) ? E.dia.invitados : [];
  const nombresReu = () => [...E.asistentes.map(s => s.nombre), ...invit()];

  // ---------- cálculo (todo sale de lo ya registrado) ----------
  const act = S.proyectos.filter(p => p.estado !== "Cerrado" && !p.archivado && enMarcha(p)).sort(ordenProyectos);
  const nombresOrg = L.nombresOrg(S);
  const P = new Map(S.proyectos.map(p => [p.id, p]));
  const filas = r => (r && !r.error && r.data) || [];
  const nElem = l => l.length, uds = l => l.reduce((a, x) => a + (+x.cantidad || 1), 0);
  const fabAyer = filas(fab), cargAyer = filas(car);
  const cargasPrev = act.filter(p => p.fecha_carga === ayer).map(p => { const st = stats(p.id); return { p, st, ok: !!st.nC && st.carN === st.nC }; });
  const semaf = act.map(p => ({ p, st: stats(p.id), s: semaforo(p, stats(p.id)) }));
  const rojos = semaf.filter(x => x.s.n === "rojo");
  const ambar7 = semaf.filter(x => x.s.n === "ambar" && x.s.d !== null && x.s.d >= 0 && x.s.d <= 7);
  const incs = S.incs || [];
  const calcReparto = f => L.repartoPersonal({ operarios: S.operarios, jornadas: filas(jor), asignaciones: filas(asg), fecha: f, proyectos: S.proyectos });
  let repHoy = calcReparto(fecha), repSig = calcReparto(sig);

  // ---------- pintado ----------
  const proyLink = p => p ? `<a href="#/p/${p.id}"><b>${esc(p.nombre)}</b></a> <span class="code">${esc(p.codigo || "")}</span>` : `<b>Sin proyecto asignado</b>`;
  const tile = (n, l, c = "") => `<div class="card k kt ${c}"><b>${n}</b><span>${l}</span></div>`;
  const minutosTxt = m => `<span class="pill rn-min">${m}'</span>`;
  const larga = new Date(fecha + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const abiertos = () => E.acuerdos.filter(a => a.estado === "abierto");
  const semHoy = L.semanaISO(fecha);
  const pCls = n => n === "rojo" ? "bad" : n === "ambar" ? "warn" : "ok";

  const bloqueAsistencia = () => {
    const por = new Map(E.asistencia.map(a => [a.asistente_id, a.estado]));
    const marcados = E.asistentes.filter(s => por.has(s.id)).length;
    return `<div class="card"><h2>1 · Asistencia ${minutosTxt(1)} <small class="code">${marcados}/${E.asistentes.length} marcados</small></h2>
      ${E.asistentes.map(s => `<div class="rn-fila"><b>${esc(s.nombre)}</b><div class="rn-ch">${ESTADOS.map(([k, t]) => `<button class="chip sm as as-${k} ${por.get(s.id) === k ? "on" : ""}" data-as="${s.id}" data-e="${k}" ${edita && !fallbackAsist && !sinTablas ? "" : "disabled"}>${t}</button>`).join("")}</div></div>`).join("")}
      ${bloqueInvitados()}
      ${bloqueExternos()}
      ${fallbackAsist ? `<p class="hint">Los asistentes se guardan al ejecutar el SQL de la reunión.</p>` : ""}</div>`;
  };
  const bloqueInvitados = () => {
    const ok = edita && !sinTablas && !sinInvit, lst = invit();
    const fijos = new Set(E.asistentes.map(s => s.nombre));
    const equipo = [...new Set((S.operarios || []).filter(o => o.activo !== false && ["Fronts", "OT", "Taller"].includes(o.grupo)).map(o => (o.nombre || "").trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y, "es", { sensitivity: "base" })).filter(n => !fijos.has(n) && !lst.includes(n));
    return `<div class="rn-inv"><div class="code">Invitados y suplentes${lst.length ? ` · ${lst.length}` : ""}</div>
      ${lst.map((n, i) => `<div class="rn-fila"><b>${esc(n)}</b><div class="rn-ch"><span class="pill ok">Invitado</span>${ok ? `<button class="btn ghost sm" data-inv-del="${i}" title="Quitar invitado" aria-label="Quitar invitado"><svg class="ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>` : ""}</div></div>`).join("")}
      ${ok ? `<div class="rn-ch rn-inv-add"><select id="rn_inv_s" aria-label="Invitado del equipo"><option value="">Elegir del equipo de Doinn…</option>${equipo.map(n => `<option>${esc(n)}</option>`).join("")}<option value="__mano">Otra persona (escribir a mano)…</option></select><input id="rn_inv_x" placeholder="Nombre y empresa" maxlength="80" style="display:none"><button type="button" class="btn ghost sm" id="rn_inv_a">Añadir invitado</button></div>` : sinInvit ? `<p class="hint">Para añadir invitados hay que ejecutar el SQL 046.</p>` : ""}</div>`;
  };
  const bloqueExternos = () => {
    const X = L.externosDia({ operarios: S.operarios, jornadas: filas(jor), asignaciones: filas(asg), marcas: E.externos, fecha });
    const por = new Map(E.externos.map(m => [m.operario_id, m.estado])), ok = edita && !ext.error;
    const n = X.lista.filter(x => por.has(x.o.id)).length, vino = X.lista.filter(x => ["presente", "tarde"].includes(por.get(x.o.id))).length;
    const fuera = (d, t) => { const l = X.fuera.filter(x => x.donde === d); return l.length ? `<div class="code" style="margin-top:6px">${t}: ${esc(l.map(x => x.o.nombre).join(", "))}</div>` : ""; };
    return `<div class="rn-inv"><div class="code">Externos y subcontratas en fábrica · ${n}/${X.lista.length} marcados${n ? ` · ${vino} en fábrica` : ""}</div>
      ${X.lista.map(({ o }) => `<div class="rn-fila"><div><b>${esc(o.nombre)}</b> <span class="code">${o.grupo === "Subcontratas" ? "Subcontrata" : "Externo"}</span></div><div class="rn-ch">${ESTADOS.map(([k, t]) => `<button class="chip sm as as-${k} ${por.get(o.id) === k ? "on" : ""}" data-ex="${o.id}" data-e="${k}" aria-pressed="${por.get(o.id) === k}" ${ok ? "" : "disabled"}>${t}</button>`).join("")}</div></div>`).join("") || `<div class="code" style="padding:6px 0">Nadie previsto en fábrica.</div>`}
      ${fuera("montaje", "En montaje")}${fuera("ausente", "Ausentes según Planificación")}
      ${ok && X.otras.length ? `<div class="rn-ch rn-inv-add"><select id="rn_ex_s" aria-label="Subcontrata que ha venido"><option value="">Ha venido otra subcontrata…</option>${X.otras.map(o => `<option value="${o.id}">${esc(o.nombre)}</option>`).join("")}</select><button type="button" class="btn ghost sm" id="rn_ex_a">Añadir como presente</button></div>` : ""}
      ${falta(ext.error) ? `<p class="hint">Para marcar a los externos hay que ejecutar el SQL 054.</p>` : ext.error ? `<p class="hint">No se pudo leer la asistencia de externos: ${esc(ext.error.message || "")}</p>` : ok ? `<p class="hint">Las subcontratas salen solas si están en fábrica en Planificación. Para quitar una marca, púlsala otra vez.</p>` : ""}</div>`;
  };
  const bloqueAyer = () => {
    const ok = cargasPrev.filter(c => c.ok).length, ko = cargasPrev.filter(c => !c.ok);
    const dd = new Date(ayer + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", timeZone: "UTC" });
    return `<div class="card"><h2>3 · Ayer <small class="code">${esc(dd)}</small> ${minutosTxt(2)}</h2>
      <div class="kgrid">${tile(nElem(fabAyer), `Elementos fabricados <span class="code">(${uds(fabAyer)} uds)</span>`)}${tile(nElem(cargAyer), `Elementos cargados <span class="code">(${uds(cargAyer)} uds)</span>`)}
        ${tile(cargasPrev.length ? `${ok}/${cargasPrev.length}` : "—", "Cargas completas / previstas", ko.length ? "badc" : cargasPrev.length ? "okc" : "")}</div>
      ${ko.length ? `<div class="code">Cargas previstas ayer sin completar</div>${ko.map(c => `<div class="lrow"><div>${proyLink(c.p)}</div><div class="r"><span class="pill bad">${c.st.carN}/${c.st.nC} cargados</span></div></div>`).join("")}` : ""}
      ${fab.error || car.error ? `<p class="hint">No se pudo leer: ${esc((fab.error || car.error).message || "")}</p>` : ""}</div>`;
  };
  const bloqueHoy = () => {
    const prob = [...rojos, ...ambar7.filter(x => !rojos.includes(x))];
    const tileL = (n, t, c, items) => `<div class="card k kt ${c}"><b>${n}</b><span>${t}</span>${items ? `<div class="rn-titems">${items}</div>` : ""}</div>`;
    const itP = x => `<div class="rn-it"><div>${proyLink(x.p)}</div><div class="rn-it-m"><span class="code">Carga ${fd(x.p.fecha_carga)}</span><span class="pill ${pCls(x.s.n)}">${esc(x.s.txt)}</span><span class="code">Resuelve: <b>${esc(x.s.resp || "—")}</b></span></div></div>`;
    const itI = i => { const p = P.get(i.proyecto_id); return `<div class="rn-it"><div><b>${esc(i.tipo || "Incidencia")}</b> <span class="code">${esc(i.para || "")}</span></div><div class="code">${esc((i.texto || "").slice(0, 110))}</div><div class="code">${p ? esc(p.nombre) + " · " : ""}${i.fecha ? new Date(i.fecha).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" }) : ""}</div></div>`; };
    const porResp = {}; prob.forEach(x => { const r = x.s.resp || "Sin asignar"; porResp[r] = (porResp[r] || 0) + 1; });
    return `<div class="card"><h2>5 · Riesgos e incidencias ${minutosTxt(3)} <small class="code">proyectos que no llegan y cargas en atención de aquí a 7 días</small></h2>
      <div class="kgrid rn-kper">${tileL(rojos.length, "Proyectos que no llegan", rojos.length ? "tn-r" : "tn-v", rojos.map(itP).join(""))}${tileL(ambar7.length, "En atención (carga ≤ 7 días)", ambar7.length ? "tn-o" : "tn-v", ambar7.map(itP).join(""))}${tileL(incs.length, "Incidencias de producción", incs.length ? "tn-n" : "tn-v", incs.slice(0, 6).map(itI).join("") + (incs.length > 6 ? `<div class="code">… y ${incs.length - 6} más</div>` : ""))}</div>
      ${prob.length ? `<div class="code">Quién tiene que mover ficha: ${Object.entries(porResp).map(([r, n]) => `<b>${esc(r)}</b> ${n}`).join(" · ")}</div>` : `<div class="code">Ningún proyecto en riesgo.</div>`}</div>`;
  };
  // Cargas de las 5 próximas semanas ISO (lunes a domingo), empezando por la semana en curso. Cada vehículo cuenta en su propia fecha.
  const bloqueCargas = () => {
    const l0 = L.lunesDe(fecha), fin4 = L.suma(l0, 34);
    const ents = [];
    act.filter(p => p.hay_carga !== false && !caidoR(p)).forEach(p => {
      const vs = (Array.isArray(p.vehiculos) ? p.vehiculos : []).filter(x => x && (x.fase || "Carga") === "Carga");
      const fechas = [...new Set(vs.map(x => x.fecha).filter(Boolean))];
      const lista = fechas.length ? fechas : p.fecha_carga ? [p.fecha_carga] : [];
      lista.forEach(f => { if (f >= l0 && f <= fin4) ents.push({ p, f, vs: vs.filter(x => (x.fecha || p.fecha_carga) === f) }); });
    });
    ents.sort((a, b) => a.f.localeCompare(b.f) || ordenProyectos(a.p, b.p));
    const ALFA = [8, 16, 26, 36, 48];
    const dcorto = f => { const t = new Date(f + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "2-digit", timeZone: "UTC" }); return t.charAt(0).toUpperCase() + t.slice(1); };
    const veh = (p, vs) => { const t = [...vs].sort((a, b) => (a.hora || "").localeCompare(b.hora || "")).map(x => [x.hora || p.hora_carga, x.proveedor || x.tipo].filter(Boolean).join(" · ")).filter(Boolean); return t.length ? t.join(" | ") : [p.hora_carga, p.transporte_ida].filter(Boolean).join(" · ") || `<span class="pill warn">sin hora ni transportista</span>`; };
    const semanas = [0, 1, 2, 3, 4].map(i => { const ini = L.suma(l0, 7 * i), fin = L.suma(ini, 6); return { i, ini, fin, sw: L.semanaISO(ini), l: ents.filter(e => e.f >= ini && e.f <= fin) }; });
    return `<div class="card"><h2>6 · Próximas cargas · 5 semanas ${minutosTxt(2)} <small class="code">${ents.length} cargas · de ${fd(l0)} a ${fd(fin4)}</small></h2>
      <div class="rn-semhoy">${esc(L.MSG_SEMANA(fecha))}</div>
      ${semanas.map(w => `<div class="rn-sem" style="--a:${ALFA[w.i]}%"><div class="rn-sem-h"><b>Semana ${w.sw.w}${w.sw.y !== semHoy.y ? ` · ${w.sw.y}` : ""}</b><span class="code">${fd(w.ini)} – ${fd(w.fin)}${w.i === 0 ? " · semana en curso" : ""}</span><span class="pill">${w.l.length} carga${w.l.length === 1 ? "" : "s"}</span></div>
        ${w.l.length ? `<table class="f rn-semt"><tr><th>Día</th><th>Proyecto</th><th>Front</th><th>Vehículos</th><th>Avance</th></tr>${w.l.map(e => { const st = stats(e.p.id), pasada = e.f < fecha; return `<tr class="${pasada ? "rn-pas" : ""}"><td><b>${e.f === fecha ? "Hoy" : esc(dcorto(e.f))}</b></td><td>${proyLink(e.p)}${!confirmadoR(e.p) ? ` <span class="pill warn">PENDIENTE</span>` : ""}</td><td>${esc(e.p.front_nombre || "—")}</td><td>${veh(e.p, e.vs)}</td><td class="code">${st.n ? `Fab. ${st.fabHechos}/${st.n} · Carga ${st.carN}/${st.nC}` : "Sin despiece"}</td></tr>`; }).join("")}</table>` : `<div class="code" style="padding:6px 2px">Sin cargas previstas.</div>`}</div>`).join("")}
      <p class="hint">Semanas completas de lunes a domingo. Un proyecto con varios vehículos en días distintos sale en cada día. Las cargas ya pasadas de la semana en curso aparecen atenuadas.</p></div>`;
  };
  const tablaMontajes = (rep, etq) => rep.montajes.length ? `<div class="code" style="margin-top:10px">${etq}</div><table class="f"><tr><th>Montaje</th><th>Fijos Doinn</th><th>Norma</th><th>Subcontrata</th><th>Grande</th></tr>
      ${rep.montajes.map(m => `<tr><td>${m.p ? proyLink(m.p) : `<b>Sin proyecto asignado</b><div class="code">Falta marcar el proyecto en Planificación: no se puede comprobar la norma</div>`}</td>
        <td>${m.fijos.length ? `<span class="pill ${m.exceso ? "bad" : "ok"}">${m.fijos.length}</span> <span class="code">${esc(m.fijos.map(o => o.nombre).join(", "))}</span>` : `<span class="code">0</span>`}</td>
        <td>${m.max}${m.exceso ? ` <span class="pill bad">+${m.exceso}</span>` : ""}</td><td>${m.externos.length ? esc(m.externos.map(o => o.nombre).join(", ")) : `<span class="code">—</span>`}</td>
        <td>${m.p ? `<input type="checkbox" data-gr="${m.p.id}" ${m.grande ? "checked" : ""} ${can("proyEditar") ? "" : "disabled"} aria-label="Montaje grande">` : ""}</td></tr>`).join("")}</table>` : `<div class="code" style="margin-top:10px">${etq}: nadie de plantilla ni subcontrata marcado en montaje.</div>`;
  const bloquePersonal = () => {
    const f = repHoy.fijos, tileN = (l, t, c) => `<div class="card k kt ${c}"><b>${l.length}</b><span>${t}</span>${l.length ? `<div class="rn-tnom">${l.map(x => `<span class="rn-np ${c}">${esc(x.o.nombre)}</span>`).join("")}</div>` : ""}</div>`;
    return `<div class="card"><h2>2 · Fijos en fábrica y en montaje ${minutosTxt(2)}</h2>
      <div class="kgrid rn-kper">${tileN(f.fabrica, `En fábrica <span class="code">de ${repHoy.total}</span>`, "tn-v")}${tileN(f.montaje, `En montaje / desmontaje${repHoy.exceso ? ` <span class="pill bad">+${repHoy.exceso} sobre la norma</span>` : ""}`, "tn-a")}${tileN(f.ausente, "Ausentes", "tn-o")}${tileN(f.otros, "Reunión / formación", "tn-g")}</div>
      ${tablaMontajes(repHoy, "Montajes de hoy")}${tablaMontajes(repSig, "Montajes del " + new Date(sig + "T12:00:00Z").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", timeZone: "UTC" }))}
      <p class="hint">Norma: 1 persona fija de Doinn por montaje, 2 si es grande. Los días de fábrica no se marcan en Planificación: «en fábrica» es la plantilla activa menos ausentes y personas en montaje.</p></div>`;
  };
  const bloqueAcuerdos = () => {
    const ab = abiertos().map(a => ({ a, e: L.estadoAcuerdo(a, hoy) })).sort((x, y) => ({ vencido: 0, hoy: 1, abierto: 2 }[x.e] - { vencido: 0, hoy: 1, abierto: 2 }[y.e]));
    const cerr = E.acuerdos.filter(a => !["abierto", "reserva"].includes(a.estado) && a.cerrado_en && a.cerrado_en >= L.suma(hoy, -7));
    const lim = L.diaSiguiente(fecha, fest);
    return `<div class="card"><h2>7 · Acuerdos ${minutosTxt(3)} <a class="code" href="#/panel/acuerdos">ver todos →</a> <small class="code">${ab.length} abiertos${ab.some(x => x.e === "vencido") ? ` · <b style="color:var(--red)">${ab.filter(x => x.e === "vencido").length} vencidos</b>` : ""}</small></h2>
      ${ab.length ? ab.map(({ a, e }) => { const p = P.get(a.proyecto_id); return `<div class="lrow rn-ac"><div><b>${esc(a.texto)}</b><div class="code">${esc(a.responsable || "Sin responsable")}${(a.implicados || []).length ? " · Implicados: " + esc(a.implicados.join(", ")) : ""}${p ? " · " + esc(p.nombre) : ""} · ${L.fechasTxt(a, fd)}</div></div>
        <div class="r"><span class="pill ${e === "vencido" ? "bad" : e === "hoy" ? "warn" : ""}">${a.fecha_limite ? (e === "vencido" ? "Vencido · objetivo " : "Objetivo ") + fd(a.fecha_limite) : "Sin fecha objetivo"}</span>
        ${edita ? `<div class="rn-ch"><button class="btn ghost sm" data-ed="${a.id}">Editar</button><button class="btn lime sm" data-ac="${a.id}" data-e="hecho">Hecho</button><button class="btn ghost sm" data-ac="${a.id}" data-e="descartado">Descartar</button></div>` : ""}</div></div>`; }).join("") : `<div class="code">Sin acuerdos abiertos.</div>`}
      ${edita && !sinTablas ? `<form class="rn-form" id="rn_f"><input id="rn_t" placeholder="Qué se acuerda (una acción concreta)" required maxlength="200">
        <input id="rn_r" list="rn_rl" placeholder="Responsable"><datalist id="rn_rl">${nombresReu().map(n => `<option value="${esc(n)}">`).join("")}</datalist>
        ${L.impHTML(esc, nombresOrg)}
        <label class="code ac-fo">Fecha objetivo <input id="rn_d" type="date" value="${lim}"></label>
        <select id="rn_p"><option value="">Proyecto (opcional)</option>${act.map(p => `<option value="${p.id}">${esc(p.codigo || "")} · ${esc(p.nombre)}</option>`).join("")}</select>
        ${L.carteraCheck()}
        <button class="btn" type="submit">Añadir acuerdo</button></form>` : ""}
      ${L.carteraHTML(E.acuerdos.filter(a => a.estado === "reserva"), { esc, fd, P, edita: edita && !sinTablas, lim, nombres: nombresReu(), abierta: S.rnCartOpen })}
      ${cerr.length ? `<details class="rn-cerr"><summary>Cerrados esta semana (${cerr.length})</summary>${cerr.map(a => `<div class="code">${a.estado === "hecho" ? "✓" : "✗"} ${esc(a.texto)} · ${esc(a.responsable || "")} · ${L.estadoAcuerdo(a, hoy)}</div>`).join("")}</details>` : ""}</div>`;
  };
  const bloqueFabrica = () => `<div class="card" id="rn_fab"><h2>4 · Situación de fábrica ${minutosTxt(2)} <small class="code">elementos pendientes en cada fase</small></h2><div class="loading">Calculando…</div></div>`;
  const pintaFabrica = async () => {
    const el = $app.querySelector("#rn_fab"); if (!el) return;
    const ids = new Set(act.map(p => p.id)), els = S.elementos.filter(e => ids.has(e.proyecto_id));
    const tiene = (l, f) => (l || "").includes("|" + f + "|");
    const FA = [["Corte", "Corte"], ["Carpintería", "Carpintería"], ["Cerrajería", "Calderería"], ["Pintura", "Pintura"]];
    const filasF = FA.map(([k, t]) => { const p = els.filter(e => tiene(e.fases, k) && !tiene(e.fases_hechas, k)); const c = p.filter(e => tiene(e.fases_curso, k)).length; return { t, n: p.length, c }; });
    const car = els.filter(e => e.estado_carga !== "Cargado"); filasF.push({ t: "Pendientes de cargar", n: car.length, c: 0 });
    const mx = Math.max(...filasF.map(f => f.n), 1);
    el.innerHTML = `<h2>4 · Situación de fábrica ${minutosTxt(2)} <small class="code">elementos pendientes en cada fase</small></h2>
      ${filasF.map(f => `<div class="rn-fb"><div class="rn-fn"><b>${esc(f.t)}</b>${f.c ? `<span class="code">${f.c} en curso</span>` : ""}</div>
        <div class="rn-fbar"><div class="rn-fseg"><i style="width:${(100 * f.c / mx).toFixed(1)}%;background:var(--ink)"></i><i style="width:${(100 * (f.n - f.c) / mx).toFixed(1)}%;background:color-mix(in srgb,var(--ink) 30%,transparent)"></i></div></div>
        <b class="rn-fnum">${f.n}</b></div>`).join("")}
      <p class="hint">Número de elementos de los proyectos activos que aún tienen esa fase por hacer (barra oscura = ya empezados). Sale de las fases marcadas en cada elemento.</p>`;
  };
  const bloqueNotas = () => `<div class="card"><h2>Notas del día</h2><textarea id="rn_n" rows="2" placeholder="Algo que no sea una acción (contexto, decisiones…)" ${edita && !sinTablas ? "" : "disabled"}>${esc(E.dia.notas || "")}</textarea></div>`;
  const bloqueTendencia = () => {
    if (!E.kpi.length) return `<div class="card"><h2>Últimos días</h2><p class="hint">Aparecerá cuando se cierre el primer pulso: cada cierre guarda la foto del día.</p></div>`;
        return `<div class="card"><h2>Últimos días</h2><div style="overflow-x:auto"><table class="f"><tr><th>Día</th><th>Fabricados</th><th>Cargados</th><th>Cargas ok</th><th>No llegan</th><th>Fijos en montaje</th><th>Acuerdos vencidos</th></tr>
      ${E.kpi.map(k => { const d = k.datos || {}; return `<tr><td>${fd(k.fecha)}</td><td>${d.fab_ayer ?? "—"}</td><td>${d.carg_ayer ?? "—"}</td><td>${d.cargas_prev_ayer ? `${d.cargas_ok_ayer}/${d.cargas_prev_ayer}` : "—"}</td><td>${d.rojos ?? "—"}</td><td>${d.fijos_montaje ?? "—"}${d.exceso_montaje ? ` <span class="pill bad">+${d.exceso_montaje}</span>` : ""}</td><td>${d.acuerdos_vencidos ?? "—"}</td></tr>`; }).join("")}</table></div></div>`;
  };
  const cabecera = () => {
    const d = E.dia, emp = !!d.hora_inicio, cer = !!d.cerrada;
    return `<div class="card rn-cab"><div><h1 class="h1" style="margin:0;font-size:22px">Pulso de fábrica<span class="cur">_</span></h1><div class="code">${esc(larga.charAt(0).toUpperCase() + larga.slice(1))} · semana ${semHoy.w} · 15 min · solo fábrica, de oficina técnica a la carga del camión</div></div>
      <div class="rn-ch" style="align-items:center"><label class="code">Dirige <select id="rn_mod" ${edita && !sinTablas ? "" : "disabled"}><option value="">—</option>${nombresReu().map(n => `<option ${E.dia.modera === n ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label><button class="btn ghost sm" id="rn_act">Actualizar</button><a class="btn ghost sm" href="#/panel/reunion/historial">Historial</a>${cer ? `<span class="pill ${d.duracion_min > MIN ? "bad" : "ok"}">Cerrada · ${d.duracion_min} min</span>${esSuper ? `<button class="btn ghost sm" id="rn_dur">Corregir duración</button>` : ""}` : emp ? `<b id="rn_tm" class="rn-tm">0:00</b><button class="btn" id="rn_fin">Cerrar reunión</button>` : `<button class="btn lime" id="rn_ini" ${edita && !sinTablas ? "" : "disabled"}>Empezar</button>`}
      ${fecha !== hoy ? `<a class="btn ghost sm" href="#/panel/reunion">Ir a hoy</a>` : ""}</div></div>
      ${sinTablas ? `<div class="card avisos" style="border-color:var(--amber)">⚠ Falta crear las tablas de la reunión: ejecuta <b>sql/040_reunion.sql</b> una vez en Supabase. Mientras, se ven los KPIs pero no se puede guardar nada.</div>` : ""}
      ${fecha !== hoy ? `<div class="card avisos" style="border-color:var(--amber)">Estás viendo ${esc(fecha)}. ${esSuper ? "Como SuperAdmin puedes corregirla." : "Solo lectura."}</div>` : ""}
      ${!L.esLaborable(fecha, fest) ? `<div class="code" style="margin-bottom:8px">Hoy no es día laborable.</div>` : ""}`;
  };

  let timer = null;
  const pinta = () => {
    if (timer) clearInterval(timer);
    $app.innerHTML = `${L.pnav(S, "reunion")}
      <div class="rn">${cabecera()}${bloqueAsistencia()}${bloquePersonal()}${bloqueAyer()}${bloqueFabrica()}${bloqueHoy()}${bloqueCargas()}${bloqueAcuerdos()}${bloqueNotas()}${bloqueTendencia()}</div>`;
    cablea(); pintaFabrica();
    const tm = $app.querySelector("#rn_tm");
    if (tm && E.dia.hora_inicio) { const t0 = new Date(E.dia.hora_inicio).getTime(), tic = () => { if (!document.body.contains(tm)) return clearInterval(timer); const s = Math.max(0, Math.floor((Date.now() - t0) / 1000)); tm.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; tm.classList.toggle("rn-late", s > MIN * 60); }; tic(); timer = setInterval(tic, 1000); }
  };
  const guardaDia = async cambios => {
    const fila = { ...E.dia, ...cambios, fecha, autor, actualizado: new Date().toISOString() };
    const { error } = await sb.from("reunion_dia").upsert(fila);
    if (error) { toast("No se pudo guardar: " + error.message); return false; }
    E.dia = fila; return true;
  };
  const cablea = () => {
    const q = (s, f) => $app.querySelectorAll(s).forEach(f);
    const sel = $app.querySelector("#rn_inv_s"), man = $app.querySelector("#rn_inv_x");
    if (sel) sel.onchange = () => { man.style.display = sel.value === "__mano" ? "" : "none"; if (sel.value === "__mano") man.focus(); };
    const addInv = async () => {
      const n = (sel.value === "__mano" ? man.value : sel.value).trim();
      if (!n) return toast("Elige una persona o escribe su nombre");
      if (invit().includes(n) || E.asistentes.some(s => s.nombre === n)) return toast("Ya está en la reunión");
      if (await guardaDia({ invitados: [...invit(), n] })) pinta();
    };
    const ba = $app.querySelector("#rn_inv_a"); if (ba) ba.onclick = addInv;
    if (man) man.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); addInv(); } };
    q("[data-inv-del]", b => b.onclick = async () => {
      const i = +b.dataset.invDel, l = invit().filter((_, k) => k !== i);
      if (await guardaDia({ invitados: l })) pinta();
    });
    q("[data-as]", b => b.onclick = async () => {
      const id = +b.dataset.as, e = b.dataset.e, fila = { fecha, asistente_id: id, estado: e, autor, actualizado: new Date().toISOString() };
      const { error } = await sb.from("reunion_asistencia").upsert(fila);
      if (error) return toast("No se pudo guardar la asistencia: " + error.message);
      E.asistencia = [...E.asistencia.filter(x => x.asistente_id !== id), fila]; pinta();
    });
    const marcaExterno = async (id, e) => {
      const quita = E.externos.some(x => x.operario_id === id && x.estado === e), t = sb.from("pulso_externos");
      const fila = { fecha, operario_id: id, estado: e, autor, actualizado: new Date().toISOString() };
      const { error } = quita ? await t.delete().eq("fecha", fecha).eq("operario_id", id) : await t.upsert(fila);
      if (error) return toast("No se pudo guardar la asistencia: " + error.message);
      E.externos = [...E.externos.filter(x => x.operario_id !== id), ...(quita ? [] : [fila])]; pinta();
    };
    q("[data-ex]", b => b.onclick = () => marcaExterno(+b.dataset.ex, b.dataset.e));
    const exA = $app.querySelector("#rn_ex_a"); if (exA) exA.onclick = () => { const id = +$app.querySelector("#rn_ex_s").value; if (!id) return toast("Elige una subcontrata"); marcaExterno(id, "presente"); };
    q("[data-gr]", c => c.onchange = async () => {
      const id = +c.dataset.gr, { error } = await sb.from("proyectos").update({ montaje_grande: c.checked }).eq("id", id);
      if (error) { c.checked = !c.checked; return toast("No se pudo guardar (¿está ejecutado el SQL de la reunión?): " + error.message); }
      const p = P.get(id); if (p) p.montaje_grande = c.checked;
      repHoy = calcReparto(fecha); repSig = calcReparto(sig); pinta();
    });
    q("[data-ac]", b => b.onclick = async () => {
      const id = +b.dataset.ac, e = b.dataset.e, cambios = { estado: e, cerrado_en: hoy, actualizado: new Date().toISOString() };
      const { error } = await sb.from("acuerdos").update(cambios).eq("id", id);
      if (error) return toast("No se pudo guardar: " + error.message);
      E.acuerdos = E.acuerdos.map(a => a.id === id ? { ...a, ...cambios } : a); pinta();
    });
    L.bindEditar($app, () => E.acuerdos, { sb, esc, fd, nombres: nombresReu(), nombresOrg, proyectos: act, toast, onOk: (id, c) => { E.acuerdos = E.acuerdos.map(a => a.id === id ? { ...a, ...c } : a); pinta(); } });
    const ct = $app.querySelector(".rn-cart");
    if (ct) { ct.ontoggle = () => { S.rnCartOpen = ct.open; }; L.carteraBind(ct, { sb, hoy: fecha, toast, onCambio: (id, c) => { E.acuerdos = E.acuerdos.map(a => a.id === id ? { ...a, ...c } : a); pinta(); } }); }
    const f = $app.querySelector("#rn_f");
    if (f) L.impBind(f, esc, nombresOrg);
    if (f) f.onsubmit = async ev => {
      ev.preventDefault();
      const texto = f.querySelector("#rn_t").value.trim(); if (!texto) return;
      const fila = L.filaCartera({ texto, responsable: f.querySelector("#rn_r").value.trim() || null, fecha_limite: f.querySelector("#rn_d").value || null, proyecto_id: +f.querySelector("#rn_p").value || null, implicados: L.impLee(f), creado: fecha, autor }, f, fecha);
      if (fila.estado === "reserva") S.rnCartOpen = true;
      const { data, error } = await sb.from("acuerdos").insert(fila).select().single();
      if (error) return toast("No se pudo guardar el acuerdo: " + error.message);
      E.acuerdos = [...E.acuerdos, data]; pinta();
    };
    const mo = $app.querySelector("#rn_mod"); if (mo) mo.onchange = async () => { await guardaDia({ modera: mo.value || null }); };
    const du = $app.querySelector("#rn_dur"); if (du) du.onclick = async () => { const v = prompt("Duración real del pulso, en minutos:", E.dia.duracion_min || ""); const m = Math.round(+v); if (!v || !(m > 0 && m < 600)) return; if (await guardaDia({ duracion_min: m })) pinta(); };
    const ac = $app.querySelector("#rn_act"); if (ac) ac.onclick = () => vReunion(ctx, fechaParam);
    const n = $app.querySelector("#rn_n"); if (n) n.onblur = async () => { if (n.value !== (E.dia.notas || "")) await guardaDia({ notas: n.value }); };
    const ini = $app.querySelector("#rn_ini"); if (ini) ini.onclick = async () => { if (await guardaDia({ hora_inicio: new Date().toISOString(), cerrada: false })) pinta(); };
    const fin = $app.querySelector("#rn_fin"); if (fin) fin.onclick = async () => {
      const t1 = new Date(), min = Math.max(1, Math.round((t1 - new Date(E.dia.hora_inicio)) / 60000));
      const foto = L.fotoKpi({ fabAyer: nElem(fabAyer), cargAyer: nElem(cargAyer), cargasPrev: cargasPrev.length, cargasOk: cargasPrev.filter(c => c.ok).length, rojos: rojos.length, ambar7: ambar7.length, inc: incs.length, reparto: repHoy, acuerdos: E.acuerdos, hoy });
      const r = await sb.from("kpi_diario").upsert({ fecha, datos: foto, autor, actualizado: t1.toISOString() });
      if (r.error) return toast("No se pudo guardar la foto de KPIs: " + r.error.message);
      if (await guardaDia({ hora_fin: t1.toISOString(), duracion_min: min, cerrada: true })) { toast(min > MIN ? `Pulso cerrado: ${min} min (objetivo ${MIN})` : `Pulso cerrado: ${min} min`); pinta(); }
    };
  };
  pinta();
}
