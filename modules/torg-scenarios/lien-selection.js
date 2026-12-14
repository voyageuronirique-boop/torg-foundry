/* Torg Scénarios — créer un lien vers une fiche (monde ou compendium) depuis un journal, sans rien taper.
   1) Sélectionner un texte dans une page de journal → bouton « 🔗 Lien » (à côté de « 📌 Épingle ») →
      choisir la fiche dans la liste (déjà filtrée sur le texte sélectionné) → le texte devient un lien, enregistré dans la page.
   2) Sur une fiche ouverte (menace, PNJ, véhicule, objet), menu ⋮ → « Copier le lien pour un journal » → Ctrl+V dans un journal.
   (Rappel natif de Foundry : glisser une fiche depuis l'onglet Acteurs ou un compendium dans un journal en édition crée aussi un lien.) */
const MOD_S = "torg-scenarios";
const sansAcc = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const mots = (t) => sansAcc(t).replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(m => m.length > 2 && !["les", "des", "du", "de", "la", "le", "fiche", "maison", "livre"].includes(m));
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let selLien = null;
function boutonLien() {
  let b = document.getElementById("te-bouton-lien");
  if (!b) {
    b = document.createElement("button"); b.id = "te-bouton-lien"; b.type = "button"; b.innerHTML = "🔗 Lien";
    b.dataset.tooltip = "Transformer ce texte en lien vers une fiche (menace, PNJ, véhicule…)";
    b.style.cssText = "position:fixed;z-index:200;display:none;padding:2px 8px;border-radius:6px;background:linear-gradient(#ffe9a6,#d4a937);color:#1a1a2a;border:2px solid #1a1a2a;font-weight:bold;cursor:pointer;width:auto;line-height:20px";
    b.addEventListener("mousedown", (ev) => ev.preventDefault());
    b.addEventListener("click", () => { b.style.display = "none"; if (selLien) choisirFiche(selLien); });
    document.body.appendChild(b);
  }
  return b;
}
function pageSous(noeud) {
  const art = noeud?.closest?.("[data-page-id]"); const pageId = art?.dataset?.pageId;
  const fen = noeud?.closest?.(".application, .app");
  const app = fen ? foundry.applications.instances?.get?.(fen.id) : null;
  const doc = app?.document ?? null;
  let entry = doc?.documentName === "JournalEntryPage" ? doc.parent : (doc?.documentName === "JournalEntry" ? doc : null);
  if (!entry && pageId) entry = game.journal.find(j => j.pages.has(pageId)) ?? null;
  let page = pageId ? entry?.pages.get(pageId) : (doc?.documentName === "JournalEntryPage" ? doc : null);
  if (!page && entry?.pages.size === 1) page = entry.pages.contents[0];
  return page?.type === "text" ? page : null;
}
document.addEventListener("mouseup", (ev) => {
  if (!game.user?.isGM) return;
  setTimeout(() => {
    const b = boutonLien(), sel = window.getSelection(), texte = sel?.toString().replace(/\s+/g, " ").trim();
    if (!texte || texte.length > 80 || !sel.rangeCount) { b.style.display = "none"; return; }
    const noeud = sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
    if (!noeud?.closest?.(".journal-entry-page, .journal-page-content, .monks-enhanced-journal, .sheet.journal-entry") || noeud.closest(".editor.active, .ProseMirror, prose-mirror[open]")) { b.style.display = "none"; return; }
    const page = pageSous(noeud); if (!page) { b.style.display = "none"; return; }
    selLien = { page, texte };
    const r = sel.getRangeAt(0).getBoundingClientRect();
    b.style.left = `${Math.min(window.innerWidth - 90, r.right + 110)}px`;   // à droite du bouton « Épingle »
    b.style.top = `${Math.max(4, r.top - 34)}px`; b.style.display = "block";
  }, 15);
});

async function toutesLesFiches() {
  const l = [];
  for (const a of game.actors) l.push({ nom: a.name, uuid: a.uuid, img: a.prototypeToken?.texture?.src || a.img, ou: "Monde", type: a.type });
  for (const p of game.packs.filter(p => p.documentName === "Actor")) {
    try { const idx = await p.getIndex({ fields: ["img", "type"] }); for (const e of idx) l.push({ nom: e.name, uuid: e.uuid ?? `Compendium.${p.collection}.Actor.${e._id}`, img: e.img, ou: p.metadata.label, type: e.type }); } catch (e) {}
  }
  return l;
}
async function choisirFiche({ page, texte }) {
  const fiches = await toutesLesFiches();
  const filtrer = (q) => { const m = mots(q); if (!m.length) return fiches.slice(0, 40);
    return fiches.map(f => ({ f, s: m.filter(x => sansAcc(f.nom).includes(x)).length })).filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s || (a.f.ou === "Monde" ? -1 : 1) || a.f.nom.localeCompare(b.f.nom)).slice(0, 40).map(x => x.f); };
  const liste = (q) => filtrer(q).map(f => `<label class="te-lien-choix" style="display:flex;align-items:center;gap:6px;padding:2px 4px;cursor:pointer"><input type="radio" name="uuid" value="${f.uuid}"><img src="${f.img || "icons/svg/mystery-man.svg"}" style="width:28px;height:28px;object-fit:cover;border:none"> <b>${esc(f.nom)}</b> <small style="opacity:.7">— ${esc(f.ou)}</small></label>`).join("") || "<p>Aucune fiche trouvée.</p>";
  const uuid = await foundry.applications.api.DialogV2.wait({
    window: { title: `Lien pour « ${texte} »`, icon: "fa-solid fa-link" }, position: { width: 520 },
    content: `<p>Choisis la fiche vers laquelle « <b>${esc(texte)}</b> » doit pointer.</p>
      <input type="text" name="q" value="${esc(texte)}" placeholder="Chercher une fiche…" style="width:100%">
      <div class="te-lien-liste" style="max-height:340px;overflow:auto;margin-top:6px">${liste(texte)}</div>`,
    render: (ev, dlg) => { const el = dlg.element ?? ev?.target?.element; const q = el?.querySelector('input[name="q"]'), box = el?.querySelector(".te-lien-liste");
      q?.addEventListener("input", () => { box.innerHTML = liste(q.value); }); },
    buttons: [{ action: "ok", label: "Créer le lien", icon: "fa-solid fa-link", default: true, callback: (ev, b) => b.form.querySelector('input[name="uuid"]:checked')?.value ?? null },
              { action: "non", label: "Annuler", icon: "fa-solid fa-xmark" }],
    rejectClose: false
  });
  if (!uuid || uuid === "non") return;
  // remplacer la première occurrence du texte dans la page par le lien
  const html = page.text?.content ?? "", lien = `@UUID[${uuid}]{${texte.replace(/[\[\]{}]/g, "")}}`;
  const variantes = [texte, esc(texte), texte.replace(/'/g, "’"), texte.replace(/’/g, "'"), texte.replace(/'/g, "&#39;"), texte.replace(/ /g, "&nbsp;")];
  const v = variantes.find(x => html.includes(x));
  if (!v) return ui.notifications.warn("Texte introuvable tel quel dans la page (il est peut-être coupé par une mise en forme). Sélectionne un morceau plus court.");
  if (html.slice(Math.max(0, html.indexOf(v) - 50), html.indexOf(v)).includes("@UUID[")) return ui.notifications.info("Ce texte est déjà un lien.");
  await page.update({ "text.content": html.replace(v, lien) });
  ui.notifications.info(`« ${texte} » est maintenant un lien.`);
}

/* Menu ⋮ d'une fiche ouverte : copier un lien prêt à coller dans un journal */
Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const d = app.document;
  if (!game.user.isGM || !d || !["Actor", "Item", "JournalEntry", "Scene"].includes(d.documentName) || !Array.isArray(controls) || controls.some(c => c.action === "teCopierLien")) return;
  controls.push({ action: "teCopierLien", icon: "fa-solid fa-link", label: "Copier le lien pour un journal",
    onClick: async () => {
      const t = `@UUID[${d.uuid}]{${d.name}}`;
      try { await navigator.clipboard.writeText(t); ui.notifications.info(`Lien vers « ${d.name} » copié : colle-le dans un journal (Ctrl+V).`); }
      catch (e) { foundry.applications.api.DialogV2.prompt({ window: { title: "Lien à copier" }, content: `<p>Copie ce texte (Ctrl+C) :</p><input type="text" value="${esc(t)}" style="width:100%" readonly onfocus="this.select()">` }); }
    } });
});
