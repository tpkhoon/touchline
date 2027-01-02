// Season loop: matchdays, results, finances, facilities, living world, season end. Player development, youth
// intake and retirement are in careers.js.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W;
  const Sea = (FM.Season = {});

  Sea.today = () => FM.S.calendar[FM.S.day];
  // League round the current day belongs to (cup days count as the round they follow)
  Sea.leagueRound = function () {
    const cal = FM.S.calendar;
    for (let d = Math.min(FM.S.day, cal.length - 1); d >= 0; d--) if (cal[d].type === 'league') return cal[d].round;
    return 0;
  };
  // The season's progress on the 22-round scale the calendar was designed on (windows, mid-season review, ...)
  Sea.baseRound = () => W.baseRound(Sea.leagueRound());
  // League games a club's league has played so far (leagues of different sizes play on different days)
  Sea.gamesPlayed = function (clubId) {
    const c = clubId && FM.S.clubs[clubId],
      comp = c && FM.S.comps[c.comp];
    if (!(comp && comp.fixtures)) return Sea.baseRound();
    // (the rounds before today's league day, and today's own once it has been played: the day does not move on until you
    // continue, so the match you have just played would otherwise not count)
    const r = Sea.leagueRound(),
      k = W.roundOn(comp, r),
      today = k >= 0 && comp.fixtures[k] ? comp.fixtures[k] : [];
    return W.roundsBefore(comp, r) + (today.some((f) => f.res && (f.h === clubId || f.a === clubId)) ? 1 : 0);
  };
  // Days by the calendar, not by matchdays: the day of the season it is (day 1 is the first day of pre-season) and, as a clock for the
  // sim, the day number of the calendar entry now (every entry has a date, W.dateCalendar: dn)
  // (S.dnNow: the date between two days with something on, when a sim by days has stopped on a quiet day; otherwise it is the date of
  // the day the calendar is at)
  Sea.dnToday = () => {
    const S = FM.S,
      cal = S.calendar || [],
      e = cal[Math.min(S.day, cal.length - 1)];
    if (S.dnNow != null && e && e.dn != null && S.dnNow < e.dn) return S.dnNow;
    return e && e.dn != null ? e.dn : S.day;
  };
  // The next calendar day (today included) that satisfies pred (a calendar entry), by the calendar's own dates: { idx, entry, dn, days,
  // date, text }. days is the days of the calendar between now and then (a week between two league rounds is seven), never the count of
  // entries, which is what the screens counted before; text says it ("today", "tomorrow", "Mon 16 Nov, in 13 days"). Null: there is none.
  Sea.nextWhere = (pred) => {
    const S = FM.S,
      cal = S.calendar || [],
      now = Sea.dnToday();
    for (let i = Math.min(S.day, cal.length); i < cal.length; i++) {
      const e = cal[i];
      if (!pred(e)) continue;
      const dn = e.dn != null ? e.dn : null,
        days = dn != null ? Math.max(0, dn - now) : null;
      const date = dn != null ? W.dateText(dn) : '';
      const text =
        days == null
          ? `in ${U.plural(i - S.day, 'matchday')}`
          : days === 0
            ? 'today'
            : days === 1
              ? `tomorrow (${date})`
              : `${date}, in ${U.plural(days, 'day')}`;
      return { idx: i, entry: e, dn, days, date, text };
    }
    return null;
  };
  Sea.dayNo = (cal) => {
    const first = (FM.S.calendar || [])[0],
      dn = cal && cal.dn != null ? cal.dn : Sea.dnToday();
    return first && first.dn != null ? dn - first.dn + 1 : FM.S.day + 1;
  };
  // "Matchday 12" for our league (or the first league with a game that day)
  Sea.matchdayLabel = function (cal) {
    const c = W.employed() && W.userClub(),
      comp = c && FM.S.comps[c.comp];
    const k = comp ? W.roundOn(comp, cal.round) : -1;
    return k >= 0
      ? `Matchday ${k + 1}/${comp.fixtures.length}`
      : comp
        ? 'Other leagues play'
        : `Matchday ${cal.round + 1}`;
  };
  Sea.windowOpen = () => {
    const c = Sea.today();
    return !!c && c.type !== 'playoff' && c.type !== 'tourn' && D.WINDOW_ROUNDS.includes(Sea.baseRound());
  };
  // The best academy of the season: the club whose own graduates (twenty-three or younger) played the most senior games for any
  // top-flight club, at least five of them. Returns {club, n, games} or null.
  Sea.bestAcademy = () => {
    const S = FM.S,
      by = {};
    for (const p of Object.values(S.players)) {
      if (p.retired || !p.youth || !p.clubId || p.season.apps < 5 || W.age(p) > 23) continue;
      const c = S.clubs[p.clubId],
        comp = c && S.comps[c.comp];
      if (!comp || comp.tier !== 1 || !S.clubs[p.youth]) continue;
      const b = by[p.youth] || (by[p.youth] = { club: p.youth, n: 0, games: 0 });
      b.n++;
      b.games += p.season.apps;
    }
    const top = Object.values(by)
      .filter((b) => b.n >= 5)
      .sort((a, b) => b.games - a.games)[0];
    return top || null;
  };
  // The first aims of a new career, one at a time on the home screen: win the opening match, then sign a player while the
  // window is open. Returns the card to show ({done} for a small celebration the player dismisses), or null.
  Sea.aim = () => {
    const S = FM.S,
      u = S.user,
      a = u && u.aims,
      st = u && u.stats;
    if (!a) return null;
    if (a.msg) return { done: true, title: a.msg.t, sub: a.msg.s };
    if (a.step >= 2) return null;
    if (a.step === 0) {
      if (!st.games)
        return { title: 'Your first aim: win your opening match', sub: 'Check your line-up and tactics, then play.' };
      a.msg = st.w
        ? { t: 'First win', s: 'A good start. Next up is the transfer window.' }
        : {
            t: 'Opening match played',
            s: 'Not the start you wanted, but the season is long. Next up is the transfer window.',
          };
      a.step = 1;
      a.base = st.bought;
      return { done: true, title: a.msg.t, sub: a.msg.s };
    }
    if (st.bought > a.base) {
      a.msg = { t: 'First signing', s: 'He is in the squad. Keep an eye on his form.' };
      a.step = 2;
      return { done: true, title: a.msg.t, sub: a.msg.s };
    }
    if (!Sea.windowOpen()) {
      a.step = 2;
      return null;
    }
    return {
      title: 'Next aim: sign one player before the window closes',
      sub: 'Open Transfers, or ask your scouts for a name.',
    };
  };
  // Pre-match odds from the two sides' strength (average ability of the XI, or a club's level from its reputation).
  // winChance is the "Win chance" on the home screen; expected = what the result was expected to be worth
  // (win 1, draw 0.5, loss 0), which fans and the press judge the actual result against.
  Sea.winChance = (us, them, home, neutral) =>
    U.clamp(0.36 + (us - them) / 25 + (neutral ? 0 : home ? 0.06 : -0.04), 0.08, 0.85);
  Sea.expected = (us, them, home, neutral) => {
    const w = Sea.winChance(us, them, home, neutral),
      l = Sea.winChance(them, us, !home, neutral),
      d = Math.max(0.1, 1 - w - l);
    return (w + d / 2) / (w + d + l);
  };
  // The pre-match "Win chance" and the team talk's read of the occasion: the two XIs' average ability, moved by what
  // the match engine moves too: the home crowd (its mood, the ground, a derby or a heated rivalry, a long trip) and
  // each side's confidence. A smooth curve, so a big gap makes a long shot rather than the same floor every week.
  // me/opp are clubs (or national teams); xiMe/xiOpp the average ability of the sides' XIs.
  Sea.matchOdds = function (me, opp, home, xiMe, xiOpp, neutral, derby) {
    const hc = home ? me : opp,
      ac = home ? opp : me;
    const hf = neutral
        ? 0
        : FM.Match.homeFactor(hc, ac, !!derby || (hc.sim !== 'nation' && FM.Records.heated(hc.id, ac.id))),
      conf = (c) => (c && c.sim !== 'nation' && c.conf) || 0;
    // points of ability: ~2.5 for a normal home crowd, confidence worth up to 4 either way
    const edge = (home ? 1 : -1) * 2.5 * hf + 4 * (conf(me) - conf(opp));
    const d = xiMe - xiOpp + edge;
    const e = 1 / (1 + Math.exp(-d / 9)),
      draw = 0.28 * Math.exp(-((d / 16) ** 2));
    // your own side wins a little more often than the strengths say: an assistant takes the decisions and a manager at the
    // touchline reacts (tools/winchance.mjs measures it)
    const lift = FM.S.user && me.id === FM.S.user.clubId ? 0.018 : 0;
    return U.clamp(e - draw / 2 + lift, 0.01, 0.95);
  };
  Sea.seasonLabel = () => `${FM.S.year}/${String((FM.S.year + 1) % 100).padStart(2, '0')}`;

  // Fixtures played on the current day (creates playoff ties lazily); each is stamped with the calendar day it was played
  // on, which is what the fixture list reads
  Sea.dayFixtures = function () {
    const out = dayFixtures();
    for (const f of out) if (f.day === undefined) f.day = FM.S.day;
    return out;
  };
  // A club in two cups (a cross-border club: D.CUP_HOSTS) plays one tie a day: the tie that has waited longest goes first and the other
  // waits for the next cup day
  Sea.oneMatchADay = function (fx) {
    const order = fx.map((f, i) => [f, i]).sort((a, b) => (b[0].wait || 0) - (a[0].wait || 0) || a[1] - b[1]);
    const busy = new Set(),
      keep = new Set();
    for (const [f] of order) {
      if (f.res) keep.add(f);
      else if (busy.has(f.h) || busy.has(f.a)) f.wait = (f.wait || 0) + 1;
      else {
        busy.add(f.h);
        busy.add(f.a);
        keep.add(f);
      }
    }
    return fx.filter((f) => keep.has(f));
  };
  function dayFixtures() {
    const S = FM.S,
      cal = Sea.today();
    if (!cal) return [];
    if (cal.type === 'league') {
      return W.leagues().flatMap((c) => W.roundFixtures(c, cal.round) || []);
    }
    if (cal.type === 'cup') {
      const fx = cal.comps.flatMap((id) => FM.Cups.fixturesFor(S.comps[id], cal));
      return cal.regional || cal.super || !D.CUP_HOSTS ? fx : Sea.oneMatchADay(fx);
    }
    if (cal.type === 'pre') {
      const plan = S.user.preseason[cal.idx];
      return plan && plan.fx ? [plan.fx] : [];
    }
    if (cal.type === 'intl' || cal.type === 'tourn') return FM.Intl.dayFixtures(cal);
    const out = [];
    for (const c of W.leagues()) {
      // title playoffs: the tournament the day belongs to (a day with none belongs to the leagues that have only one)
      if (W.koType(c) && (cal.torneo === undefined ? !c.torneos : c.torneos && cal.torneo < c.torneos.length)) {
        // (a promotion play-off of each group is one knockout a group, played on the same days)
        if (c.rules.playoffs && c.rules.playoffs.promo === 'groups' && c.pools)
          c.pools.forEach((_, g) => out.push(...Sea.koDay(c, cal.stage, g)));
        else out.push(...Sea.koDay(c, cal.stage, cal.torneo || 0));
      }
      const po = c.rules.promote && c.rules.promote.playoff;
      // (the promotion play-offs only start on their own days, not on the title playoffs' days mid-season)
      if (!po || !/^(SF|F)/.test(cal.stage)) continue;
      if (!c.playoff) {
        const t = FM.Youth.promotable(c, W.sortedTable(c)); // B teams can't go up into their parent's division
        const seeds = t.slice(po[0] - 1, po[1]).map((r) => r.id);
        c.playoff = { seeds, sf: [], final: null, winner: null };
      }
      const P = c.playoff;
      if ((cal.stage === 'SF' || cal.stage === 'SF1') && !P.sf.length) {
        const s = P.seeds,
          legs = cal.stage === 'SF1';
        // Two legs: the lower seed hosts the first leg, the higher seed the decider
        P.sf = [
          [s[0], s[3]],
          [s[1], s[2]],
        ].map(([hi, lo]) =>
          legs
            ? { id: FM.nextId('f'), comp: c.id, po: 'Semi-final · 1st leg', h: lo, a: hi, res: null, ko: false, leg: 1 }
            : { id: FM.nextId('f'), comp: c.id, po: 'Semi-final', h: hi, a: lo, res: null, ko: true },
        );
      }
      if (cal.stage === 'SF2' && !P.sf2)
        P.sf2 = P.sf.map((f) => ({
          id: FM.nextId('f'),
          comp: c.id,
          po: 'Semi-final · 2nd leg',
          h: f.a,
          a: f.h,
          res: null,
          ko: true,
          leg: 2,
          first: f.id,
        }));
      if (cal.stage === 'SF' || cal.stage === 'SF1') out.push(...P.sf);
      if (cal.stage === 'SF2') out.push(...P.sf2);
      // the final: one match at a neutral ground (the English play-offs at the national stadium), or two legs where the league's real
      // play-offs have them (Spain's Segunda, Italy's Serie B), the better seed hosting the return
      const twoLegFinal =
        c.rules.promote.finalLegs === 2 &&
        S.rules.twoLegs &&
        S.calendar.some((x) => x.type === 'playoff' && x.stage === 'F2');
      if (cal.stage === 'F') {
        if (!P.final) {
          const w = (P.sf2 || P.sf).map(winnerOf);
          const [hi, lo] = P.seeds.indexOf(w[0]) < P.seeds.indexOf(w[1]) ? w : [w[1], w[0]];
          P.final = twoLegFinal
            ? {
                id: FM.nextId('f'),
                comp: c.id,
                po: 'Playoff Final · 1st leg',
                h: lo,
                a: hi,
                res: null,
                ko: false,
                leg: 1,
              }
            : { id: FM.nextId('f'), comp: c.id, po: 'Playoff Final', h: hi, a: lo, res: null, ko: true, neutral: true };
        }
        out.push(P.final);
      }
      if (cal.stage === 'F2' && twoLegFinal && P.final && !P.final2)
        P.final2 = {
          id: FM.nextId('f'),
          comp: c.id,
          po: 'Playoff Final · 2nd leg',
          h: P.final.a,
          a: P.final.h,
          res: null,
          ko: true,
          leg: 2,
          first: P.final.id,
        };
      if (cal.stage === 'F2' && P.final2) out.push(P.final2);
    }
    // Relegation play-offs (Germany): the club that finished just above the automatic relegation places plays the best
    // club of the division below that missed out on automatic promotion, over two legs, the lower club hosting the
    // first. Whoever wins takes the place in the upper division.
    for (const u of W.leagues()) {
      const R = u.rules.relegate;
      if (!R || !R.playoff || !S.comps[R.to]) continue;
      const lower = S.comps[R.to];
      S.relTies = S.relTies || {};
      // (relegate.playoff: true is one tie; a number is that many, each club further above the drop meeting the next club of the
      // division below that missed out on promotion: Russia's 13th and 14th against the 3rd and 4th)
      for (let k = 0; k < (R.playoff === true ? 1 : R.playoff); k++) {
        const key = k ? u.id + ':' + k : u.id;
        let t = S.relTies[key];
        if (!t && (cal.stage === 'SF' || cal.stage === 'SF1')) {
          const ut = W.sortedTable(u),
            down = ut[ut.length - R.n - 1 - k],
            lt = W.sortedTable(lower),
            auto = lower.rules.promote.auto;
          // (a B team can't go up. A division of separate groups sends the next club of its groups: the runners-up first, by points
          // a match, then the third-placed ...)
          const next = lower.pools
              ? lower.pools
                  .flatMap((ids) =>
                    FM.Youth.promotable(
                      lower,
                      lt.filter((r) => ids.includes(r.id)),
                    )
                      .slice(auto)
                      .map((r, depth) => ({ r, depth })),
                  )
                  .sort((a, b) => a.depth - b.depth || b.r.pts / (b.r.p || 1) - a.r.pts / (a.r.p || 1))
                  .map((x) => x.r)
              : FM.Youth.promotable(lower, lt).slice(auto),
            up = next[k];
          if (!down || !up) continue;
          const two = cal.stage === 'SF1',
            po = 'Relegation play-off';
          t = S.relTies[key] = {
            u: u.id,
            lower: lower.id,
            down: down.id,
            up: up.id,
            leg1: two
              ? {
                  id: FM.nextId('f'),
                  comp: u.id,
                  po: po + ' · 1st leg',
                  h: up.id,
                  a: down.id,
                  res: null,
                  ko: false,
                  leg: 1,
                }
              : { id: FM.nextId('f'), comp: u.id, po, h: down.id, a: up.id, res: null, ko: true },
          };
        }
        if (!t) continue;
        if (cal.stage === 'SF' || cal.stage === 'SF1') out.push(t.leg1);
        if (cal.stage === 'SF2' && t.leg1.leg === 1) {
          t.leg2 = t.leg2 || {
            id: FM.nextId('f'),
            comp: u.id,
            po: 'Relegation play-off · 2nd leg',
            h: t.down,
            a: t.up,
            res: null,
            ko: true,
            leg: 2,
            first: t.leg1.id,
          };
          out.push(t.leg2);
        }
      }
    }
    return out;
  }
  // Title playoffs, in one engine for every league that has them. c.ko[t] holds tournament t's seeds and each round's ties
  // (M1..M4, made when that day comes from the round before). Single matches hosted by the better seed.
  //   mls       seven a conference: Round One (the top seed byes), Conference Semifinals and Finals, the MLS Cup
  //   finals6   the A-League: the top six; 3rd v 6th and 4th v 5th, semi-finals, the Grand Final
  //   liguilla  Liga MX: play-in for 7th–10th, then the top eight (quarter-finals, semi-finals, final)
  //   zones     Argentina: the top eight of each zone, cross-zone round of 16, quarter-finals, semi-finals, final
  Sea.KO_ROUNDS = {
    mls: { M1: 'Round One', M2: 'Conference Semifinal', M3: 'Conference Final', M4: 'MLS Cup' },
    finals6: { M1: 'Elimination Final', M2: 'Semi-final', M3: '', M4: 'Grand Final' },
    liguilla: { M1: 'Play-in', M2: 'Quarter-final', M3: 'Semi-final', M4: 'Final' },
    zones: { M1: 'Round of 16', M2: 'Quarter-final', M3: 'Semi-final', M4: 'Final' },
  };
  // The table a tournament's playoff is seeded from
  Sea.koTable = (c, t) => (c.torneos ? W.torneoTable(c, t) : W.sortedTable(c));
  // A division's promotion play-off (rules.playoffs.promo): a knockout among the next places of its groups, from place `from` of each
  // group on (the clubs already up are left out). promo 'groups': one knockout in each group (t is the group); 'all': one knockout of
  // the best of them all, the runners-up before the third-placed (by points a match). Its winner goes up.
  Sea.promoSeeds = function (c, t) {
    const P = c.rules.playoffs,
      all = W.sortedTable(c),
      tables = c.pools.map((ids) => all.filter((r) => ids.includes(r.id))),
      direct = new Set(Sea.directUp(c, tables).map((r) => r.id)),
      rows = tables.map((pt) =>
        FM.Youth.promotable(c, pt)
          .slice(P.from || 0)
          .filter((r) => !direct.has(r.id)),
      );
    if (P.promo === 'groups') return { all: (rows[t] || []).slice(0, P.n || 4).map((r) => r.id) };
    return {
      all: rows
        .flatMap((rs) => rs.map((r, depth) => ({ r, depth })))
        .sort((a, b) => a.depth - b.depth || b.r.pts / (b.r.p || 1) - a.r.pts / (a.r.p || 1))
        .slice(0, P.n || 4)
        .map((x) => x.r.id),
    };
  };
  // The clubs a division sends up without a play-off: the first `auto` of each group; with promote.best, only the best of those by
  // points a match (Germany's Regionalliga: three of the five league winners, the other two play off; Argentina's Primera Nacional: the
  // better zone winner, the other joins the Reducido)
  Sea.directUp = function (c, tables) {
    const R = c.rules.promote,
      ppg = (r) => r.pts / (r.p || 1),
      ups = tables.flatMap((pt) => FM.Youth.promotable(c, pt).slice(0, R.auto));
    return R.best == null ? ups : ups.sort((a, b) => ppg(b) - ppg(a)).slice(0, R.best);
  };
  Sea.koSeeds = function (c, t) {
    if (c.rules.playoffs && c.rules.playoffs.promo) return Sea.promoSeeds(c, t);
    const type = W.koType(c),
      table = Sea.koTable(c, t).map((r) => r.id);
    if (type === 'mls')
      return Object.fromEntries(
        Object.keys(c.rules.conferences).map((n) => [
          n,
          W.confTable(c, n)
            .slice(0, c.rules.mls.playoff)
            .map((r) => r.id),
        ]),
      );
    if (type === 'finals6') return { all: table.slice(0, 6) };
    if (type === 'liguilla') return { all: table.slice(0, 10) };
    if (type === 'ko' || type === 'groups4') {
      const plan = W.koPlan(c);
      let ids = table.slice(plan.from, plan.from + plan.n);
      if (c.rules.playoffs.pool === 'winners' && c.torneos) {
        // the tournament winners and then the season's table, in the order of the season's table
        const annual = W.sortedTable(c).map((r) => r.id);
        ids = [...new Set([...c.torneos.map((_, k) => W.torneoTable(c, k)[0].id), ...annual])]
          .slice(0, plan.n)
          .sort((x, y) => annual.indexOf(x) - annual.indexOf(y));
      }
      return type === 'ko'
        ? { all: ids }
        : { A: [0, 3, 4, 7].map((i) => ids[i]).filter(Boolean), B: [1, 2, 5, 6].map((i) => ids[i]).filter(Boolean) };
    }
    // zones: the top eight of each zone's table
    return Object.fromEntries(
      ['A', 'B'].map((z) => [
        z,
        W.torneoTable(c, t, z)
          .slice(0, 8)
          .map((r) => r.id),
      ]),
    );
  };
  Sea.koDay = function (c, stage, t) {
    const type = W.koType(c);
    if (type === 'ko' || type === 'groups4') return Sea.koGeneric(c, stage, t);
    const label = type && Sea.KO_ROUNDS[type] && Sea.KO_ROUNDS[type][stage];
    if (!label) return [];
    c.ko = c.ko || [];
    const tie = (h, a, extra) => ({ id: FM.nextId('f'), comp: c.id, po: label, h, a, res: null, ko: true, ...extra });
    if (!c.ko[t]) c.ko[t] = { seeds: Sea.koSeeds(c, t), M1: null, M2: null, M3: null, M4: null };
    const M = c.ko[t],
      keys = Object.keys(M.seeds),
      table = Sea.koTable(c, t).map((r) => r.id),
      // seed number within the club's own group of seeds; ties between groups go by table position
      seedOf = (id) => {
        for (const n of keys) {
          const i = M.seeds[n].indexOf(id);
          if (i >= 0) return i;
        }
        return 99;
      },
      rank = (id) => seedOf(id) * 1000 + table.indexOf(id),
      best = (x, y) => (rank(x) <= rank(y) ? [x, y] : [y, x]),
      // best against worst down the list of survivors
      reseed = (ids, extra) => {
        const s = ids.slice().sort((x, y) => rank(x) - rank(y)),
          out = [];
        while (s.length > 1) out.push(tie(...best(s.shift(), s.pop()), extra));
        return out;
      },
      win = (k, conf) => (M[k] || []).filter((f) => f.res && (!conf || f.conf === conf)).map(winnerOf);
    if (!M[stage]) {
      if (type === 'mls') {
        if (stage === 'M1')
          M.M1 = keys.flatMap((n) =>
            [
              [1, 6],
              [2, 5],
              [3, 4],
            ]
              .filter(([, lo]) => M.seeds[n][lo])
              .map(([hi, lo]) => tie(M.seeds[n][hi], M.seeds[n][lo], { conf: n })),
          );
        else if (stage === 'M2')
          M.M2 = keys.flatMap((n) => {
            // the top seed meets the lowest surviving seed; the other two survivors meet each other
            const alive = win('M1', n).sort((x, y) => seedOf(x) - seedOf(y));
            alive.unshift(M.seeds[n][0]);
            const lowest = alive.length > 1 ? alive.pop() : null;
            return [
              [alive[0], lowest],
              [alive[1], alive[2]],
            ]
              .filter(([h, a]) => h && a)
              .map(([h, a]) => tie(...best(h, a), { conf: n }));
          });
        else if (stage === 'M3')
          M.M3 = keys.flatMap((n) => {
            const w = win('M2', n);
            return w.length === 2 ? [tie(...best(w[0], w[1]), { conf: n })] : [];
          });
        else if (stage === 'M4')
          M.M4 = Sea.koFinal(
            c,
            M,
            win('M3'),
            tie,
            W.sortedTable(c).map((r) => r.id),
          );
      } else if (type === 'finals6') {
        const s = M.seeds.all;
        if (stage === 'M1')
          M.M1 = [
            [s[2], s[5]],
            [s[3], s[4]],
          ]
            .filter(([h, a]) => h && a)
            .map(([h, a]) => tie(h, a));
        else if (stage === 'M2') {
          const alive = win('M1').sort((x, y) => seedOf(x) - seedOf(y)),
            low = alive.pop();
          M.M2 = [
            [s[0], low],
            [s[1], alive[0]],
          ]
            .filter(([h, a]) => h && a)
            .map(([h, a]) => tie(h, a));
        } else if (stage === 'M4') M.M4 = Sea.koFinal(c, M, win('M2'), tie, table);
      } else if (type === 'liguilla') {
        const s = M.seeds.all;
        if (stage === 'M1')
          M.M1 = [
            [s[6], s[9]],
            [s[7], s[8]],
          ]
            .filter(([h, a]) => h && a)
            .map(([h, a]) => tie(h, a));
        else if (stage === 'M2') {
          // the top six and the two play-in winners, best against worst: 1 v 8, 2 v 7, 3 v 6, 4 v 5 (by original seed)
          M.M2 = reseed([...s.slice(0, 6), ...win('M1')]);
        } else if (stage === 'M3') M.M3 = reseed(win('M2'));
        else if (stage === 'M4') M.M4 = Sea.koFinal(c, M, win('M3'), tie, table);
      } else if (type === 'zones') {
        if (stage === 'M1') {
          const [A, B] = [M.seeds.A, M.seeds.B];
          M.M1 = [];
          for (let i = 0; i < 4; i++) {
            if (A[i] && B[7 - i]) M.M1.push(tie(A[i], B[7 - i]));
            if (B[i] && A[7 - i]) M.M1.push(tie(B[i], A[7 - i]));
          }
        } else if (stage === 'M2') M.M2 = reseed(win('M1'));
        else if (stage === 'M3') M.M3 = reseed(win('M2'));
        else if (stage === 'M4') {
          const w = win('M3');
          M.M4 = w.length === 2 ? [tie(...best(w[0], w[1]), { final: true, neutral: true })] : [];
        }
      }
    }
    return M[stage] || [];
  };
  // the final: hosted by the better of the two on the table
  Sea.koFinal = (c, M, w, tie, order) => {
    if (w.length !== 2) return [];
    const [h, a] = order.indexOf(w[0]) < order.indexOf(w[1]) ? w : [w[1], w[0]];
    return [tie(h, a, { final: true })];
  };
  // The name of a round of a generic title play-off ('Quarter-final', 'Final', 'Group A'), by the day's key (M1..M4, N1..N4)
  // The points average that decides relegation in Argentina, Colombia, Paraguay and Uruguay (rules.average: the number of seasons):
  // each club's points a match over this season and the ones before it in this league, the lowest first. A club that has played
  // fewer seasons is judged on those; a tie goes to the club lower in this season's table.
  Sea.averageRows = function (comp, t = W.sortedTable(comp)) {
    const seasons = comp.rules.average || 3,
      sum = {};
    const add = (r) => {
      const s = (sum[r.id] = sum[r.id] || { id: r.id, pts: 0, p: 0, n: 0 });
      s.pts += r.pts;
      s.p += r.p;
      s.n++;
    };
    t.forEach(add);
    (seasons > 1 ? (FM.S.archive || []).slice(-(seasons - 1)) : []).forEach((e) => {
      const c = e.comps && e.comps[comp.id];
      if (c && c.table) c.table.forEach((r) => sum[r.id] && add(r));
    });
    const rank = Object.fromEntries(t.map((r, i) => [r.id, i]));
    return Object.values(sum)
      .map((s) => ({ ...s, avg: s.p ? s.pts / s.p : 0 }))
      .sort((a, b) => a.avg - b.avg || rank[b.id] - rank[a.id]);
  };
  // The Intermedio's two group tables (the matches between the two tournaments only), each in order
  Sea.interTables = function (c) {
    if (!c.inter || !c.inter.done || !c.inter.groups) return [];
    const fxs = c.fixtures.slice(c.inter.from, c.inter.from + c.inter.len).flat();
    return c.inter.groups.map((ids) => {
      const table = Object.fromEntries(
          ids.map((id) => [id, { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }]),
        ),
        mine = fxs.filter((f) => table[f.h] && table[f.a]);
      for (const f of mine) if (f.res) Sea.updTable(table, f, f.res);
      return W.sortedTable({ id: c.id, rules: c.rules, table, fixtures: [mine] });
    });
  };
  Sea.koLabel = function (c, key) {
    const plan = W.koPlan(c);
    if (!plan) return (Sea.KO_ROUNDS[W.koType(c)] || {})[key] || '';
    const i = plan.keys.indexOf('M' + key.slice(1));
    if (i < 0) return '';
    const base =
      plan.groups && i < 3 ? 'Group stage' : ['Final', 'Semi-final', 'Quarter-final', 'Round of 16'][plan.r - 1 - i];
    return base + (plan.legs[i] === 2 ? (key[0] === 'N' ? ' · 2nd leg' : ' · 1st leg') : '');
  };
  // A generic title play-off (rules.playoffs.type 'ko' or 'groups4', see W.koPlan): the ties of one day. c.ko[t] holds the seeds
  // and each day's ties (M1..M4 first legs or single matches, N1..N4 second legs), made when the day comes from the round before.
  Sea.koGeneric = function (c, stage, t) {
    const P = c.rules.playoffs,
      plan = W.koPlan(c);
    if (!plan || (P.once && c.torneos && t < c.torneos.length - 1)) return [];
    const key = 'M' + stage.slice(1),
      second = stage[0] === 'N',
      i = plan.keys.indexOf(key);
    if (i < 0 || (second && plan.legs[i] !== 2)) return [];
    c.ko = c.ko || [];
    if (!c.ko[t]) c.ko[t] = { seeds: Sea.koSeeds(c, t), M1: null, M2: null, M3: null, M4: null };
    const M = c.ko[t];
    if (M[stage]) return M[stage];
    const two = plan.legs[i] === 2,
      last = i === plan.r - 1,
      label = Sea.koLabel(c, stage),
      table = Sea.koTable(c, t).map((r) => r.id),
      all = plan.groups ? [] : Object.values(M.seeds).flat(),
      rank = (id) => (all.indexOf(id) < 0 ? 99 : all.indexOf(id)) * 1000 + table.indexOf(id),
      mk = (h, a, extra) => ({ id: FM.nextId('f'), comp: c.id, po: label, h, a, res: null, ko: true, ...extra }),
      // the better seed hosts a single match and the decider; the other hosts the first leg
      tie = (x, y) => {
        const [hi, lo] = rank(x) <= rank(y) ? [x, y] : [y, x];
        return two ? mk(lo, hi, { ko: false, leg: 1 }) : mk(hi, lo, last ? { final: true } : {});
      },
      // the decisive matches of round j (its second legs where it has them)
      decisive = (j) => M[plan.legs[j] === 2 ? 'N' + plan.keys[j].slice(1) : plan.keys[j]] || [],
      winners = (j) =>
        decisive(j)
          .filter((f) => f.res)
          .map(winnerOf);
    if (second) {
      const f1 = M[key];
      if (!f1 || !f1.length || f1.some((f) => !f.res)) return [];
      return (M[stage] = f1.map((f) => mk(f.a, f.h, { leg: 2, first: f.id, ...(last ? { final: true } : {}) })));
    }
    if (plan.groups) {
      const g = (M.groups = M.groups || { A: M.seeds.A, B: M.seeds.B });
      if (i < 3)
        return (M[stage] = Object.entries(g).flatMap(([n, ids]) =>
          (ids.length > 3 ? W.roundRobin(ids)[i] : []).map(([h, a]) => mk(h, a, { po: 'Group ' + n, ko: false })),
        ));
      // the final: the two group winners (points, goal difference, goals, then the seed)
      const win = Object.values(g).map((ids) => {
        const row = Object.fromEntries(ids.map((id) => [id, { pts: 0, gd: 0, gf: 0 }]));
        for (const f of ['M1', 'M2', 'M3'].flatMap((k) => M[k] || [])) {
          if (!f.res || !row[f.h]) continue;
          const H = row[f.h],
            A = row[f.a];
          H.gf += f.res.hg;
          A.gf += f.res.ag;
          H.gd += f.res.hg - f.res.ag;
          A.gd += f.res.ag - f.res.hg;
          if (f.res.hg > f.res.ag) H.pts += 3;
          else if (f.res.hg < f.res.ag) A.pts += 3;
          else (H.pts++, A.pts++);
        }
        return ids
          .slice()
          .sort(
            (x, y) => row[y].pts - row[x].pts || row[y].gd - row[x].gd || row[y].gf - row[x].gf || rank(x) - rank(y),
          )[0];
      });
      M.groupWinners = win;
      return (M[stage] = win.length === 2 && win.every(Boolean) ? [tie(win[0], win[1])] : []);
    }
    const s = M.seeds.all;
    if (i === 0) {
      // a bracket of the next power of two: the best seeds meet the worst, and a seed with no opponent has a bye
      M.byes = [];
      const ties = [];
      for (let j = 0; j < plan.size / 2; j++) {
        const lo = s[plan.size - 1 - j];
        if (lo) ties.push(tie(s[j], lo));
        else M.byes.push(s[j]);
      }
      return (M[stage] = ties);
    }
    const prev = decisive(i - 1);
    if (!prev.length || prev.some((f) => !f.res)) return [];
    const alive = (i === 1 ? M.byes || [] : []).concat(winners(i - 1)).sort((x, y) => rank(x) - rank(y)),
      ties = [];
    while (alive.length > 1) ties.push(tie(alive.shift(), alive.pop()));
    return (M[stage] = ties);
  };
  // who won a tournament's playoff (null until the final is played)
  Sea.koResult = function (c, t) {
    const plan = W.koPlan(c),
      M = c.ko && c.ko[t],
      fin = M && (plan && plan.legs[plan.r - 1] === 2 ? M.N4 : M.M4),
      f = fin && fin[0];
    if (!f || !f.res) return null;
    const w = winnerOf(f);
    return { champion: w, runnerUp: w === f.h ? f.a : f.h };
  };
  function winnerOf(fx) {
    const r = fx.res;
    if (r.win === 0 || r.win === 1) return r.win ? fx.a : fx.h;
    if (r.hg !== r.ag) return r.hg > r.ag ? fx.h : fx.a;
    if (!r.pens) return fx.h; // defensive: a tie should always have penalties
    return r.pens[0] > r.pens[1] ? fx.h : fx.a;
  }
  Sea.winnerOf = winnerOf;
  // A club's season in date order: every match it has played or has been drawn, the cups it is still in (the round to be
  // drawn, on the next day that cup is played), the days of rest before each match and how crowded the spell is.
  //   { d: calendar day, dn: its date, f: the fixture (or null), comp: its competition, tbd: not yet drawn, rest: days
  //   since the club's last match, load: matches in the 14 days up to and including this one }
  Sea.schedule = function (clubId) {
    const S = FM.S,
      cal = S.calendar,
      club = S.clubs[clubId],
      comp = club && S.comps[club.comp];
    const mine = (f) => f && (f.h === clubId || f.a === clubId);
    const rows = [],
      seen = new Set();
    const add = (d, f, c) => {
      if (!f || seen.has(f.id)) return;
      seen.add(f.id);
      rows.push({ d, dn: cal[d].dn, f, comp: c, tbd: false });
    };
    // league rounds: the calendar day on which each of the club's rounds falls
    if (comp && comp.fixtures)
      cal.forEach((e, d) => {
        if (e.type !== 'league') return;
        const k = W.roundOn(comp, e.round);
        if (k >= 0) add(d, (comp.fixtures[k] || []).find(mine), comp);
      });
    // pre-season friendlies booked
    cal.forEach((e, d) => {
      if (e.type === 'pre' && W.isUser(clubId)) {
        const plan = S.user.preseason && S.user.preseason[e.idx];
        if (plan && plan.fx) add(d, plan.fx, S.comps.FR);
      }
    });
    // continental group games have their days from the calendar's stages; every other tie, from the day it was played on
    cal.forEach((e, d) => {
      if (e.type !== 'cup' || !e.stage || e.stage[0] !== 'G') return;
      for (const id of e.comps) {
        const c = S.comps[id];
        for (const g of (c && c.groups) || []) add(d, (g.fixtures[+e.stage.slice(1) - 1] || []).find(mine), c);
      }
    });
    for (const f of FM.Cups.allFixtures())
      if (mine(f) && f.day !== undefined && cal[f.day] && S.comps[f.comp].type !== 'league')
        add(f.day, f, S.comps[f.comp]);
    // a league's play-offs: promotion play-offs, title play-offs and relegation play-off legs, from the day each was played on
    const koTies = (c) => [
      ...(c.playoff ? [...c.playoff.sf, ...(c.playoff.sf2 || []), c.playoff.final, c.playoff.final2] : []),
      ...(c.ko || []).flatMap((m) =>
        m ? ['M1', 'M2', 'M3', 'M4', 'N1', 'N2', 'N3', 'N4'].flatMap((k) => m[k] || []) : [],
      ),
    ];
    if (comp) for (const f of koTies(comp)) if (mine(f) && f.day !== undefined && cal[f.day]) add(f.day, f, comp);
    for (const t of Object.values(S.relTies || {}))
      for (const f of [t.leg1, t.leg2])
        if (mine(f) && f.day !== undefined && cal[f.day]) add(f.day, f, S.comps[f.comp] || comp);
    // the cups the club is still in: the next round to be drawn, at the next day that cup is played
    if (club && club.comp) {
      const known = new Set(rows.map((r) => r.comp.id + ':' + r.d));
      for (const st of FM.Cups.status(clubId)) {
        if (st.alive === false || st.text === 'Winners' || st.text === 'Knocked out') continue;
        for (let d = Math.max(S.day, 0); d < cal.length; d++) {
          const e = cal[d];
          if (e.type !== 'cup' || !e.comps.includes(st.c.id) || known.has(st.c.id + ':' + d)) continue;
          if (rows.some((r) => r.comp.id === st.c.id && r.d >= d && !r.f.res)) break;
          rows.push({ d, dn: e.dn, f: null, comp: st.c, tbd: true, text: st.text });
          break;
        }
      }
    }
    rows.sort((a, b) => a.d - b.d);
    let last = null;
    const played = [];
    for (const r of rows) {
      r.rest = last ? r.dn - last.dn : null;
      if (!r.tbd) {
        played.push(r.dn);
        r.load = played.filter((x) => x > r.dn - 14 && x <= r.dn).length;
        last = r;
      }
    }
    return rows;
  };
  // Days of rest before the next match, and matches in the spell around it (null when nothing is booked)
  Sea.restBefore = function (clubId) {
    const rows = Sea.schedule(clubId).filter((r) => !r.tbd);
    const next = rows.find((r) => !r.f.res);
    return next ? { rest: next.rest, load: next.load, dn: next.dn } : null;
  };
  // Our fixture today that is still to be played (once our result is in, the rest of the day can be simulated)
  Sea.userFixture = () => Sea.dayFixtures().find((f) => (W.isMine(f.h) || W.isMine(f.a)) && !f.res) || null;

  Sea.nextUserFixture = function () {
    const S = FM.S;
    for (let d = S.day; d < S.calendar.length; d++) {
      const cal = S.calendar[d];
      if (cal.type !== 'league') continue;
      if (!W.employed()) return null;
      const c = S.comps[W.userClub().comp];
      const fx = (W.roundFixtures(c, cal.round) || []).find((f) => W.isUser(f.h) || W.isUser(f.a));
      if (fx && !fx.res) return fx;
    }
    return null;
  };

  Sea.updTable = function (table, fx, res) {
    const th = table[fx.h],
      ta = table[fx.a];
    th.p++;
    ta.p++;
    th.gf += res.hg;
    th.ga += res.ag;
    ta.gf += res.ag;
    ta.ga += res.hg;
    if (res.hg > res.ag) {
      th.w++;
      ta.l++;
      th.pts += W.rule(fx.comp, 'win');
      th.form.push('W');
      ta.form.push('L');
    } else if (res.hg < res.ag) {
      ta.w++;
      th.l++;
      ta.pts += W.rule(fx.comp, 'win');
      th.form.push('L');
      ta.form.push('W');
    } else {
      th.d++;
      ta.d++;
      th.pts++;
      ta.pts++;
      th.form.push('D');
      ta.form.push('D');
    }
    th.form = th.form.slice(-5);
    ta.form = ta.form.slice(-5);
  };

  // ---------- Apply a finished match ----------
  // How goals are scored, season by season and tier by tier: by chance type (through ball, cross, cutback, counter, set piece,
  // long shot, penalty) and by the scorer's position group, so the shares can be checked against the real game
  Sea.noteGoalType = function (g, tier) {
    const S = FM.S,
      p = S.players[g.pid];
    const tally = (((S.goalTypes = S.goalTypes || {})[S.year] = S.goalTypes[S.year] || {})[tier] = S.goalTypes[S.year][
      tier
    ] || {
      n: 0,
      types: {},
      pos: {},
    });
    tally.n++;
    const ty = g.type || (g.pen ? 'penalty' : 'open');
    tally.types[ty] = (tally.types[ty] || 0) + 1;
    const grp = p ? D.POS_GROUP[p.pos] : null;
    if (grp) tally.pos[grp] = (tally.pos[grp] || 0) + 1;
  };
  Sea.apply = function (fx, m) {
    const S = FM.S,
      res = m.result();
    fx.res = res;
    const comp = S.comps[fx.comp];
    // a tie of a cup with replays that is level: it will be replayed on the next cup day, at the other club's ground (said in the feed for
    // your own club); a replay that has been played settles the tie it replays
    if (fx.replayOf) FM.Cups.settleReplay(fx);
    else if (comp.type === 'cup' && res.hg === res.ag && FM.Cups.replayDraw(fx) && (W.isMine(fx.h) || W.isMine(fx.a)))
      FM.News.add({
        type: 'club',
        title: `${comp.name}: ${S.clubs[fx.h].name} ${res.hg}–${res.ag} ${S.clubs[fx.a].name}, a replay to play`,
        body: `The tie is level after ninety minutes. The replay is at ${S.clubs[fx.a].name} on the next cup day, before the next round is drawn.`,
        clubId: W.isMine(fx.h) ? fx.h : fx.a,
      });
    const day = Sea.today();
    if (day && day.dn != null) for (const id of [fx.h, fx.a]) if (S.clubs[id]) S.clubs[id].lastDn = day.dn; // (for the short-week check)
    if (comp.type === 'friendly') return Sea.applyFriendly(fx, m);
    const [hc, ac] = [S.clubs[fx.h], S.clubs[fx.a]];
    // the formation each side started with, for its profile (this season's count)
    [hc, ac].forEach((cl, k) => {
      const f = cl && m.sides[k].tactic && m.sides[k].tactic.formation;
      if (f) {
        cl.forms = cl.forms || {};
        cl.forms[f] = (cl.forms[f] || 0) + 1;
      }
    });
    Sea.confidence(m, res);
    Sea.learnPositions(m);
    if (comp.type === 'league' && !fx.ko && !fx.leg) {
      Sea.updTable(comp.table, fx, res);
      if (comp.torneos && W.torneoOf(comp, fx.round) >= 0)
        Sea.updTable(comp.torneos[W.torneoOf(comp, fx.round)].table, fx, res);
      const e = (S.eraLog = S.eraLog || { g: 0, n: 0 });
      e.g += res.hg + res.ag;
      e.n++;
    }
    if (comp.type !== 'league') FM.Cups.onResult(fx);
    const derby = m.derby;
    m.sides.forEach((sd, k) => {
      const won = k ? res.ag > res.hg : res.hg > res.ag,
        lost = k ? res.hg > res.ag : res.ag > res.hg;
      const calm = FM.Matchday.calm(S.players[sd.capt]); // a Leader captain softens a defeat
      const conceded = k ? res.hg : res.ag;
      for (const pid in sd.mins) {
        const p = S.players[pid];
        const r = sd.rating[pid];
        p.season.apps++;
        p.lastSenior = S.day; // (a youth side cannot field him today)
        if (comp.type === 'cup') (p.cupApps = p.cupApps || {})[fx.comp] = sd.club.id; // (he is cup-tied to this club in this cup)
        p.season.rsum += r;
        // the detail from the engine: minutes, shots, chances made, tackles, passes; clean sheets; keepers' numbers
        const st = p.season,
          ps = sd.ps[pid] || {},
          mins = sd.mins[pid];
        st.mins = (st.mins || 0) + mins;
        st.sh = (st.sh || 0) + (ps.sh || 0);
        st.sot = (st.sot || 0) + (ps.sot || 0);
        st.kp = (st.kp || 0) + (ps.kp || 0);
        st.tk = (st.tk || 0) + (ps.tk || 0);
        st.ic = (st.ic || 0) + (ps.ic || 0);
        st.pas = (st.pas || 0) + (ps.pass || 0);
        st.xg = Math.round(((st.xg || 0) + (ps.xg || 0)) * 100) / 100;
        st.xa = Math.round(((st.xa || 0) + (ps.xa || 0)) * 100) / 100;
        if (sd.pshots && sd.pshots[pid]) p.shots = (p.shots || []).concat(sd.pshots[pid]).slice(-40); // (his shots this season, for his shot map)
        if (conceded === 0 && mins >= 60) st.cs = (st.cs || 0) + 1;
        if (p.pos === 'GK') {
          st.sv = (st.sv || 0) + (ps.sv || 0);
          st.ga = (st.ga || 0) + (ps.ga || 0);
          st.xga = Math.round(((st.xga || 0) + (ps.xga || 0)) * 100) / 100;
        }
        p.career.apps++;
        if (p.career.apps === 1) FM.Records.noteDebut(p);
        const sp = W.spell(p);
        if (sp && sp.c === sd.club.id) sp.apps++;
        p.form.push(r);
        p.form = p.form.slice(-10);
        FM.Records.noteRating(fx, p, r);
        p.fitness = Math.round(sd.st[pid] ?? p.fitness);
        p.morale = U.clamp(
          p.morale + (won ? 4 : lost ? -4 * (pid === sd.capt ? 1 : calm) : 0) + (r >= 7.5 ? 3 : r < 5.8 ? -3 : 0),
          0,
          100,
        );
        if (sd.injured[pid])
          FM.Injury.hurt(p, { where: 'match', rushed: !!p._riskPlayOn, type: sd.injType && sd.injType[pid] });
        delete p._riskPlayOn;
      }
      if (m.motm && sd.mins[m.motm]) {
        S.players[m.motm].season.motm++;
        S.players[m.motm].morale = Math.min(100, S.players[m.motm].morale + 5);
      }
    });
    res.goals.forEach((g) => {
      const p = S.players[g.pid];
      p.season.goals++;
      p.career.goals++;
      const sp = W.spell(p);
      if (sp) sp.goals++;
      if (derby) {
        p.derbyGoals++;
        p.cult += 3;
      }
      if (g.ast) S.players[g.ast].season.ast++;
      FM.Records.noteGoal(fx, g);
      Sea.noteGoalType(g, 'full');
      FM.Staff.noteSetPiece(fx, g);
    });
    res.cards.forEach((c) => {
      const p = S.players[c.pid];
      if (c.k === 'yellow') {
        p.season.yc++;
        if (p.season.yc % 5 === 0) {
          p.susp = 1;
          p.suspNew = true;
        }
      } else {
        p.season.rc++;
        p.susp = 2;
        p.suspNew = true;
      }
    });
    // store ratings for post-match + archive-worthy upsets
    if (W.isUser(fx.h) || W.isUser(fx.a) || fx.final) {
      fx.ratings = {};
      m.sides.forEach((sd) => {
        for (const pid in sd.mins) fx.ratings[pid] = sd.rating[pid];
      });
    }
    const winner = res.hg > res.ag ? hc : res.ag > res.hg ? ac : null;
    if (winner) {
      const loser = winner === hc ? ac : hc;
      if (loser.rep - winner.rep >= 14) {
        S.seasonLog.upsets.push({
          w: winner.id,
          l: loser.id,
          score: `${res.hg}–${res.ag}`,
          gap: loser.rep - winner.rep,
          comp: fx.comp,
        });
        W.nudgeRep(winner, 1);
      }
    }
    Sea.growFam(hc);
    Sea.growFam(ac);
    // fan mood (AI too): the result against what was expected, judged by the clubs' standing (±5 for a 50–50 game)
    [hc, ac].forEach((c, k) => {
      const w = k ? res.ag > res.hg : res.hg > res.ag,
        l = k ? res.hg > res.ag : res.ag > res.hg;
      const opp = k ? hc : ac;
      const exp = Sea.expected(W.levelFor(c.rep), W.levelFor(opp.rep), !k, !!fx.neutral);
      c.fanMood = U.clamp(c.fanMood + ((w ? 1 : l ? 0 : 0.5) - exp) * 10 * (derby ? 2 : 1), 0, 100);
    });
    FM.Contracts.matchBonuses(fx, res, m.sides);
    FM.Records.onMatch(fx, res);
    Sea.noteResult(fx, res);
    if (W.isUser(fx.h) || W.isUser(fx.a)) Sea.userMatchAftermath(fx, m);
    else FM.Stories.worldMatch(fx, m);
  };

  // The user's club spending this season, by kind (Finances tab)
  Sea.spend = function (k, v) {
    const log = FM.S.seasonLog;
    if (!log || !v) return;
    log.spend = log.spend || {};
    log.spend[k] = (log.spend[k] || 0) + v;
  };
  // Last competitive result per club (shown on the next opponent's match card)
  Sea.lastResults = (id) => (FM.S.clubs[id] && FM.S.clubs[id].recent) || null;
  Sea.noteResult = function (fx, res) {
    const S = FM.S;
    [
      [fx.h, fx.a, res.hg, res.ag],
      [fx.a, fx.h, res.ag, res.hg],
    ].forEach(([id, opp, gf, ga]) => {
      const c = S.clubs[id];
      if (c) c.recent = (c.recent || []).concat(gf > ga ? 1 : gf < ga ? 0 : 0.5).slice(-5); // form: last five
      if (c)
        c.lastResult = {
          opp,
          gf,
          ga,
          pens: res.pens ? (id === fx.h ? res.pens : [res.pens[1], res.pens[0]]) : null,
          comp: fx.comp,
          year: S.year,
          day: S.day,
        };
    });
  };
  // Confidence: a club's results against what was expected of them (FM.Match exp) build it up or wear it down,
  // −1 to 1, and it scales the side's strength by up to ±CAL.conf. Recent games count most.
  Sea.CONF = { keep: 0.8, step: 0.6 };
  Sea.confidence = function (m, res) {
    if (m.exp == null) return;
    const pens = res.pens && res.hg === res.ag;
    const home = res.hg > res.ag || (pens && res.pens[0] > res.pens[1]) ? 1 : res.hg < res.ag || pens ? 0 : 0.5;
    [
      [m.sides[0].club, home - m.exp],
      [m.sides[1].club, 1 - home - (1 - m.exp)],
    ].forEach(([c, d]) => {
      if (!c || c.sim === 'nation') return;
      c.conf = Math.round(U.clamp((c.conf || 0) * Sea.CONF.keep + d * Sea.CONF.step, -1, 1) * 100) / 100;
    });
  };
  Sea.confLabel = (c) => {
    const v = (c && c.conf) || 0;
    return v >= 0.5 ? 'Flying' : v >= 0.2 ? 'Confident' : v > -0.2 ? 'Steady' : v > -0.5 ? 'Shaky' : 'Low';
  };
  // Playing out of position teaches it: a little each game in a slot that isn't his natural one, up to
  // "accomplished" (p.alt, read by W.fitAt). Whoever finished the match in each slot learns it.
  Sea.LEARN = { step: 0.012, max: 0.95 };
  // The young pick a position up faster than the old, and a utility player (already comfortable in several) fastest
  // A position he learned but has not played this season fades a little (down to how well his own position covers
  // it), and is gone if he never goes back
  Sea.rustPositions = function (p) {
    if (!p.alt) return;
    for (const t of Object.keys(p.alt)) {
      if (!p.altY || !p.altY[t] || p.altY[t] >= FM.S.year - 1) continue; // a position from the start, or played last season (this runs as the new year starts)
      const base = (D.FIT[p.pos] || {})[t] || 0;
      const v = Math.round((p.alt[t] - 0.03) * 1000) / 1000;
      if (v <= base + 0.01) delete p.alt[t];
      else p.alt[t] = v;
    }
    if (!Object.keys(p.alt).length) delete p.alt;
  };
  Sea.learnRate = (p) => {
    const a = W.age(p),
      known = Object.values(p.alt || {}).filter((v) => v >= 0.85).length;
    return (
      (a <= 23 ? 1.35 : a <= 28 ? 1 : a <= 31 ? 0.75 : 0.55) *
      (known >= 2 ? 1.25 : 1) *
      (W.hasTrait(p, 'Versatile') ? 1.6 : 1)
    );
  };
  // A record of how a player's positions have changed, for his career: {y, from, to} when his own position moves,
  // {y, learned} when he has played another often enough to be comfortable there
  Sea.LOG_POS_FIT = 0.85;
  // Your players' ability through time, for the graph on the profile: a point about once a month, ten years at most
  Sea.GROWTH_GAP = 30;
  Sea.logGrowth = function (p) {
    const S = FM.S,
      log = (p.devLog = p.devLog || []),
      last = log[log.length - 1];
    if (last && last[0] === S.year && S.day - last[1] < Sea.GROWTH_GAP) return;
    log.push([S.year, S.day, Math.round(p.ca * 10) / 10]);
    if (log.length > 120) log.shift();
  };
  Sea.logPosition = (p, entry) => (p.posLog = p.posLog || []).push({ y: FM.S.year, ...entry });
  Sea.learnPositions = function (m) {
    for (const sd of m.sides) {
      if (sd.club.sim === 'nation') continue;
      sd.xi.forEach((p, i) => {
        if (!p || sd.sentOff[p.id]) return;
        const t = sd.slots[i].t;
        if (t === p.pos || t === 'GK' || p.pos === 'GK') return;
        const now = W.fitAt(p, t);
        if (now >= Sea.LEARN.max) return;
        const step =
          Sea.LEARN.step * Sea.learnRate(p) * (sd.user && W.isUser(sd.club.id) ? FM.Staff.impact('coach').learn : 1);
        (p.alt = p.alt || {})[t] = Math.round(Math.min(Sea.LEARN.max, now + step) * 1000) / 1000;
        if (now < Sea.LOG_POS_FIT && p.alt[t] >= Sea.LOG_POS_FIT && !(p.posLog || []).some((e) => e.learned === t))
          Sea.logPosition(p, { learned: t });
        (p.altY = p.altY || {})[t] = FM.S.year; // he played there this season: it stays sharp
      });
    }
  };
  // An AI club's set-up settles in with every match, as yours does (a new manager starts it lower)
  Sea.growFam = function (c) {
    if (!c || W.isUser(c.id) || !c.tactic) return;
    const f = c.tactic.fam ?? 70;
    c.tactic.fam = Math.min(100, f + Math.max(0.5, (100 - f) * 0.06));
  };
  Sea.applyFriendly = function (fx, m) {
    const S = FM.S,
      side = W.isUser(fx.h) ? 0 : 1,
      sd = m.sides[side],
      club = sd.club,
      opp = m.sides[1 - side].club;
    fx.ratings = {};
    m.sides.forEach((x) => {
      for (const pid in x.mins) fx.ratings[pid] = x.rating[pid];
    });
    for (const pid in sd.mins) {
      const p = S.players[pid];
      p.fitness = Math.round(Math.max(p.fitness, sd.st[pid] ?? p.fitness));
      p.morale = U.clamp(p.morale + (sd.rating[pid] >= 7.2 ? 3 : 0), 0, 100);
    }
    const gate =
      side === 0 ? Math.round(club.stadium.cap * 0.45 * (12 + opp.rep * 0.3)) : Math.round(2e5 + opp.rep * 1.5e4);
    club.balance += gate;
    S.user.tactic.fam = Math.min(100, (S.user.tactic.fam || 50) + 6);
    S.user.lastMatch = { fxId: fx.id, comp: fx.comp };
    const gf = sd.goals,
      ga = m.sides[1 - side].goals;
    FM.News.add({
      type: 'club',
      title: `Friendly: ${S.clubs[fx.h].name} ${fx.res.hg}–${fx.res.ag} ${S.clubs[fx.a].name}`,
      body: `${gf > ga ? 'A confident win' : gf < ga ? 'A useful workout, if not the result we wanted' : 'An even contest'} against ${opp.name}. Tactical familiarity improved. Match income ${U.money(gate)}. Player of the match: ${W.name(S.players[fx.res.motm])}.`,
      clubId: club.id,
      fxId: fx.id,
    });
  };

  // ----- Pre-season planning (3 slots: friendly or camp) -----
  Sea.friendlyOptions = function () {
    const S = FM.S,
      uc = W.userClub(),
      used = Object.values(S.user.preseason).map((x) => x.opp);
    const pool = Object.values(S.clubs).filter((c) => !W.isUser(c.id) && !used.includes(c.id));
    const pick = (f) => U.shuffle(pool.filter(f))[0];
    return [
      pick((c) => c.rep >= uc.rep + 6 && c.nat !== uc.nat) || pick((c) => c.rep >= uc.rep + 4),
      pick((c) => Math.abs(c.rep - uc.rep) <= 6 && c.nat !== uc.nat),
      pick((c) => c.rep < uc.rep - 5 && c.nat === uc.nat) || pick((c) => c.rep < uc.rep - 5),
      pick((c) => c.sim === 'minimal'),
    ]
      .filter(Boolean)
      .filter((c, i, a) => a.indexOf(c) === i);
  };
  Sea.bookFriendly = function (idx, oppId, home) {
    const S = FM.S,
      u = W.userClub().id;
    S.user.preseason[idx] = {
      type: 'friendly',
      opp: oppId,
      fx: {
        id: FM.nextId('f'),
        comp: 'FR',
        h: home ? u : oppId,
        a: home ? oppId : u,
        res: null,
        po: 'Pre-season friendly',
      },
    };
  };
  // What a pre-season camp costs this club: the listed price is for a club earning about £1.5M a year (the middle of the world), scaled by
  // the club's revenue so a small club is not charged what a rich one barely notices. The tour's income is capped at 40% of a year's revenue.
  Sea.campCost = function (key, club) {
    const base = D.CAMPS[key].cost,
      rev = Math.max(1, FM.Finance.revenue(club || W.userClub())),
      cost = base * U.clamp(rev / 1.5e6, 0.25, 4);
    return U.roundMoney(base < 0 ? Math.max(cost, -0.4 * rev) : cost);
  };
  Sea.bookCamp = function (idx, key) {
    FM.S.user.preseason[idx] = { type: 'camp', key };
  };
  Sea.runCamp = function (key, paid) {
    const S = FM.S,
      c = W.userClub(),
      camp = D.CAMPS[key],
      sq = W.squad(c.id);
    const cost = Sea.campCost(key, c);
    if (!paid) c.balance -= cost; // (the board pay for one they agreed to)
    if (key === 'fitness')
      sq.forEach((p) => {
        p.fitness = 100;
        if (Math.random() < 0.5) p.attrs.stamina = Math.min(20, p.attrs.stamina + 0.4);
        W.refresh(p);
      });
    if (key === 'tactical') S.user.tactic.fam = Math.min(100, (S.user.tactic.fam || 50) + 25);
    if (key === 'youth')
      sq.filter((p) => W.age(p) <= 21).forEach((p) =>
        Sea.applyGrowth(p, Math.max(0, Math.min(3, (p.pa - p.ca) * 0.15))),
      );
    if (key === 'tour') {
      sq.forEach((p) => (p.fitness = Math.max(70, p.fitness - 12)));
      c.fanMood = Math.min(100, c.fanMood + 6);
      W.nudgeRep(c, 0.5);
    }
    sq.forEach((p) => (p.morale = Math.min(100, p.morale + (key === 'tour' ? 1 : 3))));
    FM.News.add({
      type: 'club',
      title: `${camp.name} complete`,
      body: `${camp.desc} ${cost > 0 ? 'Cost ' + U.money(cost) : 'Income ' + U.money(-cost)}.`,
      clubId: c.id,
    });
  };

  // Personal milestones in the feed, each once: matches and wins in charge, a first win over a much bigger club, and (at the season's
  // end) a first promotion and a first trophy. `u.milestones` remembers what has been marked, so a saved game does not repeat one.
  Sea.milestone = function (u, key, title, body) {
    u.milestones = u.milestones || {};
    if (u.milestones[key]) return false;
    u.milestones[key] = FM.S.year;
    FM.News.add({ type: 'club', title, body, clubId: u.clubId });
    return true;
  };
  Sea.matchMilestones = function (u, club, won, giant) {
    const g = u.stats.games,
      w = u.stats.w;
    if ([50, 100, 250, 500, 1000].includes(g))
      Sea.milestone(
        u,
        `games${g}`,
        `${U.plural(g, 'match', 'matches')} in charge`,
        `Your ${g}th match as a manager, with ${club.name}: ${w} won so far.`,
      );
    if ([25, 50, 100, 250, 500].includes(w) && won)
      Sea.milestone(
        u,
        `wins${w}`,
        `${U.plural(w, 'win')} as a manager`,
        `The ${w}th win of your career came with ${club.name}.`,
      );
    if (giant)
      Sea.milestone(
        u,
        'giant',
        'Your first win over a far bigger club',
        `${giant} were the favourites. They were not on the day.`,
      );
  };
  Sea.userMatchAftermath = function (fx, m) {
    const S = FM.S,
      u = S.user,
      club = W.userClub();
    const side = W.isUser(fx.h) ? 0 : 1,
      sd = m.sides[side],
      op = m.sides[1 - side];
    const r = fx.res,
      gf = side ? r.ag : r.hg,
      ga = side ? r.hg : r.ag;
    const won = gf > ga || (r.pens && r.pens[side] > r.pens[1 - side]),
      lost = ga > gf || (r.pens && r.pens[side] < r.pens[1 - side]);
    u.stats.games++;
    won ? u.stats.w++ : lost ? u.stats.l++ : u.stats.d++;
    if (won && op.club.rep - club.rep >= 12) u.stats.giantKills++;
    Sea.matchMilestones(u, club, won, won && op.club.rep - club.rep >= 12 ? op.club.name : null);
    const dRep = (won ? 0.6 : lost ? -0.4 : 0.1) + (won && op.club.rep > club.rep ? 0.5 : 0);
    u.rep = U.clamp(u.rep + dRep, 1, 99);
    FM.Style.afterResult(club, dRep); // a name made in this club's country
    FM.Style.afterMatch(club, m, side); // and the kind of manager you are turning out to be
    // youth debuts
    for (const pid in sd.mins) {
      const p = S.players[pid];
      if (p.youth === club.id && p.career.apps === 1 && !p.debuted) {
        p.debuted = true;
        u.stats.youthDebuts++;
      }
    }
    // board confidence vs expectation
    const exp = Sea.expectedPos(club),
      pos = W.position(club.id);
    const target = U.clamp(62 + (exp - pos) * 7, 15, 95);
    club.boardConf = U.clamp(
      club.boardConf +
        (target - club.boardConf) * 0.1 +
        (won ? 1.5 : lost ? -1.5 : 0) +
        (m.derby ? (won ? 4 : lost ? -4 : 0) : 0),
      0,
      100,
    );
    if (club.identity === 'fan' && gf >= 3) club.fanMood = Math.min(100, club.fanMood + 3);
    // what the fans make of how you play: a style that fits the club lifts the mood a little each match, one that does not
    // costs it, most when you lose
    const sf = FM.Board.styleFit(club, u.tactic);
    if (sf)
      club.fanMood = U.clamp(club.fanMood + sf * (sf > 0 ? (lost ? 0.2 : 0.5) : lost ? 1.4 : won ? 0.2 : 0.7), 0, 100);
    u.lastMatch = { fxId: fx.id, comp: fx.comp };
    // Familiarity grows with the tactic you used; switched to Plan B, both grow, at half the rate each
    const famK = FM.Staff.impact('assistant').fam * FM.Training.famK(); // a good assistant (and tactics training) drills it in faster
    const grow = (t, k) =>
      (t.fam = Math.min(
        100,
        (t.fam || 50) + Math.max(0.5, (100 - (t.fam || 50)) * 0.06) * k * famK * FM.People.badgeBonus(),
      ));
    const switched = m.sides[side] && m.sides[side].switched && u.tactic2;
    grow(u.tactic, switched ? 0.5 : 1);
    if (switched) grow(u.tactic2, 0.5);
    FM.Analytics.record(fx, m, side);
    FM.Stories.userMatch(fx, m, side);
  };

  Sea.expectedPos = function (club) {
    const comp = FM.S.comps[club.comp];
    return (
      W.rivalsOf(comp, club.id)
        .map((id) => FM.S.clubs[id])
        .sort((a, b) => b.rep - a.rep)
        .findIndex((c) => c.id === club.id) + 1
    );
  };

  // The board's demands for the season (FM.Board), with progress. Until three league games are played nothing
  // counts as achieved yet (…).
  Sea.objectives = function (club = W.userClub()) {
    return FM.Board.list(club).map((o) => ({ ...o, ...Sea.objProgress(o, club) }));
  };
  Sea.objProgress = function (o, club) {
    const r = FM.Board.progress(o, club);
    const played = club.comp ? Sea.gamesPlayed(club.id) : 1;
    if (played < 3 && r.ok) r.ok = false;
    if (played < 3 && r.minOk) r.minOk = false;
    if (!played && (o.id === 'pos' || o.id === 'pos2'))
      r.status = o.id === 'pos2' ? `— (board expects ${U.ordinal(Sea.expectedPos(club))})` : '—';
    return r;
  };

  // Apply the user's finished match on its own, so the rest of the day can be simulated elsewhere
  // (Web Worker). Sea.advance(null) then skips the fixture because it already has a result.
  // A match you started but never finished (the app closed or reloaded mid-match) is completed with a quick
  // simulation driven by the seed saved at kick-off, so every reload gives the same result: no free re-rolls.
  Sea.startUserMatch = function (fx) {
    FM.S.user.live = { fx: fx.id, seed: Math.floor(Math.random() * 2 ** 31) };
  };
  Sea.resolveLive = function () {
    const live = FM.S.user && FM.S.user.live;
    if (!live) return null;
    delete FM.S.user.live;
    const fx = Sea.userFixture();
    if (!fx || fx.id !== live.fx || fx.res) return null;
    let s = live.seed;
    const real = Math.random;
    Math.random = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    let m;
    try {
      m = FM.quickSim(fx, !!fx.ko);
      Sea.applyUserMatch(m);
    } finally {
      Math.random = real;
    }
    return m;
  };
  Sea.applyUserMatch = function (m) {
    const S = FM.S,
      fx = Sea.userFixture(),
      today = Sea.today();
    if (!fx || fx.res || !m) return;
    if (today && today.type === 'league' && S.user && !S.user.sacked) S.digestSnap = FM.Matchday.snapshot();
    if (fx.intl) FM.Intl.applyFixture(fx, m);
    else Sea.apply(fx, m);
    W.restorePlan(); // (Plan B was for this match only)
  };
  // A decision waiting in today's feed (stops a multi-day skip)
  // (an offer still unanswered on its last day stops the sim once more: it would lapse tomorrow)
  const lapsing = (n) =>
    n.type === 'bid' &&
    n.data &&
    n.data.status === 'open' &&
    n.year === FM.S.year &&
    FM.S.day - n.day === FM.Market.BID_DAYS - 1;
  const newDecision = (n) =>
    lapsing(n) ||
    (n.day === FM.S.day &&
      n.year === FM.S.year &&
      ((n.type === 'bid' && n.data.status === 'open') ||
        ((n.type === 'press' || n.type === 'meeting' || n.type === 'desk') && !n.resolved) ||
        (n.type === 'youth' && n.intake && !n.done) ||
        (n.clauseKey && FM.S.players[n.clauseKey] && FM.S.players[n.clauseKey].clauseWarn)));
  // The last day of the season is when the player chooses how much of the world is simulated next season (S.simNext; the choice is
  // settled by Sea.applySimNext when the season ends). A skip stops there once a season, unless the sim runs on its own.
  Sea.detailDue = () => {
    const S = FM.S;
    return !!(S.user && S.calendar && S.day === S.calendar.length - 1 && S.simAsked !== S.year);
  };
  Sea.pendingDecision = () => FM.S.news.some(newDecision) || Sea.detailDue();
  // What stopped a skip, in words: "2 offers for your players and a press conference need a reply"
  Sea.pendingText = function () {
    const c = {};
    for (const n of FM.S.news.filter(newDecision))
      c[n.type === 'bid' && n.data && n.data.loan ? 'loan' : n.type] =
        (c[n.type === 'bid' && n.data && n.data.loan ? 'loan' : n.type] || 0) + 1;
    const NAME = {
      bid: ['an offer for one of your players', 'offers for your players'],
      loan: ['a loan offer for one of your players', 'loan offers for your players'],
      press: ['a press conference', 'press conferences'],
      meeting: ['a player who wants a meeting', 'players who want a meeting'],
      desk: ['a transfer decision', 'transfer decisions'],
      youth: ['the youth intake day', 'youth intake days'],
      club: ['a release clause about to be triggered on a key player', 'release clauses about to be triggered'],
    };
    const parts = Object.entries(c).map(([k, n]) => (n === 1 ? NAME[k][0] : `${n} ${NAME[k][1]}`));
    if (Sea.detailDue()) {
      if (!parts.length)
        return 'The last day of the season: choose how much of the world is simulated next season (Home)';
      parts.push('the league detail for next season');
    }
    if (!parts.length) return '';
    const total = Object.values(c).reduce((t, n) => t + n, 0) + (Sea.detailDue() ? 1 : 0);
    return `${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1) : parts[0]} ${total > 1 ? 'need' : 'needs'} a reply`;
  };
  // What a manager should look at before playing on, worst first: a chosen starter who cannot play, no fit goalkeeper,
  // chosen starters short of fitness, and key contracts running out in the second half of the season. Each item says where
  // to fix it: 'tactics', or a squad filter ('out', 'expiring'). Replies waiting are pendingText's job.
  Sea.needs = function () {
    const S = FM.S,
      c = W.userClub(),
      out = [];
    if (!W.employed() || !c) return out;
    const fx = Sea.userFixture(),
      squad = W.squad(c.id),
      T = S.user.tactic;
    // (a lineup left to auto pick drops the unavailable and rests the tired itself: only the places you chose need you)
    if (T.lineup && !(fx && fx.intl)) {
      const comp = fx && fx.comp,
        { xi } = W.pickXI(c.id, T, undefined, { comp }),
        tired = [];
      T.lineup.forEach((pid, i) => {
        const p = pid && S.players[pid];
        if (!p || p.clubId !== c.id) return;
        if (xi[i] === p) {
          if (p.fitness < 70) tired.push(p);
          return;
        }
        const why = p.inj
          ? `is injured (${U.plural(FM.Injury.weeksLeft(p), 'week')})`
          : p.susp
            ? 'is suspended'
            : p.unreg
              ? 'is not registered'
              : comp && p.cupApps && p.cupApps[comp] && p.cupApps[comp] !== c.id
                ? 'is cup-tied'
                : !W.available(p)
                  ? 'is away'
                  : '';
        if (why)
          out.push({
            kind: 'lineup',
            go: 'tactics',
            text: `${W.short(p)} ${why}${xi[i] ? `: ${W.short(xi[i])} would start` : ''}`,
          });
      });
      if (tired.length)
        out.push({
          kind: 'tired',
          go: 'tactics',
          text: `Short of fitness in your XI: ${tired.map((p) => `${W.short(p)} (${Math.round(p.fitness)}%)`).join(', ')}`,
        });
    }
    if (!squad.some((p) => p.pos === 'GK' && W.available(p) && !p.unreg))
      out.unshift({ kind: 'keeper', go: 'out', text: 'You have no fit goalkeeper' });
    const comp = S.comps[c.comp];
    if (comp && comp.fixtures && Sea.gamesPlayed(c.id) >= comp.fixtures.length / 2) {
      const leaving = squad
        .filter((p) => !p.team && !p.retired)
        .sort((a, b) => b.ca - a.ca)
        .slice(0, 16)
        .filter((p) => !p.loan && p.contract <= S.year);
      if (leaving.length)
        out.push({
          kind: 'contracts',
          go: 'expiring',
          text: `Out of contract this season: ${leaving
            .slice(0, 3)
            .map((p) => W.short(p))
            .join(', ')}${leaving.length > 3 ? ` and ${leaving.length - 3} more` : ''}. ${FM.Market.preWhen()}`,
        });
    }
    return out;
  };
  // Sim without stopping: the staff answer what would have stopped the sim. Offers for players are accepted when they meet his value and
  // he is not one of the best fourteen (and the squad stays at 21 or more), loan offers only for players outside the best fourteen;
  // press questions get the answer that helps the board and the dressing room most; a player who wants a meeting is told he is part
  // of the plans (never a promise); a desk decision takes its default. Returns the counts of what was dealt with.
  Sea.staffHandle = function () {
    const S = FM.S,
      uc = W.userClub(),
      done = { bids: 0, sold: 0, press: 0, meetings: 0, desk: 0 };
    if (!uc) return done;
    for (const n of S.news.slice()) {
      if (n.type === 'bid' && n.data && n.data.status === 'open') {
        const p = S.players[n.data.pid],
          sq = W.squad(uc.id)
            .slice()
            .sort((a, b) => b.ca - a.ca),
          key = p && sq.indexOf(p) < 14 && sq.indexOf(p) >= 0;
        const ok = p && !key && (n.data.loan ? true : n.data.fee >= p.value * 0.95 && sq.length > 21);
        n.reply = FM.Transfers.respondBid(n, !!ok);
        n.handledBy = 'staff';
        done.bids++;
        if (ok && !n.data.loan && n.data.status === 'accepted') done.sold++;
      } else if (n.type === 'press' && !n.resolved && n.choices && n.choices.length) {
        const score = (c) =>
          ((c.fx && c.fx.board) || 0) + ((c.fx && c.fx.morale) || 0) + ((c.fx && c.fx.fans) || 0) * 0.5;
        let best = 0;
        n.choices.forEach((c, i) => {
          if (score(c) > score(n.choices[best])) best = i;
        });
        FM.Stories.applyPress(n, best);
        n.handledBy = 'staff';
        done.press++;
      } else if (n.type === 'meeting' && !n.resolved && n.choices && n.choices.length) {
        const order = ['capLeave', 'plans', 'fight', 'later'];
        const i = n.choices.findIndex((c) => order.includes(c.k));
        FM.People.resolveMeeting(n, Math.max(0, i));
        n.handledBy = 'staff';
        done.meetings++;
      } else if (n.type === 'youth' && n.intake && !n.done) {
        n.done = true; // (the staff sign the whole intake)
        n.handledBy = 'staff';
        done.desk++;
      } else if (n.type === 'desk' && !n.resolved) {
        FM.Market.resolve(n, n.def || 0);
        n.handledBy = 'staff';
        done.desk++;
      }
    }
    return done;
  };
  // What the day about to be played is called (progress indicator)
  Sea.dayLabel = function () {
    const S = FM.S,
      c = Sea.today();
    if (!c) return 'Season';
    if (S.day === S.calendar.length - 1) return 'Final day — then awards, retirements and the new season';
    return c.type === 'league'
      ? Sea.matchdayLabel(c)
      : c.type === 'cup'
        ? c.regional
          ? 'Regional cups'
          : c.super
            ? 'Super Cups'
            : c.world
              ? c.summer
                ? 'World Club Championship'
                : 'Intercontinental Cup'
              : c.stage
                ? /^Q[ABC]/.test(c.stage)
                  ? 'Continental qualifying'
                  : 'Continental night'
                : 'Cup day'
        : c.type === 'pre'
          ? 'Pre-season'
          : c.type === 'intl'
            ? 'International break' + (FM.Intl.windowName(c.tag) ? ' · ' + FM.Intl.windowName(c.tag) : '')
            : c.type === 'tourn'
              ? 'Summer finals'
              : 'Playoffs';
  };
  // A manager with a club and a national team: a skip stops the day before the nation's first match of a window (the next day to
  // play is the break, and the nation has a match in it), once, so the squad can be looked at before the final squad is made on the
  // day itself. Not asked of a manager with no club (his nation's match stops the skip as it is) or of the sim without stopping.
  Sea.natEve = function () {
    const S = FM.S,
      next = S.calendar[S.day];
    if (!W.employed() || !W.hasNationJob() || !next || next.type !== 'intl' || !/a$/.test(next.tag || '')) return false;
    if (S.eveDay === `${S.year}.${S.day}`) return false;
    const up = FM.Intl.upcoming()[0];
    return !!(up && up.opp && up.md === 1);
  };
  // Sim through days without a match of ours; stop for our next fixture, a decision in the feed,
  // a transfer window opening or closing, or the season's end
  // A generator (yields [daysDone, label] before each day) so a caller can pause between days to draw progress
  Sea.skipSteps = function* () {
    const S = FM.S;
    let summary = null,
      n = 0,
      winChange = false;
    const win0 = Sea.windowOpen(),
      dd0 = FM.Market.isDeadline(),
      seen = new Set([...(S.user.offers || []), ...(S.user.poach || [])].map((o) => o.id)),
      employed0 = W.employed();
    let deadline = false;
    Sea.stopRequested = false;
    S.autoSim = false;
    // Out of work: stop for any offer that wasn't on the table when the wait began (the window doesn't matter); in a job, for a
    // club that comes for you
    const newOffer = () => (W.employed() ? S.user.poach || [] : S.user.offers || []).some((o) => !seen.has(o.id));
    // (counted in days of the calendar, not in calendar entries: a week between two league rounds is seven days)
    const dn0 = Sea.dnToday();
    let k = 0;
    const nationOnly = !employed0 && W.hasNationJob();
    let natMatch = false,
      natEve = false;
    do {
      if (nationOnly && Sea.userFixture()) {
        natMatch = true; // (a match of the nation's is waiting: it is played, not skipped)
        break;
      }
      if (k > 400)
        throw new Error(
          `The skip went round ${k} times without reaching a match (day ${S.day} of ${S.calendar.length}).`,
        );
      yield [n, Sea.dayLabel()];
      summary = Sea.advance(null);
      k++;
      n = Math.max(n, Sea.dnToday() - dn0, 1);
      winChange = !summary && employed0 && Sea.windowOpen() !== win0;
      deadline = !summary && employed0 && !dd0 && FM.Market.isDeadline(); // stop for deadline day
    } while (
      !summary &&
      !Sea.stopRequested &&
      !winChange &&
      !deadline &&
      !(natEve = Sea.natEve()) &&
      !Sea.userFixture() &&
      !S.user.sacked &&
      W.employed() === employed0 &&
      !newOffer() &&
      Sea.today() &&
      k < (W.employed() ? 12 : 21) &&
      !Sea.pendingDecision()
    );
    return {
      summary,
      n,
      winChange,
      win0,
      deadline,
      natMatch,
      natEve: natEve && !!(S.eveDay = `${S.year}.${S.day}`),
      pending: !summary && Sea.pendingDecision(),
      pendingText: !summary && Sea.pendingText(),
      cap: !summary && k >= (W.employed() ? 12 : 21),
      stopped: !summary && Sea.stopRequested,
      newOffer: newOffer(),
    };
  };
  // Sim forward a number of days, our own matches included (played by the engine for us, as an instant result): stops early
  // for a decision in the feed, a transfer window opening or closing, deadline day, the season's end, a new job offer or a sacking
  // `arg` is a number of days, or { days, until }: until 'match' stops on the day of our next match (before it is played), until
  // 'season' goes on through transfer windows and deadline day (it still stops for a decision, a job offer or a sacking). opt.auto, the
  // sim without stopping, stops for neither a decision nor a job offer: only for a sacking or the end of the season
  Sea.simDaysSteps = function* (arg) {
    const S = FM.S,
      opt = typeof arg === 'object' ? arg : { days: arg },
      days = opt.days;
    let summary = null,
      n = 0,
      winChange = false,
      deadline = false;
    const handled = { bids: 0, sold: 0, press: 0, meetings: 0, desk: 0 };
    S.autoSim = !!opt.auto; // (a sim without stopping: the staff must not sell a key player for you, Contracts.releaseClauses)
    const win0 = Sea.windowOpen(),
      dd0 = FM.Market.isDeadline(),
      seen = new Set([...(S.user.offers || []), ...(S.user.poach || [])].map((o) => o.id)),
      employed0 = W.employed();
    const newOffer = () => (W.employed() ? S.user.poach || [] : S.user.offers || []).some((o) => !seen.has(o.id));
    Sea.stopRequested = false; // (set from outside, by the Stop button, between two days)
    // opt.auto: the staff handle every decision, and the sim goes on through windows and deadline day
    const hand = () => {
      if (!opt.auto || !employed0 || !W.employed()) return;
      const d = Sea.staffHandle();
      for (const k in d) handled[k] += d[k];
    };
    hand();
    // (the days asked for are days of the calendar: sim 7 days and it goes on for a week, however many matchdays that is)
    const dn0 = Sea.dnToday(),
      exact = !opt.until; // (a number of days goes on for exactly that many; the "until" choices jump from event to event)
    // A manager with a national team and no club has only that job: no sim stops over a match of the nation's that is waiting to be
    // played (a skip, a wait for an offer and "sim without stopping" used to play it unseen, two matches in 99 days in a playtest)
    const nationOnly = !employed0 && W.hasNationJob();
    let natMatch = false,
      natEve = false,
      rounds = 0;
    do {
      if (nationOnly && Sea.userFixture()) {
        natMatch = true;
        break;
      }
      // (every pass plays or passes a day: a few hundred is the most a skip can need. A bug that stops the day moving on used to
      // leave the sim going round for ever, "Simulating the matchday" on the screen: it stops with a reason now)
      if (++rounds > Math.max(1000, days * 4))
        throw new Error(
          `The simulation went round ${rounds} times without reaching the end (day ${S.day} of ${S.calendar.length}).`,
        );
      const entry = S.calendar[S.day],
        cur = Sea.dnToday();
      if (exact && entry && entry.dn != null && entry.dn > cur) {
        // nothing is on today: the day goes by, and the date moves on by one
        yield [n, 'A day with nothing on'];
        S.dnNow = cur + 1 >= entry.dn ? null : cur + 1;
        n++;
        summary = null;
      } else {
        yield [n, Sea.dayLabel()];
        const fx = employed0 && Sea.userFixture();
        if (fx) Sea.applyUserMatch(FM.quickSim(fx, !!fx.ko));
        summary = Sea.advance(null);
        if (exact) {
          // the day is played, and the date moves on by one (a second entry on the same date is part of the same day)
          const nx = S.calendar[S.day];
          if (!(nx && nx.dn === cur)) n++;
          if (!summary && nx && nx.dn != null && cur + 1 < nx.dn) S.dnNow = cur + 1;
        } else n = Math.max(n, Sea.dnToday() - dn0, 1);
      }
      if (!summary) hand();
      winChange = !summary && employed0 && !opt.auto && opt.until !== 'season' && Sea.windowOpen() !== win0;
      deadline = !summary && employed0 && !opt.auto && opt.until !== 'season' && !dd0 && FM.Market.isDeadline();
    } while (
      !summary &&
      !Sea.stopRequested &&
      !(opt.until === 'match' && employed0 && Sea.userFixture()) &&
      !winChange &&
      !deadline &&
      n < days &&
      !S.user.sacked &&
      W.employed() === employed0 &&
      (opt.auto || !newOffer()) && // (out of work, the sim without stopping does not stop for an offer either)
      (opt.auto || !(natEve = Sea.natEve())) &&
      Sea.today() &&
      (opt.auto || !Sea.pendingDecision())
    );
    S.autoSim = false;
    return {
      summary,
      n,
      days,
      winChange,
      win0,
      deadline,
      handled: opt.auto ? handled : null,
      natMatch,
      natEve: natEve && !!(S.eveDay = `${S.year}.${S.day}`),
      pending: !summary && Sea.pendingDecision(),
      pendingText: !summary && Sea.pendingText(),
      done: !summary && n >= days,
      stopped: !summary && Sea.stopRequested,
      newOffer: newOffer(),
    };
  };
  Sea.simDays = function (onDay, days) {
    const it = Sea.simDaysSteps(days);
    let r;
    while (!(r = it.next()).done) onDay && onDay(...r.value);
    return r.value;
  };
  Sea.skipToMatch = function (onDay) {
    const it = Sea.skipSteps();
    let r;
    while (!(r = it.next()).done) onDay && onDay(...r.value);
    return r.value;
  };

  // ---------- Advance one matchday ----------
  // userMatch: finished FM.Match for the user's fixture (or null if none today)
  Sea.advance = function (userMatch) {
    const S = FM.S;
    S.dnNow = null; // (the date is that of the day played; a sim by days sets it again afterwards)
    const today = Sea.today();
    if (today && today.type === 'pre') {
      const plan = S.user.preseason[today.idx];
      if (plan && plan.type === 'camp') Sea.runCamp(plan.key, plan.paid);
    }
    const fxs = Sea.dayFixtures();
    // Table before the round (taken earlier if our own result was applied ahead of the rest)
    const employed = W.employed() && !S.user.sacked;
    const snap = S.digestSnap || (today && today.type === 'league' && employed ? FM.Matchday.snapshot() : null);
    delete S.digestSnap;
    for (const fx of fxs) {
      if (fx.res) continue;
      const mine = W.isMine(fx.h) || W.isMine(fx.a);
      if (fx.intl) {
        FM.Intl.applyFixture(fx, mine && userMatch ? userMatch : FM.Intl.sim(fx));
        continue;
      }
      // Light and minimal leagues resolve their round-robin fixtures without the match engine
      const sim = !fx.ko && !fx.leg && S.comps[fx.comp].type === 'league' ? W.simOf(fx.comp) : 'full';
      if (sim !== 'full' && !mine) {
        FM.Tiers.play(fx, sim);
        continue;
      }
      const m = mine && userMatch ? userMatch : FM.quickSim(fx, !!fx.ko);
      Sea.apply(fx, m);
      if (mine) W.restorePlan(); // (a skipped day plays your match here, not through applyUserMatch)
    }
    if (today && (today.type === 'intl' || today.type === 'tourn')) FM.Intl.afterDay(today);
    if (S.ntApps && FM.Intl.processApps) FM.Intl.processApps(); // (a federation's answer to an application)
    if (snap && !(S.settings || {}).noDigest) FM.Matchday.digest(today, snap);
    if (today && today.type === 'league') {
      FM.Records.afterLeagueDay(today);
      FM.Records.totwDay(today, fxs);
      FM.Youth.round(); // the U21 and U18 leagues play too
      FM.Youth.clearCallups(); // (the day is done: this day's call-ups are spent)
      FM.Training.leagueDay();
    }
    // weekly processes
    const recUser = employed ? FM.Staff.impact('physio').rec : 0; // a good physio gets your players fit sooner
    // (days of rest count: three days to the next match give less back than four, a week more)
    const nextDay = S.calendar[S.day + 1],
      gapK = today && nextDay && today.dn !== undefined ? U.clamp((nextDay.dn - today.dn) / 3.5, 0.45, 1.5) : 1;
    Object.values(S.players).forEach((p) => {
      if (p.retired) return;
      // older legs recover more slowly between matches (so veterans get rested more often)
      // (everyone recovers a little each day: very old legs with little stamina must not run down for ever)
      const rec =
        30 +
        (p.attrs.stamina - 10) -
        Math.max(0, W.age(p) - 29) * Sea.AGE_RECOVERY +
        (recUser && W.isUser(p.clubId) ? recUser : 0) +
        FM.Training.recK(p);
      p.fitness = U.clamp(p.fitness + Math.max(5, rec * gapK), 0, 100);
      if (p.susp && !p.suspNew) p.susp--;
      delete p.suspNew;
    });
    FM.Injury.daily(); // rehab countdowns, returns, training knocks and illness
    if (S.day % 8 === 0) {
      FM.Finance.weekly(); // interest on debt, the board on the wage bill
      // (a value follows the time left on a contract, which runs down all season: worked out again every few weeks)
      for (const id in S.players) {
        const p = S.players[id];
        if (!p.retired) p.value = W.value(p);
      }
    }
    Sea.minimalSimWeek();
    Sea.freeAgents();
    if (employed) Sea.ensureUserSquad(11);
    Sea.ensureKeepers();
    Sea.ensureAiSquads();
    if (S.day % 6 === 0 && !Sea.windowOpen())
      FM.Transfers.aiProspects(
        Object.values(S.clubs).filter((c) => c.sim === 'full' && !W.isUserSide(c.id)),
        1,
        false,
      ); // (wonderkids get their minutes)
    Sea.finances();
    if (employed) {
      Sea.userMorale();
      if (S.day % 6 === 0) {
        FM.Staff.mindWeek();
        FM.Staff.motivate();
      }
      FM.People.staffDebate();
      FM.People.retireTalk();
    }
    if (S.day % 4 === 3) {
      const frac = 1 / Math.floor(S.calendar.length / 4);
      Object.values(S.players).forEach((p) => {
        if (p.retired) return;
        Sea.develop(p, frac);
        if (employed && (W.ownPlayer(p) || (p.loan && W.isUser(p.loan.from)))) Sea.logGrowth(p);
      });
    } // one year of growth per season, whatever its length
    if (employed) FM.Scouting.tick();
    if (Sea.windowOpen()) {
      if (!FM.Market.finishDeadline()) FM.Transfers.aiWindow(); // deadline day may have run hour by hour
      if (employed) {
        FM.Transfers.aiBidsForUser();
        if (FM.Market.isDeadline()) FM.Transfers.aiBidsForUser(); // late bids
        FM.Contracts.releaseClauses();
      }
    }
    FM.People.tick();
    const cd = Sea.today();
    if (cd && cd.type === 'league' && cd.round === W.scaleRound(D.YOUTH_ROUND)) Sea.youthIntake();
    if (employed) {
      Sea.facilities();
      Sea.boardCheck();
    }
    FM.Stories.daily();
    S.day++;
    // A sacking takes effect once the day is done: the club appoints a successor and you are out of work
    const summary = S.day >= S.calendar.length ? Sea.endSeason() : null;
    if (S.user.sacked) W.goUnemployed('sacked');
    else if (!W.employed()) Sea.jobMarket();
    else if (!summary) {
      Sea.poachTick();
      FM.Injury.riskHim(Sea.userFixture()); // a key man nearly fit before a big game
    }
    if (!summary) {
      FM.Market.newDay(); // deadline, trials, loanees, payments
      FM.Matchday.pregame(); // an opponent in form, a full house away: the squad feels it
      FM.Stories.preMatchPress(); // a big game today: the press want a word first
    }
    W.numberAll(S.players); // squad numbers for anyone the day brought in (academy intakes, regens)
    return summary;
  };

  // ---------- Out of work: the job market ----------
  // Offers come from clubs in your reputation range, more often from ones that are struggling. Each lasts a
  // week or so; up to three at a time. `initial` fills the list straight away (a sacking, a career start).
  Sea.dayIndex = () => FM.S.year * 1000 + FM.S.day;
  // ---------- Bigger clubs come for a manager who is doing well ----------
  // While you have a job, a club above yours may approach you: not often (a manager must have been in the job for a while, have
  // played some games and be doing better than the board expected, with the board behind him), one approach at a time, and it
  // stays on the table for a week or so (S.user.poach: [{ id, until, from }]). Accepting it means leaving your club; the old
  // club appoints a successor, as when you resign (FM.UI acts poachDo). Turning it down pleases the board and the fans a little.
  Sea.poachScore = function (c) {
    const comp = FM.S.comps[c.comp];
    if (!comp) return 0;
    const pos = W.position(c.id),
      exp = Sea.expectedPos(c);
    return U.clamp((exp - pos) / 6, 0, 1) * 0.5 + U.clamp((c.boardConf - 55) / 45, 0, 1) * 0.5;
  };
  Sea.poachTick = function () {
    const S = FM.S,
      u = S.user,
      c = W.userClub();
    if (!u || !c || u.sacked) return;
    const now = Sea.dayIndex();
    const before = (u.poach || []).length;
    u.poach = (u.poach || []).filter((o) => o.until > now && S.clubs[o.id] && o.id !== c.id);
    if (before && !u.poach.length) u.poachCool = now + 40; // (it lapsed unanswered)
    if (u.poach.length || (u.poachCool || 0) > now) return;
    if (u.jobSince && now - u.jobSince < 70) return;
    if (Sea.gamesPlayed(c.id) < 8) return;
    const score = Sea.poachScore(c);
    if (score < 0.3 || Math.random() > 0.03 * score) return;
    const pool = Object.values(S.clubs).filter(
      (x) =>
        x.sim === 'full' &&
        x.comp &&
        !x.parent &&
        x.id !== c.id &&
        x.rep >= c.rep + 4 &&
        x.rep <= u.rep + 15 &&
        x.rep <= FM.Style.effectiveRep(x) + 14,
    );
    if (!pool.length) return;
    const t = U.wpick(pool, (x) => 100 - Math.abs(x.rep - (u.rep + 5)) * 2);
    u.poach.push({ id: t.id, until: now + U.randi(7, 12), from: c.id });
    FM.News.add({
      type: 'board',
      title: `${t.name} want you as their manager`,
      body: `${t.name} have approached you. They admire what you are doing at ${c.name}. The offer stands for about a week: it is on your Home screen.`,
      clubId: t.id,
    });
  };
  // ---- The job board: clubs that are looking, and applications ----
  // Out of work the player no longer only waits for a call: a board of about a dozen clubs in the player's reputation range lists
  // the clubs looking for a manager (the unhappy ones come first), and an application gets an answer in two to six days: an offer
  // that stands for a week, or a no. The odds follow the gap between the club and the player's name; the top clubs want a licence.
  Sea.jobLicence = (c) => (c.rep >= 85 ? 'Continental A' : c.rep >= 75 ? 'Continental B' : null);
  Sea.jobOdds = function (c) {
    const u = FM.S.user,
      gap = c.rep - (u.rep + 5);
    return U.clamp(0.7 - gap * 0.035 + (c.boardConf < 45 ? 0.15 : 0), 0.05, 0.9);
  };
  Sea.jobGate = function (c) {
    const need = Sea.jobLicence(c);
    return need && D.BADGES.indexOf(FM.S.user.badges) < D.BADGES.indexOf(need)
      ? { ok: false, why: `Wants a ${need} licence` }
      : { ok: true, why: '' };
  };
  Sea.jobBoard = function () {
    const S = FM.S,
      u = S.user;
    if (!u || W.employed()) return [];
    const now = Sea.dayIndex(),
      taken = new Set([...(u.offers || []), ...(u.apps || [])].map((x) => x.id));
    let b = S.jobBoard;
    if (!b || b.year !== S.year || now - b.at >= 7 || b.rep !== Math.round(u.rep)) {
      const pool = Object.values(S.clubs).filter(
        (c) =>
          c.sim !== 'nation' &&
          c.comp &&
          !c.parent &&
          c.rep <= FM.Style.effectiveRep(c) + 14 &&
          c.rep >= u.rep - 30 &&
          c.id !== (u.unemployed && u.unemployed.since === S.year ? u.unemployed.from : null),
      );
      const ids = [];
      for (let i = 0; i < 12 && pool.length; i++) {
        const c = U.wpick(pool, (x) => Math.max(1, 100 - x.boardConf + 20 - Math.abs(x.rep - u.rep) * 0.5));
        pool.splice(pool.indexOf(c), 1);
        ids.push(c.id);
      }
      b = S.jobBoard = { at: now, year: S.year, rep: Math.round(u.rep), ids };
    }
    return b.ids.filter((id) => S.clubs[id] && !taken.has(id)).map((id) => S.clubs[id]);
  };
  Sea.applyForJob = function (id) {
    const S = FM.S,
      u = S.user,
      c = S.clubs[id];
    if (!u || W.employed() || !c) return { ok: false, msg: 'That is not possible now.' };
    u.apps = u.apps || [];
    if (u.apps.length >= 3) return { ok: false, msg: 'Three applications at once is the most: wait for an answer.' };
    if (u.apps.some((a) => a.id === id) || (u.offers || []).some((o) => o.id === id))
      return { ok: false, msg: `You have already been in touch with ${c.name}.` };
    const gate = Sea.jobGate(c);
    if (!gate.ok) return { ok: false, msg: `${c.name}: ${gate.why}.` };
    const now = Sea.dayIndex();
    u.apps.push({ id, at: now, reply: now + U.randi(2, 6), p: Sea.jobOdds(c) });
    return { ok: true, msg: `You applied to ${c.name}. They will reply in a few days.` };
  };
  Sea.answerApplications = function () {
    const S = FM.S,
      u = S.user,
      now = Sea.dayIndex();
    if (!u || !u.apps || !u.apps.length) return;
    const keep = [];
    for (const a of u.apps) {
      const c = S.clubs[a.id];
      if (!c) continue;
      if (a.reply > now) {
        keep.push(a);
        continue;
      }
      if (Math.random() < a.p) {
        u.offers = (u.offers || []).filter((o) => o.id !== a.id);
        u.offers.push({ id: a.id, until: now + U.randi(5, 10), why: 'applied' });
        FM.News.add({
          type: 'board',
          title: `${c.name} want to appoint you`,
          body: `The board were impressed at the interview and have made you an offer. It stands for about a week.`,
          clubId: c.id,
        });
      } else
        FM.News.add({
          type: 'board',
          title: `${c.name} have gone with someone else`,
          body: 'Your application was not successful. There will be other clubs.',
          clubId: c.id,
        });
    }
    u.apps = keep;
  };
  Sea.jobMarket = function (initial) {
    const S = FM.S,
      u = S.user;
    if (!u || W.employed()) return;
    Sea.answerApplications();
    const now = Sea.dayIndex();
    u.offers = (u.offers || []).filter((o) => o.until > now && S.clubs[o.id]);
    if (u.offers.length >= 3 || (!initial && Math.random() > 0.3)) return;
    const taken = new Set(u.offers.map((o) => o.id)),
      justLeft = u.unemployed && u.unemployed.since === S.year ? u.unemployed.from : null;
    // Any club of the world can have a vacancy, whatever tier its league is simulated in: offers used to come only from Full leagues
    // (and two lower divisions in Light), so a world with most leagues Minimal, or a career that began with no club (no league
    // of its own to be Full), had no job to offer, ever. Taking the job makes that league Full (W.applySimFocus).
    const pool = Object.values(S.clubs).filter(
      (c) =>
        c.sim !== 'nation' &&
        c.comp &&
        !c.parent && // a B team's job goes with the parent club's set-up, not to an outside manager
        !taken.has(c.id) &&
        c.id !== justLeft &&
        c.rep <= FM.Style.effectiveRep(c) + 14 && // clubs judge you by your name in their country first
        c.rep >= u.rep - 30,
    );
    for (let i = initial ? 3 : 1; i > 0 && pool.length; i--) {
      const c = U.wpick(
        pool,
        (x) => (100 - x.boardConf + 20 - Math.abs(x.rep - u.rep) * 0.5) * (1 + 0.6 * FM.Style.match(x)),
      );
      pool.splice(pool.indexOf(c), 1);
      u.offers.push({
        id: c.id,
        until: now + U.randi(5, 10),
        why: c.boardConf < 45 ? 'struggling' : c.rep > u.rep + 5 ? 'step up' : 'fresh start',
      });
      if (!initial)
        FM.News.add({
          type: 'board',
          title: `Job offer: ${c.name} want you as manager`,
          body: `${c.boardConf < 45 ? 'Results have been poor and the board want a change.' : 'The board think you are the right person to take the club forward.'} The offer stands for about a week.`,
          clubId: c.id,
        });
    }
  };

  // Every club keeps at least two goalkeepers (squads are topped up by headcount, which never guaranteed a
  // keeper: over long saves clubs ended up with an outfield player in goal and goals per game crept up).
  // Missing keepers are signed from free agents, or a young keeper is brought through.
  Sea.ensureKeepers = function () {
    const S = FM.S;
    let freeGK = null;
    for (const c of Object.values(S.clubs)) {
      if ((c.sim === 'minimal' && !c.comp) || W.army(c)) continue;
      // (the first team's keepers: one in the U21 or U18 side is not picked while the first team has a squad)
      const sq = W.squad(c.id),
        keepers = sq.filter((p) => p.pos === 'GK' && !p.team);
      // three for fully simulated clubs (two can both be injured or banned), two elsewhere; and never none fit
      const need = Math.max(c.sim === 'full' ? 3 : 2, keepers.some(W.available) ? 0 : keepers.length + 1);
      let n = keepers.length;
      if (n >= need) continue;
      // your own club is never covered for you: the feed warns you, once a fortnight, and the signing is yours to make
      if (W.isUser(c.id)) {
        const u = S.user;
        if (W.employed() && (keepers.length < 2 || !keepers.some(W.available)) && !(u.gkWarn > Sea.dayIndex() - 14)) {
          u.gkWarn = Sea.dayIndex();
          FM.News.add({
            type: 'club',
            title: keepers.length ? 'No fit goalkeeper' : 'You have no goalkeeper',
            body: keepers.length
              ? 'Every keeper on the books is injured or banned, and an outfield player will have to go in goal. Find cover in the free agents or on loan.'
              : 'There is not a goalkeeper on the books, and an outfield player will have to go in goal. Find one in the free agents or on loan.',
            clubId: c.id,
          });
        }
        continue;
      }
      const user = false,
        signed = [];
      while (n < need) {
        if (!freeGK) freeGK = Object.values(S.players).filter((p) => !p.clubId && !p.retired && p.pos === 'GK');
        const level = W.levelFor(c.rep);
        const fa = freeGK
          .filter((p) => !p.clubId && p.ca >= level - 20 && FM.Reg.policy(c, p).ok)
          .sort((a, b) => b.ca - a.ca)[0];
        let p = fa;
        if (p) {
          W.startSpell(p, c.id);
          p.wage = W.wageFor(p);
          p.contract = S.year + 1;
          if (!user) FM.Contracts.aiDeal(p, c);
        } else {
          p = W.genPlayer({
            nat: W.natFor ? W.natFor(c) : c.nat,
            pos: 'GK',
            age: U.randi(19, 23),
            ca: Math.round(level - 10),
            pa: W.potentialFor(level - 10, 21),
            clubId: c.id,
          });
          S.players[p.id] = p;
          W.rosterVer++; // (made straight into the club: the squad index is out of date until it is rebuilt)
          p.contract = S.year + 2;
        }
        n++;
        signed.push(p);
      }
      if (user)
        FM.News.add({
          type: 'club',
          title: `Emergency signing: ${signed.map((p) => W.name(p)).join(' and ')} (GK)`,
          body: `Short of fit goalkeepers, the sporting director has brought in cover on a short deal.`,
          clubId: c.id,
          pids: signed.map((p) => p.id),
        });
    }
  };

  // No AI club stays under 17 players (a window can close with a club that lost players late and found no deal): free agents of the
  // position it is shortest in come first, and a young player is brought through when none fits, as with the keepers above.
  Sea.AI_MIN_SQUAD = 17;
  Sea.ensureAiSquads = function () {
    const S = FM.S;
    let free = null;
    for (const c of Object.values(S.clubs)) {
      if (!c.comp || c.parent || (c.sim !== 'full' && c.sim !== 'light') || W.isUserSide(c.id) || W.army(c)) continue;
      let sq = W.squad(c.id);
      if (sq.length >= Sea.AI_MIN_SQUAD) continue;
      const level = W.levelFor(c.rep),
        tier = D.SQUAD_TIER[c.sim];
      for (let guard = 0; sq.length < Sea.AI_MIN_SQUAD && guard < 12; guard++) {
        // the position the club is furthest below its squad plan in
        const have = {};
        for (const p of sq) have[p.pos] = (have[p.pos] || 0) + 1;
        const pos = Object.keys(tier).sort((a, b) => tier[b] - (have[b] || 0) - (tier[a] - (have[a] || 0)))[0];
        if (!free) free = Object.values(S.players).filter((p) => !p.clubId && !p.retired);
        const fa = free
          .filter(
            (p) => !p.clubId && D.POS_GROUP[p.pos] === D.POS_GROUP[pos] && p.ca >= level - 25 && FM.Reg.policy(c, p).ok,
          )
          .sort((a, b) => b.ca - a.ca)[0];
        if (fa) {
          W.startSpell(fa, c.id);
          fa.wage = W.wageFor(fa);
          fa.contract = S.year + 1;
          FM.Contracts.aiDeal(fa, c);
        } else {
          const p = W.genPlayer({
            nat: W.natFor ? W.natFor(c) : c.nat,
            pos,
            age: U.randi(19, 24),
            ca: Math.round(level - 10),
            pa: W.potentialFor(level - 10, 21),
            clubId: c.id,
          });
          S.players[p.id] = p;
          W.rosterVer++; // (made straight into the club: the squad index is out of date until it is rebuilt)
          p.contract = S.year + 2;
        }
        sq = W.squad(c.id);
      }
    }
  };

  // The user's club never runs out of players: under `min` (18 for a new season, 14 at any time), the sporting
  // director signs free agents on one-year deals, or promotes youngsters when none fit, and says so in the feed
  Sea.ensureUserSquad = function (min, warn) {
    const S = FM.S,
      c = S.user && !S.user.sacked && W.userClub();
    if (!c || W.army(c)) return;
    const sq = W.squad(c.id);
    // a thin squad is yours to fix: the feed says so when the season starts (the floor below only keeps a team on the pitch)
    if (warn && sq.length >= min && sq.length < warn)
      FM.News.add({
        type: 'club',
        title: `Thin squad: ${U.plural(sq.length, 'player')}`,
        body: `You start the season with ${U.plural(sq.length, 'player')} under contract. Injuries and suspensions will bite: add depth in the transfer window or the free agents.`,
        clubId: c.id,
      });
    if (sq.length >= min) return;
    const want = D.SQUAD_TIER.full,
      level = W.levelFor(c.rep),
      signed = [];
    while (sq.length < min) {
      const counts = {};
      sq.forEach((p) => (counts[p.pos] = (counts[p.pos] || 0) + 1));
      const pos = Object.keys(want).find((k) => (counts[k] || 0) < want[k]) || U.pick(D.POS);
      const fa = Object.values(S.players)
        .filter((p) => !p.clubId && !p.retired && p.pos === pos && p.ca >= level - 18 && FM.Reg.policy(c, p).ok)
        .sort((a, b) => b.ca - a.ca)[0];
      let p = fa;
      if (p) {
        W.startSpell(p, c.id);
        p.wage = W.wageFor(p);
      } else {
        p = W.genPlayer({
          nat: c.nat,
          pos,
          age: U.randi(18, 20),
          ca: Math.round(level - 15),
          pa: W.potentialFor(level - 15, 19),
          clubId: c.id,
        });
        p.youth = c.id;
        S.players[p.id] = p;
      }
      p.contract = S.year + 1;
      sq.push(p);
      signed.push(p);
    }
    FM.News.add({
      type: 'club',
      title: `Too few players to field a team: ${signed.length} call-up${signed.length === 1 ? '' : 's'}`,
      body: `With only ${U.plural(sq.length - signed.length, 'player')} under contract, the club has added ${signed.map((p) => `${W.name(p)} (${p.pos}${p.youth === c.id ? ', academy' : ''})`).join(', ')} on one-year deals. Renew contracts before they expire to keep control of your squad.`,
      clubId: c.id,
      pids: signed.map((p) => p.id),
    });
  };

  // Free agents: released players look for a club at their level, and clubs with room sign them any day of the
  // season (no window needed for a free agent). The longer a player waits, the further down he'll go; veterans
  // who find nothing retire in the summer, and anyone unattached for a whole season drops out of the game.
  Sea.freeAgents = function () {
    const S = FM.S,
      now = Sea.dayIndex();
    const pool = Object.values(S.players).filter((p) => !p.clubId && !p.retired);
    if (!pool.length) return;
    const clubs = Object.values(S.clubs).filter((c) => !W.isUserSide(c.id) && !c.dissolved);
    const room = new Map(clubs.map((c) => [c.id, W.squadTarget(c) - W.squad(c.id).length])); // a real gap in the squad
    // Only a real squad gap gets filled (a club under its squad size, short in that position). In the window clubs
    // use transfers (T.fillGap) or free agents; once it has shut, a free agent is the only way to fill a gap.
    for (const p of U.shuffle(pool)) {
      if (p.freeSince == null) p.freeSince = now;
      if (Math.random() > (0.12 * 55) / S.calendar.length) continue; // agents take their time; clubs have other priorities (rate per week, whatever the calendar)
      if (FM.Market.onTrial(p) && Math.random() < 0.5) continue; // on trial with you: he waits to hear back
      const waited = (S.year - Math.floor(p.freeSince / 1000)) * S.calendar.length + S.day - (p.freeSince % 1000);
      const lower = 8 + Math.min(14, waited * 0.4),
        want = D.SQUAD_TIER;
      const fits = clubs.filter((c) => {
        if (room.get(c.id) <= 0) return false;
        const lvl = W.levelFor(c.rep);
        if (p.ca < lvl - lower || p.ca > lvl + 4) return false;
        const same = W.squad(c.id).filter((q) => q.pos === p.pos).length;
        return same < ((want[c.sim] || want.full)[p.pos] || 2);
      });
      if (!fits.length) continue;
      const c = fits.sort((a, b) => b.rep - a.rep)[Math.floor(Math.random() * Math.min(3, fits.length))];
      if (!FM.Transfers.canRegister(c, p)) continue;
      FM.Transfers.execute(p, c.id, 0, FM.Transfers.wageDemand(p, c));
      p.contract = S.year + (W.age(p) >= 30 ? 1 : U.randi(1, 2));
      delete p.freeSince;
      room.set(c.id, room.get(c.id) - 1);
    }
  };

  // Overseas (minimal simulation) clubs: synthetic appearances so scouts see form & stats
  Sea.minimalSimWeek = function () {
    const S = FM.S;
    Object.values(S.clubs)
      .filter((c) => c.sim === 'minimal' && !c.comp)
      .forEach((c) => {
        // league clubs get stats from their fixtures
        const sq = W.squad(c.id)
          .sort((a, b) => b.ca - a.ca)
          .slice(0, 13);
        const avg = U.avg(sq, (p) => p.ca);
        sq.forEach((p) => {
          if (p.inj || Math.random() < 0.15) return;
          const r = Math.round(U.clamp(U.gauss(6.6 + (p.ca - avg) / 15, 0.6), 4.5, 9.8) * 10) / 10;
          p.season.apps++;
          p.season.mins = (p.season.mins || 0) + U.randi(55, 90);
          p.lastSenior = S.day;
          p.season.rsum += r;
          p.career.apps++;
          if (p.career.apps === 1) FM.Records.noteDebut(p);
          const sp = W.spell(p);
          if (sp) sp.apps++;
          p.form.push(r);
          p.form = p.form.slice(-10);
          if (
            Math.random() <
            ({ ST: 0.4, W: 0.22, WM: 0.14, AM: 0.2, CM: 0.08 }[p.pos] || 0.03) * (p.attrs.finishing / 12)
          ) {
            p.season.goals++;
            p.career.goals++;
            if (sp) sp.goals++;
          }
        });
      });
  };

  Sea.finances = function () {
    const S = FM.S,
      todays = Sea.dayFixtures();
    const wageBill = {};
    Object.values(S.players).forEach((p) => {
      if (!p.clubId || p.retired || p.service) return; // (a conscript is paid by the army, not by a club)
      const payer = FM.Youth.owner(p.clubId); // a B-team player is paid by the parent club
      if (p.loan) {
        wageBill[payer] = (wageBill[payer] || 0) + p.wage * p.loan.share;
        wageBill[p.loan.from] = (wageBill[p.loan.from] || 0) + p.wage * Math.max(0, 1 - p.loan.share);
      } else wageBill[payer] = (wageBill[payer] || 0) + p.wage;
    });
    const days = S.calendar.length,
      wk = D.WAGE_WEEKS / days;
    Object.values(S.clubs).forEach((c) => {
      if (c.sim !== 'full') return;
      const comp = S.comps[c.comp],
        F = FM.Finance;
      // Broadcast and commercial money arrive every day, in the country's mix (FM.Finance); gate only on home days,
      // from the crowd that turned up
      const a = F.annual(c),
        fin = (c.fin = c.fin || { tv: 0, com: 0, gate: 0, att: 0, homes: 0 });
      const tv = a.tv / days,
        com = a.com / days;
      let gate = 0;
      const hf = todays.find((f) => f.h === c.id && !f.neutral);
      if (hf) {
        const opp = FM.clubOf(hf.a),
          { att, fill } = F.attendance(c, opp, c.rival === hf.a),
          t = F.TICKETS[F.ticket(c)];
        const homes = Math.max(6, (comp.fixtures ? comp.fixtures.length / 2 : 11) + 2);
        gate = (a.gate / homes) * (fill / 0.85) * (c.stadium.cap / (c.stadium.cap0 || c.stadium.cap)) * t.price;
        if (hf.res) hf.res.att = att;
        fin.att += att;
        fin.homes++;
        fin.last = att;
        FM.Records.noteCrowd(c, att, hf);
        if (t.mood) c.fanMood = U.clamp((c.fanMood ?? 60) + t.mood, 0, 100);
      }
      fin.tv += tv;
      fin.com += com;
      fin.gate += gate;
      let inc = tv + com + gate;
      // the away trip: a coach for a short way, a flight for a long one (FM.Lore.tripCost)
      const af =
        FM.Lore && todays.find((f) => f.a === c.id && !f.neutral && !f.intl && S.comps[f.comp].type !== 'friendly');
      const trip = af ? FM.Lore.tripCost(c, af.h) : 0;
      if (trip) {
        fin.travel = (fin.travel || 0) + trip;
        if (W.isUser(c.id)) Sea.spend('travel', trip);
      }
      const staffW = W.isUser(c.id) ? U.sum(W.userStaff(), (st) => st.wage) * wk : 0;
      const wages = (wageBill[c.id] || 0) * wk + staffW;
      // the rest of what it costs to run the club (FM.Finance.runningRate), a little every day
      const run = ((a.tv + a.com + a.gate) * F.runningRate(c)) / days;
      fin.run = (fin.run || 0) + run;
      if (W.isUser(c.id)) Sea.spend('running', run);
      if (W.isUser(c.id)) {
        Sea.spend('wages', wages - staffW);
        Sea.spend('staff', staffW);
      }
      c.balance += inc - wages - trip - run;
      if (W.isUser(c.id)) {
        const bonuses = S.user.bonusesToday || 0; // appearance/goal bonuses were paid as matches finished
        S.user.bonusesToday = 0;
        c.ledger.push({ day: S.day, inc: Math.round(inc), exp: Math.round(wages + bonuses + trip + run) });
        c.ledger = c.ledger.slice(-40);
      }
    });
  };

  // A club's season revenue potential. Wages rise ~exponentially with quality (value ∝ 1.13^CA,
  // CA ≈ 25 + 0.58·rep), so revenue follows the same curve: ~$55M at rep 88, ~$8M at rep 60.
  Sea.revenuePotential = (c) => 55e6 * Math.exp(0.071 * (c.rep - 88));

  Sea.userMorale = function () {
    const club = W.userClub();
    const sq = W.squad(club.id).sort((a, b) => b.ca - a.ca);
    // The captain's mood spreads: a happy one lifts the dressing room's resting point, an unhappy one drags it
    const capt = FM.Matchday.captainOf(club.id),
      rest = !capt ? 65 : capt.morale >= 75 ? 68 : capt.morale < 35 ? 59 : 65;
    sq.forEach((p, i) => {
      if (i < 13 && p.season.apps < Math.floor(Sea.gamesPlayed(p.clubId) * 0.4) && !p.inj) {
        p.morale = Math.max(0, p.morale - (p.hid.amb >= 14 ? 3 : 1.5));
        if (p.morale < 35 && !p.flagMinutes) {
          p.flagMinutes = true;
          FM.People.requestMeeting(p, 'minutes');
        }
      } else p.morale = U.lerp(p.morale, rest, 0.05);
    });
  };

  // ---------- Facilities ----------
  Sea.FAC = {
    training: { name: 'Training Ground', icon: 'dumbbell', effect: 'Faster player development' },
    academy: { name: 'Youth Academy', icon: 'sprout', effect: 'Better & more youth intake prospects' },
    medical: { name: 'Medical Centre', icon: 'cross', effect: 'Shorter injury layoffs' },
    analytics: { name: 'Analytics Dept.', icon: 'chart', effect: 'Moneyball insights in scout reports' },
    stadium: { name: 'Stadium', icon: 'stadium', effect: '+6,000 capacity per level' },
    fanzone: { name: 'Fan Zone', icon: 'party', effect: 'Commercial income & fan mood' },
    museum: { name: 'Club Museum', icon: 'columns', effect: 'Reputation & honours legends' },
  };
  Sea.facCost = (k, lvl) => Math.round(((k === 'stadium' ? 9e6 : 2.2e6) * Math.pow(lvl, 1.5)) / 1e5) * 1e5;
  Sea.facWeeks = (k, lvl) => (k === 'stadium' ? 8 : 3) + lvl * 2;
  Sea.upgrade = function (k) {
    const c = W.userClub(),
      lvl = c.facilities[k];
    if (lvl >= 5 || c.building) return false;
    const cost = Sea.facCost(k, lvl);
    if (c.balance < cost) return false;
    c.balance -= cost;
    c.building = { k, weeks: Sea.facWeeks(k, lvl) };
    return true;
  };
  // Your own club's move to a new ground: a season or so of building, paid up front. The new one is about 40% bigger,
  // takes the name you choose and keeps the old one in its history
  Sea.GROUND = { perSeat: 1500, weeks: 40, conf: 55, mood: 6 };
  Sea.moveCost = (c) => Math.round((FM.Records.movedCap(c.stadium.cap) * Sea.GROUND.perSeat) / 1e5) * 1e5;
  // Why the club cannot start building a new ground, or '' when it can
  Sea.moveWhy = (c) => {
    if (!c.city || !c.stadium) return 'The club has no town to build in';
    if (FM.Records.stadium(c).moved) return 'The club has already moved once';
    if (c.building) return 'Other building work is under way';
    if (c.boardConf < Sea.GROUND.conf) return `The board need more confidence in you first (${Sea.GROUND.conf}%)`;
    if (c.balance < Sea.moveCost(c)) return `It costs ${U.money(Sea.moveCost(c))}, more than the club has in the bank`;
    return '';
  };
  Sea.startMove = function (suffix) {
    const c = W.userClub();
    if (Sea.moveWhy(c) || !FM.Records.GROUND_NAMES.includes(suffix)) return false;
    const name = `${c.city} ${suffix}`;
    if (name === c.stadium.name) return false;
    c.balance -= Sea.moveCost(c);
    c.building = { k: 'move', weeks: Sea.GROUND.weeks, name };
    FM.News.add({
      type: 'club',
      title: `${c.name} are to move to a new ground`,
      body: `Work starts on ${name}. It will take about ${U.plural(Sea.GROUND.weeks, 'week')}.`,
      clubId: c.id,
    });
    return true;
  };
  Sea.facilities = function () {
    const c = W.userClub();
    if (!c.building) return;
    if (--c.building.weeks <= 0) {
      const k = c.building.k;
      if (k === 'move') {
        const name = c.building.name;
        delete c.building;
        if (FM.Records.moveGround(c, name)) {
          c.fanMood = Math.min(100, (c.fanMood ?? 60) + Sea.GROUND.mood);
          FM.News.add({
            type: 'club',
            title: `${name} opens`,
            body: `${c.name} leave ${c.stadium.was} for a ground that holds ${c.stadium.cap.toLocaleString()}.`,
            clubId: c.id,
          });
        }
        return;
      }
      c.facilities[k]++;
      if (k === 'stadium') FM.Records.expandStadium(c, 6000, 'New stand');
      if (k === 'museum') W.nudgeRep(c, 1);
      FM.News.add({
        type: 'club',
        title: `${Sea.FAC[k].name} upgrade complete`,
        body: `Now level ${c.facilities[k]}. ${Sea.FAC[k].effect}.`,
        clubId: c.id,
      });
      delete c.building;
    }
  };

  Sea.boardCheck = function () {
    const S = FM.S,
      c = W.userClub();
    const firstSeason = (S.user.joinedClubYear || S.user.joined) === S.year;
    if (FM.People.ultimatumFailed()) S.user.sacked = true;
    else if (
      !firstSeason &&
      FM.Season.baseRound() >= 14 &&
      c.boardConf < 10 + FM.Board.patience(c) &&
      W.position(c.id) > Sea.expectedPos(c) + 3 &&
      !S.user.sacked
    ) {
      S.user.sacked = true;
    } else if (S.day > 6 && c.boardConf < 30 + FM.Board.patience(c) && !c.warned) {
      c.warned = true;
      FM.News.add({
        type: 'board',
        title: 'The board are concerned',
        body: 'Results are well below expectations. The chairman wants to see immediate improvement.',
        clubId: c.id,
      });
    }
  };

  // ---------- Season end ----------
  // How much of the world is simulated is chosen for each league at the start of the save and on the last day of each season, for
  // the next one: S.simNext holds the choices made, S.simPrefs the tier each league is set to (W.applySimFocus lifts the leagues around
  // your club to Full for as long as you are there, and they go back to this tier after)
  Sea.applySimNext = function () {
    const S = FM.S,
      next = S.simNext;
    let n = 0;
    for (const id in next || {}) {
      const comp = S.comps[id];
      if (!comp || !['full', 'light', 'minimal'].includes(next[id])) continue;
      (S.simPrefs = S.simPrefs || {})[id] = next[id];
      comp.baseSim = next[id];
      n++;
    }
    delete S.simNext;
    return n;
  };
  // Your player of the season (the best average rating over enough games) and your top scorer, read before the season's
  // figures are cleared
  Sea.seasonStars = function (squad) {
    const rating = (p) => p.season.rsum / p.season.apps,
      most = Math.max(0, ...squad.map((p) => p.season.apps)),
      regulars = squad.filter((p) => p.season.apps && p.season.apps >= Math.min(10, most)),
      best = regulars.sort((a, b) => rating(b) - rating(a))[0],
      scorer = squad.filter((p) => p.season.goals > 0).sort((a, b) => b.season.goals - a.season.goals)[0];
    return {
      poty: best ? { pid: best.id, name: W.name(best), apps: best.season.apps, rating: rating(best) } : null,
      scorer: scorer ? { pid: scorer.id, name: W.name(scorer), goals: scorer.season.goals } : null,
    };
  };
  // What your club did this season that was written down: the records it set, and the last few headlines about it
  const RECORD_TITLE = /^(Club record|Club-record|Record crowd|Record season)/;
  Sea.seasonNews = function (news, clubId, year) {
    const mine = news.filter((n) => n.clubId === clubId && n.year === year && n.title);
    return {
      records: [...new Set(mine.filter((n) => RECORD_TITLE.test(n.title)).map((n) => n.title))].slice(0, 4),
      headlines: mine
        .filter((n) => n.type === 'headline' && !RECORD_TITLE.test(n.title))
        .slice(0, 3)
        .map((n) => n.title),
    };
  };
  Sea.endSeason = function () {
    Sea.testimonials();
    Sea.moveSpots(); // (the places in the continental cups, by coefficient, before they are handed out)
    Sea.updateYouthRatings();
    const S = FM.S,
      log = S.seasonLog,
      club = W.userClub();
    const entry = {
      year: S.year,
      label: Sea.seasonLabel(),
      comps: {},
      promoted: [],
      relegated: [],
      upsets: log.upsets.sort((a, b) => b.gap - a.gap).slice(0, 3),
      transfers: log.transfers.sort((a, b) => b.fee - a.fee).slice(0, 5),
      user: club ? { club: club.id } : null,
    };
    entry.academy = Sea.bestAcademy();
    FM.Records.noteSeasonGoals();
    FM.Records.noteSeasonAssists();
    const moves = [];
    const userCompId = club && club.comp,
      objs = club ? Sea.objectives(club) : [];
    const qualified = {};
    const inLeague = {}; // (gathered once: a filter of every player for every league is slow in a big world)
    for (const p of Object.values(S.players)) {
      if (p.retired || !p.clubId) continue;
      const id = S.clubs[p.clubId].comp;
      (inLeague[id] = inLeague[id] || []).push(p);
    }
    for (const comp of W.leagues()) {
      const t = W.sortedTable(comp);
      const players = inLeague[comp.id] || [];
      const top = players.slice().sort((a, b) => b.season.goals - a.season.goals)[0];
      const poty = players
        .filter((p) => p.season.apps >= 12)
        .sort((a, b) => b.season.rsum / b.season.apps - a.season.rsum / a.season.apps)[0];
      const ypoty = players
        .filter((p) => W.age(p) <= 21 && p.season.apps >= 8)
        .sort((a, b) => b.season.rsum / b.season.apps - a.season.rsum / a.season.apps)[0];
      // a playoff league's champion is whoever wins its final (a league with two tournaments has a champion of each, the
      // season's being the last); the best record takes the Shield
      // (a Europe play-off ranks the clubs it is played by and decides no title)
      const euro = comp.rules.playoffs && comp.rules.playoffs.europe,
        promoKo = comp.rules.playoffs && comp.rules.playoffs.promo,
        kt = euro || promoKo ? null : W.koType(comp),
        nT = comp.torneos ? comp.torneos.length : 1,
        results = kt
          ? Array.from({ length: nT }, (_, i) => Sea.koResult(comp, i))
          : comp.torneos // (two tournaments with no play-off: the leader of each is its champion)
            ? comp.torneos.map((_, i) => {
                const tt = W.torneoTable(comp, i);
                return { champion: tt[0].id, runnerUp: tt[1].id };
              })
            : [],
        lastRes = results.filter(Boolean).pop(),
        // (a division of separate tables: the better of the pools' leaders is its champion, the other its runner-up)
        lead = comp.pools
          ? comp.pools.map((ids) => t.find((r) => ids.includes(r.id))).sort((a, b) => b.pts - a.pts || b.gd - a.gd)
          : [t[0], t[1]],
        champId = lastRes ? lastRes.champion : lead[0].id,
        runnerId = lastRes ? lastRes.runnerUp : lead[1].id;
      const playoffsOf = (M) =>
        Object.fromEntries(
          ['M1', 'M2', 'M3', 'M4'].map((k) => [
            k,
            ((M && ((M['N' + k[1]] && M['N' + k[1]].length ? M['N' + k[1]] : M[k]) || M[k])) || [])
              .filter((f) => f.res)
              .map((f) => ({
                h: f.h,
                a: f.a,
                hg: f.res.hg,
                ag: f.res.ag,
                pens: f.res.pens || null,
                w: winnerOf(f),
              })),
          ]),
        );
      const lastKo = comp.ko && comp.ko[nT - 1];
      entry.comps[comp.id] = {
        name: comp.name,
        sim: comp.sim || 'full',
        nat: comp.nat,
        champion: champId,
        runnerUp: runnerId,
        ...(kt ? { playoffs: playoffsOf(lastKo) } : {}),
        ...(comp.rules.mls ? { shield: t[0].id, conf: { ...comp.conf } } : {}),
        ...(comp.torneos
          ? {
              torneos: comp.torneos.map((tn, i) => ({
                name: tn.name,
                champion: results[i] ? results[i].champion : null,
                runnerUp: results[i] ? results[i].runnerUp : null,
                table: W.torneoTable(comp, i).map((r) => ({ id: r.id, p: r.p, pts: r.pts, gd: r.gd })),
                playoffs: playoffsOf(comp.ko && comp.ko[i]),
              })),
            }
          : {}),
        ...(comp.groups
          ? {
              split: {
                names: comp.rules.split.names,
                groups: comp.groups.map((g) => g.slice()),
                halve: !!comp.rules.split.halve,
              },
            }
          : {}),
        ...(comp.inter && comp.inter.done
          ? {
              inter: Sea.interTables(comp).map((tt) => ({
                champion: tt[0].id,
                table: tt.map((r) => ({ id: r.id, p: r.p, pts: r.pts, gd: r.gd })),
              })),
            }
          : {}),
        // the whole table, every club's record: the archive behind club histories
        table: t.map((r) => ({ id: r.id, p: r.p, w: r.w, d: r.d, l: r.l, gf: r.gf, ga: r.ga, pts: r.pts, gd: r.gd })),
        toty: FM.Records.toty(comp.id), // the team of the season
        topScorer: top && { pid: top.id, name: W.name(top), club: top.clubId, goals: top.season.goals },
        poty: poty && {
          pid: poty.id,
          name: W.name(poty),
          club: poty.clubId,
          avg: +(poty.season.rsum / poty.season.apps).toFixed(2),
        },
        ypoty: ypoty && { pid: ypoty.id, name: W.name(ypoty), club: ypoty.clubId },
      };
      const champ = S.clubs[champId];
      if (comp.tier === 1) Sea.noteTrend(comp.nat, champ);
      // every tournament's champion has the title (the same club can have both)
      for (const r of results.filter(Boolean).length ? results.filter(Boolean) : [{ champion: champId }])
        S.clubs[r.champion].titles[comp.id] = (S.clubs[r.champion].titles[comp.id] || 0) + 1;
      if (comp.torneos) entry.comps[comp.id].champions = results.map((r) => r && r.champion);
      if (comp.rules.mls) {
        const sh = S.clubs[t[0].id];
        sh.titles[comp.id + 'S'] = (sh.titles[comp.id + 'S'] || 0) + 1;
        FM.News.add({
          type: 'world',
          title: `${sh.name} win the Supporters' Shield`,
          body: `The best record in ${comp.name}: ${U.plural(t[0].pts, 'point')}.${champId !== sh.id ? ` ${champ.name} went on to win the ${comp.short === 'US1' ? 'MLS Cup' : 'league final'}.` : ' They went on to win the final too.'}`,
          clubId: sh.id,
        });
      }
      const R0 = comp.rules;
      if (comp.torneos)
        results.forEach((r, i) => {
          if (r)
            FM.News.add({
              type: 'world',
              title: `${S.clubs[r.champion].name} win the ${R0.playoffs && R0.playoffs.once ? comp.name + ' play-off' : comp.torneos[i].name}`,
              body: `${comp.name}: ${S.clubs[r.champion].name} beat ${S.clubs[r.runnerUp].name} in the final.`,
              clubId: r.champion,
            });
        });
      if (comp.inter && comp.inter.done) {
        // the Intermedio: the better of its two group winners is its champion
        const w = Sea.interTables(comp)
          .map((tt) => tt[0])
          .sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga))[0];
        if (w)
          FM.News.add({
            type: 'world',
            title: `${S.clubs[w.id].name} win the Intermedio`,
            body: `${comp.name}: ${S.clubs[w.id].name} finished first in their Intermedio group with ${U.plural(w.pts, 'point')}.`,
            clubId: w.id,
          });
      }
      if (euro) {
        const er = Sea.koResult(comp, 0);
        if (er)
          FM.News.add({
            type: 'world',
            title: `${S.clubs[er.champion].name} win the ${FM.Cups.regionName(comp.nat) || 'Europe'} play-off`,
            body: `${comp.name}: ${S.clubs[er.champion].name} beat ${S.clubs[er.runnerUp].name} in the final of the play-off for a place in ${FM.Cups.regionName(comp.nat) || 'Europe'}.`,
            clubId: er.champion,
          });
      }
      W.nudgeRep(champ, 2);
      W.growClub(champ, 0.15); // a champion's support grows, and with it the most the club can become
      // Merit payments + reputation drift toward league standing
      // (a division of separate tables ranks its clubs pool by pool: the first of each, then the second of each ...)
      const ranked = comp.pools
        ? Array.from({ length: Math.max(...comp.pools.map((p) => p.length)) }, (_, k) =>
            comp.pools.map((ids) => t.filter((r) => ids.includes(r.id))[k]).filter(Boolean),
          ).flat()
        : t;
      const n = t.length,
        [repTop, repBot] = comp.repBand || { 1: [88, 60], 2: [62, 46], 3: [50, 38] }[comp.tier] || [60, 40];
      const prizes = FM.Finance.leaguePrizes(comp, ranked);
      ranked.forEach((r, i) => {
        const c = S.clubs[r.id];
        if (c.sim === 'full') FM.Finance.prize(c, prizes[i], comp.name + ' prize money');
        W.driftRep(c, repTop - ((repTop - repBot) * i) / (n - 1));
        if (i < 3 && n >= 8) W.growClub(c, 0.04);
      });
      if (poty) S.players[poty.id].cult += 5;
      const R = comp.rules;
      // Qualification relationship: this league's top n enter another competition next season
      // a playoff league sends its champion and its Shield winner first, then the next best records
      const champs = comp.torneos
        ? ((entry.comps[comp.id] && entry.comps[comp.id].champions) || []).filter(Boolean).reverse()
        : [champId];
      const order = kt || comp.torneos ? [...new Set([...champs, t[0].id, ...t.map((r) => r.id)])] : t.map((r) => r.id);
      // (a club under sanction next season is passed over: the next one takes the place)
      const open = order.filter(
        (id) => !Sea.clubBanned(id, S.year + 1) && !(S.clubs[id].policy && S.clubs[id].policy.maxAge),
      ); // (nor is a national development side)
      if (R.qualify) qualified[R.qualify.to] = (qualified[R.qualify.to] || []).concat(open.slice(0, R.qualify.n));
      // a nation with no place in its part of the world's main cup sends its champion to that cup's qualifying rounds
      const qualCup = FM.Cups.qualCup(comp);
      if (qualCup && open.length) (qualified[qualCup.id + 'Q'] = qualified[qualCup.id + 'Q'] || []).push(open[0]);
      // second-tier continental cups: the next places down (in that order, so a playoff champion is never in two cups)
      for (const cc of D.CONTINENTALS) {
        const k = cc.feeders && FM.Cups.feedersOf(cc)[comp.id];
        if (!k) continue;
        const from = FM.Cups.skipFor(comp.id, cc);
        qualified[cc.id] = (qualified[cc.id] || []).concat(open.slice(from, from + k));
      }
      // a division of separate tables (rules.pools) sends its places from each pool's own table
      const tables = comp.pools && R.pools ? comp.pools.map((ids) => t.filter((r) => ids.includes(r.id))) : [t];
      // (relegation by points average: the clubs with the lowest average over the last seasons go down, not the bottom of this one)
      if (R.relegate)
        (R.average
          ? Sea.averageRows(comp, t).slice(0, R.relegate.n)
          : tables.flatMap((pt) => pt.slice(-R.relegate.n))
        ).forEach((r) => moves.push([r.id, comp.id, R.relegate.to]));
      if (R.promote) {
        // (promote.best: only the best of the groups' winners go up at once)
        if (R.promote.best != null)
          for (const r of Sea.directUp(comp, tables)) moves.push([r.id, comp.id, R.promote.to]);
        else
          for (const pt of tables) {
            const rows = FM.Youth.promotable(comp, pt);
            // (promote.winners: the winners of the two tournaments go up (Colombia's Primera B), the places that are left to the table)
            const first =
              R.promote.winners && comp.torneos
                ? [...new Set(champs)]
                    .filter((id) => rows.some((r) => r.id === id))
                    .map((id) => rows.find((r) => r.id === id))
                    .slice(0, R.promote.auto)
                : [];
            first
              .concat(rows.filter((r) => !first.includes(r)))
              .slice(0, R.promote.auto)
              .forEach((r) => moves.push([r.id, comp.id, R.promote.to]));
          }
        // (a promotion play-off over the groups' places: the winner of each knockout goes up)
        if (promoKo)
          for (let g = 0; g < (promoKo === 'groups' ? comp.pools.length : 1); g++) {
            const pr = Sea.koResult(comp, g);
            if (!pr) continue;
            moves.push([pr.champion, comp.id, R.promote.to]);
            FM.News.add({
              type: 'world',
              title: `${S.clubs[pr.champion].name} win the promotion play-off`,
              body: `${comp.name}: ${S.clubs[pr.champion].name} beat ${S.clubs[pr.runnerUp].name} in the final of the promotion play-off and go up to the ${S.comps[R.promote.to].name}.`,
              clubId: pr.champion,
            });
          }
        const fin = comp.playoff && (comp.playoff.final2 || comp.playoff.final);
        if (fin && fin.res) {
          const w = winnerOf(fin);
          entry.comps[comp.id].playoffWinner = w;
          moves.push([w, comp.id, R.promote.to]);
        }
      }
    }
    // relegation play-offs: the winner of the tie plays in the upper division next season
    for (const t of Object.values(S.relTies || {})) {
      const fin = t.leg2 || t.leg1;
      if (!fin || !fin.res) continue;
      const w = winnerOf(fin),
        up = S.clubs[t.up],
        down = S.clubs[t.down];
      if (w === t.up) moves.push([t.up, t.lower, t.u], [t.down, t.u, t.lower]);
      FM.News.add({
        type: 'world',
        title: `${(w === t.up ? up : down).name} win the relegation play-off`,
        body: w === t.up ? `${up.name} go up and ${down.name} go down.` : `${down.name} stay up; ${up.name} stay down.`,
        clubId: w,
      });
    }
    S.relTies = null;
    // the European knockout cups: the domestic cup winners, and the clubs just below the Trophy's places
    for (const d of D.EURO_CUPS)
      if (d.feeders)
        for (const comp of W.leagues()) {
          const k = d.feeders[comp.id];
          if (!k) continue;
          const table = (entry.comps[comp.id] && entry.comps[comp.id].table) || [];
          const ids = table.map((r) => r.id).filter((id) => !Sea.clubBanned(id, S.year + 1));
          const from = FM.Cups.skipFor(comp.id, d);
          qualified[d.id] = (qualified[d.id] || []).concat(ids.slice(from, from + k));
        }
    // a domestic cup's winner who has no continental place takes the one his cup carries (D.CUP_PLACE), in place of the lowest
    // club of his nation in that cup: the number of places stays what the league sends
    for (const c of W.domesticCups()) {
      const to = (D.CUP_PLACE || {})[c.id],
        w = c.winner,
        list = to && qualified[to];
      if (
        !list ||
        !w ||
        !S.clubs[w] ||
        Sea.clubBanned(w, S.year + 1) ||
        (S.clubs[w].policy && S.clubs[w].policy.maxAge)
      )
        continue;
      if (Object.values(qualified).some((a) => a.includes(w))) continue;
      let k = -1;
      list.forEach((id, i) => {
        if (S.clubs[id] && S.clubs[id].nat === S.clubs[w].nat) k = i;
      });
      if (k >= 0) list[k] = w;
    }
    qualified.HC = FM.Cups.holdersFor(qualified, entry);
    for (const k of Object.keys(qualified)) qualified[k] = qualified[k].filter((id) => !Sea.clubBanned(id, S.year + 1)); // (a cup winner under sanction too)
    S.qualified = qualified;
    entry.qualified = qualified;
    entry.cups = {};
    entry.regional = {}; // county cups and state championships: kept apart, they are not the season's trophies
    entry.supers = {}; // super cups: kept apart, a nation's cup winners and champions already hold the season's trophies
    for (const c of Object.values(S.comps))
      if (c.type !== 'league' && c.winner)
        (c.type === 'regional' ? entry.regional : c.type === 'super' ? entry.supers : entry.cups)[c.id] = {
          name: c.name,
          winner: c.winner,
          runnerUp: c.runnerUp,
          awards: c.awards || null, // its awards and team of the tournament
        };
    // Each club's season in the archive beside the tables: its manager, top scorer and cup runs
    {
      // the club's top scorer, and the man with most appearances, over every competition of the season
      const topBy = {},
        appsBy = {};
      for (const p of Object.values(S.players)) {
        if (p.retired || !p.clubId) continue;
        const g = p.season.goals || 0,
          a = p.season.apps || 0;
        if (g > 0 && (!topBy[p.clubId] || g > topBy[p.clubId].g || (g === topBy[p.clubId].g && a < topBy[p.clubId].a)))
          topBy[p.clubId] = { g, a, n: W.name(p), id: p.id };
        if (a > 0 && (!appsBy[p.clubId] || a > appsBy[p.clubId].a)) appsBy[p.clubId] = { a, n: W.name(p), id: p.id };
      }
      const cups = Object.values(S.comps).filter(
        (c) => c.type === 'cup' || c.type === 'continental' || (c.type === 'world' && c.clubs && c.clubs.length),
      );
      entry.clubInfo = {};
      for (const c of Object.values(S.clubs)) {
        if (!c.comp || !S.comps[c.comp] || c.sim === 'nation') continue;
        const m = W.isUser(c.id) ? null : c.manager && S.staff[c.manager],
          runs = cups.map((x) => [x.name, FM.Cups.runOf(x, c.id)]).filter((x) => x[1]);
        entry.clubInfo[c.id] = {
          m: W.isUser(c.id) ? S.user.name : m ? `${m.fn} ${m.ln}` : '',
          t: topBy[c.id] ? [topBy[c.id].n, topBy[c.id].g, topBy[c.id].id] : null,
          a: appsBy[c.id] ? [appsBy[c.id].n, appsBy[c.id].a, appsBy[c.id].id] : null,
          c: runs,
        };
      }
    }
    // Apply promotion/relegation relationships (then put any B team now level with its parent back down)
    const applyMove = ([id, from, to]) => {
      const c = S.clubs[id];
      S.comps[from].clubs = S.comps[from].clubs.filter((x) => x !== id);
      S.comps[to].clubs.push(id);
      c.comp = to;
      (S.comps[to].tier < S.comps[from].tier ? entry.promoted : entry.relegated).push(id);
      W.nudgeRep(c, S.comps[to].tier < S.comps[from].tier ? 4 : -5);
    };
    moves.forEach(applyMove);
    FM.Youth.fixBTeams().forEach(applyMove);

    Sea.applySimNext(); // the league detail chosen on the last day takes effect
    W.applySimFocus(); // after promotion and relegation: your (possibly new) league and its neighbours go full
    W.topUpFullSquads(); // (a league that became Full gets the bigger squads of that tier)
    // User evaluation (out of work: the season is recorded, but there is nothing to judge)
    if (!club) {
      S.archive.push(entry);
      FM.History.capture(entry);
      const summary = {
        entry,
        userPos: null,
        trophies: [],
        promoted: false,
        relegated: false,
        objs: [],
        sacked: false,
        unemployed: true,
      };
      FM.People.seasonEnd(summary);
      FM.Stories.seasonEnd(entry);
      if (S.nteams) {
        entry.intl = FM.Intl.seasonResults();
        entry.strength = FM.Intl.strengths(); // (the national generations are read from every season, worked or not)
        summary.intl = entry.intl;
        FM.Intl.seasonEnd(entry);
      }
      Sea.newSeason(entry);
      return summary;
    }
    const userComp = entry.comps[userCompId];
    const userPos = userComp.table.findIndex((r) => r.id === club.id) + 1;
    let trophies = [];
    if (userComp.champions)
      userComp.champions.forEach(
        (id, i) => id === club.id && trophies.push(`${userComp.name} (${userComp.torneos[i].name})`),
      );
    else if (userComp.champion === club.id) trophies.push(userComp.name);
    if (userComp.playoffWinner === club.id) trophies.push('Playoff winners');
    if (userComp.shield === club.id) trophies.push("Supporters' Shield");
    const promoted = entry.promoted.includes(club.id),
      relegated = entry.relegated.includes(club.id);
    if (promoted) S.user.stats.promotions++;
    S.user.stats.trophies += trophies.length; // cup wins are counted when the final is played
    Object.values(entry.cups).forEach((x) => {
      if (x.winner === club.id) trophies.push(x.name);
    });
    const met = objs.filter((o) => o.ok || (o.promo && promoted)).length;
    // places short of the board's minimum league finish (a sacking needs a big miss and a board out of patience)
    const primary = objs.find((o) => o.id === 'pos');
    const missBy = primary && !(primary.ok || (primary.promo && promoted)) ? Math.max(0, userPos - primary.min) : 0;
    // the board's verdict: each demand by its weight (the league aim and minimum count most), trophies, relegation
    club.boardConf = U.clamp(
      club.boardConf +
        FM.Board.verdict(objs, promoted) +
        FM.Board.judgePlan(club) +
        (trophies.length ? 20 : 0) -
        (relegated ? 35 : 0),
      0,
      100,
    );
    const firstSeason = (S.user.joinedClubYear || S.user.joined) === S.year;
    S.user.rep = U.clamp(
      S.user.rep + trophies.length * 6 + (met - 1) * 3 + (promoted ? 5 : 0) - (relegated ? 6 : 0),
      1,
      99,
    );
    if (promoted && !S.user.history.some((h) => h.promoted))
      Sea.milestone(S.user, 'promotion', 'Your first promotion', `${club.name} go up under you.`);
    if (trophies.length && !S.user.history.some((h) => h.trophies && h.trophies.length))
      Sea.milestone(S.user, 'trophy', 'Your first trophy', `${trophies[0]} is yours.`);
    S.user.history.push({
      year: S.year,
      club: club.id,
      pos: userPos,
      comp: userComp.name,
      trophies,
      promoted,
      relegated,
    });
    entry.user = {
      club: club.id,
      comp: userCompId,
      pos: userPos,
      trophies,
      promoted,
      relegated,
      objectivesMet: met,
      objectives: objs.length,
    };
    S.archive.push(entry);
    FM.History.capture(entry);
    const summary = {
      entry,
      userPos,
      trophies,
      promoted,
      relegated,
      objs,
      stars: Sea.seasonStars(W.squad(club.id)),
      news: Sea.seasonNews(S.news, club.id, S.year),
      sacked: club.boardConf < 20 + FM.Board.patience(club) * 1.2 && (relegated || (!firstSeason && missBy >= 1)),
    };

    FM.Style.seasonEnd(club); // a board of your kind (or not)
    FM.People.seasonEnd(summary);
    FM.Stories.seasonEnd(entry);
    // Summer international tournaments were played on the last days of the calendar
    if (S.nteams) {
      entry.intl = FM.Intl.seasonResults();
      entry.strength = FM.Intl.strengths();
      summary.intl = entry.intl;
      FM.Intl.seasonEnd(entry);
    }
    Sea.newSeason(entry);
    Sea.ensureKeepers(); // a keeper who left or retired must not leave a squad without one before the first match
    if (summary.sacked) S.user.sacked = true;
    return summary;
  };

  // Tactical equilibrium: when the whole game drifts toward more (or fewer) goals, defending adapts. Each summer the
  // chance rate moves part of the way back toward the calibrated scoring level (damped, capped at ±15%). It never
  // changes the differences between teams, and the first season always plays the raw engine.
  Sea.settleEra = function () {
    const S = FM.S,
      e = S.eraLog;
    delete S.eraLog;
    if (!e || e.n < 200) return;
    S.era = U.clamp((S.era || 1) * Math.pow(FM.CAL.targetGoals / (e.g / e.n), 0.6), 0.85, 1.15);
  };
  // ---------- Sanctions ----------
  // A club kept out of international competition for some seasons (S.bans, set in the world editor; a nation's are in FM.Intl.banned):
  // its place in a continental cup goes to the next club of its league
  Sea.clubBanned = (id, year = FM.S.year) =>
    (FM.S.bans || []).some((b) => b.kind === 'club' && b.id === id && year >= b.from && year <= b.to);
  // the feed on the day a sanction begins (the new season's first day), and when one ends
  Sea.sanctionNews = function () {
    const S = FM.S;
    for (const b of S.bans || []) {
      const club = b.kind === 'club' && S.clubs[b.id],
        nat = b.kind === 'nation' && FM.D.NATIONS[b.id],
        name = club ? club.name : nat ? nat.name : null;
      if (!name || (b.from !== S.year && b.to + 1 !== S.year)) continue;
      FM.News.add({
        type: 'world',
        title: b.from === S.year ? `${name} banned from international competition` : `${name}'s ban is over`,
        body:
          b.from === S.year
            ? `${name} ${b.kind === 'club' ? 'are' : 'is'} out of ${b.kind === 'club' ? 'the continental cups' : 'qualifying and the tournaments'} until the end of ${b.to}${b.why ? ` (${b.why})` : ''}; ${b.kind === 'club' ? 'the next club of the league takes the place' : 'the next nation in line takes the place'}.`
            : `${name} can enter international competition again.`,
        ...(club ? { clubId: club.id } : {}),
        keep: true,
      });
    }
  };
  // ---------- Expansion ----------
  // A closed league (nothing goes up or down) can take new clubs at the start of a season, as a franchise league does: the clubs come
  // from FM.D.EXPANSION (ready-made fictional clubs, js/expansion.js) and fill their squads in an expansion draft from the clubs already
  // in the league (FM.WorldDef.expansionDraft). The request is queued (S.expansionQueue: { league id: how many }) and runs as the
  // new season is made, before its fixtures are drawn.
  Sea.isClosed = function (id) {
    const c = FM.S.comps[id];
    if (!c || c.type !== 'league') return false;
    const r = c.rules || {};
    if (r.promote || r.relegate) return false;
    return !Object.values(FM.S.comps).some(
      (x) =>
        x.type === 'league' &&
        x.rules &&
        ((x.rules.promote && x.rules.promote.to === id) || (x.rules.relegate && x.rules.relegate.to === id)),
    );
  };
  Sea.expansionPool = (id) => ((FM.D.EXPANSION || {})[id] || []).filter((r) => !FM.S.clubs['c_' + r[1]]);
  // The queued clubs as they will join, one row each ([name, code, city, colour 1, colour 2, identity, reputation, ground, capacity,
  // abbreviation, nickname]), with anything the manager changed on top (S.expansionCustom: { league id: [a patch per club] })
  const CUSTOM = { name: 0, city: 2, c1: 3, c2: 4, identity: 5, rep: 6, ground: 7, cap: 8, abbr: 9, nick: 10 };
  // Which club of the pool each slot takes: the manager's pick (S.expansionPick: { league id: [pool index per slot] }), else the
  // first one nobody else has
  const expansionIdx = (id, n) => {
    const picks = (FM.S.expansionPick || {})[id] || [],
      used = new Set(picks.filter((x) => x != null));
    let next = 0;
    return Array.from({ length: n }, (_, i) => {
      if (picks[i] != null) return picks[i];
      while (used.has(next)) next++;
      used.add(next);
      return next;
    });
  };
  Sea.expansionClubs = function (id, n) {
    const custom = (FM.S.expansionCustom || {})[id] || [],
      pool = Sea.expansionPool(id);
    return expansionIdx(id, n)
      .map((idx, i) => {
        if (!pool[idx]) return null;
        const r = pool[idx].slice();
        for (const [k, v] of Object.entries(custom[i] || {}))
          if (k in CUSTOM && v !== '' && v != null) r[CUSTOM[k]] = v;
        return r;
      })
      .filter(Boolean);
  };
  // Swap the club in slot i for the next one of the pool that no other slot has (the changes made to the old one go with it)
  Sea.rerollExpansion = function (id, i) {
    const S = FM.S,
      n = Math.max(Sea.expansionQueued(id), i + 1),
      pool = Sea.expansionPool(id),
      idx = expansionIdx(id, n),
      taken = new Set(idx.filter((_, j) => j !== i));
    for (let step = 1; step <= pool.length; step++) {
      const k = (idx[i] + step) % pool.length;
      if (taken.has(k)) continue;
      S.expansionPick = S.expansionPick || {};
      const picks = (S.expansionPick[id] = idx.slice());
      picks[i] = k;
      Sea.customiseExpansion(id, i, null);
      return true;
    }
    return false;
  };
  // Keep (or, with null, clear) the manager's changes to the club in slot i of a league's new clubs
  Sea.customiseExpansion = function (id, i, patch) {
    const S = FM.S;
    S.expansionCustom = S.expansionCustom || {};
    const list = (S.expansionCustom[id] = S.expansionCustom[id] || []);
    if (patch) list[i] = patch;
    else delete list[i];
    if (!list.some(Boolean)) delete S.expansionCustom[id];
  };
  // The draft's settings for n new clubs joining a league of `rest` clubs: each club protects its best 12 and loses as few as it can
  Sea.expansionSpec = function (rest, n) {
    for (const maxLoss of [1, 2, 3, 4]) {
      const size = Math.min(20, Math.floor((rest * maxLoss) / n));
      if (size >= 18 || maxLoss === 4) return { protect: 12, maxLoss, size };
    }
  };
  // How many clubs a closed league can take: up to three, as many as the pool and the draft can supply (11 players a club at least)
  Sea.expansionMax = function (id) {
    const c = FM.S.comps[id];
    if (!Sea.isClosed(id) || (FM.S.settings && FM.S.settings.noLiveEdit)) return 0; // (a career with the editor off has no expansion)
    const rest = c.clubs.length;
    let n = Math.min(3, Sea.expansionPool(id).length);
    while (n > 0 && (rest < 6 || Sea.expansionSpec(rest, n).size < 11)) n--;
    // a league of two zones or two conferences needs them to stay equal in size, or its clubs would play different numbers of games
    const r = c.rules || {};
    if (r.zones) while (n > 0 && (rest + n) % 2) n--;
    if (r.conferences) {
      const conf = W.conferenceOf(c),
        names = Object.keys(r.conferences),
        size = Object.fromEntries(names.map((k) => [k, c.clubs.filter((x) => conf[x] === k).length]));
      const equal = (k) => {
        const s = { ...size };
        for (let i = 0; i < k; i++) s[Object.keys(s).sort((a, b) => s[a] - s[b])[0]]++;
        return Object.values(s)[0] === Object.values(s)[1];
      };
      while (n > 0 && !equal(n)) n--;
    }
    return n;
  };
  Sea.expansionQueued = (id) => (FM.S.expansionQueue || {})[id] || 0;
  // whether the queued clubs fill their squads in an expansion draft (the default) or bring a squad of their own
  Sea.expansionDraft = (id) => !(FM.S.expansionNoDraft || {})[id];
  Sea.setExpansionDraft = function (id, draft) {
    const S = FM.S;
    S.expansionNoDraft = S.expansionNoDraft || {};
    if (draft) delete S.expansionNoDraft[id];
    else S.expansionNoDraft[id] = true;
  };
  Sea.queueExpansion = function (id, n) {
    const S = FM.S;
    n = Math.max(0, Math.min(n, Sea.expansionMax(id)));
    S.expansionQueue = S.expansionQueue || {};
    if (n) S.expansionQueue[id] = n;
    else delete S.expansionQueue[id];
    return n;
  };
  // A league that splits after its regular season (the Scottish split, the Belgian play-offs) has to fit the clubs it now has: the
  // regular season is the same number of meetings among more clubs, and the new clubs join the last group
  Sea.fitSplit = function (comp, added) {
    const sp = comp.rules && comp.rules.split;
    if (!sp || !added) return;
    const n = comp.clubs.length,
      per = (k) => (k % 2 ? k : k - 1);
    const legs = Math.max(1, Math.round(sp.after / per(n - added)));
    sp.after = legs * per(n);
    sp.groups = sp.groups.slice();
    sp.groups[sp.groups.length - 1] += added;
  };
  Sea.runExpansions = function () {
    const S = FM.S,
      q = S.expansionQueue || {};
    for (const id of Object.keys(q)) {
      const comp = S.comps[id],
        n = Math.min(q[id], Sea.expansionMax(id));
      if (!comp || !n) continue;
      const added = [];
      for (const row of Sea.expansionClubs(id, n)) {
        const [, code, , , , , , , , abbr, nick] = row;
        FM.D.CLUB_INFO[code] = [abbr, nick, S.year];
        const c = W.mkClub(row.slice(0, 9), id, comp.nat, comp.sim);
        c.short = abbr;
        c.nick = nick || '';
        c.founded = S.year;
        added.push(c);
      }
      if (!added.length) continue;
      Sea.fitSplit(comp, added.length);
      const spec = Sea.expansionSpec(comp.clubs.length - added.length, added.length);
      const draft = Sea.expansionDraft(id);
      if (draft) FM.WorldDef.expansionDraft(S, id, { clubs: added.map((c) => c.id), ...spec });
      else {
        // no draft: the new clubs start with no players at all (the squad they were made with goes), and sign free agents and
        // young players through the pre-season (Sea.ensureAiSquads and the market)
        for (const c of added) for (const p of W.squad(c.id)) delete S.players[p.id];
        W.rosterVer++;
      }
      // (a player of ours the draft took leaves the line-up)
      const t = S.user && S.user.tactic;
      if (t && t.lineup)
        t.lineup = t.lineup.map((pid) =>
          pid && S.players[pid] && S.players[pid].clubId === S.user.clubId ? pid : null,
        );
      for (const c of added) if (FM.Lore && FM.Lore.addClub) FM.Lore.addClub(c);
      FM.News.add({
        type: 'world',
        title: `${comp.name} expands: ${added.map((c) => c.name).join(' and ')} join${added.length === 1 ? 's' : ''} the league`,
        body: draft
          ? `${U.plural(added.length, 'new club')} for the new season, with ${added.length === 1 ? 'its' : 'their'} players drafted from the existing clubs (each protected its best ${spec.protect}).`
          : `${U.plural(added.length, 'new club')} for the new season, starting with no players: they sign free agents and young players through the pre-season, and no player was taken from the existing clubs.`,
        clubId: added[0].id,
      });
    }
    S.expansionQueue = {};
    S.expansionNoDraft = {};
    S.expansionCustom = {};
    S.expansionPick = {};
  };
  // The continental places move with the nations' coefficients; a change is in the news
  Sea.moveSpots = function () {
    const changes = FM.Cups.reallocate();
    const mine = FM.W.userClub();
    changes
      .filter((c) => c.from[0] !== c.to[0])
      .sort((a, b) => Math.abs(b.to[0] - b.from[0]) - Math.abs(a.to[0] - a.from[0]))
      .slice(0, 5)
      .forEach((c) => {
        const cup = FM.D.CONTINENTALS.find((x) => x.region === c.region && !(x.tier > 1)),
          nat = FM.D.NATIONS[c.league.nat].name,
          d = c.to[0] - c.from[0];
        FM.News.add({
          type: 'world',
          title: `${nat} ${d > 0 ? 'gain' : 'lose'} a ${cup.name} place${Math.abs(d) > 1 ? 's' : ''}`,
          body: `After the season's results in the continental cups, ${nat} ${d > 0 ? 'climb' : 'slip'} in the coefficient ranking: ${c.to[0]} ${cup.name} ${c.to[0] === 1 ? 'place' : 'places'} next season (${c.from[0]} before).`,
          cat: 'competitions',
          clubId: mine && mine.nat === c.league.nat ? mine.id : undefined,
          keep: !!(mine && mine.nat === c.league.nat),
        });
      });
    return changes;
  };
  Sea.newSeason = function (entry) {
    const S = FM.S;
    if (S.pendingEdit && FM.WorldDef) FM.WorldDef.applyPending(S); // league formats, cups and the calendar changed in the editor take hold with the new season
    Sea.settleEra();
    FM.Records.captainSeason(); // who wore the armband this season (before the year turns)
    FM.Injury.expireDecisions(true); // last season's medical questions are settled before the year turns
    S.year++;
    FM.Finance.sponsorsTick(); // (a title sponsor's deal may have run out)
    FM.Analytics.newSeason();
    Object.values(S.clubs).forEach((cl) => ((cl.forms = undefined), (cl.lastDn = undefined))); // (the formations used are counted afresh; a new calendar has no last match)
    const loanBuys = FM.Transfers.endLoans();
    FM.Youth.seasonReport(); // the academy report, before the season figures are cleared
    // retirements, contracts, history snapshot
    Object.values(S.players).forEach((p) => {
      if (p.retired) return;
      // every season is kept, a row per club played for (save size is no constraint for a downloadable game)
      const rows = W.seasonRows(p, S.year - 1);
      if (rows.length) p.history = (p.history || []).concat(rows);
      delete p.splits;
      Sea.rustPositions(p);
      Sea.shiftPotential(p); // young players' potential moves with how the season went
      Sea.mentorYear(p); // a year with a mentor: his habits rub off
      Sea.lateYear(p); // visibility, breakouts and the step up (while the season's numbers are still his)
      FM.Market.promiseCheck(p); // was a promise of games kept?
      FM.People.threadYear(p); // what came of your choices
      p.shotsPrev = p.shots; // (last season's shots stay for his shot map until he has taken enough this season)
      p.shots = undefined;
      p.season = W.blankSeason();
      p.cupApps = undefined; // (a new season: nobody is cup-tied)
      p.flagMinutes = false;
      p.lastGrowth = 0;
      W.updateRep(p); // his name follows the season
      // what he told you in the season that has just ended holds; otherwise the usual odds
      if (p.retiring === S.year - 1 || (p.stayOn !== S.year - 1 && Math.random() < Sea.retireChance(p)))
        return Sea.retire(p);
      // a pre-contract agreed in the winter: he moves on a free now
      if (p.pre && FM.Market.completePre(p)) return W.refresh(p);
      delete p.preWarned;
      if (p.clubId && p.contract < S.year) {
        const c = S.clubs[p.clubId];
        if (W.isUser(p.clubId)) {
          // No automatic renewals: anyone you didn't re-sign during the season leaves on a free
          FM.News.add({
            type: 'club',
            title: `${W.name(p)} leaves on a free`,
            body: `His contract expired without a new deal.${W.hasTrait(p, 'Loyal') ? ' He wanted to stay.' : ''}`,
            pid: p.id,
            clubId: p.clubId,
          });
          W.spell(p).to = S.year - 1;
          p.clubId = null;
          p.team = undefined; // a free agent is in no youth side
          p.listed = false;
          p.loanListed = false;
          if (S.user.tactic.lineup) S.user.tactic.lineup = S.user.tactic.lineup.map((x) => (x === p.id ? null : x));
        } else if (Sea.aiRenews(p, c)) {
          p.contract = S.year + (W.age(p) >= 31 ? 1 : U.randi(1, 3));
          // veterans renew nearer their market wage (up to a quarter less); younger players never take a cut
          // and a player paid far above what this club pays for his ability comes down by up to a sixth a year, so wages do not only ratchet up
          const fair = W.wageFor(p, c);
          // (a club over its wage limit gives no raise, and brings an overpaid man down further)
          p.wage = FM.Transfers.stretched(c)
            ? Math.round(Math.max(Math.min(p.wage, fair), p.wage * 0.75) / 50) * 50
            : W.age(p) >= 32
              ? Math.round(Math.max(fair, p.wage * 0.75) / 50) * 50
              : p.wage > fair * 1.1
                ? Math.round(Math.max(fair, p.wage * 0.85) / 50) * 50
                : Math.max(p.wage, fair);
          FM.Transfers.settle(p);
        } else {
          W.spell(p).to = S.year - 1;
          p.clubId = null;
          p.team = undefined; // a free agent is in no youth side
        }
      }
      W.refresh(p);
    });
    Sea.lateDigest(); // the season's late bloomers and step-ups, in one item
    // AI squad trimming: release surplus players; ageing free agents retire; cap the free-agent pool
    Object.values(S.clubs).forEach((c) => {
      if (W.isUser(c.id)) return;
      const sq = W.squad(c.id);
      const worth = (p) => p.ca + (W.age(p) <= 20 ? (p.pa - p.ca) * 0.5 : 0) - Math.max(0, W.age(p) - 29) * 2; // clubs plan for decline
      sq.sort((a, b) => worth(a) - worth(b));
      // release the least useful, but never a club's last two goalkeepers
      // (a squad that is allowed to grow a little every summer grows without end, and its wage bill with it)
      while (sq.length > W.squadTarget(c) + 2) {
        const i = sq.findIndex(
          (p) => p.pos !== 'GK' || sq.filter((q) => q.pos === 'GK').length > (c.sim === 'full' ? 3 : 2),
        );
        if (i < 0) break;
        const [p] = sq.splice(i, 1);
        W.spell(p).to = S.year - 1;
        p.clubId = null;
        p.team = undefined; // a free agent is in no youth side
      }
      // Wages are renegotiated as the years go by: a player paid above what this club pays for his ability (his ability has fallen,
      // or the club has) comes a quarter of the way down to it each summer, half the way at a club whose wage bill has outgrown its
      // income. Without it a wage bill only ever rises, and clubs below the top drift into trouble
      if (c.sim === 'full' || c.sim === 'light') {
        const k = FM.Transfers.stretched(c) ? 0.75 : FM.Finance.wageRatio(c) > 0.75 ? 0.5 : 0.25;
        for (const p of sq) {
          const fair = W.wageFor(p, c);
          if (p.wage > fair * 1.1) p.wage = Math.round((p.wage - (p.wage - fair) * k) / 50) * 50;
        }
      }
    });
    // Unattached veterans: a decent one released at 31–33 looks for a club lower down rather than retiring on
    // the spot (he retires from there later); the chance rises with age, and faster for weaker players
    const free = Object.values(S.players).filter((p) => !p.clubId);
    const R = Sea.FA_RETIRE;
    free
      .filter((p) => {
        const a = W.age(p);
        if (a < 31) return false;
        const chance = (a - R.from) * R.perYear + (p.ca < 50 ? R.weak : p.ca < 58 ? R.weak / 2 : 0);
        return Math.random() < U.clamp(chance, R.min, 1);
      })
      .forEach((p) => Sea.retire(p));
    // Unattached for a whole season: he has left professional football (a notable career still gets its farewell)
    const intl = S.nteams ? FM.Intl.squadIds() : new Set(); // (an international without a club is kept)
    Object.values(S.players)
      .filter(
        (p) => !p.clubId && !p.retired && p.freeSince != null && p.freeSince < (S.year - 1) * 1000 && !intl.has(p.id),
      )
      .forEach((p) => (p.career.apps >= 380 ? Sea.retire(p) : delete S.players[p.id]));
    // Keep the pool a sensible size: the least employable (weakest, bar young players with a future) drop out first
    const worthFA = (p) => p.ca + (W.age(p) <= 21 ? (p.pa - p.ca) * 0.4 : 0);
    const pool = Object.values(S.players)
      .filter((p) => !p.clubId && !p.retired)
      .sort((a, b) => worthFA(a) - worthFA(b));
    // (the pool is trimmed from the weakest up, bar players in a national squad)
    while (pool.length > 150 && pool.some((p) => !intl.has(p.id))) {
      const gone = pool.splice(
        pool.findIndex((p) => !intl.has(p.id)),
        1,
      )[0];
      delete S.players[gone.id];
    }
    // A thin market gets a few unattached pros from leagues outside the game (only when needed, never a flood)
    for (let i = pool.length; i < 40; i++) {
      const age = U.randi(22, 31),
        ca = W.freeAgentCA(),
        p = W.genPlayer({
          nat: U.pick(D.nationCodes()),
          pos: U.pick(D.POS),
          age,
          ca,
          pa: W.potentialFor(ca, age),
        });
      p.contract = S.year;
      p.freeSince = Sea.dayIndex();
      S.players[p.id] = p;
    }
    // national development sides (Under-21, Under-23): the players who are now too old for them move on, unattached
    for (const c of Object.values(S.clubs)) {
      const lim = c.policy && c.policy.maxAge;
      if (!lim) continue;
      for (const p of W.squad(c.id).slice()) {
        if (W.age(p) <= lim || p.loan) continue;
        const sp = W.spell(p);
        if (sp) sp.to = S.year - 1;
        p.clubId = null;
        p.team = undefined;
        p.listed = false;
        p.freeSince = Sea.dayIndex();
        if (W.isUser(c.id))
          FM.News.add({
            type: 'club',
            title: `${W.name(p)} is too old for ${c.name}`,
            body: `At ${W.age(p)}, he has left the national development side.`,
            pid: p.id,
            clubId: c.id,
          });
      }
      W.rosterVer++;
    }
    Sea.ensureUserSquad(11, 18);
    // squads replenish (AI). The unattached are gathered once, by position, in the order of the players: a search of every
    // player in the world for each empty place was most of the time the season change took
    const spare = {};
    for (const p of Object.values(S.players)) if (!p.clubId && !p.retired) (spare[p.pos] = spare[p.pos] || []).push(p);
    Object.values(S.clubs).forEach((c) => {
      if (W.isUser(c.id) || W.army(c) || c.dissolved) return;
      const sq = W.squad(c.id);
      const need = W.squadTarget(c) - sq.length;
      const want = W.squadWant(c);
      for (let i = 0; i < need; i++) {
        const counts = {};
        sq.forEach((p) => (counts[p.pos] = (counts[p.pos] || 0) + 1));
        const pos = Object.keys(want).find((k) => (counts[k] || 0) < want[k]) || U.pick(D.POS);
        const floor = W.levelFor(c.rep) - 12,
          fa = (spare[pos] || []).find((p) => !p.clubId && p.ca >= floor && FM.Reg.policy(c, p).ok);
        if (fa) {
          W.startSpell(fa, c.id);
          fa.contract = S.year + 2;
          FM.Contracts.aiDeal(fa, c);
          sq.push(fa);
          continue;
        }
        const age =
            c.policy && c.policy.maxAge ? U.randi(Math.min(18, c.policy.maxAge), c.policy.maxAge) : U.randi(19, 29),
          ca = Math.round(U.gauss(W.levelFor(c.rep) - 3, 4));
        const p = W.genPlayer({ nat: W.natFor(c), pos, age, ca, pa: W.potentialFor(ca, age), clubId: c.id });
        S.players[p.id] = p;
        sq.push(p);
      }
      if (c.sim === 'light') c.budget = Math.max(3e5, Math.round((Sea.revenuePotential(c) * 0.25) / 1e5) * 1e5);
      if (c.sim === 'full') {
        // Owners don't sit on cash: excess over 2× annual revenue goes into infrastructure, debt and dividends
        const R = Sea.revenuePotential(c),
          excess = c.balance - 2 * R;
        if (excess > 0) {
          c.balance -= excess * 0.6;
          if (excess > 3e7 && Math.random() < 0.35) {
            FM.Records.expandStadium(c, 4000, 'Redevelopment');
            c.facilities.training = Math.min(5, (c.facilities.training || 2) + 1);
            FM.News.add({
              type: 'world',
              title: `${c.name} unveil major redevelopment`,
              body: `A ${U.money(excess * 0.6)} investment in the stadium and training ground. Capacity rises to ${c.stadium.cap.toLocaleString()}.`,
              clubId: c.id,
            });
          }
        }
        // the biggest clubs put more of their wealth into the squad (stars only move when someone can pay)
        c.budget = Math.max(5e5, FM.Finance.budgetFor(c));
        c.fin = null;
        if (c.balance < FM.Finance.adminThreshold(c)) FM.Failure.trouble(c); // administration, or the end of the club (FM.Failure)
      }
    });
    // options taken up on loanees come out of the budgets just set
    for (const [id, fee] of Object.entries(loanBuys)) {
      const c = S.clubs[id];
      if (c && (c.sim === 'full' || c.sim === 'light')) c.budget = Math.max(0, c.budget - fee);
    }
    const uc = W.userClub();
    if (uc) {
      uc.budget = Math.max(5e5, FM.Finance.budgetFor(uc));
      uc.warned = false;
    }
    FM.Failure.settle(); // liquidations, and the phoenix clubs that rise from them
    Sea.runExpansions(); // clubs that join a closed league, before the contracts, youth sides and fixtures are made
    Sea.sanctionNews();
    FM.Stories.worldEvents(entry);
    FM.Contracts.newSeason();
    FM.Youth.newSeason(); // youth sides re-sorted, B teams restocked
    FM.Asia.newSeason(); // Korea's military service
    Sea.ageStaff();
    Sea.trimRetired();
    W.leagues().forEach(W.setupSeasonFixtures);
    FM.Cups.setupSeason(S.qualified);
    FM.Intl.newSeason();
    FM.People.newSeason();
    S.calendar = W.buildCalendar();
    S.day = 0;
    for (const id in S.players) if (!S.players[id].retired) S.players[id].value = W.value(S.players[id]); // (the new season's day, for the time left on a contract)
    S.seasonLog = { upsets: [], transfers: [], net: {}, spend: {} };
    S.user.preseason = {};
    S.user.previewSeen = false;
    S.user.aims = null; // the first aims belong to the first season only
    S.user.tactic.fam = Math.round((S.user.tactic.fam ?? 60) * 0.75); // new faces, rusty over the summer
    if (S.user.tactic2) S.user.tactic2.fam = Math.round((S.user.tactic2.fam ?? 40) * 0.75);
    Object.values(S.clubs).forEach((c) => c.conf && (c.conf = Math.round(c.conf * 50) / 100)); // a fresh start
    for (const c of Object.values(S.clubs))
      if (c.tactic && c.tactic.fam != null && !W.isUser(c.id)) c.tactic.fam = Math.round(c.tactic.fam * 0.75);
    W.refreshStaffPool();
    // (the board's expectations come at the pre-season board meeting: FM.Board)
  };

  // Staff get older every summer; old AI managers retire, and long-forgotten staff records are cleared out
  Sea.ageStaff = function () {
    const S = FM.S,
      used = new Set([...Object.values(S.user.staff || {}), ...(S.user.scouts || []), ...(S.staffPool || [])]);
    Object.values(S.clubs).forEach((c) => c.manager && used.add(c.manager));
    Object.values(S.nteams || {}).forEach((t) => t.manager && used.add(t.manager));
    for (const id in S.staff) {
      const m = S.staff[id];
      m.age = (m.age || 45) + 1;
      if (used.has(id)) continue;
      const left = ((m.career || []).at(-1) || [])[2];
      if (m.age >= 70 || (m.unemployed && left != null && left <= S.year - 4) || (!m.career && !m.unemployed))
        delete S.staff[id];
    }
    Object.values(S.clubs).forEach((c) => {
      const m = c.manager && S.staff[c.manager];
      if (m && m.age >= 72 && !W.isUser(c.id) && c.sim !== 'minimal')
        FM.Stories.newManager(
          c,
          `${m.fn} ${m.ln} retires from management`,
          `After a long career, ${c.name}'s manager calls it a day.`,
        );
    });
  };

  // The champion's shape is the one coaches study (see W.aiFormation). It makes the news at home when it changes.
  Sea.noteTrend = function (nat, champ) {
    const S = FM.S,
      mine = W.isUser(champ.id),
      f = ((mine ? S.user.tactic : champ.tactic) || {}).formation;
    if (!D.FORMATIONS[f]) return;
    S.trend = S.trend || {};
    const prev = S.trend[nat];
    S.trend[nat] = { f, c: champ.id };
    const home = W.userClub();
    if (!home || home.nat !== nat || (prev && prev.f === f)) return;
    FM.News.add({
      type: 'world',
      cat: 'managers',
      title: mine ? `Rivals take notes on your ${f}` : `Coaches take notes on ${champ.name}'s ${f}`,
      body: `${champ.name} won the title playing ${f}. Expect some new managers to set up the same way.`,
      clubId: champ.id,
    });
  };

  Sea.init = function () {
    FM.S.seasonLog = { upsets: [], transfers: [], net: {}, spend: {} };
    FM.Finance.sponsorsInit(); // (the leagues and cups that carry a sponsor's name)
  };
})();
