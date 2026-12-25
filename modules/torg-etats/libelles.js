/* Noms des boutons du système Torg Eternity, lus dans sa traduction : le tuto, les rappels et l'aide
   affichent le nom que le joueur voit vraiment à l'écran (« Lancer » en français, « Roll » en anglais).
   Dans un texte, ⟦roll⟧ est remplacé par le nom du bouton. Clé absente de la traduction = nom anglais. */
export const LIBELLES = {
  roll: ["torgeternity.sheetLabels.roll", "Roll"],
  done: ["torgeternity.combat.endMyTurn", "Done"],
  poss: ["torgeternity.chatText.possibility", "Possibility"],
  damage: ["torgeternity.sheetLabels.applyDamage", "Damage"],
  soak: ["torgeternity.sheetLabels.soakDamage", "Soak"],
  applySoak: ["torgeternity.sheetLabels.applySoak", "Apply Soak"],
  play: ["torgeternity.dialogPrompts.playCard", "Play"],
  pool: ["torgeternity.dialogPrompts.cardPooled", "In Pool?"],
  stats: ["torgeternity.sheetLabels.stats", "Stats"],
  perks: ["torgeternity.sheetLabels.perks", "Perks"],
  gear: ["torgeternity.sheetLabels.gear", "Gear"],
  powers: ["torgeternity.sheetLabels.powers", "Powers"],
  effects: ["torgeternity.sheetLabels.effects", "Effects"],
  notes: ["torgeternity.sheetLabels.notes", "Notes"],
  unarmed: ["torgeternity.sheetLabels.unarmed", "Unarmed"],
  drawDestiny: ["torgeternity.dialogPrompts.drawDestiny", "Draw Destiny"]
};
// traduction française du système lue dans son fichier (pour le journal d'aide, écrit une fois quelle que soit la langue du MJ)
export async function i18nFrancais() {
  try {
    const r = await fetch(`systems/${game.system.id}/lang/fr.json`); if (!r.ok) return game.i18n;
    const fr = await r.json();
    return { localize: (k) => k.split(".").reduce((a, b) => a?.[b], fr) ?? k };
  } catch (e) { return game.i18n; }
}
export function nomBouton(cle, i18n = globalThis.game?.i18n) {
  const def = LIBELLES[cle]; if (!def) return cle;
  try { const v = i18n?.localize?.(def[0]); if (v && v !== def[0]) return v; } catch (e) {}
  return def[1];
}
// bilingue : « Ann. Dom. (Soak) », pour le journal d'aide partagé (écrit une fois, lu par tous les joueurs)
export function libelles(texte, i18n = globalThis.game?.i18n, { bilingue = false } = {}) {
  return String(texte ?? "").replace(/⟦(\w+)⟧/g, (m, c) => {
    if (!LIBELLES[c]) return m;
    const n = nomBouton(c, i18n);
    return bilingue && n !== LIBELLES[c][1] ? `${n} (${LIBELLES[c][1]})` : n;
  });
}
