const ADMIN = 'cb21c378554e194b054ce6dc968dee6907c581e053fd3083657420ca2a00591d';
const el = (tag, text = '', click) => { const e = document.createElement(tag); e.textContent = text; if (click) e.onclick = click; return e; };
const input = (hint, type = 'text', value = '') => Object.assign(document.createElement('input'), { placeholder: hint, type, value });
const rows = async path => DB_URL ? Object.entries(await api(path) || {}).map(([k, v]) => [encodeURIComponent(k), v]) : [];
const enc = (o = {}) => Object.fromEntries(Object.entries(o).map(([k, v]) => [encodeURIComponent(k), v]));
const day = t => new Date(t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const score = (s, ev) => (s.history || []).filter(h => h.start >= ev.start && h.start < ev.end).reduce((t, h) => t + (h.chips || 0), 0);
function notify(msg) {
  toast(msg);
  if (!run && !localStorage.getItem('cf-push') && !localStorage.getItem('cf-notif-off') && window.Notification?.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('Cookie Focus 🍪', { body: msg, tag: msg, icon: 'icon-192.png' }));
}
const once = (id, msg) => { if (localStorage.getItem('n:' + id)) return; localStorage.setItem('n:' + id, 1); notify(msg); };
const loadCfg = async () => { try { if (DB_URL) Object.assign(CFG, await api('config')); } catch {} };
loadCfg();

// ----- Connexion, admin -----
const enter = $('enter').onclick, change = $('changePass').onclick;
$('enter').onclick = async () => {
  const name = $('name').value.trim(), pw = $('pass').value;
  if (name.toLowerCase() === 'admin') return await hash('admin', pw) !== ADMIN ? toast('Mot de passe admin incorrect.')
    : admin().catch(() => toast('Mot de passe correct, mais Firebase refuse : vérifie les règles et DB_URL.'));
  await enter();
  if (user === name && !$('app').hidden) { S.pw = pw; save(); }
};
$('changePass').onclick = async () => { const pw = $('newPass').value; await change(); if (!$('newPass').value && pw) { S.pw = pw; save(); } };

let tab = 'home';
const local = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const card = (name, ...kids) => { const c = el('div'); c.className = 'card'; c.append(el('h3', name), ...kids); return c; };
const label = (t, field) => { const l = el('label', t); l.append(field); return l; };
const meter = (text, ratio) => { const p = el('p', text); p.className = 'meter'; p.style.setProperty('--w', 100 * ratio + '%'); return p; };
const sum = (p, from = 0) => (p.history || []).filter(h => h.start >= from).reduce((t, h) => t + h.min, 0);
// bouton à toucher deux fois pour les actions risquées
const danger = (text, action) => { const b = el('button', text, () => b.dataset.sure ? action() : (b.dataset.sure = 1, b.textContent = 'Confirmer ?')); b.className = 'ghost'; return b; };
async function edit(k, change) {
  const p = await api('saves/' + k);
  change(p); p.upd = Date.now();
  await api('saves/' + k, 'PUT', p);
  await api('players/' + k, 'PATCH', { total: Math.floor(p.total || 0), minutes: p.minutes || 0 });
}

async function admin(open) {
  if (!DB_URL) return toast('L’admin a besoin de Firebase (config.js).');
  await loadCfg();
  const [players, events] = [await rows('saves'), await rows('events')];
  const box = $('login'), page = el('div'), nav = el('nav');
  box.className = 'screen admin';
  box.replaceChildren(el('h2', '👑 Admin'), page, nav);
  [['home', '📊', 'Accueil'], ['users', '👥', 'Joueurs'], ['events', '🏆', 'Événements'], ['news', '📣', 'Annonces'], ['set', '⚙️', 'Réglages']].forEach(([id, icon, name]) => {
    const b = el('button', '', () => { tab = id; admin(); });
    b.append(el('i', icon), name); if (id === tab) b.className = 'on'; nav.append(b);
  });
  const exit = el('button', '', () => location.reload()); exit.append(el('i', '🚪'), 'Quitter'); nav.append(exit);
  const add = (...c) => page.append(...c), name = k => decodeURIComponent(k);
  const midnight = new Date().setHours(0, 0, 0, 0);

  if (tab === 'home') {
    const total = (from) => players.reduce((t, [, p]) => t + sum(p, from), 0);
    const ranking = (title, from) => { const l = players.map(([k, p]) => [name(k), sum(p, from)]).sort((a, b) => b[1] - a[1]), top = Math.max(1, l[0]?.[1] || 0);
      return card(title, ...l.map(([n, m]) => meter(`${n} : ${m} min`, m / top))); };
    add(card('📈 14 derniers jours (tous les joueurs)', chart(daily(players.flatMap(([, p]) => p.history || []), Date.now() - 13 * 864e5))), card('En bref', el('p', `${players.length} joueurs`), el('p', `${total(midnight)} min aujourd’hui`), el('p', `${total(0)} min en tout`)),
      ranking('Aujourd’hui', midnight), ranking('7 derniers jours', Date.now() - 6048e5), ranking('Depuis le début', 0));
  }

  if (tab === 'users') {
    const search = input('🔎 Chercher un joueur'), list = el('div'), detail = el('div');
    const buttons = players.map(([k, p]) => el('button', name(k), () => show(k, p, detail)));
    search.oninput = () => buttons.forEach(b => b.hidden = !b.textContent.toLowerCase().includes(search.value.toLowerCase()));
    list.append(...buttons);
    const gift = input('Pépites', 'number', 50);
    add(card('Joueurs', search, list), card('🎁 Cadeau pour tous', gift, el('button', 'Donner à tout le monde', async () => {
      for (const [k] of players) await edit(k, p => p.chips = (p.chips || 0) + +gift.value);
      toast('Cadeau envoyé'); admin();
    })), detail);
    if (open) { const found = players.find(([k]) => k === open); if (found) show(...found, detail); }
  }

  if (tab === 'events') {
    const title = input('Nom'), from = input('', 'datetime-local', local(Date.now())), to = input('', 'datetime-local', local(Date.now() + 864e5)), reward = input('', 'number', 100);
    add(card('Nouvel événement', label('Nom', title), label('Début', from), label('Fin', to), label('Récompense (pépites)', reward), el('button', 'Créer', async () => {
      const ev = { name: title.value, start: +new Date(from.value), end: +new Date(to.value), reward: +reward.value };
      if (!ev.name || !(ev.end > ev.start)) return toast('Nom ou dates invalides.');
      await api('events/' + Date.now(), 'PUT', ev); admin();
    })), ...events.map(([id, ev]) => {
      const l = players.map(([k, p]) => [name(k), score(p, ev)]).sort((a, b) => b[1] - a[1]), top = Math.max(1, l[0]?.[1] || 0);
      return card(`${ev.name} ${Date.now() > ev.end ? '(terminé)' : ''}`, el('p', `${day(ev.start)} → ${day(ev.end)}, ${ev.reward} pépites`),
        ...l.map(([n, s]) => meter(`${n} : ${s}`, s / top)), danger('🗑️ Supprimer', async () => { await api('events/' + id, 'DELETE'); admin(); }));
    }));
  }

  if (tab === 'news') {
    const text = input('Ton message', 'text');
    add(card('Annonce à tous', el('p', 'Affichée à chacun quand l’appli tourne.'), text, el('button', 'Envoyer', async () => {
      if (!text.value) return;
      await api('config/news', 'PUT', { id: Date.now(), text: text.value }); toast('Annonce envoyée'); admin();
    })), card('Dernière annonce', el('p', CFG.news?.text || 'Aucune')));
  }

  if (tab === 'set') {
    const fields = [['site', 'Lien du site', 'url'], ['password', 'Mot de passe de la bande', 'text'], ['rate', 'Pépites par minute', 'number'], ['bonus', 'Bonus % par minute d’objectif', 'number'],
      ['penalty', 'Perte si on coupe (0.2 = 20 %)', 'number'], ['check', 'Contrôle « toujours là » (minutes)', 'number'], ['cost', 'Prix du pseudo (cookies)', 'number'], ['reminder', 'Heure du rappel', 'time'], ['message', 'Message du rappel', 'text']]
      .map(([key, text, type]) => [key, type, text, input(text, type, CFG[key] ?? '')]);
    add(card('Réglages du jeu', ...fields.map(f => label(f[2], f[3])), el('button', 'Enregistrer', async () => {
      await api('config', 'PATCH', Object.fromEntries(fields.map(([key, type, , i]) => [key, type === 'number' ? +i.value : i.value])));
      toast('Réglages enregistrés');
    })));
  }
}

function show(k, p, box) {
  const h = p.history || [];
  const amount = input('Quantité (négative pour retirer)', 'number'), pw = input('Nouveau mot de passe');
  const give = (field, text) => el('button', text, async () => {
    const n = +amount.value; if (!n) return toast('Indique une quantité.');
    await edit(k, s => { s[field] = Math.max(0, (s[field] || 0) + n); if (field === 'cookies' && n > 0) s.total = (s.total || 0) + n; });
    toast('Modifié'); admin(k);
  });
  const data = el('textarea'); data.value = JSON.stringify(p, null, 1);
  const raw = el('details'); raw.append(el('summary', 'Toutes les données'), data, el('button', 'Enregistrer les données', async () => {
    let n; try { n = JSON.parse(data.value); } catch { return toast('Format invalide.'); }
    await edit(k, s => { Object.keys(s).forEach(x => delete s[x]); Object.assign(s, n); }); toast('Enregistré'); admin(k);
  }));
  box.replaceChildren(
    card('👤 ' + decodeURIComponent(k), el('p', 'Mot de passe : ' + (p.pw || 'pas encore connu')), el('p', `${Math.floor(p.chips || 0)} pépites, ${fmt(p.cookies || 0)} cookies, ${p.minutes || 0} min`)),
    card('🎁 Donner ou retirer', amount, give('chips', 'Pépites'), give('cookies', 'Cookies')),
    card('📈 Révisions', chart(daily(h, p.since || h[0]?.start || Date.now())), ...h.slice(-20).reverse().map(x => el('p', `${day(x.start)} : ${x.min} min`))),
    card('🛠️ Compte', pw, el('button', 'Changer son mot de passe', async () => {
      if (pw.value.length < 4) return toast('Au moins 4 caractères.');
      await api('auth/' + k, 'PUT', await hash(decodeURIComponent(k), pw.value));
      await edit(k, s => s.pw = pw.value); toast('Mot de passe changé'); admin(k);
    }),
    danger('Remettre à zéro', async () => { await edit(k, s => { s.chips = s.cookies = s.total = s.minutes = 0; s.owned = s.owned.map(() => 0); s.boost = s.boost.map(() => 0); s.history = []; }); admin(k); }),
    danger('Supprimer le compte', async () => { for (const d of ['saves/', 'auth/', 'players/', 'subs/']) await api(d + k, 'DELETE'); admin(); }), raw));
  box.scrollIntoView({ behavior: 'smooth' });
}

// ----- Social et amis -----
const list = showPlayers, requests = el('div');
$('players').before(requests);
let selected = null, invite = null;
const goTo = tabName => document.querySelector(`[data-tab=${tabName}]`).click();
function addFriend(k) {
  S.friends = [...new Set([...(S.friends || []), k])];
  save(); toast('C’est envoyé ! Vous serez amis quand vous vous serez ajoutés tous les deux.'); showPlayers();
}
showPlayers = async animate => {
  await list(animate);
  if (!DB_URL || !user) return;
  try {
    const saves = Object.fromEntries(await rows('saves')), me = keyOf(user), asked = [];
    [...$('players').children].forEach(li => {
      const name = li.dataset.name, k = keyOf(name), p = saves[k] || {};
      if (k === me || li.querySelector('button')) return;
      const mine = (S.friends || []).includes(k), theirs = (p.friends || []).includes(me);
      const open = () => { selected = k; goTo('friends'); };
      if (theirs && !mine) asked.push([k, name]);
      if (mine && theirs) li.onclick = open;
      li.append(el('button', mine && theirs ? '👀 Voir' : mine ? '⏳ Envoyée' : theirs ? '🤝 Accepter' : '➕ Ajouter',
        e => { e.stopPropagation(); mine && theirs ? open() : mine ? toast('En attente : il doit t’ajouter aussi.') : addFriend(k); }));
    });
    requests.replaceChildren(...asked.map(([k, name]) => el('button', `🤝 ${name} veut être ton ami : accepter`, () => addFriend(k))));
  } catch { toast('Social indisponible : vérifie la connexion et les règles Firebase.'); }
};

async function showFriends() {
  if (!DB_URL) return $('friendList').replaceChildren(el('p', 'Les amis ont besoin de Firebase.'));
  try {
    const saves = Object.fromEntries(await rows('saves')), players = Object.fromEntries(await rows('players')), me = keyOf(user);
    const friends = (S.friends || []).filter(k => (saves[k]?.friends || []).includes(me));
    const name = k => players[k]?.name || decodeURIComponent(k);
    $('friendList').replaceChildren(...friends.map(k => el('button', '👤 ' + name(k), () => { selected = k; showFriends(); })));
    if (!friends.length) $('friendList').append(el('p', 'Pas encore d’ami : ajoute-en dans Social.'));
    $('friendCard').replaceChildren();
    if (!friends.includes(selected)) return;
    const k = selected, p = saves[k], c = el('div'); c.className = 'card';
    c.append(el('h3', '🪪 ' + name(k)),
      el('p', `⏱️ ${p.minutes || 0} min de révision`),
      el('p', `⚙️ ${fmt(FACTORIES.reduce((t, f, i) => t + f[2] * (p.owned?.[i] || 0) * 2 ** (p.boost?.[i] || 0), 0))} cookies/s`),
      el('p', `💎 ${fmt((p.history || []).reduce((t, h) => t + (h.chips || 0), 0))} pépites récoltées, ${fmt(p.chips || 0)} actuelles`),
      el('p', `🍪 ${fmt(p.cookies || 0)} cookies`),
      chart(daily(p.history, Date.now() - 6 * 864e5)),
      el('button', '📨 Proposer une révision ensemble', async () => {
        room = me;
        await api('g/inv-' + k, 'PUT', { from: me, name: user, t: Date.now() });
        toast('Invitation envoyée. Lance quand ton ami a accepté.'); watchGroup();
      }),
      danger('Supprimer cet ami', () => { S.friends = S.friends.filter(x => x !== k); selected = null; save(); showFriends(); }));
    $('friendCard').append(c);
  } catch { toast('Amis indisponibles pour le moment.'); }
}
$('friendsTab').addEventListener('click', showFriends);

// invitations reçues et salle d'attente
async function watchGroup() {
  if (!user || !DB_URL || run || document.hidden) return;
  try {
    const me = keyOf(user), inv = await api('g/inv-' + me);
    if (inv && Date.now() - inv.t < 6e5 && room !== inv.from) {
      if (invite !== inv.t) { invite = inv.t; notify(`${inv.name} te propose une révision ensemble (page Amis)`); }
      $('invite').replaceChildren(el('button', `✅ Réviser avec ${inv.name}`, async () => {
        join(inv.from); await api('g/inv-' + me, 'DELETE'); $('invite').replaceChildren();
      }));
    } else $('invite').replaceChildren();
    if (!room) return $('groupBox').replaceChildren();
    const g = await api('g/' + room) || {};
    const here = Object.entries(enc(g.m)).filter(([, t]) => Date.now() - t < 10000).map(([k]) => decodeURIComponent(k));
    const c = el('div'); c.className = 'card';
    c.append(el('h3', '👥 Salle d’attente'), el('p', here.join(', ') || 'Connexion…'),
      room === me ? el('button', '🚀 Lancer la fournée (+50 %)', launch) : el('p', 'En attente du lancement…'),
      el('button', 'Quitter le groupe', () => { room = null; $('groupBox').replaceChildren(); }));
    $('groupBox').replaceChildren(c);
  } catch {}
}
setInterval(watchGroup, 4000);

// ----- Fournée à plusieurs -----
let room = null, lastGo = 0;
function join(k) { room = k; toast('Groupe rejoint. Reste sur l’appli, ça démarre avec les autres.'); }
async function launch() {
  room = keyOf(user);
  const g = await api('g/' + room) || {};
  const n = [...new Set([room, ...Object.keys(enc(g.m)).filter(k => Date.now() - enc(g.m)[k] < 10000)])];
  if (n.length < 2) return toast('Demande à tes amis de rejoindre ta fournée depuis ta carte, puis relance.');
  await api('g/' + room, 'PUT', { m: Object.fromEntries(n.map(k => [decodeURIComponent(k), Date.now()])), go: Date.now(), n });
}
setInterval(async () => {
  if (!room || !user || document.hidden) return;
  try {
    await api(`g/${room}/m/${keyOf(user)}`, 'PUT', Date.now());
    const g = await api('g/' + room);
    if (!run && g.go && g.go !== lastGo && Date.now() - g.go < 15000) { lastGo = g.go; start(); run.group = g.go; }
    else if (run?.group && (g.stop === run.group || g.n.some(k => Date.now() - enc(g.m)[k] > 20000))) finish(Date.now());
  } catch {}
}, 3000);
const end = finish;
finish = t => {
  const g = run?.group, chips = S.chips, cookies = S.cookies;
  end(t);
  if (!g) return;
  const c = Math.round((S.chips - chips) / 2), k = (S.cookies - cookies) / 2;
  S.chips += c; S.cookies += k; S.total += k;
  if (c) S.history.at(-1).chips += c;
  save(); toast(`Bonus de groupe : +${c} pépites`);
  api(`g/${room}/stop`, 'PUT', g).catch(() => {});
};

// ----- Notifications et récompenses -----
async function watch() {
  if (!user || !DB_URL) return;
  try {
    if (!run) { await pull(); await loadCfg(); }
    if (CFG.news) once('news' + CFG.news.id, CFG.news.text);
    const now = new Date(), t = +now, saves = await rows('saves'), me = keyOf(user);
    if (CFG.reminder && now.toTimeString().slice(0, 5) >= CFG.reminder) once('day' + now.toDateString(), CFG.message || 'Va réviser !');
    for (const [id, ev] of await rows('events')) {
      once('new' + id, `Nouvel événement : ${ev.name}`);
      if (ev.end > t && ev.end - t < 864e5) once('j' + id, `${ev.name} finit dans moins d’un jour`);
      if (ev.end > t && ev.end - t < 36e5) once('h' + id, `${ev.name} finit dans moins d’une heure`);
      if (ev.end > t) continue;
      const best = saves.map(([k, p]) => [k, score(p, ev)]).sort((a, b) => b[1] - a[1])[0];
      once('end' + id, `${ev.name} terminé. ` + (best?.[1] ? `Gagnant : ${decodeURIComponent(best[0])}` : 'Aucun gagnant.'));
      if (!run && best?.[1] && best[0] === me && !(S.claimed || []).includes(id)) { S.claimed = [...(S.claimed || []), id]; S.chips += ev.reward; save(); party(); }
    }
    const ahead = (await rows('players')).filter(([, p]) => p.total > S.total).map(([k]) => k).filter(k => k !== me);
    const before = JSON.parse(localStorage.getItem('ahead:' + me));
    const passed = before && ahead.find(k => !before.includes(k));
    if (passed) notify(`${decodeURIComponent(passed)} vous double !`);
    localStorage.setItem('ahead:' + me, JSON.stringify(ahead));
  } catch {}
}
setInterval(watch, 30000);

// ----- Notifications push (serveur externe) -----
const VAPID = 'BINslFtvZmIGVhrFcJ7ssBIKYoTxU4rVua5A8GSRxUtMDh4m5I1kap7gB3bJPXQxtUkylU2rflMAkqOhswdgkAM';
async function subscribe() {
  if (localStorage.getItem('cf-notif-off') || !user || !DB_URL || window.Notification?.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(VAPID.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api('subs/' + keyOf(user), 'PUT', sub.toJSON());
    await (await caches.open('cf-me')).put('me', new Response(DB_URL + '/inbox/' + keyOf(user) + '.json'));
    localStorage.setItem('cf-push', 1);
  } catch { toast('Notifications push indisponibles sur cet appareil.'); }
}
const notifBtn = el('button'), muteBtn = $('mute');
notifBtn.className = 'ghost'; muteBtn.after(notifBtn);
const notifOn = () => window.Notification?.permission === 'granted' && !localStorage.getItem('cf-notif-off');
function states() {
  muteBtn.textContent = localStorage.getItem('cf-mute') ? '🔇 Sons : désactivés' : '🔊 Sons : activés ✅';
  notifBtn.textContent = window.Notification?.permission === 'denied' ? '🔕 Notifications : bloquées par le téléphone' : notifOn() ? '🔔 Notifications : activées ✅' : '🔕 Notifications : désactivées';
}
muteBtn.onclick = () => { localStorage.getItem('cf-mute') ? localStorage.removeItem('cf-mute') : localStorage.setItem('cf-mute', 1); states(); sound(660, 990); };
notifBtn.onclick = async () => {
  if (!window.Notification) return toast('Installe d’abord l’appli.');
  if (notifOn()) {
    localStorage.setItem('cf-notif-off', 1); localStorage.removeItem('cf-push');
    try { await api('subs/' + keyOf(user), 'DELETE'); } catch {}
  } else {
    localStorage.removeItem('cf-notif-off');
    if (await Notification.requestPermission() === 'granted') await subscribe();
  }
  states();
};
states();
document.querySelector('[data-tab=me]').addEventListener('click', () => { states(); subscribe(); });

// ----- Page Events -----
async function showEvents() {
  if (!DB_URL) return $('events').replaceChildren(el('p', 'Les events ont besoin de Firebase.'));
  try {
    const [events, saves] = [await rows('events'), await rows('saves')], now = Date.now();
    const opened = [...$('events').querySelectorAll('details[open]')].map(d => d.dataset.id);
    $('events').replaceChildren(...events.sort((a, b) => b[1].end - a[1].end).map(([id, ev]) => {
      const rank = saves.map(([k, p]) => [decodeURIComponent(k), score(p, ev)]).sort((a, b) => b[1] - a[1]);
      const c = el('details'), head = el('summary', ev.name), over = now > ev.end;
      c.className = 'card'; c.dataset.id = id; c.open = opened.includes(id);
      head.append(el('small', `🎁 ${ev.reward} pépites à gagner · ${over ? 'Terminé' : now < ev.start ? 'Bientôt' : '🔥 En cours'}`));
      c.append(head, el('p', 'But : gagner le plus de pépites pendant l’event.'), el('p', `Du ${day(ev.start)} au ${day(ev.end)}`),
        ...(over ? [el('h3', rank[0]?.[1] ? `👑 Gagnant : ${rank[0][0]}` : 'Aucun gagnant')] : []),
        ...rank.map(([n, s], i) => el('p', `${['🥇', '🥈', '🥉'][i] || i + 1 + '.'} ${n} : ${s} pépites`)));
      return c;
    }));
    if (!events.length) $('events').append(el('p', 'Aucun event pour le moment.'));
  } catch { toast('Events indisponibles pour le moment.'); }
}
$('eventsTab').addEventListener('click', showEvents);
setInterval(() => { if (user && !document.querySelector('[data-page=events]').hidden) showEvents(); }, 30000);
setTimeout(subscribe, 3000);
const out = $('logout').onclick;
$('logout').onclick = async () => {
  localStorage.removeItem('cf-push');
  try { await api('subs/' + keyOf(user), 'DELETE'); } catch {}
  out();
};

// ----- Actualisation -----
const VERSION_FILES = ['index.html', 'style.css', 'app.js', 'extra.js', 'config.js'];
const version = () => Promise.all(VERSION_FILES.map(f => fetch(f, { cache: 'no-cache' }).then(r => { if (!r.ok) throw 1; return r.text(); }))).then(t => t.join(''));
let loaded = null;
version().then(v => loaded = v).catch(() => {});

// recharge l'appli si une nouvelle version est en ligne (jamais pendant une fournée ou une saisie)
async function update() {
  if (run || document.hidden || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  try { const v = await version(); if (loaded && v !== loaded) location.reload(); else loaded = v; } catch {}
}
// rafraîchit la page affichée
async function refresh() {
  if (!user || run || $('app').hidden) return;
  await pull(); await loadCfg();
  render(); renderShop(); profile(); publish();
  if (!document.querySelector('[data-page=social]').hidden) showPlayers();
  if (!document.querySelector('[data-page=events]').hidden) showEvents();
  if (!document.querySelector('[data-page=friends]').hidden) showFriends();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { update(); refresh(); } });
addEventListener('online', refresh);
setInterval(update, 5 * 60000);
all('[data-tab]').forEach(t => t.addEventListener('click', () => { if (t.dataset.tab === 'shop' || t.dataset.tab === 'me') pull().then(() => { renderShop(); profile(); }); }));
const reloadBtn = el('button', '🔄 Actualiser l’appli', () => location.reload());
reloadBtn.className = 'ghost'; $('logout').before(reloadBtn);
