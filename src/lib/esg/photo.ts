"use client";

// A phone photo of a bill, made ready to upload in the browser: turned upright,
// cropped to the paper when the paper stands out from what it lies on, and made
// smaller (longest side 2000 px, JPEG). Nothing leaves the device until the person
// chooses Upload.

export type PreparedPhoto = { cropped: File | null; whole: File; before: number; after: number; preview: string; wholePreview: string };

const MAX_SIDE = 2000;
const QUALITY = 0.82;
const SAMPLE = 240; // px, the small copy the paper is found on

async function load(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    } catch {
      /* fall back to an <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Otsu's threshold over a luminance histogram. */
function otsu(hist: number[], total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, at = 127;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; at = i; }
  }
  return at;
}

/** The longest run of indexes whose share of paper pixels is above ``min``. */
function span(share: number[], min: number): [number, number] | null {
  let best: [number, number] | null = null, start = -1;
  for (let i = 0; i <= share.length; i++) {
    if (i < share.length && share[i] >= min) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      if (!best || i - start > best[1] - best[0]) best = [start, i];
      start = -1;
    }
  }
  return best;
}

/** Where the paper is, as fractions of the image, or null when it does not clearly stand out. */
export function findPaper(data: Uint8ClampedArray, w: number, h: number): { x: number; y: number; w: number; h: number } | null {
  const lum = new Uint8Array(w * h);
  const hist = new Array(256).fill(0);
  for (let i = 0; i < w * h; i++) {
    const v = Math.round(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]);
    lum[i] = v;
    hist[v]++;
  }
  const t = otsu(hist, w * h);
  const rows = new Array(h).fill(0), cols = new Array(w).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lum[y * w + x] > t) { rows[y]++; cols[x]++; }
  const ry = span(rows.map((n) => n / w), 0.5), rx = span(cols.map((n) => n / h), 0.5);
  if (!ry || !rx) return null;
  const pad = 0.01;
  const box = { x: Math.max(0, rx[0] / w - pad), y: Math.max(0, ry[0] / h - pad), w: 0, h: 0 };
  box.w = Math.min(1, rx[1] / w + pad) - box.x;
  box.h = Math.min(1, ry[1] / h + pad) - box.y;
  const area = box.w * box.h;
  return area > 0.25 && area < 0.92 ? box : null; // nothing to gain, or not sure it is the paper
}

function toFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(new File([b], name, { type: "image/jpeg" })) : reject(new Error("The photo could not be prepared."))), "image/jpeg", QUALITY));
}

function draw(img: ImageBitmap | HTMLImageElement, sx: number, sy: number, sw: number, sh: number): HTMLCanvasElement {
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const c = document.createElement("canvas");
  c.width = Math.round(sw * scale);
  c.height = Math.round(sh * scale);
  c.getContext("2d")!.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const img = await load(file);
  const W = img.width, H = img.height;
  const name = (file.name.replace(/\.[^.]+$/, "") || "bill-photo") + ".jpg";
  const whole = await toFile(draw(img, 0, 0, W, H), name);
  const s = Math.min(1, SAMPLE / Math.max(W, H));
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(W * s));
  small.height = Math.max(1, Math.round(H * s));
  const ctx = small.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, small.width, small.height);
  const box = findPaper(ctx.getImageData(0, 0, small.width, small.height).data, small.width, small.height);
  const cropped = box ? await toFile(draw(img, box.x * W, box.y * H, box.w * W, box.h * H), name) : null;
  if ("close" in img) img.close();
  const use = cropped ?? whole;
  return { cropped, whole, before: file.size, after: use.size, preview: URL.createObjectURL(use), wholePreview: URL.createObjectURL(whole) };
}

export function fmtSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
