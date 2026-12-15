const CFG = { cost: RENAME_COST, bonus: BONUS_PER_MIN, site: SITE_URL, password: PASSWORD, rate: 10, penalty: PENALTY, check: 20 };
// Réglages : change le mot de passe et l'équilibrage ici
const PER_MINUTE = 10;
const GRACE = 10000; // absence tolérée (ms)
const CHECK = 60 * 60000; // contrôle « toujours là ? » toutes les heures
const ANSWER = 5 * 60000; // délai pour répondre
const FACTORIES = [
  // nom, prix en pépites, cookies/seconde
  ['Four de mamie', 50, 1], ['Pâtissier', 200, 5], ['Boulangerie', 800, 25],
  ['Usine à cookies', 3000, 120], ['Mine de chocolat', 10000, 500], ['Fusée à cookies', 40000, 2500], ['Labo quantique', 150000, 12000],
  ['Portail à cookies', 600000, 60000], ['Planète cookie', 2500000, 320000], ['Galaxie biscuit', 10000000, 1700000]
];

const $ = id => document.getElementById(id);
const all = sel => document.querySelectorAll(sel);
const fmt = n => Intl.NumberFormat('fr-FR', { notation: n >= 1e6 ? 'compact' : 'standard' }).format(Math.floor(n));
let user = null, S = null, goal = 25, run = null, wakeLock = null;

const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const store = () => { if (user) localStorage.setItem('cf:' + user, JSON.stringify(S)); };
const api = (path, method = 'GET', body) => fetch(`${DB_URL}/${path}.json`, { method, body: body === undefined ? undefined : JSON.stringify(body) })
  .then(r => { if (!r.ok) throw new Error(); return r.json(); });
// sauvegarde sur le téléphone ET en ligne
function save() {
  S.upd = Date.now(); store();
  if (DB_URL) api('saves/' + keyOf(user), 'PUT', { ...S, run: null }).catch(() => {});
}
async function pull() {
  if (!DB_URL) return;
  try {
    const r = await api('saves/' + keyOf(user));
    if (r && r.upd > (S.upd || 0)) { S = { ...S, ...r, run: S.run }; store(); }
  } catch {}
}
const pad = () => ['owned', 'boost'].forEach(k => S[k] = FACTORIES.map((_, i) => S[k]?.[i] || 0));
const cps = () => pad() || FACTORIES.reduce((t, f, i) => t + f[2] * S.owned[i] * 2 ** S.boost[i], 0);
const boostCost = i => FACTORIES[i][2] * 600 * 5 ** S.boost[i];

function toast(msg) {
  $('toast').textContent = msg;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $('toast').textContent = '', 4000);
}

// Mot de passe personnel
const keyOf = n => encodeURIComponent(n.toLowerCase().replace(/[.#$\[\]\/]/g, '_'));
async function hash(name, pass) {
  const data = new TextEncoder().encode(keyOf(name) + ':' + pass);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function checkPass(name, pass) {
  const local = read('cf:' + name);
  let expected = local?.pass;
  if (DB_URL) try {
    const res = await fetch(`${DB_URL}/auth/${keyOf(name)}.json`);
    if (res.ok) expected = await res.json() || (local?.synced ? null : local?.pass);
  } catch {}
  return expected ? await hash(name, pass) === expected : pass === (CFG.password || PASSWORD);
}

// Animations
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function burst(x, y, count = 14, icon = '🍪') {
  if (calm) return;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = 'particle'; p.textContent = icon;
    p.style.left = x + 'px'; p.style.top = y + 'px';
    document.body.append(p);
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 140;
    p.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 },
      { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(${a * 120}deg) scale(1.3)`, opacity: 1, offset: .6 },
      { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 160}px) rotate(${a * 220}deg)`, opacity: 0 }
    ], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.2,.8,.4,1)' }).onfinish = () => p.remove();
  }
}
const party = () => [0, 250, 500].forEach((t, i) => setTimeout(() => burst(innerWidth * [.5, .2, .8][i], innerHeight * .35, 24, ['🍪', '✨', '🎉'][i]), t));
const stagger = els => calm || els.forEach((el, i) => el.animate(
  [{ opacity: 0, transform: 'translateX(60px) scale(.9)' }, { opacity: 1, transform: 'none' }],
  { duration: 450, delay: i * 80, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' }));
if (!calm) for (let i = 0; i < 14; i++) {
  const c = document.createElement('span');
  c.className = 'fall'; c.textContent = '🍪';
  c.style.cssText = `left:${Math.random() * 95}%;font-size:${14 + Math.random() * 24}px;animation-duration:${9 + Math.random() * 12}s;animation-delay:-${Math.random() * 20}s`;
  document.body.prepend(c);
}

async function login(name) {
  user = name;
  const fresh = { chips: 0, cookies: 0, total: 0, minutes: 0, owned: FACTORIES.map(() => 0), boost: FACTORIES.map(() => 0), history: [], since: Date.now(), run: null };
  S = { ...fresh, ...read('cf:' + name) };
  localStorage.setItem('cf-user', name);
  await pull();
  $('login').hidden = true; $('app').hidden = false;
  $('hello').textContent = 'Salut ' + name;
  $('link').value = CFG.site || location.origin + location.pathname;
  if (S.run) { run = S.run; finish(run.seen); }
  render(); renderShop(); profile(); publish();
}

// minutes par jour, sans trou, depuis "since"
function daily(history, since) {
  const key = t => new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' }), per = {}, days = [];
  (history || []).forEach(h => per[key(h.start)] = (per[key(h.start)] || 0) + h.min);
  const d = new Date(since); d.setHours(12, 0, 0, 0);
  for (const last = new Date().setHours(23, 59); d <= last; d.setDate(d.getDate() + 1)) days.push([key(d), per[key(d)] || 0]);
  return days;
}
// courbe avec des points
function chart(days) {
  const max = Math.max(1, ...days.map(d => d[1])), n = days.length;
  const x = i => n === 1 ? 165 : 30 + 280 * i / (n - 1), y = v => 110 - 95 * v / max;
  const box = document.createElement('div');
  box.innerHTML = `<svg viewBox="0 0 320 130" class="chart"><path d="M30 10V110H312"/><polyline points="${days.map((d, i) => x(i) + ',' + y(d[1])).join(' ')}"/>
    ${days.map((d, i) => `<circle cx="${x(i)}" cy="${y(d[1])}" r="4"/>`).join('')}
    <text x="2" y="18">${max}</text><text x="12" y="113">0</text><text x="30" y="126">${days[0][0]}</text><text x="312" y="126" text-anchor="end">${days[n - 1][0]}</text></svg>`;
  box.querySelectorAll('circle').forEach((c, i) => c.onclick = () => toast(`${days[i][0]} : ${days[i][1]} min`));
  return box;
}
function profile() {
  $('since').textContent = 'Tu joues depuis le ' + new Date(S.since).toLocaleDateString('fr-FR') + '. Minutes sans scroller par jour :';
  $('graph').replaceChildren(chart(daily(S.history, S.since)));
}

function render() {
  if (!S) return;
  if (!calm && $('chips').textContent !== fmt(S.chips)) $('chips').animate([{ transform: 'scale(1.3)' }, { transform: 'none' }], 300);
  $('chips').textContent = fmt(S.chips);
  $('cookies').textContent = fmt(S.cookies);
  $('cps').textContent = fmt(cps());
  $('stats').textContent = `${fmt(S.minutes)} minutes sans scroller, ${fmt(S.total)} cookies cuits en tout.`;
  all('[data-buy]').forEach(b => b.disabled = S.chips < b.dataset.cost);
  all('[data-boost]').forEach(b => b.disabled = S.cookies < b.dataset.cost);
}

// Envoie mon score à la base commune
async function publish() {
  if (!DB_URL || !S) return;
  const key = encodeURIComponent(user.toLowerCase().replace(/[.#$\[\]\/]/g, '_'));
  const me = { name: user, total: Math.floor(S.total), minutes: S.minutes, cps: cps(), focus: !!run, seen: Date.now() };
  try { await fetch(`${DB_URL}/players/${key}.json`, { method: 'PUT', body: JSON.stringify(me) }); } catch {}
}

async function showPlayers(animate) {
  const info = $('socialInfo');
  if (!DB_URL) return info.textContent = 'Classement pas encore activé : ajoute DB_URL dans app.js (voir README).';
  try {
    await publish();
    const res = await fetch(`${DB_URL}/players.json`);
    if (!res.ok) throw new Error();
    const list = Object.values(await res.json() || {}).sort((a, b) => b.total - a.total);
    $('players').replaceChildren(...list.map((p, i) => {
      const li = document.createElement('li'), who = document.createElement('div'), info = document.createElement('small'), score = document.createElement('b');
      who.textContent = `${['🥇', '🥈', '🥉'][i] || i + 1 + '.'} ${p.name}` + (p.focus && Date.now() - p.seen < 60000 ? ' (en fournée)' : '');
      info.textContent = `${fmt(p.minutes)} min sans scroller, ${fmt(p.cps)} cookies/s`;
      who.append(info);
      score.textContent = fmt(p.total);
      li.append(who, score); li.dataset.name = p.name;
      if (p.name === user) li.className = 'me';
      return li;
    }));
    if (animate) stagger([...$('players').children]);
    info.textContent = 'Classement par cookies cuits en tout.';
  } catch { info.textContent = 'Impossible de charger le classement. Vérifie ta connexion et la base.'; }
}

function renderShop() {
  pad();
  $('shop').innerHTML = FACTORIES.map(([name, price, rate], i) => {
    const cost = Math.round(price * 1.15 ** S.owned[i]);
    return `<li><div>${name} × ${S.owned[i]}<small>${fmt(rate * 2 ** S.boost[i])} cookies/s chacun</small></div>
      <div><button data-buy="${i}" data-cost="${cost}">${fmt(cost)} pépites</button>
      <button class="ghost" data-boost="${i}" data-cost="${boostCost(i)}">×2 : ${fmt(boostCost(i))} cookies</button></div></li>`;
  }).join('');
  render();
}

$('shop').onclick = e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const cost = +b.dataset.cost;
  if ('buy' in b.dataset) { S.chips -= cost; S.owned[b.dataset.buy]++; }
  else { S.cookies -= cost; S.boost[b.dataset.boost]++; }
  const r = b.getBoundingClientRect();
  burst(r.x + r.width / 2, r.y + r.height / 2, 16, 'buy' in b.dataset ? '🍪' : '⚡');
  sound(523, 784);
  save(); renderShop(); publish();
};

async function keepAwake() {
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch { toast('Désactive la mise en veille de l’écran pendant la fournée.'); }
}

let audio = null, lastBeep = 0;
async function sound(...notes) {
  if (localStorage.getItem('cf-mute') || !audio) return;
  if (audio.state !== 'running') try { await Promise.race([audio.resume(), new Promise((_, no) => setTimeout(no, 500))]); } catch { return; }
  notes.forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .13;
    o.frequency.value = f; g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .25);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .25);
  });
}
const wakeAudio = () => { try { if (!audio || audio.state === 'closed') audio = new AudioContext(); if (audio.state !== 'running') audio.resume(); } catch {} };
['pointerdown', 'touchend', 'click'].forEach(t => document.addEventListener(t, wakeAudio, true));

function start() {
  const now = Date.now();
  if (window.Notification?.permission === 'default') Notification.requestPermission();
  run = S.run = { start: now, seen: now, ok: now, goal };
  store();
  $('check').hidden = true; $('session').hidden = false;
  sound(440, 660, 880);
  keepAwake(); tick(); publish();
}

// Les usines ne produisent que pendant la fournée, jusqu'à "end"
function finish(end) {
  if (!run) return;
  const asleep = end - (run.ok ?? run.start) >= (CFG.check * 60000) + ANSWER;
  if (asleep) end = run.ok ?? run.start;
  const sec = Math.max(0, (end - run.start) / 1000), min = Math.floor(sec / 60);
  const reached = run.goal && min >= run.goal;
  const keep = run.goal && !reached ? 1 - CFG.penalty : 1;
  const bonus = reached ? Math.round(run.goal * CFG.rate * run.goal * CFG.bonus / 100) : 0;
  const chips = Math.floor(min * CFG.rate * keep) + bonus, made = cps() * sec * keep;
  S.chips += chips; S.cookies += made; S.total += made; S.minutes += min;
  if (min) S.history = [...(S.history || []), { start: run.start, min, chips }];
  run = S.run = null;
  save();
  $('session').hidden = true;
  wakeLock?.release().catch(() => {}); wakeLock = null;
  toast(`${asleep ? 'Pas de réponse au contrôle. ' : ''}${keep < 1 ? 'Coupée avant l’objectif : -' + CFG.penalty * 100 + ' %. ' : ''}+${chips} pépites, +${fmt(made)} cookies`);
  sound(880, 660, 990);
  render(); profile(); publish();
  if (chips) party();
}

function tick() {
  if (!run || document.hidden) return;
  const now = Date.now();
  if (now - run.seen > GRACE) return finish(run.seen);
  const late = now - (run.ok ?? run.start);
  if (late >= (CFG.check * 60000) + ANSWER) return finish(now);
  run.seen = now;
  const sec = Math.floor((now - run.start) / 1000);
  // objectif atteint : la fournée continue en chronomètre
  if (run.goal && sec >= run.goal * 60 && !run.done) { run.done = true; sound(660, 880, 1100, 1320); party(); toast('Objectif atteint, bonus gagné ! Le chrono continue.'); }
  store();
  const shown = run.goal && !run.done ? run.goal * 60 - sec : sec;
  $('timer').textContent = String(Math.floor(shown / 60)).padStart(2, '0') + ':' + String(shown % 60).padStart(2, '0');
  $('earned').textContent = Math.floor(sec / 60) * CFG.rate;
  $('baked').textContent = fmt(cps() * sec);
  $('check').hidden = late < (CFG.check * 60000);
  if (late >= (CFG.check * 60000) && now - lastBeep > 30000) { lastBeep = now; navigator.vibrate?.([300, 150, 300]); sound(880, 880, 880); }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (run) { run.seen = Date.now(); store(); if (!localStorage.getItem('cf-notif-off')) navigator.serviceWorker?.controller?.postMessage('left'); } return; }
  navigator.serviceWorker?.controller?.postMessage('back');
  if (S && !run) pull().then(renderShop);
  tick();
  if (run) keepAwake();
});

$('enter').onclick = async () => {
  const name = $('name').value.trim();
  if (!name) return $('error').textContent = 'Choisis un pseudo.';
  if (!await checkPass(name, $('pass').value)) {
    if (!calm) $('pass').animate({ transform: ['none', 'translateX(-12px)', 'translateX(12px)', 'translateX(-8px)', 'none'] }, 400);
    return $('error').textContent = 'Mauvais mot de passe.';
  }
  $('pass').value = '';
  await login(name); party();
};
$('changePass').onclick = async () => {
  const next = $('newPass').value;
  if (next.length < 4) return toast('Au moins 4 caractères.');
  if (!await checkPass(user, $('oldPass').value)) return toast('Mot de passe actuel incorrect.');
  const h = await hash(user, next);
  if (DB_URL) try {
    const res = await fetch(`${DB_URL}/auth/${keyOf(user)}.json`, { method: 'PUT', body: JSON.stringify(h) });
    if (!res.ok) throw new Error();
  } catch { return toast('Non enregistré : vérifie la connexion et les règles Firebase.'); }
  S.pass = h; S.synced = !!DB_URL; save();
  $('oldPass').value = $('newPass').value = '';
  save(); toast('Mot de passe changé'); burst(innerWidth / 2, innerHeight / 2, 20, '🔒');
};
$('pass').onkeydown = e => { if (e.key === 'Enter') $('enter').click(); };
$('start').onclick = start;
$('check').onclick = () => {
  tick(); // vérifie que le délai n'est pas dépassé
  if (!run) return;
  run.ok = Date.now(); $('check').hidden = true; save();
};
$('stop').onclick = () => finish(Date.now());
$('durations').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  goal = +b.dataset.min;
  all('#durations button').forEach(x => x.classList.toggle('on', x === b));
  $('goalText').textContent = b.textContent;
};
all('[data-tab]').forEach(t => t.onclick = () => {
  all('[data-tab]').forEach(x => x.classList.toggle('on', x === t));
  all('[data-page]').forEach(p => p.hidden = p.dataset.page !== t.dataset.tab);
  if (t.dataset.tab === 'social') showPlayers(true);
  if (t.dataset.tab === 'shop') stagger([...$('shop').children]);
});
$('share').onclick = async () => {
  const text = `${user} sur Cookie Focus : ${fmt(S.minutes)} min sans scroller et ${fmt(S.total)} cookies. Qui fait mieux ?`;
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Score copié'); }
  } catch {}
};
$('logout').onclick = () => { save(); localStorage.removeItem('cf-user'); location.reload(); };

setInterval(() => { if (!S) return; tick(); render(); }, 1000);
// Mise à jour du score et du classement toutes les 20 s
setInterval(() => {
  if (document.hidden) return;
  if (!document.querySelector('[data-page=social]').hidden) showPlayers(); else publish();
}, 20000);
const last = localStorage.getItem('cf-user');
// L'appli doit être installée
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone || location.hostname === 'localhost';
if (!installed) {
  const ua = navigator.userAgent;
  $('login').hidden = true; $('install').hidden = false;
  $('how').textContent = /iPhone|iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)
    ? 'iPhone / iPad : ouvre ce lien dans Safari, touche Partager, puis « Sur l’écran d’accueil ».'
    : /Android/.test(ua) ? 'Android : dans Chrome, menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».'
    : 'Ordinateur : dans Chrome ou Edge, clique sur l’icône d’installation dans la barre d’adresse.';
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); $('installBtn').hidden = false; $('installBtn').onclick = () => e.prompt(); });
} else if (last) login(last);

$('copy').onclick = () => navigator.clipboard.writeText($('link').value).then(() => toast('Lien copié'));
$('shareLink').onclick = () => navigator.share?.({ title: 'Cookie Focus', url: $('link').value }).catch(() => {});
$('mute').onclick = () => {
  localStorage.getItem('cf-mute') ? localStorage.removeItem('cf-mute') : localStorage.setItem('cf-mute', 1);
  toast(localStorage.getItem('cf-mute') ? 'Sons coupés' : 'Sons activés');
};
$('custom').oninput = e => {
  goal = Math.min(240, Math.max(0, Math.floor(e.target.value) || 0));
  all('#durations button').forEach(x => x.classList.remove('on'));
  $('goalText').textContent = goal ? goal + ' min' : 'Libre';
};
$('rename').onclick = async () => {
  const name = $('newName').value.trim(), pass = $('namePass').value, old = user;
  if (!name || keyOf(name) === keyOf(old)) return toast('Choisis un autre pseudo.');
  if (S.cookies < CFG.cost) return toast(`Il faut ${fmt(CFG.cost)} cookies.`);
  if (!await checkPass(old, pass)) return toast('Mot de passe incorrect.');
  try {
    if (read('cf:' + name) || DB_URL && (await api('saves/' + keyOf(name)) || await api('auth/' + keyOf(name)))) return toast('Pseudo déjà pris.');
    if (S.pass) S.pass = await hash(name, pass);
    S.cookies -= CFG.cost;
    if (DB_URL) {
      if (S.pass) await api('auth/' + keyOf(name), 'PUT', S.pass);
      await api('saves/' + keyOf(name), 'PUT', S);
      for (const p of ['auth/', 'saves/', 'players/']) await api(p + keyOf(old), 'DELETE');
    }
  } catch { return toast('Connexion impossible.'); }
  user = name; save(); localStorage.removeItem('cf:' + old); localStorage.setItem('cf-user', name);
  location.reload();
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

// explications en touchant les compteurs
const explain = (title, text) => { $('infoTitle').textContent = title; $('infoText').textContent = text; $('info').showModal(); };
const [chipBox, cookieBox] = document.querySelectorAll('header span');
chipBox.onclick = () => explain('💎 Les pépites', `Chaque minute entière de fournée t’en rapporte ${CFG.rate} : minutes × ${CFG.rate}. Tenir un objectif donne un bonus, couper avant en retire ${CFG.penalty * 100} %. Elles servent à acheter des usines. Les events et cadeaux peuvent en ajouter.`);
cookieBox.onclick = () => explain('🍪 Les cookies', `Tes usines les fabriquent seulement pendant que tu travailles, à ta vitesse actuelle : ${fmt(cps())} cookies par seconde. Ils servent à doubler la production d’une usine (×2) et à changer de pseudo.`);
