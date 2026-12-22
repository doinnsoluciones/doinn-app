// Lógica de «deshacer» e historial de la Cartera (sin pantalla, para poder probarla): node --test tests/cartera.test.mjs
export const COMERCIAL = ["venta", "coste_est"];
const ETQ = { evento_inicio: "Fecha del evento", evento_fin: "Fin del evento", nombre: "Nombre", cliente: "Cliente", front_nombre: "Front", estado_com: "Estado", venta: "Venta", coste_est: "Coste estimado" };
export const mismo = (a, b) => (a ?? null) === (b ?? null) || (a != null && b != null && String(a) === String(b));

// Separa los campos de cada tabla: { proyecto: {…}, comercial: {…} }
export function reparte(campos) {
  const r = { proyecto: {}, comercial: {} };
  for (const [k, v] of Object.entries(campos)) r[COMERCIAL.includes(k) ? "comercial" : "proyecto"][k] = v ?? null;
  return r;
}
// Valores actuales de los campos indicados
export const actuales = (campos, p, c) => Object.fromEntries(Object.keys(campos).map(k => [k, (COMERCIAL.includes(k) ? c && c[k] : p && p[k]) ?? null]));
export const iguales = (a, b) => Object.keys(a).every(k => mismo(a[k], b[k]));

// Líneas legibles de un cambio: [{ campo, etiqueta, antes, despues }]. El id del Front no se enseña (va con su nombre),
// y el fin del evento solo si no se movió igual que el inicio.
export function lineas(antes, despues) {
  const ks = [...new Set([...Object.keys(antes || {}), ...Object.keys(despues || {})])];
  return Object.keys(ETQ).filter(k => ks.includes(k))
    .filter(k => k !== "evento_fin" || !(ks.includes("evento_inicio") && mismo((antes || {}).evento_fin, (antes || {}).evento_inicio) && mismo((despues || {}).evento_fin, (despues || {}).evento_inicio)))
    .map(k => ({ campo: k, etiqueta: ETQ[k], antes: (antes || {})[k] ?? null, despues: (despues || {})[k] ?? null }));
}

// ¿Hay que confirmar? Solo pasar a Cancelado, borrar un importe o cambiarlo más de un 20 % (y al menos 1.000 €)
export function delicado(antes, despues) {
  if ("estado_com" in despues && despues.estado_com === "Cancelado" && antes.estado_com !== "Cancelado") return "cancelar";
  for (const k of COMERCIAL) {
    if (!(k in despues) || antes[k] == null || Number(antes[k]) === 0) continue;
    if (despues[k] == null) return "importe";
    const a = Number(antes[k]), dif = Math.abs(Number(despues[k]) - a);
    if (dif >= 1000 && dif / Math.abs(a) > 0.2) return "importe";
  }
  return "";
}
