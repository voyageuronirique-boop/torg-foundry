/* Torg-MJ | Écran qui réagit à l'état du héros : seuils (logique pure, testable hors Foundry).
   Champs du système Torg Eternity (module/data/actor/common.js) :
   system.wounds.value / max (max = 3 par défaut), system.shock.value / max (max = Esprit).
   0 = rien · 1 = mal en point (bord rouge qui pulse doucement) · 2 = KO ou au bout (plus fort). */
const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

export function niveauEtat(sys, statuts) {
  const st = statuts instanceof Set ? statuts : new Set(statuts ?? []);
  const wv = n(sys?.wounds?.value), wm = n(sys?.wounds?.max) || 3;
  const sv = n(sys?.shock?.value), sm = n(sys?.shock?.max);
  // Fort : statut KO / mort, ou Choc / Blessures au-delà du maximum.
  // Choc = max ou Blessures = max restent au niveau 1 (le système plafonne la valeur ; le KO passe par le statut).
  if (st.has("unconscious") || st.has("dead") || st.has("dying")) return 2;
  if (sm > 0 && sv > sm) return 2;
  if (wm > 0 && wv > wm) return 2;
  // Mal en point : 2 Blessures sur 3 (wounds >= max − 1), ou Choc >= max − 2
  if (wv > 0 && wv >= wm - 1) return 1;
  if (sv > 0 && sm > 0 && sv >= sm - 2) return 1;
  return 0;
}

// Un coup vient d'infliger au moins une Blessure (la valeur connue a augmenté)
export function blessureInfligee(avant, apres) {
  if (avant === undefined || avant === null) return false;
  return n(apres) > n(avant);
}

// Classe d'animation selon le profil d'ordinateur (0 faible, 1 moyen, 2 bon)
export function modeAnimation(niveauPerf) {
  return niveauPerf <= 0 ? "fixe" : niveauPerf === 1 ? "lent" : "normal";
}
