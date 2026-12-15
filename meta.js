/* Lectura local de etiquetas: ID3 (MP3), MP4/M4A y FLAC. No usa internet. */
const Meta = (() => {
  const latin1 = b => new TextDecoder('windows-1252').decode(b);
  const utf8 = b => new TextDecoder('utf-8').decode(b);
  const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const u32le = (b, o) => ((b[o + 3] << 24) | (b[o + 2] << 16) | (b[o + 1] << 8) | b[o]) >>> 0;
  const sync = (b, o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];

  function text(enc, bytes) {
    let s;
    if (enc === 1) s = new TextDecoder(bytes[0] === 0xFE ? 'utf-16be' : 'utf-16le').decode(bytes);
    else if (enc === 2) s = new TextDecoder('utf-16be').decode(bytes);
    else if (enc === 3) s = utf8(bytes);
    else s = latin1(bytes);
    return s.replace(/^﻿/, '').split('\0')[0].trim();
  }
  const unsync = b => {
    const out = [];
    for (let i = 0; i < b.length; i++) { out.push(b[i]); if (b[i] === 0xFF && b[i + 1] === 0) i++; }
    return new Uint8Array(out);
  };

  function picture(d, v2) {
    const enc = d[0];
    let o = 1, mime;
    if (v2) { mime = latin1(d.subarray(1, 4)).toUpperCase() === 'PNG' ? 'image/png' : 'image/jpeg'; o = 4; }
    else { const end = d.indexOf(0, o); mime = latin1(d.subarray(o, end)) || 'image/jpeg'; o = end + 1; }
    o++; // tipo de imagen
    if (enc === 1 || enc === 2) { while (o + 1 < d.length && (d[o] || d[o + 1])) o += 2; o += 2; }
    else { while (o < d.length && d[o]) o++; o++; }
    if (!mime.includes('/')) mime = 'image/' + mime;
    return new Blob([d.slice(o)], { type: mime });
  }

  function id3(b) {
    const ver = b[3], flags = b[5];
    let body = b.subarray(10, 10 + sync(b, 6));
    if ((flags & 0x80) && ver < 4) body = unsync(body);
    let o = 0;
    if (flags & 0x40 && ver > 2) o = ver === 4 ? sync(body, 0) : u32(body, 0) + 4;
    const out = {}, idLen = ver === 2 ? 3 : 4, head = ver === 2 ? 6 : 10;
    const names = { TIT2: 'title', TPE1: 'artist', TALB: 'album', TRCK: 'track', TT2: 'title', TP1: 'artist', TAL: 'album', TRK: 'track' };
    while (o + head <= body.length && body[o]) {
      const id = latin1(body.subarray(o, o + idLen));
      const size = ver === 2 ? (body[o + 3] << 16) | (body[o + 4] << 8) | body[o + 5] : ver === 4 ? sync(body, o + 4) : u32(body, o + 4);
      const f2 = ver === 2 ? 0 : body[o + 9];
      let d = body.subarray(o + head, o + head + size);
      if (ver === 4) { if (f2 & 1) d = d.subarray(4); if (f2 & 2) d = unsync(d); }
      o += head + size;
      if (!size) continue;
      if (names[id]) out[names[id]] = text(d[0], d.subarray(1));
      else if ((id === 'APIC' || id === 'PIC') && !out.picture) out.picture = picture(d, id === 'PIC');
    }
    return out;
  }

  function mp4(b) {
    const out = {};
    const walk = (start, end) => {
      let o = start;
      while (o + 8 <= end) {
        let size = u32(b, o), head = 8;
        if (size === 1) { size = u32(b, o + 8) * 4294967296 + u32(b, o + 12); head = 16; }
        if (size === 0) size = end - o;
        if (size < head) return;
        const type = latin1(b.subarray(o + 4, o + 8)), s = o + head, e = Math.min(o + size, end);
        if (type === 'moov' || type === 'udta' || type === 'ilst') walk(s, e);
        else if (type === 'meta') walk(s + 4, e);
        else if (['©nam', '©ART', '©alb', 'trkn', 'covr'].includes(type) && latin1(b.subarray(s + 4, s + 8)) === 'data') {
          const kind = u32(b, s + 8), data = b.subarray(s + 16, s + u32(b, s));
          if (type === '©nam') out.title = utf8(data);
          if (type === '©ART') out.artist = utf8(data);
          if (type === '©alb') out.album = utf8(data);
          if (type === 'trkn') out.track = String(data[3] || '');
          if (type === 'covr') out.picture = new Blob([data.slice()], { type: kind === 14 ? 'image/png' : 'image/jpeg' });
        }
        o += size;
      }
    };
    walk(0, b.length);
    return out;
  }

  function flac(b) {
    const out = {};
    let o = 4, last = false;
    while (!last && o + 4 <= b.length) {
      last = !!(b[o] & 0x80);
      const type = b[o] & 0x7F, len = (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3];
      o += 4;
      if (type === 4) {
        let p = o + 4 + u32le(b, o);
        let n = u32le(b, p); p += 4;
        const keys = { TITLE: 'title', ARTIST: 'artist', ALBUM: 'album', TRACKNUMBER: 'track' };
        while (n-- > 0 && p < o + len) {
          const l = u32le(b, p); p += 4;
          const s = utf8(b.subarray(p, p + l)); p += l;
          const i = s.indexOf('='), k = keys[s.slice(0, i).toUpperCase()];
          if (k) out[k] = s.slice(i + 1);
        }
      } else if (type === 6) {
        let p = o + 4;
        const ml = u32(b, p); p += 4;
        const mime = latin1(b.subarray(p, p + ml)); p += ml;
        p += 4 + u32(b, p) + 16;
        const dl = u32(b, p); p += 4;
        out.picture = new Blob([b.slice(p, p + dl)], { type: mime });
      }
      o += len;
    }
    return out;
  }

  function fromName(name) {
    const base = name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\s*\d{1,3}\s*[.\-)]\s+/, '').trim();
    const parts = base.split(/\s+[-–—]\s+/);
    return parts.length > 1 ? { artist: parts[0], title: parts.slice(1).join(' - ') } : { title: base };
  }

  function read(buffer, fileName) {
    const b = new Uint8Array(buffer);
    let tags = {};
    try {
      const magic = latin1(b.subarray(0, 12));
      if (magic.startsWith('ID3')) tags = id3(b);
      else if (magic.startsWith('fLaC')) tags = flac(b);
      else if (magic.slice(4, 8) === 'ftyp') tags = mp4(b);
      if (!tags.title && b.length > 128) {
        const t = b.subarray(b.length - 128);
        if (latin1(t.subarray(0, 3)) === 'TAG') {
          const f = (a, z) => latin1(t.subarray(a, z)).split('\0')[0].trim();
          tags = { title: f(3, 33), artist: f(33, 63), album: f(63, 93), ...tags };
        }
      }
    } catch (e) { console.warn('Etiquetas ilegibles', fileName, e); }
    const n = fromName(fileName);
    return {
      title: tags.title || n.title || 'Sin título',
      artist: tags.artist || n.artist || 'Artista desconocido',
      album: tags.album || 'Sin álbum',
      track: parseInt(tags.track, 10) || 0,
      picture: tags.picture || null
    };
  }
  return { read };
})();
