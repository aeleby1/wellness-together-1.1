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

function renderHomeOverview(entries) {
  const logged = sum(entries,'cal');
  const goal = num(s.goals.cal);
  const steps = sum(s.steps.filter(entry=>entry.day===day),'count');
  const workouts = (s.workouts || []).filter(entry=>entry.day===day).length;
  const date = new Date(day+'T12:00:00');
  const dateLabel = Number.isNaN(date.getTime()) ? 'Diary' : date.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
  const remaining = Math.round(goal-logged);
  const caption = !goal ? 'Set a calorie target in Profile to see progress.' : remaining >= 0 ? remaining.toLocaleString()+' calories remaining' : Math.abs(remaining).toLocaleString()+' calories over target';
  return `<section class="home-overview"><div><p class="overview-date">${esc(dateLabel)}</p><h2>Today</h2><p class="overview-caption">${caption}</p></div>
    <div class="overview-ring" style="--progress:${caloriePercent(entries)}%" aria-label="${Math.round(logged)} calories logged"><div><b>${Math.round(logged).toLocaleString()}</b><small>cal logged</small></div></div></section>
    <div class="home-actions"><button onclick="go('Meals');openFoodEditor()">Add meal</button><button class="secondary" onclick="go('Meals');$('barcode').focus()">Scan food</button>
    <button class="secondary" onclick="go('Workouts')">Log workout</button><button class="secondary" onclick="go('Kitchen')">Find recipes</button></div>
    <div class="home-details"><section><strong>${steps.toLocaleString()}</strong><small>Steps logged</small></section>
    <section><strong>${fmt(sum(entries,'p'))} g</strong><small>Protein logged</small></section>
    <section><strong>${workouts}</strong><small>Workouts logged</small></section></div>
    <section class="focus-card"><div><h3>Today’s focus</h3><p>Review your plan and check in with Atlas.</p></div><button class="secondary" onclick="go('Tools')">My plan</button><button class="secondary" onclick="go('Coach')">Atlas</button></section>`;
}

function avatarIcon(value) {
  return avatarArtwork(value);
}

const appearanceFinishes = {solid:'Solid', brushed:'Brushed metal', chrome:'Polished chrome', gold:'Champagne gold', copper:'Burnished copper'};
const appearanceDensities = {comfortable:'Comfortable', compact:'Compact', spacious:'Spacious'};
const hexColor = value => /^#[a-f0-9]{6}$/i.test(value || '') ? value : '';

function appearanceFields() {
  const appearance = s.appearance || {};
  const customColor = (key, label, fallback) => `<div class="appearance-color">
    <label><input type="checkbox" name="${key}Enabled" value="on" ${hexColor(appearance[key])?'checked':''}> Custom ${label.toLowerCase()}</label>
    <label>${label} color<input type="color" name="${key}Color" value="${hexColor(appearance[key]) || fallback}"
      oninput="this.form.elements.${key}Enabled.checked=true"></label></div>`;
  return `<button type="button" class="secondary" onclick="openAvatarPicker(this)">Change header avatar</button>
    <div class="appearance-colors">${customColor('background','Background',s.theme==='light'?'#f0f1f3':'#0b0d10')}
      ${customColor('button','Button',hexColor(s.accent)||'#727985')}
      <div class="appearance-color">${field('accent','Accent color',hexColor(s.accent)||'#727985','color')}</div></div>
    <div class="grid"><label>Layout density<select name="density">
      ${Object.entries(appearanceDensities).map(([key,label])=>`<option value="${key}" ${s.density===key?'selected':''}>${label}</option>`).join('')}
    </select></label><label>Metallic finish<select name="finish">
      ${Object.entries(appearanceFinishes).map(([key,label])=>`<option value="${key}" ${appearance.finish===key?'selected':''}>${label}</option>`).join('')}
    </select></label></div>
    <label>Panel opacity <output for="appearance-opacity">${appearanceOpacity(appearance.opacity)}%</output>
      <input id="appearance-opacity" name="opacity" type="range" min="35" max="100" value="${appearanceOpacity(appearance.opacity)}"
        oninput="this.previousElementSibling.value=this.value+'%'"></label>`;
}

function appearanceOpacity(value) {
  const percent = Number(value);
  return value != null && Number.isFinite(percent) ? Math.max(35,Math.min(100,Math.round(percent))) : 100;
}

function appearanceFromSettings(values) {
  return {
    background: values.backgroundEnabled ? hexColor(values.backgroundColor) : '',
    button: values.buttonEnabled ? hexColor(values.buttonColor) : '',
    finish: Object.hasOwn(appearanceFinishes,values.finish) ? values.finish : 'solid',
    opacity: appearanceOpacity(values.opacity)
  };
}

function contrastingInk(color) {
  const [red,green,blue] = color.slice(1).match(/../g).map(hex => {
    const channel = parseInt(hex,16) / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return .2126 * red + .7152 * green + .0722 * blue > .179 ? '#000' : '#fff';
}

function applyAppearance() {
  const root=document.documentElement;
  const appearance=s.appearance || {};
  const finish=Object.hasOwn(appearanceFinishes,appearance.finish)?appearance.finish:'solid';
  const button=hexColor(appearance.button) || hexColor(s.accent) || '#727985';
  root.dataset.theme=['light','dark','contrast'].includes(s.theme)?s.theme:'dark';
  root.dataset.density=Object.hasOwn(appearanceDensities,s.density)?s.density:'comfortable';
  root.dataset.finish=finish;
  root.style.setProperty('--custom-background',hexColor(appearance.background));
  root.style.setProperty('--button-color',button);
  root.style.setProperty('--button-ink',contrastingInk(button));
  root.style.setProperty('--panel-opacity',appearanceOpacity(appearance.opacity)+'%');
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
