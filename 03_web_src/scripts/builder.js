/**
 * Armador interactivo y estudio de plano técnico para Forja y Veta.
 * Construye el plano SVG exclusivamente con document.createElementNS('http://www.w3.org/2000/svg', ...)
 * y texto dinámico con textContent (sin innerHTML).
 * Aplica la misma fórmula matemática de precios ARS que server.js, examples.js y app.js.
 */
(() => {
  'use strict';

  const cfg = window.FORJA_CONFIG;
  if (!cfg || !cfg.materialModes || !cfg.steelProfiles || !cfg.addons) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const state = {
    serviceId: 'escritorios',
    materialMode: 'madera_metal',
    woodType: 'paraiso_macizo',
    woodTone: 'natural_mate',
    metalFinish: 'negro_mate',
    steelProfile: 'cano_50',
    addons: ['pasacables'],
    widthCm: 140,
    depthCm: 70,
    heightCm: 75,
    previewMode: 'blueprint', // 'blueprint' | 'photo'
    compareTab: 'modes', // 'modes' | 'woods'
    lastInteractSentAt: 0,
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

  const svgEl = (tag, attrs) => {
    const n = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.entries(attrs).forEach(([k, v]) => {
        if (v !== undefined && v !== null) n.setAttribute(k, String(v));
      });
    }
    return n;
  };

  const getService = (id) => cfg.services.find((s) => s.id === id) || cfg.services[0];
  const getMode = (id) => cfg.materialModes.find((m) => m.id === id) || cfg.materialModes[0];
  const getWood = (id) => cfg.woods.find((w) => w.id === id) || cfg.woods[0];
  const getWoodTone = (id) => (cfg.woodTones || []).find((t) => t.id === id) || (cfg.woodTones ? cfg.woodTones[0] : null);
  const getMetal = (id) => (cfg.metals || []).find((m) => m.id === id) || cfg.metals[0];
  const getProfile = (id) => cfg.steelProfiles.find((p) => p.id === id) || cfg.steelProfiles[0];

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function sendInteractOnce() {
    const now = Date.now();
    if (now - state.lastInteractSentAt < 15000) return;
    state.lastInteractSentAt = now;
    if (typeof window.forjaSendAnalytics === 'function') {
      window.forjaSendAnalytics('builder_interact', state.serviceId);
    }
  }

  function syncDimsToService(service) {
    if (!service.sliderBounds) {
      state.widthCm = service.defaultDims.width;
      state.depthCm = service.defaultDims.depth;
      state.heightCm = service.defaultDims.height;
      return;
    }
    const [wMin, wMax] = service.sliderBounds.width;
    const [dMin, dMax] = service.sliderBounds.depth;
    const [hMin, hMax] = service.sliderBounds.height;
    state.widthCm = clamp(service.defaultDims.width, wMin, wMax);
    state.depthCm = clamp(service.defaultDims.depth, dMin, dMax);
    state.heightCm = clamp(service.defaultDims.height || hMin, hMin, hMax);
  }

  function computePriceRange(service, mode, wood, metal, profile, addonUsd, widthCm, depthCm) {
    const w = Number(widthCm) || service.defaultDims.width;
    const d = Number(depthCm) || service.defaultDims.depth;
    const ratio = (w * d) / service.baseAreaCm2;
    const sizeFactor = Math.max(0.75, Math.min(2.15, Math.pow(ratio, 0.52)));
    const profileFactor = profile ? profile.factor : 1.0;

    const minUsd = Math.round(service.baseUsdMin * sizeFactor * mode.priceFactor * wood.factor * metal.factor * profileFactor + addonUsd);
    const maxUsd = Math.round(service.baseUsdMax * sizeFactor * mode.priceFactor * wood.factor * metal.factor * profileFactor + addonUsd);

    return {
      sizeFactor,
      minUsd,
      maxUsd,
      minArs: roundK(minUsd * cfg.dolarBlueArs),
      maxArs: roundK(maxUsd * cfg.dolarBlueArs),
    };
  }

  function computeWeightKg(service, includesWood, includesMetal, wood, profile, selectedAddons, hasDoubleThickness) {
    if (service.id === 'soldadura') return null;

    const wM = (Number(state.widthCm) || service.defaultDims.width) / 100;
    const dM = (Number(state.depthCm) || service.defaultDims.depth) / 100;
    const hM = (Number(state.heightCm) || service.defaultDims.height || 75) / 100;

    let woodWeight = 0;
    if (includesWood && service.thicknessMm) {
      const baseThickMm = service.thicknessMm[wood.id] || 28;
      const thickM = (hasDoubleThickness ? 40 : baseThickMm) / 1000;
      const density = wood.densityKgM3 || 650;
      if (service.id === 'estanterias') {
        const shelves = Math.max(2, Math.min(6, Math.round(hM / 0.42)));
        woodWeight = wM * dM * thickM * density * shelves;
      } else if (service.id === 'estructuras') {
        woodWeight = wM * dM * 0.018 * density * 0.42;
      } else if (service.id === 'propuesta') {
        woodWeight = (wM * dM * thickM + wM * hM * 0.016 * 0.65) * density;
      } else {
        woodWeight = wM * dM * thickM * density;
      }
    }

    let steelWeight = 0;
    if (includesMetal && profile) {
      const kgPerM = profile.kgPerMeter || 2.0;
      let meters = 0;
      if (service.id === 'estanterias') {
        const shelves = Math.max(2, Math.min(6, Math.round(hM / 0.42)));
        meters = (4 * hM) + (2 * shelves * dM) + (shelves * 0.8 * wM);
      } else if (service.id === 'estructuras') {
        meters = (4 * hM) + (2 * wM) + (3 * dM);
      } else if (service.id === 'propuesta') {
        meters = (6 * hM) + (4 * wM) + (6 * dM);
      } else if (service.id === 'barras') {
        meters = (4 * hM) + (2 * wM) + (4 * dM) + wM;
      } else {
        meters = (4 * hM) + (2 * wM) + (2 * dM);
      }
      steelWeight = meters * kgPerM;
    }

    const addonWeight = selectedAddons.reduce((acc, a) => acc + (a.id === 'doble_espesor' ? 0 : (a.weightKg || 0)), 0);
    const total = Math.max(8, Math.round(woodWeight + steelWeight + addonWeight));
    return total;
  }

  function computeMetrics() {
    const service = getService(state.serviceId);
    const mode = getMode(state.materialMode);
    const includesWood = state.materialMode !== 'solo_metal';
    const includesMetal = state.materialMode !== 'solo_madera';

    const wood = includesWood ? getWood(state.woodType) : getWood('sin_madera');
    const woodTone = includesWood ? getWoodTone(state.woodTone) : null;
    const metal = includesMetal ? getMetal(state.metalFinish) : getMetal('a_definir');
    const profile = includesMetal ? getProfile(state.steelProfile) : null;
    const selectedAddons = cfg.addons.filter((a) => state.addons.includes(a.id));
    const hasDoubleThickness = includesWood && selectedAddons.some((a) => a.id === 'doble_espesor');

    const addonUsd = selectedAddons.reduce((acc, a) => acc + a.usd, 0);
    const addonLoad = selectedAddons.reduce((acc, a) => acc + a.loadBonusKg, 0);
    const addonRigidity = selectedAddons.reduce((acc, a) => acc + a.rigidityBonus, 0);
    const addonMoisture = selectedAddons.reduce((acc, a) => acc + a.moistureBonus, 0);

    const profileLoad = profile ? profile.loadBonusKg : 0;
    const profileRigidity = profile ? profile.rigidityBonus : 0;

    const price = computePriceRange(
      service,
      mode,
      wood,
      metal,
      profile,
      addonUsd,
      state.widthCm,
      state.depthCm
    );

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

    const steelSpec = !includesMetal || !profile
      ? 'No aplica'
      : (service.id === 'soldadura' ? `Refuerzo (${profile.shortLabel})` : profile.thicknessSpec);

    const topThicknessSpec = !includesWood || !service.thicknessMm
      ? 'No aplica'
      : `${hasDoubleThickness ? 40 : (service.thicknessMm[wood.id] || 28)} mm`;

    const approxWeightKg = computeWeightKg(service, includesWood, includesMetal, wood, profile, selectedAddons, hasDoubleThickness);

    const dynamicBenefits = [];
    if (includesWood && includesMetal) {
      dynamicBenefits.push(`Combina ${wood.shortLabel} (${woodTone ? woodTone.label : 'Natural'}) con ${profile.shortLabel} en ${metal.label.toLowerCase()}: calidez arriba y firmeza estructural abajo.`);
    } else if (includesWood) {
      dynamicBenefits.push(`${wood.shortLabel} continua sin metal a la vista: se lija o renueva fácilmente frente al aire seco de Salta.`);
    } else {
      dynamicBenefits.push(`Estructura 100 % en ${profile.shortLabel}: máxima resistencia mecánica y cero deformación por humedad.`);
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
      woodTone,
      metal,
      profile,
      selectedAddons,
      addonUsd,
      includesWood,
      includesMetal,
      hasDoubleThickness,
      ...price,
      loadKg,
      rigidityScore,
      moistureScore,
      maintenanceScore,
      steelSpec,
      topThicknessSpec,
      approxWeightKg,
      dynamicBenefits,
    };
  }

  /* =========================================================
     PLANO TÉCNICO SVG (100 % createElementNS, cero innerHTML)
     ========================================================= */
  function addDimH(parent, x1, x2, y, label, tickYOffset) {
    const ext = tickYOffset || -12;
    const g = svgEl('g', { stroke: '#929DA7', 'stroke-width': 1 });
    g.appendChild(svgEl('line', { x1, y1: y + ext, x2: x1, y2: y + 6, 'stroke-opacity': 0.55 }));
    g.appendChild(svgEl('line', { x1: x2, y1: y + ext, x2: x2, y2: y + 6, 'stroke-opacity': 0.55 }));
    g.appendChild(svgEl('line', { x1, y1: y, x2: x2, y2: y }));
    g.appendChild(svgEl('line', { x1: x1 - 4, y1: y + 4, x2: x1 + 4, y2: y - 4, stroke: '#FF7A68' }));
    g.appendChild(svgEl('line', { x1: x2 - 4, y1: y + 4, x2: x2 + 4, y2: y - 4, stroke: '#FF7A68' }));
    parent.appendChild(g);

    const mid = (x1 + x2) / 2;
    const pillW = Math.max(76, label.length * 6.8 + 14);
    parent.appendChild(svgEl('rect', {
      x: mid - pillW / 2,
      y: y - 9,
      width: pillW,
      height: 18,
      rx: 3,
      fill: '#14171B',
    }));
    const t = svgEl('text', {
      x: mid,
      y: y + 4,
      'text-anchor': 'middle',
      fill: '#EDF0F2',
      'font-family': 'IBM Plex Mono, monospace',
      'font-size': 10.5,
      'font-weight': 600,
    });
    t.textContent = label;
    parent.appendChild(t);
  }

  function addDimV(parent, x, y1, y2, label) {
    const dimX = Math.min(x, 456);
    const g = svgEl('g', { stroke: '#929DA7', 'stroke-width': 1 });
    g.appendChild(svgEl('line', { x1: dimX - 12, y1, x2: dimX + 6, y2: y1, 'stroke-opacity': 0.55 }));
    g.appendChild(svgEl('line', { x1: dimX - 12, y1: y2, x2: dimX + 6, y2: y2, 'stroke-opacity': 0.55 }));
    g.appendChild(svgEl('line', { x1: dimX, y1, x2: dimX, y2 }));
    g.appendChild(svgEl('line', { x1: dimX - 4, y1: y1 + 4, x2: dimX + 4, y2: y1 - 4, stroke: '#FF7A68' }));
    g.appendChild(svgEl('line', { x1: dimX - 4, y1: y2 + 4, x2: dimX + 4, y2: y2 - 4, stroke: '#FF7A68' }));
    parent.appendChild(g);

    const midY = (y1 + y2) / 2;
    const tx = svgEl('text', {
      x: dimX + 8,
      y: midY + 4,
      fill: '#C8CED3',
      'font-family': 'IBM Plex Mono, monospace',
      'font-size': 10,
      'font-weight': 600,
    });
    tx.textContent = label;
    parent.appendChild(tx);
  }

  function addWoodGrain(parent, x, y, w, h, strokeColor) {
    if (h < 8 || w < 40) return;
    const rows = h >= 18 ? 3 : 2;
    for (let i = 1; i <= rows; i += 1) {
      const ly = y + (h / (rows + 1)) * i;
      parent.appendChild(svgEl('line', {
        x1: x + 8,
        y1: ly,
        x2: x + w - 8,
        y2: ly + (i % 2 === 0 ? 0.6 : -0.6),
        stroke: strokeColor,
        'stroke-width': 0.8,
        'stroke-opacity': 0.45,
      }));
    }
  }

  function buildBlueprintSvg(m) {
    const hasAddon = (id) => m.selectedAddons.some((a) => a.id === id);
    const hasCrucetas = hasAddon('crucetas');
    const hasEstante = hasAddon('estante_apoyapies');
    const hasPasacables = hasAddon('pasacables');
    const hasRegatones = hasAddon('regatones');
    const hasDoble = m.hasDoubleThickness;
    const hasBandeja = hasAddon('bandeja_teclado');
    const hasExt = hasAddon('tratamiento_ext');

    const woodFill = m.includesWood && m.woodTone ? m.woodTone.hex : (m.metal.swatchHex || '#49515C');
    const woodStroke = m.includesWood && m.woodTone ? m.woodTone.stroke : '#7E8995';

    const rawMetalHex = m.includesMetal ? (m.metal.swatchHex || '#1E2228') : woodFill;
    const metalFill = m.includesMetal ? rawMetalHex : woodFill;
    const metalRim = m.includesMetal
      ? (m.metal.id === 'negro_mate' ? '#707B88' : (m.metal.id === 'oxido_sellado' ? '#C78262' : '#8E99A6'))
      : woodStroke;

    const legPx = !m.includesMetal
      ? 14
      : (m.profile && m.profile.id === 'perfil_upn' ? 16 : (m.profile && m.profile.id === 'cano_50' ? 12 : 8));

    const ariaParts = [
      `Plano técnico esquemático de ${m.service.name}`,
      m.service.id === 'soldadura' ? 'medida en obra' : `${state.widthCm} por ${state.depthCm} por ${state.heightCm} centímetros`,
      m.includesWood && m.woodTone ? `madera tono ${m.woodTone.label}` : null,
      m.includesMetal ? `acero ${m.metal.label}` : 'construcción en madera maciza',
      m.selectedAddons.length > 0 ? `extras: ${m.selectedAddons.map((a) => a.label).join(', ')}` : null,
    ].filter(Boolean);

    const svg = svgEl('svg', {
      viewBox: '0 0 560 360',
      class: 'bld-blueprint-svg',
      role: 'img',
      'aria-label': ariaParts.join(', '),
    });

    // Grid técnico de fondo
    const defs = svgEl('defs');
    const patSmall = svgEl('pattern', { id: 'fyv-grid-s', width: 20, height: 20, patternUnits: 'userSpaceOnUse' });
    patSmall.appendChild(svgEl('path', {
      d: 'M 20 0 L 0 0 0 20',
      fill: 'none',
      stroke: 'rgba(146,157,167,0.09)',
      'stroke-width': 0.75,
    }));
    const patMajor = svgEl('pattern', { id: 'fyv-grid-m', width: 80, height: 80, patternUnits: 'userSpaceOnUse' });
    patMajor.appendChild(svgEl('rect', { width: 80, height: 80, fill: 'url(#fyv-grid-s)' }));
    patMajor.appendChild(svgEl('path', {
      d: 'M 80 0 L 0 0 0 80',
      fill: 'none',
      stroke: 'rgba(146,157,167,0.16)',
      'stroke-width': 1,
    }));
    defs.appendChild(patSmall);
    defs.appendChild(patMajor);
    svg.appendChild(defs);

    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 560, height: 360, fill: '#14171B' }));
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 560, height: 360, fill: 'url(#fyv-grid-m)' }));

    // Marcas finas de borde técnico
    const frameG = svgEl('g', { stroke: 'rgba(146,157,167,0.22)', 'stroke-width': 1, fill: 'none' });
    frameG.appendChild(svgEl('rect', { x: 14, y: 14, width: 532, height: 332, rx: 3 }));
    svg.appendChild(frameG);

    // Encabezado técnico discreto
    const headTxt = svgEl('text', {
      x: 28,
      y: 34,
      fill: '#ABB5BE',
      'font-family': 'IBM Plex Mono, monospace',
      'font-size': 10,
      'letter-spacing': '0.06em',
    });
    headTxt.textContent = m.service.id === 'soldadura'
      ? 'DETALLE DE UNION SOLDADA'
      : `ALZADO FRONTAL / ${m.mode.label.toUpperCase()}`;
    svg.appendChild(headTxt);

    // Badge UV + ANTIÓXIDO si corresponde
    if (hasExt) {
      svg.appendChild(svgEl('rect', {
        x: 414,
        y: 22,
        width: 118,
        height: 20,
        rx: 10,
        fill: '#1E2126',
        stroke: '#FF4832',
        'stroke-width': 1,
      }));
      const uvTxt = svgEl('text', {
        x: 473,
        y: 35.5,
        'text-anchor': 'middle',
        fill: '#FF9485',
        'font-family': 'IBM Plex Mono, monospace',
        'font-size': 9.2,
        'font-weight': 600,
      });
      uvTxt.textContent = 'UV + ANTIÓXIDO';
      svg.appendChild(uvTxt);
    }

    const groundY = 278;
    const drawLayer = svgEl('g');
    svg.appendChild(drawLayer);

    // Línea de piso base (excepto en detalle de unión soldada)
    if (m.service.id !== 'soldadura') {
      drawLayer.appendChild(svgEl('line', {
        x1: 54,
        y1: groundY,
        x2: 474,
        y2: groundY,
        stroke: 'rgba(146,157,167,0.4)',
        'stroke-width': 1.2,
        'stroke-dasharray': '5 4',
      }));
    }

    const addFeet = (positions) => {
      if (!hasRegatones) return;
      positions.forEach((cx) => {
        drawLayer.appendChild(svgEl('rect', {
          x: cx - Math.max(7, legPx / 2 + 2),
          y: groundY - 5,
          width: Math.max(14, legPx + 4),
          height: 5,
          rx: 1.5,
          fill: '#FF4832',
          stroke: '#111316',
          'stroke-width': 0.8,
        }));
      });
    };

    const addXBrace = (x1, y1, x2, y2, strokeCol) => {
      const col = strokeCol || metalRim;
      drawLayer.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: col, 'stroke-width': 2.2, 'stroke-linecap': 'round' }));
      drawLayer.appendChild(svgEl('line', { x1: x2, y1, x2: x1, y2, stroke: col, 'stroke-width': 2.2, 'stroke-linecap': 'round' }));
    };

    const slabH = hasDoble ? 22 : (m.includesWood ? 13 : 9);

    if (m.service.id === 'mesas') {
      const drawW = clamp(Math.round(state.widthCm * 1.3), 180, 350);
      const drawH = clamp(Math.round(state.heightCm * 2.15), 92, 168);
      const x0 = Math.round(256 - drawW / 2);
      const topY = groundY - drawH;
      const footLift = hasRegatones ? 5 : 0;
      const legY = topY + slabH;
      const legH = groundY - footLift - legY;
      const leftLegX = x0 + 20;
      const rightLegX = x0 + drawW - 20 - legPx;

      // Crucetas traseras
      if (hasCrucetas) {
        addXBrace(leftLegX + legPx, legY + 12, rightLegX, groundY - footLift - 12);
      }

      // Estante / travesaño inferior
      if (hasEstante) {
        const shelfY = Math.round(groundY - footLift - legH * 0.28);
        drawLayer.appendChild(svgEl('rect', {
          x: leftLegX + legPx,
          y: shelfY,
          width: rightLegX - (leftLegX + legPx),
          height: m.includesWood ? 9 : 7,
          fill: m.includesWood ? woodFill : metalFill,
          stroke: m.includesWood ? woodStroke : metalRim,
          'stroke-width': 1.2,
        }));
      }

      // Faldón superior
      drawLayer.appendChild(svgEl('rect', {
        x: leftLegX + legPx,
        y: legY,
        width: rightLegX - (leftLegX + legPx),
        height: m.includesMetal ? 12 : 16,
        fill: metalFill,
        stroke: metalRim,
        'stroke-width': 1.2,
      }));

      // Patas
      [leftLegX, rightLegX].forEach((lx) => {
        drawLayer.appendChild(svgEl('rect', {
          x: lx,
          y: legY,
          width: legPx,
          height: legH,
          fill: metalFill,
          stroke: metalRim,
          'stroke-width': 1.3,
        }));
      });

      // Bandeja / cajón bajo tapa
      if (hasBandeja) {
        const bw = Math.round(Math.min(130, drawW * 0.38));
        const bx = Math.round(256 - bw / 2);
        drawLayer.appendChild(svgEl('rect', {
          x: bx,
          y: legY + 12,
          width: bw,
          height: 20,
          rx: 1.5,
          fill: '#232830',
          stroke: metalRim,
          'stroke-width': 1.3,
        }));
        drawLayer.appendChild(svgEl('line', {
          x1: bx + bw / 2 - 14,
          y1: legY + 22,
          x2: bx + bw / 2 + 14,
          y2: legY + 22,
          stroke: '#EDF0F2',
          'stroke-width': 1.8,
        }));
      }

      // Pasacables opcional
      if (hasPasacables) {
        drawLayer.appendChild(svgEl('rect', {
          x: x0 + drawW - 96,
          y: legY + 13,
          width: 48,
          height: 11,
          rx: 2,
          fill: '#1D2228',
          stroke: '#FF7A68',
          'stroke-width': 1.1,
        }));
        drawLayer.appendChild(svgEl('ellipse', {
          cx: x0 + drawW - 72,
          cy: topY,
          rx: 11,
          ry: 3,
          fill: '#14171B',
          stroke: '#FF7A68',
          'stroke-width': 1.1,
        }));
      }

      // Tapa principal
      drawLayer.appendChild(svgEl('rect', {
        x: x0,
        y: topY,
        width: drawW,
        height: slabH,
        rx: 2,
        fill: woodFill,
        stroke: woodStroke,
        'stroke-width': 1.4,
      }));
      if (m.includesWood) {
        addWoodGrain(drawLayer, x0, topY, drawW, slabH, woodStroke);
        if (hasDoble) {
          drawLayer.appendChild(svgEl('line', {
            x1: x0 + 2,
            y1: topY + slabH / 2,
            x2: x0 + drawW - 2,
            y2: topY + slabH / 2,
            stroke: '#14171B',
            'stroke-width': 1,
            'stroke-opacity': 0.55,
          }));
        }
      }

      addFeet([leftLegX + legPx / 2, rightLegX + legPx / 2]);
      addDimH(svg, x0, x0 + drawW, groundY + 34, `Largo ${state.widthCm} cm`, -24);
      addDimV(svg, x0 + drawW + 24, topY, groundY, `Alto ${state.heightCm} cm`);

    } else if (m.service.id === 'escritorios') {
      const isLShape = state.depthCm >= 100;
      const drawW = clamp(Math.round(state.widthCm * 1.65), 185, 340);
      const drawH = clamp(Math.round(state.heightCm * 2.1), 132, 166);
      const x0 = Math.round(256 - drawW / 2);
      const topY = groundY - drawH;
      const footLift = hasRegatones ? 5 : 0;
      const legY = topY + slabH;
      const legH = groundY - footLift - legY;
      const leftLegX = x0 + 14;
      const rightLegX = x0 + drawW - 14 - legPx;

      // Indicación discreta de ala en L si profundidad >= 100 cm
      if (isLShape) {
        drawLayer.appendChild(svgEl('rect', {
          x: x0 + drawW - 76,
          y: topY - 40,
          width: 76,
          height: 36,
          rx: 2,
          fill: 'rgba(146,157,167,0.08)',
          stroke: '#929DA7',
          'stroke-width': 1,
          'stroke-dasharray': '4 3',
        }));
        const lNote = svgEl('text', {
          x: x0 + drawW - 38,
          y: topY - 19,
          'text-anchor': 'middle',
          fill: '#C8CED3',
          'font-family': 'IBM Plex Mono, monospace',
          'font-size': 9,
        });
        lNote.textContent = `ALA L ${state.depthCm}cm`;
        drawLayer.appendChild(lNote);
      }

      if (hasCrucetas) {
        addXBrace(leftLegX + legPx, legY + 10, rightLegX, groundY - footLift - 12);
      }

      if (hasEstante) {
        const barY = groundY - footLift - 38;
        drawLayer.appendChild(svgEl('rect', {
          x: leftLegX + legPx,
          y: barY,
          width: rightLegX - (leftLegX + legPx),
          height: 8,
          fill: metalFill,
          stroke: metalRim,
          'stroke-width': 1.1,
        }));
      }

      // Bastidor bajo tapa
      drawLayer.appendChild(svgEl('rect', {
        x: leftLegX + legPx,
        y: legY,
        width: rightLegX - (leftLegX + legPx),
        height: 10,
        fill: metalFill,
        stroke: metalRim,
        'stroke-width': 1.1,
      }));

      // Patas tipo marco
      [leftLegX, rightLegX].forEach((lx) => {
        drawLayer.appendChild(svgEl('rect', {
          x: lx,
          y: legY,
          width: legPx,
          height: legH,
          fill: metalFill,
          stroke: metalRim,
          'stroke-width': 1.3,
        }));
      });
      // Travesaños inferiores de cada pata
      drawLayer.appendChild(svgEl('rect', {
        x: leftLegX,
        y: groundY - footLift - 8,
        width: Math.min(34, legPx + 18),
        height: 7,
        fill: metalFill,
        stroke: metalRim,
        'stroke-width': 1,
      }));
      drawLayer.appendChild(svgEl('rect', {
        x: rightLegX - Math.min(18, legPx + 4),
        y: groundY - footLift - 8,
        width: Math.min(34, legPx + 18),
        height: 7,
        fill: metalFill,
        stroke: metalRim,
        'stroke-width': 1,
      }));

      if (hasPasacables) {
        drawLayer.appendChild(svgEl('rect', {
          x: x0 + 48,
          y: legY + 11,
          width: 92,
          height: 13,
          rx: 2,
          fill: '#1D2228',
          stroke: '#FF7A68',
          'stroke-width': 1.2,
        }));
        drawLayer.appendChild(svgEl('ellipse', {
          cx: x0 + 94,
          cy: topY,
          rx: 12,
          ry: 3,
          fill: '#14171B',
          stroke: '#FF7A68',
          'stroke-width': 1.1,
        }));
        const cTxt = svgEl('text', {
          x: x0 + 94,
          y: legY + 38,
          'text-anchor': 'middle',
          fill: '#FF9485',
          'font-family': 'IBM Plex Mono, monospace',
          'font-size': 8.5,
        });
        cTxt.textContent = 'BANDEJA CABLES';
        drawLayer.appendChild(cTxt);
      }

      if (hasBandeja) {
        const bw = Math.round(Math.min(126, drawW * 0.36));
        const bx = x0 + drawW - bw - 34;
        drawLayer.appendChild(svgEl('rect', {
          x: bx,
          y: legY + 11,
          width: bw,
          height: 19,
          rx: 1.5,
          fill: '#232830',
          stroke: metalRim,
          'stroke-width': 1.3,
        }));
        drawLayer.appendChild(svgEl('line', {
          x1: bx + bw / 2 - 14,
          y1: legY + 20.5,
          x2: bx + bw / 2 + 14,
          y2: legY + 20.5,
          stroke: '#EDF0F2',
          'stroke-width': 1.8,
        }));
      }

      // Tapa
      drawLayer.appendChild(svgEl('rect', {
        x: x0,
        y: topY,
        width: drawW,
        height: slabH,
        rx: 2,
        fill: woodFill,
        stroke: woodStroke,
        'stroke-width': 1.4,
      }));
      if (m.includesWood) {
        addWoodGrain(drawLayer, x0, topY, drawW, slabH, woodStroke);
        if (hasDoble) {
          drawLayer.appendChild(svgEl('line', {
            x1: x0 + 2,
            y1: topY + slabH / 2,
            x2: x0 + drawW - 2,
            y2: topY + slabH / 2,
            stroke: '#14171B',
            'stroke-width': 1,
            'stroke-opacity': 0.55,
          }));
        }
      }

      addFeet([leftLegX + legPx / 2, rightLegX + legPx / 2]);
      addDimH(svg, x0, x0 + drawW, groundY + 34, `Largo ${state.widthCm} cm`, -24);
      addDimV(svg, x0 + drawW + 24, topY, groundY, `Alto ${state.heightCm} cm`);

    } else if (m.service.id === 'estanterias') {
      const isLowRack = state.heightCm < 95;
      const drawW = clamp(Math.round(state.widthCm * 1.35), 140, 320);
      const drawH = isLowRack
        ? clamp(Math.round(state.heightCm * 1.65), 86, 132)
        : clamp(Math.round(state.heightCm * 0.88), 140, 212);
      const x0 = Math.round(256 - drawW / 2);
      const topY = groundY - drawH;
      const footLift = hasRegatones ? 5 : 0;
      const postW = Math.min(11, legPx);
      const shelfH = hasDoble ? 14 : 9;
      const shelfCount = isLowRack
        ? 3
        : clamp(Math.round(state.heightCm / 44) + 1, 4, 6);

      // Crucetas traseras de punta a punta
      if (hasCrucetas) {
        addXBrace(x0 + postW, topY + shelfH, x0 + drawW - postW, groundY - footLift - 12);
      }

      // Montantes verticales
      const cols = drawW > 220 ? [x0, Math.round(x0 + drawW / 2 - postW / 2), x0 + drawW - postW] : [x0, x0 + drawW - postW];
      cols.forEach((cx) => {
        drawLayer.appendChild(svgEl('rect', {
          x: cx,
          y: topY,
          width: postW,
          height: drawH - footLift,
          fill: metalFill,
          stroke: metalRim,
          'stroke-width': 1.2,
        }));
      });

      // Estantes dinámicos según altura
      for (let i = 0; i < shelfCount; i += 1) {
        const sy = topY + Math.round(((drawH - footLift - shelfH - 12) / (shelfCount - 1)) * i);
        drawLayer.appendChild(svgEl('rect', {
          x: x0 + 2,
          y: sy,
          width: drawW - 4,
          height: shelfH,
          rx: 1,
          fill: woodFill,
          stroke: woodStroke,
          'stroke-width': 1.2,
        }));
        if (m.includesWood) {
          addWoodGrain(drawLayer, x0 + 2, sy, drawW - 4, shelfH, woodStroke);
        }
      }

      if (hasEstante) {
        drawLayer.appendChild(svgEl('rect', {
          x: x0 + postW,
          y: groundY - footLift - 12,
          width: drawW - postW * 2,
          height: 10,
          fill: m.includesWood ? woodFill : metalFill,
          stroke: m.includesWood ? woodStroke : metalRim,
          'stroke-width': 1.1,
        }));
      }

      if (hasPasacables) {
        drawLayer.appendChild(svgEl('ellipse', {
          cx: x0 + drawW / 2,
          cy: groundY - footLift - 34,
          rx: 10,
          ry: 5,
          fill: '#14171B',
          stroke: '#FF7A68',
          'stroke-width': 1.2,
        }));
      }

      if (hasBandeja) {
        const bw = Math.round(drawW * 0.42);
        const bx = x0 + Math.round((drawW - bw) / 2);
        const by = isLowRack ? topY + shelfH + 2 : groundY - footLift - 42;
        drawLayer.appendChild(svgEl('rect', {
          x: bx,
          y: by,
          width: bw,
          height: 20,
          fill: '#232830',
          stroke: metalRim,
          'stroke-width': 1.2,
        }));
        drawLayer.appendChild(svgEl('line', {
          x1: bx + bw / 2 - 12,
          y1: by + 10,
          x2: bx + bw / 2 + 12,
          y2: by + 10,
          stroke: '#EDF0F2',
          'stroke-width': 1.7,
        }));
      }

      addFeet(cols.map((cx) => cx + postW / 2));
      addDimH(svg, x0, x0 + drawW, groundY + 34, `Ancho ${state.widthCm} cm`, -24);
      addDimV(svg, x0 + drawW + 24, topY, groundY, `Alto ${state.heightCm} cm`);

    } else if (m.service.id === 'barras') {
      const drawW = clamp(Math.round(state.widthCm * 1.28), 185, 345);
      const drawH = clamp(Math.round(state.heightCm * 1.85), 165, 206);
      const x0 = Math.round(256 - drawW / 2);
      const topY = groundY - drawH;
      const footLift = hasRegatones ? 5 : 0;
      const legY = topY + slabH;
      const legH = groundY - footLift - legY;
      const leftLegX = x0 + 22;
      const rightLegX = x0 + drawW - 22 - legPx;

      if (hasCrucetas) {
        addXBrace(leftLegX + legPx, legY + 14, rightLegX, groundY - footLift - 42);
      }

      [leftLegX, rightLegX].forEach((lx) => {
        drawLayer.appendChild(svgEl('rect', {
          x: lx,
          y: legY,
          width: legPx,
          height: legH,
          fill: metalFill,
          stroke: metalRim,
          'stroke-width': 1.3,
        }));
      });

      // Apoyapiés estructural
      const railY = groundY - footLift - 38;
      drawLayer.appendChild(svgEl('rect', {
        x: leftLegX + legPx,
        y: railY,
        width: rightLegX - (leftLegX + legPx),
        height: hasEstante ? 11 : 7,
        fill: metalFill,
        stroke: hasEstante ? '#FF7A68' : metalRim,
        'stroke-width': 1.2,
      }));
      if (hasEstante) {
        drawLayer.appendChild(svgEl('rect', {
          x: leftLegX + legPx,
          y: legY + 62,
          width: rightLegX - (leftLegX + legPx),
          height: 10,
          fill: m.includesWood ? woodFill : metalFill,
          stroke: m.includesWood ? woodStroke : metalRim,
          'stroke-width': 1.1,
        }));
      }

      // Bastidor bajo mesada
      drawLayer.appendChild(svgEl('rect', {
        x: leftLegX + legPx,
        y: legY,
        width: rightLegX - (leftLegX + legPx),
        height: 14,
        fill: metalFill,
        stroke: metalRim,
        'stroke-width': 1.2,
      }));

      if (hasBandeja) {
        const bw = Math.round(drawW * 0.36);
        const bx = Math.round(256 - bw / 2);
        drawLayer.appendChild(svgEl('rect', {
          x: bx,
          y: legY + 14,
          width: bw,
          height: 22,
          fill: '#232830',
          stroke: metalRim,
          'stroke-width': 1.2,
        }));
        drawLayer.appendChild(svgEl('line', {
          x1: bx + bw / 2 - 14,
          y1: legY + 25,
          x2: bx + bw / 2 + 14,
          y2: legY + 25,
          stroke: '#EDF0F2',
          'stroke-width': 1.8,
        }));
      }

      if (hasPasacables) {
        drawLayer.appendChild(svgEl('ellipse', {
          cx: x0 + drawW - 64,
          cy: topY,
          rx: 10,
          ry: 3,
          fill: '#14171B',
          stroke: '#FF7A68',
          'stroke-width': 1.2,
        }));
      }

      // Mesada superior con vuelo
      drawLayer.appendChild(svgEl('rect', {
        x: x0,
        y: topY,
        width: drawW,
        height: slabH,
        rx: 2,
        fill: woodFill,
        stroke: woodStroke,
        'stroke-width': 1.5,
      }));
      if (m.includesWood) {
        addWoodGrain(drawLayer, x0, topY, drawW, slabH, woodStroke);
      }

      addFeet([leftLegX + legPx / 2, rightLegX + legPx / 2]);
      addDimH(svg, x0, x0 + drawW, groundY + 34, `Largo ${state.widthCm} cm`, -24);
      addDimV(svg, x0 + drawW + 24, topY, groundY, `Alto ${state.heightCm} cm`);

    } else if (m.service.id === 'propuesta') {
      // Mostrador comercial con listones verticales (sin puertas ni portones)
      const drawW = clamp(Math.round(state.widthCm * 1.15), 185, 348);
      const drawH = clamp(Math.round(state.heightCm * 1.8), 135, 198);
      const x0 = Math.round(256 - drawW / 2);
      const topY = groundY - drawH;
      const footLift = hasRegatones ? 5 : 0;
      const bodyTop = topY + slabH;
      const bodyH = groundY - footLift - bodyTop;
      const railH = 11;
      const postW = Math.min(13, legPx);

      // Listones verticales del frente
      const innerX = x0 + postW + 6;
      const innerW = drawW - (postW + 6) * 2;
      const innerY = bodyTop + railH;
      const innerH = bodyH - railH - 12;

      drawLayer.appendChild(svgEl('rect', {
        x: innerX,
        y: innerY,
        width: innerW,
        height: innerH,
        fill: '#111316',
      }));

      const slatStep = 10;
      for (let sx = innerX + 2; sx < innerX + innerW - 4; sx += slatStep) {
        drawLayer.appendChild(svgEl('rect', {
          x: sx,
          y: innerY + 1,
          width: 6,
          height: innerH - 2,
          fill: m.includesWood ? woodFill : metalFill,
          stroke: m.includesWood ? woodStroke : metalRim,
          'stroke-width': 0.8,
        }));
      }

      if (hasCrucetas) {
        const braceG = svgEl('g', { 'stroke-dasharray': '5 3', 'stroke-opacity': 0.9 });
        braceG.appendChild(svgEl('line', { x1: innerX, y1: innerY, x2: innerX + innerW, y2: innerY + innerH, stroke: '#FF7A68', 'stroke-width': 1.8 }));
        braceG.appendChild(svgEl('line', { x1: innerX + innerW, y1: innerY, x2: innerX, y2: innerY + innerH, stroke: '#FF7A68', 'stroke-width': 1.8 }));
        drawLayer.appendChild(braceG);
      }

      if (hasEstante) {
        drawLayer.appendChild(svgEl('line', {
          x1: innerX,
          y1: innerY + Math.round(innerH * 0.56),
          x2: innerX + innerW,
          y2: innerY + Math.round(innerH * 0.56),
          stroke: '#EDF0F2',
          'stroke-width': 1.5,
          'stroke-dasharray': '6 3',
        }));
      }

      if (hasBandeja) {
        drawLayer.appendChild(svgEl('rect', {
          x: innerX + Math.round(innerW * 0.62),
          y: innerY + 10,
          width: Math.round(innerW * 0.28),
          height: 22,
          fill: '#232830',
          stroke: '#EDF0F2',
          'stroke-width': 1.2,
          'stroke-dasharray': '3 2',
        }));
      }

      // Marco perimetral metálico
      drawLayer.appendChild(svgEl('rect', { x: x0 + 6, y: bodyTop, width: postW, height: bodyH, fill: metalFill, stroke: metalRim, 'stroke-width': 1.3 }));
      drawLayer.appendChild(svgEl('rect', { x: x0 + drawW - 6 - postW, y: bodyTop, width: postW, height: bodyH, fill: metalFill, stroke: metalRim, 'stroke-width': 1.3 }));
      drawLayer.appendChild(svgEl('rect', { x: x0 + 6, y: bodyTop, width: drawW - 12, height: railH, fill: metalFill, stroke: metalRim, 'stroke-width': 1.2 }));
      drawLayer.appendChild(svgEl('rect', { x: x0 + 6, y: groundY - footLift - 12, width: drawW - 12, height: 11, fill: metalFill, stroke: metalRim, 'stroke-width': 1.2 }));
      // Apoyo central bajo mostrador
      drawLayer.appendChild(svgEl('rect', {
        x: Math.round(x0 + drawW / 2 - 6),
        y: groundY - footLift - 12,
        width: 12,
        height: 12,
        fill: metalFill,
        stroke: metalRim,
        'stroke-width': 1,
      }));

      // Tapa superior
      const counterTopFill = m.includesMetal && !hasDoble ? '#23272E' : woodFill;
      const counterTopStroke = m.includesMetal && !hasDoble ? metalRim : woodStroke;
      drawLayer.appendChild(svgEl('rect', {
        x: x0,
        y: topY,
        width: drawW,
        height: slabH,
        rx: 2,
        fill: counterTopFill,
        stroke: counterTopStroke,
        'stroke-width': 1.5,
      }));

      if (hasPasacables) {
        drawLayer.appendChild(svgEl('ellipse', {
          cx: x0 + 52,
          cy: topY,
          rx: 10,
          ry: 3,
          fill: '#14171B',
          stroke: '#FF7A68',
          'stroke-width': 1.2,
        }));
      }

      addFeet([x0 + 6 + postW / 2, x0 + drawW / 2, x0 + drawW - 6 - postW / 2]);
      addDimH(svg, x0, x0 + drawW, groundY + 34, `Largo ${state.widthCm} cm`, -24);
      addDimV(svg, x0 + drawW + 24, topY, groundY, `Alto ${state.heightCm} cm`);

    } else if (m.service.id === 'estructuras') {
      // Elevación de pérgola / galería estructural (vigas, columnas y tirantes)
      const drawW = clamp(Math.round(state.widthCm * 0.62), 210, 355);
      const drawH = clamp(Math.round(state.heightCm * 0.72), 160, 210);
      const x0 = Math.round(256 - drawW / 2);
      const topY = groundY - drawH;
      const colW = Math.min(18, legPx + 2);
      const beamH = m.profile && m.profile.id === 'perfil_upn' ? 20 : 14;
      const rafterH = hasDoble ? 14 : 9;
      const c1 = x0 + 18;
      const c2 = x0 + drawW - 18 - colW;

      // Placas de anclaje a piso
      [c1, c2].forEach((cx) => {
        drawLayer.appendChild(svgEl('rect', {
          x: cx - 7,
          y: groundY - 7,
          width: colW + 14,
          height: 7,
          fill: metalFill,
          stroke: metalRim,
          'stroke-width': 1.2,
        }));
      });

      // Columnas principales
      [c1, c2].forEach((cx) => {
        drawLayer.appendChild(svgEl('rect', {
          x: cx,
          y: topY + rafterH + beamH,
          width: colW,
          height: groundY - 7 - (topY + rafterH + beamH),
          fill: metalFill,
          stroke: metalRim,
          'stroke-width': 1.3,
        }));
      });

      // Viga intermedia / referencia deck si se suma estante_apoyapies
      if (hasEstante) {
        drawLayer.appendChild(svgEl('rect', {
          x: c1 + colW,
          y: groundY - 38,
          width: c2 - (c1 + colW),
          height: 10,
          fill: m.includesWood ? woodFill : metalFill,
          stroke: m.includesWood ? woodStroke : metalRim,
          'stroke-width': 1.1,
        }));
      }

      // Escuadras / arriostre diagonal en esquinas
      const braceSpan = hasCrucetas ? 56 : 30;
      const braceCol = hasCrucetas ? '#FF7A68' : metalRim;
      const underBeamY = topY + rafterH + beamH;
      drawLayer.appendChild(svgEl('line', { x1: c1 + colW, y1: underBeamY + braceSpan, x2: c1 + colW + braceSpan, y2: underBeamY, stroke: braceCol, 'stroke-width': 3.2 }));
      drawLayer.appendChild(svgEl('line', { x1: c2, y1: underBeamY + braceSpan, x2: c2 - braceSpan, y2: underBeamY, stroke: braceCol, 'stroke-width': 3.2 }));

      // Viga principal horizontal (perfil UPN marcado si corresponde)
      drawLayer.appendChild(svgEl('rect', {
        x: x0 + 6,
        y: topY + rafterH,
        width: drawW - 12,
        height: beamH,
        fill: metalFill,
        stroke: metalRim,
        'stroke-width': 1.4,
      }));
      if (m.profile && m.profile.id === 'perfil_upn') {
        drawLayer.appendChild(svgEl('line', { x1: x0 + 8, y1: topY + rafterH + 4, x2: x0 + drawW - 8, y2: topY + rafterH + 4, stroke: metalRim, 'stroke-width': 0.9 }));
        drawLayer.appendChild(svgEl('line', { x1: x0 + 8, y1: topY + rafterH + beamH - 4, x2: x0 + drawW - 8, y2: topY + rafterH + beamH - 4, stroke: metalRim, 'stroke-width': 0.9 }));
      }

      // Tirantes / listones de sombra en madera
      const rafterCount = clamp(Math.round(drawW / 32), 6, 12);
      const step = (drawW - 12) / (rafterCount - 1);
      for (let i = 0; i < rafterCount; i += 1) {
        const rx = Math.round(x0 + 6 + step * i - 5);
        drawLayer.appendChild(svgEl('rect', {
          x: rx,
          y: topY,
          width: 10,
          height: rafterH,
          rx: 1,
          fill: m.includesWood ? woodFill : metalFill,
          stroke: m.includesWood ? woodStroke : metalRim,
          'stroke-width': 1.1,
        }));
      }

      addFeet([c1 + colW / 2, c2 + colW / 2]);
      addDimH(svg, x0, x0 + drawW, groundY + 34, `Luz ${state.widthCm} × ${state.depthCm} cm`, -24);
      addDimV(svg, x0 + drawW + 24, topY, groundY, `Alto ${state.heightCm} cm`);

    } else {
      // Soldadura a domicilio: detalle estructural en ángulo con cartela y cordón (NO puertas/portones)
      const thick = m.profile && m.profile.id === 'perfil_upn' ? 42 : (m.profile && m.profile.id === 'cano_50' ? 34 : 26);
      const baseX = 152;
      const baseY = 236;

      // Viga horizontal
      drawLayer.appendChild(svgEl('rect', {
        x: baseX,
        y: baseY - thick,
        width: 220,
        height: thick,
        fill: metalFill,
        stroke: metalRim,
        'stroke-width': 1.6,
      }));
      // Montante vertical
      drawLayer.appendChild(svgEl('rect', {
        x: baseX,
        y: 84,
        width: thick,
        height: baseY - 84,
        fill: metalFill,
        stroke: metalRim,
        'stroke-width': 1.6,
      }));
      // Cartela triangular de refuerzo
      const gusset = 52;
      drawLayer.appendChild(svgEl('polygon', {
        points: `${baseX + thick},${baseY - thick} ${baseX + thick + gusset},${baseY - thick} ${baseX + thick},${baseY - thick - gusset}`,
        fill: '#232830',
        stroke: '#FF7A68',
        'stroke-width': 1.5,
      }));

      // Escamas / cordón de soldadura
      for (let i = 0; i < 6; i += 1) {
        const wy = baseY - thick - 4 - i * 8;
        drawLayer.appendChild(svgEl('path', {
          d: `M ${baseX + thick - 3} ${wy} Q ${baseX + thick + 4} ${wy - 3} ${baseX + thick + 7} ${wy}`,
          fill: 'none',
          stroke: '#FF4832',
          'stroke-width': 1.8,
        }));
      }

      if (hasCrucetas) {
        drawLayer.appendChild(svgEl('line', {
          x1: baseX + thick + 2,
          y1: 112,
          x2: baseX + 186,
          y2: baseY - thick - 2,
          stroke: '#FF7A68',
          'stroke-width': 4,
        }));
      }

      if (hasRegatones) {
        drawLayer.appendChild(svgEl('rect', {
          x: baseX - 10,
          y: baseY,
          width: thick + 28,
          height: 8,
          rx: 1.5,
          fill: '#FF4832',
          stroke: '#111316',
          'stroke-width': 1,
        }));
      }

      // Símbolo técnico de soldadura por arco eléctrico (electrodo revestido)
      drawLayer.appendChild(svgEl('polyline', {
        points: `${baseX + thick + 26},${baseY - thick - 26} 348,128 430,128`,
        fill: 'none',
        stroke: '#929DA7',
        'stroke-width': 1.1,
      }));
      drawLayer.appendChild(svgEl('polygon', {
        points: '372,128 384,128 372,115',
        fill: 'none',
        stroke: '#EDF0F2',
        'stroke-width': 1.2,
      }));
      const weldLbl = svgEl('text', {
        x: 392,
        y: 122,
        fill: '#EDF0F2',
        'font-family': 'IBM Plex Mono, monospace',
        'font-size': 10,
        'font-weight': 600,
      });
      weldLbl.textContent = 'ARCO ELÉC.';
      drawLayer.appendChild(weldLbl);

      const noteLbl = svgEl('text', {
        x: 280,
        y: 294,
        'text-anchor': 'middle',
        fill: '#C8CED3',
        'font-family': 'IBM Plex Mono, monospace',
        'font-size': 10.5,
      });
      noteLbl.textContent = 'MEDIDA Y REFUERZO EN OBRA (NO PUERTAS NI PORTONES)';
      drawLayer.appendChild(noteLbl);
    }

    // Etiqueta de grosor de tapa abajo a la izquierda
    const footCaption = svgEl('text', {
      x: 28,
      y: 334,
      fill: '#ABB5BE',
      'font-family': 'IBM Plex Mono, monospace',
      'font-size': 9.2,
    });
    const captionParts = ['ESCALA ESQUEMÁTICA'];
    if (m.includesWood && m.service.thicknessMm) {
      captionParts.push(`TAPA ${m.topThicknessSpec.toUpperCase()}`);
    }
    if (m.includesMetal && m.profile) {
      captionParts.push(m.profile.shortLabel.toUpperCase());
    }
    footCaption.textContent = captionParts.join(' / ');
    svg.appendChild(footCaption);

    return svg;
  }

  function buildBlueprintLegend(m) {
    const legend = el('div', 'bld-legend');
    legend.setAttribute('aria-label', 'Referencias del plano');

    const addItem = (swatchBg, swatchBorder, labelText, isCoral) => {
      const item = el('span', 'bld-legend-item');
      const sw = el('span', `bld-legend-swatch${isCoral ? ' is-coral' : ''}`);
      sw.style.backgroundColor = swatchBg;
      sw.style.borderColor = swatchBorder;
      item.appendChild(sw);
      item.appendChild(el('span', 'bld-legend-label', labelText));
      legend.appendChild(item);
    };

    if (m.includesWood) {
      const wHex = m.woodTone ? m.woodTone.hex : '#C79B68';
      const wBorder = m.woodTone ? m.woodTone.stroke : '#8E6840';
      addItem(wHex, wBorder, m.woodTone ? `Madera: ${m.woodTone.label}` : 'Madera', false);
    }

    if (m.includesMetal) {
      const mHex = m.metal.swatchHex || '#1E2228';
      const mBorder = m.metal.id === 'negro_mate' ? '#707B88' : (m.metal.id === 'oxido_sellado' ? '#C78262' : '#8E99A6');
      addItem(mHex, mBorder, `Metal: ${m.metal.label}`, false);
    }

    addItem(
      '#FF4832',
      '#FF7A68',
      m.service.id === 'soldadura' ? 'Refuerzo y soldadura' : 'Extras y cotas',
      true
    );

    return legend;
  }

  function renderControls() {
    const pieceHost = document.getElementById('bld-pieces');
    if (pieceHost) {
      pieceHost.replaceChildren();
      cfg.services.forEach((s) => {
        const b = el('button', 'bld-chip', s.name.split(' y ')[0]);
        b.type = 'button';
        b.setAttribute('aria-pressed', state.serviceId === s.id ? 'true' : 'false');
        b.addEventListener('click', () => {
          state.serviceId = s.id;
          if (s.id === 'soldadura') {
            state.materialMode = 'solo_metal';
            state.metalFinish = 'reparacion_existente';
          } else if (state.metalFinish === 'reparacion_existente') {
            state.metalFinish = 'negro_mate';
          }
          syncDimsToService(s);
          sendInteractOnce();
          render();
        });
        pieceHost.appendChild(b);
      });
    }

    const modeHost = document.getElementById('bld-modes');
    if (modeHost) {
      modeHost.replaceChildren();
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
          sendInteractOnce();
          render();
        });
        modeHost.appendChild(b);
      });
    }

    const showWood = state.materialMode !== 'solo_metal';
    const showSteel = state.materialMode !== 'solo_madera';

    const woodWrap = document.getElementById('bld-wood-group');
    const woodHost = document.getElementById('bld-woods');
    if (woodWrap) woodWrap.hidden = !showWood;
    if (woodHost && showWood) {
      woodHost.replaceChildren();
      cfg.woods.filter((w) => w.id !== 'sin_madera' && w.id !== 'a_definir').forEach((w) => {
        const b = el('button', 'bld-chip', w.shortLabel);
        b.type = 'button';
        b.setAttribute('aria-pressed', state.woodType === w.id ? 'true' : 'false');
        b.addEventListener('click', () => {
          state.woodType = w.id;
          sendInteractOnce();
          render();
        });
        woodHost.appendChild(b);
      });
    }

    // Swatches de tono de madera
    const toneWrap = document.getElementById('bld-wood-tones-group');
    const toneHost = document.getElementById('bld-wood-tones');
    if (toneWrap) toneWrap.hidden = !showWood;
    if (toneHost && showWood && Array.isArray(cfg.woodTones)) {
      toneHost.replaceChildren();
      cfg.woodTones.forEach((tone) => {
        const b = el('button', 'bld-swatch-btn');
        b.type = 'button';
        b.setAttribute('aria-pressed', state.woodTone === tone.id ? 'true' : 'false');
        const dot = el('span', 'bld-swatch-chip');
        dot.style.backgroundColor = tone.hex;
        dot.style.borderColor = tone.stroke;
        b.appendChild(dot);
        b.appendChild(el('span', 'bld-swatch-label', tone.label));
        b.addEventListener('click', () => {
          state.woodTone = tone.id;
          sendInteractOnce();
          render();
        });
        toneHost.appendChild(b);
      });
    }

    // Perfil de acero
    const steelWrap = document.getElementById('bld-steel-group');
    const steelHost = document.getElementById('bld-steels');
    if (steelWrap) steelWrap.hidden = !showSteel;
    if (steelHost && showSteel) {
      steelHost.replaceChildren();
      cfg.steelProfiles.forEach((p) => {
        const b = el('button', 'bld-chip', p.shortLabel);
        b.type = 'button';
        b.setAttribute('aria-pressed', state.steelProfile === p.id ? 'true' : 'false');
        b.addEventListener('click', () => {
          state.steelProfile = p.id;
          sendInteractOnce();
          render();
        });
        steelHost.appendChild(b);
      });
    }

    // Swatches de terminación metálica
    const metalWrap = document.getElementById('bld-metal-group');
    const metalHost = document.getElementById('bld-metal-finishes');
    if (metalWrap) metalWrap.hidden = !showSteel;
    if (metalHost && showSteel) {
      metalHost.replaceChildren();
      const allowedMetals = state.serviceId === 'soldadura'
        ? cfg.metals.filter((mt) => ['reparacion_existente', 'negro_mate', 'grafito_satinado', 'oxido_sellado'].includes(mt.id))
        : cfg.metals.filter((mt) => ['negro_mate', 'grafito_satinado', 'oxido_sellado'].includes(mt.id));
      allowedMetals.forEach((mt) => {
        const b = el('button', 'bld-swatch-btn');
        b.type = 'button';
        b.setAttribute('aria-pressed', state.metalFinish === mt.id ? 'true' : 'false');
        const dot = el('span', 'bld-swatch-chip');
        dot.style.backgroundColor = mt.swatchHex || '#1E2228';
        dot.style.borderColor = mt.id === 'negro_mate' ? '#707B88' : 'rgba(237,240,242,0.35)';
        b.appendChild(dot);
        b.appendChild(el('span', 'bld-swatch-label', mt.label));
        b.addEventListener('click', () => {
          state.metalFinish = mt.id;
          sendInteractOnce();
          render();
        });
        metalHost.appendChild(b);
      });
    }

    // Sliders de dimensiones reales por rubro
    const slidersWrap = document.getElementById('bld-sliders-group');
    const slidersHost = document.getElementById('bld-sliders');
    const onsiteNote = document.getElementById('bld-onsite-note');
    const service = getService(state.serviceId);

    if (slidersHost) {
      if (!service.sliderBounds) {
        slidersHost.hidden = true;
        if (onsiteNote) onsiteNote.hidden = false;
      } else {
        slidersHost.hidden = false;
        if (onsiteNote) onsiteNote.hidden = true;
        if (slidersWrap) slidersWrap.hidden = false;
        slidersHost.replaceChildren();

        const defs = [
          { key: 'widthCm', label: 'Largo / ancho', bounds: service.sliderBounds.width },
          { key: 'depthCm', label: 'Profundidad', bounds: service.sliderBounds.depth },
          { key: 'heightCm', label: 'Alto', bounds: service.sliderBounds.height },
        ];

        defs.forEach((d) => {
          const [min, max, step] = d.bounds;
          state[d.key] = clamp(Number(state[d.key]) || min, min, max);

          const row = el('div', 'bld-slider-row');
          const top = el('div', 'bld-slider-head');
          const lbl = el('label', '', d.label);
          const inputId = `bld-range-${d.key}`;
          lbl.setAttribute('for', inputId);
          const valSpan = el('span', 'mono bld-slider-val', `${state[d.key]} cm`);
          top.appendChild(lbl);
          top.appendChild(valSpan);

          const input = document.createElement('input');
          input.type = 'range';
          input.id = inputId;
          input.className = 'bld-range';
          input.min = String(min);
          input.max = String(max);
          input.step = String(step);
          input.value = String(state[d.key]);

          input.addEventListener('input', () => {
            state[d.key] = Number(input.value);
            valSpan.textContent = `${state[d.key]} cm`;
            sendInteractOnce();
            renderResults();
          });

          row.appendChild(top);
          row.appendChild(input);
          slidersHost.appendChild(row);
        });
      }
    }

    // Extras en un toque
    const addonsHost = document.getElementById('bld-addons');
    if (addonsHost) {
      addonsHost.replaceChildren();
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
          sendInteractOnce();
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

  function renderPreviewToggle() {
    document.querySelectorAll('[data-preview-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.previewMode === state.previewMode ? 'true' : 'false');
    });
  }

  function renderComparator(m) {
    document.querySelectorAll('[data-compare-tab]').forEach((btn) => {
      const active = btn.dataset.compareTab === state.compareTab;
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.classList.toggle('is-active', active);
    });

    const compHost = document.getElementById('bld-compare');
    if (!compHost) return;
    compHost.replaceChildren();

    if (state.compareTab === 'modes') {
      cfg.materialModes.forEach((mode) => {
        const incWood = mode.id !== 'solo_metal';
        const incMetal = mode.id !== 'solo_madera';
        const wObj = incWood ? getWood(state.woodType === 'sin_madera' ? 'paraiso_macizo' : state.woodType) : getWood('sin_madera');
        const mObj = incMetal ? getMetal(state.metalFinish) : getMetal('a_definir');
        const pObj = incMetal ? getProfile(state.steelProfile) : null;
        const pRange = computePriceRange(m.service, mode, wObj, mObj, pObj, m.addonUsd, state.widthCm, state.depthCm);
        const estLoad = m.service.baseLoadKg === null
          ? 'En obra'
          : `${Math.round(m.service.baseLoadKg * mode.loadMultiplier + (pObj ? pObj.loadBonusKg : 0) + m.selectedAddons.reduce((acc, a) => acc + a.loadBonusKg, 0))} kg`;

        const col = el('div', `bld-comp-col${mode.id === state.materialMode ? ' is-active' : ''}`);
        const head = el('div', 'bld-comp-head');
        head.appendChild(el('strong', '', mode.label));
        head.appendChild(el('span', 'mono bld-comp-price', `${formatArs(pRange.minArs)} a ${formatArs(pRange.maxArs)}`));
        col.appendChild(head);
        col.appendChild(el('p', 'bld-comp-metric mono', `Carga orientativa: ${estLoad}`));
        col.appendChild(el('p', 'bld-comp-pro', mode.benefits[0]));
        col.appendChild(el('p', 'bld-comp-con', `Considerar: ${mode.tradeoff}`));
        col.appendChild(el('span', 'bld-comp-ideal', `Ideal: ${mode.idealFor}`));
        compHost.appendChild(col);
      });
    } else {
      const compareWoods = cfg.woods.filter((w) => ['pino_tratado', 'paraiso_macizo', 'petiribi_lapacho'].includes(w.id));
      compareWoods.forEach((wObj) => {
        const isSelected = m.includesWood && state.woodType === wObj.id;
        const col = el('div', `bld-comp-col${isSelected ? ' is-active' : ''}`);
        const head = el('div', 'bld-comp-head');
        head.appendChild(el('strong', '', wObj.shortLabel));
        head.appendChild(el('span', 'mono bld-comp-cost', wObj.costLabel || 'Base'));
        col.appendChild(head);

        const barWrap = el('div', 'bld-comp-bar-wrap');
        const barLbl = el('div', 'bld-meter-head');
        barLbl.appendChild(el('span', '', 'Dureza'));
        barLbl.appendChild(el('strong', 'mono', `${wObj.hardnessScore}%`));
        const track = el('div', 'bld-meter-track');
        const fill = el('div', 'bld-meter-fill');
        fill.style.transform = `scaleX(${Math.max(0, Math.min(1, wObj.hardnessScore / 100)).toFixed(3)})`;
        track.appendChild(fill);
        barWrap.appendChild(barLbl);
        barWrap.appendChild(track);
        col.appendChild(barWrap);

        const meta = el('p', 'bld-comp-metric mono', `Peso: ${wObj.weightLabel} / Humedad: ${wObj.moistureScore}% / Golpes: ${wObj.shockLabel || 'Media'}`);
        col.appendChild(meta);
        col.appendChild(el('p', 'bld-comp-pro', wObj.benefits[0]));
        col.appendChild(el('span', 'bld-comp-ideal', `Ideal en Salta: ${wObj.idealSalta || wObj.careTip}`));

        if (m.includesWood) {
          const pick = el('button', 'bld-comp-pick', isSelected ? 'Seleccionada' : `Elegir ${wObj.shortLabel}`);
          pick.type = 'button';
          pick.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
          pick.addEventListener('click', () => {
            state.woodType = wObj.id;
            sendInteractOnce();
            render();
          });
          col.appendChild(pick);
        }
        compHost.appendChild(col);
      });
    }
  }

  function renderResults() {
    const m = computeMetrics();
    const stage = document.getElementById('bld-preview-stage');
    const title = document.getElementById('bld-preview-title');
    const combo = document.getElementById('bld-preview-combo');
    const price = document.getElementById('bld-price-range');
    const loadVal = document.getElementById('bld-load-value');
    const specsHost = document.getElementById('bld-specs');
    const metersHost = document.getElementById('bld-meters');
    const benHost = document.getElementById('bld-benefits');

    renderPreviewToggle();

    if (stage) {
      stage.replaceChildren();
      if (state.previewMode === 'photo') {
        if (typeof window.forjaCreateAvifPicture === 'function') {
          stage.appendChild(window.forjaCreateAvifPicture(m.service.image, m.service.alt, 'bld-preview-photo', 960, 720, false));
        } else {
          const img = document.createElement('img');
          img.className = 'bld-preview-photo';
          img.src = m.service.image;
          img.alt = m.service.alt;
          img.width = 960;
          img.height = 720;
          stage.appendChild(img);
        }
      } else {
        stage.appendChild(buildBlueprintSvg(m));
        stage.appendChild(buildBlueprintLegend(m));
      }
    }

    if (title) title.textContent = m.service.name;
    if (combo) {
      const parts = [m.mode.label];
      if (m.includesWood) parts.push(m.woodTone ? `${m.wood.shortLabel} (${m.woodTone.label})` : m.wood.shortLabel);
      if (m.includesMetal && m.profile) parts.push(`${m.profile.shortLabel} (${m.metal.label})`);
      if (m.selectedAddons.length > 0) parts.push(`${m.selectedAddons.length} extra(s)`);
      combo.textContent = parts.join(' + ');
    }
    if (price) price.textContent = `${formatArs(m.minArs)} a ${formatArs(m.maxArs)}`;
    if (loadVal) {
      loadVal.textContent = m.loadKg === null
        ? 'Cálculo estructural en domicilio'
        : `Hasta ${m.loadKg} kg distribuidos`;
    }

    if (specsHost) {
      specsHost.replaceChildren();
      const rows = [
        { k: 'Espesor de acero', v: m.steelSpec },
        { k: 'Espesor de tapa', v: m.topThicknessSpec },
        { k: 'Peso aproximado', v: m.approxWeightKg === null ? 'Según obra' : `~${m.approxWeightKg} kg` },
        { k: 'Modalidad y plazo', v: `${m.service.modality} / ${m.service.leadTime}` },
      ];
      rows.forEach((r) => {
        const cell = el('div', 'bld-spec-cell');
        cell.appendChild(el('dt', '', r.k));
        cell.appendChild(el('dd', 'mono', r.v));
        specsHost.appendChild(cell);
      });
    }

    if (metersHost) {
      metersHost.replaceChildren();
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
        fill.style.transform = `scaleX(${Math.max(0, Math.min(1, row.score / 100)).toFixed(3)})`;
        track.appendChild(fill);
        item.appendChild(head);
        item.appendChild(track);
        metersHost.appendChild(item);
      });
    }

    if (benHost) {
      benHost.replaceChildren();
      m.dynamicBenefits.forEach((b) => {
        benHost.appendChild(el('li', '', b));
      });
    }

    renderComparator(m);

    const sendBtn = document.getElementById('bld-send-to-quote');
    if (sendBtn) {
      sendBtn.onclick = () => {
        if (typeof window.forjaApplyBuilderConfig === 'function') {
          window.forjaApplyBuilderConfig({
            serviceId: state.serviceId,
            materialMode: state.materialMode,
            woodType: m.includesWood ? state.woodType : 'sin_madera',
            woodTone: m.includesWood ? state.woodTone : null,
            metalFinish: m.includesMetal ? state.metalFinish : 'a_definir',
            steelProfile: m.includesMetal ? state.steelProfile : null,
            addons: [...state.addons],
            widthCm: state.widthCm,
            depthCm: state.depthCm,
            heightCm: m.service.id === 'soldadura' ? null : state.heightCm,
          });
        }
        document.getElementById('cotizador')?.scrollIntoView({ behavior: 'smooth' });
      };
    }
  }

  function bindStaticControls() {
    document.querySelectorAll('[data-preview-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.previewMode = btn.dataset.previewMode === 'photo' ? 'photo' : 'blueprint';
        renderPreviewToggle();
        renderResults();
      });
    });

    document.querySelectorAll('[data-compare-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.compareTab = btn.dataset.compareTab === 'woods' ? 'woods' : 'modes';
        renderResults();
      });
    });
  }

  function render() {
    renderControls();
    renderResults();
  }

  // Carga un ejemplo concreto desde #proyectos directo en el estudio del armador
  window.forjaLoadPresetInBuilder = (example) => {
    if (!example || typeof example !== 'object') return;
    const service = getService(example.serviceId);
    state.serviceId = service.id;
    state.materialMode = example.materialMode || 'madera_metal';
    state.woodType = state.materialMode === 'solo_metal' ? 'sin_madera' : (example.woodType || 'paraiso_macizo');
    if (example.woodTone && (cfg.woodTones || []).some((t) => t.id === example.woodTone)) {
      state.woodTone = example.woodTone;
    }
    if (example.metalFinish && (cfg.metals || []).some((mt) => mt.id === example.metalFinish)) {
      state.metalFinish = example.metalFinish;
    }
    if (example.steelProfile && cfg.steelProfiles.some((p) => p.id === example.steelProfile)) {
      state.steelProfile = example.steelProfile;
    }
    state.addons = Array.isArray(example.addons)
      ? example.addons.filter((id) => cfg.addons.some((a) => a.id === id))
      : [];

    if (example.dims) {
      if (service.sliderBounds) {
        const [wMin, wMax] = service.sliderBounds.width;
        const [dMin, dMax] = service.sliderBounds.depth;
        const [hMin, hMax] = service.sliderBounds.height;
        state.widthCm = clamp(Number(example.dims.width) || service.defaultDims.width, wMin, wMax);
        state.depthCm = clamp(Number(example.dims.depth) || service.defaultDims.depth, dMin, dMax);
        state.heightCm = clamp(Number(example.dims.height) || service.defaultDims.height, hMin, hMax);
      } else {
        state.widthCm = service.defaultDims.width;
        state.depthCm = service.defaultDims.depth;
        state.heightCm = service.defaultDims.height;
      }
    } else {
      syncDimsToService(service);
    }

    state.previewMode = 'blueprint';
    render();
  };

  window.forjaRefreshBuilder = render;

  function init() {
    bindStaticControls();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
