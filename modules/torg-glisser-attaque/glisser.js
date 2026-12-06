const ID = "torg-glisser-attaque";
let enCours = false;
let direct = false;

function pionSous(x, y) {
  const liste = canvas.tokens.placeables
    .filter(t => t.visible && t.document && !t.document.hidden || game.user.isGM)
    .filter(t => t.bounds.contains(x, y))
    .sort((a, b) => (b.document.elevation - a.document.elevation) || (b.document.sort - a.document.sort));
  return liste[0];
}

Hooks.once("init", () => {
  game.settings.register(ID, "direct", {
    name: "Lancer le dé tout de suite",
    hint: "Si activé, le jet part dès le dépôt, sans passer par la fenêtre des modificateurs. Désactivé : la fenêtre s'ouvre avec la cible déjà choisie (portée, couvert, etc.).",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(ID, "nd", {
    name: "Forcer la difficulté normale (10)",
    hint: "Désactivé (conseillé) : la difficulté suit automatiquement la défense de la cible (esquive, mêlée, véhicule). Activé : toujours difficulté normale.",
    scope: "client", config: true, type: Boolean, default: false
  });
  game.settings.register(ID, "degats", {
    name: "Appliquer les dégâts automatiquement",
    hint: "Après un jet lancé par glisser, clique tout seul sur « Appliquer les dégâts » du message de chat.",
    scope: "client", config: true, type: Boolean, default: true
  });
});

let degatsAuto = false;
function armerDegats() {
  if (!game.settings.get(ID, "degats")) return;
  degatsAuto = true;
  setTimeout(() => { degatsAuto = false; }, 20000);
}

Hooks.on("renderChatMessageHTML", (msg, html) => {
  if (!degatsAuto || msg.author?.id !== game.user.id || !msg.system?.targets) return;
  const boutons = html.querySelectorAll('[data-action="applyDam"]');
  if (!boutons.length) return;
  degatsAuto = false;
  setTimeout(() => boutons.forEach(b => b.click()), 150);
});

function ndNormal(app) {
  if (!game.settings.get(ID, "nd") || !app?.test) return;
  app.test.DNDescriptor = "standard";
  const sel = app.element?.querySelector?.('[name="DNDescriptor"]');
  if (sel) sel.value = "standard";
}

const COMBAT = ["meleeWeapons", "unarmedCombat", "fireCombat", "energyWeapons", "heavyWeapons", "missileWeapons"];
const LIBELLE = "Lancer / ou glisser sur la cible";

function dnPour(cible, competence) {
  if (cible.actor?.type === "vehicle") return "targetVehicleDefense";
  if (["meleeWeapons", "unarmedCombat"].includes(competence))
    return cible.actor?.equippedMelee ? "targetMeleeWeapons" : "targetUnarmedCombat";
  if (["fireCombat", "energyWeapons", "heavyWeapons", "missileWeapons"].includes(competence)) return "targetDodge";
  return "targetMeleeWeapons";
}

async function lancerDepuisFenetre(data, event) {
  const app = foundry.applications.instances.get(data.appId);
  if (!app || !app.test) return;
  const cible = pionSous(data.x, data.y);
  if (!cible) return;
  // garder les modificateurs déjà saisis dans la fenêtre
  try {
    const champs = new foundry.applications.ux.FormDataExtended(app.element).object;
    foundry.utils.mergeObject(app.test, champs, { inplace: true });
  } catch (e) { console.error(ID, e); }
  cible.setTarget(true, { user: game.user, releaseOthers: !event?.shiftKey, groupSelection: false });
  if (!game.settings.get(ID, "nd") && (app.test.isAttack || COMBAT.includes(app.test.skillName)))
    app.test.DNDescriptor = dnPour(cible, app.test.skillName);
  armerDegats();
  await app.render({ force: true });
  ndNormal(app);
  setTimeout(() => { try { app.element?.requestSubmit?.(); } catch (e) { console.error(ID, e); } }, 50);
}

Hooks.on("dropCanvasData", (cv, data, event) => {
  if (data?.type === "TorgLancer") {
    if (pionSous(data.x, data.y)) { lancerDepuisFenetre(data, event); return false; }
    return;
  }
  if (data?.type !== "Item" || !data.uuid) return;
  let item;
  try { item = fromUuidSync(data.uuid); } catch (e) { return; }
  const acteur = item?.parent;
  if (!item || !acteur || acteur.documentName !== "Actor" || !acteur.isOwner) return;

  const arme = typeof item.system?.attackWith === "string" && item.system.attackWith;
  const pouvoir = item.type === "power" && item.system?.isAttack;
  if (!arme && !pouvoir) return;

  const cible = pionSous(data.x, data.y);
  if (!cible) return; // pas de pion sous la souris : comportement normal
  if (cible.actor === acteur && cible.document.actorLink) {
    ui.notifications.warn("Vous ne pouvez pas viser le pion de l'attaquant.");
    return false;
  }

  cible.setTarget(true, { user: game.user, releaseOthers: !event?.shiftKey, groupSelection: false });
  enCours = true;
  armerDegats();
  direct = game.settings.get(ID, "direct");
  setTimeout(() => { enCours = false; }, 4000);
  try {
    if (arme) acteur.rollAttack(item);
    else acteur.rollPower(item);
  } catch (e) { console.error(ID, e); enCours = false; }
  return false;
});

Hooks.on("renderApplicationV2", (app) => {
  if (app.constructor?.name === "TestDialog" && app.mode !== "update" && (app.test?.isAttack || COMBAT.includes(app.test?.skillName))) {
    const bouton = app.element?.querySelector?.('button[type="submit"]');
    if (bouton && !bouton.dataset.torgGlisser) {
      bouton.dataset.torgGlisser = "1";
      bouton.innerHTML = `<i class="fas fa-dice-d20"></i> ${LIBELLE}`;
      bouton.setAttribute("draggable", "true");
      bouton.addEventListener("dragstart", ev => {
        ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "TorgLancer", appId: app.id }));
        ev.dataTransfer.effectAllowed = "copy";
      });
    }
  }
  if (!enCours || app.constructor?.name !== "TestDialog") return;
  enCours = false;
  ndNormal(app);
  if (!direct) return;
  setTimeout(() => {
    try { app.element?.requestSubmit?.(); } catch (e) { console.error(ID, e); }
  }, 50);
});
