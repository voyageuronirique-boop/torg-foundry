/* Torg-MJ | Mode simple joueur et rappels de tour : logique pure (testable hors Foundry).
   Mode simple : pour les joueurs (jamais le MJ), la barre latérale ne garde que Chat, Combat, Acteurs, Journal,
   Paramètres ; les contrôles de scène de gauche ne gardent que Jetons (sélection, cible, règle) et la mesure.
   Rappels de tour : pendant les 2 premiers rounds où le camp du joueur joue, un encart « C'est à toi ».
   Suivi de combat Torg (système 14.8) : camp contre camp. Le camp qui joue = la disposition du premier combattant
   (ordre du suivi) qui n'a pas encore joué (system.turnTaken) et n'attend pas (statut « waiting »). */

// Onglets de la barre latérale (noms Foundry v13/v14 : Sidebar.TABS)
export const ONGLETS_GARDES = ["chat", "combat", "actors", "journal", "playlists", "macros", "settings"];   // playlists : le curseur de volume du joueur
export const ONGLETS_MASQUES = ["cards", "items", "tables", "compendium", "scenes"];
// Seuls les onglets connus et inutiles sont masqués : un onglet ajouté par un module reste visible.
export function ongletsAMasquer(presents) {
  return (presents ?? []).filter(t => ONGLETS_MASQUES.includes(t));
}

// Contrôles de scène gardés (v13/v14 : « tokens » contient sélection, cible et règle ; v12 : « token », « measure »)
// « regions » et « templates » : gabarits de zone (grenade, souffle…) ; en v14 ils passent par l'outil Régions
export const CONTROLES_GARDES = ["tokens", "token", "measure", "templates", "regions"];
// controls : objet { nom: SceneControl } (v13+) ou tableau [{ name }] (v12). Renvoie les noms masqués.
export function filtrerControles(controls) {
  const masques = [];
  if (!controls) return masques;
  const liste = Array.isArray(controls) ? controls.map(c => [c?.name, c]) : Object.entries(controls);
  for (const [nom, c] of liste) {
    if (!c || typeof c !== "object" || CONTROLES_GARDES.includes(nom)) continue;
    if (c.visible === false) continue;
    c.visible = false; masques.push(nom);
  }
  return masques;
}

/* --- Rappels de tour --- */
export const ROUNDS_RAPPEL = 2;

// turns : [{ disposition, turnTaken, isWaiting }] dans l'ordre du suivi. null = personne à jouer.
export function campActif(turns) {
  const c = (turns ?? []).find(t => t && !t.turnTaken && !t.isWaiting);
  return c ? (c.disposition ?? null) : null;
}
// Mon combattant qui doit jouer maintenant (son camp joue, il n'a pas fini), sinon null. t.mien = il est à moi.
export function aMoiDeJouer(turns) {
  const camp = campActif(turns);
  if (camp === null) return null;
  return (turns ?? []).find(t => t && t.mien && !t.turnTaken && !t.isWaiting && t.disposition === camp) ?? null;
}

// Est-ce mon personnage ? Le mien (game.user.character) ou un acteur dont je suis propriétaire nommément
// (niveau 3 = OWNER, ce que pose « jouer pour un absent ») ; le droit « par défaut » ne compte pas.
export function estMonActeur(actor, userId, characterId) {
  if (!actor) return false;
  if (characterId && actor.id === characterId) return true;
  return Number(actor.ownership?.[userId]) === 3;
}

// Compteur par utilisateur : { rounds: ["combatId:round", …], fini }. Compte les rounds où le rappel a été montré.
// 2 rounds avec l'encart complet, puis 1 round avec un encart court (« dernier rappel »), puis plus rien.
export function etatVide() { return { rounds: [], fini: false }; }
export function normaliser(etat) {
  const r = Array.isArray(etat?.rounds) ? etat.rounds.filter(x => typeof x === "string") : [];
  return { rounds: r, fini: !!etat?.fini };
}
// Le rappel peut-il s'afficher pour ce round ? Renvoie { montrer, mode: "complet" | "court" | null, etat, change }.
// Le même round peut se remontrer (rechargement, 2e personnage) sans être recompté ; l'encart court ne sert qu'une fois.
export function decider(etat, combatId, round, max = ROUNDS_RAPPEL) {
  const e = normaliser(etat);
  const rep = (mode, change) => ({ montrer: !!mode, mode, etat: e, change });
  if (!combatId || !(Number(round) >= 1)) return rep(null, false);
  const cle = `${combatId}:${Number(round)}`;
  const idx = e.rounds.indexOf(cle);
  if (idx >= 0) return rep(!e.fini && idx < max ? "complet" : null, false);
  if (e.fini) return rep(null, false);
  e.rounds.push(cle);
  if (e.rounds.length <= max) return rep("complet", true);
  e.fini = true;
  return rep("court", true);
}

// Conditions générales d'affichage (hors « à moi de jouer »)
export function rappelPermis({ estMJ, fonctionMJ, perso, demarre, round }) {
  return !estMJ && fonctionMJ !== false && perso !== false && !!demarre && Number(round) >= 1;
}

// Contenu de l'encart (texte court, HTML sûr : aucune donnée extérieure sauf le nom échappé par l'appelant)
export function lignesRappel() {
  return [
    "<b>Bouge</b> : glisse ton jeton (si tu veux).",
    "<b>Cible</b> l'ennemi : garde <b>Ctrl</b> enfoncé et clique sur son jeton (ou survole-le et appuie sur <b>T</b>).",
    "<b>Glisse ton arme</b> sur lui. Ou : le <b>d20</b> à côté de l'arme, puis <b>⟦roll⟧</b>.",
    "Raté ? Ouvre l'onglet <b>Chat</b> (la bulle, à droite), puis <b>⟦poss⟧</b> sous ton jet.",
    "Fini ? <b>✔</b> à côté de ton nom. Puis, si tu veux, pose une carte : <b>Poser</b> sous la carte dans ta main."
  ];
}
export const RAPPEL_COURT = "<b>Cible</b> (Ctrl + clic) → <b>arme</b> → raté ? <b>Chat</b> → <b>⟦poss⟧</b> → <b>✔</b> → <b>Poser</b> une carte. Dernier rappel. Pour les revoir : <b>🆘 → Rappels de combat</b>.";
export const RAPPEL_CARTES = "Cartes : ta <b>main</b> (H). En combat, on joue celles posées en <b>Réserve</b> (case <b>⟦pool⟧</b>) avec <b>▶ ⟦play⟧</b>.";
