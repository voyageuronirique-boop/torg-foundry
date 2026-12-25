// Torg Scénarios : crée / met à jour les journaux de MJ à partir des fichiers du module.
// Un journal par scénario, une page par grande partie (titres <h2>). Seul le MJ les voit.
const MOD = "torg-scenarios";
const SCENARIOS = [
  { cle: "jour-un-nil", fichier: "scenarios/jour-un-nil.json", version: 6, dossierScenes: "Jour Un – Empire du Nil", module: "torg-jour-un", pretires: ["Khalil", "Heidi", "Java", "Kamil", "Kelsey", "Kid"],
    nom: "Jour Un – Empire du Nil (version étoffée)", dossier: "Scénarios",
    // version 3 : journal unique et complet → les anciennes versions sont rangées (pas supprimées)
    archiver: ["Jour Un – Empire du Nil : aventure (MJ)", "Jour Un – Empire du Nil : version étoffée (MJ)", "0 – Notes du MJ", "1 – Les sables de Gizeh", "2 – Dans l'ombre de Khéphren", "3 – Fuir Gizeh", "4 – Menaces et véhicules"],
    dossierArchives: "Archives – Jour Un" },
  { cle: "jour-un-nil-joueurs", fichier: "scenarios/jour-un-nil-joueurs.json", version: 1, joueurs: true,
    nom: "Jour Un – Ton accroche (joueurs)", dossier: "Scénarios" }
];

// Fichier .json : { pages: [{ name, level (1 = chapitre, 2 = page dessous), html, pj? }] }
function pagesJSON(d) {
  return (d.pages ?? []).map((p, i) => ({ name: p.name, type: "text", sort: (i + 1) * 100000,
    title: { show: true, level: p.level ?? 1 }, text: { content: p.html, format: 1 }, flags: p.pj ? { [MOD]: { pj: p.pj } } : {} }));
}
// Journal des joueurs : chaque page « Ton accroche – X » n'est visible que par le MJ et le(s) joueur(s) du pré-tiré X.
// Personne n'a encore le personnage : la page reste cachée (avant, elle héritait du « tous observateurs » du journal).
function cleNom(t) { return String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
function aliasPJ(pj) { const cle = cleNom(pj).replace(/^le /, ""); return { lion: "kamil" }[cle] ?? cle; }
function droitsPage(pj) {
  const N = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const alias = aliasPJ(pj);
  // tous les acteurs du pré-tiré (l'original et les copies données aux joueurs)
  const acteurs = game.actors.filter(x => x.type === "stormknight" && cleNom(x.name).includes(alias));
  const droits = { default: N.NONE };
  for (const u of game.users) {
    if (u.isGM) continue;
    const a = acteurs.some(x => x.testUserPermission(u, "OWNER") || u.character?.id === x.id);
    droits[u.id] = a ? N.OBSERVER : N.NONE;   // NONE écrit en clair : retire aussi un ancien joueur
  }
  return droits;
}
function droitsPages(donnees) {
  for (const p of donnees) { const pj = p.flags?.[MOD]?.pj; if (pj) p.ownership = droitsPage(pj); }
  return donnees;
}
// Remet à jour les droits des pages du module (flag « pj ») quand l'attribution des personnages change.
// Pages ajoutées à la main par le MJ (sans ce flag) : jamais touchées. Rien n'est écrit si rien ne change.
async function majDroitsAccroches() {
  if (!game.users.activeGM?.isSelf) return;
  for (const s of SCENARIOS.filter(x => x.joueurs)) {
    const j = game.journal.find(x => x.getFlag(MOD, "cle") === s.cle); if (!j) continue;
    const maj = [];
    for (const p of j.pages) {
      const pj = p.getFlag(MOD, "pj"); if (!pj) continue;
      const voulu = droitsPage(pj);
      if (Object.entries(voulu).some(([k, v]) => (p.ownership?.[k] ?? -1) !== v)) maj.push({ _id: p.id, ownership: voulu });
    }
    if (maj.length) {
      try { await j.updateEmbeddedDocuments("JournalEntryPage", maj); console.log(`${MOD} | droits de ${maj.length} page(s) de « ${j.name} » mis à jour`); }
      catch (e) { console.warn(`${MOD} | droits des pages d'accroche`, e); }
    }
  }
}
let _droitsMinuteur = null;
function planifierDroitsAccroches() { clearTimeout(_droitsMinuteur); _droitsMinuteur = setTimeout(majDroitsAccroches, 500); }
Hooks.on("updateActor", (a, chg) => { if (a.type === "stormknight" && ("ownership" in chg || "name" in chg)) planifierDroitsAccroches(); });
Hooks.on("createActor", (a) => { if (a.type === "stormknight") planifierDroitsAccroches(); });
Hooks.on("deleteActor", (a) => { if (a.type === "stormknight") planifierDroitsAccroches(); });
Hooks.on("updateUser", (u, chg) => { if ("character" in chg || "role" in chg) planifierDroitsAccroches(); });
Hooks.on("createUser", planifierDroitsAccroches);
async function archiver(s) {
  if (!s.archiver?.length) return;
  let f = game.folders.find(x => x.type === "JournalEntry" && x.name === s.dossierArchives);
  const cibles = game.journal.filter(j => s.archiver.includes(j.name));
  if (!cibles.length) return;
  f ??= await Folder.create({ name: s.dossierArchives, type: "JournalEntry", color: "#555555", sorting: "a" });
  for (const j of cibles) await j.update({ name: `${j.name} (archivé)`, folder: f.id });
  ui.notifications.info(`${cibles.length} ancien(s) journal(aux) rangé(s) dans « ${s.dossierArchives} » (rien n'est supprimé).`);
}

function pages(html) {
  const morceaux = html.split(/(?=<h2[\s>])/i).map(s => s.trim()).filter(Boolean);
  return morceaux.map((m, i) => {
    const t = m.match(/^<h2[^>]*>([\s\S]*?)<\/h2>/i);
    const nom = t ? t[1].replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").trim() : "Présentation";
    return { name: nom, type: "text", sort: (i + 1) * 100000,
             text: { content: t ? m.slice(t[0].length) : m, format: 1 } };
  });
}

// Scènes du scénario ({ scenes: [...] } dans le .json) : créées une seule fois, avec un identifiant fixe
// pour que les liens du journal marchent. Une scène existante n'est jamais modifiée.
// Si l'image n'est pas encore dans torg-donnees, la scène est créée au prochain chargement.
async function creerScenes(s, liste) {
  if (!liste?.length || !globalThis.Scene) return;
  const manquantes = []; let nb = 0, dos = null;
  for (const sc of liste) {
    const existante = game.scenes.get(sc.id);
    if (existante) { if (sc.remplacer && existante.getFlag(MOD, "remplace") !== sc.remplacer) await remplacerScene(existante, sc); continue; }
    const src = `torg-donnees/${sc.img}`;
    try { const r = await fetch(src, { method: "HEAD", cache: "no-store" }); if (!r.ok) { manquantes.push(sc.court ?? sc.nom); continue; } }
    catch (e) { manquantes.push(sc.court ?? sc.nom); continue; }
    try {
      dos ??= game.folders.find(f => f.type === "Scene" && f.name === s.dossierScenes)
           ?? await Folder.create({ name: s.dossierScenes, type: "Scene", color: "#7a5c1e" });
      const tac = sc.mode === "tactique";
      const scene = await Scene.create({
        _id: sc.id, name: sc.nom, navName: sc.court ?? sc.nom, navigation: false, folder: dos.id,
        width: sc.w, height: sc.h, padding: tac ? 0.1 : 0, backgroundColor: "#000000", tokenVision: false,
        grid: tac ? { type: CONST.GRID_TYPES.SQUARE, size: sc.grille ?? 50, distance: sc.distance ?? 1, units: "m" }
                  : { type: CONST.GRID_TYPES.GRIDLESS, size: 100, distance: 1, units: "m" },
        background: { src }, flags: { [MOD]: { cle: s.cle, scene: sc.cle } }
      }, { keepId: true });
      // Foundry 14 : le fond d'une scène est porté par son niveau (Level)
      const niv = scene?.levels?.get?.(scene.initialLevel) ?? scene?.levels?.contents?.[0];
      if (niv && niv.background?.src !== src) await niv.update({ "background.src": src });
      try { const t = await scene.createThumbnail({ img: src }); if (t?.thumb) await scene.update({ thumb: t.thumb }); } catch (e) {}
      nb++;
    } catch (e) { console.error(`${MOD} | scène ${sc.nom}`, e); }
  }
  if (nb) ui.notifications.info(`${s.nom} : ${nb} scène(s) créée(s) dans le dossier de scènes « ${s.dossierScenes} ».`);
  if (manquantes.length) ui.notifications.warn(`${s.nom} : ${manquantes.length} image(s) pas encore dans torg-donnees (${manquantes.join(", ")}) — les scènes seront créées dès qu'elles y seront.`);
}

// Cartes tactiques ({ "carte": "cartes/<scénario>/<carte>.json" } sur une scène du fichier du scénario).
// Le fichier (préparé par le cartographe, coordonnées en pixels de l'image d'origine) crée tout seul :
// murs (falaises, barbelés, palissades, portes, crêtes de dunes, tentes, gros objets), zones (terrain difficile,
// pente, chute…), épingles MJ des passages secrets et, une seule fois, les jetons cachés des ennemis prévus.
// À chaque nouvelle « version » du fichier : murs, zones et épingles du module sont refaits ; les jetons ne sont
// jamais recréés (le MJ les a peut-être déplacés ou supprimés). Rien d'autre dans la scène n'est touché.
function reglagesMur(type) {
  const S = CONST.WALL_SENSE_TYPES, M = CONST.WALL_MOVEMENT_TYPES;
  const tout = { move: M.NORMAL, sight: S.NORMAL, light: S.NORMAL, sound: S.NORMAL };
  const passe = { move: M.NORMAL, sight: S.NONE, light: S.NONE, sound: S.NONE };   // bloque le passage, pas la vue
  const objet = { move: M.NORMAL, sight: S.NORMAL, light: S.NORMAL, sound: S.NONE };
  return ({
    "falaise haute": passe, "falaise moyenne": passe, "raccord": passe, "barbeles": passe, "caisses": passe,
    "mur": tout, "rocher": objet, "palissade": objet, "vehicule": objet, "munitions": objet, "statue": objet, "mat": objet,
    "tente": { move: M.NORMAL, sight: S.NORMAL, light: S.NONE, sound: S.NONE },
    "crête de dune": { move: M.NONE, sight: S.LIMITED, light: S.NONE, sound: S.NONE },   // on passe, la vue est gênée
    "porte": { ...passe, door: CONST.WALL_DOOR_TYPES.DOOR, ds: CONST.WALL_DOOR_STATES.CLOSED }
  })[type] ?? null;
}
const REGLAGES_MURS = 2;
const OBJETS_VUS = new Set(["statue", "vehicule", "tente", "rocher", "mat", "munitions"]);
async function poserCartes(s, liste) {
  if (!globalThis.Scene) return;
  for (const sc of liste ?? []) {
    if (!sc.carte) continue;
    const scene = game.scenes.get(sc.id); if (!scene) continue;
    try {
      const texte = await lireDonnee(sc.carte);
      if (!texte) { console.warn(`${MOD} | carte ${sc.carte} introuvable (dossier torg-donnees)`); continue; }
      const c = JSON.parse(texte), version = Number(c.version) || 1;
      const deja = scene.getFlag(MOD, "carte") ?? {};
      // REGLAGES_MURS : quand la façon de poser les murs change dans le module, les murs du module sont refaits (jetons jamais touchés)
      const nouvelle = !(deja.fichier === sc.carte && (deja.version ?? 0) >= version && (deja.reglages ?? 0) >= REGLAGES_MURS);
      const [iw, ih] = c.image_px ?? [scene.width, scene.height];
      const d = scene.dimensions, ox = d?.sceneX ?? 0, oy = d?.sceneY ?? 0;
      const kx = scene.width / iw, ky = scene.height / ih;
      const P = ([x, y]) => [Math.round(ox + x * kx), Math.round(oy + y * ky)];
      const marque = { [MOD]: { carte: sc.carte } };
      const aMoi = (doc) => doc.getFlag(MOD, "carte") === sc.carte;
      const bilan = [];
      if (nouvelle) {
        const abime = (x) => x.getFlag?.("torg-etats", "degatsMur") || x.getFlag?.("torg-etats", "brechePts") || x.getFlag?.("torg-etats", "breche") || x.getFlag?.("torg-etats", "retouche");
        const garder = new Set(scene.walls.filter(x => aMoi(x) && abime(x)).map(x => x.getFlag(MOD, "objet")).filter(Boolean));
        // Ancienne version : on retire seulement ce que le module avait posé (jamais les jetons)
        for (const [type, coll] of [["Wall", scene.walls], ["Region", scene.regions], ["Note", scene.notes]]) {
          // objet dont un mur a été percuté ou ouvert en brèche (torg-etats) : tous ses murs sont gardés tels quels
          // et il n'est pas reposé, pour ne pas reboucher un trou fait en jeu
          const ids = coll?.filter(x => aMoi(x) && !(type === "Wall" && garder.has(x.getFlag(MOD, "objet")))).map(x => x.id) ?? [];
          if (ids.length) await scene.deleteEmbeddedDocuments(type, ids);
        }
        // Murs : un segment par paire de points
        const murs = [];
        for (const m of [...(c.murs ?? []), ...(c.objets ?? []), ...(c.raccords ?? []).map(r => ({ ...r, type: "raccord" }))]) {
          let r = reglagesMur(m.type); if (!r || !(m.pts?.length >= 2) || garder.has(m.id ?? null)) continue;
          // Objet posé sur la carte (statue, colonne, véhicule, tente, rocher) : vue « limitée ». On voit l'objet lui-même
          // (on traverse un seul de ses bords), mais pas ce qu'il cache derrière (le second bord arrête la vue).
          if (OBJETS_VUS.has(m.type) && (c.objets ?? []).includes(m)) r = { ...r, sight: CONST.WALL_SENSE_TYPES.LIMITED, light: CONST.WALL_SENSE_TYPES.LIMITED };
          for (let i = 0; i < m.pts.length - 1; i++) {
            const [a, b] = [P(m.pts[i]), P(m.pts[i + 1])];
            if (a[0] === b[0] && a[1] === b[1]) continue;
            murs.push({ c: [...a, ...b], ...r, flags: { [MOD]: { carte: sc.carte, objet: m.id ?? null, type: m.type } } });
          }
        }
        const faits = murs.length ? await scene.createEmbeddedDocuments("Wall", murs) : [];
        bilan.push(`${faits?.length ?? 0} murs`);
        // Zones (Regions natives) ; terrain difficile = déplacement ×2 si Foundry propose ce comportement
        const couleurs = { "terrain difficile": "#29b6f6", "pente douce": "#5c6bc0", "chute": "#1a237e", "niveau bas": "#283593", "entrée des héros (puits)": "#43a047" };
        const coutModele = CONFIG.RegionBehavior?.dataModels?.modifyMovementCost;
        let nbZones = 0;
        for (const z of c.zones ?? []) {
          if (!(z.pts?.length >= 3)) continue;
          const reg = { name: `${z.type} – ${z.id}`, color: couleurs[z.type] ?? "#888888", flags: marque,
            shapes: [{ type: "polygon", points: z.pts.flatMap(P), hole: false }], behaviors: [] };
          if (z.type === "terrain difficile" && coutModele?.schema?.fields?.difficulties) {
            const actions = Object.keys(CONFIG.Token?.movement?.actions ?? { walk: {} }).filter(a => ["walk", "crawl", "climb"].includes(a));
            reg.behaviors.push({ type: "modifyMovementCost", name: "Terrain difficile (×2)", system: { difficulties: Object.fromEntries(actions.map(a => [a, 2])) } });
          }
          try { await scene.createEmbeddedDocuments("Region", [reg]); nbZones++; }
          catch (e) {
            console.warn(`${MOD} | zone ${reg.name}`, e);
            try { await scene.createEmbeddedDocuments("Region", [{ ...reg, behaviors: [] }]); nbZones++; console.warn(`${MOD} | zone ${reg.name} posée sans comportement`); } catch (e2) { console.warn(`${MOD} | zone ${reg.name} impossible`, e2); }
          }
        }
        bilan.push(`${nbZones} zone(s)`);
      }
      // Passages secrets : une épingle à chaque bout, liée à la page du journal du MJ (invisible des joueurs).
      // À chaque chargement : posées si elles manquent, page recollée si le journal a changé de version.
      const journal = game.journal.find(j => j.getFlag(MOD, "cle") === s.cle);
      if (journal && (c.secrets?.length || c.epingles?.length)) {
        const miennes = scene.notes.filter(aMoi);
        if (!miennes.length) {
          const notes = [];
          // Épingles MJ du cartographe (char au loin, otages, indices…) : liées à une page du journal
          for (const e of c.epingles ?? []) {
            const page = e.page ? journal.pages.find(x => x.name === e.page) ?? null : null;
            const [x, y] = P(e.xy);
            notes.push({ x, y, entryId: journal.id, pageId: page?.id ?? null, text: e.texte,
              texture: { src: e.icone ?? "icons/svg/book.svg" }, iconSize: 48, fontSize: 24, textAnchor: CONST.TEXT_ANCHOR_POINTS.BOTTOM,
              flags: { [MOD]: { carte: sc.carte, page: e.page ?? null, type: e.type ?? (/target/.test(e.icone ?? "") ? "lieu" : /padlock/.test(e.icone ?? "") ? "indice" : "narration") } } });
          }
          for (const p of c.secrets ?? []) {
            const page = journal.pages.find(x => x.name === p.page) ?? null;
            for (const [bout, xy] of [["entrée", p.de], ["sortie", p.vers]]) {
              const [x, y] = P(xy);
              notes.push({ x, y, entryId: journal.id, pageId: page?.id ?? null, text: `🔒 ${p.nom} (${bout})`,
                texture: { src: "icons/svg/cave.svg" }, iconSize: 48, fontSize: 24, textAnchor: CONST.TEXT_ANCHOR_POINTS.BOTTOM,
                flags: { [MOD]: { carte: sc.carte, page: p.page ?? null, type: "secret" } } });
            }
          }
          const faites = await scene.createEmbeddedDocuments("Note", notes);
          bilan.push(`${faites?.length ?? 0} épingle(s) MJ`);
        } else {
          const maj = miennes.filter(n => n.entryId !== journal.id || !journal.pages.get(n.pageId)).map(n => {
            const page = journal.pages.find(x => x.name === n.getFlag(MOD, "page"));
            return { _id: n.id, entryId: journal.id, pageId: page?.id ?? null };
          });
          if (maj.length) await scene.updateEmbeddedDocuments("Note", maj);
        }
      }
      // Jetons des ennemis prévus : chacun posé une seule fois, caché ; une fiche absente est retentée au chargement suivant
      const poses = new Set(deja.jetonsPoses ?? []);
      if (deja.jetons === true && !deja.jetonsPoses) for (const j of c.jetons ?? []) poses.add(j.id);   // ancienne marque
      const g = scene.grid.size, jetons = [], manquants = [];
      // Jeton déjà posé que le fichier demande de déplacer (« deplace » : numéro), une seule fois par numéro
      const aDeplacer = [];
      for (const j of c.jetons ?? []) {
        if (!j.deplace || !poses.has(j.id)) continue;
        const t = scene.tokens.find(x => x.getFlag(MOD, "jeton") === j.id && x.getFlag(MOD, "carte") === sc.carte);
        if (!t || (t.getFlag(MOD, "deplace") ?? 0) >= j.deplace) continue;
        const [cx, cy] = P(j.xy), g0 = scene.grid.size;
        const m = { _id: t.id, x: Math.round(cx - (t.width ?? 1) * g0 / 2), y: Math.round(cy - (t.height ?? 1) * g0 / 2), [`flags.${MOD}.deplace`]: j.deplace };
        if (j.visible !== undefined) m.hidden = !j.visible;
        aDeplacer.push(m);
      }
      if (aDeplacer.length) {
        await scene.updateEmbeddedDocuments("Token", aDeplacer, { teOrient: true, animate: false });
        bilan.push(`${aDeplacer.length} jeton(s) remis à leur place`);
      }
      for (const j of c.jetons ?? []) {
        if (poses.has(j.id)) continue;
        const actor = game.actors.get(j.acteur) ?? game.actors.getName(j.nom);
        if (!actor) { manquants.push(j.nom); continue; }
        const [cx, cy] = P(j.xy);
        const o = (await actor.getTokenDocument({ hidden: true })).toObject();
        o.x = Math.round(cx - (o.width ?? 1) * g / 2); o.y = Math.round(cy - (o.height ?? 1) * g / 2);
        o.hidden = j.visible ? false : true; foundry.utils.setProperty(o, `flags.${MOD}.carte`, sc.carte); foundry.utils.setProperty(o, `flags.${MOD}.jeton`, j.id);
        if (j.deplace) foundry.utils.setProperty(o, `flags.${MOD}.deplace`, j.deplace);
        jetons.push(o);
      }
      if (jetons.length) {
        const faits = await scene.createEmbeddedDocuments("Token", jetons, { teOrient: true });
        for (const t of faits ?? []) poses.add(t.getFlag?.(MOD, "jeton") ?? t.flags?.[MOD]?.jeton);
        bilan.push(`${faits?.length ?? 0} jeton(s)`);
      }
      if (manquants.length) ui.notifications.warn(`Carte « ${sc.nom} » : fiche(s) absente(s) du monde (${[...new Set(manquants)].join(", ")}) ; leurs jetons seront posés dès qu'elles existeront.`);
      await scene.setFlag(MOD, "carte", { fichier: sc.carte, version, reglages: REGLAGES_MURS, jetonsPoses: [...poses].filter(Boolean) });
      if (bilan.length) ui.notifications.info(`Carte « ${sc.nom} » : ${bilan.join(", ")}.`, { permanent: true });
    } catch (e) { console.error(`${MOD} | carte de la scène ${sc.nom}`, e); ui.notifications.error(`Carte de « ${sc.nom} » : pose impossible (voir la console F12).`); }
  }
}

// Remplacement d'une scène existante, seulement si le fichier du scénario le demande ("remplacer": "<étiquette>")
// et une seule fois par étiquette. Même identifiant : liens du journal, épingles et jetons restent ; leurs positions
// suivent le changement de taille. L'ancien fond est gardé (flag ancienFond) : TorgScenarios.annulerRemplacement(id).
async function remplacerScene(scene, sc) {
  const src = `torg-donnees/${sc.img}`;
  if (!(await existe(src))) return;
  try {
    const tac = sc.mode === "tactique";
    const niv = scene.levels?.get?.(scene.initialLevel) ?? scene.levels?.contents?.[0];
    const ancien = { img: niv?.background?.src ?? scene.background?.src ?? null, w: scene.width, h: scene.height,
      padding: scene.padding, grid: scene.grid.toObject?.() ?? { ...scene._source.grid }, name: scene.name, navName: scene.navName };
    const rx = sc.w / (scene.width || sc.w), ry = sc.h / (scene.height || sc.h);
    const d = scene.dimensions, ox = d?.sceneX ?? 0, oy = d?.sceneY ?? 0, gAvant = scene.grid.size;
    await scene.update({
      name: sc.nom, navName: sc.court ?? sc.nom, width: sc.w, height: sc.h, padding: tac ? 0.1 : 0,
      grid: tac ? { type: CONST.GRID_TYPES.SQUARE, size: sc.grille ?? 50, distance: sc.distance ?? 1, units: "m" }
                : { type: CONST.GRID_TYPES.GRIDLESS, size: 100, distance: 1, units: "m" },
      background: { src }, [`flags.${MOD}.remplace`]: sc.remplacer, [`flags.${MOD}.ancienFond`]: ancien
    });
    if (niv && niv.background?.src !== src) await niv.update({ "background.src": src });
    // Jetons et épingles : même place relative sur la nouvelle image
    const d2 = scene.dimensions, nx = d2?.sceneX ?? 0, ny = d2?.sceneY ?? 0;
    const bouge = (o) => ({ _id: o.id, x: Math.round(nx + (o.x - ox) * rx), y: Math.round(ny + (o.y - oy) * ry) });
    // Jetons : x/y sont le coin haut-gauche ; on garde le CENTRE du jeton au même endroit de l'image, même si la case change de taille
    const gApres = scene.grid.size;
    const bougeJeton = (t) => {
      const w = t.width ?? 1, h = t.height ?? 1;
      const cx = nx + (t.x + w * gAvant / 2 - ox) * rx, cy = ny + (t.y + h * gAvant / 2 - oy) * ry;
      return { _id: t.id, x: Math.round(cx - w * gApres / 2), y: Math.round(cy - h * gApres / 2) };
    };
    if (scene.tokens.size) await scene.updateEmbeddedDocuments("Token", scene.tokens.map(bougeJeton), { animate: false, teOrient: true });
    if (scene.notes.size) await scene.updateEmbeddedDocuments("Note", scene.notes.map(bouge));
    try { const t = await scene.createThumbnail({ img: src }); if (t?.thumb) await scene.update({ thumb: t.thumb }); } catch (e) {}
    ui.notifications.info(`Scène « ${sc.nom} » : nouvelle carte posée (ancienne gardée en réserve). Jetons et épingles ont suivi ; vérifie leur place.`, { permanent: true });
  } catch (e) { console.error(`${MOD} | remplacement de la scène ${sc.nom}`, e); ui.notifications.error(`Remplacement de la scène « ${sc.nom} » impossible (voir la console F12).`); }
}
async function annulerRemplacement(id) {
  const scene = game.scenes.get(id), a = scene?.getFlag(MOD, "ancienFond");
  if (!a?.img) return ui.notifications.warn("Rien à annuler pour cette scène.");
  await scene.update({ name: a.name, navName: a.navName, width: a.w, height: a.h, padding: a.padding, grid: a.grid, background: { src: a.img } });
  const niv = scene.levels?.get?.(scene.initialLevel) ?? scene.levels?.contents?.[0];
  if (niv) await niv.update({ "background.src": a.img });
  ui.notifications.info(`Scène « ${a.name} » : ancienne carte remise (relance du monde : le remplacement ne se refait pas).`);
}

// Portraits des pré-tirés ({ portraits: [...] } dans le .json) : posés une seule fois par fiche.
// L'ancien portrait est gardé (flag ancienPortrait) ; un portrait changé à la main ensuite n'est plus touché.
async function existe(src) { try { return (await fetch(src, { method: "HEAD", cache: "no-store" })).ok; } catch (e) { return false; } }
async function appliquerPortraits(liste) {
  const faits = [];
  for (const p of liste ?? []) {
    const a = game.actors.get(p.id);
    if (!a || a.getFlag(MOD, "portrait") === p.img) continue;
    const img = `torg-donnees/${p.img}`, jeton = `torg-donnees/${p.jeton}`;
    if (!(await existe(img)) || !(await existe(jeton))) continue;
    try {
      const ancien = { img: a.img, jeton: a.prototypeToken?.texture?.src ?? null, pied: a.getFlag("torg-etats", "portraitPied") ?? null };
      await a.update({ img, "prototypeToken.texture.src": jeton, "flags.torg-etats.portraitPied": img,
        [`flags.${MOD}.portrait`]: p.img, [`flags.${MOD}.portraitApres`]: p.apres ? `torg-donnees/${p.apres}` : null, [`flags.${MOD}.ancienPortrait`]: ancien });
      // Jetons déjà posés qui montraient l'ancienne image
      for (const sc of game.scenes) {
        const maj = sc.tokens.filter(t => t.actorId === a.id && t.texture?.src === ancien.jeton).map(t => ({ _id: t.id, "texture.src": jeton }));
        if (maj.length) await sc.updateEmbeddedDocuments("Token", maj);
      }
      faits.push(a.name);
    } catch (e) { console.error(`${MOD} | portrait ${p.nom}`, e); }
  }
  if (faits.length) ui.notifications.info(`Portraits posés sur les fiches : ${faits.join(", ")}.`);
}
// Fiches à reprendre d'un compendium ({ importer: [...] }) : copiées une seule fois, avec le même identifiant
// (les liens du journal marchent tout de suite). Rien n'est fait si la fiche est déjà dans le monde.
async function importerActeurs(liste) {
  for (const x of liste ?? []) {
    const source = `Compendium.${x.pack}.Actor.${x.id}`;
    if (game.actors.get(x.id) || game.actors.some(a => a._stats?.compendiumSource === source)) continue;
    const pack = game.packs.get(x.pack);
    if (!pack) { console.warn(`${MOD} | compendium ${x.pack} introuvable`); continue; }
    try {
      const dos = game.folders.find(f => f.type === "Actor" && f.name === x.dossier);
      const a = await game.actors.importFromCompendium(pack, x.id, dos ? { folder: dos.id } : {}, { keepId: true });
      if (a) ui.notifications.info(`Fiche « ${a.name} » ajoutée au monde depuis le compendium${dos ? ` (dossier « ${x.dossier} »)` : ""}.`);
    } catch (e) { console.error(`${MOD} | import ${x.nom}`, e); }
  }
}

Hooks.once("init", () => game.settings.register(MOD, "pnjCrees", { scope: "world", config: false, type: Array, default: [] }));
// PNJ simples du scénario (otages…) : fiche de menace créée une seule fois avec un identifiant fixe, jamais modifiée ensuite
async function creerPnj(s, liste) {
  if (!game.user.isGM) return;
  let faits = [];
  try { faits = game.settings.get(MOD, "pnjCrees") ?? []; } catch (e) {}
  for (const x of liste ?? []) {
    if (game.actors.get(x.id) || faits.includes(x.id)) continue;   // une fiche supprimée volontairement ne revient pas
    try {
      const dos = game.folders.find(f => f.type === "Actor" && f.name === x.dossier);
      await Actor.create({ _id: x.id, name: x.nom, type: "threat", folder: dos?.id ?? null,
        system: { details: { description: x.description ?? "" } },
        prototypeToken: { name: x.nom, disposition: CONST.TOKEN_DISPOSITIONS.NEUTRAL, actorLink: true },
        flags: { [MOD]: { pnj: s.cle } } }, { keepId: true });
      faits = [...faits, x.id];
      try { await game.settings.set(MOD, "pnjCrees", faits); } catch (e) {}
      ui.notifications.info(`Fiche « ${x.nom} » créée (${x.dossier ?? "PNJ du scénario"}).`);
    } catch (e) { console.error(`${MOD} | PNJ ${x.nom}`, e); }
  }
}

// Revenir aux anciens portraits (console F12 : TorgScenarios.annulerPortraits())
globalThis.TorgScenarios = { ...(globalThis.TorgScenarios ?? {}), async annulerPortraits() {
  for (const a of game.actors.filter(x => x.getFlag(MOD, "ancienPortrait"))) {
    const o = a.getFlag(MOD, "ancienPortrait");
    await a.update({ img: o.img, "prototypeToken.texture.src": o.jeton, "flags.torg-etats.portraitPied": o.pied, [`flags.${MOD}.portrait`]: "annulé" });
  }
  ui.notifications.info("Anciens portraits remis.");
} };

// Une scène du scénario oubliée dans l'arborescence (illustration ajoutée après coup…) est rangée toute seule dans le bon acte :
// l'acte est celui du chapitre du journal (« 1 – … », « 2 – … ») où la scène est citée pour la première fois, et elle se place
// après la dernière scène de cet acte citée avant elle. L'ordre des actes de l'arborescence suit celui des chapitres.
function completerArbo(json) {
  const arbo = foundry.utils.deepClone(json.arbo ?? []);
  const ranges = new Set(); const parcourir = (l) => l.forEach(d => { (d.scenes ?? []).forEach(id => ranges.add(id)); parcourir(d.sous ?? []); }); parcourir(arbo);
  const ordre = new Map(), acteDe = new Map(); let acte = 0, rang = 0;
  for (const p of json.pages ?? []) {
    const m = /^(\d+)\s*[–-]/.exec(p.name ?? ""); if (m) acte = Number(m[1]);
    for (const id of String(p.html ?? "").match(/Scene\.([A-Za-z0-9]{16})/g) ?? []) {
      const sid = id.slice(6); if (ordre.has(sid)) continue;
      ordre.set(sid, rang++); acteDe.set(sid, acte);
    }
  }
  for (const sc of json.scenes ?? []) {
    if (ranges.has(sc.id) || !acteDe.has(sc.id)) continue;
    const d = arbo[acteDe.get(sc.id) - 1]; if (!d || !Array.isArray(d.scenes)) continue;
    const o = ordre.get(sc.id);
    let pos = 0; d.scenes.forEach((id, i) => { if ((ordre.get(id) ?? -1) < o) pos = i + 1; });
    d.scenes.splice(pos, 0, sc.id); ranges.add(sc.id);
  }
  return arbo;
}

// Arborescence des scènes ({ arbo: [{ dossier, scenes: [ids dans l'ordre] }] }) : sous-dossiers en tri manuel
// sous le dossier du scénario, scènes rangées dans l'ordre du récit. Fait une fois par version (réglage
// « arboScenes ») ; une scène créée plus tard (image arrivée après coup) est rangée au chargement suivant.
// Ne supprime ni ne renomme rien.
async function rangerScenes(s, arbo, version, retirer = []) {
  if (!game.user.isGM || !globalThis.Scene) return;
  try {
    const fait = game.settings.get(MOD, "arboScenes") ?? {};
    const deja = (fait[s.cle] ?? 0) >= version;
    const parent = game.folders.find(f => f.type === "Scene" && f.name === s.dossierScenes && !f.folder)
      ?? await Folder.create({ name: s.dossierScenes, type: "Scene", color: "#7a5c1e", sorting: "m" });
    if (parent.sorting !== "m") await parent.update({ sorting: "m" });
    const maj = [], dossiers = [];
    const niveau = async (liste, pere) => {
      for (const [i, d] of liste.entries()) {
        let f = game.folders.find(x => x.type === "Scene" && x.name === d.dossier && x.folder?.id === pere.id);
        if (!f) f = await Folder.create({ name: d.dossier, type: "Scene", folder: pere.id, sorting: "m", sort: (i + 1) * 1000, color: d.couleur ?? null });
        else if (!deja) dossiers.push({ _id: f.id, sort: (i + 1) * 1000, sorting: "m" });
        for (const [j, id] of (d.scenes ?? []).entries()) {
          const sc = game.scenes.get(id); if (!sc) continue;
          const aMoi = sc.getFlag(MOD, "cle") === s.cle;
          // déjà rangé pour cette version : on ne revient que sur nos propres scènes restées hors de l'arborescence
          if (deja && (!aMoi || sc.folder?.id !== parent.id)) continue;
          if (sc.folder?.id !== f.id || sc.sort !== (j + 1) * 1000) maj.push({ _id: id, folder: f.id, sort: (j + 1) * 1000 });
        }
        if (d.sous?.length) await niveau(d.sous, f);
      }
    };
    await niveau(arbo, parent);
    if (dossiers.length) await Folder.updateDocuments(dossiers);
    if (maj.length) await Scene.updateDocuments(maj);
    // Anciens dossiers de l'arborescence devenus vides (ex. « 🗺️ Cartes (MJ) ») : retirés, seulement s'ils sont vides
    if (!deja && retirer?.length) {
      const sous = (f) => game.folders.filter(x => x.type === "Scene" && x.folder?.id === f.id);
      const vide = (f) => !game.scenes.some(sc => sc.folder?.id === f.id) && sous(f).every(vide);
      const aRetirer = game.folders.filter(f => f.type === "Scene" && retirer.includes(f.name) && f.id !== parent.id
        && (() => { let x = f.folder; while (x) { if (x.id === parent.id) return true; x = x.folder; } return false; })() && vide(f));
      if (aRetirer.length) { try { await Folder.deleteDocuments(aRetirer.map(f => f.id)); } catch (e) { console.warn(`${MOD} | dossiers vides`, e); } }
    }
    if (!deja) {
      await game.settings.set(MOD, "arboScenes", { ...fait, [s.cle]: version });
      if (maj.length) ui.notifications.info(`${s.nom} : ${maj.length} scène(s) rangée(s) par acte dans « ${s.dossierScenes} ».`);
    }
  } catch (e) { console.warn(`${MOD} | rangement des scènes`, e); }
}

// Les épingles automatiques des scènes illustrées sont de nouveau visibles (24/12, demande de Jérémy) : petites épingles
// colorées (epingles.js), à déplacer où l'on veut. L'icône 📖 de torg-scene-bulle reste en plus.
// Épingles du scénario façon Fantasy Grounds ({ epingles: [{ id, scene, xy: [fx, fy] (fraction de l'image), type, texte,
// page?, acteur?, son? }] }) : posées une seule fois chacune (flag « epingle »), jamais déplacées ensuite.
// Quand une scène reçoit ses épingles, les anciennes épingles automatiques (gros livres) sont retirées.
// Les scènes qui ont leurs épingles de scénario n'ont plus les épingles « livre » ; les autres les gardent.
function sansEpingles(json) {
  const avec = new Set((json?.epingles ?? []).map(e => e.scene));
  return (json?.liensScenes ?? []).filter(l => !avec.has(l.scene));
}
async function poserEpingles(s, liste) {
  if (!game.user.isGM || !liste?.length) return;
  const j = game.journal.find(x => x.getFlag(MOD, "cle") === s.cle); if (!j) return;
  let n = 0;
  const parScene = new Map(); for (const e of liste) { if (!parScene.has(e.scene)) parScene.set(e.scene, []); parScene.get(e.scene).push(e); }
  for (const [sid, eps] of parScene) {
    const sc = game.scenes.get(sid); if (!sc) continue;
    const d = sc.dimensions ?? {}; const W = d.sceneWidth ?? sc.width, H = d.sceneHeight ?? sc.height, X0 = d.sceneX ?? 0, Y0 = d.sceneY ?? 0;
    // Une épingle déjà posée une fois n'est jamais reposée, même si le MJ l'a supprimée.
    const deja = new Set([...(sc.getFlag(MOD, "epinglesPosees") ?? []), ...sc.notes.map(no => no.getFlag(MOD, "epingle")).filter(Boolean)]);
    // Les épingles déjà posées gardent leur place ; seul leur lien de page est recollé par son nom (le journal a pu être refait).
    const maj = [];
    for (const no of sc.notes) {
      const e = eps.find(x => x.id === no.getFlag(MOD, "epingle")); if (!e?.page) continue;
      const pg = j.pages.find(p => p.name === e.page);
      if (pg && (no.entryId !== j.id || no.pageId !== pg.id)) maj.push({ _id: no.id, entryId: j.id, pageId: pg.id });
    }
    if (maj.length) { try { await sc.updateEmbeddedDocuments("Note", maj); } catch (err) { console.warn(`${MOD} | liens d'épingles de ${sc.name}`, err); } }
    const nouvelles = [];
    for (const e of eps) {
      if (deja.has(e.id)) continue;
      const pg = e.page ? j.pages.find(p => p.name === e.page) : null;
      nouvelles.push({ entryId: j.id, pageId: pg?.id ?? null, x: Math.round(X0 + e.xy[0] * W), y: Math.round(Y0 + e.xy[1] * H), text: e.texte,
        textAnchor: CONST.TEXT_ANCHOR_POINTS.BOTTOM,
        flags: { [MOD]: { epingle: e.id, type: e.type, page: e.page ?? null, acteur: e.acteur ?? null, son: e.son ?? null } } });
    }
    if (!nouvelles.length) continue;
    try {
      await sc.createEmbeddedDocuments("Note", nouvelles); n += nouvelles.length;
      await sc.setFlag(MOD, "epinglesPosees", [...deja, ...nouvelles.map(x => x.flags[MOD].epingle)]);
      const vieilles = sc.notes.filter(no => no.getFlag(MOD, "auto")).map(no => no.id);
      if (vieilles.length) await sc.deleteEmbeddedDocuments("Note", vieilles);
    } catch (e) { console.warn(`${MOD} | épingles de ${sc.name}`, e); }
  }
  if (n) ui.notifications.info(`${s.nom} : ${n} épingle(s) posée(s) sur les scènes (MJ seul). Double-clic : page, fiche ou son (2e double-clic : pause, Maj + double-clic : arrêt).`);
}

// Liens scène → journal ({ liensScenes: [{ scene, pages: [noms] }] }) : sur chaque scène créée par le module,
// une épingle « Narration » (note de carte native, MJ seul) par page qui décrit l'image, empilées sur le bord gauche.
// Clic : ouvre le journal sur la bonne page, on navigue ensuite normalement. Jamais en double ; une épingle déplacée reste où on l'a mise.
async function lierScenes(s, liens) {
  if (!game.user.isGM) return;
  const j = game.journal.find(x => x.getFlag(MOD, "cle") === s.cle); if (!j) return;
  let n = 0;
  for (const l of liens ?? []) {
    const sc = game.scenes.get(l.scene); if (!sc || sc.getFlag(MOD, "cle") !== s.cle) continue;
    const g = sc.grid?.size || 100, ox = Math.ceil((sc.width * (sc.padding ?? 0)) / g) * g, oy = Math.ceil((sc.height * (sc.padding ?? 0)) / g) * g;
    const taille = Math.max(56, Math.round(Math.min(sc.width, sc.height) / 11));
    const nouvelles = [];
    for (const [i, nom] of (l.pages ?? []).entries()) {
      const pg = j.pages.find(p => p.name === nom); if (!pg) continue;
      // Bord gauche, à partir du tiers de la hauteur : le coin haut-gauche est caché par les outils et la carte en fenêtre
      const px = ox + Math.round(Math.max(taille, sc.width * 0.06)), py = oy + Math.round(sc.height * 0.3 + i * taille * 1.7);
      const deja = sc.notes.find(no => no.getFlag(MOD, "auto") === nom);
      if (deja) {
        const maj = {};
        if (deja.pageId !== pg.id || deja.entryId !== j.id) Object.assign(maj, { entryId: j.id, pageId: pg.id });   // journal refait : la page a changé d'identifiant
        if (!deja.getFlag(MOD, "v2")) Object.assign(maj, { x: px, y: py, iconSize: taille, [`flags.${MOD}.v2`]: true });   // 1re version posée dans le coin : on la sort de là une fois
        if (Object.keys(maj).length) await deja.update(maj);
        continue;
      }
      nouvelles.push({ entryId: j.id, pageId: pg.id, x: px, y: py,
        text: `📖 ${nom.replace(/\s*[🗺️🖼️\uFE0F]+/gu, "").trim()}`, texture: { src: "icons/svg/book.svg", tint: "#d4a937" },
        iconSize: taille, fontSize: Math.max(18, Math.round(taille * 0.45)), textAnchor: CONST.TEXT_ANCHOR_POINTS.RIGHT,
        flags: { [MOD]: { type: "narration", auto: nom, v2: true } } });
    }
    if (nouvelles.length) { try { await sc.createEmbeddedDocuments("Note", nouvelles); n += nouvelles.length; } catch (e) { console.warn(`${MOD} | épingles de ${sc.name}`, e); } }
  }
  if (n) {
    ui.notifications.info(`${s.nom} : ${n} lien(s) vers le journal posé(s) sur les scènes illustrées (icône 📖 en haut de la carte, pour le MJ seul).`);
    try { if (!game.settings.get("core", "notesDisplayToggle")) await game.settings.set("core", "notesDisplayToggle", true); } catch (e) {}
  }
}

async function dossier(nom) {
  return game.folders.find(f => f.type === "JournalEntry" && f.name === nom)
      ?? await Folder.create({ name: nom, type: "JournalEntry", color: "#7a5c1e" });
}

// Lit le fichier du scénario. La synchronisation Google Drive renomme parfois un fichier en « nom (1).json » :
// on accepte ces copies renommées et, s'il y en a plusieurs, on garde celle dont la « version » est la plus haute.
async function lireFichier(s) { return lireDonnee(s.fichier); }
async function lireDonnee(fichier) {
  const s = { fichier };
  const morceaux = s.fichier.split("/"), nomFichier = morceaux.pop();
  const ext = nomFichier.split(".").pop(), base = nomFichier.slice(0, -(ext.length + 1));
  const dossier = ["torg-donnees", ...morceaux].join("/");
  const candidats = new Set([`torg-donnees/${s.fichier}`, `modules/${MOD}/${s.fichier}`]);
  try {
    const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
    const r = await FP.browse("data", dossier);
    for (const f of r?.files ?? []) {
      const nom = decodeURIComponent(f.split("/").pop());
      if (!nom.startsWith(base) || !nom.endsWith(`.${ext}`)) continue;
      const reste = nom.slice(base.length, nom.length - ext.length - 1);
      if (reste === "" || /^ \(\d+\)$/.test(reste)) candidats.add(f);
    }
  } catch (e) { console.warn(`${MOD} | lecture du dossier ${dossier}`, e); }
  let meilleur = null;
  for (const c of candidats) {
    try {
      const r = await fetch(c, { cache: "no-store" }); if (!r.ok) continue;
      const texte = await r.text();
      let v = 0;
      if (ext === "json") { try { v = Number(JSON.parse(texte).version) || 0; } catch (e) { console.warn(`${MOD} | ${c} illisible`, e); continue; } }
      if (!meilleur || v > meilleur.v) meilleur = { texte, v, c };
    } catch (e) {}
  }
  if (meilleur && decodeURIComponent(meilleur.c) !== `torg-donnees/${s.fichier}`)
    console.warn(`${MOD} | ${s.fichier} lu depuis « ${decodeURIComponent(meilleur.c)} » (copie renommée par la synchronisation)`);
  return meilleur?.texte;
}

// Corrections des fiches de menaces décrites dans le fichier du scénario (« fiches ») : chaque fiche est corrigée une
// seule fois par version (étiquette sur l'acteur). Un objet trouvé reçoit ses changements ; un objet absent est pris
// dans un compendium d'objets (« chercher » = nom, expression régulière), sinon créé d'après « creer ».
async function depuisCompendium(motif, type, nom = null) {
  const re = new RegExp(motif, "i");
  const trouve = await depuisPacksObjets(re, type);
  return trouve ?? await depuisArchetypes(re, type, nom);
}
// Objet pris dans les archétypes des compendiums d'acteurs (le système n'a pas de compendium d'objets : ses miracles,
// sorts et équipements sont rangés dans les archétypes). Compendiums français d'abord, nom exact avant le motif ;
// les archétypes sont chargés une seule fois par passage de corrigerFiches (_archetypesEnMemoire).
let _archetypesEnMemoire = null;
async function archetypes() {
  const packs = game.packs.filter(p => p.documentName === "Actor")
    .sort((x, y) => Number(/-fr$/i.test(y.metadata?.name ?? "")) - Number(/-fr$/i.test(x.metadata?.name ?? "")));
  const liste = [];
  for (const pack of packs) {
    let docs = _archetypesEnMemoire?.get(pack.collection);
    if (!docs) {
      try { docs = await pack.getDocuments(); } catch (err) { console.warn(`${MOD} | compendium ${pack.collection} illisible`, err); docs = []; }
      _archetypesEnMemoire?.set(pack.collection, docs);
    }
    liste.push(...docs);
  }
  return liste;
}
async function depuisArchetypes(re, type, nom) {
  const docs = await archetypes();
  const bonType = (i) => !type || i.type === type;
  let it = null;
  if (nom) for (const d of docs) { it = d.items?.find(i => i.name === nom && bonType(i)); if (it) break; }
  if (!it) for (const d of docs) { it = d.items?.find(i => re.test(i.name) && bonType(i)); if (it) break; }
  if (!it) return null;
  const o = it.toObject(); delete o._id; delete o.ownership;
  foundry.utils.setProperty(o, "_stats.compendiumSource", it.uuid);
  return o;
}
async function depuisPacksObjets(re, type) {
  for (const pack of game.packs.filter(p => p.documentName === "Item")) {
    try {
      const e = (await pack.getIndex()).find(x => re.test(x.name) && (!type || !x.type || x.type === type));
      if (!e) continue;
      const doc = await pack.getDocument(e._id);
      if (!doc || (type && doc.type !== type)) continue;
      const o = game.items?.fromCompendium ? game.items.fromCompendium(doc) : doc.toObject();
      delete o._id; return o;
    } catch (err) { console.warn(`${MOD} | compendium ${pack.collection} illisible`, err); }
  }
  return null;
}
async function corrigerFiches(s, fiches) {
  if (!game.user.isGM || !fiches?.acteurs) return;
  _archetypesEnMemoire = new Map();
  try { await corrigerFichesSuite(s, fiches); } finally { _archetypesEnMemoire = null; }
}
async function corrigerFichesSuite(s, fiches) {
  const v = Number(fiches.version) || 1, faites = [];
  for (const f of fiches.acteurs) {
    const actor = game.actors.get(f.id) ?? game.actors.getName(f.nom);
    if (!actor) { console.warn(`${MOD} | fiche ${f.nom} absente : correction remise au prochain chargement`); continue; }
    const vf = Number(f.version) || v;   // version propre à chaque fiche : une fiche déjà corrigée n'est pas rejouée
    if ((actor.getFlag(MOD, "fiches") ?? 0) >= vf) continue;
    try {
      for (const o of f.objets ?? []) {
        const re = o.chercher ? new RegExp(o.chercher, "i") : null;
        const it = actor.items.find(i => i.name === o.nom) ?? (re ? actor.items.find(i => re.test(i.name)) : null);
        if (it) { if (o.maj) await it.update(o.maj); continue; }
        let data = o.chercher ? await depuisCompendium(o.chercher, o.creer?.type, o.nom) : null;
        if (data) data.name = o.nom; else if (o.creer) data = foundry.utils.deepClone(o.creer);
        if (!data) continue;
        if (o.maj) for (const [k, val] of Object.entries(o.maj)) foundry.utils.setProperty(data, k, val);
        await actor.createEmbeddedDocuments("Item", [data]);
      }
      // Objets à retirer de la fiche (« retirer » : nom exact ou motif)
      for (const r of f.retirer ?? []) {
        const re = r.chercher ? new RegExp(r.chercher, "i") : null;
        const ids = actor.items.filter(i => i.name === r.nom || (re && re.test(i.name))).map(i => i.id);
        if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
      }
      // Valeurs de la fiche elle-même (« maj » : chemin → valeur, ex. une compétence)
      if (f.maj && Object.keys(f.maj).length) await actor.update(f.maj);
      // Personnalité du vilain (texte du journal) en tête de la description de la fiche, remplacée à chaque version
      if (f.personnalite) {
        const desc = String(actor.system?.details?.description ?? "").replace(/<div class="ts-perso"[^>]*>[\s\S]*?<\/div>(<!--ts-perso-->)?/g, "");
        await actor.update({ "system.details.description": `<div class="ts-perso">${f.personnalite}</div>` + desc });
      }
      await actor.setFlag(MOD, "fiches", vf);
      faites.push(actor.name);
    } catch (e) { console.error(`${MOD} | correction de ${f.nom}`, e); ui.notifications.error(`Correction de la fiche « ${f.nom} » impossible (voir la console F12).`); }
  }
  if (faites.length) ui.notifications.info(`Fiches corrigées : ${faites.join(", ")}.`);
}

// Cosm et type de zone de chaque scène du scénario (« cosm », « zone », « cosm2 » dans le fichier) : sans cosm, le système
// ne déclenche aucune Contradiction. Appliqué quand la valeur du fichier change ; un réglage fait à la main par le MJ
// (différent de « aucun » et de la dernière valeur posée par le module) n'est jamais écrasé.
async function reglerCosms(liste) {
  if (!game.user.isGM) return;
  const faits = [];
  for (const sc of liste ?? []) {
    if (!sc.cosm) continue;
    const scene = game.scenes.get(sc.id); if (!scene) continue;
    const zone = sc.zone ?? "pure", cosm2 = sc.cosm2 ?? "none", cle = `${sc.cosm}/${zone}/${cosm2}`;
    const avant = scene.getFlag(MOD, "cosm");
    const t = scene.flags?.torgeternity ?? {};
    const sansCosm = (t.cosm ?? "none") === "none";   // « aucun » : axiomes à 0, tout objet serait en Contradiction
    if (avant === cle && !sansCosm) continue;
    const actuel = `${t.cosm ?? "none"}/${t.zone ?? "pure"}/${t.cosm2 ?? "none"}`;
    if (!sansCosm && actuel !== avant) {   // réglé à la main : on n'y touche pas
      console.log(`${MOD} | ${scene.name} : cosm réglé à la main (${actuel}), laissé tel quel`);
      await scene.setFlag(MOD, "cosm", cle); continue;
    }
    const getAx = CONFIG.Scene?.documentClass?.getAxioms;
    const axioms = typeof getAx === "function" ? getAx(sc.cosm, cosm2, zone) : (CONFIG.torgeternity?.axiomByCosm?.[sc.cosm] ?? null);
    const maj = { "flags.torgeternity.cosm": sc.cosm, "flags.torgeternity.zone": zone, "flags.torgeternity.cosm2": cosm2, [`flags.${MOD}.cosm`]: cle };
    if (axioms) maj["flags.torgeternity.axioms"] = axioms;
    try { await scene.update(maj); faits.push(scene.name); } catch (e) { console.warn(`${MOD} | cosm de ${scene.name}`, e); }
  }
  if (faits.length) ui.notifications.info(`Cosm et zone réglés sur ${faits.length} scène(s) : ${faits.join(", ")}.`);
}

async function installer(s) {
  const html = await lireFichier(s);
  if (!html) { console.warn(`${MOD} | ${s.fichier} introuvable (dossier torg-donnees)`); return; }
  const json = s.fichier.endsWith(".json") ? JSON.parse(html) : null;
  if (json?.scenes) await creerScenes(s, json.scenes);
  if (json?.arbo) await rangerScenes(s, completerArbo(json), Number(json.arboVersion) || 1, json.arboRetirer);
  if (json?.importer) await importerActeurs(json.importer);
  if (json?.pnj) await creerPnj(s, json.pnj);
  if (json?.scenes) await reglerCosms(json.scenes);
  if (json?.portraits) await appliquerPortraits(json.portraits);
  if (json?.fiches) await corrigerFiches(s, json.fiches);
  // La version du fichier (si elle y est) passe devant celle du code : un fichier arrivé après la mise à jour du module est quand même installé
  const version = Math.max(s.version, Number(json?.version) || 0);
  const existant = game.journal.find(j => j.getFlag(MOD, "cle") === s.cle);
  if (existant && (existant.getFlag(MOD, "version") ?? 0) >= version) { if (json?.liensScenes) await lierScenes(s, sansEpingles(json)); if (json?.scenes) await poserCartes(s, json.scenes); if (json?.epingles) await poserEpingles(s, json.epingles); return; }
  let donnees = json ? pagesJSON(json) : pages(html);
  if (s.joueurs) donnees = droitsPages(donnees);
  if (existant) {
    // Nouvelle version : on remplace les pages, le journal (et ses liens) reste le même
    // Les pages cochées « terminée » le restent après la mise à jour du journal (repérées par leur nom)
    const finies = new Set(existant.pages.filter(p => p.getFlag(MOD, "finie")).map(p => p.name));
    for (const d of donnees) if (finies.has(d.name)) foundry.utils.setProperty(d, `flags.${MOD}.finie`, true);
    await existant.deleteEmbeddedDocuments("JournalEntryPage", existant.pages.map(p => p.id));
    await existant.createEmbeddedDocuments("JournalEntryPage", donnees);
    await existant.update({ [`flags.${MOD}.version`]: version });
    ui.notifications.info(`${s.nom} : journal mis à jour.`);
  } else {
    const f = await dossier(s.dossier);
    await JournalEntry.create({ name: s.nom, folder: f.id, pages: donnees,
      ownership: { default: s.joueurs ? CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER : CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
      flags: { [MOD]: { cle: s.cle, version } } });
    ui.notifications.info(`${s.nom} : journal créé dans le dossier « ${s.dossier} ».`);
  }
  if (json?.liensScenes) await lierScenes(s, sansEpingles(json));   // les épingles du scénario remplacent les gros livres
  // Cartes posées après le journal : les épingles des passages secrets pointent vers les pages à jour
  if (json?.scenes) await poserCartes(s, json.scenes);
  if (json?.epingles) await poserEpingles(s, json.epingles);
}

Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const gms = game.users.filter(u => u.isGM && u.active).sort((a, b) => a.id.localeCompare(b.id));
  if (gms[0]?.id !== game.user.id) return;
  for (const s of SCENARIOS) { try { await installer(s); if (game.journal.find(j => j.getFlag(MOD, "cle") === s.cle && (j.getFlag(MOD, "version") ?? 0) >= s.version)) await archiver(s); } catch (e) { console.error(`${MOD} | ${s.nom}`, e); } }
  await majDroitsAccroches();   // journaux déjà installés : droits des pages remis à jour
});

// Réglages : thème des journaux, épingles depuis le texte
Hooks.once("init", () => {
  game.settings.register(MOD, "arboScenes", { scope: "world", config: false, type: Object, default: {} });
  game.settings.register(MOD, "themeJournal", {
    name: "Thème Torg des journaux", hint: "Fond bleu nuit et or, pages en parchemin, liste de droite assortie (Monk's Enhanced Journal compris).",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: (v) => document.body.classList.toggle("te-theme-journal", v)
  });
  game.settings.register(MOD, "epingles", {
    name: "Épingles depuis un texte sélectionné", hint: "MJ : sélectionne un texte dans un journal → bouton « 📌 Épingle » → choisis le type → clique sur la carte.",
    scope: "client", config: true, type: Boolean, default: true
  });
});
Hooks.once("ready", () => document.body.classList.toggle("te-theme-journal", game.settings.get(MOD, "themeJournal")));


/* ===== Page « PNJ et véhicules » du scénario, tenue à jour toute seule =====
   Les acteurs vivent forcément dans l'onglet Acteurs ; le journal du scénario a une page qui les liste
   (portrait + lien cliquable / glissable sur la carte), d'après le dossier d'acteurs du même nom. */
const normN = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function acteursDuScenario(nom) {
  const prefixe = normN(nom.split(" (")[0]);
  const dossiers = game.folders.filter(f => f.type === "Actor" && normN(f.name).startsWith(prefixe.split(" ").slice(0, 2).join(" ")));
  const tous = new Set();
  const parcourir = (f) => { f.contents.forEach(a => tous.add(a)); f.children?.forEach(c => parcourir(c.folder ?? c)); };
  dossiers.forEach(parcourir);
  return [...tous];
}
async function pagePNJ(s) {
  const j = game.journal.find(x => x.getFlag(MOD, "cle") === s.cle);
  if (!j) return;
  // Seulement les PNJ du scénario : ceux créés par son module, sinon ceux de son dossier
  let acteurs = s.module ? game.actors.filter(a => a.flags?.[s.module]) : [];
  if (!acteurs.length) acteurs = acteursDuScenario(s.nom);
  const pretires = (s.pretires ?? []).length
    ? game.actors.filter(a => a.type === "stormknight" && !a.getFlag?.("torg-etats", "copiePerso") && s.pretires.some(n => normN(a.name).includes(normN(n))))
    : [];
  if (!acteurs.length && !pretires.length) return;
  const groupe = (titre, liste) => liste.length ? `<h2>${titre}</h2><table class="te-pnj-table">${liste.sort((a, b) => a.name.localeCompare(b.name)).map(a =>
    `<tr><td><img src="${a.prototypeToken?.texture?.src || a.img}"></td><td>@UUID[${a.uuid}]{${a.name}}</td></tr>`).join("")}</table>` : "";
  const html = `<p>Les personnages et véhicules du scénario, tenus à jour tout seuls. <b>Clic</b> sur un nom : sa fiche. <b>Glisser</b> un nom sur la carte : son jeton.</p>`
    + groupe("Pré-tirés", pretires)
    + groupe("Menaces et PNJ", acteurs.filter(a => a.type === "threat"))
    + groupe("Véhicules", acteurs.filter(a => a.type === "vehicle"))
    + groupe("Autres", acteurs.filter(a => !["threat", "vehicle"].includes(a.type) && !pretires.includes(a)));
  const p = j.pages.find(x => x.getFlag(MOD, "pnj"));
  if (p) { if (p.text?.content !== html) await p.update({ "text.content": html }); }
  else await j.createEmbeddedDocuments("JournalEntryPage", [{ name: "PNJ et véhicules", type: "text", sort: 99999999, text: { content: html, format: 1 }, flags: { [MOD]: { pnj: true } } }]);
}
let minuterie = null;
function majPNJ() {
  if (!game.user.isGM) return;
  clearTimeout(minuterie);
  minuterie = setTimeout(async () => { for (const s of SCENARIOS) { try { await pagePNJ(s); } catch (e) { console.warn(`${MOD} | PNJ`, e); } } }, 1500);
}
Hooks.once("ready", () => setTimeout(majPNJ, 4000));
Hooks.on("createActor", majPNJ); Hooks.on("deleteActor", majPNJ);
Hooks.on("updateActor", (a, chg) => { if ("name" in chg || "folder" in chg || "img" in chg) majPNJ(); });

// Revenir à l'ancienne carte d'une scène remplacée (console F12 : TorgScenarios.annulerRemplacement("junS000000000013"))
globalThis.TorgScenarios = { ...(globalThis.TorgScenarios ?? {}), annulerRemplacement };

// Pré-tirés des scénarios installés (journal du scénario présent dans le monde), pour la fenêtre « Choisis ton héros »
// de torg-etats. Côté MJ seulement (le journal du MJ est invisible des joueurs : chez eux la liste est vide).
function pretiresInstalles() {
  return SCENARIOS.filter(s => s.pretires?.length && game.journal.some(j => j.getFlag(MOD, "cle") === s.cle))
    .map(s => ({ cle: s.cle, nom: s.nom, noms: [...s.pretires] }));
}
// Page « Ton accroche » d'un pré-tiré (même rapprochement nom ↔ page que pour les droits des pages), ou null
function accrochePour(acteur) {
  const nom = cleNom(acteur?.name); if (!nom) return null;
  for (const s of SCENARIOS.filter(x => x.joueurs)) {
    const j = game.journal.find(x => x.getFlag(MOD, "cle") === s.cle); if (!j) continue;
    const p = j.pages.find(x => { const pj = x.getFlag(MOD, "pj"); return pj && nom.includes(aliasPJ(pj)); });
    if (p) return p;
  }
  return null;
}
globalThis.TorgScenarios = { ...(globalThis.TorgScenarios ?? {}), pretires: pretiresInstalles, accrochePour };
