// Looking back: the matches of a finished season are kept in its archive entry (entry.fx by competition, entry.tourns for the
// international tournaments), so a past league, cup or tournament can be opened round by round and any match read again.
// A league keeps its results for the manager's own division only (every other league keeps its table); cups, continental
// competitions and tournaments keep every tie. Ratings and the fuller report are kept for matches that had them.
(function () {
  const FM = window.FM,
    U = FM.U,
    W = FM.W,
    S = () => FM.S;
  const H = (FM.History = {});

  const KEEP_TYPES = ['cup', 'continental', 'world', 'super'];

  // a match, trimmed to what a report shows
  const trim = (f) => {
    const r = f.res,
      res = { hg: r.hg, ag: r.ag };
    if (r.pens) res.pens = r.pens;
    if (r.agg) res.agg = r.agg;
    if (r.win != null) res.win = r.win;
    if (r.motm != null) res.motm = r.motm;
    if (r.att) res.att = r.att;
    if (r.sim) res.sim = r.sim;
    if (r.goals && r.goals.length)
      res.goals = r.goals.map((g) => ({ pid: g.pid, side: g.side, min: g.min, ...(g.pen ? { pen: 1 } : {}) }));
    if (f.ratings) {
      // (the fuller report: kept for matches that had player ratings)
      if (r.xg) res.xg = r.xg;
      if (r.poss) res.poss = r.poss;
      if (r.weather) res.weather = r.weather;
    }
    const out = { id: f.id, comp: f.comp, h: f.h, a: f.a, res };
    if (f.po) out.po = f.po;
    if (f.round !== undefined) out.round = f.round;
    if (f.group) out.group = f.group;
    if (f.day !== undefined) out.day = f.day;
    if (f.ratings) {
      out.ratings = {};
      for (const pid in f.ratings) if (f.ratings[pid] != null) out.ratings[pid] = Math.round(f.ratings[pid] * 10) / 10;
    }
    return out;
  };

  // called when the season is entered in the archive, before the competitions are cleared
  H.capture = function (entry) {
    if (FM.Rank) FM.Rank.record(entry); // (the leagues' ranking this season, for their movement next season)
    const s = S(),
      userComp = entry.user && entry.user.comp,
      by = {};
    for (const f of FM.Cups.allFixtures()) {
      if (!f.res) continue;
      const c = s.comps[f.comp];
      if (!c) continue;
      const ok = c.type === 'league' ? c.id === userComp || !!f.po : KEEP_TYPES.includes(c.type);
      if (ok) (by[f.comp] = by[f.comp] || []).push(trim(f));
    }
    entry.fx = by;
    entry.tourns = (s.tourns || []).map((t) => ({
      id: t.id,
      name: t.name,
      winner: t.winner,
      runnerUp: t.runnerUp,
      groups: t.groups.map((g) => ({
        name: g.name,
        table: W.sortedTable({ table: g.table }).map((r) => ({
          id: r.id,
          p: r.p,
          w: r.w,
          d: r.d,
          l: r.l,
          gf: r.gf,
          ga: r.ga,
          pts: r.pts,
        })),
      })),
      games: t.games.map((g) => ({
        id: g.id,
        h: g.h,
        a: g.a,
        po: String(g.label || '').replace(t.name + ' · ', ''), // (the stage; the tournament is already named)
        res: {
          hg: g.hg,
          ag: g.ag,
          ...(g.pens ? { pens: g.pens } : {}),
          ...(g.motm != null ? { motm: g.motm } : {}),
          goals: (g.goals || []).map((x) => ({ pid: x.pid, side: x.side, min: x.min })),
        },
      })),
    }));
  };

  // Every competition the archive can open, newest season first within each: [{ id, name, kind, years: [entry…] }]
  H.competitions = function () {
    const out = new Map();
    const add = (id, name, kind, e, nat) => {
      if (!out.has(id)) out.set(id, { id, name, kind, nat, years: [] });
      const o = out.get(id);
      o.name = name;
      o.years.push(e);
    };
    for (const e of S().archive || []) {
      for (const [id, x] of Object.entries(e.comps || {})) add(id, x.name, 'league', e, x.nat);
      for (const [id, x] of Object.entries(e.cups || {})) add(id, x.name, 'cup', e);
      for (const t of e.tourns || []) add(t.id, t.name, 'tourn', e);
    }
    const all = [...out.values()];
    all.forEach((o) => o.years.reverse());
    return all;
  };

  // The roll of one competition from those (years newest first): titles by winner, most first (level on titles: the one
  // who won more recently), and the longest run of seasons in a row by one winner
  H.roll = function (o) {
    const winner = (e) => {
      if (o.kind === 'tourn') return (e.tourns.find((t) => t.id === o.id) || {}).winner;
      const x = o.kind === 'league' ? e.comps[o.id] : e.cups[o.id];
      return x && (x.champion || x.winner);
    };
    const titles = new Map();
    let run = null,
      now = null;
    for (const e of o.years.slice().reverse()) {
      const id = winner(e);
      if (!id) {
        now = null;
        continue;
      }
      const t = titles.get(id) || { id, n: 0, last: 0 };
      t.n++;
      t.last = e.year;
      titles.set(id, t);
      now = now && now.id === id ? { ...now, n: now.n + 1, to: e.label } : { id, n: 1, from: e.label, to: e.label };
      if (!run || now.n > run.n) run = now;
    }
    return { titles: [...titles.values()].sort((a, b) => b.n - a.n || b.last - a.last), run };
  };

  // What the seasons you have played have made of the football world, for one nation's leagues (seasons written before the
  // career began are left out: they are not yours). Read from the archive alone:
  //   dynasties  a club with three titles in one league, or three in a row
  //   risers / fallers  how far a club has climbed or dropped in its nation's pyramid, first season to latest
  //   changes  a league that began, ended or changed size, newest first
  //   nations  international tournaments won
  //   waves / faded  nations whose players came through (a peak well above where they began) or have gone off
  // A cup or continental competition never played before counts as a change too
  H.DYNASTY = 3;
  H.MOVED = 5;
  H.WAVE = 3;
  H.world = function (nat) {
    const played = (S().archive || []).filter((e) => 'user' in e && !e.seeded).sort((a, b) => a.year - b.year),
      out = {
        seasons: played.length,
        dynasties: [],
        risers: [],
        fallers: [],
        changes: [],
        nations: [],
        waves: [],
        faded: [],
      };
    if (!played.length) return out;
    out.from = played[0].label;
    out.to = played[played.length - 1].label;
    const leagues = new Map();
    for (const e of played)
      for (const [id, c] of Object.entries(e.comps || {})) {
        if (c.nat !== nat) continue;
        if (!leagues.has(id)) leagues.set(id, { id, kind: 'league', years: [] });
        const o = leagues.get(id);
        o.name = c.name;
        o.years.unshift(e);
      }
    for (const o of leagues.values()) {
      const { titles, run } = H.roll(o),
        most = titles[0];
      if (run && run.n >= H.DYNASTY) out.dynasties.push({ league: o.name, id: run.id, n: run.n, run: run });
      if (most && most.n >= H.DYNASTY && !(run && run.id === most.id && run.n === most.n))
        out.dynasties.push({ league: o.name, id: most.id, n: most.n });
    }
    out.dynasties.sort((a, b) => b.n - a.n);
    // a club's place in the pyramid: the clubs in the divisions above it, then its own position
    const places = (e) => {
      const list = Object.entries(e.comps || {})
        .filter(([, c]) => c.nat === nat && c.table)
        .map(([id, c]) => ({ table: c.table, tier: (S().comps[id] || {}).tier || 1 }));
      const size = {};
      for (const l of list) size[l.tier] = (size[l.tier] || 0) + l.table.length;
      const at = new Map();
      for (const l of list) {
        const above = U.sum(Object.keys(size), (t) => (+t < l.tier ? size[t] : 0));
        l.table.forEach((r, i) => at.set(r.id, above + i + 1));
      }
      return at;
    };
    if (played.length > 1) {
      const a = places(played[0]),
        b = places(played[played.length - 1]),
        moved = [...a]
          .filter(([id]) => b.has(id))
          .map(([id, from]) => ({ id, from, to: b.get(id), by: from - b.get(id) }));
      out.risers = moved
        .filter((x) => x.by >= H.MOVED)
        .sort((x, y) => y.by - x.by)
        .slice(0, 3);
      out.fallers = moved
        .filter((x) => x.by <= -H.MOVED)
        .sort((x, y) => x.by - y.by)
        .slice(0, 3);
    }
    for (let i = 1; i < played.length; i++) {
      const was = played[i - 1].comps || {},
        now = played[i].comps || {},
        label = played[i].label;
      for (const [id, c] of Object.entries(now)) {
        if (c.nat !== nat) continue;
        const old = was[id];
        if (!old) out.changes.push({ label, year: played[i].year, text: `${c.name} began` });
        else if (old.table && c.table && old.table.length !== c.table.length)
          out.changes.push({
            label,
            year: played[i].year,
            text: `${c.name} went from ${old.table.length} to ${U.plural(c.table.length, 'club')}`,
          });
      }
      for (const [id, c] of Object.entries(was))
        if (c.nat === nat && !now[id])
          out.changes.push({ label, year: played[i].year, text: `${c.name} came to an end` });
    }
    // a domestic cup of this nation, or a continental one, that no earlier season played
    const seen = new Set(Object.keys(played[0].cups || {}));
    for (const e of played.slice(1))
      for (const [id, c] of Object.entries(e.cups || {})) {
        const comp = S().comps[id] || {};
        if (!seen.has(id) && (comp.type === 'continental' || (comp.type === 'cup' && comp.nat === nat)))
          out.changes.push({ label: e.label, year: e.year, text: `${c.name} was played for the first time` });
        seen.add(id);
      }
    out.changes.sort((a, b) => b.year - a.year);
    const rated = played.filter((e) => e.strength);
    if (rated.length > 1) {
      const first = rated[0].strength,
        last = rated[rated.length - 1].strength,
        all = Object.keys(first).filter((code) => code in last);
      out.waves = all
        .map((code) => {
          let top = rated[0];
          for (const e of rated) if (e.strength[code] > top.strength[code]) top = e;
          return { code, from: first[code], peak: top.strength[code], label: top.label };
        })
        .filter((x) => x.peak - x.from >= H.WAVE)
        .sort((a, b) => b.peak - b.from - (a.peak - a.from) || b.peak - a.peak)
        .slice(0, 4);
      out.faded = all
        .map((code) => ({ code, from: first[code], to: last[code] }))
        .filter((x) => x.from - x.to >= H.WAVE)
        .sort((a, b) => b.from - b.to - (a.from - a.to) || b.from - a.from)
        .slice(0, 3);
    }
    const won = new Map();
    for (const e of played)
      for (const x of e.intl || []) {
        if (!x.winner) continue;
        const n = won.get(x.winner) || { id: x.winner, n: 0, names: [] };
        n.n++;
        if (!n.names.includes(x.name)) n.names.push(x.name);
        won.set(x.winner, n);
      }
    out.nations = [...won.values()].sort((a, b) => b.n - a.n).slice(0, 6);
    return out;
  };

  // A match by its id within one season of one competition
  H.match = function (entry, compId, id) {
    const t = (entry.tourns || []).find((x) => x.id === compId);
    return ((t ? t.games : (entry.fx || {})[compId]) || []).find((m) => m.id === id) || null;
  };
})();
