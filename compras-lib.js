// Compras: funciones puras (sin DOM ni base de datos) para filtros, totales, validación y duplicados.
// Se usan en compras.js y en las pruebas automáticas (tests/compras.test.mjs).

export const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
// Normaliza para comparar: mayúsculas, sin tildes ni espacios sobrantes
export const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
// Referencia comparable: sin espacios, puntos, guiones ni barras (FRA 2.026_IN_26.003.899 = 2026IN26003899)
export const refClave = s => norm(s).replace(/^(FRA|FACTURA|FV|FAC)\b\.?\s*/, "").replace(/[^A-Z0-9]/g, "");

// Totales de una lista de facturas (respetan el signo de abonos)
export function totales(lista) {
  const t = { n: 0, base: 0, iva: 0, total: 0 };
  for (const f of lista) { t.n++; t.base += Number(f.base) || 0; t.iva += Number(f.iva) || 0; t.total += Number(f.total) || 0; }
  t.base = r2(t.base); t.iva = r2(t.iva); t.total = r2(t.total);
  return t;
}

// Filtro combinable. f = { q, desde, hasta, anio, mes, proyecto, sinProyecto, proveedor, familia, estado, min, max }
export function filtra(lista, f = {}, ctx = {}) {
  const q = norm(f.q || "");
  const provNom = ctx.provNom || (() => "");
  return lista.filter(x => {
    const fe = x.fecha || "";
    if (f.desde && (!fe || fe < f.desde)) return false;
    if (f.hasta && (!fe || fe > f.hasta)) return false;
    if (f.anio && fe.slice(0, 4) !== String(f.anio)) return false;
    if (f.mes && fe.slice(5, 7) !== String(f.mes).padStart(2, "0")) return false;
    if (f.sinProyecto && x.proyecto_id) return false;
    if (f.proyecto && String(x.proyecto_id) !== String(f.proyecto)) return false;
    if (f.proveedor && String(x.proveedor_id) !== String(f.proveedor)) return false;
    if (f.familia && String(x.familia_id) !== String(f.familia)) return false;
    if (f.estado && x.estado !== f.estado) return false;
    const tot = Number(x.total) || 0;
    if (f.min !== undefined && f.min !== "" && tot < Number(f.min)) return false;
    if (f.max !== undefined && f.max !== "" && tot > Number(f.max)) return false;
    if (q && ![x.referencia, x.descripcion, x.observaciones, provNom(x.proveedor_id), x.codigo_contable].some(v => norm(v).includes(q))) return false;
    return true;
  });
}

// Ordena por una columna (texto o número), estable
export function ordena(lista, col, asc = true, val = (x, c) => x[c]) {
  const s = asc ? 1 : -1;
  return lista.map((x, i) => [x, i]).sort((a, b) => {
    const va = val(a[0], col), vb = val(b[0], col);
    const na = va === null || va === undefined || va === "", nb = vb === null || vb === undefined || vb === "";
    if (na !== nb) return na ? 1 : -1; // vacíos siempre al final
    if (!na) { const c = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "es", { numeric: true }); if (c) return c * s; }
    return a[1] - b[1];
  }).map(x => x[0]);
}

// Validación del formulario: devuelve lista de errores (vacía = correcto)
export function valida(f) {
  const e = [];
  if (!String(f.referencia || "").trim()) e.push("La referencia de la factura es obligatoria.");
  if (!f.proveedor) e.push("Indica el proveedor.");
  if (f.fecha && !/^\d{4}-\d{2}-\d{2}$/.test(f.fecha)) e.push("La fecha no es válida.");
  if (f.fecha && isNaN(Date.parse(f.fecha + "T12:00:00Z"))) e.push("La fecha no es válida.");
  for (const [k, t] of [["base", "La base imponible"], ["iva", "El IVA"], ["total", "El total"], ["iva_pct", "El % de IVA"]]) if (f[k] !== null && f[k] !== undefined && f[k] !== "" && isNaN(Number(f[k]))) e.push(`${t} debe ser un número.`);
  const b = f.base, i = f.iva, t = f.total;
  if ([b, i, t].every(v => v !== null && v !== undefined && v !== "") && Math.abs(r2(Number(b) + Number(i)) - r2(t)) > 0.05) e.push(`Base + IVA (${(r2(Number(b) + Number(i))).toLocaleString("es-ES", { minimumFractionDigits: 2 })}) no coincide con el total.`);
  if (f.tipo === "Abono" && Number(t) > 0) e.push("Un abono debe tener importes en negativo.");
  return e;
}

// Clave de duplicado: proveedor + referencia + total (o la huella del archivo si no hay referencia)
export const claveDup = x => x.referencia ? `${x.proveedor_id ?? norm(x.proveedor)}|${refClave(x.referencia)}|${r2(x.total).toFixed(2)}` : x.hash ? `H|${x.hash}` : null;

// Agrupa candidatas de importación en facturas únicas.
// - Misma clave (proveedor+referencia+total) o misma huella → se fusionan (proyecto de la carpeta de proyecto; mes y familia de la carpeta mensual; todas las rutas).
// - Misma referencia y proveedor con distinto total → «posible duplicado» (no se fusionan).
export function agrupa(cands) {
  const grupos = new Map(), porHash = new Map();
  for (const c of cands) {
    const k = claveDup(c);
    let g = (c.hash && porHash.get(c.hash)) || (k && grupos.get(k));
    if (!g) { g = { ...c, archivos: [], dupDe: [] }; if (k) grupos.set(k, g); else grupos.set("U|" + grupos.size, g); }
    g.archivos.push({ ruta: c.ruta, carpeta_tipo: c.carpeta_tipo, carpeta: c.carpeta, hash: c.hash, tamano: c.tamano });
    if (c.hash) porHash.set(c.hash, g);
    if (c.carpeta_tipo === "Proyecto" && c.proyecto_id) g.proyecto_id = c.proyecto_id;
    if (c.carpeta_tipo === "Mes") { if (c.mes_contable) g.mes_contable = c.mes_contable; if (c.familia_id) g.familia_id = c.familia_id; }
    for (const f of ["fecha", "base", "iva", "iva_pct", "total", "descripcion", "nif"]) if ((g[f] === null || g[f] === undefined || g[f] === "") && c[f] !== null && c[f] !== undefined && c[f] !== "") g[f] = c[f];
  }
  const out = [...new Set(grupos.values())];
  // Posibles duplicados: mismo proveedor y referencia, distinto total
  const porRef = new Map();
  for (const g of out) { if (!g.referencia) continue; const k = `${g.proveedor_id ?? norm(g.proveedor)}|${refClave(g.referencia)}`; const l = porRef.get(k) || []; l.push(g); porRef.set(k, l); }
  for (const l of porRef.values()) if (l.length > 1) l.forEach(g => { g.estado = "Posible duplicado"; g.dupDe = l.filter(x => x !== g).map(x => r2(x.total)); });
  return out;
}

// Resumen por una dimensión (familia, proyecto, proveedor, mes): [{ k, n, total }] ordenado por total
export function resumen(lista, clave) {
  const m = new Map();
  for (const f of lista) { const k = clave(f) ?? "—"; const x = m.get(k) || { k, n: 0, total: 0 }; x.n++; x.total += Number(f.total) || 0; m.set(k, x); }
  return [...m.values()].map(x => ({ ...x, total: r2(x.total) })).sort((a, b) => b.total - a.total);
}

// Formato español
// Miles con punto siempre (también 1.234,56: Intl no agrupa números de 4 cifras en español)
export const miles = (n, d = 2) => { const v = Number(n) || 0; const [e, dec] = Math.abs(v).toFixed(d).split("."); return (v < 0 && Number(Math.abs(v).toFixed(d)) ? "-" : "") + e.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (d ? "," + dec : ""); };
export const eur = n => n === null || n === undefined || n === "" ? "" : miles(n) + " €";
export const fecha = s => s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : "";
// Lee un importe escrito en español ("1.234,56" o "1234.56") → número
export const leeNum = s => { if (s === null || s === undefined || s === "") return null; if (typeof s === "number") return s; let t = String(s).trim().replace(/\s|€/g, ""); if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", "."); const n = Number(t); return isNaN(n) ? null : n; };

// Líneas como filas filtrables: cada línea hereda de su factura fecha, proveedor, proyecto, estado y familia (si la línea no tiene la suya)
export function lineasPlanas(lineas, facturas) {
  const F = new Map(facturas.map(f => [f.id, f]));
  return lineas.filter(l => F.has(l.factura_id)).map(l => {
    const f = F.get(l.factura_id);
    return { id: l.id, factura_id: f.id, fecha: f.fecha, referencia: f.referencia, proveedor_id: f.proveedor_id, proyecto_id: f.proyecto_id, estado: f.estado,
      familia_id: l.familia_id || f.familia_id, descripcion: l.descripcion || "", unidad: l.unidad || "",
      unidades: l.unidades === null || l.unidades === undefined ? null : Number(l.unidades), precio: l.precio === null || l.precio === undefined ? null : Number(l.precio),
      total: l.importe === null || l.importe === undefined ? null : Number(l.importe) };
  });
}

// Resumen de unas líneas: importe, y si todas comparten unidad, unidades y precio medio (ponderado), mínimo y máximo
export function statsLineas(lista) {
  const s = { n: lista.length, importe: r2(lista.reduce((a, l) => a + (Number(l.total) || 0), 0)), unidad: null, unidades: null, pMedio: null, pMin: null, pMax: null };
  const uds = [...new Set(lista.map(l => norm(l.unidad)))];
  const conPrecio = lista.filter(l => l.precio !== null && l.precio !== undefined && l.unidades);
  if (lista.length && uds.length === 1 && conPrecio.length) {
    s.unidad = uds[0] || "UD";
    s.unidades = Math.round(conPrecio.reduce((a, l) => a + Number(l.unidades), 0) * 1000) / 1000;
    s.pMedio = s.unidades ? Math.round(conPrecio.reduce((a, l) => a + Number(l.precio) * Number(l.unidades), 0) / s.unidades * 10000) / 10000 : null;
    s.pMin = Math.min(...conPrecio.map(l => Number(l.precio))); s.pMax = Math.max(...conPrecio.map(l => Number(l.precio)));
  }
  return s;
}
