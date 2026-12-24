// Torg – Cartes de menace automatiques
// Choix de l'image : 1) image du même nom dans le dossier d'illustrations (réglage),
// 2) version « -large » du portrait, 3) le portrait lui-même.
// Un fond choisi à la main sur la carte n'est plus jamais remplacé automatiquement.

const MOD = "torg-menaces";

// Données tirées des livres : rangées hors du module (dossier « torg-donnees » des données de Foundry),
// pour que le code puisse être publié sans le contenu des livres. Repli sur l'ancien emplacement.
async function chargerDonnee(chemins, type = "json") {
  for (const c of chemins) {
    try { const r = await fetch(c); if (r.ok) return type === "json" ? await r.json() : await r.text(); } catch (e) {}
  }
  throw new Error(`Données introuvables : ${chemins.join(" ou ")}`);
}
const CHAMP = "system.details.threatcardbg";
const PAR_DEFAUT = /icons\/svg\/|mystery-man|systems\/torgeternity\/images\/icons/i;
const IMAGE = /\.(webp|png|jpe?g|avif|gif)$/i;
const norm = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const nomFichier = (c) => decodeURIComponent(c.split("/").pop()).replace(/\.[^.]+$/, "");
const dossierDe = (c) => c.split("/").slice(0, -1).join("/");

Hooks.once("init", () => {
  game.settings.register(MOD, "dossier", {
    name: "Dossier d'illustrations des menaces",
    hint: "Facultatif. Une image qui porte le nom de la menace (ex. « Cobra Noir.webp ») y est choisie en priorité.",
    scope: "world", config: true, type: String, default: "", filePicker: "folder"
  });
  game.settings.register(MOD, "rattrapage", {
    name: "Au démarrage, compléter les menaces sans fond de carte",
    scope: "world", config: true, type: Boolean, default: true
  });
});

/* Verrou des compendiums partagé entre toutes les fonctions du module : le compendium est déverrouillé à la première
   demande et reverrouillé (s'il l'était) quand la dernière a fini — deux tâches ne se referment plus la porte au nez. */
const _ouverts = new Map();
async function ouvrirPack(pack) {
  const e = _ouverts.get(pack.collection) ?? { n: 0, verrou: pack.locked };
  e.n++; _ouverts.set(pack.collection, e);
  try { if (pack.locked) await pack.configure({ locked: false }); }
  catch (err) { if (--e.n <= 0) _ouverts.delete(pack.collection); throw err; }
  return true;
}
async function fermerPack(pack) {
  const e = _ouverts.get(pack.collection); if (!e) return;
  if (--e.n > 0) return;
  _ouverts.delete(pack.collection);
  if (e.verrou) try { await pack.configure({ locked: true }); } catch (err) {}
}

function estResponsable() {
  const gms = game.users.filter(u => u.isGM && u.active).sort((a, b) => a.id.localeCompare(b.id));
  return gms[0]?.id === game.user.id;
}

const cache = new Map();
async function fichiers(dossier) {
  if (!dossier) return [];
  if (cache.has(dossier)) return cache.get(dossier);
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? FilePicker;
  let liste = [];
  try { liste = (await FP.browse("data", dossier)).files.filter(f => IMAGE.test(f)); } catch (e) {}
  cache.set(dossier, liste);
  return liste;
}

async function choisirImage(actor) {
  const dossier = game.settings.get(MOD, "dossier").replace(/\/$/, "");
  const parNom = (await fichiers(dossier)).find(f => norm(nomFichier(f)) === norm(actor.name));
  if (parNom) return parNom;
  if (!actor.img || PAR_DEFAUT.test(actor.img)) return null;
  const large = (await fichiers(dossierDe(actor.img))).find(f => norm(nomFichier(f)) === norm(nomFichier(actor.img) + " large"));
  return large ?? actor.img;
}

async function remplir(actor) {
  const img = await choisirImage(actor);
  if (!img || img === foundry.utils.getProperty(actor, CHAMP)) return;
  await actor.update({ [CHAMP]: img, [`flags.${MOD}.auto`]: true }, { [MOD]: true });
}

// Nouvelle menace (créée ou importée d'un compendium)
Hooks.on("createActor", (actor) => {
  if (actor.type !== "threat" || !estResponsable() || actor.pack) return;
  if (!foundry.utils.getProperty(actor, CHAMP)) remplir(actor);
});

// Portrait changé, ou fond choisi à la main
Hooks.on("updateActor", (actor, changes, options) => {
  if (actor.type !== "threat" || !estResponsable() || options?.[MOD] || actor.pack) return;
  if (foundry.utils.hasProperty(changes, CHAMP)) {
    // Choix manuel : on n'y touchera plus
    actor.update({ [`flags.${MOD}.auto`]: false }, { [MOD]: true });
    return;
  }
  const auto = actor.getFlag(MOD, "auto");
  if (("img" in changes || "name" in changes) && (auto !== false || !foundry.utils.getProperty(actor, CHAMP))) remplir(actor);
});

// Au démarrage : rattraper les menaces sans fond (ajoutées pendant que le module était coupé)
Hooks.once("ready", async () => {
  if (!estResponsable() || !game.settings.get(MOD, "rattrapage")) return;
  const sans = game.actors.filter(a => a.type === "threat" && !foundry.utils.getProperty(a, CHAMP));
  for (const a of sans) await remplir(a);
  if (sans.length) console.log(`torg-menaces | ${sans.length} menace(s) complétée(s) au démarrage`);
});

/* ---------------- Illustrations des objets sur les fiches ----------------
   Quand un objet arrive sur une fiche (achat, glisser-déposer, nouveau PJ, import de compendium),
   il prend automatiquement l'illustration de l'objet du même nom dans tes Objets du monde ou tes compendiums. */
const DEFAUT_OBJET = /icons\/svg\/|mystery-man|item-bag/i;
const normO = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const cleO = (nom, type) => `${type}::${normO(nom)}`;
let catalogue = null;

Hooks.once("init", () => {
  game.settings.register(MOD, "illusObjets", {
    name: "Mettre à jour les illustrations des objets sur les fiches",
    hint: "Un objet ajouté à une fiche prend l'illustration de l'objet du même nom dans tes Objets du monde ou tes compendiums.",
    scope: "world", config: true, type: Boolean, default: true
  });
});

async function construireCatalogue() {
  const c = new Map();
  const ajouter = (nom, type, img) => { if (img && !DEFAUT_OBJET.test(img) && !c.has(cleO(nom, type))) c.set(cleO(nom, type), img); };
  for (const it of game.items) ajouter(it.name, it.type, it.img);
  const packs = game.packs.filter(p => p.documentName === "Item")
    .sort((a, b) => (a.metadata.packageType === "system") - (b.metadata.packageType === "system"));
  for (const p of packs) for (const e of await p.getIndex({ fields: ["img", "type"] })) ajouter(e.name, e.type, e.img);
  // Une image utilisée par 4 objets différents ou plus est un « bouche-trou » : on ne la propage pas
  const compte = new Map();
  for (const [k, img] of c) { const t = k.split("::")[0] + "|" + img; compte.set(t, (compte.get(t) ?? 0) + 1); }
  for (const [k, img] of [...c]) if ((compte.get(k.split("::")[0] + "|" + img) ?? 0) >= 4) c.delete(k);
  catalogue = c;
}

async function corrigerObjets(actor, items) {
  if (!catalogue) await construireCatalogue();
  const maj = [];
  for (const it of items) {
    const img = catalogue.get(cleO(it.name, it.type));
    if (img && img !== it.img) maj.push({ _id: it.id, img });
  }
  if (maj.length) await actor.updateEmbeddedDocuments("Item", maj, { [MOD]: true });
}

// Objet ajouté à une fiche du monde
// Acteur importé (archétype du compendium, nouveau PJ…) : ses objets sont complétés tout de suite
Hooks.on("createActor", (acteur) => {
  if (acteur.pack || !estResponsable()) return;
  completerObjets(acteur.items.contents, acteur);
  setTimeout(() => illustrerGeneriques(acteur, acteur.items.contents), 2000);
});
Hooks.on("updateItem", (item, changes, options) => {
  if (options?.[MOD] || item.pack || item.parent?.pack || !estResponsable()) return;
  if (!foundry.utils.hasProperty(changes, "system.axioms")) return;
  const sec = secondaireDevine(item);
  if (sec) item.update({ "system.secondaryAxiom": sec }, { [MOD]: true });
});
Hooks.on("createItem", (item, options) => {
  if (options?.[MOD] || !estResponsable() || !game.settings.get(MOD, "illusObjets")) return;
  const actor = item.parent;
  if (!actor || actor.pack) {
    // Objet du monde ou de compendium créé/modifié : le catalogue sera reconstruit au prochain besoin
    if (!actor) catalogue = null;
    return;
  }
  corrigerObjets(actor, [item]);
});
Hooks.on("updateItem", (item, changes) => { if (!item.parent && "img" in changes) catalogue = null; });

// Nouvelle fiche (créée ou importée) : tous ses objets d'un coup
Hooks.on("createActor", (actor) => {
  if (actor.pack || !estResponsable() || !game.settings.get(MOD, "illusObjets")) return;
  corrigerObjets(actor, actor.items);
});


/* ---------------- Macro « Mise à jour des illustrations » installée automatiquement ----------------
   Le module crée (ou met à jour) cette macro dans le dossier « Outils Torg », avec sa propre icône.
   Tu n'as rien à copier : elle apparaît dans l'onglet Macros, glisse-la dans ta barre. */
const MACRO_NOM = "Mise à jour des illustrations";
const MACRO_VERSION = "2";
const MACRO_CODE = "// MACRO « Mettre à jour les illustrations »  v2  (type : Script, MJ uniquement)\n// Remplace l'image des objets (armes, armures, atouts, équipement…) portés par les personnages\n// par l'image de l'objet du même nom trouvé dans tes Objets du monde ou tes compendiums.\n// Tu choisis QUELLES fiches traiter : jetons sélectionnés, tous les PJ, tous les acteurs du monde,\n// et en option les acteurs rangés dans les compendiums (prétirés…).\n// Une liste montre les changements AVANT d'appliquer, ainsi que les objets sans image trouvée.\n\nif (!game.user.isGM) return ui.notifications.warn(\"Réservé au MJ.\");\nconst DialogV2 = foundry.applications.api.DialogV2;\nconst IMAGES_PAR_DEFAUT = /icons\\/svg\\/|mystery-man|item-bag/i;\nconst norm = (t) => String(t ?? \"\").normalize(\"NFD\").replace(/[̀-ͯ]/g, \"\").toLowerCase().replace(/\\s+/g, \" \").trim();\nconst cle = (nom, type) => `${type}::${norm(nom)}`;\n\n// 1) Quelles fiches ?\nconst choix = await DialogV2.wait({\n  window: { title: \"Mettre à jour les illustrations\" },\n  content: `<p>Quelles fiches traiter ?</p>\n    <div class=\"form-group\"><label><input type=\"radio\" name=\"portee\" value=\"selection\"> Jetons sélectionnés</label></div>\n    <div class=\"form-group\"><label><input type=\"radio\" name=\"portee\" value=\"pj\" checked> Tous les PJ (Chevaliers de la Tempête) du monde</label></div>\n    <div class=\"form-group\"><label><input type=\"radio\" name=\"portee\" value=\"tous\"> Tous les acteurs du monde (PJ, menaces, véhicules)</label></div>\n    <hr><div class=\"form-group\"><label><input type=\"checkbox\" name=\"packs\"> Aussi les acteurs des compendiums (prétirés…)</label></div>`,\n  rejectClose: false,\n  buttons: [\n    { action: \"ok\", label: \"Analyser\", default: true,\n      callback: (e, b) => ({ portee: b.form.querySelector(\"input[name=portee]:checked\").value, packs: b.form.elements.packs.checked }) },\n    { action: \"annuler\", label: \"Annuler\", callback: () => null }\n  ]\n});\nif (!choix) return;\n\n// 2) Catalogue nom+type -> image (priorité : Objets du monde, puis compendiums de modules/monde, puis du système)\nconst catalogue = new Map();\nconst ajouter = (nom, type, img) => {\n  if (!img || IMAGES_PAR_DEFAUT.test(img)) return;\n  const k = cle(nom, type);\n  if (!catalogue.has(k)) catalogue.set(k, img);\n};\nfor (const it of game.items) ajouter(it.name, it.type, it.img);\nconst packsObjets = game.packs.filter(p => p.documentName === \"Item\")\n  .sort((a, b) => (a.metadata.packageType === \"system\") - (b.metadata.packageType === \"system\"));\nfor (const pack of packsObjets) {\n  for (const e of await pack.getIndex({ fields: [\"img\", \"type\"] })) ajouter(e.name, e.type, e.img);\n}\n\n// 3) Acteurs à traiter\nlet acteurs = [];\nif (choix.portee === \"selection\") acteurs = canvas.tokens.controlled.map(t => t.actor).filter(Boolean);\nelse if (choix.portee === \"pj\") acteurs = game.actors.filter(a => a.type === \"stormknight\" || a.hasPlayerOwner);\nelse acteurs = [...game.actors];\nconst packsActeurs = choix.packs ? game.packs.filter(p => p.documentName === \"Actor\" && p.metadata.packageType !== \"system\") : [];\nfor (const pack of packsActeurs) {\n  const docs = await pack.getDocuments();\n  acteurs.push(...(choix.portee === \"pj\" ? docs.filter(a => a.type === \"stormknight\") : docs));\n}\nif (!acteurs.length) return ui.notifications.warn(\"Aucune fiche trouvée pour ce choix.\");\n\n// 4) Changements + objets sans correspondance\nconst changements = [], introuvables = new Set();\nfor (const acteur of acteurs) {\n  const maj = [];\n  for (const it of acteur.items) {\n    const img = catalogue.get(cle(it.name, it.type));\n    if (!img) { introuvables.add(it.name); continue; }\n    if (img !== it.img) maj.push({ _id: it.id, img, nom: it.name });\n  }\n  if (maj.length) changements.push({ acteur, maj });\n}\nconst total = changements.reduce((n, c) => n + c.maj.length, 0);\nconst liste = changements.map(c => `<li><b>${foundry.utils.escapeHTML(c.acteur.name)}</b>${c.acteur.pack ? \" <i>(compendium)</i>\" : \"\"} : ${c.maj.map(m => foundry.utils.escapeHTML(m.nom)).join(\", \")}</li>`).join(\"\");\nconst sans = [...introuvables].sort().map(n => foundry.utils.escapeHTML(n)).join(\", \");\nconst resume = `<p><b>${acteurs.length}</b> fiche(s) analysée(s) — <b>${total}</b> illustration(s) à mettre à jour.</p>\n  ${total ? `<ul style=\"max-height:240px;overflow:auto\">${liste}</ul>` : \"<p>Tout est déjà à jour.</p>\"}\n  ${sans ? `<details><summary>${introuvables.size} objet(s) sans illustration trouvée (nom différent dans les compendiums ?)</summary><p style=\"max-height:160px;overflow:auto\">${sans}</p></details>` : \"\"}`;\nif (!total) return DialogV2.prompt({ window: { title: \"Illustrations\" }, content: resume });\nconst ok = await DialogV2.confirm({ window: { title: \"Appliquer ?\" }, content: resume });\nif (!ok) return;\n\n// 5) Appliquer (déverrouille un compendium le temps de l'écriture, puis le remet comme avant)\nconst verrous = new Map();\nfor (const c of changements) {\n  const pack = c.acteur.pack ? game.packs.get(c.acteur.pack) : null;\n  if (pack?.locked && !verrous.has(pack)) { verrous.set(pack, true); await pack.configure({ locked: false }); }\n  await c.acteur.updateEmbeddedDocuments(\"Item\", c.maj.map(({ _id, img }) => ({ _id, img })));\n}\nfor (const pack of verrous.keys()) await pack.configure({ locked: true });\nui.notifications.info(`${total} illustration(s) mise(s) à jour sur ${changements.length} fiche(s).`);\n";

Hooks.once("ready", async () => {
  if (!estResponsable()) return;
  let dossier = game.folders.find(f => f.type === "Macro" && f.name === "Outils Torg");
  if (!dossier) dossier = await Folder.create({ name: "Outils Torg", type: "Macro" });
  const donnees = {
    name: MACRO_NOM, type: "script", command: MACRO_CODE, folder: dossier.id,
    img: `modules/${MOD}/icons/illustrations.svg`,
    flags: { [MOD]: { macro: "illustrations", version: MACRO_VERSION } }
  };
  const existante = game.macros.find(m => m.getFlag(MOD, "macro") === "illustrations")
                 ?? game.macros.find(m => m.name === MACRO_NOM || m.name === "Mettre à jour les illustrations");
  if (!existante) await Macro.create(donnees);
  else if (existante.getFlag(MOD, "version") !== MACRO_VERSION || existante.name !== MACRO_NOM) {
    // Mise à jour du code et de l'icône ; le dossier choisi par le MJ est respecté
    const { folder, ...maj } = donnees;
    await existante.update(maj);
  }
});

/* ---------------- Cosm et indice Tech des objets (d'après les tables d'équipement du livre de base) ----------------
   Les contradictions se calculent avec les AXIOMES de l'objet (surtout Tech), comparés à ceux du personnage et de la zone.
   Un objet dont les axiomes sont à 0 ne provoque donc jamais de contradiction.
   - Les objets reconnus dans les tables du livre reçoivent leur indice Tech, leur cosm et leurs traits de rafale
     (seulement si ces champs sont vides : rien de ce que tu as saisi n'est écrasé).
   - Les autres objets sans axiomes portent un ⚠ sur la fiche, avec une bulle qui explique quoi compléter.
   - Atouts : bulle d'aide sur le cosm (seuls les Atouts « ★ » dépendent de leur cosm). */
const TYPES_EQUIPEMENT = ["meleeweapon", "missileweapon", "firearm", "heavyweapon", "armor", "shield", "gear", "implant"];
let tableEquipement = null;
const singulier = (t) => t.split(" ").map(m => m.length > 3 ? m.replace(/s$/, "") : m).join(" ");
const variantesNom = (n) => { const a = normE(n), b = normE(String(n).replace(/\(.*?\)/g, "")); return [a, b, singulier(a), singulier(b)]; };
const chercherRef = (table, nom) => { for (const c of variantesNom(nom)) if (table.has(c)) return table.get(c); return null; };
const normE = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9'./-]+/g, " ").trim();

Hooks.once("init", () => {
  game.settings.register(MOD, "objetsAppris", { scope: "world", config: false, type: Object, default: {} });
  game.settings.register(MOD, "apprendre", {
    name: "Retenir les objets complétés à la main",
    hint: "Quand vous remplissez la Tech, le cosm, l'axiome secondaire ou la référence (livre, page) d'un objet absent des livres, ces valeurs sont appliquées à tous ses exemplaires, présents et futurs.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "axiomesAuto", {
    name: "Compléter le cosm et l'indice Tech des objets",
    hint: "D'après les tables d'équipement du livre de base. Ne remplace jamais une valeur déjà saisie.",
    scope: "world", config: true, type: Boolean, default: true
  });
});

async function chargerTable() {
  if (tableEquipement) return tableEquipement;
  try {
    const brut = await chargerDonnee([`torg-donnees/menaces/equipement.json`, `modules/${MOD}/donnees/equipement.json`]);
    tableEquipement = new Map(Object.entries(brut).map(([n, v]) => [normE(n), v]));
    // Variantes : sans parenthèses, au singulier
    for (const [n, v] of Object.entries(brut)) for (const c of variantesNom(n)) if (!tableEquipement.has(c)) tableEquipement.set(c, v);
  } catch (e) { tableEquipement = new Map(); console.warn(`${MOD} | table d'équipement introuvable`, e); }
  // Objets appris (saisis à la main dans ce monde) : le livre reste prioritaire
  for (const [cle, v] of Object.entries(game.settings.get(MOD, "objetsAppris") ?? {}))
    if (!tableEquipement.has(cle)) tableEquipement.set(cle, { ...v, appris: true });
  return tableEquipement;
}

// Apprentissage : quand le MJ complète à la main un objet absent des livres,
// ses valeurs sont retenues et appliquées à toutes les copies de cet objet, présentes et futures.
async function apprendreObjet(it) {
  if (!game.settings.get(MOD, "apprendre") || !TYPES_EQUIPEMENT.includes(it.type)) return;
  const table = await chargerTable();
  const ref = chercherRef(table, it.name);
  if (ref && !ref.appris) return; // objet du livre : rien à apprendre
  const ax = it.system?.axioms ?? {}, sec = it.system?.secondaryAxiom;
  const src = it.getFlag(MOD, "source") ?? {};
  const v = {};
  if (Number(ax.tech) > 0) v.tech = Number(ax.tech);
  if (it.system?.cosm && it.system.cosm !== "none") v.cosm = it.system.cosm;
  if (sec && sec !== "none" && Number(ax[sec]) > 0) v.sec = { [sec]: Number(ax[sec]) };
  if (src.livre) { v.livre = src.livre; if (src.page) v.page = src.page; }
  if (!Object.keys(v).length) return;
  const appris = foundry.utils.deepClone(game.settings.get(MOD, "objetsAppris") ?? {});
  const cle = normE(it.name);
  if (JSON.stringify(appris[cle]) === JSON.stringify(v)) return;
  appris[cle] = v;
  await game.settings.set(MOD, "objetsAppris", appris);
  tableEquipement = null;
  ui.notifications.info(`« ${it.name} » retenu : ses autres exemplaires et les futurs seront complétés automatiquement.`);
  // Les autres exemplaires du même nom, tout de suite
  const memes = (liste) => liste.filter(i => i.id !== it.id && normE(i.name) === cle);
  await completerObjets(memes(game.items.contents));
  for (const a of game.actors) { const l = memes(a.items.contents); if (l.length) await completerObjets(l, a); }
}
Hooks.on("updateItem", (item, changes, options) => {
  if (options?.[MOD] || item.pack || item.parent?.pack || !estResponsable()) return;
  const touche = ["system.axioms", "system.cosm", "system.secondaryAxiom", `flags.${MOD}.source`]
    .some(c => foundry.utils.hasProperty(changes, c));
  if (touche) setTimeout(() => apprendreObjet(item), 300);
});

const AXIOMES_SECONDAIRES = ["magic", "spirit", "social"];
// Axiome non-Tech porté par l'objet mais pas choisi comme « axiome secondaire » : invisible sur la ligne
const secondaireDevine = (it) => {
  const ax = it.system?.axioms ?? {};
  if (!("secondaryAxiom" in (it.system ?? {})) || (it.system.secondaryAxiom && it.system.secondaryAxiom !== "none")) return null;
  const cands = AXIOMES_SECONDAIRES.filter(k => Number(ax[k]) > 0).sort((a, b) => Number(ax[b]) - Number(ax[a]));
  return cands[0] ?? null;
};
// Valide = Tech > 0, ou axiome secondaire choisi (Magie / Spirituel / Social) avec une valeur > 0
const axiomeValide = (it) => {
  const ax = it.system?.axioms ?? {}, sec = it.system?.secondaryAxiom;
  return Number(ax.tech) > 0 || (!!sec && sec !== "none" && Number(ax[sec]) > 0);
};
const sansAxiomes = (it) => {
  const ax = it.system?.axioms ?? {};
  if (Number(ax.tech) > 0) return false;
  const sec = it.system?.secondaryAxiom;
  if (sec && sec !== "none") return !(Number(ax[sec]) > 0);
  return !AXIOMES_SECONDAIRES.some(k => Number(ax[k]) > 0);
};

// Notes des tables expliquées (d'après les livres)
const VERSION_FICHE = 4;
const GLOSSAIRE = [
  [/^Intégrale$/i, "Intégrale", "protège tout le corps, y compris contre le feu et les attaques qui visent les zones découvertes (Livre de base p. 144)."],
  [/^Torse$/i, "Torse", "ne couvre que le torse : une Attaque ciblée à -2 seulement (au lieu de -4) ignore le bonus d'armure (Livre de base p. 144)."],
  [/^Fatigue$/i, "Fatigue", "quand Fatigue sort sur la Ligne de Conflit, le porteur subit 1 point de Choc de plus (Livre de base p. 144)."],
  [/^Dex max (\d+)$/i, "Dex max", (m) => `la Dextérité du porteur ne peut pas dépasser ${m[1]} tant qu'il porte l'armure (Livre de base p. 144).`],
  [/^For min (\d+)$/i, "For min", (m) => `-1 en Dextérité et compétences liées par point de Force sous ${m[1]} (Livre de base p. 144).`],
  [/^Discret$/i, "Discret", "petit et facile à cacher : -2 à la fouille pour le trouver (Livre de base p. 148)."],
  [/^Lancée$/i, "Lancée", "peut aussi être lancée avec Armes de jet (Livre de base p. 148)."],
  [/^Lutte$/i, "Lutte", "permet une attaque de Lutte : voir Options de combat (Livre de base p. 125)."],
  [/^Deux mains$/i, "Deux mains", "se manie à deux mains ; à une main avec 10 en Force ou plus (Livre de base p. 148)."],
  [/^Déséquilibre$/i, "Déséquilibre", "la cible qui subit des dommages est Déstabilisée (Livre de base p. 148)."],
  [/^Douleur$/i, "Douleur", "si l'attaque inflige des dommages : +1 point de Choc (Livre de base p. 148)."],
  [/^Fragile$/i, "Fragile", "se brise sur un échec critique (Livre de base p. 148)."],
  [/^Peu maniable$/i, "Peu maniable", "l'attaquant devient Vulnérable s'il rate (Livre de base p. 148)."],
  [/^PA (\d+)$/i, "Pénétration d'armure", (m) => `ignore ${m[1]} points d'Armure de la cible (Livre de base p. 155).`],
  [/^Rafale courte$/i, "Rafale courte", "option Rafale courte : consomme 3 tirs (Tir en rafale, Livre de base p. 126)."],
  [/^Rafale longue$/i, "Rafale longue", "options Rafale courte ou longue : la longue consomme 7 tirs (Livre de base p. 126)."],
  [/^Rafale nourrie$/i, "Rafale nourrie", "ne tire qu'en Rafale nourrie ; les munitions comptent des rafales, pas des balles (Livre de base p. 126)."],
  [/^Encombrant$/i, "Encombrant", "prévue avec un appui ou un bipied : sans bouger, aucun malus ; en se déplaçant, compte comme For min 12 (Livre de base p. 155)."],
  [/^Rechargement$/i, "Rechargement", "recharger prend un tour complet, sans autre action (Livre de base p. 155)."],
  [/^Zone d'effet ?(.*)$/i, "Zone d'effet", (m) => `${m[1] ? m[1] + " : " : ""}touche toutes les cibles dans la zone ; une arme à zone d'effet n'a pas de malus de cibles multiples (Explosifs et attaques de zone, Livre de base p. 123).`],
  [/^Non létal$/i, "Non létal", "si la cible subit sa dernière Blessure, elle est mise KO sans test de Défaite (Livre de base p. 123)."],
  [/^Allonge (\d+) mètres?$/i, "Allonge", (m) => `peut frapper une cible jusqu'à ${m[1]} mètres.`],
  [/^Pistolet$/i, "Pistolet", "utilisable contre un ennemi au corps à corps (les armes longues ne le sont pas) ; il se défend alors avec Armes de mêlée ou Combat à mains nues (Livre de base p. 120)."],
  [/^Carabine$/i, "Carabine", "utilisable contre un ennemi au corps à corps, comme un pistolet (Livre de base p. 120)."],
  [/^Fusil à pompe$/i, "Tir dispersé", "+2 à l'attaque à Portée courte, -2 à Portée longue. Deux canons tirés ensemble : encore +2 à Portée courte (Livre de base p. 124)."],
  [/^Feu$/i, "Feu", "les dommages du feu frappent la zone la moins protégée ; dans les flammes, on subit des dommages chaque round (Livre de base p. 136)."],
  [/^Poudre noire$/i, "Poudre noire", "Défaillance sur 1-2 (l'arme ne tire pas) ; inutilisable si la poudre est humide (Livre de base p. 159)."],
  [/^HEAT$/i, "Munitions HEAT", "contre une cible Très Grande ou d'Armure supérieure à 5, ignore jusqu'à 5 points d'Armure ; sinon PA 2. Zone d'effet moyenne (Livre de base p. 165)."],
  [/^Munitions (\d+)$/i, "Munitions", (m) => `${m[1]} tir(s) avant de recharger (Livre de base p. 125).`],
  [/^Magie (\d+)$/i, "Axiome Magie", (m) => `il faut un Axiome Magie de ${m[1]} pour l'utiliser sans Contradiction.`],
  [/^Plastic$/i, "Explosif", "à poser ; se déclenche avec un détonateur (Profession (démolition) pour le placer au mieux)."],
  [/^Enchanté$/i, "Objet enchanté", "il faut un Axiome Magie 13 pour l'utiliser sans Contradiction (Aysle p. 48)."],
  [/^Arcanique$/i, "Objet arcanique", "Axiome Magie 23. Il a une personnalité et doit être Harmonisé (1 minute) ; on ne s'harmonise qu'à un seul objet arcanique permanent à la fois (Aysle p. 48-49)."],
  [/^Artefact$/i, "Artefact", "objet magique unique et conscient, Axiome Magie 24 ; on ne se lie qu'à un seul artefact, presque indestructible (Aysle p. 48-49)."],
  [/^Sacré$/i, "Objet sacré", "imprégné en permanence d'énergie divine : Axiome Spirituel 18, indestructible sauf par une quête. Un seul objet sacré apporte son bénéfice (Aysle p. 48, Terre Vivante p. 29-30)."],
  [/^Sanctifié$/i, "Objet sanctifié", "Axiome Spirituel 14 pour l'utiliser sans Contradiction. Un seul objet sanctifié permanent à la fois : avec plusieurs, aucun ne fonctionne (Aysle p. 49, Cyberpapauté p. 72)."],
  [/^Habilitation Bêta$/i, "Habilitation Bêta", "l'utilisateur doit avoir l'Habilitation Bêta (Atout) pour s'en servir."],
  [/^Rapide$/i, "Rapide", "attaques Favorisées contre une cible Déstabilisée ou Très déstabilisée (Aysle p. 57)."],
  [/^Mutilation$/i, "Mutilation", "si l'arme inflige des dommages, la cible devient Vulnérable (Aysle p. 57)."],
  [/^Usage limité$/i, "Usage limité", "un seul effet puis il disparaît ; action simple ; dure le reste de la Scène sauf mention ; pas de résultat Supérieur ou Spectaculaire ; ne compte pas dans les limites d'objets magiques (Aysle p. 51-52)."],
  [/^Jakatt$/i, "Jakatt", "réservé à ceux qui ont au moins 1 rang en Foi et suivent la voie du Keta Kalles ; rare pour les autres (Terre Vivante p. 30)."],
  [/^Stalek$/i, "Stalek", "réservé à ceux qui ont au moins 1 rang en Foi et suivent Rec Stalek ; rare pour les autres (Terre Vivante p. 30)."],
  [/^Poison$/i, "Poison", "agit si ingéré ou si l'arme enduite dépasse la Résistance (pas besoin de Blessure). Effet au début de chaque tour pendant une minute, puis test de Force : réussi, il cesse ; raté, une minute de plus. Premiers soins peut aider. Une dose enduit une arme pour une Scène ; sur un échec critique, l'attaquant s'empoisonne (Terre Vivante p. 36)."],
  [/^Implant$/i, "Implant", "s'installe avec l'Atout Cybertechnologie, une seule fois chacun ; en Contradiction il cesse de fonctionner mais reste en place (Livre de base p. 160, Cyberpapauté p. 30)."],
  [/^Étourdissant$/i, "Étourdissant", "la première Blessure infligée est convertie en 3 points de Choc, après l'Encaissement (Pan-Pacifica p. 62)."],
  [/^Sacrée$/i, "Objet sanctifié", "il faut un Axiome Spirituel 14 pour l'utiliser sans Contradiction. Un seul objet sanctifié à la fois : avec plusieurs, aucun ne fonctionne. Harmonisé à une seule personne (et une personne à une seule ankh). Sans prière quotidienne, son énergie dure une semaine ; indéfiniment si le porteur a des rangs en Foi et vénère une divinité appropriée (Empire du Nil p. 50)."],
  [/^Magique$/i, "Objet magique", "il faut un Axiome Magie 13 pour l'utiliser sans Contradiction ; rare : -4 pour se le procurer (Empire du Nil p. 50)."],
  [/^Science étrange$/i, "Science étrange", "gadget moins fiable qu'un pouvoir pulp acheté par Atout, souvent alimenté par un éclat d'éternium, consumé sur une Défaillance 1-2 et remplaçable seulement à la scène suivante. Vente illégale : marché noir, Débrouillardise ND 14 (Empire du Nil p. 50-51)."],
];
function blocRegle(ref) {
  if (!ref?.desc && !ref?.regle) return null;
  const titre = `${ref.livre ?? "Livre de base"}${ref.page ? ", p. " + ref.page : ""}`;
  const STAT = /^(Bonus|Force|Dommages|Portée|Dex max|For min) /i;
  const stats = (ref.notes ?? []).filter(n => /^(Bonus|Force|Dommages|Portée) /i.test(n));
  const notes = (ref.notes ?? []).filter(n => !/^(Bonus|Force|Dommages|Portée) /i.test(n)).map(n => {
    const g = GLOSSAIRE.find(([re]) => re.test(n));
    if (!g) return `<li><b>${n}</b></li>`;
    const m = n.match(g[0]);
    return `<li><b>${g[1]}</b> : ${typeof g[2] === "function" ? g[2](m) : g[2]}</li>`;
  }).join("");
  const corps = ref.desc ? `<p>${ref.desc}</p>` : ref.regle;
  const ligne = stats.length ? `<p><i>${stats.join(" · ")}</i></p>` : "";
  return `<div class="tm-regle" data-v="${VERSION_FICHE}"><hr><p><b>Règles</b> (${titre})</p>${ligne}${corps}${notes ? `<ul>${notes}</ul>` : ""}</div>`;
}

function majDepuisTable(it, ref) {
  const maj = {};
  if (!Number(it.system?.axioms?.tech) && ref.tech) maj["system.axioms.tech"] = ref.tech;
  // Axiome secondaire donné par le livre (ex. Fiole de soins : Spirituel 14)
  // Le livre fait foi : on corrige aussi un mauvais axiome secondaire (ex. Ankh en Magie 14 → Spirituel 14)
  if (ref.sec) {
    const [k, v] = Object.entries(ref.sec)[0];
    const actuel = it.system?.secondaryAxiom;
    if (actuel !== k) {
      if (actuel && actuel !== "none") maj[`system.axioms.${actuel}`] = 0;
      maj[`system.axioms.${k}`] = v;
      maj["system.secondaryAxiom"] = k;
    } else if (!(Number(it.system?.axioms?.[k]) > 0)) maj[`system.axioms.${k}`] = v;
  }
  // Fiche complète dans la description : règle du livre + explication de chaque note
  const bloc = blocRegle(ref);
  if (bloc) {
    const desc = String(it.system?.description ?? "");
    if (!desc.includes(`data-v="${VERSION_FICHE}"`)) {
      const sans = desc.replace(/<div class="tm-regle"[^>]*>[\s\S]*?<\/div>/g, "");
      maj["system.description"] = sans + bloc;
    }
  }
  // Référence : livre et page
  if (!it.getFlag?.(MOD, "source") && (ref.page || ref.livre)) maj[`flags.${MOD}.source`] = { livre: ref.livre ?? "Livre de base", page: ref.page ?? null };
  if ((!it.system?.cosm || it.system.cosm === "none") && ref.cosm && ref.cosm !== "none") maj["system.cosm"] = ref.cosm;
  if (ref.burst?.length && it.system?.traits) {
    const actuels = new Set(it.system.traits);
    const manquants = ref.burst.filter(b => !actuels.has(b));
    if (manquants.length) maj["system.traits"] = [...actuels, ...manquants];
  }
  return Object.keys(maj).length ? maj : null;
}

async function completerObjets(objets, parent = null, pack = null) {
  if (!game.settings.get(MOD, "axiomesAuto")) return 0;
  const table = await chargerTable();
  const majs = [];
  for (const it of objets) {
    if (!TYPES_EQUIPEMENT.includes(it.type)) continue;
    const ref = chercherRef(table, it.name);
    const maj = (ref && majDepuisTable(it, ref)) || {};
    const sec = secondaireDevine(it);
    if (sec) maj["system.secondaryAxiom"] = sec;
    if (Object.keys(maj).length) majs.push({ _id: it.id, ...maj });
  }
  if (!majs.length) return 0;
  // Objet par objet : une erreur sur un objet ne bloque plus les autres
  let n = 0;
  for (const m of majs) {
    try {
      if (parent) await parent.updateEmbeddedDocuments("Item", [m], { [MOD]: true });
      else await Item.updateDocuments([m], { [MOD]: true, ...(pack ? { pack } : {}) });
      n++;
    } catch (e) {
      // Nouvel essai sans les traits (valeur refusée par le système ?)
      const { ["system.traits"]: _t, ...sansTraits } = m;
      try {
        if (Object.keys(sansTraits).length > 1) {
          if (parent) await parent.updateEmbeddedDocuments("Item", [sansTraits], { [MOD]: true });
          else await Item.updateDocuments([sansTraits], { [MOD]: true, ...(pack ? { pack } : {}) });
          n++;
        }
      } catch (e2) {
        const nom = (parent?.items ?? game.items).get(m._id)?.name ?? objets.find(o => o.id === m._id)?.name;
        console.warn(`${MOD} | impossible de compléter « ${nom} »${parent ? " (" + parent.name + ")" : ""}`, e2);
      }
    }
  }
  return n;
}

Hooks.once("ready", async () => {
  if (!estResponsable()) return;
  let n = await completerObjets(game.items.contents);
  for (const a of game.actors) {
    try { n += await completerObjets(a.items.contents, a); }
    catch (e) { console.warn(`${MOD} | objets de ${a.name}`, e); }
  }
  if (n) console.log(`${MOD} | ${n} objet(s) complété(s) (cosm / Tech / rafale) d'après le livre de base`);
});
Hooks.on("createItem", (item, options) => {
  if (options?.[MOD] || !estResponsable()) return;
  const pack = game.packs.get(item.pack ?? item.parent?.pack ?? "");
  if (pack && pack.locked) return; // compendium ouvert en écriture (déverrouillé) : on complète aussi
  completerObjets([item], item.parent ?? null, item.parent ? null : (item.pack ?? null));
});

// ⚠ sur la fiche pour les objets sans axiomes
function avertirSansAxiomes(app, element) {
  const racine = element instanceof HTMLElement ? element : element?.[0];
  const acteur = app.document ?? app.actor;
  if (!racine || !acteur?.items) return;
  racine.querySelectorAll("li[data-item-id]").forEach(li => {
    const it = acteur.items.get(li.dataset.itemId);
    const src = it?.getFlag?.(MOD, "source");
    const nomEl = li.querySelector(".item-name");
    if (src?.livre && nomEl && !nomEl.querySelector(".tm-ref")) {
      const r = document.createElement("i");
      r.className = "fa-solid fa-book tm-ref";
      r.style.cssText = "margin-left:4px;opacity:.45;font-size:.8em;cursor:help";
      r.dataset.tooltip = `${src.livre}${src.page ? ", p. " + src.page : ""}`;
      nomEl.appendChild(r);
    }
    if (!it || !TYPES_EQUIPEMENT.includes(it.type) || axiomeValide(it)) return;
    const aSecondaire = false;
    const nom = li.querySelector(".item-name");
    if (!nom || nom.querySelector(".tm-sans-axiome")) return;
    const s = document.createElement("span");
    s.className = "tm-sans-axiome"; s.textContent = " ⚠";
    s.style.cssText = "color:#e0a030;cursor:help;font-weight:bold";
    if (aSecondaire) s.style.color = "#e04040";
    s.dataset.tooltip = aSecondaire ? "Tech à 0 (seul un axiome secondaire est renseigné) : à vérifier." : "Axiomes non renseignés : cet objet ne provoquera jamais de contradiction. Ouvre sa fiche et indique son indice Tech. Pour un objet magique, divin ou psionique : choisis Magie / Spirituel / Social dans l'axiome secondaire, sur la même ligne que Tech, et mets sa valeur.";
    nom.appendChild(s);
    // Bouton « éditer » en rouge : il manque un problème à régler
    li.querySelectorAll('[data-action*="edit" i], .item-edit, a[data-tooltip*="dit" i], a[title*="dit" i]').forEach(b => {
      b.classList.add("tm-editer-rouge");
      b.style.color = "#e04040";
      b.style.textShadow = "0 0 4px rgba(224,64,64,.8)";
      b.dataset.tooltip = aSecondaire
        ? "Tech à 0 : vérifie que c'est voulu. L'objet n'a qu'un axiome secondaire (Magie / Spirituel / Social) ; s'il a aussi une Tech dans le livre, indique-la."
        : "Aucun axiome : Tech à 0 et pas d'axiome secondaire. Ouvre l'objet et indique Tech, ou, pour un objet magique / divin / psionique, choisis l'axiome secondaire (même ligne que Tech) et sa valeur.";
    });
  });
}
Hooks.on("renderActorSheetV2", avertirSansAxiomes);
Hooks.on("renderActorSheet", avertirSansAxiomes);

// Bulles d'aide sur la fiche d'un objet ou d'un Atout
Hooks.on("renderItemSheetV2", (app, element) => {
  const racine = element instanceof HTMLElement ? element : element?.[0];
  const it = app.document;
  if (!racine || !it) return;
  const aide = (sel, txt) => racine.querySelectorAll(sel).forEach(el => {
    el.dataset.tooltip = txt;
    const lb = el.closest(".form-group")?.querySelector("label") ?? el.closest("label");
    if (lb) { lb.dataset.tooltip = txt; lb.style.cursor = "help"; }
  });
  if (it.type === "perk") {
    aide('[name="system.cosm"]', "Cosm de l'Atout : la plupart des Atouts (ex. Bagarreur) n'en ont pas besoin. Seuls les Atouts marqués ★ dans le livre dépendent des Lois du Monde de leur cosm : ils provoquent une contradiction hors de ce cosm. Pour ceux-là, choisis le cosm ET coche « contradiction générale ».");
    aide('[name="system.generalContradiction"]', "À cocher seulement pour un Atout ★ du livre (il dépend des Lois du Monde de son cosm) : il provoquera une contradiction hors de son cosm.");
  } else if (TYPES_EQUIPEMENT.includes(it.type)) {
    // Référence (livre, page) : modifiable, pré-remplie d'après les tables
    const asside = racine.querySelector(".asside");
    if (asside && !asside.querySelector(".tm-source")) {
      const src = it.getFlag(MOD, "source") ?? {};
      const bloc = document.createElement("div");
      bloc.className = "tm-source";
      bloc.style.cssText = "grid-column:1/-1;display:flex;gap:4px;align-items:center;margin-bottom:4px";
      bloc.innerHTML = `<i class="fa-solid fa-book" data-tooltip="Référence : livre et page où se trouve l'objet"></i>
        <input type="text" class="tm-livre" placeholder="Livre" style="flex:3" value="${foundry.utils.escapeHTML(src.livre ?? "")}">
        <span>p.</span><input type="number" class="tm-page" placeholder="?" style="flex:1;min-width:3em" value="${src.page ?? ""}">`;
      const ok = it.isOwner;
      bloc.querySelectorAll("input").forEach(inp => {
        inp.disabled = !ok;
        inp.removeAttribute("name");
        inp.addEventListener("change", async (ev) => {
          ev.stopPropagation();
          const livre = bloc.querySelector(".tm-livre").value.trim(), page = Number(bloc.querySelector(".tm-page").value) || null;
          await it.setFlag(MOD, "source", { livre, page });
        });
      });
      asside.prepend(bloc);
    }
    // Axiome secondaire remonté juste sous Tech, avant Prix / Valeur
    const sel = racine.querySelector("select.selectSecondaryAxiom");
    const prix = racine.querySelector('[name="system.price.dollars"]');
    const lblPrix = prix?.previousElementSibling;
    if (sel && lblPrix?.tagName === "P" && sel.parentElement === lblPrix.parentElement
        && (sel.compareDocumentPosition(lblPrix) & Node.DOCUMENT_POSITION_FOLLOWING) === 0) {
      const bloc = [];
      if (sel.previousElementSibling?.tagName === "P") bloc.push(sel.previousElementSibling);
      bloc.push(sel);
      const lblVal = sel.nextElementSibling, inVal = lblVal?.nextElementSibling;
      if (lblVal?.tagName === "P" && inVal?.name?.startsWith("system.axioms.")) {
        lblVal.textContent = "Valeur de l'axiome";
        bloc.push(lblVal, inVal);
      }
      for (const el of bloc) lblPrix.before(el);
    }
    // Tech à 0 : champ entouré de rouge
    const tech = racine.querySelector('[name="system.axioms.tech"]');
    if (tech && !axiomeValide(it)) {
      tech.style.outline = "2px solid #e04040";
      tech.dataset.tooltip = "Tech à 0 et aucun axiome secondaire validé : indique la Tech, ou choisis Magie / Spirituel / Social juste en dessous avec une valeur supérieure à 0.";
    }
    aide('select.selectSecondaryAxiom, [name="system.secondaryAxiom"]', "Axiome secondaire : pour un objet qui dépend de la magie, du divin ou des pouvoirs psioniques, choisis Magie, Spirituel ou Social et mets sa valeur. Il s'affiche alors sur la même ligne que Tech dans la fiche du perso, et compte pour les contradictions.");
    aide('[name^="system.axioms"]', "Axiomes de l'objet : c'est l'indice Tech (ou Magie, Spirituel, Social) qui déclenche les contradictions, comparé à celui du personnage et de la zone. À 0, l'objet n'en provoque jamais.");
    aide('[name="system.cosm"]', "Cosm d'origine de l'objet (pour information). Ce sont ses axiomes, surtout Tech, qui comptent pour les contradictions.");
  }
});

/* ---------------- Illustrations par mots-clés (bibliothèque d'icônes de Foundry) ----------------
   Pour les objets et Atouts qui n'ont qu'une icône générique, et qu'aucun objet du même nom
   ne peut illustrer : on cherche dans les milliers d'icônes livrées avec Foundry (dossier « icons »)
   celle dont le nom correspond le mieux (ex. « Bouclier incassable » → shield). */
const GENERIQUE = /icons\/svg\/|mystery-man|item-bag|systems\/torgeternity\/images\/icons\//i;
const MOTS = {
  epee: ["sword"], sabre: ["sword", "saber"], katana: ["katana", "sword"], dague: ["dagger"], couteau: ["knife", "dagger"],
  hache: ["axe"], marteau: ["hammer"], masse: ["mace"], gourdin: ["club"], baton: ["staff"], lance: ["spear"],
  hallebarde: ["halberd", "glaive"], pique: ["spear", "pike"], fouet: ["whip"], arc: ["bow"], arbalete: ["crossbow"],
  fronde: ["sling"], shuriken: ["shuriken", "star"], boomerang: ["boomerang"], bolas: ["bolas"], filet: ["net"],
  pistolet: ["pistol", "gun"], revolver: ["revolver", "pistol"], fusil: ["rifle", "gun"], mitrailleuse: ["gun"],
  thompson: ["gun"], grenade: ["grenade", "bomb"], bombe: ["bomb"], dynamite: ["dynamite", "bomb"], mine: ["mine", "bomb"],
  canon: ["cannon"], thermorayon: ["ray", "beam", "fire"], rayon: ["ray", "beam"], laser: ["laser", "beam"], plasma: ["plasma", "energy"],
  bouclier: ["shield"], armure: ["armor", "breastplate"], cotte: ["chainmail", "mail"], veste: ["vest", "jacket"],
  casque: ["helm", "helmet"], masque: ["mask"], cape: ["cape", "cloak"], manteau: ["coat", "cloak"], robe: ["robe"],
  anneau: ["ring"], amulette: ["amulet"], bracelet: ["bracer", "bracelet"], bottes: ["boot"], gants: ["glove"], gantelet: ["gauntlet"],
  ceinture: ["belt"], potion: ["potion"], fiole: ["vial", "potion"], parchemin: ["scroll"], livre: ["book"], carte: ["map"],
  ankh: ["ankh"], sceptre: ["scepter", "staff"], baguette: ["wand"], orbe: ["orb", "sphere"], cristal: ["crystal"],
  corde: ["rope"], lampe: ["lamp", "lantern"], torche: ["torch"], sac: ["bag", "sack"], kit: ["kit", "tool"], outil: ["tool"],
  camera: ["camera"], radio: ["radio"], telephone: ["phone"], lunettes: ["goggles", "glasses"], jumelles: ["spyglass", "binocular"],
  crochetage: ["lockpick", "key"], poison: ["poison"], venin: ["venom", "poison"], soin: ["heal"], soins: ["heal"],
  oeil: ["eye"], poing: ["fist", "punch"], poings: ["fist", "punch"], griffe: ["claw"], croc: ["fang"], aile: ["wing"],
  feu: ["fire", "flame"], glace: ["ice", "frost"], foudre: ["lightning"], eclair: ["lightning"], ombre: ["shadow"],
  lumiere: ["light"], esquive: ["dodge", "evade"], saut: ["jump"], course: ["sprint", "run"], vitesse: ["speed", "haste"],
  force: ["strength", "muscle"], bagarreur: ["punch", "fist"], visee: ["target", "aim"], tireur: ["target", "aim"],
  revanchard: ["anger", "rage"], vengeance: ["anger", "rage"], chance: ["luck", "clover"], peur: ["fear", "skull"],
  charme: ["charm", "heart"], seduction: ["heart"], intimidation: ["intimidat", "skull"], ruse: ["trick"], provocation: ["taunt"],
  magie: ["magic"], sort: ["spell", "magic"], miracle: ["holy", "pray"], foi: ["holy", "faith"], pretre: ["holy", "pray"],
  psi: ["psychic", "mind"], telepathie: ["mind", "psychic"], esprit: ["spirit", "mind"], cyber: ["cyber", "chip"], implant: ["chip", "cyber"],
  dragon: ["dragon"], demon: ["demon"], mort: ["skull", "death"], sang: ["blood"], invisible: ["invisib"], vol: ["wing", "flight"],
  protection: ["protect", "shield"], incassable: ["shield", "protect"], surhumain: ["super", "strength"], cheval: ["horse"],
  loup: ["wolf"], serpent: ["snake"], aigle: ["eagle"], scarabee: ["scarab", "beetle"], pyramide: ["pyramid"], momie: ["mummy"],
  justicier: ["justice", "mask"], heros: ["hero", "star"], leader: ["banner", "flag"], commandement: ["banner", "flag"],
  medecin: ["medical", "heal"], medecine: ["medical", "heal"], premiers: ["bandage", "heal"], survie: ["survival", "camp"],
  pistage: ["track", "footprint"], discretion: ["stealth", "hood"], observation: ["eye", "spyglass"], informatique: ["computer"],
  explosif: ["bomb", "explos"], brave: ["courage", "lion", "heart"], courage: ["courage", "lion"], macabre: ["skull", "bone", "death"],
  chaine: ["chain"], longueur: ["chain"], nues: ["fist", "punch"], mains: ["fist", "hand"], terreur: ["fear", "skull"], effrayant: ["fear", "skull"],
  rapide: ["speed", "haste"], dur: ["armor", "shield"], tenace: ["strength", "heart"], robuste: ["strength", "armor"], sournois: ["dagger", "shadow"],
  furtif: ["stealth", "shadow"], ombres: ["shadow"], chef: ["banner", "crown"], noble: ["crown"], riche: ["coin", "gold"], argent: ["coin"],
  savant: ["book", "scroll"], erudit: ["book", "scroll"], genie: ["gear", "tool"], inventeur: ["gear", "tool"], mecanicien: ["wrench", "gear"],
  pilote: ["plane", "wheel"], conducteur: ["wheel", "car"], chance: ["luck", "clover", "dice"], destin: ["dice", "star"], realite: ["star", "portal"],
  regeneration: ["heal", "heart"], guerison: ["heal"], berserker: ["rage", "axe"], rage: ["rage"], mort: ["skull", "death"], vampire: ["blood", "fang"],
  bete: ["claw", "beast"], animal: ["paw", "beast"], nature: ["leaf", "tree"], plante: ["leaf", "plant"], eau: ["water"], air: ["wind"], terre: ["earth", "rock"],
  vision: ["eye"], sens: ["eye", "ear"], ouie: ["ear"], odorat: ["nose"], voix: ["mouth", "sound"], chant: ["music", "sound"], musique: ["music"],
  armes: ["sword"], arme: ["sword"], tir: ["target", "bow"], precision: ["target"], mitraille: ["gun"], double: ["sword"], ambidextre: ["sword"], acrobate: ["acrobat", "jump"], athlete: ["sprint", "strength"], resistant: ["armor", "protect"],
};
const DOSSIERS_TYPE = {
  firearm: ["weapons/guns", "weapons"], heavyweapon: ["weapons"], meleeweapon: ["weapons"], missileweapon: ["weapons"],
  armor: ["equipment"], shield: ["equipment/shield"], gear: ["sundries", "tools", "equipment", "consumables"],
  implant: ["equipment", "tools"], perk: ["skills", "magic"], spell: ["magic"], miracle: ["magic/holy", "magic"],
  psionicpower: ["magic/perception", "magic"], customAttack: ["skills/melee", "weapons", "creatures"],
};
let indexIcones = null;
async function indexerIcones() {
  if (indexIcones) return indexIcones;
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? FilePicker;
  const tous = [];
  const parcourir = async (dir, prof = 0) => {
    if (prof > 5) return;
    let r; try { r = await FP.browse("public", dir); } catch (e) { return; }
    tous.push(...r.files.filter(f => IMAGE.test(f)));
    for (const d of r.dirs) await parcourir(d, prof + 1);
  };
  await parcourir("icons");
  indexIcones = tous.map(f => ({ f, mots: f.toLowerCase().replace(/^icons\//, "").split(/[\/\-_.]+/) }));
  console.log(`${MOD} | ${indexIcones.length} icônes de Foundry indexées`);
  return indexIcones;
}
const hacher = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
async function iconePourNom(nom, type) {
  const cles = [...new Set(norm(nom).split(" ").flatMap(m => MOTS[m] ?? MOTS[m.replace(/s$/, "")] ?? []))];
  if (!cles.length) return null;
  const index = await indexerIcones();
  const dossiers = DOSSIERS_TYPE[type] ?? [];
  let meilleurs = [], meilleur = 0;
  for (const e of index) {
    let s = 0;
    for (const k of cles) if (e.mots.some(m => m.startsWith(k))) s += 2;
    if (!s) continue;
    if (dossiers.some(d => e.f.startsWith(`icons/${d}`))) s += 1;
    if (s > meilleur) { meilleur = s; meilleurs = [e.f]; } else if (s === meilleur) meilleurs.push(e.f);
  }
  return meilleurs.length ? meilleurs[hacher(nom) % meilleurs.length] : null;
}
// Une même image portée par beaucoup d'objets différents = image « bouche-trou »
let imagesPartagees = null;
function calculerImagesPartagees() {
  const noms = new Map();
  const voir = (it) => { if (!it.img) return; const k = `${it.type}|${it.img}`; if (!noms.has(k)) noms.set(k, new Set()); noms.get(k).add(norm(it.name)); };
  for (const it of game.items) voir(it);
  for (const a of game.actors) for (const it of a.items) voir(it);
  imagesPartagees = new Set([...noms].filter(([, s]) => s.size >= 4).map(([k]) => k));
}
const estGenerique = (it) => !it.img || GENERIQUE.test(it.img) || imagesPartagees?.has(`${it.type}|${it.img}`);
const DOSSIER_ATOUT = [
  [/combat|martial/i, "icons/skills/melee"], [/social|charisme/i, "icons/skills/social"], [/miracle|spirit|foi|faith/i, "icons/magic/holy"],
  [/magi|spell|sort/i, "icons/magic"], [/psi/i, "icons/magic/perception"], [/cyber|occult|implant/i, "icons/equipment"],
  [/pulp|super/i, "icons/magic/lightning"], [/.*/, "icons/skills"],
];
async function iconeParDefautAtout(it) {
  const cat = String(it.system?.category ?? "");
  const dossier = DOSSIER_ATOUT.find(([re]) => re.test(cat))[1];
  const liste = (await indexerIcones()).filter(e => e.f.startsWith(dossier + "/"));
  return liste.length ? liste[hacher(it.name) % liste.length].f : null;
}
async function illustrerGeneriques(actor, items) {
  if (!game.settings.get(MOD, "iconesMotsCles")) return 0;
  if (!imagesPartagees) calculerImagesPartagees();
  const maj = [];
  for (const it of items) {
    if (!estGenerique(it)) continue;
    let img = await iconePourNom(it.name, it.type);
    if (!img && it.type === "perk") img = await iconeParDefautAtout(it);
    if (img && img !== it.img) maj.push({ _id: it.id, img });
  }
  if (!maj.length) return 0;
  if (actor) await actor.updateEmbeddedDocuments("Item", maj, { [MOD]: true });
  else await Item.updateDocuments(maj, { [MOD]: true });
  return maj.length;
}
Hooks.once("init", () => {
  game.settings.register(MOD, "iconesMotsCles", {
    name: "Remplacer les icônes génériques par une icône de Foundry adaptée",
    hint: "Objets et Atouts à l'icône générique : choisit, d'après leur nom, une icône de la bibliothèque livrée avec Foundry (épée, bouclier, pistolet, potion…). Ne touche jamais une illustration déjà choisie.",
    scope: "world", config: true, type: Boolean, default: true
  });
});
Hooks.once("ready", async () => {
  if (!estResponsable() || !game.settings.get(MOD, "iconesMotsCles")) return;
  // Laisse d'abord passer la recherche par nom dans les compendiums, puis complète
  setTimeout(async () => {
    let n = await illustrerGeneriques(null, game.items.contents);
    for (const a of game.actors) { try { n += await illustrerGeneriques(a, a.items.contents); } catch (e) {} }
    if (n) console.log(`${MOD} | ${n} icône(s) générique(s) remplacée(s)`);
  }, 4000);
});
Hooks.on("createItem", (item, options) => {
  if (options?.[MOD] || item.pack || item.parent?.pack || !estResponsable()) return;
  setTimeout(() => { const it = item.parent ? item.parent.items.get(item.id) : game.items.get(item.id); if (it) illustrerGeneriques(item.parent ?? null, [it]); }, 1500);
});

/* ---------------- Attaques faites avec un objet : même image que l'objet ----------------
   « Frappe du bouclier », « Bouclier d'éternium » (lancé)… prennent l'image du bouclier du personnage.
   Une seule fois par arme : si tu changes ensuite l'image à la main, elle est respectée. */
const LIENS = [
  { re: /bouclier/i, types: ["shield"] },
  { re: /armure|carapace/i, types: ["armor"] },
];
async function imagesLiees(actor) {
  if (!actor?.items || !game.settings.get(MOD, "iconesMotsCles")) return;
  const maj = [];
  for (const it of actor.items) {
    if (!["meleeweapon", "missileweapon", "customAttack", "heavyweapon"].includes(it.type) || it.getFlag(MOD, "imgLiee")) continue;
    const lien = LIENS.find(l => l.re.test(it.name));
    if (!lien) continue;
    const source = actor.items.find(o => lien.types.includes(o.type) && o.img && !GENERIQUE.test(o.img));
    if (source && source.img !== it.img) maj.push({ _id: it.id, img: source.img, [`flags.${MOD}.imgLiee`]: true });
  }
  if (maj.length) await actor.updateEmbeddedDocuments("Item", maj, { [MOD]: true });
}
Hooks.once("ready", () => {
  if (!estResponsable()) return;
  setTimeout(async () => { for (const a of game.actors) { try { await imagesLiees(a); } catch (e) {} } }, 6000);
});
Hooks.on("createItem", (item, options) => {
  if (options?.[MOD] || !item.parent || item.parent.pack || !estResponsable()) return;
  setTimeout(() => imagesLiees(item.parent), 2500);
});
Hooks.on("createActor", (acteur) => {
  if (acteur.pack || !estResponsable()) return;
  setTimeout(() => imagesLiees(acteur), 3000);
});

/* ---------------- Attaques à mains nues : toujours un poing ----------------
   « Mains nues » porte la même image partout sous le même nom : on lui donne une icône de poing,
   une seule fois (un changement fait à la main ensuite est respecté). */
const FORCER = [/^(attaque (a|à) )?mains nues$|^combat (a|à) mains nues$|^poings?$|^coup de poing$/i];
async function forcerIcones(actor) {
  if (!actor?.items || !game.settings.get(MOD, "iconesMotsCles")) return;
  const maj = [];
  for (const it of actor.items) {
    if (it.getFlag(MOD, "imgForcee") || !FORCER.some(re => re.test(it.name.trim()))) continue;
    const img = await iconePourNom("poings", "customAttack");
    if (img && img !== it.img) maj.push({ _id: it.id, img, [`flags.${MOD}.imgForcee`]: true });
  }
  if (maj.length) await actor.updateEmbeddedDocuments("Item", maj, { [MOD]: true });
}
Hooks.once("ready", () => {
  if (!estResponsable()) return;
  setTimeout(async () => { for (const a of game.actors) { try { await forcerIcones(a); } catch (e) {} } }, 7000);
});
Hooks.on("createActor", (a) => { if (!a.pack && estResponsable()) setTimeout(() => forcerIcones(a), 3500); });
Hooks.on("createItem", (it, o) => { if (!o?.[MOD] && it.parent && !it.parent.pack && estResponsable()) setTimeout(() => forcerIcones(it.parent), 3000); });

/* ---------------- Verso des archétypes de l'Empire du Nil ----------------
   Les archétypes du Nil n'ont pas le verso (présentation, tactiques, objectif…) dans leurs Notes.
   On l'ajoute une seule fois (marqueur tm-verso), dans le monde et dans les compendiums d'acteurs. */
let VERSO = null;
async function chargerVerso() {
  if (!VERSO) { try { VERSO = await chargerDonnee([`torg-donnees/menaces/verso_nil.json`, `modules/${MOD}/donnees/verso_nil.json`]); } catch (e) { VERSO = {}; } }
  return VERSO;
}
const sansArticle = (n) => norm(String(n).replace(/^\s*(l['’]\s*|le\s+|la\s+|les\s+|un\s+|une\s+|the\s+)/i, ""));
function versoPour(nom) {
  const n = sansArticle(nom);
  for (const [cle, v] of Object.entries(VERSO ?? {})) {
    const k = norm(cle);
    if (n === k || n.startsWith(k + " ") || n.endsWith(" " + k)) return v;
  }
  return null;
}
function htmlVerso(v) {
  const p = (t) => `<p>${t}</p>`;
  const prose = (t) => Array.isArray(t) ? t.join(" ") : t;
  let h = `<div class="tm-verso" data-v="2"><h2>Écran du MJ de l'Empire du Nil — niveau ${v.niveau ?? "Alpha"}</h2>`;
  h += `<h3>Présentation</h3>${p(v.presentation)}`;
  h += `<h3>Tactiques</h3>${p(prose(v.tactiques))}`;
  if (v.instant) h += `<h3>Instant fatidique</h3>${p(v.instant)}`;
  h += `<h3>Citation</h3>${p(v.citation)}`;
  h += `<h3>Description</h3>${p(v.description)}`;
  h += `<h3>Objectif</h3>${p(v.objectif)}`;
  h += `<h3>Noms</h3>${p(v.noms)}`;
  if (v.progression?.length) h += `<h3>Piste de progression (optionnelle)</h3><ul>${v.progression.map(x => `<li>${x}</li>`).join("")}</ul>`;
  return h + `</div>`;
}
async function ajouterVerso(acteur) {
  if (!acteur || acteur.type !== "stormknight") return false;
  let actuel = acteur.system?.details?.background ?? "";
  if (actuel.includes('tm-verso" data-v="2"')) return false;
  // Verso déjà présent, mis à la main (comme pour les autres cosms) : on n'y touche pas
  if (!actuel.includes("tm-verso") && /[ÉE]cran du MJ/i.test(actuel)) return false;
  // Un verso d'une version précédente est remplacé
  actuel = actuel.replace(/<div class="tm-verso"[\s\S]*<\/div>\s*$/, "").trimEnd();
  await chargerVerso();
  const v = versoPour(acteur.name);
  if (!v) return false;
  await acteur.update({ "system.details.background": (actuel ? actuel + "\n" : "") + htmlVerso(v) }, { [MOD]: true });
  return true;
}
async function versoCompendiums() {
  await chargerVerso();
  for (const pack of game.packs.filter(p => p.documentName === "Actor")) {
    const cibles = pack.index.filter(e => versoPour(e.name));
    if (!cibles.length) continue;
    let ouvert = false;
    try {
      ouvert = await ouvrirPack(pack);
      let n = 0;
      for (const e of cibles) { try { if (await ajouterVerso(await pack.getDocument(e._id))) n++; } catch (err) {} }
      if (n) console.log(`${MOD} | verso ajouté à ${n} archétype(s) de ${pack.title}`);
    } catch (err) { console.warn(`${MOD} | compendium ${pack.title} non modifiable`, err); }
    finally { if (ouvert) await fermerPack(pack); }
  }
}
Hooks.once("init", () => {
  game.settings.register(MOD, "versoNil", {
    name: "Verso des archétypes de l'Empire du Nil",
    hint: "Ajoute automatiquement présentation, tactiques, objectif et noms suggérés dans les Notes des archétypes du Nil (monde et compendiums).",
    scope: "world", config: true, type: Boolean, default: true
  });
});
Hooks.once("ready", () => {
  if (!estResponsable() || !game.settings.get(MOD, "versoNil")) return;
  setTimeout(async () => {
    await chargerVerso();
    for (const a of game.actors) { try { await ajouterVerso(a); } catch (e) {} }
    await versoCompendiums();
  }, 8000);
});
Hooks.on("createActor", (a) => {
  if (a.pack || !estResponsable() || !game.settings.get(MOD, "versoNil")) return;
  setTimeout(() => ajouterVerso(a), 4000);
});


/* ---------------- Tes propres compendiums (archétypes, objets) ----------------
   Les acteurs et objets rangés dans les compendiums du monde reçoivent aussi Tech, cosm,
   livre/page et description. Le compendium est déverrouillé le temps de l'écriture. */
async function completerCompendiums() {
  const packs = game.packs.filter(p => p.metadata?.packageType === "world" && ["Actor", "Item"].includes(p.documentName));
  for (const pack of packs) {
    let ouvert = false;
    let n = 0;
    try {
      const docs = await pack.getDocuments();
      ouvert = await ouvrirPack(pack);
      if (pack.documentName === "Item") n += await completerObjets(docs, null, pack.collection);
      else for (const a of docs) { try { n += await completerObjets(a.items.contents, a); } catch (e) {} }
      if (n) console.log(`${MOD} | ${n} objet(s) complété(s) dans le compendium ${pack.title}`);
    } catch (e) { console.warn(`${MOD} | compendium ${pack.title} non complété`, e); }
    finally { if (ouvert) await fermerPack(pack); }
  }
}
Hooks.once("ready", () => {
  if (!estResponsable()) return;
  setTimeout(() => completerCompendiums(), 12000);
});


/* ---------------- Véhicules et montures ----------------
   Données privées : torg-donnees/vehicules/vehicules.json (véhicules du livre de base, tailles de jeton, montures).
   Images : déposer « <nom-du-vehicule>.webp » (et « <nom>-vol.webp » pour une version en vol) dans torg-donnees/vehicules.
   À chaque démarrage (MJ) : ajoute les véhicules manquants au compendium des véhicules, range les bêtes dans
   « <cosm> – Montures », pose image + taille de jeton sur les fiches encore à l'image par défaut. Rien n'est écrasé à la main. */
const VEH_DEFAUT = /systems\/torgeternity\/images\/characters\/vehicle|mystery-man|icons\/svg/i;
const slugVeh = (n) => String(n ?? "").replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/æ/g, "ae").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const LIB_CAT = { air: "Véhicules aériens", land: "Véhicules terrestres", water: "Véhicules aquatiques" };

async function imagesVehicules() {
  const map = new Map();
  try {
    const FP = foundry.applications.apps.FilePicker.implementation;
    const r = await FP.browse("data", "torg-donnees/vehicules");
    for (const f of r.files ?? []) if (IMAGE.test(f)) map.set(slugVeh(nomFichier(f)), f);
  } catch (e) {}
  // Variantes : torg-donnees/vehicules/variantes/<slug>/ (plusieurs images pour un même véhicule)
  map.variantes = new Map();
  try {
    const FP = foundry.applications.apps.FilePicker.implementation;
    const r = await FP.browse("data", "torg-donnees/vehicules/variantes");
    for (const d of r.dirs ?? []) {
      const rr = await FP.browse("data", d).catch(() => null);
      const n = (rr?.files ?? []).filter(f => IMAGE.test(f)).length;
      if (n > 1) map.variantes.set(slugVeh(nomFichier(d)), d.replace(/\/$/, ""));
    }
  } catch (e) {}
  return map;
}
function majImageVehicule(a, data, imgs) {
  const slug = slugVeh(a.name), src = imgs.get(slug), vol = imgs.get(`${slug}-vol`);
  const taille = data.tailles?.[a.name];
  const auto = a.getFlag(MOD, "imgAuto");
  const maj = {};
  if (src && (VEH_DEFAUT.test(a.img ?? "") || auto === a.img) && a.img !== src) {
    Object.assign(maj, { img: src, "prototypeToken.texture.src": src, [`flags.${MOD}.imgAuto`]: src });
  }
  if (vol && a.getFlag(MOD, "imgVol") !== vol) maj[`flags.${MOD}.imgVol`] = vol;
  // Variantes : chaque jeton posé tire une image au hasard (fonction « image aléatoire » de Foundry)
  const dv = imgs.variantes?.get(slug);
  if (dv) {
    const wild = `${dv}/*`, ps = maj["prototypeToken.texture.src"] ?? a.prototypeToken?.texture?.src ?? "";
    const gere = ps === src || ps === auto || VEH_DEFAUT.test(ps) || ps === a.getFlag(MOD, "variantesAuto");
    if (gere && (ps !== wild || !a.prototypeToken?.randomImg))
      Object.assign(maj, { "prototypeToken.texture.src": wild, "prototypeToken.randomImg": true, [`flags.${MOD}.variantesAuto`]: wild });
  }
  const pw = a.prototypeToken?.width, ph = a.prototypeToken?.height;
  const tAuto = a.getFlag(MOD, "tailleAuto"), ancienne = data.anciennes?.[a.name];
  const encoreAuto = (pw === 1 && ph === 1 && !a.getFlag(MOD, "tailleFaite"))
    || (tAuto && tAuto[0] === pw && tAuto[1] === ph)
    || (!tAuto && a.getFlag(MOD, "tailleFaite") && ancienne && ancienne[0] === pw && ancienne[1] === ph);
  if (taille && encoreAuto && (pw !== taille[0] || ph !== taille[1] || !tAuto)) {
    Object.assign(maj, { "prototypeToken.width": taille[0], "prototypeToken.height": taille[1], "prototypeToken.lockRotation": false,
      "prototypeToken.texture.fit": "contain", [`flags.${MOD}.tailleFaite`]: true, [`flags.${MOD}.tailleAuto`]: taille });
  }
  // Rideable : nombre de places = « Passagers » de la fiche Torg ; monter en entrant sur le véhicule
  if (game.modules.get("Rideable")?.active) {
    const pax = Math.max(1, Number(a.system?.passengers) || 1);
    const rf = a.prototypeToken?.flags?.Rideable ?? {};
    if (rf.MaxRiderFlag !== pax) maj["prototypeToken.flags.Rideable.MaxRiderFlag"] = pax;
    // monter en entrant : oui pour les véhicules, non pour les montures (sinon une bête qui en croise une autre « monte » dessus)
    const monture = (data.montures ?? []).includes(a.name);
    if (rf.MountonEnterFlag !== !monture) maj["prototypeToken.flags.Rideable.MountonEnterFlag"] = !monture;
  }
  return Object.keys(maj).length ? maj : null;
}
async function gererVehicules() {
  let data;
  try { data = await chargerDonnee(["torg-donnees/vehicules/vehicules.json"]); } catch (e) { return; }
  const imgs = await imagesVehicules();
  const pack = game.packs.find(p => p.documentName === "Actor" && p.metadata?.name === "torg-vehicules-fr")
    ?? game.packs.find(p => p.documentName === "Actor" && p.metadata?.packageType === "world" && /v[ée]hicule/i.test(p.title));
  // Acteurs du monde
  for (const a of game.actors.filter(x => x.type === "vehicle")) {
    const maj = majImageVehicule(a, data, imgs);
    if (maj) try { await a.update(maj); } catch (e) {}
  }
  try { await armerVehicules(game.actors.filter(x => x.type === "vehicle"), data); } catch (e) { console.warn(`${MOD} | armes de bord`, e); }
  try { await noterReglesVehicules(game.actors.filter(x => x.type === "vehicle"), data.reglesVehicule); } catch (e) {}
  for (const sc of game.scenes) {
    const majs = [];
    for (const td of sc.tokens) {
      const a = td.actor; if (a?.type !== "vehicle") continue;
      const t = data.tailles?.[a.name], anc = data.anciennes?.[a.name]; if (!t || !anc) continue;
      if (td.width === anc[0] && td.height === anc[1] && (td.width !== t[0] || td.height !== t[1])) majs.push({ _id: td.id, width: t[0], height: t[1] });
      else if (td.width === anc[1] && td.height === anc[0] && anc[0] !== anc[1]) majs.push({ _id: td.id, width: t[1], height: t[0] });   // déjà tourné d'un quart
    }
    if (game.modules.get("Rideable")?.active) for (const td of sc.tokens) {
      const a = td.actor; if (a?.type !== "vehicle") continue;
      const pax = Math.max(1, Number(a.system?.passengers) || 1), rf = td.flags?.Rideable ?? {};
      const voulu = !(data.montures ?? []).includes(a.name);
      if (rf.MaxRiderFlag === undefined || rf.MountonEnterFlag !== voulu) {
        const m = majs.find(x => x._id === td.id) ?? (majs.push({ _id: td.id }), majs[majs.length - 1]);
        if (rf.MaxRiderFlag === undefined) m["flags.Rideable.MaxRiderFlag"] = pax;
        if (rf.MountonEnterFlag !== voulu) m["flags.Rideable.MountonEnterFlag"] = voulu;
      }
    }
    if (majs.length) try { await sc.updateEmbeddedDocuments("Token", majs); } catch (e) {}
  }
  if (!pack) return;
  let ouvert = false;
  let crees = 0, ranges = 0, images = 0;
  try {
    ouvert = await ouvrirPack(pack);
    const dossiers = new Map(pack.folders.map(f => [f.name, f]));
    const dossier = async (nom) => {
      if (dossiers.has(nom)) return dossiers.get(nom);
      const f = await Folder.create({ name: nom, type: "Actor", sorting: "a" }, { pack: pack.collection });
      dossiers.set(nom, f); return f;
    };
    let docs = await pack.getDocuments();
    const noms = new Set(docs.map(d => d.name));
    // 1) véhicules manquants
    const aCreer = [];
    for (const t of data.nouveaux ?? []) {
      if (noms.has(t.nom)) continue;
      const f = await dossier(`${t.cosm} – ${LIB_CAT[t.cat] ?? "Véhicules"}`);
      aCreer.push({
        name: t.nom, type: "vehicle", folder: f.id,
        system: { type: t.cat, axioms: { magic: 0, social: 0, spirit: 0, tech: t.tech }, topSpeed: { kph: t.kph }, passengers: t.passagers,
          maneuver: t.ma, wounds: { value: 0, max: t.bles }, toughness: t.res, armor: t.armure, price: { dollars: String(t.prix) },
          details: { sizeBonus: t.taille }, description: `<p><strong>${t.cosm}</strong> — Tech ${t.tech}.</p><p><em>Source : ${t.source}.</em></p>` },
        flags: { [MOD]: { vehicule: true } }
      });
    }
    if (aCreer.length) { await Actor.createDocuments(aCreer, { pack: pack.collection }); crees = aCreer.length; docs = await pack.getDocuments(); }
    // 1 bis) véhicules « dérivés » (ex. motos néo-Tokyo) : copie d'un véhicule du livre, même caractéristiques, autre nom et autre image
    const copies = [];
    for (const [nom, base] of Object.entries(data.copies ?? {})) {
      if (docs.some(d => d.name === nom)) continue;
      const b = docs.find(d => d.name === base && d.type === "vehicle"); if (!b) continue;
      const o = b.toObject(); delete o._id; delete o._stats; o.name = nom; o.prototypeToken.name = nom;
      foundry.utils.setProperty(o, `flags.${MOD}.copieDe`, base);
      o.system.description = `<p><em>Variante de ${base} (mêmes caractéristiques).</em></p>` + (o.system.description ?? "");
      copies.push(o);
    }
    if (copies.length) { await Actor.createDocuments(copies, { pack: pack.collection }); crees += copies.length; docs = await pack.getDocuments(); }
    // 2) bêtes -> « <cosm> – Montures »
    const montures = new Set(data.montures ?? []);
    for (const d of docs) {
      if (!montures.has(d.name)) continue;
      const actuel = d.folder?.name ?? "";
      if (/Montures/.test(actuel)) continue;
      const cosm = actuel.split(" – ")[0] || "Divers";
      const f = await dossier(`${cosm} – Montures`);
      try { await d.update({ folder: f.id }); ranges++; } catch (e) {}
    }
    // 3) images et tailles de jeton
    for (const d of docs) {
      const maj = majImageVehicule(d, data, imgs);
      if (maj) try { await d.update(maj); images++; } catch (e) {}
    }
    // 3 bis) créatures-montures : image en vol quand elle arrive après coup
    for (const d of [...docs, ...game.actors]) {
      const mt = d.type === "threat" && d.getFlag(MOD, "monture"); if (!mt) continue;
      const vol = imgs.get(`${slugVeh(mt.vehicule ?? d.name)}-vol`);
      if (vol && d.getFlag(MOD, "imgVol") !== vol) try { await d.setFlag(MOD, "imgVol", vol); images++; } catch (e) {}
    }
    // 4) armes de bord (d'après les descriptions des livres)
    const armes = await armerVehicules(docs, data);
    await noterReglesVehicules(docs, data.reglesVehicule);
    // 5) montures qui sont aussi des créatures : fiche de menace avec places ; l'ancienne fiche véhicule est mise de côté
    const betes = (await creerMonturesCreatures(pack, docs, data, dossier)) + (await creerCreaturesSeules(pack, docs, data, dossier, imgs));
    if (armes) ui.notifications.info(`Véhicules : armes de bord ajoutées à ${armes} fiche(s).`);
    if (betes) ui.notifications.info(`Montures : ${betes} créature(s) chevauchable(s) ajoutée(s) au compendium des véhicules.`);
    if (crees || ranges || images) console.log(`${MOD} | véhicules : ${crees} ajouté(s), ${ranges} monture(s) rangée(s), ${images} fiche(s) mise(s) à jour`);
    if (crees) ui.notifications.info(`Compendium des véhicules : ${crees} véhicule(s) du livre de base ajouté(s).`);
  } catch (e) { console.warn(`${MOD} | véhicules`, e); }
  finally { if (ouvert) await fermerPack(pack); }
}
Hooks.once("init", () => {
  game.settings.register(MOD, "vehiculesAuto", {
    name: "Véhicules et montures automatiques",
    hint: "Au démarrage : véhicules du livre de base ajoutés au compendium, montures rangées, images, tailles de jeton et places (Rideable) posées automatiquement.",
    scope: "world", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "munitionsRechange", {
    name: "Munitions de rechange dans le compendium d'équipement",
    hint: "Ajoute un dossier « Munitions » (roquettes, chargeurs, obus, flèches) s'il manque.",
    scope: "world", config: true, type: Boolean, default: true
  });
});
Hooks.once("ready", () => {
  if (!estResponsable() || !game.settings.get(MOD, "vehiculesAuto")) return;
  setTimeout(() => gererVehicules(), 15000);
});
globalThis.TorgVehicules = { mettreAJour: gererVehicules };

/* Bouton du HUD : « Envol / Au sol » pour les montures et véhicules qui ont une image « -vol » (drake…) */
Hooks.on("renderTokenHUD", (hud, html) => {
  const td = hud.object?.document; const a = td?.actor;
  const vol = a?.getFlag(MOD, "imgVol") ?? game.actors.get(a?.id)?.getFlag(MOD, "imgVol");
  if (!vol || !td.isOwner) return;
  const el = html instanceof HTMLElement ? html : html?.[0];
  const col = el?.querySelector(".col.left");
  if (!col || col.querySelector('[data-action="tm-vol"]')) return;
  const enVol = td.getFlag(MOD, "enVol") ?? (td.texture.src === vol);
  const b = document.createElement("button");
  b.type = "button"; b.className = "control-icon"; b.dataset.action = "tm-vol";
  b.dataset.tooltip = enVol ? "Atterrir (image au sol)" : "Prendre son envol (image en vol)";
  b.innerHTML = `<i class="fa-solid ${enVol ? "fa-arrow-down" : "fa-dove"}"></i>`;
  b.addEventListener("click", async (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const sol = a.prototypeToken?.texture?.src ?? a.img;
    // en vol : on lui donne de l'altitude (ombre au sol, ne marche plus sur personne) ; au sol : altitude 0
    const haut = Math.max(td.elevation ?? 0, (td.parent?.grid?.distance || 1) * 3);
    const cible = enVol ? sol : vol;
    // en vol, l'image est ajustée à la longueur du corps : la bête garde sa taille et ses ailes dépassent du jeton
    const or = td.flags?.["torg-etats"]?.orient;
    const axe = or && (or.angle ?? 0) % 180 ? "width" : "height";
    const maj = { elevation: enVol ? 0 : haut, "texture.fit": enVol ? "contain" : axe, [`flags.${MOD}.enVol`]: !enVol };
    if (or && globalThis.TorgOrienter) {
      // jeton déjà tourné : on change l'image de base puis on refait l'image tournée dans le même sens
      maj["flags.torg-etats.orient.src"] = cible;
      await td.update(maj);
      try { await globalThis.TorgOrienter(td, or.angle ?? 0); } catch (e) { await td.update({ "texture.src": cible }); }
    } else {
      maj["texture.src"] = cible;
      await td.update(maj);
    }
    hud.close?.();
  });
  col.appendChild(b);
});

/* Munitions de rechange génériques dans le compendium d'équipement (le système n'en fournit pas).
   Un objet « munitions » dans l'inventaire permet de recharger : chaque rechargement en consomme 1. */
const MUNITIONS = [
  { name: "Roquettes de rechange", img: "icons/weapons/ammunition/bullets-cartridge-shell-gray.webp", q: 3, d: "Roquettes pour lance-roquettes / bazooka (une par rechargement)." },
  { name: "Chargeurs de rechange", img: "icons/weapons/ammunition/bullets-cartridge-shell-gray.webp", q: 3, d: "Chargeurs pour armes à feu (un par rechargement)." },
  { name: "Obus de rechange", img: "icons/weapons/ammunition/bullets-cartridge-shell-gray.webp", q: 3, d: "Obus pour armes lourdes et canons (un par rechargement)." },
  { name: "Carquois de flèches / carreaux", img: "icons/weapons/ammunition/arrows-bodkin-yellow-red.webp", q: 3, d: "Pour arcs et arbalètes (un par rechargement)." }
];
async function ajouterMunitions() {
  const pack = game.packs.find(p => p.documentName === "Item" && p.metadata?.name === "torg-equipement-fr");
  if (!pack) return;
  const index = await pack.getIndex();
  const manque = MUNITIONS.filter(m => !index.some(e => e.name === m.name));
  if (!manque.length) return;
  let ouvert = false;
  try {
    ouvert = await ouvrirPack(pack);
    let f = pack.folders.find(x => x.name === "Munitions");
    if (!f) f = await Folder.create({ name: "Munitions", type: "Item", sorting: "a" }, { pack: pack.collection });
    await Item.createDocuments(manque.map(m => ({ name: m.name, type: "ammunition", img: m.img, folder: f.id,
      system: { quantity: m.q, description: `<p>${m.d}</p>` } })), { pack: pack.collection });
    console.log(`${MOD} | ${manque.length} munition(s) de rechange ajoutée(s) au compendium d'équipement`);
  } catch (e) { console.warn(`${MOD} | munitions`, e); }
  finally { if (ouvert) await fermerPack(pack); }
}
Hooks.once("ready", () => { if (estResponsable() && game.settings.get(MOD, "munitionsRechange")) setTimeout(() => ajouterMunitions(), 16000); });

/* ===== Armes de bord des véhicules =====
   Liste (véhicule → armes) dans torg-donnees/vehicules/vehicules.json, armes prises dans le compendium d'équipement.
   Une seule fois par fiche (étiquette armesBord) : si tu retires une arme, elle ne revient pas. */
const BATTERIE = (n) => n >= 16 ? 7 : n >= 11 ? 6 : n >= 7 ? 5 : n >= 5 ? 4 : n - 1;
let _armesCache = null;
async function armesDuCompendium() {
  if (_armesCache) return _armesCache;
  const pack = game.packs.find(p => p.documentName === "Item" && p.metadata?.name === "torg-equipement-fr");
  const m = new Map();
  if (pack) for (const it of await pack.getDocuments())
    if (["heavyweapon", "firearm", "missileweapon"].includes(it.type) && !m.has(it.name)) m.set(it.name, it);
  return (_armesCache = m);
}
async function armerVehicules(acteurs, data) {
  const table = data.armes ?? {}; if (!Object.keys(table).length) return 0;
  const cat = await armesDuCompendium(); if (!cat.size) return 0;
  let n = 0;
  for (const a of acteurs) {
    const liste = table[a.name];
    if (!liste || a.type !== "vehicle" || a.getFlag(MOD, "armesBord")) continue;
    const items = [];
    for (const x of liste) {
      const src = cat.get(x.arme); if (!src) continue;
      const o = src.toObject(); delete o._id; delete o.folder;
      if (x.nb > 1) o.name = `${o.name} ×${x.nb}`;
      if (x.suffixe) o.name += ` (${x.suffixe})`;
      if (x.degats) o.system.damage = x.degats;
      if (x.mun != null && o.system.ammo) o.system.ammo = { max: x.mun, value: x.mun };
      const notes = [];
      if (x.nb > 1) notes.push(`${x.nb} armes en batterie : +${BATTERIE(x.nb)} à l'attaque (Actions combinées, Règles p.174).`);
      if (x.mun != null) notes.push(`Munitions à bord : ${x.mun}.`);
      if (x.note) notes.push(x.note.charAt(0).toUpperCase() + x.note.slice(1) + ".");
      if (notes.length) o.system.notes = [o.system.notes, ...notes].filter(Boolean).join(" ");
      foundry.utils.setProperty(o, `flags.${MOD}.armeBord`, true);
      items.push(o);
    }
    try {
      if (items.length) await a.createEmbeddedDocuments("Item", items);
      await a.setFlag(MOD, "armesBord", true);
      if (items.length) n++;
    } catch (e) { console.warn(`${MOD} | armes de ${a.name}`, e); }
  }
  return n;
}

/* ===== Montures qui sont aussi des créatures =====
   Pour Lakten, Drake, Tricératops, etc. : on crée dans le compendium des véhicules une fiche de menace (la créature,
   avec ses attaques et ses défenses) qui porte l'image, la taille et les places de la monture.
   L'ancienne fiche véhicule est rangée dans « Montures – ancienne fiche véhicule » (rien n'est supprimé). */
function noteMonture(v) {
  const s = v.system ?? {};
  return `<p><b>Monture</b> — vitesse max. ${s.topSpeed?.kph ?? "?"} km/h (valeur ${s.topSpeed?.value ?? "?"}), places : ${s.passengers ?? 1}, Maniabilité : ${s.maneuver ?? "—"}.</p>`
    + `<p>Première monte : test d'Équitation contre l'Esprit de la bête ; nouveau test à chaque manœuvre difficile. `
    + `La monture se déplace pendant le tour du cavalier ; au galop, le cavalier subit −2 (course) et ses attaques de mêlée font +2 (Règles p.77-78).</p>`;
}
async function creerMonturesCreatures(pack, docs, data, dossier) {
  const liens = data.creatures ?? {}, livre = data.creaturesLivre ?? {};
  const noms = [...new Set([...Object.keys(liens), ...Object.keys(livre)])];
  if (!noms.length) return 0;
  const menaces = game.packs.find(p => p.documentName === "Actor" && p.metadata?.name === "torg-menaces-fr");
  const idxM = menaces ? await menaces.getIndex() : null;
  let n = 0;
  for (const nom of noms) {
    if (docs.some(d => d.type === "threat" && d.getFlag(MOD, "monture")?.vehicule === nom)) continue;
    const veh = docs.find(d => d.type === "vehicle" && d.name === nom); if (!veh) continue;
    let base = null;
    if (livre[nom]) base = foundry.utils.deepClone(livre[nom]);
    else if (idxM) { const e = idxM.find(x => x.name === liens[nom]); if (e) base = (await menaces.getDocument(e._id))?.toObject(); }
    if (!base) continue;
    delete base._id; delete base._stats; delete base.folder; delete base.ownership;
    for (const it of base.items ?? []) { delete it._id; delete it._stats; }
    const pt = veh.prototypeToken;
    const ancien = veh.folder?.name ?? "";
    const cosm = /Montures/.test(ancien) ? ancien.split(" – ")[0] : "Divers";
    const f = await dossier(`${cosm} – Montures`);
    base.name = nom; base.folder = f.id;
    if (!base.img || /mystery-man/.test(base.img)) base.img = veh.img;
    base.prototypeToken = foundry.utils.mergeObject(base.prototypeToken ?? {}, {
      name: nom, width: pt.width, height: pt.height, lockRotation: false,
      texture: { src: pt.texture.src, fit: "contain" },
      flags: { Rideable: { MaxRiderFlag: Math.max(1, Number(veh.system.passengers) || 1), MountonEnterFlag: false } }
    }, { inplace: false });
    base.system ??= {}; base.system.details ??= {};
    base.system.details.description = noteMonture(veh) + (base.system.details.description ?? "");
    if (veh.getFlag(MOD, "imgVol")) foundry.utils.setProperty(base, `flags.${MOD}.imgVol`, veh.getFlag(MOD, "imgVol"));
    foundry.utils.setProperty(base, `flags.${MOD}.monture`, {
      vehicule: nom, kph: veh.system.topSpeed?.kph, passagers: veh.system.passengers, ma: veh.system.maneuver });
    try {
      await Actor.create(base, { pack: pack.collection });
      const fa = await dossier("Montures – ancienne fiche véhicule");
      await veh.update({ folder: fa.id });
      n++;
    } catch (e) { console.warn(`${MOD} | monture ${nom}`, e); }
  }
  return n;
}

/* ===== Aide-mémoire des règles de conduite (texte dans torg-donnees/vehicules/vehicules.json), ajouté une fois à chaque véhicule ===== */
async function noterReglesVehicules(acteurs, html) {
  if (!html) return 0;
  let n = 0;
  for (const a of acteurs) {
    if (a.type !== "vehicle" || a.getFlag(MOD, "reglesVeh")) continue;
    try {
      const d = a.system.description ?? "";
      await a.update({ "system.description": d.includes("tm-regles-vehicule") ? d : d + html, [`flags.${MOD}.reglesVeh`]: true });
      n++;
    } catch (e) {}
  }
  return n;
}


/* ===== Créatures chevauchables sans fiche véhicule dans les livres (T-rex, scarabée géant…) =====
   Règle : une créature de Force 12+ peut être chevauchée (Dresseur de bêtes, Terre Vivante p.19).
   Liste dans vehicules.json (creaturesSeules) ; créée seulement quand son image de jeton existe. */
async function creerCreaturesSeules(pack, docs, data, dossier, imgs) {
  const liste = data.creaturesSeules ?? {};
  if (!Object.keys(liste).length) return 0;
  const menaces = game.packs.find(p => p.documentName === "Actor" && p.metadata?.name === "torg-menaces-fr");
  if (!menaces) return 0;
  const idx = await menaces.getIndex();
  let n = 0;
  for (const [nom, c] of Object.entries(liste)) {
    if (docs.some(d => d.type === "threat" && d.getFlag(MOD, "monture")?.vehicule === nom)) continue;
    const slug = slugVeh(nom), src = imgs.get(slug); if (!src) continue;
    const e = idx.find(x => x.name === (c.menace ?? nom)); if (!e) continue;
    const base = (await menaces.getDocument(e._id))?.toObject(); if (!base) continue;
    delete base._id; delete base._stats; delete base.folder; delete base.ownership;
    for (const it of base.items ?? []) { delete it._id; delete it._stats; }
    const f = await dossier(`${c.cosm ?? "Divers"} – Montures`);
    base.name = nom; base.folder = f.id;
    const [w, h] = c.taille ?? [2, 3];
    base.prototypeToken = foundry.utils.mergeObject(base.prototypeToken ?? {}, {
      name: nom, width: w, height: h, lockRotation: false, texture: { src, fit: "contain" },
      flags: { Rideable: { MaxRiderFlag: Math.max(1, c.places ?? 1), MountonEnterFlag: false } }
    }, { inplace: false });
    if (imgs.get(`${slug}-vol`)) foundry.utils.setProperty(base, `flags.${MOD}.imgVol`, imgs.get(`${slug}-vol`));
    base.system ??= {}; base.system.details ??= {};
    base.system.details.description = `<p><b>Monture</b> — places : ${c.places ?? 1}. ${c.note ?? ""}</p>`
      + `<p>Pas de fiche de monture dans les livres : une créature de Force 12+ peut être chevauchée avec Dresseur de bêtes (Terre Vivante p.19), test d'Équitation contre son Esprit.</p>`
      + (base.system.details.description ?? "");
    foundry.utils.setProperty(base, `flags.${MOD}.monture`, { vehicule: nom, passagers: c.places ?? 1 });
    try { await Actor.create(base, { pack: pack.collection }); n++; } catch (err) { console.warn(`${MOD} | monture ${nom}`, err); }
  }
  return n;
}


/* ===== Montures-créatures : Choc, Déplacement et Blessures du livre =====
   Le système Torg calcule Choc = Esprit et Déplacement = Dextérité pour toutes les créatures ; les livres donnent
   souvent d'autres valeurs. Données privées : torg-donnees/vehicules/montures-livre.json (valeurs et pages).
   À chaque démarrage (MJ) : un effet « Valeurs du livre » corrige l'écart (compendiums du monde + acteurs du monde),
   et le nombre de Blessures est remis à la valeur du livre. Idempotent : rien ne change si c'est déjà juste. */
const NOM_EFFET_LIVRE = "Valeurs du livre (Choc, Déplacement)";
async function corrigerMontures() {
  let data; try { data = await chargerDonnee(["torg-donnees/vehicules/montures-livre.json"]); } catch (e) { return; }
  const table = data?.creatures ?? {};
  const ADD = CONST.ACTIVE_EFFECT_MODES.ADD;
  const corriger = async (a) => {
    const v = table[a.name]; if (!v || a.type !== "threat") return 0;
    const src = a.toObject().system;
    const esprit = Number(src.attributes?.spirit?.base) || 0, dex = Number(src.attributes?.dexterity?.base) || 0;
    const changes = [];
    if (Number.isFinite(v.choc) && v.choc !== esprit) changes.push({ key: "system.shock.max", mode: ADD, value: String(v.choc - esprit) });
    if (Number.isFinite(v.deplacement) && v.deplacement !== dex) changes.push({ key: "system.other.moveMod", mode: ADD, value: String(v.deplacement - dex) });
    let n = 0;
    const eff = a.effects.find(e => e.getFlag(MOD, "livre"));
    const pareil = eff && JSON.stringify(eff.changes.map(c => [c.key, Number(c.value)])) === JSON.stringify(changes.map(c => [c.key, Number(c.value)]));
    if (!changes.length && eff) { await eff.delete(); n++; }
    else if (changes.length && !eff) {
      await a.createEmbeddedDocuments("ActiveEffect", [{ name: NOM_EFFET_LIVRE, img: "icons/svg/book.svg", changes, transfer: false,
        description: `${v.source} : Choc ${v.choc}, Déplacement ${v.deplacement}.`, flags: { [MOD]: { livre: true } } }]); n++;
    } else if (changes.length && !pareil) { await eff.update({ changes, description: `${v.source} : Choc ${v.choc}, Déplacement ${v.deplacement}.` }); n++; }
    if (Number.isFinite(v.blessures) && Number(src.wounds?.max) !== v.blessures) { await a.update({ "system.wounds.max": v.blessures }); n++; }
    return n;
  };
  let total = 0;
  for (const pack of game.packs.filter(p => p.documentName === "Actor" && p.metadata?.packageType === "world")) {
    let docs; try { docs = await pack.getDocuments(); } catch (e) { continue; }
    const cibles = docs.filter(d => table[d.name] && d.type === "threat"); if (!cibles.length) continue;
    let ouvert = false;
    try { ouvert = await ouvrirPack(pack); for (const d of cibles) total += await corriger(d); }
    catch (e) { console.warn("Torg-MJ | montures du livre", pack.collection, e); }
    finally { if (ouvert) await fermerPack(pack); }
  }
  for (const a of game.actors) try { total += await corriger(a); } catch (e) {}
  if (total) console.log(`Torg-MJ | montures : ${total} correction(s) d'après les livres (Choc, Déplacement, Blessures).`);
}
Hooks.once("ready", () => { if (estResponsable()) setTimeout(() => corrigerMontures(), 20000); });

/* ===== Équipement des menaces (24/12) =====
   Les fiches du compendium « torg-menaces-fr » n'avaient aucune arme : leur ligne « Équipements » (texte du livre)
   a été transformée en liste d'objets dans torg-donnees/menaces/equipement-menaces.json. Chaque objet est repris
   du compendium d'équipement (torg-equipement-fr) quand il existe, avec les valeurs du texte de la menace
   (dommages, portée, armure…), sinon créé d'après le texte. Appliqué une seule fois par version du fichier :
   au compendium des menaces, aux menaces déjà dans le monde, et à toute menace importée plus tard.
   Les objets sont ajoutés RANGÉS (ni portés ni tenus) : aucune valeur de jeu ne change tant que le MJ ne les équipe pas.
   Un objet déjà présent (même nom, ou armure/bouclier au nom proche) n'est jamais ajouté en double ; un objet retiré à la
   main ne revient pas, sauf si une nouvelle version du fichier est déposée. */
let _equipMenaces = null;
// Lit torg-donnees/<dossier>/<base>.json et ses copies renommées par Google Drive (« base (1).json ») : garde la version la plus haute
async function lireVersionnee(dossier, base) {
  const candidats = new Set([`${dossier}/${base}.json`]);
  try {
    const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    const r = await FP.browse("data", dossier);
    for (const f of r?.files ?? []) {
      const nom = decodeURIComponent(f.split("/").pop());
      if (nom === `${base}.json` || new RegExp(`^${base} \\(\\d+\\)\\.json$`).test(nom)) candidats.add(f);
    }
  } catch (e) {}
  let meilleur = null;
  for (const c of candidats) {
    try { const r = await fetch(c, { cache: "no-store" }); if (!r.ok) continue; const d = await r.json();
      if (!meilleur || (Number(d.version) || 0) > (Number(meilleur.version) || 0)) meilleur = d; } catch (e) {}
  }
  return meilleur;
}
async function chargerEquipMenaces() {
  if (_equipMenaces) return _equipMenaces;
  return (_equipMenaces = await lireVersionnee("torg-donnees/menaces", "equipement-menaces"));
}
async function objetsEquipement(def) {
  const cat = await (async () => {
    if (_equipCat) return _equipCat;
    const pack = game.packs.find(p => p.documentName === "Item" && p.metadata?.name === "torg-equipement-fr");
    const m = new Map(); if (pack) for (const it of await pack.getDocuments()) if (!m.has(it.name)) m.set(it.name, it);
    return (_equipCat = m);
  })();
  const items = [];
  for (const o of def.objets ?? []) {
    let data;
    const src = o.compendium ? cat.get(o.compendium) : null;
    if (src && src.type === o.type) { data = src.toObject(); delete data._id; delete data.folder; }
    else data = { type: o.type, system: {} };
    data.name = o.nom;
    for (const [k, v] of Object.entries(o.system ?? {})) foundry.utils.setProperty(data, `system.${k}`, v);
    foundry.utils.setProperty(data, `flags.${MOD}.equipMenace`, true);
    items.push(data);
  }
  return items;
}
let _equipCat = null;
const _enCours = new Set();
async function equiperActeur(actor, def, version) {
  if ((actor.getFlag(MOD, "equipementMenaces") ?? 0) >= version || _enCours.has(actor.uuid)) return false;
  _enCours.add(actor.uuid);
  try {
    const deja = new Set(actor.items.map(i => norm(i.name)));
    const proches = (o) => ["armor", "shield"].includes(o.type) && actor.items.some(i => {
      const a = norm(i.name), b = norm(o.name);
      return (["armor", "shield"].includes(i.type) || /^armure/.test(a)) && (a.includes(b) || b.includes(a));
    });
    const nouveaux = (await objetsEquipement(def)).filter(o => !deja.has(norm(o.name)) && !proches(o));
    if (nouveaux.length) await actor.createEmbeddedDocuments("Item", nouveaux);
    await actor.setFlag(MOD, "equipementMenaces", version);
    return nouveaux.length > 0;
  } finally { _enCours.delete(actor.uuid); }
}
function defPour(data, actor) {
  const src = actor._stats?.compendiumSource ?? actor.flags?.core?.sourceId ?? "";
  return data.menaces.find(m => src.endsWith(`Actor.${m.id}`) || actor.id === m.id) ?? data.menaces.find(m => m.nom === actor.name) ?? null;
}
async function equiperMenaces() {
  if (!game.settings.get(MOD, "equipementMenaces")) return;
  const data = await chargerEquipMenaces(); if (!data?.menaces) return;
  const v = Number(data.version) || 1;
  let nPack = 0, nMonde = 0;
  const pack = game.packs.find(p => p.documentName === "Actor" && p.metadata?.name === "torg-menaces-fr");
  if (pack) {
    let ouvert = false;
    try {
      const docs = await pack.getDocuments();
      if (docs.some(a => a.type === "threat" && defPour(data, a) && (a.getFlag(MOD, "equipementMenaces") ?? 0) < v)) {
        ouvert = await ouvrirPack(pack);
        for (const a of docs) { const d = a.type === "threat" ? defPour(data, a) : null; if (d) try { if (await equiperActeur(a, d, v)) nPack++; } catch (e) { console.warn(`${MOD} | équipement de ${a.name} (compendium)`, e); } }
      }
    } catch (e) { console.warn(`${MOD} | équipement des menaces (compendium)`, e); }
    finally { if (ouvert) await fermerPack(pack); }
  }
  for (const a of game.actors.filter(x => x.type === "threat")) {
    const d = defPour(data, a); if (!d) continue;
    try { if (await equiperActeur(a, d, v)) nMonde++; } catch (e) { console.warn(`${MOD} | équipement de ${a.name}`, e); }
  }
  if (nPack || nMonde) ui.notifications.info(`Équipement des menaces : ${nPack} fiche(s) du compendium et ${nMonde} menace(s) du monde équipées (armes et armures du livre).`);
}
Hooks.once("init", () => {
  game.settings.register(MOD, "equipementMenaces", {
    name: "Équiper les menaces (armes et armures du livre)",
    hint: "Ajoute aux menaces les armes et armures de leur ligne « Équipements », une seule fois par fiche.",
    scope: "world", config: true, type: Boolean, default: true
  });
});
Hooks.once("ready", () => { if (estResponsable()) setTimeout(() => equiperMenaces(), 20000); });
Hooks.on("createActor", async (actor, options, userId) => {
  try {
    if (actor.pack || actor.type !== "threat" || !estResponsable() || !game.settings.get(MOD, "equipementMenaces")) return;
    const data = await chargerEquipMenaces(); if (!data?.menaces) return;
    const d = defPour(data, actor); if (d) await equiperActeur(actor, d, Number(data.version) || 1);
  } catch (e) { console.warn(`${MOD} | équipement d'une nouvelle menace`, e); }
});

/* ===== Texte des atouts des menaces (24/12) =====
   Un atout de menace n'avait que son nom (ex. « Indomptable ») : on lui ajoute le texte de règle du livre, avec la page,
   d'après torg-donnees/menaces/atouts.json (lu dans les livres du projet). Une seule fois par version du fichier ;
   le texte déjà écrit dans l'atout est gardé (le bloc du livre vient en dessous). Compendium des menaces,
   menaces du monde et menaces importées plus tard. */
let _atouts = null;
async function chargerAtouts() {
  if (_atouts) return _atouts;
  _atouts = (await lireVersionnee("torg-donnees/menaces", "atouts")) ?? {};
  return _atouts;
}
const cleAtout = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9]+/g, " ").trim();
function refAtout(data, nom) {
  const tab = data.atouts ?? {}; if (!Object.keys(tab).length) return null;
  let b = cleAtout(String(nom).split(/\(|•|Possibilit/)[0]);
  if (data.alias?.[b]) b = data.alias[b];
  for (const [a, c] of Object.entries(data.alias ?? {})) if (b.startsWith(a + " ")) { b = c; break; }
  if (tab[b]) return tab[b];
  const avant = Object.keys(tab).filter(k => b.startsWith(k + " ")).sort((x, y) => y.length - x.length)[0];
  if (avant) return tab[avant];
  const apres = Object.keys(tab).filter(k => k.startsWith(b + " ")).sort((x, y) => x.length - y.length)[0];
  return apres ? tab[apres] : null;
}
const echap = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function texteAtouts(actor, data, v) {
  if ((actor.getFlag(MOD, "atoutsTexte") ?? 0) >= v) return 0;
  const majs = [];
  for (const it of actor.items.filter(i => i.type === "perk")) {
    const ref = refAtout(data, it.name); if (!ref) continue;
    const desc = String(it.system?.description ?? "");
    if (desc.includes(`class="tm-atout" data-v="${v}"`)) continue;
    const sans = desc.replace(/<div class="tm-atout"[^>]*>[\s\S]*?<\/div>/g, "");   // ancienne version du bloc remplacée
    const bloc = `<div class="tm-atout" data-v="${v}"><p><b>${echap(ref.nom)}</b> (${echap(ref.livre)}, p. ${ref.page ?? "?"})</p><p>${echap(ref.texte)}</p></div>`;
    majs.push({ _id: it.id, "system.description": sans + bloc });
  }
  if (majs.length) await actor.updateEmbeddedDocuments("Item", majs, { [MOD]: true });
  await actor.setFlag(MOD, "atoutsTexte", v);
  return majs.length;
}
async function texteAtoutsPartout() {
  if (!game.settings.get(MOD, "atoutsTexte")) return;
  const data = await chargerAtouts(); if (!data?.atouts) return;
  const v = Number(data.version) || 1; let n = 0;
  const pack = game.packs.find(p => p.documentName === "Actor" && p.metadata?.name === "torg-menaces-fr");
  if (pack) {
    let ouvert = false;
    try {
      const docs = (await pack.getDocuments()).filter(a => a.type === "threat");
      if (docs.some(a => (a.getFlag(MOD, "atoutsTexte") ?? 0) < v)) {
        ouvert = await ouvrirPack(pack);
        for (const a of docs) try { n += await texteAtouts(a, data, v); } catch (e) { console.warn(`${MOD} | atouts de ${a.name} (compendium)`, e); }
      }
    } catch (e) { console.warn(`${MOD} | atouts (compendium)`, e); }
    finally { if (ouvert) await fermerPack(pack); }
  }
  for (const a of game.actors.filter(x => x.type === "threat")) try { n += await texteAtouts(a, data, v); } catch (e) { console.warn(`${MOD} | atouts de ${a.name}`, e); }
  if (n) ui.notifications.info(`Atouts des menaces : ${n} atout(s) complété(s) avec leur texte de règle et leur page.`);
}
Hooks.once("init", () => {
  game.settings.register(MOD, "atoutsTexte", {
    name: "Texte des atouts des menaces",
    hint: "Ajoute à chaque atout d'une menace le texte de règle du livre et sa page (une seule fois).",
    scope: "world", config: true, type: Boolean, default: true
  });
});
Hooks.once("ready", () => { if (estResponsable()) setTimeout(() => texteAtoutsPartout(), 26000); });
Hooks.on("createActor", async (actor) => {
  try {
    if (actor.pack || actor.type !== "threat" || !estResponsable() || !game.settings.get(MOD, "atoutsTexte")) return;
    const data = await chargerAtouts(); if (data?.atouts) await texteAtouts(actor, data, Number(data.version) || 1);
  } catch (e) { console.warn(`${MOD} | atouts d'une nouvelle menace`, e); }
});
