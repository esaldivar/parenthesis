import { ATTACHMENT_ACCEPT, attachmentType, convertToJpeg, isHeic, prepareAttachment, sniffAttachment, withAttachmentType } from './attachment';

describe('attachmentType', () => {
  const file = (name: string, type: string) => ({ name, type });

  it('accepts the standard types', () => {
    expect(attachmentType(file('receipt.pdf', 'application/pdf'))).toBe('application/pdf');
    expect(attachmentType(file('receipt.png', 'image/png'))).toBe('image/png');
    expect(attachmentType(file('receipt.jpg', 'image/jpeg'))).toBe('image/jpeg');
  });

  it('accepts JPEGs that devices label differently', () => {
    expect(attachmentType(file('photo.jpg', 'image/pjpeg'))).toBe('image/jpeg');
    expect(attachmentType(file('photo.jpg', 'image/jpg'))).toBe('image/jpeg');
    expect(attachmentType(file('photo', 'IMAGE/JPEG'))).toBe('image/jpeg');
  });

  it('falls back to the extension when the type is missing or generic', () => {
    expect(attachmentType(file('IMG_0001.JPG', ''))).toBe('image/jpeg');
    expect(attachmentType(file('scan.jpeg', 'application/octet-stream'))).toBe('image/jpeg');
    expect(attachmentType(file('photo.jfif', ''))).toBe('image/jpeg');
    expect(attachmentType(file('photo.jpe', ''))).toBe('image/jpeg');
    expect(attachmentType(file('statement.PDF', ''))).toBe('application/pdf');
  });

  it('refuses other files', () => {
    expect(attachmentType(file('photo.heic', 'image/heic'))).toBeNull();
    expect(attachmentType(file('notes.txt', 'text/plain'))).toBeNull();
    expect(attachmentType(file('receipt', ''))).toBeNull();
    expect(attachmentType(file('receipt.jpg.exe', 'application/x-msdownload'))).toBeNull();
  });
});

describe('withAttachmentType', () => {
  it('relabels a file with the standard type and keeps its name and contents', async () => {
    const original = new File(['jpeg bytes'], 'photo.jpg', { type: 'image/pjpeg' });
    const relabelled = withAttachmentType(original, 'image/jpeg');
    expect(relabelled.type).toBe('image/jpeg');
    expect(relabelled.name).toBe('photo.jpg');
    expect(await relabelled.text()).toBe('jpeg bytes');
  });

  it('returns the same file when the type is already standard', () => {
    const original = new File(['png'], 'a.png', { type: 'image/png' });
    expect(withAttachmentType(original, 'image/png')).toBe(original);
  });
});

describe('prepareAttachment', () => {
  const JPEG = [0xff, 0xd8, 0xff, 0xe0];
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const PDF = [...'%PDF-1.7'].map((c) => c.charCodeAt(0));
  const HEIC = [0, 0, 0, 0x18, ...'ftypheic'].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c));
  /** A file of `size` bytes that starts with `head`. */
  const made = (head: number[], size: number, name: string, type = '') => {
    const bytes = new Uint8Array(Math.max(size, head.length));
    bytes.set(head);
    return new File([bytes], name, { type });
  };
  const converted = (size: number) => new File([new Uint8Array(size)], 'IMG_0001.jpg', { type: 'image/jpeg' });

  it('keeps a real JPEG that fits, relabelled with the standard type', async () => {
    const convert = vi.fn();
    const result = await prepareAttachment(made(JPEG, 10, 'photo.jpg', 'image/pjpeg'), convert, 100);
    expect(result).toEqual({ file: expect.objectContaining({ type: 'image/jpeg', name: 'photo.jpg' }) });
    expect(convert).not.toHaveBeenCalled();
  });

  it('labels a file by its content, not its name', async () => {
    const result = await prepareAttachment(made(PNG, 10, 'scan.jpg', 'image/jpeg'), vi.fn(), 100);
    expect(result).toEqual({ file: expect.objectContaining({ type: 'image/png' }) });
  });

  it('converts an iPhone HEIC photo named and typed as a JPEG (#847)', async () => {
    const photo = made(HEIC, 50, 'IMG_5677.jpeg', 'image/jpeg');
    const convert = vi.fn().mockResolvedValue(converted(40));
    const result = await prepareAttachment(photo, convert, 100);
    expect(result).toEqual({ file: converted(40) });
    expect(convert).toHaveBeenCalledWith(photo, 2048, 0.8);
  });

  it('turns a HEIC photo into a JPEG, by its bytes or its name', async () => {
    const convert = vi.fn().mockResolvedValue(converted(40));
    expect(await prepareAttachment(made(HEIC, 50, 'IMG_0001.HEIC', 'image/heic'), convert, 100)).toEqual({ file: converted(40) });
    expect(await prepareAttachment(made([1, 2, 3], 50, 'IMG_0001.heif'), convert, 100)).toEqual({ file: converted(40) });
  });

  it('explains HEIC when the browser cannot read it', async () => {
    const result = await prepareAttachment(made(HEIC, 50, 'IMG_0001.jpeg', 'image/jpeg'), vi.fn().mockResolvedValue(null), 100);
    expect(result).toEqual({ problem: 'heic' });
  });

  it('converts an AVIF, and gives the general message, not the HEIC one, when it can’t be read', async () => {
    const avif = made([0, 0, 0, 0x1c, ...'ftypavif'].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c)), 50, 'IMG_0002.heic', 'image/heic');
    expect(await prepareAttachment(avif, vi.fn().mockResolvedValue(converted(40)), 100)).toEqual({ file: converted(40) });
    expect(await prepareAttachment(avif, vi.fn().mockResolvedValue(null), 100)).toEqual({ problem: 'format' });
  });

  it('converts another image the browser can read, such as a WebP named .jpg', async () => {
    const webp = made([...'RIFF0000WEBP'].map((c) => c.charCodeAt(0)), 50, 'photo.jpg', 'image/jpeg');
    expect(await prepareAttachment(webp, vi.fn().mockResolvedValue(converted(40)), 100)).toEqual({ file: converted(40) });
    expect(await prepareAttachment(webp, vi.fn().mockResolvedValue(null), 100)).toEqual({ problem: 'format' });
  });

  it('makes a photo over the limit smaller, trying smaller sizes until it fits', async () => {
    const convert = vi.fn().mockResolvedValueOnce(converted(150)).mockResolvedValueOnce(converted(90));
    const result = await prepareAttachment(made(JPEG, 200, 'big.jpg', 'image/jpeg'), convert, 100);
    expect(result).toEqual({ file: converted(90) });
    expect(convert.mock.calls.map(([, edge]) => edge)).toEqual([2048, 1600]);
  });

  it('shrinks a photo that fits but is large, so it uploads quickly', async () => {
    const convert = vi.fn().mockResolvedValue(converted(30));
    expect(await prepareAttachment(made(JPEG, 80, 'IMG_5695.jpeg', 'image/jpeg'), convert, 100, 50)).toEqual({ file: converted(30) });
    expect(convert).toHaveBeenCalledWith(expect.objectContaining({ name: 'IMG_5695.jpeg' }), 2048, 0.8);
  });

  it('sends a small photo as it is, without re-encoding it', async () => {
    const convert = vi.fn();
    const result = await prepareAttachment(made(PNG, 40, 'screenshot.png', ''), convert, 100, 50);
    expect(result).toEqual({ file: expect.objectContaining({ name: 'screenshot.png', type: 'image/png', size: 40 }) });
    expect(convert).not.toHaveBeenCalled();
  });

  it('keeps the original when shrinking does not make it smaller, or the browser cannot read it', async () => {
    const original = expect.objectContaining({ name: 'IMG_5695.jpeg', type: 'image/jpeg', size: 80 });
    expect(await prepareAttachment(made(JPEG, 80, 'IMG_5695.jpeg', 'image/jpeg'), vi.fn().mockResolvedValue(converted(90)), 100, 50))
      .toEqual({ file: original });
    expect(await prepareAttachment(made(JPEG, 80, 'IMG_5695.jpeg', 'image/jpeg'), vi.fn().mockResolvedValue(null), 100, 50))
      .toEqual({ file: original });
  });

  it('reports the size when a photo cannot be made small enough', async () => {
    const result = await prepareAttachment(made(JPEG, 200, 'big.jpg', 'image/jpeg'), vi.fn().mockResolvedValue(converted(150)), 100);
    expect(result).toEqual({ problem: 'size' });
  });

  it('never changes a PDF', async () => {
    const convert = vi.fn();
    expect(await prepareAttachment(made(PDF, 200, 'statement.pdf', 'application/pdf'), convert, 100)).toEqual({ problem: 'size' });
    expect(await prepareAttachment(made(PDF, 20, 'statement', ''), convert, 100)).toEqual({
      file: expect.objectContaining({ type: 'application/pdf' }),
    });
    expect(convert).not.toHaveBeenCalled();
  });

  it('refuses files that are neither a PDF nor an image', async () => {
    const convert = vi.fn();
    expect(await prepareAttachment(made([0x68, 0x69], 5, 'notes.txt', 'text/plain'), convert, 100)).toEqual({ problem: 'format' });
    expect(await prepareAttachment(made([0x68, 0x69], 5, 'fake.pdf', 'application/pdf'), convert, 100)).toEqual({ problem: 'format' });
    expect(convert).not.toHaveBeenCalled();
  });

  it('asks for the file again when it is empty or the browser cannot read it', async () => {
    const convert = vi.fn();
    expect(await prepareAttachment(new File([], 'photo.jpg', { type: 'image/jpeg' }), convert, 100)).toEqual({ problem: 'unreadable' });
    const gone = made(JPEG, 20, 'IMG_5677.jpeg', 'image/jpeg');
    vi.spyOn(gone, 'arrayBuffer').mockRejectedValue(new DOMException('gone', 'NotReadableError'));
    expect(await prepareAttachment(gone, convert, 100)).toEqual({ problem: 'unreadable' });
    expect(convert).not.toHaveBeenCalled();
  });

  it('uploads its own copy of the bytes, which still reads after the chosen file stops being readable (#847)', async () => {
    const chosen = made(JPEG, 20, 'IMG_5677.jpeg', 'image/jpeg');
    const prepared = await prepareAttachment(chosen, vi.fn(), 100);
    if (!('file' in prepared)) throw new Error('expected a file');
    expect(prepared.file).not.toBe(chosen);
    vi.spyOn(chosen, 'arrayBuffer').mockRejectedValue(new DOMException('gone', 'NotReadableError'));
    vi.spyOn(chosen, 'slice').mockImplementation(() => { throw new DOMException('gone', 'NotReadableError'); });
    expect([...new Uint8Array(await prepared.file.arrayBuffer())]).toEqual([...new Uint8Array(await made(JPEG, 20, 'x').arrayBuffer())]);
  });

  it('converts from the copy, not from the chosen file', async () => {
    const chosen = made(HEIC, 50, 'IMG_0001.heic', 'image/heic');
    const convert = vi.fn().mockResolvedValue(converted(10));
    await prepareAttachment(chosen, convert, 100);
    expect(convert.mock.calls[0][0]).not.toBe(chosen);
    expect(convert.mock.calls[0][0]).toEqual(expect.objectContaining({ name: 'IMG_0001.heic', type: 'image/heic', size: 50 }));
  });

  it('treats a converter error like a browser that cannot read the photo', async () => {
    const heic = made(HEIC, 50, 'IMG_0001.heic', 'image/heic');
    expect(await prepareAttachment(heic, vi.fn().mockRejectedValue(new Error('decode')), 100)).toEqual({ problem: 'heic' });
  });
});

describe('sniffAttachment', () => {
  const bytes = (...values: (number | string)[]) =>
    new Uint8Array(values.flatMap((v) => (typeof v === 'string' ? [...v].map((c) => c.charCodeAt(0)) : [v])));

  it('matches the server’s signatures and iPhone image containers', () => {
    expect(sniffAttachment(bytes('%PDF-1.4'))).toBe('application/pdf');
    expect(sniffAttachment(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffAttachment(bytes(0xff, 0xd8, 0xff, 0xe1))).toBe('image/jpeg');
    for (const brand of ['heic', 'heix', 'mif1']) {
      expect(sniffAttachment(bytes(0, 0, 0, 0x18, 'ftyp', brand))).toBe('heic');
    }
    expect(sniffAttachment(bytes(0, 0, 0, 0x18, 'ftyp', 'avif'))).toBe('avif');
    expect(sniffAttachment(bytes(0, 0, 0, 0x18, 'ftyp', 'isom'))).toBeNull(); // an MP4 video
    expect(sniffAttachment(bytes('hello'))).toBeNull();
    expect(sniffAttachment(new Uint8Array())).toBeNull();
  });
});

describe('isHeic', () => {
  it('matches iPhone original-format photos only', () => {
    expect(isHeic({ name: 'IMG_0001.HEIC', type: '' })).toBe(true);
    expect(isHeic({ name: 'photo', type: 'image/heif' })).toBe(true);
    expect(isHeic({ name: 'photo.jpg', type: 'image/jpeg' })).toBe(false);
  });
});

describe('ATTACHMENT_ACCEPT', () => {
  it('offers HEIC photos so the picker shows them for conversion', () => {
    for (const entry of ['image/heic', 'image/heif', '.heic', '.heif', 'image/jpeg', 'application/pdf', '.jpg']) {
      expect(ATTACHMENT_ACCEPT.split(',')).toContain(entry);
    }
  });
});

describe('convertToJpeg', () => {
  const drawn: { width: number; height: number }[] = [];
  let blobType = 'image/jpeg';
  let context: { fillStyle: string; fillRect: ReturnType<typeof vi.fn>; drawImage: ReturnType<typeof vi.fn> } | null;
  const close = vi.fn();

  beforeEach(() => {
    drawn.length = 0;
    blobType = 'image/jpeg';
    context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() };
    close.mockClear();
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 8000, height: 6000, close }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      drawn.push({ width: this.width, height: this.height });
      return context as unknown as CanvasRenderingContext2D;
    } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback: BlobCallback) => {
      callback(new Blob(['jpeg'], { type: blobType }));
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('draws the photo upright, scaled to the longest side, on white, and names it .jpg', async () => {
    const photo = new File(['heic'], 'IMG_0001.HEIC', { type: 'image/heic', lastModified: 5 });
    const result = await convertToJpeg(photo, 4096, 0.85);
    expect(createImageBitmap).toHaveBeenCalledWith(photo, { imageOrientation: 'from-image' });
    expect(drawn).toEqual([{ width: 4096, height: 3072 }]);
    expect(context!.fillStyle).toBe('#fff');
    expect(context!.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 4096, 3072);
    expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.85);
    expect(result).toEqual(expect.objectContaining({ name: 'IMG_0001.jpg', type: 'image/jpeg', lastModified: 5 }));
    expect(close).toHaveBeenCalled();
  });

  it('keeps a small photo at its own size', async () => {
    vi.mocked(createImageBitmap).mockResolvedValue({ width: 600, height: 800, close } as unknown as ImageBitmap);
    await convertToJpeg(new File(['x'], 'scan.png', { type: 'image/png' }), 4096, 0.85);
    expect(drawn).toEqual([{ width: 600, height: 800 }]);
  });

  it('returns null when the browser cannot read the photo', async () => {
    vi.mocked(createImageBitmap).mockRejectedValue(new DOMException('decode'));
    expect(await convertToJpeg(new File(['x'], 'IMG.heic'), 4096, 0.85)).toBeNull();
  });

  it('returns null without a 2D canvas, or when the browser cannot save a JPEG', async () => {
    context = null;
    expect(await convertToJpeg(new File(['x'], 'a.jpg'), 4096, 0.85)).toBeNull();
    context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() };
    blobType = 'image/png';
    expect(await convertToJpeg(new File(['x'], 'a.jpg'), 4096, 0.85)).toBeNull();
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('returns null where createImageBitmap is missing', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    expect(await convertToJpeg(new File(['x'], 'a.jpg'), 4096, 0.85)).toBeNull();
  });

  it('is what prepareAttachment uses by default', async () => {
    const heic = new File(['heic'], 'IMG_0002.heic', { type: 'image/heic' });
    const result = await prepareAttachment(heic);
    expect(result).toEqual({ file: expect.objectContaining({ name: 'IMG_0002.jpg', type: 'image/jpeg' }) });
  });
});
