```yaml
tokens:
  colors:
    bg_deep: "#111316"          # Superficie profunda (hero, footer, paneles técnicos)
    bg_base: "#17191C"          # Fondo principal Midnight Charcoal
    bg_elevated: "#1E2126"      # Superficies elevadas, formularios y bottom sheet
    bg_surface: "#252930"       # Estados activos y snackbar
    text_primary: "#EDF0F2"     # Ice Chalk (WCAG 15.39:1 | APCA Lc -96.5 en #17191C)
    text_secondary: "#C8CED3"   # Cuerpo secundario (WCAG 11.1:1 | APCA Lc -75.1 en #17191C)
    text_muted: "#ABB5BE"       # UI secundaria / metadatos (WCAG 8.46:1 | APCA Lc -60.4 en #17191C)
    steel_structural: "#929DA7" # SOLO hairlines, bordes, ticks y trazos SVG (NUNCA texto cuerpo)
    accent_cta: "#FF4832"       # SOLO relleno CTA primario, focos, bordes activos y barras gráficas
    accent_hover: "#FF624F"     # Hover CTA primario
    accent_ink: "#111316"       # Tinta negrita sobre #FF4832 (WCAG 5.52:1)
    accent_text: "#FF9485"      # Coral para texto/precios sobre oscuro (WCAG 8.24:1 | APCA Lc -59.4)
  typography:
    display_font: "'Archivo Black', 'Impact', 'Arial Black', sans-serif"
    body_font: "'Archivo', 'Liberation Sans', system-ui, -apple-system, sans-serif"
    mono_font: "'IBM Plex Mono', 'DejaVu Sans Mono', ui-monospace, monospace"
    max_measure: "65ch"
  spacing:
    container_max: "1320px"
    gutter: "clamp(1.25rem, 4vw, 3.5rem)"
    section_padding_y: "clamp(4.25rem, 8vw, 7.25rem)"
    touch_gap_min: "8px"
    touch_target_min: "44px"
  radius:
    sm: "6px"
    md: "10px"
    lg: "16px"
    pill: "999px"
```

# DESIGN.md — Sistema de Diseño Industrial (Forja y Veta)

## 1. Visual Theme and Atmosphere
Estética de **Sofisticación Industrial** sobria, honesta y táctil, pensada para carpintería real en madera maciza y acero estructural en Salta Capital. El hero respeta un plano carbón profundo (`#111316`) con tipografía monumental legible de lado a lado, fotografía de estudio centrada con máscara gradual y una única barra flotante de vidrio sutil (`blur(12px)`). Se prohíben clichés generativos (destellos, degradados violetas, tarjetas gemelas con íconos, bordes laterales de color, métricas inventadas o sombras neón).

## 2. Color Palette and Roles
Auditoría dual **WCAG 2.2 AA** (cumplimiento legal) + **APCA** (legibilidad real en modo oscuro, Playbook p. 11):
- **Fondos (`#111316`, `#17191C`, `#1E2126`, `#252930`):** Alternancia por sección sin blanco puro.
- **Texto principal (`#EDF0F2`):** Títulos, precios destacados y controles primarios (`15.39:1`, `Lc -96.5`).
- **Cuerpo secundario (`#C8CED3`):** Párrafos, descripciones y notas de lectura (`11.1:1`, `Lc -75.1`). Reemplaza al antiguo `#B8C1C9` para eliminar halación en modo oscuro.
- **UI atenuada (`#ABB5BE`):** Metadatos cortos, etiquetas de formulario y subtítulos secundarios (`8.46:1`, `Lc -60.4`).
- **Acero estructural (`#929DA7`):** Restringido **exclusivamente** a hairlines, divisores, bordes, ejes y ticks técnicos de plano SVG (`Lc -47.3` insuficiente para párrafo).
- **Coral vibrante (`#FF4832`):** Restringido a fondos de botón CTA primario (siempre con texto `#111316` en negrita, `5.52:1`), anillo `:focus-visible`, indicadores de estado y barras gráficas. **Nunca** texto pequeño sobre carbón.
- **Coral de texto (`#FF9485`):** Precios en ARS, alertas de validación, enlaces destacados y acciones del snackbar sobre fondos oscuros (`8.24:1`, `Lc -59.4` en `#17191C`, `Lc -60.0` en `#111316`).

## 3. Typography Rules
- Todas las fuentes se autoalojan en `/fonts/*.woff2` (`font-display: swap`) con `@font-face` de respaldo ajustado por métricas (`size-adjust`, `ascent-override`, `descent-override`) para evitar saltos CLS. Cero solicitudes a Google Fonts.
- **Display (`Archivo Black`, `400`):** Solo H1 monumental y títulos de sección (`line-height: 0.87–0.98`, `letter-spacing: -0.03em` a `-0.045em`).
- **Cuerpo e interfaz (`Archivo` variable `400–700`):** Mínimo `16px` (`1rem`) en inputs móviles para evitar zoom automático en iOS.
- **Cifras y planos (`IBM Plex Mono`, `500` y `600`):** Siempre con `font-variant-numeric: tabular-nums` en precios ARS, medidas en cm, dólar blue y códigos de trámite.

## 4. Component Stylings
- **Botones:** Primario `.btn-primary` (`#FF4832` / `#111316` negrita), secundario `.btn-ghost` (borde `--line-strong`, `#EDF0F2`) y texto `.btn-text`. CMP de cookies con botones **simétricos** `.btn-cmp` para "Aceptar" y "Rechazar".
- **Glassmorphism acotado:** `backdrop-filter: blur(12px)` máximo en `.hero-glass-bar`, `.map-card` y `.mobile-tabbar`. Respaldo opaco sólido en `@media (prefers-reduced-transparency: reduce)` y bordes nítidos en `@media (forced-colors: active)`.
- **Iconografía:** SVG inline unificados (`stroke-width="1.75"`, `stroke-linecap="round"`, `stroke-linejoin="round"`). Cero emojis en controles UI.
- **Física de movimiento:** Transiciones UI `<300ms` (salidas ~20% más rápidas), solo propiedades del compositor (`transform`, `opacity`). Las barras `.bld-meter-fill` animan `transform: scaleX(...)` en lugar de `width`. Hovers envueltos en `@media (hover: hover) and (pointer: fine)` y parallax protegido por `@media (prefers-reduced-motion: no-preference)`.
- **Componentes móviles:** Objetivos táctiles `>=44×44px` con `gap >= 8px`, `aria-current="page"` en tab bar inferior, trap de foco real en `#info-sheet`, Escape y botón visible de cierre.

## 5. Layout Principles
- Hero con `min-height: 100svh; min-height: 100dvh;` y `env(safe-area-inset-bottom)` en barras inferiores móviles.
- Galería editorial asimétrica en `#trabajos`, grilla 3→2→1 en `#proyectos` respetando estrictamente el orden lógico del DOM (`tabindex` natural, sin `grid-auto-flow: dense` ni `order`).
- En móvil (`390px`), controles principales y barra de navegación en el arco inferior del pulgar (*thumb-zone*), sin desborde horizontal (`overflow-x: clip`).
- Imágenes con `<picture>` AVIF + WebP, `width`/`height` explícitos y `hero-mesa.avif` precargada con `fetchpriority="high"`.
