// @ts-check
// People management: one-to-one player talks, promises that are tracked and judged, meetings players
// ask for, board meetings (requests, mid-season review, ultimatums) and coaching badge courses.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W;
  const Pe = (FM.People = /** @type {any} */ ({}));
  const S = () => FM.S;
  const P = (id) => FM.S.players[id];
  const u = () => FM.S.user;
  const recentForm = (p, n = 3) => (p.form.length ? U.avg(p.form.slice(-n)) : 6.5);

  // ---------- Promises ----------
  Pe.PROMISE = {
    minutes: {
      label: 'More minutes',
      days: 10,
      desc: (x) => `${U.plural(x.target - x.base, 'appearance')} within ${U.plural(x.days, 'day')}`,
    },
    contract: { label: 'A new contract', days: 9, desc: (x) => `New contract within ${U.plural(x.days, 'day')}` },
    noSell: { label: 'Not to be sold', days: 99, desc: () => 'Not sold or loaned out this window' },
    letGo: {
      label: 'Can leave for the right offer',
      days: 99,
      desc: () => 'Accept a fair bid (≥ 90% of value) this season',
    },
    debut: { label: 'A first-team debut', days: 10, desc: (x) => `Debut within ${U.plural(x.days, 'day')}` },
    status: {
      label: 'Squad status',
      days: 999,
      desc: (x) => `${D.STATUS[x.status].label} — about ${Math.round(D.STATUS[x.status].share * 100)}% of matches`,
    },
  };
  Pe.promise = function (p, type, extra = {}) {
    const s = S(),
      list = (u().promises = u().promises || []);
    const old = list.find((x) => x.pid === p.id && x.type === type && x.state === 'open');
    if (old) return old;
    const days = Pe.PROMISE[type].days;
    const x = {
      id: FM.nextId('pr'),
      pid: p.id,
      type,
      state: 'open',
      day: s.day,
      year: s.year,
      days,
      due: s.day + days,
      base: p.season.apps,
      target: p.season.apps + (type === 'minutes' ? 4 : 1),
      contract: p.contract,
      fromRound: FM.Season.gamesPlayed(p.clubId),
      ...extra,
    };
    list.push(x);
    return x;
  };
  Pe.openPromises = (pid) => (u().promises || []).filter((x) => x.state === 'open' && (!pid || x.pid === pid));
  // Was a promise of games only just missed? One game short, two for a patient man, or one in twenty over a long season; a
  // mercenary forgives nothing
  Pe.nearMiss = (p, short, games = 0) =>
    !W.hasTrait(p, 'Mercenary') &&
    short <= Math.max(W.hasTrait(p, 'Loyal') || W.hasTrait(p, 'Model Professional') ? 2 : 1, Math.round(games * 0.05));
  // ---------- What came of it ----------
  // Three choices are followed across the seasons: a transfer request you answered, a young player you sent out on loan and
  // a contract you gave. Each is looked at after a season (did he get the football, did the club keep its word) and again
  // three years on. p.thread holds what is still to be judged, p.chain what has been said, shown on his profile.
  Pe.THREAD = { payoff: 3, share: 0.4, loanApps: 15, lines: 10 };
  const note = (p, text, news) => {
    (p.chain = p.chain || []).push({ y: S().year, text });
    p.chain = p.chain.slice(-Pe.THREAD.lines);
    if (news)
      FM.News.add({ type: 'dressing', title: `${W.name(p)}: ${news}`, body: text, pid: p.id, clubId: S().user.clubId });
  };
  const STARTS = {
    play: 'He asked to leave; you promised him football.',
    deal: 'He asked to leave; you offered him a new contract.',
    sell: 'He asked to leave; you agreed to sell.',
    lend: 'He asked to leave; you offered him on loan.',
    wait: 'He asked to leave; you told him to wait.',
    loan: 'You sent him out on loan.',
    contract: 'You gave him a new contract.',
  };
  Pe.threadStart = function (p, choice) {
    const kind = choice === 'loan' || choice === 'contract' ? choice : 'request';
    p.thread = (p.thread || []).filter((t) => t.kind !== kind);
    p.thread.push({
      kind,
      choice,
      y: S().year,
      club: S().user.clubId,
      value: p.value,
      apps: p.career.apps,
      stage: 0,
    });
    note(p, STARTS[choice]);
  };
  // A wantaway comes to your desk once a season
  Pe.requestDesk = function () {
    const s = S(),
      c = W.userClub();
    if (!c || s.news.some((n) => n.type === 'desk' && n.kind === 'request' && !n.resolved)) return;
    const p = W.squad(c.id).find((q) => q.wantsOut && !q.loan && !q.listed && q.askedOut !== s.year);
    if (!p) return;
    p.askedOut = s.year;
    FM.Market.desk({
      kind: 'request',
      title: `${W.name(p)} wants to talk about leaving`,
      body: `${W.name(p)} (${W.age(p)}, ${W.posLabel(p)}) has asked to move on. Whatever you say now, he will remember it: it is looked at again at the end of the season and three years from now.`,
      pid: p.id,
      def: 4,
      choices: [
        { k: 'play', label: 'Promise him football' },
        { k: 'deal', label: 'Offer a new contract' },
        { k: 'sell', label: 'Agree to sell him' },
        { k: 'lend', label: 'Offer him on loan' },
        { k: 'wait', label: 'Tell him to wait' },
      ],
    });
  };
  Pe.requestAnswer = function (n, k, p) {
    if (!p || p.clubId !== S().user.clubId) return { msg: 'He is no longer at the club.' };
    Pe.threadStart(p, k);
    if (k === 'play') {
      p.wantsOut = false;
      p.morale = Math.min(100, p.morale + 8);
      return { msg: `${W.short(p)} will stay, and expects to play.` };
    }
    if (k === 'deal') return { msg: `${W.short(p)} will listen to an offer.`, offer: p.id };
    if (k === 'sell' || k === 'lend') {
      p[k === 'sell' ? 'listed' : 'loanListed'] = true;
      p.morale = Math.min(100, p.morale + 4);
      return { msg: `${W.short(p)} is on the ${k === 'sell' ? 'transfer' : 'loan'} list.` };
    }
    p.morale = Math.max(0, p.morale - 8);
    return { msg: `${W.short(p)} is not happy to be told to wait.` };
  };
  // At the season's end, before the season's figures are cleared
  Pe.threadYear = function (p) {
    if (!p.thread || !p.thread.length) return;
    const s = S();
    p.thread = p.thread.filter((t) => {
      const years = s.year - t.y,
        mine = t.club === s.user.clubId,
        here = p.clubId === t.club,
        club = p.clubId && s.clubs[p.clubId],
        name = club ? club.name : null;
      if (years >= Pe.THREAD.payoff) {
        const games = p.career.apps - t.apps;
        note(
          p,
          here
            ? `${U.plural(years, 'year')} on he is still here, with ${U.plural(games, 'game')} since.`
            : name
              ? `${U.plural(years, 'year')} on he is at ${name}, worth ${U.money(p.value)} (${U.money(t.value)} then).`
              : `${U.plural(years, 'year')} on he is without a club.`,
          mine && 'what came of it',
        );
        return false;
      }
      if (t.stage || years < 1) return true;
      t.stage = 1;
      const tb = s.comps[(s.clubs[t.club] || {}).comp],
        played = (tb && tb.table && tb.table[t.club] && tb.table[t.club].p) || FM.Season.gamesPlayed(t.club) || 30,
        apps = p.season.apps;
      let text,
        mood = 0;
      if (t.kind === 'loan')
        [text, mood] =
          apps >= Pe.THREAD.loanApps
            ? [`The loan did him good: ${U.plural(apps, 'game')} in the season.`, 6]
            : [`The loan gave him little: ${U.plural(apps, 'game')} in the season.`, -6];
      else if (!here) text = name ? `He left for ${name}.` : 'He left the club.';
      else if (t.choice === 'sell' || t.choice === 'lend') [text, mood] = ['No move came, and he is still here.', -8];
      else if (apps >= played * Pe.THREAD.share)
        [text, mood] = [`He stayed and played: ${U.plural(apps, 'game')}. He is glad of it.`, 8];
      else {
        [text, mood] = [`He stayed, but played only ${U.plural(apps, 'game')}. He feels let down.`, -10];
        if (p.hid.amb >= 12 && !W.hasTrait(p, 'Loyal')) p.wantsOut = true;
      }
      if (here) p.morale = U.clamp(p.morale + mood, 0, 100);
      note(p, text, mine && 'a season on');
      return true;
    });
    if (!p.thread.length) delete p.thread;
  };
  // ---------- Friendships ----------
  // Who is close to whom in the dressing room, worked out from what is there (nothing is stored): a mentor and his youngster,
  // countrymen, and players of an age. At most three, the closest first.
  Pe.FRIENDS = 3;
  const bond = (p, q) =>
    (p.mentor === q.id || q.mentor === p.id ? 5 : 0) +
    (p.nat === q.nat ? 2 : 0) +
    (Math.abs(W.age(p) - W.age(q)) <= 2 ? 1 : 0);
  Pe.friends = (p, clubId = p.clubId) =>
    W.squad(clubId)
      .filter((q) => q.id !== p.id && !q.team && bond(p, q) >= 3)
      .sort((a, b) => bond(p, b) - bond(p, a) || String(a.id).localeCompare(String(b.id)))
      .slice(0, Pe.FRIENDS);
  // Unrest reaches his friends, and less so the influential men (the captain and the leaders), never the whole squad.
  // Returns the names of the friends it reached.
  Pe.spread = function (p, clubId = p.clubId) {
    const friends = Pe.friends(p, clubId),
      capt = FM.Matchday.captainOf(clubId),
      hit = (q, n) => (q.morale = Math.max(0, q.morale - n));
    friends.forEach((q) => hit(q, 4));
    W.squad(clubId)
      .filter((q) => q.id !== p.id && !q.team && !friends.includes(q) && (q === capt || W.hasTrait(q, 'Leader')))
      .forEach((q) => hit(q, 2));
    return friends.map((q) => W.short(q));
  };
  function settle(x, kept, why, minor = false) {
    const p = P(x.pid);
    x.state = kept === null ? 'void' : kept ? 'kept' : 'broken';
    x.closed = S().day;
    if (!p || kept === null) return;
    const c = W.userClub();
    if (!kept && minor) {
      // Missed by a whisker: a grumble, not a crisis. The size of the reaction follows the size of the miss
      x.minor = true;
      p.morale = Math.max(0, p.morale - 6);
      u().trust = Math.max(0, (u().trust ?? 60) - 2);
      FM.News.add({
        type: 'dressing',
        title: `${W.name(p)} grumbles about his minutes`,
        body: `You promised him ${Pe.PROMISE[x.type].label.toLowerCase()}. ${why || ''} He fell just short, and he lets you know it, but he is not making a fuss.`,
        pid: p.id,
        clubId: c.id,
        quiet: true,
      });
      return;
    }
    if (kept) {
      p.morale = Math.min(100, p.morale + 10);
      u().trust = Math.min(100, (u().trust ?? 60) + 3);
      FM.News.add({
        type: 'dressing',
        title: `${W.name(p)}: "The manager kept his word"`,
        body: `${Pe.PROMISE[x.type].label} — promise kept. ${why || ''} Morale up; the dressing room notices.${Pe.quote(p, [x.type]) ? ` He had said: ${Pe.quote(p, [x.type])}` : ''}`,
        pid: p.id,
        clubId: c.id,
        quiet: true,
      });
    } else {
      p.morale = Math.max(0, p.morale - (W.hasTrait(p, 'Loyal') ? 15 : 25));
      u().trust = Math.max(0, (u().trust ?? 60) - 8);
      if (p.hid.amb >= 12 || W.hasTrait(p, 'Mercenary')) p.wantsOut = true;
      const side = Pe.spread(p, c.id),
        taken = side.length
          ? ` ${side.length > 1 ? `${side.slice(0, -1).join(', ')} and ${side.at(-1)} take` : `${side[0]} takes`} his side — your word counts for less now.`
          : ' Your word counts for less now.';
      FM.News.add({
        type: 'dressing',
        title: `${W.name(p)} feels betrayed`,
        body: `You promised him ${Pe.PROMISE[x.type].label.toLowerCase()}. ${why || ''}${Pe.quote(p, [x.type]) ? ` He remembers: ${Pe.quote(p, [x.type])}` : ''}${p.wantsOut ? ' He wants to leave.' : ''}${taken}`,
        pid: p.id,
        clubId: c.id,
      });
    }
  }
  Pe.evalPromises = function (seasonEnd = false) {
    const s = S(),
      c = W.userClub();
    if (!c) return; // out of work: promises were voided when the job ended
    Pe.openPromises().forEach((x) => {
      const p = P(x.pid);
      if (!p || p.retired) return settle(x, null);
      const gone = p.clubId !== c.id || (p.loan && p.loan.from === c.id);
      if (x.type === 'letGo') {
        if (gone) settle(x, true, 'He got his move.');
        else if (seasonEnd) settle(x, null);
        return;
      }
      if (gone) {
        if (x.clause) return settle(x, null);
        return settle(x, x.type === 'noSell' ? false : null, x.type === 'noSell' ? 'He was sold anyway.' : '');
      }
      const due = seasonEnd || (x.year === s.year && s.day >= x.due);
      if (x.type === 'minutes' || x.type === 'debut') {
        if (p.season.apps >= x.target) settle(x, true);
        else if (due && p.inj && (p.inj.out || 0) >= 2)
          settle(x, null); // an injury excuses the miss
        else if (due)
          settle(
            x,
            false,
            `He has played ${p.season.apps - x.base} time(s) since.`,
            x.type === 'minutes' && Pe.nearMiss(p, x.target - p.season.apps),
          );
      } else if (x.type === 'contract') {
        if (p.contract > x.contract) settle(x, true);
        else if (due) settle(x, false, 'No new deal was offered.');
      } else if (x.type === 'noSell') {
        // Kept once a transfer window has opened and closed with him still here
        if (FM.Season.windowOpen()) x.sawWindow = true;
        else if (x.sawWindow || seasonEnd) settle(x, true, 'The window closed and he is still here.');
      } else if (x.type === 'status' && seasonEnd) {
        const rounds = s.comps[c.comp].fixtures.length;
        const games = Math.max(1, rounds - (x.year === s.year ? x.fromRound || 0 : 0));
        if (games < 6) return; // signed too late in the season to judge — carried over
        const played = p.season.lapps || 0,
          need = Math.ceil(games * D.STATUS[x.status].share * 0.75);
        settle(
          x,
          played >= need,
          `He played ${Math.round((100 * played) / games)}% of league games.`,
          Pe.nearMiss(p, need - played, games),
        );
      }
    });
  };
  // Renegotiating a promise: when things change (he is injured, or he simply needs longer) one tap gives a promise with a deadline
  // new time and a fresh target, once. With a reason it costs a little trust; without one he sees you backtracking and it costs more.
  Pe.RENEWABLE = ['minutes', 'debut', 'contract'];
  Pe.renegotiateReason = (x) => {
    const p = P(x.pid);
    return p && p.inj && (p.inj.out || 0) >= 4 ? 'He is injured' : null;
  };
  Pe.canRenegotiate = (x) =>
    x.state === 'open' && Pe.RENEWABLE.includes(x.type) && !x.renewed && !x.clause && !!P(x.pid);
  Pe.renegotiate = function (id) {
    const s = S(),
      x = (u().promises || []).find((y) => y.id === id),
      p = x && P(x.pid);
    if (!x || !p || !Pe.canRenegotiate(x)) return { ok: false, msg: 'That promise cannot be changed.' };
    const why = Pe.renegotiateReason(x);
    x.due = Math.max(s.day, x.due) + x.days;
    x.year = s.year;
    if (x.type === 'minutes') x.target = Math.max(x.target, p.season.apps + 3);
    else if (x.type === 'debut') x.target = p.season.apps + 1;
    x.base = x.type === 'minutes' ? p.season.apps : x.base;
    x.renewed = true;
    u().trust = Math.max(0, (u().trust ?? 60) - (why ? 1 : 3));
    if (!why) p.morale = Math.max(0, p.morale - (W.hasTrait(p, 'Loyal') ? 2 : 4));
    return {
      ok: true,
      msg: why
        ? `"Fair enough, I understand." ${Pe.PROMISE[x.type].desc(x)}.`
        : `"You're moving the goalposts." He accepts the new deadline: ${Pe.PROMISE[x.type].desc(x).toLowerCase()}.`,
    };
  };
  Pe.onBidRejected = function (p, fee) {
    const x = Pe.openPromises(p.id).find((y) => y.type === 'letGo');
    if (!x || fee < p.value * 0.9) return false;
    settle(x, false, `You turned down ${U.money(fee)}.`);
    return true;
  };
  Pe.onClause = (p) => Pe.openPromises(p.id).forEach((x) => (x.clause = true));
  Pe.onRenewed = (p) =>
    Pe.openPromises(p.id)
      .filter((x) => x.type === 'contract')
      .forEach((x) => settle(x, true));

  // ---------- One-to-one talks ----------
  Pe.TALKS = {
    praise: { label: 'Praise his form', icon: 'clap' },
    criticise: { label: 'Criticise his form', icon: 'finger' },
    minutes: { label: 'Promise more minutes', icon: 'stopwatch' },
    contract: { label: 'Promise a new contract', icon: 'pen' },
    noSell: { label: "Promise he won't be sold", icon: 'lock' },
    letGo: { label: 'Tell him he can leave', icon: 'door' },
    debut: { label: 'Promise a first-team debut', icon: 'sprout' },
    plans: { label: "He's part of my plans", icon: 'puzzle' },
  };
  Pe.canTalk = (p) => {
    const t = (u().talks || {})[p.id];
    return !t || t.year !== S().year || S().day - t.day >= 3;
  };
  Pe.talkOptions = function (p) {
    const open = Pe.openPromises(p.id).map((x) => x.type);
    const xi = W.pickXI(W.userClub().id, u().tactic).xi.some((q) => q && q.id === p.id);
    return Object.keys(Pe.TALKS).filter((k) => {
      if (open.includes(k)) return false;
      if (k === 'debut') return W.age(p) <= 20 && p.career.apps === 0;
      if (k === 'minutes') return !xi;
      if (k === 'contract') return p.contract <= S().year + 1;
      if (k === 'noSell') return FM.Season.windowOpen() || p.listed;
      return true;
    });
  };
  // What you told him: the last few things said to each player (a talk or a meeting's answer), so the feed can quote them back
  const SAID = {
    minutes: (w) => `You told me ${w} I'd get more games.`,
    contract: (w) => `You told me ${w} you'd sort out my contract.`,
    noSell: (w) => `You told me ${w} I wouldn't be sold.`,
    letGo: (w) => `You told me ${w} I could leave for the right offer.`,
    debut: (w) => `You told me ${w} I'd get my debut.`,
    plans: (w) => `You told me ${w} I was part of your plans.`,
    praise: (w) => `You said ${w} that I was playing well.`,
    criticise: (w) => `You said ${w} that I wasn't good enough.`,
  };
  const MONTH = [
    'August',
    'September',
    'October',
    'November',
    'December',
    'January',
    'February',
    'March',
    'April',
    'May',
  ];
  const whenOf = (x) => {
    const y = S().year;
    if (x.year === y) return `in ${MONTH[Math.max(0, Math.min(9, Math.floor((x.round || 0) / 4)))]}`;
    return x.year === y - 1 ? 'last season' : `back in ${x.year}`;
  };
  Pe.remember = function (p, topic) {
    const told = (u().told = u().told || {});
    const list = (told[p.id] = told[p.id] || []);
    list.push({ topic, year: S().year, round: p.clubId ? FM.Season.gamesPlayed(p.clubId) : 0 });
    if (list.length > 4) list.shift();
  };
  // His memory of what you told him, as a quote: the latest of the topics (any, when none is named), from this season or last
  Pe.quote = function (p, topics) {
    const list = ((u().told || {})[p.id] || []).filter(
      (x) => SAID[x.topic] && x.year >= S().year - 1 && (!topics || topics.includes(x.topic)),
    );
    const x = list[list.length - 1];
    return x ? `"${SAID[x.topic](whenOf(x))}"` : '';
  };
  // Does he believe you? Low trust, a history of broken promises, or a volatile personality makes promises land softly
  Pe.believes = (p) => (u().trust ?? 60) >= 35 || W.hasTrait(p, 'Loyal') || Math.random() < 0.35;
  Pe.talk = function (pid, topic) {
    const s = S(),
      p = P(pid),
      club = W.userClub();
    if (!Pe.canTalk(p)) return { ok: false, msg: `You spoke to ${W.short(p)} recently. Give it a few days.` };
    (u().talks = u().talks || {})[pid] = { day: s.day, year: s.year };
    const f = recentForm(p),
      prof = p.hid.prof,
      volatile = p.hid.temp <= 6 || W.hasTrait(p, 'Temperamental');
    let d = 0,
      msg = '';
    if (topic === 'praise') {
      if (f >= 6.9) {
        d = 8 + (W.hasTrait(p, 'Media Friendly') ? 2 : 0);
        msg = `"Thanks, boss. I feel sharp at the moment."`;
      } else if (f >= 6.3) {
        d = 3;
        msg = `"Appreciate it. I know there's more in me."`;
      } else {
        d = prof >= 14 ? 0 : -2;
        msg = `"With respect, I haven't played well." He looks unconvinced.`;
      }
    } else if (topic === 'criticise') {
      if (f < 6.4) {
        if (volatile) {
          d = -12;
          msg = `He storms out. "You always pick on me."`;
          if (p.hid.amb >= 12) p.wantsOut = true;
        } else if (prof >= 13 || W.hasTrait(p, 'Leader')) {
          d = 6;
          msg = `"You're right. I'll put it right on Saturday."`;
        } else {
          d = 1;
          msg = `He nods and says nothing.`;
        }
      } else {
        d = -10;
        msg = `"What more do you want from me?" He thinks the criticism is unfair.`;
      }
    } else if (topic === 'plans') {
      const xi = W.pickXI(club.id, u().tactic).xi.some((q) => q && q.id === p.id);
      d = xi ? 4 : p.season.apps < 3 && Sea().baseRound() > 6 ? -3 : 2;
      msg = xi
        ? `"Good to hear. I want to be here."`
        : d < 0
          ? `"Then why am I not playing?"`
          : `"I'll be ready when you need me."`;
    } else if (topic === 'letGo') {
      p.listed = true;
      d = p.hid.amb >= 13 || p.wantsOut || W.hasTrait(p, 'Mercenary') ? 8 : W.hasTrait(p, 'Loyal') ? -15 : -4;
      msg =
        d > 0
          ? `"Thank you for being honest. I think a move is right for me."`
          : `"I didn't think my time here was over." He's hurt.`;
      Pe.promise(p, 'letGo');
    } else {
      const believed = Pe.believes(p);
      const x = Pe.promise(p, topic);
      d = believed ? (topic === 'minutes' ? 10 : topic === 'debut' ? 12 : 8) : 2;
      msg = believed
        ? `"I'll hold you to that." ${Pe.PROMISE[topic].desc(x)}.`
        : `"I've heard that before." He doesn't seem to believe you — but the promise stands: ${Pe.PROMISE[topic].desc(x).toLowerCase()}.`;
      if (topic === 'minutes' || topic === 'noSell') p.flagMinutes = false;
    }
    Pe.remember(p, topic);
    p.morale = U.clamp(p.morale + d, 0, 100);
    return { ok: true, msg, d };
  };
  const Sea = () => FM.Season;

  // Player-initiated meetings arrive in the feed with choices
  Pe.requestMeeting = function (p, why, noCaptain) {
    const c = W.userClub();
    if (S().news.some((n) => n.type === 'meeting' && !n.resolved && n.pid === p.id)) return;
    // The captain steps in first (not over a contract: that is yours): he has had a word, and you decide whether to leave it
    // with him. A good leader settles more of them.
    const capt = FM.Matchday.captainOf(c.id);
    if (!noCaptain && why !== 'raise' && capt && capt !== p && capt.morale >= 40 && Math.random() < 0.6) {
      const chance = U.clamp(0.1 + (capt.hid.lead - 6) * 0.045 + (W.hasTrait(capt, 'Leader') ? 0.1 : 0), 0.1, 0.85);
      return FM.News.add({
        type: 'meeting',
        title: `${W.name(capt)} has had a word with ${W.name(p)}`,
        body: `${W.short(capt)}, your captain (${FM.Matchday.leadWord(capt).toLowerCase()}), noticed ${W.short(p)} was ${why === 'minutes' ? 'unhappy with his playing time' : 'down'} and took him aside. ${chance >= 0.6 ? 'He thinks he has it in hand.' : chance >= 0.35 ? 'He is not sure it will be enough.' : 'He admits it may not be enough on its own.'}${Pe.quote(p) ? ` ${W.short(p)} remembers: ${Pe.quote(p)}` : ''}`,
        pid: p.id,
        clubId: c.id,
        why,
        capt: capt.id,
        chance,
        choices: [
          { k: 'capLeave', label: 'Leave it to the captain' },
          { k: 'capTalk', label: "I'll talk to him myself" },
        ],
      });
    }
    const opts =
      why === 'minutes'
        ? [
            ['minutes', 'Promise more minutes'],
            ['fight', 'Fight for your place'],
            ['letGo', "We'll listen to offers"],
          ]
        : why === 'raise'
          ? [
              ['contract', 'Promise a new contract'],
              ['later', 'Not now'],
              ['plans', "You're part of my plans"],
            ]
          : [
              ['plans', "You're part of my plans"],
              ['fight', 'Keep working hard'],
            ];
    const body =
      why === 'minutes'
        ? `${p.personality === 'Mercenary' ? 'His agent has been making calls.' : 'He wants to know where he stands.'} Morale is ${W.moraleLabel(p.morale)[0].toLowerCase()}.`
        : why === 'raise'
          ? `He's been one of our best players and thinks his ${U.money(p.wage)}/wk contract doesn't reflect it.`
          : 'He has something on his mind.';
    const q = Pe.quote(p, why === 'raise' ? ['contract', 'praise'] : ['minutes', 'plans', 'debut', 'praise']);
    FM.News.add({
      type: 'meeting',
      title: `${W.name(p)} asks for a meeting`,
      body: q ? `${body} ${q}` : body,
      pid: p.id,
      clubId: c.id,
      why,
      choices: opts.map(([k, label]) => ({ k, label })),
    });
  };
  Pe.resolveMeeting = function (n, i) {
    if (n.resolved) return;
    const p = P(n.pid),
      ch = n.choices[i];
    n.resolved = ch.label;
    if (!p || !W.isUser(p.clubId)) {
      n.reply = 'He has since left the club.';
      return;
    }
    if (ch.k === 'capLeave' || ch.k === 'capTalk') {
      const capt = P(n.capt),
        cn = capt ? W.short(capt) : 'The captain';
      if (ch.k === 'capTalk') {
        n.reply = 'You take it from here.';
        return Pe.requestMeeting(p, n.why, true);
      }
      if (Math.random() < (n.chance || 0.4)) {
        p.morale = U.clamp(p.morale + 9, 0, 100);
        if (n.why === 'minutes') p.flagMinutes = true; // (settled: not raised again at once)
        n.reply = `${cn} has talked him round. He is in better spirits.`;
        if (capt) capt.morale = U.clamp(capt.morale + 2, 0, 100);
      } else {
        p.morale = U.clamp(p.morale - 2, 0, 100);
        n.reply = `${cn}'s word did not land. He still wants a proper conversation with you.`;
        return Pe.requestMeeting(p, n.why, true);
      }
      return;
    }
    if (Pe.TALKS[ch.k]) {
      (u().talks = u().talks || {})[p.id] = null;
      const r = Pe.talk(p.id, ch.k);
      n.reply = r.msg;
      return;
    }
    if (ch.k === 'fight') {
      const ok = p.hid.prof >= 12 || W.hasTrait(p, 'Leader');
      p.morale = U.clamp(p.morale + (ok ? 6 : -8), 0, 100);
      n.reply = ok
        ? '"Fair enough. I\'ll make it impossible to leave me out."'
        : '"I\'ve worked hard enough." He leaves the meeting frustrated.';
      if (!ok && p.hid.amb >= 14) p.wantsOut = true;
    } else if (ch.k === 'later') {
      p.morale = U.clamp(p.morale - (p.hid.amb >= 13 ? 12 : 5), 0, 100);
      n.reply = '"I see." He is disappointed.';
    }
  };

  // ---------- Board ----------
  // (board meetings and requests: FM.Board, js/board.js)
  // Mid-season review; a struggling manager gets a 5-game ultimatum
  Pe.midSeason = function () {
    const s = S(),
      c = W.userClub();
    u().board = u().board && u().board.year === s.year ? u().board : { year: s.year, meetings: 0 };
    if (u().board.review) return;
    u().board.review = true;
    const pos = W.position(c.id),
      exp = Sea().expectedPos(c),
      conf = Math.round(c.boardConf);
    const firstSeason = (u().joinedClubYear || u().joined) === s.year;
    let body = `Halfway verdict: ${U.ordinal(pos)} (expected ${U.ordinal(exp)}). Board confidence ${conf}%.`;
    if (conf < 35 && !firstSeason) {
      const row = s.comps[c.comp].table[c.id];
      u().board.ultimatum = { from: row.p, pts: row.pts, games: 5, need: W.rule(c.comp, 'win') * 2 + 1, done: false };
      body += `\n\nULTIMATUM: take at least ${U.plural(u().board.ultimatum.need, 'point')} from the next 5 league games — or you're gone.`;
    } else
      body +=
        conf >= 70
          ? '\n\nThe board are delighted. Keep it up.'
          : conf >= 50
            ? '\n\nSteady progress. The board expect it to continue.'
            : '\n\nThe board want to see improvement in the second half.';
    FM.News.add({ type: 'board', title: 'Mid-season board review', body, clubId: c.id, big: conf < 35 });
  };
  Pe.ultimatum = () => {
    const b = u().board;
    return b && b.year === S().year && b.ultimatum && !b.ultimatum.done ? b.ultimatum : null;
  };
  Pe.ultimatumFailed = function () {
    const x = Pe.ultimatum();
    if (!x) return false;
    const c = W.userClub(),
      row = S().comps[c.comp].table[c.id];
    const played = row.p - x.from,
      got = row.pts - x.pts;
    if (got >= x.need) {
      x.done = true;
      c.boardConf = Math.min(100, c.boardConf + 12);
      FM.News.add({
        type: 'board',
        title: 'Ultimatum met',
        body: `${U.pts(got)} from ${played} game${played === 1 ? '' : 's'}. The board are satisfied — for now.`,
        clubId: c.id,
      });
      return false;
    }
    if (played >= x.games || got + (x.games - played) * W.rule(c.comp, 'win') < x.need) {
      x.done = true;
      return true;
    }
    return false;
  };

  // Reminders (mid-season and near the end) listing players whose contracts expire this season
  Pe.contractReminder = function (round) {
    const s = S(),
      c = W.userClub(),
      n = s.comps[c.comp].fixtures.length;
    const due = [10, n - 5, n - 2].filter((r) => r >= 0);
    const r = (u().contractRem =
      u().contractRem && u().contractRem.year === s.year ? u().contractRem : { year: s.year, done: [] });
    const at = due.find((d) => round >= d && !r.done.includes(d));
    if (at == null) return;
    r.done.push(...due.filter((d) => d <= round));
    const exp = W.squad(c.id)
      .filter((p) => !p.loan && p.contract <= s.year)
      .sort((a, b) => b.ca - a.ca);
    if (!exp.length) return;
    const left = n - round;
    FM.News.add({
      type: 'contracts',
      title: `${exp.length} contract${exp.length === 1 ? '' : 's'} expire${exp.length === 1 ? 's' : ''} this season`,
      body: `${left} league games left. Anyone you don't re-sign leaves on a free in the summer. Tap a player to open talks.`,
      pids: exp.map((p) => p.id),
      clubId: c.id,
    });
  };

  // ---------- Coaching badges ----------
  Pe.nextBadge = () => D.BADGES[D.BADGES.indexOf(u().badges) + 1] || null;
  Pe.courseReq = (b) => (b === 'Continental A' ? 20 : b === 'Continental Pro' ? 60 : 0);
  // The games in charge that count toward a licence: club matches and national-team matches both (3 of 20)
  // ---------- The interview ----------
  // Before a job the board asks three things: the plan for the club, how the money would be used and how the side would play. What it
  // wants depends on the club (its identity and where it stands against its league) and on the manager's name against its own.
  // Impressed: a little more trust at the start and a bigger budget. Content: the usual start. Doubtful: less trust, a smaller budget, and
  // the offer stands as a counter-offer to take or leave. Nobody is turned away: the board that made an offer has chosen him.
  Pe.INTERVIEW = [
    {
      id: 'plan',
      q: 'What is your plan for the club?',
      opts: [
        ['ambitious', 'Go for the top: promotion, a cup run, a place in Europe'],
        ['steady', 'Stabilise first, then build'],
        ['youth', 'Build around young players from the academy'],
      ],
    },
    {
      id: 'money',
      q: 'How would you use the transfer budget?',
      opts: [
        ['spend', 'Spend it on proven players, now'],
        ['careful', 'Keep it small: wages and fees within the means'],
        ['trade', 'Buy talent, sell at a profit, reinvest'],
      ],
    },
    {
      id: 'style',
      q: 'How will the team play?',
      opts: [
        ['attack', 'Attacking football the supporters will come to see'],
        ['solid', 'Organised and hard to beat'],
        ['flex', 'It depends on the opponent and the squad'],
      ],
    },
  ];
  // what each identity wants of each answer: 2 a good fit, 1 acceptable, 0 neutral, -1 against
  const WANTS = {
    plan: {
      oil: { ambitious: 2, steady: -1, youth: 0 },
      giant: { ambitious: 2, steady: 0, youth: 0 },
      historic: { ambitious: 1, steady: 1, youth: 0 },
      fallen: { ambitious: 2, steady: 1, youth: 0 },
      fan: { ambitious: 0, steady: 2, youth: 1 },
      youth: { ambitious: 0, steady: 1, youth: 2 },
      selling: { ambitious: 0, steady: 1, youth: 2 },
    },
    money: {
      oil: { spend: 2, careful: -1, trade: 0 },
      giant: { spend: 2, careful: 0, trade: 1 },
      historic: { spend: 1, careful: 1, trade: 1 },
      fallen: { spend: 1, careful: 1, trade: 1 },
      fan: { spend: -1, careful: 2, trade: 1 },
      youth: { spend: -1, careful: 1, trade: 2 },
      selling: { spend: -1, careful: 1, trade: 2 },
    },
    style: {
      oil: { attack: 2, solid: 0, flex: 1 },
      giant: { attack: 2, solid: 0, flex: 1 },
      historic: { attack: 1, solid: 1, flex: 1 },
      fallen: { attack: 1, solid: 1, flex: 1 },
      fan: { attack: 2, solid: 0, flex: 1 },
      youth: { attack: 1, solid: 1, flex: 1 },
      selling: { attack: 1, solid: 1, flex: 1 },
    },
  };
  Pe.interviewResult = function (club, answers) {
    const S = FM.S,
      us = S.user,
      id = WANTS.plan[club.identity] ? club.identity : 'historic';
    let score = 0;
    for (const q of Pe.INTERVIEW) {
      const a = answers[q.id];
      score += a == null ? 0 : WANTS[q.id][id][a];
    }
    // a weak side asked to go for the top does not believe it: the plan has to fit where the club stands
    const comp = S.comps[club.comp],
      weak = comp && FM.Season.expectedPos && FM.Season.expectedPos(club) > Math.ceil((comp.clubs || []).length / 2);
    if (weak && answers.plan === 'ambitious') score -= 1.5;
    // a name that does not match the club's is a gamble for the board
    if (club.rep > us.rep + 14) score -= 1;
    const outcome = score >= 4 ? 'impressed' : score >= 1.5 ? 'content' : 'doubtful';
    return {
      score,
      outcome,
      trust: outcome === 'impressed' ? 8 : outcome === 'content' ? 2 : -6,
      budget: outcome === 'impressed' ? 1.1 : outcome === 'content' ? 1 : 0.9,
      text:
        outcome === 'impressed'
          ? `The board are impressed: your answers are what ${club.name} want to hear. They start with trust in you and add to the transfer budget.`
          : outcome === 'content'
            ? 'The board are content. Your plans are workable, and the job is yours on the usual terms.'
            : `The board have doubts: your plans do not sit well with ${club.name}. They still offer the job, with less trust to begin with and a smaller transfer budget. Take it, or walk away.`,
    };
  };
  // The result applied once the job is taken (takeCharge has set the board's trust to its usual 70)
  Pe.interviewApply = function (club, res) {
    club.boardConf = Math.max(10, Math.min(100, club.boardConf + res.trust));
    if (res.budget !== 1) club.budget = Math.round((club.budget * res.budget) / 1e4) * 1e4;
    FM.News.add({
      type: 'board',
      title: `Interview at ${club.name}: ${res.outcome === 'impressed' ? 'a strong start' : res.outcome === 'content' ? 'the job is yours' : 'a cautious welcome'}`,
      body: res.text,
      clubId: club.id,
    });
  };
  // The manager's own pay, a week at a time: what his club (or his federation, for a national-team job with no club) pays for a name
  // like his, and what he has kept of it. A manager with two jobs is paid for both; with none, nothing comes in.
  Pe.weeklyPay = function () {
    const S = FM.S,
      us = S.user,
      c = us.clubId && S.clubs[us.clubId],
      t = us.nation && S.nteams && S.nteams[us.nation];
    const scale = (rep) => Math.max(300, Math.round((6 * (rep / 10) ** 3) / 50) * 50);
    return (c ? scale(c.rep) : 0) + (t ? Math.round((scale(t.rep || 50) * (c ? 0.4 : 0.8)) / 50) * 50 : 0);
  };
  Pe.payDay = function () {
    const us = FM.S.user;
    if (!us) return;
    us.pay = Pe.weeklyPay();
    us.savings = Math.round((us.savings || 0) + us.pay / 7);
  };
  Pe.gamesInCharge = () => u().stats.games + (u().ntStats ? u().ntStats.games : 0);
  Pe.startCourse = function () {
    const b = Pe.nextBadge(),
      c = W.userClub();
    if (!b) return { ok: false, msg: 'You already hold the top licence.' };
    // (a manager with a national team and no club has no club to pay: the federation does)
    if (!c && !W.hasNationJob())
      return { ok: false, msg: 'Courses are paid for by your club or federation — take a job first.' };
    if (u().course) return { ok: false, msg: 'You are already on a course.' };
    const spec = D.BADGE_COURSE[b],
      games = Pe.gamesInCharge();
    if (games < Pe.courseReq(b))
      return {
        ok: false,
        msg: `The ${b} course needs ${U.plural(Pe.courseReq(b), 'game')} of experience (you have ${games}).`,
      };
    if (c && c.balance < spec.cost) return { ok: false, msg: "The club can't cover the course fee." };
    if (c) c.balance -= spec.cost;
    u().course = { badge: b, until: S().day + spec.days, year: S().year, days: spec.days };
    return {
      ok: true,
      msg: `Enrolled on the ${b} licence. ${U.plural(spec.days, 'day')} of study (${U.money(spec.cost)}, paid by ${c ? 'the club' : 'the federation'}).`,
    };
  };
  Pe.courseTick = function () {
    const x = u().course;
    if (!x) return;
    if (x.year !== S().year) x.until -= S().calendar.length; // season rolled over mid-course
    x.year = S().year;
    if (S().day >= x.until) {
      u().badges = x.badge;
      u().course = null;
      u().rep = Math.min(99, u().rep + D.BADGE_COURSE[x.badge].rep);
      FM.Stories.share({
        kicker: 'COACHING',
        title: `${u().name} earns the ${x.badge} licence`,
        sub: 'New doors open — bigger clubs and national teams now take notice.',
        big: 'cap',
        clubId: (W.userClub() || {}).id,
      });
    }
  };
  // Better-qualified managers drill tactics faster
  Pe.badgeBonus = () => 1 + Math.max(0, D.BADGES.indexOf(u().badges) - 1) * 0.12;

  // ---------- Daily / seasonal hooks ----------
  Pe.tick = function () {
    const s = S(),
      cal = FM.Season.today();
    if (!s.user) return;
    Pe.courseTick();
    if (!W.employed()) return; // everything below is about your club
    Pe.evalPromises(false);
    FM.Board.tick(); // the four board meetings (the mid-season review opens the winter one)
    if (cal && cal.type === 'league') Pe.contractReminder(Sea().gamesPlayed(W.userClub().id));
    // Star performers on modest wages ask for a raise
    if (cal && cal.type === 'league' && Math.random() < 0.08) {
      const c = W.userClub();
      const cand = W.squad(c.id).filter(
        (p) =>
          !p.loan &&
          W.age(p) <= 29 &&
          p.form.length >= 4 &&
          recentForm(p, 5) >= 7.1 &&
          p.wage < W.wageFor(p) * 0.7 &&
          !Pe.openPromises(p.id).some((x) => x.type === 'contract') &&
          !p.askedRaise,
      );
      if (cand.length) {
        const p = U.pick(cand);
        p.askedRaise = s.year;
        Pe.requestMeeting(p, 'raise');
      }
    }
  };
  // ---------- What is driving a player's mood ----------
  // The biggest reasons he is happy or unhappy, each with its size (a rough guide to how far it moves him), worked out
  // from where things stand: playing time against what he expects, the team's run, his own form, promises kept or broken,
  // his contract and pay, injuries. Largest first.
  Pe.moodFactors = function (p) {
    const s = S(),
      club = s.clubs[p.clubId];
    if (!club) return [];
    const out = [],
      add = (k, d, t) => d && out.push({ k, d, t });
    const games = FM.Season.gamesPlayed(p.clubId);
    if (games >= 4 && !p.inj && !p.loan) {
      const share = p.season.apps / games,
        exp = FM.D.STATUS[FM.Contracts.expectedStatus(p, club)].share;
      if (exp - share > 0.15)
        add(
          'time',
          -Math.round(Math.min(25, (exp - share) * 50) * FM.Season.benchK(p)),
          `Not getting the games he expects: ${p.season.apps} of ${games}`,
        );
      else if (share - exp >= 0.1)
        add('time', Math.round(Math.min(10, (share - exp) * 20)), 'Playing as much as he wants');
    }
    const conf = club.conf || 0;
    if (Math.abs(conf) >= 0.25)
      add('team', Math.round(conf * 8), conf > 0 ? 'The team is on a good run' : 'The team is struggling');
    if (p.form.length >= 4) {
      const avg = U.avg(p.form.slice(-5));
      const d = Math.round((avg - 6.6) * 5);
      if (Math.abs(d) >= 2) add('form', d, d > 0 ? 'Playing well' : 'Out of form');
    }
    const prom = (u().promises || []).filter((x) => x.pid === p.id && (x.year ?? s.year) >= s.year - 1);
    if (prom.some((x) => x.state === 'broken' && !x.minor)) add('promise', -8, 'A promise to him was broken');
    else if (prom.some((x) => x.state === 'broken')) add('promise', -2, 'You fell just short of a promise');
    else if (prom.some((x) => x.state === 'kept')) add('promise', 5, 'You kept your word');
    else if (prom.some((x) => x.state === 'open')) add('promise', 2, 'Waiting on your promise');
    if (p.contract <= s.year && !p.pre) add('contract', -4, 'His contract is running down');
    if (p.wage < W.wageFor(p) * 0.8) add('pay', -6, 'Underpaid for his level');
    if (p.wantsOut) add('away', -10, 'He wants to leave');
    if (W.hasTrait(p, 'Homesick') && club.nat !== p.nat && club.nat !== p.nat2) add('home', -6, 'Far from home');
    const restless = FM.Season.restless(p, club);
    if (restless) add('ambition', -Math.min(8, restless), 'Wants to test himself at a bigger club');
    if (W.hasTrait(p, 'Homebody'))
      FM.Season.atHome(p, club) ? add('home', 3, 'Happy close to home') : add('home', -4, 'Would rather be at home');
    if (p.inj && (p.inj.out || 0) >= 6) add('injury', -5, 'A long injury');
    // a name bigger than his club: he looks up the ladder
    const big = W.rep(p) - club.rep;
    if (big >= 15) add('rep', -Math.min(10, Math.round((big - 10) / 2)), 'His name is bigger than the club');
    if (FM.Matchday.captainOf(club.id) === p) add('captain', 3, 'Captain of the club');
    return out.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5);
  };

  // ---------- Thinking of retiring ----------
  // Late in the season a veteran of yours who may stop comes to you first: ask for one more year (he may say no),
  // give him a send-off, or leave it to him. p.retiring / p.stayOn hold the season it was said in.
  Pe.RETIRE_ASK = { from: 0.65, chance: 0.2 }; // (the point of the season, and how likely he must be to stop)
  Pe.retireTalk = function () {
    const s = S(),
      c = W.userClub();
    if (!c || s.user.sacked || s.day < s.calendar.length * Pe.RETIRE_ASK.from) return;
    if (s.news.some((n) => n.type === 'desk' && n.kind === 'retire' && !n.resolved)) return;
    const p = W.squad(c.id).find(
      (q) => !q.loan && q.retireAsked !== s.year && FM.Season.retireChance(q) >= Pe.RETIRE_ASK.chance,
    );
    if (!p) return;
    p.retireAsked = s.year;
    FM.Market.desk({
      kind: 'retire',
      pid: p.id,
      title: `${W.name(p)} is thinking of retiring`,
      body: `At ${W.age(p)}, he says this season may be his last. What do you tell him?`,
      choices: [
        { k: 'stay', label: 'Ask him for one more season' },
        { k: 'bye', label: 'Give him a send-off' },
        { k: 'leave', label: 'Leave it to him' },
      ],
      def: 2,
      rec: 2,
    });
  };
  // How likely he is to play on when asked: a happy, professional regular is the easiest to keep
  Pe.stayChance = function (p) {
    const games = FM.Season.gamesPlayed(p.clubId),
      share = games ? p.season.apps / games : 0.4;
    return U.clamp(
      0.45 + (p.morale - 50) / 100 + (p.hid.prof - 10) * 0.03 + (share - 0.4) * 0.5 - (W.age(p) - 33) * 0.07,
      0.05,
      0.9,
    );
  };
  Pe.retireAnswer = function (n, k, p) {
    const s = S(),
      c = W.userClub();
    if (!p || !c || p.clubId !== c.id) return { msg: '' };
    if (k === 'stay') {
      if (Math.random() < Pe.stayChance(p)) {
        p.stayOn = s.year;
        p.contract = Math.max(p.contract, s.year + 1);
        p.morale = Math.min(100, p.morale + 6);
        return { msg: `${W.short(p)} agrees to one more season.` };
      }
      p.retiring = s.year;
      return { msg: `${W.short(p)} thanks you, but his mind is made up: he retires at the end of the season.` };
    }
    if (k === 'bye') {
      p.retiring = s.year;
      p.morale = Math.min(100, p.morale + 10);
      c.fanMood = U.clamp(c.fanMood + 3, 0, 100);
      FM.News.add({
        type: 'headline',
        paper: 'The Daily Touchline',
        title: `${W.name(p)} to retire at the end of the season`,
        body: `${c.name} will give him a send-off. The supporters have already started on the banners.`,
        pid: p.id,
        clubId: c.id,
      });
      return { msg: `${W.short(p)} will bow out at the end of the season, with a send-off.` };
    }
    return { msg: `${W.short(p)} will decide in the summer.` };
  };

  // ---------- Staff who disagree ----------
  // Now and then two of your staff see a prospect differently: one says bring him into the first team, the other says
  // another year in the youth side. You decide; at the season's end it shows who was right, and each keeps a record.
  // How a personality leans on young players (Outspoken, Loyal and Pragmatic follow what they see)
  const LEAN = { Ambitious: 1, Innovative: 1, Cautious: -1, 'Old-School': -1 };
  const ROLE = { assistant: 'Assistant manager', coach: 'First-team coach', director: 'Sporting director' };
  Pe.callRecord = (k) => {
    const r = (u().staffCalls || {})[k];
    return r && r.n ? `right ${r.right} of ${r.n} call${r.n > 1 ? 's' : ''}` : '';
  };
  const SAY_UP = [
    "He's ready. Another year in the youth side won't teach him anything.",
    'He trains like a first-teamer. Give him minutes.',
    "The lad has outgrown the youth side. Don't hold him back.",
  ];
  const SAY_HOLD = [
    'He needs another year. Rush him and we could lose him.',
    "Not yet. He isn't strong enough for the first team.",
    "He's got the talent but not the legs. Let him play against his own age.",
  ];
  Pe.staffDebate = function () {
    const s = S(),
      c = W.userClub();
    if (!c || s.user.sacked || Math.random() > 0.04) return;
    if (s.news.some((n) => n.type === 'desk' && n.kind === 'staff' && !n.resolved)) return;
    const lvl = W.levelFor(c.rep),
      done = new Set((u().debates || []).filter((d) => d.year === s.year).map((d) => d.pid));
    const cands = W.squad(c.id).filter(
      (p) => p.team && !p.loan && W.age(p) <= 21 && p.ca >= lvl - 18 && p.pa >= lvl - 6 && !done.has(p.id),
    );
    if (!cands.length) return;
    const p = U.pick(cands),
      ready = p.ca >= lvl - 10;
    /** @type {any[]} */
    const voices = Object.keys(ROLE)
      .map((k) => {
        const st = FM.Staff.get(k);
        if (st.vacant) return null;
        const lean = LEAN[st.personality] || 0,
          sees = Math.random() < 0.5 + st.ability / 40 ? ready : !ready;
        return { k, st, says: lean > 0 ? true : lean < 0 ? false : sees };
      })
      .filter(Boolean);
    const yes = voices.filter((v) => v.says),
      no = voices.filter((v) => !v.says);
    // Everyone agrees and he is ready: one voice says so in the feed, and no decision is asked for
    if (yes.length >= 2 && !no.length && ready) {
      const v = yes.slice().sort((x, y) => y.st.ability - x.st.ability)[0];
      (u().debates = u().debates || []).push({ pid: p.id, year: s.year, voice: v.k, judged: true });
      FM.News.add({
        type: 'dressing',
        title: `${ROLE[v.k]} backs ${W.name(p)} for the first team`,
        body: `${v.st.fn} ${v.st.ln}: "${U.pick(SAY_UP)}" The rest of your staff see it the same way.`,
        pid: p.id,
        clubId: c.id,
        quiet: true,
      });
      return;
    }
    if (!yes.length || !no.length) return;
    const a = U.pick(yes),
      b = U.pick(no),
      name = (v) => `${v.st.fn} ${v.st.ln}`;
    const rec = (v) => (Pe.callRecord(v.k) ? ` (${Pe.callRecord(v.k)} so far)` : '');
    (u().debates = u().debates || []).push({
      pid: p.id,
      year: s.year,
      up: a.k,
      hold: b.k,
      ca0: p.ca,
      choice: null,
      judged: false,
    });
    FM.Market.desk({
      kind: 'staff',
      title: `${ROLE[a.k]} and ${ROLE[b.k].toLowerCase()} disagree over ${W.name(p)}`,
      body: `${W.name(p)} (${W.age(p)}, ${W.posLabel(p)}) is in your ${p.team === 'u18' ? 'U18' : 'U21'} side.\n\n${name(a)}, ${ROLE[a.k].toLowerCase()}${rec(a)}: "${U.pick(SAY_UP)}"\n\n${name(b)}, ${ROLE[b.k].toLowerCase()}${rec(b)}: "${U.pick(SAY_HOLD)}"`,
      pid: p.id,
      def: 1,
      choices: [
        { k: 'up', label: `Back ${a.st.ln}: bring him up` },
        { k: 'hold', label: `Back ${b.st.ln}: keep him in the youth side` },
      ],
    });
  };
  // The desk decision: promote or hold him
  Pe.staffAnswer = function (n, k, p) {
    const d = (u().debates || []).find((x) => x.pid === n.pid && x.year === n.year && !x.choice);
    if (d) d.choice = k;
    if (!p) return { msg: '' };
    if (k === 'up') p.team = undefined;
    else p.team = W.age(p) <= 18 ? 'u18' : 'u21';
    p.teamSet = true;
    return {
      msg:
        k === 'up'
          ? `${W.short(p)} joins the first-team squad.`
          : `${W.short(p)} stays in the youth side another year.`,
    };
  };
  // At the season's end: was he ready? Whoever called it right gets it on their record, and the feed says so
  Pe.judgeDebates = function () {
    const s = S(),
      c = W.userClub();
    for (const d of u().debates || []) {
      if (d.judged || d.year !== s.year) continue;
      d.judged = true;
      const p = s.players[d.pid];
      if (!p || !c || p.clubId !== c.id) continue;
      const apps = p.season.apps,
        good = apps >= 8 && p.season.rsum / apps >= 6.7;
      const ready = p.ca >= W.levelFor(c.rep) - 10 || (d.choice === 'up' && good);
      const right = ready ? d.up : d.hold,
        wrong = ready ? d.hold : d.up;
      const calls = (u().staffCalls = u().staffCalls || {});
      for (const k of [d.up, d.hold]) {
        calls[k] = calls[k] || { right: 0, n: 0 };
        calls[k].n++;
      }
      calls[right].right++;
      const rs = FM.Staff.get(right),
        ws = FM.Staff.get(wrong);
      FM.News.add({
        type: 'club',
        title: `${rs.fn} ${rs.ln} was right about ${W.name(p)}`,
        body: `${ready ? 'He was ready' : 'He needed more time'}: ${W.short(p)} is ${W.stars(p.ca, p.pos)}★ now (${W.stars(d.ca0, p.pos)}★ then)${apps ? `, with ${U.plural(apps, 'appearance')} at ${(p.season.rsum / apps).toFixed(1)}` : ''}. ${ROLE[right]} ${rs.ln} had it; ${ROLE[wrong].toLowerCase()} ${ws.ln} didn't.${d.choice ? ` You backed ${d.choice === (ready ? 'up' : 'hold') ? 'the right call' : 'the other side'}.` : ''}`,
        pid: p.id,
        clubId: c.id,
      });
    }
  };
  Pe.seasonEnd = function () {
    if (S().user) {
      Pe.evalPromises(true);
      Pe.judgeDebates();
    }
  };
  Pe.newSeason = function () {
    const s = S();
    if (!s.user) return;
    u().board = { year: s.year, meetings: 0 };
    u().promises = (u().promises || []).filter((x) => x.state === 'open' || x.year >= s.year - 1).slice(-40);
    Object.values(s.players).forEach((p) => {
      if (p.askedRaise && p.askedRaise < s.year) delete p.askedRaise;
    });
  };
})();
