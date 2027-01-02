// @ts-check
// Player careers: the development curve, hidden career arcs, youth intake, retirement and AI contract renewals.
// Part of FM.Season (season.js drives when each runs).
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W;
  const Sea = FM.Season;

  // ---------- Development ----------
  // Career shape: ability rises quickly in the teens, levels off in the mid-twenties, peaks around 26–28
  // and falls away through the thirties. Keepers and centre-backs age more slowly; each player's clock
  // runs a little early or late (fixed per player), and professionals decline more gently.
  const CURVE = [
    [17, 4.8],
    [19, 4.3],
    [21, 3.6],
    [23, 2.7],
    [25, 1.5],
    [26, 0.9],
    [27, 0.4],
    [28, 0],
    [29, -0.7],
    [30, -1.4],
    [31, -2.1],
    [32, -2.9],
    [33, -3.7],
    [34, -4.4],
    [36, -5.6],
  ];
  const curveAt = (e) => {
    if (e <= CURVE[0][0]) return CURVE[0][1];
    for (let i = 1; i < CURVE.length; i++)
      if (e <= CURVE[i][0]) {
        const [a0, g0] = CURVE[i - 1],
          [a1, g1] = CURVE[i];
        return g0 + ((g1 - g0) * (e - a0)) / (a1 - a0);
      }
    return CURVE[CURVE.length - 1][1];
  };
  Sea.CURVE = CURVE; // exposed for calibration (tools/calibrate.mjs --set Season.CURVE.8.1=-0.6)
  Sea.AGE_STRETCH = { GK: 0.75, CB: 0.92, DM: 0.96, CM: 0.97 };
  // A player's own ageing clock: -1.6..+1.6 years, from his id so it never changes and needs no save field
  Sea.clock = (p) => {
    let h = 0;
    for (const ch of String(p.id)) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return ((Math.abs(h) % 1000) / 1000 - 0.5) * 3.2;
  };
  Sea.careerAge = function (p) {
    const a = W.age(p);
    if (a <= 20) return a;
    return 20 + (a - 20) * (Sea.AGE_STRETCH[p.pos] || 1) - Sea.clock(p) * Math.min(1, (a - 20) / 6);
  };
  Sea.growthCurve = function (p) {
    const a = W.age(p),
      lb = W.hasTrait(p, 'Late Bloomer'),
      arc = p.arc && p.arc.k;
    let g = curveAt(Sea.careerAge(p));
    if (lb) {
      if (a <= 21) g *= 0.6;
      else if (a <= 27) g += 2.2;
    }
    if (arc === 'burnout' && a > p.arc.peak) g = Math.min(g, -(2.5 + Math.min(3, (a - p.arc.peak) * 0.6))); // the legs, the hunger or the body go early
    if (arc === 'ageless' && g < 0 && a <= 35) g *= 0.3; // keeps his prime deep into his thirties
    return g;
  };

  // ---------- Career arcs ----------
  // Most careers follow the curve; a few don't. Hidden and fixed when the player is created (world or academy):
  //   stall   — a prospect who barely improves            plateau — levels off well short of his potential
  //   burnout — peaks early (22–25), then falls away fast  meteor  — one outstanding season (age 21–27), then fades
  //   early   — at or near his prime by 18–19 (a teenage prodigy)
  //   ageless — keeps his prime into his mid-thirties (a veteran star): slow decline, retires late
  Sea.ARCS = { stall: 0.08, plateau: 0.12, burnout: 0.07, early: 0.1, meteor: 0.02, ageless: 0.04, agelessPlain: 0.01 };
  Sea.assignArc = function (p, age) {
    const A = Sea.ARCS,
      S = FM.S,
      x = Math.random();
    const prospect = age <= 21 && p.pa >= 78 && p.pa - p.ca >= 12;
    if (prospect) {
      if (x < A.stall) return (p.arc = { k: 'stall' });
      if (x < A.stall + A.plateau)
        return (p.arc = { k: 'plateau', cap: Math.round(p.ca + (p.pa - p.ca) * U.rand(0.35, 0.65)) });
      if (x < A.stall + A.plateau + A.burnout) return (p.arc = { k: 'burnout', peak: U.randi(22, 25) });
      if (p.pa >= 84 && x < A.stall + A.plateau + A.burnout + A.early) return (p.arc = { k: 'early' });
    }
    const y = Math.random();
    if (age <= 26 && y < A.meteor)
      return (p.arc = { k: 'meteor', y: S.year + U.randi(Math.max(1, 21 - age), 27 - age) });
    if (age <= 30 && y < A.meteor + (p.hid.prof >= 14 ? A.ageless : A.agelessPlain)) return (p.arc = { k: 'ageless' });
    return null;
  };
  // ---------- Dynamic potential ----------
  // A young player's potential is an estimate that moves as he grows up (it used to be fixed at birth). Each summer, up
  // to 25, it shifts with how he did against his curve, his rating and game time, the club's academy and training, a long
  // injury and a little luck: now and then a teenager surges (+4 to +9) or stalls (−3 to −7). The changes average out, so
  // the world's supply of talent stays what the calibration expects, but no regen's ceiling is certain.
  Sea.POT = { surge: 0.025, slump: 0.06, perf: 1.0, fac: 0.25, noise: 1.2, bias: -0.5, cap: 97 };
  Sea.shiftPotential = function (p) {
    const S = FM.S,
      P = Sea.POT,
      a = W.age(p);
    if (a < 15 || a > 25) return;
    const club = p.clubId && S.clubs[p.clubId],
      apps = p.season.apps + (p.season.yapps || 0) * 0.4;
    let d = U.gauss(0, P.noise) + (a <= 20 ? P.bias : 0);
    if (p.season.apps >= 6) d += (p.season.rsum / p.season.apps - 6.8) * P.perf;
    if (a >= 18 && apps < 4)
      d -= 0.8; // no football
    else if (p.season.apps >= 25) d += 0.4;
    // against the curve: growing faster than a player of his age normally does lifts the ceiling
    d += U.clamp(((p.lastGrowth || 0) - Sea.growthCurve(p)) * 0.3, -2, 2);
    if (club && a <= 21) d += ((club.facilities.academy || 2) + (club.facilities.training || 2) - 5) * P.fac;
    if (p.inj && (p.inj.out || 0) >= 8) d -= 1.5;
    if (a <= 20) {
      const r = Math.random();
      // (a surge is rarer the higher his ceiling already is: the world's wonderkids stay rare)
      if (r < P.surge * Math.max(0.2, 1 - Math.max(0, p.pa - 72) / 30)) d += U.rand(3, 7);
      else if (r > 1 - P.slump && p.pa - p.ca >= 8) d -= U.rand(3, 7);
    }
    d *= a <= 20 ? 1 : a <= 23 ? 0.7 : 0.4;
    const was = p.pa,
      now = Math.round(U.clamp(was + d, p.ca, P.cap));
    if (p.pa0 === undefined) p.pa0 = was; // (what he was thought to be when we first saw him)
    p.pa = now;
    if (P.trace) (P.trace[a] = P.trace[a] || []).push([d, now - was, p.pa - p.ca]);
    if (now !== was && Math.abs(now - was) >= 5 && W.ownPlayer(p))
      FM.News.add({
        type: 'club',
        title: `${W.name(p)}'s potential has ${now > was ? 'risen' : 'fallen'}`,
        body: `${now > was ? 'He has taken a step beyond what the staff expected' : 'He has not developed as hoped'}: he is now judged to have a ceiling of ${W.stars(now, p.pos)}★ (was ${W.stars(was, p.pos)}★).`,
        pid: p.id,
        clubId: p.clubId,
      });
  };
  // How far a club's training ground can take a player: its level and the club's standing (a big club's coaching and
  // players pull a young player along beyond what the pitches alone would)
  Sea.devCap = (c) => Math.round(50 + ((c.facilities && c.facilities.training) || 2) * 7 + (c.rep - 60) * 0.35);
  // The challenge of the football a young player plays: how far above his own ability the level he plays at is. A player cruising
  // far below his level learns little, one slightly above it grows fastest, and one far out of his depth loses his footing. It only
  // counts once he plays regularly (a handful of games), and only while he is young; the level is his club's, lowered a step for the
  // youth sides (the Under-21s and Under-18s). Returns a multiplier on his growth, a little over 1 at a level about his own, so that across the world growth is as before.
  Sea.CHALLENGE = [
    [-18, 0.9],
    [-8, 1],
    [0, 1.06],
    [6, 1.14],
    [12, 1.08],
    [20, 0.95],
    [30, 0.8],
  ];
  Sea.TEAM_STEP = { u21: 8, u18: 14 };
  Sea.challengeGap = function (p) {
    const club = p.clubId && FM.S.clubs[p.clubId];
    if (!club) return null;
    const games = (p.season.apps || 0) + (p.season.yapps || 0) * 0.6;
    if (games < 6) return null;
    return W.levelFor(club.rep) - (Sea.TEAM_STEP[p.team] || 0) - p.ca;
  };
  Sea.challengeK = function (p) {
    if (W.age(p) > 23) return 1;
    const gap = Sea.challengeGap(p);
    if (gap === null) return 1;
    const t = Sea.CHALLENGE;
    if (gap <= t[0][0]) return t[0][1];
    for (let i = 1; i < t.length; i++)
      if (gap <= t[i][0])
        return t[i - 1][1] + ((t[i][1] - t[i - 1][1]) * (gap - t[i - 1][0])) / (t[i][0] - t[i - 1][0]);
    return t[t.length - 1][1];
  };
  // ---------- Mentors ----------
  // You pair a youngster (twenty-one or under) with an experienced first-team player of his club (twenty-six or over, two youngsters at most
  // each). A good example speeds up the young player's development; a bad one slows it, and over the seasons the youngster's
  // professionalism drifts toward his mentor's, so a model professional shapes him and a troublemaker spoils him. Only the user pairs them;
  // another club's youngsters have the old effect of a Mentor trait in the squad.
  Sea.MENTOR_MAX = 2;
  Sea.mentorOf = function (p) {
    const m = p.mentor && FM.S.players[p.mentor];
    return m && !m.retired && m.clubId === p.clubId && !m.loan && !m.team && W.age(m) >= 26 && W.age(p) <= 21
      ? m
      : null;
  };
  // What a mentor does for a youngster, as a fraction of his growth: about +5% for an ordinary professional, up to +25% for a
  // model mentor in the same line of the team, and below zero for a bad influence
  Sea.mentorQuality = function (m, p) {
    const bad = ['Volatile', 'Laid Back', 'Mercenary'].includes(m.personality);
    let q =
      0.05 +
      (m.hid.prof - 10) * 0.007 +
      (m.hid.lead - 10) * 0.004 +
      (W.hasTrait(m, 'Mentor') ? 0.08 : 0) +
      (W.hasTrait(m, 'Model Professional') ? 0.03 : 0) -
      (W.hasTrait(m, 'Low Work Ethic') ? 0.06 : 0) -
      (bad ? 0.05 : 0);
    q = U.clamp(q, -0.15, 0.25);
    if (q > 0 && p && D.POS_GROUP[m.pos] === D.POS_GROUP[p.pos]) q *= 1.4; // (learning from the man in his own position)
    return U.clamp(q, -0.15, 0.3);
  };
  Sea.menteesOf = (m) => Object.values(FM.S.players).filter((x) => x.mentor === m.id && Sea.mentorOf(x) === m);
  Sea.pairMentor = function (p, m) {
    const c = W.userClub();
    if (!c || p.clubId !== c.id || p.loan) return { ok: false, msg: 'He has to be at your club.' };
    if (W.age(p) > 21) return { ok: false, msg: 'Mentors are for players of twenty-one or under.' };
    if (!m) {
      delete p.mentor;
      return { ok: true, msg: W.short(p) + ' no longer has a mentor.' };
    }
    if (m.clubId !== c.id || m.loan || m.team || W.age(m) < 26)
      return { ok: false, msg: 'A mentor has to be an experienced player (26 or over) in your first team.' };
    if (m.id === p.id) return { ok: false, msg: 'He cannot mentor himself.' };
    if (Sea.menteesOf(m).filter((x) => x.id !== p.id).length >= Sea.MENTOR_MAX)
      return { ok: false, msg: W.short(m) + ' already has ' + Sea.MENTOR_MAX + ' youngsters to look after.' };
    p.mentor = m.id;
    p.mentorYears = 0;
    return { ok: true, msg: W.short(m) + ' will mentor ' + W.short(p) + '.' };
  };
  // A year with a mentor: the youngster's professionalism and temperament drift toward his, and now and then he picks up a habit
  Sea.mentorYear = function (p) {
    if (!p.mentor) return;
    const m = Sea.mentorOf(p),
      mine = W.ownPlayer(p);
    if (!m) {
      if (mine && FM.S.players[p.mentor])
        FM.News.add({
          type: 'club',
          title: W.name(p) + ' loses his mentor',
          body:
            W.name(FM.S.players[p.mentor]) +
            ' is no longer with the first team, so the pairing ends. Pick a new mentor from his card.',
          pid: p.id,
          clubId: p.clubId,
        });
      delete p.mentor;
      return;
    }
    p.mentorYears = (p.mentorYears || 0) + 1;
    const before = p.personality;
    for (const k of ['prof', 'temp'])
      p.hid[k] = Math.round(U.clamp(p.hid[k] + U.clamp((m.hid[k] - p.hid[k]) * 0.2, -1.5, 1.5), 1, 20));
    // a habit: a model professional's, or a bad example's
    if (W.hasTrait(m, 'Model Professional') && !W.hasTrait(p, 'Model Professional') && Math.random() < 0.12)
      p.traits.push('Model Professional');
    if (
      W.hasTrait(m, 'Low Work Ethic') &&
      !W.hasTrait(p, 'Low Work Ethic') &&
      !W.hasTrait(p, 'Model Professional') &&
      Math.random() < 0.15
    )
      p.traits.push('Low Work Ethic');
    p.personality = W.personality(p.hid);
    if (mine && (p.personality !== before || Math.abs(Sea.mentorQuality(m, p)) >= 0.1))
      FM.News.add({
        type: 'club',
        title: W.name(p) + ' after a year with ' + W.name(m),
        body:
          Sea.mentorQuality(m, p) >= 0.1
            ? W.short(m) +
              ' has been a good example: ' +
              W.short(p) +
              (p.personality !== before
                ? ' is now seen as ' + p.personality.toLowerCase() + ' (was ' + before.toLowerCase() + ')'
                : ' is picking up his habits') +
              '.'
            : Sea.mentorQuality(m, p) < 0
              ? W.short(m) +
                ' is not the example to follow: ' +
                W.short(p) +
                (p.personality !== before ? ' is now ' + p.personality.toLowerCase() : ' is picking up bad habits') +
                '. Think about a different mentor.'
              : W.short(p) + ' has learned from ' + W.short(m) + '.',
        pid: p.id,
        clubId: p.clubId,
      });
  };
  // ---------- Lower-league stars: visibility, breakouts and the step up ----------
  // Visibility (0 to 100, hidden) is how likely a player is to be noticed, apart from how good he is: it follows his club's
  // standing, his caps and honours; playing above his club's level lifts it a few points a year (the goals get talked about),
  // and it falls only slowly. A good player in a small club starts out unseen, so he can be found late.
  Sea.visTarget = (p, withForm) => {
    const club = p.clubId && FM.S.clubs[p.clubId],
      base =
        (club ? club.rep : 30) * 0.55 +
        Math.min(20, ((p.intl && p.intl.caps) || 0) * 0.8) +
        Math.min(10, (p.honours || []).length * 3);
    const over = club ? Math.max(0, p.ca - W.levelFor(club.rep)) : 0;
    return U.clamp(Math.round(base + (withForm ? over * 1.5 : 0)), 3, 100);
  };
  Sea.vis = (p) => (p.vis != null ? p.vis : Sea.visTarget(p, false));
  // A club's scouts have noticed him, this time (a free agent is on every list; a big club's network is wider)
  Sea.noticed = (p, c) => {
    if (!p.clubId) return true;
    const reach =
      0.18 + (c.rep >= 70 ? 0.1 : 0) + (FM.S.clubs[p.clubId] && FM.S.clubs[p.clubId].nat === c.nat ? 0.15 : 0);
    return Math.random() < U.clamp(0.3 + (Sea.vis(p) / 100) * 0.55 + reach * 0.5, 0.25, 1);
  };
  // The number of different clubs he has signed for (loans do not count)
  Sea.permClubs = (p) => new Set(p.career.spells.filter((x) => !x.loan).map((x) => x.c)).size;
  // A hidden gem: clearly better than his club's level, and not yet known
  Sea.isGem = (p) => {
    const club = p.clubId && FM.S.clubs[p.clubId];
    return !!club && !p.retired && W.age(p) <= 28 && p.ca >= W.levelFor(club.rep) + 5 && Sea.vis(p) < 45;
  };
  // ---------- Traits that read a player's age and his club ----------
  // How far above his club's level an ambitious young player is (0 when it does not trouble him)
  Sea.RESTLESS = { age: 28, gap: 4 };
  Sea.restless = (p, club) => {
    if (!club || !W.hasTrait(p, 'Ambitious') || W.age(p) > Sea.RESTLESS.age) return 0;
    const gap = p.ca - W.levelFor(club.rep);
    return gap >= Sea.RESTLESS.gap ? Math.round(gap) : 0;
  };
  Sea.atHome = (p, club) => !!club && (club.nat === p.nat || club.nat === p.nat2);
  // How hard he takes being left out: the young and hungry worse, the old hand better
  Sea.benchK = (p) =>
    (W.hasTrait(p, 'Needs Game Time') ? 1.6 : 1) *
    (W.hasTrait(p, 'Troublemaker') ? 1.4 : 1) *
    (W.hasTrait(p, 'Ambitious') && W.age(p) <= 23 ? 1.3 : 1) *
    (W.age(p) >= 33 ? 0.6 : 1);
  // What he asks to stay, against what another man would
  Sea.traitWage = (p, club) =>
    (Sea.restless(p, club) ? 1.15 : 1) *
    (W.hasTrait(p, 'Troublemaker') ? 1.08 : 1) *
    (W.hasTrait(p, 'Homebody') && Sea.atHome(p, club) ? 0.93 : 1);
  // Once a season a career changes a player: ambition and temper cool, a journeyman stops somewhere, and some grow into
  // a trait they did not start with
  Sea.traitYear = function (p) {
    const S = FM.S,
      a = W.age(p),
      h = p.hid;
    if (!h || !p.traits) return;
    const drop = (t, chance) => {
      const i = p.traits.indexOf(t);
      if (i >= 0 && Math.random() < chance) {
        p.traits.splice(i, 1);
        return t;
      }
      return null;
    };
    const gain = (t, ok, chance) =>
      ok && p.traits.length < 3 && !p.traits.includes(t) && Math.random() < chance && p.traits.push(t) && t;
    const here = p.career.spells.at(-1),
      stayed = here && here.c === p.clubId ? S.year - here.from : 0;
    const lost =
      (a >= 30 && drop('Ambitious', 0.35)) ||
      (a >= 27 && drop('Troublemaker', h.prof >= 12 ? 0.5 : 0.15)) ||
      (stayed >= 4 && drop('Journeyman', 0.5));
    const got =
      !lost &&
      (gain('Ambitious', a <= 24 && h.amb >= 15, 0.05) ||
        gain('Homebody', a >= 24 && stayed >= 5 && h.loy >= 12 && h.amb <= 10 && !p.traits.includes('Homesick'), 0.06));
    if ((lost || got) && W.ownPlayer(p))
      FM.News.add({
        type: 'club',
        title: lost ? `${W.name(p)} has changed` : `${W.name(p)} is seen differently now`,
        body: lost
          ? `${lost} no longer describes ${W.short(p)}.`
          : `${W.short(p)} is now ${got}. ${D.TRAITS[got].desc}`,
        pid: p.id,
        clubId: p.clubId,
      });
  };
  // Once a season: visibility follows form; a Late Bloomer may break out; a big step up is judged
  Sea.lateYear = function (p) {
    Sea.traitYear(p);
    const S = FM.S,
      a = W.age(p),
      club = p.clubId && S.clubs[p.clubId];
    const was = Sea.vis(p),
      t = Sea.visTarget(p, true);
    p.vis = U.clamp(
      Math.round(t > was ? was + Math.min(10, (t - was) * 0.5) : was - Math.min(4, (was - t) * 0.25)),
      3,
      100,
    );
    // a breakout: the minutes arrive, or the body finally catches up (a few every year, mostly Late Bloomers)
    const plays = p.season.apps >= 12 || (p.pos === 'GK' && p.season.apps >= 8);
    if (!p.breakout && club && plays && a >= 20 && a <= 28) {
      const lb = W.hasTrait(p, 'Late Bloomer');
      if (Math.random() < (lb ? 0.18 : 0.012) * (p.hid.prof >= 13 ? 1.3 : 1)) {
        const gain = Math.round(U.rand(2.5, 5.5));
        if (p.pa < p.ca + gain + 2) p.pa = Math.min(99, p.ca + gain + 2);
        Sea.applyGrowth(p, gain);
        p.breakout = S.year;
        p.vis = Math.min(100, p.vis + 12); // people notice
        if (W.ownPlayer(p) || club.sim === 'full')
          FM.News.add({
            type: W.ownPlayer(p) ? 'club' : 'world',
            title: `${W.name(p)} has come good`,
            body: `At ${a}, after years in the shadows, ${W.short(p)} has had a season that has people talking: ${club.name} may not hold on to him for long.`,
            pid: p.id,
            clubId: club.id,
          });
      }
    }
    // a journeyman: seven or more permanent clubs by his late twenties, and the habits that go with it
    if (a >= 27 && !W.hasTrait(p, 'Journeyman') && Sea.permClubs(p) >= 7) {
      p.traits.push('Journeyman');
      if (W.ownPlayer(p))
        FM.News.add({
          type: 'club',
          title: `${W.name(p)} has been around`,
          body: `${U.plural(Sea.permClubs(p), 'club')} so far. He signs short deals and settles in fast; do not expect him to stay long.`,
          pid: p.id,
          clubId: p.clubId,
        });
    }
    // the step up: a player who joined a club well above his old level settles, or does not
    const su = p.stepUp;
    if (su && !su.res && su.y < S.year) {
      const trait =
        (p.hid.prof - 10) / 12 +
        (p.hid.temp != null ? (p.hid.temp - 10) / 20 : 0) +
        (p.hid.big != null ? (p.hid.big - 10) / 20 : 0);
      const ok = U.clamp(
        0.55 +
          (W.hasTrait(p, 'Journeyman') ? 0.12 : 0) +
          trait * 0.25 -
          su.gap * 0.012 -
          Math.max(0, a - 26) * 0.02 +
          Math.min(0.2, p.season.apps * 0.01),
        0.1,
        0.9,
      );
      su.res = Math.random() < ok ? 'settled' : 'struggled';
      su.yr = S.year;
      if (su.res === 'settled') Sea.applyGrowth(p, Math.round(U.rand(0.5, 2)));
      else {
        Sea.applyGrowth(p, -Math.round(U.rand(0.5, 2.5)));
        p.morale = Math.max(20, p.morale - 8);
      }
      if (W.ownPlayer(p) && su.res === 'struggled')
        FM.News.add({
          type: 'club',
          title: `${W.name(p)} is finding the step up hard`,
          body: `${W.short(p)} came up from a lower level and has not found the pace of it. Some players take a year; some never do.`,
          pid: p.id,
          clubId: club && club.id,
        });
    }
  };
  // One item a year on the people who came good or could not step up, among the clubs the game simulates in full
  Sea.lateDigest = function () {
    const S = FM.S;
    const seen = (p) => p.clubId && !p.retired && S.clubs[p.clubId] && S.clubs[p.clubId].sim !== 'minimal';
    const line = (p) =>
      `${D.NATIONS[p.nat] ? D.NATIONS[p.nat].flag + ' ' : ''}${W.name(p)}, ${W.age(p)}, ${S.clubs[p.clubId].name}`;
    const all = Object.values(S.players).filter(seen);
    const top = (list) => list.sort((a, b) => b.ca - a.ca).slice(0, 4);
    const bloom = top(all.filter((p) => p.breakout === S.year));
    const flop = top(all.filter((p) => p.stepUp && p.stepUp.yr === S.year && p.stepUp.res === 'struggled'));
    const ok = top(all.filter((p) => p.stepUp && p.stepUp.yr === S.year && p.stepUp.res === 'settled'));
    if (bloom.length)
      FM.News.add({ type: 'world', title: 'Late bloomers of the year', body: bloom.map(line).join('\n') });
    if (ok.length || flop.length)
      FM.News.add({
        type: 'world',
        title: 'The step up: who made it and who did not',
        body: [...ok.map((p) => line(p) + ': settled'), ...flop.map((p) => line(p) + ': struggled')].join('\n'),
      });
  };
  // Why a young player is coming on as he is: the things Sea.develop weighs that a manager can see, said in words. Returns
  // { title, good: [], bad: [] }, or null for a player over twenty-four or with no room left (nothing
  // hidden, such as a career arc, is told).
  Sea.growthReasons = function (p) {
    if (p.retired || !p.clubId || W.age(p) > 24 || p.pa - p.ca < 1 || Sea.growthCurve(p) <= 0) return null;
    const club = FM.S.clubs[p.clubId];
    if (!club) return null;
    const good = [],
      bad = [],
      a = W.age(p);
    const games = Sea.gamesPlayed(club.id),
      share = Sea.playShare(p);
    if (p.team) {
      // a youth-side player plays his games there: no first-team appearances is not "rarely plays"
      if ((p.season.yapps || 0) >= 5) good.push('Getting games in the youth side');
    } else if (games >= 5) {
      if (share >= 0.55) good.push('Playing regularly');
      else if (share < 0.2) bad.push('Rarely plays: more starts or a loan would help');
    }
    const k = Sea.challengeK(p);
    if (k >= 1.08) good.push('The level he plays at stretches him');
    else if (k <= 0.92) bad.push('The level he plays at is wrong for him');
    const cap = Sea.devCap(club);
    if (p.ca >= cap) bad.push('Has outgrown the training ground');
    else if (p.ca >= cap - 5) bad.push('Close to the most the training ground can give');
    const t = FM.Training.devK(p);
    if (t >= 1.05) good.push('His training plan is pushing him on');
    else if (t <= 0.95) bad.push('Light training is slowing him');
    const m = Sea.mentorOf(p);
    if (m) (Sea.mentorQuality(m, p) >= 0 ? good : bad).push(`Mentored by ${W.short(m)}`);
    else if (a <= 21 && W.squad(club.id).some((q) => q !== p && W.hasTrait(q, 'Mentor')))
      good.push('Learning from an experienced mentor in the squad');
    if (p.hid.prof >= 15 || W.hasTrait(p, 'Model Professional')) good.push('Trains like a model professional');
    else if (p.hid.prof <= 6 || W.hasTrait(p, 'Low Work Ethic')) bad.push('Does not work hard enough in training');
    if (p.inj && (p.inj.out || 0) >= 8) bad.push('A long injury is costing him time');
    const title =
      good.length > bad.length
        ? 'Coming on well'
        : bad.length > good.length
          ? 'Being held back'
          : 'Developing steadily';
    return { title, good, bad };
  };
  // Playing time, as the share of the minutes on offer that he has played: a regular is near 1, a late substitute near 0.
  // (the first five games count as five, so one early start does not make him a regular)
  Sea.PLAY = { base: 0.55, share: 0.6 };
  Sea.playShare = (p) =>
    p.clubId ? Math.min(1, (p.season.mins || 0) / (Math.max(5, Sea.gamesPlayed(p.clubId)) * 90)) : 0;
  Sea.develop = function (p, frac) {
    const S = FM.S;
    const club = p.clubId && S.clubs[p.clubId];
    const arc = p.arc && p.arc.k,
      a = W.age(p);
    let g = Sea.growthCurve(p);
    if (g > 0) {
      let head = p.pa - p.ca;
      if (arc === 'plateau') head = Math.min(head, p.arc.cap - p.ca);
      if (head <= 0 && arc !== 'meteor') return;
      head = Math.max(0, head);
      const coach = club && W.isUser(club.id) ? FM.Staff.impact('coach') : null;
      const train = (club ? club.facilities.training || 2 : 2) + (coach ? coach.dev : 0);
      // minutes on the pitch matter most; youth-team games help a little
      const mins = Sea.playShare(p) * Sea.PLAY.share + Math.min(0.15, (p.season.yapps || 0) * 0.008);
      const f =
        Sea.PLAY.base +
        train * 0.09 +
        (p.hid.prof - 10) / 25 +
        mins +
        (W.hasTrait(p, 'Model Professional') ? 0.1 : 0) -
        (W.hasTrait(p, 'Low Work Ethic') ? 0.1 : 0);
      const early = arc === 'early' && a <= 21,
        fast = early || (arc === 'burnout' && a <= p.arc.peak);
      g = Math.min(g * f * (early ? 3 : fast ? 1.3 : 1), head * (early ? 1.2 : 0.45)) * frac * U.rand(0.6, 1.4); // closing in on potential slows down: players keep improving into their mid-twenties
      if (arc === 'stall') g *= 0.2;
      if (p.ca >= Sea.ELITE.from) g *= Sea.ELITE.growth; // the very best grow more slowly: keeps the elite from inflating
      if (p.inj && (p.inj.out || 0) >= 8) g *= 0.4; // months on the treatment table cost development
      g *= FM.Training.devK(p); // your training focus and intensity
      g *= Sea.challengeK(p); // the level he plays at: too easy teaches little, a little above his own teaches most
      // (his coach's way with the young and with keepers)
      if (coach) g *= (a <= 21 ? coach.young : 1) * (p.pos === 'GK' ? coach.gk : 1);
      // a mentor you chose for him, or else a Mentor in the squad: the young learn from him
      const mentor = Sea.mentorOf(p);
      if (mentor) g *= 1 + Sea.mentorQuality(mentor, p);
      else if (a <= 21 && club && W.squad(club.id).some((q) => q !== p && W.hasTrait(q, 'Mentor'))) g *= 1.12;
      // the training ground has a ceiling: a player who has outgrown it develops slowly until it is upgraded
      if (club) {
        const cap = Sea.devCap(club);
        if (p.ca >= cap) {
          g *= 0.45;
          if (W.ownPlayer(p) && !p.capNote && p.pa > p.ca + 3 && a <= 24) {
            p.capNote = S.year;
            FM.News.add({
              type: 'club',
              title: `${W.name(p)} has outgrown the training ground`,
              body: `At level ${club.facilities.training} it can take a player to about ${W.stars(cap, p.pos)}★; he is ${W.stars(p.ca, p.pos)}★ with room to grow. A better training ground would let him keep developing.`,
              pid: p.id,
              clubId: club.id,
            });
          }
        } else if (p.ca >= cap - 5) g *= 0.85;
      }
    } else {
      g = g * frac * (1.25 - p.hid.prof / 40) * U.rand(0.7, 1.3);
    }
    // One-season wonder: a sudden leap in his big year (above his potential), given back over the next two
    const boom = arc === 'meteor' ? S.year - p.arc.y : null;
    if (boom === 0) {
      if (p.arc.pa == null) p.arc.pa = p.pa;
      g += 9 * frac * U.rand(0.8, 1.2);
    } else if (boom === 1 || boom === 2) g -= 4.5 * frac * U.rand(0.8, 1.2);
    Sea.applyGrowth(p, g);
    if (Math.random() < frac * 0.3) Sea.reposition(p);
    if ((boom === 1 || boom === 2) && p.arc.pa != null) p.pa = Math.max(p.arc.pa, p.ca); // the big year never becomes his new ceiling
    // Experience: in their late twenties and thirties players keep reading the game better
    const e = Sea.careerAge(p);
    if (e >= 26 && e <= 31)
      for (const k of ['positioning', 'composure', 'vision'])
        p.attrs[k] = Math.round(Math.min(20, p.attrs[k] + 0.12 * frac * Math.random() * 2) * 10000) / 10000;
  };
  // A player's game changes with his body, so his natural position can change: a winger who loses his pace becomes
  // a wide midfielder, a full-back moves inside, a striker drops into the playmaker's role. It happens when another
  // position he can already play (a neighbouring one) suits his attributes clearly better — more readily after 29,
  // when the legs go. The old position stays on as a second one.
  Sea.reposition = function (p) {
    if (p.pos === 'GK' || p.retired || W.age(p) < 18) return;
    const here = W.calcCA(p, p.pos),
      old = W.age(p) >= 29;
    let best = null,
      bv = 0;
    for (const t of D.POS) {
      if (t === p.pos || t === 'GK' || t === 'WB') continue; // (a wing-back slot is judged as a full-back's for anyone else)
      if (W.fitAt(p, t) < 0.82) continue;
      const gain = W.calcCA(p, t) - here;
      if (gain > bv) {
        bv = gain;
        best = t;
      }
    }
    if (!best || bv < (old ? 2.5 : 4)) return;
    const was = p.pos;
    (p.alt = p.alt || {})[was] =
      Math.round(Math.min(0.97, Math.max(0.88, ((D.FIT[best] || {})[was] || 0) + 0.06)) * 100) / 100;
    delete p.alt[best];
    if (p.alt && !Object.keys(p.alt).length) delete p.alt;
    if (!(W.FLANK.includes(was) && W.FLANK.includes(best))) delete p.side; // off the flank or onto it: his side is worked out afresh
    p.pos = best;
    Sea.logPosition(p, { from: was, to: best });
    W.refresh(p);
    if (W.ownPlayer(p))
      FM.News.add({
        type: 'club',
        title: `${W.name(p)} is now ${U.a(D.POS_NAME[best].toLowerCase())}`,
        body: `His game has changed: he suits the ${D.POS_NAME[best].toLowerCase()} role better now, and can still cover at ${D.POS_NAME[was].toLowerCase()}.`,
        clubId: W.userClub().id,
      });
  };
  // How fast each attribute fades with age (relative): legs first, then touch, and reading the game last
  const AGEING = {
    pace: 2,
    stamina: 1.6,
    strength: 0.7,
    workRate: 1.1,
    dribbling: 1.1,
    reflexes: 1.2,
    technique: 0.6,
    finishing: 0.7,
    tackling: 0.9,
    handling: 0.6,
    passing: 0.5,
    vision: 0.35,
    positioning: 0.4,
    composure: 0.3,
  };
  Sea.applyGrowth = function (p, dCA) {
    const w = D.POS_W[p.pos];
    const before = p.ca,
      tw = dCA > 0 ? FM.Training.attrW(p, FM.Training.weights(p)) : null; // training focus shapes what grows
    for (const k of D.ATTRS) {
      let d;
      // Secondary attributes develop too (nearly as fast), so a player grown in the simulation ends up shaped like a
      // generated player of the same ability. At 15% they fell ever further behind, and as academy products
      // replaced the generated players, defending (which leans on them) eroded and goals crept up season by season.
      if (dCA >= 0) d = (dCA / 5) * (w[k] ? U.rand(0.5, 1.5) : 0.9 * U.rand(0.5, 1.5)) * (tw ? tw(k) : 1);
      else d = (dCA / 5) * (AGEING[k] || 0.8) * (w[k] ? 1 : 0.5) * U.rand(0.5, 1.5);
      if ((k === 'reflexes' || k === 'handling') && p.pos !== 'GK') continue;
      if (p.pos === 'GK' && D.GK_OUTFIELD[k] && d > 0) continue; // keepers don't grow outfield skills
      // (four decimals: a day's growth is a few thousandths, so two would lose it, and sixteen make the state huge)
      p.attrs[k] = Math.round(U.clamp(p.attrs[k] + d, 1, 20) * 10000) / 10000;
    }
    W.refresh(p);
    if (p.ca > p.pa) p.pa = p.ca;
    p.lastGrowth = (p.lastGrowth || 0) + (p.ca - before);
  };

  // ---------- Youth intake ----------
  // Potential of academy prospects: mean rises with academy level (and a youth-focused club), plus rare wonderkids.
  // Tuned so each year's intake grows into an elite about as strong as the one it replaces (no inflation).
  Sea.YOUTH = { base: 51, perAcad: 4, youthClub: 4, sd: 6.5, wonder: 0.006 };
  // A nation's youth rating (about 50 for an average nation, higher for a nation that makes players): it moves a little every
  // season toward what the nation's clubs and national team are worth, and sets how good the academy intakes of its clubs are.
  // Starts from the same things; a nation never seen in a save starts there.
  const natClubs = (nat) => Object.values(FM.S.clubs).filter((c) => c.nat === nat && c.comp && !W.army(c));
  // (measured against the world's own averages, so 50 stays the average nation whatever the world looks like)
  let refMemo = { S: null, key: '', coef: 50, acad: 2.5 };
  const natRef = () => {
    const S = FM.S,
      key = `${S.year},${S.day}`;
    if (refMemo.S !== S || refMemo.key !== key) {
      const ts = Object.values(S.nteams || {}),
        cl = Object.values(S.clubs).filter((c) => c.comp && !W.army(c));
      refMemo = {
        S,
        key,
        coef: ts.length ? U.avg(ts, (t) => t.coef) : 50,
        acad: cl.length ? U.avg(cl, (c) => c.facilities.academy || 2) : 2.5,
      };
    }
    return refMemo;
  };
  const natTarget = (nat, prospects) => {
    const t = FM.S.nteams && FM.S.nteams['n_' + nat],
      cl = natClubs(nat),
      ref = natRef(),
      acad = cl.length ? U.avg(cl, (c) => c.facilities.academy || 2) : ref.acad;
    return U.clamp(
      50 +
        ((t ? t.coef : ref.coef) - ref.coef) * 0.45 +
        (acad - ref.acad) * 7 +
        Math.min(5, (prospects || 0) * 0.4) -
        1,
      15,
      95,
    );
  };
  Sea.youthRating = (nat) => {
    const S = FM.S;
    S.youthRate = S.youthRate || {};
    if (S.youthRate[nat] == null) S.youthRate[nat] = Math.round(natTarget(nat, 0) * 10) / 10;
    return S.youthRate[nat];
  };
  Sea.youthTrend = (nat) => (FM.S.youthTrend && FM.S.youthTrend[nat]) || 0;
  Sea.updateYouthRatings = function () {
    const S = FM.S,
      by = {};
    for (const p of Object.values(S.players))
      if (!p.retired && p.pa >= 75 && W.age(p) <= 21) by[p.nat] = (by[p.nat] || 0) + 1;
    S.youthTrend = {};
    for (const nat of D.nationCodes()) {
      const was = Sea.youthRating(nat),
        step = U.clamp((natTarget(nat, by[nat]) - was) * 0.25 + U.gauss(0, 0.8), -3, 3),
        now = U.clamp(Math.round((was + step) * 10) / 10, 15, 95);
      S.youthRate[nat] = now;
      S.youthTrend[nat] = Math.round((now - was) * 10) / 10;
      // the year's rating is kept for good (a nation's run of golden and lost generations)
      const h = ((S.youthHist = S.youthHist || {})[nat] = S.youthHist[nat] || [[S.year - 1, was]]);
      h.push([S.year, now]);
    }
  };
  Sea.youthHistory = (nat) => (FM.S.youthHist && FM.S.youthHist[nat]) || [];
  // A part of the world's youth rating: the average of its nations, with the average move this season
  Sea.regionYouth = (reg) => {
    const ns = D.SUBREGIONS[reg]
      ? D.SUBREGIONS[reg].split(' ').filter(D.nationOn)
      : D.nationCodes().filter((k) => D.NATIONS[k].region === reg);
    return { r: ns.length ? U.avg(ns, Sea.youthRating) : 50, d: ns.length ? U.avg(ns, Sea.youthTrend) : 0 };
  };
  // A youngster from an intake the manager does not want: he goes to the free agents (the academy's day of signings can be undone today)
  Sea.releaseYouth = function (p) {
    const S = FM.S;
    if (!p || !p.clubId) return false;
    if (W.isUser(p.clubId) && W.age(p) <= 21) {
      // (the account of who was let go, so a late bloomer can be spotted later)
      const st = (S.user.academyStats = S.user.academyStats || { made: 0, released: 0, ids: [] });
      st.released++;
      st.ids.push(p.id);
    }
    const sp = W.spell(p);
    if (sp) sp.to = S.year;
    p.clubId = null;
    p.team = undefined;
    p.listed = false;
    p.contract = S.year;
    p.freeSince = Sea.dayIndex();
    return true;
  };
  // A new academy player for a club: his ability and potential from the club's academy and his nation's youth strength, a wonderkid
  // now and then. Not yet in the world: the caller puts him there (an intake, or a youth trial). `clubId` null makes a trialist.
  Sea.academyPlayer = function (c, nat, clubId = c.id) {
    const Y = Sea.YOUTH,
      acad = c.facilities.academy || 2;
    const shift = Sea.youthRating(nat) - 50; // (a strong youth nation: a little more ability and potential, and more wonderkids)
    const pos = U.pick(['GK', 'CB', 'CB', 'FB', 'WB', 'DM', 'CM', 'CM', 'WM', 'AM', 'W', 'W', 'ST', 'ST']);
    const ca = Math.round(U.clamp(U.gauss(26 + acad * 3 + shift * 0.04, 4), 18, 48));
    let pa = Math.round(
      U.clamp(
        U.gauss(Y.base + acad * Y.perAcad + (c.identity === 'youth' ? Y.youthClub : 0) + shift * 0.1, Y.sd),
        ca + 8,
        94,
      ),
    );
    // Real wonderkids are rare: about 10 a year across the whole world
    if (Math.random() < Y.wonder * acad * U.clamp(1 + shift / 50, 0.4, 2)) pa = U.randi(83, 95);
    const p = W.genPlayer({ nat, pos, age: U.randi(15, 16), ca, pa, clubId, youthClub: clubId });
    p.career.apps = 0;
    p.career.goals = 0;
    p.contract = FM.S.year + 3;
    p.wage = 400;
    return p;
  };
  Sea.youthIntake = function () {
    const S = FM.S;
    Object.values(S.clubs).forEach((c) => {
      if (W.army(c) || c.dissolved) return; // the army's club has no academy, a folded club none left
      const acad = c.facilities.academy || 2;
      const n = 2 + Math.floor(acad / 2) + (c.identity === 'youth' ? 1 : 0);
      const made = [];
      // A club in a quick-simulated league makes no signings abroad, so its foreign share could only fall: when it stands below its
      // league's share the intake is drawn from the league's mix as for a grown player (a young signing from abroad, in effect)
      let short = 0;
      if (c.sim === 'minimal' && !W.isUser(c.id) && c.comp && S.natTarget && S.natTarget[c.comp] != null) {
        const sq = W.squad(c.id).filter((p) => !p.team);
        if (sq.length) short = S.natTarget[c.comp] - sq.filter((p) => p.nat !== c.nat).length / sq.length;
      }
      for (let i = 0; i < n; i++) {
        const nat = short > 0.02 && Math.random() < Math.min(1, short * 6) ? W.natFor(c, { age: 24 }) : W.youthNat(c);
        const p = Sea.academyPlayer(c, nat);
        S.players[p.id] = p;
        made.push(p);
      }
      // (the new intake goes straight into the youth sides: until the next season they would sit in the first-team squad, and a short
      // position there gets a fifteen-year-old a league game)
      if (made.length && FM.Youth && FM.Youth.assign) (W.rosterVer++, FM.Youth.assign(c));
      if (W.isUser(c.id)) {
        const st = (FM.S.user.academyStats = FM.S.user.academyStats || { made: 0, released: 0, ids: [] });
        st.made += made.length;
        FM.Stories.youthIntake(c, made);
      }
    });
  };

  // ---------- Youth trials ----------
  // Trials in a part of the world: a few young players of that region come to the academy for a look, and you sign the ones you want
  // (places permitting). It costs travel and staff time, more the further from home, and a club can hold them about once a month.
  Sea.TRIAL_DAYS = 30;
  Sea.trialRegions = function () {
    const seen = new Map();
    for (const [code, n] of Object.entries(D.NATIONS))
      if (n.region && D.nationOn(code)) seen.set(n.region, (seen.get(n.region) || 0) + 1);
    return [...seen.keys()].sort();
  };
  Sea.trialCost = function (c, region) {
    const home = D.NATIONS[c.nat] && D.NATIONS[c.nat].region;
    return U.roundMoney((region === home ? 15000 : 40000) * (1 + (c.facilities.academy || 2) * 0.1));
  };
  Sea.holdTrials = function (region) {
    const S = FM.S,
      c = W.userClub();
    if (!c || !FM.Youth.hasYouth(c)) return { ok: false, msg: 'Only a club with youth sides can hold trials.' };
    const last = S.user.youthTrialsAt;
    if (last && last.year === S.year && S.day - last.day < Sea.TRIAL_DAYS)
      return {
        ok: false,
        msg:
          'Your staff have only just finished trials: give it ' +
          U.plural(Sea.TRIAL_DAYS - (S.day - last.day), 'more day') +
          '.',
      };
    const cost = Sea.trialCost(c, region);
    if (c.balance < cost) return { ok: false, msg: 'Not enough money for the trip: ' + U.money(cost) + '.' };
    const nats = Object.keys(D.NATIONS).filter((n) => D.NATIONS[n].region === region && D.nationOn(n));
    if (!nats.length) return { ok: false, msg: 'Nobody to see there.' };
    c.balance -= cost;
    S.user.youthTrialsAt = { year: S.year, day: S.day };
    const made = [];
    for (let i = 0; i < 4; i++) {
      const nat = U.wpick(nats, (n) => Math.max(5, Sea.youthRating(n)));
      const p = Sea.academyPlayer(c, nat, null);
      p.youth = null;
      p.trialOf = c.id;
      p.contract = S.year;
      S.players[p.id] = p;
      made.push(p);
    }
    W.rosterVer++;
    FM.News.add({
      type: 'youth',
      trials: true,
      title: 'Youth trials: ' + U.plural(made.length, 'player') + ' from ' + (D.REGIONS[region] || region),
      body:
        'Your staff have been to ' +
        (D.REGIONS[region] || region) +
        ' and brought back ' +
        made.length +
        ' youngsters for a look. The reports are rough, and the academy has places for only so many: sign the ones you want, and the rest go home.',
      pids: made.map((p) => p.id),
      clubId: c.id,
    });
    return { ok: true, msg: 'The trials are held: see the feed.', cost };
  };
  Sea.signTrialist = function (p) {
    const c = W.userClub();
    if (!p || !p.trialOf || p.clubId) return { ok: false, msg: 'He is no longer there.' };
    if (FM.Youth.academyOf(c.id).length >= FM.Youth.places(c))
      return { ok: false, msg: 'The academy is full (' + FM.Youth.places(c) + ' places): release someone first.' };
    delete p.trialOf;
    p.youth = c.id;
    p.clubId = c.id;
    p.contract = FM.S.year + 3;
    p.wage = 400;
    W.startSpell(p, c.id);
    W.rosterVer++;
    FM.Youth.assign(c);
    return { ok: true, msg: W.short(p) + ' joins the academy.' };
  };
  Sea.passTrialist = function (p) {
    if (p && p.trialOf && !p.clubId) {
      delete FM.S.players[p.id];
      FM.W.rosterVer++;
    }
  };

  // ---------- Retirement and renewals ----------
  Sea.squadMedian = function (clubId) {
    const cas = W.squad(clubId)
      .map((p) => p.ca)
      .sort((a, b) => a - b);
    return cas.length ? cas[Math.floor(cas.length / 2)] : 0;
  };

  // What the world keeps of a retired player: enough for the Hall of Fame, legends returning as managers and
  // club all-time lists, and everyone's season-by-season history (the archive behind historical stats).
  Sea.retiredEntry = function (p) {
    const S = FM.S,
      great =
        p.career.apps >= 450 ||
        p.career.spells.some((s) => s.apps >= 200) ||
        p.cult >= 40 ||
        (p.intl && p.intl.caps >= 50);
    const r = {
      id: p.id,
      fn: p.fn,
      ln: p.ln,
      nat: p.nat,
      pos: p.pos,
      youth: p.youth,
      spells: p.career.spells
        .filter((s) => s.apps >= 10)
        .map(({ c, from, to, apps, goals }) => ({ c, from, to, apps, goals })),
      apps: p.career.apps,
      goals: p.career.goals,
      cult: p.cult,
      derbyGoals: p.derbyGoals,
      year: S.year - 1,
      lead: p.hid.lead,
      history: p.history,
    };
    if (great) Object.assign(r, { great: true, traits: p.traits, caps: (p.intl && p.intl.caps) || 0 });
    return r;
  };
  // Keep the list bounded in very long saves: the least remembered go first, never a legend, a manager-to-be,
  // or anyone who played for a club you have managed
  Sea.trimRetired = function (max = 50000) {
    const S = FM.S;
    if (S.retired.length <= max) return;
    const mine = new Set((S.user.history || []).map((h) => h.club).concat(S.user.clubId || []));
    const keep = (r) => r.great || r.became || r.spells.some((s) => mine.has(s.c));
    const worth = (r) => (r.apps || 0) + (r.goals || 0) * 2 + (r.cult || 0) * 5;
    const drop = S.retired
      .filter((r) => !keep(r))
      .sort((a, b) => worth(a) - worth(b))
      .slice(0, S.retired.length - max);
    const gone = new Set(drop);
    S.retired = S.retired.filter((r) => !gone.has(r));
  };

  // Chance a player retires this summer: age (keepers last longer), still good enough for his club,
  // a long injury late in a career, and professionalism
  // ---------- Club icons ----------
  // A long-server at his club (250+ appearances, or 8+ seasons and 150+): fans adore him, he takes less to stay,
  // and selling him is not forgiven
  Sea.isIcon = function (p) {
    const sp = p.clubId && W.spell(p);
    if (!sp || sp.loan || sp.c !== p.clubId) return false;
    return sp.apps >= 250 || (FM.S.year - sp.from >= 8 && sp.apps >= 150);
  };
  // A testimonial in his tenth season at your club: a full house, a lift for the fans, a little income
  Sea.testimonials = function () {
    const S = FM.S,
      c = W.userClub();
    if (!c) return;
    for (const p of W.squad(c.id)) {
      const sp = W.spell(p);
      if (!sp || sp.loan || sp.c !== c.id || S.year - sp.from !== 9 || sp.apps < 150 || p.testimonial) continue;
      p.testimonial = S.year;
      const gate = U.roundMoney((c.stadium ? c.stadium.cap : 20000) * 25);
      c.balance += gate;
      c.fanMood = Math.min(100, c.fanMood + 3);
      FM.News.add({
        type: 'club',
        title: `Testimonial for ${W.name(p)}: a full house says thank you`,
        body: `Ten seasons and ${U.plural(sp.apps, 'appearance')} for ${c.name}. The stadium sold out to honour him, raising ${U.money(gate)}.`,
        pid: p.id,
        clubId: c.id,
      });
    }
  };
  // Players already at elite level (75+) grow at half the usual rate: without it the world's top 200 gained ~0.4
  // ability a season (calibrated: trend +0.18, top-100 age 26.6 over six seasons)
  Sea.ELITE = { from: 75, growth: 0.4 };
  // Older legs recover more slowly between matches: fitness points less recovered per day for each year past 29.
  // Veterans get rested more often, so over-30s' share of minutes stays steady (calibrated: 3 → 20–27%, 5 → 18–26%)
  Sea.AGE_RECOVERY = 5;
  Sea.FA_RETIRE = { from: 32, perYear: 0.18, weak: 0.3, min: 0.05 }; // unattached veterans' chance of retiring each summer
  Sea.RETIRE_TOP = 1; // retirement chance multiplier for players at top-flight clubs
  Sea.retireChance = function (p) {
    const a = W.age(p) - (p.pos === 'GK' ? 2 : 0);
    if (a < 32) return 0;
    let r = [0.02, 0.05, 0.12, 0.24, 0.38, 0.52, 0.68][a - 32] ?? 0.9;
    const c = p.clubId && FM.S.clubs[p.clubId];
    if (c) {
      const gap = p.ca - Sea.squadMedian(c.id);
      r *= gap >= 4 ? 0.7 : gap >= -3 ? 0.9 : 1.5;
    }
    if (c && FM.S.comps[c.comp] && FM.S.comps[c.comp].tier === 1) r *= Sea.RETIRE_TOP;
    if (p.inj && (p.inj.out || 0) >= 12) r *= 1.8;
    if (p.hid.prof >= 15) r *= 0.8;
    if (p.arc && p.arc.k === 'ageless') r *= 0.35;
    return Math.min(0.95, r);
  };
  // AI clubs renewing an expiring contract: younger squad players usually, veterans (one year at a time) only
  // while they are still clearly good enough — which is how most careers wind down before retirement
  // Veterans (31+): renewed while clearly good enough (ability over the squad median by more than age - gapAge),
  // otherwise only by chance; a club icon usually gets another year
  Sea.VET = { gapAge: 30, chance: 0.15, icon: 0.6 };
  Sea.aiRenews = function (p, c) {
    const a = W.age(p),
      gap = p.ca - Sea.squadMedian(c.id);
    if (a < 31) return c.sim === 'minimal' || (gap >= -2 ? Math.random() < 0.92 : Math.random() < 0.45);
    if (Sea.isIcon(p) && Math.random() < Sea.VET.icon) return true;
    return gap >= a - Sea.VET.gapAge || Math.random() < (c.sim === 'minimal' ? 0.4 : Sea.VET.chance);
  };
  // A club's greatest servants sometimes have the ground named after them when they retire: 250 games or more for one club,
  // a club that has not renamed its ground before. The old name is kept (stadium.was); only your own club's is in the news.
  Sea.groundNamedAfter = function (p) {
    const S = FM.S,
      sp = p.career.spells.reduce(
        (best, s) => {
          const apps = p.career.spells.filter((x) => x.c === s.c).reduce((a, x) => a + x.apps, 0);
          return apps > best.apps ? { c: s.c, apps } : best;
        },
        { c: null, apps: 0 },
      );
    const c = sp.c && S.clubs[sp.c];
    if (!c || !c.stadium || c.stadium.was || sp.apps < 250 || Math.random() >= 0.2) return null;
    const st = FM.Records.stadium(c);
    st.hist.push([S.year, `Renamed after ${p.fn} ${p.ln}`, st.cap]); // (the ground's history, beside its expansions)
    c.stadium.was = c.stadium.name;
    c.stadium.name = `${p.fn} ${p.ln} Stadium`;
    if (W.isUser(c.id))
      FM.News.add({
        type: 'club',
        title: `${c.stadium.was} is renamed after ${W.name(p)}`,
        body: `${c.name} honour ${p.fn} ${p.ln} (${U.plural(sp.apps, 'game')} for the club) by naming the ground after him.`,
        clubId: c.id,
      });
    return c.stadium.name;
  };
  Sea.retire = function (p) {
    const S = FM.S;
    p.retired = true;
    const sp = W.spell(p);
    if (sp) sp.to = S.year - 1;
    const notable = p.career.apps >= 380 || p.career.spells.some((s) => s.apps >= 60);
    if (notable) {
      const entry = Sea.retiredEntry(p);
      S.retired.push(entry);
      FM.Stories.retirement(p);
      if (entry.great && FM.Media) FM.Media.addPundit(p, entry);
      Sea.groundNamedAfter(p);
    }
    delete S.players[p.id];
  };
})();
