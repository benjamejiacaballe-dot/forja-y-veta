# Estrategia de WhatsApp Único Compartido y Automatización — Forja y Veta

Usás **un solo número nuevo de WhatsApp Business** para atender tanto **Forja y Veta** como **Código Propio**, manteniendo dos webs, dos Facebook y dos Instagram completamente separados.

## 1. Por qué funciona (y la regla de Meta Business)
- **Limitación real de Meta:** no podés vincular el mismo número de WhatsApp Business como botón nativo simultáneo en dos Páginas de Facebook distintas.
- **Solución limpia:** cada Instagram y Facebook pone **un solo enlace** hacia su propia página web (`Forja y Veta` o `Código Propio`). Desde cada web, el botón de WhatsApp abre `wa.me/<TU_NUMERO>` con un **encabezado automático** que identifica el negocio al instante:
  - Desde Forja y Veta: `[FORJA Y VETA — Carpintería madera y metal]`
  - Desde Código Propio: `[CÓDIGO PROPIO — Diseño web a medida]`

## 2. Perfil de WhatsApp Business (neutro y ordenado)
- **Nombre de empresa sugerido:** `Forja y Veta | Código Propio` *(o tu nombre/estudio para que quien escriba directo no se confunda)*
- **Mensaje de bienvenida (cuando alguien escribe sin prefijo):**
  > ¡Hola! Gracias por escribir. Atendemos dos proyectos desde este número en Salta Capital:
  >
  > **1** — **Forja y Veta** (muebles en madera y metal a medida, estructuras grandes y soldadura a domicilio; no hacemos puertas ni portones).
  > **2** — **Código Propio** (páginas web a medida, tiendas online y automatización de WhatsApp).
  >
  > Respondé **1** o **2** (o contame qué necesitás) y te atiendo al instante.

## 3. Etiquetas Separadas por Negocio
- **Forja y Veta:** `FV Nuevo lead` | `FV Esperando medidas` | `FV Presupuesto enviado` | `FV Seña recibida` | `FV En obra` | `FV Entregado`
- **Código Propio:** `CP Consulta nueva` | `CP Diagnóstico 24 h` | `CP Propuesta enviada` | `CP Entregable día 15` | `CP Publicado`

## 4. Línea Activa y Bot Oficial (WhatsApp Cloud API)
El número compartido ya está activo en ambos sitios y en el servicio `salta-whatsapp-bot`:
- `WHATSAPP_NUMBER`: `5493876856402`
- `WHATSAPP_DISPLAY`: `+54 9 387 685-6402`

La web consulta `/api/public-config` al cargar y activa el botón directo `https://wa.me/5493876856402?text=...` automáticamente. Para conectar el bot oficial en Meta for Developers, configurá el webhook HTTPS (`/webhook`) del servicio `salta-whatsapp-bot` junto con los secretos `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN` en Cloud Run (nunca en Git).
