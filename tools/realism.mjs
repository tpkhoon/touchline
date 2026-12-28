// Realism report: the checks the calibration report does not make. It measures and tunes nothing.
//   node --max-old-space-size=8192 tools/realism.mjs [--seasons 3] [--seed 5] [--leagues D1,ES1,DE1,IT1,FR1] [--reps 12] [--n 200]
// Two experiments first, on the new world and without changing it:
//   title race   each league's fixtures played --reps times with the same squads, which splits the spread of points into club
//                strength and match luck (they need opposite fixes)
//   tactics      a weaker side tries every build-up and press against a stronger one: how far can a tactic close the gap?
// Then --seasons are played with the listed leagues in full (the rest at the quick tier, the manager out of work) and the tables,
// matches, player statistics, squads and market are read off them.
// The ranges in the last column are rough rules of thumb from real top flights, to judge by; they are not data.
import { parseArgs, loadSim } from './harness.mjs';

const args = parseArgs();
const SEASONS = +(args.seasons ?? 3),
  SEED = +(args.seed || 5),
  REPS = +(args.reps ?? 12),
  N = +(args.n ?? 200),
  FULL = String(args.leagues || 'D1,ES1,DE1,IT1,FR1').split(',');
const { FM } = loadSim(SEED);
const W = FM.W,
  D = FM.D,
  Sea = FM.Season;
W.newWorld({
  ...W.REAL_RULES,
  sims: Object.fromEntries(D.LEAGUES.map((l) => [l.id, FULL.includes(l.id) ? 'full' : 'minimal'])),
});
Sea.init();
W.newManager('Observer', 38, 'ENG');
if (!FM.S.staffPool) W.refreshStaffPool();
W.goUnemployed('start');
const S = () => FM.S;

const rows = [];
const row = (area, what, got, real = '') => rows.push([area, what, got, real]);
const mean = (a) => (a.length ? a.reduce((t, x) => t + x, 0) / a.length : 0);
const variance = (a) => {
  const m = mean(a);
  return a.length > 1 ? a.reduce((t, x) => t + (x - m) ** 2, 0) / (a.length - 1) : 0;
};
const f1 = (x) => x.toFixed(1),
  f2 = (x) => x.toFixed(2),
  pct = (n, d) => (d ? `${((100 * n) / d).toFixed(0)}%` : '—');
const corr = (a, b) => {
  const ma = mean(a),
    mb = mean(b);
  let ab = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }
  return ab / Math.sqrt(aa * bb || 1);
};
const ranks = (v) => {
  const order = v.map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]);
  const out = [];
  order.forEach(([, i], k) => (out[i] = k + 1));
  return out;
};
const xiStrength = (id) => {
  const c = S().clubs[id];
  return mean(
    W.pickXI(id, c.tactic)
      .xi.filter(Boolean)
      .map((p) => p.ca),
  );
};
const play = (h, a, comp) => FM.quickSim({ h, a, comp });
const leagues = () => W.leagues().filter((l) => l.sim === 'full');

// ---- title race: strength against luck ----
if (REPS > 1) {
  const strengthSd = [],
    luckSd = [];
  let top3 = 0,
    titles = 0,
    xiTop3 = 0,
    reds = 0,
    redPts = 0,
    redUsual = 0;
  for (const l of leagues()) {
    const ids = l.clubs.slice();
    const pts = Object.fromEntries(ids.map((id) => [id, []]));
    const seen = {}; // each fixture's results, to set a red card against what the same two sides usually do
    for (let r = 0; r < REPS; r++) {
      const t = Object.fromEntries(ids.map((id) => [id, 0]));
      for (const h of ids)
        for (const a of ids) {
          if (h === a) continue;
          const m = play(h, a, l.id),
            [H, A] = m.sides;
          const got = [H.goals > A.goals ? 3 : H.goals === A.goals ? 1 : 0, 0];
          got[1] = got[0] === 1 ? 1 : 3 - got[0];
          t[h] += got[0];
          t[a] += got[1];
          const early = m.events.filter((e) => e.k === 'red' && parseInt(e.min, 10) < 60);
          (seen[`${h}:${a}`] = seen[`${h}:${a}`] || []).push({
            got,
            red: [0, 1].filter((i) => early.some((e) => e.side === i) && !early.some((e) => e.side !== i)),
          });
        }
      ids.forEach((id) => pts[id].push(t[id]));
    }
    for (const list of Object.values(seen))
      for (const x of list)
        for (const side of x.red) {
          reds++;
          redPts += x.got[side];
          redUsual += mean(list.map((y) => y.got[side]));
        }
    const means = ids.map((id) => mean(pts[id])),
      within = mean(ids.map((id) => variance(pts[id])));
    strengthSd.push(Math.sqrt(Math.max(0, variance(means) - within / REPS)));
    luckSd.push(Math.sqrt(within));
    const byMean = ranks(means),
      byXi = ranks(ids.map(xiStrength));
    for (let r = 0; r < REPS; r++) {
      const champ = ids.reduce((b, id, i) => (pts[id][r] > pts[ids[b]][r] ? i : b), 0);
      titles++;
      if (byMean[champ] <= 3) top3++;
      if (byXi[champ] <= 3) xiTop3++;
    }
  }
  row('Title race', 'Spread of points from club strength (SD)', f1(mean(strengthSd)), '13 to 18');
  row('Title race', 'Spread of points from match luck (SD)', f1(mean(luckSd)), '6 to 9');
  row('Title race', 'Champion among the three strongest (by results)', pct(top3, titles), '70% to 90%');
  row('Title race', 'Champion among the three best XIs (by ability)', pct(xiTop3, titles));
  if (reds)
    row(
      'Red cards',
      `Points after a red before the hour, against the usual (${reds} cases)`,
      `${f2(redPts / reds)} v ${f2(redUsual / reds)}`,
      'about 0.5 fewer',
    );
}

// ---- tactics: how far can they close a gap? ----
if (N > 0) {
  const l = leagues()[0];
  const byXi = l.clubs.slice().sort((a, b) => xiStrength(b) - xiStrength(a));
  const strong = byXi[1],
    weak = byXi[byXi.length - 3],
    gap = xiStrength(strong) - xiStrength(weak);
  const club = S().clubs[weak],
    was = { ...club.tactic };
  const points = (n) => {
    let p = 0;
    for (let i = 0; i < n; i++) {
      const home = i % 2 === 0;
      const m = play(home ? weak : strong, home ? strong : weak, l.id);
      const [us, them] = home ? [m.sides[0], m.sides[1]] : [m.sides[1], m.sides[0]];
      p += us.goals > them.goals ? 3 : us.goals === them.goals ? 1 : 0;
    }
    return p / n;
  };
  const tried = [];
  for (const buildup of D.BUILDUP)
    for (const press of D.PRESS) {
      Object.assign(club.tactic, { buildup, press });
      tried.push({ k: `${buildup}, ${press}`, p: points(N) });
    }
  Object.assign(club.tactic, was);
  const base = points(N * 3);
  tried.sort((a, b) => b.p - a.p);
  // (the best of fifteen noisy figures flatters itself: play the winner again, fresh)
  const [buildup, press] = tried[0].k.split(', ');
  Object.assign(club.tactic, { buildup, press });
  const best = points(N * 3);
  Object.assign(club.tactic, was);
  row('Tactics', `Weaker side (${f1(gap)} ability behind), own tactic: points a game`, f2(base));
  row('Tactics', `The same with its best found (${tried[0].k})`, f2(best), 'under +0.4 on the line above');
  row('Tactics', 'With its worst', f2(tried[tried.length - 1].p));
}

// ---- seasons ----
const byLeague = {};
const form = {}; // results in order, by club and season
const types = {};
let goals = 0,
  spGoals = 0;
// (a player's season figures in the game take in cups and continental games, so the league's own are counted here)
let lgSeason = {};
const mine = (pid) => (lgSeason[pid] = lgSeason[pid] || { goals: 0, ast: 0, cs: 0, mins: 0 });
const apply = Sea.apply;
Sea.apply = function (fx, m) {
  const comp = S().comps[fx.comp];
  if (comp && comp.type === 'league' && comp.sim === 'full' && !fx.ko && !fx.leg) {
    const [H, A] = m.sides;
    const l = (byLeague[comp.id] = byLeague[comp.id] || { n: 0, goals: 0, home: 0, draws: 0 });
    l.n++;
    l.goals += H.goals + A.goals;
    l.home += H.goals > A.goals ? 1 : 0;
    l.draws += H.goals === A.goals ? 1 : 0;
    [fx.h, fx.a].forEach((id, side) => {
      const us = m.sides[side].goals,
        them = m.sides[1 - side].goals,
        p = us > them ? 3 : us === them ? 1 : 0;
      (form[`${id}:${S().year}`] = form[`${id}:${S().year}`] || []).push(p);
    });
    m.sides.forEach((sd, k) => {
      const clean = m.sides[1 - k].goals === 0;
      for (const pid in sd.mins) {
        const x = mine(pid);
        x.mins += sd.mins[pid];
        if (clean && sd.mins[pid] >= 60) x.cs++;
      }
    });
    for (const g of m.result().goals) {
      mine(g.pid).goals++;
      const e = m.events.find((v) => v.k === 'goal' && v.pid === g.pid && v.ast && !v.noAst && !v.seen);
      if (e) {
        e.seen = true;
        mine(e.ast).ast++;
      }
    }
    for (const e of m.events) {
      if (e.k !== 'goal' && e.k !== 'chance') continue;
      const t = (types[e.type] = types[e.type] || { shots: 0, goals: 0, xg: 0 });
      t.shots++;
      t.xg += e.xg || 0;
      if (e.k !== 'goal') continue;
      t.goals++;
      goals++;
      if (e.sp || e.type === 'penalty') spGoals++;
    }
  }
  return apply.apply(this, arguments);
};

const stats = [],
  money = [],
  squads = { n: 0, noKeeper: 0, crowd: 0, huge: 0, thin: 0, young: 0, old: 0, red: 0 },
  absurd = { kids: 0, ancient: 0 },
  market = { buys: 0, taken: 0, clauses: 0 };
const execute = FM.Transfers.execute;
FM.Transfers.execute = function (p, to, fee) {
  if (p.deal && p.deal.release && fee >= p.deal.release) market.clauses++;
  return execute.apply(this, arguments);
};
const endSeason = Sea.endSeason;
Sea.endSeason = function () {
  for (const l of leagues()) {
    const players = [];
    const wage = [];
    for (const id of l.clubs) {
      const c = S().clubs[id],
        sq = W.squad(id).filter((p) => !p.team);
      players.push(...sq);
      wage.push({ id, bill: FM.Finance.wageBill(c), ratio: FM.Finance.wageRatio(c) });
      squads.n++;
      const by = {};
      sq.forEach((p) => (by[p.pos] = (by[p.pos] || 0) + 1));
      if ((by.GK || 0) < 2) squads.noKeeper++;
      if (Object.entries(by).some(([pos, n]) => n >= (pos === 'GK' ? 6 : 9))) squads.crowd++;
      if (sq.length >= 45) squads.huge++;
      if (sq.length < 18) squads.thin++;
      const age = mean(sq.map((p) => W.age(p)));
      if (age < 21.5) squads.young++;
      if (age > 30) squads.old++;
      if (c.balance < 0) squads.red++;
    }
    money.push({ comp: l.id, wage });
    const lg = (p) => lgSeason[p.id] || { goals: 0, ast: 0, cs: 0, mins: 0 };
    const top = (key, f = () => true) =>
      players.filter((p) => f(p) && lg(p)[key]).sort((a, b) => lg(b)[key] - lg(a)[key])[0];
    const scorer = top('goals'),
      helper = top('ast'),
      keeper = top('cs', (p) => p.pos === 'GK');
    const per = {};
    for (const p of players) {
      const g = D.POS_GROUP[p.pos];
      const x = (per[g] = per[g] || { mins: 0, goals: 0, ast: 0 });
      x.mins += lg(p).mins;
      x.goals += lg(p).goals;
      x.ast += lg(p).ast;
      if (p.pos === 'W' || p.pos === 'ST') {
        const y = (per[p.pos] = per[p.pos] || { mins: 0, goals: 0, ast: 0 });
        y.mins += lg(p).mins;
        y.goals += lg(p).goals;
        y.ast += lg(p).ast;
      }
    }
    stats.push({
      scorer: scorer ? lg(scorer).goals : 0,
      defender: scorer && D.POS_GROUP[scorer.pos] === 'DEF' ? 1 : 0,
      thirty: players.filter((p) => lg(p).goals > 30).length,
      assists: helper ? lg(helper).ast : 0,
      sheets: keeper ? lg(keeper).cs : 0,
      per,
    });
  }
  for (const p of Object.values(S().players)) {
    if (p.retired) continue;
    if (!p.clubId && W.age(p) <= 18 && p.ca >= 75) absurd.kids++;
    if (p.clubId && W.age(p) >= 42 && p.season.apps >= 25) absurd.ancient++;
  }
  lgSeason = {};
  const options = Object.values(S().players)
    .filter((p) => !p.retired && p.loan && p.loan.buy)
    .map((p) => [p, p.clubId]);
  market.buys += options.length;
  const summary = endSeason.apply(this, arguments);
  market.taken += options.filter(([p, host]) => !p.loan && p.clubId === host).length;
  return summary;
};

const t0 = Date.now();
const champions = {},
  churn = [];
for (let s = 0; s < SEASONS; s++) {
  let summary = null;
  while (!summary) summary = Sea.advance(null);
  process.stderr.write(`season ${s + 1}/${SEASONS} done (${Math.round((Date.now() - t0) / 1000)} s)\n`);
}

if (SEASONS > 0) {
  const entries = S().archive.slice(-SEASONS);
  const wageCorr = [];
  let season = 0;
  for (const e of entries) {
    for (const l of leagues()) {
      const x = e.comps[l.id];
      if (!x || !x.table) continue;
      (champions[l.id] = champions[l.id] || []).push(x.champion);
      const m = money[season * leagues().length + leagues().indexOf(l)];
      if (m) {
        const bill = new Map(m.wage.map((w) => [w.id, w.bill]));
        const ids = x.table.map((r) => r.id).filter((id) => bill.has(id));
        wageCorr.push(
          corr(
            ranks(ids.map((id) => bill.get(id))),
            ids.map((_, i) => i + 1),
          ),
        );
      }
    }
    // (only movement in and out of the leagues played in full: the quick-tier divisions below would dilute the figure)
    const members = new Set(leagues().flatMap((l) => (e.comps[l.id]?.table || []).map((r) => r.id)));
    churn.push({ up: e.promoted.slice(), down: e.relegated.slice(), members });
    season++;
  }
  row('Tables', 'Wage bill rank against finishing position (rank correlation)', f2(mean(wageCorr)), '0.70 to 0.90');
  const distinct = Object.values(champions).map((c) => new Set(c).size);
  row('Tables', `Different champions per league in ${SEASONS} seasons`, f1(mean(distinct)), '3 to 5 in ten seasons');
  let came = 0,
    back = 0,
    fell = 0,
    returned = 0;
  churn.forEach((c, i) => {
    const next = churn[i + 1];
    if (!next) return;
    const up = c.up.filter((id) => next.members.has(id)),
      down = c.down.filter((id) => c.members.has(id));
    came += up.length;
    back += up.filter((id) => next.down.includes(id)).length;
    fell += down.length;
    returned += down.filter((id) => next.up.includes(id)).length;
  });
  row('Tables', 'Promoted clubs that go straight back down', pct(back, came), '35% to 45%');
  row('Tables', 'Relegated clubs that come straight back', pct(returned, fell), '20% to 35%');

  const ac = [];
  for (const r of Object.values(form)) {
    if (r.length < 20) continue;
    const c = corr(r.slice(0, -1), r.slice(1));
    ac.push(c + 1 / (r.length - 1)); // (a short series reads low by about this much)
  }
  row('Matches', 'Form: one result against the next (correlation, within a season)', f2(mean(ac)), '0.00 to 0.10');
  row('Matches', 'Set-piece share of goals', pct(spGoals, goals), '25% to 33%');
  const shots = Object.values(types).reduce((t, x) => t + x.shots, 0);
  for (const [k, x] of Object.entries(types).sort((a, b) => b[1].shots - a[1].shots))
    row(
      'Shots',
      `${k}: share of shots, converted, expected`,
      `${pct(x.shots, shots)}, ${pct(x.goals, x.shots)}, ${pct(x.xg, x.shots)}`,
    );
  for (const [id, l] of Object.entries(byLeague))
    row(
      'By league',
      `${id}: goals a game, home wins, draws`,
      `${f2(l.goals / l.n)}, ${pct(l.home, l.n)}, ${pct(l.draws, l.n)}`,
      '2.5 to 3.2, 42% to 47%, 22% to 28%',
    );

  const each = (k) => stats.map((s) => s[k]);
  const span = (a) => `${Math.min(...a)} to ${Math.max(...a)} (mean ${f1(mean(a))})`;
  row('Players', "A league's top scorer", span(each('scorer')), '22 to 36');
  row('Players', 'Players past 30 league goals, per league season', f2(mean(each('thirty'))), 'under 0.5');
  row('Players', 'Seasons a defender topped the scoring', pct(mean(each('defender')) * 1000, 1000), '0%');
  row('Players', "A league's most assists", span(each('assists')), '12 to 21');
  row('Players', "A league's most clean sheets", span(each('sheets')), '14 to 22');
  for (const g of ['GK', 'DEF', 'MID', 'ATT', 'W', 'ST']) {
    const t = stats.reduce(
      (a, s) => {
        const x = s.per[g] || { mins: 0, goals: 0, ast: 0 };
        return { mins: a.mins + x.mins, goals: a.goals + x.goals, ast: a.ast + x.ast };
      },
      { mins: 0, goals: 0, ast: 0 },
    );
    const real = { GK: '0.00, 0.00', DEF: '0.05, 0.05', MID: '0.12, 0.13', W: '0.28, 0.22', ST: '0.45, 0.13' }[g];
    row(
      'Positions',
      `${g}: goals and assists per 90`,
      t.mins ? `${f2((90 * t.goals) / t.mins)}, ${f2((90 * t.ast) / t.mins)}` : '—',
      real ? `about ${real}` : '',
    );
  }

  row('Squads', 'Clubs with fewer than two keepers', pct(squads.noKeeper, squads.n), '0%');
  row('Squads', 'Clubs with 9 or more of one position', pct(squads.crowd, squads.n), '0%');
  row(
    'Squads',
    'Squads of 45 or more / under 18',
    `${pct(squads.huge, squads.n)} / ${pct(squads.thin, squads.n)}`,
    '0% / 0%',
  );
  row(
    'Squads',
    'Average age under 21.5 / over 30',
    `${pct(squads.young, squads.n)} / ${pct(squads.old, squads.n)}`,
    '0% / 0%',
  );
  row('Squads', 'Clubs with money below zero', pct(squads.red, squads.n), 'a few');
  const ratios = money.flatMap((m) => m.wage.map((w) => w.ratio)).sort((a, b) => a - b);
  const at = (q) => ratios[Math.floor(q * (ratios.length - 1))] || 0;
  row(
    'Squads',
    'Wages against revenue: 10th, middle, 90th',
    `${f2(at(0.1))}, ${f2(at(0.5))}, ${f2(at(0.9))}`,
    '0.45, 0.65, 0.85',
  );
  row('Absurd', 'Unattached 18-year-olds of ability 75+', String(absurd.kids), '0');
  row('Absurd', 'Players 42 or older with 25+ games', String(absurd.ancient), 'about 0');
  row('Market', 'Loans with an option to buy (at season ends)', String(market.buys), 'common in real loans');
  row('Market', 'Options taken up', pct(market.taken, market.buys), 'a third to a half');
  row('Market', 'Release clauses met', String(market.clauses));
}

console.log(`\nRealism report · seed ${SEED} · ${SEASONS} season(s) · full leagues ${FULL.join(', ')}\n`);
let area = '';
for (const [a, what, got, real] of rows) {
  if (a !== area) console.log(`\n${(area = a)}`);
  console.log(`  ${what.padEnd(68)} ${got.padEnd(24)} ${real}`);
}
