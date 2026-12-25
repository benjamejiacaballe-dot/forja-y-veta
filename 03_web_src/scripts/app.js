/**
 * Lógica principal de Forja y Veta:
 * - Precios dinámicos en ARS según dólar blue de siteConfig.js
 * - Filtros de catálogo y selección directa hacia cotizador
 * - Cotizador en 3 pasos conectado a POST /api/quote-estimate
 * - Gestión de WhatsApp (enlace directo o copia estructurada con snackbar)
 * - Componentes móviles: tab bar, bottom sheet, FAB y snackbar con Deshacer
 * - Movimiento parallax sutil en la mesa protagonista del hero
 */
(() => {
  'use strict';

  const cfg = window.FORJA_CONFIG;
  if (!cfg) return;

  const state = {
    filter: 'todos',
    step: 1,
    serviceId: 'mesas',
    materialMode: 'madera_metal',
    steelProfile: 'cano_30',
    addons: [],
    needsVisit: false,
    widthCm: 180,
    depthCm: 90,
    heightCm: 75,
    woodType: 'pino_tratado',
    woodTone: 'a_definir',
    metalFinish: 'negro_mate',
    neighborhood: '',
    notes: '',
    lastResetSnapshot: null,
    snackbarTimer: null,
    serverEstimate: null,
  };

  const DRAFT_STORAGE_KEY = 'forjayveta_quote_draft_v1';
  const CONSENT_STORAGE_KEY = 'forjayveta_consent_v2';
  const UTM_STORAGE_KEY = 'fv_utm_v1';
  const ASSET_VERSION = '20261225a';
  const consentState = {
    decided: false,
    analytics: false,
    gpc: false,
    ts: 0,
  };

  function withAssetVersion(rawUrl) {
    const str = String(rawUrl || '').trim();
    if (!str) return '';
    if (/[?&]v=/.test(str)) {
      return str.replace(/([?&]v=)[^&]*/, `$1${ASSET_VERSION}`);
    }
    return `${str}${str.includes('?') ? '&' : '?'}v=${ASSET_VERSION}`;
  }

  function createAvifPicture(webpUrl, alt, className, width, height, eager) {
    const picture = document.createElement('picture');
    const resolvedWebp = withAssetVersion(webpUrl);
    const resolvedAvif = resolvedWebp.replace(/\.webp(?=[?#]|$)/i, '.avif');

    if (resolvedAvif !== resolvedWebp) {
      const sourceAvif = document.createElement('source');
      sourceAvif.type = 'image/avif';
      sourceAvif.srcset = resolvedAvif;
      picture.appendChild(sourceAvif);
    }

    const img = document.createElement('img');
    img.src = resolvedWebp;
    img.alt = String(alt || '');
    if (className) img.className = className;
    if (width) img.width = Number(width);
    if (height) img.height = Number(height);
    img.loading = eager ? 'eager' : 'lazy';
    img.decoding = eager ? 'sync' : 'async';
    picture.appendChild(img);
    return picture;
  }
  window.forjaCreateAvifPicture = createAvifPicture;

  function sanitizeUtmPart(value) {
    if (typeof value !== 'string') return '';
    return value.replace(/[^a-zA-Z0-9._\-/: ]/g, '').trim().slice(0, 32);
  }

  function captureUtmParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
      const collected = {};
      let found = false;
      for (const k of keys) {
        const val = sanitizeUtmPart(params.get(k) || '');
        if (val) {
          collected[k] = val;
          found = true;
        }
      }
      if (found) {
        sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(collected));
      }
    } catch (_err) {
      // Sin sessionStorage disponible
    }
  }

  function getUtmTag() {
    try {
      const raw = sessionStorage.getItem(UTM_STORAGE_KEY);
      if (!raw) return '';
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return '';
      const parts = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']
        .map((k) => sanitizeUtmPart(String(obj[k] || '')))
        .filter(Boolean);
      return parts.join('|').slice(0, 80);
    } catch (_err) {
      return '';
    }
  }

  function loadConsentState() {
    const gpcActive = navigator.globalPrivacyControl === true;
    if (gpcActive) {
      consentState.decided = true;
      consentState.analytics = false;
      consentState.gpc = true;
      consentState.ts = Date.now();
      try {
        localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({
          analytics: false,
          gpc: true,
          ts: consentState.ts,
        }));
      } catch (_err) {}
      return;
    }

    try {
      const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && typeof parsed.analytics === 'boolean') {
        consentState.decided = true;
        consentState.analytics = parsed.analytics;
        consentState.gpc = Boolean(parsed.gpc);
        consentState.ts = Number(parsed.ts) || Date.now();
      }
    } catch (_err) {
      // Sin almacenamiento disponible
    }
  }

  function saveConsentState(analyticsAllowed) {
    const gpcActive = navigator.globalPrivacyControl === true;
    consentState.decided = true;
    consentState.analytics = gpcActive ? false : Boolean(analyticsAllowed);
    consentState.gpc = gpcActive;
    consentState.ts = Date.now();
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({
        analytics: consentState.analytics,
        gpc: consentState.gpc,
        ts: consentState.ts,
      }));
    } catch (_err) {}
  }

  const roundToThousand = (v) => Math.round(v / 1000) * 1000;
  const formatArs = (v) => new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(roundToThousand(v));

  const formatBlue = (v) => new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 0,
  }).format(v);

  function getService(id) {
    return cfg.services.find((s) => s.id === id) || cfg.services[0];
  }

  function getWood(id) {
    return cfg.woods.find((w) => w.id === id) || cfg.woods[0];
  }

  function getMetal(id) {
    return cfg.metals.find((m) => m.id === id) || cfg.metals[0];
  }

  function getMode(id) {
    return (cfg.materialModes || []).find((m) => m.id === id) || { id: 'madera_metal', label: 'Madera + Metal', priceFactor: 1.0 };
  }

  function getProfile(id) {
    return (cfg.steelProfiles || []).find((p) => p.id === id) || { id: 'cano_30', label: 'Caño estructural 30×30 mm', factor: 1.0 };
  }

  function getWoodTone(id) {
    return (cfg.woodTones || []).find((t) => t.id === id) || null;
  }

  function sendAnalytics(event, detail) {
    if (navigator.globalPrivacyControl === true) return;
    if (consentState.analytics !== true) return;
    try {
      fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event, detail: String(detail || '') }),
        keepalive: true,
      }).catch(() => {});
    } catch (_err) {
      // Silencioso
    }
  }
  window.forjaSendAnalytics = sendAnalytics;

  function showSnackbar(message, actionLabel, onAction) {
    const bar = document.getElementById('snackbar');
    const txt = document.getElementById('snackbar-text');
    const act = document.getElementById('snackbar-action');
    if (!bar || !txt || !act) return;

    txt.textContent = message;
    if (actionLabel && typeof onAction === 'function') {
      act.hidden = false;
      act.textContent = actionLabel;
      act.onclick = () => {
        onAction();
        bar.classList.remove('is-open');
      };
    } else {
      act.hidden = true;
      act.onclick = null;
    }

    bar.classList.add('is-open');
    clearTimeout(state.snackbarTimer);
    state.snackbarTimer = setTimeout(() => {
      bar.classList.remove('is-open');
    }, actionLabel ? 6500 : 3800);
  }

  function computeLocalEstimate() {
    const service = getService(state.serviceId);
    const mode = getMode(state.materialMode);
    const wood = state.materialMode === 'solo_metal' ? getWood('sin_madera') : getWood(state.woodType);
    const metal = state.materialMode === 'solo_madera' ? getMetal('a_definir') : getMetal(state.metalFinish);
    const profile = state.materialMode === 'solo_madera' ? null : getProfile(state.steelProfile);
    const toneObj = wood.id !== 'sin_madera' && state.materialMode !== 'solo_metal' ? getWoodTone(state.woodTone) : null;
    const woodLabel = toneObj ? `${wood.label} (${toneObj.label})` : wood.label;
    const chosenAddons = (cfg.addons || []).filter((a) => state.addons.includes(a.id));
    const addonUsd = chosenAddons.reduce((acc, a) => acc + a.usd, 0);

    let sizeFactor = 1.0;
    if (!state.needsVisit) {
      const w = Number(state.widthCm);
      const d = Number(state.depthCm);
      if (Number.isFinite(w) && Number.isFinite(d) && w >= 20 && d >= 20) {
        const ratio = (w * d) / service.baseAreaCm2;
        sizeFactor = Math.max(0.75, Math.min(2.15, Math.pow(ratio, 0.52)));
      }
    }

    const profileFactor = profile ? profile.factor : 1.0;
    const minUsd = Math.round(service.baseUsdMin * sizeFactor * mode.priceFactor * wood.factor * metal.factor * profileFactor + addonUsd);
    const maxUsd = Math.round(service.baseUsdMax * sizeFactor * mode.priceFactor * wood.factor * metal.factor * profileFactor + addonUsd);
    const minArs = roundToThousand(minUsd * cfg.dolarBlueArs);
    const maxArs = roundToThousand(maxUsd * cfg.dolarBlueArs);
    const dimsLabel = state.needsVisit
      ? 'A medir en visita técnica a domicilio'
      : `${Math.round(Number(state.widthCm) || service.defaultDims.width)} x ${Math.round(Number(state.depthCm) || service.defaultDims.depth)}${state.heightCm ? ` x ${Math.round(Number(state.heightCm))}` : ''} cm`;

    const addonNames = chosenAddons.length > 0 ? chosenAddons.map((a) => a.label).join(', ') : 'Ninguno adicional';
    const metalLabel = profile ? `${metal.label} (${profile.label})` : metal.label;
    const lines = [
      '[FORJA Y VETA — Carpintería madera y metal]',
      'Hola, quiero pedir presupuesto a medida:',
      `Trabajo: ${service.name}`,
      `Combinación: ${mode.label}`,
      `Medidas: ${dimsLabel}`,
      `Madera: ${woodLabel}`,
      `Metal: ${metalLabel}`,
      `Extras: ${addonNames}`,
      `Zona / Barrio: ${state.neighborhood.trim() || 'A confirmar'}, Salta Capital`,
      `Rango orientativo visto en la web: ${formatArs(minArs)} a ${formatArs(maxArs)} (ref. dólar blue $${formatBlue(cfg.dolarBlueArs)})`,
    ];
    if (state.notes.trim()) {
      lines.push(`Detalle: ${state.notes.trim()}`);
    }
    const utmTag = getUtmTag();
    if (utmTag) {
      lines.push(`[origen: ${utmTag}]`);
    }

    return {
      serviceName: service.name,
      materialModeLabel: mode.label,
      steelProfileLabel: profile ? profile.label : null,
      addonsLabels: chosenAddons.map((a) => a.label),
      dimensionsLabel: dimsLabel,
      woodLabel,
      woodToneLabel: toneObj ? toneObj.label : null,
      metalLabel: metalLabel,
      rangeFormatted: `${formatArs(minArs)} a ${formatArs(maxArs)}`,
      whatsappMessage: lines.join('\n'),
    };
  }

  function hydrateBrandData() {
    const blueStr = `$${formatBlue(cfg.dolarBlueArs)}`;
    const heroVal = document.getElementById('hero-blue-value');
    const heroDate = document.getElementById('hero-blue-date');
    const catalogNote = document.getElementById('catalog-rate-note');
    const sheetDetail = document.getElementById('sheet-blue-detail');
    const footerNote = document.getElementById('footer-contact-note');
    const waNote = document.getElementById('wa-status-note');
    const waBtn = document.getElementById('btn-whatsapp-action');

    if (heroVal) heroVal.textContent = `Dólar blue ${blueStr}`;
    if (heroDate) heroDate.textContent = `Ref. ARS al ${cfg.dolarBlueDate}`;
    if (catalogNote) catalogNote.textContent = `Base dólar blue ${blueStr}`;
    if (sheetDetail) sheetDetail.textContent = `1 USD = ${blueStr} ARS (${cfg.dolarBlueDate})`;
    if (footerNote) {
      footerNote.textContent = cfg.whatsappConfigured
        ? `${cfg.handle}  |  WhatsApp ${cfg.whatsappDisplay}`
        : `${cfg.handle}  |  WhatsApp próximamente`;
    }
    if (waNote) {
      waNote.textContent = cfg.whatsappConfigured
        ? `Abre el chat directo con ${cfg.whatsappDisplay} y el resumen listo.`
        : 'Mientras configuramos el número nuevo, este botón copia el mensaje completo listo para pegar.';
    }
    if (waBtn) {
      waBtn.textContent = cfg.whatsappConfigured
        ? 'Enviar consulta por WhatsApp'
        : 'Copiar mensaje para WhatsApp';
    }
  }

  function renderCatalog() {
    const grid = document.getElementById('catalog-grid');
    if (!grid) return;

    const list = state.filter === 'todos'
      ? cfg.services
      : cfg.services.filter((s) => s.category === state.filter);

    grid.replaceChildren();

    list.forEach((service, idx) => {
      const article = document.createElement('article');
      article.className = 'work-item';
      if (state.filter === 'todos' && idx === 0) {
        article.classList.add('is-featured-wide');
      } else if (state.filter === 'todos' && idx === 1) {
        article.classList.add('is-featured-side');
      }

      const media = document.createElement('div');
      media.className = 'work-media';
      media.appendChild(createAvifPicture(service.image, service.alt, '', 1000, 750, idx < 2));

      const body = document.createElement('div');
      body.className = 'work-body';

      const head = document.createElement('div');
      head.className = 'work-head';
      const title = document.createElement('h3');
      title.className = 'work-title';
      title.textContent = service.name;
      const price = document.createElement('span');
      price.className = 'work-price';
      price.textContent = `Desde ${formatArs(service.baseUsdMin * cfg.dolarBlueArs)}`;
      head.appendChild(title);
      head.appendChild(price);

      const desc = document.createElement('p');
      desc.className = 'work-desc';
      desc.textContent = service.shortDesc;

      const spec = document.createElement('p');
      spec.className = 'work-spec';
      spec.textContent = service.specs;

      const actions = document.createElement('div');
      actions.className = 'work-actions';
      const cta = document.createElement('button');
      cta.type = 'button';
      cta.className = 'work-cta';
      cta.textContent = 'Cotizar esta opción';
      cta.addEventListener('click', () => {
        selectService(service.id, true);
        goToStep(2);
        document.getElementById('cotizador')?.scrollIntoView({ behavior: 'smooth' });
      });

      const rangeHint = document.createElement('span');
      rangeHint.className = 'mono';
      rangeHint.style.fontSize = '0.78rem';
      rangeHint.style.color = 'var(--text-muted)';
      rangeHint.textContent = `Hasta ${formatArs(service.baseUsdMax * cfg.dolarBlueArs)}`;

      actions.appendChild(cta);
      actions.appendChild(rangeHint);

      body.appendChild(head);
      body.appendChild(desc);
      body.appendChild(spec);
      body.appendChild(actions);

      article.appendChild(media);
      article.appendChild(body);
      grid.appendChild(article);
    });
  }

  function setFilter(nextFilter) {
    state.filter = nextFilter;
    document.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.filter === nextFilter ? 'true' : 'false');
    });
    renderCatalog();
    sendAnalytics('catalog_filter', nextFilter);
  }

  function renderQuotePickers() {
    const picker = document.getElementById('service-picker');
    if (picker) {
      picker.replaceChildren();
      cfg.services.forEach((service) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'service-option';
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', service.id === state.serviceId ? 'true' : 'false');

        const t = document.createElement('span');
        t.className = 'service-option-title';
        t.textContent = service.name;

        const p = document.createElement('span');
        p.className = 'service-option-price';
        p.textContent = `${formatArs(service.baseUsdMin * cfg.dolarBlueArs)} a ${formatArs(service.baseUsdMax * cfg.dolarBlueArs)}`;

        btn.appendChild(t);
        btn.appendChild(p);
        btn.addEventListener('click', () => {
          selectService(service.id, false);
        });
        picker.appendChild(btn);
      });
    }

    const woodSelect = document.getElementById('wood-type');
    if (woodSelect && woodSelect.options.length === 0) {
      cfg.woods.forEach((w) => {
        const opt = document.createElement('option');
        opt.value = w.id;
        opt.textContent = w.label;
        woodSelect.appendChild(opt);
      });
    }

    const metalSelect = document.getElementById('metal-finish');
    if (metalSelect && metalSelect.options.length === 0) {
      cfg.metals.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.label;
        metalSelect.appendChild(opt);
      });
    }
  }

  function selectService(serviceId, overwriteDims) {
    const service = getService(serviceId);
    state.serviceId = service.id;
    state.serverEstimate = null;
    if (overwriteDims || !state.widthCm) {
      state.widthCm = service.defaultDims.width;
      state.depthCm = service.defaultDims.depth;
      state.heightCm = service.defaultDims.height || '';
    }
    if (service.id === 'soldadura') {
      state.materialMode = 'solo_metal';
      state.woodType = 'sin_madera';
      state.woodTone = 'a_definir';
      state.metalFinish = 'reparacion_existente';
    }
    syncFormFields();
    renderQuotePickers();
    updateSummary();
    saveDraft();
  }

  function syncFormFields() {
    const needsVisitEl = document.getElementById('needs-visit');
    const dimsGroup = document.getElementById('dims-group');
    const widthEl = document.getElementById('width-cm');
    const depthEl = document.getElementById('depth-cm');
    const heightEl = document.getElementById('height-cm');
    const woodEl = document.getElementById('wood-type');
    const metalEl = document.getElementById('metal-finish');
    const zoneEl = document.getElementById('neighborhood');
    const notesEl = document.getElementById('notes');

    if (needsVisitEl) needsVisitEl.checked = state.needsVisit;
    if (dimsGroup) dimsGroup.style.display = state.needsVisit ? 'none' : 'grid';
    if (widthEl) widthEl.value = state.widthCm;
    if (depthEl) depthEl.value = state.depthCm;
    if (heightEl) heightEl.value = state.heightCm;
    if (woodEl) woodEl.value = state.woodType;
    if (metalEl) metalEl.value = state.metalFinish;
    if (zoneEl) zoneEl.value = state.neighborhood;
    if (notesEl) notesEl.value = state.notes;
  }

  function updateSummary() {
    const est = state.serverEstimate || computeLocalEstimate();
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setTxt('sum-service', est.serviceName);
    setTxt('sum-mode', est.materialModeLabel || getMode(state.materialMode).label);
    setTxt('sum-dims', est.dimensionsLabel);
    setTxt('sum-wood', est.woodToneLabel && !String(est.woodLabel).includes(est.woodToneLabel)
      ? `${est.woodLabel} (${est.woodToneLabel})`
      : est.woodLabel);
    setTxt('sum-metal', est.steelProfileLabel && !String(est.metalLabel).includes(est.steelProfileLabel)
      ? `${est.metalLabel} (${est.steelProfileLabel})`
      : est.metalLabel);
    setTxt('sum-addons', Array.isArray(est.addonsLabels) && est.addonsLabels.length > 0
      ? est.addonsLabels.join(', ')
      : 'Ninguno adicional');
    setTxt('sum-zone', state.neighborhood.trim() || 'A completar');
    setTxt('sum-range', est.rangeFormatted);
    setTxt('sum-rate-info', `Referencia al dólar blue $${formatBlue(cfg.dolarBlueArs)} (${cfg.dolarBlueDate}). Precio cerrado al confirmar medidas.`);
    setTxt('message-preview', est.whatsappMessage);
  }

  function clearErrors() {
    ['err-step-1', 'err-step-2', 'err-step-3'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = '';
    });
  }

  function validateStep(stepNum) {
    clearErrors();
    if (stepNum === 1) {
      if (!cfg.services.some((s) => s.id === state.serviceId)) {
        const el = document.getElementById('err-step-1');
        if (el) el.textContent = 'Elegí una opción de trabajo para continuar.';
        return false;
      }
      return true;
    }
    if (stepNum === 2) {
      if (!state.needsVisit) {
        const w = Number(state.widthCm);
        const d = Number(state.depthCm);
        const h = state.heightCm !== '' && state.heightCm !== null ? Number(state.heightCm) : null;
        if (!Number.isFinite(w) || w < 20 || w > 1200 || !Number.isFinite(d) || d < 20 || d > 1200) {
          const el = document.getElementById('err-step-2');
          if (el) el.textContent = 'Ingresá largo y profundidad válidos (entre 20 y 1200 cm), o marcá visita para medir.';
          return false;
        }
        if (h !== null && (!Number.isFinite(h) || h < 20 || h > 600)) {
          const el = document.getElementById('err-step-2');
          if (el) el.textContent = 'La altura opcional debe estar entre 20 y 600 cm.';
          return false;
        }
      }
      return true;
    }
    if (stepNum === 3) {
      if (state.neighborhood.trim().length < 2) {
        const el = document.getElementById('err-step-3');
        if (el) el.textContent = 'Indicá el barrio o zona de Salta donde iría el trabajo.';
        return false;
      }
      return true;
    }
    return true;
  }

  function goToStep(stepNum) {
    const target = Math.max(1, Math.min(3, stepNum));
    state.step = target;
    [1, 2, 3].forEach((n) => {
      const tab = document.getElementById(`tab-step-${n}`);
      const panel = document.getElementById(`panel-step-${n}`);
      if (tab) {
        tab.classList.toggle('is-active', n === target);
        tab.classList.toggle('is-done', n < target);
        tab.setAttribute('aria-selected', n === target ? 'true' : 'false');
      }
      if (panel) {
        panel.classList.toggle('is-active', n === target);
      }
    });
    sendAnalytics('quote_step', target);
  }

  function resetQuoteWithUndo() {
    state.lastResetSnapshot = {
      serviceId: state.serviceId,
      materialMode: state.materialMode,
      steelProfile: state.steelProfile,
      addons: [...state.addons],
      needsVisit: state.needsVisit,
      widthCm: state.widthCm,
      depthCm: state.depthCm,
      heightCm: state.heightCm,
      woodType: state.woodType,
      woodTone: state.woodTone,
      metalFinish: state.metalFinish,
      neighborhood: state.neighborhood,
      notes: state.notes,
      step: state.step,
    };

    state.serviceId = 'mesas';
    state.materialMode = 'madera_metal';
    state.steelProfile = 'cano_30';
    state.addons = [];
    state.needsVisit = false;
    state.widthCm = 180;
    state.depthCm = 90;
    state.heightCm = 75;
    state.woodType = 'pino_tratado';
    state.woodTone = 'a_definir';
    state.metalFinish = 'negro_mate';
    state.neighborhood = '';
    state.notes = '';
    state.serverEstimate = null;

    clearErrors();
    syncFormFields();
    renderQuotePickers();
    updateSummary();
    goToStep(1);
    saveDraft();

    showSnackbar('Consulta reiniciada.', 'Deshacer', () => {
      if (!state.lastResetSnapshot) return;
      Object.assign(state, state.lastResetSnapshot);
      state.serverEstimate = null;
      syncFormFields();
      renderQuotePickers();
      updateSummary();
      goToStep(state.step);
      saveDraft();
    });
  }

  async function submitQuote(e) {
    e.preventDefault();
    if (!validateStep(1)) return goToStep(1);
    if (!validateStep(2)) return goToStep(2);
    if (!validateStep(3)) return;

    const btn = document.getElementById('btn-submit-quote');
    const errEl = document.getElementById('err-step-3');
    const honeypot = document.getElementById('company_website')?.value || '';

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Calculando...';
    }

    try {
      const utmTag = getUtmTag();
      const payload = {
        serviceId: state.serviceId,
        materialMode: state.materialMode,
        steelProfile: state.steelProfile,
        addons: state.addons,
        needsVisit: state.needsVisit,
        widthCm: state.needsVisit ? null : Number(state.widthCm),
        depthCm: state.needsVisit ? null : Number(state.depthCm),
        heightCm: state.needsVisit || state.heightCm === '' ? null : Number(state.heightCm),
        woodType: state.woodType,
        woodTone: state.woodType === 'sin_madera' || state.materialMode === 'solo_metal' || state.woodTone === 'a_definir'
          ? null
          : state.woodTone,
        metalFinish: state.metalFinish,
        neighborhood: state.neighborhood.trim(),
        notes: state.notes.trim(),
        company_website: honeypot,
      };
      if (utmTag) {
        payload.utmTag = utmTag;
      }

      const response = await fetch('/api/quote-estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        if (errEl) errEl.textContent = data?.error || 'Revisá los datos e intentá nuevamente.';
        return;
      }

      state.serverEstimate = data;
      updateSummary();
      sendAnalytics('quote_submitted', state.serviceId);
      showSnackbar('Presupuesto orientativo listo en el resumen.');
    } catch (_err) {
      state.serverEstimate = null;
      updateSummary();
      showSnackbar('Calculamos el rango en modo local.');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Calcular rango y preparar mensaje';
      }
    }
  }

  async function handleWhatsappAction() {
    const est = state.serverEstimate || computeLocalEstimate();
    const message = est.whatsappMessage;

    if (cfg.whatsappConfigured && /^\d{10,15}$/.test(cfg.whatsappNumber)) {
      const url = `https://wa.me/${cfg.whatsappNumber}?text=${encodeURIComponent(message)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
      sendAnalytics('whatsapp_copy', 'direct_open');
      return;
    }

    try {
      await navigator.clipboard.writeText(message);
      showSnackbar('Mensaje copiado. Pegalo en WhatsApp cuando actives el número.');
      sendAnalytics('whatsapp_copy', 'clipboard');
    } catch (_err) {
      const preview = document.getElementById('message-preview');
      if (preview) {
        const range = document.createRange();
        range.selectNodeContents(preview);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
      showSnackbar('Seleccionamos el texto del resumen para que puedas copiarlo.');
    }
  }

  function saveDraft() {
    try {
      if (consentState.analytics !== true) return;
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
        serviceId: state.serviceId,
        materialMode: state.materialMode,
        steelProfile: state.steelProfile,
        addons: state.addons,
        needsVisit: state.needsVisit,
        widthCm: state.widthCm,
        depthCm: state.depthCm,
        heightCm: state.heightCm,
        woodType: state.woodType,
        woodTone: state.woodTone,
        metalFinish: state.metalFinish,
        neighborhood: state.neighborhood,
        notes: state.notes,
      }));
    } catch (_err) {
      // Sin almacenamiento disponible
    }
  }

  function restoreDraft() {
    try {
      if (consentState.analytics !== true) return;
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (cfg.services.some((s) => s.id === parsed.serviceId)) state.serviceId = parsed.serviceId;
        if ((cfg.materialModes || []).some((m) => m.id === parsed.materialMode)) state.materialMode = parsed.materialMode;
        if ((cfg.steelProfiles || []).some((p) => p.id === parsed.steelProfile)) state.steelProfile = parsed.steelProfile;
        if (Array.isArray(parsed.addons)) {
          state.addons = parsed.addons.filter((id) => (cfg.addons || []).some((a) => a.id === id));
        }
        state.needsVisit = Boolean(parsed.needsVisit);
        if (parsed.widthCm) state.widthCm = parsed.widthCm;
        if (parsed.depthCm) state.depthCm = parsed.depthCm;
        if (parsed.heightCm !== undefined) state.heightCm = parsed.heightCm;
        if (cfg.woods.some((w) => w.id === parsed.woodType)) state.woodType = parsed.woodType;
        if (parsed.woodTone === 'a_definir' || (cfg.woodTones || []).some((t) => t.id === parsed.woodTone)) {
          state.woodTone = parsed.woodTone;
        }
        if (cfg.metals.some((m) => m.id === parsed.metalFinish)) state.metalFinish = parsed.metalFinish;
        if (typeof parsed.neighborhood === 'string') state.neighborhood = parsed.neighborhood.slice(0, 80);
        if (typeof parsed.notes === 'string') state.notes = parsed.notes.slice(0, 400);
      }
    } catch (_err) {
      // Ignorar borrador inválido
    }
  }

  // Conexión directa desde el Armador Interactivo o Ejemplos hacia el Cotizador
  window.forjaApplyBuilderConfig = (preset) => {
    if (!preset) return;
    const service = getService(preset.serviceId);
    state.serviceId = service.id;
    state.materialMode = (cfg.materialModes || []).some((m) => m.id === preset.materialMode)
      ? preset.materialMode
      : 'madera_metal';
    state.steelProfile = state.materialMode === 'solo_madera'
      ? 'cano_30'
      : ((cfg.steelProfiles || []).some((p) => p.id === preset.steelProfile) ? preset.steelProfile : 'cano_30');
    state.addons = Array.isArray(preset.addons)
      ? preset.addons.filter((id) => (cfg.addons || []).some((a) => a.id === id))
      : [];

    if (state.materialMode === 'solo_metal') {
      state.woodType = 'sin_madera';
      state.woodTone = 'a_definir';
    } else {
      state.woodType = cfg.woods.some((w) => w.id === preset.woodType) ? preset.woodType : state.woodType;
      state.woodTone = (cfg.woodTones || []).some((t) => t.id === preset.woodTone)
        ? preset.woodTone
        : 'a_definir';
    }

    if (state.materialMode === 'solo_madera') {
      state.metalFinish = 'a_definir';
    } else if (cfg.metals.some((m) => m.id === preset.metalFinish)) {
      state.metalFinish = preset.metalFinish;
    } else if (service.id === 'soldadura') {
      state.metalFinish = 'reparacion_existente';
    } else {
      state.metalFinish = 'negro_mate';
    }

    const wVal = Number(preset.widthCm);
    const dVal = Number(preset.depthCm);
    if (Number.isFinite(wVal) && wVal >= 20 && wVal <= 1200) {
      state.widthCm = Math.round(wVal);
      state.needsVisit = false;
    } else {
      state.widthCm = service.defaultDims.width;
    }
    if (Number.isFinite(dVal) && dVal >= 20 && dVal <= 1200) {
      state.depthCm = Math.round(dVal);
    } else {
      state.depthCm = service.defaultDims.depth;
    }
    if (preset.heightCm === null || preset.heightCm === '') {
      state.heightCm = '';
    } else if (Number.isFinite(Number(preset.heightCm)) && Number(preset.heightCm) >= 20 && Number(preset.heightCm) <= 600) {
      state.heightCm = Math.round(Number(preset.heightCm));
    } else {
      state.heightCm = service.defaultDims.height || '';
    }

    state.serverEstimate = null;
    syncFormFields();
    renderQuotePickers();
    updateSummary();
    goToStep(2);
    saveDraft();
    showSnackbar('Configuración cargada en el cotizador.');
  };

  function initBottomSheet() {
    const sheet = document.getElementById('info-sheet');
    const backdrop = document.getElementById('sheet-backdrop');
    const openers = [
      document.getElementById('open-rate-sheet'),
      document.getElementById('open-menu-sheet'),
    ].filter(Boolean);
    const closeBtn = document.getElementById('close-info-sheet');
    const mapLink = document.getElementById('sheet-go-map');
    const quoteLink = document.getElementById('sheet-go-quote');
    let lastTrigger = null;

    function getFocusableElements() {
      if (!sheet) return [];
      return Array.from(
        sheet.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => el.offsetParent !== null);
    }

    function openSheet(triggerEl) {
      if (!sheet || !backdrop) return;
      lastTrigger = triggerEl || document.activeElement;
      sheet.classList.add('is-open');
      backdrop.classList.add('is-open');
      sheet.setAttribute('aria-hidden', 'false');
      document.getElementById('open-menu-sheet')?.setAttribute('aria-expanded', 'true');
      const focusables = getFocusableElements();
      (closeBtn || focusables[0])?.focus();
    }

    function closeSheet() {
      if (!sheet || !backdrop || !sheet.classList.contains('is-open')) return;
      sheet.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      sheet.setAttribute('aria-hidden', 'true');
      document.getElementById('open-menu-sheet')?.setAttribute('aria-expanded', 'false');
      if (lastTrigger && typeof lastTrigger.focus === 'function') {
        lastTrigger.focus();
      }
      lastTrigger = null;
    }

    openers.forEach((btn) => btn.addEventListener('click', () => openSheet(btn)));
    closeBtn?.addEventListener('click', closeSheet);
    backdrop?.addEventListener('click', closeSheet);
    mapLink?.addEventListener('click', closeSheet);
    quoteLink?.addEventListener('click', closeSheet);

    document.querySelectorAll('[data-sheet-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setFilter(btn.dataset.sheetFilter);
        closeSheet();
        document.getElementById('trabajos')?.scrollIntoView({ behavior: 'smooth' });
      });
    });

    window.addEventListener('keydown', (ev) => {
      if (!sheet || !sheet.classList.contains('is-open')) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeSheet();
        return;
      }
      if (ev.key === 'Tab') {
        const focusables = getFocusableElements();
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    });
  }

  function initCookieBanner() {
    const banner = document.getElementById('cookie-banner');
    const accept = document.getElementById('cookie-accept');
    const reject = document.getElementById('cookie-reject');
    if (!banner) return;

    if (!consentState.decided) {
      banner.classList.add('is-visible');
      document.body.classList.add('has-cookie-banner');
    }

    accept?.addEventListener('click', () => {
      saveConsentState(true);
      saveDraft();
      banner.classList.remove('is-visible');
      document.body.classList.remove('has-cookie-banner');
      showSnackbar('Preferencias guardadas.');
    });

    reject?.addEventListener('click', () => {
      saveConsentState(false);
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch (_err) {}
      banner.classList.remove('is-visible');
      document.body.classList.remove('has-cookie-banner');
      showSnackbar('Solo almacenamiento esencial activo.');
    });
  }

  function initHeroParallax() {
    const el = document.getElementById('hero-parallax');
    const fab = document.getElementById('fab-quote');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let ticking = false;
    function update() {
      const y = window.scrollY;
      if (el && !reduced) {
        el.style.transform = `translate3d(0, ${(Math.min(y, 700) * 0.06).toFixed(1)}px, 0)`;
      }
      if (fab) {
        fab.classList.toggle('is-visible', y > 380);
      }
      ticking = false;
    }

    update();
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
  }

  function initEvents() {
    document.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => setFilter(btn.dataset.filter));
    });

    document.querySelectorAll('[data-next]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = Number(btn.dataset.next);
        if (validateStep(state.step)) goToStep(next);
      });
    });

    document.querySelectorAll('[data-prev]').forEach((btn) => {
      btn.addEventListener('click', () => goToStep(Number(btn.dataset.prev)));
    });

    [1, 2, 3].forEach((n) => {
      document.getElementById(`tab-step-${n}`)?.addEventListener('click', () => {
        if (n <= state.step || validateStep(state.step)) goToStep(n);
      });
    });

    document.getElementById('needs-visit')?.addEventListener('change', (e) => {
      state.needsVisit = e.target.checked;
      state.serverEstimate = null;
      syncFormFields();
      updateSummary();
      saveDraft();
    });

    const bindInput = (id, key) => {
      document.getElementById(id)?.addEventListener('input', (e) => {
        state[key] = e.target.value;
        state.serverEstimate = null;
        updateSummary();
        saveDraft();
      });
    };

    bindInput('width-cm', 'widthCm');
    bindInput('depth-cm', 'depthCm');
    bindInput('height-cm', 'heightCm');
    document.getElementById('wood-type')?.addEventListener('input', (e) => {
      state.woodType = e.target.value;
      if (state.woodType === 'sin_madera') state.woodTone = 'a_definir';
      state.serverEstimate = null;
      updateSummary();
      saveDraft();
    });
    bindInput('metal-finish', 'metalFinish');
    bindInput('neighborhood', 'neighborhood');
    bindInput('notes', 'notes');

    document.getElementById('quote-form')?.addEventListener('submit', submitQuote);
    document.getElementById('btn-whatsapp-action')?.addEventListener('click', handleWhatsappAction);
    document.getElementById('btn-reset-quote-1')?.addEventListener('click', resetQuoteWithUndo);
    document.getElementById('btn-reset-quote-2')?.addEventListener('click', resetQuoteWithUndo);

    document.getElementById('fab-quote')?.addEventListener('click', () => {
      document.getElementById('cotizador')?.scrollIntoView({ behavior: 'smooth' });
    });

    document.querySelectorAll('.mobile-tabbar a[data-tab]').forEach((link) => {
      link.addEventListener('click', () => {
        document.querySelectorAll('.mobile-tabbar a[data-tab]').forEach((a) => {
          a.classList.remove('is-active');
          a.removeAttribute('aria-current');
        });
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'page');
      });
    });
  }

  async function loadPublicConfig() {
    try {
      const resp = await fetch('/api/public-config', { cache: 'no-store' });
      if (!resp.ok) return;
      const data = await resp.json();
      if (!data || typeof data !== 'object') return;
      if (Number.isFinite(Number(data.dolarBlueArs)) && Number(data.dolarBlueArs) > 0) {
        cfg.dolarBlueArs = Number(data.dolarBlueArs);
      }
      if (typeof data.dolarBlueDate === 'string' && data.dolarBlueDate) {
        cfg.dolarBlueDate = data.dolarBlueDate;
      }
      if (typeof data.whatsappNumber === 'string' && data.whatsappNumber) {
        cfg.whatsappNumber = data.whatsappNumber;
      }
      if (typeof data.whatsappDisplay === 'string' && data.whatsappDisplay) {
        cfg.whatsappDisplay = data.whatsappDisplay;
      }
      cfg.whatsappConfigured = Boolean(data.whatsappConfigured);
      hydrateBrandData();
      renderCatalog();
      renderQuotePickers();
      updateSummary();
      if (typeof window.forjaRefreshBuilder === 'function') window.forjaRefreshBuilder();
      if (typeof window.forjaRefreshExamples === 'function') window.forjaRefreshExamples();
    } catch (_err) {
      // Mantiene valores locales de siteConfig.js
    }
  }

  // Inicialización ordenada
  captureUtmParams();
  loadConsentState();
  restoreDraft();
  hydrateBrandData();
  renderCatalog();
  renderQuotePickers();
  syncFormFields();
  updateSummary();
  initBottomSheet();
  initCookieBanner();
  initHeroParallax();
  initEvents();
  loadPublicConfig();
})();
