const ADMIN = 'cb21c378554e194b054ce6dc968dee6907c581e053fd3083657420ca2a00591d';
const el = (tag, text = '', click) => { const e = document.createElement(tag); e.textContent = text; if (click) e.onclick = click; return e; };
const input = (hint, type = 'text', value = '') => Object.assign(document.createElement('input'), { placeholder: hint, type, value });
const rows = async path => DB_URL ? Object.entries(await api(path) || {}) : [];
const day = t => new Date(t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const score = (s, ev) => (s.history || []).filter(h => h.start >= ev.start && h.start < ev.end).reduce((t, h) => t + (h.chips || 0), 0);
function notify(msg) {
  toast(msg);
  if (!run && !localStorage.getItem('cf-push') && window.Notification?.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('Cookie Focus 🍪', { body: msg, icon: 'icon-192.png' }));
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

async function admin() {
  if (!DB_URL) return toast('L’admin a besoin de Firebase (config.js).');
  await loadCfg();
  const box = $('login'), detail = el('div');
  const site = input('Lien du site', 'url', CFG.site), cost = input('Prix du pseudo', 'number', CFG.cost), bonus = input('Bonus % par minute', 'number', CFG.bonus),
    hour = input('Heure du rappel', 'time', CFG.reminder || ''), msg = input('Message du rappel', 'text', CFG.message || '');
  const title = input('Nom de l’événement'), from = input('Début', 'datetime-local'), to = input('Fin', 'datetime-local'), reward = input('Récompense (pépites)', 'number', 100);
  const events = await rows('events'), players = await rows('saves');
  const card = (name, ...kids) => { const c = el('div'); c.className = 'card'; c.append(el('h3', name), ...kids); return c; };
  const label = (t, field) => { const l = el('label', t); l.append(field); return l; };
  const totals = players.map(([k, p]) => [decodeURIComponent(k), p.minutes || 0]).sort((a, b) => b[1] - a[1]);
  const top = Math.max(1, ...totals.map(t => t[1]));
  box.className = 'screen admin';
  box.replaceChildren(el('h2', '👑 Admin'),
    card('⚙️ Réglages', label('Lien du site', site), label('Prix du pseudo (cookies)', cost), label('Bonus % par minute', bonus), label('Heure du rappel', hour), label('Message du rappel', msg),
      el('button', 'Enregistrer', async () => { await api('config', 'PUT', { site: site.value, cost: +cost.value, bonus: +bonus.value, reminder: hour.value, message: msg.value }); toast('Réglages enregistrés'); })),
    card('🏆 Événements', label('Nom', title), label('Début', from), label('Fin', to), label('Récompense (pépites)', reward),
      el('button', 'Créer (le plus de pépites gagne)', async () => {
        const ev = { name: title.value, start: +new Date(from.value), end: +new Date(to.value), reward: +reward.value };
        if (!ev.name || !(ev.end > ev.start)) return toast('Nom ou dates invalides.');
        await api('events/' + Date.now(), 'PUT', ev); admin();
      }),
      ...events.map(([id, ev]) => el('button', `🗑️ ${ev.name} (fin ${day(ev.end)})`, async () => { await api('events/' + id, 'DELETE'); admin(); }))),
    card('📊 Minutes par joueur', ...totals.map(([n, m]) => { const p = el('p', `${n} : ${m} min`); p.className = 'meter'; p.style.setProperty('--w', 100 * m / top + '%'); return p; })),
    card('👥 Fiche d’un joueur', ...players.map(([k, p]) => el('button', decodeURIComponent(k), () => show(k, p, detail))), detail),
    el('button', 'Quitter l’admin', () => location.reload()));
}

function show(k, p, box) {
  const per = {}, h = p.history || [];
  h.forEach(x => { const d = new Date(x.start).toLocaleDateString('fr-FR'); per[d] = (per[d] || 0) + x.min; });
  const graph = el('div'); graph.id = 'graph';
  const max = Math.max(1, ...Object.values(per));
  Object.entries(per).forEach(([d, m]) => { const b = el('i', '', () => toast(`${d} : ${m} min`)); b.style.height = 100 * m / max + 'px'; graph.append(b); });
  const data = el('textarea'); data.value = JSON.stringify({ ...p, history: h }, null, 1);
  box.replaceChildren(el('h3', decodeURIComponent(k)), el('p', 'Mot de passe : ' + (p.pw || 'pas encore connu')), graph,
    ...h.slice().reverse().map(x => el('p', `${day(x.start)} : ${x.min} min, ${x.chips || 0} pépites`)),
    el('p', 'Toutes les données (modifiables, y compris "pw") :'), data,
    el('button', 'Enregistrer ce joueur', async () => {
      let n; try { n = JSON.parse(data.value); } catch { return toast('Format invalide.'); }
      n.upd = Date.now();
      if (n.pw !== p.pw) await api('auth/' + k, 'PUT', await hash(decodeURIComponent(k), n.pw));
      await api('saves/' + k, 'PUT', n); toast('Joueur modifié');
    }),
    el('button', 'Supprimer ce joueur', async () => { if (data.dataset.sure) { for (const d of ['saves/', 'auth/', 'players/']) await api(d + k, 'DELETE'); admin(); } else { data.dataset.sure = 1; toast('Touche encore pour confirmer.'); } }));
}

// ----- Amis et cartes -----
const list = showPlayers, card = el('div'), evBox = el('div');
const groupBtn = el('button', 'Lancer la fournée de groupe (+50 %)', launch);
$('players').before(evBox); $('players').after(card, groupBtn);
showPlayers = async animate => {
  await list(animate);
  if (!DB_URL) return;
  const saves = Object.fromEntries(await rows('saves')), me = keyOf(user);
  [...$('players').children].forEach(li => {
    const k = keyOf(li.dataset.name), p = saves[k];
    if (k === me || !p) return;
    const mine = (S.friends || []).includes(k), mutual = mine && (p.friends || []).includes(me);
    li.append(el('button', mutual ? '🪪' : mine ? '⏳' : (p.friends || []).includes(me) ? '🤝' : '➕', () => {
      if (!mine) { S.friends = [...(S.friends || []), k]; save(); return showPlayers(); }
      if (!mutual) return toast('En attente : ton copain doit t’ajouter aussi.');
      card.replaceChildren(el('h3', li.dataset.name),
        el('p', `${p.minutes} min de révision, ${fmt(FACTORIES.reduce((t, f, i) => t + f[2] * p.owned[i] * 2 ** p.boost[i], 0))} cookies/s`),
        el('p', `${fmt((p.history || []).reduce((t, h) => t + h.chips, 0))} pépites récoltées, ${fmt(p.chips)} actuelles, ${fmt(p.cookies)} cookies`),
        el('button', 'Rejoindre sa fournée de groupe', () => join(k)));
    }));
  });
  const all = Object.entries(saves);
  evBox.replaceChildren(...(await rows('events')).map(([, ev]) => {
    const best = all.map(([k, p]) => [decodeURIComponent(k), score(p, ev)]).sort((a, b) => b[1] - a[1])[0];
    return el('p', `🏆 ${ev.name} : ${ev.reward} pépites, du ${day(ev.start)} au ${day(ev.end)}. ${best?.[1] ? (Date.now() > ev.end ? 'Gagnant : ' : 'En tête : ') + best[0] + ' (' + best[1] + ')' : ''}`);
  }));
};

// ----- Fournée à plusieurs -----
let room = null, lastGo = 0;
function join(k) { room = k; toast('Groupe rejoint. Reste sur l’appli, ça démarre avec les autres.'); }
async function launch() {
  room = keyOf(user);
  const g = await api('g/' + room) || {};
  const n = [...new Set([room, ...Object.keys(g.m || {}).filter(k => Date.now() - g.m[k] < 10000)])];
  if (n.length < 2) return toast('Demande à tes amis de rejoindre ta fournée depuis ta carte, puis relance.');
  await api('g/' + room, 'PUT', { m: Object.fromEntries(n.map(k => [k, Date.now()])), go: Date.now(), n });
}
setInterval(async () => {
  if (!room || !user || document.hidden) return;
  try {
    await api(`g/${room}/m/${keyOf(user)}`, 'PUT', Date.now());
    const g = await api('g/' + room);
    if (!run && g.go && g.go !== lastGo && Date.now() - g.go < 15000) { lastGo = g.go; start(); run.group = g.go; }
    else if (run?.group && (g.stop === run.group || g.n.some(k => Date.now() - g.m[k] > 20000))) finish(Date.now());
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
  if (!user || !DB_URL || window.Notification?.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(VAPID.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await api('subs/' + keyOf(user), 'PUT', sub.toJSON());
    await (await caches.open('cf-me')).put('me', new Response(DB_URL + '/inbox/' + keyOf(user) + '.json'));
    localStorage.setItem('cf-push', 1);
  } catch { toast('Notifications push indisponibles sur cet appareil.'); }
}
$('mute').after(el('button', '🔔 Activer les notifications', async () => {
  if (!window.Notification) return toast('Installe d’abord l’appli.');
  if (await Notification.requestPermission() === 'granted') { await subscribe(); toast('Notifications activées'); }
}));
setTimeout(subscribe, 3000);
const out = $('logout').onclick;
$('logout').onclick = async () => {
  localStorage.removeItem('cf-push');
  try { await api('subs/' + keyOf(user), 'DELETE'); } catch {}
  out();
};
