const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const SIDE_NAME = { pro: '正方', con: '反方', chair: '主席' };
const CROSS_NOTE = '质询方可打断，回答方只可作答不得反问。';
const CROSS_NOTE_TIMED = '只计问方时间，回答方不记时，质询方可打断，回答方只可作答不得反问。';
const RAID_NOTE = '奇袭环节 · 每方全场仅一次机会。';
const SEP = '<span class="sep"></span>';
const BRAND_PLACEHOLDER = '品牌名称';
const EVENT_PLACEHOLDER = '赛事名称';

const DEFAULT_FORMAT = {
  id: 'default',
  name: '默认赛制',
  phases: ['第一阶段 · 立论', '主席提问', '第二阶段 · 交锋', '第三阶段 · 内战', '第四阶段 · 结辩'],
  stages: [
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
  ],
};

const DEFAULT_MODULES = { raid: true, cue30: true, cue5: true, cueEnd: true };

const DEFAULTS = {
  event: '',
  brand: '',
  pro: '',
  con: '',
  motionPro: '',
  motionCon: '',
  raidTime: 90,
  formats: [DEFAULT_FORMAT],
  activeFormat: 'default',
  modules: DEFAULT_MODULES,
};
const STORE_KEY = 'debate-timer-settings';

const clone = (v) => JSON.parse(JSON.stringify(v));
const uid = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clampInt = (v, lo, hi, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};

/* ---------- 设置与赛制 ---------- */

function sanitizeStage(raw, phaseCount) {
  const who = String(raw?.who ?? '').trim() || '辩手';
  const st = {
    phase: clampInt(raw?.phase, 0, phaseCount - 1, 0),
    side: SIDE_NAME[raw?.side] ? raw.side : 'chair',
    who,
    act: String(raw?.act ?? '').trim() || '环节',
    time: Math.max(1, clampInt(raw?.time, 0, 5999, 60)),
  };
  const target = String(raw?.target ?? '').trim();
  if (target) st.target = target;
  if (raw?.duo) {
    st.duo = true;
    if (!st.target) st.target = who;
  }
  const note = String(raw?.note ?? '').trim();
  if (note) st.note = note;
  return st;
}

function sanitizeFormat(raw) {
  const phases = Array.isArray(raw?.phases) && raw.phases.length
    ? raw.phases.map((p) => String(p ?? '').trim() || '阶段')
    : ['阶段'];
  return {
    id: String(raw?.id || uid()),
    name: String(raw?.name ?? '').trim() || '未命名赛制',
    phases,
    stages: (Array.isArray(raw?.stages) ? raw.stages : []).map((st) => sanitizeStage(st, phases.length)),
  };
}

let storageDirty = false;

function loadSettings() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {};
  } catch {
    stored = {};
  }
  const s = { ...clone(DEFAULTS), ...stored, modules: { ...DEFAULT_MODULES, ...(stored.modules || {}) } };
  s.formats = (Array.isArray(stored.formats) ? stored.formats : []).map(sanitizeFormat);
  if (!s.formats.length) s.formats = [clone(DEFAULT_FORMAT)];
  if (!s.formats.some((f) => f.id === s.activeFormat)) s.activeFormat = s.formats[0].id;
  if (/未黛|末黛/.test(s.event)) {
    s.event = '';
    storageDirty = true;
  }
  if (/未黛|末黛/.test(s.brand)) {
    s.brand = '';
    storageDirty = true;
  }
  return s;
}

function saveSettings() {
  localStorage.setItem(STORE_KEY, JSON.stringify(settings));
}

const settings = loadSettings();
if (storageDirty) saveSettings();
let PHASES = [];
let STAGES = [];

const activeFormat = () => settings.formats.find((f) => f.id === settings.activeFormat) || settings.formats[0];

function loadFormat() {
  const f = activeFormat();
  PHASES = f.phases;
  STAGES = f.stages;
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

/* ---------- 品牌与模块 ---------- */

function renderBrand() {
  const brand = settings.brand;
  [$('#homeBrand'), $('#brandText')].forEach((el) => {
    el.textContent = brand || BRAND_PLACEHOLDER;
    el.classList.toggle('placeholder', !brand);
  });
  document.title = brand ? `${brand} · 辩论计时器` : '辩论计时器';
}

function renderModules() {
  const m = settings.modules;
  $('#btnRaid').hidden = !m.raid;
  $('#btnS30').hidden = !m.cue30;
  $('#btnS5').hidden = !m.cue5;
  $('#btnEnd').hidden = !m.cueEnd;
  $('#soundRow').hidden = !(m.cue30 || m.cue5 || m.cueEnd);
}

/* ---------- 主页 ---------- */

const targetSide = (st) => (st.duo ? st.side : st.side === 'pro' ? 'con' : st.side === 'con' ? 'pro' : 'chair');
const timeLabel = (st) => (st.duo ? `${fmt(st.time)} ×2` : fmt(st.time));

function renderFlow() {
  $('#flowList').innerHTML = PHASES.map((phase, p) => {
    const rows = STAGES.map((st, i) => ({ st, i })).filter(({ st }) => st.phase === p)
      .map(({ st, i }) => {
        const tgt = st.target ? `<span class="tgt ${targetSide(st)}">${esc(st.target)}</span>` : '';
        return `<div class="row"><span class="idx">${String(i + 1).padStart(2, '0')}</span>
          <span class="name"><span class="who ${st.side}">${esc(st.who)}</span> ${esc(st.act)} ${tgt}</span>
          <span class="time">${timeLabel(st)}</span></div>`;
      }).join('');
    return `<div class="phase-block"><h3>${esc(phase)}</h3>${rows}</div>`;
  }).join('');
}

function renderFormatSelect() {
  $('#homeFormat').innerHTML = settings.formats
    .map((f) => `<option value="${esc(f.id)}"${f.id === settings.activeFormat ? ' selected' : ''}>${esc(f.name)}</option>`)
    .join('');
}

$('#homeFormat').addEventListener('change', (e) => {
  settings.activeFormat = e.target.value;
  saveSettings();
  loadFormat();
  renderFlow();
});

$('#setup').addEventListener('submit', (e) => {
  e.preventDefault();
  Object.assign(settings, {
    event: $('#inEvent').value.trim(),
    brand: $('#inBrand').value.trim(),
    pro: $('#inPro').value.trim(),
    con: $('#inCon').value.trim(),
    motionPro: $('#inMotionPro').value.trim(),
    motionCon: $('#inMotionCon').value.trim(),
    modules: {
      raid: $('#modRaid').checked,
      cue30: $('#modCue30').checked,
      cue5: $('#modCue5').checked,
      cueEnd: $('#modCueEnd').checked,
    },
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
  renderBrand();
  renderModules();
  $('#eventName').textContent = settings.event || EVENT_PLACEHOLDER;
  $('#eventName').classList.toggle('placeholder', !settings.event);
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

const shortName = (st, i) => (i === 0 ? st.who : st.target || '').replace(SIDE_NAME[st.side] || '', '');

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
      ? `${esc(st.who)}${SEP}${esc(st.act)}${SEP}${esc(st.target)}`
      : `${esc(st.who)} ${esc(st.act)}`;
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
      if (secs === 30 && settings.modules.cue30) sfx.warn30();
      if (secs >= 1 && secs <= 5 && settings.modules.cue5) sfx.tick();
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
    if (settings.modules.cueEnd) sfx.end();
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
      html += `<div class="q-phase">${esc(PHASES[phase] ?? '')}</div>`;
    }
    const tgt = st.target ? ` · ${esc(st.act)} · <span class="who ${targetSide(st)}">${esc(st.target)}</span>` : ` ${esc(st.act)}`;
    html += `<button class="q-item ${!raidStage && i === idx ? 'current' : ''}" data-i="${i}">
      <span class="idx">${i + 1}</span><span class="name"><span class="who ${st.side}">${esc(st.who)}</span>${tgt}</span>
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
  saveSettings();
  stopAll();
  clearOver();
  loadStage();
  toast(`「${stageName(st)}」时长已设为 ${fmt(seconds)}`);
});

/* ---------- 赛制编辑 ---------- */

let draft = null;

const draftFormat = () => draft.formats.find((f) => f.id === draft.active) || draft.formats[0];

function showFormatError(message) {
  const el = $('#fmtError');
  el.textContent = message;
  el.hidden = !message;
}

function stageRow(st, p, i) {
  const sides = Object.entries(SIDE_NAME)
    .map(([v, n]) => `<option value="${v}"${v === st.side ? ' selected' : ''}>${n}</option>`).join('');
  return `<div class="fmt-row" data-p="${p}" data-i="${i}">
    <select class="f-side" aria-label="阵营">${sides}</select>
    <input class="f-who" type="text" value="${esc(st.who)}" maxlength="12" placeholder="辩手" aria-label="辩手">
    <input class="f-act" type="text" value="${esc(st.act)}" maxlength="12" placeholder="环节" aria-label="环节名称">
    <input class="f-target" type="text" value="${esc(st.target || '')}" maxlength="12" placeholder="目标（可空）" aria-label="目标">
    <input class="f-min" type="number" min="0" max="99" value="${Math.floor(st.time / 60)}" aria-label="分">
    <span class="unit">分</span>
    <input class="f-sec" type="number" min="0" max="59" value="${st.time % 60}" aria-label="秒">
    <span class="unit">秒</span>
    <label class="f-duo"><input type="checkbox"${st.duo ? ' checked' : ''}> 对辩双计时</label>
    <input class="f-note" type="text" value="${esc(st.note || '')}" maxlength="40" placeholder="备注（可空）" aria-label="备注">
    <span class="f-ops">
      <button type="button" data-act="up" title="上移">↑</button>
      <button type="button" data-act="down" title="下移">↓</button>
      <button type="button" data-act="del" title="删除环节">✕</button>
    </span>
  </div>`;
}

function renderEditor() {
  const f = draftFormat();
  draft.active = f.id;
  $('#fmtSelect').innerHTML = draft.formats
    .map((o) => `<option value="${esc(o.id)}"${o.id === f.id ? ' selected' : ''}>${esc(o.name)}</option>`).join('');
  $('#fmtName').value = f.name;
  $('#fmtDelete').disabled = draft.formats.length < 2;
  $('#fmtEditor').innerHTML = f.phases.map((name, p) => {
    const rows = f.stages.map((st, i) => ({ st, i })).filter(({ st }) => st.phase === p)
      .map(({ st, i }) => stageRow(st, p, i)).join('');
    return `<section class="fmt-phase" data-p="${p}">
      <header>
        <input class="fmt-phase-name" type="text" value="${esc(name)}" maxlength="30" aria-label="阶段名称">
        <button type="button" data-act="stage-add">＋ 环节</button>
        <button type="button" data-act="phase-del">删除阶段</button>
      </header>
      ${rows || '<p class="fmt-empty">暂无环节</p>'}
    </section>`;
  }).join('');
}

function syncDraft() {
  const f = draftFormat();
  const sections = $$('#fmtEditor .fmt-phase');
  f.name = $('#fmtName').value.trim() || '未命名赛制';
  f.phases = sections.map((s) => s.querySelector('.fmt-phase-name').value.trim() || '阶段');
  f.stages = [];
  sections.forEach((s, p) => {
    s.querySelectorAll('.fmt-row').forEach((row) => {
      f.stages.push(sanitizeStage({
        phase: p,
        side: row.querySelector('.f-side').value,
        who: row.querySelector('.f-who').value,
        act: row.querySelector('.f-act').value,
        target: row.querySelector('.f-target').value,
        time: (+row.querySelector('.f-min').value || 0) * 60 + (+row.querySelector('.f-sec').value || 0),
        duo: row.querySelector('.f-duo input').checked,
        note: row.querySelector('.f-note').value,
      }, sections.length));
    });
  });
}

function rowIndex(row) {
  const sections = $$('#fmtEditor .fmt-phase');
  const p = sections.indexOf(row.closest('.fmt-phase'));
  const offset = sections.slice(0, p).reduce((n, s) => n + s.querySelectorAll('.fmt-row').length, 0);
  return offset + [...sections[p].querySelectorAll('.fmt-row')].indexOf(row);
}

function openFormatEditor() {
  draft = { formats: clone(settings.formats), active: settings.activeFormat };
  renderEditor();
  showFormatError('');
  $('#formatDialog').showModal();
}

$('#editFormat').addEventListener('click', openFormatEditor);

$('#fmtEditor').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const row = btn.closest('.fmt-row');
  const section = btn.closest('.fmt-phase');
  syncDraft();
  const f = draftFormat();
  if (act === 'stage-add') {
    const p = +section.dataset.p;
    const last = f.stages.filter((st) => st.phase === p).at(-1);
    f.stages.push({ phase: p, side: last?.side === 'con' ? 'con' : 'pro', who: last?.who || '正方一辩', act: '申论', time: 180 });
  } else if (act === 'phase-del') {
    if (f.phases.length < 2) {
      showFormatError('至少保留一个阶段');
      renderEditor();
      return;
    }
    const p = +section.dataset.p;
    f.phases.splice(p, 1);
    f.stages = f.stages.filter((st) => st.phase !== p)
      .map((st) => (st.phase > p ? { ...st, phase: st.phase - 1 } : st));
  } else {
    const i = rowIndex(row);
    const st = f.stages[i];
    if (act === 'del') {
      f.stages.splice(i, 1);
    } else {
      const siblings = f.stages.map((s, k) => (s.phase === st.phase ? k : -1)).filter((k) => k >= 0);
      const swap = siblings[siblings.indexOf(i) + (act === 'up' ? -1 : 1)];
      if (swap === undefined) return;
      [f.stages[i], f.stages[swap]] = [f.stages[swap], f.stages[i]];
    }
  }
  showFormatError('');
  renderEditor();
});

$('#fmtAddPhase').addEventListener('click', () => {
  syncDraft();
  const f = draftFormat();
  f.phases.push(`第${f.phases.length + 1}阶段`);
  renderEditor();
});

$('#fmtSelect').addEventListener('change', (e) => {
  syncDraft();
  draft.active = e.target.value;
  showFormatError('');
  renderEditor();
});

$('#fmtNew').addEventListener('click', () => {
  syncDraft();
  const f = { id: uid(), name: '新赛制', phases: ['第一阶段'], stages: [] };
  draft.formats.push(f);
  draft.active = f.id;
  showFormatError('');
  renderEditor();
});

$('#fmtCopy').addEventListener('click', () => {
  syncDraft();
  const src = draftFormat();
  const f = { ...clone(src), id: uid(), name: `${src.name} 副本` };
  draft.formats.push(f);
  draft.active = f.id;
  showFormatError('');
  renderEditor();
});

$('#fmtDelete').addEventListener('click', () => {
  syncDraft();
  if (draft.formats.length < 2) return;
  draft.formats = draft.formats.filter((f) => f.id !== draft.active);
  draft.active = draft.formats[0].id;
  showFormatError('');
  renderEditor();
});

$('#fmtReset').addEventListener('click', () => {
  syncDraft();
  const f = draftFormat();
  f.phases = clone(DEFAULT_FORMAT.phases);
  f.stages = clone(DEFAULT_FORMAT.stages);
  showFormatError('');
  renderEditor();
});

$('#fmtExport').addEventListener('click', () => {
  syncDraft();
  const f = draftFormat();
  const url = URL.createObjectURL(new Blob([JSON.stringify(f, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${f.name}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

$('#fmtImport').addEventListener('click', () => $('#fmtFile').click());

$('#fmtFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let raw;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    showFormatError('导入失败：不是有效的 JSON 文件');
    return;
  }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.stages)) {
    showFormatError('导入失败：缺少 stages 数组');
    return;
  }
  syncDraft();
  const f = sanitizeFormat({ ...raw, id: uid() });
  draft.formats.push(f);
  draft.active = f.id;
  showFormatError('');
  renderEditor();
});

$('#formatForm').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'save') return;
  e.preventDefault();
  syncDraft();
  if (!draftFormat().stages.length) {
    showFormatError('至少需要一个环节');
    return;
  }
  settings.formats = draft.formats;
  settings.activeFormat = draft.active;
  saveSettings();
  loadFormat();
  renderFlow();
  renderFormatSelect();
  if (!$('#timer').hidden) goTo(-1);
  $('#formatDialog').close();
  toast('赛制已保存');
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
    case 'KeyQ': if (settings.modules.cue30) sfx.warn30(); break;
    case 'KeyW': if (settings.modules.cue5) sfx.warn5(); break;
    case 'KeyE': if (settings.modules.cueEnd) sfx.end(); break;
    case 'KeyF': toggleFullscreen(); break;
    case 'KeyB': showHome(); break;
    case 'Escape': closeQuick(); break;
  }
});

window.addEventListener('resize', fitAll);

/* ---------- 初始化 ---------- */

$('#inEvent').value = settings.event;
$('#inBrand').value = settings.brand;
$('#inPro').value = settings.pro;
$('#inCon').value = settings.con;
$('#inMotionPro').value = settings.motionPro;
$('#inMotionCon').value = settings.motionCon;
$('#modRaid').checked = settings.modules.raid;
$('#modCue30').checked = settings.modules.cue30;
$('#modCue5').checked = settings.modules.cue5;
$('#modCueEnd').checked = settings.modules.cueEnd;
loadFormat();
renderFlow();
renderFormatSelect();
showTimer();
showHome();
document.addEventListener('click', (e) => e.target.closest('button')?.blur());
