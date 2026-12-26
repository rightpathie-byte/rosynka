// A photo from the phone → four small files (06-architecture §9). The original never leaves the phone.
import { MAX_PHOTO_BYTES, MEDIA_WIDTHS } from "../../../shared/constants";
import { ApiFailure, upload } from "../api/client";
import { fit } from "./photoSize";

export class PhotoError extends Error {
  constructor(readonly why: "big" | "unreadable") {
    super(why);
  }
}

/** An <img> and not createImageBitmap: it turns the photo the way the camera was held on every phone. */
async function read(file: Blob): Promise<HTMLImageElement> {
  // A data: address: the page's security policy allows no blob: pictures.
  const url = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new PhotoError("unreadable"));
    r.readAsDataURL(file);
  });
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => Promise.reject(new PhotoError("unreadable")));
  if (!img.naturalWidth) throw new PhotoError("unreadable");
  return img;
}

function encode(img: HTMLImageElement, size: { w: number; h: number }, type: string): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = size.w;
  canvas.height = size.h;
  const g = canvas.getContext("2d");
  if (!g) throw new PhotoError("unreadable");
  g.imageSmoothingQuality = "high";
  if (type === "image/jpeg") {
    // JPEG has no transparency: it would turn black.
    g.fillStyle = "white";
    g.fillRect(0, 0, size.w, size.h);
  }
  g.drawImage(img, 0, 0, size.w, size.h);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new PhotoError("unreadable"))), type, 0.82));
}

/** iPhone can't write WebP: it silently gives a PNG, ten times heavier. */
async function canWebp(): Promise<boolean> {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  return new Promise((resolve) => c.toBlob((b) => resolve(b?.type === "image/webp"), "image/webp"));
}

/** → the address to store with the product, "tg:<id>". `onProgress` — 0…100. */
export async function uploadPhoto(file: File, onProgress: (percent: number) => void): Promise<string> {
  if (file.size > MAX_PHOTO_BYTES) throw new PhotoError("big");
  const img = await read(file);
  const type = (await canWebp()) ? "image/webp" : "image/jpeg";
  const form = new FormData();
  for (const width of MEDIA_WIDTHS) form.set(String(width), await encode(img, fit(img.naturalWidth, img.naturalHeight, width), type), `${width}`);
  const { w, h } = fit(img.naturalWidth, img.naturalHeight, MEDIA_WIDTHS[0]);
  form.set("w", String(w));
  form.set("h", String(h));
  const { src } = await upload<{ src: string }>("/admin/media", form, onProgress);
  if (!src) throw new ApiFailure("INTERNAL");
  return src;
}
