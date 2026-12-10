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
