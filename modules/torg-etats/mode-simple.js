/* Torg-MJ | Mode simple joueur et rappels de tour : logique pure (testable hors Foundry).
   Mode simple : pour les joueurs (jamais le MJ), la barre latérale ne garde que Chat, Combat, Acteurs, Journal,
   Paramètres ; les contrôles de scène de gauche ne gardent que Jetons (sélection, cible, règle) et la mesure.
   Rappels de tour : pendant les 2 premiers rounds où le camp du joueur joue, un encart « C'est à toi ».
   Suivi de combat Torg (système 14.8) : camp contre camp. Le camp qui joue = la disposition du premier combattant
   (ordre du suivi) qui n'a pas encore joué (system.turnTaken) et n'attend pas (statut « waiting »). */

// Onglets de la barre latérale (noms Foundry v13/v14 : Sidebar.TABS)
export const ONGLETS_GARDES = ["chat", "combat", "actors", "journal", "settings"];
export const ONGLETS_MASQUES = ["cards", "items", "tables", "playlists", "compendium", "scenes"];
// Seuls les onglets connus et inutiles sont masqués : un onglet ajouté par un module reste visible.
export function ongletsAMasquer(presents) {
  return (presents ?? []).filter(t => ONGLETS_MASQUES.includes(t));
}

// Contrôles de scène gardés (v13/v14 : « tokens » contient sélection, cible et règle ; v12 : « token », « measure »)
export const CONTROLES_GARDES = ["tokens", "token", "measure"];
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

// Compteur par utilisateur : { rounds: ["combatId:round", …], fini }. Compte les rounds où le rappel a été montré.
export function etatVide() { return { rounds: [], fini: false }; }
export function normaliser(etat) {
  const r = Array.isArray(etat?.rounds) ? etat.rounds.filter(x => typeof x === "string") : [];
  return { rounds: r, fini: !!etat?.fini };
}
// Le rappel peut-il s'afficher pour ce round ? Renvoie { montrer, etat, change }.
// Le même round peut se remontrer (rechargement, 2e personnage) sans être recompté.
export function decider(etat, combatId, round, max = ROUNDS_RAPPEL) {
  const e = normaliser(etat);
  if (!combatId || !(Number(round) >= 1)) return { montrer: false, etat: e, change: false };
  const cle = `${combatId}:${Number(round)}`;
  if (e.rounds.includes(cle)) return { montrer: !e.fini, etat: e, change: false };
  if (e.fini || e.rounds.length >= max) {
    const change = !e.fini; e.fini = true;
    return { montrer: false, etat: e, change };
  }
  e.rounds.push(cle);
  return { montrer: true, etat: e, change: true };
}

// Conditions générales d'affichage (hors « à moi de jouer »)
export function rappelPermis({ estMJ, fonctionMJ, perso, demarre, round }) {
  return !estMJ && fonctionMJ !== false && perso !== false && !!demarre && Number(round) >= 1;
}

// Contenu de l'encart (texte court, HTML sûr : aucune donnée extérieure sauf le nom échappé par l'appelant)
export function lignesRappel() {
  return [
    "<b>Cible</b> l'ennemi : <b>Ctrl + clic</b> sur son jeton (ou survole-le et appuie sur <b>T</b>).",
    "<b>Glisse ton arme</b> sur lui. Ou : le <b>d20</b> à côté de l'arme, puis <b>Roll</b>.",
    "Raté ? Bouton <b>Possibility</b> sous ton jet, dans le chat.",
    "Fini ? Coche le <b>✔</b> à côté de ton nom (suivi de combat) ou <b>Done</b>."
  ];
}
export const RAPPEL_CARTES = "Cartes : hors combat, depuis ta <b>main</b> (H) ; en combat, celles de ta <b>Réserve</b>.";
