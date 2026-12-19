import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rulesPath = path.resolve(__dirname, '../firestore.rules');
const rules = fs.readFileSync(rulesPath, 'utf8');

describe('firestore.rules security invariants', () => {
  it('enforces email_verified and admin custom claims', () => {
    assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
    assert.match(rules, /request\.auth\.token\.admin\s*==\s*true/);
  });

  it('restricts borrowing creation to single validated line item', () => {
    assert.match(rules, /request\.resource\.data\.items\.size\(\)\s*==\s*1/);
  });

  it('enforces strict borrower ownership lock without legacy empty-uid bypass', () => {
    assert.match(
      rules,
      /'borrowedByUid'\s+in\s+resource\.data\s*&&\s*resource\.data\.borrowedByUid\s*==\s*request\.auth\.uid/,
    );
    assert.doesNotMatch(
      rules,
      /!\('borrowedByUid'\s+in\s+resource\.data\)\s*\|\|\s*resource\.data\.borrowedByUid\s*==\s*''/,
    );
  });

  it('keeps default-deny catch-all rule', () => {
    assert.match(rules, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;/);
  });

  it('extracts and verifies isValidIsoDate regex against valid and malicious values', () => {
    const match = rules.match(/function isValidIsoDate[\s\S]*?\.matches\('([^']+)'\)/);
    assert.ok(match, 'isValidIsoDate regex must exist in firestore.rules');
    const re = new RegExp(match[1].replace(/\\\\/g, '\\'));

    const valid = [
      '2026-12-19',
      '2026-12-19T12:00:00Z',
      '2026-12-19T12:00:00.123Z',
      '2026-12-19T19:00:00+07:00',
      '2026-12-19T07:00:00.999999-05:00',
    ];
    for (const sample of valid) {
      assert.equal(re.test(sample), true, `Expected valid ISO date: ${sample}`);
    }

    const invalid = [
      '',
      '2026-12',
      '19/12/2026',
      '2026-12-19T12:00:00',
      '2026-12-19T12:00:00Z<script>',
      'not-a-date',
    ];
    for (const sample of invalid) {
      assert.equal(re.test(sample), false, `Expected invalid ISO date: ${sample}`);
    }
  });
});
