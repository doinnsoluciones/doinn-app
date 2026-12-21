// Mis tareas: funciones puras (sin DOM ni base de datos). Se usan en tareas.js y en tests/tareas.test.mjs.
// Una tarea es una fila de «acuerdos»: origen «pulso» (sale del Pulso de fábrica) o «personal» (creada en Mis tareas).

const pd = s => new Date(s + "T12:00:00Z");
const iso = d => d.toISOString().slice(0, 10);
const suma = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

// Nombre comparable: minúsculas, sin tildes, solo nombre + primer apellido (igual que tarea_clave en sql/047_tareas.sql)
export const clave = t => (t || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 2).join(" ");
const casa = (nombre, mias) => { const k = clave(nombre); if (!k) return false; return mias.some(m => m && (m === k || (!k.includes(" ") && m.split(" ")[0] === k))); };

// Mis nombres: el de Usuarios y el de mi ficha de planificación
export const misClaves = (perfil, operarios = []) => {
  const op = perfil && perfil.operario_id ? operarios.find(o => o.id === perfil.operario_id) : null;
  return [...new Set([clave(perfil && perfil.nombre), clave(op && op.nombre)].filter(Boolean))];
};
export const soyResponsable = (t, mias) => casa(t.responsable, mias);
export const soyImplicado = (t, mias) => (t.implicados || []).some(n => casa(n, mias));
export const esMia = (t, mias, uid) => soyResponsable(t, mias) || soyImplicado(t, mias) || (t.origen === "personal" && !!uid && t.creado_por === uid);

export const esPersonal = t => t.origen === "personal";
export const inicio = t => t.fecha_inicio || t.creado || null;
export const abierta = t => t.estado === "abierto";
export const lunesDe = s => suma(s, -((pd(s).getUTCDay() + 6) % 7));

// Estado visible
export function estado(t, hoy) {
  if (t.estado === "hecho") return t.cerrado_en && t.fecha_limite && t.cerrado_en > t.fecha_limite ? "hecha tarde" : "hecha";
  if (t.estado === "descartado") return "descartada";
  if (t.estado === "reserva") return "en cartera";
  if (inicio(t) && inicio(t) > hoy) return "programada";
  if (!t.fecha_limite) return "abierta";
  return t.fecha_limite < hoy ? "vencida" : t.fecha_limite === hoy ? "vence hoy" : "abierta";
}

// Vistas: Hoy, Esta semana, Vencidas, Todas (abiertas) y Cerradas
export const VISTAS = [["hoy", "Hoy"], ["semana", "Esta semana"], ["vencidas", "Vencidas"], ["todas", "Todas"], ["cerradas", "Cerradas"]];
export function enVista(t, v, hoy) {
  if (v === "cerradas") return t.estado === "hecho" || t.estado === "descartado";
  if (!abierta(t)) return false;
  // Hoy y Esta semana se cuentan por la fecha límite (incluyen lo vencido); lo que no tiene fecha límite solo sale en «Todas»
  const lim = t.fecha_limite;
  if (v === "vencidas") return !!lim && lim < hoy;
  if (v === "hoy") return !!lim && lim <= hoy;
  if (v === "semana") return !!lim && lim <= suma(lunesDe(hoy), 6);
  return true;
}

// Orden: vencidas primero, luego prioridad, luego fecha límite (las que no tienen, al final)
const PRI = { alta: 0, normal: 1, baja: 2 };
export const ordena = (l, hoy) => [...l].sort((a, b) => {
  const va = abierta(a) && a.fecha_limite && a.fecha_limite < hoy ? 0 : 1, vb = abierta(b) && b.fecha_limite && b.fecha_limite < hoy ? 0 : 1;
  return va - vb || (PRI[a.prioridad || "normal"] - PRI[b.prioridad || "normal"]) || (a.fecha_limite || "9").localeCompare(b.fecha_limite || "9") || (b.id || 0) - (a.id || 0);
});

export const cuenta = (l, hoy) => Object.fromEntries(VISTAS.map(([k]) => [k, l.filter(t => enVista(t, k, hoy)).length]));
