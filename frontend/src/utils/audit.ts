import type { Unit } from '../lib/types';

export interface AuditUnitRow {
  itemId: string;
  itemName: string;
  location: string;
  unitId: string;
  serial: string;
  expectedStatus: Unit['status'];
}

export interface UnexpectedAuditScan {
  itemId: string;
  unitId: string;
  serial: string;
}

export interface AuditSummary {
  total: number;
  found: AuditUnitRow[];
  borrowed: AuditUnitRow[];
  maintenance: AuditUnitRow[];
  missing: AuditUnitRow[];
  unexpected: UnexpectedAuditScan[];
}

export function computeAuditSummary(
  units: AuditUnitRow[],
  scannedUnitIds: Set<string>,
  unexpectedScans: UnexpectedAuditScan[] = [],
): AuditSummary {
  const found: AuditUnitRow[] = [];
  const borrowed: AuditUnitRow[] = [];
  const maintenance: AuditUnitRow[] = [];
  const missing: AuditUnitRow[] = [];

  for (const unit of units) {
    if (scannedUnitIds.has(unit.unitId)) {
      found.push(unit);
    } else if (unit.expectedStatus === 'borrowed') {
      borrowed.push(unit);
    } else if (unit.expectedStatus === 'maintenance') {
      maintenance.push(unit);
    } else {
      missing.push(unit);
    }
  }

  return {
    total: units.length,
    found,
    borrowed,
    maintenance,
    missing,
    unexpected: unexpectedScans,
  };
}
