import type { Unit } from './types';

export function encodeQrContent(unit: Pick<Unit, 'itemId' | '_id'>): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://qrcodeborrowdiwa.web.app';
  return `${origin}/#/items/${encodeURIComponent(unit.itemId)}?unit=${encodeURIComponent(unit._id)}`;
}

export function decodeQrContent(
  raw: string,
): { itemId: string; unitId: string; serial: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const hashIndex = trimmed.indexOf('#/items/');
  if (hashIndex !== -1) {
    const fragment = trimmed.slice(hashIndex + '#/items/'.length);
    const [rawItemId, queryString = ''] = fragment.split('?');
    try {
      const itemId = decodeURIComponent(rawItemId || '');
      const unitId = new URLSearchParams(queryString).get('unit') || '';
      if (itemId && unitId) {
        return { itemId, unitId, serial: '' };
      }
    } catch {
      return null;
    }
  }
  const parts = trimmed.split('::');
  if (parts.length < 3) return null;
  const [itemId, unitId, ...serialParts] = parts;
  if (!itemId || !unitId) return null;
  return { itemId, unitId, serial: serialParts.join('::') };
}
