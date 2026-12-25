import { libelles, i18nFrancais } from "./libelles.js";
// Torg-MJ | Journal « Aide des joueurs » : sommaire + une page par sujet, avec copies d'écran.
// Créé et tenu à jour tout seul par le MJ (au chargement du monde). Visible par tous les joueurs.
// Les copies d'écran sont lues dans torg-donnees/tuto/<nom>.webp (dossier privé, sur le PC du MJ) :
// une image absente est simplement omise ; dès qu'elle apparaît, le journal se met à jour au prochain chargement.
// Les règles sont résumées avec nos mots, avec la page du livre de règles (Règles = livre des joueurs).

const MOD = "torg-etats";
const VERSION_AIDE = 14;                       // augmenter quand le texte change : le journal est réécrit
const DOSSIER_IMG = "torg-donnees/tuto";
const NOM_JOURNAL = "Aide des joueurs — Torg Eternity";
const DOSSIER_JOURNAL = "Aide des joueurs";

// Identifiants fixes (16 caractères) : les liens du sommaire restent valides d'une version à l'autre
const id = (n) => `teAideJoueur${String(n).padStart(4, "0")}`;

const fig = (img, legende) => ({ img, legende });

/* Chaque page : titre, icône, images (nom sans extension), texte HTML. */
export const PAGES_AIDE = [
  { n: 1, titre: "Bienvenue (lis-moi d'abord)", icone: "fa-door-open",
    figs: [fig("01-ecran", "L'écran de jeu : la carte au centre, la barre latérale à droite (chat, combat, acteurs, journaux), tes boutons en haut à gauche.")],
    html: `
<p class="te-tuto-intro">Cinq minutes pour savoir jouer. Chaque page = un sujet, une image, l'essentiel. Clique sur un titre du sommaire pour y aller.</p>
<h3>Tes boutons (en haut à gauche, au-dessus des joueurs)</h3>
<ul>
  <li><i class="fa-solid fa-id-card"></i> <b>Ma fiche</b> (ou <kbd>Maj</kbd>+<kbd>F</kbd>) : ouvre ton personnage.</li>
  <li><b>🎓 Tuto</b> : le tuto de la première heure te montre les vrais boutons, un par un (ou tape <b>/tuto</b>). <b>🆘 Où est… ?</b> (ou <kbd>Maj</kbd>+<kbd>O</kbd>) : un clic et je te montre où c'est.</li>
  <li><i class="fa-solid fa-scroll"></i> <b>Journal de combat</b> (ou <kbd>Maj</kbd>+<kbd>J</kbd>) : tout ce qui s'est passé pendant le combat.</li>
  <li><i class="fa-solid fa-book-open"></i> <b>Aide des joueurs</b> : ce tuto.</li>
  <li><i class="fa-solid fa-masks-theater"></i> <b>Prendre un personnage</b> : jouer le personnage d'un joueur absent, ou un PNJ allié du combat, pendant la séance, puis le rendre. Un personnage revient tout seul à son joueur quand il se connecte.</li>
</ul>
<p>Tes fiches et tes journaux se rouvrent toujours à la place et à la taille où tu les as laissés.</p>
<h3>Raccourcis utiles</h3>
<table class="te-tuto-table">
  <tr><td><kbd>Maj</kbd>+<kbd>F</kbd></td><td>Ma fiche</td></tr>
  <tr><td><kbd>H</kbd></td><td>Ma main de cartes (jeton sélectionné)</td></tr>
  <tr><td><kbd>P</kbd></td><td>Mes Possibilités par cosm</td></tr>
  <tr><td><kbd>Ctrl</kbd>+clic</td><td>Cibler un jeton (plusieurs à la suite)</td></tr>
  <tr><td><kbd>Maj</kbd>+<kbd>J</kbd></td><td>Journal de combat</td></tr>
</table>
<p class="te-tuto-astuce">Sur ta fiche, l'onglet <b>Aide de jeu</b> (ou le <i class="fa-solid fa-circle-question"></i> de la barre de titre) résume les règles en jeu.</p>` },

  { n: 2, titre: "Ta fiche de personnage", icone: "fa-id-card",
    figs: [fig("02-fiche", "La fiche : attributs à gauche, compétences au centre, Choc et Blessures en haut, onglets pour les armes, l'équipement et les pouvoirs.")],
    html: `
<ul>
  <li><b>Ouvrir</b> : bouton <i class="fa-solid fa-id-card"></i>, <kbd>Maj</kbd>+<kbd>F</kbd>, ou double-clic sur ton jeton.</li>
  <li><b>Attributs et compétences</b> : clique sur un nom pour faire un jet.</li>
  <li><b>En haut</b> : tes <b>Possibilités</b>, tes points de <b>Choc</b> et tes <b>Blessures</b>, et l'icône de <b>cartes</b> qui ouvre ta main.</li>
  <li><b>Onglets</b> : attaques et armes, équipement, Atouts, pouvoirs (sorts, miracles, psi), historique.</li>
  <li><b>Barre de titre</b> : ton jeton à glisser sur la carte, le bouton <i class="fa-solid fa-swords"></i> pour entrer dans le combat, et l'aide <i class="fa-solid fa-circle-question"></i>.</li>
</ul>` },

  { n: 3, titre: "Faire un jet", icone: "fa-dice-d20",
    figs: [fig("03-jet-fenetre", "La fenêtre de jet : la difficulté (ND), les modificateurs, les cibles."),
           fig("04-jet-chat", "Le résultat dans le chat : total, niveau de succès, et les boutons pour l'améliorer.")],
    html: `
<ol>
  <li>Clique sur une compétence (fiche ou barre de raccourcis). La fenêtre s'ouvre : vérifie le <b>ND</b> et les modificateurs, puis clique <b>⟦roll⟧</b> en bas.</li>
  <li>Le d20 est lancé. Sur <b>10 ou 20</b>, il est relancé et s'additionne. Le total du dé donne un <b>bonus</b>, ajouté à ta compétence : la ligne <b>🎲 Dé → bonus</b> sous chaque jet le montre, et le bouton <i class="fa-solid fa-dice-d20"></i> doré en haut à gauche (ou <kbd>Maj</kbd>+<kbd>B</kbd>) affiche la table en permanence.</li>
  <li>Le chat affiche le résultat : <b>Échec</b>, <b>Simple</b> (atteint le ND), <b>Supérieur</b> (+5), <b>Spectaculaire</b> (+10).</li>
</ol>
<p><b>Pas satisfait ?</b> Sous le résultat, tu peux encore cliquer <b>⟦poss⟧</b> (dépenser une Possibilité), jouer une carte <b>Héros</b> ou <b>Drame</b>, ou ajouter un bonus : le total est recalculé.</p>
<p class="te-tuto-regle">Règles p.108-109 (tests, ND, niveaux de succès). Un <b>1</b> au premier dé = échec critique.</p>` },

  { n: 4, titre: "Les Possibilités", icone: "fa-star",
    figs: [fig("05-possibilites", "Tes Possibilités en haut de la fiche, et le bouton « ⟦poss⟧ » sous un jet.")],
    html: `
<ul>
  <li>Tu reçois des <b>Possibilités</b> (en général <b>3 par Acte</b>) : ton MJ te dit quand.</li>
  <li><b>Relancer</b> : après un jet, clique <b>⟦poss⟧</b> sous le résultat, dans le Chat. Un second dé s'ajoute ; s'il fait moins de 10, il compte pour <b>10</b>. Une seule Possibilité par action.</li>
  <li><b>Annuler des dommages</b> : quand tu es touché, dépense une Possibilité et fais un test de <b>Réalité</b> (ND 10), même KO. Simple : 1 Blessure + tout le Choc. Supérieur : 2 Blessures. Spectaculaire : tout. Le bouton s'appelle <b>⟦soak⟧</b>, sous l'attaque dans le Chat (voir la page Dommages).</li>
  <li>Un personnage <b>Déconnecté</b> ne peut plus dépenser de Possibilités (voir la page Réalité).</li>
</ul>
<p class="te-tuto-regle">Règles p.110 (Possibilités) et p.117 (annulation des dommages).</p>` },

  { n: 5, titre: "Tes cartes : Destin et Cosm", icone: "fa-cards",
    figs: [fig("06-main", "Ta main : clique une carte pour la voir en grand, puis la jouer, la poser en Réserve, la montrer ou la donner."),
           fig("07-cosm", "La carte de Cosm, à part de ta main.")],
    html: `
<ul>
  <li><b>Ouvrir ta main</b> : icône de cartes sur ta fiche, ou touche <kbd>H</kbd>. Tu as <b>4 cartes du Destin</b> en début de Scène.</li>
  <li><b>Hors combat</b> : tu joues une carte quand tu veux (bouton <i class="fa-solid fa-circle-play"></i>).</li>
  <li><b>En combat</b> : d'abord la <b>Réserve d'Action</b>. À la fin de ton tour, tu poses <b>une</b> carte face visible dans ta Réserve (la main s'ouvre toute seule pour te le proposer). Ensuite, seules les cartes de la Réserve se jouent, à tout moment.</li>
  <li><b>Échanger</b> : une carte contre une carte (bouton <i class="fa-solid fa-share-from-square"></i>). En combat, depuis la Réserve.</li>
  <li><b>Action approuvée</b> : si tu réussis l'action indiquée en bas de la carte d'Action du round, tu pioches une carte du Destin.</li>
  <li><b>Moment critique</b> (une fois par Acte) : toute ta main passe d'un coup dans ta Réserve.</li>
  <li><b>Carte de Cosm</b> : quand ton MJ t'en donne une (en général une par Acte), elle ne compte pas dans ta main et se joue selon son texte.</li>
</ul>
<p class="te-tuto-regle">Règles p.111 (Actions approuvées), p.112-113 (Destin, Réserve, échanges, Moment critique, Cosm).</p>` },

  { n: 6, titre: "Ton jeton sur la carte", icone: "fa-chess-pawn",
    figs: [fig("08-jeton", "Jeton sélectionné : le bandeau explique ses états ; une cible est marquée par des flèches.")],
    html: `
<ul>
  <li><b>Se déplacer</b> : glisse ton jeton. La distance s'affiche pendant le déplacement.</li>
  <li><b>Cibler</b> : <kbd>Ctrl</kbd>+clic sur un ennemi (plusieurs à la suite). <kbd>Ctrl</kbd>+clic à nouveau pour retirer.</li>
  <li><b>Attaquer vite</b> : glisse une arme de ta fiche (ou de la barre de raccourcis) <b>sur le jeton ennemi</b> : la cible, la difficulté et les dommages sont pris en compte.</li>
  <li><b>Attaquer depuis ta fiche</b> (onglet ⟦stats⟧, liste des attaques) : au bout de la ligne de l'arme, <b>une seule icône lance l'attaque</b> : <i class="fa-solid fa-gun"></i> arme à feu ou lourde, <i class="fa-solid fa-crosshairs"></i> arme de jet, <i class="fa-solid fa-khanda"></i> arme de mêlée, <i class="fa-solid fa-hand-fist"></i> autre attaque, <i class="fas fa-dice-d20"></i> sort, miracle ou pouvoir psi. <b>À mains nues</b> : le mot ⟦unarmed⟧ en haut de la liste. Les autres icônes ne lancent rien : <i class="fa-solid fa-bolt"></i> test de contradiction (si le MJ le demande), <i class="fas fa-edit"></i> modifier, <i class="fa-solid fa-rotate-right"></i> recharger, <i class="fas fa-trash"></i> supprimer.</li>
  <li><b>États</b> : clic sur un jeton → un bandeau explique ses états (Déstabilisé, Vulnérable…) et quand ils finissent. La <b>colonne d'icônes à gauche de l'écran</b> sert au MJ à les poser : n'y touche pas, ce n'est pas une attaque.</li>
  <li><b>En l'air ou à bord</b> : de petites ailes = en vol ; l'étiquette <b>En selle</b> / <b>À bord</b> = passager d'une monture ou d'un véhicule.</li>
</ul>` },

  { n: 7, titre: "Le combat et la Ligne de Conflit", icone: "fa-swords",
    figs: [fig("09-combat", "L'onglet Combat : l'ordre héros / vilains et, à côté de chaque camp, les icônes de la Ligne de Conflit (survole-les).")],
    html: `
<ul>
  <li>Chaque round, le MJ retourne une <b>carte d'Action</b> : elle dit quel camp joue en premier (<b>H</b> héros, <b>V</b> vilains). Dans un camp, jouez dans l'ordre que vous voulez.</li>
  <li><b>Ton tour</b> : un déplacement + une action. Quand tu as fini, coche <b>tour joué</b> dans l'onglet Combat.</li>
  <li><b>Ligne de Conflit</b> : une icône à côté de ton camp = un effet pour ce round. <b>Survole-la</b> pour lire l'explication.</li>
</ul>
<table class="te-tuto-table">
  <tr><th colspan="2">Avantages</th></tr>
  <tr><td>Inspiration</td><td>Le camp récupère 2 points de Choc.</td></tr>
  <tr><td>Un de plus !</td><td>Un dé de plus à chaque jet, ajouté au premier.</td></tr>
  <tr><td>Vivacité</td><td>Le camp rejoue un tour complet ce round.</td></tr>
  <tr><th colspan="2">Désavantages</th></tr>
  <tr><td>Déferlement</td><td>Test de Contradiction pour ceux qui ne sont pas de cette réalité ou portent du matériel étranger.</td></tr>
  <tr><td>Désorientés</td><td>Pas de cartes de la Réserve ce round.</td></tr>
  <tr><td>Déstabilisés</td><td>−2 à tous les tests jusqu'à la fin du prochain tour.</td></tr>
  <tr><td>Fatigués</td><td>2 points de Choc à la fin du tour.</td></tr>
  <tr><td>Revers</td><td>Un coup du sort décidé par le MJ (sinon : tour perdu).</td></tr>
</table>
<p class="te-tuto-regle">Règles p.111-112 (carte d'Action, initiative, Ligne de Conflit).</p>` },

  { n: 8, titre: "Dommages : Choc, Blessures, KO", icone: "fa-heart-crack",
    figs: [fig("10-dommages", "Le message de dommages : Choc et Blessures, avec le bouton pour les annuler avec une Possibilité.")],
    html: `
<ul>
  <li><b>Choc</b> : la fatigue et les coups légers. Au-delà de ton maximum (en général ton Esprit) : <b>KO</b>.</li>
  <li><b>Blessures</b> : les vrais coups. Chacune donne <b>−1</b> à tous tes tests (−3 au maximum). Au-delà de 3 : test de <b>Défaite</b> (Force ou Esprit, le plus faible).</li>
  <li><b>Touché ?</b> Dans le <b>Chat</b>, sous l'attaque : <b>⟦damage⟧</b> = tu prends les dégâts ; <b>⟦soak⟧</b> = tu essaies de les réduire avec 1 Possibilité : lance le dé (<b>⟦roll⟧</b>), clique <b>⟦applySoak⟧</b>, puis <b>⟦damage⟧</b> s'il en reste. Rien ne se compte tout seul : c'est toi qui cliques. Bouton <b>🆘</b> → « 💥 Je suis touché ».</li>
  <li><b>KO</b> : plus aucune action, ni Possibilité, ni carte, pendant 30 minutes ou jusqu'à la fin de la Scène.</li>
  <li><b>Souffler</b> : en combat, renoncer à tout ton tour = récupérer 2 points de Choc (pas au contact d'un ennemi).</li>
</ul>
<p class="te-tuto-regle">Règles p.116-118 (Choc, KO, Blessures, Défaite, récupération).</p>` },

  { n: 9, titre: "Le journal de combat", icone: "fa-scroll",
    figs: [fig("11-journal-combat", "Le journal de combat : chaque jet, son résultat, les dommages, les Possibilités dépensées.")],
    html: `
<ul>
  <li>S'ouvre tout seul au début d'un combat ; sinon bouton <i class="fa-solid fa-scroll"></i> ou <kbd>Maj</kbd>+<kbd>J</kbd>.</li>
  <li>Une ligne par action : qui, quoi, contre qui, le résultat en couleur et les dommages.</li>
  <li>Les chocs de véhicules contre les murs y sont aussi (« Mur fissuré », « Mur brisé »…).</li>
  <li>Clique une ligne pour retrouver le message complet dans le chat.</li>
</ul>` },

  { n: 10, titre: "Recharger son arme", icone: "fa-arrows-rotate",
    figs: [fig("12-recharger", "Dans la liste des armes : les munitions restantes et le bouton recharger.")],
    html: `
<ul>
  <li>Chaque tir consomme des munitions ; le compteur est dans la liste des armes de ta fiche.</li>
  <li><b>Recharger</b> : bouton <i class="fa-solid fa-rotate-right"></i> à côté de l'arme. Il faut des munitions de réserve ; c'est une <b>action simple</b>.</li>
  <li>Arme marquée <b>Rechargement</b> (lente à recharger) : il faut <b>tout ton tour</b>, sans autre action.</li>
  <li><kbd>Maj</kbd>+clic sur recharger = sans dépenser de munitions (bouclier lancé, arme ramassée) : le MJ est prévenu.</li>
</ul>
<p class="te-tuto-regle">Règles p.155 (munitions, rechargement).</p>` },

  { n: 11, titre: "Réalité, axiomes et déconnexion", icone: "fa-tornado",
    figs: [fig("13-deconnexion", "Un personnage Déconnecté : halo rouge sur le jeton, et le test de reconnexion.")],
    html: `
<ul>
  <li><b>Axiomes</b> : chaque réalité a quatre niveaux, <b>Magie</b>, <b>Social</b>, <b>Spirituel</b> et <b>Technologie</b> (0 à 30). Ils disent ce qui y fonctionne.</li>
  <li><b>Contradiction</b> : utiliser un objet ou un pouvoir au-dessus des axiomes du lieu ou de ta réalité. Le jet le dit tout seul.
    <ul><li><b>Cas 1</b> (au-dessus d'un seul des deux) : déconnecté sur un <b>1</b>.</li>
        <li><b>Cas 4</b> (au-dessus des deux) : déconnecté sur <b>1 à 4</b>.</li></ul></li>
  <li><b>Objet sans jet</b> (armure, implant qui réduit le Choc…) : bouton <i class="fa-solid fa-bolt"></i> à côté de l'objet sur ta fiche. Il est orange quand l'objet peut provoquer une Contradiction ici.</li>
  <li><b>Déferlement</b> (Ligne de Conflit) : un simple d20 pour tous ceux qui sont concernés, avec le cas le plus défavorable. Sur ta fiche, menu en haut à droite → <b>Contradictions et Déferlement</b>.</li>
  <li><b>Déconnecté</b> : plus de Possibilités (ni d'annulation de dommages, ni de cartes Héros ou Drame), et ce qui contredit le lieu ne marche plus.</li>
  <li><b>Se reconnecter</b> : au début de ton tour, test de <b>Réalité</b> gratuit : sans malus en zone Mixte, −4 en zone Dominante, −8 en zone Pure. Un échec critique : se transformer, ou perdre un rang de Réalité.</li>
</ul>
<p class="te-tuto-regle">Règles p.178-180 (Contradictions, Déferlement, Déconnexion, Reconnexion). Axiomes des cosms : Guide du MJ p.228.</p>` },

  { n: 13, titre: "La table des bonus", icone: "fa-table",
    figs: [fig("16-table-bonus", "La table des bonus (bouton dé ou Maj+B) : ton dernier dé est surligné, ici 6 → −4."),
           fig("17-ligne-bonus", "Sous chaque jet, la ligne « Dé → bonus » fait le calcul.")],
    html: `
<p>Le d20 ne s'ajoute pas tel quel : on lit le <b>bonus</b> qu'il donne, puis <b>Action = compétence + bonus + modificateurs</b>, comparée au ND.</p>
<table class="te-tuto-table">
  <tr><th>Dé</th><td>1</td><td>2</td><td>3-4</td><td>5-6</td><td>7-8</td><td>9-10</td><td>11-12</td><td>13-14</td><td>15</td><td>16</td><td>17</td><td>18</td><td>19</td><td>20</td></tr>
  <tr><th>Bonus</th><td>Échec</td><td>−8</td><td>−6</td><td>−4</td><td>−2</td><td>−1</td><td>0</td><td>+1</td><td>+2</td><td>+3</td><td>+4</td><td>+5</td><td>+6</td><td>+7</td></tr>
  <tr><th>Dé</th><td>21-25</td><td>26-30</td><td>31-35</td><td>36-40</td><td>41-45</td><td>46-50</td><td colspan="8">puis +1 tous les 5</td></tr>
  <tr><th>Bonus</th><td>+8</td><td>+9</td><td>+10</td><td>+11</td><td>+12</td><td>+13</td><td colspan="8"></td></tr>
</table>
<ul>
  <li>Sur <b>10 ou 20</b>, le dé est relancé et s'ajoute (d'où les totaux comme 41).</li>
  <li>Sous chaque jet, la ligne <b>🎲 Dé 41 → bonus +12</b> fait le calcul pour toi.</li>
  <li>Bouton <i class="fa-solid fa-dice-d20"></i> doré en haut à gauche, ou <kbd>Maj</kbd>+<kbd>B</kbd> : la table reste affichée, ton dernier dé est surligné. Tu peux la déplacer par son titre.</li>
</ul>
<p class="te-tuto-regle">Règles p.109 (table des bonus). Les modificateurs s'appliquent au bonus, jamais au dé.</p>` },

  { n: 14, titre: "Interactions et défense active", icone: "fa-masks-theater",
    figs: [],
    html: `
<p>On ne gagne pas un combat qu'avec des armes : on peut <b>déstabiliser</b> ou <b>exposer</b> un adversaire.</p>
<table class="te-tuto-table">
  <tr><th>Interaction</th><th>Attribut</th><th>Contre</th></tr>
  <tr><td><b>Intimidation</b> : faire peur</td><td>Esprit</td><td>son Intimidation (ou Esprit)</td></tr>
  <tr><td><b>Manœuvre</b> : feinter, déséquilibrer</td><td>Dextérité</td><td>sa Manœuvre (ou Dextérité)</td></tr>
  <tr><td><b>Provocation</b> : énerver, pousser à l'erreur</td><td>Charisme</td><td>sa Provocation (ou Charisme)</td></tr>
  <tr><td><b>Ruse</b> : tromper, embrouiller</td><td>Raison</td><td>sa Ruse (ou Raison)</td></tr>
</table>
<ul>
  <li><b>Simple</b> : un effet au choix. <b>Supérieur</b> : deux effets. <b>Spectaculaire</b> : en plus, <b>Choix du joueur</b> (un sbire est hors de combat, un chef perd un tour ; à voir avec le MJ).</li>
  <li><b>Déstabilisé</b> : −2 à toutes ses actions (−4 si Très). <b>Vulnérable</b> : +2 pour tous ceux qui l'attaquent (+4 si Très). Jusqu'à la fin de son <b>prochain</b> tour.</li>
  <li>Dans Foundry : clique la compétence sur ta fiche (ou la barre de raccourcis), avec l'ennemi ciblé. Le bandeau du jeton rappelle l'état et sa fin.</li>
</ul>
<h3>Défense active</h3>
<ul>
  <li>Tant que tu n'as pas agi ce round, tu peux <b>sacrifier ton tour</b> pour te défendre : à la première attaque contre toi, tu lances un dé et son <b>bonus</b> s'ajoute à <b>toutes</b> tes défenses du round (Esquive, parade, interactions…).</li>
  <li>Le bonus est toujours d'au moins <b>+1</b>.</li>
</ul>
<p class="te-tuto-regle">Règles p.115 (interactions offensives) et chapitre « Options d'action et de combat » (défense active).</p>` },

  { n: 15, titre: "Soigner ses Blessures", icone: "fa-kit-medical",
    figs: [],
    html: `
<ul>
  <li><b>Choc</b> : il part tout seul à la fin d'un combat. En combat, <b>souffler</b> (renoncer à son tour, pas au contact d'un ennemi) en retire 2.</li>
  <li><b>Premiers soins</b> (Raison) : 10 minutes, <b>ND 10 + le malus de Blessures</b> du blessé. Simple : −1 Blessure et fin du KO. Supérieur : −2. Spectaculaire : −3.</li>
  <li>Un même soigneur ne tente qu'<b>une fois</b> par blessé, et dans l'<b>heure</b> qui suit la blessure (mais il peut soigner une nouvelle Blessure).</li>
  <li>Pour aller plus vite ensuite (repos, hôpital) : <b>Médecine</b>, au choix du MJ.</li>
  <li>Une <b>Possibilité</b> peut aussi annuler des dommages au moment où tu les prends (page Possibilités).</li>
</ul>
<p class="te-tuto-regle">Règles p.82 (Premiers soins), p.117-118 (Choc, Blessures, guérison).</p>` },

  { n: 16, titre: "Régler Foundry pour toi", icone: "fa-sliders",
    figs: [fig("19-carte-fenetre", "Carte en fenêtre (pendant le réglage) : barre du haut pour la déplacer, coin en bas à droite pour la taille, « Plein écran » pour revenir. Ensuite le cadre disparaît ; bouton « Régler la carte » en haut, ou Maj+V, pour le régler à nouveau."),
           fig("18-carte-menace", "Une carte de menace montrée par le MJ : petite, déplaçable, ✕ pour la fermer.")],
    html: `
<ul>
  <li><b>En français</b> : barre de droite → onglet <i class="fa-solid fa-gears"></i> <b>Paramètres</b> → <b>Configurer les paramètres</b> → <b>Langue</b> : Français → Enregistrer (Foundry se recharge). Si ta fiche est encore en anglais, accepte la question « Passer en français ? » (ou 🆘 → 🇫🇷 Passer en français), ou demande au MJ.</li>
  <li><b>Les dés 3D</b> : Paramètres → Dice So Nice → couleurs, taille, vitesse, ou les couper.</li>
  <li><b>Barre de droite</b> : la flèche en haut la replie ; tire son bord gauche pour l'élargir ou la rétrécir.</li>
  <li><b>Barre de raccourcis</b> : Paramètres → Torg – États lisibles → taille de la barre (60 à 100 %).</li>
  <li><b>Plein écran</b> : bouton <i class="fa-solid fa-expand"></i> en haut à gauche, ou <kbd>F11</kbd>.</li>
  <li><b>Fenêtres</b> (fiche, journal) : tire le coin en bas à droite pour la taille, la barre de titre pour la déplacer, double-clic sur la barre de titre pour la réduire. Elles se <b>rouvrent à la même place</b>.</li>
  <li><b>La carte</b> : molette pour zoomer, clic droit maintenu pour se déplacer. En haut : <b>Masquer la carte</b> (voir le décor), ou <b>Carte en fenêtre</b> (un cadre que tu places et redimensionnes, le décor autour ; il devient invisible ensuite : bouton <b>Régler la carte</b> en haut, ou <kbd>Maj</kbd>+<kbd>V</kbd>, pour le régler de nouveau). La bulle ou <kbd>Maj</kbd>+<kbd>M</kbd> la rappelle.</li>
  <li><b>Une carte de menace</b> envoyée par le MJ s'affiche en petit : déplace-la, ou ferme-la avec ✕.</li>
</ul>` },

  { n: 17, titre: "Changer ou prendre un personnage", icone: "fa-people-arrows",
    figs: [],
    html: `
<ul>
  <li><b>Choisir ton personnage</b> : onglet Acteurs, bouton <b>+</b> au bout de la ligne, ou clic droit → <b>M'attribuer ce personnage</b>. Un archétype te donne une <b>copie à ton nom</b>.</li>
  <li><b>Jouer pour un absent</b> : bouton <i class="fa-solid fa-masks-theater"></i> en haut à gauche, ou clic droit sur le combattant dans l'onglet Combat. Tu peux prendre le personnage d'un joueur <b>déconnecté</b> ou un <b>PNJ allié</b> du combat (jamais un neutre ni un ennemi). Le MJ accepte la demande. Tu le joues en plus du tien.</li>
  <li><b>Le rendre</b> : même bouton, ou menu ⋮ de sa fiche → Rendre. Il revient aussi tout seul quand son joueur se connecte.</li>
  <li><b>Arrêter ton personnage</b> : menu ⋮ de ta fiche → <b>Abandonner</b>. Il part dans « Anciens PJ » ; ses XP ne passent au suivant que si le MJ le décide.</li>
</ul>` },

  { n: 18, titre: "Problème d'affichage : fenêtre trop petite, fiche coupée, zoom", icone: "fa-display",
    figs: [],
    html: `
<p><i>Mots-clés : écran trop petit, fenêtre trop petite, fiche coupée, fiche à moitié, je ne vois pas mes cartes, je ne vois pas la barre, zoom, message rouge 1024 × 768, résolution, tout est trop gros, rien ne rentre, tout est en anglais, langue, français, english.</i></p>
<p>Foundry a besoin d'une fenêtre d'au moins <b>1024 × 768</b>. En dessous, la fiche se tasse (le haut avec tes Blessures, ton Choc et tes Possibilités disparaît), les cartes ou la barre du bas sortent de l'écran, et un <b>message rouge</b> peut s'afficher.</p>
<ol>
  <li><kbd>F11</kbd> : plein écran du navigateur (les onglets et la barre des tâches disparaissent, on gagne de la hauteur). <kbd>F11</kbd> de nouveau pour revenir.</li>
  <li><kbd>Ctrl</kbd>+<kbd>−</kbd> une ou deux fois : tout devient un peu plus petit, mais tout rentre (90 %, 80 %).</li>
  <li><kbd>Ctrl</kbd>+<kbd>0</kbd> seulement si tu avais trop zoomé : remet le zoom du navigateur à 100 %.</li>
  <li>Windows : clic droit sur le bureau → <b>Paramètres d'affichage</b> → <b>Échelle</b> à 100 % ou 125 % ; <b>Résolution</b> : celle marquée « recommandée ».</li>
  <li>La fiche est encore coupée ? Tire son coin en bas à droite pour l'agrandir.</li>
</ol>
<p><b>Tout est en anglais ?</b> Bouton <b>🆘</b> → « 🇫🇷 Passer en français » (Foundry se recharge). Ou à la main : <b>Paramètres</b> (<i>Settings</i>, roue dentée à droite) → <b>Configurer les paramètres</b> (<i>Configure Settings</i>) → <b>Langue</b> (<i>Language</i>) → <b>Français</b>, puis enregistrer (<i>Save</i>).</p>
<p><b>Un message rouge ou orange ?</b> Lis-le et dis-le au MJ, même s'il a l'air sans importance. Bouton <b>🆘</b> (<kbd>Maj</kbd>+<kbd>O</kbd>) → « Mon écran est trop petit ».</p>` },

  { n: 12, titre: "Véhicules, montures et percussion", icone: "fa-car-side",
    figs: [fig("14-vehicule", "Passagers « À bord » d'un véhicule ; on déplace le véhicule ou son conducteur."),
           fig("15-percussion", "Foncer dans un mur : le véhicule s'arrête contre l'obstacle, le test décide s'il passe.")],
    html: `
<ul>
  <li><b>Monter à bord / en selle</b> : pose ton jeton sur le véhicule ou la monture. L'étiquette <b>À bord</b> / <b>En selle</b> apparaît, et tu suis ses déplacements.</li>
  <li><b>Conduire</b> : la compétence Véhicules (terrestres, aériens, aquatiques) + la Maniabilité. C'est aussi la défense du pilote.</li>
  <li><b>Dommages</b> : un véhicule ne prend pas de Choc ; ce Choc va aux passagers.</li>
  <li><b>Percuter un mur</b> : le véhicule roule jusqu'à l'obstacle et s'y arrête. Test de Véhicules contre ND 6 : si le mur cède, une brèche s'ouvre et il continue ; sinon il reste bloqué. Marques sur la carte : <b>Fissuré</b> (orange), <b>Brèche</b> (rouge).</li>
  <li><b>Percuter une cible</b> (caisse, arbre, autre véhicule, créature) : le véhicule se tourne vers elle et roule jusqu'au contact. Test de Véhicules contre sa défense (objet immobile : ND 6) ; chacun prend la Résistance de l'autre, plus des dés bonus selon le résultat.</li>
</ul>
<p class="te-tuto-regle">Règles p.132-133 (véhicules, collisions, percussion), p.125 (objets immobiles).</p>` }
];

PAGES_AIDE.sort((a, b) => a.n - b.n);

/* ---------- Construction du journal ---------- */
function extensionDe(nom, liste) { return liste.get(nom) ?? "webp"; }

function htmlPage(p, imgs, ext) {
  const figures = p.figs.filter(f => imgs.has(f.img)).map(f =>
    `<figure class="te-tuto-fig"><img src="${DOSSIER_IMG}/${f.img}.${extensionDe(f.img, ext)}" alt="${f.legende.replace(/"/g, "&quot;")}"><figcaption>${f.legende}</figcaption></figure>`).join("");
  return `<div class="te-tuto"><h2><i class="fa-solid ${p.icone}"></i> ${p.titre}</h2>${figures}${p.html}</div>`;
}
function htmlSommaire(journalId) {
  const lien = (p) => `@UUID[JournalEntry.${journalId}.JournalEntryPage.${id(p.n)}]{${p.titre}}`;
  return `<div class="te-tuto te-tuto-sommaire">
<h2><i class="fa-solid fa-book-open"></i> Sommaire</h2>
<p class="te-tuto-intro">Une page par sujet, environ 30 secondes chacune. Le bouton <b>🎓 Tuto</b> (en haut à gauche) te montre les vrais boutons à l'écran ; <b>🆘 Où est… ?</b> retrouve un bouton en un clic.</p>
<ol class="te-tuto-liste">${PAGES_AIDE.map(p => `<li><i class="fa-solid ${p.icone}"></i> ${lien(p)}</li>`).join("")}</ol></div>`;
}

export async function majJournalAide({ forcer = false } = {}) {
  const fichiers = await (async () => {
    try {
      const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
      const r = await FP.browse("data", DOSSIER_IMG);
      return (r.files ?? []).map(f => decodeURIComponent(f.split("/").pop()));
    } catch (e) { return []; }
  })();
  const ext = new Map(fichiers.map(f => { const m = f.match(/^(.*)\.(webp|png|jpe?g)$/i); return m ? [m[1], m[2]] : null; }).filter(Boolean));
  const imgs = new Set(ext.keys());
  const signature = `${VERSION_AIDE}|${[...imgs].sort().join(",")}`;

  let j = game.journal.find(x => x.getFlag(MOD, "aideJoueurs"));
  if (j && !forcer && j.getFlag(MOD, "signature") === signature) return j;

  const { OBSERVER } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  let dossier = game.folders.find(f => f.type === "JournalEntry" && f.name === DOSSIER_JOURNAL);
  if (!dossier) dossier = await Folder.create({ name: DOSSIER_JOURNAL, type: "JournalEntry", color: "#b8860b" });
  if (!j) j = await JournalEntry.create({ name: NOM_JOURNAL, folder: dossier.id, ownership: { default: OBSERVER },
    flags: { [MOD]: { aideJoueurs: true } } });

  const maintenant = Date.now();
  const i18nFr = await i18nFrancais();   // toujours « Ann. Dom. (Soak) », même si le MJ joue en anglais
  const pages = [
    { _id: id(0), name: "Sommaire", type: "text", sort: 0, title: { show: false }, text: { format: 1, content: htmlSommaire(j.id) } },
    ...PAGES_AIDE.map(p => ({ _id: id(p.n), name: p.titre, type: "text", sort: p.n * 100, title: { show: false },
      text: { format: 1, content: libelles(htmlPage(p, imgs, ext), i18nFr, { bilingue: true }) } }))
  ].map(p => ({ ...p, flags: { [MOD]: { pageAide: true, ecritLe: maintenant } } }));
  // On ne touche qu'aux pages du module (identifiants fixes) : les pages ajoutées par le MJ restent telles quelles.
  // Une page du module retouchée par le MJ depuis sa dernière écriture est d'abord copiée (« … (version MJ) »).
  const aCreer = [], aMaj = [], copies = [];
  for (const p of pages) {
    const ex = j.pages.get(p._id);
    if (!ex) { aCreer.push(p); continue; }
    const ecrit = Number(ex.getFlag(MOD, "ecritLe") ?? ex._stats?.createdTime ?? 0);
    const modifie = Number(ex._stats?.modifiedTime ?? 0);
    if (ecrit && modifie > ecrit + 5000) {
      const nom = `${ex.name} (version MJ)`;
      if (!j.pages.some(x => x.name === nom && x.text?.content === ex.text?.content))
        copies.push({ name: nom, type: "text", sort: (ex.sort ?? 0) + 1, text: { format: ex.text?.format ?? 1, content: ex.text?.content ?? "" } });
    }
    const { _id, ...reste } = p;
    aMaj.push({ _id, ...reste });
  }
  if (copies.length) await j.createEmbeddedDocuments("JournalEntryPage", copies);
  if (aMaj.length) await j.updateEmbeddedDocuments("JournalEntryPage", aMaj);
  if (aCreer.length) await j.createEmbeddedDocuments("JournalEntryPage", aCreer, { keepId: true });
  if (copies.length) console.log(`Torg-MJ | journal d'aide : ${copies.length} page(s) retouchée(s) par le MJ copiée(s) avant mise à jour`);
  await j.update({ ownership: { default: OBSERVER }, [`flags.${MOD}.signature`]: signature });
  console.log(`Torg-MJ | journal « ${NOM_JOURNAL} » mis à jour (${imgs.size} image(s))`);
  return j;
}

export async function ouvrirAideJoueurs(pageN = 0) {
  const j = game.journal.find(x => x.getFlag(MOD, "aideJoueurs"));
  if (!j) return ui.notifications.info("Le journal d'aide n'existe pas encore : le MJ doit se connecter une fois.");
  j.sheet.render({ force: true, pageId: id(pageN) });
}
globalThis.TorgAideJoueurs = { ouvrir: ouvrirAideJoueurs, maj: majJournalAide, pages: PAGES_AIDE };

Hooks.once("ready", () => {
  // Un seul MJ (le premier MJ actif) écrit le journal
  const mj = game.users.activeGM ?? game.users.find(u => u.isGM && u.active);
  if (!game.user.isGM || mj?.id !== game.user.id) return;
  setTimeout(() => majJournalAide().catch(e => console.warn("Torg-MJ | journal d'aide", e)), 2500);
});

// Clic sur une copie d'écran = l'agrandir
document.addEventListener("click", (ev) => {
  const img = ev.target?.closest?.(".te-tuto-fig img");
  if (!img) return;
  ev.preventDefault();
  const IP = foundry.applications?.apps?.ImagePopout ?? globalThis.ImagePopout;
  try { new IP({ src: img.getAttribute("src"), window: { title: img.alt?.slice(0, 80) || "Aide" } }).render({ force: true }); }
  catch (e) { try { new IP(img.getAttribute("src"), { title: "Aide" }).render(true); } catch (e2) {} }
}, true);
