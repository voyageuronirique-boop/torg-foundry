// Torg – Masquer / rappeler la carte
// La scène reste active : on rend seulement la carte invisible, pour voir le fond d'écran (Backdrop).
// Chaque joueur décide pour lui-même. Pour rappeler la carte : la bulle, le bouton « cible » de la fiche
// (tout ce qui recentre la vue sur un jeton), ou Maj+M.

const MOD = "torg-scene-bulle";

Hooks.once("init", () => {
  game.settings.register(MOD, "rouvrirAuChangement", {
    name: "Réafficher la carte quand le MJ change de scène",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.keybindings.register(MOD, "basculer", {
    name: "Masquer / rappeler la carte",
    editable: [{ key: "KeyM", modifiers: ["Shift"] }],
    onDown: () => { basculer(); return true; }
  });
});

function estMasquee() { return document.body.classList.contains("tsb-masquee"); }

function masquer() { document.body.classList.add("tsb-masquee"); majBulle(); }

function afficher({ centrer = false } = {}) {
  document.body.classList.remove("tsb-masquee");
  if (centrer) centrerSurMonPerso();
}

function basculer() { estMasquee() ? afficher({ centrer: true }) : masquer(); }

function monJeton() {
  const perso = game.user.character;
  const jetons = canvas?.tokens?.placeables ?? [];
  return jetons.find(t => perso && t.actor?.id === perso.id) ?? jetons.find(t => t.isOwner && !game.user.isGM) ?? null;
}

function centrerSurMonPerso() {
  const t = monJeton();
  if (t) canvas.animatePan({ x: t.center.x, y: t.center.y, duration: 400 });
}

function majBulle() {
  const bulle = document.getElementById("tsb-bulle");
  if (!bulle) return;
  const img = game.user.character?.img;
  bulle.innerHTML = (img ? `<img src="${img}" alt="">` : `<i class="fa-solid fa-map fa-2x"></i>`) + `<span>Carte</span>`;
}

Hooks.once("ready", () => {
  const fermer = document.createElement("button");
  fermer.id = "tsb-fermer"; fermer.type = "button";
  fermer.innerHTML = `<i class="fa-solid fa-xmark"></i> Masquer la carte`;
  fermer.dataset.tooltip = "Voir seulement le fond d'écran (Maj+M)";
  fermer.addEventListener("click", masquer);

  const bulle = document.createElement("button");
  bulle.id = "tsb-bulle"; bulle.type = "button";
  bulle.dataset.tooltip = "Rappeler la carte (Maj+M)";
  rendreDeplacable(bulle, () => afficher({ centrer: true }));

  document.body.append(fermer, bulle);
  majBulle();

  // Tout ce qui recentre la vue (ex. le bouton « cible » de la fiche pour retrouver son jeton) rappelle aussi la carte
  const Canvas = foundry.canvas?.Canvas ?? globalThis.Canvas;
  const original = Canvas?.prototype?.animatePan;
  if (original) {
    Canvas.prototype.animatePan = function (...args) {
      if (estMasquee()) document.body.classList.remove("tsb-masquee");
      return original.apply(this, args);
    };
  }
  console.log("torg-scene-bulle | v1.1 chargé");
});

// La bulle se déplace en la faisant glisser ; un simple clic rappelle la carte. Sa place est mémorisée.
const CLE_POS = `${MOD}.position`;
function rendreDeplacable(el, auClic) {
  try {
    const pos = JSON.parse(localStorage.getItem(CLE_POS) ?? "null");
    if (pos) placer(el, pos.x, pos.y);
  } catch (e) {}
  el.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const r = el.getBoundingClientRect();
    const dx = ev.clientX - r.left, dy = ev.clientY - r.top;
    const x0 = ev.clientX, y0 = ev.clientY;
    let glisse = false;
    el.setPointerCapture(ev.pointerId);
    const bouger = (e) => {
      if (!glisse && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
      glisse = true;
      placer(el, e.clientX - dx, e.clientY - dy);
    };
    const lacher = () => {
      el.removeEventListener("pointermove", bouger);
      el.removeEventListener("pointerup", lacher);
      if (glisse) {
        const r2 = el.getBoundingClientRect();
        try { localStorage.setItem(CLE_POS, JSON.stringify({ x: r2.left, y: r2.top })); } catch (e) {}
      } else auClic();
    };
    el.addEventListener("pointermove", bouger);
    el.addEventListener("pointerup", lacher);
  });
}
function placer(el, x, y) {
  const w = el.offsetWidth || 76, h = el.offsetHeight || 76;
  x = Math.min(Math.max(0, x), window.innerWidth - w);
  y = Math.min(Math.max(0, y), window.innerHeight - h);
  Object.assign(el.style, { left: `${x}px`, top: `${y}px`, bottom: "auto", transform: "none" });
  el.classList.add("tsb-deplacee");
}

Hooks.on("canvasReady", () => {
  document.body.classList.toggle("tsb-sans-scene", !canvas?.scene);
  if (game.settings.get(MOD, "rouvrirAuChangement")) document.body.classList.remove("tsb-masquee");
});
Hooks.on("updateUser", (user) => { if (user.id === game.user.id) majBulle(); });
