// Following: clubs, players, competitions and nations you follow. Their news comes into the Following feed (with a
// panel of how each is doing), never My Club; a ☆ on their screens toggles it.
(function () {
  const FM = window.FM,
    UI = FM.UI,
    U = FM.U,
    W = FM.W,
    C = UI.C;
  const S = () => FM.S;
  const esc = U.esc;
  const KINDS = { club: 'clubs', player: 'players', comp: 'comps', nation: 'nations' };

  UI.follows = () => FM.News.follows();
  UI.isFollowing = (kind, id) => UI.follows()[KINDS[kind]].includes(id);
  UI.followBtn = (kind, id, small) => {
    if (!S().user) return '';
    const on = UI.isFollowing(kind, id);
    return `<button class="btn sm ${on ? 'pri' : ''}" ${small ? 'style="padding:4px 10px"' : ''} data-act="follow" data-k="${kind}" data-id="${esc(id)}">${on ? '★ Following' : '☆ Follow'}</button>`;
  };
  UI.acts.follow = (d, el) => {
    const f = UI.follows(),
      list = f[KINDS[d.k]],
      on = list.includes(d.id);
    f[KINDS[d.k]] = on ? list.filter((x) => x !== d.id) : list.concat(d.id);
    UI.save();
    if (el) {
      el.classList.toggle('pri', !on);
      el.textContent = on ? '☆ Follow' : '★ Following';
    }
    UI.toast(on ? 'No longer following' : 'Following: their news comes into your Following feed');
  };

  // How each followed club, player, competition and nation is doing, above their news
  UI.followingPanel = function () {
    const s = S(),
      f = UI.follows(),
      rows = [];
    for (const id of f.clubs) {
      const c = s.clubs[id];
      if (!c) continue;
      const comp = c.comp && s.comps[c.comp],
        pos = comp && comp.table && comp.table[id] ? W.position(id) : null;
      rows.push(
        `<div class="row small tap" data-act="clubView" data-id="${id}" style="padding:7px 0;border-top:1px solid var(--line);gap:8px">${C.crest(c, 20)}<span class="grow ellip">${esc(c.name)}</span><span class="dim">${pos ? `${U.ordinal(pos)} · ${U.pts(comp.table[id].pts)}` : comp ? esc(comp.name) : ''}</span><span class="tiny dim" style="margin-left:6px">${esc(FM.Season.confLabel(c))}</span></div>`,
      );
    }
    for (const id of f.players) {
      const p = s.players[id];
      if (!p) continue;
      const c = p.clubId && s.clubs[p.clubId];
      const st = p.season;
      rows.push(
        `<div class="row small tap" data-act="player" data-id="${id}" style="padding:7px 0;border-top:1px solid var(--line);gap:8px">${C.pos(p)}<span class="grow ellip">${esc(W.name(p))} <span class="tiny dim">${c ? esc(c.name) : p.retired ? 'retired' : 'free agent'}</span></span><span class="dim">${p.pos === 'GK' ? `${st.apps} apps · ${st.cs || 0} CS` : `${st.apps} apps · ${st.goals}${st.ast}`}</span></div>`,
      );
    }
    for (const id of f.comps) {
      const comp = s.comps[id];
      if (!comp) continue;
      const top = comp.table && Object.entries(comp.table).sort((a, b) => b[1].pts - a[1].pts)[0];
      rows.push(
        `<div class="row small tap" data-act="leagueGo" data-id="${id}" style="padding:7px 0;border-top:1px solid var(--line);gap:8px"><span>${UI.ico('trophy')}</span><span class="grow ellip">${esc(comp.name)}</span><span class="dim">${top && s.clubs[top[0]] ? `${esc(s.clubs[top[0]].name)} lead · ${U.pts(top[1].pts)}` : ''}</span></div>`,
      );
    }
    for (const id of f.nations) {
      const t = s.nteams && s.nteams[id];
      if (!t) continue;
      rows.push(
        `<div class="row small tap" data-act="nation" data-id="${id}" style="padding:7px 0;border-top:1px solid var(--line);gap:8px"><span>${C.flag(t.code)}</span><span class="grow ellip">${esc(t.name)}</span><span class="dim">World #${FM.Intl.ranked().indexOf(t) + 1}</span></div>`,
      );
    }
    return rows.length
      ? `<div class="card flat" style="padding:4px 12px;margin-bottom:10px">${rows.join('')}</div>`
      : '<div class="empty">You aren\'t following anyone yet. Tap ☆ Follow on a club, player, league or nation.</div>';
  };
  UI.acts.leagueGo = (d) => {
    UI.sub.league = d.id;
    UI.go('league');
  };

  // ----- Find anything: one box for players, clubs, nations, competitions and managers, each a tap from its page -----
  // (accents and the letters that do not decompose are folded, so "odegaard" finds Ødegaard)
  const fold = (t) =>
    String(t)
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[đð]/g, 'd')
      .replace(/ø/g, 'o')
      .replace(/ł/g, 'l')
      .replace(/ı/g, 'i');
  const GROUPS = [
    ['club', 'Clubs', 'clubView'],
    ['player', 'Players', 'player'],
    ['nation', 'National teams', 'nation'],
    ['comp', 'Competitions', 'lnkComp'],
    ['manager', 'Managers', 'manager'],
  ];
  const SHOWN = 8;
  let index = null;
  // built when the search is opened. rank orders equal matches by what anyone knows (yours first, then the bigger club),
  // never by a player's ability, which only scouting reveals
  function buildIndex() {
    const s = S(),
      out = { club: [], player: [], nation: [], comp: [], manager: [] },
      mine = s.user.clubId,
      weight = (c) => (c ? (c.id === mine ? 1000 : c.rep) : 0),
      add = (kind, id, name, rank, extra = '') =>
        out[kind].push({ id, rank, key: fold(`${name} ${extra}`), name: fold(name) });
    for (const c of Object.values(s.clubs)) if (c.sim !== 'nation') add('club', c.id, c.name, weight(c), c.city);
    for (const p of Object.values(s.players))
      if (!p.retired) add('player', p.id, W.name(p), weight(p.clubId && s.clubs[p.clubId]), W.knownAs(p) || '');
    for (const t of Object.values(s.nteams || {})) add('nation', t.id, t.name, t.rep || 0);
    for (const c of Object.values(s.comps)) if (c.type !== 'friendly') add('comp', c.id, c.name, c.rep || 0);
    for (const c of Object.values(s.clubs)) {
      const m = c.manager && s.staff[c.manager];
      if (m && m.role === 'Manager') add('manager', m.id, W.name(m), weight(c));
    }
    return out;
  }
  // every word typed must be there, and a match at the start of a word beats one inside it
  function matches(list, words) {
    const hits = [];
    for (const e of list) {
      if (!words.every((w) => e.key.includes(w))) continue;
      const at = e.name.startsWith(words[0]) || e.name.includes(' ' + words[0]) ? 1 : 0;
      hits.push([at, e]);
    }
    return hits.sort((a, b) => b[0] - a[0] || b[1].rank - a[1].rank).map((h) => h[1]);
  }
  function findRow(kind, act, id) {
    const s = S();
    let icon = '',
      name = '',
      sub = '';
    if (kind === 'club') {
      const c = s.clubs[id],
        comp = c.comp && s.comps[c.comp];
      icon = C.crest(c, 24);
      name = c.name;
      sub = comp ? comp.name : c.city;
    } else if (kind === 'player') {
      const p = s.players[id],
        c = p.clubId && s.clubs[p.clubId];
      icon = C.pos(p);
      name = W.name(p);
      sub = `${C.flag(p.nat)} ${W.age(p)} · ${c ? esc(c.name) : 'free agent'}`;
    } else if (kind === 'nation') {
      const t = s.nteams[id];
      icon = `<span>${C.flag(t.code)}</span>`;
      name = t.name;
    } else if (kind === 'comp') {
      icon = `<span>${UI.ico('trophy')}</span>`;
      name = s.comps[id].name;
    } else {
      const m = s.staff[id],
        c = Object.values(s.clubs).find((x) => x.manager === id);
      icon = `<span>${UI.ico('shirt')}</span>`;
      name = W.name(m);
      sub = c ? esc(c.name) : '';
    }
    // (a player's line is built above with its parts already escaped; the rest are plain names)
    const line = kind === 'player' || kind === 'manager' ? sub : esc(sub);
    return `<div class="row tap findrow" role="button" tabindex="0" data-act="${act}" data-id="${esc(id)}">${icon}<div class="grow" style="min-width:0"><div class="ellip">${esc(name)}</div>${line ? `<div class="tiny dim ellip">${line}</div>` : ''}</div></div>`;
  }
  UI.findResults = function (text) {
    const words = fold(text).split(/\s+/).filter(Boolean);
    if (words.join('').length < 2) return '<div class="empty">Type at least two letters of a name.</div>';
    if (!index) index = buildIndex();
    const html = GROUPS.map(([kind, title, act]) => {
      const hits = matches(index[kind], words);
      if (!hits.length) return '';
      const more = hits.length - SHOWN;
      return `<div class="h3" style="margin:12px 0 4px">${title}</div><div class="card flat" style="padding:2px 12px">${hits
        .slice(0, SHOWN)
        .map((h) => findRow(kind, act, h.id))
        .join(
          '',
        )}</div>${more > 0 ? `<div class="tiny dim">and ${more.toLocaleString()} more: type more of the name</div>` : ''}`;
    }).join('');
    return html || '<div class="empty">Nothing by that name.</div>';
  };
  let findT = 0;
  UI.acts.findText = (d, el) => {
    clearTimeout(findT);
    findT = setTimeout(() => {
      const box = document.getElementById('find-out');
      if (box) box.innerHTML = UI.findResults(el.value);
    }, 150);
  };
  UI.acts.find = () => {
    index = null;
    const sheet = UI.sheet(
      `<input type="search" class="findbox" data-input="findText" placeholder="Player, club, nation, competition or manager" aria-label="Search the game" autocomplete="off"><div id="find-out">${UI.findResults('')}</div>`,
      { full: true, title: 'Search' },
    );
    const input = sheet.querySelector('.findbox');
    if (input) input.focus();
  };
})();
