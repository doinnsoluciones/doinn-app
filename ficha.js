// Alta y edición de la ficha de proyecto (cuadrícula de fechas)
const HORAS = ["—", ...Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`)];
const ESTADOS_OPF = ["Pendiente", "Confirmado", "En oficina técnica", "En fábrica", "Listo para cargar", "Cargado", "Parado", "Cerrado"];
const ESTADOS_COM = ["Pendiente", "Confirmado", "Cancelado"];
const MAY = s => (s ?? "").trim().toUpperCase();
// Tipos de vehículo (tarifa de transporte): un proyecto puede llevar varios, cada uno con su hora
const VEHICULOS = ["FURGONETA 12 M³", "CAMIÓN 4 M", "CAMIÓN 6 M", "CAMIÓN 7 M", "CAMIÓN 8 M", "CAMIÓN 9 M", "TRÁILER 13 M", "TRÁILER 13 M CON TRAMPILLA"];
const FASES_VEH = ["Carga", "Desmontaje"];
// Proveedores de transporte habituales; «OTROS» abre un campo para escribir el nombre
const PROV_TR = ["DOINN", "WILD TOUR", "MORCILLO"];
export const vehTxt = vs => (vs || []).filter(x => x && (x.tipo || x.proveedor)).map(x => { const b = [x.tipo, x.fecha ? x.fecha.slice(8, 10) + "/" + x.fecha.slice(5, 7) : "", x.hora].filter(Boolean).join(" · "); return b && x.proveedor ? `${b} (${x.proveedor})` : b || x.proveedor; }).join(" + ");
const vehResumen = vs => FASES_VEH.map(f => { const t = vehTxt((vs || []).filter(x => (x.fase || "Carga") === f)); return t ? `${f.toUpperCase()}: ${t}` : ""; }).filter(Boolean).join(" | ");
const ddmm = f => f ? f.slice(8, 10) + "/" + f.slice(5, 7) : "";
const sumaDias = (s, n) => { if (!s) return null; const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv-SE"); };

// Limpia el enlace de SharePoint ("Copiar vínculo" o barra de direcciones) a una ruta directa
export function limpiaCarpeta(u) {
  u = (u || "").trim();
  if (!u) return null;
  try {
    const url = new URL(u);
    const id = url.searchParams.get("id");
    let out = id ? url.origin + id : url.origin + url.pathname.replace("/:f:/r/", "/").replace(/\/:[a-z]:\/[rs]\//, "/");
    out = decodeURIComponent(out);
    return out.length > 1000 ? out.slice(0, 1000) : out;
  } catch { return u; }
}

// Borrador automático: lo que se va escribiendo se guarda en el navegador y se recupera si la página se recarga
const BKEY = p => "doinn_borrador_ficha_" + (p && p.id ? p.id : "nuevo");
const lsB = { get: k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }, del: k => { try { localStorage.removeItem(k); } catch { } } };
function borrador(form, key, avisoEl) {
  const campos = () => [...form.querySelectorAll("input[id],select[id],textarea[id]")];
  const guarda = () => { const d = {}; campos().forEach(el => d[el.id] = el.type === "checkbox" ? el.checked : el.value); lsB.set(key, { t: Date.now(), d }); };
  const b = lsB.get(key);
  if (b && b.d && Date.now() - b.t < 7 * 864e5) {
    campos().forEach(el => { if (!(el.id in b.d)) return; if (el.type === "checkbox") el.checked = b.d[el.id]; else el.value = b.d[el.id]; });
    campos().filter(el => el.type === "checkbox").forEach(el => el.dispatchEvent(new Event("change")));
    if (avisoEl) { avisoEl.hidden = false; avisoEl.querySelector("button").onclick = () => { lsB.del(key); location.reload(); }; }
  }
  form.addEventListener("input", guarda); form.addEventListener("change", guarda);
  return () => lsB.del(key);
}

// Motivos del límite de palet en destino
const PM_MOT = [["acceso", "Acceso"], ["maniobra", "Maniobrabilidad"], ["manip", "Manipulación"], ["otras", "Otras"]];
const FASES = [
  // clave, etiqueta, hay, desde, hasta, hora, transporte
  ["carga", "Carga", "hay_carga", "fecha_carga", "fecha_carga_fin", "hora_carga", null],
  ["montaje", "Montaje", "hay_montaje", "fecha_montaje", "fecha_montaje_fin", "hora_montaje", null],
  ["evento", "Evento", "hay_evento", "evento_inicio", "evento_fin", "hora_evento", null],
  ["desmontaje", "Desmontaje", "hay_desmontaje", "fecha_desmontaje", "fecha_desmontaje_fin", "hora_desmontaje", null],
  ["descarga", "Descarga", "hay_retorno", "fecha_descarga", "fecha_descarga_fin", "hora_descarga", null],
];

export function vFicha(ctx, p) {
  const { $app, S, sb, esc, toast, puede, recargar } = ctx;
  const nuevo = !p;
  p = p || { estado: "En preparación", estado_com: "Confirmado", hay_carga: true, hay_montaje: true, hay_evento: true, hay_desmontaje: true, hay_retorno: true };
  const fronts = S.operarios.filter(o => o.grupo === "Fronts" && o.activo !== false);
  // Nuevo proyecto: si quien lo crea es Front, queda como Front por defecto
  const yoFront = nuevo && S.perfil && fronts.find(o => o.id === S.perfil.operario_id);
  const frontSel = p.front_id || (yoFront ? yoFront.id : null);
  const v = k => esc(p[k] ?? "");
  const sel = (id, ops, val) => `<select id="${id}">${ops.map(o => `<option ${o === (val || "—") ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  // Vehículos debajo de Carga y de Desmontaje: la fase la da el sitio donde se ponen
  const VEHF = { carga: ["Carga", "vc", "hay_carga", "hora_carga", "fecha_carga", "fecha_carga_fin"], desmontaje: ["Desmontaje", "vd", "hay_desmontaje", "hora_desmontaje", "fecha_desmontaje", "fecha_desmontaje_fin"] };
  const filas = FASES.map(([k, l, hay, d1, d2, h, t]) => `
    <div class="g-row" data-k="${k}">
      <div class="g-l">${l}</div>
      <label class="tg"><input type="checkbox" id="${hay}" ${p[hay] !== false ? "checked" : ""}><span></span><b>${p[hay] !== false ? "Sí" : "No"}</b></label>
      ${k === "carga" ? `<input type="date" id="${d1}" value="${v(d1)}" hidden><input type="date" id="${d2}" value="${v(d2)}" hidden><span class="g-cvh">La fecha va en cada vehículo</span>` : `<input type="date" id="${d1}" value="${v(d1)}">
      <input type="date" id="${d2}" value="${v(d2)}" placeholder="Hasta">`}
      ${VEHF[k] ? `<div class="g-na g-hv"></div>` : `<select id="${h}" aria-label="Hora"><option value="">Hora</option>${HORAS.slice(1).map(o => `<option ${o === p[h] ? "selected" : ""}>${o}</option>`).join("")}</select>`}
    </div>${VEHF[k] ? `<div class="g-veh" id="gv_${VEHF[k][1]}"><div id="vehs_${VEHF[k][1]}" class="vh-list"></div><div class="vh-add"><button type="button" class="btn sm ghost" id="bveh_${VEHF[k][1]}">+ Vehículo de ${VEHF[k][0].toLowerCase()}</button></div></div>` : ""}`).join("");

  $app.innerHTML = `
  <a class="back" href="${nuevo ? "#/" : `#/p/${p.id}/ficha`}">‹ ${nuevo ? "Proyectos" : "Datos del proyecto"}</a>
  <h1>${nuevo ? "Nuevo proyecto" : "Ficha " + esc(p.codigo)}</h1>
  <p class="hint">Los campos con * son obligatorios. El resto puedes completarlo más adelante. Lo que escribas se guarda como borrador hasta que pulses Guardar.</p>
  <div class="borr" id="borr" hidden>Hemos recuperado lo que tenías sin guardar. <button type="button" class="link">Descartar borrador</button></div>
  <form id="ff" autocomplete="off" novalidate>
  <div class="card frm">
    <h2>1 · Proyecto</h2>
    <label>Código * <small>AAMMDD.NN · se propone solo al poner la fecha del evento</small><span class="codrow"><input id="codigo" value="${v("codigo")}" placeholder="261123.01" inputmode="decimal"><button type="button" class="btn sm ghost" id="bcod" title="Proponer código con la fecha del evento">Proponer</button></span></label>
    <label>Nombre del proyecto *<input id="nombre" value="${v("nombre")}"></label>
    <label>Cliente / agencia<input id="cliente" value="${v("cliente")}"></label>
    <div class="two">
      <label>Front *<select id="front_id"><option value="">Elige…</option>${fronts.map(o => `<option value="${o.id}" ${o.id === frontSel ? "selected" : ""}>${esc(o.nombre)}</option>`).join("")}</select></label>
      <label>Estado comercial${sel("estado_com", ESTADOS_COM, p.estado_com || "Confirmado")}</label>
    </div>
    <label>Estado operativo <small>se calcula solo; ponlo a mano solo si hace falta (p. ej. proyecto parado)</small><select id="estado_forzado"><option value="">Automático</option>${ESTADOS_OPF.map(o => `<option ${o === p.estado_forzado ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>
    <label id="lfn" ${p.estado_forzado ? "" : "hidden"}>Motivo del cambio manual<input id="estado_forzado_nota" value="${esc(p.estado_forzado_nota || "")}" placeholder="Ej. PARADO A LA ESPERA DEL CLIENTE"></label>
    <label>Carpeta del proyecto <small>pega el enlace de SharePoint</small><input id="carpeta" value="${v("carpeta")}" placeholder="https://somosfirm.sharepoint.com/…"></label>
  </div>
  <div class="card frm">
    <div class="pj-top"><h2>2 · Fechas y transporte</h2><button class="btn ghost sm" id="bfechas" type="button">↺ Borrar fechas</button></div>
    <p class="ok-hint">Cada vehículo de carga lleva su fecha, camión, proveedor y hora. En el resto, pon cada fecha con su hora; debajo de Desmontaje, sus vehículos.</p>
    <div class="grid-f">
      <div class="g-row g-h"><div></div><div>Sí / No</div><div>Desde</div><div>Hasta</div><div>Hora</div></div>
      ${filas}
    </div>
  </div>
  <div class="card frm">
    <h2>3 · Destino</h2>
    <label>Ubicación del evento<input id="ubicacion" value="${v("ubicacion")}"></label>
    <label>Necesidades especiales<textarea id="necesidades" rows="3">${v("necesidades")}</textarea></label>
  </div>
  <div class="card frm">
    <h2>4 · Palet máximo</h2>
    <p class="ok-hint">Si en destino hay límite de tamaño o peso para los palets, ponlo aquí: oficina técnica y expediciones lo tendrán en cuenta al despiezar y al cargar.</p>
    <div class="pm-med">
      <label>Largo <small>cm</small><input type="number" id="palet_largo" min="0" step="1" inputmode="numeric" value="${v("palet_largo")}"></label>
      <label>Ancho <small>cm</small><input type="number" id="palet_ancho" min="0" step="1" inputmode="numeric" value="${v("palet_ancho")}"></label>
      <label>Alto <small>cm</small><input type="number" id="palet_alto" min="0" step="1" inputmode="numeric" value="${v("palet_alto")}"></label>
      <label>Peso <small>kg</small><input type="number" id="palet_peso" min="0" step="1" inputmode="numeric" value="${v("palet_peso")}"></label>
    </div>
    <div class="pm-lbl">Motivo de la limitación</div>
    <div class="pm-mot">${PM_MOT.map(([k, l]) => `<label class="pm-ck"><input type="checkbox" id="pm_${k}" ${(p.palet_motivo || []).includes(l) ? "checked" : ""}><span>${l}</span></label>`).join("")}
      <label class="pm-ck pm-all"><input type="checkbox" id="pm_todas" ${PM_MOT.every(([, l]) => (p.palet_motivo || []).includes(l)) ? "checked" : ""}><span>Todas</span></label></div>
    <label>Detalle <small>puertas, montacargas, pasillos, medios de descarga…</small><textarea id="palet_nota" rows="2" placeholder="Ej. PUERTA DE 2,10 × 1,20 M · MONTACARGAS 1,40 × 2,00 M · SIN TRANSPALETA EN DESTINO">${v("palet_nota")}</textarea></label>
  </div>
  <div class="acts">
    <button class="btn lime" id="bsave" type="submit">Guardar</button>
    ${!nuevo && ctx.can("proyBorrar") ? `<button class="btn red" id="bdel" type="button">Eliminar</button>` : ""}
  </div>
  </form>`;

  const $ = id => document.getElementById(id);
  // Sí/No: activa o desactiva la fila
  FASES.forEach(([k, , hay, d1, d2, h, t]) => {
    const pinta = () => { const on = $(hay).checked; $(hay).nextElementSibling.nextElementSibling.textContent = on ? "Sí" : "No"; [d1, d2, h, t].forEach(f => f && $(f) && ($(f).disabled = !on)); if (VEHF[k]) $("gv_" + VEHF[k][1]).hidden = !on; };
    $(hay).onchange = pinta; pinta();
  });
  // Sin propuesta automática de fechas: cada fecha la pone el Front
  $("fecha_carga").onchange = () => proponCod();
  // Borrar todas las fechas y horas de las fases (los vehículos y el resto de la ficha no se tocan)
  $("bfechas").onclick = () => {
    if (!confirm("¿Borrar todas las fechas y horas de carga, montaje, evento, desmontaje y descarga?")) return;
    FASES.forEach(([, , , d1, d2, h]) => [d1, d2, h].forEach(id => { const el = id && $(id); if (el && !el.disabled) { el.value = ""; el.dispatchEvent(new Event("change", { bubbles: true })); } }));
    $app.querySelectorAll(".vh-f").forEach(el => { el.value = ""; el.dispatchEvent(new Event("change", { bubbles: true })); });
    toast("Fechas borradas");
  };
  // Vehículos por fase: filas «Vehículo N» con tipo, proveedor y hora
  const conVeh = Array.isArray(p.vehiculos) && p.vehiculos.length;
  const bPrev = lsB.get(BKEY(nuevo ? null : p));
  const nVeh = { vc: 0, vd: 0 };
  const filaVeh = (pf, x = {}) => {
    const i = nVeh[pf]++, tipos = x.tipo && !VEHICULOS.includes(x.tipo) ? [...VEHICULOS, x.tipo] : VEHICULOS, L = $("vehs_" + pf);
    const d = document.createElement("div"); d.className = "vh-row"; d.dataset.i = i;
    // Línea 1 (alineada con la cuadrícula): ✕ | Vehículo N | fecha (Desde) | tipo (Hasta) | hora (Hora)
    // Línea 2: proveedor (desplegable) y, si es «Otros», su nombre
    const d1 = VEHF[Object.keys(VEHF).find(k => VEHF[k][1] === pf)][4];
    const prov = (x.proveedor || "").toUpperCase(), esOtro = !!prov && !PROV_TR.includes(prov);
    const fIni = x.fecha || $(d1).value || "";
    d.innerHTML = `<button type="button" class="vh-x" title="Quitar vehículo" aria-label="Quitar vehículo">×</button><span class="vh-n">Vehículo ${L.children.length + 1}</span><input type="date" id="${pf}_f_${i}" class="vh-f" value="${esc(fIni)}" aria-label="Fecha del vehículo"><select id="${pf}_t_${i}" aria-label="Tipo de vehículo"><option value="">Elige tipo</option>${tipos.map(t => `<option ${t === x.tipo ? "selected" : ""}>${esc(t)}</option>`).join("")}</select><select id="${pf}_h_${i}" aria-label="Hora"><option value="">Hora</option>${HORAS.slice(1).map(o => `<option ${o === x.hora ? "selected" : ""}>${o}</option>`).join("")}</select><select id="${pf}_pr_${i}" class="vh-pr" aria-label="Proveedor de transporte"><option value="">Proveedor</option>${PROV_TR.map(o => `<option ${o === prov ? "selected" : ""}>${o}</option>`).join("")}<option value="OTROS" ${esOtro ? "selected" : ""}>OTROS</option></select><input id="${pf}_p_${i}" class="vh-p" placeholder="Nombre del proveedor" value="${esOtro ? esc(prov) : ""}" aria-label="Nombre del proveedor" ${esOtro ? "" : "hidden"}>`;
    const sp = d.querySelector(".vh-pr"), ip = d.querySelector(".vh-p");
    sp.onchange = () => { const o = sp.value === "OTROS"; ip.hidden = !o; if (o) ip.focus(); };
    d.querySelector(".vh-x").onclick = () => { d.remove(); [...L.children].forEach((r, k) => r.querySelector(".vh-n").textContent = `Vehículo ${k + 1}`); $("ff").dispatchEvent(new Event("change")); };
    L.appendChild(d);
  };
  for (const [k, [fase, pf]] of Object.entries(VEHF)) {
    // Proyectos antiguos: el tipo pasa a Carga y el texto de Transporte (ida / vuelta) pasa a Proveedor
    const ant = k === "carga" ? p.transporte_ida : (p.transporte_vuelta || p.transporte_ida);
    const ini = conVeh ? p.vehiculos.filter(x => (x.fase || "Carga") === fase) : (k === "carga" && p.tipo_vehiculo) || ant ? [{ tipo: k === "carga" ? p.tipo_vehiculo : "", proveedor: ant || "" }] : [];
    (ini.length ? ini : [{}]).forEach(x => filaVeh(pf, x));
    const re = new RegExp(`^${pf}_t_(\\d+)$`), nPrev = bPrev && bPrev.d ? Math.max(0, ...Object.keys(bPrev.d).map(x => (x.match(re) || [])[1]).filter(Boolean).map(n => +n + 1)) : 0;
    while (nVeh[pf] < nPrev) filaVeh(pf);
    $("bveh_" + pf).onclick = () => { filaVeh(pf); $(`${pf}_t_${nVeh[pf] - 1}`).focus(); };
    const dd = $(VEHF[k][4]); let prevD = dd.value;
    dd.addEventListener("change", () => { [...$("vehs_" + pf).children].forEach(r => { const f = $(`${pf}_f_${r.dataset.i}`); if (f && (!f.value || f.value === prevD)) f.value = dd.value; }); prevD = dd.value; });
  }
  const leeVeh = () => Object.values(VEHF).flatMap(([fase, pf, hay, , d1]) => !$(hay).checked ? [] : [...$("vehs_" + pf).children].map(r => { const i = r.dataset.i, t = $(`${pf}_t_${i}`).value, h = $(`${pf}_h_${i}`).value, sp = $(`${pf}_pr_${i}`).value;
    const pr = sp === "OTROS" ? MAY($(`${pf}_p_${i}`).value) : sp; const f = $(`${pf}_f_${i}`).value || $(d1).value || null;
    return t || pr || (h && h !== "—") ? { fase, fecha: f, tipo: t || null, hora: h && h !== "—" ? h : null, proveedor: pr || null } : null; }).filter(Boolean));
  // «Todas» marca o desmarca los cuatro motivos; marcar los cuatro enciende «Todas»
  const pmSync = () => { $("pm_todas").checked = PM_MOT.every(([k]) => $("pm_" + k).checked); };
  PM_MOT.forEach(([k]) => $("pm_" + k).addEventListener("change", pmSync));
  $("pm_todas").addEventListener("change", e => { if (!e.isTrusted) return; const on = $("pm_todas").checked; PM_MOT.forEach(([k]) => $("pm_" + k).checked = on); });
  // Cada calendario abre como mínimo en la última fecha ya puesta antes (fase anterior o «desde» de la misma fase)
  const fechasOrden = FASES.flatMap(f => [f[3], f[4]]);
  const mins = () => { let ult = ""; fechasOrden.forEach(id => { const el = $(id); if (!el) return; el.min = ult; if (el.value && el.value > ult) ult = el.value; }); };
  fechasOrden.forEach(id => $(id) && $(id).addEventListener("change", mins));
  mins();
  $("estado_forzado").addEventListener("change", () => { $("lfn").hidden = !$("estado_forzado").value; });
  const limpiaBorrador = borrador($("ff"), BKEY(nuevo ? null : p), $("borr"));
  // Tras recuperar un borrador: el nombre de «Otros» se ve solo cuando el proveedor es «Otros»
  $app.querySelectorAll(".vh-pr").forEach(sp => { const ip = sp.parentElement.querySelector(".vh-p"); if (ip) ip.hidden = sp.value !== "OTROS"; });
  // Código propuesto: AAMMDD de la fecha del evento + siguiente número libre de ese día
  let codAuto = nuevo && !p.codigo ? "" : null;
  const proponCod = (forzar) => {
    const ev = $("evento_inicio").value || $("fecha_montaje").value || $("fecha_carga").value; if (!ev) { if (forzar) err("evento_inicio", "Pon la fecha del evento para proponer el código"); return; }
    if (!forzar && codAuto === null) return;
    if (!forzar && $("codigo").value && $("codigo").value !== codAuto) return;
    const pre = ev.slice(2, 4) + ev.slice(5, 7) + ev.slice(8, 10);
    let n = 1; while (S.proyectos.some(x => x.codigo === `${pre}.${String(n).padStart(2, "0")}` && x.id !== p.id)) n++;
    codAuto = `${pre}.${String(n).padStart(2, "0")}`; $("codigo").value = codAuto; limpiaErr("codigo");
  };
  $("bcod").onclick = () => proponCod(true);
  // Errores junto al campo, en vez del globo del navegador
  const limpiaErr = id => { const e = document.querySelector(`[data-err="${id}"]`); if (e) e.remove(); const f = $(id); if (f) f.classList.remove("inv"); };
  const err = (id, msg) => { limpiaErr(id); const f = $(id); if (!f) return toast(msg); f.classList.add("inv"); const d = document.createElement("div"); d.className = "ferr"; d.dataset.err = id; d.textContent = msg; (f.closest("label") || f.parentElement).appendChild(d); f.scrollIntoView({ block: "center", behavior: "smooth" }); f.focus({ preventScroll: true }); return false; };
  ["codigo", "nombre", "front_id", "fecha_carga", "evento_inicio"].forEach(id => { const f = $(id); if (f) f.addEventListener("input", () => limpiaErr(id)); });
  // Sin relleno automático del fin del evento (igual que el resto de fechas)
  $("evento_inicio").onchange = () => proponCod();

  $("ff").onsubmit = async ev => {
    ev.preventDefault();
    const codigo = MAY($("codigo").value);
    if ((nuevo || codigo !== MAY(p.codigo)) && !/^\d{6}\.\d{2}$/.test(codigo)) return err("codigo", "El código debe ser AAMMDD.NN, por ejemplo 261123.01 (pulsa «Proponer»)");
    const dup = S.proyectos.find(x => x.codigo === codigo && x.id !== p.id);
    if (dup) return err("codigo", `Ya lo usa «${dup.nombre || "otro proyecto"}»${dup.estado_com === "Cancelado" ? " (cancelado, no sale en la lista)" : dup.archivado ? " (archivado)" : ""}. Pulsa «Proponer» para el siguiente libre.`);
    if (!MAY($("nombre").value)) return err("nombre", "Falta el nombre del proyecto");
    if (!$("front_id").value) return err("front_id", "Elige el Front del proyecto");
    const front = fronts.find(o => o.id === +$("front_id").value);
    const num = id => { const x = Math.round(+$(id).value); return x > 0 ? x : null; };
    const row = {
      codigo, nombre: MAY($("nombre").value), cliente: MAY($("cliente").value) || null,
      front_id: front.id, front_nombre: front.nombre, estado_forzado: $("estado_forzado").value || null, estado_forzado_nota: $("estado_forzado").value ? (MAY($("estado_forzado_nota").value) || null) : null, ...($("estado_forzado").value === "Cerrado" ? { estado: "Cerrado" } : p.estado === "Cerrado" && $("estado_forzado").value && $("estado_forzado").value !== "Cerrado" ? { estado: "En preparación" } : {}), estado_com: $("estado_com").value,
      carpeta: limpiaCarpeta($("carpeta").value),
      ubicacion: MAY($("ubicacion").value) || null, vehiculos: leeVeh(), tipo_vehiculo: vehResumen(leeVeh()) || null,
      // El transporte de ida/vuelta sale de los vehículos de carga y de desmontaje (sin vehículos se conserva el dato antiguo)
      transporte_ida: vehTxt(leeVeh().filter(x => x.fase === "Carga")) || (leeVeh().length ? null : p.transporte_ida || null),
      transporte_vuelta: vehTxt(leeVeh().filter(x => x.fase === "Desmontaje")) || (leeVeh().length ? null : p.transporte_vuelta || null),
      necesidades: MAY($("necesidades").value) || null,
      palet_largo: num("palet_largo"), palet_ancho: num("palet_ancho"), palet_alto: num("palet_alto"), palet_peso: num("palet_peso"),
      palet_motivo: PM_MOT.filter(([k]) => $("pm_" + k).checked).map(([, l]) => l), palet_nota: MAY($("palet_nota").value) || null, updated_at: new Date().toISOString(),
    };
    // Carga: no tiene fechas propias; va del primer al último día de sus vehículos
    if ($("hay_carga").checked) {
      const fs = [...$("vehs_vc").children].map(r => $(`vc_f_${r.dataset.i}`).value).filter(Boolean).sort();
      // Sin fechas en los vehículos se guarda igual: hay proyectos confirmados sin fechas todavía
      $("fecha_carga").value = fs[0] || ""; $("fecha_carga_fin").value = fs.length && fs[fs.length - 1] > fs[0] ? fs[fs.length - 1] : "";
    }
    for (const [k, , hay, d1, d2, h, t] of FASES) {
      const on = $(hay).checked;
      row[hay] = on;
      const a = on ? $(d1).value || null : null;
      let b = on ? $(d2).value || null : null;
      if (a && b && b < a) b = a;
      row[d1] = a; row[d2] = b;
      // Carga y Desmontaje: la hora es la del primer vehículo (sin horas en vehículos se conserva la anterior)
      if (!$(h)) { const hs = leeVeh().filter(x => x.fase === (k === "carga" ? "Carga" : "Desmontaje") && x.hora && (!x.fecha || x.fecha === a)).map(x => x.hora).sort(); row[h] = on ? hs[0] || p[h] || null : null; }
      else row[h] = on && $(h).value && $(h).value !== "—" ? $(h).value : null;
      if (t) row[t] = on ? MAY($(t).value) || null : null;
    }
    // Cada vehículo: proveedor «Otros» con nombre y fecha dentro de su fase
    for (const [fase, pf, hay, , d1, d2] of Object.values(VEHF)) {
      if (!$(hay).checked) continue;
      const conRango = fase !== "Carga";
      for (const [n, r] of [...$("vehs_" + pf).children].entries()) {
        const i = r.dataset.i, f = $(`${pf}_f_${i}`).value, ini = row[d1], fin = row[d2] || row[d1];
        if ($(`${pf}_pr_${i}`).value === "OTROS" && !$(`${pf}_p_${i}`).value.trim()) return err(`${pf}_p_${i}`, `Vehículo ${n + 1} de ${fase.toLowerCase()}: escribe el nombre del proveedor`);
        if (conRango && f && ini && (f < ini || f > fin)) return err(`${pf}_f_${i}`, `Vehículo ${n + 1} de ${fase.toLowerCase()}: la fecha queda fuera de la ${fase.toLowerCase()} (${ddmm(ini)}${fin !== ini ? "–" + ddmm(fin) : ""}). Amplía «Hasta» o cambia la fecha.`);
      }
    }
    if (!nuevo && row.estado_com === "Cancelado" && p.estado_com !== "Cancelado" && !confirm(`¿Pasar «${p.nombre || p.codigo}» a Cancelado?\n\nDeja de sumar en la cartera y de salir en Proyectos y Planificación.`)) return;
    $("bsave").disabled = true;
    const r = nuevo ? await sb.from("proyectos").insert(row).select().single() : await sb.from("proyectos").update(row).eq("id", p.id).select().single();
    $("bsave").disabled = false;
    if (r.error) return toast("No se pudo guardar: " + r.error.message);
    limpiaBorrador();
    toast("Proyecto guardado");
    await recargar();
    location.hash = `#/p/${r.data.id}${nuevo ? "" : "/ficha"}`;
  };
  const bd = $("bdel");
  if (bd) bd.onclick = async () => {
    if (!confirm(`¿Eliminar el proyecto ${p.codigo} y todos sus elementos? No se puede deshacer.`)) return;
    const { data, error } = await sb.from("proyectos").delete().eq("id", p.id).select("id");
    if (error) return toast("No se pudo eliminar: " + error.message);
    // Sin permiso, la base de datos no da error: simplemente no borra nada
    if (!data.length) return toast("No se ha eliminado: tu perfil no tiene permiso en la base de datos");
    toast("Proyecto eliminado");
    await recargar();
    location.hash = "#/";
  };
}
