# AGENTS.md — Constitución Técnica de Forja y Veta

## Referencias Canónicas (leer antes de diseñar o editar UI)
- Brief y hechos verificados del negocio: `@PRODUCT.md`
- Sistema de diseño y tokens APCA/WCAG: `@DESIGN.md`

## Stack y Arquitectura
- **Runtime / Servidor:** Node.js `>=20` (entorno verificado Node 22) + Express `^5.1.0` + `compression` + Zod `^4.6.7` (CommonJS en `server.js`).
- **Frontend:** Vanilla HTML5 + CSS3 + JavaScript (ES2022) sin framework ni bundler, servido desde `03_web_src/`.
- **Mapas:** MapLibre GL JS `5.24.2` autoalojado en `03_web_src/vendor/maplibre/` con carga diferida vía `IntersectionObserver` y teselas OpenFreeMap (`https://tiles.openfreemap.org/styles/liberty`, atribución ODbL visible).
- **Activos y Tipografías:** `<picture>` con AVIF + respaldo WebP en `03_web_src/assets/`; fuentes WOFF2 autoalojadas (`Archivo Black`, `Archivo` variable, `IBM Plex Mono`) en `03_web_src/fonts/`.

## Estructura del Repositorio
- `server.js`: Servidor Express 5, CSP con nonce criptográfico por petición, cabeceras de seguridad, rate limiter acotado, validación Zod v4 `.strict()`, APIs (`/api/quote-estimate`, `/api/public-config`, `/api/events`, `/api/arrepentimiento`), rutas legales y plantillas HTML dinámicas.
- `03_web_src/index.html`, `404.html`, `legal/{privacidad,terminos,cookies,arrepentimiento}.html`: Vistas HTML semánticas con `nonce="__CSP_NONCE__"`.
- `03_web_src/styles/main.css`: Sistema visual Industrial auditado con WCAG 2.2 AA + APCA.
- `03_web_src/scripts/{siteConfig,examples,builder,app,arrepentimiento}.js`: Configuración pública, galería de 12 ejemplos únicos, armador interactivo SVG, cotizador/CMP/UTM y trámite de arrepentimiento.
- `03_web_src/mapa/salta-map.js`: Inicialización lazy de MapLibre GL JS v5.24.2 con `setDOMContent`.
- `scripts/`: Puertas deterministas de seguridad (`antigravity-safety-gate.mjs`), escaneo de secretos (`secret-scan.mjs`) y gate de cierre (`antigravity-stop-gate.mjs`).
- `.agents/`: Reglas modulares (`rules/*.md`), auditor de diseño (`agents/design-auditor.md`) y `hooks.json`.

## Comandos Verificables
- Iniciar servidor local: `npm start`
- Verificación de sintaxis JS/MJS: `npm run check`
- Escaneo de secretos (árbol + historial Git): `node scripts/secret-scan.mjs`
- Gate de finalización: `node scripts/antigravity-stop-gate.mjs`

## Estilo de Código (Fragmento Canónico)
```js
// Construcción DOM segura: sin innerHTML, setHTML ni atributos on*=
const card = document.createElement('article');
card.className = 'work-item';
const title = document.createElement('h3');
title.textContent = service.name;
card.appendChild(title);
```
- **Seguridad DOM:** Prohibido `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `setHTML`, `document.write` y manejadores `on*=`. Usar `document.createElement` / `document.createElementNS`, `textContent`, `replaceChildren` y `popup.setDOMContent`.
- **Fuentes y CDN:** Sin enlaces externos a Google Fonts ni `unpkg.com`. Todo `<script>` HTML lleva `nonce="__CSP_NONCE__"`.
- **Contraste APCA:** Usar `--text-secondary: #C8CED3`, `--text-muted: #ABB5BE`, `--accent-text: #FF9485`. Nunca usar `#929DA7` ni `#FF4832` como color de texto sobre fondos oscuros.
- **Idioma y precisión técnica:** Español argentino natural (voseo). Exclusivamente **soldadura por arco eléctrico (electrodo revestido)** y etiqueta SVG `'ARCO ELÉC.'`. Exclusión explícita de puertas y portones.

## Flujo Git y Despliegue
- No crear `Dockerfile`.
- Mantener `.gcloudignore` con rutas ancladas `/.agents/` y `/scripts/` para no excluir `03_web_src/scripts/`.
- Ejecutar `npm run check` y `node scripts/secret-scan.mjs` antes de commitear o desplegar.

## Límites de Operación (3 Niveles)

### SIEMPRE HACER (sin preguntar)
- Preservar intactos los precios base USD/ARS, el redondeo al millar y la matemática del cotizador al dólar blue `$1.705` (`23/12/2026`).
- Conservar las 12 fotos únicas en `#proyectos`, la modalidad de fabricación en taller a puerta cerrada por encargo (sin local ni taller físico abierto al público ni talles estándar), y el aviso de exclusión de puertas y portones.
- Correr `npm run check`, `node scripts/secret-scan.mjs` y `node scripts/antigravity-stop-gate.mjs` tras cada cambio estructural.

### PREGUNTAR PRIMERO (pausar y esperar confirmación)
- Cambiar precios base USD, fórmulas de cotización, rutas públicas SEO/slugs o textos legales vinculantes.
- Instalar dependencias npm nuevas o modificar servicios externos / facturación / dominios.

### NUNCA HACER (detención absoluta)
- Commitear `.env*` reales, claves privadas, tokens o `service_role`.
- Usar `innerHTML`, `setHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` o `eval`.
- Agregar enlaces a Google Fonts o `unpkg.com`, o crear un `Dockerfile`.
- Ofrecer, dibujar o cotizar puertas o portones.
- Mencionar otros procesos de soldadura distintos de arco eléctrico con electrodo revestido.
- Tocar directorios fuera de `/home/antigravity/forja-y-veta/`.
