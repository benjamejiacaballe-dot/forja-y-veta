/**
 * Mapa personalizado gratuito para Salta Capital usando MapLibre GL JS v5.24.2 (autoalojado)
 * + OpenFreeMap sin clave de API, carga diferida con IntersectionObserver y popup DOM seguro.
 */
(function initSaltaMap() {
  'use strict';

  const container = document.getElementById('salta-map');
  if (!container) return;

  const cfg = window.FORJA_CONFIG || {};
  const center = Array.isArray(cfg.mapCenter) ? cfg.mapCenter : [-65.4200, -24.7980];
  const zoom = typeof cfg.mapZoom === 'number' ? cfg.mapZoom : 10.8;
  const bounds = Array.isArray(cfg.mapBounds) && cfg.mapBounds.length === 2
    ? cfg.mapBounds
    : [[-65.520, -24.910], [-65.320, -24.690]];
  const zones = Array.isArray(cfg.coverageZones) ? cfg.coverageZones : [];
  const MAPLIBRE_CSS_URL = '/vendor/maplibre/maplibre-gl.css';
  const MAPLIBRE_JS_URL = '/vendor/maplibre/maplibre-gl.js';

  let started = false;

  function renderFallback() {
    container.replaceChildren();
    const box = document.createElement('div');
    box.className = 'map-fallback';

    const title = document.createElement('strong');
    title.textContent = 'Salta Capital y alrededores';
    title.style.color = '#EDF0F2';
    title.style.fontSize = '1.15rem';

    const sub = document.createElement('p');
    sub.textContent = 'El mapa interactivo requiere conexión a los mosaicos de OpenStreetMap. Mientras tanto, estas son nuestras zonas de cobertura habituales:';
    sub.style.maxWidth = '48ch';

    const list = document.createElement('p');
    list.className = 'map-fallback-zones';
    list.textContent = zones.join(' / ');

    box.appendChild(title);
    box.appendChild(sub);
    box.appendChild(list);
    container.appendChild(box);
  }

  function loadStylesheet(href) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) {
        resolve();
        return;
      }
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.addEventListener('load', () => resolve(), { once: true });
      link.addEventListener('error', () => reject(new Error('maplibre_css_error')), { once: true });
      document.head.appendChild(link);
    });
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (window.maplibregl) {
        resolve();
        return;
      }
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('maplibre_js_error')), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener('error', () => reject(new Error('maplibre_js_error')), { once: true });
      document.head.appendChild(script);
    });
  }

  function applyBrandPalette(map) {
    try {
      const style = map.getStyle();
      if (!style || !Array.isArray(style.layers)) return;

      for (const layer of style.layers) {
        const id = (layer.id || '').toLowerCase();
        const type = layer.type;

        if (type === 'background') {
          map.setPaintProperty(layer.id, 'background-color', '#14171B');
        } else if (type === 'fill') {
          if (id.includes('water')) {
            map.setPaintProperty(layer.id, 'fill-color', '#1D2630');
          } else if (id.includes('park') || id.includes('wood') || id.includes('grass') || id.includes('landcover') || id.includes('green')) {
            map.setPaintProperty(layer.id, 'fill-color', '#1B221E');
          } else if (id.includes('building')) {
            map.setPaintProperty(layer.id, 'fill-color', '#1E2228');
          } else if (id.includes('landuse') || id.includes('residential')) {
            map.setPaintProperty(layer.id, 'fill-color', '#171A1F');
          }
        } else if (type === 'line') {
          if (id.includes('waterway') || id.includes('river')) {
            map.setPaintProperty(layer.id, 'line-color', '#273442');
          } else if (id.includes('motorway') || id.includes('trunk') || id.includes('primary')) {
            map.setPaintProperty(layer.id, 'line-color', '#49525E');
          } else if (id.includes('secondary') || id.includes('tertiary')) {
            map.setPaintProperty(layer.id, 'line-color', '#343B45');
          } else if (id.includes('road') || id.includes('street') || id.includes('highway')) {
            map.setPaintProperty(layer.id, 'line-color', '#282E36');
          } else if (id.includes('boundary')) {
            map.setPaintProperty(layer.id, 'line-color', '#FF4832');
            map.setPaintProperty(layer.id, 'line-opacity', 0.35);
          }
        } else if (type === 'symbol') {
          try {
            map.setPaintProperty(layer.id, 'text-color', '#C8CED3');
            map.setPaintProperty(layer.id, 'text-halo-color', '#111316');
            map.setPaintProperty(layer.id, 'text-halo-width', 1.2);
          } catch (_err) {
            // Algunas capas symbol no definen texto
          }
        }
      }
    } catch (_err) {
      // Continuar aunque alguna propiedad de estilo varíe
    }
  }

  function addCoverageOverlay(map) {
    try {
      const [lng, lat] = center;
      const radiusLat = 0.108;
      const radiusLng = 0.095;
      const points = [];
      for (let i = 0; i <= 64; i += 1) {
        const angle = (i / 64) * Math.PI * 2;
        points.push([
          lng + Math.cos(angle) * radiusLng,
          lat + Math.sin(angle) * radiusLat,
        ]);
      }

      map.addSource('salta-coverage', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [points],
          },
        },
      });

      map.addLayer({
        id: 'salta-coverage-fill',
        type: 'fill',
        source: 'salta-coverage',
        paint: {
          'fill-color': '#FF4832',
          'fill-opacity': 0.08,
        },
      });

      map.addLayer({
        id: 'salta-coverage-line',
        type: 'line',
        source: 'salta-coverage',
        paint: {
          'line-color': '#FF4832',
          'line-width': 1.5,
          'line-dasharray': [3, 3],
          'line-opacity': 0.62,
        },
      });

      const hubs = [
        { name: 'Zona Sur — Limache / Santa Ana', coords: [-65.4320, -24.8490] },
        { name: 'Zona Sur — El Tribuno / Intersindical / San Remo', coords: [-65.4480, -24.8350] },
        { name: 'Zona Norte — Castañares / Ciudad del Milagro / Huaico', coords: [-65.4080, -24.7320] },
        { name: 'Centro', coords: [-65.4117, -24.7859] },
        { name: 'Tres Cerritos', coords: [-65.3940, -24.7730] },
        { name: 'Grand Bourg', coords: [-65.4440, -24.7720] },
        { name: 'San Lorenzo', coords: [-65.4920, -24.7320] },
        { name: 'Vaqueros', coords: [-65.4130, -24.6960] },
        { name: 'Cerrillos', coords: [-65.4850, -24.8960] },
      ];

      map.addSource('salta-zone-points', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: hubs.map((h) => ({
            type: 'Feature',
            properties: { name: h.name },
            geometry: { type: 'Point', coordinates: h.coords },
          })),
        },
      });

      map.addLayer({
        id: 'salta-zone-dots',
        type: 'circle',
        source: 'salta-zone-points',
        paint: {
          'circle-radius': 4.5,
          'circle-color': '#FF4832',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#111316',
        },
      });
    } catch (_err) {
      // Capa opcional
    }
  }

  function buildPopupNode() {
    const wrap = document.createElement('div');
    wrap.style.color = '#111316';
    wrap.style.fontFamily = 'Archivo, sans-serif';
    wrap.style.fontSize = '13px';
    wrap.style.lineHeight = '1.45';
    wrap.style.padding = '2px 4px';

    const title = document.createElement('strong');
    title.textContent = 'Forja y Veta';
    wrap.appendChild(title);
    wrap.appendChild(document.createElement('br'));

    const city = document.createElement('span');
    city.textContent = 'Toda Salta Capital (Zona Sur, Centro, Zona Norte y alrededores)';
    wrap.appendChild(city);
    wrap.appendChild(document.createElement('br'));

    const hours = document.createElement('span');
    hours.textContent = 'Lun a Sáb, 09:00 a 19:00 · Taller por encargo (sin atención al público)';
    wrap.appendChild(hours);

    return wrap;
  }

  function initMapInstance() {
    if (!window.maplibregl) {
      renderFallback();
      return;
    }

    let map;
    try {
      map = new window.maplibregl.Map({
        container: 'salta-map',
        style: 'https://tiles.openfreemap.org/styles/liberty',
        center,
        zoom,
        attributionControl: true,
        cooperativeGestures: true,
      });
    } catch (_err) {
      renderFallback();
      return;
    }

    map.addControl(new window.maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('error', () => {
      if (!map.loaded()) {
        renderFallback();
      }
    });

    map.on('style.load', () => {
      applyBrandPalette(map);
      addCoverageOverlay(map);
      try {
        map.fitBounds(bounds, {
          padding: {
            top: 28,
            right: 28,
            bottom: 28,
            left: window.innerWidth > 768 ? 330 : 24,
          },
          duration: 0,
          maxZoom: 11.4,
        });
      } catch (_err) {
        // Fallback al center/zoom inicial
      }
    });

    // Marcador circular propio con el monograma de la marca
    const markerBtn = document.createElement('button');
    markerBtn.type = 'button';
    markerBtn.className = 'map-marker-btn';
    markerBtn.setAttribute('aria-label', 'Cobertura Forja y Veta en toda Salta Capital');

    const img = document.createElement('img');
    img.src = '/assets/map-marker.jpg';
    img.alt = 'Forja y Veta Salta Capital';
    img.width = 44;
    img.height = 44;
    markerBtn.appendChild(img);

    const popup = new window.maplibregl.Popup({ offset: 34, closeButton: false })
      .setDOMContent(buildPopupNode());

    new window.maplibregl.Marker({ element: markerBtn, anchor: 'center' })
      .setLngLat(center)
      .setPopup(popup)
      .addTo(map);
  }

  async function bootMapLazy() {
    if (started) return;
    started = true;
    try {
      await loadStylesheet(MAPLIBRE_CSS_URL);
      await loadScript(MAPLIBRE_JS_URL);
      initMapInstance();
    } catch (_err) {
      renderFallback();
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        bootMapLazy();
      }
    }, { rootMargin: '320px' });
    observer.observe(container);
  } else if (document.readyState === 'complete') {
    bootMapLazy();
  } else {
    window.addEventListener('load', bootMapLazy, { once: true });
  }
})();
