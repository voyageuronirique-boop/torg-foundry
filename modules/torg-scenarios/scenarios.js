// Torg Scénarios : crée / met à jour les journaux de MJ à partir des fichiers du module.
// Un journal par scénario, une page par grande partie (titres <h2>). Seul le MJ les voit.
const MOD = "torg-scenarios";
const SCENARIOS = [
  { cle: "jour-un-nil", fichier: "scenarios/jour-un-nil.html", version: 1,
    nom: "Jour Un – Empire du Nil (version étoffée)", dossier: "Scénarios" }
];

function pages(html) {
  const morceaux = html.split(/(?=<h2[\s>])/i).map(s => s.trim()).filter(Boolean);
  return morceaux.map((m, i) => {
    const t = m.match(/^<h2[^>]*>([\s\S]*?)<\/h2>/i);
    const nom = t ? t[1].replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").trim() : "Présentation";
    return { name: nom, type: "text", sort: (i + 1) * 100000,
             text: { content: t ? m.slice(t[0].length) : m, format: 1 } };
  });
}

async function dossier(nom) {
  return game.folders.find(f => f.type === "JournalEntry" && f.name === nom)
      ?? await Folder.create({ name: nom, type: "JournalEntry", color: "#7a5c1e" });
}

async function installer(s) {
  let html;
  for (const c of [`torg-donnees/${s.fichier}`, `modules/${MOD}/${s.fichier}`]) { try { const r = await fetch(c); if (r.ok) { html = await r.text(); break; } } catch (e) {} }
  if (!html) { console.warn(`${MOD} | ${s.fichier} introuvable (dossier torg-donnees)`); return; }
  const existant = game.journal.find(j => j.getFlag(MOD, "cle") === s.cle);
  if (existant && (existant.getFlag(MOD, "version") ?? 0) >= s.version) return;
  const donnees = pages(html);
  if (existant) {
    // Nouvelle version : on remplace les pages, le journal (et ses liens) reste le même
    await existant.deleteEmbeddedDocuments("JournalEntryPage", existant.pages.map(p => p.id));
    await existant.createEmbeddedDocuments("JournalEntryPage", donnees);
    await existant.update({ [`flags.${MOD}.version`]: s.version });
    ui.notifications.info(`${s.nom} : journal mis à jour.`);
  } else {
    const f = await dossier(s.dossier);
    await JournalEntry.create({ name: s.nom, folder: f.id, pages: donnees,
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
      flags: { [MOD]: { cle: s.cle, version: s.version } } });
    ui.notifications.info(`${s.nom} : journal créé dans le dossier « ${s.dossier} ».`);
  }
}

Hooks.once("ready", async () => {
  if (!game.user.isGM) return;
  const gms = game.users.filter(u => u.isGM && u.active).sort((a, b) => a.id.localeCompare(b.id));
  if (gms[0]?.id !== game.user.id) return;
  for (const s of SCENARIOS) { try { await installer(s); } catch (e) { console.error(`${MOD} | ${s.nom}`, e); } }
});

// Réglages : thème des journaux, épingles depuis le texte
Hooks.once("init", () => {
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
