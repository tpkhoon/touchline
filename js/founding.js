// FM.Found — founding your own club (the new-career screen's "create a club"): a new club takes a league place from one that
// folds, so league sizes, fixtures and cups stay as they are. The old club keeps its own past; the new one starts with none.
(() => {
  const FM = (window.FM = window.FM || {});
  const F = (FM.Found = {});

  // What the money behind the new club is like: where its reputation sits among the league's clubs, and what that buys
  F.SIZES = [
    {
      id: 'small',
      label: 'Humble',
      desc: 'The smallest club in the division, with little money.',
      budget: 0.7,
      fac: 1,
    },
    { id: 'mid', label: 'Solid', desc: 'A lower mid-table side with a sensible budget.', budget: 1, fac: 2 },
    { id: 'backed', label: 'Backed', desc: 'Money behind it: expected in the top half.', budget: 1.5, fac: 3 },
  ];
  F.IDENTITIES = ['fan', 'youth', 'selling', 'oil'];
  F.CAPS = [1500, 3000, 6000, 10000, 18000, 30000, 45000];

  const leagueOf = (id) => FM.D.LEAGUES.find((l) => l.id === id);
  // The clubs that can make way: not a B team, not a club with a B team, not one with a signing rule of its own
  F.replaceable = function (leagueId) {
    const D = FM.D,
      l = leagueOf(leagueId);
    if (!l) return [];
    const parents = new Set(D.allClubRows().map((r) => r[9]));
    return D[l.clubs].filter((r) => !r[9] && !parents.has(r[1]) && !D.CLUB_POLICY[r[1]]).sort((a, b) => a[6] - b[6]);
  };

  // The reputation a size gives in a league, from the clubs that stay
  F.repFor = function (leagueId, sizeId, replace) {
    const l = leagueOf(leagueId);
    const reps = FM.D[l.clubs]
      .filter((r) => !r[9] && r[1] !== replace)
      .map((r) => r[6])
      .sort((a, b) => a - b);
    const at = (q) => reps[Math.min(reps.length - 1, Math.floor(q * reps.length))];
    const rep = sizeId === 'small' ? reps[0] - 1 : sizeId === 'backed' ? at(0.75) + 2 : at(0.5) - 2;
    return Math.round(Math.max(20, Math.min(95, rep)));
  };

  const text = (v, max) =>
    FM.U.clean(v || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max);

  // The form's fields made safe, and what is still wrong with them (empty when the club can be founded)
  F.check = function (spec) {
    const D = FM.D,
      s = {
        ...spec,
        name: text(spec.name, 28),
        short: text(spec.short, 4).toUpperCase(),
        city: text(spec.city, 24),
        nick: text(spec.nick, 20),
        stadium: text(spec.stadium, 32),
      };
    const errors = [];
    if (s.name.length < 3) errors.push(['name', 'Give the club a name of at least 3 characters.']);
    else if (D.allClubRows().some((r) => r[1] !== s.replace && r[0].toLowerCase() === s.name.toLowerCase()))
      errors.push(['name', 'Another club already has that name.']);
    if (!/^[A-Z]{3,4}$/.test(s.short)) errors.push(['short', 'The short name is 3 or 4 letters, such as ATH.']);
    if (!s.city) errors.push(['city', 'Say which town or city the club is from.']);
    if (!F.replaceable(s.league).some((r) => r[1] === s.replace))
      errors.push(['replace', 'Choose the club that makes way.']);
    return { spec: s, errors };
  };

  // Where a founded club plays: the ground of the club it replaced (the map data is by club code and is not saved)
  F.adoptGeo = function (S) {
    const G = FM.D.GEO;
    if (!G) return;
    for (const c of Object.values(S.clubs || {}))
      if (c.geoFrom && G[c.geoFrom]) G[c.id.replace(/^c_/, '')] = G[c.geoFrom];
  };

  // Every mention of one id (a value or a key) made another, in place
  const swap = (root, map, skip) => {
    const seen = new Set(),
      stack = [root];
    while (stack.length) {
      const o = stack.pop();
      if (!o || typeof o !== 'object' || seen.has(o)) continue;
      seen.add(o);
      for (const k of Object.keys(o)) {
        if (o === root && skip.includes(k)) continue;
        let v = o[k];
        if (typeof v === 'string' && map.has(v)) o[k] = v = map.get(v);
        if (map.has(k) && !Array.isArray(o)) {
          o[map.get(k)] = v;
          delete o[k];
        }
        if (v && typeof v === 'object') stack.push(v);
      }
    }
  };

  // The old club folds: its players are free agents (its loans end where the players are)
  const fold = (old) => {
    const S = FM.S,
      W = FM.W;
    for (const p of Object.values(S.players)) {
      if (p.retired) continue;
      if (p.loan && p.loan.from === old.id) p.loan = undefined;
      if (p.clubId !== old.id) continue;
      const parent = p.loan && S.clubs[p.loan.from];
      p.loan = undefined;
      p.team = undefined;
      p.listed = false;
      p.loanListed = false;
      if (parent) W.startSpell(p, parent.id);
      else {
        W.spell(p).to = S.year - 1;
        p.clubId = null;
      }
    }
    if (old.rival && S.clubs[old.rival]) S.clubs[old.rival].rival = S.clubs[old.rival].derby = null;
    old.rival = old.derby = old.manager = null;
    old.comp = null;
    old.dissolved = S.year;
    old.sim = 'minimal'; // (with no league it is nobody's buyer)
    W.rosterVer++;
  };

  // A local derby for the new club, as the world's neighbours have one: the nearest club with no rival of its own, from the same
  // division first. The two have no past, only a beginning.
  const neighbour = (c) => {
    const S = FM.S,
      L = FM.Lore;
    if (!L || !L.nearest) return;
    const free = L.nearest(c, 6, L.LOCAL_KM)
      .map((x) => x.c)
      .filter((o) => !o.rival && !o.parent && !o.dissolved && o.comp);
    const o = free.find((x) => x.comp === c.comp) || free[0];
    if (!o) return;
    const word = o.comp === c.comp ? 'Derby' : 'Rivalry';
    c.rival = o.id;
    o.rival = c.id;
    c.derby = o.derby = c.city === o.city ? `The ${c.city} ${word}` : `${[c.city, o.city].sort().join('–')} ${word}`;
    if (S.lore && S.lore.rivals)
      S.lore.rivals[L.pairKey(c.id, o.id)] = {
        origin: `Neighbours since ${S.year}, when ${c.name} were founded`,
        since: S.year,
        h2h: { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 },
      };
  };

  // Found the club in the world as it stands, before the career begins (call it before W.takeCharge). Returns the new club.
  F.found = function (raw) {
    const S = FM.S,
      W = FM.W,
      D = FM.D,
      { spec, errors } = F.check(raw);
    if (errors.length) throw new Error(errors[0][1]);
    const old = S.clubs['c_' + spec.replace];
    if (!old || !old.comp) throw new Error('That club is not in the league');
    const comp = S.comps[old.comp];
    const size = F.SIZES.find((x) => x.id === spec.size) || F.SIZES[1];
    const used = new Set(D.allClubRows().map((r) => r[1]));
    const taken = (code) => !!S.clubs['c_' + code] || used.has(code);
    let code = spec.short;
    for (let i = 2; taken(code); i++) code = spec.short + i;

    const oldId = old.id,
      oldCode = spec.replace;
    const rep = F.repFor(spec.league, size.id, oldCode);
    fold(old);
    D.CLUB_INFO[code] = [spec.short, spec.nick, S.year, spec.crest || null];
    const identity = F.IDENTITIES.includes(spec.identity) ? spec.identity : 'fan';
    const c = W.mkClub(
      [
        spec.name,
        code,
        spec.city,
        spec.colors[0],
        spec.colors[1],
        identity,
        rep,
        spec.stadium || `${spec.city} Stadium`,
        spec.cap || 6000,
      ],
      comp.id,
      comp.nat,
      comp.sim,
    );
    comp.clubs.pop(); // (the swap below puts it in the old club's own place)
    c.short = spec.short;
    c.nick = spec.nick; // (the manager's own choice, whatever colours go with it)
    c.founded = S.year;
    c.byUser = true;
    c.geoFrom = oldCode;
    c.budget = Math.round((c.budget * size.budget) / 1e5) * 1e5;
    c.balance = c.budget * 2.5 + 4e6 * size.budget;
    for (const k of ['training', 'academy', 'medical'])
      c.facilities[k] = Math.min(5, size.fac + (identity === 'youth' && k === 'academy' ? 2 : 0));

    // the old club's place is the new one's: fixtures, cups, calendar. History (the archive, records, careers) is left.
    comp.rules = JSON.parse(JSON.stringify(comp.rules)); // (the static rules are shared; conferences list clubs by code)
    swap(comp.rules, new Map([[oldCode, code]]), []);
    swap(S, new Map([[oldId, c.id]]), ['clubs', 'players', 'archive', 'retired', 'records', 'lore', 'news', 'staff']);
    F.adoptGeo(S);
    if (FM.Lore && FM.Lore.addClub) FM.Lore.addClub(c);
    neighbour(c);
    if (FM.Youth && FM.Youth.assign) FM.Youth.assign(c);
    W.rosterVer++;
    return c;
  };

  // The first entry in the new club's feed
  F.announce = function (c) {
    const S = FM.S,
      old = S.clubs['c_' + c.geoFrom],
      comp = S.comps[c.comp];
    FM.News.add({
      type: 'world',
      title: `${c.name} are born`,
      body: `A new club from ${c.city} takes ${old ? `the place ${old.name} leave behind` : 'a place'} in the ${comp.name}. Nothing is written about it yet.${c.rival ? ` The ${S.clubs[c.rival].name} supporters down the road have already noticed: meet the ${c.derby.replace(/^The /, '')}.` : ''}`,
      clubId: c.id,
      big: true,
      keep: true,
    });
  };
})();
