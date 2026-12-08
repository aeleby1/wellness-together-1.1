const recordLists = ['foods','saved','checks','steps','challenges','journal','plans','reviews','groceries','supplements','workouts'];
let savedRows = new Map();
let ready = false, pending = false, syncError = '', busy = false;
const clearAccount = () => {
  workoutDraft = undefined;
  document.getElementById('avatar-picker')?.close();
  session = null;
  ready = false;
  pending = false;
  syncError = '';
  savedRows.clear();
  s = structuredClone(defaults);
  tab = 'Today';
  day = localDay();
};

function validatePassword(password, email) {
  const lower = password.toLowerCase();
  const name = email.split('@')[0].toLowerCase();
  if (password.length < 8 || new Set(lower).size < 5 ||
      !/[a-z]/i.test(password) || !/[^a-z]/i.test(password) ||
      /password|qwerty|letmein|12345|welcome|abc123|iloveyou/.test(lower) ||
      (name.length >= 4 && lower.includes(name))) {
    throw Error('Use at least 8 characters, including letters and a number, space, or symbol. Avoid common passwords and your email name.');
  }
}

function loginView() {
  $('brand').textContent = 'Wellness Together';
  $('nav').replaceChildren();
  $('profile-link').hidden = true;
  $('main').innerHTML = `<section class="login-card"><div class="login-heading"><span class="section-tag">Wellness Together</span><h2>Better together.</h2><p>Your health. Your journey.</p></div><h3>Sign in</h3>
    <form id="gate">
      <label>Email<input name="email" type="email" autocomplete="email" required></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
      <div class="grid"><button value="login">Sign in</button>
      <button value="signup" class="secondary">Create account</button></div>
    </form><button id="passkey-sign-in" class="secondary" type="button" hidden>Sign in with a passkey</button> <button id="cancel-passkey" type="button" class="secondary" hidden>Cancel passkey</button><p id="passkey-help" hidden>First time using a passkey? Sign in with your password, then add one under Me → Passkeys.</p><p id="gate-status" role="status"></p></section>`;
  bindPasskeySignIn();
  $('gate').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const status = $('gate-status');
    const {email,password} = Object.fromEntries(new FormData(form));
    const signup = event.submitter.value === 'signup';
    const controls = [...form.querySelectorAll('button'),$('passkey-sign-in')];
    for (const button of controls) button.disabled = true;
    try {
      if (signup) validatePassword(password,email);
      status.textContent = signup ? 'Creating account…' : 'Signing in…';
      const result = await request('/auth/v1/' + (signup ? 'signup' : 'token?grant_type=password'),
        'POST',{email,password},false);
      form.elements.password.value = '';
      if (!result.access_token) {
        status.textContent = 'Check your email for a confirmation link, then return here to sign in.';
        return;
      }
      if (!result.user?.id) throw Error('Supabase did not return an account.');
      session = result;
      await loadAccount();
    } catch (error) {
      if (session) clearAccount();
      status.textContent = error.message;
    } finally {
      for (const button of controls) button.disabled = false;
    }
  };
}

async function loadAccount() {
  const id = session.user.id;
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const page = await request('/rest/v1/wt_personal_records?user_id=eq.' + id +
      '&select=id,category,record_date,data&order=id&limit=500&offset=' + offset);
    rows.push(...page);
    if (page.length < 500) break;
  }
  s = structuredClone(defaults);
  for (const row of rows) {
    if (row.category === 'wt12_preferences' && row.id === id) {
      for (const key of [...Object.keys(defaults), 'coach'].filter(key => !recordLists.includes(key))) {
        if (Object.hasOwn(row.data,key)) s[key] = row.data[key];
      }
    } else if (recordLists.includes(row.category.slice(5)) && row.category.startsWith('wt12_')) {
      const list = row.category.slice(5);
      (s[list] ??= []).push({...row.data, cloudId: row.id});
    } else {
      continue;
    }
    savedRows.set(row.id, row);
  }
  ready = true;
  render();
}

function accountRows() {
  const id = session.user.id;
  const prefs = Object.fromEntries(Object.entries(s).filter(([key]) => !recordLists.includes(key)));
  const rows = [{id, category:'wt12_preferences', record_date:savedRows.get(id)?.record_date || localDay(), data:prefs}];
  for (const list of recordLists) {
    for (const entry of s[list] || []) {
      entry.cloudId ??= crypto.randomUUID();
      const {cloudId, ...data} = entry;
      rows.push({id:cloudId,category:'wt12_' + list,record_date:data.day || savedRows.get(cloudId)?.record_date || localDay(),data});
    }
  }
  return rows;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key,canonical(value[key])]));
  return value;
}

function save() {
  if (!ready) return;
  pending = true;
  void flushAccount();
}

async function flushAccount() {
  if (busy || !ready) return;
  busy = true;
  syncError = '';
  syncStatus();
  try {
    while (pending) {
      pending = false;
      const rows = structuredClone(accountRows());
      const keep = new Set(rows.map(row => row.id));
      const changed = rows.filter(row => JSON.stringify(canonical(row)) !== JSON.stringify(canonical(savedRows.get(row.id))));
      if (changed.length) {
        await request('/rest/v1/wt_personal_records?on_conflict=id','POST',
          changed.map(row => ({...row,user_id:session.user.id})),true,'resolution=merge-duplicates,return=minimal');
        for (const row of changed) savedRows.set(row.id,row);
      }
      for (const id of savedRows.keys()) {
        if (keep.has(id)) continue;
        await request('/rest/v1/wt_personal_records?id=eq.' + id + '&user_id=eq.' + session.user.id,
          'DELETE',undefined,true,'return=minimal');
        savedRows.delete(id);
      }
    }
  } catch (error) {
    pending = true;
    syncError = 'Changes are waiting to sync. ' + error.message;
  } finally {
    busy = false;
    syncStatus();
  }
}

function syncStatus() {
  $('sync-note').textContent = ready ? syncError || (busy ? 'Syncing…' : 'Cloud account connected') : '';
  $('retry-sync').hidden = !syncError;
  $('sign-out').hidden = !ready;
}
window.addEventListener('online', () => { if (pending) void flushAccount(); });

async function signOut() {
  if (busy || pending) {
    $('sync-note').textContent = 'Finish syncing before signing out.';
    return;
  }
  clearAccount();
  render();
}

function importBackup(file) {
  if (!file) return;
  const user = session.user.id;
  file.text().then(raw => {
    if (!ready || session.user.id !== user) return;
    const data = JSON.parse(raw);
    if (!data || !['foods','checks','steps'].every(key => Array.isArray(data[key]))) {
      throw Error('Choose a Wellness Together 1.1 JSON backup.');
    }
    if (!confirm('Import the records from this backup into the signed-in account?')) return;
    for (const key of recordLists.slice(0,5)) {
      const current = s[key] ??= [];
      for (const {cloudId,...entry} of Array.isArray(data[key]) ? data[key] : []) {
        if (!current.some(({cloudId,...existing}) => JSON.stringify(canonical(existing)) === JSON.stringify(canonical(entry)))) current.push(entry);
      }
    }
    save();
    render();
  }).catch(error => alert(error.message));
}

window.addEventListener('beforeunload', event => {
  if (pending || busy) {
    event.preventDefault();
    event.returnValue = '';
  }
});
