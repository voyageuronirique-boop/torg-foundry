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
    const n = others.length % max;
    app.setPosition({
      left: Math.min(120 + n * step, window.innerWidth - 300),
      top: Math.min(70 + n * step, window.innerHeight - 200)
    });
  } catch (e) { console.warn("torg-cascade : échec", e); }
});
