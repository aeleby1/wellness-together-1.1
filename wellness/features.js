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
  const view = toolSections[tab];
  const navigation=tab==='Workouts'?trackNavigation(tab):['Kitchen','MealPlan','Supplements'].includes(tab)?mealNavigation(tab):'';
  main.innerHTML = `<h2 class="screen-title">${view.heading}</h2>${navigation || `<button class="secondary" onclick="go('${view.parent}')">Back to ${view.label}</button>`}`;
  if(tab==='Kitchen')renderRecipes(main);
  if(tab==='Workouts')renderWorkoutLibrary(main);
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
  ['Mobility','Bodyweight','Seated hip rotation','Sit tall and rotate your thigh gently inward and outward without forcing it.']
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
    <p><small>${esc(gear)}</small></p><ol>${moves.map(move=>`<li>${esc(move)}</li>`).join('')}</ol>
    <button type="button" data-routine="${index}">Use this routine</button></details>`).join('');
  routines.onclick=event=>{
    const button=event.target.closest('button[data-routine]');
    if(!button)return;
    const [name,,moves]=workoutRoutines[Number(button.dataset.routine)];
    const timed=exercise=>['Cardio','Conditioning','Mobility'].includes(exerciseCatalog.find(row=>row[2]===exercise)?.[0]);
    fillWorkoutDraft(name,moves.map(move=>move+(timed(move)?' — time or distance: ___':' — sets × reps: ___')));
  };
  results.onclick=event=>{
    const button=event.target.closest('button[data-exercise]');
    if(!button)return;
    const [category,,name]=exerciseCatalog[Number(button.dataset.exercise)];
    const detail=['Cardio','Conditioning','Mobility'].includes(category)?'Time or distance: ___':'Sets × reps: ___';
    fillWorkoutDraft(name,[detail]);
  };
  const update=()=>{
    const terms=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const matches=exerciseCatalog.map((row,index)=>({row,index})).filter(({row:[category,gear,name,cue]})=>
      (!type.value||type.value===category)&&(!equipment.value||equipment.value===gear)&&
      terms.every(term=>`${category} ${gear} ${name} ${cue}`.toLowerCase().includes(term)));
    count.textContent=`${matches.length} ${matches.length===1?'exercise':'exercises'}`;
    results.innerHTML=matches.map(({row:[category,gear,name,cue],index})=>`<details class="record-panel">
      <summary>${esc(name)}</summary><p><small>${esc(category)} · ${esc(gear)}</small></p><p>${esc(cue)}</p>
      <button type="button" data-exercise="${index}">Add to workout draft</button></details>`).join('')||
      '<p>Try a different search or filter.</p>';
  };
  search.oninput=type.onchange=equipment.onchange=update;
  update();
  main.append(section);
}

function fillWorkoutDraft(title,lines) {
  const form=$('tool-workouts');
  const input=form.elements.namedItem('text');
  const text=[title,...lines].join('\n');
  input.value=[input.value.trim(),text].filter(Boolean).join('\n\n');
  input.focus();
  form.scrollIntoView({block:'start'});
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
    ['2 boneless skinless chicken thighs','2 cups shredded cabbage','1 carrot, grated','1 tbsp lime juice','2 tsp olive oil, divided','1/2 tsp ground allspice','1/2 tsp dried thyme','1/4 tsp garlic powder','Pinch of cayenne, optional'],
    ['Mix the allspice, thyme, garlic powder and cayenne with 1 tsp oil. Rub the mixture over the chicken.','Heat the remaining oil in a skillet over medium heat and cook the chicken on both sides until it reaches 165°F.','Toss the cabbage and carrot with lime juice and serve alongside the chicken.']],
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

function renderRecipes(main) {
  const card=document.createElement('section');
  card.innerHTML=`<h3>DV Kitchen recipes</h3>
    <div class="grid"><label>Search recipes<input type="search" class="recipe-search" placeholder="Try tuna or rice"></label>
    <label>Meal type<select class="recipe-filter"><option value="">All meals</option>${['Breakfast','Lunch','Dinner','Snack'].map(meal=>`<option>${meal}</option>`).join('')}</select></label></div>
    <p class="recipe-count" role="status"></p><div class="recipe-results"></div>
    <p><a href="https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures" target="_blank" rel="noopener noreferrer">Safe cooking temperatures</a></p>`;
  const search=card.querySelector('.recipe-search'),filter=card.querySelector('.recipe-filter');
  const results=card.querySelector('.recipe-results'),count=card.querySelector('.recipe-count');
  function update() {
    const query=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches=recipes.map((recipe,index)=>({recipe,index})).filter(({recipe:[name,meal,,,ingredients]})=>
      (!filter.value||meal===filter.value)&&query.every(term=>[name,...ingredients].join(' ').toLowerCase().includes(term)));
    count.textContent=`${matches.length} ${matches.length===1?'recipe':'recipes'}`;
    results.innerHTML=matches.map(({recipe:[name,meal,serves,minutes,ingredients,steps],index})=>`
      <details class="record-panel"><summary>${esc(name)}</summary>
        <p><small>${esc(meal)} · Serves ${serves} · ${minutes} min active</small></p>
        <h4>Ingredients</h4><ul>${ingredients.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>
        <h4>Directions</h4><ol>${steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
        <div class="section-actions"><button type="button" data-grocery="${index}">Add ingredients to grocery list</button></div>
        <form data-recipe="${index}">${field('day','Meal-plan date',localDay(),'date','required')}
          <button class="secondary">Add to meal plan</button></form><p class="recipe-status" role="status"></p>
      </details>`).join('')||'<p>No recipes match those filters.</p>';
  }
  results.onclick=event=>{
    const button=event.target.closest('button[data-grocery]');
    if(!button)return;
    const items=recipes[Number(button.dataset.grocery)][4];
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
    const [name,meal]=recipes[Number(form.dataset.recipe)];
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
