// Inicializar mapa centrado en Quilmes
const map = L.map('map', { zoomControl: true }).setView([-34.7242, -58.2608], 14);

L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
  attribution: '&copy; OpenStreetMap &copy; CARTO',
  maxZoom: 19
}).addTo(map);

// Marcador azul de "Tu ubicación"
const userCircle = L.circle([-34.7242, -58.2608], {
  color: '#2979FF',
  fillColor: '#2979FF',
  fillOpacity: 0.15,
  radius: 350
}).addTo(map);

let markersLayer = L.layerGroup().addTo(map);
let activeCategory = 'todos';
let searchTerm = '';

function formatPrice(num) {
  return '$' + num.toLocaleString('es-AR');
}

function showProductDetail(prod) {
  const container = document.getElementById('detailContent');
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
      <button class="btn-blue" onclick="alert('Próximamente: Reserva con MercadoPago')"><i class="ri-shopping-cart-2-line"></i> Reservar y pagar</button>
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

  filtrados.forEach(prod => {
    // Pin personalizado en el mapa
    const icon = L.divIcon({
      className: '',
      html: `<div class="custom-pin" style="background:${prod.colorPin}"><i class="${prod.icono}"></i></div>`,
      iconSize: [38, 38],
      iconAnchor: [19, 38]
    });

    const marker = L.marker([prod.lat, prod.lng], { icon }).addTo(markersLayer);
    marker.on('click', () => {
      showProductDetail(prod);
      map.flyTo([prod.lat, prod.lng], 15, { duration: 0.6 });
    });

    // Tarjeta del carrusel inferior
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
      map.flyTo([prod.lat, prod.lng], 15, { duration: 0.6 });
    });
    carousel.appendChild(card);
  });

  if (filtrados.length > 0) {
    showProductDetail(filtrados[0]);
  }
}

// Eventos de Categorías
document.querySelectorAll('#categoryList li').forEach(item => {
  item.addEventListener('click', () => {
    document.querySelectorAll('#categoryList li').forEach(i => i.classList.remove('active'));
    item.classList.add('active');
    activeCategory = item.dataset.cat;
    renderProducts();
  });
});

// Eventos de Radio
document.querySelectorAll('#radiusGroup button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#radiusGroup button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const km = Number(btn.dataset.km);
    userCircle.setRadius(km * 1000);
    document.getElementById('mobileRadiusText').textContent = `${km} km`;
  });
});

// Buscador PC y Móvil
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

// Cargar todo al iniciar
renderProducts();