/** Largest attachment the server keeps. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

/**
 * What the file picker offers: the standard types, the non-standard JPEG types some devices report, iPhone HEIC/HEIF
 * photos (converted to JPEG before upload, see `prepareAttachment`), and extensions.
 */
export const ATTACHMENT_ACCEPT =
  'application/pdf,image/png,image/jpeg,image/pjpeg,image/jpg,image/heic,image/heif,'
  + '.pdf,.png,.jpg,.jpeg,.jpe,.jfif,.heic,.heif';

const BY_TYPE: Record<string, string> = {
  'application/pdf': 'application/pdf',
  'image/png': 'image/png',
  'image/jpeg': 'image/jpeg',
  // Older Windows browsers and some Android galleries report JPEGs under these names.
  'image/pjpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
};

const BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jpe: 'image/jpeg',
  jfif: 'image/jpeg',
};

/**
 * The standard MIME type to send for a chosen file, or null when it isn't a PDF, PNG or JPEG.
 * Devices don't agree on how they label JPEGs (some report `image/pjpeg`, `image/jpg` or nothing),
 * so the file name's extension counts when the reported type doesn't. The server checks the file's
 * bytes before keeping it, so this only decides whether to offer the upload.
 */
export function attachmentType(file: Pick<File, 'name' | 'type'>): string | null {
  const reported = BY_TYPE[file.type.trim().toLowerCase()];
  if (reported) return reported;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  return (extension && BY_EXTENSION[extension]) || null;
}

/** The chosen file with its standard type, so the upload's Content-Type is one the server expects. */
export function withAttachmentType(file: File, type: string): File {
  return file.type === type ? file : new File([file], file.name, { type, lastModified: file.lastModified });
}

/** iPhone photos in their original format (HEIC/HEIF), by type or extension. */
export function isHeic(file: Pick<File, 'name' | 'type'>): boolean {
  return /^image\/hei[cf](-sequence)?$/i.test(file.type.trim()) || /\.hei[cf]$/i.test(file.name);
}

/** Re-encodes a photo as a JPEG whose longest side is at most `maxEdge` pixels, or null when this browser can't read it. */
export type JpegConverter = (file: File, maxEdge: number, quality: number) => Promise<File | null>;

/** The chosen file, ready to upload, or why it can't be attached. */
export type PreparedAttachment = { file: File } | { problem: 'format' | 'size' | 'heic' };

/** Tries large then smaller sizes, so a photo fits the limit while staying legible. */
const ATTEMPTS: readonly [maxEdge: number, quality: number][] = [[4096, 0.85], [3072, 0.8], [2048, 0.75]];

/**
 * Checks a chosen file and, where it helps, turns it into one the server keeps.
 * - iPhone HEIC photos (for example from Files or AirDrop) become JPEGs when the browser can read them, as iPhone
 *   Safari can; elsewhere they get their own message.
 * - Photos over the size limit (an iPhone photo saved as a JPEG often is) are made smaller.
 * PDFs are never changed.
 */
export async function prepareAttachment(
  file: File,
  convert: JpegConverter = convertToJpeg,
  maxBytes = MAX_ATTACHMENT_BYTES,
): Promise<PreparedAttachment> {
  if (file.size === 0) return { problem: 'format' };
  const heic = isHeic(file);
  const type = heic ? null : attachmentType(file);
  if (!heic && !type) return { problem: 'format' };
  if (type && file.size <= maxBytes) return { file: withAttachmentType(file, type) };
  if (type === 'application/pdf') return { problem: 'size' };

  for (const [maxEdge, quality] of ATTEMPTS) {
    const converted = await convert(file, maxEdge, quality).catch(() => null);
    if (!converted) break;
    if (converted.size > 0 && converted.size <= maxBytes) return { file: converted };
  }
  return { problem: heic ? 'heic' : 'size' };
}

/** Draws the photo on a canvas and saves it as a JPEG, following its orientation and dropping its metadata. */
export async function convertToJpeg(file: File, maxEdge: number, quality: number): Promise<File | null> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }
  try {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return null;
    // JPEG has no transparency: a white page keeps transparent PNG receipts readable.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || blob.type !== 'image/jpeg') return null;
    const name = `${file.name.replace(/\.[^./\\]*$/, '') || 'photo'}.jpg`;
    return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}
