// News feed + emergent stories. Everything the world does surfaces here as cards, not emails.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W;

  // News about your club and news about the wider game are capped separately (100 each), so a busy transfer
  // window can't push your own club's stories off the end; a decision still waiting on you is kept over older items
  const CLUB_TYPES = [
    'press',
    'bid',
    'report',
    'youth',
    'dressing',
    'board',
    'meeting',
    'medical',
    'contracts',
    'desk',
  ];
  FM.News = {
    CAP: 100,
    // About your club: its own news, and decisions and reports for you (a bid names the bidding club)
    isClub: (n, clubId) => (clubId != null && n.clubId === clubId) || CLUB_TYPES.includes(n.type),
    isOpen: (n) =>
      (n.type === 'bid' && n.data && n.data.status === 'open') ||
      ((n.type === 'press' || n.type === 'meeting' || n.type === 'medical' || n.type === 'desk') && !n.resolved) ||
      (n.type === 'youth' && n.intake && !n.done),
    trim(S) {
      const cid = S.user && S.user.clubId;
      // open decisions take their club places first; the oldest other club items make room for them
      // (the rare stories of the world, a club liquidated or in administration, a ban, keep their own places, up to 60, so a day of
      // ordinary transfer news does not push them out of the feed: they are marked keep)
      let club = S.news.filter(FM.News.isOpen).length,
        world = 0,
        big = 0;
      S.news = S.news.filter((n) =>
        FM.News.isOpen(n)
          ? true
          : FM.News.isClub(n, cid)
            ? ++club <= FM.News.CAP
            : n.keep && ++big <= 60
              ? true
              : ++world <= FM.News.CAP,
      );
    },
    // What you follow (S.user.follow): clubs, players, competitions and nations whose news comes into your feed
    follows() {
      const u = FM.S.user;
      if (!u) return { clubs: [], players: [], comps: [], nations: [] };
      return (u.follow = u.follow || { clubs: [], players: [], comps: [], nations: [] });
    },
    followed(n) {
      const f = FM.News.follows(),
        S = FM.S;
      if (!f.clubs.length && !f.players.length && !f.comps.length && !f.nations.length) return false;
      if (n.clubId && f.clubs.includes(n.clubId)) return true;
      if (n.pid && f.players.includes(n.pid)) return true;
      const c = n.clubId && S.clubs[n.clubId];
      if (c && c.comp && f.comps.includes(c.comp)) return true;
      if (n.comp && f.comps.includes(n.comp)) return true;
      const p = n.pid && S.players[n.pid];
      if (p && f.nations.includes('n_' + p.nat) && /international|national|caps?\b|debut/i.test(n.title || ''))
        return true;
      if (n.deals) return n.deals.some((d) => (d.c && f.clubs.includes(d.c)) || (d.pid && f.players.includes(d.pid)));
      return false;
    },
    CALM_DAYS: 6,
    // A new career's first days: no match played yet and the first days of the year (a world made with thirty seasons of history
    // has an archive, so the archive cannot tell a new career from an old one)
    calm() {
      const S = FM.S,
        u = S.user;
      return (
        S.day < FM.News.CALM_DAYS &&
        !!u &&
        !(u.stats && u.stats.games) &&
        (!u.joinedClubYear || u.joinedClubYear === S.year)
      );
    },
    add(n) {
      const S = FM.S;
      // The day's ordinary transfers and loans elsewhere go into one Transfer round-up (big deals keep their own
      // story, and so does a move by a player or club you follow)
      if (n.type === 'transfer' && !n.big && !FM.News.isClub(n, S.user && S.user.clubId) && !FM.News.followed(n)) {
        let r = S.news.find((x) => x.type === 'roundup' && x.day === S.day && x.year === S.year);
        if (!r) {
          r = {
            id: FM.nextId('n'),
            day: S.day,
            year: S.year,
            read: FM.News.calm(),
            type: 'roundup',
            deals: [],
          };
          S.news.unshift(r);
          if (S.news.length > 2 * FM.News.CAP) FM.News.trim(S);
        }
        r.deals.push({ t: n.title, pid: n.pid, c: n.clubId });
        r.title = `Transfer round-up: ${r.deals.length} deal${r.deals.length === 1 ? '' : 's'}`;
        r.read = FM.News.calm();
        return r;
      }
      // The same press question is not put twice within weeks (it showed once answered and once waiting): the one already there stands
      if (n.type === 'press') {
        const key = n.q || n.body || n.title;
        const same = S.news.find(
          (x) => x.type === 'press' && x.year === S.year && S.day - x.day < 40 && (x.q || x.body || x.title) === key,
        );
        if (same) return same;
      }
      // A calm first feed: in a new career's first weeks, the world's news (other clubs, other leagues) arrives already read,
      // so a new manager is not met by an unread count in the hundreds; their own club and anything needing a reply count as usual
      const calm =
        FM.News.calm() &&
        ['headline', 'world', 'brief', 'award', 'story', 'transfer', 'roundup', 'rumour'].includes(n.type) &&
        !FM.News.isClub(n, S.user && S.user.clubId) &&
        !FM.News.followed(n);
      const item = { id: FM.nextId('n'), day: S.day, year: S.year, read: calm, ...n };
      S.news.unshift(item);
      if (S.news.length > 2 * FM.News.CAP) FM.News.trim(S);
      return item;
    },
  };

  const DEMONYM = {
    ENG: 'English',
    BRA: 'Brazilian',
    ARG: 'Argentine',
    JPN: 'Japanese',
    KSA: 'Saudi',
    KOR: 'Korean',
    THA: 'Thai',
    SRB: 'Serbian',
    FRA: 'French',
    ESP: 'Spanish',
    NGA: 'Nigerian',
    SGP: 'Singaporean',
    MYS: 'Malaysian',
    VIE: 'Vietnamese',
    IDN: 'Indonesian',
    PHI: 'Filipino',
    RSA: 'South African',
    POR: 'Portuguese',
    NED: 'Dutch',
    GER: 'German',
    BEL: 'Belgian',
    IRL: 'Irish',
    SCO: 'Scottish',
    WAL: 'Welsh',
    URU: 'Uruguayan',
    COL: 'Colombian',
    SEN: 'Senegalese',
    GHA: 'Ghanaian',
    CIV: 'Ivorian',
    MAR: 'Moroccan',
    USA: 'American',
    DEN: 'Danish',
    NOR: 'Norwegian',
    CRO: 'Croatian',
    ITA: 'Italian',
    MEX: 'Mexican',
    TUR: 'Turkish',
    CZE: 'Czech',
    GRE: 'Greek',
    POL: 'Polish',
    AUT: 'Austrian',
    SUI: 'Swiss',
    AUS: 'Australian',
    HUN: 'Hungarian',
  };
  const NOUN = {
    GK: 'goalkeeper',
    CB: 'centre-back',
    FB: 'full-back',
    DM: 'midfielder',
    CM: 'midfielder',
    AM: 'playmaker',
    W: 'winger',
    WM: 'wide midfielder',
    WB: 'wing-back',
    ST: 'striker',
  };
  const PAPERS = ['The Daily Touchline', 'Football Weekly', 'The Terrace Times', 'Evening Sports Post'];
  const describe = (p) =>
    DEMONYM[p.nat]
      ? `${W.age(p)}-year-old ${DEMONYM[p.nat]} ${NOUN[p.pos]}`
      : `${W.age(p)}-year-old ${NOUN[p.pos]} from ${D.NATIONS[p.nat].name}`;
  FM.Stories = { describe, DEMONYM, NOUN };
  const St = FM.Stories;
  // The mark a tally went past in going from `before` to `after`, if any
  St.crossed = (before, after, marks) => marks.find((m) => before < m && after >= m) || 0;
  const C = (id) => FM.S.clubs[id];
  const P = (id) => FM.S.players[id];

  // ---------- after the user's match ----------
  St.userMatch = function (fx, m, side) {
    const S = FM.S,
      r = fx.res,
      me = m.sides[side],
      op = m.sides[1 - side];
    const club = me.club,
      opp = op.club;
    const gf = me.goals,
      ga = op.goals;
    const won = gf > ga || (r.pens && r.pens[side] > r.pens[1 - side]);
    const lost = ga > gf || (r.pens && r.pens[side] < r.pens[1 - side]);
    const score = `${r.hg}–${r.ag}`;
    const myGoals = r.goals.filter((g) => g.side === side);
    const ratings = Object.entries(me.rating)
      .filter(([pid]) => me.mins[pid] >= 30)
      .sort((a, b) => b[1] - a[1]);
    const best = P(ratings[0][0]),
      worst = P(ratings[ratings.length - 1][0]);
    const scorerCount = {};
    myGoals.forEach((g) => (scorerCount[g.pid] = (scorerCount[g.pid] || 0) + 1));
    const hat = Object.entries(scorerCount).find(([, n]) => n >= 3);
    const upset = won && opp.rep - club.rep >= 10;
    const lateWinner = won && myGoals.length && parseInt(myGoals[myGoals.length - 1].min) >= 85 && gf - ga === 1;
    const wasBehind = m.events.some(
      (e) => e.k === 'goal' && ((side === 0 && e.score[1] > e.score[0]) || (side === 1 && e.score[0] > e.score[1])),
    );
    const comeback = won && wasBehind;
    const mgr = S.user.name.split(' ').pop();

    // Headline
    let h;
    if (m.derby && won)
      h = U.pick([
        `${club.name} rule the ${club.city} streets`,
        `Derby delight: ${club.name} silence their rivals`,
        `${club.name} claim ${m.derby ? C(club.rival).city : ''} bragging rights`,
      ]);
    else if (m.derby && lost) h = U.pick([`Derby misery for ${club.name}`, `Humiliation: ${opp.name} win the derby`]);
    else if (upset)
      h = U.pick([
        `${club.name} stun ${opp.name}`,
        `Giant-killing! ${club.name} topple ${opp.name}`,
        `Shock result as ${opp.name} fall to ${club.name}`,
      ]);
    else if (hat) h = `${W.name(P(hat[0]))} hat-trick fires ${club.name} to victory`;
    else if (comeback)
      h = U.pick([
        `Never write them off: ${club.name} complete stunning comeback`,
        `From behind to glory — ${club.name} fight back`,
      ]);
    else if (lateWinner)
      h = `Late drama! ${W.name(P(myGoals[myGoals.length - 1].pid))} wins it in the ${myGoals[myGoals.length - 1].min}`;
    else if (won && gf - ga >= 3) h = `${club.name} run riot against ${opp.name}`;
    else if (won)
      h = U.pick([
        `${club.name} edge past ${opp.name}`,
        `${W.name(best)} inspires ${club.name} win`,
        `Job done for ${club.name}`,
      ]);
    else if (lost && ga - gf >= 3)
      h = U.pick([`Alarm bells? ${club.name} thrashed by ${opp.name}`, `${club.name} humbled ${score}`]);
    else if (lost)
      h = U.pick([`${club.name} fall to ${opp.name}`, `Frustration for ${mgr} as ${club.name} lose again`]);
    else h = U.pick([`Honours even between ${club.name} and ${opp.name}`, `${club.name} held by ${opp.name}`]);
    const xgLine = `xG ${me.xg.toFixed(2)}–${op.xg.toFixed(2)}`;
    FM.News.add({
      type: 'headline',
      paper: U.pick(PAPERS),
      title: h,
      body: `${C(fx.h).name} ${score}${r.pens ? ` (${r.pens[0]}–${r.pens[1]} pens)` : ''} ${C(fx.a).name}. ${xgLine}. Player of the match: ${W.name(P(r.motm))}.`,
      clubId: club.id,
      fxId: fx.id,
    });

    // Fan reactions
    const posts = [];
    const handles = U.shuffle([
      `@${club.short}_ultras`,
      `@${club.city}Loyal`,
      `@${U.pick(D.NATIONS.ENG.fn)}${U.randi(10, 99)}_${club.short}`,
      `@${club.name.split(' ').pop()}Faithful`,
      `@TheRealTerraceTalk`,
      `@${club.city}Til1Die`,
      `@${club.short}Terrace${U.randi(1, 99)}`,
      `@${club.city}Lad${U.randi(70, 99)}`,
      `@Season_Ticket_${club.short}`,
      `@${club.short}Podcast`,
      `@${club.name.split(' ')[0]}Mad`,
      `@Proper${club.short}Fan`,
      `@${U.pick(D.NATIONS.ENG.fn)}_${club.city}`,
    ]);
    const handle = () => handles.pop() || `@fan${U.randi(100, 999)}`;
    const fill = (t) =>
      t
        .replace('{best}', W.short(best))
        .replace('{worst}', W.short(worst))
        .replace('{score}', score)
        .replace('{ticket}', U.money(50))
        .replace('{mgr}', mgr)
        .replace('{opp}', opp.name)
        .replace('{rival}', opp.name);
    const xiAvg = (sd) => U.avg(sd.xi.filter(Boolean), (p) => p.ca);
    const exp = FM.Season.expected(xiAvg(me), xiAvg(op), side === 0, !!fx.neutral),
      surprise = (won ? 1 : lost ? 0 : 0.5) - exp;
    const pool =
      won && exp >= 0.65
        ? [
            'Job done. Never in doubt',
            '{score}, as it should be. On to the next one',
            'Professional. {best} was different class',
            'Expected the three points and got them. No complaints',
          ]
        : lost && exp <= 0.35
          ? [
              'Always going to be tough against {opp}. Heads up',
              'Lost, but we gave them a game. Nothing to be ashamed of',
              "{opp} are a level above us right now. That's football",
              "Didn't expect much from this one tbh. Bigger games coming",
            ]
          : !won && !lost && exp <= 0.45
            ? [
                "A point against {opp}? I'll take that all day",
                'Great point. {best} was immense',
                'Nobody gave us a chance. Proud of the lads today',
                "That's a point gained, not two dropped",
              ]
            : won
              ? [
                  'What a performance!!! {best} you absolute legend',
                  "{score}. GET IN!!! {mgr} knows exactly what he's doing",
                  "Best I've seen us play in years. Proper football",
                  '{best} is levels above this league. Do NOT sell him.',
                  'Three points, clean shirts, happy days',
                ]
              : lost
                ? [
                    "Embarrassing. {worst} shouldn't be anywhere near the XI",
                    '{mgr} out? Too early to say but that was dire.',
                    'Nothing about that was good enough. Nothing.',
                    "Players don't look like they care",
                    'Paid {ticket} to watch that. Never again (see you next week)',
                  ]
                : [
                    "Point's a point I suppose",
                    "Should've won that. {worst} was poor again.",
                    'xG says we deserved more. Frustrating.',
                    '{best} was the only one who turned up today',
                  ];
    // The club's regular fan accounts each have a voice: the ultra reacts to the match, the optimist finds the bright
    // side, the doom-monger the cloud, the numbers man quotes the xG
    const xgMe = me.xg.toFixed(1),
      xgOp = op.xg.toFixed(1),
      unlucky = !won && me.xg > op.xg + 0.5,
      lucky = !lost && op.xg > me.xg + 0.5;
    const early = FM.Season.gamesPlayed(club.id) <= 3; // (nothing has been going on "for weeks" after one game)
    const say = {
      opt: won
        ? early
          ? ['What a start. This team is going places', 'A win on the board. {mgr} has this right']
          : ['Another win. This team is going places', 'Every week it clicks a bit more. {mgr} has this right']
        : lost
          ? early
            ? [
                'One bad day. We go again — this squad is better than that',
                "Heads up, lads. It's early, plenty of season left",
              ]
            : [
                'One bad day. We go again — this squad is better than that',
                'Heads up, lads. We have been brilliant for weeks',
              ]
          : ["Plenty to build on. We'll win the next one", 'A point and a lot of positives'],
      doom: won
        ? ["Won, but we'll be punished for that defending eventually", 'Enjoy it. {worst} will cost us soon enough']
        : lost
          ? ['Typical. I said it would end like this', 'Season over. See you in the cup, I guess']
          : ['A point. Of course. Never a win when we need one', "That's two points thrown away, not one gained"],
      nerd: lucky
        ? [
            `xG ${xgMe}–${xgOp}. We got away with one there`,
            `${won ? 'Won' : 'Got a point'} on xG ${xgMe} to ${xgOp}? Take it, but it won't last`,
          ]
        : unlucky
          ? [
              `xG ${xgMe}–${xgOp} and nothing to show for it. That's variance, not form`,
              `We created more (xG ${xgMe}–${xgOp}). Keep doing it and the results come`,
            ]
          : [`xG ${xgMe}–${xgOp}: about what that game deserved`, `Fair result by xG (${xgMe}–${xgOp})`],
    };
    const ultra = U.pick(pool);
    posts.push(
      { h: `@${club.short}_ultras`, t: fill(ultra), likes: U.randi(40, 2400) },
      { h: `@AlwaysBelieve${club.short}`, t: fill(U.pick(say.opt)), likes: U.randi(12, 900) },
      { h: `@Typical${club.short}`, t: fill(U.pick(say.doom)), likes: U.randi(12, 1400) },
      { h: `@xG_${club.short}`, t: fill(U.pick(say.nerd)), likes: U.randi(8, 600) },
    );
    if (m.derby) {
      posts.unshift({
        h: handle(),
        t: won
          ? 'DERBY DAY!!! {rival} fans are awfully quiet tonight'
          : "Worst day of the season. Can't show my face at work tomorrow.",
        likes: U.randi(800, 9000),
      });
      posts.push({
        h: `@${opp.short}_Faithful`,
        t: won ? 'Ref gifted them that. Enjoy it while it lasts.' : 'Our city',
        likes: U.randi(300, 5000),
        rival: true,
      });
      posts[0].t = fill(posts[0].t);
    }
    FM.News.add({
      type: 'social',
      title: `Fans react: ${club.name} ${gf}–${ga} ${opp.name}`,
      posts,
      clubId: club.id,
      mood: surprise > 0.15 ? 'up' : surprise < -0.15 ? 'down' : 'flat',
    });

    // Shareable story cards
    const kid = (p) => W.age(p) <= 20;
    Object.keys(me.mins).forEach((pid) => {
      const p = P(pid),
        sp = W.spell(p);
      const scored = scorerCount[pid];
      if (sp && sp.apps === 1 && scored && (sp.signed || p.career.apps === 1)) {
        St.share({
          kicker: 'DEBUT',
          title: `${describe(p)} scores on debut`,
          sub: `${W.name(p)} marks his first game for ${club.name} with ${scored > 1 ? scored + ' goals' : 'a goal'}.`,
          big: scored > 1 ? `${scored}` : 'ball',
          clubId: club.id,
          pid,
        });
      } else if (p.youth === club.id && p.career.apps === 1 && kid(p)) {
        St.share({
          kicker: 'ACADEMY',
          title: `${W.age(p)}-year-old academy graduate makes debut`,
          sub: `${W.name(p)} steps up from the ${club.name} academy${p.nat === club.nat ? ': a local boy in the first team' : ''}.${me.rating[pid] >= 7 ? ' A composed display.' : ''}${U.chance(0.4) ? ' His family are in the stand.' : ''}`,
          big: `#${S.user.stats.youthDebuts}`,
          clubId: club.id,
          pid,
        });
      }
      // an academy graduate's first senior goal (not on his debut: that has its own card)
      if (p.youth === club.id && scored && kid(p) && p.career.apps > 1 && p.career.goals === scored)
        St.share({
          kicker: 'ACADEMY',
          title: `${W.name(p)} scores his first senior goal`,
          sub: `The ${W.age(p)}-year-old came through the ${club.name} academy${p.nat === club.nat ? ': a local boy' : ''}.`,
          big: 'ball',
          clubId: club.id,
          pid,
        });
      const ms = [100, 200, 300, 400, 500, 600, 700];
      if (ms.includes(p.career.apps))
        St.share({
          kicker: 'MILESTONE',
          title: `${W.name(p)} reaches ${p.career.apps} career games`,
          sub: `${U.plural(W.age(p), 'year')} old and still going.`,
          big: String(p.career.apps),
          clubId: club.id,
          pid,
        });
      if (sp && [50, 100, 150, 200, 250, 300].includes(sp.apps))
        St.share({
          kicker: 'CLUB LEGEND',
          title: `${U.plural(sp.apps, 'game')} for ${club.name}`,
          sub: `${W.name(p)} — ${U.plural(sp.goals, 'goal')} for the club so far.`,
          big: String(sp.apps),
          clubId: club.id,
          pid,
        });
      // goals: the club's mark first, else the career's (one card for one goal)
      const forClub = scored && sp && St.crossed(sp.goals - scored, sp.goals, [50, 100, 150, 200, 250, 300]),
        inAll = scored && St.crossed(p.career.goals - scored, p.career.goals, [100, 200, 300, 400, 500]);
      if (forClub || inAll)
        St.share({
          kicker: 'MILESTONE',
          title: forClub
            ? `${U.plural(forClub, 'goal')} for ${club.name}`
            : `${W.name(p)} scores career goal number ${inAll}`,
          sub: forClub
            ? `${W.name(p)} gets there in ${U.plural(sp.apps, 'game')}.`
            : `${U.plural(p.career.apps, 'game')} it has taken, at ${U.plural(W.age(p), 'year')} old.`,
          big: String(forClub || inAll),
          clubId: club.id,
          pid,
        });
    });
    if (hat)
      St.share({
        kicker: 'HAT-TRICK',
        title: `${W.name(P(hat[0]))} hits a hat-trick`,
        sub: `${club.name} ${gf}–${ga} ${opp.name}`,
        big: `${hat[1]}`,
        clubId: club.id,
        pid: hat[0],
      });
    if (upset)
      St.share({
        kicker: 'UPSET',
        title: `${club.name} shock ${opp.name}`,
        sub: `${score} — ${opp.rep - club.rep >= 25 ? 'a huge' : 'a big'} reputation gap overturned.`,
        big: `${gf}–${ga}`,
        clubId: club.id,
      });
    if (m.derby && won)
      St.share({
        kicker: 'DERBY',
        title: `${club.name} win ${U.theName(club.derby)}`,
        sub: `${W.name(best)} the hero as ${club.name} beat ${opp.name} ${gf}–${ga}.`,
        big: `${gf}–${ga}`,
        clubId: club.id,
      });

    // Dressing room
    const leader = W.squad(club.id)
      .filter((p) => W.hasTrait(p, 'Leader'))
      .sort((a, b) => b.career.apps - a.career.apps)[0];
    if (lost && ga - gf >= 2 && leader)
      FM.News.add({
        type: 'dressing',
        title: `${W.name(leader)} calls a players-only meeting`,
        body: `"That's not who we are. Everyone in this room needs to look at themselves." — the squad's morale steadies.`,
        pid: leader.id,
        clubId: club.id,
      });
    if (lost && ga - gf >= 2 && leader) W.squad(club.id).forEach((p) => (p.morale = Math.min(100, p.morale + 3)));

    // Press conference (interactive): a question about the moment (a run of results, the board, a rumour, the
    // kids) when one fits, else about the game
    const topical = St.pressQuestion(club);
    if (topical && Math.random() < 0.35 && !S.news.some((n) => n.type === 'press' && !n.resolved))
      FM.News.add({ type: 'press', title: 'Post-match press conference', clubId: club.id, ...topical });
    else if (
      (m.derby || upset || Math.abs(gf - ga) >= 3 || Math.random() < 0.12) &&
      !S.news.some((n) => n.type === 'press' && !n.resolved)
    ) {
      const q = lost
        ? `That's a tough one to take. Is your position under threat?`
        : won
          ? `A big result. Can this team go all the way this season?`
          : `A point today — satisfied?`;
      FM.News.add({
        type: 'press',
        title: 'Post-match press conference',
        body: q,
        clubId: club.id,
        choices: lost
          ? [
              {
                label: 'Back the players',
                fx: { morale: 4, board: -1 },
                reply: 'The squad appreciate the public support.',
              },
              { label: 'Take responsibility', fx: { board: 2, fans: 3 }, reply: 'Fans respect the honesty.' },
              {
                label: 'Blame the referee',
                fx: { fans: 4, board: -3 },
                reply: 'The fans love it. The federation is less impressed.',
              },
            ]
          : won
            ? [
                { label: 'Stay humble', fx: { board: 2, morale: 1 }, reply: 'A measured response. The board approve.' },
                {
                  label: 'Talk up the title',
                  fx: { fans: 6, morale: 3, board: -2 },
                  reply: 'The fans are dreaming. Expectations just rose.',
                },
                {
                  label: 'Praise the academy',
                  fx: { fans: 3, youth: 5 },
                  reply: 'The youngsters walk a little taller.',
                },
              ]
            : [
                { label: 'We deserved more', fx: { morale: 2 }, reply: 'The players agree.' },
                { label: 'A fair result', fx: { board: 1 }, reply: 'Sensible.' },
              ],
      });
    }
    if (W.isUser(club.id)) St.narrative(won ? 'W' : lost ? 'L' : 'D', club);
  };

  // Journalists' questions for the moment you're in. Each returns { body, pid?, choices } or null.
  St.PRESS_BANK = [
    (c) => {
      const r = c.recent || [];
      if (r.length < 3 || r.slice(-3).some((x) => x !== 0)) return null;
      return {
        body: 'Three defeats in a row. Is the dressing room still with you?',
        choices: [
          { label: 'Back the players', fx: { morale: 3, board: -1 }, reply: 'The squad close ranks behind you.' },
          {
            label: 'Demand a reaction',
            fx: { morale: -1, board: 2 },
            reply: 'A message heard loud and clear, inside and outside the club.',
          },
          {
            label: 'Point to the injuries',
            fx: { fans: -2 },
            reply: 'Some sympathy, and some eye-rolling in the stands.',
          },
        ],
      };
    },
    (c) => {
      const r = c.recent || [];
      if (r.length < 3 || r.slice(-3).some((x) => x !== 1)) return null;
      return {
        body: "Three wins on the bounce. What's changed?",
        choices: [
          { label: 'Credit the players', fx: { morale: 3 }, reply: 'The players lap it up.' },
          { label: 'One game at a time', fx: { board: 1 }, reply: 'Measured. The board like it.' },
          {
            label: "We're only getting started",
            fx: { fans: 5, board: -1 },
            reply: 'The fans are dreaming. So are the papers.',
          },
        ],
      };
    },
    (c) => {
      if ((c.boardConf ?? 60) >= 40) return null;
      return {
        body: 'The board are said to be losing patience. Are you worried about your job?',
        choices: [
          {
            label: 'I have their backing',
            fx: { board: -2, fans: 1 },
            reply: 'Bold. The board may see it differently.',
          },
          { label: 'Results will answer it', fx: { board: 2 }, reply: 'The right tone for the boardroom.' },
          { label: "I won't discuss it", fx: {}, reply: 'The story runs anyway.' },
        ],
      };
    },
    (c) => {
      const p = W.squad(c.id)
        .filter((q) => !q.loan && W.interest(q) >= 2)
        .sort((a, b) => b.value - a.value)[0];
      if (!p) return null;
      return {
        body: `There's talk of interest in ${W.name(p)}. Is he for sale?`,
        pid: p.id,
        choices: [
          { label: 'Not for sale', fx: { fans: 3, player: 4 }, reply: `${W.short(p)} is glad to hear it.` },
          { label: 'Everyone has a price', fx: { player: -6, board: 1 }, reply: `${W.short(p)} reads it as a hint.` },
          { label: 'No comment', fx: {}, reply: 'The rumours carry on.' },
        ],
      };
    },
    (c) => {
      const kid = W.squad(c.id).find(
        (q) => W.age(q) <= 20 && q.season.apps >= 3 && q.form.length && U.avg(q.form) >= 7,
      );
      if (!kid) return null;
      return {
        body: `${W.name(kid)} has been excellent. How good can he become?`,
        pid: kid.id,
        choices: [
          { label: 'The sky is the limit', fx: { player: 4, fans: 2 }, reply: `${W.short(kid)} grows another inch.` },
          {
            label: "Let's not get carried away",
            fx: { player: 1, board: 1 },
            reply: 'Keeping his feet on the ground.',
          },
        ],
      };
    },
  ];
  St.pressQuestion = function (c) {
    // (the bank in stories.js, and the wider one in media.js: results, injuries, transfers, rivalries, youth, the board, the
    // press itself, international duty)
    for (const q of U.shuffle([...St.PRESS_BANK, ...((FM.Media && FM.Media.PRESS_BANK) || [])])) {
      const r = q(c);
      if (r) return r;
    }
    return null;
  };
  // Before a big game (a derby, a knockout tie, a top side): the pre-match press conference. Mind games can
  // lift your players or fire up theirs (FM.Match reads S.user.preMatch).
  // Meeting the world: in your first season the feed explains what a new manager does not know yet, one thing at a time.
  // The first derby gets a preview, a club you meet for the first time gets a card, and the early weeks put one star
  // and one wonderkid of the league in front of you
  St.introMatch = function (c, opp) {
    const s = FM.S,
      it = s.intro;
    if (!it || it.year !== s.year || !opp || opp.sim === 'nation') return;
    const asst = FM.Staff.get('assistant');
    // (from the club itself, which is saved; a club founded this year has no old quarrel to speak of)
    const founded = (id) => (s.clubs[id].founded < s.year ? s.clubs[id].founded : null);
    if (c.rival === opp.id) {
      if (it.derby) return;
      it.derby = true;
      const a = founded(c.id),
        b = founded(opp.id);
      FM.News.add({
        type: 'club',
        title: `Derby week: ${U.theName(c.derby)}`,
        body: `${opp.name} are ${U.ordinal(W.position(opp.id))} in the table, you are ${U.ordinal(W.position(c.id))}, and neither will care. ${a && b ? `The clubs were founded in ${a} and ${b}, and the towns have been arguing ever since. ` : ''}Win it and the fans forgive a lot; lose it and they remember for years.\n\n${asst.fn} ${asst.ln}: "${a && b ? "They raise their game against us every time. Don't let the crowd decide it." : 'Nobody knows what this fixture is yet. Whatever happens first is what they will sing about.'}"`,
        clubId: c.id,
      });
      return;
    }
    if (it.met[opp.id] || Object.keys(it.met).length >= 8) return;
    it.met[opp.id] = 1;
    const I = FM.Lore.identity(opp.identity, opp),
      mgr = opp.manager && s.staff[opp.manager];
    FM.News.add({
      type: 'club',
      title: `Meet ${opp.name}: ${I.label}`,
      body: `${FM.Cups.regional(I.fans, opp.nat)} They play at ${opp.stadium.name} (${opp.stadium.cap.toLocaleString()}), ${U.ordinal(W.position(opp.id))} in the table.${mgr ? ` ${mgr.fn} ${mgr.ln} is in charge.` : ''}`,
      clubId: opp.id,
    });
  };
  // The pre-season feed is never empty: the first day of a season brings a preview of the league (who is tipped for what), a note on
  // the friendlies and a rumour about a good player of the league, so the World feed has something in it before the first match
  St.preseasonSeed = function () {
    const s = FM.S,
      c = W.employed() && W.userClub();
    if (!c || s.seeded === s.year) return;
    const comp = s.comps[c.comp];
    if (!comp || comp.type !== 'league') return;
    s.seeded = s.year;
    const all = comp.clubs.map((id) => s.clubs[id]).filter((x) => x && x.sim !== 'nation');
    if (all.length < 6) return;
    const byRep = all.slice().sort((a, b) => b.rep - a.rep),
      top = byRep.slice(0, 3),
      low = byRep.slice(-3).reverse();
    const nm = (x) => x.name;
    FM.News.add({
      type: 'world',
      title: `${comp.name} preview: ${nm(top[0])} the favourites`,
      body: `${nm(top[0])} start as the tip for the title, with ${nm(top[1])} and ${nm(top[2])} expected to push them. At the other end, ${low.map(nm).slice(0, 2).join(' and ')} are the sides the pundits fear for. ${c.id === top[0].id ? 'That makes you the team to catch.' : `You are tipped to finish ${U.ordinal(byRep.indexOf(c) + 1)}.`}`,
      clubId: top[0].id,
    });
    FM.News.add({
      type: 'world',
      title: 'Pre-season: friendlies and fitness',
      body: `Every club in the ${comp.name} is in its pre-season games. Managers are trying young players and testing fitness, and nobody reads much into a result before the first league match.`,
      clubId: c.id,
    });
    const star = all
      .filter((x) => x.id !== c.id)
      .flatMap((x) => W.squad(x.id).map((p) => ({ p, x })))
      .sort((a, b) => b.p.ca - a.p.ca)[0];
    if (star) {
      const buyer = byRep.find((x) => x.id !== star.x.id && x.rep >= star.x.rep) || top[0];
      FM.News.add({
        type: 'world',
        title: `Rumour: ${nm(buyer)} watching ${W.name(star.p)}`,
        body: `${nm(buyer)} are said to admire ${nm(star.x)}'s ${U.a(star.p.pos)}, ${W.name(star.p)}, ${W.age(star.p)}. Nothing is agreed, and ${nm(star.x)} say he is not for sale.`,
        pid: star.p.id,
        clubId: star.x.id,
      });
    }
  };
  St.intro = function () {
    St.preseasonSeed();
    const s = FM.S,
      c = W.employed() && W.userClub(),
      it = s.intro;
    if (!c || !it || it.year !== s.year || it.n > 2 || s.day < [3, 7, 12][it.n]) return;
    const comp = s.comps[c.comp];
    if (!comp) return;
    const others = comp.clubs
      .filter((id) => id !== c.id && s.clubs[id] && s.clubs[id].sim === 'full')
      .map((id) => s.clubs[id]);
    const i = it.n++;
    if (i === 0) {
      // a rival manager introduces himself: the derby rival if there is one, else the strongest side
      const rv = (c.rival && s.clubs[c.rival]) || others.slice().sort((a, b) => b.rep - a.rep)[0];
      const mgr = rv && rv.manager && s.staff[rv.manager];
      if (mgr)
        FM.News.add({
          type: 'world',
          title: `${mgr.fn} ${mgr.ln}, ${rv.name}: "We know who you are"`,
          body: `The ${rv.name} manager welcomes you to the ${comp.name}${c.rival === rv.id ? ` and says ${U.theName(c.derby)} is the date he has circled` : ' and says his side expect to finish above yours'}. "Every new face gets the same welcome. We'll see how long you last."`,
          clubId: rv.id,
        });
      return;
    }
    const pool = others.flatMap((x) => W.squad(x.id).map((p) => ({ p, x })));
    if (!pool.length) return;
    const pick =
      i === 1
        ? pool.sort((a, b) => b.p.ca - a.p.ca)[0]
        : pool.filter((e) => W.age(e.p) <= 20).sort((a, b) => b.p.pa - a.p.pa)[0];
    if (!pick) return;
    const { p, x } = pick;
    FM.News.add({
      type: 'world',
      title: i === 1 ? `One to watch: ${W.name(p)} of ${x.name}` : `Wonderkid: ${W.name(p)}, ${W.age(p)}, ${x.name}`,
      body:
        i === 1
          ? `The best player in the ${comp.name} right now, the pundits say: ${U.a(p.pos)} for ${x.name}. Expect your assistant to put him on the scouting list.`
          : `A ${W.age(p)}-year-old ${p.pos} at ${x.name} that every scout in the league is writing about. Worth knowing the name before your rivals buy him.`,
      clubId: x.id,
      pid: p.id,
    });
  };
  // ---------- stories that carry on ----------
  // A run of results becomes a story that rises, peaks and ends: a crisis (a rough patch, a crisis, your own job) or
  // a winning run. At the peak the press ask about it, and your answer is quoted back when it is over.
  const SAID = {
    backed: 'You stood by your players',
    blame: 'You took the blame on yourself',
    demand: 'You demanded more of them in public',
    title: 'You said this side could win it',
    calm: 'You would not let anyone get carried away',
  };
  const ARC_Q = {
    crisis: {
      body: (c) => `The word around ${c.name} is crisis. What do you say to that?`,
      choices: [
        { said: 'backed', label: 'Stand by the players', fx: { morale: 4, board: -1 }, reply: 'The squad hear it.' },
        { said: 'blame', label: 'It is on me', fx: { board: 1, fans: 3 }, reply: 'Honest, and it takes the heat off.' },
        { said: 'demand', label: 'Demand more', fx: { morale: -3, board: 2 }, reply: 'A public warning.' },
      ],
    },
    roll: {
      body: (c) => `They are starting to talk about something special at ${c.name}. Are they right?`,
      choices: [
        { said: 'title', label: 'We can win it', fx: { morale: 3, fans: 4 }, reply: 'Bold. The fans love it.' },
        { said: 'calm', label: 'One game at a time', fx: { board: 1 }, reply: 'Feet firmly on the ground.' },
      ],
    },
  };
  St.narrative = function (res, club) {
    const S = FM.S,
      u = S.user;
    if (!u.run || u.run.club !== club.id || u.run.year !== S.year)
      u.run = { club: club.id, year: S.year, r: [], arc: null };
    const run = u.run,
      r = run.r;
    r.push(res);
    if (r.length > 8) r.shift();
    const count = (n, x) => r.slice(-n).filter((y) => y === x).length;
    const head = (title, body) =>
      FM.News.add({ type: 'headline', paper: U.pick(PAPERS), title, body, clubId: club.id });
    const ask = (kind) =>
      FM.News.add({
        type: 'press',
        arc: kind,
        title: 'Press conference: the story of the week',
        body: ARC_Q[kind].body(club),
        clubId: club.id,
        choices: ARC_Q[kind].choices.map((c) => ({ ...c })),
      });
    const arc = run.arc,
      back = () => (arc.said ? ` ${SAID[arc.said]}.` : '');
    if (!arc) {
      if (r.length >= 4 && count(5, 'L') >= 3 && count(5, 'W') <= 1) {
        run.arc = { kind: 'crisis', stage: 1 };
        head(`Rough patch for ${club.name}`, `${count(5, 'L')} defeats in the last ${Math.min(5, r.length)}.`);
      } else if (r.length >= 5 && count(5, 'W') >= 4 && !count(5, 'L')) {
        run.arc = { kind: 'roll', stage: 1 };
        head(`${club.name} are flying`, `${count(5, 'W')} wins in the last five.`);
      }
    } else if (arc.kind === 'crisis') {
      if (count(2, 'W') === 2) {
        head(
          `${club.name} turn the corner`,
          `Two wins in a row, and ${arc.stage === 1 ? 'the rough patch is over' : 'the talk of crisis stops'}.${back()}`,
        );
        run.arc = null;
        run.r = r.slice(-2);
      } else if (arc.stage === 1 && count(6, 'L') >= 4) {
        arc.stage = 2;
        head(`Crisis at ${club.name}`, `${count(6, 'L')} defeats in six, and the questions are getting louder.`);
        ask('crisis');
      } else if (arc.stage === 2 && count(8, 'L') >= 6) {
        arc.stage = 3;
        club.boardConf = U.clamp(club.boardConf - 3, 0, 100);
        head(
          `Manager under pressure at ${club.name}`,
          `Six defeats in eight. The board are said to be watching closely.`,
        );
      }
    } else {
      if (res === 'L' || (r.length >= 2 && !count(2, 'W'))) {
        // a short burst that never became a story ends without a headline
        if (arc.stage > 1)
          head(
            `The run is over for ${club.name}`,
            `${res === 'L' ? 'Beaten at last' : 'Two games without a win'}.${back()}${arc.said === 'title' ? ' Those words will be remembered.' : ''}`,
          );
        run.arc = null;
        run.r = r.slice(-1);
      } else if (arc.stage === 1 && r.length >= 7 && !count(7, 'L') && count(7, 'W') >= 5) {
        arc.stage = 2;
        head(`Something special at ${club.name}?`, `Unbeaten in seven.`);
        ask('roll');
      }
    }
  };

  St.preMatchPress = function () {
    const s = FM.S,
      c = W.employed() && W.userClub(),
      fx = c && FM.Season.userFixture();
    if (!fx || fx.intl || s.news.some((n) => n.type === 'press' && !n.resolved && n.pre)) return;
    const opp = FM.clubOf(fx.h === c.id ? fx.a : fx.h);
    St.introMatch(c, opp);
    const big = c.rival === opp.id || fx.ko || fx.first || opp.rep >= 80;
    if (!big || (s.user.preMatch && s.user.preMatch.day === s.day && s.user.preMatch.year === s.year)) return;
    const mgr = opp.manager && s.staff[opp.manager];
    FM.News.add({
      type: 'press',
      pre: { opp: opp.id },
      title: `Pre-match press conference: ${opp.name}`,
      body: `${mgr ? `${mgr.fn} ${mgr.ln} says his side fear nobody.` : `${opp.name} say they fear nobody.`} Your thoughts?`,
      clubId: c.id,
      choices: [
        {
          label: 'Praise them',
          fx: { match: { us: 0.005, them: 0 } },
          reply: 'Respectful. Nothing for them to pin on the dressing-room wall.',
        },
        {
          label: 'Play mind games',
          fx: { match: U.chance(0.55) ? { us: 0.02, them: 0 } : { us: 0, them: 0.02 } },
          reply: '',
        },
        {
          label: 'Play it down',
          fx: { match: { us: 0.008, them: 0 }, board: 1 },
          reply: 'Low-key. The players take the pressure off themselves.',
        },
      ],
    });
  };
  St.applyPress = function (n, i) {
    const c = W.userClub(),
      ch = n.choices[i],
      f = ch.fx;
    if (n.resolved) return;
    n.resolved = ch.label;
    const run = FM.S.user.run;
    if (n.arc && run && run.arc && run.arc.kind === n.arc) run.arc.said = ch.said; // (remembered for the story's end)
    const sq = W.squad(c.id);
    // what the answer did, in words after the reply: "fans +3, board −1"
    const eff = [],
      sg = (d) => (d > 0 ? `+${d}` : `−${Math.abs(d)}`);
    if (f.player && n.pid && FM.S.players[n.pid]) {
      const p = FM.S.players[n.pid],
        was = p.morale;
      p.morale = U.clamp(p.morale + f.player, 0, 100);
      if (Math.round(p.morale - was)) eff.push(`${W.short(p)} ${sg(Math.round(p.morale - was))}`);
    }
    if (f.match && n.pre) {
      FM.S.user.preMatch = { opp: n.pre.opp, day: FM.S.day, year: FM.S.year, us: f.match.us, them: f.match.them };
      if (!ch.reply)
        ch.reply =
          f.match.us > 0
            ? 'It gets under their skin. Your players are buzzing.'
            : "It backfires: they've pinned it on their dressing-room wall.";
      eff.push(f.match.us > 0 ? 'your side fired up for the match' : 'their side fired up for the match');
    }
    if (f.morale) {
      sq.forEach((p) => (p.morale = U.clamp(p.morale + f.morale + (W.hasTrait(p, 'Media Friendly') ? 2 : 0), 0, 100)));
      eff.push(`squad morale ${sg(f.morale)}`);
    }
    if (f.youth) {
      sq.filter((p) => W.age(p) <= 21).forEach((p) => (p.morale = Math.min(100, p.morale + f.youth)));
      eff.push(`young players ${sg(f.youth)}`);
    }
    if (f.fans) {
      const was = c.fanMood;
      c.fanMood = U.clamp(c.fanMood + f.fans, 0, 100);
      if (Math.round(c.fanMood - was)) eff.push(`fans ${sg(Math.round(c.fanMood - was))}`);
    }
    if (f.board) {
      const was = c.boardConf;
      c.boardConf = U.clamp(c.boardConf + f.board, 0, 100);
      if (Math.round(c.boardConf - was)) eff.push(`board ${sg(Math.round(c.boardConf - was))}`);
    }
    n.reply = eff.length ? `${ch.reply} (${eff.join(', ')})` : ch.reply;
  };

  St.share = function (o) {
    FM.News.add({ type: 'story', ...o });
  };

  // ---------- AI matches ----------
  St.worldMatch = function (fx, m) {
    const r = fx.res,
      hc = C(fx.h),
      ac = C(fx.a);
    const cnt = {};
    r.goals.forEach((g) => (cnt[g.pid] = (cnt[g.pid] || 0) + 1));
    for (const pid in cnt) {
      const p = P(pid);
      if (cnt[pid] >= 3 && Math.random() < 0.8)
        FM.News.add({
          type: 'brief',
          title: `${W.name(p)} hat-trick for ${C(p.clubId).name}`,
          body: `${hc.name} ${r.hg}–${r.ag} ${ac.name}`,
          pid,
          clubId: p.clubId,
        });
      else if (cnt[pid] >= 2 && W.age(p) <= 19 && Math.random() < 0.7)
        St.share({
          kicker: 'WONDERKID',
          title: `${describe(p)} scores twice for ${C(p.clubId).name}`,
          sub: `The ${C(p.clubId).city} crowd has a new favourite.`,
          big: `${W.age(p)}`,
          clubId: p.clubId,
          pid,
        });
    }
    const w = r.hg > r.ag ? hc : r.ag > r.hg ? ac : null;
    if (w) {
      const l = w === hc ? ac : hc;
      if (l.rep - w.rep >= 16 && Math.random() < 0.8)
        FM.News.add({
          type: 'headline',
          paper: U.pick(PAPERS),
          title: `${w.name} shock ${l.name}`,
          body: `${hc.name} ${r.hg}–${r.ag} ${ac.name}. One of the upsets of the season.`,
          clubId: w.id,
        });
      if (m.derby)
        FM.News.add({
          type: 'brief',
          title: `${w.name} win ${U.theName(w.derby)}`,
          body: `${hc.name} ${r.hg}–${r.ag} ${ac.name}`,
          clubId: w.id,
        });
    }
  };

  // ---------- daily world chatter ----------
  St.daily = function () {
    const S = FM.S;
    if (FM.People && FM.People.payDay) FM.People.payDay();
    St.intro();
    // Mid-season sackings
    if (S.day >= 8 && S.day <= 18 && Math.random() < 0.18) {
      for (const comp of W.leagues()) {
        const t = W.sortedTable(comp);
        const cands = t
          .slice(-3)
          .map((r) => C(r.id))
          .filter((c) => !W.isUser(c.id) && c.manager && FM.Season.expectedPos(c) <= comp.clubs.length - 4);
        if (cands.length) {
          const c = cands[0],
            old = S.staff[c.manager];
          St.newManager(
            c,
            `${c.name} sack ${old.fn} ${old.ln}`,
            `With the club ${U.ordinal(W.position(c.id))} in the ${comp.name}, the board have acted.`,
          );
          break;
        }
      }
    }
    // A big club well off the pace changes manager: from a third of the way into the season, a club expected in
    // the top four sitting five or more places below that may sack him (once a season)
    for (const comp of W.leagues()) {
      if (comp.tier !== 1 || FM.Season.gamesPlayed(comp.clubs[0]) < Math.round(comp.fixtures.length / 3)) continue;
      for (const id of comp.clubs) {
        const c = C(id);
        if (W.isUser(id) || !c.manager || c.sackedYear === S.year) continue;
        const exp = FM.Season.expectedPos(c);
        if (exp <= 4 && W.position(id) >= exp + 5 && Math.random() < 0.04) {
          c.sackedYear = S.year;
          const old = S.staff[c.manager];
          St.newManager(
            c,
            `${c.name} sack ${old.fn} ${old.ln}`,
            `${U.ordinal(W.position(id))} is not good enough for a club of ${c.name}'s standing.`,
          );
        }
      }
    }
    // Wonderkid hype
    if (Math.random() < 0.12) {
      const young = Object.values(S.players).filter(
        (p) =>
          !p.retired &&
          p.clubId &&
          W.age(p) <= 19 &&
          p.season.apps >= 3 &&
          p.form.length &&
          U.avg(p.form.slice(-4)) >= 7.1,
      );
      if (young.length) {
        const p = U.pick(young);
        const legend = St.clubLegend(p.clubId);
        const cmp = legend
          ? `compared to club legend ${legend}`
          : U.pick([
              'tipped for a big-money move',
              'compared to a young Brazilian great',
              'called up to the U21 squad',
            ]);
        FM.News.add({
          type: 'headline',
          paper: U.pick(PAPERS),
          title: `Teen ${NOUN[p.pos]} ${W.name(p)} ${cmp}`,
          body: `${describe(p)} averaging ${U.avg(p.form.slice(-4)).toFixed(1)} over his last four games for ${C(p.clubId).name}.`,
          pid: p.id,
          clubId: p.clubId,
        });
      }
    }
    // Veteran refuses transfer / loyalty stories
    if (Math.random() < 0.05) {
      const vets = Object.values(S.players).filter(
        (p) =>
          p.clubId &&
          W.hasTrait(p, 'Loyal') &&
          W.age(p) >= 30 &&
          W.spell(p) &&
          W.spell(p).apps >= 20 &&
          !W.isUser(p.clubId),
      );
      if (vets.length) {
        const p = U.pick(vets);
        FM.News.add({
          type: 'headline',
          paper: U.pick(PAPERS),
          title: `Veteran ${W.name(p)} refuses transfer`,
          body: `"I'll finish my career at ${C(p.clubId).name}." Fans unfurl a banner in his honour.`,
          pid: p.id,
          clubId: p.clubId,
        });
      }
    }
    // Fan protests
    if (Math.random() < 0.06) {
      const angry = Object.values(S.clubs).filter((c) => c.sim === 'full' && c.fanMood < 25 && !W.isUser(c.id));
      if (angry.length) {
        const c = U.pick(angry);
        FM.News.add({
          type: 'world',
          title: `${c.name} fans protest owner's decisions`,
          body: `Hundreds gather outside ${c.stadium.name} demanding change.`,
          clubId: c.id,
        });
      }
    }
  };

  // noPoach: this vacancy was itself created by a poaching (stops chains of moves)
  St.newManager = function (c, title, body, noPoach) {
    const S = FM.S,
      old = c.manager && S.staff[c.manager];
    let from = null;
    // Legacy: retired club legends can return as managers
    const legend = S.retired.find(
      (r) => !r.became && r.lead >= 12 && r.spells.some((s) => s.c === c.id && s.apps >= 60) && S.year - r.year >= 1,
    );
    let nm;
    if (legend && Math.random() < 0.7) {
      legend.became = 'Manager of ' + c.name;
      nm = W.genStaff('Manager', legend.nat, { rep: c.rep - 5 });
      nm.fn = legend.fn;
      nm.ln = legend.ln;
      nm.age = S.year - (legend.year - 35);
      nm.legend = legend.id;
      body += ` Club legend ${legend.fn} ${legend.ln} returns as manager.`;
      St.share({
        kicker: 'HOMECOMING',
        title: `Club legend ${legend.fn} ${legend.ln} returns as ${c.name} manager`,
        sub: `${legend.spells.filter((s) => s.c === c.id).reduce((a, s) => a + s.apps, 0)} games as a player. Now he's in the dugout.`,
        big: 'house',
        clubId: c.id,
      });
    } else {
      // Managers move around the world: poach a successful one from a smaller club, rehire one out of work, or a new face
      const pick = FM.Records.findManager(c, noPoach);
      if (pick && pick.from) {
        nm = pick.m;
        from = pick.from;
        body += ` ${nm.fn} ${nm.ln} (${D.NATIONS[nm.nat].flag}) leaves ${from.name} to take over.`;
      } else if (pick) {
        nm = pick.m;
        const last = (nm.career || []).filter((x) => S.clubs[x[0]]).at(-1);
        body += ` ${nm.fn} ${nm.ln} (${D.NATIONS[nm.nat].flag}) returns to management${last ? ` after leaving ${S.clubs[last[0]].name}${last[2] && last[2] < S.year ? ` in ${last[2]}` : ' earlier this year'}` : ''}.`;
      } else {
        nm = W.genStaff('Manager', W.managerNation(c.nat, c.rep, true), { rep: c.rep });
        body += ` ${nm.fn} ${nm.ln} (${D.NATIONS[nm.nat].flag}) is appointed.`;
      }
    }
    FM.Records.managerChange(c, old, nm, from);
    c.manager = nm.id;
    c.tactic = W.aiTactic(c);
    c.tactic.fam = 45; // his ideas take time to land
    FM.News.add({
      type: 'world',
      cat: 'managers',
      title: from ? `${nm.fn} ${nm.ln} leaves ${from.name} for ${c.name}` : title,
      body: from ? `${title}. ${body}` : body,
      clubId: c.id,
    });
    // The poached manager's old club now needs someone (no further poaching down the chain)
    if (from) from.manager = null; // he has gone: don't treat him as that club's departing manager
    if (from)
      St.newManager(
        from,
        `${from.name} lose ${nm.fn} ${nm.ln} to ${c.name}`,
        `His work caught a bigger club's eye.`,
        true,
      );
  };

  St.clubLegend = function (clubId) {
    const c = C(clubId);
    const r = FM.S.retired
      .filter((x) => x.spells.some((s) => s.c === clubId && s.apps >= 80))
      .sort((a, b) => b.cult - a.cult)[0];
    if (r) return FM.W.name(r);
    return c.legends && c.legends.length ? c.legends[0].name : null;
  };

  St.rumour = function (p, c) {
    W.addInterest(p);
    // the rumour is the start of a saga: a week or three on, the club either gets its man or walks away (T.sagas)
    const S = FM.S;
    S.sagas = (S.sagas || []).filter((x) => x.pid !== p.id);
    const span = 7 + Math.floor(Math.random() * 15);
    S.sagas.push({ pid: p.id, cid: c.id, due: S.day + span, mid: S.day + Math.ceil(span / 2), y: S.year });
    FM.News.add({
      type: 'rumour',
      title: `${c.name} linked with ${W.name(p)}`,
      body: `${describe(p)} at ${p.clubId ? C(p.clubId).name : 'no club'}. ${U.pick(['Scouts were spotted at his last game.', 'Talks are said to be at an early stage.', 'His agent has been seen in ' + c.city + '.'])}`,
      pid: p.id,
      clubId: c.id,
    });
  };

  St.transfer = function (p, from, to, fee, f = {}) {
    const involvesUser = W.isUser(to.id) || (from && W.isUser(from.id));
    if (
      !involvesUser &&
      fee < 4e6 &&
      !(from && from.sim === 'minimal') &&
      !(f.intl && fee >= 1e6) &&
      !f.veteran &&
      !f.stops &&
      !f.gem
    )
      return;
    const land = (c) => D.NATIONS[c.nat].name;
    let title = fee
      ? `${W.name(p)} completes ${U.money(fee)} move to ${to.name}`
      : `${to.name} sign ${W.name(p)} on a free`;
    if (f.marquee) title = `${to.name} raid ${land(from)} for ${W.name(p)} in ${U.money(fee)} deal`;
    if (f.gem && !f.marquee) title = `${to.name} take ${W.name(p)} from ${from.name}: a find from the lower leagues`;
    if (f.stops && !f.marquee) title = `Journeyman ${W.name(p)} signs for ${to.name}: club number ${f.stops}`;
    if (f.veteran) title = `Veteran ${W.name(p)} seals move to ${land(to)}'s ${to.name}`;
    const body = `${describe(p)} ${from ? `joins from ${from.name}${f.intl ? ` (${land(from)})` : ''}` : 'was a free agent'}.${f.veteran ? ' One last adventure abroad.' : f.intl ? ` A new country, a new league: ${D.NATIONS[from.nat].flag} → ${D.NATIONS[to.nat].flag}` : ''}`;
    FM.News.add({
      type: 'transfer',
      title,
      body,
      pid: p.id,
      clubId: to.id,
      intl: f.intl,
      big: f.marquee || fee >= 2e7,
    });
    if (f.marquee && fee >= 1.5e7 && !involvesUser)
      St.share({
        kicker: 'MARQUEE SIGNING',
        title: `${to.name} sign ${W.name(p)}`,
        sub: `${describe(p)} leaves ${from.name} for ${U.money(fee)}.`,
        big: U.money(fee),
        clubId: to.id,
        pid: p.id,
      });
    if (from && W.isUser(from.id) && fee >= 1e7)
      St.share({
        kicker: 'RECORD SALE',
        title: `${W.name(p)} sold for ${U.money(fee)}`,
        sub: `${from.name} bank a fortune as he joins ${to.name}.`,
        big: U.money(fee),
        clubId: from.id,
        pid: p.id,
      });
    if (W.isUser(to.id) && from && from.sim === 'minimal')
      St.share({
        kicker: 'SIGNING',
        title: `${describe(p)} joins ${to.name}`,
        sub: `Unearthed by the scouting network in ${D.NATIONS[from.nat].name}.`,
        big: D.NATIONS[p.nat].flag,
        clubId: to.id,
        pid: p.id,
      });
  };

  // ---------- International football ----------
  St.intlWindow = function (games) {
    const S = FM.S,
      uc = W.userClub() || { id: null, short: '' };
    const called = W.squad(uc.id)
      .filter(
        (p) =>
          p.intl &&
          S.intlLog
            .slice(0, games.length)
            .some((g) => g.h === 'n_' + FM.Intl.nationOf(p) || g.a === 'n_' + FM.Intl.nationOf(p)) &&
          p.intl.caps > 0,
      )
      .slice(0, 12);
    const T = (id) => S.nteams[id];
    const shock = games
      .filter(
        (g) =>
          g.winner && Math.abs(T(g.h).coef - T(g.a).coef) > 15 && T(g.winner).coef < Math.max(T(g.h).coef, T(g.a).coef),
      )
      .slice(0, 1)[0];
    FM.News.add({
      type: 'world',
      title: 'International break',
      body:
        games
          .slice(0, 8)
          .map(
            (g) =>
              `${D.NATIONS[T(g.h).code].flag} ${T(g.h).name} ${g.hg}–${g.ag} ${T(g.a).name} ${D.NATIONS[T(g.a).code].flag}`,
          )
          .join('\n') +
        (shock
          ? `\n\nShock of the break: ${T(shock.winner).name} beat ${T(shock.winner === shock.h ? shock.a : shock.h).name}.`
          : ''),
    });
    if (called.length)
      FM.News.add({
        type: 'club',
        title: `${U.plural(called.length, 'player')} on international duty`,
        body: called
          .map(
            (p) =>
              `${D.NATIONS[p.nat].flag} ${W.name(p)} — ${U.plural(p.intl.caps, 'cap')}, ${p.pos === 'GK' ? `${U.plural(p.intl.cs || 0, 'clean sheet')}` : U.plural(p.intl.goals, 'goal')}`,
          )
          .join('\n'),
        clubId: uc.id,
      });
  };
  St.firstCap = function (p, team, opp) {
    const uc = W.employed() ? W.userClub() : null;
    const grad = !!(uc && p.youth && p.youth === uc.id);
    St.share({
      kicker: 'FIRST CAP',
      title: `${describe(p)} makes international debut`,
      sub: `${W.name(p)} wins his first cap for ${team.name} against ${opp.name}.${grad ? ` He came through your academy.` : ''}`,
      big: D.NATIONS[p.nat].flag,
      clubId: p.clubId || (W.userClub() || {}).id,
      pid: p.id,
    });
  };
  St.intlTournament = function (res, champ) {
    const S = FM.S;
    St.share({
      kicker: res.id === 'WC' ? 'WORLD CHAMPIONS' : 'CHAMPIONS',
      title: `${champ.name} win the ${res.name}`,
      sub: `Final: ${S.nteams[res.winner].name} ${res.final} ${S.nteams[res.runnerUp].name}.${res.topScorer ? ` Top scorer: ${res.topScorer.name} (${res.topScorer.goals}).` : ''}`,
      big: D.NATIONS[champ.code].flag,
      clubId: (W.userClub() || {}).id,
    });
    const mine = !W.employed()
      ? []
      : W.squad(W.userClub().id).filter(
          (p) => FM.Intl.nationOf(p) === champ.code && p.intl && p.intl.caps && FM.Intl.squad(champ.code).includes(p),
        );
    if (mine.length)
      FM.News.add({
        type: 'club',
        title: `${mine.length} of our players are ${res.id === 'WC' ? 'world' : 'continental'} champions`,
        body: mine.map((p) => `${W.name(p)} — ${U.plural(p.intl.caps, 'cap')}`).join('\n'),
        clubId: W.userClub().id,
      });
  };

  St.loan = function (p, from, to, share) {
    const mine = W.isUser(to.id) || W.isUser(from.id);
    if (!mine && !((p.pa >= 80 || from.rep >= 85) && Math.random() < 0.5)) return; // the wider loan market is quiet unless a big prospect moves
    FM.News.add({
      type: 'transfer',
      title: `${W.name(p)} joins ${to.name} on loan`,
      body: `${describe(p)} moves from ${from.name} for the rest of the season. ${to.name} cover ${Math.round(share * 100)}% of his wages.${from.nat !== to.nat ? ` ${D.NATIONS[from.nat].flag} → ${D.NATIONS[to.nat].flag}` : ''}`,
      pid: p.id,
      clubId: to.id,
      intl: from.nat !== to.nat,
    });
  };

  St.youthIntake = function (c, made) {
    const best = made.slice().sort((a, b) => b.pa - a.pa)[0];
    const asst = FM.Staff.get('assistant');
    const tone =
      best.pa >= 84
        ? "I've been doing this 20 years. This one is special."
        : best.pa >= 70
          ? "There's real talent in this group."
          : "A modest group, but they'll work hard.";
    FM.News.add({
      type: 'youth',
      title: `Youth intake day: ${made.length} new academy players`,
      body: `${asst.fn} ${asst.ln}: "${tone} Keep an eye on ${W.name(best)}." They sign with the academy today; release any you do not want.`,
      intake: true,
      pids: made.map((p) => p.id),
      pid: best.id,
      clubId: c.id,
    });
    if (best.pa >= 84)
      St.share({
        kicker: 'ACADEMY',
        title: `${describe(best)} joins the academy`,
        sub: `Staff at ${c.name} believe ${W.name(best)} could be one of the best they've produced.`,
        big: 'sprout',
        clubId: c.id,
        pid: best.id,
      });
  };

  St.retirement = function (p) {
    const sp = p.career.spells.slice().sort((a, b) => b.apps - a.apps)[0] || { c: null, apps: 0 };
    const c = sp.c && C(sp.c);
    const lead = W.hasTrait(p, 'Leader') ? 'captain' : W.age(p) >= 36 ? 'veteran' : 'stalwart';
    const involvesUser = p.career.spells.some((s) => W.isUser(s.c));
    if (involvesUser || p.career.apps >= 500)
      St.share({
        kicker: 'RETIREMENT',
        title: `${lead[0].toUpperCase() + lead.slice(1)} ${W.name(p)} retires after ${U.plural(p.career.apps, 'game')}`,
        sub: `${U.plural(p.career.goals, 'goal')}. ${U.plural(sp.apps, 'appearance')} for ${c ? c.name : 'his clubs'}.`,
        big: String(p.career.apps),
        clubId: sp.c,
        pid: null,
      });
    else
      FM.News.add({
        type: 'brief',
        title: `${W.name(p)} hangs up his boots`,
        body: `${p.career.apps} career games, ${U.plural(p.career.goals, 'goal')}.`,
        clubId: sp.c,
      });
  };

  St.seasonEnd = function (e) {
    const S = FM.S;
    for (const to in e.qualified || {}) {
      // (a key ending in Q lists the champions that play a main cup's qualifying rounds)
      const qual = !S.comps[to] && /Q$/.test(to) && S.comps[to.slice(0, -1)];
      if (!S.comps[to] && !qual) continue;
      FM.News.add({
        type: 'world',
        title: qual
          ? `Into the qualifying rounds of next season's ${qual.name}`
          : `Qualified for next season's ${S.comps[to].name}`,
        body: e.qualified[to].map((id) => `${D.NATIONS[C(id).nat].flag} ${C(id).name}`).join('\n'),
      });
    }
    // the best academy of the season: a headline, and a line of its own when it is yours
    if (e.academy && C(e.academy.club)) {
      const ac = C(e.academy.club),
        mine = W.isUser(ac.id);
      FM.News.add({
        type: mine ? 'club' : 'headline',
        paper: mine ? undefined : U.pick(PAPERS),
        title: `${ac.name} have the best academy in the game`,
        body: `${U.plural(e.academy.n, 'graduate')} aged 23 or under played ${U.plural(e.academy.games, 'top-flight game')} this season.`,
        clubId: ac.id,
      });
    }
    const abroad = [];
    for (const cid in e.comps) {
      const x = e.comps[cid],
        ch = C(x.champion);
      // Story cards for the full-simulation leagues and your own; one round-up for the rest of the world
      if (!W.homeLeague(x) && cid !== (W.userClub() || {}).comp) {
        abroad.push(
          `${D.NATIONS[x.nat].flag} ${x.name}: ${ch.name}${x.topScorer ? ` · top scorer ${x.topScorer.name} (${x.topScorer.goals})` : ''}`,
        );
        continue;
      }
      St.share({
        kicker: 'CHAMPIONS',
        title: `${ch.name} are ${x.name} champions`,
        sub: `${e.label}. Title number ${ch.titles[cid]}.${x.topScorer ? ` Golden Boot: ${x.topScorer.name} (${x.topScorer.goals}).` : ''}`,
        big: 'trophy',
        clubId: ch.id,
      });
      if (x.poty)
        FM.News.add({
          type: 'award',
          title: `${x.name} Player of the Season: ${x.poty.name}`,
          body: `Average rating ${x.poty.avg} for ${C(x.poty.club).name}.${x.ypoty ? ` Young Player: ${x.ypoty.name}.` : ''}`,
          pid: x.poty.pid,
          clubId: x.poty.club,
        });
      // your own young player the best young player of his league: a line of his own, and he was one of yours (or came through your academy)
      if (x.ypoty && W.isUser(x.ypoty.club) && FM.S.players[x.ypoty.pid])
        FM.News.add({
          type: 'club',
          title: `${x.ypoty.name} is the ${x.name} Young Player of the Season`,
          body: `The best of the league's youngsters, and he plays for ${C(x.ypoty.club).name}.`,
          pid: x.ypoty.pid,
          clubId: x.ypoty.club,
        });
      if (x.playoffWinner)
        FM.News.add({
          type: 'headline',
          paper: U.pick(PAPERS),
          title: `${C(x.playoffWinner).name} win the playoff final`,
          body: 'Promotion secured in the most dramatic way possible.',
          clubId: x.playoffWinner,
        });
    }
    if (abroad.length) FM.News.add({ type: 'world', title: 'Champions around the world', body: abroad.join('\n') });
    if (e.promoted.length)
      FM.News.add({
        type: 'world',
        title: 'Promoted: ' + e.promoted.map((id) => C(id).name).join(', '),
        body: 'New faces in higher divisions next season.',
      });
    if (e.relegated.length)
      FM.News.add({
        type: 'world',
        title: 'Relegated: ' + e.relegated.map((id) => C(id).name).join(', '),
        body: `Heartbreak in ${e.relegated.length} towns.`,
      });
  };

  St.welcome = function () {
    const S = FM.S,
      c = W.userClub(),
      asst = FM.Staff.get('assistant');
    if (!c) {
      // a career that starts out of work
      FM.News.add({
        type: 'dressing',
        title: `${asst.fn} ${asst.ln} will be your assistant — wherever you end up`,
        body: `"We'll get a job. Clubs in your range will call — the struggling ones first. Take the right one, not the first one."`,
        clubId: null,
      });
      St.share({
        kicker: 'NEW CAREER',
        title: `${S.user.name} is looking for a first job`,
        sub: 'No club yet. The phone could ring any day.',
        big: 'suitcase',
      });
      return;
    }
    const I = FM.Lore.identity(c.identity, c);
    FM.News.add({
      type: 'board',
      title: `Board meeting: expectations for ${FM.Season.seasonLabel()}`,
      body:
        FM.Season.objectives(c)
          .map((o) => '• ' + o.text)
          .join('\n') + `\n\nTransfer budget: ${U.money(c.budget)}.`,
      clubId: c.id,
    });
    FM.News.add({
      type: 'club',
      title: `Know your club: ${I.label}`,
      body: `${FM.Cups.regional(I.fans, c.nat)}${c.rival ? `\n\nThe big one: ${U.theName(c.derby)} against ${S.clubs[c.rival].name}.` : ''}`,
      clubId: c.id,
    });
    FM.News.add({
      type: 'dressing',
      title: `${asst.fn} ${asst.ln}, your assistant, says hello`,
      body: `"${asst.personality === 'Outspoken' ? "I'll always tell you what I think — even when you won't like it." : asst.personality === 'Old-School' ? "Hard work and a flat back four. That's how I see it." : 'The squad is ready to work for you, boss.'}" Scouts are standing by for assignments — check the Scouting tab.`,
      clubId: c.id,
    });
    St.share({
      kicker: 'NEW ERA',
      title: `${S.user.name} appointed ${c.name} manager`,
      sub: `${I.label}. ${c.stadium.name}, ${c.stadium.cap.toLocaleString()} seats. The story starts now.`,
      big: 'pen',
      clubId: c.id,
    });
  };

  // ---------- living world between seasons ----------
  St.worldEvents = function (e) {
    const S = FM.S;
    const full = Object.values(S.clubs).filter((c) => c.sim === 'full');
    // AI managers sacked for underperformance
    full
      .filter((c) => !W.isUser(c.id))
      .forEach((c) => {
        const row = Object.values(e.comps)
          .map((x) => x.table.findIndex((r) => r.id === c.id))
          .find((i) => i >= 0);
        const exp = c.rep; // crude
        if (!c.manager || !S.staff[c.manager])
          return St.newManager(c, `${c.name} appoint a new manager`, 'The club fills its vacant dugout.');
        if (e.relegated.includes(c.id) || (row >= 8 && exp >= 70))
          if (Math.random() < 0.7)
            St.newManager(
              c,
              `${c.name} part ways with ${S.staff[c.manager].fn} ${S.staff[c.manager].ln}`,
              'A disappointing season ends in change.',
            );
      });
    // Takeover. It needs a reason: a consortium looks for a big market with a club that is short of money or has fallen short
    // of its own history, and a healthy fan-owned club is almost never for sale. The owner raises what the club can become.
    // (a small or heavily trimmed world can run out of clubs a consortium could buy: then there is no takeover)
    const Sea = FM.Season;
    const stressed = (x) => x.admin || x.balance < Sea.revenuePotential(x) * 0.15;
    const prey = full
      .filter((x) => !W.isUser(x.id) && x.identity !== 'oil')
      .map((x) => {
        const a = W.clubAttr(x),
          slipped = x.rep < a.hist - 3;
        return {
          c: x,
          why: stressed(x) ? 'short of money' : slipped ? 'below where its history says it belongs' : null,
          w:
            Math.pow(a.market / 10, 2) *
            (stressed(x) ? 3 : 1) *
            (slipped ? 1.8 : 1) *
            (a.own === 'fans' && !stressed(x) ? 0.05 : 1),
        };
      });
    if (Math.random() < 0.35 && prey.length) {
      const { c, why } = U.wpick(prey, (x) => x.w);
      const a = W.clubAttr(c);
      c.identity = 'oil';
      a.own = 'sovereign';
      a.ceil = Math.min(99, a.ceil + 12); // new money raises the ceiling
      c.balance += Sea.revenuePotential(c) * 2;
      c.budget = Math.round(c.balance * 0.5);
      W.nudgeRep(c, 4);
      FM.News.add({
        type: 'world',
        title: `Consortium completes takeover of ${c.name}`,
        body: `A sovereign-wealth-backed group buys a club ${why ? `${why}, in a ` : 'in a '}${a.market >= 6 ? 'big' : 'modest'} market, and promises "a new era". Fans are divided. Transfer budget tripled.`,
        clubId: c.id,
        big: true,
      });
    }
    // Stadium expansion for a thriving club
    const thriving = full.filter((c) => c.fanMood >= 75 && !W.isUser(c.id));
    if (thriving.length) {
      const c = U.pick(thriving);
      if (Math.random() < 0.15 && FM.Records.moveGround(c)) {
        FM.News.add({
          type: 'world',
          title: `${c.name} move to a new ground`,
          body: `${c.stadium.name} opens with room for ${c.stadium.cap.toLocaleString()}, replacing ${c.stadium.was}.`,
          clubId: c.id,
        });
      } else {
        FM.Records.expandStadium(c, 5000, 'Expansion for record demand');
        FM.News.add({
          type: 'world',
          title: `${c.name} expand ${c.stadium.name}`,
          body: `Capacity rises to ${c.stadium.cap.toLocaleString()} after record demand.`,
          clubId: c.id,
        });
      }
    }
    // Rule changes
    if (Math.random() < 0.45) {
      // (the laws of the game themselves are each competition's real ones and don't change at random)
      const options = [
        () => {
          const lg = U.pick(W.leagues().filter((l) => l.tier === 1));
          lg.tvBoost = (lg.tvBoost || 1) * 1.2;
          return [`Record TV deal for ${lg.name}`, `${lg.name} clubs will receive 20% more broadcast income.`];
        },
      ];
      const change = U.pick(options)();
      if (change) FM.News.add({ type: 'world', title: change[0], body: change[1], big: true });
    }
  };
})();
