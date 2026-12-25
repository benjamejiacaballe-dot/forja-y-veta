'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const compression = require('compression');
const { z } = require('zod');

const app = express();
const ROOT_DIR = __dirname;
const WEB_DIR = path.join(ROOT_DIR, '03_web_src');
const PORT = Number.parseInt(process.env.PORT || '8080', 10) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const IS_PROD = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

// Fuente de verdad de cotización y configuración pública (sin secretos ni claves en frontend)
const DOLAR_BLUE_ARS = Number.parseFloat(process.env.DOLAR_BLUE_ARS || '1705') || 1705;
const DOLAR_BLUE_DATE = sanitizeEnvLabel(process.env.DOLAR_BLUE_DATE, '23/12/2026');
const DEFAULT_WA_NUMBER = '5493876856402';
const DEFAULT_WA_DISPLAY = '+54 9 387 685-6402';
const RAW_WA_NUMBER = String(process.env.WHATSAPP_NUMBER || DEFAULT_WA_NUMBER).replace(/[^\d]/g, '');
const WA_CONFIGURED = /^\d{10,15}$/.test(RAW_WA_NUMBER);
const WHATSAPP_NUMBER = WA_CONFIGURED ? RAW_WA_NUMBER : DEFAULT_WA_NUMBER;
const WHATSAPP_DISPLAY = sanitizeEnvLabel(
  process.env.WHATSAPP_DISPLAY,
  RAW_WA_NUMBER === DEFAULT_WA_NUMBER ? DEFAULT_WA_DISPLAY : `+${RAW_WA_NUMBER}`
);
const DEFAULT_PUBLIC_ORIGIN = 'https://forjayveta.cloud.run';
const TURNSTILE_SECRET_KEY = typeof process.env.TURNSTILE_SECRET_KEY === 'string'
  ? process.env.TURNSTILE_SECRET_KEY.trim()
  : '';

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
    const proto = req.get('x-forwarded-proto') === 'http' && !IS_PROD
      ? 'http'
      : (IS_PROD ? 'https' : (req.protocol || 'http'));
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

const ALLOWED_EVENTS = [
  'quote_step',
  'quote_submitted',
  'whatsapp_copy',
  'catalog_filter',
  'builder_preset',
  'builder_interact',
  'arrepentimiento_submit',
];

// Esquemas estrictos Zod v4 (anti mass-assignment)
const NullableNumberInput = z.union([z.number().finite(), z.string().max(24), z.null()]).optional();

const QuoteEstimateSchema = z.object({
  serviceId: z.string().max(40),
  needsVisit: z.boolean().default(false),
  widthCm: NullableNumberInput,
  depthCm: NullableNumberInput,
  heightCm: NullableNumberInput,
  woodType: z.string().max(40).optional(),
  woodTone: z.union([z.string().max(40), z.null()]).optional(),
  metalFinish: z.string().max(40).optional(),
  materialMode: z.string().max(40).optional(),
  steelProfile: z.union([z.string().max(40), z.null()]).optional(),
  addons: z.array(z.string().max(40)).max(7).default([]),
  neighborhood: z.string().min(2).max(80),
  notes: z.string().max(400).optional(),
  company_website: z.string().max(120).optional(),
  utmTag: z.string().max(120).optional(),
  turnstileToken: z.string().max(2048).optional(),
}).strict();

const EventSchema = z.object({
  event: z.enum(ALLOWED_EVENTS),
  detail: z.string().max(60).optional(),
}).strict();

const ArrepentimientoSchema = z.object({
  fullName: z.string().min(2).max(90),
  contact: z.string().min(5).max(120),
  orderRef: z.string().min(2).max(80),
  serviceDate: z.string().max(30).optional(),
  reason: z.string().max(300).optional(),
  company_website: z.string().max(120).optional(),
  turnstileToken: z.string().max(2048).optional(),
}).strict();

// Utilidad de logging estructurado JSON sin PII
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

function sanitizeUtmTag(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F<>\[\]]/g, '')
    .replace(/[^a-zA-Z0-9._|\-/: ]/g, '')
    .trim()
    .slice(0, 80);
}

function formatDateYmd(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

// Verificación opcional de Cloudflare Turnstile (solo cuando existe TURNSTILE_SECRET_KEY)
async function verifyTurnstile(token, ip) {
  if (!TURNSTILE_SECRET_KEY) {
    return { ok: true, skipped: true };
  }
  if (typeof token !== 'string' || token.trim().length < 10) {
    return { ok: false, reason: 'missing_token' };
  }
  try {
    const form = new URLSearchParams();
    form.set('secret', TURNSTILE_SECRET_KEY);
    form.set('response', token.trim());
    if (ip) form.set('remoteip', ip);

    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      return { ok: false, reason: 'siteverify_http_error' };
    }
    const result = await resp.json();
    return { ok: Boolean(result && result.success), reason: result?.['error-codes']?.[0] || null };
  } catch (_err) {
    return { ok: false, reason: 'siteverify_network_error' };
  }
}

// Plantillas HTML y SEO precargadas para inyectar origen público y nonce criptográfico
const INDEX_TEMPLATE = fs.readFileSync(path.join(WEB_DIR, 'index.html'), 'utf8');
const NOT_FOUND_TEMPLATE = fs.readFileSync(path.join(WEB_DIR, '404.html'), 'utf8');
const PRIVACIDAD_TEMPLATE = fs.readFileSync(path.join(WEB_DIR, 'legal', 'privacidad.html'), 'utf8');
const TERMINOS_TEMPLATE = fs.readFileSync(path.join(WEB_DIR, 'legal', 'terminos.html'), 'utf8');
const COOKIES_TEMPLATE = fs.readFileSync(path.join(WEB_DIR, 'legal', 'cookies.html'), 'utf8');
const ARREPENTIMIENTO_TEMPLATE = fs.readFileSync(path.join(WEB_DIR, 'legal', 'arrepentimiento.html'), 'utf8');
const ROBOTS_TEMPLATE = fs.readFileSync(path.join(ROOT_DIR, 'robots.txt'), 'utf8');
const SITEMAP_TEMPLATE = fs.readFileSync(path.join(ROOT_DIR, 'sitemap.xml'), 'utf8');

function sendHtmlWithNonce(req, res, template, statusCode = 200) {
  const origin = resolvePublicOrigin(req);
  const nonce = String(res.locals.cspNonce || '');
  res.setHeader('Cache-Control', 'no-cache');
  const html = template
    .replaceAll(DEFAULT_PUBLIC_ORIGIN, origin)
    .replaceAll('__CSP_NONCE__', nonce);
  return res.status(statusCode).type('html').send(html);
}

// 1. Ocultar cabecera de tecnología y confiar en proxy HTTPS en Cloud Run
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(compression());
app.use(express.json({ limit: '16kb', strict: true }));

// 2. Forzar HTTPS en producción detrás de proxy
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

// 3. Cabeceras de seguridad y CSP con nonce criptográfico por petición (estándar 2026)
app.use((req, res, next) => {
  const nonce = crypto.randomBytes(16).toString('base64');
  res.locals.cspNonce = nonce;

  const csp = [
    "default-src 'self'",
    `script-src 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: https://tiles.openfreemap.org",
    "connect-src 'self' https://tiles.openfreemap.org",
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');

  res.setHeader('Content-Security-Policy', csp);
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  if (IS_PROD) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// 4. Registro de peticiones sin PII
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if ((req.path.startsWith('/assets/') || req.path.startsWith('/fonts/')) && res.statusCode < 400) return;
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

// 5. Rate limiter por IP acotado en memoria para /api/*
const rateBuckets = new Map();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 20;
const MAX_RATE_BUCKETS = 5000;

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
    if (!rateBuckets.has(ip) && rateBuckets.size >= MAX_RATE_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey !== undefined) {
        rateBuckets.delete(oldestKey);
      }
    }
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

// 6. Bloqueo de rutas administrativas/debug sensibles
app.use(['/admin', '/debug', '/.env', '/.git', '/.agents', '/server.js', '/package.json', '/AGENTS.md', '/DESIGN.md', '/PRODUCT.md'], (req, res) => {
  logEvent('warn', { event: 'blocked_sensitive_path', status: 404 });
  return sendHtmlWithNonce(req, res, NOT_FOUND_TEMPLATE, 404);
});

// 7. API de cálculo de presupuesto orientativo ARS al dólar blue (Zod v4 .strict() + antispam)
app.post('/api/quote-estimate', async (req, res) => {
  const parsed = QuoteEstimateSchema.safeParse(req.body);
  if (!parsed.success) {
    logEvent('warn', { event: 'quote_validation_failed', status: 400 });
    return res.status(400).json({ error: 'Revisá los datos ingresados e intentá nuevamente.' });
  }
  const body = parsed.data;

  // Honeypot antispam
  if (typeof body.company_website === 'string' && body.company_website.trim().length > 0) {
    logEvent('warn', { event: 'honeypot_triggered', path: req.path });
    return res.status(400).json({ error: 'No pudimos validar tu solicitud. Intentá nuevamente.' });
  }

  const turnstile = await verifyTurnstile(body.turnstileToken, req.ip);
  if (!turnstile.ok) {
    logEvent('warn', { event: 'turnstile_failed', path: req.path, reason: turnstile.reason });
    return res.status(400).json({ error: 'No pudimos validar la verificación antispam. Volvé a intentar.' });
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
  const woodToneKey = sanitizeText(body.woodTone || '', 32);
  const metalKey = sanitizeText(body.metalFinish, 32);
  const modeKey = sanitizeText(body.materialMode, 32);
  const profileKey = sanitizeText(body.steelProfile || '', 32);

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

  const selectedAddons = [];
  const seenAddons = new Set();
  for (const a of body.addons) {
    const k = sanitizeText(a, 32);
    if (BUILDER_ADDONS[k] && !seenAddons.has(k)) {
      seenAddons.add(k);
      selectedAddons.push(BUILDER_ADDONS[k]);
    }
  }
  const addonUsd = selectedAddons.reduce((acc, item) => acc + item.usd, 0);

  const neighborhood = sanitizeText(body.neighborhood, 80);
  const notes = sanitizeText(body.notes, 400);
  const utmTag = sanitizeUtmTag(body.utmTag);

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
  if (utmTag) {
    lines.push(`[origen: ${utmTag}]`);
  }

  logEvent('info', {
    event: 'quote_estimated',
    serviceId: service.id,
    materialMode: resolvedModeKey,
    addonCount: selectedAddons.length,
    needsVisit,
    hasUtm: Boolean(utmTag),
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

// 7c. API de Botón de Arrepentimiento (Ley 24.240 Art. 34, Res. 424/2020, Disp. 3/2026 y Art. 1116 CCyC)
app.post('/api/arrepentimiento', async (req, res) => {
  const parsed = ArrepentimientoSchema.safeParse(req.body);
  if (!parsed.success) {
    logEvent('warn', { event: 'arrepentimiento_validation_failed', status: 400 });
    return res.status(400).json({ error: 'Revisá los campos obligatorios (nombre, contacto y referencia de seña o pedido).' });
  }
  const body = parsed.data;

  if (typeof body.company_website === 'string' && body.company_website.trim().length > 0) {
    logEvent('warn', { event: 'honeypot_triggered', path: req.path });
    return res.status(400).json({ error: 'No pudimos validar tu solicitud. Intentá nuevamente.' });
  }

  const turnstile = await verifyTurnstile(body.turnstileToken, req.ip);
  if (!turnstile.ok) {
    logEvent('warn', { event: 'turnstile_failed', path: req.path, reason: turnstile.reason });
    return res.status(400).json({ error: 'No pudimos validar la verificación antispam. Volvé a intentar.' });
  }

  const fullName = sanitizeText(body.fullName, 90);
  const contact = sanitizeText(body.contact, 120);
  const orderRef = sanitizeText(body.orderRef, 80);

  if (fullName.length < 2 || contact.length < 5 || orderRef.length < 2) {
    return res.status(400).json({ error: 'Completá tu nombre, un medio de contacto válido y la referencia del pedido o seña.' });
  }

  const now = new Date();
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const tramiteCode = `AR-FV-${formatDateYmd(now)}-${suffix}`;

  // Registro técnico sin PII
  logEvent('info', {
    event: 'arrepentimiento_registered',
    tramiteCode,
    hasServiceDate: Boolean(sanitizeText(body.serviceDate || '', 30)),
    hasReason: Boolean(sanitizeText(body.reason || '', 300)),
    status: 201,
  });

  return res.status(201).json({
    tramiteCode,
    receivedAt: now.toISOString(),
    responseDeadlineHours: 24,
    legalBasis: 'Ley 24.240 Art. 34, Res. 424/2020, Disp. 3/2026 y Art. 1116 CCyC',
    message: 'Registramos tu solicitud de arrepentimiento. Guardá el código de trámite: nos comunicamos en menos de 24 horas para verificar tu identidad por el canal habitual y confirmar el estado de tu pedido o seña.',
  });
});

// 8. Registro de analítica simple en lista blanca (Zod v4 .strict())
app.post('/api/events', (req, res) => {
  const parsed = EventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Evento no válido.' });
  }
  const detail = sanitizeText(parsed.data.detail || '', 60);
  logEvent('info', { event: 'ui_analytics', action: parsed.data.event, detail });
  return res.status(204).end();
});

// 9. Archivos SEO raíz y portada con origen público y nonce criptográfico
app.get(['/', '/index.html'], (req, res) => {
  return sendHtmlWithNonce(req, res, INDEX_TEMPLATE, 200);
});

app.get('/robots.txt', (req, res) => {
  const origin = resolvePublicOrigin(req);
  return res.type('text/plain').send(ROBOTS_TEMPLATE.replaceAll(DEFAULT_PUBLIC_ORIGIN, origin));
});

app.get('/sitemap.xml', (req, res) => {
  const origin = resolvePublicOrigin(req);
  return res.type('application/xml').send(SITEMAP_TEMPLATE.replaceAll(DEFAULT_PUBLIC_ORIGIN, origin));
});

// 10. Páginas legales limpias (todas con nonce CSP por petición)
app.get(['/privacidad', '/legal/privacidad', '/legal/privacidad.html'], (req, res) => {
  return sendHtmlWithNonce(req, res, PRIVACIDAD_TEMPLATE, 200);
});

app.get(['/terminos', '/legal/terminos', '/legal/terminos.html'], (req, res) => {
  return sendHtmlWithNonce(req, res, TERMINOS_TEMPLATE, 200);
});

app.get(['/cookies', '/legal/cookies', '/legal/cookies.html'], (req, res) => {
  return sendHtmlWithNonce(req, res, COOKIES_TEMPLATE, 200);
});

app.get(['/arrepentimiento', '/legal/arrepentimiento', '/legal/arrepentimiento.html'], (req, res) => {
  return sendHtmlWithNonce(req, res, ARREPENTIMIENTO_TEMPLATE, 200);
});

app.get('/404.html', (req, res) => {
  return sendHtmlWithNonce(req, res, NOT_FOUND_TEMPLATE, 404);
});

// 11. Archivos estáticos de la web con caché apropiado (vendor MapLibre e imágenes/fuentes inmutables)
app.use(express.static(WEB_DIR, {
  extensions: false,
  index: false,
  maxAge: 0,
  setHeaders(res, filePath) {
    const normalized = filePath.replace(/\\/g, '/');
    if (normalized.includes('/vendor/maplibre/')) {
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    } else if (/\.(avif|webp|jpg|jpeg|png|svg|woff2)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    } else if (/\.(html|css|js)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  },
}));

// 12. Ruta 404 personalizada con nonce CSP
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Recurso no encontrado.' });
  }
  return sendHtmlWithNonce(req, res, NOT_FOUND_TEMPLATE, 404);
});

// 13. Manejador global seguro de errores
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
  return res.status(500).json({ error: 'Ocurrió un error. Intentá nuevamente.' });
});

app.listen(PORT, HOST, () => {
  logEvent('info', { event: 'server_started', url: `http://localhost:${PORT}`, prod: IS_PROD });
  console.log(`Forja y Veta activo en http://localhost:${PORT}`);
});
