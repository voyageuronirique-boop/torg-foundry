// Torg Scénarios — épingles de scénario : sélectionner un texte dans un journal → « 📌 Épingle » → clic sur la carte.
// L'épingle (note de carte native de Foundry) ouvre la page du journal. Type stocké dans un flag : icône et couleur automatiques.
import { ajouterABarre } from "./barre-mj.js";
import { ouvrirExtrait } from "./lecteur.js";
const MODE = "torg-scenarios";
export const TYPES_EPINGLE = {
  narration: { label: "Narration", icon: "icons/svg/book.svg", tint: "#d4a937" },
  musique:   { label: "Musique",   icon: "icons/svg/sound.svg", tint: "#3a7bd5" },
  menace:    { label: "Menace",    icon: "icons/svg/skull.svg", tint: "#c0392b" },
  indice:    { label: "Indice",    icon: "icons/svg/eye.svg",   tint: "#2e8b57" }
};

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
    const ico = { narration: "📖", musique: "🔊", menace: "💀", indice: "👁" }[res.type];
    return ajouterABarre({ type: page ? "JournalEntryPage" : "JournalEntry", uuid: (page ?? entry).uuid, label: `${ico} ${res.texte}`, img: null, extrait: html, cat: { narration: "narration", musique: "son", menace: "menace", indice: "indice" }[res.type], fichier: `${entry.name}${page ? " › " + page.name : ""}` });
  }
  ui.notifications.info("Clique sur la carte à l'endroit de l'épingle (Échap pour annuler).");
  const pos = await attendreClicCarte();
  if (!pos) return;
  const t = TYPES_EPINGLE[res.type];
  const [note] = await canvas.scene.createEmbeddedDocuments("Note", [{
    entryId: entry.id, pageId: page?.id ?? null, x: Math.round(pos.x), y: Math.round(pos.y),
    text: res.texte, texture: { src: t.icon, tint: t.tint }, iconSize: 40, fontSize: 24,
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
// Une épingle créée à la main avec un type (flag) prend son icône et sa couleur toute seule
Hooks.on("preCreateNote", (note, data) => {
  const t = TYPES_EPINGLE[data?.flags?.[MODE]?.type];
  if (t && !data.texture?.src) note.updateSource({ texture: { src: t.icon, tint: t.tint } });
});
