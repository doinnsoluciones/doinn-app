// Aviso «Hay una versión nueva»: la app abierta no se actualiza sola, así que se avisa a quien tenga una versión anterior
const V = new URL(import.meta.url).search;
const { CADA, MINIMO, DESCANSO, hayNueva } = await import("./version-lib.js" + V);

const APP = new URL("./app.js", import.meta.url).href;
const fecha = async (url, op) => { try { const r = await fetch(url, op); return r.ok ? r.headers.get("last-modified") : null; } catch { return null; } };

let abierta = null, ultima = 0, cerrado = 0;

async function comprueba() {
  if (document.visibilityState !== "visible" || Date.now() - ultima < MINIMO) return;
  ultima = Date.now();
  const publicada = await fecha(`${APP}?t=${ultima}`, { method: "HEAD", cache: "no-store" });
  if (!abierta) { abierta = publicada; return; }
  if (!hayNueva(abierta, publicada)) return;
  // La TV del taller no tiene a nadie delante: se recarga sola
  if (location.hash === "#/tv") return location.reload();
  if (Date.now() - cerrado > DESCANSO) muestra();
}

function muestra() {
  if (document.getElementById("vnueva")) return;
  const el = document.createElement("div");
  el.id = "vnueva"; el.className = "vnueva"; el.setAttribute("role", "status");
  el.innerHTML = `<div><b>Hay una versión nueva de Roubo</b><small>Guarda lo que tengas a medias y recarga.</small></div>
    <button type="button" class="btn sm lime">Recargar</button>
    <button type="button" class="vn-x" aria-label="Cerrar el aviso" title="Ahora no"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  const [recarga, cierra] = el.querySelectorAll("button");
  recarga.onclick = () => { recarga.disabled = true; recarga.textContent = "Recargando…"; location.reload(); };
  cierra.onclick = () => { cerrado = Date.now(); el.remove(); };
  document.body.append(el);
}

export async function vigilaVersion() {
  // La versión abierta se lee de la copia de app.js con la que arrancó esta pantalla
  abierta = await fecha(APP + V, { cache: "force-cache" });
  ultima = Date.now();
  setInterval(comprueba, CADA);
  document.addEventListener("visibilitychange", comprueba);
}
