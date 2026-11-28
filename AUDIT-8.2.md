# Auditoría 8.2 — estabilidad y contenido diario

## Hallazgos y acciones
- P0: El actualizador anterior verificaba una respuesta de latest.html y después navegaba a esa dirección, lo que podía producir una segunda respuesta diferente. El nuevo flujo espera al worker que ha verificado SHA-256, comprueba su build y digest, y navega una sola vez cuando el controlador coincide. No activa una actualización durante una partida ni mientras haya operaciones económicas o formularios sin guardar. Evita downgrade de versión. Confirma la versión ejecutada después de recargar.
- P0: La prueba de actualización anterior esperaba recarga automática al abandonar la partida, pero desde 8.1.1 el flujo es manual. Se actualiza la prueba para dos builds válidos, con latest.html obsoleto deliberadamente. Comprueba sesión local, CSS, barra inferior y funcionamiento offline. La nueva prueba no se ha ejecutado en navegador en este entorno.
- P1: El workflow publicaba antes de comprobar el empaquetado. Ahora exige coincidencia entre manifiesto, SHA-256, HTML autocontenido, worker y archivos básicos antes de subir Pages.
- P1: La tienda no tenía rotación. Cuatro ofertas por día UTC; el servidor valida disponibilidad y saldo, incluso con clientes antiguos. Tres objetivos diarios (partida, cartas, objetivo rotatorio entre victoria, propinas, premium, quemados). Los sobres siguen incluyendo todos los cosméticos de tienda no poseídos. Se conservan las recompensas reclamadas y la progresión.
- P1: Contador de renovación basado en hora del servidor, aviso en inicio y badge de Progreso. Notificaciones del dispositivo opt-in mientras la aplicación está abierta, deduplicadas localmente. Web Push con la app cerrada no está implementado.
- P2 pendiente: renderizado de interfaz en distintos tamaños y cambios de orientación; auditar el coste de reconstruir listas de progreso en cada refresh; probar invitaciones, sesión y cosméticos entre dos cuentas reales; probar redes lentas, actualización durante una partida, dos clientes abiertos, pantalla instalada Android/iOS y recuperación de una caché anterior.

## Evidencia
Sintaxis JS y ensamblaje estructural comprobados: 263 IDs estáticos, sin duplicados ni referencias literales ausentes. Pruebas SQL con transacción revertida: cuatro ofertas compartidas entre cuentas, tres misiones diarias, compra válida, oferta expirada, reclamación legítima, reclamación doble, misión incompleta y compra duplicada. Sin modificaciones de cuentas reales en las pruebas.
El navegador Chromium local existe pero la navegación está bloqueada por administrador; DNS de Pages no resuelve en este entorno. No se afirma que la auditoría visual esté completada. Revisar resultados de Actions.

## Herramientas recomendadas
- https://github.com/openai/skills/tree/main/skills/.curated/playwright-interactive
- https://github.com/openai/skills/tree/main/skills/.curated/playwright
- https://github.com/openai/plugins/tree/main/plugins/build-web-apps/skills/frontend-testing-debugging
- https://github.com/openai/plugins/tree/main/plugins/game-studio/skills/game-playtest
- https://github.com/openai/plugins/tree/main/plugins/game-studio/skills/game-ui-frontend
- Navegador integrado @Browser de ChatGPT/Codex: requiere entorno autorizado. No se ha instalado ninguna skill local en este chat.
