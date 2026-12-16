// Landing de propiedad: vuelo satelital (MapLibre) + ficha + recorrido 3D en pantalla completa.
// Para cambiar de proveedor de imágenes satelitales, editá SATELITE (una sola línea).
const SATELITE = {
  tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
  attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics',
  maxzoom: 19,
};

const SAT = window.__SATELITE_PRUEBA || SATELITE; // gancho solo para pruebas automáticas
const $ = (s) => document.querySelector(s);
const fmt = (n, d = 0) => n.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
const nombre = (new URLSearchParams(location.search).get('p') || 'ejemplo').replace(/[^a-z0-9_-]/gi, '');

// Ahorro de datos: conexión lenta o "ahorro de datos" activado => vuelo corto, sin órbita
const con = navigator.connection || {};
const lite = !!con.saveData || /(^|-)(2g|3g)$/.test(con.effectiveType || '');
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

const polyArea = (p) => Math.abs(p.reduce((a, [x1, z1], i) => { const [x2, z2] = p[(i + 1) % p.length]; return a + x1 * z2 - x2 * z1; }, 0) / 2);

let map, data, volando = false;

function ficha() {
  $('#h1').textContent = data.nombre;
  $('#addr').textContent = data.direccion || '';
  $('#price').textContent = data.precio || '';
  $('#desc').textContent = data.descripcion || '';
  document.title = `${data.nombre} · Recorrido 3D`;
  const total = data.ambientes.reduce((s, a) => s + polyArea(a.poly), 0);
  const cuenta = (re) => data.ambientes.filter((a) => re.test(a.nombre)).length;
  const stats = [[fmt(total, 1) + ' m²', 'Superficie cubierta'], [cuenta(/dormitorio/i), 'Dormitorios'], [cuenta(/ba[ñn]o/i), 'Baños'], [data.ambientes.length, 'Ambientes']];
  $('#stats').innerHTML = stats.map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join('');
  $('#rooms').innerHTML = data.ambientes.map((a) => `<li>${a.nombre}<span>${fmt(polyArea(a.poly), 1)} m²</span></li>`).join('');
  if (data.whatsapp) {
    const w = $('#wsp'); w.hidden = false;
    w.href = `https://wa.me/${data.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent('Hola! Me interesa: ' + data.nombre)}`;
  }
}

// ---- Recorrido 3D (el iframe se crea recién al abrir: no gasta datos si no lo usan) ----
function abrir() {
  if (!$('#ov iframe')) {
    const f = document.createElement('iframe');
    f.src = `./index.html?p=${nombre}`; f.title = 'Recorrido 3D'; f.allow = 'fullscreen';
    $('#ov').prepend(f);
  }
  $('#ov').classList.add('on'); document.body.style.overflow = 'hidden';
}
function cerrar() { $('#ov').classList.remove('on'); $('#ov iframe')?.remove(); document.body.style.overflow = ''; }
$('#enter').onclick = abrir; $('#tour').onclick = abrir;
$('#tour').onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && abrir();
$('#close').onclick = cerrar;
addEventListener('keydown', (e) => e.key === 'Escape' && cerrar());

// ---- Vuelo satelital ----
function vuelo() {
  if (!map) return;
  const { lat, lng } = data.ubicacion, destino = { center: [lng, lat], zoom: 17.6, pitch: 62, bearing: -35 };
  if (reducido) { map.jumpTo(destino); return; }
  volando = true; $('#replay').hidden = true;
  map.jumpTo({ center: [lng, lat], zoom: lite ? 15.5 : 12, pitch: 0, bearing: 0 });
  map.flyTo({ ...destino, duration: lite ? 3500 : 6500, curve: 1.5, essential: true });
  map.once('moveend', () => { volando = false; $('#replay').hidden = false; if (!lite) orbitar(); });
}
// Giro lento alrededor de la propiedad hasta que el usuario toque el mapa
function orbitar() {
  const paso = () => { if (volando || !map) return; map.easeTo({ bearing: map.getBearing() + 25, duration: 9000, easing: (t) => t }); };
  map.on('moveend', paso);
  map.once('mousedown', () => map.off('moveend', paso));
  map.once('touchstart', () => map.off('moveend', paso));
  map.once('wheel', () => map.off('moveend', paso));
  paso();
}

function iniciarMapa() {
  if (!data.ubicacion || typeof maplibregl === 'undefined') { $('#tag').hidden = true; return; }
  try {
    const { lat, lng } = data.ubicacion;
    map = new maplibregl.Map({
      container: 'map', center: [lng, lat], zoom: lite ? 15.5 : 12, pitch: 0, maxPitch: 75,
      attributionControl: { compact: true, customAttribution: SAT.attribution },
      style: { version: 8, sources: { sat: { type: 'raster', tiles: SAT.tiles, tileSize: 256, maxzoom: SAT.maxzoom } }, layers: [{ id: 'sat', type: 'raster', source: 'sat' }] },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    const pin = document.createElement('div'); pin.className = 'pin';
    new maplibregl.Marker({ element: pin }).setLngLat([lng, lat]).addTo(map);
    map.once('load', vuelo);
    $('#replay').onclick = vuelo;
  } catch { $('#tag').hidden = true; }
}

fetch(`./propiedades/${nombre}.json`).then((r) => r.json()).then((d) => { data = d; ficha(); iniciarMapa(); })
  .catch(() => { $('#h1').textContent = 'No se pudo cargar la propiedad'; });

window.landing = { get map() { return map; }, lite };
