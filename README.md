# Forja y Veta — Web y Kit de Redes (`@forjayveta`)

Página web a medida, armador interactivo de piezas en madera y metal, cotizador en 3 pasos y kits listos para Facebook, Instagram y WhatsApp Business en **Salta Capital, Argentina**.

## Qué incluye
- **Catálogo de 7 rubros** (mesas, escritorios, estanterías, barras/islas, mobiliario a propuesta, estructuras grandes en casa y soldadura a domicilio). **No incluye puertas ni portones.**
- **Armador interactivo (`#armador`)**: selección por botones de pieza, `Madera + Metal` / `Solo Madera` / `Solo Metal`, especie de madera, perfil de acero y extras con capacidad orientativa en kg, barras de rigidez/humedad/mantenimiento, beneficios dinámicos y comparativa frente a frente.
- **Cotizador en 3 pasos**: conectado a `POST /api/quote-estimate` con precios orientativos en ARS calculados al dólar blue.
- **Mapa de cobertura Salta Capital**: MapLibre GL JS + OpenFreeMap (sin API key) con paleta industrial.
- **Seguridad y SEO**: rate limit (`429`), CSP y cabeceras de seguridad, validación/sanitización, honeypot antispam, `GET /api/public-config`, páginas legales (`/privacidad`, `/terminos`, `/cookies`), `404` personalizada, `robots.txt` y `sitemap.xml` dinámicos.

## Cómo ejecutar localmente
```bash
bun install   # o npm install
npm run check
npm start
```

## Cómo activar el número único compartido de WhatsApp o actualizar el dólar blue
Podés hacerlo sin tocar el código configurando variables de entorno en Google Cloud Run (o editando [siteConfig.js](03_web_src/scripts/siteConfig.js)):
- `WHATSAPP_NUMBER` (ej. `5493875123456`, sin `+` ni espacios)
- `WHATSAPP_DISPLAY` (ej. `+54 9 387 512-3456`)
- `DOLAR_BLUE_ARS` (ej. `1705`)
- `DOLAR_BLUE_DATE` (ej. `23/12/2026`)

Todos los mensajes salientes empiezan automáticamente con `[FORJA Y VETA — Carpintería madera y metal]` para distinguirlos de consultas de Código Propio en el mismo número.
