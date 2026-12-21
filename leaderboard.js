import { auth, onAuthStateChanged, signOut as firebaseSignOut, rtdb, ref, get } from './firebase-config.js';
import { syncLeaderboard } from './leaderboard-data.js';
import { filterLeaderboard, rankLeaderboard } from './leaderboard-math.mjs';
import { setupAccountSettings } from './account-settings.js';

const period = document.getElementById('leaderboard-period');
const group = document.getElementById('leaderboard-group');
const status = document.getElementById('leaderboard-status');
const table = document.getElementById('leaderboard-table');
const body = table.querySelector('tbody');
const userName = document.getElementById('user-name');
const signoutBtn = document.getElementById('signout-btn');
const langSelect = document.getElementById('lang-select');
const LANG_KEY = 'chinese-quiz-lang';
let users = {};
let syncFailed = false;

langSelect.value = localStorage.getItem(LANG_KEY) || 'traditional';
langSelect.addEventListener('change', () => {
  localStorage.setItem(LANG_KEY, langSelect.value);
});

function render() {
  const rows = rankLeaderboard(filterLeaderboard(users, group.value), period.value);
  body.replaceChildren();
  rows.forEach((row, index) => {
    const tr = document.createElement('tr');
    [index + 1, row.name, row.className, row.total, `${row.average.toFixed(1)}%`, row.dailyStreak, row.weeklyStreak].forEach(value => {
      const td = document.createElement('td');
      td.textContent = value;
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  table.hidden = rows.length === 0;
  status.textContent = (rows.length ? '' : '此時段尚無成績。') +
    (syncFailed ? ' 無法更新你的排行榜成績，請稍後重試。' : '');
}

period.addEventListener('change', render);
group.addEventListener('change', render);

async function loadLeaderboard() {
  const snapshot = await get(ref(rtdb, 'leaderboard'));
  users = snapshot.val() || {};
  period.disabled = false;
  render();
}

onAuthStateChanged(auth, async user => {
  if (!user) {
    window.location.href = 'signin/index.html';
    return;
  }
  userName.textContent = user.displayName || user.email || '';
  signoutBtn.style.display = 'inline-block';
  setupAccountSettings(user, async () => {
    syncFailed = false;
    await loadLeaderboard();
  });
  signoutBtn.addEventListener('click', async () => {
    try {
      await firebaseSignOut(auth);
      window.location.href = 'signin/index.html';
    } catch (err) {
      console.error('Sign out failed', err);
    }
  });
  try {
    await syncLeaderboard(user);
  } catch (err) {
    console.error('Failed to sync leaderboard', err);
    syncFailed = true;
  }
  try {
    await loadLeaderboard();
  } catch (err) {
    console.error('Failed to load leaderboard', err);
    status.textContent = '無法載入排行榜，請稍後再試。';
  }
});
