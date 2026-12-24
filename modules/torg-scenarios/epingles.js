// Torg Scénarios — épingles de scénario : sélectionner un texte dans un journal → « 📌 Épingle » → clic sur la carte.
// L'épingle (note de carte native de Foundry) ouvre la page du journal. Type stocké dans un flag : icône et couleur automatiques.
import { ajouterABarre } from "./barre-mj.js";
import { ouvrirExtrait } from "./lecteur.js";
const MODE = "torg-scenarios";
// Épingles colorées façon Fantasy Grounds (24/12, demande de Jérémy) : une même épingle, teintée selon son type.
// Couleurs réglables dans Paramètres → Torg – Scénarios (« Couleur des épingles : … »).
// 1.36.0 : pointe de la punaise au centre de l'image (là où Foundry ancre la note).
// 1.35.0 : vraie punaise (icones/punaise.svg, fond transparent) ; l'ancienne goutte (epingle.svg) reste dans le module.
export const ICONE_EPINGLE = `modules/${MODE}/icones/punaise.svg`;
export const TYPES_EPINGLE = {
  narration: { label: "Narration", icon: ICONE_EPINGLE, tint: "#2f6fd6" },
  menace:    { label: "Menace", icon: ICONE_EPINGLE, tint: "#d62f2f" },
  musique:   { label: "Musique / déclencheur", icon: ICONE_EPINGLE, tint: "#2f9e4f" },
  piege:     { label: "Piège / danger", icon: ICONE_EPINGLE, tint: "#ef7d22" },
  tresor:    { label: "Trésor / objet / indice", icon: ICONE_EPINGLE, tint: "#e6c12e" },
  secret:    { label: "Passage secret", icon: ICONE_EPINGLE, tint: "#8e44ad" }
};
const ALIAS_TYPES = { lieu: "menace", indice: "tresor" };
const couleur = (type) => { let c = null; try { c = game.settings.get(MODE, `couleur-${type}`); } catch (e) {} c = c?.css ?? (c ? String(c) : null); return /^#[0-9a-f]{6}$/i.test(c ?? "") ? c : TYPES_EPINGLE[type]?.tint; };
// Type d'une note posée par le module (ancienne ou nouvelle) ; null = note de Jérémy sans type : jamais touchée
export function typeDeNote(n) {
  const f = n?.flags?.[MODE] ?? {};
  if (f.son) return "musique";   // une épingle qui porte un son est toujours une épingle Musique (verte)
  if (f.type && TYPES_EPINGLE[f.type]) return f.type;
  if (f.type && ALIAS_TYPES[f.type]) return ALIAS_TYPES[f.type];
  if (f.auto) return "narration";
  if (f.carte) { const src = n.texture?.src ?? ""; return /cave/.test(src) ? "secret" : /target/.test(src) ? "menace" : /padlock/.test(src) ? "tresor" : "narration"; }
  return null;
}
export function styleEpingle(type, scene) {
  const g = scene?.grid?.size || 100;
  // Petite punaise (28 à 40 px selon la grille) : sans le carré noir de Foundry (voir plus bas), elle reste très lisible.
  // 1.36.0 : la pointe est au centre de l'image (ancre de la note) et la punaise n'occupe que la moitié haute : taille doublée.
  return { texture: { src: ICONE_EPINGLE, tint: couleur(type) }, iconSize: Math.max(56, Math.min(80, Math.round(g * 0.8))), fontSize: 18 };
}
// Restyle (et répare le lien) de toutes les notes du module, sur toutes les scènes
export async function rafraichirEpingles() {
  if (!game.user.isGM) return;
  for (const sc of game.scenes) {
    const majs = [];
    for (const n of sc.notes) {
      const type = typeDeNote(n); if (!type) continue;
      const st = styleEpingle(type, sc), f = n.flags?.[MODE] ?? {};
      const m = { _id: n.id };
      const teinte = n.texture?.tint?.css ?? (n.texture?.tint != null ? String(n.texture.tint) : "");
      if (n.texture?.src !== st.texture.src || teinte.toLowerCase() !== String(st.texture.tint).toLowerCase()) m.texture = st.texture;
      if (n.iconSize !== st.iconSize) m.iconSize = st.iconSize;
      if (n.fontSize !== st.fontSize) m.fontSize = st.fontSize;
      if (f.type !== type) m[`flags.${MODE}.type`] = type;
      // lien cassé (journal refait) : on retrouve la page par son nom
      const nom = f.page ?? f.auto ?? null, entry = n.entryId ? game.journal.get(n.entryId) : null;
      if (!nom && !entry) {   // épingle de carte sans page, journal disparu : on la rattache au journal du scénario
        const j = game.journal.find(x => x.getFlag(MODE, "cle") === sc.getFlag(MODE, "cle"));
        if (j) { m.entryId = j.id; m.pageId = null; }
      }
      if (nom && (!entry || (n.pageId && !entry.pages.get(n.pageId)))) {
        const cle = sc.getFlag(MODE, "cle");
        const j = game.journal.find(x => x.getFlag(MODE, "cle") === cle && x.pages.some(p => p.name === nom)) ?? game.journal.find(x => x.pages.some(p => p.name === nom));
        const pg = j?.pages.find(p => p.name === nom);
        if (pg) { m.entryId = j.id; m.pageId = pg.id; }
      }
      if (Object.keys(m).length > 1) majs.push(m);
    }
    if (majs.length) try { await sc.updateEmbeddedDocuments("Note", majs); } catch (e) { console.warn(`${MODE} | épingles de ${sc.name}`, e); }
  }
}
Hooks.once("init", () => {
  for (const [k, t] of Object.entries(TYPES_EPINGLE)) {
    const type = foundry.data?.fields?.ColorField ? new foundry.data.fields.ColorField({ initial: t.tint }) : String;
    game.settings.register(MODE, `couleur-${k}`, { name: `Couleur des épingles : ${t.label}`, scope: "world", config: true, type, default: t.tint,
      onChange: () => rafraichirEpingles() });
  }
});
Hooks.once("ready", () => { if (game.users.activeGM?.isSelf) setTimeout(() => rafraichirEpingles(), 8000); });
// Toute note créée par le module prend l'épingle de son type
Hooks.on("preCreateNote", (note, data) => {
  const type = typeDeNote(data); if (!type) return;
  note.updateSource({ ...styleEpingle(type, note.parent), [`flags.${MODE}.type`]: type });
});

let selection = null; // { entry, page, texte }
function bouton() {
  let b = document.getElementById("te-bouton-epingle");
  if (!b) {
    b = document.createElement("button");
    b.id = "te-bouton-epingle"; b.type = "button";
    b.innerHTML = "📌 Épingle";
    b.dataset.tooltip = "Créer une épingle sur la scène avec ce texte";
    b.addEventListener("mousedown", (ev) => ev.preventDefault()); // garder la sélection
    b.addEventListener("click", () => { b.style.display = "none"; if (selection) creerEpingle(selection); });
    document.body.appendChild(b);
  }
  return b;
}
export function pageDepuis(el) {
  const art = el?.closest?.("[data-page-id]");
  const pageId = art?.dataset?.pageId;
  // Retrouver l'entrée : fenêtre du journal (cœur ou Monk's Enhanced Journal)
  const fen = el?.closest?.(".application, .app");
  const app = fen ? (foundry.applications.instances?.get?.(fen.id) ?? ui.windows?.[fen.dataset?.appid]) : null;
  let doc = app?.document ?? app?.object ?? null;
  let entry = doc?.documentName === "JournalEntryPage" ? doc.parent : (doc?.documentName === "JournalEntry" ? doc : null);
  if (!entry && pageId) entry = game.journal.find(j => j.pages.has(pageId)) ?? null;
  const page = pageId ? entry?.pages.get(pageId) : (doc?.documentName === "JournalEntryPage" ? doc : null);
  return entry ? { entry, page } : null;
}
document.addEventListener("mouseup", (ev) => {
  if (!game.user?.isGM || !game.settings.get(MODE, "epingles")) return;
  setTimeout(() => {
    const sel = window.getSelection();
    const b = bouton();
    const texte = sel?.toString().trim();
    if (!texte || !sel.rangeCount) { b.style.display = "none"; return; }
    const noeud = sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
    if (!noeud?.closest?.(".journal-entry-page, .journal-entry-content, .monks-enhanced-journal, .sheet.journal-entry")) { b.style.display = "none"; return; }
    const cible = pageDepuis(noeud);
    if (!cible) { b.style.display = "none"; return; }
    const frag = document.createElement("div"); frag.appendChild(sel.getRangeAt(0).cloneContents());
    selection = { ...cible, texte: texte.replace(/\s+/g, " ").slice(0, 80), html: frag.innerHTML };
    const r = sel.getRangeAt(0).getBoundingClientRect();
    b.style.left = `${Math.min(window.innerWidth - 120, r.right + 6)}px`;
    b.style.top = `${Math.max(4, r.top - 34)}px`;
    b.style.display = "block";
  }, 10);
});

async function creerEpingle({ entry, page, texte, html }) {
  if (!canvas?.scene) return ui.notifications.warn("Ouvre d'abord la scène où placer l'épingle.");
  const D = foundry.applications.api.DialogV2;
  const choixTypes = Object.entries(TYPES_EPINGLE).map(([k, t], i) =>
    `<label><input type="radio" name="type" value="${k}" ${i === 0 ? "checked" : ""} hidden><img src="${t.icon}" style="filter: drop-shadow(0 0 0 ${t.tint});background:${t.tint};border-radius:50%;padding:4px">${t.label}</label>`).join("");
  const res = await D.wait({
    window: { title: "Nouvelle épingle", icon: "fa-solid fa-thumbtack" },
    content: `<div class="te-types-epingle">${choixTypes}</div>
      <label>Texte de l'épingle <input type="text" name="texte" value="${foundry.utils.escapeHTML?.(texte) ?? texte}"></label>
      <p style="font-size:.9em;opacity:.8">Liée à : <b>${entry.name}</b>${page ? ` › ${page.name}` : ""}. Visible par le MJ seul.</p>`,
    buttons: [
      { action: "ok", label: "Placer sur la carte", icon: "fa-solid fa-location-dot", default: true,
        callback: (ev, btn, dlg) => { const el = dlg.element ?? dlg; return { type: el.querySelector('input[name="type"]:checked')?.value ?? "narration", texte: el.querySelector('input[name="texte"]').value.trim() || texte }; } },
      { action: "barre", label: "Ajouter à la barre MJ", icon: "fa-solid fa-grip",
        callback: (ev, btn, dlg) => { const el = dlg.element ?? dlg; return { barre: true, type: el.querySelector('input[name="type"]:checked')?.value ?? "narration", texte: el.querySelector('input[name="texte"]').value.trim() || texte }; } },
      { action: "non", label: "Annuler" }
    ],
    rejectClose: false
  });
  if (!res || typeof res !== "object") return;
  if (res.barre) {
    const ico = { narration: "📖", musique: "🔊", menace: "💀", piege: "⚠️", tresor: "💰", secret: "🚪" }[res.type] ?? "📌";
    return ajouterABarre({ type: page ? "JournalEntryPage" : "JournalEntry", uuid: (page ?? entry).uuid, label: `${ico} ${res.texte}`, img: null, extrait: html, cat: ({ narration: "narration", musique: "son", menace: "menace", tresor: "indice", piege: "indice" }[res.type] ?? "narration"), fichier: `${entry.name}${page ? " › " + page.name : ""}` });
  }
  ui.notifications.info("Clique sur la carte à l'endroit de l'épingle (Échap pour annuler).");
  const pos = await attendreClicCarte();
  if (!pos) return;
  const t = TYPES_EPINGLE[res.type];
  const [note] = await canvas.scene.createEmbeddedDocuments("Note", [{
    entryId: entry.id, pageId: page?.id ?? null, x: Math.round(pos.x), y: Math.round(pos.y),
    text: res.texte, ...styleEpingle(res.type, canvas.scene),
    global: false, flags: { [MODE]: { type: res.type, extrait: html } }
  }]);
  try { canvas.notes?.activate(); } catch (e) {}
  ui.notifications.info(`Épingle « ${res.texte} » placée (${t.label}).`);
  return note;
}
function attendreClicCarte() {
  return new Promise((resolve) => {
    const fin = (v) => { canvas.stage.off("pointerdown", clic); window.removeEventListener("keydown", echap); resolve(v); };
    const clic = (ev) => { const p = ev.getLocalPosition ? ev.getLocalPosition(canvas.stage) : ev.data?.getLocalPosition(canvas.stage); fin(p ?? null); };
    const echap = (e) => { if (e.key === "Escape") fin(null); };
    canvas.stage.on("pointerdown", clic);
    window.addEventListener("keydown", echap);
  });
}

// Les épingles du module sont pour le MJ seul : un joueur ne les voit jamais (comme avant).
// Le « gros carré » : Foundry dessine chaque note avec une icône de contrôle (ControlIcon) qui a un fond noir
// semi-transparent carré (controlIcon.bg) et, au survol, un cadre carré orange (controlIcon.border).
// Pour nos épingles, on cache les deux : il ne reste que la punaise. Le nom s'affiche toujours au survol.
function sansCarre(note) {
  const ci = note.controlIcon; if (!ci) return;
  for (const g of [ci.bg, ci.border]) { if (!g) continue; g.visible = false; g.alpha = 0; }
}
// 1.36.0 : Foundry peut redessiner l'icône (texture chargée, survol) après notre passage : on recache au dessin
// et à l'image suivante du survol. On ne touche qu'au fond et au cadre : le nom (tooltip) s'affiche toujours.
Hooks.on("drawNote", (note) => { if (typeDeNote(note.document)) { try { sansCarre(note); } catch (e) { /* rien */ } } });
Hooks.on("hoverNote", (note) => {
  if (!typeDeNote(note.document)) return;
  requestAnimationFrame(() => { try { if (!note.destroyed) sansCarre(note); } catch (e) { /* rien */ } });
});
Hooks.on("refreshNote", (note) => {
  const type = typeDeNote(note.document); if (!type) return;
  if (!game.user.isGM) { note.renderable = false; note.visible = false; return; }
  try {
    sansCarre(note);
    const son = note.document.flags?.[MODE]?.son;
    if (son && note.tooltip) {
      const etat = etatSon(son), base = note.document.text ?? "";
      note.tooltip.text = etat === "lecture" ? `▶ ${base}` : etat === "pause" ? `⏸ ${base}` : base;
    }
  } catch (e) { console.warn(`${MODE} | épingle ${note.document?.id}`, e); }
});

// Double-clic façon Fantasy Grounds : une épingle Menace ouvre la fiche ; une épingle Musique fait
// lecture → pause → reprise (là où on s'était arrêté) ; Maj + double-clic arrête le son (retour au début).
// Les autres ouvrent leur page du journal (comportement normal de Foundry).
// 1.36.0 : si le même son est dans plusieurs playlists, on prend d'abord celui qui joue, puis celui en pause, puis le premier.
function trouverSon(nom) {
  const cle = String(nom).toLowerCase(), trouves = [];
  for (const pl of game.playlists) for (const so of pl.sounds) {
    let chemin = String(so.path ?? ""); try { chemin = decodeURIComponent(chemin); } catch { /* nom avec % */ }
    const f = chemin.split("/").pop().replace(/\.[a-z0-9]+$/i, "").toLowerCase();
    if (f === cle || so.name?.toLowerCase() === cle) trouves.push({ pl, so });
  }
  return trouves.find(t => t.so.playing) ?? trouves.find(t => Number(t.so.pausedTime) > 0) ?? trouves[0] ?? null;
}
const misEnPause = new Set();   // uuid des sons mis en pause par une épingle (pour savoir si la reprise a perdu sa position)
// "lecture", "pause" ou "arret"
export function etatSon(nom) {
  const t = trouverSon(nom); if (!t) return "arret";
  if (t.so.playing) return "lecture";
  return Number(t.so.pausedTime) > 0 ? "pause" : "arret";
}
async function jouerSon(nom, { arreter = false } = {}) {
  const t = trouverSon(nom);
  if (!t) return ui.notifications.warn(`Son « ${nom} » introuvable dans les playlists (dossier torg-donnees/sons).`);
  const { pl, so } = t;
  try {
    if (arreter) {
      if (!so.playing && !(Number(so.pausedTime) > 0)) return ui.notifications.info(`🔇 ${so.name} est déjà arrêté.`);
      misEnPause.delete(so.uuid);
      await pl.stopSound(so);
      if (Number(so.pausedTime) > 0) await so.update({ pausedTime: null });   // retour au début
      return ui.notifications.info(`⏹ ${so.name} arrêté (la prochaine lecture repart du début).`);
    }
    if (so.playing) {   // pause : même méthode que le bouton pause des playlists de Foundry
      const pos = Number(so.sound?.currentTime);
      await so.update({ playing: false, pausedTime: Number.isFinite(pos) && pos > 0 ? pos : 0.01 });
      misEnPause.add(so.uuid);
      return ui.notifications.info(`⏸ ${so.name} en pause. Double-clic : reprendre · Maj + double-clic : arrêter.`);
    }
    const reprise = Number(so.pausedTime) > 0;
    if (misEnPause.delete(so.uuid) && !reprise) ui.notifications.warn(`Position de « ${so.name} » perdue (arrêté ailleurs ou monde rechargé) : il repart du début.`);
    if (/ambiance/i.test(pl.name)) for (const autre of pl.sounds) if (autre.playing && autre.id !== so.id) await pl.stopSound(autre);   // une ambiance à la fois
    await pl.playSound(so);
    ui.notifications.info(`${reprise ? "▶ Reprise" : "🎵"} ${so.name}. Double-clic : pause · Maj + double-clic : arrêter.`);
  } catch (e) {
    console.error(`${MODE} | son « ${nom} »`, e);
    ui.notifications.error(`Impossible de piloter le son « ${so.name} » : voir la console (F12).`);
  }
}
// Le ▶ / ⏸ dans le nom des épingles Musique suit l'état du son (même lancé depuis la playlist)
function rafraichirEpinglesSon() {
  if (!game.user?.isGM || !canvas?.ready) return;
  for (const n of canvas.notes?.placeables ?? []) if (n.document.flags?.[MODE]?.son) n.renderFlags.set({ refreshTooltip: true });
}
Hooks.on("updatePlaylistSound", rafraichirEpinglesSon);
Hooks.on("updatePlaylist", rafraichirEpinglesSon);
const majEnfoncee = () => { try { return game.keyboard.isModifierActive(foundry.helpers?.interaction?.KeyboardManager?.MODIFIER_KEYS?.SHIFT ?? "Shift"); } catch { return false; } };
Hooks.on("activateNote", (note, options) => {
  const f = note.document?.flags?.[MODE] ?? {};
  if (f.acteur) {
    const a = game.actors.get(f.acteur) ?? null;
    if (a) { a.sheet.render(true); return false; }
    ui.notifications.warn(`Fiche introuvable pour « ${note.document.text} » : ouverture de la page à la place.`);
  }
  if (f.son) { jouerSon(f.son, { arreter: majEnfoncee() }); return false; }
});
