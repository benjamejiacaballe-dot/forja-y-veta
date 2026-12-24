/**
 * Mapa personalizado gratuito para Salta Capital usando MapLibre GL JS + OpenFreeMap
 * sin clave de API y pintado con la paleta industrial de Forja y Veta.
 */
(function initSaltaMap() {
  const container = document.getElementById('salta-map');
  if (!container) return;

  const cfg = window.FORJA_CONFIG || {};
  const center = Array.isArray(cfg.mapCenter) ? cfg.mapCenter : [-65.4117, -24.7859];
  const zoom = typeof cfg.mapZoom === 'number' ? cfg.mapZoom : 12.2;
  const zones = Array.isArray(cfg.coverageZones) ? cfg.coverageZones : [];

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
            map.setPaintProperty(layer.id, 'text-color', '#B8C1C9');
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
      const radiusLat = 0.048;
      const radiusLng = 0.056;
      const points = [];
      for (let i = 0; i <= 48; i += 1) {
        const angle = (i / 48) * Math.PI * 2;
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
          'line-opacity': 0.55,
        },
      });
    } catch (_err) {
      // Capa opcional
    }
  }

  function start() {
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

    const fallbackTimer = setTimeout(() => {
      if (!map.loaded()) {
        // Mantener el mapa si ya está cargando, pero avisar solo si falló totalmente
      }
    }, 6000);

    map.on('error', () => {
      clearTimeout(fallbackTimer);
      if (!map.loaded()) {
        renderFallback();
      }
    });

    map.on('style.load', () => {
      clearTimeout(fallbackTimer);
      applyBrandPalette(map);
      addCoverageOverlay(map);
    });

    // Marcador circular propio con el monograma de la marca
    const markerBtn = document.createElement('button');
    markerBtn.type = 'button';
    markerBtn.className = 'map-marker-btn';
    markerBtn.setAttribute('aria-label', 'Zona central de cobertura Forja y Veta en Salta Capital');

    const img = document.createElement('img');
    img.src = '/assets/map-marker.jpg';
    img.alt = 'Forja y Veta Salta Capital';
    markerBtn.appendChild(img);

    const popup = new window.maplibregl.Popup({ offset: 34, closeButton: false }).setHTML(
      '<div style="color:#111316;font-family:Archivo,sans-serif;font-size:13px;line-height:1.4;padding:2px 4px;">' +
      '<strong>Forja y Veta</strong><br>' +
      'Salta Capital y alrededores<br>' +
      'Lun a Sáb, 09:00 a 19:00' +
      '</div>'
    );

    new window.maplibregl.Marker({ element: markerBtn, anchor: 'center' })
      .setLngLat(center)
      .setPopup(popup)
      .addTo(map);
  }

  if (document.readyState === 'complete') {
    start();
  } else {
    window.addEventListener('load', start, { once: true });
  }
})();
