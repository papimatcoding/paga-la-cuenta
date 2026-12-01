# La Última Ronda

Juego de cartas instalable. Producción en [GitHub Pages](https://papimatcoding.github.io/paga-la-cuenta/). El servidor de salas y avisos está en Supabase.

## Estado y hoja de ruta

8.4.4 reúne el rediseño de las cartas del Izakaya, la nueva portada y la reorganización de Amigos. La versión anterior incorporó mejoras de estabilidad, avisos y vibración.

## Diseño

El pasaporte y los billetes de destino representan el viaje gastronómico. Usa papel cálido para el contenido editorial, verde oscuro para las superficies de juego y dorado para la acción principal. La navegación seleccionada combina etiqueta, icono y subrayado. Mantén identificadores, texto y símbolos visibles en los estados de cartas y categorías. En móvil, jugar tiene prioridad sobre los accesos complementarios.

## QA y despliegue

1. Ejecuta `node tests/rules-regression.cjs` y `node tests/push-regression.cjs`.
2. Instala Playwright 1.51.0 y Chromium. Ejecuta `python tests/browser_smoke.py` y `python tests/pwa_update.py`. Revisa las capturas en test-results.
3. Pages solo debe publicar la salida de `tools/build_release.py` y `tools/build_icons.py`. Comprueba `tests/release_integrity.py` y los trabajos de GitHub Actions.
4. Tras publicar, comprueba release.json y ejecuta `python tests/online_smoke.py` con dos clientes.
5. Con un perfil verificado y un móvil físico, activa los avisos, confirma el alta en Supabase y comprueba la entrega con la PWA cerrada. Abre Ajustes, activa Vibración y prueba con el móvil visible. En iOS, instala la PWA desde Safari para Web Push. La vibración web depende del navegador y los ajustes del sistema.

## Errores conocidos

La entrega de avisos con la aplicación cerrada y los patrones hápticos siguen pendientes de verificación física. La 8.4.2 presentó descuadres al actualizar en el dispositivo del propietario. La prueba de transición comprueba la geometría antes de recargar en modo offline.
