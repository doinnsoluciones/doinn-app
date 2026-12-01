// Escanear: cámara del móvil, pistola Bluetooth (teclado + Enter) o código escrito a mano.
// Entiende la etiqueta de unidad "DOINN|proyecto|REF|nombre|i/n", el código "REF-Pn" y la tarjeta de operario "T-####".
const V = new URL(import.meta.url).search;
const { faltanFases, siguienteFase } = await import("./despiece.js" + V);
let stream = null, loopId = null, detector = null, ultimo = { c: "", t: 0 }, ocupado = false, apagar = null;

function parar() {
  if (loopId) cancelAnimationFrame(loopId), loopId = null;
  if (stream) stream.getTracks().forEach(t => t.stop()), stream = null;
}
// Al salir de Escanear (p. ej. a la ficha tras una lectura) la cámara se mantiene encendida 90 s
// para que al volver arranque al instante; si no se vuelve, se apaga.
window.addEventListener("hashchange", () => {
  if (location.hash.startsWith("#/escanear")) { clearTimeout(apagar); return; }
  if (loopId) cancelAnimationFrame(loopId), loopId = null;
  clearTimeout(apagar); if (stream) apagar = setTimeout(parar, 90000);
});

function cargaScript(src, test) {
  if (test()) return Promise.resolve();
  return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
}
// Lector: el nativo del navegador (Android/Chrome) o ZXing en WebAssembly (iPhone), mucho más rápido que jsQR. jsQR queda de reserva.
async function preparaLector() {
  if (detector) return;
  if ("BarcodeDetector" in window) { try { const f = await window.BarcodeDetector.getSupportedFormats(); if (f.includes("qr_code")) { detector = new window.BarcodeDetector({ formats: ["qr_code"] }); return; } } catch { } }
  try {
    await cargaScript("https://cdn.jsdelivr.net/npm/barcode-detector@3.0.8/dist/iife/ponyfill.js", () => window.BarcodeDetectionAPI);
    detector = new window.BarcodeDetectionAPI.BarcodeDetector({ formats: ["qr_code"] });
    await detector.detect(new ImageData(8, 8)).catch(() => { }); // descarga y arranca el motor ya
  } catch { detector = null; }
}
const cargaLibQR = () => cargaScript("https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js", () => window.jsQR);

export function vEscanear(ctx) {
  const { $app, S, esc } = ctx;
  S.scan = S.scan || { operario: null, log: [] };
  const st = S.scan;
  const ses = S.invSes, sesP = ses && ses.proyecto_id ? (S.proyectos || []).find(p => p.id === ses.proyecto_id) : null;
  $app.innerHTML = `${ses ? `<div class="card invses ${ses.tipo === "Salida" ? "sal" : "ent"}"><div class="pj-top"><div><div class="code">Inventario · cada lectura se registra sola</div><b>${ses.tipo === "Salida" ? `⬆ Salida a ${esc(sesP ? sesP.nombre : "proyecto")}` : "⬇ Entrada a almacén"}</b> · <span id="sesn">${ses.n || 0}</span> leídas</div><button class="btn sm ghost" id="sesx">Terminar</button></div></div>` : ""}
  <div class="card">
    <div class="pj-top"><div><div class="code">Operario</div><b id="sop">${st.operario ? esc(st.operario.nombre) : "Escanea tu tarjeta (T-…)"}</b></div>
    ${st.operario ? `<button class="link" id="sout">Cambiar</button>` : ""}</div>
    <div class="code" style="margin-top:6px">El paso se decide solo según la pieza: sin cortar → <b>Cortar</b> · cortada → <b>Fabricar</b> · fabricada → <b>Cargar</b></div>
  </div>
  <div class="cam card" id="camc">
    <video id="vid" playsinline muted></video><canvas id="cv" hidden></canvas>
    <div class="aim" id="aim"></div>
    <div class="scanov" id="sov"><span class="sov-idle">Buscando código… centra el QR en el recuadro</span></div>
    <button class="linterna" id="blinterna" type="button" hidden title="Linterna">🔦</button>
    <div class="czoom" id="czoom" hidden><button type="button" id="zm" aria-label="Alejar">−</button><input type="range" id="zr" min="1" max="4" step="0.1" value="1" aria-label="Zoom"><button type="button" id="zp" aria-label="Acercar">+</button><b id="zv">1×</b></div>
    <button class="camtap" id="bcam" type="button"><span class="cmark"><i></i></span><span class="ctxt">Toca aquí para abrir la cámara</span></button>
  </div>
  <form id="fman" class="search"><input id="man" placeholder="Pistola o código a mano (ej. 261123.01-001-P1)" autocomplete="off"><button class="btn">OK</button></form>
  <div id="res"></div>
  <div class="card"><h2>Últimos escaneos</h2><div id="log">${st.log.map(l => `<div class="lg ${l.ok ? "ok" : "ko"}"><span>${l.h}</span> ${esc(l.m)}</div>`).join("") || `<div class="code">Aún no hay escaneos en esta sesión.</div>`}</div></div>`;

  const $ = id => document.getElementById(id);
  const sx = $("sesx"); if (sx) sx.onclick = () => { const n = S.invSes ? S.invSes.n || 0 : 0; S.invSes = null; ctx.toast(`Sesión de inventario terminada · ${n} lecturas`); location.hash = "#/inventario"; };
  const so = $("sout"); if (so) so.onclick = () => { st.operario = null; vEscanear(ctx); };
  $("fman").onsubmit = ev => { ev.preventDefault(); const v = $("man").value.trim(); $("man").value = ""; if (v) procesa(ctx, v); };
  $("man").focus();
  $("bcam").onclick = () => abrirCamara(ctx);
  if (stream || st.autoCam) { st.autoCam = false; abrirCamara(ctx); }
}

// Guarda y comprueba que de verdad se ha guardado (si falta permiso, la base de datos no da error: devuelve 0 filas)
let _sb = null;
async function guarda(tabla, cambios, id) {
  const { data, error } = await _sb.from(tabla).update(cambios).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data || !data.length) throw new Error("tu usuario no tiene permiso para guardar este cambio");
}
async function abrirCamara(ctx) {
  const vid = document.getElementById("vid"), cv = document.getElementById("cv"), b = document.getElementById("bcam");
  try {
    clearTimeout(apagar);
    // Resolución alta: el QR de la etiqueta (25 × 54 mm) es pequeño. Se analiza solo el centro (equivale a un zoom ×1,5).
    if (!stream) stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities ? tr.getCapabilities() : {};
    try { if (cap.focusMode && cap.focusMode.includes("continuous")) await tr.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch { }
    vid.srcObject = stream; await vid.play();
    document.getElementById("camc").classList.add("on"); b.style.display = "none";
    // Linterna (si el móvil la ofrece): ayuda mucho en zonas oscuras de la nave
    const lt = document.getElementById("blinterna");
    if (lt && cap.torch) { lt.hidden = false; let on = false; lt.onclick = async () => { on = !on; try { await tr.applyConstraints({ advanced: [{ torch: on }] }); lt.classList.toggle("on", on); } catch { } }; }
    // Zoom: el de la cámara si el móvil lo permite; si no, zoom digital (se amplía la imagen y se analiza solo el centro)
    let zoom = 1; const zc = document.getElementById("czoom"), zr = document.getElementById("zr"), zv = document.getElementById("zv");
    const zHw = cap.zoom && cap.zoom.max > cap.zoom.min, zMin = zHw ? cap.zoom.min : 1, zMax = zHw ? Math.min(cap.zoom.max, 8) : 4;
    if (zc) {
      zr.min = zMin; zr.max = zMax; zr.step = zHw && cap.zoom.step ? cap.zoom.step : 0.1;
      const pon = async v => { zoom = Math.max(zMin, Math.min(zMax, +v)); zr.value = zoom; zv.textContent = (Math.round(zoom * 10) / 10).toString().replace(".", ",") + "×";
        if (zHw) { try { await tr.applyConstraints({ advanced: [{ zoom }] }); } catch { } } else vid.style.transform = `scale(${zoom})`;
        try { localStorage.setItem("doinn_zoom", zoom); } catch { } };
      zr.oninput = () => pon(zr.value);
      document.getElementById("zm").onclick = () => pon(zoom - (zMax - zMin) / 10);
      document.getElementById("zp").onclick = () => pon(zoom + (zMax - zMin) / 10);
      let z0 = 1; try { z0 = +localStorage.getItem("doinn_zoom") || zMin; } catch { }
      zc.hidden = false; pon(z0);
    }
    const zDig = () => (zHw ? 1 : zoom);
    await preparaLector();
    if (!detector) await cargaLibQR().catch(() => { }); else cargaLibQR().catch(() => { }); // jsQR de reserva
    const g = cv.getContext("2d", { willReadFrequently: true });
    let n = 0, fallos = 0;
    const tick = async () => {
      if (!stream || !document.getElementById("vid")) return;
      if (vid.readyState >= 2 && vid.videoWidth) {
        let txt = null;
        const vw = vid.videoWidth, vh = vid.videoHeight;
        // Alterna recorte central (QR pequeño o lejos) y fotograma completo (QR grande o descentrado)
        const lado = Math.min(vw, vh) * (n % 3 === 2 ? 1 : 0.65) / zDig(), sx = (vw - lado) / 2, sy = (vh - lado) / 2, w = Math.min(720, Math.round(lado));
        cv.width = w; cv.height = w; g.drawImage(vid, sx, sy, lado, lado, 0, 0, w, w);
        n++;
        if (detector && fallos < 20) { try { const r = await detector.detect(cv); if (r[0]) txt = r[0].rawValue; } catch { fallos++; } }
        else if (window.jsQR) { const r = window.jsQR(g.getImageData(0, 0, w, w).data, w, w, { inversionAttempts: n % 4 ? "dontInvert" : "attemptBoth" }); if (r && r.data) txt = r.data; }
        if (txt && !ocupado) { ocupado = true; try { await procesa(ctx, txt); } finally { ocupado = false; } if (!document.getElementById("vid")) return; }
      }
      loopId = requestAnimationFrame(tick);
    };
    tick();
  } catch (e) {
    ctx.toast("No se pudo abrir la cámara: " + (e.message || e));
  }
}

function resultado(ctx, ok, msg, det = "") {
  const { S, esc } = ctx;
  const h = new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  S.scan.log.unshift({ ok, m: msg, h }); S.scan.log = S.scan.log.slice(0, 15);
  const r = document.getElementById("res");
  if (r) {
    r.innerHTML = `<div class="scanres ${ok ? "ok" : "ko"}"><b>${ok ? "✓" : "✕"} ${esc(msg)}</b>${det ? `<div>${esc(det)}</div>` : ""}</div>`;
    clearTimeout(resultado.t); resultado.t = setTimeout(() => { if (r) r.innerHTML = ""; }, 15000);
  }
  const lg = document.getElementById("log");
  if (lg) lg.innerHTML = S.scan.log.map(l => `<div class="lg ${l.ok ? "ok" : "ko"}"><span>${l.h}</span> ${esc(l.m)}</div>`).join("");
  try { navigator.vibrate && navigator.vibrate(ok ? 120 : [120, 80, 120]); } catch { }
  pita(ok);
  aviso(ok ? "ok" : "ko", (ok ? "✓ " : "✕ ") + msg, det);
}

// Aviso grande encima de la cámara: se ve aunque el resultado quede fuera de pantalla
function aviso(tipo, msg, det = "") {
  const o = document.getElementById("sov"), aim = document.getElementById("aim"); if (!o) return;
  const e = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  o.className = "scanov " + tipo; o.innerHTML = `<b>${e(msg)}</b>${det ? `<small>${e(det)}</small>` : ""}`;
  if (aim) aim.className = "aim " + tipo;
  clearTimeout(aviso.t);
  if (tipo !== "lee") aviso.t = setTimeout(() => { o.className = "scanov"; o.innerHTML = `<span class="sov-idle">Buscando código… centra el QR en el recuadro</span>`; if (aim) aim.className = "aim"; }, 3500);
}
// Confirmación en rojo (carga de un elemento que no toca): botones grandes, se usa con guantes
function confirmaRojo(titulo, det) {
  return new Promise(ok => {
    const e = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div class="card mbox" style="background:#E62643;color:#fff;border:0;text-align:center;padding:22px 18px">
      <div style="font-size:44px;line-height:1">⚠</div>
      <div style="font-size:20px;font-weight:800;margin:8px 0">${e(titulo)}</div>
      <div style="font-size:15px;margin-bottom:18px">${e(det)}</div>
      <div style="display:grid;gap:10px">
        <button class="btn wide" data-r="no" style="height:56px;font-size:17px;background:#fff;color:#131E29;border:0">✕ No, no cargar</button>
        <button class="btn wide" data-r="si" style="height:48px;font-size:15px;background:transparent;color:#fff;border:2px solid #fff">Sí, cargar igualmente</button>
      </div></div>`;
    document.body.appendChild(m);
    m.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { m.remove(); ok(b.dataset.r === "si"); });
  });
}
// Pitido corto (agudo = bien, grave doble = error)
let actx = null;
function pita(ok) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const tono = (f, t0, d) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.type = "square"; g.gain.value = 0.06; o.connect(g); g.connect(actx.destination); o.start(actx.currentTime + t0); o.stop(actx.currentTime + t0 + d); };
    if (ok) tono(1320, 0, 0.12); else { tono(330, 0, 0.15); tono(330, 0.22, 0.15); }
  } catch { }
}

async function procesa(ctx, raw) {
  const { S, sb } = ctx; _sb = sb;
  const txt = raw.trim();
  if (txt === ultimo.c && Date.now() - ultimo.t < 10000) return;
  ultimo = { c: txt, t: Date.now() };
  aviso("lee", "QR leído · comprobando…");
  const st = S.scan;

  // Tarjeta de operario
  if (/^T-\d+$/i.test(txt) || /^OP-\d+$/i.test(txt)) {
    const op = S.operarios.find(o => (o.codigo || "").toUpperCase() === txt.toUpperCase());
    if (!op) return resultado(ctx, false, "Tarjeta no reconocida", txt);
    st.operario = op;
    document.getElementById("sop").textContent = op.nombre;
    return resultado(ctx, true, `Hola, ${op.nombre}`, "Ya puedes escanear piezas");
  }

  // Máquina (etiqueta DOINN|MAQ|MAQ-05|… o código MAQ-05): abre su pantalla para registrar limpieza o avería
  const { esCodigoMaq } = await import("./mantenimiento.js" + V);
  const cm = esCodigoMaq(txt);
  if (cm) { parar(); location.hash = "#/maq/" + cm; return; }

  // Material de inventario (etiqueta DOINN|INVENTARIO|… o código MOS-0001)
  const { esCodigoInv, escaneaInv } = await import("./inventario.js" + V);
  const ci = esCodigoInv(txt);
  if (ci) {
    const r = await escaneaInv(ctx, ci);
    if (r.nav) { parar(); location.hash = r.nav; return; }
    const b = document.getElementById("sesn"); if (b && S.invSes) b.textContent = S.invSes.n || 0;
    return resultado(ctx, r.ok, r.msg, r.det || "");
  }

  // Unidad de elemento
  let ref = null;
  // La pistola con teclado español puede cambiar «|» por «º», «ª» o «!»: se aceptan todos como separador
  const p = /^DOINN/i.test(txt) ? txt.split(/[|º!¡ª]/) : txt.split("|");
  if (/^DOINN$/i.test(p[0]) && p.length >= 5) { const i = (p[4] || "").split("/")[0]; ref = `${p[2].trim().toUpperCase()}-P${parseInt(i, 10)}`; }
  else if (/-P\d+$/i.test(txt)) ref = txt.trim().toUpperCase();
  else if (/^\d{6}\.\d{2}-\d{3}$/.test(txt.trim())) {
    // Etiqueta con la referencia del elemento (sin unidad): se aplica a la unidad menos avanzada
    const { data: e } = await sb.from("elementos").select("id").eq("referencia", txt.trim()).maybeSingle();
    if (!e) return resultado(ctx, false, "Elemento no encontrado", txt.trim());
    const { data: pz } = await sb.from("piezas").select("*").eq("elemento_id", e.id).order("num_pieza");
    const et = z => z.cargada ? 3 : z.fabricada ? 2 : z.cortada ? 1 : 0;
    const sig = (pz || []).filter(z => !z.cargada).sort((a, b) => et(a) - et(b) || a.num_pieza - b.num_pieza)[0];
    if (!sig) return resultado(ctx, !!(pz && pz.length), pz && pz.length ? "Todas las unidades ya están cargadas" : "Este elemento no tiene unidades", txt.trim());
    ref = sig.referencia;
  }
  if (!ref) return resultado(ctx, false, "Código no reconocido", `${txt.slice(0, 60)} · no es una etiqueta de Doinn`);

  const { data: z, error } = await sb.from("piezas").select("*").eq("referencia", ref).maybeSingle();
  if (error) return resultado(ctx, false, "Error al leer", error.message);
  if (!z) return resultado(ctx, false, "Unidad no encontrada", ref);
  const { data: x } = await sb.from("elementos").select("*").eq("id", z.elemento_id).single();
  // Tras cada lectura: se para la cámara y se abre la ficha del elemento con el resultado (evita lecturas repetidas)
  // El paso sale del estado de la pieza: sin cortar → corte; cortada → fabricar; fabricada → carga
  const paso = z.cargada ? "hecho" : (z.fabricada || x.estado_fab === "Hecho") ? "carga" : z.cortada ? "fab" : "corte";
  st.undo = null;
  // Foto del estado anterior para poder deshacer el último escaneo
  const foto = () => {
    const pz = {}, el = {};
    ["cortada", "fecha_corte", "operario_corte", "fabricada", "fecha_fab", "operario_fab", "cargada", "fecha_cargada", "operario_carga"].forEach(k => { if (k in z) pz[k] = z[k]; });
    ["estado_fab", "fecha_fab", "operario_fab", "estado_carga", "fecha_cargado", "operario_carga", "piezas_cargadas"].forEach(k => { if (k in x) el[k] = x[k]; });
    return { zid: z.id, xid: x.id, pz, el, ref, t: Date.now() };
  };
  const vaFicha = (ok, msg, det) => {
    if (st.undo) st.undo.msg = msg;
    // En carga se escanean muchos bultos seguidos: se queda en el escáner y no repite el mismo código en 30 s
    if (paso === "carga") { ultimo = { c: txt, t: Date.now() + 27000 }; return resultado(ctx, ok, msg, det); }
    resultado(ctx, ok, msg, det); if (loopId) cancelAnimationFrame(loopId), loopId = null; st.vuelta = { id: z.elemento_id, zid: z.id, ok, msg, det, t: Date.now() }; st.autoCam = true; setTimeout(() => { location.hash = `#/p/${z.proyecto_id || x.proyecto_id}/el/${z.elemento_id}`; }, ok ? 600 : 1500); };
  const nom = `${x.elemento || x.referencia} · ${z.num_pieza}/${z.total_piezas}`;
  const quien = st.operario ? st.operario.nombre : (S.perfil.nombre || S.user.email.split("@")[0]);
  const now = new Date().toISOString();

  if (paso === "hecho") return vaFicha(true, "Ya estaba cargada", nom);
  // Cada perfil solo marca su paso; el resto consulta la ficha (y puede abrir una incidencia)
  if ((paso === "corte" || paso === "fab") && ctx.can && !ctx.can("fabEscaner")) return vaFicha(false, "Tu perfil no marca fabricación", `${nom} · puedes consultar la ficha o abrir una incidencia`);
  if (paso === "carga" && ctx.can && !ctx.can("cargar")) return vaFicha(false, "Tu perfil no marca la carga", `${nom} · puedes consultar la ficha o abrir una incidencia`);

  if (paso === "corte") {
    if (x.estado_doc !== "Hecho") return vaFicha(false, "Esta pieza no se puede marcar como cortada · falta: documentación técnica", `${nom} · Oficina Técnica debe marcarla como hecha`);
    st.undo = foto();
    try { await guarda("piezas", { cortada: true, fecha_corte: now, operario_corte: quien }, z.id); } catch (e) { return vaFicha(false, "No se ha guardado el corte", `${nom} · ${e.message}`); }
    const { data: todas } = await sb.from("piezas").select("id,cortada,fabricada").eq("elemento_id", x.id);
    const nCort = (todas || []).filter(k => k.cortada || k.fabricada || k.id === z.id).length, tot = (todas || []).length;
    const ce = {};
    if (x.estado_fab === "Pendiente") ce.estado_fab = "En curso";
    // Todas las unidades cortadas → la fase Corte del elemento queda hecha
    if (nCort === tot && (x.fases || "").includes("|Corte|") && !(x.fases_hechas || "").includes("|Corte|")) {
      ce.fases_hechas = (x.fases_hechas || "|") + "Corte|";
      // …y pasa sola a la siguiente fase (en curso)
      const sig = siguienteFase(x.fases, ce.fases_hechas);
      ce.fases_curso = sig ? "|" + sig + "|" : null;
    }
    if (Object.keys(ce).length) await sb.from("elementos").update(ce).eq("id", x.id);
    S.dirty = true;
    return vaFicha(true, "Cortada", `${nom} · ${nCort}/${tot} unidades cortadas`);
  }

  if (paso === "fab") {
    if (x.estado_doc !== "Hecho") return vaFicha(false, "Esta pieza no se puede marcar como fabricada · falta: documentación técnica", `${nom} · Oficina Técnica debe marcarla como hecha`);
    const { data: subs } = await sb.from("subelementos").select("id,num_sub,desc_sub,fases,fases_hechas,terminado").eq("elemento_id", x.id).order("num_sub");
    const falta = faltanFases(x, subs || []);
    if (falta.length) return vaFicha(false, `Esta pieza no se puede marcar como fabricada · falta: ${falta.join(" · ")}`, nom);
    st.undo = foto();
    try { await guarda("piezas", { fabricada: true, fecha_fab: now, operario_fab: quien, cortada: true }, z.id); } catch (e) { return vaFicha(false, "No se ha guardado la fabricación", `${nom} · ${e.message}`); }
    const { data: todas } = await sb.from("piezas").select("id,fabricada").eq("elemento_id", x.id);
    const listas = todas.filter(k => k.fabricada || k.id === z.id).length;
    if (listas === todas.length) await sb.from("elementos").update({ estado_fab: "Hecho", fecha_fab: now, operario_fab: quien }).eq("id", x.id);
    else if (x.estado_fab === "Pendiente") await sb.from("elementos").update({ estado_fab: "En curso" }).eq("id", x.id);
    S.dirty = true;
    return vaFicha(true, listas === todas.length ? "Fabricada · elemento listo para carga" : "Fabricada", `${nom} · ${listas}/${todas.length} unidades`);
  }

  // carga · material de cargas adicionales que viene de un pedido y aún no consta recibido en el Muelle
  if (x.adicional && x.recepcion && x.recepcion !== "Recibido") {
    try { navigator.vibrate && navigator.vibrate([300, 120, 300]); } catch { }
    pita(false);
    const si = await confirmaRojo(`¿Cargar «${x.elemento || x.referencia}»?`, `Este material no consta como recibido en el Muelle (${x.recepcion === "Pendiente" ? "pendiente de llegar" : x.recepcion.toLowerCase()}).`);
    if (!si) { ultimo = { c: txt, t: Date.now() + 20000 }; return resultado(ctx, false, "Carga cancelada · material no recibido", nom); }
  }
  let cambioP = "";
  // carga · ¿este elemento toca en este camión?
  // Referencia: el proyecto que se está cargando en esta sesión (últimas 3 h) o, si no hay, los que tienen la carga planificada hoy
  {
    const pid = z.proyecto_id || x.proyecto_id;
    const P = id => (S.proyectos || []).find(p => p.id === id);
    const nomP = p => p ? `${p.codigo} · ${p.nombre}` : "otro proyecto";
    const hoy = new Date().toLocaleDateString("sv-SE"), f10 = v => String(v || "").slice(0, 10);
    const cargaHoy = p => !!(p && p.fecha_carga && f10(p.fecha_carga) <= hoy && hoy <= f10(p.fecha_carga_fin || p.fecha_carga));
    const act = st.carga && Date.now() - st.carga.t < 3 * 3600e3 ? st.carga.pid : null;
    // Si el proyecto del elemento también carga hoy, no se pregunta: varios proyectos pueden cargarse el mismo día
    let motivo = null;
    if (cargaHoy(P(pid))) motivo = null;
    else if (act && act !== pid) motivo = `Este elemento no pertenece al proyecto ${nomP(P(act))}.`;
    else if (!act) {
      const deHoy = (S.proyectos || []).filter(p => p.id !== pid && cargaHoy(p));
      const prev = P(pid) && P(pid).fecha_carga ? ` (carga prevista: ${f10(P(pid).fecha_carga).split("-").reverse().join("/")})` : "";
      motivo = deHoy.length ? `Este elemento no pertenece al proyecto ${deHoy.map(nomP).join(" / ")}, que es el que se carga hoy.` : `La carga de este proyecto no está planificada para hoy${prev}.`;
    }
    if (motivo) {
      try { navigator.vibrate && navigator.vibrate([300, 120, 300]); } catch { }
      pita(false); aviso("ko", "✕ ¿Elemento de otro proyecto?", nomP(P(pid)));
      const si = await confirmaRojo(`¿Estás seguro de que quieres cargar «${x.elemento || x.referencia}»?`, `${motivo} Es de ${nomP(P(pid))}.`);
      if (!si) { ultimo = { c: txt, t: Date.now() + 20000 }; return resultado(ctx, false, "Carga cancelada · elemento de otro proyecto", nom); }
    }
    if (act && act !== pid && !motivo) cambioP = ` · ahora cargando ${nomP(P(pid))}`;
    st.carga = { pid: act && motivo ? act : pid, t: Date.now() };
  }
  st.undo = foto();
  try { await guarda("piezas", { cargada: true, fecha_cargada: now, operario_carga: quien }, z.id); } catch (e) { return vaFicha(false, "No se ha guardado la carga", `${nom} · ${e.message}`); }
  const { data: todas } = await sb.from("piezas").select("id,cargada").eq("elemento_id", x.id);
  const n = todas.filter(k => k.cargada || k.id === z.id).length;
  { const re = await sb.from("elementos").update(n === todas.length ? { estado_carga: "Cargado", fecha_cargado: now, operario_carga: quien, piezas_cargadas: n } : { estado_carga: "Parcial", piezas_cargadas: n }).eq("id", x.id).select("id"); if (re.error || !(re.data || []).length) return vaFicha(false, "Unidad cargada, pero no se ha actualizado el elemento", `${nom} · ${re.error ? re.error.message : "sin permiso para actualizar el elemento"}`); }
  S.dirty = true;
  return vaFicha(true, n === todas.length ? "Cargada · elemento completo" : "Cargada", `${nom} · ${n}/${todas.length} unidades${cambioP}`);
}

// Deshacer el último escaneo (vuelve la pieza y el elemento a como estaban)
export async function deshacer(ctx) {
  const { S, sb } = ctx, u = S.scan && S.scan.undo;
  if (!u) return "Nada que deshacer";
  S.scan.undo = null; if (S.scan.vuelta) S.scan.vuelta.undo = false;
  const a = await sb.from("piezas").update(u.pz).eq("id", u.zid);
  const b = await sb.from("elementos").update(u.el).eq("id", u.xid);
  if (a.error || b.error) { ctx.toast((a.error || b.error).message); return "No se pudo deshacer"; }
  S.dirty = true; ultimo = { c: "", t: 0 };
  const m = `Deshecho: ${u.msg || "último escaneo"} (${u.ref})`;
  S.scan.log.unshift({ ok: true, m, h: new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) });
  return m;
}
