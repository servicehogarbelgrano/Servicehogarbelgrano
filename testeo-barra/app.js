import qrcode from './qrcode.mjs';
import { protegerApp, RECAPTCHA_KEY, firebaseConfig, SDK, TECNICOS, POR_NOMBRE, ALFABETO, LETRAS, EQUIPOS, EQ, eqDe, ITEMS, DEFAULT_CFG, GARANTIA_TEXTO, NEGOCIO, FRASES, demostrativo, FICHA_URL, esc, normClave, fmtClave, hoyISO, addDias, addMeses, fechaCorta, primerNombre, limpiarTel, verTel, waLink, lista, relleno } from './config.js?v=202612162145';

// Los tres módulos de Firebase se bajan a la vez (antes uno por uno)
const [{ initializeApp }, { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut }, { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDocs, onSnapshot, query, where, writeBatch, setDoc, deleteDoc, arrayUnion }] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);

const app = initializeApp(firebaseConfig);
// App Check se carga después de pintar (antes frenaba el arranque ~3 s)
setTimeout(() => protegerApp(app), 2500);
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

const $ = id => document.getElementById(id);
const S = {
  user: null, tec: null, cfg: JSON.parse(JSON.stringify(DEFAULT_CFG)), items: ITEMS,
  clientes: [], equipos: [], avisos: [], hechos: [], presup: [], pend: [], pg: {}, pegChat: '', pegTel: '', presCat: { mo: [], mat: [] }, pub: {}, cobros: [], cobrosEq: {}, movs: [],
  vista: 'inicio', p: {}, filtro: 'mine', q: '', svcs: [], msg: ''
};
let unsubs = [];

// ---------- apariencia ----------
function aplicarApariencia() {
  const c = S.cfg, r = document.documentElement;
  r.dataset.tema = c.fondo; r.style.setProperty('--color', c.color);
  r.style.fontSize = ({ chica: '15px', normal: '17px', grande: '19px', extra: '22px' })[c.letra] || '17px';
  try { localStorage.setItem('ap', JSON.stringify({ f: c.fondo, c: c.color, l: c.letra })); } catch (_) {}
}
try { const a = JSON.parse(localStorage.getItem('ap') || 'null'); if (a) { S.cfg.fondo = a.f; S.cfg.color = a.c; S.cfg.letra = a.l; aplicarApariencia(); } } catch (_) {}

// ---------- ingreso ----------
$('entrar').onclick = async () => {
  const prov = new GoogleAuthProvider(); prov.setCustomParameters({ prompt: 'select_account' });
  try { await signInWithPopup(auth, prov); }
  catch (e) { if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, prov); else if (e.code !== 'auth/popup-closed-by-user') $('lerr').textContent = 'No se pudo entrar: ' + (e.code || e.message); }
};
onAuthStateChanged(auth, u => {
  unsubs.forEach(f => f()); unsubs = [];
  S.user = u;
  if (!u) { try { localStorage.removeItem('shSesion'); } catch (_) {} document.documentElement.classList.remove('sesion'); $('login').hidden = false; $('app').hidden = true; $('asa').hidden = true; menuCerrar(); return; }
  const mail = (u.email || '').toLowerCase();
  S.tec = TECNICOS[mail] || null;
  if (!S.tec) { $('lerr').textContent = 'Este mail (' + mail + ') no está habilitado.'; signOut(auth); return; }
  try { localStorage.setItem('shSesion', '1'); } catch (_) {} $('login').hidden = true; $('app').hidden = false; $('asa').hidden = false; dibujarMenu();
  S.filtro = 'mine'; iniciar();
});

function escuchar(ref, fn) {
  unsubs.push(onSnapshot(ref, snap => { fn(snap); pintar(); }, err => { S.msg = 'Sin permiso o sin conexión: ' + err.code; pintar(); }));
}
function iniciar() {
  escuchar(collection(db, 'clientes'), s => S.clientes = s.docs.map(d => ({ id: d.id, ...d.data() })));
  escuchar(collection(db, 'equipos'), s => S.equipos = s.docs.map(d => ({ id: d.id, ...d.data() })));
  escuchar(query(collection(db, 'avisos'), where('estado', '==', 'pendiente')), s => S.avisos = s.docs.map(d => ({ id: d.id, ...d.data() })));
  escuchar(query(collection(db, 'avisos'), where('estado', 'in', ['enviado', 'descartado'])), s => S.hechos = s.docs.map(d => ({ id: d.id, ...d.data() })));
  unsubs.push(onSnapshot(query(collection(db, 'cobros'), where('fecha', '>=', hoyISO().slice(0, 7) + '-01')), s => { S.cobros = s.docs.map(d => ({ id: d.id, ...d.data() })); pintar(); }, () => {}));
  escuchar(query(collection(db, 'config'), where('tipo', '==', 'presupuesto')), s => S.presup = s.docs.map(d => ({ id: d.id.replace(/^pres_/, ''), ...d.data() })));
  escuchar(query(collection(db, 'config'), where('tipo', '==', 'pendiente')), s => S.pend = s.docs.map(d => ({ id: d.id.replace(/^pend_/, ''), ...d.data() })));
  escuchar(collection(db, 'presupuestos_pub'), s => { S.pub = {}; s.docs.forEach(d => S.pub[d.id] = d.data()); });
  unsubs.push(onSnapshot(doc(db, 'config', 'presCat'), s => { S.presCat = s.exists() ? { mo: [], mat: [], ...s.data() } : { mo: [], mat: [] }; }, () => {}));
  const mes = hoyISO().slice(0, 7) + '-01';
  escuchar(query(collection(db, 'movimientos'), where('fecha', '>=', mes)), s => S.movs = s.docs.map(d => ({ id: d.id, ...d.data() })));
  escuchar(doc(db, 'config', 't_' + S.tec.nombre), s => { S.cfg = fusion(DEFAULT_CFG, s.exists() ? s.data() : {}); aplicarApariencia(); });
  escuchar(doc(db, 'config', 'respaldo_completo'), s => { S.ultResp = s.exists() ? (s.data().fecha || '') : ''; S.ultTs = s.exists() ? (s.data().ts || 0) : 0; S.respOculto = s.exists() ? (s.data().ocultoHasta || '') : ''; S.ultRespOk = true; });
  escuchar(doc(db, 'config', 'items'), s => { const d = s.exists() ? { ...s.data() } : {}; S.frases = d._frases || {}; delete d._frases; S.items = { ...ITEMS, ...d }; });
}
function fusion(base, extra) { const o = JSON.parse(JSON.stringify(base)); for (const k in extra) { if (k === 'textos') o.textos = { ...o.textos, ...extra.textos }; else o[k] = extra[k]; } return o; }
const guardarCfg = patch => { Object.assign(S.cfg, patch); if (patch.textos) S.cfg.textos = { ...S.cfg.textos, ...patch.textos }; setDoc(doc(db, 'config', 't_' + S.tec.nombre), patch, { merge: true }); aplicarApariencia(); };

// ---------- ayudas ----------
const ir = (vista, p = {}, sinHist) => { S.vista = vista; S.p = p; S.msg = ''; if (!sinHist) { try { history.pushState({ vista, p: JSON.parse(JSON.stringify(p)) }, ''); } catch (_) {} } pintar(); window.scrollTo(0, 0); };
try { history.replaceState({ vista: 'inicio', p: {} }, ''); } catch (_) {}
window.addEventListener('popstate', ev => { const st = ev.state || { vista: 'inicio', p: {} }; ir(st.vista, st.p || {}, true); if (st.vista === 'equipo' && st.p && st.p.id) cargarSvcs(st.p.id); });
const clienteDe = e => S.clientes.find(c => c.id === e.clienteId);
const tecsEq = e => e.tecnicos && e.tecnicos.length ? e.tecnicos : [e.tecnicoAlta];
const esMio = e => S.filtro === 'todos' || tecsEq(e).includes(S.tec.nombre);
const equiposDe = cid => S.equipos.filter(e => e.clienteId === cid);
const ayuda = t => '<details class="ayuda"><summary aria-label="Explicación">?</summary><p>' + esc(t) + '</p></details>';
function claveNueva() {
  const usadas = new Set(S.equipos.map(e => normClave(e.id)));
  for (let i = 0; i < 200; i++) {
    let k = S.tec.letra; const a = crypto.getRandomValues(new Uint8Array(5));
    for (const b of a) k += ALFABETO[b % ALFABETO.length];
    if (!usadas.has(k)) return k;
  }
  throw new Error('No se pudo generar la clave');
}
const eqAv = a => eqDe({ tipo: a.equipo, otroNombre: a.equipoNombre });
const tecDe = nombre => POR_NOMBRE[nombre] || S.tec;
function vars(a, extra = {}) {
  const t = tecDe(a.tecnico);
  const eq = eqAv(a);
  return { nombre: primerNombre(a.cliente), equipo: eq.art, deEquipo: eq.art.startsWith('el ') ? 'del ' + eq.art.slice(3) : 'de ' + eq.art, tecnico: t.nombre, clave: fmtClave(a.clave), link: FICHA_URL + '#' + normClave(a.clave), contacto: S.cfg.contactoLink ? '\nGuardá mi contacto: ' + t.vcf : '', ...extra };
}
const textoAviso = a => relleno(S.cfg.textos[({ d5: 'd5', resena: 'resena', mant: 'mant', seg: 'seguimiento' })[a.tipo]], vars(a));
const ETIQ = { d5: 'Seguimiento', resena: 'Pedir reseña', mant: 'Mantenimiento', seg: 'Seguimiento' };
const activo = a => ({ d5: S.cfg.seguimiento5, resena: S.cfg.resena, mant: S.cfg.mantAvisos, seg: S.cfg.mantAvisos })[a.tipo] !== false;
const miosONo = a => S.filtro === 'todos' || a.tecnico === S.tec.nombre;

// ---------- pintar ----------
let pend = 0;
function pintar() { if (pend) return; pend = requestAnimationFrame(() => { pend = 0; dibujar(); }); }
function dibujar() {
  if (!S.tec) return;
  const activa = ['cliente', 'compConjunto', 'nuevoCliente', 'clientes'].includes(S.vista) ? 'clientes' : ['equipo', 'equipos', 'nuevoService', 'clave'].includes(S.vista) ? (S.vista === 'equipos' ? 'inicio' : 'clientes') : S.vista === 'presupuesto' ? 'presupuestos' : S.vista === 'pendEdit' ? 'pendientes' : S.vista;
  document.querySelectorAll('#rail [data-nav], #menuPanel [data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === activa));
  $('off').hidden = navigator.onLine;
  const V = { sensores: vSensores, codigos: vCodigos, seguridad: vSeguridad, inicio: vInicio, clientes: vClientes, cliente: vCliente, compConjunto: vCompConjunto, nuevoCliente: vNuevoCliente, equipo: vEquipo, nuevoService: vNuevoService, clave: vClave, mant: vMant, cobros: vCobros, presupuestos: vPresupuestos, presupuesto: vPresupuesto, pendientes: vPendientes, pendEdit: vPendEdit, stickers: vStickers, enviados: vEnviados, equipos: vEquipos, config: vConfig, info: vInfo };
  marcarMenu();
  if (['sensores', 'codigos'].includes(S.vista) && $('app').dataset.v === S.vista && !S.msg && !S.hcF) return; // no borrar lo que se está escribiendo
  S.hcF = false;
  $('app').dataset.v = S.vista;
  $('app').innerHTML = (S.msg ? '<div class="aviso">' + esc(S.msg) + '</div>' : '') + (V[S.vista] || vInicio)();
  if (S.vista === 'nuevoService') actualizarDetalle();
}
window.addEventListener('online', pintar); window.addEventListener('offline', pintar);

const _f = 0;
const filtroHTML = () => '<div class="filtro"><button data-acc="filtro" data-v="mine" class="' + (S.filtro === 'mine' ? 'sel' : '') + '">' + S.tec.nombre + '</button><button data-acc="filtro" data-v="todos" class="' + (S.filtro === 'todos' ? 'sel' : '') + '">Todos</button></div>';

function respDias() { if (!S.ultRespOk) return -1; if (!S.ultResp) return 9999; return Math.round((new Date(hoyISO() + 'T12:00:00') - new Date(S.ultResp + 'T12:00:00')) / 86400000); }
function cuandoResp(t) { return new Date(t).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' }) + ' hs'; }
function respAviso() { const d = respDias(); if (S.respOculto && hoyISO() < S.respOculto) return ''; return d >= 15 ? '<div class="card"><h2>Respaldo completo</h2><small>' + (d >= 9999 ? 'Todavía no hiciste ninguno.' : 'Hace ' + d + ' días que no hacés uno (último: ' + (S.ultTs ? cuandoResp(S.ultTs) : fechaCorta(S.ultResp)) + ').') + '</small><div class="atajos"><button class="prim" data-nav="config">Hacerlo ahora</button><button class="chico sec" data-acc="respQuitar">Quitar</button></div></div>' : ''; }
function respPres() {
  const l = S.presup.map(x => ({ x, u: S.pub[x.id] })).filter(o => o.u && o.u.respuestaTs > (o.u.leidoTs || 0) && (S.filtro === 'todos' || o.x.tecnico === S.tec.nombre)).sort((a, b) => b.u.respuestaTs - a.u.respuestaTs);
  return l.length ? '<div class="card"><h2>Respuestas de presupuestos</h2>' + l.map(o => '<div class="fila clic" data-acc="abrirPres" data-id="' + o.x.id + '"><div><b>' + esc(o.x.cliente && o.x.cliente.nombre || 'Sin nombre') + '</b><br><small>' + (o.u.estado === 'aceptado' ? '✅ Aceptó' : '🤔 Lo está pensando') + ' · ' + esc(o.x.numero) + ' · ' + fechaCorta(new Date(o.u.respuestaTs).toISOString().slice(0, 10)) + '</small></div><span><button class="chico sec" data-acc="presLeido" data-id="' + o.x.id + '">Quitar</button></span></div>').join('') + '</div>' : '';
}
function vInicio() {
  const hoy = hoyISO();
  const av = S.avisos.filter(a => activo(a) && miosONo(a)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const vencen = av.filter(a => a.fecha <= hoy), allProx = av.filter(a => a.fecha > hoy), E = S.exp || {}, prox = E.p ? allProx : allProx.slice(0, 3), masProx = allProx.length - 3;
  const MAXH = 4, mas = (n, k) => (E[k] ? '<button class="lnk masb" data-acc="verMas" data-k="' + k + '">Ver menos</button>' : n > 0 ? '<button class="lnk masb" data-acc="verMas" data-k="' + k + '">+ ' + n + ' más · tocá para ver todos</button>' : '');
  const movs = S.movs.filter(m => S.filtro === 'todos' || m.tecnico === S.tec.nombre);
  const fila = a => '<div class="fila"><div><b>' + esc(a.cliente) + '</b> · ' + esc(eqAv(a).nombre) + '<br><small>' + ETIQ[a.tipo] + (a.fecha < hoy ? ' · atrasado desde ' + fechaCorta(a.fecha) : a.fecha > hoy ? ' · para el ' + fechaCorta(a.fecha) : ' · hoy') + (S.filtro === 'todos' ? ' · ' + esc(a.tecnico) : '') + '</small></div><div class="bts"><button class="prim" data-acc="enviarAviso" data-id="' + a.id + '">Enviar</button><button class="sec" data-acc="noMandar" data-id="' + a.id + '">No mandar</button></div></div>';
  const sig = vencen[0];
  return '<div class="top"><h1>Inicio</h1>' + filtroHTML() + '</div>' +
    (sig ? '<div class="card tanda"><small>Siguiente aviso (quedan ' + vencen.length + ')</small><h2>' + esc(sig.cliente) + ' · ' + esc(eqAv(sig).nombre) + '</h2><p>' + ETIQ[sig.tipo] + '</p><button class="prim grande" data-acc="enviarAviso" data-id="' + sig.id + '">Enviar por WhatsApp</button><button class="sec" data-acc="noMandar" data-id="' + sig.id + '">No mandar</button></div>' : '') +
    '<div class="card"><h2>Para hoy</h2>' + (vencen.length ? (E.h ? vencen : vencen.slice(0, MAXH)).map(fila).join('') + mas(vencen.length - MAXH, 'h') : '<p class="vacio">Nada para hoy.</p>') + '</div>' +
    '<div class="atajos"><button class="prim" data-nav="clientes">+ Service</button><button class="sec" data-nav="equipos">Equipos</button><button class="sec" data-acc="irEnviados">Enviados</button><button class="sec" data-acc="irCobros">Cobros</button></div>' +
    '<div class="tarjetas chicas"><div class="tj"><b>' + movs.length + '</b><span>Services del mes</span></div><div class="tj"><b>' + vencen.length + '</b><span>Para hoy</span></div><div class="tj"><b>' + S.clientes.filter(c => { const eq = equiposDe(c.id); return !eq.length || eq.some(esMio); }).length + '</b><span>Clientes</span></div><div class="tj"><b>' + S.equipos.filter(esMio).length + '</b><span>Equipos</span></div></div>' +
    respAviso() +
    respPres() +
    (prox.length ? '<div class="card"><h2>Próximos</h2>' + prox.map(fila).join('') + mas(masProx, 'p') + '</div>' : '');
}

function vStickers() {
  return '<div class="top"><h1>Stickers</h1></div><p><small>Hoja A3, 16 stickers. Pellizcá para acercar y revisar.</small></p><div class="stv"><img src="stickers-hoja-A3.png?v=1" alt="Hoja de stickers"></div><button class="prim grande" data-acc="stickersPdf">Imprimir o enviar</button><button class="sec grande" data-acc="atras">Volver</button>';
}

function vCobros() {
  const l = S.cobros.filter(x => S.filtro === 'todos' || x.tecnico === S.tec.nombre).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const tot = l.reduce((t, x) => t + (+x.monto || 0), 0), $$ = n => '$' + Math.round(n).toLocaleString('es-AR');
  return '<div class="top"><h1>Cobros del mes</h1>' + filtroHTML() + '</div><div class="card"><small>Total anotado este mes</small><div class="key" style="font-size:1.8rem;letter-spacing:0">' + $$(tot) + '</div><small>Es solo un recordatorio tuyo: el cliente no lo ve.</small></div><div class="card">' +
    (l.length ? l.map(x => '<div class="fila"><div><b>' + esc(x.cliente) + '</b> · ' + esc(eqAv(x).nombre) + '<br><small>' + fechaCorta(x.fecha) + ' · ' + esc(x.tecnico) + (x.nota ? ' · ' + esc(x.nota) : '') + '</small></div><div class="bts"><b>' + $$(x.monto) + '</b><button class="sec chico" data-acc="borrarCobro" data-id="' + x.id + '">Borrar</button></div></div>').join('') : '<p class="vacio">Todavía no anotaste cobros este mes.</p>') + '</div>';
}

function vEnviados() {
  const l = S.hechos.filter(a => S.filtro === 'todos' || a.tecnico === S.tec.nombre).sort((a, b) => (b.enviadoTs || 0) - (a.enviadoTs || 0) || (b.enviado || '').localeCompare(a.enviado || '')).slice(0, 60);
  const hora = a => a.enviadoTs ? new Date(a.enviadoTs).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '';
  return '<div class="top"><h1>Mensajes</h1>' + filtroHTML() + '</div><small>"Enviado" quiere decir que tocaste Enviar y se abrió WhatsApp. Si no llegaste a mandarlo, tocá "Volver a pendiente".</small><div class="card">' +
    (l.length ? l.map(a => '<div class="fila"><div><b>' + esc(a.cliente) + '</b> · ' + esc(eqAv(a).nombre) + '<br><small>' + ETIQ[a.tipo] + ' · era para el ' + fechaCorta(a.fecha) + '<br>' + (a.estado === 'enviado' ? '✓ Enviado' : 'No mandado') + ' el ' + fechaCorta(a.enviado) + ' ' + hora(a) + (S.filtro === 'todos' ? ' · ' + esc(a.tecnico) : '') + '</small></div><div class="bts"><button class="sec" data-acc="volverPend" data-id="' + a.id + '">Volver a pendiente</button><button class="x" aria-label="Eliminar" data-acc="borrarAviso" data-id="' + a.id + '">×</button></div></div>').join('') : '<p class="vacio">Todavía no enviaste ningún mensaje.</p>') + '</div>';
}

function vClientes() {
  const q = S.q.toLowerCase();
  const claves = c => equiposDe(c.id).map(e => e.id).join(' ');
  const mio = c => { const eq = equiposDe(c.id); return !eq.length || eq.some(esMio); };
  const l = S.clientes.filter(c => q ? [c.nombre, c.telefono, c.direccion, claves(c)].join(' ').toLowerCase().includes(q) : mio(c)).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')).slice(0, 60);
  return '<div class="top"><h1>Clientes</h1>' + filtroHTML() + '</div><input id="buscar" placeholder="Buscar por nombre, teléfono, dirección o clave" value="' + esc(S.q) + '" autocomplete="off"><button class="prim grande" data-acc="irNuevoCliente">+ Nuevo cliente</button>' +
    '<div class="card">' + (l.length ? l.map(c => '<div class="fila clic" data-acc="abrirCliente" data-id="' + c.id + '"><div><b>' + esc(c.nombre) + '</b><br><small>' + equiposDe(c.id).map(e => esc(eqDe(e).nombre)).join(', ') + (c.direccion ? ' · ' + esc(c.direccion) : '') + '</small></div><span>›</span></div>').join('') : '<p class="vacio">Sin resultados.</p>') + '</div>';
}

function equipoForm(pref = '', e = {}) {
  return '<label>Electrodoméstico *</label><div class="botones" id="eqbtns">' + EQUIPOS.map(x => '<button type="button" data-acc="pickEq" data-v="' + x.id + '" class="eqb ' + (e.tipo === x.id ? 'sel' : '') + '">' + x.nombre + '</button>').join('') + '</div>' +
    '<div id="otroBox"' + (e.tipo === 'otro' || pickEq === 'otro' ? '' : ' hidden') + '><label>¿Qué equipo es? *</label><input id="otroNombre" placeholder="Ej: anafe, ventilador de techo" autocomplete="off" value="' + esc(e.otroNombre) + '"></div>' +
    '<div class="etq"><button type="button" class="sec" data-acc="etqFoto">📷 Foto de la etiqueta (completa marca, modelo y serie)</button><input type="file" id="fotoEtq" accept="image/*" hidden><div id="etqEst"></div></div>' +
    '<div class="dos"><div><label>Marca</label><input id="marca" value="' + esc(e.marca) + '"></div><div><label>Modelo</label><input id="modelo" value="' + esc(e.modelo) + '"></div></div><label>N° de serie</label><input id="serie" value="' + esc(e.serie) + '">';
}
function vNuevoCliente() {
  const c = S.p.cliente, pre = S.p.pre || {};
  return '<div class="top"><h1>' + (c ? 'Agregar equipo' : 'Nuevo cliente') + '</h1></div><div class="card">' +
    (c ? '<p><b>' + esc(c.nombre) + '</b></p>' : '<label>Nombre *</label><input id="nombre" autocomplete="off" value="' + esc(pre.nombre || '') + '"><label>Teléfono *</label><input id="tel" type="tel" placeholder="Pegá el número como lo tengas" autocomplete="off" value="' + esc(pre.tel || '') + '"><label>Dirección</label><input id="dir" autocomplete="off" value="' + esc(pre.dir || '') + '">') +
    equipoForm() + '<p class="err" id="err"></p><button class="prim grande" data-acc="crearCliente">' + (c ? 'Crear equipo y clave' : 'Crear cliente y clave') + '</button><button class="sec" data-acc="atras">Cancelar</button></div>';
}

function vCliente() {
  const c = S.clientes.find(x => x.id === S.p.id); if (!c) return '<p class="vacio">Cliente no encontrado.</p>';
  const eqs = equiposDe(c.id);
  return '<div class="top"><h1>' + esc(c.nombre) + '</h1></div><div class="card"><label>Nombre</label><input id="c_nombre" value="' + esc(c.nombre) + '"><label>Teléfono</label><input id="c_tel" type="tel" value="' + esc(verTel(c.telefono)) + '"><label>Dirección</label><div style="display:flex;gap:8px;align-items:center"><input id="c_dir" style="flex:1" value="' + esc(c.direccion) + '">' + mapaBtn(c.direccion) + '</div><p class="err" id="err"></p><button class="prim" data-acc="guardarCliente" data-id="' + c.id + '">Guardar datos</button></div>' +
    '<div class="card"><h2>Equipos</h2>' + (eqs.length ? eqs.map(e => '<div class="fila clic" data-acc="abrirEquipo" data-id="' + e.id + '"><div><b>' + esc(eqDe(e).nombre) + ' ' + esc(e.marca) + '</b>' + (e.baja ? ' <span class="chip">Dado de baja</span>' : '') + '<br><small>Clave ' + fmtClave(e.id) + (e.ultimaFecha ? ' · último service ' + fechaCorta(e.ultimaFecha) + ' (' + esc(e.ultimoTecnico) + ')' : '') + '</small></div><span>›</span></div>').join('') : '<p class="vacio">Sin equipos.</p>') + '<button class="sec" data-acc="irAgregarEquipo" data-id="' + c.id + '">+ Agregar otro equipo</button></div>' + (eqs.length ? '<div class="card"><h2>Comprobante</h2><p><small>Para juntar varios services (de distintos equipos) en un solo comprobante.</small></p><button class="sec" data-acc="cjAbrir" data-id="' + c.id + '">Comprobante de varios services</button></div>' : '') + '<button class="sec chico" data-acc="borrarCliente" data-id="' + c.id + '">Borrar cliente</button>';
}

async function cargarSvcs(clave) {
  S.svcs = [];
  try { const s = await getDocs(collection(db, 'equipos', clave, 'services')); S.svcs = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.fecha.localeCompare(a.fecha)); } catch (e) { S.msg = 'No se pudo leer el historial: ' + e.code; }
  S.cobrosEq = {};
  try { const c = await getDocs(query(collection(db, 'cobros'), where('clave', '==', clave))); c.docs.forEach(d => S.cobrosEq[d.id] = d.data()); } catch (_) {}
  pintar();
}
function mapaUrl(d) { d = String(d || '').trim(); if (!/caba|capital|buenos aires|provincia|bs\.? ?as/i.test(d)) d += ', CABA, Argentina'; return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(d); }
function mapaBtn(d, chico) { if (!String(d || '').trim()) return ''; return '<a href="' + esc(mapaUrl(d)) + '" target="_blank" rel="noopener" title="Abrir en Google Maps" aria-label="Abrir en Google Maps" style="text-decoration:none;font-size:' + (chico ? '18px' : '26px') + ';line-height:1">📍</a>'; }
function vEquipo() {
  const e = S.equipos.find(x => x.id === S.p.id); if (!e) return '<p class="vacio">Equipo no encontrado.</p>';
  const c = clienteDe(e), eq = eqDe(e);
  const m = e.mantenimiento || { tipo: 'ninguno' };
  return '<div class="top"><h1>' + esc(eq.nombre) + ' ' + esc(e.marca) + '</h1><small>' + (c ? esc(c.nombre) + (c.direccion ? ' · ' + esc(c.direccion) + ' ' + mapaBtn(c.direccion, 1) : '') : '') + '</small></div>' +
    '<div class="card clave" data-acc="menuClave" data-id="' + e.id + '"><small>Clave del equipo (tocá para reenviar o copiar)</small><div class="key">' + fmtClave(e.id) + '</div></div>' +
    (S.p.menu ? '<div class="card"><button class="prim" data-acc="enviarFicha" data-id="' + e.id + '">Reenviar por WhatsApp</button><button class="sec" data-acc="copiarClave" data-id="' + e.id + '">Copiar clave</button></div>' : '') +
    (e.baja ? '<div class="card baja"><b>Dado de baja por el cliente</b><p>Los avisos están frenados.</p><button class="sec" data-acc="reactivar" data-id="' + e.id + '">Reactivar equipo</button></div>' : '') +
    '<button class="prim grande" data-acc="nuevoService" data-id="' + e.id + '">+ Nuevo service</button>' +
    '<div class="card"><button class="sec" data-acc="enviarFicha" data-id="' + e.id + '">Enviar clave / ficha por WhatsApp</button></div>' +
    '<div class="card"><h2>Mantenimiento</h2><div class="botones">' + ['ninguno', 'seguimiento', 'mantenimiento'].map(t => '<button data-acc="setMant" data-id="' + e.id + '" data-v="' + t + '" class="' + (m.tipo === t ? 'sel' : '') + '">' + t[0].toUpperCase() + t.slice(1) + '</button>').join('') + '</div>' + (m.fecha ? '<small>Próximo aviso: ' + fechaCorta(m.fecha) + '</small>' : '') + '</div>' +
    '<div class="card"><h2>Historial</h2>' + (S.svcs.length ? S.svcs.map(s => '<div class="svc"><button class="sec chico" style="float:right;margin:0 0 4px 8px" data-acc="editarService" data-id="' + s.id + '">✎ Editar</button><b>' + fechaCorta(s.fecha) + '</b> · ' + esc(s.tecnico) + (s.editadoEn ? ' <small>(editado)</small>' : '') + '<br>' + (s.items && s.items.length ? '<small>Ítems: ' + esc(fnc(s.items.join(', '))) + '</small><br>' : '') + esc(fnc(s.detalle) || '') + (s.motivo ? '<br><small>Motivo: ' + esc(s.motivo) + '</small>' : '') + fotosHTML(s.fotos) + (S.cobrosEq[s.id] ? '<br><small class="priv">Cobrado $' + S.cobrosEq[s.id].monto + (S.cobrosEq[s.id].nota ? ' · ' + esc(S.cobrosEq[s.id].nota) : '') + ' (solo técnicos)</small>' : '<br><button class="sec chico" data-acc="anotarCobro" data-id="' + s.id + '" data-clave="' + e.id + '">Anotar cobro</button>') + '<br><button class="sec chico gris" data-acc="comprobante" data-id="' + s.id + '" data-precio="0">Comprobante</button> <button class="sec chico gris" data-acc="comprobante" data-id="' + s.id + '" data-precio="1">Comprobante con precio</button><br><small>Garantía ' + s.garantiaDias + ' días (vence ' + fechaCorta(addDias(s.fecha, +s.garantiaDias || 0)) + ')</small></div>').join('') : '<p class="vacio">Todavía no hay services.</p>') + (equiposDe(e.clienteId).length > 1 ? '<button class="sec chico" data-acc="cjAbrir" data-id="' + e.clienteId + '">Comprobante junto con otros equipos de este cliente</button>' : '') + '</div>' +
    (!e.baja ? '<button class="sec chico" data-acc="baja" data-id="' + e.id + '">Dar de baja el equipo</button> ' : '') + '<button class="sec chico" data-acc="borrarEquipo" data-id="' + e.id + '">Borrar equipo</button>';
}

const fotosHTML = l => l && l.length ? '<div class="fotos">' + l.map(u => '<img src="' + u + '" alt="Foto del service" data-foto="1">').join('') + '</div>' : '';
async function achicarFoto(file) {
  // sin blob: (la política de seguridad no lo permite): createImageBitmap o, si no existe, FileReader -> data:
  let im, w, h;
  if (window.createImageBitmap) { try { im = await createImageBitmap(file); w = im.width; h = im.height; } catch (_) { im = null; } }
  if (!im) {
    const url = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(new Error('leer')); r.readAsDataURL(file); });
    im = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('foto')); i.src = url; });
    w = im.naturalWidth || im.width; h = im.naturalHeight || im.height;
  }
  const tam = (max, q) => { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
  let d = tam(900, 0.6); if (d.length > 110000) d = tam(720, 0.5); if (d.length > 110000) d = tam(600, 0.42);
  if (im.close) im.close();
  return d;
}
function vNuevoService() {
  const e = S.equipos.find(x => x.id === S.p.id); if (!e) return '';
  const f = S.p.form, c = S.cfg, ed = !!S.p.editId, abierto = S.p.masOpc != null ? S.p.masOpc : ed;
  return '<div class="top"><h1>' + (ed ? 'Editar service' : 'Nuevo service') + '</h1><small>Clave ' + fmtClave(e.id) + '</small></div><div class="card">' +
    '<div class="fila"><div><b>' + esc(eqDe(e).nombre) + ' ' + esc(e.marca) + ' ' + esc(e.modelo) + '</b><br><small>' + (ed ? 'Estás corrigiendo un service ya guardado. Los avisos ya creados no se tocan, salvo que cambies la fecha.' : 'Este service se carga en este equipo. Si es otro equipo, creá uno nuevo desde el cliente.') + '</small></div></div>' +
    '<label>Qué se hizo</label><div class="botones">' + (S.items[f.equipo] || []).concat(f.items.filter(i => i !== 'Otro' && !(S.items[f.equipo] || []).includes(i)), ['Otro']).map(i => '<button type="button" data-acc="svcItem" data-v="' + esc(i) + '" class="itb ' + (f.items.includes(i) ? 'sel' : '') + '">' + (f.items.includes(i) ? '✓ ' : '') + esc(i) + '</button>').join('') + '</div>' +
    '<label>Cobrado (solo para vos, el cliente no lo ve) ' + ayuda('Anotá lo que cobraste como recordatorio. No aparece en la ficha del cliente. Después lo ves todo junto en Mantenimiento > Cobros, desde Inicio.') + '</label><div class="dos"><span class="nm"><input id="cobro" type="number" inputmode="decimal" placeholder="$ monto" value="' + esc(f.cobro) + '"><b id="cfmt" class="pfmt">' + (+f.cobro ? $$(f.cobro) : '') + '</b></span><input id="cobroNota" placeholder="Nota (ej: efectivo, debe)" value="' + esc(f.cobroNota) + '"></div>' +
    '<button type="button" class="sec masb" data-acc="svcMas">' + (abierto ? 'Menos opciones' : 'Más opciones: detalle, fecha, garantía, fotos y avisos') + '</button><div id="masOpc"' + (abierto ? '' : ' hidden') + '>' +
    '<label>Detalle</label><textarea id="detalle" rows="3">' + esc(f.detalle) + '</textarea>' +
    '<label>Motivo / falla</label><input id="motivo" value="' + esc(f.motivo) + '" placeholder="Ej: el horno no prendía">' +
    '<div class="dos"><div><label>Garantía (días)</label><input id="gar" type="number" value="' + f.garantia + '"></div><div><label>Fecha</label><input id="fecha" type="date" value="' + f.fecha + '"></div></div>' +
    (ed ? '' : '<label>Mantenimiento ' + ayuda('Ninguno: no se avisa. Seguimiento: un aviso corto para preguntar cómo anda. Mantenimiento: aviso para volver a hacer el service (aires, lavarropas con abono, etc.).') + '</label><div class="botones">' + ['ninguno', 'seguimiento', 'mantenimiento'].map(t => '<button type="button" data-acc="svcMant" data-v="' + t + '" class="' + (f.mant === t ? 'sel' : '') + '">' + t[0].toUpperCase() + t.slice(1) + '</button>').join('') + '</div>' +
    (f.mant === 'mantenimiento' ? '<label>Avisar dentro de</label><div class="botones">' + [3, 6, 12].map(m => '<button type="button" data-acc="svcMeses" data-v="' + m + '" class="' + (f.meses === m ? 'sel' : '') + '">' + m + ' meses</button>').join('') + '</div>' : '') +
    '<label>Reseña ' + ayuda('Sí: a los ' + c.resenaDias + ' días te aparece el aviso para pedir la reseña de Google. No: no se crea ningún aviso.') + '</label><div class="botones"><button type="button" data-acc="svcResena" data-v="1" class="' + (f.resena ? 'sel' : '') + '">Sí</button><button type="button" data-acc="svcResena" data-v="0" class="' + (!f.resena ? 'sel' : '') + '">No</button></div>') +
    '<label>Fotos (opcional, hasta 3) ' + ayuda('Se achican solas para que pesen poco. El cliente las ve en su ficha. Usalas solo cuando haga falta (por ejemplo, si el cliente las pide).') + '</label>' + (f.fotos && f.fotos.length ? '<div class="fotos">' + f.fotos.map((u, i) => '<span class="fq"><img src="' + u + '" alt=""><button type="button" class="x" aria-label="Quitar foto" data-acc="fotoDel" data-i="' + i + '">×</button></span>').join('') + '</div>' : '') +
    '<p class="fest" id="fotoSt">' + esc(f.fotoMsg || ((f.fotos || []).length ? '✓ ' + f.fotos.length + (f.fotos.length === 1 ? ' foto lista' : ' fotos listas') + ' (máximo 3)' : 'Todavía no agregaste fotos.')) + '</p>' +
    ((f.fotos || []).length < 3 ? '<div class="botones"><label class="btn sec fbt">📷 Sacar foto<input id="fotoCam" class="fin" type="file" accept="image/*" capture="environment"></label><label class="btn sec fbt">🖼 Galería<input id="fotoGal" class="fin" type="file" accept="image/*" multiple></label></div>' : '') +
    '<label>Realizado por</label><div class="botones">' + Object.values(TECNICOS).map(t => '<button type="button" data-acc="svcTec" data-v="' + t.nombre + '" class="' + (f.tecnico === t.nombre ? 'sel' : '') + '">' + t.nombre + '</button>').join('') + '</div>' +
    '</div>' +
    '<p class="err" id="err"></p><button class="prim grande" data-acc="guardarService">' + (ed ? 'Guardar cambios' : 'Guardar service') + '</button><button class="sec" data-acc="atras">Cancelar</button></div>';
}
const fraseDe = (eq, i) => { const k = eq + ':' + String(i).toLowerCase(), b = String(i).toLowerCase(); return (S.frases && S.frases[k]) || FRASES[k] || FRASES[b] || ''; };
function actualizarDetalle() {
  const f = S.p.form; if (!f || f.detalleEditado) return;
  const e = S.equipos.find(x => x.id === S.p.id), eq = EQ[(e && e.tipo) || f.equipo] || EQ.otro;
  const d = f.items.filter(i => i !== 'Otro').map(i => fraseDe((e && e.tipo) || f.equipo, i) || 'el servicio de ' + i.toLowerCase());
  const t = d.length ? 'En ' + demostrativo(eq.art) + ' se realizó ' + lista(d) + '.' : '';
  f.detalle = t; const el = $('detalle'); if (el) el.value = t;
}

function vClave() {
  const e = S.equipos.find(x => x.id === S.p.id); if (!e) return '';
  return '<div class="top"><h1>' + (S.p.listo || 'Equipo creado') + '</h1></div><div class="card clave"><small>Escribí esta clave a mano en el sticker</small><div class="key grande">' + fmtClave(e.id) + '</div></div>' +
    (S.cfg.fichaMsg ? '<button class="prim grande" data-acc="enviarFicha" data-id="' + e.id + '">Enviar ficha por WhatsApp</button>' : '') +
    (S.p.listo ? '' : '<button class="sec" data-acc="nuevoService" data-id="' + e.id + '">Cargar el primer service</button>') + '<button class="sec" data-acc="abrirEquipo" data-id="' + e.id + '">Ver el equipo</button>';
}

function vMant() {
  const hoy = hoyISO();
  const av = S.avisos.filter(a => activo(a) && miosONo(a)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const fila = a => '<div class="fila"><div><b>' + esc(a.cliente) + '</b> · ' + esc(eqAv(a).nombre) + '<br><small>' + (a.fecha < hoy ? 'atrasado desde ' + fechaCorta(a.fecha) : a.fecha > hoy ? 'para el ' + fechaCorta(a.fecha) : 'hoy') + (S.filtro === 'todos' ? ' · ' + esc(a.tecnico) : '') + '</small></div><div class="bts"><button class="prim" data-acc="enviarAviso" data-id="' + a.id + '">Enviar</button><button class="sec" data-acc="noMandar" data-id="' + a.id + '">No mandar</button></div></div>';
  const grupo = (tit, tipos) => { const l = av.filter(a => tipos.includes(a.tipo)), h = l.filter(a => a.fecha <= hoy).length; return '<div class="card"><h2>' + tit + '</h2><small>' + (h ? '<b>' + h + ' para hoy</b>' : 'Nada para hoy') + (l.length > h ? ' · ' + (l.length - h) + ' más adelante' : '') + '</small>' + (l.length ? l.map(fila).join('') : '<p class="vacio">Sin mensajes.</p>') + '</div>'; };
  return '<div class="top"><h1>Mensajes</h1>' + filtroHTML() + '</div>' + grupo('Mensaje de los 5 días', ['d5']) + grupo('Reseña', ['resena']) + grupo('Seguimiento y mantenimiento', ['mant', 'seg']);
}

function vEquipos() {
  const q = S.q.toLowerCase();
  const l = S.equipos.filter(e => { const c = clienteDe(e) || {}; return (q || esMio(e)) && (!q || [e.id, c.nombre, c.telefono, c.direccion, e.marca, e.modelo, e.tipo].join(' ').toLowerCase().includes(q)); }).sort((a, b) => (b.creado || '').localeCompare(a.creado || '')).slice(0, 80);
  return '<div class="top"><h1>Equipos</h1>' + filtroHTML() + '</div><input id="buscar" placeholder="Buscar por clave, cliente, marca…" value="' + esc(S.q) + '" autocomplete="off"><button class="sec" data-acc="excel">Pasar a Excel</button>' +
    '<div class="card">' + (l.length ? l.map(e => { const c = clienteDe(e) || {}; return '<div class="fila clic" data-acc="abrirEquipo" data-id="' + e.id + '"><div><b>' + fmtClave(e.id) + '</b> · ' + esc(eqDe(e).nombre) + ' ' + esc(e.marca) + '<br><small>' + esc(c.nombre) + (e.baja ? ' · dado de baja' : '') + '</small></div><span>›</span></div>'; }).join('') : '<p class="vacio">Sin resultados.</p>') + '</div>';
}

function vConfig() {
  const c = S.cfg, t = c.textos;
  const fi = (tit, sub, ctrl) => '<div class="fi"><div class="ft"><b>' + tit + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div><div class="fc">' + ctrl + '</div></div>';
  const sw = (k, tit, sub) => fi(tit, sub, '<button class="sw' + (c[k] ? ' on' : '') + '" role="switch" aria-checked="' + !!c[k] + '" aria-label="' + esc(tit) + '" data-acc="sw" data-k="' + k + '" data-v="' + (c[k] ? '0' : '1') + '"><i></i></button>');
  const num = (k, tit, sub, suf) => fi(tit, sub, '<span class="nm"><input type="number" inputmode="numeric" data-cfg="' + k + '" value="' + c[k] + '"><em>' + (suf || '') + '</em></span>');
  const seg = (k, tit, sub, vals) => fi(tit, sub, '<div class="seg">' + vals.map(([v, n]) => '<button data-acc="opt" data-k="' + k + '" data-v="' + v + '" class="' + (c[k] === v ? 'on' : '') + '">' + n + '</button>').join('') + '</div>');
  const grupo = (tit, cuerpo) => '<div class="gt">' + tit + '</div><div class="grupo">' + cuerpo + '</div>';
  const eqSel = S.p.cfgEq || 'lavarropas';
  const colores = [['#c2500a', 'Naranja taller'], ['#0b57d0', 'Azul'], ['#0f766e', 'Verde azulado'], ['#9d174d', 'Fucsia'], ['#4338ca', 'Violeta']];
  const textos = [['ficha', 'Ficha (día 0)'], ['d5', 'Seguimiento'], ['resena', 'Reseña'], ['mant', 'Mantenimiento'], ['seguimiento', 'Seguimiento largo']];
  return '<div class="top"><h1>Configuración</h1></div><small class="sub">Cuenta de ' + esc(S.tec.nombre) + ' · cada técnico tiene la suya</small>' +
    grupo('Avisos',
      sw('fichaMsg', 'Mensaje con la ficha', 'Al cargar un service, ofrece mandar la ficha y la clave por WhatsApp.') +
      sw('seguimiento5', 'Seguimiento', 'Pregunta cómo le fue con la reparación.') +
      (c.seguimiento5 ? num('d5Dias', 'Días para el seguimiento', 'Después del service.', 'días') : '') +
      sw('resena', 'Pedir reseña de Google', 'En cada service podés elegir si se pide o no.') +
      (c.resena ? num('resenaDias', 'Días para la reseña', 'Después del service.', 'días') : '') +
      sw('mantAvisos', 'Avisos de mantenimiento', 'Si lo apagás, no aparecen los avisos de mantenimiento.') +
      sw('contactoLink', 'Link para guardar mi contacto', 'Se suma al mensaje de la ficha para que el cliente te agende.')) +
    grupo('Al cargar un service',
      num('garantia', 'Garantía', 'Se completa sola; la podés cambiar en cada service.', 'días') +
      seg('mantDefault', 'Mantenimiento', 'Lo que viene marcado por defecto.', [['ninguno', 'Ninguno'], ['seguimiento', 'Seguim.'], ['mantenimiento', 'Mant.']])) +
    grupo('Apariencia',
      seg('fondo', 'Fondo', '', [['claro', 'Claro'], ['oscuro', 'Oscuro'], ['auto', 'Auto']]) +
      seg('letra', 'Tamaño de letra', '', [['chica', 'S'], ['normal', 'M'], ['grande', 'L'], ['extra', 'XL']]) +
      fi('Color', '', '<div class="dots">' + colores.map(([v, n]) => '<button class="dot' + (c.color === v ? ' on' : '') + '" style="background:' + v + '" aria-label="' + n + '" data-acc="opt" data-k="color" data-v="' + v + '"></button>').join('') + '</div>') +
      fi('Valores originales', '', '<button class="lnk" data-acc="apOrig">Restaurar</button>')) +
    grupo('Textos de los mensajes',
      '<div class="fi"><small>Podés usar {nombre} {equipo} {tecnico} {clave} {link}</small></div>' +
      textos.map(([k, n]) => '<details class="det"><summary>' + n + '</summary><textarea rows="4" data-txt="' + k + '">' + esc(t[k]) + '</textarea></details>').join('') +
      '<div class="fi"><button class="lnk" data-acc="guardarTextos">Guardar textos</button><button class="lnk gris" data-acc="textosOrig">Volver a los originales</button></div>') +
    grupo('Ítems de cada equipo (comunes para los dos)',
      '<div class="chips">' + EQUIPOS.filter(x => x.id !== 'otro').map(x => '<button data-acc="cfgEq" data-v="' + x.id + '" class="chip2' + (eqSel === x.id ? ' on' : '') + '">' + x.nombre + '</button>').join('') + '</div>' +
      '<div class="items">' + (S.items[eqSel] || []).map((i, n) => '<span class="it">' + esc(i) + '<button aria-label="Subir" data-acc="itemUp" data-n="' + n + '">↑</button><button aria-label="Quitar" data-acc="itemDel" data-n="' + n + '">×</button></span>').join('') + '</div>' +
      '<div class="fi"><input id="nuevoItem" class="mini" placeholder="Nuevo ítem"><button class="lnk" data-acc="itemAdd">Agregar</button></div>') +
    grupo('Texto de cada ítem (para ' + esc((EQ[eqSel] || {}).nombre || eqSel) + ')',
      '<div class="fi"><small>Es lo que se escribe solo en el detalle del service: «En este equipo se realizó …». Lo podés editar. Los que dicen “sin texto” usan una frase genérica hasta que los completes.</small></div>' +
      (S.items[eqSel] || []).map(i => { const f = fraseDe(eqSel, i); return '<details class="det" name="frd"><summary>' + esc(i) + (f ? '' : ' <small style="color:#b45309">· sin texto</small>') + '</summary><textarea rows="3" data-fr="' + esc(i) + '" placeholder="Ej: el cambio de … y se verificó que …">' + esc(f) + '</textarea></details>'; }).join('') +
      '<p id="frMsg" class="vacio"></p><div class="fi"><button class="lnk" data-acc="frasesGuardar">Guardar textos</button><button class="lnk" data-acc="frasesIA">Completar los vacíos con IA</button><button class="lnk gris" data-acc="frasesOrig">Volver a los originales</button></div>') +
    grupo('Menú lateral', cfgMenuHTML()) +
    grupo('Seguridad', fi('Seguridad de la cuenta', '2 pasos, técnicos habilitados y cerrar sesión.', '<button class="lnk" data-acc="irSeg">Abrir</button>')) +
    grupo('Ayuda',
      fi('Cómo funciona cada cosa', '', '<button class="lnk" data-acc="irInfo">Ver info</button>') +
      fi('<span class="lnk" data-acc="irStickers">Stickers hoja A3 ›</span>', '16 por hoja. Tocá el nombre para verlos.', '<button class="lnk" data-acc="stickersPdf">Imprimir o enviar</button>')) +
    (S.tec.nombre === 'Mauricio' ? grupo('Técnicos habilitados (solo dueño)', '<div class="fi"><input id="nuevoTec" class="mini" type="email" placeholder="mail@gmail.com"><button class="lnk" data-acc="addTec">Habilitar</button></div>') : '') +
    '<div class="gt">Abrir WhatsApp con…</div><div class="grupo"><div class="fi col"><small>Para los botones de enviar clave, presupuesto o avisos. Se guarda solo en este celular. Si tenés WhatsApp y WhatsApp Business, elegí cuál abrir o que te pregunte cada vez.</small><div class="botones">' + [['auto', 'Automático'], ['normal', 'WhatsApp'], ['business', 'WhatsApp Business'], ['preguntar', 'Preguntar siempre']].map(([v, n]) => '<button type="button" data-acc="waApp" data-v="' + v + '" class="' + (waApp() === v ? 'sel' : '') + '">' + n + '</button>').join('') + '</div></div></div>' +
    '<div class="gt">Respaldo completo (con fotos)</div><div class="grupo"><div class="fi col"><small>Baja un archivo con todos los clientes, equipos, services y fotos. Guardalo en Drive, iCloud o la compu. Último: ' + (S.ultTs ? cuandoResp(S.ultTs) : S.ultResp ? fechaCorta(S.ultResp) : 'ninguno') + '</small><div id="respEst">' + (window.__resp ? '<p>Respaldo listo (' + window.__resp.n + ' registros, ' + Math.round(window.__resp.blob.size / 1024) + ' KB). Guardalo ahora:</p><button class="prim" data-acc="respaldoGuardar">Guardar / compartir archivo</button>' : '') + '</div><button class="prim" data-acc="respaldoCompleto">Hacer respaldo completo</button></div></div>' +
    '<div class="gt">Aplicación</div><div class="grupo"><div class="fi"><div class="ft"><b>Versión</b><small>' + esc(String(window.__ver || '—')) + '</small></div><button class="prim chico" data-acc="actualizar">Actualizar</button></div></div>' +
    '<button class="lnk salir" data-acc="salir">Cerrar sesión</button>';
}

function vInfo() {
  const it = [['Clave del equipo', 'Es del equipo, no de cada service. Se crea una sola vez, cuando das de alta el equipo. Empieza con la letra del técnico (M o B). Escribila a mano en el sticker.'], ['Enviar la ficha por WhatsApp', 'Abre WhatsApp con el mensaje armado y el link con la clave. Vos solo tocás enviar. Está al crear el equipo, arriba en cada equipo y tocando la clave.'], ['Para hoy', 'En Inicio aparecen los avisos de hoy y los atrasados. Tocás Enviar, se abre WhatsApp, enviás y pasa al siguiente. "No mandar" lo descarta.'], ['Seguimiento y reseña', 'Se crean solos al guardar un service (a los días que configures). En cada service podés poner reseña Sí o No.'], ['Mantenimiento', 'Ninguno, seguimiento o mantenimiento. Arranca en Ninguno. Podés cambiarlo al cargar el service o después, desde el equipo.'], ['Garantía', 'Por defecto 90 días. En cada service podés cambiarla. La ficha del cliente calcula sola el vencimiento.'], ['Sin internet', 'Todo lo que cargues se guarda en el celu y se sube solo cuando vuelve la señal. Si ves el cartel de sin conexión, seguí trabajando normal.'], ['Dos técnicos', 'Cada service dice quién lo hizo. Si lo hicieron los dos, se ponen de acuerdo y lo anota uno solo.'], ['Dado de baja', 'Si el cliente saca un equipo de Mis equipos porque ya no lo tiene, acá figura como dado de baja y se frenan los avisos. Se puede reactivar.'], ['Pasar a Excel', 'En Equipos, baja un archivo con la lista que estés viendo.']];
  return '<div class="top"><h1>Info</h1></div>' + it.map(([t, d]) => '<div class="card"><h2>' + t + '</h2><p>' + d + '</p></div>').join('') + '<button class="sec" data-acc="atras">Volver</button>';
}

// ---------- menú lateral (riel + panel de vidrio) ----------
const IC = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5"/><path d="M12 18v.01"/>',
  pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14c3 0 4.5 2 4.5 5"/>',
  file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/><path d="M9 13h7M9 17h7"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  list: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M9 12h6M9 16h4"/>',
  mach: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="14" r="3.5"/><path d="M8 7h.01M11 7h.01"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10"/><path d="M15 9.5c-.6-1-1.7-1.5-3-1.5-1.6 0-2.8.8-2.8 2s1.2 1.7 2.8 2 2.8.8 2.8 2-1.2 2-2.8 2c-1.3 0-2.5-.5-3-1.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'
};
const svg = k => '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[k] + '</svg>';
const grad = c => 'background:linear-gradient(150deg,' + c[0] + ',' + c[1] + ')';
const MENU = [
  { id: 'clientes', n: 'Clientes', ic: 'users', c: ['#69a8ff', '#2f6df0'], v: 'clientes' },
  { id: 'presupuestos', n: 'Presupuestos', ic: 'file', c: ['#3fdcab', '#0fa57c'], v: 'presupuestos' },
  { id: 'mant', n: 'Mensajes', ic: 'chat', c: ['#ff8a7a', '#e5484d'], v: 'mant' },
  { id: 'pendientes', n: 'Pendientes', ic: 'list', c: ['#8f98ff', '#4f46e5'], v: 'pendientes' },
  { id: 'equipos', n: 'Equipos', ic: 'mach', c: ['#9fb0c4', '#5d6b7e'], v: 'equipos' },
  { id: 'cobros', n: 'Cobros', ic: 'coin', c: ['#86e05f', '#37a312'], v: 'cobros' },
  { id: 'codigos', n: 'Códigos de error', ic: 'warn', c: ['#ffb62e', '#f08400'], v: 'codigos' },
  { id: 'sensores', n: 'Sensores', ic: 'pulse', c: ['#3fdcd0', '#0f9d9a'], v: 'sensores' },
  { id: 'seguridad', n: 'Seguridad', ic: 'lock', c: ['#5b6676', '#1f2937'], v: 'seguridad' }
];
const MENU_INI = { vis: {}, pin: { clientes: 1, presupuestos: 1, mant: 1, pendientes: 1, codigos: 1, sensores: 1 }, orden: MENU.map(m => m.id) };
let cfgMenu = (() => { try { const c = JSON.parse(localStorage.getItem('cfgMenuBarra2') || 'null'); if (c) return { vis: c.vis || {}, pin: c.pin || MENU_INI.pin, orden: MENU.map(m => m.id).sort((a, b) => ((c.orden || []).indexOf(a) + 1 || 99) - ((c.orden || []).indexOf(b) + 1 || 99)) }; } catch (_) {} return JSON.parse(JSON.stringify(MENU_INI)); })();
const guardarMenu = () => { try { localStorage.setItem('cfgMenuBarra2', JSON.stringify(cfgMenu)); } catch (_) {} };
const menuItems = () => cfgMenu.orden.map(id => MENU.find(m => m.id === id)).filter(m => m && cfgMenu.vis[m.id] !== false);
const bdg = m => m.id === 'mant' ? '<em class="bd" data-badge="mant" hidden></em>' : '';
const fila = (nav, acc, c, ic, n) => '<button class="mrow" ' + (nav ? 'data-nav="' + nav + '"' : 'data-acc="' + acc + '"') + '><span class="ri" style="' + grad(c) + '">' + svg(ic) + '</span><b>' + n + '</b><u>›</u></button>';
function dibujarMenu() {
  const its = menuItems(), fijos = its.filter(m => cfgMenu.pin[m.id]), resto = its.filter(m => !cfgMenu.pin[m.id]);
  $('menuPanel').innerHTML = '<div class="mp-top"><img src="' + esc(NEGOCIO.logo) + '" alt="" width="44" height="44"><div><b>' + esc(NEGOCIO.nombre) + '</b><small>' + (S.tec ? 'Hola, ' + esc(S.tec.nombre) : '') + '</small></div><button class="mp-x" data-mnu="cerrar" aria-label="Cerrar">✕</button></div>' +
    '<div class="mp-card"><div class="mp-grid">' + fijos.map(m => '<button class="tile" data-nav="' + m.v + '"><span class="tl" style="' + grad(m.c) + '">' + svg(m.ic) + '<s class="st">★</s>' + bdg(m) + '</span><b>' + m.n + '</b></button>').join('') + '</div>' +
    '<small class="mp-nota">Los ★ son tus cuadrados. Se cambian en Configuración → Menú lateral.</small></div>' +
    '<div class="mp-sec">Tu trabajo</div><div class="mp-card lista">' +
    fila('inicio', '', ['#69a8ff', '#2f6df0'], 'home', 'Inicio') + fila('nuevo', '', ['#3fdcab', '#0fa57c'], 'plus', 'Nuevo cliente') + fila('', 'nuevoPres', ['#ffb62e', '#f08400'], 'file', 'Nuevo presupuesto') +
    resto.map(m => fila(m.v, '', m.c, m.ic, m.n)).join('') + '</div>' +
    '<div class="mp-sec">Cuenta</div><div class="mp-card lista">' + fila('config', '', ['#8b95a5', '#4b5563'], 'gear', 'Configuración') + '</div>';
  $('menuPanel').hidden = false; $('menuVelo').hidden = false; marcarMenu();
}
function marcarMenu() {
  const n = S.avisos ? S.avisos.filter(a => activo(a) && miosONo(a) && a.fecha <= hoyISO()).length : 0;
  document.querySelectorAll('[data-badge="mant"]').forEach(b => { b.textContent = n; b.hidden = !n; });
}
const panelAbierto = () => $('menuPanel').classList.contains('abierto');
function menuAbrir() { $('menuPanel').classList.add('abierto'); $('menuVelo').classList.add('abierto'); $('asa').classList.add('abierto'); $('asa').textContent = '‹'; }
function menuCerrar() { $('menuPanel').classList.remove('abierto'); $('menuVelo').classList.remove('abierto'); $('asa').classList.remove('abierto'); $('asa').textContent = '›'; }
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') menuCerrar(); });
function cfgMenuHTML() {
  const sw = (a, id, on, t) => '<button class="sw' + (on ? ' on' : '') + '" role="switch" aria-checked="' + !!on + '" aria-label="' + t + '" data-acc="' + a + '" data-id="' + id + '"><i></i></button>';
  const ord = cfgMenu.orden;
  return '<div class="fi"><small>Elegí qué se ve en el panel, cuáles son cuadrados grandes (★) y en qué orden. Lo que no es cuadrado aparece en la lista.</small></div>' +
    '<div class="fi mhead"><span></span><span class="mc">Ver</span><span class="mc">★ Cuadrado</span><span class="mc">Orden</span></div>' +
    ord.map((id, n) => { const m = MENU.find(x => x.id === id); return '<div class="fi mfila"><div class="ft mi"><span class="ri chiq" style="' + grad(m.c) + '">' + svg(m.ic) + '</span><b>' + m.n + '</b></div><div class="mc">' + sw('mnuVis', id, cfgMenu.vis[id] !== false, 'Mostrar ' + m.n) + '</div><div class="mc">' + sw('mnuPin', id, !!cfgMenu.pin[id], 'Fijar ' + m.n) + '</div><div class="mc"><button class="flecha" data-acc="mnuUp" data-id="' + id + '"' + (n ? '' : ' disabled') + ' aria-label="Subir">↑</button><button class="flecha" data-acc="mnuDown" data-id="' + id + '"' + (n < ord.length - 1 ? '' : ' disabled') + ' aria-label="Bajar">↓</button></div></div>'; }).join('') +
    '<div class="fi"><button class="lnk gris" data-acc="mnuReset">Volver al menú original</button></div>';
}

// ---------- herramientas: sensores y códigos de error ----------
const SENS = (() => {
  const K = 273.15;
  const ntc = (r25, B) => T => r25 * Math.exp(B * (1 / (T + K) - 1 / (25 + K)));
  const pt = r0 => T => r0 * (1 + 3.9083e-3 * T - 5.775e-7 * T * T - (T < 0 ? 4.183e-12 * (T - 100) * T * T * T : 0));
  const kty = T => 1000 * (1 + 7.874e-3 * (T - 25) + 1.874e-5 * (T - 25) * (T - 25));
  const l = [];
  [2.5, 5, 10, 15, 20, 47, 50, 100].forEach(k => [3380, 3435, 3950, 4100].forEach(B => l.push({ fam: 'NTC ' + k + ' kΩ', beta: B, f: ntc(k * 1000, B) })));
  [['Pt100', 100], ['Pt500', 500], ['Pt1000', 1000]].forEach(([n, r]) => l.push({ fam: n + ' (platino)', f: pt(r) }));
  l.push({ fam: 'KTY81 (1 kΩ a 25 °C)', f: kty });
  return l;
})();
function sensIdentificar() {
  const num = id => { const v = parseFloat(String($(id) ? $(id).value : '').replace(',', '.')); return isFinite(v) ? v : NaN; };
  const u = $('sUni') ? $('sUni').value : 'k', mul = u === 'k' ? 1000 : 1;
  const r1 = num('sR') * mul, t1 = isFinite(num('sT')) ? num('sT') : 25, r2 = num('sR0') * mul, out = $('sRes');
  if (!(r1 > 0)) { out.innerHTML = '<p class="vacio">Medí la resistencia del sensor (con el equipo apagado y desconectado) y escribila arriba.</p>'; return; }
  const pts = [[r1, t1]]; if (r2 > 0) pts.push([r2, 0]);
  const fam = {};
  SENS.forEach(s => {
    const e = pts.reduce((a, [r, T]) => a + Math.abs(Math.log(r / s.f(T))), 0) / pts.length;
    if (!fam[s.fam] || e < fam[s.fam].e) fam[s.fam] = { e, beta: s.beta, fam: s.fam, esp: s.f(t1) };
  });
  const lista = Object.values(fam).sort((a, b) => a.e - b.e).slice(0, 4);
  const fmtR = r => r >= 1000 ? (r / 1000).toLocaleString('es-AR', { maximumFractionDigits: 2 }) + ' kΩ' : Math.round(r).toLocaleString('es-AR') + ' Ω';
  out.innerHTML = '<div class="card">' + lista.map(x => { const pc = (Math.exp(x.e) - 1) * 100, v = pc <= 6 ? ['Coincide', 'ok'] : pc <= 15 ? ['Parecido', 'med'] : ['Poco probable', 'mal']; return '<div class="fila"><div><b>' + esc(x.fam) + '</b><br><small>A ' + t1 + ' °C debería dar ' + fmtR(x.esp) + ' · diferencia ' + pc.toFixed(1) + ' %' + (x.beta && !(r2 > 0) ? ' · β 3380 a 4100: medí también en agua con hielo para saber cuál' : x.beta ? ' · β ≈ ' + x.beta : '') + '</small></div><span class="veredicto ' + v[1] + '">' + v[0] + '</span></div>'; }).join('') + '</div><small>Sirve para saber qué sensor lleva el equipo cuando no hay manual. Confirmalo con la tabla del fabricante.</small>';
}
const BRC = { BGH: '#1b3a8c', Surrey: '#111', Midea: '#0aa5e9', Carrier: '#0b2a6f', LG: '#a50034', Samsung: '#1428a0', Philco: '#111', Noblex: '#222', Hisense: '#00a89d', TCL: '#e60012', Gree: '#00963f', Hitachi: '#111', Daikin: '#0097e0', Mitsubishi: '#d6001c', Fujitsu: '#d6001c', Panasonic: '#0041c0', Toshiba: '#e60012', Sanyo: '#d6001c', 'Ken Brown': '#c2410c', Electrolux: '#1b3a8c', Whirlpool: '#d4a000', Drean: '#0b57d0', Candy: '#e60012', Balay: '#d6001c', Bosch: '#c8102e', Siemens: '#009999' };

// ---------- datos con fuente: se cargan solos la primera vez ----------
let HD = null;
S.hc = { cm: '', ct: '', cl: -1, st: 'aires', sm: '', sl: 0 };
const hcPintar = () => { S.hcF = true; pintar(); };
const hcCargar = () => { import('./herramientas-datos.js?v=202612182222').then(m => { HD = m; $('app').dataset.v = ''; hcPintar(); }).catch(() => { S.msg = 'No se pudieron cargar los datos.'; pintar(); }); };
const hcUrl = u => /^https:\/\//.test(u || '') ? '<a class="hc-fu" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">Ver fuente</a>' : '';
const hcEt = e => (e === 'oficial' || e === 'manual de servicio') ? '<span class="hc-et">' + (e === 'oficial' ? 'Fuente oficial' : 'Manual de servicio') + '</span>' : '<span class="hc-et a">' + (e === 'sin dato' ? 'Sin dato: medilo' : 'A confirmar en manual') + '</span>';
const hcCuenta = o => Object.values(o).reduce((n, a) => n + a.length, 0);
function hcMarcas(lista, con, acc, sel) {
  return lista.map(m => con[m]
    ? '<button type="button" class="marca' + (m === sel ? ' on' : '') + '" data-acc="' + acc + '" data-v="' + esc(m) + '" style="color:' + (BRC[m] || '#334') + '">' + esc(m) + '<small>' + hcCuenta(con[m]) + '</small></button>'
    : '<button type="button" class="marca" disabled style="color:' + (BRC[m] || '#334') + ';opacity:.4">' + esc(m) + '<small>pronto</small></button>').join('');
}
const hcLineas = (ks, sel, acc) => ks.length > 1 ? '<div class="chips" style="padding:0 0 8px">' + ks.map((k, i) => '<button type="button" class="chip2' + (i === sel ? ' on' : '') + '" data-acc="' + acc + '" data-v="' + i + '">' + esc(k) + '</button>').join('') + '</div>' : '';
const hcCardCod = (c, m, l) => '<div class="card"><small>' + esc(m) + (l ? ' · ' + esc(l) : '') + '</small><h2>' + esc(c.codigo) + '</h2><p>' + esc(c.significado) + '</p><small>' + esc(c.que_revisar) + '</small>' + (c.aplica_a ? '<br><small class="priv">' + esc(c.aplica_a) + '</small>' : '') + '</div>';
const hcCardSen = c => '<div class="card"><h2>' + esc(c.sensor) + '</h2><div class="hc-v">' + esc(c.valor) + '</div>' + (c.donde ? '<small>' + esc(c.donde) + '</small>' : '') + (c.referencia ? '<p><small>' + esc(c.referencia) + '</small></p>' : '') + (c.fuenteNombre ? '<small class="priv">Fuente: ' + esc(c.fuenteNombre) + '</small>' : '') + '<div class="hc-pie">' + hcEt(c.estado) + hcUrl(c.fuente) + '</div></div>';

const hcTipos = ['Split de pared', 'Piso-techo, cassette y conductos', 'Portátil', 'Ventana', 'Multi-split'];
function hcTipoDe(n) {
  const t = String(n).toLowerCase();
  if (/multi/.test(t)) return 'Multi-split';
  if (/port[áa]til/.test(t)) return 'Portátil';
  if (/ventana/.test(t)) return 'Ventana';
  if (/piso-techo|piso techo|cassette|casete|conducto|baja silueta|light commercial|mr\. slim|utopia|u-match/.test(t)) return 'Piso-techo, cassette y conductos';
  return 'Split de pared';
}
const hcLn = n => String(n).replace(/ \(según manuales\)$/, '');
function hcLineasDe(m, t) { return Object.keys(HD.COD[m]).filter(l => hcTipoDe(l) === t); }
function hcTiposDe(m) { return hcTipos.filter(t => hcLineasDe(m, t).length); }
function vCodigos() {
  if (!HD) { hcCargar(); return '<div class="top"><h1>Códigos de error</h1></div><p class="vacio">Cargando…</p>'; }
  const h = S.hc;
  if (!h.cm) return '<div class="top"><h1>Códigos de error</h1><small>1.º elegí la marca · 2.º el tipo de equipo · 3.º el código</small></div>' +
    '<div class="card"><label>Marca</label><div class="marcas">' + hcMarcas(HD.MARCAS, HD.COD, 'codM', '') + '</div></div>';
  const tipos = hcTiposDe(h.cm);
  if (!h.ct && tipos.length === 1) h.ct = tipos[0];
  const cab = '<div class="top"><h1>' + esc(h.cm) + (h.ct ? ' · ' + esc(h.ct) : '') + '</h1></div><button type="button" class="lnk" data-acc="codM" data-v="">‹ Otras marcas</button>' + (h.ct && tipos.length > 1 ? '<button type="button" class="lnk" data-acc="codTp" data-v="">‹ Otro tipo de equipo</button>' : '');
  if (!h.ct) return cab + '<div class="card"><label>¿Qué tipo de equipo es? El mismo código cambia según el tipo y la línea</label><div class="marcas">' +
    tipos.map(t => { const ls = hcLineasDe(h.cm, t); return '<button type="button" class="marca" data-acc="codTp" data-v="' + esc(t) + '" style="color:#334">' + esc(t) + '<small>' + ls.length + ' línea' + (ls.length > 1 ? 's' : '') + ' · ' + ls.reduce((n, l) => n + HD.COD[h.cm][l].length, 0) + ' códigos</small></button>'; }).join('') + '</div></div>' +
    (h.cm ? '<small class="priv">Si tu equipo es multi-split, elegí el tipo de la unidad interior (pared, piso-techo, etc.).</small>' : '');
  const ls = hcLineasDe(h.cm, h.ct), i = h.cl >= 0 && ls[h.cl] ? h.cl : -1;
  const chips = ls.length > 1 ? '<div class="chips" style="padding:0 0 8px"><button type="button" class="chip2' + (i < 0 ? ' on' : '') + '" data-acc="codL" data-v="-1">Todas las líneas</button>' + ls.map((k, j) => '<button type="button" class="chip2' + (j === i ? ' on' : '') + '" data-acc="codL" data-v="' + j + '">' + esc(hcLn(k)) + '</button>').join('') + '</div>' : '';
  const sel = i < 0 ? ls : [ls[i]];
  if (h.todos) return cab + '<button type="button" class="lnk" data-acc="codT" data-v="">‹ Buscar por código</button>' + chips +
    sel.map(k => HD.COD[h.cm][k].map(c => hcCardCod(c, h.cm, ls.length > 1 ? hcLn(k) : '')).join('')).join('');
  return cab + chips + '<div id="herr"><div class="card"><label>¿Qué código muestra el equipo?</label><input id="cQ" type="text" autocomplete="off" autocapitalize="characters" maxlength="12" placeholder="Ej: E1, P4, EH03"><div id="cRes"></div></div></div>' +
    '<button type="button" class="lnk" data-acc="codT" data-v="1">Ver todos los códigos' + (i >= 0 ? ' de esta línea' : ' de ' + esc(h.ct)) + '</button>';
}
function codBuscar() {
  const q = String($('cQ').value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), out = $('cRes'), h = S.hc, m = h.cm;
  if (!q || !m || !h.ct) { out.innerHTML = ''; return; }
  const ls = hcLineasDe(m, h.ct), i = h.cl >= 0 && ls[h.cl] ? h.cl : -1, sel = i < 0 ? ls : [ls[i]];
  const r = [], ex = [];
  sel.forEach(l => HD.COD[m][l].forEach(c => {
    const cs = String(c.codigo).toUpperCase().split('/').map(x => x.replace(/[^A-Z0-9]/g, ''));
    const tj = hcCardCod(c, m, ls.length > 1 ? hcLn(l) : '');
    if (cs.includes(q)) r.push(tj); else if (cs.some(x => x.includes(q))) ex.push(tj);
  }));
  const t = r.concat(ex);
  out.innerHTML = t.length ? '<small>' + t.length + ' resultado' + (t.length > 1 ? 's' : '') + (ls.length > 1 && i < 0 ? '. Fijate que coincida la línea de tu equipo (o elegila arriba).' : '.') + '</small>' + t.slice(0, 20).join('') : '<p class="vacio">No encontré ese código acá. Probá otra línea u otro código, o tocá "Ver todos".</p>';
}

function vSensores() {
  if (!HD) { hcCargar(); return '<div class="top"><h1>Sensores</h1></div><p class="vacio">Cargando…</p>'; }
  const h = S.hc, aire = h.st === 'aires', D = aire ? HD.SENA : HD.SENH, lista = aire ? HD.MARCAS : HD.MARCAS_HELADERAS;
  const eq = '<div class="chips" style="padding:0 0 8px">' + [['aires', '❄️ Aires'], ['heladeras', '🧊 Heladeras']].map(([v, n]) => '<button type="button" class="chip2' + (h.st === v ? ' on' : '') + '" data-acc="senT" data-v="' + v + '">' + n + '</button>').join('') + '</div>';
  const nota = '<small class="priv">' + esc(aire ? HD.NOTAS.sena : HD.NOTAS.senh) + '</small>';
  if (!h.sm || !D[h.sm]) return '<div class="top"><h1>Sensores</h1><small>Qué sensor lleva y de cuántos kΩ, a qué temperatura</small></div>' + eq +
    '<div class="card"><label>Elegí la marca</label><div class="marcas">' + hcMarcas(lista, D, 'senM', '') + '</div></div>' + nota +
    '<details class="card"><summary><b>Identificar un sensor midiéndolo</b></summary><div id="herr"><small>Medí la resistencia con el sensor desconectado y decime a qué temperatura estaba.</small><label>Resistencia medida</label><div class="dos"><input id="sR" type="text" inputmode="decimal" placeholder="Ej: 10" autocomplete="off"><select id="sUni"><option value="k">kΩ</option><option value="o">Ω</option></select></div><label>Temperatura del sensor (°C)</label><input id="sT" type="text" inputmode="decimal" value="25" autocomplete="off"><small>Si no tenés termómetro, dejá 25 (ambiente).</small><label>Opcional: resistencia en agua con hielo (0 °C)</label><input id="sR0" type="text" inputmode="decimal" placeholder="Misma unidad de arriba" autocomplete="off"><div id="sRes"></div></div></details>';
  const lin = D[h.sm], ks = Object.keys(lin), i = ks[h.sl] ? h.sl : 0, k = ks[i], nm = (HD.NOTAS.marca || {})[h.sm];
  return '<div class="top"><h1>' + esc(h.sm) + '</h1><small>' + (aire ? 'Aires' : 'Heladeras') + ' · ' + hcCuenta(lin) + ' sensores</small></div><button type="button" class="lnk" data-acc="senM" data-v="">‹ Otras marcas</button>' + hcLineas(ks, i, 'senL') +
    (nm && aire ? '<small class="priv">' + esc(nm) + '</small>' : '') + lin[k].map(hcCardSen).join('') + nota;
}
document.addEventListener('input', ev => { if (!ev.target.closest || !ev.target.closest('#herr')) return; if (S.vista === 'sensores') sensIdentificar(); else if (S.vista === 'codigos' && HD) codBuscar(); });
document.addEventListener('change', ev => { if (!ev.target.closest || !ev.target.closest('#herr')) return; if (S.vista === 'sensores') sensIdentificar(); else if (S.vista === 'codigos' && HD) codBuscar(); });


// ---------- seguridad ----------
function vSeguridad() {
  const nombres = Object.values(TECNICOS).map(t => t.nombre);
  return '<div class="top"><h1>Seguridad</h1></div>' +
    '<div class="card"><h2>Verificación en 2 pasos</h2><p>Entrás con tu cuenta de Google, así que la verificación en 2 pasos se activa en Google, en cada cuenta (la tuya y la de Bruno). Con eso, aunque alguien sepa la contraseña, no puede entrar sin el celular.</p><a class="btn" href="https://myaccount.google.com/signinoptions/twosv" target="_blank" rel="noopener">Activar en Google</a></div>' +
    '<div class="card"><h2>Quién puede entrar</h2><p>Solo los mails habilitados. Hoy: <b>' + nombres.map(esc).join(' y ') + '</b>. Cualquier otra cuenta de Google que pruebe entrar es rechazada.</p><small>Para sumar a alguien, el dueño lo habilita desde Configuración (Técnicos habilitados).</small></div>' +
    '<div class="card"><h2>Este celular</h2><p>Sesión de <b>' + esc(S.tec.nombre) + '</b>. Si lo perdés o lo prestás, cerrá la sesión.</p><button class="sec" data-acc="salir">Cerrar sesión en este celular</button></div>';
}

// ---------- acciones ----------
// con qué WhatsApp se abre (por celular): auto = el que tenga por defecto; normal; business; preguntar cada vez
const waApp = () => { try { return localStorage.getItem('waApp') || 'auto'; } catch (_) { return 'auto'; } };
function waUrlApp(tel, texto, app) {
  const t = encodeURIComponent(texto || ''), ua = navigator.userAgent || '';
  if (app !== 'normal' && app !== 'business') return waLink(tel, texto);
  if (/Android/i.test(ua)) return 'intent://send?phone=' + tel + '&text=' + t + '#Intent;scheme=whatsapp;package=' + (app === 'business' ? 'com.whatsapp.w4b' : 'com.whatsapp') + ';end';
  if (/iPhone|iPad|iPod/i.test(ua)) return (app === 'business' ? 'whatsapp-business' : 'whatsapp') + '://send?phone=' + tel + '&text=' + t;
  return waLink(tel, texto);
}
function abrirWAcon(tel, texto, app) { const u = waUrlApp(tel, texto, app); if (/^https?:/.test(u)) window.open(u, '_blank'); else location.href = u; }
function abrirWA(tel, texto) {
  const app = waApp(); if (app !== 'preguntar') return abrirWAcon(tel, texto, app);
  const o = document.createElement('div'); o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99;display:flex;align-items:center;justify-content:center;padding:20px';
  const c = document.createElement('div'); c.style.cssText = 'background:#fff;color:#111;border-radius:14px;padding:18px;width:100%;max-width:340px;display:flex;flex-direction:column;gap:10px;text-align:center';
  c.innerHTML = '<b>¿Con qué WhatsApp lo abro?</b>'; o.appendChild(c);
  [['normal', 'WhatsApp'], ['business', 'WhatsApp Business'], ['', 'Cancelar']].forEach(([v, n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.className = v ? 'prim' : 'sec'; b.onclick = () => { o.remove(); if (v) abrirWAcon(tel, texto, v); }; c.appendChild(b); });
  o.onclick = e => { if (e.target === o) o.remove(); }; document.body.appendChild(o);
}
function marcarAviso(id, estado) { setDoc(doc(db, 'avisos', id), { estado, enviado: hoyISO(), enviadoTs: Date.now() }, { merge: true }); }
const lee = id => { const el = $(id); return el ? el.value.trim() : ''; };
let pickEq = '';

const ACC = {
  filtro: el => { S.filtro = el.dataset.v; pintar(); },
  waApp: el => { try { localStorage.setItem('waApp', el.dataset.v); } catch (_) {} pintar(); },
  enviarAviso: el => { const a = S.avisos.find(x => x.id === el.dataset.id); if (!a) return; abrirWA(a.telefono, textoAviso(a)); marcarAviso(a.id, 'enviado'); },
  volverPend: el => setDoc(doc(db, 'avisos', el.dataset.id), { estado: 'pendiente' }, { merge: true }),
  irEnviados: () => ir('enviados'),
  irCobros: () => ir('cobros'),
  irPres: () => ir('presupuestos'),
  nuevoPres: () => { const id = idSeguro(); ir('presupuesto', { pres: presNuevo(id), nuevo: true }); },
  presLeido: el => { setDoc(doc(db, 'presupuestos_pub', el.dataset.id), { leidoTs: Date.now() }, { merge: true }).catch(() => {}); },
  abrirPres: el => { const p = S.presup.find(x => x.id === el.dataset.id); if (p) ir('presupuesto', { pres: JSON.parse(JSON.stringify(p)) }); },
  presAdd: el => { const p = S.p.pres; p.items.push({ sec: el.dataset.sec, desc: el.dataset.n || '' }); presRedactar(p); pintar(); setTimeout(() => { const l = document.querySelectorAll('[data-pf=desc]'); const u = l[l.length - 1]; if (u && !el.dataset.n) u.focus(); }, 60); },
  presDel: el => { const p = S.p.pres; p.items.splice(+el.dataset.i, 1); presRedactar(p); pintar(); },
  presEq: el => { const p = S.p.pres, v = el.dataset.v; if (p.enviado || (p.eq || 'aire') === v) return; if (p.items.some(i => i.desc.trim()) && !confirm('Se borran los ítems cargados para armar el presupuesto de ' + EQ_PRES[v] + '. ¿Seguir?')) return; p.eq = v; p.items = []; p.textoEditado = false; presRedactar(p); pintar(); },
  respaldoCompleto: async el => {
    const bt = el; bt.disabled = true; const t0 = Date.now(); const say = (t, pct) => { const est = $('respEst'); if (est) est.innerHTML = '<p>' + esc(t) + (pct != null ? ' · <b>' + pct + '%</b>' : '') + '</p>' + (pct != null ? '<div style="height:10px;background:#dde3e0;border-radius:6px;overflow:hidden"><div style="height:10px;width:' + pct + '%;background:#0f766e"></div></div><small>' + Math.round((Date.now() - t0) / 1000) + ' s</small>' : ''); };
    try {
      const out = { app: 'service-hogar-panel', version: 1, fecha: new Date().toISOString(), por: S.tec.nombre, colecciones: {}, services: {} };
      let n = 0;
      const cols = ['clientes', 'equipos', 'config', 'avisos', 'cobros', 'movimientos', 'presupuestos_pub', 'tecnicos']; let hechos = 0, total = cols.length + 1;
      for (const c of cols) {
        say('Leyendo ' + c, Math.round(hechos / total * 100)); const sn = await getDocs(collection(db, c)); out.colecciones[c] = {}; sn.docs.forEach(d => { out.colecciones[c][d.id] = d.data(); n++; }); hechos++;
        if (c === 'equipos') total = cols.length + Object.keys(out.colecciones.equipos).length;
      }
      const ids = Object.keys(out.colecciones.equipos); let k = 0;
      for (const id of ids) { say('Leyendo equipos y services (' + (++k) + ' de ' + ids.length + ')', Math.round((hechos + k - 1) / total * 100)); const sn = await getDocs(collection(db, 'equipos', id, 'services')); sn.docs.forEach(d => { out.services['equipos/' + id + '/services/' + d.id] = d.data(); n++; }); }
      say('Armando el archivo', 99);
      const fn = 'respaldo-completo-' + hoyISO() + '.json', blob = new Blob([JSON.stringify(out)], { type: 'application/json' }), file = new File([blob], fn, { type: 'application/json' });
      window.__resp = { blob, file, fn, n };
      const est = $('respEst'); if (est) est.innerHTML = '<p>Listo: ' + n + ' registros (' + Math.round(blob.size / 1024) + ' KB). Guardá el archivo:</p><button class="prim" data-acc="respaldoGuardar">Guardar / compartir archivo</button>';
    } catch (e) { say('Se cortó: ' + (e && e.message || e)); }
    bt.disabled = false;
  },
  respQuitar: () => { const d = new Date(Date.now() - 3 * 3600000 + 7 * 86400000).toISOString().slice(0, 10); setDoc(doc(db, 'config', 'respaldo_completo'), { ocultoHasta: d }, { merge: true }); },
  respaldoGuardar: async () => {
    const r = window.__resp; if (!r) return;
    setDoc(doc(db, 'config', 'respaldo_completo'), { tipo: 'respaldo', fecha: hoyISO(), ts: Date.now(), documentos: r.n, por: S.tec.nombre }).catch(() => {});
    try { if (navigator.canShare && navigator.canShare({ files: [r.file] })) { await navigator.share({ files: [r.file], title: r.fn }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = r.fn; document.body.appendChild(a); a.click(); a.remove();
  },
  actualizar: async () => { try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (_) {} try { sessionStorage.clear(); } catch (_) {} location.replace(location.pathname + '?r=' + Date.now()); },
  dictar: () => dictarToggle(),
  etqFoto: () => { const i = $('fotoEtq'); if (i) { i.value = ''; i.click(); } },
  presRegen: () => { const p = S.p.pres; p.textoEditado = false; presRedactar(p); pintar(); },
  presACliente: () => { const p = S.p.pres, tel = limpiarTel(p.cliente.tel), ex = tel && S.clientes.find(c => c.telefono === tel); pickEq = ''; if (ex) ir('nuevoCliente', { cliente: ex }); else ir('nuevoCliente', { pre: { nombre: p.cliente.nombre, tel: p.cliente.tel, dir: p.cliente.dir } }); },
  presGuardar: () => { presGuardar(); history.back(); },
  presVer: () => { presGuardar(); mostrarPresupuesto(S.p.pres, 'ver'); },
  presWA: () => {
    const p = S.p.pres; if (!p.enviado && !presValido(p)) return; if (!p.enviado) p.enviado = Date.now(); presGuardar();
    const txt = 'Hola ' + primerNombre(p.cliente.nombre) + ', te paso el presupuesto ' + p.numero + ' de Service Hogar Belgrano.\nLo ves completo y podés aceptarlo o avisarme que lo estás pensando desde acá (también lo podés bajar en PDF):\n' + PRES_URL + p.id;
    const tel = limpiarTel(p.cliente.tel);
    if (tel) abrirWA(tel, txt); else if (navigator.share) navigator.share({ text: txt }).catch(() => {}); else window.open(waLink('', txt), '_blank');
    pintar();
  },
  presPDF: () => { const p = S.p.pres; if (!p.enviado && !presValido(p)) return; if (!p.enviado) p.enviado = Date.now(); presGuardar(); mostrarPresupuesto(p, true); pintar(); },
  presEstado: el => { const p = S.p.pres; p.estado = el.dataset.v; if (p.enviado && S.pub[p.id]) S.pub[p.id].estado = ['aceptado', 'pensando'].includes(p.estado) ? p.estado : 'pendiente'; if (p.enviado && S.pub[p.id]) setDoc(doc(db, 'presupuestos_pub', p.id), { estado: ['aceptado', 'pensando'].includes(p.estado) ? p.estado : 'pendiente' }, { merge: true }).catch(() => {}); pintar(); },
  presBorrar: el => { const id = el.dataset.id; if (!confirm('¿Borrar este presupuesto? No se puede deshacer.')) return; deleteDoc(doc(db, 'config', 'pres_' + id)); S.presup = S.presup.filter(x => x.id !== id); if (S.vista === 'presupuesto') history.back(); else pintar(); },
  presDup: el => { const p = S.presup.find(x => x.id === el.dataset.id); if (!p) return; const id = idSeguro(); const n = presNuevo(id); n.cliente = { nombre: '', tel: '', dir: '' }; n.items = JSON.parse(JSON.stringify(p.items)); n.notas = p.notas; ir('presupuesto', { pres: n, nuevo: true }); },
  cjAbrir: async el => {
    const c = S.clientes.find(x => x.id === el.dataset.id); if (!c) return;
    S.cj = { cid: c.id, items: [], sel: {}, montos: {}, cargando: true };
    ir('compConjunto', { id: c.id });
    const J = S.cj, items = [];
    try {
      for (const e of equiposDe(c.id)) {
        const sv = await getDocs(collection(db, 'equipos', e.id, 'services'));
        const cb = {}; try { const q = await getDocs(query(collection(db, 'cobros'), where('clave', '==', e.id))); q.docs.forEach(d => cb[d.id] = d.data()); } catch (_) {}
        sv.docs.forEach(d => items.push({ e, s: { id: d.id, ...d.data() }, cobro: cb[d.id] || null }));
      }
      items.sort((a, b) => String(b.s.fecha).localeCompare(String(a.s.fecha)));
      J.items = items;
    } catch (er) { S.msg = 'No se pudieron leer los services: ' + (er.code || er.message); }
    J.cargando = false; pintar();
  },
  cjTog: el => { if (!S.cj) return; S.cj.sel[el.dataset.id] = !S.cj.sel[el.dataset.id]; pintar(); },
  cjVer: el => {
    const J = S.cj, c = J && S.clientes.find(x => x.id === J.cid); if (!c) return;
    const conPrecio = el.dataset.v === '1', sel = J.items.filter(i => J.sel[i.s.id]).sort((a, b) => String(a.s.fecha).localeCompare(String(b.s.fecha)));
    if (!sel.length) { S.msg = 'Tildá al menos un service.'; pintar(); window.scrollTo(0, 0); return; }
    if (conPrecio) { const f = sel.find(i => !cjMonto(i)); if (f) { S.msg = 'Falta el importe de ' + eqDe(f.e).nombre + '.'; pintar(); window.scrollTo(0, 0); return; } }
    S.msg = '';
    mostrarComprobanteMulti(c, sel.map(i => ({ e: i.e, s: i.s, monto: conPrecio ? cjMonto(i) : 0 })), conPrecio);
  },
  comprobante: el => {
    const e = S.equipos.find(x => x.id === S.p.id), s = S.svcs.find(x => x.id === el.dataset.id); if (!e || !s) return;
    let monto = null;
    if (el.dataset.precio === '1') {
      const cb = S.cobrosEq[s.id];
      if (cb) monto = cb.monto;
      else { const v = prompt('¿Cuánto cobraste por este service? (se imprime en el comprobante)'); if (v == null) return; monto = +String(v).replace(/[^\d.,]/g, '').replace(',', '.'); if (!(monto > 0)) return; }
    }
    mostrarComprobante(e, s, monto);
  },
  anotarCobro: el => {
    const v = prompt('¿Cuánto se cobró? (solo vos lo ves)'); if (v == null) return; const m = +String(v).replace(/[^\d.,]/g, '').replace(',', '.'); if (!(m > 0)) return;
    const e = S.equipos.find(x => x.id === el.dataset.clave), c = e && clienteDe(e), sv = S.svcs.find(x => x.id === el.dataset.id); if (!sv) return;
    const d = { fecha: sv.fecha, tecnico: sv.tecnico, clave: el.dataset.clave, cliente: c ? c.nombre : '', equipo: e ? e.tipo : sv.tipo, equipoNombre: (e && e.otroNombre) || '', monto: m, nota: '' };
    S.cobrosEq[el.dataset.id] = d; pintar();
    setDoc(doc(db, 'cobros', el.dataset.id), d).catch(() => { delete S.cobrosEq[el.dataset.id]; S.msg = 'No se pudo anotar el cobro.'; pintar(); });
  },
  borrarAviso: el => { if (!confirm('¿Eliminar este mensaje de la lista? Ya no se va a mandar.')) return; const id = el.dataset.id; S.hechos = S.hechos.filter(x => x.id !== id); S.avisos = S.avisos.filter(x => x.id !== id); pintar(); deleteDoc(doc(db, 'avisos', id)).catch(() => { S.msg = 'No se pudo eliminar.'; pintar(); }); },
  borrarCobro: el => { if (confirm('¿Borrar este cobro?')) deleteDoc(doc(db, 'cobros', el.dataset.id)); },
  borrarEquipo: async el => {
    const e = S.equipos.find(x => x.id === el.dataset.id); if (!e) return;
    if (!confirm('¿Borrar el equipo ' + fmtClave(e.id) + ' con todo su historial? No se puede deshacer.')) return;
    try { await borrarEquipoDatos(e.id); S.equipos = S.equipos.filter(x => x.id !== e.id); ir('clientes'); S.msg = 'Equipo borrado.'; pintar(); } catch (er) { S.msg = 'No se pudo borrar: ' + (er.code || er.message); pintar(); }
  },
  borrarCliente: async el => {
    const c = S.clientes.find(x => x.id === el.dataset.id); if (!c) return;
    const eqs = equiposDe(c.id);
    if (!confirm('¿Borrar a ' + c.nombre + ' con ' + eqs.length + ' equipo(s) y todo su historial? No se puede deshacer.')) return;
    try { for (const e of eqs) await borrarEquipoDatos(e.id); const b = writeBatch(db); b.delete(doc(db, 'clientes', c.id)); await b.commit(); S.clientes = S.clientes.filter(x => x.id !== c.id); S.equipos = S.equipos.filter(x => x.clienteId !== c.id); ir('clientes'); S.msg = 'Cliente borrado.'; pintar(); } catch (er) { S.msg = 'No se pudo borrar: ' + (er.code || er.message); pintar(); }
  },
  noMandar: el => marcarAviso(el.dataset.id, 'descartado'),
  irNuevoCliente: () => { pickEq = ''; ir('nuevoCliente'); },
  abrirCliente: el => ir('cliente', { id: el.dataset.id }),
  irAgregarEquipo: el => { pickEq = ''; ir('nuevoCliente', { cliente: S.clientes.find(c => c.id === el.dataset.id) }); },
  atras: () => history.back(),
  pickEq: el => { pickEq = el.dataset.v; document.querySelectorAll('#app .eqb').forEach(b => b.classList.toggle('sel', b.dataset.v === pickEq)); const ob = $('otroBox'); if (ob) { ob.hidden = pickEq !== 'otro'; if (!ob.hidden) { const i = $('otroNombre'); if (i) i.focus(); } } },
  crearCliente: () => {
    const c0 = S.p.cliente; let nombre, telefono, dir;
    if (!c0) { nombre = lee('nombre'); telefono = limpiarTel(lee('tel')); dir = lee('dir'); }
    const err = m => { $('err').textContent = m; };
    if (!c0 && !nombre) return err('Falta el nombre.');
    if (!c0 && !lee('tel')) return err('Falta el teléfono.');
    if (!c0 && !telefono) return err('El teléfono no parece válido. Revisalo.');
    if (!pickEq) return err('Elegí el electrodoméstico.');
    if (pickEq === 'otro' && !lee('otroNombre')) return err('Escribí qué equipo es.');
    let cid = c0 && c0.id;
    if (!c0) {
      const dup = S.clientes.find(c => c.telefono === telefono);
      if (dup && confirm('Ya existe ' + dup.nombre + ' con ese teléfono. ¿Agregar el equipo a ese cliente?')) { cid = dup.id; nombre = dup.nombre; }
    }
    const b = writeBatch(db);
    if (!cid) { const r = doc(collection(db, 'clientes')); cid = r.id; b.set(r, { nombre, telefono, direccion: dir, creado: hoyISO() }); }
    const clave = claveNueva();
    b.set(doc(db, 'equipos', clave), { clienteId: cid, clienteNombre: nombre || (c0 && c0.nombre) || '', tipo: pickEq, otroNombre: pickEq === 'otro' ? lee('otroNombre') : '', marca: lee('marca'), modelo: lee('modelo'), serie: lee('serie'), creado: hoyISO(), tecnicoAlta: S.tec.nombre, tecnicos: [S.tec.nombre], baja: false, mantenimiento: { tipo: 'ninguno' } });
    b.commit().catch(e => { S.msg = 'No se pudo guardar: ' + e.code; pintar(); });
    S.equipos.push({ id: clave, clienteId: cid, clienteNombre: nombre || (c0 && c0.nombre) || '', tipo: pickEq, otroNombre: pickEq === 'otro' ? lee('otroNombre') : '', marca: lee('marca'), modelo: lee('modelo'), tecnicoAlta: S.tec.nombre, mantenimiento: { tipo: 'ninguno' } });
    ir('clave', { id: clave });
  },
  guardarCliente: el => {
    const tel = limpiarTel(lee('c_tel')); if (!lee('c_nombre')) return $('err').textContent = 'Falta el nombre.'; if (!tel) return $('err').textContent = 'El teléfono no parece válido.';
    const id = el.dataset.id, b = writeBatch(db);
    b.set(doc(db, 'clientes', id), { nombre: lee('c_nombre'), telefono: tel, direccion: lee('c_dir') }, { merge: true });
    equiposDe(id).forEach(e => b.set(doc(db, 'equipos', e.id), { clienteNombre: lee('c_nombre') }, { merge: true }));
    b.commit().catch(e => { S.msg = 'No se pudo guardar: ' + e.code; pintar(); });
    S.msg = 'Datos guardados.'; pintar();
  },
  abrirEquipo: el => { ir('equipo', { id: el.dataset.id }); cargarSvcs(el.dataset.id); },
  menuClave: () => { S.p.menu = !S.p.menu; pintar(); },
  copiarClave: el => { navigator.clipboard && navigator.clipboard.writeText(fmtClave(el.dataset.id)); S.msg = 'Clave copiada.'; pintar(); },
  enviarFicha: el => {
    const e = S.equipos.find(x => x.id === el.dataset.id), c = clienteDe(e); if (!c) return;
    const a = { cliente: c.nombre, equipo: e.tipo, equipoNombre: e.otroNombre || '', clave: e.id, tecnico: S.tec.nombre };
    abrirWA(c.telefono, relleno(S.cfg.textos.ficha, vars(a)));
  },
  setMant: el => {
    const e = S.equipos.find(x => x.id === el.dataset.id), t = el.dataset.v;
    const m = t === 'ninguno' ? { tipo: 'ninguno' } : { tipo: t, fecha: t === 'seguimiento' ? addDias(hoyISO(), 30) : addMeses(hoyISO(), 6) };
    e.mantenimiento = m; setDoc(doc(db, 'equipos', e.id), { mantenimiento: m }, { merge: true });
    if (t !== 'ninguno') { const c = clienteDe(e); if (c) setDoc(doc(db, 'avisos', 'm_' + e.id), { tipo: t === 'seguimiento' ? 'seg' : 'mant', fecha: m.fecha, estado: 'pendiente', tecnico: S.tec.nombre, clave: e.id, equipo: e.tipo, equipoNombre: e.otroNombre || '', cliente: c.nombre, telefono: c.telefono }, { merge: true }); }
    else setDoc(doc(db, 'avisos', 'm_' + e.id), { estado: 'descartado' }, { merge: true });
    pintar();
  },
  baja: el => { if (!confirm('¿Dar de baja este equipo? Se frenan los avisos.')) return; const e = S.equipos.find(x => x.id === el.dataset.id); e.baja = true; setDoc(doc(db, 'equipos', e.id), { baja: true, bajaFecha: hoyISO() }, { merge: true }); S.avisos.filter(a => a.clave === e.id).forEach(a => marcarAviso(a.id, 'descartado')); pintar(); },
  reactivar: el => { const e = S.equipos.find(x => x.id === el.dataset.id); e.baja = false; setDoc(doc(db, 'equipos', e.id), { baja: false }, { merge: true }); pintar(); },
  nuevoService: el => {
    const e = S.equipos.find(x => x.id === el.dataset.id);
    ir('nuevoService', { id: e.id, form: { equipo: e.tipo, items: [], detalle: '', detalleEditado: false, motivo: '', garantia: S.cfg.garantia, fecha: hoyISO(), mant: S.cfg.mantDefault, meses: 6, resena: S.cfg.resena, tecnico: S.tec.nombre, cobro: '', cobroNota: '', fotos: [] } });
  },
  editarService: el => {
    const e = S.equipos.find(x => x.id === S.p.id), sv = S.svcs.find(x => x.id === el.dataset.id); if (!e || !sv) return;
    const co = S.cobrosEq[sv.id];
    ir('nuevoService', { id: e.id, editId: sv.id, form: { equipo: sv.tipo || e.tipo, items: (sv.items || []).slice(), detalle: sv.detalle || '', detalleEditado: true, motivo: sv.motivo || '', garantia: sv.garantiaDias == null ? S.cfg.garantia : sv.garantiaDias, fecha: sv.fecha, mant: sv.mantenimiento || 'ninguno', meses: 6, resena: !!sv.resena, tecnico: sv.tecnico || S.tec.nombre, cobro: co ? co.monto : '', cobroNota: co ? (co.nota || '') : '', fotos: (sv.fotos || []).slice(0, 3) } });
  },
  fotoDel: el => { guardarForm(); S.p.form.fotos.splice(+el.dataset.i, 1); pintar(); },
  svcEq: el => { guardarForm(); S.p.form.equipo = el.dataset.v; S.p.form.items = []; S.p.form.detalleEditado = false; pintar(); },
  svcItem: el => { guardarForm(); const f = S.p.form, i = el.dataset.v; f.items = f.items.includes(i) ? f.items.filter(x => x !== i) : f.items.concat(i); pintar(); },
  svcMas: () => { guardarForm(); const f = S.p; f.masOpc = !(f.masOpc != null ? f.masOpc : !!f.editId); pintar(); },
  svcMant: el => { guardarForm(); S.p.form.mant = el.dataset.v; pintar(); },
  svcMeses: el => { guardarForm(); S.p.form.meses = +el.dataset.v; pintar(); },
  svcResena: el => { guardarForm(); S.p.form.resena = el.dataset.v === '1'; pintar(); },
  svcTec: el => { guardarForm(); S.p.form.tecnico = el.dataset.v; pintar(); },
  guardarService: async () => {
    try {
    guardarForm(); const f = S.p.form, e = S.equipos.find(x => x.id === S.p.id), c = clienteDe(e);
    if (!f.fecha) return $('err').textContent = 'Indicá la fecha.';
    if (!f.equipo) return $('err').textContent = 'Elegí el equipo.';
    if (!(f.items || []).length && !String(f.detalle || '').trim()) return $('err').textContent = 'Marcá al menos un trabajo o escribí el detalle.';
    if (f.fecha > addDias(hoyISO(), 1)) return $('err').textContent = 'La fecha no puede ser futura.';
    if (!(+f.garantia >= 0 && +f.garantia <= 3650)) return $('err').textContent = 'La garantía tiene que ser entre 0 y 3650 días.';
    if (+f.cobro < 0) return $('err').textContent = 'El cobro no puede ser negativo.';
    if (+f.cobro > 50000000) return $('err').textContent = 'El cobro parece demasiado grande. Revisalo.';
    if (S.p.editId) return guardarEdicion(f, e, c);
    if (S.guardandoSvc) return; S.guardandoSvc = true; setTimeout(() => { S.guardandoSvc = false; }, 6000);
    const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3), b = writeBatch(db), tec = f.tecnico;
    const svc = { fecha: f.fecha, tecnico: tec, tipo: f.equipo, items: (f.items || []).map(fnc), detalle: fnc(f.detalle || ''), motivo: fnc(f.motivo || ''), garantiaDias: +f.garantia || 0, resena: f.resena, mantenimiento: f.mant };
    if (f.fotos && f.fotos.length) svc.fotos = f.fotos.slice(0, 3);
    b.set(doc(db, 'equipos', e.id, 'services', id), svc);
    b.set(doc(db, 'movimientos', id), { fecha: f.fecha, tecnico: tec, clave: e.id, equipo: f.equipo, items: f.items });
    const upd = { ultimaFecha: f.fecha, ultimoTecnico: tec, tecnicos: arrayUnion(tec), garantiaHasta: addDias(f.fecha, +f.garantia || 0) };
    const base = { estado: 'pendiente', tecnico: tec, clave: e.id, equipo: f.equipo, equipoNombre: e.otroNombre || '', cliente: c ? c.nombre : '', telefono: c ? c.telefono : '', serviceId: id };
    if (S.cfg.seguimiento5) b.set(doc(db, 'avisos', id + '_d5'), { ...base, tipo: 'd5', fecha: addDias(f.fecha, +S.cfg.d5Dias || 5) });
    if (f.resena && S.cfg.resena) b.set(doc(db, 'avisos', id + '_r'), { ...base, tipo: 'resena', fecha: addDias(f.fecha, +S.cfg.resenaDias || 10) });
    if (f.mant !== 'ninguno') { const fm = f.mant === 'seguimiento' ? addDias(f.fecha, 30) : addMeses(f.fecha, f.meses); upd.mantenimiento = { tipo: f.mant, fecha: fm }; b.set(doc(db, 'avisos', 'm_' + e.id), { ...base, tipo: f.mant === 'seguimiento' ? 'seg' : 'mant', fecha: fm }); }
    else upd.mantenimiento = { tipo: 'ninguno' };
    b.set(doc(db, 'equipos', e.id), upd, { merge: true });
    if (+f.cobro > 0) setDoc(doc(db, 'cobros', id), { fecha: f.fecha, tecnico: tec, clave: e.id, cliente: c ? c.nombre : '', equipo: f.equipo, equipoNombre: e.otroNombre || '', monto: +f.cobro, nota: f.cobroNota || '' }).catch(() => { S.msg = 'El service se guardó, pero el cobro no (falta habilitar los cobros en Firebase).'; pintar(); });
    const r = await Promise.race([b.commit().then(() => 'ok'), new Promise(res => setTimeout(() => res('lento'), 5000))]);
    Object.assign(e, upd, { tecnicos: Array.from(new Set((e.tecnicos && e.tecnicos.length ? e.tecnicos : [e.tecnicoAlta]).concat(tec))) });
    ir('equipo', { id: e.id }); cargarSvcs(e.id);
    S.msg = r === 'ok' ? 'Service guardado.' : 'Sin conexión: el service quedó guardado en el celu y se sube solo.'; pintar();
    } catch (er) { const x = $('err'); if (x) x.textContent = 'No se pudo guardar: ' + (er.code || er.message); console.error(er); }
  },
  excel: () => {
    const q = S.q.toLowerCase(); const filas = [['Clave', 'Cliente', 'Teléfono', 'Dirección', 'Equipo', 'Marca', 'Modelo', 'Último service', 'Técnico']];
    S.equipos.filter(e => { const c = clienteDe(e) || {}; return (q || esMio(e)) && (!q || [e.id, c.nombre, c.telefono, e.marca].join(' ').toLowerCase().includes(q)); }).forEach(e => { const c = clienteDe(e) || {}; filas.push([fmtClave(e.id), c.nombre, verTel(c.telefono), c.direccion, eqDe(e).nombre, e.marca, e.modelo, fechaCorta(e.ultimaFecha), e.ultimoTecnico]); });
    const csv = '﻿' + filas.map(r => r.map(x => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'equipos-' + hoyISO() + '.csv'; a.click();
  },
  sw: el => { guardarCfg({ [el.dataset.k]: el.dataset.v === '1' }); pintar(); },
  opt: el => { guardarCfg({ [el.dataset.k]: el.dataset.v }); pintar(); },
  guardarTextos: () => { const t = {}; document.querySelectorAll('[data-txt]').forEach(x => t[x.dataset.txt] = x.value); guardarCfg({ textos: t }); S.msg = 'Textos guardados.'; pintar(); },
  textosOrig: () => { if (confirm('¿Volver a los textos originales?')) { guardarCfg({ textos: DEFAULT_CFG.textos }); pintar(); } },
  frasesGuardar: () => { const eq = S.p.cfgEq || 'lavarropas', m = { ...(S.frases || {}) }; document.querySelectorAll('[data-fr]').forEach(x => { const i = x.dataset.fr, k = eq + ':' + i.toLowerCase(), v = fnc(x.value.trim()), base = FRASES[k] || FRASES[i.toLowerCase()] || ''; if (!v || v === base) delete m[k]; else m[k] = v; }); S.frases = m; setDoc(doc(db, 'config', 'items'), { _frases: m }, { mergeFields: ['_frases'] }); S.msg = 'Textos de los ítems guardados.'; pintar(); },
  frasesOrig: () => { const eq = S.p.cfgEq || 'lavarropas'; if (!confirm('Se borran los textos que cambiaste en ' + ((EQ[eq] || {}).nombre || eq) + ' y vuelven los originales. ¿Seguir?')) return; const m = { ...(S.frases || {}) }; Object.keys(m).forEach(k => { if (k.startsWith(eq + ':')) delete m[k]; }); S.frases = m; setDoc(doc(db, 'config', 'items'), { _frases: m }, { mergeFields: ['_frases'] }); S.msg = 'Listo, vuelven los originales.'; pintar(); },
  frasesIA: async () => {
    const eq = S.p.cfgEq || 'lavarropas', nom = (EQ[eq] || {}).nombre || eq, msg = $('frMsg');
    const vac = [...document.querySelectorAll('[data-fr]')].filter(x => !x.value.trim());
    if (!vac.length) { msg.textContent = 'No hay ítems vacíos en ' + nom + '.'; return; }
    msg.textContent = 'La IA está escribiendo ' + vac.length + ' texto(s)…';
    const ej = Object.entries(FRASES).filter(([k]) => !k.includes(':')).slice(0, 6).map(([k, v]) => '- ' + k + ' → ' + v).join('\n');
    const pr = 'Sos técnico de service de electrodomésticos en Argentina (rioplatense). Equipo: ' + nom + '.\nEscribí, para cada ítem de la lista, la frase que completa «En este equipo se realizó ___.» en el detalle de un comprobante de service. Reglas: empieza con «el cambio de…», «la reparación de…», «la limpieza de…» o similar; una sola oración de hasta 30 palabras; indica brevemente qué se hizo y qué se verificó; sin punto final; sin inventar datos, marcas, números ni garantías; sin mayúscula inicial.\nEjemplos de estilo:\n' + ej + '\nÍtems: ' + JSON.stringify(vac.map(x => x.dataset.fr)) + '\nDevolvé SOLO JSON: {"frases":{"<ítem exacto>":"<frase>"}}';
    try {
      const r = await pedirIA(pr, null, null, s => { const e2 = $('frMsg'); if (e2) e2.textContent = s; }), fr = (r && r.frases) || {}; let n = 0;
      const msg2 = $('frMsg') || msg; [...document.querySelectorAll('[data-fr]')].filter(x => !x.value.trim()).forEach(x => { const v = fr[x.dataset.fr]; if (v && typeof v === 'string') { x.value = fnc(v.trim().replace(/\.$/, '')); n++; } });
      msg2.textContent = n ? 'La IA completó ' + n + '. Revisalos y tocá «Guardar textos».' : 'La IA no devolvió textos. Probá de nuevo.';
    } catch (e) { ($('frMsg') || msg).textContent = errIA(e); }
  },
  cfgEq: el => { S.p.cfgEq = el.dataset.v; pintar(); },
  itemAdd: () => { const v = lee('nuevoItem'); if (!v) return; const k = S.p.cfgEq || 'lavarropas'; S.items = { ...S.items, [k]: (S.items[k] || []).concat(v) }; setDoc(doc(db, 'config', 'items'), { [k]: S.items[k] }, { merge: true }); pintar(); },
  itemDel: el => { const k = S.p.cfgEq || 'lavarropas'; S.items = { ...S.items, [k]: S.items[k].filter((_, i) => i !== +el.dataset.n) }; setDoc(doc(db, 'config', 'items'), { [k]: S.items[k] }, { merge: true }); pintar(); },
  itemUp: el => { const k = S.p.cfgEq || 'lavarropas', n = +el.dataset.n; if (!n) return; const a = S.items[k].slice(); [a[n - 1], a[n]] = [a[n], a[n - 1]]; S.items = { ...S.items, [k]: a }; setDoc(doc(db, 'config', 'items'), { [k]: a }, { merge: true }); pintar(); },
  apOrig: () => { guardarCfg({ fondo: 'auto', color: '#c2500a', letra: 'normal' }); pintar(); },
  irInfo: () => ir('info'),
  verMas: el => { S.exp = S.exp || {}; S.exp[el.dataset.k] = !S.exp[el.dataset.k]; pintar(); },
  irStickers: () => ir('stickers'),
  stickersPdf: async () => {
    try {
      const r = await fetch('stickers-hoja-A3.pdf'), b = await r.blob(), f = new File([b], 'stickers-hoja-A3.pdf', { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Stickers' }); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'stickers-hoja-A3.pdf'; a.click();
    } catch (e) { if (e && e.name !== 'AbortError') { S.msg = 'No se pudo abrir el PDF.'; pintar(); } }
  },
  addTec: () => { const m = lee('nuevoTec').toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(m)) return; setDoc(doc(db, 'tecnicos', m), { alta: hoyISO() }); S.msg = 'Mail habilitado en la base: ' + m; pintar(); },
  mnuVis: el => { cfgMenu.vis[el.dataset.id] = cfgMenu.vis[el.dataset.id] === false; guardarMenu(); dibujarMenu(); pintar(); },
  mnuPin: el => { cfgMenu.pin[el.dataset.id] = !cfgMenu.pin[el.dataset.id]; guardarMenu(); dibujarMenu(); pintar(); },
  mnuUp: el => { const o = cfgMenu.orden, n = o.indexOf(el.dataset.id); if (n > 0) { [o[n - 1], o[n]] = [o[n], o[n - 1]]; guardarMenu(); dibujarMenu(); pintar(); } },
  mnuDown: el => { const o = cfgMenu.orden, n = o.indexOf(el.dataset.id); if (n > -1 && n < o.length - 1) { [o[n + 1], o[n]] = [o[n], o[n + 1]]; guardarMenu(); dibujarMenu(); pintar(); } },
  mnuReset: () => { cfgMenu = JSON.parse(JSON.stringify(MENU_INI)); guardarMenu(); dibujarMenu(); pintar(); },
  codM: el => { S.hc.cm = el.dataset.v; S.hc.ct = ''; S.hc.cl = -1; S.hc.todos = false; hcPintar(); },
  codTp: el => { S.hc.ct = el.dataset.v; S.hc.cl = -1; S.hc.todos = false; hcPintar(); },
  codT: el => { S.hc.todos = !!el.dataset.v; hcPintar(); },
  codL: el => { S.hc.cl = +el.dataset.v; hcPintar(); },
  senT: el => { S.hc.st = el.dataset.v; S.hc.sm = ''; S.hc.sl = 0; hcPintar(); },
  senM: el => { S.hc.sm = el.dataset.v; S.hc.sl = 0; hcPintar(); },
  senL: el => { S.hc.sl = +el.dataset.v; hcPintar(); },
  irSeg: () => ir('seguridad'),
  salir: () => signOut(auth)
};
async function borrarEquipoDatos(clave) {
  const sv = await getDocs(collection(db, 'equipos', clave, 'services'));
  const av = await getDocs(query(collection(db, 'avisos'), where('clave', '==', clave)));
  const refs = [...sv.docs.map(d => d.ref), ...av.docs.map(d => d.ref), ...sv.docs.map(d => doc(db, 'movimientos', d.id)), doc(db, 'avisos', 'm_' + clave), doc(db, 'equipos', clave)];
  for (let i = 0; i < refs.length; i += 400) { const b = writeBatch(db); refs.slice(i, i + 400).forEach(r => b.delete(r)); await b.commit(); }
}
async function guardarEdicion(f, e, c) {
  try {
    if (S.guardandoSvc) return; S.guardandoSvc = true; setTimeout(() => { S.guardandoSvc = false; }, 6000);
    const id = S.p.editId, tec = f.tecnico, b = writeBatch(db), ant = S.svcs.find(x => x.id === id) || {};
    const svc = { fecha: f.fecha, tecnico: tec, tipo: f.equipo, items: (f.items || []).map(fnc), detalle: fnc(f.detalle || ''), motivo: fnc(f.motivo || ''), garantiaDias: +f.garantia || 0, fotos: (f.fotos || []).slice(0, 3), editadoPor: S.tec.nombre, editadoEn: new Date().toISOString() };
    b.set(doc(db, 'equipos', e.id, 'services', id), svc, { merge: true });
    b.set(doc(db, 'movimientos', id), { fecha: f.fecha, tecnico: tec, clave: e.id, equipo: f.equipo, items: f.items }, { merge: true });
    // el equipo muestra el último service: recalcular con el que quedó más nuevo
    const lista = S.svcs.map(x => x.id === id ? { ...x, ...svc } : x).sort((a, z) => z.fecha.localeCompare(a.fecha)), top = lista[0];
    const upd = { ultimaFecha: top.fecha, ultimoTecnico: top.tecnico, garantiaHasta: addDias(top.fecha, +top.garantiaDias || 0) };
    b.set(doc(db, 'equipos', e.id), { ...upd, tecnicos: arrayUnion(tec) }, { merge: true });
    // si cambió la fecha, mover los avisos de seguimiento y reseña que todavía están pendientes
    if (ant.fecha && ant.fecha !== f.fecha) {
      const a5 = S.avisos.find(x => x.id === id + '_d5'), ar = S.avisos.find(x => x.id === id + '_r');
      if (a5) b.set(doc(db, 'avisos', a5.id), { fecha: addDias(f.fecha, +S.cfg.d5Dias || 5) }, { merge: true });
      if (ar) b.set(doc(db, 'avisos', ar.id), { fecha: addDias(f.fecha, +S.cfg.resenaDias || 10) }, { merge: true });
    }
    const habia = S.cobrosEq[id];
    if (+f.cobro > 0) setDoc(doc(db, 'cobros', id), { fecha: f.fecha, tecnico: tec, clave: e.id, cliente: c ? c.nombre : '', equipo: f.equipo, equipoNombre: e.otroNombre || '', monto: +f.cobro, nota: f.cobroNota || '' }).catch(() => { S.msg = 'El service se guardó, pero el cobro no.'; pintar(); });
    else if (habia) deleteDoc(doc(db, 'cobros', id)).catch(() => {});
    const r = await Promise.race([b.commit().then(() => 'ok'), new Promise(res => setTimeout(() => res('lento'), 5000))]);
    Object.assign(e, upd, { tecnicos: Array.from(new Set((e.tecnicos && e.tecnicos.length ? e.tecnicos : [e.tecnicoAlta]).concat(tec))) });
    ir('equipo', { id: e.id }); cargarSvcs(e.id);
    S.msg = r === 'ok' ? 'Cambios guardados.' : 'Sin conexión: los cambios quedaron en el celu y se suben solos.'; pintar();
  } catch (er) { const x = $('err'); if (x) x.textContent = 'No se pudo guardar: ' + (er.code || er.message); console.error(er); }
}

function guardarForm() { const f = S.p.form; if (!f) return; const d = $('detalle'); if (d && d.value !== f.detalle) { f.detalle = d.value; f.detalleEditado = true; } f.motivo = lee('motivo'); const g = $('gar'); if (g) f.garantia = g.value; const fe = $('fecha'); if (fe) f.fecha = fe.value; const co = $('cobro'); if (co) f.cobro = co.value; const cn = $('cobroNota'); if (cn) f.cobroNota = cn.value.trim(); }

document.addEventListener('change', async ev => {
  const t = ev.target; if (!t || (t.id !== 'fotoCam' && t.id !== 'fotoGal') || !S.p || !S.p.form) return;
  const files = Array.from(t.files || []); if (!files.length) return; guardarForm();
  const f = S.p.form; f.fotos = f.fotos || [];
  f.fotoMsg = 'Procesando foto…'; pintar();
  let err = '';
  for (const fl of files) { if (f.fotos.length >= 3) break; try { f.fotos.push(await achicarFoto(fl)); } catch (er) { err = 'No se pudo leer la foto (' + (er && er.message || 'error') + ').'; } }
  f.fotoMsg = err; pintar();
});
document.addEventListener('click', ev => {
  const im = ev.target.closest && ev.target.closest('img[data-foto]'); if (im) { const o = document.createElement('div'); o.className = 'fgrande'; o.innerHTML = '<img src="' + im.src + '" alt=""><button type="button" class="fcerrar">✕ Cerrar</button>'; o.onclick = () => o.remove(); document.body.appendChild(o); return; }
  const mn = ev.target.closest('[data-mnu]'); if (mn) { const k = mn.dataset.mnu; if (k === 'abrir') menuAbrir(); else if (k === 'cerrar') menuCerrar(); else if (k === 'alternar') (panelAbierto() ? menuCerrar() : menuAbrir()); return; }
  const nav = ev.target.closest('[data-nav]'); if (nav && S.tec) { menuCerrar(); S.q = ''; const v = nav.dataset.nav; if (v === 'nuevo') { pickEq = ''; ir('nuevoCliente'); } else ir(v); return; }
  const el = ev.target.closest('[data-acc]'); if (!el || el.closest('details')) return; if (el.closest('#menuPanel')) menuCerrar();
  // evita doble toque (duplicados): ignora el mismo botón dentro de 900 ms
  const firma = el.dataset.acc + '|' + (el.dataset.id || '') + '|' + (el.dataset.i || '') + '|' + (el.dataset.n || '') + '|' + (el.dataset.v || '');
  if (firma === ultToque.f && Date.now() - ultToque.t < 900) return; ultToque = { f: firma, t: Date.now() };
  const f = ACC[el.dataset.acc]; if (f) f(el);
});
let ultToque = { f: '', t: 0 };
document.addEventListener('input', ev => {
  const cjm = ev.target.dataset && ev.target.dataset.cjm;
  if (cjm && S.cj) { S.cj.montos[cjm] = ev.target.value; const t = $('cjtot'); if (t) t.textContent = '$ ' + S.cj.items.filter(i => S.cj.sel[i.s.id]).reduce((a, i) => a + cjMonto(i), 0).toLocaleString('es-AR'); return; }
  if (ev.target.id === 'buscar') { S.q = ev.target.value; const pos = ev.target.selectionStart; dibujar(); const b = $('buscar'); if (b) { b.focus(); b.setSelectionRange(pos, pos); } }
});
document.addEventListener('change', ev => { const k = ev.target.dataset && ev.target.dataset.cfg; if (k) guardarCfg({ [k]: +ev.target.value || 0 }); });
// si ya hubo sesión en este celular, el menú aparece de una, sin esperar a Google
if (document.documentElement.classList.contains('sesion')) { $('asa').hidden = false; dibujarMenu(); }
if ('serviceWorker' in navigator) { /* sin service worker por ahora: Firestore ya guarda los datos en el celu */ }

const parseMonto = v => { let t = String(v == null ? '' : v).replace(/[^\d.,]/g, ''); if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); else t = t.replace(',', '.'); const n = +t; return n > 0 ? n : 0; };
function cjMonto(i) { const J = S.cj; return J.montos[i.s.id] != null ? parseMonto(J.montos[i.s.id]) : (i.cobro ? +i.cobro.monto || 0 : 0); }
function vCompConjunto() {
  const c = S.clientes.find(x => x.id === S.p.id), J = S.cj;
  if (!c || !J || J.cid !== c.id) return '<div class="top"><h1>Comprobante</h1></div><p class="vacio">Volvé a la ficha del cliente y tocá de nuevo.</p>';
  const sel = J.items.filter(i => J.sel[i.s.id]), total = sel.reduce((a, i) => a + cjMonto(i), 0);
  const fila = i => {
    const on = !!J.sel[i.s.id], eq = eqDe(i.e), det = fnc((i.s.items && i.s.items.length ? i.s.items.join(', ') + '. ' : '') + (i.s.detalle || ''));
    return '<div class="fila clic" data-acc="cjTog" data-id="' + esc(i.s.id) + '"><div><b>' + (on ? '☑' : '☐') + ' ' + esc((eq.nombre + ' ' + (i.e.marca || '')).trim()) + '</b><br><small>' + fechaCorta(i.s.fecha) + ' · ' + esc(i.s.tecnico) + (det ? ' · ' + esc(det.slice(0, 90)) : '') + '</small></div></div>' +
      (on ? '<div style="padding:0 0 10px 4px"><label>Importe de este service ($, solo si lleva precio)</label><input type="text" inputmode="decimal" autocomplete="off" data-cjm="' + esc(i.s.id) + '" value="' + esc(J.montos[i.s.id] != null ? J.montos[i.s.id] : (i.cobro ? i.cobro.monto : '')) + '"></div>' : '');
  };
  return '<div class="top"><h1>Comprobante conjunto</h1><small>' + esc(c.nombre) + '</small></div><div class="card"><p>Tildá los services que van juntos en el mismo comprobante.</p>' +
    (J.cargando ? '<p class="vacio">Buscando los services…</p>' : J.items.length ? J.items.map(fila).join('') : '<p class="vacio">Este cliente todavía no tiene services cargados.</p>') + '</div>' +
    (sel.length ? '<div class="card"><p>' + sel.length + ' service' + (sel.length > 1 ? 's' : '') + ' · total <b id="cjtot">$ ' + total.toLocaleString('es-AR') + '</b></p><button class="prim" data-acc="cjVer" data-v="1">Ver comprobante con precio</button><button class="sec" data-acc="cjVer" data-v="0">Ver comprobante sin precio</button></div>' : '');
}
function mostrarComprobanteMulti(c, lista, conPrecio) {
  const fila = (k, x) => x ? '<tr><th>' + k + '</th><td>' + esc(x) + '</td></tr>' : '';
  const qrDe = clave => { try { const q = qrcode(0, 'M'); q.addData(FICHA_URL + '#' + normClave(clave)); q.make(); return q.createSvgTag({ cellSize: 3, margin: 0, scalable: true }); } catch (_) { return ''; } };
  const total = lista.reduce((a, i) => a + (i.monto || 0), 0), dias = [...new Set(lista.map(i => +i.s.garantiaDias || 0))];
  const gar = dias.length === 1 ? GARANTIA_TEXTO.replace('{dias}', dias[0]) : GARANTIA_TEXTO.replace('durante {dias} días desde la fecha', 'durante el plazo indicado en cada servicio, desde la fecha de cada uno');
  const bloques = lista.map((i, n) => {
    const eq = eqDe(i.e), v = addDias(i.s.fecha, +i.s.garantiaDias || 0);
    return '<h3>Servicio ' + (n + 1) + ' de ' + lista.length + ' · ' + esc(eq.nombre) + '</h3><table>' + fila('Fecha', fechaCorta(i.s.fecha)) + fila('Equipo', (eq.nombre + ' ' + (i.e.marca || '') + ' ' + (i.e.modelo || '')).trim()) + fila('Clave del equipo', fmtClave(i.e.id)) + fila('Técnico', i.s.tecnico) + fila('Trabajo realizado', fnc((i.s.items && i.s.items.length ? i.s.items.join(', ') + '. ' : '') + (i.s.detalle || ''))) + fila('Motivo / falla', i.s.motivo) + (conPrecio ? fila('Importe', '$ ' + Math.round(i.monto).toLocaleString('es-AR')) : '') + fila('Garantía', i.s.garantiaDias + ' días, vence el ' + fechaCorta(v)) + '</table>';
  }).join('');
  const old = document.getElementById('comp'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'comp';
  d.innerHTML = '<div class="barra"><button id="cpdf" disabled>Preparando PDF…</button><button class="sec" id="cimp">Imprimir</button><button class="sec" id="ccer">Cerrar</button></div>' +
    '<div class="ch"><img src="' + NEGOCIO.logo + '" alt="" onerror="this.remove()"><div><h1>' + NEGOCIO.nombre + '</h1><p>' + esc(NEGOCIO.direccion) + '<br>WhatsApp: Mauricio 11 6571-1314 · Bruno 11 6748-9192<br>' + NEGOCIO.web + ' · ' + NEGOCIO.instagram + '</p></div></div>' +
    '<h2>Comprobante de service</h2><table>' + fila('Cliente', c.nombre) + '</table>' + bloques +
    (conPrecio ? '<table style="margin-top:10px">' + fila('Total', '$ ' + Math.round(total).toLocaleString('es-AR')) + '</table>' : '') +
    '<div class="qrb" style="flex-wrap:wrap">' + lista.map(i => '<div style="text-align:center;font-size:.75rem">' + qrDe(i.e.id) + '<br>' + esc(eqDe(i.e).nombre) + '</div>').join('') + '<p>Escaneá cada código para ver el historial y la garantía de ese equipo online.</p></div>' +
    '<h3>Condiciones de la garantía</h3><p class="cg">' + esc(gar) + '</p><p class="pie">Este comprobante acredita los servicios realizados y no es una factura. Fichas online: ' + NEGOCIO.web + ' (claves ' + lista.map(i => fmtClave(i.e.id)).join(' y ') + ').</p>';
  document.body.appendChild(d); document.body.classList.add('vcomp'); window.scrollTo(0, 0);
  document.getElementById('ccer').onclick = () => { d.remove(); document.body.classList.remove('vcomp'); };
  document.getElementById('cimp').onclick = () => window.print();
  compPdfListo('Comprobante-' + lista.map(i => fmtClave(i.e.id)).join('-') + '.pdf', 'Comprobante de service - ' + NEGOCIO.nombre);
}
function mostrarComprobante(e, s, monto) {
  const eq = eqDe(e), v = addDias(s.fecha, +s.garantiaDias || 0);
  const fila = (k, x) => x ? '<tr><th>' + k + '</th><td>' + esc(x) + '</td></tr>' : '';
  let qr = ''; try { const q = qrcode(0, 'M'); q.addData(FICHA_URL + '#' + normClave(e.id)); q.make(); qr = q.createSvgTag({ cellSize: 3, margin: 0, scalable: true }); } catch (_) {}
  const old = document.getElementById('comp'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'comp';
  d.innerHTML = '<div class="barra"><button id="cpdf" disabled>Preparando PDF…</button><button class="sec" id="cimp">Imprimir</button><button class="sec" id="ccer">Cerrar</button></div>' +
    '<div class="ch"><img src="' + NEGOCIO.logo + '" alt="" onerror="this.remove()"><div><h1>' + NEGOCIO.nombre + '</h1><p>' + esc(NEGOCIO.direccion) + '<br>WhatsApp: Mauricio 11 6571-1314 · Bruno 11 6748-9192<br>' + NEGOCIO.web + ' · ' + NEGOCIO.instagram + '</p></div></div>' +
    '<h2>Comprobante de service</h2><table>' + fila('Fecha', fechaCorta(s.fecha)) + fila('Cliente', e.clienteNombre) + fila('Equipo', (eq.nombre + ' ' + (e.marca || '') + ' ' + (e.modelo || '')).trim()) + fila('Clave del equipo', fmtClave(e.id)) + fila('Técnico', s.tecnico) + fila('Trabajo realizado', fnc((s.items && s.items.length ? s.items.join(', ') + '. ' : '') + (s.detalle || ''))) + fila('Motivo / falla', s.motivo) + (monto ? fila('Importe', '$ ' + Math.round(monto).toLocaleString('es-AR')) : '') + fila('Garantía', s.garantiaDias + ' días, vence el ' + fechaCorta(v)) + '</table>' +
    '<div class="qrb">' + qr + '<p>Escaneá este código para ver el historial y la garantía de tu equipo online.</p></div>' +
    '<h3>Condiciones de la garantía</h3><p class="cg">' + esc(GARANTIA_TEXTO.replace('{dias}', s.garantiaDias)) + '</p><p class="pie">Este comprobante acredita el servicio realizado y no es una factura. Ficha online: ' + NEGOCIO.web + ' (clave ' + fmtClave(e.id) + ').</p>';
  document.body.appendChild(d); document.body.classList.add('vcomp'); window.scrollTo(0, 0);
  document.getElementById('ccer').onclick = () => { d.remove(); document.body.classList.remove('vcomp'); };
  document.getElementById('cimp').onclick = () => window.print();
  compPdfListo('Comprobante-' + fmtClave(e.id) + '-' + s.fecha + '.pdf', 'Comprobante de service - ' + NEGOCIO.nombre);
}
async function compPdfListo(nombre, titulo) {
  const b = document.getElementById('cpdf'); if (!b) return;
  try {
    await cargarJs('vendor/html2canvas.min.js?v=1'); await cargarJs('vendor/jspdf.umd.min.js?v=1');
    await new Promise(r => setTimeout(r, 400));
    const el = document.getElementById('comp'); if (!el) return;
    const cv = await window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 760, onclone: doc => { doc.body.classList.add('vcomp'); const c = doc.getElementById('comp'); c.style.cssText += ';position:static;overflow:visible;height:auto;max-height:none;width:760px;max-width:760px;margin:0;padding:24px;'; const br = c.querySelector('.barra'); if (br) br.remove(); } });
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }); const W = 210, H = 297; let w = W, h = cv.height * W / cv.width; if (h > H) { w = W * H / h; h = H; }
    pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', (W - w) / 2, 0, w, h);
    const blob = pdf.output('blob'), f = new File([blob], nombre, { type: 'application/pdf' });
    b.disabled = false; b.textContent = 'Guardar o enviar PDF';
    b.onclick = async () => {
      try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: titulo }); return; } } catch (er) { if (er && er.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    };
  } catch (er) { b.textContent = 'No se pudo armar el PDF'; }
}

// ---------------- Presupuestos ----------------
const $$ = n => '$' + Math.round(+n || 0).toLocaleString('es-AR');
const PRES_DEF = { mo: ['Instalación de aire acondicionado', 'Desinstalación de aire acondicionado', 'Mano de obra'], mat: ['Ménsulas', 'Aislante térmico', 'Caño de cobre', 'Cable de conexión', 'Cinta y accesorios', 'Bomba de condensado'] };
// Cómo se dice cada ítem dentro de la oración
function idSeguro() { const a = crypto.getRandomValues(new Uint8Array(14)); return Array.from(a, x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join(''); }
function fnc(t) { return String(t || '').replace(/\bandando\b/gi, m => m[0] === 'A' ? 'Funcionando' : 'funcionando'); }
const PRES_FRASE = { 'instalación de aire acondicionado': 'Instalación completa de equipo de aire acondicionado, con los materiales correspondientes. Incluye sellado de tuercas, drenaje, vacío de la tubería de conexión y verificación con manómetro y vacuómetro, dejando el equipo probado y en correcto funcionamiento.', 'desinstalación de aire acondicionado': 'Desinstalación de equipo de aire acondicionado ya instalado, con el descolgado de la unidad exterior y de todas sus partes, dejando el lugar libre y prolijo para la colocación del equipo nuevo.', 'mano de obra': 'Mano de obra profesional incluida.' };
const EQ_PRES = {
  aire: 'Aire acondicionado', lavarropas: 'Lavarropas', heladera: 'Heladera', horno: 'Horno', cocina: 'Cocina', calefon: 'Calefón', secarropas: 'Secarropas', lavavajillas: 'Lavavajillas', estufa: 'Estufa', otro: 'Otro'
};
const PRES_EQ = {
  lavarropas: ['Cambio de bomba de desagote', 'Cambio de soportes con rodamientos', 'Cambio de fuelle de puerta', 'Cambio de amortiguadores', 'Cambio de correa', 'Cambio de motor', 'Cambio de plaqueta', 'Cambio de traba de puerta', 'Cambio de válvula de carga de agua', 'Cambio de resistencia', 'Limpieza y mantenimiento general'],
  heladera: ['Carga de gas refrigerante', 'Cambio de resistencia de descongelamiento', 'Cambio de burlete', 'Cambio de termostato', 'Cambio de placa o timer', 'Cambio de motor ventilador', 'Cambio de relé y protector térmico', 'Cambio de compresor'],
  horno: ['Cambio de termocupla', 'Cambio de chispero', 'Cambio de resistencia', 'Cambio de bisagras', 'Cambio de válvula', 'Cambio de perillas', 'Limpieza y mantenimiento general'],
  cocina: ['Cambio de termocupla', 'Cambio de chispero', 'Cambio de quemador', 'Cambio de válvula', 'Cambio de perillas', 'Cambio de bisagras', 'Limpieza y mantenimiento general'],
  calefon: ['Mantenimiento general del calefón', 'Cambio de termocupla', 'Cambio de piloto', 'Cambio de camisa', 'Cambio de serpentina', 'Cambio de membrana', 'Cambio de válvula de gas'],
  secarropas: ['Cambio de correa', 'Cambio de rodamientos', 'Cambio de resistencia', 'Limpieza y mantenimiento general'],
  lavavajillas: ['Cambio de bomba', 'Cambio de brazo rociador', 'Limpieza y mantenimiento general'],
  estufa: ['Cambio de termocupla', 'Cambio de piloto', 'Cambio de válvula', 'Limpieza y mantenimiento general'],
  otro: []
};
const NOTAS_DEF = 'Forma de pago: a convenir. Los precios pueden variar si cambian las condiciones de la obra. Los materiales no incluidos en el detalle se presupuestan aparte.';
const minus = s => s.charAt(0).toLowerCase() + s.slice(1);
// Numeración correlativa compartida: M-0001, B-0002… (la letra dice quién lo hizo). Si se borra el último, ese número se reutiliza.
const sigNumero = letra => { let m = 0; S.presup.forEach(x => { const r = /^[MB]-(\d+)$/.exec(x.numero || ''); if (r) m = Math.max(m, +r[1]); }); return letra + '-' + String(m + 1).padStart(4, '0'); };
function presNuevo(id) {
  return { id, numero: sigNumero(S.tec.letra), fecha: hoyISO(), validez: 15, cliente: { nombre: '', tel: '', dir: '' }, tecnico: S.tec.nombre, items: [], precio: '', texto: '', textoEditado: false, notas: NOTAS_DEF, estado: 'pendiente', eq: 'aire' };
}
const catKey = (sec, t) => !t || t === 'aire' ? sec : sec + '_' + t;
const baseCat = (sec, t) => !t || t === 'aire' ? PRES_DEF[sec] : sec === 'mo' ? (PRES_EQ[t] || []) : [];
function catDe(sec, t) {
  t = t || (S.p && S.p.pres && S.p.pres.eq) || 'aire';
  const g = (S.presCat[catKey(sec, t)] || []).map(x => typeof x === 'string' ? x : x.n); const set = new Set(g.map(x => x.toLowerCase()));
  baseCat(sec, t).forEach(n => { if (!set.has(n.toLowerCase())) g.push(n); });
  return g;
}
function presRedactar(p) {
  if (p.textoEditado) return;
  if (p.eq && p.eq !== 'aire') {
    const mo = p.items.filter(i => i.sec === 'mo' && i.desc.trim()).map(i => i.desc.trim().replace(/\.$/, ''));
    const nom = (EQ_PRES[p.eq] || 'equipo').toLowerCase();
    const t = mo.length ? ['Reparación de ' + nom + ', con los siguientes trabajos:'].concat(mo.map(x => '• ' + x.charAt(0).toUpperCase() + x.slice(1) + '.'), ['Incluye mano de obra y repuestos, con prueba final de funcionamiento, dejando el equipo funcionando correctamente.']).join('\n') : '';
    p.texto = t; const e = $('ptexto'); if (e) e.value = t; return;
  }
  const orden = x => /^desinstal/i.test(x.desc.trim()) ? 0 : 1;
  const mo = p.items.filter(i => i.sec === 'mo' && i.desc.trim()).sort((x, y) => orden(x) - orden(y));
  const t = mo.map(i => PRES_FRASE[i.desc.trim().toLowerCase()] || (i.desc.trim().charAt(0).toUpperCase() + i.desc.trim().slice(1).replace(/\.$/, '') + '.')).join('\n');
  p.texto = t; const e = $('ptexto'); if (e) e.value = t;
}
const PRES_URL = 'https://servicehogarbelgrano.com.ar/presupuesto.html#';
function presPublicar(p) {
  const pub = { numero: p.numero, fecha: p.fecha, validez: +p.validez || 0, cliente: p.cliente.nombre || '', tecnico: p.tecnico, texto: p.texto || '', mat: p.items.filter(i => i.sec === 'mat' && i.desc.trim()).map(i => i.desc.trim()), eq: p.eq || 'aire', precio: +p.precio || 0, notas: p.notas || '' };
  if (!S.pub[p.id]) pub.estado = 'pendiente';
  setDoc(doc(db, 'presupuestos_pub', p.id), pub, { merge: true }).catch(() => {});
}
function presValido(p) {
  const m = !String(p.cliente.nombre || '').trim() ? 'Falta el nombre del cliente.' : !p.items.some(i => i.desc.trim()) && !String(p.texto || '').trim() ? 'Agregá al menos un trabajo.' : (String(p.precio === undefined || p.precio === null ? '' : p.precio).trim() === '' || isNaN(+p.precio) || +p.precio < 0) ? 'Poné el precio. Si no tiene costo (por ejemplo, para una aseguradora), escribí 0.' : +p.precio > 500000000 ? 'El precio parece demasiado grande. Revisalo.' : !(+p.validez >= 1 && +p.validez <= 365) ? 'La validez tiene que ser entre 1 y 365 días.' : '';
  if (m) { S.msg = m; pintar(); window.scrollTo(0, 0); return false; }
  return true;
}
function presGuardar() {
  const p = S.p.pres; if (!p) return;
  if (!p.enviado) { p.items.forEach(i => { i.desc = fnc(i.desc); }); p.texto = fnc(p.texto); p.notas = fnc(p.notas); p.precio = String(p.precio === undefined || p.precio === null ? '' : p.precio).trim() === '' ? '' : Math.round(+p.precio || 0); }
  p.items = p.items.filter(i => i.desc.trim());
  if (!S.presup.some(x => x.id === p.id) && S.presup.some(x => x.numero === p.numero)) p.numero = sigNumero(p.numero.charAt(0));
  const limpio = { ...p, tipo: 'presupuesto' }; delete limpio.id;
  if (p.enviado) presPublicar(p);
  setDoc(doc(db, 'config', 'pres_' + p.id), limpio).catch(() => { S.msg = 'No se pudo guardar el presupuesto.'; pintar(); });
  const i = S.presup.findIndex(x => x.id === p.id), copia = { ...limpio, id: p.id }; if (i >= 0) S.presup[i] = copia; else S.presup.push(copia);
  const cat = { mo: catDe('mo', p.eq).slice(), mat: catDe('mat', p.eq).slice() }; let cambio = false;
  p.items.forEach(it => { const l = cat[it.sec]; if (!l.some(x => x.toLowerCase() === it.desc.trim().toLowerCase())) { l.push(it.desc.trim()); cambio = true; } });
  if (cambio) { S.presCat = { ...S.presCat, [catKey('mo', p.eq)]: cat.mo.slice(0, 40), [catKey('mat', p.eq)]: cat.mat.slice(0, 40) }; setDoc(doc(db, 'config', 'presCat'), S.presCat).catch(() => {}); }
}
// ===== IA (Gemini vía Firebase AI Logic). App aparte con SDK 12 para no tocar el resto. =====
const SDK_IA = 'https://www.gstatic.com/firebasejs/12.6.0/';
let IA = null;
const MODELOS_IA = ['gemini-3.6-flash', 'gemini-3.5-flash-lite']; // si el primero está saturado o lo retiran, usa el siguiente
async function modeloIA() {
  if (IA) return IA;
  const A = await import(SDK_IA + 'firebase-app.js'), M = await import(SDK_IA + 'firebase-ai.js');
  const a = A.getApps().find(x => x.name === 'ia') || A.initializeApp(firebaseConfig, 'ia');
  try { const C = await import(SDK_IA + 'firebase-app-check.js'); C.initializeAppCheck(a, { provider: new C.ReCaptchaEnterpriseProvider(RECAPTCHA_KEY), isTokenAutoRefreshEnabled: true }); } catch (_) {}
  const ai = M.getAI(a, { backend: new M.GoogleAIBackend() });
  IA = MODELOS_IA.map(n => M.getGenerativeModel(ai, { model: n, generationConfig: { responseMimeType: 'application/json', temperature: 0.3 } }));
  return IA;
}
async function pedirIA(prompt, b64, mime, paso) {
  const di = x => { try { paso && paso(x); } catch (_) {} };
  di('Cargando la IA…');
  const ms = await Promise.race([modeloIA(), new Promise((_, ko) => setTimeout(() => ko(new Error('timeout cargando la IA (SDK o App Check)')), 20000))]); let r, ult;
  for (let k = 0; k < ms.length; k++) {
    const m = ms[k]; di('Consultando ' + MODELOS_IA[k] + '…');
    try { r = await Promise.race([m.generateContent(b64 ? [prompt, { inlineData: { data: b64, mimeType: mime } }] : [prompt]), new Promise((_, ko) => setTimeout(() => ko(new Error('timeout ' + MODELOS_IA[k])), 30000))]); break; }
    catch (e) { ult = e; if (!/\b(404|429|500|503)\b|demand|overloaded|unavailable|timeout|no longer/i.test(String(e && e.message || e))) throw e; }
  }
  if (!r) throw ult;
  let t = r.response.text().trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
  return JSON.parse(t);
}
function errIA(e) {
  const m = String(e && e.message || e), det = ' [' + m.replace(/\s+/g, ' ').slice(0, 140) + ']';
  if (/permission|403|not enabled|has not been used|API_NOT|firebasevertexai|SERVICE_DISABLED/i.test(m)) return 'La IA todavía no está activada en Firebase.' + det;
  if (/429|quota|RESOURCE_EXHAUSTED/i.test(m)) return 'Se llegó al límite gratis de la IA por hoy. Probá más tarde.' + det;
  if (/500|503|demand|overloaded|timeout/i.test(m)) return 'La IA está muy ocupada ahora. Probá de nuevo en un rato.' + det;
  if (/JSON/i.test(m)) return 'La IA respondió algo raro. Probá de nuevo.' + det;
  return 'No se pudo (' + m.slice(0, 120) + ').';
}
const aB64 = blob => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => ko(new Error('leer')); r.readAsDataURL(blob); });
// --- Dictado de presupuesto ---
let REC = null;
function dictarHTML() {
  const d = S.dict || {};
  const bt = d.estado === 'grabando' ? '<button class="prim grande" style="background:#b91c1c" data-acc="dictar">⏹ Terminar y armar presupuesto</button>' : d.estado === 'pensando' ? '<button class="prim grande" disabled>Armando presupuesto…</button>' : '<button class="prim grande" data-acc="dictar">🎤 Dictar presupuesto</button>';
  return '<div class="card">' + bt + '<small>' + (d.estado === 'grabando' ? 'Grabando… contá el trabajo, el equipo, el cliente y el precio. Máximo 2 minutos.' : 'Contá el trabajo con tus palabras. Lo ordena, usa tus ítems y lo redacta prolijo. Lo revisás antes de mandarlo.') + '</small>' + (d.msg ? '<p class="' + (d.ok ? '' : 'err') + '">' + esc(d.msg) + '</p>' : '') + '</div>';
}
async function dictarToggle() {
  const p = S.p && S.p.pres; if (!p || p.enviado) return;
  if (REC && REC.state === 'recording') { REC.stop(); return; }
  if (!navigator.mediaDevices || !window.MediaRecorder) { S.dict = { msg: 'Este celular no deja grabar desde la app.' }; pintar(); return; }
  let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { S.dict = { msg: 'No hay permiso para usar el micrófono. Activalo en Ajustes y probá de nuevo.' }; pintar(); return; }
  const tipo = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  const partes = []; REC = tipo ? new MediaRecorder(st, { mimeType: tipo }) : new MediaRecorder(st);
  REC.ondataavailable = e => { if (e.data && e.data.size) partes.push(e.data); };
  const tope = setTimeout(() => { if (REC && REC.state === 'recording') REC.stop(); }, 120000);
  REC.onstop = async () => {
    clearTimeout(tope); st.getTracks().forEach(t => t.stop());
    const mime = (REC.mimeType || tipo || 'audio/mp4').split(';')[0]; const blob = new Blob(partes, { type: mime }); REC = null;
    if (blob.size < 2000) { S.dict = { msg: 'No se escuchó nada. Probá de nuevo.' }; pintar(); return; }
    S.dict = { estado: 'pensando' }; pintar();
    try { const r = await pedirIA(promptPres(p), await aB64(blob), mime); aplicarDictado(r); }
    catch (e) { S.dict = { msg: errIA(e) }; pintar(); }
  };
  REC.start(1000); S.dict = { estado: 'grabando' }; pintar();
}
function promptPres(p) {
  const cats = Object.keys(EQ_PRES).map(k => '- ' + k + ' (' + EQ_PRES[k] + '): trabajos = ' + JSON.stringify(catDe('mo', k)) + (catDe('mat', k).length ? '; materiales = ' + JSON.stringify(catDe('mat', k)) : '')).join('\n');
  return 'Sos el asistente de presupuestos de Service Hogar Belgrano, un servicio técnico de electrodomésticos y aires acondicionados en Belgrano, CABA. ' +
    'Escuchá el audio del técnico (español rioplatense) y armá un presupuesto. Respondé SOLO un JSON con esta forma: ' +
    '{"eq":"<una de: ' + Object.keys(EQ_PRES).join(', ') + '>","cliente":{"nombre":"","tel":"","dir":""},"items":[{"sec":"mo|mat","desc":""}],"texto":"","precio":0,"notas":""}.\n' +
    'Reglas:\n1) "items" con sec "mo" son trabajos/mano de obra; "mat" son materiales o repuestos incluidos.\n' +
    '2) Si un trabajo coincide con un ítem del catálogo de ese equipo, usá EXACTAMENTE ese texto. Si no existe, creá un ítem nuevo con una frase completa, prolija y profesional, empezando con mayúscula y sin punto final (ej.: "Cambio de capacitor de arranque del compresor").\n' +
    '3) "texto": la descripción del trabajo para el cliente, redactada profesional y clara, en español rioplatense neutro (sin voseo informal ni muletillas), una oración por línea separadas con \\n, sin precios. Nunca uses la palabra "andando": usá "funcionando".\n' +
    '4) "precio": número entero en pesos argentinos del total que dijo el técnico ("40 mil" = 40000, "ciento veinte lucas" = 120000). Si no dijo precio, 0. Si dijo varios montos, sumalos.\n' +
    '5) Datos del cliente solo si los dijo; si no, dejalos vacíos. No inventes nada.\n' +
    '6) "notas": solo aclaraciones que dijo el técnico (garantía, plazos, forma de pago); si no dijo nada, vacío.\n' +
    'Equipo elegido ahora en pantalla: ' + (p.eq || 'aire') + ' (usalo si el audio no dice otro).\nCatálogo por equipo:\n' + cats;
}
function aplicarDictado(r) {
  const p = S.p && S.p.pres; if (!p || p.enviado || !r) return;
  if (p.items.some(i => i.desc.trim()) && !confirm('Ya hay ítems cargados. ¿Reemplazarlos por lo que dictaste?')) { S.dict = {}; pintar(); return; }
  const eq = EQ_PRES[r.eq] ? r.eq : (p.eq || 'aire'); p.eq = eq;
  const c = r.cliente || {}; ['nombre', 'tel', 'dir'].forEach(k => { if (c[k] && !String(p.cliente[k] || '').trim()) p.cliente[k] = String(c[k]).trim(); });
  p.items = (Array.isArray(r.items) ? r.items : []).filter(i => i && String(i.desc || '').trim()).map(i => ({ sec: i.sec === 'mat' ? 'mat' : 'mo', desc: fnc(String(i.desc).trim().replace(/\.$/, '')) }));
  if (String(r.texto || '').trim()) { p.texto = fnc(String(r.texto).trim()); p.textoEditado = true; } else { p.textoEditado = false; presRedactar(p); }
  const pr = Math.round(+r.precio || 0); if (pr > 0) p.precio = pr;
  if (String(r.notas || '').trim()) p.notas = (p.notas ? p.notas + '\n' : '') + fnc(String(r.notas).trim());
  const nuevos = p.items.filter(i => !catDe(i.sec, eq).some(x => x.toLowerCase() === i.desc.toLowerCase())).length;
  S.dict = { ok: true, msg: 'Listo. Revisalo y tocá Guardar.' + (nuevos ? ' Hay ' + nuevos + ' ítem' + (nuevos > 1 ? 's nuevos' : ' nuevo') + ' que se suman a tu lista al guardar.' : '') };
  pintar();
}
// --- Foto de la etiqueta ---
async function fotoIA(file) {
  let im, w, h;
  if (window.createImageBitmap) { try { im = await createImageBitmap(file); w = im.width; h = im.height; } catch (_) { im = null; } }
  if (!im) { const url = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(new Error('leer')); r.readAsDataURL(file); }); im = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('foto')); i.src = url; }); w = im.naturalWidth || im.width; h = im.naturalHeight || im.height; }
  const k = Math.min(1, 1600 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); if (im.close) im.close();
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}
document.addEventListener('change', async ev => {
  const t = ev.target; if (!t || t.id !== 'fotoEtq') return;
  const f = t.files && t.files[0]; if (!f) return;
  const est = () => $('etqEst'), say = (m, ok) => { const e = est(); if (e) e.innerHTML = '<p class="' + (ok ? '' : 'err') + '">' + esc(m) + '</p>'; };
  say('Leyendo la etiqueta…', true);
  try {
    const r = await pedirIA('Es la foto de la etiqueta o chapa de un electrodoméstico o aire acondicionado. Respondé SOLO un JSON: {"tipo":"<una de: ' + EQUIPOS.map(x => x.id).join(', ') + ', o vacío>","marca":"","modelo":"","serie":"","legible":true}. "modelo" es el código de modelo (Model, Mod., Modelo); "serie" es el número de serie (S/N, Serial, N° de serie), no el código de barras de otra cosa. Copiá los códigos exactos, respetando letras y números. Si un dato no se lee con seguridad, dejalo vacío. "legible" false si la foto no se puede leer.', await fotoIA(f), 'image/jpeg');
    const puse = [];
    [['marca', 'marca'], ['modelo', 'modelo'], ['serie', 'serie']].forEach(([k, id]) => { const v = String(r[k] || '').trim(); const el = $(id); if (v && el) { el.value = v; puse.push(k); } });
    if (r.tipo && EQ[r.tipo] && !pickEq) { pickEq = r.tipo; document.querySelectorAll('#app .eqb').forEach(b => b.classList.toggle('sel', b.dataset.v === pickEq)); puse.push('tipo'); }
    if (!puse.length || r.legible === false) say('No se pudo leer bien la etiqueta. Probá otra foto más cerca y con luz, o completalo a mano.');
    else say('Completé: ' + puse.join(', ') + '. Revisá que esté bien antes de guardar.', true);
  } catch (e) { say(errIA(e)); }
});
function vPresupuestos() {
  const l = S.presup.filter(x => S.filtro === 'todos' || x.tecnico === S.tec.nombre).sort((a, b) => (b.fecha + b.numero).localeCompare(a.fecha + a.numero)).slice(0, 80);
  const col = { pendiente: 'Pendiente', aceptado: 'Aceptado', rechazado: 'Rechazado', pensando: 'Lo está pensando' };
  const ef = p => { const u = S.pub[p.id]; return u && (u.estado === 'aceptado' || u.estado === 'pensando') ? u.estado : p.estado; };
  return '<div class="top"><h1>Presupuestos</h1>' + filtroHTML() + '</div><button class="prim grande" data-acc="nuevoPres">+ Nuevo presupuesto</button><div class="card">' +
    (l.length ? l.map(p => '<div class="fila clic" data-acc="abrirPres" data-id="' + p.id + '"><div><b>' + esc(p.cliente && p.cliente.nombre || 'Sin nombre') + '</b><br><small>' + esc(p.numero) + ' · ' + fechaCorta(p.fecha) + ' · ' + (col[ef(p)] || 'Pendiente') + (S.pub[p.id] && S.pub[p.id].vistoTs ? ' · Visto' : '') + (S.filtro === 'todos' ? ' · ' + esc(p.tecnico) : '') + '</small></div><div class="bts"><b>' + $$(p.precio) + '</b>' + (p.enviado ? '<button class="chico gris" disabled>Enviado</button>' : '<button class="chico" data-acc="abrirPres" data-id="' + p.id + '">Editar</button>') + '</div></div>').join('') : '<p class="vacio">Todavía no hiciste presupuestos.</p>') + '</div>';
}
function vPresupuesto() {
  const p = S.p.pres; if (!p) return '';
  const L = !!p.enviado, D = L ? ' disabled' : '';
  const bloque = (sec, tit) => {
    const filas = p.items.map((it, i) => it.sec !== sec ? '' : '<div class="fi pl"><input class="pd" data-pf="desc" data-i="' + i + '" placeholder="Descripción" value="' + esc(it.desc) + '"' + D + '>' + (L ? '' : '<button class="x" aria-label="Quitar" data-acc="presDel" data-i="' + i + '">×</button>') + '</div>').join('');
    const usados = new Set(p.items.filter(i => i.sec === sec).map(i => i.desc.toLowerCase()));
    const chips = L ? '' : catDe(sec).filter(n => !usados.has(n.toLowerCase())).slice(0, 14).map(n => '<button class="chip2" data-acc="presAdd" data-sec="' + sec + '" data-n="' + esc(n) + '">+ ' + esc(n) + '</button>').join('');
    return '<div class="gt">' + tit + '</div><div class="grupo pg">' + filas + '<div class="chips">' + chips + (L ? '' : '<button class="chip2 on" data-acc="presAdd" data-sec="' + sec + '">+ Otro</button>') + '</div></div>';
  };
  return '<div class="top"><h1>' + (S.p.nuevo ? 'Nuevo presupuesto' : 'Presupuesto') + '</h1><small>' + esc(p.numero) + '</small></div>' + (L ? '<div class="bloq">Enviado por WhatsApp el ' + fechaCorta(new Date(p.enviado).toISOString().slice(0, 10)) + '. Ya no se puede editar (el estado sí).</div>' : '') +
    (L ? '' : dictarHTML()) +
    '<div class="gt">Cliente</div><div class="grupo"><div class="fi col"><input data-pt="nombre" placeholder="Nombre" value="' + esc(p.cliente.nombre) + '" autocomplete="off"' + D + '><input data-pt="tel" type="tel" placeholder="Teléfono (para mandarlo por WhatsApp)" value="' + esc(p.cliente.tel) + '" autocomplete="off"' + D + '><input data-pt="dir" placeholder="Dirección o lugar de la instalación" value="' + esc(p.cliente.dir) + '" autocomplete="off"' + D + '></div></div>' +
    '<div class="gt">Equipo</div><div class="grupo pg"><div class="chips">' + Object.keys(EQ_PRES).map(k => '<button class="chip2' + ((p.eq || 'aire') === k ? ' on' : '') + '" data-acc="presEq" data-v="' + k + '"' + D + '>' + EQ_PRES[k] + '</button>').join('') + '</div></div>' +
    bloque('mo', 'Trabajo a realizar') + bloque('mat', (p.eq || 'aire') === 'aire' ? 'Materiales incluidos' : 'Repuestos incluidos (opcional)') +
    '<div class="gt">Texto del presupuesto</div><div class="grupo"><div class="fi col"><textarea id="ptexto" data-pt="texto" rows="4" placeholder="Se arma solo con los ítems que agregues"' + D + '>' + esc(p.texto) + '</textarea>' + (L ? '' : '<small>Se redacta solo con los ítems. Si lo cambiás a mano, se respeta tu texto.</small><button class="lnk" data-acc="presRegen">Volver a redactar automático</button>') + '</div></div>' +
    '<div class="gt">Precio</div><div class="grupo"><div class="fi tot"><div class="ft"><b>Precio total</b><small>Un solo precio por todo lo detallado.</small></div><span class="nm"><input data-pt="precio" type="number" inputmode="decimal" placeholder="0" value="' + esc(p.precio) + '"' + D + '><b id="pfmt" class="pfmt">' + (+p.precio ? $$(p.precio) : '') + '</b></span></div></div>' +
    '<div class="gt">Condiciones</div><div class="grupo"><div class="fi"><div class="ft"><b>Válido por</b></div><span class="nm"><input data-pt="validez" type="number" inputmode="numeric" value="' + esc(p.validez) + '"' + D + '><em>días</em></span></div><div class="fi col"><textarea data-pt="notas" rows="4" placeholder="Condiciones o aclaraciones"' + D + '>' + esc(p.notas) + '</textarea></div><div class="fi"><div class="ft"><b>Estado</b></div><div class="seg">' + [['pendiente', 'Pendiente'], ['pensando', 'Pensando'], ['aceptado', 'Aceptado'], ['rechazado', 'Rechazado']].map(([v, n]) => '<button data-acc="presEstado" data-v="' + v + '" class="' + ((S.pub[p.id] && ['aceptado', 'pensando'].includes(S.pub[p.id].estado) && ['pendiente', 'aceptado', 'pensando'].includes(p.estado) ? S.pub[p.id].estado : p.estado) === v ? 'on' : '') + '">' + n + '</button>').join('') + '</div></div></div>' +
    '<button class="prim grande" data-acc="presVer">Ver e imprimir presupuesto</button><button class="sec grande" data-acc="presWA">' + (L ? 'Reenviar link por WhatsApp' : 'Enviar por WhatsApp (link)') + '</button><button class="sec grande" data-acc="presPDF">Enviar como PDF (sin botón de aceptar)</button>' + '<button class="sec grande" data-acc="presACliente">Pasar a cliente y crear clave</button><button class="sec grande" data-acc="presGuardar">Guardar</button>' +
    (S.p.nuevo ? '' : '<button class="lnk salir" data-acc="presBorrar" data-id="' + p.id + '">Borrar presupuesto</button>');
}
document.addEventListener('input', ev => {
  if (ev.target.id === 'cobro') { const c = $('cfmt'); if (c) c.textContent = +ev.target.value ? $$(ev.target.value) : ''; return; }
  const el = ev.target, p = S.p && S.p.pres; if (!p || p.enviado || S.vista !== 'presupuesto') return;
  if (el.dataset.pf) { p.items[+el.dataset.i].desc = el.value; presRedactar(p); }
  else if (el.dataset.pt) { const k = el.dataset.pt; if (['nombre', 'tel', 'dir'].includes(k)) p.cliente[k] = el.value; else { p[k] = el.value; if (k === 'texto') p.textoEditado = true; if (k === 'precio') { const f = $('pfmt'); if (f) f.textContent = el.value !== '' && +el.value === 0 ? 'Sin cargo' : +el.value ? $$(el.value) : ''; } } }
});
function mostrarPresupuesto(p, conPdf) {
  const hasta = addDias(p.fecha, +p.validez || 0);
  const lis = s => { const l = p.items.filter(i => i.sec === s && i.desc.trim()); return l.length ? l.map(i => '<li>' + esc(i.desc) + '</li>').join('') : ''; };
  const old = document.getElementById('comp'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'comp'; d.className = 'pres';
  d.innerHTML = '<div class="barra">' + (conPdf ? '<button id="cwa" disabled>Preparando PDF…</button>' : '<button id="cimp">Imprimir o guardar PDF</button>') + (conPdf && conPdf !== 'ver' ? '<button class="sec" id="clk">Mandar solo el link</button>' : '') + '<button class="sec" id="ccer">Cerrar</button></div>' +
    '<div class="pb"><div class="pbh"><img src="' + NEGOCIO.logo + '" alt="" onerror="this.remove()"><div><b>' + NEGOCIO.nombre + '</b><span>Servicio técnico de electrodomésticos y aires acondicionados</span></div></div><div class="pbt"><h1>PRESUPUESTO</h1><span>N° ' + esc(p.numero) + '</span></div></div>' +
    '<div class="pdatos"><div><small>Cliente</small><b>' + esc(p.cliente.nombre || '—') + '</b>' + (p.cliente.tel ? '<span>' + esc(verTel(limpiarTel(p.cliente.tel) || p.cliente.tel)) + '</span>' : '') + (p.cliente.dir ? '<span>' + esc(p.cliente.dir) + '</span>' : '') + '</div><div class="der"><small>Fecha</small><b>' + fechaCorta(p.fecha) + '</b><small>Válido hasta</small><b>' + fechaCorta(hasta) + '</b></div></div>' +
    '<div class="pdet"><h3>Detalle</h3>' + (p.texto ? p.texto.split('\n').filter(x => x.trim()).map(x => '<p>' + esc(x) + '</p>').join('') : '') + (lis('mat') ? (p.eq && p.eq !== 'aire' ? '<h4>Repuestos incluidos</h4>' : '<h4>Materiales incluidos</h4>') + '<ul>' + lis('mat') + '</ul>' : '') + '</div>' +
    '<div class="ptot"><div class="tt"><span>PRECIO TOTAL</span><span>' + (String(p.precio === undefined || p.precio === null ? '' : p.precio).trim() !== '' && +p.precio === 0 ? 'SIN CARGO' : $$(p.precio)) + '</span></div></div>' +
    '<div class="pnotas"><b>Condiciones</b><p>' + esc(p.notas || '') + '</p><p>Presupuesto válido por ' + (+p.validez || 0) + ' días, hasta el ' + fechaCorta(hasta) + '.</p></div>' +
    '<div class="pie2"><span>' + esc(NEGOCIO.direccion) + '</span><span>WhatsApp: Mauricio 11 6571-1314 · Bruno 11 6748-9192</span><span>' + NEGOCIO.web + ' · ' + NEGOCIO.instagram + '</span><em>Este documento es un presupuesto y no es una factura.</em></div>';
  document.body.appendChild(d); document.body.classList.add('vcomp'); window.scrollTo(0, 0);
  document.getElementById('ccer').onclick = () => { d.remove(); document.body.classList.remove('vcomp'); };
  if (conPdf) { const lk = document.getElementById('clk'), t2 = 'Hola ' + primerNombre(p.cliente.nombre) + ', este es el link de tu presupuesto ' + p.numero + ': ' + PRES_URL + p.id + '\nDesde ahí podés aceptarlo o avisarme que lo estás pensando.'; if (lk) lk.onclick = () => { const tel = limpiarTel(p.cliente.tel); if (tel) abrirWA(tel, t2); else if (navigator.share) navigator.share({ text: t2 }).catch(() => {}); else window.open(waLink('', t2), '_blank'); }; presPdfListo(p, conPdf === 'ver'); }
  else document.getElementById('cimp').onclick = () => window.print();
}
function cargarJs(src) { return new Promise((ok, ko) => { if (document.querySelector('script[data-lib="' + src + '"]')) return ok(); const t = document.createElement('script'); t.src = src; t.dataset.lib = src; t.onload = ok; t.onerror = () => ko(new Error('lib')); document.head.appendChild(t); }); }
async function presPdfListo(p, solo) {
  const b = document.getElementById('cwa');
  try {
    await cargarJs('vendor/html2canvas.min.js?v=1'); await cargarJs('vendor/jspdf.umd.min.js?v=1');
    await new Promise(r => setTimeout(r, 400));
    const el = document.getElementById('comp');
    const cv = await window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 760, onclone: doc => { doc.body.classList.add('vcomp'); const c = doc.getElementById('comp'); c.style.cssText += ';position:static;overflow:visible;height:auto;max-height:none;width:760px;max-width:760px;margin:0;'; const br = c.querySelector('.barra'); if (br) br.remove(); } });
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }); const W = 210, H = 297; let w = W, h = cv.height * W / cv.width; if (h > H) { w = W * H / h; h = H; }
    pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', (W - w) / 2, 0, w, h);
    const f = new File([pdf.output('blob')], 'Presupuesto-' + p.numero + '.pdf', { type: 'application/pdf' });
    b.disabled = false; b.textContent = solo ? 'Guardar o enviar PDF' : 'Compartir PDF por WhatsApp';
    b.onclick = solo ? () => {
      if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'Presupuesto ' + p.numero }).catch(() => {});
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }
    } : () => {
      const txt = 'Hola ' + primerNombre(p.cliente.nombre) + ', te paso el presupuesto ' + p.numero + ' de Service Hogar Belgrano.\nPodés verlo y responder desde acá: ' + PRES_URL + p.id;
      if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'Presupuesto ' + p.numero, text: txt }).catch(() => {});
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); const tel = limpiarTel(p.cliente.tel); if (tel) abrirWA(tel, txt + ' (te adjunto el PDF)'); }
    };
  } catch (e) { b.textContent = 'No se pudo armar el PDF — Cerrar y reintentar'; }
}

// ===== Pendientes: la IA lee el chat de WhatsApp y arma el listado de clientes =====
const normTxt = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const esNegocio = q => /service hogar|mauri|bruno|belgrano/i.test(q);
const esNumero = q => /^[+\d][\d\s+()-]{8,}$/.test(q);
function parseChat(texto) {
  const re1 = /^[‎‏]*\[(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(?:([ap])\.?\s?m\.?)?\]\s*/i;
  const re2 = /^[‎‏]*(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2}):(\d{2})\s*(?:([ap])\.?\s?m\.?)?\s*-\s/i;
  const msgs = [];
  for (const ln0 of String(texto).split(/\r?\n/)) {
    const ln = ln0.replace(/[‎‏]/g, ''), m = ln.match(re1) || ln.match(re2);
    if (m) {
      let y = +m[3]; if (y < 100) y += 2000; let h = +m[4]; const ap = (m[6] || '').toLowerCase();
      if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0;
      const ts = y + '-' + String(+m[2]).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0') + 'T' + String(h).padStart(2, '0') + ':' + m[5];
      const resto = ln.slice(m[0].length), i = resto.indexOf(': ');
      msgs.push({ ts, quien: i > 0 ? resto.slice(0, i).replace(/^[~\s]+/, '').trim() : '', lineas: [ln] });
    } else if (msgs.length) msgs[msgs.length - 1].lineas.push(ln);
  }
  return msgs;
}
async function leerZip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('No se pudo abrir el zip.');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true), mejor = null;
  for (let k = 0; k < n; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const met = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lh = v.getUint32(p + 42, true);
    const nombre = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    if (/\.txt$/i.test(nombre) && (!mejor || /_chat\.txt$/i.test(nombre))) mejor = { met, cs, lh };
    p += 46 + nl + el + cl;
  }
  if (!mejor) throw new Error('El zip no trae el chat.');
  const ini = mejor.lh + 30 + v.getUint16(mejor.lh + 26, true) + v.getUint16(mejor.lh + 28, true), datos = u8.subarray(ini, ini + mejor.cs);
  if (mejor.met === 0) return new TextDecoder().decode(datos);
  if (mejor.met !== 8 || typeof DecompressionStream === 'undefined') throw new Error('Este celu no puede abrir el zip. Pegá el texto.');
  return await new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
}
function promptPend(chat, ex) {
  const dia = DIAS[new Date().getDay()];
  const act = ex ? ' DATOS ACTUALES de este cliente (el técnico pudo corregirlos a mano; respetalos salvo que los mensajes digan otra cosa): ' + JSON.stringify({ nombre: ex.nombre, que_hacer: ex.que, equipo: ex.equipo, direccion: ex.dir, visita_fecha: ex.fecha, visita_hora: ex.hora, presupuesto: ex.pres, notas: ex.notas, antes: ex.antes }) + '.' : '';
  return 'Sos el asistente de un técnico de electrodomésticos de Buenos Aires, Argentina. Abajo hay mensajes de un chat de WhatsApp entre el técnico (aparece como "Mauri", "Service Hogar Belgrano" o similar) y un cliente. Leé todo y sacá los datos del trabajo pendiente de este cliente. Hoy es ' + dia + ' ' + hoyISO() + '. Cada mensaje trae su fecha: resolvé "mañana", "el martes" o "la semana que viene" respecto de la fecha de ESE mensaje y devolvé fechas absolutas.' + act +
    ' Respondé SOLO un JSON con estas claves: "nombre" (del cliente, sin símbolos), "que_hacer" (qué hay que hacer ahora, corto), "equipo" (marca y tipo, corto), "direccion" (la más reciente y vigente para ir: calle, altura, piso y depto; "" si no la dio), "direccion_dudosa" (true si aparecen dos o más direcciones distintas y no queda claro cuál es la de la visita), "otras_direcciones" (lista de otras direcciones mencionadas, cada una con una aclaración corta, ej. "casa de la hija"), "visita_fecha" (YYYY-MM-DD de la visita acordada, o ""), "visita_hora" (texto, ej. "14 a 15", o ""), "presupuesto" (texto, ej. "$120.000 a $140.000, a confirmar", o ""), "notas" (quién recibe, cómo paga y otros datos útiles, corto), "por_contestar" (si el último mensaje del cliente tiene una pregunta o pedido sin responder, resumilo con su fecha; si no, ""), "antes" (trabajos anteriores ya hechos, con fecha, o ""), "cerrado" (true si el trabajo ya se hizo y no queda nada pendiente). Los audios y las fotos no se ven en el texto: no inventes nada que no esté escrito. Si un dato no aparece, dejalo vacío.\n\nCHAT:\n' + chat;
}
function guardarPend(r, ex, tel, nombreChat, ult) {
  const hoy = hoyISO(), s = x => String(x == null ? '' : x).trim(), cambios = [];
  const id = ex ? ex.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const dir = s(r.direccion) || (ex && ex.dir) || '';
  let dirs = (ex && ex.direcciones) || [], conf = !!r.direccion_dudosa, prev = (ex && ex.dirPrev) || '';
  if (ex && ex.dir && s(r.direccion) && normTxt(ex.dir) !== normTxt(r.direccion)) { dirs = [{ dir: ex.dir, hasta: hoy }, ...dirs].slice(0, 6); conf = true; prev = ex.dir; cambios.push('dirección'); }
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(s(r.visita_fecha)) ? s(r.visita_fecha) : '';
  const d = {
    tipo: 'pendiente', tecnico: ex ? ex.tecnico : S.tec.nombre,
    nombre: s(r.nombre) || (ex && ex.nombre) || nombreChat || 'Sin nombre', tel: tel || (ex && ex.tel) || '',
    que: s(r.que_hacer) || (ex && ex.que) || '', equipo: s(r.equipo) || (ex && ex.equipo) || '',
    dir, direcciones: dirs, confirmarDir: conf, dirPrev: conf ? prev : '', otrasDir: Array.isArray(r.otras_direcciones) ? r.otras_direcciones.slice(0, 4).map(s).filter(Boolean) : [],
    fecha: iso || (ex && ex.fecha) || '', hora: s(r.visita_hora) || (ex && ex.hora) || '',
    pres: s(r.presupuesto) || (ex && ex.pres) || '', notas: s(r.notas) || (ex && ex.notas) || '',
    porContestar: s(r.por_contestar), antes: s(r.antes) || (ex && ex.antes) || '', cerrado: !!r.cerrado,
    ultMsg: ult || (ex && ex.ultMsg) || '', actualizado: Date.now(), creado: ex ? (ex.creado || Date.now()) : Date.now()
  };
  if (ex) { if (d.que !== ex.que) cambios.push('qué hacer'); if (d.fecha !== ex.fecha || d.hora !== ex.hora) cambios.push('fecha de visita'); if (d.pres !== ex.pres) cambios.push('presupuesto'); }
  setDoc(doc(db, 'config', 'pend_' + id), d).catch(() => {});
  const i = S.pend.findIndex(x => x.id === id); const loc = { id, ...d }; if (i >= 0) S.pend[i] = loc; else S.pend.push(loc);
  return { nombre: d.nombre, nuevo: !ex, cambios };
}
function fechaVisita(iso, hora) {
  if (!iso) return '';
  const h = hoyISO(); let t;
  if (iso === h) t = 'Hoy'; else if (iso === addDias(h, 1)) t = 'Mañana';
  else { const dd = DIAS[new Date(iso + 'T12:00:00').getDay()]; t = dd.charAt(0).toUpperCase() + dd.slice(1, 3) + ' ' + iso.slice(8) + '/' + iso.slice(5, 7); }
  return t + (hora ? ', ' + hora : '');
}
function vPendientes() {
  const g = S.pg || {};
  const l = S.pend.filter(p => S.filtro === 'todos' || p.tecnico === S.tec.nombre).sort((a, b) => (a.fecha || '9999').localeCompare(b.fecha || '9999') || (b.actualizado || 0) - (a.actualizado || 0));
  const fila = (k, v) => v ? '<tr><td class="pk">' + k + '</td><td>' + esc(v) + '</td></tr>' : '';
  const card = p => '<div class="card"><div class="top"><div><b>' + esc(p.nombre) + '</b><br><small>' + (p.tel ? esc(verTel(p.tel)) : 'Sin teléfono') + (S.filtro === 'todos' ? ' · ' + esc(p.tecnico) : '') + '</small></div>' + (p.fecha ? '<span class="pbad f">' + esc(fechaVisita(p.fecha, p.hora)) + '</span>' : '<span class="pbad">Sin fecha</span>') + '</div>' +
    '<table class="ptab">' + fila('Qué hacer', p.que) + fila('Equipo', p.equipo) + fila('Dirección', p.dir || 'Falta pedirla') + fila('Presupuesto', p.pres) + fila('Nota', p.notas) + fila('Antes', p.antes) + '</table>' +
    (p.porContestar ? '<div class="aviso">Te falta contestar: ' + esc(p.porContestar) + '</div>' : '') +
    (p.confirmarDir ? '<div class="aviso">Hay más de una dirección' + (p.dirPrev ? ': ahora ' + esc(p.dir) + ', antes ' + esc(p.dirPrev) : (p.otrasDir && p.otrasDir.length ? ': ' + p.otrasDir.map(esc).join(' · ') : '')) + '. Confirmá cuál es.<br><button class="chico sec" data-acc="pendDirOk" data-id="' + p.id + '">Está bien</button></div>' : '') +
    (p.cerrado ? '<div class="aviso">Parece que ya está hecho. Si es así, borralo con el botón de abajo.</div>' : '') +
    '<div class="atajos">' + (p.tel ? '<a class="btnl" href="https://wa.me/' + esc(p.tel) + '" target="_blank" rel="noopener">Abrir chat</a>' : '') + (p.dir ? '<a class="btnl" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.dir + ', Buenos Aires') + '" target="_blank" rel="noopener">Mapa</a>' : '') + '<button class="chico sec" data-acc="pendEditar" data-id="' + p.id + '">Editar</button><button class="chico sec" data-acc="pendBorrar" data-id="' + p.id + '">Hecho, borrar</button></div></div>';
  return '<div class="top"><h1>Pendientes</h1>' + filtroHTML() + '</div>' +
    '<div class="card"><b>Agregar o actualizar un cliente</b><small>En WhatsApp: abrí el chat, tocá el nombre, Exportar chat, Sin archivos y Copiar. Pegalo acá (si copia el archivo, también lo toma).</small>' +
    '<textarea id="pegChat" rows="5" placeholder="Pegá acá el chat">' + esc(S.pegChat || '') + '</textarea>' +
    '<input id="pegTel" inputmode="tel" placeholder="Teléfono del cliente (si no aparece en el chat)" value="' + esc(S.pegTel || '') + '">' +
    '<button class="prim grande"' + (g.busy ? ' disabled' : '') + ' data-acc="pendLeer">' + (g.busy ? 'Leyendo el chat…' : 'Leer chat y guardar') + '</button>' +
    '<small>O elegí el archivo exportado (.txt o .zip):</small><input type="file" id="pegArch" accept=".txt,.zip,text/plain,application/zip">' +
    (g.msg ? '<p class="' + (g.ok ? '' : 'err') + '">' + esc(g.msg) + '</p>' : '') + '</div>' +
    (l.length ? l.map(card).join('') : '<div class="card"><small>Todavía no hay pendientes. Pegá un chat para armar el primero.</small></div>');
}
function vPendEdit() {
  const p = S.pend.find(x => x.id === (S.p && S.p.id)); if (!p) return '<div class="card"><small>No se encontró.</small></div>';
  const c = (id, et, val, tipo) => '<label>' + et + '</label><input id="' + id + '"' + (tipo ? ' type="' + tipo + '"' : '') + ' value="' + esc(val || '') + '">';
  return '<div class="top"><h1>Editar pendiente</h1></div><div class="card">' + c('pe_nombre', 'Nombre', p.nombre) + c('pe_tel', 'Teléfono', p.tel ? verTel(p.tel) : '', 'tel') + c('pe_que', 'Qué hacer', p.que) + c('pe_equipo', 'Equipo', p.equipo) + c('pe_dir', 'Dirección', p.dir) + c('pe_fecha', 'Fecha de la visita', p.fecha, 'date') + c('pe_hora', 'Horario', p.hora) + c('pe_pres', 'Presupuesto', p.pres) + c('pe_notas', 'Nota', p.notas) +
    '<div class="atajos"><button class="prim" data-acc="pendGuardar" data-id="' + p.id + '">Guardar</button><button class="sec" data-nav="pendientes">Cancelar</button></div></div>';
}
Object.assign(ACC, {
  pendLeer: async () => {
    const g = S.pg = S.pg || {}; if (g.busy) return;
    const texto = (S.pegChat || '').trim();
    if (texto.length < 30) { g.msg = 'Pegá primero el chat.'; g.ok = false; pintar(); return; }
    const msgs = parseChat(texto), quien = {};
    msgs.forEach(m => { if (m.quien && !esNegocio(m.quien)) quien[m.quien] = (quien[m.quien] || 0) + 1; });
    const top = Object.entries(quien).sort((a, b) => b[1] - a[1])[0], sender = top ? top[0] : '';
    let tel = limpiarTel(S.pegTel || ''); if (!tel && esNumero(sender)) tel = limpiarTel(sender);
    const nombreChat = sender && !esNumero(sender) ? sender : '';
    const ex = S.pend.find(p => (tel && p.tel === tel) || (nombreChat && normTxt(p.nombre) === normTxt(nombreChat)));
    const ult = msgs.reduce((a, m) => m.ts > a ? m.ts : a, '');
    let cuerpo = texto;
    if (ex && ex.ultMsg && msgs.length) {
      const nuevos = msgs.filter(m => m.ts > ex.ultMsg);
      if (!nuevos.length) { g.msg = 'No hay mensajes nuevos de ' + ex.nombre + ' desde la última vez.'; g.ok = true; pintar(); return; }
      cuerpo = nuevos.map(m => m.lineas.join('\n')).join('\n');
    }
    if (cuerpo.length > 120000) cuerpo = cuerpo.slice(-120000);
    g.busy = true; g.msg = ''; pintar();
    try {
      const r = await pedirIA(promptPend(cuerpo, ex));
      const res = guardarPend(r, ex, tel, nombreChat, ult);
      S.pegChat = ''; S.pegTel = ''; g.ok = true;
      g.msg = res.nuevo ? 'Listo, agregué a ' + res.nombre + '.' : 'Actualicé a ' + res.nombre + (res.cambios.length ? ': cambió ' + res.cambios.join(', ') + '.' : ': sin cambios importantes.');
    } catch (e) { g.msg = errIA(e); g.ok = false; }
    g.busy = false; pintar();
  },
  pendEditar: el => ir('pendEdit', { id: el.dataset.id }),
  pendDirOk: el => { const p = S.pend.find(x => x.id === el.dataset.id); if (!p) return; p.confirmarDir = false; setDoc(doc(db, 'config', 'pend_' + p.id), { confirmarDir: false }, { merge: true }).catch(() => {}); pintar(); },
  pendBorrar: el => { const p = S.pend.find(x => x.id === el.dataset.id); if (!p || !confirm('¿Ya está hecho? Se borra ' + p.nombre + ' de la lista y no se puede deshacer.')) return; deleteDoc(doc(db, 'config', 'pend_' + p.id)).catch(() => {}); S.pend = S.pend.filter(x => x.id !== p.id); pintar(); },
  pendGuardar: el => {
    const id = el.dataset.id, tel = limpiarTel(lee('pe_tel'));
    const d = { nombre: lee('pe_nombre') || 'Sin nombre', tel: tel || '', que: lee('pe_que'), equipo: lee('pe_equipo'), dir: lee('pe_dir'), fecha: lee('pe_fecha'), hora: lee('pe_hora'), pres: lee('pe_pres'), notas: lee('pe_notas'), confirmarDir: false, actualizado: Date.now() };
    const p = S.pend.find(x => x.id === id); if (p) Object.assign(p, d);
    setDoc(doc(db, 'config', 'pend_' + id), d, { merge: true }).catch(() => {});
    S.pg = { msg: 'Guardado.', ok: true }; ir('pendientes');
  }
});
document.addEventListener('input', ev => { const t = ev.target; if (t.id === 'pegChat') S.pegChat = t.value; else if (t.id === 'pegTel') S.pegTel = t.value; });
async function cargarArchivoChat(f) {
  const g = S.pg = S.pg || {};
  g.msg = 'Leyendo el archivo…'; g.ok = true; pintar();
  try {
    const txt = /\.zip$/i.test(f.name) || f.type === 'application/zip' || f.type === 'application/x-zip-compressed' ? await leerZip(await f.arrayBuffer()) : await f.text();
    const num = (String(f.name || '').match(/\d[\d_\s-]{9,}\d/) || [''])[0].replace(/\D/g, '');
    S.pegChat = txt; if (num && limpiarTel(num)) S.pegTel = limpiarTel(num);
    g.msg = 'Chat cargado. Tocá "Leer chat y guardar".'; g.ok = true;
  } catch (e) { g.msg = 'No se pudo leer el archivo (' + (e && e.message || 'error') + ').'; g.ok = false; }
  pintar();
}
document.addEventListener('change', ev => { const t = ev.target; if (!t || t.id !== 'pegArch') return; const f = t.files && t.files[0]; if (f) cargarArchivoChat(f); });
document.addEventListener('paste', ev => {
  const t = ev.target; if (!t || t.id !== 'pegChat') return;
  const cd = ev.clipboardData; if (!cd) return;
  let f = cd.files && cd.files[0];
  if (!f && cd.items) for (const it of cd.items) if (it.kind === 'file') { f = it.getAsFile(); if (f) break; }
  if (!f) return;
  ev.preventDefault(); cargarArchivoChat(f);
});
