/**
 * Armador interactivo de pieza y comparador de materiales para Forja y Veta.
 * El cliente toca botones para elegir rubro, combinar madera/metal, perfil de acero y extras;
 * en tiempo real se recalculan carga orientativa, rigidez, humedad, mantenimiento,
 * beneficios concretos y precio de referencia en ARS al dólar blue.
 */
(() => {
  'use strict';

  const cfg = window.FORJA_CONFIG;
  if (!cfg || !cfg.materialModes || !cfg.steelProfiles || !cfg.addons) return;

  const state = {
    serviceId: 'escritorios',
    materialMode: 'madera_metal',
    woodType: 'paraiso_macizo',
    steelProfile: 'cano_50',
    addons: ['pasacables'],
  };

  const roundK = (v) => Math.round(v / 1000) * 1000;
  const formatArs = (v) => new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(roundK(v));

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  };

  const getService = (id) => cfg.services.find((s) => s.id === id) || cfg.services[0];
  const getMode = (id) => cfg.materialModes.find((m) => m.id === id) || cfg.materialModes[0];
  const getWood = (id) => cfg.woods.find((w) => w.id === id) || cfg.woods[0];
  const getProfile = (id) => cfg.steelProfiles.find((p) => p.id === id) || cfg.steelProfiles[0];

  function computeMetrics() {
    const service = getService(state.serviceId);
    const mode = getMode(state.materialMode);
    const includesWood = state.materialMode !== 'solo_metal';
    const includesMetal = state.materialMode !== 'solo_madera';

    const wood = includesWood ? getWood(state.woodType) : getWood('sin_madera');
    const profile = includesMetal ? getProfile(state.steelProfile) : null;
    const selectedAddons = cfg.addons.filter((a) => state.addons.includes(a.id));

    const addonUsd = selectedAddons.reduce((acc, a) => acc + a.usd, 0);
    const addonLoad = selectedAddons.reduce((acc, a) => acc + a.loadBonusKg, 0);
    const addonRigidity = selectedAddons.reduce((acc, a) => acc + a.rigidityBonus, 0);
    const addonMoisture = selectedAddons.reduce((acc, a) => acc + a.moistureBonus, 0);

    const profileFactor = profile ? profile.factor : 1.0;
    const profileLoad = profile ? profile.loadBonusKg : 0;
    const profileRigidity = profile ? profile.rigidityBonus : 0;

    const minUsd = Math.round(service.baseUsdMin * mode.priceFactor * wood.factor * profileFactor + addonUsd);
    const maxUsd = Math.round(service.baseUsdMax * mode.priceFactor * wood.factor * profileFactor + addonUsd);

    const rigidityScore = Math.max(30, Math.min(99, Math.round(
      (mode.rigidityBase * 0.65) + (wood.hardnessScore * 0.25) + profileRigidity + addonRigidity
    )));

    const moistureScore = Math.max(25, Math.min(98, Math.round(
      (mode.moistureBase * 0.55) + (wood.moistureScore * 0.45) + addonMoisture
    )));

    const maintenanceScore = Math.max(30, Math.min(96, Math.round(
      mode.maintenanceScore + (selectedAddons.some((a) => a.id === 'tratamiento_ext') ? 10 : 0)
    )));

    const loadKg = service.baseLoadKg === null
      ? null
      : Math.round(service.baseLoadKg * mode.loadMultiplier + profileLoad + addonLoad);

    const dynamicBenefits = [];
    if (includesWood && includesMetal) {
      dynamicBenefits.push(`Combina ${wood.shortLabel} con ${profile.shortLabel}: calidez visual arriba y firmeza estructural abajo.`);
    } else if (includesWood) {
      dynamicBenefits.push(`${wood.shortLabel} continua sin metal a la vista: se puede lijar o renovar con facilidad con el paso de los años.`);
    } else {
      dynamicBenefits.push(`Estructura 100 % en ${profile.shortLabel}: máxima resistencia mecánica y cero deformación por humedad orgánica.`);
    }

    if (profile && profile.benefits[0]) {
      dynamicBenefits.push(profile.benefits[0]);
    } else if (wood.benefits[0]) {
      dynamicBenefits.push(wood.benefits[0]);
    }

    if (selectedAddons.length > 0) {
      dynamicBenefits.push(`Extras sumados: ${selectedAddons.map((a) => a.shortBenefit).slice(0, 2).join(' ')}`);
    } else {
      dynamicBenefits.push(wood.careTip);
    }

    return {
      service,
      mode,
      wood,
      profile,
      selectedAddons,
      includesWood,
      includesMetal,
      minUsd,
      maxUsd,
      minArs: roundK(minUsd * cfg.dolarBlueArs),
      maxArs: roundK(maxUsd * cfg.dolarBlueArs),
      loadKg,
      rigidityScore,
      moistureScore,
      maintenanceScore,
      dynamicBenefits,
    };
  }

  function renderControls() {
    const pieceHost = document.getElementById('bld-pieces');
    if (pieceHost) {
      pieceHost.innerHTML = '';
      cfg.services.forEach((s) => {
        const b = el('button', 'bld-chip', s.name.split(' y ')[0]);
        b.type = 'button';
        b.setAttribute('aria-pressed', state.serviceId === s.id ? 'true' : 'false');
        b.addEventListener('click', () => {
          state.serviceId = s.id;
          if (s.id === 'soldadura') {
            state.materialMode = 'solo_metal';
          }
          render();
        });
        pieceHost.appendChild(b);
      });
    }

    const modeHost = document.getElementById('bld-modes');
    if (modeHost) {
      modeHost.innerHTML = '';
      cfg.materialModes.forEach((m) => {
        const b = el('button', 'bld-mode-btn');
        b.type = 'button';
        const disabled = state.serviceId === 'soldadura' && m.id !== 'solo_metal';
        b.disabled = disabled;
        b.setAttribute('aria-pressed', state.materialMode === m.id ? 'true' : 'false');
        b.appendChild(el('strong', '', m.label));
        b.appendChild(el('span', '', disabled ? 'Solo aplica acero en soldadura' : m.shortLabel));
        b.addEventListener('click', () => {
          state.materialMode = m.id;
          if (m.id !== 'solo_metal' && state.woodType === 'sin_madera') {
            state.woodType = 'paraiso_macizo';
          }
          render();
        });
        modeHost.appendChild(b);
      });
    }

    const woodWrap = document.getElementById('bld-wood-group');
    const woodHost = document.getElementById('bld-woods');
    const showWood = state.materialMode !== 'solo_metal';
    if (woodWrap) woodWrap.hidden = !showWood;
    if (woodHost && showWood) {
      woodHost.innerHTML = '';
      cfg.woods.filter((w) => w.id !== 'sin_madera' && w.id !== 'a_definir').forEach((w) => {
        const b = el('button', 'bld-chip', w.shortLabel);
        b.type = 'button';
        b.setAttribute('aria-pressed', state.woodType === w.id ? 'true' : 'false');
        b.addEventListener('click', () => {
          state.woodType = w.id;
          render();
        });
        woodHost.appendChild(b);
      });
    }

    const steelWrap = document.getElementById('bld-steel-group');
    const steelHost = document.getElementById('bld-steels');
    const showSteel = state.materialMode !== 'solo_madera';
    if (steelWrap) steelWrap.hidden = !showSteel;
    if (steelHost && showSteel) {
      steelHost.innerHTML = '';
      cfg.steelProfiles.forEach((p) => {
        const b = el('button', 'bld-chip', p.shortLabel);
        b.type = 'button';
        b.setAttribute('aria-pressed', state.steelProfile === p.id ? 'true' : 'false');
        b.addEventListener('click', () => {
          state.steelProfile = p.id;
          render();
        });
        steelHost.appendChild(b);
      });
    }

    const addonsHost = document.getElementById('bld-addons');
    if (addonsHost) {
      addonsHost.innerHTML = '';
      cfg.addons.forEach((a) => {
        const active = state.addons.includes(a.id);
        const b = el('button', 'bld-addon-btn', `${active ? 'Quitar: ' : '+ '}${a.label} (+${formatArs(a.usd * cfg.dolarBlueArs)})`);
        b.type = 'button';
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
        b.addEventListener('click', () => {
          if (state.addons.includes(a.id)) {
            state.addons = state.addons.filter((id) => id !== a.id);
          } else {
            state.addons.push(a.id);
          }
          render();
        });
        addonsHost.appendChild(b);
      });
    }
  }

  function levelText(score) {
    if (score >= 88) return 'Industrial';
    if (score >= 72) return 'Alta';
    return 'Media';
  }

  function renderResults() {
    const m = computeMetrics();
    const img = document.getElementById('bld-preview-img');
    const title = document.getElementById('bld-preview-title');
    const combo = document.getElementById('bld-preview-combo');
    const price = document.getElementById('bld-price-range');
    const loadVal = document.getElementById('bld-load-value');
    const metersHost = document.getElementById('bld-meters');
    const benHost = document.getElementById('bld-benefits');
    const compHost = document.getElementById('bld-compare');

    if (img) {
      img.src = m.service.image;
      img.alt = m.service.alt;
    }
    if (title) title.textContent = m.service.name;
    if (combo) {
      const parts = [m.mode.label];
      if (m.includesWood) parts.push(m.wood.shortLabel);
      if (m.includesMetal && m.profile) parts.push(m.profile.shortLabel);
      if (m.selectedAddons.length > 0) parts.push(`${m.selectedAddons.length} extra(s)`);
      combo.textContent = parts.join(' + ');
    }
    if (price) price.textContent = `${formatArs(m.minArs)} a ${formatArs(m.maxArs)}`;
    if (loadVal) {
      loadVal.textContent = m.loadKg === null
        ? 'Cálculo estructural en domicilio'
        : `Hasta ${m.loadKg} kg distribuidos`;
    }

    if (metersHost) {
      metersHost.innerHTML = '';
      [
        { label: 'Rigidez y resistencia a flexión', score: m.rigidityScore, txt: `${m.rigidityScore}% (${levelText(m.rigidityScore)})` },
        { label: 'Resistencia a humedad e intemperie', score: m.moistureScore, txt: `${m.moistureScore}% (${levelText(m.moistureScore)})` },
        { label: 'Facilidad de mantenimiento', score: m.maintenanceScore, txt: `${m.maintenanceScore}% (${m.mode.maintenanceLabel})` },
      ].forEach((row) => {
        const item = el('div', 'bld-meter');
        const head = el('div', 'bld-meter-head');
        head.appendChild(el('span', '', row.label));
        head.appendChild(el('strong', 'mono', row.txt));
        const track = el('div', 'bld-meter-track');
        const fill = el('div', 'bld-meter-fill');
        fill.style.width = `${row.score}%`;
        track.appendChild(fill);
        item.appendChild(head);
        item.appendChild(track);
        metersHost.appendChild(item);
      });
    }

    if (benHost) {
      benHost.innerHTML = '';
      m.dynamicBenefits.forEach((b) => {
        benHost.appendChild(el('li', '', b));
      });
    }

    if (compHost) {
      compHost.innerHTML = '';
      cfg.materialModes.forEach((mode) => {
        const col = el('div', `bld-comp-col${mode.id === state.materialMode ? ' is-active' : ''}`);
        col.appendChild(el('strong', '', mode.label));
        col.appendChild(el('p', 'bld-comp-pro', mode.benefits[0]));
        col.appendChild(el('p', 'bld-comp-con', `Considerar: ${mode.tradeoff}`));
        col.appendChild(el('span', 'bld-comp-ideal', `Ideal: ${mode.idealFor}`));
        compHost.appendChild(col);
      });
    }

    const sendBtn = document.getElementById('bld-send-to-quote');
    if (sendBtn) {
      sendBtn.onclick = () => {
        if (typeof window.forjaApplyBuilderConfig === 'function') {
          window.forjaApplyBuilderConfig({
            serviceId: state.serviceId,
            materialMode: state.materialMode,
            woodType: m.includesWood ? state.woodType : 'sin_madera',
            steelProfile: m.includesMetal ? state.steelProfile : null,
            addons: [...state.addons],
          });
        }
        document.getElementById('cotizador')?.scrollIntoView({ behavior: 'smooth' });
      };
    }
  }

  function render() {
    renderControls();
    renderResults();
  }

  window.forjaRefreshBuilder = render;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render);
  } else {
    render();
  }
})();
