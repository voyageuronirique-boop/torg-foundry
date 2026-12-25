// Torg – Tuto de la première heure : les étapes (données) et la logique pure (testable hors Foundry).
// Règle : le tuto explique le JEU et l'INTERFACE. Il ne parle jamais du scénario, ne révèle rien,
// ne contredit pas le MJ. Le MJ peut le couper pour tous, chaque joueur pour lui.
//
// Une étape : { id, chap, titre, texte, cibles?, prep?, requis?, si? }
//  - cibles : liste de sélecteurs CSS (ou fonctions ctx => sélecteur) ; le premier présent à l'écran est surligné
//  - prep   : "fiche" (ouvre ma fiche, onglet Stats), "jeton" (centre la carte sur mon jeton), ou un onglet de la barre latérale
//  - requis : sans cible trouvée, l'étape est sautée (sinon elle s'affiche au centre de l'écran)
//  - si     : condition (ctx => booléen) ; fausse = étape sautée
//  - action : ce que le joueur fait lui-même, détecté par le panneau du tuto (clé de DECLENCHEURS dans torg-etats.js) ;
//             sans action : bouton « J'ai compris »
//  - aToi   : la ligne « 👉 À toi » du panneau ; textePanneau : texte propre au panneau (sinon texte)
//  - siAbsent : ce qu'il faut faire pour que l'élément visé apparaisse (sinon, étape « fiche » : ouvrir la fiche)

export const CHAPITRES = [
  { id: "reperes", titre: "Les repères", icone: "fa-compass" },
  { id: "fiche", titre: "Ma fiche et mes jets", icone: "fa-id-card" },
  { id: "survie", titre: "Possibilités, Choc, Blessures", icone: "fa-heart-pulse" },
  { id: "gerer-fiche", titre: "Gérer ma fiche (réduire, fermer…)", icone: "fa-window-restore" },
  { id: "combat", titre: "Attaquer et mon tour", icone: "fa-khanda" },
  { id: "interactions", titre: "Interactions (faire peur, feinter…)", icone: "fa-masks-theater" },
  { id: "cartes", titre: "Mes cartes", icone: "fa-layer-group" },
  { id: "table", titre: "Chat et boutons", icone: "fa-comments" },
  { id: "mj", titre: "Parler au MJ", icone: "fa-hand" }
];

const F = (sel) => (c) => (c.fiche ? `${c.fiche} ${sel}` : null);   // un élément DANS ma fiche ouverte

export const ETAPES_TUTO = [
  /* ---------- Les repères ---------- */
  { id: "bienvenue", chap: "reperes", titre: "Bienvenue ! Le tuto de la première heure",
    aToi: "Ici, rien à faire : coche <b>OK, j'ai compris</b>, puis clique <b>Suivant</b>.",
    texte: "Je te montre <b>où est chaque chose</b>, une chose à la fois. À chaque étape : fais ce qui est marqué <b>👉 À toi</b> (un ✓ apparaît), coche <b>OK, j'ai compris</b>, puis clique <b>Suivant</b>. <b>Fermer</b>, en bas du panneau, arrête le tuto. Le tuto t'apprend l'interface et les règles, jamais l'histoire : ça, c'est le MJ." },
  { id: "bouton-tuto", dir: "UP", chap: "reperes", requis: true, cibles: ["#te-tuto-boutons .te-tuto-btn", "#te-tuto-boutons"], titre: "Le bouton 🎓 Tuto",
    aToi: "Repère le bouton <b>🎓 Tuto</b> que montre la flèche, en haut à gauche (ne clique pas maintenant), puis coche la case.",
    texte: "<b>En haut à gauche de l'écran</b>, sous la barre des scènes, juste au-dessus de la liste des joueurs : <b>🎓 Tuto</b> rouvre ce guide quand tu veux (ou tape <b>/tuto</b> dans le chat)." },
  { id: "boutons-tuto", action: "sos", dir: "UP", chap: "reperes", requis: true, cibles: ["#te-tuto-boutons .te-sos-btn", "#te-tuto-boutons"], titre: "Le bouton 🆘 Où est… ?",
    aToi: "Clique <b>🆘 Où est… ?</b> (la flèche le montre) : une petite liste s'ouvre. Tu peux la refermer.",
    texte: "Juste à côté de 🎓 : <b>🆘 Où est… ?</b> te montre n'importe quel bouton en un clic (ou <b>Maj+O</b>). Il reste là toute la partie." },
  { id: "carte", action: "vue", chap: "reperes", si: (c) => c.aScene, titre: "La carte",
    aToi: "Fais tourner la <b>molette</b> sur la carte, ou déplace la vue (clic droit maintenu).",
    texte: "La carte occupe le <b>milieu de l'écran</b>. Souris : <b>molette</b> = zoom, <b>clic droit maintenu</b> = déplacer la vue. Pavé tactile : <b>pincer ou glisser à deux doigts</b> = zoom, <b>flèches du clavier</b> = déplacer la vue." },
  { id: "jeton", action: "bougerJeton", chap: "reperes", si: (c) => c.aScene, prep: "jeton", flecheJeton: "moi", titre: "Ton jeton",
    aToi: "Glisse ton jeton (la flèche et le cercle le montrent) d'une case ou deux.",
    texte: "Ton personnage sur la carte (la carte vient de se centrer dessus). <b>Glisse-le</b> pour te déplacer (au pavé tactile : clique sur ton jeton, garde appuyé et glisse). Perdu ? <b>Maj+T</b> le retrouve." },
  { id: "outils", action: "selectionJeton", dir: "RIGHT", chap: "reperes", requis: true, si: (c) => c.aScene, cibles: ["#scene-controls [data-control=tokens]", "#scene-controls"], titre: "Les outils de gauche (et sélectionner ton jeton)",
    aToi: "Clique l'outil ⟪ico:#scene-controls [data-control=tokens]|fa-solid fa-user⟫ <b>Jetons</b> (la flèche), puis clique une fois sur ton jeton : un cadre l'entoure.",
    texte: "<b>En haut à gauche</b>, la colonne des outils : ⟪ico:#scene-controls [data-control=tokens]|fa-solid fa-user⟫ <b>Jetons</b> (icône de personnage) sert à bouger et à cibler ; ⟪ico:#scene-controls [data-tool=ruler]|fa-solid fa-ruler⟫ la <b>règle</b> mesure une distance. Juste en dessous, la <b>colonne d'icônes d'états</b> (Déstabilisé, Vulnérable…) : c'est pour le MJ, n'y touche pas." },
  { id: "joueurs", dir: "RIGHT", chap: "reperes", requis: true, cibles: ["#players"], titre: "Les joueurs connectés",
    texte: "<b>En haut à gauche</b> de l'écran, sous les boutons dorés : la <b>liste des joueurs</b>, avec ton nom et celui de ton personnage. Le point de couleur = connecté. Les boutons dorés juste au-dessus sont les tiens." },
  { id: "ordinateur", dir: "UP", chap: "reperes", cibles: ["#te-boutons-joueur .te-perf-btn"], titre: "Ton ordinateur rame ?",
    aToi: "Repère le bouton (la flèche le montre), puis coche la case.",
    texte: "Le bouton <i class='fa-solid fa-gauge-simple'></i>, en haut à gauche, dans la <b>rangée de boutons dorés</b> sous la barre des scènes, juste au-dessus de la liste des joueurs (ou <b>/pc</b> dans le chat, ou <b>🆘 → Mon ordinateur rame</b>) : choisis <b>Ordinateur faible, moyen ou bon</b>. Moins d'animations chez toi seulement : les autres ne voient aucune différence." },

  /* ---------- Ma fiche et mes jets ---------- */
  { id: "ma-fiche", action: "ouvrirFiche", dir: "UP", chap: "fiche", requis: true, cibles: ["#te-boutons-joueur .te-ma-fiche"], titre: "Ouvrir ma fiche",
    aToi: "Clique le bouton <i class='fa-solid fa-id-card'></i> (la flèche le montre), en haut à gauche (ou <b>Maj+F</b>).",
    texte: "Le bouton <i class='fa-solid fa-id-card'></i> <b>Ma fiche</b>, en haut à gauche, dans la <b>rangée de boutons dorés</b> sous la barre des scènes, juste au-dessus de la liste des joueurs (ou <b>Maj+F</b>), ouvre ta fiche de personnage." },
  { id: "verif-fiche", chap: "fiche", si: (c) => c.aPerso, verif: true, titre: "Ta fiche est-elle prête ?",
    aToi: "Lis le résultat, puis coche <b>OK, j'ai compris</b>. S'il y a un problème : le MJ a reçu ce rapport, il corrige ; toi, tu continues.",
    texte: "Je vérifie ta fiche : ton <b>cosm</b> (ta réalité d'origine) et les <b>axiomes</b> de ton équipement (le niveau de techno, de magie… de chaque objet). Pour revoir ce contrôle : <b>🆘 → Vérifier ma fiche</b>." },
  { id: "fiche", chap: "fiche", si: (c) => c.aPerso, prep: "fiche", requis: true, cibles: [(c) => c.fiche], titre: "Ta fiche",
    aToi: "Regarde ta fiche ; si elle est coupée, tire son coin en bas à droite pour l'agrandir.",
    texte: "La voici. Coupée ou trop petite ? <b>F11</b> (plein écran), puis <b>Ctrl et −</b> une ou deux fois. <b>Ctrl+0</b> seulement si tu avais trop zoomé. Si ta fiche est <b>en anglais</b>, accepte la question « Passer en français ? » (ou 🆘 → 🇫🇷 Passer en français), ou demande au MJ." },
  { id: "attributs", action: "jetAttribut", chap: "fiche", si: (c) => c.aPerso, prep: "fiche", requis: true,
    cibles: [F(".attributes.block"), F(".attribut-list")], titre: "Tes attributs",
    aToi: "Clique sur un attribut (par exemple <b>Esprit</b>) : une fenêtre de jet s'ouvre ; clique <b>⟦roll⟧</b> en bas.",
    texte: "<b>À gauche de ta fiche</b> : Charisme, Dextérité, Force, Raison, Esprit. Clic sur un attribut = un jet de cet attribut." },
  { id: "competences", chap: "fiche", si: (c) => c.aPerso, prep: "fiche", requis: true,
    cibles: [F(".skills.block"), F(".skill-list")], titre: "Tes compétences",
    aToi: "Repère la liste, puis coche la case. <b>Ne clique pas sur les étoiles ☆</b>.",
    texte: "<b>Au centre de ta fiche</b>. Clic sur le <b>nom</b> d'une compétence = un jet : lance quand le MJ te demande un test. La colonne <b>☆</b> veut dire compétence <b>Favorisée</b> (une règle, fixée à la création) : n'y touche pas." },
  { id: "choisir-competence", action: "ouvrirJet", chap: "fiche", si: (c) => c.aPerso, prep: "fiche",
    cibles: [(c) => c.competence, F(".skills.block .skill-roll[data-action=skillRoll]")], titre: "Choisis une compétence",
    aToi: "Clique sur le <b>nom</b> <b>⟪competence⟫</b> (la flèche le montre) : une fenêtre de jet s'ouvre.",
    texte: "Sur ta fiche, la liste des compétences : chaque <b>nom</b> se clique pour faire un jet." },
  { id: "jet", action: "jetCompetence", chap: "fiche", si: (c) => c.aPerso,
    cibles: [".test-dialog button[type=submit]", ".test-dialog footer button"], titre: "Lance le dé",
    siAbsent: "clique d'abord le <b>nom</b> d'une compétence sur ta fiche : la fenêtre de jet s'ouvre.",
    aToi: "Ne change rien, clique <b>⟦roll⟧</b> en bas de la fenêtre de jet (la flèche le montre).",
    texte: "Le résultat s'affiche dans le chat (onglet ⟪ico:#sidebar-tabs [data-tab=chat]|fa-solid fa-comments⟫ à droite) : réussi ou raté. Un 10 ou un 20 se relance tout seul." },
  { id: "onglets", action: "ongletFiche", chap: "fiche", si: (c) => c.aPerso, prep: "fiche", requis: true,
    cibles: [F("nav.tabs [data-action=tab]:not(.active)"), F("nav.tabs"), F("[data-action=tab]")], titre: "Les onglets de la fiche",
    aToi: "Clique un autre onglet de ta fiche, par exemple <b>⟦gear⟧</b> (la flèche en montre un).",
    texte: "<b>Sur le bord de ta fiche</b>, les onglets : <b>⟦stats⟧</b> (attributs, compétences, attaques), <b>⟦perks⟧</b> (tes talents spéciaux), <b>⟦gear⟧</b> (armes, armure, matériel), <b>⟦powers⟧</b> (sorts, miracles, psi), <b>⟦effects⟧</b> (effets actifs), <b>⟦notes⟧</b>. Le tuto te remet sur ⟦stats⟧ quand il en a besoin." },
  { id: "aide-fiche", action: "aideFiche", chap: "fiche", si: (c) => c.aPerso, prep: "fiche", requis: true,
    cibles: [F(".te-bouton-aide")], titre: "L'aide de jeu de la fiche",
    aToi: "Clique le <i class='fa-solid fa-circle-question'></i> doré (la flèche le montre), dans la barre de titre de ta fiche, puis referme l'aide (✕).",
    texte: "Le <i class='fa-solid fa-circle-question'></i> doré, <b>en haut à droite de ta fiche</b>, résume les règles utiles, avec les pages du livre." },

  /* ---------- Possibilités, Choc, Blessures ---------- */
  { id: "possibilites", chap: "survie", si: (c) => c.aPerso, prep: "fiche", requis: true, valeur: "poss",
    cibles: [F(".possybox"), F('[name="system.other.possibilities.value"]')], titre: "Tes Possibilités",
    aToi: "Lis ton nombre de Possibilités dans la case surlignée, puis coche la case. Ne les dépense pas pour essayer : elles sont précieuses.",
    texte: "<b>En haut de ta fiche</b>. En général, au début de chaque Acte, tu <b>remontes à 3</b> (plus avec certains Atouts) ; le MJ en donne aussi pour le beau jeu, et il te dit quand. Jet raté ? Dans le chat (à droite), sous ton résultat, clique <b>⟦poss⟧</b> : un second dé s'ajoute (moins de 10 compte pour 10). Une seule par jet. Elles annulent aussi des dommages." },
  { id: "choc", chap: "survie", si: (c) => c.aPerso, prep: "fiche", requis: true, valeur: "choc",
    cibles: [F(".shockbox"), F('[name="system.shock.value"]')], titre: "Le Choc",
    aToi: "Lis ton Choc dans la case surlignée, puis coche la case.",
    texte: "<b>En haut de ta fiche</b> (case « Chocs »). Le Choc, c'est être sonné : s'il dépasse ton maximum, tu es <b>KO</b>. Il redescend après le combat ; en combat, <b>souffler</b> (renoncer à tout ton tour) en enlève 2." },
  { id: "blessures", chap: "survie", si: (c) => c.aPerso, prep: "fiche", requis: true, valeur: "blessures",
    cibles: [F(".woundsbox"), F('[name="system.wounds.value"]')], titre: "Les Blessures",
    aToi: "Lis tes Blessures dans la case surlignée, puis coche la case.",
    texte: "<b>En haut de ta fiche</b>, à côté du Choc. <b>−1 à tous tes jets par Blessure</b> (−3 au plus). Touché ? Dans le <b>Chat</b> (à droite), sous l'attaque : <b>⟦damage⟧</b> = tu prends les dommages ; <b>⟦soak⟧</b> = tu essaies de les réduire avec 1 Possibilité : lance le dé (<b>⟦roll⟧</b>), clique <b>⟦applySoak⟧</b>, puis <b>⟦damage⟧</b> s'il en reste." },

  /* ---------- Gérer ma fiche ---------- */
  { id: "fiche-reduire", action: "ficheReduite", chap: "gerer-fiche", si: (c) => c.aPerso,
    cibles: [F(".window-header .window-title"), F(".window-header")], titre: "Réduis ta fiche",
    siAbsent: "ouvre ta fiche : bouton <i class='fa-solid fa-id-card'></i>, en haut à gauche (ou <b>Maj+F</b>).",
    aToi: "<b>Double-clic sur la barre de titre</b> de ta fiche (la flèche la montre) : elle se réduit à sa barre.",
    texte: "Ta fiche cache souvent la carte. Réduite, elle reste là, en petit, prête à resservir." },
  { id: "fiche-agrandir", action: "ficheAgrandie", chap: "gerer-fiche", si: (c) => c.aPerso,
    cibles: [F(".window-header .window-title"), F(".window-header")], titre: "Ré-agrandis-la",
    siAbsent: "ouvre ta fiche : bouton <i class='fa-solid fa-id-card'></i>, en haut à gauche (ou <b>Maj+F</b>).",
    aToi: "Encore un <b>double-clic sur sa barre de titre</b> : la fiche revient en grand. (Déjà en grand ? Réduis-la d'abord, puis ré-agrandis-la.)",
    texte: "Même geste pour la remettre en grand." },
  { id: "fiche-fermer", action: "ficheFermee", chap: "gerer-fiche", si: (c) => c.aPerso,
    cibles: [F(".window-header [data-action=close]")], titre: "Ferme ta fiche",
    siAbsent: "ouvre ta fiche : bouton <i class='fa-solid fa-id-card'></i>, en haut à gauche (ou <b>Maj+F</b>).",
    aToi: "Clique la croix <i class='fa-solid fa-xmark'></i> (la flèche la montre), à droite de la barre de titre de ta fiche.",
    texte: "Fermer ne perd rien : tout est enregistré." },
  { id: "fiche-rouvrir", action: "ouvrirFiche", chap: "gerer-fiche", si: (c) => c.aPerso,
    cibles: ["#te-boutons-joueur .te-ma-fiche"], dir: "UP", titre: "Rouvre-la",
    aToi: "Clique le bouton <i class='fa-solid fa-id-card'></i> <b>Ma fiche</b> (la flèche le montre), en haut à gauche (ou <b>Maj+F</b>).",
    texte: "Ta fiche se rouvre à la même place." },
  { id: "fiche-detacher", action: "ficheDetachee", chap: "gerer-fiche", si: (c) => c.aPerso, passer: "Je n'ai qu'un écran, passer",
    cibles: [F(".window-header [data-action=toggleControls]"), F(".window-header")], titre: "(Facultatif) Détache ta fiche",
    aToi: "Clique le menu <i class='fa-solid fa-ellipsis-vertical'></i> de la barre de titre de ta fiche (la flèche le montre), puis l'entrée qui la <b>détache</b> dans une fenêtre à part, si ta version de Foundry la propose.",
    texte: "<b>Utile seulement si tu as deux écrans</b> : la fiche part dans sa propre fenêtre, que tu poses sur l'autre écran. <b>Un seul écran ? Passe cette étape</b> (le bouton juste en dessous)." },
  { id: "fiche-de-cote", action: "ficheDeCote", chap: "gerer-fiche", si: (c) => c.aPerso && c.aScene,
    cibles: [F(".window-header .window-title"), F(".window-header")], titre: "Mets ta fiche de côté",
    aToi: "Réduis ta fiche (double-clic sur sa barre de titre, la flèche la montre) ou ferme-la (✕). Fiche détachée sur ton autre écran ? C'est déjà bon.",
    texte: "Pour cibler et attaquer, il faut voir les ennemis sur la carte. Ta fiche se rouvre d'un clic quand tu en as besoin." },

  /* ---------- Attaquer et mon tour ---------- */
  { id: "combat", action: "onglet:combat", dir: "LEFT", chap: "combat", requis: true,
    cibles: ['#sidebar-tabs [data-tab="combat"]', '#sidebar [data-tab="combat"]', '[data-tab="combat"]'], titre: "Quand est-ce mon tour ?",
    aToi: "Ouvre l'onglet ⟪ico:#sidebar-tabs [data-tab=combat]|fa-solid fa-swords⟫ <b>Combat</b>, à droite (la flèche le montre). Déjà ouvert ? Clique un autre onglet, puis reviens.",
    texte: "<b>À droite</b>, l'onglet ⟪ico:#sidebar-tabs [data-tab=combat]|fa-solid fa-swords⟫ <b>Combat</b> (la liste n'apparaît que quand le MJ lance un combat). Camp contre camp : tous les héros jouent, puis l'adversaire (la <b>carte d'Action</b> retournée par le MJ dit quel camp commence). Dans ton camp, <b>dans l'ordre que vous voulez</b> : le MJ annonce. Fini ? Clique le <i class='fa-solid fa-check'></i> à côté de ton nom, ou le bouton <i class='fa-solid fa-check'></i> <b>⟦done⟧</b> en bas de l'onglet." },
  { id: "cibler", action: "cibler", chap: "combat", si: (c) => c.aScene, flecheJeton: "ennemi", titre: "Cibler un ennemi",
    aToi: "Garde <b>Ctrl</b> enfoncé et clique sur un ennemi (la flèche en montre un) : des petites flèches l'entourent.",
    texte: "Avant d'attaquer, choisis ta cible : <b>Ctrl + clic</b> sur le jeton de l'ennemi (ou survole-le et appuie sur <b>T</b>) ; des <b>petites flèches</b> l'entourent : c'est ta cible. Ctrl + clic à nouveau = l'enlever. La <b>colonne d'icônes à gauche</b> (Déstabilisé, Vulnérable, Au sol…) ne sert <b>pas</b> à cibler ni à attaquer." },
  { id: "barre", dir: "UP", chap: "combat", requis: true, cibles: ["#hotbar"], titre: "Ta barre de raccourcis",
    aToi: "Repère la barre en bas de l'écran (la flèche la montre), puis coche la case.",
    texte: "<b>En bas au centre de l'écran</b>, une rangée de cases : tes raccourcis. Les cases déjà remplies (tuto, tables TB/TD, aide) sont des raccourcis du module ; les <b>cases vides</b> sont pour tes armes et compétences. <b>Un clic sur la case</b> = le même jet que sur ta fiche." },
  { id: "barre-ranger", action: "barreRangee", chap: "combat", si: (c) => c.aPerso, prep: "fiche",
    cibles: [F(".weapons-list.block li.item img"), F(".weapons-list.block li.item")], cibles2: ["#hotbar .slot.open", "#hotbar .slot:not(.full)", "#hotbar"], titre: "Range ton arme dans la barre",
    aToi: "Clique sur l'image de ton arme dans ta fiche (1re flèche), garde le bouton enfoncé et glisse-la jusqu'à une case vide de la barre (2e flèche), puis lâche.",
    texte: "Ta barre se remplit d'un glisser : l'arme reste aussi sur ta fiche." },
  { id: "barre-utiliser", action: "attaque", chap: "combat", si: (c) => c.aScene, cibles: [(c) => c.caseArme, (c) => c.caseArme2], dir: "UP", titre: "Attaque depuis la barre",
    siAbsent: "range d'abord ton arme dans la barre : glisse son image depuis ta fiche jusqu'à une case vide (étape précédente).",
    aToi: "Ton ennemi a encore ses petites flèches ? Sinon, cible-le (Ctrl + clic). Puis clique la case de ton arme dans la barre (la flèche la montre) et <b>⟦roll⟧</b>.",
    texte: "Le plus rapide en combat : la cible d'abord, puis la case de la barre. Le chat montre touché ou raté, et les dommages." },
  { id: "icones-attaque", chap: "combat", si: (c) => c.aPerso, prep: "fiche",
    cibles: [F(".weapons-list.block .item-attackRoll"), F(".weapons-list.block .item-powerRoll"), F(".weapons-list.block")], titre: "Les icônes de tes attaques",
    aToi: "Regarde l'icône que montre la flèche (au bout de la ligne de ta première arme), puis coche la case.",
    texte: "Sur ta fiche, au bout de chaque ligne d'arme, <b>une seule icône lance l'attaque</b> :<br><i class='fa-solid fa-gun'></i> arme à feu ou arme lourde · <i class='fa-solid fa-crosshairs'></i> arme de jet (arc, fronde…) · <i class='fa-solid fa-khanda'></i> arme de mêlée · <i class='fa-solid fa-hand-fist'></i> autre attaque (dont « Attaque à mains nues ») · <i class='fas fa-dice-d20'></i> sort, miracle ou pouvoir psi.<br><b>À mains nues</b> : le mot <b>⟦unarmed⟧</b>, en haut de la liste des attaques, ou le poing <i class='fa-solid fa-hand-fist'></i>.<br>Les autres icônes <b>ne lancent rien</b> : <i class='fa-solid fa-bolt'></i> test de contradiction (seulement si le MJ le demande) · <i class='fas fa-edit'></i> modifier · <i class='fa-solid fa-rotate-right'></i> recharger · <i class='fas fa-trash'></i> supprimer (n'y touche pas)." },
  { id: "attaquer", action: "attaque", chap: "combat", si: (c) => c.aPerso, prep: "fiche",
    cibles: [F(".weapons-list.block .item-attackRoll"), F(".weapons-list.block .item-powerRoll"), F(".weapons-list.block")], titre: "Attaque depuis ta fiche",
    aToi: "Ton ennemi a ses petites flèches ? (Sinon, cible-le : Ctrl + clic.) Clique l'<b>icône d'attaque</b>, au bout de la ligne de ton arme (la flèche la montre), puis <b>⟦roll⟧</b> en bas de la fenêtre.",
    texte: "L'icône vue juste avant. Le chat montre touché ou raté, et les dommages. Astuce : si tu vois l'ennemi à côté de ta fiche, tu peux aussi <b>glisser l'arme de ta fiche sur lui</b>." },
  { id: "action-multiple", action: "multiAction", chap: "combat", si: (c) => c.aPerso, prep: "fiche",
    cibles: [".test-dialog label.checkbox:has(input[name=multiModifier][value='-2'])", ".test-dialog input[name=multiModifier][value='-2']", (c) => c.competence, F(".skills.block .skill-roll[data-action=skillRoll]")], titre: "Essaie : une action multiple",
    aToi: "Clique le nom <b>⟪competence⟫</b> sur ta fiche, puis <b>2</b> dans <b>Actions</b> (la flèche le montre quand la fenêtre est ouverte), puis <b>⟦roll⟧</b>. Pas besoin de faire la 2e action : c'est un essai.",
    texte: "Faire <b>deux actions</b> dans le même tour est permis, avec un malus sur chacune : 2 actions −2, 3 actions −4, 4 actions −6 (bloc <b>Malus d'actions multiples</b> de la fenêtre de jet)." },
  { id: "cible-multiple-cibler", action: "deuxCibles", chap: "combat", si: (c) => c.aScene, flecheJeton: "ennemi", titre: "Essaie : vise deux ennemis",
    aToi: "Fiche réduite ou fermée : <b>Ctrl + clic</b> sur un ennemi, puis <b>Ctrl + clic</b> sur un deuxième. Les deux doivent avoir leurs petites flèches.",
    texte: "Une seule action peut viser <b>plusieurs cibles</b>, avec un malus." },
  { id: "cible-multiple", action: "multiCible", chap: "combat", si: (c) => c.aPerso && c.aScene, prep: "fiche",
    cibles: [".test-dialog label.checkbox:has(input[name=targetsModifier][value='-2'])", ".test-dialog input[name=targetsModifier][value='-2']", F(".weapons-list.block .item-attackRoll"), F(".interaction-attack")], titre: "Essaie : deux cibles d'un coup",
    aToi: "Clique l'<b>icône d'attaque</b> de ton arme (<b>ne glisse pas l'arme</b> : ça enlève la 2e cible), vérifie <b>2</b> dans <b>Cibles</b> (la flèche), puis <b>⟦roll⟧</b>.",
    texte: "Malus de cibles : 2 cibles −2, 3 −4, 4 −6, 5 −8, 6 −10 (la case se règle seule d'après tes cibles ; une arme à Explosion compte pour une). <b>Les deux malus se cumulent</b> : deux actions, chacune sur deux cibles = −4." },

  /* ---------- Interactions ---------- */
  { id: "inter-pourquoi", chap: "interactions", titre: "Torg, ce n'est pas qu'attaquer et se défendre",
    aToi: "Lis, puis coche <b>OK, j'ai compris</b>.",
    texte: "<i class='fa-solid fa-masks-theater'></i> Une <b>interaction</b> (Intimidation, Manœuvre, Provocation, Ruse) réussie met l'ennemi <b>Déstabilisé</b> (−2 à toutes ses actions) ou <b>Vulnérable</b> (+2 pour <b>tous</b> ceux qui l'attaquent). Un <b>Supérieur</b> (5 de plus que nécessaire) donne deux effets ; un <b>Spectaculaire</b> (10 de plus), en plus, un <b>Choix du joueur</b> (le MJ et toi décidez d'un coup du sort).<br>Donc : tu <b>affaiblis l'ennemi</b> et tu <b>aides tes alliés</b>, surtout si tu agis avant eux dans le tour." },
  { id: "inter-cartes", chap: "interactions", titre: "Et ça rapporte des cartes",
    cibles: [(c) => c.carteAction], dir: "LEFT",
    siAbsent: "rien à faire hors combat : en combat, regarde la <b>carte d'Action</b> en haut de l'onglet ⟪ico:#sidebar-tabs [data-tab=combat]|fa-solid fa-swords⟫ <b>Combat</b>. Coche la case.",
    aToi: "Le bon réflexe : avant d'agir, regarde l'<b>Action approuvée</b> du round ; si c'est une interaction que tu sais faire, fais-la. Puis coche la case.",
    texte: "<i class='fa-solid fa-layer-group'></i> En bas de la <b>carte d'Action</b> du <b>round</b>, il y a une <b>Action approuvée</b> (souvent une interaction). Tu la réussis pendant ce round ? Tu gagnes une <b>carte Destin</b> : dans le chat, sous ton jet, « Action approuvée réussie » et le bouton <b>⟦drawDestiny⟧</b> : clique-le. Une carte par type d'action et par round. Si l'Action approuvée est une <b>défense</b>, elle compte quand une attaque ou une interaction contre toi rate. La carte d'Action s'affiche en haut de l'onglet ⟪ico:#sidebar-tabs [data-tab=combat]|fa-solid fa-swords⟫ <b>Combat</b>, pendant un combat ; sinon, le MJ l'annonce." },
  { id: "interactions", chap: "interactions", si: (c) => c.aPerso, prep: "fiche",
    cibles: [F(".interaction-attack-list")], titre: "Les interactions : aussi fortes qu'une attaque",
    aToi: "Repère les quatre mots que montre la flèche, en tête du bloc Attaques de ta fiche, puis coche <b>OK, j'ai compris</b>.",
    texte: "En tête du bloc <b>Attaques</b> de ta fiche (onglet ⟦stats⟧), à côté de ⟦unarmed⟧ : <b>Intimidation</b> (faire peur), <b>Manœuvre</b> (feinter), <b>Provocation</b> (énerver), <b>Ruse</b> (tromper). Torg les récompense autant qu'une attaque : réussie, l'ennemi devient <b>Déstabilisé</b> (−2 à toutes ses actions) ou <b>Vulnérable</b> (+2 pour <b>tous</b> ceux qui l'attaquent : toute l'équipe en profite), jusqu'à la fin de son prochain tour. Supérieur (+5 au-dessus du ND) : deux effets ; Spectaculaire (+10) : en plus, un Choix du joueur.<br>Intimidation (Esprit) contre son Intimidation ou Esprit · Manœuvre (Dextérité) contre Manœuvre ou Dextérité · Provocation (Charisme) contre Provocation ou Charisme · Ruse (Raison) contre Ruse ou Raison." },
  { id: "interaction-cibler", action: "uneCible", chap: "interactions", si: (c) => c.aScene && c.nbCibles !== 1, flecheJeton: "ennemi", titre: "Interaction : une seule cible",
    aToi: "Garde <b>une seule</b> cible : Ctrl + clic sur un ennemi ciblé pour lui enlever ses flèches, ou Ctrl + clic sur un ennemi si tu n'en as aucun.",
    texte: "Une interaction vise un ennemi, comme une attaque. Deux cibles = malus de −2 : garde-en une." },
  { id: "interaction-faire", action: "interaction", chap: "interactions", si: (c) => c.aPerso, prep: "fiche",
    cibles: [F(".interaction-attack[data-name=intimidation]"), F(".interaction-attack")], titre: "Fais une interaction",
    aToi: "Clique <b>Intimidation</b> (la flèche le montre), puis <b>⟦roll⟧</b> en bas de la fenêtre.",
    texte: "En tête du bloc Attaques de ta fiche : <b>Intimidation</b>, Manœuvre, Provocation, Ruse. Réussie, l'ennemi devient Déstabilisé ou Vulnérable. Le chat montre le résultat contre sa défense." },

  /* ---------- Les états ---------- */
  { id: "etats", action: "selectionJeton", dir: "RIGHT", chap: "survie", si: (c) => c.aScene, cibles: ["#torg-palette:not(.cache)"], titre: "Les états (Déstabilisé, Vulnérable…)",
    aToi: "Clique sur une zone vide de la carte, puis une fois sur ton jeton : s'il a un état, un bandeau l'explique.",
    texte: "Un état, c'est un petit malus passager ; il part tout seul. La <b>colonne d'icônes à gauche de l'écran</b> (la flèche la montre), sous les outils, sert au MJ à poser les états : <b>n'y touche pas</b> (sauf si le MJ te le demande) : ce n'est pas une attaque." },

  /* ---------- Mes cartes ---------- */
  { id: "main", action: "main", chap: "cartes", si: (c) => c.aPerso, prep: "fiche", requis: true,
    cibles: [F('[data-action="openHand"]'), F(".open-hand")], titre: "Ta main de cartes",
    aToi: "Clique l'icône des cartes <img class='te-tuto-ico-img' src='systems/torgeternity/images/icons/cardhand.webp' alt=''> en haut de ta fiche (la flèche la montre), ou la touche <b>H</b>.",
    valeur: "main", texte: "Ta main : tes cartes <b>Destin</b> (bonus, relances, coups de théâtre), distribuées par le MJ (4 en début de scène), et, quand ton MJ t'en donne une, ta carte <b>Cosm</b>. Hors combat, joue une carte quand tu veux : l'icône <b>▶</b> (infobulle « ⟦play⟧ »), la première des petites icônes sous la carte." },
  { id: "reserve", chap: "cartes", titre: "La Réserve en combat",
    aToi: "Rien à faire hors combat : coche la case.",
    texte: "En combat : à la <b>fin de ton tour</b>, ta main s'ouvre ; pose <b>une</b> carte en <b>Réserve</b> (sa case <b>⟦pool⟧</b> se coche). Pour la jouer ensuite : ouvre ta main (<b>H</b>), puis l'icône <b>▶</b> de la carte cochée." },

  /* ---------- Chat et boutons ---------- */
  { id: "chat", action: "onglet:chat", dir: "LEFT", chap: "table", requis: true,
    cibles: ['#sidebar-tabs [data-tab="chat"]', '#sidebar [data-tab="chat"]', '[data-tab="chat"]'], titre: "Le chat et les résultats",
    aToi: "Ouvre l'onglet ⟪ico:#sidebar-tabs [data-tab=chat]|fa-solid fa-comments⟫ <b>Chat</b>, à droite (la flèche le montre). Déjà ouvert ? Clique un autre onglet, puis reviens.",
    texte: "<b>À droite</b>, l'onglet ⟪ico:#sidebar-tabs [data-tab=chat]|fa-solid fa-comments⟫ <b>Chat</b> : tous les jets arrivent ici : niveau de succès, dommages, et le bouton <b>⟦poss⟧</b> sous ton résultat." },
  { id: "onglets-droite", dir: "LEFT", chap: "table", si: (c) => c.modeSimple, requis: true, cibles: ["#sidebar-tabs", "#sidebar nav"], titre: "Les onglets de droite",
    aToi: "Repère les onglets que montre la flèche, puis coche la case.",
    texte: "<b>À droite de l'écran</b>, seulement ce qui sert : ⟪ico:#sidebar-tabs [data-tab=chat]|fa-solid fa-comments⟫ <b>Chat</b> (les jets), ⟪ico:#sidebar-tabs [data-tab=combat]|fa-solid fa-swords⟫ <b>Combat</b> (le tour), ⟪ico:#sidebar-tabs [data-tab=actors]|fa-solid fa-user⟫ <b>Acteurs</b> (les personnages), ⟪ico:#sidebar-tabs [data-tab=journal]|fa-solid fa-book-open⟫ <b>Journal</b> (les notes du MJ), ⟪ico:#sidebar-tabs [data-tab=playlists]|fa-solid fa-music⟫ <b>Playlists</b> (ton curseur de volume), ⟪ico:#sidebar-tabs [data-tab=settings]|fa-solid fa-gears⟫ <b>Paramètres</b>." },
  { id: "adjust", action: "ajust", dir: "UP", chap: "table", requis: true, cibles: ["#te-ajust"], titre: "La case Adjust",
    aToi: "Fais tourner la <b>molette</b> sur la case (la flèche la montre), puis <b>clic droit</b> pour la remettre à 0.",
    texte: "<b>En bas, à côté de la barre de raccourcis</b> : la case avec un chiffre (0 au départ). Un bonus ou malus donné par le MJ ? <b>Molette</b> dessus pour régler, il s'ajoute à ton prochain jet. Clic droit = 0." },
  { id: "tb-td", action: "tableBonus", dir: "UP", chap: "table", requis: true, cibles: ["#hotbar-controls-left .te-tb-barre", "#te-boutons-joueur .te-tb-btn"], titre: "TB et TD",
    aToi: "Clique <b>TB</b> (la flèche le montre, ou <b>Maj+B</b>) : la table s'affiche. Re-clique pour la fermer.",
    texte: "Les boutons <b>TB</b> et <b>TD</b>, <b>en bas, à gauche de la barre de raccourcis</b> (ou le <i class='fa-solid fa-dice-d20'></i> doré au-dessus de la liste des joueurs). <b>TB</b> (Maj+B) : ce que vaut ton d20. <b>TD</b> (Maj+D) : ce que font les dommages." },
  { id: "journal", action: "journalCombat", dir: "UP", chap: "table", requis: true, cibles: ["#te-boutons-joueur .te-journal-btn"], titre: "Le journal de combat",
    aToi: "Clique le bouton <i class='fa-solid fa-scroll'></i> (la flèche le montre, ou <b>Maj+J</b>).",
    texte: "Le bouton <i class='fa-solid fa-scroll'></i>, en haut à gauche, dans la <b>rangée de boutons dorés</b> sous la barre des scènes, juste au-dessus de la liste des joueurs : chaque jet, son résultat, les dommages et les Possibilités dépensées." },
  { id: "livre", action: "livre", dir: "UP", chap: "table", requis: true, cibles: ["#te-boutons-joueur .te-aide-btn"], titre: "Le livre d'aide",
    aToi: "Clique le bouton <i class='fa-solid fa-book-open'></i> (la flèche le montre).",
    texte: "Le bouton <i class='fa-solid fa-book-open'></i>, en haut à gauche, dans la <b>rangée de boutons dorés</b> sous la barre des scènes, juste au-dessus de la liste des joueurs : une page illustrée par sujet (jets, Possibilités, cartes, combat, dommages, réalité). Pour relire tranquillement." },
  { id: "emprunt", dir: "UP", chap: "table", requis: true, cibles: ["#te-boutons-joueur .te-emprunt-btn"], titre: "Jouer pour un absent",
    aToi: "Repère le bouton (la flèche le montre), puis coche la case.",
    texte: "Le bouton <i class='fa-solid fa-masks-theater'></i>, en haut à gauche, dans la <b>rangée de boutons dorés</b> sous la barre des scènes, juste au-dessus de la liste des joueurs : jouer le personnage d'un absent ou un PNJ allié, si le MJ accepte. Même bouton pour le rendre." },
  { id: "plein", dir: "UP", chap: "table", requis: true, cibles: ["#te-boutons-joueur .te-plein-btn"], titre: "Plein écran",
    aToi: "Repère le bouton (la flèche le montre), puis coche la case.",
    texte: "Le bouton <i class='fa-solid fa-expand'></i>, en haut à gauche, dans la <b>rangée de boutons dorés</b> sous la barre des scènes, juste au-dessus de la liste des joueurs (ou <b>F11</b>) : plein écran. Tes fenêtres se rouvrent à la place où tu les as laissées." },

  /* ---------- Parler au MJ ---------- */
  { id: "message-rouge", chap: "mj", titre: "Un message rouge ou orange ?",
    aToi: "Rien à faire : coche la case.",
    texte: "Foundry affiche parfois un message <b>en haut de l'écran</b>. <b>Lis-le, et dis-le au MJ</b> (ou 🆘, en haut à gauche). Le MJ en reçoit une copie, mais dis-lui quand même ce que tu faisais." },
  { id: "parler-mj", action: "chuchoterMJ", dir: "LEFT", chap: "mj", prep: "chat", cibles: ["#chat-message", "#chat-form textarea", ".chat-form textarea", '[data-tab="chat"]'], titre: "Parler au MJ",
    aToi: "Écris <b>/w gm bonjour</b> dans la case de saisie du chat (la flèche la montre), puis Entrée.",
    texte: "En privé : <b>/w gm</b> puis ton message, dans la case de saisie <b>en bas de l'onglet</b> ⟪ico:#sidebar-tabs [data-tab=chat]|fa-solid fa-comments⟫ <b>Chat</b>, à droite. Ou <b>🆘 → Parler au MJ</b>, une petite fenêtre que seul le MJ lit. Une question de règle ? Demande, le MJ tranche toujours." },
  { id: "fin", chap: "mj", titre: "C'est fini pour ce tuto !",
    aToi: "Coche la case, puis <b>Terminer</b>.",
    texte: "<b>🎓 Tuto</b> (en haut à gauche) rouvre ce guide, un chapitre à la fois si tu veux ; <b>🆘 Où est… ?</b> retrouve un bouton. Bonne partie !" }
];

// « L'essentiel (10 min) » : proposé en premier, et lancé seul à la première connexion. Le reste est dans « Tout le tuto ».
export const ESSENTIEL = ["bienvenue", "bouton-tuto", "boutons-tuto", "jeton", "ma-fiche", "verif-fiche", "choisir-competence", "jet", "possibilites", "fiche-de-cote", "combat", "cibler", "icones-attaque", "attaquer", "inter-pourquoi", "inter-cartes", "interaction-cibler", "interaction-faire", "main", "fin"];

// Étapes ajoutées en tête quand le joueur n'a pas encore de personnage
export const ETAPES_CHOIX_PERSO = [
  { id: "choix-heros", dir: "LEFT", action: "personnage", chap: "reperes", si: (c) => c.herosDispo && !c.aPerso,
    cibles: [".te-heros-carte:not([disabled])", ".te-heros-bouton"], titre: "Prends ton personnage",
    siAbsent: "Ouvre l'onglet ⟪ico:#sidebar-tabs [data-tab=actors]|fa-solid fa-user⟫ <b>Acteurs</b>, à droite, ou tape <b>/heros</b> dans le chat.",
    aToi: "Clique <b>Choisir mon héros</b> (en haut de l'onglet Acteurs, ou <b>/heros</b>), puis le héros que tu veux jouer.",
    texte: "Pas encore de personnage : choisis un des héros du scénario. Tu reçois ta propre fiche, le MJ est prévenu. Le tuto reprend ensuite tout seul à ta fiche." },
  { id: "choix-acteurs", dir: "LEFT", action: "onglet:actors", aToi: "Ouvre l'onglet ⟪ico:#sidebar-tabs [data-tab=actors]|fa-solid fa-user⟫ <b>Acteurs</b>, à droite.", chap: "reperes", si: (c) => !c.herosDispo && !c.aPerso, prep: "actors", cibles: ['#sidebar-tabs [data-tab="actors"]', '#sidebar [data-tab="actors"]', '[data-tab="actors"]'], titre: "Choisir ton personnage",
    texte: "Pas encore de personnage : ils sont dans l'onglet ⟪ico:#sidebar-tabs [data-tab=actors]|fa-solid fa-user⟫ <b>Acteurs</b>, <b>à droite de l'écran</b>." },
  { id: "choix-dossier", dir: "LEFT", action: "personnage", aToi: "Clique le <b>+</b> au bout de la ligne du personnage choisi (ou clic droit → <b>M'attribuer ce personnage</b>). Le MJ doit être connecté : sinon, attends-le.", chap: "reperes", si: (c) => !c.herosDispo && !c.aPerso, prep: "actors",
    cibles: ["#actors .te-attribuer", (c) => c.dossierPJ, "#actors .directory-list", "#actors"], titre: "Prends ton personnage",
    siAbsent: "Ouvre l'onglet ⟪ico:#sidebar-tabs [data-tab=actors]|fa-solid fa-user⟫ <b>Acteurs</b>, à droite, puis le dossier des personnages.",
    texte: "Ouvre le dossier des personnages, puis le <b>+</b> au bout de la ligne de celui que tu veux jouer (un archétype ? tu reçois ta propre copie). Le tuto reprend ensuite tout seul à ta fiche." }
];

// Liste « 🆘 Où est… ? » : chaque entrée dit quoi faire (ouvrir, centrer) et quoi surligner
export const OU_EST = [
  { id: "heros", label: "🦸 Choisir mon héros", icone: "fa-user-plus", faire: "heros", cibles: [] },
  { id: "verif", label: "🩺 Vérifier ma fiche", icone: "fa-stethoscope", faire: "verif", cibles: [] },
  { id: "fiche", label: "Ma fiche", icone: "fa-id-card", faire: "fiche", cibles: [(c) => c.fiche] },
  { id: "jeton", label: "Mon jeton", icone: "fa-chess-pawn", faire: "jeton", cibles: [(c) => c.pastille] },
  { id: "cartes", label: "Mes cartes", icone: "fa-layer-group", faire: "main", cibles: [] },
  { id: "poss", label: "Mes Possibilités", icone: "fa-star", faire: "fiche", cibles: [F(".possybox"), F('[name="system.other.possibilities.value"]'), F(".possyheadline")],
    aide: "Le chiffre dans la case sous « Possibilités », en haut de ta fiche." },
  { id: "de", label: "Lancer un dé", icone: "fa-dice-d20", faire: "fiche", cibles: [F(".skills.block"), F(".skill-list")],
    aide: "Clic sur une compétence de ta fiche." },
  { id: "choc", label: "Mon Choc et mes Blessures", icone: "fa-heart-crack", faire: "fiche", cibles: [F(".shockbox"), F(".woundsbox")],
    aide: "En haut de ta fiche : la case « Chocs » et, à côté, la case « Blessures »." },
  { id: "attaquer", label: "⚔️ Attaquer un ennemi", icone: "fa-khanda", faire: "fiche", cibles: [F(".weapons-list.block .item-attackRoll"), F(".weapons-list.block"), "#hotbar"],
    aide: "Glisse ton arme sur l'ennemi. Ou : Ctrl + clic sur l'ennemi, puis l'icône d'attaque au bout de la ligne de ton arme (<i class='fa-solid fa-gun'></i> arme à feu, <i class='fa-solid fa-crosshairs'></i> arme de jet, <i class='fa-solid fa-khanda'></i> mêlée, <i class='fa-solid fa-hand-fist'></i> autre, <i class='fas fa-dice-d20'></i> sort ou pouvoir), puis ⟦roll⟧. À mains nues : le mot ⟦unarmed⟧ en haut des attaques. <i class='fa-solid fa-bolt'></i> <i class='fas fa-edit'></i> <i class='fa-solid fa-rotate-right'></i> <i class='fas fa-trash'></i> ne lancent pas d'attaque." },
  { id: "tour", label: "⏳ C'est à qui de jouer ?", icone: "fa-hourglass-half", faire: "combat", cibles: ['#sidebar-tabs [data-tab="combat"]', '[data-tab="combat"]'],
    aide: "Camp contre camp. Ton camp joue ? Vas-y quand le MJ l'annonce, puis clique le ✔ à côté de ton nom (ou ⟦done⟧)." },
  { id: "interaction", label: "🎭 Faire une interaction", icone: "fa-masks-theater", faire: "fiche", cibles: [F(".interaction-attack-list"), F(".weapons-list.block")],
    aide: "Cible l'ennemi (Ctrl + clic), puis dans ta fiche, en tête du bloc Attaques : Intimidation, Manœuvre, Provocation ou Ruse, puis ⟦roll⟧. Réussie : l'ennemi est Déstabilisé (−2) ou Vulnérable (+2 pour toute l'équipe)." },
  { id: "rattraper", label: "🎲 Rattraper un jet raté (Possibilité)", icone: "fa-star", faire: "chat", cibles: [(c) => c.dernierePoss, '#sidebar-tabs [data-tab="chat"]', '[data-tab="chat"]'],
    aide: "Sous ton résultat dans le chat : bouton ⟦poss⟧. Un second dé s'ajoute (moins de 10 compte pour 10)." },
  { id: "touche", label: "💥 Je suis touché", icone: "fa-burst", faire: "chat", cibles: [(c) => c.dernierSoak, '#sidebar-tabs [data-tab="chat"]', '[data-tab="chat"]'],
    aide: "Sous l'attaque, dans le Chat : ⟦damage⟧ = tu prends les dégâts ; ⟦soak⟧ = tu les réduis avec 1 Possibilité : lance le dé (⟦roll⟧), clique ⟦applySoak⟧, puis ⟦damage⟧ s'il en reste." },
  { id: "chat", label: "Le chat (résultats des jets)", icone: "fa-comments", faire: "chat", cibles: ['#sidebar-tabs [data-tab="chat"]', '[data-tab="chat"]'] },
  { id: "barre", label: "Ma barre de raccourcis", icone: "fa-table-cells", cibles: ["#hotbar"] },
  { id: "adjust", label: "La case Adjust (bonus du MJ)", icone: "fa-plus-minus", cibles: ["#te-ajust"] },
  { id: "livre", label: "Le livre d'aide", icone: "fa-book-open", faire: "livre", cibles: ["#te-boutons-joueur .te-aide-btn"] },
  { id: "mj", label: "Parler au MJ", icone: "fa-hand", faire: "mj", cibles: [] },
  { id: "ecran", label: "🖥️ Mon écran est trop petit", icone: "fa-display", faire: "ecran", cibles: [] },
  { id: "onglet", label: "🗂️ Il me manque un onglet", icone: "fa-folder-open", faire: "info", cibles: [],
    aide: "C'est le mode simple. Pour tout voir : Paramètres → Configurer les paramètres → Torg – États lisibles → décoche « Mode simple pour moi »." },
  { id: "rappels", label: "⚔️ Rappels de combat (« C'est à toi »)", icone: "fa-bell", faire: "rappels", cibles: [] },
  { id: "langue", label: "🇫🇷 Passer en français", icone: "fa-language", faire: "langue", cibles: [] },
  { id: "perf", label: "Mon ordinateur rame", icone: "fa-gauge-simple", faire: "perf", cibles: [] },
  { id: "tuto", label: "Relancer le tuto", icone: "fa-graduation-cap", faire: "tuto", cibles: [] }
];

/* ---------- Logique pure ---------- */

// Premier sélecteur présent (existe(sel) dit s'il est à l'écran)
export function resoudreCible(cibles, ctx, existe) {
  for (const c of cibles ?? []) {
    let sel = null;
    try { sel = typeof c === "function" ? c(ctx) : c; } catch (e) { sel = null; }
    if (sel && existe(sel)) return sel;
  }
  return null;
}

// L'étape peut-elle s'afficher ? (condition « si » vraie, et cible trouvée si elle est requise)
export function etapeDisponible(etape, ctx, existe) {
  if (!etape) return false;
  try { if (etape.si && !etape.si(ctx)) return false; } catch (e) { return false; }
  if (etape.requis && !resoudreCible(etape.cibles, ctx, existe)) return false;
  return true;
}

// Liste des étapes d'un parcours : un chapitre, tout, ou « à partir de » une étape
export function construireParcours({ chapitre = null, depuis = null, sansPerso = false, essentiel = false } = {}) {
  let liste = essentiel ? ESSENTIEL.map(id => ETAPES_TUTO.find(e => e.id === id)).filter(Boolean) : [...ETAPES_TUTO];
  if (sansPerso && !chapitre && !depuis) {
    // sans personnage : bienvenue, les deux boutons, puis le choix du personnage, et le parcours s'arrête là
    return [...ETAPES_TUTO.filter(e => ["bienvenue", "bouton-tuto", "boutons-tuto"].includes(e.id)), ...ETAPES_CHOIX_PERSO];
  }
  if (chapitre) {
    const fin = liste.find(e => e.id === "fin");
    liste = liste.filter(e => e.chap === chapitre && e.id !== "fin");
    if (fin) liste.push(fin);
  } else if (depuis) {
    const i = liste.findIndex(e => e.id === depuis);
    if (i > 0) liste = liste.slice(i);   // la reprise (après le choix du personnage) ne remontre pas « Bienvenue »
  }
  return liste;
}
