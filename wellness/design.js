const toolSections = {
  MealPlan:{heading:'Meals & Nutrition',parent:'Meals',label:'Meals',keys:['plans']},
  Kitchen:{heading:'DV Kitchen',parent:'Meals',label:'Nutrition',keys:['groceries']},
  Supplements:{heading:'Supplements',parent:'Meals',label:'Nutrition',keys:['supplements']},
  Workouts:{heading:'Track Progress',parent:'Progress',label:'Fitness',keys:['workouts']},
  Tools:{heading:'Daily plan, weekly review and journal',parent:'Today',label:'Today',keys:['plans','reviews','journal']}
};
const mainTabs = [
  ['Today','Home','⌂'],['Progress','Track','▥'],['Together','Community','◎'],
  ['Challenges','Challenges','♜'],['Me','Profile','♙']
];

function renderNavigation() {
  const current = tab==='Meals' || toolSections[tab]?.parent==='Meals' ? 'Today' : toolSections[tab]?.parent || tab;
  const nav = $('nav');
  nav.innerHTML = mainTabs.map(([key,label,icon]) =>
    `<button class="${key===current?'':'secondary'}" onclick="go('${key}')" ${key===current?'aria-current="page"':''}><span class="nav-icon" aria-hidden="true">${icon}</span><span>${label}</span></button>`).join('');
  const profile = $('profile-link');
  profile.innerHTML = avatarIcon(s.avatar);
  profile.hidden = false;
}

function caloriePercent(entries) {
  const target = num(s.goals.cal);
  return target ? Math.min(100,100 * sum(entries,'cal') / target) : 0;
}

function renderTodayPlan(main) {
  const section = document.createElement('section');
  const plans = (s.plans || []).filter(entry => entry.day===day);
  const latestReview = [...(s.reviews || [])].sort((a,b)=>b.day.localeCompare(a.day))[0];
  section.innerHTML = `<h3>Your daily plan</h3>${plans.map(plan=>`<p>${esc(plan.text)}</p>`).join('') || '<p>No plan saved for this date.</p>'}
    <h3>Weekly review</h3>${latestReview?`<p>${esc(latestReview.text)}</p>`:'<p>No review saved yet.</p>'}
    <button class="secondary" onclick="go('Tools')">Open plans, reviews and journal</button>`;
  main.append(section);
}

function renderHomeShortcuts() {
  const steps = s.steps.filter(entry=>entry.day===day).reduce((total,entry)=>total+num(entry.count),0);
  const workouts = (s.workouts || []).filter(entry=>entry.day===day).length;
  return `<div class="quick-grid"><button onclick="go('Tools')">My Plan</button>
    <button onclick="go('Progress')">Track</button><button onclick="go('Meals')">Meals</button>
    <button onclick="go('Together')">Tribes</button></div>
    <section class="focus-card"><h3>Today’s Focus</h3><p>Move · Fuel · Hydrate · Reset</p><button class="secondary" onclick="go('Coach')">Open Atlas</button></section>
    <div class="metric-grid">
      <div><b class="metric-ring progress-teal">${steps.toLocaleString()}</b><small>Steps</small></div>
      <div><b class="metric-ring progress-cyan">${num(s.goals.cal)?caloriePercent(s.foods.filter(entry=>entry.day===day)).toFixed(0)+'%':'—'}</b><small>Nutrition goal</small></div>
      <div><b class="metric-ring progress-violet">${workouts}</b><small>Workouts logged</small></div>
    </div>`;
}

const avatarChoices = {
  lotus:{label:'Lotus',symbol:'✿'},
  crown:{label:'Crown',symbol:'♛'},
  star:{label:'Star',symbol:'★'},
  heart:{label:'Heart',symbol:'♥'},
  moon:{label:'Moon',symbol:'☾'},
  lightning:{label:'Lightning',symbol:'ϟ'}
};

function avatarIcon(value) {
  const avatar = Object.hasOwn(avatarChoices,value) ? avatarChoices[value] : avatarChoices.lotus;
  return `<span aria-hidden="true">${avatar.symbol}</span>`;
}

function appearanceFields() {
  return `<label>Header avatar<select name="avatar">
    ${Object.entries(avatarChoices).map(([id,avatar])=>`<option value="${id}" ${s.avatar===id?'selected':''}>${avatar.symbol} ${avatar.label}</option>`).join('')}
    </select></label><label>Layout density<select name="density">
    <option value="comfortable" ${s.density==='comfortable'?'selected':''}>Comfortable</option>
    <option value="compact" ${s.density==='compact'?'selected':''}>Compact</option>
    </select></label>`;
}

function applyAppearance() {
  const root=document.documentElement;
  root.dataset.theme=['light','dark','contrast'].includes(s.theme)?s.theme:'dark';
  root.dataset.density=s.density==='compact'?'compact':'comfortable';
}

function segmented(items,current,label) {
  return `<nav class="segmented" aria-label="${label}">${items.map(([key,name])=>
    `<button type="button" class="${key===current?'':'secondary'}" aria-pressed="${key===current}" onclick="go('${key}')">${name}</button>`).join('')}</nav>`;
}
function mealNavigation(current) {
  return segmented([['MealPlan','Meal Plan'],['Kitchen','Recipes'],['Meals','My Meals'],['Supplements','Supplements']],current,'Meal views');
}
function trackNavigation(current) {
  return segmented([['Workouts','Workout'],['Progress','Weight & steps']],current,'Track views');
}
function mealRows() {
  const meals=['Breakfast','Lunch','Dinner','Snacks'];
  return '<h3>Today’s Meals</h3>' + meals.map((meal,i)=>{
    const entries=s.foods.map((row,index)=>({row,index})).filter(({row})=>row.day===day&&row.meal===meal);
    if(!entries.length)return `<div class="meal-row"><span class="meal-tile" aria-hidden="true">${['☀','◐','☾','✦'][i]}</span><div><strong>${meal}</strong><small>No meal logged</small></div></div>`;
    return entries.map(({row,index})=>`<article class="meal-row"><span class="meal-tile" aria-hidden="true">${['☀','◐','☾','✦'][i]}</span>
      <div><strong>${meal}</strong><span>${esc(row.name)}</span><small>${fmt(row.cal)} cal</small></div>
      <button type="button" class="secondary row-edit" aria-label="Edit ${esc(row.name)}" onclick="editFood(${index})">✎</button>
      <button type="button" class="secondary row-edit" aria-label="Delete ${esc(row.name)}" onclick="remove('foods',${index})">×</button></article>`).join('');
  }).join('');
}
function openFoodEditor() {
  const editor=$('food-editor');
  if(!editor)return;
  editor.open=true;
  editor.scrollIntoView({block:'nearest'});
}
function openProfilePanel(id) {
  const panel=$(id);
  if(panel.tagName==='DETAILS')panel.open=true;
  panel.scrollIntoView({block:'start'});
}
function profileMenu() {
  return `<section class="profile-summary"><span class="profile-avatar">${avatarIcon(s.avatar)}</span><h3 id="profile-display-name">My wellness profile</h3></section>
    <div class="profile-menu">
      <button class="secondary" onclick="go('Progress')"><b>My Records</b><small>Workouts, weight and steps</small></button>
      <button class="secondary" onclick="openProfilePanel('data-panel')"><b>Backups</b><small>Export and import your records</small></button>
      <button class="secondary" onclick="openProfilePanel('cloud-profile')"><b>Settings &amp; Security</b><small>Account profile and passkeys</small></button>
      <button class="secondary" onclick="openProfilePanel('appearance-panel')"><b>My Goals &amp; Appearance</b><small>Targets, colors and avatar</small></button>
    </div>`;
}
