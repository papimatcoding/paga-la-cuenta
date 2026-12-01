# La Última Ronda

- El cliente está en index.html, theme.css, card-art.js y social.js. GitHub Pages publica el HTML autocontenido generado por tools/build_release.py.
- Lee README.md y CHANGELOG.md para retomar trabajo. Conserva los identificadores del DOM utilizados por el cliente y las pruebas.
- Conserva las reglas en ambos motores y comprueba su regresión. Respeta las políticas de Supabase y las sesiones abiertas.
- Ejecuta los controles de .github/workflows/deploy-pages.yml. Distingue los resultados de Chromium de las pruebas físicas de las notificaciones y vibración.
- Parte de la rama y los cambios existentes. Prioriza el acabado móvil, la legibilidad del HUD y las cartas, y la estabilidad de la partida durante desconexiones y actualizaciones.
- Presenta La Última Ronda como un juego de cartas desde la primera pantalla. Cuenta el viaje cultural y gastronómico a través de los platos, las cartas y las mesas de distintas cocinas.
- Carga solo los `SKILL.md` pertinentes cuando empiece cada fase.
  - HUD y cartas con `frontend-design` y `game-ui-frontend`. Auditoría visual y de accesibilidad con `web-design-guidelines`.
  - Notificaciones, social y backend con `supabase`. Cambios en Postgres con `supabase-postgres-best-practices`.
  - Caché, actualizaciones y estabilidad de la PWA con `offline-first-pwa`.
  - Investigación de errores con `systematic-debugging` y correcciones con `test-driven-development`.
  - Pruebas visuales y de jugabilidad con `game-playtest`. Validación previa a la entrega con `verification-before-completion`.
