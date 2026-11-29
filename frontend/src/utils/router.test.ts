import { describe, expect, it } from 'vitest';
import { parseHashRoute, routeToHash } from './router';

describe('hash router & QR deep-links', () => {
  it('parses item detail route with unit query param from QR URL', () => {
    expect(parseHashRoute('#/items/item-123?unit=unit-456')).toEqual({
      page: 'item-detail',
      itemId: 'item-123',
      unitId: 'unit-456',
    });
  });

  it('round-trips encoded item and unit IDs safely', () => {
    const hash = routeToHash({ page: 'item-detail', itemId: 'a/b', unitId: 'u 1' });
    expect(parseHashRoute(hash)).toEqual({
      page: 'item-detail',
      itemId: 'a/b',
      unitId: 'u 1',
    });
  });

  it('falls back to inventory for unknown routes', () => {
    expect(parseHashRoute('#/unknown')).toEqual({ page: 'inventory' });
  });
});
