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
    // clavier AZERTY : la touche M porte le code « Semicolon » (Foundry lit la position de la touche, pas la lettre)
    editable: [{ key: "KeyM", modifiers: ["Shift"] }, { key: "Semicolon", modifiers: ["Shift"] }],
    onDown: () => { basculer(); return true; }
  });
  game.keybindings.register(MOD, "reglerCadre", {
    name: "Carte en fenêtre : régler le cadre (déplacer, taille, plein écran)",
    editable: [{ key: "KeyV", modifiers: ["Shift"] }],   // Maj+C est déjà pris par Foundry (aller au chat)
    onDown: () => { if (!cadre.actif) basculerFenetre(true); else regler(!document.body.classList.contains("tsb-reglage")); return true; }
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

/* ===== Carte en fenêtre : la carte n'occupe qu'un cadre réglable, le fond d'écran reste visible autour =====
 * Le cadre se déplace par sa barre du haut et se redimensionne par le coin en bas à droite.
 * La molette zoome à l'intérieur sans changer la taille du cadre. La disposition est mémorisée (par joueur).
 * Techniquement : la carte garde toute la fenêtre, on n'en montre qu'un rectangle (les clics restent justes). */
const CLE_CADRE = `${MOD}.cadre`;
const cadre = { actif: false, x: 0.2, y: 0.15, w: 0.55, h: 0.6 };
try { Object.assign(cadre, JSON.parse(localStorage.getItem(CLE_CADRE) ?? "{}")); } catch (e) {}
const sauverCadre = () => { try { localStorage.setItem(CLE_CADRE, JSON.stringify(cadre)); } catch (e) {} };
function rectCadre() {
  const W = window.innerWidth, H = window.innerHeight;
  const w = Math.max(120, Math.min(W, cadre.w * W)), h = Math.max(90, Math.min(H, cadre.h * H));
  const x = Math.min(Math.max(0, cadre.x * W), W - w), y = Math.min(Math.max(0, cadre.y * H), H - h);
  return { x, y, w, h };
}
globalThis.TorgCarteFenetre = { rect: () => (cadre.actif && !estMasquee() ? rectCadre() : null), actif: () => cadre.actif };
function appliquerCadre() {
  const board = document.getElementById("board"), el = document.getElementById("tsb-cadre");
  document.body.classList.toggle("tsb-fenetre", cadre.actif);
  if (board) {
    if (cadre.actif) {
      const { x, y, w, h } = rectCadre(), W = window.innerWidth, H = window.innerHeight;
      board.style.clipPath = `inset(${y}px ${W - x - w}px ${H - y - h}px ${x}px round 6px)`;
    } else board.style.clipPath = "";
  }
  if (el && cadre.actif) { const { x, y, w, h } = rectCadre(); Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); }
  ajusterZoomMin();
  Hooks.callAll("torgCadreCarte", cadre.actif);
}
/* Dézoom : Foundry limite le zoom arrière d'après la taille de TOUT l'écran. Dans une petite fenêtre,
 * on ne pouvait donc pas voir la carte entière. On abaisse la limite pour que la scène tienne dans le cadre
 * (avec une marge), et on remet la limite d'origine en plein écran. */
function ajusterZoomMin() {
  try {
    const d = canvas?.dimensions, s = d?.scale; if (!s) return;
    if (s._tsbMin === undefined) s._tsbMin = s.min;
    if (cadre.actif && !estMasquee()) {
      const r = rectCadre();
      const tenir = 0.9 * Math.min(r.w / (d.sceneWidth || d.width), r.h / (d.sceneHeight || d.height));
      s.min = Math.max(0.02, Math.min(s._tsbMin, tenir));
    } else s.min = s._tsbMin;
  } catch (e) { console.warn("torg-scene-bulle | zoom minimum", e); }
}
function basculerFenetre(actif = !cadre.actif) {
  cadre.actif = actif; sauverCadre();
  document.body.classList.remove("tsb-masquee");
  appliquerCadre();
  regler(actif);
}
/* Réglage du cadre : la barre, le coin et la bordure ne sont visibles que pendant le réglage.
 * Le reste du temps le cadre est invisible (la carte se déplace et zoome normalement).
 * Le réglage se ferme tout seul après quelques secondes sans y toucher, ou avec « Terminé », Échap, Maj+V. */
let _tsbMinuteur = null, _tsbDedans = false;
function majBoutonReduire() {
  const b = document.getElementById("tsb-reduire"); if (!b) return;
  if (cadre.actif) { b.innerHTML = `<i class="fa-solid fa-crop-simple"></i> Régler la carte`; b.dataset.tooltip = "Déplacer, agrandir la fenêtre de la carte ou revenir en plein écran (Maj+V)"; }
  else { b.innerHTML = `<i class="fa-solid fa-down-left-and-up-right-to-center"></i> Carte en fenêtre`; b.dataset.tooltip = "Réduire la carte dans un cadre : le fond d'écran reste visible autour"; }
}
function regler(on) {
  clearTimeout(_tsbMinuteur);
  majBoutonReduire();
  document.body.classList.toggle("tsb-reglage", !!on);
  if (on) relancerMinuteur();
}
function relancerMinuteur() {
  clearTimeout(_tsbMinuteur);
  _tsbMinuteur = setTimeout(() => { if (_tsbDedans) relancerMinuteur(); else regler(false); }, 5000);
}
function creerCadre() {
  if (document.getElementById("tsb-cadre")) return;
  const el = document.createElement("div");
  el.id = "tsb-cadre";
  el.innerHTML = `<div class="tsb-cadre-barre" data-tooltip="Glisser pour déplacer la carte">
      <i class="fa-solid fa-grip-lines"></i><span>Réglage de la carte</span>
      <button type="button" class="tsb-cadre-plein">Plein écran</button>
      <button type="button" class="tsb-cadre-ok">Terminé</button>
    </div><div class="tsb-cadre-coin" data-tooltip="Glisser pour changer la taille"></div>`;
  document.body.append(el);
  el.querySelector(".tsb-cadre-plein").addEventListener("click", () => basculerFenetre(false));
  el.querySelector(".tsb-cadre-ok").addEventListener("click", () => regler(false));
  for (const z of el.querySelectorAll(".tsb-cadre-barre, .tsb-cadre-coin")) {
    z.addEventListener("pointerenter", () => { _tsbDedans = true; });
    z.addEventListener("pointerleave", () => { _tsbDedans = false; relancerMinuteur(); });
  }
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && document.body.classList.contains("tsb-reglage")) regler(false); });
  const suivre = (poignee, mode) => poignee.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || ev.target.closest("button")) return;
    ev.preventDefault(); poignee.setPointerCapture(ev.pointerId);
    const W = window.innerWidth, H = window.innerHeight, r0 = rectCadre(), x0 = ev.clientX, y0 = ev.clientY;
    const bouger = (e) => {
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (mode === "deplacer") { cadre.x = (r0.x + dx) / W; cadre.y = (r0.y + dy) / H; }
      else { cadre.w = Math.max(120, r0.w + dx) / W; cadre.h = Math.max(90, r0.h + dy) / H; }
      appliquerCadre();
    };
    const lacher = () => { poignee.removeEventListener("pointermove", bouger); poignee.removeEventListener("pointerup", lacher); sauverCadre(); };
    poignee.addEventListener("pointermove", bouger); poignee.addEventListener("pointerup", lacher);
  });
  suivre(el.querySelector(".tsb-cadre-barre"), "deplacer");
  suivre(el.querySelector(".tsb-cadre-coin"), "taille");
}
Hooks.once("ready", () => {
  creerCadre();
  const reduire = document.createElement("button");
  reduire.id = "tsb-reduire"; reduire.type = "button";
  reduire.innerHTML = `<i class="fa-solid fa-down-left-and-up-right-to-center"></i> Carte en fenêtre`;
  reduire.dataset.tooltip = "Réduire la carte dans un cadre : le fond d'écran reste visible autour";
  reduire.addEventListener("click", () => cadre.actif ? regler(true) : basculerFenetre(true));
  document.body.append(reduire);
  appliquerCadre(); majBoutonReduire();
});
Hooks.on("canvasReady", () => setTimeout(appliquerCadre, 50));
window.addEventListener("resize", () => appliquerCadre());
// masquer / rappeler la carte : le cadre suit
let _tsbMasqueeAvant = null;
new MutationObserver(() => { const m = estMasquee(); if (m !== _tsbMasqueeAvant) { _tsbMasqueeAvant = m; appliquerCadre(); } }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
