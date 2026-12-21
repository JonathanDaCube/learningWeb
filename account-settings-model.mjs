export function accountSettings(profile, user) {
  const grade = /^S[1-6]$/.test(profile?.grade) ? profile.grade : '';
  const classLetter = grade && /^[A-E]$/.test(profile?.classLetter) ? profile.classLetter : '';
  const number = Number(profile?.classNumber);
  return {
    username: typeof profile?.username === 'string' && profile.username.trim()
      ? profile.username.trim() : user.displayName || '學習者',
    grade,
    classLetter,
    classNumber: Number.isInteger(number) && number >= 1 && number <= 40 ? number : null,
    showOnLeaderboard: profile?.showOnLeaderboard !== false
  };
}

export function validateAccountSettings(settings) {
  const username = typeof settings.username === 'string' ? settings.username.trim() : '';
  if (!username || username.length > 80) throw new Error('請輸入不超過 80 個字的使用者名稱。');
  if (settings.grade && !/^S[1-6]$/.test(settings.grade)) throw new Error('請選擇有效的年級。');
  if (settings.classLetter && (!settings.grade || !/^[A-E]$/.test(settings.classLetter))) {
    throw new Error('請先選擇年級和有效的班別。');
  }
  const classNumber = settings.classNumber === '' || settings.classNumber == null ? null : Number(settings.classNumber);
  if (classNumber !== null && (!Number.isInteger(classNumber) || classNumber < 1 || classNumber > 40)) {
    throw new Error('班號必須是 1 至 40 的整數。');
  }
  if (typeof settings.showOnLeaderboard !== 'boolean') throw new Error('請選擇排行榜顯示設定。');
  return { username, grade: settings.grade || null, classLetter: settings.classLetter || null, classNumber, showOnLeaderboard: settings.showOnLeaderboard };
}

export function accountSettingsUpdates(uid, settings) {
  const changes = Object.fromEntries(Object.entries(settings).map(([key, value]) =>
    [`profiles/${uid}/${key}`, value]));
  if (!settings.showOnLeaderboard) changes[`leaderboard/${uid}`] = null;
  return changes;
}

export async function publishLeaderboard(user, { readProfile, readScores, writeEntry }) {
  const profile = await readProfile();
  const settings = accountSettings(profile, user);
  if (!settings.showOnLeaderboard) {
    await writeEntry(null);
    return;
  }
  const scores = Object.fromEntries(validScores(await readScores()).map(([date, score]) =>
    [date, { correct: score.correct, total: score.total }]));
  const entry = { displayName: settings.username, scores };
  if (settings.grade) entry.grade = settings.grade;
  if (settings.classLetter) entry.classLetter = settings.classLetter;
  await writeEntry(entry);
}
import { validScores } from './leaderboard-math.mjs';

