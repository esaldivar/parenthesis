import { attachmentType, withAttachmentType } from './attachment';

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
