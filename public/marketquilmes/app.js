// Inicializar mapa centrado en Quilmes
const QUILMES_CENTER = [-34.7242, -58.2608];
const map = L.map('map', { zoomControl: false }).setView(QUILMES_CENTER, 14);

// Mapa oscuro en celular y claro/voyager en PC (como en tus 2 imágenes)
const tileUrl = window.innerWidth <= 960
  ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
  : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

L.tileLayer(tileUrl, {
  attribution: '&copy; OpenStreetMap &copy; CARTO',
  maxZoom: 19
}).addTo(map);

// Círculo azul de tu ubicación
const userCircle = L.circle(QUILMES_CENTER, {
  color: '#2979FF',
  fillColor: '#2979FF',
  fillOpacity: 0.18,
  radius: 400
}).addTo(map);

// Punto azul central
L.circleMarker(QUILMES_CENTER, {
  radius: 8,
  fillColor: '#2979FF',
  color: '#FFFFFF',
  weight: 3,
  fillOpacity: 1
}).addTo(map);

let markersLayer = L.layerGroup().addTo(map);
let activeCategory = 'todos';
let searchTerm = '';

function formatPrice(num) {
  return '$' + num.toLocaleString('es-AR');
}

// Abrir detalle pantalla completa en celular (idéntico a tu 2da foto)
function openMobileFullDetail(prod) {
  const modal = document.getElementById('mobileFullDetail');
  const body = document.getElementById('mobileFullDetailBody');
  const desc = prod.descripcion || `${prod.titulo} en excelente estado. Se entrega en ${prod.puntoEntrega}. Consultá sin compromiso.`;

  body.innerHTML = `
    <div class="mfd-hero">
      <img src="${prod.imagen}" alt="${prod.titulo}">
      <span class="status-badge"><i class="ri-checkbox-circle-fill"></i> Disponible</span>
      <span class="mfd-counter">1 / 4</span>
    </div>
    <div class="mfd-content">
      <h2 class="detail-title" style="margin-top:0">${prod.titulo}</h2>
      <div class="detail-price" style="margin:0">${formatPrice(prod.precio)}</div>
      <div style="font-size:13px; color:#CBD5E1;">
        <i class="ri-star-fill text-yellow"></i> ${prod.rating} (${prod.ventas} ventas)
      </div>
      <div style="display:flex; justify-content:space-between; font-size:13px; color:#9AA9B4; padding:8px 0; border-bottom:1px solid #22303C;">
        <span><i class="ri-map-pin-line"></i> ${prod.puntoEntrega}</span>
        <span>a ${prod.distancia}</span>
      </div>
      <div class="seller-box" style="margin:6px 0;">
        <img src="${prod.avatar}" alt="${prod.vendedor}">
        <div>
          <div class="seller-name">${prod.vendedor}</div>
          <div class="seller-stats">Miembro desde 2023</div>
        </div>
        <i class="ri-arrow-right-s-line" style="margin-left:auto; font-size:20px; color:#9AA9B4;"></i>
      </div>
      <p class="mfd-desc">${desc}</p>
      <div class="safe-buy-box" style="margin-top:6px;">
        <h4><i class="ri-shield-check-fill"></i> Compra segura</h4>
        <p style="color:#9AA9B4; line-height:1.4;">Pagás en la web y liberás el pago solo al confirmar la entrega.</p>
      </div>
    </div>
    <div class="mfd-sticky-cta">
      <button class="btn-green-full" onclick="alert('Próximamente: Pago con MercadoPago')">
        <i class="ri-shopping-cart-2-line"></i> Reservar y pagar ${formatPrice(prod.precio)}
      </button>
    </div>
  `;
  modal.classList.add('open');
}

// Mostrar producto en panel lateral (PC) o Bottom Sheet completo (Móvil)
function showProductDetail(prod) {
  const container = document.getElementById('detailContent');
  const isMobile = window.innerWidth <= 960;

  if (isMobile) {
    container.innerHTML = `
      <div class="mob-sheet-card">
        <div class="mob-sheet-top" id="openFullDetailTrigger">
          <img class="mob-sheet-img" src="${prod.imagen}" alt="${prod.titulo}">
          <div class="mob-sheet-info">
            <div class="mob-sheet-title-row">
              <h3>${prod.titulo}</h3>
              <span class="status-badge"><i class="ri-checkbox-circle-fill"></i> Disponible</span>
            </div>
            <div class="mob-sheet-price">${formatPrice(prod.precio)}</div>
            <div class="mob-sheet-loc"><i class="ri-map-pin-line"></i> ${prod.puntoEntrega} · ${prod.distancia}</div>
            <div class="mob-sheet-seller">
              <img src="${prod.avatar}" alt="${prod.vendedor}">
              <strong>${prod.vendedor}</strong>
              <span style="color:#9AA9B4"><i class="ri-star-fill text-yellow"></i> ${prod.rating} (${prod.ventas} ventas)</span>
            </div>
          </div>
        </div>
        <div class="mob-sheet-btns">
          <button class="btn-outline" onclick="alert('Próximamente: Chat con ${prod.vendedor}')">
            <i class="ri-message-3-line"></i> Enviar mensaje
          </button>
          <button class="btn-green-solid" id="btnMobReserve">
            <i class="ri-shopping-cart-2-line"></i> Reservar
          </button>
        </div>
      </div>
    `;
    document.getElementById('openFullDetailTrigger').addEventListener('click', () => openMobileFullDetail(prod));
    document.getElementById('btnMobReserve').addEventListener('click', () => openMobileFullDetail(prod));
  } else {
    container.innerHTML = `
      <div class="detail-img-wrap">
        <img src="${prod.imagen}" alt="${prod.titulo}">
        <span class="status-badge"><i class="ri-checkbox-circle-fill"></i> Disponible</span>
      </div>
      <h2 class="detail-title">${prod.titulo}</h2>
      <div class="detail-price">${formatPrice(prod.precio)}</div>
      <div class="detail-meta">
        <span><i class="ri-map-pin-line"></i> ${prod.puntoEntrega} (a ${prod.distancia})</span>
        <span><i class="ri-truck-line"></i> ${prod.entregaZona ? 'Se entrega en la zona' : 'Retiro en punto de encuentro'}</span>
      </div>
      <div class="seller-box">
        <img src="${prod.avatar}" alt="${prod.vendedor}">
        <div>
          <div class="seller-name">${prod.vendedor}</div>
          <div class="seller-stats"><i class="ri-star-fill text-yellow"></i> ${prod.rating} (${prod.ventas} ventas)</div>
        </div>
      </div>
      <div class="btn-group">
        <button class="btn-green-solid" onclick="alert('Próximamente: Reserva con MercadoPago')"><i class="ri-shopping-cart-2-line"></i> Reservar y pagar</button>
        <button class="btn-outline" onclick="alert('Próximamente: Chat directo con ${prod.vendedor}')"><i class="ri-message-3-line"></i> Enviar mensaje</button>
      </div>
      <div class="safe-buy-box">
        <h4><i class="ri-shield-check-fill"></i> Compra segura</h4>
        <ul>
          <li>✓ Pagás en la web y liberás con código</li>
          <li>✓ Encontrate en un punto seguro</li>
          <li>✓ Calificá al vendedor</li>
        </ul>
      </div>
    `;
  }
}

function renderProducts() {
  markersLayer.clearLayers();
  const carousel = document.getElementById('nearbyCarousel');
  carousel.innerHTML = '';

  const filtrados = PRODUCTOS_DEMO.filter(p => {
    const matchCat = activeCategory === 'todos' || p.categoria === activeCategory;
    const matchText = p.titulo.toLowerCase().includes(searchTerm.toLowerCase());
    return matchCat && matchText;
  });

  document.getElementById('productCount').textContent = filtrados.length;

  filtrados.forEach((prod, index) => {
    const icon = L.divIcon({
      className: '',
      html: `<div class="custom-pin" style="background:${prod.colorPin}"><i class="${prod.icono}"></i></div>`,
      iconSize: [38, 38],
      iconAnchor: [19, 38],
      popupAnchor: [0, -34]
    });

    const popupHtml = `
      <div class="map-popup-card" data-id="${prod.id}">
        <img src="${prod.imagen}" alt="${prod.titulo}">
        <div class="mpc-info">
          <h4>${prod.titulo}</h4>
          <div class="mpc-price">${formatPrice(prod.precio)}</div>
        </div>
        <i class="ri-arrow-right-s-line mpc-arrow"></i>
      </div>
    `;

    const marker = L.marker([prod.lat, prod.lng], { icon })
      .addTo(markersLayer)
      .bindPopup(popupHtml);

    marker.on('click', () => {
      showProductDetail(prod);
      map.flyTo([prod.lat, prod.lng], 15, { duration: 0.5 });
    });

    // Abrir el popup del primer producto para que se vea igual a tu imagen
    if (index === 0) {
      marker.openPopup();
    }

    // Tarjeta carrusel PC
    const card = document.createElement('div');
    card.className = 'product-card';
    card.innerHTML = `
      <div class="card-img-wrap">
        <img src="${prod.imagen}" alt="${prod.titulo}">
        <span class="dist-badge">A ${prod.distancia}</span>
      </div>
      <div class="card-info">
        <h4>${prod.titulo}</h4>
        <div class="card-price">${formatPrice(prod.precio)}</div>
        <div class="card-rating"><i class="ri-star-fill text-yellow"></i> ${prod.rating} (${prod.ventas})</div>
      </div>
    `;
    card.addEventListener('click', () => {
      showProductDetail(prod);
      marker.openPopup();
      map.flyTo([prod.lat, prod.lng], 15, { duration: 0.5 });
    });
    carousel.appendChild(card);
  });

  if (filtrados.length > 0) showProductDetail(filtrados[0]);
}

// Botones de control del mapa
document.getElementById('btnZoomIn').addEventListener('click', () => map.zoomIn());
document.getElementById('btnZoomOut').addEventListener('click', () => map.zoomOut());
document.getElementById('btnLocateMe').addEventListener('click', () => map.flyTo(QUILMES_CENTER, 14));

// Cerrar vista detalle fullscreen móvil
document.getElementById('btnCloseFullDetail').addEventListener('click', () => {
  document.getElementById('mobileFullDetail').classList.remove('open');
});

// Modal de filtros móvil
const filterModal = document.getElementById('mobileFilterModal');
document.getElementById('openMobileFilters').addEventListener('click', () => filterModal.classList.add('open'));
document.getElementById('btnRadiusPill').addEventListener('click', () => filterModal.classList.add('open'));
document.getElementById('closeMobileFilters').addEventListener('click', () => filterModal.classList.remove('open'));
document.getElementById('applyMobileFilters').addEventListener('click', () => filterModal.classList.remove('open'));

// Categorías PC
document.querySelectorAll('#categoryList li').forEach(item => {
  item.addEventListener('click', () => {
    document.querySelectorAll('#categoryList li').forEach(i => i.classList.remove('active'));
    item.classList.add('active');
    activeCategory = item.dataset.cat;
    renderProducts();
  });
});

// Categorías Móvil
document.querySelectorAll('#mobileCategoryList button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#mobileCategoryList button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeCategory = btn.dataset.cat;
    renderProducts();
  });
});

// Radio PC y Móvil
document.querySelectorAll('#radiusGroup button, #mobileRadiusGroup button').forEach(btn => {
  btn.addEventListener('click', () => {
    const km = Number(btn.dataset.km);
    document.querySelectorAll('#radiusGroup button, #mobileRadiusGroup button').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.km) === km);
    });
    userCircle.setRadius(km * 1000);
    document.getElementById('mobileRadiusText').textContent = `${km} km`;
  });
});

// Buscadores
document.getElementById('searchInput').addEventListener('input', e => {
  searchTerm = e.target.value;
  renderProducts();
});
document.getElementById('mobileSearchInput').addEventListener('input', e => {
  searchTerm = e.target.value;
  renderProducts();
});

// Limpiar filtros
document.getElementById('btnResetFilters').addEventListener('click', () => {
  activeCategory = 'todos';
  searchTerm = '';
  document.getElementById('searchInput').value = '';
  document.querySelectorAll('#categoryList li').forEach(i => i.classList.remove('active'));
  document.querySelector('#categoryList li[data-cat="todos"]').classList.add('active');
  renderProducts();
});

renderProducts();