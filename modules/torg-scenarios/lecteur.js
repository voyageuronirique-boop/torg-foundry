// Torg Scénarios — lecteur de scénario en fenêtres séparées mais liées :
//  • « Sommaire » (à gauche, refermable) : les pages du journal, numérotées ;
//  • « Page » : une seule page, flèches ◀ ▶ et « 3 / 12 » ;
//  • « Extrait » : juste le passage épinglé, avec « Montrer aux joueurs » et « Ouvrir la page ».
const MODL = "torg-scenarios";
const { ApplicationV2 } = foundry.applications.api;
const TE = () => foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
const pagesTriees = (entry) => entry.pages.contents.sort((a, b) => a.sort - b.sort);

class FenetrePage extends ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "te-lecteur-page", classes: ["te-lecteur", "te-lecteur-page"], window: { title: "Page", resizable: true, icon: "fa-solid fa-book-open" }, position: { width: 620, height: 720 } };
  entry = null; index = 0;
  ouvrir(entry, page) { this.entry = entry; const l = pagesTriees(entry); this.index = Math.max(0, l.findIndex(p => p.id === page?.id)); return this.render({ force: true }); }
  async _renderHTML() {
    const l = pagesTriees(this.entry), p = l[this.index];
    const corps = p?.type === "text" ? await TE().enrichHTML(p.text?.content ?? "", { secrets: game.user.isGM, relativeTo: p })
      : p?.type === "image" ? `<img src="${p.src}" style="max-width:100%;border:none">` : `<p><i>Page de type « ${p?.type} » : ouvre-la dans le journal.</i></p>`;
    const d = document.createElement("div");
    d.className = "tl-page"; if (p) d.dataset.pageId = p.id;
    d.innerHTML = `<nav class="tl-nav"><a data-n="-1" data-tooltip="Page précédente">◀</a><span>${this.index + 1} / ${l.length}</span><a data-n="1" data-tooltip="Page suivante">▶</a>
      <a class="tl-sommaire" data-tooltip="Ouvrir le sommaire"><i class="fa-solid fa-list"></i></a>
      <a class="tl-pnj" data-tooltip="PNJ et véhicules du scénario"><i class="fa-solid fa-users"></i></a>
      ${game.user.isGM ? `<a class="tl-prompteur" data-tooltip="Lire au prompteur"><i class="fa-solid fa-scroll"></i></a>` : ""}
      <a class="tl-journal" data-tooltip="Ouvrir dans le journal complet"><i class="fa-solid fa-book"></i></a></nav>
      <h1 class="tl-titre">${p?.name ?? ""}</h1><article class="tl-corps journal-page-content">${corps}</article>`;
    return d;
  }
  _replaceHTML(result, content) {
    content.replaceChildren(result);
    this.window.title.textContent = `${this.entry.name} — ${this.index + 1} / ${this.entry.pages.size}`;
    content.querySelectorAll(".tl-nav [data-n]").forEach(a => a.addEventListener("click", () => {
      const n = pagesTriees(this.entry).length; this.index = (this.index + Number(a.dataset.n) + n) % n; this.render(); sommaire.render();
    }));
    content.querySelector(".tl-pnj")?.addEventListener("click", () => {
      const l = pagesTriees(this.entry); const k = l.findIndex(p => p.getFlag(MODL, "pnj"));
      if (k < 0) return ui.notifications.info("Pas de page « PNJ et véhicules » pour ce journal.");
      this.index = k; this.render(); sommaire.render();
    });
    content.querySelector(".tl-sommaire")?.addEventListener("click", () => sommaire.ouvrir(this.entry));
    content.querySelector(".tl-prompteur")?.addEventListener("click", () => globalThis.TorgPrompteur?.ouvrir({ page: pagesTriees(this.entry)[this.index] }));
    content.querySelector(".tl-journal")?.addEventListener("click", () => this.entry.sheet.render(true, { pageId: pagesTriees(this.entry)[this.index]?.id }));
    content.scrollTop = 0;
  }
}
class FenetreSommaire extends ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "te-lecteur-sommaire", classes: ["te-lecteur", "te-lecteur-sommaire"], window: { title: "Sommaire", resizable: true, icon: "fa-solid fa-list" }, position: { width: 280, height: 520, left: 110, top: 80 } };
  entry = null;
  ouvrir(entry) { this.entry = entry; return this.render({ force: true }); }
  async _renderHTML() {
    const l = pagesTriees(this.entry);
    const actif = page.entry?.id === this.entry.id ? page.index : -1;
    const d = document.createElement("div");
    d.innerHTML = `<ol class="tl-liste">${l.map((p, i) => `<li data-i="${i}" class="${i === actif ? "actif" : ""}"><span class="tl-num">${i + 1}</span>${p.name}</li>`).join("")}</ol>
      <p class="tl-pied">${l.length} page(s) · clic : ouvrir la page</p>`;
    return d;
  }
  _replaceHTML(result, content) {
    content.replaceChildren(result);
    this.window.title.textContent = this.entry.name;
    content.querySelectorAll(".tl-liste li").forEach(li => li.addEventListener("click", () => {
      page.ouvrir(this.entry, pagesTriees(this.entry)[Number(li.dataset.i)]); setTimeout(() => this.render(), 50);
    }));
  }
}
class FenetreExtrait extends ApplicationV2 {
  static DEFAULT_OPTIONS = { classes: ["te-lecteur", "te-lecteur-extrait"], window: { title: "Extrait", resizable: true, icon: "fa-solid fa-thumbtack" }, position: { width: 480, height: "auto" } };
  constructor(donnees, options) { super(options); this.donnees = donnees; }
  async _renderHTML() {
    const { titre, html, uuid } = this.donnees;
    const d = document.createElement("div");
    d.innerHTML = `<article class="tl-corps">${await TE().enrichHTML(html ?? "", { secrets: game.user.isGM })}</article>
      <footer class="tl-actions">
        ${game.user.isGM ? `<button type="button" data-a="montrer"><i class="fa-solid fa-eye"></i> Montrer aux joueurs</button>` : ""}
        ${uuid ? `<button type="button" data-a="page"><i class="fa-solid fa-book-open"></i> Ouvrir la page</button>` : ""}
      </footer>`;
    return d;
  }
  _replaceHTML(result, content) {
    content.replaceChildren(result);
    this.window.title.textContent = this.donnees.titre ?? "Extrait";
    content.querySelector('[data-a="montrer"]')?.addEventListener("click", () => {
      ChatMessage.create({ speaker: { alias: "Narration" }, content: `<div class="te-narration-chat">${this.donnees.html}</div>` });
    });
    content.querySelector('[data-a="page"]')?.addEventListener("click", async () => {
      const p = await fromUuid(this.donnees.uuid);
      if (p?.documentName === "JournalEntryPage") { page.ouvrir(p.parent, p); sommaire.ouvrir(p.parent); }
      else if (p?.documentName === "JournalEntry") { page.ouvrir(p, pagesTriees(p)[0]); sommaire.ouvrir(p); }
    });
  }
}
const page = new FenetrePage(), sommaire = new FenetreSommaire();
export function ouvrirLecteur(entry, p = null) { page.ouvrir(entry, p ?? pagesTriees(entry)[0]); sommaire.ouvrir(entry); }
export function ouvrirExtrait(donnees) { new FenetreExtrait(donnees).render({ force: true }); }
globalThis.TorgLecteur = { ouvrirLecteur, ouvrirExtrait };

// Épingle avec un extrait : le double-clic ouvre juste le passage (pas tout le journal)
Hooks.on("activateNote", (note) => {
  const f = note.document?.getFlag(MODL, "extrait");
  if (!f) return;
  const p = note.document.page ?? note.document.entry;
  ouvrirExtrait({ titre: note.document.text || "Extrait", html: f, uuid: p?.uuid });
  return false;
});
// Bouton « Lecteur » dans la barre de titre des journaux
Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const doc = app.document ?? app.object;
  const entry = doc?.documentName === "JournalEntry" ? doc : doc?.documentName === "JournalEntryPage" ? doc.parent : null;
  if (!entry || !Array.isArray(controls) || controls.some(c => c.action === "teLecteur")) return;
  controls.push({ action: "teLecteur", icon: "fa-solid fa-book-open-reader", label: "Ouvrir en lecteur (sommaire + page)", onClick: () => ouvrirLecteur(entry, doc.documentName === "JournalEntryPage" ? doc : null) });
});
