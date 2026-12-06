const ID = "torg-glisser-attaque";
const STATUT = "disconnected";
const NOM = "torgDeconnecte";

function estDeconnecte(token) {
  return !!token.actor?.statuses?.has(STATUT);
}

function creerAura(token) {
  const w = token.w ?? token.document.width * canvas.grid.size;
  const h = token.h ?? token.document.height * canvas.grid.size;
  const rayon = Math.max(w, h) / 2 * 1.12;
  const c = new PIXI.Container();
  c.name = NOM;
  c.eventMode = "none";
  c.position.set(w / 2, h / 2);

  const g = new PIXI.Graphics();
  if (typeof g.circle === "function") {
    g.circle(0, 0, rayon).stroke({ width: 5, color: 0xff2a2a, alpha: 0.95 });
    g.circle(0, 0, rayon * 1.12).stroke({ width: 3, color: 0xb100ff, alpha: 0.7 });
  } else {
    g.lineStyle(5, 0xff2a2a, 0.95).drawCircle(0, 0, rayon);
    g.lineStyle(3, 0xb100ff, 0.7).drawCircle(0, 0, rayon * 1.12);
  }
  c.addChild(g);

  const style = CONFIG.canvasTextStyle.clone();
  style.fontSize = Math.max(16, Math.round(canvas.grid.size / 4));
  style.fill = 0xff5555;
  style.stroke = 0x000000;
  style.strokeThickness = 4;
  const t = new foundry.canvas.containers.PreciseText("DÉCONNECTÉ", style);
  t.anchor.set(0.5, 0);
  t.position.set(0, rayon * 0.9);
  c.addChild(t);

  let temps = 0;
  const pulse = (ticker) => {
    if (c.destroyed || !c.parent) { canvas.app?.ticker?.remove(pulse); return; }
    temps += (ticker?.deltaTime ?? 1) / 60;
    const k = 0.5 + 0.5 * Math.sin(temps * 4);
    g.alpha = 0.45 + 0.55 * k;
    g.scale.set(1 + 0.06 * k);
    t.alpha = 0.6 + 0.4 * k;
  };
  canvas.app.ticker.add(pulse);
  return c;
}

function actualiser(token) {
  if (!token?.document || token.destroyed) return;
  const present = token.getChildByName?.(NOM) ?? token.children.find(e => e.name === NOM);
  const doit = estDeconnecte(token);
  if (doit && !present) token.addChild(creerAura(token));
  else if (!doit && present) present.destroy({ children: true });
}

function toutActualiser() {
  for (const t of canvas.tokens?.placeables ?? []) actualiser(t);
}

function bandeau(acteur) {
  const d = document.createElement("div");
  d.className = "torg-deconnecte-bandeau";
  d.innerHTML = `<div>⚡ ${foundry.utils.escapeHTML(acteur.name)} est DÉCONNECTÉ ! ⚡</div>`;
  Object.assign(d.style, {
    position: "fixed", left: "0", right: "0", top: "30%", zIndex: "10000",
    textAlign: "center", pointerEvents: "none", fontSize: "2.6rem", fontWeight: "bold",
    color: "#fff", textShadow: "0 0 12px #ff2a2a, 0 0 30px #b100ff, 0 0 4px #000",
    background: "linear-gradient(90deg, transparent, rgba(120,0,0,.75), transparent)",
    padding: "1rem 0", transition: "opacity 1s"
  });
  document.body.appendChild(d);
  setTimeout(() => { d.style.opacity = "0"; }, 3500);
  setTimeout(() => d.remove(), 4600);
}

Hooks.on("refreshToken", actualiser);
Hooks.on("canvasReady", () => setTimeout(toutActualiser, 300));

const fenetres = new Map();

class FenetreDeconnexion extends foundry.applications.api.DialogV2 {
  fini = false;
  async close(options) {
    if (!this.fini && !game.user.isGM) return this;
    return super.close(options);
  }
  _onRender(context, options) {
    super._onRender?.(context, options);
    if (!game.user.isGM) this.element.querySelector('[data-action="close"]')?.remove();
  }
}

function ouvrirFenetre(acteur) {
  console.log(ID, "ouvrirFenetre", acteur.name, fenetres.has(acteur.uuid));
  if (fenetres.has(acteur.uuid)) {
    const ex = fenetres.get(acteur.uuid);
    if (ex.rendered) { ex.bringToFront?.(); return; }
    fenetres.delete(acteur.uuid);
  }
  if (!acteur.testUserPermission(game.user, "OWNER")) return;
  try { return ouvrirFenetreInterne(acteur); }
  catch (e) { console.error(ID, "fenêtre déconnexion", e); ui.notifications.error("torg-glisser : " + e.message); }
}

function ouvrirFenetreInterne(acteur) {
  const boutons = [{
    action: "realite", label: "Lancer le test de Réalité (reconnexion)", icon: "fa-solid fa-dice-d20", default: true,
    callback: () => { acteur.rollSkill("reality"); }
  }];
  if (game.user.isGM) boutons.push({
    action: "reco", label: "Reconnecter (MJ)", icon: "fa-solid fa-plug",
    callback: () => acteur.toggleStatusEffect(STATUT, { active: false })
  });
  const f = new FenetreDeconnexion({
    window: { title: `${acteur.name} — DÉCONNECTÉ`, icon: "fa-solid fa-bolt" },
    position: { width: 440 },
    content: `<p style="font-size:1.2rem"><b>${foundry.utils.escapeHTML(acteur.name)} est déconnecté du cosme.</b></p>
      <p>Tant qu'il est déconnecté, il ne peut plus utiliser ses atouts de cosme. Pour se reconnecter, il doit réussir un test de <b>Réalité</b>.</p>
      <p>Cette fenêtre reste ouverte jusqu'à la reconnexion.</p>`,
    buttons: boutons, rejectClose: false
  });
  fenetres.set(acteur.uuid, f);
  f.render({ force: true }).then(() => console.log(ID, "fenêtre ouverte", acteur.name)).catch(e => { console.error(ID, e); ui.notifications.error("torg-glisser : " + e.message); });
}

function fermerFenetre(acteur) {
  const f = acteur && fenetres.get(acteur.uuid);
  if (!f) return;
  fenetres.delete(acteur.uuid);
  f.fini = true;
  f.close();
}

function acteurDe(effet) {
  return effet.parent?.documentName === "Actor" ? effet.parent : effet.parent?.parent;
}

Hooks.on("createActiveEffect", (effet) => {
  if (!effet.statuses?.has(STATUT)) return;
  const acteur = acteurDe(effet);
  if (acteur) { bandeau(acteur); ouvrirFenetre(acteur); }
  setTimeout(toutActualiser, 200);
});
Hooks.on("deleteActiveEffect", (effet) => {
  if (effet.statuses?.has(STATUT)) fermerFenetre(acteurDe(effet));
  setTimeout(toutActualiser, 200);
});

function rouvrirExistants() {
  const vus = new Set();
  const acteurs = [...game.actors, ...(canvas.tokens?.placeables ?? []).map(t => t.actor)];
  for (const a of acteurs) {
    if (!a || vus.has(a.uuid)) continue;
    vus.add(a.uuid);
    if (a.statuses?.has(STATUT)) ouvrirFenetre(a);
  }
}
Hooks.once("ready", () => setTimeout(rouvrirExistants, 1500));
Hooks.on("canvasReady", () => setTimeout(rouvrirExistants, 800));
