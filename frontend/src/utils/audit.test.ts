import { describe, expect, it } from 'vitest';
import { computeAuditSummary, type AuditUnitRow } from './audit';

const SAMPLE_UNITS: AuditUnitRow[] = [
  {
    itemId: 'i1',
    itemName: 'ไม้กวาด',
    location: 'ตึก6',
    unitId: 'u1',
    serial: 'BRM-001',
    expectedStatus: 'available',
  },
  {
    itemId: 'i1',
    itemName: 'ไม้กวาด',
    location: 'ตึก6',
    unitId: 'u2',
    serial: 'BRM-002',
    expectedStatus: 'available',
  },
  {
    itemId: 'i2',
    itemName: 'คีมย้ำสาย LAN',
    location: 'ตึก6',
    unitId: 'u3',
    serial: 'LAN-001',
    expectedStatus: 'borrowed',
  },
  {
    itemId: 'i3',
    itemName: 'ไขควง',
    location: 'ตึก6',
    unitId: 'u4',
    serial: 'SCR-001',
    expectedStatus: 'maintenance',
  },
  {
    itemId: 'i4',
    itemName: 'หัวแปลง',
    location: 'ตึก6',
    unitId: 'u5',
    serial: 'ADP-001',
    expectedStatus: 'lost',
  },
];

describe('computeAuditSummary', () => {
  it('categorizes units into found, borrowed, maintenance, and missing buckets', () => {
    const scanned = new Set(['u1']);
    const unexpected = [{ itemId: 'other', unitId: 'ux', serial: 'EXT-009' }];
    const summary = computeAuditSummary(SAMPLE_UNITS, scanned, unexpected);

    expect(summary.total).toBe(5);
    expect(summary.found.map((u) => u.unitId)).toEqual(['u1']);
    expect(summary.borrowed.map((u) => u.unitId)).toEqual(['u3']);
    expect(summary.maintenance.map((u) => u.unitId)).toEqual(['u4']);
    expect(summary.missing.map((u) => u.unitId)).toEqual(['u2', 'u5']);
    expect(summary.unexpected).toEqual(unexpected);
  });

  it('marks even borrowed/maintenance units as found when physically scanned', () => {
    const summary = computeAuditSummary(SAMPLE_UNITS, new Set(['u3', 'u4']));
    expect(summary.found.map((u) => u.unitId)).toEqual(['u3', 'u4']);
    expect(summary.borrowed).toEqual([]);
    expect(summary.maintenance).toEqual([]);
    expect(summary.missing.map((u) => u.unitId)).toEqual(['u1', 'u2', 'u5']);
  });
});
