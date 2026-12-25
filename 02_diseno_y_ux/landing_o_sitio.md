# Decisión de Estructura — Landing Page (Video 8)

## ¿Por qué arrancamos con una Landing Page?
Según la Guía Maestra (Video 8), una **Landing Page** funciona como un vendedor enfocado en un único objetivo comercial: que quien entra desde Instagram, Facebook o anuncios **revise referencias reales en pesos, entienda cómo trabajamos por encargo (sin local al público) y pida su cotización guiada en menos de un minuto**.

## Arquitectura de la Página
1. **Hero Monumental (6 pasos premium, Video 4):** Tipografía gigante edge-to-edge (`FORJA Y VETA`), mesa de comedor de estudio al centro sobre la tipografía, iluminación realista y sombra de contacto, datos mínimos en las 4 esquinas, 60 % de aire visual, **una sola barra `glassmorphism`** con la acción principal y **un solo movimiento sutil** de parallax vertical al desplazar.
2. **Catálogo con Precios de Referencia en ARS:** Filtros rápidos (`Todos`, `Muebles`, `Estructuras`, `Soldadura`), galería editorial asimétrica de los 7 rubros y conversión automática desde dólar blue (`siteConfig.js`).
3. **Modalidad a Medida y a Domicilio:** Explicación transparente por encargo y sin talles estándar: fabricación en taller a puerta cerrada (sin local ni atención al público) o montaje directo en obra, qué se entrega y por qué excluimos puertas y portones.
4. **Cotizador Interactivo en 3 Pasos (inspirado en Video 3):**
   - Elegí el trabajo.
   - Indicá medidas en cm (o pedí visita para medir) y combinación de madera y hierro.
   - Dejá zona/barrio y nota breve para obtener el rango orientativo ARS y el mensaje estructurado listo para WhatsApp.
5. **Mapa Interactivo de Cobertura Salta Capital (Video 9):** MapLibre GL JS + OpenFreeMap pintado con la paleta industrial (`#17191C`, `#929DA7`, `#FF4832`), marcador circular propio y tarjeta desplegable de zonas y horarios. Sin clave API.
6. **Preguntas Frecuentes y Footer Legal:** Acordeón honesto y enlaces a `/privacidad`, `/terminos` y `/cookies`.

## Evolución Futura a Sitio Web Completo
Cuando Forja y Veta sume 8–12 fotografías propias de obras entregadas en Salta, esta misma base puede expandirse hacia secciones independientes (`/obras`, `/proceso`, `/empresas-y-locales`) sin tirar nada del código actual.
