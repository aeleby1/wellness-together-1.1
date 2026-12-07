let passkeyClientPromise;

function passkeysSupported() {
  return location.protocol === 'https:' && typeof PublicKeyCredential === 'function';
}

function getPasskeyAuth() {
  if (!passkeyClientPromise) {
    passkeyClientPromise = import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm')
      .then(({createClient}) => {
        const {url,anonKey} = cfg();
        return createClient(url,anonKey,{
          auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,experimental:{passkey:true}}
        }).auth;
      }).catch(error => { passkeyClientPromise = null; throw error; });
  }
  return passkeyClientPromise;
}

function bindPasskeySignIn() {
  const button = $('passkey-sign-in');
  const form = $('gate');
  const status = $('gate-status');
  button.hidden = !passkeysSupported();
  button.onclick = async () => {
    const buttons = [...form.querySelectorAll('button'),button];
    for (const control of buttons) control.disabled = true;
    status.textContent = 'Waiting for your passkey…';
    try {
      const auth = await getPasskeyAuth();
      const {data,error} = await auth.signInWithPasskey();
      if (error) throw error;
      if (!data.session?.user?.id) throw Error('Passkey sign-in did not return a session.');
      passkeyClientPromise = null;
      session = data.session;
      await loadAccount();
    } catch (error) {
      passkeyClientPromise = null;
      if (session) clearAccount();
      status.textContent = passkeyStatus(error);
    } finally {
      for (const control of buttons) control.disabled = false;
    }
  };
}

function passkeyStatus(error) {
  if (error.code === 'passkey_disabled') return 'Passkeys are unavailable on this site. Sign in with email and password.';
  return error.message || 'Passkey sign-in did not complete. Try again or use your password.';
}

function passkeySettings(main) {
  const card = document.createElement('section');
  card.innerHTML = `<h3>Passkeys</h3><p>Use your device’s face recognition, fingerprint, PIN, or a security key where supported.</p>
    <button type="button" class="secondary">Add a passkey</button><p role="status"></p>`;
  const button = card.querySelector('button');
  const status = card.querySelector('[role=status]');
  main.append(card);
  if (!passkeysSupported()) {
    button.hidden = true;
    status.textContent = 'Open the hosted HTTPS app on a passkey-capable browser to add a passkey.';
    return;
  }
  button.onclick = async () => {
    const account = session?.user.id;
    button.disabled = true;
    status.textContent = 'Waiting for your device…';
    try {
      const auth = await getPasskeyAuth();
      const current = session;
      if (!current || current.user.id !== account || !card.isConnected) return;
      const {data,error} = await auth.setSession({access_token:current.access_token,refresh_token:current.refresh_token});
      if (error) throw error;
      if (session !== current || !card.isConnected) return;
      if (data.session) session = data.session;
      const response = await auth.registerPasskey();
      if (response.error) throw response.error;
      status.textContent = 'Passkey added. You can use it the next time you sign in.';
    } catch (error) { status.textContent = passkeyStatus(error); }
    finally { passkeyClientPromise = null; button.disabled = false; }
  };
}
