// Barra de menú. En el ordenador cada usuario elige qué botones lleva, en qué orden y en qué lado va («Mi perfil»).
// Se guarda en su cuenta (user_metadata.barra) y le sigue a cualquier ordenador. En móvil y tablet la barra es fija: abajo y con los botones de siempre.
const V = new URL(import.meta.url).search;
const { P, LADOS, paraBarra, leeBarra, deSiempre, aGuardar, activo } = await import("./secciones.js" + V);

const PC = matchMedia("(min-width:900px) and (hover:hover) and (pointer:fine)");
const LOCAL = "doinn_barra"; // copia local: solo evita que la barra salte de sitio mientras carga la sesión
const lee = () => { try { return JSON.parse(localStorage.getItem(LOCAL)); } catch { return null; } };
const guardaLocal = b => { try { localStorage.setItem(LOCAL, JSON.stringify(b)); } catch { } };

const tabs = document.getElementById("tabs"), DE_SIEMPRE = [...tabs.children], MENU = tabs.querySelector("[data-t=menu]");
let api = null, alCambiar = () => { };
let vista = leeBarra({ barra: lee() }); // lo que se está enseñando (guardado o en prueba desde el editor)
let puestos = null; // botones propios que hay ahora en la barra; null = los de siempre

// El PC de taller (cuenta compartida) lleva siempre los mismos botones, sin Menú, en cualquier pantalla
const FIJA = ["plan", "pulso", "acuerdos"], fija = () => !!(api && api.pcTaller && api.pcTaller());
export const barraConfigurable = () => PC.matches && !fija();
const secciones = () => { const { S, can } = api; return paraBarra(can, !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo)); };
const icono = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;

function coloca(lado) {
  const c = document.body.classList, antes = c.contains("menu-arriba") ? "arriba" : c.contains("menu-izq") ? "izquierda" : c.contains("menu-der") ? "derecha" : "abajo";
  if (lado === antes) return false;
  c.toggle("menu-arriba", lado === "arriba"); c.toggle("menu-lat", lado === "izquierda" || lado === "derecha");
  c.toggle("menu-izq", lado === "izquierda"); c.toggle("menu-der", lado === "derecha");
  if (lado === "abajo") document.getElementById("app").after(tabs); else document.getElementById("top").after(tabs);
  return true;
}

export function pintaBarra() {
  const f = fija();
  const movida = coloca(f ? "abajo" : PC.matches ? vista.lado : "abajo");
  const propia = (f || PC.matches && vista.botones) && api && api.S.perfil && api.S.perfil.aprobado;
  const alto = tabs.offsetHeight;
  if (propia) {
    const todas = secciones(), l = (f ? FIJA : vista.botones).map(k => todas.find(x => x.k === k)).filter(Boolean), clave = (f ? "fija:" : "") + l.map(x => x.k).join();
    if (clave !== puestos) {
      tabs.replaceChildren(...(f ? [] : [MENU]), ...l.map(x => {
        const a = document.createElement("a"); a.href = x.ruta; a.dataset.k = x.k; a.title = x.nombre;
        a.innerHTML = `${icono(x.k)}<span class="bt">${api.esc(x.corto)}</span>`;
        return a;
      }));
      puestos = clave;
    }
    const on = activo(location.hash, l);
    tabs.querySelectorAll("[data-k]").forEach(a => a.classList.toggle("on", a.dataset.k === on));
    document.body.classList.toggle("barra-densa", l.length > 7);
  } else if (puestos !== null) { tabs.replaceChildren(...DE_SIEMPRE); puestos = null; }
  document.body.classList.toggle("barra-mia", !!propia);
  // Las tablas que ocupan el alto de la pantalla se vuelven a medir
  if (movida || tabs.offsetHeight !== alto) window.dispatchEvent(new Event("resize"));
}

// Pone la barra como la tiene guardada el usuario en su cuenta
export function aplicaMenu() {
  vista = leeBarra(api.S.user?.user_metadata); guardaLocal(vista);
  api.pintaTabs();
}

export function iniciaBarra(a, cambia) {
  api = a; alCambiar = cambia;
  PC.addEventListener("change", () => { api.pintaTabs(); alCambiar(); });
}
pintaBarra();

// ---------- Editor (dentro de «Mi perfil»). Los cambios se ven al momento; devuelve la función que los deshace si no se guardan ----------
const NOMBRE = { abajo: "Abajo", arriba: "Arriba", izquierda: "Izquierda", derecha: "Derecha" };
const DIBUJO = { abajo: 'x="2" y="19" width="30" height="5"', arriba: 'x="2" y="2" width="30" height="5"', izquierda: 'x="2" y="2" width="7" height="22"', derecha: 'x="25" y="2" width="7" height="22"' };
const trazo = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export function editorBarra(el) {
  const { S, sb, esc, toast } = api;
  const todas = secciones(), vis = todas.map(x => x.k), sec = k => todas.find(x => x.k === k);
  const guardada = () => leeBarra(S.user?.user_metadata);
  const elegidos = b => b.botones ? b.botones.filter(k => vis.includes(k)) : deSiempre(vis);
  let lado = guardada().lado, l = elegidos(guardada()), guardando = false;
  const nueva = () => ({ lado, botones: aGuardar(l, vis, guardada().botones) });
  const cambiada = () => JSON.stringify(nueva()) !== JSON.stringify(guardada());

  const pinta = foco => {
    const faltan = todas.filter(x => !l.includes(x.k));
    el.innerHTML = `<b>Barra de menú</b><p class="hint" style="margin:4px 0 0">Solo en el ordenador. En el móvil la barra no cambia.</p>
      <div class="bz-lados" role="group" aria-label="Lado de la pantalla">${LADOS.map(x => `<button type="button" data-lado="${x}" aria-pressed="${x === lado}"><svg viewBox="0 0 34 26" aria-hidden="true"><rect x="1" y="1" width="32" height="24" rx="3"/><rect class="r" ${DIBUJO[x]} rx="1.5"/></svg>${NOMBRE[x]}</button>`).join("")}</div>
      <p class="bz-t">En la barra (arrastra para ordenar)</p>
      <ul class="bz-l"><li class="fijo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="4"/></svg><span>Menú (siempre visible)</span></li>${l.map((k, i) => { const n = esc(sec(k).nombre); return `<li draggable="true" data-k="${k}"><svg class="asa" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/></svg><svg viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg><span>${n}</span>
        <button type="button" data-ac="sube" title="Mover antes" aria-label="Mover ${n} antes" ${i ? "" : "disabled"}>${trazo("M6 15l6-6 6 6")}</button><button type="button" data-ac="baja" title="Mover después" aria-label="Mover ${n} después" ${i < l.length - 1 ? "" : "disabled"}>${trazo("M6 9l6 6 6-6")}</button><button type="button" data-ac="quita" title="Quitar de la barra" aria-label="Quitar ${n} de la barra">${trazo("M6 6l12 12M18 6L6 18")}</button></li>`; }).join("")}</ul>
      ${faltan.length ? `<p class="bz-t">Pulsa para añadir (lo que no pongas sigue estando en Menú)</p><div class="bz-mas">${faltan.map(x => `<button type="button" data-pon="${x.k}">${trazo("M12 5v14M5 12h14")}${esc(x.nombre)}</button>`).join("")}</div>` : ""}
      <div class="bz-pie"><button type="button" class="btn sm" data-ac="guarda" ${cambiada() && !guardando ? "" : "disabled"}>Guardar barra</button><button type="button" class="btn sm ghost" data-ac="siempre">Volver a la original</button></div>`;
    if (foco) { const b = el.querySelector(foco); if (b && !b.disabled) b.focus(); }
  };
  const cambia = foco => { vista = { lado, botones: l.join() === deSiempre(vis).join() ? null : [...l] }; api.pintaTabs(); pinta(foco); };

  el.onclick = async e => {
    const b = e.target.closest("button"); if (!b || guardando) return;
    if (b.dataset.lado) { lado = b.dataset.lado; return cambia(`[data-lado="${lado}"]`); }
    if (b.dataset.pon) { l.push(b.dataset.pon); return cambia(); }
    const k = b.closest("li")?.dataset.k, i = l.indexOf(k), ac = b.dataset.ac;
    if (ac === "quita") { l.splice(i, 1); return cambia(); }
    if (ac === "sube" || ac === "baja") { l.splice(i, 1); l.splice(i + (ac === "sube" ? -1 : 1), 0, k); return cambia(`[data-k="${k}"] [data-ac="${ac}"]`); }
    if (ac === "siempre") { lado = "abajo"; l = deSiempre(vis); return cambia(); }
    if (ac === "guarda") {
      const barra = nueva(); guardando = true; pinta();
      const { data, error } = await sb.auth.updateUser({ data: { barra } }).catch(error => ({ error }));
      guardando = false;
      if (error) toast("No se ha podido guardar la barra de menú. Inténtalo de nuevo.");
      else { S.user = data.user; guardaLocal(guardada()); toast("Barra de menú guardada"); }
      if (el.isConnected) pinta(); else aplicaMenu();
    }
  };
  // Arrastrar para ordenar
  let li = null;
  el.ondragstart = e => { li = e.target.closest("li[data-k]"); if (!li) return; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", li.dataset.k); setTimeout(() => li && li.classList.add("mueve"), 0); };
  el.ondragover = e => {
    if (!li) return; e.preventDefault();
    const o = e.target.closest("li[data-k]"); if (!o || o === li) return;
    const r = o.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) o.before(li); else o.after(li);
  };
  el.ondrop = e => { if (li) e.preventDefault(); };
  el.ondragend = () => { if (!li) return; li = null; l = [...el.querySelectorAll("li[data-k]")].map(x => x.dataset.k); cambia(); };

  pinta();
  return () => { if (!guardando) aplicaMenu(); };
}
