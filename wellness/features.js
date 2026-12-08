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
  for (let panel = form.closest('details'); panel; panel = panel.parentElement.closest('details')) panel.open = true;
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
];

function toolsView(main,tab) {
  const view = toolSections[tab];
  const navigation=tab==='Workouts'?trackNavigation(tab):['Kitchen','MealPlan','Supplements'].includes(tab)?mealNavigation(tab):'';
  main.innerHTML = `<h2 class="screen-title">${view.heading}</h2>${navigation || `<button class="secondary" onclick="go('${view.parent}')">Back to ${view.label}</button>`}`;
  if(tab==='Kitchen')renderRecipes(main);
  if(tab==='Workouts') { renderWorkoutLog(main); renderWorkoutLibrary(main); }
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
function collectGroceries(items) {
  const list=s.groceries??=[];
  const additions=items.filter(text=>!list.some(item=>item.text===text&&!item.done));
  list.push(...additions.map(text=>({text,day:localDay()})));
  return additions.length;
}
function checkGrocery(index) { s.groceries[index].done = !s.groceries[index].done; save(); render(); }
async function challengeView(main) {
  const card = document.createElement('section');
  card.innerHTML = `<h3>Shared challenges</h3><button class="secondary" onclick="sampleChallenge()">Use a sample challenge</button>
    <details class="record-panel"><summary>Create a friends or tribe challenge</summary><form data-action="wt_create_challenge">
      ${field('p_title','Title','','text','required maxlength="100"')}
      ${field('p_description','Description','','text','maxlength="500"')}
      <label>Who’s participating?<select name="p_tribe_id"><option value="">Friends (invite code)</option></select></label><label>Mode<select name="p_mode"><option value="team">Shared goal</option><option value="competition">Competition</option></select></label>
      ${field('p_target','Target',10000,'number','required min="1"')}
      ${field('p_start_date','Start',localDay(),'date','required')}
      ${field('p_end_date','End',localDay(),'date','required')}
      ${field('p_invite_code','Custom share code','','text','required minlength="8" maxlength="32" pattern="[A-Za-z0-9]{8,32}"')}
      <button type="submit">Create step challenge</button> <button type="button" class="secondary" data-generate-challenge-code>Generate code</button></form></details>
    <details><summary>Join a challenge</summary><form data-action="wt_join_challenge">
      ${field('p_code','Share code','','text','required minlength="8" maxlength="32" pattern="[A-Za-z0-9]{8,32}"')}<button>Join</button></form></details>
    <p role="status">Loading…</p><div class="challenge-list"></div>`;
  main.append(card);
  const status = card.querySelector('[role=status]');
  const list = card.querySelector('.challenge-list');
  const generate = card.querySelector('[data-generate-challenge-code]');
  generate.onclick = () => { generate.form.elements.p_invite_code.value = makeShareCode(); };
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
      choice.value=group.tribe_id; choice.textContent='Tribe · ' + group.name; picker.append(choice);
    }
    status.textContent = challenges.length ? '' : 'No cloud challenges yet.';
    for (const item of challenges) {
      const detail = document.createElement('details');
      detail.className = 'record-panel activity-card';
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
            rpc('wt_challenge_totals',params),rpc('wt_challenge_leaderboard',params).catch(()=>null),
            rpc('wt_get_challenge_comments',params),rpc('wt_my_challenge_progress',params)
          ]);
          activity.innerHTML = `<p>Total progress ${esc(totals[0]?.total_progress ?? 0)}</p>
            <h4>${item.mode==='competition'?'Leaderboard':'Participant progress'}</h4>
            ${board?.length?`<ol>${board.map(row => `<li>${esc(row.display_name || row.username || 'Participant')} · ${esc(row.total_progress)}</li>`).join('')}</ol>`:`<p>${board?'No participant progress yet.':'Participant progress is currently unavailable.'}</p>`}
            <h4>Your check-ins</h4>${own.map(row => `<p>${esc(row.progress_date)} · ${esc(row.amount)}</p>`).join('')}
            <h4>Accountability comments</h4>${comments.map(row => `<p><b>${esc(row.display_name || row.username)}</b> ${esc(row.body)}</p>`).join('')}`;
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
function makeShareCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(8)),byte=>alphabet[byte % alphabet.length]).join('');
}

async function groupView(main) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>My Tribes</h3>
    <details><summary>Create a Tribe</summary><form data-action="wt_create_tribe">
      ${field('p_name','Tribe name','','text','required maxlength="80"')}
      ${field('p_invite_code','Invite code (optional)','','text','minlength="8" maxlength="32" pattern="[A-Za-z0-9]{8,32}" autocomplete="off" aria-describedby="tribe-code-hint"')}
      <p id="tribe-code-hint">Use 8–32 letters or numbers, or leave it blank for a generated code.</p>
      <button type="submit">Create Tribe</button> <button type="button" class="secondary" data-generate-tribe-code>Generate code</button></form></details>
    <details><summary>Request to join</summary><form data-action="wt_request_join_tribe">
      ${field('p_code','Group code','','text','required minlength="8" maxlength="32" pattern="[A-Za-z0-9]{8,32}"')}
      <button>Request access</button></form></details>
    <p role="status">Loading groups…</p><div class="group-list"></div>`;
  main.append(section);
  const status = section.querySelector('[role=status]');
  const list = section.querySelector('.group-list');
  const generate = section.querySelector('[data-generate-tribe-code]');
  generate.onclick = () => { generate.form.elements.p_invite_code.value = makeShareCode(); };
  async function act(action,data,button,form) {
    button.disabled = true;
    try {
      await rpc(action,data);
      if (form) form.reset();
      if (await load()) status.textContent = action === 'wt_create_tribe' ? 'Tribe created.' : action === 'wt_request_join_tribe' ? 'Join request sent.' : 'Saved.';
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  }
  for (const form of section.querySelectorAll('form')) {
    form.onsubmit = event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      if (form.dataset.action === 'wt_create_tribe') {
        data.p_name = data.p_name.trim();
        if (!data.p_name) { status.textContent = 'Enter a tribe name.'; return; }
        data.p_invite_code = data.p_invite_code.toUpperCase() || makeShareCode();
      } else data.p_code = data.p_code.toUpperCase();
      void act(form.dataset.action,data,event.submitter || form.querySelector('button'),form);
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
      list.innerHTML = groups.map(group => `<div class="tribe-card"><strong>${esc(group.name)}</strong>${group.invite_code ? `<span>Invite code <code>${esc(group.invite_code)}</code></span><button type="button" class="secondary" data-copy-tribe="${esc(group.invite_code)}">Copy code</button>` : ''}</div>`).join('');
      for (const button of list.querySelectorAll('[data-copy-tribe]')) button.onclick = async () => {
        try { await navigator.clipboard.writeText(button.dataset.copyTribe); status.textContent = 'Invite code copied.'; }
        catch { status.textContent = 'Invite code: ' + button.dataset.copyTribe; }
      };
      for (const row of requests) {
        const box = document.createElement('div');
        box.innerHTML = `<p>Join request for ${esc(row.tribe_name)} · ${esc(row.requester_id)}</p><button>Approve</button> <button class="secondary">Decline</button>`;
        list.append(box);
        [...box.querySelectorAll('button')].forEach((button,index) => {
          button.onclick = () => act('wt_review_tribe_request',
            {p_tribe_id:row.tribe_id,p_user_id:row.requester_id,p_approve:index===0},button);
        });
      }
      return true;
    } catch (error) { status.textContent = error.message; return false; }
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


const exerciseCatalog = [
  ['Upper body','Bodyweight','Wall push-up','Hands on the wall at chest height. Bend your elbows, then press away.'],
  ['Upper body','Bodyweight','Incline push-up','Use a stable elevated surface. Lower your chest with your body in a straight line.'],
  ['Upper body','Bodyweight','Push-up','Lower your chest between your hands, then press up without dropping your hips.'],
  ['Upper body','Dumbbells','Dumbbell floor press','Lie on the floor and press the dumbbells above your chest. Lower until your upper arms touch down.'],
  ['Upper body','Dumbbells','Dumbbell bench press','Press up from chest level. Lower slowly with your feet planted.'],
  ['Upper body','Dumbbells','Supported dumbbell row','Support one hand on a stable bench and pull the dumbbell toward your hip.'],
  ['Upper body','Dumbbells','Seated shoulder press','From a supported seat, press the weights overhead and return to shoulder height.'],
  ['Upper body','Dumbbells','Lateral raise','With elbows slightly bent, raise the weights out to your sides and lower slowly.'],
  ['Upper body','Dumbbells','Biceps curl','Keep your upper arms steady as you curl, then straighten your elbows with control.'],
  ['Upper body','Bands','Band pull-apart','Hold the band in front of your chest. Pull your hands apart without shrugging.'],
  ['Upper body','Bands','Seated band row','Use a secure anchor at chest height. Pull your elbows back, then return slowly.'],
  ['Upper body','Gym machines','Lat pulldown','Pull the bar toward your upper chest without rocking back.'],
  ['Upper body','Gym machines','Cable triceps pressdown','Keep your elbows by your sides and straighten your arms against the cable.'],
  ['Upper body','Gym machines','Machine chest press','Adjust the seat so the handles start near chest height. Press forward and return with control.'],
  ['Lower body','Bodyweight','Sit-to-stand','Stand from a stable chair, then sit slowly. Use your hands for support if needed.'],
  ['Lower body','Bodyweight','Bodyweight squat','Bend your hips and knees together, then stand back up with your feet planted.'],
  ['Lower body','Bodyweight','Supported reverse lunge','Hold a stable support and step one foot back. Bend both knees within a comfortable range.'],
  ['Lower body','Bodyweight','Step-up','Step onto a low, stable platform. Step down under control and switch sides.'],
  ['Lower body','Bodyweight','Glute bridge','Lie on your back with knees bent. Lift your hips, pause, then lower.'],
  ['Lower body','Bodyweight','Standing calf raise','Hold a stable support, rise onto the balls of your feet and lower slowly.'],
  ['Lower body','Dumbbells','Goblet squat','Hold a dumbbell at chest height while lowering into a squat and standing again.'],
  ['Lower body','Dumbbells','Dumbbell Romanian deadlift','With soft knees, hinge at the hips and keep the dumbbells close to your legs.'],
  ['Lower body','Bands','Lateral band walk','With the band above your knees, take small sideways steps while keeping tension on it.'],
  ['Lower body','Gym machines','Leg press','Lower the platform with control through a comfortable range, then press it away.'],
  ['Lower body','Gym machines','Seated hamstring curl','Adjust the pads to fit, bend your knees against resistance and return slowly.'],
  ['Lower body','Gym machines','Leg extension','Align your knees with the machine pivot. Straighten your legs with control and lower.'],
  ['Core','Bodyweight','Dead bug','Lie on your back and reach opposite arm and leg away, returning before switching sides.'],
  ['Core','Bodyweight','Bird dog','From hands and knees, reach one arm and the opposite leg without turning your hips.'],
  ['Core','Bodyweight','Forearm plank','Support yourself on forearms and toes or knees. Keep your trunk steady and breathe.'],
  ['Core','Bodyweight','Side plank from knees','Stack your knees, place an elbow beneath the shoulder and lift your hips.'],
  ['Core','Bands','Pallof press','Stand sideways to a secure anchor. Press your hands forward without twisting.'],
  ['Core','Dumbbells','Suitcase carry','Hold one dumbbell at your side and walk upright. Then switch hands.'],
  ['Cardio','Bodyweight','Walking','Choose a route and pace that let you move comfortably. Log time or distance.'],
  ['Cardio','Bodyweight','March in place','Alternate lifting each knee and let your arms move naturally.'],
  ['Cardio','Bodyweight','Low-impact step jack','Step out to one side while raising your arms, then return and switch sides.'],
  ['Cardio','Gym machines','Stationary bike','Adjust the seat for a comfortable pedal stroke and record time or distance.'],
  ['Cardio','Gym machines','Treadmill walk','Start at an easy speed and adjust it while staying in control.'],
  ['Cardio','Gym machines','Elliptical','Maintain an even cadence and use the handles for support as needed.'],
  ['Cardio','Gym machines','Rowing ergometer','Drive with your legs, then lean back slightly and pull. Reverse the sequence to return.'],
  ['Conditioning','Dumbbells','Farmer carry','Hold a weight in each hand and walk with level shoulders and steady steps.'],
  ['Conditioning','Dumbbells','Dumbbell squat to press','Stand up from a squat, then press the dumbbells overhead. Reset before each repetition.'],
  ['Conditioning','Gym machines','Sled push','Grip the handles and move the sled forward with short, steady steps.'],
  ['Conditioning','Gym machines','Ski ergometer','Pull the handles toward your thighs with a slight hip hinge and let them return with control.'],
  ['Conditioning','Bodyweight','Bench burpee step-back','Place your hands on a stable bench, step back one foot at a time, then step in and stand.'],
  ['Mobility','Bodyweight','Ankle rocks','Keep your heel down and move your knee gently forward over your toes.'],
  ['Mobility','Bodyweight','Open-book rotation','Lie on your side with knees bent and rotate your top arm and chest open.'],
  ['Mobility','Bodyweight','Cat-cow','On hands and knees, slowly alternate rounding and extending your back.'],
  ['Mobility','Bodyweight','Wall calf stretch','Step one foot back, keep its heel down and bend your front knee gently.'],
  ['Mobility','Bodyweight','Shoulder wall slide','Face the wall and slide your hands up and back down through a comfortable range.'],
  ['Mobility','Bodyweight','Seated hip rotation','Sit tall and rotate your thigh gently inward and outward without forcing it.'],
  ["Upper body","Dumbbells","Incline dumbbell press","Use an inclined bench. Lower the weights toward the upper chest, then press them back up."],
  ["Upper body","Dumbbells","Bent-over reverse fly","Hinge at the hips and lift the weights out to the sides with soft elbows."],
  ["Upper body","Dumbbells","Hammer curl","Keep your palms facing each other and your elbows close as you curl."],
  ["Upper body","Dumbbells","Overhead triceps extension","Hold the dumbbell overhead. Bend and straighten at the elbows with control."],
  ["Upper body","Bands","Band face pull","Use a secure anchor. Pull the band toward your face with your elbows out, then release slowly."],
  ["Lower body","Barbell","Barbell back squat","Set the bar across your upper back. Bend your hips and knees together, then stand with your feet planted."],
  ["Lower body","Bodyweight","Split squat","Keep your feet in a staggered stance. Bend both knees, then rise without moving your feet."],
  ["Lower body","Bodyweight","Single-leg glute bridge","Keep one foot planted. Lift and lower your hips without letting them turn."],
  ["Lower body","Dumbbells","Dumbbell sumo deadlift","Take a wide stance, lower the dumbbell toward the floor, then stand tall."],
  ["Lower body","Bands","Standing band hip abduction","Hold a stable support and move one leg out to the side while keeping your pelvis steady."],
  ["Core","Gym machines","Low-to-high cable chop","Draw the cable from one hip toward the opposite shoulder and return with control."],
  ["Core","Bodyweight","Hollow body hold","Lie on your back and keep your lower back grounded as you hold your arms and legs off the floor."],
  ["Core","Bodyweight","Reverse crunch","Bring your knees toward your chest and gently curl your hips off the floor before lowering."],
  ["Cardio","Jump rope","Jump-rope basic bounce","Keep the jumps small and turn the rope using your wrists."],
  ["Conditioning","Kettlebell","Two-hand kettlebell swing","Use a hip hinge to send the kettlebell forward. Let the arms guide the bell."],
  ["Conditioning","Bodyweight","Mountain climber","Start in a high plank. Draw one knee forward, then switch sides while keeping your hips steady."],
  ["Mobility","Bodyweight","90/90 hip switch","Sit with knees bent and rotate both knees side to side within a comfortable range."],
  ["Mobility","Bodyweight","Half-kneeling hip flexor stretch","From a half-kneeling position, shift forward slightly until you feel a stretch at the front of the back hip."],
  ["Mobility","Foam roller","Foam roller thoracic extension","Support your head and gently extend your upper back over the roller."],
  ["Mobility","Bodyweight","Seated figure-four stretch","Sit upright with one ankle over the opposite thigh, then hinge forward gently."]
];

const workoutRoutines = [
  ['Chair and wall starter','Bodyweight',['Sit-to-stand','Wall push-up','Standing calf raise','Walking']],
  ['At-home full body','Bodyweight',['Bodyweight squat','Incline push-up','Glute bridge','Bird dog']],
  ['Dumbbell upper body','Dumbbells',['Dumbbell floor press','Supported dumbbell row','Seated shoulder press','Biceps curl']],
  ['Dumbbell lower body','Dumbbells',['Goblet squat','Dumbbell Romanian deadlift','Step-up','Standing calf raise']],
  ['Resistance band session','Bands',['Seated band row','Band pull-apart','Lateral band walk','Pallof press']],
  ['Gym strength circuits','Gym machines',['Leg press','Machine chest press','Lat pulldown','Seated hamstring curl']],
  ['Low-impact cardio','Bodyweight',['Walking','March in place','Low-impact step jack']],
  ['Core stability','Bodyweight',['Dead bug','Bird dog','Side plank from knees']],
  ['Mobility reset','Bodyweight',['Ankle rocks','Open-book rotation','Cat-cow','Shoulder wall slide']],
  ['HYROX-inspired stations','Gym machines + dumbbells',['Ski ergometer','Sled push','Rowing ergometer','Farmer carry']]
];

function renderWorkoutLibrary(main) {
  const section = document.createElement('section');
  section.innerHTML = `<h3>Workout library</h3>
    <details open><summary>Routines</summary><div class="workout-routines"></div></details>
    <h4>Browse exercises</h4><label>Search exercises<input class="library-search" type="search" placeholder="Try row, core, or dumbbells"></label>
    <div class="grid"><label>Training type<select class="library-type"></select></label>
    <label>Equipment<select class="library-equipment"></select></label></div>
    <p class="library-count" role="status"></p><div class="exercise-results"></div>
    <p><a href="https://www.nhs.uk/live-well/exercise/strength-and-resistance/" target="_blank" rel="noopener noreferrer">NHS strength and resistance workout videos</a></p>
    <p><a href="https://www.nhs.uk/live-well/exercise/strength-exercises/" target="_blank" rel="noopener noreferrer">Illustrated exercise guides</a></p>`;
  const search=section.querySelector('.library-search');
  const type=section.querySelector('.library-type');
  const equipment=section.querySelector('.library-equipment');
  const count=section.querySelector('.library-count');
  const results=section.querySelector('.exercise-results');
  const options=(column,label)=>`<option value="">${label}</option>`+
    [...new Set(exerciseCatalog.map(row=>row[column]))].map(value=>`<option>${esc(value)}</option>`).join('');
  type.innerHTML=options(0,'All training types');
  equipment.innerHTML=options(1,'All equipment');
  const routines=section.querySelector('.workout-routines');
  routines.innerHTML=workoutRoutines.map(([name,gear,moves],index)=>`<details><summary>${esc(name)}</summary>
    <p><small>${esc(gear)}</small></p><ol class="filmed-routine">${moves.map(move=>`<li><span>${esc(move)}</span>${filmedDemoButton(move,'▶ Play')}</li>`).join('')}</ol>
    <div data-player></div><button type="button" data-routine="${index}">Use this routine</button></details>`).join('');
  routines.onclick=event=>{
    const button=event.target.closest('button[data-routine]');
    if(!button)return;
    const [name,,moves]=workoutRoutines[Number(button.dataset.routine)];
    addWorkoutRows(moves,name);
  };
  results.onclick=event=>{
    const button=event.target.closest('button[data-exercise]');
    if(!button)return;
    const [category,,name]=exerciseCatalog[Number(button.dataset.exercise)];
    addWorkoutRows([name]);
  };
  const update=()=>{
    const terms=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const matches=exerciseCatalog.map((row,index)=>({row,index})).filter(({row:[category,gear,name,cue]})=>
      (!type.value||type.value===category)&&(!equipment.value||equipment.value===gear)&&
      terms.every(term=>`${category} ${gear} ${name} ${cue}`.toLowerCase().includes(term)));
    count.textContent=`${matches.length} ${matches.length===1?'exercise':'exercises'}`;
    results.innerHTML=matches.map(({row:[category,gear,name,cue],index})=>`<details class="record-panel">
      <summary>${esc(name)}</summary><p><small>${esc(category)} · ${esc(gear)}</small></p><p>${esc(cue)}</p>
      ${filmedDemoButton(name)}<div data-player></div><button type="button" data-exercise="${index}">Add to workout draft</button></details>`).join('')||
      '<p>Try a different search or filter.</p>';
  };
  search.oninput=type.onchange=equipment.onchange=update;
  update();
  bindFilmedDemos(section);
  main.append(section);
}

const recipes = [
  ['Tuna and egg nori bowl','Lunch',1,12,
    ['1 (5-oz) can no-salt-added tuna, drained','1 hard-boiled egg, chopped','1/2 cup cooked rice','1/2 cup diced cucumber','1 tbsp plain Greek yogurt','1 tsp lemon juice','1 sheet nori'],
    ['Mix the tuna, egg, yogurt and lemon juice.','Put the rice and cucumber in a bowl and spoon the tuna mixture over them.','Tear the nori over the bowl just before eating.']],
  ['Recaito chicken and rice bowls','Dinner',2,30,
    ['10 oz boneless skinless chicken breast, cubed','1 1/2 cups cooked brown rice','1 bell pepper, sliced','1/2 onion, sliced','1 tbsp recaito','2 tsp olive oil','1 lime'],
    ['Heat the oil in a skillet over medium-high heat. Add the chicken and cook, stirring, until it is lightly browned.','Add the pepper, onion and recaito. Cook until the vegetables soften and the chicken reaches 165°F.','Divide the rice and chicken mixture between two bowls. Finish with lime juice.']],
  ['Ginger miso tofu bowls','Dinner',2,25,
    ['1 (14-oz) block firm tofu, drained and cubed','2 cups broccoli florets','1 carrot, thinly sliced','1 tbsp white miso','1 tsp grated ginger','1 tbsp lime juice','2 tsp neutral oil','1 1/2 cups cooked rice'],
    ['Pat the tofu dry. Brown it in the oil in a skillet over medium-high heat, turning the cubes as the sides turn golden.','Steam the broccoli and carrot until tender-crisp. Whisk the miso, ginger and lime juice with 2 tbsp warm water.','Divide the rice, tofu and vegetables between two bowls and drizzle with the sauce.']],
  ['Lean beef and sweet potato bowls','Lunch',2,30,
    ['8 oz lean ground beef','1 large sweet potato, diced','1 bell pepper, diced','2 tsp olive oil, divided','1 tsp cumin','1/2 tsp smoked paprika','1 lime'],
    ['Heat the oven to 425°F. Toss the sweet potato with 1 tsp oil and roast until tender, about 20–25 minutes.','Cook the beef and bell pepper in the remaining oil with cumin and paprika, breaking up the beef, until it reaches 160°F.','Divide the sweet potato and beef between two bowls and finish with lime.']],
  ['Jerk-spiced chicken and cabbage','Dinner',2,30,
    ['2 boneless skinless chicken thighs','2 cups shredded cabbage','1 carrot, grated','1 tbsp lime juice','2 tsp olive oil, divided','Jerk seasoning, any brand or homemade, to taste'],
    ['Coat the chicken with 1 tsp olive oil and season to taste with your preferred jerk seasoning or the pantry dry rub below.','Heat the remaining oil in a skillet over medium heat and cook the chicken on both sides until it reaches 165°F.','Toss the cabbage and carrot with lime juice. If you like, add a pinch of the same jerk seasoning, then adjust to taste. Serve alongside the chicken.']],
  ['Ginger-lime salmon and broccoli','Dinner',2,25,
    ['2 (5-oz) salmon fillets','2 cups broccoli florets','2 tsp olive oil','1 tsp grated ginger','1 lime','1 cup cooked rice'],
    ['Heat the oven to 400°F. Toss the broccoli with 1 tsp oil on a sheet pan and roast for 8 minutes.','Rub the salmon with the remaining oil and ginger. Add it to the pan and roast until the salmon reaches 145°F.','Serve the salmon and broccoli with rice and lime wedges.']],
  ['Berry yogurt crunch bowl','Breakfast',1,5,
    ['3/4 cup plain Greek yogurt','1/2 cup berries','2 tbsp rolled oats','1 tbsp unsalted chopped almonds','1/4 tsp cinnamon'],
    ['Spoon the yogurt into a bowl and stir in the cinnamon.','Top with the berries, oats and almonds just before serving.']],
  ['Banana peanut butter overnight oats','Breakfast',1,10,
    ['1/2 cup rolled oats','1/2 cup unsweetened milk of choice','1/4 cup plain Greek yogurt','1 tbsp unsalted peanut butter','1/2 banana, sliced','1/4 tsp cinnamon'],
    ['Stir the oats, milk, yogurt, peanut butter and cinnamon together in a covered container.','Refrigerate for at least 4 hours or overnight. Stir again and top with sliced banana before eating.']],
  ['Lime chickpea and cucumber salad','Lunch',2,15,
    ['1 (15-oz) can chickpeas, drained and rinsed','1 cup diced cucumber','1 cup cherry tomatoes, halved','2 tbsp minced red onion','1 tbsp olive oil','2 tbsp lime juice','2 tbsp chopped cilantro'],
    ['Combine the chickpeas, cucumber, tomatoes and onion in a bowl.','Whisk the oil and lime juice together. Toss with the salad and cilantro, then divide into two portions.']],
  ['Apple cinnamon yogurt dip','Snack',2,8,
    ['1 apple, sliced','1/2 cup plain Greek yogurt','1 tbsp unsalted peanut butter','1/4 tsp cinnamon'],
    ['Stir the yogurt, peanut butter and cinnamon together until smooth.','Divide the dip between two small bowls and serve with the apple slices.']]
];


const highProteinRecipes = [
  ['Pepper and spinach egg-white scramble','Breakfast',1,15,
    ['200 g liquid egg whites','1 large egg','1/2 cup diced bell pepper','1 cup baby spinach','1/2 tsp olive oil','Black pepper to taste'],
    ['Heat the oil in a nonstick skillet over medium heat and soften the bell pepper.','Stir in the spinach until wilted. Whisk the egg and egg whites and pour into the skillet.','Cook, stirring gently, until the eggs are fully set. Finish with black pepper.']],
  ['Berry cheesecake protein bowl','Breakfast',1,5,
    ['170 g plain nonfat Greek yogurt','113 g low-fat cottage cheese','1/2 cup blueberries','1/4 tsp vanilla extract','1/4 tsp cinnamon'],
    ['Blend or mash together the yogurt, cottage cheese, vanilla and cinnamon.','Spoon into a bowl and top with blueberries. Serve chilled.']],
  ['Lemon-dill chicken crunch salad','Lunch',1,15,
    ['113 g cooked skinless chicken breast, chopped','60 g plain nonfat Greek yogurt','1 cup chopped cucumber','1/2 cup cherry tomatoes, halved','1/2 cup chopped celery','1/2 tsp olive oil','1 tbsp lemon juice','1 tsp chopped dill'],
    ['Stir the yogurt, olive oil, lemon juice and dill into a dressing.','Toss the chicken, cucumber, tomatoes and celery with the dressing. Serve chilled.']],
  ['Lime shrimp tacos with cabbage slaw','Dinner',1,15,
    ['140 g cooked peeled shrimp','2 small corn tortillas','1 cup shredded cabbage','2 tbsp plain nonfat Greek yogurt','1 tbsp lime juice','1/2 tsp olive oil','1/4 tsp smoked paprika'],
    ['Toss cabbage with yogurt and half the lime juice.','Warm the tortillas. Briefly warm the cooked shrimp in a skillet with the oil and paprika.','Fill the tortillas with slaw and shrimp. Squeeze the remaining lime over them.']],
  ['Lemon cod with quinoa and green beans','Dinner',1,20,
    ['170 g cooked cod','1/2 cup cooked quinoa','1 cup green beans','1/2 tsp olive oil','1 tbsp lemon juice','1/4 tsp garlic powder','1 tbsp chopped parsley'],
    ['Steam the beans until tender-crisp and warm the quinoa.','Whisk lemon juice, oil, garlic powder and parsley.','Plate the quinoa, green beans and cooked cod. Spoon the dressing over the fish and beans.']],
  ['Turkey and hummus lettuce wraps','Lunch',1,10,
    ['140 g cooked skinless turkey breast, chopped','3 large romaine leaves','2 tbsp hummus','1/2 cup diced cucumber','1/2 cup shredded carrots','1 tsp lemon juice','Black pepper to taste'],
    ['Rinse and dry the lettuce. Spread hummus across the leaves.','Toss turkey, cucumber and carrots with lemon juice and black pepper.','Divide the filling between the leaves. Fold each around the filling and serve.']]
];


const lowCarbRecipes = [
  ['Lemon chicken and cauliflower rice','Dinner',1,20,
    ['4 oz cooked chicken breast, sliced','1 1/2 cups cauliflower rice','1 cup baby spinach','1 tsp olive oil','1 tbsp lemon juice','1/4 tsp garlic powder'],
    ['Heat the oil in a skillet. Add cauliflower rice and garlic powder and sauté until tender.','Stir in spinach until wilted, then add lemon juice.','Serve with the chicken.']],
  ['Turkey burger lettuce cups','Lunch',2,15,
    ['2 fully cooked turkey patties','4 large romaine leaves','1/2 cup sliced cucumber','1 small tomato, sliced','2 tbsp plain Greek yogurt','1 tsp Dijon mustard'],
    ['Whisk the yogurt and mustard together.','Warm the patties according to the package directions and slice them in half.','Layer lettuce, turkey, cucumber and tomato. Spoon over the yogurt sauce.']],
  ['Salmon and avocado cucumber boats','Lunch',1,10,
    ['1 large cucumber','4 oz canned salmon, drained','1/4 avocado','1 tbsp lemon juice','1 tbsp chopped dill','Black pepper to taste'],
    ['Halve the cucumber lengthwise and scoop out the seeds.','Mash the avocado with lemon juice. Stir in salmon, dill and pepper.','Spoon the salmon mixture into the cucumber halves.']],
  ['Ginger shrimp and zucchini noodles','Dinner',1,15,
    ['5 oz fully cooked shrimp','2 cups zucchini noodles','1/2 cup sliced mushrooms','1 tsp olive oil','1 tsp grated ginger','1 tbsp lime juice'],
    ['Sauté the mushrooms and ginger in the oil until the mushrooms soften.','Add zucchini noodles and toss for 2 to 3 minutes.','Add fully cooked shrimp and warm briefly. Finish with lime juice.']]
];
const plantRecipes = [
  ['Smoky chickpea lettuce cups','Lunch',2,15,
    ['1 (15-oz) can chickpeas, drained and rinsed','6 large romaine leaves','1/2 cup diced cucumber','2 tbsp tahini','2 tbsp lemon juice','1/2 tsp smoked paprika','2 tbsp water'],
    ['Lightly mash the chickpeas with a fork.','Whisk tahini, lemon juice, paprika and water. Mix with the chickpeas and cucumber.','Spoon into lettuce leaves and serve.'],'Vegan'],
  ['Sesame tofu and edamame stir-fry','Dinner',2,25,
    ['1 (14-oz) block firm tofu, drained','1 cup shelled edamame','2 cups broccoli florets','1 carrot, sliced','2 tsp neutral oil','1 tbsp reduced-sodium soy sauce','1 tsp grated ginger','1 tsp sesame seeds'],
    ['Pat the tofu dry, cube it and brown it in the oil.','Prepare the edamame according to the package. Add the broccoli and carrot to the skillet with a splash of water and cook until tender-crisp.','Stir in edamame, soy sauce and ginger. Divide between two bowls and sprinkle with sesame seeds.'],'Vegan'],
  ['Curried red lentils and spinach','Dinner',3,30,
    ['3/4 cup dry red lentils, rinsed','1/2 onion, diced','1 tsp olive oil','1 tsp curry powder','1/2 tsp ground cumin','1 cup crushed no-salt-added tomatoes','1 1/2 cups water','2 cups baby spinach'],
    ['Soften the onion in oil in a saucepan. Stir in the spices for 30 seconds.','Add lentils, tomatoes and water. Simmer until the lentils are tender, about 18 to 22 minutes, adding water if needed.','Stir in the spinach until wilted and divide into three servings.'],'Vegan'],
  ['Lemon-ricotta white bean toast','Breakfast',2,10,
    ['2 slices whole-grain bread','1/2 cup part-skim ricotta made with vegetarian enzymes','1/2 cup canned white beans, drained and rinsed','1 tbsp lemon juice','1/4 cup chopped cherry tomatoes','1 tbsp chopped parsley','Black pepper to taste'],
    ['Toast the bread. Mash the beans with ricotta, lemon juice and pepper.','Spread the mixture on the toast and top with tomatoes and parsley.'],'Vegetarian']
];


const ketoRecipes = [
  ['Spinach, feta and avocado omelet','Breakfast',1,12,
    ['2 large eggs','1 cup baby spinach','1 oz feta, crumbled','1/4 avocado, sliced','1 tsp olive oil','Black pepper to taste'],
    ['Heat the oil in a nonstick skillet over medium heat. Add the spinach and cook until wilted.','Whisk the eggs with black pepper and pour them over the spinach. Cook until the eggs are set.','Add the feta, fold the omelet and serve with sliced avocado.']],
  ['Chicken Caesar romaine boats','Lunch',1,12,
    ['4 oz cooked chicken breast, sliced','4 large romaine leaves','2 tbsp grated Parmesan','1 tbsp mayonnaise','1 tsp lemon juice','1 tsp Dijon mustard','Black pepper to taste'],
    ['Wash and dry the romaine leaves. Whisk mayonnaise, lemon juice, mustard and black pepper together.','Toss the chicken and half the Parmesan with the dressing.','Spoon the mixture into the leaves and sprinkle with the remaining Parmesan.']],
  ['Dill salmon with buttered asparagus','Dinner',2,20,
    ['2 (5-oz) portions of cooked salmon','1 bunch asparagus, trimmed','1 tbsp unsalted butter','1 tbsp lemon juice','1 tbsp chopped dill','1/4 tsp garlic powder'],
    ['Steam the asparagus until tender-crisp, about 4 to 6 minutes.','Melt the butter in a skillet and stir in the lemon juice, dill and garlic powder. Toss the asparagus in the butter.','Divide the salmon and asparagus between two plates and spoon over any remaining lemon butter.']],
  ['Creamy garlic mushroom chicken','Dinner',2,25,
    ['8 oz cooked chicken breast, sliced','8 oz cremini mushrooms, sliced','2 cups baby spinach','1/4 cup heavy cream','1 tbsp olive oil','2 garlic cloves, minced','Black pepper to taste'],
    ['Heat the oil over medium-high heat. Sauté the mushrooms until browned, then stir in the garlic.','Reduce the heat to medium-low and stir in the cream and spinach. Simmer gently until the spinach wilts.','Add the chicken and warm it in the sauce. Finish with black pepper and divide into two servings.']]
];

const creamiRecipe = ['Ninja CREAMi Protein Ice Cream','Snack',4,10,
  ['2 cups (480 mL) lactose-free 2% milk','3 scoops (99 g) protein powder','1/2 to 1 tsp vanilla extract, optional','Sweetener to taste, optional'],
  ['Blend milk, protein powder and any optional vanilla or sweetener until smooth.',
   'Pour into the CREAMi container for your model without exceeding the MAX FILL line. If needed, divide between containers.',
   'Put the lid on and freeze on a level surface for at least 24 hours. Follow the setup instructions for your model.',
   'Process using LITE ICE CREAM. If the texture is powdery, use RE-SPIN. If desired, add 1 to 2 tbsp milk before re-spinning.',
   'Flavor options: Stir in 1 tbsp cocoa powder, 1 tbsp peanut butter or powdered peanut butter, or 1 tsp instant coffee plus cocoa. Add crushed cookies using MIX-IN after the first spin. For a berry base, blend in 1/2 cup berries and reduce the milk to 1 3/4 cups.',
   'Divide the base into four servings. Nutrition is estimated before optional flavorings and mix-ins.']];

const asianInspiredRecipes = [
  ['Ginger-scallion chicken with bok choy','Dinner',2,25,
    ['8 oz boneless skinless chicken breast, thinly sliced','2 baby bok choy, about 9 oz total, halved lengthwise','3 scallions, thinly sliced','1 tbsp freshly grated ginger','1 garlic clove, minced','1 tbsp reduced-sodium soy sauce','1 tbsp unseasoned rice vinegar','2 tsp neutral oil, divided','2 tbsp water'],
    ['Whisk the soy sauce, vinegar and water. Keep the scallion whites and greens separate.','Heat 1 tsp oil in a skillet over medium-high heat. Sear the bok choy cut-side down for 2 minutes. Turn it, add a splash of water and cover for 2 minutes, or until the stems are tender-crisp. Transfer to a plate.','Add the remaining oil and chicken to the pan. Stir-fry for 3–5 minutes, until the chicken reaches 165°F. Add the scallion whites, ginger and garlic and stir for 30 seconds.','Pour in the sauce and stir until it coats the chicken. Serve with the bok choy and scatter the scallion greens on top.']],
  ['Miso-glazed salmon with sesame cucumber','Dinner',2,20,
    ['2 (4-oz) salmon fillets','1 tbsp white miso','2 tbsp unseasoned rice vinegar, divided','2 tsp water','1 medium cucumber, thinly sliced','1 tsp toasted sesame oil','1 tsp sesame seeds'],
    ['Heat the oven to 400°F and line a sheet pan with parchment. Pat the salmon dry.','Whisk the miso with 1 tbsp vinegar and the water. Spread over the top of each fillet. Bake for 10–14 minutes, depending on thickness, until the center reaches 145°F.','Toss the cucumber with the remaining vinegar and sesame oil. Divide it between two plates, sprinkle with sesame seeds and serve with the salmon.']],
  ['Gochujang shrimp with cauliflower rice','Dinner',2,20,
    ['10 oz raw shrimp, peeled and deveined','3 cups cauliflower rice','1 red bell pepper, thinly sliced','2 scallions, sliced','1 tbsp gochujang','1 tbsp unseasoned rice vinegar','2 tsp neutral oil, divided','1 tbsp water'],
    ['Whisk the gochujang with vinegar and water. Pat the shrimp dry.','Heat 1 tsp oil in a skillet over medium-high heat. Stir-fry the cauliflower rice and bell pepper for 4–6 minutes, until tender-crisp and excess moisture has evaporated. Divide between two bowls.','Heat the remaining oil and cook the shrimp for 1–2 minutes per side, until the flesh is pearly and opaque. Add the sauce and toss for 30 seconds.','Spoon the shrimp and glaze over the cauliflower rice and finish with the scallions.']],
  ['Lemongrass turkey lettuce cups','Lunch',2,25,
    ['8 oz 93% lean ground turkey','6 large romaine leaves','1 medium carrot, grated','1 tbsp finely minced tender lemongrass','1 garlic clove, minced','1 tbsp reduced-sodium soy sauce','1 tbsp lime juice','1 tsp neutral oil','2 tbsp chopped fresh mint'],
    ['Wash and dry the romaine leaves. Remove the tough outer layers of the lemongrass before mincing the pale, tender core.','Heat the oil in a skillet over medium-high heat. Stir the lemongrass and garlic for 30 seconds. Add the turkey and break it into small pieces as it cooks.','Cook the turkey until it reaches 165°F, then stir in the carrot and soy sauce for 1 minute. Remove from the heat and stir in the lime juice.','Spoon the turkey into the lettuce leaves and top with the mint. Serve three cups per person.']],
  ['Thai basil beef and green beans','Dinner',2,20,
    ['8 oz 93% lean ground beef','1½ cups green beans, trimmed and halved','1 red bell pepper, thinly sliced','2 garlic cloves, minced','½ cup loosely packed Thai basil leaves','1 tbsp reduced-sodium soy sauce','1 tsp fish sauce','1 tsp lime juice','2 tsp neutral oil, divided','2 tbsp water'],
    ['Mix the soy sauce, fish sauce and lime juice. Pat the vegetables dry.','Heat 1 tsp oil in a skillet over medium-high heat. Stir-fry the green beans and pepper for 2 minutes, add the water, then cover for 2 minutes to steam. Transfer to a plate.','Add the remaining oil and ground beef. Break up the beef and cook to 160°F. Stir in the garlic for 30 seconds.','Return the vegetables to the skillet, add the sauce and toss for 1 minute. Turn off the heat, fold in the basil and divide between two bowls.']],
  ['Sesame tofu and bok choy skillet','Dinner',2,25,
    ['10 oz firm tofu, drained','2 baby bok choy, about 9 oz total, chopped','4 oz cremini mushrooms, sliced','1 garlic clove, minced','1 tsp freshly grated ginger','1 tbsp reduced-sodium soy sauce','1 tbsp unseasoned rice vinegar','1 tsp neutral oil','1 tsp toasted sesame oil','1 tsp sesame seeds'],
    ['Pat the tofu dry and cut it into bite-size cubes. Separate the bok choy stems from the leaves. Stir the soy sauce, vinegar and sesame oil together.','Heat the neutral oil in a nonstick skillet over medium-high heat. Sear the tofu for 6–8 minutes, turning the cubes as they brown. Transfer to a plate.','Stir-fry the mushrooms and bok choy stems for 3–4 minutes. Add the garlic, ginger and bok choy leaves and cook for 1–2 minutes, until the leaves wilt.','Return the tofu to the skillet. Toss with the sauce just long enough to warm through. Divide between two bowls and sprinkle with sesame seeds.'],'Vegan']
];

const dvBreakfastRecipes = [
  ['Scrambled eggs with tuna and Boursin','Breakfast',1,10,
    ['2 large eggs','3 oz canned light tuna in water, drained and flaked','1 tbsp Boursin Garlic & Fine Herbs cheese','½ tsp olive oil','⅛ tsp sazón, or to taste','⅛ tsp no-salt adobo, or to taste'],
    ['Beat the eggs with the sazón and no-salt adobo in a bowl. Drain the tuna well so the scramble stays fluffy.','Heat the oil in a nonstick skillet over medium-low heat. Add the tuna and stir for about 30 seconds to warm it.','Pour in the eggs. Let them set briefly at the edges, then draw a spatula across the skillet in slow strokes.','When the eggs are nearly set, crumble in the Boursin. Fold gently and cook until the eggs are fully set, then transfer to a plate.']],
  ['Scrambled eggs with peas and onions','Breakfast',1,12,
    ['2 large eggs','⅓ cup frozen green peas','¼ cup finely diced onion','1 tsp olive oil','⅛ tsp sazón, or to taste','⅛ tsp no-salt adobo, or to taste'],
    ['Beat the eggs with the sazón and no-salt adobo. Cook the frozen peas according to the package directions and drain well.','Heat the oil in a nonstick skillet over medium heat. Add the diced onion and cook for 3–4 minutes, stirring, until softened.','Add the drained peas and stir for about 1 minute. Reduce the heat to medium-low and pour in the eggs.','Gently fold the eggs with a spatula until soft curds form and the eggs are fully set. Serve warm.']]
];

const recipeCollections={dv:[...recipes,creamiRecipe,...dvBreakfastRecipes],protein:highProteinRecipes,lowCarb:lowCarbRecipes,plants:plantRecipes,keto:ketoRecipes,asian:asianInspiredRecipes};

// Estimated per serving in order: calories, protein, total carbohydrate, fat.
const recipeMacros = {
  "Tuna and egg nori bowl": [333, 40, 27, 6],
  "Recaito chicken and rice bowls": [433, 37, 47, 10],
  "Ginger miso tofu bowls": [544, 41, 51, 23],
  "Lean beef and sweet potato bowls": [315, 26, 23, 13],
  "Jerk-spiced chicken and cabbage": [211, 24, 8, 9],
  "Ginger-lime salmon and broccoli": [473, 34, 30, 24],
  "Berry yogurt crunch bowl": [226, 21, 24, 6],
  "Banana peanut butter overnight oats": [356, 17, 47, 13],
  "Lime chickpea and cucumber salad": [267, 10, 36, 10],
  "Apple cinnamon yogurt dip": [132, 8, 17, 4],
  "Ninja CREAMi Protein Ice Cream": [150, 20, 8, 4],
  "Pepper and spinach egg-white scramble": [226, 30, 7, 8],
  "Berry cheesecake protein bowl": [234, 31, 20, 4],
  "Lemon-dill chicken crunch salad": [286, 43, 12, 7],
  "Lime shrimp tacos with cabbage slaw": [306, 40, 29, 4],
  "Lemon cod with quinoa and green beans": [335, 40, 32, 6],
  "Turkey and hummus lettuce wraps": [295, 46, 13, 6],
  "Lemon chicken and cauliflower rice": [282, 39, 11, 9],
  "Turkey burger lettuce cups": [257, 34, 4, 12],
  "Salmon and avocado cucumber boats": [284, 25, 15, 15],
  "Ginger shrimp and zucchini noodles": [237, 38, 11, 6],
  "Smoky chickpea lettuce cups": [282, 12, 36, 12],
  "Sesame tofu and edamame stir-fry": [478, 47, 22, 27],
  "Curried red lentils and spinach": [223, 14, 39, 2],
  "Lemon-ricotta white bean toast": [214, 14, 26, 6],
  "Spinach, feta and avocado omelet": [346, 18, 7, 28],
  "Chicken Caesar romaine boats": [340, 39, 4, 18],
  "Dill salmon with buttered asparagus": [385, 36, 8, 24],
  "Creamy garlic mushroom chicken": [385, 40, 8, 22],
  "Ginger-scallion chicken with bok choy": [210, 28, 7, 8],
  "Miso-glazed salmon with sesame cucumber": [300, 25, 7, 19],
  "Gochujang shrimp with cauliflower rice": [240, 32, 15, 6],
  "Lemongrass turkey lettuce cups": [250, 25, 7, 12],
  "Thai basil beef and green beans": [270, 26, 10, 13],
  "Sesame tofu and bok choy skillet": [290, 28, 10, 19],
  "Scrambled eggs with tuna and Boursin": [324, 35, 2, 18],
  "Scrambled eggs with peas and onions": [244, 16, 12, 14]
};

function renderRecipeMacros(name) {
  const [calories, protein, carbs, fat] = recipeMacros[name];
  const amounts = [['Calories',calories,'kcal'],['Protein',protein,'g'],['Carbs',carbs,'g'],['Fat',fat,'g']];
  return `<div class="recipe-nutrition"><h4>Estimated macros per serving</h4>
    <dl>${amounts.map(([label,amount,unit])=>`<div><dt>${label}</dt><dd>${amount} ${unit}</dd></div>`).join('')}</dl></div>`;
}

const recipeSeasoningOptions = {
  'Jerk-spiced chicken and cabbage': {
    title: 'Homemade jerk seasoning (pantry dry rub)',
    ingredients: [
      '1 tbsp garlic powder',
      '1 tbsp onion powder',
      '1 tbsp brown sugar',
      '2 tsp dried thyme',
      '2 tsp cayenne pepper, adjusted to taste',
      '2 tsp ground black pepper',
      '1½ tsp ground allspice',
      '1 tsp smoked paprika',
      '1 tsp salt',
      '½ tsp ground cinnamon',
      '½ tsp ground ginger',
      '¼ tsp ground nutmeg',
      '¼ tsp ground cloves'
    ],
    steps: [
      ['Mix', 'Measure the ingredients into a small bowl or glass jar. Stir or whisk until evenly blended and free of clumps.'],
      ['Use', 'Start with about 1 tablespoon per pound of meat or fish and adjust to taste. For a marinade, whisk the blend with oil and a splash of lime juice or vinegar.'],
      ['Store', 'Keep the leftover blend in an airtight container in a cool, dark pantry for 6–12 months.']
    ],
    sources: [
      ['Spice Bangla','https://www.spicebangla.com/jamaican-jerk-seasoning/'],
      ['The Seasoned Skillet','https://seasonedskilletblog.com/jerk-seasoning/']
    ]
  }
};

function renderRecipeSeasoning(name) {
  const option = recipeSeasoningOptions[name];
  if (!option) return '';
  return `<aside class="recipe-seasoning">
    <h4>${esc(option.title)}</h4>
    <ul>${option.ingredients.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>
    <ol>${option.steps.map(([label,step])=>`<li><strong>${esc(label)}.</strong> ${esc(step)}</li>`).join('')}</ol>
    <p><small>Jerk seasoning references. ${option.sources.map(([label,url])=>
      `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`).join(' · ')}</small></p>
  </aside>`;
}

function recipePhotoPath(name) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  return 'recipe-photos/' + slug + '.webp';
}

let recipeCollection='dv';

function renderRecipes(main) {
  const card=document.createElement('section');
  card.innerHTML=`<h3>Recipe collections</h3><div class="section-actions" aria-label="Recipe collections">
    <button type="button" class="collection-dv">DV Kitchen</button>
    <button type="button" class="collection-protein">High Protein</button>
    <button type="button" class="collection-low-carb">Low Carb</button>
    <button type="button" class="collection-plants">Vegetarian &amp; Vegan</button>
    <button type="button" class="collection-keto">Keto</button>
    <button type="button" class="collection-asian">Asian-Inspired</button></div>
    <div class="grid"><label>Search recipes<input type="search" class="recipe-search" placeholder="Try tuna or rice"></label>
    <label>Meal type<select class="recipe-filter"><option value="">All meals</option>${['Breakfast','Lunch','Dinner','Snack'].map(meal=>`<option>${meal}</option>`).join('')}</select></label></div>
    <p class="recipe-count" role="status"></p><div class="recipe-results"></div>
    <p class="recipe-photo-note"><small>Recipe photos are AI-generated.</small></p>
    <p class="macro-note"><small>Values are estimates per serving. Carbs are total carbs. Brands, portions and optional ingredients affect the totals. <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener noreferrer">USDA FoodData Central</a></small></p>
    <p><a href="https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures" target="_blank" rel="noopener noreferrer">Safe cooking temperatures</a></p>`;
  const search=card.querySelector('.recipe-search'),filter=card.querySelector('.recipe-filter');
  const results=card.querySelector('.recipe-results'),count=card.querySelector('.recipe-count');
  const collectionButtons={
    dv:card.querySelector('.collection-dv'),protein:card.querySelector('.collection-protein'),
    lowCarb:card.querySelector('.collection-low-carb'),plants:card.querySelector('.collection-plants'),keto:card.querySelector('.collection-keto'),
    asian:card.querySelector('.collection-asian')
  };
  const allRecipes=Object.entries(recipeCollections).flatMap(([collection,items])=>items.map(recipe=>({collection,recipe})));
  function selectCollection(name) {
    recipeCollection=name;
    search.value='';
    filter.value='';
    update();
  }
  for(const [name,button] of Object.entries(collectionButtons))button.onclick=()=>selectCollection(name);
  function update() {
    for(const [name,button] of Object.entries(collectionButtons)){
      const isActive=recipeCollection===name;
      button.classList?.toggle('secondary',!isActive);
      button.setAttribute('aria-pressed',String(isActive));
    }
    const query=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches=allRecipes.map((item,index)=>({...item,index})).filter(({collection,recipe:[name,meal,,,ingredients,,diet]})=>
      collection===recipeCollection&&(!filter.value||meal===filter.value)&&query.every(term=>[name,diet,...ingredients].join(' ').toLowerCase().includes(term)));
    count.textContent=`${matches.length} ${matches.length===1?'recipe':'recipes'}`;
    results.innerHTML=matches.map(({recipe:[name,meal,serves,minutes,ingredients,steps,diet],index})=>`
      <details class="record-panel"><summary class="recipe-summary">
        <img class="recipe-photo" src="${recipePhotoPath(name)}" alt="" width="440" height="440" loading="lazy" decoding="async">
        <span>${esc(name)}</span></summary>
        <p><small>${esc(meal)}${diet?' · '+esc(diet):''} · Serves ${serves} · ${minutes} min active</small></p>
        ${renderRecipeMacros(name)}
        <h4>Ingredients</h4><ul>${ingredients.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>
        <h4>Directions</h4><ol>${steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
        ${renderRecipeSeasoning(name)}
        <div class="section-actions"><button type="button" data-grocery="${index}">Add ingredients to grocery list</button></div>
        <form data-recipe="${index}">${field('day','Meal-plan date',localDay(),'date','required')}
          <button class="secondary">Add to meal plan</button></form><p class="recipe-status" role="status"></p>
      </details>`).join('')||'<p>No recipes match those filters.</p>';
  }
  results.onclick=event=>{
    const button=event.target.closest('button[data-grocery]');
    if(!button)return;
    const items=allRecipes[Number(button.dataset.grocery)].recipe[4];
    const added=collectGroceries(items);
    if(added)save();
    const groceryList=$('tool-groceries')?.closest('section');
    if(groceryList && added)render();
    const restored=main.querySelector(`button[data-grocery="${button.dataset.grocery}"]`);
    if(restored){
      const detail=restored.closest('details');detail.open=true;
      detail.querySelector('.recipe-status').textContent=added?'Ingredients added to your grocery list.':'These ingredients are already on your grocery list.';
      restored.focus();
    }
  };
  results.onsubmit=event=>{
    const form=event.target.closest('form[data-recipe]');
    if(!form)return;
    event.preventDefault();
    const [name,meal]=allRecipes[Number(form.dataset.recipe)].recipe;
    const day=form.elements.namedItem('day').value;
    const status=form.closest('details').querySelector('.recipe-status');
    const plans=s.plans??=[];
    const text=`${meal}: ${name}`;
    if(plans.some(plan=>plan.day===day&&plan.text===text)){status.textContent='This recipe is already planned for that date.';return;}
    plans.push({day,text});
    save();
    status.textContent='Recipe added to your meal plan.';
  };
  search.oninput=filter.onchange=update;
  update();
  main.append(card);
}
