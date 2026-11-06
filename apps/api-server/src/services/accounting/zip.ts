/**
 * A minimal ZIP writer for "Tải bộ hồ sơ" (DAC-TA-WEB-CAP-CAO.md, bước 3): files are stored as they are (PDF and photos are
 * already compressed), names are UTF-8, and each file is written out as soon as it is added, so the server never holds the
 * whole bundle in memory. Up to 65 535 files and 4 GB — the bundle route keeps far below both.
 */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(b: Buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** MS-DOS date and time of a moment, as shown in Vietnam (UTC+7). */
function dosTime(d: Date) {
  const v = new Date(d.getTime() + 7 * 3600000);
  const time = (v.getUTCHours() << 11) | (v.getUTCMinutes() << 5) | Math.floor(v.getUTCSeconds() / 2);
  const date = ((Math.max(1980, v.getUTCFullYear()) - 1980) << 9) | ((v.getUTCMonth() + 1) << 5) | v.getUTCDate();
  return { time, date };
}

export class ZipWriter {
  private offset = 0;
  private central: Buffer[] = [];
  private count = 0;
  constructor(private write: (chunk: Buffer) => void) {}
  add(name: string, data: Buffer, at = new Date()) {
    const n = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const { time, date } = dosTime(at);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26); local.writeUInt16LE(0, 28);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(20, 6); head.writeUInt16LE(0x0800, 8); head.writeUInt16LE(0, 10);
    head.writeUInt16LE(time, 12); head.writeUInt16LE(date, 14); head.writeUInt32LE(crc, 16); head.writeUInt32LE(data.length, 20); head.writeUInt32LE(data.length, 24);
    head.writeUInt16LE(n.length, 28); head.writeUInt16LE(0, 30); head.writeUInt16LE(0, 32); head.writeUInt16LE(0, 34); head.writeUInt16LE(0, 36);
    head.writeUInt32LE(0, 38); head.writeUInt32LE(this.offset, 42);
    this.central.push(head, n);
    this.write(Buffer.concat([local, n]));
    this.write(data);
    this.offset += 30 + n.length + data.length;
    this.count++;
  }
  finish() {
    const dir = Buffer.concat(this.central);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
    end.writeUInt16LE(this.count, 8); end.writeUInt16LE(this.count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(this.offset, 16); end.writeUInt16LE(0, 20);
    this.write(dir);
    this.write(end);
  }
}
