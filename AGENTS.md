# La Última Ronda

- El cliente está en index.html, theme.css y social.js. GitHub Pages publica el HTML autocontenido generado por tools/build_release.py.
- Lee README.md y CHANGELOG.md para retomar trabajo. Conserva los identificadores del DOM utilizados por el cliente y las pruebas.
- Conserva las reglas en ambos motores y comprueba su regresión. Respeta las políticas de Supabase y las sesiones abiertas.
- Ejecuta los controles de .github/workflows/deploy-pages.yml. Distingue los resultados de Chromium de las pruebas físicas de las notificaciones y vibración.
