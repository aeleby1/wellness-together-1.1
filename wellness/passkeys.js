let passkeySdk;

function passkeysSupported() {
  return location.protocol === 'https:' && typeof PublicKeyCredential === 'function';
}

async function getPasskeyAuth(signal) {
  passkeySdk ??= import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm')
    .catch(error => { passkeySdk = null; throw error; });
  const {createClient} = await passkeySdk;
  signal.throwIfAborted();
  const {url,anonKey} = cfg();
  return createClient(url,anonKey,{
    auth:{
      storageKey:'wellness-passkey-' + crypto.randomUUID(),
      persistSession:false,
      autoRefreshToken:false,
      detectSessionInUrl:false
    }
  }).auth;
}

async function runPasskeyPrompt(cancel, action) {
  const controller = new AbortController();
  const {signal} = controller;
  const timeout = setTimeout(() => {
    controller.abort(new DOMException('No passkey response. Try again in Chrome, Edge, or Safari, or use your password.','TimeoutError'));
  }, 60000);
  const aborted = new Promise((_,reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), {once:true});
  });
  cancel.hidden = false;
  cancel.onclick = () => controller.abort(new DOMException('Passkey canceled. You can still use your password.','AbortError'));
  try {
    return await Promise.race([action(signal),aborted]);
  } finally {
    clearTimeout(timeout);
    cancel.hidden = true;
    cancel.onclick = null;
  }
}

function bindPasskeySignIn() {
  const button = $('passkey-sign-in'), cancel = $('cancel-passkey'), form = $('gate');
  const status = $('gate-status');
  button.hidden = !passkeysSupported();
  $('passkey-help').hidden = button.hidden;
  button.onclick = async () => {
    const buttons = [...form.querySelectorAll('button'),button];
    for (const control of buttons) control.disabled = true;
    status.textContent = 'Choose your passkey in the browser or device prompt.';
    try {
      const result = await runPasskeyPrompt(cancel, async signal => {
        const auth = await getPasskeyAuth(signal);
        const {data,error} = await auth.signInWithPasskey({options:{signal}});
        signal.throwIfAborted();
        if (error) throw error;
        if (!data.session?.user?.id) throw Error('Passkey sign-in did not return a session.');
        return data.session;
      });
      session = result;
      await loadAccount();
    } catch (error) {
      if (session) clearAccount();
      status.textContent = passkeyStatus(error);
    } finally {
      for (const control of buttons) control.disabled = false;
    }
  };
}

function passkeyStatus(error) {
  if (error.code === 'passkey_disabled') return 'Passkeys are unavailable on this site. Sign in with email and password.';
  if (error.name === 'AbortError' || error.name === 'TimeoutError') return error.message;
  const cause = error.cause || error.originalError;
  if (cause?.name === 'NotAllowedError' || /not allowed|timed out|cancelled|no passkey/i.test(error.message || '')) {
    return 'No passkey was used. If you haven’t added one for this site, sign in with your password and go to Me → Passkeys.';
  }
  return error.message || 'The passkey request did not complete. You can still use your password.';
}

function passkeySettings(main) {
  const card = document.createElement('section');
  card.innerHTML = `<h3>Passkeys</h3><p>Add a passkey for this site. Your device may ask for face recognition, a fingerprint, a PIN, or a security key.</p>
    <button type="button" class="secondary">Add a passkey</button>
    <button type="button" class="secondary" hidden>Cancel</button><p role="status"></p>`;
  const [button,cancel] = card.querySelectorAll('button');
  const status = card.querySelector('[role=status]');
  main.append(card);
  if (!passkeysSupported()) {
    button.hidden = true;
    status.textContent = 'Open the hosted HTTPS app in a passkey-capable browser to add a passkey.';
    return;
  }
  button.onclick = async () => {
    const account = session?.user.id;
    button.disabled = true;
    status.textContent = 'Follow the browser or device prompt to save your passkey.';
    try {
      await runPasskeyPrompt(cancel, async signal => {
        const auth = await getPasskeyAuth(signal);
        const current = session;
        if (!current || current.user.id !== account || !card.isConnected) return;
        const {data,error} = await auth.setSession({access_token:current.access_token,refresh_token:current.refresh_token});
        if (error) throw error;
        if (session !== current || !card.isConnected) return;
        if (data.session) session = data.session;
        signal.throwIfAborted();
        const response = await auth.registerPasskey({options:{signal}});
        signal.throwIfAborted();
        if (response.error) throw response.error;
        status.textContent = 'Passkey added. You can use it the next time you sign in.';
      });
    } catch (error) { status.textContent = passkeyStatus(error); }
    finally { button.disabled = false; }
  };
}
