import { describe, expect, it } from 'vitest';
import { decodeQrContent, encodeQrContent } from './qr';

describe('QR content encode/decode', () => {
  it('encodes unit into deep-link hash URL and round-trips safely', () => {
    const encoded = encodeQrContent({ itemId: 'item/1', _id: 'unit 2' });
    expect(encoded).toContain('#/items/item%2F1?unit=unit%202');
    expect(decodeQrContent(encoded)).toEqual({
      itemId: 'item/1',
      unitId: 'unit 2',
      serial: '',
    });
  });

  it('decodes legacy itemId::unitId::serial format preserving :: in serial', () => {
    expect(decodeQrContent('item-1::unit-2::LAB::001')).toEqual({
      itemId: 'item-1',
      unitId: 'unit-2',
      serial: 'LAB::001',
    });
  });

  it('returns null for empty, malformed, or incomplete payloads', () => {
    expect(decodeQrContent('')).toBeNull();
    expect(decodeQrContent('   ')).toBeNull();
    expect(decodeQrContent('just-text')).toBeNull();
    expect(decodeQrContent('::unit::serial')).toBeNull();
    expect(decodeQrContent('https://qrcodeborrowdiwa.web.app/#/items/%E0%A4%A?unit=u1')).toBeNull();
  });
});
