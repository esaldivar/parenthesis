/** Largest attachment the server keeps. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

/** What the file picker offers: the standard types, the non-standard JPEG types some devices report, and extensions. */
export const ATTACHMENT_ACCEPT =
  'application/pdf,image/png,image/jpeg,image/pjpeg,image/jpg,.pdf,.png,.jpg,.jpeg,.jpe,.jfif';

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
