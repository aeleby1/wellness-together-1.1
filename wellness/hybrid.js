function coachView(m,a){let c=s.coach||{name:'Atlas',style:'Supportive'},steps=sum(s.steps.filter(x=>x.day===day),'count');m.innerHTML=`<h2>${esc(c.name)} — wellness coach</h2><section><form id="coachprefs">${field('name','Coach name',c.name,'text','required maxlength="40"')}<label>Style<select name="style">${['Supportive','Direct','Educational'].map(v=>`<option ${v===c.style?'selected':''}>${v}</option>`).join('')}</select></label><button>Save coach</button></form></section><section><h3>Daily reflection · ${esc(day)}</h3><p>${c.style==='Direct'?'Review your records.':c.style==='Educational'?'Tracking can reveal patterns over time.':'Every small step counts.'}</p><p>${a.length?`${a.length} foods logged; ${fmt(sum(a,'cal'))} calories recorded.`:'No foods logged for this date. Log a meal when convenient.'}</p>${[['p','Protein'],['c','Carbohydrates'],['f','Fat']].map(([k,l])=>`<p>${l}: ${fmt(sum(a,k))} g logged${s.goals[k]?`; selected target ${s.goals[k]} g`:''}.</p>`).join('')}<p>${steps.toLocaleString()} steps recorded. Rest and comfortable movement both matter.</p><p>Meal idea: combine a protein, a grain or other starch, and vegetables you enjoy. Adapt to allergies and preferences.</p><p>Check-ins recorded in the last seven days: ${s.checks.filter(x=>{let d=new Date();d.setDate(d.getDate()-6);return x.day>=d.toISOString().slice(0,10)&&x.day<=localDay()}).length}.</p></section><section><h3>Optional AI conversation</h3><p>General wellness education only. Do not enter personal health information. Your question is sent to the configured AI provider; diary data is not sent.</p><form id="askcoach"><label>Question<textarea name="question" maxlength="500" required></textarea></label><label><input style="width:auto;min-height:auto" type="checkbox" required> I agree to send this question to the external provider.</label><button>Ask AI</button></form><p id="aianswer" role="status"></p></section>`;bind('coachprefs',x=>s.coach=x);$('askcoach').onsubmit=async e=>{e.preventDefault();let out=$('aianswer');out.textContent='Connecting…';try{let r=await fetch('/api/coach',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session?.access_token||'')},body:JSON.stringify({question:e.target.question.value})});let j=await r.json();if(!r.ok)throw Error(j.error||'Unavailable');out.textContent=j.answer}catch(e){out.textContent='Optional AI unavailable. The free daily coach above still works. '+e.message}}}
let session=null;const cfg=()=>window.WELLNESS_CONFIG||{};async function request(path,method='GET',body,auth=true,prefer='return=representation',retried=false){let {url,anonKey}=cfg();if(!url||!anonKey)throw Error('Cloud setup required');let r=await fetch(url.replace(/\/$/,'')+path,{method,headers:{apikey:anonKey,Authorization:'Bearer '+(auth&&session?session.access_token:anonKey),'Content-Type':'application/json',Prefer:prefer},...(body===undefined?{}:{body:JSON.stringify(body)})});if(r.status===401&&auth&&session?.refresh_token&&!retried){await refreshSession();return request(path,method,body,auth,prefer,true)}let j=await r.json().catch(()=>null);if(!r.ok)throw Error(j?.message||j?.msg||j?.error_description||'Request failed');return j}const rpc=(n,b)=>request('/rest/v1/rpc/'+n,'POST',b);function socialView(m){ const el=document.createElement('section'); el.innerHTML='<h3>Friends and partner goals</h3><p id="socialstatus" role="status"></p><div id="cloudcontent"></div>'; m.append(el); loadSocial() }
async function loadSocial(){const content=$('cloudcontent');const account=session?.user.id;try{let [d,code]=await Promise.all([rpc('social_snapshot',{}),rpc('wt_my_friend_code',{})]);if(!content||content!==$('cloudcontent')||account!==session?.user.id)return;let id=session.user.id;$('socialstatus').textContent='Signed in';$('cloudcontent').innerHTML=`<form id="myfriendcode"><label>Your friend code<input name="code" value="${esc(code)}" required minlength="6" maxlength="10" pattern="[A-Za-z0-9]{6,10}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button type="button" class="secondary" id="copyfriendcode">Copy code</button> <button>Save new code</button><p><small>Use 6–10 letters or numbers. Changing the code leaves your friends and goals in place.</small></p></form><form id="friendform"><label>Their friend code<input name="friend" required minlength="6" maxlength="10" pattern="[A-Za-z0-9]{6,10}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button>Send friend request</button></form><p id="friendcodestatus" role="status"></p><h3>Friends</h3>${d.friends.map(f=>`<p>${esc(f.sender===id?f.receiver:f.sender)} · ${esc(f.status)} ${f.receiver===id&&f.status==='pending'?`<button onclick="socialAction('accept_friend',{friend_id:'${esc(f.id)}'})">Accept</button>`:''} <button onclick="socialAction('remove_friend',{friend_id:'${esc(f.id)}'})">Remove</button></p>`).join('')}<form id="goalform"><label>Accepted friend<select name="partner" required>${d.friends.filter(f=>f.status==='accepted').map(f=>`<option>${esc(f.sender===id?f.receiver:f.sender)}</option>`).join('')}</select></label>${field('title','Goal name','','text','required maxlength="100"')}<label>Type<select name="kind"><option value="steps">Steps</option><option value="weight">Weight change (lb)</option></select></label>${field('target','Combined target','','number','required min="0.01"')}${field('start','Start date',localDay(),'date','required')}${field('end','End date',localDay(),'date','required')}<button>Create private goal</button></form>${d.goals.map(g=>{let entries=d.entries.filter(x=>x.goal_id===g.id),total=entries.reduce((t,x)=>t+Number(x.amount),0);return `<details class="record-panel activity-card"><summary><strong>${esc(g.title)}</strong><span>Friends</span></summary><p>${esc(g.start_date)} – ${esc(g.end_date)} · ${esc(g.kind)}</p><p>${fmt(total)} / ${esc(g.target)} combined</p><form onsubmit="event.preventDefault();socialAction('post_progress',{goal:'${g.id}',amount:Number(this.amount.value),entry_day:this.day.value})"><label>Date<input type="date" name="day" value="${localDay()}" required></label><label>${g.kind==='steps'?'Steps that day':'Weight change since previous entry (loss positive, gain negative)'}<input type="number" name="amount" step="any" required></label><button>Share check-in</button></form>${entries.map(x=>`<p>${x.author===id?'You':'Partner'} · ${esc(x.entry_day)} · ${esc(x.amount)}</p>`).join('')}<h4>Comments</h4>${d.comments.filter(x=>x.goal_id===g.id).map(x=>`<p>${x.author===id?'You':'Partner'}: ${esc(x.body)}</p>`).join('')}<form onsubmit="event.preventDefault();socialAction('post_comment',{goal:'${g.id}',message:this.message.value})"><label>Comment<textarea name="message" maxlength="1000" required></textarea></label><button>Post</button></form><button class="secondary" onclick="if(confirm('Remove shared goal and its records for both members?'))socialAction('delete_goal',{goal:'${g.id}'})">Remove goal</button></details>`}).join('')}`;bindFriendCodes(code);$('goalform').onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));socialAction('create_goal',{...data,target:Number(data.target)})}}catch(e){if(content===$('cloudcontent')&&$('socialstatus'))$('socialstatus').textContent=e.message}}async function socialAction(n,b){try{await rpc(n,b);await loadSocial()}catch(e){if($('socialstatus'))$('socialstatus').textContent=e.message}}

function bindFriendCodes(initialCode) {
  const myForm = $('myfriendcode'), friendForm = $('friendform'), status = $('friendcodestatus');
  let currentCode = initialCode;
  $('copyfriendcode').onclick = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      status.textContent = 'Friend code copied.';
    } catch {
      const field = myForm.elements.namedItem('code');
      field.value = currentCode;
      field.select();
      status.textContent = 'Select and copy the highlighted friend code.';
    }
  };
  myForm.onsubmit = async event => {
    event.preventDefault();
    const field = myForm.elements.namedItem('code');
    const nextCode = field.value.trim().toUpperCase();
    const button = myForm.querySelector('button:not([type=button])');
    button.disabled = true;
    try {
      currentCode = await rpc('wt_set_friend_code',{p_code:nextCode});
      field.value = currentCode;
      status.textContent = 'Friend code saved.';
    } catch(error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  };
  friendForm.onsubmit = async event => {
    event.preventDefault();
    const field = friendForm.elements.namedItem('friend');
    const button = friendForm.querySelector('button');
    button.disabled = true;
    try {
      const result = await rpc('wt_send_friend_code',{p_code:field.value.trim()});
      if (result === 'sent') {
        await loadSocial();
        if ($('friendcodestatus')) $('friendcodestatus').textContent = 'Friend request sent.';
      } else {
        status.textContent = {
          unavailable:'This friend code could not be used. Check it with your friend.',
          already_exists:'A request or friendship already exists.',
          rate_limited:'Too many attempts. Try again in a minute.'
        }[result] || 'Could not send the friend request.';
      }
    } catch(error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  };
}
