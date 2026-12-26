// Torg – États lisibles
// 1) Retire Déstabilisé / Vulnérable (et Très…) à la fin du PROCHAIN tour de la cible.
// 2) Affiche les états du jeton sélectionné (ou du combattant actif) en grand, avec une explication.

const MOD = "torg-etats";

/* Effets après les dés : animations, sons, auras et cartes attendent que les dés 3D soient posés (Dice So Nice),
   puis un court délai (réglable, 1,2 s par défaut), pour laisser le temps de lire le résultat avant le spectacle. */
function apresDes(msg, fn) {
  let delai = 1200; try { delai = Number(game.settings.get(MOD, "delaiAnimations")); } catch (e) {}
  const lancer = () => setTimeout(() => { try { fn(); } catch (e) { console.warn("Torg-MJ | après les dés", e); } }, delai);
  const dsn = game.modules.get("dice-so-nice")?.active && game.dice3d && msg?.rolls?.length;
  if (!dsn) return lancer();
  let fait = false;
  const id = Hooks.on("diceSoNiceRollComplete", (mid) => { if (mid !== msg.id || fait) return; fait = true; Hooks.off("diceSoNiceRollComplete", id); lancer(); });
  setTimeout(() => { if (!fait) { fait = true; Hooks.off("diceSoNiceRollComplete", id); lancer(); } }, 8000);
}
const surJet = (fn) => (msg, ...r) => apresDes(msg, () => fn(msg, ...r));
Hooks.once("init", () => game.settings.register(MOD, "delaiAnimations", {
  name: "Délai avant les animations (ms)", hint: "Temps d'attente entre la fin des dés 3D et les animations, sons et effets. 1200 = 1,2 seconde.",
  scope: "world", config: true, type: Number, default: 1200, range: { min: 0, max: 4000, step: 100 }
}));
/* Fonctions activables une à une (Paramètres → Torg – États lisibles → « Fonctions Torg-MJ ») */
const actif = (k) => { try { return game.settings.get(MOD, "fonctions")?.[k] !== false; } catch (e) { return true; } };

/* Qualité graphique de CE poste (réglage client : ne change rien chez les autres joueurs ni chez le MJ).
   « faible » / « moyen » / « bon » ; vide = pas encore choisi = comme « bon » (rien ne change).
   Chaque effet maison demande perf("…") en plus de actif("…") : un seul réglage, lu par tous les outils.
   Détail de ce que coupe chaque profil, fenêtre de choix et mesure : section 85 (fin du fichier). */
const PERF_NIV = { faible: 0, moyen: 1, bon: 2 };
let _tePerfCache = null;   // lu à chaque image par les animations : on garde la valeur, remise à zéro quand le réglage change
const perfProfil = () => {
  if (_tePerfCache) return _tePerfCache;
  try { const p = game.settings.get(MOD, "perfProfil"); _tePerfCache = p in PERF_NIV ? p : "bon"; return _tePerfCache; } catch (e) { return "bon"; }
};
const perfNiv = () => PERF_NIV[perfProfil()];
// Ce que chaque effet demande comme niveau minimum (0 = toujours, 1 = moyen et bon, 2 = bon seulement)
const PERF_SEUILS = {
  flou: 2,            // flou (BlurFilter) des auras et de l'ombre de vol : une passe de rendu de plus par objet et par image
  aurasAnimees: 1,    // auras qui ondulent / scintillent (sinon : fixes, l'information reste)
  ombreVol: 1,        // ombre au sol sous les jetons en altitude
  ailesVol: 1,        // petites ailes qui battent (l'altitude reste écrite par Foundry)
  survolTourne: 1,    // anneau « survolé » qui tourne (sinon : fixe)
  contradiction: 1,   // écran noir et blanc qui tremble
  traces: 1,          // traces de combat (sang, impacts…) affichées chez moi (les flammes restent visibles)
  sonsExtra: 1,       // 2e son d'un coup (coup lourd, éboulement)
  animExtra: 2        // détails des animations : balles 4 et suivantes d'une rafale, souffle et onde du corps à corps
};
const perf = (k) => perfNiv() >= (PERF_SEUILS[k] ?? 0);
const perfSonsMax = () => [1, 2, 99][perfNiv()];     // sons d'attaque joués en même temps sur ce poste
// Joueurs connectés qui veulent les détails d'animation (profil « bon » ou pas choisi). Sequencer les montre toujours au MJ.
function idsAnimDetail() {
  try { return game.users.filter(u => u.active && !u.isGM && (u.getFlag(MOD, "perfNiveau") ?? "bon") === "bon").map(u => u.id); } catch (e) { return []; }
}
// Ajoute un détail d'animation réservé aux postes « bon » ; renvoie false s'il ne faut pas l'ajouter du tout
function animDetail(seq) {
  const ids = idsAnimDetail();
  const moi = game.user.isGM || perf("animExtra");
  if (!ids.length && !moi) return null;
  const e = seq.effect();
  // tous les joueurs connectés sont « bon » : pas de filtre (sinon Sequencer estompe l'effet chez ceux qui ne sont pas listés)
  let tousBon = false;
  try { tousBon = game.users.filter(u => u.active && !u.isGM).every(u => ids.includes(u.id)); } catch (err) {}
  if (tousBon) return e;
  // les MJ toujours dans la liste (jamais d'effet estompé chez eux), et jamais de liste vide (= tout le monde pour Sequencer)
  let mjs = []; try { mjs = game.users.filter(u => u.isGM).map(u => u.id); } catch (err) {}
  const pour = [...new Set([...ids, ...mjs, ...(perf("animExtra") || game.user.isGM ? [game.user.id] : [])])];
  try { if (pour.length) e.forUsers(pour); } catch (err) {}
  return e;
}
// Retire les flous d'un dessin (auras, ombres) sur les postes faibles et moyens
function sansFlou(o) {
  if (!o || perf("flou")) return o;
  try { if (o.filters?.length) o.filters = null; for (const c of o.children ?? []) sansFlou(c); } catch (e) {}
  return o;
}

import { EXPLICATIONS } from "./explications.js";
import { niveauEtat, blessureInfligee, modeAnimation } from "./ecran-etat.js";
import { ONGLETS_MASQUES, ongletsAMasquer, filtrerControles, CONTROLES_GARDES, aMoiDeJouer, estMonActeur, decider, etatVide, rappelPermis, lignesRappel, RAPPEL_CARTES, RAPPEL_COURT } from "./mode-simple.js";
import "./aide-joueurs.js";
import { libelles } from "./libelles.js";
import { ETAPES_TUTO, ETAPES_CHOIX_PERSO, CHAPITRES, OU_EST, construireParcours, etapeDisponible, resoudreCible } from "./tuto-etapes.js";
const TEMPORAIRES = /^(very.?)?(stymied|vulnerable)$/i;

/* ---------------- Réglages ---------------- */
Hooks.once("init", () => {
  game.settings.register(MOD, "finAuto", {
    name: "Retirer Déstabilisé / Vulnérable automatiquement",
    hint: "À la fin du prochain tour de la cible (un état posé pendant son propre tour tient jusqu'à la fin de son tour suivant).",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "annonce", {
    name: "Annoncer le retrait dans le chat",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "bandeau", {
    name: "Afficher le bandeau des états",
    hint: "Quand tu cliques sur ton jeton : ses états actifs, en grand, avec une ligne d'explication.",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => rafraichir()
  });
  game.settings.register(MOD, "duree", {
    name: "Fermeture automatique du bandeau (secondes)",
    hint: "0 = le bandeau reste affiché. Survoler le bandeau avec la souris le garde ouvert.",
    scope: "client", config: true, type: Number, default: 5,
    range: { min: 0, max: 30, step: 1 }
  });
  game.settings.register(MOD, "taille", {
    name: "Taille des icônes du bandeau (pixels)",
    scope: "client", config: true, type: Number, default: 40,
    range: { min: 24, max: 80, step: 4 }, onChange: () => rafraichir()
  });
});

/* ---------------- 1) Fin automatique ---------------- */
function estResponsable() {
  const gms = game.users.filter(u => u.isGM && u.active).sort((a, b) => a.id.localeCompare(b.id));
  return gms[0]?.id === game.user.id;
}
function statutsDe(effet) { return [...(effet.statuses ?? [])]; }
function estTemporaire(effet) { return statutsDe(effet).some(s => TEMPORAIRES.test(s)); }

// Quand un état temporaire est posé, on note le tour en cours
Hooks.on("createActiveEffect", async (effet) => {
  if (!estResponsable() || !estTemporaire(effet)) return;
  const combat = game.combat;
  if (!combat?.started) return;
  await effet.setFlag(MOD, "pose", { round: combat.round, combatantId: combat.combatant?.id ?? null });
});

// Quand le tour change, on nettoie le combattant qui vient de finir
Hooks.on("updateCombat", async (combat, changes) => {
  if (!estResponsable() || !game.settings.get(MOD, "finAuto")) return;
  if (!("turn" in changes) && !("round" in changes)) return;
  const prev = combat.previous;
  if (!prev?.combatantId) return;
  const combattant = combat.combatants.get(prev.combatantId);
  const actor = combattant?.actor;
  if (!actor) return;

  const aRetirer = actor.effects.filter(e => {
    if (!estTemporaire(e)) return false;
    const pose = e.getFlag(MOD, "pose");
    // Posé pendant son propre tour, ce round-ci : il tient jusqu'à son tour suivant
    if (pose && pose.round === prev.round && pose.combatantId === prev.combatantId) return false;
    return true;
  });
  if (!aRetirer.length) return;

  const noms = aRetirer.map(e => nomEtat(e)).join(", ");
  await actor.deleteEmbeddedDocuments("ActiveEffect", aRetirer.map(e => e.id));
  if (game.settings.get(MOD, "annonce")) {
    ChatMessage.create({ content: `<p>Fin du tour de <b>${combattant.name}</b> : ${noms} retiré.</p>` });
  }
});

/* ---------------- 2) Bandeau des états ---------------- */
const norm = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function infoEtat(effet) {
  const ids = statutsDe(effet);
  const nom = norm(game.i18n.localize(effet.name ?? ""));
  return EXPLICATIONS.find(x => ids.some(s => x.id.test(s)))
      ?? EXPLICATIONS.find(x => x.noms.includes(nom)) ?? null;
}
function nomEtat(effet) {
  return infoEtat(effet)?.nom ?? effet.name ?? "État";
}

function jetonSurveille() {
  const controle = canvas?.tokens?.controlled?.[0];
  if (controle) return controle;
  const c = game.combat?.combatant;
  return c?.token?.object ?? null;
}

function rafraichir() {
  let div = document.getElementById("torg-etats");
  if (!div) {
    div = document.createElement("div");
    div.id = "torg-etats";
    document.body.appendChild(div);
  }
  if (!game.settings.get(MOD, "bandeau")) return div.classList.add("cache");

  const token = jetonSurveille();
  const actor = token?.actor;
  const effets = actor ? actor.effects.filter(e => !e.disabled && statutsDe(e).length) : [];
  if (!effets.length) return div.classList.add("cache");

  const taille = game.settings.get(MOD, "taille");
  const lignes = effets.map(e => {
    const info = infoEtat(e);
    const nom = foundry.utils.escapeHTML(info?.nom ?? game.i18n.localize(e.name ?? "État"));
    const cle = statutsDe(e).map(id => `torgeternity.statusEffects.description.${id}`).find(k => game.i18n.has(k));
    const texte = info?.txt || (cle ? game.i18n.localize(cle) : "Explication à compléter (voir le livre de base).");
    const expl = `<div class="te-expl">${foundry.utils.escapeHTML(texte)}</div>`;
    return `<div class="te-ligne"><img src="${e.img}" width="${taille}" height="${taille}">
      <div><div class="te-nom">${nom}</div>${expl}</div></div>`;
  }).join("");
  div.innerHTML = `<div class="te-titre">${foundry.utils.escapeHTML(token.name)}</div>${lignes}`;
  div.classList.remove("cache");
  lancerMinuteur(div);
}

let minuteur = null;
function lancerMinuteur(div) {
  clearTimeout(minuteur);
  const duree = game.settings.get(MOD, "duree");
  if (!duree) return;
  if (!div.dataset.survol) {
    div.dataset.survol = "1";
    div.addEventListener("mouseenter", () => clearTimeout(minuteur));
    div.addEventListener("mouseleave", () => lancerMinuteur(div));
  }
  minuteur = setTimeout(() => div.classList.add("cache"), duree * 1000);
}

const rafraichirPlusTard = foundry.utils.debounce(rafraichir, 100);
for (const h of ["canvasReady", "controlToken", "updateCombat", "deleteCombat",
                 "createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
  Hooks.on(h, () => rafraichirPlusTard());
}

/* ---------------- 3) Palette d'états rapides (MJ) ---------------- */
// Chaque entrée : le nom affiché dans Foundry (en français ou en anglais), plus une piste
// sur l'identifiant interne au cas où le nom ne correspondrait pas. "|" = séparateur de groupe.
const LISTE_DEFAUT = "Déstabilisé, Très déstabilisé, Vulnérable, Très vulnérable, |, Déconnecté, Défaillance, Entravé, Pénombre, Sombre, Noir complet, Au sol, Neutralisé, Inconscient, Aveugle";
const PISTES = {
  "destabilise": /^stymied$/i, "tres destabilise": /very.?stymied/i,
  "vulnerable": /^vulnerable$/i, "tres vulnerable": /very.?vulnerable/i,
  "deconnecte": /disconnect/i, "au sol": /prone/i, "inconscient": /unconscious/i,
  "aveugle": /blind/i, "penombre": /^dim/i, "sombre": /^dark$/i, "noir complet": /pitch|black/i
};
// Les versions "Très" remplacent la version simple, et inversement
const EXCLUSIFS = [[/^stymied$/i, /very.?stymied/i], [/^vulnerable$/i, /very.?vulnerable/i]];

Hooks.once("init", () => {
  game.settings.register(MOD, "palettePos", { scope: "client", config: false, type: Object, default: {} });
  game.settings.register(MOD, "palette", {
    name: "Afficher la palette d'états rapides",
    hint: "Boutons à gauche de l'écran : sélectionne un ou plusieurs jetons, puis clique sur un état pour le poser ou l'enlever. Molette : faire défiler ; poignée du bas : changer la hauteur ; « – » : réduire.",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => dessinerPalette()
  });
  game.settings.register(MOD, "liste", {
    name: "États de la palette",
    hint: "Noms séparés par des virgules, « | » pour un séparateur. Le bouton « ? » de la palette liste les noms disponibles dans le chat.",
    scope: "world", config: true, type: String, default: LISTE_DEFAUT, onChange: () => dessinerPalette()
  });
});

const normaliser = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const nomStatut = (e) => game.i18n.localize(e.name ?? e.label ?? e.id ?? "");

function trouverStatut(nom) {
  const n = normaliser(nom);
  const tous = CONFIG.statusEffects;
  let s = tous.find(e => normaliser(nomStatut(e)) === n || normaliser(e.id) === n);
  if (!s && PISTES[n]) s = tous.find(e => PISTES[n].test(e.id ?? ""));
  return s ?? null;
}

/* Palette compacte : les états principaux visibles (Déstabilisé… Très vulnérable, Déconnecté), le reste en
   défilant à la molette. Hauteur réglable par la poignée du bas, « – » pour la réduire à sa poignée.
   Aussi pour les joueurs (ils ne peuvent changer que leurs propres jetons). Place et taille mémorisées par joueur. */
function dessinerPalette() {
  let div = document.getElementById("torg-palette");
  if (!div) { div = document.createElement("div"); div.id = "torg-palette"; document.body.appendChild(div); }
  if (!game.settings.get(MOD, "palette")) return div.classList.add("cache");
  div.classList.remove("cache");
  const pos = game.settings.get(MOD, "palettePos") ?? {};
  div.classList.toggle("reduite", !!pos.reduite);

  const entrees = game.settings.get(MOD, "liste").split(",").map(t => t.trim()).filter(Boolean);
  div.innerHTML = "";
  // Poignée : glisser pour déplacer la palette, double-clic pour la remettre à sa place ; « – » pour la réduire
  const poignee = document.createElement("div");
  poignee.className = "tp-poignee";
  poignee.dataset.tooltip = "Glisser pour déplacer · double-clic : remettre à sa place";
  poignee.innerHTML = '<i class="fa-solid fa-grip-lines"></i><a class="tp-reduire" data-tooltip="Réduire / déplier"><i class="fa-solid fa-minus"></i></a>';
  poignee.querySelector(".tp-reduire").addEventListener("click", async (ev) => {
    ev.stopPropagation();
    const p = game.settings.get(MOD, "palettePos") ?? {};
    await game.settings.set(MOD, "palettePos", { ...p, reduite: !p.reduite }); div.classList.toggle("reduite", !p.reduite); placerPalette();
  });
  poignee.addEventListener("pointerdown", (ev) => {
    if (ev.target.closest(".tp-reduire")) return;
    ev.preventDefault();
    const r = div.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
    const bouger = (e) => {
      div.style.left = `${Math.max(0, Math.min(window.innerWidth - div.offsetWidth, e.clientX - dx))}px`;
      div.style.top = `${Math.max(0, Math.min(window.innerHeight - div.offsetHeight, e.clientY - dy))}px`;
    };
    const lacher = () => {
      window.removeEventListener("pointermove", bouger); window.removeEventListener("pointerup", lacher);
      const p = game.settings.get(MOD, "palettePos") ?? {};
      game.settings.set(MOD, "palettePos", { ...p, left: parseInt(div.style.left), top: parseInt(div.style.top) });
    };
    window.addEventListener("pointermove", bouger); window.addEventListener("pointerup", lacher);
  });
  poignee.addEventListener("dblclick", async (ev) => { if (ev.target.closest(".tp-reduire")) return; const p = game.settings.get(MOD, "palettePos") ?? {}; await game.settings.set(MOD, "palettePos", { hauteur: p.hauteur, reduite: p.reduite }); placerPalette(); });
  div.appendChild(poignee);
  const liste = document.createElement("div"); liste.className = "tp-liste";
  for (const nom of entrees) {
    if (nom === "|") { const sep = document.createElement("div"); sep.className = "tp-sep"; liste.appendChild(sep); continue; }
    const statut = trouverStatut(nom);
    const b = document.createElement("button");
    b.type = "button";
    if (statut) {
      b.dataset.statut = statut.id;
      b.dataset.tooltip = nomStatut(statut);
      const img = document.createElement("img"); img.src = statut.img ?? statut.icon; b.appendChild(img);
      b.addEventListener("click", () => basculer(statut.id));
    } else {
      b.className = "introuvable";
      b.dataset.tooltip = `« ${nom} » introuvable : clique sur ? pour voir les noms exacts`;
      b.textContent = "?";
    }
    liste.appendChild(b);
  }
  const aide = document.createElement("button");
  aide.type = "button"; aide.className = "tp-aide"; aide.textContent = "?";
  aide.dataset.tooltip = "Lister dans le chat les noms d'états disponibles";
  aide.addEventListener("click", listerStatuts);
  liste.appendChild(aide);
  div.appendChild(liste);
  // Hauteur : par défaut jusqu'à « Déconnecté » (le premier bouton après le séparateur) ; réglable par la poignée du bas
  const bas = document.createElement("div"); bas.className = "tp-hauteur"; bas.dataset.tooltip = "Glisser pour changer la hauteur · double-clic : hauteur d'origine";
  bas.addEventListener("pointerdown", (ev) => {
    ev.preventDefault(); const y0 = ev.clientY, h0 = liste.clientHeight;
    const bouger = (e) => { liste.style.maxHeight = `${Math.max(40, Math.min(window.innerHeight - 120, h0 + e.clientY - y0))}px`; };
    const lacher = () => {
      window.removeEventListener("pointermove", bouger); window.removeEventListener("pointerup", lacher);
      const p = game.settings.get(MOD, "palettePos") ?? {}; game.settings.set(MOD, "palettePos", { ...p, hauteur: liste.clientHeight });
    };
    window.addEventListener("pointermove", bouger); window.addEventListener("pointerup", lacher);
  });
  bas.addEventListener("dblclick", async () => { const p = game.settings.get(MOD, "palettePos") ?? {}; delete p.hauteur; await game.settings.set(MOD, "palettePos", p); hauteurPalette(); });
  div.appendChild(bas);
  hauteurPalette();
  placerPalette();
  marquerActifs();
}
function hauteurPalette() {
  const div = document.getElementById("torg-palette"), liste = div?.querySelector(".tp-liste"); if (!liste) return;
  const h = (game.settings.get(MOD, "palettePos") ?? {}).hauteur;
  if (Number.isFinite(h)) { liste.style.maxHeight = `${h}px`; return; }
  const sep = liste.querySelector(".tp-sep"), apres = sep?.nextElementSibling;
  const cible = apres ?? liste.children[Math.min(4, liste.children.length - 1)];
  liste.style.maxHeight = cible ? `${cible.offsetTop - liste.offsetTop + cible.offsetHeight + 2}px` : "";
}

function placerPalette() {
  const div = document.getElementById("torg-palette");
  if (!div) return;
  hauteurPalette();   // hauteur voulue d'abord ; raccourcie ensuite si elle recouvre un bouton
  const pos = game.settings.get(MOD, "palettePos") ?? {};
  if (Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
    div.style.left = `${Math.max(0, Math.min(window.innerWidth - div.offsetWidth, pos.left))}px`;
    div.style.top = `${Math.max(0, Math.min(window.innerHeight - div.offsetHeight, pos.top))}px`;
  } else {
    const ctrl = document.querySelector("#scene-controls") ?? document.querySelector("#controls");
    if (!ctrl) return;
    const r = ctrl.getBoundingClientRect();
    div.style.top = `${Math.max(10, Math.round(r.bottom + 10))}px`;   // sous les outils, jamais remontée dessus
    div.style.left = `${Math.round(r.left)}px`;
  }
  eviterRecouvrement(div);
}
/* La palette ne recouvre jamais un bouton : si elle descend sur la liste des joueurs (et les boutons dorés
   « Ma fiche », 🎓, 🆘… rangés dedans) ou sur la barre de raccourcis, sa liste est raccourcie (on fait défiler
   à la molette). */
function eviterRecouvrement(div) {
  const liste = div?.querySelector(".tp-liste");
  if (!liste || div.classList.contains("cache")) return;
  const r = div.getBoundingClientRect();
  let limite = window.innerHeight - 8;
  for (const sel of ["#players", "#te-boutons-joueur", "#hotbar", "#hotbar-controls-left"]) {
    const o = document.querySelector(sel)?.getBoundingClientRect();
    if (!o?.width || !o?.height) continue;
    if (o.left < r.right && o.right > r.left && o.bottom > r.top && o.top > r.top) limite = Math.min(limite, o.top - 8);
  }
  if (r.bottom > limite) liste.style.maxHeight = `${Math.max(40, Math.floor(liste.clientHeight - (r.bottom - limite)))}px`;
}

function acteursSelectionnes() {
  return (canvas?.tokens?.controlled ?? []).map(t => t.actor).filter(Boolean);
}

async function basculer(id) {
  const acteurs = acteursSelectionnes();
  if (!acteurs.length) return ui.notifications.warn("Sélectionne d'abord un ou plusieurs jetons.");
  // Si au moins un jeton n'a pas l'état, on le pose partout ; sinon on l'enlève partout
  const poser = acteurs.some(a => !a.statuses?.has(id));
  const exclusif = EXCLUSIFS.find(([a, b]) => a.test(id) || b.test(id));
  for (const acteur of acteurs) {
    if (poser && exclusif) {
      for (const re of exclusif) {
        for (const autre of [...(acteur.statuses ?? [])]) {
          if (autre !== id && re.test(autre)) await acteur.toggleStatusEffect(autre, { active: false });
        }
      }
    }
    await acteur.toggleStatusEffect(id, { active: poser });
  }
  marquerActifs();
}

function marquerActifs() {
  const div = document.getElementById("torg-palette");
  if (!div) return;
  const acteurs = acteursSelectionnes();
  div.querySelectorAll("button[data-statut]").forEach(b => {
    const id = b.dataset.statut;
    b.classList.toggle("actif", acteurs.length > 0 && acteurs.every(a => a.statuses?.has(id)));
  });
}

function listerStatuts() {
  const lignes = CONFIG.statusEffects.map(e => `<li>${foundry.utils.escapeHTML(nomStatut(e))} <i>(${e.id})</i></li>`).join("");
  ChatMessage.create({ content: `<p><b>États disponibles</b></p><ul>${lignes}</ul>`, whisper: [game.user.id] });
}

Hooks.on("ready", () => { console.log("torg-etats | v1.18 chargé, MJ :", game.user.isGM); dessinerPalette(); });
Hooks.on("canvasReady", dessinerPalette);
Hooks.on("renderSceneControls", () => setTimeout(placerPalette, 50));
Hooks.on("renderPlayers", () => setTimeout(placerPalette, 100));   // la liste des joueurs (et ses boutons) change de taille
Hooks.on("renderHotbar", () => setTimeout(placerPalette, 100));
window.addEventListener("resize", () => placerPalette());
const marquerPlusTard = foundry.utils.debounce(marquerActifs, 100);
for (const h of ["controlToken", "createActiveEffect", "deleteActiveEffect", "updateActiveEffect"]) {
  Hooks.on(h, () => marquerPlusTard());
}

/* ---------------- 4) Menu du clic droit plus lisible et sans clic raté ---------------- */
Hooks.once("init", () => {
  game.settings.register(MOD, "hudTaille", {
    name: "Menu du clic droit : taille minimale",
    hint: "Garde le menu du jeton lisible même quand la vue est très dézoomée (1 = taille normale de Foundry).",
    scope: "client", config: true, type: Number, default: 1, range: { min: 0.6, max: 1.6, step: 0.1 }
  });
  game.settings.register(MOD, "hudAgrandir", {
    name: "Menu du clic droit : agrandir quand on dézoome",
    hint: "Décoche si le menu ne tombe pas bien autour du jeton.",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "hudLisible", {
    name: "Menu du clic droit : états en grand avec leur nom",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: (v) => document.body.classList.toggle("te-hud-lisible", v)
  });
  game.settings.register(MOD, "hudProtege", {
    name: "Menu du clic droit : éviter les clics ratés",
    hint: "Tant que le menu est ouvert, un clic à côté ne fait que le fermer (il ne déplace ni ne sélectionne rien).",
    scope: "client", config: true, type: Boolean, default: true
  });
});

Hooks.once("ready", () => document.body.classList.toggle("te-hud-lisible", game.settings.get(MOD, "hudLisible")));

function hudOuvert() {
  const hud = canvas?.tokens?.hud;
  return !!(hud && (hud.rendered ?? hud._state > 0) && hud.object);
}

// Taille : on compense le dézoom de la carte, en agrandissant autour du centre du jeton
function ajusterTailleHud() {
  const el = document.getElementById("token-hud");
  if (!el) return;
  const zoom = canvas?.stage?.scale?.x ?? 1;
  const k = game.settings.get(MOD, "hudAgrandir") ? Math.max(1, game.settings.get(MOD, "hudTaille") / zoom) : 1;
  requestAnimationFrame(() => {
    if (k <= 1.001) { el.style.removeProperty("scale"); return; }
    el.style.setProperty("transform-origin", "50% 50%", "important");
    el.style.setProperty("scale", String(k), "important");
  });
}

// États : on ajoute le nom à côté de chaque icône
function etiqueterEtats(html) {
  if (!game.settings.get(MOD, "hudLisible")) return;
  const racine = html instanceof HTMLElement ? html : html?.[0];
  const palette = racine?.querySelector?.(".status-effects");
  if (!palette) return;
  palette.querySelectorAll(".effect-control").forEach(ic => {
    if (ic.parentElement?.classList.contains("te-etat")) return;
    const nom = ic.dataset.tooltip || ic.getAttribute("title") || ic.getAttribute("alt") || "";
    const ligne = document.createElement("div");
    ligne.className = "te-etat" + (ic.classList.contains("active") ? " active" : "");
    ic.replaceWith(ligne);
    ligne.append(ic, Object.assign(document.createElement("span"), { textContent: game.i18n.localize(nom) }));
    // Toute la ligne est cliquable
    ligne.addEventListener("click", (ev) => { if (ev.target !== ic) { ev.preventDefault(); ic.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });
    ligne.addEventListener("contextmenu", (ev) => { if (ev.target !== ic) { ev.preventDefault(); ic.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true })); } });
  });
}

Hooks.on("renderTokenHUD", (hud, html) => {
  ajusterTailleHud();
  etiqueterEtats(html);
  // La palette des états est parfois reconstruite à l'ouverture : on la ré-étiquette
  const racine = html instanceof HTMLElement ? html : html?.[0];
  racine?.querySelectorAll?.(".status-effects").forEach(p =>
    new MutationObserver(() => etiqueterEtats(racine)).observe(p, { childList: true }));
});
Hooks.on("canvasPan", () => { if (hudOuvert()) ajusterTailleHud(); });

// Clics ratés : tant que le menu est ouvert, un clic sur la carte ne fait que le fermer
window.addEventListener("pointerdown", (ev) => {
  if (!game.settings?.get(MOD, "hudProtege") || !hudOuvert()) return;
  if (ev.target?.id !== "board") return;
  if (ev.ctrlKey && ev.button === 0 && game.settings.get(MOD, "ctrlCible")) return; // laissé au Ctrl+clic de ciblage          // clic dans le menu ou l'interface : rien à faire
  ev.stopImmediatePropagation(); ev.preventDefault();
  canvas.tokens.hud.close();
}, true);


/* ---------------- 5) Ctrl+clic = cibler (plusieurs cibles à la suite) ---------------- */
Hooks.once("init", () => {
  game.settings.register(MOD, "ctrlCible", {
    name: "Ctrl+clic sur un jeton = le cibler",
    hint: "Garde Ctrl enfoncé et clique sur plusieurs jetons pour les cibler les uns après les autres. Ctrl+clic sur une cible la retire. Ne sélectionne ni ne déplace rien.",
    scope: "client", config: true, type: Boolean, default: true
  });
});

function jetonSous(ev) {
  const pt = canvas.canvasCoordinatesFromClient?.({ x: ev.clientX, y: ev.clientY }) ?? canvas.mousePosition;
  if (!pt) return null;
  const sous = canvas.tokens.placeables.filter(t => t.visible && t.bounds?.contains(pt.x, pt.y));
  // Le plus haut (dessiné en dernier) d'abord
  return sous.sort((a, b) => (b.document.sort ?? 0) - (a.document.sort ?? 0) || (b.zIndex ?? 0) - (a.zIndex ?? 0))[0] ?? null;
}

window.addEventListener("pointerdown", (ev) => {
  if (!ev.ctrlKey || ev.button !== 0 || ev.target?.id !== "board") return;
  if (!game.settings?.get(MOD, "ctrlCible") || !canvas?.ready) return;
  const jeton = jetonSous(ev);
  if (!jeton) return;
  ev.stopImmediatePropagation(); ev.preventDefault();
  jeton.setTarget(!jeton.isTargeted, { releaseOthers: false });
}, true);

/* ---------------- 6) Flèches entre l'attaquant et ses cibles ---------------- */
Hooks.once("init", () => {
  game.settings.register(MOD, "fleches", {
    name: "Flèches vers les cibles",
    hint: "Trace une flèche de ton jeton sélectionné (ou de ton personnage) vers chacune de tes cibles. Visible par toi seul.",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => dessinerFleches()
  });
});

let calqueFleches = null;
function dessinerFleches() {
  if (!canvas?.ready) return;
  if (!calqueFleches || calqueFleches.destroyed) {
    calqueFleches = new PIXI.Graphics();
    calqueFleches.eventMode = "none";
    (canvas.controls ?? canvas.stage).addChild(calqueFleches);
  }
  const g = calqueFleches;
  g.clear();
  if (!game.settings.get(MOD, "fleches")) return;
  const cibles = [...game.user.targets].filter(t => t.scene === canvas.scene || t.document?.parent === canvas.scene);
  if (!cibles.length) return;
  let sources = canvas.tokens.controlled;
  if (!sources.length && game.user.character) sources = game.user.character.getActiveTokens().filter(t => t.scene === canvas.scene || t.document?.parent === canvas.scene);
  if (!sources.length) return;
  const couleur = Number(game.user.color?.valueOf?.() ?? 0xe8c66a);
  const grille = canvas.grid.size;
  for (const s of sources) for (const c of cibles) {
    if (s === c) continue;
    const a = s.center, b = c.center;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d < 1) continue;
    const ux = dx / d, uy = dy / d;
    const rS = Math.min(s.w, s.h) / 2, rC = Math.min(c.w, c.h) / 2;
    const x1 = a.x + ux * rS, y1 = a.y + uy * rS, x2 = b.x - ux * rC, y2 = b.y - uy * rC;
    const ep = Math.max(3, grille / 18), tete = Math.max(14, grille / 4);
    // contour sombre puis trait coloré, pour rester lisible sur toutes les cartes
    for (const [w, col, al] of [[ep + 4, 0x000000, 0.55], [ep, couleur, 0.95]]) {
      g.lineStyle(w, col, al);
      g.moveTo(x1, y1); g.lineTo(x2 - ux * tete * 0.6, y2 - uy * tete * 0.6);
    }
    g.lineStyle(2, 0x000000, 0.6); g.beginFill(couleur, 0.95);
    g.drawPolygon([x2, y2, x2 - ux * tete - uy * tete * 0.55, y2 - uy * tete + ux * tete * 0.55, x2 - ux * tete + uy * tete * 0.55, y2 - uy * tete - ux * tete * 0.55]);
    g.endFill();
  }
}
const flechesPlusTard = foundry.utils.debounce(dessinerFleches, 30);
for (const h of ["canvasReady", "targetToken", "controlToken", "refreshToken", "deleteToken"]) Hooks.on(h, () => flechesPlusTard());
Hooks.on("canvasTearDown", () => { calqueFleches = null; });

/* ---------------- 7) Fenêtre d'attaque plus claire ----------------
   - Rafale : seuls les modes permis par l'arme restent cliquables (règle p.126 du livre) :
     Rafale courte -> coup par coup ou courte ; Rafale longue -> coup par coup, courte ou longue ;
     Rafale nourrie -> nourrie seulement. « Uniquement en rafale » dans la description (ex. Thompson) -> pas de coup par coup.
   - Actions multiples, cibles multiples et rafale encadrés en doré.
   - Options rares (tir précis, à outrance, à l'aveugle…) repliées dans « Options avancées ». */
Hooks.once("init", () => {
  game.settings.register(MOD, "dialogueAttaque", {
    name: "Fenêtre d'attaque simplifiée",
    hint: "Rafales impossibles barrées, réglages importants encadrés, options rares repliées.",
    scope: "client", config: true, type: Boolean, default: true
  });
});

function modesRafale(app) {
  const traits = new Set(app.test?.attackTraits ?? []);
  let item = null;
  try { item = fromUuidSync(app.test?.actor, { strict: false })?.items.get(app.test?.itemId); } catch (e) {}
  const texte = `${item?.name ?? ""} ${item?.system?.description ?? ""}`.toLowerCase();
  const rafaleSeulement = /thompson/.test(texte) || /uniquement en (mode )?rafale|au coup par coup, uniquement/.test(texte);
  const permis = new Set();
  if (traits.has("heavyBurst")) permis.add(6);
  if (traits.has("longBurst")) { permis.add(0); permis.add(2); permis.add(4); }
  if (traits.has("shortBurst")) { permis.add(0); permis.add(2); }
  // Thompson sans trait de rafale renseigné : courte ou longue (description du livre)
  if (!permis.size && /thompson/.test(texte)) { permis.add(2); permis.add(4); }
  if (!permis.size) {
    // Mains nues, armes de mêlée, attaques spéciales sans rafale : jamais de rafale
    const typeTest = String(app.test?.testType ?? "") + " " + String(app.test?.skillName ?? "");
    if (!item || ["meleeweapon", "customAttack", "missileweapon"].includes(item.type) || /unarmed|melee/i.test(typeTest)) return new Set([0]);
    const max = Number(item?.system?.ammo?.max ?? 0);
    const connue = !!item?.getFlag?.("torg-menaces", "source");
    // Arme à 1 ou 2 coups (fusil tueur, arbalète…), ou arme reconnue dans les livres sans rafale : coup par coup seulement
    if ((max > 0 && max <= 2) || connue) return new Set([0]);
    // Arme inconnue sans trait renseigné : on ne bloque rien (fiche d'objet incomplète ?)
    return null;
  }
  if (rafaleSeulement && permis.size > 1) permis.delete(0);
  return permis;
}

Hooks.on("renderTestDialog", (app, element) => {
  if (!game.settings.get(MOD, "dialogueAttaque")) return;
  const racine = element instanceof HTMLElement ? element : element?.[0];
  const form = racine?.querySelector(".test-dialog") ?? racine;
  if (!form) return;

  // 1) Rafales permises
  const radios = [...form.querySelectorAll('input[name="burstModifier"]')];
  const permis = radios.length ? modesRafale(app) : null;
  if (radios.length && permis) {
    for (const r of radios) {
      const ok = permis.has(Number(r.value));
      r.disabled = !ok;
      (r.closest("label") ?? r.parentElement)?.classList.toggle("te-interdit", !ok);
    }
    const coche = radios.find(r => r.checked);
    if (!coche || coche.disabled) {
      const mieux = radios.filter(r => !r.disabled).sort((a, b) => Number(b.value) - Number(a.value))[0];
      if (mieux) { mieux.checked = true; mieux.dispatchEvent(new Event("change", { bubbles: true })); }
    }
    if (permis.size === 1 && permis.has(0)) radios[0].closest("fieldset")?.style.setProperty("display", "none");
  }

  // 2) L'essentiel en évidence
  for (const nom of ["multiModifier", "targetsModifier", "burstModifier"]) {
    form.querySelector(`[name="${nom}"]`)?.closest("fieldset")?.classList.add("te-cle");
  }

  // 3) Options rares repliées (ouvertes d'office si l'une d'elles est utilisée)
  if (!form.querySelector("details.te-avance")) {
    const noms = ["calledShotModifier", "vitalAreaDamageModifier", "allOutFlag", "aimedFlag", "blindFireFlag", "trademark", "additionalDamage", "addBDs"];
    const blocs = new Set();
    for (const n of noms) {
      const champ = form.querySelector(`[name="${n}"]`);
      const bloc = champ?.closest("fieldset");
      if (bloc && !bloc.classList.contains("te-cle")) blocs.add(bloc);
    }
    if (blocs.size) {
      const utilise = noms.some(n => {
        const c = form.querySelector(`[name="${n}"]`);
        if (!c) return false;
        if (c.type === "checkbox") return c.checked;
        if (c.type === "radio") return Number(form.querySelector(`[name="${n}"]:checked`)?.value || 0) !== 0;
        return Number(c.value || 0) !== 0;
      });
      const det = document.createElement("details");
      det.className = "te-avance";
      det.open = utilise || app._teAvanceOuvert === true;
      det.addEventListener("toggle", () => { app._teAvanceOuvert = det.open; });
      det.innerHTML = `<summary>Options avancées (tir précis, à outrance, à l'aveugle, dégâts en plus…)</summary>`;
      const premier = [...blocs][0];
      const conteneur = premier.parentElement?.closest("fieldset") ?? premier.parentElement;
      conteneur.appendChild(det);
      for (const b of blocs) { b.style.width = "100%"; det.appendChild(b); }
    }
  }
});

/* ---------------- 8) Malus de cibles multiples recalculé quand on change ses cibles ----------------
   Fenêtre d'attaque ouverte + on ajoute ou retire une cible -> le malus (−2 par cible en plus) et la liste des cibles se mettent à jour. */
const MALUS_CIBLES = [0, 0, -2, -4, -6, -8, -10];
const recalculerCibles = foundry.utils.debounce(() => {
  if (!game.settings.get(MOD, "dialogueAttaque")) return;
  for (const app of foundry.applications.instances.values()) {
    if (!app.rendered || !app.options?.classes?.includes("test-dialog") || !app.test) continue;
    const souffle = (app.test.attackTraits ?? []).some(t => /blast/i.test(t));
    const n = game.user.targets.size;
    app.test.targetsModifier = souffle ? 0 : (MALUS_CIBLES[n] ?? -2 * (n - 1));
    app.render();
  }
}, 150);
Hooks.on("targetToken", (user) => { if (user.id === game.user.id) recalculerCibles(); });

/* ---------------- 9) Bulles d'aide des options avancées (d'après le livre de base) ---------------- */
const AIDES_OPTIONS = {
  allOutFlag: "Attaque totale (mêlée ou mains nues) : +4 à l'attaque, mais tu es Très vulnérable (+4 contre toi) jusqu'à la fin de ton prochain tour.",
  aimedFlag: "Visée (arme à distance) : seulement si tu as passé ton tour précédent à viser (actions simples et marche autorisées, pas de course ni d'action normale). +4 à l'attaque.",
  blindFireFlag: "Tir au jugé (p.126) : tu ripostes sans voir le tireur, en te guidant au bruit ou à l'éclair du tir : −6. Sans aucune idée d'où vient le tir, la riposte échoue d'office.",
  trademark: "Arme de prédilection (Atout, Prouesses) : avec cette arme, tu peux relancer les 1 de tes dés bonus de dommages. Ne vaut que pour l'arme choisie : la case se coche toute seule si l'arme porte le trait « Arme de prédilection »."
};

Hooks.on("renderTestDialog", (app, element) => {
  if (!game.settings.get(MOD, "dialogueAttaque")) return;
  const racine = element instanceof HTMLElement ? element : element?.[0];
  if (!racine) return;
  for (const [nom, aide] of Object.entries(AIDES_OPTIONS)) {
    const champ = racine.querySelector(`input[name="${nom}"]`);
    if (!champ) continue;
    champ.dataset.tooltip = aide;
    const label = champ.closest("label");
    if (label) { label.dataset.tooltip = aide; label.dataset.tooltipDirection = "UP"; label.style.cursor = "help"; }
  }
  // Arme de prédilection : réservée à l'arme qui porte ce trait, plus de case cochée « au hasard »
  const marque = racine.querySelector('input[name="trademark"]');
  if (marque) {
    const aLeTrait = (app.test?.attackTraits ?? []).includes("trademark");
    marque.checked = aLeTrait;
    marque.disabled = true;
    const lb = marque.closest("label");
    if (lb) lb.style.opacity = aLeTrait ? "1" : "0.45";
  }
});

/* ---------------- 10) Munitions bien visibles ----------------
   - Fiche de personnage : un compteur coloré (vert / orange / rouge) à côté de chaque arme à munitions,
     et une vraie icône de rechargement à la place de la « cible ».
   - Fenêtre d'attaque : le chargeur de l'arme en grand, en haut à droite. */
Hooks.once("init", () => {
  game.settings.register(MOD, "munitions", {
    name: "Munitions bien visibles",
    hint: "Compteur sur la fiche et dans la fenêtre d'attaque, icône de rechargement plus claire.",
    scope: "client", config: true, type: Boolean, default: true
  });
});

const BALLE = `<svg viewBox="0 0 12 20" aria-hidden="true"><path d="M6 0C3 3 2 6 2 9v3h8V9c0-3-1-6-4-9z" fill="currentColor"/><rect x="1.5" y="13" width="9" height="7" rx="1" fill="currentColor" opacity=".75"/></svg>`;
function infoMunitions(item) {
  const a = item?.system?.ammo;
  const max = Number(a?.max ?? 0);
  if (!a || !max) return null;
  const val = Math.max(0, Number(a.value ?? 0));
  const niveau = val <= 0 ? "vide" : (val / max <= 0.34 ? "bas" : "");
  return { val, max, niveau };
}

function decorerFiche(app, element) {
  if (!game.settings.get(MOD, "munitions")) return;
  const racine = element instanceof HTMLElement ? element : element?.[0];
  const acteur = app.document ?? app.actor;
  if (!racine || !acteur?.items) return;
  // Icône de rechargement plus parlante
  racine.querySelectorAll("i.reload-weapon").forEach(i => {
    i.classList.remove("fa-bullseye"); i.classList.add("fa-rotate-right");
  });
  // Icône d'attaque selon le type d'arme, à la place du dé
  racine.querySelectorAll("li[data-item-id] i.fa-dice-d20").forEach(i => {
    if (!i.closest(".item-attackRoll")) return;
    const item = acteur.items.get(i.closest("li[data-item-id]").dataset.itemId);
    const icone = { firearm: "fa-gun", heavyweapon: "fa-gun", missileweapon: "fa-crosshairs", meleeweapon: "fa-khanda" }[item?.type] ?? "fa-hand-fist";
    i.classList.remove("fa-dice-d20", "fas"); i.classList.add("fa-solid", icone);
  });
  // Compteur à côté du nom de chaque arme
  racine.querySelectorAll("li[data-item-id]").forEach(li => {
    const item = acteur.items.get(li.dataset.itemId);
    const m = infoMunitions(item);
    const nom = li.querySelector(".item-name");
    if (!m || !nom || nom.querySelector(".te-mun")) return;
    const pastille = document.createElement("span");
    pastille.className = `te-mun ${m.niveau}`;
    pastille.dataset.tooltip = m.val ? `Munitions : ${m.val} sur ${m.max}` : "Chargeur vide : recharge (icône ↻)";
    pastille.innerHTML = `${BALLE}${m.val}/${m.max}`;
    nom.appendChild(pastille);
  });
}
Hooks.on("renderActorSheetV2", decorerFiche);
Hooks.on("renderActorSheet", decorerFiche);

Hooks.on("renderTestDialog", (app, element) => {
  if (!game.settings.get(MOD, "munitions")) return;
  const racine = element instanceof HTMLElement ? element : element?.[0];
  if (!racine || racine.querySelector(".te-mun-pied")) return;
  let item = null;
  try { item = fromUuidSync(app.test?.actor, { strict: false })?.items.get(app.test?.itemId); } catch (e) {}
  const m = infoMunitions(item);
  if (!m) return;
  const boite = document.createElement("div");
  boite.className = `te-mun-pied ${m.niveau}`;
  boite.innerHTML = `${BALLE}<span>${m.val}<small> / ${m.max}</small></span>`;
  boite.dataset.tooltip = m.val ? "Munitions dans le chargeur" : "Chargeur vide : recharge depuis la fiche (icône ↻)";
  // En bas à droite, à côté du bouton « Lancer », qui se rétrécit pour lui faire de la place
  const pied = racine.querySelector("footer.form-footer, footer");
  if (pied) { pied.classList.add("te-pied-mun"); pied.appendChild(boite); }
  else racine.querySelector(".window-content")?.appendChild(boite);
});

/* ---------------- 11) Bulles d'aide de l'attaque ciblée (livre de base, « Attaque ciblée ») ---------------- */
const AIDE_CIBLEE = "Attaque ciblée : par défaut on vise le torse. Viser une partie précise donne un malus selon sa taille. Ne se cumule pas avec le Couvert : on garde le plus fort des deux. Le MJ a le dernier mot sur ce qu'on peut viser.";
const AIDES_CIBLEE = {
  "0": "Pas d'attaque ciblée : on vise le torse.",
  "-2": "−2 : cible de la taille d'un bras ou d'une jambe (pour éviter de tuer, contourner l'armure du torse…).",
  "-4": "−4 : cible de la taille d'une main ou d'une tête. Viser la main qui tient une arme ou un objet permet de désarmer : si ça touche, la victime fait un test de Force contre les dommages pour le garder.",
  "-6": "−6 : très petite cible, comme les yeux ou les jointures d'une armure."
};
const AIDE_FATAL = "Coup fatal / zone vitale : une attaque ciblée à la tête (−4) ou sur une autre partie vitale donne +4 aux dommages. On utilise la Résistance et l'armure de la zone touchée : une tête sans casque ignore l'armure. Sans effet sur une cible sans zone vitale (statue animée…). Le MJ décide de ce qui est vital.";

Hooks.on("renderTestDialog", (app, element) => {
  if (!game.settings.get(MOD, "dialogueAttaque")) return;
  const racine = element instanceof HTMLElement ? element : element?.[0];
  if (!racine) return;
  const radios = racine.querySelectorAll('input[name="calledShotModifier"]');
  if (radios.length) {
    const bloc = radios[0].closest("fieldset");
    const legende = bloc?.querySelector("legend");
    if (legende) { legende.dataset.tooltip = AIDE_CIBLEE; legende.style.cursor = "help"; }
    radios.forEach(r => {
      const aide = AIDES_CIBLEE[String(Number(r.value))];
      if (!aide) return;
      r.dataset.tooltip = aide;
      const lb = r.closest("label");
      if (lb) { lb.dataset.tooltip = aide; lb.style.cursor = "help"; }
    });
  }
  const fatal = racine.querySelector('input[name="vitalAreaDamageModifier"]');
  if (fatal) {
    fatal.dataset.tooltip = AIDE_FATAL;
    const lb = fatal.closest("label");
    if (lb) { lb.dataset.tooltip = AIDE_FATAL; lb.style.cursor = "help"; }
  }
});

/* ---------------- 12) Bulles d'aide : dommages, dés bonus, dissimulation, couvert, portée ---------------- */
const AIDES_CIBLE = {
  additionalDamage: "Dommages additionnels : points ajoutés tels quels aux dommages de cette attaque, seulement quand un effet le prévoit (munitions spéciales, Atout, pouvoir, consigne du MJ). Sinon, laisse vide.",
  addBDs: "Dés bonus ajoutés d'avance : les Dés Bonus du niveau de succès sont déjà comptés tout seuls (Supérieur +1 DB, Spectaculaire +2 DB). N'ajoute ici que ceux donnés par un effet : carte du Destin Coup de grâce (+1 DB par carte, cumulable), certains Atouts ou pouvoirs. Un DB qui fait Éternité/6 vaut 5 et se relance.",
  concealmentModifier: "Dissimulation = la table « Couverts » du livre (p.122) : malus à l'attaque selon la part de la cible cachée. −2 Partiel (environ un tiers caché), −4 Moyen (environ la moitié), −6 Majeur (au moins les trois quarts). Vaut en mêlée comme à distance. Ne se cumule pas avec une attaque ciblée : on garde le plus fort.",
  coverModifier: "Couvert (bonus à la Résistance) : protection en plus pour la cible quand l'obstacle peut arrêter le coup (mur, porte blindée…). Le livre de base ne donne pas de valeurs : laisse 0, ou mets ce que décide le MJ.",
  rangeModifier: "Portée : calculée automatiquement d'après la distance entre ton jeton et la cible, comparée aux portées de l'arme (ex. 10/25/40). Courte : 0, Moyenne : −2, Longue : −4, Extrême (jusqu'au double de la Longue, si le MJ l'accepte) : −8. Avec plusieurs cibles, c'est la plus éloignée qui compte."
};

Hooks.on("renderTestDialog", (app, element) => {
  if (!game.settings.get(MOD, "dialogueAttaque")) return;
  const racine = element instanceof HTMLElement ? element : element?.[0];
  if (!racine) return;
  for (const [nom, aide] of Object.entries(AIDES_CIBLE)) {
    const champs = racine.querySelectorAll(`[name="${nom}"]`);
    if (!champs.length) continue;
    champs.forEach(c => { c.dataset.tooltip = aide; c.closest("label")?.setAttribute("data-tooltip", aide); });
    // Le titre du bloc et l'étiquette voisine portent aussi l'explication
    const bloc = champs[0].closest("fieldset");
    const legende = bloc?.querySelector(":scope > legend");
    const seulDansBloc = bloc && bloc.querySelectorAll("[name]").length === champs.length;
    if (legende && seulDansBloc) { legende.dataset.tooltip = aide; legende.style.cursor = "help"; }
    const etiquette = champs[0].closest("label") ?? champs[0].previousElementSibling;
    if (etiquette) { etiquette.dataset.tooltip = aide; etiquette.style.cursor = "help"; }
  }
});

/* ---------------- 13) Munitions de réserve par type d'arme ----------------
   Le système ne recharge une arme qu'avec un objet « munitions » présent sur la fiche (1 recharge = 1 unité, chargeur rempli).
   Le module donne à chaque PJ une réserve adaptée à chaque famille d'armes qu'il porte, sans toucher aux munitions qu'il a déjà :
   - Armes à feu : « Munitions génériques », environ 45 balles (Thompson 1, pistolet 3) ; armes de 6 coups ou moins : ceinture de ~30 balles.
   - Arcs et arbalètes : « Flèches (carquois) », 30 flèches.     - Frondes : « Billes de fronde », 50 billes.
   - Grenades (armes lancées à souffle) : « Grenades de réserve », 2.   - Armes lourdes (lance-flammes, lance-grenades…) : « Recharge d'arme lourde », 1.
   Couteaux, haches et autres armes lancées sans souffle : rien (on les ramasse). Explosifs type C4 : au MJ de les donner. */
const FAMILLES = {
  feu:      { nom: "Munitions génériques", desc: "Recharges standard pour toute arme à feu." },
  fleches:  { nom: "Flèches (munitions)", desc: "Flèches ou carreaux pour arc et arbalète. 1 unité = 1 flèche." },
  billes:   { nom: "Billes de fronde (munitions)", desc: "Billes ou pierres pour fronde. Faciles à retrouver après le combat." },
  grenades: { nom: "Grenades de réserve (munitions)", desc: "Une grenade de plus à lancer. 1 unité = 1 grenade." },
  lourdes:  { nom: "Recharge d'arme lourde (munitions)", desc: "Réservoir, caisse ou bande pour une arme lourde (lance-flammes, lance-grenades…)." },
  energie:  { nom: "Cellules d'énergie (munitions)", desc: "Batterie, cellule ou cartouche d'énergie pour arme à rayon, laser ou plasma (thermorayon, GWI…)." }
};
const RE_ENERGIE = /rayon|ray\b|laser|plasma|blaster|thermo|[ée]nergie|ionique|disrupt|phaser/i;
Hooks.once("init", () => {
  const reg = (cle, name, hint, def, min, max, step) => game.settings.register(MOD, cle, { name, hint, scope: "world", config: true, type: Number, default: def, range: { min, max, step } });
  game.settings.register(MOD, "munGeneriques", {
    name: "Munitions de réserve automatiques",
    hint: "Chaque PJ reçoit une réserve adaptée à chaque famille d'armes qu'il porte (s'il n'en a pas déjà). Recharger consomme 1 unité.",
    scope: "world", config: true, type: Boolean, default: true
  });
  reg("munGeneriquesQte", "Réserve : balles pour armes à chargeur", "Environ ce nombre de balles, au moins 1 recharge (45 = 1 pour une Thompson, 3 pour un pistolet).", 45, 10, 200, 5);
  reg("munCeinture", "Réserve : ceinture pour armes de 6 coups ou moins", "Fusil à 2 coups, revolver… (30 = 15 recharges pour une arme à 2 coups).", 30, 6, 100, 2);
  reg("munFleches", "Réserve : flèches dans le carquois", "", 30, 5, 100, 5);
  reg("munBilles", "Réserve : billes de fronde", "", 50, 10, 200, 10);
  reg("munGrenades", "Réserve : grenades en plus", "", 2, 0, 10, 1);
  reg("munLourdes", "Réserve : recharges d'arme lourde", "", 1, 0, 5, 1);
  reg("munEnergie", "Réserve : cellules d'énergie", "Nombre de recharges complètes pour une arme à énergie (thermorayon, laser…).", 2, 0, 10, 1);
});

function familleArme(item) {
  const max = Number(item.system?.ammo?.max ?? 0);
  if (!max) return null;
  const traits = item.system?.traits ?? new Set();
  const a = (t) => traits.has?.(t) ?? (Array.isArray(traits) && traits.includes(t));
  const nom = (item.name ?? "").toLowerCase();
  if (["firearm", "heavyweapon", "missileweapon", "energyweapon"].includes(item.type) && RE_ENERGIE.test(nom)) return "energie";
  if (item.type === "firearm") return "feu";
  if (item.type === "heavyweapon") return "lourdes";
  if (item.type === "energyweapon") return "energie";
  if (item.type === "missileweapon") {
    if (a("thrown")) return [...(traits ?? [])].some(t => /blast/i.test(t)) || /grenade/.test(nom) ? "grenades" : null;
    if (/fronde|sling/.test(nom)) return "billes";
    return "fleches";
  }
  return null;
}

function quantitePour(famille, armes) {
  const plusGros = Math.max(1, ...armes.map(i => Number(i.system?.ammo?.max ?? 1)));
  const g = (k) => game.settings.get(MOD, k);
  switch (famille) {
    case "feu": return Math.max(1, Math.round((plusGros <= 6 ? g("munCeinture") : g("munGeneriquesQte")) / plusGros));
    case "fleches": return Math.max(1, Math.round(g("munFleches") / plusGros));
    case "billes": return Math.max(1, Math.round(g("munBilles") / plusGros));
    case "grenades": return g("munGrenades");
    case "lourdes": return g("munLourdes");
    case "energie": return g("munEnergie");
  }
  return 0;
}

function donneesReserve(famille, qte) {
  const f = FAMILLES[famille];
  return {
    name: f.nom, type: "ammunition", img: "icons/svg/item-bag.svg",
    system: { quantity: qte, description: `<p>${f.desc} Chaque rechargement (icône ↻ sur la fiche) consomme 1 unité et remplit l'arme.</p>` },
    flags: { [MOD]: { generique: true, famille } }
  };
}

async function equiperMunitions(acteur) {
  if (!game.settings.get(MOD, "munGeneriques") || acteur.type !== "stormknight") return;
  const parFamille = {};
  for (const it of acteur.items) { const f = familleArme(it); if (f) (parFamille[f] ??= []).push(it); }
  const munitions = acteur.itemTypes?.ammunition ?? [];
  const aCrees = [];
  for (const [famille, armes] of Object.entries(parFamille)) {
    const dejaLa = munitions.some(m => (m.getFlag(MOD, "famille") ?? (m.getFlag(MOD, "generique") ? "feu" : null)) === famille)
      // Des munitions « maison » (non créées par le module) couvrent déjà les armes à feu
      || (famille === "feu" && munitions.some(m => !m.getFlag(MOD, "generique")));
    const qte = quantitePour(famille, armes);
    if (!dejaLa && qte > 0) aCrees.push(donneesReserve(famille, qte));
  }
  if (aCrees.length) await acteur.createEmbeddedDocuments("Item", aCrees);
}

Hooks.once("ready", async () => {
  if (!estResponsable()) return;
  try {
    // Anciennes versions : « Munitions génériques » sans famille = armes à feu
    for (const i of game.items.filter(i => i.type === "ammunition" && i.getFlag(MOD, "generique") && !i.getFlag(MOD, "famille")))
      await i.setFlag(MOD, "famille", "feu");
    // Noms à jour (« … (munitions) » pour la recherche)
    const renommer = async (i) => { const f = FAMILLES[i.getFlag(MOD, "famille")]; if (f && i.name !== f.nom) await i.update({ name: f.nom }); };
    for (const i of game.items.filter(i => i.type === "ammunition")) await renommer(i);
    for (const a of game.actors) for (const i of a.items.filter(i => i.type === "ammunition")) await renommer(i);
    for (const famille of Object.keys(FAMILLES))
      if (!game.items.find(i => i.type === "ammunition" && i.getFlag(MOD, "famille") === famille))
        await Item.create(donneesReserve(famille, 1));
    for (const a of game.actors) await equiperMunitions(a);
  } catch (e) { console.warn(`${MOD} | munitions de réserve :`, e); }
});
Hooks.on("createItem", (item) => {
  const a = item.parent;
  if (!a || a.pack || !estResponsable()) return;
  if (familleArme(item)) equiperMunitions(a);
});

/* ===== 14. Boutons « + » de l'onglet Équipement : illustration en fond ===== */
const SVG_AJOUT = (() => {
  const f = 'fill="#fff" fill-opacity=".38"', st = 'stroke="#fff" stroke-opacity=".38"';
  const svg = (c) => `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${c}</svg>`)}")`;
  return {
    epee: svg(`<g transform="rotate(45 32 32)" ${f}><polygon points="29,10 32,2 35,10 35,40 29,40"/><rect x="19" y="40" width="26" height="4" rx="2"/><rect x="30" y="44" width="4" height="12"/><circle cx="32" cy="59" r="3"/></g>`),
    arc: svg(`<path d="M20 5 Q54 32 20 59" fill="none" ${st} stroke-width="4"/><line x1="20" y1="5" x2="20" y2="59" ${st} stroke-width="1.5"/><line x1="8" y1="32" x2="54" y2="32" ${st} stroke-width="2.5"/><polygon points="53,27 62,32 53,37" ${f}/><polygon points="6,27 14,32 6,37 10,32" ${f}/>`),
    pistolet: svg(`<g ${f}><path d="M6 16 H58 V28 H6 Z"/><path d="M12 28 H32 L27 56 H10 Z"/><rect x="40" y="12" width="4" height="4"/></g><path d="M32 30 Q36 40 26 40" fill="none" ${st} stroke-width="3"/>`),
    biceps: svg(`<path ${f} d="M4 60 L4 46 C6 34 18 26 30 28 C36 29 40 32 43 35 L41 24 C39 20 39 12 43 8 L53 5 C59 4 62 10 60 16 L57 23 L60 42 C61 53 55 60 45 60 Z"/>`),
    cartouche: svg(`<g ${f}><path d="M24 25 V19 Q32 1 40 19 V25 Z"/><rect x="24" y="27" width="16" height="27" rx="1"/><rect x="22" y="55" width="20" height="5" rx="1"/></g>`)
  };
})();
const AJOUTS = [
  { types: ["meleeweapon"], re: /m[êe]l[ée]e/i, svg: "epee" },
  { types: ["missileweapon"], re: /\bjet\b/i, svg: "arc" },
  { types: ["firearm"], re: /arme [àa] feu/i, svg: "pistolet" },
  { types: ["heavyweapon"], re: /arme lourde/i, svg: "biceps" },
  { types: ["ammunition"], re: /munition/i, svg: "cartouche",
    aide: "Crée une réserve de munitions vide (nom + quantité). La quantité = nombre de recharges complètes : chaque clic sur ↻ à côté d'une arme en consomme 1 et remplit l'arme.<br>Normalement inutile : chaque PJ reçoit automatiquement une réserve adaptée à ses armes (Munitions génériques, Flèches, Cellules d'énergie… toutes suffixées « (munitions) »)." }
];
function illustrerAjouts(app, element) {
  const racine = element instanceof HTMLElement ? element : element?.[0];
  if (!racine) return;
  racine.querySelectorAll("a, button").forEach(b => {
    if (b.classList.contains("te-ajout")) return;
    const txt = (b.textContent ?? "").trim();
    if (txt.length > 40) return;
    const estAjout = /^\+/.test(txt) || b.querySelector(".fa-plus") || /create|add/i.test(b.dataset.action ?? "");
    if (!estAjout) return;
    const type = b.dataset.type ?? b.dataset.itemType;
    const def = AJOUTS.find(d => (type && d.types.includes(type)) || (!type && d.re.test(txt)));
    if (!def) return;
    b.classList.add("te-ajout");
    b.style.backgroundImage = SVG_AJOUT[def.svg];
    if (def.aide) b.dataset.tooltip = libelles(def.aide);
  });
}
Hooks.on("renderActorSheetV2", illustrerAjouts);

/* ===== 15. Barre de raccourcis remplie automatiquement pour chaque joueur ===== */
// Les raccourcis ouvrent la MÊME fenêtre de jet que la fiche (cibles, rafale, options…) : rien n'est sauté.
const INTERACTIONS = ["intimidation", "maneuver", "taunt", "trick"];
const COMPETENCES_FIXES = ["dodge", "find", "willpower"];
const COMPETENCES_EXCLUES = new Set([...INTERACTIONS, ...COMPETENCES_FIXES,
  "fireCombat", "meleeWeapons", "missileWeapons", "heavyWeapons", "energyWeapons", "unarmedCombat", "reality"]);
Hooks.once("init", () => {
  game.settings.register(MOD, "barreAuto", {
    name: "Barre de raccourcis des joueurs remplie automatiquement",
    hint: "Une seule fois par personnage, seulement dans les cases vides des pages 1 et 2 : attaques, sorts/miracles/pouvoirs (attaques d'abord), 4 interactions, Esquive, Trouver, Volonté, compétences favorites puis les 3 meilleures. Le joueur peut ensuite tout changer.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "barreArmes", {
    name: "Barre de raccourcis : ajouter aussi les armes",
    hint: "Armes et attaques spéciales en tête de barre (la fenêtre d'attaque complète s'ouvre quand même à chaque clic).",
    scope: "world", config: true, type: Boolean, default: true
  });
});
async function macroRaccourci(nom, commande, img) {
  let m = game.macros.find(x => x.name === nom && x.command === commande);
  if (!m) {
    const d = { name: nom, type: "script", command: commande, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER } };
    if (img) d.img = img;
    m = await Macro.create(d);
  }
  return m;
}
async function remplirBarre(user) {
  const acteur = user.character;
  if (!acteur || user.isGM || acteur.type !== "stormknight") return;
  if (user.getFlag(MOD, "barreV2") === acteur.id) return;
  const sk = acteur.system?.skills ?? {};
  const loc = (k) => game.i18n.localize(`torgeternity.skills.${k}`);
  const locA = (k) => game.i18n.localize(`torgeternity.attributes.${k}`);
  const cmpt = (k, inter) => [inter ? loc(k) : `${loc(k)}/${locA(sk[k].baseAttribute)}`,
    `game.torgeternity.rollSkillMacro("${k}", "${sk[k].baseAttribute}", ${inter});`];
  const objet = (it) => [it.name, `game.torgeternity.rollItemMacro("${it.name}","${it.type}");`, it.img];
  const entrees = [];
  // 1. Attaques : armes et attaques spéciales
  if (game.settings.get(MOD, "barreArmes"))
    for (const it of acteur.items.filter(i => ["meleeweapon", "missileweapon", "firearm", "heavyweapon", "customAttack"].includes(i.type))) entrees.push(objet(it));
  // 2. Pouvoirs (sorts, miracles, psionique) : ceux d'attaque d'abord
  const pouvoirs = acteur.items.filter(i => ["spell", "miracle", "psionicpower"].includes(i.type))
    .sort((x, y) => Number(!!y.system?.isAttack) - Number(!!x.system?.isAttack));
  for (const it of pouvoirs) entrees.push(objet(it));
  // 3. Interactions, Esquive, Trouver, Volonté
  for (const k of INTERACTIONS) if (sk[k]) entrees.push(cmpt(k, true));
  for (const k of COMPETENCES_FIXES) if (sk[k]) entrees.push(cmpt(k, false));
  // 4. Compétences favorites, puis les meilleures
  const autres = Object.entries(sk).filter(([k, s]) => !COMPETENCES_EXCLUES.has(k) && (s?.isFav || Number(s?.adds) > 0))
    .sort((a, b) => (Number(!!b[1].isFav) - Number(!!a[1].isFav)) || (Number(b[1].adds) - Number(a[1].adds)));
  const favs = autres.filter(([, s]) => s?.isFav).map(([k]) => k);
  const meilleures = autres.filter(([, s]) => !s?.isFav).slice(0, 3).map(([k]) => k);
  for (const k of [...favs, ...meilleures]) entrees.push(cmpt(k, false));
  // Cases libres des pages 1 et 2, sans doublon
  const barre = user.hotbar ?? {};
  const dejaLa = new Set(Object.values(barre).filter(id => game.macros.get(id)));
  const libres = [];
  for (let s = 1; s <= 20; s++) if (!barre[s] || !game.macros.get(barre[s])) libres.push(s);
  const maj = {};
  for (const [nom, cmd, img] of entrees) {
    const m = await macroRaccourci(nom, cmd, img);
    if (dejaLa.has(m.id)) continue;
    const slot = libres.shift();
    if (!slot) break;
    maj[`hotbar.${slot}`] = m.id; dejaLa.add(m.id);
  }
  maj[`flags.${MOD}.barreV2`] = acteur.id;
  await user.update(maj);
}
async function remplirToutesBarres() {
  if (!game.user.isGM || !game.settings.get(MOD, "barreAuto")) return;
  if (game.users.activeGM && game.users.activeGM !== game.user) return;
  for (const u of game.users) { try { await remplirBarre(u); } catch (e) { console.warn(`${MOD} | barre de ${u.name}`, e); } }
}
Hooks.once("ready", remplirToutesBarres);
Hooks.on("updateUser", (u, ch) => { if ("character" in ch) remplirToutesBarres(); });

/* ===== 16. Cartes : main en éventail par défaut + « poser une carte dans ta Réserve ? » en fin de tour ===== */
Hooks.once("init", () => {
  game.settings.register(MOD, "mainEventail", {
    name: "Mains de cartes en éventail par défaut",
    hint: "Active l'affichage « réaliste » du système (cartes en éventail, Réserve à côté) sur toutes les mains qui ne l'ont jamais réglé. Chacun peut le décocher dans l'en-tête de sa main.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "tailleCartes", {
    name: "Taille des cartes en éventail",
    hint: "Largeur d'une carte en pixels (la hauteur suit). 240 ≈ une carte réelle sur un écran de PC. Réglage propre à chaque joueur.",
    scope: "client", config: true, type: Number, default: 240, range: { min: 140, max: 420, step: 10 },
    onChange: () => Object.values(ui.windows ?? {}).concat([...(foundry.applications.instances?.values?.() ?? [])])
      .forEach(a => { if (a?.element?.classList?.contains?.("te-main-eventail")) a.render(); })
  });
  game.settings.register(MOD, "reserveFinTour", {
    name: "Fin de tour : proposer de poser une carte dans la Réserve",
    hint: "Quand un Chevalier des Tempêtes termine son tour, son joueur voit sa main et peut poser une carte dans sa Réserve d'Action (règle : une carte à la fin de chaque tour).",
    scope: "world", config: true, type: Boolean, default: true
  });
});
Hooks.once("ready", async () => {
  if (!estResponsable() || !game.settings.get(MOD, "mainEventail")) return;
  for (const main of game.cards.filter(c => c.type === "hand"))
    if (main.getFlag("torgeternity", "lifelike") === undefined) await main.setFlag("torgeternity", "lifelike", true);
});
Hooks.on("createCards", (main) => {
  if (main.type === "hand" && estResponsable() && game.settings.get(MOD, "mainEventail")
      && main.getFlag("torgeternity", "lifelike") === undefined) main.setFlag("torgeternity", "lifelike", true);
});

function destinataireReserve(acteur, auteurId) {
  const joueurs = game.users.filter(u => u.active && !u.isGM && (u.character === acteur || acteur.testUserPermission(u, "OWNER")));
  const titulaire = joueurs.find(u => u.character === acteur) ?? joueurs[0];
  return titulaire ?? game.users.get(auteurId);
}
// Fin du tour : on ouvre la VRAIE main (éventail, taille réglable) avec un bandeau et un bouton par carte
async function proposerReserve(acteur) {
  const main = acteur.getDefaultHand?.();
  if (!main || !main.cards.some(c => !c.system?.pooled)) return;
  const feuille = main.sheet;
  feuille._teFinTour = acteur.id;
  await feuille.render({ force: true });
  feuille.bringToFront?.();
}
async function poserEnReserve(main, carte) {
  const acteur = game.actors.get(main.sheet._teFinTour) ?? game.user.character;
  main.sheet._teFinTour = null;
  await carte.update({ "system.pooled": true });
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: acteur }),
    content: `<p><b>${acteur?.name ?? game.user.name}</b> pose <b>${carte.name}</b> dans sa Réserve.</p><img src="${carte.img}" style="max-width:120px;border:none">` });
}
function bandeauFinTour(app, racine) {
  const main = app.document;
  racine.querySelector(".te-fin-tour")?.remove();
  racine.querySelectorAll(".te-poser").forEach(b => b.remove());
  racine.classList.toggle("te-fin-tour-actif", !!(app._teFinTour && main?.cards));
  if (!app._teFinTour || !main?.cards) return;
  const bandeau = document.createElement("div");
  bandeau.className = "te-fin-tour";
  bandeau.innerHTML = `<b>Fin du tour</b> : pose une carte dans ta Réserve d'Action ? Clique sur « Poser » sous la carte choisie.
    <button type="button" class="te-pas-cette-fois"><i class="fa-solid fa-xmark"></i> Pas ce tour-ci</button>`;
  bandeau.querySelector("button").addEventListener("click", () => { app._teFinTour = null; app.render(); });
  (racine.querySelector(".window-content") ?? racine).prepend(bandeau);
  racine.querySelectorAll("li.card[data-card-id]").forEach(li => {
    const carte = main.cards.get(li.dataset.cardId);
    if (!carte || carte.system?.pooled) return;
    const bouton = document.createElement("button");
    bouton.type = "button"; bouton.className = "te-poser";
    bouton.innerHTML = `<i class="fa-solid fa-layer-group"></i> Poser`;
    bouton.addEventListener("click", (ev) => { ev.stopPropagation(); ev.preventDefault(); poserEnReserve(main, carte); });
    li.appendChild(bouton);
  });
}
Hooks.on("updateCombatant", (combattant, changes, options, auteurId) => {
  if (foundry.utils.getProperty(changes, "system.turnTaken") !== true) return;
  if (!game.settings.get(MOD, "reserveFinTour")) return;
  const acteur = combattant.actor;
  if (!acteur || acteur.type !== "stormknight") return;
  if (destinataireReserve(acteur, auteurId)?.id !== game.user.id) return;
  proposerReserve(acteur);
});

/* ===== 17. Onglet « Aide de jeu » sur la fiche des Chevaliers des Tempêtes ===== */
Hooks.once("init", () => {
  game.settings.register(MOD, "ongletAide", {
    name: "Onglet « Aide de jeu » sur les fiches de personnage",
    hint: "Ajoute un onglet de règles rapides (test, round, Possibilités, cartes, attaques, interactions, défenses, dommages, Contradictions). Recharger la page après modification.",
    scope: "world", config: true, type: Boolean, default: true, requiresReload: true
  });
});
Hooks.once("setup", () => {
  if (!game.settings.get(MOD, "ongletAide")) return;
  const entree = Object.values(CONFIG.Actor.sheetClasses?.stormknight ?? {}).find(s => s.cls?.TABS?.stormknight);
  const cls = entree?.cls;
  if (!cls) return console.warn(`${MOD} | fiche des Chevaliers des Tempêtes introuvable : pas d'onglet d'aide`);
  cls.PARTS.teAide = { template: `modules/${MOD}/templates/aide.hbs`, scrollable: [""] };
  const onglets = cls.TABS.stormknight.tabs;
  if (!onglets.some(t => t.id === "teAide")) onglets.push({ id: "teAide", label: "Aide de jeu", icon: "fa-solid fa-circle-question" });
  const avant = cls.prototype._configureRenderOptions;
  cls.prototype._configureRenderOptions = function (options) {
    avant.call(this, options);
    if (this.actor?.type === "stormknight" && Array.isArray(options.parts) && options.parts.includes("tabs") && !options.parts.includes("teAide"))
      options.parts.push("teAide");
  };
});

/* ===== 18. Recharge « forcée » (Maj+clic sur ↻) : le MJ est prévenu ===== */
// Le système recharge déjà sans consommer de munitions avec Maj+clic (bouclier lancé, arme récupérable…).
function prevenirRechargeForcee(app, element) {
  const racine = element instanceof HTMLElement ? element : element?.[0];
  const acteur = app.document ?? app.actor;
  if (!racine || !acteur) return;
  racine.querySelectorAll('[data-action="reloadWeapon"]').forEach(b => {
    if (b.dataset.teForce) return;
    b.dataset.teForce = "1";
    b.dataset.tooltip = "Clic : recharger (consomme 1 recharge de la réserve).<br>Maj+clic : recharger <b>sans munitions</b> (bouclier lancé, arme récupérée…) — le MJ est prévenu.";
    b.addEventListener("click", (ev) => {
      if (!ev.shiftKey) return;
      const it = acteur.items.get(b.closest("[data-item-id]")?.dataset.itemId);
      ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor: acteur }),
        whisper: game.users.filter(u => u.isGM).map(u => u.id),
        content: `<p>⚠️ <b>${acteur.name}</b> recharge <b>${it?.name ?? "son arme"}</b> <b>sans dépenser de munitions</b> (Maj+clic).</p><p><i>À valider par le MJ (ex. bouclier lancé : perdu seulement sur un échec critique, jusqu'à ce qu'il soit ramassé).</i></p>`
      });
    }, true);
  });
}
Hooks.on("renderActorSheetV2", prevenirRechargeForcee);

/* ===== 19. Main en éventail : grande, centrée, sans fenêtre autour ===== */
Hooks.on("renderApplicationV2", (app, element) => {
  const racine = element instanceof HTMLElement ? element : element?.[0];
  const zone = racine?.querySelector?.("#handedCards");
  if (racine?.querySelector?.("ol[data-cards]") && app.document?.type === "hand") bandeauFinTour(app, app.element);
  if (!zone || !game.settings.get(MOD, "mainEventail")) {
    // Mode « fenêtre » (interrupteur décoché) : on remet la fenêtre normale
    if (app.element?.classList?.contains("te-main-eventail")) app.element.classList.remove("te-main-eventail");
    return;
  }
  const fenetre = app.element;
  fenetre.classList.add("te-main-eventail");
  const largeur = game.settings.get(MOD, "tailleCartes");
  fenetre.style.setProperty("--te-carte-l", `${largeur}px`);
  fenetre.style.setProperty("--te-carte-h", `${Math.round(largeur * 1.45)}px`);
  // Éventail : chaque carte pivote autour d'un point sous la main
  for (const ol of zone.querySelectorAll("ol.cards")) {
    ol.style.transform = "none";
    const cartes = [...ol.children];
    const n = cartes.length, ecart = Math.round(largeur * (n > 6 ? 0.27 : 0.4));
    cartes.forEach((li, i) => {
      const k = i - (n - 1) / 2;
      li.style.transform = `rotate(${k * 6}deg)`;
      li.style.left = `${k * ecart}px`;
    });
    ol.style.width = `${Math.max(1, n) * ecart + 120}px`;
  }
  // Centrée en bas de l'écran, une seule fois par ouverture
  if (!app._teCentree) {
    app._teCentree = true;
    setTimeout(() => {
      const l = Math.min(1100, window.innerWidth - 40);
      app.setPosition({ width: l, height: "auto", left: Math.round((window.innerWidth - l) / 2) });
      // Fenêtre collée au bas de l'écran, à sa hauteur réelle (barre juste au-dessus des cartes)
      requestAnimationFrame(() => {
        const h = app.element?.offsetHeight || Math.round(largeur * 1.45) + 120;
        app.setPosition({ top: Math.max(10, window.innerHeight - h - 8) });
      });
    }, 50);
  }
});
Hooks.on("closeApplicationV2", (app) => { if (app._teCentree) app._teCentree = false; });

/* ===== 20. Main du joueur : mêmes propriétaires que son personnage =====
   Sans droit « Propriétaire » sur sa main, un joueur ne peut ni choisir une carte ni la poser en Réserve
   (« lacks permission to update Cards »). La main suit donc les propriétaires de l'acteur du même nom. */
async function alignerMain(main) {
  if (!main || main.type !== "hand") return;
  const acteur = game.actors.find(a => a.type === "stormknight" && a.name === main.name)
    ?? game.actors.find(a => a.type === "stormknight" && main.name.includes(a.name));
  if (!acteur) return;
  const OWNER = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
  const maj = {};
  for (const u of game.users) {
    if (u.isGM) continue;
    if (acteur.testUserPermission(u, "OWNER") && (main.ownership[u.id] ?? main.ownership.default) < OWNER) maj[`ownership.${u.id}`] = OWNER;
  }
  if (Object.keys(maj).length) {
    await main.update(maj);
    console.log(`${MOD} | main « ${main.name} » : propriétaires alignés sur le personnage`);
  }
}
Hooks.once("ready", () => {
  if (!estResponsable()) return;
  setTimeout(async () => { for (const m of game.cards.filter(c => c.type === "hand")) { try { await alignerMain(m); } catch (e) {} } }, 3000);
});
Hooks.on("createCards", (m) => { if (estResponsable()) setTimeout(() => alignerMain(m), 1500); });
Hooks.on("updateActor", (a, chg) => {
  if (!estResponsable() || a.type !== "stormknight" || !("ownership" in chg)) return;
  for (const m of game.cards.filter(c => c.type === "hand")) alignerMain(m);
});
Hooks.on("updateUser", (u, chg) => {
  if (!estResponsable() || !("character" in chg)) return;
  for (const m of game.cards.filter(c => c.type === "hand")) alignerMain(m);
});

/* ===== 21. Tuto de la première heure (joueurs) + « 🆘 Où est… ? » =====
   Visite pas à pas (Tour natif de Foundry : surlignage + bulle, Suivant / Précédent, croix pour fermer),
   lancée seule à la 1re connexion d'un joueur (flag sur l'utilisateur), rouvrable : bouton « 🎓 Tuto »,
   commande /tuto, macro « Tuto (première heure) ». Une étape dont l'élément n'est pas à l'écran est sautée.
   « 🆘 Où est… ? » (ou Maj+O, ou /sos) : un clic surligne l'élément quelques secondes, ouvre la fiche ou centre le jeton.
   Le tuto explique le jeu et l'interface, jamais le scénario. Le MJ coupe pour tous (Fonctions Torg-MJ),
   chaque joueur pour lui (réglage « Tuto et bouton 🆘 pour moi »). Étapes : tuto-etapes.js. */
const RE_DOSSIER_PJ = /player.?character|personnages?.?(des )?joueurs|arch[ée]typ|pr[ée].?tir|mod[eè]le/i;
function dossierPersonnages() {
  const f = game.folders.filter(f => f.type === "Actor" && RE_DOSSIER_PJ.test(f.name))
    .sort((x, y) => (/arch|pr[ée]|mod|player/i.test(y.name) ? 1 : 0) - (/arch|pr[ée]|mod|player/i.test(x.name) ? 1 : 0))[0];
  return f ? `[data-folder-id="${f.id}"]` : null;
}
// Ouvre un onglet de la barre latérale (et la déplie) pour que la bulle tombe au bon endroit
async function ouvrirOnglet(onglet) {
  try { if (ui.sidebar?.expand) ui.sidebar.expand(); } catch (e) {}
  try {
    if (ui.sidebar?.changeTab) ui.sidebar.changeTab(onglet, "primary");
    else ui.sidebar?.activateTab?.(onglet);
  } catch (e) {}
  await new Promise(r => setTimeout(r, 350));
}
const attendre = (ms) => new Promise(r => setTimeout(r, ms));
const tutoActif = () => { try { return !!game.settings.get(MOD, "visiteGuidee") && actif("tuto"); } catch (e) { return true; } };
const tutoPourMoi = () => { try { return game.settings.get(MOD, "tutoPerso") !== false; } catch (e) { return true; } };
const tutoVisible = () => tutoActif() && tutoPourMoi();
const CLE_REPRISE = `${MOD}.tutoReprise`;

function ficheOuverte() {
  const s = game.user.character?.sheet;
  return s?.rendered && s.element ? s : null;
}
// Ma pastille en haut à gauche (Foundry ne lui donne pas d'id : on la marque pour pouvoir la viser)
function marquerPastille() {
  document.querySelectorAll("[data-te-moi]").forEach(e => e.removeAttribute("data-te-moi"));
  const p = [...document.querySelectorAll("#scene-navigation .scene-player")]
    .find(b => b.dataset.userId === game.user.id || b.getAttribute("aria-label") === game.user.name);
  if (!p) return null;
  p.setAttribute("data-te-moi", "1");
  return "#scene-navigation [data-te-moi]";
}
// La case de la barre où le joueur a rangé une arme (macro du système « rollItemMacro »), jamais un raccourci du module
function caseArmeBarre() {
  try {
    const e = Object.entries(game.user.hotbar ?? {}).find(([k, id]) => id && String(game.macros.get(id)?.command ?? "").includes("rollItemMacro"));
    if (!e) return { caseArme: null, caseArme2: null };
    const n = Number(e[0]), surPage = ((n - 1) % 10) + 1;
    return { caseArme: `#hotbar [data-slot="${n}"]`, caseArme2: `#hotbar .slot:nth-child(${surPage})` };
  } catch (er) { return { caseArme: null, caseArme2: null }; }
}
// Une compétence de la fiche ouverte : la première avec un rang (> 0), sinon la première ; son nom sert dans le texte
let _teNomCompetence = "";
function marquerCompetence(s) {
  document.querySelectorAll("[data-te-comp]").forEach(e => e.removeAttribute("data-te-comp"));
  const liens = s?.element ? [...s.element.querySelectorAll(".skills .skill-roll")].filter(x => x.getClientRects().length) : [];
  // pas une compétence de combat ni d'interaction (qui lancerait une attaque) : Perception ou Trouver d'abord
  const COMBAT = new Set(["dodge", "fireCombat", "energyWeapons", "heavyWeapons", "meleeWeapons", "missileWeapons", "unarmedCombat", "intimidation", "maneuver", "taunt", "trick"]);
  const simples = liens.filter(x => x.dataset.action === "skillRoll" && !COMBAT.has(x.dataset.name));
  const prefere = ["perception", "find", "persuasion", "streetwise", "survival"];
  const a = prefere.map(n => simples.find(x => x.dataset.name === n && Number(x.dataset.adds) > 0)).find(Boolean)
    ?? simples.find(x => Number(x.dataset.adds) > 0) ?? prefere.map(n => simples.find(x => x.dataset.name === n)).find(Boolean) ?? simples[0];
  if (!a) return null;
  _teNomCompetence = a.textContent.replace(/\s+/g, " ").trim();
  a.setAttribute("data-te-comp", "1");
  return "[data-te-comp]";
}
// Le dernier bouton « Possibility » visible dans le chat (sous mon dernier jet)
function marquerDernierePoss() {
  document.querySelectorAll("[data-te-poss]").forEach(e => e.removeAttribute("data-te-poss"));
  const b = [...document.querySelectorAll('#chat [data-action="rollPossibility"], .chat-log [data-action="rollPossibility"]')]
    .filter(x => x.getClientRects().length && !x.classList.contains("hidden")).at(-1);
  if (!b) return null;
  b.setAttribute("data-te-poss", "1");
  return "[data-te-poss]";
}
// Le dernier bouton « Soak » visible dans le chat (sous l'attaque qui m'a touché)
function marquerDernierSoak() {
  document.querySelectorAll("[data-te-soak]").forEach(e => e.removeAttribute("data-te-soak"));
  const b = [...document.querySelectorAll('#chat [data-action="soakDam"], .chat-log [data-action="soakDam"]')]
    .filter(x => x.getClientRects().length && !x.classList.contains("hidden")).at(-1);
  if (!b) return null;
  b.setAttribute("data-te-soak", "1");
  return "[data-te-soak]";
}
function ctxTuto() {
  const sc = canvas?.ready ? canvas.scene : null;
  let aJeton = false;
  try { aJeton = !!sc && jetonsDuJoueur(game.user, sc).length > 0; } catch (e) {}
  const s = ficheOuverte();
  return {
    aPerso: !!game.user.character, aScene: !!sc, aJeton, modeSimple: modeSimpleActif(),
    aCible: (game.user.targets?.size ?? 0) > 0, nbCibles: game.user.targets?.size ?? 0,
    ...caseArmeBarre(),
    carteAction: (game.combat?.started && foundry.utils.getProperty(game.combat, "flags.torgeternity.activeCard")) ? "#combat .combat-tracker-header img" : null, herosDispo: (() => { try { return !!herosAffiches()?.size; } catch (e) { return false; } })(),
    fiche: s ? `#${CSS.escape(s.id)}` : null,
    competence: marquerCompetence(s), pastille: marquerPastille(), dossierPJ: dossierPersonnages(), dernierePoss: marquerDernierePoss(), dernierSoak: marquerDernierSoak()
  };
}
// L'élément est-il vraiment à l'écran ? (présent et affiché)
function aLEcran(sel) {
  try { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0; } catch (e) { return false; }
}
async function ouvrirMaFicheEtAttendre() {
  const a = game.user.character; if (!a) return null;
  let s = ficheOuverte();
  if (!s) {
    try { await a.sheet.render({ force: true }); } catch (e) { try { a.sheet.render(true); } catch (e2) {} }
    for (let i = 0; i < 20 && !ficheOuverte(); i++) await attendre(100);
    s = ficheOuverte();
  }
  if (!s) return null;
  try { if (s.minimized) await s.maximize(); } catch (e) {}
  try {
    const groupes = s.tabGroups ?? {};
    const g = (a.type in groupes) ? a.type : Object.keys(groupes)[0];
    if (g && groupes[g] !== "stats") await s.changeTab?.("stats", g);
  } catch (e) {}
  try { s.bringToFront?.(); } catch (e) {}
  await attendre(150);
  return s;
}
async function preparerEtape(e) {
  const p = e?.prep; if (!p) return;
  if (p === "fiche") await ouvrirMaFicheEtAttendre();
  else if (p === "jeton") { if (canvas?.scene) { try { await trouverJetonDe(game.user, canvas.scene.id); } catch (er) {} } }
  else await ouvrirOnglet(p);
}

let TUTO_EN_COURS = null;
function classeTuto() {
  const TourCls = foundry.nue?.Tour ?? globalThis.Tour;
  if (!TourCls) return null;
  return class TutoTorg extends TourCls {
    _teEtape(i) { return this._teParId?.[this.steps?.[i]?.id]; }
    async _tePreparer(i) {
      if (this._tePrepIdx === i) return;
      this._tePrepIdx = i;
      try { await preparerEtape(this._teEtape(i)); } catch (e) { console.warn("Torg-MJ | tuto", e); }
    }
    // Saute les étapes dont l'élément n'est pas à l'écran (dans le sens où l'on avance)
    async progress(i) {
      const n = this.steps?.length ?? 0;
      if (!(i >= 0 && i < n)) { if (i >= n) this._teFini = true; return super.progress(i); }
      if (this._teOccupe) return;            // clic pendant qu'une étape se prépare : ignoré
      this._teOccupe = true;
      try {
        const cur = this.stepIndex ?? -1, dir = i >= cur ? 1 : -1;
        let j = i;
        while (j >= 0 && j < n) {
          const e = this._teEtape(j);
          // la condition d'abord : on ne prépare (fiche, jeton…) que les étapes qui peuvent s'afficher
          let ok = true; try { ok = !e?.si || !!e.si(ctxTuto()); } catch (er) { ok = false; }
          if (ok) {
            await this._tePreparer(j);
            if (this._teFerme) return;
            if (etapeDisponible(e, ctxTuto(), aLEcran)) break;
          }
          if (this._tePrepIdx === j) this._tePrepIdx = null;
          j += dir;
        }
        if (this._teFerme) return;
        if (j >= n) { this._teFini = true; return this.complete(); }
        if (j < 0) { if (cur >= 0) return; j = 0; }
        return await super.progress(j);
      } finally { this._teOccupe = false; }
    }
    async _preStep() {
      const i = this.stepIndex, e = this._teEtape(i);
      await this._tePreparer(i);           // déjà fait par progress() : rien n'est relancé
      if (this._teFerme) return;
      document.body.classList.toggle("te-tuto-sans-palette", !ETAPES_AVEC_PALETTE.has(e?.id));
      const sel = resoudreCible(e?.cibles, ctxTuto(), aLEcran);
      if (this.currentStep) { if (sel) this.currentStep.selector = sel; else delete this.currentStep.selector; }
      try {
        const rep = e?.id?.startsWith("choix-") ? "ma-fiche" : e?.id;   // sans personnage : on reprendra à la fiche
        if (rep && rep !== "bienvenue" && rep !== "fin") localStorage.setItem(CLE_REPRISE, JSON.stringify({ id: rep, essentiel: !!this._teEssentiel }));
      } catch (er) {}
      return super._preStep();
    }
    async complete() {
      this._teFini = true; this._teFerme = true; TUTO_EN_COURS = null;
      document.body.classList.remove("te-tuto-sans-palette");
      // parcours « sans personnage » : on garde « Reprendre » pour la suite, une fois le personnage choisi
      try { if (!String(this.steps?.at(-1)?.id ?? "").startsWith("choix-")) localStorage.removeItem(CLE_REPRISE); } catch (e) {}
      return super.complete();
    }
    exit() {
      this._teFerme = true;
      document.body.classList.remove("te-tuto-sans-palette");
      const r = super.exit();
      if (!this._teFini) ui.notifications.info("Tuto fermé. Pour le rouvrir : bouton « 🎓 Tuto » en haut à gauche, ou tape /tuto dans le chat.");
      TUTO_EN_COURS = null;
      return r;
    }
  };
}

/* Captures d'écran du tuto (facultatives) : torg-donnees/tuto/<id de l'étape>.webp (ou .png / .jpg).
   Le MJ lit le dossier une fois au chargement (les joueurs n'ont pas le droit de parcourir les fichiers) et range
   la liste dans un réglage du monde : aucune requête vers une image absente, rien dans la console. */
const CAPTURES_DOSSIER = "torg-donnees/tuto";
function capturesTuto() { try { return game.settings.get(MOD, "capturesTuto") ?? {}; } catch (e) { return {}; } }
Hooks.once("init", () => game.settings.register(MOD, "capturesTuto", { scope: "world", config: false, type: Object, default: {} }));
Hooks.once("ready", async () => {
  if (!estResponsable()) return;
  let fichiers = [];
  try {
    const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    const r = await FP.browse("data", CAPTURES_DOSSIER);
    fichiers = (r?.files ?? []).map(f => decodeURIComponent(f.split("/").pop()));
  } catch (e) { fichiers = []; }   // dossier absent : pas de captures, c'est normal
  const ids = new Set([...ETAPES_TUTO, ...ETAPES_CHOIX_PERSO].map(e => e.id));
  const captures = {};
  for (const f of fichiers) { const m = f.match(/^(.+)\.(webp|png|jpe?g)$/i); if (m && ids.has(m[1]) && !captures[m[1]]) captures[m[1]] = f; }
  try {
    const avant = capturesTuto();
    if (JSON.stringify(avant) !== JSON.stringify(captures)) await game.settings.set(MOD, "capturesTuto", captures);
  } catch (e) { console.warn("Torg-MJ | captures du tuto", e); }
});

/* Dans un texte du tuto, ⟪ico:sélecteur|classes⟫ devient l'icône réelle de cet élément de l'écran (onglets de
   droite, outils de gauche : Foundry choisit leurs icônes) ; « classes » sert si l'élément n'est pas trouvé. */
function iconesEcran(texte) {
  return String(texte ?? "").replace(/⟪ico:([^|⟫]+)\|([^⟫]*)⟫/g, (m, sel, defaut) => {
    let cls = "";
    try {
      const el = document.querySelector(sel);
      const porteur = el ? (el.matches?.('[class*="fa-"]') ? el : el.querySelector('[class*="fa-"]')) : null;
      cls = porteur ? [...porteur.classList].filter(c => c.startsWith("fa")).join(" ") : "";
    } catch (e) {}
    return `<i class="${(cls || defaut).replace(/"/g, "")}"></i>`;
  });
}
// condition « si » seulement (la cible d'une étape à venir n'est pas encore à l'écran : on la compte quand même)
function etapeDisponibleSansCible(e, c) { try { return !e?.si || !!e.si(c); } catch (er) { return false; } }
const ETAPES_AVEC_PALETTE = new Set(["outils", "cibler", "etats"]);   // ailleurs la palette d'états est masquée pendant le tuto

async function lancerVisiteGuidee({ chapitre = null, depuis = null, auto = false, essentiel = false } = {}) {
  try {
    const Cls = classeTuto();
    if (!Cls) return ui.notifications.warn("Tuto indisponible dans cette version de Foundry (visites guidées absentes).");
    try { if (TUTO_EN_COURS) { TUTO_EN_COURS._teFini = true; TUTO_EN_COURS.exit(); } } catch (e) {}
    const sansPerso = !game.user.isGM && !game.user.character;
    const etapes = construireParcours({ chapitre, depuis, essentiel, sansPerso });
    // parcours « sans personnage » : quand le MJ ou le joueur attribue un personnage, le tuto reprend tout seul à la fiche
    try { if (sansPerso && !chapitre && !depuis) localStorage.setItem(`${MOD}.tutoApresChoix`, "1"); } catch (e) {}
    const captures = capturesTuto();
    const DIR = foundry.helpers?.interaction?.TooltipManager?.TOOLTIP_DIRECTIONS ?? game.tooltip?.constructor?.TOOLTIP_DIRECTIONS ?? {};
    const steps = etapes.map(e => ({ id: e.id, title: e.titre, ...(e.dir && DIR[e.dir] ? { tooltipDirection: DIR[e.dir] } : {}),
      content: (captures[e.id] ? `<img class="te-tuto-capture" src="${CAPTURES_DOSSIER}/${encodeURIComponent(captures[e.id])}" alt="">` : "") + `<p>${iconesEcran(libelles(e.texte))}</p>` }));
    const t = new Cls({ namespace: MOD, id: "premiere-heure", title: "Tuto de la première heure", steps, canBeResumed: false, display: true },
      { id: "premiere-heure", namespace: MOD });
    t._teParId = Object.fromEntries(etapes.map(e => [e.id, e]));
    t._teEssentiel = !!essentiel && !chapitre;
    TUTO_EN_COURS = t;
    t._teFini = true;                       // une remise à zéro n'est pas une fermeture par le joueur
    try { await t.reset(); } catch (e) {}
    t._teFini = false; t._teFerme = false;
    await t.start();
    if (auto) { try { await game.user.setFlag(MOD, "tutoPremiereHeure", Date.now()); } catch (e) {} }
  } catch (e) {
    console.warn("Torg-MJ | tuto", e);
    ui.notifications.warn("Le tuto n'a pas pu démarrer. Le livre d'aide (bouton livre en haut à gauche) reste disponible.");
  }
}

/* ===== Tuto « lis, essaie, ✓ » : panneau flottant non bloquant =====
   Le joueur lit l'étape, fait l'action lui-même ; le panneau la détecte (hooks lus seulement, chez ce joueur :
   rien n'est écrit), coche ✓ et passe à la suite après 1,5 s. Étape d'explication : « J'ai compris ».
   L'élément visé a un contour doré qui pulse, sans couche sombre : on clique dessus normalement.
   Ancienne visite guidée (bulles) : réglage client « Ancien tuto (bulles) ». */
const monPerso = () => game.user.character ?? null;
const auteurDe = (m) => m?.author?.id ?? m?.author ?? m?.user?.id ?? m?.user;
function messageTest(m, types) {
  return auteurDe(m) === game.user.id && m?.type === "action" && types.includes(m?.system?.testType);
}
const ongletDroite = (tab) => changement(() => ui.sidebar?.tabGroups?.primary === tab && ui.sidebar?.expanded !== false);
// le groupe d'onglets de la fiche porte le nom du type d'acteur (« stormknight ») dans le système
const ongletDeFiche = (s) => { if (!s) return null; const g = s.tabGroups ?? {}; return g[monPerso()?.type] ?? Object.values(g)[0] ?? null; };
const lireAjust = () => document.querySelector("#te-ajust .te-aj-val")?.textContent?.trim() ?? null;
// Valide un passage à l'état voulu : il faut avoir vu l'autre état après le début de l'étape (jamais un état déjà vrai)
const changement = (etat, voulu = true) => ({
  init: () => { let v; try { v = etat(); } catch (e) { v = !voulu; } return { vuAutre: v !== voulu }; },
  poll: (e) => { let v; try { v = etat(); } catch (er) { return false; } if (v !== voulu) e.vuAutre = true; return e.vuAutre && v === voulu; }
});
const sheetPerso = () => monPerso()?.sheet ?? null;
let _teDernierJet = 0;
Hooks.on("createChatMessage", (m) => { try { if (messageTest(m, ["skill", "attribute"])) _teDernierJet = Date.now(); } catch (e) {} });
const jetonsControles = () => { try { return (canvas?.tokens?.controlled ?? []).some(t => t.document?.isOwner); } catch (e) { return false; } };
const nbCibles = () => game.user.targets?.size ?? 0;
const DECLENCHEURS = {
  sos: { hooks: { renderApplicationV2: (app) => app?.id === "te-ou-est" } },
  vue: { hooks: { canvasPan: () => true } },
  // jeton déjà sélectionné (il vient d'être glissé) : le tuto le désélectionne au début, sur ce poste seulement
  selectionJeton: { init: () => { try { canvas?.tokens?.releaseAll?.(); } catch (e) {} return {}; },
    hooks: { controlToken: (t, on) => !!on && !!t?.document?.isOwner }, poll: () => jetonsControles() },
  bougerJeton: { hooks: {
    updateToken: (d, chg, o, uid) => uid === game.user.id && !!d?.isOwner && ("x" in (chg ?? {}) || "y" in (chg ?? {})),
    moveToken: (d, mvt, o, u) => (u?.id ?? u) === game.user.id && !!d?.isOwner } },
  ouvrirFiche: { hooks: { renderActorSheetV2: (app) => !!monPerso() && app?.document?.id === monPerso().id } },
  ficheReduite: changement(() => !!sheetPerso()?.rendered && !!sheetPerso().minimized),
  ficheAgrandie: changement(() => !!sheetPerso()?.rendered && !sheetPerso().minimized),
  ficheFermee: changement(() => !!sheetPerso()?.rendered, false),
  // fenêtre détachée hors du navigateur (Foundry v13+ : app.window.windowId est posé quand elle est détachée)
  ficheDetachee: changement(() => !!sheetPerso()?.window?.windowId),
  ficheDeCote: changement(() => { const sh = sheetPerso(); return !sh?.rendered || !!sh.minimized || !!sh.window?.windowId; }),
  ouvrirJet: { hooks: { renderTestDialog: () => true } },   // fenêtre de jet du système, ouverte sur ce poste
  jetAttribut: { hooks: { createChatMessage: (m) => messageTest(m, ["attribute"]) } },
  jetCompetence: { hooks: { createChatMessage: (m) => messageTest(m, ["skill", "attribute"]) },
    poll: () => Date.now() - _teDernierJet < 30000 },   // lancé dans la foulée à l'étape précédente : ça compte
  attaque: { hooks: { createChatMessage: (m) => messageTest(m, ["attack", "power", "interactionAttack"]) } },
  interaction: { hooks: { createChatMessage: (m) => messageTest(m, ["interactionAttack"]) } },
  // champs du message de test du système : system.multiModifier (actions) et system.targetsModifier (cibles), négatifs si malus
  multiAction: { hooks: { createChatMessage: (m) => auteurDe(m) === game.user.id && m?.type === "action" && Number(m?.system?.multiModifier) < 0 } },
  multiCible: { hooks: { createChatMessage: (m) => auteurDe(m) === game.user.id && m?.type === "action" && (Number(m?.system?.targetsModifier) < 0 || (m?.system?.targets?.length ?? 0) > 1) } },
  cibler: { hooks: { targetToken: (u, t, on) => u?.id === game.user.id && !!on && !t?.document?.isOwner } },
  deuxCibles: changement(() => nbCibles() >= 2),
  uneCible: changement(() => nbCibles() === 1),
  // arme glissée dans une case : la barre de raccourcis du joueur change (User#hotbar)
  barreRangee: { hooks: { updateUser: (u, chg) => !!u?.isSelf && chg?.hotbar !== undefined } },
  ongletFiche: { init: () => ({ t: ongletDeFiche(monPerso()?.sheet) }), poll: (e) => {
    const s = monPerso()?.sheet; const t = s?.rendered ? ongletDeFiche(s) : null;
    if (!e.t) { e.t = t; return false; }
    return !!t && t !== e.t; } },
  aideFiche: changement(() => !!document.querySelector(".te-aide-fenetre")),
  "onglet:combat": ongletDroite("combat"), "onglet:chat": ongletDroite("chat"), "onglet:actors": ongletDroite("actors"),
  main: { hooks: { renderApplicationV2: (app) => app?.document?.documentName === "Cards" && app.document.type === "hand" && !!app.document.isOwner } },
  ajust: { init: () => ({ v: lireAjust() }), poll: (e) => lireAjust() !== null && lireAjust() !== e.v },
  tableBonus: changement(() => aLEcran("#te-table-bonus") || aLEcran("#te-table-dommages")),
  journalCombat: changement(() => { try { return !!JC.estOuvert(); } catch (e) { return false; } }),
  livre: { hooks: { renderApplicationV2: (app) => !!(app?.document?.getFlag?.(MOD, "aideJoueurs") || app?.document?.parent?.getFlag?.(MOD, "aideJoueurs")) } },
  chuchoterMJ: { hooks: { createChatMessage: (m) => auteurDe(m) === game.user.id && (m?.whisper ?? []).some(id => game.users.get(id)?.isGM) } },
  personnage: { hooks: { updateUser: (u, chg) => !!u?.isSelf && !!chg?.character } }
};
// Un ennemi (jeton qui n'est pas à moi) est-il visible sur la carte ?
function ennemisVisibles() {
  try { return (canvas?.tokens?.placeables ?? []).filter(t => t.visible && !t.document.hidden && !t.document.isOwner); } catch (e) { return []; }
}
function ennemiVisible() { return ennemisVisibles().length > 0; }
// Rectangle à l'écran d'un jeton (pour pointer la flèche sur un jeton de la carte)
function rectJeton(t) {
  try {
    const b = t.bounds ?? { x: t.x, y: t.y, width: t.w, height: t.h };
    const p1 = canvas.clientCoordinatesFromCanvas({ x: b.x, y: b.y }), p2 = canvas.clientCoordinatesFromCanvas({ x: b.x + b.width, y: b.y + b.height });
    return { left: p1.x, top: p1.y, right: p2.x, bottom: p2.y, width: p2.x - p1.x, height: p2.y - p1.y };
  } catch (e) { return null; }
}
function jetonVise(type) {
  try {
    if (type === "moi") { const d = jetonsDuJoueur(game.user, canvas.scene)?.[0]; return d ? canvas.tokens.get(d.id) ?? d.object ?? null : null; }
    const cibles = [...(game.user.targets ?? [])];
    const libres = ennemisVisibles().filter(t => !cibles.includes(t));
    return libres[0] ?? ennemisVisibles()[0] ?? null;
  } catch (e) { return null; }
}
/* ===== Contrôle de la fiche (lecture seule) : cosm choisi, axiomes de l'équipement renseignés =====
   Champs du système torgeternity : acteur system.other.cosm (« none » = aucun) ; objet system.axioms.{tech, magic,
   social, spirit} (0 par défaut) ; contradictionCase = contradiction que le système calcule lui-même. */
const TYPES_AXIOMES = new Set(["armor", "shield", "gear", "implant", "firearm", "meleeweapon", "missileweapon", "heavyweapon", "ammunition", "spell", "miracle", "psionicpower"]);
function rapportFiche(a = monPerso()) {
  if (!a) return { ok: false, lignes: ["Tu n'as pas encore de personnage."], html: "<p class='te-tp-note'>Tu n'as pas encore de personnage.</p>", texte: "pas de personnage" };
  const pb = [], infos = [], aVoir = [];
  const cosm = a.system?.other?.cosm;
  if (!cosm || cosm === "none") pb.push("Aucun <b>cosm</b> (réalité d'origine) n'est choisi sur ta fiche.");
  for (const it of a.items ?? []) {
    if (!TYPES_AXIOMES.has(it.type)) continue;
    const ax = it.system?.axioms ?? {}, n = (k) => Number(ax[k]) || 0, nom = `<b>${echapper(it.name)}</b>`;
    const pouvoir = { spell: ["magic", "Magie"], miracle: ["spirit", "Esprit"], psionicpower: ["social", "Social"] }[it.type];
    if (pouvoir) { if (n(pouvoir[0]) <= 0) pb.push(`${nom} : axiome ${pouvoir[1]} manquant (à 0).`); }
    else if (["tech", "magic", "social", "spirit"].every(k => n(k) === 0)) {
      if (it.type === "ammunition" || /mains nues|unarmed|morsure|griff|bite|claw|souffle|breath|corne|queue|poing/i.test(it.name ?? ""))
        aVoir.push(`${nom} : aucun axiome (normal pour une arme naturelle ou des munitions ? à voir avec le MJ).`);
      else pb.push(`${nom} : aucun axiome renseigné (Tech, Magie, Social, Esprit à 0).`);
    }
    const c = casContra(it);
    if (c) infos.push(`<b>${echapper(it.name)}</b> : en contradiction (cas ${echapper(c)}) avec la réalité où tu es${surSceneEssai() ? " (normal sur la scène d'entraînement)" : ""}.`);
  }
  let nomCosm = cosm;
  try { nomCosm = game.i18n.localize(CONFIG.torgeternity?.cosmTypes?.[cosm] ?? cosm); } catch (e) {}
  const html = pb.length
    ? `<div class="te-verif te-verif-ko"><p><b>⚠ À corriger :</b></p><ul>${pb.map(x => `<li>${x}</li>`).join("")}</ul><p>👉 <b>Montre ta fiche au MJ</b> : il a reçu ce rapport.</p></div>`
    : `<div class="te-verif te-verif-ok"><p><b>✓ Ta fiche est prête</b> (cosm : ${echapper(nomCosm)}).</p></div>`;
  const htmlVoir = aVoir.length ? `<div class="te-verif"><p><b>À vérifier :</b></p><ul>${aVoir.map(x => `<li>${x}</li>`).join("")}</ul></div>` : "";
  const htmlInfos = infos.length ? `<div class="te-verif"><p>À savoir (le système le signale, rien à corriger forcément) :</p><ul>${infos.map(x => `<li>${x}</li>`).join("")}</ul></div>` : "";
  const brut = (t) => t.replace(/<[^>]+>/g, "");
  return { ok: !pb.length, html: html + htmlVoir + htmlInfos, texte: pb.length ? `fiche de ${a.name} : ${pb.map(brut).join(" ; ")}` : `fiche de ${a.name} prête (cosm : ${nomCosm})` };
}
function envoyerRapportFiche(r) { try { if (!game.user.isGM) remonterAuMJ(`🩺 ${r.texte}`, { type: "warning", forcer: true }); } catch (e) {} }
async function verifierMaFiche() {
  const r = rapportFiche();
  envoyerRapportFiche(r);
  try { await foundry.applications.api.DialogV2.prompt({ window: { title: "🩺 Vérifier ma fiche" }, content: r.html, ok: { label: "D'accord" }, rejectClose: false }); } catch (e) {}
}
// La fiche ouverte (en grand) couvre-t-elle tous les ennemis visibles ? (alors on ne peut pas cibler)
const ETAPES_CIBLAGE = new Set(["cibler", "interaction-cibler", "cible-multiple-cibler", "barre-utiliser"]);
function ficheCouvreEnnemis() {
  try {
    const sh = monPerso()?.sheet; if (!sh?.rendered || sh.minimized || !sh.element) return false;
    const r = sh.element.getBoundingClientRect();
    const ennemis = (canvas?.tokens?.placeables ?? []).filter(t => t.visible && !t.document.hidden && !t.document.isOwner);
    if (!ennemis.length) return false;
    return ennemis.every(t => { const p = canvas.clientCoordinatesFromCanvas(t.center); return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom; });
  } catch (e) { return false; }
}
const ETAPES_JETON = new Set(["jeton", "outils", "etats"]);
const ETAPES_ENNEMI = new Set(["cibler", "attaquer", "barre-utiliser", "interaction-cibler", "interaction-faire", "cible-multiple-cibler", "cible-multiple"]);
const ENNEMIS_REQUIS = { "cible-multiple-cibler": 2, "cible-multiple": 2 };
// La scène d'essai du MJ (« Remettre la scène d'essai ») : son nom, ou des copies d'essai posées dessus
function surSceneEssai() {
  try { const sc = canvas?.scene; return !!sc && (/essai|d[ée]mo|entra[iî]nement|test/i.test(sc.name ?? "") || sc.tokens.some(t => t.getFlag(MOD, "copieEssai"))); } catch (e) { return false; }
}
/* Flèche dorée qui pointe EXACTEMENT sur l'élément à cliquer (pointer-events: none) : placée du côté où il y a de
   la place (à gauche de la cible de préférence, sinon à droite, au-dessus, en dessous), recalculée en continu. */
function flecheTuto(id = "te-tuto-fleche") {
  let f = document.getElementById(id);
  if (!f) {
    f = document.createElement("div"); f.id = id; f.className = "te-tuto-fleche"; f.setAttribute("aria-hidden", "true");
    f.innerHTML = '<span class="te-fl-rot"><i class="fa-solid fa-arrow-right te-fl-anim"></i></span>';
    document.body.append(f);
  }
  return f;
}
function placerFleche(el, id = "te-tuto-fleche") {
  const f = flecheTuto(id);
  const r = el?.getClientRects ? (el.getClientRects().length ? el.getBoundingClientRect() : null) : (el && Number.isFinite(el.left) ? el : null);
  if (!r || (!r.width && !r.height)) { f.classList.remove("visible"); return; }
  const T = 46, m = 4, W = window.innerWidth, H = window.innerHeight;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let cote, x, y;
  if (r.left >= T + m) { cote = "gauche"; x = r.left - T - m; y = cy - T / 2; }
  else if (r.width < 200 && H - r.bottom >= T + m) { cote = "bas"; x = cx - T / 2; y = r.bottom + m; }
  else if (W - r.right >= T + m) { cote = "droite"; x = r.right + m; y = cy - T / 2; }
  else if (r.top >= T + m) { cote = "haut"; x = cx - T / 2; y = r.top - T - m; }
  else { cote = "bas"; x = cx - T / 2; y = r.bottom + m; }
  f.dataset.cote = cote;
  f.style.left = `${Math.round(Math.max(0, Math.min(W - T, x)))}px`;
  f.style.top = `${Math.round(Math.max(0, Math.min(H - T, y)))}px`;
  f.classList.add("visible");
}
function cacherFleche() { document.querySelectorAll(".te-tuto-fleche").forEach(f => f.classList.remove("visible")); }
const CLASSE_PULSE = "te-tuto-pulse";

class PanneauTuto extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "te-tuto-panneau", classes: ["te-tuto-panneau-fen"],
    window: { title: "🎓 Tuto pas à pas", icon: "fa-solid fa-graduation-cap", minimizable: true },
    position: { width: 380, height: "auto" }
  };
  constructor(options = {}) {
    super(options);
    this.etapes = options.etapes ?? []; this.index = 0; this.essentiel = !!options.essentiel;
    this.fait = false; this._hooks = []; this._poll = null; this._suite = null; this._cible = null; this._prepare = -1;
  }
  get etape() { return this.etapes[this.index] ?? null; }
  // toujours devant la fiche et la main (une fenêtre ouverte ensuite passe devant : on revient au premier plan)
  auPremierPlan() { try { if (this.rendered) this.bringToFront(); } catch (e) {} }
  // jamais coupé en bas de l'écran (la hauteur change à chaque étape)
  resterALEcran() {
    try {
      const h = this.element.offsetHeight;
      if (this.position.top + h > window.innerHeight - 8) this.setPosition({ top: Math.max(8, window.innerHeight - h - 8) });
      this._posVue = `${Math.round(this.position.left)}|${Math.round(this.position.top)}`;
    } catch (e) {}
  }
  // « Étape n / N » compté sur les étapes qui s'afficheront vraiment (pas celles sautées faute de scène, de jeton…)
  numero() {
    try {
      const c = { ...ctxTuto(), nbCibles: 0, aCible: false };   // le total ne change pas quand on cible
      const dispo = this.etapes.map((x, i) => i === this.index || etapeDisponibleSansCible(x, c));
      return `${dispo.slice(0, this.index + 1).filter(Boolean).length} / ${dispo.filter(Boolean).length}`;
    } catch (e) { return `${this.index + 1} / ${this.etapes.length}`; }
  }
  async _renderHTML() {
    const e = this.etape; if (!e) return "<p>Tuto terminé.</p>";
    const captures = capturesTuto();
    const img = captures[e.id] ? `<img class="te-tp-capture" data-agrandir src="${CAPTURES_DOSSIER}/${encodeURIComponent(captures[e.id])}" alt="" data-tooltip="Clic : agrandir">` : "";
    let texte = iconesEcran(libelles(e.textePanneau ?? e.texte));
    let bloc = "";
    if (e.verif) { const r = rapportFiche(); bloc = r.html; if (!this._verifEnvoyee) { this._verifEnvoyee = true; envoyerRapportFiche(r); } }
    if (e.valeur) {
      const sy = monPerso()?.system ?? {};
      const v = { poss: () => `Tu en as <b>${Number(sy.other?.possibilities?.value) || 0}</b>.`,
        choc: () => `Ton Choc : <b>${Number(sy.shock?.value) || 0}</b> (maximum ${Number(sy.shock?.max) || 0}).`,
        blessures: () => `Tes Blessures : <b>${Number(sy.wounds?.value) || 0}</b> (maximum ${Number(sy.wounds?.max) || 0}).`,
        main: () => { let n = null; try { n = monPerso()?.getDefaultHand?.()?.cards?.size ?? null; } catch (er) {}
          return n === 0 ? "Ta main est <b>vide</b> pour l'instant : c'est normal, elle se remplit quand le MJ distribue les cartes." : n ? `Tu as <b>${n}</b> carte(s) en main.` : ""; } }[e.valeur];
      const t = v?.(); if (t) bloc = `<p class="te-tp-valeur">${t}</p>`;
    }
    const aToi = e.aToi ? `<p class="te-tp-atoi">👉 <b>À toi :</b> ${iconesEcran(libelles(e.aToi)).replace(/⟪competence⟫/g, echapper(_teNomCompetence || "celle que tu veux"))}</p>` : "";
    const essai = !(ETAPES_ENNEMI.has(e.id) || e.id === "action-multiple") ? "" : surSceneEssai()
      ? `<p class="te-tp-note">🎯 Ici, on est sur une <b>scène d'entraînement</b> : elle n'a rien à voir avec l'histoire ni l'aventure, les ennemis sont là pour t'entraîner (ils encaissent beaucoup exprès). Vas-y, tape !</p>`
      : `<p class="te-tp-note">🎯 Pour t'entraîner, le MJ a une <b>scène d'entraînement</b> : elle n'a rien à voir avec l'histoire ni l'aventure, les ennemis y encaissent beaucoup exprès.</p>`;
    const requis = ENNEMIS_REQUIS[e.id] ?? 1;
    const cx = ctxTuto();
    const sansMonJeton = cx.aScene && !cx.aJeton;
    const sansEnnemi = (ETAPES_ENNEMI.has(e.id) && ennemisVisibles().length < requis
      ? `<p class="te-tp-note">${sansMonJeton && canvas?.scene?.tokenVision
          ? "Ton jeton n'est pas sur cette carte, donc tu ne vois pas les ennemis : demande au MJ de poser ton jeton"
          : requis > 1 ? `Il faut ${requis} ennemis visibles sur la carte : demande au MJ d'en poser` : "Aucun ennemi visible sur la carte : demande au MJ d'en poser"}, ou clique <b>passer cette étape</b> (en bas du panneau).</p>` : "") + essai;
    const jetonAbsent = (ETAPES_JETON.has(e.id) && sansMonJeton)
      ? `<p class="te-tp-atoi te-tp-dabord">👀 <b>D'abord :</b> ton jeton n'est pas encore sur cette carte : demande au MJ de le poser, ou clique <b>passer cette étape</b>.</p>` : "";
    const accueil = e.id !== "bienvenue" ? "" : (surSceneEssai() ? `<p class="te-tp-note">🎯 Tu es sur une <b>scène d'entraînement</b> : elle n'a rien à voir avec l'histoire ni l'aventure.</p>` : "")
      + (sansMonJeton ? `<p class="te-tp-note">Ton jeton n'est pas encore sur la carte : le MJ le posera.</p>` : "");
    const couvre = this._couvre ? `<p class="te-tp-atoi te-tp-dabord">👀 <b>D'abord :</b> réduis ta fiche (double-clic sur sa barre de titre) ou ferme-la : elle cache les ennemis.</p>` : "";
    const absent = this._absent
      ? `<p class="te-tp-atoi te-tp-dabord">👀 <b>D'abord :</b> ${iconesEcran(libelles(e.siAbsent ?? (e.prep === "fiche"
        ? "ouvre ta fiche : bouton <i class='fa-solid fa-id-card'></i>, en haut à gauche (ou <b>Maj+F</b>), onglet <b>⟦stats⟧</b>." : "fais apparaître l'élément dont parle l'étape.")))}</p>` : "";
    // déroulé : le joueur fait l'action (✓ détecté), coche lui-même « OK, j'ai compris », puis clique Suivant
    const etat = !e.action ? "" : this.fait ? `<p class="te-tp-etat te-ok">✓ Bravo, c'est fait !</p>` : `<p class="te-tp-etat">⏳ À toi de le faire…</p>`;
    const caseCompris = (!e.action || this.fait)
      ? `<label class="te-tp-compris"><input type="checkbox" data-tp-compris ${this.compris ? "checked" : ""}> OK, j'ai compris</label>` : "";
    const dernier = this.index >= this.etapes.length - 1;
    const principal = `<button type="button" data-tp="suivant" class="te-tp-principal" ${this.compris ? "" : "disabled"}><i class="fa-solid fa-forward"></i> ${dernier ? "Terminer" : "Suivant"}</button>`;
    return `<div class="te-tp">
      <div class="te-tp-entete"><span class="te-tp-num">Étape ${this.numero()}</span><b class="te-tp-titre">${echapper(e.titre)}</b></div>
      ${img}<div class="te-tp-texte">${texte}</div>${bloc}${accueil}${jetonAbsent}${couvre}${absent}${aToi}${sansEnnemi}${etat}${caseCompris}
      <div class="te-tp-boutons">
        <button type="button" data-tp="precedent" ${this.index === 0 ? "disabled" : ""}><i class="fa-solid fa-backward"></i> Précédent</button>
        ${principal}
      </div>
      <div class="te-tp-boutons te-tp-petits">
        <button type="button" data-tp="chapitre"><i class="fa-solid fa-forward-fast"></i> Passer ce chapitre</button>
        <button type="button" data-tp="replier"><i class="fa-solid fa-window-minimize"></i> Replier</button>
        <button type="button" data-tp="fermer"><i class="fa-solid fa-xmark"></i> Fermer</button>
      </div>
      ${e.passer ? `<button type="button" data-tp="passer" class="te-tp-passer-gros"><i class="fa-solid fa-forward"></i> ${echapper(e.passer)}</button>` : `<a class="te-tp-passer" data-tp="passer">passer cette étape</a>`}</div>`;
  }
  _replaceHTML(result, content) {
    content.innerHTML = result;
    content.querySelectorAll("[data-tp]").forEach(b => b.addEventListener("click", () => {
      const a = b.dataset.tp;
      if (a === "suivant") { if (this.compris) this.aller(this.index + 1); }
      else if (a === "passer") this.aller(this.index + 1);
      else if (a === "precedent") this.aller(this.index - 1);
      else if (a === "chapitre") { const c = this.etape?.chap; let j = this.index + 1; while (j < this.etapes.length && this.etapes[j].chap === c && this.etapes[j].id !== "fin") j++; this.aller(j); }
      else if (a === "replier") this.minimize();
      else if (a === "fermer") this.exit();
    }));
    content.querySelector("[data-tp-compris]")?.addEventListener("change", (ev) => {
      this.compris = !!ev.currentTarget.checked;
      const b = content.querySelector('[data-tp="suivant"]'); if (b) b.disabled = !this.compris;
    });
    content.querySelector("[data-agrandir]")?.addEventListener("click", (ev) => {
      try { const IP = foundry.applications?.apps?.ImagePopout ?? globalThis.ImagePopout; new IP({ src: ev.currentTarget.src, window: { title: this.etape?.titre ?? "Tuto" } }).render({ force: true }); } catch (e) {}
    });
  }
  // Étape suivante disponible (condition « si », cible requise à l'écran), dans le sens où l'on va
  async aller(i) {
    if (this._occupe) return; this._occupe = true;
    try {
      this.arreterEtape();
      const dir = i >= this.index ? 1 : -1;
      let j = i;
      while (j >= 0 && j < this.etapes.length) {
        const e = this.etapes[j];
        let ok = true; try { ok = !e.si || !!e.si(ctxTuto()); } catch (er) { ok = false; }
        if (ok) {
          // l'action est d'ouvrir un onglet de droite : on ne l'ouvre pas à la place du joueur
          if (!String(e.action ?? "").startsWith("onglet:")) { try { await preparerEtape(e); } catch (er) {} }
          if (etapeDisponible(e, ctxTuto(), aLEcran)) break;
        }
        j += dir;
      }
      if (j >= this.etapes.length) return this.terminer();
      if (j < 0) j = 0;
      this.index = j; this.fait = false; this.compris = false; this._absent = false; this._couvre = false; this._manuel = false; this._posVue = null;
      if (this._replieAuto && this.minimized) { this._replieAuto = false; try { await this.maximize(); } catch (er) {} }
      try {
        const rep = this.etape?.id?.startsWith("choix-") ? "ma-fiche" : this.etape?.id;
        if (rep && rep !== "bienvenue" && rep !== "fin") localStorage.setItem(CLE_REPRISE, JSON.stringify({ id: rep, essentiel: this.essentiel }));
      } catch (er) {}
      if (this._fini || this._ferme) return;
      await this.render({ force: true });
      this.auPremierPlan(); this.resterALEcran();
      this.demarrerEtape();
    } finally { this._occupe = false; }
  }
  demarrerEtape() {
    const e = this.etape; if (!e) return;
    document.body.classList.toggle("te-tuto-sans-palette", !ETAPES_AVEC_PALETTE.has(e.id));
    this.marquerCible();
    const d = DECLENCHEURS[e.action];
    this._recalc = () => { if (this._cible) placerFleche(this._cible); else if (this._rectJeton) this.marquerCible(); };
    window.addEventListener("resize", this._recalc); window.addEventListener("scroll", this._recalc, true);
    if (!d) { this._poll = setInterval(() => this.marquerCible(), 500); return; }
    const etat = (() => { try { return d.init?.() ?? {}; } catch (er) { return {}; } })();
    for (const [nom, test] of Object.entries(d.hooks ?? {})) {
      const id = Hooks.on(nom, (...args) => { let ok = false; try { ok = !!test(...args); } catch (er) {} if (ok) this.reussi(); });
      this._hooks.push([nom, id]);
    }
    this._poll = setInterval(() => {
      this.marquerCible();
      if (d.poll) { let ok = false; try { ok = !!d.poll(etat); } catch (er) {} if (ok) this.reussi(); }
    }, 500);
  }
  marquerCible() {
    const e = this.etape;
    const sel = resoudreCible(e?.cibles, ctxTuto(), aLEcran);
    let el = null; try { el = sel ? document.querySelector(sel) : null; } catch (er) {}
    if (this._cible && this._cible !== el) this._cible.classList.remove(CLASSE_PULSE);
    this._cible = el; el?.classList.add(CLASSE_PULSE);
    if (el && !this.fait) {
      try {
        const r = el.getBoundingClientRect();
        const conteneur = el.closest(".scrollable, .window-content")?.getBoundingClientRect();
        const hors = r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth
          || (conteneur && (r.top < conteneur.top || r.bottom > conteneur.bottom));
        // une fois au début de l'étape, puis seulement si elle ressort (au plus toutes les 5 s, pour laisser le joueur défiler)
        if (hors && (this._defileEtape !== this.index || Date.now() - (this._defileA ?? 0) > 5000)) {
          this._defileEtape = this.index; this._defileA = Date.now();
          el.scrollIntoView({ block: "center", inline: "nearest" });
        }
      } catch (er) {}
    }
    // pas d'élément de l'écran mais un jeton de la carte à montrer (le mien, ou un ennemi)
    const jeton = !el && e?.flecheJeton ? jetonVise(e.flecheJeton) : null;
    this._rectJeton = jeton ? rectJeton(jeton) : null;
    if (this.fait) cacherFleche();
    else {
      placerFleche(el ?? this._rectJeton);
      const sel2 = e?.cibles2 ? resoudreCible(e.cibles2, ctxTuto(), aLEcran) : null;
      let el2 = null; try { el2 = sel2 ? document.querySelector(sel2) : null; } catch (er) {}
      if (el2) placerFleche(el2, "te-tuto-fleche2"); else document.getElementById("te-tuto-fleche2")?.classList.remove("visible");
      // un petit cercle local (que moi seul vois) sur le jeton montré, toutes les 3 s
      if (jeton && (!this._pingA || Date.now() - this._pingA > 3000)) { this._pingA = Date.now(); try { canvas.controls?.drawPing?.(jeton.center, { color: "#ffd36b" }); } catch (er) {} }
    }
    // élément introuvable alors que l'étape en vise un : le panneau dit d'abord comment le faire apparaître
    const absent = !el && !this._rectJeton && !this.fait && (e?.cibles?.length ?? 0) > 0;
    // seulement tant que les cibles ne sont pas posées (ensuite on rouvre la fiche pour attaquer)
    const couvre = ETAPES_CIBLAGE.has(e?.id) && !this.fait && nbCibles() < (ENNEMIS_REQUIS[e.id] ?? 1) && ficheCouvreEnnemis();
    if (absent !== !!this._absent || couvre !== !!this._couvre) { this._absent = absent; this._couvre = couvre; this.render(); }
    this.eviterCible(el);
  }
  /* Le panneau ne cache jamais ce qu'il montre : s'il chevauche la cible (ou la fiche qui la contient), il part dans
     un coin libre (bas-droite, bas-gauche, haut-droite, haut-gauche), sinon il se replie. Déplacé à la main : on n'y
     touche plus jusqu'à l'étape suivante. */
  eviterCible(el) {
    try {
      if (!el && this._rectJeton) el = { getBoundingClientRect: () => this._rectJeton };
      if (!el) el = document.getElementById("te-tuto-boutons");
      if (!el || !this.rendered || this.minimized || this._replieAuto) return;
      const pos = this.position ?? {};
      const ici = `${Math.round(pos.left)}|${Math.round(pos.top)}`;
      if (this._posVue && ici !== this._posVue) { this._manuel = true; }
      if (this._manuel) return;
      const t0 = el.getBoundingClientRect();
      const cible = { left: t0.left, top: t0.top, right: t0.right, bottom: t0.bottom };
      const p = this.element.getBoundingClientRect();
      const inter = (a, b) => (!a || !b) ? 0 : Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      // priorité : ne jamais couvrir la CIBLE ; puis la rangée de boutons dorés ; la fiche peut être couverte (en dernier recours)
      const boutons = (document.getElementById("te-boutons-joueur") ?? document.getElementById("te-tuto-boutons"))?.getBoundingClientRect();
      const sh = sheetPerso(); const fiche = (sh?.rendered && !sh.minimized && sh.element) ? sh.element.getBoundingClientRect() : null;
      if (!inter(p, cible) && !(boutons?.width && inter(p, boutons))) { this._posVue = ici; return; }
      const W = window.innerWidth, H = window.innerHeight, w = p.width, h = p.height, m = 10;
      const side = document.getElementById("sidebar")?.getBoundingClientRect();
      const droite = (side && side.width && side.left > W / 2) ? side.left - m : W - m;
      const places = [[droite - w, H - h - 90], [70, H - h - 90], [droite - w, m + 40], [70, m + 40],
        [cible.right + 14, cible.top - 20], [cible.left - w - 14, cible.top - 20], [cible.left - 20, cible.bottom + 14], [cible.left - 20, cible.top - h - 14]];
      let meilleur = null;
      for (const [l0, t0b] of places) {
        const left = Math.max(0, Math.min(W - w, l0)), top = Math.max(0, Math.min(H - h, t0b));
        const r = { left, top, right: left + w, bottom: top + h };
        const sc = inter(r, cible) * 1e6 + (boutons?.width ? inter(r, boutons) * 1e3 : 0) + inter(r, fiche);
        if (!meilleur || sc < meilleur.s) meilleur = { left, top, s: sc, surCible: inter(r, cible) > 0 };
      }
      if (!meilleur) return;
      if (meilleur.surCible) {
        // aucune place qui laisse la cible visible : le panneau se replie en une ligne, au bord opposé à la cible
        const cx = (cible.left + cible.right) / 2;
        this.setPosition({ left: Math.round(cx < W / 2 ? droite - w : 70), top: Math.round((cible.top + cible.bottom) / 2 < H / 2 ? H - 140 : m + 40) });
        this._replieAuto = true; this.minimize();
        return;
      }
      this.setPosition({ left: Math.round(meilleur.left), top: Math.round(meilleur.top) });
      this._posVue = `${Math.round(this.position.left)}|${Math.round(this.position.top)}`;
    } catch (e) {}
  }
  reussi() {
    if (this.fait) return;
    this.fait = true;
    this.arreterEtape({ garderCible: true });
    this.render();   // plus de passage automatique : le joueur coche « OK, j'ai compris » puis Suivant
    this.auPremierPlan();
    // personnage reçu pendant le parcours « sans personnage » : le tuto reprend tout seul à « Ouvrir ma fiche »
    if (String(this.etape?.id ?? "").startsWith("choix-") && persoActuel()) {
      setTimeout(async () => { this._fini = true; await this.close(); lancerTuto({ depuis: "ma-fiche", essentiel: true }); }, 1500);
    }
  }
  arreterEtape({ garderCible = false } = {}) {
    for (const [nom, id] of this._hooks) { try { Hooks.off(nom, id); } catch (e) {} }
    this._hooks = [];
    clearInterval(this._poll); this._poll = null;
    clearTimeout(this._suite); this._suite = null;
    if (this._recalc) { window.removeEventListener("resize", this._recalc); window.removeEventListener("scroll", this._recalc, true); this._recalc = null; }
    cacherFleche();
    if (!garderCible) { this._cible?.classList.remove(CLASSE_PULSE); this._cible = null; }
  }
  nettoyer() {
    this.arreterEtape();
    document.querySelectorAll(`.${CLASSE_PULSE}`).forEach(x => x.classList.remove(CLASSE_PULSE));
    document.body.classList.remove("te-tuto-sans-palette");
    if (TUTO_EN_COURS === this) TUTO_EN_COURS = null;
  }
  async terminer() {
    this._fini = true;
    const choix = String(this.etapes.at(-1)?.id ?? "").startsWith("choix-");   // il reprendra tout seul à la fiche
    try { if (!choix) localStorage.removeItem(CLE_REPRISE); } catch (e) {}
    if (!choix) ui.notifications.info("Tuto terminé. 🎓 Tuto (en haut à gauche) le rouvre quand tu veux.");
    if (!choix && !game.user.isGM) { try { await game.user.setFlag(MOD, "tutoFini", Date.now()); } catch (e) {} }
    return this.close();
  }
  exit() {
    if (!this._fini) ui.notifications.info("Tuto fermé. Pour le rouvrir : bouton « 🎓 Tuto » en haut à gauche, ou tape /tuto dans le chat.");
    this._fini = true;
    return this.close();
  }
  async close(options) { this._ferme = true; this.nettoyer(); return super.close(options); }
}
// Le MJ coupe le tuto (case « tuto » des Fonctions, ou le réglage du monde) : un panneau ouvert se ferme
Hooks.on("updateSetting", (reglage) => {
  try {
    if (![`${MOD}.fonctions`, `${MOD}.visiteGuidee`].includes(reglage?.key)) return;
    if (!tutoActif() && TUTO_EN_COURS) { TUTO_EN_COURS._teFini = true; TUTO_EN_COURS._fini = true; TUTO_EN_COURS.exit(); }
  } catch (e) {}
});
Hooks.on("renderApplicationV2", (app) => {
  try { if (TUTO_EN_COURS instanceof PanneauTuto && app !== TUTO_EN_COURS && !TUTO_EN_COURS._ferme) setTimeout(() => TUTO_EN_COURS?.auPremierPlan?.(), 50); } catch (e) {}
});
// Combat qui démarre : le panneau se replie (il reste là, le joueur le rouvre d'un clic)
Hooks.on("updateCombat", (c, chg) => { if ("started" in (chg ?? {}) && c?.started && TUTO_EN_COURS instanceof PanneauTuto && !TUTO_EN_COURS.minimized) { try { TUTO_EN_COURS.minimize(); } catch (e) {} } });

async function lancerPanneau({ chapitre = null, depuis = null, auto = false, essentiel = false } = {}) {
  try {
    try { if (TUTO_EN_COURS) { TUTO_EN_COURS._teFini = true; TUTO_EN_COURS._fini = true; await TUTO_EN_COURS.exit(); } } catch (e) {}
    // aucune visite guidée Foundry en cours, ni sa couche qui capte les clics : le panneau ne bloque rien
    try { const T = foundry.nue?.Tour; const t = T?.activeTour; if (t) t.exit?.(); } catch (e) {}
    try { if (!foundry.nue?.Tour?.activeTour) document.querySelectorAll(".tour-overlay, .tour-fadeout").forEach(x => x.remove()); } catch (e) {}
    const sansPerso = !game.user.isGM && !game.user.character;
    const etapes = construireParcours({ chapitre, depuis, essentiel, sansPerso });
    try { if (sansPerso && !chapitre && !depuis) localStorage.setItem(`${MOD}.tutoApresChoix`, "1"); } catch (e) {}
    // en bas, à droite du centre : ni sur la fiche ni sur la carte au milieu, au-dessus de la barre de raccourcis
    const largeur = 380;
    const left = Math.max(10, window.innerWidth - largeur - 330), top = Math.max(10, window.innerHeight - 420);
    const p = new PanneauTuto({ etapes, essentiel: !!essentiel && !chapitre, position: { width: largeur, left, top } });
    TUTO_EN_COURS = p;
    await p.render({ force: true });
    await p.aller(0);
    if (auto) { try { await game.user.setFlag(MOD, "tutoPremiereHeure", Date.now()); } catch (e) {} }
  } catch (e) {
    console.warn("Torg-MJ | tuto (panneau)", e);
    ui.notifications.warn("Le tuto n'a pas pu démarrer. Le livre d'aide (bouton livre en haut à gauche) reste disponible.");
  }
}
const ancienTuto = () => { try { return !!game.settings.get(MOD, "ancienTuto"); } catch (e) { return false; } };
function lancerTuto(opts = {}) { return ancienTuto() ? lancerVisiteGuidee(opts) : lancerPanneau(opts); }
Hooks.once("init", () => game.settings.register(MOD, "ancienTuto", {
  name: "Ancien tuto (bulles)", hint: "Coché : l'ancienne visite guidée en bulles, au lieu du panneau « lis, essaie, ✓ ».",
  scope: "client", config: true, type: Boolean, default: false
}));

/* --- Surligner un élément quelques secondes (« C'est ici ! ») --- */
function surligner(sel, texte = "C'est ici !") {
  let el = null; try { el = sel ? document.querySelector(sel) : null; } catch (e) {}
  if (!el || !el.getClientRects().length) return false;
  try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
  document.querySelectorAll(".te-sos-halo").forEach(h => h.remove());
  const r = el.getBoundingClientRect(), m = 6;
  const h = document.createElement("div");
  h.className = "te-sos-halo";
  Object.assign(h.style, { left: `${r.left - m}px`, top: `${r.top - m}px`, width: `${r.width + 2 * m}px`, height: `${r.height + 2 * m}px` });
  const l = document.createElement("span"); l.className = "te-sos-etiquette"; l.textContent = texte;
  if (r.top < 40) l.classList.add("dessous");
  h.append(l); document.body.append(h);
  setTimeout(() => h.remove(), 5000);
  return true;
}
async function ouvrirMaMain() {
  const a = game.user.character; if (!a) return false;
  try {
    const main = a.getDefaultHand?.();
    if (main?.sheet) { await main.sheet.render({ force: true }); return true; }
  } catch (e) {}
  return false;
}
// Message privé au MJ : petite fenêtre de saisie, puis chuchotement par l'API (pas de bricolage du champ du chat)
const echapper = (t) => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
async function parlerAuMJ() {
  const mjs = game.users.filter(u => u.isGM).map(u => u.id);
  if (!mjs.length) return ui.notifications.info("Aucun MJ dans ce monde.");
  let texte = null;
  try {
    texte = await foundry.applications.api.DialogV2.prompt({
      window: { title: "✋ Message privé au MJ" },
      content: `<p>Seul le MJ le verra.</p><textarea name="te-msg-mj" rows="4" style="width:100%" autofocus placeholder="Ta question…"></textarea>`,
      ok: { label: "Envoyer au MJ", icon: "fa-solid fa-paper-plane",
        callback: (ev, bouton) => bouton.form?.elements?.["te-msg-mj"]?.value ?? "" },
      rejectClose: false
    });
  } catch (e) { texte = null; }
  texte = String(texte ?? "").trim();
  if (!texte) return;
  try {
    await ChatMessage.create({ content: `<p>${echapper(texte).replace(/\n/g, "<br>")}</p>`, whisper: mjs });
    ui.notifications.info("Message envoyé au MJ (en privé).");
  } catch (e) { console.warn("Torg-MJ | message au MJ", e); ui.notifications.warn("Le message n'a pas pu partir : écris /w gm puis ton message dans le chat."); }
}
async function montrerOuEst(id) {
  const ent = OU_EST.find(x => x.id === id); if (!ent) return;
  const a = game.user.character;
  const sansPerso = () => ui.notifications.info("Tu n'as pas encore de personnage : le MJ t'en attribue un, ou onglet Acteurs → clic droit → M'attribuer ce personnage.");
  switch (ent.faire) {
    case "tuto": return ouvrirMenuTuto();
    case "livre": try { globalThis.TorgAideJoueurs?.ouvrir(); } catch (e) {} break;
    case "fiche": if (!a) return sansPerso(); await ouvrirMaFicheEtAttendre(); break;
    case "jeton":
      if (!canvas?.scene) return ui.notifications.info("Aucune carte n'est affichée pour l'instant.");
      if (!jetonsDuJoueur(game.user, canvas.scene).length) return ui.notifications.info("Ton jeton n'est pas sur cette carte : le MJ le posera.");
      await trouverJetonDe(game.user, canvas.scene.id); break;
    case "main":
      if (!a) return sansPerso();
      if (await ouvrirMaMain()) return;
      await ouvrirMaFicheEtAttendre();
      return surligner(resoudreCible([(c) => c.fiche && `${c.fiche} [data-action="openHand"]`], ctxTuto(), aLEcran), "Clique ici : ta main");
    case "chat": await ouvrirOnglet("chat"); break;
    case "combat": await ouvrirOnglet("combat"); break;
    case "ecran": return verifierEcran({ toujours: true });
    case "mj": return parlerAuMJ();
    case "perf": return ouvrirPerf();
    case "rappels": return RT.reactiver();
    case "info": return ui.notifications.info(libelles(ent.aide), { permanent: true });
    case "langue": return proposerFrancais({ manuel: true });
    case "heros": return ouvrirChoixHeros({ manuel: true });
    case "verif": return verifierMaFiche();
  }
  const sel = resoudreCible(ent.cibles, ctxTuto(), aLEcran);
  if (sel) surligner(sel, "C'est ici !");
  else if (!["jeton", "livre", "fiche"].includes(ent.faire)) ui.notifications.info(`« ${ent.label} » n'est pas à l'écran pour l'instant.`);
  if (ent.aide) ui.notifications.info(libelles(ent.aide), { permanent: true });
}

/* --- Fenêtre « 🆘 Où est… ? » --- */
class FenetreOuEst extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "te-ou-est", window: { title: "🆘 Où est… ?", icon: "fa-solid fa-life-ring" },
    position: { width: 300, height: "auto" }
  };
  async _renderHTML() {
    return `<div class="te-ou-est"><p class="te-note">Clique : je te le montre à l'écran.</p>
      ${OU_EST.map(e => `<button type="button" data-ou="${e.id}"><i class="fa-solid ${e.icone}"></i> ${e.label}</button>`).join("")}</div>`;
  }
  _replaceHTML(result, content) {
    content.innerHTML = result;
    content.querySelectorAll("[data-ou]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.ou;
      await this.close();
      try { await montrerOuEst(id); } catch (e) { console.warn("Torg-MJ | où est", e); }
    }));
  }
}
function ouvrirOuEst() {
  try { const f = foundry.applications.instances?.get("te-ou-est"); if (f) return f.close(); } catch (e) {}
  new FenetreOuEst().render({ force: true });
}

/* --- Fenêtre « 🎓 Tuto » : tout, reprendre, ou un chapitre --- */
// « Reprendre » : l'étape et le parcours (l'essentiel ou tout). Ancien format : l'identifiant seul.
function lireReprise() {
  let v = null; try { v = localStorage.getItem(CLE_REPRISE); } catch (e) {}
  if (!v) return null;
  try { const o = JSON.parse(v); if (o?.id) return { id: String(o.id), essentiel: !!o.essentiel }; } catch (e) {}
  return { id: v, essentiel: false };
}
class MenuTuto extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "te-menu-tuto", window: { title: "🎓 Tuto", icon: "fa-solid fa-graduation-cap" },
    position: { width: 300, height: "auto" }
  };
  async _renderHTML() {
    const reprise = lireReprise();
    const etRep = reprise && ETAPES_TUTO.concat(ETAPES_CHOIX_PERSO).find(e => e.id === reprise.id);
    const mj = game.user.isGM ? `<hr><p class="te-note">MJ : le tuto se lance seul à la 1re connexion de chaque joueur.</p>
      <button type="button" data-mj="reproposer"><i class="fa-solid fa-rotate"></i> Le reproposer à tous les joueurs</button>` : "";
    return `<div class="te-menu-tuto">
      <button type="button" data-tuto="essentiel" class="te-tuto-principal"><i class="fa-solid fa-play"></i> L'essentiel (10 min)</button>
      <button type="button" data-tuto="tout"><i class="fa-solid fa-list-check"></i> Tout le tuto (30 min)</button>
      ${etRep ? `<button type="button" data-tuto="reprendre"><i class="fa-solid fa-forward"></i> Reprendre : ${etRep.titre}</button>` : ""}
      <details class="te-menu-chapitres"><summary>Choisir un chapitre ▸</summary>
      ${CHAPITRES.map(c => `<button type="button" data-chap="${c.id}"><i class="fa-solid ${c.icone}"></i> ${c.titre}</button>`).join("")}</details>
      <label class="te-fct"><input type="checkbox" data-perso ${tutoPourMoi() ? "checked" : ""}> Me montrer les boutons 🎓 et 🆘</label>
      ${mj}</div>`;
  }
  _replaceHTML(result, content) {
    content.innerHTML = result;
    const reprise = lireReprise();
    const go = async (opts) => { await this.close(); lancerTuto(opts); };
    content.querySelector('[data-tuto="essentiel"]')?.addEventListener("click", () => go({ essentiel: true }));
    content.querySelector('[data-tuto="tout"]')?.addEventListener("click", () => go({}));
    content.querySelector('[data-tuto="reprendre"]')?.addEventListener("click", () => go({ depuis: reprise?.id, essentiel: !!reprise?.essentiel }));
    content.querySelectorAll("[data-chap]").forEach(b => b.addEventListener("click", () => go({ chapitre: b.dataset.chap })));
    content.querySelector("[data-perso]")?.addEventListener("change", async (ev) => {
      await game.settings.set(MOD, "tutoPerso", !!ev.target.checked);
      if (!ev.target.checked) ui.notifications.info("Boutons 🎓 et 🆘 masqués. Pour les retrouver : tape /tuto dans le chat.");
    });
    content.querySelector('[data-mj="reproposer"]')?.addEventListener("click", async () => {
      const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Reproposer le tuto ?" },
        content: "<p>Le tuto se relancera tout seul à la prochaine connexion de chaque joueur.</p>" });
      if (!ok) return;
      for (const u of game.users.filter(u => !u.isGM)) { try { await u.unsetFlag(MOD, "tutoPremiereHeure"); } catch (e) {} }
      ui.notifications.info("Le tuto sera reproposé à chaque joueur à sa prochaine connexion.");
    });
  }
}
function ouvrirMenuTuto() {
  if (!tutoActif()) return ui.notifications.info("Le tuto est coupé par le MJ (Fonctions Torg-MJ).");
  try { foundry.applications.instances?.get("te-menu-tuto")?.close(); } catch (e) {}
  // compact, juste à droite de la rangée de boutons dorés (v14 : en haut à gauche), placé après le rendu
  const app = new MenuTuto();
  Promise.resolve(app.render({ force: true })).then(() => {
    try {
      const boutons = [...document.querySelectorAll("#te-boutons-joueur button, #te-boutons-joueur .te-tuto-pastille")].filter(b => b.getClientRects().length);
      if (!boutons.length) return;
      const droite = Math.max(...boutons.map(b => b.getBoundingClientRect().right));
      const haut = Math.min(...boutons.map(b => b.getBoundingClientRect().top));
      const h = app.element?.offsetHeight ?? 300;
      app.setPosition({ left: Math.round(Math.min(window.innerWidth - 310, droite + 12)), top: Math.round(Math.max(10, Math.min(window.innerHeight - h - 10, haut))) });
    } catch (e) {}
  });
}
globalThis.TorgTuto = { ouvrir: ouvrirMenuTuto, lancer: lancerTuto, ouEst: ouvrirOuEst, montrer: montrerOuEst, parlerAuMJ };

/* --- Boutons du joueur, rangés en tête de la liste des joueurs (v14 : en haut à gauche, sous la barre des scènes) --- */
function ouvrirMaFiche() {
  const perso = game.user.character;
  if (perso) { const sh = perso.sheet; if (sh?.rendered && sh.minimized) { try { sh.maximize(); } catch (e) {} } return sh.render(true); }
  ui.notifications.info("Tu n'as pas encore de personnage : le MJ t'en attribue un (clic droit sur ton nom dans la liste des joueurs → Configuration de l'utilisateur).");
}
function boutonsTuto(barre) {
  let z = barre.querySelector("#te-tuto-boutons");
  if (!tutoVisible()) { z?.remove(); return; }
  if (z?.querySelector(".te-tuto-btn") && z.querySelector(".te-sos-btn")) return;
  z?.remove();   // ancienne rangée incomplète (sans 🆘) : refaite
  z = document.createElement("div"); z.id = "te-tuto-boutons";
  const t = document.createElement("button");
  t.type = "button"; t.className = "te-tuto-pastille te-tuto-btn";
  t.dataset.tooltip = "Tuto de la première heure : où est chaque chose (ou /tuto)";
  t.innerHTML = "🎓 Tuto"; t.addEventListener("click", ouvrirMenuTuto);
  z.append(t);
  // 🆘 pour tout le monde (le MJ aussi, pour essayer le tuto comme un joueur)
  const s = document.createElement("button");
  s.type = "button"; s.className = "te-tuto-pastille te-sos-btn";
  s.dataset.tooltip = "Je ne sais pas où c'est : je te le montre (Maj+O)";
  s.innerHTML = "🆘 Où est… ?"; s.addEventListener("click", ouvrirOuEst);
  z.append(s);
  barre.prepend(z);
}
function boutonVisite() {
  let barre = document.getElementById("te-boutons-joueur");
  if (!barre) {
    barre = document.createElement("div");
    barre.id = "te-boutons-joueur";
    const fiche = document.createElement("button");
    fiche.type = "button"; fiche.className = "te-bouton-rond te-ma-fiche";
    fiche.dataset.tooltip = "Ouvrir ma fiche de personnage (Maj+F)";
    fiche.innerHTML = '<i class="fa-solid fa-id-card"></i>';
    fiche.addEventListener("click", ouvrirMaFiche);
    barre.append(fiche);
  }
  boutonsTuto(barre);
  if (!barre.querySelector(".te-aide-btn")) {
    const a = document.createElement("button");
    a.type = "button"; a.className = "te-bouton-rond te-aide-btn";
    a.dataset.tooltip = "Aide des joueurs : le tuto illustré";
    a.innerHTML = '<i class="fa-solid fa-book-open"></i>';
    a.addEventListener("click", () => globalThis.TorgAideJoueurs?.ouvrir());
    barre.append(a);
  }
  if (!barre.querySelector(".te-journal-btn")) {
    const j = document.createElement("button");
    j.type = "button"; j.className = "te-bouton-rond te-journal-btn";
    j.dataset.tooltip = "Journal de combat : jets, dommages, Possibilités (Maj+J)";
    j.innerHTML = '<i class="fa-solid fa-scroll"></i>';
    j.addEventListener("click", () => globalThis.TorgJournalCombat?.basculer());
    barre.append(j);
  }
  if (!barre.querySelector(".te-perf-btn")) {
    const q = document.createElement("button");
    q.type = "button"; q.className = "te-bouton-rond te-perf-btn";
    q.dataset.tooltip = "Mon ordinateur rame ? Qualité graphique de cet ordinateur (/pc)";
    q.innerHTML = '<i class="fa-solid fa-gauge-simple"></i>';
    q.addEventListener("click", () => ouvrirPerf());
    barre.append(q);
  }
  // En tête de la liste des joueurs (v14 : en haut à gauche, sous la barre des scènes) ; sinon en haut à droite
  const joueurs = document.getElementById("players");
  if (joueurs) { if (barre.parentElement !== joueurs) joueurs.prepend(barre); barre.classList.remove("te-flottant"); }
  else { if (!barre.parentElement) document.body.appendChild(barre); barre.classList.add("te-flottant"); }
  setTimeout(() => decalerRangee(barre), 200);
}
// Un petit élément de Foundry posé par-dessus le début de la rangée (avatar du joueur) : la rangée se décale de sa largeur
function decalerRangee(barre) {
  try {
    barre.style.marginLeft = "";
    const r = barre.getBoundingClientRect(); if (!r.width) return;
    const dessus = document.elementsFromPoint(r.left + 6, r.top + Math.min(14, r.height / 2))
      .find(x => !barre.contains(x) && !x.contains(barre) && x.getBoundingClientRect().width < 80);
    if (!dessus) return;
    const d = dessus.getBoundingClientRect();
    if (d.right > r.left && d.left <= r.left + 6) barre.style.marginLeft = `${Math.ceil(d.right - r.left + 4)}px`;
  } catch (e) {}
}
Hooks.on("renderPlayers", () => { if (game.settings.get(MOD, "visiteGuidee")) setTimeout(boutonVisite, 0); });
Hooks.on("renderPlayerList", () => { if (game.settings.get(MOD, "visiteGuidee")) setTimeout(boutonVisite, 0); });

// Commandes de chat /tuto et /sos (rien n'est envoyé dans le chat)
Hooks.on("chatMessage", (_log, message) => {
  // en v14 le message arrive en HTML (<p>/tuto</p>) : on enlève les balises
  const m = String(message ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim().toLowerCase();
  if (m === "/tuto") { if (tutoActif()) { ouvrirMenuTuto(); } else ui.notifications.info("Le tuto est coupé par le MJ."); return false; }
  if (m === "/sos" || m === "/ouest") { if (tutoActif()) ouvrirOuEst(); else ui.notifications.info("Le tuto est coupé par le MJ."); return false; }
});

Hooks.once("init", () => {
  game.keybindings.register(MOD, "maFiche", {
    name: "Ouvrir ma fiche de personnage", editable: [{ key: "KeyF", modifiers: ["Shift"] }],
    onDown: () => { ouvrirMaFiche(); return true; }
  });
  game.keybindings.register(MOD, "ouEst", {
    name: "🆘 Je ne sais pas où c'est", hint: "Ouvre la liste « Où est… ? » : un clic montre l'élément à l'écran.",
    editable: [{ key: "KeyO", modifiers: ["Shift"] }],   // Maj+H ouvre déjà la gestion des cartes du système
    onDown: () => { if (!tutoActif()) return false; ouvrirOuEst(); return true; }
  });
  game.settings.register(MOD, "visiteGuidee", {
    name: "Tuto de la première heure (joueurs)",
    hint: "Visite pas à pas de l'écran, lancée seule à la première connexion de chaque joueur, et boutons « 🎓 Tuto » et « 🆘 Où est… ? » en haut à gauche. Décoché : rien de tout ça, ni la rangée de boutons dorés.",
    scope: "world", config: true, type: Boolean, default: true, requiresReload: true
  });
  game.settings.register(MOD, "tutoPerso", {
    name: "Tuto et bouton 🆘 pour moi",
    hint: "Décoche pour masquer les boutons 🎓 Tuto et 🆘 et ne plus voir le tuto se lancer seul. /tuto dans le chat le rouvre toujours.",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: () => { const b = document.getElementById("te-boutons-joueur"); if (b) boutonsTuto(b); }
  });
});
Hooks.once("ready", () => {
  if (!game.settings.get(MOD, "visiteGuidee")) return;
  boutonVisite();
  setTimeout(essayerTutoAuto, 4500);
});
// Après le choix du personnage : « L'essentiel » reprend tout seul à « Ouvrir ma fiche » si le joueur ne l'a jamais fini
let _teTutoApresCombat = false;
function lancerTutoApresChoix() {
  if (game.combat?.started) { _teTutoApresCombat = true; ui.notifications.info("Le tuto démarrera à la fin du combat (ou tape /tuto)."); return; }
  if (TUTO_EN_COURS) return;
  setTimeout(() => {
    if (TUTO_EN_COURS) return;   // l'autre chemin (lancement automatique) est passé entre-temps : un seul panneau
    // jamais vu « Bienvenue » (le tuto automatique n'a pas encore tourné) : L'essentiel depuis le début
    if (!game.user.getFlag(MOD, "tutoPremiereHeure")) { _teTutoAutoFait = true; return lancerTuto({ auto: true, essentiel: true }); }
    lancerTuto({ depuis: "ma-fiche", essentiel: true });
  }, 1500);
}
Hooks.on("updateUser", (u, chg) => {
  if (!u.isSelf || !("character" in chg) || !chg.character || !tutoVisible() || game.user.isGM) return;
  let attend = false; try { attend = localStorage.getItem(`${MOD}.tutoApresChoix`) === "1"; } catch (e) {}
  try { localStorage.removeItem(`${MOD}.tutoApresChoix`); } catch (e) {}
  if (!attend && game.user.getFlag(MOD, "tutoFini")) return;
  lancerTutoApresChoix();
});
Hooks.on("deleteCombat", () => { if (_teTutoApresCombat && !game.combat?.started) { _teTutoApresCombat = false; lancerTutoApresChoix(); } });
Hooks.on("updateCombat", (c, chg) => { if (_teTutoApresCombat && "started" in (chg ?? {}) && !c.started) { _teTutoApresCombat = false; lancerTutoApresChoix(); } });
const FENETRES_AVANT_TUTO = ["te-ecran", "te-perf", "te-heros"];
// Lancement automatique : 1re connexion d'un joueur, jamais pendant un combat (il attendra la fin du combat)
let _teTutoAutoFait = false;
function essayerTutoAuto() {
  if (_teTutoAutoFait || game.user.isGM || !tutoVisible() || game.user.getFlag(MOD, "tutoPremiereHeure")) return;
  if (TUTO_EN_COURS) return;   // un panneau est déjà là (lancé après le choix du héros)
  if (game.combat?.started) return;
  if (_teLangueEnCours || Date.now() - _teLangueFiniA < 4000) { setTimeout(essayerTutoAuto, 2500); return; }   // laisser passer l'écran juste après la question de langue
  if (_teHerosEnCours) { setTimeout(essayerTutoAuto, 2500); return; }   // la fenêtre « Choisis ton héros » passe avant le tuto
  // la « Qualité graphique » n'a pas encore été proposée (elle attend la fenêtre écran) : le tuto attend aussi
  try { if (!game.settings.get(MOD, "perfDemande") && !game.settings.get(MOD, "perfProfil")) { setTimeout(essayerTutoAuto, 2500); return; } } catch (e) {}
  // d'abord régler l'écran et la « Qualité graphique » de la 1re connexion : le tuto attend que ces fenêtres soient fermées
  try {
    if (_tePerfEnCours || FENETRES_AVANT_TUTO.some(id => foundry.applications.instances?.get(id)?.rendered)) { setTimeout(essayerTutoAuto, 2500); return; }
  } catch (e) {}
  _teTutoAutoFait = true;
  lancerTuto({ auto: true, essentiel: true });
}
Hooks.on("deleteCombat", () => setTimeout(essayerTutoAuto, 1500));
Hooks.on("updateCombat", (c, chg) => { if ("started" in chg || "round" in chg) setTimeout(essayerTutoAuto, 1500); });

/* ===== 21 bis. Les messages d'erreur des joueurs remontent au MJ, et la taille de la fenêtre est vérifiée =====
   Un joueur voit un message rouge (erreur) ou orange (avertissement) : le MJ en reçoit une copie en chuchotement
   « ⚠ joueur : message », une seule fois par message et par session, 6 au plus par minute. L'affichage chez le joueur
   ne change pas. Les messages déjà à l'écran au chargement (ex. « fenêtre trop petite ») sont lus aussi.
   À la connexion, si la fenêtre fait moins de 1024 de large ou 650 de haut (la fiche Torg se tasse dessous), une petite fenêtre donne les réglages, et le MJ est prévenu une fois. */
const REMONTES = new Set();
let _teRemonteesMinute = [];
function remonterAuMJ(texte, { type = "warning", forcer = false } = {}) {
  try {
    if (game.user.isGM) return;
    if (!forcer && !actif("remonteeErreurs")) return;
    const brut = String(texte ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!brut || REMONTES.has(brut)) return;
    const mjs = game.users.filter(u => u.isGM).map(u => u.id);
    if (!mjs.length) return;
    const t = Date.now(); _teRemonteesMinute = _teRemonteesMinute.filter(x => t - x < 60000);
    if (_teRemonteesMinute.length >= 6) return;
    REMONTES.add(brut); _teRemonteesMinute.push(t);
    const icone = type === "error" ? "⛔" : type === "ecran" ? "🖥️" : "⚠";
    // pas de verrou : chaque message distinct part (les doublons et la limite de 6 par minute bornent tout)
    Promise.resolve(ChatMessage.create({
      content: `<p>${icone} <b>${echapper(game.user.name)}</b> : ${echapper(brut)}</p>`,
      whisper: mjs, flags: { [MOD]: { remontee: true } }
    })).catch(e => console.warn("Torg-MJ | remontée au MJ", e));
  } catch (e) { console.warn("Torg-MJ | remontée au MJ", e); }
}
function texteNotification(message, options) {
  let m = message;
  // une clé de traduction seulement si Foundry la connaît, sinon le texte tel quel
  try { if (options?.localize && typeof m === "string" && game.i18n.has?.(m)) m = options?.format ? game.i18n.format(m, options.format) : game.i18n.localize(m); } catch (e) {}
  return typeof m === "string" ? m : (m?.message ?? String(m ?? ""));
}
// On enveloppe les méthodes de l'objet ui.notifications (API publique : notify, warn, error), sans rien changer à leur effet
function brancherNotifications() {
  const N = ui.notifications;
  if (!N || N._teBranche) return;
  N._teBranche = true;
  for (const [nom, type] of [["warn", "warning"], ["error", "error"]]) {
    const orig = N[nom];
    if (typeof orig !== "function") continue;
    N[nom] = function (message, options = {}) {
      const r = orig.call(this, message, options);
      try { remonterAuMJ(texteNotification(message, options), { type }); } catch (e) {}
      return r;
    };
  }
  const notify = N.notify;
  if (typeof notify === "function") {
    N.notify = function (message, type = "info", options = {}) {
      const r = notify.call(this, message, type, options);
      try { if (type === "error" || type === "warning") remonterAuMJ(texteNotification(message, options), { type }); } catch (e) {}
      return r;
    };
  }
}
// Messages déjà affichés avant le branchement (ex. l'avertissement de Foundry sur la taille de la fenêtre)
function lireMessagesAffiches() {
  document.querySelectorAll("#notifications .notification.error, #notifications .notification.warning").forEach(el => {
    remonterAuMJ(el.textContent, { type: el.classList.contains("error") ? "error" : "warning" });
  });
}
Hooks.once("setup", () => { try { if (!game.user.isGM) brancherNotifications(); } catch (e) {} });
Hooks.once("ready", () => {
  if (game.user.isGM) return;
  try { brancherNotifications(); } catch (e) {}
  setTimeout(lireMessagesAffiches, 1500);
});

/* --- Taille de la fenêtre --- */
const ECRAN_MIN = { l: 1024, h: 768, fiche: 650 };
function etatEcran() {
  const l = window.innerWidth, h = window.innerHeight;
  return { l, h, zoom: Math.round((window.devicePixelRatio || 1) * 100), ok: l >= ECRAN_MIN.l && h >= ECRAN_MIN.fiche, ficheOk: h >= ECRAN_MIN.fiche };
}
class FenetreEcran extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "te-ecran", window: { title: "🖥️ Ta fenêtre est trop petite", icon: "fa-solid fa-display" },
    position: { width: 420, height: "auto" }
  };
  async _renderHTML() {
    const e = etatEcran();
    const verdict = e.ok
      ? `<p class="te-ecran-ok">✅ <b>${e.l} × ${e.h}</b> : c'est bon !</p>`
      : `<p class="te-ecran-ko">Ta fenêtre fait <b>${e.l} × ${e.h}</b> pixels. Il faut au moins <b>${ECRAN_MIN.l}</b> de large et <b>${ECRAN_MIN.fiche}</b> de haut${e.ficheOk ? "" : ` (en dessous, la fiche se tasse et en perd la moitié)`} ; ${ECRAN_MIN.l} × ${ECRAN_MIN.h} est l'idéal.</p>`;
    return `<div class="te-ecran">${verdict}
      <p>Essaie, dans l'ordre (puis <b>Revérifier</b>) :</p>
      <ol>
        <li><kbd>F11</kbd> : plein écran (F11 à nouveau pour en sortir).</li>
        <li><kbd>Ctrl</kbd>+<kbd>−</kbd> une ou deux fois : dézoomer (90 %, 80 %) si c'est encore trop juste.</li>
        <li><kbd>Ctrl</kbd>+<kbd>0</kbd> seulement si tu avais trop zoomé : remet le zoom à 100 % (zoom actuel ≈ ${e.zoom} %, échelle de Windows comprise).</li>
        <li>Windows : <b>clic droit sur le bureau → Paramètres d'affichage → Échelle</b> : 100 % ou 125 %.</li>
      </ol>
      <div class="te-fct-boutons">
        <button type="button" data-ecran="reverifier"><i class="fa-solid fa-rotate"></i> Revérifier</button>
        <button type="button" data-ecran="taire"><i class="fa-solid fa-bell-slash"></i> Ne plus me prévenir</button>
        <button type="button" data-ecran="fermer"><i class="fa-solid fa-xmark"></i> Fermer</button>
      </div></div>`;
  }
  _replaceHTML(result, content) {
    content.innerHTML = result;
    content.querySelector('[data-ecran="reverifier"]')?.addEventListener("click", () => {
      if (etatEcran().ok) { ui.notifications.info("La fenêtre a la bonne taille, c'est réglé !"); return this.close(); }
      this.render();
    });
    content.querySelector('[data-ecran="taire"]')?.addEventListener("click", () => {
      try { localStorage.setItem(`${MOD}.ecranTaire`, "1"); } catch (e) {}
      this.close();
    });
    content.querySelector('[data-ecran="fermer"]')?.addEventListener("click", () => this.close());
  }
}
function verifierEcran({ toujours = false } = {}) {
  try {
    const e = etatEcran();
    if (!toujours) {
      if (game.user.isGM || !actif("verifEcran") || e.ok) return;
      let tais = false; try { tais = localStorage.getItem(`${MOD}.ecranTaire`) === "1"; } catch (er) {}
      // le MJ est prévenu une fois par session, même si le joueur a demandé le silence
      let deja = false; try { deja = sessionStorage.getItem(`${MOD}.ecranSignale`) === "1"; } catch (er) {}
      if (!deja) {
        try { sessionStorage.setItem(`${MOD}.ecranSignale`, "1"); } catch (er) {}
        remonterAuMJ(`fenêtre ${e.l} × ${e.h} (zoom ≈ ${e.zoom} %), il faut au moins ${ECRAN_MIN.l} de large et ${ECRAN_MIN.fiche} de haut`, { type: "ecran", forcer: true });
      }
      if (tais) return;
    }
    try { foundry.applications.instances?.get("te-ecran")?.close(); } catch (er) {}
    new FenetreEcran().render({ force: true });
  } catch (e) { console.warn("Torg-MJ | vérification de l'écran", e); }
}
globalThis.TorgEcran = { verifier: () => verifierEcran({ toujours: true }), etat: etatEcran };
Hooks.once("ready", () => {
  // après la question de langue (ou tout de suite s'il n'y en a pas) : l'écran d'abord, la qualité graphique 1 s après
  LANGUE_REGLEE.then(() => setTimeout(() => verifierEcran(), 1500));
});

/* ===== 21 ter. « Ton Foundry est-il en français ? » (une seule fois par ordinateur)
   À la 1re connexion d'un joueur, avant toute autre fenêtre : si Foundry n'est pas en français, on propose de le passer
   en français (un clic, Foundry se recharge). Réponse « Non » : on ne redemande plus ; le réglage reste dans
   🆘 → « 🇫🇷 Passer en français » et dans l'aide (page « Problème d'affichage »). Déjà en français : aucune question. */
let _teLangueEnCours = false;
let _teLangueFiniA = 0;
let _teLangueFin = () => {};
const LANGUE_REGLEE = new Promise(r => { _teLangueFin = r; });
Hooks.once("init", () => {
  game.settings.register(MOD, "langueDemandee", { scope: "client", config: false, type: Boolean, default: false });
});
async function passerEnFrancais() {
  const dispo = CONFIG.supportedLanguages ?? {};
  if (Object.keys(dispo).length && !("fr" in dispo)) {
    ui.notifications.warn("Le français n'est pas installé dans ce Foundry : préviens le MJ.", { permanent: true });
    return false;
  }
  try { await game.settings.set("core", "language", "fr"); setTimeout(() => window.location.reload(), 300); return true; }
  catch (e) {
    console.warn("Torg-MJ | langue", e);
    ui.notifications.warn("Je n'ai pas pu changer la langue. À la main : Paramètres (Settings) → Configurer les paramètres (Configure Settings) → Langue (Language) → Français, puis enregistrer (Save).", { permanent: true });
    return false;
  }
}
async function proposerFrancais({ manuel = false } = {}) {
  const enFr = String(game.i18n?.lang ?? "").toLowerCase().startsWith("fr");
  if (enFr) { if (manuel) ui.notifications.info("Ton Foundry est déjà en français."); return; }
  _teLangueEnCours = true;
  let oui = false;
  try {
    oui = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Langue / Language" },
      content: `<p><b>Ton Foundry est en anglais.</b> La table joue en français : les boutons (Lancer, Terminé, Annulation des dommages…) seront en français.</p>
        <p>Passer en français ? Foundry va se recharger.</p><p><i>Your Foundry is in English. Switch to French?</i></p>`,
      yes: { label: "Oui, en français", icon: "fa-solid fa-check", default: true },
      no: { label: "Non, garder l'anglais", icon: "fa-solid fa-xmark" },
      rejectClose: false
    });
  } catch (e) { console.warn("Torg-MJ | langue", e); }
  try { await game.settings.set(MOD, "langueDemandee", true); } catch (e) {}
  if (oui && await passerEnFrancais()) return;   // rechargement : le drapeau reste levé
  _teLangueEnCours = false; _teLangueFiniA = Date.now(); _teLangueFin();
  if (!oui) ui.notifications.info("D'accord. Pour changer plus tard : bouton 🆘 → « 🇫🇷 Passer en français ».", { permanent: true });
}
Hooks.once("ready", () => {
  if (game.user.isGM) return _teLangueFin();
  let deja = true; try { deja = game.settings.get(MOD, "langueDemandee"); } catch (e) {}
  if (deja || String(game.i18n?.lang ?? "").toLowerCase().startsWith("fr")) return _teLangueFin();
  _teLangueEnCours = true;   // posé tout de suite : l'écran, la qualité graphique et le tuto attendent
  setTimeout(() => proposerFrancais(), 1500);
});

/* ===== 17 bis. Aide de jeu toujours accessible : bouton « ? » dans la barre de titre de la fiche =====
   Si l'onglet n'apparaît pas (la fiche du système dessine ses onglets elle-même), ce bouton ouvre la même aide
   dans une petite fenêtre à part. */
async function ouvrirAide() {
  const rendre = foundry.applications?.handlebars?.renderTemplate ?? globalThis.renderTemplate;
  let html = await rendre(`modules/${MOD}/templates/aide.hbs`, { tab: { cssClass: "active", group: "teAide", id: "teAide" } });
  html = `<div class="te-aide-fenetre">${html}</div>`;
  const D = foundry.applications.api.DialogV2;
  new D({ window: { title: "Aide de jeu", icon: "fa-solid fa-circle-question", resizable: true },
          position: { width: 560, height: Math.min(760, window.innerHeight - 60) },
          content: html, buttons: [{ action: "ok", label: "Fermer", default: true }] }).render({ force: true });
}
Hooks.on("renderActorSheetV2", (app, element) => {
  if (!game.settings.get(MOD, "ongletAide")) return;
  const acteur = app.document ?? app.actor;
  if (acteur?.type !== "stormknight") return;
  const fenetre = app.element;
  const entete = fenetre?.querySelector(".window-header");
  if (!entete || entete.querySelector(".te-bouton-aide")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "header-control icon fa-solid fa-circle-question te-bouton-aide";
  b.dataset.tooltip = "Aide de jeu (règles rapides)";
  b.setAttribute("aria-label", "Aide de jeu");
  b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); ouvrirAide(); });
  const fermer = entete.querySelector('[data-action="close"]');
  entete.insertBefore(b, fermer ?? null);
});

/* ===== 22. Choisir un archétype sans abîmer l'original =====
   Quand un joueur reçoit comme personnage un acteur « modèle » (dossier Archétypes / Pré-tirés / Modèles,
   ou marqué modèle), le MJ crée tout seul une copie à son nom et la lui attribue : l'original reste intact. */
const RE_MODELES = /arch[ée]typ|pr[ée].?tir|mod[eè]le|template|player.?character/i;
function estModele(a) {
  if (!a || a.getFlag(MOD, "copiePerso")) return false;
  if (a.getFlag(MOD, "modele")) return true;
  for (let f = a.folder; f; f = f.folder) if (RE_MODELES.test(f.name)) return true;
  return false;
}
async function copierPourJoueur(user, modele) {
  const { OWNER, OBSERVER } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  let dossier = game.folders.find(f => f.type === "Actor" && f.name === "Personnages des joueurs");
  if (!dossier) dossier = await Folder.create({ name: "Personnages des joueurs", type: "Actor", color: "#7a5c1e" });
  const data = modele.toObject();
  delete data._id;
  data.name = `${modele.name} (${user.name})`;
  data.folder = dossier.id;
  data.ownership = { default: OBSERVER, [user.id]: OWNER };
  foundry.utils.setProperty(data, `flags.${MOD}.copiePerso`, { modele: modele.uuid, joueur: user.id });
  if (data.prototypeToken) { data.prototypeToken.actorLink = true; data.prototypeToken.name = data.name; }
  const copie = await Actor.create(data);
  await user.update({ character: copie.id });
  ui.notifications.info(`${user.name} reçoit « ${copie.name} », une copie de l'archétype (l'original n'est pas modifié).`);
  ChatMessage.create({ whisper: game.users.filter(u => u.isGM || u.id === user.id).map(u => u.id),
    content: `<p>🎭 <b>${user.name}</b> joue <b>${copie.name}</b> (copie de l'archétype « ${modele.name} »). Ouvre ta fiche avec le bouton <i class="fa-solid fa-id-card"></i> ou les touches <b>Maj+F</b>.</p>` });
}
Hooks.on("updateUser", (user, chg) => {
  if (!estResponsable() || user.isGM || !chg.character) return;
  const a = game.actors.get(chg.character);
  if (estModele(a)) copierPourJoueur(user, a);
});

/* ===== 23. Barre de titre de la fiche : jeton à glisser + « entrer dans le combat » ===== */
async function entrerEnCombat(acteur) {
  const scene = canvas?.scene;
  const jetons = acteur.getActiveTokens(true, true).filter(t => t.parent === scene);
  if (!jetons.length) return ui.notifications.warn(`Pose d'abord le jeton de ${acteur.name} sur la carte (glisse-le depuis la barre de titre de la fiche).`);
  const combat = game.combats.find(c => c.scene === scene || !c.scene) ?? game.combat;
  if (!combat) return ui.notifications.warn("Aucune rencontre en cours sur cette scène : le MJ doit d'abord créer le combat.");
  const absents = jetons.filter(t => !combat.combatants.some(c => c.tokenId === t.id));
  if (!absents.length) return ui.notifications.info(`${acteur.name} est déjà dans le combat.`);
  try {
    await combat.createEmbeddedDocuments("Combatant", absents.map(t => ({ tokenId: t.id, sceneId: scene.id, actorId: acteur.id, hidden: t.hidden })));
    ui.notifications.info(`${acteur.name} entre dans le combat.`);
  } catch (e) {
    ui.notifications.error("Impossible d'entrer dans le combat : demande au MJ (droits insuffisants).");
  }
}
Hooks.on("renderActorSheetV2", (app) => {
  const acteur = app.document ?? app.actor;
  if (!actif("enteteJeton")) return;
  if (!acteur || !["stormknight", "threat", "vehicle"].includes(acteur.type) || !acteur.isOwner) return;
  const entete = app.element?.querySelector(".window-header");
  if (!entete || entete.querySelector(".te-jeton-glisser")) return;
  const fermer = entete.querySelector('[data-action="close"]');
  // Jeton à glisser sur la carte
  const img = document.createElement("img");
  img.className = "te-jeton-glisser";
  img.src = acteur.prototypeToken?.texture?.src || acteur.img;
  img.draggable = true;
  img.dataset.tooltip = "Glisse ce jeton sur la carte pour placer ton personnage";
  img.addEventListener("dragstart", (ev) => {
    ev.stopPropagation();
    ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "Actor", uuid: acteur.uuid }));
  });
  img.addEventListener("mousedown", (ev) => ev.stopPropagation()); // ne pas déplacer la fenêtre
  // Entrer dans le combat
  const b = document.createElement("button");
  b.type = "button";
  b.className = "header-control icon fa-solid fa-swords te-entrer-combat";
  b.dataset.tooltip = "Entrer dans le combat (rencontre en cours)";
  b.setAttribute("aria-label", "Entrer dans le combat");
  b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); entrerEnCombat(acteur); });
  entete.insertBefore(img, entete.querySelector(".te-bouton-aide") ?? fermer ?? null);
  entete.insertBefore(b, entete.querySelector(".te-bouton-aide") ?? fermer ?? null);
});

/* ===== 24. Le joueur prend ou abandonne son personnage lui-même (onglet Acteurs, clic droit / ⋮) =====
   « M'attribuer ce personnage » : copie si c'est un archétype, sinon attribution directe.
   « Abandonner ce personnage » : après confirmation, la copie est supprimée et le joueur peut en reprendre un.
   Le joueur n'a pas les droits pour le faire : la demande part au MJ connecté, qui l'exécute tout seul. */
const CANAL = `module.${MOD}`;
// Une copie de joueur : marquée par le module, ou rangée dans « Personnages des joueurs »
function estCopie(a) {
  if (!a) return false;
  if (a.getFlag(MOD, "copiePerso")) return true;
  for (let f = a.folder; f; f = f.folder) if (f.name === "Personnages des joueurs") return true;
  return false;
}
// Le personnage actuel du joueur (un personnage rangé dans « Anciens PJ » ne compte plus)
function persoActuel(u = game.user) {
  const c = u.character;
  return c && !c.getFlag(MOD, "ancienPJ") ? c : null;
}
const idDe = (li) => { const el = li?.[0] ?? li; return el?.dataset?.entryId ?? el?.dataset?.documentId ?? el?.dataset?.actorId; };
const valeurXP = (a) => {
  const x = a.system?.xp;
  const v = typeof x === "number" ? x : (x?.earned ?? x?.value ?? x?.total ?? a.system?.details?.xp);
  return Number.isFinite(Number(v)) ? Number(v) : null;
};
function proprietaireJoueur(a) {
  return game.users.find(u => !u.isGM && a.testUserPermission(u, "OWNER"));
}
async function executerPrendre(user, a) {
  if (!user || !a || persoActuel(user)) return;
  const ancien = a.getFlag(MOD, "ancienPJ");
  if (ancien) {
    // Son propre ancien PJ : il le reprend (de nouveau propriétaire, rangé avec les personnages des joueurs)
    if (ancien.joueur !== user.id && !user.isGM) return;
    let dossier = game.folders.find(f => f.type === "Actor" && f.name === "Personnages des joueurs");
    if (!dossier) dossier = await Folder.create({ name: "Personnages des joueurs", type: "Actor", color: "#7a5c1e" });
    await a.update({ folder: dossier.id, [`ownership.${user.id}`]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER, [`flags.${MOD}.-=ancienPJ`]: null });
    await user.update({ character: a.id });
    ChatMessage.create({ whisper: game.users.filter(u => u.isGM || u.id === user.id).map(u => u.id),
      content: `<p>↩️ <b>${user.name}</b> reprend <b>${a.name}</b>.</p>` });
    return;
  }
  // Son propre personnage (déjà à lui) : simple attribution. Tout le reste : TOUJOURS une copie, l'original ne bouge jamais.
  if (a.getFlag(MOD, "copiePerso")?.joueur === user.id || (a.getFlag(MOD, "copiePerso") && a.testUserPermission(user, "OWNER"))) {
    await user.update({ character: a.id });
    return;
  }
  // un original dont ce joueur a déjà une copie non abandonnée (attribution retirée par le MJ) : il la retrouve, pas de doublon
  const sienne = game.actors.find(x => { const f = x.getFlag(MOD, "copiePerso"); return f?.modele === a.uuid && f.joueur === user.id && !x.getFlag(MOD, "ancienPJ"); });
  if (sienne) { await user.update({ character: sienne.id }); return; }
  return copierPourJoueur(user, a);
}
async function executerAbandonner(user, a, { parMJ = false } = {}) {
  if (!user || !a || user.character?.id !== a.id) return;
  if (!estCopie(a)) {
    // Jamais un original : on retire seulement l'attribution, sans déplacer ni marquer le personnage
    await user.update({ character: null });
    return;
  }
  const { OBSERVER } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  // Le personnage n'est pas supprimé : il part dans « Anciens PJ », consultable par son joueur (historique, XP)
  let dossier = game.folders.find(f => f.type === "Actor" && f.name === "Anciens PJ");
  if (!dossier) dossier = await Folder.create({ name: "Anciens PJ", type: "Actor", color: "#555555" });
  await user.update({ character: null });
  const date = new Date().toLocaleDateString("fr-FR");
  await a.update({
    folder: dossier.id,
    [`ownership.${user.id}`]: OBSERVER,
    [`flags.${MOD}.ancienPJ`]: { joueur: user.id, nomJoueur: user.name, date, xp: valeurXP(a) }
  });
  ChatMessage.create({ whisper: game.users.filter(u => u.isGM || u.id === user.id).map(u => u.id),
    content: parMJ
      ? `<p>🔓 Le MJ a libéré <b>${a.name}</b> (joué par <b>${user.name}</b>, ${date}) : la copie est rangée dans <b>Anciens PJ</b>, le pré-tiré est de nouveau disponible.</p>`
      : `<p>🚪 <b>${user.name}</b> a abandonné <b>${a.name}</b> (${date}). Il est rangé dans <b>Anciens PJ</b>, consultable mais plus jouable. Un nouveau personnage se choisit dans l'onglet Acteurs.</p>` });
}
let attenteAttribution = null, minuteurAttente = null;
function demanderAuMJ(type, actorId, extra = {}) {
  if (game.user.isGM) {
    const a = game.actors.get(actorId);
    return type === "prendre" ? executerPrendre(game.user, a) : executerAbandonner(game.user, a);
  }
  if (!game.users.some(u => u.isGM && u.active)) return ui.notifications.warn("Le MJ doit être connecté pour cela.");
  if (attenteAttribution) return ui.notifications.warn("Une demande est déjà en cours : attends la réponse du MJ.");
  attenteAttribution = actorId;
  ui.actors?.render();
  game.socket.emit(CANAL, { ...extra, type, actorId, userId: game.user.id });
  ui.notifications.info("Demande envoyée au MJ…");
  minuteurAttente = setTimeout(() => {
    attenteAttribution = null; ui.actors?.render();
    Hooks.callAll("torgEtatsAttribution", { ok: false });   // la fenêtre « Choisis ton héros » se débloque
    ui.notifications.error("Le MJ n'a pas répondu. Le MJ doit relancer le monde (retour à l'écran d'accueil puis Lancer le monde) après la mise à jour du module.");
  }, 8000);
}
const enCours = new Set();
const herosEnCoursMJ = new Set();   // un acteur demandé par un joueur : un second joueur ne peut pas le prendre en même temps
// Côté MJ : ce joueur a-t-il le droit de prendre cet acteur ? Renvoie le texte du refus, ou "" si c'est permis.
function refusPrendre(user, a) {
  if (!a || a.type !== "stormknight") return "Ce personnage ne peut pas être pris.";
  const ancien = a.getFlag(MOD, "ancienPJ");
  if (ancien && ancien.joueur !== user.id) return "Ce personnage ne peut pas être pris.";
  const c = a.getFlag(MOD, "copiePerso");
  const aLui = !!ancien || (estCopie(a) && (c?.joueur === user.id || (!!c && a.testUserPermission(user, "OWNER"))));
  if (estCopie(a) && !aLui) return "Ce personnage est déjà celui d'un autre joueur.";
  let pretires = []; try { pretires = originauxPretires(); } catch (e) {}
  if (!aLui && actif("choixHeros") && pretires.length && !pretires.includes(a)) return "Ce héros n'est pas proposé.";
  // « déjà pris » seulement pour un pré-tiré : deux joueurs peuvent avoir chacun une copie du même archétype
  const pris = (aLui || !pretires.includes(a)) ? null : prisPar(a, user);
  if (pris) return `${a.name} est déjà pris par ${pris.name}. Choisis un autre héros.`;
  return "";
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, async (msg) => {
    if (msg?.type === "reponse") {
      if (msg.userId !== game.user.id) return;
      attenteAttribution = null; clearTimeout(minuteurAttente);
      ui.actors?.render();
      if (msg.ok) ui.notifications.info(msg.texte); else ui.notifications.warn(msg.texte);
      Hooks.callAll("torgEtatsAttribution", msg);   // la fenêtre « Choisis ton héros » se ferme ou se rafraîchit
      return;
    }
    // « Choisis ton héros » : le joueur demande la liste des pré-tirés, le MJ (qui voit tous les acteurs) la renvoie
    if (msg?.type === "heros") { if (msg.userId === game.user.id) _teHerosAttente?.fin(Array.isArray(msg.liste) ? msg.liste : []); return; }
    if (msg?.type === "listeHeros") {
      if (!estResponsable()) return;
      let liste = [];
      try { const u = game.users.get(msg.userId); if (u && actif("choixHeros")) liste = listeHerosPour(u); } catch (e) { console.warn("Torg-MJ | liste des pré-tirés", e); }
      game.socket.emit(CANAL, { type: "heros", userId: msg.userId, liste });
      return;
    }
    if (!estResponsable() || !msg?.type) return;
    const user = game.users.get(msg.userId), a = game.actors.get(msg.actorId);
    if (!user || enCours.has(user.id)) return;
    enCours.add(user.id);
    let ok = true, texte = "";
    try {
      if (msg.type === "prendre") {
        // même contrôle que la demande vienne de « Choisis ton héros » ou du « + » de l'onglet Acteurs
        const refus = persoActuel(user) ? `Tu as déjà un personnage : ${user.character.name}.`
          : a && herosEnCoursMJ.has(a.id) ? `${a.name} est en train d'être pris par un autre joueur. Choisis un autre héros.`
          : refusPrendre(user, a);
        if (refus) { ok = false; texte = refus; }
        else {
          herosEnCoursMJ.add(a.id);
          try { await executerPrendre(user, a); } finally { herosEnCoursMJ.delete(a.id); }
          texte = user.character ? `Tu as reçu ta propre copie : ${user.character.name} (l'original n'est pas modifié). Ouvre ta fiche avec les touches Maj+F.` : "Le MJ n'a pas pu t'attribuer ce personnage."; ok = !!user.character;
        }
      } else if (msg.type === "supprimer") { await executerSupprimer(user, a); texte = "Ancien PJ supprimé."; ok = true;
      } else if (msg.type === "abandonner") { await executerAbandonner(user, a); texte = "Personnage abandonné : il est rangé dans « Anciens PJ »."; }
    } catch (e) { ok = false; texte = "Erreur chez le MJ : " + e.message; console.error(e); }
    finally { enCours.delete(user.id); }
    game.socket.emit(CANAL, { type: "reponse", userId: user.id, ok, texte });
  });
});
async function confirmerAbandon(a) {
  const xp = valeurXP(a);
  const D = foundry.applications.api.DialogV2;
  const ok = await D.confirm({
    window: { title: "Abandonner ce personnage ?", icon: "fa-solid fa-triangle-exclamation" },
    content: `<p><b>${a.name}</b> ne sera plus ton personnage : tu ne pourras plus jouer avec.</p>`
      + `<p>📚 Il n'est pas supprimé : il part dans le dossier <b>Anciens PJ</b>, où tu peux toujours consulter sa fiche (historique, équipement, XP).</p>`
      + `<p>📝 ${xp !== null ? `Il a <b>${xp} XP</b> au total. ` : ""}Tu pourras récupérer ces points d'expérience sur ton prochain personnage <b>si le MJ le décide</b>.</p>`,
    yes: { label: "Abandonner", icon: "fa-solid fa-door-open" }, no: { label: "Annuler", default: true }
  });
  if (ok) demanderAuMJ("abandonner", a.id);
}
function optionsActeurs(_app, options) {
  options.push({
    name: "M'attribuer ce personnage", icon: '<i class="fa-solid fa-user-plus"></i>',
    condition: (li) => {
      const a = game.actors.get(idDe(li));
      if (!a || a.type !== "stormknight" || game.user.character || a.getFlag(MOD, "ancienPJ")) return false;
      if (estModele(a)) return true;
      const p = proprietaireJoueur(a);
      return !p || p.id === game.user.id;
    },
    callback: (li) => demanderAuMJ("prendre", idDe(li))
  });
  options.push({
    name: "Abandonner ce personnage", icon: '<i class="fa-solid fa-door-open"></i>',
    condition: (li) => game.user.character?.id === idDe(li),
    callback: (li) => { const a = game.actors.get(idDe(li)); if (a) confirmerAbandon(a); }
  });
}
Hooks.on("getActorContextOptions", optionsActeurs);
Hooks.on("getActorDirectoryEntryContext", optionsActeurs);

/* ===== 25. Les mêmes choix dans le menu ⋮ de la fiche ===== */
function optionsMenuFiche(app, controls) {
  const a = app.document ?? app.actor;
  if (!(a instanceof Actor) || a.type !== "stormknight" || !Array.isArray(controls)) return;
  if (controls.some(c => c.action === "teCombat" || c.action === "teAttribuer" || c.action === "teAbandonner")) return;
  const peutPrendre = !game.user.isGM && peutSAttribuer(a);
  if (peutPrendre) controls.push({ action: "teAttribuer", icon: "fa-solid fa-user-plus", label: "M'attribuer ce personnage",
    onClick: () => demanderAuMJ("prendre", a.id) });
  if (game.user.character?.id === a.id) controls.push({ action: "teAbandonner", icon: "fa-solid fa-door-open", label: "Abandonner ce personnage",
    onClick: () => confirmerAbandon(a) });
  if (a.isOwner) controls.push({ action: "teCombat", icon: "fa-solid fa-swords", label: "Entrer dans le combat",
    onClick: () => entrerEnCombat(a) });
}
Hooks.on("getHeaderControlsApplicationV2", optionsMenuFiche);
Hooks.on("getHeaderControlsActorSheetV2", optionsMenuFiche);

/* ===== 26. Bouton « + » au bout de la ligne dans l'onglet Acteurs : un clic, on a son perso ===== */
function peutSAttribuer(a) {
  // Règle simple : tu as un personnage → pas de « + » ; tu n'en as pas → « + » sur les originaux
  if (!a || a.type !== "stormknight" || persoActuel()) return false;
  if (a.getFlag(MOD, "ancienPJ")) return false;
  const c = a.getFlag(MOD, "copiePerso");
  if (estCopie(a)) return c?.joueur === game.user.id;
  return true;
}
async function supprimerAncienPJ(a) {
  const D = foundry.applications.api.DialogV2;
  const ok1 = await D.confirm({ window: { title: "Supprimer cet ancien PJ ?", icon: "fa-solid fa-trash" },
    content: `<p>Supprimer <b>${a.name}</b> du dossier « Anciens PJ » ?</p>`,
    yes: { label: "Oui", icon: "fa-solid fa-trash" }, no: { label: "Non", default: true } });
  if (!ok1) return;
  const ok2 = await D.confirm({ window: { title: "Êtes-vous vraiment sûr ?", icon: "fa-solid fa-triangle-exclamation" },
    content: `<p>⚠️ <b>${a.name}</b> sera <b>supprimé définitivement</b>, avec sa fiche et son historique. Impossible de revenir en arrière.</p>`,
    yes: { label: "Supprimer définitivement", icon: "fa-solid fa-trash" }, no: { label: "Non", default: true } });
  if (!ok2) return;
  if (game.user.isGM) return executerSupprimer(game.user, a);
  if (!game.users.some(u => u.isGM && u.active)) return ui.notifications.warn("Le MJ doit être connecté pour cela.");
  game.socket.emit(CANAL, { type: "supprimer", actorId: a.id, userId: game.user.id });
}
async function executerSupprimer(user, a) {
  const f = a?.getFlag(MOD, "ancienPJ");
  if (!f || !(user.isGM || f.joueur === user.id)) return;
  for (const m of game.cards.filter(c => c.type === "hand" && c.name === a.name)) await m.delete();
  const nom = a.name;
  await a.delete();
  ChatMessage.create({ whisper: game.users.filter(u => u.isGM || u.id === user.id).map(u => u.id),
    content: `<p>🗑️ L'ancien PJ <b>${nom}</b> a été supprimé par ${user.name}.</p>` });
}
function boutonsAttribuer(app, element) {
  const racine = element instanceof HTMLElement ? element : element?.[0] ?? app.element;
  if (!racine) return;
  const heros = herosAffiches();   // pendant un scénario à pré-tirés : Set des pré-tirés (sinon null)
  boutonHerosActeurs(racine, heros);
  racine.querySelectorAll("li.directory-item[data-entry-id], li.document[data-entry-id], li[data-document-id]").forEach(li => {
    li.querySelectorAll(".te-attribuer, .te-corbeille").forEach(x => x.remove());
    li.classList.remove("te-heros-masque");
    const id = li.dataset.entryId ?? li.dataset.documentId;
    const a = game.actors.get(id);
    if (!a) return;
    // les autres personnages de joueurs (pas à lui, pas un pré-tiré) sont masqués à l'affichage ; droits inchangés
    if (heros && a.type === "stormknight" && !heros.has(a.id) && !a.isOwner && a.getFlag(MOD, "ancienPJ")?.joueur !== game.user.id) {
      li.classList.add("te-heros-masque"); return;
    }
    // Corbeille des anciens PJ (MJ, ou l'ancien joueur), double confirmation
    const ancien = a.getFlag(MOD, "ancienPJ");
    if (ancien && (game.user.isGM || ancien.joueur === game.user.id)) {
      const t = document.createElement("a");
      t.className = "te-corbeille"; t.dataset.tooltip = "Supprimer cet ancien PJ";
      t.innerHTML = '<i class="fa-solid fa-trash"></i>';
      t.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); supprimerAncienPJ(a); });
      li.appendChild(t);
      if (!game.user.isGM && ancien.joueur === game.user.id && !persoActuel()) {
        const r = document.createElement("a");
        r.className = "te-attribuer"; r.dataset.tooltip = "Reprendre ce personnage";
        r.innerHTML = '<i class="fa-solid fa-rotate-left"></i>';
        r.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); if (!attenteAttribution) demanderAuMJ("prendre", a.id); });
        li.appendChild(r);
      }
      return;
    }
    if (game.user.isGM || !peutSAttribuer(a)) return;
    if (heros && !heros.has(a.id) && !estCopie(a)) return;   // « + » seulement sur les pré-tirés (et sa propre copie)
    const copie = !a.getFlag(MOD, "copiePerso");
    const b = document.createElement("a");
    b.className = "te-attribuer";
    b.dataset.tooltip = copie ? "M'attribuer ce personnage (je reçois ma propre copie, l'original ne bouge pas)" : "Reprendre mon personnage";
    b.innerHTML = '<i class="fa-solid fa-plus"></i>';
    if (attenteAttribution) {
      b.classList.add("te-attente");
      if (attenteAttribution === a.id) { b.innerHTML = '<i class="fa-solid fa-hourglass-half"></i>'; b.dataset.tooltip = "Demande en cours…"; }
    }
    b.addEventListener("click", (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      if (attenteAttribution) return;
      demanderAuMJ("prendre", a.id);
    });
    li.appendChild(b);
  });
}
Hooks.on("renderActorDirectory", boutonsAttribuer);
Hooks.on("updateUser", (u, chg) => { if (u.id === game.user.id && "character" in chg) setTimeout(() => ui.actors?.render(), 200); });
Hooks.on("deleteActor", () => { if (!game.user.isGM) setTimeout(() => ui.actors?.render(), 200); });
Hooks.on("createActor", () => { if (!game.user.isGM) setTimeout(() => ui.actors?.render(), 200); });
Hooks.on("updateActor", (a, chg) => { if (!game.user.isGM && ("ownership" in chg || "flags" in chg)) ui.actors?.render(); });


/* ===== 26 bis. « Choisis ton héros » : les pré-tirés du scénario en grand, un clic pour jouer =====
   Joueur sans personnage, scénario installé avec des pré-tirés (torg-scenarios) : à la connexion, après la langue,
   l'écran et la qualité graphique, et avant le tuto (jamais pendant un combat), une fenêtre montre les pré-tirés
   originaux : portrait, nom, une phrase lue dans le monde (1er paragraphe de sa page « Ton accroche » si le joueur
   peut la lire, sinon la description de la fiche). La liste vient du MJ connecté, qui voit tous les acteurs : un
   pré-tiré que le joueur n'a pas le droit de voir apparaît quand même. Clic = la même demande que le « + » de
   l'onglet Acteurs (copie faite par le MJ). Réouvrable : /heros, 🆘 → « Choisir mon héros », bouton de l'onglet
   Acteurs. Pendant le scénario, l'onglet Acteurs du joueur ne montre que les pré-tirés et ses propres personnages
   (masquage à l'affichage, aucun droit changé). Case « choixHeros » dans Fonctions Torg-MJ. */
const normHeros = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function texteCourt(html, max = 160) {
  try {
    const doc = new DOMParser().parseFromString(String(html ?? ""), "text/html");   // analyse inerte : rien ne s'exécute
    const blocs = [...doc.querySelectorAll("p")].map(p => p.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
    let t = blocs[0] ?? (doc.body?.textContent ?? "").replace(/\s+/g, " ").trim();
    if (t.length > max) t = t.slice(0, max).replace(/\s+\S*$/, "") + "…";
    return t;
  } catch (e) { return ""; }
}
// Côté MJ : les originaux des pré-tirés des scénarios installés (jamais une copie ni un ancien PJ), un par nom
function originauxPretires() {
  const api = globalThis.TorgScenarios?.pretires;
  if (typeof api !== "function") return [];
  const res = [];
  for (const s of api() ?? []) for (const n of s.noms ?? []) {
    const k = normHeros(n); if (!k) continue;
    const re = new RegExp(`(^| )${k}( |$)`);   // mot entier (k ne contient que a-z, 0-9 et espaces) : « Kid » ≠ « Kidnappeur »
    const cands = game.actors.filter(a => a.type === "stormknight" && !estCopie(a) && !a.getFlag(MOD, "ancienPJ") && re.test(normHeros(a.name)));
    const a = cands.find(estModele) ?? cands[0];
    if (a && !res.includes(a)) res.push(a);
  }
  return res;
}
// Un autre joueur a déjà ce pré-tiré (sa copie, ou l'original comme personnage) : renvoie ce joueur
function prisPar(a, pourUser) {
  for (const u of game.users) {
    if (u.isGM || u.id === pourUser?.id) continue;
    const c = persoActuel(u);
    if (c && (c.id === a.id || c.getFlag(MOD, "copiePerso")?.modele === a.uuid)) return u;
  }
  // une copie qui n'est plus le personnage de personne (abandonnée, attribution retirée par le MJ) ne bloque pas le pré-tiré
  return null;
}
// une « phrase » qui n'en est pas une (« Jour Un — prétirés — niveau Aucun ») : rien
const phraseUtile = (t) => (t && t.length >= 25 && !/niveau|pr[ée]-?tir/i.test(t)) ? t : "";
function phraseHeros(a, user) {
  try {
    const p = globalThis.TorgScenarios?.accrochePour?.(a);
    if (p && p.testUserPermission(user, "OBSERVER")) { const t = phraseUtile(texteCourt(p.text?.content)); if (t) return t; }
  } catch (e) {}
  // champs de description déjà utilisés par nos modules sur les fiches Torg (lus avec prudence : absents = rien)
  const d = a.system?.details ?? {};
  for (const champ of [d.background, d.description]) if (typeof champ === "string") { const t = phraseUtile(texteCourt(champ)); if (t) return t; }
  return "";
}
function listeHerosPour(user) {
  return originauxPretires().map(a => {
    const p = prisPar(a, user);
    return { id: a.id, nom: a.name, img: a.img || "icons/svg/mystery-man.svg", phrase: phraseHeros(a, user), pris: p ? p.name : null, prisId: p ? p.id : null };
  });
}
let _teHeros = null;           // dernière liste reçue (null = inconnue)
let _teHerosAttente = null;
function demanderListeHeros() {
  if (game.user.isGM) { try { return Promise.resolve(listeHerosPour(game.user)); } catch (e) { return Promise.resolve(null); } }
  if (!game.users.activeGM) return Promise.resolve(null);
  if (_teHerosAttente) return _teHerosAttente.promesse;
  let resoudre; const promesse = new Promise(r => { resoudre = r; });
  const minuteur = setTimeout(() => { _teHerosAttente = null; resoudre(null); }, 6000);
  _teHerosAttente = { promesse, fin: (liste) => { clearTimeout(minuteur); _teHerosAttente = null; resoudre(liste); } };
  game.socket.emit(CANAL, { type: "listeHeros", userId: game.user.id });
  return promesse;
}
function herosAffiches() {
  // seulement pour un joueur sans personnage : celui qui a déjà le sien voit l'onglet Acteurs comme avant
  if (game.user.isGM || !actif("choixHeros") || !_teHeros?.length || persoActuel()) return null;
  return new Set(_teHeros.map(h => h.id));
}
function boutonHerosActeurs(racine, heros) {
  racine.querySelectorAll(".te-heros-bouton").forEach(x => x.remove());
  if (!heros || persoActuel()) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "te-heros-bouton";
  b.innerHTML = '<i class="fa-solid fa-user-plus"></i> Choisir mon héros';
  b.addEventListener("click", (ev) => { ev.preventDefault(); ouvrirChoixHeros({ manuel: true }); });
  const entete = racine.querySelector(".directory-header");
  if (entete) entete.appendChild(b); else racine.prepend(b);
}
async function majListeHeros() {
  const l = await demanderListeHeros();
  if (l) { _teHeros = l; ui.actors?.render(); }
  return l;
}
class FenetreHeros extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "te-heros", classes: ["te-heros-fenetre"],
    window: { title: "Choisis ton héros", icon: "fa-solid fa-user-plus" },
    position: { width: 880, height: "auto" }
  };
  constructor(options = {}) {
    super(options);
    this.liste = options.liste ?? []; this.apercu = !!options.apercu; this.attente = null;
  }
  async _renderHTML() {
    const cartes = this.liste.map(h => {
      const pris = !!h.pris, att = this.attente === h.id;
      const bas = pris ? `<span class="te-heros-etat">Pris par ${echapper(h.pris)}</span>${this.apercu && h.prisId ? `<span class="te-heros-liberer" role="button" data-liberer="${echapper(h.prisId)}" data-nom="${echapper(h.nom)}"><i class="fa-solid fa-lock-open"></i> Libérer</span>` : ""}`
        : att ? `<span class="te-heros-etat"><i class="fa-solid fa-hourglass-half"></i> Demande au MJ…</span>`
        : `<span class="te-heros-jouer">Jouer ce héros</span>`;
      return `<button type="button" class="te-heros-carte${pris ? " te-pris" : ""}${att ? " te-attente-heros" : ""}" data-heros="${echapper(h.id)}" ${pris || this.attente ? "disabled" : ""}>
        <img src="${echapper(h.img)}" alt="">
        <span class="te-heros-nom">${echapper(h.nom)}</span>
        ${h.phrase ? `<span class="te-heros-phrase">${echapper(h.phrase)}</span>` : ""}
        ${bas}</button>`;
    }).join("");
    const note = this.apercu ? "MJ : aperçu de la fenêtre des joueurs sans personnage (un clic ne fait rien)."
      : "Clique sur le héros que tu veux jouer. Tu reçois ta propre fiche ; le MJ est prévenu.";
    return `<div class="te-heros"><p class="te-heros-intro">${note}</p><div class="te-heros-grille">${cartes}</div>
      <p class="te-note">Pour rouvrir cette fenêtre : tape <b>/heros</b> dans le chat, ou bouton 🆘 → « Choisir mon héros ».</p></div>`;
  }
  _replaceHTML(result, content) {
    content.innerHTML = result;
    content.querySelectorAll("[data-heros]").forEach(b => b.addEventListener("click", () => this.choisir(b.dataset.heros)));
    // MJ : « Libérer » un pré-tiré pris (la carte est désactivée : on écoute sur le conteneur)
    content.querySelectorAll("[data-liberer]").forEach(x => { const carte = x.closest(".te-heros-carte"); if (carte) carte.disabled = false; });
    content.addEventListener("click", (ev) => {
      const x = ev.target.closest?.("[data-liberer]"); if (!x) return;
      ev.preventDefault(); ev.stopPropagation(); this.liberer(x.dataset.liberer, x.dataset.nom);
    }, true);
  }
  async liberer(userId, nom) {
    if (!game.user.isGM) return;
    const u = game.users.get(userId), a = u ? persoActuel(u) : null;
    if (!u || !a) return ui.notifications.info("Ce héros n'est déjà plus pris.");
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Libérer ce pré-tiré ?", icon: "fa-solid fa-lock-open" },
      content: `<p><b>${echapper(u.name)}</b> ne jouera plus <b>${echapper(a.name)}</b>. Sa copie n'est pas supprimée : elle part dans <b>Anciens PJ</b>. Le pré-tiré « ${echapper(nom)} » redevient disponible.</p>`,
      yes: { label: "Libérer", icon: "fa-solid fa-lock-open" }, no: { label: "Annuler", default: true }, rejectClose: false });
    if (!ok) return;
    try { await executerAbandonner(u, a, { parMJ: true }); } catch (e) { console.warn("Torg-MJ | libérer un pré-tiré", e); ui.notifications.error("Impossible de libérer ce pré-tiré (voir la console F12)."); }
    this.liste = listeHerosPour(game.user); this.render();
  }
  choisir(id) {
    if (this.apercu) return ui.notifications.info("Aperçu MJ : rien n'est attribué.");
    const perso = persoActuel();
    if (perso) { ui.notifications.info(`Tu as déjà un personnage : ${perso.name}.`); return this.close(); }
    if (!game.users.activeGM) return ui.notifications.warn("Attends que le MJ soit connecté : c'est lui qui te donne ton héros.");
    if (attenteAttribution) return ui.notifications.warn("Une demande est déjà en cours : attends la réponse du MJ.");
    this.attente = id; this.render();
    demanderAuMJ("prendre", id, { heros: true });
  }
}
async function ouvrirChoixHeros({ manuel = false } = {}) {
  try {
    if (!actif("choixHeros")) { if (manuel) ui.notifications.info("Le choix du héros est coupé par le MJ (Fonctions Torg-MJ)."); return false; }
    const perso = game.user.isGM ? null : persoActuel();
    if (perso) { if (manuel) ui.notifications.info(`Tu as déjà un personnage : ${perso.name}. Pour en changer : menu ⋮ de ta fiche → Abandonner ce personnage.`); return false; }
    if (!game.user.isGM && !game.users.activeGM) { if (manuel) ui.notifications.warn("Attends que le MJ soit connecté : c'est lui qui te donne ton héros."); return false; }
    const liste = await demanderListeHeros();
    if (liste === null) { if (manuel) ui.notifications.warn("Le MJ n'a pas répondu. Réessaie dans un instant (/heros)."); return false; }
    _teHeros = liste; ui.actors?.render();
    if (!liste.length) {
      if (manuel) ui.notifications.info(game.user.isGM ? "Aucun scénario installé avec des pré-tirés, ou leurs fiches sont introuvables dans l'onglet Acteurs."
        : "Pas de pré-tirés dans ce monde : choisis ton personnage dans l'onglet Acteurs (bouton +).");
      return false;
    }
    const ouverte = foundry.applications.instances?.get("te-heros");
    if (ouverte) { ouverte.liste = liste; ouverte.attente = null; await ouverte.render(); ouverte.bringToFront?.(); return true; }
    const largeur = Math.max(320, Math.min(880, window.innerWidth - 40));
    await new FenetreHeros({ liste, apercu: game.user.isGM, position: { width: largeur } }).render({ force: true });
    return true;
  } catch (e) {
    console.warn("Torg-MJ | choix du héros", e);
    if (manuel) ui.notifications.warn("La fenêtre « Choisis ton héros » n'a pas pu s'ouvrir : onglet Acteurs, bouton + sur ton héros.");
    return false;
  }
}
Hooks.on("torgEtatsAttribution", async (msg) => {
  const f = foundry.applications.instances?.get("te-heros"); if (!f) return;
  if (msg?.ok && persoActuel()) return f.close();
  f.attente = null;   // refusé (déjà pris…) : liste rafraîchie
  const l = await demanderListeHeros(); if (l) { f.liste = l; _teHeros = l; }
  f.render();
});
Hooks.on("updateUser", (u, chg) => { if (u.isSelf && chg.character) foundry.applications.instances?.get("te-heros")?.close(); });
// Ouverture automatique : file des fenêtres de connexion (langue → écran → qualité graphique → héros → tuto)
let _teHerosEnCours = false;   // le tuto automatique attend tant que c'est vrai
let _teHerosAutoFait = false;
let _teHerosEssais = 0, _teHerosReessais = 0;
/* La fenêtre de Foundry « Configuration du joueur » (choix du personnage) s'ouvre seule à la connexion d'un joueur sans
   personnage : si des pré-tirés sont proposés, elle est refermée au profit de « Choisis ton héros ». Ouverte par le
   joueur (clic sur la liste des joueurs ou un menu), elle reste. */
const _teChargeA = Date.now();
let _teClicJoueurs = 0;
document.addEventListener("pointerdown", (ev) => { try { if (ev.target?.closest?.("#players, #context-menu, .context-menu, nav")) _teClicJoueurs = Date.now(); } catch (e) {} }, true);
Hooks.on("renderUserConfig", async (app) => {
  try {
    if (game.user.isGM || !actif("choixHeros") || persoActuel()) return;
    if (app?.document?.id !== game.user.id) return;
    if (Date.now() - _teChargeA > 90000 || Date.now() - _teClicJoueurs < 3000) return;   // seulement l'ouverture automatique
    const liste = _teHeros?.length ? _teHeros : await majListeHeros();
    if (!liste?.length) return;   // pas de pré-tirés : la fenêtre de Foundry reste le moyen de choisir
    await app.close();
    if (!foundry.applications.instances?.get("te-heros")?.rendered) { _teHerosAutoFait = false; setTimeout(essayerHerosAuto, 500); }
  } catch (e) { console.warn("Torg-MJ | configuration du joueur", e); }
});
async function essayerHerosAuto() {
  const fin = () => { _teHerosEnCours = false; };
  if (game.user.isGM || _teHerosAutoFait || !actif("choixHeros") || persoActuel()) return fin();
  if (!game.users.some(u => u.isGM && u.active)) return fin();      // réessayé à l'arrivée du MJ
  const attendre = () => { if (++_teHerosEssais > 90) return fin(); _teHerosEnCours = true; setTimeout(essayerHerosAuto, 2000); };
  if (_teLangueEnCours || Date.now() - _teLangueFiniA < 3000) return attendre();
  try { if (!game.settings.get(MOD, "perfDemande") && !game.settings.get(MOD, "perfProfil")) return attendre(); } catch (e) {}
  try { if (_tePerfEnCours || ["te-ecran", "te-perf"].some(id => foundry.applications.instances?.get(id)?.rendered)) return attendre(); } catch (e) {}
  if (TUTO_EN_COURS) return fin();             // un tuto tourne déjà : pas deux fenêtres (bouton dans l'onglet Acteurs)
  _teHerosAutoFait = true;   // posé avant l'attente : pas deux ouvertures en même temps
  const ouverte = await ouvrirChoixHeros();
  _teHerosAutoFait = ouverte || _teHeros !== null;
  // MJ connecté mais pas de réponse (liste inconnue) : on réessaie toutes les 10 s, 6 fois
  if (!_teHerosAutoFait && (_teHerosReessais = (_teHerosReessais ?? 0) + 1) <= 6) { _teHerosEnCours = true; setTimeout(essayerHerosAuto, 10000); return; }
  fin();   // fenêtre ouverte : le tuto attend sa fermeture (FENETRES_AVANT_TUTO)
}
Hooks.once("ready", () => {
  if (game.user.isGM || !actif("choixHeros")) return;
  if (!persoActuel() && game.users.activeGM) _teHerosEnCours = true;
  LANGUE_REGLEE.then(() => setTimeout(essayerHerosAuto, 3000));
  setTimeout(() => { if (game.users.activeGM) majListeHeros(); }, 2500);   // liste pour l'onglet Acteurs (masquage, bouton)
});
Hooks.on("userConnected", (u, connecte) => {
  if (game.user.isGM || !u?.isGM || !connecte || !actif("choixHeros")) return;
  // le MJ arrive : on lui laisse le temps de charger le monde, puis liste et fenêtre (si toujours sans personnage)
  setTimeout(async () => { if (!(await majListeHeros())) await new Promise(r => setTimeout(r, 10000)).then(majListeHeros); essayerHerosAuto(); }, 8000);
});
Hooks.on("deleteCombat", () => { if (!game.user.isGM && !_teHerosAutoFait) setTimeout(essayerHerosAuto, 1500); });
Hooks.on("updateCombat", (c, chg) => { if (!game.user.isGM && !_teHerosAutoFait && ("started" in chg || "round" in chg)) setTimeout(essayerHerosAuto, 1500); });
Hooks.on("chatMessage", (_log, message) => {
  const m = String(message ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim().toLowerCase();
  if (m === "/heros" || m === "/héros" || m === "/hero") { ouvrirChoixHeros({ manuel: true }); return false; }
});


/* Réparation : un original marqué « ancien PJ » par la version 1.33 (avant la copie systématique) */
Hooks.once("ready", () => {
  if (!estResponsable()) return;
  setTimeout(async () => {
    const touches = game.actors.filter(a => a.getFlag(MOD, "ancienPJ") && !a.getFlag(MOD, "copiePerso"));
    for (const a of touches) await a.unsetFlag(MOD, "ancienPJ");
    if (touches.length) ChatMessage.create({ whisper: game.users.filter(u => u.isGM).map(u => u.id),
      content: `<p>🔧 Originaux réparés (plus marqués « ancien PJ ») : <b>${touches.map(a => a.name).join(", ")}</b>. Ils sont dans « Anciens PJ » : <b>glisse-les dans leur dossier d'origine</b> (ex. Player Characters).</p>` });
  }, 5000);
});

/* ===== 27. « Mon apparence » : le joueur change le portrait et le jeton de SA copie (jamais l'original) ===== */
function peutModifierApparence(a) {
  if (!a) return false;
  if (game.user.isGM) return true;
  return a.isOwner && estCopie(a) && !a.getFlag(MOD, "ancienPJ");
}
async function ouvrirApparence(a) {
  if (!peutModifierApparence(a)) return ui.notifications.warn("Tu ne peux modifier que l'apparence de ton propre personnage (ta copie), pas l'original.");
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  const peutParcourir = game.user.can?.("FILES_BROWSE");
  const peutEnvoyer = game.user.can?.("FILES_UPLOAD");
  let portrait = a.img, jeton = a.prototypeToken?.texture?.src || a.img;
  let pied = (await imagePied(a)) ?? "";
  const content = `
  <div class="te-apparence">
    <div class="te-app-col">
      <h3>Portrait</h3>
      <img class="te-app-portrait" src="${portrait}">
      <p class="te-app-taille">Idéal : <b>512 × 512 px</b> (carré), visage centré, .webp ou .png.</p>
      ${peutParcourir ? `<button type="button" data-choisir="portrait"><i class="fa-solid fa-folder-open"></i> Choisir / téléverser…</button>` : ""}
      <input type="text" name="portrait" placeholder="ou colle l'adresse d'une image (https://…)" value="">
    </div>
    <div class="te-app-col">
      <h3>Jeton</h3>
      <img class="te-app-jeton" src="${jeton}">
      <p class="te-app-taille">Idéal : <b>400 × 400 px</b>, rond, fond transparent (.png ou .webp).</p>
      ${peutParcourir ? `<button type="button" data-choisir="jeton"><i class="fa-solid fa-folder-open"></i> Choisir / téléverser…</button>` : ""}
      <input type="text" name="jeton" placeholder="ou colle l'adresse d'une image (https://…)" value="">
      <label class="te-app-meme"><input type="checkbox" name="meme"> Utiliser le portrait comme jeton</label>
    </div>
    <div class="te-app-col">
      <h3>En pied</h3>
      <img class="te-app-pied" src="${pied || "icons/svg/mystery-man.svg"}">
      <p class="te-app-taille">Idéal : <b>600 × 1200 px</b> (vertical), personnage entier, fond transparent.</p>
      ${peutParcourir ? `<button type="button" data-choisir="pied"><i class="fa-solid fa-folder-open"></i> Choisir / téléverser…</button>` : ""}
      <input type="text" name="pied" placeholder="ou colle l'adresse d'une image (https://…)" value="">
    </div>
  </div>
  ${peutParcourir && peutEnvoyer ? "" : `<p class="te-app-info">ℹ️ Pour téléverser tes propres images, le MJ doit autoriser les joueurs à <b>utiliser l'explorateur de fichiers</b> et à <b>téléverser des fichiers</b> (Paramètres → Configurer les permissions). En attendant, colle l'adresse d'une image en ligne.</p>`}
  <details class="te-app-guide"><summary>🎨 Où trouver ou fabriquer un beau jeton ?</summary>
    <ul>
      <li><b>Token Stamp 2</b> (rolladvantage.com/tokenstamp) : gratuit, transforme n'importe quelle image en jeton rond avec bordure, en quelques clics. Le plus simple.</li>
      <li><b>Hero Forge</b> (heroforge.com) : crée ton personnage en 3D (homme, femme, tenue…), puis capture le portrait.</li>
      <li><b>2-Minute Tabletop</b> (2minutetabletop.com) et <b>Forgotten Adventures</b> (forgotten-adventures.net) : grandes bibliothèques de jetons prêts à l'emploi.</li>
      <li>Un <b>générateur d'images</b> : demande « portrait, style pulp années 30, fond neutre », puis passe l'image dans Token Stamp pour le jeton.</li>
      <li>Garde le même personnage pour le portrait et le jeton : on le reconnaît mieux sur la carte.</li>
    </ul>
  </details>`;
  const D = foundry.applications.api.DialogV2;
  const d = new D({
    window: { title: `Mon apparence : ${a.name}`, icon: "fa-solid fa-palette" },
    position: { width: 820 },
    content,
    buttons: [
      { action: "ok", label: "Enregistrer", icon: "fa-solid fa-floppy-disk", default: true, callback: async (ev, btn, dlg) => {
        const el = dlg.element ?? dlg;
        const urlP = el.querySelector('input[name="portrait"]').value.trim();
        const urlJ = el.querySelector('input[name="jeton"]').value.trim();
        if (urlP) portrait = urlP;
        if (urlJ) jeton = urlJ;
        const urlPied = el.querySelector('input[name="pied"]').value.trim();
        if (urlPied) pied = urlPied;
        if (el.querySelector('input[name="meme"]').checked) jeton = portrait;
        await a.update({ img: portrait, "prototypeToken.texture.src": jeton, ...(pied ? { [`flags.${MOD}.portraitPied`]: pied } : {}) });
        for (const t of a.getActiveTokens(true, true)) { try { await t.update({ "texture.src": jeton }); } catch (e) {} }
        ui.notifications.info("Apparence enregistrée.");
      } },
      { action: "non", label: "Annuler" }
    ]
  });
  await d.render({ force: true });
  const el = d.element;
  el.querySelectorAll("[data-choisir]").forEach(b => b.addEventListener("click", () => {
    const cible = b.dataset.choisir;
    new FP({ type: "image", current: cible === "portrait" ? portrait : jeton, callback: (chemin) => {
      if (cible === "portrait") { portrait = chemin; el.querySelector(".te-app-portrait").src = chemin; }
      else if (cible === "pied") { pied = chemin; el.querySelector(".te-app-pied").src = chemin; }
      else { jeton = chemin; el.querySelector(".te-app-jeton").src = chemin; }
    } }).render(true);
  }));
  el.querySelectorAll('input[name="portrait"], input[name="jeton"], input[name="pied"]').forEach(i => i.addEventListener("change", () => {
    const img = el.querySelector({ portrait: ".te-app-portrait", jeton: ".te-app-jeton", pied: ".te-app-pied" }[i.name]);
    if (i.value.trim()) img.src = i.value.trim();
  }));
}
// Clic droit sur le petit jeton de la barre de titre → Mon apparence
Hooks.on("renderActorSheetV2", (app) => {
  const a = app.document ?? app.actor;
  if (!actif("apparence")) return;
  const img = app.element?.querySelector(".te-jeton-glisser");
  if (!img || img.dataset.teApp) return;
  img.dataset.teApp = "1";
  if (peutModifierApparence(a)) img.dataset.tooltip = "Glisse ce jeton sur la carte · <b>clic droit</b> : changer portrait et jeton";
  img.addEventListener("contextmenu", (ev) => { ev.preventDefault(); ev.stopPropagation(); ouvrirApparence(a); });
});
// Menu ⋮ de la fiche, et de la fenêtre « portrait » (View Character Artwork)
Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  if (!Array.isArray(controls) || controls.some(c => c.action === "teApparence")) return;
  let a = app.document ?? app.actor;
  if (!(a instanceof Actor) && app.options?.uuid) { try { a = fromUuidSync(app.options.uuid); } catch (e) {} }
  if (!(a instanceof Actor) || a.type !== "stormknight" || !peutModifierApparence(a)) return;
  controls.push({ action: "teApparence", icon: "fa-solid fa-palette", label: "Modifier mon portrait et mon jeton", onClick: () => ouvrirApparence(a) });
});

/* ===== 28. Portrait en pied (verso des écrans du MJ) =====
   Image enregistrée sur le personnage (copiée avec lui quand un joueur prend un archétype).
   Sinon, le module cherche portraits-pied/<nom-de-l-archétype>.webp dans son dossier. */
const slugPied = (n) => norm(String(n).replace(/\s*\([^)]*\)\s*$/, "").replace(/^\s*(l['’]\s*|le\s+|la\s+|les\s+|the\s+)/i, "")).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
let INDEX_PIED = null, DOSSIER_PIED = `modules/${MOD}/portraits-pied`;
async function indexPied() {
  if (!INDEX_PIED) { try { INDEX_PIED = await (await fetch(`torg-donnees/portraits-pied/index.json`)).json(); DOSSIER_PIED = "torg-donnees/portraits-pied"; } catch (e) { try { INDEX_PIED = await (await fetch(`modules/${MOD}/portraits-pied/index.json`)).json(); } catch (e2) { INDEX_PIED = []; } } }
  return INDEX_PIED;
}
async function imagePied(a) {
  const f = a?.getFlag(MOD, "portraitPied");
  if (f) return f;
  const modele = a?.getFlag(MOD, "copiePerso")?.modele;
  const noms = [a?.name];
  if (modele) { try { noms.push(fromUuidSync(modele)?.name); } catch (e) {} }
  const index = await indexPied();
  for (const n of noms.filter(Boolean)) {
    const sl = slugPied(n);
    const trouve = index.find(x => x === sl)
      ?? index.find(x => x.length >= 5 && (sl.includes(x) || x.includes(sl)) && sl.length >= 5);
    if (trouve) return `${DOSSIER_PIED}/${trouve}.webp`;
  }
  return null;
}
async function montrerPied(a) {
  const img = await imagePied(a);
  if (!img) {
    if (peutModifierApparence(a)) { ui.notifications.info("Pas encore de portrait en pied : ajoute-le ici (colonne « En pied »)."); return ouvrirApparence(a); }
    return ui.notifications.info("Pas encore de portrait en pied pour ce personnage.");
  }
  const IP = foundry.applications?.apps?.ImagePopout ?? globalThis.ImagePopout;
  new IP({ src: img, uuid: a.uuid, window: { title: `${a.name} — en pied` } }).render({ force: true });
}
Hooks.on("renderActorSheetV2", (app) => {
  const a = app.document ?? app.actor;
  if (a?.type !== "stormknight" || !actif("portraitPied")) return;
  const entete = app.element?.querySelector(".window-header");
  if (!entete || entete.querySelector(".te-pied")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "header-control icon fa-solid fa-person te-pied";
  b.dataset.tooltip = "Portrait en pied";
  b.setAttribute("aria-label", "Portrait en pied");
  b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); montrerPied(a); });
  entete.insertBefore(b, entete.querySelector(".te-bouton-aide") ?? entete.querySelector('[data-action="close"]') ?? null);
});

/* ===== 29. Jeton manquant : on prend le portrait =====
   Un personnage dont le jeton est vide, l'inconnu de Foundry (mystery-man) ou une image introuvable
   reçoit son portrait comme jeton (jeton de base et jetons déjà posés). Les jetons déjà choisis ne sont pas touchés. */
const JETON_VIDE = /mystery-man|icons\/svg\/|^$/i;
const cacheImages = new Map();
async function imageExiste(src) {
  if (!src) return false;
  if (cacheImages.has(src)) return cacheImages.get(src);
  let ok = false;
  try { const r = await fetch(src, { method: "HEAD" }); ok = r.ok; } catch (e) {}
  cacheImages.set(src, ok);
  return ok;
}
async function reparerJeton(a) {
  if (!a || !["stormknight", "threat"].includes(a.type) || !a.img || JETON_VIDE.test(a.img)) return false;
  const src = a.prototypeToken?.texture?.src ?? "";
  // Seulement un jeton vraiment vide ou l'inconnu de Foundry : un jeton choisi n'est jamais remplacé
  if (!JETON_VIDE.test(src)) return false;
  if (!(await imageExiste(a.img))) return false;
  await a.update({ "prototypeToken.texture.src": a.img });
  for (const t of a.getActiveTokens(true, true)) {
    const ts = t.texture?.src ?? "";
    if (JETON_VIDE.test(ts)) { try { await t.update({ "texture.src": a.img }); } catch (e) {} }
  }
  return true;
}
Hooks.once("ready", () => {
  if (!estResponsable()) return;
  setTimeout(async () => {
    const repares = [];
    for (const a of game.actors) { try { if (await reparerJeton(a)) repares.push(a.name); } catch (e) {} }
    // Jetons non liés posés sur les scènes
    for (const sc of game.scenes) for (const t of sc.tokens) {
      const ts = t.texture?.src ?? "", img = t.actor?.img;
      if (img && !JETON_VIDE.test(img) && JETON_VIDE.test(ts)) { try { await t.update({ "texture.src": img }); } catch (e) {} }
    }
    if (repares.length) ChatMessage.create({ whisper: game.users.filter(u => u.isGM).map(u => u.id),
      content: `<p>🪙 Jeton manquant remplacé par le portrait : <b>${repares.join(", ")}</b>. Change-le quand tu veux (clic droit sur le jeton de la fiche → Mon apparence).</p>` });
  }, 9000);
});
Hooks.on("createActor", (a) => { if (!a.pack && estResponsable()) setTimeout(() => reparerJeton(a), 2500); });

/* ===== 30. Carte de menace flottante, posée sur la carte ; fermée = bulle rouge =====
   Bouton dans la barre de titre des fiches de menace : ouvrir la carte (MJ) ou la montrer à tous.
   Petite par défaut, clic dessus = grande. Glisser par le titre. Croix = elle devient une bulle rouge. */
function donneesCarte(a) {
  const d = a.system?.defenses ?? {};
  const v = (x) => (x && typeof x === "object" ? x.value : x) ?? "—";
  const res = d.armor ? `${d.toughness} (${d.armor})` : (d.toughness ?? "—");
  const L = (k) => game.i18n.localize(k);
  return {
    id: a.id, nom: a.name,
    img: a.system?.details?.threatcardbg || a.img,
    jeton: a.prototypeToken?.texture?.src || a.img,
    gauche: [[L("torgeternity.skills.intimidation"), v(d.intimidation)], [L("torgeternity.skills.maneuver"), v(d.maneuver)],
             [L("torgeternity.skills.taunt"), v(d.taunt)], [L("torgeternity.skills.trick"), v(d.trick)]],
    droite: [[L("torgeternity.sheetLabels.melee"), v(d.meleeWeapons)], [L("torgeternity.skills.dodge"), v(d.dodge)],
             [L("torgeternity.sheetLabels.unarmed"), v(d.unarmedCombat)], [L("torgeternity.sheetLabels.toughness"), res]]
  };
}
function zoneBulles() {
  let z = document.getElementById("te-bulles-menace");
  if (!z) { z = document.createElement("div"); z.id = "te-bulles-menace"; document.body.appendChild(z); }
  return z;
}
function bulleMenace(c) {
  const z = zoneBulles();
  if (z.querySelector(`[data-menace="${c.id}"]`)) return;
  const b = document.createElement("div");
  b.className = "te-bulle-menace"; b.dataset.menace = c.id;
  b.dataset.tooltip = `${c.nom} — clic : rouvrir la carte · clic droit : retirer`;
  b.style.backgroundImage = `url("${c.jeton}")`;
  b.addEventListener("click", () => {
    b.remove();
    const a = c.joueurs ? game.actors.get(c.id) : null;     // rouverte plus tard : avec ce qu'on a appris entre-temps
    afficherCarteMenace(a ? donneesCarteJoueurs(a) : c);
  });
  b.addEventListener("contextmenu", (ev) => { ev.preventDefault(); b.remove(); });
  z.appendChild(b);
}
function afficherCarteMenace(c, pres = null) {
  document.querySelector(`.te-carte-menace[data-menace="${c.id}"]`)?.remove();
  zoneBulles().querySelector(`[data-menace="${c.id}"]`)?.remove();
  const el = document.createElement("div");
  el.className = "te-carte-menace"; el.dataset.menace = c.id;
  const champs = (l, cote) => l.map(([lab, val]) => `<div class="tcm-champ ${cote}"><span class="tcm-val">${val}</span><span class="tcm-lab">${lab}</span></div>`).join("");
  el.innerHTML = `<header class="tcm-titre"><span>${c.nom}</span><span class="tcm-boutons">${game.user.isGM ? `<a class="tcm-vue" data-tooltip="Vue MJ (vraies valeurs) · clic : voir ce que voient les joueurs"><i class="fa-solid fa-crown"></i></a>` : ""}<a class="tcm-fermer" data-tooltip="Réduire en bulle"><i class="fa-solid fa-xmark"></i></a></span></header>
    <div class="tcm-corps"><div class="tcm-col">${champs(c.gauche, "g")}</div>
    <img class="tcm-img" src="${c.img}" data-tooltip="Clic : agrandir / réduire"><div class="tcm-col">${champs(c.droite, "d")}</div></div>`;
  document.body.appendChild(el);
  // Placée à côté du jeton s'il est sur la carte, sinon en haut au centre
  let x = Math.round(window.innerWidth / 2 - 160), y = 80;
  const t = pres ?? canvas?.tokens?.placeables?.find(p => p.actor?.id === c.id);
  if (t?.center && canvas?.stage) {
    const p = canvas.stage.worldTransform.apply(t.center ?? { x: t.x, y: t.y });
    x = Math.round(p.x + (t.w ?? 100) * canvas.stage.scale.x / 2 + 12); y = Math.round(p.y - 120);
  }
  el.style.left = `${Math.max(8, Math.min(window.innerWidth - 340, x))}px`;
  el.style.top = `${Math.max(8, Math.min(window.innerHeight - 260, y))}px`;
  el.querySelector(".tcm-img").addEventListener("click", () => el.classList.toggle("grande"));
  // MJ : bascule vue MJ / vue joueurs
  const vue = el.querySelector(".tcm-vue");
  if (vue) {
    el.dataset.vue = "mj";
    vue.addEventListener("click", () => {
      const a = game.actors.get(c.id);
      if (!a) return;
      const joueurs = el.dataset.vue === "mj";
      el.dataset.vue = joueurs ? "joueurs" : "mj";
      el.classList.toggle("vue-joueurs", joueurs);
      vue.innerHTML = joueurs ? '<i class="fa-solid fa-users"></i>' : '<i class="fa-solid fa-crown"></i>';
      vue.dataset.tooltip = joueurs ? "Vue joueurs (ce qu'ils savent) · clic : revenir aux vraies valeurs" : "Vue MJ (vraies valeurs) · clic : voir ce que voient les joueurs";
      remplirValeurs(el, joueurs ? donneesCarteJoueurs(a) : donneesCarte(a));
    });
  }
  el.querySelector(".tcm-fermer").addEventListener("click", () => { el.remove(); bulleMenace(c); });
  const titre = el.querySelector(".tcm-titre");
  titre.addEventListener("pointerdown", (ev) => {
    if (ev.target.closest(".tcm-fermer")) return;
    const r = el.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
    const bouger = (e) => { el.style.left = `${e.clientX - dx}px`; el.style.top = `${e.clientY - dy}px`; };
    const lacher = () => { window.removeEventListener("pointermove", bouger); window.removeEventListener("pointerup", lacher); };
    window.addEventListener("pointermove", bouger); window.addEventListener("pointerup", lacher);
  });
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, (msg) => { if (msg?.type === "carteMenace" && msg.carte && (!msg.pour || msg.pour.includes(game.user.id))) afficherCarteMenace(msg.carte); });
});

/* ----- 30 bis. Un joueur demande la carte d'une menace : double-clic sur son jeton -----
   La première demande sur une scène pose UNE question au MJ (avec ce qu'ils savent / vierge / non). Sa réponse vaut pour
   toute la table et pour tous les jetons de cette menace sur la scène : ensuite chacun ouvre la carte sans redemander.
   Il n'existe qu'une version, rangée sur la fiche de base : tout le monde voit la même, et elle évolue en direct.
   « Non » n'est pas mémorisé (une erreur de clic se rattrape : le joueur redemande, ou le MJ clique sur l'œil de la fiche). */
const cleCarteOk = (id) => `flags.${MOD}.cartesOk.${id}`;
const carteAutorisee = (sc, id) => !!sc?.getFlag(MOD, "cartesOk")?.[id];
const autoriserCarte = (sc, id) => (sc && !carteAutorisee(sc, id) ? sc.update({ [cleCarteOk(id)]: true }) : null);
const demandesCarte = new Map();      // "scène:menace" → joueurs qui attendent la réponse du MJ
function envoyerCarte(a, pour) { game.socket.emit(CANAL, { type: "carteMenace", carte: donneesCarteJoueurs(a), pour }); }
async function traiterDemandeCarte(msg) {
  const sc = game.scenes.get(msg.sceneId), a = game.actors.get(msg.actorId) ?? sc?.tokens.get(msg.tokenId)?.actor, joueur = game.users.get(msg.userId);
  if (!sc || a?.type !== "threat" || !joueur) return;
  const refuser = (pour, texte) => game.socket.emit(CANAL, { type: "carteRefusee", pour, texte });
  if (!actif("demandeCarte")) return refuser([joueur.id], "Le MJ garde les cartes de menace pour lui.");
  if (carteAutorisee(sc, msg.actorId)) return envoyerCarte(a, [joueur.id]);
  const cle = `${sc.id}:${msg.actorId}`;
  if (demandesCarte.has(cle)) { demandesCarte.get(cle).add(joueur.id); return; }     // question déjà posée : il attend la même réponse
  demandesCarte.set(cle, new Set([joueur.id]));
  let choix = null;
  try {
    const b = baseMenace(a), conn = b.getFlag(MOD, "connu") ?? {};
    const dejaSu = Object.values(conn).some(k => k && (k.min != null || k.max != null)) || b.getFlag(MOD, "revele");
    const E = foundry.utils.escapeHTML ?? ((t) => t);
    choix = await foundry.applications.api.DialogV2.wait({
      window: { title: `Carte de « ${a.name} » ?`, icon: "fa-solid fa-id-card-clip" },
      content: `<p><b>${E(joueur.name)}</b> veut voir la carte de <b>${E(a.name)}</b>.</p><p>${dejaSu ? "Les joueurs savent déjà des choses sur cette menace." : "Les joueurs n'en savent encore rien : la carte s'ouvrira avec des « ? »."} Ta réponse vaut pour <b>toute la table</b>, sur cette scène.</p>`,
      buttons: [
        { action: "garder", label: dejaSu ? "Oui, avec ce qu'ils savent" : "Oui", icon: "fa-solid fa-book-open", default: true },
        ...(dejaSu ? [{ action: "vierge", label: "Oui, vierge (tout oublier)", icon: "fa-solid fa-eraser" }] : []),
        { action: "non", label: "Pas maintenant", icon: "fa-solid fa-xmark" }
      ], rejectClose: false });
    if (choix === "vierge") {
      await b.update({ [`flags.${MOD}.connu`]: null, [`flags.${MOD}.revele`]: false });
      game.socket.emit(CANAL, { type: "majCarteMenace", carte: donneesCarteJoueurs(a) });
    }
    if (choix === "garder" || choix === "vierge") await autoriserCarte(sc, msg.actorId);
  } finally {
    const pour = [...(demandesCarte.get(cle) ?? [])]; demandesCarte.delete(cle);
    if (choix === "garder" || choix === "vierge") envoyerCarte(a, pour);
    else refuser(pour, `Le MJ préfère ne pas montrer la carte de « ${a.name} » pour l'instant.`);
  }
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, (msg) => {
    if (msg?.type === "demandeCarte" && estResponsable()) traiterDemandeCarte(msg).catch(e => console.warn("Torg-MJ | demande de carte", e));
    if (msg?.type === "carteRefusee" && msg.pour?.includes(game.user.id)) ui.notifications.info(msg.texte);
  });
  if (game.user.isGM) return;                       // le MJ : le double-clic ouvre la fiche, comme d'habitude
  document.getElementById("board")?.addEventListener("dblclick", () => {
    const t = canvas?.tokens?.hover;                // jeton survolé, donc visible pour ce joueur
    if (t?.actor?.type !== "threat" || t.document.hidden || t.document.isOwner || !actif("carteMenace")) return;
    if (!game.users.some(u => u.isGM && u.active)) return ui.notifications.warn("Aucun MJ connecté pour montrer cette carte.");
    const id = t.actor.id;
    game.socket.emit(CANAL, { type: "demandeCarte", sceneId: canvas.scene.id, actorId: id, tokenId: t.id, userId: game.user.id });
    if (!carteAutorisee(canvas.scene, id)) ui.notifications.info(`Demande envoyée au MJ pour la carte de « ${t.name} ».`);
  });
});
Hooks.on("renderActorSheetV2", (app) => {
  const a = app.document ?? app.actor;
  if (a?.type !== "threat" || !game.user.isGM || !actif("carteMenace")) return;
  const entete = app.element?.querySelector(".window-header");
  if (!entete || entete.querySelector(".te-carte-ouvrir")) return;
  const fermer = entete.querySelector('[data-action="close"]');
  const ouvrir = document.createElement("button");
  ouvrir.type = "button"; ouvrir.className = "header-control icon fa-solid fa-id-card-clip te-carte-ouvrir";
  ouvrir.dataset.tooltip = "Carte de menace sur la carte (pour moi)";
  ouvrir.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); afficherCarteMenace(donneesCarte(a)); });
  const montrer = document.createElement("button");
  montrer.type = "button"; montrer.className = "header-control icon fa-solid fa-eye te-carte-montrer";
  montrer.dataset.tooltip = "Montrer la carte de menace à tous les joueurs";
  montrer.addEventListener("click", async (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    // Si les joueurs savent déjà des choses : continuer, ou repartir de zéro (nouvelle table, nouvelle partie)
    const b = baseMenace(a);
    const conn = b.getFlag(MOD, "connu") ?? {};
    const dejaSu = Object.values(conn).some(k => k && (k.min != null || k.max != null)) || b.getFlag(MOD, "revele");
    if (dejaSu) {
      const choix = await foundry.applications.api.DialogV2.wait({
        window: { title: `Montrer « ${a.name} »`, icon: "fa-solid fa-eye" },
        content: `<p>Les joueurs ont déjà découvert des choses sur <b>${a.name}</b>.</p><p>Montrer la carte avec ce qu'ils savent, ou repartir de zéro (nouvelle partie, nouvelle table) ?</p>`,
        buttons: [
          { action: "garder", label: "Avec ce qu'ils savent", icon: "fa-solid fa-book-open", default: true },
          { action: "vierge", label: "Vierge (tout oublier)", icon: "fa-solid fa-eraser" }
        ],
        rejectClose: false
      });
      if (!choix) return;
      if (choix === "vierge") await b.update({ [`flags.${MOD}.connu`]: null, [`flags.${MOD}.revele`]: false });
    }
    afficherCarteMenace(donneesCarte(a));
    game.socket.emit(CANAL, { type: "carteMenace", carte: donneesCarteJoueurs(a) });
    autoriserCarte(canvas?.scene, baseMenace(a).id);      // montrée une fois = les joueurs peuvent la rouvrir seuls sur cette scène
    ui.notifications.info(`Carte de « ${a.name} » montrée aux joueurs.`);
  });
  const reveler = document.createElement("button");
  reveler.type = "button"; reveler.className = "header-control icon fa-solid fa-lock-open te-carte-reveler";
  const majTip = () => reveler.dataset.tooltip = baseMenace(a).getFlag(MOD, "revele")
    ? "Défenses révélées aux joueurs · clic : les cacher à nouveau (garder ce qu'ils ont appris)"
    : "Révéler toutes les défenses aux joueurs · Maj+clic : oublier ce qu'ils ont appris";
  majTip();
  reveler.addEventListener("click", async (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const b = baseMenace(a);
    if (ev.shiftKey) { await b.update({ [`flags.${MOD}.connu`]: null, [`flags.${MOD}.revele`]: false }); ui.notifications.info(`Les joueurs ne savent plus rien de « ${a.name} » : tout repasse en « ? ».`); }
    else { await b.setFlag(MOD, "revele", !b.getFlag(MOD, "revele")); }
    majTip();
    const cj = donneesCarteJoueurs(a);
    game.socket.emit(CANAL, { type: "majCarteMenace", carte: cj });
    majCarteOuverte(cj); // ta propre carte, si elle est en vue joueurs
  });
  entete.insertBefore(ouvrir, fermer ?? null);
  entete.insertBefore(montrer, fermer ?? null);
  entete.insertBefore(reveler, fermer ?? null);
});

/* ===== 31. Ce que les joueurs savent d'une menace (dévoilement progressif) =====
   Chaque attaque ou interaction sur une menace apprend aux joueurs quelque chose sur la défense visée :
   raté avec 8 → « > 8 » ; réussi avec 12 → « ≤ 12 » ; à force, « 9–12 », puis la valeur exacte.
   Pareil pour la Résistance d'après les dommages. Le MJ voit toujours les vraies valeurs.
   Les « vs. N » du chat sont masqués pour les joueurs quand la cible est une menace. */
const CLES_DEF = ["intimidation", "maneuver", "taunt", "trick", "meleeWeapons", "dodge", "unarmedCombat"];
function cleDefense(desc) {
  if (typeof desc !== "string" || !desc.startsWith("target")) return null;
  const k = desc.slice(6, 7).toLowerCase() + desc.slice(7);
  return CLES_DEF.includes(k) ? k : null;
}
// Le savoir des joueurs est rangé sur l'acteur de base (partagé par tous les jetons de la même menace)
const baseMenace = (a) => (a?.isToken ? (game.actors.get(a.id) ?? a.baseActor ?? a) : a);
function acteurDeBase(uuid) {
  try { const a = fromUuidSync(uuid); return a?.isToken ? (game.actors.get(a.id) ?? a.baseActor ?? a) : a; } catch (e) { return null; }
}
function borner(conn, cle, min, max) {
  const k = { ...(conn[cle] ?? {}) };
  if (min != null) k.min = Math.max(k.min ?? -Infinity, min);
  if (max != null) k.max = Math.min(k.max ?? Infinity, max);
  if (k.min === -Infinity) delete k.min;
  if (k.max === Infinity) delete k.max;
  conn[cle] = k;
}
const jaugesFaites = new Set();
async function apprendreDuMessage(msg, nouveau = false) {
  const test = msg?.system;
  if (!test?.targets?.length) return;
  const cle = cleDefense(test.DNDescriptor);
  for (const t of test.targets) {
    if (t.type !== "threat" || t.dummyTarget) continue;
    const a = acteurDeBase(t.actorUuid);
    if (!a || a.type !== "threat") continue;
    const conn = foundry.utils.deepClone(a.getFlag(MOD, "connu") ?? {});
    const avant = JSON.stringify(conn);
    // Défense visée
    const txt = t.actionTotalContent ?? test.actionTotalContent ?? "";
    const m = String(txt).match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
    if (cle && m && test.rollTotal !== 1) {
      const total = Number(m[1]), dn = Number(m[2]);
      const vraie = Number(a.system?.defenses?.[cle]?.value ?? a.system?.defenses?.[cle]);
      const extra = Number.isFinite(vraie) ? dn - vraie : 0;
      if (total >= dn) borner(conn, cle, null, total - extra);
      else borner(conn, cle, total - extra + 1, null);
    }
    // Observation / Analyse d'indices réussie en ciblant la menace : une valeur inconnue devient exacte (2 sur Spectaculaire)
    // Une seule révélation par jet : jamais sur une mise à jour du message (relance, bonus, boutons…)
    const cleJauge = `${msg.id}:${a.id}`;
    if (nouveau && !jaugesFaites.has(cleJauge) && !msg.getFlag?.(MOD, "jauge")
        && ["find", "evidenceAnalysis"].includes(test.skillName) && (test.result ?? 0) >= 3 && test.rollTotal !== 1) {
      jaugesFaites.add(cleJauge);
      try { msg.setFlag(MOD, "jauge", true); } catch (e) {}
      const vraie = (k) => k === "toughness" ? Number(a.system?.defenses?.toughness) : Number(a.system?.defenses?.[k]?.value ?? a.system?.defenses?.[k]);
      const inconnues = [...CLES_DEF, "toughness"].filter(k => Number.isFinite(vraie(k)) && !(conn[k]?.min != null && conn[k]?.max != null && conn[k].min >= conn[k].max));
      const n = (test.result ?? 0) >= 5 ? 2 : 1;
      for (let i = 0; i < n && inconnues.length; i++) {
        const k = inconnues.splice(Math.floor(Math.random() * inconnues.length), 1)[0];
        conn[k] = { min: vraie(k), max: vraie(k) };
      }
    }
    // Résistance d'après les dommages
    const d = String(t.damageSubDescription ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
    if (d) {
      const dmg = Number(d[1]), T = Number(d[2]);
      const vraieT = Number(a.system?.defenses?.toughness);
      const decal = Number.isFinite(vraieT) ? vraieT - T : 0;
      const diff = dmg - T;
      let lo, hi;
      if (diff < -5) { lo = dmg + 6; }
      else if (diff < 0) { lo = dmg + 1; hi = dmg + 5; }
      else if (diff < 5) { lo = dmg - 4; hi = dmg; }
      else { const w = Math.floor(diff / 5); lo = dmg - 5 * w - 4; hi = dmg - 5 * w; }
      borner(conn, "toughness", lo != null ? lo + decal : null, hi != null ? hi + decal : null);
    }
    if (JSON.stringify(conn) !== avant) {
      const ancien = JSON.parse(avant);
      await a.setFlag(MOD, "connu", conn);
      annoncerDecouverte(a, ancien, conn);
      const c = donneesCarteJoueurs(a);
      game.socket.emit(CANAL, { type: "majCarteMenace", carte: c });
      majCarteOuverte(c);
    }
  }
}
const LIB_DEF = {
  intimidation: "torgeternity.skills.intimidation", maneuver: "torgeternity.skills.maneuver", taunt: "torgeternity.skills.taunt",
  trick: "torgeternity.skills.trick", meleeWeapons: "torgeternity.sheetLabels.melee", dodge: "torgeternity.skills.dodge",
  unarmedCombat: "torgeternity.sheetLabels.unarmed", toughness: "torgeternity.sheetLabels.toughness"
};
const exact = (k) => k && k.min != null && k.max != null && k.min >= k.max;
function annoncerDecouverte(a, ancien, conn) {
  if (a.getFlag(MOD, "revele") || !game.settings.get(MOD, "annoncerDecouvertes")) return;
  const lignes = [];
  for (const [cle, k] of Object.entries(conn)) {
    if (JSON.stringify(ancien[cle] ?? {}) === JSON.stringify(k)) continue;
    const lib = game.i18n.localize(LIB_DEF[cle] ?? cle);
    lignes.push(exact(k) && !exact(ancien[cle]) ? `<li>✅ <b>${lib} : ${texteConnu(k)}</b> — percé à jour !</li>` : `<li>🔍 ${lib} : <b>${texteConnu(k)}</b></li>`);
  }
  if (!lignes.length) return;
  const toutes = Object.keys(LIB_DEF).every(c => exact(conn[c]));
  const etaient = Object.keys(LIB_DEF).every(c => exact(ancien[c]));
  const fin = toutes && !etaient ? `<p class="te-dec-fin">🏆 Vous connaissez maintenant <b>parfaitement</b> ${a.name} !</p>` : "";
  const premiere = !Object.keys(ancien).length ? `<p class="te-dec-intro">Vous apprenez à connaître vos ennemis : chaque attaque en dit un peu plus.</p>` : "";
  ChatMessage.create({ speaker: { alias: "Connaissance de l'ennemi" },
    content: `<div class="te-decouverte"><header><img src="${a.prototypeToken?.texture?.src || a.img}"><span>${a.name}</span></header>${premiere}<ul>${lignes.join("")}</ul>${fin}</div>` });
}
function texteConnu(k) {
  if (!k || (k.min == null && k.max == null)) return "?";
  if (k.min != null && k.max != null) return k.min >= k.max ? `${k.max}` : `${k.min}–${k.max}`;
  return k.max != null ? `≤ ${k.max}` : `≥ ${k.min}`;
}
function donneesCarteJoueurs(a) {
  const c = donneesCarte(a);
  a = baseMenace(a);
  if (a.getFlag(MOD, "revele")) return c;
  const conn = a.getFlag(MOD, "connu") ?? {};
  const g = ["intimidation", "maneuver", "taunt", "trick"], dr = ["meleeWeapons", "dodge", "unarmedCombat", "toughness"];
  c.gauche = c.gauche.map(([lab], i) => [lab, texteConnu(conn[g[i]])]);
  c.droite = c.droite.map(([lab], i) => [lab, texteConnu(conn[dr[i]])]);
  c.joueurs = true;
  return c;
}
function remplirValeurs(el, c) {
  el.querySelectorAll(".tcm-col").forEach((col, i) => {
    const l = i === 0 ? c.gauche : c.droite;
    col.querySelectorAll(".tcm-val").forEach((v, j) => { if (l[j]) v.textContent = l[j][1]; });
  });
}
function majCarteOuverte(c) {
  const el = document.querySelector(`.te-carte-menace[data-menace="${c.id}"]`);
  if (!el) return;
  if (game.user.isGM && c.joueurs && el.dataset.vue !== "joueurs") return; // le MJ en vue MJ garde les vraies valeurs
  el.querySelectorAll(".tcm-col").forEach((col, i) => {
    const l = i === 0 ? c.gauche : c.droite;
    col.querySelectorAll(".tcm-val").forEach((v, j) => { if (l[j]) v.textContent = l[j][1]; });
  });
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, (msg) => { if (msg?.type === "majCarteMenace" && msg.carte && !game.user.isGM) majCarteOuverte(msg.carte); });
});
Hooks.on("createChatMessage", (msg) => { if (estResponsable() && actif("connaissance")) apprendreDuMessage(msg, true).catch(e => console.warn(MOD, e)); });
Hooks.on("updateChatMessage", (msg, chg) => { if (estResponsable() && chg.system) apprendreDuMessage(msg).catch(e => console.warn(MOD, e)); });

// Masquer les « vs. N » des menaces dans le chat, pour les joueurs
Hooks.once("init", () => {
  game.settings.register(MOD, "annoncerDecouvertes", {
    name: "Annoncer dans le chat ce que les joueurs découvrent des menaces",
    hint: "« 🔍 Mêlée : ≥ 9 », « ✅ Esquive : 10 — percé à jour ! », « 🏆 Vous connaissez parfaitement… ».",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "cacherDefensesMenaces", {
    name: "Cacher les défenses des menaces aux joueurs",
    hint: "Dans le chat, « vs. 10 » devient « vs. ? » quand la cible est une menace. Les joueurs découvrent les défenses peu à peu sur la carte de menace.",
    scope: "world", config: true, type: Boolean, default: true
  });
});
function masquerVs(msg, html) {
  if (game.user.isGM || !game.settings.get(MOD, "cacherDefensesMenaces")) return;
  const cibles = msg?.system?.targets;
  if (!cibles?.some(t => t.type === "threat")) return;
  const racine = html instanceof HTMLElement ? html : html?.[0];
  if (!racine) return;
  const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  const noeuds = []; while (w.nextNode()) noeuds.push(w.currentNode);
  const cacher = () => {
    const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
    const noeuds = []; while (w.nextNode()) noeuds.push(w.currentNode);
    for (const n of noeuds) if (/vs\.?\s*-?\d+/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/(vs\.?\s*)-?\d+/g, "$1?");
  };
  cacher();
  // le système Torg redessine sa carte juste après : on recache à chaque changement (sinon le « vs. 9 » réapparaît)
  const obs = new MutationObserver(() => { obs.disconnect(); cacher(); obs.observe(racine, { childList: true, subtree: true, characterData: true }); });
  obs.observe(racine, { childList: true, subtree: true, characterData: true });
  for (const t of [150, 500, 1200, 3000]) setTimeout(cacher, t);
  setTimeout(() => obs.disconnect(), 6000);
}
Hooks.on("renderChatMessageHTML", masquerVs);

/* ===== 32. Diagnostic Torg-MJ : rapport vert / orange / rouge en français =====
   Paramètres → Configurer les paramètres → torg-etats → bouton « Diagnostic Torg-MJ ».
   Aussi depuis la console : TorgDiagnostic() */
const DEPOT = "https://raw.githubusercontent.com/voyageuronirique-boop/torg-foundry/main/modules";
const MODULES_DEPOT = ["torg-etats", "torg-menaces", "torg-scenarios", "torg-scene-bulle", "rappel-sauvegarde", "interaction-choix", "torg-cascade", "torg-glisser-attaque"];
const MODULES_LOCAUX = ["torg-ecrans-mj", "torg-livres", "torg-jour-un"];
const avertissements = [];
/* Erreurs venant de nos modules depuis le chargement du monde (console rouge, erreurs non attrapées, erreurs de hook) */
const erreursModules = [];
const RE_NOS_MODULES = /modules\/(torg-[\w-]+|rappel-sauvegarde|interaction-choix)\//;
function noterErreur(source, err) {
  try {
    const pile = String(err?.stack ?? ""), texte = String(err?.message ?? err ?? "");
    const m = (pile + " " + texte).match(RE_NOS_MODULES) ?? texte.match(/^(torg-[\w-]+) \|/);
    if (!m) return;
    const ligne = `${m[1]} : ${texte.split("\n")[0].slice(0, 160)}`;
    if (!erreursModules.includes(ligne) && erreursModules.length < 30) erreursModules.push(ligne);
  } catch (e) {}
}
try {
  const ce = console.error.bind(console);
  console.error = (...args) => { try { const e = args.find(a => a instanceof Error) ?? args.map(String).join(" "); noterErreur("console", e); } catch (x) {} return ce(...args); };
  window.addEventListener("error", (ev) => noterErreur("page", ev.error ?? ev.message));
  window.addEventListener("unhandledrejection", (ev) => noterErreur("promesse", ev.reason));
} catch (e) {}
Hooks.once("init", () => {
  // Capte les avertissements « fonction obsolète » qui viennent de nos modules
  try {
    const u = foundry.utils, orig = u.logCompatibilityWarning;
    if (typeof orig === "function") u.logCompatibilityWarning = function (msg, opts) {
      try { const pile = new Error().stack ?? ""; const m = pile.match(/modules\/(torg-[\w-]+|rappel-sauvegarde|interaction-choix)/); if (m) avertissements.push(`${m[1]} : ${String(msg).split("\n")[0]}`); } catch (e) {}
      return orig.call(this, msg, opts);
    };
  } catch (e) {}
});
const plusRecent = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] ?? 0) > (y[i] ?? 0)) return true; if ((x[i] ?? 0) < (y[i] ?? 0)) return false; } return false; };
async function existe(url) { try { const r = await fetch(url, { method: "HEAD", cache: "no-store" }); return r.ok; } catch (e) { return false; } }
async function diagnostic() {
  const L = []; const ok = (t, d = "") => L.push(["ok", t, d]), at = (t, d = "") => L.push(["at", t, d]), ko = (t, d = "") => L.push(["ko", t, d]);
  // Versions
  ok(`Foundry ${game.version}`, `génération ${game.release?.generation}`);
  if (game.system.id === "torgeternity") ok(`Système Torg Eternity ${game.system.version}`); else ko(`Système actif : ${game.system.id}`, "Torg Eternity attendu");
  // Modules publiés sur GitHub
  for (const id of MODULES_DEPOT) {
    const m = game.modules.get(id);
    if (!m) { at(`${id} : non installé`); continue; }
    let distante = null;
    try { distante = (await (await fetch(`${DEPOT}/${id}/module.json`, { cache: "no-store" })).json()).version; } catch (e) {}
    const actif = m.active ? "actif" : "désactivé";
    if (!distante) at(`${id} ${m.version} (${actif})`, "GitHub injoignable : version non comparée");
    else if (plusRecent(distante, m.version)) ko(`${id} ${m.version} (${actif})`, `mise à jour disponible : ${distante} → bouton « Mettre à jour » dans Foundry`);
    else ok(`${id} ${m.version} (${actif})`, "à jour");
    if (m.active && !m.manifest) at(`${id} installé sans adresse de manifeste`, "réinstalle-le par son adresse GitHub pour les mises à jour en un clic");
  }
  // Modules gardés en local
  for (const id of MODULES_LOCAUX) {
    const m = game.modules.get(id);
    if (m) ok(`${id} ${m.version} (${m.active ? "actif" : "désactivé"})`, "local, contient du contenu des livres : garde une copie sur OneDrive");
  }
  // Données privées
  const d1 = await existe("torg-donnees/menaces/equipement.json"), d2 = await existe("torg-donnees/portraits-pied/index.json"), d3 = await existe("torg-donnees/scenarios/jour-un-nil.html");
  if (d1 && d2 && d3) ok("Dossier torg-donnees", "objets, portraits en pied, scénario : présents");
  else ko("Dossier torg-donnees incomplet", `${d1 ? "" : "menaces/equipement.json manquant · "}${d2 ? "" : "portraits-pied manquant · "}${d3 ? "" : "scenarios/jour-un-nil.html manquant"} — décompresse torg-donnees.zip dans le dossier Data`);
  // Canal de communication (socket)
  if (game.modules.get(MOD)?.socket) ok("Canal joueurs ↔ MJ (socket)", "déclaré ; s'il ne répond pas : relancer le monde depuis l'écran d'accueil");
  else ko("Canal joueurs ↔ MJ absent", "le « + », l'abandon et les cartes de menace ne marcheront pas pour les joueurs");
  // Joueurs connectés
  const joueurs = game.users.filter(u => !u.isGM);
  ok(`${joueurs.length} compte(s) joueur`, joueurs.map(u => `${u.name}${u.active ? " (connecté)" : ""}${u.character ? " → " + u.character.name : " → sans personnage"}`).join(" · ") || "aucun");
  // Permissions du rôle Joueur
  const P = game.settings.get("core", "permissions") ?? {};
  const role = CONST.USER_ROLES.PLAYER;
  const perm = (k) => (P[k] ?? []).includes(role);
  for (const [k, lib] of [["TOKEN_CREATE", "Créer de nouveaux jetons (poser son jeton)"], ["FILES_BROWSE", "Utiliser l'explorateur de fichiers (Mon apparence)"], ["FILES_UPLOAD", "Téléverser des fichiers (Mon apparence)"]]) {
    perm(k) ? ok(`Joueurs : ${lib}`) : at(`Joueurs : ${lib} — non autorisé`, "Paramètres → Configurer les permissions");
  }
  // Mains de cartes
  const sansProprio = game.cards.filter(c => c.type === "hand" && !game.users.some(u => !u.isGM && c.testUserPermission(u, "OWNER")));
  const persos = new Set(game.actors.filter(a => a.type === "stormknight").map(a => a.name));
  const utiles = sansProprio.filter(c => persos.has(c.name) && game.actors.find(a => a.name === c.name && proprietaireJoueur(a)));
  if (utiles.length) ko("Mains de cartes sans propriétaire joueur", utiles.map(c => c.name).join(", ") + " — le joueur ne pourra pas poser de carte");
  else ok("Mains de cartes", "chaque personnage joué a sa main accessible à son joueur");
  // Dossiers
  if (game.folders.some(f => f.type === "Actor" && RE_MODELES.test(f.name))) ok("Dossier d'archétypes trouvé", "le « + » donne une copie");
  // Avertissements de fonctions obsolètes
  if (avertissements.length) ko(`${avertissements.length} avertissement(s) de fonction obsolète dans nos modules`, [...new Set(avertissements)].slice(0, 8).join(" | "));
  else ok("Aucun avertissement de fonction obsolète venant de nos modules", "depuis le chargement du monde");
  await controlesStabilite(ok, at, ko);
  return L;
}

/* ===== Contrôle de stabilité : ce qu'on attend de chaque module (voir doc « Controle-stabilite » du projet) =====
   Lecture seule, sauf deux fenêtres de test ouvertes puis refermées (cascade). */
async function controlesStabilite(ok, at, ko) {
  const actifM = (id) => !!game.modules.get(id)?.active;
  // Erreurs rouges de nos modules
  if (erreursModules.length) ko(`${erreursModules.length} erreur(s) rouge(s) venant de nos modules`, erreursModules.slice(0, 8).join(" | "));
  else ok("Aucune erreur rouge venant de nos modules", "depuis le chargement du monde");
  // Modules maison désactivés / en double
  const off = MODULES_DEPOT.filter(id => game.modules.get(id) && !actifM(id));
  if (off.length) at(`Module(s) maison désactivé(s) : ${off.join(", ")}`, "voulu ? sinon : Gérer les modules");
  if (actifM("torg-jour-un") && actifM("torg-jour-un-etoffe")) ko("Jour Un : version de base ET version étoffée actives", "doublons de journaux, scènes et épingles : n'en garder qu'une");
  // Dépendances
  if (!actifM("Rideable")) at("Rideable désactivé", "montures, passagers et attelages ne marcheront pas");
  // torg-etats : outils attendus
  const attendus = { "Table des bonus": globalThis.TorgTableBonus?.basculer, "Table des dommages": globalThis.TorgTableDommages?.basculer, "Aide des joueurs": globalThis.TorgAideJoueurs?.ouvrir,
    "Orientation des véhicules": globalThis.TorgOrienter, "Trajet planifié": globalThis.TorgPlanifierTrajet, "Carte de menace": globalThis.TorgCarteMenace };
  const manq = Object.entries(attendus).filter(([, f]) => typeof f !== "function").map(([k]) => k);
  manq.length ? ko("torg-etats : outil(s) absent(s)", manq.join(", ")) : ok("torg-etats : outils présents", Object.keys(attendus).join(", "));
  const boutons = [".te-tb-barre", ".te-td-barre"].filter(sel => !document.querySelector(sel));
  boutons.length ? at("Boutons TB / TD absents de la barre", "recharge (F5) ; sinon copier le rapport") : ok("Boutons TB et TD présents");
  const touches = ["tableDommages", "trouverMonJeton", "journalCombat"].filter(k => !game.keybindings.actions.has(`${MOD}.${k}`));
  touches.length ? at("Raccourci(s) clavier manquant(s)", touches.join(", ")) : ok("Raccourcis clavier Torg enregistrés");
  for (const k of ["percuVitesse", "gabaritCases", "fenetres"]) { try { game.settings.get(MOD, k); } catch (e) { ko(`Réglage torg-etats « ${k} » absent`); } }
  // torg-menaces : compendiums
  if (actifM("torg-menaces")) for (const [c, nom] of [["world.torg-menaces-fr", "Menaces"], ["world.torg-vehicules-fr", "Véhicules"]]) {
    const p = game.packs.get(c); if (!p) { at(`Compendium « ${nom} » introuvable`, c); continue; }
    try { const n = (await p.getIndex()).size; n ? ok(`Compendium ${nom} : ${n} fiches`) : ko(`Compendium ${nom} vide`); } catch (e) { ko(`Compendium ${nom} illisible`, String(e.message ?? e)); }
  }
  // torg-scenarios
  if (actifM("torg-scenarios")) {
    const reg = ["liensActeurs", "epingles", "themeJournal"].filter(k => { try { game.settings.get("torg-scenarios", k); return false; } catch (e) { return true; } });
    reg.length ? ko("torg-scenarios : réglage(s) absent(s)", reg.join(", ")) : ok("torg-scenarios : liens, épingles et thème chargés");
    const j = game.journal.find(x => x.getFlag("torg-scenarios", "cle") === "jour-un-nil");
    j ? ok("Journal « Jour Un – Nil » présent", `${j.pages.size} pages`) : at("Journal « Jour Un – Nil » absent", "dossier torg-donnees/scenarios manquant ?");
  }
  // Conflit connu : Monk's Enhanced Journal ouvre les liens de fiches dans un onglet vide
  if (actifM("monks-enhanced-journal")) {
    let dehors = null; try { dehors = game.settings.get("monks-enhanced-journal", "open-outside"); } catch (e) {}
    if (dehors === false) at("Monk's Enhanced Journal : « Open Links » décoché", "les liens vers une fiche ajoutés à la main s'ouvrent sur un onglet noir (les liens automatiques sont corrigés)");
  }
  // torg-cascade : vrai test, deux fenêtres ouvertes puis refermées
  if (actifM("torg-cascade")) {
    try {
      const AV = foundry.applications.api.ApplicationV2;
      class Essai extends AV { static DEFAULT_OPTIONS = { window: { title: "Test cascade" }, position: { width: 260, height: 120 } };
        async _renderHTML() { const d = document.createElement("div"); d.textContent = "Test du diagnostic"; return d; } _replaceHTML(r, c) { c.replaceChildren(r); } }
      const a = new Essai({ id: `te-essai-a-${Date.now()}` }), b = new Essai({ id: `te-essai-b-${Date.now()}` });
      await a.render({ force: true }); await b.render({ force: true }); await new Promise(r => setTimeout(r, 150));
      const pa = { ...a.position }, pb = { ...b.position }; await a.close({ animate: false }); await b.close({ animate: false });
      (Math.abs(pa.left - pb.left) >= 10 || Math.abs(pa.top - pb.top) >= 10) ? ok("Fenêtres en cascade : test réussi", `2 fenêtres à ${Math.round(pa.left)} et ${Math.round(pb.left)}`)
        : ko("Fenêtres en cascade : les fenêtres se superposent", `les deux à ${Math.round(pa.left)},${Math.round(pa.top)}`);
    } catch (e) { at("Fenêtres en cascade : test impossible", String(e.message ?? e)); }
  }
  // Sauvegarde du monde
  const sv = game.settings.get(MOD, "derniereSauvegarde");
  const jours = sv ? Math.floor((Date.now() - sv) / 86400000) : null;
  if (jours === null) at("Sauvegarde : date inconnue", "fais une sauvegarde (écran d'accueil → clic droit sur le monde → Take Backup) puis clique « J'ai sauvegardé »");
  else if (jours >= 1) at(`Dernière sauvegarde notée il y a ${jours} jour(s)`, "avant une séance ou une mise à jour : sauvegarder, puis « J'ai sauvegardé »");
  else ok("Sauvegarde notée aujourd'hui");
}
Hooks.once("init", () => {
  game.settings.register(MOD, "derniereSauvegarde", { scope: "world", config: false, type: Number, default: 0 });
  game.settings.register(MOD, "diagQuotidien", { name: "Diagnostic automatique chaque jour", hint: "Au premier lancement de la journée (MJ) : contrôle de stabilité. Tout vert → simple message ; orange ou rouge → le rapport s'ouvre.", scope: "client", config: true, type: Boolean, default: true });
  game.settings.register(MOD, "diagDernierJour", { scope: "client", config: false, type: String, default: "" });
});
Hooks.once("ready", () => {
  if (!game.user.isGM) return;
  try {
    if (!game.settings.get(MOD, "diagQuotidien")) return;
    const jour = new Date().toISOString().slice(0, 10);
    if (game.settings.get(MOD, "diagDernierJour") === jour) return;
    setTimeout(async () => {
      try {
        const L = await diagnostic(); await game.settings.set(MOD, "diagDernierJour", jour);
        const ko = L.filter(l => l[0] === "ko").length, at = L.filter(l => l[0] === "at").length;
        if (!ko && !at) ui.notifications.info(`Diagnostic du jour : tout est vert (${L.length} contrôles).`);
        else afficherDiagnostic(L);
      } catch (e) { console.error("torg-etats | diagnostic du jour", e); }
    }, 8000);   // laisser les autres modules finir de se charger
  } catch (e) {}
});
async function afficherDiagnostic(dejaFait) {
  // aussi lançable par un joueur (lecture seule) : sert au contrôle fait avec le compte « test »
  if (!Array.isArray(dejaFait)) ui.notifications.info("Diagnostic en cours…");
  const L = Array.isArray(dejaFait) ? dejaFait : await diagnostic();
  const ic = { ok: "🟢", at: "🟠", ko: "🔴" };
  const texte = L.map(([e, t, d]) => `${ic[e]} ${t}${d ? " — " + d : ""}`).join("\n");
  const html = `<div class="te-diag"><table>${L.map(([e, t, d]) => `<tr class="${e}"><td>${ic[e]}</td><td><b>${t}</b>${d ? `<br><small>${d}</small>` : ""}</td></tr>`).join("")}</table></div>`;
  const nbKo = L.filter(l => l[0] === "ko").length, nbAt = L.filter(l => l[0] === "at").length;
  await foundry.applications.api.DialogV2.wait({
    window: { title: `Diagnostic Torg-MJ — ${nbKo ? nbKo + " rouge(s)" : "tout est bon"}${nbAt ? `, ${nbAt} orange(s)` : ""}`, icon: "fa-solid fa-stethoscope", resizable: true },
    position: { width: 640 },
    content: html,
    buttons: [
      { action: "copier", label: "Copier le rapport (pour Claude)", icon: "fa-solid fa-copy", callback: async () => { try { await navigator.clipboard.writeText(texte); ui.notifications.info("Rapport copié : colle-le dans la conversation."); } catch (e) { console.log(texte); ui.notifications.warn("Copie impossible : le rapport est dans la console (F12)."); } } },
      { action: "sauve", label: "J'ai sauvegardé", icon: "fa-solid fa-floppy-disk", callback: async () => { await game.settings.set(MOD, "derniereSauvegarde", Date.now()); ui.notifications.info("Sauvegarde notée."); } },
      { action: "fermer", label: "Fermer", default: true }
    ],
    rejectClose: false
  });
}
globalThis.TorgDiagnostic = afficherDiagnostic;
class DiagnosticMenu extends foundry.applications.api.ApplicationV2 {
  async render() { afficherDiagnostic(); return this; }
}
Hooks.once("init", () => {
  game.settings.registerMenu(MOD, "diagnostic", {
    name: "Diagnostic Torg-MJ", label: "Lancer le diagnostic", icon: "fa-solid fa-stethoscope",
    hint: "Versions (comparées à GitHub), dossier torg-donnees, canal joueurs ↔ MJ, permissions des joueurs, mains de cartes, fonctions obsolètes.",
    type: DiagnosticMenu, restricted: true
  });
});

// Pour la barre MJ de la scène (torg-scenarios) : ouvrir la carte de menace d'un acteur
globalThis.TorgCarteMenace = (a) => { if (a?.type === "threat") afficherCarteMenace(donneesCarte(a)); else a?.sheet?.render(true); };

/* ===== 33. Molette sur les jetons sélectionnés =====
   Ctrl + molette : agrandir / réduire (par demi-case, proportions gardées).
   Maj + molette : tourner de 45° (60° sur hexagones) ; Ctrl + Maj + molette : tourner de 15°.
   Le module gère lui-même la rotation, et déverrouille au passage « Verrouiller la rotation »
   que le système Torg coche sur tous les jetons (sinon l'image ne tourne jamais). */
Hooks.once("init", () => {
  game.settings.register(MOD, "ctrlMoletteTaille", {
    name: "Molette : taille et rotation des jetons",
    hint: "Jetons sélectionnés : Ctrl + molette = agrandir/réduire ; Maj + molette = tourner (45°) ; Ctrl + Maj + molette = tourner finement (15°) ; Alt + molette = agrandir l'image seule (la queue dépasse).",
    scope: "client", config: true, type: Boolean, default: true
  });
});
Hooks.once("ready", () => {
  let enCours = false;
  window.addEventListener("wheel", async (ev) => {
    if (!(ev.ctrlKey || ev.shiftKey || ev.altKey) || !game.settings.get(MOD, "ctrlMoletteTaille")) return;
    if (!canvas?.ready || !(ev.target instanceof HTMLCanvasElement)) return;
    if (canvas.activeLayer !== canvas.tokens) return;
    const jetons = canvas.tokens?.controlled?.filter(t => t.document.isOwner) ?? [];
    if (!jetons.length) return;
    const delta = ev.deltaY || ev.deltaX;   // Maj + molette = défilement horizontal sous Windows
    if (!delta) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (enCours) return;
    enCours = true;
    const sens = delta < 0 ? 1 : -1;
    try {
      if (ev.altKey && !ev.ctrlKey && !ev.shiftKey) {
        // Alt + molette : agrandir l'image seule (la queue dépasse du jeton, la tête reste au bord avant)
        for (const t of jetons) await reglerDebord(t.document, Math.round((debordDe(t.document) + 0.05 * sens) * 100) / 100);
        return;
      }
      if (ev.shiftKey) {
        // Jetons non carrés (véhicules…) : quart de tour, l'emprise suit (image tournée + largeur/hauteur échangées)
        const rect = actif("orientation") ? jetons.filter(t => t.document.width !== t.document.height) : [];
        for (const t of rect) await quartDeTour(t.document, sens);
        const carres = jetons.filter(t => !rect.includes(t));
        if (!carres.length) return;
        const pas = ev.ctrlKey ? 15 : (canvas.grid.isHexagonal ? 60 : 45);
        await canvas.scene.updateEmbeddedDocuments("Token", carres.map(t => {
          const r = Math.round((t.document.rotation ?? 0) / pas) * pas;
          return { _id: t.id, rotation: ((r - sens * pas) % 360 + 360) % 360, lockRotation: false };
        }));
      } else {
        const p = 0.5 * sens;
        await canvas.scene.updateEmbeddedDocuments("Token", jetons.map(t => {
          const w = t.document.width, h = t.document.height, r = h / w;
          const nw = Math.min(20, Math.max(0.5, Math.round((w + p) * 2) / 2));
          return { _id: t.id, width: nw, height: Math.max(0.5, Math.round(nw * r * 2) / 2) };
        }));
      }
    } catch (e) { console.warn("Torg-MJ | molette :", e); }
    finally { setTimeout(() => (enCours = false), 80); }
  }, { capture: true, passive: false });
});

/* ===== 33 bis. Quart de tour des jetons rectangulaires =====
   Foundry tourne l'image mais pas l'emprise du jeton (un camion 4×2 reste 4×2 au sol).
   On fabrique une fois l'image tournée (rangée dans Data/torg-donnees/rotations) et on échange largeur/hauteur. */
function hashTexte(t) { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); }
function nomRotation(src, angle) {
  const base = decodeURIComponent(src.split("/").pop().split("?")[0]).replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "_").slice(0, 40);
  return `${base}-${hashTexte(src)}-r${angle}.webp`;
}
async function imageTournee(src, angle) {
  if (!angle) return src;
  const FP = foundry.applications.apps.FilePicker.implementation;
  const dossier = "torg-donnees/rotations";
  const nom = nomRotation(src, angle);
  try {
    const r = await FP.browse("data", dossier);
    if ((r.files ?? []).some(f => decodeURIComponent(f).endsWith("/" + nom))) return `${dossier}/${nom}`;
  } catch (e) { try { await FP.createDirectory("data", dossier); } catch (e2) {} }
  const img = new Image();
  img.src = src; await img.decode();
  const swap = angle % 180 !== 0, diag = angle % 90 !== 0;
  const c = document.createElement("canvas");
  if (diag) { const cote = Math.ceil((img.naturalWidth + img.naturalHeight) / Math.SQRT2); c.width = cote; c.height = cote; }   // diagonale : image carrée
  else { c.width = swap ? img.naturalHeight : img.naturalWidth; c.height = swap ? img.naturalWidth : img.naturalHeight; }
  const ctx = c.getContext("2d");
  ctx.translate(c.width / 2, c.height / 2); ctx.rotate(angle * Math.PI / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  const blob = await new Promise(res => c.toBlob(res, "image/webp", 0.92));
  await FP.upload("data", dossier, new File([blob], nom, { type: "image/webp" }), {}, { notify: false });
  return `${dossier}/${nom}`;
}
const _teDimsImg = new Map();
async function dimsImage(src) {
  if (!src) return null;
  if (_teDimsImg.has(src)) return _teDimsImg.get(src);
  const img = new Image(); img.src = src; await img.decode();
  const d = { w: img.naturalWidth, h: img.naturalHeight };
  _teDimsImg.set(src, d);
  return d;
}
/* Oriente un jeton rectangulaire : angle A (0/90/180/270) appliqué à l'image d'origine, rotation du jeton remise à 0,
   largeur/hauteur échangées selon l'angle. Les images de véhicules regardent vers le haut. */
/* Angle de l'image (quart de tour) : une diagonale (45°, 135°…) garde l'image et le gabarit du quart précédent */
const angleBase = (a) => { a = (((Number(a) || 0) % 360) + 360) % 360; return a - (a % 90); };
/* Taille du gabarit pour un angle : quart de tour = largeur/hauteur échangées. Diagonale : le gabarit RESTE RECTANGULAIRE
   (celui du quart de tour précédent) ; seule l'image, tournée à 45° dans le fichier, est agrandie pour garder sa vraie taille. */
function dimsOrient(w0, h0, angle) {
  const a = angleBase(angle);
  return a % 180 ? { w: h0, h: w0 } : { w: w0, h: h0 };
}
const echelleDiag = (w0, h0, angle) => (((Number(angle) || 0) % 90) ? ((w0 + h0) / Math.SQRT2) / Math.min(w0, h0) : 1);
async function orienter(td, angle) {
  let f = td.getFlag(MOD, "orient") ?? { angle: 0, src: td.texture.src };
  // image changée à la main (autre apparence, fiche du jeton) : elle devient la nouvelle image de base
  const cur = td.texture.src ?? "", dec = (x) => { try { return decodeURIComponent(String(x ?? "")); } catch (e) { return String(x ?? ""); } };
  if (cur && dec(cur) !== dec(f.src) && !cur.includes("torg-donnees/rotations/")) {
    // l'image affichée n'est pas tournée : on repart d'elle, avec un gabarit dans le même sens que l'image
    const tex = td.object?.mesh?.texture;
    const imgPortrait = tex?.valid ? tex.height >= tex.width : (f.h0 ?? 1) >= (f.w0 ?? 1);
    const tokPortrait = td.height >= td.width;
    const [a, b] = [Math.min(td.width, td.height), Math.max(td.width, td.height)];
    f = { angle: 0, src: cur, w0: imgPortrait ? a : b, h0: imgPortrait ? b : a };
    if (imgPortrait === tokPortrait) { f.w0 = td.width; f.h0 = td.height; }
  }
  if (f.w0 == null) { const swap = angleBase(f.angle) % 180 !== 0; f.w0 = swap ? td.height : td.width; f.h0 = swap ? td.width : td.height; }
  // Le gabarit de base suit TOUJOURS le sens de l'image d'origine : image en longueur → gabarit en longueur.
  // (Si le gabarit mémorisé était couché alors que l'image est debout, chaque quart de tour donnait une voiture écrasée.)
  try {
    const dim = await dimsImage(f.src);
    if (dim && dim.w !== dim.h && f.w0 !== f.h0) {
      const [court, long] = [Math.min(f.w0, f.h0), Math.max(f.w0, f.h0)];
      const portrait = dim.h > dim.w;
      const w0 = portrait ? court : long, h0 = portrait ? long : court;
      if (w0 !== f.w0) console.log(`Torg-MJ | ${td.name} : gabarit de base remis dans le sens de l'image (${f.w0}×${f.h0} → ${w0}×${h0})`);
      f.w0 = w0; f.h0 = h0;
    }
  } catch (e) {}
  // 8 directions : l'image elle-même est tournée (fichier), la rotation du jeton reste à 0 (Rideable et Foundry restent tranquilles)
  angle = ((Math.round(angle / 45) * 45) % 360 + 360) % 360;
  const angleTotal = angle, biais = 0;
  const src = await imageTournee(f.src, angle);
  const g = td.parent.grid.size;
  const cx = td.x + td.width * g / 2, cy = td.y + td.height * g / 2;
  const swap = angle % 180 !== 0;
  const { w, h } = dimsOrient(f.w0, f.h0, angle);
  const snap = (v) => Math.round(v / (g / 2)) * (g / 2);
  // centre conservé au pixel près (pas de calage sur la grille : sinon chaque rotation décale le véhicule)
  const maj = { width: w, height: h, x: Math.round((cx - w * g / 2) * 100) / 100, y: Math.round((cy - h * g / 2) * 100) / 100, rotation: biais,
    "texture.src": src, [`flags.${MOD}.orient`]: { angle: angleTotal, src: f.src, w0: f.w0, h0: f.h0 } };
  // image « ajustée à la longueur » (bête en vol, ailes qui dépassent) : l'axe suit le quart de tour
  const swapB = angleBase(angle) % 180 !== 0;
  if (["height", "width"].includes(td.texture.fit)) maj["texture.fit"] = swapB ? "width" : "height";
  appliquerDebord(td, maj, debordDe(td), angleBase(angle));
  const k = echelleDiag(f.w0, f.h0, angle);
  if (k !== 1) { maj["texture.scaleX"] *= k; maj["texture.scaleY"] *= k; maj["texture.anchorX"] = 0.5; maj["texture.anchorY"] = 0.5; maj["texture.fit"] = "contain"; }
  // passagers : leur place à bord tourne avec le véhicule (sinon le conducteur se retrouve à côté de la voiture)
  const delta = ((((angleTotal - (td.getFlag(MOD, "orient")?.angle ?? 0)) % 360) + 360) % 360);
  const quarts = delta;   // (non nul = il faut replacer les passagers)
  const F = RIDE_API(); let passagers = [];
  try { passagers = (F?.RiderTokenIDs?.(td) ?? []).map(x => td.parent.tokens.get(x?.id ?? x)).filter(r => r?.isOwner); } catch (e) {}
  const places = [];
  for (const r of passagers) {
    const rel = r.flags?.Rideable?.RelativPositionFlag;
    let [x, y, rot] = Array.isArray(rel) && rel.length >= 2 ? rel : [(r.x + r.width * g / 2) - cx, (r.y + r.height * g / 2) - cy, 0];
    { const r = delta * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r); [x, y] = [x * c - y * sn, x * sn + y * c]; }
    places.push({ r, x, y });
    if (quarts && Array.isArray(rel)) try { await r.update({ "flags.Rideable.RelativPositionFlag": [x, y, rot ?? 0] }); } catch (e) {}
  }
  // rotation sur place : quand le gabarit passe d'un quart à l'autre (2×4 ↔ 4×2), le coin du jeton bouge.
  // Foundry v14 traite ça comme un déplacement : sans ce repère, nos propres règles de déplacement
  // réorientaient le véhicule vers ce faux « trajet » (11 h → 14 h en sautant midi).
  td._teRotation = true;
  try { await td.update(maj, { animate: false, teOrient: true }); } finally { delete td._teRotation; }
  if (quarts) for (const { r, x, y } of places) {
    try { await r.update({ x: Math.round(cx + x - r.width * g / 2), y: Math.round(cy + y - r.height * g / 2) }, { animate: false, RidingMovement: true }); } catch (e) {}
  }
}
globalThis.TorgOrienter = orienter;

/* Débord : l'image est plus grande que le jeton (queue, cou) ; la tête reste calée sur le bord avant.
   Alt + molette pour régler ; gardé sur le jeton et sur la fiche de base. Valeur par défaut pour les bêtes à queue. */
const QUEUE = /drake|raptor|saure|saurus|tric[ée]ratops|dragon|wyvern/i;
function debordDe(td) {
  const v = td.getFlag(MOD, "debord") ?? game.actors.get(td.actorId)?.getFlag(MOD, "debord");
  if (v != null) return v;
  return QUEUE.test(td.actor?.name ?? td.name ?? "") ? 1.3 : 1;
}
function appliquerDebord(td, maj, s, angle) {
  s = Math.min(2, Math.max(1, Number(s) || 1));
  const tete = (((avantDe(td) + (angle ?? 0)) % 360) + 360) % 360, b = 1 / (2 * s);
  const sx = Math.sign(td.texture.scaleX || 1), sy = Math.sign(td.texture.scaleY || 1);
  maj["texture.scaleX"] = s * sx; maj["texture.scaleY"] = s * sy;
  maj["texture.anchorX"] = tete === 90 ? 1 - b : tete === 270 ? b : 0.5;
  maj["texture.anchorY"] = tete === 0 ? b : tete === 180 ? 1 - b : 0.5;
  return maj;
}
async function reglerDebord(td, s) {
  s = Math.min(2, Math.max(1, s));
  const a0 = td.getFlag(MOD, "orient")?.angle ?? 0, angle = a0 - (a0 % 90);
  const maj = appliquerDebord(td, { [`flags.${MOD}.debord`]: s }, s, angle);
  await td.update(maj, { teOrient: true });
  const base = game.actors.get(td.actorId);
  if (base?.isOwner) try {
    const pm = appliquerDebord(td, {}, s, 0);
    await base.update({ [`flags.${MOD}.debord`]: s, "prototypeToken.texture.scaleX": pm["texture.scaleX"], "prototypeToken.texture.scaleY": pm["texture.scaleY"],
      "prototypeToken.texture.anchorX": pm["texture.anchorX"], "prototypeToken.texture.anchorY": pm["texture.anchorY"] });
  } catch (e) {}
}
/* Bêtes à queue posées : débord par défaut appliqué une fois */
async function debordParDefaut(td) {
  if (!estMJActif() || td.getFlag(MOD, "debord") != null || !QUEUE.test(td.actor?.name ?? "")) return;
  if (Math.abs(td.texture.scaleX) !== 1 || Math.abs(td.texture.scaleY) !== 1) return;   // déjà réglé à la main
  const angle = angleBase(td.getFlag(MOD, "orient")?.angle);
  try { await td.update(appliquerDebord(td, { [`flags.${MOD}.debord`]: debordDe(td) }, debordDe(td), angle), { teOrient: true }); } catch (e) {}
}
Hooks.on("createToken", (td) => { if (actif("orientation")) setTimeout(() => debordParDefaut(td), 400); });
Hooks.on("canvasReady", () => { if (actif("orientation")) setTimeout(() => { for (const t of canvas.tokens.placeables) debordParDefaut(t.document); }, 1500); });
async function quartDeTour(td, sens) {
  try {
    const a = td.getFlag(MOD, "orient")?.angle ?? 0;
    await orienter(td, a - sens * 90);
  } catch (e) {
    console.warn("Torg-MJ | quart de tour :", e);
    ui.notifications.warn("Impossible de tourner ce jeton (droit d'envoi de fichiers ?). Voir la console F12.");
  }
}
/* Rotation automatique de Foundry pendant un déplacement (le jeton « regarde » où il va) :
   pour un jeton rectangulaire, on la convertit en quart de tour pour que l'emprise suive. */
const enAttenteOrient = new Map();
function estRect(td) {
  const f = td.getFlag(MOD, "orient");
  return f ? (f.w0 ?? td.width) !== (f.h0 ?? td.height) : td.width !== td.height;
}
/* « Avant » du véhicule : direction de l'avant dans l'image d'origine (0 = haut, 90 = droite, 180 = bas, 270 = gauche).
   Réglé par « Définir l'avant » (clic droit sur le jeton), gardé sur le jeton et sur la fiche de base. */
function avantDe(td) {
  return td.getFlag(MOD, "avant") ?? game.actors.get(td.actorId)?.getFlag(MOD, "avant") ?? 0;
}
/* Cap (0 haut, 90 droite, 180 bas, 270 gauche) d'après le dernier segment du trajet */
function capDepuis(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return undefined;
  // 8 directions (0 haut, 45 haut-droite, 90 droite…)
  const a = Math.atan2(dx, -dy) * 180 / Math.PI;
  return ((Math.round(a / 45) * 45) % 360 + 360) % 360;
}
function planifierOrient(td) {
  clearTimeout(enAttenteOrient.get(td.id));
  enAttenteOrient.set(td.id, setTimeout(async () => {
    // attendre que l'animation de déplacement soit finie
    for (let i = 0; i < 60 && td.object?.animationContexts?.size; i++) await new Promise(r => setTimeout(r, 100));
    const cap = td._teCap;
    td._teCap = undefined; td._teRotVoulue = undefined;
    if (cap === undefined) return;
    try { await orienter(td, cap - avantDe(td)); } catch (e) { console.warn("Torg-MJ | orientation", e); }
  }, 350));
}
/* Déplacement (v13+) : le véhicule TOURNE D'ABORD, PUIS ROULE.
   Avant, on le faisait rouler puis on le retournait à l'arrivée : Foundry et Rideable gardent en mémoire
   la taille du jeton au départ du trajet et la remettaient après coup (voitures « reformatées », surtout en diagonale
   ou avec un passager). Maintenant : on arrête le déplacement demandé, on oriente le véhicule sur place
   (image + gabarit), puis on relance le même trajet avec la nouvelle taille. Plus rien ne change la taille après coup. */
const _teReorient = new Set();
Hooks.on("preMoveToken", (td, movement, operation) => {
  try {
    if (td._teRotation || operation?.teOrient || libreSur(td) || sansContrainte(td, movement)) return;   // simple rotation sur place
    // Conducteur qui « conduit » en déplaçant son propre pion : on prend la main AVANT Rideable.
    // Rideable déplaçait le véhicule pendant que nous le faisions pivoter, et les deux se répondaient
    // (véhicule qui saute d'une case à l'autre, surtout en arrivant sur la case d'un autre pion).
    // Ici : on annule le déplacement du conducteur, on tourne le véhicule, puis on déplace le véhicule ;
    // Rideable n'a plus qu'à faire suivre les passagers.
    if (!estRect(td) && !operation?.RidingMovement && actif("orientation") && td.object) {
      const F = RIDE_API();
      let vd = null;
      try { if (F?.isRider?.(td)) vd = F.RiddenToken?.(td) ?? porteurDe(td.object)?.document ?? null; } catch (e) {}
      if (vd && estRect(vd) && !_teReorient.has(vd.id)) {
        let mode = null; try { mode = game.settings.get("Rideable", "RiderMovement"); } catch (e) {}
        let pilote = false; try { pilote = !!F?.isPilotedby?.(vd, td); } catch (e) {}
        if (pilote || mode === "RiderMovement-moveridden") {
          const wps = [...(movement.passed?.waypoints ?? []), ...(movement.pending?.waypoints ?? [])];
          if (!wps.length && movement.destination) wps.push(movement.destination);
          const g = vd.parent.grid.size;
          const cv = { x: vd.x + vd.width * g / 2, y: vd.y + vd.height * g / 2 };
          const centres = wps.filter(p => p && Number.isFinite(p.x)).map(p => ({ cx: cv.x + (p.x - td.x), cy: cv.y + (p.y - td.y) }));
          if (!centres.length || (Math.abs(centres.at(-1).cx - cv.x) < 1 && Math.abs(centres.at(-1).cy - cv.y) < 1)) return;
          _teReorient.add(vd.id);
          setTimeout(async () => {
            try {
              // sens du dernier tronçon
              const pts = [cv, ...centres.map(c => ({ x: c.cx, y: c.cy }))];
              let cap;
              for (let i = pts.length - 1; i > 0 && cap === undefined; i--) cap = capDepuis(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
              const libre = game.user.isGM || !(estVehicule(vd) && (!serrureDe(vd).demarre || estDetruit(vd.actor)));
              if (cap !== undefined && libre) {
                let voulu = (((cap - avantDe(vd)) % 360) + 360) % 360;
                const actuel = (((vd.getFlag(MOD, "orient")?.angle ?? 0) % 360) + 360) % 360;
                let lgP = 0; for (let i = 1; i < pts.length; i++) lgP += Math.max(Math.abs(pts[i].x - pts[i - 1].x), Math.abs(pts[i].y - pts[i - 1].y)) / g;
                if (marcheArriere(vd, voulu, actuel, lgP)) voulu = actuel;
                if (voulu !== actuel || !vd.getFlag(MOD, "orient")) await orienter(vd, voulu);
              }
              const snap = (x) => Math.round(x / (g / 2)) * (g / 2);
              const etapes = centres.map(c => ({ x: snap(c.cx - vd.width * g / 2), y: snap(c.cy - vd.height * g / 2) }));
              _teReorient.delete(vd.id);
              if (!vd.isOwner) { ui.notifications.warn(`Tu ne conduis pas ${vd.name} : le MJ doit te le confier.`); return; }
              await vd.move(etapes, { method: movement.method });
            } catch (e) { console.warn("Torg-MJ | conduite", e); }
            finally { _teReorient.delete(vd.id); }
          }, 0);
          return false;
        }
      }
    }
    // les jetons carrés (personnages, créatures) ne tournent pas tout seuls en se déplaçant
    if (!estRect(td)) { if (game.settings.get(MOD, "pasDeRotationAuto")) movement.autoRotate = false; return; }
    if (!actif("orientation")) return;
    const auto = movement.autoRotate;
    movement.autoRotate = false;
    if (auto === false && !game.settings.get("core", "tokenAutoRotate")) return;   // rotation auto désactivée dans le monde : on ne tourne pas non plus
    if (td._teLibre || td._tePercuEnCours || _teReorient.has(td.id)) return;
    // véhicule éteint ou épave : il ne bouge pas, donc il ne tourne pas non plus (les autres garde-fous l'arrêtent)
    if (!game.user.isGM && estVehicule(td) && (!serrureDe(td).demarre || estDetruit(td.actor))) return;
    const wps = [...(movement.passed?.waypoints ?? []), ...(movement.pending?.waypoints ?? [])];
    if (!wps.length && movement.destination) wps.push(movement.destination);
    const pts = [{ x: td.x, y: td.y }, ...wps];
    let cap;
    for (let i = pts.length - 1; i > 0 && cap === undefined; i--) cap = capDepuis(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    if (cap === undefined) return;
    let voulu = (((cap - avantDe(td)) % 360) + 360) % 360;
    const actuel = (((td.getFlag(MOD, "orient")?.angle ?? 0) % 360) + 360) % 360;
    { const gg = td.parent.grid.size; let lgP = 0; for (let i = 1; i < pts.length; i++) lgP += Math.max(Math.abs(pts[i].x - pts[i - 1].x), Math.abs(pts[i].y - pts[i - 1].y)) / gg;
      if (marcheArriere(td, voulu, actuel, lgP)) voulu = actuel; }          // au pas, il recule sans faire demi-tour
    if (voulu === actuel && td.getFlag(MOD, "orient")) return;   // déjà dans le bon sens : on roule tel quel
    // centres des étapes (indépendants de la taille), pour relancer le trajet après le quart de tour
    const g = td.parent.grid.size;
    const centres = wps.filter(p => p).map(p => ({ cx: p.x + (p.width ?? td.width) * g / 2, cy: p.y + (p.height ?? td.height) * g / 2,
      elevation: p.elevation, action: p.action }));
    const opts = { method: movement.method };
    if (operation?.RidingMovement) opts.RidingMovement = true;
    _teReorient.add(td.id);
    setTimeout(async () => {
      try {
        await orienter(td, voulu);
        const snap = (v) => Math.round(v / (g / 2)) * (g / 2);
        const etapesNeuves = centres.map(c => {
          const w = { x: snap(c.cx - td.width * g / 2), y: snap(c.cy - td.height * g / 2) };
          if (c.elevation != null) w.elevation = c.elevation;
          if (c.action) w.action = c.action;
          return w;
        });
        _teReorient.delete(td.id);
        if (etapesNeuves.length) await td.move(etapesNeuves, opts);
      } catch (e) { console.warn("Torg-MJ | orientation avant déplacement", e); }
      finally { _teReorient.delete(td.id); }
    }, 0);
    return false;
  } catch (e) { console.warn("Torg-MJ | préparation du déplacement", e); }
});
/* Foundry tourne le jeton vers sa direction pendant le déplacement ; pour un jeton rectangulaire on retire
   cette rotation (sinon il glisse « tête en bas ») et on l'oriente nous-mêmes, gabarit compris, à l'arrivée. */
Hooks.on("preUpdateToken", (td, changes, options, userId) => {
  if (options?.teOrient || !actif("orientation") || !("rotation" in changes) || !estRect(td)) return;
  // filet de sécurité si une rotation passe quand même : Foundry 0 = vers le bas
  // molette (Maj/Ctrl + molette) : on tourne du même nombre de huitièmes de tour, autour du centre
  if (td._teCap === undefined) {
    let d = Number(changes.rotation) - Number(td.rotation || 0); d = ((d % 360) + 540) % 360 - 180;
    const pas = Math.round(d / 45) * 45 || (d > 0 ? 45 : d < 0 ? -45 : 0);
    td._teCap = (((td.getFlag(MOD, "orient")?.angle ?? 0) + avantDe(td) + pas) % 360 + 360) % 360;
  }
  td._teRotVoulue = changes.rotation;
  delete changes.rotation;
});
/* Taille changée à la main (Ctrl + molette, fiche du jeton) : on retient la nouvelle taille « de base »,
   sinon le prochain déplacement remettrait la taille d'origine. */
Hooks.on("preUpdateToken", (td, changes, options) => {
  if (options?.teOrient || !("width" in changes || "height" in changes)) return;
  const f = td.getFlag(MOD, "orient"); if (!f) return;
  const w = changes.width ?? td.width, h = changes.height ?? td.height;
  const swap = angleBase(f.angle) % 180 !== 0;
  // Taille identique ou simplement inversée (gabarit tourné) : ce n'est pas un changement de taille, on ne touche à rien
  if (f.w0 != null && ((Math.abs(w - f.w0) < 0.01 && Math.abs(h - f.h0) < 0.01) || (Math.abs(w - f.h0) < 0.01 && Math.abs(h - f.w0) < 0.01))) return;
  foundry.utils.setProperty(changes, `flags.${MOD}.orient`, { ...f, w0: swap ? h : w, h0: swap ? w : h });
});
/* mouchard : qui change la taille d'un véhicule orienté, et d'où (pour trouver la cause des tailles qui sautent) */
Hooks.on("preUpdateToken", (td, changes, options, userId) => {
  if (!("width" in changes || "height" in changes) || !td.getFlag(MOD, "orient")) return;
  const pile = (new Error().stack ?? "").split("\n").slice(2, 7).map(l => l.trim().replace(/^at /, "")).join(" ← ");
  td._teDerniereTaille = `${td.width}×${td.height} → ${changes.width ?? td.width}×${changes.height ?? td.height} par ${game.users.get(userId)?.name ?? userId}${options?.teOrient ? " (Torg-MJ)" : ""} via ${pile}`;
});
Hooks.on("updateToken", (td, ch, options, userId) => {
  if (userId !== game.user.id || options?.teOrient || !actif("orientation")) return;
  if (td._teRotVoulue === undefined) return;   // déplacements : le véhicule a déjà tourné avant de rouler
  if (!estRect(td)) return;
  planifierOrient(td);
});

/* ===== 33 ter. Jeton écrasé par un véhicule : marque de pneu ou de sabots sur le jeton =====
   Un personnage sous un véhicule (même hauteur ou plus bas) reçoit une marque ; ceux montés dessus (plus haut) n'en ont pas. */
// « Porteur » : un véhicule, ou une créature-monture (fiche de menace marquée par torg-menaces)
const estPorteur = (a) => a?.type === "vehicle" || !!a?.flags?.["torg-menaces"]?.monture;
const BETES = /cheval|chevaux|dromadaire|chameau|b[œo]euf|tigre|raptor|saure|tric[ée]ratops|lakten|drake|dauphin|marsouin|phoque|uvwe|monture/i;
function vehiculeDessus(tok) {
  if (!canvas?.ready || estPorteur(tok.document.actor)) return null;
  const c = tok.center, el = tok.document.elevation ?? 0;
  return canvas.tokens.placeables.find(v => v !== tok && estPorteur(v.document.actor) && !v.document.hidden
    && (v.document.elevation ?? 0) <= el + 0.01 && (v.document.elevation ?? 0) >= el - 0.01 && v.bounds?.contains(c.x, c.y)) ?? null;
}
const TEX_ECRASE = {};
Hooks.once("canvasReady", async () => {
  for (const k of ["roues", "sabots"]) {
    try { TEX_ECRASE[k] = await foundry.canvas.loadTexture(`modules/${MOD}/icones/ecrase-${k}.webp`); } catch (e) {}
    if (!TEX_ECRASE[k]) try { TEX_ECRASE[k] = await foundry.canvas.loadTexture(`modules/${MOD}/icones/ecrase-${k}.svg`); } catch (e) {}
  }
});
function marqueEcrase(tok) {
  if (!tok || tok.destroyed) return;
  const v = actif("ecrasement") ? vehiculeDessus(tok) : null;
  lienEcrase(tok, v);
  const voulu = v ? (BETES.test(v.document.actor?.name ?? "") ? "sabots" : "roues") : null;
  let sp = tok._teEcrase;
  if (sp && (sp.destroyed || sp.parent !== tok)) { tok._teEcrase = sp = null; }
  if (!voulu) { if (sp) { sp.destroy(); tok._teEcrase = null; } return; }
  if (sp && sp._teType === voulu) { sp.width = tok.w; sp.height = tok.h; return; }
  if (sp) sp.destroy();
  const tex = TEX_ECRASE[voulu]; if (!tex) return;
  sp = new PIXI.Sprite(tex);
  sp._teType = voulu; sp.width = tok.w; sp.height = tok.h; sp.alpha = 0.9; sp.eventMode = "none";
  tok.addChild(sp); tok._teEcrase = sp;
}
/* Main écrasée : un personnage caché sous un véhicule laisse dépasser sa main au bord du véhicule (côté le plus proche),
   avec un petit rond à son portrait. Clic = le sélectionner (puis flèches/WASD pour le sortir), double-clic = sa fiche. */
let TEX_MAIN = null;
Hooks.once("canvasReady", async () => { try { TEX_MAIN = await foundry.canvas.loadTexture(`modules/${MOD}/icones/main-ecrasee.webp`); } catch (e) {} });
function lienEcrase(tok, v) {
  let L = tok._teLien;
  const voir = v && TEX_MAIN && (game.user.isGM || tok.document.isOwner || tok.document.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY) && tok.visible !== false;
  if (!voir) { if (L) { L.destroy({ children: true }); tok._teLien = null; } return; }
  const g = canvas.grid.size, c = tok.center, b = v.bounds;
  const d = { g: c.x - b.left, dr: b.right - c.x, h: c.y - b.top, ba: b.bottom - c.y };
  const min = Math.min(d.g, d.dr, d.h, d.ba), dedans = g * 0.2;
  // point de sortie sur le bord, et rotation pour que la main pointe vers l'extérieur (l'image pointe vers le haut)
  const sortie = min === d.g ? { x: b.left + dedans, y: c.y, rot: -Math.PI / 2 }
    : min === d.dr ? { x: b.right - dedans, y: c.y, rot: Math.PI / 2 }
    : min === d.h ? { x: c.x, y: b.top + dedans, rot: 0 } : { x: c.x, y: b.bottom - dedans, rot: Math.PI };
  if (!L || L.destroyed) {
    L = new PIXI.Container(); L.eventMode = "static"; L.cursor = "pointer";
    const main = L.addChild(new PIXI.Sprite(TEX_MAIN));
    main.anchor.set(0.5, 1);
    const h = g * 1.1; main.height = h; main.width = h * TEX_MAIN.width / TEX_MAIN.height;
    L._main = main;
    // petit portrait au bout des doigts
    const tex = tok.mesh?.texture ?? tok.texture;
    if (tex) {
      const v8 = typeof PIXI.Graphics.prototype.circle === "function", r = g * 0.17;
      const disque = (gr, rayon, couleur) => { if (v8) gr.circle(0, 0, rayon).fill({ color: couleur }); else { gr.beginFill(couleur); gr.drawCircle(0, 0, rayon); gr.endFill(); } };
      const rond = L.addChild(new PIXI.Container()); rond.position.set(0, -h - r * 0.6);
      disque(rond.addChild(new PIXI.Graphics()), r + 3, 0xffd23f);
      const sp = rond.addChild(new PIXI.Sprite(tex)); sp.anchor.set(0.5); sp.width = sp.height = r * 2;
      const masque = rond.addChild(new PIXI.Graphics()); disque(masque, r, 0xffffff); sp.mask = masque;
      L._rond = rond;
    }
    L.hitArea = new PIXI.Rectangle(-g * 0.45, -h - g * 0.4, g * 0.9, h + g * 0.4);
    let dernier = 0;
    L.on("pointerdown", (ev) => {
      ev.stopPropagation();
      const t = canvas.tokens.get(tok.id); if (!t) return;
      const depart = ev.getLocalPosition(canvas.stage);
      let glisse = false, fantome = null;
      const bouger = (e) => {
        const p = e.getLocalPosition(canvas.stage);
        if (!glisse && Math.hypot(p.x - depart.x, p.y - depart.y) > canvas.grid.size * 0.3) {
          if (!t.document.isOwner) return;
          glisse = true; game.tooltip?.deactivate?.();
          fantome = new PIXI.Sprite(t.mesh?.texture ?? t.texture); fantome.anchor.set(0.5); fantome.alpha = 0.6;
          fantome.width = t.w; fantome.height = t.h; canvas.controls.addChild(fantome);
        }
        if (fantome) fantome.position.set(p.x, p.y);
      };
      const lacher = async (e) => {
        canvas.stage.off("pointermove", bouger); canvas.stage.off("pointerup", lacher); canvas.stage.off("pointerupoutside", lacher);
        if (fantome) fantome.destroy();
        if (!glisse) {   // simple clic / double-clic
          if (Date.now() - dernier < 350) { t.actor?.sheet?.render(true); dernier = 0; return; }
          dernier = Date.now(); t.control({ releaseOthers: !ev.shiftKey }); return;
        }
        // s'extraire : le jeton va où on a lâché (aligné sur la grille)
        const p = e.getLocalPosition(canvas.stage), gs = canvas.grid.size, td = t.document;
        const x = Math.round((p.x - td.width * gs / 2) / gs) * gs, y = Math.round((p.y - td.height * gs / 2) / gs) * gs;
        try { await td.update({ x, y }); t.control({ releaseOthers: true }); } catch (err) { ui.notifications.warn("Impossible de déplacer ce personnage."); }
      };
      canvas.stage.on("pointermove", bouger); canvas.stage.on("pointerup", lacher); canvas.stage.on("pointerupoutside", lacher);
    });
    L.on("pointerover", () => game.tooltip?.activate?.(document.body, { text: `${tok.name} est dessous ! (glisser : l'extraire · clic : sélectionner · double-clic : fiche)` }));
    L.on("pointerout", () => game.tooltip?.deactivate?.());
    canvas.controls.addChild(L); tok._teLien = L;
  }
  L.position.set(sortie.x, sortie.y);
  L.rotation = sortie.rot;
  if (L._rond) L._rond.rotation = -sortie.rot;   // le portrait reste droit
}
Hooks.on("destroyToken", (tok) => { if (tok._teLien) { tok._teLien.destroy({ children: true }); tok._teLien = null; } });
Hooks.on("canvasTearDown", () => { for (const t of canvas.tokens?.placeables ?? []) if (t._teLien) { t._teLien.destroy({ children: true }); t._teLien = null; } });
function verifierEcrasements() { if (canvas?.ready) for (const o of canvas.tokens.placeables) if (!estPorteur(o.document.actor)) marqueEcrase(o); }
const verifierEcrasementsPlus = foundry.utils.debounce(verifierEcrasements, 120);
Hooks.on("updateToken", () => verifierEcrasementsPlus());
Hooks.on("deleteToken", () => verifierEcrasementsPlus());
Hooks.on("refreshToken", (tok, flags) => {
  try {
    if (estPorteur(tok.document.actor)) {
      if (flags?.refreshPosition || flags?.refreshSize || flags?.refreshState)
        for (const o of canvas.tokens.placeables) if (o !== tok && !estPorteur(o.document.actor)) marqueEcrase(o);
      return;
    }
    if (flags?.refreshPosition || flags?.refreshSize || flags?.refreshState || tok._teEcrase) marqueEcrase(tok);
  } catch (e) {}
});

/* ===== 34. Traces de combat : sang, impacts, brûlures, givre, magie, débris — et flaque au retrait d'un jeton =====
   Chaque attaque du chat est analysée (côté MJ) : type d'arme / traits du sort, touché ou raté, dommages.
   Les traces sont posées comme des tuiles (natives Foundry) à la fin du round (ou tout de suite, selon le réglage). */
const TRACES_DIR = `modules/${MOD}/traces`;
const TRACES_VAR = { sang: 4, flaque: 3, impact: 4, brulure: 3, foudre: 3, givre: 3, arcane: 3, debris: 3 };
const COULEURS_SANG = {
  rouge: { label: "Sang rouge", hex: "#8a0f0f" }, vert: { label: "Sang vert", hex: "#3d8f1f" },
  marron: { label: "Sang marron", hex: "#5e3714" }, violet: { label: "Sang violet", hex: "#5d2187" },
  jaune: { label: "Sang jaune", hex: "#c9a614" }, informe: { label: "Flaque informe", hex: "#3a3f36" },
  huile: { label: "Huile (machine)", hex: "#161616" }
};
const estMJActif = () => game.user.isGM && (!game.users.activeGM || game.users.activeGM.isSelf);
const auHasard = (a, b) => a + Math.random() * (b - a);
/* Images perso : tout fichier « sang-….png/webp » (etc.) déposé dans Data/torg-donnees/traces remplace les images du module */
const TRACES_PERSO = {};
const texture = (t) => {
  const perso = TRACES_PERSO[t];
  if (perso?.length) return perso[Math.floor(Math.random() * perso.length)];
  if (!TRACES_VAR[t]) return null;
  return `${TRACES_DIR}/${t}-${1 + Math.floor(Math.random() * TRACES_VAR[t])}.webp`;
};
const dispo = (t) => !!(TRACES_PERSO[t]?.length || TRACES_VAR[t]);
Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  try {
    const FP = foundry.applications.apps.FilePicker.implementation;
    const r = await FP.browse("data", "torg-donnees/traces");
    for (const f of r.files ?? []) {
      const nom = decodeURIComponent(f.split("/").pop()).toLowerCase();
      const m = nom.match(/^([a-z]+)[-_ ].*\.(png|webp)$/);
      if (m) (TRACES_PERSO[m[1]] ??= []).push(f);
    }
    if (Object.keys(TRACES_PERSO).length) console.log("Torg-MJ | traces perso :", Object.fromEntries(Object.entries(TRACES_PERSO).map(([k, v]) => [k, v.length])));
  } catch (e) { /* dossier absent : images du module */ }
});

Hooks.once("init", () => {
  game.settings.register(MOD, "tracesMoment", {
    name: "Traces de combat", hint: "Sang, impacts de balles, brûlures, givre, restes de magie et débris laissés sur la carte par les attaques.",
    scope: "world", config: true, type: String, default: "direct",
    choices: { round: "À la fin de chaque round", direct: "Tout de suite après l'attaque", off: "Désactivées" }
  });
  game.settings.register(MOD, "tracesMax", {
    name: "Traces de combat : nombre maximum par scène", hint: "Au-delà, les plus anciennes disparaissent (garde la carte fluide).",
    scope: "world", config: true, type: Number, default: 200, range: { min: 20, max: 600, step: 20 }
  });
});

/* Couleur de sang devinée d'après le nom et la description (tant que le MJ n'en a pas choisi une) */
function couleurDevinee(a) {
  const txt = `${a?.name ?? ""} ${a?.system?.details?.race ?? ""} ${String(a?.system?.details?.description ?? a?.system?.description ?? "").slice(0, 400)}`.toLowerCase();
  if (/robot|droïde|droide|android|cyborg|drone|automate|golem|machine|tank|véhicule|vehicle/.test(txt)) return "huile";
  if (/insect|insecte|scarab|araign|spider|scorpion|fourmi|ant\b|mante|guêpe|wasp|cafard|roach/.test(txt)) return "jaune";
  if (/édinoïde|edeinos|lézard|lizard|reptil|dinosaur|saurien|serpent|snake|gospog|plante|plant|vine|liane|limon|slime|gelée|ooze|crapaud|toad/.test(txt)) return "vert";
  if (/démon|demon|diable|devil|tharkold|techno-démon|ords|horreur|horror|abomination|nosferatu/.test(txt)) return "violet";
  if (/zombie|mort-vivant|undead|momie|mummy|squelette|skeleton|goule|ghoul|cadavre|revenant/.test(txt)) return "marron";
  if (/fantôme|ghost|spectre|wraith|esprit|spirit|élémentaire|elemental|ombre|shadow/.test(txt)) return "informe";
  return "rouge";
}
function couleurSangDe(acteur) {
  if (!acteur) return COULEURS_SANG.rouge.hex;
  if (acteur.type === "vehicle") return COULEURS_SANG.huile.hex;
  const base = acteur.isToken ? (game.actors.get(acteur.id) ?? acteur) : acteur;
  const choisie = COULEURS_SANG[base.getFlag(MOD, "couleurSang")]?.hex;
  return choisie ?? COULEURS_SANG[couleurDevinee(base)].hex;
}
function tuileTrace(scene, type, cx, cy, tailleCases, angleRad = Math.random() * 2 * Math.PI, tint = null, alpha = 0.9) {
  const src = texture(type);
  if (!src) return null;
  const g = scene.grid.size, w = Math.round(tailleCases * g);
  // Foundry v14 : x/y d'une tuile = son CENTRE (texture ancrée au milieu) ; avant : coin haut-gauche
  const auCentre = (game.release?.generation ?? 0) >= 14;
  const d = { texture: { src }, x: Math.round(auCentre ? cx : cx - w / 2), y: Math.round(auCentre ? cy : cy - w / 2), width: w, height: w,
    rotation: Math.round((angleRad * 180) / Math.PI) % 360, alpha, locked: true, flags: { [MOD]: { trace: type, t: Date.now() } } };
  if (tint) d.texture.tint = tint;
  if (type === "fumee") d.elevation = 1;   // flotte au-dessus des jetons, qu'on voit à travers
  return d;
}
function centreJeton(td) {
  const g = td.parent.grid.size;
  return { x: td.x + (td.width * g) / 2, y: td.y + (td.height * g) / 2, r: (Math.max(td.width, td.height) * g) / 2 };
}
const EXPLOSIF = /\bRPG\b|roquette|rocket|bazooka|\bLAW\b|grenade|missile|obus|mortier|mortar|explosi|dynamite|plastic|C-?4\b|torpille|canon\b|howitzer|obusier/i;
function armeDuTest(test) {
  try { const a = test.actor ? fromUuidSync(test.actor) : null; return a?.items?.get?.(test.itemId) ?? null; } catch (e) { return null; }
}
function natureAttaque(test) {
  const tr = new Set(test.attackTraits ?? []);
  const arme = armeDuTest(test);
  const munition = arme?.system?.loadedAmmo ? arme.parent?.items?.get(arme.system.loadedAmmo) : null;
  const texteArme = `${arme?.name ?? ""} ${String(arme?.system?.notes ?? "")} ${String(arme?.system?.description ?? "").slice(0, 300)}`;
  // Zone d'effet : traits du système, munition chargée, ou nom/notes de l'arme (RPG, grenade, roquette…)
  const zone = (munition?.system?.blastRadius && munition.system.blastRadius !== "None") || /zone d.effet|blast/i.test(texteArme);
  if (!([...tr].some(t => /Blast$/.test(t))) && (zone || EXPLOSIF.test(arme?.name ?? ""))) tr.add(/large|étendue|grande/i.test(texteArme) ? "largeBlast" : "mediumBlast");
  const blast = [...tr].some(t => /Blast$/.test(t));
  let n;
  // pouvoirs : seuls ceux qui attaquent laissent des traces ; l'élément se devine aussi au nom (Éclair, Boule de feu…)
  if (test.testType === "power") {
    const s = arme?.system ?? {};
    if (!(s.isAttack || Number(s.damage) > 0 || test.targets?.some(t => t.damage))) return { n: null };
    const nom = `${arme?.name ?? ""}`;
    if (/feu|flamm|fire|incend|br[ûu]l/i.test(nom)) tr.add("fireDamage");
    else if (/[ée]clair|foudre|lightning|[ée]lectr/i.test(nom)) tr.add("lightningDamage");
    else if (/glace|givre|gel|froid|ice|frost/i.test(nom)) tr.add("iceDamage");
  }
  if (tr.has("fireDamage")) n = "feu";
  else if (tr.has("lightningDamage")) n = "foudre";
  else if (tr.has("iceDamage")) n = "givre";
  else if (tr.has("energyDamage") || test.skillName === "energyWeapons") n = "laser";
  else if (test.testType === "power" || ["spell", "miracle", "psionicpower", "arcane", "forceDamage", "psychicDamage"].some(x => tr.has(x))) n = "arcane";
  else if (["firearm", "heavyweapon", "missileweapon"].some(x => tr.has(x)) || ["fireCombat", "heavyWeapons", "missileWeapons"].includes(test.skillName)) n = "tir";
  else n = "melee";
  const lourd = tr.has("heavyweapon") || test.skillName === "heavyWeapons";
  // Rayon en mètres d'après la taille de la zone d'effet (Règles p.123-124 : petite 1 cible, moyenne 3, étendue 5, très étendue 10, très vaste 15)
  const tailleBlast = tr.has("hugeBlast") ? 15 : tr.has("veryLargeBlast") ? 10 : tr.has("largeBlast") ? 5 : tr.has("smallBlast") ? 1 : 3;
  const armeFeu = tr.has("firearm") || tr.has("heavyweapon") || test.skillName === "fireCombat";
  return { n, blast, lourd, armeFeu, tailleBlast, rafale: Number(test.burstModifier) || 0 };
}
const derniereAttaque = new Map();
function tracesDuMessage(msg) {
  const test = msg?.system;
  if (!test || !["attack", "power"].includes(test.testType) || !test.targets?.length) return [];
  const { n, blast, lourd, armeFeu, tailleBlast, rafale } = natureAttaque(test);
  if (!n) return [];
  let douillesFaites = false;
  let attaquant = null;
  try { attaquant = test.actor ? fromUuidSync(test.actor) : null; } catch (e) {}
  const sorties = [];
  for (const t of test.targets) {
    let td = null;
    try { td = t.uuid ? fromUuidSync(t.uuid) : null; } catch (e) {}
    if (td?.documentName !== "Token" || !td.parent) continue;
    const scene = td.parent, g = scene.grid.size, c = centreJeton(td);
    const tokA = attaquant ? (attaquant.isToken ? attaquant.token : scene.tokens.find(x => x.actorId === attaquant.id)) : null;
    const ca = tokA && tokA.parent === scene ? centreJeton(tokA) : null;
    const ang = ca ? Math.atan2(c.y - ca.y, c.x - ca.x) : Math.random() * 2 * Math.PI;
    const m = String(t.actionTotalContent ?? test.actionTotalContent ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
    const touche = m ? Number(m[1]) >= Number(m[2]) : (test.result ?? 0) >= 3;
    const d = String(t.damageSubDescription ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
    const ecart = d ? Number(d[1]) - Number(d[2]) : -99;
    const blesse = touche && ecart >= -5, blessures = ecart >= 5 ? Math.floor(ecart / 5) : 0;
    const cible = t.type === "vehicle" ? "vehicle" : "chair";
    derniereAttaque.set(td.uuid, { n, blast, ang, t: Date.now() });
    const P = (dist, lat = 0) => ({ x: c.x + Math.cos(ang) * dist - Math.sin(ang) * lat, y: c.y + Math.sin(ang) * dist + Math.cos(ang) * lat });
    const ajoute = (type, p, taille, a = Math.random() * 2 * Math.PI, tint = null, alpha = 0.9, extra = null) => {
      const data = tuileTrace(scene, type, p.x, p.y, taille, a, tint, alpha);
      if (!data) return false;
      if (extra) Object.assign(data.flags[MOD], extra);
      sorties.push({ scene, data });
      return true;
    };
    const machine = cible === "vehicle" || /robot|droïde|droide|android|cyborg|drone|golem m[ée]canique|automate/i.test(td.actor?.name ?? "");
    const explosion = (p, rayonM) => {
      const m = Number(scene.grid.distance) || 1;
      const taille = Math.min(14, Math.max(1.5, (2 * rayonM) / m));
      if (!ajoute("cratere", p, taille)) { ajoute("brulure", p, taille); ajoute("debris", p, taille * 0.9); }
      if (Math.random() < 0.5) ajoute(Math.random() < 0.5 ? "briques" : "beton", P(auHasard(-g * 0.6, g * 0.6), auHasard(-g * 0.6, g * 0.6)), taille * 0.5);
      ajoute("fumee", p, taille * 1.1, undefined, null, 0.45, { cycle: "fumee" });
    };
    const sang = () => {
      if (!blesse) return;
      if (machine) {
        if (!ajoute("electronique", P(g * 0.3), 0.8)) ajoute("debris", P(g * 0.2), 1.1);
        if (blessures) ajoute(dispo("huile") ? "huile" : "flaque", P(g * 0.3), 0.7 + 0.2 * blessures, undefined, dispo("huile") ? null : COULEURS_SANG.huile.hex, 0.85);
        return;
      }
      const coul = couleurSangDe(td.actor);
      const v = (x) => x * auHasard(0.85, 1.15);                         // taille variable
      const Pj = (d) => P(d + auHasard(-g * 0.2, g * 0.25), auHasard(-g * 0.35, g * 0.35));   // position variable
      const a = () => ang + auHasard(-0.45, 0.45);                       // direction variable
      if (blessures === 0) {            // choc seul : quelques gouttes
        const nb = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < nb; i++) ajoute("sang", Pj(c.r * auHasard(0.3, 0.9)), v(0.4), a(), coul, 0.85);
      } else if (blessures === 1) {     // une Blessure : une grosse projection
        ajoute("sang", Pj(c.r * 0.5), v(1.15), a(), coul);
      } else {                          // 2 Blessures et plus : grosse tache + flaque (+ chair à 3)
        ajoute("sang", Pj(c.r * 0.6), v(Math.min(2, 1.2 + 0.2 * blessures)), a(), coul);
        ajoute("flaque", Pj(c.r * 0.2), v(Math.min(1.6, 0.6 + 0.3 * blessures)), undefined, coul, 0.9);
        if (blessures >= 3) ajoute("chair", Pj(c.r * 1.1), v(0.6), undefined, coul);
      }
    };
    const element = { feu: "flamme", foudre: "foudre", givre: "givre", laser: "brulure", arcane: "arcane" }[n];
    if (element) {
      const p = touche ? P(0) : P(auHasard(g * 0.6, g * 1.4), auHasard(-g * 0.6, g * 0.6));
      const taille = n === "laser" ? 0.45 : (blast ? 2.4 : 1.3);
      if (n === "feu") {
        // Feu : flammes -> fumée + brûlure au round suivant -> la fumée se dissipe
        if (!ajoute("flamme", p, taille, undefined, null, 0.95, { cycle: "flamme" })) ajoute("brulure", p, taille);
      } else ajoute(element, p, taille, undefined, null, n === "arcane" ? 0.75 : 0.9);
      if (blast) explosion(p, tailleBlast);
      if (n === "laser" && touche) sang();
    } else if (n === "tir") {
      const nb = rafale >= 6 ? 7 : rafale >= 4 ? 5 : rafale >= 2 ? 3 : 1;
      // bouffée de fumée / poussière autour de la cible, dissipée au round suivant
      if (Math.random() < (nb > 1 ? 0.9 : 0.5)) ajoute("fumee", P(auHasard(g * 0.2, g * 0.9), auHasard(-g * 0.4, g * 0.4)), auHasard(1, 1.4) + nb * 0.15, undefined, null, 0.35, { cycle: "fumee" });
      for (let i = 0; i < nb; i++) {
        const rate = !touche || i > 0;
        if (!rate) continue;
        const q = P(auHasard(g * 0.5, g * 1.6), auHasard(-g * 0.8, g * 0.8));
        if (lourd && !blast && ajoute("impactlourd", q, auHasard(0.7, 1))) continue;
        if (Math.random() < 0.12 && ajoute("verre", q, auHasard(0.5, 0.7))) continue;
        ajoute("impact", q, auHasard(0.28, 0.4));
      }
      if (blast) explosion(touche ? P(0) : P(auHasard(g * 0.5, g * 1.5), auHasard(-g * 0.7, g * 0.7)), tailleBlast);
      else if (lourd && touche) ajoute("impactlourd", P(auHasard(-g * 0.2, g * 0.3), auHasard(-g * 0.3, g * 0.3)), auHasard(1, 1.4));
      // douilles à côté du tireur (une fois par attaque)
      if (armeFeu && !blast && ca && !douillesFaites) {
        douillesFaites = true;
        const lat = auHasard(0.3, 0.6) * g * (Math.random() < 0.5 ? -1 : 1);
        ajoute("douilles", { x: ca.x - Math.sin(ang) * lat, y: ca.y + Math.cos(ang) * lat }, 0.4);
      }
      sang();
    } else {
      sang();
    }
  }
  return sorties;
}

/* File d'attente par combat (gardée aussi dans un flag pour survivre à un F5 du MJ) */
const tracesEnAttente = new Map();
let tracesSauvegarde = null;
function combatDeScene(scene) {
  return game.combats.find(c => c.started && c.scene?.id === scene.id) ?? game.combats.find(c => c.started && !c.scene && game.combat?.id === c.id) ?? null;
}
async function poserTraces(liste) {
  const parScene = new Map();
  for (const { sceneId, data } of liste) {
    if (!data) continue;
    if (!parScene.has(sceneId)) parScene.set(sceneId, []);
    parScene.get(sceneId).push(data);
  }
  for (const [sceneId, datas] of parScene) {
    const scene = game.scenes.get(sceneId);
    if (!scene || !datas.length) continue;
    try {
      await scene.createEmbeddedDocuments("Tile", datas);
      console.log(`Torg-MJ | traces de combat : ${datas.length} posée(s) sur ${scene.name}`);
      const max = game.settings.get(MOD, "tracesMax");
      const traces = scene.tiles.filter(t => t.getFlag(MOD, "trace")).sort((a, b) => (a.getFlag(MOD, "t") ?? 0) - (b.getFlag(MOD, "t") ?? 0));
      if (traces.length > max) await scene.deleteEmbeddedDocuments("Tile", traces.slice(0, traces.length - max).map(t => t.id));
    } catch (e) { console.warn("Torg-MJ | traces de combat :", e); }
  }
}
function memoriser(combat) {
  clearTimeout(tracesSauvegarde);
  tracesSauvegarde = setTimeout(() => { try { combat.setFlag(MOD, "traces", tracesEnAttente.get(combat.id) ?? []); } catch (e) {} }, 600);
}
async function cycleFeu(scene) {
  if (!scene) return;
  const flammes = scene.tiles.filter(t => t.getFlag(MOD, "cycle") === "flamme");
  const fumees = scene.tiles.filter(t => t.getFlag(MOD, "cycle") === "fumee");
  if (!flammes.length && !fumees.length) return;
  const nouvelles = [];
  for (const t of flammes) {
    const cx = t.x + t.width / 2, cy = t.y + t.height / 2, cases = t.width / scene.grid.size;
    nouvelles.push({ sceneId: scene.id, data: tuileTrace(scene, "brulure", cx, cy, cases) });
    const f = tuileTrace(scene, "fumee", cx, cy, cases * 1.2, undefined, null, 0.45);
    if (f) { f.flags[MOD].cycle = "fumee"; nouvelles.push({ sceneId: scene.id, data: f }); }
  }
  try { await scene.deleteEmbeddedDocuments("Tile", [...flammes, ...fumees].map(t => t.id)); } catch (e) {}
  if (nouvelles.length) await poserTraces(nouvelles);
}
async function viderFile(combat) {
  const liste = tracesEnAttente.get(combat.id) ?? combat.getFlag(MOD, "traces") ?? [];
  tracesEnAttente.set(combat.id, []);
  if (liste.length) await poserTraces(liste);
  if (game.combats.has(combat.id) && combat.getFlag(MOD, "traces")?.length) try { await combat.setFlag(MOD, "traces", []); } catch (e) {}
}

Hooks.on("createChatMessage", async (msg) => {
  if (!estMJActif() || !actif("traces")) return;
  const mode = game.settings.get(MOD, "tracesMoment");
  if (mode === "off") return;
  let sorties = [];
  try { sorties = tracesDuMessage(msg); } catch (e) { console.warn("Torg-MJ | traces de combat :", e); }
  if (msg?.system?.targets?.length) console.log(`Torg-MJ | traces de combat : jet ${msg.system.testType} → ${sorties.length} trace(s) prévue(s)`);
  if (!sorties.length) return;
  const liste = sorties.map(s => ({ sceneId: s.scene.id, data: s.data }));
  const combat = mode === "round" ? combatDeScene(sorties[0].scene) : null;
  if (!combat) return poserTraces(liste);
  if (!tracesEnAttente.has(combat.id)) tracesEnAttente.set(combat.id, [...(combat.getFlag(MOD, "traces") ?? [])]);
  tracesEnAttente.get(combat.id).push(...liste);
  memoriser(combat);
});
Hooks.on("updateCombat", (combat, changes) => {
  if (!estMJActif() || !("round" in changes)) return;
  (async () => { await cycleFeu(combat.scene ?? canvas?.scene); await viderFile(combat); })();
});
Hooks.on("deleteCombat", (combat) => { if (estMJActif()) viderFile(combat); });

/* Mort : le système Torg pose l'état « dead » ; on laisse des restes selon la dernière arme subie */
async function restesDeMort(actor) {
  const toks = actor.getActiveTokens?.(false, true) ?? [];
  for (const td of toks) {
    const scene = td.parent; if (!scene) continue;
    if (td.getFlag?.(MOD, "mortTraitee")) continue;
    const g = scene.grid.size, c = centreJeton(td);
    const der = derniereAttaque.get(td.uuid) ?? { n: "melee", blast: false, ang: Math.random() * 6.28 };
    const coul = couleurSangDe(td.actor);
    const L = [];
    const pose = (type, dx, dy, taille, tint = null, alpha = 0.92, ang = Math.random() * 6.28) => {
      const d = tuileTrace(scene, type, c.x + dx * g, c.y + dy * g, taille, ang, tint, alpha);
      if (d) { L.push({ sceneId: scene.id, data: d }); return true; } return false;
    };
    const r = () => auHasard(-0.6, 0.6);
    const machine = td.actor?.type === "vehicle" || couleurDevinee(td.actor) === "huile";
    if (machine) {
      pose("ferraille", 0, 0, 1.3) || pose("debris", 0, 0, 1.3);
      pose("electronique", r(), r(), 0.8); pose(dispo("huile") ? "huile" : "flaque", r(), r(), 1.1, dispo("huile") ? null : COULEURS_SANG.huile.hex);
    } else if (der.blast) {                       // explosion : déchiqueté
      pose("flaque", 0, 0, 1.7, coul); pose("sang", r(), r(), 1.6, coul);
      pose("chair", r(), r(), 0.7, coul); pose("chair", r(), r(), 0.6, coul); pose("membre", r() * 1.5, r() * 1.5, 0.9, coul);
    } else if (der.n === "feu") {
      pose("brulure", 0, 0, 1.6); pose("os", r() * 0.4, r() * 0.4, 0.9) || pose("cranes", 0, 0, 0.8); pose("fumee", 0, 0, 1.6, null, 0.6);
    } else if (der.n === "givre") {
      pose("givre", 0, 0, 1.6); pose("flaque", r() * 0.3, r() * 0.3, 0.9, coul, 0.8);
    } else if (der.n === "foudre") {
      pose("foudre", 0, 0, 1.6); pose("brulure", 0, 0, 1.1);
    } else if (der.n === "arcane") {
      pose("arcane", 0, 0, 1.5, null, 0.8); pose("flaque", r() * 0.3, r() * 0.3, 1.1, coul);
    } else if (der.n === "melee") {               // arme blanche : démembrement
      pose("flaque", 0, 0, 1.5, coul); pose("sang", Math.cos(der.ang) * 0.5, Math.sin(der.ang) * 0.5, 1.4, coul, 0.92, der.ang);
      if (Math.random() < 0.6) pose("membre", r() * 1.4, r() * 1.4, 0.9, coul);
    } else {                                     // balles, laser…
      pose("flaque", 0, 0, 1.6, coul); pose("sang", Math.cos(der.ang) * 0.6, Math.sin(der.ang) * 0.6, 1.5, coul, 0.92, der.ang);
      if (Math.random() < 0.5) pose("chair", r(), r(), 0.6, coul);
    }
    if (L.length) await poserTraces(L);
    try { await td.setFlag(MOD, "mortTraitee", true); } catch (e) {}
  }
}
Hooks.on("createActiveEffect", (effet) => {
  if (!estMJActif() || game.settings.get(MOD, "tracesMoment") === "off" || !actif("restesMort")) return;
  if (!effet.statuses?.has?.("dead")) return;
  const actor = effet.parent;
  if (actor instanceof Actor) restesDeMort(actor);
});

/* Effacer les traces d'une scène */
async function effacerTraces(scene) {
  if (!scene) return;
  const ids = scene.tiles.filter(t => t.getFlag(MOD, "trace")).map(t => t.id);
  if (!ids.length) return ui.notifications.info("Aucune trace de combat sur cette scène.");
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Effacer les traces de combat ?", icon: "fa-solid fa-broom" },
    content: `<p>${ids.length} trace(s) (sang, impacts, brûlures, flaques…) seront retirées de <b>${scene.name}</b>.</p>`,
    yes: { label: "Effacer", icon: "fa-solid fa-broom" }, no: { label: "Annuler", default: true }
  });
  if (ok) { await scene.deleteEmbeddedDocuments("Tile", ids); ui.notifications.info(`${ids.length} trace(s) effacée(s).`); }
}
function optionsScenes(_app, options) {
  options.push({
    name: "Effacer les traces de combat", icon: '<i class="fa-solid fa-broom"></i>',
    condition: (li) => game.user.isGM && !!game.scenes.get(idDe(li))?.tiles.some(t => t.getFlag(MOD, "trace")),
    callback: (li) => effacerTraces(game.scenes.get(idDe(li)))
  });
}
Hooks.on("getSceneContextOptions", optionsScenes);
Hooks.on("getSceneDirectoryEntryContext", optionsScenes);
globalThis.TorgTraces = { effacer: (scene = canvas?.scene) => effacerTraces(scene), poser: poserTraces };

/* Bouton du HUD du jeton (clic droit) : retirer en laissant une flaque */
let restesCoches = false;
function typeEpave(acteur) {
  const n = (acteur?.name ?? "").toLowerCase();
  const choix = /tank|char\b|blind[ée]|khepera/.test(n) ? "tank" : /avion|jet|chasseur|planeur|h[ée]lico/.test(n) ? "avion"
    : /camion|truck|bus|fourgon/.test(n) ? "camion" : /moto|scooter/.test(n) ? "moto" : /voiture|car\b|auto|jeep|berline/.test(n) ? (Math.random() < 0.5 ? "voiture" : "voiturecalcinee") : "ferraille";
  return dispo(choix) ? choix : (dispo("ferraille") ? "ferraille" : null);
}
async function retirerAvecFlaque(tokens) {
  restesCoches = false;
  tokens = tokens.filter(t => t?.document?.isOwner);
  if (!tokens.length) return;
  const D = foundry.applications.api.DialogV2;
  const premier = tokens[0].actor;
  const parDefaut = premier?.type === "vehicle" ? "huile" : (premier && (game.actors.get(premier.id) ?? premier).getFlag(MOD, "couleurSang")) || couleurDevinee(premier ? (game.actors.get(premier.id) ?? premier) : null);
  const boutons = Object.entries(COULEURS_SANG).map(([k, v]) => ({ action: k, label: v.label, icon: "fa-solid fa-droplet", default: k === parDefaut }));
  boutons.push({ action: "aucune", label: "Sans trace", icon: "fa-solid fa-ban" });
  const noms = tokens.map(t => t.name).join(", ");
  const choix = await D.wait({
    window: { title: "Retirer de la carte", icon: "fa-solid fa-droplet" },
    classes: ["te-flaque-dialogue"],
    content: `<p>Retirer <b>${noms}</b> de la carte et laisser à sa place :</p>`
      + `<label class="te-note"><input type="checkbox" name="restes"> Laisser aussi des restes (chair, membre ; épave pour un véhicule)</label>`
      + `<p class="te-note">La couleur choisie est retenue pour cette créature (et ses futures blessures).</p>`,
    buttons: boutons,
    render: (_ev, dlg) => {
      const el = dlg.element ?? dlg;
      el.querySelector?.('input[name="restes"]')?.addEventListener("change", (e) => { restesCoches = e.target.checked; });
      for (const [k, v] of Object.entries(COULEURS_SANG)) el.querySelector?.(`[data-action="${k}"] i`)?.style.setProperty("color", v.hex === "#161616" ? "#555" : v.hex);
    },
    rejectClose: false
  }).catch(() => null);
  if (!choix) return;
  const restes = !!document.querySelector('.te-flaque-dialogue input[name="restes"]')?.checked || restesCoches;
  const parScene = new Map();
  for (const t of tokens) {
    const td = t.document, scene = td.parent;
    if (choix !== "aucune") {
      const c = centreJeton(td);
      const taille = Math.max(td.width, td.height) * 1.35;
      if (!parScene.has(scene.id)) parScene.set(scene.id, []);
      const estVehicule = t.actor?.type === "vehicle";
      const epave = estVehicule && restes ? typeEpave(t.actor) : null;
      if (epave) parScene.get(scene.id).push({ sceneId: scene.id, data: tuileTrace(scene, epave, c.x, c.y, Math.max(td.width, td.height) * 1.1, (td.rotation ?? 0) * Math.PI / 180 + Math.PI / 2 * 0) });
      if (!epave || choix === "huile") parScene.get(scene.id).push({ sceneId: scene.id, data: tuileTrace(scene, "flaque", c.x, c.y, taille, undefined, COULEURS_SANG[choix].hex, 0.92) });
      if (restes && !estVehicule) {
        const g = scene.grid.size;
        parScene.get(scene.id).push({ sceneId: scene.id, data: tuileTrace(scene, "chair", c.x + auHasard(-g * 0.4, g * 0.4), c.y + auHasard(-g * 0.4, g * 0.4), 0.7, undefined, COULEURS_SANG[choix].hex) });
        parScene.get(scene.id).push({ sceneId: scene.id, data: tuileTrace(scene, "membre", c.x + auHasard(-g * 0.6, g * 0.6), c.y + auHasard(-g * 0.6, g * 0.6), 0.9, undefined, COULEURS_SANG[choix].hex) });
      }
      const base = t.actor ? (game.actors.get(t.actor.id) ?? t.actor) : null;
      if (base && base.type !== "vehicle" && choix !== "huile") try { await base.setFlag(MOD, "couleurSang", choix); } catch (e) {}
    }
  }
  for (const liste of parScene.values()) await poserTraces(liste);
  // Retirer les combattants puis les jetons
  for (const combat of game.combats) {
    const ids = combat.combatants.filter(cb => tokens.some(t => t.id === cb.tokenId && t.document.parent.id === cb.sceneId)).map(cb => cb.id);
    if (ids.length) try { await combat.deleteEmbeddedDocuments("Combatant", ids); } catch (e) {}
  }
  const parSceneJ = new Map();
  for (const t of tokens) { const s = t.document.parent; if (!parSceneJ.has(s)) parSceneJ.set(s, []); parSceneJ.get(s).push(t.id); }
  for (const [s, ids] of parSceneJ) await s.deleteEmbeddedDocuments("Token", ids);
}
Hooks.on("renderTokenHUD", (hud, html) => {
  if (!game.user.isGM || !actif("flaque")) return;
  const el = html instanceof HTMLElement ? html : html?.[0];
  const col = el?.querySelector(".col.right");
  if (!col || col.querySelector('[data-action="te-flaque"]')) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "control-icon"; b.dataset.action = "te-flaque";
  b.dataset.tooltip = "Retirer en laissant une flaque";
  b.innerHTML = '<i class="fa-solid fa-droplet"></i>';
  b.addEventListener("click", (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const tok = hud.object;
    const lot = canvas.tokens.controlled.includes(tok) ? canvas.tokens.controlled : [tok];
    hud.close?.();
    retirerAvecFlaque(lot);
  });
  col.appendChild(b);
});

/* ===== 35. Rechargement forcé (Maj + clic sur la cible de rechargement) =====
   Le système Torg refuse Maj + clic quand le personnage n'a aucune munition de rechange dans son inventaire.
   Ici, Maj + clic recharge quand même l'arme au maximum (décision du MJ), avec un message dans le chat. */
document.addEventListener("click", async (ev) => {
  if (!ev.shiftKey || !actif("rechargeForcee")) return;
  const bouton = ev.target.closest?.('[data-action="reloadWeapon"]');
  if (!bouton) return;
  const fiche = bouton.closest(".application, .window-app");
  const ligne = bouton.closest("[data-item-id]");
  if (!fiche || !ligne) return;
  const app = foundry.applications.instances?.get(fiche.id) ?? ui.windows?.[fiche.dataset.appid];
  const actor = app?.actor ?? app?.document;
  const arme = actor?.items?.get(ligne.dataset.itemId);
  if (!arme?.system?.ammo || !actor.isOwner) return;
  if (actor.itemTypes?.ammunition?.length) return;            // il a des munitions : le système gère
  ev.preventDefault(); ev.stopImmediatePropagation();
  await arme.update({ "system.ammo.value": arme.system.ammo.max });
  ChatMessage.implementation.create({
    content: `<p><i class="fa-solid fa-rotate"></i> <b>${foundry.utils.escapeHTML(arme.name)}</b> rechargé (${arme.system.ammo.max}) — rechargement forcé, sans munition de rechange.</p>`,
    speaker: ChatMessage.implementation.getSpeaker({ actor })
  });
}, true);

/* ===== 36. Dommages appliqués automatiquement aux menaces et véhicules =====
   Le système n'enlève les points qu'au clic sur « Appliquer les dommages » dans le chat.
   Pour les menaces (et véhicules), le MJ peut les appliquer tout de suite : la mort arrive alors seule
   dès que les Blessures dépassent le maximum (réglage du système « Blessures auto »). Les PJ restent manuels
   (ils peuvent encaisser avec une Possibilité). */
Hooks.once("init", () => {
  game.settings.register(MOD, "degatsAutoMenaces", {
    name: "Appliquer automatiquement les dommages aux menaces",
    hint: "Les chocs et Blessures infligés aux menaces et véhicules sont retirés dès le jet (sans cliquer « Appliquer »). Les PJ restent manuels pour pouvoir encaisser.",
    scope: "world", config: true, type: Boolean, default: true
  });
});
let torgDamageFn = null;
async function fonctionDegats() {
  if (torgDamageFn) return torgDamageFn;
  try { torgDamageFn = (await import(foundry.utils.getRoute("systems/torgeternity/module/torgchecks.js"))).torgDamage; } catch (e) { console.warn("Torg-MJ | dommages auto : fonction du système introuvable", e); }
  return torgDamageFn;
}
const degatsFaits = new Set();
Hooks.on("createChatMessage", async (msg) => {
  if (!estMJActif() || !game.settings.get(MOD, "degatsAutoMenaces")) return;
  const test = msg.system;
  if (!test?.targets?.length || !["attack", "power"].includes(test.testType) || degatsFaits.has(msg.id)) return;
  if (!test.targets.some(t => t.showApplyDamage && ["threat", "vehicle"].includes(t.type))) return;
  degatsFaits.add(msg.id);
  const torgDamage = await fonctionDegats();
  if (!torgDamage) return;
  const cibles = foundry.utils.deepClone(test.targets);
  let fait = false;
  for (const t of cibles) {
    if (!t.showApplyDamage || !["threat", "vehicle"].includes(t.type)) continue;
    let actor = null;
    try { actor = fromUuidSync(t.uuid)?.actor ?? fromUuidSync(t.actorUuid); } catch (e) {}
    if (!actor) continue;
    const d = torgDamage(t.damage, t.adjustedToughness, { attackTraits: test.attackTraits, defenseTraits: t.defenseTraits, soakWounds: t.soakWounds });
    if (!(d.shocks || d.wounds)) continue;
    try {
      await actor.applyDamages(d.shocks, d.wounds, { nonLethal: test.attackTraits?.includes("nonLethal"), wounding: test.attackTraits?.includes("wounding") });
      t.showApplyDamage = false; t.showBD = false; fait = true;
    } catch (e) { console.warn("Torg-MJ | dommages auto", e); }
  }
  if (fait) try { await msg.update({ "system.targets": cibles }); } catch (e) {}
});

/* ===== 37. Mode mini de la fiche (combat) =====
   Bouton dans l'en-tête de la fiche de PJ : ne garde que nom, cartes, Blessures, Choc, Possibilités,
   défenses, attaques, compétences d'interaction, atouts, et les sorts / miracles / pouvoirs du personnage. Mémorisé par fiche et par joueur. */
function estMini(actor) { return !!game.user.getFlag(MOD, "fichesMini")?.[actor.id]; }
async function basculerMini(app) {
  const a = app.document ?? app.actor; if (!a) return;
  const etat = { ...(game.user.getFlag(MOD, "fichesMini") ?? {}) };
  etat[a.id] = !etat[a.id];
  await game.user.setFlag(MOD, "fichesMini", etat);
  appliquerMini(app, true);
}
function appliquerMini(app, redimensionner = false) {
  const a = app.document ?? app.actor; const el = app.element;
  if (!a || !el) return;
  const mini = estMini(a);
  el.classList.toggle("te-mini", mini);
  if (mini) {
    try { if (el.querySelector('[data-group="primary"][data-tab="stats"]')) Promise.resolve(app.changeTab?.("stats", "primary")).catch(() => {}); } catch (e) {}
    if (redimensionner) app.setPosition({ width: 430, height: Math.min(780, window.innerHeight - 60) });
  } else if (redimensionner) app.setPosition({ width: 900, height: Math.min(900, window.innerHeight - 40) });
}
Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const a = app.document ?? app.actor;
  if (!(a instanceof Actor) || a.type !== "stormknight" || !Array.isArray(controls)) return;
  if (controls.some(c => c.action === "teMini")) return;
  if (!actif("modeMini")) return;
  controls.push({ action: "teMini", icon: "fa-solid fa-down-left-and-up-right-to-center", label: "Mode mini / grand (combat)", onClick: () => basculerMini(app) });
});
Hooks.on("renderActorSheetV2", (app) => {
  const a = app.document; if (a?.type !== "stormknight" || !actif("modeMini")) return;
  appliquerMini(app);
  const el = app.element;
  if (el && !el.querySelector(".te-mini-bouton")) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "header-control icon fa-solid fa-down-left-and-up-right-to-center te-mini-bouton";
    b.dataset.tooltip = "Mode mini / grand (combat)";
    b.addEventListener("click", (ev) => { ev.preventDefault(); basculerMini(app); });
    el.querySelector(".window-header .window-title")?.after(b);
  }
});

/* ===== 38. Journal de combat (façon Fantasy Grounds) =====
   Fenêtre flottante, déplaçable et redimensionnable, qui résume chaque jet du chat :
   qui, quoi, contre qui, total, résultat, relances / Possibilités / cartes, dommages.
   Les joueurs ne voient pas la défense d'une menace tant qu'ils ne l'ont pas découverte (carte de menace). */
Hooks.once("init", () => {
  game.settings.register(MOD, "journalAuto", {
    name: "Journal de combat : ouvrir au début d'un combat",
    hint: "La fenêtre du journal de combat s'ouvre toute seule quand un combat commence (Maj+J pour l'ouvrir/fermer).",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "journalPos", { scope: "client", config: false, type: Object, default: {} });
  game.keybindings.register(MOD, "journalCombat", {
    name: "Ouvrir / fermer le journal de combat", editable: [{ key: "KeyJ", modifiers: ["Shift"] }],
    onDown: () => { JC.basculer(); return true; }
  });
});
const JC = {
  el: null, max: 60,
  defConnue(t, cle) {
    if (game.user.isGM || t.type !== "threat" || !game.settings.get(MOD, "cacherDefensesMenaces")) return true;
    const a = acteurDeBase(t.actorUuid); const k = a?.getFlag(MOD, "connu")?.[cle];
    return !!k && k.min != null && k.max != null && k.min >= k.max;
  },
  esc: (t) => foundry.utils.escapeHTML(String(t ?? "")),
  /* Modificateurs du jet : une ligne repliée (total), le détail au clic (texte préparé par le système Torg) */
  detailModifs(T) {
    const m = Number(T.modifiers); const txt = String(T.modifierText ?? "");
    if (!m && !txt) return "";
    const brut = txt.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
    const lignes = brut.split("\n").map(x => x.trim()).filter(Boolean);
    const ajuste = lignes.some(l => /^Ajustement/i.test(l));
    const cls = m < 0 ? "neg" : m > 0 ? "pos" : "";
    return `<details class="te-jc-mod"><summary>modif. <b class="${cls}">${m > 0 ? "+" : ""}${m || 0}</b>${ajuste ? ' <span data-tooltip="Ajustement saisi à la main">✎</span>' : ""}</summary>
      <div>${lignes.map(l => JC.esc(l)).join(" · ") || "—"}</div></details>`;
  },
  estEntree: (m) => !!(m.system?.testType || m.getFlag?.(MOD, "impact")),
  ligneImpact(msg, I) {
    const esc = JC.esc, qui = msg.speaker?.alias || "?";
    const heure = new Date(msg.timestamp).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    return `<div class="te-jc-entree te-jc-impact" data-id="${msg.id}">
      <div class="te-jc-tete"><span class="te-jc-heure">${heure}</span> <i class="fa-solid fa-car-burst"></i> <b>${esc(qui)}</b> ${esc(I.titre)}
        <span class="te-jc-res ${esc(I.classe)}">${esc(I.issue)}</span></div>
      ${(I.details ?? []).map(d => `<div class="te-jc-cible"><span class="te-jc-fleche">→</span> ${esc(d)}</div>`).join("")}</div>`;
  },
  ligne(msg) {
    if (!msg.visible) return null;
    const I = msg.getFlag?.(MOD, "impact"); if (I) return JC.ligneImpact(msg, I);
    const T = msg.system; if (!T?.testType) return null;
    const esc = JC.esc;
    const qui = msg.speaker?.alias || msg.alias || game.users.get(msg.author?.id ?? msg.user)?.name || "?";
    const quoi = T.chatTitle || T.skillName || T.testType;
    const heure = new Date(msg.timestamp).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const res = Number(T.result ?? 0);
    const classe = { 1: "mishap", 2: "echec", 3: "standard", 4: "bon", 5: "specta" }[res] ?? "echec";
    const extras = [];
    if (Number(T.possibilityTotal)) extras.push(`<span class="te-jc-poss" data-tooltip="Possibilité dépensée">◆ Possibilité</span>`);
    if (Number(T.upTotal)) extras.push(`<span data-tooltip="Carte Plus Un !">▲ Up</span>`);
    if (Number(T.heroTotal) || Number(T.dramaTotal)) extras.push(`<span data-tooltip="Carte Héros / Drame">★ Carte</span>`);
    const des = Array.isArray(T.diceList) ? T.diceList : null;
    if (des && des.length > 1) extras.push(`<span data-tooltip="Relances du dé : ${esc(des.join(" + "))}">⟳ ${des.length - 1} relance${des.length > 2 ? "s" : ""}</span>`);
    if (Number(T.rollTotal) === 1) extras.push(`<span class="te-jc-mishap">Désastre (1)</span>`);
    const cibles = (T.targets ?? []).filter(t => !t.dummyTarget);
    const cle = cleDefense(T.DNDescriptor);
    const lignesCibles = cibles.map(t => {
      const m = String(t.actionTotalContent ?? T.actionTotalContent ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
      const tot = m ? m[1] : "", nd = m ? m[2] : "";
      const touche = m ? Number(tot) >= Number(nd) : null;
      const ndVu = !cle || JC.defConnue(t, cle) ? nd : "?";
      const d = String(t.damageSubDescription ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
      const resVu = d ? (JC.defConnue(t, "toughness") ? d[2] : "?") : "";
      const degats = t.damageDescription ? `<span class="te-jc-deg">${esc(t.damageDescription)}</span>` : (d && touche ? `<span class="te-jc-rien">aucun dommage</span>` : "");
      const appli = d && t.showApplyDamage === false && touche ? ` <i class="fa-solid fa-check" data-tooltip="Dommages appliqués"></i>` : "";
      return `<div class="te-jc-cible ${t.type === "threat" ? "menace" : "allie"}">
        <span class="te-jc-fleche">→</span> <b>${esc(t.targetName ?? "?")}</b>
        ${m ? `<span class="te-jc-tot">${tot} vs ${ndVu}</span> <span class="te-jc-${touche ? "ok" : "ko"}">${touche ? "touché" : "raté"}</span>` : ""}
        ${d ? `<span class="te-jc-dom" data-tooltip="Dommages contre Résistance">💥 ${d[1]} vs ${resVu}</span>` : ""} ${degats}${appli}</div>`;
    }).join("");
    const sansCible = !cibles.length ? (() => {
      const m = String(T.actionTotalContent ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
      return m ? `<span class="te-jc-tot">${m[1]} vs ${m[2]}</span>` : "";
    })() : "";
    const camp = msg.speaker?.actor && game.actors.get(msg.speaker.actor)?.type === "stormknight" ? "pj" : "pnj";
    return `<div class="te-jc-entree" data-id="${msg.id}">
      <div class="te-jc-tete"><span class="te-jc-heure">${heure}</span> <b class="te-jc-${camp}">${esc(qui)}</b> — ${esc(quoi)} ${sansCible}
        ${T.resultText ? `<span class="te-jc-res ${classe}">${esc(T.resultText)}</span>` : ""}</div>
      ${extras.length ? `<div class="te-jc-extras">${extras.join(" ")}</div>` : ""}
      ${JC.detailModifs(T)}
      ${lignesCibles}</div>`;
  },
  /* Fenêtre Foundry standard (ApplicationV2) : déplaçable, redimensionnable, et détachable sur un autre écran
     (bouton « Détacher » de Foundry 14). JC.el = la fenêtre ; on cherche toujours la liste DEDANS (pas dans document),
     pour que ça marche aussi quand la fenêtre est dans une autre fenêtre du navigateur. */
  app: null,
  estOuvert: () => !!JC.app?.rendered,
  construire() { if (!JC.app) JC.app = new JournalCombatApp(); return JC.app; },
  memoriser: foundry.utils.debounce(() => {
    const p = JC.app?.position; if (!JC.estOuvert() || !p || JC.app.window?.windowId || JC.app.element?.classList.contains("te-plein-ecran-on")) return;   // détachée : on garde la place dans Foundry
    game.settings.set(MOD, "journalPos", { left: p.left, top: p.top, width: p.width, height: p.height });
  }, 400),
  videApres: 0,
  remplir() {
    const liste = JC.el?.querySelector(".te-jc-liste"); if (!liste) return;
    const msgs = game.messages.contents.filter(m => JC.estEntree(m) && m.timestamp > JC.videApres).slice(-JC.max);
    liste.innerHTML = msgs.map(m => JC.ligne(m)).filter(Boolean).join("");
    liste.scrollTop = liste.scrollHeight;
  },
  maj(msg) {
    if (!JC.estOuvert() || !JC.estEntree(msg)) return;
    const liste = JC.el?.querySelector(".te-jc-liste"); if (!liste) return;
    const html = JC.ligne(msg); if (!html) return;
    const ancien = liste.querySelector(`[data-id="${msg.id}"]`);
    const bas = liste.scrollHeight - liste.scrollTop - liste.clientHeight < 30;
    if (ancien) ancien.outerHTML = html; else liste.insertAdjacentHTML("beforeend", html);
    while (liste.children.length > JC.max) liste.firstElementChild.remove();
    if (bas || !ancien) liste.scrollTop = liste.scrollHeight;
  },
  async ouvrir() {
    const app = JC.construire();
    if (!app.rendered) {
      const pos = game.settings.get(MOD, "journalPos") ?? {};
      await app.render({ force: true, position: { left: pos.left ?? 60, top: pos.top ?? Math.max(60, window.innerHeight - 560), width: pos.width ?? 470, height: pos.height ?? 380 } });
    } else app.bringToFront?.();
    JC.el = app.element; JC.remplir();
  },
  fermer() { JC.app?.close(); },
  basculer() { if (!actif("journal")) return ui.notifications.info("Journal de combat désactivé (Fonctions Torg-MJ)."); JC.estOuvert() ? JC.fermer() : JC.ouvrir(); }
};
class JournalCombatApp extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "te-journal-combat", classes: ["te-jc-app"],
    window: { title: "Journal de combat", icon: "fa-solid fa-scroll", resizable: true,
      controls: [{ action: "vider", icon: "fa-solid fa-broom", label: "Vider l'affichage (le chat n'est pas touché)" }] },
    position: { width: 470, height: 380 },
    actions: { vider: function () { const l = this.element?.querySelector(".te-jc-liste"); if (l) l.innerHTML = ""; JC.videApres = Date.now(); } }
  };
  async _renderHTML() { const d = document.createElement("div"); d.className = "te-jc-liste"; return d; }
  _replaceHTML(result, content) { if (!content.querySelector(".te-jc-liste")) content.replaceChildren(result); JC.el = this.element; }
  setPosition(position) { const r = super.setPosition(position); JC.memoriser(); return r; }
  _onClose(options) { super._onClose?.(options); JC.el = null; }
}
globalThis.TorgJournalCombat = JC;
Hooks.on("createChatMessage", (m) => setTimeout(() => JC.maj(m), 50));
Hooks.on("updateChatMessage", (m) => JC.maj(m));
Hooks.on("deleteChatMessage", (m) => JC.el?.querySelector(`[data-id="${m.id}"]`)?.remove());
Hooks.on("updateActor", (a, ch) => { if (foundry.utils.hasProperty(ch, `flags.${MOD}.connu`) && JC.estOuvert()) JC.remplir(); });
Hooks.on("updateCombat", (c, ch) => { if (ch.round === 1 && actif("journal") && game.settings.get(MOD, "journalAuto")) JC.ouvrir(); });
Hooks.on("combatStart", () => { if (actif("journal") && game.settings.get(MOD, "journalAuto")) JC.ouvrir(); });

/* ===== 39. Barre de nettoyage du MJ, accrochée au coin haut-gauche de la carte =====
   💧 taches de sang · 💥 traces de combat · 💀 corps · 🧹 tout. Clic = scène affichée ; Maj + clic = toutes les scènes. */
const TYPES_SANG = new Set(["sang", "flaque", "chair", "membre", "mucus", "griffe"]);
const estSang = (t) => TYPES_SANG.has(t.getFlag(MOD, "trace"));
function corpsDe(scene) {
  return scene.tokens.filter(td => {
    const a = td.actor; if (!a || a.type === "stormknight") return false;
    const vaincu = game.combats.some(c => c.combatants.some(cb => cb.tokenId === td.id && cb.sceneId === scene.id && cb.defeated));
    return a.statuses?.has?.("dead") || vaincu;
  });
}
const CHOIX_NETTOYAGE = {
  sang: { titre: "Effacer les taches de sang", tuiles: (t) => estSang(t), corps: false },
  traces: { titre: "Effacer les traces de combat (impacts, brûlures, cratères, fumée, débris…)", tuiles: (t) => !estSang(t), corps: false },
  corps: { titre: "Retirer les corps (menaces mortes ou vaincues)", tuiles: null, corps: true },
  tout: { titre: "Tout effacer (sang, traces et corps)", tuiles: () => true, corps: true }
};
async function nettoyer(quoi, partout, { confirmer = true } = {}) {
  const C = CHOIX_NETTOYAGE[quoi] ?? CHOIX_NETTOYAGE.tout;
  const scenes = partout ? [...game.scenes] : (canvas?.scene ? [canvas.scene] : []);
  const tuilesDe = (sc) => C.tuiles ? sc.tiles.filter(t => t.getFlag(MOD, "trace") && C.tuiles(t)) : [];
  let nT = 0, nC = 0;
  for (const sc of scenes) { nT += tuilesDe(sc).length; if (C.corps) nC += corpsDe(sc).length; }
  if (!nT && !nC) return ui.notifications.info("Rien à nettoyer" + (partout ? " sur aucune scène." : " sur cette scène."));
  const ok = !confirmer || await foundry.applications.api.DialogV2.confirm({
    window: { title: C.titre + " ?", icon: "fa-solid fa-broom" },
    content: `<p>${partout ? "<b>Toutes les scènes</b>" : `Scène <b>${foundry.utils.escapeHTML(canvas.scene.name)}</b>`} :</p><ul>
      ${C.tuiles ? `<li>${nT} trace(s) au sol</li>` : ""}${C.corps ? `<li>${nC} corps, retirés aussi du combat</li>` : ""}</ul>
      <p class="te-note">Les PJ et tes tuiles de décor ne sont jamais touchés.</p>`,
    yes: { label: "Effacer", icon: "fa-solid fa-broom" }, no: { label: "Annuler", default: true }
  });
  if (!ok) return;
  for (const sc of scenes) {
    const ids = tuilesDe(sc).map(t => t.id);
    if (ids.length) await sc.deleteEmbeddedDocuments("Tile", ids);
    if (C.corps) {
      const corps = corpsDe(sc); if (!corps.length) continue;
      for (const c of game.combats) {
        const cids = c.combatants.filter(cb => cb.sceneId === sc.id && corps.some(td => td.id === cb.tokenId)).map(cb => cb.id);
        if (cids.length) try { await c.deleteEmbeddedDocuments("Combatant", cids); } catch (e) {}
      }
      await sc.deleteEmbeddedDocuments("Token", corps.map(td => td.id));
    }
  }
  ui.notifications.info(`Effacé : ${[nT ? `${nT} trace(s)` : "", nC ? `${nC} corps` : ""].filter(Boolean).join(" et ")}.`);
}
function placerNettoyage() {
  const b = document.getElementById("te-nettoyage");
  if (!b) return;
  if (!canvas?.ready || !canvas.scene) { b.style.display = "none"; return; }
  b.style.display = "";
  const r = canvas.dimensions.sceneRect;
  const p = canvas.stage.worldTransform.apply(new PIXI.Point(r.x, r.y));
  const cv = canvas.app.view.getBoundingClientRect();
  const gauche = Math.round((document.getElementById("scene-controls")?.getBoundingClientRect().right ?? 50) + 6);
  const nav = ui.nav?.element ?? document.getElementById("scene-navigation") ?? document.getElementById("navigation");
  const navVisible = nav && nav.offsetParent !== null && getComputedStyle(nav).display !== "none";
  const haut = Math.round((navVisible ? nav.getBoundingClientRect().bottom : 8) + 6);   // sous la barre de navigation des scènes (Foundry 14 : #scene-navigation)
  const x = Math.min(Math.max(cv.left + p.x + 6, gauche), window.innerWidth - b.offsetWidth - 320);
  const y = Math.min(Math.max(cv.top + p.y + 6, haut), window.innerHeight - 60);
  b.style.left = `${x}px`; b.style.top = `${y}px`;
}
function barreNettoyage() {
  if (!game.user.isGM || !actif("nettoyage") || document.getElementById("te-nettoyage")) return;
  const b = document.createElement("div");
  b.id = "te-nettoyage";
  const btn = (quoi, icone) => {
    const e = document.createElement("button"); e.type = "button";
    e.innerHTML = `<i class="fa-solid ${icone}"></i>`;
    e.dataset.tooltip = `${CHOIX_NETTOYAGE[quoi].titre}<br><small>Maj + clic : toutes les scènes</small>`;
    e.addEventListener("click", (ev) => nettoyer(quoi, ev.shiftKey));
    return e;
  };
  b.append(btn("sang", "fa-droplet-slash"), btn("traces", "fa-burst"), btn("corps", "fa-skull-crossbones"), btn("tout", "fa-broom"));
  {
    const u = document.createElement("button"); u.type = "button"; u.id = "te-annuler";
    u.innerHTML = `<i class="fa-solid fa-rotate-left"></i><span></span>`;
    u.addEventListener("click", () => annulerDerniere());
    b.append(u); setTimeout(majBoutonAnnuler, 0);
  }
  if (game.settings.get(MOD, "desForces")) {
    const d = document.createElement("button"); d.type = "button"; d.id = "te-de-force";
    d.innerHTML = `<i class="fa-solid fa-dice-d20"></i>`;
    d.addEventListener("click", () => armerDeForce());
    b.append(d); majBoutonDe();
  }
  document.body.appendChild(b);
  placerNettoyage();
}
Hooks.once("ready", () => setTimeout(barreNettoyage, 500));
Hooks.on("canvasPan", () => placerNettoyage());
Hooks.on("canvasReady", () => setTimeout(placerNettoyage, 50));
Hooks.on("collapseSidebar", () => setTimeout(placerNettoyage, 300));
window.addEventListener("resize", () => placerNettoyage());
globalThis.TorgNettoyer = nettoyer;

/* ===== 40. Monter / descendre (avec le module Rideable) =====
   Clic droit sur un personnage : « Monter dans… » (véhicules et montures proches) ou « Descendre ».
   Clic droit sur un véhicule : « Faire descendre tout le monde ».
   Au premier lancement, active dans Rideable « monter à l'entrée » et « les passagers tournent avec le véhicule ». */
Hooks.once("init", () => {
  game.settings.register(MOD, "rideableRegle", { scope: "world", config: false, type: Boolean, default: false });
});
const RIDE = () => (game.modules.get("Rideable")?.active ? game.Rideable : null);
const RIDE_API = () => game.modules.get("Rideable")?.api?.RideableFlags;
Hooks.once("ready", async () => {
  if (!estMJActif() || !RIDE() || game.settings.get(MOD, "rideableRegle")) return;
  try {
    await game.settings.set("Rideable", "allowMountingonEntering", true);
    await game.settings.set("Rideable", "RiderRotation", true);
    await game.settings.set(MOD, "rideableRegle", true);
    ui.notifications.info("Rideable réglé : on monte en posant son jeton sur un véhicule, et les passagers tournent avec lui.");
  } catch (e) { console.warn("Torg-MJ | réglage Rideable", e); }
});
function vehiculesProches(tok) {
  const g = canvas.grid.size, c = tok.center;
  return canvas.tokens.placeables.filter(v => v !== tok && estPorteur(v.document.actor) && !v.document.hidden)
    .map(v => { const b = v.bounds; const dx = Math.max(b.left - c.x, 0, c.x - b.right), dy = Math.max(b.top - c.y, 0, c.y - b.bottom); return { v, d: Math.hypot(dx, dy) / g }; })
    .filter(x => x.d <= 3).sort((a, b) => a.d - b.d).map(x => x.v);
}
async function monterDans(tokens) {
  const R = RIDE(); if (!R) return ui.notifications.warn("Le module Rideable n'est pas activé.");
  const proches = vehiculesProches(tokens[0]);
  if (!proches.length) return ui.notifications.info("Aucun véhicule ni monture à moins de 3 cases.");
  let cible = proches[0];
  if (proches.length > 1) {
    const choix = await foundry.applications.api.DialogV2.wait({
      window: { title: "Monter dans…", icon: "fa-solid fa-horse" },
      content: `<p>Choisis le véhicule ou la monture :</p>`,
      buttons: proches.slice(0, 8).map((v, i) => ({ action: String(i), label: v.name, default: i === 0 })),
      rejectClose: false
    }).catch(() => null);
    if (choix == null) return;
    cible = proches[Number(choix)];
  }
  const places = RIDE_API()?.TokenRidingSpaceleft?.(cible.document);
  if (places !== undefined && places < tokens.length) ui.notifications.warn(`${cible.name} : plus que ${Math.max(0, places)} place(s).`);
  await R.Mount(tokens.map(t => t.document), cible.document);
}
Hooks.on("renderTokenHUD", (hud, html) => {
  const R = RIDE(); if (!R || !actif("monter")) return;
  const tok = hud.object; const td = tok?.document; if (!td?.isOwner) return;
  const el = html instanceof HTMLElement ? html : html?.[0];
  const col = el?.querySelector(".col.left"); if (!col || col.querySelector('[data-action="te-monter"]')) return;
  const F = RIDE_API();
  const bouton = (action, icone, titre, fn) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "control-icon"; b.dataset.action = action;
    b.dataset.tooltip = titre; b.innerHTML = `<i class="fa-solid ${icone}"></i>`;
    b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); hud.close?.(); fn(); });
    col.appendChild(b);
  };
  const lot = canvas.tokens.controlled.includes(tok) ? canvas.tokens.controlled : [tok];
  if (estPorteur(td.actor)) {
    const passagers = F?.RiderCount?.(td) ?? 0;
    if (passagers) bouton("te-monter", "fa-person-walking-arrow-right", `Faire descendre tout le monde (${passagers})`, () => R.UnMountallRiders(td));
    // une monture ou un véhicule « monté » sur un autre (ex. un lakten posé sous un dromadaire) : on peut le détacher
    if (F?.isRider?.(td)) bouton("te-descendre", "fa-link-slash", "Détacher de ce qui le porte", () => R.UnMount([td]));
  } else if (F?.isRider?.(td)) {
    bouton("te-monter", "fa-person-walking-arrow-right", "Descendre", () => R.UnMount(lot.map(t => t.document)));
  } else {
    bouton("te-monter", "fa-horse", "Monter dans un véhicule ou sur une monture proche", () => monterDans(lot));
  }
});

/* ===== 41. Écran « Fonctions Torg-MJ » : activer / désactiver chaque outil =====
   Si quelque chose se comporte mal en jeu, on décoche la fonction ici (sans toucher au reste) et on recharge. */
const FONCTIONS_TORG = [
  ["Fiches et personnages", [
    ["enteteJeton", "Jeton à glisser et « entrer dans le combat » dans l'en-tête des fiches"],
    ["apparence", "« Mon apparence » (clic droit sur le jeton de l'en-tête)"],
    ["portraitPied", "Bouton portrait en pied"],
    ["modeMini", "Mode mini de la fiche de PJ"],
    ["rechargeForcee", "Rechargement forcé (Maj + clic) sans munitions"],
    ["choixHeros", "Choix du héros parmi les pré-tirés : fenêtre « Choisis ton héros » à la connexion d'un joueur sans personnage, /heros, et onglet Acteurs des joueurs réduit aux pré-tirés pendant le scénario"]]],
  ["Menaces", [
    ["carteMenace", "Carte de menace flottante (boutons dans l'en-tête des menaces)"],
    ["demandeCarte", "Les joueurs peuvent demander la carte d'une menace (double-clic sur son jeton, accord du MJ une fois par scène)"],
    ["connaissance", "Connaissance progressive des défenses (Observation, Analyse d'indices, attaques)"]]],
  ["Combat", [
    ["journal", "Journal de combat (Maj+J)"],
    ["traces", "Traces de combat (sang, impacts, brûlures, cratères…)"],
    ["restesMort", "Restes à la mort selon l'arme"],
    ["flaque", "Bouton « retirer en laissant une flaque » (clic droit sur un jeton)"],
    ["nettoyage", "Barre de nettoyage du MJ sur la carte"],
    ["auras", "Auras autour des jetons (bonus, malus, concentration, déconnexion)"],
    ["animations", "Animations d'attaque et de sort (Sequencer + JB2A)"],
    ["sons", "Sons d'attaque, de sort et de collision (torg-donnees/sons/armes)"],
    ["contradiction", "Effet noir et blanc qui tremble lors d'une déconnexion"]]],
  ["Véhicules, montures et vol", [
    ["orientation", "Gabarit qui pivote avec les véhicules (déplacement, Maj + molette)"],
    ["ecrasement", "Marque d'écrasement et main qui dépasse"],
    ["monter", "Boutons Monter / Descendre (Rideable)"],
    ["percussion", "Véhicules : enfoncer un mur (bouton et passage à travers un mur)"],
    ["ombreVol", "Ombre au sol sous les jetons en altitude"],
    ["ailesVol", "Petites ailes animées au-dessus de l'altitude d'un jeton qui vole"],
    ["survol", "Anneau tournant et icône « survolé » sous un jeton qui vole au-dessus"]]],
  ["Interface", [
    ["selection", "Vignettes des jetons sélectionnés (clic : garder celui-là ; Ctrl + clic : le retirer)"],
    ["annuler", "Bouton « Annuler » du MJ (jusqu'à 3 actions)"],
    ["configScene", "Bouton ⚙ « Régler la scène » dans les outils Jetons + raccourci Maj+C"],
    ["grilleAuto", "Nouvelle scène : grille carrée en mètres réglée d'office"],
    ["remonteeErreurs", "Messages d'erreur des joueurs copiés au MJ (chuchotement, une fois par message)"],
    ["verifEcran", "Vérifier la taille de la fenêtre des joueurs à la connexion (conseils + MJ prévenu)"],
    ["tuto", "Tuto de la première heure des joueurs (🎓 Tuto) et bouton « 🆘 Où est… ? »"],
    ["modeSimple", "Mode simple des joueurs : barre de droite réduite à Chat, Combat, Acteurs, Journal, Playlists, Paramètres (la barre de Macros reste visible) ; outils de gauche réduits à Jetons et mesure (chaque joueur peut le décocher pour lui)"],
    ["rappelsTour", "Rappels « C'est à toi » pendant les 2 premiers rounds de combat de chaque joueur, puis un dernier rappel court (réactivables par 🆘)"],
    ["sceneEssai", "Bouton « Remettre la scène d'essai » dans les outils Jetons (MJ) + macro"],
    ["ecranEtat", "Écran qui réagit à l'état du héros (bord rouge chez le joueur blessé, bref flash quand un PJ prend une Blessure)"],
    ["pleinEcran", "Bouton « Plein écran » dans l'en-tête des fenêtres (MJ) : toute la fenêtre du navigateur, par-dessus la barre de macros"]]]
];
class FonctionsTorgMJ extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "te-fonctions", tag: "form",
    window: { title: "Fonctions Torg-MJ : activer / désactiver", icon: "fa-solid fa-toggle-on" },
    position: { width: 560, height: "auto" },
    form: { handler: FonctionsTorgMJ.enregistrer, closeOnSubmit: true }
  };
  async _renderHTML() {
    const etat = game.settings.get(MOD, "fonctions") ?? {};
    const groupes = FONCTIONS_TORG.map(([titre, liste]) => `<fieldset><legend>${titre}</legend>${liste.map(([k, l]) =>
      `<label class="te-fct"><input type="checkbox" name="${k}" ${etat[k] !== false ? "checked" : ""}> ${l}</label>`).join("")}</fieldset>`).join("");
    return `<div class="te-fonctions">
      <p class="te-note">Décoche ce qui pose problème, enregistre, puis recharge (F5). Les autres réglages (dommages automatiques, molette, moment des traces…) restent dans la liste des paramètres du module.</p>
      ${groupes}
      <div class="te-fct-boutons"><button type="button" data-tout="1"><i class="fa-solid fa-check-double"></i> Tout cocher</button>
      <button type="button" data-tout="0"><i class="fa-solid fa-ban"></i> Tout décocher</button>
      <button type="submit"><i class="fa-solid fa-floppy-disk"></i> Enregistrer</button></div></div>`;
  }
  _replaceHTML(result, content) {
    content.innerHTML = result;
    content.querySelectorAll("[data-tout]").forEach(b => b.addEventListener("click", () =>
      content.querySelectorAll(".te-fct input").forEach(i => { i.checked = b.dataset.tout === "1"; })));
  }
  static async enregistrer(event, form, formData) {
    const etat = {};
    for (const [, liste] of FONCTIONS_TORG) for (const [k] of liste) etat[k] = !!form.elements[k]?.checked;
    await game.settings.set(MOD, "fonctions", etat);
    const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Recharger ?" }, content: "<p>Les changements s'appliquent après rechargement. Recharger maintenant ?</p>" });
    if (ok) { if (typeof foundry.utils.debouncedReload === "function") foundry.utils.debouncedReload(); else window.location.reload(); }
  }
}
Hooks.once("init", () => {
  game.settings.register(MOD, "fonctions", { scope: "world", config: false, type: Object, default: {} });
  game.settings.registerMenu(MOD, "menuFonctions", {
    name: "Fonctions Torg-MJ", label: "Activer / désactiver les outils", icon: "fa-solid fa-toggle-on",
    hint: "Une case par outil (journal de combat, traces, véhicules…). Pratique si quelque chose se comporte mal en jeu.",
    type: FonctionsTorgMJ, restricted: true
  });
});

/* ===== 42. Auras persistantes autour des jetons =====
   Catégories par défaut (réglables par le MJ : bouton « Styles d'aura » dans les paramètres du module) :
   bonus = halo doré · malus = fumée noire · concentration = étoiles bleues · déconnecté = fumée grise qui vacille.
   Un sort, miracle ou pouvoir peut avoir SON aura (bouton « Aura » dans l'en-tête de sa fiche) : style + couleur ;
   elle s'affiche tant qu'un effet venant de lui est actif sur le personnage.
   Styles : halo, flammes (façon super saiyan), étoiles, fumée, irisé (huile / arc-en-ciel). Dessinés par le module. */
const AURA_MALUS = new Set(["stymied", "veryStymied", "vulnerable", "veryVulnerable", "restrained", "malfunction"]);
const STYLES_AURA = { halo: "Halo lumineux", flammes: "Flammes (super saiyan)", etoiles: "Étoiles qui tournent", fumee: "Fumée", irise: "Irisé (huile, arc-en-ciel)" };
const AURA_DEFAUT = {
  bonus: { style: "halo", color: "#ffc83d" }, malus: { style: "fumee", color: "#0d0d0d" },
  concentration: { style: "etoiles", color: "#5aa0ff" }, deconnexion: { style: "fumee", color: "#9a9a9a", flicker: true }
};
const hexNum = (c) => typeof c === "number" ? c : (parseInt(String(c ?? "#ffffff").replace("#", ""), 16) || 0xffffff);
function auraCat(cle) {
  let r = {};
  try { r = game.settings.get(MOD, "aurasDefaut")?.[cle] ?? {}; } catch (e) {}
  return { ...AURA_DEFAUT[cle], ...r };
}
function itemDeEffet(e) {
  if (!e?.origin) return null;
  try { const o = fromUuidSync(e.origin); return o instanceof Item ? o : (o?.parent instanceof Item ? o.parent : null); } catch (err) { return null; }
}
// Bonus ou malus ? (ordre : états du système, famille du sort, camp du lanceur, signe des modifications)
const FAM_MALUS = new Set(["sommeil", "peur", "charme", "etourdir", "affaiblir", "malediction", "poison", "acide", "necro", "ombre"]);
const FAM_BONUS = new Set(["soin", "sacre", "protection", "renfort", "invisible", "illusion", "teleport", "divination", "lumiere"]);
function familleDuNom(nom) {
  try { for (const f of SORT_FAMILLES) if (f.rx.test(nom ?? "")) return f.n; } catch (e) {}
  return null;
}
function polariteEffet(e, it, actor) {
  if ([...(e.statuses ?? [])].some(x => AURA_MALUS.has(x))) return "malus";
  const fam = familleDuNom(it?.name ?? e.name);
  if (FAM_MALUS.has(fam)) return "malus";
  if (FAM_BONUS.has(fam)) return "bonus";
  // lancé par quelqu'un du camp d'en face = malus ; du même camp = bonus
  const lanceur = it?.parent instanceof Actor ? it.parent : null;
  if (lanceur && actor && lanceur.id !== actor.id) {
    const disp = (a) => a.getActiveTokens?.()[0]?.document?.disposition ?? a.prototypeToken?.disposition;
    const dL = disp(lanceur), dC = disp(actor);
    if (dL !== undefined && dC !== undefined && dL !== dC) return "malus";
  }
  const ch = (e.changes ?? []).map(c => Number(c.value)).filter(v => !Number.isNaN(v));
  if (ch.some(v => v < 0)) return "malus";
  if (ch.some(v => v > 0)) return "bonus";
  return null;
}
// Savoir reconnaître un sort actif (comme la détection de la magie) : magie, foi, psi
const COMP_CONNAISSANCE = {
  spell: ["alteration", "apportation", "conjuration", "divination"],
  miracle: ["faith"],
  psionicpower: ["kinesis", "precognition", "telepathy"]
};
function reconnaitPouvoir(type) {
  if (game.user.isGM) return true;
  const comps = COMP_CONNAISSANCE[type]; if (!comps) return true;
  return game.actors.some(a => a.isOwner && a.type === "stormknight" && comps.some(k => Number(a.system?.skills?.[k]?.adds) > 0));
}
/* Au plus QUATRE auras par jeton (pas d'arc-en-ciel) : une pour les bonus, une pour les malus,
   plus la déconnexion (vue par tous) et la concentration (MJ, propriétaire, compétence adaptée). Malus par défaut = fumée noire.
   Une aura venant d'un sort, d'un miracle ou d'un pouvoir n'est montrée qu'au MJ, au propriétaire du jeton
   et aux joueurs dont un personnage a la compétence qui permet de le reconnaître (magie, foi, psi). */
function aurasActeur(actor, viewerTok = null) {
  if (!actor) return [];
  const st = actor.statuses ?? new Set();
  if (st.has("dead")) return [];
  const proprio = actor.isOwner;
  let bonus = null, malus = null, bonusDefaut = false, malusDefaut = false, sansConc = false, typeConc = null;
  for (const e of actor.appliedEffects ?? []) {
    if (e.disabled) continue;
    const it = itemDeEffet(e), a = it?.getFlag?.(MOD, "aura") ?? e.getFlag?.(MOD, "aura");
    if (a?.style === "aucune") continue;
    if (e.statuses?.has?.("concentrating")) { sansConc = true; if (it?.type) typeConc = it.type; }
    const pol = polariteEffet(e, it, actor);
    if (!pol) continue;
    const pouvoir = it && ["spell", "miracle", "psionicpower"].includes(it.type);
    if (pouvoir && !proprio && !reconnaitPouvoir(it.type)) continue;   // sort actif non reconnu : pas d'aura pour ce joueur
    if (a?.style) { if (pol === "malus" && !malus) malus = { style: a.style, color: a.color }; if (pol === "bonus" && !bonus) bonus = { style: a.style, color: a.color }; }
    else if (pol === "malus") malusDefaut = true; else bonusDefaut = true;
  }
  if ([...st].some(x => AURA_MALUS.has(x))) malusDefaut = true;
  if (!malus && malusDefaut) malus = auraCat("malus");
  if (!bonus && bonusDefaut) bonus = auraCat("bonus");
  // Déconnexion : vue par tous (Règles p.179 : l'équipement « disparaît et réapparaît par flashs incohérents »)
  const deco = st.has("disconnected") ? auraCat("deconnexion") : null;
  // Concentration : vue par le MJ, le propriétaire et ceux qui ont la compétence (magie, foi ou psi ; Règles p.185)
  let conc = null;
  if (st.has("concentrating") || sansConc) {
    const voit = proprio || game.user.isGM || (typeConc ? reconnaitPouvoir(typeConc) : ["spell", "miracle", "psionicpower"].some(t => reconnaitPouvoir(t)));
    if (voit) conc = auraCat("concentration");
  }
  // au plus 4 auras : déconnexion, malus, bonus, concentration
  return [deco, malus, bonus, conc].filter(x => x?.style && x.style !== "aucune");
}
const ADD = () => (typeof PIXI.Graphics.prototype.circle === "function") ? "add" : PIXI.BLEND_MODES.ADD;
function cercle(gr, x, y, r, col, a) { if (V8()) gr.circle(x, y, r).fill({ color: col, alpha: a }); else { gr.beginFill(col, a); gr.drawCircle(x, y, r); gr.endFill(); } }
function poly(gr, pts, col, a) { if (V8()) gr.poly(pts).fill({ color: col, alpha: a }); else { gr.beginFill(col, a); gr.drawPolygon(pts); gr.endFill(); } }
function anneau(gr, r, ep, col, a) { if (V8()) gr.circle(0, 0, r).stroke({ width: ep, color: col, alpha: a }); else { gr.lineStyle(ep, col, a); gr.drawCircle(0, 0, r); } }
/* Fabrique un calque animé pour un style ; renvoie un conteneur avec _anim(t) */
function calqueAura(spec, r, g, graine) {
  const col = hexNum(spec.color), C = new PIXI.Container(); C.eventMode = "none";
  const clair = (() => { const R = (col >> 16) & 255, G = (col >> 8) & 255, B = col & 255; const m = (v) => Math.min(255, v + (255 - v) * 0.6); return (m(R) << 16) | (m(G) << 8) | m(B); })();
  switch (spec.style) {
    case "flammes": {
      const gr = new PIXI.Graphics(); gr.blendMode = ADD(); gr.filters = [new PIXI.BlurFilter(g * 0.03)]; C.addChild(gr);
      const n = 22;
      C._anim = (t) => {
        gr.clear();
        for (const [k, coul, al] of [[1, col, 0.55], [0.6, clair, 0.6]]) for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + Math.sin(t * 0.7 + i) * 0.05, l = g * (0.22 + 0.18 * Math.abs(Math.sin(t * 6 + i * 2.3 + graine))) * k;
          const w = (Math.PI * 2 / n) * 0.75, r1 = r - g * 0.04;
          poly(gr, [Math.cos(a - w / 2) * r1, Math.sin(a - w / 2) * r1, Math.cos(a) * (r1 + l), Math.sin(a) * (r1 + l), Math.cos(a + w / 2) * r1, Math.sin(a + w / 2) * r1], coul, al);
        }
        anneau(gr, r, g * 0.05, clair, 0.5);
      };
      break;
    }
    case "etoiles": {
      const n = 7, bras = [];
      for (let i = 0; i < n; i++) {
        const st = new PIXI.Graphics(), e = g * (0.1 + 0.04 * (i % 3));
        poly(st, [0, -e, e * 0.25, -e * 0.25, e, 0, e * 0.25, e * 0.25, 0, e, -e * 0.25, e * 0.25, -e, 0, -e * 0.25, -e * 0.25], clair, 1);
        st.blendMode = ADD(); C.addChild(st); bras.push(st);
      }
      const halo = new PIXI.Graphics(); anneau(halo, r, g * 0.06, col, 0.6); halo.filters = [new PIXI.BlurFilter(g * 0.04)]; C.addChildAt(halo, 0);
      C._anim = (t) => bras.forEach((st, i) => {
        const a = t * 0.6 + (i / n) * Math.PI * 2, rr = r + g * 0.06 * Math.sin(t * 1.3 + i);
        st.position.set(Math.cos(a) * rr, Math.sin(a) * rr); st.rotation = t * 2 + i;
        st.alpha = 0.45 + 0.55 * Math.abs(Math.sin(t * 3 + i * 1.7)); st.tint = col;
      });
      break;
    }
    case "fumee": {
      const n = 12, bouf = [];
      for (let i = 0; i < n; i++) {
        const b = new PIXI.Graphics(); cercle(b, 0, 0, g * 0.2, col, 1); b.filters = [new PIXI.BlurFilter(g * 0.07)]; C.addChild(b); bouf.push(b);
      }
      C._anim = (t) => bouf.forEach((b, i) => {
        const ph = (t * 0.15 + i / n) % 1, a = (i / n) * Math.PI * 2 + t * 0.12;
        const rr = r + g * 0.05 + ph * g * 0.35;
        b.position.set(Math.cos(a) * rr, Math.sin(a) * rr); b.scale.set(0.7 + ph * 1.1);
        b.alpha = (spec.flicker && Math.random() < 0.08 ? 0.05 : 0.9) * (1 - ph * 0.8);
      });
      break;
    }
    case "irise": {
      const gr = new PIXI.Graphics(); C.addChild(gr); gr.filters = [new PIXI.BlurFilter(g * 0.03)];
      C._anim = (t) => {
        gr.clear(); const n = 36;
        for (let i = 0; i < n; i++) {
          const h = ((i / n) + t * 0.15) % 1, rgb = PIXI.Color ? new PIXI.Color({ h: h * 360, s: 80, v: 100 }).toNumber() : col;
          const a0 = (i / n) * Math.PI * 2, a1 = a0 + Math.PI * 2 / n + 0.02, rr = r + g * 0.03 * Math.sin(t * 2 + i * 0.5);
          if (V8()) gr.arc(0, 0, rr, a0, a1).stroke({ width: g * 0.08, color: rgb, alpha: 0.7 });
          else { gr.lineStyle(g * 0.08, rgb, 0.7); gr.moveTo(Math.cos(a0) * rr, Math.sin(a0) * rr); gr.arc(0, 0, rr, a0, a1); }
        }
      };
      break;
    }
    default: {   // halo
      const lueur = new PIXI.Graphics(); anneau(lueur, r, g * 0.16, col, 0.8); lueur.filters = [new PIXI.BlurFilter(g * 0.08)]; lueur.blendMode = ADD(); C.addChild(lueur);
      const gr = new PIXI.Graphics(); anneau(gr, r, g * 0.05, clair, 1); C.addChild(gr);
      C._anim = (t) => { const a = (spec.flicker && Math.random() < 0.12) ? 0.15 : 0.7 + 0.3 * Math.sin(t * 2.2 + graine); gr.alpha = a; lueur.alpha = a; };
    }
  }
  return C;
}
function majAura(tok) {
  if (!tok || tok.destroyed) return;
  const specs = actif("auras") ? aurasActeur(tok.actor) : [];
  const cle = specs.map(x => `${x.style}:${x.color}`).join(",") + "|" + tok.w + "|" + tok.h + "|" + perfProfil();
  let A = tok._teAura;
  if (!specs.length) { if (A) { A.destroy({ children: true }); tok._teAura = null; } return; }
  if (A && !A.destroyed && A._cle === cle) return;
  if (A) A.destroy({ children: true });
  A = new PIXI.Container(); A._cle = cle; A.eventMode = "none";
  const g = canvas.grid.size, r0 = Math.max(tok.w, tok.h) / 2 + g * 0.04, graine = (tok.id?.charCodeAt(0) ?? 0) % 10;
  specs.forEach((x, i) => A.addChild(calqueAura(x, r0 + g * (0.06 + i * 0.14), g, graine + i)));
  sansFlou(A);   // poste faible ou moyen : pas de flou (qualité graphique)
  // posée sur le plateau juste sous l'image du jeton, et recentrée sur lui à chaque image (suit les déplacements)
  // par défaut AU-DESSUS du jeton (surcouche bien visible, même avec le cadre décoratif du jeton)
  const dessus = game.settings.get(MOD, "auraDessus");
  A.elevation = tok.document.elevation ?? 0; A.sortLayer = 700; A.sort = (tok.document.sort ?? 0) + (dessus ? 0.5 : -0.5);
  placerAura(tok, A);
  try { canvas.primary.addChild(A); canvas.primary.sortDirty = true; } catch (e) { tok.addChildAt(A, 0); A._dansJeton = true; }
  tok._teAura = A;
}
function placerAura(tok, A) {
  if (A._dansJeton) { A.position.set(tok.w / 2, tok.h / 2); return; }
  const m = tok.mesh;
  if (m && !m.destroyed) A.position.set(m.position.x, m.position.y); else A.position.set(tok.x + tok.w / 2, tok.y + tok.h / 2);
  const el = tok.document.elevation ?? 0;
  if (A.elevation !== el) { A.elevation = el; canvas.primary.sortDirty = true; }
}
Hooks.on("destroyToken", (tok) => { try { tok._teAura?.destroy({ children: true }); } catch (e) {} tok._teAura = null; });
/* Icônes d'effets sur les jetons : celles qui viennent d'un sort, d'un miracle ou d'un pouvoir ne sont montrées
   qu'au MJ, au propriétaire et aux joueurs qui ont la compétence pour le reconnaître (magie, foi, psi) — même règle
   que les auras. Les icônes d'états (Gêné, Vulnérable…) restent visibles par tous. Filtre d'affichage seulement :
   l'effet n'est ni modifié ni supprimé. Foundry numérote chaque icône (zIndex) dans l'ordre des effets affichés. */
function iconesCachees(tok) {
  const a = tok.actor; if (!a || game.user.isGM || a.isOwner) return new Set();
  const SHOW = CONST.ACTIVE_EFFECT_SHOW_ICON;
  const affiches = a.appliedEffects?.filter(e => (e.showIcon === SHOW.ALWAYS) || ((e.showIcon === SHOW.CONDITIONAL) && e.isTemporary)) ?? [];
  const out = new Set();
  affiches.forEach((e, i) => {
    if (e.statuses?.size && !e.origin) return;   // état ordinaire posé depuis le HUD
    const it = itemDeEffet(e);
    if (it && ["spell", "miracle", "psionicpower"].includes(it.type) && !reconnaitPouvoir(it.type)) out.add(i);
  });
  return out;
}
Hooks.on("refreshToken", (tok, flags) => {
  try {
    if (!flags?.refreshEffects || !tok.effects) return;
    const cache = iconesCachees(tok); if (!cache.size) return;
    const aRetirer = tok.effects.children.filter(c => c !== tok.effects.bg && c !== tok.effects.overlay && cache.has(c.zIndex));
    if (!aRetirer.length) return;
    for (const c of aRetirer) { tok.effects.removeChild(c); c.destroy(); }
    tok.renderFlags.set({ refreshEffects: true });   // Foundry replace les icônes restantes sans trou
  } catch (e) { console.warn("Torg-MJ | icônes de sorts", e); }
});
function majAurasActeur(actor) {
  if (!canvas?.ready || !actor) return;
  for (const t of canvas.tokens.placeables) if (t.actor === actor || t.actor?.id === actor.id) majAura(t);
}
Hooks.on("refreshToken", (tok, flags) => { if (flags?.refreshSize || flags?.refreshState || !tok._teAura) majAura(tok); });
for (const h of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(h, (e) => majAurasActeur(e.parent instanceof Actor ? e.parent : e.parent?.parent));
Hooks.on("updateItem", (it) => { if (it.parent instanceof Actor) majAurasActeur(it.parent); else if (canvas?.ready) for (const t of canvas.tokens.placeables) majAura(t); });
Hooks.on("updateSetting", (st) => { if (st.key === `${MOD}.aurasDefaut` && canvas?.ready) for (const t of canvas.tokens.placeables) { t._teAura?.destroy({ children: true }); t._teAura = null; majAura(t); } });
Hooks.on("canvasReady", () => {
  for (const t of canvas.tokens.placeables) majAura(t);
  if (canvas.app._teAuraTicker) return;
  canvas.app._teAuraTicker = true;
  canvas.app.ticker.add(() => {
    const ph = performance.now() / 1000, anim = perf("aurasAnimees");
    for (const t of canvas.tokens?.placeables ?? []) {
      const A = t._teAura; if (!A || A.destroyed || !t.visible) { if (A) A.visible = !!t.visible; continue; }
      A.visible = true; placerAura(t, A);
      if (anim) for (const c of A.children) try { c._anim?.(ph); } catch (e) {}
    }
  });
});

/* Choisir l'aura : un formulaire (style + couleur), avec un aperçu du style */
async function choisirAura(titre, actuel = {}, avecDefaut = true) {
  const opts = (avecDefaut ? `<option value="">Par défaut (selon le type d'effet)</option>` : "") + `<option value="aucune" ${actuel.style === "aucune" ? "selected" : ""}>Aucune aura</option>`
    + Object.entries(STYLES_AURA).map(([k, l]) => `<option value="${k}" ${actuel.style === k ? "selected" : ""}>${l}</option>`).join("");
  return foundry.applications.api.DialogV2.prompt({
    window: { title: titre, icon: "fa-solid fa-sun" },
    content: `<div class="te-aura-form"><label>Style <select name="style">${opts}</select></label>
      <label>Couleur <input type="color" name="color" value="${actuel.color ?? "#ffc83d"}"></label>
      <p class="te-note">Visible sur le jeton tant que l'effet est actif. Les flammes conviennent aux boosts, les étoiles aux soutiens divins, la fumée aux malédictions, l'irisé à la magie étrange.</p></div>`,
    ok: { label: "Enregistrer", icon: "fa-solid fa-floppy-disk", callback: (ev, b) => ({ style: b.form.elements.style.value, color: b.form.elements.color.value }) },
    rejectClose: false
  });
}
/* Bouton « Aura » dans l'en-tête de la fiche d'un sort / miracle / pouvoir / objet */
Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  if (!Array.isArray(controls) || controls.some(c => c.action === "teAura")) return;
  const it = app.document ?? app.item;
  if (!(it instanceof Item) || !it.isOwner || !actif("auras")) return;
  controls.push({ action: "teAura", icon: "fa-solid fa-sun", label: "Aura de cet effet", onClick: async () => {
    const r = await choisirAura(`Aura : ${it.name}`, it.getFlag(MOD, "aura") ?? {});
    if (!r) return;
    if (!r.style) await it.unsetFlag(MOD, "aura"); else await it.setFlag(MOD, "aura", r);
    ui.notifications.info(r.style ? `${it.name} : aura enregistrée.` : `${it.name} : aura par défaut.`);
  } });
});
/* Styles par défaut, réglables par le MJ */
class StylesAura extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "te-styles-aura", tag: "form",
    window: { title: "Styles d'aura par défaut", icon: "fa-solid fa-sun" },
    position: { width: 520, height: "auto" },
    form: { handler: StylesAura.enregistrer, closeOnSubmit: true }
  };
  async _renderHTML() {
    const lib = { bonus: "Bonus (effet positif)", malus: "Malus (Gêné, Vulnérable, Entravé…)", concentration: "Concentration", deconnexion: "Déconnecté" };
    const lignes = Object.keys(AURA_DEFAUT).map(k => {
      const v = auraCat(k);
      const opts = `<option value="aucune" ${v.style === "aucune" ? "selected" : ""}>Aucune</option>` + Object.entries(STYLES_AURA).map(([s, l]) => `<option value="${s}" ${v.style === s ? "selected" : ""}>${l}</option>`).join("");
      return `<div class="te-aura-ligne"><span>${lib[k]}</span><select name="${k}.style">${opts}</select><input type="color" name="${k}.color" value="${v.color}"></div>`;
    }).join("");
    return `<div class="te-aura-form">${lignes}<p class="te-note">Un sort ou un pouvoir peut avoir sa propre aura : bouton « Aura » (soleil) en haut de sa fiche.</p>
      <div class="te-fct-boutons"><button type="button" data-raz><i class="fa-solid fa-rotate-left"></i> Valeurs d'origine</button><button type="submit"><i class="fa-solid fa-floppy-disk"></i> Enregistrer</button></div></div>`;
  }
  _replaceHTML(result, content) {
    content.innerHTML = result;
    content.querySelector("[data-raz]")?.addEventListener("click", async () => { await game.settings.set(MOD, "aurasDefaut", {}); this.close(); });
  }
  static async enregistrer(event, form) {
    const v = {};
    for (const k of Object.keys(AURA_DEFAUT)) v[k] = { style: form.elements[`${k}.style`].value, color: form.elements[`${k}.color`].value };
    await game.settings.set(MOD, "aurasDefaut", v);
  }
}
Hooks.once("init", () => {
  game.settings.register(MOD, "pasDeRotationAuto", {
    name: "Personnages : pas de rotation automatique", hint: "Les jetons carrés (personnages, créatures) gardent leur orientation quand ils se déplacent. Les véhicules s'orientent quand même dans le sens de la marche.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "auraDessus", {
    name: "Auras au-dessus des jetons", hint: "Coché : l'aura passe par-dessus le jeton et son cadre (bien visible). Décoché : elle reste dessous, plus discrète.",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => { if (canvas?.ready) for (const t of canvas.tokens.placeables) { t._teAura?.destroy({ children: true }); t._teAura = null; majAura(t); } }
  });
  game.settings.register(MOD, "aurasDefaut", { scope: "world", config: false, type: Object, default: {} });
  game.settings.registerMenu(MOD, "menuAuras", {
    name: "Auras", label: "Styles d'aura par défaut", icon: "fa-solid fa-sun",
    hint: "Style et couleur des auras de bonus, malus, concentration et déconnexion.", type: StylesAura, restricted: true
  });
});

/* ===== 43. Contradiction : l'image passe en noir et blanc et tremble un instant (chez tout le monde) =====
   Déclenché quand un jet provoque une déconnexion (le système l'écrit dans le message). */
Hooks.on("createChatMessage", surJet((msg) => {
  if (!actif("contradiction") || !perf("contradiction") || !msg.system?.disconnection) return;
  const board = document.getElementById("board"); if (!board) return;
  board.classList.remove("te-contradiction"); void board.offsetWidth;
  board.classList.add("te-contradiction");
  setTimeout(() => board.classList.remove("te-contradiction"), 650);
}));


/* ===== 44. Vignettes des jetons sélectionnés (à côté de la barre de nettoyage) =====
   Clic : ne garder que ce jeton. Ctrl + clic (ou clic droit) : le retirer de la sélection. Double-clic : centrer la vue dessus. */
const IMG_OK = /\.(png|jpe?g|webp|gif|svg|avif)(\?.*)?$/i;
function majSelection() {
  let b = document.getElementById("te-selection");
  const liste = (canvas?.ready && actif("selection")) ? canvas.tokens.controlled.filter(t => !t.destroyed) : [];
  if (!liste.length) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement("div"); b.id = "te-selection"; document.body.appendChild(b); }
  b.replaceChildren();
  const MAX = 14;
  for (const t of liste.slice(0, MAX)) {
    const src = IMG_OK.test(t.document.texture?.src ?? "") ? t.document.texture.src : (t.actor?.img ?? "icons/svg/mystery-man.svg");
    const v = document.createElement("img");
    v.src = src; v.alt = ""; v.dataset.tooltip = `${t.name}<br><small>clic : garder celui-ci — Ctrl + clic : le retirer — double-clic : centrer</small>`;
    v.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (ev.ctrlKey || ev.metaKey) t.release(); else t.control({ releaseOthers: true });
    });
    v.addEventListener("contextmenu", (ev) => { ev.preventDefault(); t.release(); });
    v.addEventListener("dblclick", (ev) => { ev.preventDefault(); canvas.animatePan({ x: t.center.x, y: t.center.y, duration: 250 }); });
    b.appendChild(v);
  }
  if (liste.length > MAX) { const n = document.createElement("span"); n.textContent = `+${liste.length - MAX}`; b.appendChild(n); }
  if (liste.length > 1) {
    const x = document.createElement("button"); x.type = "button"; x.innerHTML = `<i class="fa-solid fa-xmark"></i>`;
    x.dataset.tooltip = "Tout désélectionner"; x.addEventListener("click", () => canvas.tokens.releaseAll());
    b.appendChild(x);
  }
  placerSelection();
}
function placerSelection() {
  const b = document.getElementById("te-selection"); if (!b) return;
  const n = document.getElementById("te-nettoyage");
  const rn = n && n.style.display !== "none" ? n.getBoundingClientRect() : null;
  if (rn && rn.width) { b.style.left = `${Math.round(rn.right + 8)}px`; b.style.top = `${Math.round(rn.top)}px`; return; }
  const gauche = Math.round((document.getElementById("scene-controls")?.getBoundingClientRect().right ?? 50) + 6);
  const nav = ui.nav?.element ?? document.getElementById("scene-navigation") ?? document.getElementById("navigation");
  const navVisible = nav && nav.offsetParent !== null && getComputedStyle(nav).display !== "none";
  const haut = Math.round((navVisible ? nav.getBoundingClientRect().bottom : 8) + 6);   // sous la barre de navigation des scènes (Foundry 14 : #scene-navigation)
  b.style.left = `${gauche}px`; b.style.top = `${haut}px`;
}
let _teSelPrevu = false;
const majSelectionPlus = () => { if (_teSelPrevu) return; _teSelPrevu = true; requestAnimationFrame(() => { _teSelPrevu = false; try { majSelection(); } catch (e) { console.warn("Torg-MJ | sélection", e); } }); };
Hooks.on("controlToken", majSelectionPlus);
Hooks.on("deleteToken", majSelectionPlus);
Hooks.on("canvasReady", majSelectionPlus);
Hooks.on("canvasPan", () => placerSelection());
window.addEventListener("resize", () => placerSelection());

/* ===== 45. Vol : ombre au sol sous les jetons en altitude, et « survolé » pour ceux qui sont dessous =====
   L'altitude, c'est le champ « Élévation » natif de Foundry (clic droit sur le jeton). Rien d'autre à régler.
   Un jeton plus haut n'écrase pas ceux qui sont dessous (l'écrasement exige la même altitude). */
const V8 = () => typeof PIXI.Graphics.prototype.circle === "function";
function elevCases(td) { return (td.elevation ?? 0) / (canvas.scene?.grid?.distance || 1); }
function majOmbre(tok) {
  if (!tok || tok.destroyed) return;
  const el = tok.document.elevation ?? 0;
  let O = tok._teOmbre;
  if (O?.destroyed) O = tok._teOmbre = null;
  if (!actif("ombreVol") || !perf("ombreVol") || el <= 0 || tok.document.hidden && !game.user.isGM || estPorte(tok.document)) {
    if (O) { O.destroy(); tok._teOmbre = null; }
    return;
  }
  const g = canvas.grid.size, h = elevCases(tok.document);
  const k = Math.max(0.5, 1 - h * 0.03), a = Math.max(0.2, 0.5 - h * 0.015);
  const m = tok.mesh, tex = m?.texture;
  // ombre = silhouette de l'image du jeton (ailes et queue comprises), noircie et floutée ; à défaut, une ellipse
  const cle = `${tex?.uid ?? "e"}|${tok.w}|${tok.h}`;
  if (!O || O._cle !== cle) {
    if (O) O.destroy();
    if (tex?.valid) { O = new PIXI.Sprite(tex); O.tint = 0x000000; }
    else {
      O = new PIXI.Graphics();
      const rx = tok.w * 0.42, ry = tok.h * 0.42;
      if (V8()) O.ellipse(0, 0, rx, ry).fill({ color: 0x000000, alpha: 1 }); else { O.beginFill(0x000000, 1); O.drawEllipse(0, 0, rx, ry); O.endFill(); }
    }
    O._cle = cle; O.eventMode = "none";
    O.filters = perf("flou") ? [new PIXI.BlurFilter(g * 0.1)] : null;
    // au sol, juste au-dessus des jetons posés et sous tout ce qui est en l'air
    O.elevation = 0; O.sortLayer = 700; O.sort = 1e9;
    try { canvas.primary.addChild(O); canvas.primary.sortDirty = true; }
    catch (e) { console.warn("Torg-MJ | ombre", e); return; }
    tok._teOmbre = O;
  }
  O.alpha = a;
  if (O instanceof PIXI.Sprite && m) {
    O.anchor.set(m.anchor.x, m.anchor.y);
    O.width = m.width * k; O.height = m.height * k;
    O.rotation = m.rotation;
  } else O.scale.set(k);
  const d = Math.min(g * 0.9, g * (0.12 + h * 0.08));
  const cx = m ? m.position.x : tok.x + tok.w / 2, cy = m ? m.position.y : tok.y + tok.h / 2;
  O.position.set(cx + d * 0.5, cy + d);
  O.visible = tok.visible !== false;
}
Hooks.on("destroyToken", (tok) => { try { tok._teOmbre?.destroy(); tok._teSurvol?.destroy({ children: true }); } catch (e) {} });

const TEX_SURVOL = {};
Hooks.once("canvasReady", async () => {
  for (const ext of ["svg"]) {
    try { TEX_SURVOL.icone = await foundry.canvas.loadTexture(`modules/${MOD}/icones/survole.${ext}`); } catch (e) {}
    if (TEX_SURVOL.icone) break;
  }
});
function estPorte(td) { try { return !!RIDE_API()?.isRider?.(td); } catch (e) { return false; } }
function jetonAuDessus(tok) {
  const el = tok.document.elevation ?? 0, c = tok.center;
  return canvas.tokens.placeables.find(u => u !== tok && !u.destroyed && u.visible !== false && (u.document.elevation ?? 0) > el + 0.01
    && !estPorte(u.document) && u.bounds?.contains(c.x, c.y)) ?? null;
}
function majSurvol(tok) {
  if (!tok || tok.destroyed) return;
  const u = actif("survol") ? jetonAuDessus(tok) : null;
  let S = tok._teSurvol;
  if (S?.destroyed) S = tok._teSurvol = null;
  if (!u) { if (S) { S.destroy({ children: true }); tok._teSurvol = null; } return; }
  const cle = `${tok.w}|${tok.h}`;
  if (S && S._cle === cle) { S._par = u.name; return; }
  if (S) S.destroy({ children: true });
  S = new PIXI.Container(); S._cle = cle; S.eventMode = "none";
  const g = canvas.grid.size, r = Math.max(tok.w, tok.h) / 2 + g * 0.05, ep = Math.max(2, g * 0.045);
  // anneau en tirets qui tourne
  const anneau = new PIXI.Graphics(), n = 12, plein = (Math.PI * 2 / n) * 0.6;
  for (let i = 0; i < n; i++) {
    const a0 = i * Math.PI * 2 / n;
    if (V8()) { anneau.arc(0, 0, r, a0, a0 + plein).stroke({ width: ep, color: 0x7fd6ff, alpha: 0.95 }); }
    else { anneau.lineStyle(ep, 0x7fd6ff, 0.95); anneau.moveTo(r * Math.cos(a0), r * Math.sin(a0)); anneau.arc(0, 0, r, a0, a0 + plein); }
  }
  anneau.position.set(tok.w / 2, tok.h / 2); anneau._teTourne = true;
  S.addChild(anneau);
  // pastille « survolé » en haut à droite
  const t = g * 0.34;
  if (TEX_SURVOL.icone) {
    const sp = new PIXI.Sprite(TEX_SURVOL.icone); sp.anchor.set(0.5); sp.width = sp.height = t;
    sp.position.set(tok.w - t * 0.3, t * 0.3); S.addChild(sp);
  }
  tok.addChild(S); tok._teSurvol = S;
}
function verifierVols() {
  if (!canvas?.ready) return;
  for (const t of canvas.tokens.placeables) { majOmbre(t); majSurvol(t); }
}
let _teVolPrevu = false;
const verifierVolsPlus = () => { if (_teVolPrevu) return; _teVolPrevu = true; requestAnimationFrame(() => { _teVolPrevu = false; try { verifierVols(); } catch (e) { console.warn("Torg-MJ | vol", e); } }); };
Hooks.on("refreshToken", (tok, flags) => {
  if (!(flags?.refreshPosition || flags?.refreshElevation || flags?.refreshSize || flags?.refreshVisibility || flags?.refreshState)) return;
  try { majOmbre(tok); } catch (e) {}
  if ((tok.document.elevation ?? 0) > 0 || tok._teSurvol || flags?.refreshElevation) verifierVolsPlus();
});
Hooks.on("updateToken", (td, ch) => { if ("elevation" in ch || "hidden" in ch) verifierVolsPlus(); });
Hooks.on("deleteToken", () => verifierVolsPlus());
Hooks.on("canvasReady", () => {
  setTimeout(verifierVols, 100);
  if (canvas.app._teVolTicker) return;
  canvas.app._teVolTicker = true;
  canvas.app.ticker.add(() => {
    const tourne = perf("survolTourne");
    for (const t of canvas.tokens?.placeables ?? []) {
      const S = t._teSurvol; if (!S || S.destroyed) continue;
      if (tourne) for (const c of S.children) if (c._teTourne) c.rotation += 0.02;
    }
  });
});


/* ===== 46. Descendre d'un véhicule : le passager se pose à côté, pas dessous =====
   Quel que soit le moyen (bouton, touche N, menu de Rideable), chaque passager qui descend
   est placé sur une case libre autour du véhicule, le plus près possible de là où il était. */
const _teDescentes = new Map();
Hooks.on("Rideable.UnMount", (rider, ridden) => {
  if (!estMJActif() || !actif("monter")) return;
  const rd = rider?.document ?? rider, vd = ridden?.document ?? ridden;
  if (!rd?.parent || !vd?.parent || rd.parent !== vd.parent) return;
  const cle = vd.uuid, lot = _teDescentes.get(cle) ?? { vd, riders: [], t: null };
  if (!lot.riders.includes(rd)) lot.riders.push(rd);
  clearTimeout(lot.t);
  lot.t = setTimeout(() => { _teDescentes.delete(cle); poserDehors(lot.vd, lot.riders).catch(e => console.warn("Torg-MJ | descente", e)); }, 250);
  _teDescentes.set(cle, lot);
});
async function poserDehors(vd, riders) {
  const sc = vd.parent, g = sc.grid.size;
  const V = { x: vd.x, y: vd.y, w: vd.width * g, h: vd.height * g };
  const occupe = (x, y, w, h, sauf) => sc.tokens.some(t => !sauf.has(t.id) && t.id !== vd.id
    && x < t.x + t.width * g - 1 && x + w > t.x + 1 && y < t.y + t.height * g - 1 && y + h > t.y + 1);
  const pris = [], ignores = new Set(riders.map(r => r.id)), majs = [];
  for (const rd of riders) {
    const w = rd.width * g, h = rd.height * g;
    const cx = rd.x + w / 2, cy = rd.y + h / 2;
    // cases candidates : anneaux successifs autour du véhicule
    const cands = [];
    for (let anneau = 0; anneau < 4; anneau++) {
      const x0 = V.x - w - anneau * g, y0 = V.y - h - anneau * g, x1 = V.x + V.w + anneau * g, y1 = V.y + V.h + anneau * g;
      for (let x = x0; x <= x1; x += g) for (let y = y0; y <= y1; y += g) {
        const dedans = x + w > V.x && x < V.x + V.w && y + h > V.y && y < V.y + V.h;
        if (dedans) continue;
        if (x < 0 || y < 0 || x + w > sc.dimensions.width || y + h > sc.dimensions.height) continue;
        cands.push({ x, y, d: Math.hypot(x + w / 2 - cx, y + h / 2 - cy) + anneau * g * 3 });
      }
      if (cands.length) break;
    }
    cands.sort((a, b) => a.d - b.d);
    const libre = cands.find(c => !occupe(c.x, c.y, w, h, ignores)
      && !pris.some(p => c.x < p.x + p.w && c.x + w > p.x && c.y < p.y + p.h && c.y + h > p.y)) ?? cands[0];
    if (!libre) continue;
    pris.push({ x: libre.x, y: libre.y, w, h });
    majs.push({ _id: rd.id, x: libre.x, y: libre.y, elevation: vd.elevation ?? 0 });
  }
  if (majs.length) await sc.updateEmbeddedDocuments("Token", majs, { animate: false });
}


/* ===== 47. « Définir l'avant » d'un véhicule ou d'une monture (clic droit sur le jeton) =====
   On clique sur le bouton, puis sur le côté du jeton qui est l'avant. Échap pour annuler. */
async function definirAvant(tok) {
  // On montre l'image d'ORIGINE du véhicule (non tournée) avec 4 flèches : on choisit où est son avant.
  const td = tok.document, f = td.getFlag(MOD, "orient");
  const src = f?.src ?? td.texture.src, avantAvant = avantDe(td);
  const fl = (v, ico, txt) => `<button type="button" data-v="${v}" class="te-av-btn" style="width:auto;padding:4px 10px"><i class="fa-solid ${ico}"></i> ${txt}</button>`;
  const choix = await new Promise((res) => {
    const d = new foundry.applications.api.DialogV2({
      window: { title: `${td.name} : où est l'avant ?`, icon: "fa-solid fa-location-arrow" }, position: { width: 360 },
      content: `<p style="text-align:center">Clique la flèche du côté où se trouve l'<b>avant</b> du véhicule sur son image.</p>
        <div style="display:grid;grid-template-columns:1fr auto 1fr;grid-template-rows:auto auto auto;gap:6px;align-items:center;justify-items:center">
          <div></div>${fl(0, "fa-arrow-up", "Haut")}<div></div>
          ${fl(270, "fa-arrow-left", "Gauche")}<img src="${src}" style="max-width:140px;max-height:140px;border:none;background:#0004">${fl(90, "fa-arrow-right", "Droite")}
          <div></div>${fl(180, "fa-arrow-down", "Bas")}<div></div></div>
        <p class="te-note" style="text-align:center">Actuellement : ${({ 0: "haut", 90: "droite", 180: "bas", 270: "gauche" })[avantAvant] ?? avantAvant}.</p>`,
      buttons: [{ action: "non", label: "Annuler", icon: "fa-solid fa-xmark" }],
      rejectClose: false, submit: () => res(null)
    });
    Hooks.once("renderDialogV2", (app, el) => {
      if (app !== d) return;
      (el instanceof HTMLElement ? el : el?.[0])?.querySelectorAll(".te-av-btn").forEach(b => b.addEventListener("click", () => { res(Number(b.dataset.v)); d.close(); }));
    });
    d.addEventListener?.("close", () => res(null));
    d.render({ force: true });
  });
  if (choix == null) return;
  try {
    // le véhicule garde le sens dans lequel il roulait, avec le bon avant
    const cap = (((f?.angle ?? 0) + avantAvant) % 360 + 360) % 360;
    await td.setFlag(MOD, "avant", choix);
    const base = game.actors.get(td.actorId);
    if (base?.isOwner) await base.setFlag(MOD, "avant", choix);
    await orienter(td, cap - choix);
    ui.notifications.info(`${td.name} : avant enregistré (${({ 0: "haut", 90: "droite", 180: "bas", 270: "gauche" })[choix]} de l'image).`);
  } catch (e) { console.warn("Torg-MJ | avant", e); }
}
Hooks.on("renderTokenHUD", (hud, html) => {
  if (!actif("orientation")) return;
  const tok = hud.object; const td = tok?.document;
  if (!td?.isOwner || !estRect(td)) return;
  const el = html instanceof HTMLElement ? html : html?.[0];
  const col = el?.querySelector(".col.right") ?? el?.querySelector(".col.left");
  if (!col || col.querySelector('[data-action="te-avant"]')) return;
  const b = document.createElement("button"); b.type = "button"; b.className = "control-icon"; b.dataset.action = "te-avant";
  b.dataset.tooltip = "Définir l'avant du véhicule";
  b.innerHTML = `<i class="fa-solid fa-location-arrow"></i>`;
  b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); hud.close?.(); definirAvant(tok); });
  col.appendChild(b);
});


/* ===== 48. Autre apparence : passer à l'image suivante d'un véhicule qui a plusieurs variantes (clic droit) ===== */
Hooks.on("renderTokenHUD", async (hud, html) => {
  const tok = hud.object, td = tok?.document;
  if (!td?.isOwner || !estPorteur(td.actor)) return;
  const base = game.actors.get(td.actorId) ?? td.actor;
  if (!base?.prototypeToken?.randomImg) return;
  let imgs = [];
  try { imgs = await base.getTokenImages(); } catch (e) { return; }
  if (imgs.length < 2) return;
  const el = html instanceof HTMLElement ? html : html?.[0];
  const col = el?.querySelector(".col.right") ?? el?.querySelector(".col.left");
  if (!col || col.querySelector('[data-action="te-apparence-veh"]')) return;
  const b = document.createElement("button"); b.type = "button"; b.className = "control-icon"; b.dataset.action = "te-apparence-veh";
  b.dataset.tooltip = `Autre apparence (${imgs.length} images)`;
  b.innerHTML = `<i class="fa-solid fa-palette"></i>`;
  b.addEventListener("click", async (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const or = td.getFlag(MOD, "orient");
    const actuelle = or?.src ?? td.texture.src;
    const suivante = imgs[(Math.max(0, imgs.indexOf(actuelle)) + 1) % imgs.length];
    try {
      if (or && (or.angle ?? 0) % 360) {
        await td.update({ [`flags.${MOD}.orient.src`]: suivante }, { teOrient: true });
        await orienter(td, or.angle);
      } else await td.update({ "texture.src": suivante, [`flags.${MOD}.orient.src`]: suivante }, { teOrient: true });
    } catch (e) { console.warn("Torg-MJ | apparence", e); }
  });
  col.appendChild(b);
});


/* ===== 49. Enfoncer un mur avec un véhicule (Percussion, Règles p.133 ; objets p.125) =====
   Clic droit sur un véhicule → bouton « Percuter un mur » → on clique le mur (il s'allume).
   Le MJ qui fait passer un véhicule à travers un mur reçoit la même question automatiquement.
   Test de Véhicules du conducteur contre ND 6 (objet immobile) : le MJ indique le résultat, le module fait le reste :
   Dés Bonus, dommages au mur et au véhicule, brèche (le mur est coupé), gravats, ou mur fissuré. */
const MATERIAUX_MUR = {
  vitre:   { nom: "Vitre, cloison légère", res: 5,  bles: 1, debris: ["verre", "debris"] },
  bois:    { nom: "Bois (porte, palissade, cabane)", res: 10, bles: 1, debris: ["planches", "debris"] },
  briques: { nom: "Briques", res: 15, bles: 2, debris: ["briques", "debris"] },
  pierre:  { nom: "Pierre (mur ancien, statue)", res: 15, bles: 2, debris: ["pierres", "debris"] },
  beton:   { nom: "Béton armé", res: 20, bles: 2, debris: ["beton", "debris"] },
  coffre:  { nom: "Acier blindé (chambre forte)", res: 20, bles: 3, debris: ["ferraille", "debris"] }
};
const surbrillanceMur = { g: null };
function allumerMur(w) {
  eteindreMur();
  if (!w) return;
  const gr = new PIXI.Graphics(), [x1, y1, x2, y2] = w.document.c, ep = Math.max(6, canvas.grid.size * 0.12);
  if (V8()) gr.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: ep, color: 0xff7a00, alpha: 0.95 });
  else { gr.lineStyle(ep, 0xff7a00, 0.95); gr.moveTo(x1, y1); gr.lineTo(x2, y2); }
  gr.filters = [new PIXI.BlurFilter(2)]; gr.eventMode = "none";
  canvas.controls.addChild(gr); surbrillanceMur.g = gr;
}
function eteindreMur() { try { surbrillanceMur.g?.destroy(); } catch (e) {} surbrillanceMur.g = null; }
const HAUTEUR_MUR = 2.5;   // mètres
const murBloquant = (w) => w?.document && (w.document.move ?? 1) > 0 && !(w.document.door > 0 && w.document.ds === 1);
function distSegment(p, c) {
  const [x1, y1, x2, y2] = c, dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / L));
  return { d: Math.hypot(p.x - (x1 + t * dx), p.y - (y1 + t * dy)), t, x: x1 + t * dx, y: y1 + t * dy };
}
function murLePlusProche(p, max) {
  let best = null;
  for (const w of canvas.walls.placeables) {
    if (!murBloquant(w)) continue;
    const r = distSegment(p, w.document.c);
    if (r.d <= max && (!best || r.d < best.r.d)) best = { w, r };
  }
  return best;
}
function choisirMurSurCarte(tok) {
  return new Promise((resolve) => {
    ui.notifications.info(`${tok.name} : clique sur le mur à percuter (Échap pour annuler).`);
    const vue = canvas.app.view, g = canvas.grid.size;
    const pt = (ev) => canvas.canvasCoordinatesFromClient({ x: ev.clientX, y: ev.clientY });
    const survol = (ev) => allumerMur(murLePlusProche(pt(ev), g * 0.6)?.w ?? null);
    const fin = (r) => { vue.removeEventListener("pointermove", survol); vue.removeEventListener("pointerdown", clic, true); window.removeEventListener("keydown", touche, true); resolve(r); };
    const touche = (ev) => { if (ev.key === "Escape") { eteindreMur(); fin(null); } };
    const clic = (ev) => {
      if (ev.button !== 0) return;
      const m = murLePlusProche(pt(ev), g * 0.6); if (!m) return;
      ev.preventDefault(); ev.stopPropagation(); allumerMur(m.w); fin(m);
    };
    vue.addEventListener("pointermove", survol); vue.addEventListener("pointerdown", clic, true); window.addEventListener("keydown", touche, true);
  });
}
async function lancerDB(n) {
  if (n <= 0) return { total: 0, roll: null };
  const r = await new Roll(`${n}d6x6max5`).evaluate();
  return { total: r.total, roll: r };
}
async function percuterMur(tok, m) {
  const td = tok.document, actor = tok.actor, w = m.w, wd = w.document;
  if (actor?.type !== "vehicle") { ui.notifications.warn("Seul un véhicule peut enfoncer un mur. Une monture doit l'attaquer (objet immobile : ND 6, Règles p.125)."); eteindreMur(); return; }
  const etat = { bles: wd.getFlag(MOD, "degatsMur")?.bles ?? 0 };
  const matDefaut = wd.getFlag(MOD, "materiau") ?? (wd.door > 0 ? "bois" : "briques");
  const opts = Object.entries(MATERIAUX_MUR).map(([k, v]) => `<option value="${k}" ${k === matDefaut ? "selected" : ""}>${v.nom} — Résistance ${v.res}, ${v.bles} Blessure(s)</option>`).join("");
  const r = await foundry.applications.api.DialogV2.wait({
    window: { title: `${tok.name} : enfoncer le mur ?`, icon: "fa-solid fa-car-burst" },
    position: { width: 620, left: Math.max(20, Math.round((window.innerWidth - 620) / 2)), top: Math.max(60, Math.round(window.innerHeight * 0.22)) },
    content: `<div class="te-aura-form">
      <label>Matériau du mur <select name="mat">${opts}</select></label>
      ${etat.bles ? `<p><b>Mur déjà fissuré :</b> ${etat.bles} Blessure(s).</p>` : ""}
      ${vehiculeLeger(actor) ? `<p class="te-alerte"><b>Véhicule léger :</b> contre un mur aussi solide que lui (Résistance ${Number(actor.system?.toughness) || "?"} ou plus), il sera détruit, sans réparation possible${percuVitesse() ? " (à allure Rapide ou Maximale)" : ""}.</p>` : ""}
      <p class="te-note">Le conducteur fait un test de <b>Véhicules</b> contre <b>ND 6</b> (objet immobile, Règles p.125) puis indique le résultat. Percussion : Règles p.133.</p>
      ${champAllure(actor, allureChoc(td))}
      <label>Résultat du test <select name="res">
        <option value="echec">Échec : collision, le véhicule s'écrase contre le mur</option>
        <option value="simple" selected>Succès Simple : le mur et le véhicule prennent +1 DB</option>
        <option value="superieur">Succès Supérieur : le mur prend +1 DB</option>
        <option value="spectaculaire">Succès Spectaculaire : le mur prend +2 DB</option></select></label>
      <label>Dommages en plus (vitesse excessive, circonstances) <input type="number" name="plus" value="0" min="0" step="1" style="width:5em"></label>
      <p class="te-note">${percuVitesse() ? "Règle maison : la Résistance comptée dépend de l'allure (Au pas 0, Lente ÷3, Croisière ÷2, Rapide normal, Maximale ×1,5), pour les deux protagonistes. " : "Règles p.133 : la Percussion ne tient pas compte de la vitesse. "}Les dommages en plus s'ajoutent aux deux protagonistes.</p></div>`,
    buttons: [
      { action: "jet", label: "Faire lancer le test au conducteur", icon: "fa-solid fa-dice-d20", default: true, callback: (ev, b) => ({ mat: b.form.elements.mat.value, res: b.form.elements.res.value, vit: allureChoisie(actor, b.form), cle: b.form.elements.allure?.value, plus: Math.max(0, Number(b.form.elements.plus?.value) || 0) , jet: true }) }, { action: "ok", label: "Résultat choisi ci-dessus", icon: "fa-solid fa-car-burst", callback: (ev, b) => ({ mat: b.form.elements.mat.value, res: b.form.elements.res.value, vit: allureChoisie(actor, b.form), cle: b.form.elements.allure?.value, plus: Math.max(0, Number(b.form.elements.plus?.value) || 0) }) },
      { action: "non", label: "Renoncer", icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  if (!r || r === "non") { eteindreMur(); return; }
  if (r.jet) { r.res = await resultatViaJet(td, `percute un mur`, r.res, 6, "objet immobile, Règles p.125"); if (!r.res) { eteindreMur(); return; } }
  eteindreMur();
  if (!canvas.scene?.walls.has(wd.id)) return ui.notifications.warn("Ce mur a déjà été modifié entre-temps.");
  etat.bles = wd.getFlag(MOD, "degatsMur")?.bles ?? 0;
  const mat = MATERIAUX_MUR[r.mat], resV = Number(actor.system?.toughness) || 10, vit = r.vit;
  const torgDamage = await fonctionDegats();
  const calc = (dmg, res) => torgDamage ? torgDamage(dmg, res, {}) : { wounds: Math.max(0, Math.floor((dmg - res) / 5)), shocks: 0 };
  const rolls = [], lignes = [];
  let blessMur = 0, dmgVeh = 0;
  if (r.res === "echec") {
    const db = await lancerDB(2); if (db.roll) rolls.push(db.roll);
    dmgVeh = vit + db.total;
    lignes.push(`<b>Collision !</b> Le véhicule s'écrase contre le mur et s'arrête : ${vit} (allure) + 2 DB (${db.total}) = <b>${dmgVeh}</b> dommages au véhicule.`);
    lignes.push(`Passagers : mêmes dommages (${dmgVeh}), −2 avec ceinture, −4 avec airbags (Règles p.133).`);
  } else {
    const nMur = r.res === "spectaculaire" ? 2 : 1, nVeh = r.res === "simple" ? 1 : 0;
    const dbM = await lancerDB(nMur); if (dbM.roll) rolls.push(dbM.roll);
    const dbV = await lancerDB(nVeh); if (dbV.roll) rolls.push(dbV.roll);
    const P = r.plus || 0, txtP = P ? ` + ${P} (vitesse)` : "";
    const rV = partRes(resV, r.cle), rM = partRes(mat.res, r.cle), tf = txtFacteur(r.cle);
    const dmgMur = rV + dbM.total + P; dmgVeh = rM + dbV.total + P;
    blessMur = calc(dmgMur, mat.res).wounds;
    lignes.push(`Le mur (${mat.nom}, Résistance ${mat.res}) prend ${rV} (Résistance du véhicule ${resV}${tf}) + ${nMur} DB (${dbM.total})${txtP} = <b>${dmgMur}</b> → <b>${blessMur} Blessure(s)</b>.`);
    lignes.push(`Le véhicule prend ${rM} (${mat.res}${tf}) + ${nVeh ? `1 DB (${dbV.total})` : "0 DB"}${txtP} = <b>${dmgVeh}</b> dommages.`);
  }
  // dommages au véhicule (Blessures seulement ; le Choc va aux passagers)
  const dv = calc(dmgVeh, resV);
  if (vehiculeLeger(actor) && mat.res >= resV && pulverisable(r.cle)) {
    // moto, charrette, quad… contre un mur au moins aussi solide qu'eux : détruits, irrécupérables
    const max = Number(actor.system?.wounds?.max) || 1, deja = Number(actor.system?.wounds?.value) || 0;
    try { await actor.update({ "system.wounds.value": deja + Math.max(dv.wounds, max - deja + 1) }); } catch (e) {}
    try { await actor.setFlag(MOD, "irreparable", true); } catch (e) {}
    lignes.push(`→ <b>Véhicule léger pulvérisé</b> : détruit, irrécupérable.`);
  } else if (dv.wounds) try { await actor.update({ "system.wounds.value": (Number(actor.system?.wounds?.value) || 0) + dv.wounds }); lignes.push(`→ Véhicule : <b>${dv.wounds} Blessure(s)</b>.`); } catch (e) { lignes.push(`→ Véhicule : ${dv.wounds} Blessure(s) (à appliquer à la main).`); }
  else lignes.push("→ Véhicule : pas de Blessure.");
  // état du mur
  const total = (etat.bles ?? 0) + blessMur, sc = canvas.scene, g = sc.grid.size;
  const larg = Math.min(td.width, td.height) * g + g * 0.6;
  const aire = Math.max(1, td.width * td.height);           // autant de gravats que la taille du véhicule
  const tuiles = [];
  let breche = false;
  const Pi = pointSur(wd.c, m.r.t);
  await fumeeImpact(sc, Pi.x, Pi.y, Math.max(1.5, Math.sqrt(aire) * 1.4));
  if (blessMur > 0 && total >= mat.bles) {
    await ouvrirBreche(sc, wd, m.r.t, larg, r.mat);
    tuiles.push(...gravatsLeLong(sc, wd.c, m.r.t, larg, Math.round(4 * aire), r.mat));
    lignes.push(`<b>Le mur cède !</b> Une brèche de la largeur du véhicule s'ouvre, la voie est libre.`);
    breche = true;
  } else {
    if (blessMur > 0 || r.res !== "echec") tuiles.push(...gravatsLeLong(sc, wd.c, m.r.t, larg, Math.round((blessMur > 0 ? 1.5 : 0.75) * aire), r.mat));
    try { await wd.update({ [`flags.${MOD}.degatsMur`]: { bles: total, x: Math.round(Pi.x), y: Math.round(Pi.y) }, [`flags.${MOD}.materiau`]: r.mat }); } catch (e) {}
    lignes.push(total > 0 ? `<b>Le mur tient, fissuré</b> (${total}/${mat.bles} Blessure(s)). Le véhicule est arrêté net.` : `<b>Le mur tient.</b> Le véhicule est arrêté net.`);
  }
  if (tuiles.length && actif("traces")) try { await sc.createEmbeddedDocuments("Tile", tuiles); } catch (e) {}
  const issue = breche ? { txt: "Mur brisé", classe: "specta" } : r.res === "echec" ? { txt: "Collision", classe: "mishap" } : total > 0 ? { txt: `Mur fissuré ${total}/${mat.bles}`, classe: "bon" } : { txt: "Le mur tient", classe: "echec" };
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }), rolls,
    flags: { [MOD]: { impact: { titre: `percute un mur (${mat.nom})`, issue: issue.txt, classe: issue.classe, details: lignes.map(texteSeul) } } },
    content: `<div class="te-percussion"><h3><i class="fa-solid fa-car-burst"></i> ${tok.name} percute un mur</h3><p>${lignes.join("</p><p>")}</p></div>` });
  return breche;
}
/* ----- Percuter n'importe quoi : mur, ou jeton (caisse, arbre, autre véhicule, créature) ----- */
function jetonSousPercu(p, tok) {
  const exclus = new Set([tok.id, ...((RIDE_API()?.RiderTokens?.(tok.document) ?? []).map(t => t.id ?? t.object?.id))]);
  const sous = canvas.tokens.placeables.filter(t => !exclus.has(t.id) && t.visible !== false && t.bounds?.contains(p.x, p.y));
  return sous.sort((a, b) => (b.document.elevation ?? 0) - (a.document.elevation ?? 0))[0] ?? null;
}
function allumerJeton(t) {
  eteindreMur();
  if (!t) return;
  const gr = new PIXI.Graphics(), b = t.bounds, ep = Math.max(5, canvas.grid.size * 0.08);
  if (V8()) gr.rect(b.x, b.y, b.width, b.height).stroke({ width: ep, color: 0xff7a00, alpha: 0.95 });
  else { gr.lineStyle(ep, 0xff7a00, 0.95); gr.drawRect(b.x, b.y, b.width, b.height); }
  gr.filters = [new PIXI.BlurFilter(2)]; gr.eventMode = "none";
  canvas.controls.addChild(gr); surbrillanceMur.g = gr;
}
function choisirCibleSurCarte(tok) {
  return new Promise((resolve) => {
    ui.notifications.info(`${tok.name} : clique sur ce qu'il doit percuter — mur, objet, véhicule, créature (Échap pour annuler).`);
    const vue = canvas.app.view, g = canvas.grid.size;
    const pt = (ev) => canvas.canvasCoordinatesFromClient({ x: ev.clientX, y: ev.clientY });
    const cible = (p) => { const j = jetonSousPercu(p, tok); if (j) return { jeton: j }; return murLePlusProche(p, g * 0.6); };
    const survol = (ev) => { const c = cible(pt(ev)); if (c?.jeton) allumerJeton(c.jeton); else allumerMur(c?.w ?? null); };
    const fin = (r) => { vue.removeEventListener("pointermove", survol); vue.removeEventListener("pointerdown", clic, true); window.removeEventListener("keydown", touche, true); resolve(r); };
    const touche = (ev) => { if (ev.key === "Escape") { eteindreMur(); fin(null); } };
    const clic = (ev) => {
      if (ev.button !== 0) return;
      const c = cible(pt(ev)); if (!c) return;
      ev.preventDefault(); ev.stopPropagation(); fin(c);
    };
    vue.addEventListener("pointermove", survol); vue.addEventListener("pointerdown", clic, true); window.addEventListener("keydown", touche, true);
  });
}
/* Le véhicule se tourne vers la cible puis roule jusqu'à la toucher */
async function approcher(td, c) {
  const g = td.parent.grid.size;
  const centre = () => ({ x: td.x + td.width * g / 2, y: td.y + td.height * g / 2 });
  let C = centre();
  const P = c.jeton ? c.jeton.center : { x: c.r.x, y: c.r.y };
  // 1) se tourner vers la cible
  const cap = capDepuis(C.x, C.y, P.x, P.y);
  if (cap !== undefined && actif("orientation") && estRect(td)) {
    const voulu = (((cap - avantDe(td)) % 360) + 360) % 360;
    if (voulu !== ((((td.getFlag(MOD, "orient")?.angle ?? 0) % 360) + 360) % 360) || !td.getFlag(MOD, "orient")) {
      try { await orienter(td, voulu); } catch (e) { console.warn("Torg-MJ | orientation", e); }
      C = centre();
    }
  }
  // 2) avancer jusqu'au contact
  const dx = P.x - C.x, dy = P.y - C.y, L = Math.hypot(dx, dy);
  if (L < 1) return;
  const ux = dx / L, uy = dy / L, W = td.width * g, H = td.height * g;
  let t;
  if (c.jeton) {
    // boîtes alignées : premier instant où elles se touchent le long du trajet
    const b = c.jeton.bounds, sx = (W + b.width) / 2, sy = (H + b.height) / 2;
    const tx = Math.abs(ux) > 1e-6 ? (Math.abs(dx) - sx) / Math.abs(ux) : (Math.abs(dx) < sx ? -Infinity : Infinity);
    const ty = Math.abs(uy) > 1e-6 ? (Math.abs(dy) - sy) / Math.abs(uy) : (Math.abs(dy) < sy ? -Infinity : Infinity);
    t = Math.max(tx, ty);
  } else t = L - (Math.abs(ux) * W + Math.abs(uy) * H) / 2;
  t -= 2;   // s'arrêter au ras
  if (!Number.isFinite(t) || t <= 1) return;
  await deplacerLibre(td, { x: Math.round(td.x + ux * t), y: Math.round(td.y + uy * t) });
}
/* Défense de la cible contre une percussion : Esquive (avec sa Défense active si elle l'a déclarée, Règles p.115),
   défense du véhicule (Véhicules du pilote + MA) pour un véhicule, ND 6 pour un objet immobile. */
function defenseCible(cible, objet) {
  if (objet) return { nd: 6, texte: "objet immobile, Règles p.125" };
  const a = cible.actor, d = a?.system?.defenses ?? {};
  if (a?.type === "vehicle") { const v = Number(d.vehicle?.value ?? d.vehicle); return Number.isFinite(v) && v > 0 ? { nd: v, texte: "défense du véhicule" } : { nd: 10, texte: "défense du véhicule inconnue, ND 10" }; }
  const esq = Number(d.dodge?.value ?? d.dodge) || Number(a?.system?.attributes?.dexterity?.value) || 10;
  const act = Number(d.activeDefense) || 0;
  return { nd: esq + act, texte: act ? `Esquive ${esq} + Défense active ${act}` : `Esquive ${esq}` };
}
/* Percussion d'un jeton (Règles p.133) ; objet sans fiche : objet immobile, ND 6 (p.125) */
async function percuterJeton(tok, cible) {
  const td = tok.document, actor = tok.actor, ca = cible.actor;
  if (actor?.type !== "vehicle") return ui.notifications.warn("Seul un véhicule peut percuter.");
  const resC = ca?.type === "vehicle" ? Number(ca.system?.toughness) : Number(ca?.system?.defenses?.toughness ?? ca?.system?.toughness);
  const objet = !Number.isFinite(resC) || resC <= 0;
  const optsMat = Object.entries(MATERIAUX_MUR).map(([k, v]) => `<option value="${k}" ${k === "bois" ? "selected" : ""}>${v.nom} — Résistance ${v.res}, ${v.bles} Blessure(s)</option>`).join("");
  const r = await foundry.applications.api.DialogV2.wait({
    window: { title: `${tok.name} percute ${cible.name}`, icon: "fa-solid fa-car-burst" },
    position: { width: 620, left: Math.max(20, Math.round((window.innerWidth - 620) / 2)), top: Math.max(60, Math.round(window.innerHeight * 0.22)) },
    content: `<div class="te-aura-form">
      ${objet ? `<label>De quoi est fait « ${cible.name} » ? <select name="mat">${optsMat}</select></label>
        <p class="te-note">Objet immobile : test de <b>Véhicules</b> du conducteur contre <b>ND 6</b> (Règles p.125).</p>`
        : `<p><b>${cible.name}</b> : Résistance ${resC}. Test de <b>Véhicules</b> du conducteur contre sa <b>défense : ${defenseCible(cible, false).nd}</b> (${defenseCible(cible, false).texte}). Si la cible a déclaré une Défense active à son tour, elle compte déjà. Règles p.133.</p>`}
      ${champAllure(actor, allureChoc(td))}
      <label>Résultat du test <select name="res">
        <option value="echec">Échec : ${objet ? "collision, le véhicule s'écrase dessus" : "la cible esquive"}</option>
        <option value="simple" selected>Succès Simple : les deux prennent +1 DB</option>
        <option value="superieur">Succès Supérieur : la cible prend +1 DB</option>
        <option value="spectaculaire">Succès Spectaculaire : la cible prend +2 DB</option></select></label>
      <label>Dommages en plus (vitesse excessive, circonstances) <input type="number" name="plus" value="0" min="0" step="1" style="width:5em"></label>
      <p class="te-note">${percuVitesse() ? "Règle maison : la Résistance comptée dépend de l'allure (Au pas 0, Lente ÷3, Croisière ÷2, Rapide normal, Maximale ×1,5), pour les deux protagonistes. " : "Règles p.133 : la Percussion ne tient pas compte de la vitesse. "}Les dommages en plus s'ajoutent aux deux protagonistes.</p></div>`,
    buttons: [
      { action: "jet", label: "Faire lancer le test au conducteur", icon: "fa-solid fa-dice-d20", default: true, callback: (ev, b) => ({ mat: b.form.elements.mat?.value, res: b.form.elements.res.value, vit: allureChoisie(actor, b.form), cle: b.form.elements.allure?.value, plus: Math.max(0, Number(b.form.elements.plus?.value) || 0) , jet: true }) }, { action: "ok", label: "Résultat choisi ci-dessus", icon: "fa-solid fa-car-burst", callback: (ev, b) => ({ mat: b.form.elements.mat?.value, res: b.form.elements.res.value, vit: allureChoisie(actor, b.form), cle: b.form.elements.allure?.value, plus: Math.max(0, Number(b.form.elements.plus?.value) || 0) }) },
      { action: "non", label: "Renoncer", icon: "fa-solid fa-xmark" }],
    rejectClose: false
  });
  eteindreMur();
  if (!r || r === "non") return;
  if (r.jet) {
    const def = defenseCible(cible, objet);
    r.res = await resultatViaJet(td, `percute ${cible.name}`, r.res, def.nd, def.texte); if (!r.res) return;
  }
  const mat = objet ? MATERIAUX_MUR[r.mat] : null, resCible = objet ? mat.res : resC;
  const resV = Number(actor.system?.toughness) || 10, vit = r.vit;
  const torgDamage = await fonctionDegats();
  const calc = (dmg, res) => torgDamage ? torgDamage(dmg, res, {}) : { wounds: Math.max(0, Math.floor((dmg - res) / 5)), shocks: 0 };
  const rolls = [], lignes = [];
  let dmgVeh = 0, dmgCible = 0;
  if (r.res === "echec") {
    if (objet) {
      const db = await lancerDB(2); if (db.roll) rolls.push(db.roll);
      dmgVeh = vit + db.total;
      lignes.push(`<b>Collision !</b> ${vit} (allure) + 2 DB (${db.total}) = <b>${dmgVeh}</b> dommages au véhicule (Règles p.133).`);
      lignes.push(`Passagers : mêmes dommages, −2 avec ceinture, −4 avec airbags.`);
    } else lignes.push(`<b>${cible.name} esquive !</b> Personne n'est touché.`);
  } else {
    const nC = r.res === "spectaculaire" ? 2 : 1, nV = r.res === "simple" ? 1 : 0;
    const dbC = await lancerDB(nC); if (dbC.roll) rolls.push(dbC.roll);
    const dbV = await lancerDB(nV); if (dbV.roll) rolls.push(dbV.roll);
    const P = r.plus || 0, txtP = P ? ` + ${P} (vitesse)` : "";
    const rV = partRes(resV, r.cle), rC = partRes(resCible, r.cle), tf = txtFacteur(r.cle);
    dmgCible = rV + dbC.total + P; dmgVeh = rC + dbV.total + P;
    lignes.push(`${cible.name} prend ${rV} (Résistance du véhicule ${resV}${tf}) + ${nC} DB (${dbC.total})${txtP} = <b>${dmgCible}</b> dommages.`);
    lignes.push(`Le véhicule prend ${rC} (Résistance de ${cible.name} ${resCible}${tf}) + ${nV ? `1 DB (${dbV.total})` : "0 DB"}${txtP} = <b>${dmgVeh}</b> dommages.`);
  }
  const blesser = async (a, nom, dmg, res, vehicule) => {
    if (!dmg) return;
    const d = calc(dmg, res);
    if (!a) { lignes.push(`→ ${nom} : ${d.wounds} Blessure(s).`); return d; }
    const maj = {};
    if (d.wounds && typeof a.system?.wounds?.value === "number") maj["system.wounds.value"] = a.system.wounds.value + d.wounds;
    if (!vehicule && d.shocks && typeof a.system?.shock?.value === "number") maj["system.shock.value"] = a.system.shock.value + d.shocks;
    try { if (Object.keys(maj).length) await a.update(maj); } catch (e) {}
    lignes.push(`→ ${nom} : <b>${d.wounds} Blessure(s)</b>${vehicule ? (d.shocks ? `, ${d.shocks} Choc pour chaque passager` : "") : `, ${d.shocks} Choc`}.`);
    return d;
  };
  await blesser(actor, tok.name, dmgVeh, resV, true);
  let brise = false;
  if (objet) {
    const d = dmgCible ? calc(dmgCible, resCible) : { wounds: 0 };
    brise = d.wounds >= mat.bles;
    lignes.push(dmgCible ? (brise ? `→ <b>${cible.name} est brisé</b> (${d.wounds} Blessure(s)).` : `→ ${cible.name} tient (${d.wounds}/${mat.bles} Blessure(s)).`) : "");
  } else await blesser(ca, cible.name, dmgCible, resCible, ca?.type === "vehicle");
  const P = cible.center;
  await fumeeImpact(canvas.scene, P.x, P.y, Math.max(1.2, Math.sqrt(Math.max(1, td.width * td.height))));
  const issue = r.res === "echec" ? (objet ? { txt: "Collision", classe: "mishap" } : { txt: "Esquivé", classe: "echec" })
    : brise ? { txt: "Objet brisé", classe: "specta" } : { txt: "Percuté", classe: "bon" };
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }), rolls,
    flags: { [MOD]: { impact: { titre: `percute ${cible.name}`, issue: issue.txt, classe: issue.classe, details: lignes.filter(Boolean).map(texteSeul) } } },
    content: `<div class="te-percussion"><h3><i class="fa-solid fa-car-burst"></i> ${tok.name} percute ${cible.name}</h3><p>${lignes.filter(Boolean).join("</p><p>")}</p></div>` });
}
/* Bouton dans le menu clic droit des véhicules */
Hooks.on("renderTokenHUD", (hud, html) => {
  if (!actif("percussion")) return;
  const tok = hud.object, td = tok?.document;
  if (!game.user.isGM || tok.actor?.type !== "vehicle") return;   // les murs ne se modifient que par le MJ
  const el = html instanceof HTMLElement ? html : html?.[0];
  const col = el?.querySelector(".col.left") ?? el?.querySelector(".col.right");
  if (!col || col.querySelector('[data-action="te-percuter"]')) return;
  const b = document.createElement("button"); b.type = "button"; b.className = "control-icon"; b.dataset.action = "te-percuter";
  b.dataset.tooltip = "Percuter (puis clique sur un mur, un objet, un véhicule, une créature…)";
  b.innerHTML = `<i class="fa-solid fa-car-burst"></i>`;
  b.addEventListener("click", async (ev) => {
    ev.preventDefault(); ev.stopPropagation(); hud.close?.();
    const c = await choisirCibleSurCarte(tok); if (!c) return;
    try {
      await approcher(tok.document, c);
      if (c.jeton) { eteindreMur(); await percuterJeton(tok, c.jeton); }
      else { allumerMur(c.w); await percuterMur(tok, c); }
    } catch (e) { console.warn("Torg-MJ | percussion", e); eteindreMur(); }
  });
  col.appendChild(b);
});
/* Un véhicule qu'on fait passer à travers un mur (le MJ n'est pas bloqué par les murs) : même question.
   On suit toute l'emprise du véhicule (centre, coins, milieux des bords), pas seulement son centre,
   et aussi le cas où l'on déplace le conducteur (Rideable déplace alors le véhicule et le bloquait sans rien dire). */
function pointsEmprise(td) {
  const g = td.parent.grid.size, W = td.width * g, H = td.height * g, m = g * 0.2;
  const xs = [m, W / 2, W - m], ys = [m, H / 2, H - m], out = [];
  for (const x of xs) for (const y of ys) out.push({ dx: x, dy: y });
  return out;
}
function murCoupeRect(c, r) {
  const [x1, y1, x2, y2] = c;
  const dedans = (x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
  if (dedans(x1, y1) || dedans(x2, y2)) return true;
  const P = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
  for (let i = 0; i < 4; i++) {
    const a = P[i], b = P[(i + 1) % 4];
    if (foundry.utils.lineSegmentIntersects({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, { x: x1, y: y1 }, { x: x2, y: y2 })) return true;
  }
  return false;
}
function murSurTrajet(td, positions) {
  const g = td.parent.grid.size, m = g * 0.2;
  // murs déjà sous le véhicule au départ : ignorés (sinon chaque déplacement déclencherait la question)
  const depart = { x: positions[0].x + m, y: positions[0].y + m, w: td.width * g - 2 * m, h: td.height * g - 2 * m };
  // Hauteur des murs (24/12, demande de Jérémy) : 2,50 m par défaut, ou la hauteur notée sur le mur par le module des cartes.
  // Un véhicule aérien (zeppelin, avion…) ou un jeton plus haut que le mur passe au-dessus : pas de percussion.
  if (String(td.actor?.system?.type ?? "").toLowerCase() === "air") return null;
  const alt = Number(td.elevation) || 0;
  const hauteurMur = (w) => Number(w.document.getFlag?.("torg-scenarios", "hauteur")) || HAUTEUR_MUR;
  const murs = canvas.walls.placeables.filter(w => murBloquant(w) && !murCoupeRect(w.document.c, depart) && alt <= hauteurMur(w));
  const pts = pointsEmprise(td);
  for (let i = 1; i < positions.length; i++) {
    let meilleur = null;
    for (const p of pts) {
      const a = { x: positions[i - 1].x + p.dx, y: positions[i - 1].y + p.dy }, b = { x: positions[i].x + p.dx, y: positions[i].y + p.dy };
      for (const w of murs) {
        const [x1, y1, x2, y2] = w.document.c;
        const x = foundry.utils.lineSegmentIntersection(a, b, { x: x1, y: y1 }, { x: x2, y: y2 });
        if (x && (!meilleur || x.t0 < meilleur.x.t0)) meilleur = { w, x };
      }
    }
    if (meilleur) {
      // la brèche se centre là où passe le CENTRE du véhicule (pas le coin qui a touché en premier)
      const c0 = { x: positions[i - 1].x + td.width * g / 2, y: positions[i - 1].y + td.height * g / 2 }, c1 = { x: positions[i].x + td.width * g / 2, y: positions[i].y + td.height * g / 2 };
      const [x1, y1, x2, y2] = meilleur.w.document.c;
      let centre = null; try { centre = foundry.utils.lineLineIntersection(c0, c1, { x: x1, y: y1 }, { x: x2, y: y2 }); } catch (e) {}
      if (centre && Number.isFinite(centre.x)) meilleur.centre = { x: centre.x, y: centre.y };
      meilleur.i = i;
      return meilleur;
    }
  }
  return null;
}
/* Dernière position, sur le trajet, où le véhicule ne touche pas encore le mur (calée sur la grille) */
function arretAvantMur(vd, positions, hit) {
  const A = positions[hit.i - 1], B = positions[hit.i], L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
  const g = vd.parent.grid.size, pas = (g / 4) / L;
  const caler = (p) => { try { return vd.getSnappedPosition?.(p) ?? p; } catch (e) { return p; } };
  for (let t = Math.min(1, hit.x.t0); t > 0; t -= pas) {
    const c = caler({ x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t });
    if (Math.hypot(c.x - A.x, c.y - A.y) < 1) break;
    if (!murSurTrajet(vd, [A, c])) return c;
  }
  return A;
}
async function deplacerLibre(vd, p) {
  if (Math.abs(p.x - vd.x) < 1 && Math.abs(p.y - vd.y) < 1) return;
  vd._teLibre = true;
  try { await vd.update({ x: p.x, y: p.y }); } catch (e) {} finally { vd._teLibre = false; }
  for (let i = 0; i < 40 && vd.object?.animationContexts?.size; i++) await new Promise(r => setTimeout(r, 100));
}
/* ----- Allure du véhicule au moment du choc (règle maison) -----
   Les Règles (p.133) prennent la Vitesse Maximale pour une Collision, ce qui ne colle pas à une petite carte de combat.
   Le MJ choisit l'allure : lente (20 km/h au plus, un tiers de la vitesse max. pour les engins lents), croisière (moitié de la vitesse max.), maximale.
   Valeur = Table des Valeurs sur les km/h + 2, comme le calcule le système pour la vitesse max. */
const valeurKmh = (kmh) => kmh > 0 ? Math.round(5 * Math.log10(kmh)) + 2 : 0;
/* 5 vitesses : 1 au pas (≈5 km/h, comme un piéton), 2 Lente (¼ de la vitesse max.), 3 Croisière (½), 4 Rapide (¾), 5 Maximale */
const PART_ALLURE = { pas: 0, lente: 0.25, croisiere: 0.5, rapide: 0.75, max: 1 };
const kmhAllure = (kmh, k) => k === "pas" ? Math.min(5, kmh || 5) : Math.round((kmh || 0) * PART_ALLURE[k]);
function allures(actor) {
  const kmh = Number(actor?.system?.topSpeed?.kph) || 0;
  const max = Number(actor?.system?.topSpeed?.value) || valeurKmh(kmh) || 10;
  const v = (k) => Math.min(max, kmh ? valeurKmh(kmhAllure(kmh, k)) : max - 2 * (4 - Object.keys(PART_ALLURE).indexOf(k)));
  return { pas: v("pas"), lente: v("lente"), croisiere: v("croisiere"), rapide: v("rapide"), max, kmh };
}
function champAllure(actor, defaut = "lente") {
  const a = allures(actor);
  const o = (k, t) => `<option value="${k}" ${k === defaut ? "selected" : ""}>${t} — valeur ${a[k]}</option>`;
  return `<label>Allure au moment du choc <select name="allure">${["pas", "lente", "croisiere", "rapide", "max"].map(k => o(k, `${NOM_ALLURE[k]} (≈${kmhAllure(a.kmh, k) || "?"} km/h)`)).join("")}</select></label>`;
}
const allureChoisie = (actor, form) => allures(actor)[form?.elements?.allure?.value] ?? allures(actor).lente;
/* Règle maison (réglage « percuVitesse ») : la part « Résistance » des dégâts de Percussion dépend de l'allure au choc.
   Au pas 0 (seulement les DB), Lente ÷3, Croisière ÷2, Rapide ×1 (règle du livre, p.133), Maximale ×1,5. */
const FACTEUR_PERCU = { pas: 0, lente: 1 / 3, croisiere: 0.5, rapide: 1, max: 1.5 };
const percuVitesse = () => { try { return game.settings.get(MOD, "percuVitesse"); } catch (e) { return true; } };
const facteurPercu = (cle) => percuVitesse() ? (FACTEUR_PERCU[cle] ?? 1) : 1;
const partRes = (res, cle) => Math.floor(res * facteurPercu(cle));
const txtFacteur = (cle) => { if (!percuVitesse()) return ""; const f = { pas: "×0", lente: "÷3", croisiere: "÷2", max: "×1,5" }[cle]; return f ? ` ${f}, ${NOM_ALLURE[cle] ?? cle}` : ""; };
// moto, vélo… pulvérisés contre plus solide qu'eux : seulement à grande vitesse avec la règle maison
const pulverisable = (cle) => !percuVitesse() || !cle || cle === "rapide" || cle === "max";
Hooks.once("init", () => game.settings.register(MOD, "percuVitesse", {
  name: "Percussion selon la vitesse (règle maison)",
  hint: "La Résistance comptée dans les dégâts de Percussion dépend de l'allure au choc : Au pas 0 (seulement les dés bonus), Lente ÷3, Croisière ÷2, Rapide normal, Maximale ×1,5. Décoché : règle du livre (p.133), la vitesse ne compte pas.",
  scope: "world", config: true, type: Boolean, default: true }));

/* ----- Le test de conduite est lancé par le conducteur (son joueur, ou le MJ pour un PNJ), puis le MJ valide ----- */
const competenceConduite = (vd) => (estMonture(vd) || !!vd?.actor?.flags?.["torg-menaces"]?.monture) ? "beastRiding" : ({ air: "airVehicles", water: "waterVehicles" }[vd?.actor?.system?.type] ?? "landVehicles");
const NOM_COMP = { landVehicles: "Véhicules terrestres", airVehicles: "Véhicules aériens", waterVehicles: "Véhicules aquatiques", beastRiding: "Équitation" };
const CODE_RES = { 1: "echec", 2: "echec", 3: "simple", 4: "superieur", 5: "spectaculaire" };
const TXT_RES = { echec: "Échec", simple: "Succès Simple", superieur: "Succès Supérieur", spectaculaire: "Succès Spectaculaire" };
function conducteurDe(vd) {
  const F = RIDE_API();
  let ids = []; try { ids = (F?.RiderTokenIDs?.(vd) ?? []).map(x => x?.id ?? x); } catch (e) {}
  const riders = ids.map(id => vd.parent.tokens.get(id)).filter(Boolean);
  let pilote = null; try { pilote = riders.find(r => F?.isPilotedby?.(vd, r)); } catch (e) {}
  const tok = pilote ?? riders[0] ?? null; if (!tok?.actor) return null;
  const user = game.users.find(u => !u.isGM && u.active && tok.actor.testUserPermission?.(u, "OWNER")) ?? null;
  return { tok, actor: tok.actor, user };
}
function attendreJetConduite(actor, comp, delai = 300000) {
  return new Promise(res => {
    let fini = false;
    const id = Hooks.on("createChatMessage", (msg) => {
      const s = msg.system; if (!s?.testType || s.skillName !== comp) return;
      const aid = (s.actor ?? "").split(".").pop(); if (aid !== actor.id && msg.speaker?.actor !== actor.id) return;
      fini = true; Hooks.off("createChatMessage", id); res(s);
    });
    setTimeout(() => { if (!fini) { Hooks.off("createChatMessage", id); res(null); } }, delai);
  });
}
/* nd : difficulté à battre (défense de la cible, 6 pour un objet, 10 par défaut) ; le résultat est recalculé sur ce ND */
function niveauContre(s, nd) {
  if (!s) return null;
  const total = Number(s.skillValue || 0) + Number(s.bonus || 0) + Number(s.modifiers || 0);
  if (Number(s.rollTotal) === 1) return { code: "echec", total };
  const d = total - nd;
  return { code: d < 0 ? "echec" : d < 5 ? "simple" : d < 10 ? "superieur" : "spectaculaire", total };
}
async function resultatViaJet(vd, quoi, defaut = "simple", nd = null, ndTexte = "") {
  const c = conducteurDe(vd), comp = competenceConduite(vd);
  let code = null;
  if (c) {
    const att = attendreJetConduite(c.actor, comp);
    if (c.user) {
      game.socket.emit(CANAL, { type: "jetConduite", userId: c.user.id, actorUuid: c.actor.uuid, comp, titre: `${vd.name} ${quoi}` });
      ui.notifications.info(`${c.user.name} lance le test de ${NOM_COMP[comp]} de ${c.actor.name}…`);
    } else {
      const go = await foundry.applications.api.DialogV2.confirm({ window: { title: `${vd.name} ${quoi}` },
        content: `<p>Le conducteur est <b>${c.actor.name}</b> (sans joueur connecté). Lancer son test de <b>${NOM_COMP[comp]}</b> ?</p>`,
        yes: { label: "Lancer le test", icon: "fa-solid fa-dice-d20" }, no: { label: "Choisir à la main" } });
      if (go) c.actor.rollSkill(comp); else code = defaut;
    }
    if (!code) {
      const sm = await att;
      if (sm && nd != null) { const n = niveauContre(sm, nd); code = n?.code ?? null; ndTexte = `Total ${n?.total} contre ${nd}${ndTexte ? ` (${ndTexte})` : ""}. ` ; }
      else { code = sm ? CODE_RES[Number(sm.result)] : null; ndTexte = ""; }
    }
  } else ui.notifications.warn(`${vd.name} : personne à bord, choisis le résultat.`);
  // le MJ valide (ou corrige) le résultat
  const opts = Object.entries(TXT_RES).map(([k, t]) => `<option value="${k}" ${k === (code ?? defaut) ? "selected" : ""}>${t}</option>`).join("");
  return foundry.applications.api.DialogV2.wait({
    window: { title: `${vd.name} ${quoi} : résultat`, icon: "fa-solid fa-dice-d20" },
    content: `<div class="te-aura-form"><p>${code ? `${ndTexte || ""}Le test donne : <b>${TXT_RES[code]}</b>.` : "Pas de jet reçu."} Tu peux le corriger avant d'appliquer.</p><label>Résultat <select name="res">${opts}</select></label></div>`,
    buttons: [{ action: "ok", label: "Appliquer", icon: "fa-solid fa-check", default: true, callback: (ev, b) => b.form.elements.res.value },
              { action: "non", label: "Annuler", icon: "fa-solid fa-xmark" }],
    rejectClose: false
  }).then(v => (v && v !== "non") ? v : null);
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, async (msg) => {
    if (msg?.type !== "jetConduite" || msg.userId !== game.user.id) return;
    const actor = await fromUuid(msg.actorUuid); if (!actor) return;
    const go = await foundry.applications.api.DialogV2.wait({
      window: { title: msg.titre, icon: "fa-solid fa-car-burst" },
      content: `<p><b>${msg.titre}</b> !</p><p>Lance ton test de <b>${NOM_COMP[msg.comp] ?? msg.comp}</b> (${actor.name}).</p>
        ${msg.multi > 1 ? `<p style="border-left:4px solid #f39c12;padding-left:6px">⚠️ <b>${msg.multi} manœuvres = Actions multiples.</b><br>Dans la fenêtre du jet, règle <b>Actions multiples sur ${msg.multi}</b> (malus −${(msg.multi - 1) * 2}).</p>` : ""}`,
      buttons: [{ action: "ok", label: "Lancer le test", icon: "fa-solid fa-dice-d20", default: true }],
      rejectClose: false
    });
    if (go) actor.rollSkill(msg.comp);
  });
});

/* ----- Obstacle sur la route : le conducteur l'évite (Collision) ou le percute exprès (Percussion) — Règles p.133 ----- */
async function choixConducteur(vd, obstacle, passer = false) {
  const r = await foundry.applications.api.DialogV2.wait({
    window: { title: `${vd.name} : obstacle !`, icon: "fa-solid fa-triangle-exclamation" },
    position: { width: 520 },
    content: `<p><b>${vd.name}</b> arrive sur <b>${obstacle}</b>. Que fait le conducteur ?</p>
      <ul><li><b>Éviter</b> : faire un écart. Pas de test à allure Lente ; sinon ND 8 (Croisière) ou 10 (Maximale), ajusté selon le gabarit (deux-roues −1, gros véhicule +2) et la Maniabilité. En cas d'échec, Collision : dommages selon la vitesse.</li>
          <li><b>Percuter</b> : il fonce dessus exprès (test contre sa défense ; chacun prend la Résistance de l'autre).</li>
          ${passer ? "<li><b>Passer sans choc</b> : il passe au-dessus ou à côté (cible minuscule, personnage caché dessous, simple placement…).</li>" : ""}</ul>
      <p class="te-note">Règles p.133.</p>`,
    buttons: [{ action: "eviter", label: "Éviter (Collision)", icon: "fa-solid fa-person-falling-burst", default: true },
              { action: "percuter", label: "Percuter volontairement", icon: "fa-solid fa-car-burst" },
              ...(passer ? [{ action: "passer", label: "Passer sans choc", icon: "fa-solid fa-forward" }] : []),
              { action: "non", label: "S'arrêter là", icon: "fa-solid fa-xmark" }],
    rejectClose: false
  });
  return r ?? "non";
}
/* Difficulté du test selon l'allure (zone de manœuvre) : vert = pas de test, orange = Standard 10, rouge = Difficile 12 */
const ZONE_ALLURE = {
  arret: { coul: "vert", nd: null, txt: "Zone verte (à l'arrêt) : pas de test, il s'arrête à temps." },
  pas: { coul: "vert", nd: null, txt: "Zone verte (au pas) : pas de test, il manœuvre comme un piéton." },
  rapide: { coul: "orange", nd: 9, txt: "Zone orange (Rapide) : écart à bonne vitesse, test ND 9." },
  lente: { coul: "vert", nd: null, txt: "Zone verte (Lente) : pas de test, il contourne ou s'arrête à temps." },
  croisiere: { coul: "orange", nd: 8, txt: "Zone orange (Croisière) : un écart suffit, test ND 8." },
  max: { coul: "rouge", nd: 10, txt: "Zone rouge (Maximale) : écart à pleine vitesse, test ND 10." }
};
async function testCollision(tok, obstacle) {
  const td = tok.document, actor = tok.actor;
  const resV = Number(actor?.system?.toughness) || 10;
  const Z = { ...(ZONE_ALLURE[allureDe(td)] ?? ZONE_ALLURE.croisiere) };
  { const cl = classeVehicule(td), ma = Number(actor?.system?.maneuver) || 0;
    if (Z.nd == null && cl.k === "gros") Z.nd = 8;
    if (Z.nd != null) { Z.nd = Math.max(4, Z.nd + cl.adj - ma); Z.txt = `${Z.txt.replace(/ND.*$/, "")}ND ${Z.nd} (${cl.nom}${cl.adj ? ` ${cl.adj > 0 ? "+" : ""}${cl.adj}` : ""}, Maniabilité ${ma >= 0 ? "+" : ""}${ma}).`; } }
  const COUL = { vert: "#3ddc84", orange: "#f39c12", rouge: "#e74c3c" }[Z.coul];
  const r = await foundry.applications.api.DialogV2.wait({
    window: { title: `${tok.name} : Collision`, icon: "fa-solid fa-person-falling-burst" },
    position: { width: 560 },
    content: `<div class="te-aura-form">
      <p style="border-left:4px solid ${COUL};padding-left:6px"><b>${Z.txt}</b><br><small>Tu restes maître : tu peux quand même demander un test, ou changer le ND.</small></p>
      <p>Le conducteur fait un test de <b>Véhicules</b> (action gratuite). Dommages = valeur de l'allure + dés bonus.</p>
      <label>ND du test <input type="number" name="nd" value="${Z.nd ?? 8}" min="2" max="30" style="width:4em"></label>
      ${champAllure(actor, allureChoc(td))}
      <label>Résultat du test <select name="res">
        <option value="echec">Échec : allure + 2 DB</option>
        <option value="simple" selected>Succès Simple : allure + 1 DB</option>
        <option value="superieur">Succès Supérieur : allure, sans dé bonus</option>
        <option value="spectaculaire">Succès Spectaculaire : évité à la dernière seconde !</option></select></label>
      <p class="te-note">Règles p.133. Passagers : mêmes dommages, −2 avec ceinture, −4 avec airbags.</p>
      <hr><p><b>Dégagement</b> (après un succès Spectaculaire, ou si tu coches la case) : le véhicule se replace dans une zone autour de lui ; les cases rouges sont infranchissables (murs, véhicules, pions).</p>
      <label>Zone (cases) <input type="number" name="rayon" value="${RX_OUVERT.test(nomsVeh(td)) ? 6 : 4}" min="1" max="20" style="width:4em"></label>
      <label>Qui le place ? <select name="qui"><option value="joueur" selected>Le joueur qui conduit (zone)</option><option value="mj">Le MJ, librement (saut, cascade…)</option><option value="aucun">Personne : il reste là</option></select></label>
      <label><input type="checkbox" name="toujours"> Se dégager aussi après un Échec, Simple ou Supérieur</label></div>`,
    buttons: [...(Z.nd == null ? [{ action: "libre", label: "Évité sans test", icon: "fa-solid fa-check", default: true, callback: () => ({ libre: true }) }] : []),
              { action: "jet", label: "Faire lancer le test au conducteur", icon: "fa-solid fa-dice-d20", default: Z.nd != null, callback: (ev, b) => ({ nd: Number(b.form.elements.nd.value) || 10, res: b.form.elements.res.value, vit: allureChoisie(actor, b.form), cle: b.form.elements.allure?.value, rayon: Math.max(1, Number(b.form.elements.rayon.value) || 4), qui: b.form.elements.qui.value, toujours: b.form.elements.toujours.checked , jet: true }) }, { action: "ok", label: "Résultat choisi ci-dessus", icon: "fa-solid fa-check", callback: (ev, b) => ({ res: b.form.elements.res.value, vit: allureChoisie(actor, b.form), cle: b.form.elements.allure?.value, rayon: Math.max(1, Number(b.form.elements.rayon.value) || 4), qui: b.form.elements.qui.value, toujours: b.form.elements.toujours.checked }) },
              { action: "non", label: "Annuler", icon: "fa-solid fa-xmark" }],
    rejectClose: false
  });
  if (!r || r === "non") return { annule: true };
  if (r.libre) {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }),
      content: `<div class="te-percussion"><h3><i class="fa-solid fa-person-falling-burst"></i> ${tok.name} évite ${obstacle}</h3><p>Allure lente : le conducteur contourne ou s'arrête à temps, sans test.</p></div>` });
    return { evite: true };
  }
  if (r.jet) { r.res = await resultatViaJet(td, `tente d'éviter ${obstacle}`, r.res, r.nd, `allure ${nomAllure(td, allureDe(td)) ?? ""}`); if (!r.res) return { annule: true }; }
  const deg = { rayon: r.rayon, qui: r.qui };
  const fini = (out) => { if (deg.qui !== "aucun" && (r.res === "spectaculaire" || r.toujours)) lancerDegagement(td, deg); return out; };
  if (r.res === "spectaculaire") {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }),
      content: `<div class="te-percussion"><h3><i class="fa-solid fa-person-falling-burst"></i> ${tok.name} évite ${obstacle} !</h3><p>Succès Spectaculaire : le conducteur évite l'obstacle à la dernière seconde. Aucun dommage.</p></div>` });
    return fini({ evite: true });
  }
  const n = r.res === "echec" ? 2 : r.res === "simple" ? 1 : 0;
  const vit = r.vit;
  const db = await lancerDB(n);
  const dmg = vit + db.total;
  const torgDamage = await fonctionDegats();
  const d = torgDamage ? torgDamage(dmg, resV, {}) : { wounds: Math.max(0, Math.floor((dmg - resV) / 5)), shocks: 0 };
  try { if (d.wounds && typeof actor.system?.wounds?.value === "number") await actor.update({ "system.wounds.value": actor.system.wounds.value + d.wounds }); } catch (e) {}
  const lignes = [`${vit} (allure)${n ? ` + ${n} DB (${db.total})` : ""} = <b>${dmg}</b> dommages.`,
    `→ ${tok.name} : <b>${d.wounds} Blessure(s)</b>${d.shocks ? `, ${d.shocks} Choc pour chaque passager` : ""}.`,
    `Passagers : <b>${dmg}</b> dommages (−2 avec ceinture : ${dmg - 2} ; −4 avec airbags : ${dmg - 4}).`];
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }), rolls: db.roll ? [db.roll] : [],
    flags: { [MOD]: { impact: { titre: `Collision avec ${obstacle}`, issue: "Collision", classe: "mishap", details: lignes.map(texteSeul) } } },
    content: `<div class="te-percussion"><h3><i class="fa-solid fa-person-falling-burst"></i> ${tok.name} : collision avec ${obstacle}</h3><p>${lignes.join("</p><p>")}</p></div>` });
  return fini({ evite: false });
}

/* ----- Dégagement : le véhicule se replace dans une zone de N cases, cases infranchissables en rouge ----- */
function positionsDegagement(vd, rayon) {
  const g = vd.parent.grid.size, W = vd.width * g, H = vd.height * g, e = g * 0.1;
  const c0 = { x: vd.x + W / 2, y: vd.y + H / 2 };
  let exclus = new Set([vd.id]);
  try { for (const r of (RIDE_API()?.RiderTokenIDs?.(vd) ?? [])) exclus.add(r?.id ?? r); } catch (er) {}
  const autres = canvas.tokens.placeables.filter(t => !exclus.has(t.id) && !t.document.hidden && t.bounds);
  const murs = canvas.walls.placeables.filter(murBloquant);
  const out = [];
  for (let dy = -rayon; dy <= rayon; dy++) for (let dx = -rayon; dx <= rayon; dx++) {
    if (Math.hypot(dx, dy) > rayon + 0.01) continue;
    const c = { x: c0.x + dx * g, y: c0.y + dy * g };
    const rect = { x: c.x - W / 2 + e, y: c.y - H / 2 + e, w: W - 2 * e, h: H - 2 * e };
    let ok = !(dx === 0 && dy === 0);
    if (ok && autres.some(t => rect.x < t.bounds.x + t.bounds.width && rect.x + rect.w > t.bounds.x && rect.y < t.bounds.y + t.bounds.height && rect.y + rect.h > t.bounds.y)) ok = false;
    if (ok && murs.some(w => murCoupeRect(w.document.c, rect))) ok = false;
    if (ok) { try { if (CONFIG.Canvas.polygonBackends.move.testCollision(c0, c, { type: "move", mode: "any" })) ok = false; } catch (er) {} }
    out.push({ c, ok });
  }
  return out;
}
const _teZone = { g: null };
function effacerZone() { try { _teZone.g?.destroy({ children: true }); } catch (e) {} _teZone.g = null; }
function dessinerZone(vd, cases, survol) {
  effacerZone();
  const g = vd.parent.grid.size, gr = new PIXI.Graphics(), d = g * 0.42;
  for (const k of cases) {
    const col = k === survol ? 0xffffff : k.ok ? 0x3ddc84 : 0xe74c3c, a = k === survol ? 0.55 : k.ok ? 0.28 : 0.32;
    if (V8()) gr.rect(k.c.x - d, k.c.y - d, 2 * d, 2 * d).fill({ color: col, alpha: a });
    else { gr.beginFill(col, a); gr.drawRect(k.c.x - d, k.c.y - d, 2 * d, 2 * d); gr.endFill(); }
  }
  if (survol?.ok) {   // aperçu de l'emprise du véhicule
    const W = vd.width * g, H = vd.height * g;
    if (V8()) gr.rect(survol.c.x - W / 2, survol.c.y - H / 2, W, H).stroke({ width: 4, color: 0xffd34d, alpha: 0.95 });
    else { gr.lineStyle(4, 0xffd34d, 0.95); gr.drawRect(survol.c.x - W / 2, survol.c.y - H / 2, W, H); }
  }
  gr.eventMode = "none"; canvas.controls.addChild(gr); _teZone.g = gr;
}
function placerDansZone(vd, rayon, libre = false) {
  return new Promise((resolve) => {
    const cases = libre ? [] : positionsDegagement(vd, rayon);
    if (!libre && !cases.some(k => k.ok)) { ui.notifications.warn(`${vd.name} : aucune place libre à ${rayon} cases.`); return resolve(false); }
    ui.notifications.info(libre ? `${vd.name} : clique où le poser (Échap pour laisser en place).` : `${vd.name} : clique une case verte pour le replacer (Échap pour rester).`);
    const vue = canvas.app.view, g = vd.parent.grid.size;
    const pt = (ev) => canvas.canvasCoordinatesFromClient({ x: ev.clientX, y: ev.clientY });
    const plusProche = (p) => cases.reduce((m, k) => { const d = Math.hypot(k.c.x - p.x, k.c.y - p.y); return d < g * 0.5 && (!m || d < m.d) ? { k, d } : m; }, null)?.k ?? null;
    let survol = null;
    if (!libre) dessinerZone(vd, cases, null);
    const bouge = (ev) => { if (libre) return; const k = plusProche(pt(ev)); if (k !== survol) { survol = k; dessinerZone(vd, cases, survol); } };
    const fin = (v) => { vue.removeEventListener("pointermove", bouge); vue.removeEventListener("pointerdown", clic, true); window.removeEventListener("keydown", touche, true); effacerZone(); resolve(v); };
    const touche = (ev) => { if (ev.key === "Escape") fin(false); };
    const clic = async (ev) => {
      if (ev.button !== 0) return;
      const p = pt(ev);
      let c;
      if (libre) c = p; else { const k = plusProche(p); if (!k?.ok) return; c = k.c; }
      ev.preventDefault(); ev.stopPropagation();
      const snap = (v) => Math.round(v / (g / 2)) * (g / 2);
      const W = vd.width * g, H = vd.height * g;
      try { await deplacerLibre(vd, { x: snap(c.x - W / 2), y: snap(c.y - H / 2) }); } catch (e) { ui.notifications.warn("Déplacement refusé."); }
      fin(true);
    };
    vue.addEventListener("pointermove", bouge); vue.addEventListener("pointerdown", clic, true); window.addEventListener("keydown", touche, true);
  });
}
/* Qui place ? Le joueur du conducteur (sur son écran), sinon le MJ */
function joueurConducteur(vd) {
  const F = RIDE_API();
  let ids = []; try { ids = (F?.RiderTokenIDs?.(vd) ?? []).map(x => x?.id ?? x); } catch (e) {}
  const riders = ids.map(id => vd.parent.tokens.get(id)).filter(Boolean);
  let pilote = null; try { pilote = riders.find(r => F?.isPilotedby?.(vd, r)); } catch (e) {}
  for (const r of [pilote, ...riders].filter(Boolean)) {
    const u = game.users.find(u => !u.isGM && u.active && r.actor?.testUserPermission?.(u, "OWNER"));
    if (u) return u;
  }
  return null;
}
function lancerDegagement(vd, deg) {
  if (deg.qui === "mj") return placerDansZone(vd, deg.rayon, true);
  const u = joueurConducteur(vd);
  if (!u) return placerDansZone(vd, deg.rayon, false);
  game.socket.emit(CANAL, { type: "degagement", sceneId: vd.parent.id, vid: vd.id, rayon: deg.rayon, userId: u.id });
  ui.notifications.info(`${u.name} replace ${vd.name} (zone de ${deg.rayon} cases).`);
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, (msg) => {
    if (msg?.type !== "degagement" || msg.userId !== game.user.id || canvas.scene?.id !== msg.sceneId) return;
    const vd = canvas.scene.tokens.get(msg.vid); if (!vd) return;
    if (!vd.isOwner) return ui.notifications.warn(`Tu ne conduis pas ${vd.name} : le MJ doit le replacer.`);
    placerDansZone(vd, msg.rayon, false);
  });
});

function lancerPercussion(vd, hit, dest, positions) {
  if (vd._tePercuEnCours) return;
  vd._tePercuEnCours = true;
  const tok = vd.object;
  const r = distSegment(hit.centre ?? { x: hit.x.x, y: hit.x.y }, hit.w.document.c);
  vd._teCap = undefined; vd._teRotVoulue = undefined;
  setTimeout(async () => {
    let breche = false;
    try {
      // 1) le véhicule roule jusqu'au mur et s'y arrête
      await deplacerLibre(vd, arretAvantMur(vd, positions, hit));
      allumerMur(hit.w);
      // 2) éviter (Collision) ou percuter exprès
      const choix = await choixConducteur(vd, "un mur");
      if (choix === "eviter") { eteindreMur(); await testCollision(tok, "le mur"); }
      else if (choix === "percuter") breche = await percuterMur(tok, { w: hit.w, r });
      else eteindreMur();
    } catch (e) { console.warn("Torg-MJ | percussion", e); }
    finally { vd._tePercuEnCours = false; }
    // 3) mur brisé : il poursuit sa route (un autre mur plus loin reposera la question) ; sinon il reste bloqué contre l'obstacle
    if (breche && dest && !vd.actor?.statuses?.has?.("dead")) try { await vd.update({ x: dest.x, y: dest.y }); } catch (e) {}
  }, 50);
}
const etapes = (td, movement) => [{ x: td.x, y: td.y }, ...[...(movement.passed?.waypoints ?? []), ...(movement.pending?.waypoints ?? [])].map(p => ({ x: p.x, y: p.y })),
  ...(movement.destination ? [{ x: movement.destination.x, y: movement.destination.y }] : [])];
// Déplacement « sans contrainte » de Foundry (ou tout mode qui ignore les murs : téléportation…) : jamais de collision
function sansContrainte(td, movement) {
  // bouton MJ « Déplacement sans contrainte » du calque Jetons : Foundry ignore murs et coûts
  if (movement?.constrainOptions?.ignoreWalls) return true;
  if (game.user?.isGM) { try { if (game.settings.get("core", "unconstrainedMovement")) return true; } catch (e) {} }
  // action « displace » (déplacement par le MJ ou par du code, sans aucune contrainte)
  const wps = [...(movement?.passed?.waypoints ?? []), ...(movement?.pending?.waypoints ?? [])];
  return wps.some(w => w?.action === "displace") || movement?.destination?.action === "displace";
}
Hooks.on("preMoveToken", (td, movement, operation) => {
  try {
    if (td._teRotation || operation?.teOrient || libreSur(td) || sansContrainte(td, movement)) return;
    if (!game.user.isGM || !actif("percussion") || !canvas.ready || td.parent !== canvas.scene) return;
    // 1) on déplace le véhicule lui-même
    if (td.actor?.type === "vehicle") {
      if (td._teLibre || estMonture(td)) return;   // avance jusqu'à l'obstacle, déjà vérifiée ; une monture ne « percute » pas un mur
      if (!occupe(td)) return;                     // véhicule vide déplacé par le MJ : simple placement
      if (td._tePercuEnCours) return false;
      const pos = etapes(td, movement);
      const hit = murSurTrajet(td, pos); if (!hit) return;
      lancerPercussion(td, hit, movement.destination ? { x: movement.destination.x, y: movement.destination.y } : null, pos);
      return false;   // le déplacement s'arrête : on décide d'abord du sort du mur
    }
    // 2) on déplace le conducteur et Rideable fait suivre le véhicule
    let mode = null; try { mode = game.settings.get("Rideable", "RiderMovement"); } catch (e) {}
    if (mode !== "RiderMovement-moveridden" || !td.object) return;
    const v = porteurDe(td.object); if (v?.actor?.type !== "vehicle") return;
    const vd = v.document;
    if (vd._tePercuEnCours) return false;
    const pos = etapes(td, movement).map(p => ({ x: vd.x + (p.x - td.x), y: vd.y + (p.y - td.y) }));
    const hit = murSurTrajet(vd, pos); if (!hit) return;
    lancerPercussion(vd, hit, pos.at(-1), pos);
    return false;
  } catch (e) { console.warn("Torg-MJ | percussion", e); }
});


/* ===== 50. Dé forcé (pour les tests) : le prochain d20 lancé PAR LE MJ donne la valeur choisie =====
   Bouton d20 dans la barre du MJ (si l'option est cochée). Ex. 1 → contradiction, 20 puis 7 → relance explosive. */
const DES_FORCES = [];
function majBoutonDe() {
  const d = document.getElementById("te-de-force"); if (!d) return;
  d.classList.toggle("te-arme", DES_FORCES.length > 0);
  d.dataset.tooltip = DES_FORCES.length ? `Prochain d20 forcé : <b>${DES_FORCES.join(" puis ")}</b><br><small>clic pour changer ou annuler</small>` : "Forcer le prochain d20 (tests)<br><small>ne vaut que pour les jets lancés par le MJ</small>";
}
async function armerDeForce() {
  const r = await foundry.applications.api.DialogV2.wait({
    window: { title: "Forcer le prochain d20", icon: "fa-solid fa-dice-d20" },
    content: `<div class="te-aura-form"><p>Le prochain d20 que <b>tu</b> lances (MJ) donnera cette valeur, une seule fois. Pour un jet de joueur, lance-le toi-même depuis sa fiche.</p>
      <label>Valeur(s) <input type="text" name="v" value="${DES_FORCES.join(", ") || "1"}" placeholder="ex. 1   ou   20, 7"></label>
      <p class="te-note">1 à 4 avec un objet ou un pouvoir en contradiction → déconnexion. 10 ou 20 → relance (mets ensuite la valeur du dé relancé, ex. « 20, 7 »).</p></div>`,
    buttons: [
      { action: "ok", label: "Armer", icon: "fa-solid fa-check", default: true, callback: (ev, b) => b.form.elements.v.value },
      { action: "annuler", label: "Désarmer", icon: "fa-solid fa-xmark" }
    ], rejectClose: false
  });
  if (r === null || r === undefined) return;
  DES_FORCES.length = 0;
  if (r !== "annuler") for (const x of String(r).split(/[,; ]+/)) { const n = parseInt(x); if (n >= 1 && n <= 20) DES_FORCES.push(n); }
  majBoutonDe();
  ui.notifications.info(DES_FORCES.length ? `Prochain d20 forcé : ${DES_FORCES.join(" puis ")}.` : "Dé forcé désarmé.");
}
Hooks.once("init", () => {
  game.settings.register(MOD, "desForces", {
    name: "Bouton « dé forcé » (tests)", hint: "Ajoute un bouton d20 dans la barre du MJ : le prochain d20 lancé par le MJ donne la valeur choisie. Pratique pour tester une contradiction sans lancer vingt fois.",
    scope: "world", config: true, type: Boolean, default: true, requiresReload: true
  });
  const DT = foundry.dice?.terms?.DiceTerm ?? globalThis.DiceTerm;
  if (!DT?.prototype?.randomFace) { console.warn("Torg-MJ | dé forcé : randomFace introuvable"); return; }
  const orig = DT.prototype.randomFace;
  DT.prototype.randomFace = function (...args) {
    if (this.faces === 20 && DES_FORCES.length && game.user?.isGM) {
      const v = DES_FORCES.shift(); setTimeout(majBoutonDe, 0);
      if (!DES_FORCES.length) setTimeout(() => ui.notifications.info(`Dé forcé utilisé (${v}).`), 0);
      return v;
    }
    return orig.apply(this, args);
  };
});

/* ===== 51. Effet d'un sort / miracle / pouvoir posé sur la cible =====
   Beaucoup de sorts n'ont pas d'effet actif dans le système : rien n'apparaît sur la cible.
   Quand un pouvoir réussit (Simple ou mieux) contre des cibles et dure dans le temps, le module pose sur chaque cible
   un effet à son nom (durée en rounds si elle est en rounds/minutes), avec le texte du résultat obtenu.
   Son aura : celle réglée sur le sort, sinon malus (sort opposé à une défense de la cible) ou bonus (sort de soutien).
   L'effet disparaît tout seul à la fin de sa durée en combat ; sinon, on le retire à la main (fiche, onglet effets). */
function dureeEnRounds(txt) {
  const t = String(txt ?? "").toLowerCase();
  if (!t || /instantan/.test(t)) return { saute: true };
  let m = t.match(/(\d+)\s*rounds?/); if (m) return { rounds: Number(m[1]) };
  m = t.match(/(\d+)\s*minutes?/); if (m) return { rounds: Number(m[1]) * 6 };
  return { rounds: null, texte: txt };
}
const sortsPoses = new Set();
Hooks.on("createChatMessage", async (msg) => {
  try {
    if (!estMJActif() || !actif("auras")) return;
    const test = msg.system;
    if (test?.testType !== "power" || !(Number(test.result) >= 3) || !test.targets?.length || sortsPoses.has(msg.id)) return;
    const it = armeDuTest(test); if (!it) return;
    if (it.effects?.size) return;                       // le système (ou l'objet) gère déjà ses effets
    const d = dureeEnRounds(it.system?.duration); if (d.saute) return;
    if (it.system?.isAttack && !d.rounds) return;       // sort d'attaque sans durée : rien à poser
    sortsPoses.add(msg.id);
    const hostile = /^target|cible/i.test(String(it.system?.dn ?? ""));
    const aura = it.getFlag(MOD, "aura") ?? auraCat(hostile ? "malus" : "bonus");
    const niv = Number(test.result) >= 5 ? "outstanding" : Number(test.result) >= 4 ? "good" : "standard";
    const lib = { standard: "Simple", good: "Supérieur", outstanding: "Spectaculaire" }[niv];
    const texte = [it.system?.standard, niv !== "standard" ? it.system?.good : "", niv === "outstanding" ? it.system?.outstanding : ""].filter(Boolean).join("");
    const lanceur = test.actor ? fromUuidSync(test.actor) : null;
    for (const t of test.targets) {
      let a = null; try { a = fromUuidSync(t.uuid)?.actor ?? fromUuidSync(t.actorUuid); } catch (e) {}
      if (!a) continue;
      const deja = a.effects.find(e => e.origin === it.uuid && e.getFlag(MOD, "sortCible"));
      if (deja) try { await deja.delete(); } catch (e) {}
      const eff = {
        name: `${it.name} (${lib})`, img: it.img, origin: it.uuid, disabled: false,
        description: `<p><b>${foundry.utils.escapeHTML(lanceur?.name ?? "")}</b> — ${foundry.utils.escapeHTML(it.name)}, succès ${lib}. Durée : ${foundry.utils.escapeHTML(String(it.system?.duration ?? "?"))}.</p>${texte}`,
        flags: { [MOD]: { sortCible: true, aura } }
      };
      if (d.rounds && game.combat?.started) eff.duration = { rounds: d.rounds, startRound: game.combat.round, startTurn: game.combat.turn, combat: game.combat.id };
      try { await a.createEmbeddedDocuments("ActiveEffect", [eff]); } catch (e) { console.warn("Torg-MJ | effet de sort", e); }
    }
  } catch (e) { console.warn("Torg-MJ | effet de sort", e); }
});
/* fin de durée : à chaque changement de round, on retire les effets de sort expirés */
Hooks.on("updateCombat", async (combat, ch) => {
  if (!estMJActif() || !("round" in ch || "turn" in ch)) return;
  for (const cb of combat.combatants) {
    const a = cb.actor; if (!a) continue;
    const fini = a.effects.filter(e => e.getFlag(MOD, "sortCible") && e.duration?.rounds && (e.duration.remaining ?? 1) <= 0).map(e => e.id);
    if (fini.length) try { await a.deleteEmbeddedDocuments("ActiveEffect", fini); } catch (e) {}
  }
});

/* ===== 52. Animations d'attaque (Sequencer + JB2A gratuit, s'ils sont actifs) =====
   Un projectile part de l'attaquant vers chaque cible (raté = il passe à côté), puis un impact.
   Le fichier est choisi dans la base de Sequencer parmi plusieurs candidats : si aucun n'existe, rien ne se passe.
   Désactivé si Automated Animations est actif (pour ne pas doubler). */
const ANIM_CANDIDATS = {
  feu:    { tir: ["jb2a.fire_bolt.orange", "jb2a.fire_bolt", "jb2a.scorching_ray.01.orange", "jb2a.scorching_ray"], impact: ["jb2a.impact.fire.01.orange", "jb2a.explosion.01.orange", "jb2a.impact.008.orange"] },
  foudre: { tir: ["jb2a.chain_lightning.primary.blue", "jb2a.chain_lightning", "jb2a.lightning_bolt.narrow.blue", "jb2a.lightning_bolt", "jb2a.witch_bolt.blue", "jb2a.witch_bolt"], impact: ["jb2a.static_electricity.01.blue", "jb2a.static_electricity", "jb2a.impact.008.blue"] },
  givre:  { tir: ["jb2a.ray_of_frost.blue", "jb2a.ray_of_frost", "jb2a.snowball_toss"], impact: ["jb2a.impact_themed.ice_shard.blue", "jb2a.impact.frost", "jb2a.impact.008.blue"] },
  arcane: { tir: ["jb2a.magic_missile.purple", "jb2a.magic_missile", "jb2a.eldritch_blast.purple", "jb2a.eldritch_blast"], impact: ["jb2a.impact.010.purple", "jb2a.impact.008.purple", "jb2a.impact.004"] },
  laser:  { tir: ["jb2a.lasershot.red", "jb2a.lasershot", "jb2a.ray_of_frost.green"], impact: ["jb2a.impact.008.red", "jb2a.impact.004"] },
  tir:    { tir: ["jb2a.bullet.01.orange", "jb2a.bullet.01", "jb2a.bullet"], impact: ["jb2a.impact.004.orange", "jb2a.impact.004"] },
  melee:  { tir: [], impact: ["jb2a.melee_generic.slash.01.orange", "jb2a.melee_attack.01.trail", "jb2a.impact.004.orange", "jb2a.impact.004"] }
};
// Corps à corps : un souffle d'air de l'attaquant vers la cible, puis une onde de choc si ça touche
const ANIM_SOUFFLE = ["jb2a.gust_of_wind.veryfast", "jb2a.gust_of_wind.default", "jb2a.gust_of_wind", "jb2a.wind_stream.white", "jb2a.melee_attack.01.trail"];
const ANIM_ONDE = ["jb2a.side_impact.part.shockwave.blue", "jb2a.impact.ground_crack.white.01", "jb2a.impact.ground_crack.01", "jb2a.shockwave.01", "jb2a.impact.003.orange", "jb2a.impact.004.orange"];
function entreeSequencer(liste) {
  const db = globalThis.Sequencer?.Database; if (!db) return null;
  for (const k of liste) try { if (db.entryExists(k)) return k; } catch (e) {}
  return null;
}
Hooks.on("createChatMessage", surJet((msg) => {
  try {
    if (!actif("animations") || !globalThis.Sequence || !game.modules.get("sequencer")?.active) return;
    // Automated Animations actif : il fait déjà l'effet simple (une balle, un sort) ; on n'ajoute que ce qu'il ne fait pas : rafales et souffle du corps à corps
    const AA = !!game.modules.get("autoanimations")?.active;
    if (msg.author?.id !== game.user.id && !(game.user.isGM && !msg.author?.active)) return;   // une seule fois : chez l'auteur du jet
    const test = msg.system;
    if (!test || !["attack", "power"].includes(test.testType) || !test.targets?.length) return;
    if (test.testType === "power") return;   // sorts, miracles, psi : section 52 ter (lanceur, trajet, cible)
    const nat = natureAttaque(test); if (!nat.n) return;
    const nbRafale = nat.n === "tir" && nat.armeFeu && !nat.blast ? { seul: 1, courte: 5, longue: 10, nourrie: 18 }[modeDeTir(test, nat)] : 1;
    if (AA && !(nbRafale > 1 || nat.n === "melee")) return;
    let c = ANIM_CANDIDATS[nat.n] ?? ANIM_CANDIDATS.arcane;
    if (nat.n === "arcane") {   // sort d'attaque sans élément reconnu : couleur au hasard (violet, bleu, vert)
      const k = ["purple", "blue", "green"][Math.floor(Math.random() * 3)];
      c = { tir: [`jb2a.magic_missile.${k}`, `jb2a.eldritch_blast.${k}`, ...ANIM_CANDIDATS.arcane.tir], impact: [`jb2a.impact.010.${k}`, `jb2a.impact.008.${k}`, ...ANIM_CANDIDATS.arcane.impact] };
    }
    // Armes à zone (roquette, grenade…) : traînée de feu puis explosion ; armes de jet : pierre, flèche
    const nomArme = armeDuTest(test)?.name ?? "";
    if (nat.blast) c = { tir: ["jb2a.fireball.beam.orange", "jb2a.fireball.beam", ...c.tir], impact: ["jb2a.explosion.01.orange", "jb2a.explosion", "jb2a.fireball.explosion.orange", ...c.impact] };
    else if (test.skillName === "missileWeapons" || armeDuTest(test)?.type === "missileweapon") {
      const jet = /fronde|sling|pierre|caillou|rock|stone/i.test(nomArme) ? ["jb2a.boulder.toss.02.01.stone.brown", "jb2a.boulder.toss"]
        : ["jb2a.arrow.physical.white.01", "jb2a.arrow.physical", "jb2a.arrow"];
      c = { tir: [...jet, ...c.tir], impact: ["jb2a.impact.004.orange", "jb2a.impact.004"] };
    }
    const tir = entreeSequencer(c.tir), imp = entreeSequencer(c.impact);
    if (!tir && !imp) return;
    let att = null; try { att = test.actor ? fromUuidSync(test.actor) : null; } catch (e) {}
    const tokA = att ? (att.isToken ? att.token?.object : canvas.tokens.placeables.find(t => t.actor?.id === att.id)) : null;
    const seq = new Sequence();
    const nb = nbRafale;
    const souffle = nat.n === "melee" ? entreeSequencer(ANIM_SOUFFLE) : null, onde = nat.n === "melee" ? entreeSequencer(ANIM_ONDE) : null;
    for (const [n, t] of test.targets.entries()) {
      let tok = null; try { tok = fromUuidSync(t.uuid)?.object; } catch (e) {}
      if (!tok || tok.document.parent !== canvas.scene) continue;
      const m = String(t.actionTotalContent ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
      const touche = m ? Number(m[1]) >= Number(m[2]) : (Number(test.result) || 0) >= 3;
      // Rafale : une volée de balles à la cadence du son, dispersées, sur CHAQUE cible (les cibles suivantes un peu après, l'arme balaie) ;
      // manqué = elles passent toutes à côté. Avec Automated Animations, sa balle compte pour la première.
      if (tir && tokA && tokA !== tok && nb > 1) {
        const decal = n * Math.round(nb * CADENCE_RAFALE * 0.6);
        for (let i = AA ? 1 : 0; i < nb; i++) {
          const ok = touche && i % 3 !== 2;
          // les 3 premières balles pour tous ; les suivantes seulement sur les postes « bon » (qualité graphique)
          const eT = i < 3 ? seq.effect() : animDetail(seq);
          if (eT) eT.file(tir).atLocation(tokA).stretchTo(tok, { randomOffset: ok ? 0.6 : 0 }).missed(!ok).delay(decal + i * CADENCE_RAFALE);
          const eI = imp && ok && i % 2 === 0 ? (i < 3 ? seq.effect() : animDetail(seq)) : null;
          if (eI) eI.file(imp).atLocation(tok, { randomOffset: 0.6 }).scaleToObject(0.8).delay(decal + i * CADENCE_RAFALE + 250);
        }
        continue;
      }
      // Corps à corps : déplacement d'air vers la cible, puis entaille et onde de choc si ça touche
      if (nat.n === "melee") {
        const eS = souffle && tokA && tokA !== tok ? animDetail(seq) : null;
        if (eS) eS.file(souffle).atLocation(tokA).stretchTo(tok, { onlyX: false }).missed(!touche).opacity(0.8).fadeOut(250).delay(n * 300);
        if (touche) {
          if (imp && !AA) { const e = seq.effect().file(imp).atLocation(tok).scaleToObject(1.5).delay(n * 300 + 250); if (tokA && tokA !== tok) e.rotateTowards(tokA); }
          const eO = onde ? animDetail(seq) : null;
          if (eO) eO.file(onde).atLocation(tok).scaleToObject(1.8).opacity(0.85).delay(n * 300 + 350);
        }
        continue;
      }
      if (tir && tokA && tokA !== tok) seq.effect().file(tir).atLocation(tokA).stretchTo(tok).missed(!touche).waitUntilFinished(-500);
      if (imp && touche) seq.effect().file(imp).atLocation(tok).scaleToObject(nat.blast ? 3 : 1.4);
      else if (imp && nat.blast) seq.effect().file(imp).atLocation(tok, { randomOffset: 1.5 }).scaleToObject(3);   // roquette ratée : elle explose à côté
    }
    seq.play();
  } catch (e) { console.warn("Torg-MJ | animation", e); }
}));


/* ===== 52 ter. Effets de sorts : lanceur → trajet → cible =====
   Tout pouvoir (sort, miracle, psi) : 1) un effet autour du lanceur, même raté (plus pâle) ;
   2) un trajet vers chaque cible (projectile, rayon, jet de gaz…) ; raté = il passe à côté ;
   3) un effet sur chaque cible touchée (impact, aura, marqueur).
   La famille se devine : types de dégâts du système, puis NOM du pouvoir, puis début de sa description.
   Chaque case liste plusieurs fichiers JB2A : les variantes de la version payante d'abord, celles de la version gratuite ensuite ;
   le premier qui existe chez toi est pris (rien ne se passe si aucun n'existe). Inspiré des effets de D&D et de Warhammer 40k,
   uniquement avec des animations JB2A qui existent : ce qui manque est noté dans la to-do (doc « Effets-visuels-sorts »).
   Avec Automated Animations actif, les sorts d'attaque gardent son projectile : on n'ajoute que l'effet du lanceur. */
const J = (...l) => l.map(x => `jb2a.${x}`);
const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const SORT_FAMILLES = [
  // — états de l'esprit et du corps (avant les éléments : « sommeil de feu » reste un sommeil) —
  { n: "sommeil", rx: /sommeil|dormir|endorm|sleep|assoupi/i,
    lance: J("magic_signs.rune.enchantment", "cast_generic.sound.01.pinkteal"), trajet: J("energy_strands.range.standard.pink", "energy_strands.range.standard.purple.01"), cible: J("sleep.target.pink", "sleep.symbol.pink", "sleep.cloud.01.pink") },
  { n: "peur", rx: /peur|terreur|effroi|horreur|[ée]pouvant|fear|terror|panique|cauchemar/i,
    lance: J("magic_signs.rune.necromancy", "darkness.black"), trajet: J("energy_strands.range.standard.dark_purple", "energy_strands.range.standard.purple.01"), cible: J("markers.fear.dark_purple.01", "markers.horror.purple.01") },
  { n: "charme", rx: /charm|s[ée]duc|amiti[ée]|amour|envo[uû]t|fascin|persuad|suggest|domin|contr[ôo]le de l.esprit/i,
    lance: J("magic_signs.rune.enchantment", "cast_generic.sound.01.pinkteal"), trajet: J("energy_strands.range.standard.pink", "energy_strands.range.standard.purple.01"), cible: J("markers.heart.pink.01", "markers.heart.pink") },
  { n: "etourdir", rx: /[ée]tourd|confus|d[ée]sorient|vertige|stun|daze|hébét/i,
    lance: J("magic_signs.rune.enchantment"), trajet: J("energy_strands.range.standard.purple.01"), cible: J("markers.stun.purple.01", "dizzy_stars") },
  { n: "illusion", rx: /illusion|image miroir|mirroir|miroir|d[ée]doubl|leurre|mirage|fant[ôo]m(e|atique)? ?image|d[ée]guis|apparence/i, copies: true,
    lance: J("magic_signs.rune.illusion", "shimmer.01.blue"), trajet: [], cible: J("shimmer.01.blue", "shimmer") },
  { n: "invisible", rx: /invisib|camoufl|dissimul|disparai|cacher|occult/i,
    lance: J("magic_signs.rune.illusion", "shimmer.01.blue"), trajet: [], cible: J("smoke.puff.ring.01.white", "shimmer.01.blue") },
  { n: "teleport", rx: /t[ée]l[ée]port|clignot|blink|transloc|portail|porte dimension|passage|d[ée]placement instant/i,
    lance: J("misty_step.01.blue", "teleport.01.blue"), trajet: [], cible: J("misty_step.02.blue", "teleport.01.blue") },
  { n: "affaiblir", rx: /diminu|r[ée]duc|r[ée]tr[ée]ci|affaibl|faiblesse|ralent|lenteur|aveugl|maladr|fl[ée]tri|[ée]puis|fatigu|d[ée]bilit/i,
    lance: J("magic_signs.rune.necromancy"), trajet: J("energy_strands.range.standard.purple.01"), cible: J("condition.curse.01", "markers.stun.purple.01") },
  { n: "malediction", rx: /mal[ée]dic|mauvais (sort|œil|oeil)|curse|hex|envo[ûu]tement|ch[âa]timent|jet de sort/i,
    lance: J("magic_signs.rune.necromancy", "darkness.black"), trajet: J("energy_strands.range.standard.dark_red", "energy_strands.range.standard.purple.01"), cible: J("condition.curse.01", "markers.drop.red.01") },
  // — gaz, poison, acide : vert —
  { n: "poison", rx: /poison|venin|toxi|gaz|nuage|miasme|fum[ée]e|vapeur|spore|peste|pestil|infect|maladie/i,
    lance: J("fumes.04.complete.green", "smoke.puff.centered.green", "particles.inward.greenyellow.01.01", "fumes.04"),
    trajet: J("breath_weapons.poison.cone.green", "breath_weapons.acid.line.green", "smoke_line"), cible: J("markers.poison.dark_green.01", "fog_cloud.01.green", "fumes.04") },
  { n: "acide", rx: /acide|corros|dissou|ronge/i,
    lance: J("particles.inward.greenyellow.01.01", "cast_generic.earth.01.browngreen"), trajet: J("breath_weapons.acid.line.green", "ranged.04.projectile.01.green"), cible: J("liquid.splash.green", "markers.poison.dark_green.01", "liquid.splash.blue") },
  // — mort, ombre : vert, violet, noir —
  { n: "necro", rx: /n[ée]cro|mort|cadavre|squelet|zombi|mort.vivant|[âa]me|drain|vampir|vie vol|sang|osseu|ossement|putr|pourri|d[ée]compos|non.mort/i, variantes: () => hasard([
      { lance: J("darkness.green", "energy_strands.in.green.01"), trajet: J("disintegrate.green", "eldritch_blast.green", "witch_bolt.green"), cible: J("toll_the_dead.green.complete", "toll_the_dead.green.skull_smoke") },
      { lance: J("arms_of_hadar.dark_purple", "darkness.black"), trajet: J("eldritch_blast.dark_purple", "eldritch_blast.purple"), cible: J("markers.skull.purple.01", "black_tentacles.dark_purple") },
      { lance: J("darkness.black", "darkness.green"), trajet: J("disintegrate.dark_red", "disintegrate.green"), cible: J("toll_the_dead.green.shockwave", "eyes.01.dark_green.few") }]) },
  { n: "ombre", rx: /ombre|t[ée]n[èe]br|obscur|nuit|noirceur|shadow|dark|n[ée]ant|vide/i, variantes: () => hasard([
      { lance: J("darkness.black"), trajet: J("eldritch_blast.dark_purple", "eldritch_blast.purple"), cible: J("black_tentacles.dark_purple", "arms_of_hadar.dark_purple") },
      { lance: J("darkness.green", "darkness.black"), trajet: J("disintegrate.green"), cible: J("darkness.green", "eyes.01.dark_green.few") }]) },
  // — soin, sacré, protection, renfort —
  { n: "soin", rx: /soin|soign|gu[ée]ri|heal|cure|r[ée]g[ée]n|vitalit|r[ée]confort|r[ée]tabli|panse|cicatri|blessures/i,
    lance: J("cure_wounds", "healing_generic"), trajet: J("energy_strands.range.standard.green", "ranged.04.projectile.01.green"), cible: J("healing_generic.burst.greenorange", "healing_generic.03.burst.bluegreen", "cure_wounds") },
  { n: "sacre", rx: /b[ée]n[ée]di|b[ée]ni|sacr[ée]|saint|divin|pri[èe]re|miracle|foi|ange|c[ée]leste|lumi[èe]re sacr|bless|smite|ch[âa]tier|exorc|purif/i,
    lance: J("divine_smite.caster.blueyellow", "sacred_flame.source.yellow", "bless"), trajet: J("guiding_bolt.01.blueyellow"), cible: J("divine_smite.target.blueyellow", "sacred_flame.target.yellow", "condition.boon.01") },
  { n: "protection", rx: /prot[ée]g|protection|bouclier|shield|armure|barri[èe]re|ward|parade|d[ée]flect|r[ée]sist|immun|rempart|d[ée]fense/i,
    lance: J("ward.rune.yellow.01", "antilife_shell.blue_no_circle", "energy_field.01.blue"), trajet: [], cible: J("shield.01", "energy_field.02.above.blue", "markers.shield.green.01") },
  { n: "renfort", rx: /force|puissan|vitesse|h[âa]te|rapid|renfor|agilit|endurance|am[ée]lior|augment|vigueur|courage|h[ée]ro[iï]|inspir|rage|berserk/i,
    lance: J("on_token_buff.001.001.orangeyellow", "on_token_buff.001.001"), trajet: J("energy_strands.range.standard.orange", "ranged.02.projectile.01.yellow"), cible: J("on_token_buff.001.001.orangeyellow", "condition.boon.01", "twinkling_stars.points05.orange") },
  // — éléments —
  { n: "boule_de_feu", rx: /boule de feu|fireball|explosion de feu/i,
    lance: J("cast_generic.fire.01.orange"), trajet: J("fireball.beam.orange", "fire_bolt.orange"), cible: J("fireball.explosion.orange", "explosion.01.orange") },
  { n: "feu", rx: /feu|flamm|fire|incend|br[ûu]l|braise|lave|magma|soleil|chaleur|ardent|enfer/i,
    lance: J("cast_generic.fire.01.orange", "flames.orange.03.1x1"), trajet: J("fire_bolt.orange", "scorching_ray.01.orange", "fire_jet.orange"), cible: J("impact.fire.01.orange", "explosion.01.orange", "ground_cracks.orange.01") },
  { n: "glace", rx: /glace|givre|\bgel|froid|ice|frost|neige|blizzard|cristal/i,
    lance: J("cast_generic.water.02.blue", "impact.frost.white.01"), trajet: J("ray_of_frost.blue", "spell_projectile.ice_shard.blue", "snowball_toss"), cible: J("impact.frost.white.01", "ice_spikes.radial.burst.white", "side_impact.ice_shard.blue") },
  { n: "foudre", rx: /[ée]clair|foudre|lightning|[ée]lectr|tonnerre|orage|[ée]tincel/i,
    lance: J("static_electricity.01.blue"), trajet: J("chain_lightning.primary.blue", "lightning_bolt.narrow.blue", "witch_bolt.blue"), cible: J("static_electricity.02.blue", "lightning_strike.blue") },
  { n: "eau", rx: /\beau\b|vague|noy|pluie|mar[ée]e|torrent|aqua/i,
    lance: J("cast_generic.water.02.blue"), trajet: J("ranged.03.projectile.01.bluegreen", "liquid.splash_side.blue"), cible: J("impact.water.02.blue", "liquid.splash.blue", "water_splash") },
  { n: "air", rx: /vent|\bair\b|temp[êe]te|tourbillon|bourrasque|cyclone|souffle/i,
    lance: J("whirlwind.bluegrey"), trajet: J("gust_of_wind.veryfast", "wind_stream.white"), cible: J("whirlwind.bluegrey", "side_impact.part.shockwave.blue") },
  { n: "terre", rx: /pierre|roche|rocher|terre|s[ée]isme|tremblement|boue|sable|m[ée]tal|fer\b|acier/i,
    lance: J("cast_generic.earth.01.browngreen"), trajet: J("bolt.physical.orange", "ranged.01.projectile.01.dark_orange"), cible: J("impact.ground_crack.01.orange", "ground_cracks.orange.01", "falling_rocks") },
  { n: "nature", rx: /plante|ronce|liane|racine|v[ée]g[ée]t|bois|arbre|[ée]pine|entrav|enchev[êe]tr|toile|filet|lier|ligot|insecte|essaim|animal|b[êe]te/i,
    lance: J("cast_generic.earth.01.browngreen", "swirling_leaves"), trajet: J("ranged.04.projectile.01.green"), cible: J("entangle.green", "vine.complete.nature.single.01.green", "web.01") },
  { n: "son", rx: /\bson\b|sonique|cri|hurle|onde|choc|repouss|projet|t[ée]l[ée]kin|force invisible|poing/i,
    lance: J("thunderwave.center.blue", "soundwave.01.blue"), trajet: J("extras.tmfx.outpulse.line.01.normal", "energy_beam.normal.blue.01"), cible: J("shatter.blue", "side_impact.part.shockwave.blue") },
  { n: "lumiere", rx: /lumi[èe]re|lueur|[ée]clat|rayon|briller|aveuglant|[ée]blou|flash/i,
    lance: J("markers.light", "dancing_light"), trajet: J("guiding_bolt.01.blueyellow", "ranged.02.projectile.01.yellow"), cible: J("markers.light", "sacred_flame.target.yellow") },
  // — esprit, perception, psi —
  { n: "divination", rx: /percep|cartograph|\bcarte|plan du|rep[ée]r|d[ée]tect|vision|voir|clairvoy|divin(ation)?|lire|sens\b|localis|scrut|r[ée]v[ée]l|pist|trouv|analys|savoir|conna[iî]/i,
    lance: J("extras.tmfx.radar.circle.pulse.01.normal", "magic_signs.rune.divination", "detect_magic"), trajet: [], cible: J("hunters_mark.pulse.01.green", "eyes.01.dark_green.single") },
  { n: "psi", rx: /conscien|psi|mental|t[ée]l[ée]path|esprit|pens[ée]e|cerveau|m[ée]moire|psych|warp|[ée]ther/i,
    lance: J("energy_strands.02.marker.bluepurple", "energy_conduit.bluepurple.circle.01"), trajet: J("energy_strands.range.standard.purple.01", "energy_strands.range.multiple.purple.01"), cible: J("extras.tmfx.inpulse.circle.01.normal", "markers.stun.purple.01") }
];
// Indéterminé : effet arcanique, couleur au hasard (violet, bleu, vert)
const SORT_ARCANE = {
  violet: { lance: J("magic_signs.circle.02.evocation", "energy_strands.02.marker.bluepurple"), trajet: J("eldritch_blast.purple", "energy_strands.range.standard.purple.01"), cible: J("impact.010.purple", "energy_strands.02.marker.bluepurple", "extras.tmfx.outpulse.circle.01.normal") },
  bleu:   { lance: J("cast_generic.02.blue", "on_token_cast.initiate.001.instant.combined.blue"), trajet: J("magic_missile", "ranged_missile.missile_only.001.blue", "ranged_helix.Helix_only.001.blue"), cible: J("ranged_missile.hit.001.blue", "impact.001.blue") },
  vert:   { lance: J("energy_strands.in.green.01", "particles.swirl.greenyellow.01.01"), trajet: J("ranged.04.projectile.01.green", "energy_strands.range.standard.green"), cible: J("hunters_mark.pulse.01.green", "ranged.04.instant.01.green") }
};
function familleSort(test) {
  const tr = new Set(test.attackTraits ?? []);
  const it = armeDuTest(test);
  const parNom = (n) => SORT_FAMILLES.find(f => f.n === n);
  const nom = it?.name ?? "", desc = String(it?.system?.description ?? "").replace(/<[^>]+>/g, " ").slice(0, 250);
  // le nom d'abord (« Boule de feu » est du feu même si sa description parle de protection), puis les traits du système, puis la description
  for (const f of SORT_FAMILLES) if (f.rx.test(nom)) return f;
  if (tr.has("fireDamage")) return parNom("feu");
  if (tr.has("lightningDamage")) return parNom("foudre");
  if (tr.has("iceDamage")) return parNom("glace");
  for (const f of SORT_FAMILLES) if (f.rx.test(desc)) return f;
  return null;
}
Hooks.on("createChatMessage", surJet((msg) => {
  try {
    if (!actif("animations") || !globalThis.Sequence || !game.modules.get("sequencer")?.active) return;
    if (msg.author?.id !== game.user.id && !(game.user.isGM && !msg.author?.active)) return;   // une seule fois : chez l'auteur du jet
    const test = msg.system;
    if (test?.testType !== "power") return;
    const fam = familleSort(test);
    const jeu = fam ? (fam.variantes ? fam.variantes() : fam) : SORT_ARCANE[hasard(["violet", "bleu", "vert"])];
    const lance = entreeSequencer(jeu.lance ?? []), trajet = entreeSequencer(jeu.trajet ?? []), cible = entreeSequencer(jeu.cible ?? []);
    let att = null; try { att = test.actor ? fromUuidSync(test.actor) : null; } catch (e) {}
    const tokA = att ? (att.isToken ? att.token?.object : canvas.tokens.placeables.find(t => t.actor?.id === att.id)) : null;
    const s = armeDuTest(test)?.system ?? {};
    const attaque = !!(s.isAttack || Number(s.damage) > 0 || test.targets?.some(t => t.damage));
    const AA = !!game.modules.get("autoanimations")?.active;
    const reussi = Number(test.result) >= 3;
    const seq = new Sequence(); let rien = true;
    // 1. Le lanceur
    if (lance && tokA?.document.parent === canvas.scene) {
      seq.effect().file(lance).atLocation(tokA).scaleToObject(2.2).opacity(reussi ? 0.9 : 0.45).belowTokens(/magic_signs|runes|ward/.test(lance)).fadeOut(400);
      rien = false;
    }
    // Signature visuelle du lanceur (section 52 quater), même sans effet de famille
    if (tokA?.document.parent === canvas.scene && ajouterSignature(seq, tokA, signatureDe(att), { delai: 100 })) rien = false;
    // 2 et 3. Trajet et cible (une attaque par sort avec Automated Animations : il s'en charge)
    if (!(AA && attaque)) {
      for (const [n, t] of (test.targets ?? []).entries()) {
        let tok = null; try { tok = fromUuidSync(t.uuid)?.object; } catch (e) {}
        if (!tok || tok.document.parent !== canvas.scene) continue;
        const m = String(t.actionTotalContent ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
        const touche = attaque ? (m ? Number(m[1]) >= Number(m[2]) : reussi) : reussi;
        const t0 = 600 + n * 250;
        if (trajet && tokA && tokA !== tok) { seq.effect().file(trajet).atLocation(tokA).stretchTo(tok).missed(!touche).delay(t0); rien = false; }
        if (!touche) continue;
        const t1 = t0 + (trajet ? 700 : 0);
        if (cible) { seq.effect().file(cible).atLocation(tok).scaleToObject(1.6).delay(t1).fadeOut(400); rien = false; }
        // Image miroir : trois doubles translucides de la cible, qui s'écartent puis s'effacent
        if (fam?.copies) {
          for (const dx of [-0.7, 0.7, 0]) seq.effect().copySprite(tok).atLocation(tok).spriteOffset({ x: dx, y: dx === 0 ? -0.5 : 0.2 }, { gridUnits: true })
            .opacity(0.45).fadeIn(300).fadeOut(800).duration(3000).delay(t1 + 150);
          rien = false;
        }
      }
    }
    if (!rien) seq.play();
  } catch (e) { console.warn("Torg-MJ | effet de sort", e); }
}));

/* ===== 52 quater. Signature visuelle par personnage (façon City of Heroes) =====
   Chaque personnage a un motif et une couleur, ajoutés autour de lui à CHAQUE lancement de sort, miracle ou pouvoir,
   en plus de l'effet de la famille du sort : on reconnaît qui agit, et chaque table a sa variété.
   Réglage : menu ⋮ de la fiche → « Ma signature visuelle » (le joueur pour son personnage, le MJ pour tous).
   Sans réglage, un motif est choisi d'office à partir du personnage (toujours le même pour lui), couleur d'origine.
   Stocké dans flags.torg-etats.signature = { motif, couleur } ; « aucune » coupe la signature. */
const SIG_MOTIFS = {
  etoiles:    { nom: "Étoiles",            f: J("twinkling_stars.points05.white", "twinkling_stars"), base: null },
  etincelles: { nom: "Étincelles",         f: J("swirling_sparkles.01.blue", "swirling_sparkles"), base: 210 },
  lueur:      { nom: "Lueur (glow)",       f: J("extras.tmfx.border.circle.outpulse.01.normal"), base: null },
  anneau:     { nom: "Anneau tournant",    f: J("token_border.circle.spinning.blue.001", "token_border"), base: 210 },
  flammes:    { nom: "Flammes",            f: J("flames.04.complete.orange", "flames.01.orange"), base: 30 },
  fumee:      { nom: "Fumée",              f: J("smoke.plumes.01.grey", "smoke.plumes"), base: null },
  cranes:     { nom: "Têtes de mort",      f: J("markers.skull.purple.01", "markers.skull"), base: 280 },
  electricite:{ nom: "Électricité",        f: J("static_electricity.01.blue", "static_electricity"), base: 210 },
  tenebres:   { nom: "Ténèbres",           f: J("darkness.black", "darkness"), base: null },
  energie:    { nom: "Filaments d'énergie",f: J("energy_strands.02.marker.bluepurple"), base: 250 },
  runes:      { nom: "Runes",              f: J("markers.runes.orange.01", "markers.runes"), base: 30 },
  chaines:    { nom: "Chaînes spectrales", f: J("markers.chain.spectral_standard.complete.02.blue", "markers.chain"), base: 210 },
  givre:      { nom: "Givre en orbite",    f: J("aura_themed.01.orbit.complete.cold.01.blue"), base: 210 },
  nature:     { nom: "Feuillage en orbite",f: J("aura_themed.01.orbit.complete.nature.01.green"), base: 120 },
  metal:      { nom: "Métal en orbite",    f: J("aura_themed.01.orbit.complete.metal.01.grey"), base: null },
  feuilles:   { nom: "Feuilles",           f: J("swirling_leaves.complete.01.green", "swirling_leaves"), base: 120 },
  papillons:  { nom: "Papillons",          f: J("butterflies.outward_burst.01.bluepurple", "butterflies"), base: 250 },
  lucioles:   { nom: "Lucioles",           f: J("fireflies.few.01.green", "fireflies"), base: 100 },
  plumes:     { nom: "Plumes",             f: J("swirling_feathers.outburst.01.textured", "swirling_feathers"), base: null },
  bulles:     { nom: "Bulles",             f: J("bubble.001.001.complete.blue", "bubble"), base: 210 },
  notes:      { nom: "Notes de musique",   f: J("markers.music_note.blue.01", "music_notations"), base: 210 },
  lumiere:    { nom: "Halo de lumière",    f: J("markers.light.complete.blue", "markers.light"), base: 210 },
  // — créatures et non-magiques (loup-garou, démon, abomination, science étrange, alchimie…) —
  griffes:    { nom: "Griffes (bête, loup-garou)", f: J("claws.200px.red", "claws"), base: 0 },
  crocs:      { nom: "Crocs (morsure)",    f: J("bite.200px.red", "bite"), base: 0 },
  chauves:    { nom: "Chauves-souris",     f: J("bats.complete.01.red", "bats"), base: 0 },
  yeux:       { nom: "Yeux (démon)",       f: J("eyes.01.dark_green.many", "eyes"), base: 120 },
  tentacules: { nom: "Tentacules",         f: J("black_tentacles.dark_purple", "black_tentacles"), base: 280 },
  chair:      { nom: "Chair abominable (tentacules + sang)", f: J("black_tentacles.dark_purple", "black_tentacles"), base: 280, plus: J("liquid.splash02.red", "liquid.splash_side02.red") },
  sang:       { nom: "Sang",               f: J("liquid.splash02.red", "liquid.splash_side02.red"), base: 0 },
  toile:      { nom: "Toile d'araignée",   f: J("web.01", "web"), base: null },
  science:    { nom: "Arcs électriques (science étrange)", f: J("electric_arc.01", "electric_arc"), base: 210, plus: J("energy_conduit.bluepurple.circle.01.05ft") },
  scifi:      { nom: "Marqueur high-tech", f: J("markers_scifi.001", "markers_scifi"), base: 200 },
  alchimie:   { nom: "Bulles et fiole (alchimie)", f: J("bubble.001.001.complete.blue", "bubble"), base: 210, plus: J("explosion.top_fracture.flask.01") },
  // — combattants et armes —
  poings:     { nom: "Poings (rafale de coups)", f: J("flurry_of_blows.physical.blue", "flurry_of_blows"), base: 210 },
  puissance:  { nom: "Puissance (renfort)", f: J("on_token_buff.001.001.orangeyellow", "on_token_buff"), base: 35 },
  lames:      { nom: "Lames tournoyantes", f: J("cloud_of_daggers.daggers.blue", "cloud_of_daggers"), base: 210 },
  spectrales: { nom: "Armes spectrales",   f: J("spiritual_weapon.falchion.01.spectral.02.green", "spiritual_weapon"), base: 120 },
  epee:       { nom: "Épée",               f: J("sword.melee.01.white", "sword"), base: null },
  hache:      { nom: "Hache",              f: J("greataxe.melee.standard.white", "greataxe"), base: null },
  couteau:    { nom: "Couteau",            f: J("dagger.melee.02.white", "dagger"), base: null },
  massue:     { nom: "Massue",             f: J("club.melee.01.white", "mace.melee.01.white", "club"), base: null },
  marteau:    { nom: "Marteau",            f: J("warhammer.melee.01.white", "hammer.melee.01.white", "warhammer"), base: null },
  balles:     { nom: "Balles (tirs en étoile)", f: J("bullet.01.orange.05ft", "bullet.01.orange", "bullet"), base: 30, rayonne: 6 },
  pierres:    { nom: "Pierres en orbite",  f: J("ioun_stones.01.blue.strength", "ioun_stones"), base: 210 },
  // — matières, vapeurs —
  bois:       { nom: "Bois, écorce en orbite", f: J("aura_themed.01.orbit.complete.wood.01.green"), base: 120 },
  vapeur:     { nom: "Vapeur",             f: J("fumes.steam.white", "fumes.steam"), base: null },
  brume:      { nom: "Brume",              f: J("fog_cloud.01.white", "fog_cloud"), base: null },
  vent:       { nom: "Vent",               f: J("wind_lines.01.01.white", "wind_lines"), base: null },
  // — divin, cosms —
  angelique:  { nom: "Lumière angélique",  f: J("spirit_guardians.blueyellow.ring", "spirit_guardians"), base: 50, plus: J("dancing_light.blueyellow", "dancing_light") },
  fees:       { nom: "Petits êtres ailés (fées)", f: J("fairies.outward.01.bluepurple", "fairies"), base: 250 },
  benediction:{ nom: "Bénédiction",        f: J("bless", "divine_smite.caster.blueyellow"), base: 50 },
  terre_vive: { nom: "Terre vivante (lianes et feuilles)", f: J("vine.complete.nature.group.01.green", "vine"), base: 120, plus: J("swirling_leaves.complete.01.green", "swirling_leaves") },
  esprits:    { nom: "Esprits (crâne de fumée)", f: J("toll_the_dead.green.skull_smoke", "toll_the_dead"), base: 120 },
  de_magique: { nom: "Dé magique (icosaèdre)", f: J("icosahedron.simple.blue", "icosahedron"), base: 210 }
};
// Taille : grand = un seul motif centré ; moyen = quelques motifs moyens ; petit = plusieurs petits autour
// Panthéons : aucune divinité n'a d'animation dédiée dans JB2A ; chaque motif combine des animations existantes
// (plusHue / plusTeinte = couleur du 2e élément). Bénéfiques ou maléfiques : la couleur choisie fait le reste.
Object.assign(SIG_MOTIFS, {
  angelique:  SIG_MOTIFS.angelique,
  thor:       { nom: "Thor (foudre + marteau)", f: J("static_electricity.02.blue", "static_electricity"), base: 210, plus: J("warhammer.melee.01.white", "hammer.melee.01.white") },
  odin:       { nom: "Odin (runes + ailes noires)", f: J("markers.runes.orange.01", "markers.runes"), base: 30, plus: J("bats.complete.01.red", "bats"), plusTeinte: "#2a2a2a" },
  loki:       { nom: "Loki (miroitement + flammes vertes)", f: J("shimmer.01.blue", "shimmer"), base: 210, plus: J("flames.01.orange", "flames"), plusHue: 95 },
  nordique:   { nom: "Runes nordiques (cercle)", f: J("magic_signs.circle.02.abjuration", "magic_signs.circle.02"), base: null },
  ra:         { nom: "Râ (soleil, flammes dorées)", f: J("sacred_flame.source.yellow", "divine_smite.caster.blueyellow"), base: 55, plus: J("flames.01.orange", "flames"), plusHue: 15 },
  sobek:      { nom: "Sobek (eau + mâchoires)", f: J("impact.water.02.blue", "liquid.splash.blue"), base: 210, plus: J("bite.200px.red", "bite"), plusHue: 100 },
  seth:       { nom: "Seth (tempête de sable)", f: J("whirlwind.bluegrey", "whirlwind"), base: null, teinteFixe: "#d9a95b", plus: J("fumes.04.complete.grey", "fumes.04"), plusTeinte: "#c08a4a" },
  anubis:     { nom: "Anubis (ténèbres et or)", f: J("darkness.black"), base: null, plus: J("markers.runes.orange.01", "markers.runes"), plusHue: 15 },
  bouddha:    { nom: "Bouddhisme (halo doré, sérénité)", f: J("spirit_guardians.blueyellow.ring", "spirit_guardians"), base: 50, plus: J("markers.light.complete.blue", "markers.light"), plusHue: -170 },
  tao:        { nom: "Taoïsme (brume et souffle)", f: J("fog_cloud.01.white", "fog_cloud"), base: null, plus: J("wind_lines.01.01.white", "wind_lines") },
  mandala:    { nom: "Hindouisme (mandala)", f: J("magic_signs.circle.02.divination", "magic_signs.circle.02"), base: null, teinteFixe: "#ffb347" },
  kami:       { nom: "Kami, shintō (lucioles et feuilles au vent)", f: J("fireflies.many.01.green", "fireflies"), base: 100, plus: J("wind_lines.01.leaves.01.green", "wind_lines") },
  malefique:  { nom: "Divinité maléfique (yeux dans les ténèbres)", f: J("darkness.black"), base: null, plus: J("eyes.01.dark_green.many", "eyes"), plusHue: -120 },
  infernal:   { nom: "Infernal (flammes noires et crânes)", f: J("flames.01.orange", "flames"), base: 30, teinteFixe: "#3a1010", plus: J("markers.skull.dark_orange.01", "markers.skull"), plusHue: -25 },
  corbeaux:   { nom: "Corbeaux (en attendant : nuée d'ailes noires)", f: J("bats.complete.01.red", "bats"), base: null, teinteFixe: "#262626" }
});
const SIG_GROUPES = [
  ["Magie", ["etoiles", "etincelles", "lueur", "anneau", "flammes", "fumee", "cranes", "electricite", "tenebres", "energie", "runes", "chaines", "givre", "nature", "metal", "feuilles", "papillons", "lucioles", "plumes", "bulles", "notes", "lumiere", "de_magique", "pierres"]],
  ["Créatures et non-magiques", ["griffes", "crocs", "chauves", "corbeaux", "yeux", "tentacules", "chair", "sang", "toile", "science", "scifi", "alchimie"]],
  ["Combattants et armes", ["poings", "puissance", "lames", "spectrales", "epee", "hache", "couteau", "massue", "marteau", "balles"]],
  ["Matières et vapeurs", ["bois", "vapeur", "brume", "vent"]],
  ["Divinités et panthéons", ["angelique", "fees", "benediction", "terre_vive", "esprits", "thor", "odin", "loki", "nordique", "ra", "sobek", "seth", "anubis", "bouddha", "tao", "mandala", "kami", "malefique", "infernal"]]
];
const SIG_TAILLES = { grand: { nom: "Grand (un seul, centré)", n: 1, ech: 1.9, ecart: 0 }, moyen: { nom: "Moyen (quelques-uns)", n: 3, ech: 1.1, ecart: 0.7 }, petit: { nom: "Petit (plusieurs petits)", n: 6, ech: 0.6, ecart: 1 } };
// teinte : multiplie les couleurs (bon pour les motifs blancs/gris) ; hue : décale la couleur d'origine (motifs déjà colorés)
const SIG_COULEURS = {
  origine: { nom: "Couleur d'origine" },
  blanc:   { nom: "Blanc",  hex: "#ffffff", hue: null, sat: -1, lum: 1.3 },
  or:      { nom: "Or",     hex: "#ffd34d", hue: 45 },
  rouge:   { nom: "Rouge",  hex: "#ff4040", hue: 0 },
  orange:  { nom: "Orange", hex: "#ff9a30", hue: 28 },
  vert:    { nom: "Vert",   hex: "#5cff7a", hue: 125 },
  cyan:    { nom: "Cyan",   hex: "#4de8ff", hue: 188 },
  bleu:    { nom: "Bleu",   hex: "#4d8bff", hue: 218 },
  violet:  { nom: "Violet", hex: "#b45cff", hue: 275 },
  rose:    { nom: "Rose",   hex: "#ff6ad5", hue: 320 },
  noir:    { nom: "Noir",   hex: "#3a3a3a", hue: null, sat: -1, lum: 0.35 }
};
// Signature choisie (pas celle d'office) et réglée pour apparaître aussi aux attaques
function signatureAttaque(a) {
  const s = a?.getFlag?.(MOD, "signature");
  return s?.motif && s.motif !== "aucune" && SIG_MOTIFS[s.motif] && s.attaques ? { motif: s.motif, couleur: SIG_COULEURS[s.couleur] ? s.couleur : "origine", taille: s.taille } : null;
}
function signatureDe(a) {
  if (!a) return null;
  const s = a.getFlag?.(MOD, "signature");
  if (s?.motif === "aucune") return null;
  if (s?.motif && SIG_MOTIFS[s.motif]) return { motif: s.motif, couleur: SIG_COULEURS[s.couleur] ? s.couleur : "origine", taille: s.taille };
  // par défaut : un motif tiré du personnage lui-même (toujours le même pour lui)
  // signature d'office : seulement parmi les motifs « Magie » (neutres), pas un panthéon ni une créature au hasard
  const cles = (SIG_GROUPES.find(g => g[0] === "Magie")?.[1] ?? Object.keys(SIG_MOTIFS)).filter(k => SIG_MOTIFS[k]); let h = 0;
  for (const ch of String(a.id ?? a.name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { motif: cles[h % cles.length], couleur: "origine" };
}
// Ajoute la signature à une séquence Sequencer (autour du jeton) ; local = aperçu pour soi seul
function ajouterSignature(seq, tok, sig, { delai = 0, local = false } = {}) {
  const m = SIG_MOTIFS[sig?.motif]; if (!m || !tok) return false;
  const f = entreeSequencer(m.f); if (!f) return false;
  const c = SIG_COULEURS[sig.couleur] ?? SIG_COULEURS.origine;
  const t = SIG_TAILLES[sig.taille] ?? SIG_TAILLES.grand;
  const couleur = (e) => {
    if (!c.hex) { if (m.teinteFixe) e.tint(m.teinteFixe); return e; }
    if (m.base === null || c.hue === null) {
      if (c.sat !== undefined) e.filter("ColorMatrix", { saturate: c.sat, brightness: c.lum ?? 1 });
      if (m.base === null && c.hue !== null) e.tint(c.hex);
    } else {
      let d = c.hue - m.base; if (d > 180) d -= 360; if (d < -180) d += 360;
      e.filter("ColorMatrix", { hue: d });
    }
    return e;
  };
  if (m.rayonne) {
    // tirs en étoile depuis le personnage (balles) : plus nombreux en petit, moins en grand
    const nb = Math.round(m.rayonne * (t.n === 1 ? 1 : t.n === 3 ? 1.5 : 2)), R = (canvas.dimensions?.size ?? 100) * 1.6, o = tok.center, a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < nb; i++) {
      const ang = a0 + (i * 2 * Math.PI) / nb;
      const e = couleur(seq.effect().file(f).atLocation(tok).stretchTo({ x: o.x + Math.cos(ang) * R, y: o.y + Math.sin(ang) * R }).delay(delai + i * 60));
      if (local) e.locally();
    }
  } else {
    for (let i = 0; i < t.n; i++) {
      const e = couleur(seq.effect().file(f).atLocation(tok, t.ecart ? { randomOffset: t.ecart } : {}).scaleToObject(t.ech).opacity(0.85).fadeIn(200).fadeOut(500).delay(delai + i * 140));
      if (local) e.locally();
    }
  }
  // motif composé (ex. chair = tentacules + sang) : le 2e élément, plus petit, juste après
  const f2 = m.plus ? entreeSequencer(m.plus) : null;
  if (f2) {
    const e2 = seq.effect().file(f2).atLocation(tok).scaleToObject(Math.min(1.4, t.ech + 0.3)).opacity(0.8).delay(delai + 250).fadeOut(400);
    if (m.plusHue) e2.filter("ColorMatrix", { hue: m.plusHue });
    if (m.plusTeinte) e2.tint(m.plusTeinte);
    if (local) e2.locally();
  }
  return true;
}
async function ouvrirSignature(a) {
  const D = foundry.applications.api.DialogV2;
  const brut = a.getFlag(MOD, "signature") ?? {};
  const actuel = signatureDe(a) ?? { motif: "aucune", couleur: "origine" };
  const motifSel = brut.motif === "aucune" ? "aucune" : actuel.motif;
  const optM = [`<option value="aucune" ${motifSel === "aucune" ? "selected" : ""}>— Aucune signature —</option>`]
    .concat((() => {
      const vus = new Set(), opt = (k) => { vus.add(k); return `<option value="${k}" ${k === motifSel ? "selected" : ""}>${SIG_MOTIFS[k].nom}</option>`; };
      const html = SIG_GROUPES.map(([g, l]) => `<optgroup label="${g}">${l.filter(k => SIG_MOTIFS[k]).map(opt).join("")}</optgroup>`);
      const reste = Object.keys(SIG_MOTIFS).filter(k => !vus.has(k));
      if (reste.length) html.push(`<optgroup label="Autres">${reste.map(opt).join("")}</optgroup>`);
      return html;
    })()).join("");
  const optC = Object.entries(SIG_COULEURS).map(([k, c]) => `<option value="${k}" ${k === actuel.couleur ? "selected" : ""}>${c.nom}</option>`).join("");
  const tailleSel = SIG_TAILLES[brut.taille] ? brut.taille : "grand";
  const optT = Object.entries(SIG_TAILLES).map(([k, t]) => `<option value="${k}" ${k === tailleSel ? "selected" : ""}>${t.nom}</option>`).join("");
  const tok = canvas.tokens?.placeables.find(t => t.actor?.id === a.id);
  const apercu = (form) => {
    if (!tok || !globalThis.Sequence) return;
    const s = { motif: form.querySelector("[name=motif]").value, couleur: form.querySelector("[name=couleur]").value, taille: form.querySelector("[name=taille]")?.value };
    if (s.motif === "aucune") return;
    const seq = new Sequence(); if (ajouterSignature(seq, tok, s, { local: true })) seq.play();
  };
  const res = await D.wait({
    window: { title: `Signature visuelle — ${a.name}`, icon: "fa-solid fa-wand-sparkles" },
    content: `<p>Ce motif apparaît autour de <b>${foundry.utils.escapeHTML(a.name)}</b> à chaque sort, miracle ou pouvoir qu'il lance, en plus de l'effet du sort.</p>
      <div class="form-group"><label>Motif</label><select name="motif">${optM}</select></div>
      <div class="form-group"><label>Couleur</label><select name="couleur">${optC}</select></div>
      <div class="form-group"><label>Taille</label><select name="taille">${optT}</select></div>
      <div class="form-group"><label>Aussi quand il attaque</label><input type="checkbox" name="attaques" ${brut.motif ? (brut.attaques ? "checked" : "") : "checked"}></div>
      <p class="hint">Coché : le motif apparaît aussi à chaque attaque (arme, griffes, électro-rayon…), pas seulement aux sorts et pouvoirs. Idéal pour un loup-garou, une abomination, un savant de science étrange.</p>
      <p class="hint">${tok ? "Chaque changement est montré sur ton jeton (aperçu visible par toi seul)." : "Pose le jeton sur la carte pour voir un aperçu."}${brut.motif ? "" : " Le motif proposé a été choisi d'office pour ce personnage."}</p>`,
    buttons: [
      { action: "ok", label: "Enregistrer", icon: "fa-solid fa-check", default: true,
        callback: (ev, b) => ({ motif: b.form.elements.motif.value, couleur: b.form.elements.couleur.value, taille: b.form.elements.taille?.value ?? "grand", attaques: !!b.form.elements.attaques?.checked }) },
      { action: "annuler", label: "Annuler" }
    ],
    render: (ev, dlg) => {
      const form = (dlg.element ?? dlg).querySelector("form") ?? dlg.element;
      form?.querySelectorAll("select").forEach(s => s.addEventListener("change", () => apercu(form)));
      if (form) apercu(form);
    }
  });
  if (res && typeof res === "object") {
    try { await a.setFlag(MOD, "signature", res); ui.notifications.info(`Signature de ${a.name} : ${res.motif === "aucune" ? "aucune" : `${SIG_MOTIFS[res.motif].nom}, ${SIG_COULEURS[res.couleur].nom.toLowerCase()}`}.`); }
    catch (e) { ui.notifications.warn("Impossible d'enregistrer la signature (droits sur la fiche)."); }
  }
}
Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  if (!Array.isArray(controls) || controls.some(c => c.action === "teSignature")) return;
  const a = app.document ?? app.actor;
  if (!(a instanceof Actor) || !a.isOwner || !["stormknight", "threat"].includes(a.type)) return;
  controls.push({ action: "teSignature", icon: "fa-solid fa-wand-sparkles", label: "Ma signature visuelle", onClick: () => ouvrirSignature(a) });
});
// Attaques (armes, attaques naturelles) : la signature choisie apparaît autour de l'attaquant, si « aussi quand il attaque » est coché
Hooks.on("createChatMessage", surJet((msg) => {
  try {
    if (!actif("animations") || !globalThis.Sequence || !game.modules.get("sequencer")?.active) return;
    if (msg.author?.id !== game.user.id && !(game.user.isGM && !msg.author?.active)) return;
    const test = msg.system;
    if (test?.testType !== "attack") return;
    let att = null; try { att = test.actor ? fromUuidSync(test.actor) : null; } catch (e) {}
    const sig = signatureAttaque(att); if (!sig) return;
    const tok = att.isToken ? att.token?.object : canvas.tokens?.placeables.find(t => t.actor?.id === att.id);
    if (!tok || tok.document.parent !== canvas.scene) return;
    const seq = new Sequence(); if (ajouterSignature(seq, tok, sig)) seq.play();
  } catch (e) { console.warn("Torg-MJ | signature à l'attaque", e); }
}));
globalThis.TorgSignature = { ouvrir: ouvrirSignature, de: signatureDe, motifs: SIG_MOTIFS, couleurs: SIG_COULEURS };

/* ===== 52 quinquies. Possibilité dépensée : implosion rouge et violette =====
   Les Possibilités sont rouges et violettes dans Torg. Quand un personnage en dépense une (bouton du message de jet,
   fiche, éclat de Possibilité), tous les joueurs voient : un voile rouge-violet sur tout l'écran, puis une énergie énorme
   qui se resserre de l'extérieur vers le personnage (implosion, pas explosion), et un éclat final sur lui.
   Déclenché sur la baisse du compteur de Possibilités (chez celui qui la dépense ; Sequencer l'envoie à tous). */
const POSS_ECRAN = J("screen_overlay.01.bad_omen");
const POSS_IMPLOSION = J("template_circle.aura.03.inward.001.complete.combined", "template_circle.aura.03.inward", "extras.tmfx.inflow.circle.01");
const POSS_ANNEAU = J("extras.tmfx.inflow.circle.01", "extras.tmfx.inpulse.circle.01.normal");
const POSS_PARTICULES = J("particles.inward.greenyellow.02.01", "particles.inward");
const POSS_ECLAT = J("impact.010.orange", "impact.004");
const POSS_ECLAT2 = J("explosion.02.blue", "explosion.04.blue");
function jouerPossibilite(tok) {
  if (!actif("animations") || !globalThis.Sequence || !tok) return;
  const g = canvas.dimensions?.size ?? 100, seq = new Sequence(), f = (l) => entreeSequencer(l);
  const ecran = f(POSS_ECRAN), imp = f(POSS_IMPLOSION), ann = f(POSS_ANNEAU), part = f(POSS_PARTICULES), ecl = f(POSS_ECLAT), ecl2 = f(POSS_ECLAT2);
  let rien = true;
  // 1. Voile sur tout l'écran de chacun
  if (ecran) { seq.effect().file(ecran).screenSpace().screenSpaceAboveUI().screenSpaceScale({ fitX: true, fitY: true }).tint("#d0207a").opacity(0.55).fadeIn(250).fadeOut(700).duration(1900); rien = false; }
  // 2. Implosion : deux vagues géantes (rouge puis violette) qui se resserrent sur le personnage en tournant
  if (imp) for (const [i, c] of [["#ff2a3a", 0], ["#a23cff", 250]].entries()) {
    seq.effect().file(imp).atLocation(tok).size(g * 16).tint(c[0]).opacity(0.9).delay(c[1])
      .scaleOut(0.04, 1500, { ease: "easeInCubic" }).rotateIn(i ? -200 : 200, 1500, { ease: "easeInCubic" }).fadeIn(200).duration(1700);
    rien = false;
  }
  if (ann) { seq.effect().file(ann).atLocation(tok).size(g * 6).tint("#ff3fa0").opacity(0.85).delay(500).scaleOut(0.1, 1100, { ease: "easeInQuad" }).duration(1300); rien = false; }
  if (part) { seq.effect().file(part).atLocation(tok).scaleToObject(4).filter("ColorMatrix", { hue: 220 }).delay(300).duration(1600).fadeOut(300); rien = false; }   // vert-jaune → magenta
  // 3. Éclat final sur le personnage
  if (ecl) { seq.effect().file(ecl).atLocation(tok).scaleToObject(2.6).filter("ColorMatrix", { hue: -60 }).delay(1550); rien = false; }   // orange → rouge-magenta
  if (ecl2) { seq.effect().file(ecl2).atLocation(tok).scaleToObject(2.2).filter("ColorMatrix", { hue: 65 }).opacity(0.8).delay(1600); rien = false; }   // bleu → violet
  if (!rien) seq.play();
}
const jetonDe = (a) => a ? (a.isToken ? a.token?.object : canvas.tokens?.placeables.find(t => t.actor?.id === a.id)) : null;
Hooks.on("preUpdateActor", (a, ch) => {
  try {
    const n = foundry.utils.getProperty(ch, "system.other.possibilities.value");
    const avant = Number(a.system?.other?.possibilities?.value);
    if (n === undefined || !(Number(n) < avant)) return;
    jouerPossibilite(jetonDe(a));
  } catch (e) { console.warn("Torg-MJ | effet de Possibilité", e); }
});
// Éclat de Possibilité (objet) : l'effet va sur le personnage de celui qui la dépense, sinon sur le porteur de l'éclat
Hooks.on("preUpdateItem", (it, ch) => {
  try {
    const n = foundry.utils.getProperty(ch, "system.possibilities.value");
    const avant = Number(it.system?.possibilities?.value);
    if (n === undefined || !(Number(n) < avant)) return;
    jouerPossibilite(jetonDe(game.user.character) ?? jetonDe(it.parent));
  } catch (e) { console.warn("Torg-MJ | effet de Possibilité", e); }
});
globalThis.TorgPossibilite = { jouer: (tok = canvas.tokens?.controlled[0]) => jouerPossibilite(tok) };

/* ===== 52 sexies. Dés Torg (Dice So Nice) =====
   Dice So Nice permet déjà à chaque joueur de personnaliser ses dés (couleurs, textures, matières, effets spéciaux) :
   menu ⋮ de la fiche → « 3D Dice Settings ». Ce module ajoute seulement ce qui est propre à Torg :
   1) des palettes Torg (catégorie « Torg Eternity ») : Possibilité rouge-violet et une palette par cosm ;
   2) des auras sur les dés, pour toute la table : le d20 qui fait 10 ou 20 (on relance, Règles p.108) s'entoure
      d'une spirale d'énergie ; un 1 (échec critique au premier jet, Règles p.109) s'assombrit.
      Elles sont posées une seule fois dans les effets spéciaux du MJ, en « global » (vus par tous) ;
      le MJ peut les changer ou les retirer dans Dice So Nice → Effets spéciaux. */
const DES_TORG = [
  { name: "torg_possibilite", description: "Torg — Possibilité (rouge et violet)", foreground: "#ffffff", background: ["#b0103a", "#6a1bb3", "#8e1670"], outline: "#2a0030", edge: "#ff3fa0", texture: "astral", material: "glass" },
  { name: "torg_tempete", description: "Torg — Tempête de réalité", foreground: "#cfe8ff", background: ["#2b1a4a", "#1d2b5a"], outline: "#000000", edge: "#7fb0ff", texture: "stars", material: "glass" },
  { name: "torg_terre", description: "Torg — Terre Originelle", foreground: "#ffffff", background: "#1f4e8c", outline: "#0b1e3a", edge: "#4d8bff", texture: "cloudy", material: "plastic" },
  { name: "torg_nil", description: "Torg — Empire du Nil (or et sable)", foreground: "#1a1206", background: ["#d9b36a", "#c99a45"], outline: "#f5e3b0", edge: "#8a6a2a", texture: "bronze02", material: "metal" },
  { name: "torg_aysle", description: "Torg — Aysle (pierre et magie)", foreground: "#f2e6c4", background: ["#2e5d7d", "#2e7d4f"], outline: "#0a1a10", edge: "#9fd4ff", texture: "marble", material: "stone" },
  { name: "torg_terre_vivante", description: "Torg — Terre Vivante (bois et feuillage)", foreground: "#e8f0c0", background: ["#3b5a1e", "#4d3a1c"], outline: "#10180a", edge: "#7fae3a", texture: "wood", material: "wood" },
  { name: "torg_cyberpapaute", description: "Torg — Cyberpapauté (vitrail et néon)", foreground: "#ffd34d", background: ["#1b1b2a", "#3a0d14"], outline: "#000000", edge: "#c00000", texture: "stainedglass", material: "glass" },
  { name: "torg_orrorsh", description: "Torg — Orrorsh (os et ténèbres)", foreground: "#d8d0c0", background: ["#2a0a0a", "#1a1a1a"], outline: "#000000", edge: "#5a0a0a", texture: "skulls", material: "stone" },
  { name: "torg_pan_pacifica", description: "Torg — Pan Pacifica (biotech irisée)", foreground: "#7cf6ff", background: ["#0d3b4a", "#123a2a"], outline: "#001018", edge: "#2ad4a0", texture: "watercolor", material: "iridescent" },
  { name: "torg_tharkold", description: "Torg — Tharkold (enfer et métal)", foreground: "#ff6a3d", background: ["#3a0d0d", "#1a0505"], outline: "#000000", edge: "#ff3a1a", texture: "hell", material: "metal" }
];
Hooks.once("diceSoNiceReady", async (dice3d) => {
  try { for (const c of DES_TORG) await dice3d.addColorset({ ...c, category: "Torg Eternity" }, "default"); }
  catch (e) { console.warn("Torg-MJ | palettes de dés", e); }
});
// Auras des dés. Dice So Nice ne lit la liste d'effets d'un joueur QUE s'il a déjà enregistré ses réglages
// d'effets spéciaux ; sinon il prend les « effets par défaut » des modules. D'où deux choses :
//  - pour tout le monde : nos auras ajoutées aux effets par défaut (joueurs qui n'ont rien réglé) ;
//  - chez le MJ : nos auras ajoutées à SA liste, en « global » (vues par toute la table, même par ceux qui ont
//    leurs propres réglages), et sa liste marquée comme enregistrée pour que Dice So Nice la lise.
function lignesAurasDes() {
  const modes = game.dice3d?.getSFXModes?.() ?? {};
  const spirale = modes.PlayAnimationParticleSpiral ? "PlayAnimationParticleSpiral" : (modes.PlayAnimationBright ? "PlayAnimationBright" : null);
  const sombre = modes.PlayAnimationDark ? "PlayAnimationDark" : null;
  const l = [];
  if (spirale) l.push({ diceType: "d20", onResult: ["10", "20"], specialEffect: spirale, isAdvanced: false, formula: "", options: { isGlobal: true, torg: true } });
  if (sombre) l.push({ diceType: "d20", onResult: ["1"], specialEffect: sombre, isAdvanced: false, formula: "", options: { isGlobal: true, torg: true } });
  return l;
}
Hooks.once("diceSoNiceReady", (dice3d) => { try { dice3d.addSFXDefaults?.(lignesAurasDes()); } catch (e) { console.warn("Torg-MJ | auras de dés (défauts)", e); } });
// Plan B, sûr : les effets spéciaux de Dice So Nice dépendent des réglages de chaque joueur (et Dice So Nice
// réécrit sa liste). Le module joue donc lui-même une aura sur le JETON du personnage, vue par toute la table :
//  - relance sur 10 ou 20 (Règles p.108) : l'énergie des possibilités s'enroule autour de lui, en or ;
//  - échec critique, 1 au premier dé (Règles p.109) : une bouffée noire.
// Elle part une fois les dés 3D posés (ou tout de suite sans Dice So Nice).
const DES_RELANCE = J("extras.tmfx.inflow.circle.01", "energy_strands.in.green.01");
const DES_RELANCE2 = J("twinkling_stars.points05.orange", "twinkling_stars");
const DES_CRITIQUE = J("smoke.puff.centered.grey", "smoke.puff.centered", "darkness.black");
function auraDes(msg) {
  const test = msg.system, roll = msg.rolls?.[0], de = roll?.dice?.[0];
  if (!de?.results?.length || de.faces !== 20) return;
  const res = de.results.filter(r => r.active !== false || r.exploded).map(r => Number(r.result));
  const relance = de.results.some(r => r.exploded) || (res.length > 1 && res.slice(0, -1).some(v => v === 10 || v === 20));
  const critique = res[0] === 1;
  if (!relance && !critique) return;
  let a = null; try { a = test?.actor ? fromUuidSync(test.actor) : null; } catch (e) {}
  a ??= ChatMessage.getSpeakerActor?.(msg.speaker);
  const tok = a ? (a.isToken ? a.token?.object : canvas.tokens?.placeables.find(t => t.actor?.id === a.id)) : null;
  if (!tok || tok.document.parent !== canvas.scene || !globalThis.Sequence) return;
  const seq = new Sequence(); let rien = true;
  if (relance) {
    const f1 = entreeSequencer(DES_RELANCE), f2 = entreeSequencer(DES_RELANCE2);
    if (f1) { seq.effect().file(f1).atLocation(tok).scaleToObject(2.4).tint("#ffcf4a").opacity(0.9).fadeOut(400); rien = false; }
    if (f2) { seq.effect().file(f2).atLocation(tok).scaleToObject(2).delay(200).fadeOut(400); rien = false; }
  }
  if (critique) {
    const f = entreeSequencer(DES_CRITIQUE);
    if (f) { seq.effect().file(f).atLocation(tok).scaleToObject(1.8).tint("#1a1a1a").opacity(0.85).fadeOut(500); rien = false; }
  }
  if (!rien) seq.play();
}
Hooks.on("createChatMessage", surJet((msg) => {
  try {
    if (!actif("animations") || !game.modules.get("sequencer")?.active) return;
    if (msg.author?.id !== game.user.id) return;          // chez celui qui lance ; Sequencer le montre à tous
    if (!msg.system?.testType || !msg.rolls?.length) return;
    auraDes(msg);
  } catch (e) { console.warn("Torg-MJ | aura des dés", e); }
}));
globalThis.TorgAuraDes = { essai: (relance = true) => { const tok = canvas.tokens.controlled[0]; if (!tok) return ui.notifications.warn("Sélectionne un jeton."); auraDes({ system: { actor: tok.actor.uuid }, rolls: [{ dice: [{ faces: 20, results: relance ? [{ result: 20, exploded: true, active: true }, { result: 7, active: true }] : [{ result: 1, active: true }] }] }], speaker: {} }); } };

/* ===== 52 bis. Sons d'attaque =====
   Un tir (arme à distance, sort à projectile) s'entend toujours, même raté ; une attaque au corps à corps ratée reste muette.
   Un jeu de base est dans le module (sons/) ; tes fichiers dans torg-donnees/sons/armes/ passent devant. Choix, du plus précis au plus général :
     1. un fichier au nom de l'arme ou du pouvoir (thompson_1.mp3, electro-rayon.mp3 ; thompson_courte_1, thompson_longue_1 pour les rafales) ;
     2. le fichier de sa famille (pistolet, fusil, pompe, rafale_courte, lame, poing, serpent, rayon…) ;
     3. sinon, rien. Plusieurs fichiers numérotés (_1, _2…) = tirage au hasard.
   Volume : curseur « Interface » de chaque joueur (onglet des playlists). */
const CADENCE_RAFALE = 85;   // ms entre deux balles (≈ 700 coups/min), la même que dans les fichiers rafale_*
const ARME_AUTO = /thompson|tommy ?gun|uniquement en (mode )?rafale/i;
const normSon = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// Mode de tir : celui choisi dans la fenêtre de jet ; une arme qui ne tire qu'en rafale (Thompson) fait au moins une rafale courte
function modeDeTir(test, nat) {
  if (nat.rafale >= 6) return "nourrie";
  if (nat.rafale >= 4) return "longue";
  if (nat.rafale >= 2) return "courte";
  const a = armeDuTest(test);
  return ARME_AUTO.test(`${a?.name ?? ""} ${a?.system?.description ?? ""}`) ? "courte" : "seul";
}
let SONS_ARMES = null;       // { "rafale-courte": [chemins], … }
const SONS_DE_BASE = { pistolet: 3, fusil: 2, pompe: 1, rafale_courte: 2, rafale_longue: 2, rafale_nourrie: 2, rayon: 3, lame: 3, poing: 3, contondant: 1, griffe: 1, arc: 1,
  feu: 1, givre: 1, arcane: 1, foudre: 2, explosion: 1, serpent: 1, scorpion: 1, coup_lourd: 1, choc_vehicule: 1, eboulement: 1 };   // dans modules/torg-etats/sons/
async function lireSonsArmes() {
  const carte = {}, base = {};
  for (const [k, n] of Object.entries(SONS_DE_BASE)) base[normSon(k)] = Array.from({ length: n }, (_, i) => `modules/${MOD}/sons/${k}_${i + 1}.mp3`);
  try {
    const FP = foundry.applications.apps.FilePicker.implementation;
    const r = await FP.browse("data", "torg-donnees/sons/armes");
    for (const f of r.files ?? []) {
      let nom = f.split("/").pop(); try { nom = decodeURIComponent(nom); } catch (e) {}
      if (!/\.(mp3|ogg|opus|wav|flac|m4a|webm)$/i.test(nom)) continue;
      (carte[normSon(nom.replace(/\.[^.]+$/, "")).replace(/-\d+$/, "")] ??= []).push(f);
    }
  } catch (e) { /* pas de dossier personnel : les sons de base suffisent */ }
  SONS_ARMES = { ...base, ...carte };   // un fichier à toi remplace celui de base du même nom
}
function famillesSon(test, nat) {
  const arme = armeDuTest(test), nom = normSon(arme?.name);
  let att = null; try { att = test.actor ? fromUuidSync(test.actor) : null; } catch (e) {}
  // le nom de la créature ne compte que pour ses attaques naturelles (pas le couteau du « Cobra Noir »)
  const bete = att?.type !== "stormknight" && (!arme || arme.type === "customAttack") && !/cobra-noir|black-cobra/.test(normSon(att?.name));
  const tout = `${nom} ${bete ? normSon(att?.name) : ""}`, mode = modeDeTir(test, nat), out = [];
  // 1. fichier au nom de l'arme (le nom le plus long gagne) ; jamais un mot de moins de 4 lettres
  const FAMILLES = /^(pistolet|fusil|pompe|rafale-.*|rayon|foudre|feu|givre|arcane|explosion|lame|poing|contondant|griffe|arc|serpent|scorpion|coup-lourd|choc-vehicule|eboulement)$/;
  const propres = Object.keys(SONS_ARMES ?? {}).filter(k => !FAMILLES.test(k)).map(k => ({ k, base: k.replace(/-(courte|longue|nourrie)$/, "") }))
    .filter(x => x.base.length >= 4 && nom.includes(x.base)).sort((a, b) => b.base.length - a.base.length);
  if (mode !== "seul") out.push(...propres.filter(x => x.k.endsWith(`-${mode}`)).map(x => x.k));
  out.push(...propres.filter(x => x.k === x.base).map(x => x.k));
  // 2. famille
  if (/electro-?ra[yi]|ray-?gun|rayon/.test(nom)) out.push("rayon");
  if (nat.blast) out.push("explosion");
  if (nat.n === "laser") out.push("rayon");
  else if (["feu", "foudre", "givre", "arcane"].includes(nat.n)) out.push(nat.n);
  else if (nat.n === "tir") {
    if (nat.lourd && mode === "seul") out.push("explosion");
    else if (!nat.armeFeu) out.push("arc");
    else if (mode !== "seul") out.push(`rafale-${mode}`, "rafale-courte");
    else out.push(/pompe|shotgun|tromblon|canon-scie/.test(nom) ? "pompe" : /fusil|rifle|carabine|carbine|sniper|mauser|garand|kk81/.test(nom) ? "fusil" : "pistolet");
  } else {
    if (/scorpion|dard|pince|sting|pincer/.test(tout)) out.push("scorpion");
    else if (/cobra|serpent|snake|vipere|aspic/.test(tout) && !/epee|sword|khopesh|dague|dagger|poing|fist/.test(nom)) out.push("serpent");
    else if (/griffe|morsure|croc|claw|bite|fang/.test(nom)) out.push("griffe");
    else if (/masse|marteau|gourdin|matraque|baton|club|mace|hammer|staff|batte|crosse/.test(nom)) out.push("contondant");
    else if (!arme || test.skillName === "unarmedCombat" || /poing|punch|fist|mains-nues|unarmed|arts-martiaux/.test(nom)) out.push("poing");
    else out.push("lame");
  }
  return out;
}
/* Le MJ choisit le fichier, puis chaque poste le joue lui-même selon sa qualité graphique :
   faible = un son à la fois et pas de 2e son (coup lourd, éboulement) ; moyen = deux à la fois ; bon = sans limite. */
let _teSonsEnCours = 0;
function jouerSonLocal(src, volume = 0.7, extra = false) {
  if (!src || (extra && !perf("sonsExtra"))) return false;
  if (_teSonsEnCours >= perfSonsMax()) return false;          // déjà assez de sons qui se superposent sur ce poste
  const AH = foundry.audio?.AudioHelper ?? globalThis.AudioHelper;
  if (!AH?.play) return false;
  _teSonsEnCours++;
  let fini = false;
  const liberer = () => { if (!fini) { fini = true; _teSonsEnCours = Math.max(0, _teSonsEnCours - 1); } };
  setTimeout(liberer, 4000);                                    // filet de sécurité si la fin du son n'est pas signalée
  Promise.resolve(AH.play({ src, volume, autoplay: true, loop: false, channel: "interface" }, false)).then(son => {
    const d = Number(son?.duration);
    if (d > 0 && d < 4) setTimeout(liberer, d * 1000 + 50);
  }).catch(() => liberer());
  return true;
}
function jouerSon(cles, { volume = 0.7, tous = true, extra = false } = {}) {
  const k = [cles].flat().find(c => SONS_ARMES?.[c]?.length); if (!k) return false;
  const l = SONS_ARMES[k], src = l[Math.floor(Math.random() * l.length)];
  if (tous) { try { game.socket.emit(CANAL, { type: "teSon", src, volume, extra }); } catch (e) { console.warn("Torg-MJ | son", e); } }
  jouerSonLocal(src, volume, extra);
  return true;
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, (msg) => {
    if (msg?.type !== "teSon" || !actif("sons")) return;
    const src = String(msg.src ?? "");
    if (!/\.(mp3|ogg|opus|wav|flac|m4a|webm)$/i.test(src)) return;
    try { jouerSonLocal(src, Math.min(1, Number(msg.volume) || 0.7), !!msg.extra); } catch (e) { console.warn("Torg-MJ | son", e); }
  });
});
Hooks.once("ready", () => { if (game.user.isGM) lireSonsArmes(); });
Hooks.on("createChatMessage", surJet(async (msg) => {
  try {
    if (!actif("sons") || !estResponsable()) return;      // le MJ déclenche, tout le monde entend (une seule fois)
    if (!SONS_ARMES) await lireSonsArmes();
    const tous = !(msg.whisper?.length || msg.blind);     // jet caché : seul le MJ entend
    const choc = msg.flags?.[MOD]?.impact;
    if (choc) {
      const mur = /bris/i.test(choc.issue ?? "");
      if (!/touche un mur/.test(choc.titre ?? "")) jouerSon("choc-vehicule", { tous });
      if (mur) setTimeout(() => jouerSon("eboulement", { tous, extra: true }), 350);
      return;
    }
    const test = msg.system;
    if (!test || !["attack", "power"].includes(test.testType) || !test.targets?.length) return;
    const nat = natureAttaque(test); if (!nat.n) return;
    let marge = -Infinity;
    for (const t of test.targets) {
      const m = String(t.actionTotalContent ?? test.actionTotalContent ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
      marge = Math.max(marge, m ? Number(m[1]) - Number(m[2]) : (Number(test.result) || 0) >= 3 ? 0 : -1);
    }
    // une arme à distance (ou un sort à projectile) s'entend même quand elle rate ; un coup de poing raté reste muet
    const tirDist = nat.n !== "melee";
    if (marge < 0 && !tirDist) return;
    if (jouerSon(famillesSon(test, nat), { tous }) && marge >= 10) setTimeout(() => jouerSon("coup-lourd", { tous, extra: true }), 220);
  } catch (e) { console.warn("Torg-MJ | sons d'attaque", e); }
}));

/* ===== 53. Annuler les 3 dernières actions du MJ (bouton ↶ de la barre du MJ) =====
   Une « action » = toutes les modifications faites d'un coup (moins d'1,5 s d'écart) : déplacement, percussion
   (mur cassé, gravats, dommages), traces, effets, jetons créés ou supprimés… Sur les jetons, tuiles, murs,
   effets et acteurs. On revient en arrière action par action, jusqu'à 3. */
const PILE_ANNUL = [];
let groupeAnnul = null;
const DOCS_ANNUL = ["Token", "Tile", "Wall", "ActiveEffect", "Actor", "Note", "Drawing"];
function noter(op, libelle) {
  const t = Date.now();
  if (!groupeAnnul || t - groupeAnnul.t > 1500 || !PILE_ANNUL.includes(groupeAnnul)) {
    groupeAnnul = { t, ops: [], lib: new Set() };
    PILE_ANNUL.push(groupeAnnul);
    while (PILE_ANNUL.length > 3) PILE_ANNUL.shift();
  }
  groupeAnnul.t = t; groupeAnnul.ops.push(op); if (libelle) groupeAnnul.lib.add(libelle);
  majBoutonAnnuler();
}
const LIB_DOC = { Token: "jeton", Tile: "tuile", Wall: "mur", ActiveEffect: "effet", Actor: "fiche", Note: "épingle", Drawing: "dessin" };
const suivre = (opts, userId) => game.user.isGM && userId === game.user.id && !opts?.teAnnuler && actif("annuler");
for (const D of DOCS_ANNUL) {
  Hooks.on(`preUpdate${D}`, (doc, changes, opts, userId) => {
    if (!suivre(opts, userId)) return;
    const plat = foundry.utils.flattenObject(changes), avant = {};
    for (const k of Object.keys(plat)) {
      if (k === "_id" || k.startsWith("_stats") || k.includes("-=")) continue;
      const v = foundry.utils.getProperty(doc._source, k);
      avant[k] = v === undefined ? null : foundry.utils.deepClone(v);
    }
    if (Object.keys(avant).length) noter({ type: "maj", uuid: doc.uuid, avant }, `${LIB_DOC[D]} modifié`);
  });
  Hooks.on(`create${D}`, (doc, opts, userId) => { if (suivre(opts, userId)) noter({ type: "cree", uuid: doc.uuid }, `${LIB_DOC[D]} créé`); });
  Hooks.on(`preDelete${D}`, (doc, opts, userId) => {
    if (!suivre(opts, userId)) return;
    noter({ type: "suppr", parent: doc.parent?.uuid ?? null, doc: D, data: doc.toObject() }, `${LIB_DOC[D]} supprimé`);
  });
}
function majBoutonAnnuler() {
  const u = document.getElementById("te-annuler"); if (!u) return;
  u.style.display = actif("annuler") ? "" : "none";
  u.disabled = !PILE_ANNUL.length;
  u.querySelector("span").textContent = PILE_ANNUL.length ? ` ${PILE_ANNUL.length}` : "";
  const dernier = PILE_ANNUL[PILE_ANNUL.length - 1];
  u.dataset.tooltip = PILE_ANNUL.length ? `Annuler la dernière action (${[...dernier.lib].slice(0, 4).join(", ")})<br><small>${PILE_ANNUL.length} action(s) annulable(s), 3 au plus</small>` : "Rien à annuler";
}
async function annulerDerniere() {
  const g = PILE_ANNUL.pop(); if (!g) return;
  if (groupeAnnul === g) groupeAnnul = null;
  const o = { teAnnuler: true, animate: false, diff: true };
  for (const op of [...g.ops].reverse()) {
    try {
      if (op.type === "maj") { const d = await fromUuid(op.uuid); if (d) await d.update(op.avant, o); }
      else if (op.type === "cree") { const d = await fromUuid(op.uuid); if (d) await d.delete(o); }
      else if (op.type === "suppr") {
        const parent = op.parent ? await fromUuid(op.parent) : null;
        const cls = getDocumentClass(op.doc);
        if (op.parent && !parent) continue;
        await cls.create(op.data, { ...o, parent: parent ?? undefined, keepId: true });
      }
    } catch (e) { console.warn("Torg-MJ | annuler", op, e); }
  }
  majBoutonAnnuler();
  ui.notifications.info(`Action annulée (${[...g.lib].slice(0, 4).join(", ")}).`);
}
Hooks.on("canvasReady", () => setTimeout(majBoutonAnnuler, 600));


/* ===== 54. Petites ailes animées au-dessus de l'indicateur d'altitude d'un jeton qui vole ===== */
function dessinerAile(gr, sens, g) {
  const e = g * 0.16;   // envergure d'une aile
  const pts = [0, 0, sens * e * 0.35, -e * 0.55, sens * e, -e * 0.7, sens * e * 0.85, -e * 0.35, sens * e * 0.95, -e * 0.15, sens * e * 0.55, -e * 0.05, sens * e * 0.6, e * 0.12, 0, e * 0.08];
  if (V8()) gr.poly(pts).fill({ color: 0xffffff, alpha: 0.95 }).stroke({ width: Math.max(1, g * 0.012), color: 0x2a2a2a, alpha: 0.9 });
  else { gr.lineStyle(Math.max(1, g * 0.012), 0x2a2a2a, 0.9); gr.beginFill(0xffffff, 0.95); gr.drawPolygon(pts); gr.endFill(); }
}
/* Porteur d'un passager : le véhicule ou la monture sous lui */
function porteurDe(tok) {
  const c = tok.center, el = tok.document.elevation ?? 0;
  return canvas.tokens.placeables.find(v => v !== tok && estPorteur(v.actor) && (v.document.elevation ?? 0) < el + 0.01 && v.bounds?.contains(c.x, c.y)) ?? null;
}
/* Passager : petite étiquette « En selle » (monture) ou « À bord » (véhicule) au lieu des ailes */
function majBadgePassager(tok, porteur) {
  let B = tok._teBadge;
  if (B?.destroyed) B = tok._teBadge = null;
  const genre = porteur ? (porteur.actor?.type === "vehicle" && !estMonture(porteur.document) ? "bord" : "selle") : null;
  if (!genre) { if (B) { B.destroy({ children: true }); tok._teBadge = null; } return; }
  if (B && B._genre === genre) return;
  if (B) B.destroy({ children: true });
  const g = canvas.grid.size, fs = Math.max(10, g * 0.15);
  B = new PIXI.Container(); B.eventMode = "none"; B._genre = genre;
  const ic = new PIXI.Text(genre === "selle" ? "" : "", { fontFamily: "Font Awesome 6 Pro, Font Awesome 6 Free", fontWeight: "900", fontSize: fs, fill: 0x1f1a14 });
  const tx = new PIXI.Text(genre === "selle" ? "En selle" : "À bord", { fontFamily: "Signika, sans-serif", fontWeight: "600", fontSize: fs * 0.9, fill: 0x1f1a14 });
  const pad = fs * 0.35, w = ic.width + tx.width + pad * 3, h = Math.max(ic.height, tx.height) + pad * 0.8;
  const fond = new PIXI.Graphics();
  if (V8()) fond.roundRect(-w / 2, -h / 2, w, h, h / 2).fill({ color: 0xf6efdd, alpha: 0.95 }).stroke({ width: 1.5, color: 0xc9a227 });
  else { fond.lineStyle(1.5, 0xc9a227); fond.beginFill(0xf6efdd, 0.95); fond.drawRoundedRect(-w / 2, -h / 2, w, h, h / 2); fond.endFill(); }
  ic.anchor?.set?.(0, 0.5); tx.anchor?.set?.(0, 0.5);
  ic.position.set(-w / 2 + pad, 0); tx.position.set(-w / 2 + pad * 2 + ic.width, 0);
  B.addChild(fond, ic, tx);
  tok.addChild(B); tok._teBadge = B;
  B.position.set(tok.w / 2, -g * 0.42);
}
function majAiles(tok) {
  if (!tok || tok.destroyed) return;
  const passager = estPorte(tok.document) ? (porteurDe(tok) ?? { actor: { type: "vehicle" } }) : null;
  majBadgePassager(tok, passager);
  if (tok._teBadge) tok._teBadge.position.set(tok.w / 2, -canvas.grid.size * 0.42);
  const vole = actif("ailesVol") && perf("ailesVol") && (tok.document.elevation ?? 0) > 0 && !passager;
  let W = tok._teAiles;
  if (W?.destroyed) W = tok._teAiles = null;
  if (!vole) { if (W) { W.destroy({ children: true }); tok._teAiles = null; } return; }
  const g = canvas.grid.size;
  if (!W) {
    W = new PIXI.Container(); W.eventMode = "none";
    const gA = new PIXI.Graphics(), dA = new PIXI.Graphics();
    dessinerAile(gA, -1, g); dessinerAile(dA, 1, g);
    W.addChild(gA, dA); W._g = gA; W._d = dA;
    tok.addChild(W); tok._teAiles = W;
  }
  // au-dessus du chiffre d'altitude (affiché par Foundry en haut du jeton)
  W.position.set(tok.w / 2, -g * 0.42);
}
Hooks.on("refreshToken", (tok, flags) => { if (flags?.refreshElevation || flags?.refreshSize || flags?.refreshState || flags?.refreshTooltip) majAiles(tok); });
Hooks.on("updateToken", (td, ch) => { if ("elevation" in ch) majAiles(td.object); });
Hooks.on("destroyToken", (tok) => { try { tok._teAiles?.destroy({ children: true }); tok._teBadge?.destroy({ children: true }); } catch (e) {} });
Hooks.on("updateToken", (td, ch) => { if (ch.flags?.Rideable || "x" in ch || "y" in ch) setTimeout(() => { for (const t of canvas.tokens?.placeables ?? []) majAiles(t); }, 400); });
Hooks.on("canvasReady", () => {
  for (const t of canvas.tokens.placeables) majAiles(t);
  if (canvas.app._teAilesTicker) return;
  canvas.app._teAilesTicker = true;
  canvas.app.ticker.add(() => {
    const ph = performance.now() / 1000;
    for (const t of canvas.tokens?.placeables ?? []) {
      const W = t._teAiles; if (!W || W.destroyed) continue;
      const b = Math.sin(ph * 7 + (t.id?.charCodeAt(1) ?? 0));        // battement
      W._g.rotation = 0.35 * b; W._d.rotation = -0.35 * b;
      W._g.scale.y = W._d.scale.y = 0.75 + 0.25 * Math.abs(b);
      W.position.y = -canvas.grid.size * (0.42 + 0.03 * b);
      W.visible = t.visible !== false;
    }
  });
});


/* ===== 49 bis. Brèches et gravats (véhicules, explosions) ===== */
function vehiculeLeger(actor) {
  if (actor?.type !== "vehicle") return false;
  const n = actor.name ?? "", t = Number(actor.system?.toughness) || 99;
  return /moto|bike|side-?car|chopper|kawasaki|scooter|v[ée]lo|quad|quadrunner|charrette|chariot l[ée]ger|balai|hoversled|tra[îi]neau/i.test(n) || t <= 11;
}
async function ouvrirBreche(sc, wd, t, largeur, matCle) {
  // le point d'impact, puis tous les murs bloquants qui passent tout près (murs doublés, mur épais à deux faces)
  const [ax, ay, bx, by] = wd.c, P = { x: ax + (bx - ax) * t, y: ay + (by - ay) * t }, g = sc.grid.size;
  const voisins = sc.walls.filter(w => w.id !== wd.id && (w.move ?? 1) > 0 && !(w.door > 0 && w.ds === 1) && distSegment(P, w.c).d <= g * 0.7);
  for (const w of voisins) { const r = distSegment(P, w.c); await couperMur(sc, w, r.t, largeur, matCle, P); }
  await couperMur(sc, wd, t, largeur, matCle, P);
}
async function couperMur(sc, wd, t, largeur, matCle, P = null) {
  const [x1, y1, x2, y2] = wd.c, L = Math.hypot(x2 - x1, y2 - y1) || 1, dt = (largeur / 2) / L;
  const t0 = Math.max(0, t - dt), t1 = Math.min(1, t + dt);
  const base = wd.toObject(); delete base._id;
  const morceaux = [];
  if (t0 > 0.02) morceaux.push({ ...base, c: [x1, y1, Math.round(x1 + (x2 - x1) * t0), Math.round(y1 + (y2 - y1) * t0)] });
  if (t1 < 0.98) morceaux.push({ ...base, c: [Math.round(x1 + (x2 - x1) * t1), Math.round(y1 + (y2 - y1) * t1), x2, y2] });
  const pts = [...(wd.getFlag(MOD, "brechePts") ?? [])];
  if (P) pts.push({ x: Math.round(P.x), y: Math.round(P.y) });
  for (const mo of morceaux) foundry.utils.setProperty(mo, `flags.${MOD}`, { materiau: matCle, breche: true, brechePts: pts, degatsMur: null });
  try {
    await sc.deleteEmbeddedDocuments("Wall", [wd.id]);
    if (morceaux.length) await sc.createEmbeddedDocuments("Wall", morceaux);
  } catch (e) { console.warn("Torg-MJ | brèche", e); }
}
/* gravats répartis sur la largeur du trou, des deux côtés du mur */
function gravatsLeLong(sc, c, t, largeur, n, matCle) {
  const mat = MATERIAUX_MUR[matCle] ?? MATERIAUX_MUR.briques, g = sc.grid.size, out = [];
  const [x1, y1, x2, y2] = c, L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
  for (let i = 0; i < n; i++) {
    const le = (Math.random() - 0.5) * largeur * 1.1, tr = (Math.random() - 0.5) * g * 1.6 * (0.5 + Math.random());
    const x = px + ux * le - uy * tr, y = py + uy * le + ux * tr, taille = 0.35 + Math.random() * 0.55;
    const type = mat.debris[Math.random() < 0.65 ? 0 : 1];
    const d = tuileTrace(sc, type, x, y, taille) ?? tuileTrace(sc, "debris", x, y, taille);
    if (d) out.push(d);
  }
  return out;
}
/* Une arme explosive près d'un mur l'endommage ; si elle le brise, petit trou (largeur selon la zone d'effet) */
Hooks.on("createChatMessage", async (msg) => {
  try {
    if (!estMJActif() || !actif("percussion")) return;
    const test = msg.system;
    if (!test || test.testType !== "attack" || !test.targets?.length) return;
    const nat = natureAttaque(test); if (!nat.blast) return;
    const sc = canvas.scene; if (!sc) return;
    const g = sc.grid.size, rayon = Math.max(g * 0.5, (nat.tailleBlast / (Number(sc.grid.distance) || 1)) * g);
    const torgDamage = await fonctionDegats();
    const faits = new Set(), tuiles = [], lignes = [];
    for (const t of test.targets) {
      let td = null; try { td = fromUuidSync(t.uuid); } catch (e) {}
      if (td?.documentName !== "Token" || td.parent !== sc) continue;
      const c = centreJeton(td);
      const m = murLePlusProche(c, rayon); if (!m || faits.has(m.w.id)) continue;
      faits.add(m.w.id);
      const wd = m.w.document, cle = wd.getFlag(MOD, "materiau") ?? (wd.door > 0 ? "bois" : "briques"), mat = MATERIAUX_MUR[cle];
      const dmg = Number(t.damage) || 0; if (!dmg) continue;
      const bl = torgDamage ? torgDamage(dmg, mat.res, {}).wounds : Math.max(0, Math.floor((dmg - mat.res) / 5));
      const total = (wd.getFlag(MOD, "degatsMur")?.bles ?? 0) + bl;
      const trou = Math.min(g * 2.5, Math.max(g * 0.8, rayon * 0.8));
      const Pi = pointSur(wd.c, m.r.t);
      if (bl > 0) await fumeeImpact(sc, Pi.x, Pi.y, Math.max(1.5, trou / g * 1.3));
      if (bl > 0 && total >= mat.bles) {
        await ouvrirBreche(sc, wd, m.r.t, trou, cle);
        tuiles.push(...gravatsLeLong(sc, wd.c, m.r.t, trou, Math.round(4 * trou / g), cle));
        lignes.push(`L'explosion ouvre un trou dans le mur (${mat.nom}).`);
      } else if (bl > 0) {
        try { await wd.update({ [`flags.${MOD}.degatsMur`]: { bles: total, x: Math.round(Pi.x), y: Math.round(Pi.y) }, [`flags.${MOD}.materiau`]: cle }); } catch (e) {}
        tuiles.push(...gravatsLeLong(sc, wd.c, m.r.t, trou, Math.round(2 * trou / g), cle));
        lignes.push(`L'explosion fissure le mur (${mat.nom}, ${total}/${mat.bles} Blessure(s)).`);
      }
    }
    if (tuiles.length && actif("traces")) try { await sc.createEmbeddedDocuments("Tile", tuiles); } catch (e) {}
    if (lignes.length) await ChatMessage.create({ speaker: { alias: "Explosion" },
      flags: { [MOD]: { impact: { titre: "touche un mur", issue: lignes.some(l => /trou/.test(l)) ? "Mur brisé" : "Mur fissuré", classe: lignes.some(l => /trou/.test(l)) ? "specta" : "bon", details: lignes.map(texteSeul) } } },
      content: `<div class="te-percussion"><h3><i class="fa-solid fa-bomb"></i> Mur touché par l'explosion</h3><p>${lignes.join("</p><p>")}</p></div>`, whisper: game.users.filter(u => u.isGM).map(u => u.id) });
  } catch (e) { console.warn("Torg-MJ | explosion et murs", e); }
});


/* ===== 49 ter. Marques sur la carte (mur fissuré / mur brisé) et fumée d'impact =====
   Les marques sont dessinées d'après les murs eux-mêmes : annuler ou supprimer le mur fait disparaître la marque.
   La fumée est faite de tuiles (visibles de tous), retirées au round suivant, ou après 20 s hors combat. */
function texteSeul(h) { const d = document.createElement("div"); d.innerHTML = h; return d.textContent.trim(); }
function pointSur(c, t) { const [ax, ay, bx, by] = c; return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t }; }
async function fumeeImpact(sc, x, y, cases) {
  if (!sc || !texture("fumee")) return;
  const g = sc.grid.size, n = 4 + Math.round(Math.random() * 2), tuiles = [];
  const combat = combatDeScene(sc), round = combat?.started ? combat.round : null;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 2 * Math.PI, d = Math.random() * cases * g * 0.35;
    const t = tuileTrace(sc, "fumee", x + Math.cos(a) * d, y + Math.sin(a) * d, cases * (0.7 + Math.random() * 0.6), undefined, i % 2 ? 0x8a8580 : null, 0.4 + Math.random() * 0.2);
    if (!t) continue;
    t.flags[MOD].fumeeImpact = { combat: combat?.id ?? null, round, t: Date.now() };
    t.elevation = 2;
    tuiles.push(t);
  }
  let crees = [];
  try { crees = await sc.createEmbeddedDocuments("Tile", tuiles); } catch (e) { console.warn("Torg-MJ | fumée d'impact", e); }
  if (round == null && crees.length) setTimeout(() => dissiperFumees(sc, crees.map(c => c.id)), 20000);
}
async function dissiperFumees(sc, ids) {
  const reste = ids.filter(id => sc.tiles.has(id));
  if (reste.length) try { await sc.deleteEmbeddedDocuments("Tile", reste); } catch (e) {}
}
Hooks.on("updateCombat", (combat, ch) => {
  if (!estMJActif() || !("round" in ch)) return;
  const sc = combat.scene ?? canvas?.scene; if (!sc) return;
  dissiperFumees(sc, sc.tiles.filter(t => { const f = t.getFlag(MOD, "fumeeImpact"); return f && (f.round == null || f.round < combat.round); }).map(t => t.id));
});
Hooks.on("deleteCombat", (combat) => {
  if (!estMJActif()) return; const sc = combat.scene ?? canvas?.scene; if (!sc) return;
  dissiperFumees(sc, sc.tiles.filter(t => t.getFlag(MOD, "fumeeImpact")).map(t => t.id));
});
Hooks.on("canvasReady", () => {     // fumée oubliée (monde rechargé pendant qu'elle flottait)
  if (!estMJActif()) return; const sc = canvas.scene, combat = combatDeScene(sc);
  dissiperFumees(sc, sc.tiles.filter(t => { const f = t.getFlag(MOD, "fumeeImpact"); return f && (!combat?.started || f.combat !== combat.id) && Date.now() - (f.t ?? 0) > 20000; }).map(t => t.id));
});

const marquesMur = { c: null, minuterie: null };
function badgeMur(x, y, g, glyphe, couleur, titre) {
  const b = new PIXI.Container(), r = g * 0.24;
  const fond = new PIXI.Graphics();
  fond.lineStyle(Math.max(2, g * 0.035), couleur, 1).beginFill(0x1d1a17, 0.88).drawCircle(0, 0, r).endFill();
  fond.lineStyle(1, 0xffffff, 0.25).drawCircle(0, 0, r - Math.max(2, g * 0.035));
  b.addChild(fond);
  const ic = new PIXI.Text(glyphe, { fontFamily: "Font Awesome 6 Pro, Font Awesome 6 Free", fontWeight: "900", fontSize: r * 1.05, fill: couleur });
  ic.anchor.set(0.5); b.addChild(ic);
  if (titre) {
    const tx = new PIXI.Text(titre, { fontFamily: "Signika, sans-serif", fontWeight: "700", fontSize: Math.max(11, g * 0.15), fill: 0xffffff, stroke: 0x000000, strokeThickness: 3 });
    tx.anchor.set(0.5, 0); tx.y = r + 2; b.addChild(tx);
  }
  b.position.set(x, y);
  return b;
}
function lignesFissure(gr, x, y, c, g, force, graine) {
  // fissures en zigzag de part et d'autre du point, le long du mur et un peu en travers
  let s = graine; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const [ax, ay, bx, by] = c, L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
  gr.lineStyle(Math.max(2, g * 0.03), 0x2a1e14, 0.9);
  const branches = 3 + Math.round(force * 3);
  for (let i = 0; i < branches; i++) {
    let px = x, py = y; gr.moveTo(px, py);
    const sens = i % 2 ? 1 : -1, segs = 3 + Math.round(rnd() * 3), pas = g * (0.12 + force * 0.12);
    for (let k = 0; k < segs; k++) {
      const tr = (rnd() - 0.5) * pas * 1.6;
      px += ux * pas * sens - uy * tr; py += uy * pas * sens + ux * tr;
      gr.lineTo(px, py);
    }
  }
}
function dessinerMarquesMur() {
  try {
    marquesMur.c?.destroy({ children: true }); marquesMur.c = null;
    if (!canvas?.ready || !actif("percussion")) return;
    const g = canvas.grid.size, c = new PIXI.Container(); c.eventMode = "none";
    const vus = new Set();
    for (const w of canvas.walls.placeables) {
      const wd = w.document, d = wd.getFlag(MOD, "degatsMur");
      if (d?.bles > 0 && d.x != null) {
        const mat = MATERIAUX_MUR[wd.getFlag(MOD, "materiau")] ?? MATERIAUX_MUR.briques;
        const gr = new PIXI.Graphics(); lignesFissure(gr, d.x, d.y, wd.c, g, Math.min(1, d.bles / mat.bles), (d.x * 7 + d.y * 13) % 233280); c.addChild(gr);
        const bf = badgeMur(d.x, d.y, g, "\ue3b1", 0xf0a23a, `Fissuré ${d.bles}/${mat.bles}`); bf._teMarque = { type: "fissure", P: { x: d.x, y: d.y }, wallId: wd.id }; c.addChild(bf);
      }
      for (const P of wd.getFlag(MOD, "brechePts") ?? []) {
        const cle = `${Math.round(P.x / (g * 0.5))},${Math.round(P.y / (g * 0.5))}`;
        if (vus.has(cle)) continue; vus.add(cle);
        const bb = badgeMur(P.x, P.y, g, "\ue4dc", 0xe0463c, "Brèche"); bb._teMarque = { type: "breche", P: { x: P.x, y: P.y }, wallId: wd.id }; c.addChild(bb);
      }
    }
    if (!c.children.length) return c.destroy();
    (canvas.interface ?? canvas.controls).addChild(c);
    marquesMur.c = c;
    badgesCliquables();
  } catch (e) { console.warn("Torg-MJ | marques de mur", e); }
}
function planifierMarquesMur() { clearTimeout(marquesMur.minuterie); marquesMur.minuterie = setTimeout(dessinerMarquesMur, 150); }
for (const h of ["canvasReady", "createWall", "updateWall", "deleteWall"]) Hooks.on(h, planifierMarquesMur);

/* ===== 55. Garde-fou d'orientation : si l'image et le gabarit d'un véhicule ne correspondent plus
   (image debout dans un gabarit couché, ou l'inverse), on remet tout d'aplomb d'après l'orientation mémorisée. */
const dec = (x) => { try { return decodeURIComponent(String(x ?? "")); } catch (e) { return String(x ?? ""); } };
function orientIncoherente(td) {
  const f = td.getFlag(MOD, "orient"); if (!f?.src || f.w0 == null) return false;
  const a = (((f.angle ?? 0) % 360) + 360) % 360;
  const srcAttendue = a ? `torg-donnees/rotations/${nomRotation(f.src, a)}` : f.src;
  const { w: wA, h: hA } = dimsOrient(f.w0, f.h0, a);
  const cur = dec(td.texture.src);
  const imageOk = cur === dec(srcAttendue) || cur.endsWith("/" + dec(srcAttendue).split("/").pop());
  const tailleOk = Math.abs(td.width - wA) < 0.01 && Math.abs(td.height - hA) < 0.01;
  return imageOk && tailleOk ? false : { imageOk, tailleOk, cur, srcAttendue, wA, hA, w: td.width, h: td.height };
}
const _teVerifOrient = new Map();
function verifierOrient(td) {
  if (!estMJActif() || !actif("orientation") || !td.getFlag(MOD, "orient")) return;
  clearTimeout(_teVerifOrient.get(td.id));
  _teVerifOrient.set(td.id, setTimeout(async () => {
    if (td.object?.animationContexts?.size) return verifierOrient(td);
    let pb = orientIncoherente(td);
    if (!pb) {
      // gabarit de base couché alors que l'image d'origine est debout (ou l'inverse) : à remettre d'aplomb aussi
      const f = td.getFlag(MOD, "orient");
      try {
        const dim = f?.src && f.w0 != null && f.w0 !== f.h0 ? await dimsImage(f.src) : null;
        if (dim && dim.w !== dim.h && (dim.h > dim.w) !== (f.h0 > f.w0)) pb = { imageOk: true, w: td.width, h: td.height, wA: "?", hA: "? (gabarit de base à l'envers de l'image)" };
      } catch (e) {}
    }
    if (!pb) return;
    console.warn(`Torg-MJ | orientation désynchronisée, correction : ${td.name} — image ${pb.imageOk ? "ok" : "fausse"}, taille ${pb.w}×${pb.h} au lieu de ${pb.wA}×${pb.hA}. Dernier changement de taille : ${td._teDerniereTaille ?? "inconnu"}`);
    try { await orienter(td, td.getFlag(MOD, "orient").angle ?? 0); } catch (e) { console.warn("Torg-MJ | correction orientation", e); }
  }, 900));
}
Hooks.on("updateToken", (td, ch, opts, userId) => {
  if (userId !== game.user.id) return;
  if ("texture" in ch || "width" in ch || "height" in ch || ch.flags?.[MOD]?.orient || "x" in ch || "y" in ch) verifierOrient(td);
});
Hooks.on("canvasReady", () => setTimeout(() => { if (game.user.isGM) for (const t of canvas.tokens.placeables) verifierOrient(t.document); }, 2000));

/* ===== 56. Clic droit sur une marque « Brèche » ou « Fissuré » (MJ) : la retirer, ou reboucher le mur ===== */
const proche = (a, b, d = 3) => Math.hypot(a.x - b.x, a.y - b.y) <= d;
async function retirerMarqueBreche(P) {
  const maj = [];
  for (const w of canvas.scene.walls) {
    const pts = w.getFlag(MOD, "brechePts"); if (!pts?.length) continue;
    const reste = pts.filter(q => !proche(q, P, canvas.grid.size * 0.5));
    if (reste.length !== pts.length) maj.push({ _id: w.id, [`flags.${MOD}.brechePts`]: reste });
  }
  if (maj.length) await canvas.scene.updateEmbeddedDocuments("Wall", maj);
}
async function reboucherBreche(P) {
  const g = canvas.grid.size, sc = canvas.scene;
  // les murs coupés à cet endroit, et pour chacun l'extrémité au bord du trou
  const bouts = [];
  for (const w of sc.walls) {
    if (!(w.getFlag(MOD, "brechePts") ?? []).some(q => proche(q, P, g * 0.5))) continue;
    const [x1, y1, x2, y2] = w.c, A = { x: x1, y: y1 }, B = { x: x2, y: y2 };
    const e = Math.hypot(A.x - P.x, A.y - P.y) < Math.hypot(B.x - P.x, B.y - P.y) ? A : B;
    const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    bouts.push({ w, e, u: { x: (x2 - x1) / L, y: (y2 - y1) / L } });
  }
  // on relie deux bouts alignés, de part et d'autre du trou (murs doublés : une paire par mur)
  const pris = new Set(), neufs = [];
  for (let i = 0; i < bouts.length; i++) {
    if (pris.has(i)) continue;
    let best = -1, bd = Infinity;
    for (let j = 0; j < bouts.length; j++) {
      if (j === i || pris.has(j)) continue;
      const a = bouts[i], b = bouts[j], d = Math.hypot(a.e.x - b.e.x, a.e.y - b.e.y);
      const aligne = Math.abs(a.u.x * b.u.y - a.u.y * b.u.x) < 0.2;
      if (aligne && d > 1 && d <= g * 4 && d < bd) { bd = d; best = j; }
    }
    if (best < 0) continue;
    pris.add(i); pris.add(best);
    const base = bouts[i].w.toObject(); delete base._id;
    const mat = bouts[i].w.getFlag(MOD, "materiau");
    base.c = [Math.round(bouts[i].e.x), Math.round(bouts[i].e.y), Math.round(bouts[best].e.x), Math.round(bouts[best].e.y)];
    base.flags = { ...(base.flags ?? {}), [MOD]: { materiau: mat ?? null, breche: false, brechePts: [], degatsMur: null } };
    neufs.push(base);
  }
  if (neufs.length) await sc.createEmbeddedDocuments("Wall", neufs);
  await retirerMarqueBreche(P);
  return neufs.length;
}
async function menuMarqueMur(type, P, wallId) {
  const D = foundry.applications.api.DialogV2;
  if (type === "fissure") {
    const ok = await D.confirm({ window: { title: "Mur fissuré", icon: "fa-solid fa-hammer" },
      content: "<p>Retirer la fissure ? Le mur redevient intact.</p>",
      yes: { label: "Retirer la fissure", icon: "fa-solid fa-eraser" }, no: { label: "Annuler", default: true } });
    if (ok) await canvas.scene.walls.get(wallId)?.update({ [`flags.${MOD}.degatsMur`]: null });
    return;
  }
  const choix = await D.wait({
    window: { title: "Brèche", icon: "fa-solid fa-road-barrier" },
    content: "<p>Que faire de cette brèche ?</p><ul><li><b>Supprimer la marque</b> : le trou reste, seule l'icône disparaît.</li><li><b>Reboucher le mur</b> : le mur est refermé, il bloque de nouveau le passage et la vue.</li></ul><p>Les gravats éventuels sont des tuiles : clic droit dessus dans les outils de tuiles pour les effacer.</p>",
    buttons: [
      { action: "marque", label: "Supprimer la marque", icon: "fa-solid fa-eraser" },
      { action: "mur", label: "Reboucher le mur", icon: "fa-solid fa-trowel-bricks" },
      { action: "non", label: "Annuler", default: true }
    ], rejectClose: false
  });
  try {
    if (choix === "marque") { await retirerMarqueBreche(P); ui.notifications.info("Marque de brèche supprimée."); }
    else if (choix === "mur") {
      const n = await reboucherBreche(P);
      ui.notifications.info(n ? "Mur rebouché." : "Marque supprimée, mais je n'ai pas retrouvé les deux bords du trou : redessine le mur à la main.");
    }
  } catch (e) { console.warn("Torg-MJ | brèche", e); ui.notifications.error("Impossible de modifier la brèche : voir la console (F12)."); }
}
/* rend les badges cliquables pour le MJ (appelé juste après dessinerMarquesMur) */
function badgesCliquables() {
  const c = marquesMur.c; if (!c || !game.user.isGM) return;
  c.eventMode = "passive";
  for (const b of c.children) {
    const info = b._teMarque; if (!info) continue;
    b.eventMode = "static"; b.cursor = "context-menu";
    b.on("rightdown", (ev) => { ev.stopPropagation(); menuMarqueMur(info.type, info.P, info.wallId); });
  }
}

/* ===== 57. Glisser une menace de la barre de macros sur la carte : pose un pion (au lieu d'ouvrir sa fiche) ===== */
function uuidActeurDeMacro(macro) {
  const m = /toggleDocumentSheet\(\s*["'`]([^"'`]+)["'`]/.exec(macro?.command ?? "");
  return m?.[1] ?? null;
}
async function acteurMondePour(src) {
  if (!src) return null;
  if (!src.pack) return src;
  // menace de compendium : on réutilise la copie déjà importée, sinon on l'importe une fois
  const deja = game.actors.find(a => (a._stats?.compendiumSource ?? a.flags?.core?.sourceId) === src.uuid);
  if (deja) return deja;
  let dossier = game.folders.find(f => f.type === "Actor" && f.name === "Menaces posées");
  if (!dossier) dossier = await Folder.create({ name: "Menaces posées", type: "Actor", color: "#7a2b2b" });
  const data = game.actors.fromCompendium(src);
  data.folder = dossier.id;
  return Actor.create(data);
}
async function poserDepuisMacro(macro, x, y, event) { return poserActeur(uuidActeurDeMacro(macro), x, y, event); }
async function poserActeur(uuid, x, y, event) {
  try {
    const src = await fromUuid(uuid);
    if (!(src instanceof Actor)) return;
    const actor = await acteurMondePour(src); if (!actor) return;
    const sc = canvas.scene, g = sc.grid.size;
    const td = await actor.getTokenDocument({}, { parent: sc });
    const w = (td.width ?? 1) * g, h = (td.height ?? 1) * g;
    let p = { x: x - w / 2, y: y - h / 2 };
    const M = CONST.GRID_SNAPPING_MODES;
    if (!event?.shiftKey && M && canvas.grid.getSnappedPoint) p = canvas.grid.getSnappedPoint(p, { mode: M.TOP_LEFT_VERTEX ?? M.TOP_LEFT_CORNER ?? 0 });
    const obj = td.toObject(); obj.x = Math.round(p.x); obj.y = Math.round(p.y);
    if (event?.altKey) obj.hidden = true;
    await sc.createEmbeddedDocuments("Token", [obj]);
    console.log("Torg-MJ | pion posé :", actor.name);
  } catch (e) { console.warn("Torg-MJ | pose depuis la barre de macros", e); ui.notifications.error("Impossible de poser ce pion : voir la console (F12)."); }
}
Hooks.on("dropCanvasData", (cv, data, event) => {
  // case de la barre MJ de la scène (torg-scenarios) contenant une menace / un acteur
  if (data?.type === "Actor" && Number.isInteger(data.teBarre) && data.uuid && game.user.isGM) {
    console.log("Torg-MJ | menace lâchée depuis la barre MJ :", data.uuid);
    poserActeur(data.uuid, data.x, data.y, event); return false;
  }
  if (data?.type !== "Macro" || !game.user.isGM) return;
  let macro = null;
  try { macro = data.uuid ? fromUuidSync(data.uuid) : game.macros.get(data.id ?? game.user.hotbar?.[data.slot]); } catch (e) {}
  console.log("Torg-MJ | macro lâchée sur la carte :", macro?.name, "→ acteur :", uuidActeurDeMacro(macro));
  if (!uuidActeurDeMacro(macro)) return;               // macro ordinaire : comportement normal
  poserDepuisMacro(macro, data.x, data.y, event);
  return false;
});

/* ===== 58. Jouer le personnage d'un joueur absent, pour la séance, puis le rendre ===== */
const OWNER = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
function joueursDe(a) { return game.users.filter(u => !u.isGM && a.ownership?.[u.id] === OWNER); }
function empruntDe(a) { return a?.getFlag(MOD, "emprunt") ?? null; }
function persoEmpruntables(user = game.user) {
  // (calculé chez le MJ : un joueur ne voit pas les fiches des autres) personnages de joueurs
  // dont aucun propriétaire n'est connecté, pas déjà empruntés, pas à celui qui demande
  return game.actors.filter(a => a.type === "stormknight" && !a.getFlag(MOD, "ancienPJ") && !empruntDe(a)
    && joueursDe(a).length && !joueursDe(a).some(u => u.active || u.id === user.id));
}
// PNJ amicaux du combat en cours (pion « Amical »), que personne de connecté ne joue déjà
function pnjAmicaux(user = game.user) {
  const out = new Map(), AMI = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
  for (const cb of game.combat?.combatants ?? []) {
    const a = game.actors.get(cb.actorId), td = cb.token;
    if (!a || !td || td.disposition !== AMI || out.has(a.id)) continue;
    if (a.type === "stormknight" && joueursDe(a).length) continue;      // personnage d'un joueur : règle des absents
    if (empruntDe(a) || a.testUserPermission(user, "OWNER")) continue;
    if (game.users.some(u => !u.isGM && u.active && u.id !== user.id && a.testUserPermission(u, "OWNER"))) continue;
    out.set(a.id, a);
  }
  return [...out.values()];
}
const descEmprunt = (a) => ({ id: a.id, name: a.name, img: a.img, joueurs: joueursDe(a).map(u => u.name).join(", ") || "PNJ amical" });
let attenteListe = null;
function listeEmpruntables() {
  if (game.user.isGM) return Promise.resolve([...persoEmpruntables(), ...pnjAmicaux()].map(descEmprunt));
  if (!game.users.some(u => u.isGM && u.active)) { ui.notifications.warn("Le MJ doit être connecté pour cela."); return Promise.resolve(null); }
  return new Promise(res => {
    attenteListe = res; game.socket.emit(CANAL, { type: "listeEmprunts", userId: game.user.id });
    setTimeout(() => { if (attenteListe === res) { attenteListe = null; ui.notifications.error("Le MJ n'a pas répondu : il doit recharger le monde (F5) après la mise à jour du module."); res(null); } }, 6000);
  });
}
const mesEmprunts = () => game.actors.filter(a => empruntDe(a)?.userId === game.user.id);
async function executerEmprunt(user, a) {
  if (!user || !a) return "Personnage introuvable.";
  if (empruntDe(a)) return `${a.name} est déjà joué par ${empruntDe(a).nom}.`;
  const pj = a.type === "stormknight" && joueursDe(a).length;
  if (pj && joueursDe(a).some(u => u.active)) return "Son joueur est connecté : demande-lui.";
  if (!pj && !pnjAmicaux(user).includes(a)) return `${a.name} n'est pas un allié du combat (seuls les pions « Amical » se prêtent, pas les neutres ni les ennemis).`;
  const avant = a.ownership?.[user.id] ?? null;
  await a.update({ [`ownership.${user.id}`]: OWNER, [`flags.${MOD}.emprunt`]: { userId: user.id, nom: user.name, avant, depuis: Date.now() } });
  ChatMessage.create({ whisper: game.users.filter(u => u.isGM || u.id === user.id).map(u => u.id),
    content: `<p>🎭 <b>${user.name}</b> joue <b>${a.name}</b> pour cette séance (son joueur est absent). Pour le rendre : bouton <i class="fa-solid fa-masks-theater"></i> en haut à gauche.</p>` });
  return null;
}
async function executerRendre(a, motif = "") {
  const e = empruntDe(a); if (!e) return;
  // la table des droits est réécrite en entier (Foundry v14 refuse la suppression clé par clé)
  const own = { default: 0, ...foundry.utils.deepClone(a.ownership ?? {}) };
  if (e.avant === null || e.avant === undefined) delete own[e.userId]; else own[e.userId] = e.avant;
  await a.update({ ownership: own }, { recursive: false, diff: false });
  await a.unsetFlag(MOD, "emprunt");
  ChatMessage.create({ whisper: game.users.filter(u => u.isGM || u.id === e.userId).map(u => u.id),
    content: `<p>🎭 <b>${a.name}</b> est rendu${motif ? ` (${motif})` : ""} : ${e.nom} ne le joue plus.</p>` });
}
function demanderEmprunt(type, actorId) {
  if (game.user.isGM) { const a = game.actors.get(actorId); return type === "emprunter" ? executerEmprunt(game.user, a) : executerRendre(a); }
  if (!game.users.some(u => u.isGM && u.active)) return ui.notifications.warn("Le MJ doit être connecté pour cela.");
  game.socket.emit(CANAL, { type, actorId, userId: game.user.id });
  ui.notifications.info(type === "emprunter" ? "Demande envoyée au MJ : attends qu'il l'accepte…" : "Demande envoyée au MJ…");
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, async (msg) => {
    if (msg?.type === "reponseListe") { if (msg.userId === game.user.id && attenteListe) { const r = attenteListe; attenteListe = null; r(msg.liste ?? []); } return; }
    if (msg?.type === "listeEmprunts") { if (!estResponsable()) return; const u = game.users.get(msg.userId); game.socket.emit(CANAL, { type: "reponseListe", userId: msg.userId, liste: u ? [...persoEmpruntables(u), ...pnjAmicaux(u)].map(descEmprunt) : [] }); return; }
    if (msg?.type === "reponseEmprunt") { if (msg.userId === game.user.id) (msg.ok ? ui.notifications.info : ui.notifications.warn).call(ui.notifications, msg.texte); return; }
    if (!["emprunter", "rendreEmprunt"].includes(msg?.type) || !estResponsable()) return;
    const user = game.users.get(msg.userId), a = game.actors.get(msg.actorId);
    let ok = true, texte = "";
    try {
      if (msg.type === "emprunter") {
        // le MJ valide (ou refuse) la demande
        const D = foundry.applications.api.DialogV2;
        const accord = await D.confirm({
          window: { title: "Demande d'un joueur", icon: "fa-solid fa-masks-theater" },
          content: `<p><b>${user?.name}</b> demande à jouer <b>${a?.name ?? "?"}</b> pour cette séance.</p><p>Accepter ?</p>`,
          yes: { label: "Accepter", icon: "fa-solid fa-check" }, no: { label: "Refuser", icon: "fa-solid fa-xmark", default: true }, rejectClose: false
        });
        if (!accord) { ok = false; texte = `Le MJ a refusé : tu ne joues pas ${a?.name ?? "ce personnage"}.`; }
        else { const err = await executerEmprunt(user, a); ok = !err; texte = err ?? `Le MJ a accepté : tu joues ${a?.name} pour cette séance.`; }
      }
      else { if (empruntDe(a)?.userId !== user?.id) { ok = false; texte = "Ce personnage ne t'est pas prêté."; } else { await executerRendre(a); texte = `${a.name} est rendu.`; } }
    } catch (e) { ok = false; texte = "Erreur chez le MJ : " + e.message; console.error(e); }
    game.socket.emit(CANAL, { type: "reponseEmprunt", userId: msg.userId, ok, texte });
  });
  // MJ : on rend tout seul les personnages prêtés depuis plus de 12 h (séance terminée)
  if (estResponsable()) for (const a of game.actors.filter(x => empruntDe(x) && Date.now() - (empruntDe(x).depuis ?? 0) > 12 * 3600e3)) executerRendre(a, "fin de séance");
});
// le vrai joueur se connecte : son personnage lui revient
Hooks.on("userConnected", (user, connecte) => {
  if (!connecte || user.isGM || !estResponsable()) return;
  for (const a of game.actors.filter(x => empruntDe(x) && joueursDe(x).some(u => u.id === user.id && u.id !== empruntDe(x).userId))) executerRendre(a, `${user.name} est de retour`);
});
async function fenetreEmprunts() {
  const D = foundry.applications.api.DialogV2;
  const libres = await listeEmpruntables(); if (libres === null) return;
  const miens = mesEmprunts().map(descEmprunt);
  if (!libres.length && !miens.length) return ui.notifications.info("Aucun personnage à reprendre : tous les joueurs sont là.");
  const ligne = (a, action, lib) => `<button type="button" class="te-emprunt" data-action-te="${action}" data-id="${a.id}" data-nom="${foundry.utils.escapeHTML?.(a.name) ?? a.name}"><img src="${a.img}" width="32" height="32"> ${a.name} <small>(${a.joueurs})</small> — ${lib}</button>`;
  const html = (miens.length ? `<h3>Personnages que tu joues pour la séance</h3>${miens.map(a => ligne(a, "rendre", "le rendre")).join("")}` : "")
    + (libres.length ? `<h3>Personnages disponibles</h3><p>Personnages de joueurs absents et PNJ alliés du combat : tu peux les jouer pendant la séance. Un personnage revient tout seul à son joueur quand il se connecte.</p>${libres.map(a => ligne(a, "prendre", "le jouer")).join("")}` : "");
  const dlg = new D({ window: { title: "Jouer un personnage absent", icon: "fa-solid fa-masks-theater" }, content: `<div class="te-emprunts">${html}</div>`,
    buttons: [{ action: "fermer", label: "Fermer", default: true }] });
  await dlg.render({ force: true });
  dlg.element.querySelectorAll(".te-emprunt").forEach(b => b.addEventListener("click", async () => {
    const id = b.dataset.id, nom = b.dataset.nom;
    if (b.dataset.actionTe === "prendre") demanderEmprunt("emprunter", id);
    else if (await D.confirm({ window: { title: "Rendre ce personnage ?" }, content: `<p>Tu ne pourras plus jouer <b>${nom}</b>. Il revient à son joueur.</p>`, yes: { label: "Rendre" }, no: { label: "Annuler", default: true } })) demanderEmprunt("rendreEmprunt", id);
    dlg.close();
  }));
}
globalThis.TorgEmprunts = { ouvrir: fenetreEmprunts };
function boutonEmprunts() {
  const barre = document.getElementById("te-boutons-joueur");
  if (!barre || game.user.isGM || barre.querySelector(".te-emprunt-btn")) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "te-bouton-rond te-emprunt-btn";
  b.dataset.tooltip = "Jouer le personnage d'un joueur absent (ou le rendre)";
  b.innerHTML = '<i class="fa-solid fa-masks-theater"></i>';
  b.addEventListener("click", fenetreEmprunts);
  barre.append(b);
}
for (const h of ["renderPlayers", "renderPlayerList"]) Hooks.on(h, () => setTimeout(boutonEmprunts, 50));
// aussi par clic droit sur le combattant, dans l'onglet Combat
function optionsCombattant(_app, options) {
  const cDe = (li) => { const el = li?.[0] ?? li; return game.combat?.combatants.get(el?.dataset?.combatantId) ?? null; };
  const acteurDe = (li) => cDe(li)?.actor ?? null;
  // le joueur ne voit pas la fiche des autres : on propose, et le MJ vérifie que le joueur est bien absent
  options.push({ name: "Jouer ce personnage (allié ou joueur absent)", icon: '<i class="fa-solid fa-masks-theater"></i>',
    condition: (li) => { const c = cDe(li); return !!c && !game.user.isGM && !c.isOwner && !!c.actorId && c.token?.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY; },
    callback: (li) => demanderEmprunt("emprunter", cDe(li).actorId) });
  options.push({ name: "Rendre ce personnage", icon: '<i class="fa-solid fa-hand-holding"></i>',
    condition: (li) => empruntDe(acteurDe(li))?.userId === game.user.id,
    callback: (li) => demanderEmprunt("rendreEmprunt", acteurDe(li).id) });
}
Hooks.on("getCombatantContextOptions", optionsCombattant);
Hooks.on("getCombatTrackerEntryContext", optionsCombattant);
// et dans le menu ⋮ de la fiche
Hooks.on("getHeaderControlsActorSheetV2", (app, controls) => {
  const a = app.document; if (!(a instanceof Actor) || !Array.isArray(controls) || controls.some(c => c.action === "teRendre")) return;
  if (empruntDe(a)?.userId === game.user.id) controls.push({ action: "teRendre", icon: "fa-solid fa-hand-holding", label: "Rendre ce personnage à son joueur", onClick: () => demanderEmprunt("rendreEmprunt", a.id) });
});

/* ===== 59. Les fiches et les journaux se rouvrent à la même place et à la même taille ===== */
Hooks.once("init", () => game.settings.register(MOD, "fenetres", { scope: "client", config: false, type: Object, default: {} }));
function cleFenetre(app) {
  const d = app?.document;
  if (d instanceof Actor) return { cle: `Actor.${d.id}`, type: "Actor" };
  if (d instanceof JournalEntry) return { cle: `JournalEntry.${d.id}`, type: "JournalEntry" };
  return null;
}
function memoriserFenetre(app) {
  try {
    const k = cleFenetre(app); if (!k || app.minimized) return;
    const p = app.position; if (!p || !(p.width > 100) || !(p.height > 100)) return;
    const pos = { left: Math.round(p.left), top: Math.round(p.top), width: Math.round(p.width), height: Math.round(p.height) };
    const m = { ...(game.settings.get(MOD, "fenetres") ?? {}) };
    m[k.cle] = pos; m[`${k.type}.*`] = pos;   // la dernière place sert aussi aux fiches jamais ouvertes
    game.settings.set(MOD, "fenetres", m);
  } catch (e) { console.warn("Torg-MJ | mémoire des fenêtres", e); }
}
Hooks.on("renderApplicationV2", (app, el, ctx, opts) => {
  if (!opts?.isFirstRender) return;
  const k = cleFenetre(app); if (!k) return;
  // Une fiche déjà ouverte avant revient à SA place. Une fiche jamais ouverte ne prend que la taille de la dernière :
  // sa place est laissée aux « fenêtres en cascade » (avant, toutes les nouvelles fiches s'empilaient au même endroit).
  const m = game.settings.get(MOD, "fenetres") ?? {}, propre = m[k.cle], p = propre ?? m[`${k.type}.*`];
  const W = window.innerWidth, H = window.innerHeight;
  if (p) try {
    const width = Math.min(p.width, W), height = Math.min(p.height, H);
    if (!propre) app.setPosition({ width, height });
    else {
      let left = Math.max(0, Math.min(p.left, W - Math.min(width, 200))), top = Math.max(0, Math.min(p.top, H - 60));
      // place déjà prise par une autre fenêtre ouverte : on décale en escalier
      const autres = [...foundry.applications.instances.values()].filter(a => a !== app && a.hasFrame && a.rendered && !a.minimized).map(a => a.position);
      for (let i = 0; i < 20 && autres.some(q => Math.abs((q.left ?? -999) - left) < 12); i++) {
        left = Math.min(left + 30, Math.max(0, W - 200)); top = Math.min(top + 30, Math.max(0, H - 60));
      }
      app.setPosition({ left, top, width, height });
    }
  } catch (e) {}
  // on mémorise à chaque déplacement ou redimensionnement (pas quand la fenêtre est réduite)
  if (!app._teMemo) { app._teMemo = true; const fn = foundry.utils.debounce(() => memoriserFenetre(app), 400);
    const ro = new ResizeObserver(fn); ro.observe(app.element); app._teRO = ro;
    app.element.addEventListener("pointerup", fn); }
});
Hooks.on("closeApplicationV2", (app) => { memoriserFenetre(app); try { app._teRO?.disconnect(); app._teMemo = false; } catch (e) {} });

/* ===== 60. Écran plus immersif : plein écran, outils de gauche masqués aux joueurs, barre de macros plus petite ===== */
Hooks.once("init", () => {
  game.settings.register(MOD, "outilsJoueurs", {
    name: "Masquer aux joueurs la colonne d'outils de gauche",
    hint: "Les joueurs n'en ont pas besoin pour jouer (déplacer, cibler, ouvrir la fiche marchent sans). Le MJ la garde.",
    scope: "world", config: true, type: Boolean, default: true, onChange: appliquerImmersion
  });
  game.settings.register(MOD, "scenesJoueurs", {
    name: "Masquer aux joueurs la barre des scènes (en haut à gauche)",
    hint: "Les joueurs voient la scène que le MJ active ; la liste des scènes leur est inutile et chevauche leurs boutons.",
    scope: "world", config: true, type: Boolean, default: true, onChange: appliquerImmersion
  });
  game.settings.register(MOD, "tailleMacros", {
    name: "Taille de la barre de macros (%)", hint: "Réglage propre à chaque joueur.",
    scope: "client", config: true, type: Number, default: 100, range: { min: 60, max: 100, step: 5 }, onChange: appliquerImmersion
  });
});
function appliquerImmersion() {
  try {
    document.body.classList.toggle("te-sans-outils", !game.user.isGM && game.settings.get(MOD, "outilsJoueurs"));
    document.body.classList.toggle("te-sans-scenes", !game.user.isGM && game.settings.get(MOD, "scenesJoueurs"));
    document.body.style.setProperty("--te-macros", String((Number(game.settings.get(MOD, "tailleMacros")) || 100) / 100));
  } catch (e) {}
}
Hooks.once("ready", appliquerImmersion);
function basculerPleinEcran() {
  const d = document;
  if (d.fullscreenElement) return d.exitFullscreen?.();
  d.documentElement.requestFullscreen?.().catch(() => ui.notifications.info("Plein écran refusé par le navigateur : appuie sur F11."));
}
function boutonPleinEcran() {
  const barre = document.getElementById("te-boutons-joueur");
  if (!barre || barre.querySelector(".te-plein-btn")) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "te-bouton-rond te-plein-btn";
  b.dataset.tooltip = "Plein écran (ou F11)";
  b.innerHTML = '<i class="fa-solid fa-expand"></i>';
  b.addEventListener("click", basculerPleinEcran);
  barre.append(b);
}
for (const h of ["renderPlayers", "renderPlayerList"]) Hooks.on(h, () => setTimeout(boutonPleinEcran, 60));

/* ===== 61. La carte remplit toujours l'écran : le cadre ne bouge plus, le zoom agrandit seulement l'intérieur ===== */
Hooks.once("init", () => game.settings.register(MOD, "carteCadre", {
  name: "La carte remplit toujours l'écran",
  hint: "On ne voit jamais le bord de la carte ni le fond autour : l'écran sert de cadre, la molette zoome à l'intérieur et le clic droit glissé déplace la vue. La taille du cadre = la taille de la fenêtre Foundry (ou plein écran). Réglage propre à chaque joueur.",
  scope: "client", config: true, type: Boolean, default: true, onChange: () => cadrerCarte()
}));
let _teCadrage = false;
function cadrerCarte(view = null) {
  try {
    if (_teCadrage || !canvas?.ready || !game.settings.get(MOD, "carteCadre")) return;
    if (document.body.classList.contains("tsb-masquee")) return;           // carte masquée : rien à cadrer
    const r = canvas.dimensions?.sceneRect; if (!r?.width) return;
    const W = window.innerWidth, H = window.innerHeight;
    // zone visible : l'écran entier, ou le cadre de « Carte en fenêtre » (module torg-scene-bulle)
    const R = globalThis.TorgCarteFenetre?.rect?.() ?? { x: 0, y: 0, w: W, h: H };
    const v = view ?? { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y, scale: canvas.stage.scale.x };
    const smin = Math.max(R.w / r.width, R.h / r.height);
    const s = Math.max(v.scale, smin);
    // le point de l'écran (px) montre le point du monde pivot + (px - W/2)/s
    const borne = (pv, debut, taille, rx, rw, ecran) => {
      const lo = debut - (rx - ecran / 2) / s, hi = debut + taille - (rx + rw - ecran / 2) / s;
      return lo > hi ? debut + taille / 2 - ((rx + rw / 2) - ecran / 2) / s : Math.min(Math.max(pv, lo), hi);
    };
    const x = borne(v.x, r.x, r.width, R.x, R.w, W);
    const y = borne(v.y, r.y, r.height, R.y, R.h, H);
    if (Math.abs(s - v.scale) < 1e-3 && Math.abs(x - v.x) < 0.5 && Math.abs(y - v.y) < 0.5) return;
    _teCadrage = true;
    try { canvas.pan({ x, y, scale: s }); } finally { _teCadrage = false; }
  } catch (e) { console.warn("Torg-MJ | cadrage de la carte", e); }
}
Hooks.on("canvasPan", (c, view) => cadrerCarte(view));
Hooks.on("torgCadreCarte", () => setTimeout(() => cadrerCarte(), 0));
Hooks.on("canvasReady", () => setTimeout(() => cadrerCarte(), 50));
window.addEventListener("resize", foundry.utils.debounce(() => cadrerCarte(), 150));
document.addEventListener("fullscreenchange", () => setTimeout(() => cadrerCarte(), 200));

/* ===== 62. MJ : envoyer un pion sur une autre scène (et y emmener son joueur) ===== */
async function envoyerVersScene(td) {
  const D = foundry.applications.api.DialogV2;
  const scenes = game.scenes.filter(s => s.id !== td.parent?.id).sort((a, b) => a.name.localeCompare(b.name));
  if (!scenes.length) return ui.notifications.warn("Il n'y a pas d'autre scène.");
  const joueurs = td.actor ? game.users.filter(u => !u.isGM && td.actor.testUserPermission(u, "OWNER")) : [];
  const choix = await D.prompt({
    window: { title: `Envoyer ${td.name} sur une autre scène`, icon: "fa-solid fa-person-walking-arrow-right" },
    content: `<div class="form-group"><label>Scène</label><select name="scene">${scenes.map(s => `<option value="${s.id}">${foundry.utils.escapeHTML?.(s.name) ?? s.name}</option>`).join("")}</select></div>`
      + (joueurs.length ? `<div class="form-group"><label><input type="checkbox" name="emmener" checked> Emmener aussi ${joueurs.map(u => u.name).join(", ")} sur cette scène (sa vue change, sans voir les autres scènes)</label></div>` : "")
      + `<p class="hint">Le pion disparaît d'ici et réapparaît au centre de la scène choisie, avec ses états et ses blessures. Tu le replaces ensuite où tu veux.</p>`,
    ok: { label: "Envoyer", icon: "fa-solid fa-check", callback: (ev, btn) => ({ scene: btn.form.elements.scene.value, emmener: !!btn.form.elements.emmener?.checked }) },
    rejectClose: false
  });
  if (!choix?.scene) return;
  const sc = game.scenes.get(choix.scene); if (!sc) return;
  try {
    const g = sc.grid.size, r = sc.dimensions?.sceneRect ?? { x: 0, y: 0, width: sc.width, height: sc.height };
    const data = td.toObject(); delete data._id;
    const w = (data.width ?? 1) * g, h = (data.height ?? 1) * g;
    data.x = Math.round((r.x + r.width / 2 - w / 2) / g) * g;
    data.y = Math.round((r.y + r.height / 2 - h / 2) / g) * g;
    const [neuf] = await sc.createEmbeddedDocuments("Token", [data]);
    if (!neuf) throw new Error("création refusée");
    await td.delete();
    if (choix.emmener && joueurs.some(u => u.active)) {
      if (typeof sc.pullUsers === "function") sc.pullUsers(joueurs);
      else for (const u of joueurs.filter(u => u.active)) game.socket.emit("pullToScene", sc.id, u.id);
    }
    ui.notifications.info(`${td.name} est sur « ${sc.name} »${choix.emmener && joueurs.some(u => u.active) ? ", son joueur aussi" : ""}.`);
  } catch (e) { console.warn("Torg-MJ | envoi vers une scène", e); ui.notifications.error("Impossible d'envoyer ce pion : voir la console (F12)."); }
}
Hooks.on("renderTokenHUD", (hud, html) => {
  if (!game.user.isGM) return;
  const el = html instanceof HTMLElement ? html : html?.[0]; const td = hud.object?.document;
  const col = el?.querySelector(".col.left"); if (!col || !td || col.querySelector(".te-envoyer")) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "control-icon te-envoyer";
  b.dataset.tooltip = "Envoyer sur une autre scène";
  b.innerHTML = '<i class="fa-solid fa-person-walking-arrow-right"></i>';
  b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); hud.close?.(); envoyerVersScene(td); });
  col.append(b);
});

/* ===== 63. Table des bonus (Règles joueurs p.109) : dans chaque jet, et en petit tableau à garder à l'écran ===== */
const TABLE_BONUS = [[1, 1, "Échec"], [2, 2, -8], [3, 4, -6], [5, 6, -4], [7, 8, -2], [9, 10, -1], [11, 12, 0], [13, 14, 1], [15, 15, 2], [16, 16, 3],
  [17, 17, 4], [18, 18, 5], [19, 19, 6], [20, 20, 7], [21, 25, 8], [26, 30, 9], [31, 35, 10], [36, 40, 11], [41, 45, 12], [46, 50, 13]];
function bonusDe(jet) {
  if (!Number.isFinite(jet) || jet < 1) return null;
  if (jet > 50) return 13 + Math.ceil((jet - 50) / 5);
  return TABLE_BONUS.find(([a, b]) => jet >= a && jet <= b)?.[2] ?? null;
}
const signe = (b) => typeof b === "number" ? (b > 0 ? `+${b}` : `${b}`) : b;
let dernierJet = null;
Hooks.on("renderChatMessageHTML", (msg, html) => {
  try {
    const s = msg.system; if (!s?.testType || !Number.isFinite(Number(s.rollTotal))) return;
    const el = html instanceof HTMLElement ? html : html?.[0]; if (!el) return;
    // le système Torg redessine sa carte après coup : on (re)pose la ligne quand le contenu change
    const poser = () => { if (!el.querySelector(".te-bonus-ligne")) ajouterLigneBonus(el, s); };
    poser(); for (const t of [150, 500, 1200]) setTimeout(poser, t);
    const obs = new MutationObserver(poser); obs.observe(el, { childList: true, subtree: true }); setTimeout(() => obs.disconnect(), 4000);
  } catch (e) { console.warn("Torg-MJ | ligne de bonus", e); }
});
function ajouterLigneBonus(el, s) {
  try {
    const jet = Number(s.rollTotal), b = Number.isFinite(Number(s.bonus)) ? Number(s.bonus) : bonusDe(jet);
    const comp = Number(s.skillValue);
    const d = document.createElement("div");
    d.className = "te-bonus-ligne";
    d.dataset.tooltip = "Le dé ne s'ajoute pas tel quel : on lit le bonus dans la table (Règles p.109), puis Action = compétence + bonus + modificateurs.";
    d.innerHTML = `🎲 Dé <b>${jet}</b> → bonus <b>${signe(jet === 1 ? "Échec" : b)}</b>${Number.isFinite(comp) && jet !== 1 ? ` · compétence ${comp} ${signe(b)}${Number.isFinite(Number(s.modifiers)) && Number(s.modifiers) ? ` ${signe(Number(s.modifiers))} (mod.)` : ""}` : ""}`;
    (el.querySelector(".message-content") ?? el).append(d);
    ajouterChances(el, s, b, jet);
  } catch (e) { console.warn("Torg-MJ | ligne de bonus", e); }
}
/* Chances de réussite, affichées APRÈS le jet (façon jeu de cartes Pathfinder) : probabilité qu'avait l'action
   de réussir avec la même compétence et les mêmes modificateurs. Seulement si la défense est connue :
   - le MJ voit toujours le pourcentage exact ;
   - un joueur le voit si la valeur est connue (carte de menace révélée ou valeur découverte), une fourchette
     de pourcentages si seule une fourchette est connue (elle s'affine avec la carte), « ? » sinon.
   Dé de Torg : d20, relance et cumul sur 10 et 20, 1 au premier dé = échec (Règles p.108-109). */
let LOI_DE = null;
function loiDe() {
  if (LOI_DE) return LOI_DE;
  const loi = new Map();
  const ajoute = (total, p, profondeur) => {
    for (let f = 1; f <= 20; f++) {
      const q = p / 20, t = total + f;
      if ((f === 10 || f === 20) && profondeur < 6) ajoute(t, q, profondeur + 1);
      else loi.set(t, (loi.get(t) ?? 0) + q);
    }
  };
  for (let f = 2; f <= 20; f++) {             // premier dé : le 1 est un échec, il ne compte pas
    if (f === 10 || f === 20) ajoute(f, 1 / 20, 1); else loi.set(f, (loi.get(f) ?? 0) + 1 / 20);
  }
  return (LOI_DE = loi);
}
function chancesTorg(besoin) {
  let p = 0;
  for (const [t, q] of loiDe()) { const b = bonusDe(t); if (typeof b === "number" && b >= besoin) p += q; }
  return Math.max(0, Math.min(1, p));
}
const pct = (p) => p >= 0.995 ? "≈ 100 %" : p <= 0.005 ? "≈ 0 %" : `${Math.round(p * 100)} %`;
function ajouterChances(el, s, bonus, jet) {
  if (el.querySelector(".te-chances") || typeof bonus !== "number") return;
  const cibles = s.targets?.length ? s.targets : [{ actionTotalContent: s.actionTotalContent, targetName: null }];
  const lignes = [];
  for (const t of cibles) {
    const m = String(t.actionTotalContent ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/); if (!m) continue;
    const total = Number(m[1]), dn = Number(m[2]), base = total - bonus;
    let texte = null;
    const menace = t.type === "threat" && !game.user.isGM;
    if (!menace) texte = pct(chancesTorg(dn - base));
    else {
      const a = acteurDeBase(t.actorUuid), cle = cleDefense(s.DNDescriptor);
      const vraie = Number(a?.system?.defenses?.[cle]?.value ?? a?.system?.defenses?.[cle]);
      if (a?.getFlag(MOD, "revele")) texte = pct(chancesTorg(dn - base));
      else if (cle && Number.isFinite(vraie)) {
        const k = (a.getFlag(MOD, "connu") ?? {})[cle] ?? {}, extra = dn - vraie;
        if (k.min != null && k.max != null) texte = k.min >= k.max ? pct(chancesTorg(k.max + extra - base))
          : `${pct(chancesTorg(k.max + extra - base))} à ${pct(chancesTorg(k.min + extra - base))}`;
        else if (k.max != null) texte = `au moins ${pct(chancesTorg(k.max + extra - base))}`;
        else if (k.min != null) texte = `au plus ${pct(chancesTorg(k.min + extra - base))}`;
      }
    }
    lignes.push([t.targetName, texte ?? "?"]);
  }
  if (!lignes.length) return;
  const memes = lignes.every(([n, x]) => n === lignes[0][0] && x === lignes[0][1]);
  const html = memes ? `<b>${lignes[0][1]}</b>${lignes.length > 1 ? ` (${lignes.length} cibles)` : ""}`
    : lignes.map(([n, x]) => `${n && lignes.length > 1 ? `${n} : ` : ""}<b>${x}</b>`).join(" · ");
  const d = document.createElement("div");
  d.className = "te-chances";
  d.dataset.tooltip = "Chances qu'avait cette action de réussir (même compétence, mêmes modificateurs), d'après la Table des bonus. Connues seulement si la défense visée l'est.";
  d.innerHTML = `🎯 Chances de réussite : ${html}`;
  (el.querySelector(".message-content") ?? el).append(d);
}
// Les joueurs apprennent quelque chose juste après le jet : on recalcule les chances des derniers messages
Hooks.on("updateActor", (a, ch) => {
  if (!foundry.utils.hasProperty(ch, `flags.${MOD}`)) return;
  setTimeout(() => {
    for (const msg of game.messages.contents.slice(-15)) {
      const s = msg.system; if (!s?.testType || !s.targets?.some(t => t.type === "threat")) continue;
      const el = document.querySelector(`#chat-log [data-message-id="${msg.id}"], .chat-log [data-message-id="${msg.id}"]`); if (!el) continue;
      const jet = Number(s.rollTotal), b = Number.isFinite(Number(s.bonus)) ? Number(s.bonus) : bonusDe(jet);
      el.querySelector(".te-chances")?.remove(); ajouterChances(el, s, b, jet);
    }
  }, 100);
});
Hooks.on("createChatMessage", (msg) => {
  const s = msg.system; if (!s?.testType || msg.author?.id !== game.user.id) return;
  dernierJet = Number(s.rollTotal); majTableBonus();
});
function majTableBonus() {
  const p = document.getElementById("te-table-bonus"); if (!p) return;
  p.querySelectorAll("td[data-a]").forEach(td => td.classList.toggle("te-actif", dernierJet != null && dernierJet >= Number(td.dataset.a) && dernierJet <= Number(td.dataset.b)));
  const j = p.querySelector(".te-tb-jet"); if (j) j.textContent = dernierJet ? `Ton dernier dé : ${dernierJet} → bonus ${signe(dernierJet === 1 ? "Échec" : bonusDe(dernierJet))}` : "";
}
function basculerTableBonus() {
  let p = document.getElementById("te-table-bonus");
  if (p) { p.remove(); try { localStorage.setItem(`${MOD}.tableBonus`, "0"); } catch (e) {} return; }
  p = document.createElement("div"); p.id = "te-table-bonus";
  const cel = (a, b) => a === b ? `${a}` : `${a}-${b}`;
  p.innerHTML = `<div class="te-tb-titre"><i class="fa-solid fa-dice-d20"></i> Table des bonus <small>(Règles p.109)</small><a class="te-tb-x" data-tooltip="Fermer"><i class="fa-solid fa-xmark"></i></a></div>
    <table><tr><th>Dé</th>${TABLE_BONUS.map(([a, b]) => `<td data-a="${a}" data-b="${b}">${cel(a, b)}</td>`).join("")}<td>+5</td></tr>
    <tr><th>Bonus</th>${TABLE_BONUS.map(([a, b, v]) => `<td data-a="${a}" data-b="${b}">${signe(v)}</td>`).join("")}<td>+1</td></tr></table>
    <div class="te-tb-pied">Un 10 ou un 20 : on relance et on ajoute. Un 1 : échec. Action = compétence + bonus. <span class="te-tb-jet"></span></div>`;
  document.body.append(p);
  try { const pos = JSON.parse(localStorage.getItem(`${MOD}.tableBonusPos`) ?? "null"); if (pos) Object.assign(p.style, { left: `${pos.x}px`, top: `${pos.y}px`, bottom: "auto", transform: "none" }); localStorage.setItem(`${MOD}.tableBonus`, "1"); } catch (e) {}
  p.querySelector(".te-tb-x").addEventListener("click", basculerTableBonus);
  const t = p.querySelector(".te-tb-titre");
  t.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || ev.target.closest(".te-tb-x")) return;
    const r = p.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top; t.setPointerCapture(ev.pointerId);
    const bouger = (e) => Object.assign(p.style, { left: `${Math.max(0, e.clientX - dx)}px`, top: `${Math.max(0, e.clientY - dy)}px`, bottom: "auto", transform: "none" });
    const lacher = () => { t.removeEventListener("pointermove", bouger); t.removeEventListener("pointerup", lacher); const r2 = p.getBoundingClientRect(); try { localStorage.setItem(`${MOD}.tableBonusPos`, JSON.stringify({ x: r2.left, y: r2.top })); } catch (e) {} };
    t.addEventListener("pointermove", bouger); t.addEventListener("pointerup", lacher);
  });
  majTableBonus();
}
globalThis.TorgTableBonus = { basculer: basculerTableBonus, bonusDe };
function boutonTableBonus() {
  const barre = document.getElementById("te-boutons-joueur");
  if (!barre || barre.querySelector(".te-tb-btn")) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "te-bouton-rond te-tb-btn";
  b.dataset.tooltip = "Table des bonus : ce que vaut ton dé (Maj+B)";
  b.innerHTML = '<i class="fa-solid fa-dice-d20"></i>';
  b.addEventListener("click", basculerTableBonus);
  barre.append(b);
}
for (const h of ["renderPlayers", "renderPlayerList"]) Hooks.on(h, () => setTimeout(boutonTableBonus, 70));
Hooks.once("init", () => game.keybindings.register(MOD, "tableBonus", { name: "Afficher / masquer la table des bonus", editable: [{ key: "KeyB", modifiers: ["Shift"] }], onDown: () => { basculerTableBonus(); return true; } }));
Hooks.once("ready", () => { try { if (localStorage.getItem(`${MOD}.tableBonus`) === "1") basculerTableBonus(); } catch (e) {} });

/* ===== 63 bis. Table des dommages (Règles p.116) : même fenêtre flottante que la table des bonus, avec un petit calcul =====
   Dommages − Résistance : −6 ou moins rien ; −5 à −1 : 1 Choc ; 0 à 4 : 2 Chocs ; puis tous les 5 points : 1 Blessure et 2 Chocs. */
const TABLE_DOMMAGES = [[-99, -6, "Aucun effet"], [-5, -1, "1 Choc"], [0, 4, "2 Chocs"], [5, 9, "1 Blessure<br>2 Chocs"], [10, 14, "2 Blessures<br>4 Chocs"], [15, 19, "3 Blessures<br>6 Chocs"], [20, 24, "4 Blessures<br>8 Chocs"]];
function effetDommages(d) {
  if (d <= -6) return "aucun effet"; if (d < 0) return "1 Choc"; if (d < 5) return "2 Chocs";
  const b = Math.floor(d / 5); return `${b} Blessure${b > 1 ? "s" : ""} et ${2 * b} Chocs`;
}
function basculerTableDommages() {
  let p = document.getElementById("te-table-dommages");
  if (p) { p.remove(); try { localStorage.setItem(`${MOD}.tableDommages`, "0"); } catch (e) {} return; }
  p = document.createElement("div"); p.id = "te-table-dommages"; p.className = "te-table-flottante";
  const cel = (a, b) => a === -99 ? `${b} ou moins` : `${a >= 0 ? a : "−" + Math.abs(a)} à ${b >= 0 ? b : "−" + Math.abs(b)}`;
  p.innerHTML = `<div class="te-tb-titre"><i class="fa-solid fa-burst"></i> Table des dommages <small>(Règles p.116)</small><a class="te-tb-x" data-tooltip="Fermer"><i class="fa-solid fa-xmark"></i></a></div>
    <table><tr><th>Dommages − Résistance</th>${TABLE_DOMMAGES.map(([a, b]) => `<td data-a="${a}" data-b="${b}">${cel(a, b)}</td>`).join("")}<td>+5</td></tr>
    <tr><th>Effet</th>${TABLE_DOMMAGES.map(([a, b, v]) => `<td data-a="${a}" data-b="${b}">${v}</td>`).join("")}<td>+1 Blessure<br>+2 Chocs</td></tr></table>
    <div class="te-tb-pied">Dommages <input type="number" class="te-td-dom" style="width:4em"> contre Résistance <input type="number" class="te-td-res" style="width:4em"> <span class="te-tb-jet"></span>
    <br>Véhicule : pas de Choc, chaque Choc va aux passagers. Objet : seules les Blessures comptent.</div>`;
  document.body.append(p);
  try { const pos = JSON.parse(localStorage.getItem(`${MOD}.tableDommagesPos`) ?? "null"); if (pos) Object.assign(p.style, { left: `${pos.x}px`, top: `${pos.y}px`, bottom: "auto", transform: "none" }); localStorage.setItem(`${MOD}.tableDommages`, "1"); } catch (e) {}
  p.querySelector(".te-tb-x").addEventListener("click", basculerTableDommages);
  const calc = () => {
    const d = p.querySelector(".te-td-dom").value, r = p.querySelector(".te-td-res").value, out = p.querySelector(".te-tb-jet");
    const ok = d !== "" && r !== "", diff = Number(d) - Number(r);
    p.querySelectorAll("td[data-a]").forEach(td => td.classList.toggle("te-actif", ok && diff >= Number(td.dataset.a) && diff <= Number(td.dataset.b)));
    out.textContent = ok ? `écart ${diff >= 0 ? "+" : "−"}${Math.abs(diff)} → ${effetDommages(diff)}` : "";
  };
  p.querySelectorAll("input").forEach(i => i.addEventListener("input", calc));
  const t = p.querySelector(".te-tb-titre");
  t.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || ev.target.closest(".te-tb-x")) return;
    const r = p.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top; t.setPointerCapture(ev.pointerId);
    const bouger = (e) => Object.assign(p.style, { left: `${Math.max(0, e.clientX - dx)}px`, top: `${Math.max(0, e.clientY - dy)}px`, bottom: "auto", transform: "none" });
    const lacher = () => { t.removeEventListener("pointermove", bouger); t.removeEventListener("pointerup", lacher); const r2 = p.getBoundingClientRect(); try { localStorage.setItem(`${MOD}.tableDommagesPos`, JSON.stringify({ x: r2.left, y: r2.top })); } catch (e) {} };
    t.addEventListener("pointermove", bouger); t.addEventListener("pointerup", lacher);
  });
}
globalThis.TorgTableDommages = { basculer: basculerTableDommages, effet: effetDommages };
Hooks.once("init", () => game.keybindings.register(MOD, "tableDommages", { name: "Afficher / masquer la table des dommages", editable: [{ key: "KeyD", modifiers: ["Shift"] }], onDown: () => { basculerTableDommages(); return true; } }));
Hooks.once("ready", () => { try { if (localStorage.getItem(`${MOD}.tableDommages`) === "1") basculerTableDommages(); } catch (e) {} });

/* ===== 64. Véhicules verrouillés / moteur éteint, portes verrouillées =====
   Par défaut : un véhicule est FERMÉ et ÉTEINT (sans clés) ; une porte nouvellement tracée est OUVERTE.
   Le MJ règle tout depuis le menu du pion (cadenas, clés, moteur). Un joueur qui monte dans un véhicule fermé
   est refusé et peut crocheter (Crochetage) ou forcer (Force) ; pour démarrer sans clés : Science ou Crochetage.
   Réussite = succès Standard ou mieux (le joueur choisit le ND dans la fenêtre de jet si le MJ le lui dit). */
const SERRURE_DEF = { verrouille: true, cles: false, demarre: false };
/* Monture animale (cheval, chameau, dinosaure…) : pas de serrure, pas de moteur, pas d'épave fumante.
   Réglable par le MJ dans le menu du pion ; sinon devinée : axiome Tech de l'acteur ≤ 7 (rien de mécanique) ou nom d'animal. */
const RX_MONTURE = /cheval|jument|poney|mule|âne|chameau|dromadaire|éléphant|elephant|mammouth|griffon|pégase|dragon|wyverne|lézard|saure|dino|raptor|tricératops|ankylo|monture|horse|camel|mount/i;
function estMonture(vd) {
  const f = vd?.getFlag?.(MOD, "monture");
  if (typeof f === "boolean") return f;
  const a = vd?.actor; if (a?.type !== "vehicle") return false;
  const tech = Number(a.system?.axioms?.tech);
  return (Number.isFinite(tech) && tech > 0 && tech <= 7) || RX_MONTURE.test(a.name ?? "") || RX_MONTURE.test(vd.name ?? "");
}
/* Deux-roues et engins sans portières : jamais verrouillés (on monte dessus), mais il faut les clés ou les démarrer.
   Engins sans moteur (vélo, charrette, barque…) : ni serrure ni démarrage. */
const RX_OUVERT = /moto|scooter|mobylette|cyclomoteur|side-?car|quad|jet-?ski|motoneige|hoverboard|bike/i;
const RX_SANS_MOTEUR = /vélo|velo|bicyclette|charrette|calèche|carriole|chariot|diligence|barque|canoë|canoe|kayak|radeau|pirogue|traîneau|bicycle|cart|wagon/i;
const nomsVeh = (vd) => `${vd?.actor?.name ?? ""} ${vd?.name ?? ""}`;
const serrureDe = (vd) => {
  if (estMonture(vd) || RX_SANS_MOTEUR.test(nomsVeh(vd))) return { verrouille: false, cles: true, demarre: true };
  const s = { ...SERRURE_DEF, ...(vd?.getFlag?.(MOD, "serrure") ?? {}) };
  if (RX_OUVERT.test(nomsVeh(vd))) s.verrouille = false;
  return s;
};
const estVehicule = (vd) => vd?.actor?.type === "vehicle";
const occupe = (vd) => { try { return (RIDE_API()?.RiderTokenIDs?.(vd) ?? []).length > 0; } catch (e) { return false; } };
async function majSerrure(vd, maj, texte) {
  await vd.setFlag(MOD, "serrure", { ...serrureDe(vd), ...maj });
  if (texte) ChatMessage.create({ content: `<p>${texte}</p>`, speaker: { alias: vd.name } });
}
/* attendre le résultat du jet lancé par ce joueur pour cet acteur (succès = Standard ou mieux) */
function attendreResultat(actor, filtre, delai = 180000) {
  return new Promise(res => {
    let fini = false;
    const id = Hooks.on("createChatMessage", (msg) => {
      const s = msg.system; if (!s?.testType || msg.author?.id !== game.user.id) return;
      const aid = (s.actor ?? "").split(".").pop(); if (aid && aid !== actor.id && msg.speaker?.actor !== actor.id) return;
      if (filtre && !filtre(s)) return;
      fini = true; Hooks.off("createChatMessage", id); res(Number(s.result) >= 3);
    });
    setTimeout(() => { if (!fini) { Hooks.off("createChatMessage", id); res(null); } }, delai);
  });
}
async function tenterJet(actor, mode) {
  const att = attendreResultat(actor, (s) => mode === "force" ? s.testType === "attribute" : s.skillName === mode);
  if (mode === "force") await actor.rollAttribute("strength"); else await actor.rollSkill(mode);
  return att;
}
function demanderAuMJSerrure(type, data) {
  if (game.user.isGM) return traiterSerrure({ type, ...data, userId: game.user.id });
  game.socket.emit(CANAL, { type, ...data, userId: game.user.id });
}
async function traiterSerrure(msg) {
  const vd = msg.vehicule ? await fromUuid(msg.vehicule) : null, user = game.users.get(msg.userId);
  if (msg.type === "serrureOuvrir" && vd) await majSerrure(vd, { verrouille: false }, `🔓 <b>${user?.name}</b> a ${msg.mode === "force" ? "forcé" : "crocheté"} la portière de <b>${vd.name}</b>.`);
  if (msg.type === "serrureDemarrer" && vd) await majSerrure(vd, { demarre: true }, msg.sansCles ? `⚡ <b>${user?.name}</b> fait démarrer <b>${vd.name}</b> sans les clés.` : `🔑 <b>${vd.name}</b> démarre.`);
  if (msg.type === "serrureTentative" && vd) {
    const D = foundry.applications.api.DialogV2, nomJet = { lockpicking: "Crochetage", force: "Force", science: "Science" }[msg.mode] ?? msg.mode;
    const ouvrir = msg.quoi === "ouvrir";
    const oui = await D.confirm({ window: { title: ouvrir ? "Ouvrir le véhicule ?" : "Démarrer le véhicule ?", icon: ouvrir ? "fa-solid fa-lock-open" : "fa-solid fa-power-off" },
      content: `<p><b>${user?.name}</b> a fait un jet de <b>${nomJet}</b> pour ${ouvrir ? "ouvrir" : "démarrer"} <b>${vd.name}</b> : <b>${msg.reussi ? "réussi" : "raté"}</b> (voir le chat).</p><p>${ouvrir ? "Ouvrir le véhicule ?" : "Le moteur démarre ?"}</p>`,
      yes: { label: ouvrir ? "Ouvrir" : "Démarrer", icon: "fa-solid fa-check", default: !!msg.reussi }, no: { label: ouvrir ? "Laisser fermé" : "Il cale", default: !msg.reussi }, rejectClose: false });
    if (oui) await majSerrure(vd, ouvrir ? { verrouille: false } : { demarre: true },
      ouvrir ? `🔓 <b>${vd.name}</b> est ouvert.` : `⚡ <b>${vd.name}</b> démarre${msg.mode === "science" || msg.mode === "lockpicking" ? " sans les clés" : ""}.`);
    else ChatMessage.create({ content: `<p>${ouvrir ? `🔒 <b>${vd.name}</b> résiste.` : `⚡ <b>${vd.name}</b> tousse et cale.`}</p>` });
    return;
  }
  if (msg.type === "porteTentative") {
    const w = await fromUuid(msg.porte); if (!w) return;
    const oui = await foundry.applications.api.DialogV2.confirm({ window: { title: "Ouvrir la porte ?", icon: "fa-solid fa-door-open" },
      content: `<p><b>${user?.name}</b> a tenté de ${msg.mode === "force" ? "forcer" : "crocheter"} une porte : <b>${msg.reussi ? "réussi" : "raté"}</b> (voir le chat).</p><p>Déverrouiller la porte ?</p>`,
      yes: { label: "Déverrouiller", default: !!msg.reussi }, no: { label: "Elle tient", default: !msg.reussi }, rejectClose: false });
    if (oui) { await w.update({ ds: CONST.WALL_DOOR_STATES.CLOSED }); ChatMessage.create({ content: `<p>🔓 La porte cède.</p>` }); }
    else ChatMessage.create({ content: `<p>🔒 La porte tient bon.</p>` });
    return;
  }
  if (msg.type === "porteOuvrir") { const w = await fromUuid(msg.porte); if (w) { await w.update({ ds: CONST.WALL_DOOR_STATES.CLOSED }); ChatMessage.create({ content: `<p>🔓 <b>${user?.name}</b> a ${msg.mode === "force" ? "forcé" : "crocheté"} une porte : elle est déverrouillée.</p>` }); } }
}
Hooks.once("ready", () => game.socket.on(CANAL, (msg) => { if (["serrureOuvrir", "serrureDemarrer", "serrureTentative", "porteOuvrir", "porteTentative"].includes(msg?.type) && estResponsable()) traiterSerrure(msg); if (msg?.type === "serrureRefus" && msg.userId === game.user.id) proposerOuverture(msg); }));

/* --- Monter : refusé si le véhicule est fermé (le MJ surveille les montées), panneau au joueur --- */
const _teOccupantsVus = new Map();   // véhicule → passagers déjà vus (côté MJ)
const _teDernierDeplaceur = new Map(); // pion → utilisateur qui l'a déplacé en dernier
Hooks.on("updateToken", (td, ch, opts, userId) => { if ("x" in ch || "y" in ch) _teDernierDeplaceur.set(td.id, userId); });
Hooks.on("updateToken", async (td, ch) => {
  try {
    if (!estResponsable() || !estVehicule(td) || !ch.flags?.Rideable) return;
    const F = RIDE_API(); if (!F) return;
    const maintenant = new Set((F.RiderTokenIDs?.(td) ?? []).map(x => x?.id ?? x));
    const avant = _teOccupantsVus.get(td.uuid) ?? new Set();
    _teOccupantsVus.set(td.uuid, maintenant);
    if (!serrureDe(td).verrouille) return;
    for (const id of maintenant) {
      if (avant.has(id)) continue;                                   // déjà à bord avant : on ne l'éjecte pas
      const rider = td.parent.tokens.get(id); if (!rider) continue;
      const joueurs = joueursDuPion(rider); if (!joueurs.length) continue;   // PNJ du MJ : libre
      await game.Rideable?.UnMount?.([rider]);
      const auteur = game.users.get(_teDernierDeplaceur.get(rider.id));
      const m = { vehicule: td.uuid, rider: rider.uuid, nom: td.name };
      if (auteur?.isGM) { if (auteur.id === game.user.id) proposerOuverture(m); else game.socket.emit(CANAL, { type: "serrureRefus", userId: auteur.id, ...m }); }
      else for (const u of joueurs) game.socket.emit(CANAL, { type: "serrureRefus", userId: u.id, ...m });
    }
  } catch (e) { console.warn("Torg-MJ | serrure", e); }
});
Hooks.on("canvasReady", () => { _teOccupantsVus.clear(); const F = RIDE_API(); if (!F) return; for (const t of canvas.tokens.placeables) if (estVehicule(t.document)) _teOccupantsVus.set(t.document.uuid, new Set((F.RiderTokenIDs?.(t.document) ?? []).map(x => x?.id ?? x))); });
const _teOuvertures = new Set();
async function proposerOuverture(msg) {
  if (_teOuvertures.has(msg.vehicule)) return;
  _teOuvertures.add(msg.vehicule); setTimeout(() => _teOuvertures.delete(msg.vehicule), 4000);
  const D = foundry.applications.api.DialogV2;
  const rider = await fromUuid(msg.rider), actor = rider?.actor ?? game.user.character; if (!actor) return;
  const choix = await D.wait({ window: { title: `${msg.nom} : verrouillé`, icon: "fa-solid fa-lock" },
    content: `<p>🔒 <b>Le véhicule est verrouillé.</b></p><p>Pour entrer, tu dois effectuer un jet de <b>Crochetage</b>, ou <b>forcer la portière</b> (Force). Le MJ décide du résultat.</p>`,
    buttons: [{ action: "lockpicking", label: "Jet de Crochetage", icon: "fa-solid fa-key" }, { action: "force", label: "Forcer (Force)", icon: "fa-solid fa-hand-fist" },
      ...(game.user.isGM ? [{ action: "mj", label: "Ouvrir sans jet (MJ)", icon: "fa-solid fa-lock-open" }] : []),
      { action: "dessous", label: "Se glisser dessous", icon: "fa-solid fa-person-arrow-down-to-line" }, { action: "non", label: "Renoncer", default: true }],
    rejectClose: false }).catch(() => null);
  if (!choix || choix === "non") return;
  const vd = await fromUuid(msg.vehicule);
  if (choix === "dessous") return demanderCacher(rider, vd);
  if (choix === "mj") { await majSerrure(vd, { verrouille: false }, `🔓 <b>${vd.name}</b> est ouvert.`); return remonter(rider, vd); }
  const ok = await tenterJet(actor, choix);
  if (ok === null) return;
  if (game.user.isGM) {   // le MJ joue pour le personnage : le jet décide
    if (ok) { await majSerrure(vd, { verrouille: false }, `🔓 <b>${vd.name}</b> est ouvert.`); return remonter(rider, vd); }
    return ChatMessage.create({ content: `<p>🔒 <b>${vd.name}</b> résiste.</p>` });
  }
  demanderAuMJSerrure("serrureTentative", { vehicule: msg.vehicule, mode: choix, reussi: ok, quoi: "ouvrir" });
  ui.notifications.info("Jet envoyé : le MJ décide si le véhicule s'ouvre.");
}

async function remonter(rider, vd) { try { if (rider && vd) await game.Rideable?.Mount?.([rider], vd); } catch (e) { console.warn("Torg-MJ | remonter", e); } }

/* --- Démarrer : un véhicule éteint ne bouge pas (joueurs comme MJ) ; le MJ a en plus « Démarrer sans jet » --- */
Hooks.on("preMoveToken", (td, movement, operation) => {
  try {
    if (td._teRotation || operation?.teOrient || libreSur(td) || sansContrainte(td, movement)) return;
    if (!canvas.ready || td._teLibre || td._tePercuEnCours || game.user.isGM) return;   // le MJ déplace librement
    let vd = estVehicule(td) ? td : null;
    if (!vd && td.object) { const v = porteurDe(td.object); if (estVehicule(v?.document)) vd = v.document; }
    if (!vd || serrureDe(vd).demarre) return;
    proposerDemarrage(vd, td.actor ?? game.user.character);
    return false;
  } catch (e) { console.warn("Torg-MJ | démarrage", e); }
});
let _teDemarrageOuvert = false;
async function proposerDemarrage(vd, actor) {
  if (_teDemarrageOuvert) return; _teDemarrageOuvert = true;
  try {
    const D = foundry.applications.api.DialogV2, s = serrureDe(vd);
    const choix = await D.wait({ window: { title: `${vd.name} : moteur éteint`, icon: "fa-solid fa-power-off" },
      content: s.cles ? `<p>⚡ <b>Le moteur est éteint.</b> Les clés sont là : tu peux démarrer.</p>`
        : `<p>⚡ <b>Le moteur est éteint et tu n'as pas les clés.</b></p><p>Tu ne peux pas le démarrer facilement : fais un jet de <b>Science</b> ou de <b>Crochetage</b> pour trafiquer le contact. Le MJ décide du résultat.</p>`,
      buttons: [...(s.cles ? [{ action: "cles", label: "Démarrer", icon: "fa-solid fa-key", default: true }]
        : [{ action: "science", label: "Jet de Science", icon: "fa-solid fa-microchip" }, { action: "lockpicking", label: "Jet de Crochetage", icon: "fa-solid fa-screwdriver" }]),
        ...(game.user.isGM && !s.cles ? [{ action: "mj", label: "Démarrer sans jet (MJ)", icon: "fa-solid fa-power-off" }] : []),
        { action: "non", label: s.cles ? "Pas maintenant" : "Renoncer", default: !s.cles }],
      rejectClose: false }).catch(() => null);
    if (!choix || choix === "non") return;
    if (choix === "cles" || choix === "mj") return demanderAuMJSerrure("serrureDemarrer", { vehicule: vd.uuid, sansCles: choix === "mj" });
    const pilote = actor?.type === "vehicle" ? (RIDE_API()?.RiderTokens?.(vd)?.[0]?.actor ?? game.user.character) : actor;
    if (!pilote) return ui.notifications.warn("Personne au volant pour faire le jet.");
    const ok = await tenterJet(pilote, choix);
    if (ok === null) return;
    if (game.user.isGM) {
      if (ok) return majSerrure(vd, { demarre: true }, `⚡ <b>${vd.name}</b> démarre sans les clés.`);
      return ChatMessage.create({ content: `<p>⚡ <b>${vd.name}</b> tousse et cale.</p>` });
    }
    demanderAuMJSerrure("serrureTentative", { vehicule: vd.uuid, mode: choix, reussi: ok, quoi: "demarrer" });
    ui.notifications.info("Jet envoyé : le MJ décide si le moteur démarre.");
  } finally { _teDemarrageOuvert = false; }
}

/* --- MJ : réglages du véhicule dans le menu du pion --- */
Hooks.on("renderTokenHUD", (hud, html) => {
  const td = hud.object?.document; if (!game.user.isGM || !estVehicule(td)) return;
  const el = html instanceof HTMLElement ? html : html?.[0]; const mil = el?.querySelector(".col.middle"); if (!mil) return;
  mil.querySelectorAll(".te-hud-bas").forEach(x => x.remove());
  const col = document.createElement("div"); col.className = "te-hud-ligne te-hud-bas"; mil.append(col);
  const s = serrureDe(td), mont = estMonture(td);
  const bm = document.createElement("button"); bm.type = "button"; bm.className = `control-icon te-serrure${mont ? " active" : ""}`;
  bm.dataset.tooltip = (mont ? "Monture animale : ni serrure ni moteur (clic : c'est un véhicule)" : "Véhicule (clic : c'est une monture animale)") + "<br><small>clic droit : réglage automatique</small>";
  bm.innerHTML = `<i class="fa-solid ${mont ? "fa-horse" : "fa-car"}"></i>`;
  // valeur relue au moment du clic (le menu n'est pas toujours redessiné entre deux clics) ; clic droit : retour au réglage automatique
  bm.addEventListener("click", async (ev) => { ev.preventDefault(); ev.stopPropagation(); await td.setFlag(MOD, "monture", !estMonture(td)); hud.render?.({ force: true }); });
  bm.addEventListener("contextmenu", async (ev) => { ev.preventDefault(); ev.stopPropagation(); await td.unsetFlag(MOD, "monture"); hud.render?.({ force: true }); ui.notifications.info(`${td.name} : monture ou véhicule, réglage automatique.`); });
  col.append(bm);
  if (mont || RX_SANS_MOTEUR.test(nomsVeh(td))) return;
  const b = (cle, on, iconOn, iconOff, titre) => {
    const x = document.createElement("button"); x.type = "button"; x.className = `control-icon te-serrure${on ? " active" : ""}`;
    x.dataset.tooltip = titre; x.innerHTML = `<i class="fa-solid ${on ? iconOn : iconOff}"></i>`;
    x.addEventListener("click", async (ev) => { ev.preventDefault(); ev.stopPropagation(); await majSerrure(td, { [cle]: !serrureDe(td)[cle] }); hud.render?.({ force: true }); });
    col.append(x);
  };
  if (!RX_OUVERT.test(nomsVeh(td))) b("verrouille", s.verrouille, "fa-lock", "fa-lock-open", s.verrouille ? "Verrouillé (clic : ouvrir)" : "Ouvert (clic : verrouiller)");
  b("cles", s.cles, "fa-key", "fa-key", s.cles ? "Clés présentes (clic : pas de clés)" : "Pas de clés (clic : clés présentes)");
  b("demarre", s.demarre, "fa-power-off", "fa-power-off", s.demarre ? "Moteur allumé (clic : éteindre)" : "Moteur éteint (clic : allumer)");
});

/* --- Portes : ouvertes par défaut à la création ; une porte verrouillée se crochète ou se force --- */
Hooks.on("preCreateWall", (wd, data) => { if ((data.door ?? 0) > 0 && data.ds === undefined) wd.updateSource({ ds: CONST.WALL_DOOR_STATES.OPEN }); });
async function portesVerrouilleesProches(tok) {
  const g = canvas.grid.size, c = tok.center;
  return canvas.walls.placeables.filter(w => w.document.door > 0 && w.document.ds === CONST.WALL_DOOR_STATES.LOCKED && distSegment(c, w.document.c).d <= g * 1.6);
}
async function ouvrirPorte(tok) {
  const portes = await portesVerrouilleesProches(tok);
  if (!portes.length) return ui.notifications.info("Aucune porte verrouillée à côté de toi.");
  const D = foundry.applications.api.DialogV2;
  const choix = await D.wait({ window: { title: "Porte verrouillée", icon: "fa-solid fa-door-closed" },
    content: `<p>🔒 Une porte verrouillée est à côté de toi.</p>`,
    buttons: [{ action: "lockpicking", label: "Crocheter (Crochetage)", icon: "fa-solid fa-key" }, { action: "force", label: "Forcer (Force)", icon: "fa-solid fa-hand-fist" }, { action: "non", label: "Laisser", default: true }],
    rejectClose: false }).catch(() => null);
  if (!choix || choix === "non") return;
  const ok = await tenterJet(tok.actor, choix);
  if (ok === null) return;
  demanderAuMJSerrure("porteTentative", { porte: portes[0].document.uuid, mode: choix, reussi: ok });
  ui.notifications.info("Jet envoyé : le MJ décide si la porte cède.");
}
Hooks.on("renderTokenHUD", (hud, html) => {
  const tok = hud.object; if (!tok?.document?.isOwner || estVehicule(tok.document)) return;
  const el = html instanceof HTMLElement ? html : html?.[0]; const col = el?.querySelector(".col.left"); if (!col || col.querySelector(".te-porte")) return;
  if (!canvas.walls.placeables.some(w => w.document.door > 0 && w.document.ds === CONST.WALL_DOOR_STATES.LOCKED && distSegment(tok.center, w.document.c).d <= canvas.grid.size * 1.6)) return;
  const x = document.createElement("button"); x.type = "button"; x.className = "control-icon te-porte";
  x.dataset.tooltip = "Crocheter ou forcer la porte verrouillée";
  x.innerHTML = '<i class="fa-solid fa-door-closed"></i>';
  x.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); hud.close?.(); ouvrirPorte(tok); });
  col.append(x);
});

/* ===== 65. Un véhicule n'est à personne : il appartient à ceux qui sont dedans, le chauffeur d'abord =====
   Calculé par le MJ à chaque montée / descente (drapeaux Rideable du véhicule) :
   - chauffeur (pilote Rideable, sinon le premier monté) joueur → lui et les autres joueurs à bord le contrôlent ;
   - chauffeur PNJ (un ennemi au volant) → aucun joueur ne le contrôle, même s'il y a des joueurs à l'arrière ;
   - plus personne à bord → les droits donnés par le module sont retirés. Les droits posés à la main ne sont jamais touchés. */
const joueursDuPion = (t) => game.users.filter(u => !u.isGM && t?.actor?.testUserPermission(u, "OWNER"));
async function recalculerOccupants(vd) {
  const F = RIDE_API(); if (!F || !estVehicule(vd) || !vd.actor) return;
  const riders = (F.RiderTokens?.(vd) ?? []).map(r => r?.document ?? r).filter(Boolean);
  const chauffeur = riders.find(r => { try { return F.isPilotedby?.(vd, r); } catch (e) { return false; } }) ?? riders[0] ?? null;
  const voulus = new Set();
  if (chauffeur && joueursDuPion(chauffeur).length) for (const r of riders) for (const u of joueursDuPion(r)) voulus.add(u.id);
  const avant = new Set(vd.actor.getFlag?.(MOD, "proprioAuto") ?? []);
  const OWNER = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
  // on réécrit la table des droits en entier (un pion non lié n'accepte pas les modifications clé par clé)
  const own = { default: 0, ...foundry.utils.deepClone(vd.actor.ownership ?? {}) };
  let change = false;
  const ajoutes = new Set();
  for (const id of voulus) { if (avant.has(id)) { ajoutes.add(id); continue; } if (own[id] !== OWNER) { own[id] = OWNER; ajoutes.add(id); change = true; } }
  for (const id of avant) if (!voulus.has(id) && id in own) { delete own[id]; change = true; }
  const garder = [...ajoutes];
  const flagChange = garder.length !== avant.size || garder.some(id => !avant.has(id));
  if (!change && !flagChange) return;
  try {
    if (change) await vd.actor.update({ ownership: own }, { recursive: false, diff: false });
    if (flagChange) await vd.actor.setFlag(MOD, "proprioAuto", garder);
  } catch (e) { console.warn("Torg-MJ | propriétaires du véhicule", e); }
}
Hooks.on("updateToken", (td, ch) => {
  if (!estResponsable() || !ch.flags?.Rideable) return;
  if (estVehicule(td)) setTimeout(() => recalculerOccupants(td), 300);
  else { const v = porteurDe(td.object); if (estVehicule(v?.document)) setTimeout(() => recalculerOccupants(v.document), 300); }
});
Hooks.on("canvasReady", () => setTimeout(() => { if (estResponsable()) for (const t of canvas.tokens.placeables) if (estVehicule(t.document)) recalculerOccupants(t.document); }, 2500));


/* ===== 66. MJ : libérer un personnage pris par quelqu'un (même si ce joueur est là) ===== */
function optionLiberer(trouver) {
  return { name: "Libérer ce personnage (fin du prêt)", icon: '<i class="fa-solid fa-unlock"></i>',
    condition: (li) => game.user.isGM && !!empruntDe(trouver(li)),
    callback: async (li) => { const a = trouver(li); if (!a) return;
      const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Libérer ce personnage ?" },
        content: `<p><b>${a.name}</b> est joué par <b>${empruntDe(a).nom}</b>. Le libérer ? Il n'est pas supprimé : il redevient disponible.</p>`,
        yes: { label: "Libérer", icon: "fa-solid fa-unlock" }, no: { label: "Annuler", default: true } });
      if (ok) executerRendre(a, "libéré par le MJ"); } };
}
Hooks.on("getActorContextOptions", (_app, options) => options.push(optionLiberer((li) => game.actors.get(idDe(li)))));
Hooks.on("getActorDirectoryEntryContext", (_app, options) => options.push(optionLiberer((li) => game.actors.get(idDe(li)))));
const acteurCombattant = (li) => { const el = li?.[0] ?? li; const c = game.combat?.combatants.get(el?.dataset?.combatantId); return c ? game.actors.get(c.actorId) : null; };
Hooks.on("getCombatantContextOptions", (_app, options) => options.push(optionLiberer(acteurCombattant)));
Hooks.on("getHeaderControlsActorSheetV2", (app, controls) => {
  const a = app.document; if (!game.user.isGM || !(a instanceof Actor) || !empruntDe(a) || !Array.isArray(controls) || controls.some(c => c.action === "teLiberer")) return;
  controls.push({ action: "teLiberer", icon: "fa-solid fa-unlock", label: `Libérer (joué par ${empruntDe(a).nom})`, onClick: () => executerRendre(a, "libéré par le MJ") });
});

/* ===== 67. Véhicule détruit (Blessures au maximum ou état « Mort ») : épave fumante, flaque d'huile, immobilisée =====
   Fumée noire épaisse, quelques petites flammes, flaque d'huile sous la carcasse (Sequencer + JB2A, effets persistants
   attachés au pion, posés par le MJ). Le véhicule ne bouge plus. Retirer des Blessures / l'état « Mort » : tout disparaît. */
const estDetruit = (a) => a?.type === "vehicle" && (a.statuses?.has?.("dead") || (Number(a.system?.wounds?.max) > 0 && Number(a.system?.wounds?.value) >= Number(a.system?.wounds?.max)));
const nomEpave = (td) => `te-epave-${td.id}`;
async function majEpave(td) {
  try {
    if (!estResponsable() || !estVehicule(td) || !td.object || !globalThis.Sequencer || !actif("animations")) return;
    const noms = ["huile", "fumee", "feu"].map(k => `${nomEpave(td)}-${k}`);
    const deja = noms.some(n => Sequencer.EffectManager.getEffects({ name: n, object: td.object }).length > 0);
    const detruit = estDetruit(td.actor) && !estMonture(td);   // une monture morte ne fume pas
    if (!detruit && deja) { for (const n of noms) await Sequencer.EffectManager.endEffects({ name: n, object: td.object }); return; }
    if (!detruit || deja) return;
    const DB = (f) => Sequencer.Database.entryExists(f) ? f : null;
    const huile = DB("jb2a.grease.dark_brown.loop"), fumee = DB("jb2a.smoke.plumes_loop.01.grey.0") ?? DB("jb2a.smoke.plumes.01.grey.0"), feu = DB("jb2a.flames.orange.03.1x1") ?? DB("jb2a.flames.01.orange");
    const s = new Sequence();
    if (huile) s.effect().file(huile).name(`${nomEpave(td)}-huile`).attachTo(td.object, { bindVisibility: true }).belowTokens().scaleToObject(0.95).opacity(0.7)
      .filter("ColorMatrix", { brightness: 0.35, saturate: -0.6 }).persist();
    if (fumee) s.effect().file(fumee).name(`${nomEpave(td)}-fumee`).attachTo(td.object, { bindVisibility: true }).aboveLighting().scaleToObject(1.2).opacity(0.75)
      .filter("ColorMatrix", { brightness: 0.25, saturate: -1 }).persist();
    if (feu) s.effect().file(feu).name(`${nomEpave(td)}-feu`).attachTo(td.object, { bindVisibility: true, offset: { x: 0.15, y: -0.1 }, gridUnits: true }).scaleToObject(0.5).opacity(0.9).persist();
    await s.play();
  } catch (e) { console.warn("Torg-MJ | épave", e); }
}
const majEpavesActeur = (a) => { for (const t of canvas.tokens?.placeables ?? []) if (t.actor === a || t.actor?.id === a?.id) majEpave(t.document); };
Hooks.on("updateActor", (a) => { if (a.type === "vehicle") setTimeout(() => majEpavesActeur(a), 200); });
Hooks.on("updateToken", (td, ch) => { if (ch.delta && estVehicule(td)) setTimeout(() => majEpave(td), 200); });
for (const h of ["createActiveEffect", "deleteActiveEffect"]) Hooks.on(h, (ef) => { const a = ef.parent; if (a?.type === "vehicle") setTimeout(() => majEpavesActeur(a), 200); });
Hooks.on("canvasReady", () => setTimeout(() => { for (const t of canvas.tokens.placeables) if (estVehicule(t.document)) majEpave(t.document); }, 3000));
// une épave ne bouge plus (ni elle, ni son conducteur qui voudrait la faire rouler)
Hooks.on("preMoveToken", (td, movement, operation) => {
  try {
    if (td._teRotation || operation?.teOrient || libreSur(td) || sansContrainte(td, movement)) return;
    if (game.user.isGM && estVehicule(td)) return;   // le MJ peut déplacer (remorquer) une épave
    let vd = estVehicule(td) ? td : null;
    if (!vd && td.object) { const v = porteurDe(td.object); if (estVehicule(v?.document)) { let mode = null; try { mode = game.settings.get("Rideable", "RiderMovement"); } catch (e) {} if (mode === "RiderMovement-moveridden") vd = v.document; } }
    if (!vd || !estDetruit(vd.actor) || vd._teLibre) return;
    ui.notifications.warn(estMonture(vd) ? `${vd.name} est hors de combat : il ne bouge plus. (MJ : retire ses Blessures pour le soigner.)` : `${vd.name} est une épave : il ne roule plus. (MJ : retire ses Blessures pour le réparer.)`);
    return false;
  } catch (e) {}
});


/* ===== 68. Test de contradiction à la demande (Règles p.178-179) =====
   Le système Torg fait déjà le test quand on lance un jet AVEC l'objet (attaque, compétence liée).
   Ce bouton sert pour tout le reste : armure ou implant qui agit sans jet (ex. réduction de Choc),
   objet utilisé « à la main », ou Déferlement sur la Ligne de Conflit. Le cas (1 ou 4) est celui que
   calcule le système (axiomes de l'objet contre ceux du personnage et de la zone de la scène active). */
const TYPES_CONTRA = new Set(["armor", "shield", "gear", "implant", "firearm", "meleeweapon", "missileweapon", "heavyweapon",
  "eternityshard", "enhancement", "vehicleAddOn", "perk", "spell", "miracle", "psionicpower", "customAttack", "ammunition"]);
const casContra = (it) => { try { return String(it?.contradictionCase ?? ""); } catch (e) { return ""; } };
const objetsContra = (a) => a.items.filter(i => TYPES_CONTRA.has(i.type) && !i.isDropped);

async function demanderCas(titre, texte) {
  return foundry.applications.api.DialogV2.wait({
    window: { title: titre, icon: "fa-solid fa-bolt" },
    content: `<p>${texte}</p><p>Quel cas s'applique ? (Règles p.178)</p>
      <ul><li><b>Cas 1</b> : l'objet dépasse l'axiome du personnage <i>ou</i> celui de la zone → déconnecté sur un 1.</li>
          <li><b>Cas 4</b> : il dépasse les <i>deux</i> → déconnecté sur 1 à 4.</li></ul>`,
    buttons: [{ action: "1", label: "Cas 1" }, { action: "4", label: "Cas 4" }, { action: "non", label: "Annuler", icon: "fa-solid fa-xmark" }],
    rejectClose: false
  });
}

async function testContradiction(actor, item = null, casImpose = null, titre = null) {
  try {
    if (!actor?.isOwner) return ui.notifications.warn("Ce personnage n'est pas le tien.");
    if (actor.isDisconnected) return ui.notifications.info(`${actor.name} est déjà Déconnecté : il ne peut plus provoquer de Contradiction.`);
    let cas = casImpose ?? casContra(item);
    if (!cas) {
      const scene = game.scenes.active;
      const sansCosm = !scene?.torg || scene.torg.cosm === "none";
      const r = await demanderCas(`Contradiction : ${item?.name ?? actor.name}`,
        sansCosm ? "La réalité de la scène active n'est pas réglée (configuration de la scène, onglet Torg) : le système ne peut pas calculer le cas tout seul."
                 : `Le système ne voit pas de contradiction pour <b>${item?.name ?? `l'équipement de ${actor.name}`}</b> (ses axiomes ne dépassent ni ceux du personnage ni ceux de la zone, ou ils ne sont pas remplis sur l'objet).`);
      if (!r || r === "non") return;
      cas = r;
    }
    const seuil = cas === "4" ? 4 : 1;
    const roll = await new Roll("1d20").evaluate();
    const deco = roll.total <= seuil;
    const quoi = titre ?? (item ? `utilise <b>${item.name}</b>` : "test de Contradiction");
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: `<div class="te-contra"><h3><i class="fa-solid fa-bolt"></i> Test de Contradiction — Cas ${cas}</h3>
        <p>${actor.name} ${quoi}. Déconnecté sur ${seuil === 1 ? "un 1" : "1 à 4"}.</p>
        <p class="te-contra-res ${deco ? "deco" : "ok"}">${deco ? `⚡ <b>${roll.total}</b> : la réalité réagit, ${actor.name} est <b>Déconnecté</b> !` : `<b>${roll.total}</b> : la réalité ne réagit pas.`}</p></div>`
    });
    if (deco) await actor.toggleStatusEffect("disconnected", { active: true });
  } catch (e) { console.warn("Torg-MJ | test de contradiction", e); ui.notifications.error("Test de contradiction impossible (voir la console F12)."); }
}

/* Déferlement : un seul d20, avec le pire cas parmi tout ce que le personnage porte (Règles p.179) */
async function deferlement(actor) {
  const cas = objetsContra(actor).map(casContra);
  const pire = cas.includes("4") ? "4" : cas.includes("1") ? "1" : null;
  return testContradiction(actor, null, pire, "subit un <b>Déferlement</b> (pire cas de son équipement)");
}

/* Fenêtre récapitulative : tout l'équipement, son cas, un bouton par objet, et le Déferlement */
function fenetreContradictions(actor) {
  const objs = objetsContra(actor);
  const ligne = (i) => { const c = casContra(i); return `<tr><td><img src="${i.img}" width="22" height="22" style="vertical-align:middle;border:0"> ${i.name}</td>
    <td style="text-align:center">${c ? `<b style="color:#e8a33a">Cas ${c}</b>` : `<span style="opacity:.5">—</span>`}</td>
    <td><button type="button" data-te-contra="${i.id}"><i class="fa-solid fa-bolt"></i> Tester</button></td></tr>`; };
  const tri = [...objs].sort((a, b) => (casContra(b) || "0").localeCompare(casContra(a) || "0"));
  const d = new foundry.applications.api.DialogV2({
    window: { title: `Contradictions — ${actor.name}`, icon: "fa-solid fa-bolt" },
    position: { width: 520 },
    content: `<p style="margin-top:0">Cas calculé par le système d'après la réalité de la scène active. <i>—</i> : pas de contradiction détectée.</p>
      <table class="te-contra-table"><tbody>${tri.map(ligne).join("") || "<tr><td>Aucun équipement.</td></tr>"}</tbody></table>`,
    buttons: [{ action: "deferlement", label: "Déferlement (un seul jet, pire cas)", icon: "fa-solid fa-tornado", callback: () => deferlement(actor) },
              { action: "fermer", label: "Fermer", default: true }]
  });
  d.render({ force: true }).then(() => {
    d.element?.querySelectorAll("[data-te-contra]").forEach(b => b.addEventListener("click", (ev) => {
      ev.preventDefault(); testContradiction(actor, actor.items.get(b.dataset.teContra));
    }));
  });
}

/* Bouton éclair à côté de chaque équipement sur la fiche */
Hooks.on("renderActorSheetV2", (app, html) => {
  try {
    const actor = app.document; if (!(actor instanceof Actor) || !actor.isOwner || actor.type === "vehicle") return;
    const racine = html instanceof HTMLElement ? html : html?.[0]; if (!racine) return;
    for (const li of racine.querySelectorAll("li.item[data-item-id]")) {
      if (li.querySelector(".te-contra-btn")) continue;
      const it = actor.items.get(li.dataset.itemId); if (!it || !TYPES_CONTRA.has(it.type)) continue;
      const c = casContra(it);
      const b = document.createElement("a");
      b.className = "item-control te-contra-btn" + (c ? " te-contra-actif" : "");
      b.dataset.tooltip = c ? `Test de contradiction (Cas ${c} : déconnecté sur ${c === "4" ? "1 à 4" : "1"})` : "Test de contradiction";
      b.innerHTML = `<i class="fa-solid fa-bolt"></i>`;
      b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); testContradiction(actor, it); });
      const ctl = li.querySelector(".item-controls");
      if (ctl) ctl.prepend(b); else li.querySelector(".item-row, .flexrow")?.append(b);
    }
  } catch (e) { console.warn("Torg-MJ | boutons de contradiction", e); }
});
/* … et un bouton en haut de la fiche (menu de l'en-tête) pour la vue d'ensemble et le Déferlement */
Hooks.on("getHeaderControlsActorSheetV2", (app, controls) => {
  const a = app.document; if (!(a instanceof Actor) || !a.isOwner || a.type === "vehicle" || !Array.isArray(controls) || controls.some(c => c.action === "teContra")) return;
  controls.push({ action: "teContra", icon: "fa-solid fa-bolt", label: "Contradictions et Déferlement", onClick: () => fenetreContradictions(a) });
});
globalThis.TorgContradiction = { tester: testContradiction, deferlement, fenetre: fenetreContradictions };


/* ===== 69. Un véhicule qui fonce dans un autre véhicule, une monture, un personnage ou un objet posé =====
   Même logique que les murs : le véhicule s'arrête au contact et la fenêtre de Percussion s'ouvre chez le MJ
   (Règles p.133 : test de Véhicules contre la défense de la cible, chacun prend la Résistance de l'autre + DB).
   Une monture qui se déplace ne percute pas (ce n'est pas une règle de Torg) ; elle peut en revanche être percutée. */
function jetonSurTrajet(vd, positions) {
  const g = vd.parent.grid.size, W = vd.width * g, H = vd.height * g, e = g * 0.15;
  let exclus = new Set([vd.id]);
  try { for (const r of (RIDE_API()?.RiderTokenIDs?.(vd) ?? [])) exclus.add(r?.id ?? r); } catch (er) {}
  const A0 = positions[0];
  const recouvre = (x, y, b) => x < b.x + b.width - e && x + W > b.x + e && y < b.y + b.height - e && y + H > b.y + e;
  const cibles = canvas.tokens.placeables.filter(t => !exclus.has(t.id) && !t.document.hidden && t.bounds && !recouvre(A0.x, A0.y, t.bounds)
    && !(RIDE_API()?.isRider?.(t.document) && exclus.has(RIDE_API()?.RiddenToken?.(t.document)?.id)));
  for (let i = 1; i < positions.length; i++) {
    const A = positions[i - 1], B = positions[i], dx = B.x - A.x, dy = B.y - A.y;
    let best = null;
    for (const t of cibles) {
      const b = t.bounds;
      const inter = (p, d, lo, hi) => {             // t pour lesquels lo < p + d·t < hi
        if (Math.abs(d) < 1e-9) return (p > lo && p < hi) ? [-Infinity, Infinity] : null;
        const t1 = (lo - p) / d, t2 = (hi - p) / d; return [Math.min(t1, t2), Math.max(t1, t2)];
      };
      const ix = inter(A.x, dx, b.x - W + e, b.x + b.width - e), iy = inter(A.y, dy, b.y - H + e, b.y + b.height - e);
      if (!ix || !iy) continue;
      const tin = Math.max(ix[0], iy[0]), tout = Math.min(ix[1], iy[1]);
      if (tin > tout || tin > 1 || tout < 0) continue;
      const tt = Math.max(0, tin);
      if (!best || tt < best.t) best = { t: tt, tok: t };
    }
    if (best) return { ...best, i, A, B };
  }
  return null;
}
async function obstacleJeton(v, c, dest = null) {
  const choix = await choixConducteur(v.document, c.name, true);
  if (choix === "passer") { if (dest) { if (v.document.isOwner) await deplacerLibre(v.document, dest); } return; }
  if (choix === "eviter") return testCollision(v, c.name);
  if (choix === "percuter") return percuterJeton(v, c);
}
async function arreterEtPercuter(vd, hit) {
  if (vd._tePercuEnCours) return;
  vd._tePercuEnCours = true;
  try {
    const g = vd.parent.grid.size, L = Math.hypot(hit.B.x - hit.A.x, hit.B.y - hit.A.y) || 1;
    const t = Math.max(0, hit.t - (g * 0.05) / L);
    await deplacerLibre(vd, { x: Math.round(hit.A.x + (hit.B.x - hit.A.x) * t), y: Math.round(hit.A.y + (hit.B.y - hit.A.y) * t) });
    const dest = hit.dest ?? null;
    if (game.user.isGM) await obstacleJeton(vd.object, hit.tok, dest);
    else {
      game.socket.emit(CANAL, { type: "percuJeton", sceneId: vd.parent.id, vid: vd.id, cid: hit.tok.id, dest, userId: game.user.id });
      ui.notifications.info(`${vd.name} percute ${hit.tok.name} : le MJ décide de la suite.`);
    }
  } catch (e) { console.warn("Torg-MJ | percussion d'un jeton", e); }
  finally { vd._tePercuEnCours = false; }
}
Hooks.on("preMoveToken", (td, movement, operation) => { if (td._teRotation || operation?.teOrient || libreSur(td) || sansContrainte(td, movement)) return; try { return planTrajetJoueur(td, movement); } catch (e) { console.warn("Torg-MJ | trajet planifié", e); } });
Hooks.on("preMoveToken", (td, movement, operation) => {
  try {
    if (td._teRotation || operation?.teOrient || libreSur(td) || sansContrainte(td, movement)) return;
    if (!canvas.ready || td.parent !== canvas.scene || !actif("percussion")) return;
    if (!estVehicule(td) || estMonture(td) || td._teLibre || _teReorient.has(td.id)) return;
    if (game.user.isGM && !occupe(td)) return;        // véhicule vide déplacé par le MJ : simple placement
    if (td._tePercuEnCours) return false;
    const wps = [...(movement.passed?.waypoints ?? []), ...(movement.pending?.waypoints ?? [])];
    if (!wps.length && movement.destination) wps.push(movement.destination);
    const pos = [{ x: td.x, y: td.y }, ...wps.filter(p => p && Number.isFinite(p.x)).map(p => ({ x: p.x, y: p.y }))];
    if (pos.length < 2) return;
    const hit = jetonSurTrajet(td, pos); if (!hit) return;
    hit.dest = pos.at(-1);
    setTimeout(() => arreterEtPercuter(td, hit), 0);
    return false;
  } catch (e) { console.warn("Torg-MJ | trajet du véhicule", e); }
});
Hooks.once("ready", () => {
  game.socket.on(CANAL, async (msg) => {
    if (msg?.type !== "percuJeton" || !game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    if (canvas.scene?.id !== msg.sceneId) return ui.notifications.info("Percussion signalée sur une autre scène.");
    const v = canvas.tokens.get(msg.vid), c = canvas.tokens.get(msg.cid);
    if (v && c) obstacleJeton(v, c, msg.dest ?? null);
  });
});


/* ===== 70. Monture ou véhicule retiré alors que quelqu'un est dessus =====
   Rideable ne fait pas descendre les passagers proprement : ils restaient « montés » et sous le sol (altitude négative),
   donc presque invisibles. On les fait descendre et on les remet à l'altitude du sol où était la monture. */
Hooks.on("deleteToken", (td) => {
  try {
    if (!estResponsable() || td.parent !== canvas.scene) return;
    const F = RIDE_API(); if (!F) return;
    let ids = []; try { ids = (F.RiderTokenIDs?.(td) ?? []).map(x => x?.id ?? x); } catch (e) {}
    if (!ids.length) ids = (td.flags?.Rideable?.RidersFlag ?? []).map(x => x?.id ?? x);
    if (!ids.length) return;
    const sol = Math.max(0, Number(td.elevation) || 0), sc = td.parent;
    setTimeout(async () => {
      for (const id of ids) {
        const r = sc.tokens.get(id); if (!r) continue;
        try { if (F.isRider?.(r)) await game.Rideable?.UnMount?.([r]); } catch (e) {}
        try { if (r.flags?.Rideable?.RidingFlag) await r.update({ "flags.Rideable.RidingFlag": false, "flags.Rideable.addRiderHeightFlag": 0 }); } catch (e) {}
        try { if ((Number(r.elevation) || 0) !== sol) await r.move([{ x: r.x, y: r.y, elevation: sol }], { RidingMovement: true }); } catch (e) {
          try { await r.update({ elevation: sol }); } catch (e2) {} }
      }
    }, 800);
  } catch (e) { console.warn("Torg-MJ | passagers d'une monture retirée", e); }
});


/* ===== 71. Se glisser sous un véhicule (ou rester à côté sans monter) =====
   Rideable fait monter tout pion posé sur un véhicule ; pour se cacher dessous, le MJ coupe un instant
   « monter en entrant », place le pion sous le véhicule (dessiné en dessous) et remet le réglage. */
async function cacherDessous(rider, vd) {
  if (!rider || !vd) return;
  const F = RIDE_API(), g = vd.parent.grid.size;
  const avant = vd.flags?.Rideable?.MountonEnterFlag;
  try {
    try { if (F?.isRider?.(rider)) await game.Rideable?.UnMount?.([rider]); } catch (e) {}
    if (avant) await vd.update({ "flags.Rideable.MountonEnterFlag": false });
    const cx = vd.x + vd.width * g / 2, cy = vd.y + vd.height * g / 2;
    const snap = (v) => Math.round(v / (g / 2)) * (g / 2);
    rider._teLibre = true;
    await rider.update({ x: snap(cx - rider.width * g / 2), y: snap(cy - rider.height * g / 2), elevation: Math.max(0, Number(vd.elevation) || 0), sort: (Number(vd.sort) || 0) - 1 });
    ChatMessage.create({ content: `<p>🫣 <b>${rider.name}</b> se glisse sous <b>${vd.name}</b>.</p>`, speaker: ChatMessage.getSpeaker({ token: rider }) });
  } catch (e) { console.warn("Torg-MJ | se cacher dessous", e); }
  finally { rider._teLibre = false; if (avant) setTimeout(() => vd.update({ "flags.Rideable.MountonEnterFlag": true }).catch(() => {}), 600); }
}
function demanderCacher(rider, vd) {
  if (game.user.isGM) return cacherDessous(rider, vd);
  game.socket.emit(CANAL, { type: "cacherDessous", rider: rider.uuid, vehicule: vd.uuid, userId: game.user.id });
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, async (msg) => {
    if (msg?.type !== "cacherDessous" || !game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    cacherDessous(await fromUuid(msg.rider), await fromUuid(msg.vehicule));
  });
});
/* Bouton dans le menu du pion d'un passager : descendre et se cacher sous le véhicule */
Hooks.on("renderTokenHUD", (hud, html) => {
  try {
    const td = hud.object?.document; if (!td?.isOwner) return;
    const F = RIDE_API(); if (!F?.isRider?.(td)) return;
    const vd = F.RiddenToken?.(td); if (!vd || estMonture(vd) || !estVehicule(vd)) return;
    const el = html instanceof HTMLElement ? html : html?.[0]; const col = el?.querySelector(".col.left"); if (!col || col.querySelector(".te-dessous")) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "control-icon te-dessous";
    b.dataset.tooltip = `Descendre et se glisser sous ${vd.name}`; b.innerHTML = `<i class="fa-solid fa-person-arrow-down-to-line"></i>`;
    b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); hud.close?.(); demanderCacher(td, vd); });
    col.append(b);
  } catch (e) {}
});


/* ===== 72. Allure du véhicule (règle maison, façon Formule D) =====
   À l'arrêt → Lente → Croisière → Maximale, un cran par tour de combat (le MJ n'est pas limité).
   Ralentir : un cran par tour. Freinage d'urgence : seulement depuis la Croisière (test de conduite, ND 10) ;
   raté = dérapage, test de Collision. À fond, il faut d'abord repasser en Croisière (2 tours pour s'arrêter).
   L'allure sert d'allure par défaut dans les fenêtres de Collision et de Percussion. */
const ALLURES = ["arret", "pas", "lente", "croisiere", "rapide", "max"];
const NOM_ALLURE = { arret: "À l'arrêt", pas: "1 · Au pas", lente: "2 · Lente", croisiere: "3 · Croisière", rapide: "4 · Rapide", max: "5 · Maximale" };
const allureDe = (vd) => listeAllures(vd).includes(vd?.getFlag?.(MOD, "allure")) ? vd.getFlag(MOD, "allure") : "arret";
/* Montures : trois allures. Au pas (comme un véhicule au pas), au trot (joué comme la Croisière), au galop (comme la Rapide). */
const ALLURES_BETE = ["arret", "pas", "croisiere", "rapide"];
const NOM_ALLURE_BETE = { arret: "À l'arrêt", pas: "1 · Au pas", croisiere: "2 · Au trot", rapide: "3 · Au galop" };
const estBete = (td) => !!td && ((estVehicule(td) && estMonture(td)) || !!td.actor?.flags?.["torg-menaces"]?.monture);
const estConduit = (td) => !!td && (estBete(td) || estVehicule(td));
const listeAllures = (td) => estBete(td) ? ALLURES_BETE : ALLURES;
const nomAllure = (td, k) => (estBete(td) ? NOM_ALLURE_BETE[k] : null) ?? NOM_ALLURE[k] ?? k;
/* km/h d'une monture : fiche véhicule (cheval…), sinon d'après la bête (les fiches de créature n'ont pas de vitesse en km/h) */
const KMH_BETES = [[/brontosaure|ankylo|tric[ée]ratops|b[œo]euf|[ée]l[ée]phant/i, 25], [/dromadaire|chameau|hadrosaure/i, 45], [/drake|dragon|pégase|ail[ée]/i, 80], [/raptor|tigre|smilodon|cheval|lakten/i, 60]];
function kmhDe(td) {
  const k = Number(td?.actor?.system?.topSpeed?.kph); if (k) return k;
  if (!estBete(td)) return 100;
  const n = `${td.name} ${td.actor?.name ?? ""}`; return KMH_BETES.find(([rx]) => rx.test(n))?.[1] ?? 50;
}
function allureChoc(td) { const a = allureDe(td); return a === "arret" ? "pas" : a; }
function cleTour() { const c = game.combat; return c?.started ? `${c.id}:${c.round}` : null; }
function dejaChangeCeTour(vd) { const k = cleTour(); return !!k && !game.user.isGM && vd.getFlag(MOD, "allureTour") === k; }
async function majAllure(vd, a, texte) {
  const k = cleTour(), maj = { [`flags.${MOD}.allure`]: a, [`flags.${MOD}.allureTour`]: k };
  if (k && vd.getFlag(MOD, "allureDebut")?.k !== k) maj[`flags.${MOD}.allureDebut`] = { k, a: allureDe(vd) };   // pour le freinage qui remplace le ralentissement
  await vd.update(maj);
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: vd }), content: `<p>🚦 <b>${vd.name}</b> : ${texte} → <b>${nomAllure(vd, a)}</b>.</p>` });
}
async function changerAllure(vd, sens) {
  if (dejaChangeCeTour(vd)) return ui.notifications.warn(`${vd.name} a déjà changé d'allure ce tour-ci.`);
  const i = listeAllures(vd).indexOf(allureDe(vd)), j = i + sens;
  if (j < 0 || j >= listeAllures(vd).length) return;
  if (sens > 0 && i === 0 && !game.user.isGM && !estBete(vd) && !serrureDe(vd).demarre) return ui.notifications.warn(`${vd.name} : le moteur est éteint.`);
  await majAllure(vd, listeAllures(vd)[j], sens === 2 ? (estBete(vd) ? "éperonne (+2 allures)" : "pied au plancher (+2 crans)") : sens > 0 ? (i === 0 ? "démarre" : "accélère") : (j === 0 ? "s'arrête" : "ralentit"));
}
/* Freinage d'urgence : action GRATUITE (un jet, sans Actions multiples ni limite d'un changement par tour).
   Réussi : −2 crans de vitesse. Raté : −1 cran seulement et dérapage (test de Collision). ND selon la vitesse. */
const ND_FREIN = { lente: 6, croisiere: 6, rapide: 8, max: 8 };   // Très facile ; Facile en Rapide et Maximale (Règles p.109, ajustable par le MJ)
async function majAllureGratuite(vd, a, texte) {
  await vd.update({ [`flags.${MOD}.allure`]: a });       // n'use pas le changement de vitesse du tour
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: vd }), content: `<p>🚦 <b>${vd.name}</b> : ${texte} → <b>${nomAllure(vd, a)}</b>.</p>` });
}
/* Allures qu'on peut choisir ce tour : ±1 cran, ou +2 en accélérant (pied au plancher) ; une fois par tour */
function allureAccessible(vd, k) {
  const i = listeAllures(vd).indexOf(allureDe(vd)), j = listeAllures(vd).indexOf(k);
  if (i === j || dejaChangeCeTour(vd)) return false;
  return j - i === -1 || j - i === 1 || j - i === 2;
}
const freinDejaCeRound = (vd) => { const k = cleTour(); return !!k && vd.getFlag(MOD, "freinTour") === k; };
const nomFrein = (vd) => estBete(vd) ? "arrêt brusque" : "freinage d'urgence";
/* Le freinage REMPLACE le changement d'allure du round : s'il a déjà ralenti (ou accéléré) ce round,
   on repart de l'allure du début du round. Ensuite, plus de changement d'allure ce round. */
function allureBaseFrein(vd) {
  const k = cleTour(), d = vd.getFlag(MOD, "allureDebut");
  return k && vd.getFlag(MOD, "allureTour") === k && d?.k === k && listeAllures(vd).includes(d.a) ? d.a : allureDe(vd);
}
async function freinageUrgence(vd) {
  const a = allureBaseFrein(vd), Nom = nomFrein(vd).replace(/^./, c => c.toUpperCase()), bete = estBete(vd);
  if (!ND_FREIN[a]) return ui.notifications.info(a === "pas" ? `Au pas, on s'arrête sans ${nomFrein(vd)}.` : `${vd.name} est déjà à l'arrêt.`);
  if (freinDejaCeRound(vd)) return ui.notifications.warn(`${vd.name} : ${nomFrein(vd)} déjà fait ce round-ci (une fois par round).`);
  if (!game.user.isGM) { game.socket.emit(CANAL, { type: "freinage", vid: vd.uuid, userId: game.user.id }); return ui.notifications.info(`${Nom} (action gratuite) : le MJ lance la suite.`); }
  const L = listeAllures(vd), i = L.indexOf(a), derape = L[Math.max(0, i - 1)];
  const remplace = a !== allureDe(vd) ? ` ; remplace le changement d'allure de ce round (repart de ${nomAllure(vd, a)})` : "";
  const res = await resultatViaJet(vd, bete ? "retient brusquement sa monture (action gratuite)" : "freine en urgence (action gratuite)", "simple", ND_FREIN[a],
    `${nomAllure(vd, a)} : −2 ${bete ? "allures" : "crans"}, −1 de plus par niveau de succès${remplace}`);
  if (!res) return;
  const k = cleTour();
  if (k) try { await vd.update({ [`flags.${MOD}.freinTour`]: k, [`flags.${MOD}.allureTour`]: k }); } catch (e) {}
  const crans = { simple: 2, superieur: 3, spectaculaire: 4 }[res] ?? 2, fin = L[Math.max(0, i - crans)];
  if (res === "echec") {
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: vd }), content: bete ? `<p>💥 <b>${vd.name}</b> se cabre et glisse !</p>` : `<p>💥 <b>${vd.name}</b> freine trop fort et dérape !</p>` });
    await majAllureGratuite(vd, derape, `${nomFrein(vd)} raté, ${bete ? "elle" : "il"} ne perd qu'${bete ? "une allure" : "un cran"}`);
    if (vd.object) await testCollision(vd.object, bete ? "une glissade" : "un dérapage");
  } else { const n = Math.min(crans, i); await majAllureGratuite(vd, fin, `${nomFrein(vd)} réussi (−${n} ${bete ? (n > 1 ? "allures" : "allure") : (n > 1 ? "crans" : "cran")})`); }
}
Hooks.once("ready", () => {
  game.socket.on(CANAL, async (msg) => {
    if (msg?.type !== "freinage" || !game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const vd = await fromUuid(msg.vid); if (vd) freinageUrgence(vd);
  });
});
/* Menu du pion du véhicule (conducteur ou MJ) : rangée d'allures au-dessus du jeton, on clique celle voulue */
async function choisirAllure(vd, voulu) {
  const a = allureDe(vd), i = listeAllures(vd).indexOf(a), j = listeAllures(vd).indexOf(voulu);
  if (i === j) return;
  if (game.user.isGM) return majAllure(vd, voulu, "le MJ règle l'allure");
  if (!allureAccessible(vd, voulu)) return ui.notifications.warn(j > i ? `Au plus 2 crans en accélérant (pied au plancher) : jusqu'à ${nomAllure(vd, listeAllures(vd)[Math.min(listeAllures(vd).length - 1, i + 2)])}.` : `Un seul cran en ralentissant (${nomAllure(vd, a)} → ${nomAllure(vd, listeAllures(vd)[i - 1])}) ; pour plus, ${nomFrein(vd)} ✋.`);
  return changerAllure(vd, j - i);
}
Hooks.on("renderTokenHUD", (hud, html) => {
  try {
    const td = hud.object?.document; if (!td?.isOwner || !estConduit(td)) return;
    const el = html instanceof HTMLElement ? html : html?.[0]; const mil = el?.querySelector(".col.middle"); if (!mil) return;
    mil.querySelectorAll(".te-hud-haut").forEach(x => x.remove());
    const ligneV = document.createElement("div"); ligneV.className = "te-hud-ligne te-hud-haut"; mil.prepend(ligneV);
    const ligneA = document.createElement("div"); ligneA.className = "te-hud-ligne te-hud-haut"; mil.prepend(ligneA);
    let ligne = ligneV;
    const a = allureDe(td);
    const b = (ico, titre, fn, etat = "") => {
      const x = document.createElement("button"); x.type = "button"; x.className = `control-icon te-allure ${etat}`;
      x.dataset.tooltip = titre; x.innerHTML = `<i class="fa-solid ${ico}"></i>`;
      x.addEventListener("click", async (ev) => { ev.preventDefault(); ev.stopPropagation(); if ((await fn()) !== "fermer") hud.render?.({ force: true }); });
      ligne.append(x);
    };
    const ICO = { arret: "fa-stop", pas: "fa-person-walking", lente: "fa-gauge-simple", croisiere: "fa-gauge", rapide: "fa-gauge-simple-high", max: "fa-gauge-high" };
    const iA = listeAllures(td).indexOf(a), deja = dejaChangeCeTour(td);
    const bete = estBete(td);
    if (bete) Object.assign(ICO, { pas: "fa-shoe-prints", croisiere: "fa-horse", rapide: "fa-horse-head" });
    for (const k of listeAllures(td)) {
      const d = listeAllures(td).indexOf(k) - iA, ok = allureAccessible(td, k);
      const note = k === a ? " (actuelle)" : deja ? "<br><small>déjà changé d'allure ce tour</small>" : d === 2 ? (bete ? "<br><small>éperonner : +2 allures</small>" : "<br><small>pied au plancher : +2 crans</small>") : ok ? "" : d < -1 ? (bete ? "<br><small>trop bas : arrêt brusque ✋</small>" : "<br><small>trop bas : freinage d'urgence ✋</small>") : "<br><small>trop loin pour ce tour</small>";
      b(ICO[k], `Allure : <b>${nomAllure(td, k)}</b>${note}${!ok && k !== a && game.user.isGM ? "<br><small>(MJ : réglage libre)</small>" : ""}`, () => choisirAllure(td, k), k === a ? "active" : ok ? "te-possible" : "te-inactif");
    }
    ligne = ligneA;
    b("fa-rotate", "<b>Demi-tour sur place</b><br><small>au pas ou à l'arrêt ; se replace à 2 cases au plus</small>", async () => { try { await hud.close?.(); } catch (e) {} setTimeout(() => demiTour(td), 50); return "fermer"; }, ["pas", "arret"].includes(a) ? "" : "te-inactif");
    b("fa-route", "<b>Planifier le trajet</b><br><small>clic : étapes, Entrée : valider</small>", async () => { try { await hud.close?.(); } catch (e) {} setTimeout(() => demarrerPlanif(td), 50); return "fermer"; }, GAB_PORTEE[a] || a === "pas" ? "te-plan" : "te-inactif");
    { const dejaF = freinDejaCeRound(td), aF = allureBaseFrein(td);
      b("fa-hand", `<b>${bete ? "Arrêt brusque" : "Freinage d'urgence"}</b> (action gratuite, une fois par round${bete ? ", test d'Équitation" : ""})<br><small>−2 ${bete ? "allures" : "crans"}, −1 de plus par niveau de succès (Supérieur −3, Spectaculaire −4) ; raté : −1 cran et dérapage<br>${bete ? "ND 6 au trot, 8 au galop" : "ND 6 Lente et Croisière, 8 Rapide et Maximale"} (le MJ peut l'ajuster)<br>remplace le ralentissement du round</small>${dejaF ? "<br><b>Déjà utilisé ce round</b>" : !ND_FREIN[aF] ? "<br><small>au pas ou à l'arrêt : inutile</small>" : ""}`, () => freinageUrgence(td), ND_FREIN[aF] && !dejaF ? "te-frein" : "te-inactif"); }
    { // Actions multiples du conducteur (Règles p.119 et p.132 : conduire = action simple ; manœuvre, attaque, défense = action)
      const pil = (() => { try { return conducteurDe(td)?.tok ?? null; } catch (e) { return null; } })();
      const cb = game.combat?.combatants.find(c => c.tokenId === (pil?.id ?? td.id)) ?? game.combat?.combatants.find(c => c.tokenId === td.id);
      if (cb && game.settings.get(MOD, "actionsAnnoncees")) {
        const an = annonceDe(cb), n = an?.n ?? 1;
        b("fa-layer-group", `<b>Actions ce round : ${n}</b>${n > 1 ? ` (malus ${signeAj(-2 * (n - 1))} sur la manœuvre, le tir…)` : ""}<br><small>clic : changer (1 à 4) · conduire seul est une action simple, sans malus ; le freinage reste gratuit</small>`,
          async () => { await annoncer(cb, (n % 4) + 1); }, n > 1 ? "te-plan" : "");
      }
    }
  } catch (e) {}
});
/* Petite étiquette d'allure au-dessus du véhicule, à côté du badge « À bord » */
function majEtiquetteAllure(tok) {
  if (!tok || tok.destroyed || !estConduit(tok.document)) return;
  const a = allureDe(tok.document);
  let E = tok._teAllure; if (E?.destroyed) E = tok._teAllure = null;
  if (a === "arret") { if (E) { E.destroy({ children: true }); tok._teAllure = null; } return; }
  if (!E || E._a !== a) {
    if (E) E.destroy({ children: true });
    const g = canvas.grid.size, fs = Math.max(10, g * 0.15);
    const col = { pas: 0x5f7f5a, lente: 0x3d8b37, croisiere: 0xb59a17, rapide: 0xc9701b, max: 0xb3261e }[a];
    E = new PIXI.Container(); E.eventMode = "none"; E._a = a;
    const tx = new PIXI.Text(nomAllure(tok.document, a), { fontFamily: "Signika, sans-serif", fontWeight: "700", fontSize: fs, fill: 0xffffff });
    const pad = fs * 0.4, w = tx.width + pad * 2, h = tx.height + pad * 0.6;
    const fond = new PIXI.Graphics();
    if (V8()) fond.roundRect(-w / 2, -h / 2, w, h, h / 2).fill({ color: col, alpha: 0.92 });
    else { fond.beginFill(col, 0.92); fond.drawRoundedRect(-w / 2, -h / 2, w, h, h / 2); fond.endFill(); }
    tx.anchor?.set?.(0.5, 0.5);
    E.addChild(fond, tx); tok.addChild(E); tok._teAllure = E;
  }
  E.position.set(tok.w / 2 + Math.max(canvas.grid.size * 0.95, E.width * 0.5 + canvas.grid.size * 0.45), -canvas.grid.size * 0.42);
}
Hooks.on("refreshToken", (tok) => { try { majEtiquetteAllure(tok); } catch (e) {} });


/* ===== 73. Gabarit de trajectoire (façon Formule D) : zones verte / orange / rouge devant le véhicule =====
   Plus on va vite, plus la zone se resserre ; un deux-roues tourne plus large qu'une voiture, un gros véhicule moins.
   Verte : pas de test. Orange / rouge : test de pilotage (ND selon l'allure, ajusté par la Maniabilité), le MJ valide.
   Le MJ déplace toujours librement ; le contrôle ne vise que les déplacements faits par les joueurs. */
// « Au pas » : aucun gabarit, il se déplace comme un pion (dans tous les sens). Le gabarit commence à la vitesse 2.
const GAB_PORTEE = { lente: 1, croisiere: 1, rapide: 1, max: 1 };            // allures qui ont un gabarit
/* Portée en cases : au pas = comme un pion (8 cases, dans tous les sens) ; ensuite proportionnelle aux km/h
   (0,5 case par km/h par défaut), plafonnée (80 cases par défaut). Réglages du monde.
   Exemple : Ford Taurus 160 km/h → Lente 20, Croisière 40, Rapide 60, Maximale 80 cases. */
/* Au pas : éventail vert devant ET derrière (marche arrière), pas de pas de côté ; 6 cases (4 pour un gros véhicule) */
const pasCases = (td) => classeVehicule(td).k === "gros" ? 4 : 6;
/* Marche arrière : moitié de la distance « au pas » pour les deux-roues (pas de vraie marche arrière) et les montures */
const reculMax = (td) => (estBete(td) || ["deuxRoues", "velo"].includes(classeVehicule(td).k)) ? Math.floor(pasCases(td) / 2) : pasCases(td);
function marcheArriere(td, voulu, actuel, longueur = 0) {
  const arriere = Math.abs((((voulu - actuel) % 360) + 540) % 360 - 180) >= 135;
  if (!arriere) return false;
  if (estBete(td)) return longueur <= reculMax(td) + 0.5;     // une bête recule de quelques pas ; plus loin, elle se retourne
  return estVehicule(td) && allureDe(td) === "pas";
}
/* Demi-tour sur place (au pas ou à l'arrêt) : le véhicule se retourne et peut se replacer à 2 cases au plus */
async function demiTour(td) {
  const a = allureDe(td);
  if (!["pas", "arret"].includes(a)) return ui.notifications.warn(`${td.name} : demi-tour sur place seulement au pas ou à l'arrêt (sinon, le gabarit).`);
  const angle = td.getFlag(MOD, "orient")?.angle ?? 0;
  try { await orienter(td, angle + 180); } catch (e) { return ui.notifications.warn("Demi-tour impossible (voir la console F12)."); }
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }), content: `<p>↩️ <b>${td.name}</b> fait demi-tour sur place.</p>` });
  await new Promise(r => setTimeout(r, 300));
  await placerDansZone(td, 2);
}
const PAS_CASES = 6, GAB_PLANCHER = { lente: 10, croisiere: 12, rapide: 14, max: 16 };
const GAB_MIN_PART = { lente: 0, croisiere: 0.4, rapide: 0.55, max: 0.65 };   // distance minimum (sinon freinage d'urgence)
function porteeDe(td, a = allureDe(td)) {
  if (a === "pas") return pasCases(td);
  if (!GAB_PORTEE[a]) return 0;
  let cap = 80, taux = 0.5;
  try { cap = game.settings.get(MOD, "gabaritCases"); taux = game.settings.get(MOD, "gabaritTaux"); } catch (e) {}
  const kmh = kmhDe(td);
  const kmhA = estBete(td) ? Math.round(kmh * ({ croisiere: 0.45, rapide: 1 }[a] ?? 1)) : kmhAllure(kmh, a);   // galop = pleine vitesse
  return Math.min(cap, Math.max(GAB_PLANCHER[a], Math.round(kmhA * taux)));
}
/* Distance minimum = la case juste au-delà de la portée de la vitesse inférieure (Lente : au-delà du « pas ») */
const minDe = (td, a = allureDe(td)) => {
  const i = listeAllures(td).indexOf(a); if (!GAB_PORTEE[a] || i < 2) return 0;
  return Math.min(porteeDe(td, a), porteeDe(td, listeAllures(td)[i - 1]) + 1);
};
const GAB_PENTE = { lente: 0.6, croisiere: 0.35, rapide: 0.2, max: 0.12 };
/* Les zones orange et rouge sont des zones de MANŒUVRE : on ralentit pour tourner, elles sont donc plus courtes que la verte */
const GAB_LONG_ORANGE = 0.6, GAB_LONG_ROUGE = 0.4;      // écart latéral « vert » par case parcourue
const GAB_ND = { orange: { lente: 8, croisiere: 10, rapide: 11, max: 12 }, rouge: { lente: 10, croisiere: 12, rapide: 13, max: 14 } };
function classeVehicule(td) {
  const n = (() => { try { return nomsVeh(td); } catch (e) { return `${td.name} ${td.actor?.name ?? ""}`; } })();
  const o = td.getFlag?.(MOD, "orient"), lg = Math.max(o?.w0 ?? td.width, o?.h0 ?? td.height), la = Math.min(o?.w0 ?? td.width, o?.h0 ?? td.height);
  if (estBete(td)) return { k: "bete", nom: "monture", m: 1.5, adj: -1 };
  if (/v[ée]lo|bicyclette|\bbike\b/i.test(n)) return { k: "velo", nom: "vélo", m: 2, adj: -2 };
  if (RX_OUVERT.test(n) || (la <= 1 && lg <= 2)) return { k: "deuxRoues", nom: "deux-roues", m: 1.5, adj: -1 };
  if (lg >= 4 || /camion|bus\b|autocar|char\b|tank|blind[ée]|semi|poids lourd|tracteur/i.test(n)) return { k: "gros", nom: "gros véhicule", m: 0.5, adj: 2 };
  return { k: "voiture", nom: "voiture", m: 1, adj: 0 };
}
const capVehicule = (td) => ((td.getFlag?.(MOD, "orient")?.angle ?? td.getFlag?.(MOD, "capBete") ?? 0) + 360) % 360;
/* Monture carrée (pas d'image orientée) : son « avant » = la direction de son dernier déplacement */
Hooks.on("moveToken", (td, movement, operation, user) => {
  try {
    if ((user?.id ?? user) !== game.user.id || !estBete(td) || td.getFlag(MOD, "orient")) return;
    const o = movement?.origin, d = movement?.destination; if (!o || !d) return;
    const cap = capDepuis(o.x, o.y, d.x, d.y); if (cap !== undefined && cap !== td.getFlag(MOD, "capBete")) td.setFlag(MOD, "capBete", cap);
  } catch (e) {}
});
/* zone d'un déplacement (en cases) relatif au cap : avant = fwd, côté = lat */
function zoneGabarit(td, fwd, lat, allure = allureDe(td)) {
  if (allure === "pas") {
    const L = Math.abs(lat), F = Math.abs(fwd);
    if (F < 0.5 && L < 0.5) return "vert";
    if (F > pasCases(td) + 0.5) return "loin";
    return L <= F + 0.51 ? "vert" : "hors";
  }
  if (!GAB_PORTEE[allure]) return null;
  const cl = classeVehicule(td), p = GAB_PENTE[allure] * cl.m, L = Math.abs(lat);
  if (fwd < 0.5) return L < 0.5 && fwd > -0.5 ? "vert" : "hors";
  if (fwd > porteeDe(td, allure) + 0.5) return "loin";
  if (L <= fwd * p + 0.01) return "vert";
  // zones de manœuvre : plus on s'écarte vers l'extérieur, moins on va loin (bord extérieur rentrant)
  const P = porteeDe(td, allure), fin = (lim) => fwd * p + (lim - fwd) / 2 + 0.51;
  if (L <= fwd * p * 1.75 + 0.51) return L <= fin(P * GAB_LONG_ORANGE) ? "orange" : "hors";
  if (L <= fwd * p * 2.5 + 0.51) return L <= fin(P * GAB_LONG_ROUGE) ? "rouge" : "hors";
  return "hors";
}
function ndManoeuvre(td, zone, allure = allureDe(td)) {
  const base = GAB_ND[zone]?.[allure]; if (base == null) return null;
  const ma = Number(td.actor?.system?.maneuver) || 0;
  return Math.max(4, base - ma);
}
function vecteursCap(cap) {
  const r = cap * Math.PI / 180;
  return { f: { x: Math.sin(r), y: -Math.cos(r) }, l: { x: Math.cos(r), y: Math.sin(r) } };
}
/* Dessin du gabarit devant le véhicule sélectionné (conducteur ou MJ), si l'allure n'est pas « arrêt » */
const _teGab = new Map();
function effacerGabarit(id) { const g = _teGab.get(id); if (g && !g.destroyed) g.destroy({ children: true }); _teGab.delete(id); }
function dessinerGabarit(tok) {
  try {
    const td = tok?.document;
    if (!td || tok.destroyed || !estConduit(td) || libreSur(td) || !tok.controlled || !td.isOwner || !game.settings.get(MOD, "gabarit")) return effacerGabarit(td?.id);
    const a = allureDe(td); if (!GAB_PORTEE[a] && a !== "pas") return effacerGabarit(td.id);
    const g = canvas.grid.size, cap = capVehicule(td), { f, l } = vecteursCap(cap);
    const cx = td.x + td.width * g / 2, cy = td.y + td.height * g / 2;
    const cle = `${cx},${cy},${cap},${a},${td.width},${td.height}`;
    const old = _teGab.get(td.id); if (old && !old.destroyed && old._cle === cle) return;
    effacerGabarit(td.id);
    const cont = new PIXI.Container(); cont.eventMode = "none"; cont._cle = cle;
    const gr = new PIXI.Graphics(); gr.eventMode = "none"; cont.addChild(gr);
    if (a === "pas") {
      const gp = new PIXI.Graphics(); cont.addChild(gp); const n = pasCases(td), { f, l } = vecteursCap(cap);
      const P = (k, j) => [cx + f.x * k * g + l.x * j * g, cy + f.y * k * g + l.y * j * g];
      for (const sg of [1, -1]) {
        const m = sg > 0 ? n : reculMax(td);
        const pts = [...P(0, -0.5), ...P(sg * (m + 0.5), -(m + 1)), ...P(sg * (m + 0.5), m + 1), ...P(0, 0.5)];
        if (V8()) gp.poly(pts).fill({ color: 0x3ddc84, alpha: 0.18 }).stroke({ width: 2, color: 0x3ddc84, alpha: 0.8 });
        else { gp.lineStyle(2, 0x3ddc84, 0.8); gp.beginFill(0x3ddc84, 0.18); gp.drawPolygon(pts); gp.endFill(); }
      }
      const t = new PIXI.Text(`Au pas : ${n} cases en avant, ${reculMax(td)} en arrière`, { fontFamily: "Signika, sans-serif", fontWeight: "700", fontSize: Math.max(10, g * 0.16), fill: 0xffffff, stroke: 0x000000, strokeThickness: 3 });
      t.anchor?.set?.(0.5, 0.5); const q = P(n + 1, 0); t.position.set(q[0], q[1]); cont.addChild(t);
    } else remplirGabarit(cont, td, cx, cy, cap, a);
    canvas.controls.addChild(cont); _teGab.set(td.id, cont);
  } catch (e) { console.warn("Torg-MJ | gabarit", e); }
}
/* Zones du gabarit, mesurées sur le CENTRE du véhicule : la case montre où le centre du véhicule peut aller */
const COUL_ZONE = { vert: 0x3ddc84, orange: 0xf39c12, rouge: 0xe74c3c };
function remplirGabarit(cont, td, cx, cy, cap, a, alpha = 1, kmax = porteeDe(td, a), deja = 0) {
  const g = canvas.grid.size, { f, l } = vecteursCap(cap), d = g * 0.42;
  const gr = new PIXI.Graphics(); gr.eventMode = "none"; gr.alpha = alpha; cont.addChild(gr);
  const p = GAB_PENTE[a] * classeVehicule(td).m;
  if (kmax >= 1) {
    const k0 = 0.5, k1 = kmax + 0.5;
    const P = (k, j) => [cx + f.x * k * g + l.x * j * g, cy + f.y * k * g + l.y * j * g];
    const wV = (k) => k * p + 0.5, wO = (k) => k * p * 1.75 + 1.01, wR = (k) => k * p * 2.5 + 1.01;
    const bande = (int, ext, sens, coul, al, kf = k1) => {       // bande entre deux bords, d'un côté (sens = ±1) ou centrée (int = null)
      if (kf <= k0) return;
      const pts = int ? [...P(k0, sens * int(k0)), ...P(kf, sens * int(kf)), ...P(kf, sens * ext(kf)), ...P(k0, sens * ext(k0))]
                      : [...P(k0, -ext(k0)), ...P(kf, -ext(kf)), ...P(kf, ext(kf)), ...P(k0, ext(k0))];
      if (V8()) gr.poly(pts).fill({ color: coul, alpha: al }).stroke({ width: 2, color: coul, alpha: 0.7 });
      else { gr.lineStyle(2, coul, 0.7); gr.beginFill(coul, al); gr.drawPolygon(pts); gr.endFill(); }
    };
    const PT = porteeDe(td, a);
    bande(null, wV, 0, COUL_ZONE.vert, 0.2);
    // orange / rouge : bord extérieur rentrant (plus on tourne serré, plus c'est court)
    const zoneManoeuvre = (int, ext, lim, coul) => {
      const fin = (k) => k * p + (lim - k) / 2 + 1.01;
      for (const sg of [-1, 1]) {
        const dedans = [], dehors = [];
        for (let k = k0; k <= k1 + 0.001; k += 0.25) {
          const a1 = int(k), b1 = Math.min(ext(k), fin(k));
          if (b1 <= a1) break;
          dedans.push(...P(k, sg * a1)); dehors.unshift(...P(k, sg * b1).reverse());
        }
        if (dedans.length < 4) continue;
        const pts = [...dedans]; for (let i = 0; i < dehors.length; i += 2) pts.push(dehors[i + 1], dehors[i]);
        if (V8()) gr.poly(pts).fill({ color: coul, alpha: 0.22 }).stroke({ width: 2, color: coul, alpha: 0.7 });
        else { gr.lineStyle(2, coul, 0.7); gr.beginFill(coul, 0.22); gr.drawPolygon(pts); gr.endFill(); }
      }
    };
    zoneManoeuvre(wV, wO, PT * GAB_LONG_ORANGE, COUL_ZONE.orange);
    zoneManoeuvre(wO, wR, PT * GAB_LONG_ROUGE, COUL_ZONE.rouge);
  }
  const lib = (txt, k, coul) => {
    const t = new PIXI.Text(txt, { fontFamily: "Signika, sans-serif", fontWeight: "700", fontSize: Math.max(10, g * 0.16), fill: coul, stroke: 0x000000, strokeThickness: 3 });
    t.anchor?.set?.(0.5, 0.5); t.alpha = alpha; t.position.set(cx + f.x * k * g + l.x * 3.5 * g, cy + f.y * k * g + l.y * 3.5 * g); cont.addChild(t);
  };
  if (minDe(td, a) - deja > 0) {
    // trait de DISTANCE MINIMUM : il faut le franchir ; s'arrêter avant = freinage d'urgence
    const m = minDe(td, a) - deja, L = Math.max(2, m * p * 2.5 + 1.2);
    const x1 = cx + f.x * m * g - l.x * L * g, y1 = cy + f.y * m * g - l.y * L * g, x2 = cx + f.x * m * g + l.x * L * g, y2 = cy + f.y * m * g + l.y * L * g;
    if (V8()) gr.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: 6, color: 0xffffff, alpha: 0.95 });
    else { gr.lineStyle(6, 0xffffff, 0.95); gr.moveTo(x1, y1); gr.lineTo(x2, y2); }
    lib(`Distance minimum : ${minDe(td, a)} cases (s'arrêter avant = freinage d'urgence)`, m + 0.6, 0xffffff);
  }
  if (kmax > 0) lib(`${nomAllure(td, a)} : ${porteeDe(td, a)} cases${deja ? ` (reste ${Math.round(kmax)})` : ""}`, kmax, 0xffffff);
}
const majGabarits = () => { for (const id of [..._teGab.keys()]) if (!canvas.tokens.get(id)?.controlled) effacerGabarit(id); for (const t of canvas.tokens.controlled) dessinerGabarit(t); };
Hooks.once("init", () => {
  game.settings.register(MOD, "gabaritCases", { name: "Gabarit : portée maximale (cases)", hint: "Plafond de distance par tour, quelle que soit la vitesse (adaptation jeu de rôle).", scope: "world", config: true, type: Number, default: 80, range: { min: 20, max: 200, step: 5 } });
  game.settings.register(MOD, "gabaritTaux", { name: "Gabarit : cases par km/h", hint: "0,5 = une voiture en Lente (40 km/h) fait 20 cases par tour. « Au pas », le véhicule fait 8 cases, comme un pion.", scope: "world", config: true, type: Number, default: 0.5, range: { min: 0.1, max: 2, step: 0.05 } });
  game.settings.register(MOD, "gabarit", { name: "Gabarit de trajectoire des véhicules", hint: "Affiche devant le véhicule sélectionné les zones verte (sans test), orange et rouge (test de pilotage) selon l'allure.", scope: "client", config: true, type: Boolean, default: true, onChange: () => majGabarits() });
});
Hooks.on("controlToken", () => setTimeout(majGabarits, 0));
Hooks.on("updateToken", (td) => { if (td.object?.controlled) setTimeout(() => dessinerGabarit(td.object), 50); });
Hooks.on("refreshToken", (tok) => { if (tok.controlled && _teGab.has(tok.id)) dessinerGabarit(tok); });
Hooks.on("canvasTearDown", () => { for (const id of [..._teGab.keys()]) effacerGabarit(id); });

/* Cap avant la manœuvre : le véhicule est tourné AVANT de bouger, on garde donc le cap d'origine */
const _teCapAvant = new Map();
Hooks.on("preUpdateToken", (td, changes, options) => {
  if (!options?.teOrient) return;
  const prev = _teCapAvant.get(td.id);
  if (!prev || Date.now() - prev.t > 4000) _teCapAvant.set(td.id, { cap: capVehicule(td), t: Date.now() });
});

/* ----- 73 b. Trajet planifié par un joueur (Actions multiples, Règles p.122) -----
   Le joueur trace son trajet avec des étapes (virages). Chaque tronçon est jugé sur le gabarit, par rapport au cap
   qu'a le véhicule à ce moment-là. S'il y a des tronçons orange ou rouges : UN seul jet de pilotage pour tout le trajet,
   −2 par test en plus (Actions multiples), comparé au ND de chaque zone, dans l'ordre. Le véhicule avance tronçon par
   tronçon ; au premier échec, le MJ reprend la main (tout droit, dérapage, placement, arrêt). */
function planTrajetJoueur(td, movement) {
  if (!canvas.ready || td.parent !== canvas.scene || td._tePlan) return;
  if (!estConduit(td) || td._teLibre || td._tePercuEnCours || _teReorient.has(td.id)) return;
  if (allureDe(td) === "pas" && !game.user.isGM) {
    const g = td.parent.grid.size, w = [{ x: td.x, y: td.y }, ...[...(movement.passed?.waypoints ?? []), ...(movement.pending?.waypoints ?? [])].filter(p => p && Number.isFinite(p.x))];
    if (w.length < 2 && movement.destination) w.push(movement.destination);
    let lg = 0, recul = 0, cap = _teCapAvant.get(td.id)?.cap ?? capVehicule(td);
    for (let i = 1; i < w.length; i++) {
      const dx = (w[i].x - w[i - 1].x) / g, dy = (w[i].y - w[i - 1].y) / g;
      lg += Math.max(Math.abs(dx), Math.abs(dy));
      const { f, l } = vecteursCap(cap), fwd = dx * f.x + dy * f.y, lat = dx * l.x + dy * l.y;
      if (fwd < 0) recul += Math.max(Math.abs(dx), Math.abs(dy));
      if (recul > reculMax(td) + 0.5) { ui.notifications.warn(`${td.name} : marche arrière limitée à ${reculMax(td)} cases.`); return false; }
      if (Math.abs(lat) > Math.abs(fwd) + 0.51) { ui.notifications.warn(`${td.name} est au pas : il avance ou recule (en biais s'il veut), mais pas de côté.`); return false; }
      const c = capDepuis(w[i - 1].x, w[i - 1].y, w[i].x, w[i].y);
      if (c != null) cap = fwd >= 0 ? c : (c + 180) % 360;
    }
    if (lg > pasCases(td) + 0.5) { ui.notifications.warn(`${td.name} est au pas : ${pasCases(td)} cases maximum par tour (trajet de ${Math.round(lg)}).`); return false; }
    return;
  }
  if (game.user.isGM) return;                    // le MJ déplace toujours librement (pour faire tester, il passe par « Planifier le trajet »)
  const a = allureDe(td); if (!GAB_PORTEE[a]) return;
  const wps = [...(movement.passed?.waypoints ?? []), ...(movement.pending?.waypoints ?? [])].filter(p => p && Number.isFinite(p.x));
  if (!wps.length && movement.destination) wps.push(movement.destination);
  const g = td.parent.grid.size;
  const pts = [{ x: td.x + td.width * g / 2, y: td.y + td.height * g / 2 }, ...wps.map(p => ({ x: p.x + (p.width ?? td.width) * g / 2, y: p.y + (p.height ?? td.height) * g / 2 }))];
  if (pts.length < 2) return;
  const prev = _teCapAvant.get(td.id);
  const cap0 = prev && Date.now() - prev.t < 15000 ? prev.cap : capVehicule(td);
  const plan = jugerTrajet(td, pts, cap0, a);
  if (!plan.troncons.some(t => t.test) && !plan.loin && !plan.court) return;          // tout en vert : il roule normalement
  _teCapAvant.delete(td.id);
  envoyerPlan(td, pts, cap0);
  ui.notifications.info(plan.court ? `${td.name} : trajet trop court pour l'allure (minimum ${minDe(td, a)} cases) : freinage d'urgence ou distance minimum, le MJ tranche.` : `${td.name} : trajet avec ${plan.troncons.filter(t => t.test).length} manœuvre(s) à risque, le MJ fait lancer le test.`);
  return false;
}
function jugerTrajet(td, pts, cap0, a = allureDe(td)) {
  const g = td.parent.grid.size, troncons = [];
  let cap = cap0, long = 0, recul = 0;
  for (let i = 1; i < pts.length; i++) {
    const { f, l } = vecteursCap(cap);
    const dx = (pts[i].x - pts[i - 1].x) / g, dy = (pts[i].y - pts[i - 1].y) / g;
    if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) continue;
    const fwd = dx * f.x + dy * f.y, lat = dx * l.x + dy * l.y;
    let zone = zoneGabarit(td, fwd, lat, a);
    if (zone === "loin") zone = Math.abs(lat) <= fwd * GAB_PENTE[a] * classeVehicule(td).m + 0.01 ? "vert" : "orange";   // la longueur est jugée sur tout le trajet
    const test = zone === "orange" || zone === "rouge" || zone === "hors";
    const nd = test ? (ndManoeuvre(td, zone === "orange" ? "orange" : "rouge", a) + (zone === "hors" ? 2 : 0)) : null;
    const recule = a === "pas" && fwd < -0.01;
    troncons.push({ de: pts[i - 1], vers: pts[i], cap, zone, test, nd, len: Math.hypot(dx, dy), recule });
    long += Math.hypot(dx, dy); if (recule) recul += Math.hypot(dx, dy);
    if (!recule) cap = capDepuis(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) ?? cap;
  }
  return { troncons, loin: long > porteeDe(td, a) + 0.5, court: long < minDe(td, a) - 0.5, long, capFin: cap, recul };
}
async function arriveA(td, c, delai = 8000) {
  const g = td.parent.grid.size, t0 = Date.now();
  await new Promise(r => setTimeout(r, 150));
  while (Date.now() - t0 < delai) {
    const cx = td.x + td.width * g / 2, cy = td.y + td.height * g / 2;
    if (Math.hypot(cx - c.x, cy - c.y) < g * 0.5 && !td.object?.animationContexts?.size && !_teReorient.has(td.id)) return true;
    if (td._tePercuEnCours) return false;
    await new Promise(r => setTimeout(r, 120));
  }
  return false;
}
async function rouler(td, c) {
  const g = td.parent.grid.size, snap = (v) => Math.round(v / (g / 2)) * (g / 2);
  try { await td.move([{ x: snap(c.x - td.width * g / 2), y: snap(c.y - td.height * g / 2) }]); } catch (e) {}
  return arriveA(td, c);
}
/* Un seul jet du conducteur ; le MJ voit le total et peut le corriger */
async function totalConduite(vd, titre, nds = []) {
  const multi = nds.length;
  const c = conducteurDe(vd), comp = competenceConduite(vd);
  let total = null, mishap = false, regle = null, ma = 0;
  if (c) {
    const att = attendreJetConduite(c.actor, comp);
    let lance = true;
    if (c.user) {
      game.socket.emit(CANAL, { type: "jetConduite", userId: c.user.id, actorUuid: c.actor.uuid, comp, titre, multi });
      ui.notifications.info(`${c.user.name} lance le test de ${NOM_COMP[comp]} de ${c.actor.name}${multi > 1 ? ` (Actions multiples : ${multi})` : ""}…`);
    } else {
      lance = await foundry.applications.api.DialogV2.confirm({ window: { title: titre },
        content: `<p>Le conducteur est <b>${c.actor.name}</b> (sans joueur connecté). Lancer son test de <b>${NOM_COMP[comp]}</b> ?</p>${multi > 1 ? `<p>⚠️ Règle <b>Actions multiples sur ${multi}</b> dans la fenêtre du jet.</p>` : ""}`,
        yes: { label: "Lancer le test", icon: "fa-solid fa-dice-d20" }, no: { label: "Saisir le total" } });
      if (lance) c.actor.rollSkill(comp);
    }
    if (lance) { const sm = await att; if (sm) { total = Number(sm.skillValue || 0) + Number(sm.bonus || 0) + Number(sm.modifiers || 0); mishap = Number(sm.rollTotal) === 1; regle = Number(sm.multiModifier) || 0; ma = Number(sm.maneuverModifier) || 0; } }
  }
  const r = await foundry.applications.api.DialogV2.wait({
    window: { title: `${titre} : total`, icon: "fa-solid fa-dice-d20" },
    content: `<div class="te-aura-form"><p>${total != null ? `Total du test : <b>${total}</b>${mishap ? " — <b>échec critique (1 au dé)</b> : la première manœuvre est ratée !" : ""}` : "Pas de jet reçu : indique le total."}</p>
      ${(() => {
        if (!nds.length) return "";
        const attendu = (multi - 1) * 2, deja = regle == null ? 0 : -regle, reste = attendu - deja;
        const ndE = (n) => n + reste + ma;
        const info = multi > 1 ? `<p>Actions multiples : <b>−${attendu}</b> attendu ; ${regle == null ? "jet saisi à la main" : deja ? `réglé dans le jet (−${deja})` : "<b>pas réglé dans le jet</b>"}${reste ? `, donc ${reste > 0 ? "+" : ""}${reste} aux ND` : ""}.</p>` : "";
        return info + `<p>À battre : ${nds.map((n, i) => `manœuvre ${i + 1} <b>ND ${ndE(n)}</b>${total != null ? (!(mishap && i === 0) && total >= ndE(n) ? " ✅" : " ❌") : ""}`).join(" · ")}</p>`;
      })()}
      <p class="te-note">Le journal de combat compare au ND 10 par défaut du système : ici, ce sont les ND des manœuvres qui comptent.</p>
      <label>Total (corrigeable) <input type="number" name="t" value="${total ?? 10}" style="width:5em"></label></div>`,
    buttons: [{ action: "ok", label: "Valider", icon: "fa-solid fa-check", default: true, callback: (ev, b) => ({ total: Number(b.form.elements.t.value) || 0, mishap, ajust: ((multi - 1) * 2 - (regle == null ? 0 : -regle)) + ma }) },
              { action: "non", label: "Annuler", icon: "fa-solid fa-xmark" }],
    rejectClose: false
  });
  return r && r !== "non" ? r : null;
}
function envoyerPlan(td, pts, cap0) {
  const msg = { type: "planTrajet", tokenUuid: td.uuid, pts, cap0, userName: game.user.name };
  if (game.user.isGM) setTimeout(() => executerPlan(msg), 0); else game.socket.emit(CANAL, msg);
}
async function executerPlan(msg) {
  const td = await fromUuid(msg.tokenUuid); if (!td?.object) return;
  td._tePlan = true;
  try { return await executerPlanSuite(td, msg); } finally { td._tePlan = false; }
}
async function executerPlanSuite(td, msg) {
  const a = allureDe(td), plan = jugerTrajet(td, msg.pts, msg.cap0, a);
  const tests = plan.troncons.filter(t => t.test), n = tests.length, malus = Math.max(0, n - 1) * 2;
  const NOMZ = { vert: "🟢 verte", orange: "🟠 orange", rouge: "🔴 rouge", hors: "⛔ hors gabarit" };
  if (!n && !plan.loin && !plan.court) { for (const t of plan.troncons) if (!(await rouler(td, t.vers))) return; return; }
  const lignes = plan.troncons.map((t, i) => `<li>Tronçon ${i + 1} : ${NOMZ[t.zone] ?? t.zone}${t.test ? ` — ND ${t.nd}${malus ? ` → <b>ND ${t.nd + malus}</b> avec les Actions multiples` : ""}` : ""}</li>`).join("");
  const choix = await foundry.applications.api.DialogV2.wait({
    window: { title: `${td.name} : trajet planifié`, icon: "fa-solid fa-route" }, position: { width: 520 },
    content: `<p><b>${msg.userName}</b> a planifié le trajet de <b>${td.name}</b> (allure ${nomAllure(td, a)}, ${classeVehicule(td).nom}, Maniabilité ${Number(td.actor?.system?.maneuver) || 0}) :</p><ul>${lignes}</ul>
      ${n ? `<p><b>${n} manœuvre(s)</b> : un seul jet de pilotage${n > 1 ? ` en <b>Actions multiples : ${n}</b> (−${malus}). Le joueur est prévenu de régler « Actions multiples » sur ${n} dans son jet ; s'il l'oublie, le malus est ajouté aux ND` : ""}, comparé à chaque ND dans l'ordre.</p>` : ""}
      ${plan.loin ? `<p>⚠️ Trajet de ${Math.round(plan.long)} cases : plus long que la portée de l'allure (${porteeDe(td, a)}).</p>` : ""}
      ${plan.court ? `<p>⚠️ Trajet de ${Math.round(plan.long)} cases : <b>moins que la distance minimum</b> (${minDe(td, a)} cases en ${nomAllure(td, a)}). Pour s'arrêter là : <b>${nomFrein(td)}</b> (action gratuite, test ND ${ND_FREIN[a]}, −2 ${estBete(td) ? "allures" : "crans"}). Sinon il prolonge tout droit.</p>` : ""}
      <p class="te-note">Au premier échec, tu reprends la main : tout droit, dérapage, placement libre ou arrêt.</p>`,
    buttons: [...(n ? [{ action: "jet", label: "Faire lancer le test", icon: "fa-solid fa-dice-d20", default: true }] : []),
              { action: "libre", label: n ? "Laisser passer sans test" : "Laisser rouler", icon: "fa-solid fa-check", default: !n },
              { action: "non", label: "Refuser le trajet", icon: "fa-solid fa-xmark" }],
    rejectClose: false
  });
  if (!choix || choix === "non") return;
  let jet = null;
  if (choix === "jet") { jet = await totalConduite(td, `${td.name} : manœuvres`, tests.map(t => t.nd)); if (!jet) return; }
  const res = [];
  let k = 0;
  for (const t of plan.troncons) {
    if (t.test && jet) {
      const ndE = t.nd + (jet.ajust ?? malus), ok = !(jet.mishap && k === 0) && jet.total >= ndE; k++;
      res.push(`Manœuvre ${k} (${NOMZ[t.zone]}) : ${jet.total} contre ND ${ndE}${ndE !== t.nd ? ` (${t.nd} ${ndE > t.nd ? "+" : "−"} ${Math.abs(ndE - t.nd)})` : ""} → <b>${ok ? "réussie" : "ratée"}</b>`);
      if (!ok) {
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }), content: `<div class="te-percussion"><h3><i class="fa-solid fa-route"></i> ${td.name} : manœuvre ratée !</h3><p>${res.join("<br>")}</p><p>Le MJ reprend la main.</p></div>` });
        return reprendreMain(td, t);
      }
    }
    if (!(await rouler(td, t.vers))) { if (res.length) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }), content: `<div class="te-percussion"><h3><i class="fa-solid fa-route"></i> ${td.name}</h3><p>${res.join("<br>")}</p><p>Trajet interrompu (obstacle).</p></div>` }); return; }
  }
  if (res.length) await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }), content: `<div class="te-percussion"><h3><i class="fa-solid fa-route"></i> ${td.name} passe ses manœuvres</h3><p>${res.join("<br>")}</p></div>` });
  if (plan.court) await distanceMinimum(td, plan, a);
}
/* Trajet plus court que la distance minimum de l'allure : freinage d'urgence (Croisière) ou il prolonge tout droit */
async function distanceMinimum(td, plan, a) {
  let c = "prolonger";
  if (ND_FREIN[a]) c = await foundry.applications.api.DialogV2.wait({
    window: { title: `${td.name} : distance minimum`, icon: "fa-solid fa-hand" },
    content: `<p>${td.name} n'a parcouru que ${Math.round(plan.long)} case(s) sur ${minDe(td, a)} minimum (${nomAllure(td, a)}).</p>`,
    buttons: [{ action: "frein", label: `${nomFrein(td).replace(/^./, c => c.toUpperCase())} (gratuit, ND ${ND_FREIN[a]})`, icon: "fa-solid fa-hand", default: true },
              { action: "prolonger", label: `Prolonger tout droit (${minDe(td, a)} cases)`, icon: "fa-solid fa-arrow-up" },
              { action: "rien", label: "Laisser là", icon: "fa-solid fa-check" }],
    rejectClose: false
  });
  if (c === "frein") return freinageUrgence(td);
  if (c !== "prolonger") return;
  const g = td.parent.grid.size, { f } = vecteursCap(plan.capFin), reste = minDe(td, a) - plan.long;
  const cx = td.x + td.width * g / 2, cy = td.y + td.height * g / 2;
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ token: td }), content: `<p>🚗 <b>${td.name}</b> est lancé : il parcourt au moins ${minDe(td, a)} cases (${nomAllure(td, a)}).</p>` });
  return rouler(td, { x: cx + f.x * reste * g, y: cy + f.y * reste * g });
}
async function reprendreMain(td, t) {
  const g = td.parent.grid.size, { f } = vecteursCap(t.cap);
  const c = await foundry.applications.api.DialogV2.wait({
    window: { title: `${td.name} : manœuvre ratée`, icon: "fa-solid fa-car-burst" },
    content: `<p>Le conducteur rate sa manœuvre. Que se passe-t-il ?</p>`,
    buttons: [{ action: "droit", label: "Il continue tout droit", icon: "fa-solid fa-arrow-up", default: true },
              { action: "derapage", label: "Dérapage (Collision)", icon: "fa-solid fa-person-falling-burst" },
              { action: "placer", label: "Je le place moi-même", icon: "fa-solid fa-hand-pointer" },
              { action: "stop", label: "Il s'arrête là", icon: "fa-solid fa-stop" }],
    rejectClose: false
  });
  if (c === "droit") return rouler(td, { x: t.de.x + f.x * t.len * g, y: t.de.y + f.y * t.len * g });
  if (c === "derapage") return testCollision(td.object, "un dérapage");
  if (c === "placer") return placerDansZone(td, 0, true);
}
Hooks.once("ready", () => game.socket.on(CANAL, (msg) => { if (msg?.type === "planTrajet" && estResponsable()) executerPlan(msg); }));

/* ----- 73 c. Planifier le trajet à la souris : clic gauche = étape, clic droit = retirer, Entrée = valider, Échap = annuler -----
   Le gabarit se redessine depuis chaque étape, dans le nouveau sens du véhicule ; chaque tronçon est coloré
   selon sa zone, avec son ND (Actions multiples compris). À la validation : jet unique, puis le véhicule roule. */
const _tePlanif = { actif: false };
function finPlanif() {
  const P = _tePlanif; if (!P.actif) return;
  P.actif = false;
  try { P.cont?.destroy({ children: true }); } catch (e) {}
  P.panel?.remove();
  document.removeEventListener("pointerdown", P.onDown, true);
  document.removeEventListener("contextmenu", P.onCtx, true);
  document.removeEventListener("pointermove", P.onMove, true);
  document.removeEventListener("keydown", P.onKey, true);
  majGabarits();
}
function versCarte(ev) {
  try { return canvas.canvasCoordinatesFromClient({ x: ev.clientX, y: ev.clientY }); } catch (e) {}
  return canvas.stage.toLocal({ x: ev.clientX, y: ev.clientY });
}
function demarrerPlanif(td) {
  finPlanif();
  const a = allureDe(td);
  if (!GAB_PORTEE[a] && a !== "pas") return ui.notifications.info(`${td.name} est à l'arrêt : passe d'abord une vitesse.`);
  const g = td.parent.grid.size;
  effacerGabarit(td.id);
  const P = Object.assign(_tePlanif, { actif: true, td, a, g, cap0: capVehicule(td), pts: [{ x: td.x + td.width * g / 2, y: td.y + td.height * g / 2 }], survol: null });
  P.cont = new PIXI.Container(); P.cont.eventMode = "none"; canvas.controls.addChild(P.cont);
  P.panel = document.createElement("div"); P.panel.id = "te-planif";
  P.panel.style.cssText = "position:fixed;top:70px;left:50%;transform:translateX(-50%);z-index:100;background:rgba(20,20,24,.92);color:#eee;border:1px solid #f39c12;border-radius:8px;padding:8px 12px;font-size:13px;max-width:560px;box-shadow:0 2px 10px #000";
  document.body.append(P.panel);
  const caler = (p) => { const der = P.pts.at(-1); return { x: der.x + Math.round((p.x - der.x) / g) * g, y: der.y + Math.round((p.y - der.y) / g) * g }; };
  P.onDown = (ev) => {
    if (ev.target !== canvas.app?.view) return;
    ev.stopPropagation(); ev.preventDefault();
    if (ev.button === 2) { if (P.pts.length > 1) P.pts.pop(); return dessinerPlanif(); }
    if (ev.button !== 0) return;
    const q = caler(versCarte(ev)), der = P.pts.at(-1);
    if (Math.hypot(q.x - der.x, q.y - der.y) < g / 2) return;
    const essai = jugerTrajet(P.td, [...P.pts, q], P.cap0, P.a);
    if (["hors"].includes(essai.troncons.at(-1)?.zone)) return ui.notifications.warn("Hors gabarit : le véhicule ne peut pas tourner aussi serré à cette vitesse.");
    if (P.a === "pas" && essai.recul > reculMax(P.td) + 0.5) return ui.notifications.warn(`Marche arrière limitée à ${reculMax(P.td)} cases.`);
    if (essai.long > porteeDe(P.td, P.a) + 0.5) return ui.notifications.warn(`Portée atteinte : ${porteeDe(P.td, P.a)} cases en ${nomAllure(P.td, P.a)} (il reste ${Math.max(0, Math.round(porteeDe(P.td, P.a) - jugerTrajet(P.td, P.pts, P.cap0, P.a).long))}).`);
    P.pts.push(q); dessinerPlanif();
  };
  P.onCtx = (ev) => { if (ev.target === canvas.app?.view) { ev.preventDefault(); ev.stopPropagation(); } };
  P.onMove = (ev) => {
    if (ev.target !== canvas.app?.view) return;
    const q = caler(versCarte(ev));
    if (P.survol && P.survol.x === q.x && P.survol.y === q.y) return;
    P.survol = q; dessinerPlanif();
  };
  P.onKey = (ev) => {
    if (ev.key === "Escape") { ev.stopPropagation(); ev.preventDefault(); finPlanif(); }
    else if (ev.key === "Enter") { ev.stopPropagation(); ev.preventDefault(); validerPlanif(); }
    else if (ev.key === "Backspace" && !/input|textarea/i.test(ev.target?.tagName ?? "")) { ev.stopPropagation(); ev.preventDefault(); if (P.pts.length > 1) P.pts.pop(); dessinerPlanif(); }
  };
  document.addEventListener("pointerdown", P.onDown, true);
  document.addEventListener("contextmenu", P.onCtx, true);
  document.addEventListener("pointermove", P.onMove, true);
  document.addEventListener("keydown", P.onKey, true);
  dessinerPlanif();
}
function validerPlanif() {
  const P = _tePlanif; if (!P.actif) return;
  const { td, pts, cap0 } = P;
  finPlanif();
  if (pts.length < 2) return;
  envoyerPlan(td, pts, cap0);
  if (!game.user.isGM) ui.notifications.info(`${td.name} : trajet envoyé au MJ.`);
}
function dessinerPlanif() {
  const P = _tePlanif; if (!P.actif) return;
  const { td, a, g } = P;
  for (const c of [...P.cont.children]) c.destroy({ children: true });
  const plan = jugerTrajet(td, P.pts, P.cap0, a);
  const n = plan.troncons.filter(t => t.test).length, malus = Math.max(0, n - 1) * 2;
  const der = P.pts.at(-1), capFin = P.pts.length > 1 ? plan.capFin : P.cap0;
  const reste = Math.max(0, porteeDe(td, a) - plan.long);
  if (a === "pas") dessinerEventailsPas(P.cont, td, der.x, der.y, capFin, Math.floor(reste + 0.01), Math.floor(Math.min(reste, reculMax(td) - plan.recul) + 0.01));
  else remplirGabarit(P.cont, td, der.x, der.y, capFin, a, 0.85, Math.floor(reste + 0.01), plan.long);
  const gr = new PIXI.Graphics(); P.cont.addChild(gr);
  const o = td.getFlag(MOD, "orient"), lg = Math.max(o?.w0 ?? td.width, o?.h0 ?? td.height), la = Math.min(o?.w0 ?? td.width, o?.h0 ?? td.height);
  const silhouette = (c, cap, coul) => {   // contour du véhicule à cette étape
    const { f, l } = vecteursCap(cap), A = lg * g / 2, B = la * g / 2;
    const pts = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => ({ x: c.x + f.x * A * u + l.x * B * v, y: c.y + f.y * A * u + l.y * B * v }));
    if (V8()) gr.poly(pts.flatMap(p => [p.x, p.y])).stroke({ width: 2, color: coul, alpha: 0.9 });
    else { gr.lineStyle(2, coul, 0.9); gr.drawPolygon(pts.flatMap(p => [p.x, p.y])); }
  };
  const fleche = (de, vers, coul, larg = 6) => {
    if (V8()) gr.moveTo(de.x, de.y).lineTo(vers.x, vers.y).stroke({ width: larg, color: coul, alpha: 0.95 });
    else { gr.lineStyle(larg, coul, 0.95); gr.moveTo(de.x, de.y); gr.lineTo(vers.x, vers.y); }
    const ang = Math.atan2(vers.y - de.y, vers.x - de.x), t = g * 0.35;
    const p1 = { x: vers.x - Math.cos(ang - 0.5) * t, y: vers.y - Math.sin(ang - 0.5) * t }, p2 = { x: vers.x - Math.cos(ang + 0.5) * t, y: vers.y - Math.sin(ang + 0.5) * t };
    if (V8()) gr.poly([vers.x, vers.y, p1.x, p1.y, p2.x, p2.y]).fill({ color: coul, alpha: 0.95 });
    else { gr.beginFill(coul, 0.95); gr.drawPolygon([vers.x, vers.y, p1.x, p1.y, p2.x, p2.y]); gr.endFill(); }
  };
  const COUL = { ...COUL_ZONE, hors: 0x8e44ad };
  plan.troncons.forEach((t, i) => {
    fleche(t.de, t.vers, COUL[t.zone] ?? 0xffffff);
    silhouette(t.vers, capDepuis(t.de.x, t.de.y, t.vers.x, t.vers.y) ?? t.cap, COUL[t.zone] ?? 0xffffff);
    if (t.test) {
      const tx = new PIXI.Text(`ND ${t.nd}`, { fontFamily: "Signika, sans-serif", fontWeight: "700", fontSize: Math.max(12, g * 0.22), fill: 0xffffff, stroke: 0x000000, strokeThickness: 4 });
      tx.anchor?.set?.(0.5, 0.5); tx.position.set((t.de.x + t.vers.x) / 2, (t.de.y + t.vers.y) / 2 - g * 0.3); P.cont.addChild(tx);
    }
  });
  // aperçu du prochain tronçon sous la souris
  if (P.survol && Math.hypot(P.survol.x - der.x, P.survol.y - der.y) >= g / 2) {
    const e2 = jugerTrajet(td, [...P.pts, P.survol], P.cap0, a), p2 = e2.troncons.at(-1);
    if (p2) fleche(der, P.survol, e2.long > porteeDe(td, a) + 0.5 ? 0x777777 : (COUL[p2.zone] ?? 0xffffff), 3);
  }
  const NOMZ = { vert: "🟢", orange: "🟠", rouge: "🔴", hors: "⛔" };
  const liste = plan.troncons.map((t, i) => `${NOMZ[t.zone] ?? "·"}${t.test ? ` ND ${t.nd}` : ""}`).join(" → ") || "—";
  P.panel.innerHTML = `<b><i class="fa-solid fa-route"></i> Trajet de ${td.name}</b> (${nomAllure(td, a)}, ${Math.round(plan.long)}/${porteeDe(td, a)} cases${minDe(td, a) ? `, minimum ${minDe(td, a)}` : ""})<br>
    ${liste}<br>
    ${n ? `<b>${n} manœuvre(s)</b> : un seul jet${n > 1 ? `, <b>Actions multiples : ${n}</b> (à régler dans le jet, −${malus})` : ""}.` : "Aucune manœuvre à risque."}
    ${plan.court && P.pts.length > 1 ? `<br>⚠️ Moins que le minimum : freinage d'urgence ou il prolonge.` : ""}${plan.loin ? `<br>⚠️ Plus long que la portée de l'allure.` : ""}
    <div style="margin-top:6px;display:flex;gap:6px;justify-content:center">
      <button type="button" data-a="ok" style="width:auto"><i class="fa-solid fa-check"></i> Valider (Entrée)</button>
      <button type="button" data-a="retour" style="width:auto"><i class="fa-solid fa-rotate-left"></i> Retirer (clic droit)</button>
      <button type="button" data-a="non" style="width:auto"><i class="fa-solid fa-xmark"></i> Annuler (Échap)</button></div>
    <small>Clic gauche sur la carte : ajouter une étape (virage).</small>`;
  P.panel.querySelector('[data-a="ok"]').onclick = () => validerPlanif();
  P.panel.querySelector('[data-a="non"]').onclick = () => finPlanif();
  P.panel.querySelector('[data-a="retour"]').onclick = () => { if (P.pts.length > 1) P.pts.pop(); dessinerPlanif(); };
}
globalThis.TorgPlanifierTrajet = demarrerPlanif;
Hooks.on("canvasTearDown", () => finPlanif());

/* ===== 74. Molette sur un véhicule : Maj/Ctrl + molette = un huitième de tour (molette vers le haut = sens des aiguilles d'une montre)
   On prend la main avant Foundry : sinon Ctrl + molette change la TAILLE du jeton et Maj + molette tourne par 15°,
   et le véhicule se déformait ou se décalait. Le centre reste fixe. */
const _teMolette = new Map();
window.addEventListener("wheel", (ev) => {
  try {
    // Maj + molette = huitième de tour ; Ctrl + molette reste « taille » (réglage du module), Alt = débord
    if (!ev.shiftKey || ev.altKey || !canvas?.ready || document.elementFromPoint(ev.clientX, ev.clientY)?.id !== "board") return;
    if (!actif("orientation")) return;
    let toks = canvas.tokens.controlled.filter(t => estRect(t.document) && t.document.isOwner);
    if (!toks.length) { const h = canvas.tokens.hover; if (h && estRect(h.document) && h.document.isOwner) toks = [h]; }
    if (!toks.length) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); ev.stopPropagation();
    // une molette « douce » envoie plusieurs petits événements par cran : on additionne le défilement
    // et on compte un huitième de tour par cran (≈100 px), jamais un par événement
    const dy = ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 100 : 1);
    for (const t of toks) {
      const td = t.document, e = _teMolette.get(td.id) ?? { s: 0, h: null };
      e.s += dy; clearTimeout(e.h);
      e.h = setTimeout(async () => {
        _teMolette.delete(td.id);
        const crans = Math.max(1, Math.round(Math.abs(e.s) / 100)), pas = (e.s < 0 ? 45 : -45) * Math.min(crans, 7);
        const a = td.getFlag(MOD, "orient")?.angle ?? 0;
        try { await orienter(td, a + pas); } catch (er) { console.warn("Torg-MJ | molette", er); }
      }, 220);
      _teMolette.set(td.id, e);
    }
  } catch (e) {}
}, { capture: true, passive: false });

/* Réparation unique : véhicules déformés par l'ancien Ctrl + molette → taille du prototype (fiche) */
Hooks.once("ready", () => setTimeout(async () => {
  try {
    if (!estMJActif() || game.settings.get(MOD, "repTaille124")) return;
    for (const sc of game.scenes) for (const td of sc.tokens) {
      const f = td.getFlag(MOD, "orient"); if (!f || !estVehicule(td)) continue;
      const pt = td.actor?.prototypeToken; if (!pt) continue;
      const [a, b] = [Math.min(pt.width, pt.height), Math.max(pt.width, pt.height)], [c, d] = [Math.min(f.w0, f.h0), Math.max(f.w0, f.h0)];
      if (Math.abs(a - c) < 0.01 && Math.abs(b - d) < 0.01) continue;
      const portrait = (f.h0 ?? 1) >= (f.w0 ?? 1);
      await td.update({ [`flags.${MOD}.orient.w0`]: portrait ? a : b, [`flags.${MOD}.orient.h0`]: portrait ? b : a }, { teOrient: true });
      if (sc.id === canvas.scene?.id) try { await orienter(td, f.angle ?? 0); } catch (e) {}
      else { const swap = ((f.angle ?? 0) - ((f.angle ?? 0) % 90)) % 180 !== 0, w = swap ? (portrait ? b : a) : (portrait ? a : b), h = swap ? (portrait ? a : b) : (portrait ? b : a);
        const g = sc.grid.size, cx = td.x + td.width * g / 2, cy = td.y + td.height * g / 2;
        await td.update({ width: w, height: h, x: cx - w * g / 2, y: cy - h * g / 2 }, { teOrient: true }); }
      console.log(`Torg-MJ | ${td.name} (${sc.name}) : taille remise à celle de la fiche (${a}×${b})`);
    }
    await game.settings.set(MOD, "repTaille124", true);
  } catch (e) { console.warn("Torg-MJ | réparation des tailles", e); }
}, 4000));
Hooks.once("init", () => game.settings.register(MOD, "repTaille124", { scope: "world", config: false, type: Boolean, default: false }));

/* ===== 75. Trouver un jeton : clic sur la pastille d'un joueur (barre des scènes, en haut à gauche) =====
   La carte se centre sur le jeton de ce joueur dans cette scène (en l'ouvrant au besoin) et un signal le montre.
   Pour un joueur : sa propre pastille le ramène à son jeton (il le sélectionne au passage). */
function jetonsDuJoueur(user, sc) {
  const perso = user.character;
  let t = perso ? sc.tokens.filter(td => td.actorId === perso.id) : [];
  if (!t.length) t = sc.tokens.filter(td => td.actor?.type === "stormknight" && td.actor?.testUserPermission(user, "OWNER"));
  if (!t.length) t = sc.tokens.filter(td => !td.actor?.hasPlayerOwner ? false : td.testUserPermission(user, "OWNER"));
  return t;
}
async function trouverJetonDe(user, sceneId) {
  const sc = game.scenes.get(sceneId) ?? canvas.scene; if (!sc || !user) return;
  const toks = jetonsDuJoueur(user, sc);
  if (!toks.length) return ui.notifications.info(`${user.name} n'a pas de jeton dans « ${sc.name} ».`);
  if (sc.id !== canvas.scene?.id) { if (!game.user.isGM && !sc.testUserPermission(game.user, "LIMITED")) return; await sc.view(); await new Promise(r => setTimeout(r, 600)); }
  // plusieurs jetons : on passe au suivant à chaque clic
  const cle = `${user.id}-${sc.id}`; trouverJetonDe._i = trouverJetonDe._i ?? {};
  const i = ((trouverJetonDe._i[cle] ?? -1) + 1) % toks.length; trouverJetonDe._i[cle] = i;
  const td = toks[i], tok = td.object;
  if (!tok) return;
  if (!game.user.isGM && !tok.visible) return ui.notifications.info(`Le jeton de ${user.name} n'est pas visible d'ici.`);
  await canvas.animatePan({ x: tok.center.x, y: tok.center.y, scale: Math.max(canvas.stage.scale.x, 0.8), duration: 400 });
  if (td.isOwner && (game.user.isGM || user.id === game.user.id)) tok.control({ releaseOthers: true });
  try { canvas.ping(tok.center, { style: "pulse" }); } catch (e) {}
}
document.addEventListener("click", (ev) => {
  const b = ev.target?.closest?.("#scene-navigation .scene-player");
  if (!b) return;
  const nom = b.getAttribute("aria-label") ?? b.dataset.tooltip ?? "";
  const user = game.users?.find(u => u.name === nom) ?? game.users?.get(b.dataset.userId);
  if (!user || user.isGM) return;
  ev.preventDefault(); ev.stopPropagation();
  const sceneId = b.closest("[data-scene-id]")?.dataset.sceneId;
  trouverJetonDe(user, sceneId);
}, true);
/* infobulle sur les pastilles */
Hooks.on("renderSceneNavigation", (app, html) => {
  const el = html instanceof HTMLElement ? html : html?.[0] ?? document.getElementById("scene-navigation");
  el?.querySelectorAll(".scene-player").forEach(b => {
    const u = game.users.find(x => x.name === b.getAttribute("aria-label"));
    if (u && !u.isGM) { b.dataset.tooltip = `Trouver le jeton de ${u.name}`; b.style.cursor = "pointer"; }
  });
});
/* Raccourci joueur : Maj + T (« Trouver ») = centrer sur mon jeton */
Hooks.once("init", () => {
  game.keybindings.register(MOD, "trouverMonJeton", {
    name: "Trouver mon jeton", hint: "Centre la carte sur ton personnage (comme un clic sur ta pastille en haut à gauche).",
    editable: [{ key: "KeyT", modifiers: ["Shift"] }],
    onDown: () => { if (canvas?.scene) trouverJetonDe(game.user, canvas.scene.id); return true; }
  });
});

/* ===== 76. Raccourcis « Table des bonus » et « Aide des joueurs » dans la barre de macros =====
   Deux macros du monde (lisibles par tous) : glissables depuis l'onglet Macros, et posées d'office dans la barre
   de chacun (cases 9 et 10 si libres, sinon la première case libre). */
/* bouton rond « TB » à côté de « Couper le son » et du menu principal (en bas à gauche), pour tout le monde */
function boutonTBBarre() {
  const col = document.getElementById("hotbar-controls-left"); if (!col || col.querySelector(".te-tb-barre")) return;
  const b = document.createElement("button"); b.type = "button"; b.className = "ui-control icon te-tb-barre";
  b.dataset.tooltip = "Table des bonus (Maj+B)"; b.setAttribute("aria-label", "Table des bonus");
  b.innerHTML = '<b style="font-size:11px;letter-spacing:-.5px">TB</b>';
  b.addEventListener("click", (ev) => { ev.preventDefault(); basculerTableBonus(); });
  col.append(b);
  const d = document.createElement("button"); d.type = "button"; d.className = "ui-control icon te-td-barre";
  d.dataset.tooltip = "Table des dommages (Maj+D)"; d.setAttribute("aria-label", "Table des dommages");
  d.innerHTML = '<b style="font-size:11px;letter-spacing:-.5px">TD</b>';
  d.addEventListener("click", (ev) => { ev.preventDefault(); basculerTableDommages(); });
  col.append(d);
}
Hooks.on("renderHotbar", () => setTimeout(boutonTBBarre, 50));
Hooks.once("ready", () => setTimeout(boutonTBBarre, 500));
const RACC = [
  { nom: "Table des bonus", cmd: "TorgTableBonus?.basculer?.()", img: "icons/svg/d20-highlight.svg", slot: 9 },
  { nom: "Aide des joueurs", cmd: "TorgAideJoueurs?.ouvrir()", img: "icons/svg/book.svg", slot: 10 },
  { nom: "Table des dommages", cmd: "TorgTableDommages?.basculer?.()", img: "icons/svg/explosion.svg", slot: 8 },
  { nom: "Tuto (première heure)", cmd: "TorgTuto?.ouvrir?.()", img: "icons/svg/light.svg", slot: 7 }
];
Hooks.once("ready", () => setTimeout(async () => {
  try {
    if (estMJActif()) {
      for (const m of game.macros.filter(x => x.name === "Table des bonus" && x.command === "TorgTableBonus?.()")) await m.update({ command: "TorgTableBonus?.basculer?.()" });
      for (const r of RACC) await macroRaccourci(r.nom, r.cmd, r.img);
    }
    await new Promise(res => setTimeout(res, 1500));
    for (const r of RACC) {
      const m = game.macros.find(x => x.name === r.nom && x.command === r.cmd); if (!m) continue;
      const barre = game.user.hotbar ?? {};
      if (Object.values(barre).includes(m.id) || game.user.getFlag(MOD, `racc-${r.slot}`)) continue;
      let slot = !barre[r.slot] ? r.slot : null;
      for (let i = 1; !slot && i <= 50; i++) if (!barre[i]) slot = i;
      if (slot) { await game.user.assignHotbarMacro(m, slot); await game.user.setFlag(MOD, `racc-${r.slot}`, true); }
    }
  } catch (e) { console.warn("Torg-MJ | raccourcis", e); }
}, 3000));

/* MJ : rendre un ancien PJ à son joueur (clic droit dans l'onglet Acteurs) */
Hooks.on("getActorContextOptions", (_app, options) => {
  options.push({
    name: "Rendre ce personnage à son joueur", icon: '<i class="fa-solid fa-rotate-left"></i>',
    condition: (li) => { const a = game.actors.get(li?.dataset?.entryId ?? li?.dataset?.documentId); return game.user.isGM && !!a?.getFlag(MOD, "ancienPJ"); },
    callback: async (li) => {
      const a = game.actors.get(li?.dataset?.entryId ?? li?.dataset?.documentId), u = game.users.get(a?.getFlag(MOD, "ancienPJ")?.joueur);
      if (!a || !u) return ui.notifications.warn("Joueur introuvable.");
      // un personnage prêté pour la séance est rendu d'abord
      for (const x of game.actors.filter(x => x.getFlag(MOD, "emprunt")?.userId === u.id)) { try { await executerRendre(x, "rendu par le MJ"); } catch (e) {} }
      if (u.character && !u.character.getFlag(MOD, "ancienPJ")) await u.update({ character: null });
      await executerPrendre(u, a);
      ui.notifications.info(`${a.name} est de nouveau à ${u.name}.`);
    }
  });
});

/* éventails « au pas » (devant / derrière) depuis un point, pour le planificateur et le jeton sélectionné */
function dessinerEventailsPas(cont, td, cx, cy, cap, avant = pasCases(td), arriere = reculMax(td)) {
  const g = canvas.grid.size, { f, l } = vecteursCap(cap), gp = new PIXI.Graphics(); cont.addChild(gp);
  const P = (k, j) => [cx + f.x * k * g + l.x * j * g, cy + f.y * k * g + l.y * j * g];
  for (const [sg, m] of [[1, avant], [-1, arriere]]) {
    if (m < 1) continue;
    const pts = [...P(0, -0.5), ...P(sg * (m + 0.5), -(m + 1)), ...P(sg * (m + 0.5), m + 1), ...P(0, 0.5)];
    if (V8()) gp.poly(pts).fill({ color: 0x3ddc84, alpha: 0.18 }).stroke({ width: 2, color: 0x3ddc84, alpha: 0.8 });
    else { gp.lineStyle(2, 0x3ddc84, 0.8); gp.beginFill(0x3ddc84, 0.18); gp.drawPolygon(pts); gp.endFill(); }
  }
  const t = new PIXI.Text(`Au pas : ${avant} en avant, ${Math.max(0, arriere)} en arrière`, { fontFamily: "Signika, sans-serif", fontWeight: "700", fontSize: Math.max(10, g * 0.16), fill: 0xffffff, stroke: 0x000000, strokeThickness: 3 });
  t.anchor?.set?.(0.5, 0.5); const q = P(avant + 1, 0); t.position.set(q[0], q[1]); cont.addChild(t);
}

/* ===== 77. Menu du clic droit : colonnes resserrées (24/12)
   Les colonnes de gauche et de droite restent près du centre du jeton, quel que soit le zoom :
   - un gros jeton (char, Zeppelin) ne les envoie plus au bord, ni hors de l'écran ;
   - le dézoom (qui agrandit le menu pour le garder lisible) n'écarte plus les colonnes ;
   - les rangées du milieu (vitesses, actions, serrure) passent à la ligne au lieu de pousser les colonnes.
   Bouton ⇔ dans la colonne de gauche : écarte les colonnes sur les bords du jeton, ou les resserre (choix gardé par joueur). ===== */
const HUD_MAX = 240;   // écart maximal entre les deux colonnes, en pixels d'écran (mode resserré)
const HUD_MIN = 64;    // écart minimal, pour ne pas poser les colonnes sur le jeton
Hooks.once("init", () => {
  game.settings.register(MOD, "hudEcarte", { scope: "client", config: false, type: Boolean, default: false });
});
function placerColonnesHud(el) {
  try {
    el = el ?? document.getElementById("token-hud"); if (!el || !canvas?.ready) return;
    const zoom = canvas.stage?.scale?.x || 1;
    const k = parseFloat(el.style.getPropertyValue("scale")) || 1;   // agrandissement du menu au dézoom (§4)
    const s = zoom * k;                                               // 1 px du menu = s px d'écran
    const T = el.offsetWidth || 0, H = el.offsetHeight || 0;          // taille du jeton (pixels de la carte)
    if (!T) return;
    const ecarte = game.settings.get(MOD, "hudEcarte");
    const mil = el.querySelector(".col.middle");
    const rangs = mil ? [...mil.querySelectorAll(".te-hud-ligne")] : [];
    const maxLigne = HUD_MAX / s;
    rangs.forEach(r => { r.style.maxWidth = ecarte ? "" : `${Math.floor(maxLigne)}px`; r.style.flexWrap = ecarte ? "" : "wrap";
      r.style.marginLeft = r.style.marginRight = ecarte ? "" : "auto"; });
    const R = rangs.length ? Math.max(...rangs.map(r => { const n = r.children.length; return n * 32 + Math.max(0, n - 1) * 4; })) : 0;
    const besoin = Math.max(HUD_MIN, (ecarte ? R : Math.min(R, maxLigne)) * s + 16);
    const jetonEcran = T * zoom;
    const G = ecarte ? Math.max(jetonEcran, besoin) : Math.min(Math.max(jetonEcran, besoin), Math.max(HUD_MAX, besoin));
    const ecart = (G / s - T) / 2;                                    // > 0 : on écarte, < 0 : on resserre
    el.classList.add("te-large"); el.style.setProperty("--te-ecart", `${Math.round(ecart)}px`);
    // haut et bas : les rangées du milieu se rapprochent du centre sur un très grand jeton
    // hauteur réellement occupée par les rangées (après passage à la ligne) : jamais de chevauchement
    const hRangs = (sel) => [...(mil?.querySelectorAll(sel) ?? [])].reduce((t, r) => t + r.offsetHeight + 6, 0);
    const occupe = hRangs(".te-hud-haut") + hRangs(".te-hud-bas") + 40;
    const Gv = ecarte ? H * zoom : Math.min(H * zoom, HUD_MAX + 80);
    const dv = Math.max(0, (H - Math.max(Gv / s, occupe)) / 2);
    mil?.querySelectorAll(".te-hud-haut").forEach(r => r.style.transform = dv ? `translateY(${Math.round(dv)}px)` : "");
    mil?.querySelectorAll(".te-hud-bas").forEach(r => r.style.transform = dv ? `translateY(${-Math.round(dv)}px)` : "");
    const b = el.querySelector('[data-action="te-ecarter"]');
    if (b) { b.dataset.tooltip = ecarte ? "Resserrer le menu" : "Écarter le menu sur les bords du jeton";
      b.innerHTML = `<i class="fa-solid ${ecarte ? "fa-down-left-and-up-right-to-center" : "fa-left-right"}"></i>`; }
  } catch (e) { console.warn("Torg-États | menu du jeton", e); }
}
Hooks.on("renderTokenHUD", (hud, html) => {
  const el = html instanceof HTMLElement ? html : html?.[0]; if (!el) return;
  const col = el.querySelector(".col.left");
  if (col && !col.querySelector('[data-action="te-ecarter"]')) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "control-icon"; b.dataset.action = "te-ecarter";
    const ec = game.settings.get(MOD, "hudEcarte");
    b.dataset.tooltip = ec ? "Resserrer le menu" : "Écarter le menu sur les bords du jeton";
    b.innerHTML = `<i class="fa-solid ${ec ? "fa-down-left-and-up-right-to-center" : "fa-left-right"}"></i>`;
    b.addEventListener("click", async (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      await game.settings.set(MOD, "hudEcarte", !game.settings.get(MOD, "hudEcarte"));
      placerColonnesHud(el);
    });
    col.prepend(b);
  }
  requestAnimationFrame(() => requestAnimationFrame(() => placerColonnesHud(el)));   // après l'agrandissement (§4)
});
Hooks.on("canvasPan", () => { if (hudOuvert()) requestAnimationFrame(() => requestAnimationFrame(() => placerColonnesHud())); });

/* ===== 80. Case « Adjust » (façon Fantasy Grounds), Actions multiples annoncées, vitesse de la cible =====
   S'appuie sur la fenêtre de jet du système Torg (TestDialog) : on remplit ses champs natifs
   (Malus d'Actions multiples, lignes « Autre modificateur »), on ne recalcule rien soi-même.
   - Case Adjust à gauche de la barre de macros : molette ±1, clic = saisir, clic droit = 0 ; ajoutée au jet suivant
     puis remise à 0 (sauf cadenas).
   - Actions multiples : au premier jet du round, le joueur choisit 1 à 4 actions dans la fenêtre de jet ;
     tous ses jets du round prennent ensuite le malus (Règles p.119). Compteur « 2/3 » sur le jeton.
   - Vitesse : une cible véhicule à allure Rapide ou Maximale (monture au galop) donne son malus (Règles p.132). */
const AJ = { v: 0 };
const AJ_EXCLUS = new Set(["soak", "activeDefenseUpdate"]);     // tests qui ne sont pas une action
Hooks.once("init", () => {
  game.settings.register(MOD, "ajustVerrou", { scope: "client", config: false, type: Boolean, default: false });
  game.settings.register(MOD, "actionsAnnoncees", { name: "Actions multiples annoncées au premier jet du round",
    hint: "Dans la fenêtre de jet, demande combien d'actions le personnage fera ce round, puis applique le malus à tous ses jets du round (Règles p.119).",
    scope: "world", config: true, type: Boolean, default: true });
});
const signeAj = (n) => n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0";
function majCaseAjust() {
  const el = document.getElementById("te-ajust"); if (!el) return;
  const c = el.querySelector(".te-aj-val"); c.textContent = signeAj(AJ.v);
  c.classList.toggle("pos", AJ.v > 0); c.classList.toggle("neg", AJ.v < 0);
  el.querySelector(".te-aj-verrou").classList.toggle("actif", !!game.settings.get(MOD, "ajustVerrou"));
}
function poserAjust(v) { AJ.v = Math.max(-20, Math.min(20, Math.round(Number(v) || 0))); majCaseAjust(); }
function caseAjust() {
  const hb = document.getElementById("hotbar"); if (!hb || document.getElementById("te-ajust")) return;
  const el = document.createElement("div"); el.id = "te-ajust";
  el.innerHTML = `<div class="te-aj-val" tabindex="0" data-tooltip="<b>Ajustement du prochain jet</b><br>Molette : ±1 · clic : saisir · clic droit : 0">0</div>
    <div class="te-aj-pied"><span>Adjust</span><a class="te-aj-verrou" data-tooltip="Garder la valeur après le jet"><i class="fa-solid fa-lock"></i></a></div>`;
  const c = el.querySelector(".te-aj-val");
  c.addEventListener("wheel", (ev) => { ev.preventDefault(); poserAjust(AJ.v + (ev.deltaY < 0 ? 1 : -1)); }, { passive: false });
  c.addEventListener("contextmenu", (ev) => { ev.preventDefault(); poserAjust(0); });
  c.addEventListener("click", () => {
    const inp = document.createElement("input"); inp.type = "number"; inp.step = "1"; inp.value = AJ.v; inp.className = "te-aj-saisie";
    c.replaceChildren(inp); inp.focus(); inp.select();
    const fin = () => { poserAjust(inp.value); };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") inp.blur(); if (e.key === "Escape") { inp.value = AJ.v; inp.blur(); } e.stopPropagation(); });
    inp.addEventListener("blur", fin, { once: true });
  });
  el.querySelector(".te-aj-verrou").addEventListener("click", async () => { await game.settings.set(MOD, "ajustVerrou", !game.settings.get(MOD, "ajustVerrou")); majCaseAjust(); });
  const gauche = document.getElementById("hotbar-controls-left");
  if (gauche?.parentElement === hb) gauche.after(el); else hb.prepend(el);
  majCaseAjust();
}
Hooks.on("renderHotbar", () => setTimeout(caseAjust, 60));
Hooks.once("ready", () => setTimeout(caseAjust, 600));
globalThis.TorgAjust = { get: () => AJ.v, set: poserAjust };

/* Combattant du personnage qui lance, et ses actions annoncées pour ce round */
function combattantDe(actorUuid) {
  try { const a = fromUuidSync(actorUuid); const c = game.combat; if (!a || !c?.started) return null;
    return c.getCombatantsByActor(a)?.[0] ?? null; } catch (e) { return null; }
}
const cleRound = () => game.combat?.started ? `${game.combat.id}:${game.combat.round}` : null;
function annonceDe(cb) { const f = cb?.getFlag(MOD, "actions"); return f && f.k === cleRound() ? f : null; }
async function annoncer(cb, n) {
  try { await cb.setFlag(MOD, "actions", { k: cleRound(), n, faites: annonceDe(cb)?.faites ?? 0 }); } catch (e) { console.warn("Torg-MJ | actions annoncées", e); }
  majCompteurs();
}
/* Malus de vitesse d'une cible (véhicule ou monture à pleine vitesse) */
function malusVitesseCibles() {
  let pire = null, nom = "";
  for (const t of game.user.targets) {
    const td = t.document; let m = 0;
    if (estConduit(td) && ["rapide", "max"].includes(allureDe(td))) m = Number(td.actor?.system?.topSpeed?.penalty) || 0;
    if (pire === null || m > pire) { pire = m; nom = td.name; }   // plusieurs cibles : le malus le plus faible
  }
  return pire ? { m: pire, nom } : null;
}
// Remplit une ligne « Autre modificateur » libre, dans la page ET dans le test du système
// (la fenêtre de jet d'attaque se redessine après coup : sans ça, la ligne disparaissait).
function remplirLigneAutre(form, texte, val, preferes = [3, 2, 1], app = null) {
  const T = app?.test;
  for (const i of preferes) if (T && T[`other${i}Description`] === texte) return true;   // déjà posée
  for (const i of preferes) {
    const mod = form.querySelector(`[name="other${i}Modifier"]`), des = form.querySelector(`[name="other${i}Description"]`);
    if (!mod || !des) continue;
    if ((Number(mod.value) || Number(T?.[`other${i}Modifier`])) && des.value !== texte) continue;
    mod.value = val; des.value = texte;
    if (T) { T[`other${i}Modifier`] = val; T[`other${i}Description`] = texte; }
    mod.dispatchEvent(new Event("change", { bubbles: true })); return true;
  }
  return false;
}
Hooks.on("renderTestDialog", (app, element) => {
  try {
    if (app.mode === "update") return;
    const form = element instanceof HTMLElement ? element : element?.[0]; if (!form) return;
    const T = app.test ?? {};
    // 1) Ajustement
    if (AJ.v && (!app._teAjust || app._teAjust === AJ.v)) { if (remplirLigneAutre(form, "Ajustement", AJ.v, [3, 2, 1], app)) app._teAjust = AJ.v; }
    // 2) Vitesse de la cible (attaques)
    if (["attack", "power"].includes(T.testType)) {
      const v = malusVitesseCibles(); if (v && remplirLigneAutre(form, `Vitesse de la cible (${v.nom})`, v.m, [2, 1, 3], app)) app._teVit = v.m;
    }
    // 3) Actions multiples annoncées
    if (!game.settings.get(MOD, "actionsAnnoncees") || AJ_EXCLUS.has(T.testType)) return;
    const cb = combattantDe(T.actor); if (!cb || form.querySelector(".te-annonce")) return;
    const an = annonceDe(cb);
    const radio = (n) => form.querySelector(`input[name="multiModifier"][value="${-2 * (n - 1)}"]`);
    const bloc = document.createElement("fieldset"); bloc.className = "te-annonce" + (an ? "" : " te-a-choisir");
    bloc.innerHTML = `<legend>Actions ce round (${foundry.utils.escapeHTML(cb.name)})</legend>
      <div class="te-annonce-boutons">${[1, 2, 3, 4].map(n => `<button type="button" data-n="${n}" class="${an?.n === n ? "actif" : ""}">${n}</button>`).join("")}</div>
      <p class="te-annonce-note">${an ? `Action ${Math.min((an.faites ?? 0) + 1, an.n)} sur ${an.n} · malus ${an.n > 1 ? signeAj(-2 * (an.n - 1)) : "aucun"} (Règles p.119)` : "Combien d'actions ce round ? Le malus (−2 par action en plus) s'appliquera à tous tes jets du round."}</p>`;
    bloc.querySelectorAll("button").forEach(b => b.addEventListener("click", async () => {
      const n = Number(b.dataset.n); const r = radio(n); if (app.test) app.test.multiModifier = -2 * (n - 1);
      if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
      bloc.querySelectorAll("button").forEach(x => x.classList.toggle("actif", x === b)); bloc.classList.remove("te-a-choisir");
      bloc.querySelector(".te-annonce-note").textContent = `${n} action${n > 1 ? "s" : ""} · malus ${n > 1 ? signeAj(-2 * (n - 1)) : "aucun"} sur tous tes jets du round`;
      await annoncer(cb, n);
    }));
    const cible = form.querySelector(".window-content") ?? form; cible.prepend(bloc);
    if (an && an.n > 1 && !Number(T.multiModifier)) { T.multiModifier = -2 * (an.n - 1); const r = radio(an.n); if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); } }
  } catch (e) { console.warn("Torg-MJ | fenêtre de jet", e); }
});
Hooks.on("torgTestDialogRolled", (app) => {
  try {
    if (app.mode === "update") return;
    if (app._teAjust && !game.settings.get(MOD, "ajustVerrou")) poserAjust(0);
    const T = app.test ?? {}; if (AJ_EXCLUS.has(T.testType)) return;
    const cb = combattantDe(T.actor); const an = annonceDe(cb); if (!cb || !an) return;
    const faites = (an.faites ?? 0) + 1;
    cb.setFlag(MOD, "actions", { ...an, faites }).then(majCompteurs).catch(() => {});
    if (faites > an.n) {
      const txt = `${cb.name} fait une ${faites}ᵉ action alors qu'il en avait annoncé ${an.n}.`;
      ChatMessage.create({ content: `<p>⚠️ ${foundry.utils.escapeHTML(txt)}</p>`, whisper: game.users.filter(u => u.isGM).map(u => u.id) });
    }
  } catch (e) { console.warn("Torg-MJ | après le jet", e); }
});
/* Compteur « 2/3 » au-dessus du jeton tant que le round dure */
function majCompteurs() {
  if (!canvas?.ready) return;
  for (const tok of canvas.tokens.placeables) {
    const cb = game.combat?.combatants.find(c => c.tokenId === tok.id);
    const an = annonceDe(cb); let E = tok._teActions; if (E?.destroyed) E = tok._teActions = null;
    if (!an || an.n < 2) { if (E) { E.destroy({ children: true }); tok._teActions = null; } continue; }
    const txt = `${Math.min(an.faites ?? 0, 99)}/${an.n} actions`;
    if (!E || E._t !== txt) {
      if (E) E.destroy({ children: true });
      const fs = Math.max(10, canvas.grid.size * 0.14);
      E = new PIXI.Container(); E.eventMode = "none"; E._t = txt;
      const tx = new PIXI.Text(txt, { fontFamily: "Signika, sans-serif", fontWeight: "700", fontSize: fs, fill: 0xffffff });
      const pad = fs * 0.4, w = tx.width + pad * 2, h = tx.height + pad * 0.5, col = (an.faites ?? 0) > an.n ? 0xb3261e : 0x3c3489;
      const fond = new PIXI.Graphics();
      if (V8()) fond.roundRect(-w / 2, -h / 2, w, h, h / 2).fill({ color: col, alpha: 0.9 });
      else { fond.beginFill(col, 0.9); fond.drawRoundedRect(-w / 2, -h / 2, w, h, h / 2); fond.endFill(); }
      tx.anchor?.set?.(0.5, 0.5); E.addChild(fond, tx); tok.addChild(E); tok._teActions = E;
    }
    E.position.set(tok.w / 2, -canvas.grid.size * 0.18);
  }
}
for (const h of ["updateCombatant", "updateCombat", "deleteCombat", "canvasReady", "createCombatant", "deleteCombatant"]) Hooks.on(h, () => setTimeout(majCompteurs, 100));
Hooks.on("refreshToken", (tok) => { if (tok._teActions && !tok._teActions.destroyed) tok._teActions.position.set(tok.w / 2, -canvas.grid.size * 0.18); });

/* ===== 81. Mode de déplacement libre (narratif) =====
   Sur une scène « libre », les règles de conduite (allures, gabarit, trajet planifié, percussion, démarrage, épave)
   ne s'appliquent pas : on pose les jetons où l'on veut. Par défaut : libre sur les scènes sans grille
   (scènes « illustration »), tactique sur les autres. Bouton dans les outils Jetons pour basculer (MJ). */
function libreSur(td) {
  const sc = td?.parent; if (!sc) return false;
  const m = sc.getFlag?.(MOD, "mode");
  if (m === "libre") return true; if (m === "tactique") return false;
  return sc.grid?.type === CONST.GRID_TYPES.GRIDLESS;
}
globalThis.TorgModeLibre = { sur: libreSur };
Hooks.on("getSceneControlButtons", (controls) => {
  try {
    if (!game.user.isGM) return;
    const tok = controls.tokens ?? controls.token; if (!tok?.tools) return;
    const sc = canvas?.scene; const libre = sc ? libreSur({ parent: sc }) : false;
    tok.tools.teModeLibre = {
      name: "teModeLibre", order: 99, toggle: true, active: libre,
      title: libre ? "Déplacement libre (narratif) — clic : passer en tactique" : "Déplacement tactique (règles de conduite) — clic : passer en libre",
      icon: libre ? "fa-solid fa-feather" : "fa-solid fa-chess-knight",
      onChange: async (ev, actif) => {
        const s = canvas?.scene; if (!s) return;
        await s.setFlag(MOD, "mode", actif ? "libre" : "tactique");
        ui.notifications.info(`Scène « ${s.name} » : déplacement ${actif ? "libre (narratif)" : "tactique"}.`);
        try { majGabarits(); } catch (e) {}
        ui.controls?.render?.();
      }
    };
  } catch (e) { console.warn("Torg-MJ | bouton mode libre", e); }
});
Hooks.on("canvasReady", () => { try { ui.controls?.render?.(); } catch (e) {} });

/* ===== 82. Fiches venues d'un compendium avec un dossier inconnu =====
   Glisser un véhicule ou une menace d'un compendium sur une carte crée une copie dans le monde, qui garde
   l'identifiant de dossier du compendium : ce dossier n'existe pas dans le monde, la fiche s'affiche en vrac.
   - À l'avenir : la copie est rangée dans « Importés des compendiums » (Véhicules / Menaces / Personnages).
   - Une seule fois (validé par Jérémy le 19/12) : les copies déjà en vrac sont rangées, sans rien supprimer :
     celles qu'utilise un jeton → « Posés sur les cartes », les autres → « À trier – copies de compendium ». */
const IMPORTS = { racine: "Importés des compendiums", vehicle: "Véhicules", threat: "Menaces", stormknight: "Personnages" };
Hooks.once("init", () => game.settings.register(MOD, "rangementCopies", { scope: "world", config: false, type: Boolean, default: false }));
const dossierActeur = (nom, parent = null) => game.folders.find(f => f.type === "Actor" && f.name === nom && (f.folder?.id ?? null) === (parent?.id ?? null));
async function assurerDossierActeur(nom, parent = null, couleur = "#5a4a2a") {
  return dossierActeur(nom, parent) ?? await Folder.create({ name: nom, type: "Actor", folder: parent?.id ?? null, color: couleur });
}
Hooks.on("preCreateActor", (doc, data) => {
  try {
    const f = data.folder; if (!f || game.folders.get(f)) return;
    const racine = dossierActeur(IMPORTS.racine);
    const sous = racine ? dossierActeur(IMPORTS[doc.type] ?? "Autres", racine) : null;
    doc.updateSource({ folder: sous?.id ?? racine?.id ?? null });
  } catch (e) { console.warn("Torg-MJ | rangement d'une copie", e); }
});
Hooks.once("ready", () => setTimeout(async () => {
  try {
    if (!estMJActif()) return;
    const racine = await assurerDossierActeur(IMPORTS.racine);
    for (const t of ["vehicle", "threat", "stormknight"]) await assurerDossierActeur(IMPORTS[t], racine);
    if (game.settings.get(MOD, "rangementCopies")) return;
    const perdues = game.actors.filter(a => a._source.folder && !game.folders.get(a._source.folder));
    if (perdues.length) {
      const utilisees = new Set(); for (const sc of game.scenes) for (const t of sc.tokens) if (t.actorId) utilisees.add(t.actorId);
      const poses = await assurerDossierActeur("Posés sur les cartes"), trier = await assurerDossierActeur("À trier – copies de compendium", null, "#7a2a2a");
      await Actor.updateDocuments(perdues.map(a => ({ _id: a.id, folder: utilisees.has(a.id) ? poses.id : trier.id })));
      const n = perdues.filter(a => utilisees.has(a.id)).length;
      ui.notifications.info(`${perdues.length} fiches rangées : ${n} dans « Posés sur les cartes », ${perdues.length - n} dans « À trier – copies de compendium » (rien n'a été supprimé).`, { permanent: true });
    }
    await game.settings.set(MOD, "rangementCopies", true);
  } catch (e) { console.warn("Torg-MJ | rangement des copies", e); }
}, 4000));


/* ===== 83. Barre de navigation des scènes (en haut à gauche) masquée pour le MJ =====
   Jérémy préfère l'onglet Scènes (à droite, avec les vignettes). Réglage client, coché par défaut pour le MJ ;
   les joueurs gardent la barre (elle ne montre que les scènes que le MJ y a mises). */
Hooks.once("init", () => game.settings.register(MOD, "masquerNavScenes", {
  name: "Masquer la barre de navigation des scènes (MJ)",
  hint: "La barre de scènes en haut à gauche est cachée ; on navigue par l'onglet Scènes à droite.",
  scope: "client", config: true, type: Boolean, default: true,
  onChange: () => { appliquerNavScenes(); setTimeout(placerNettoyage, 50); }
}));
function appliquerNavScenes() { document.body.classList.toggle("te-sans-nav", !!(game.user?.isGM && game.settings.get(MOD, "masquerNavScenes"))); }
Hooks.once("ready", () => { appliquerNavScenes(); setTimeout(placerNettoyage, 300); });
Hooks.on("renderSceneNavigation", () => setTimeout(placerNettoyage, 50));

/* ===== 84. Régler la scène affichée en un clic + grille réglée d'office (20/12) =====
   - Bouton ⚙ dans les outils Jetons (MJ) et raccourci Maj+C : ouvrent la fenêtre « Configure » de la scène
     affichée, directement sur l'onglet Grid (au lieu de Scenes → clic droit → Configure).
   - Une scène créée à la main (Create Scene) reçoit d'office une grille carrée, en mètres, à la distance réglée
     dans les paramètres (1 m par défaut, comme la carte du camp du Sphinx). Une scène créée avec sa propre grille
     (scénarios, import, duplication, compendium) n'est jamais touchée. Pour une illustration : Grid Type → Gridless. */
Hooks.once("init", () => {
  game.settings.register(MOD, "grilleDistance", {
    name: "Nouvelles scènes : mètres par case",
    hint: "Distance d'une case pour les scènes créées à la main (grille carrée). Les scènes existantes ne changent pas.",
    scope: "world", config: true, type: Number, default: 1, range: { min: 0.5, max: 10, step: 0.5 }
  });
  game.keybindings.register(MOD, "configScene", {
    name: "Régler la scène affichée (onglet Grid)", restricted: true,
    editable: [{ key: "KeyC", modifiers: ["Shift"] }],
    onDown: () => { if (!actif("configScene")) return false; ouvrirReglagesScene(); return true; }
  });
});
async function ouvrirReglagesScene() {
  try {
    if (!game.user.isGM) return;
    const sc = canvas?.scene;
    if (!sc) return ui.notifications.warn("Aucune scène affichée.");
    const fiche = sc.sheet;
    await fiche.render({ force: true });
    try { fiche.changeTab?.("grid", "sheet"); } catch (e) { console.log("Torg-MJ | onglet Grid introuvable, fenêtre ouverte sur le premier onglet", e); }
  } catch (e) { console.warn("Torg-MJ | régler la scène", e); ui.notifications.error("Impossible d'ouvrir les réglages de la scène (voir la console F12)."); }
}
globalThis.TorgReglerScene = ouvrirReglagesScene;
Hooks.on("getSceneControlButtons", (controls) => {
  try {
    if (!game.user.isGM || !actif("configScene")) return;
    const tok = controls.tokens ?? controls.token; if (!tok?.tools) return;
    tok.tools.teConfigScene = {
      name: "teConfigScene", order: 100, button: true,
      title: "Régler la scène affichée (grille…) — Maj+C", icon: "fa-solid fa-gear",
      onChange: () => ouvrirReglagesScene()
    };
  } catch (e) { console.warn("Torg-MJ | bouton régler la scène", e); }
});
Hooks.on("preCreateScene", (doc, data, options, userId) => {
  try {
    if (userId !== game.user.id || !actif("grilleAuto")) return;
    if (data.grid !== undefined || data._stats?.compendiumSource || data._stats?.duplicateSource) return;
    let dist = 1; try { dist = Number(game.settings.get(MOD, "grilleDistance")) || 1; } catch (e) {}
    doc.updateSource({ grid: { type: CONST.GRID_TYPES.SQUARE, distance: dist, units: "m" } });
  } catch (e) { console.warn("Torg-MJ | grille d'une nouvelle scène", e); }
});

/* ===== Alerte « pas de cible » =====
   Dans la fenêtre de jet d'une attaque, d'une interaction ou d'un pouvoir qui vise quelqu'un, si aucune cible n'est
   pointée, un bandeau rouge le dit tout de suite (et disparaît dès qu'on vise un jeton, sans fermer la fenêtre).
   Rien n'est bloqué : on peut lancer quand même (cible hors carte, jet libre…). */
function besoinCible(T, app) {
  if (!T) return false;
  if (["attack", "interactionAttack"].includes(T.testType)) return true;
  if (T.testType === "power") {
    let it = null; try { const a = T.actor ? fromUuidSync(T.actor) : null; it = a?.items?.get(T.itemId); } catch (e) {}
    const s = it?.system ?? {};
    return !!(s.isAttack || Number(s.damage) > 0) && !T.targetSelf;
  }
  return false;
}
function majAlerteCible(app) {
  const racine = app?.element; if (!racine) return;
  const form = racine.querySelector(".test-dialog") ?? racine;
  let b = form.querySelector(".te-sans-cible");
  const manque = besoinCible(app.test, app) && game.user.targets.size === 0;
  if (!manque) { b?.remove(); return; }
  if (b) return;
  b = document.createElement("div"); b.className = "te-sans-cible";
  b.innerHTML = `<i class="fa-solid fa-crosshairs"></i> <b>Ton action n'a pas de cible.</b> Vise d'abord ton adversaire : survole son jeton et appuie sur <kbd>T</kbd> (ou double-clic droit dessus).`;
  form.prepend(b);
}
Hooks.on("renderTestDialog", (app) => { try { majAlerteCible(app); } catch (e) { console.warn("Torg-MJ | alerte cible", e); } });
Hooks.on("targetToken", (user) => {
  if (user.id !== game.user.id) return;
  for (const app of foundry.applications.instances.values()) if (app.constructor?.name === "TestDialog" || app.test?.testType) try { majAlerteCible(app); } catch (e) {}
});

/* ===== Règle maison « Tir dangereux », version 3 (validée par Jérémy le 21/12/2026 ; voir doc du projet) =====
   Tir à distance (armes et pouvoirs à projectile ; pas les zones d'effet). Sont EXPOSÉS aux balles perdues, alliés
   comme ennemis :
   - tout personnage au contact de la cible (les 8 cases autour d'elle ; pour une grande cible, toutes les cases qui
     touchent son emprise) ;
   - tout personnage DEVANT la cible, sur la trajectoire : il fait aussi couvert (−2 au tir) ;
   - tout personnage DERRIÈRE la cible, dans l'axe, jusqu'à 3 cases : il a lui-même un couvert (+2 à son Esquive) ;
   - en rafale sur plusieurs cibles : tout personnage dans l'angle balayé entre les cibles.
   Malus de −2 au tir (mis dans la fenêtre de jet) si un ALLIÉ du tireur est au contact de la cible ou si quelqu'un
   est devant elle sur la trajectoire.
   Coup par coup : si le tir RATE la cible et que le dé est IMPAIR, un exposé est tiré au hasard et le même total est
   comparé à son Esquive. Rafale : chaque exposé est attaqué avec le total −6 (courte), −4 (longue), −2 (nourrie).
   Esquive : +2 derrière la cible ; Vulnérable −2, Très vulnérable −4 ; Entravé ou KO = sans défense, −4 (Règles p.129). */
const COMP_DISTANCE = ["fireCombat", "energyWeapons", "heavyWeapons", "missileWeapons"];
const MALUS_RAFALE_ALLIE = { 2: 6, 4: 4, 6: 2 };
function jetonActeur(a) { return a ? (a.isToken ? a.token?.object : canvas.tokens?.placeables.find(t => t.actor?.id === a.id)) : null; }
// Au contact : les emprises (en cases) se touchent ou se chevauchent, diagonales comprises
function auContact(a, b) {
  const g = canvas.grid.size;
  if (!canvas.grid.isSquare && canvas.grid.type !== 1) {
    const ra = Math.max(a.w, a.h) / 2, rb = Math.max(b.w, b.h) / 2;
    return Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y) <= ra + rb + g * 0.55;
  }
  const R = (t) => { const x0 = Math.round(t.document.x / g), y0 = Math.round(t.document.y / g); return { x0, y0, x1: x0 + Math.max(1, Math.round(t.document.width)), y1: y0 + Math.max(1, Math.round(t.document.height)) }; };
  const A = R(a), B = R(b);
  const gx = Math.max(0, A.x0 - B.x1, B.x0 - A.x1), gy = Math.max(0, A.y0 - B.y1, B.y0 - A.y1);
  return gx === 0 && gy === 0;
}
// Position sur la trajectoire : u = 0 au tireur, 1 à la cible ; d = écart à la ligne (en pixels)
function surTrajet(t, A, B) {
  const ax = A.center.x, ay = A.center.y, dx = B.center.x - ax, dy = B.center.y - ay, L2 = dx * dx + dy * dy;
  if (!L2) return null;
  const u = ((t.center.x - ax) * dx + (t.center.y - ay) * dy) / L2;
  const d = Math.hypot(t.center.x - (ax + u * dx), t.center.y - (ay + u * dy));
  return { u, d, L: Math.sqrt(L2) };
}
const horsCombat = (t) => !t?.actor || t.actor.statuses?.has?.("dead") || t.document.hidden;
function tirADistance(test) {
  if (!test || !["attack", "power"].includes(test.testType)) return false;
  const nat = natureAttaque(test);
  if (nat.blast) return false;
  return test.testType === "power" ? !!nat.n && nat.n !== "melee" : COMP_DISTANCE.includes(test.skillName);
}
// Exposés autour d'une cible : Map jeton → raison ("contact" | "devant" | "derrière")
function exposesCible(tokA, tok) {
  const g = canvas.grid.size, out = new Map();
  for (const t of canvas.tokens.placeables) {
    if (t === tokA || t === tok || horsCombat(t)) continue;
    if (auContact(t, tok)) { out.set(t, "contact"); continue; }
    const p = surTrajet(t, tokA, tok); if (!p) continue;
    const rayon = Math.max(t.w, t.h) / 2;
    if (p.u > 0.02 && p.u < 1 && p.d < rayon) out.set(t, "devant");
    else if (p.u >= 1 && (p.u - 1) * p.L <= g * 3 + rayon && p.d < rayon + g * 0.25) out.set(t, "derrière");
  }
  return out;
}
function esquiveAjustee(t, raison, cle = "dodge") {
  const def = t.actor?.system?.defenses ?? {};
  let e = Number(def[cle]?.value ?? def[cle]); if (!Number.isFinite(e)) e = Number(def.dodge?.value);
  if (!Number.isFinite(e)) return { e: null, notes: [] };
  const st = t.actor.statuses ?? new Set(), notes = [];
  if (raison === "derrière") { e += 2; notes.push("couvert +2"); }
  if (st.has("restrained") || st.has("unconscious") || st.has("incapacitated")) { e -= 4; notes.push("sans défense −4"); }
  else if (st.has("veryVulnerable")) { e -= 4; notes.push("très vulnérable −4"); }
  else if (st.has("vulnerable")) { e -= 2; notes.push("vulnérable −2"); }
  return { e, notes };
}
function degatsSur(cib, test, qui) {
  const dmg = Number(cib.damage) || 0, ap = Number(test.weaponAP) || 0;
  const armure = Number(qui.actor.system?.defenses?.armor) || 0, res = (Number(qui.actor.system?.defenses?.toughness) || 0) - Math.min(ap, armure);
  const diff = dmg - res, d = diff < -5 ? { s: 0, w: 0 } : diff < 0 ? { s: 1, w: 0 } : diff < 5 ? { s: 2, w: 0 } : { s: Math.floor(diff / 5) * 2, w: Math.floor(diff / 5) };
  return ` Dommages ${dmg} contre Résistance ${qui.actor?.type === "threat" ? `<span class="te-val-menace">${res}</span>` : res} : ${d.w ? `${d.w} Blessure(s) et ` : ""}${d.s} Choc. <button type="button" class="te-tir-dangereux" data-token="${qui.document.uuid}" data-choc="${d.s}" data-bl="${d.w}">Appliquer à ${qui.name}</button>`;
}
const libRaison = { contact: "au contact de", devant: "devant", "derrière": "derrière" };
// Corps à corps : attaque avec une arme de mêlée, à mains nues, ou pouvoir de contact
function attaqueMelee(test) {
  if (!test || !["attack", "power"].includes(test.testType)) return false;
  if (test.testType === "power") return natureAttaque(test).n === "melee";
  return ["meleeWeapons", "unarmedCombat"].includes(test.skillName);
}
// Seuil de rafale maîtrisée (marge sur la cible visée) : courte = touché, longue = Succès supérieur, nourrie = Succès spectaculaire
const SEUIL_RAFALE = { 2: 0, 4: 5, 6: Infinity };   // nourrie : jamais maîtrisée, tout le champ est arrosé
async function tirDangereux(msg) {
  const test = msg.system;
  if (!test?.targets?.length) return;
  const melee = attaqueMelee(test);
  if (!melee && !tirADistance(test)) return;
  let att = null; try { att = test.actor ? fromUuidSync(test.actor) : null; } catch (e) {}
  const tokA = jetonActeur(att); if (!tokA) return;
  const de = Number(test.rollTotal) || (msg.rolls?.[0]?.dice?.[0]?.total ?? 0);
  const rafale = Number(test.burstModifier) || 0, malusR = MALUS_RAFALE_ALLIE[rafale];
  const cibles = [];
  for (const cib of test.targets) {
    let tok = null; try { tok = fromUuidSync(cib.uuid)?.object; } catch (e) {}
    if (!tok) continue;
    const m = String(cib.actionTotalContent ?? "").match(/(-?\d+)\s*vs\.?\s*(-?\d+)/);
    cibles.push({ cib, tok, total: m ? Number(m[1]) : null, def: m ? Number(m[2]) : null });
  }
  if (!cibles.length) return;
  const visees = new Set(cibles.map(c => c.tok)), lignes = [];
  const ligne = (t, raison, cibleNom, total, etiquette, cib) => {
    const { e, notes } = esquiveAjustee(t, raison), touche = total !== null && e !== null && total >= e;
    lignes.push(`<li><b>${t.name}</b> (${libRaison[raison] ?? raison} ${cibleNom}) — ${etiquette} <b>${total ?? "?"}</b> contre Esquive ${t.actor?.type === "threat" ? `<span class="te-val-menace">${e ?? "?"}</span>` : (e ?? "?")}${notes.length ? ` (${notes.join(", ")})` : ""} : ${touche ? "<b>touché(e)</b>." + degatsSur(cib, test, t) : "épargné(e)."}</li>`);
  };
  if (melee) {
    // Mêlée : cible ratée + dé impair → le coup part vers quelqu'un au contact de l'attaquant ET de la cible
    const cleM = cleDefense(test.DNDescriptor) ?? "meleeWeapons";
    for (const c of cibles) {
      if (c.total === null || c.def === null || c.total >= c.def) continue;
      const exp = canvas.tokens.placeables.filter(t => t !== tokA && !visees.has(t) && !horsCombat(t) && auContact(t, tokA) && auContact(t, c.tok));
      if (!exp.length) continue;
      if (de % 2 === 0) { lignes.push(`<li><b>${c.tok.name}</b> ratée, dé <b>pair</b> (${de}) : le coup ne touche personne.</li>`); continue; }
      const t = exp[Math.floor(Math.random() * exp.length)];
      const { e, notes } = esquiveAjustee(t, "contact", cleM), touche = e !== null && c.total >= e;
      lignes.push(`<li><b>${t.name}</b> (au contact de ${c.tok.name}) — ${c.tok.name} ratée, dé impair (${de}), le coup part vers lui/elle : <b>${c.total}</b> contre défense ${t.actor?.type === "threat" ? `<span class="te-val-menace">${e ?? "?"}</span>` : (e ?? "?")}${notes.length ? ` (${notes.join(", ")})` : ""} : ${touche ? "<b>touché(e)</b>." + degatsSur(c.cib, test, t) : "épargné(e)."}</li>`);
    }
  } else if (malusR) {
    // Rafale : chaque exposé (une seule fois) est attaqué par les balles éparpillées
    // Succès supérieur ou mieux (marge ≥ 5) sur une cible visée : la rafale est maîtrisée autour d'elle, pas de balle perdue
    const maitrisee = (c) => c.total !== null && c.def !== null && c.total - c.def >= (SEUIL_RAFALE[rafale] ?? 0);
    const libres = cibles.filter(c => !maitrisee(c));
    let epargnes = 0;
    const exposes = new Map();
    for (const c of cibles) for (const [t, r] of exposesCible(tokA, c.tok)) {
      if (visees.has(t) || exposes.has(t)) continue;
      if (maitrisee(c)) { epargnes++; continue; }
      exposes.set(t, { r, c });
    }
    // angle balayé entre plusieurs cibles
    if (cibles.length > 1 && libres.length) {
      const ang = (t) => Math.atan2(t.center.y - tokA.center.y, t.center.x - tokA.center.x);
      const as = cibles.map(c => ang(c.tok)).sort((x, y) => x - y);
      let lo = as[0], hi = as[as.length - 1];
      if (hi - lo > Math.PI) { lo = as.find(a => a > 0) ?? lo; hi = as.filter(a => a <= 0).pop() + 2 * Math.PI; }
      const portee = Math.max(...cibles.map(c => Math.hypot(c.tok.center.x - tokA.center.x, c.tok.center.y - tokA.center.y))) + canvas.grid.size * 3;
      if (hi - lo <= Math.PI / 2) for (const t of canvas.tokens.placeables) {
        if (t === tokA || visees.has(t) || exposes.has(t) || horsCombat(t)) continue;
        let a = ang(t); if (a < lo) a += 2 * Math.PI;
        const dist = Math.hypot(t.center.x - tokA.center.x, t.center.y - tokA.center.y);
        if (a >= lo && a <= hi && dist <= portee) exposes.set(t, { r: "balayage", c: libres[0] });
      }
    }
    const libSeuil = { 2: "cible touchée", 4: "Succès supérieur" }[rafale] ?? "—";
    if (epargnes && !exposes.size) lignes.push(`<li><b>Rafale maîtrisée</b> (${libSeuil} ou mieux sur chaque cible visée) : aucune balle perdue.</li>`);
    for (const [t, { r, c }] of exposes) {
      if (c.total === null) continue;
      ligne(t, r === "balayage" ? "contact" : r, r === "balayage" ? "l'angle de tir" : c.tok.name, c.total, rafale === 6 ? "rafale nourrie, tout le champ est arrosé :" : "balles éparpillées :", c.cib);
      if (r === "balayage") lignes[lignes.length - 1] = lignes[lignes.length - 1].replace("au contact de l'angle de tir", "dans l'angle de tir");
    }
  } else {
    for (const c of cibles) {
      const exp = [...exposesCible(tokA, c.tok)].filter(([t]) => !visees.has(t)); if (!exp.length) continue;
      if (c.total !== null && c.def !== null && c.total >= c.def) continue;    // cible touchée : pas de balle perdue
      if (de % 2 === 0) { lignes.push(`<li><b>${c.tok.name}</b> ratée, dé <b>pair</b> (${de}) : la balle se perd.</li>`); continue; }
      const [t, r] = exp[Math.floor(Math.random() * exp.length)];
      ligne(t, r, c.tok.name, c.total, `${c.tok.name} ratée, dé impair (${de}), la balle file vers lui/elle :`, c.cib);
    }
  }
  if (!lignes.length) return;
  await ChatMessage.create({ speaker: msg.speaker, content: `<div class="te-tir-dangereux-carte"><h4><i class="fa-solid fa-triangle-exclamation"></i> ${melee ? "Coup perdu" : "Balles perdues"} (règle maison)</h4><ul>${lignes.join("")}</ul></div>` });
}
// Couvert (règle maison v5) : −2 par personne devant la cible, −2 (une fois) si un allié du tireur est au contact
// de la cible du côté du tireur (de l'autre côté, la cible le cache : rien). Plafond −6 (Règles p.122).
// Cible plus grande que tous ceux qui la gênent : on vise au-dessus ou à côté, plafond −2.
function malusCouvert(tokA, visees) {
  const camp = tokA.document.disposition, taille = (t) => (t.document.width ?? 1) * (t.document.height ?? 1);
  let pire = 0;
  for (const tok of visees) {
    let devant = 0, allie = false; const genes = [];
    for (const [t, r] of exposesCible(tokA, tok)) {
      if (visees.has(t)) continue;
      if (r === "devant") { devant++; genes.push(t); }
      else if (r === "contact" && t.document.disposition === camp) {
        const p = surTrajet(t, tokA, tok);
        if (!p || p.u < 1) { allie = true; genes.push(t); }       // du côté du tireur, ou à côté
      }
    }
    let m = Math.min(6, 2 * devant + (allie ? 2 : 0));
    if (m > 2 && genes.length && genes.every(t => taille(tok) > taille(t))) m = 2;
    pire = Math.max(pire, m);
  }
  return pire;
}
// Fenêtre de jet : −2 si un allié du tireur est au contact d'une cible, ou si quelqu'un est devant une cible sur la trajectoire
Hooks.on("renderTestDialog", (app, element) => {
  try {
    const T = app.test; if (!tirADistance(T) || !canvas?.ready) return;
    let att = null; try { att = T.actor ? fromUuidSync(T.actor) : null; } catch (e) {}
    const tokA = jetonActeur(att); if (!tokA) return;
    const malus = malusCouvert(tokA, new Set(game.user.targets));
    if (!malus) return;
    const racine = element instanceof HTMLElement ? element : element?.[0];
    const form = racine?.querySelector(".test-dialog") ?? racine; if (!form) return;
    remplirLigneAutre(form, "Couvert / allié exposé", -malus, [1, 2, 3], app);
  } catch (e) { console.warn("Torg-MJ | allié exposé", e); }
});
Hooks.on("createChatMessage", surJet((msg) => {
  try {
    if (msg.author?.id !== game.user.id || !msg.system?.testType) return;
    if (!canvas?.ready) return;
    tirDangereux(msg).catch(e => console.warn("Torg-MJ | tir dangereux", e));
  } catch (e) { console.warn("Torg-MJ | tir dangereux", e); }
}));
Hooks.on("renderChatMessageHTML", (msg, html) => {
  for (const b of html.querySelectorAll?.("button.te-tir-dangereux") ?? []) {
    b.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const tokDoc = fromUuidSync(b.dataset.token), a = tokDoc?.actor;
      if (!a) return;
      if (!(game.user.isGM || a.isOwner)) return ui.notifications.warn("Seuls le MJ ou le joueur de ce personnage peuvent appliquer ces dommages.");
      await a.applyDamages(Number(b.dataset.choc) || 0, Number(b.dataset.bl) || 0);
      b.disabled = true; b.textContent = "Appliqué";
    });
  }
});

/* Cartes de résultat qui s'affichent en bas à droite (chat replié) : durée réglable, 30 s par défaut, jusqu'à 1 min (Foundry : 5 s) */
Hooks.once("init", () => game.settings.register(MOD, "dureeCartesChat", {
  name: "Durée d'affichage des cartes de résultat (s)", hint: "Quand le chat est replié, les résultats s'affichent en bas à droite pendant ce temps (Foundry : 5 s).",
  scope: "world", config: true, type: Number, default: 30, range: { min: 3, max: 60, step: 1 },
  onChange: (v) => appliquerDureeCartes(v)
}));
function appliquerDureeCartes(v) {
  const ms = (Number(v) || 30) * 1000;
  for (const C of [foundry.applications?.sidebar?.tabs?.ChatLog, CONFIG.ui?.chat]) if (C && "NOTIFY_DURATION" in C) C.NOTIFY_DURATION = ms;
}
Hooks.once("setup", () => { try { appliquerDureeCartes(game.settings.get(MOD, "dureeCartesChat")); } catch (e) {} });

/* Bouton ↻ « Recharger » aussi dans l'onglet Équipement : le système ne le met que dans l'onglet des attaques.
   Même action que le bouton du système (data-action="reloadWeapon"), Maj+clic compris. */
Hooks.on("renderActorSheetV2", (app, html) => {
  try {
    const actor = app.document; if (!(actor instanceof Actor) || !actor.isOwner) return;
    if (game.settings.get("torgeternity", "ignoreAmmo")) return;
    const racine = html instanceof HTMLElement ? html : html?.[0]; if (!racine) return;
    let ajout = false;
    for (const li of racine.querySelectorAll("li.item[data-item-id]")) {
      const it = actor.items.get(li.dataset.itemId);
      if (!it || !(Number(it.system?.ammo?.max) > 0)) continue;
      const ctl = li.querySelector(".item-controls");
      if (!ctl || ctl.querySelector('[data-action="reloadWeapon"]')) continue;
      const a = document.createElement("a");
      a.className = "item-control";
      a.innerHTML = `<i class="fa-solid fa-rotate-right reload-weapon" data-action="reloadWeapon"></i>`;
      const apres = ctl.querySelector(".item-edit");
      if (apres) apres.after(a); else ctl.append(a);
      ajout = true;
    }
    if (ajout) prevenirRechargeForcee(app, racine);
  } catch (e) { console.warn("Torg-MJ | bouton recharger", e); }
});

// Balles perdues : les défenses des menaces restent cachées aux joueurs (comme les « vs. ? » du chat)
Hooks.on("renderChatMessageHTML", (msg, html) => {
  try {
    if (game.user.isGM || !game.settings.get(MOD, "cacherDefensesMenaces")) return;
    const r = html instanceof HTMLElement ? html : html?.[0];
    r?.querySelectorAll(".te-val-menace").forEach(e => { e.textContent = "?"; });
  } catch (e) { console.warn("Torg-MJ | cacher défenses (balles perdues)", e); }
});

/* ===== Un véhicule terrestre ne monte jamais dans un autre véhicule (24/12) =====
   Rideable fait « monter » tout jeton posé sur un véhicule qui a des places : un char glissé sur le zeppelin y montait.
   Un char, un camion, une moto… (véhicule non aérien) qui se retrouve passager d'un autre véhicule est aussitôt
   redescendu. Un appareil aérien (ex. le Paket accroché sous le zeppelin) peut rester. Les jetons déjà mal montés
   sont redescendus au chargement de la scène. */
function vehiculeTerrestre(t) { const a = t?.actor; return a?.type === "vehicle" && String(a.system?.type || "land").toLowerCase() !== "air"; }
async function descendreIntrus(vd) {
  const F = RIDE_API(); if (!F || !vd?.parent) return 0;
  const ids = (F.RiderTokenIDs?.(vd) ?? []).map(x => x?.id ?? x);
  const intrus = ids.map(id => vd.parent.tokens.get(id)).filter(t => t && vehiculeTerrestre(t));
  if (!intrus.length) return 0;
  try { await game.Rideable?.UnMount?.(intrus); } catch (e) { console.warn("Torg-MJ | descendre", e); return 0; }
  ui.notifications.info(`${intrus.map(t => t.name).join(", ")} : un véhicule terrestre ne monte pas dans « ${vd.name} », il est redescendu.`);
  return intrus.length;
}
Hooks.on("updateToken", (td, ch) => {
  if (!ch.flags?.Rideable || !estResponsable() || td.actor?.type !== "vehicle") return;
  setTimeout(() => descendreIntrus(td), 300);
});
Hooks.on("canvasReady", () => {
  if (!estResponsable()) return;
  setTimeout(() => { for (const t of canvas.tokens?.placeables ?? []) if (t.document.actor?.type === "vehicle") descendreIntrus(t.document); }, 3000);
});

/* ===== Régler d'un coup les murs sélectionnés (24/12, demande de Jérémy) =====
   Bouton « Régler les murs sélectionnés » dans les outils de mur (et touche Maj+W sur le calque des murs) :
   une petite fenêtre (Déplacement, Vue, Lumière, Son, « inchangé » par défaut) appliquée à tous les murs sélectionnés.
   Les murs réglés ainsi sont marqués « retouchés par le MJ » : le module des cartes ne les remet jamais comme avant. */
async function reglerMursSelectionnes() {
  const murs = canvas?.walls?.controlled ?? [];
  if (!murs.length) return ui.notifications.warn("Sélectionne d'abord des murs (outil de sélection, cadre ou Maj+clic).");
  const S = CONST.WALL_SENSE_TYPES, M = CONST.WALL_MOVEMENT_TYPES;
  const opt = (liste) => `<option value="">— inchangé —</option>` + liste.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
  const sens = [[S.NORMAL, "Bloque (normal)"], [S.LIMITED, "Limitée (on voit l'objet, pas derrière)"], [S.NONE, "Ne bloque pas (aucun)"],
    [S.PROXIMITY, "Proximité : ne bloque pas de près"], [S.DISTANCE, "Distance : ne bloque pas de loin"]];
  const unite = canvas.scene?.grid?.units || "m";
  const content = `<p>${murs.length} mur(s) sélectionné(s). Chaque ligne dit ce que le mur <b>arrête</b>.</p>
    <div class="form-group"><label>Déplacement</label><select name="move">${opt([[M.NORMAL, "Bloque (on ne passe pas)"], [M.NONE, "Ne bloque pas (on passe)"]])}</select></div>
    <div class="form-group"><label>Vue</label><select name="sight">${opt(sens)}</select></div>
    <div class="form-group"><label>Distance de la vue (${unite})</label><input type="number" name="dSight" min="0" step="0.5" placeholder="inchangée"></div>
    <div class="form-group"><label>Lumière</label><select name="light">${opt(sens)}</select></div>
    <div class="form-group"><label>Distance de la lumière (${unite})</label><input type="number" name="dLight" min="0" step="0.5" placeholder="inchangée"></div>
    <p class="hint">La distance ne sert qu'avec « Proximité » ou « Distance ».</p>
    <div class="form-group"><label>Son</label><select name="sound">${opt([[S.NORMAL, "Bloque"], [S.NONE, "Ne bloque pas"]])}</select></div>`;
  const D = foundry.applications.api.DialogV2;
  const choix = await D.wait({ window: { title: "Régler les murs sélectionnés" }, content, rejectClose: false,
    buttons: [{ action: "ok", label: "Appliquer à tous", default: true,
      callback: (e, b) => Object.fromEntries(["move", "sight", "light", "sound", "dSight", "dLight"].map(k => [k, b.form.elements[k].value])) },
      { action: "annuler", label: "Annuler", callback: () => null }] });
  if (!choix) return;
  const maj = {}; for (const k of ["move", "sight", "light", "sound"]) if (choix[k] !== "") maj[k] = Number(choix[k]);
  if (choix.dSight !== "") maj["threshold.sight"] = Number(choix.dSight);
  if (choix.dLight !== "") maj["threshold.light"] = Number(choix.dLight);
  if (!Object.keys(maj).length) return ui.notifications.info("Rien à changer.");
  const ids = murs.map(w => w.document.id);
  await canvas.scene.updateEmbeddedDocuments("Wall", ids.map(_id => ({ _id, ...maj, [`flags.${MOD}.retouche`]: true })));
  ui.notifications.info(`${ids.length} mur(s) réglé(s). Ils sont protégés : le module des cartes ne les remettra pas comme avant.`);
}
globalThis.TorgMurs = { regler: reglerMursSelectionnes };
Hooks.on("getSceneControlButtons", (controls) => {
  try {
    if (!game.user.isGM) return;
    const w = controls.walls ?? controls.wall; if (!w?.tools) return;
    w.tools.teReglerMurs = { name: "teReglerMurs", order: 98, button: true, title: "Régler les murs sélectionnés (Maj+W)",
      icon: "fa-solid fa-sliders", onChange: () => reglerMursSelectionnes() };
  } catch (e) { console.warn("Torg-MJ | bouton murs", e); }
});
Hooks.once("init", () => {
  try {
    game.keybindings.register(MOD, "reglerMurs", { name: "Régler les murs sélectionnés", editable: [{ key: "KeyW", modifiers: ["Shift"] }],
      onDown: () => { if (!game.user.isGM || canvas?.activeLayer !== canvas?.walls) return false; reglerMursSelectionnes(); return true; } });
  } catch (e) { console.warn("Torg-MJ | raccourci murs", e); }
});

/* ===== 43. Plein écran pour les fenêtres (MJ) =====
   Foundry 14 n'a pas de bouton « agrandir » : celui des modules d'ajout laisse la place à la barre de macros.
   Ici, un bouton ⤢ dans l'en-tête de chaque fenêtre : la fenêtre prend tout l'onglet du navigateur
   (par-dessus la barre de macros et la barre latérale) ; second clic = elle revient à sa place et à sa taille.
   Case « pleinEcran » dans Fonctions Torg-MJ. API publique : setPosition, bringToFront, hooks de rendu. */
const PE = {
  avant: new Map(),                       // app → position d'avant le plein écran
  el: (app) => app.element instanceof HTMLElement ? app.element : app.element?.[0],   // V1 : élément jQuery
  vue: (app) => PE.el(app)?.ownerDocument?.defaultView ?? window,   // fenêtre détachée (Foundry 14) : son propre écran
  etat(app) { return PE.avant.has(app); },
  majBouton(app) {
    const b = PE.el(app)?.querySelector?.(".te-plein-ecran, .te-plein-ecran-v1"); if (!b) return;
    const on = PE.etat(app), i = b.matches(".te-plein-ecran") ? b : (b.querySelector("i") ?? b);
    i.classList.toggle("fa-expand", !on); i.classList.toggle("fa-compress", on);
    b.dataset.tooltip = on ? "Revenir à la taille d'avant" : "Plein écran (par-dessus la barre de macros)";
    b.setAttribute("aria-label", b.dataset.tooltip);
  },
  remplir(app) {
    const v = PE.vue(app);
    app.setPosition({ left: 0, top: 0, width: v.innerWidth, height: v.innerHeight });
  },
  async basculer(app) {
    try {
      if (app.minimized) await app.maximize();      // fenêtre réduite : on la déplie d'abord
      if (PE.etat(app)) {
        const p = PE.avant.get(app); PE.avant.delete(app);
        PE.el(app)?.classList.remove("te-plein-ecran-on");
        app.setPosition(p);
      } else {
        const p = app.position ?? {};
        PE.avant.set(app, { left: p.left, top: p.top, width: p.width, height: p.height });
        PE.el(app)?.classList.add("te-plein-ecran-on");
        PE.remplir(app);
        app.bringToFront?.();
      }
      PE.majBouton(app);
    } catch (e) { console.warn("Torg-MJ | plein écran", e); ui.notifications.warn("Plein écran impossible pour cette fenêtre (voir la console F12)."); }
  },
  creerBouton(app, classes) {
    const b = document.createElement("button");
    b.type = "button"; b.className = `${classes} te-plein-ecran fa-solid fa-expand`;
    b.dataset.tooltip = "Plein écran (par-dessus la barre de macros)"; b.setAttribute("aria-label", b.dataset.tooltip);   // info-bulle dès la création
    for (const ev of ["pointerdown", "mousedown", "dblclick"]) b.addEventListener(ev, (e) => e.stopPropagation());   // ni glisser, ni réduire
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); PE.basculer(app); });
    return b;
  }
};
const peActif = () => game.user?.isGM && actif("pleinEcran");
/* Fenêtres ApplicationV2 (journaux, fiches, prompteur…) : le cadre n'est créé qu'une fois, on y ajoute le bouton une fois */
Hooks.on("renderApplicationV2", (app) => {
  if (!peActif() || !app.hasFrame || !app.options?.window?.resizable) return;   // fenêtres redimensionnables seulement (pas les petites boîtes de dialogue)
  const tete = app.window?.header; if (!tete || tete.querySelector(".te-plein-ecran")) return;
  const b = PE.creerBouton(app, "header-control icon");
  const fermer = app.window?.close;
  if (fermer?.parentElement === tete) fermer.before(b); else tete.append(b);
  PE.majBouton(app);
});
/* Anciennes fenêtres (ApplicationV1, ex. certains modules) : bouton d'en-tête classique */
Hooks.on("getApplicationHeaderButtons", (app, boutons) => {
  if (!peActif() || app.options?.resizable === false || boutons.some(x => x.class === "te-plein-ecran-v1")) return;
  boutons.unshift({ label: "", class: "te-plein-ecran-v1", icon: "fa-solid fa-expand", onclick: () => PE.basculer(app) });
});
/* V1 : l'icône (⤢ / ⤡) et l'info-bulle suivent l'état à chaque rendu (le bouton est recréé par Foundry) */
Hooks.on("renderApplication", (app) => { if (peActif()) try { PE.majBouton(app); } catch (e) { console.warn("Torg-MJ | plein écran (V1)", e); } });
const peFerme = (app) => PE.avant.delete(app);
Hooks.on("closeApplicationV2", peFerme);
Hooks.on("closeApplication", peFerme);
/* Le navigateur change de taille : les fenêtres en plein écran suivent */
window.addEventListener("resize", foundry.utils.debounce(() => {
  for (const app of PE.avant.keys()) { if (app.rendered) PE.remplir(app); else PE.avant.delete(app); }
}, 150));

/* ===== 85. Qualité graphique de mon ordinateur (faible / moyen / bon), pour CE poste seulement =====
   Réglage client : chaque joueur choisit pour son ordinateur, rien ne change chez les autres ni chez le MJ.
   Les outils maison lisent ce choix (perf(…) en tête du fichier) ; on s'appuie aussi sur l'existant :
   réglages par poste de Foundry (mode performance, images par seconde, animation des lumières et de la vision)
   et de Sequencer (« effets activés » : les animations JB2A ne sont plus dessinées chez moi, les autres les voient).
   Les valeurs d'origine de ces réglages sont gardées et reviennent quand on repasse en « bon ».
   Coût estimé (du plus cher au moins cher) : animations JB2A (vidéos webm décodées, une par effet, 18 pour une rafale nourrie)
   > flous (une passe de rendu de plus par aura ou ombre, à chaque image) > animations en boucle (3 tickers : auras, anneau, ailes)
   > écran qui tremble (filtre sur tout l'écran, 0,6 s) > traces (une image fixe chacune, plafonnées) > sons. */
const PERF_TEXTES = {
  faible: { titre: "Ordinateur faible", icone: "fa-feather", resume: "Petit portable, pas de carte graphique, peu de mémoire.",
    coupe: [
      "Animations d'attaque et de sort (balles, éclairs, explosions, fumée des épaves) : plus dessinées chez toi",
      "Traces de combat (sang, impacts, brûlures) : cachées chez toi (les flammes restent visibles)",
      "Auras autour des jetons : fixes et sans flou (bonus, malus, déconnexion restent visibles)",
      "Ombre sous les jetons qui volent et petites ailes : enlevées (l'altitude reste écrite)",
      "Anneau « survolé » : fixe au lieu de tourner",
      "Écran noir et blanc qui tremble (déconnexion) : coupé",
      "Sons d'attaque : un seul à la fois, pas de deuxième son",
      "Foundry : qualité de rendu « basse », 30 images par seconde au plus, lumières et vision sans animation"] },
  moyen: { titre: "Ordinateur moyen", icone: "fa-scale-balanced", resume: "Portable correct, carte graphique intégrée.",
    coupe: [
      "Rafales : 3 balles par cible au lieu de 18 ; pas de souffle ni d'onde de choc au corps à corps",
      "Auras et ombre de vol : sans flou (le flou est ce qui coûte le plus)",
      "Sons d'attaque : deux à la fois au plus",
      "Foundry : qualité de rendu « moyenne » au plus"] },
  bon: { titre: "Bon ordinateur", icone: "fa-rocket", resume: "Ordinateur de jeu ou récent.",
    coupe: ["Rien : tout est affiché.", "Les réglages de Foundry baissés par un autre profil reviennent comme avant."] }
};
// Réglages par poste existants (Foundry, Sequencer) : valeur par profil ; « plafond » = on ne fait que baisser
const REGLAGES_POSTE = [
  { cle: "core.performanceMode", faible: 0, moyen: 1, plafond: true },     // CONST.CANVAS_PERFORMANCE_MODES : LOW 0, MED 1, HIGH 2, MAX 3
  { cle: "core.maxFPS", faible: 30, plafond: true },
  { cle: "core.lightAnimation", faible: false },
  { cle: "core.visionAnimation", faible: false },
  { cle: "sequencer.effectsEnabled", faible: false }
];
const existeReglage = (cle) => { try { return game.settings.settings.has(cle); } catch (e) { return false; } };
const lireReglage = (cle) => { const i = cle.indexOf("."); return game.settings.get(cle.slice(0, i), cle.slice(i + 1)); };
const ecrireReglage = (cle, v) => { const i = cle.indexOf("."); return game.settings.set(cle.slice(0, i), cle.slice(i + 1), v); };
const perfModeCste = (n) => { try { const M = CONST.CANVAS_PERFORMANCE_MODES; return Number.isInteger(M?.[["LOW", "MED", "HIGH", "MAX"][n]]) ? M[["LOW", "MED", "HIGH", "MAX"][n]] : n; } catch (e) { return n; } };
// Applique les réglages Foundry / Sequencer du profil ; renvoie true si l'un d'eux a changé (rechargement conseillé)
async function reglerPoste(profil) {
  let avant = {}; try { avant = foundry.utils.deepClone(game.settings.get(MOD, "perfAvant") ?? {}); } catch (e) {}
  let change = false;
  for (const r of REGLAGES_POSTE) {
    if (!existeReglage(r.cle)) continue;                           // réglage absent (version de Foundry, module coupé) : on passe
    try {
      const cur = lireReglage(r.cle);
      let cible = r[profil];
      if (r.cle === "core.performanceMode" && cible !== undefined) cible = perfModeCste(cible);
      if (cible === undefined) {                                   // ce profil ne touche pas ce réglage : on remet la valeur d'origine
        if (!(r.cle in avant)) continue;
        cible = avant[r.cle]; delete avant[r.cle];
        if (r.cle === "core.performanceMode") delete avant.modeAuto;
      } else {
        const base = r.cle in avant ? avant[r.cle] : cur;
        if (r.plafond) {
          // valeur effective : en mode auto de Foundry (réglage vide), celle que Foundry a choisie pour ce poste
          let eff = base;
          if (eff == null && r.cle === "core.performanceMode") { try { eff = avant.modeAuto ?? canvas?.performance?.mode ?? null; } catch (e) { eff = null; } }
          if (typeof eff !== "number" || eff <= cible) {          // déjà aussi bas (ou inconnu) : on ne relève jamais
            if (!(r.cle in avant)) continue;
            cible = avant[r.cle]; delete avant[r.cle]; delete avant.modeAuto;   // on remet la valeur d'origine (peut-être « auto »)
            if (cible !== cur) { await ecrireReglage(r.cle, cible); change = true; }
            continue;
          }
        }
        if (!(r.cle in avant) && cible !== cur) {
          avant[r.cle] = cur;
          if (cur == null && r.cle === "core.performanceMode") { try { avant.modeAuto = canvas?.performance?.mode ?? null; } catch (e) {} }   // mode choisi par Foundry en auto
        }
        const rg = game.settings.settings.get(r.cle)?.range;
        if (rg && typeof cible === "number") cible = Math.max(rg.min ?? cible, Math.min(rg.max ?? cible, cible));
      }
      if (cible !== cur) { await ecrireReglage(r.cle, cible); change = true; }
    } catch (e) { console.warn(`Torg-MJ | qualité graphique : réglage ${r.cle}`, e); }
  }
  try { await game.settings.set(MOD, "perfAvant", avant); } catch (e) {}
  return change;
}
// Redessine tout de suite les effets maison selon le profil (pas besoin de recharger pour eux)
function rafraichirEffetsPoste() {
  try { globalThis.TorgEcranEtat?.maj?.(); } catch (e) {}
  if (!canvas?.ready) return;
  for (const t of canvas.tokens?.placeables ?? []) {
    try { majAura(t); } catch (e) {}
    try { t._teOmbre?.destroy(); t._teOmbre = null; } catch (e) {}
    try { majAiles(t); } catch (e) {}
  }
  try { verifierVols(); } catch (e) {}
  for (const t of canvas.tiles?.placeables ?? []) {
    try { if (t.document.getFlag(MOD, "trace")) t.renderFlags.set({ refresh: true }); } catch (e) {}
  }
}
// Traces de combat cachées chez moi (poste faible) : on n'efface rien, l'image n'est simplement pas dessinée ici
Hooks.on("refreshTile", (tile) => {
  try {
    if (perf("traces")) return;
    const d = tile.document;
    if (!d?.getFlag(MOD, "trace") || d.getFlag(MOD, "cycle") === "flamme") return;
    if (tile.mesh) tile.mesh.visible = false;
  } catch (e) {}
});
let _tePerfEnCours = false;   // choix en cours (jusqu'à la réponse « Recharger ? ») : le tuto automatique attend
async function choisirProfil(profil) {
  if (!(profil in PERF_NIV)) return;
  _tePerfEnCours = true;
  let recharge = false;
  try { recharge = await choisirProfilSuite(profil); } finally { if (!recharge) _tePerfEnCours = false; }   // rechargement : le drapeau reste levé
}
async function choisirProfilSuite(profil) {
  await game.settings.set(MOD, "perfProfil", profil);
  try { if (game.user.getFlag(MOD, "perfNiveau") !== profil) await game.user.setFlag(MOD, "perfNiveau", profil); } catch (e) {}
  const change = await reglerPoste(profil);
  ui.notifications.info(`Qualité graphique : « ${PERF_TEXTES[profil].titre} » pour cet ordinateur seulement. Rien ne change chez les autres.`);
  if (!change) return false;
  const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: "Recharger ?" },
    content: "<p>Des réglages de Foundry ont changé : ils s'appliquent complètement après rechargement. Recharger maintenant ?</p>", rejectClose: false });
  if (!ok) return false;
  if (typeof foundry.utils.debouncedReload === "function") foundry.utils.debouncedReload(); else window.location.reload();
  return true;
}
// Ce que dit le navigateur de l'ordinateur, et le profil conseillé
function infosPoste() {
  const r = { memoire: navigator.deviceMemory ?? null, coeurs: navigator.hardwareConcurrency ?? null, gpu: "" };
  try {
    const gl = canvas?.app?.renderer?.gl, ext = gl?.getExtension?.("WEBGL_debug_renderer_info");
    r.gpu = String((ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter?.(gl.RENDERER)) ?? "");
  } catch (e) {}
  try {
    const avant = game.settings.get(MOD, "perfAvant") ?? {};
    r.modeFoundry = "core.performanceMode" in avant ? avant["core.performanceMode"] : game.settings.get("core", "performanceMode");
    if (r.modeFoundry == null) r.modeFoundry = canvas?.performance?.mode ?? null;   // mode auto : celui choisi par Foundry
  } catch (e) { r.modeFoundry = null; }
  const logiciel = /swiftshader|llvmpipe|software|basic render/i.test(r.gpu);
  const integre = /intel|uhd|iris|hd graphics|mali|adreno|powervr|vivante/i.test(r.gpu);
  // Chrome plafonne deviceMemory à 8 : seul un petit chiffre est un indice
  if (logiciel || (r.memoire && r.memoire <= 4) || (r.coeurs && r.coeurs <= 2) || r.modeFoundry === perfModeCste(0)) r.conseil = "faible";
  else if (integre || (r.coeurs && r.coeurs <= 4) || r.modeFoundry === perfModeCste(1)) r.conseil = "moyen";
  else r.conseil = "bon";
  r.logiciel = logiciel;
  return r;
}
// Mesure sur 2 secondes : images par seconde réelles et nombre d'objets dessinés par les effets maison
async function mesurerPoste() {
  const m = { images: null, objets: 0, flous: 0, auras: 0, traces: 0, seq: 0, memoire: null };
  const tk = canvas?.ready ? canvas.app?.ticker : null;
  if (tk) { let n = 0; const f = () => { n++; }; tk.add(f); await new Promise(r => setTimeout(r, 2000)); tk.remove(f); m.images = Math.round(n / 2); }
  const compter = (o) => { if (!o || o.destroyed) return; m.objets++; m.flous += o.filters?.length ?? 0; for (const c of o.children ?? []) compter(c); };
  for (const t of canvas?.tokens?.placeables ?? []) {
    if (t._teAura) m.auras++;
    for (const o of [t._teAura, t._teOmbre, t._teSurvol, t._teAiles]) compter(o);
  }
  try { m.traces = canvas?.scene?.tiles?.filter(t => t.getFlag(MOD, "trace")).length ?? 0; } catch (e) {}
  try { m.seq = globalThis.Sequencer?.EffectManager?.getEffects?.()?.length ?? 0; } catch (e) {}
  try { if (performance.memory) m.memoire = Math.round(performance.memory.usedJSHeapSize / 1048576); } catch (e) {}
  return m;
}
const echapperPerf = (t) => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
class FenetrePerf extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "te-perf", window: { title: "Qualité graphique de mon ordinateur", icon: "fa-solid fa-gauge-simple" },
    position: { width: 620, height: "auto" }
  };
  async _renderHTML() {
    let choisi = ""; try { choisi = game.settings.get(MOD, "perfProfil"); } catch (e) {}
    const inf = infosPoste();
    const premiere = this.options.premiere ? `<p class="te-perf-intro"><b>Choisis une des trois cases.</b> Tu ne sais pas ? Prends celle marquée « conseillé ». Tu pourras changer quand tu veux (bouton <i class="fa-solid fa-gauge-simple"></i> en haut à gauche, 🆘 → « Mon ordinateur rame », ou <b>/pc</b> dans le chat).</p>` : "";
    const cartes = Object.entries(PERF_TEXTES).map(([k, t]) => `
      <button type="button" class="te-perf-carte ${choisi === k ? "choisi" : ""}" data-profil="${k}">
        <span class="te-perf-titre"><i class="fa-solid ${t.icone}"></i> ${t.titre}
          ${choisi === k ? '<span class="te-perf-badge">✔ ton choix</span>' : ""}${inf.conseil === k ? '<span class="te-perf-badge conseil">conseillé</span>' : ""}</span>
        <span class="te-perf-resume">${t.resume}</span>
      </button>`).join("");
    // le détail de ce que coupe chaque case : replié (on choisit sans tout lire)
    const details = `<details class="te-perf-details"><summary>Ce que change chaque case (détails)</summary>${Object.values(PERF_TEXTES).map(t =>
      `<p><b>${t.titre}</b></p><ul>${t.coupe.map(c => `<li>${c}</li>`).join("")}</ul>`).join("")}</details>`;
    const poste = [inf.memoire ? `${inf.memoire} Go de mémoire${inf.memoire >= 8 ? " ou plus" : ""}` : null, inf.coeurs ? `${inf.coeurs} cœurs` : null,
      inf.gpu ? `graphisme : ${echapperPerf(inf.gpu)}${inf.logiciel ? " (sans carte graphique)" : ""}` : null].filter(Boolean).join(" · ");
    return `<div class="te-perf">
      ${premiere}
      <p class="te-note">Ça ne change <b>que sur cet ordinateur</b> : les autres joueurs et le MJ gardent tout. ${choisi ? "" : "Pas encore choisi : tout est affiché."}</p>
      <div class="te-perf-cartes">${cartes}</div>
      ${details}
      <fieldset class="te-perf-mesure"><legend>Mesurer</legend>
        <p class="te-note">${poste || "Le navigateur ne dit rien de l'ordinateur."}</p>
        <button type="button" data-mesurer><i class="fa-solid fa-stopwatch"></i> Mesurer maintenant (2 secondes)</button>
        <div class="te-perf-resultat"></div>
      </fieldset></div>`;
  }
  _replaceHTML(result, content) {
    content.innerHTML = result;
    content.querySelectorAll("[data-profil]").forEach(b => b.addEventListener("click", async () => {
      await this.close();
      try { await choisirProfil(b.dataset.profil); } catch (e) { console.warn("Torg-MJ | qualité graphique", e); ui.notifications.warn("Le choix n'a pas pu être enregistré."); }
    }));
    content.querySelector("[data-mesurer]")?.addEventListener("click", async (ev) => {
      const out = content.querySelector(".te-perf-resultat"), btn = ev.currentTarget;
      btn.disabled = true; out.textContent = "Mesure en cours… ne touche à rien.";
      try {
        const m = await mesurerPoste();
        const avis = m.images == null ? "Pas de carte affichée : ouvre une scène pour mesurer."
          : m.images < 20 ? "Ça rame : prends le profil du dessous." : m.images < 40 ? "Un peu juste : le profil « moyen » ou « faible » aidera." : "Ça tourne bien.";
        out.innerHTML = `<b>${m.images ?? "?"} images/s</b> — ${avis}<br>
          Effets maison dessinés : ${m.objets} objet(s) dont ${m.flous} flou(s), ${m.auras} aura(s) ; ${m.traces} trace(s) ; ${m.seq} animation(s) Sequencer en cours${m.memoire ? ` ; mémoire utilisée : ${m.memoire} Mo` : ""}.`;
        console.log("Torg-MJ | qualité graphique : mesure", { profil: perfProfil(), ...m, ...infosPoste() });
      } catch (e) { out.textContent = "La mesure a échoué."; console.warn("Torg-MJ | mesure", e); }
      btn.disabled = false;
    });
  }
}
function ouvrirPerf(opts = {}) {
  try { foundry.applications.instances?.get("te-perf")?.close(); } catch (e) {}
  new FenetrePerf(opts).render({ force: true });
}
globalThis.TorgPerf = { ouvrir: ouvrirPerf, choisir: choisirProfil, profil: perfProfil, niveau: perfNiv, permet: perf, mesurer: mesurerPoste, infos: infosPoste };
Hooks.once("init", () => {
  game.settings.register(MOD, "perfProfil", { scope: "client", config: false, type: String, default: "", onChange: () => { _tePerfCache = null; rafraichirEffetsPoste(); } });
  game.settings.register(MOD, "perfAvant", { scope: "client", config: false, type: Object, default: {} });
  game.settings.register(MOD, "perfDemande", { scope: "client", config: false, type: Boolean, default: false });
  game.settings.registerMenu(MOD, "menuPerf", {
    name: "Qualité graphique de mon ordinateur", label: "Ordinateur faible / moyen / bon", icon: "fa-solid fa-gauge-simple",
    hint: "Pour cet ordinateur seulement : allège les animations, auras, traces et sons si l'ordinateur rame. Ne change rien chez les autres.",
    type: FenetrePerf, restricted: false
  });
});
Hooks.once("ready", () => {
  // le profil de ce poste, recopié sur l'utilisateur : celui qui lance une rafale sait qui veut les détails d'animation
  try { const p = game.settings.get(MOD, "perfProfil") || "bon"; if (game.user.getFlag(MOD, "perfNiveau") !== p) game.user.setFlag(MOD, "perfNiveau", p); } catch (e) {}
  // première connexion d'un joueur sur cet ordinateur : on propose le choix une fois (avant le tuto)
  if (game.user.isGM) return;
  let deja = true; try { deja = game.settings.get(MOD, "perfDemande") || !!game.settings.get(MOD, "perfProfil"); } catch (e) {}
  if (deja) return;
  // d'abord la fenêtre « écran trop petit » (ouverte à 2,5 s si besoin) : on attend qu'elle soit fermée
  const tenter = (n = 0) => {
    try { if (n < 400 && foundry.applications.instances?.get("te-ecran")?.rendered) return setTimeout(() => tenter(n + 1), 1500); } catch (e) {}
    try { ouvrirPerf({ premiere: true }); game.settings.set(MOD, "perfDemande", true); } catch (e) { console.warn("Torg-MJ | qualité graphique", e); }
  };
  LANGUE_REGLEE.then(() => setTimeout(tenter, 2500));   // 1 s après la vérification d'écran
});
Hooks.on("chatMessage", (_log, message) => {
  const m = String(message ?? "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim().toLowerCase();
  if (m === "/pc" || m === "/perf" || m === "/ordi") { ouvrirPerf(); return false; }
});

/* ===== 86. « Remettre la scène d'essai » (MJ) =====
   Sur la scène affichée, chaque jeton qui n'appartient à aucun joueur : Choc 0, Blessures 0, plus aucun statut,
   « vaincu » retiré du combat, et (au choix) rendu visible. Options : retirer les copies d'essai précédentes,
   ajouter N copies de chaque PNJ (posées à une case, jetons indépendants), effacer traces et corps (barre de nettoyage).
   Bouton dans les outils Jetons + macro « Remettre la scène d'essai » (créée une fois pour le MJ). Case « sceneEssai ». */
const ESSAI_DECALAGES = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2], [-2, 0], [0, -2], [2, 1], [1, 2], [-2, 1], [2, -1]];
function placeLibreEssai(sc, td, occupees) {
  const s = sc.grid?.size || 100, w = (td.width || 1) * s, h = (td.height || 1) * s;
  const W = sc.dimensions?.width ?? Infinity, H = sc.dimensions?.height ?? Infinity;
  const chevauche = (x, y) => occupees.some(o => x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y);
  for (const [dx, dy] of ESSAI_DECALAGES) {
    const x = td.x + dx * w, y = td.y + dy * h;
    if (x < 0 || y < 0 || x + w > W || y + h > H || chevauche(x, y)) continue;
    occupees.push({ x, y, w, h }); return { x, y };
  }
  const x = td.x + s, y = td.y; occupees.push({ x, y, w, h }); return { x, y };   // tout est pris : à une case, tant pis
}
async function remettreSceneEssai() {
  try {
    if (!game.user.isGM) return ui.notifications.warn("Réservé au MJ.");
    if (!actif("sceneEssai")) return ui.notifications.info("« Remettre la scène d'essai » est désactivé (Fonctions Torg-MJ).");
    const sc = canvas?.scene; if (!sc) return ui.notifications.warn("Aucune scène affichée.");
    const estPNJ = (td) => !!td.actor && td.actor.type !== "stormknight" && !td.actor.hasPlayerOwner;   // un PJ sans joueur reste un PJ
    const pnj = () => sc.tokens.filter(estPNJ);
    const liste = pnj();
    if (!liste.length) return ui.notifications.info("Aucun jeton de PNJ sur cette scène.");
    const copiesAvant = liste.filter(td => td.getFlag(MOD, "copieEssai")).length;
    const caches = liste.filter(td => td.hidden).length;
    const originaux = liste.length - copiesAvant;
    const esc = foundry.utils.escapeHTML;
    const choix = await foundry.applications.api.DialogV2.wait({
      window: { title: "Remettre la scène d'essai ?", icon: "fa-solid fa-arrows-rotate" },
      position: { width: 440 },
      content: `<p>Scène <b>${esc(sc.name)}</b> : ${liste.length} jeton(s) de PNJ (les PJ ne sont jamais touchés).</p>
        <ul><li>Choc et Blessures remis à 0</li><li>Tous les statuts retirés (KO, Déstabilisé, Vulnérable…)</li><li>« Vaincu » retiré du combat</li></ul>
        <div class="form-group"><label>Ajouter des copies de chaque PNJ</label>
          <select name="copies">${[0, 1, 2, 3, 4, 5].map(i => `<option value="${i}">${i}</option>`).join("")}</select></div>
        <p class="te-note">Copies posées à une case de l'original, jetons indépendants (chacun ses points de vie).</p>
        ${copiesAvant ? `<label class="checkbox"><input type="checkbox" name="retirer" checked> Retirer les ${copiesAvant} copie(s) d'essai précédente(s)</label><br>` : ""}
        ${caches ? `<label class="checkbox"><input type="checkbox" name="visibles" checked> Rendre visibles les ${caches} jeton(s) caché(s)</label><br>` : ""}
        <label class="checkbox"><input type="checkbox" name="nettoyer"> Effacer traces et corps (les PNJ morts sont retirés au lieu d'être relevés)</label>`,
      buttons: [
        { action: "ok", label: "Remettre", icon: "fa-solid fa-arrows-rotate", default: true,
          callback: (_ev, bouton) => {
            const f = bouton.form?.elements ?? {};
            return { copies: Math.max(0, Math.min(5, Number(f.copies?.value) || 0)), retirer: !!f.retirer?.checked,
              visibles: !!f.visibles?.checked, nettoyer: !!f.nettoyer?.checked };
          } },
        { action: "non", label: "Annuler" }
      ],
      rejectClose: false
    });
    if (!choix || typeof choix !== "object") return;
    const bilan = [];
    // 1. Copies d'essai précédentes
    if (choix.retirer) {
      const ids = sc.tokens.filter(td => td.getFlag(MOD, "copieEssai")).map(td => td.id);
      if (ids.length) {
        for (const c of game.combats) {
          const cids = c.combatants.filter(cb => cb.sceneId === sc.id && ids.includes(cb.tokenId)).map(cb => cb.id);
          if (cids.length) try { await c.deleteEmbeddedDocuments("Combatant", cids); } catch (e) { console.warn("Torg-MJ | scène d'essai : combattants", e); }
        }
        await sc.deleteEmbeddedDocuments("Token", ids); bilan.push(`${ids.length} copie(s) retirée(s)`);
      }
    }
    // 2. Traces et corps (fonction de la barre de nettoyage, sans seconde confirmation)
    if (choix.nettoyer) {
      try { await nettoyer("tout", false, { confirmer: false }); } catch (e) { console.warn("Torg-MJ | scène d'essai : nettoyage", e); }
    }
    // 3. Remise à zéro (un acteur lié partagé par plusieurs jetons n'est remis qu'une fois)
    const faits = new Set(); let nRemis = 0, nStatuts = 0, erreurs = 0;
    const restants = pnj();
    for (const td of restants) {
      const a = td.actor; if (!a || faits.has(a.uuid)) continue; faits.add(a.uuid);
      try {
        const maj = {};
        if (foundry.utils.hasProperty(a.system ?? {}, "shock.value")) maj["system.shock.value"] = 0;
        if (foundry.utils.hasProperty(a.system ?? {}, "wounds.value")) maj["system.wounds.value"] = 0;
        if (Object.keys(maj).length) await a.update(maj);
        for (const id of [...(a.statuses ?? [])]) {
          try { await a.toggleStatusEffect(id, { active: false }); nStatuts++; }
          catch (e) {   // statut venant d'un objet ou inconnu de CONFIG.statusEffects : on retire l'effet qui le porte
            const effets = a.effects.filter(ef => ef.statuses?.has?.(id) && !ef.isSuppressed && ef.parent === a).map(ef => ef.id);
            if (effets.length) try { await a.deleteEmbeddedDocuments("ActiveEffect", effets); nStatuts++; } catch (e2) { erreurs++; }
          }
        }
        nRemis++;
      } catch (e) { erreurs++; console.warn("Torg-MJ | scène d'essai :", td.name, e); }
    }
    for (const c of game.combats) {
      const maj = c.combatants.filter(cb => cb.sceneId === sc.id && cb.defeated && restants.some(td => td.id === cb.tokenId)).map(cb => ({ _id: cb.id, defeated: false }));
      if (maj.length) try { await c.updateEmbeddedDocuments("Combatant", maj); } catch (e) { console.warn("Torg-MJ | scène d'essai : vaincus", e); }
    }
    bilan.unshift(`${nRemis} PNJ remis à neuf${nStatuts ? ` (${nStatuts} statut(s) retiré(s))` : ""}`);
    // 4. Réafficher
    if (choix.visibles) {
      const ids = sc.tokens.filter(td => estPNJ(td) && td.hidden).map(td => ({ _id: td.id, hidden: false }));
      if (ids.length) { await sc.updateEmbeddedDocuments("Token", ids); bilan.push(`${ids.length} rendu(s) visible(s)`); }
    }
    for (const td of sc.tokens) try { td.object?.renderFlags?.set?.({ refreshBars: true, refreshEffects: true }); } catch (e) {}
    // 5. Copies (jamais de copie d'une copie)
    if (choix.copies > 0) {
      const sources = sc.tokens.filter(td => estPNJ(td) && !td.getFlag(MOD, "copieEssai"));
      const total = sources.length * choix.copies;
      if (total > 60 && !(await foundry.applications.api.DialogV2.confirm({ window: { title: "Beaucoup de jetons" },
        content: `<p>Cela ajoute <b>${total}</b> jetons sur la scène. Continuer ?</p>` }))) {
        bilan.push("copies annulées");
      } else {
        const s = sc.grid?.size || 100;
        const occupees = sc.tokens.map(td => ({ x: td.x, y: td.y, w: (td.width || 1) * s, h: (td.height || 1) * s }));
        const datas = [];
        for (const td of sources) for (let k = 0; k < choix.copies; k++) {
          const d = td.toObject(); delete d._id;
          const p = placeLibreEssai(sc, td, occupees);
          d.x = p.x; d.y = p.y; d.hidden = td.hidden;   // copie d'un PNJ caché : cachée aussi (embuscade)
          d.actorLink = false;                  // jeton indépendant : ses Blessures ne touchent ni l'original ni l'acteur
          d.name = `${td.name} ${k + 2}`;
          foundry.utils.setProperty(d, `flags.${MOD}.copieEssai`, true);
          datas.push(d);
        }
        if (datas.length) { await sc.createEmbeddedDocuments("Token", datas); bilan.push(`${datas.length} copie(s) ajoutée(s)`); }
      }
    }
    ui.notifications.info(`Scène d'essai remise : ${bilan.join(", ")}.`);
    if (erreurs) ui.notifications.warn(`${erreurs} jeton(s) n'ont pas pu être remis entièrement (détail dans la console F12).`);
  } catch (e) {
    console.error("Torg-MJ | remettre la scène d'essai", e);
    ui.notifications.error("Impossible de remettre la scène d'essai (voir la console F12).");
  }
}
globalThis.TorgSceneEssai = { remettre: remettreSceneEssai };
Hooks.on("getSceneControlButtons", (controls) => {
  try {
    if (!game.user.isGM || !actif("sceneEssai")) return;
    const tok = controls.tokens ?? controls.token; if (!tok?.tools) return;
    tok.tools.teSceneEssai = { name: "teSceneEssai", order: 101, button: true,
      title: "Remettre la scène d'essai (PNJ soignés, statuts retirés, copies…)", icon: "fa-solid fa-arrows-rotate",
      onChange: () => remettreSceneEssai() };
  } catch (e) { console.warn("Torg-MJ | bouton scène d'essai", e); }
});
Hooks.once("ready", () => setTimeout(async () => {
  try {
    if (!estMJActif() || !actif("sceneEssai")) return;
    const cmd = "TorgSceneEssai?.remettre?.()";
    if (game.macros.some(m => m.command === cmd)) return;
    await Macro.create({ name: "Remettre la scène d'essai", type: "script", command: cmd, img: "icons/svg/regen.svg" });
  } catch (e) { console.warn("Torg-MJ | macro scène d'essai", e); }
}, 3500));

/* ===== 87. Écran qui réagit à l'état du héros =====
   Chez le SEUL joueur qui possède le personnage : bord rouge qui pulse doucement quand son PJ est mal en point
   (2 Blessures sur 3, ou Choc à 2 du maximum), plus fort à KO ; s'éteint quand ça redescend.
   Sur tous les écrans : bref flash rouge (0,4 s) quand un coup inflige une Blessure à un PJ.
   Profil d'ordinateur : faible = bord fixe, pas de flash ; moyen = pulsation lente.
   CSS pur, calque fixe qui ne capte pas la souris : aucun effet sur la carte. Seuils : ecran-etat.js.
   Case « ecranEtat » (Fonctions Torg-MJ) + réglage du joueur « ecranEtatPerso ». */
const EE = {
  vus: new Map(),       // uuid de l'acteur → Blessures connues (pour repérer un nouveau coup)
  estPJ: (a) => !!a && a.type !== "vehicle" && (a.type === "stormknight" || a.hasPlayerOwner),
  on() { try { return actif("ecranEtat") && game.settings.get(MOD, "ecranEtatPerso") !== false; } catch (e) { return false; } },
  calque() {
    let c = document.getElementById("te-ecran-etat");
    if (!c) { c = document.createElement("div"); c.id = "te-ecran-etat"; c.setAttribute("aria-hidden", "true"); document.body.appendChild(c); }
    return c;
  },
  // Le personnage du joueur (game.user.character), sinon le premier PJ dont il est propriétaire ;
  // son jeton non lié sur la scène affichée prime (c'est lui qui prend les coups)
  mesPJ() {
    if (game.user.isGM) return [];
    const base = game.user.character?.type === "stormknight" ? game.user.character
      : game.actors.find(a => a.type === "stormknight" && a.isOwner);
    if (!base) return [];
    const jeton = (canvas?.scene?.tokens ?? []).find(td => !td.actorLink && td.actorId === base.id && td.actor?.isOwner);
    return [jeton?.actor ?? base];
  },
  maj() {
    try {
      const niv = EE.on() ? Math.max(0, ...EE.mesPJ().map(a => niveauEtat(a.system, a.statuses))) : 0;
      if (!niv && !document.getElementById("te-ecran-etat")) return;
      const c = EE.calque();
      c.classList.toggle("te-ee-1", niv === 1); c.classList.toggle("te-ee-2", niv === 2);
      const mode = modeAnimation(perfNiv());
      c.classList.toggle("te-ee-fixe", mode === "fixe"); c.classList.toggle("te-ee-lent", mode === "lent");
    } catch (e) { console.warn("Torg-MJ | écran état", e); }
  },
  flash() {
    try {
      if (!EE.on() || perfNiv() <= 0) return;
      let f = document.getElementById("te-ecran-flash");
      if (!f) { f = document.createElement("div"); f.id = "te-ecran-flash"; f.setAttribute("aria-hidden", "true"); document.body.appendChild(f); }
      f.classList.remove("te-flash"); void f.offsetWidth; f.classList.add("te-flash");
      clearTimeout(EE._t); EE._t = setTimeout(() => f.classList.remove("te-flash"), 450);
    } catch (e) {}
  },
  memoriser(a) { if (EE.estPJ(a) && !EE.vus.has(a.uuid)) EE.vus.set(a.uuid, Number(a.system?.wounds?.value) || 0); },
  suivre(a) {
    if (!EE.estPJ(a)) return;
    const w = Number(a.system?.wounds?.value) || 0, avant = EE.vus.get(a.uuid);
    EE.vus.set(a.uuid, w);
    if (blessureInfligee(avant, w)) EE.flash();
  },
  remplir() {
    for (const a of game.actors) EE.memoriser(a);
    for (const td of canvas?.scene?.tokens ?? []) if (!td.actorLink && td.actor) EE.memoriser(td.actor);
  }
};
Hooks.once("init", () => game.settings.register(MOD, "ecranEtatPerso", {
  name: "Bord rouge quand mon héros est mal en point",
  hint: "Le bord de ton écran pulse en rouge quand ton personnage a 2 Blessures (ou presque tout son Choc), plus fort s'il est KO, et un bref flash quand un héros prend une Blessure. Décoche si ça te gêne.",
  scope: "client", config: true, type: Boolean, default: true, onChange: () => EE.maj()
}));
Hooks.once("ready", () => { EE.remplir(); EE.maj(); });
Hooks.on("canvasReady", () => { EE.remplir(); EE.maj(); });
Hooks.on("updateActor", (a, ch) => {
  if (!foundry.utils.hasProperty(ch, "system")) return;
  EE.suivre(a);
  if (!game.user.isGM && a.isOwner) EE.maj();
});
Hooks.on("updateToken", (td, ch) => {   // jetons non liés : les changements passent par le delta du jeton
  if (td.actorLink || !td.actor || !("delta" in ch || "actorData" in ch)) return;
  EE.suivre(td.actor);
  if (!game.user.isGM && td.actor.isOwner) EE.maj();
});
const eeEffet = (ef) => { const a = ef?.parent; if (a?.documentName === "Actor" && !game.user.isGM && a.isOwner) EE.maj(); };
Hooks.on("createActiveEffect", eeEffet);
Hooks.on("deleteActiveEffect", eeEffet);
Hooks.on("updateActiveEffect", eeEffet);
globalThis.TorgEcranEtat = { maj: () => EE.maj(), flash: () => EE.flash(), niveau: niveauEtat };

/* ===== 87. Mode simple joueur et rappels « C'est à toi » (logique : mode-simple.js) =====
   Mode simple (Fonctions Torg-MJ « modeSimple », chaque joueur peut le couper pour lui) : chez les joueurs,
   la barre de droite ne garde que Chat, Combat, Acteurs, Journal, Paramètres, et les outils de gauche
   ne gardent que Jetons (sélection, cible, règle). Rien n'est supprimé : les onglets sont seulement cachés à l'écran.
   Rappels de tour (« rappelsTour ») : quand le camp du joueur joue et que son personnage n'a pas fini,
   un petit encart non bloquant rappelle les 4 gestes. Pendant 2 rounds, puis plus jamais (🆘 → Rappels de combat). */
Hooks.once("init", () => {
  game.settings.register(MOD, "modeSimplePerso", {
    name: "Mode simple pour moi (joueurs)",
    hint: "Cache les onglets et outils inutiles pour jouer (Cartes, Objets, Tables, Compendiums…). L'onglet Playlists reste : c'est là que le joueur règle son volume. Décoche si tu connais Foundry et veux tout voir. Sans effet pour le MJ.",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => appliquerModeSimple(true)
  });
  game.settings.register(MOD, "rappelsTourPerso", {
    name: "Rappels « C'est à toi » en combat (pour moi)",
    hint: "Pendant tes 2 premiers rounds de combat (puis un dernier rappel court), un petit encart rappelle quoi faire quand ton camp joue. Décoche pour ne pas l'avoir.",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => RT.evaluer()
  });
});
const modeSimpleActif = () => {
  try { return !game.user.isGM && actif("modeSimple") && game.settings.get(MOD, "modeSimplePerso") !== false; } catch (e) { return false; }
};
// Barre latérale : on cache les boutons d'onglets (et leur <li>), on les remet si le mode est coupé
function appliquerOngletsSimples() {
  try {
    const simple = modeSimpleActif();
    const boutons = [...document.querySelectorAll('#sidebar-tabs [data-tab], #sidebar nav [data-action="tab"][data-tab]')];
    const presents = [...new Set(boutons.map(b => b.dataset.tab))];
    const masquer = new Set(simple ? ongletsAMasquer(presents) : []);
    for (const b of boutons) {
      const cible = (b.parentElement?.tagName === "LI" && b.parentElement.children.length === 1) ? b.parentElement : b;
      if (masquer.has(b.dataset.tab)) { cible.style.display = "none"; cible.dataset.teSimple = "1"; }
      else if (cible.dataset.teSimple) { cible.style.display = ""; delete cible.dataset.teSimple; }
    }
    // onglet actif devenu caché : retour au chat
    const actifOnglet = ui.sidebar?.tabGroups?.primary ?? ui.sidebar?.activeTab;
    if (simple && actifOnglet && ONGLETS_MASQUES.includes(actifOnglet)) {
      if (ui.sidebar?.changeTab) ui.sidebar.changeTab("chat", "primary"); else ui.sidebar?.activateTab?.("chat");
    }
  } catch (e) { console.warn("Torg-MJ | mode simple (onglets)", e); }
}
function appliquerModeSimple(redessinerOutils = false) {
  document.body.classList.toggle("te-mode-simple", modeSimpleActif());
  appliquerOngletsSimples();
  if (!redessinerOutils) return;
  try { ui.controls?.render?.({ reset: true }); } catch (e) { try { ui.controls?.render?.(); } catch (e2) {} }
}
Hooks.on("getSceneControlButtons", (controls) => {
  try { if (modeSimpleActif()) filtrerControles(controls); } catch (e) { console.warn("Torg-MJ | mode simple (outils)", e); }
});
// Outil actif caché (ex. le joueur était sur Notes) : retour aux Jetons
Hooks.on("renderSceneControls", (app) => {
  try {
    if (!modeSimpleActif()) return;
    const nom = app?.control?.name ?? app?.activeControl;
    if (nom && !CONTROLES_GARDES.includes(nom) && typeof app.activate === "function") app.activate({ control: "tokens" });
  } catch (e) {}
});
Hooks.on("renderSidebar", () => setTimeout(appliquerOngletsSimples, 0));
Hooks.once("ready", () => { appliquerModeSimple(true); setTimeout(appliquerOngletsSimples, 1500); });

const RT = {
  _cle: null, _court: null,
  permis() {
    const c = game.combat;
    let perso = true; try { perso = game.settings.get(MOD, "rappelsTourPerso"); } catch (e) {}
    return rappelPermis({ estMJ: game.user.isGM, fonctionMJ: actif("rappelsTour"), perso, demarre: c?.started, round: c?.round });
  },
  monTour() {
    const c = game.combat; if (!c) return null;
    const turns = (c.turns ?? []).map(t => ({
      id: t.id, nom: t.name, disposition: t.token?.disposition ?? null,
      turnTaken: !!t.turnTaken, isWaiting: !!t.isWaiting,
      mien: estMonActeur(t.actor, game.user.id, game.user.character?.id)
    }));
    return aMoiDeJouer(turns);
  },
  fermer() { document.getElementById("te-rappel-tour")?.remove(); },
  _ferme: null,
  _cleTour(moi) { return `${game.combat?.id}:${game.combat?.round}:${moi?.id}`; },
  montrer(moi, mode = "complet") {
    if (RT._ferme === RT._cleTour(moi)) return;   // fermé à la main pour ce tour : on ne le remontre pas
    let el = document.getElementById("te-rappel-tour");
    if (el && el.dataset.combattant === moi.id && el.dataset.mode === mode) return;
    el?.remove();
    el = document.createElement("div");
    el.id = "te-rappel-tour"; el.dataset.combattant = moi.id; el.dataset.mode = mode;
    el.setAttribute("role", "status");
    if (perfNiv() > 0) el.classList.add("te-anim");
    const fermer = `<button type="button" class="te-rt-fermer" data-tooltip="Fermer"><i class="fa-solid fa-xmark"></i></button>`;
    if (mode === "court") el.innerHTML = `${fermer}<div class="te-rt-titre">⚔️ À toi, ${echapper(moi.nom ?? "")} !</div><div>${libelles(RAPPEL_COURT)}</div>`;
    else el.innerHTML = `${fermer}
      <div class="te-rt-titre">⚔️ C'est à toi, ${echapper(moi.nom ?? "")} !</div>
      <ol>${lignesRappel().map(l => `<li>${libelles(l)}</li>`).join("")}</ol>
      <div class="te-rt-cartes">${libelles(RAPPEL_CARTES)}</div>`;
    el.querySelector(".te-rt-fermer").addEventListener("click", () => { RT._ferme = RT._cleTour(moi); RT.fermer(); });
    document.body.append(el);
  },
  async evaluer() {
    try {
      if (game.user.isGM) return;
      if (!RT.permis()) return RT.fermer();
      const moi = RT.monTour();
      if (!moi) return RT.fermer();
      const c = game.combat, cle = `${c.id}:${c.round}`;
      const d = decider(game.user.getFlag(MOD, "rappelsTour") ?? etatVide(), c.id, c.round);
      // le court reste affiché pendant son round, même après l'écriture du flag « fini »
      if (RT._court === cle) return RT.montrer(moi, "court");
      if (d.change && RT._cle !== cle) {
        RT._cle = cle;
        if (d.mode === "court") RT._court = cle;
        await game.user.setFlag(MOD, "rappelsTour", d.etat);
      }
      if (d.montrer) RT.montrer(moi, d.mode); else RT.fermer();
    } catch (e) { console.warn("Torg-MJ | rappels de tour", e); }
  },
  async reactiver() {
    try {
      await game.user.setFlag(MOD, "rappelsTour", etatVide());
      RT._cle = null; RT._ferme = null; RT._court = null;
      if (game.settings.get(MOD, "rappelsTourPerso") === false) await game.settings.set(MOD, "rappelsTourPerso", true);
      if (!actif("rappelsTour")) return ui.notifications.info("Les rappels de combat sont coupés par le MJ (Fonctions Torg-MJ).");
      ui.notifications.info("Rappels de combat réactivés : ils s'afficheront pendant tes 2 prochains rounds de combat.");
      RT.evaluer();
    } catch (e) { console.warn("Torg-MJ | rappels de tour", e); ui.notifications.warn("Les rappels n'ont pas pu être réactivés."); }
  }
};
let _rtT = null;
const _rtEval = () => { clearTimeout(_rtT); _rtT = setTimeout(() => RT.evaluer(), 250); };
for (const h of ["updateCombat", "updateCombatant", "createCombatant", "deleteCombatant", "combatStart", "canvasReady"]) Hooks.on(h, () => _rtEval());
Hooks.on("deleteCombat", () => { RT.fermer(); _rtEval(); });
Hooks.on("createActiveEffect", _rtEval); Hooks.on("deleteActiveEffect", _rtEval);   // statut « waiting »
Hooks.once("ready", () => setTimeout(_rtEval, 2000));
globalThis.TorgModeSimple = { actif: modeSimpleActif, appliquer: appliquerModeSimple, rappel: () => RT.evaluer(), reactiverRappels: () => RT.reactiver() };

/* ===== Fenêtre de jet du système (TestDialog) : actions et cibles multiples expliquées aux 4 premières ouvertures =====
   Valeurs lues dans le système torgeternity (config.js : multipleActions et targets ; test-dialog.js : MULTITARGET).
   Joueurs seulement, coupé avec le tuto (case « tuto » ou « Tuto et bouton 🆘 pour moi »). Rien n'est modifié dans le jet. */
const AIDE_MULTI_MAX = 4;
const _teDialoguesVus = new WeakSet();
Hooks.once("init", () => game.settings.register(MOD, "aideMultiVues", { scope: "client", config: false, type: Number, default: 0 }));
// Retiré le 26/12 (Jérémy) : l'encadré agrandissait la fenêtre de jet et cachait le bouton « Lancer ».
// L'explication reste dans le tuto (étapes action-multiple et cible-multiple).
const AIDE_MULTI_DANS_JET = false;
Hooks.on("renderTestDialog", (app, element) => {
  try {
    if (!AIDE_MULTI_DANS_JET) return;
    if (game.user.isGM || !tutoVisible()) return;
    const racine = element instanceof HTMLElement ? element : app.element;
    const champ = racine?.querySelector('input[name="multiModifier"]'); if (!champ) return;
    let vues = 0; try { vues = Number(game.settings.get(MOD, "aideMultiVues")) || 0; } catch (e) {}
    if (!_teDialoguesVus.has(app)) {
      if (vues >= AIDE_MULTI_MAX) return;
      _teDialoguesVus.add(app);
      vues += 1; game.settings.set(MOD, "aideMultiVues", vues).catch?.(() => {});
    }
    if (racine.querySelector(".te-aide-multi")) return;
    const bloc = champ.closest("fieldset")?.parentElement?.parentElement; if (!bloc) return;
    const d = document.createElement("div"); d.className = "te-aide-multi";
    d.innerHTML = `<b>Actions et cibles multiples</b> (rappel ${Math.min(vues, AIDE_MULTI_MAX)}/${AIDE_MULTI_MAX}) :
      <b>plusieurs actions</b> dans le même tour = malus sur chacune (2 → −2, 3 → −4, 4 → −6) ;
      <b>plusieurs cibles</b> avec une seule action = malus (2 → −2, 3 → −4, 4 → −6, 5 → −8, 6 → −10 ; réglé seul d'après tes cibles, une arme à Explosion compte pour une).
      <b>Les deux se cumulent</b> : 2 actions, chacune sur 2 cibles = −4.`;
    bloc.before(d);
  } catch (e) { console.warn("Torg-MJ | aide actions multiples", e); }
});
