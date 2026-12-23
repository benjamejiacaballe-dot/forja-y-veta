# Textos, Servicios y Precios de Referencia — Forja y Veta

## Alcance Comercial
Forja y Veta fabrica muebles a medida en madera maciza y acero estructural, levanta estructuras grandes dentro del hogar y realiza arreglos de soldadura a domicilio en **Salta Capital y alrededores** (Tres Cerritos, Grand Bourg, Zona Norte, Zona Sur, San Lorenzo, Vaqueros, Cerrillos).

**Exclusión explícita:** No fabricamos ni reparamos **puertas ni portones**. Nos especializamos en mobiliario, estructuras habitables y soldadura de mantenimiento o refuerzo.

## Tipo de Cambio de Referencia
- **Dólar blue de referencia:** `$1.705 ARS` (relevado el `23/12/2026`).
- **Centralización:** Tanto la cotización como el número de WhatsApp viven en `03_web_src/scripts/siteConfig.js`. Al editar `dolarBlueArs` y `dolarBlueDate`, todos los precios en la web y en el cotizador se recalculan automáticamente y se redondean al millar más cercano.
- Los valores son **orientativos** y corresponden a un trabajo base a medida; el presupuesto final cerrado se confirma tras revisar fotos y medidas exactas (o visita técnica en domicilio).

## Catálogo de Servicios (7 Rubros Prioritarios)
| ID | Servicio | Categoría | Base USD | Rango Referencial ARS (`$1.705`) | Modalidad |
| --- | --- | --- | --- | --- | --- |
| `mesas` | Mesas de comedor y ratonas | Muebles | 320 – 680 | `$546.000` – `$1.159.000` | Madera maciza + caño estructural a medida |
| `escritorios` | Escritorios y estaciones de trabajo | Muebles | 220 – 480 | `$375.000` – `$818.000` | Para home office o estudio con pasacables |
| `estanterias` | Estanterías, bibliotecas y racks | Muebles | 260 – 620 | `$443.000` – `$1.057.000` | Módulos piso-techo o pared a pared |
| `barras` | Barras desayunadoras e islas | Muebles | 380 – 790 | `$648.000` – `$1.347.000` | Mesada gruesa, refuerzos y apoyapiés |
| `propuesta` | Mobiliario a propuesta y locales | Muebles | 350 – 950 | `$597.000` – `$1.620.000` | Barras, mostradores, mesas para cafés o tiendas |
| `estructuras` | Estructuras grandes en la casa | Estructuras | 580 – 1.950 | `$989.000` – `$3.325.000` | Pérgolas, galerías, entrepisos livianos, escaleras y divisiones |
| `soldadura` | Arreglos de soldadura a domicilio | Soldadura | 45 – 190 | `$77.000` – `$324.000` | Refuerzos, reparaciones y uniones en el lugar (sin puertas ni portones) |

## Datos de Contacto Editables
- **WhatsApp:** Pendiente de adquisición de línea nueva (`+54 9 387 XXX-XXXX`). Mientras `whatsappConfigured` sea `false` en `siteConfig.js`, la web copia el presupuesto estructurado al portapapeles y muestra un `snackbar` para enviarlo en cuanto cargues el número.
- **Horarios sugeridos:** Lunes a sábado, 09:00 a 19:00 (visitas y trabajos a domicilio coordinados previamente).
- **Dirección:** Sin local ni taller al público — Cobertura en toda Salta Capital.

## Cómo Actualizar Precios y Contacto
Abrí `03_web_src/scripts/siteConfig.js` y cambiá:
1. `dolarBlueArs`: poné la cotización vigente del día.
2. `dolarBlueDate`: fecha de actualización.
3. `whatsappNumber`: formato internacional sin `+` ni espacios (ejemplo: `5493875123456`).
4. `whatsappDisplay`: cómo se muestra al usuario (ejemplo: `+54 9 387 512-3456`).
5. `whatsappConfigured`: cambiá de `false` a `true`.
