import { rtdb, ref, get, update } from './firebase-config.js';
import { accountSettings, accountSettingsUpdates, validateAccountSettings } from './account-settings-model.mjs';
import { syncLeaderboard } from './leaderboard-data.js';

export function setupAccountSettings(user, onSaved = () => {}) {
  const button = document.getElementById('settings-btn');
  const name = document.getElementById('user-name');
  const accountStatus = document.createElement('span');
  accountStatus.className = 'account-status';
  accountStatus.setAttribute('role', 'status');
  button.parentElement.after(accountStatus);
  const dialog = document.createElement('dialog');
  dialog.className = 'settings-dialog';
  dialog.setAttribute('aria-labelledby', 'settings-title');
  dialog.innerHTML = `
    <h2 id="settings-title">帳戶設定</h2>
    <form id="settings-form">
      <label>使用者名稱<input name="username" type="text" maxlength="80" required></label>
      <label>年級<select name="grade">
        <option value="">未設定</option>
        <option>S1</option><option>S2</option><option>S3</option><option>S4</option><option>S5</option><option>S6</option>
      </select></label>
      <label>班別<select name="classLetter">
        <option value="">未設定</option>
        <option>A</option><option>B</option><option>C</option><option>D</option><option>E</option>
      </select></label>
      <label>班號<input name="classNumber" type="number" min="1" max="40" step="1"></label>
      <label class="settings-checkbox"><input name="showOnLeaderboard" type="checkbox"> 在排行榜顯示我的成績</label>
      <p class="settings-hint">排行榜會顯示使用者名稱、年級、班別及成績；班號不會公開。</p>
      <p id="settings-status" role="status" aria-live="polite"></p>
      <div class="actions">
        <button class="btn" type="submit">儲存</button>
        <button class="btn ghost" type="button" id="settings-cancel">取消</button>
      </div>
    </form>`;
  document.body.appendChild(dialog);
  const form = dialog.querySelector('form');
  const status = dialog.querySelector('#settings-status');
  const save = form.querySelector('[type="submit"]');
  const cancel = dialog.querySelector('#settings-cancel');
  const profileRef = ref(rtdb, `profiles/${user.uid}`);
  const load = async () => accountSettings((await get(profileRef)).val(), user);

  load().then(settings => { name.textContent = settings.username; }).catch(error => {
    console.error('Failed to load account settings', error);
    accountStatus.textContent = '無法載入帳戶設定。';
  });
  button.hidden = false;
  button.addEventListener('click', async () => {
    status.textContent = '載入設定中…';
    save.disabled = true;
    dialog.showModal();
    try {
      const settings = await load();
      accountStatus.textContent = '';
      form.elements.username.value = settings.username;
      form.elements.grade.value = settings.grade;
      form.elements.classLetter.value = settings.classLetter;
      form.elements.classNumber.value = settings.classNumber ?? '';
      form.elements.showOnLeaderboard.checked = settings.showOnLeaderboard;
      status.textContent = '';
      save.disabled = false;
    } catch (error) {
      console.error('Failed to load account settings', error);
      status.textContent = '無法載入設定，請關閉後重試。';
    }
  });
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (save.disabled) event.preventDefault(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    let settings;
    try {
      settings = validateAccountSettings({
        username: form.elements.username.value,
        grade: form.elements.grade.value,
        classLetter: form.elements.classLetter.value,
        classNumber: form.elements.classNumber.value,
        showOnLeaderboard: form.elements.showOnLeaderboard.checked
      });
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    save.disabled = true;
    cancel.disabled = true;
    status.textContent = '儲存中…';
    let profileSaved = false;
    try {
      await update(ref(rtdb), accountSettingsUpdates(user.uid, settings));
      profileSaved = true;
      name.textContent = settings.username;
      if (settings.showOnLeaderboard) await syncLeaderboard(user);
      await onSaved();
      dialog.close();
    } catch (error) {
      console.error('Failed to save account settings', error);
      status.textContent = profileSaved
        ? '設定已儲存，但排行榜未能更新；請檢查網絡並重新儲存。'
        : '無法儲存設定，請檢查網絡後重試。';
    } finally {
      save.disabled = false;
      cancel.disabled = false;
    }
  });
}
