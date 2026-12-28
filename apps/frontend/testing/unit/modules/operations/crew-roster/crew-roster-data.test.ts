import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fetchAllActiveCrewProfiles,
  type CrewProfileOption,
} from '../../../../../src/modules/operations/crew-roster/crew-roster-data.ts';

function profile(id: number): CrewProfileOption {
  return {
    id: String(id),
    fullName: `Crew ${id}`,
    publicBio: null,
    status: 'ACTIVE',
    version: 1,
    createdAt: '2026-12-26T00:00:00.000Z',
    updatedAt: '2026-12-26T00:00:00.000Z',
  };
}

test('loads every active CrewProfile page without exposing or requiring private contact fields', async () => {
  const offsets: number[] = [];
  const profiles = await fetchAllActiveCrewProfiles(async (offset, limit) => {
    offsets.push(offset);
    assert.equal(limit, 100);
    if (offset === 0) return Array.from({ length: 100 }, (_, index) => profile(index + 1));
    if (offset === 100) return [profile(101)];
    return [];
  });

  assert.deepEqual(offsets, [0, 100]);
  assert.equal(profiles.length, 101);
  assert.equal(profiles[100]?.fullName, 'Crew 101');
  assert.ok(!Object.hasOwn(profiles[0] ?? {}, 'phonePrivate'));
});

test('stops after the final partial CrewProfile page', async () => {
  const offsets: number[] = [];
  const profiles = await fetchAllActiveCrewProfiles(async (offset) => {
    offsets.push(offset);
    return offset === 0 ? [profile(1)] : [];
  });

  assert.deepEqual(offsets, [0]);
  assert.equal(profiles.length, 1);
});
