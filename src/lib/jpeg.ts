export interface JpegInfo {
  width: number;
  height: number;
  /** 1 = greyscale, 3 = colour, 4 = CMYK. */
  components: number;
  bitsPerComponent: number;
  /** EXIF orientation, 1 to 8. 1 means upright. */
  orientation: number;
}

/** Reads the header of a JPEG. Returns null when the data is not a usable JPEG. */
export function readJpegInfo(bytes: Uint8Array): JpegInfo | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let orientation = 1;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0xff) {
      offset += 1; // Padding byte.
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null; // Image data before any frame header.
    const length = view.getUint16(offset + 2);
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      if (offset + 10 > bytes.length) return null;
      const height = view.getUint16(offset + 5);
      const width = view.getUint16(offset + 7);
      if (!width || !height) return null;
      return { width, height, components: bytes[offset + 9], bitsPerComponent: bytes[offset + 4], orientation };
    }
    if (marker === 0xe1) orientation = readOrientation(bytes, offset + 4, length - 2) ?? orientation;
    offset += 2 + length;
  }
  return null;
}

function readOrientation(bytes: Uint8Array, start: number, length: number): number | null {
  if (length < 14 || start + length > bytes.length) return null;
  if (String.fromCharCode(...bytes.subarray(start, start + 4)) !== "Exif") return null;
  const tiff = new DataView(bytes.buffer, bytes.byteOffset + start + 6, length - 6);
  const little = tiff.getUint16(0) === 0x4949;
  const directory = tiff.getUint32(4, little);
  if (directory + 2 > tiff.byteLength) return null;
  const count = tiff.getUint16(directory, little);
  for (let i = 0; i < count; i++) {
    const entry = directory + 2 + i * 12;
    if (entry + 12 > tiff.byteLength) return null;
    if (tiff.getUint16(entry, little) === 0x0112) {
      const value = tiff.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}
