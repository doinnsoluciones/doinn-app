// Despiece: alta/edición de elementos y subelementos, importación del listado Excel y etiquetas QR
const FASES = ["Corte", "Carpintería", "Cerrajería", "Pintura"];
const TALLERES = ["Carpintería", "Cerrajería", "Pintura", "CNC", "Mixto"];
const MAY = s => String(s ?? "").replace(/\s+/g, " ").trim().toUpperCase();
const num = v => { const n = parseFloat(String(v ?? "").replace(",", ".")); return isNaN(n) ? null : n; };
const pad = n => String(n).padStart(3, "0");
const fasesTxt = arr => arr.length ? "|" + arr.join("|") + "|" : null;
const tiene = (l, f) => (l || "").includes("|" + f + "|");
const ETIQ = "https://doinnsoluciones.github.io/Etiquetas/";
const ORIGENES = ["Fabricación", "Almacén"];
const ORI_TXT = { "Fabricación": "Fabricación", "Almacén": "Almacén", "Mixto": "Mixto" };
// Con subelementos, el origen del elemento sale de ellos: todo almacén → Almacén; mezcla → Mixto; si no → Fabricación
const origenDe = subs => !subs.length ? null : subs.every(s => esAlm(s.origen)) ? "Almacén" : subs.some(s => esAlm(s.origen)) ? "Mixto" : "Fabricación";
const V = new URL(import.meta.url).search;
const esAlm = o => origenTxt(o) === "Almacén";
export const origenTxt = o => !o ? "Fabricación" : o === "Inventario" ? "Almacén" : o;
// Colores RAL: se guardan como "9010|7016"; muestra con su color aproximado
const RAL_HEX = { 1000: "#BEBD7F", 1001: "#C2B078", 1002: "#C6A664", 1003: "#E5BE01", 1004: "#CDA434", 1005: "#A98307", 1006: "#E4A010", 1007: "#DC9D00", 1011: "#8A6642", 1012: "#C7B446", 1013: "#EAE6CA", 1014: "#E1CC4F", 1015: "#E6D690", 1016: "#EDFF21", 1017: "#F5D033", 1018: "#F8F32B", 1019: "#9E9764", 1020: "#999950", 1021: "#F3DA0B", 1023: "#FAD201", 1024: "#AEA04B", 1026: "#FFFF00", 1027: "#9D9101", 1028: "#F4A900", 1032: "#D6AE01", 1033: "#F3A505", 1034: "#EFA94A", 1035: "#6A5D4D", 1036: "#705335", 1037: "#F39F18", 2000: "#ED760E", 2001: "#C93C20", 2002: "#CB2821", 2003: "#FF7514", 2004: "#F44611", 2005: "#FF2301", 2007: "#FFA420", 2008: "#F75E25", 2009: "#F54021", 2010: "#D84B20", 2011: "#EC7C26", 2012: "#E55137", 2013: "#C35831", 3000: "#AF2B1E", 3001: "#A52019", 3002: "#A2231D", 3003: "#9B111E", 3004: "#75151E", 3005: "#5E2129", 3007: "#412227", 3009: "#642424", 3011: "#781F19", 3012: "#C1876B", 3013: "#A12312", 3014: "#D36E70", 3015: "#EA899A", 3016: "#B32821", 3017: "#E63244", 3018: "#D53032", 3020: "#CC0605", 3022: "#D95030", 3024: "#F80000", 3026: "#FE0000", 3027: "#C51D34", 3028: "#CB3234", 3031: "#B32428", 3032: "#721422", 3033: "#B44C43", 4001: "#6D3F5B", 4002: "#922B3E", 4003: "#DE4C8A", 4004: "#641C34", 4005: "#6C4675", 4006: "#A03472", 4007: "#4A192C", 4008: "#924E7D", 4009: "#A18594", 4010: "#CF3476", 4011: "#8673A1", 4012: "#6C6874", 5000: "#354D73", 5001: "#1F3438", 5002: "#20214F", 5003: "#1D1E33", 5004: "#18171C", 5005: "#1E2460", 5007: "#3E5F8A", 5008: "#26252D", 5009: "#025669", 5010: "#0E294B", 5011: "#231A24", 5012: "#3B83BD", 5013: "#1E213D", 5014: "#606E8C", 5015: "#2271B3", 5017: "#063971", 5018: "#3F888F", 5019: "#1B5583", 5020: "#1D334A", 5021: "#256D7B", 5022: "#252850", 5023: "#49678D", 5024: "#5D9B9B", 5025: "#2A6478", 5026: "#102C54", 6000: "#316650", 6001: "#287233", 6002: "#2D572C", 6003: "#424632", 6004: "#1F3A3D", 6005: "#2F4538", 6006: "#3E3B32", 6007: "#343B29", 6008: "#39352A", 6009: "#31372B", 6010: "#35682D", 6011: "#587246", 6012: "#343E40", 6013: "#6C7156", 6014: "#47402E", 6015: "#3B3C36", 6016: "#1E5945", 6017: "#4C9141", 6018: "#57A639", 6019: "#BDECB6", 6020: "#2E3A23", 6021: "#89AC76", 6022: "#25221B", 6024: "#308446", 6025: "#3D642D", 6026: "#015D52", 6027: "#84C3BE", 6028: "#2C5545", 6029: "#20603D", 6032: "#317F43", 6033: "#497E76", 6034: "#7FB5B5", 6035: "#1C542D", 6036: "#193737", 6037: "#008F39", 6038: "#00BB2D", 7000: "#78858B", 7001: "#8A9597", 7002: "#7E7B52", 7003: "#6C7059", 7004: "#969992", 7005: "#646B63", 7006: "#6D6552", 7008: "#6A5F31", 7009: "#4D5645", 7010: "#4C514A", 7011: "#434B4D", 7012: "#4E5754", 7013: "#464531", 7015: "#434750", 7016: "#293133", 7021: "#23282B", 7022: "#332F2C", 7023: "#686C5E", 7024: "#474A51", 7026: "#2F353B", 7030: "#8B8C7A", 7031: "#474B4E", 7032: "#B8B799", 7033: "#7D8471", 7034: "#8F8B66", 7035: "#CBD0CC", 7036: "#7F7679", 7037: "#7D7F7D", 7038: "#B5B8B1", 7039: "#6C6960", 7040: "#9DA1AA", 7042: "#8D948D", 7043: "#4E5452", 7044: "#CAC4B0", 7045: "#909090", 7046: "#82898F", 7047: "#D0D0D0", 7048: "#898176", 8000: "#826C34", 8001: "#955F20", 8002: "#6C3B2A", 8003: "#734222", 8004: "#8E402A", 8007: "#59351F", 8008: "#6F4F28", 8011: "#5B3A29", 8012: "#592321", 8014: "#382C1E", 8015: "#633A34", 8016: "#4C2F27", 8017: "#45322E", 8019: "#403A3A", 8022: "#212121", 8023: "#A65E2E", 8024: "#79553D", 8025: "#755C48", 8028: "#4E3B31", 8029: "#763C28", 9001: "#FDF4E3", 9002: "#E7EBDA", 9003: "#F4F4F4", 9004: "#282828", 9005: "#0A0A0A", 9006: "#A5A5A5", 9007: "#8F8F8F", 9010: "#FFFFFF", 9011: "#1C1C1C", 9016: "#F6F6F6", 9017: "#1E1E1E", 9018: "#D7D7D7", 9022: "#9C9C9C", 9023: "#828282" };
const ralLista = t => String(t || "").split("|").map(x => x.trim()).filter(Boolean);
const ralNorm = t => MAY(t).replace(/^RAL\s*/, "");
// El color sale del número de 4 cifras aunque el texto lleve nombre («6005 VERDE»); sin número reconocido → gris rayado
const ralHex = c => { const n = (String(c).match(/\d{4}/) || [])[0]; return n && RAL_HEX[n] || null; };
const ralDot = c => { const h = ralHex(c); return `<i style="background:${h || "repeating-linear-gradient(45deg,#E4E8E2 0 3px,#C9D1D1 3px 6px)"}"${h ? "" : ' title="RAL no reconocido"'}></i>`; };
export const ralChips = (t, esc = x => x) => ralLista(t).map(c => `<span class="ral">${ralDot(c)}RAL ${esc(c)}</span>`).join("");
// Caja de RAL editable: escribe y pulsa Intro (o coma) para añadir; × para quitar
function cajaRal(box, valor, cambia) {
  let lista = ralLista(valor);
  const pinta = () => {
    box.innerHTML = lista.map((c, i) => `<span class="ral">${ralDot(c)}RAL ${c}<button type="button" data-q="${i}" title="Quitar">×</button></span>`).join("") + `<input placeholder="${lista.length ? "Otro RAL" : "Añadir RAL (ej. 9010)"}" inputmode="text">`;
    const inp = box.querySelector("input");
    const add = () => { const v = ralNorm(inp.value.replace(/,/g, "")); if (v && !lista.includes(v)) { lista.push(v); cambia(lista.join("|")); pinta(); box.querySelector("input").focus(); } else inp.value = ""; };
    inp.onkeydown = e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } else if (e.key === "Backspace" && !inp.value && lista.length) { lista.pop(); cambia(lista.join("|")); pinta(); box.querySelector("input").focus(); } };
    inp.onblur = () => { if (inp.value.trim()) add(); };
    box.querySelectorAll("[data-q]").forEach(b => b.onclick = () => { lista.splice(+b.dataset.q, 1); cambia(lista.join("|")); pinta(); });
  };
  box.onclick = e => { if (e.target === box) box.querySelector("input").focus(); };
  pinta();
}
// Qué fases faltan para poder escanear el QR (elemento sin subelementos: sus fases; con subelementos: las de cada uno)
const FASES_ORD = ["Corte", "Carpintería", "Cerrajería", "Pintura"];
// Siguiente fase de fabricación pendiente (en el orden del taller), o null si no queda ninguna
export function siguienteFase(fases, hechas, menos = "") { return FASES_ORD.find(f => (fases || "").includes("|" + f + "|") && !(hechas || "").includes("|" + f + "|") && f !== menos) || null; }
export function faltanFases(x, subs = []) {
  const de = o => FASES_ORD.filter(f => tiene(o.fases, f));
  const sin = o => de(o).filter(f => !tiene(o.fases_hechas, f));
  if (!subs.length) { const m = sin(x); return m.length ? [m.join(", ")] : []; }
  // En lenguaje de taller: «frontal: pintura» · «encimera: sin terminar»
  const nom = s => { const t = (s.desc_sub || "").trim(); return t ? t.charAt(0) + t.slice(1).toLowerCase() : `Parte ${s.num_sub || ""}`.trim(); };
  return subs.map(s => { const n = nom(s); if (!de(s).length) return s.terminado ? null : `${n}: sin terminar`; const m = sin(s); return m.length ? `${n}: ${m.join(", ").toLowerCase()}` : null; }).filter(Boolean);
}
// Orden visual del despiece (columna «orden»); sin orden, por número de elemento y al final
export const ordenEl = (a, b) => (a.orden ?? 1e6 + (a.num_item || 0)) - (b.orden ?? 1e6 + (b.num_item || 0));
// Medidas en orden alto × ancho × fondo (el fondo se guarda en la columna «largo»)
// Unidades de un subelemento: «4 por conjunto × 6 = 24 uds» (el total va destacado para el taller)
export const nConj = x => Math.max(1, +x.cantidad || 1);
export const totSub = (s, x) => (+s.cantidad || 1) * nConj(x);
export const cantSub = (s, x) => { const u = +s.cantidad || 1, n = nConj(x);
  return n > 1 ? `<span class="sbq"><small>${u} por conjunto × ${n}</small><b>${u * n} uds</b></span>` : `<span class="sbq"><b>${u} ud${u > 1 ? "s" : ""}</b></span>`; };
export const conjPill = (x, conSubs) => nConj(x) > 1 ? `<span class="cjp">${nConj(x)} ${conSubs ? "CONJUNTOS" : "UDS"}</span>` : `<span class="cjp uno">1 ${conSubs ? "CONJUNTO" : "UD"}</span>`;
export const medidasTxt = x => (x.alto || x.ancho || x.largo) ? `${x.alto || "–"} × ${x.ancho || "–"} × ${x.largo || "–"} mm` : "";

export function urlEtiquetas(p, els) {
  const e = els.map(x => [x.referencia, (x.elemento || "").replace(/[~|]/g, " "), x.cantidad || 1].join("~")).join("|");
  return `${ETIQ}?p=${encodeURIComponent(p.codigo)}&n=${encodeURIComponent(p.nombre || "")}&e=${encodeURIComponent(e)}`;
}

async function leer(sb, pid) {
  const [e, s, z] = await Promise.all([
    sb.from("elementos").select("*").eq("proyecto_id", pid).order("num_item"),
    sb.from("subelementos").select("*").eq("proyecto_id", pid).order("num_sub"),
    sb.from("piezas").select("id,elemento_id,num_pieza,fabricada,cargada,operario_fab").eq("proyecto_id", pid),
  ]);
  for (const r of [e, s, z]) if (r.error) throw r.error;
  // Las cargas adicionales (A01…) las genera el Front desde la pestaña Carga: no forman parte del despiece
  e.data = e.data.filter(x => !x.adicional);
  return { els: e.data.sort(ordenEl), subs: s.data, pz: z.data };
}

// ---------- lista ----------
export async function vDespiece(ctx, p, cont, reordenar = false) {
  const { sb, esc, toast, puede } = ctx;
  const edita = ctx.can("despiece");
  cont.innerHTML = `<div class="loading">Cargando despiece…</div>`;
  let d; try { d = await leer(sb, p.id); } catch (e) { cont.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  const totalQR = d.els.reduce((a, x) => a + (x.cantidad || 1), 0);
  cont.innerHTML = `
  ${edita ? `<div class="acts2">
    <button class="btn lime" id="dnew">+ Nuevo elemento</button>
    <label class="btn ghost" for="fxl">Importar listado Excel</label><input type="file" id="fxl" accept=".xlsx,.xls" hidden>
  </div>` : ""}
  ${edita && d.els.length > 1 ? `<div class="row" style="justify-content:flex-end;margin:8px 0 0"><button class="btn sm ghost" id="dreord">↕ Reordenar elementos</button></div>` : ""}
  ${d.els.length ? `<a class="btn ghost wide" target="_blank" rel="noopener" href="${urlEtiquetas(p, d.els)}">Imprimir etiquetas QR del proyecto (${totalQR})</a>` : ""}
  <div style="height:10px"></div>
  ${d.els.map(x => { const ss = d.subs.filter(s => s.elemento_id === x.id); const fs = (x.fases || "").split("|").filter(Boolean); return `
    <div class="card el desp" data-href="#/p/${p.id}/desp/${x.id}">
      <div class="pj-top"><div><span class="num">${pad(x.num_item ?? 0)}</span> <b>${esc(x.elemento)}</b> ${conjPill(x, ss.length > 0)}</div>
      <span class="row" style="gap:6px">${x.es_extra ? `<span class="pill warn">Extra</span>` : ""}<span class="pill ${origenTxt(x.origen) === "Almacén" ? "info" : ""}">${esc(origenTxt(x.origen))}</span>${edita ? `<button class="link cp" data-copia="${x.id}" title="Crear un elemento nuevo copiando este">⧉ Copiar</button>` : ""}</span></div>
      <div class="pj-meta">${medidasTxt(x) ? `<span>📐 ${medidasTxt(x)}</span>` : ""}${!ss.length && fs.length ? `<span>${esc(fs.join(" · "))}</span>` : ""}${x.acabado ? `<span>${esc(x.acabado)}</span>` : ""}${x.ral ? `<span>${ralChips(x.ral, esc)}</span>` : ""}</div>
      ${x.observaciones ? `<div class="code obs">${esc(x.observaciones)}</div>` : ""}
      ${ss.length ? `<div class="subl">${nConj(x) > 1 ? `<div class="sbh"><span></span><span></span><span>POR CONJUNTO</span><span>TOTAL A FABRICAR</span></div>` : ""}${ss.map(s => `<div class="sbr"><span class="code">S${s.num_sub}</span><div class="sbn"><b>${esc(s.desc_sub || s.titulo)}</b><div class="code">${[origenTxt(s.origen) === "Almacén" ? "Almacén" : "", s.acabado ? esc(s.acabado) : "", s.fases ? esc(s.fases.split("|").filter(Boolean).join(" · ")) : ""].filter(Boolean).join(" · ")} ${ralChips(s.ral, esc)}</div></div>${cantSub(s, x)}</div>`).join("")}
        ${nConj(x) > 1 ? `<div class="sbt">Total de los ${nConj(x)} conjuntos: <b>${ss.reduce((a, s) => a + totSub(s, x), 0)} uds</b></div>` : ""}</div>` : ""}
    </div>`; }).join("") || `<div class="empty">Este proyecto aún no tiene despiece. Crea los elementos o importa el listado Excel de oficina técnica.</div>`}`;
  cont.querySelectorAll(".card.desp").forEach(c => c.onclick = () => location.hash = c.dataset.href);
  cont.querySelectorAll("[data-copia]").forEach(b => b.onclick = e => { e.stopPropagation(); location.hash = `#/p/${p.id}/desp/copia-${b.dataset.copia}`; });
  const br = document.getElementById("dreord"); if (br) br.onclick = () => modoOrden(ctx, p, cont, d);
  const nb = document.getElementById("dnew"); if (nb) nb.onclick = () => location.hash = `#/p/${p.id}/desp/nuevo`;
  const fx = document.getElementById("fxl"); if (fx) fx.onchange = () => importar(ctx, p, fx.files[0], d).then(() => vDespiece(ctx, p, cont));
}

// ---------- reordenar (arrastrar o flechas); no cambia referencias ni QR ----------
function modoOrden(ctx, p, cont, d) {
  const { sb, esc, toast } = ctx;
  const lista = d.els.slice();
  let arrastra = null;
  const pinta = () => {
    cont.innerHTML = `<div class="card ordhead"><div><b>Reordenar elementos</b><div class="code">Arrastra cada fila (⠿) o usa las flechas. Solo cambia el orden en pantalla: las referencias y las etiquetas QR no cambian.</div></div>
      <div class="row" style="gap:8px"><button class="btn sm ghost" id="ocan">Cancelar</button><button class="btn sm lime" id="ook">Guardar orden</button></div></div>
      <div id="olist">${lista.map((x, i) => `<div class="ro" draggable="true" data-i="${i}"><span class="hdl" title="Arrastrar">⠿</span><span class="num">${pad(x.num_item ?? 0)}</span><b>${esc(x.elemento)}</b><span class="code">×${x.cantidad || 1}</span>
        <span class="ro-b"><button type="button" data-up="${i}" ${i === 0 ? "disabled" : ""} title="Subir">▲</button><button type="button" data-dn="${i}" ${i === lista.length - 1 ? "disabled" : ""} title="Bajar">▼</button></span></div>`).join("")}</div>`;
    const mueve = (de, a) => { if (a < 0 || a >= lista.length || de === a) return; const [it] = lista.splice(de, 1); lista.splice(a, 0, it); pinta(); };
    cont.querySelectorAll("[data-up]").forEach(b => b.onclick = () => mueve(+b.dataset.up, +b.dataset.up - 1));
    cont.querySelectorAll("[data-dn]").forEach(b => b.onclick = () => mueve(+b.dataset.dn, +b.dataset.dn + 1));
    cont.querySelectorAll(".ro").forEach(r => {
      r.ondragstart = e => { arrastra = +r.dataset.i; r.classList.add("drag"); e.dataTransfer.effectAllowed = "move"; };
      r.ondragend = () => r.classList.remove("drag");
      r.ondragover = e => { e.preventDefault(); const b = r.getBoundingClientRect(); r.classList.toggle("sobre-arr", e.clientY < b.top + b.height / 2); r.classList.toggle("sobre-abj", e.clientY >= b.top + b.height / 2); };
      r.ondragleave = () => r.classList.remove("sobre-arr", "sobre-abj");
      r.ondrop = e => { e.preventDefault(); const i = +r.dataset.i, b = r.getBoundingClientRect(); let a = e.clientY < b.top + b.height / 2 ? i : i + 1; if (arrastra < a) a--; mueve(arrastra, a); };
    });
    document.getElementById("ocan").onclick = () => vDespiece(ctx, p, cont);
    document.getElementById("ook").onclick = async () => {
      const bt = document.getElementById("ook"); bt.disabled = true; bt.textContent = "Guardando…";
      const cambios = lista.map((x, i) => ({ x, o: i + 1 })).filter(({ x, o }) => x.orden !== o);
      for (let k = 0; k < cambios.length; k += 10) {
        const res = await Promise.all(cambios.slice(k, k + 10).map(({ x, o }) => sb.from("elementos").update({ orden: o }).eq("id", x.id)));
        const err = res.find(r => r.error); if (err) { toast("No se pudo guardar el orden: " + err.error.message); bt.disabled = false; bt.textContent = "Guardar orden"; return; }
      }
      toast("Orden guardado"); ctx.S.dirty = true; vDespiece(ctx, p, cont);
    };
  };
  pinta();
}

// ---------- formulario de elemento ----------
export async function vElementoForm(ctx, p, eid) {
  const { $app, sb, esc, toast, puede } = ctx;
  if (!ctx.can("despiece")) { $app.innerHTML = `<div class="empty">Solo oficina técnica edita el despiece.</div>`; return; }
  $app.innerHTML = `<div class="loading">Cargando…</div>`;
  const d = await leer(sb, p.id);
  // «copia-ID»: elemento nuevo con los datos de otro, para editar solo lo que cambia
  const copiaDe = String(eid).startsWith("copia-") ? d.els.find(e => e.id === +String(eid).slice(6)) : null;
  const nuevo = eid === "nuevo" || !!copiaDe;
  const LIMPIA = ["id", "inv_reserva", "num_item", "referencia", "estado_doc", "estado_fab", "estado_carga", "fecha_doc", "por_doc", "operario_fab", "fases_hechas", "hist_fases", "incidencia", "camion", "orden_carga", "ubicacion_nave", "orden", "revision_fecha", "created_at", "updated_at"];
  const sinCampos = (o, ks) => { const c = { ...o }; ks.forEach(k => delete c[k]); return c; };
  const x = copiaDe ? sinCampos(copiaDe, LIMPIA) : eid === "nuevo" ? { cantidad: 1, origen: "Fabricación", fases: "|Corte|Carpintería|" } : d.els.find(e => e.id === +eid);
  if (!x) { $app.innerHTML = `<div class="empty">Elemento no encontrado.</div>`; return; }
  if (x.origen === "Inventario") x.origen = "Almacén";
  const revOrig = copiaDe || eid === "nuevo" ? null : (x.revision || null);
  let subs = (copiaDe ? d.subs.filter(s => s.elemento_id === copiaDe.id).map(s => sinCampos(s, ["id", "elemento_id", "titulo", "terminado", "fases_hechas"])) : nuevo ? [] : d.subs.filter(s => s.elemento_id === x.id).map(s => ({ ...s })));
  subs.forEach(s => { if (s.origen === "Inventario") s.origen = "Almacén"; });
  let conSub = copiaDe ? subs.length > 0 : nuevo ? false : (x.tiene_sub || subs.length > 0);
  // Inventario (elementos de almacén): modelos y disponibilidad en las fechas del proyecto
  let INV = null, invMod = null;
  try { invMod = await import("./inventario.js" + V); INV = await invMod.invDatos(sb); } catch { INV = null; }
  const pd1 = invMod && invMod.invIni(p), pd2 = invMod && invMod.invFin(p);
  const modelos = INV ? INV.mods.filter(m => m.activo !== false) : [];
  const libresDe = id => INV && id && pd1 ? invMod.invLibres(ctx.S, INV, +id, pd1, pd2 || pd1, p.id) : null;
  const selInv = (attr, val) => `<label>Elemento del inventario <small>(opcional mientras se actualiza el inventario)</small><select ${attr}><option value="">Sin elegir</option>${modelos.map(m => { const l = libresDe(m.id); return `<option value="${m.id}" ${+val === m.id ? "selected" : ""}>${esc(m.nombre)}${l ? ` · ${l.libres} libres de ${l.total}` : ""}</option>`; }).join("")}</select></label>`;
  const avisoInv = (id, n) => { if (!id) return ""; const l = libresDe(id); if (!l) return `<div class="hint">El proyecto no tiene fechas: se reservará cuando las tenga.</div>`; return `<div class="${l.libres < n ? "invko" : "invok"}">${l.libres < n ? `⚠ Solo hay ${l.libres} libres en las fechas del proyecto y necesitas ${n}` : `✓ ${l.libres} libres en las fechas del proyecto (necesitas ${n})`}</div>`; };
  const v = k => esc(x[k] ?? "");
  const chkF = (pref, val) => FASES.map(f => `<label class="ck"><input type="checkbox" data-f="${pref}" value="${f}" ${tiene(val, f) ? "checked" : ""}> ${f}</label>`).join("");

  const pinta = () => {
    $app.innerHTML = `<a class="back" href="#/p/${p.id}/despiece">‹ Despiece</a>
    <h1>${copiaDe ? "Copia de " + pad(copiaDe.num_item) + " · " + esc(copiaDe.elemento) : nuevo ? "Nuevo elemento" : pad(x.num_item) + " · " + esc(x.elemento)}</h1>
    ${copiaDe ? `<p class="hint">Se crea un elemento nuevo con los mismos datos. Cambia lo que sea distinto y pulsa «Crear elemento».</p>` : ""}
    <form id="fe" class="card frm" autocomplete="off">
      <div class="two"><label>Nombre *<input id="e_nom" value="${v("elemento")}" required></label>
      <label>Unidades *<input id="e_cant" type="number" min="1" value="${x.cantidad || 1}" required></label></div>
      <label>Origen<select id="e_ori">${[...ORIGENES, "Mixto"].map(o => `<option value="${o}" ${o === (x.origen || "Fabricación") ? "selected" : ""}>${ORI_TXT[o]}</option>`).join("")}</select></label>
      ${x.origen === "Mixto" ? `<p class="hint">Mixto: combina subelementos de almacén (sin fabricación) y de fabricación. Elige el origen de cada subelemento abajo.</p>` : ""}${!conSub && esAlm(x.origen) ? `${selInv('id="e_inv"', x.inv_modelo_id)}<div data-av="e">${avisoInv(x.inv_modelo_id, x.cantidad || 1)}</div><p class="hint">De almacén: no pasa por fabricación. Al guardar se reserva en Inventario para las fechas del proyecto.</p>` : ""}
      <div class="code" style="margin-top:6px">Medidas en mm <small>(opcional)</small></div>
      <div class="three med"><label>Alto<input id="e_h" type="number" value="${v("alto")}"></label><label>Ancho<input id="e_a" type="number" value="${v("ancho")}"></label><label>Fondo<input id="e_l" type="number" value="${v("largo")}"></label></div>
      <label>Observaciones<textarea id="e_obs" rows="2">${v("observaciones")}</textarea></label>
      <div class="two"><label>Plano <small>(enlace al PDF o DXF en SharePoint / Dropbox)</small><input id="e_plano" type="url" value="${v("plano_url")}" placeholder="https://…"></label>
      <label>Revisión del plano<input id="e_rev" value="${v("revision")}" placeholder="A, B, C…" maxlength="10"></label></div>
      <div class="pj-top"><b>¿Extra (pedido de última hora)?</b><label class="tg"><input type="checkbox" id="e_extra" ${x.es_extra ? "checked" : ""}><span></span><b>${x.es_extra ? "Sí" : "No"}</b></label></div>
      <div class="pj-top" style="margin-top:10px"><b>¿Tiene subelementos?</b><label class="tg"><input type="checkbox" id="e_sub" ${conSub ? "checked" : ""}><span></span><b>${conSub ? "Sí" : "No"}</b></label></div>
      ${conSub ? `<div id="subs">${subs.map((s, i) => `
        <div class="subf" data-i="${i}">
          <div class="pj-top"><b>Subelemento ${i + 1}</b><button type="button" class="link" data-del="${i}">Quitar</button></div>
          <div class="two"><label>Nombre<input data-s="desc_sub" value="${esc(s.desc_sub || "")}"></label><label>Uds por conjunto <small>se multiplica por el nº de conjuntos</small><input data-s="cantidad" type="number" min="1" value="${s.cantidad || 1}"></label></div>
          <div class="two"><label>Origen<select data-s="origen" data-ori="${i}">${ORIGENES.map(o => `<option value="${o}" ${o === (s.origen || "Fabricación") ? "selected" : ""}>${ORI_TXT[o]}</option>`).join("")}</select></label>${esAlm(s.origen) ? selInv(`data-s="inv_modelo_id" data-inv="${i}"`, s.inv_modelo_id) : `<label>Acabado<input data-s="acabado" value="${esc(s.acabado || "")}"></label>`}</div>
          ${esAlm(s.origen) ? `<div data-av="${i}">${avisoInv(s.inv_modelo_id, (+s.cantidad || 1) * (x.cantidad || 1))}</div><p class="hint">De almacén: sin fases de fabricación. Uds por conjunto = por cada unidad del elemento.</p>` : `<label>Color RAL <small>(uno o varios)</small><div class="ralbox" data-sral="${i}"></div></label>
          <div class="fasesck">${chkF("s" + i, s.fases)}</div>`}
        </div>`).join("")}</div>
        <button type="button" class="btn ghost wide" id="addsub">+ Añadir subelemento</button>`
      : esAlm(x.origen) ? "" : `<div class="two"><label>Acabado<input id="e_acab" value="${v("acabado")}"></label><label>Color RAL <small>(uno o varios)</small><div class="ralbox" id="e_ral"></div></label></div><div class="code">Fases de fabricación</div><div class="fasesck">${chkF("e", x.fases)}</div>`}
      <div class="acts" style="margin-top:14px"><button class="btn lime" type="submit" id="esave">${nuevo ? "Crear elemento" : "Guardar"}</button>
      ${nuevo ? "" : `<button class="btn ghost" type="button" id="ecopia" title="Crear un elemento nuevo con estos mismos datos">⧉ Copiar elemento</button><button class="btn red" type="button" id="edel">Eliminar</button>`}</div>
      ${nuevo ? "" : `<a class="btn ghost wide" target="_blank" rel="noopener" href="${urlEtiquetas(p, [x])}" style="margin-top:10px">Imprimir ${x.cantidad || 1} etiqueta${(x.cantidad || 1) > 1 ? "s" : ""} QR</a>`}
    </form>`;
    const $ = id => document.getElementById(id);
    if ($("e_ral")) cajaRal($("e_ral"), x.ral, t => x.ral = t);
    document.querySelectorAll("[data-sral]").forEach(b => { const s = subs[+b.dataset.sral]; cajaRal(b, s.ral, t => s.ral = t); });
    const leeSubs = () => document.querySelectorAll(".subf").forEach(el => { const s = subs[+el.dataset.i]; el.querySelectorAll("[data-s]").forEach(i => s[i.dataset.s] = i.value); if (esAlm(s.origen)) s.fases = null; else if (el.querySelector("input[data-f]")) s.fases = fasesTxt([...el.querySelectorAll("input[data-f]:checked")].map(c => c.value)); });
    const guardaCampos = () => { x.elemento = $("e_nom").value; x.cantidad = +$("e_cant").value || 1; x.origen = $("e_ori").value; x.largo = $("e_l").value; x.ancho = $("e_a").value; x.alto = $("e_h").value; x.observaciones = $("e_obs").value; x.plano_url = $("e_plano").value; x.revision = $("e_rev").value; x.es_extra = $("e_extra").checked; if ($("e_inv")) x.inv_modelo_id = $("e_inv").value ? +$("e_inv").value : null; if ($("e_acab")) { x.acabado = $("e_acab").value; x.fases = fasesTxt([...document.querySelectorAll("input[data-f=e]:checked")].map(c => c.value)); } if (conSub) { leeSubs(); x.origen = origenDe(subs) || x.origen; } };
    $("e_sub").onchange = () => { guardaCampos(); conSub = $("e_sub").checked; if (conSub && !subs.length) subs.push({ cantidad: 1, origen: esAlm(x.origen) ? "Almacén" : "Fabricación", fases: esAlm(x.origen) ? null : "|Corte|Carpintería|", inv_modelo_id: esAlm(x.origen) ? x.inv_modelo_id : null }); if (!conSub && x.origen === "Mixto") x.origen = "Fabricación"; pinta(); };
    // Cambiar origen o elegir del inventario repinta (muestra/oculta fases y la disponibilidad); el nombre se propone del inventario
    const nomInv = id => (modelos.find(m => m.id === +id) || {}).nombre || "";
    $("e_ori").onchange = () => {
      const o = $("e_ori").value; guardaCampos(); x.origen = o;
      // Mixto: abre subelementos con uno de almacén y otro ad hoc; con subelementos, el origen elegido se aplica a todos
      if (o === "Mixto") { conSub = true; if (!subs.some(s => esAlm(s.origen))) subs.push({ cantidad: 1, origen: "Almacén" }); if (!subs.some(s => !esAlm(s.origen))) subs.push({ cantidad: 1, origen: "Fabricación", fases: "|Corte|Carpintería|" }); }
      else if (conSub) subs.forEach(s => { s.origen = o; if (!esAlm(o) && !s.fases) s.fases = "|Corte|Carpintería|"; });
      if (!esAlm(x.origen) && !x.fases) x.fases = "|Corte|Carpintería|"; pinta(); };
    if ($("e_inv")) $("e_inv").onchange = () => { guardaCampos(); if (!x.elemento) x.elemento = nomInv(x.inv_modelo_id); pinta(); };
    document.querySelectorAll("[data-ori]").forEach(sl => sl.onchange = () => { guardaCampos(); const s = subs[+sl.dataset.ori]; if (!esAlm(s.origen) && !s.fases) s.fases = "|Corte|Carpintería|"; pinta(); });
    // Cambiar cantidades repinta la disponibilidad del almacén
    const hayAlm = () => (!conSub && esAlm(x.origen)) || (conSub && subs.some(s => esAlm(s.origen)));
    const refrescaAv = () => { if (!hayAlm()) return; guardaCampos(); const e = document.querySelector('[data-av="e"]'); if (e) e.innerHTML = avisoInv(x.inv_modelo_id, x.cantidad || 1); subs.forEach((s, i) => { const b = document.querySelector(`[data-av="${i}"]`); if (b) b.innerHTML = avisoInv(s.inv_modelo_id, (+s.cantidad || 1) * (x.cantidad || 1)); }); };
    $("e_cant").addEventListener("input", refrescaAv);
    document.querySelectorAll(".subf [data-s=cantidad]").forEach(i => i.addEventListener("input", refrescaAv));
    document.querySelectorAll("[data-inv]").forEach(sl => sl.onchange = () => { guardaCampos(); const s = subs[+sl.dataset.inv]; if (!s.desc_sub) s.desc_sub = nomInv(s.inv_modelo_id); pinta(); });
    $("e_extra").onchange = () => $("e_extra").nextElementSibling.nextElementSibling.textContent = $("e_extra").checked ? "Sí" : "No";
    const as = $("addsub"); if (as) as.onclick = () => { guardaCampos(); subs.push({ cantidad: 1, origen: "Fabricación", fases: "|Corte|Carpintería|" }); pinta(); };
    document.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { guardaCampos(); subs.splice(+b.dataset.del, 1); pinta(); });
    $("fe").onsubmit = async ev => { ev.preventDefault(); guardaCampos(); $("esave").disabled = true; const ok = await guardar(ctx, p, d, x, conSub ? subs : [], nuevo, revOrig); $("esave").disabled = false; if (ok) location.hash = `#/p/${p.id}/despiece`; };
    const ec = $("ecopia"); if (ec) ec.onclick = () => location.hash = `#/p/${p.id}/desp/copia-${x.id}`;
    const de = $("edel"); if (de) de.onclick = async () => {
      if (d.pz.some(z => z.elemento_id === x.id && (z.fabricada || z.cargada)) && !confirm("Este elemento tiene unidades fabricadas o cargadas. ¿Eliminarlo igualmente?")) return;
      if (!confirm(`¿Eliminar ${pad(x.num_item)} · ${x.elemento}, sus subelementos y sus QR?`)) return;
      const { error } = await sb.from("elementos").delete().eq("id", x.id);
      if (error) return toast("No se pudo eliminar: " + error.message);
      toast("Elemento eliminado"); ctx.S.dirty = true; location.hash = `#/p/${p.id}/despiece`;
    };
  };
  pinta();
}

async function guardar(ctx, p, d, x, subs, nuevo, revOrig = null) {
  const { sb, toast, S } = ctx;
  if (!MAY(x.elemento)) return toast("Falta el nombre");
  if (subs.length) x.origen = origenDe(subs);
  else if (x.origen === "Mixto") return toast("Un elemento mixto necesita subelementos de almacén y de fabricación");
  const almEl = esAlm(x.origen) && !subs.length;
  const usados = new Set(d.els.filter(e => e.id !== x.id).map(e => e.num_item));
  let n = x.num_item; if (!n) { n = 1; while (usados.has(n)) n++; }
  const ref = `${p.codigo}-${pad(n)}`;
  const fasesEl = subs.length || almEl ? null : x.fases;
  const row = {
    proyecto_id: p.id, num_item: n, referencia: ref, elemento: MAY(x.elemento), cantidad: x.cantidad, origen: x.origen,
    taller: x.taller || null, zona: MAY(x.zona) || null, material: MAY(x.material) || null, acabado: subs.length ? null : (MAY(x.acabado) || null), ral: subs.length ? null : (x.ral || null),
    largo: num(x.largo), ancho: num(x.ancho), alto: num(x.alto), observaciones: MAY(x.observaciones) || null,
    plano_url: (x.plano_url || "").trim() || null, revision: MAY(x.revision) || null,
    es_extra: !!x.es_extra, tiene_sub: subs.length > 0, fases: fasesEl, pasa_pintura: tiene(fasesEl, "Pintura") || subs.some(s => tiene(s.fases, "Pintura")),
    num_etiquetas: x.cantidad, updated_at: new Date().toISOString(), inv_modelo_id: almEl && +x.inv_modelo_id ? +x.inv_modelo_id : null,
  };
  // Revisión del plano cambiada respecto a la que tenía al abrir el formulario → se guarda la fecha (activa el aviso al taller)
  if (row.revision && row.revision !== (revOrig ? MAY(revOrig) : null)) row.revision_fecha = new Date().toISOString();
  if (nuevo) Object.assign(row, { estado_doc: "Pendiente", estado_fab: "Pendiente", estado_carga: "Pendiente", fecha_pedido_extra: x.es_extra ? new Date().toLocaleDateString("sv-SE") : null });
  // De almacén (sin subelementos): no necesita documentación ni fabricación → queda listo para cargar
  if (almEl && (nuevo || x.estado_doc !== "Hecho")) Object.assign(row, { estado_doc: "Hecho", fecha_doc: new Date().toISOString(), por_doc: "Almacén" });
  const r = nuevo ? await sb.from("elementos").insert(row).select().single() : await sb.from("elementos").update(row).eq("id", x.id).select().single();
  if (r.error) return toast("No se pudo guardar: " + r.error.message);
  const el = r.data;
  // subelementos: borra los quitados, actualiza y crea
  const prev = d.subs.filter(s => s.elemento_id === el.id);
  const quitar = prev.filter(s => !subs.some(k => k.id === s.id)).map(s => s.id);
  if (quitar.length) await sb.from("subelementos").delete().in("id", quitar);
  for (let i = 0; i < subs.length; i++) {
    const s = subs[i];
    const sr = { elemento_id: el.id, proyecto_id: p.id, num_sub: i + 1, total_sub: subs.length, titulo: `${ref}-S${i + 1}`, desc_sub: MAY(s.desc_sub) || `SUBELEMENTO ${i + 1}`, cantidad: +s.cantidad || 1, origen: s.origen || "Fabricación", acabado: esAlm(s.origen) ? null : MAY(s.acabado) || null, ral: esAlm(s.origen) ? null : s.ral || null, fases: esAlm(s.origen) ? null : s.fases || null, pasa_pintura: !esAlm(s.origen) && tiene(s.fases, "Pintura"), inv_modelo_id: esAlm(s.origen) && +s.inv_modelo_id ? +s.inv_modelo_id : null, ...(esAlm(s.origen) ? { terminado: true, fecha_term: s.terminado ? s.fecha_term : new Date().toISOString(), operario_term: s.terminado ? s.operario_term : "Almacén" } : {}) };
    const q = s.id ? await sb.from("subelementos").update(sr).eq("id", s.id) : await sb.from("subelementos").insert(sr);
    if (q.error) return toast("Error en subelemento " + (i + 1) + ": " + q.error.message);
  }
  // unidades con QR (P1…Pn)
  const pz = d.pz.filter(z => z.elemento_id === el.id);
  // Al bajar la cantidad se borran las unidades sobrantes. Se conservan solo las ya cargadas o fabricadas en taller
  // (las de Almacén se marcan «fabricadas» solas al crearlas y no cuentan como trabajo hecho).
  const sobran = pz.filter(z => z.num_pieza > el.cantidad);
  const conserva = sobran.filter(z => z.cargada || (z.fabricada && z.operario_fab !== "Almacén"));
  const borra = sobran.filter(z => !conserva.includes(z));
  if (borra.length) await sb.from("piezas").delete().in("id", borra.map(z => z.id));
  if (conserva.length) toast(`${conserva.length} unidad${conserva.length > 1 ? "es" : ""} por encima de la nueva cantidad ya fabricada${conserva.length > 1 ? "s" : ""} o cargada${conserva.length > 1 ? "s" : ""}: no se ha${conserva.length > 1 ? "n" : ""} borrado. Revísalo en Elementos.`);
  const nuevas = [];
  for (let i = 1; i <= el.cantidad; i++) if (!pz.some(z => z.num_pieza === i)) nuevas.push({ elemento_id: el.id, proyecto_id: p.id, num_pieza: i, total_piezas: el.cantidad, referencia: `${ref}-P${i}`, desc_pieza: el.elemento, taller: el.taller === "Cerrajería" ? "Calderería" : "Carpintería", pasa_pintura: el.pasa_pintura });
  if (almEl) nuevas.forEach(z => Object.assign(z, { fabricada: true, fecha_fab: new Date().toISOString(), operario_fab: "Almacén" }));
  if (nuevas.length) { const q = await sb.from("piezas").insert(nuevas); if (q.error) return toast("Error creando QR: " + q.error.message); }
  if (almEl) await sb.from("piezas").update({ fabricada: true, fecha_fab: new Date().toISOString(), operario_fab: "Almacén" }).eq("elemento_id", el.id).eq("fabricada", false);
  // Reserva en Inventario de lo que sale del almacén (se rehace en cada guardado; al borrar el elemento se borra sola)
  const reservaAviso = await reservaAlmacen(ctx, p, el, almEl ? [{ inv_modelo_id: +x.inv_modelo_id, n: el.cantidad }] : subs.filter(s => esAlm(s.origen)).map(s => ({ inv_modelo_id: +s.inv_modelo_id, n: (+s.cantidad || 1) * el.cantidad })));
  await sb.from("piezas").update({ total_piezas: el.cantidad, desc_pieza: el.elemento }).eq("elemento_id", el.id);
  // recalcula fabricación según unidades
  const { data: todas } = await sb.from("piezas").select("fabricada").eq("elemento_id", el.id);
  const hechas = todas.filter(z => z.fabricada).length;
  const est = hechas && hechas >= el.cantidad ? "Hecho" : hechas ? "En curso" : (el.estado_fab === "Hecho" ? "En curso" : el.estado_fab);
  if (est !== el.estado_fab) await sb.from("elementos").update({ estado_fab: est }).eq("id", el.id);
  S.dirty = true;
  toast((nuevo ? `Elemento ${pad(n)} creado` : "Elemento guardado") + (reservaAviso ? " · " + reservaAviso : ""));
  return true;
}

async function reservaAlmacen(ctx, p, el, lineas) {
  const { sb, S } = ctx;
  const q = await sb.from("inv_reservas").delete().eq("elemento_id", el.id);
  if (q.error) return "no se pudo actualizar la reserva de inventario";
  const porModelo = new Map(); lineas.filter(l => l.inv_modelo_id).forEach(l => porModelo.set(l.inv_modelo_id, (porModelo.get(l.inv_modelo_id) || 0) + l.n));
  if (!porModelo.size) return "";
  let inv; try { inv = await import("./inventario.js" + V); } catch { return "no se pudo reservar en inventario"; }
  const d1 = inv.invIni(p), d2 = inv.invFin(p) || d1;
  if (!d1) return "sin fechas en el proyecto: no se ha reservado en inventario";
  const D = await inv.invDatos(sb), faltas = [];
  for (const [id, n] of porModelo) { const l = inv.invLibres(S, D, id, d1, d2, p.id); if (l.libres < n) faltas.push(`${(D.mods.find(m => m.id === id) || {}).nombre || "elemento"}: ${l.libres} libres de ${n}`); }
  const r = await sb.from("inv_reservas").insert([...porModelo].map(([id, n]) => ({ modelo_id: id, proyecto_id: p.id, elemento_id: el.id, cantidad: n, desde: d1, hasta: d2, nota: `Despiece ${el.referencia} · ${el.elemento}`, usuario: (S.perfil && S.perfil.nombre) || "Despiece" })));
  if (r.error) return "no se pudo reservar en inventario: " + r.error.message;
  return faltas.length ? `⚠ reservado en inventario, pero falta material (${faltas.join("; ")})` : "reservado en inventario";
}

// ---------- importar listado Excel (plantilla "Listado de elementos") ----------
function cargaXLSX() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
}
async function importar(ctx, p, file, d) {
  const { sb, toast } = ctx;
  if (!file) return;
  try { await cargaXLSX(); } catch { return toast("No se pudo cargar el lector de Excel"); }
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: "array" });
  const ws = wb.Sheets["Listado"] || wb.Sheets[wb.SheetNames[0]];
  const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
  const cod = MAY(rows[2] && rows[2][2]);
  if (cod && cod !== p.codigo && !confirm(`El Excel es del proyecto ${cod} y estás en ${p.codigo}. ¿Importar aquí igualmente?`)) return;
  const TAL = { CARPINTERIA: "Carpintería", "CARPINTERÍA": "Carpintería", CERRAJERIA: "Cerrajería", "CERRAJERÍA": "Cerrajería", PINTURA: "Pintura", CNC: "CNC", MIXTO: "Mixto" };
  const errs = [], items = [];
  for (let r = 7; r < rows.length; r++) {
    const v = rows[r] || []; const nombre = MAY(v[1]); if (!nombre) continue;
    const ref = num(v[0]) ? Math.round(num(v[0])) : null, uds = num(v[3]), taller = TAL[MAY(v[6])] || null, pinta = ["SÍ", "SI", "S", "X", "1"].includes(MAY(v[7]));
    if (!uds || uds < 1) { errs.push(`Fila ${r + 1} (${nombre}): faltan las unidades`); continue; }
    items.push({ ref, nombre, zona: MAY(v[2]), uds: Math.round(uds), taller, pinta, acabado: MAY(v[8]), material: MAY(v[9]), largo: num(v[10]), ancho: num(v[11]), alto: num(v[12]), obs: MAY(v[13]) });
  }
  if (errs.length) return alert("No se ha importado nada. Corrige el Excel:\n\n" + errs.join("\n"));
  if (!items.length) return toast("No hay elementos en la hoja «Listado»");
  if (!confirm(`Se van a importar ${items.length} elementos en ${p.codigo}. Los que ya existan con el mismo número se actualizan. ¿Continuar?`)) return;
  let creados = 0, act = 0;
  const usados = new Set(d.els.map(e => e.num_item));
  for (const it of items) {
    let n = it.ref; if (!n) { n = 1; while (usados.has(n)) n++; } usados.add(n);
    const ex = d.els.find(e => e.num_item === n);
    const fases = ["Corte", it.taller === "Cerrajería" ? "Cerrajería" : "Carpintería"].concat(it.pinta ? ["Pintura"] : []);
    const x = { ...(ex || {}), num_item: n, elemento: it.nombre, cantidad: it.uds, zona: it.zona, material: it.material, acabado: it.acabado, largo: it.largo, ancho: it.ancho, alto: it.alto, observaciones: it.obs, taller: it.taller, origen: (ex && ex.origen) || "Fabricación", fases: (ex && ex.fases) || fasesTxt(fases) };
    await guardar({ ...ctx, toast: () => { } }, p, d, x, ex ? d.subs.filter(s => s.elemento_id === ex.id) : [], !ex, ex ? ex.revision : null);
    ex ? act++ : creados++;
    const dd = await leer(sb, p.id); d.els = dd.els; d.subs = dd.subs; d.pz = dd.pz;
  }
  toast(`Importado: ${creados} nuevos, ${act} actualizados`);
}
