
/* ============================================================
   MARKETQUILMES | APP.JS
   Aplicación principal - Mapa, productos, filtros y detalles
   Compatible con index.html + style.css + data.js
   ============================================================ */

(() => {
  'use strict';

  // ==========================================================
  // 1. CONFIGURACIÓN GENERAL
  // ==========================================================

  const QUILMES_CENTER = [-34.7242, -58.2608];
  const MOBILE_BREAKPOINT = 960;
  const DEFAULT_RADIUS = 5;

  let userLocation = [...QUILMES_CENTER];
  let selectedRadius = DEFAULT_RADIUS;
  let activeCategory = 'todos';
  let searchTerm = '';
  let selectedProduct = null;

  let map;
  let markersLayer;
  let userCircle;
  let userMarker;
  let tileLayer;

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const elements = {
    map: $('#map'),
    productCount: $('#productCount'),
    carousel: $('#nearbyCarousel'),
    detailContent: $('#detailContent'),

    searchInput: $('#searchInput'),
    mobileSearchInput: $('#mobileSearchInput'),

    radiusText: $('#mobileRadiusText'),

    mobileFullDetail: $('#mobileFullDetail'),
    mobileFullDetailBody: $('#mobileFullDetailBody'),

    mobileFilterModal: $('#mobileFilterModal'),

    btnZoomIn: $('#btnZoomIn'),
    btnZoomOut: $('#btnZoomOut'),
    btnLocateMe: $('#btnLocateMe'),

    btnCloseFullDetail: $('#btnCloseFullDetail'),

    openMobileFilters: $('#openMobileFilters'),
    btnRadiusPill: $('#btnRadiusPill'),
    closeMobileFilters: $('#closeMobileFilters'),
    applyMobileFilters: $('#applyMobileFilters'),

    btnResetFilters: $('#btnResetFilters')
  };

  // ==========================================================
  // 2. FUNCIONES GENERALES
  // ==========================================================

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    })[char]);
  }

  function formatPrice(value) {
    return '$' + Number(value || 0).toLocaleString('es-AR');
  }

  function isMobile() {
    return window.innerWidth <= MOBILE_BREAKPOINT;
  }

  function getProductDescription(prod) {
    return prod.descripcion ||
      `${prod.titulo} en excelente estado. Se entrega en ${prod.puntoEntrega}. Consultá sin compromiso.`;
  }

  function getProductStatus(prod) {
    return prod.estado || 'Disponible';
  }

  function getProductCondition(prod) {
    return prod.condicion || 'Sin especificar';
  }

  function getProductStock(prod) {
    return Number.isFinite(Number(prod.stock))
      ? Number(prod.stock)
      : null;
  }

  function getImageFallback() {
    return 'https://placehold.co/700x500/17232f/ffffff?text=MarketQuilmes';
  }

  function normalizeImageErrors(container) {
    container.querySelectorAll('img').forEach(img => {
      img.addEventListener('error', () => {
        img.src = getImageFallback();
      }, { once: true });
    });
  }

  function setImage(img, url) {
    if (!img) return;

    img.src = url || getImageFallback();

    img.addEventListener('error', () => {
      img.src = getImageFallback();
    }, { once: true });
  }

  function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const rad = value => value * Math.PI / 180;

    const dLat = rad(lat2 - lat1);
    const dLon = rad(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(lat1)) *
      Math.cos(rad(lat2)) *
      Math.sin(dLon / 2) ** 2;

    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function calculateDistance(prod) {
    return haversineDistance(
      userLocation[0],
      userLocation[1],
      Number(prod.lat),
      Number(prod.lng)
    );
  }

  function formatDistance(distance) {
    if (distance < 1) {
      return `${Math.round(distance * 1000)} m`;
    }

    return `${distance.toFixed(1).replace('.', ',')} km`;
  }

  function getDistanceLabel(prod) {
    return formatDistance(calculateDistance(prod));
  }

  function updateRadiusText() {
    if (elements.radiusText) {
      elements.radiusText.textContent = `${selectedRadius} km`;
    }
  }

  
// ==========================================================
  // 3. INICIALIZAR MAPA - OPENSTREETMAP SIN API KEY
  // ==========================================================

  const TILE_PROVIDERS = {
    osmMain: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    osmFallback: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png'
  };

  let resizeTimeout;
  let osmFallbackUsed = false;

  function getTileUrl() {
    return osmFallbackUsed ? TILE_PROVIDERS.osmFallback : TILE_PROVIDERS.osmMain;
  }

  function attachOsmLayer(url, subdomains) {
    if (!map) return;

    if (tileLayer) {
      map.removeLayer(tileLayer);
      tileLayer = null;
    }

    let tileErrors = 0;

    tileLayer = L.tileLayer(url, {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      minZoom: 3,
      subdomains,
      crossOrigin: true
    });

    tileLayer.on('tileerror', () => {
      tileErrors += 1;
      if (!osmFallbackUsed && tileErrors >= 4) {
        osmFallbackUsed = true;
        attachOsmLayer(TILE_PROVIDERS.osmFallback, 'abc');
      }
    });

    tileLayer.addTo(map);
  }

  function initializeMap() {
    if (!elements.map) {
      throw new Error('No se encontró el contenedor #map en index.html.');
    }

    if (typeof L === 'undefined') {
      throw new Error('Leaflet no está cargado. Revisá index.html.');
    }

    if (map) {
      map.remove();
      map = null;
    }

    map = L.map('map', {
      center: QUILMES_CENTER,
      zoom: 14,
      minZoom: 3,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: true,
      preferCanvas: true
    });

    osmFallbackUsed = false;
    attachOsmLayer(TILE_PROVIDERS.osmMain, 'abc');

    markersLayer = L.layerGroup().addTo(map);

    userCircle = L.circle(userLocation, {
      color: '#2979FF',
      fillColor: '#2979FF',
      fillOpacity: 0.10,
      weight: 2,
      radius: selectedRadius * 1000
    }).addTo(map);

    userMarker = L.circleMarker(userLocation, {
      radius: 8,
      fillColor: '#2979FF',
      color: '#FFFFFF',
      weight: 3,
      fillOpacity: 1
    }).addTo(map);

    userMarker.bindTooltip('Tu ubicación', {
      direction: 'top',
      offset: [0, -10]
    });

    setTimeout(() => {
      if (map) {
        map.invalidateSize(true);
      }
    }, 500);
  }

  window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);

    resizeTimeout = setTimeout(() => {
      if (!map) return;

      const targetUrl = getTileUrl();
      if (tileLayer && tileLayer._url !== targetUrl) {
        attachOsmLayer(targetUrl, 'abc');
      }

      map.invalidateSize(true);

      if (typeof refreshSelectedProductDetail === 'function') {
        refreshSelectedProductDetail();
      }
    }, 250);
  });

  // ==========================================================
  // 4. UBICACIÓN DEL USUARIO
  // ==========================================================

  function updateUserLocation(lat, lng, zoom = 14) {
    lat = Number(lat);
    lng = Number(lng);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    userLocation = [lat, lng];

    if (userCircle) {
      userCircle.setLatLng(userLocation);
      userCircle.setRadius(selectedRadius * 1000);
    }

    if (userMarker) {
      userMarker.setLatLng(userLocation);
    }

    if (map) {
      map.flyTo(userLocation, zoom, {
        animate: true,
        duration: 0.8
      });
    }

    renderProducts();
  }

  function locateUser() {
    if (!navigator.geolocation) {
      alert('Tu navegador no permite obtener la ubicación.');
      return;
    }

    if (elements.btnLocateMe) {
      elements.btnLocateMe.classList.add('loading');
      elements.btnLocateMe.disabled = true;
    }

    const finishLoading = () => {
      if (elements.btnLocateMe) {
        elements.btnLocateMe.classList.remove('loading');
        elements.btnLocateMe.disabled = false;
      }
    };

    navigator.geolocation.getCurrentPosition(
      position => {
        updateUserLocation(
          position.coords.latitude,
          position.coords.longitude,
          15
        );
        finishLoading();
      },
      error => {
        finishLoading();

        const messages = {
          1: 'Necesitás permitir el acceso a tu ubicación.',
          2: 'No pudimos determinar tu ubicación.',
          3: 'Se agotó el tiempo para obtener tu ubicación.'
        };

        alert(messages[error.code] || 'No se pudo obtener tu ubicación.');
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000
      }
    );
  }

  // ==========================================================
  // 5. DETALLES DE PRODUCTOS
  // ==========================================================

  function openMobileFullDetail(prod) {
    if (!elements.mobileFullDetail || !elements.mobileFullDetailBody) {
      return;
    }

    selectedProduct = prod;

    const stock = getProductStock(prod);
    const distance = getDistanceLabel(prod);

    elements.mobileFullDetailBody.innerHTML = `
      <div class="mfd-hero">
        <img src="${escapeHTML(prod.imagen)}" alt="${escapeHTML(prod.titulo)}">

        <span class="status-badge">
          <i class="ri-checkbox-circle-fill"></i>
          ${escapeHTML(getProductStatus(prod))}
        </span>

        <span class="mfd-counter">1 / 1</span>
      </div>

      <div class="mfd-content">

        <h2 class="detail-title" style="margin-top:0">
          ${escapeHTML(prod.titulo)}
        </h2>

        <div class="detail-price" style="margin:0">
          ${formatPrice(prod.precio)}
        </div>

        <div class="detail-meta">
          <span>
            <i class="ri-star-fill text-yellow"></i>
            ${escapeHTML(prod.rating)} (${escapeHTML(prod.ventas)} ventas)
          </span>

          <span>
            <i class="ri-map-pin-line"></i>
            ${escapeHTML(distance)}
          </span>
        </div>

        <div class="detail-meta">
          <span>
            <i class="ri-checkbox-circle-line"></i>
            ${escapeHTML(getProductCondition(prod))}
          </span>

          <span>
            <i class="ri-box-3-line"></i>
            ${stock === null ? 'Consultar stock' : `${stock} disponibles`}
          </span>
        </div>

        <div style="
          display:flex;
          justify-content:space-between;
          gap:12px;
          font-size:13px;
          color:#9AA9B4;
          padding:12px 0;
          border-bottom:1px solid rgba(148,163,184,.15);
        ">
          <span>
            <i class="ri-map-pin-line"></i>
            ${escapeHTML(prod.puntoEntrega)}
          </span>

          <span>
            ${prod.entregaZona ? 'Entrega en zona' : 'Punto de encuentro'}
          </span>
        </div>

        <div class="seller-box" style="margin:12px 0">
          <img src="${escapeHTML(prod.avatar)}" alt="${escapeHTML(prod.vendedor)}">

          <div>
            <div class="seller-name">
              ${escapeHTML(prod.vendedor)}
            </div>

            <div class="seller-stats">
              <i class="ri-star-fill text-yellow"></i>
              ${escapeHTML(prod.rating)} · ${escapeHTML(prod.ventas)} ventas
            </div>
          </div>

          <i class="ri-arrow-right-s-line"
             style="margin-left:auto;font-size:20px;color:#9AA9B4">
          </i>
        </div>

        <h3 style="font-size:15px;margin:18px 0 8px">
          Descripción del producto
        </h3>

        <p class="mfd-desc">
          ${escapeHTML(getProductDescription(prod))}
        </p>

        <div class="safe-buy-box" style="margin-top:14px">
          <h4>
            <i class="ri-shield-check-fill"></i>
            Compra segura
          </h4>

          <p style="color:#9AA9B4;line-height:1.5">
            Coordiná la entrega en un punto seguro. Antes de pagar,
            verificá el producto y las condiciones de la operación.
          </p>
        </div>

      </div>

      <div class="mfd-sticky-cta">
        <button class="btn-green-full" id="btnFullReserve">
          <i class="ri-shopping-cart-2-line"></i>
          Consultar producto · ${formatPrice(prod.precio)}
        </button>
      </div>
    `;

    normalizeImageErrors(elements.mobileFullDetailBody);
    mountProductComments(elements.mobileFullDetailBody, prod);

    $('#btnFullReserve')?.addEventListener('click', () => {
      alert('Próximamente: sistema de reservas y pagos de MarketQuilmes.');
    });

    elements.mobileFullDetail.classList.add('open');
    document.body.classList.add('modal-open');
  }

  function closeMobileFullDetail() {
    elements.mobileFullDetail?.classList.remove('open');

    if (!elements.mobileFilterModal?.classList.contains('open')) {
      document.body.classList.remove('modal-open');
    }
  }

  function showProductDetail(prod) {
    if (!elements.detailContent || !prod) return;

    selectedProduct = prod;

    const distance = getDistanceLabel(prod);
    const stock = getProductStock(prod);

    if (isMobile()) {
      elements.detailContent.innerHTML = `
        <div class="mob-sheet-card">

          <div class="mob-sheet-top" id="openFullDetailTrigger">

            <img class="mob-sheet-img"
                 src="${escapeHTML(prod.imagen)}"
                 alt="${escapeHTML(prod.titulo)}">

            <div class="mob-sheet-info">

              <div class="mob-sheet-title-row">
                <h3>${escapeHTML(prod.titulo)}</h3>

                <span class="status-badge">
                  <i class="ri-checkbox-circle-fill"></i>
                  ${escapeHTML(getProductStatus(prod))}
                </span>
              </div>

              <div class="mob-sheet-price">
                ${formatPrice(prod.precio)}
              </div>

              <div class="mob-sheet-loc">
                <i class="ri-map-pin-line"></i>
                ${escapeHTML(prod.puntoEntrega)} · ${escapeHTML(distance)}
              </div>

              <div class="mob-sheet-seller">

                <img src="${escapeHTML(prod.avatar)}"
                     alt="${escapeHTML(prod.vendedor)}">

                <strong>${escapeHTML(prod.vendedor)}</strong>

                <span style="color:#9AA9B4">
                  <i class="ri-star-fill text-yellow"></i>
                  ${escapeHTML(prod.rating)}
                </span>

              </div>

            </div>
          </div>

          <div class="mob-sheet-btns">

            <button class="btn-outline" id="btnMobMessage">
              <i class="ri-message-3-line"></i>
              Consultar
            </button>

            <button class="btn-green-solid" id="btnMobReserve">
              <i class="ri-shopping-cart-2-line"></i>
              Ver producto
            </button>

          </div>

        </div>
      `;

      normalizeImageErrors(elements.detailContent);

      $('#openFullDetailTrigger')?.addEventListener('click', () => {
        openMobileFullDetail(prod);
      });

      $('#btnMobReserve')?.addEventListener('click', () => {
        openMobileFullDetail(prod);
      });

      $('#btnMobMessage')?.addEventListener('click', () => {
        alert('Próximamente: mensajería de MarketQuilmes.');
      });

    } else {

      elements.detailContent.innerHTML = `
        <div class="detail-img-wrap">

          <img src="${escapeHTML(prod.imagen)}"
               alt="${escapeHTML(prod.titulo)}">

          <span class="status-badge">
            <i class="ri-checkbox-circle-fill"></i>
            ${escapeHTML(getProductStatus(prod))}
          </span>

        </div>

        <h2 class="detail-title">
          ${escapeHTML(prod.titulo)}
        </h2>

        <div class="detail-price">
          ${formatPrice(prod.precio)}
        </div>

        <div class="detail-meta">

          <span>
            <i class="ri-map-pin-line"></i>
            ${escapeHTML(prod.puntoEntrega)}
          </span>

          <span>
            <i class="ri-route-line"></i>
            A ${escapeHTML(distance)}
          </span>

          <span>
            <i class="ri-truck-line"></i>
            ${prod.entregaZona ? 'Entrega en la zona' : 'Retiro en punto de encuentro'}
          </span>

          <span>
            <i class="ri-checkbox-circle-line"></i>
            ${escapeHTML(getProductCondition(prod))}
          </span>

          <span>
            <i class="ri-box-3-line"></i>
            ${stock === null ? 'Consultar stock' : `${stock} disponibles`}
          </span>

        </div>

        <div class="seller-box">

          <img src="${escapeHTML(prod.avatar)}"
               alt="${escapeHTML(prod.vendedor)}">

          <div>
            <div class="seller-name">
              ${escapeHTML(prod.vendedor)}
            </div>

            <div class="seller-stats">
              <i class="ri-star-fill text-yellow"></i>
              ${escapeHTML(prod.rating)}
              · ${escapeHTML(prod.ventas)} ventas
            </div>
          </div>

        </div>

        <div style="margin:18px 0">
          <h3 style="font-size:15px;margin-bottom:8px">
            Descripción
          </h3>

          <p style="
            font-size:13px;
            line-height:1.6;
            color:#9AA9B4;
          ">
            ${escapeHTML(getProductDescription(prod))}
          </p>
        </div>

        <div class="btn-group">

          <button class="btn-green-solid" id="btnDesktopReserve">
            <i class="ri-shopping-cart-2-line"></i>
            Consultar producto
          </button>

          <button class="btn-outline" id="btnDesktopMessage">
            <i class="ri-message-3-line"></i>
            Enviar mensaje
          </button>

        </div>

        <div class="safe-buy-box">

          <h4>
            <i class="ri-shield-check-fill"></i>
            Compra segura
          </h4>

          <ul>
            <li>✓ Coordiná en un punto de encuentro seguro.</li>
            <li>✓ Verificá el producto antes de pagar.</li>
            <li>✓ Calificá al vendedor después de la operación.</li>
          </ul>

        </div>

        ${renderCommentsSectionHTML(prod.id)}
      `;

      normalizeImageErrors(elements.detailContent);
      mountProductComments(elements.detailContent, prod);

      $('#btnDesktopReserve')?.addEventListener('click', () => {
        alert('Próximamente: sistema de reservas de MarketQuilmes.');
      });

      $('#btnDesktopMessage')?.addEventListener('click', () => {
        alert('Próximamente: mensajería de MarketQuilmes.');
      });
    }
  }

  function refreshSelectedProductDetail() {
    if (!selectedProduct) return;
    showProductDetail(selectedProduct);
  }

  // ==========================================================
  // 6. MARCADORES DEL MAPA
  // ==========================================================

  function createProductIcon(prod) {
    const color = escapeHTML(prod.colorPin || '#2979FF');
    const icon = escapeHTML(prod.icono || 'ri-shopping-bag-line');

    return L.divIcon({
      className: 'market-marker-wrapper',

      html: `
        <div class="custom-pin" style="background:${color}">
          <i class="${icon}"></i>
        </div>
      `,

      iconSize: [42, 42],
      iconAnchor: [21, 40],
      popupAnchor: [0, -36]
    });
  }

  function createPopupHTML(prod) {
    return `
      <div class="map-popup-card" data-id="${Number(prod.id)}">

        <img src="${escapeHTML(prod.imagen)}"
             alt="${escapeHTML(prod.titulo)}">

        <div class="mpc-info">

          <h4>${escapeHTML(prod.titulo)}</h4>

          <div class="mpc-price">
            ${formatPrice(prod.precio)}
          </div>

          <span style="font-size:11px;color:#94A3B8">
            ${escapeHTML(getDistanceLabel(prod))}
          </span>

        </div>

        <i class="ri-arrow-right-s-line mpc-arrow"></i>

      </div>
    `;
  }

  function selectProduct(prod, marker, zoom = true) {
    showProductDetail(prod);

    if (marker) {
      marker.openPopup();
    }

    if (zoom && map) {
      map.flyTo([prod.lat, prod.lng], 15, {
        animate: true,
        duration: 0.6
      });
    }
  }

  // ==========================================================
  // 7. TARJETAS DE PRODUCTOS
  // ==========================================================

  function createProductCard(prod, marker) {
    const card = document.createElement('div');

    card.className = 'product-card';

    card.innerHTML = `
      <div class="card-img-wrap">

        <img src="${escapeHTML(prod.imagen)}"
             alt="${escapeHTML(prod.titulo)}"
             loading="lazy">

        <span class="dist-badge">
          A ${escapeHTML(getDistanceLabel(prod))}
        </span>

        ${prod.destacado ? `
          <span style="
            position:absolute;
            top:10px;
            left:10px;
            background:#F59E0B;
            color:#111827;
            font-size:10px;
            font-weight:800;
            padding:5px 8px;
            border-radius:20px;
          ">
            DESTACADO
          </span>
        ` : ''}

      </div>

      <div class="card-info">

        <h4>${escapeHTML(prod.titulo)}</h4>

        <div class="card-price">
          ${formatPrice(prod.precio)}
        </div>

        <div class="card-rating">
          <i class="ri-star-fill text-yellow"></i>
          ${escapeHTML(prod.rating)}
          (${escapeHTML(prod.ventas)})
        </div>

      </div>
    `;

    card.addEventListener('click', () => {
      selectProduct(prod, marker);
    });

    normalizeImageErrors(card);

    return card;
  }

  // ==========================================================
  // 8. FILTROS Y BÚSQUEDA
  // ==========================================================

  function getFilteredProducts() {
    if (!Array.isArray(PRODUCTOS_DEMO)) {
      console.error('No se encontró PRODUCTOS_DEMO en data.js');
      return [];
    }

    const term = searchTerm.trim().toLowerCase();

    return PRODUCTOS_DEMO.filter(prod => {

      const categoryMatch =
        activeCategory === 'todos' ||
        prod.categoria === activeCategory;

      const searchableText = [
        prod.titulo,
        prod.categoria,
        prod.vendedor,
        prod.puntoEntrega,
        prod.descripcion
      ].join(' ').toLowerCase();

      const textMatch =
        !term || searchableText.includes(term);

      const distanceMatch =
        calculateDistance(prod) <= selectedRadius;

      return categoryMatch && textMatch && distanceMatch;
    });
  }

  function updateSearchInputs(value) {
    searchTerm = value;

    if (elements.searchInput &&
        elements.searchInput.value !== value) {
      elements.searchInput.value = value;
    }

    if (elements.mobileSearchInput &&
        elements.mobileSearchInput.value !== value) {
      elements.mobileSearchInput.value = value;
    }

    renderProducts();
  }

  function updateCategoryButtons() {
    $$('#categoryList li').forEach(item => {
      item.classList.toggle(
        'active',
        item.dataset.cat === activeCategory
      );
    });

    $$('#mobileCategoryList button').forEach(button => {
      button.classList.toggle(
        'active',
        button.dataset.cat === activeCategory
      );
    });
  }

  function updateRadiusButtons() {
    $$('#radiusGroup button, #mobileRadiusGroup button').forEach(button => {
      button.classList.toggle(
        'active',
        Number(button.dataset.km) === selectedRadius
      );
    });

    updateRadiusText();
  }

  // ==========================================================
  // 9. RENDERIZAR PRODUCTOS
  // ==========================================================

  function renderProducts() {
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    if (elements.carousel) {
      elements.carousel.innerHTML = '';
    }

    const filteredProducts = getFilteredProducts();

    if (elements.productCount) {
      elements.productCount.textContent = filteredProducts.length;
    }

    let firstProduct = null;
    let firstMarker = null;

    filteredProducts.forEach((prod, index) => {

      if (!Number.isFinite(Number(prod.lat)) ||
          !Number.isFinite(Number(prod.lng))) {
        return;
      }

      const marker = L.marker(
        [Number(prod.lat), Number(prod.lng)],
        {
          icon: createProductIcon(prod),
          keyboard: true,
          riseOnHover: true
        }
      ).addTo(markersLayer);

      marker.bindPopup(createPopupHTML(prod), {
        closeButton: true,
        maxWidth: 280,
        minWidth: 230,
        autoPan: true
      });

      marker.on('click', () => {
        showProductDetail(prod);

        map.flyTo([prod.lat, prod.lng], 15, {
          duration: 0.5
        });
      });

      marker.on('popupopen', event => {
        const popupElement = event.popup.getElement();

        if (!popupElement) return;

        const popupCard = popupElement.querySelector('.map-popup-card');

        if (popupCard) {
          popupCard.style.cursor = 'pointer';

          popupCard.addEventListener('click', () => {
            showProductDetail(prod);
            map.flyTo([prod.lat, prod.lng], 15, {
              duration: 0.5
            });
          });
        }

        normalizeImageErrors(popupElement);
      });

      if (!firstProduct) {
        firstProduct = prod;
        firstMarker = marker;
      }

      if (elements.carousel) {
        elements.carousel.appendChild(
          createProductCard(prod, marker)
        );
      }
    });

    // Si el producto seleccionado ya no cumple los filtros,
    // seleccionamos el primero disponible.
    const selectedStillVisible = filteredProducts.some(
      prod => prod.id === selectedProduct?.id
    );

    if (selectedStillVisible) {
      showProductDetail(selectedProduct);
    } else if (firstProduct) {
      showProductDetail(firstProduct);
    } else {
      selectedProduct = null;

      if (elements.detailContent) {
        elements.detailContent.innerHTML = `
          <div style="
            padding:35px 20px;
            text-align:center;
            color:#94A3B8;
          ">
            <i class="ri-search-line"
               style="font-size:34px;display:block;margin-bottom:12px">
            </i>

            <h3 style="font-size:15px;color:#E2E8F0">
              No encontramos productos
            </h3>

            <p style="font-size:13px;line-height:1.5">
              Probá cambiar la búsqueda, categoría o distancia.
            </p>
          </div>
        `;
      }
    }

    // Abrir el primer marcador solamente al cargar por primera vez.
    if (firstMarker && !window.marketQuilmesInitialPopupShown) {
      firstMarker.openPopup();
      window.marketQuilmesInitialPopupShown = true;
    }
  }

  // ==========================================================
  // 10. CONTROL DE ZOOM
  // ==========================================================

  elements.btnZoomIn?.addEventListener('click', () => {
    map?.zoomIn();
  });

  elements.btnZoomOut?.addEventListener('click', () => {
    map?.zoomOut();
  });

  elements.btnLocateMe?.addEventListener('click', locateUser);

  // ==========================================================
  // 11. MODAL DE DETALLE MÓVIL
  // ==========================================================

  elements.btnCloseFullDetail?.addEventListener(
    'click',
    closeMobileFullDetail
  );

  elements.mobileFullDetail?.addEventListener('click', event => {
    if (event.target === elements.mobileFullDetail) {
      closeMobileFullDetail();
    }
  });

  // ==========================================================
  // 12. MODAL DE FILTROS
  // ==========================================================

  function openFilterModal() {
    elements.mobileFilterModal?.classList.add('open');
    document.body.classList.add('modal-open');
  }

  function closeFilterModal() {
    elements.mobileFilterModal?.classList.remove('open');

    if (!elements.mobileFullDetail?.classList.contains('open')) {
      document.body.classList.remove('modal-open');
    }
  }

  elements.openMobileFilters?.addEventListener('click', openFilterModal);
  elements.btnRadiusPill?.addEventListener('click', openFilterModal);
  elements.closeMobileFilters?.addEventListener('click', closeFilterModal);
  elements.applyMobileFilters?.addEventListener('click', closeFilterModal);

  elements.mobileFilterModal?.addEventListener('click', event => {
    if (event.target === elements.mobileFilterModal) {
      closeFilterModal();
    }
  });

  const btnCategoryPill = $('#btnCategoryPill');
  const mobileCategoryText = $('#mobileCategoryText');

  const CATEGORY_LABELS = {
    todos: 'Categorías',
    tecnologia: 'Tecnología',
    audio: 'Audio',
    deportes: 'Deportes',
    indumentaria: 'Indumentaria',
    herramientas: 'Herramientas',
    hogar: 'Hogar',
    vehiculos: 'Vehículos',
    otros: 'Otros'
  };

  function updateMobileFilterLabels() {
    if (mobileCategoryText) {
      mobileCategoryText.textContent = CATEGORY_LABELS[activeCategory] || 'Categorías';
    }
    btnCategoryPill?.classList.toggle('is-active', activeCategory !== 'todos');
  }

  function openFilterModalMode(mode = 'all') {
    if (!elements.mobileFilterModal) return;
    elements.mobileFilterModal.dataset.mode = mode;

    const titleEl = elements.mobileFilterModal.querySelector('.mfm-header h3');
    if (titleEl) {
      titleEl.textContent =
        mode === 'radius' ? 'Distancia (km)' :
        mode === 'category' ? 'Categorías' :
        'Filtros';
    }

    openFilterModal();
  }

  btnCategoryPill?.addEventListener('click', () => openFilterModalMode('category'));
  elements.btnRadiusPill?.removeEventListener('click', openFilterModal);
  elements.btnRadiusPill?.addEventListener('click', () => openFilterModalMode('radius'));
  elements.openMobileFilters?.addEventListener('click', () => openFilterModalMode('all'));



  // ==========================================================
  // 13. CATEGORÍAS
  // ==========================================================

  $$('#categoryList li').forEach(item => {
    item.addEventListener('click', () => {
      activeCategory = item.dataset.cat || 'todos';

      updateCategoryButtons();
      renderProducts();
    });
  });

  $$('#mobileCategoryList button').forEach(button => {
    button.addEventListener('click', () => {
      activeCategory = button.dataset.cat || 'todos';

      updateCategoryButtons();
      renderProducts();
    });
  });

  // ==========================================================
  // 14. RADIO DE BÚSQUEDA
  // ==========================================================

  $$('#radiusGroup button, #mobileRadiusGroup button').forEach(button => {
    button.addEventListener('click', () => {
      const km = Number(button.dataset.km);

      if (!Number.isFinite(km) || km <= 0) return;

      selectedRadius = km;

      userCircle.setRadius(km * 1000);

      updateRadiusButtons();
      renderProducts();
    });
  });

  // ==========================================================
  // 15. BUSCADORES PC Y MÓVIL
  // ==========================================================

  elements.searchInput?.addEventListener('input', event => {
    updateSearchInputs(event.target.value);
  });

  elements.mobileSearchInput?.addEventListener('input', event => {
    updateSearchInputs(event.target.value);
  });

  // ==========================================================
  // 16. LIMPIAR FILTROS
  // ==========================================================

  elements.btnResetFilters?.addEventListener('click', () => {
    activeCategory = 'todos';
    searchTerm = '';
    selectedRadius = DEFAULT_RADIUS;

    if (elements.searchInput) {
      elements.searchInput.value = '';
    }

    if (elements.mobileSearchInput) {
      elements.mobileSearchInput.value = '';
    }

    userCircle.setRadius(DEFAULT_RADIUS * 1000);

    updateCategoryButtons();
    updateRadiusButtons();

    renderProducts();
  });

  // ==========================================================
  // 17. TECLADO Y CIERRES
  // ==========================================================

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeMobileFullDetail();
      closeFilterModal();
    }
  });

  // ==========================================================
  // 18. INICIALIZACIÓN FINAL
  // ==========================================================

  
  // ==========================================================
  // 18. INICIALIZACIÓN FINAL
  // ==========================================================

  function hideLoadingScreen() {
    const selectors = [
      '#appLoading',
      '.app-loading',
      '#appLoader',
      '#loadingScreen',
      '#loader',
      '.app-loader',
      '.loading-screen',
      '.loader-screen',
      '.preloader',
      '#splashScreen',
      '.splash-screen'
    ];

    selectors.forEach(selector => {
      document.querySelectorAll(selector).forEach(element => {
        element.classList.add('hidden');
        element.style.setProperty('display', 'none', 'important');
        element.style.setProperty('visibility', 'hidden', 'important');
        element.style.setProperty('pointer-events', 'none', 'important');
      });
    });

    // Buscar también el mensaje exacto de carga.
    document.querySelectorAll('body *').forEach(element => {
      if (
        element.children.length === 0 &&
        element.textContent.trim() === 'Preparando tu mercado local...'
      ) {
        let parent = element;

        // Subir hasta encontrar el contenedor de la pantalla de carga.
        for (let i = 0; i < 6 && parent && parent !== document.body; i++) {
          if (
            /load|splash|preloader/i.test(
              (parent.id || '') + ' ' + (parent.className || '')
            )
          ) {
            parent.classList.add('hidden');
            parent.style.setProperty('display', 'none', 'important');
            parent.style.setProperty('visibility', 'hidden', 'important');
            parent.style.setProperty('pointer-events', 'none', 'important');
            break;
          }

          parent = parent.parentElement;
        }
      }
    });
  }




const DEMO_SESSION_KEY = 'mq_demo_session_user';
  // En memoria de esta pestaña: se limpia al recargar/cerrar
  const sessionCommentsByProduct = new Map();

  function getSessionDemoUser(prod) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(DEMO_SESSION_KEY) || 'null');
      if (saved?.name) return saved;
    } catch (_) {}
    return {
      name: 'Vecino Demo',
      role: 'buyer', // 'buyer' | 'seller'
      sellerDefault: prod?.vendedor || 'Vendedor'
    };
  }

  function saveSessionDemoUser(user) {
    try {
      sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(user));
    } catch (_) {}
  }

  function getProductSessionComments(prodId) {
    const key = String(prodId);
    if (!sessionCommentsByProduct.has(key)) {
      sessionCommentsByProduct.set(key, []);
    }
    return sessionCommentsByProduct.get(key);
  }

  function renderCommentsSectionHTML(prodId) {
    return `
      <section class="qa-section" data-qa-prod="${escapeHTML(String(prodId))}">
        <div class="qa-header">
          <h3>Preguntas y respuestas</h3>
          <span class="qa-note">Sesión temporal (se limpia al reiniciar)</span>
        </div>

        <div class="qa-session-bar">
          <input type="text" id="qaAuthorInput" placeholder="Tu nombre" maxlength="30">
          <select id="qaRoleSelect" aria-label="Rol en la sesión">
            <option value="buyer">Comprador</option>
            <option value="seller">Vendedor</option>
          </select>
        </div>

        <form class="qa-form" id="qaCommentForm">
          <input type="text" id="qaCommentInput" placeholder="Hacé una pregunta sobre el producto..." maxlength="400" required>
          <button type="submit" class="btn-green-solid">Comentar</button>
        </form>

        <div class="qa-list" id="qaList"></div>
      </section>
    `;
  }

  function mountProductComments(container, prod) {
    const qaSection = container?.querySelector('.qa-section');
    if (!qaSection || !prod) return;

    const authorInput = qaSection.querySelector('#qaAuthorInput');
    const roleSelect = qaSection.querySelector('#qaRoleSelect');
    const form = qaSection.querySelector('#qaCommentForm');
    const input = qaSection.querySelector('#qaCommentInput');
    const listEl = qaSection.querySelector('#qaList');

    const initialUser = getSessionDemoUser(prod);
    authorInput.value = initialUser.name;
    roleSelect.value = initialUser.role;

    const syncUser = () => {
      const next = {
        name: (authorInput.value || '').trim() || 'Vecino',
        role: roleSelect.value === 'seller' ? 'seller' : 'buyer'
      };
      saveSessionDemoUser(next);
      return next;
    };

    const renderList = () => {
      const currentUser = getSessionDemoUser(prod);
      const comments = getProductSessionComments(prod.id);

      if (!comments.length) {
        listEl.innerHTML = `<p class="qa-empty">Todavía no hay preguntas en esta sesión.</p>`;
        return;
      }

      listEl.innerHTML = comments.map(c => {
        const replyHTML = c.reply
          ? `
            <div class="qa-reply">
              <strong>Respuesta · ${escapeHTML(c.reply.author)}:</strong>
              <p>${escapeHTML(c.reply.text)}</p>
            </div>
          `
          : currentUser.role === 'seller'
            ? `
              <div class="qa-reply-box">
                <input type="text" class="qa-reply-input" placeholder="Responder como vendedor..." maxlength="400">
                <button type="button" class="btn-outline qa-reply-btn">Responder</button>
              </div>
            `
            : '';

        return `
          <div class="qa-item" data-id="${escapeHTML(c.id)}">
            <div class="qa-meta">
              <strong>${escapeHTML(c.author)}</strong>
              <span class="qa-tag">${c.role === 'seller' ? 'Vendedor' : 'Comprador'}</span>
            </div>
            <p class="qa-text">${escapeHTML(c.text)}</p>
            ${replyHTML}
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('.qa-item').forEach(item => {
        const replyBtn = item.querySelector('.qa-reply-btn');
        const replyInput = item.querySelector('.qa-reply-input');
        if (!replyBtn || !replyInput) return;

        replyBtn.addEventListener('click', () => {
          const text = replyInput.value.trim();
          if (!text) return;
          const user = syncUser();
          const commentsList = getProductSessionComments(prod.id);
          const target = commentsList.find(x => x.id === item.dataset.id);
          if (!target) return;

          target.reply = {
            author: user.name || prod.vendedor || 'Vendedor',
            text,
            at: Date.now()
          };
          renderList();
        });
      });
    };

    authorInput.addEventListener('change', syncUser);
    roleSelect.addEventListener('change', () => {
      syncUser();
      renderList();
    });

    form.addEventListener('submit', e => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;

      const user = syncUser();
      const commentsList = getProductSessionComments(prod.id);
      commentsList.unshift({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        author: user.name,
        role: user.role,
        text,
        at: Date.now(),
        reply: null
      });

      input.value = '';
      renderList();
    });

    renderList();
  }







  function showInitializationError(error) {
    console.error('ERROR AL INICIAR MARKETQUILMES:', error);

    let errorBox = document.getElementById('marketQuilmesError');

    if (!errorBox) {
      errorBox = document.createElement('div');
      errorBox.id = 'marketQuilmesError';

      errorBox.style.cssText = `
        position:fixed;
        z-index:9999999;
        left:15px;
        right:15px;
        bottom:15px;
        padding:18px;
        background:#251719;
        color:#ffffff;
        border:1px solid #ef4444;
        border-radius:12px;
        font-family:Arial,sans-serif;
        font-size:13px;
        line-height:1.5;
        box-shadow:0 10px 40px rgba(0,0,0,.5);
      `;

      document.body.appendChild(errorBox);
    }

    const message = String(error?.message || error || 'Error desconocido');

    errorBox.innerHTML = `
      <strong style="color:#ff7777;font-size:15px">
        No se pudo iniciar MarketQuilmes
      </strong>

      <p style="margin:10px 0">
        ${escapeHTML(message)}
      </p>

      <small>
        Abrí F12 → Console para ver el error completo.
      </small>
    `;

    hideLoadingScreen();
  }

  // Red de seguridad: si algo frena el inicio, no dejar la pantalla negra clavada.
  const safetyLoaderTimeout = setTimeout(() => {
    const loader = document.getElementById('appLoading');
    if (loader && getComputedStyle(loader).display !== 'none') {
      console.warn('MarketQuilmes: forzando cierre de pantalla de carga por timeout.');
      hideLoadingScreen();
    }
  }, 4000);

  function initializeApp() {
    try {
      console.log('Iniciando MarketQuilmes...');

      // Verificar datos.
      if (
        typeof PRODUCTOS_DEMO === 'undefined' ||
        !Array.isArray(PRODUCTOS_DEMO)
      ) {
        throw new Error(
          'No se encontró PRODUCTOS_DEMO. Verificá que data.js esté cargado antes de app.js.'
        );
      }

      // Verificar mapa.
      if (!document.getElementById('map')) {
        throw new Error(
          'No existe el elemento #map en index.html.'
        );
      }

      if (typeof L === 'undefined') {
        throw new Error(
          'Leaflet no está cargado. Revisá los enlaces de Leaflet en index.html.'
        );
      }

      // Crear mapa.
      initializeMap();

      if (!map || !markersLayer) {
        throw new Error('No se pudo crear el mapa de Leaflet.');
      }

      // Actualizar controles.
      updateCategoryButtons();
      updateRadiusButtons();

      // Mostrar productos.
      renderProducts();

      // Ajustar mapa y quitar pantalla de carga.
      setTimeout(() => {
        try {
          if (map) {
            map.invalidateSize(true);
          }

          clearTimeout(safetyLoaderTimeout);
          hideLoadingScreen();

          console.log('MarketQuilmes iniciado correctamente.');
        } catch (error) {
          console.error('Error al finalizar la carga:', error);
          clearTimeout(safetyLoaderTimeout);
          hideLoadingScreen();
        }
      }, 500);

    } catch (error) {
      clearTimeout(safetyLoaderTimeout);
      showInitializationError(error);
    }
  }

  // ==========================================================
  // 19. EJECUTAR LA APLICACIÓN
  // ==========================================================

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp, {
      once: true
    });
  } else {
    initializeApp();
  }

})();






