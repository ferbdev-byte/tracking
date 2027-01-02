/**
 * Bản đồ (owner 04/11/2026, APK 1.0.6): one Leaflet page rendered in a WebView, keyless, same layers as the web
 * (OpenStreetMap streets, Esri imagery). The page talks back with postMessage:
 *   {type:'open', id}           a person's marker was tapped (team map)
 *   {type:'pick', lat, lng}     the map was tapped (point picker)
 * Data is embedded as JSON with "<" escaped, so names can never break out of the script.
 */
export interface MapMarker { id: string; lat: number; lng: number; label: string; color: string; sub?: string }
export interface MapPlace { name: string; lat: number | null; lng: number | null; radius: number | null; polygon: [number, number][] | null }
export interface MapOptions { markers?: MapMarker[]; places?: MapPlace[]; pick?: { lat: number; lng: number } | null; pickMode?: boolean; center?: { lat: number; lng: number } | null }

export const LEAFLET = '1.9.4';
/** Rạch Giá, used only when nothing else gives a centre. */
export const DEFAULT_CENTER = { lat: 10.0125, lng: 105.0809 };

const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const BS = String.fromCharCode(92); // backslash: emit the six characters of the JSON escape, never the raw character
export const safeJson = (v: unknown) => JSON.stringify(v).split('<').join(BS + 'u003c').split(LS).join(BS + 'u2028').split(PS).join(BS + 'u2029');

/** What the map should frame first: the markers, else the places, else the given centre, else Rạch Giá. */
export function initialView(o: MapOptions): { lat: number; lng: number; zoom: number; fit: [number, number][] } {
  const pts: [number, number][] = [
    ...(o.markers || []).map(m => [m.lat, m.lng] as [number, number]),
    ...(o.pick ? [[o.pick.lat, o.pick.lng] as [number, number]] : []),
  ];
  const placePts: [number, number][] = (o.places || []).flatMap(p => (p.polygon?.length ? p.polygon.map(([lng, lat]) => [lat, lng] as [number, number]) : p.lat != null && p.lng != null ? [[p.lat, p.lng] as [number, number]] : []));
  const fit = pts.length ? pts : placePts;
  const c = o.pick || o.center || (fit[0] ? { lat: fit[0][0], lng: fit[0][1] } : DEFAULT_CENTER);
  return { lat: c.lat, lng: c.lng, zoom: fit.length > 1 ? 13 : 15, fit: fit.length > 1 ? fit : [] };
}

/** `css`: extra rules for the page's own controls (components/map/LeafletMap gives kiểu D its layer switch). */
export function buildMapHtml(o: MapOptions, css = ''): string {
  const view = initialView(o);
  const data = safeJson({ markers: o.markers || [], places: o.places || [], pick: o.pick || null, pickMode: !!o.pickMode, view });
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@${LEAFLET}/dist/leaflet.css">
<style>html,body,#m{margin:0;height:100%;background:#E8ECF3;font:14px/1.3 system-ui,sans-serif}
.lbl{background:#fff;border:0;border-radius:8px;padding:2px 6px;font-weight:600;color:#101828;box-shadow:0 1px 4px rgba(16,24,40,.25)}
.lbl:before{display:none}.err{position:absolute;inset:0;display:none;align-items:center;justify-content:center;text-align:center;padding:24px;color:#475467}
.sw{position:absolute;z-index:1000;top:10px;right:10px;display:flex;background:#fff;border-radius:10px;box-shadow:0 1px 4px rgba(16,24,40,.25);overflow:hidden}
.sw button{border:0;background:#fff;padding:10px 12px;font-weight:600;color:#475467;min-height:44px}.sw button.on{background:#16295A;color:#fff}${css}</style></head>
<body><div id="m"></div><div class="err" id="e">Chưa tải được bản đồ. Kiểm tra mạng rồi mở lại.</div>
<div class="sw"><button id="b0" class="on">Đường phố</button><button id="b1">Vệ tinh</button></div>
<script src="https://unpkg.com/leaflet@${LEAFLET}/dist/leaflet.js"></script>
<script>(function(){var D=${data};var post=function(x){try{window.ReactNativeWebView.postMessage(JSON.stringify(x))}catch(_){}};
if(!window.L){document.getElementById('e').style.display='flex';post({type:'error'});return;}
var map=L.map('m',{zoomControl:false,attributionControl:true}).setView([D.view.lat,D.view.lng],D.view.zoom);
var street=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
var sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:18,maxNativeZoom:18,attribution:'Esri'});
var b0=document.getElementById('b0'),b1=document.getElementById('b1');
b0.onclick=function(){map.removeLayer(sat);street.addTo(map);b0.className='on';b1.className='';};
b1.onclick=function(){map.removeLayer(street);sat.addTo(map);b1.className='on';b0.className='';};
D.places.forEach(function(p){var st={color:'#0F766E',weight:2,fillOpacity:.08};
 if(p.polygon&&p.polygon.length>2){L.polygon(p.polygon.map(function(q){return[q[1],q[0]]}),st).addTo(map).bindTooltip(p.name);}
 else if(p.lat!=null&&p.lng!=null&&p.radius){L.circle([p.lat,p.lng],Object.assign({radius:p.radius},st)).addTo(map).bindTooltip(p.name);}});
D.markers.forEach(function(k){var mk=L.circleMarker([k.lat,k.lng],{radius:10,color:'#fff',weight:3,fillColor:k.color,fillOpacity:1}).addTo(map);
 mk.bindTooltip(k.label,{permanent:true,direction:'top',offset:[0,-10],className:'lbl'});mk.on('click',function(){post({type:'open',id:k.id})});});
if(D.view.fit.length>1){map.fitBounds(D.view.fit,{padding:[48,48],maxZoom:16});}
var pin=D.pick?L.marker([D.pick.lat,D.pick.lng]).addTo(map):null;
if(D.pickMode){map.on('click',function(ev){var ll=ev.latlng;if(pin){pin.setLatLng(ll)}else{pin=L.marker(ll).addTo(map)}post({type:'pick',lat:ll.lat,lng:ll.lng});});}
post({type:'ready'});})();</script></body></html>`;
}

/** Parse a message from the page; anything unexpected is ignored. */
export function parseMapMessage(raw: string): { type: 'open'; id: string } | { type: 'pick'; lat: number; lng: number } | { type: 'ready' | 'error' } | null {
  try {
    const m = JSON.parse(raw);
    if (m?.type === 'open' && typeof m.id === 'string') return { type: 'open', id: m.id };
    if (m?.type === 'pick' && Number.isFinite(m.lat) && Number.isFinite(m.lng) && Math.abs(m.lat) <= 90 && Math.abs(m.lng) <= 180) return { type: 'pick', lat: m.lat, lng: m.lng };
    if (m?.type === 'ready' || m?.type === 'error') return { type: m.type };
  } catch { /* not ours */ }
  return null;
}

/** Google Maps directions to a point (opens the Maps app when installed). */
export const directionsUrl = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
