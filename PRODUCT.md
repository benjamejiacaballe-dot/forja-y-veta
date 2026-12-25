# PRODUCT.md — Brief Verificado de Forja y Veta

## Identidad Comercial
- **Nombre:** Forja y Veta
- **Usuario (`@handle`):** `@forjayveta`
- **Arquetipo de negocio:** Servicio / oficio artesanal a medida (carpintería en madera y acero estructural).
- **Ubicación base:** Salta Capital, Argentina.
- **Horarios de atención y coordinación:** Lunes a sábado, 09:00 a 19:00.
- **WhatsApp:** Línea oficial activa `+54 9 387 685-6402` (`wa.me/5493876856402`). Configurable sin recompilar vía variables de entorno `WHATSAPP_NUMBER` y `WHATSAPP_DISPLAY`.
- **CTA único principal:** Cotizar trabajo (`#cotizador` -> mensaje estructurado con prefijo `[FORJA Y VETA — Carpintería madera y metal]`).

## Modalidad y Límites Operativos (hechos verificados)
- **Fabricación en taller a puerta cerrada por encargo:** No contamos con local comercial ni taller físico abierto al público para visitas.
- **Sin talles estándar:** Toda pieza se dimensiona desde cero según las medidas reales del espacio.
- **Dónde se construye:** Los muebles se fabrican en taller a puerta cerrada exclusivamente por encargo; las estructuras grandes y los arreglos de soldadura se ejecutan directamente en el domicilio u obra del cliente.
- **Proceso de soldadura exclusivo:** Únicamente **soldadura por arco eléctrico (electrodo revestido)**. En el plano técnico SVG se etiqueta `'ARCO ELÉC.'`.
- **Exclusión explícita:** **NO fabricamos ni reparamos puertas ni portones.**
- **Honestidad editorial:** Cero testimonios inventados, cero reseñas autodeclaradas, cero métricas o contadores ficticios de clientes.

## Zonas de Cobertura Habitual
- Toda Salta Capital: Zona Sur (Limache, Santa Ana, El Tribuno, Intersindical, San Remo, San Luis), Zona Norte (Castañares, Ciudad del Milagro, Huaico, Parque Belgrano), Centro, Tres Cerritos, Grand Bourg.
- Alrededores: San Lorenzo, Vaqueros, Cerrillos.

## Tipo de Cambio de Referencia
- **Dólar blue de referencia:** `$1.705 ARS` (relevado el `23/12/2026`).
- **Redondeo:** Todos los valores ARS se calculan desde la base USD × dólar blue y se redondean al millar más cercano (`Math.round(v / 1000) * 1000`).
- Los precios publicados son orientativos; el presupuesto final cerrado se confirma por escrito tras validar fotos/medidas exactas o visita técnica.

## Los 7 Servicios Base y Precios Referenciales
| ID | Servicio | Categoría | Base USD | Rango ARS ref. (`$1.705`) | Modalidad |
| --- | --- | --- | --- | --- | --- |
| `mesas` | Mesas de comedor y ratonas | Muebles | 320 – 680 | `$546.000` – `$1.159.000` | Fabricación en taller por encargo |
| `escritorios` | Escritorios y estaciones de trabajo | Muebles | 220 – 480 | `$375.000` – `$818.000` | Fabricación en taller por encargo |
| `estanterias` | Estanterías, bibliotecas y racks | Muebles | 260 – 620 | `$443.000` – `$1.057.000` | Fabricación en taller o armado en casa |
| `barras` | Barras desayunadoras e islas | Muebles | 380 – 790 | `$648.000` – `$1.347.000` | Fabricación en taller por encargo |
| `propuesta` | Mobiliario a propuesta y locales | Muebles | 350 – 950 | `$597.000` – `$1.620.000` | Fabricación en taller + colocación |
| `estructuras` | Estructuras grandes en la casa | Estructuras | 580 – 1.950 | `$989.000` – `$3.325.000` | Obra directa en domicilio |
| `soldadura` | Arreglos de soldadura a domicilio | Soldadura | 45 – 190 | `$77.000` – `$324.000` | Trabajo directo en domicilio |

## Activos Fotográficos Únicos (`#proyectos` — 12 piezas distintas)
Cada uno de los 12 proyectos en `03_web_src/scripts/siteConfig.js` usa una fotografía única disponible en AVIF y WebP:
1. `hero-mesa` — Mesa comedor familiar 8 personas
2. `mesa-ratona` — Mesa ratona industrial doble nivel
3. `escritorio-l` — Escritorio en L doble monitor
4. `escritorio` — Escritorio estudio compacto
5. `estanteria` — Biblioteca piso-techo con crucetas
6. `rack-tv` — Rack TV y equipo de audio
7. `barra-isla` — Isla desayunadora cocina abierta
8. `barra-quincho` — Barra de quincho exterior UV
9. `mostrador-local` — Mostrador para cafetería o comercio
10. `pergola` — Pérgola residencial de patio
11. `escalera-entrepiso` — Escalera de hierro y entrepiso liviano
12. `soldadura` — Refuerzo y soldadura por arco eléctrico a domicilio

## Marco Legal (Argentina)
- **Ley 25.326 (PDPA):** Consentimiento libre, expreso e informado; finalidad declarada; acceso en 10 días corridos; rectificación o supresión en 5 días hábiles; autoridad de control **AAIP**.
- **Ley 24.240 Art. 34, Res. 424/2020 y Disp. 3/2026:** Enlace visible **"Botón de Arrepentimiento"** desde el primer acceso (`/arrepentimiento`), sin login previo, ventana de 10 días corridos, código de trámite en 24 h (`AR-FV-YYYYMMDD-XXXX`).
- **Excepción Art. 1116 CCyC:** Los trabajos de carpintería fabricados a medida conforme a especificaciones del cliente quedan exceptuados de revocación una vez iniciada la fabricación o corte de materiales; las señas previas al inicio pueden revocarse.
