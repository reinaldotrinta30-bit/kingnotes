import { getKnowledgeRepository } from '@/infrastructure/persistence/repositoryFactory';

export const KC_BLOB_SCHEME = 'kc-blob://';

const inlineBlobUrlCache = new Map<string, string>();
const inFlightResolutions = new Map<string, Promise<string | null>>();

export function isKcBlobSrc(src?: string | null): boolean {
  return Boolean(src && src.startsWith(KC_BLOB_SCHEME));
}

export function extractKcBlobId(src: string): string {
  return src.slice(KC_BLOB_SCHEME.length);
}

export function getCachedInlineImageSrc(src?: string | null): string | null {
  if (!src) return null;
  if (!isKcBlobSrc(src)) return src;
  return inlineBlobUrlCache.get(extractKcBlobId(src)) ?? null;
}

export async function resolveInlineImageSrc(src?: string | null): Promise<string | null> {
  if (!src) return null;
  if (!isKcBlobSrc(src)) return src;

  const blobId = extractKcBlobId(src);
  const cached = inlineBlobUrlCache.get(blobId);
  if (cached) return cached;

  const existingPromise = inFlightResolutions.get(blobId);
  if (existingPromise) return existingPromise;

  const task = getKnowledgeRepository()
    .getBlob(blobId)
    .then((blob) => {
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      inlineBlobUrlCache.set(blobId, url);
      return url;
    })
    .finally(() => {
      inFlightResolutions.delete(blobId);
    });

  inFlightResolutions.set(blobId, task);
  return task;
}

export async function compressImageFileToWebpBlob(
  file: File,
  maxWidth = 1400,
  quality = 0.84
): Promise<Blob> {
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return file;
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => resolve(blob ?? file),
          'image/webp',
          quality
        );
      };
      img.onerror = () => resolve(file);
      img.src = reader.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

/**
 * Comprime o print para WebP, salva no repositório (Dexie + Storage na nuvem)
 * e devolve a referência compacta `kc-blob://<id>` (zero Base64 no Postgres).
 */
export async function saveInlineImageBlob(
  file: File,
  maxWidth = 1400
): Promise<string> {
  const blob = await compressImageFileToWebpBlob(file, maxWidth);
  const blobId = `card-img-${crypto.randomUUID()}`;
  await getKnowledgeRepository().saveBlob(blobId, blob);

  const objectUrl = URL.createObjectURL(blob);
  inlineBlobUrlCache.set(blobId, objectUrl);

  return `${KC_BLOB_SCHEME}${blobId}`;
}