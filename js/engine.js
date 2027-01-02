// Match engine: minute-by-minute simulation shared by quick-sims and the live view.
// In live mode it also emits a "script" of ball actions per minute so the visual
// pitch always shows exactly what the simulation decided.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W;

  // ---- Calibration: the knobs that tie the engine to real football (tools/calibrate.mjs measures the result) ----
  // Tuned against real top-flight averages (goals 2.6–2.9, home/draw/away ~45/25/30, ~24 shots and ~8.5 on
  // target, ~0.3 penalties, ~4 cards). Re-run tools/calibrate.mjs after any engine change.
  const CAL = (FM.CAL = {
    aiFam: 1, // AI clubs' tactical familiarity counts like yours (0 = off)
    defActs: 0.7, // chance per minute that the side without the ball makes a tackle or interception (~25 a match, as real)
    defRating: 0.05, // what each tackle or interception adds to the player's match rating
    mgr: 0.006, // an AI manager's ability (8–17, 12 neutral) scales his side's strength by this per point (about −2.5% to +3%)
    chanceRate: 0.14, // shot opportunities per minute per side, before strengths and tactics
    xgScale: 0.82, // scales open-play chance quality
    penRate: 0.013, // share of chances that are penalties
    spWeight: 0.38,
    spXg: 1.3, // how often chances come from corners/free kicks, and their quality
    homeAtt: 1.1,
    homeMid: 1.04,
    homeDef: 1.02, // home advantage (none at neutral venues)
    savedBase: 0.2,
    savedXg: 0.6, // chance a missed shot was on target (saved)
    yellowRate: 0.017,
    redRate: 0.00016, // cautions and straight reds per side per minute
    redAtt: 0.23,
    redMid: 0.15,
    redDef: 0.18, // what each player sent off takes from attack, midfield and defence
    bookedCaution: 0.3, // a booked player's chance of another card, relative to the rest
    gameState: 0.25, // late on, a leading side creates fewer chances and a trailing side more
    qualityExp: 1.1, // how sharply the attack/defence gap turns into chances (higher = more predictable, more lopsided)
    dayForm: 0.04, // each side's form on the day: strength × (1 ± this, normally distributed) — upsets
    conf: 0.03, // a club's confidence (−1 to 1, from recent results against expectations) scales its strength by ±this
    gkErr: 0.008, // chance that a keeper spills a shot he would have saved (scaled by his handling and composure)
    star: 0.04, // in a big game a side's best player raises his level by this
    snow: 0.85, // chance rate in snow
    heat: 1.3, // fatigue in the heat
    pressShort: 1.25, // a high press on a short week (three days or fewer since the last match) costs this much more in legs
    assistRate: 0.8, // share of open-play goals the scorer is credited with an assist for (with penalties and long shots that have none, about two goals in three have an assist, as in the real game)
    assistSp: 0.9, // and of goals from corners and free kicks, where the taker is nearly always the last pass
    assistSpread: 0.6, // how sharply the best passers collect the assists (1: in proportion to their passing; lower: shared more widely)
    targetGoals: 2.72, // tactical equilibrium: the league scoring rate the game settles back toward over long saves
  });
  const AW = { GK: 0, CB: 0.04, FB: 0.12, WB: 0.18, DM: 0.2, CM: 0.4, WM: 0.6, AM: 0.8, W: 0.85, ST: 1 };
  const MW = { GK: 0.1, CB: 0.3, FB: 0.5, WB: 0.5, DM: 0.9, CM: 1, WM: 0.7, AM: 0.8, W: 0.5, ST: 0.3 };
  const DW = { GK: 0.5, CB: 1, FB: 0.8, WB: 0.6, DM: 0.8, CM: 0.45, WM: 0.25, AM: 0.15, W: 0.15, ST: 0.1 };
  const attackVal = (a) =>
    (a.finishing * 1.2 + a.dribbling + a.pace * 0.8 + a.technique * 0.8 + a.composure * 0.7) / 4.5;
  const midVal = (a) => (a.passing * 1.2 + a.vision + a.technique * 0.8 + a.composure * 0.5 + a.workRate * 0.5) / 4;
  const defVal = (a) =>
    (a.tackling * 1.2 + a.positioning * 1.2 + a.strength * 0.6 + a.pace * 0.5 + a.workRate * 0.5) / 4;
  const gkVal = (a) => (a.reflexes * 1.3 + a.handling + a.positioning * 0.7) / 3;

  // A good manager gets more out of the same players: an AI club's manager ability shifts its strength by about
  // −2.5% to +3% (the user is the manager, so never the user's side). Club dynamics that reputation doesn't predict.
  FM.managerBoost = function (club, isUser) {
    if (isUser || !club || club.sim === 'nation' || !club.manager) return 1;
    const m = FM.S.staff[club.manager];
    return m ? 1 + (m.ability - 12) * CAL.mgr : 1;
  };
  // How well a role suits a player: each role leans on attack, midfield or defence (plus crossing, pressing or
  // getting forward, measured against a typical professional's 12), judged against the player's own profile, so a creative centre-back gets Ball-Playing CB
  FM.roleScore = function (p, t, name) {
    const r = D.ROLES[t][name] || {},
      a = p.attrs;
    const att = attackVal(a),
      mid = midVal(a),
      def = defVal(a),
      avg = (att + mid + def) / 3;
    return (
      (r.att || 0) * (att - avg) +
      (r.mid || 0) * (mid - avg) +
      (r.def || 0) * (def - avg) +
      (r.cross || 0) * ((a.pace + a.passing) / 2 - 12) * 0.2 +
      (r.press || 0) * ((a.workRate + a.stamina) / 2 - 12) * 0.2 +
      (r.dx || 0) * ((a.pace + a.stamina) / 2 - 12) * 0.1 +
      // an all-round role (equal leanings, e.g. Box-to-Box) is about getting up and down the pitch
      (r.att && r.att === r.mid && r.mid === r.def ? r.att * ((a.workRate + a.stamina) / 2 - 12) * 2 : 0)
    );
  };
  FM.bestRole = (p, t, exclude = []) =>
    Object.keys(D.ROLES[t])
      .filter((name) => !exclude.includes(name))
      .reduce((best, name) => (FM.roleScore(p, t, name) > FM.roleScore(p, t, best) ? name : best));
  const NUM_WORD = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
  // One of each specialist role per team (a single sweeper, one No. 10 free role, one false nine)
  FM.UNIQUE_ROLES = ['Libero', 'Trequartista', 'False 9'];
  FM.bestRoles = function (xi, slots, defaults) {
    const taken = new Set(),
      out = slots.map((s, i) => defaults[i]);
    // the strongest claim to a specialist role gets it: go through the players by how much they suit their best role
    const order = slots
      .map((s, i) => i)
      .filter((i) => xi[i])
      .sort(
        (a, b) =>
          FM.roleScore(xi[b], slots[b].t, FM.bestRole(xi[b], slots[b].t)) -
          FM.roleScore(xi[a], slots[a].t, FM.bestRole(xi[a], slots[a].t)),
      );
    for (const i of order) {
      const r = FM.bestRole(xi[i], slots[i].t, [...taken]);
      out[i] = r;
      if (FM.UNIQUE_ROLES.includes(r)) taken.add(r);
    }
    return out;
  };

  // Match ratings by role: what a goal conceded costs, and what a clean sheet (60+ minutes) earns
  const CONCEDE = { CB: 0.18, FB: 0.12, WB: 0.12, DM: 0.06 };
  const CLEAN = { GK: 0.6, CB: 0.45, FB: 0.35, WB: 0.35, DM: 0.15 };
  // How much of the passing goes through each slot (relative), for the on-the-ball part of match ratings
  const PASS_SHARE = { GK: 0.3, CB: 1.1, FB: 1, WB: 1, DM: 1.4, CM: 1.4, WM: 1.1, AM: 1.1, W: 0.9, ST: 0.6 };
  // Who wins the ball back, by slot (relative): centre-backs and holding midfielders most, keepers never
  const DEF_SHARE = { GK: 0, CB: 3, FB: 2.2, WB: 2, DM: 3.2, CM: 2, WM: 1.4, AM: 0.9, W: 1, ST: 0.5 };

  // How each position moves with the ball, from tracking data (FM.D.SHAPES, js/shapes.js, made by tools/skillcorner-shapes.mjs from
  // SkillCorner Open Data): for the ball at any place on the pitch, with and without it, how far a position's players stand from
  // where they stand on average. Smooth between the grid's cells. A position the data has no table for (the central
  // midfielder) takes the mean of the holding and attacking midfielders'.
  const WIDE_T = { FB: 1, WB: 1, WM: 1, W: 1 }; // (kept to their own wing; every other position follows the ball's side)
  const shapeAt = (arr, G, bx, by) => {
    const fx = U.clamp(bx * G.nx - 0.5, 0, G.nx - 1),
      fy = U.clamp(by * G.ny - 0.5, 0, G.ny - 1),
      x0 = Math.floor(fx),
      y0 = Math.floor(fy),
      x1 = Math.min(G.nx - 1, x0 + 1),
      y1 = Math.min(G.ny - 1, y0 + 1),
      tx = fx - x0,
      ty = fy - y0;
    const c = (cx, cy) => arr[cx * G.ny + cy];
    const mix = (k) =>
      (c(x0, y0)[k] * (1 - tx) + c(x1, y0)[k] * tx) * (1 - ty) + (c(x0, y1)[k] * (1 - tx) + c(x1, y1)[k] * tx) * ty;
    return [mix(0), mix(1)];
  };
  // table: off for the old fixed shift toward the ball (to compare); K: how much of the measured movement is used (the data is
  // of the ball in view of the broadcast camera, which overstates it a little)
  // c: how much of a formation's length is kept. The slots of a formation are drawn about twice as long as real teams stand
  // (tracking data: the outfield players of a team span about 30 m, not 60), so the lines are drawn together; shift moves the whole
  // team up or down the pitch, with and without the ball, to where real teams stand (the formations' slots sit lower than real teams).
  FM.PosShape = {
    table: true,
    K: { x: 0.8, y: 0.8, gk: 0.6 },
    c: 0.58,
    shift: { in: 0, out: 0 },
    w: { in: 1.05, out: 0.88 },
    front: 0.05,
  };
  const shapeOffset = (type, slotY, inPoss, ball) => {
    const S = FM.D.SHAPES;
    if (!FM.PosShape.table || !S) return null;
    const o = S.offsets[inPoss ? 'in' : 'out'],
      w = WIDE_T[type] ? (slotY >= 0.5 ? 1 : -1) : ball.y >= 0.5 ? 1 : -1, // (the sideways mirror: see the script's header)
      by = 0.5 + w * (ball.y - 0.5);
    let d;
    if (o[type]) d = shapeAt(o[type], S.grid, ball.x, by);
    else if (type === 'CM' && o.DM && o.AM) {
      const a = shapeAt(o.DM, S.grid, ball.x, by),
        b = shapeAt(o.AM, S.grid, ball.x, by);
      d = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    } else return null;
    return { x: d[0], y: w * d[1] };
  };

  // Where passes go, from real passes (FM.D.PASSES, js/passes.js, made by tools/wyscout-passes.mjs from the Wyscout public event
  // data): the share of passes that go a given distance forward or back and toward the middle or the touchline from each part of
  // the pitch, and how dangerous it is to have the ball in each part of the pitch (expected threat, xT). Match.circulate picks the
  // next receiver by these: the share of real passes that go where he stands, a pass that moves the ball into more danger, then
  // the team's style on top (Match.PASSING), as before.
  FM.PassShape = { table: true, xt: 12, fwd: 2.5, back: 0.5 }; // (off: the old weights; xt: how much a gain in expected threat counts)
  const bin = (v, edges) => {
    let i = 0;
    while (i < edges.length && v >= edges[i]) i++;
    return i;
  };
  FM.PassShape.share = (fp, pp) => {
    const P = FM.D.PASSES.disp,
      zx = U.clamp(Math.floor(fp.x * P.zx), 0, P.zx - 1),
      d = Math.abs(fp.y - 0.5) * 100,
      zy = d < 12 ? 0 : d < 30 ? 1 : 2,
      dx = (pp.x - fp.x) * 105,
      di = (fp.y <= 0.5 ? 1 : -1) * (pp.y - fp.y) * 68;
    const bx = bin(dx, P.dxEdges),
      by = bin(di, P.dyEdges);
    // (a share of the passes, made a density by the bin's size in metres, so a wide bin does not count for more)
    return (P.p[zx * P.zy + zy][bx * (P.dyEdges.length + 1) + by] / (P.dxW[bx] * P.dyW[by])) * 100;
  };
  FM.PassShape.xtAt = (pos) => {
    const G = FM.D.PASSES.xt;
    return G.v[U.clamp(Math.floor(pos.x * G.nx), 0, G.nx - 1) * G.ny + U.clamp(Math.floor(pos.y * G.ny), 0, G.ny - 1)];
  };

  // Position of a slot's player in that side's frame (x → attacking goal)
  FM.Pos = function (side, i, inPoss, ball) {
    const s = side.slots[i];
    let x = s.x,
      y = s.y;
    if (FM.PosShape.table && FM.D.SHAPES && s.t !== 'GK') {
      // (the formation's length about its middle, from the outfield slots)
      if (side.cx === undefined || side.cxN !== side.slots.length) {
        const out = side.slots.filter((q) => q.t !== 'GK');
        side.cx = out.reduce((a, q) => a + q.x, 0) / (out.length || 1);
        side.cxN = side.slots.length;
      }
      x = side.cx + (x - side.cx) * FM.PosShape.c;
    }
    const role = D.ROLES[s.t][side.tactic.roles[i]] || {};
    const T = side.tactic,
      front = s.t === 'ST' || s.t === 'W' || s.t === 'AM';
    if (inPoss) {
      x += 0.1 + (role.dx || 0);
      let pull = role.in || 0;
      if (T.invFB && s.t === 'FB') {
        pull = 0.3;
        x += 0.08;
      }
      y += (0.5 - y) * pull;
      if (T.buildup === 'Counter') x -= front ? 0 : 0.04;
      // width: wide stretches the shape to the touchlines, narrow tucks it in
      if (s.t !== 'GK') y = 0.5 + (y - 0.5) * (T.width === 'Wide' ? 1.15 : T.width === 'Narrow' ? 0.85 : 1);
      // playing out from the back: the centre-backs split and the holding midfielder drops between them
      if ((T.buildup === 'Short' || T.buildup === 'Possession') && ball.x < 0.4) {
        if (s.t === 'CB') y = 0.5 + (y - 0.5) * 1.5;
        if (s.t === 'DM') x -= 0.06;
      }
      if (T.buildup === 'Possession' && (s.t === 'FB' || s.t === 'WB')) x += 0.05; // full-backs push on
      if (T.buildup === 'Direct' && s.t === 'ST') x += 0.05; // a target to hit early
    } else {
      x += { 'High Press': 0.08, 'Mid Block': 0, 'Low Block': -0.09 }[T.press] || 0;
      if (T.press === 'High Press' && front) x += 0.04; // the front line presses high
      if (T.press === 'Low Block' && s.t !== 'GK') y = 0.5 + (y - 0.5) * 0.88; // compact: no gaps between the lines
      if (T.buildup === 'Counter' && (s.t === 'ST' || s.t === 'W')) x += 0.06; // forwards stay up to break
    }
    const sh = shapeOffset(s.t, s.y, inPoss, ball),
      K = FM.PosShape.K;
    if (s.t !== 'GK') {
      if (sh) {
        x +=
          sh.x * K.x + FM.PosShape.shift[inPoss ? 'in' : 'out'] - (s.t === 'ST' || s.t === 'W' ? FM.PosShape.front : 0);
        y += sh.y * K.y;
      } else {
        x += (ball.x - 0.5) * 0.38;
        y += (ball.y - 0.5) * 0.22;
      }
    } else if (sh) {
      x = 0.04 + sh.x * K.gk; // (a keeper steps out as his side pushes up, and shuffles toward the ball's side)
      y = 0.5 + sh.y * K.gk;
    } else {
      x = 0.03 + Math.max(0, ball.x - 0.5) * 0.12;
      y = 0.5 + (ball.y - 0.5) * 0.25;
    }
    // how wide the team stands (real teams narrow when defending)
    if (FM.PosShape.table && FM.D.SHAPES && s.t !== 'GK') y = 0.5 + (y - 0.5) * FM.PosShape.w[inPoss ? 'in' : 'out'];
    return { x: U.clamp(x, 0.02, 0.96), y: U.clamp(y, 0.04, 0.96) };
  };

  class Match {
    constructor(o) {
      this.o = o;
      this.comp = o.comp;
      this.knockout = !!o.knockout;
      this.replayDraw = !!o.replayDraw; // (a cup tie with a replay: a draw after ninety minutes is left as it is)
      this.extraTime = W.rule(o.comp, 'extraTime') !== false && !o.noET; // some cups go straight to penalties (all rounds, or all but the later ones: o.noET)
      this.neutral = !!o.neutral; // finals and tournaments: no home advantage
      // Second leg of a two-legged tie: goals already scored in leg 1 by [this home side, this away side]
      this.agg = o.agg || null;
      this.awayGoals = !!o.awayGoals;
      this.live = !!o.live;
      // Your match played without you (instant result, or a match you left): the same simulation, with your
      // assistant taking the decisions you would take live — the tactical moments, substitutions, the half-time talk
      this.assist = !o.live && !o.noAssist;
      const hc = FM.clubOf(o.h),
        ac = FM.clubOf(o.a);
      this.weather = o.weather || W.weatherFor(hc);
      this.derby = hc.rival === ac.id;
      // A rivalry that has grown out of past meetings (FM.Records): a big game with a bit more edge
      this.heated = !this.derby && FM.Records.heated(hc.id, ac.id);
      this.big = this.derby || this.heated || Math.max(hc.rep, ac.rep) >= 80;
      // A big occasion for the stars: a derby, a knockout tie, or two top sides meeting
      this.bigGame = this.derby || this.heated || this.knockout || Math.min(hc.rep, ac.rep) >= 75;
      this.homeF = this.neutral ? 0 : Match.homeFactor(hc, ac, this.derby || this.heated);
      this.sides = [this.mkSide(hc, 0), this.mkSide(ac, 1)];
      // What you said before the game (a pre-match press conference): it lifts your side, or theirs
      const pm = FM.S.user && FM.S.user.preMatch;
      if (pm && pm.year === FM.S.year && pm.day === FM.S.day) {
        const us = this.sides.find((sd) => sd.user),
          them = us && this.sides[1 - us.idx];
        if (us && them.club.id === pm.opp) {
          us.mods.att += pm.us;
          us.mods.mid += pm.us;
          them.mods.att += pm.them;
          them.mods.mid += pm.them;
        }
      }
      // What the result was expected to be worth to the home side (win 1, draw ½): confidence moves against it
      const avg = (sd) => U.avg(sd.xi.filter(Boolean), (p) => p.ca);
      this.exp = FM.Season.expected(avg(this.sides[0]), avg(this.sides[1]), true, this.neutral);
      this.events = [];
      this.momentum = [];
      this.mom = 0;
      this.idx = 0;
      this.ball = { side: 0, slot: 9, x: 0.5, y: 0.5 };
      this.finished = false;
      this.pens = null;
      this.shotLog = [];
      this.xgLine = [];
      this.buildTimeline();
    }

    mkSide(club, idx) {
      const user = W.isUser(club.id) || W.isUserNation(club.id);
      const tactic = JSON.parse(JSON.stringify(W.isUser(club.id) ? FM.S.user.tactic : club.tactic));
      // a club's habit at corners (from its name: some defend zonal, some man-to-man, most mix it); yours is your choice
      if (!W.isUser(club.id) && !tactic.spDef) tactic.spDef = Match.cornerHabit(club) || undefined;
      const { xi, bench } = W.pickXI(
        club.id,
        tactic,
        this.o.rotate && !user ? FM.Regional.reserves(club.id) : undefined,
        { comp: this.comp }, // (cup-tied players sit this one out)
      );
      const slots = D.FORMATIONS[tactic.formation];
      const sd = {
        idx,
        club,
        user,
        tactic,
        slots,
        xi: xi.slice(),
        bench: bench.slice(),
        subsLeft: W.rule(this.comp, 'subs'),
        subWindows: 3,
        st: {},
        rating: {},
        mins: {},
        on: {},
        off: {},
        yc: {},
        sentOff: {},
        injured: {},
        mods: { att: 0, mid: 0, def: 0 },
        goals: 0,
        xg: 0,
        shots: 0,
        sot: 0,
        possTicks: 0,
        passes: {},
        passCount: 0,
        heat: new Array(12 * 8).fill(0),
        subsMade: [],
        ps: {},
      };
      // a long away trip tires the visitors (FM.Lore.wear: nothing up to 350 km)
      const wear = idx === 1 && !this.neutral && FM.Lore ? FM.Lore.wear(this.o.h, this.o.a) : 0;
      // a short week: the club played three days ago or fewer (club.lastDn is the calendar day of its last match)
      {
        const cl = FM.clubOf(idx === 0 ? this.o.h : this.o.a),
          today = FM.S && FM.S.calendar && FM.Season ? FM.Season.today() : null;
        sd.shortWeek = !!(
          cl &&
          cl.sim !== 'nation' &&
          cl.lastDn != null &&
          today &&
          today.dn != null &&
          today.dn - cl.lastDn > 0 &&
          today.dn - cl.lastDn <= 3
        );
      }
      xi.forEach((p) => {
        if (p) {
          sd.st[p.id] = wear ? Math.max(30, p.fitness - wear) : p.fitness;
          sd.rating[p.id] = 6.3;
          sd.on[p.id] = 0;
          sd.ps[p.id] = { pass: 0, kp: 0, sh: 0, sot: 0, tk: 0, ic: 0, tch: 0, sv: 0, ga: 0, xga: 0 };
        }
      });
      // On the day: form (a little luck either way, capped), confidence from recent results, and the best player
      const s = CAL.dayForm;
      sd.day = 1 + U.clamp(U.gauss(0, s), -2.5 * s, 2.5 * s);
      sd.conf = club.sim === 'nation' ? 0 : club.conf || 0;
      const star = xi.filter(Boolean).sort((a, b) => b.ca - a.ca)[0];
      sd.star = star && star.id;
      // Armband: the club captain if he starts, else the best leader in the XI (passed on if he goes off)
      const capt = FM.Matchday.armband(
        sd,
        xi.filter(Boolean).map((p) => ({ p })),
      );
      sd.capt = capt && capt.id;
      return sd;
    }

    buildTimeline() {
      const t = [];
      for (let m = 1; m <= 45; m++) t.push({ m, label: `${m}'`, half: 1 });
      t.push({ add: 1 }, { ev: 'HT' }); // (stoppage time is added when it is reached, from what happened in the half)
      for (let m = 46; m <= 90; m++) t.push({ m, label: `${m}'`, half: 2 });
      t.push({ add: 2 }, { ev: 'FT90' });
      this.timeline = t;
    }
    // Put the half's stoppage minutes where its marker stood
    addStoppage(half) {
      const seen = this.events.slice(this.halfFrom || 0),
        count = (k) => seen.filter((e) => e.k === k).length,
        goals = this.sides[0].goals + this.sides[1].goals - (this.halfGoals || 0);
      const n = Match.stoppage(half, {
        goals,
        red: count('red'),
        yellow: count('yellow'),
        injury: count('injury'),
        sub: count('sub'),
      });
      const m = half === 1 ? 45 : 90;
      this.timeline.splice(this.idx, 0, ...Array.from({ length: n }, (_, i) => ({ m, label: `${m}+${i + 1}'`, half })));
    }
    addExtraTime() {
      const t = this.timeline;
      for (let m = 91; m <= 105; m++) t.push({ m, label: `${m}'`, half: 3 });
      t.push({ ev: 'ETHT' });
      for (let m = 106; m <= 120; m++) t.push({ m, label: `${m}'`, half: 4 });
      t.push({ ev: 'FT120' });
    }

    // Half-time is still to come (its place in the timeline moves when first-half stoppage time is added: never keep the index)
    get htAhead() {
      return this.timeline.findIndex((t) => t.ev === 'HT') >= this.idx;
    }
    get minute() {
      const e = this.timeline[Math.max(0, this.idx - 1)];
      return e && e.m ? e.m : 0;
    }
    get clock() {
      for (let i = this.idx - 1; i >= 0; i--) if (this.timeline[i].label) return this.timeline[i].label;
      return "0'";
    }
    onPitch(sd) {
      return sd.xi.map((p, i) => ({ p, i })).filter(({ p }) => p && !sd.sentOff[p.id]);
    }

    // A player's fit in his slot (side and role included) and each slot's role, worked out once per match: the
    // engine asks every minute. Subs and a change of tactic clear them.
    fitOf(sd, p, i) {
      const c = (sd.fitC = sd.fitC || []),
        e = c[i];
      if (e && e[0] === p) return e[1];
      const f = 0.62 + 0.38 * W.fitAt(p, sd.slots[i].t, sd.slots[i], sd.tactic.roles[i]);
      c[i] = [p, f];
      return f;
    }
    roleAt(sd, i) {
      const c = (sd.roleC = sd.roleC || []);
      return c[i] || (c[i] = D.ROLES[sd.slots[i].t][sd.tactic.roles[i]] || {});
    }
    factor(sd, p) {
      let f = 0.72 + 0.28 * Math.sqrt((sd.st[p.id] ?? 100) / 100);
      if (sd.shortWeek && sd.tactic.press === 'High Press' && (sd.st[p.id] ?? 100) < 60) f *= 0.97; // tired from pressing again: mistakes
      f *= 0.96 + p.morale / 1250;
      if (this.weather[0] === 'Rain' && W.hasTrait(p, 'Fair-Weather')) f *= 0.9;
      if (this.big && W.hasTrait(p, 'Big Game Player')) f *= 1.06;
      if (this.bigGame && p.id === sd.star) f *= 1 + CAL.star;
      if (this.derby && W.hasTrait(p, 'Derby Specialist')) f *= 1.08;
      if (this.big && W.hasTrait(p, 'Big-Match Nerves'))
        f *= 1 - 0.05 * (sd.user && sd.club.sim !== 'nation' ? 1 - FM.Staff.impact('psychologist').nerves : 1);
      if (this.knockout && W.hasTrait(p, 'Cup Specialist')) f *= 1.05;
      if (this.minute <= 20 && W.hasTrait(p, 'Slow Starter')) f *= 0.93;
      if (sd.injured[p.id]) f *= 0.6;
      return f;
    }

    strength(sd) {
      let a = 0,
        aw = 0,
        m = 0,
        mw = 0,
        d = 0,
        dw = 0,
        gk = 10,
        ra = 0,
        rm = 0,
        rd = 0,
        cross = 0,
        win = 0,
        capt = null;
      const on = this.onPitch(sd);
      for (const { p, i } of on) {
        if (p.id === sd.capt) capt = p;
        const t = sd.slots[i].t,
          fit = this.fitOf(sd, p, i),
          f = this.factor(sd, p) * fit,
          A = p.attrs;
        a += AW[t] * attackVal(A) * f;
        aw += AW[t];
        m += MW[t] * midVal(A) * f;
        mw += MW[t];
        d += DW[t] * defVal(A) * f;
        dw += DW[t];
        if (t === 'GK') gk = gkVal(A) * f;
        const r = this.roleAt(sd, i);
        ra += r.att || 0;
        rm += r.mid || 0;
        rd += r.def || 0;
        cross += r.cross || 0;
        win += (r.win || 0) + (r.press || 0) * 0.4; // ball-winners and pressing forwards win it back
      }
      if (!capt && on.length) {
        capt = FM.Matchday.armband(sd, on);
        sd.capt = capt && capt.id;
      }
      const T = sd.tactic,
        reds = Math.min(4, Object.keys(sd.sentOff).length); // (seven players is the fewest a side can play with)
      let att = (a / aw) * (1 + ra),
        mid = (m / mw) * (1 + rm),
        def = (d / dw) * (1 + rd);
      const b = Match.BUILDUP[T.buildup] || Match.BUILDUP.Short;
      att *= b[0];
      mid *= b[1];
      def *= b[2];
      const shape = T.formation[0];
      if (shape === '3') {
        att *= 1.04;
        def *= 0.97;
      }
      if (shape === '5') {
        att *= 0.94;
        def *= 1.06;
      }
      if (T.invFB) {
        mid *= 1.04;
        def *= 0.99;
      }
      // Rest defence: how many stay back when we attack (three is the default). Two sends more forward, four keeps it tight
      if (T.rest === 'Two') {
        att *= 1.02;
        def *= 0.98;
      } else if (T.rest === 'Four') {
        att *= 0.97;
        def *= 1.02;
      }
      // The warm-up: an intense one starts sharp, a light one slowly (the first 15 minutes)
      if (sd.warm && this.minute <= 15) {
        const w = sd.warm === 'intense' ? 1.03 : sd.warm === 'light' ? 0.98 : 1;
        att *= w;
        mid *= w;
      }
      // Rain: the ball skids and short passing suffers
      if (this.weather[0] === 'Rain' && (T.buildup === 'Short' || T.buildup === 'Possession')) mid *= 0.97;
      // Home advantage, as big as the crowd, the stadium and the occasion make it (Match.homeFactor)
      if (sd.idx === 0 && this.homeF) {
        const h = this.homeF;
        att *= 1 + (CAL.homeAtt - 1) * h;
        mid *= 1 + (CAL.homeMid - 1) * h;
        def *= 1 + (CAL.homeDef - 1) * h;
      }
      // Form on the day and confidence
      const day = sd.day * (1 + sd.conf * CAL.conf);
      att *= day;
      mid *= day;
      def *= day;
      const famNow =
        sd.club.sim === 'nation'
          ? sd.user && FM.Intl && FM.Intl.nationFam
            ? FM.Intl.nationFam(sd.club)
            : CAL.aiFam && FM.Intl && FM.Intl.aiFam
              ? FM.Intl.aiFam(sd.club)
              : null
          : sd.user
            ? (sd.tactic.fam ?? FM.S.user.tactic.fam)
            : CAL.aiFam
              ? (sd.tactic.fam ?? 70)
              : null;
      if (famNow != null) {
        const f = 1 + (famNow - 60) * 0.0008;
        att *= f;
        mid *= f;
        def *= f;
      }
      // A national side's chemistry: the more of the same players it picks game after game, the better they play together (up to 2% either way)
      if (sd.club.sim === 'nation' && sd.club.chem != null) {
        const ch = 1 + (sd.club.chem - 0.5) * 0.04;
        att *= ch;
        mid *= ch;
        def *= ch;
      }
      const cb = FM.Matchday.capBoost(capt) * FM.managerBoost(sd.club, sd.user);
      att *= cb;
      mid *= cb;
      def *= cb;
      att *= (1 - CAL.redAtt * reds) * (1 + sd.mods.att);
      mid *= (1 - CAL.redMid * reds) * (1 + sd.mods.mid);
      def *= (1 - CAL.redDef * reds) * (1 + sd.mods.def);
      return {
        att,
        mid,
        def,
        gk,
        rate: b[3] * (sd.shoutExp ? sd.shoutExp.rate : 1),
        q: b[4],
        cross,
        win: Math.min(0.08, win),
      };
    }

    // ---------- one simulated minute ----------
    step() {
      if (this.finished) return null;
      const tl = this.timeline[this.idx++];
      if (tl && tl.add) {
        this.addStoppage(tl.add);
        return this.step();
      }
      if (!tl) {
        this.finish();
        return { ev: 'FT', events: [] };
      }
      if (tl.ev) {
        const pe = this.periodEvent(tl.ev);
        if (tl.ev === 'HT' && this.assist) this.assistantTalk();
        return pe;
      }
      if (this.assist && tl.m > 1) this.assistantDecides(tl);
      const out = { tl, events: [], script: [] };
      const [H, A] = this.sides;
      this.shoutTick(H);
      this.shoutTick(A);
      const sH = this.strength(H),
        sA = this.strength(A);
      // pressing effects on opponent control
      const pm = { 'High Press': 0.93, 'Mid Block': 1, 'Low Block': 1.06 };
      // the other side's ball-winners and pressers make it harder to keep the ball
      const midH = sH.mid * pm[A.tactic.press] * (1 - sA.win),
        midA = sA.mid * pm[H.tactic.press] * (1 - sH.win);
      let possH = U.clamp(Math.pow(midH, 3) / (Math.pow(midH, 3) + Math.pow(midA, 3)), 0.25, 0.75);
      if (A.tactic.press === 'Low Block') possH = Math.min(0.78, possH + 0.04);
      if (H.tactic.press === 'Low Block') possH = Math.max(0.22, possH - 0.04);

      const rates = [H, A].map((sd, k) => {
        const me = k ? sA : sH,
          op = k ? sH : sA,
          opSd = k ? H : A;
        const poss = k ? 1 - possH : possH;
        let r = CAL.chanceRate * (FM.S.era || 1) * Math.pow(me.att / op.def, CAL.qualityExp) * (0.5 + poss) * me.rate;
        if (opSd.tactic.press === 'Low Block') r *= 0.88;
        if (sd.tactic.press === 'Low Block') r *= 0.92;
        if (sd.tactic.buildup === 'Counter' && opSd.tactic.press === 'High Press') r *= 1.15;
        if (opSd.tactic.buildup === 'Possession') r *= 0.93;
        if (opSd.shoutExp && opSd.shoutExp.kind === 'slow') r *= 0.92; // the other side slowing the game costs us chances too
        if (this.weather[0] === 'Snow') r *= CAL.snow; // heavy pitch, fewer chances
        // Game state: from the hour mark the team in front sits deeper and the team behind pushes
        const diff = sd.goals - opSd.goals;
        if (diff && tl.m >= 55) r *= 1 - Math.sign(diff) * CAL.gameState * Math.min(1, (tl.m - 55) / 35);
        return r;
      });

      // momentum (danger)
      const dH = (possH * sH.att) / sA.def,
        dA = ((1 - possH) * sA.att) / sH.def;
      let chanceSide = -1;
      const roll = Math.random();
      if (roll < rates[0]) chanceSide = 0;
      else if (roll < rates[0] + rates[1]) chanceSide = 1;
      const possSide = chanceSide >= 0 ? chanceSide : Math.random() < possH ? 0 : 1;
      this.sides[possSide].possTicks++;
      // record possession for both (stats use ticks + possH mix for smoothness)
      H.possAcc = (H.possAcc || 0) + possH;
      A.possAcc = (A.possAcc || 0) + 1 - possH;

      this.defend(1 - possSide);
      if (this.live || this.o.track) this.circulate(possSide, out, chanceSide >= 0);
      let impulse = (dH - dA) * 0.6;
      if (chanceSide >= 0) {
        const res = this.chance(chanceSide, chanceSide ? sA : sH, chanceSide ? sH : sA, tl, out);
        impulse += (chanceSide ? -1 : 1) * (0.6 + res.xg * 4);
      }
      this.mom = U.clamp(this.mom * 0.82 + impulse * 0.18, -1, 1);
      this.momentum.push(this.mom);
      this.xgLine.push([H.xg, A.xg]);

      // Kick-off: the commentary recalls the last time these two clubs met (your club's record against them)
      if (tl.m === 1 && FM.S.user && FM.Records.meetingLine) {
        const uid = FM.S.user.clubId,
          oid = H.club.id === uid ? A.club.id : A.club.id === uid ? H.club.id : null;
        const line = oid && FM.Records.meetingLine(uid, oid);
        if (line) out.events.push({ k: 'note', min: "1'", text: line });
      }
      this.discipline(tl, out);
      this.fatigue(tl, out);
      if (tl.m >= 58)
        this.sides.forEach((sd) => {
          // the computer's sides and your side in an instant result; watching live, the assistant asks you (FM.Prompts, 'tired')
          if (!sd.user || !this.live) {
            this.aiShape(sd, tl);
            this.aiSubs(sd, tl);
          }
        });
      this.events.push(...out.events);
      return out;
    }

    periodEvent(ev) {
      const out = { ev, events: [] };
      if (ev === 'HT') {
        out.events.push({ k: 'period', text: 'Half-time', min: "45'" });
        this.halfFrom = this.events.length; // (the second half's stoppage counts only what happens from here)
        this.halfGoals = this.sides[0].goals + this.sides[1].goals;
        // the second half is kicked off by the side that did not start the match, from the centre spot
        if (this.live || this.o.track) this.ball = { side: 1, slot: this.kickoffSlot(this.sides[1]), x: 0.5, y: 0.5 };
      }
      if (ev === 'FT90') {
        if (this.knockout && this.tied() && this.replayDraw) {
          this.finish();
          out.ev = 'FT';
        } else if (this.knockout && this.tied() && !this.extraTime) {
          this.shootout(out, "90'");
          this.finish();
          out.ev = 'FT';
        } else if (this.knockout && this.tied()) {
          this.addExtraTime();
          out.events.push({ k: 'period', text: 'Extra time!', min: "90'" });
          out.ev = 'ET';
        } else {
          this.finish();
          out.ev = 'FT';
        }
      }
      if (ev === 'ETHT') out.events.push({ k: 'period', text: 'Extra-time break', min: "105'" });
      if (ev === 'FT120') {
        if (this.tied()) this.shootout(out);
        this.finish();
        out.ev = 'FT';
      }
      this.events.push(...out.events);
      return out;
    }

    // Winning the ball back, in every match (not only the ones drawn on the pitch): the side without the ball makes
    // a tackle or an interception, mostly through its defenders and midfielders, ball-winning roles and the best
    // tacklers and readers of the game. A tackler wins it with his tackling, an interceptor with his positioning;
    // a high press makes more tackles, a low block more interceptions. Each one counts in his stats and rating.
    defend(k) {
      // a high press goes in more often, a deep block waits for the ball to come to it
      if (Math.random() >= CAL.defActs * ({ 'High Press': 1.12, 'Low Block': 0.95 }[this.sides[k].tactic.press] || 1))
        return;
      const sd = this.sides[k],
        on = this.onPitch(sd);
      if (!on.length) return;
      const o = U.wpick(on, ({ p, i }) => {
        const t = sd.slots[i].t,
          role = D.ROLES[t] && D.ROLES[t][sd.tactic.roles[i]];
        return (
          (DEF_SHARE[t] || 0) *
          (1 + ((role && role.win) || 0) * 20 + ((role && role.press) || 0) * 8) *
          (0.6 + (p.attrs.tackling + p.attrs.positioning) / 40)
        );
      });
      if (!o) return;
      const a = o.p.attrs,
        lean = { 'High Press': 1.15, 'Low Block': 0.85 }[sd.tactic.press] || 1;
      const tackle = Math.random() < U.clamp((a.tackling / (a.tackling + a.positioning)) * 1.2 * lean, 0.25, 0.8);
      const ps = sd.ps[o.p.id];
      if (ps) tackle ? ps.tk++ : (ps.ic = (ps.ic || 0) + 1);
      if (sd.rating[o.p.id] != null) sd.rating[o.p.id] += CAL.defRating;
    }

    // ball circulation for the visual script + passing network/heat map
    circulate(side, out, leadingToChance) {
      const sd = this.sides[side];
      const on = this.onPitch(sd);
      if (!on.length) return;
      const won = this.ball.side !== side;
      if (won) {
        // turnover: nearest defender wins it back
        const bx = 1 - this.ball.x,
          by = 1 - this.ball.y;
        let best = on[0],
          bd = 9;
        for (const o of on) {
          const pp = FM.Pos(sd, o.i, false, { x: bx, y: by });
          const dd = (pp.x - bx) ** 2 + (pp.y - by) ** 2;
          if (dd < bd) {
            bd = dd;
            best = o;
          }
        }
        this.ball = { side, slot: best.i, x: bx, y: by };
        out.script.push({ k: 'win', side, to: best.i }); // drawn only: tackles and interceptions are counted in defend()
      }
      // How the side moves the ball follows its build-up (Match.PASSING): how many passes, how far, how forward
      const T = sd.tactic,
        P = Match.PASSING[T.buildup] || Match.PASSING.Short,
        broke = won && T.buildup === 'Counter'; // a counter: straight forward, fast, before they recover
      let n = broke ? U.randi(1, 3) : U.randi(P.n[0], P.n[1]);
      if (leadingToChance) n = Math.min(n, 3);
      const wideW = (T.width === 'Wide' ? 0.5 : T.width === 'Narrow' ? -0.4 : 0) + (P.wide || 0);
      // a restart the ball is in the middle of: a goal kick (the keeper has it) or a throw-in
      let restart = !won && this.ball.restart ? this.ball.restart : null;
      const CR = FM.D.CARRIES;
      for (let k = 0; k < n; k++) {
        const from = this.ball.slot;
        const fp = FM.Pos(sd, from, true, this.ball);
        // A take-on: the carrier goes at a defender before he plays it. How many there are in each third of the pitch and how often it
        // works come from the real data (FM.D.CARRIES.takeons, Wyscout: 27 a match, 60% won; 15%, 37% and 48% of them by third, won 69%,
        // 65% and 53%); the base each third's share is divided by (250 a match, three thirds) is tuned so the match view shows about 27 a match.
        const TK = CR && CR.takeons && CR.takeons.zones;
        if (TK && !restart && !leadingToChance && sd.slots[from].t !== 'GK') {
          const z = Math.min(2, Math.floor(fp.x * 3));
          if (Math.random() < (CR.takeons.perMatch * TK[z].share) / (250 / 3)) {
            const od = this.sides[1 - side];
            let def = null,
              dd = 0.25;
            for (const o of this.onPitch(od)) {
              if (od.slots[o.i].t === 'GK') continue;
              const pp = FM.Pos(od, o.i, false, { x: 1 - this.ball.x, y: 1 - this.ball.y }),
                ox = 1 - pp.x,
                oy = 1 - pp.y,
                d = Math.hypot(ox - fp.x, oy - fp.y);
              if (ox > fp.x - 0.02 && d < dd) {
                dd = d;
                def = { i: o.i, x: pp.x, y: pp.y };
              }
            }
            if (def) {
              const beaten = Math.random() < TK[z].won;
              out.script.push({ k: 'takeon', side, from, vs: def.i, won: beaten });
              if (!beaten) {
                // he loses it: the defender has the ball (drawn only)
                this.ball = { side: 1 - side, slot: def.i, x: def.x, y: def.y };
                out.script.push({ k: 'win', side: 1 - side, to: def.i });
                break;
              }
            }
          }
        }
        // the keeper is part of it when a short side plays out from the back, and only from deep: nobody passes back to him from the
        // opponent's half
        const deep = fp.x < 0.3 && this.ball.x < 0.4;
        const inBoxNow = fp.x > 0.84 && Math.abs(fp.y - 0.5) < 0.3;
        const cands = on.filter((o) => o.i !== from && (sd.slots[o.i].t !== 'GK' || (deep && P.gk && !broke)));
        // a goal kick goes where real ones land (Wyscout: nearly all of them long): the team-mate nearest that place gets it
        let gkPick = null,
          gkAim = null;
        if (restart === 'gk' && CR && CR.goalkick.long.length) {
          const G = CR.goalkick,
            s = Math.random() < G.short ? G.shortTo : G.long,
            tg = s[U.randi(0, s.length - 1)];
          gkAim = { x: tg[0], y: tg[1] };
          let gd = 9;
          for (const o of cands) {
            if (sd.slots[o.i].t === 'GK') continue;
            const pp = FM.Pos(sd, o.i, true, this.ball),
              dd = (pp.x - gkAim.x) ** 2 + (pp.y - gkAim.y) ** 2;
            if (dd < gd) {
              gd = dd;
              gkPick = o;
            }
          }
        }
        const pick =
          gkPick ||
          U.wpick(cands, (o) => {
            const pp = FM.Pos(sd, o.i, true, this.ball);
            const dist = Math.hypot(pp.x - fp.x, pp.y - fp.y);
            const prog = pp.x - fp.x,
              wide = Math.abs(pp.y - 0.5) > 0.25;
            const reachK = broke ? 2 : P.reach,
              progK = broke ? 5 : P.prog;
            // the real share of passes that go where he stands, and the danger the pass leads to; a Short side is the real average,
            // the other styles lean on it (shorter, longer, more direct) as they did before
            const real =
              FM.D.PASSES && FM.PassShape.table
                ? Math.max(0.01, FM.PassShape.share(fp, pp)) *
                  (pp.x - fp.x > 0.03 ? FM.PassShape.fwd : pp.x - fp.x < -0.03 ? FM.PassShape.back : 1) *
                  Math.exp(-dist * (reachK - 6)) *
                  (prog >= 0 ? (1 + prog * progK) / (1 + prog * 1.2) : P.back / 0.35) *
                  Math.exp(
                    U.clamp((FM.PassShape.xtAt(pp) - FM.PassShape.xtAt(fp)) * FM.PassShape.xt * (progK / 1.2), -1.5, 2),
                  )
                : Math.exp(-dist * reachK) * (prog >= 0 ? 1 + prog * progK : P.back);
            // in the opponent's half a pass goes forward or across, rarely back; in the box nobody passes it around for its own sake
            const lateral =
              (fp.x > 0.55 && prog < -0.03 ? 0.35 : 1) *
              (inBoxNow && !leadingToChance && pp.x > 0.84 && Math.abs(pp.y - 0.5) < 0.3 ? 0.25 : 1);
            return (
              real *
              lateral *
              (wide ? Math.max(0.2, 1 + wideW) : 1 - Math.min(0.3, wideW * 0.3)) *
              (sd.slots[o.i].t === 'GK' ? P.gk : 1) *
              (0.5 + o.p.attrs.passing / 20)
            );
          });
        if (!pick) break;
        const to = pick.i;
        const tp = FM.Pos(sd, to, true, this.ball);
        this.ball = { side, slot: to, x: tp.x, y: tp.y };
        const sc = { k: 'pass', side, from, to, fast: broke || P.fast, slow: P.slow };
        if (restart) sc.restart = restart;
        if (gkAim) {
          sc.at = gkAim; // (where the kick lands; the receiver is sent there)
          sc.long = Math.hypot((gkAim.x - 0.05) * 105, (gkAim.y - 0.5) * 68) >= 30;
        }
        out.script.push(sc);
        restart = null;
        const key = from < to ? `${from}-${to}` : `${to}-${from}`;
        sd.passes[key] = (sd.passes[key] || 0) + 1;
        sd.passCount++;
        this.touch(sd, tp);
        const pf = sd.xi[from],
          pt = sd.xi[to];
        if (pf && sd.ps[pf.id]) sd.ps[pf.id].pass++; // (passing counts in ratings at full time, in every match)
        if (pt && sd.ps[pt.id]) sd.ps[pt.id].tch++;
        // a pass into the box that is not the build-up to a shot is blocked, cleared or intercepted (about three in four, a rate set by
        // eye): the ball is lost there rather than passed around in the area
        if (!leadingToChance && tp.x > 0.84 && Math.abs(tp.y - 0.5) < 0.3 && Math.random() < 0.75) {
          this.loseBall(side, out);
          break;
        }
        // a pass to a player on the touchline sometimes ends in a throw-in (Wyscout: about 44 a match): he takes it himself and plays it
        // on with the next pass
        if (!leadingToChance && Math.abs(tp.y - 0.5) > 0.33 && Math.random() < 0.7) restart = 'throw';
      }
      // a throw-in not yet taken goes on into the next sequence of the same side
      if (restart === 'throw' && this.ball.side === side) this.ball.restart = 'throw';
    }
    // the side without the ball takes it where it is: the nearest defender (drawn only; tackles are counted in defend())
    loseBall(side, out) {
      const od = this.sides[1 - side],
        on = this.onPitch(od);
      if (!on.length) return;
      // most of them go out behind: a goal kick, the keeper taking the ball to the six-yard box (the real 2022 World Cup had 15 a match)
      const gk = on.find(({ i }) => od.slots[i].t === 'GK');
      if (gk && Math.random() < 0.85) {
        this.ball = { side: 1 - side, slot: gk.i, x: 0.05, y: 0.5, restart: 'gk' };
        out.script.push({ k: 'win', side: 1 - side, to: gk.i });
        return;
      }
      const bx = 1 - this.ball.x,
        by = 1 - this.ball.y;
      let best = on[0],
        bd = 9;
      for (const o of on) {
        const pp = FM.Pos(od, o.i, false, { x: bx, y: by });
        const dd = (pp.x - bx) ** 2 + (pp.y - by) ** 2;
        if (dd < bd) {
          bd = dd;
          best = o;
        }
      }
      this.ball = { side: 1 - side, slot: best.i, x: bx, y: by };
      out.script.push({ k: 'win', side: 1 - side, to: best.i });
    }
    touch(sd, pos) {
      const gx = U.clamp(Math.floor(pos.x * 12), 0, 11),
        gy = U.clamp(Math.floor(pos.y * 8), 0, 7);
      sd.heat[gy * 12 + gx]++;
    }

    chance(side, me, op, tl, out) {
      const sd = this.sides[side],
        od = this.sides[1 - side];
      const on = this.onPitch(sd).filter(({ i }) => sd.slots[i].t !== 'GK');
      const T = sd.tactic;
      const w = {
        through: 0.2,
        cross: 0.2 + me.cross * 0.3,
        cutback: 0.14,
        longshot: 0.2,
        counter: 0.1,
        setpiece: CAL.spWeight,
      };
      if (T.buildup === 'Direct') {
        w.cross += 0.1;
        w.longshot += 0.05;
      }
      if (T.buildup === 'Counter') w.counter += 0.18;
      if (T.press === 'Low Block') w.counter += 0.07; // a deep block wins it back with the opposition stretched: its chances come on the break
      if (T.buildup === 'Possession' || T.buildup === 'Short') {
        w.cutback += 0.08;
        w.through += 0.05;
      }
      if (T.buildup === 'Wing Play') {
        w.cross += 0.2;
        w.cutback += 0.04;
      }
      // Width: wide stretches them for crosses; narrow plays through the middle (and leaves the flanks)
      if (T.width === 'Wide') {
        w.cross += 0.12;
        w.through -= 0.03;
      } else if (T.width === 'Narrow') {
        w.cross -= 0.1;
        w.through += 0.04;
        w.cutback += 0.03;
      }
      if (od.tactic.width === 'Narrow') w.cross += 0.08;
      if (od.tactic.press === 'High Press') w.counter += 0.06;
      // Their rest defence decides how often we get a clear run at goal
      if (od.tactic.rest === 'Two') w.counter += 0.08;
      else if (od.tactic.rest === 'Four') w.counter -= 0.06;
      if (od.tactic.press === 'Low Block') {
        w.longshot += 0.08;
        w.through -= 0.06;
      }
      FM.Matchday.insWeights(sd, od, w);
      let type = U.wpick(Object.keys(w), (k) => Math.max(0.01, w[k]));
      if (Math.random() < CAL.penRate) type = 'penalty';
      const XG = {
        through: [0.12, 0.34],
        cross: [0.03, 0.11],
        cutback: [0.1, 0.26],
        longshot: [0.015, 0.05],
        counter: [0.1, 0.3],
        setpiece: [0.03, 0.09],
        penalty: [0.745, 0.765],
      }[type]; // penalties go to the designated taker, so the base rate sits a touch lower
      let xg = U.rand(XG[0], XG[1]) * (type === 'penalty' ? 1 : type === 'setpiece' ? CAL.spXg : CAL.xgScale);
      // Where the shot is taken from and how good the chance is, drawn from real shots (FM.D.SHOTS, js/shots.js, made by
      // tools/wyscout-shots.mjs from the Wyscout public event data): the place and the xG of one real shot of this kind, so a
      // long shot comes from outside the box with a small chance and a through ball from near the goal with a big one. The
      // average xG of each kind stays where it was, so a season's goals do not move; what changes is the spread and the place.
      const SH = FM.D.SHOTS;
      let shotAt = null,
        cor = null; // a corner: the flag it is taken from, where it was delivered and where the shot came from (FM.D.SETPIECES, js/setpieces.js)
      const OLD_XG = { through: 0.23, cross: 0.07, cutback: 0.18, longshot: 0.0325, counter: 0.2, setpiece: 0.06 };
      const redraw = (key) => {
        const SP = FM.D.SETPIECES;
        if (key === 'cor' && SP && FM.CAL.shotTable !== false) {
          // one real corner that ended in a shot: its delivery and its shot together, and the chance it was
          const S = SP.corner.sample;
          if (!S.mean) S.mean = S.rows.reduce((a, row) => a + row[4], 0) / S.rows.length;
          // the side's routine, if it has one: a corner of that delivery, its chances scaled so that no delivery is better
          // in itself (what a routine is worth depends on how the other side defends)
          const z = SP.corner.zoneNames.indexOf(sd.tactic.corner),
            own = z >= 0 && Match.cornerRows(S, z),
            from = own || S,
            q = from.rows[U.randi(0, from.rows.length - 1)];
          const flag = Math.random() < 0.5 ? -1 : 1, // the y = 0 flag or the other
            fy = (m) => (flag < 0 ? m / 68 : 1 - m / 68);
          cor = { flag, zone: SP.corner.zoneNames[q[6]], del: { x: 1 - q[0] / 105, y: fy(q[1]) }, head: !!q[5] };
          shotAt = { x: 1 - q[2] / 105, y: fy(q[3]) };
          return (q[4] / from.mean) * OLD_XG.setpiece * CAL.spXg;
        }
        const t = SH && FM.CAL.shotTable !== false && SH.types[key];
        if (!t) return xg;
        if (!t.mean) t.mean = t.sample.reduce((a, q) => a + q[2], 0) / t.sample.length;
        const q = t.sample[U.randi(0, t.sample.length - 1)];
        shotAt = { x: q[0], y: 0.5 + (Math.random() < 0.5 ? -1 : 1) * (q[1] - 0.5) };
        return (q[2] / t.mean) * OLD_XG[type] * (type === 'setpiece' ? CAL.spXg : CAL.xgScale);
      };
      if (type !== 'setpiece' && type !== 'penalty') xg = redraw(type);
      // Set pieces: a direct free kick for the free-kick taker, or a corner delivered by the corner taker
      const Md = FM.Matchday;
      let sp = null,
        spTaker = null;
      if (type === 'setpiece') {
        sp = Math.random() < 0.3 ? 'fk' : 'cor';
        xg = redraw(sp);
        spTaker = Md.taker(sd, sp, on);
        if (spTaker)
          xg *=
            sp === 'fk'
              ? 0.45 + (Md.spScore(spTaker.p, 'fk') / 20) * 0.7
              : 0.6 + (Md.spScore(spTaker.p, 'cor') / 20) * 0.45;
        if (sd.user && sd.club.sim !== 'nation') xg *= FM.Staff.impact('analyst').sp * FM.Staff.impact('setpiece').att; // rehearsed routines
        if (od.user && od.club.sim !== 'nation') xg *= FM.Staff.impact('setpiece').def;
        // how the other side defends corners: zonal holds a shape but is open to a short one; man-to-man is as good as the marking
        if (sp === 'cor') xg *= Match.cornerEdge(sd.tactic.corner, od.tactic.spDef);
        if (sp === 'cor' && od.tactic.spDef) {
          if (od.tactic.spDef === 'zonal') xg *= cor && cor.zone === 'short' ? 1.06 : 0.98;
          else {
            const back = this.onPitch(od).filter(({ i }) => ['CB', 'FB', 'WB', 'DM'].includes(od.slots[i].t));
            if (back.length) {
              const mk = U.avg(back, (o) => (o.p.attrs.tackling + o.p.attrs.positioning) / 2);
              xg *= 1.06 - (mk / 20) * 0.12;
            }
          }
        }
        if (sd.warm === 'setpieces') xg *= 1.06;
        if (sd.user && sd.club.sim !== 'nation') xg *= FM.Training.spK(); // set-piece training
      }
      if (type !== 'penalty') xg = U.clamp(xg * me.q * Math.sqrt(me.att / op.def), 0.01, 0.8);
      // Roles decide who gets on the end of things: shoot (who shoots), head (who wins crosses and corners), assist
      const roleOf = (o) => this.roleAt(sd, o.i);
      // shooter
      const shooterW = (o) => {
        const t = sd.slots[o.i].t,
          A = o.p.attrs,
          r = roleOf(o);
        if (type === 'longshot')
          return (
            ({ CM: 1, AM: 1.2, DM: 0.6, WM: 0.8, W: 0.8, ST: 0.6 }[t] || 0.15) *
            (A.finishing + A.technique) *
            (1 + Math.max(-0.5, r.shoot || 0) * 0.5)
          );
        if (type === 'cross')
          return (
            (AW[t] + (t === 'CB' ? 0.2 : 0)) * (A.strength + A.finishing) * (1 + (r.head || 0) + (r.shoot || 0) * 0.3)
          );
        if (type === 'penalty') return (AW[t] + 0.05) * (A.finishing + A.composure) ** 2;
        if (sp === 'cor')
          return (
            ({ CB: 0.65, ST: 1, DM: 0.5, AM: 0.35, CM: 0.35, WM: 0.25, W: 0.25, FB: 0.2, WB: 0.2 }[t] || 0.2) *
            (A.strength + A.positioning * 0.6 + A.finishing * 0.6) ** 1.5 *
            (1 + (r.head || 0) * 0.5)
          );
        return (AW[t] + 0.02) * (A.finishing + A.composure + A.pace * 0.5) * Math.max(0.3, 1 + (r.shoot || 0));
      };
      const penTaker = type === 'penalty' ? Md.taker(sd, 'pen', on) : null;
      const shooter =
        penTaker ||
        (sp === 'fk' && spTaker) ||
        U.wpick(sp === 'cor' && spTaker && on.length > 1 ? on.filter((o) => o !== spTaker) : on, shooterW);
      // a few crosses are from a free kick in the final third (the box fills as for a corner)
      const fkc = type === 'cross' && Math.random() < 0.12;
      let assister = null,
        shortWith = null;
      if (sp === 'cor' && spTaker && spTaker !== shooter) {
        assister = spTaker;
        if (cor && cor.zone === 'short') {
          // played short: a team-mate comes to the taker and crosses it himself
          const near = on.filter((o) => o !== spTaker && o !== shooter);
          shortWith = near.length ? U.pick(near) : null;
          if (shortWith) assister = shortWith;
        }
      }
      if (assister === null && !['penalty', 'longshot'].includes(type) && sp !== 'fk' && on.length > 1) {
        const pool = on.filter((o) => o !== shooter);
        assister = U.wpick(pool, (o) => {
          const t = sd.slots[o.i].t,
            A = o.p.attrs,
            r = roleOf(o);
          if (type === 'cross')
            return Math.pow(
              ({ W: 1.2, WM: 1.1, FB: 0.9, WB: 1.1, AM: 0.4 }[t] || 0.1) *
                A.passing *
                (1 + (r.assist || 0) * 0.5 + (r.cross || 0) * 3),
              CAL.assistSpread,
            );
          return Math.pow((MW[t] + AW[t] * 0.5) * (A.passing + A.vision) * (1 + (r.assist || 0)), CAL.assistSpread);
        });
      }
      if (type !== 'penalty' && (sd.ins || od.ins)) xg = U.clamp(xg * Md.insXg(sd, od, type, shooter.p), 0.01, 0.8);
      const p = shooter.p,
        A = p.attrs;
      const finF = 0.75 + ((A.finishing + A.composure) / 40) * 0.5;
      const gkF = 1.2 - (op.gk / 20) * 0.4;
      let pGoal = U.clamp(
        xg * (sp === 'fk' ? 0.68 + (Md.spScore(p, 'fk') / 20) * 0.5 : finF) * gkF * this.factor(sd, p),
        0.01,
        0.9,
      );
      if (type === 'longshot' && W.hasTrait(p, 'Flair')) pGoal += 0.03;
      if ((this.minute >= 75 || type === 'penalty') && W.hasTrait(p, 'Clutch'))
        pGoal *= 1.1 + (sd.user && sd.club.sim !== 'nation' ? FM.Staff.impact('psychologist').clutch : 0);
      if ((type === 'cross' || sp === 'cor') && W.hasTrait(p, 'Aerial Threat')) pGoal *= 1.1;
      // (some goals now come off a body or a loose ball, so a clean shot goes in a little less often)
      if (type !== 'penalty') pGoal *= Match.SCRAP.clean;
      let outcome,
        howler = false,
        scrap = '';
      if (Math.random() < pGoal) outcome = 'goal';
      else if (Math.random() < CAL.savedBase + xg * CAL.savedXg) outcome = 'saved';
      else outcome = Math.random() < 0.45 ? 'blocked' : 'wide';
      // a blocked shot can take a wicked deflection and go in
      if (outcome === 'blocked' && type !== 'penalty' && sp !== 'cor' && Math.random() < Match.SCRAP.deflect) {
        outcome = 'goal';
        scrap = 'deflection';
      }
      // A rare keeper's error: a shot he should have saved slips through (worse hands and nerves, wet ball)
      const gk = this.onPitch(od).find(({ i }) => od.slots[i].t === 'GK');
      if (outcome === 'saved' && gk && type !== 'penalty') {
        const G = gk.p.attrs,
          q = U.clamp(1 + (11 - (G.handling + G.composure) / 2) * 0.15, 0.3, 2.5);
        if (Math.random() < CAL.gkErr * q * (this.weather[0] === 'Rain' ? 1.8 : 1)) {
          outcome = 'goal';
          howler = true;
        }
      }

      // the keeper's own numbers: what he faced, saved and let in
      const gps = gk && od.ps[gk.p.id];
      if (gps) {
        gps.xga += xg;
        if (outcome === 'saved') gps.sv++;
        if (outcome === 'goal') gps.ga++;
      }
      sd.shots++;
      sd.xg += xg;
      if (outcome === 'goal' || outcome === 'saved') sd.sot++;
      const ty = ((sd.types = sd.types || {})[type] = sd.types[type] || [0, 0, 0]); // shots, goals, xG by chance type
      ty[0]++;
      ty[2] += xg;
      if (outcome === 'goal') ty[1]++;
      if (sd.ps[p.id]) {
        sd.ps[p.id].sh++;
        if (outcome === 'goal' || outcome === 'saved') sd.ps[p.id].sot++;
      }
      if (assister && sd.ps[assister.p.id]) sd.ps[assister.p.id].kp++;
      // his expected goals, the expected goals of the chances he made, and where the shot was taken from (his shot map, in every match)
      if (sd.ps[p.id]) {
        sd.ps[p.id].xg = (sd.ps[p.id].xg || 0) + xg;
        const at = shotAt || { x: type === 'penalty' ? 0.885 : 0.88, y: 0.5 },
          mine = ((sd.pshots = sd.pshots || {})[p.id] = sd.pshots[p.id] || []);
        mine.push([
          Math.round(at.x * 100) / 100,
          Math.round(at.y * 100) / 100,
          Math.round(xg * 100) / 100,
          outcome === 'goal' ? 2 : outcome === 'saved' ? 1 : 0,
        ]);
      }
      if (assister && sd.ps[assister.p.id]) sd.ps[assister.p.id].xa = (sd.ps[assister.p.id].xa || 0) + xg;
      if (this.live || this.o.track) {
        const R = {
          through: [0.86, 0.93, 0.08],
          cutback: [0.87, 0.92, 0.05],
          counter: [0.84, 0.92, 0.09],
          cross: [0.9, 0.95, 0.06],
          setpiece: [0.89, 0.94, 0.07],
          longshot: [0.7, 0.8, 0.14],
          penalty: [0.895, 0.895, 0],
        }[type];
        this.shotLog.push({
          side,
          pid: p.id,
          type,
          xg,
          outcome,
          m: tl.m,
          mi: this.momentum.length,
          x: shotAt ? shotAt.x : U.rand(R[0], R[1]),
          y: shotAt ? shotAt.y : U.clamp(0.5 + U.gauss(0, R[2]), 0.22, 0.78),
        });
      }
      const ev = {
        k: 'chance',
        side,
        type,
        xg,
        outcome,
        pid: p.id,
        ast: assister && assister.p.id,
        min: tl.label,
        m: tl.m,
        mi: this.momentum.length,
        big: xg >= 0.12 || outcome === 'goal' || (sp === 'fk' && outcome === 'saved'),
      };
      if (sp) ev.sp = sp;
      if (scrap) ev.scrap = scrap;
      // a goal from open play that ends a long passing move (patient build-ups only): the passes it took, for the commentary
      if (outcome === 'goal' && !sp && !scrap && ['through', 'cross', 'cutback'].includes(type)) {
        const P = Match.PASSING[sd.tactic.buildup],
          tail = { Possession: 7, Short: 4 }[sd.tactic.buildup];
        if (P && tail) ev.moves = Math.floor(U.rand(P.n[0], P.n[1] + 1 + tail));
      }
      if (cor) ev.zone = cor.zone; // (where the corner went: for the commentary)
      if (howler) {
        ev.err = gk.p.id;
        od.rating[gk.p.id] -= 1.1;
      }
      if (outcome === 'goal') {
        sd.goals++;
        sd.rating[p.id] += type === 'penalty' ? 0.75 : 1.1;
        // the last pass is not always an assist: the scorer carried it, or it took a deflection
        if (assister && (scrap || Math.random() >= (sp ? CAL.assistSp : CAL.assistRate))) ev.noAst = true;
        if (assister && !ev.noAst) sd.rating[assister.p.id] += 0.6;
        // conceding: the keeper by how saveable it was, the defence by role
        this.onPitch(od).forEach(({ p: q, i }) => {
          const t = od.slots[i].t;
          od.rating[q.id] -= t === 'GK' ? 0.32 * (1 - Math.min(0.8, xg)) : CONCEDE[t] || 0;
        });
        ev.k = 'goal';
        ev.score = [this.sides[0].goals, this.sides[1].goals];
      } else if (outcome === 'saved' && gk) {
        od.rating[gk.p.id] += 0.08 + xg * 0.7;
        sd.rating[p.id] += 0.12;
      } else sd.rating[p.id] -= xg * 0.4 + (xg >= 0.35 ? 0.15 : 0); // a big chance missed costs more
      if (assister && outcome !== 'goal') sd.rating[assister.p.id] += 0.1;
      ev.text = howler
        ? `Howler! ${W.short(gk.p)} lets ${W.short(p)}'s shot slip through his hands.`
        : scrap
          ? `${W.short(p)}'s shot takes a wicked deflection and loops in!`
          : FM.Commentary.chance(ev, p, assister && assister.p, gk && gk.p, this);
      out.events.push(ev);

      if (this.live || this.o.track) {
        // build-up to the shot on the visual pitch
        const flagAt = cor && { x: 0.985, y: cor.flag < 0 ? 0.02 : 0.98 };
        if (cor && spTaker) {
          // a corner is a dead ball at the flag: the taker puts it down (the view), perhaps plays it short, then it is crossed
          if (shortWith)
            out.script.push({ k: 'pass', side, from: spTaker.i, to: shortWith.i, slow: true, flag: flagAt });
          out.script.push({
            k: 'cross',
            side,
            from: (shortWith || spTaker).i,
            to: shooter.i,
            fast: true,
            at: cor.del, // where it is delivered (the shooter is sent there)
            flag: shortWith ? null : flagAt,
            ctype: type,
            cor: cor.zone,
          });
        } else {
          if (assister && this.ball.slot !== assister.i)
            out.script.push({ k: 'pass', side, from: this.ball.slot, to: assister.i });
          if (assister)
            out.script.push({
              k: type === 'cross' ? 'cross' : 'pass',
              side,
              from: assister.i,
              to: shooter.i,
              fast: true,
              at: shotAt, // where the shooter takes it from (the view brings him there)
              ctype: type, // the match view sends the runner early for a through ball or a counter
              restart: fkc ? 'fkc' : undefined,
            });
          else if (this.ball.slot !== shooter.i && type !== 'penalty' && ev.sp !== 'fk')
            out.script.push({ k: 'pass', side, from: this.ball.slot, to: shooter.i });
        }
        // a penalty or a direct free kick is taken from a dead ball (the view puts it on the spot), not played in
        out.script.push({
          k: 'shot',
          side,
          from: shooter.i,
          outcome,
          xg,
          type,
          gk: gk && gk.i,
          big: ev.big,
          at: shotAt,
          dead: type === 'penalty' ? 'pen' : ev.sp === 'fk' ? 'fk' : null,
        });
        const sp = FM.Pos(sd, shooter.i, true, { x: 0.8, y: 0.5 });
        this.touch(sd, { x: Math.max(sp.x, 0.78), y: sp.y });
        if (outcome === 'goal') this.ball = { side: 1 - side, slot: this.kickoffSlot(od), x: 0.5, y: 0.5 };
        else if (outcome === 'saved' && gk) this.ball = { side: 1 - side, slot: gk.i, x: 0.03, y: 0.5 };
        else
          this.ball = {
            side: 1 - side,
            slot: gk ? gk.i : 0,
            x: 0.05,
            y: 0.5,
            restart: outcome === 'wide' && gk ? 'gk' : undefined, // (a shot wide: a goal kick)
          };
        if (outcome === 'goal') out.script.push({ k: 'kickoff', side: 1 - side, to: this.ball.slot });
      }
      this.looseBall(ev, shooter.i, op.gk, tl, out);
      return ev;
    }
    // A save that is not held, or a corner blocked in the crowd, can drop for a team-mate: a second shot from close in,
    // with no assist. Its goals are a rebound or a scramble.
    looseBall(first, fromSlot, keeping, tl, out) {
      const corner = first.sp === 'cor' || first.type === 'setpiece',
        live = first.outcome === 'saved' || (first.outcome === 'blocked' && corner);
      if (!live || first.type === 'penalty' || first.sp === 'fk' || Math.random() >= Match.SCRAP.loose) return null;
      const side = first.side,
        sd = this.sides[side],
        od = this.sides[1 - side];
      const on = this.onPitch(sd).filter(({ i }) => sd.slots[i].t !== 'GK' && i !== fromSlot);
      if (!on.length) return null;
      const who = U.wpick(on, ({ p, i }) => {
        const t = sd.slots[i].t;
        return (
          (t === 'CB' && corner ? 0.7 : { ST: 1, AM: 0.5, W: 0.45, WM: 0.3, CM: 0.25 }[t] || 0.1) *
          (p.attrs.positioning + p.attrs.finishing)
        );
      });
      const p = who.p,
        gk = this.onPitch(od).find(({ i }) => od.slots[i].t === 'GK'),
        xg = U.rand(0.2, 0.45),
        finF = 0.75 + ((p.attrs.finishing + p.attrs.composure) / 40) * 0.5,
        pGoal = U.clamp(xg * finF * (1.2 - (keeping / 20) * 0.4) * this.factor(sd, p), 0.05, 0.7),
        outcome = Math.random() < pGoal ? 'goal' : Math.random() < 0.4 ? 'saved' : 'wide',
        scrap = corner ? 'scramble' : 'rebound';
      sd.shots++;
      sd.xg += xg;
      if (outcome !== 'wide') sd.sot++;
      const ty = ((sd.types = sd.types || {})[first.type] = sd.types[first.type] || [0, 0, 0]);
      ty[0]++;
      ty[2] += xg;
      if (outcome === 'goal') ty[1]++;
      const at = { x: U.rand(0.92, 0.95), y: U.rand(0.42, 0.58) };
      const ps = sd.ps[p.id];
      if (ps) {
        ps.sh++;
        if (outcome !== 'wide') ps.sot++;
        ps.xg = (ps.xg || 0) + xg;
        ((sd.pshots = sd.pshots || {})[p.id] = sd.pshots[p.id] || []).push([
          Math.round(at.x * 100) / 100,
          Math.round(at.y * 100) / 100,
          Math.round(xg * 100) / 100,
          outcome === 'goal' ? 2 : outcome === 'saved' ? 1 : 0,
        ]);
      }
      const gps = gk && od.ps[gk.p.id];
      if (gps) {
        gps.xga += xg;
        if (outcome === 'saved') gps.sv++;
        if (outcome === 'goal') gps.ga++;
      }
      const ev = {
        k: outcome === 'goal' ? 'goal' : 'chance',
        side,
        type: first.type,
        xg,
        outcome,
        pid: p.id,
        min: first.min,
        m: first.m,
        mi: first.mi,
        big: true,
        scrap,
      };
      if (first.sp) ev.sp = first.sp;
      const n = W.short(p),
        lines = {
          goal: corner
            ? `Goalmouth scramble — ${n} forces it over the line!`
            : `Only parried — ${n} pounces on the rebound!`,
          saved: corner
            ? `Scramble in the box, ${n} is denied from point-blank range!`
            : `${n} follows up, saved again!`,
          wide: corner ? `${n} swings at a loose ball and it flies over.` : `${n} puts the rebound wide!`,
        };
      ev.text = lines[outcome];
      if (outcome === 'goal') {
        sd.goals++;
        sd.rating[p.id] += 1.1;
        this.onPitch(od).forEach(({ p: q, i }) => {
          od.rating[q.id] -= od.slots[i].t === 'GK' ? 0.2 : CONCEDE[od.slots[i].t] || 0;
        });
        ev.score = [this.sides[0].goals, this.sides[1].goals];
      } else if (outcome === 'saved' && gk) od.rating[gk.p.id] += 0.08 + xg * 0.7;
      out.events.push(ev);
      if (this.live || this.o.track) {
        this.shotLog.push({ side, pid: p.id, type: first.type, xg, outcome, m: tl.m, mi: first.mi, x: at.x, y: at.y });
        // (the first shot's kick-off, if any, is not there: it did not go in)
        out.script.push({
          k: 'shot',
          side,
          from: who.i,
          outcome,
          xg,
          type: first.type,
          gk: gk && gk.i,
          big: true,
          at,
          dead: null,
        });
        if (outcome === 'goal') {
          this.ball = { side: 1 - side, slot: this.kickoffSlot(od), x: 0.5, y: 0.5 };
          out.script.push({ k: 'kickoff', side: 1 - side, to: this.ball.slot });
        } else this.ball = { side: 1 - side, slot: gk ? gk.i : 0, x: 0.05, y: 0.5 };
      }
      return ev;
    }
    // Change to another tactic mid-match (your Plan B): style, pressing, width and roles at once, and the shape
    // too, the players on the pitch re-arranged into the new formation's slots by who fits each best
    switchTactic(sd, t) {
      const nt = JSON.parse(JSON.stringify(t));
      nt.lineup = null;
      if (nt.formation !== sd.tactic.formation) {
        const slots = D.FORMATIONS[nt.formation],
          players = sd.xi.filter(Boolean),
          xi = new Array(slots.length).fill(null);
        // Best natural fits first (a striker to the striker's slot), ability breaking ties; the keeper stays in
        // goal and a sent-off player fills a slot last
        const pairs = [];
        slots.forEach((s, i) =>
          players.forEach((p) => {
            if ((s.t === 'GK') !== (p.pos === 'GK')) return;
            const fit = sd.sentOff[p.id] ? -1 : W.fitAt(p, s.t, s, nt.roles[i]);
            pairs.push({ i, p, fit, eff: W.effAt(p, s.t, s, nt.roles[i]) });
          }),
        );
        pairs.sort((a, b) => b.fit - a.fit || b.eff - a.eff);
        const used = new Set();
        for (const x of pairs)
          if (!xi[x.i] && !used.has(x.p.id)) {
            xi[x.i] = x.p;
            used.add(x.p.id);
          }
        sd.xi = xi;
        sd.slots = slots;
      }
      sd.tactic = nt;
      sd.switched = true;
      sd.fitC = sd.roleC = sd.rfC = null;
    }
    // Change only the formation mid-match (the in-game tactics sheet): the players on the pitch are moved into it by who fits each slot best,
    // with a settling-in cost: the side is less familiar with the new shape for the rest of the match. Plan B stays available.
    changeFormation(sd, f) {
      if (!D.FORMATIONS[f] || f === sd.tactic.formation) return false;
      const was = sd.switched,
        fam = sd.tactic.fam ?? FM.S.user?.tactic?.fam ?? 60;
      this.switchTactic(sd, { ...sd.tactic, formation: f, roles: W.defaultRoles(f) });
      sd.tactic.roles = FM.bestRoles(sd.xi, sd.slots, W.defaultRoles(f));
      sd.tactic.fam = Math.min(fam, 45);
      sd.switched = was;
      sd.reshaped = (sd.reshaped || 0) + 1;
      return true;
    }
    kickoffSlot(sd) {
      const st =
        this.onPitch(sd).find(({ i }) => sd.slots[i].t === 'ST') ||
        this.onPitch(sd).find(({ i }) => sd.slots[i].t !== 'GK');
      return st ? st.i : 0;
    }

    discipline(tl, out) {
      this.sides.forEach((sd) => {
        const press = sd.tactic.press === 'High Press' ? 1.4 : sd.tactic.press === 'Low Block' ? 0.8 : 1;
        if (
          Math.random() <
          CAL.yellowRate *
            press *
            (this.derby ? 1.4 : this.heated ? 1.2 : 1) *
            (sd.hot || 1) *
            (sd.shoutExp ? sd.shoutExp.cards : 1) *
            (sd.user && sd.club.sim !== 'nation' ? FM.Staff.cardsK() : 1)
        ) {
          const on = this.onPitch(sd).filter(({ i }) => sd.slots[i].t !== 'GK');
          const o = U.wpick(
            on,
            ({ p, i }) =>
              (22 - p.hid.temp) *
              (DW[sd.slots[i].t] + 0.2) *
              (W.hasTrait(p, 'Temperamental') ? 2 : 1) *
              (W.hasTrait(p, 'Hatchet Man') ? 2 : 1) *
              (sd.yc[p.id] ? CAL.bookedCaution : 1),
          );
          if (!o) return;
          const p = o.p;
          if (sd.yc[p.id]) {
            sd.sentOff[p.id] = true;
            sd.rating[p.id] -= 1.2;
            sd.off[p.id] = tl.m;
            out.events.push({
              k: 'red',
              side: sd.idx,
              pid: p.id,
              min: tl.label,
              text: `Second yellow! ${W.short(p)} is sent off.`,
              big: true,
            });
          } else {
            sd.yc[p.id] = 1;
            sd.rating[p.id] -= 0.3;
            // Why he was booked, with a little context: time-wasting only when protecting a lead late on
            const op = this.sides[1 - sd.idx],
              lead = sd.goals - op.goals;
            const why = U.pick([
              'for a late challenge',
              'for a cynical foul to stop a counter',
              'for pulling back his man',
              'for a reckless tackle',
              ...(tl.m >= 70 && lead > 0 ? ['for time-wasting', 'for taking too long over a throw-in'] : []),
              ...(lead < 0 ? ['for dissent'] : []),
            ]);
            out.events.push({
              k: 'yellow',
              side: sd.idx,
              pid: p.id,
              min: tl.label,
              text: `${W.short(p)} booked ${why}.`,
            });
          }
        } else if (Math.random() < CAL.redRate) {
          const on = this.onPitch(sd).filter(({ i }) => sd.slots[i].t !== 'GK');
          const o = U.pick(on);
          if (!o) return;
          sd.sentOff[o.p.id] = true;
          sd.rating[o.p.id] -= 1.5;
          sd.off[o.p.id] = tl.m;
          out.events.push({
            k: 'red',
            side: sd.idx,
            pid: o.p.id,
            min: tl.label,
            text: `Straight red! ${W.short(o.p)} sees red for a reckless lunge.`,
            big: true,
          });
        }
      });
    }

    fatigue(tl, out) {
      this.sides.forEach((sd) => {
        // late on, after pressing on a short week, the legs have gone: the match says so once
        if (sd.shortWeek && !sd.tiredNote && sd.tactic.press === 'High Press' && tl.m >= 62) {
          const on = this.onPitch(sd).filter(({ i }) => sd.slots[i].t !== 'GK');
          if (on.length && U.avg(on, ({ p }) => sd.st[p.id]) < 62) {
            sd.tiredNote = true;
            out.events.push({
              k: 'tired',
              side: sd.idx,
              min: tl.label,
              text: `The press is costing ${sd.club.name}: heavy legs and loose passes after a short week.`,
            });
          }
        }
        const pf =
          { 'High Press': 1.35, 'Mid Block': 1, 'Low Block': 0.82 }[sd.tactic.press] *
          (sd.shortWeek && sd.tactic.press === 'High Press' ? CAL.pressShort : 1) * // pressing again after a short week
          (this.weather[0] === 'Hot' ? CAL.heat : 1) * // the heat drains legs
          (sd.warm === 'intense' ? 1.07 : sd.warm === 'light' ? 0.94 : 1); // and so does an intense warm-up
        const rfs = (sd.rfC = sd.rfC || []);
        for (const { p, i } of this.onPitch(sd)) {
          const t = sd.slots[i].t;
          // how hard the slot and its role run: wide and central midfielders more, pressing roles more still
          const rf =
            rfs[i] ??
            (rfs[i] =
              (t === 'GK' ? 0.25 : t === 'WB' || t === 'FB' || t === 'CM' || t === 'WM' ? 1.1 : 1) *
              (1 + (this.roleAt(sd, i).press || 0) * 2));
          sd.st[p.id] = Math.max(
            0,
            sd.st[p.id] - 0.42 * (1.35 - (p.attrs.stamina / 20) * 0.7) * pf * rf * (W.hasTrait(p, 'Engine') ? 0.75 : 1),
          );
          if (!sd.injured[p.id] && Math.random() < FM.Injury.matchChance(p, sd.st[p.id])) {
            sd.injured[p.id] = tl.m;
            // (what the injury is is decided here, once: the words of the event, the player's layoff and the medical report are the same
            // injury, and it is given to the physios when the match ends: FM.Injury.hurt, type)
            const ij = FM.Injury.pick(p, 'match');
            (sd.injType = sd.injType || {})[p.id] = ij.name;
            out.events.push({
              k: 'injury',
              side: sd.idx,
              pid: p.id,
              min: tl.label,
              text: `${W.short(p)} ${FM.Injury.matchWords(ij)}`,
              big: true,
            });
            if (!sd.user) this.makeSub(sd, i, null, tl, out);
          }
        }
      });
    }

    // ---------- Shouts: a call from the touchline ----------
    // A shout moves the side for a few minutes (att, mid, def and cards, put back when it ends) and may say something to the
    // players. How well it lands depends on the captain's leadership and the squad's mood, and a manager who shouts all the
    // time is tuned out. One at a time, with a pause between.
    shout(sd, kind) {
      const sh = Match.SHOUTS[kind];
      if (!sh) return { ok: false, msg: 'No such shout.' };
      if (this.finished) return { ok: false, msg: 'The match is over.' };
      const min = this.minute;
      if (sd.shoutNext != null && min < sd.shoutNext)
        return { ok: false, msg: `Give the last one a chance: ${sd.shoutNext - min} min.` };
      this.shoutEnd(sd); // (a new call replaces the old one)
      const on = this.onPitch(sd).map(({ p }) => p);
      const capt = sd.capt && FM.S.players[sd.capt];
      const mood = on.length ? U.avg(on, (p) => p.morale) : 60;
      sd.shoutLog = (sd.shoutLog || []).filter((m) => min - m < 25).concat([min]);
      let eff = U.clamp(0.8 + ((capt ? capt.hid.lead : 10) - 10) / 40 + (mood - 60) / 200, 0.5, 1.25);
      if (sd.shoutLog.length > 3) eff *= 0.6; // too many: nobody listens
      const heard = Math.random() < 0.88 ? 1 : 0; // now and then it just does not land
      eff *= heard;
      const d = { att: 0, mid: 0, def: 0 };
      for (const k of ['att', 'mid', 'def']) {
        const v = sh[k] || 0;
        // a bad effect is felt whole; a good one only as far as the players take it in
        d[k] = v > 0 ? v * eff : v * (0.5 + eff / 2);
        sd.mods[k] += d[k];
      }
      sd.shoutExp = { kind, until: min + sh.dur, d, cards: sh.cards || 1, rate: sh.rate || 1 };
      sd.shoutNext = min + 4;
      if (sh.conf) sd.conf = U.clamp(sd.conf + sh.conf * eff, -1, 1);
      if (sh.morale) on.forEach((p) => (p.morale = U.clamp(p.morale + sh.morale * eff, 0, 100)));
      const note = !heard
        ? 'It falls flat: the players did not seem to hear it.'
        : eff >= 1
          ? 'The players respond at once.'
          : eff >= 0.75
            ? 'The players take it on board.'
            : 'A muted response.';
      return { ok: true, msg: `${sh.say} ${note}`, eff, heard: !!heard };
    }
    shoutEnd(sd) {
      const e = sd.shoutExp;
      if (!e) return;
      for (const k of ['att', 'mid', 'def']) sd.mods[k] -= e.d[k];
      sd.shoutExp = null;
    }
    shoutTick(sd) {
      if (sd.shoutExp && this.minute >= sd.shoutExp.until) this.shoutEnd(sd);
    }
    // The assistant's call on a tactical moment (FM.Prompts): the staff's recommended option, which comes first;
    // a substitution it calls for is made with the best fit on the bench
    assistantDecides(tl) {
      const sd = this.sides.find((s) => s.user);
      if (!sd) return;
      const pr = FM.Prompts.check(this);
      const o = pr && pr.options && pr.options[0];
      if (!o) return;
      if (o.sub != null) {
        if (o.sub >= 0 && sd.subsLeft) this.makeSub(sd, o.sub, null, tl);
      } else if (o.apply) o.apply();
    }
    // Half-time: the assistant reads the score — praise when winning, demand more when losing, tweaks when level
    assistantTalk() {
      const sd = this.sides.find((s) => s.user);
      if (!sd) return;
      const pr = FM.Prompts.halftime(this),
        diff = sd.goals - this.sides[1 - sd.idx].goals;
      const pick = (label) => pr.options.find((x) => x.label === label);
      const o =
        (diff > 0 ? pick('Praise them') : diff < 0 ? pick('Demand more') : pick('Tactical tweaks')) || pr.options[0];
      if (o && o.apply) o.apply();
    }
    // The computer's manager reads the score late on and changes the side's shape: a lead of a goal after 70' (two after 60') is
    // protected with a low block and a defender-minded change, a deficit is chased with a high press, direct play and an attacking
    // change. The shape changes too: a back five to hold a lead, a second striker to chase one. It is said in the commentary,
    // and undone if the score swings back.
    aiShape(sd, tl) {
      if (![60, 70, 78, 85].includes(tl.m)) return;
      const op = this.sides[1 - sd.idx],
        diff = sd.goals - op.goals;
      const want =
        (diff >= 2 && tl.m >= 60) || (diff === 1 && tl.m >= 70) ? 'protect' : diff <= -1 && tl.m >= 70 ? 'chase' : null;
      if ((sd.aiMode && sd.aiMode.mode) === want) return;
      const cur = sd.aiMode;
      if (cur) {
        // back to how they started
        if (cur.from) {
          const was = sd.switched;
          this.switchTactic(sd, cur.from);
          sd.switched = was;
        }
        sd.tactic.press = cur.press;
        sd.tactic.buildup = cur.buildup;
        sd.mods.att -= cur.att;
        sd.mods.def -= cur.def;
        sd.aiMode = null;
      }
      if (!want) return;
      const saved = { mode: want, press: sd.tactic.press, buildup: sd.tactic.buildup };
      // (a side already set up that way, five at the back or two up front, keeps its shape; so does yours, in an instant
      // result: your formation is your choice)
      const now = sd.slots || [],
        shape =
          want === 'protect'
            ? !String(sd.tactic.formation).startsWith('5') && '5-4-1'
            : now.filter((x) => x.t === 'ST').length < 2 && '4-4-2';
      if (shape && now.length && !sd.user) {
        const from = sd.tactic;
        if (this.changeFormation(sd, shape)) saved.from = from;
      }
      if (want === 'protect') {
        sd.tactic.press = 'Low Block';
        Object.assign(saved, { att: -0.03, def: 0.04 });
      } else {
        sd.tactic.press = 'High Press';
        sd.tactic.buildup = 'Direct';
        Object.assign(saved, { att: 0.05, def: -0.04 });
      }
      sd.mods.att += saved.att;
      sd.mods.def += saved.def;
      sd.aiMode = saved;
      sd.fitC = sd.roleC = sd.rfC = null;
      const name = (sd.club && sd.club.name) || 'They';
      this.events.push({
        k: 'note',
        side: sd.idx,
        min: tl.label,
        text:
          want === 'protect'
            ? saved.from
              ? `${name} go to a back five and sit deeper to protect the lead.`
              : `${name} sit deeper to protect the lead.`
            : saved.from
              ? `${name} put a second striker on and go direct, chasing the game.`
              : `${name} push men forward and go direct, chasing the game.`,
      });
      // a fresh pair of legs of the right kind: a forward on when chasing, the best defensive-minded player when protecting
      if (!sd.subsLeft || !sd.subWindows) return;
      const wantPos = want === 'chase' ? ['ST', 'W', 'AM'] : ['CB', 'FB', 'WB', 'DM'];
      const slots = this.onPitch(sd)
        .filter(
          ({ p, i }) =>
            sd.slots[i].t !== 'GK' && (want === 'chase' ? !wantPos.includes(p.pos) : ['ST', 'W', 'AM'].includes(p.pos)),
        )
        .sort((a, b) => sd.st[a.p.id] - sd.st[b.p.id]);
      for (const { i } of slots) {
        const t = sd.slots[i].t;
        const cands = sd.bench
          .filter((b) => !Object.hasOwn(sd.on, b.id) && b.pos !== 'GK' && wantPos.includes(b.pos))
          .sort((x, y) => W.effAt(y, t) - W.effAt(x, t));
        const out = sd.xi[i];
        if (cands[0] && W.effAt(cands[0], t) >= W.effAt(out, t) - 4) {
          sd.subWindows--;
          this.makeSub(sd, i, cands[0].id, tl);
          break;
        }
      }
    }

    aiSubs(sd, tl) {
      if (!sd.subsLeft || !sd.subWindows) return;
      if (![60, 68, 76, 84].includes(tl.m)) return;
      const tired = this.onPitch(sd)
        .filter(({ p, i }) => sd.slots[i].t !== 'GK' && sd.st[p.id] < 66)
        .sort((a, b) => sd.st[a.p.id] - sd.st[b.p.id])
        .slice(0, 2);
      if (!tired.length) return;
      sd.subWindows--;
      tired.forEach(({ i }) => this.makeSub(sd, i, null, tl));
    }

    // Replace slot i with bench player (best fit if pid null). Returns the event.
    // batch: the minute's event list, so a substitution is logged after whatever caused it that minute
    makeSub(sd, i, inPid, tl, batch) {
      if (!sd.subsLeft) return null;
      const out = sd.xi[i];
      const t = sd.slots[i].t;
      // (a league that asks for a minimum of young or homegrown players on the pitch at all times: a change may not take it below)
      const mins = FM.Reg.pitchMins(sd.club);
      const keeps = (c) => {
        if (!mins.length) return true;
        const on = this.onPitch(sd).map((x) => x.p);
        return mins.every(({ f, min }) => {
          const now = on.filter(f).length,
            after = now - (out && f(out) ? 1 : 0) + (f(c) ? 1 : 0);
          return after >= min || after >= now;
        });
      };
      let cands = sd.bench.filter((p) => !Object.hasOwn(sd.on, p.id) && (t === 'GK') === (p.pos === 'GK') && keeps(p));
      // (a bench without a keeper: an outfield player takes the gloves when the keeper has to go off)
      if (t === 'GK' && !cands.length) cands = sd.bench.filter((p) => !Object.hasOwn(sd.on, p.id) && keeps(p));
      const pIn = inPid
        ? sd.bench.find((p) => p.id === inPid && keeps(p))
        : cands.sort((a, b) => W.effAt(b, t) - W.effAt(a, t))[0];
      if (!pIn || Object.hasOwn(sd.on, pIn.id)) return null;
      const m = tl ? tl.m : this.minute;
      sd.xi[i] = pIn;
      sd.fitC = null;
      sd.subsLeft--;
      sd.st[pIn.id] = pIn.fitness;
      sd.rating[pIn.id] = 6.3;
      sd.on[pIn.id] = m;
      sd.ps[pIn.id] = { pass: 0, kp: 0, sh: 0, sot: 0, tk: 0, ic: 0, tch: 0, sv: 0, ga: 0, xga: 0 };
      if (out) sd.off[out.id] = m;
      const ev = {
        k: 'sub',
        side: sd.idx,
        pid: pIn.id,
        out: out && out.id,
        min: tl ? tl.label : this.clock,
        text: `${W.short(pIn)} replaces ${out ? W.short(out) : '—'}.`,
      };
      sd.subsMade.push(ev);
      (batch ? batch.events : this.events).push(ev);
      return ev;
    }

    shootout(out, min = "120'") {
      const kick = (sd) => {
        const on = this.onPitch(sd),
          first = FM.Matchday.taker(sd, 'pen', on);
        const takers = on.sort(
          (a, b) => b.p.attrs.finishing + b.p.attrs.composure - (a.p.attrs.finishing + a.p.attrs.composure),
        );
        return first ? [first, ...takers.filter((o) => o !== first)] : takers;
      };
      const tk = [kick(this.sides[0]), kick(this.sides[1])];
      const sc = [0, 0],
        log = [[], []];
      let r = 0;
      while (true) {
        for (let s = 0; s < 2; s++) {
          const t = tk[s][r % tk[s].length].p;
          const ok = Math.random() < 0.62 + (t.attrs.composure + t.attrs.finishing) / 200;
          if (ok) sc[s]++;
          log[s].push(ok);
        }
        r++;
        if (r >= 5 && sc[0] !== sc[1]) break;
        if (r < 5) {
          const left = 5 - r;
          if (sc[0] > sc[1] + left || sc[1] > sc[0] + left) break;
        }
        if (r > 15) {
          sc[Math.random() < 0.5 ? 0 : 1]++;
          break;
        }
      }
      this.pens = sc;
      this.penLog = log;
      out.events.push({ k: 'pens', text: `Penalties: ${sc[0]}–${sc[1]}`, min, big: true });
    }

    // Is the tie still level? Single matches compare goals; second legs compare the aggregate (then away goals if in use)
    tied() {
      const [H, A] = this.sides;
      if (!this.agg) return H.goals === A.goals;
      const aggH = this.agg[0] + H.goals,
        aggA = this.agg[1] + A.goals;
      if (aggH !== aggA) return false;
      return !this.awayGoals || this.agg[0] === A.goals; // leg-2 home side's away goals came in leg 1
    }
    // Which side won the tie (knockouts only): 0 home, 1 away
    tieWinner() {
      const [H, A] = this.sides;
      if (this.pens) return this.pens[0] > this.pens[1] ? 0 : 1;
      if (!this.agg) return H.goals === A.goals ? null : H.goals > A.goals ? 0 : 1;
      const aggH = this.agg[0] + H.goals,
        aggA = this.agg[1] + A.goals;
      if (aggH !== aggA) return aggH > aggA ? 0 : 1;
      if (this.awayGoals && this.agg[0] !== A.goals) return this.agg[0] > A.goals ? 0 : 1;
      return null;
    }

    finish() {
      if (this.finished) return;
      this.finished = true;
      const [H, A] = this.sides;
      const endM = this.timeline.some((t) => t.half === 3) ? 120 : 90;
      const hw = H.goals > A.goals || (this.pens && this.pens[0] > this.pens[1]);
      const aw = A.goals > H.goals || (this.pens && this.pens[1] > this.pens[0]);
      // (a player hurt in the match who was not replaced is said to have played on: it is in the match report, as when he is subbed)
      this.sides.forEach((sd) => {
        for (const pid in sd.injured || {}) {
          if (sd.off[pid] != null || sd.on[pid] == null) continue;
          const p = FM.S.players[pid];
          if (p)
            this.events.push({
              k: 'note',
              side: sd.idx,
              pid,
              min: `${endM}'`,
              text: `${W.short(p)} played on after his knock and finished the game; the physios will look at him.`,
            });
        }
      });
      this.sides.forEach((sd, k) => {
        const won = k ? aw : hw,
          lost = k ? hw : aw;
        const conceded = this.sides[1 - k].goals,
          poss = this.result().poss;
        for (const pid in sd.on) {
          const p = FM.S.players[pid];
          const mins = (sd.off[pid] ?? endM) - sd.on[pid];
          sd.mins[pid] = Math.max(1, mins);
          const margin = Math.abs(sd.goals - this.sides[1 - k].goals);
          let r =
            sd.rating[pid] + (won ? 0.25 + 0.05 * Math.min(3, margin) : lost ? -0.15 - 0.05 * Math.min(3, margin) : 0);
          // on the ball: passes he would have played, from the team's possession, his position and minutes
          const si = sd.xi.findIndex((q) => q && q.id === pid),
            slotT = si >= 0 ? sd.slots[si].t : p.pos;
          r +=
            poss[k] *
            0.28 *
            (PASS_SHARE[slotT] ?? 1) *
            (Math.min(90, mins) / 90) *
            (0.7 + p.attrs.passing / 40) *
            0.012;
          const slotI = sd.xi.findIndex((q) => q && q.id === pid);
          const t = slotI >= 0 ? sd.slots[slotI].t : p.pos;
          if (conceded === 0 && mins > 60) r += CLEAN[t] || 0;
          r += U.gauss(0, 0.25 * (1.3 - p.hid.cons / 20) * (W.hasTrait(p, 'Consistent') ? 0.5 : 1));
          // a short cameo says little: it stays near an average mark
          if (mins < 25) r = 6.5 + (r - 6.5) * (mins / 25);
          sd.rating[pid] = Math.round(U.clamp(r, 3, 10) * 10) / 10;
        }
      });
      let motm = null,
        best = 0;
      this.sides.forEach((sd) => {
        for (const pid in sd.rating)
          if (sd.mins[pid] >= 30 && sd.rating[pid] > best) {
            best = sd.rating[pid];
            motm = pid;
          }
      });
      this.motm = motm;
    }

    // Full-match passing as the TV graphics would show it. The engine only simulates the passes that matter
    // (passCount, ~150 a side); a real side makes 350–650, so the total is read from possession and build-up style,
    // with small match-to-match variation from the simulated count, and accuracy from possession, style and passing.
    passStats(k) {
      const sd = this.sides[k],
        poss = this.result().poss[k],
        T = sd.tactic;
      const style = { Possession: 1.15, Short: 1.05, Direct: 0.85, Counter: 0.8, 'Wing Play': 0.95 }[T.buildup] || 1;
      // ~500 at 50% possession, ~700 at 72%, ~300 at 28%; style nudges it, the simulated count adds ±5%
      const total = Math.round((150 + 7 * poss) * Math.sqrt(style) * (0.95 + (sd.passCount % 11) / 100));
      const xi = sd.xi.filter(Boolean),
        passing = xi.length ? xi.reduce((s, p) => s + p.attrs.passing, 0) / xi.length : 12;
      const wet = { Rain: -3, Snow: -5 }[this.weather[0]] || 0; // a wet or heavy pitch costs accuracy
      // (real accuracy: 82.8% in the Wyscout leagues and tournaments, 84% at the 2022 World Cup (PFF: 88% unpressured, 76% under pressure))
      const acc = Math.round(U.clamp(82 + (poss - 50) * 0.35 + (style - 1) * 20 + (passing - 12) * 1.4 + wet, 62, 92));
      return { total, acc };
    }
    result() {
      const [H, A] = this.sides;
      const tot = (H.possAcc || 1) + (A.possAcc || 1);
      return {
        hg: H.goals,
        ag: A.goals,
        pens: this.pens,
        xg: [H.xg, A.xg].map((v) => Math.round(v * 100) / 100),
        poss: [Math.round((100 * (H.possAcc || 1)) / tot), Math.round((100 * (A.possAcc || 1)) / tot)],
        shots: [H.shots, A.shots],
        sot: [H.sot, A.sot],
        motm: this.motm,
        weather: this.weather[0],
        goals: this.events
          .filter((e) => e.k === 'goal')
          .map((e) => ({
            side: e.side,
            pid: e.pid,
            ast: e.noAst ? undefined : e.ast,
            min: e.min,
            pen: e.type === 'penalty',
            type: e.type,
            ...(e.moves >= 9 ? { moves: e.moves } : {}),
          })),
        cards: this.events
          .filter((e) => e.k === 'yellow' || e.k === 'red')
          .map((e) => ({ side: e.side, pid: e.pid, k: e.k, min: e.min })),
        ...(this.knockout ? { win: this.tieWinner() } : {}),
        ...(this.agg ? { agg: [this.agg[0] + H.goals, this.agg[1] + A.goals] } : {}),
      };
    }
  }
  FM.Match = Match;
  // How each build-up moves the ball in the matches drawn on the pitch: passes per spell (n), how sharply distance
  // cuts a pass's chance (reach: high = short passes), how much forward passes are favoured (prog) and backward
  // ones allowed (back), the keeper's part in it (gk), a lean to the flanks (wide) and the tempo (fast / slow)
  // How a club defends corners when it has not been told: from its name, so it is the same every match ('zonal', 'man' or '' for a mix)
  // Minutes added at the end of a half, from what stopped play in it: celebrations, cards, injuries and substitutions.
  // A quiet first half gets one or two, a busy second half can run past eight. (r: 0 to 1, the referee's own feel)
  Match.stoppage = function (half, n, r = Math.random()) {
    const raw =
      (half === 1 ? 0.8 : 1.8) + n.goals * 0.5 + n.red * 1.5 + n.injury * 1.5 + n.yellow * 0.2 + n.sub * 0.2 + r - 0.5;
    return U.clamp(Math.round(raw), 1, 10);
  };
  // "an 11-pass move": the article goes by how the number is said (moves run well short of 80)
  // Scrappy goals: how often a blocked shot deflects in, how often a save or a blocked corner leaves a loose ball, and how
  // much less often a clean shot scores so that the goals in a match stay where they were
  Match.SCRAP = { deflect: 0.022, loose: 0.08, clean: 0.9 };
  Match.passMove = (n) => `${[8, 11, 18].includes(n) ? 'an' : 'a'} ${n}-pass move`;
  // The sampled corners of one delivery (zone z of FM.D.SETPIECES), with their own average
  Match.cornerRows = (S, z) => {
    const c = (S.byZone = S.byZone || []);
    if (c[z] === undefined) {
      const rows = S.rows.filter((r) => r[6] === z);
      c[z] = rows.length ? { rows, mean: rows.reduce((a, r) => a + r[4], 0) / rows.length } : null;
    }
    return c[z];
  };
  // What a corner routine is worth against the way the other side defends them. Man-to-man is pulled apart at the posts
  // and copes in the middle; a zone holds the box and gives up the short one (that is in the zonal rule itself). Against a
  // side that mixes the two, nothing has an edge
  Match.cornerEdge = (routine, spDef) =>
    spDef === 'man' && routine ? { near: 1.07, far: 1.07, centre: 0.96, short: 0.96 }[routine] || 1 : 1;
  Match.cornerHabit = (club) => {
    if (club.tactic && club.tactic.spDef) return club.tactic.spDef;
    const h = [...String(club.id)].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 10;
    return h < 3 ? 'zonal' : h < 5 ? 'man' : '';
  };
  Match.PASSING = {
    Short: { n: [3, 6], reach: 6, prog: 1.2, back: 0.35, gk: 1 },
    Possession: { n: [4, 8], reach: 6.5, prog: 0.7, back: 0.55, gk: 0.7, slow: true },
    Direct: { n: [1, 3], reach: 1.3, prog: 3.5, back: 0.05, gk: 0, fast: true },
    Counter: { n: [2, 4], reach: 3, prog: 2.5, back: 0.15, gk: 0 },
    'Wing Play': { n: [2, 5], reach: 4, prog: 1.5, back: 0.2, gk: 0.1, wide: 1 },
  };
  // Build-up styles: [attack, midfield, defence, chance rate, chance quality]
  // The shouts: what each does to the side for `dur` minutes (att / mid / def, as with the manager's tactics), the sending-off
  // risk (cards), the chance-creation rate, and a one-off lift to confidence and morale
  Match.SHOUTS = {
    push: {
      label: 'Push up',
      icon: 'arrowUp',
      att: 0.05,
      mid: 0.01,
      def: -0.05,
      dur: 8,
      say: '"Push up, find the winner!"',
      tip: 'More attack, more gaps behind',
    },
    hold: {
      label: 'Hold shape',
      icon: 'wall',
      att: -0.04,
      def: 0.05,
      dur: 8,
      say: '"Hold your shape, stay compact!"',
      tip: 'Tighter at the back, less going forward',
    },
    tackle: {
      label: 'Get stuck in',
      icon: 'fist',
      mid: 0.03,
      att: 0.01,
      cards: 1.6,
      dur: 8,
      say: '"Get stuck in, win the second balls!"',
      tip: 'Win it back, but more cards',
    },
    calm: {
      label: 'Calm down',
      icon: 'smile',
      cards: 0.4,
      mid: 0.01,
      dur: 8,
      conf: 0.1,
      say: '"Calm down, keep your heads."',
      tip: 'Fewer cards, steadier',
    },
    focus: {
      label: 'Concentrate',
      icon: 'target',
      def: 0.04,
      mid: 0.02,
      dur: 10,
      say: '"Concentrate, every ball!"',
      tip: 'Sharper at the back and in midfield',
    },
    cheer: {
      label: 'Encourage',
      icon: 'clap',
      conf: 0.3,
      morale: 2,
      att: 0.01,
      dur: 6,
      say: '"Well done, keep going, we are with you!"',
      tip: 'Lifts confidence and morale',
    },
    slow: {
      label: 'Slow it down',
      icon: 'hourglass',
      att: -0.03,
      mid: 0.02,
      rate: 0.88,
      dur: 8,
      say: '"Slow it down, keep the ball."',
      tip: 'Fewer chances for both sides',
    },
  };
  Match.BUILDUP = {
    Short: [1, 1.04, 1, 1, 1.05],
    Direct: [1.02, 0.95, 1, 1.08, 0.92],
    Counter: [1, 0.93, 1.04, 0.95, 1.05],
    Possession: [0.99, 1.1, 1.01, 0.9, 1.06],
    'Wing Play': [1.01, 0.97, 1, 1.04, 0.96],
  };
  // How much the home side's advantage counts (1 = the usual): a happy crowd and a big stadium make it bigger, a
  // derby's atmosphere and a long trip for the visitors (another country) too; a fed-up crowd, a small ground less
  Match.homeFactor = function (h, a, derby) {
    if (!h || h.sim === 'nation') return 1;
    const mood = h.fanMood ?? 60,
      cap = (h.stadium && h.stadium.cap) || 25000;
    const f =
      1 +
      (0.3 * (mood - 60)) / 40 +
      U.clamp(0.12 * Math.log2(cap / 25000), -0.2, 0.2) +
      (derby ? 0.15 : 0) +
      (a && a.nat !== h.nat ? 0.15 : 0);
    return U.clamp(f, 0.5, 1.6);
  };
  // Aggregate / away-goal options for a fixture that is the second leg of a tie
  // Options a fixture carries into its match: the weather forecast (Match.forecast) and, for a second leg, the
  // first leg's score
  Match.tieOpts = function (fx) {
    const o = fx.wx ? { weather: D.WEATHER.find((w) => w[0] === fx.wx) } : {};
    if (FM.Cups.noExtraTime(fx)) o.noET = true; // (a round that goes straight to penalties)
    if (FM.Cups.replayDraw(fx)) o.replayDraw = true;
    if (fx.rotate) o.rotate = true; // a county cup tie: the big clubs field a reserve side
    if (!fx.first) return o;
    const f1 = FM.Cups.findFixture(fx.first);
    if (!f1 || !f1.res) return o;
    // leg 1 was played with the sides reversed
    return { ...o, agg: [f1.res.ag, f1.res.hg], awayGoals: !!W.rule(fx.comp, 'awayGoals') }; // (off unless the competition's rules turn it on)
  };
  // The forecast for a fixture, fixed once you've seen it (your pre-match screen) so the match is played in it
  Match.forecast = function (fx) {
    if (!fx.wx) fx.wx = W.weatherFor(FM.clubOf(fx.h))[0];
    return D.WEATHER.find((w) => w[0] === fx.wx);
  };
  // What the weather does, in a few words (pre-match screen)
  Match.WEATHER_NOTE = {
    Rain: 'short passing suffers and keepers fumble more',
    Snow: 'a heavy pitch: fewer chances',
    Hot: 'legs tire faster, pressing costs more',
  };

  // ---------------- Commentary ----------------
  FM.Commentary = {
    chance(ev, p, a, gk, m) {
      const n = W.short(p),
        an = a && W.short(a),
        gn = gk ? W.short(gk) : 'the keeper';
      const T = {
        through: {
          goal: [
            `${an} threads it through — ${n} slots it past ${gn}!`,
            `${n} races onto ${an}'s pass and finishes coolly!`,
          ],
          saved: [`${n} is clean through… ${gn} spreads himself and saves!`],
          wide: [`${n} through on goal but drags it wide!`],
          blocked: [`${n} gets in behind but the shot is blocked!`],
        },
        cross: {
          goal: [`${an} whips it in — ${n} rises and heads home!`, `Glorious delivery from ${an}, ${n} nods it in!`],
          saved: [`${n} meets ${an}'s cross, ${gn} tips it over!`],
          wide: [`${n} glances ${an}'s cross just wide.`],
          blocked: [`${an}'s cross is cleared under pressure.`],
        },
        cutback: {
          goal: [`${an} cuts it back and ${n} sweeps it into the corner!`],
          saved: [`${an} pulls it back, ${n} forces a sharp save!`],
          wide: [`${n} scuffs the cutback wide.`],
          blocked: [`${n}'s effort from the cutback is blocked on the line!`],
        },
        longshot: {
          goal: [
            `WHAT A HIT! ${n} lets fly from 25 yards — top corner!`,
            `${n} tries his luck from distance… and it flies in!`,
          ],
          saved: [`${n} lets fly from range, ${gn} holds on.`],
          wide: [`${n} shoots from distance — well over.`],
          blocked: [`${n}'s long-range effort deflects off a defender.`],
        },
        counter: {
          goal: [`Lightning counter! ${an} to ${n}, and it's in!`, `They break at speed — ${n} finishes the move!`],
          saved: [`Rapid break, ${n} shoots — ${U.plural(gn, 'save')}!`],
          wide: [`${n} fluffs the counter-attack chance.`],
          blocked: [`The counter is snuffed out by a last-ditch block.`],
        },
        setpiece: {
          goal: [`From the set-piece — ${n} bundles it home!`, `${an}'s free-kick is flicked in by ${n}!`],
          saved: [`${n} gets a header on the corner, ${gn} claws it away.`],
          wide: [`Corner comes to ${n}, header goes wide.`],
          blocked: [`Set-piece cleared at the near post.`],
        },
        // a penalty says it was one, and who won it: on the pitch it is taken from the spot
        penalty: {
          goal: [
            `Penalty to ${m.sides[ev.side].club.name}! ${n} steps up and sends ${gn} the wrong way.`,
            `${n} is brought down in the box — and converts the penalty himself!`,
          ],
          saved: [`Penalty to ${m.sides[ev.side].club.name}… saved! ${gn} guesses right and denies ${n}!`],
          wide: [`Penalty to ${m.sides[ev.side].club.name}, but ${n} blazes it over!`],
          blocked: [`Penalty to ${m.sides[ev.side].club.name}… ${n} hits the post!`],
        },
      };
      if (ev.sp === 'fk') {
        const F = {
          goal: [
            `${n} steps up… and curls the free kick into the top corner!`,
            `Free kick — ${n} bends it over the wall and in!`,
          ],
          saved: [`${n}'s free kick is heading in — ${gn} tips it round the post!`],
          wide: [`${n} goes for goal from the free kick — just over the bar.`],
          blocked: [`${n}'s free kick smacks into the wall.`],
        };
        return U.pick(F[ev.outcome]);
      }
      if (ev.sp === 'cor' && a) {
        const where = {
          short: 'after a short corner',
          near: 'at the near post',
          centre: 'in the middle of the six-yard box',
          far: 'at the far post',
          edge: 'on the edge of the box',
        }[ev.zone];
        const K = {
          goal: [
            `${an}'s corner is met by ${n}${where ? ' ' + where : ''} — it's in!`,
            `${an} swings in the corner and ${n} powers it home${where ? ' ' + where : ''}!`,
          ],
          saved: [`${an}'s corner, ${n} gets there${where ? ' ' + where : ''} — ${U.plural(gn, 'save')}!`],
          wide: [`${an}'s corner finds ${n}${where ? ' ' + where : ''}, just wide.`],
          blocked: [`${an}'s corner is cleared${ev.zone === 'near' ? ' at the near post' : ''}.`],
        };
        return U.pick(K[ev.outcome]);
      }
      const line = U.pick(T[ev.type][ev.outcome]);
      // now and then a goal by a player the fans have a nickname for says so (the same names as on his profile)
      const nick = ev.outcome === 'goal' && W.nickname ? W.nickname(p) : '';
      const tail = nick && Math.random() < 0.15 ? ` ${nick}, as the fans call him.` : '';
      return (ev.moves >= 9 ? `${Match.passMove(ev.moves).replace(/^a/, 'A')} ends it. ${line}` : line) + tail;
    },
  };

  // ---------------- Tactical prompts (live user match) ----------------
  const quoteOf = (who, text) => ({ who: `${who.fn} ${who.ln}`, role: who.role, text });
  FM.Prompts = {
    check(m) {
      const sd = m.sides.find((s) => s.user);
      if (!sd || m.finished) return null;
      const op = m.sides[1 - sd.idx];
      const used = (m.promptsUsed = m.promptsUsed || {});
      const min = m.minute,
        diff = sd.goals - op.goals;
      const asst = FM.Staff.get('assistant'),
        anl = FM.Staff.get('analyst');
      const sign = sd.idx === 0 ? 1 : -1;
      const last = m.momentum.slice(-6);
      const quote = quoteOf;
      const mk = (id, o) => {
        used[id] = min;
        return { id, ...o };
      };
      const since = (id, n) => used[id] === undefined || min - used[id] >= n;

      const injured = m.onPitch(sd).find(({ p }) => sd.injured[p.id] && !used['inj' + p.id]);
      if (injured) {
        used['inj' + injured.p.id] = min;
        return mk('injury', {
          icon: 'medical',
          title: `${W.short(injured.p)} is injured`,
          body: "The physio signals he can't continue at full speed.",
          quote: quote(FM.Staff.get('physio'), 'Take him off. Playing on risks a longer layoff.'),
          options: [
            { label: 'Substitute him', sub: injured.i, apply: () => 'Choose a replacement.' },
            {
              label: 'Play on (risky)',
              apply: () => {
                injured.p._riskPlayOn = true;
                return 'He limps on…';
              },
            },
          ],
        });
      }
      // Tired legs late on: the same rule as the computer's sides and your side in an instant result (a starter under 66%, at most two a time,
      // while there are changes left): watching live, the assistant asks you, and the changes are made as they would have been
      if (min >= 58 && sd.subsLeft > 0 && since('tired', 15)) {
        const tiredNow = m
          .onPitch(sd)
          .filter(({ p, i }) => sd.slots[i].t !== 'GK' && sd.st[p.id] < 66)
          .sort((a, b) => sd.st[a.p.id] - sd.st[b.p.id])
          .slice(0, Math.min(2, sd.subsLeft));
        if (tiredNow.length)
          return mk('tired', {
            icon: 'medical',
            title: `${tiredNow.map(({ p }) => W.short(p)).join(' and ')} ${tiredNow.length === 1 ? 'is' : 'are'} running on empty`,
            body: `${tiredNow.map(({ p }) => `${W.short(p)} ${Math.round(sd.st[p.id])}%`).join(', ')}. ${U.plural(sd.subsLeft, 'change')} left.`,
            quote: quote(
              FM.Staff.get('physio'),
              'Their legs have gone. Fresh players now, before it costs us a goal or an injury.',
            ),
            options: [
              {
                label: tiredNow.length === 1 ? 'Make the change' : 'Make the changes',
                desc: 'The best fresh player for each slot',
                apply: () => {
                  if (sd.subWindows) sd.subWindows--;
                  tiredNow.forEach(({ i }) => m.makeSub(sd, i, null, null));
                  return 'Fresh legs on.';
                },
              },
              { label: 'Keep them on', apply: () => 'You trust them to see it out.' },
            ],
          });
      }
      if (m.events.some((e) => e.k === 'red' && e.side === sd.idx) && !used.red) {
        return mk('red', {
          icon: 'redCard',
          title: `Down to ${NUM_WORD[Math.max(1, m.onPitch(sd).length)] || m.onPitch(sd).length} men`,
          body: 'How do we respond?',
          quote: quote(
            asst,
            asst.personality === 'Outspoken'
              ? 'We keep going for it. Sitting back invites pressure.'
              : "Let's get compact and see this out.",
          ),
          options: [
            {
              label: 'Stay compact',
              desc: 'Low block, defensive boost',
              apply: () => {
                sd.tactic.press = 'Low Block';
                sd.mods.def += 0.07;
                sd.mods.att -= 0.04;
                return 'The team drops deep and narrows.';
              },
            },
            {
              label: 'Stay aggressive',
              desc: 'Keep the press on',
              apply: () => {
                sd.mods.att += 0.03;
                return `We keep pressing with ${NUM_WORD[m.onPitch(sd).length] || m.onPitch(sd).length}.`;
              },
            },
          ],
        });
      }
      if (min >= 25 && min <= 38 && !used.analyst && !anl.vacant) {
        const opDef = m
          .onPitch(op)
          .filter(({ i }) => ['FB', 'WB', 'CB'].includes(op.slots[i].t))
          .sort((a, b) => a.p.attrs.pace - b.p.attrs.pace)[0];
        const ourFast = m
          .onPitch(sd)
          .filter(({ i }) => ['W', 'WM', 'ST', 'AM', 'WB'].includes(sd.slots[i].t))
          .sort((a, b) => b.p.attrs.pace - a.p.attrs.pace)[0];
        if (opDef && ourFast && ourFast.p.attrs.pace - opDef.p.attrs.pace >= 3) {
          return mk('analyst', {
            icon: 'chart',
            title: 'Analyst insight',
            body: `Their ${D.POS_NAME[op.slots[opDef.i].t].toLowerCase()} ${W.short(opDef.p)} is struggling for pace. ${W.short(ourFast.p)} is winning every race.`,
            quote: quote(anl, `Overload that side — our data says it's their weak link.`),
            options: [
              {
                label: 'Target the weak side',
                desc: 'Attack +6%',
                apply: () => {
                  sd.mods.att += 0.06;
                  return `${W.short(ourFast.p)} is told to stay high and isolate him.`;
                },
              },
              { label: 'Stick to the plan', apply: () => 'No changes.' },
            ],
          });
        }
      }
      if (min >= 55 && diff < 0 && since('chase', 18)) {
        return mk('chase', {
          icon: 'stopwatch',
          title: `${Math.abs(diff) > 1 ? 'Two down' : 'Behind'} with ${90 - min} to play`,
          body: 'The crowd is getting restless.',
          quote: quote(
            asst,
            asst.personality === 'Cautious'
              ? "Don't panic. One goal changes everything."
              : 'We need to throw the kitchen sink at them.',
          ),
          options: [
            {
              label: 'Go for it',
              desc: 'Direct + high press. Attack ↑ Defence ↓',
              apply: () => {
                sd.tactic.buildup = 'Direct';
                sd.tactic.press = 'High Press';
                sd.mods.att += 0.08;
                sd.mods.def -= 0.06;
                return 'Everybody forward!';
              },
            },
            {
              label: 'Stay patient',
              desc: 'Keep the ball, work openings',
              apply: () => {
                sd.mods.mid += 0.04;
                return 'Calm heads. Keep moving it.';
              },
            },
            { label: 'Make a change', sub: -1, apply: () => 'Pick your substitution.' },
          ],
        });
      }
      if (min >= 72 && diff > 0 && !used.protect) {
        return mk('protect', {
          icon: 'shield',
          title: 'Protect the lead?',
          body: `We lead ${sd.goals}–${op.goals}. ${U.plural(90 - min, 'minute')} left.`,
          quote: quote(asst, "Your call, boss. They'll come at us now."),
          options: [
            {
              label: 'Low block',
              desc: 'Defence ↑ Attack ↓',
              apply: () => {
                sd.tactic.press = 'Low Block';
                sd.mods.def += 0.08;
                sd.mods.att -= 0.08;
                return 'Two banks of four. Nobody gets through.';
              },
            },
            {
              label: 'Keep the ball',
              desc: 'Possession, kill the tempo',
              apply: () => {
                sd.tactic.buildup = 'Possession';
                sd.mods.mid += 0.05;
                return 'Slow it down. Make them chase.';
              },
            },
            {
              label: 'Go for the kill',
              desc: 'Attack ↑',
              apply: () => {
                sd.mods.att += 0.06;
                sd.mods.def -= 0.03;
                return 'Finish them off!';
              },
            },
          ],
        });
      }
      // What the other side's chances have in common: one player making them, or one kind of move. The assistant names it and offers an answer
      if (min >= 25 && since('insight', 25)) {
        const theirs = m.events.filter(
          (e) => e.k === 'chance' && e.side === op.idx && e.xg >= 0.05 && e.type !== 'penalty' && !e.sp,
        );
        const tally = (f) => {
          const c = {};
          theirs.forEach((e) => f(e) && (c[f(e)] = (c[f(e)] || 0) + 1));
          return Object.entries(c).sort((x, y) => y[1] - x[1])[0];
        };
        const [maker, nMaker] = tally((e) => e.ast) || [];
        const [kind, nKind] = tally((e) => e.type) || [];
        // Down one flank: two or more of their players creating from the same side, which the chance types alone do not say
        // (read from where each creator stands: their left is our right)
        const flank = { L: [], R: [] };
        for (const e of theirs) {
          const at = e.ast && m.onPitch(op).find((x) => x.p.id === e.ast);
          const s = at && D.slotSide(op.slots[at.i]);
          if (s) flank[s].push(at.p);
        }
        const theirSide = flank.L.length >= flank.R.length ? 'L' : 'R',
          down = flank[theirSide];
        if (down.length >= 4 && down.length >= theirs.length * 0.6 && new Set(down).size > 1) {
          const ours = theirSide === 'L' ? 'right' : 'left';
          const guard = m
            .onPitch(sd)
            .filter((x) => D.slotSide(sd.slots[x.i]) === (theirSide === 'L' ? 'R' : 'L'))
            .sort((a, b) => a.p.attrs.tackling - b.p.attrs.tackling)
            .find((x) => ['FB', 'WB', 'WM', 'W'].includes(sd.slots[x.i].t));
          const who = [...new Set(down)].slice(0, 2).map((p) => W.short(p));
          return mk('insight', {
            icon: 'search',
            title: `They are getting at our ${ours}`,
            body: `${U.plural(down.length, 'chance')} of ${theirs.length} have been made on that side, by ${who.join(' and ')}.`,
            quote: quote(
              anl.vacant ? asst : anl,
              guard ? `${W.short(guard.p)} is being left on his own over there.` : 'Nobody is covering that side.',
            ),
            options: [
              {
                label: 'Hold the full-back',
                desc: 'Nobody bombs on from that side: their attack ↓, ours ↓ a little',
                apply: () => {
                  op.mods.att -= 0.04;
                  sd.mods.att -= 0.02;
                  return `The ${ours} side stays at home.`;
                },
              },
              {
                label: 'Send help across',
                desc: 'A midfielder covers that side: their attack ↓, our midfield ↓ a little',
                apply: () => {
                  op.mods.att -= 0.04;
                  sd.mods.mid -= 0.02;
                  return `The midfield shuffles over to the ${ours}.`;
                },
              },
              { label: 'Carry on', apply: () => 'You back your players.' },
            ],
          });
        }
        const mp = maker && FM.S.players[maker];
        if (mp && nMaker >= 3 && nMaker >= theirs.length * 0.5) {
          return mk('insight', {
            icon: 'search',
            title: `${W.short(mp)} is making their chances`,
            body: `${U.plural(nMaker, 'chance')} of ${theirs.length} have come from his passes or crosses.`,
            quote: quote(
              anl.vacant ? asst : anl,
              `Everything runs through ${W.short(mp)}. Cut him off and they struggle.`,
            ),
            options: [
              {
                label: 'Close him down',
                desc: 'Press higher: less time for him, more tiring',
                apply: () => {
                  sd.tactic.press = 'High Press';
                  op.mods.att -= 0.03;
                  sd.mods.mid += 0.02;
                  return `${W.short(mp)} will not get a minute on the ball.`;
                },
              },
              {
                label: 'Double up on him',
                desc: 'Their attack ↓ a little, ours ↓ a little',
                apply: () => {
                  op.mods.att -= 0.04;
                  sd.mods.att -= 0.02;
                  return `Two players stay close to ${W.short(mp)}.`;
                },
              },
              {
                label: 'Man-mark him',
                desc: 'A midfielder follows him everywhere: their attack ↓, our midfield ↓',
                apply: () => {
                  const marker = m
                    .onPitch(sd)
                    .filter((x) => sd.slots[x.i].t === 'CM' || sd.slots[x.i].t === 'DM')
                    .sort((a, b) => (b.p.attrs.tackling || 0) - (a.p.attrs.tackling || 0))[0];
                  op.mods.att -= 0.05;
                  sd.mods.mid -= 0.03;
                  return marker
                    ? `${W.short(marker.p)} is told to follow ${W.short(mp)} wherever he goes.`
                    : `A midfielder is told to follow ${W.short(mp)} wherever he goes.`;
                },
              },
              { label: 'Carry on', apply: () => 'You back your players.' },
            ],
          });
        }
        const ADVICE = {
          cross: [
            'Crosses keep coming in',
            'The flanks are open. They are happy to whip it in.',
            'Protect the flanks',
            'Full-backs stay home',
          ],
          counter: [
            'They break on us',
            'Every time we lose it they are away.',
            'Keep more men back',
            'Fewer forward, a safer shape',
          ],
          through: [
            'They are playing through us',
            'Our line is too high. Balls over the top are finding the runners.',
            'Drop the line',
            'Defend deeper, give no space behind',
          ],
          cutback: [
            'They are getting in behind',
            'Cutbacks from the byline keep finding a man.',
            'Tighten the box',
            'Narrow and compact',
          ],
        };
        if (ADVICE[kind] && nKind >= 4 && nKind >= theirs.length * 0.5) {
          const [title, said, label, desc] = ADVICE[kind];
          return mk('insight', {
            icon: 'search',
            title,
            body: `${U.plural(nKind, 'chance')} of ${theirs.length} have come that way.`,
            quote: quote(anl.vacant ? asst : anl, said),
            options: [
              {
                label,
                desc,
                apply: () => {
                  sd.mods.def += 0.04;
                  sd.mods.att -= 0.02;
                  if (kind === 'counter') sd.tactic.buildup = 'Possession';
                  if (kind === 'through') sd.tactic.press = 'Low Block';
                  return 'The shape is adjusted.';
                },
              },
              { label: 'Carry on', apply: () => 'You back your players.' },
            ],
          });
        }
      }
      if (min >= 20 && last.length === 6 && last.every((v) => v * sign < -0.35) && since('pinned', 20)) {
        return mk('pinned', {
          icon: 'wave',
          title: "They're pinning us back",
          body: `${op.club.name} are dominating the ball and territory.`,
          quote: quote(asst, "We can't get out. Change something or ride it out?"),
          options: [
            {
              label: 'Switch to counter',
              desc: 'Sit deeper, break fast',
              apply: () => {
                sd.tactic.buildup = 'Counter';
                sd.mods.def += 0.04;
                return 'Absorb and spring forward.';
              },
            },
            {
              label: 'Press higher',
              desc: 'Win it back early — tiring',
              apply: () => {
                sd.tactic.press = 'High Press';
                sd.mods.mid += 0.04;
                return 'Get in their faces!';
              },
            },
            {
              label: 'Hold our shape',
              apply: () => {
                sd.mods.def += 0.02;
                return 'Stay disciplined.';
              },
            },
          ],
        });
      }
      // A tired player: the assistant names the replacement he would use, and a tap makes the change. A manager who watches
      // and does nothing would otherwise play on with tired legs (the assistant only makes changes in an instant result).
      if (min >= 55 && since('tired', 8)) {
        const t = m
          .onPitch(sd)
          .filter(({ p, i }) => sd.slots[i].t !== 'GK' && sd.st[p.id] < 62)
          .sort((a, b) => sd.st[a.p.id] - sd.st[b.p.id])[0];
        if (t && sd.subsLeft) {
          const slot = sd.slots[t.i].t,
            pIn = sd.bench
              .filter((p) => !Object.hasOwn(sd.on, p.id) && (slot === 'GK') === (p.pos === 'GK'))
              .sort((a, b) => W.effAt(b, slot) - W.effAt(a, slot))[0];
          return mk('tired', {
            icon: 'battery',
            title: `${W.short(t.p)} is running on empty`,
            body: `Energy at ${Math.round(sd.st[t.p.id])}%. He's losing his duels.`,
            quote: quote(asst, pIn ? `${W.short(t.p)} is spent. Bring on ${W.short(pIn)}?` : 'Fresh legs would help.'),
            options: [
              ...(pIn
                ? [{ label: `Bring on ${W.short(pIn)}`, subOut: t.i, subIn: pIn.id, apply: () => 'Change made.' }]
                : []),
              { label: pIn ? 'Choose someone else' : 'Bring him off', sub: t.i, apply: () => 'Choose a replacement.' },
              { label: 'Leave him on', apply: () => 'He stays on.' },
            ],
          });
        }
      }
      return null;
    },
    halftime(m) {
      const sd = m.sides.find((s) => s.user),
        op = m.sides[1 - sd.idx];
      const diff = sd.goals - op.goals;
      const read = FM.Matchday.halfRead(m, sd);
      const apply = (kind) => () => {
        let good = 0,
          bad = 0;
        const capt = FM.Matchday.armband(sd, m.onPitch(sd)),
          steady = capt && W.hasTrait(capt, 'Leader');
        m.onPitch(sd).forEach(({ p }) => {
          let d = 0;
          const volatile = p.hid.temp <= 6 || W.hasTrait(p, 'Temperamental');
          if (kind === 'calm') d = diff >= 0 ? 3 : -1;
          if (kind === 'demand') d = volatile ? -4 : diff < 0 ? 5 : diff === 0 ? 2 : -3;
          if (kind === 'praise') d = diff > 0 ? 5 : diff === 0 ? 1 : -4;
          if (kind === 'demand' && W.hasTrait(p, 'Leader')) d += 2;
          if (d < 0 && steady) d = Math.ceil(d / 2); // a Leader wearing the armband keeps heads level
          p.morale = U.clamp(p.morale + d, 0, 100);
          d > 0 ? good++ : d < 0 ? bad++ : 0;
          sd.rating[p.id] += d * 0.02;
        });
        sd.mods.att += (good - bad) * 0.004;
        sd.mods.mid += (good - bad) * 0.003;
        if (good > bad * 2) return 'The players look fired up for the second half.';
        if (bad > good)
          return "That didn't land. Some heads have dropped." + (steady ? ` ${W.short(capt)} tries to lift them.` : '');
        return 'A mixed reaction in the dressing room.';
      };
      const pr = {
        id: 'ht',
        icon: 'speech',
        title: 'Half-time team talk',
        body: `${sd.goals}–${op.goals} at the break. xG ${sd.xg.toFixed(2)} – ${op.xg.toFixed(2)}.\n${read.lines.map(([, t]) => t).join('\n')}`,
        options: [
          { label: 'Keep calm', desc: 'Stay the course', apply: apply('calm') },
          { label: 'Demand more', desc: 'Risky with volatile players', apply: apply('demand') },
          { label: 'Praise them', desc: 'Best when playing well', apply: apply('praise') },
          {
            label: 'Tactical tweaks',
            desc: read.fix ? read.fix.text : "Fix what isn't working (your assistant's eye matters)",
            apply: () => {
              const k = 0.01 + (FM.Staff.impact('assistant').fam - 1) * 0.1;
              if (read.fix) {
                sd.mods.def += k * 0.5;
                return read.fix.apply();
              }
              if (op.xg > sd.xg) {
                sd.mods.def += k + 0.01;
                return 'Shape tightened where they were getting through.';
              }
              sd.mods.att += k + 0.01;
              return 'A couple of tweaks to make the most of our pressure.';
            },
          },
          {
            label: 'Go for it',
            desc: 'More attack, more risk at the back',
            apply: () => {
              sd.mods.att += diff < 0 ? 0.05 : 0.03;
              sd.mods.def -= 0.03;
              return diff < 0 ? 'Everyone forward: we need goals.' : 'We go looking for more.';
            },
          },
          {
            label: 'Shut up shop',
            desc: 'Protect what we have',
            apply: () => {
              sd.mods.def += diff > 0 ? 0.05 : 0.02;
              sd.mods.att -= 0.04;
              return diff > 0 ? 'Back in shape. They will have to break us down.' : 'Cautious: keep it tight first.';
            },
          },
        ],
      };
      // Something to fix: the assistant asks it as a yes-or-no question on top, so a manager who never opens the tactics still
      // takes part (any other talk is the "no"). Yes is the tactical tweak itself, which stays in the list, unshown, for the
      // assistant's own talk in an instant result.
      if (read.fix) {
        const tweak = pr.options.find((o) => o.label === 'Tactical tweaks'),
          ask = read.fix.label[0].toLowerCase() + read.fix.label.slice(1);
        tweak.hidden = true;
        pr.quote = quoteOf(FM.Staff.get('assistant'), `Shall we ${ask}, boss?`);
        pr.options.unshift({ label: `Yes, ${ask}`, desc: read.fix.text, apply: tweak.apply });
      }
      return pr;
    },
  };

  // Quick sim (AI vs AI): same engine, no visuals
  FM.quickSim = function (fx, knockout = false) {
    const m = new Match({ h: fx.h, a: fx.a, comp: fx.comp, knockout, neutral: !!fx.neutral, ...FM.Match.tieOpts(fx) });
    while (!m.finished) m.step();
    return m;
  };
})();
