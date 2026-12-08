let workoutDraft;

function getWorkoutDraft() {
  const owner = session?.user?.id;
  if (!workoutDraft || workoutDraft.owner !== owner) {
    workoutDraft = {owner, day: localDay(), title: '', rows: [], edit: null};
  }
  return workoutDraft;
}

function defaultWorkoutMode(name) {
  const category = exerciseCatalog.find(row => row[2] === name)?.[0];
  return ['Cardio', 'Mobility'].includes(category) || /plank|carry|ergometer|sled push|body hold/i.test(name) ? 'time' : 'reps';
}

function addWorkoutRows(names, title) {
  const draft = getWorkoutDraft();
  if (title && !draft.title) draft.title = title;
  draft.rows.push(...names.map(name => ({name, mode: defaultWorkoutMode(name)})));
  renderWorkoutEditor();
  $('tool-workouts').scrollIntoView({block: 'start'});
}

function editWorkout(index) {
  const draft = getWorkoutDraft();
  if ((draft.rows.length || draft.edit !== null) && !confirm('Replace your unsaved workout draft?')) return;
  const record = s.workouts[index];
  Object.assign(draft, {
    day: record.day, title: record.title || '',
    rows: structuredClone(record.entries || []), edit: record,
    legacy: record.entries ? record.notes : record.text
  });
  renderWorkoutEditor();
  $('tool-workouts').scrollIntoView({block: 'start'});
}

function cancelWorkoutEdit() {
  if (!confirm('Discard unsaved workout changes?')) return;
  workoutDraft = undefined;
  renderWorkoutEditor();
}

function workoutAmounts(row) {
  return row.mode === 'reps' ? `${row.sets} sets × ${row.reps} reps` :
    row.mode === 'time' ? `${row.minutes} min` : `${row.distance} mi`;
}

function renderWorkoutLog(main) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>Workout log</h3><form id="tool-workouts"></form>
    <h4>Saved workouts</h4>${(s.workouts || []).map((row, index) => `<details class="record-panel">
      <summary>${esc(row.day)} · ${esc(row.title || row.entries?.[0]?.name || 'Workout')}</summary>
      ${row.entries ? `<ul>${row.entries.map(entry => `<li>${esc(entry.name)} · ${esc(workoutAmounts(entry))}</li>`).join('')}</ul>` : `<p class="workout-legacy">${esc(row.text)}</p>`}
      ${row.notes ? `<p class="workout-legacy">${esc(row.notes)}</p>` : ''}
      <details><summary>Manage workout</summary><button type="button" class="secondary" onclick="editWorkout(${index})">Edit workout</button>
      <button type="button" class="secondary" onclick="remove('workouts',${index})">Delete workout</button></details></details>`).join('') || '<p>No workouts logged yet.</p>'}`;
  main.append(section);
  renderWorkoutEditor();
}

function renderWorkoutEditor() {
  const draft = getWorkoutDraft();
  const form = $('tool-workouts');
  const amount = (key, label, value, decimal = false) =>
    `<label>${label}<input name="${key}" aria-label="${label}" type="number" inputmode="${decimal?'decimal':'numeric'}" min="${decimal?'0.01':'1'}" step="${decimal?'0.01':'1'}" value="${esc(value || '')}" required></label>`;
  form.innerHTML = `${field('day','Date',draft.day,'date','required')}
    ${field('title','Workout name (optional)',draft.title,'text','maxlength="100"')}
    <div class="workout-add"><label>Exercise<select name="exercise"><option value="">Choose an exercise</option>
      ${exerciseCatalog.map(([, , name]) => `<option>${esc(name)}</option>`).join('')}
      <option value="custom">Custom exercise</option></select></label>
      <label hidden>Custom exercise name<input name="custom" maxlength="100"></label>
      <button type="button" class="secondary" data-add>+ Add exercise</button></div>
    ${draft.legacy === undefined ? '' : `<label>Original workout notes<textarea name="legacy" maxlength="4000">${esc(draft.legacy)}</textarea></label>`}
    <div class="workout-fields">${draft.rows.map((row, index) => `<fieldset class="workout-row" data-row="${index}">
      <legend>${esc(row.name)}</legend><div class="workout-amounts"><label>Measure<select name="mode">
      ${[['reps','Sets and reps'],['time','Duration'],['distance','Distance']].map(([key,label]) => `<option value="${key}" ${row.mode === key ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      ${row.mode === 'reps' ? amount('sets','Sets',row.sets) + amount('reps','Reps',row.reps) :
        row.mode === 'time' ? amount('minutes','Minutes',row.minutes,true) : amount('distance','Miles',row.distance,true)}</div>
      <button type="button" class="secondary" data-remove="${index}">Remove exercise</button></fieldset>`).join('')}</div>
    <p role="status"></p><button type="submit">${draft.edit === null ? 'Save workout' : 'Save changes'}</button>
    ${draft.edit === null ? '' : '<button type="button" class="secondary" onclick="cancelWorkoutEdit()">Cancel edit</button>'}`;
  const status = form.querySelector('[role=status]');
  const controls = form.elements;
  form.oninput = ({target}) => {
    const row = target.closest('[data-row]');
    if (row) draft.rows[Number(row.dataset.row)][target.name] = target.value;
    else if (['day','title','legacy'].includes(target.name)) draft[target.name] = target.value;
  };
  form.onchange = ({target}) => {
    if (target.name === 'exercise') controls.custom.closest('label').hidden = target.value !== 'custom';
    if (target.name === 'mode') {
      const index = Number(target.closest('[data-row]').dataset.row);
      draft.rows[index].mode = target.value;
      renderWorkoutEditor();
      form.querySelector(`[data-row="${index}"] select`).focus();
    }
  };
  form.onclick = ({target}) => {
    if (target.hasAttribute('data-add')) {
      const name = controls.exercise.value === 'custom' ? controls.custom.value.trim() : controls.exercise.value;
      if (!name) { status.textContent = 'Choose or name an exercise first.'; return; }
      addWorkoutRows([name]);
    }
    if (Object.hasOwn(target.dataset,'remove') && confirm('Remove this exercise from the workout draft?')) {
      draft.rows.splice(Number(target.dataset.remove),1);
      renderWorkoutEditor();
    }
  };
  form.onsubmit = event => {
    event.preventDefault();
    const notes = draft.legacy?.trim();
    if (!draft.rows.length && !notes) { status.textContent = 'Add at least one exercise first.'; return; }
    const {day, title, edit} = draft;
    const entries = draft.rows.map(({name, mode, sets, reps, minutes, distance}) => ({
      name, mode, ...(mode === 'reps' ? {sets: Number(sets), reps: Number(reps)} :
        mode === 'time' ? {minutes: Number(minutes)} : {distance: Number(distance)})
    }));
    const text = [title.trim(), notes, ...entries.map(entry => entry.name + ' · ' + workoutAmounts(entry))].filter(Boolean).join('\n');
    const record = {day, title: title.trim(), text};
    if (entries.length) record.entries = entries;
    if (entries.length && notes) record.notes = notes;
    if (edit === null) (s.workouts ??= []).push(record);
    else {
      if (!s.workouts.includes(edit)) { status.textContent = 'This workout was deleted. Cancel the edit to start a new workout.'; return; }
      delete edit.entries;
      delete edit.notes;
      Object.assign(edit, record);
    }
    workoutDraft = undefined;
    save();
    render();
  };
}
