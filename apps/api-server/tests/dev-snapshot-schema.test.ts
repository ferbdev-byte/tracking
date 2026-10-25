import fs from 'fs';
import path from 'path';

test('snapshot migration is additive and does not change User or GPS tables', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../prisma/migrations/20261025120000_add_dev_diagnostic_snapshot/migration.sql'), 'utf8');
  expect(sql).toContain('"payload" JSONB NOT NULL');
  expect(sql).toContain('"receivedAt" TIMESTAMP');
  expect(sql).not.toMatch(/ALTER TABLE|DROP TABLE|isDeveloper/);
});
