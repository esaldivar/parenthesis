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
export type PreparedAttachment = { file: File } | { problem: 'format' | 'size' | 'heic' | 'unreadable' };

/**
 * Photo sizes to try, largest first. 2,048 px on the longest side keeps a receipt or statement legible at a fraction
 * of a phone photo's size, so it uploads several times faster on a cellular connection.
 */
const ATTEMPTS: readonly [maxEdge: number, quality: number][] = [[2048, 0.8], [1600, 0.75], [1280, 0.7]];

/** Photos this small already upload quickly and are sent as they are. */
export const SMALL_PHOTO_BYTES = 500 * 1024;

/** What a file's first bytes say it is: a type the server keeps, an iPhone HEIC/HEIF photo, an AVIF, or neither. */
export type SniffedType = 'application/pdf' | 'image/png' | 'image/jpeg' | 'heic' | 'avif' | null;

const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);
const AVIF_BRANDS = new Set(['avif', 'avis']);

/** The same signatures the server checks (`AttachmentFiles.Detect`), plus HEIC/HEIF/AVIF so they can be converted. */
export function sniffAttachment(head: Uint8Array): SniffedType {
  const starts = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf'; // %PDF-
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  const text = (from: number) => String.fromCharCode(...head.subarray(from, from + 4));
  if (head.length >= 12 && text(4) === 'ftyp') {
    if (HEIC_BRANDS.has(text(8))) return 'heic';
    if (AVIF_BRANDS.has(text(8))) return 'avif';
  }
  return null;
}

/**
 * Checks a chosen file by its own bytes, as the server will, and where it helps turns it into one the server keeps.
 * A file's name and reported type aren't trusted: an iPhone can label a HEIC photo `IMG_1234.jpeg` / `image/jpeg`
 * (#847), which the server then refuses.
 * - A PDF is never changed; it's sent as it is when it fits.
 * - A PNG or JPEG of 500 KB or less is sent as it is, labelled by its content.
 * - Any other photo becomes a JPEG of at most 2,048 px on its longest side, so it uploads quickly; HEIC/HEIF from an
 *   iPhone included, where the browser can read it (iPhone Safari and Chrome can). If that isn't smaller, or this
 *   browser can't read the photo, a PNG or JPEG that fits is sent as it is; otherwise HEIC gets its own message.
 */
export async function prepareAttachment(
  file: File,
  convert: JpegConverter = convertToJpeg,
  maxBytes = MAX_ATTACHMENT_BYTES,
  smallBytes = SMALL_PHOTO_BYTES,
): Promise<PreparedAttachment> {
  // Read the whole file now, while it's chosen. iPhone Safari hands over photos as temporary copies that can be gone
  // or empty by the time the form is sent, so the upload is built from these bytes, never from the picked file.
  const bytes = await readAll(file);
  if (!bytes || bytes.byteLength === 0) return { problem: 'unreadable' };
  const copy = new File([bytes], file.name, { type: file.type, lastModified: file.lastModified });

  const sniffed = sniffAttachment(new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)));
  const kept = sniffed === 'heic' || sniffed === 'avif' ? null : sniffed;
  if (kept === 'application/pdf') return copy.size <= maxBytes ? { file: withAttachmentType(copy, kept) } : { problem: 'size' };
  const original = kept && copy.size <= maxBytes ? withAttachmentType(copy, kept) : null;
  if (original && original.size <= smallBytes) return { file: original };

  // Only HEIC/HEIF gets the HEIC message; an AVIF the browser can't read gets the general one, even if misnamed.
  const heic = sniffed === 'heic' || (sniffed !== 'avif' && isHeic(file));
  const claimed = attachmentType(file);
  const anImage = kept !== null || heic || sniffed === 'avif' || file.type.startsWith('image/') || (claimed !== null && claimed !== 'application/pdf');
  if (!anImage) return { problem: 'format' };

  for (const [maxEdge, quality] of ATTEMPTS) {
    const converted = await convert(copy, maxEdge, quality).catch(() => null);
    if (!converted) break;
    if (converted.size > 0 && converted.size <= maxBytes) {
      return { file: original && original.size <= converted.size ? original : converted };
    }
  }
  if (original) return { file: original };
  if (kept) return { problem: 'size' };
  return { problem: heic ? 'heic' : 'format' };
}

/** The file's bytes, or null when the browser can't read it. */
async function readAll(file: File): Promise<ArrayBuffer | null> {
  try {
    return await file.arrayBuffer();
  } catch {
    return null;
  }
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
