import { describe, expect, it } from 'vitest';
import type { Item } from '../lib/types';
import {
  addItemToCart,
  getCartTotalUnits,
  getItemReservedInCart,
  removeCartEntry,
  syncCartWithItems,
  updateCartQuantity,
} from './cart';

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    _id: 'item-1',
    name: 'ไขควง Precision',
    category: 'tool',
    totalQuantity: 3,
    availableQuantity: 3,
    unit: 'ชุด',
    location: 'ตึก6 - ห้องซ่อม IT',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('cart helpers', () => {
  it('adds and increments non-unit items up to available stock', () => {
    const item = makeItem({ availableQuantity: 2 });
    const r1 = addItemToCart([], { item });
    expect(r1.status).toBe('added');
    expect(r1.cart).toHaveLength(1);
    expect(r1.cart[0].quantity).toBe(1);

    const r2 = addItemToCart(r1.cart, { item });
    expect(r2.status).toBe('incremented');
    expect(r2.cart[0].quantity).toBe(2);

    const r3 = addItemToCart(r2.cart, { item });
    expect(r3.status).toBe('max-reached');
    expect(getCartTotalUnits(r3.cart)).toBe(2);
  });

  it('prevents duplicating the same scanned QR unit and respects shared item stock', () => {
    const item = makeItem({ availableQuantity: 2 });
    const r1 = addItemToCart([], { item, unitId: 'u1', serial: 'SN-001' });
    expect(r1.status).toBe('added');
    expect(r1.cart[0].key).toBe('unit:u1');

    const dup = addItemToCart(r1.cart, { item, unitId: 'u1', serial: 'SN-001' });
    expect(dup.status).toBe('duplicate-unit');
    expect(dup.cart).toHaveLength(1);

    const r2 = addItemToCart(r1.cart, { item, unitId: 'u2', serial: 'SN-002' });
    expect(r2.status).toBe('added');
    expect(getItemReservedInCart(r2.cart, 'item-1')).toBe(2);

    const over = addItemToCart(r2.cart, { item, unitId: 'u3', serial: 'SN-003' });
    expect(over.status).toBe('max-reached');
  });

  it('clamps quantity updates and removes entries at zero', () => {
    const item = makeItem({ availableQuantity: 3 });
    const { cart } = addItemToCart([], { item, quantity: 2 });
    const clamped = updateCartQuantity(cart, 'item:item-1', 10);
    expect(clamped[0].quantity).toBe(3);

    const removed = updateCartQuantity(clamped, 'item:item-1', 0);
    expect(removed).toHaveLength(0);

    expect(removeCartEntry(clamped, 'item:item-1')).toHaveLength(0);
  });

  it('syncs cart entries with updated items and drops unavailable items', () => {
    const item1 = makeItem({ _id: 'i1', name: 'A', availableQuantity: 3 });
    const item2 = makeItem({ _id: 'i2', name: 'B', availableQuantity: 2 });
    let cart = addItemToCart([], { item: item1, quantity: 3 }).cart;
    cart = addItemToCart(cart, { item: item2, quantity: 1 }).cart;

    const synced = syncCartWithItems(cart, [
      makeItem({ _id: 'i1', name: 'A ใหม่', availableQuantity: 1 }),
      makeItem({ _id: 'i2', name: 'B', availableQuantity: 0, status: 'maintenance' }),
    ]);

    expect(synced).toHaveLength(1);
    expect(synced[0].itemName).toBe('A ใหม่');
    expect(synced[0].quantity).toBe(1);
    expect(synced[0].maxAvailable).toBe(1);
  });
});
