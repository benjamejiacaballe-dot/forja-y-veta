---
trigger: glob
globs: "*.html, *.css, *.js"
description: Reglas anti-slop, contraste APCA/WCAG 2.2, física de movimiento y UX móvil para archivos frontend de Forja y Veta.
---

# Reglas de Diseño Frontend, Anti-Slop y Accesibilidad

1. **Anti-Slop y veracidad comercial:** Prohibido usar degradados violeta/rosa, destellos decorativos, pastillas "NUEVO 2026", filas de tres tarjetas gemelas con ícono, métricas o testimonios inventados, o bordes laterales gruesos de color. Todo texto se apoya en `@PRODUCT.md`.
2. **Contraste dual (WCAG 2.2 AA + APCA):** Aplicar estrictamente los tokens de `@DESIGN.md`:
   - Texto secundario de lectura: `#C8CED3` (`--text-secondary`, `Lc -75.1`).
   - UI atenuada: `#ABB5BE` (`--text-muted`, `Lc -60.4`).
   - Coral en texto sobre oscuro: `#FF9485` (`--accent-text`).
   - `#929DA7` solo para hairlines, bordes y líneas técnicas SVG.
   - `#FF4832` solo para rellenos de CTA con tinta `#111316` en negrita, anillos de foco y barras gráficas.
3. **Fuentes e imágenes 2026:** Solo `@font-face` autoalojados (`/fonts/*.woff2`). Cero `<link>` a Google Fonts o `unpkg.com`. Todo activo fotográfico en `<picture>` AVIF + respaldo WebP con `width` y `height` explícitos; hero con `loading="eager"`, `fetchpriority="high"` y `<link rel="preload">`.
4. **Física de movimiento y GPU:** Transiciones UI `<300ms` (salidas ~20% más rápidas que entradas) animando exclusivamente `transform` y `opacity` (nunca `width`, `height`, `padding` ni `margin`). Tope de `backdrop-filter: blur(12px)` con respaldo en `@media (prefers-reduced-transparency: reduce)` y `@media (forced-colors: active)`. Envolver hover en `@media (hover: hover) and (pointer: fine)` y parallax en `@media (prefers-reduced-motion: no-preference)`.
5. **Seguridad DOM y UX móvil:** Prohibido `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `setHTML`, `document.write` y atributos `on*=`. Usar `min-height: 100svh; min-height: 100dvh;`, inputs móviles de `1rem` (16px), objetivos táctiles `>=44×44px` con `gap >= 8px`, focus trap en `#info-sheet` y `aria-current="page"` en tab bar inferior.
6. **Precisión de oficio:** Cero ofertas o dibujos de puertas y portones. Exclusivamente soldadura por arco eléctrico (electrodo revestido) y etiqueta `'ARCO ELÉC.'` en planos SVG.
