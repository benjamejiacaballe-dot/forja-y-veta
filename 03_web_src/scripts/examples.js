/**
 * Galería de 12 ejemplos concretos de proyectos en Salta Capital para Forja y Veta.
 * Renderiza únicamente con nodos DOM seguros (sin innerHTML) y aplica la misma
 * fórmula de presupuesto ARS que server.js, builder.js y app.js.
 */
(() => {
  'use strict';

  const cfg = window.FORJA_CONFIG;
  if (!cfg || !Array.isArray(cfg.projectExamples)) return;

  const state = {
    filter: 'todos',
  };

  const roundK = (v) => Math.round(v / 1000) * 1000;
  const formatArs = (v) => new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(roundK(v));

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  };

  const getService = (id) => cfg.services.find((s) => s.id === id) || cfg.services[0];
  const getMode = (id) => (cfg.materialModes || []).find((m) => m.id === id) || cfg.materialModes[0];
  const getWood = (id) => (cfg.woods || []).find((w) => w.id === id) || cfg.woods[0];
  const getWoodTone = (id) => (cfg.woodTones || []).find((t) => t.id === id) || null;
  const getMetal = (id) => (cfg.metals || []).find((m) => m.id === id) || cfg.metals[0];
  const getProfile = (id) => (cfg.steelProfiles || []).find((p) => p.id === id) || cfg.steelProfiles[0];

  function sendAnalytics(event, detail) {
    if (typeof window.forjaSendAnalytics === 'function') {
      window.forjaSendAnalytics(event, detail);
      return;
    }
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

  function computeExampleRange(example) {
    const service = getService(example.serviceId);
    const mode = getMode(example.materialMode);
    const includesWood = example.materialMode !== 'solo_metal';
    const includesMetal = example.materialMode !== 'solo_madera';

    const wood = includesWood ? getWood(example.woodType) : getWood('sin_madera');
    const metal = includesMetal ? getMetal(example.metalFinish) : getMetal('a_definir');
    const profile = includesMetal ? getProfile(example.steelProfile) : null;
    const chosenAddons = (cfg.addons || []).filter((a) => (example.addons || []).includes(a.id));
    const addonUsd = chosenAddons.reduce((acc, a) => acc + a.usd, 0);

    const w = Number(example.dims?.width) || service.defaultDims.width;
    const d = Number(example.dims?.depth) || service.defaultDims.depth;
    const ratio = (w * d) / service.baseAreaCm2;
    const sizeFactor = Math.max(0.75, Math.min(2.15, Math.pow(ratio, 0.52)));
    const profileFactor = profile ? profile.factor : 1.0;

    const minUsd = Math.round(service.baseUsdMin * sizeFactor * mode.priceFactor * wood.factor * metal.factor * profileFactor + addonUsd);
    const maxUsd = Math.round(service.baseUsdMax * sizeFactor * mode.priceFactor * wood.factor * metal.factor * profileFactor + addonUsd);

    return {
      service,
      mode,
      wood,
      metal,
      profile,
      chosenAddons,
      minArs: roundK(minUsd * cfg.dolarBlueArs),
      maxArs: roundK(maxUsd * cfg.dolarBlueArs),
    };
  }

  function formatDims(example) {
    if (example.serviceId === 'soldadura') {
      return 'Medida en obra (ref. 100 × 100 cm)';
    }
    const w = Math.round(example.dims.width);
    const d = Math.round(example.dims.depth);
    const h = example.dims.height ? ` × ${Math.round(example.dims.height)}` : '';
    return `${w} × ${d}${h} cm`;
  }

  function renderFilters() {
    const host = document.getElementById('examples-filters');
    if (!host) return;
    host.replaceChildren();

    const filters = cfg.exampleFilters || [
      { id: 'todos', label: `Todos (${cfg.projectExamples.length})` },
    ];

    filters.forEach((f) => {
      const btn = el('button', 'filter-btn', f.label);
      btn.type = 'button';
      btn.dataset.exampleFilter = f.id;
      btn.setAttribute('aria-pressed', state.filter === f.id ? 'true' : 'false');
      btn.addEventListener('click', () => {
        state.filter = f.id;
        renderFilters();
        renderGrid();
        sendAnalytics('catalog_filter', `ejemplos_${f.id}`);
      });
      host.appendChild(btn);
    });
  }

  function renderGrid() {
    const grid = document.getElementById('examples-grid');
    if (!grid) return;
    grid.replaceChildren();

    const items = state.filter === 'todos'
      ? cfg.projectExamples
      : cfg.projectExamples.filter((ex) => ex.env === state.filter);

    items.forEach((example) => {
      const calc = computeExampleRange(example);
      const tone = example.woodTone ? getWoodTone(example.woodTone) : null;

      const card = el('article', 'ex-card');

      const media = el('div', 'ex-media');
      const img = document.createElement('img');
      img.src = example.image;
      img.alt = example.alt;
      img.loading = 'eager';
      img.width = 960;
      img.height = 720;
      media.appendChild(img);

      const body = el('div', 'ex-body');
      const head = el('div', 'ex-head');
      head.appendChild(el('h3', 'ex-title', example.title));
      head.appendChild(el('span', 'ex-price mono', `${formatArs(calc.minArs)} a ${formatArs(calc.maxArs)}`));

      const desc = el('p', 'ex-desc', example.desc);

      const specs = el('dl', 'ex-specs');
      const addSpec = (label, value) => {
        const pair = el('div', 'ex-spec-row');
        pair.appendChild(el('dt', '', label));
        pair.appendChild(el('dd', '', value));
        specs.appendChild(pair);
      };

      const materialParts = [calc.mode.label];
      if (example.materialMode !== 'solo_metal') {
        materialParts.push(tone ? `${calc.wood.shortLabel} (${tone.label})` : calc.wood.shortLabel);
      }
      if (calc.profile) {
        materialParts.push(calc.profile.shortLabel);
      }

      addSpec('Medidas', formatDims(example));
      addSpec('Materiales', materialParts.join(', '));
      addSpec('Modalidad', example.modality);

      const actions = el('div', 'ex-actions');

      const customizeBtn = el('button', 'btn btn-ghost ex-btn', 'Personalizar en el armador');
      customizeBtn.type = 'button';
      customizeBtn.addEventListener('click', () => {
        if (typeof window.forjaLoadPresetInBuilder === 'function') {
          window.forjaLoadPresetInBuilder(example);
        }
        sendAnalytics('builder_preset', example.id);
        document.getElementById('armador')?.scrollIntoView({ behavior: 'smooth' });
      });

      const quoteBtn = el('button', 'btn btn-primary ex-btn', 'Cotizar similar');
      quoteBtn.type = 'button';
      quoteBtn.addEventListener('click', () => {
        if (typeof window.forjaApplyBuilderConfig === 'function') {
          window.forjaApplyBuilderConfig({
            serviceId: example.serviceId,
            materialMode: example.materialMode,
            woodType: example.materialMode === 'solo_metal' ? 'sin_madera' : example.woodType,
            woodTone: example.materialMode === 'solo_metal' ? null : (example.woodTone || null),
            metalFinish: example.materialMode === 'solo_madera' ? 'a_definir' : example.metalFinish,
            steelProfile: example.materialMode === 'solo_madera' ? null : example.steelProfile,
            addons: Array.isArray(example.addons) ? [...example.addons] : [],
            widthCm: example.dims.width,
            depthCm: example.dims.depth,
            heightCm: example.dims.height,
          });
        }
        sendAnalytics('builder_preset', `quote_${example.id}`);
        document.getElementById('cotizador')?.scrollIntoView({ behavior: 'smooth' });
      });

      actions.appendChild(customizeBtn);
      actions.appendChild(quoteBtn);

      body.appendChild(head);
      body.appendChild(desc);
      body.appendChild(specs);
      body.appendChild(actions);

      card.appendChild(media);
      card.appendChild(body);
      grid.appendChild(card);
    });
  }

  function render() {
    renderFilters();
    renderGrid();
  }

  window.forjaRefreshExamples = render;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render);
  } else {
    render();
  }
})();
