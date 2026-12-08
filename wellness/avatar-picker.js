const portraitChoices = {
  'portrait-lavender': {label: 'Lavender', position: '0% 0%'},
  'portrait-teal': {label: 'Teal', position: '100% 0%'},
  'portrait-ruby': {label: 'Ruby', position: '0% 100%'},
  'portrait-cobalt': {label: 'Cobalt', position: '100% 100%'},
  'portrait-sage': {label: 'Sage', position: '0% 0%', expanded: true},
  'portrait-aqua': {label: 'Aqua', position: '50% 0%', expanded: true},
  'portrait-mauve': {label: 'Mauve', position: '100% 0%', expanded: true},
  'portrait-onyx': {label: 'Onyx', position: '0% 50%', expanded: true},
  'portrait-slate': {label: 'Slate', position: '50% 50%', expanded: true},
  'portrait-coral': {label: 'Coral', position: '100% 50%', expanded: true},
  'portrait-jade': {label: 'Jade', position: '0% 100%', expanded: true},
  'portrait-amber': {label: 'Amber', position: '50% 100%', expanded: true},
  'portrait-ocean': {label: 'Ocean', position: '100% 100%', expanded: true}
};

const iconChoices = {
  lotus: {label: 'Lotus', position: '0% 0%'},
  crown: {label: 'Crown', position: '50% 0%'},
  star: {label: 'Star', position: '100% 0%'},
  heart: {label: 'Heart', position: '0% 100%'},
  moon: {label: 'Moon', position: '50% 100%'},
  lightning: {label: 'Lightning', position: '100% 100%'},
  flame: {label: 'Flame', position: '0% 0%', expanded: true},
  droplet: {label: 'Droplet', position: '50% 0%', expanded: true},
  gem: {label: 'Gem', position: '100% 0%', expanded: true},
  dumbbell: {label: 'Dumbbell', position: '0% 100%', expanded: true},
  butterfly: {label: 'Butterfly', position: '50% 100%', expanded: true},
  rocket: {label: 'Rocket', position: '100% 100%', expanded: true}
};

function avatarArtwork(value, photo = s.avatarPhoto) {
  if (Object.hasOwn(portraitChoices,value)) {
    const {expanded, position} = portraitChoices[value];
    return `<span class="avatar-portrait${expanded?' avatar-portrait-expanded':''}" aria-hidden="true" style="background-position:${position}"></span>`;
  }
  if (value === 'photo' && /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(photo || '')) {
    return `<img class="avatar-picture" alt="" src="${photo}">`;
  }
  const icon = Object.hasOwn(iconChoices,value) ? iconChoices[value] : iconChoices.lotus;
  return `<span class="avatar-animated-icon${icon.expanded?' avatar-icon-expanded':''}" aria-hidden="true" style="background-position:${icon.position}"></span>`;
}

async function cropAvatar(file) {
  if (!['image/jpeg','image/png','image/webp','image/avif','image/gif'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    throw Error('Choose a JPG, PNG, WebP, AVIF or GIF up to 15 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#202126';
    ctx.fillRect(0,0,256,256);
    ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,256,256);
    return canvas.toDataURL('image/jpeg',.82);
  } finally { bitmap.close(); }
}

function openAvatarPicker(trigger) {
  const owner = session?.user?.id;
  const dialog = document.createElement('dialog');
  dialog.id = 'avatar-picker';
  dialog.setAttribute('aria-labelledby','avatar-picker-heading');
  let value = s.avatar;
  let photo = s.avatarPhoto;
  dialog.innerHTML = `<div class="avatar-picker-title"><h2 id="avatar-picker-heading">Header avatar</h2>
    <button type="button" class="secondary" data-close aria-label="Close avatar picker">Close</button></div>
    <h3>Animated portraits</h3><div class="avatar-options" data-portraits></div>
    <h3>Animated icons</h3><div class="avatar-options" data-icons></div>
    <label>Upload a custom photo<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif"></label>
    <p role="status"></p><div class="avatar-options" data-photo></div><div class="avatar-save"><button type="button" data-save>Save avatar</button></div>`;
  const saveButton = dialog.querySelector('[data-save]');
  const status = dialog.querySelector('[role=status]');
  const choice = (id,label,art) => `<button type="button" class="avatar-choice secondary" data-choice="${id}" aria-pressed="${value===id}">
    <span class="avatar-thumbnail">${art}</span>${label}</button>`;
  const refresh = focusId => {
    dialog.querySelector('[data-portraits]').innerHTML = Object.entries(portraitChoices).map(([id, option]) => choice(id,option.label,avatarArtwork(id))).join('');
    dialog.querySelector('[data-icons]').innerHTML = Object.entries(iconChoices).map(([id,option]) => choice(id,option.label,avatarArtwork(id))).join('');
    dialog.querySelector('[data-photo]').innerHTML = photo ? choice('photo','Your photo',avatarArtwork('photo',photo)) : '';
    if (focusId) dialog.querySelector(`[data-choice="${focusId}"]`)?.focus({preventScroll:true});
  };
  dialog.onclick = ({target}) => {
    const button = target.closest('button');
    if (!button) return;
    if (button.dataset.choice) {
      value = button.dataset.choice;
      refresh(value);
    }
    if (button.hasAttribute('data-close')) dialog.close();
    if (button === saveButton) {
      if (!ready || session?.user?.id !== owner) { dialog.close(); return; }
      s.avatar = value;
      if (value === 'photo') s.avatarPhoto = photo;
      else delete s.avatarPhoto;
      save();
      renderNavigation();
      const profile = document.querySelector('.profile-avatar');
      if (profile) profile.innerHTML = avatarIcon(s.avatar);
      dialog.close();
    }
  };
  const upload = dialog.querySelector('[type=file]');
  upload.onchange = async () => {
    const [file] = upload.files;
    if (!file) return;
    saveButton.disabled = upload.disabled = true;
    status.textContent = 'Preparing photo…';
    try {
      photo = await cropAvatar(file);
      value = 'photo';
      refresh();
      status.textContent = 'Photo ready. Select Save avatar to apply it.';
    } catch (error) {
      status.textContent = 'Could not use this photo. ' + error.message;
    } finally {
      upload.value = '';
      saveButton.disabled = upload.disabled = false;
    }
  };
  dialog.onclose = () => { dialog.remove(); trigger.focus(); };
  refresh();
  document.body.append(dialog);
  dialog.showModal();
}
