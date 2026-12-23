# Componentes Móviles — Vocabulario UX Exacto (Video 7)

La mayoría de los clientes llegan desde Instagram o Facebook usando el celular. La Landing Page de Forja y Veta implementa los componentes nativos de experiencia móvil con sus nombres técnicos exactos:

| Componente | Implementación en Forja y Veta |
| --- | --- |
| **Tab bar** | Barra inferior fija visible solo en móvil (`<= 768px`) con 4 accesos claros: `Inicio`, `Trabajos`, `Cotizar`, `Cobertura`. |
| **Bottom sheet** | Panel deslizable desde la parte inferior para cambiar filtro rápido del catálogo, consultar la cotización del dólar blue o revisar el detalle de cobertura sin perder el lugar en la página. |
| **FAB (Floating Action Button)** | Botón circular flotante en `#FF4832` con icono de escuadra/mensaje (`aria-label="Cotizar trabajo"`) para saltar directo al cotizador desde cualquier sección. |
| **Snackbar** | Aviso breve en la parte inferior al copiar el presupuesto estructurado al portapapeles, aplicar filtros o reiniciar el cotizador (incluye botón `DESHACER` al vaciar datos del formulario). |
| **Validación mobile-first** | Campos numéricos con `inputmode="numeric"`, áreas táctiles mínimas de `44×44 px` y resumen sticky del paso actual. |
| **Respeto a movimiento reducido** | El efecto parallax del hero se desactiva automáticamente si el usuario tiene `prefers-reduced-motion: reduce`. |
