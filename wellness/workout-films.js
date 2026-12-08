const filmedWorkoutIds = Object.freeze({
  "Wall push-up": 'FvW1J5J2wOk',
  "Incline push-up": '0JUrOH--Kdk',
  "Push-up": 'WDIpL0pjun0',
  "Dumbbell floor press": 'TvPviMnKg6s',
  "Dumbbell bench press": 'pKZMNVbfUzQ',
  "Supported dumbbell row": 'DmUX88nWClo',
  "Seated shoulder press": 'TsduLWuhlFM',
  "Lateral raise": 'vXkm-7qLjYc',
  "Biceps curl": 'XE_pHwbst04',
  "Band pull-apart": 'kZNeqj-wtE0',
  "Seated band row": 'PKZW3s3G_Y0',
  "Lat pulldown": '43hWj8mfYGY',
  "Cable triceps pressdown": 'HPml_9x5o94',
  "Machine chest press": 'KWlt7mmzuW8',
  "Sit-to-stand": '3rURYQYkoQs',
  "Bodyweight squat": 'P-yaD24bUE8',
  "Supported reverse lunge": 'gWuZrnxtKDs',
  "Step-up": 'vOiHvzj5XhA',
  "Glute bridge": 'wPM8icPu6H8',
  "Standing calf raise": '4rgR6KtyHzI',
  "Goblet squat": '6mf0oa2GGUc',
  "Dumbbell Romanian deadlift": 'QFbZevA7dps',
  "Lateral band walk": 'PyReSJALJYY',
  "Leg press": 'cDGOn-yfKJA',
  "Seated hamstring curl": 'iTbE-VJDGQc',
  "Leg extension": 'Cy9TJ_jhEBs',
  "Dead bug": '-gRN_JyVTLY',
  "Bird dog": 'ZdAHe9_HeEw',
  "Forearm plank": '3QZlgJ40LfU',
  "Side plank from knees": 'TeCeDG_ClI8',
  "Pallof press": 'Y0e2w0aKOXw',
  "Suitcase carry": 'CtrXZ8rGR8E',
  "Walking": 'gNOLixLh2VM',
  "March in place": 'kAPtB-SRIrU',
  "Low-impact step jack": 'mi_p92LXV0g',
  "Stationary bike": 'NwwDBARCGgo',
  "Treadmill walk": 'tBNqEwcvYjU',
  "Elliptical": 'sHMemwz_HPU',
  "Rowing ergometer": '4zWu1yuJ0_g',
  "Farmer carry": '0yBREGEACfU',
  "Dumbbell squat to press": '1dcQR0wNTYI',
  "Sled push": 'MS8TcPOqJXs',
  "Ski ergometer": 'B0lIgT5PHc8',
  "Bench burpee step-back": 'Rh8tzBx8Lhc',
  "Ankle rocks": 'w5JB2sqEca0',
  "Open-book rotation": 'pn4ODI8ZRpk',
  "Cat-cow": 'y_cKHKi9UaM',
  "Wall calf stretch": 'l4Me2fEXPd0',
  "Shoulder wall slide": 'DtKuTRtU77Y',
  "Seated hip rotation": 'yyV3kXPlva0',
  "Incline dumbbell press": 'oZVCBM9f8Eo',
  "Bent-over reverse fly": '1s0W0ig2L1k',
  "Hammer curl": 'B4RznoFvTl4',
  "Overhead triceps extension": '9wxRhONFsRA',
  "Band face pull": 'XLkxObMukmA',
  "Barbell back squat": '-bJIpOq-LWk',
  "Split squat": 'rlvpaDkc76g',
  "Single-leg glute bridge": '_K_di6h2-Wg',
  "Dumbbell sumo deadlift": 'CrHQYx1yL5A',
  "Standing band hip abduction": 'WMV4kdFBkns',
  "Low-to-high cable chop": '8OZImYISmSg',
  "Hollow body hold": '-KiH891ssmc',
  "Reverse crunch": 'XY8KzdDcMFg',
  "Jump-rope basic bounce": '6Jb-DJSNUfA',
  "Two-hand kettlebell swing": 'VlyWtxtAN_Y',
  "Mountain climber": 'hq_0YlyfqGM',
  "90/90 hip switch": 'CVVg8haOYlQ',
  "Half-kneeling hip flexor stretch": 'F55tzqJggAY',
  "Foam roller thoracic extension": 'Ght-EIgkw1E',
  "Seated figure-four stretch": 'keJhg0TftfU'
});

function filmedDemoButton(name, label = 'Play filmed demo') {
  const id = filmedWorkoutIds[name];
  return `<button class="secondary filmed-demo-button" type="button" data-film="${id}" data-film-name="${esc(name)}" aria-label="Play filmed demo for ${esc(name)}">${label}</button>`;
}

function bindFilmedDemos(library) {
  let player;
  const closePlayer = (restoreFocus = false) => {
    if (!player) return;
    const {button, container} = player;
    player = undefined;
    container.replaceChildren();
    if (restoreFocus && button.getClientRects().length) button.focus();
  };
  library.addEventListener('click', event => {
    const button = event.target.closest('[data-film]');
    if (!button) return;
    const {film: id, filmName: name} = button.dataset;
    if (!/^[\w-]{11}$/.test(id)) return;
    const container = button.closest('details').querySelector('[data-player]');
    closePlayer();
    const frame = document.createElement('iframe');
    frame.className = 'filmed-demo-frame';
    frame.title = 'Filmed demonstration: ' + name;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    const source = document.createElement('a');
    source.href = 'https://www.youtube.com/watch?v=' + id;
    source.textContent = 'Watch on YouTube';
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'secondary';
    close.textContent = 'Close video';
    close.onclick = () => closePlayer(true);
    const actions = document.createElement('div');
    actions.className = 'filmed-demo-actions';
    actions.append(close, source);
    container.replaceChildren(frame, actions);
    player = {button, container};
    frame.focus();
    container.scrollIntoView({block:'nearest'});
  });
  library.addEventListener('toggle', event => {
    if (!event.target.open && player && event.target.contains(player.container)) closePlayer();
  }, true);
}
