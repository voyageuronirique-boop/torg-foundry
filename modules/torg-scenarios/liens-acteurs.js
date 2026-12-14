/* Torg Scénarios : liens automatiques vers les PNJ, menaces, créatures et véhicules dans les journaux.
   Au moment de l'AFFICHAGE (rien n'est écrit dans le journal) : un titre, un texte en gras ou la première case
   d'un tableau dont le texte est exactement le nom d'un acteur (monde d'abord, sinon compendiums) devient un lien
   cliquable (ouvre la fiche) et glissable sur la carte. Marche pour tous les journaux, y compris les futurs. */
const MOD_L = "torg-scenarios";
const sansAccent = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
// clé de comparaison : sans accents, sans parenthèses ni « (fiche maison) », sans ponctuation
const cleNom = (t) => sansAccent(t).replace(/\([^)]*\)/g, " ").replace(/[«»"'’:]/g, " ").replace(/[^a-z0-9]+/g, " ").trim();

let _index = null;
async function indexActeurs() {
  if (_index) return _index;
  const m = new Map();
  const ajouter = (nom, uuid, prio) => {
    const k = cleNom(nom); if (k.length < 4) return;
    const e = m.get(k); if (!e || prio < e.prio) m.set(k, { uuid, nom, prio });
  };
  for (const a of game.actors) ajouter(a.name, a.uuid, 0);
  for (const p of game.packs.filter(p => p.documentName === "Actor" && p.visible !== false)) {
    try { const idx = await p.getIndex(); for (const e of idx) ajouter(e.name, e.uuid ?? `Compendium.${p.collection}.Actor.${e._id}`, 1); } catch (e) {}
  }
  _index = m;
  return m;
}
const oublier = () => { _index = null; };
for (const h of ["createActor", "deleteActor", "updateActor", "updateCompendium"]) Hooks.on(h, oublier);

async function lierActeurs(racine) {
  if (!racine || !game.settings.get(MOD_L, "liensActeurs")) return;
  if (!game.user.isGM && game.settings.get(MOD_L, "liensActeursMJ")) return;
  const idx = await indexActeurs(); if (!idx.size) return;
  // pas le titre de la page lui-même (en-tête) : seulement le texte
  const cibles = [...racine.querySelectorAll("h1, h2, h3, h4, h5, strong, b, th, td:first-child, dt")]
    .filter(el => !el.closest(".journal-page-header, header, .window-header, .sheet-header, nav, .directory, .journal-sidebar"));
  const TE = foundry.applications.ux.TextEditor.implementation;
  for (const el of cibles) {
    if (el.dataset.teLien || el.closest("a, .content-link, .te-lien-acteur") || el.querySelector("a, .content-link, img")) continue;
    el.dataset.teLien = "1";
    const texte = el.textContent.trim(); if (!texte || texte.length > 70) continue;
    let e = idx.get(cleNom(texte));
    // « Cobra transformé (fiche maison) » → « Cobra transformé (maison) » ; « Scorpion de pierre géant » → idem
    if (!e) { const k = cleNom(texte).replace(/\b(fiche|maison|du livre)\b/g, " ").replace(/\s+/g, " ").trim(); if (k.length >= 4) e = idx.get(k) ?? [...idx.entries()].find(([c]) => c.replace(/\bmaison\b/g, "").replace(/\s+/g, " ").trim() === k)?.[1]; }
    if (!e) continue;
    try {
      const html = await TE.enrichHTML(`@UUID[${e.uuid}]{${texte.replace(/[\[\]{}]/g, "")}}`);
      const tmp = document.createElement("span"); tmp.className = "te-lien-acteur"; tmp.innerHTML = html;
      el.replaceChildren(tmp);
    } catch (er) { console.warn("Torg-MJ | lien acteur", er); }
  }
}

Hooks.once("init", () => {
  game.settings.register(MOD_L, "liensActeurs", {
    name: "Liens automatiques vers les PNJ et menaces dans les journaux",
    hint: "Un titre, un texte en gras ou la 1re case d'un tableau qui porte le nom exact d'un acteur (monde ou compendium) devient un lien vers sa fiche. Rien n'est écrit dans le journal.",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD_L, "liensActeursMJ", {
    name: "… seulement pour le MJ", hint: "Coché : les joueurs ne voient pas ces liens (ils ne pourraient pas ouvrir les fiches de menaces de toute façon).",
    scope: "world", config: true, type: Boolean, default: true
  });
});
// pages de journal (fenêtre classique, Monk's Enhanced Journal, page affichée seule)
Hooks.on("renderApplicationV2", (app, el) => {
  try {
    const d = app.document;
    if (!(d instanceof JournalEntry || d instanceof JournalEntryPage) && !el?.classList?.contains("journal-sheet")) return;
    setTimeout(() => lierActeurs(el), 50);
    setTimeout(() => lierActeurs(el), 600);   // pages chargées après coup
  } catch (e) {}
});
Hooks.on("renderJournalEntryPageSheet", (app, el) => { try { setTimeout(() => lierActeurs(el instanceof HTMLElement ? el : el?.[0]), 50); } catch (e) {} });

/* Clic sur un de ces liens : on ouvre la FICHE nous-mêmes. Sinon Monk's Enhanced Journal ouvre l'acteur dans
   un onglet de journal, qui reste noir (« Create New Entry / Vu récemment »). Écoute posée sur la fenêtre,
   en phase de capture : elle passe avant celle de Monk's. Le glisser sur la carte n'est pas touché. */
window.addEventListener("click", async (ev) => {
  const a = ev.target?.closest?.(".te-lien-acteur a.content-link, .te-bandeau-scene a.content-link"); if (!a || ev.button !== 0) return;
  ev.preventDefault(); ev.stopImmediatePropagation(); ev.stopPropagation();
  try {
    const d = await fromUuid(a.dataset.uuid);
    // carte : clic = l'afficher pour moi (sans la montrer aux joueurs) ; Maj+clic = l'activer pour tout le monde
    if (d?.documentName === "Scene") { if (ev.shiftKey && game.user.isGM) { await d.activate(); ui.notifications.info(`Carte « ${d.name} » activée pour tous.`); } else await d.view(); return; }
    if (d?.sheet) d.sheet.render({ force: true }); else ui.notifications.warn("Fiche introuvable.");
  }
  catch (e) { console.warn("Torg-MJ | ouverture fiche", e); }
}, true);
