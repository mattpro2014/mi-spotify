'use strict';
/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fmt = t => { t = Math.floor(t || 0); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const mb = n => n > 1e9 ? (n / 1e9).toFixed(2) + ' GB' : (n / 1e6).toFixed(1) + ' MB';
const plural = (n, w = 'canción', p = 'canciones') => `${n} ${n === 1 ? w : p}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const byTitle = (a, b) => a.title.localeCompare(b.title, 'es');

const PATHS = {
  play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z', next: 'M5 5l10 7-10 7zM16 5h3v14h-3z', prev: 'M19 5L9 12l10 7zM5 5h3v14H5z',
  home: 'M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3z', search: 'M10 3a7 7 0 015.6 11.2l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1110 3zm0 2a5 5 0 100 10 5 5 0 000-10z',
  library: 'M4 3h2v18H4zM9 3h2v18H9zM13.5 4l1.9-.6 5.5 17-1.9.6z', heart: 'M12 21S3 15.5 3 9a5 5 0 019-3 5 5 0 019 3c0 6.500-9 12-9 12z',
  heartline: 'M12 21S3 15.5 3 9a5 5 0 019-3 5 5 0 019 3c0 6.5-9 12-9 12zm0-2.4C13.800 17.400 19 13.400 19 9a3 3 0 00-5.6-1.500L12 9.800 10.6 7.500A3 3 0 005 9c0 4.400 5.2 8.400 7 9.600z',
  download: 'M11 3h2v10l3.5-3.5L18 11l-6 6-6-6 1.5-1.5L11 13zM5 19h14v2H5z', plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z',
  more: 'M5 10a2 2 0 110 4 2 2 0 010-4zm7 0a2 2 0 110 4 2 2 0 010-4zm7 0a2 2 0 110 4 2 2 0 010-4z', down: 'M5 8l7 7 7-7 1.5 1.5L12 18 3.5 9.5z',
  back: 'M15 4l1.5 1.5L10 12l6.5 6.5L15 20l-8-8z', note: 'M9 4l11-2v14.500a3.5 3.5 0 11-2-3.200V7l-7 1.300v10.200a3.5 3.5 0 11-2-3.200z',
  shuffle: 'M16 3l5 4-5 4V8h-2l-7 10H3v-2h3l7-10h3zM3 6h4l2.500 3.500-1.200 1.700L6 8H3zm12.500 8.500L16 16v-3l5 4-5 4v-3h-3l-2-2.800 1.2-1.700 1.8 2.500z',
  repeat: 'M7 7h10V4l5 4-5 4V9H7v4H5V7zm10 10H7v3l-5-4 5-4v3h10v-4h2v6z', repeat1: 'M7 7h10V4l5 4-5 4V9H7v4H5V7zm10 10H7v3l-5-4 5-4v3h10v-4h2v6zM11 10h2.200v5H11.700v-3.700H11z',
  volume: 'M4 9h4l5-4v14l-5-4H4zm12-1a5 5 0 010 8v-2a3 3 0 000-4z', mute: 'M4 9h4l5-4v14l-5-4H4zm11 .400l1.4-1.400L19 10.600 21.600 8 23 9.400 20.400 12l2.600 2.600-1.400 1.400-2.600-2.600-2.600 2.600-1.4-1.400 2.6-2.600z',
  gear: 'M4 6h9v2H4zm13 0h3v2h-3zm-3-2h2v6h-2zM4 16h3v2H4zm7 0h9v2h-9zm-3-2h2v6H8z',
  up: 'M12 6l7 7-1.500 1.500L12 9l-5.500 5.500L5 13z', trash: 'M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7z'
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${PATHS[n]}"/></svg>`;

/* ---------- estado ---------- */
const audio = $('#audio');
const songs = new Map();   // id -> datos
const blobs = new Map();   // id -> Blob de audio (referencia al archivo guardado)
let playlists = [];
const player = { base: [], queue: [], index: -1, shuffle: false, repeat: 'off', volume: 1 };
let view = { name: 'home' }, history_ = [], libTab = 'playlists', songSort = 'recent', query = '', pending = {};
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const list = () => [...songs.values()];
const current = () => songs.get(player.queue[player.index]);
const recent = () => list().sort((a, b) => b.addedAt - a.addedAt);
const favorites = () => list().filter(s => s.fav).sort((a, b) => b.favAt - a.favAt);
const playlistSongs = p => p.songIds.map(id => songs.get(id)).filter(Boolean);

function groups(key) {
  const map = new Map();
  for (const s of list()) {
    // Un álbum se identifica por nombre + artista; "Sin álbum" agrupa todo.
    const k = key === 'album' ? (s.album === 'Sin álbum' ? norm(s.album) : norm(s.album) + '|' + norm(s.artist)) : norm(s.artist);
    if (!map.has(k)) map.set(k, { key: k, name: s[key], artist: s.artist, songs: [] });
    map.get(k).songs.push(s);
  }
  for (const g of map.values()) g.songs.sort((a, b) => a.album.localeCompare(b.album, 'es') || a.track - b.track || byTitle(a, b));
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/* ---------- portadas ---------- */
const coverUrls = new Map();
function coverUrl(s) {
  if (!s || !s.cover) return '';
  if (!coverUrls.has(s.id)) coverUrls.set(s.id, URL.createObjectURL(s.cover));
  return coverUrls.get(s.id);
}
function cover(s, cls = '', fallback = 'note') {
  const u = coverUrl(s);
  return u ? `<span class="cover ${cls}" style="background-image:url(${u})"></span>` : `<span class="cover ${cls}">${icon(fallback)}</span>`;
}
const playlistCover = (p, cls = '') => cover(playlistSongs(p).find(s => s.cover), cls + ' pl', 'library');

/* ---------- avisos y diálogos ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}
let sheetHandler = null;
function openSheet(html, handler) {
  $('#sheet .panel').innerHTML = html; $('#sheet').hidden = false; sheetHandler = handler;
}
function closeSheet() { $('#sheet').hidden = true; sheetHandler = null; }
const menuItem = (id, ic, label) => `<button class="item" data-pick="${esc(id)}">${icon(ic)}<span>${esc(label)}</span></button>`;
function ask(title, value, done) {
  openSheet(`<h2>${esc(title)}</h2><form><input class="field" name="v" value="${esc(value)}" maxlength="80" required autocomplete="off">
    <div class="actions" style="margin:14px 0 0"><button class="pill">Guardar</button><button type="button" class="pill ghost" data-action="close-sheet">Cancelar</button></div></form>`);
  const f = $('#sheet form');
  f.onsubmit = e => { e.preventDefault(); const v = f.v.value.trim(); if (v) { closeSheet(); done(v); } };
  f.v.focus(); f.v.select();
}
function confirmSheet(title, detail, label, done) {
  openSheet(`<h2>${esc(title)}</h2><p class="dim">${esc(detail)}</p><div class="actions" style="margin:16px 0 0">
    <button class="pill danger" data-pick="yes">${esc(label)}</button><button class="pill ghost" data-action="close-sheet">Cancelar</button></div>`,
    () => { closeSheet(); done(); });
}

/* ---------- reproductor ---------- */
const urls = new Map();    // id -> URL temporal (actual, anterior y siguiente)
function urlFor(id) {
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(blobs.get(id)));
  return urls.get(id);
}
// Las URLs vecinas se preparan antes: así el cambio de canción es inmediato, incluso en segundo plano.
function preload() {
  const n = player.queue.length;
  if (!n) return;
  const keep = new Set([-1, 0, 1].map(d => player.queue[(player.index + d + n) % n]));
  for (const [id, u] of urls) if (!keep.has(id)) { URL.revokeObjectURL(u); urls.delete(id); }
  keep.forEach(urlFor);
}
let resumeAt = 0;
function load(index, autoplay, startAt = 0) {
  player.index = index;
  const s = current();
  if (!s) return stop();
  resumeAt = startAt;
  audio.src = urlFor(s.id);
  if (autoplay) play();
  preload(); updateMediaSession(); updatePlayerUI(); markCurrent(); saveState();
}
function play() {
  const p = audio.play();
  if (p) p.catch(e => { if (e.name !== 'AbortError') toast(e.name === 'NotAllowedError' ? 'Toca reproducir de nuevo' : 'No se pudo reproducir este archivo'); });
}
function stop() {
  player.queue = []; player.base = []; player.index = -1;
  audio.pause(); audio.removeAttribute('src'); audio.load();
  updatePlayerUI(); saveState();
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
}
function shuffled(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function playList(ids, startId, shuffle) {
  if (!ids.length) return toast('No hay canciones para reproducir');
  if (shuffle) player.shuffle = true;
  player.base = [...ids];
  const first = startId ?? (player.shuffle ? ids[Math.floor(Math.random() * ids.length)] : ids[0]);
  player.queue = player.shuffle ? [first, ...shuffled(ids.filter(i => i !== first))] : [...ids];
  load(player.queue.indexOf(first), true);
}
function toggle() {
  if (!current()) return playList(recent().map(s => s.id));
  audio.paused ? play() : audio.pause();
}
function next(auto) {
  if (!current()) return;
  if (auto && player.repeat === 'one') { audio.currentTime = 0; return play(); }
  const atEnd = player.index >= player.queue.length - 1;
  if (atEnd && auto && player.repeat === 'off') return load(0, false);
  load(atEnd ? 0 : player.index + 1, true);
}
function prev() {
  if (!current()) return;
  if (audio.currentTime > 3 || (player.index === 0 && player.repeat !== 'all')) { audio.currentTime = 0; return play(); }
  load(player.index > 0 ? player.index - 1 : player.queue.length - 1, true);
}
function toggleShuffle() {
  player.shuffle = !player.shuffle;
  const id = player.queue[player.index];
  if (id) {
    player.queue = player.shuffle ? [id, ...shuffled(player.queue.filter(i => i !== id))] : [...player.base];
    player.index = player.queue.indexOf(id);
    preload();
  }
  toast(player.shuffle ? 'Aleatorio activado' : 'Aleatorio desactivado');
  updatePlayerUI(); saveState();
}
function enqueue(id, asNext) {
  if (!current()) return playList([id], id);
  asNext ? player.queue.splice(player.index + 1, 0, id) : player.queue.push(id);
  player.base.push(id);
  preload(); saveState(); toast(asNext ? 'Sonará a continuación' : 'Agregada a la cola');
}

let lastSave = 0;
function saveState() {
  lastSave = Date.now();
  const state = { base: player.base, queue: player.queue, index: player.index, shuffle: player.shuffle, repeat: player.repeat,
    volume: player.volume, position: resumeAt || audio.currentTime || 0, libTab, songSort };
  Store.put('settings', { key: 'state', value: state }).catch(console.warn);
}

function updateMediaSession() {
  const s = current();
  if (!s || !('mediaSession' in navigator)) return;
  const art = coverUrl(s) || new URL('icon-512.png', location.href).href;
  navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: s.artist, album: s.album,
    artwork: [{ src: art, sizes: '512x512', type: s.cover ? s.cover.type : 'image/png' }] });
}
function updatePosition() {
  if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState || !isFinite(audio.duration)) return;
  try { navigator.mediaSession.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: 1 }); } catch {}
}
function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const actions = { play, pause: () => audio.pause(), previoustrack: prev, nexttrack: () => next(false),
    seekto: e => { audio.currentTime = e.seekTime; updatePosition(); } };
  for (const [k, fn] of Object.entries(actions)) try { navigator.mediaSession.setActionHandler(k, fn); } catch {}
}

const range = (el, pct) => el.style.setProperty('--p', pct + '%');
let seeking = false;
function updateProgress() {
  const d = audio.duration || current()?.duration || 0;
  const pct = d ? (audio.currentTime / d) * 100 : 0;
  if (!seeking) { $('#seek').value = pct * 10; range($('#seek'), pct); $('#t-cur').textContent = fmt(audio.currentTime); }
  $('#t-dur').textContent = fmt(d);
  $('#mini-progress i').style.width = pct + '%';
}
function updatePlayerUI() {
  const s = current(), playing = !audio.paused && !!s;
  $('#mini').hidden = !s;
  if (!s) { $('#player').hidden = true; return; }
  for (const [el, cls] of [['#mini-cover', 'cover sm'], ['#p-cover', 'cover xl']]) {
    const u = coverUrl(s);
    $(el).className = cls; $(el).style.backgroundImage = u ? `url(${u})` : ''; $(el).innerHTML = u ? '' : icon('note');
  }
  $('#mini-title').textContent = $('#p-title').textContent = s.title;
  $('#mini-artist').textContent = $('#p-artist').textContent = s.artist;
  for (const el of ['#mini-play', '#p-play']) { $(el).innerHTML = icon(playing ? 'pause' : 'play'); $(el).setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir'); }
  for (const el of ['#mini-fav', '#p-fav']) { $(el).innerHTML = icon(s.fav ? 'heart' : 'heartline'); $(el).classList.toggle('on', s.fav); $(el).setAttribute('aria-pressed', s.fav); }
  $('#p-shuffle').classList.toggle('on', player.shuffle); $('#p-shuffle').setAttribute('aria-pressed', player.shuffle);
  $('#p-repeat').innerHTML = icon(player.repeat === 'one' ? 'repeat1' : 'repeat'); $('#p-repeat').classList.toggle('on', player.repeat !== 'off');
  $('#p-mute').innerHTML = icon(audio.muted ? 'mute' : 'volume');
  updateProgress();
}
const markCurrent = () => document.querySelectorAll('.row[data-id]').forEach(r => r.classList.toggle('current', r.dataset.id === current()?.id));

audio.addEventListener('ended', () => next(true));
audio.addEventListener('play', () => { updatePlayerUI(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'; });
audio.addEventListener('pause', () => { updatePlayerUI(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; if (current()) saveState(); });
audio.addEventListener('timeupdate', () => { updateProgress(); if (!audio.paused && Date.now() - lastSave > 5000) saveState(); });
audio.addEventListener('loadedmetadata', () => {
  if (resumeAt) { audio.currentTime = resumeAt; resumeAt = 0; }
  const s = current();
  if (s && !s.duration && isFinite(audio.duration)) { s.duration = audio.duration; Store.put('songs', s).catch(console.warn); }
  updateProgress(); updatePosition();
});
audio.addEventListener('seeked', updatePosition);
audio.addEventListener('error', () => { if (audio.getAttribute('src')) toast('Este archivo está dañado o no es compatible'); });

/* ---------- importar ---------- */
const TYPES = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac',
  aif: 'audio/aiff', aiff: 'audio/aiff', caf: 'audio/x-caf', ogg: 'audio/ogg', opus: 'audio/ogg' };

function hash(bytes, size) {
  let h = 0x811c9dc5;
  const n = bytes.length, step = 65536;
  const feed = (a, z) => { for (let i = a; i < z; i++) h = Math.imul(h ^ bytes[i], 0x01000193); };
  feed(0, Math.min(n, step)); feed(Math.max(0, n - step), n);
  return (h >>> 0).toString(36) + '-' + size.toString(36);
}
function duration(blob) {
  return new Promise(resolve => {
    const a = new Audio(), u = URL.createObjectURL(blob);
    const end = d => { clearTimeout(t); a.removeAttribute('src'); a.load(); URL.revokeObjectURL(u); resolve(isFinite(d) ? d : 0); };
    const t = setTimeout(() => end(0), 3000);
    a.preload = 'metadata'; a.onloadedmetadata = () => end(a.duration); a.onerror = () => end(0); a.src = u;
  });
}
async function shrink(blob) {
  if (!blob) return null;
  const u = URL.createObjectURL(blob);
  try {
    const img = new Image(); img.src = u; await img.decode();
    const k = Math.min(1, 600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  } catch { return null; } finally { URL.revokeObjectURL(u); }
}
let importing = false;
async function importFiles(files) {
  files = [...files];
  if (!files.length || importing) return;
  importing = true;
  let added = 0, dup = 0;
  const failed = [];
  $('#busy').hidden = false;
  navigator.storage?.persist?.().catch(() => {});
  for (const [i, file] of files.entries()) {
    $('#busy-text').textContent = `Guardando ${i + 1} de ${files.length}: ${file.name}`;
    $('#busy-bar').value = i / files.length;
    try {
      const ext = file.name.split('.').pop().toLowerCase();
      const type = TYPES[ext] || (file.type.startsWith('audio/') ? file.type : '');
      if (!type || !audio.canPlayType(type)) { failed.push(`${file.name} (formato no compatible)`); continue; }
      const buffer = await file.arrayBuffer();
      const id = hash(new Uint8Array(buffer), file.size);
      if (songs.has(id)) { dup++; continue; }
      const tags = Meta.read(buffer, file.name);
      const blob = new Blob([buffer], { type });
      const song = { id, title: tags.title, artist: tags.artist, album: tags.album, track: tags.track, size: file.size, fileName: file.name,
        addedAt: Date.now() + i, fav: false, favAt: 0, duration: await duration(blob), cover: await shrink(tags.picture) };
      if (pending[id]) Object.assign(song, pending[id]); // datos de un respaldo restaurado
      await Store.addSong(song, { id, blob });
      songs.set(id, song); blobs.set(id, blob); added++;
    } catch (e) {
      console.warn(e);
      if (e && e.name === 'QuotaExceededError') { failed.push('No queda espacio en el iPad'); break; }
      failed.push(`${file.name} (no se pudo guardar)`);
    }
  }
  $('#busy').hidden = true; importing = false;
  render();
  const summary = `${plural(added)} ${added === 1 ? 'agregada' : 'agregadas'}` + (dup ? `, ${dup} ya ${dup === 1 ? 'estaba' : 'estaban'}` : '');
  if (failed.length) openSheet(`<h2>${esc(summary)}</h2><p>No se pudieron agregar:</p>${failed.map(f => `<p class="dim">• ${esc(f)}</p>`).join('')}
    <div class="actions" style="margin-top:16px"><button class="pill" data-action="close-sheet">Entendido</button></div>`);
  else toast(summary);
}

/* ---------- acciones sobre datos ---------- */
async function toggleFav(id) {
  const s = songs.get(id);
  if (!s) return;
  s.fav = !s.fav; s.favAt = s.fav ? Date.now() : 0;
  await Store.put('songs', s);
  toast(s.fav ? 'Agregada a Favoritas' : 'Quitada de Favoritas');
  updatePlayerUI(); render();
}
const savePlaylist = p => Store.put('playlists', p);
async function createPlaylist(name, songIds = []) {
  const p = { id: uid(), name, songIds, createdAt: Date.now() };
  playlists.push(p); await savePlaylist(p);
  return p;
}
const newPlaylist = () => ask('Nueva playlist', '', async name => go({ name: 'playlist', id: (await createPlaylist(name)).id }));
async function addToPlaylist(p, ids) {
  const fresh = ids.filter(i => !p.songIds.includes(i));
  p.songIds.push(...fresh); await savePlaylist(p);
  toast(fresh.length ? `${plural(fresh.length)} en "${p.name}"` : 'Ya estaba en la playlist'); render();
}
function choosePlaylist(songId) {
  openSheet(`<h2>Agregar a playlist</h2><div class="menu">${menuItem('new', 'plus', 'Nueva playlist')}${playlists.map(p => menuItem(p.id, 'library', p.name)).join('')}</div>`, pick => {
    if (pick === 'new') return ask('Nueva playlist', '', async name => { await createPlaylist(name, [songId]); toast(`Agregada a "${name}"`); render(); });
    closeSheet(); addToPlaylist(playlists.find(p => p.id === pick), [songId]);
  });
}
function addSongsSheet(p) {
  const rows = () => recent().sort(byTitle).map(s => `<div class="row"><button class="main" data-pick="${esc(s.id)}">${cover(s, 'sm')}
    <span class="meta"><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span></button>
    <span class="time">${p.songIds.includes(s.id) ? '✓ Agregada' : '+ Agregar'}</span></div>`).join('');
  openSheet(`<h2>Agregar a "${esc(p.name)}"</h2><div id="pick-list">${songs.size ? rows() : '<p class="dim">Primero importa canciones.</p>'}</div>
    <div class="actions" style="margin-top:14px"><button class="pill" data-action="close-sheet">Listo</button></div>`, async id => {
    const i = p.songIds.indexOf(id);
    i < 0 ? p.songIds.push(id) : p.songIds.splice(i, 1);
    await savePlaylist(p); $('#pick-list').innerHTML = rows(); render();
  });
}
async function deleteSong(id) {
  const wasCurrent = current()?.id === id;
  const playing = !audio.paused;
  await Store.removeSong(id);
  songs.delete(id); blobs.delete(id);
  for (const p of playlists) if (p.songIds.includes(id)) { p.songIds = p.songIds.filter(i => i !== id); await savePlaylist(p); }
  const before = player.queue.slice(0, Math.max(player.index, 0)).filter(i => i === id).length;
  player.queue = player.queue.filter(i => i !== id); player.base = player.base.filter(i => i !== id);
  player.index -= before;
  if (!player.queue.length) stop();
  else if (wasCurrent) load(Math.min(player.index, player.queue.length - 1), playing);
  else preload();
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  saveState(); render(); toast('Canción eliminada del iPad');
}
function editSong(id) {
  const s = songs.get(id);
  let newCover = null;
  const field = (n, l) => `<label class="f">${l}<input class="field" name="${n}" value="${esc(s[n])}" autocomplete="off"></label>`;
  openSheet(`<h2>Editar información</h2><form>${field('title', 'Título')}${field('artist', 'Artista')}${field('album', 'Álbum')}
    <button type="button" class="pill ghost" id="pick-cover">Elegir portada</button>
    <div class="actions" style="margin:16px 0 0"><button class="pill">Guardar</button><button type="button" class="pill ghost" data-action="close-sheet">Cancelar</button></div></form>`);
  $('#pick-cover').onclick = () => {
    const input = $('#cover-input');
    input.value = '';
    input.onchange = async () => { newCover = await shrink(input.files[0]); $('#pick-cover').textContent = newCover ? 'Portada lista ✓' : 'No se pudo leer la imagen'; };
    input.click();
  };
  const f = $('#sheet form');
  f.onsubmit = async e => {
    e.preventDefault();
    s.title = f.elements.title.value.trim() || s.title;
    s.artist = f.elements.artist.value.trim() || 'Artista desconocido';
    s.album = f.elements.album.value.trim() || 'Sin álbum';
    if (newCover) { s.cover = newCover; URL.revokeObjectURL(coverUrls.get(id)); coverUrls.delete(id); }
    await Store.put('songs', s);
    closeSheet(); if (current()?.id === id) { updatePlayerUI(); updateMediaSession(); } render();
  };
}
function songMenu(id, playlistId) {
  const s = songs.get(id);
  if (!s) return;
  const p = playlists.find(x => x.id === playlistId);
  openSheet(`<h2>${esc(s.title)}</h2><p class="dim">${esc(s.artist)} · ${esc(s.album)} · ${mb(s.size)}</p><div class="menu">
    ${menuItem('next', 'next', 'Reproducir a continuación')}${menuItem('queue', 'plus', 'Agregar a la cola')}
    ${menuItem('fav', s.fav ? 'heart' : 'heartline', s.fav ? 'Quitar de Favoritas' : 'Agregar a Favoritas')}
    ${menuItem('pl', 'library', 'Agregar a playlist')}
    ${p ? menuItem('up', 'up', 'Subir en la playlist') + menuItem('dn', 'down', 'Bajar en la playlist') + menuItem('rm', 'trash', 'Quitar de la playlist') : ''}
    ${menuItem('artist', 'search', 'Ver artista')}${menuItem('edit', 'gear', 'Editar información y portada')}${menuItem('del', 'trash', 'Eliminar del iPad')}</div>`,
    async pick => {
      if (pick === 'pl') return choosePlaylist(id);
      if (pick === 'edit') return editSong(id);
      if (pick === 'del') return confirmSheet('¿Eliminar del iPad?', `"${s.title}" se borrará de la app. El archivo original en Archivos no se toca.`, 'Eliminar', () => deleteSong(id));
      closeSheet();
      if (pick === 'next') enqueue(id, true);
      if (pick === 'queue') enqueue(id, false);
      if (pick === 'fav') toggleFav(id);
      if (pick === 'artist') { $('#player').hidden = true; go({ name: 'artist', id: norm(s.artist) }); }
      if (p && pick === 'rm') { p.songIds = p.songIds.filter(i => i !== id); await savePlaylist(p); render(); }
      if (p && (pick === 'up' || pick === 'dn')) {
        const i = p.songIds.indexOf(id), j = i + (pick === 'up' ? -1 : 1);
        if (j >= 0 && j < p.songIds.length) { [p.songIds[i], p.songIds[j]] = [p.songIds[j], p.songIds[i]]; await savePlaylist(p); render(); }
      }
    });
}
function queueSheet() {
  const rows = player.queue.map((id, i) => [songs.get(id), i]).slice(player.index);
  openSheet(`<h2>Cola de reproducción</h2>${rows.map(([s, i]) => `<div class="row ${i === player.index ? 'current' : ''}"><button class="main" data-pick="${i}">
    ${cover(s, 'sm')}<span class="meta"><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span></button></div>`).join('')}`,
    i => { closeSheet(); load(Number(i), true); });
}

/* ---------- respaldo ---------- */
async function exportBackup() {
  const data = { app: 'mi-spotify', version: 1, playlists,
    songs: Object.fromEntries(list().map(s => [s.id, { title: s.title, artist: s.artist, album: s.album, fav: s.fav, favAt: s.favAt }])) };
  const file = new File([JSON.stringify(data)], 'mi-spotify-respaldo.json', { type: 'application/json' });
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'mi-spotify' || !Array.isArray(data.playlists)) throw new Error('formato');
    for (const p of data.playlists) {
      if (typeof p.id !== 'string' || !Array.isArray(p.songIds)) continue;
      const clean = { id: p.id, name: String(p.name || 'Playlist'), songIds: p.songIds.filter(i => typeof i === 'string'), createdAt: Number(p.createdAt) || Date.now() };
      playlists = playlists.filter(x => x.id !== clean.id).concat(clean);
      await savePlaylist(clean);
    }
    for (const [id, m] of Object.entries(data.songs || {})) {
      const clean = { title: String(m.title), artist: String(m.artist), album: String(m.album), fav: !!m.fav, favAt: Number(m.favAt) || 0 };
      pending[id] = clean;
      const s = songs.get(id);
      if (s) { Object.assign(s, clean); await Store.put('songs', s); }
    }
    await Store.put('settings', { key: 'pending', value: pending });
    render(); toast('Respaldo restaurado');
  } catch { toast('Ese archivo no es un respaldo válido'); }
}

/* ---------- vistas ---------- */
const songRow = (s, i, opts = {}) => `<div class="row ${current()?.id === s.id ? 'current' : ''}" data-id="${esc(s.id)}">
  <button class="main" data-action="play-row" data-index="${i}">${cover(s, 'sm')}<span class="meta"><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span></button>
  <span class="time">${opts.size ? mb(s.size) : fmt(s.duration)}</span>
  <button class="icon ${s.fav ? 'on' : ''}" data-action="fav" data-id="${esc(s.id)}" aria-label="Favorita" aria-pressed="${s.fav}">${icon(s.fav ? 'heart' : 'heartline')}</button>
  <button class="icon" data-action="song-menu" data-id="${esc(s.id)}" aria-label="Opciones">${icon('more')}</button></div>`;
let shown = []; // canciones visibles: al tocar una se reproduce esa lista
const songList = (items, opts) => { shown = items.map(s => s.id); return items.map((s, i) => songRow(s, i, opts)).join(''); };
const card = (nav, id, art, title, sub, cls = '') => `<button class="card ${cls}" data-action="open" data-view="${nav}" data-id="${esc(id)}">${art}<span><b>${esc(title)}</b><small>${esc(sub)}</small></span></button>`;
const playlistCard = p => card('playlist', p.id, playlistCover(p), p.name, plural(playlistSongs(p).length));
const albumCard = g => card('album', g.key, cover(g.songs.find(s => s.cover)), g.name, g.name === 'Sin álbum' ? plural(g.songs.length) : g.artist);
const artistCard = g => card('artist', g.key, cover(g.songs.find(s => s.cover)), g.name, plural(g.songs.length), 'round');
const addBtn = '<button class="pill" data-action="import">' + icon('plus') + 'Agregar canciones</button>';
const empty = (title, text, extra = '') => `<div class="empty"><h2>${title}</h2><p>${text}</p>${extra}</div>`;
const playButtons = items => items.length ? `<button class="pill" data-action="play-all">${icon('play')}Reproducir</button><button class="pill ghost" data-action="shuffle-all">${icon('shuffle')}Aleatorio</button>` : '';
const backBtn = () => `<button class="icon" data-action="back" aria-label="Volver">${icon('back')}</button>`;
function hero(art, title, sub, buttons) {
  return `<div class="actions">${backBtn()}</div><div class="hero">${art}<div><h1>${esc(title)}</h1><p class="dim">${esc(sub)}</p></div></div><div class="actions">${buttons}</div>`;
}
const total = items => `${plural(items.length)} · ${Math.round(items.reduce((t, s) => t + s.duration, 0) / 60)} min`;

const views = {
  home() {
    const h = new Date().getHours();
    const head = `<div class="top"><h1>${h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'}</h1>${addBtn}
      <button class="icon" data-action="open" data-view="settings" aria-label="Ajustes">${icon('gear')}</button></div>`;
    const tile = (nav, id, art, label) => `<button data-action="open" data-view="${nav}" data-id="${esc(id)}">${art}<span class="meta"><b>${esc(label)}</b></span></button>`;
    const quick = `<div class="quick">${tile('favorites', '', `<span class="cover liked">${icon('heart')}</span>`, 'Canciones favoritas')}
      ${tile('downloads', '', `<span class="cover down">${icon('download')}</span>`, 'Música descargada')}
      ${playlists.slice(0, 4).map(p => tile('playlist', p.id, playlistCover(p), p.name)).join('')}</div>`;
    const lists = `<h2>Tus playlists</h2><div class="grid">${playlists.map(playlistCard).join('')}
      <button class="card" data-action="new-playlist"><span class="cover">${icon('plus')}</span><span><b>Nueva playlist</b><small>Crear</small></span></button></div>`;
    if (!songs.size) return head + quick + empty('Tu música, en tu iPad', 'Toca "Agregar canciones" y elige archivos MP3, M4A, WAV o FLAC desde la app Archivos. Se guardan en este dispositivo.', addBtn) + lists;
    const rec = recent().slice(0, 8);
    shown = rec.map(s => s.id);
    return head + quick + lists + `<h2>Agregadas recientemente</h2><div class="grid">${rec.map((s, i) =>
      `<button class="card" data-action="play-row" data-index="${i}">${cover(s)}<span><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span></button>`).join('')}</div>
      <h2>Álbumes</h2><div class="grid">${groups('album').slice(0, 12).map(albumCard).join('')}</div>`;
  },
  search() {
    return `<div class="top"><h1>Buscar</h1></div><input class="field" id="q" type="search" placeholder="Canciones, artistas o álbumes" value="${esc(query)}" autocomplete="off" autocorrect="off" aria-label="Buscar"><div id="results">${results()}</div>`;
  },
  library() {
    const tabs = [['playlists', 'Playlists'], ['songs', 'Canciones'], ['albums', 'Álbumes'], ['artists', 'Artistas']];
    let body;
    if (libTab === 'playlists') body = `<div class="actions"><button class="pill ghost" data-action="new-playlist">${icon('plus')}Nueva playlist</button></div>` +
      (playlists.length ? `<div class="grid">${playlists.map(playlistCard).join('')}</div>` : empty('Aún no tienes playlists', 'Crea una y agrégale tus canciones.'));
    else if (!songs.size) body = empty('Tu biblioteca está vacía', 'Agrega canciones para empezar.', addBtn);
    else if (libTab === 'songs') {
      const sorts = { recent: (a, b) => b.addedAt - a.addedAt, title: byTitle, artist: (a, b) => a.artist.localeCompare(b.artist, 'es') || byTitle(a, b) };
      const items = list().sort(sorts[songSort]);
      body = `<div class="actions">${playButtons(items)}<select class="field" id="sort" aria-label="Ordenar" style="width:auto">
        ${[['recent', 'Recientes'], ['title', 'Título'], ['artist', 'Artista']].map(([v, l]) => `<option value="${v}" ${v === songSort ? 'selected' : ''}>${l}</option>`).join('')}</select></div>${songList(items)}`;
    } else body = `<div class="grid">${libTab === 'albums' ? groups('album').map(albumCard).join('') : groups('artist').map(artistCard).join('')}</div>`;
    return `<div class="top"><h1>Tu biblioteca</h1>${addBtn}</div><div class="chips">${tabs.map(([v, l]) => `<button class="${v === libTab ? 'on' : ''}" data-action="lib" data-id="${v}">${l}</button>`).join('')}</div>${body}`;
  },
  favorites() {
    const items = favorites();
    return `<div class="hero"><span class="cover liked">${icon('heart')}</span><div><h1>Canciones favoritas</h1><p class="dim">${total(items)}</p></div></div>
      <div class="actions">${playButtons(items)}</div>${items.length ? songList(items) : empty('Sin favoritas todavía', 'Toca el corazón de una canción para guardarla aquí.')}`;
  },
  downloads() {
    const items = recent(), size = items.reduce((t, s) => t + s.size, 0);
    return `<div class="hero"><span class="cover down">${icon('download')}</span><div><h1>Música descargada</h1><p class="dim">${plural(items.length)} · ${mb(size)} · disponibles sin conexión</p></div></div>
      <div class="actions">${playButtons(items)}${addBtn}</div>${items.length ? songList(items, { size: true }) : empty('Nada descargado', 'Las canciones que agregues se copian al iPad y suenan sin internet.')}`;
  },
  playlist() {
    const p = playlists.find(x => x.id === view.id);
    if (!p) return empty('Playlist no encontrada', '', backBtn());
    const items = playlistSongs(p);
    return hero(playlistCover(p), p.name, total(items), `${playButtons(items)}<button class="pill ghost" data-action="add-songs">${icon('plus')}Agregar</button>
      <button class="pill ghost" data-action="rename">Renombrar</button><button class="pill danger" data-action="delete-playlist">Eliminar</button>`) +
      (items.length ? songList(items) : empty('Playlist vacía', 'Toca "Agregar" para elegir canciones.'));
  },
  album() { return group('album'); },
  artist() { return group('artist'); },
  settings() {
    return `<div class="actions">${backBtn()}</div><h1>Ajustes</h1>
      <h2>Modo sin conexión</h2><p id="st-offline" class="dim">Comprobando…</p>
      <h2>Almacenamiento</h2><p id="st-space" class="dim">Calculando…</p><p id="st-persist" class="dim"></p>
      <h2>Respaldo</h2><p class="dim">Guarda tus playlists, favoritas y datos editados en un archivo. No incluye el audio: conserva tus canciones originales en Archivos.</p>
      <div class="actions" style="margin-top:12px"><button class="pill" data-action="export">Exportar respaldo</button><button class="pill ghost" data-action="restore">Restaurar respaldo</button></div>
      <h2>Borrar</h2><div class="actions"><button class="pill danger" data-action="wipe">Borrar toda la biblioteca</button></div>`;
  }
};
function group(key) {
  const g = groups(key).find(x => x.key === view.id);
  if (!g) return hero(`<span class="cover">${icon('note')}</span>`, 'Vacío', '', '') ;
  return hero(cover(g.songs.find(s => s.cover), '', 'note'), g.name, (key === 'album' && g.name !== 'Sin álbum' ? g.artist + ' · ' : '') + total(g.songs), playButtons(g.songs)) + songList(g.songs);
}
function results() {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return empty('Busca en tu biblioteca', 'Escribe el nombre de una canción, artista o álbum.');
  const match = text => words.every(w => norm(text).includes(w));
  const found = list().filter(s => match(`${s.title} ${s.artist} ${s.album}`)).sort(byTitle);
  const artists = groups('artist').filter(g => match(g.name));
  const albums = groups('album').filter(g => match(g.name));
  if (!found.length && !artists.length && !albums.length) return empty('Sin resultados', 'Prueba con otra palabra.');
  return (artists.length ? `<h2>Artistas</h2><div class="grid">${artists.map(artistCard).join('')}</div>` : '') +
    (albums.length ? `<h2>Álbumes</h2><div class="grid">${albums.map(albumCard).join('')}</div>` : '') +
    (found.length ? `<h2>Canciones</h2>${songList(found)}` : '');
}
async function fillSettings() {
  const off = $('#st-offline');
  if (!off) return;
  const ready = 'caches' in window && !!(await caches.match('app.js'));
  off.textContent = ready ? '✓ La app está guardada en este dispositivo y abre sin internet.' : 'Todavía no está lista. Ábrela con internet desde su dirección https y vuelve a entrar.';
  const e = await navigator.storage?.estimate?.();
  $('#st-space').textContent = e ? `En uso: ${mb(e.usage || 0)} de aproximadamente ${mb(e.quota || 0)} disponibles para la app.` : 'Este navegador no informa el espacio.';
  const kept = await navigator.storage?.persisted?.();
  $('#st-persist').textContent = kept ? '✓ Almacenamiento protegido contra limpieza automática.' : 'El sistema no ha garantizado conservar los datos. Instala la app en la pantalla de inicio y haz respaldos.';
}
function render() {
  const v = $('#view');
  shown = [];
  v.innerHTML = `<div class="page">${views[view.name]()}</div>`;
  const tab = ['home', 'search', 'library', 'favorites', 'downloads'].includes(view.name) ? view.name : null;
  document.querySelectorAll('#nav button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  if (view.name === 'settings') fillSettings();
}
function go(next_, push = true) {
  if (push) history_.push({ ...view, scroll: $('#view').scrollTop });
  view = next_; render(); $('#view').scrollTop = next_.scroll || 0;
}

/* ---------- eventos ---------- */
const actions = {
  tab: el => { history_ = []; go({ name: el.dataset.tab }, false); },
  open: el => go({ name: el.dataset.view, id: el.dataset.id }),
  back: () => go(history_.pop() || { name: 'home' }, false),
  lib: el => { libTab = el.dataset.id; render(); saveState(); },
  import: () => { $('#file-input').value = ''; $('#file-input').click(); },
  'play-row': el => playList(shown, shown[el.dataset.index]),
  'play-all': () => { player.shuffle = false; playList(shown); },
  'shuffle-all': () => playList(shown, null, true),
  fav: el => toggleFav(el.dataset.id),
  'fav-current': () => current() && toggleFav(current().id),
  'song-menu': el => songMenu(el.dataset.id, view.name === 'playlist' ? view.id : null),
  'current-menu': () => current() && songMenu(current().id),
  'new-playlist': newPlaylist,
  'add-songs': () => addSongsSheet(playlists.find(p => p.id === view.id)),
  rename: () => { const p = playlists.find(x => x.id === view.id); ask('Renombrar playlist', p.name, async n => { p.name = n; await savePlaylist(p); render(); }); },
  'delete-playlist': () => { const p = playlists.find(x => x.id === view.id); confirmSheet('¿Eliminar playlist?', `"${p.name}" se eliminará. Las canciones se quedan en tu biblioteca.`, 'Eliminar', async () => {
    await Store.remove('playlists', p.id); playlists = playlists.filter(x => x !== p); actions.back(); }); },
  toggle, prev, next: () => next(false), shuffle: toggleShuffle,
  repeat: () => { player.repeat = { off: 'all', all: 'one', one: 'off' }[player.repeat]; toast({ off: 'Repetición desactivada', all: 'Repetir todo', one: 'Repetir una' }[player.repeat]); updatePlayerUI(); saveState(); },
  mute: () => { audio.muted = !audio.muted; updatePlayerUI(); },
  'open-player': () => { $('#player').hidden = false; },
  'close-player': () => { $('#player').hidden = true; },
  'close-sheet': closeSheet,
  queue: queueSheet,
  export: exportBackup,
  restore: () => { $('#backup-input').value = ''; $('#backup-input').click(); },
  wipe: () => confirmSheet('¿Borrar todo?', 'Se eliminarán canciones, playlists y favoritas de la app. No se puede deshacer.', 'Borrar todo', async () => {
    stop(); await Store.clear(); songs.clear(); blobs.clear(); playlists = []; pending = {}; history_ = []; go({ name: 'home' }, false); toast('Biblioteca borrada'); })
};
document.addEventListener('click', e => {
  const pick = e.target.closest('[data-pick]');
  if (pick && sheetHandler) return sheetHandler(pick.dataset.pick);
  const el = e.target.closest('[data-action]');
  if (el) actions[el.dataset.action](el);
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { query = t.value; shown = []; $('#results').innerHTML = results(); }
  if (t.id === 'seek') { seeking = true; range(t, t.value / 10); $('#t-cur').textContent = fmt((t.value / 1000) * (audio.duration || 0)); }
  if (t.id === 'volume') { player.volume = audio.volume = t.value / 100; audio.muted = false; range(t, t.value); updatePlayerUI(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'seek') { if (isFinite(audio.duration)) audio.currentTime = (t.value / 1000) * audio.duration; seeking = false; updateProgress(); saveState(); }
  if (t.id === 'volume') saveState();
  if (t.id === 'sort') { songSort = t.value; render(); saveState(); }
  if (t.id === 'file-input') importFiles(t.files);
  if (t.id === 'backup-input' && t.files[0]) importBackup(t.files[0]);
});
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) importFiles(e.dataTransfer.files); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#sheet').hidden) closeSheet(); else $('#player').hidden = true; }
  if (e.code === 'Space' && !e.target.closest('input,button,select')) { e.preventDefault(); toggle(); }
});
addEventListener('pagehide', () => current() && saveState());
document.addEventListener('visibilitychange', () => { if (document.hidden && current()) saveState(); else updatePlayerUI(); });

/* ---------- inicio ---------- */
(async function init() {
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
  // iPadOS no permite que una web cambie el volumen: ahí se muestra una explicación en vez del control.
  if (isIOS) { $('#volume').hidden = true; $('#volume-note').hidden = false; }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Sin modo offline', e));
  try {
    await Store.open();
    const [s, a, p, settings] = await Promise.all(['songs', 'audio', 'playlists', 'settings'].map(Store.all));
    s.forEach(x => songs.set(x.id, x));
    a.forEach(x => blobs.set(x.id, x.blob));
    playlists = p.sort((x, y) => x.createdAt - y.createdAt);
    pending = settings.find(x => x.key === 'pending')?.value || {};
    const st = settings.find(x => x.key === 'state')?.value;
    if (st) {
      Object.assign(player, { shuffle: st.shuffle, repeat: st.repeat, volume: st.volume ?? 1 });
      libTab = st.libTab || libTab; songSort = st.songSort || songSort;
      const id = st.queue[st.index];
      player.queue = st.queue.filter(i => blobs.has(i)); player.base = st.base.filter(i => blobs.has(i));
      if (!isIOS) { audio.volume = player.volume; $('#volume').value = player.volume * 100; }
      if (player.queue.includes(id)) load(player.queue.indexOf(id), false, st.position);
    }
    range($('#volume'), $('#volume').value);
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = '<div class="empty"><h2>No se pudo abrir la biblioteca</h2><p>Sal de la navegación privada y vuelve a abrir la app.</p></div>';
    return;
  }
  setupMediaSession(); updatePlayerUI(); render();
})();
