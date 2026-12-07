let refreshTask;
async function refreshSession() {
  const current = session;
  if (!refreshTask) {
    refreshTask = request('/auth/v1/token?grant_type=refresh_token','POST',
      {refresh_token:current.refresh_token},false).then(next => {
      if (session === current) session = {...current,...next};
    }).finally(() => { refreshTask = null; });
  }
  return refreshTask;
}

function editFields(id, index, entry) {
  const form = $(id);
  form.dataset.edit = index;
  for (const [key,value] of Object.entries(entry)) {
    if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
  }
  form.querySelector('button').textContent = 'Save changes';
  form.scrollIntoView();
  form.querySelector('input').focus();
}
function editFood(index) {
  openFoodEditor();
  const entry = {...s.foods[index]};
  for (const key of ['cal','p','c','f','sodium']) entry[key] = num(entry[key]) / (num(entry.qty) || 1);
  editFields('food',index,entry);
}
function editCheck(index) { editFields('check',index,s.checks[index]); }

function progressChart(main) {
  const card = document.createElement('section');
  const values = [...s.steps].sort((a,b) => a.day.localeCompare(b.day)).slice(-7);
  const max = Math.max(1,...values.map(x => num(x.count)));
  card.innerHTML = `<h3>Recent step totals</h3>${values.map(x =>
    `<p>${esc(x.day)} · ${num(x.count).toLocaleString()} steps
    <progress aria-label="Steps on ${esc(x.day)}" max="${max}" value="${num(x.count)}"></progress></p>`).join('') || '<p>Log steps to see this chart.</p>'}`;
  main.append(card);
}

function profileView(main) {
  const card = document.createElement('section');
  const id = session.user.id;
  card.innerHTML = `<h3>Cloud profile</h3><form>
    ${field('username','Username','','text','required pattern="[A-Za-z0-9_]{3,24}" maxlength="24"')}
    ${field('display_name','Display name','','text','required maxlength="60"')}
    <button disabled>Save profile</button></form><p role="status">Loading profile…</p>`;
  card.id='cloud-profile';
  main.append(card);
  const form = card.querySelector('form'), status = card.querySelector('[role=status]'), button = form.querySelector('button');
  request('/rest/v1/wt_profiles?user_id=eq.'+id+'&select=username,display_name').then(([profile]) => {
    if (profile?.display_name && card.isConnected) $('profile-display-name').textContent=profile.display_name;
    if (profile) for (const key of ['username','display_name']) form.elements.namedItem(key).value = profile[key];
    status.textContent = '';
    button.disabled = false;
  }).catch(error => { status.textContent = error.message; });
  form.onsubmit = async event => {
    event.preventDefault();
    button.disabled = true;
    const data = Object.fromEntries(new FormData(form));
    try {
      await request('/rest/v1/wt_profiles?on_conflict=user_id','POST',
        {...data,username:data.username.toLowerCase(),user_id:id},true,'resolution=merge-duplicates,return=minimal');
      if(card.isConnected)$('profile-display-name').textContent=data.display_name;
    status.textContent = 'Profile saved.';
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  };
}

const tools = [
  ['journal','Private journal','Reflection'], ['plans','Daily plans','Plan'],
  ['reviews','Weekly reviews','What worked and what will you change?'],
  ['groceries','Grocery list','Item'], ['supplements','Supplement log','Name and amount taken'],
  ['workouts','Workout log','Exercise, sets, reps or duration']
];

function toolsView(main,tab) {
  const content = `
    <section data-collection="Kitchen"><h3>DV Kitchen</h3><details><summary>Recaito chicken and rice bowl</summary>
    <p>Combine cooked brown rice, cooked chicken, sautéed bell peppers and a spoonful of recaito. Finish with lime.</p>
    <button onclick="addGroceries(['Brown rice','Chicken','Bell peppers','Recaito','Lime'])">Add ingredients to groceries</button></details>
    <details><summary>Miso ginger vegetable bowl</summary><p>Toss steamed vegetables and tofu with ginger, lime and a little miso. Serve over rice.</p>
    <button onclick="addGroceries(['Vegetables','Tofu','Ginger','Lime','Miso','Rice'])">Add ingredients to groceries</button></details>
    <details><summary>Build a meal plan</summary><p>Breakfast: yogurt and fruit. Lunch: recaito chicken and rice. Dinner: miso ginger vegetables and tofu.</p>
    <button onclick="addMealPlan()">Save sample day to plans</button></details></section>
    <section data-collection="Workouts"><h3>Exercise library</h3><details><summary>Chair and wall workout</summary><p>Choose a comfortable number of sit-to-stands and wall presses, with a rest between movements. Save the template and update it with what you did.</p><button type="button" onclick="saveWorkoutTemplate(0)">Use this workout</button></details><details><summary>Walking session</summary><p>Choose a comfortable route and pace. Log your time or distance when you finish.</p><button type="button" onclick="saveWorkoutTemplate(1)">Use this workout</button></details><p><a href="https://www.nhs.uk/live-well/exercise/strength-and-resistance/" target="_blank" rel="noopener noreferrer">NHS strength and resistance workout videos</a></p><p><a href="https://www.nhs.uk/live-well/exercise/strength-exercises/" target="_blank" rel="noopener noreferrer">Illustrated sit-to-stand and wall press instructions</a></p><details><summary>Supported sit-to-stand</summary><p>Use a stable chair. Stand and sit with control, using your hands for support as needed.</p></details>
    <details><summary>Wall push-up</summary><p>Place hands on a wall at shoulder height. Bend your elbows to approach the wall, then press away.</p></details>
    <details><summary>Walking</summary><p>Choose a comfortable pace and route. Log the time or distance in workouts.</p></details></section>`;
  const view = toolSections[tab];
  const navigation=tab==='Workouts'?trackNavigation(tab):['Kitchen','MealPlan','Supplements'].includes(tab)?mealNavigation(tab):'';
  main.innerHTML = `<h2 class="screen-title">${view.heading}</h2>${navigation || `<button class="secondary" onclick="go('${view.parent}')">Back to ${view.label}</button>`}${content}`;
  for (const section of main.querySelectorAll('[data-collection]')) {
    if (section.dataset.collection !== tab) section.remove();
  }
  for (const [key,title,label] of tools.filter(([key]) => view.keys.includes(key))) {
    const card = document.createElement('section');
    card.innerHTML = `<h3>${title}</h3><form id="tool-${key}">
      ${field('day','Date',localDay(),'date','required')}
      <label>${label}<textarea name="text" maxlength="4000" required></textarea></label><button>Add record</button></form>
      ${(s[key] || []).map((row,i) => `<div class="entry"><p><b>${esc(row.day)}</b></p>
      <p>${esc(row.text)}</p>${key==='groceries' ? `<button class="secondary" onclick="checkGrocery(${i})">${row.done?'Purchased · undo':'Mark purchased'}</button>`:''}
      <button class="secondary" onclick="editTool('${key}',${i})">Edit</button>
      <button class="secondary" onclick="remove('${key}',${i})">Delete</button></div>`).join('')}`;
    main.append(card);
    const form = card.querySelector('form');
    bind(form.id,entry => {
      entry.text = entry.text.trim();
      if (!entry.text) throw Error('Enter a record.');
      if (form.dataset.edit === undefined) (s[key] ??= []).push(entry);
      else Object.assign(s[key][Number(form.dataset.edit)],entry);
    });
  }
}
function editTool(key,index) { editFields('tool-'+key,index,s[key][index]); }
function addGroceries(items) {
  const list = s.groceries ??= [];
  for (const text of items) if (!list.some(item => item.text===text && !item.done)) list.push({text,day:localDay()});
  save(); render();
}
function checkGrocery(index) { s.groceries[index].done = !s.groceries[index].done; save(); render(); }
function addMealPlan() {
  (s.plans ??= []).push({day:localDay(),text:'Breakfast: yogurt and fruit. Lunch: recaito chicken and rice. Dinner: miso ginger vegetables and tofu.'});
  save(); render();
}

async function challengeView(main) {
  const card = document.createElement('section');
  card.innerHTML = `<h3>Cloud challenges</h3><button class="secondary" onclick="sampleChallenge()">Use a sample challenge</button>
    <details><summary>Create a challenge</summary><form data-action="wt_create_challenge">
      ${field('p_title','Title','','text','required maxlength="100"')}
      ${field('p_description','Description','','text','maxlength="500"')}
      <label>Share with<select name="p_tribe_id"><option value="">By challenge code</option></select></label><label>Mode<select name="p_mode"><option value="team">Shared goal</option><option value="competition">Competition</option></select></label>
      ${field('p_target','Target',10000,'number','required min="1"')}
      ${field('p_start_date','Start',localDay(),'date','required')}
      ${field('p_end_date','End',localDay(),'date','required')}
      ${field('p_invite_code','Custom share code','','text','required minlength="8" maxlength="32" pattern="[A-Za-z0-9]{8,32}"')}
      <button>Create step challenge</button></form></details>
    <details><summary>Join a challenge</summary><form data-action="wt_join_challenge">
      ${field('p_code','Share code','','text','required minlength="8" maxlength="32" pattern="[A-Za-z0-9]{8,32}"')}<button>Join</button></form></details>
    <p role="status">Loading…</p><div class="challenge-list"></div>`;
  main.append(card);
  const status = card.querySelector('[role=status]');
  const list = card.querySelector('.challenge-list');
  for (const form of card.querySelectorAll('form')) {
    form.onsubmit = event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      if (form.dataset.action === 'wt_create_challenge') {
        if (data.p_end_date < data.p_start_date) { status.textContent = 'End date must follow start date.'; return; }
        if (!data.p_tribe_id) delete data.p_tribe_id;
        Object.assign(data,{p_category:'steps',p_unit:'steps',p_target:Number(data.p_target)});
      }
      void submit(form,form.dataset.action,data,render);
    };
  }
  async function submit(form,action,data,after) {
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'Saving…';
    try {
      await rpc(action,data);
      if (card.isConnected) { status.textContent = 'Saved.'; await after(); }
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  }
  try {
    const [challenges,groups] = await Promise.all([rpc('wt_my_challenges',{}),rpc('wt_my_tribes',{}).catch(()=>[])]);
    const picker=card.querySelector('select[name=p_tribe_id]');
    for (const group of groups) {
      const choice=document.createElement('option');
      choice.value=group.tribe_id; choice.textContent=group.name; picker.append(choice);
    }
    status.textContent = challenges.length ? '' : 'No cloud challenges yet.';
    for (const item of challenges) {
      const detail = document.createElement('details');
      detail.innerHTML = `<summary>${esc(item.title)}</summary><p>${esc(item.description)}</p>
        <p>${esc(item.start_date)} to ${esc(item.end_date)} · target ${esc(item.target)} ${esc(item.unit)}</p>
        ${item.creator_id===session?.user.id && item.invite_code ? `<p>Share code <strong>${esc(item.invite_code)}</strong></p>`:''}
        <div class="activity"></div><form>
        ${field('p_progress_date','Date',localDay(),'date','required')}
        ${field('p_amount','Progress','','number','required')}<button>Save progress</button></form>
        <form><label>Encouragement<textarea name="p_body" maxlength="1000" required></textarea></label>
        <button>Post comment</button></form>`;
      list.append(detail);
      const params = {p_challenge_id:item.id}, activity = detail.querySelector('.activity');
      async function load() {
        activity.textContent = 'Loading…';
        try {
          const [totals,board,comments,own] = await Promise.all([
            rpc('wt_challenge_totals',params),item.mode==='competition' ? rpc('wt_challenge_leaderboard',params) : [],
            rpc('wt_get_challenge_comments',params),rpc('wt_my_challenge_progress',params)
          ]);
          activity.innerHTML = `<p>Total progress ${esc(totals[0]?.total_progress ?? 0)}</p>
            ${item.mode==='competition' ? `<h4>Leaderboard</h4><ol>${board.map(row => `<li>${esc(row.display_name || row.username)} · ${esc(row.total_progress)}</li>`).join('')}</ol>` : ''}
            <h4>Your check-ins</h4>${own.map(row => `<p>${esc(row.progress_date)} · ${esc(row.amount)}</p>`).join('')}
            <h4>Comments</h4>${comments.map(row => `<p><b>${esc(row.display_name || row.username)}</b> ${esc(row.body)}</p>`).join('')}`;
        } catch (error) { activity.textContent = error.message; }
      }
      detail.ontoggle = () => { if (detail.open) void load(); };
      const [progress,comment] = detail.querySelectorAll('form');
      progress.onsubmit = event => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(progress));
        void submit(progress,'wt_log_challenge_progress',{...params,...values,p_amount:Number(values.p_amount)},load);
      };
      comment.onsubmit = event => {
        event.preventDefault();
        const {p_body} = Object.fromEntries(new FormData(comment));
        void submit(comment,'wt_post_challenge_comment',{...params,p_body},async () => { comment.reset(); await load(); });
      };
    }
  } catch (error) { status.textContent = error.message; }
}
async function groupView(main) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>My Tribes</h3>
    <details><summary>Create a Tribe</summary><form data-action="wt_create_tribe">
      ${field('p_name','Tribe name','','text','required maxlength="80"')}
      ${field('p_invite_code','Custom share code','','text','required minlength="8" maxlength="32" pattern="[A-Za-z0-9]{8,32}"')}
      <button>Create Tribe</button></form></details>
    <details><summary>Request to join</summary><form data-action="wt_request_join_tribe">
      ${field('p_code','Group code','','text','required minlength="8" maxlength="32" pattern="[A-Za-z0-9]{8,32}"')}
      <button>Request access</button></form></details>
    <p role="status">Loading groups…</p><div class="group-list"></div>`;
  main.append(section);
  const status = section.querySelector('[role=status]');
  const list = section.querySelector('.group-list');
  async function act(action,data,button) {
    button.disabled = true;
    try {
      await rpc(action,data);
      await load();
      status.textContent = 'Saved.';
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  }
  for (const form of section.querySelectorAll('form')) {
    form.onsubmit = event => {
      event.preventDefault();
      void act(form.dataset.action,Object.fromEntries(new FormData(form)),form.querySelector('button'));
    };
  }
  async function load() {
    try {
      const [groups,requests] = await Promise.all([rpc('wt_my_tribes',{}),rpc('wt_pending_tribe_requests',{})]);
      if (!section.isConnected) return;
      status.textContent = groups.length ? '' : 'No groups yet.';
      const picker = section.parentElement.querySelector('select[name=p_tribe_id]');
      if (picker) picker.innerHTML = '<option value="">By challenge code</option>' + groups.map(group =>
        `<option value="${esc(group.tribe_id)}">${esc(group.name)}</option>`).join('');
      list.innerHTML = groups.map(group => `<p><b>${esc(group.name)}</b>${group.invite_code ? ` · Code ${esc(group.invite_code)}` : ''}</p>`).join('');
      for (const row of requests) {
        const box = document.createElement('div');
        box.innerHTML = `<p>Join request for ${esc(row.tribe_name)} · ${esc(row.requester_id)}</p><button>Approve</button> <button class="secondary">Decline</button>`;
        list.append(box);
        [...box.querySelectorAll('button')].forEach((button,index) => {
          button.onclick = () => act('wt_review_tribe_request',
            {p_tribe_id:row.tribe_id,p_user_id:row.requester_id,p_approve:index===0},button);
        });
      }
    } catch (error) { status.textContent = error.message; }
  }
  await load();
}

function sampleChallenge() {
  const form = document.querySelector('[data-action=wt_create_challenge]');
  form.closest('details').open = true;
  form.elements.p_title.value = 'Seven-day step challenge';
  form.elements.p_description.value = 'Log your daily steps and encourage the group.';
  form.elements.p_target.value = 10000;
  form.elements.p_invite_code.focus();
}
function fillLookupProduct(product) {
  openFoodEditor();
  const nutrients = product.nutriments || {};
  const keys = {cal:'energy-kcal',p:'proteins',c:'carbohydrates',f:'fat',sodium:'sodium'};
  const serving = product.serving_size && ['cal','p','c','f'].every(key => Number.isFinite(nutrients[keys[key]+'_serving']));
  const suffix = serving ? '_serving' : '_100g';
  const form = $('food').elements;
  form.namedItem('name').value = [product.brands,product.product_name].filter(Boolean).join(' ') || 'Barcode '+product.code;
  form.namedItem('basis').value = serving ? product.serving_size : '100 g';
  form.namedItem('qty').value = 1;
  for (const [key,name] of Object.entries(keys)) {
    const value = nutrients[name+suffix];
    form.namedItem(key).value = Number.isFinite(value) ? fmt(value*(key==='sodium'?1000:1)) : '';
  }
}

function foodSearchView(main) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>Search foods</h3><form>
    ${field('term','Product name','','search','required minlength="3" maxlength="80"')}
    <button>Search Open Food Facts</button></form><p role="status"></p><div class="results"></div>`;
  main.append(section);
  const form = section.querySelector('form');
  const status = section.querySelector('[role=status]');
  const results = section.querySelector('.results');
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    results.replaceChildren();
    status.textContent = 'Searching…';
    try {
      const term = form.elements.term.value.trim();
      if (term.length < 3) throw Error('Enter at least three characters.');
      const query = new URLSearchParams({search_terms:term,search_simple:'1',action:'process',json:'1',page_size:'8',
        fields:'code,product_name,brands,serving_size,nutriments'});
      const response = await fetch('https://world.openfoodfacts.org/cgi/search.pl?'+query);
      if (!response.ok) throw Error('Food search is temporarily unavailable.');
      const {products} = await response.json();
      const matches = (products || []).filter(product => product.product_name);
      status.textContent = matches.length ? 'Select a product and verify the nutrition against the package.' : 'No products found.';
      for (const product of matches) {
        const item = document.createElement('button');
        item.className = 'secondary';
        item.textContent = [product.product_name,product.brands].filter(Boolean).join(' · ');
        item.onclick = () => { fillLookupProduct(product); $('food').scrollIntoView(); };
        results.append(item);
      }
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  };
}

const workoutTemplates = [
  'Chair and wall session\nSit-to-stand: ___ sets × ___ reps\nWall press: ___ sets × ___ reps',
  'Walking session\nTime: ___ minutes\nDistance: ___'
];

function saveWorkoutTemplate(index) {
  const input = $('tool-workouts').elements.namedItem('text');
  if (input.value.trim() && !confirm('Replace the current workout draft?')) return;
  input.value = workoutTemplates[index];
  input.focus();
}
