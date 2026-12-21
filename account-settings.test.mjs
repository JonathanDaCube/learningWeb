import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { accountSettings, accountSettingsUpdates, publishLeaderboard, validateAccountSettings } from './account-settings-model.mjs';
import { filterLeaderboard, rankLeaderboard } from './leaderboard-math.mjs';

const user = { uid: 'user1', displayName: 'Google Name' };

test('settings preserve existing signup fields and default to Google name and visible', () => {
  assert.deepEqual(accountSettings(null, user), {
    username: 'Google Name', grade: '', classLetter: '', classNumber: null, showOnLeaderboard: true
  });
  assert.deepEqual(accountSettings({ username: 'Student', grade: 'S2', classLetter: 'B', classNumber: 23, showOnLeaderboard: false }, user), {
    username: 'Student', grade: 'S2', classLetter: 'B', classNumber: 23, showOnLeaderboard: false
  });
});

test('validates account settings and bounds', () => {
  const settings = { username: ' Student ', grade: 'S1', classLetter: 'A', classNumber: '40', showOnLeaderboard: false };
  assert.deepEqual(validateAccountSettings(settings), {
    username: 'Student', grade: 'S1', classLetter: 'A', classNumber: 40, showOnLeaderboard: false
  });
  for (const change of [
    { username: ' ' }, { username: 'x'.repeat(81) }, { grade: 'S7' },
    { classLetter: 'F' }, { grade: '', classLetter: 'A' },
    { classNumber: '0' }, { classNumber: '41' }, { classNumber: '1.5' }
  ]) assert.throws(() => validateAccountSettings({ ...settings, ...change }));
  assert.equal(validateAccountSettings({ ...settings, grade: '', classLetter: '', classNumber: '' }).classNumber, null);
});

test('opting out atomically updates the profile and removes the public entry', () => {
  const changes = accountSettingsUpdates('user1', {
    username: 'Student', grade: 'S1', classLetter: 'A', classNumber: 5, showOnLeaderboard: false
  });
  assert.equal(changes['profiles/user1/showOnLeaderboard'], false);
  assert.equal(changes['profiles/user1/classNumber'], 5);
  assert.equal(changes['leaderboard/user1'], null);
});

test('leaderboard sync publishes only permitted data and removes opted-out users', async () => {
  const writes = [];
  let profile = { username: 'Student', grade: 'S1', classLetter: 'A', classNumber: 7, showOnLeaderboard: true };
  const storage = {
    readProfile: async () => profile,
    readScores: async () => ({ '2026-12-21': { correct: 4, total: 5, answers: [1] } }),
    writeEntry: async entry => { writes.push(entry); }
  };
  await publishLeaderboard(user, storage);
  assert.deepEqual(writes[0], {
    displayName: 'Student', grade: 'S1', classLetter: 'A', scores: { '2026-12-21': { correct: 4, total: 5 } }
  });
  profile = { ...profile, showOnLeaderboard: false };
  storage.readScores = async () => { throw new Error('should not read scores'); };
  await publishLeaderboard(user, storage);
  assert.equal(writes[1], null);
  storage.readProfile = async () => { throw new Error('unavailable'); };
  await assert.rejects(publishLeaderboard(user, storage), /unavailable/);
  assert.equal(writes.length, 2);
});

test('leaderboard group filters include only matching form and class', () => {
  const entries = {
    a: { grade: 'S1', classLetter: 'A', scores: { '2026-12-21': { correct: 3, total: 5 } } },
    b: { grade: 'S1', classLetter: 'B', scores: { '2026-12-21': { correct: 4, total: 5 } } },
    c: { grade: 'S2', classLetter: 'A', scores: { '2026-12-21': { correct: 5, total: 5 } } },
    d: { scores: { '2026-12-21': { correct: 2, total: 5 } } }
  };
  const ids = group => rankLeaderboard(filterLeaderboard(entries, group), 'daily', '2026-12-21').map(row => row.uid);
  assert.deepEqual(ids(''), ['c', 'b', 'a', 'd']);
  assert.deepEqual(ids('S1'), ['b', 'a']);
  assert.deepEqual(ids('1A'), ['a']);
  const rows = rankLeaderboard(entries, 'daily', '2026-12-21');
  assert.deepEqual(rows.map(row => row.className), ['2A', '1B', '1A', '—']);
  entries.d.grade = 'S3';
  assert.equal(rankLeaderboard(entries, 'daily', '2026-12-21').find(row => row.uid === 'd').className, 'S3');
  assert.throws(() => filterLeaderboard(entries, '7Z'));
});
