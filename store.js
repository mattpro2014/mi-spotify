/* Base de datos local (IndexedDB). Todo se queda en el dispositivo. */
const Store = (() => {
  let db;
  const open = () => new Promise((resolve, reject) => {
    const req = indexedDB.open('mi-spotify', 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore('songs', { keyPath: 'id' });
      d.createObjectStore('audio', { keyPath: 'id' });
      d.createObjectStore('playlists', { keyPath: 'id' });
      d.createObjectStore('settings', { keyPath: 'key' });
    };
    req.onsuccess = () => { db = req.result; db.onversionchange = () => db.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });
  // Ejecuta una transacción y resuelve cuando los datos ya están escritos.
  const run = (stores, mode, fn) => new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const result = fn(name => tx.objectStore(name));
    tx.oncomplete = () => resolve(result && result.result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('No se pudo guardar'));
  });
  return {
    open,
    all: s => run([s], 'readonly', o => o(s).getAll()),
    put: (s, v) => run([s], 'readwrite', o => { o(s).put(v); }),
    remove: (s, k) => run([s], 'readwrite', o => { o(s).delete(k); }),
    addSong: (song, audio) => run(['songs', 'audio'], 'readwrite', o => { o('songs').put(song); o('audio').put(audio); }),
    removeSong: id => run(['songs', 'audio'], 'readwrite', o => { o('songs').delete(id); o('audio').delete(id); }),
    clear: () => run(['songs', 'audio', 'playlists', 'settings'], 'readwrite', o => ['songs', 'audio', 'playlists', 'settings'].forEach(s => o(s).clear()))
  };
})();
