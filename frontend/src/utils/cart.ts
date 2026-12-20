import type { Item } from '../lib/types';

export interface CartEntry {
  key: string;
  itemId: string;
  itemName: string;
  unitLabel: string;
  location?: string;
  imageUrl?: string;
  quantity: number;
  maxAvailable: number;
  unitId?: string;
  serial?: string;
}

export const CART_STORAGE_KEY = 'qrdiwa_borrow_cart_v1';

export function loadCart(): CartEntry[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is CartEntry =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as CartEntry).key === 'string' &&
        typeof (entry as CartEntry).itemId === 'string' &&
        typeof (entry as CartEntry).itemName === 'string' &&
        typeof (entry as CartEntry).unitLabel === 'string' &&
        typeof (entry as CartEntry).quantity === 'number' &&
        (entry as CartEntry).quantity > 0 &&
        typeof (entry as CartEntry).maxAvailable === 'number',
    );
  } catch {
    return [];
  }
}

export function saveCart(entries: CartEntry[]): void {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function getItemReservedInCart(cart: CartEntry[], itemId: string): number {
  return cart
    .filter((entry) => entry.itemId === itemId)
    .reduce((sum, entry) => sum + entry.quantity, 0);
}

export function getCartTotalUnits(cart: CartEntry[]): number {
  return cart.reduce((sum, entry) => sum + entry.quantity, 0);
}

export function addItemToCart(
  cart: CartEntry[],
  input: { item: Item; quantity?: number; unitId?: string; serial?: string },
): {
  cart: CartEntry[];
  status: 'added' | 'incremented' | 'duplicate-unit' | 'max-reached';
} {
  const { item, unitId, serial } = input;
  const maxAvailable = Math.max(0, Math.floor(item.availableQuantity));
  if (item.status !== 'active' || maxAvailable <= 0) {
    return { cart, status: 'max-reached' };
  }

  const key = unitId ? `unit:${unitId}` : `item:${item._id}`;
  const addQty = unitId ? 1 : Math.max(1, Math.floor(input.quantity ?? 1));

  if (unitId && cart.some((entry) => entry.key === key)) {
    return { cart, status: 'duplicate-unit' };
  }

  const reserved = getItemReservedInCart(cart, item._id);
  const remaining = maxAvailable - reserved;
  if (remaining <= 0) {
    return { cart, status: 'max-reached' };
  }

  const actualAdd = Math.min(addQty, remaining);
  const existingIndex = cart.findIndex((entry) => entry.key === key);

  if (existingIndex >= 0) {
    const next = cart.map((entry, idx) =>
      idx === existingIndex
        ? {
            ...entry,
            itemName: item.name,
            unitLabel: item.unit,
            location: item.location,
            imageUrl: item.imageUrl,
            maxAvailable,
            quantity: entry.quantity + actualAdd,
          }
        : entry,
    );
    return { cart: next, status: 'incremented' };
  }

  const newEntry: CartEntry = {
    key,
    itemId: item._id,
    itemName: item.name,
    unitLabel: item.unit,
    location: item.location,
    imageUrl: item.imageUrl,
    quantity: actualAdd,
    maxAvailable,
    ...(unitId ? { unitId } : {}),
    ...(serial ? { serial } : {}),
  };

  return { cart: [...cart, newEntry], status: 'added' };
}

export function updateCartQuantity(cart: CartEntry[], key: string, nextQty: number): CartEntry[] {
  const target = cart.find((entry) => entry.key === key);
  if (!target) return cart;

  if (nextQty <= 0) {
    return cart.filter((entry) => entry.key !== key);
  }

  if (target.unitId) {
    return cart.map((entry) => (entry.key === key ? { ...entry, quantity: 1 } : entry));
  }

  const reservedByOthers = cart
    .filter((entry) => entry.itemId === target.itemId && entry.key !== key)
    .reduce((sum, entry) => sum + entry.quantity, 0);
  const maxForEntry = Math.max(0, target.maxAvailable - reservedByOthers);
  if (maxForEntry <= 0) {
    return cart.filter((entry) => entry.key !== key);
  }

  const clamped = Math.min(Math.floor(nextQty), maxForEntry);
  return cart.map((entry) => (entry.key === key ? { ...entry, quantity: clamped } : entry));
}

export function removeCartEntry(cart: CartEntry[], key: string): CartEntry[] {
  return cart.filter((entry) => entry.key !== key);
}

export function syncCartWithItems(cart: CartEntry[], items: Item[]): CartEntry[] {
  if (cart.length === 0 || items.length === 0) return cart;
  const byId = new Map(items.map((item) => [item._id, item]));
  const remainingByItem = new Map<string, number>();
  const next: CartEntry[] = [];

  for (const entry of cart) {
    const item = byId.get(entry.itemId);
    if (!item || item.status !== 'active' || item.availableQuantity <= 0) continue;

    const currentRemaining = remainingByItem.get(item._id) ?? Math.floor(item.availableQuantity);
    if (currentRemaining <= 0) continue;

    const qty = entry.unitId ? 1 : Math.min(entry.quantity, currentRemaining);
    if (qty > currentRemaining) continue;

    remainingByItem.set(item._id, currentRemaining - qty);
    next.push({
      ...entry,
      itemName: item.name,
      unitLabel: item.unit,
      location: item.location,
      imageUrl: item.imageUrl,
      maxAvailable: Math.floor(item.availableQuantity),
      quantity: qty,
    });
  }

  return next;
}
