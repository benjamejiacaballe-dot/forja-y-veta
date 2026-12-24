'use strict';

const path = require('path');
const fs = require('fs');
const express = require('express');
const compression = require('compression');

const app = express();
const ROOT_DIR = __dirname;
const WEB_DIR = path.join(ROOT_DIR, '03_web_src');
const PORT = Number.parseInt(process.env.PORT || '8080', 10) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const IS_PROD = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

// Fuente de verdad de cotización y configuración pública (sin secretos ni claves en frontend)
const DOLAR_BLUE_ARS = Number.parseFloat(process.env.DOLAR_BLUE_ARS || '1705') || 1705;
const DOLAR_BLUE_DATE = sanitizeEnvLabel(process.env.DOLAR_BLUE_DATE, '23/12/2026');
const RAW_WA_NUMBER = String(process.env.WHATSAPP_NUMBER || '').replace(/[^\d]/g, '');
const WA_CONFIGURED = /^\d{10,15}$/.test(RAW_WA_NUMBER);
const WHATSAPP_NUMBER = WA_CONFIGURED ? RAW_WA_NUMBER : '5493870000000';
const WHATSAPP_DISPLAY = sanitizeEnvLabel(
  process.env.WHATSAPP_DISPLAY,
  WA_CONFIGURED ? `+${RAW_WA_NUMBER}` : '+54 9 387 XXX-XXXX (próximamente)'
);
const DEFAULT_PUBLIC_ORIGIN = 'https://forjayveta.cloud.run';

function sanitizeEnvLabel(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 80);
  return cleaned || fallback;
}

function resolvePublicOrigin(req) {
  const envUrl = String(process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(envUrl)) {
    return envUrl;
  }
  const host = String(req.get('host') || '').trim();
  if (/^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(host)) {
    const proto = req.get('x-forwarded-proto') === 'http' && !IS_PROD ? 'http' : (IS_PROD ? 'https' : req.protocol || 'http');
    return `${proto}://${host}`;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

const SERVICES = Object.freeze({
  mesas: {
    id: 'mesas',
    name: 'Mesas de comedor y ratonas',
    baseUsdMin: 320,
    baseUsdMax: 680,
    baseAreaCm2: 180 * 90,
  },
  escritorios: {
    id: 'escritorios',
    name: 'Escritorios y estaciones de trabajo',
    baseUsdMin: 220,
    baseUsdMax: 480,
    baseAreaCm2: 140 * 70,
  },
  estanterias: {
    id: 'estanterias',
    name: 'Estanterías, bibliotecas y racks',
    baseUsdMin: 260,
    baseUsdMax: 620,
    baseAreaCm2: 150 * 200,
  },
  barras: {
    id: 'barras',
    name: 'Barras desayunadoras e islas',
    baseUsdMin: 380,
    baseUsdMax: 790,
    baseAreaCm2: 180 * 65,
  },
  propuesta: {
    id: 'propuesta',
    name: 'Mobiliario a propuesta y locales',
    baseUsdMin: 350,
    baseUsdMax: 950,
    baseAreaCm2: 200 * 90,
  },
  estructuras: {
    id: 'estructuras',
    name: 'Estructuras grandes en la casa',
    baseUsdMin: 580,
    baseUsdMax: 1950,
    baseAreaCm2: 400 * 300,
  },
  soldadura: {
    id: 'soldadura',
    name: 'Arreglos de soldadura a domicilio',
    baseUsdMin: 45,
    baseUsdMax: 190,
    baseAreaCm2: 100 * 100,
  },
});

const WOOD_OPTIONS = Object.freeze({
  sin_madera: { label: 'Solo metal / soldadura', factor: 0.92 },
  pino_tratado: { label: 'Pino cepillado y protegido', factor: 1.0 },
  paraiso_macizo: { label: 'Paraíso macizo', factor: 1.16 },
  petiribi_lapacho: { label: 'Petiribí / Lapacho / Guayubira', factor: 1.32 },
  a_definir: { label: 'A definir según propuesta', factor: 1.05 },
});

const METAL_OPTIONS = Object.freeze({
  negro_mate: { label: 'Hierro negro mate', factor: 1.0 },
  oxido_sellado: { label: 'Acero crudo / óxido sellado', factor: 1.06 },
  grafito_satinado: { label: 'Gris grafito satinado', factor: 1.04 },
  reparacion_existente: { label: 'Sobre estructura existente', factor: 1.0 },
  a_definir: { label: 'A definir en presupuesto', factor: 1.0 },
});

const MATERIAL_MODES = Object.freeze({
  madera_metal: { label: 'Madera + Metal', factor: 1.0 },
  solo_madera: { label: 'Solo Madera', factor: 0.96 },
  solo_metal: { label: 'Solo Metal', factor: 0.92 },
});

const STEEL_PROFILES = Object.freeze({
  cano_30: { label: 'Caño estructural 30×30 mm', factor: 1.0 },
  cano_50: { label: 'Caño reforzado 50×50 / 60×40 mm', factor: 1.12 },
  perfil_upn: { label: 'Perfil estructural UPN / IPN', factor: 1.28 },
});

const WOOD_TONES = Object.freeze({
  natural_mate: { label: 'Natural mate' },
  roble_miel: { label: 'Roble miel' },
  nogal_clasico: { label: 'Nogal clásico' },
  lapacho_oscuro: { label: 'Lapacho oscuro' },
  a_definir: { label: 'A definir' },
});

const BUILDER_ADDONS = Object.freeze({
  pasacables: { label: 'Pasacables + bandeja oculta', usd: 28 },
  regatones: { label: 'Regatones niveladores', usd: 18 },
  crucetas: { label: 'Crucetas de refuerzo', usd: 35 },
  tratamiento_ext: { label: 'Protección exterior UV y antióxido', usd: 45 },
  estante_apoyapies: { label: 'Estante inferior / apoyapiés', usd: 42 },
  doble_espesor: { label: 'Tapa doble espesor (40 mm)', usd: 52 },
  bandeja_teclado: { label: 'Bandeja deslizable / cajón metálico', usd: 34 },
});

const ALLOWED_EVENTS = new Set([
  'quote_step',
  'quote_submitted',
  'whatsapp_copy',
  'catalog_filter',
  'builder_preset',
  'builder_interact',
]);

// Utilidad de logging estructurado JSON (Video 2, control 10)
function logEvent(level, payload) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: 'forja-y-veta-web',
    ...payload,
  };
  process.stdout.write(`${JSON.stringify(entry)}\n`);
}

function roundToThousand(value) {
  return Math.round(value / 1000) * 1000;
}

function formatArs(value) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(roundToThousand(value));
}

function sanitizeText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

// 1. Ocultar cabecera de tecnología y confiar en proxy HTTPS en Cloud Run
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(compression());
app.use(express.json({ limit: '16kb', strict: true }));

// 2. Forzar HTTPS en producción detrás de proxy (Video 6, ítem 4)
app.use((req, res, next) => {
  if (IS_PROD) {
    const proto = req.get('x-forwarded-proto');
    if (proto === 'http') {
      const host = req.get('host');
      if (host && /^[a-zA-Z0-9.:-]+$/.test(host)) {
        return res.redirect(301, `https://${host}${req.originalUrl}`);
      }
    }
  }
  return next();
});

// 3. Cabeceras de seguridad y CSP (Video 2 y Video 6)
const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self' https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https://tiles.openfreemap.org",
  "connect-src 'self' https://tiles.openfreemap.org https://unpkg.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP_HEADER);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (IS_PROD) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// 4. Registro de peticiones sin PII
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (req.path.startsWith('/assets/') && res.statusCode < 400) return;
    logEvent('info', {
      event: 'http_request',
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - start,
    });
  });
  next();
});

// 5. Rate limiter por IP en memoria para /api/* (Video 2, control 1)
const rateBuckets = new Map();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 20;

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    if (now - bucket.start > RATE_WINDOW_MS * 2) {
      rateBuckets.delete(key);
    }
  }
}, RATE_WINDOW_MS).unref();

function apiRateLimiter(req, res, next) {
  const ip = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
  const now = Date.now();
  const entry = rateBuckets.get(ip);

  if (!entry || now - entry.start >= RATE_WINDOW_MS) {
    rateBuckets.set(ip, { start: now, count: 1 });
    return next();
  }

  entry.count += 1;
  if (entry.count > RATE_MAX_REQUESTS) {
    const retryAfter = Math.max(1, Math.ceil((entry.start + RATE_WINDOW_MS - now) / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    logEvent('warn', { event: 'rate_limit_exceeded', path: req.path, status: 429 });
    return res.status(429).json({
      error: 'Recibimos demasiadas solicitudes seguidas. Esperá un momento y volvé a intentar.',
    });
  }
  return next();
}

app.use('/api', apiRateLimiter);

// 6. Bloqueo de rutas administrativas/debug sensibles (Video 2, control 9)
app.use(['/admin', '/debug', '/.env', '/.git', '/server.js', '/package.json'], (_req, res) => {
  logEvent('warn', { event: 'blocked_sensitive_path', status: 404 });
  return res.status(404).sendFile(path.join(WEB_DIR, '404.html'));
});

// 7. API de cálculo de presupuesto orientativo ARS al dólar blue (validación + antispam)
app.post('/api/quote-estimate', (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Revisá los datos ingresados e intentá nuevamente.' });
  }

  // Honeypot antispam (Video 6, ítem 18)
  if (typeof body.company_website === 'string' && body.company_website.trim().length > 0) {
    logEvent('warn', { event: 'honeypot_triggered', path: req.path });
    return res.status(400).json({ error: 'No pudimos validar tu solicitud. Intentá nuevamente.' });
  }

  const serviceId = sanitizeText(body.serviceId, 32);
  const service = SERVICES[serviceId];
  if (!service) {
    return res.status(400).json({ error: 'Elegí un tipo de trabajo válido de la lista.' });
  }

  const needsVisit = Boolean(body.needsVisit);
  let widthCm = null;
  let depthCm = null;
  let heightCm = null;
  let sizeFactor = 1.0;

  if (!needsVisit) {
    widthCm = Number(body.widthCm);
    depthCm = Number(body.depthCm);
    heightCm = body.heightCm !== undefined && body.heightCm !== '' && body.heightCm !== null
      ? Number(body.heightCm)
      : null;

    if (!Number.isFinite(widthCm) || widthCm < 20 || widthCm > 1200) {
      return res.status(400).json({ error: 'El largo o ancho debe estar entre 20 y 1200 cm.' });
    }
    if (!Number.isFinite(depthCm) || depthCm < 20 || depthCm > 1200) {
      return res.status(400).json({ error: 'La profundidad o segundo lado debe estar entre 20 y 1200 cm.' });
    }
    if (heightCm !== null && (!Number.isFinite(heightCm) || heightCm < 20 || heightCm > 600)) {
      return res.status(400).json({ error: 'La altura debe estar entre 20 y 600 cm.' });
    }

    const ratio = (widthCm * depthCm) / service.baseAreaCm2;
    sizeFactor = Math.max(0.75, Math.min(2.15, Math.pow(ratio, 0.52)));
  }

  const woodKey = sanitizeText(body.woodType, 32);
  const woodToneKey = sanitizeText(body.woodTone, 32);
  const metalKey = sanitizeText(body.metalFinish, 32);
  const modeKey = sanitizeText(body.materialMode, 32);
  const profileKey = sanitizeText(body.steelProfile, 32);

  const materialMode = MATERIAL_MODES[modeKey] || MATERIAL_MODES.madera_metal;
  const resolvedModeKey = MATERIAL_MODES[modeKey] ? modeKey : 'madera_metal';
  const wood = resolvedModeKey === 'solo_metal'
    ? WOOD_OPTIONS.sin_madera
    : (WOOD_OPTIONS[woodKey] || WOOD_OPTIONS.a_definir);
  const resolvedWoodKey = resolvedModeKey === 'solo_metal'
    ? 'sin_madera'
    : (WOOD_OPTIONS[woodKey] ? woodKey : 'a_definir');
  const woodToneEntry = resolvedWoodKey !== 'sin_madera' && woodToneKey && WOOD_TONES[woodToneKey] && woodToneKey !== 'a_definir'
    ? WOOD_TONES[woodToneKey]
    : null;
  const woodToneLabel = woodToneEntry ? woodToneEntry.label : null;
  const metal = resolvedModeKey === 'solo_madera'
    ? METAL_OPTIONS.a_definir
    : (METAL_OPTIONS[metalKey] || METAL_OPTIONS.a_definir);
  const steelProfile = resolvedModeKey === 'solo_madera'
    ? null
    : (STEEL_PROFILES[profileKey] || STEEL_PROFILES.cano_30);

  const rawAddons = Array.isArray(body.addons) ? body.addons : [];
  const selectedAddons = [];
  const seenAddons = new Set();
  for (const a of rawAddons) {
    const k = sanitizeText(a, 32);
    if (BUILDER_ADDONS[k] && !seenAddons.has(k)) {
      seenAddons.add(k);
      selectedAddons.push(BUILDER_ADDONS[k]);
    }
  }
  const addonUsd = selectedAddons.reduce((acc, item) => acc + item.usd, 0);

  const neighborhood = sanitizeText(body.neighborhood, 80);
  const notes = sanitizeText(body.notes, 400);

  if (neighborhood.length < 2) {
    return res.status(400).json({ error: 'Indicá el barrio o zona de Salta donde va el trabajo.' });
  }

  const profileFactor = steelProfile ? steelProfile.factor : 1.0;
  const minUsd = Math.round(service.baseUsdMin * sizeFactor * materialMode.factor * wood.factor * metal.factor * profileFactor + addonUsd);
  const maxUsd = Math.round(service.baseUsdMax * sizeFactor * materialMode.factor * wood.factor * metal.factor * profileFactor + addonUsd);
  const minArs = roundToThousand(minUsd * DOLAR_BLUE_ARS);
  const maxArs = roundToThousand(maxUsd * DOLAR_BLUE_ARS);

  const dimsText = needsVisit
    ? 'A medir en visita técnica a domicilio'
    : `${Math.round(widthCm)} x ${Math.round(depthCm)}${heightCm ? ` x ${Math.round(heightCm)}` : ''} cm`;

  const blueFormatted = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(DOLAR_BLUE_ARS);
  const addonNames = selectedAddons.length > 0 ? selectedAddons.map((a) => a.label).join(', ') : 'Ninguno adicional';
  const lines = [
    '[FORJA Y VETA — Carpintería madera y metal]',
    'Hola, quiero pedir presupuesto a medida:',
    `Trabajo: ${service.name}`,
    `Combinación: ${materialMode.label}`,
    `Medidas: ${dimsText}`,
    `Madera: ${wood.label}${woodToneLabel ? ` (${woodToneLabel})` : ''}`,
    `Metal: ${metal.label}${steelProfile ? ` (${steelProfile.label})` : ''}`,
    `Extras: ${addonNames}`,
    `Zona / Barrio: ${neighborhood}, Salta Capital`,
    `Rango orientativo visto en la web: ${formatArs(minArs)} a ${formatArs(maxArs)} (ref. dólar blue $${blueFormatted})`,
  ];
  if (notes) {
    lines.push(`Detalle: ${notes}`);
  }

  logEvent('info', {
    event: 'quote_estimated',
    serviceId: service.id,
    materialMode: modeKey || 'madera_metal',
    addonCount: selectedAddons.length,
    needsVisit,
    status: 200,
  });

  return res.status(200).json({
    serviceId: service.id,
    serviceName: service.name,
    materialModeLabel: materialMode.label,
    steelProfileLabel: steelProfile ? steelProfile.label : null,
    addonsLabels: selectedAddons.map((a) => a.label),
    dolarBlueArs: DOLAR_BLUE_ARS,
    dolarBlueDate: DOLAR_BLUE_DATE,
    minUsd,
    maxUsd,
    minArs,
    maxArs,
    rangeFormatted: `${formatArs(minArs)} a ${formatArs(maxArs)}`,
    dimensionsLabel: dimsText,
    woodLabel: wood.label,
    woodToneLabel,
    metalLabel: metal.label,
    neighborhood,
    notes,
    whatsappMessage: lines.join('\n'),
  });
});

// 7b. Configuración pública dinámica (sin secretos) para actualizar WhatsApp compartido o dólar blue sin recompilar
app.get('/api/public-config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    brandTag: '[FORJA Y VETA]',
    dolarBlueArs: DOLAR_BLUE_ARS,
    dolarBlueDate: DOLAR_BLUE_DATE,
    whatsappNumber: WHATSAPP_NUMBER,
    whatsappDisplay: WHATSAPP_DISPLAY,
    whatsappConfigured: WA_CONFIGURED,
  });
});

// 8. Registro de analítica simple en lista blanca (Video 6, ítem 19)
app.post('/api/events', (req, res) => {
  const name = sanitizeText(req.body?.event, 40);
  if (!ALLOWED_EVENTS.has(name)) {
    return res.status(400).json({ error: 'Evento no válido.' });
  }
  const detail = sanitizeText(req.body?.detail, 60);
  logEvent('info', { event: 'ui_analytics', action: name, detail });
  return res.status(204).end();
});

// 9. Archivos SEO raíz y portada con origen público dinámico (canonical, og:url, og:image)
const INDEX_TEMPLATE = fs.readFileSync(path.join(WEB_DIR, 'index.html'), 'utf8');
const ROBOTS_TEMPLATE = fs.readFileSync(path.join(ROOT_DIR, 'robots.txt'), 'utf8');
const SITEMAP_TEMPLATE = fs.readFileSync(path.join(ROOT_DIR, 'sitemap.xml'), 'utf8');

app.get(['/', '/index.html'], (req, res) => {
  const origin = resolvePublicOrigin(req);
  res.setHeader('Cache-Control', 'no-cache');
  return res.type('html').send(INDEX_TEMPLATE.replaceAll(DEFAULT_PUBLIC_ORIGIN, origin));
});

app.get('/robots.txt', (req, res) => {
  const origin = resolvePublicOrigin(req);
  return res.type('text/plain').send(ROBOTS_TEMPLATE.replaceAll(DEFAULT_PUBLIC_ORIGIN, origin));
});

app.get('/sitemap.xml', (req, res) => {
  const origin = resolvePublicOrigin(req);
  return res.type('application/xml').send(SITEMAP_TEMPLATE.replaceAll(DEFAULT_PUBLIC_ORIGIN, origin));
});

// 10. Páginas legales limpias (Video 6, ítems 1, 2 y 5)
app.get('/privacidad', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(WEB_DIR, 'legal', 'privacidad.html'));
});

app.get('/terminos', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(WEB_DIR, 'legal', 'terminos.html'));
});

app.get('/cookies', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(WEB_DIR, 'legal', 'cookies.html'));
});

// 11. Archivos estáticos de la web con caché apropiado
app.use(express.static(WEB_DIR, {
  extensions: ['html'],
  maxAge: 0,
  setHeaders(res, filePath) {
    if (/\.(html|css|js)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (/\.(webp|jpg|jpeg|png|svg|woff2)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    }
  },
}));

// 12. Ruta 404 personalizada (Video 6, ítem 15)
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Recurso no encontrado.' });
  }
  const notFoundPath = path.join(WEB_DIR, '404.html');
  if (fs.existsSync(notFoundPath)) {
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(404).sendFile(notFoundPath);
  }
  return res.status(404).type('text/plain').send('Página no encontrada.');
});

// 13. Manejador global seguro de errores (Video 2, control 8)
app.use((err, _req, res, _next) => {
  const isBadJson = err && err.type === 'entity.parse.failed';
  const isTooLarge = err && err.type === 'entity.too.large';
  logEvent(isBadJson || isTooLarge ? 'warn' : 'error', {
    event: isBadJson ? 'invalid_json_payload' : (isTooLarge ? 'payload_too_large' : 'server_error'),
    code: err?.code || 'ERR',
  });
  if (isBadJson) {
    return res.status(400).json({ error: 'Formato de solicitud inválido.' });
  }
  if (isTooLarge) {
    return res.status(413).json({ error: 'La solicitud excede el tamaño permitido.' });
  }
  return res.status(500).json({ error: 'Ocurrió un error. Intenta nuevamente.' });
});

app.listen(PORT, HOST, () => {
  logEvent('info', { event: 'server_started', url: `http://localhost:${PORT}`, prod: IS_PROD });
  console.log(`Forja y Veta activo en http://localhost:${PORT}`);
});
