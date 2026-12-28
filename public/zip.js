/* A tiny zip writer and reader. Photos are already compressed, so files are stored as they are. */
const Zip = (() => {
  const table = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
  async function crcBlob(blob){let c=~0;for(let off=0;off<blob.size;off+=4194304){const b=new Uint8Array(await blob.slice(off,off+4194304).arrayBuffer());for(const x of b)c=table[(c^x)&255]^c>>>8;}return ~c>>>0;}
  const pack = list => { const v = new DataView(new ArrayBuffer(list.reduce((n, [s]) => n + s, 0))); let at = 0; for (const [s, n] of list) { s === 2 ? v.setUint16(at, n, true) : v.setUint32(at, n, true); at += s; } return v.buffer; };
  function writer() {
    const parts = [], index = []; let at = 0, count = 0;
    return {
      async add(name, blob) {
        const n = new TextEncoder().encode(name), sum = await crcBlob(blob), size = blob.size;
        const same = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x5821], [4, sum], [4, size], [4, size], [2, n.length], [2, 0]];
        index.push(pack([[4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
        const head = pack([[4, 0x04034b50], ...same]); parts.push(head, n, blob); at += head.byteLength + n.length + size; count++;
      },
      end() { const size = index.reduce((n, p) => n + p.byteLength, 0); return new Blob([...parts, ...index, pack([[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, at], [2, 0]])], { type: 'application/zip' }); }
    };
  }
  async function reader(file) {
    const from = Math.max(0, file.size - 66000), tail = new DataView(await file.slice(from).arrayBuffer()); let e = tail.byteLength - 22;
    while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('zip');
    const count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true), v = new DataView(await file.slice(start, start + size).arrayBuffer()), files = new Map(); let p = 0;
    for (let i = 0; i < count; i++) { const n = v.getUint16(p + 28, true), name = new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, n)); files.set(name, { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), original:v.getUint32(p+24,true), crc:v.getUint32(p+16,true), at: v.getUint32(p + 42, true) }); p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
    return { async get(name) {
      const f = files.get(name) || files.get([...files.keys()].find(k => k.endsWith('/' + name))); if (!f) throw new Error('missing ' + name);
      const h = new DataView(await file.slice(f.at, f.at + 30).arrayBuffer()), at = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = file.slice(at, at + f.size);
      let data;if(f.how===0)data=raw;else if(f.how===8)data=await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();else throw Error('zip');if(data.size!==f.original||await crcBlob(data)!==f.crc)throw Error('Damaged backup entry');return data;
    } };
  }
  return { writer, reader };
})();
