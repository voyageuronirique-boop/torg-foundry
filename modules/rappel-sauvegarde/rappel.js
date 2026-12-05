// Rappel de sauvegarde : visible uniquement par le MJ, à chaque ouverture du monde.
Hooks.once("ready", () => {
  if (!game.user.isGM) return;
  const message = "💾 N'oublie pas de sauvegarder ton monde ! (Paramètres > Retour à l'écran de configuration, puis clic droit sur le monde > Take Backup)";
  // Bandeau qui reste affiché jusqu'à ce que tu cliques dessus
  ui.notifications.warn(message, { permanent: true });
  // Message privé dans le chat, visible par toi seul
  ChatMessage.create({ content: `<h3>Rappel</h3><p>${message}</p>`, whisper: [game.user.id] });
});
