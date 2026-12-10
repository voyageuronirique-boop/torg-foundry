// Torg Scénarios — barre MJ de la scène : 20 petites cases au-dessus de la barre de raccourcis, propres à chaque scène.
// Glisser dedans : page ou journal, menace/acteur, scène, son de playlist, macro, épingle (via le bouton 📌), image.
// Clic : ouvrir / montrer / lancer. Clic droit : retirer. MJ seul.
const MODB = "torg-scenarios";
const NB = 20, PAGES = 5; // 5 pages de 20 = 100 raccourcis par scène
const pageCourante = {}; // par scène, propre à ce client
const CAT = {
  narration: { label: "Narration", couleur: "#d4a937" }, indice: { label: "Indice", couleur: "#2e9d6b" },
  menace: { label: "Menace", couleur: "#c0392b" }, carte: { label: "Carte / scène", couleur: "#3fae4a" },
  son: { label: "Son", couleur: "#3a7bd5" }, image: { label: "Image", couleur: "#9b59b6" },
  perso: { label: "Personnage / objet", couleur: "#e67e22" }, macro: { label: "Macro", couleur: "#8c8c8c" }
};
function categorie(e) {
  if (e.cat && CAT[e.cat]) return e.cat;
  if (e.type === "Scene") return "carte";
  if (e.type === "PlaylistSound" || e.type === "Playlist") return "son";
  if (e.type === "Image" || e.type === "Tile") return "image";
  if (e.type === "Macro") return "macro";
  if (e.type === "Actor") return e.menace ? "menace" : "perso";
  if (e.type === "Item") return "perso";
  return "narration";
}
const ICONES = { JournalEntryPage: "📖", JournalEntry: "📖", Actor: "💀", Scene: "🗺️", PlaylistSound: "🔊", Playlist: "🎵", Macro: "⚡", Note: "📌", Item: "🎒" };

function cases(scene) { const c = scene?.getFlag(MODB, "barre"); return Array.isArray(c) ? [...c] : []; }
async function enregistrer(scene, c) { await scene.setFlag(MODB, "barre", c.slice(0, NB * PAGES)); }

export async function ajouterABarre(entree, scene = canvas?.scene) {
  if (!scene) return ui.notifications.warn("Aucune scène affichée.");
  const c = cases(scene);
  const debut = (pageCourante[scene.id] ?? 0) * NB;
  let i = -1;
  for (let k = 0; k < NB * PAGES; k++) { const j = (debut + k) % (NB * PAGES); if (!c[j]) { i = j; break; } }
  if (i < 0) return ui.notifications.warn("La barre MJ de cette scène est pleine (100 cases).");
  pageCourante[scene.id] = Math.floor(i / NB);
  c[i] = entree;
  await enregistrer(scene, c);
  dessiner();
}
async function actionCase(e) {
  try {
    if (e.extrait && globalThis.TorgLecteur) return globalThis.TorgLecteur.ouvrirExtrait({ titre: e.label, html: e.extrait, uuid: e.uuid });
    const doc = e.uuid ? await fromUuid(e.uuid) : null;
    switch (e.type) {
      case "Note": { const n = doc; if (n?.entry) n.entry.sheet.render(true, { pageId: n.pageId }); if (n) canvas.animatePan({ x: n.x, y: n.y }); break; }
      case "JournalEntryPage": globalThis.TorgLecteur ? globalThis.TorgLecteur.ouvrirLecteur(doc.parent, doc) : doc?.parent?.sheet.render(true, { pageId: doc.id }); break;
      case "JournalEntry": globalThis.TorgLecteur ? globalThis.TorgLecteur.ouvrirLecteur(doc) : doc?.sheet.render(true); break;
      case "Actor":
        if (doc?.type === "threat" && globalThis.TorgCarteMenace) globalThis.TorgCarteMenace(doc);
        else doc?.sheet.render(true);
        break;
      case "Scene": doc?.view(); break;
      case "PlaylistSound": if (doc) doc.playing ? doc.parent.stopSound(doc) : doc.parent.playSound(doc); break;
      case "Playlist": if (doc) doc.playing ? doc.stopAll() : doc.playAll(); break;
      case "Macro": doc?.execute(); break;
      case "Item": doc?.sheet.render(true); break;
      case "Image": case "Tile":
      default: if (e.img) new (foundry.applications?.apps?.ImagePopout ?? globalThis.ImagePopout)({ src: e.img, window: { title: e.label } }).render({ force: true });
    }
  } catch (err) { console.warn(MODB, err); ui.notifications.warn("Raccourci introuvable (supprimé ?) : clic droit pour le retirer."); }
}
const nomFichier = (p) => p ? decodeURIComponent(String(p).split("/").pop()) : "";
async function depuisDrop(data) {
  if (!data?.type) return null;
  // Image glissée depuis l'explorateur de fichiers ou une tuile : on la reconnaît et on l'affiche
  const src = data.texture?.src ?? data.src ?? data.path ?? null;
  if (!data.uuid && src && /\.(webp|png|jpe?g|gif|svg|avif)$/i.test(src)) return { type: "Image", label: nomFichier(src), img: src, fichier: nomFichier(src) };
  const doc = data.uuid ? await fromUuid(data.uuid) : null;
  if (!doc) return null;
  const img = doc.img ?? doc.thumb ?? doc.texture?.src ?? doc.src ?? null;
  const son = doc.path ?? doc.sounds?.contents?.[0]?.path ?? null;
  return {
    type: data.type, uuid: data.uuid, label: doc.name ?? doc.text ?? data.type,
    img: (img && !/\.(mp3|ogg|wav|webm|flac|m4a)$/i.test(img) && !/icons\/svg\/(sound|book)/.test(img)) ? img : null,
    fichier: nomFichier(data.type.startsWith("Playlist") ? son : img),
    menace: doc.documentName === "Actor" && doc.type === "threat"
  };
}
export function dessiner() {
  document.getElementById("te-barre-mj")?.remove();
  if (!game.user.isGM || !game.settings.get(MODB, "barreMJ") || !canvas?.scene) return;
  const scene = canvas.scene, c = cases(scene);
  const page = pageCourante[scene.id] ?? 0;
  const barre = document.createElement("div");
  barre.id = "te-barre-mj";
  const nav = document.createElement("div");
  nav.className = "tbm-nav";
  nav.innerHTML = `<a class="tbm-fl" data-d="-1" data-tooltip="Page précédente">▲</a><span class="tbm-num" data-tooltip="Raccourcis MJ de la scène « ${scene.name} » (page ${page + 1}/${PAGES})">MJ${page + 1}</span><a class="tbm-fl" data-d="1" data-tooltip="Page suivante">▼</a>`;
  nav.querySelectorAll(".tbm-fl").forEach(f => {
    f.addEventListener("click", () => { pageCourante[scene.id] = (page + Number(f.dataset.d) + PAGES) % PAGES; dessiner(); });
    // Survoler une flèche en glissant un raccourci : change de page
    f.addEventListener("dragenter", () => { pageCourante[scene.id] = (page + Number(f.dataset.d) + PAGES) % PAGES; setTimeout(dessiner, 250); });
  });
  barre.appendChild(nav);
  for (let n = 0; n < NB; n++) {
    const i = page * NB + n;
    const e = c[i];
    const d = document.createElement("div");
    d.className = "tbm-case" + (e ? "" : " vide");
    if (e) {
      const cat = CAT[categorie(e)];
      d.style.borderColor = cat.couleur;
      d.style.boxShadow = `inset 0 0 0 2px ${cat.couleur}`;
      if (e.img) { d.style.backgroundImage = `url("${e.img}")`; d.innerHTML = `<span class="tbm-type" style="background:${cat.couleur}">${ICONES[e.type] ?? ""}</span>`; }
      else { d.textContent = String(e.label).match(/^\p{Extended_Pictographic}/u)?.[0] ?? ICONES[e.type] ?? "•"; d.style.background = `${cat.couleur}33`; }
      d.dataset.tooltip = `<b>${cat.label}</b> — ${e.label}${e.fichier && e.fichier !== e.label ? `<br><small>${e.fichier}</small>` : ""}<br><small>clic : ouvrir · clic droit : retirer</small>`;
      d.addEventListener("click", () => actionCase(e));
      // Glisser une case sur une autre : échange de place (et entre pages via les flèches)
      d.draggable = true;
      // une menace / un acteur se glisse aussi sur la carte pour poser un pion (torg-etats)
      d.addEventListener("dragstart", (ev) => {
        d.classList.add("deplace");
        const base = (e.type === "Actor" || e.type === "Macro") && e.uuid ? { type: e.type, uuid: e.uuid } : {};
        ev.dataTransfer.setData("text/plain", JSON.stringify({ ...base, teBarre: i, scene: scene.id }));
      });
      d.addEventListener("dragend", () => d.classList.remove("deplace"));
      d.addEventListener("contextmenu", async (ev) => { ev.preventDefault(); const cc = cases(scene); cc[i] = null; await enregistrer(scene, cc); dessiner(); });
    } else d.dataset.tooltip = "Case libre : glisse un journal, une menace, une scène, un son, une image, une macro…";
    d.addEventListener("dragover", (ev) => { ev.preventDefault(); d.classList.add("survol"); });
    d.addEventListener("dragleave", () => d.classList.remove("survol"));
    d.addEventListener("drop", async (ev) => {
      ev.preventDefault(); d.classList.remove("survol");
      let data; try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch (e) { return; }
      if (Number.isInteger(data?.teBarre) && data.scene === scene.id) {
        const cc = cases(scene); const tmp = cc[i] ?? null; cc[i] = cc[data.teBarre] ?? null; cc[data.teBarre] = tmp;
        await enregistrer(scene, cc); return dessiner();
      }
      const entree = await depuisDrop(data);
      if (!entree) return ui.notifications.warn("Ce type d'élément ne peut pas aller dans la barre MJ.");
      const cc = cases(scene); cc[i] = entree; await enregistrer(scene, cc); dessiner();
    });
    barre.appendChild(d);
  }
  document.body.appendChild(barre);
  placer();
}
function placer() {
  const barre = document.getElementById("te-barre-mj");
  const hb = document.getElementById("hotbar");
  if (!barre) return;
  if (hb) {
    const r = hb.getBoundingClientRect();
    barre.style.left = `${Math.round(r.left + r.width / 2 - barre.offsetWidth / 2)}px`;
    barre.style.top = `${Math.round(r.top - barre.offsetHeight)}px`;
  } else { barre.style.left = "50%"; barre.style.bottom = "80px"; }
}
Hooks.once("init", () => {
  game.settings.register(MODB, "barreMJ", {
    name: "Barre MJ de la scène", hint: "20 petites cases au-dessus de la barre de raccourcis, propres à chaque scène (MJ seul). Glisser pour ajouter, clic droit pour retirer.",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => dessiner()
  });
});
Hooks.on("canvasReady", () => dessiner());
Hooks.on("updateScene", (s, chg) => { if (s.id === canvas?.scene?.id && chg.flags?.[MODB]) dessiner(); });
Hooks.on("renderHotbar", () => setTimeout(placer, 50));
window.addEventListener("resize", () => placer());
