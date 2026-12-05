// Explications des états affichées dans le bandeau.
// Pour ajouter ou corriger un état : copie une ligne et change le nom, la piste (id interne) et le texte.
// "noms" : noms affichés dans Foundry (sans accents ni majuscules), "id" : piste sur l'identifiant interne.
// Un texte vide ("") = on prend la description fournie par le système Torg s'il en a une, sinon « explication à compléter ».
// Pénombre / Sombre / Noir complet : textes repris de la traduction française du système Torg Eternity.
export const EXPLICATIONS = [
  { nom: "Très déstabilisé", noms: ["tres destabilise", "very stymied"], id: /^very.?stymied$/i,
    txt: "−4 à toutes tes actions, jusqu'à la fin de ton prochain tour." },
  { nom: "Déstabilisé", noms: ["destabilise", "stymied"], id: /^stymied$/i,
    txt: "−2 à toutes tes actions, jusqu'à la fin de ton prochain tour." },
  { nom: "Très vulnérable", noms: ["tres vulnerable", "very vulnerable"], id: /^very.?vulnerable$/i,
    txt: "+4 à toutes les attaques contre toi, jusqu'à la fin de ton prochain tour." },
  { nom: "Vulnérable", noms: ["vulnerable"], id: /^vulnerable$/i,
    txt: "+2 à toutes les attaques contre toi, jusqu'à la fin de ton prochain tour." },
  { nom: "Déconnecté", noms: ["deconnecte", "disconnected"], id: /disconnect/i,
    txt: "Plus de Possibilités : pas de dé bonus, et tu ne peux plus annuler de dommages. Au début de chacun de tes tours, test de Réalité automatique (sans action) pour te reconnecter. Ton matériel d'une autre réalité peut ne plus marcher." },
  { nom: "Défaillance", noms: ["defaillance", "malfunction"], id: /^malfunction$/i,
    txt: "Ton arme s'est enrayée, son chargeur est tombé ou tu l'as lâchée. Une action (sans test) pour la remettre en état, puis tu agis normalement. (p.122)" },
  { nom: "Entravé", noms: ["entrave", "entangled", "restrained"], id: /^restrained$|entangle/i,
    txt: "Tu ne peux pas te déplacer et tu es Pris au dépourvu (Très vulnérable, +4 contre toi). À ton tour, seule action possible : te dégager (Force en opposition). Succès simple : libéré mais ton action est utilisée ; Supérieur ou mieux : libéré et tu agis normalement. (p.125)" },
  { nom: "Pénombre", noms: ["penombre", "dim", "dim light"], id: /^dim$/i, txt: "−2 aux attaques contre toi." },
  { nom: "Sombre", noms: ["sombre", "dark"], id: /^dark$/i, txt: "−4 aux attaques contre toi." },
  { nom: "Noir complet", noms: ["noir complet", "pitch black"], id: /^pitch.?black$/i, txt: "−6 aux attaques contre toi." },
  { nom: "Au sol", noms: ["au sol", "prone"], id: /^prone$/i,
    txt: "Pas de règle précise dans le livre de base : le MJ décide de l'effet." },
  { nom: "Neutralisé", noms: ["neutralise", "incapacitated"], id: /^incapacitated$/i,
    txt: "Pas de règle précise dans le livre de base : le MJ décide de l'effet." },
  { nom: "Inconscient", noms: ["inconscient", "unconscious", "ko"], id: /^unconscious$/i,
    txt: "KO : aucune action (même gratuite), pas de Possibilités, pas de Cartes du Destin. Dure 30 minutes ou jusqu'à la fin de la Scène ; un test de Premiers soins peut te réveiller. Tu es Pris au dépourvu (Très vulnérable). (p.117)" },
  { nom: "Aveugle", noms: ["aveugle", "blind", "blinded"], id: /^blind$/i,
    txt: "Pas de règle générale dans le livre de base ; dans ses exemples (sorts, flash aveuglant), être aveuglé rend Très déstabilisé (−4). Le MJ tranche." }
];
