import { attachmentType, isHeic, prepareAttachment, withAttachmentType } from './attachment';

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
  const bytes = (size: number) => new Uint8Array(size);
  const jpeg = (name: string, size: number) => new File([bytes(size)], name, { type: 'image/jpeg' });
  const converted = (size: number) => new File([bytes(size)], 'IMG_0001.jpg', { type: 'image/jpeg' });

  it('keeps a file that already fits, relabelled with the standard type', async () => {
    const convert = vi.fn();
    const result = await prepareAttachment(new File([bytes(10)], 'photo.jpg', { type: 'image/pjpeg' }), convert, 100);
    expect(result).toEqual({ file: expect.objectContaining({ type: 'image/jpeg', name: 'photo.jpg' }) });
    expect(convert).not.toHaveBeenCalled();
  });

  it('turns an iPhone HEIC photo into a JPEG when the browser can read it', async () => {
    const heic = new File([bytes(50)], 'IMG_0001.HEIC', { type: 'image/heic' });
    const convert = vi.fn().mockResolvedValue(converted(40));
    const result = await prepareAttachment(heic, convert, 100);
    expect(result).toEqual({ file: converted(40) });
    expect(convert).toHaveBeenCalledWith(heic, 4096, 0.85);
  });

  it('recognises HEIC by extension when the type is missing', async () => {
    const convert = vi.fn().mockResolvedValue(converted(40));
    await prepareAttachment(new File([bytes(50)], 'IMG_0001.heif'), convert, 100);
    expect(convert).toHaveBeenCalled();
  });

  it('explains HEIC when the browser cannot read it', async () => {
    const result = await prepareAttachment(new File([bytes(50)], 'IMG_0001.heic', { type: 'image/heic' }), vi.fn().mockResolvedValue(null), 100);
    expect(result).toEqual({ problem: 'heic' });
  });

  it('makes a photo over the limit smaller, trying smaller sizes until it fits', async () => {
    const convert = vi.fn().mockResolvedValueOnce(converted(150)).mockResolvedValueOnce(converted(90));
    const result = await prepareAttachment(jpeg('big.jpg', 200), convert, 100);
    expect(result).toEqual({ file: converted(90) });
    expect(convert.mock.calls.map(([, edge]) => edge)).toEqual([4096, 3072]);
  });

  it('reports the size when a photo cannot be made small enough', async () => {
    const result = await prepareAttachment(jpeg('big.jpg', 200), vi.fn().mockResolvedValue(converted(150)), 100);
    expect(result).toEqual({ problem: 'size' });
  });

  it('never changes a PDF', async () => {
    const convert = vi.fn();
    const result = await prepareAttachment(new File([bytes(200)], 'statement.pdf', { type: 'application/pdf' }), convert, 100);
    expect(result).toEqual({ problem: 'size' });
    expect(convert).not.toHaveBeenCalled();
  });

  it('refuses empty and unsupported files', async () => {
    const convert = vi.fn();
    expect(await prepareAttachment(new File([], 'photo.jpg', { type: 'image/jpeg' }), convert, 100)).toEqual({ problem: 'format' });
    expect(await prepareAttachment(new File([bytes(5)], 'notes.txt', { type: 'text/plain' }), convert, 100)).toEqual({ problem: 'format' });
    expect(convert).not.toHaveBeenCalled();
  });

  it('treats a converter error like a browser that cannot read the photo', async () => {
    const heic = new File([bytes(50)], 'IMG_0001.heic', { type: 'image/heic' });
    expect(await prepareAttachment(heic, vi.fn().mockRejectedValue(new Error('decode')), 100)).toEqual({ problem: 'heic' });
  });
});

describe('isHeic', () => {
  it('matches iPhone original-format photos only', () => {
    expect(isHeic({ name: 'IMG_0001.HEIC', type: '' })).toBe(true);
    expect(isHeic({ name: 'photo', type: 'image/heif' })).toBe(true);
    expect(isHeic({ name: 'photo.jpg', type: 'image/jpeg' })).toBe(false);
  });
});
