/* Torg-MJ | Phares et projecteurs des véhicules : calculs purs (testables hors Foundry).
   Conventions :
   - « cap » du véhicule : 0 = haut de l'écran, 90 = droite, 180 = bas, 270 = gauche (sens des aiguilles d'une montre).
   - Les images de véhicules regardent vers le haut ; « avant » (Définir l'avant) dit où est l'avant dans l'image d'origine.
   - torg-etats tourne l'IMAGE elle-même (flag orient.angle, 8 directions) et laisse la rotation du jeton à 0.
   - Foundry : rotation 0 d'une source de lumière = cône tourné vers le BAS (d'où le +180°). */
const norm = (a) => ((Number(a) || 0) % 360 + 360) % 360;

// Cap réel du véhicule à l'écran
export function capVehicule({ orientAngle = 0, avant = 0, rotation = 0 } = {}) {
  return norm(norm(orientAngle) + norm(avant) + norm(rotation));
}

// Rotation à donner à la source de lumière Foundry pour éclairer vers le cap (+ décalage de balayage)
export function rotationLumiere(cap, decalage = 0) {
  return norm(norm(cap) + 180 + (Number(decalage) || 0));
}

// Balayage : décalage en degrés à l'instant t (secondes) ; aller-retour doux de ±amplitude sur une période
export function decalageBalayage(t, amplitude = 35, periode = 6) {
  return Math.round(Math.sin((2 * Math.PI * (Number(t) || 0)) / periode) * amplitude * 10) / 10;
}

// Images de balayage par seconde selon le profil d'ordinateur (0 faible, 1 moyen, 2 bon) : 0 = pas de balayage
export function cadenceBalayage(niveauPerf) {
  return niveauPerf <= 0 ? 0 : niveauPerf === 1 ? 4 : 10;
}

/* Réglages de la lumière NATIVE du jeton (TokenDocument.light), en unités de la scène.
   taille = plus grand côté du jeton en cases ; distanceCase = mètres (ou unités) par case.
   Deux phares = UNE source au cône un peu plus large (70°) : deux fois moins de calcul de lumière qu'avec deux sources. */
export function reglagesLumiere(type, taille = 1, distanceCase = 1) {
  const t = Math.max(1, Number(taille) || 1), d = Number(distanceCase) > 0 ? Number(distanceCase) : 1;
  const arr = (x) => Math.round(x * 10) / 10;
  if (type === "projecteur") {
    return { angle: 25, bright: arr((10 + 2 * t) * d), dim: arr((20 + 4 * t) * d), color: "#ffffff", alpha: 0.5,
      attenuation: 0.3, luminosity: 0.5, coloration: 1, animation: { type: null, speed: 5, intensity: 5, reverse: false } };
  }
  return { angle: 70, bright: arr((4 + t) * d), dim: arr((8 + 2 * t) * d), color: "#ffd59a", alpha: 0.4,
    attenuation: 0.5, luminosity: 0.5, coloration: 1, animation: { type: null, speed: 5, intensity: 5, reverse: false } };
}

// Quel(s) bouton(s) proposer d'après le nom du véhicule
const RX_PROJECTEUR = /khepera|zeppelin|dirigeable|\bchar\b|tank|blind[ée]|projecteur|spot|patrouill|vedette|cuirass/i;
const RX_SANS_PHARES = /zeppelin|dirigeable|ballon|montgolfi/i;
export function boutonsPour(nom) {
  const n = String(nom ?? "");
  return { phares: !RX_SANS_PHARES.test(n), projecteur: RX_PROJECTEUR.test(n) };
}
