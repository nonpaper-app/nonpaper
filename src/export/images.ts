/** Pictures from the text for the exports: bytes, type and size in pixels, read from the file's own header. */

export interface PictureData {
  bytes: Uint8Array;
  type: "png" | "jpg" | "gif" | "bmp" | "other";
  width: number;
  height: number;
}

export function pictureData(dataUrl: string): PictureData | null {
  const [head, body] = dataUrl.split(",", 2);
  if (!body || !head.includes(";base64")) return null;
  const bin = atob(body);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const be16 = (i: number) => (bytes[i] << 8) | bytes[i + 1];
  const be32 = (i: number) => ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0;
  const le16 = (i: number) => bytes[i] | (bytes[i + 1] << 8);
  const le32 = (i: number) => (bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24)) >>> 0;
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { bytes, type: "png", width: be32(16), height: be32(20) };
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return { bytes, type: "gif", width: le16(6), height: le16(8) };
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return { bytes, type: "bmp", width: le32(18), height: Math.abs(le32(22) | 0) };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    // JPEG: walk the segments to the first start-of-frame, which holds the size.
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = bytes[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
        return { bytes, type: "jpg", width: be16(i + 7), height: be16(i + 5) };
      i += 2 + be16(i + 2);
    }
    return null;
  }
  return { bytes, type: "other", width: 0, height: 0 };
}

/** Fits a picture into a box, never enlarging it past its own size at 150 dpi. */
export function fit(p: { width: number; height: number }, maxW: number, maxH: number, pxPerUnit: number) {
  const w = Math.min(maxW, p.width / pxPerUnit);
  const h = (w * p.height) / p.width;
  return h > maxH ? { width: (maxH * p.width) / p.height, height: maxH } : { width: w, height: h };
}
