const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const PHASES = ['第一阶段 · 立论', '主席提问', '第二阶段 · 交锋', '第三阶段 · 内战', '第四阶段 · 结辩'];
const SIDE_NAME = { pro: '正方', con: '反方' };
const CROSS_NOTE = '质询方可打断，回答方只可作答不得反问。';
const CROSS_NOTE_TIMED = '只计问方时间，回答方不记时，质询方可打断，回答方只可作答不得反问。';
const RAID_NOTE = '奇袭环节 · 每方全场仅一次机会。';
const SEP = '<span class="sep"></span>';

const STAGES = [
  { phase: 0, side: 'pro', who: '正方一辩', act: '申论', time: 240 },
  { phase: 0, side: 'con', who: '反方任意辩手', act: '质询', target: '正方一辩', time: 150, note: CROSS_NOTE },
  { phase: 0, side: 'con', who: '反方一辩', act: '申论', time: 240 },
  { phase: 0, side: 'pro', who: '正方任意辩手', act: '质询', target: '反方一辩', time: 150, note: CROSS_NOTE },
  { phase: 1, side: 'chair', who: '主席', act: '提问', time: 120 },
  { phase: 2, side: 'con', who: '反方二辩', act: '申论', time: 120 },
  { phase: 2, side: 'pro', who: '正方二辩', act: '申论', time: 120 },
  { phase: 2, side: 'con', who: '反方任意辩手', act: '质询', target: '正方二辩', time: 150, note: CROSS_NOTE_TIMED },
  { phase: 2, side: 'pro', who: '正方任意辩手', act: '质询', target: '反方二辩', time: 150, note: CROSS_NOTE_TIMED },
  { phase: 2, side: 'con', who: '反方一辩', act: '小结', time: 150 },
  { phase: 2, side: 'pro', who: '正方一辩', act: '小结', time: 150 },
  { phase: 3, side: 'pro', who: '正方一辩', act: '对辩', target: '正方二辩', time: 90, duo: true },
  { phase: 3, side: 'con', who: '反方一辩', act: '对辩', target: '反方二辩', time: 90, duo: true },
  { phase: 4, side: 'con', who: '反方二辩', act: '结辩', time: 240 },
  { phase: 4, side: 'pro', who: '正方二辩', act: '结辩', time: 240 },
];

const DEFAULTS = {
  event: '北京大学未黛杯辩论赛',
  motionPro: '',
  motionCon: '',
  pro: '',
  con: '',
  raidTime: 90,
};
const STORE_KEY = 'debate-timer-settings';

const settings = loadSettings();

function loadSettings() {
  let stored;
  try {
    stored = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
  if (stored.event.includes('末黛')) {
    stored.event = stored.event.replaceAll('末黛', '未黛');
    localStorage.setItem(STORE_KEY, JSON.stringify(stored));
  }
  return stored;
}

function saveSettings() {
  localStorage.setItem(STORE_KEY, JSON.stringify(settings));
}

const fmt = (seconds) => {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/* ---------- 声音 ---------- */

let audio;
function audioCtx() {
  if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
  return audio;
}

function tone(freq, at, dur, vol = 0.25, type = 'sine') {
  const ctx = audioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime + at;
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

const warn30Clip = new Audio('assets/warn30.m4a');
const endClip = new Audio('assets/laughter.m4a');
[warn30Clip, endClip].forEach((clip) => { clip.preload = 'auto'; });

function playClip(clip) {
  clip.currentTime = 0;
  clip.play().catch(() => {});
}

const sfx = {
  warn30() { playClip(warn30Clip); },
  warn5() { [0, 0.35, 0.7].forEach((t) => tone(1318.5, t, 0.12, 0.2, 'triangle')); },
  tick() { tone(1318.5, 0, 0.12, 0.2, 'triangle'); },
  end() { playClip(endClip); },
};

/* ---------- 主页 ---------- */

const targetSide = (st) => (st.duo ? st.side : st.side === 'pro' ? 'con' : 'pro');
const timeLabel = (st) => (st.duo ? `${fmt(st.time)} ×2` : fmt(st.time));

function renderFlow() {
  $('#flowList').innerHTML = PHASES.map((phase, p) => {
    const rows = STAGES.map((st, i) => ({ st, i })).filter(({ st }) => st.phase === p)
      .map(({ st, i }) => {
        const tgt = st.target ? `<span class="tgt ${targetSide(st)}">${st.target}</span>` : '';
        return `<div class="row"><span class="idx">${String(i + 1).padStart(2, '0')}</span>
          <span class="name"><span class="who ${st.side}">${st.who}</span> ${st.act} ${tgt}</span>
          <span class="time">${timeLabel(st)}</span></div>`;
      }).join('');
    return `<div class="phase-block"><h3>${phase}</h3>${rows}</div>`;
  }).join('');
}

$('#setup').addEventListener('submit', (e) => {
  e.preventDefault();
  Object.assign(settings, {
    event: $('#inEvent').value.trim() || DEFAULTS.event,
    pro: $('#inPro').value.trim(),
    con: $('#inCon').value.trim(),
    motionPro: $('#inMotionPro').value.trim(),
    motionCon: $('#inMotionCon').value.trim(),
  });
  saveSettings();
  showTimer();
});

/* ---------- 视图切换 ---------- */

function showHome() {
  stopAll();
  closeQuick();
  $('#timer').hidden = true;
  $('#home').hidden = false;
  document.querySelector('.backdrop').classList.add('soft');
}

function showTimer() {
  $('#home').hidden = true;
  $('#timer').hidden = false;
  document.querySelector('.backdrop').classList.remove('soft');
  $('#eventName').textContent = settings.event;
  $('#proName').textContent = settings.pro;
  $('#conName').textContent = settings.con;
  $('#proMotion').textContent = settings.motionPro;
  $('#conMotion').textContent = settings.motionCon;
  raid = { pro: 1, con: 1 };
  goTo(-1);
  fitAll();
}

/* ---------- 环节与计时状态 ---------- */

let idx = -1;
let banks = [];
let rafId = null;
let raid = { pro: 1, con: 1 };
let raidStage = null;
let interrupted = null;

const currentStage = () => raidStage || STAGES[idx] || null;

function stageName(st) {
  return st.target ? `${st.who} · ${st.act} · ${st.target}` : `${st.who} ${st.act}`;
}

const shortName = (st, i) => (i === 0 ? st.who : st.target).replace(SIDE_NAME[st.side], '');

function textWidth(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().width;
}

function fitText(el, max) {
  el.style.fontSize = '';
  const width = textWidth(el);
  if (width > max) el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * max / width * 0.98}px`;
}

function unitPx() {
  return Math.min(window.innerWidth / 100, window.innerHeight * 0.017778);
}

function fitAll() {
  if ($('#timer').hidden) return;
  const max = unitPx() * 76;
  fitText($('#eventName'), max);
  fitText($('#stageTitle'), max);
  fitText($('#proMotion'), $('#proMotion').clientWidth);
  fitText($('#conMotion'), $('#conMotion').clientWidth);
}

const clockEls = [$('#clockL'), $('#clockR')];
const labelEls = [$('#duoLabelL'), $('#duoLabelR')];
const digitEls = clockEls.map((el) => [...el.querySelectorAll('.d')]);

function renderStage() {
  const st = currentStage();
  const stage = $('#stage');
  stage.classList.toggle('solo', !st);
  stage.classList.toggle('duo', !!st?.duo);
  stage.classList.toggle('pro', st?.side === 'pro');
  stage.classList.toggle('con', st?.side === 'con');
  clockEls[0].hidden = !st;
  clockEls[1].hidden = !st?.duo;
  labelEls.forEach((el, i) => {
    el.hidden = !st?.duo;
    if (st?.duo) el.textContent = i === 0 ? st.who : st.target;
  });
  if (!st) {
    $('#stageTitle').textContent = '开场';
    $('#stageNote').textContent = '';
  } else {
    $('#stageTitle').innerHTML = st.target
      ? `${st.who}${SEP}${st.act}${SEP}${st.target}`
      : `${st.who} ${st.act}`;
    $('#stageNote').textContent = st.note || '';
  }
  fitAll();
}

function renderClock(i, ms) {
  const secs = Math.ceil(ms / 1000);
  const [mm, ss] = fmt(secs).split(':');
  const str = mm + ss;
  digitEls[i].forEach((el, k) => { el.textContent = str[k]; });
  clockEls[i].classList.toggle('warn', secs <= 30);
  clockEls[i].classList.toggle('danger', secs <= 5);
}

const anyRunning = () => banks.some((b) => b.running);
const anyTimeLeft = () => banks.some((b) => b.remaining > 0);

function updateStartLabel() {
  $('#startLabel').textContent = anyRunning() ? '暂停计时(空格)'
    : !currentStage() ? '启动计时(空格)'
    : !anyTimeLeft() ? '时间已到'
    : banks.some((b) => b.remaining < b.total) ? '继续计时(空格)' : '启动计时(空格)';
}

function renderRunState() {
  const st = currentStage();
  updateStartLabel();
  $('#btnStart').disabled = !st || (!anyRunning() && !anyTimeLeft());
  $('#btnPause').disabled = !anyRunning();
  $('#btnSet').disabled = !st;
  $('#btnRaid').disabled = !!raidStage;
  $('#duoRow').hidden = !st?.duo;
  if (!st?.duo) return;
  banks.forEach((b, i) => {
    const btn = i === 0 ? $('#btnDuoL') : $('#btnDuoR');
    btn.disabled = !b.running && b.remaining <= 0;
    btn.querySelector('span').textContent = `${b.running ? '暂停' : '启动'}${shortName(st, i)}(${i === 0 ? '逗号' : '句号'})`;
  });
}

function makeBank(ms) {
  return { total: ms, remaining: ms, running: false, endAt: 0, lastSec: null, overTimer: null };
}

function stopAll() {
  banks.forEach((b) => { b.running = false; });
  cancelAnimationFrame(rafId);
  rafId = null;
}

function clearOver() {
  banks.forEach((b) => clearTimeout(b.overTimer));
  clockEls.forEach((el) => el.classList.remove('over'));
}

function loadStage() {
  const st = currentStage();
  const ms = st ? st.time * 1000 : 0;
  banks = !st ? [] : st.duo ? [makeBank(ms), makeBank(ms)] : [makeBank(ms)];
  banks.forEach((b, i) => renderClock(i, b.remaining));
  if ($('#quickDialog').open) renderQuick();
  renderStage();
  renderRunState();
}

function goTo(i) {
  stopAll();
  clearOver();
  raidStage = null;
  interrupted = null;
  idx = Math.max(-1, Math.min(STAGES.length - 1, i));
  loadStage();
}

function resetTimer() {
  if (!currentStage()) return;
  stopAll();
  clearOver();
  loadStage();
}

function startBank(i) {
  const b = banks[i];
  if (!b || b.running || b.remaining <= 0) return;
  banks.forEach((o, k) => { if (k !== i && o.running) pauseBank(k); });
  b.running = true;
  b.endAt = performance.now() + b.remaining;
  b.lastSec = Math.ceil(b.remaining / 1000);
  if (!rafId) rafId = requestAnimationFrame(tick);
  renderRunState();
}

function pauseBank(i) {
  const b = banks[i];
  if (!b || !b.running) return;
  b.remaining = Math.max(0, b.endAt - performance.now());
  b.running = false;
}

function toggleBank(i) {
  if (banks[i]?.running) pauseBank(i);
  else startBank(i);
  renderRunState();
}

function startTimer() {
  if (!currentStage() || anyRunning()) return;
  startBank(banks.findIndex((b) => b.remaining > 0));
}

function pauseTimer() {
  banks.forEach((_, i) => pauseBank(i));
  renderRunState();
}

function toggleTimer() {
  if (anyRunning()) pauseTimer();
  else startTimer();
}

function tick() {
  const now = performance.now();
  let active = false;
  let finished = false;
  banks.forEach((b, i) => {
    if (!b.running) return;
    const ms = Math.max(0, b.endAt - now);
    const secs = Math.ceil(ms / 1000);
    if (secs !== b.lastSec) {
      if (secs === 30) sfx.warn30();
      if (secs >= 1 && secs <= 5) sfx.tick();
      b.lastSec = secs;
    }
    b.remaining = ms;
    renderClock(i, ms);
    if (ms > 0) {
      active = true;
      return;
    }
    b.running = false;
    b.remaining = 0;
    finished = true;
    sfx.end();
    clockEls[i].classList.add('over');
    clearTimeout(b.overTimer);
    b.overTimer = setTimeout(() => clockEls[i].classList.remove('over'), 5000);
    toast('时间到');
  });
  rafId = active ? requestAnimationFrame(tick) : null;
  if (finished || !active) renderRunState();
}

/* ---------- 提示 ---------- */

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

/* ---------- 快速切换 ---------- */

function renderQuick() {
  let html = '';
  let phase = -1;
  STAGES.forEach((st, i) => {
    if (st.phase !== phase) {
      phase = st.phase;
      html += `<div class="q-phase">${PHASES[phase]}</div>`;
    }
    const tgt = st.target ? ` · ${st.act} · <span class="who ${targetSide(st)}">${st.target}</span>` : ` ${st.act}`;
    html += `<button class="q-item ${!raidStage && i === idx ? 'current' : ''}" data-i="${i}">
      <span class="idx">${i + 1}</span><span class="name"><span class="who ${st.side}">${st.who}</span>${tgt}</span>
      <span class="time">${timeLabel(st)}</span></button>`;
  });
  $('#quickList').innerHTML = html;
}

function toggleQuick(force) {
  const dlg = $('#quickDialog');
  const open = force === undefined ? !dlg.open : force;
  if (open) {
    renderQuick();
    dlg.showModal();
  } else if (dlg.open) {
    dlg.close();
  }
  $('#quickBtn').setAttribute('aria-expanded', String(open));
}

function closeQuick() {
  if ($('#quickDialog').open) toggleQuick(false);
}

$('#quickBtn').addEventListener('click', () => toggleQuick());
$('#quickList').addEventListener('click', (e) => {
  const item = e.target.closest('.q-item');
  if (!item) return;
  goTo(+item.dataset.i);
  toggleQuick(false);
});
$('#quickReset').addEventListener('click', () => {
  resetTimer();
  toggleQuick(false);
  toast('计时器已重置');
});
$('#quickClose').addEventListener('click', () => toggleQuick(false));

/* ---------- 按钮与全屏 ---------- */

$('#btnStart').addEventListener('click', startTimer);
$('#btnPause').addEventListener('click', pauseTimer);
$('#btnReset').addEventListener('click', resetTimer);
$('#btnPrev').addEventListener('click', () => {
  if (raidStage) {
    leaveRaid();
    return;
  }
  if (idx > -1) goTo(idx - 1);
  else toast('已是第一个环节');
});
$('#btnNext').addEventListener('click', () => {
  if (raidStage) {
    const finished = interrupted.banks.every((b) => b.remaining <= 0);
    leaveRaid();
    if (finished && idx < STAGES.length - 1) goTo(idx + 1);
    return;
  }
  if (idx < STAGES.length - 1) goTo(idx + 1);
  else toast('已是最后一个环节');
});
$('#btnDuoL').addEventListener('click', () => toggleBank(0));
$('#btnDuoR').addEventListener('click', () => toggleBank(1));
$('#btnS30').addEventListener('click', () => sfx.warn30());
$('#btnS5').addEventListener('click', () => sfx.warn5());
$('#btnEnd').addEventListener('click', () => sfx.end());

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}
$('#btnFull').addEventListener('click', toggleFullscreen);

$('#btnHome').addEventListener('click', showHome);

/* ---------- 奇袭 ---------- */

function enterRaid(side, seconds) {
  banks.forEach((_, i) => pauseBank(i));
  stopAll();
  clearOver();
  interrupted = { idx, banks: banks.map((b) => ({ ...b, overTimer: null })) };
  raidStage = { side, who: SIDE_NAME[side], act: '奇袭', time: seconds, note: RAID_NOTE };
  raid[side] -= 1;
  loadStage();
  toast(`${SIDE_NAME[side]}发起奇袭 · 时长 ${fmt(seconds)}`);
}

function leaveRaid() {
  const back = interrupted;
  raidStage = null;
  interrupted = null;
  idx = back.idx;
  banks = back.banks;
  banks.forEach((b, i) => renderClock(i, b.remaining));
  if ($('#quickDialog').open) renderQuick();
  renderStage();
  renderRunState();
  toast(currentStage() ? `奇袭结束 · 回到「${stageName(currentStage())}」` : '奇袭结束');
}

$('#btnRaid').addEventListener('click', () => {
  $('#raidPro').disabled = raid.pro === 0;
  $('#raidCon').disabled = raid.con === 0;
  $('#raidPro').textContent = raid.pro ? '正方奇袭' : '正方奇袭（已使用）';
  $('#raidCon').textContent = raid.con ? '反方奇袭' : '反方奇袭（已使用）';
  $('#raidMin').value = Math.floor(settings.raidTime / 60);
  $('#raidSec').value = settings.raidTime % 60;
  $('#raidError').hidden = true;
  $('#raidDialog').showModal();
  $('#raidMin').select();
});

$('#raidForm').addEventListener('submit', (e) => {
  const side = e.submitter?.value;
  if (!SIDE_NAME[side]) return;
  const seconds = (+$('#raidMin').value || 0) * 60 + (+$('#raidSec').value || 0);
  if (seconds <= 0 || raid[side] === 0) {
    e.preventDefault();
    $('#raidError').hidden = false;
    return;
  }
  e.preventDefault();
  $('#raidDialog').close();
  settings.raidTime = seconds;
  saveSettings();
  enterRaid(side, seconds);
});

/* ---------- 设置时间 ---------- */

$('#btnSet').addEventListener('click', () => {
  const st = currentStage();
  $('#setStageName').textContent = stageName(st);
  $('#setMin').value = Math.floor(st.time / 60);
  $('#setSec').value = st.time % 60;
  $('#setError').hidden = true;
  $('#setDialog').showModal();
  $('#setMin').select();
});

$('#setForm').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'save') return;
  const seconds = (+$('#setMin').value || 0) * 60 + (+$('#setSec').value || 0);
  if (seconds <= 0) {
    e.preventDefault();
    $('#setError').hidden = false;
    return;
  }
  const st = currentStage();
  st.time = seconds;
  stopAll();
  clearOver();
  loadStage();
  toast(`「${stageName(st)}」时长已设为 ${fmt(seconds)}`);
});

/* ---------- 键盘 ---------- */

document.addEventListener('keydown', (e) => {
  if ($('#timer').hidden || document.querySelector('dialog[open]')) return;
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
  switch (e.code) {
    case 'Space': e.preventDefault(); if (!e.repeat) toggleTimer(); break;
    case 'KeyP': pauseTimer(); break;
    case 'ArrowLeft': e.preventDefault(); $('#btnPrev').click(); break;
    case 'ArrowRight': e.preventDefault(); $('#btnNext').click(); break;
    case 'Comma': if (currentStage()?.duo) { e.preventDefault(); toggleBank(0); } break;
    case 'Period': if (currentStage()?.duo) { e.preventDefault(); toggleBank(1); } break;
    case 'KeyQ': sfx.warn30(); break;
    case 'KeyW': sfx.warn5(); break;
    case 'KeyE': sfx.end(); break;
    case 'KeyF': toggleFullscreen(); break;
    case 'KeyB': showHome(); break;
    case 'Escape': closeQuick(); break;
  }
});

window.addEventListener('resize', fitAll);

/* ---------- 初始化 ---------- */

$('#inEvent').value = settings.event;
$('#inPro').value = settings.pro;
$('#inCon').value = settings.con;
$('#inMotionPro').value = settings.motionPro;
$('#inMotionCon').value = settings.motionCon;
renderFlow();
showTimer();
showHome();
document.addEventListener('click', (e) => e.target.closest('button')?.blur());
