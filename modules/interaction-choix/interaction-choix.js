// Torg – Choix des états d'interaction
// Après une attaque d'interaction réussie, ouvre une fenêtre au joueur qui a lancé les dés
// pour choisir les états (Stymied / Vulnerable) selon le niveau de réussite,
// puis les applique aux jetons ciblés (via le MJ, qui a les droits sur les ennemis).

const MOD = "interaction-choix";
const SOCKET = `module.${MOD}`;

// Niveaux de réussite : 0 = échec, 1 = succès, 2 = bon succès, 3 = succès exceptionnel
const LEVELS = {
  0: "Échec",
  1: "Succès (1 état)",
  2: "Bon succès (2 états)",
  3: "Succès exceptionnel (2 états + Player's Call)"
};

// Mots-clés pour reconnaître une attaque d'interaction (anglais + français)
const INTERACTION_WORDS = [
  "maneuver", "manoeuvre", "manœuvre",
  "taunt", "provocation", "provoquer",
  "trick", "ruse",
  "intimidation", "intimidate", "intimider",
  "interaction"
];

/* ---------------- Réglages ---------------- */
Hooks.once("init", () => {
  game.settings.register(MOD, "auto", {
    name: "Ouvrir la fenêtre automatiquement",
    hint: "Ouvre la fenêtre de choix après chaque attaque d'interaction réussie détectée.",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(MOD, "debug", {
    name: "Mode diagnostic",
    hint: "Écrit dans la console (F12) les données de chaque jet, pour ajuster la détection.",
    scope: "client", config: true, type: Boolean, default: false
  });
});

Hooks.once("ready", () => {
  // Le MJ reçoit les demandes des joueurs et applique les états
  game.socket.on(SOCKET, async (data) => {
    if (data?.action !== "apply") return;
    if (!isResponsibleGM()) return;
    await applyStates(data.targets, data.picks);
  });

  // API utilisable depuis une macro (mode de secours) :
  // game.modules.get("interaction-choix").api.ouvrir()
  game.modules.get(MOD).api = { ouvrir: (level = 1) => openChoiceDialog(level) };
});

/* ---------------- Détection automatique ---------------- */
Hooks.on("createChatMessage", (message) => {
  try {
    if (!game.settings.get(MOD, "auto")) return;
    const authorId = message.author?.id ?? message.user?.id;
    if (authorId !== game.user.id) return;            // seulement chez celui qui a lancé

    const flags = message.flags?.torgeternity ?? message.flags ?? {};
    const text = (message.flavor ?? "") + " " + stripHtml(message.content ?? "");
    const flagText = safeStringify(flags);

    if (game.settings.get(MOD, "debug")) {
      console.log(`${MOD} | message`, { flags: message.flags, text });
    }

    const haystack = (flagText + " " + text).toLowerCase();
    if (!INTERACTION_WORDS.some(w => haystack.includes(w))) return;

    const level = detectLevel(flags, haystack);
    if (game.settings.get(MOD, "debug")) console.log(`${MOD} | niveau détecté :`, level);
    if (level === null || level < 1) return;

    openChoiceDialog(level);
  } catch (err) {
    console.error(`${MOD} |`, err);
  }
});

function detectLevel(flags, haystack) {
  // 1) Essai via les données du système (noms de champs probables)
  const candidates = [];
  (function walk(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 4) return;
    for (const [k, v] of Object.entries(obj)) {
      if (/result|success|level/i.test(k) && (typeof v === "string" || typeof v === "number")) candidates.push(String(v));
      if (typeof v === "object") walk(v, depth + 1);
    }
  })(flags);
  for (const c of candidates) {
    const l = levelFromText(c.toLowerCase());
    if (l !== null) return l;
  }
  // 2) Repli : lecture du texte de la carte de chat
  return levelFromText(haystack);
}

function levelFromText(t) {
  if (/outstanding|exceptionnel|extraordinaire/.test(t)) return 3;
  if (/\bgood\b|bon succès|bonne réussite|good success/.test(t)) return 2;
  if (/mishap|failure|échec|echec|fumble/.test(t)) return 0;
  if (/standard|success|succès|réussite/.test(t)) return 1;
  return null;
}

/* ---------------- Fenêtre de choix ---------------- */
async function openChoiceDialog(level = 1) {
  const targets = [...game.user.targets];
  const DialogV2 = foundry.applications.api.DialogV2;

  const levelOptions = [1, 2, 3].map(l =>
    `<option value="${l}" ${l === level ? "selected" : ""}>${LEVELS[l]}</option>`).join("");
  const stateSelect = (name, def) => `
    <select name="${name}">
      <option value="stymied" ${def === "stymied" ? "selected" : ""}>Stymied (−2 à ses actions)</option>
      <option value="vulnerable" ${def === "vulnerable" ? "selected" : ""}>Vulnerable (+2 pour l'attaquer)</option>
    </select>`;

  const targetNames = targets.length
    ? targets.map(t => t.name).join(", ")
    : "<b style='color:#c00'>Aucune cible ! Cible un jeton (touche T) puis réessaie.</b>";

  const content = `
    <div class="interaction-choix">
      <p><b>Cible(s) :</b> ${targetNames}</p>
      <div class="form-group"><label>Réussite</label><select name="level">${levelOptions}</select></div>
      <div class="form-group"><label>État 1</label>${stateSelect("s1", "vulnerable")}</div>
      <div class="form-group ic-second"><label>État 2</label>${stateSelect("s2", "vulnerable")}</div>
      <p class="ic-hint" style="font-size:0.9em;opacity:0.8">Deux fois le même état = <b>Very</b> (−4 / +4).</p>
      <p class="ic-call" style="font-size:0.9em"><b>Player's Call</b> : à négocier avec le MJ.</p>
    </div>`;

  const result = await DialogV2.wait({
    window: { title: "Attaque d'interaction – choix des états" },
    content,
    rejectClose: false,
    render: (event, dialog) => {
      const root = dialog.element ?? dialog;
      const levelSel = root.querySelector("select[name=level]");
      const refresh = () => {
        const l = Number(levelSel.value);
        root.querySelector(".ic-second").style.display = l >= 2 ? "" : "none";
        root.querySelector(".ic-hint").style.display = l >= 2 ? "" : "none";
        root.querySelector(".ic-call").style.display = l >= 3 ? "" : "none";
      };
      levelSel.addEventListener("change", refresh);
      refresh();
    },
    buttons: [
      {
        action: "apply", label: "Appliquer", default: true,
        callback: (event, button) => {
          const f = button.form.elements;
          const l = Number(f.level.value);
          return l >= 2 ? [f.s1.value, f.s2.value] : [f.s1.value];
        }
      },
      { action: "cancel", label: "Ne rien appliquer", callback: () => null }
    ]
  });

  if (!Array.isArray(result) || !targets.length) return;

  const payload = { action: "apply", targets: targets.map(t => t.document.uuid), picks: result };
  if (game.user.isGM) await applyStates(payload.targets, payload.picks);
  else {
    if (!game.users.some(u => u.isGM && u.active)) {
      return ui.notifications.warn("Aucun MJ connecté : impossible d'appliquer les états.");
    }
    game.socket.emit(SOCKET, payload);
  }
  ChatMessage.create({
    content: `<p><b>Interaction :</b> ${describe(result)} sur ${targets.map(t => t.name).join(", ")}.</p>`
  });
}

/* ---------------- Application des états (côté MJ) ---------------- */
function findStatusId(regex) {
  return CONFIG.statusEffects.find(e => regex.test(e.id ?? ""))?.id ?? null;
}

async function applyStates(targetUuids, picks) {
  const ids = {
    stymied: findStatusId(/^stymied$/i),
    veryStymied: findStatusId(/very.?stymied/i),
    vulnerable: findStatusId(/^vulnerable$/i),
    veryVulnerable: findStatusId(/very.?vulnerable/i)
  };
  const count = { stymied: 0, vulnerable: 0 };
  picks.forEach(p => count[p]++);

  for (const uuid of targetUuids) {
    const tokenDoc = await fromUuid(uuid);
    const actor = tokenDoc?.actor;
    if (!actor) continue;
    for (const kind of ["stymied", "vulnerable"]) {
      const n = count[kind];
      if (!n) continue;
      const base = ids[kind];
      const very = ids["very" + kind[0].toUpperCase() + kind.slice(1)];
      if (n >= 2 && very) {
        if (base) await actor.toggleStatusEffect(base, { active: false });
        await actor.toggleStatusEffect(very, { active: true });
      } else if (base) {
        // ne pas rétrograder un état "Very" déjà présent
        if (very && actor.statuses?.has(very)) continue;
        await actor.toggleStatusEffect(base, { active: true });
      } else {
        ui.notifications.warn(`État « ${kind} » introuvable dans ce système.`);
      }
    }
  }
}

/* ---------------- Utilitaires ---------------- */
function isResponsibleGM() {
  const gms = game.users.filter(u => u.isGM && u.active).sort((a, b) => a.id.localeCompare(b.id));
  return gms[0]?.id === game.user.id;
}
function describe(picks) {
  const s = picks.filter(p => p === "stymied").length;
  const v = picks.filter(p => p === "vulnerable").length;
  const parts = [];
  if (s) parts.push(s >= 2 ? "Very Stymied" : "Stymied");
  if (v) parts.push(v >= 2 ? "Very Vulnerable" : "Vulnerable");
  return parts.join(" + ");
}
function stripHtml(html) {
  const d = document.createElement("div"); d.innerHTML = html; return d.textContent ?? "";
}
function safeStringify(o) { try { return JSON.stringify(o); } catch { return ""; } }
