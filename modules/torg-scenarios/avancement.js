// Torg Scénarios — avancement de la campagne (MJ seul)
//  • « ✓ Terminée » sur les scènes (onglet Scènes) et sur les pages de journal, synchronisé :
//    une scène et les pages liées par ses épingles 📖 se cochent ensemble.
//  • À l'ouverture du monde, le MJ revient sur la dernière scène qu'il regardait
//    (les joueurs, eux, arrivent toujours sur la scène active).
// Tout est stocké dans des flags « torg-scenarios.finie » : si le module est désactivé, rien n'est perdu.
const MOD = "torg-scenarios";
const FLAG = "finie";
const estFinie = (doc) => !!doc?.getFlag?.(MOD, FLAG);

/* ---------- Liens scène ↔ pages (épingles de la scène qui pointent vers une page) ---------- */
function pagesDeScene(sc) {
  const out = [];
  for (const n of sc?.notes ?? []) {
    if (!n.entryId || !n.pageId) continue;
    const p = game.journal.get(n.entryId)?.pages.get(n.pageId);
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}
const scenesDePage = (p) => game.scenes.filter(sc => sc.notes.some(n => n.entryId === p.parent?.id && n.pageId === p.id));

async function marquerScene(sc, val) {
  if (!game.user.isGM || !sc) return;
  await sc.setFlag(MOD, FLAG, val);
  for (const p of pagesDeScene(sc)) if (estFinie(p) !== val) await p.setFlag(MOD, FLAG, val);
  rafraichir();
}
async function marquerPage(p, val) {
  if (!game.user.isGM || !p) return;
  await p.setFlag(MOD, FLAG, val);
  for (const sc of scenesDePage(p)) {
    // Une scène est terminée quand toutes ses pages liées le sont
    const v = val ? pagesDeScene(sc).every(estFinie) : false;
    if (estFinie(sc) !== v) await sc.setFlag(MOD, FLAG, v);
  }
  rafraichir();
}

/* ---------- Onglet Scènes : coche sur chaque scène + menu clic droit ---------- */
function decorerScenes(el) {
  if (!game.user.isGM || !el) return;
  for (const li of el.querySelectorAll(".directory-item[data-entry-id]")) {
    const sc = game.scenes.get(li.dataset.entryId); if (!sc) continue;
    const f = estFinie(sc);
    li.classList.toggle("te-finie", f);
    let b = li.querySelector(".te-coche-scene");
    if (!b) {
      b = document.createElement("a"); b.className = "te-coche-scene";
      b.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); marquerScene(game.scenes.get(li.dataset.entryId), !estFinie(game.scenes.get(li.dataset.entryId))); });
      b.addEventListener("dblclick", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
      li.append(b);
    }
    if (b.dataset.etat === String(f)) continue;      // rien à changer (évite de redessiner pour rien)
    b.dataset.etat = String(f);
    b.innerHTML = f ? '<i class="fa-solid fa-square-check"></i>' : '<i class="fa-regular fa-square"></i>';
    b.dataset.tooltip = f ? "Scène terminée — cliquer pour la remettre à jouer" : "Marquer la scène comme terminée";
  }
}
Hooks.on("renderSceneDirectory", (app, el) => decorerScenes(el instanceof HTMLElement ? el : el?.[0]));
Hooks.on("getSceneContextOptions", (app, options) => {
  const sc = (li) => game.scenes.get(li.dataset.entryId);
  options.push(
    { label: "Marquer terminée", icon: '<i class="fa-solid fa-square-check"></i>', visible: li => game.user.isGM && !estFinie(sc(li)), onClick: (e, li) => marquerScene(sc(li), true) },
    { label: "Remettre à jouer", icon: '<i class="fa-regular fa-square"></i>', visible: li => game.user.isGM && estFinie(sc(li)), onClick: (e, li) => marquerScene(sc(li), false) }
  );
});

/* ---------- Journaux : bouton « Terminée » dans le pied de page + ✓ dans le sommaire ---------- */
const pageParId = (id) => { for (const j of game.journal) { const p = j.pages.get(id); if (p) return p; } return null; };
function pageCourante(fenetre) {
  const id = fenetre.querySelector(".journal-sidebar li.page.active[data-page-id], .toc li.page.active[data-page-id]")?.dataset.pageId
    ?? fenetre.querySelector(".journal-entry-page[data-page-id]")?.dataset.pageId;
  return id ? pageParId(id) : null;
}
function decorerJournal(fenetre) {
  // Sommaire de gauche : ✓ et grisé pour les pages terminées
  for (const li of fenetre.querySelectorAll("li.page[data-page-id]")) {
    const p = pageParId(li.dataset.pageId); if (!p) continue;
    li.classList.toggle("te-finie", estFinie(p));
  }
  // Boutons de page qui n'ont qu'une icône : on écrit en clair ce qu'ils font (une seule fois)
  for (const [act, txt] of [["previousPage", "Page précédente"], ["nextPage", "Page suivante"]]) {
    for (const nb of fenetre.querySelectorAll(`[data-action="${act}"]`)) {
      if (nb.querySelector(".te-nav-libelle") || nb.textContent.trim()) continue;
      const s = document.createElement("span"); s.className = "te-nav-libelle"; s.textContent = txt;
      if (act === "previousPage") nb.append(s); else nb.prepend(s);
    }
  }
  // Pied de page : bouton entre « précédente » et « suivante »
  const pied = fenetre.querySelector("footer.action-buttons"); if (!pied || !pied.querySelector('[data-action="nextPage"]')) return;
  let b = pied.querySelector(".te-coche-page");
  if (!b) {
    b = document.createElement("button"); b.type = "button"; b.className = "te-coche-page";
    b.addEventListener("click", (ev) => { ev.preventDefault(); const p = pageCourante(fenetre); if (p) marquerPage(p, !estFinie(p)); });
    pied.querySelector('[data-action="nextPage"]').before(b);
  }
  const p = pageCourante(fenetre), f = estFinie(p), etat = `${p?.id}:${f}`;
  if (b.dataset.etat === etat) return;      // rien à changer : on ne touche pas au DOM (sinon l'observateur tournerait en boucle)
  b.dataset.etat = etat;
  b.disabled = !p; b.classList.toggle("actif", f);
  b.innerHTML = f ? '<i class="fa-solid fa-square-check"></i> Terminée' : '<i class="fa-regular fa-square"></i> Terminée ?';
  b.dataset.tooltip = f ? "Page jouée — cliquer pour la remettre à jouer" : "Cocher quand cette page est jouée (pour savoir où reprendre)";
}
function rafraichir() {
  if (!game.user.isGM) return;
  for (const f of document.querySelectorAll(".journal-sheet, .journal-entry, .monks-enhanced-journal")) decorerJournal(f);
  decorerScenes(ui.scenes?.element);
}
let attente = false;
const plus_tard = () => { if (attente) return; attente = true; requestAnimationFrame(() => { attente = false; rafraichir(); }); };

Hooks.once("ready", () => {
  if (!game.user.isGM) return;
  // Le sommaire change de page active sans « render » (défilement, clic) : on observe les fenêtres de journal
  new MutationObserver((muts) => {
    for (const m of muts) {
      const t = m.target instanceof Element ? m.target : m.target?.parentElement;
      if (t?.closest?.(".journal-sheet, .journal-entry, .monks-enhanced-journal")) { plus_tard(); return; }
      for (const n of m.addedNodes ?? []) if (n instanceof Element && (n.matches?.(".journal-sheet, .journal-entry, .monks-enhanced-journal") || n.querySelector?.("footer.action-buttons"))) { plus_tard(); return; }
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  rafraichir();
});
Hooks.on("updateJournalEntryPage", plus_tard);
Hooks.on("updateScene", plus_tard);

/* ---------- Retour du MJ sur la dernière scène regardée ---------- */
Hooks.once("init", () => {
  game.settings.register(MOD, "retourDerniereScene", {
    name: "MJ : reprendre sur la dernière scène regardée",
    hint: "À l'ouverture du monde, le MJ revient sur la dernière carte ou illustration qu'il regardait. Les joueurs arrivent toujours sur la scène active (▶).",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "derniereScene", { scope: "client", config: false, type: String, default: "" });
});
Hooks.on("canvasReady", (c) => {
  if (!game.ready || !game.user.isGM || !c.scene) return;      // pendant le chargement, ce n'est pas un choix du MJ
  game.settings.set(MOD, "derniereScene", c.scene.id).catch(() => {});
});
Hooks.once("ready", async () => {
  if (!game.user.isGM || !game.settings.get(MOD, "retourDerniereScene")) return;
  const sc = game.scenes.get(game.settings.get(MOD, "derniereScene"));
  if (!sc || canvas.scene?.id === sc.id) return;
  try {
    await sc.view();
    const actif = game.scenes.active;
    ui.notifications.info(`Reprise sur « ${sc.name} »${actif && actif.id !== sc.id ? ` — les joueurs sont sur « ${actif.name} » (scène active)` : ""}.`);
  } catch (e) { console.warn(`${MOD} | retour à la dernière scène`, e); }
});
