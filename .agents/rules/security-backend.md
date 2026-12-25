---
trigger: model_decision
description: Controles obligatorios de ciberseguridad para server.js, APIs Express 5, CSP con nonce, Zod v4, rate limiting, Turnstile y manejo seguro de secretos.
---

# Reglas de Seguridad Backend y Datos

1. **CSP criptográfico por petición:** Generar nonce de 16 bytes aleatorios (`crypto.randomBytes(16).toString('base64')`) por petición y aplicarlo en `script-src 'nonce-${nonce}' 'strict-dynamic'`, `style-src 'self' 'unsafe-inline'`, `worker-src 'self' blob:`, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'self'`, `object-src 'none'`. Inyectar `__CSP_NONCE__` en toda respuesta HTML (incluidas rutas bloqueadas y 404).
2. **Cabeceras HTTP de servidor:** Configurar `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()` y HSTS en producción (`IS_PROD`).
3. **Validación estricta anti mass-assignment:** Validar todo body de `/api/*` con esquemas Zod v4 `.strict()`. Rechazar campos desconocidos, honeypot `company_website` relleno, JSON inválido (`400`) y payloads mayores a `16kb` (`413`). Mantener idéntica la matemática USD/ARS y rangos del cotizador.
4. **Abuso y protección de memoria:** Acotar el `Map` de rate limiting (`MAX_RATE_BUCKETS = 5000`) desalojando la entrada más antigua si se llena. Verificar Cloudflare Turnstile en servidor (`siteverify`) cuando `process.env.TURNSTILE_SECRET_KEY` esté configurada.
5. **Privacidad en logs y secretos:** Nunca devolver stack traces internos al cliente ni registrar PII (nombres, contactos, direcciones o tokens) en logs JSON. Prohibido exponer o commitear `.env*` reales o credenciales.
6. **Si en el futuro se agrega base de datos:** Activar RLS en la misma migración, prohibir `USING (true)` en tablas privadas, usar `(select auth.uid())` y nunca exponer claves privilegiadas en frontend.
