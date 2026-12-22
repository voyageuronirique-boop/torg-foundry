# torg-foundry

Modules Foundry VTT maison pour une campagne **Torg Eternity** (système Torg Eternity, Foundry v14).

| Module | Rôle |
| --- | --- |
| `torg-etats` | Interface de jeu : états, attaques, munitions, cartes, aide de jeu, personnages des joueurs, cartes de menace et dévoilement progressif |
| `torg-menaces` | Objets (Tech, cosm, axiome secondaire, livre/page, description), illustrations |
| `torg-scenarios` | Journaux de scénario créés et mis à jour automatiquement, prompteur du MJ |
| `torg-scene-bulle` | Masquer la carte pour voir le fond, bulle pour la rappeler |
| `rappel-sauvegarde` | Rappel de sauvegarde à l'ouverture du monde |
| `interaction-choix` | Choix Déstabilisé / Vulnérable après une attaque d'interaction |
| `torg-cascade` | Nouvelles fenêtres décalées en cascade |
| `torg-glisser-attaque` | Glisser une arme sur un pion pour attaquer ; aura « DÉCONNECTÉ » |

Restent hors du dépôt (contenu des livres dans le dossier du module) : `torg-ecrans-mj`, `torg-livres`, `torg-jour-un`.

## Installation (une seule fois par module)

Foundry → **Modules complémentaires** → **Installer un module** → champ **URL du manifeste** :

```
https://raw.githubusercontent.com/voyageuronirique-boop/torg-foundry/main/modules/<module>/module.json
```

Ensuite, les mises à jour se font avec le bouton **Mettre à jour** de Foundry.

## Données privées

Ce dépôt ne contient que le code. Les données tirées des livres (descriptions d'objets, versos d'archétypes, portraits, scénarios)
vivent hors du dépôt, dans le dossier `torg-donnees` des données utilisateur de Foundry, fourni séparément au propriétaire de la campagne.

## Publier une nouvelle version

1. Modifier `modules/<module>/`, augmenter `version` dans son `module.json`.
2. `./build.sh` (refait `dist/<module>.zip`).
3. Commit + push sur `main`.
