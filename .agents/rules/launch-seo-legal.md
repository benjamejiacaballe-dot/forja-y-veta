---
trigger: manual
description: Checklist manual previo a producción para Core Web Vitals 2026, Open Graph, Schema.org, CMP simétrico con GPC y normativa argentina (Ley 25.326, Ley 24.240, Res. 424/2020 y Disp. 3/2026).
---

# Checklist de Lanzamiento, SEO Técnico 2026 y Legal Argentina

1. **Core Web Vitals 2026:** Verificar LCP `<= 2.5s`, INP `<= 200ms` y CLS `<= 0.1` en móvil. Confirmar preload de `hero-mesa.avif` (`fetchpriority="high"`), `<picture>` AVIF + WebP con dimensiones explícitas, MapLibre lazy vía `IntersectionObserver` y fuentes WOFF2 autoalojadas sin CDN externo.
2. **Open Graph y rastreo:** Confirmar `og:image` JPG `1200×630` `< 300 KB`, `og:image:width`, `og:image:height`, `og:image:alt` y query de versión. Revisar `robots.txt` y `sitemap.xml` incluyendo `/`, `/privacidad`, `/terminos`, `/cookies` y `/arrepentimiento` con `lastmod` vigente.
3. **Schema.org 2026:** JSON-LD `@graph` con `HomeAndConstructionBusiness`, `Organization`, `BreadcrumbList`, `OfferCatalog` y `FAQPage` conciso (reflejando texto visible), **sin** `AggregateRating` autodeclarado. Incluir `nonce="__CSP_NONCE__"`.
4. **Privacidad y CMP:** Banner con botones visualmente simétricos **"Aceptar"** y **"Rechazar"** (`.btn-cmp`), respeto automático a `navigator.globalPrivacyControl === true`, y bloqueo real de `/api/events` hasta consentimiento expreso (`analytics === true`).
5. **Cumplimiento legal Argentina:**
   - Enlace visible **"Botón de Arrepentimiento"** desde el primer acceso (`/arrepentimiento`), sin login previo, comprobante `AR-FV-YYYYMMDD-XXXX`, aviso de 10 días corridos, confirmación en 24 h, verificación razonable Disp. 3/2026 y excepción **Art. 1116 CCyC** para carpintería a medida iniciada.
   - `privacidad.html` con **Ley 25.326** completa (acceso 10 días corridos, rectificación/supresión 5 días hábiles, **AAIP**).
6. **Atribución y verificación final:** UTMs capturados en `sessionStorage` (`fv_utm_v1`) y enviados solo en `POST /api/quote-estimate` (nunca pegados como `?utm_` en `wa.me/`). Ejecutar `npm run check`, `node scripts/secret-scan.mjs` y `node scripts/antigravity-stop-gate.mjs`.
