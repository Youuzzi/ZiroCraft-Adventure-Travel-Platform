import assert from 'node:assert/strict';
import test from 'node:test';
import { getDashboardSummaryCopy } from '../../../../src/modules/dashboard/dashboard-summary.ts';

test('API dashboard identifies counts as published public content', () => {
  const copy = getDashboardSummaryCopy(true);

  assert.equal(copy.packageLabel, 'Trip terbit');
  assert.equal(copy.packageDetail, 'Trip yang tampil pada katalog publik');
  assert.equal(copy.destinationLabel, 'Destinasi terbit');
  assert.equal(copy.destinationDetail, 'Destinasi yang tampil di website publik');
  assert.equal(copy.teamDetail, 'Profil aktif yang sudah dipublikasikan');
  assert.ok(!Object.values(copy).some((value) => value.includes('API katalog belum tersedia')));
});

test('preview dashboard continues to label fixture counts as sample data', () => {
  const copy = getDashboardSummaryCopy(false);

  assert.equal(copy.packageLabel, 'Paket perjalanan');
  assert.equal(copy.packageDetail, 'Semua data berlabel SAMPLE');
  assert.equal(copy.destinationDetail, 'Fixture katalog publik');
  assert.equal(copy.teamDetail, 'Anggota fiktif · DEMO');
});
