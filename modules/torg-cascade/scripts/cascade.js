const ID = "torg-cascade";

Hooks.once("init", () => {
  game.settings.register(ID, "enabled", {
    name: "Fenêtres en cascade", hint: "Chaque nouvelle fenêtre s'ouvre décalée de la précédente.",
    scope: "client", config: true, type: Boolean, default: true
  });
  game.settings.register(ID, "step", {
    name: "Décalage (pixels)", hint: "Environ 30 px = 1 cm à l'écran.",
    scope: "client", config: true, type: Number, default: 30
  });
  game.settings.register(ID, "max", {
    name: "Fenêtres avant de repartir du coin", hint: "Après ce nombre de fenêtres ouvertes, la suivante repart du coin de départ.",
    scope: "client", config: true, type: Number, default: 10
  });
});

Hooks.on("renderApplicationV2", (app, element, context, options) => {
  try {
    if (!game.settings.get(ID, "enabled")) return;
    if (!options?.isFirstRender) return;
    const framed = (a) => a?.hasFrame && a.rendered && a.options?.window?.frame !== false;
    if (!framed(app)) return;
    if (app.options?.position?.left != null || app.options?.position?.top != null) return;
    const step = game.settings.get(ID, "step"), max = game.settings.get(ID, "max");
    const others = [...foundry.applications.instances.values()].filter((a) => a !== app && framed(a) && !a.minimized);
    // première marche libre de l'escalier ; après « max » marches, on repart un peu plus à droite
    // (avant : au-delà de 10 fenêtres, les suivantes retombaient pile sur les premières)
    const place = (n) => ({
      left: Math.min(120 + (n % max) * step + Math.floor(n / max) * step * 5, Math.max(0, window.innerWidth - 300)),
      top: Math.min(70 + (n % max) * step, Math.max(0, window.innerHeight - 200))
    });
    // gauche seule : une grande fenêtre est recollée en haut par Foundry, le seul décalage vertical ne la distingue pas
    const prise = (p) => others.some((a) => Math.abs((a.position?.left ?? -999) - p.left) < 12);
    let n = 0; while (n < 60 && prise(place(n))) n++;
    app.setPosition(place(n));
  } catch (e) { console.warn("torg-cascade : échec", e); }
});
