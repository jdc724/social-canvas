'use strict';
// Puts files in one .zip without compressing them, because pictures are already compressed.
const makeZip = (() => {
  const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const crc = (bytes) => {
    let c = 0xffffffff;
    for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const pack = (...fields) => {
    const out = new DataView(new ArrayBuffer(fields.reduce((n, [size]) => n + size, 0)));
    let at = 0;
    for (const [size, value] of fields) {
      if (size === 2) out.setUint16(at, value, true);
      else out.setUint32(at, value, true);
      at += size;
    }
    return new Uint8Array(out.buffer);
  };
  // files: [[name, Uint8Array]]
  return (files, when = new Date()) => {
    const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
    const day = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
    const body = [],
      list = [];
    let at = 0;
    for (const [name, bytes] of files) {
      const label = new TextEncoder().encode(name);
      // version, UTF-8 names, no compression, time, date, checksum, two sizes, name length, no extras
      const facts = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, day], [4, crc(bytes)], [4, bytes.length], [4, bytes.length], [2, label.length], [2, 0]]; // prettier-ignore
      const head = pack([4, 0x04034b50], ...facts);
      body.push(head, label, bytes);
      list.push(pack([4, 0x02014b50], [2, 20], ...facts, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), label);
      at += head.length + label.length + bytes.length;
    }
    const size = list.reduce((n, b) => n + b.length, 0);
    const end = pack([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]); // prettier-ignore
    return new Blob([...body, ...list, end], { type: 'application/zip' });
  };
})();
