// Versión publicada de Roubo. GitHub Pages pone en «Last-Modified» la hora de la última publicación, así que no hay que numerar versiones a mano.
export const CADA = 5 * 60e3;       // cada cuánto se comprueba con la app a la vista
export const MINIMO = 60e3;         // al volver a la app se comprueba en el momento, pero no más de una vez por minuto
export const DESCANSO = 30 * 60e3;  // si se cierra el aviso, tarda esto en volver a salir

// Solo cuenta como nueva una publicación posterior: un servidor que aún reparta la anterior no hace saltar el aviso
export function hayNueva(abierta, publicada) {
  const a = Date.parse(abierta || ""), p = Date.parse(publicada || "");
  return !!a && !!p && p > a;
}
