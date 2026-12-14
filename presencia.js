// Presencia en tiempo real (solo oficina): quién tiene abierto el mismo proyecto o la planificación.
// No guarda nada en la base de datos: al cerrar la pestaña desaparece.
const OFICINA = ["superadmin", "front", "ot", "administracion"];
let CH = null, YO = null, SITIO = null, ESC = s => s;

const iniciales = n => String(n || "?").trim().split(/\s+/).slice(0, 2).map(x => x[0] || "").join("").toUpperCase() || "?";

function pinta() {
  let el = document.getElementById("pres");
  const otros = [];
  if (CH && SITIO) {
    const st = CH.presenceState(), vistos = new Set();
    for (const [uid, metas] of Object.entries(st)) {
      if (uid === YO.uid || vistos.has(uid)) continue;
      const m = metas.find(x => x.sitio === SITIO);
      if (m) { vistos.add(uid); otros.push(m); }
    }
  }
  if (!otros.length) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "pres"; document.body.appendChild(el); }
  const top = document.getElementById("top");
  el.style.top = ((top ? top.getBoundingClientRect().bottom : 56) + 8) + "px";
  const txt = otros.length === 1 ? `${otros[0].nombre} también está aquí` : `${otros.map(o => o.nombre.split(" ")[0]).join(", ")} también están aquí`;
  el.title = txt;
  el.innerHTML = `${otros.slice(0, 4).map(o => `<span class="av" title="${ESC(o.nombre)}">${ESC(iniciales(o.nombre))}</span>`).join("")}${otros.length > 4 ? `<span class="av">+${otros.length - 4}</span>` : ""}<span class="pres-t">${ESC(txt)}</span>`;
}

// Se llama en cada cambio de página. sitio: "p:123", "plan" o null.
export function presencia({ sb, S, esc, perfil }, sitio) {
  ESC = esc || ESC;
  if (!S.user || !OFICINA.includes(perfil)) { SITIO = null; pinta(); return; }
  if (!CH) {
    const nombre = (S.perfilReal && S.perfilReal.nombre) || (S.perfil && S.perfil.nombre) || (S.user.email || "").split("@")[0];
    YO = { uid: S.user.id, nombre };
    CH = sb.channel("presencia-oficina", { config: { presence: { key: S.user.id } } });
    CH.on("presence", { event: "sync" }, pinta)
      .subscribe(st => { if (st === "SUBSCRIBED") CH.track({ nombre: YO.nombre, sitio: SITIO }); });
    document.addEventListener("visibilitychange", () => { if (!CH) return; document.visibilityState === "visible" ? CH.track({ nombre: YO.nombre, sitio: SITIO }) : CH.untrack(); });
  }
  if (sitio === SITIO) return pinta();
  SITIO = sitio;
  CH.track({ nombre: YO.nombre, sitio: SITIO }).catch(() => { });
  pinta();
}
