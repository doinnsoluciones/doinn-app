// Estados comerciales del proyecto y avisos de riesgo (compartido por varias pantallas)
// Solo tres estados, los mismos que la columna «ESTADO PROYECTO» del Excel de planificación
export const ESTADOS_COM = ["Pendiente", "Confirmado", "Cancelado"];
export const COL_COM = { Pendiente: "#E9BA4B", Confirmado: "#93D500", Cancelado: "#E62643" };
export const GRUPOS_COM = [["Activos", ["Pendiente", "Confirmado"]]];
const VIEJOS = { Presupuestado: "Pendiente", "Pre-confirmado": "Pendiente", Pospuesto: "Pendiente" };
export const estadoCom = p => { const e = (p && p.estado_com) || "Confirmado"; return VIEJOS[e] || e; };
export const confirmado = p => estadoCom(p) === "Confirmado";
export const caido = p => estadoCom(p) === "Cancelado";
// Proyectos que cuentan en producción (Muelle, Panel): confirmados, o pendientes que ya tienen fecha de carga
export const enMarcha = p => confirmado(p) || (estadoCom(p) === "Pendiente" && !!p.fecha_carga);
// Orden de los proyectos en toda la app: 1º fecha de carga (sin fecha, al final); 2º código de proyecto
const claveCodigo = p => String(p.codigo || "").replace(/^[A-Z]+-/i, "");
export const ordenProyectos = (a, b) => (a.fecha_carga || "9999").localeCompare(b.fecha_carga || "9999") || claveCodigo(a).localeCompare(claveCodigo(b), "es", { numeric: true });

const hoyIso = () => new Date().toLocaleDateString("sv-SE");
const difDias = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 864e5);

// Avisos de riesgo de un proyecto. nElem = nº de elementos del despiece.
export function riesgos(p, nElem) {
  const r = [];
  if (!p || p.estado === "Cerrado" || p.archivado || caido(p)) return r;
  const falta = [["hay_carga", "fecha_carga", "carga"], ["hay_montaje", "fecha_montaje", "montaje"], ["hay_evento", "evento_inicio", "evento"], ["hay_desmontaje", "fecha_desmontaje", "desmontaje"], ["hay_retorno", "fecha_descarga", "descarga"]]
    .filter(([h, f]) => p[h] !== false && !p[f]).map(x => x[2]);
  if (falta.length) r.push("Fechas incompletas: " + falta.join(", "));
  if (!p.fecha_carga) return r;
  const d = difDias(hoyIso(), p.fecha_carga);
  if (d < 0) return r;
  const cuando = d === 0 ? "hoy" : d === 1 ? "mañana" : `en ${d} días`;
  if (d <= 14 && !confirmado(p)) r.push(`${estadoCom(p)} y la carga es ${cuando}`);
  if (d <= 10 && !p.coordinacion_ok) r.push(`Sin coordinación OK y la carga es ${cuando}`);
  if (d <= 7 && !nElem) r.push(`Sin despiece y la carga es ${cuando}`);
  return r;
}

// Parpadeo de avisos (se puede apagar; se guarda en este dispositivo)
export const neonOn = () => { try { return localStorage.getItem("doinn_neon") !== "off"; } catch { return true; } };
export const setNeon = on => { try { localStorage.setItem("doinn_neon", on ? "on" : "off"); } catch { } };

// Estado operativo: dónde está el proyecto dentro de Doinn. Se calcula solo con los datos de la app;
// se puede forzar a mano (proyectos.estado_forzado). st = stats(p.id)
export const ESTADOS_OP = ["Oportunidad", "Confirmado", "En oficina técnica", "En fábrica", "Listo para cargar", "Cargado", "Cerrado"];
export const COL_OP = { "Oportunidad": "#E9BA4B", "Confirmado": "#8E9C9C", "En oficina técnica": "#2F7FD8", "En fábrica": "#E8833A", "Listo para cargar": "#7BB13C", "Cargado": "#1F3A5F", "Cerrado": "#AEB9B9", "Parado": "#5B6770", "Cancelado": "#E62643" };
// Relación con el estado comercial (Excel de planificación):
//  · Cancelado → siempre «Cancelado» (manda sobre todo, también sobre el estado forzado).
//  · Pendiente → «Oportunidad» mientras no haya trabajo. Si ya hay coordinación, despiece o fabricación,
//    avanza igual que un confirmado (la tarjeta lleva el aviso «Sin confirmar»).
//  · Confirmado → avanza solo: Confirmado → En oficina técnica → En fábrica → Listo para cargar → Cargado → Cerrado.
export function estadoAuto(p, st) {
  if (caido(p)) return "Cancelado";
  if (p.estado === "Cerrado") return "Cerrado";
  const pend = !confirmado(p);
  if (pend && !p.coordinacion_ok && !st.n && !st.fabIni) return "Oportunidad";
  if ((st.n && st.car === 100) || (p.fecha_carga && p.fecha_carga < hoyIso() && st.n)) return "Cargado";
  if (!pend && p.fecha_carga && p.fecha_carga < hoyIso()) return "Cargado";
  if (st.n && (st.fabHechos ?? (st.fab === 100 ? st.n : 0)) === st.n) return "Listo para cargar";
  if (st.fabIni) return "En fábrica";
  if (p.coordinacion_ok || st.n) return "En oficina técnica";
  return pend ? "Oportunidad" : "Confirmado";
}
export const estadoOp = (p, st) => (p.estado_forzado && !caido(p) ? p.estado_forzado : estadoAuto(p, st));

// Avance de fabricación de un elemento (0–1). Fabricado = 1. Si no, cuenta las fases: hecha = 1, en curso = ½.
// Sin fases definidas, «En curso» vale ¼. Tope 0,95 hasta que se escanea como fabricado.
const fasesL = s => (s || "").split("|").filter(Boolean);
export function avanceFab(e) {
  if (!e || e.estado_fab === "Hecho") return e ? 1 : 0;
  const fs = fasesL(e.fases), h = fasesL(e.fases_hechas), c = fasesL(e.fases_curso);
  if (fs.length) {
    const v = fs.reduce((a, f) => a + (h.includes(f) ? 1 : c.includes(f) ? 0.5 : 0), 0) / fs.length;
    return Math.min(0.95, v);
  }
  if (h.length || c.length) return Math.min(0.95, (h.length + c.length * 0.5) / (h.length + c.length + 1));
  return e.estado_fab === "En curso" ? 0.25 : 0;
}

// ---------- Semáforo único (lista de Proyectos, ficha y Panel) ----------
// rojo: no llega a la carga · ámbar: va justo o le falta un paso · verde: en marcha y a tiempo · gris: sin empezar / terminado.
// Devuelve { n: nivel, txt: causa principal, resp: quién la resuelve, blq: estación que bloquea (0 coord, 1 despiece, 2 fabricación, 3 carga; -1 ninguna), avisos: otros avisos }
// st = stats(p.id) (n, docN, fabHechos, faltaFab, nC, carN, faltaCar, fabIni, inc, sinRecibir). extra.cargasSinCerrar: true si hay cargas adicionales sin cerrar.
const RESP = ["Front", "Oficina técnica", "Taller", "Expediciones"];
export function semaforo(p, st, extra = {}) {
  const r = (n, txt, blq = -1, resp) => ({ n, txt, blq, resp: resp ?? (blq >= 0 ? RESP[blq] : ""), avisos: [] });
  if (p.estado === "Cerrado") return r("gris", "Terminado");
  if (caido(p)) return r("gris", st.n ? `Cancelado con ${st.n} elem. en despiece` : "Cancelado");
  const d = p.fecha_carga ? difDias(hoyIso(), p.fecha_carga) : null;
  const cuando = d === null ? "" : d === 0 ? "hoy" : d === 1 ? "mañana" : `en ${d} días`;
  const faltan = [["hay_carga", "fecha_carga", "carga"], ["hay_montaje", "fecha_montaje", "montaje"], ["hay_evento", "evento_inicio", "evento"], ["hay_desmontaje", "fecha_desmontaje", "desmontaje"], ["hay_retorno", "fecha_descarga", "descarga"]]
    .filter(([h, f]) => p[h] !== false && !p[f]).map(x => x[2]);
  const pend = !confirmado(p);
  let m;
  if (st.n && st.nC && st.carN === st.nC) m = r("verde", "Cargado");
  else if (d !== null && d < 0) m = st.n && st.faltaCar ? r("ambar", `Carga pasada · ${st.faltaCar} sin escanear como cargados`, 3) : st.n ? r("verde", "Cargado") : r("gris", "Carga pasada");
  else if (d === null) m = r("ambar", "Sin fecha de carga", p.coordinacion_ok ? -1 : 0, "Front");
  else if (!st.n && d <= 7) m = p.coordinacion_ok ? r("rojo", `Sin despiece · carga ${cuando}`, 1) : r("rojo", `Sin coordinar ni despiece · carga ${cuando}`, 0);
  else if (st.n && st.faltaFab && d <= 3) m = r("rojo", `Faltan ${st.faltaFab} de ${st.n} por terminar`, 2);
  else if (st.n && !st.faltaFab) m = r("verde", "Listo para cargar", -1, "Expediciones");
  else if (d <= 21 && !p.coordinacion_ok) m = r("ambar", `Sin coordinar · carga ${cuando}`, 0);
  else if (d <= 21 && !st.n) m = r("ambar", `Sin despiece · carga ${cuando}`, 1);
  else if (d <= 21 && st.docN < st.n && !st.fabIni) m = r("ambar", "Despiece sin terminar", 1);
  else if (d <= 21 && faltan.length) m = r("ambar", "Fechas incompletas: " + faltan.join(", "), -1, "Front");
  else if (d <= 14 && pend) m = r("ambar", `Sin confirmar · carga ${cuando}`, 0);
  else if (p.coordinacion_ok || st.n) m = st.n ? (st.fabIni ? r("verde", `Fabricando · ${st.fabHechos}/${st.n} terminados`, -1, "Taller") : r("verde", "Despiece hecho · fabricación sin empezar", -1, "Taller")) : r("verde", "Coordinado · falta el despiece", -1, "Oficina técnica");
  else m = r("gris", "Sin empezar · hay margen");
  // Avisos secundarios (se cuentan como «+N»)
  const av = [];
  if (st.inc) av.push("Incidencia abierta");
  if (pend && !/confirmar/.test(m.txt)) av.push("Sin confirmar");
  if (faltan.length && d !== null && d >= 0 && d <= 21 && !/^Fechas/.test(m.txt)) av.push("Fechas incompletas: " + faltan.join(", "));
  if (extra.cargasSinCerrar) av.push("Cargas adicionales sin cerrar");
  if (st.sinRecibir) av.push(`${st.sinRecibir} carga${st.sinRecibir > 1 ? "s" : ""} adicional${st.sinRecibir > 1 ? "es" : ""} sin recibir`);
  m.avisos = av; m.d = d;
  return m;
}
// Ruta del proyecto: COORD → DESPIECE → FABRICACIÓN → CARGA. s: ok | parc | pend | blq (bloquea)
export function rutaProyecto(p, st, sem) {
  const c = [
    { k: "COORD.", v: p.coordinacion_ok ? "✓" : "NO", s: p.coordinacion_ok ? "ok" : "pend" },
    { k: "DESPIECE", v: st.n ? Math.round(100 * st.docN / st.n) + "%" : "—", s: st.n && st.docN === st.n ? "ok" : st.n && st.docN ? "parc" : "pend" },
    { k: "FABRIC.", v: st.n ? `${st.fabHechos}/${st.n}` : "—", s: st.n && st.fabHechos === st.n ? "ok" : st.fabIni ? "parc" : "pend" },
    { k: "CARGA", v: st.nC ? `${st.carN}/${st.nC}` : "—", s: st.nC && st.carN === st.nC ? "ok" : st.carN ? "parc" : "pend" },
  ];
  if (sem && sem.blq >= 0 && (sem.n === "rojo" || sem.n === "ambar")) { c[sem.blq].s = "blq"; if (sem.blq === 1 && !st.n) c[1].v = "SIN"; }
  return c;
}
