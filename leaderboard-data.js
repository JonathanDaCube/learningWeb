import { rtdb, ref, get, set } from './firebase-config.js';
import { publishLeaderboard } from './account-settings-model.mjs';

export async function syncLeaderboard(user) {
  await publishLeaderboard(user, {
    readProfile: async () => (await get(ref(rtdb, `profiles/${user.uid}`))).val(),
    readScores: async () => (await get(ref(rtdb, `users/${user.uid}/scores`))).val(),
    writeEntry: entry => set(ref(rtdb, `leaderboard/${user.uid}`), entry)
  });
}
