// Torg Scénarios — playlists créées toutes seules à partir de torg-donnees/sons/
//  • sons/<cosm>/…            → playlist « 🎵 <Cosm> – Ambiances » : une seule ambiance à la fois, en boucle.
//  • sons/bruitages/<thème>_… → une playlist par thème (Orage, Foule, Animaux…), chaque son se lance séparément.
// À chaque ouverture du monde, les NOUVEAUX fichiers sont ajoutés. Rien n'est supprimé ni modifié (volume, nom, ordre restent à toi),
// et un son que tu as retiré d'une playlist ne revient pas. Tout refaire : TorgSons.refaire() dans la console F12.
const MOD = "torg-scenarios";
const RACINE = "torg-donnees/sons";
const COSMS = { nil: "Nil", aysle: "Aysle", cyberpapaute: "Cyberpapauté", tharkold: "Tharkold", orrorsh: "Orrorsh", "pan-pacifica": "Pan-Pacifica", "terre-vivante": "Terre Vivante" };
const THEMES = { orage: "⚡ Orage", vent: "🌬️ Vent", foule: "👥 Foule", animal: "🐍 Animaux", vehicule: "🚚 Véhicules", impact: "💥 Impacts", combat: "⚔️ Combat" };
// Noms parlants (sinon le nom du fichier, mis en forme)
const NOMS = {
  "142_Mummys_Tomb": "Tombeau, sombre (Mummy's Tomb)", "284_Oasis_City": "Cité d'oasis, calme (Oasis City)", "307_Sand_Raiders": "Combat : pillards des sables (Sand Raiders)",
  "449_A_Royal_Visit": "Nerveux : visite royale (A Royal Visit)", "466_Drow_Slave_Camp": "Nerveux : camp ennemi (Drow Slave Camp)", "480_Pharaohs_Chamber": "Chambre du Pharaon (Pharaoh's Chamber)",
  "501_Crimson_Haboob": "Mur de sable (Crimson Haboob)", "536_Battle_Cleric": "Combat : grande bataille (Battle Cleric)", "7_The_Desert_Awaits": "Désert, chaleur (The Desert Awaits)",
  "95_Arabesque": "Arabesque, calme", "Mobius_haut-parleur_arabe": "Discours de Möbius (arabe)",
  animal_ane: "Âne", animal_dromadaires_troupeau: "Dromadaires (troupeau)", animal_serpent_sifflement: "Serpent : sifflement", animal_serpents_fosse: "Fosse aux serpents",
  combat_char_tirs: "Tirs de char", combat_char_tirs_lointains: "Tirs de char au loin", foule_bazar: "Bazar", foule_mariage_egyptien: "Mariage égyptien", foule_panique: "Foule en panique", foule_touristes: "Touristes",
  impact_explosion_geante: "Explosion géante", impact_rocher_tombe: "Rocher qui tombe", impact_seisme_effondrement: "Séisme et effondrement",
  orage_avec_pluie_1: "Orage avec pluie 1", orage_avec_pluie_2: "Orage avec pluie 2", orage_eclair_1: "Éclair 1", orage_eclair_2: "Éclair 2", orage_tonnerre_court_1: "Tonnerre court 1", orage_tonnerre_court_2: "Tonnerre court 2",
  orage_tonnerre_epique: "Tonnerre épique", orage_tonnerre_gros: "Gros tonnerre", vehicule_bus_interieur: "Bus (dans le bus)", vehicule_camion_ancien_roule: "Vieux camion qui roule", vehicule_camion_demarre: "Camion qui démarre",
  vehicule_char_chenilles: "Chenilles de char", vehicule_char_roule: "Char qui roule", vent_desert_fort: "Vent fort du désert"
};
const AUDIO = /\.(mp3|ogg|oga|opus|wav|flac|m4a|aac|webm)$/i;
const dec = (p) => { try { return decodeURIComponent(p); } catch (e) { return p; } };
const base = (p) => dec(p).split("/").pop().replace(AUDIO, "");
const maj1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const joli = (b) => maj1(b.replace(/^\d+_/, "").replace(/[_]+/g, " ").trim());

// Un fichier → sa playlist et ses réglages de départ
function classer(dossier, chemin) {
  const b = base(chemin);
  if (dossier === "bruitages") {
    const pre = b.split(/[_-]/)[0].toLowerCase(), theme = THEMES[pre] ? pre : "divers";
    return { cle: `bruitages/${theme}`, titre: THEMES[theme] ?? "🔊 Divers", sort: theme === "divers" ? 99 : 10 + Object.keys(THEMES).indexOf(theme), ambiance: false,
      son: { name: NOMS[b] ?? joli(theme === "divers" ? b : b.slice(pre.length + 1)), path: dec(chemin), volume: 0.6, repeat: theme === "foule" || theme === "vent" } };
  }
  const voix = /discours|haut-parleur|voix/i.test(b);
  // Les voix à part : elles se superposent à l'ambiance au lieu de la couper
  if (voix) return { cle: "voix", titre: "📢 Voix et discours", sort: 2, ambiance: false, son: { name: NOMS[b] ?? joli(b), path: dec(chemin), volume: 0.8, repeat: false } };
  return { cle: dossier, titre: `🎵 ${COSMS[dossier] ?? maj1(dossier)} – Ambiances`, sort: 1, ambiance: true,
    son: { name: NOMS[b] ?? joli(b), path: dec(chemin), volume: 0.5, repeat: true } };
}

async function majSons({ tout = false } = {}) {
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  let racine; try { racine = await FP.browse("data", RACINE); } catch (e) { return 0; }   // pas de dossier sons : rien à faire
  const vus = new Set(tout ? [] : game.settings.get(MOD, "sonsVus") ?? []);
  const deja = new Map();   // chemin → playlist qui le contient déjà (import fait à la main compris)
  for (const p of game.playlists) for (const s of p.sounds) deja.set(dec(s.path ?? ""), p);
  const groupes = new Map(), connus = new Set(vus);
  for (const d of racine.dirs ?? []) {
    const nom = dec(d).split("/").pop().toLowerCase();
    if (nom === "armes") continue;      // sons d'attaque : joués tout seuls par torg-etats
    let r; try { r = await FP.browse("data", d); } catch (e) { continue; }
    for (const f of (r.files ?? []).filter(f => AUDIO.test(dec(f)))) {
      const c = classer(nom, f), g = groupes.get(c.cle) ?? { ...c, sons: [], existante: null };
      groupes.set(c.cle, g);
      const ou = deja.get(c.son.path);
      if (ou) { if (g.ambiance) g.existante ??= ou; }
      else if (!vus.has(c.son.path)) g.sons.push(c.son);
      connus.add(c.son.path);
    }
  }
  let nb = 0, dos = game.folders.find(f => f.type === "Playlist" && f.getFlag(MOD, "sons"));
  for (const g of [...groupes.values()].sort((a, b) => a.sort - b.sort)) {
    if (!g.sons.length) continue;
    const sons = g.sons.sort((a, b) => a.name.localeCompare(b.name, "fr")).map((s, i) => ({ ...s, sort: (i + 1) * 1000, fade: s.repeat ? 1500 : null }));
    const pl = game.playlists.find(p => p.getFlag(MOD, "sons") === g.cle) ?? g.existante;
    if (pl) await pl.createEmbeddedDocuments("PlaylistSound", sons);
    else {
      dos ??= await Folder.create({ name: "Torg – Sons", type: "Playlist", color: "#7a5c1e", sorting: "m", flags: { [MOD]: { sons: true } } });
      await Playlist.create({ name: g.titre, folder: dos.id, sort: g.sort * 1000, sorting: "m",
        mode: g.ambiance ? CONST.PLAYLIST_MODES.SEQUENTIAL : CONST.PLAYLIST_MODES.DISABLED, sounds: sons, flags: { [MOD]: { sons: g.cle } } });
    }
    nb += sons.length;
  }
  if (connus.size !== vus.size || tout) await game.settings.set(MOD, "sonsVus", [...connus]);
  if (nb) ui.notifications.info(`Sons : ${nb} son(s) ajouté(s) aux playlists (onglet 🎵, dossier « Torg – Sons »).`);
  return nb;
}
Hooks.once("init", () => {
  game.settings.register(MOD, "sonsVus", { scope: "world", config: false, type: Array, default: [] });
  game.settings.register(MOD, "sonsAuto", { name: "Playlists automatiques (torg-donnees/sons)",
    hint: "À l'ouverture du monde, range les nouveaux fichiers son dans des playlists, par cosm et par thème. Rien n'est supprimé.", scope: "world", config: true, type: Boolean, default: true });
});
Hooks.once("ready", async () => {
  if (!game.user.isGM || !game.settings.get(MOD, "sonsAuto")) return;
  const gms = game.users.filter(u => u.isGM && u.active).sort((a, b) => a.id.localeCompare(b.id));
  if (gms.length && gms[0].id !== game.user.id) return;      // un seul MJ s'en occupe
  try { await majSons(); } catch (e) { console.error(`${MOD} | playlists`, e); ui.notifications.error("Les playlists n'ont pas pu être créées (détail dans la console F12)."); }
});
globalThis.TorgSons = { mettreAJour: () => majSons(), refaire: () => majSons({ tout: true }) };
