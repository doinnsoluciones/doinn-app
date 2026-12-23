// Planificación: qué días y qué proyectos se ven. Funciones puras (sin DOM ni base de datos); pruebas en tests/plan.test.mjs.
// Norma: la planificación empieza siempre en lunes; al abrir, en el de la semana actual. Lo anterior se consulta con la flecha ‹ de la cabecera.
// Pantalla de taller: cuatro semanas completas, desde el lunes de la semana actual
export const DIAS_TALLER = 28;

const pd = s => new Date(s + "T12:00:00Z");
export const suma = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Lunes de la semana de un día (el domingo es el último día de la semana)
export const lunesDe = s => suma(s, -((pd(s).getUTCDay() + 6) % 7));
const dif = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);

// Ventana de días que se pinta. d0 = primer día de la ventana; ext = días de más a cada lado (scroll horizontal).
//  · limite: primer día permitido (lunes de la semana actual), o null si se está consultando el pasado (d0 anterior al límite).
//  · izq: días pintados antes de d0, sin pasar del límite.
//  · tope: true si ya no hay más días hacia la izquierda con el scroll.
export function ventana(d0, hoy, ext) {
  const lim = lunesDe(hoy);
  if (d0 < lim) return { limite: null, izq: ext, primero: suma(d0, -ext), tope: false };
  const izq = Math.min(ext, dif(lim, d0));
  const primero = suma(d0, -izq);
  return { limite: lim, izq, primero, tope: primero === lim };
}

// Al llegar con el scroll a un extremo: nueva ventana (n = −ext o +ext días) y columnas que hay que compensar para no perder la posición
export function desplaza(d0, hoy, ext, n) {
  const v = ventana(d0, hoy, ext);
  let nuevo = suma(d0, n);
  if (n < 0 && v.limite && nuevo < v.limite) nuevo = v.limite;
  return { d0: nuevo, cols: dif(ventana(nuevo, hoy, ext).primero, v.primero) };
}

// Un proyecto se lista si aún no tiene fechas o si alguna de sus fases ([fase, inicio, fin]) termina en el primer día visible o después
export const sigueVisible = (fases, primero) => !fases.length || fases.some(([, , fin]) => fin >= primero);

// Línea de cambio de semana: va al inicio de cada lunes, salvo si es la primera columna (i = 0), que no tiene domingo a su izquierda
export const cambioSemana = (dia, i) => i > 0 && pd(dia).getUTCDay() === 1;

// Pantalla de taller: se recarga entre las 4 y las 5 de la mañana si lleva más de 2 horas abierta (una vez por noche)
export const tocaRecargar = (abierta, ahora) => ahora.getHours() === 4 && ahora.getTime() - abierta > 2 * 36e5;
