// Torg Scénarios — barre MJ de la scène : 20 petites cases au-dessus de la barre de raccourcis, propres à chaque scène.
// Glisser dedans : page ou journal, menace/acteur, scène, son de playlist, macro, épingle (via le bouton 📌), image.
// Clic : ouvrir / montrer / lancer. Clic droit : retirer. MJ seul.
const MODB = "torg-scenarios";
const NB = 20;
const ICONES = { JournalEntryPage: "📖", JournalEntry: "📖", Actor: "💀", Scene: "🗺️", PlaylistSound: "🔊", Playlist: "🎵", Macro: "⚡", Note: "📌", Item: "🎒" };

function cases(scene) { const c = scene?.getFlag(MODB, "barre"); return Array.isArray(c) ? [...c] : []; }
async function enregistrer(scene, c) { await scene.setFlag(MODB, "barre", c.slice(0, NB)); }

export async function ajouterABarre(entree, scene = canvas?.scene) {
  if (!scene) return ui.notifications.warn("Aucune scène affichée.");
  const c = cases(scene);
  let i = c.findIndex(x => !x);
  if (i < 0) i = c.length;
  if (i >= NB) return ui.notifications.warn("La barre MJ de cette scène est pleine (20 cases).");
  c[i] = entree;
  await enregistrer(scene, c);
  dessiner();
}
async function actionCase(e) {
  try {
    const doc = e.uuid ? await fromUuid(e.uuid) : null;
    switch (e.type) {
      case "Note": { const n = doc; if (n?.entry) n.entry.sheet.render(true, { pageId: n.pageId }); if (n) canvas.animatePan({ x: n.x, y: n.y }); break; }
      case "JournalEntryPage": doc?.parent?.sheet.render(true, { pageId: doc.id }); break;
      case "JournalEntry": doc?.sheet.render(true); break;
      case "Actor":
        if (doc?.type === "threat" && globalThis.TorgCarteMenace) globalThis.TorgCarteMenace(doc);
        else doc?.sheet.render(true);
        break;
      case "Scene": doc?.view(); break;
      case "PlaylistSound": if (doc) doc.playing ? doc.parent.stopSound(doc) : doc.parent.playSound(doc); break;
      case "Playlist": if (doc) doc.playing ? doc.stopAll() : doc.playAll(); break;
      case "Macro": doc?.execute(); break;
      case "Item": doc?.sheet.render(true); break;
      default: if (e.img) new (foundry.applications?.apps?.ImagePopout ?? globalThis.ImagePopout)({ src: e.img, window: { title: e.label } }).render({ force: true });
    }
  } catch (err) { console.warn(MODB, err); ui.notifications.warn("Raccourci introuvable (supprimé ?) : clic droit pour le retirer."); }
}
async function depuisDrop(data) {
  if (!data?.type) return null;
  const doc = data.uuid ? await fromUuid(data.uuid) : null;
  if (!doc && data.type !== "Image") return null;
  const img = doc?.img ?? doc?.thumb ?? doc?.texture?.src ?? doc?.src ?? null;
  return { type: data.type, uuid: data.uuid, label: doc?.name ?? doc?.text ?? data.type, img: (img && !/\.(mp3|ogg|wav|webm)$/i.test(img)) ? img : null };
}
export function dessiner() {
  document.getElementById("te-barre-mj")?.remove();
  if (!game.user.isGM || !game.settings.get(MODB, "barreMJ") || !canvas?.scene) return;
  const scene = canvas.scene, c = cases(scene);
  const barre = document.createElement("div");
  barre.id = "te-barre-mj";
  barre.innerHTML = `<span class="tbm-titre" data-tooltip="Raccourcis MJ de la scène « ${scene.name} » : glisse ici pages, menaces, scènes, sons, macros">MJ</span>`;
  for (let i = 0; i < NB; i++) {
    const e = c[i];
    const d = document.createElement("div");
    d.className = "tbm-case" + (e ? "" : " vide");
    if (e) {
      if (e.img) d.style.backgroundImage = `url("${e.img}")`; else d.textContent = ICONES[e.type] ?? "•";
      if (e.img) d.innerHTML = `<span class="tbm-type">${ICONES[e.type] ?? ""}</span>`;
      d.dataset.tooltip = `${e.label} · clic : ouvrir · clic droit : retirer`;
      d.addEventListener("click", () => actionCase(e));
      d.addEventListener("contextmenu", async (ev) => { ev.preventDefault(); const cc = cases(scene); cc[i] = null; await enregistrer(scene, cc); dessiner(); });
    } else d.dataset.tooltip = "Case libre : glisse un journal, une menace, une scène, un son, une macro…";
    d.addEventListener("dragover", (ev) => { ev.preventDefault(); d.classList.add("survol"); });
    d.addEventListener("dragleave", () => d.classList.remove("survol"));
    d.addEventListener("drop", async (ev) => {
      ev.preventDefault(); d.classList.remove("survol");
      let data; try { data = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch (e) { return; }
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
