// @ts-check
// Transfer market depth: the deadline (warning, deadline day, the window's summary), trials for free agents,
// loanees who aren't playing, fee talks that go back and forth, a relative market (who needs to sell, who needs to
// buy), players choosing between clubs, and structured fees (instalments, add-ons, sell-on clauses) with the
// payments they leave behind. Decisions for you arrive in the feed as 'desk' items.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W;
  const M = (FM.Market = /** @type {any} */ ({}));
  const S = () => FM.S;
  const now = () => FM.Season.dayIndex();

  M.DEADLINE_WARN = 3; // days before the deadline that the warning arrives
  M.TRIAL_DAYS = 4; // about a fortnight
  M.MAX_TRIALS = 3;
  M.LOAN_GAMES = 6; // games at the borrowing club before we judge a loanee's minutes
  M.LOAN_SHARE = 0.4; // fewer appearances than this share of those games: not playing enough
  M.RIVAL_CHANCE = 0.3; // chance that other clubs are also chasing a player you go for
  M.DESK_DAYS = 3; // an unanswered desk decision is settled with its default after this many days

  const state = () => (S().market = S().market || { open: false, from: 0 });
  const payments = () => (S().payments = S().payments || []);

  // ---------- The window and its deadline ----------
  // Is the window open on a given day of this season? (Sea.windowOpen asks about today)
  const openOn = function (day) {
    const s = S(),
      d0 = s.day;
    if (day >= s.calendar.length) return false;
    s.day = day;
    try {
      return FM.Season.windowOpen();
    } finally {
      s.day = d0;
    }
  };
  /** @type {any} */
  let leftCache = { k: null, v: 0 };
  // Days of the window left, today included (0 = shut)
  M.daysLeft = function () {
    const s = S(),
      k = `${s.year}-${s.day}`;
    if (leftCache.k === k && leftCache.S === s) return leftCache.v;
    let n = 0;
    if (FM.Season.windowOpen()) while (openOn(s.day + n)) n++;
    leftCache = { k, v: n, S: s };
    return n;
  };
  M.isDeadline = () => M.daysLeft() === 1;
  // The window in the calendar's own dates, for every screen and message that speaks of it (one source: the days that open it): when the
  // window open now closes (the last open day, at 23:00), or when the next one opens and closes; days left count the days of the calendar
  // (the matchday ticker that "slipped" counted entries of the calendar, which are not always a day apart)
  M.windowInfo = function () {
    const s = S(),
      cal = s.calendar || [],
      open = FM.Season.windowOpen(),
      dn = FM.Season.dnToday();
    const lastOpen = (d) => {
      while (openOn(d + 1)) d++;
      return d;
    };
    let closeAt = null,
      openAt = null;
    if (open) closeAt = lastOpen(s.day);
    else {
      let d = s.day + 1;
      while (d < cal.length && !openOn(d)) d++;
      if (d < cal.length) {
        openAt = d;
        closeAt = lastOpen(d);
      }
    }
    const dnOf = (i) => (i != null && cal[i] && typeof cal[i].dn === 'number' ? cal[i].dn : null);
    const closeDn = dnOf(closeAt),
      openDn = dnOf(openAt);
    const when = (x) => (x == null ? '' : W.dateText(x));
    const daysLeft =
      open && closeDn != null && typeof dn === 'number' ? Math.max(1, closeDn - dn + 1) : open ? M.daysLeft() : 0;
    return {
      open,
      closeDn,
      openDn,
      daysLeft,
      closes: closeDn != null ? `${when(closeDn)} 23:00` : '',
      opens: when(openDn),
      // a sentence for the screens: "Closes Tue 23 Feb 23:00 (3 days left)" / "Opens Sat 6 Dec, closes Wed 10 Dec 23:00"
      text: open
        ? daysLeft === 1
          ? `Deadline day: closes today at 23:00`
          : `Closes ${closeDn != null ? `${when(closeDn)} 23:00` : 'soon'} (${U.plural(daysLeft, 'day')} left)`
        : openDn != null
          ? `Opens ${when(openDn)}, closes ${closeDn != null ? `${when(closeDn)} 23:00` : 'later'}`
          : 'Opens again in next season’s pre-season',
    };
  };

  // Once a day, as each new day begins (after the previous one is played)
  M.newDay = function () {
    const s = S(),
      mk = state(),
      open = FM.Season.windowOpen(),
      employed = W.employed() && !s.user.sacked;
    if (open && !mk.open) mk.from = Math.max(0, s.day - 1); // it opened on the day just played
    if (!open && mk.open && employed) M.windowClosed();
    mk.open = open;
    if (employed) {
      const left = M.daysLeft();
      if (left === M.DEADLINE_WARN) M.warnDeadline(left);
      if (left === 1) M.deadlineDay();
      M.trialsDaily();
      M.loanWatch();
      M.preWatch();
      M.aiLoanBids();
      M.poachYouth();
      M.agentPush();
      FM.People.requestDesk();
    }
    M.aiPreContracts();
    M.payDue();
    M.expire();
    M.expireBids();
  };
  // A bid you don't answer lapses after a few days, and when the window shuts (clubs don't wait for ever)
  M.BID_DAYS = 5;
  M.expireBids = function () {
    const s = S(),
      open = FM.Season.windowOpen(),
      lapsed = [];
    for (const n of s.news) {
      if (n.type !== 'bid' || !n.data || n.data.status !== 'open') continue;
      if (s.year > n.year || s.day - n.day >= M.BID_DAYS || !open) {
        n.data.status = 'expired';
        n.reply = open ? 'No answer came, so they moved on.' : 'The window closed before you answered.';
        // (an offer that lapses while the sim runs is said so in the feed, so it is not found gone: the same for a sale that was never made)
        const p = s.players[n.data.pid],
          buyer = s.clubs[n.data.from];
        if (p && buyer && n.data.status === 'expired' && W.ownPlayer(p) && FM.News)
          lapsed.push({
            type: 'club',
            title: `${buyer.name}'s ${n.data.loan ? 'loan offer' : 'bid'} for ${W.name(p)} lapsed`,
            body: `${open ? `No answer came within ${U.plural(M.BID_DAYS, 'day')}.` : 'The window closed before you answered.'} ${buyer.name} ${n.data.loan ? 'asked for a loan' : `offered ${U.money(n.data.fee)}`}; ${W.name(p)} is still at the club.`,
            pid: p.id,
            clubId: buyer.id,
          });
      }
    }
    lapsed.forEach((x) => FM.News.add(x));
  };

  // What you still have in hand a few days before the deadline
  M.warnDeadline = function (left) {
    const s = S(),
      c = W.userClub();
    const sq = W.squad(c.id).filter((p) => !p.loan || p.loan.from !== c.id);
    const want = D.SQUAD_TIER.full;
    const thin = Object.keys(want)
      .filter((pos) => sq.filter((p) => p.pos === pos).length < want[pos] - (pos === 'GK' ? 1 : 0))
      .map((pos) => D.POS_NAME[pos].toLowerCase());
    const bids = s.news.filter((n) => n.type === 'bid' && n.data.status === 'open').length;
    const listed = sq.filter((p) => p.listed && W.ownPlayer(p)).length;
    const bits = [`Budget ${U.money(c.budget)}.`];
    if (thin.length) bits.push(`Thin at ${thin.join(', ')}.`);
    const shortReg = FM.Reg.real() ? FM.Reg.shortfalls(c) : [];
    for (const g of shortReg)
      bits.push(
        `Short of ${g.label}: ${g.have} of ${g.need} registered, so ${U.plural(g.cost, 'player')} will be left out at the deadline.`,
      );
    if (bids) bits.push(`${U.plural(bids, 'bid')} waiting for an answer.`);
    if (listed) bits.push(`${U.plural(listed, 'listed player')} still here.`);
    if (s.user.shortlist.length) bits.push(`${U.plural(s.user.shortlist.length, 'player')} on your shortlist.`);
    FM.News.add({
      type: 'club',
      title: `Transfer deadline in ${U.plural(left, 'day')}`,
      body: `${U.plural(left, 'day')} left in the window, today included. ${bits.join(' ')}`,
      clubId: c.id,
    });
  };
  M.deadlineDay = function () {
    const c = W.userClub();
    FM.News.add({
      type: 'club',
      title: 'Deadline day',
      body: `The window shuts at 23:00. Follow it hour by hour from the Home screen: late bids, panic buys, deals collapsing at the last minute. Anything you want done has to be done today.${(FM.Reg.real() ? FM.Reg.shortfalls(c) : []).map((g) => ` The squad is registered tonight: ${g.have} of the ${g.need} ${g.label} the league asks for, so ${U.plural(g.cost, 'player')} will be left out.`).join('')}`,
      clubId: c.id,
    });
  };
  // The window has shut: your business, and the biggest deals in your league and the world
  M.windowClosed = function () {
    const s = S(),
      c = W.userClub(),
      from = state().from;
    if (FM.Reg.real()) {
      FM.Reg.registerSquad(c); // the registration deadline
      FM.Reg.registerOthers();
    }
    const deals = s.seasonLog.transfers.filter((t) => t.day >= from && !t.loan);
    const ins = deals.filter((t) => t.to === c.id),
      outs = deals.filter((t) => t.from === c.id);
    const league = deals
      .filter(
        (t) =>
          (s.clubs[t.to] && s.clubs[t.to].comp === c.comp) ||
          (t.from && s.clubs[t.from] && s.clubs[t.from].comp === c.comp),
      )
      .sort((a, b) => b.fee - a.fee)[0];
    const top = deals.slice().sort((a, b) => b.fee - a.fee)[0];
    const line = (t) => `${t.name} to ${s.clubs[t.to].name} (${t.fee ? U.money(t.fee) : 'free'})`;
    const spent = U.sum(ins, (t) => t.fee),
      got = U.sum(outs, (t) => t.fee);
    FM.News.add({
      type: 'club',
      title: 'The transfer window has closed',
      body: `Your business: ${ins.length} in${spent ? ` (${U.money(spent)})` : ''}, ${outs.length} out${got ? ` (${U.money(got)})` : ''}. ${deals.length} deals around the world.${league ? ` Biggest in your league: ${line(league)}.` : ''}${top && top !== league ? ` Biggest anywhere: ${line(top)}.` : ''} Free agents can still be signed.`,
      clubId: c.id,
    });
  };

  // ---------- Desk decisions (in the feed) ----------
  M.desk = (n) => FM.News.add({ type: 'desk', clubId: W.userClub().id, ...n });
  // Answer a desk decision. Returns { msg, offer: pid } (offer: open contract talks with him)
  M.resolve = function (n, i) {
    if (n.resolved) return { msg: 'Already decided.' };
    // (a decision belongs to the club that was asked: one left behind by a sacking or a move is closed, never acted on)
    if (!W.employed() || (n.clubId && n.clubId !== S().user.clubId)) {
      n.resolved = '—';
      n.reply = 'You left the club before answering.';
      return { msg: n.reply };
    }
    // (an out-of-range answer falls back to the default, then to the first choice)
    const ch = n.choices[i] || n.choices[n.def] || n.choices[0],
      p = S().players[n.pid];
    if (!ch) return ((n.resolved = 'No decision needed'), { msg: '' });
    n.resolved = ch.label;
    const r = (
      n.kind === 'trial'
        ? trialChoice
        : n.kind === 'loan'
          ? loanChoice
          : n.kind === 'poach'
            ? poachChoice
            : n.kind === 'agent'
              ? agentChoice
              : n.kind === 'pre'
                ? preChoice
                : n.kind === 'board'
                  ? (nn, k) => FM.Board.answer(nn, k)
                  : n.kind === 'staff'
                    ? (nn, k, pp) => FM.People.staffAnswer(nn, k, pp)
                    : n.kind === 'retire'
                      ? (nn, k, pp) => FM.People.retireAnswer(nn, k, pp)
                      : n.kind === 'request'
                        ? (nn, k, pp) => FM.People.requestAnswer(nn, k, pp)
                        : () => ({ msg: '' })
    )(n, ch.k, p);
    n.reply = r.msg;
    return r;
  };
  M.expire = function () {
    const s = S();
    for (const n of s.news) {
      if (n.type !== 'desk' || n.resolved) continue;
      if (s.year > n.year || s.day - n.day >= M.DESK_DAYS) {
        M.resolve(n, n.def || 0);
        n.resolved = `No answer, so: ${n.resolved}`;
      }
    }
  };

  // ---------- Trials ----------
  M.trials = () => (S().user.trials = S().user.trials || []);
  M.onTrial = (p) => M.trials().some((t) => t.pid === p.id);
  M.canTrial = function (p) {
    const c = W.userClub();
    if (!c) return { ok: false, msg: 'You need a club to run trials.' };
    if (p.clubId) return { ok: false, msg: 'Only free agents come on trial.' };
    if (!FM.Reg.policy(c, p).ok) return { ok: false, msg: FM.Reg.policy(c, p).why };
    if (M.onTrial(p)) return { ok: false, msg: `${W.name(p)} is already on trial with you.` };
    if (M.trials().length >= M.MAX_TRIALS)
      return { ok: false, msg: `You already have ${M.MAX_TRIALS} trialists. Decide on one of them first.` };
    // Established players don't audition
    if (p.ca >= W.levelFor(c.rep) + 4 || (p.intl && p.intl.caps >= 20))
      return {
        ok: false,
        msg: `${W.name(p)} doesn't need to prove himself — his agent says to make an offer or move on.`,
      };
    return { ok: true };
  };
  M.startTrial = function (pid) {
    const s = S(),
      p = s.players[pid],
      chk = M.canTrial(p);
    if (!chk.ok) return chk;
    M.trials().push({ pid, until: now() + M.TRIAL_DAYS, ext: 0 });
    s.user.knowledge[pid] = Math.max(s.user.knowledge[pid] || 0, 40);
    return {
      ok: true,
      msg: `${W.name(p)} joins training on trial for about two weeks. Other clubs can still sign him in the meantime.`,
    };
  };
  // Days of the trial still to run (each day's unit is the game's market day: about half a week)
  M.trialLeft = (t) => Math.max(0, t.until - now());
  // Send a trialist home: the trial ends, he is a free agent again
  M.endTrial = function (pid) {
    const before = M.trials().length;
    S().user.trials = M.trials().filter((t) => t.pid !== pid);
    return S().user.trials.length < before;
  };
  M.trialsDaily = function () {
    const s = S(),
      c = W.userClub();
    s.user.trials = M.trials().filter((t) => {
      const p = s.players[t.pid];
      if (!p || p.retired) return false;
      if (p.clubId) {
        if (!W.ownPlayer(p))
          FM.News.add({
            type: 'club',
            title: `${W.name(p)} cuts his trial short`,
            body: `He has signed for ${s.clubs[p.clubId].name}. You waited too long.`,
            pid: p.id,
            clubId: c.id,
          });
        return false;
      }
      s.user.knowledge[p.id] = Math.min(100, (s.user.knowledge[p.id] || 0) + 25); // the coaches see him every day
      if (now() < t.until) return true;
      s.user.knowledge[p.id] = 100;
      const v = verdict(p, c),
        good = v.better <= 2;
      M.desk({
        kind: 'trial',
        title: `Trial over: ${W.name(p)}`,
        body: v.text + (t.ext ? '' : ' You can keep him another week if you are not sure.'),
        pid: p.id,
        rec: good ? 0 : t.ext ? 1 : 2,
        def: t.ext ? 1 : 2,
        choices: [
          { k: 'sign', label: 'Offer a contract' },
          ...(t.ext ? [] : [{ k: 'extend', label: 'Another week' }]),
          { k: 'release', label: 'Let him go' },
        ],
      });
      return false;
    });
  };
  // The coaches' report: level against the squad, character, fitness
  function verdict(p, c) {
    const sq = W.squad(c.id).filter((q) => q.pos === p.pos || D.POS_GROUP[q.pos] === D.POS_GROUP[p.pos]);
    const better = sq.filter((q) => q.ca > p.ca).length;
    const level =
      better === 0
        ? 'He looked better than anyone we have in his position.'
        : better <= 2
          ? 'He held his own with our first-choice players.'
          : better <= 4
            ? 'Squad player at best for us.'
            : "Not at our level — he'd be a long way down the pecking order.";
    const h = p.hid;
    const char =
      h.prof >= 15
        ? 'First in, last out, a proper professional.'
        : h.prof <= 7
          ? 'Coasted through some sessions; the staff have doubts about his attitude.'
          : h.temp <= 6
            ? 'Lost his head in a training-ground spat.'
            : 'No problems off the pitch.';
    const body =
      h.inj >= 14
        ? 'The physios flag his injury record.'
        : p.fitness < 70
          ? 'Short of match fitness after time without a club.'
          : 'Passed the medical without a worry.';
    return { better, text: `${level} ${char} ${body}` };
  }
  function trialChoice(n, k, p) {
    const gone = !p || p.clubId || p.retired;
    if (k === 'extend') {
      if (gone) return { msg: 'He has moved on.' };
      M.trials().push({ pid: p.id, until: now() + 3, ext: 1 });
      return { msg: 'He stays for another week.' };
    }
    if (k === 'sign') {
      if (gone) return { msg: `Too late: ${p ? W.name(p) : 'he'} has signed elsewhere.` };
      p.trial = { c: W.userClub().id, until: now() + 6 }; // keen to stay: asks a little less for a few days
      return { msg: 'His agent is ready to talk.', offer: p.id };
    }
    return { msg: gone ? 'He has moved on.' : `${W.name(p)} leaves with the staff's best wishes.` };
  }
  function preChoice(n, k, p) {
    if (!p || !W.ownPlayer(p)) return { msg: 'He is no longer at the club.' };
    if (k === 'renew') return { msg: 'Talk to his agent before they do.', renew: p.id };
    if (p.preWarned) p.preWarned.until = now(); // he'll agree with them now
    return { msg: `${W.name(p)} will leave on a free in the summer.` };
  }
  // ---------- Agents and families ----------
  // A young player who has hardly played, with an ambitious agent (or a family) behind him, asks where his football is coming from:
  // promise him games (judged at the end of the season), put him on the loan list, or tell him to wait. At most one a season each.
  M.AGENT_DAILY = 0.025;
  M.agentPush = function () {
    const s = S(),
      uc = W.userClub();
    if (!uc || Math.random() > M.AGENT_DAILY * W.dayScale()) return;
    if (s.news.some((n) => n.type === 'desk' && n.kind === 'agent' && !n.resolved)) return;
    const played = FM.Season.gamesPlayed(uc.id);
    if (played < 12) return;
    const lvl = W.levelFor(uc.rep);
    const cand = W.squad(uc.id)
      .filter(
        (p) =>
          !p.loan &&
          W.age(p) >= 17 &&
          W.age(p) <= 21 &&
          p.pushed !== s.year &&
          p.season.apps <= played * 0.15 &&
          p.pa >= lvl - 4 &&
          p.ca >= lvl - 16 &&
          (p.hid.amb >= 12 || W.hasTrait(p, 'Needs Game Time')),
      )
      .sort((a, b) => b.pa - a.pa)[0];
    if (!cand) return;
    cand.pushed = s.year;
    const family = W.age(cand) <= 18 ? ' His family have been in touch too.' : '';
    M.desk({
      kind: 'agent',
      title: W.name(cand) + "'s agent wants to know where his football is coming from",
      body:
        W.name(cand) +
        ' (' +
        W.age(cand) +
        ', ' +
        W.posLabel(cand) +
        ') has played ' +
        U.plural(cand.season.apps, 'game') +
        ' of ' +
        played +
        '. His agent says he wants a path: games with you, a loan to a club that will play him, or he will listen to offers in the summer.' +
        family,
      pid: cand.id,
      rec: 1,
      def: 2,
      choices: [
        { k: 'promise', label: 'Promise him games' },
        { k: 'loan', label: 'Put him on the loan list' },
        { k: 'wait', label: 'Tell them to wait' },
      ],
    });
  };
  function agentChoice(n, k, p) {
    const uc = W.userClub();
    if (!p || !uc || p.clubId !== uc.id) return { msg: 'He is no longer at the club.' };
    if (k === 'promise') {
      p.promise = { year: S().year, share: 0.3 };
      p.morale = Math.min(100, p.morale + 8);
      return {
        msg:
          'You promise ' +
          W.short(p) +
          ' games: about a third of the matches. He and his agent will hold you to it at the end of the season.',
      };
    }
    if (k === 'loan') {
      p.loanListed = true;
      p.morale = Math.min(100, p.morale + 3);
      return { msg: W.short(p) + ' is on the loan list: offer him to clubs from the Transfers tab.' };
    }
    if (p.hid.amb >= 14 || W.hasTrait(p, 'Needs Game Time')) {
      p.morale = Math.max(0, p.morale - 10);
      if (Math.random() < 0.3) p.wantsOut = true;
      return {
        msg: 'His agent is not happy to be told to wait.' + (p.wantsOut ? ' ' + W.short(p) + ' wants a move.' : ''),
      };
    }
    return { msg: 'They accept it for now.' };
  }
  // The end of the season: was the promise kept? (Run from the season rollover for every young player who was promised games.)
  M.promiseCheck = function (p) {
    const pr = p.promise;
    if (!pr) return;
    delete p.promise;
    if (pr.year !== S().year - 1 || !W.ownPlayer(p)) return;
    const cl = S().clubs[p.clubId],
      tb = cl && S().comps[cl.comp] && S().comps[cl.comp].table && S().comps[cl.comp].table[cl.id],
      played = (tb && tb.p) || FM.Season.gamesPlayed(p.clubId) || 30,
      need = Math.ceil(played * pr.share * 0.8),
      kept = p.season.apps >= need,
      near = !kept && FM.People.nearMiss(p, need - p.season.apps, played);
    // (a long injury that is still keeping him out excuses the miss)
    if (!kept && p.inj && (p.inj.out || 0) >= 2) return;
    // (the season has already turned when this runs; his figures are the season just played, until they are cleared)
    FM.News.add({
      type: 'club',
      title:
        W.name(p) +
        (kept ? ' is glad you kept your word' : near ? ' wanted a few more games' : ' says you broke your promise'),
      body: kept
        ? 'He got the games you promised, and his agent says so.'
        : 'You promised him about a third of the matches and he played ' +
          U.plural(p.season.apps, 'game') +
          (near ? '. He fell just short, and he is not making a fuss.' : '. His agent is not pleased.'),
      pid: p.id,
      clubId: p.clubId,
    });
    if (kept) p.morale = Math.min(100, p.morale + 5);
    else if (near) p.morale = Math.max(0, p.morale - 5);
    else {
      p.morale = Math.max(0, p.morale - 15);
      if (p.hid.amb >= 12) p.wantsOut = true;
    }
  };
  // ---------- Poaching: a bigger club comes for one of your academy prospects ----------
  // A promising youngster of your own academy (fifteen to eighteen) draws a bigger club, which offers the training compensation for him.
  // Sell, offer him a professional deal to keep him (his family and agent may still prefer the bigger club), or turn them down.
  M.POACH_DAILY = 0.03;
  M.poachYouth = function () {
    const s = S(),
      uc = W.userClub();
    if (!uc || Math.random() > M.POACH_DAILY * W.dayScale()) return;
    if (s.news.some((n) => n.type === 'desk' && n.kind === 'poach' && !n.resolved)) return;
    const lvl = W.levelFor(uc.rep);
    const cand = W.squad(uc.id)
      .filter(
        (p) =>
          p.youth === uc.id && W.age(p) >= 15 && W.age(p) <= 18 && !p.loan && p.poached !== s.year && p.pa >= lvl + 6,
      )
      .sort((a, b) => b.pa - a.pa)[0];
    if (!cand) return;
    const comp = T().trainingFee(cand, uc);
    const suitor = Object.values(s.clubs)
      .filter(
        (c) =>
          (c.sim === 'full' || c.sim === 'light') &&
          !W.isUserSide(c.id) &&
          !c.parent &&
          c.rep >= uc.rep + 4 &&
          c.balance > comp * 3 &&
          FM.Reg.policy(c, cand).ok,
      )
      .sort(() => Math.random() - 0.5)[0];
    if (!suitor) return;
    cand.poached = s.year;
    const wants = cand.season.apps === 0 && W.age(cand) >= 17 ? ' His agent says he wants first-team football.' : '';
    M.desk({
      kind: 'poach',
      title: suitor.name + ' want to sign ' + W.name(cand) + ' from your academy',
      body:
        W.name(cand) +
        ' (' +
        W.age(cand) +
        ') is one of the best youngsters you have, and ' +
        suitor.name +
        ' offer ' +
        U.money(comp) +
        ' in training compensation.' +
        wants +
        ' You can sell, offer him a professional deal to keep him, or turn them down.',
      pid: cand.id,
      suitor: suitor.id,
      comp,
      rec: 1,
      def: 2,
      choices: [
        { k: 'sell', label: 'Let him go for ' + U.money(comp) },
        { k: 'sellon', label: 'Sell for ' + U.money(U.roundMoney(comp * 0.8)) + ' with a 15% sell-on clause' },
        { k: 'keep', label: 'Offer him a professional deal' },
        { k: 'refuse', label: 'Turn them down' },
      ],
    });
  };
  function poachChoice(n, k, p) {
    const uc = W.userClub(),
      suitor = S().clubs[n.suitor];
    if (!p || p.clubId !== uc.id || !suitor) return { msg: 'He is no longer at the academy.' };
    const sell = () => {
      if (!T().canRegister(suitor, p)) return { msg: suitor.name + ' cannot fit him in after all.' };
      T().execute(p, suitor.id, n.comp, null);
      return { msg: W.name(p) + ' joins ' + suitor.name + ' for ' + U.money(n.comp) + '.' };
    };
    if (k === 'sell') return sell();
    if (k === 'sellon') {
      if (!T().canRegister(suitor, p)) return { msg: suitor.name + ' cannot fit him in after all.' };
      const fee = U.roundMoney(n.comp * 0.8);
      T().execute(p, suitor.id, fee, null, { deal: { inst: 1, addOn: 0, addApps: 0, sellOn: 0.15 } });
      return {
        msg: W.name(p) + ' joins ' + suitor.name + ' for ' + U.money(fee) + ', and we keep 15% of his next fee.',
      };
    }
    if (k === 'keep') {
      const chance = 0.55 + (W.hasTrait(p, 'Loyal') ? 0.2 : 0) - (p.hid.amb >= 15 ? 0.25 : 0) + (p.morale - 50) / 200;
      if (Math.random() < chance) {
        p.contract = Math.max(p.contract, S().year + 4);
        p.wage = Math.round((Math.max(p.wage, T().wageDemand(p, uc)) * 1.25) / 50) * 50;
        p.morale = Math.min(100, p.morale + 6);
        return {
          msg: W.name(p) + ' signs a professional deal until ' + p.contract + ' on ' + U.money(p.wage) + '/wk.',
        };
      }
      const r = sell();
      return { msg: W.name(p) + ' and his family prefer the bigger club. ' + r.msg };
    }
    if (p.hid.amb >= 14) p.morale = Math.max(0, p.morale - 10);
    return { msg: p.hid.amb >= 14 ? 'He is unhappy to see the move blocked.' : 'He stays and gets on with it.' };
  }
  // A player whose trial went well settles for a little less while it's fresh (Co.evaluate)
  M.trialDiscount = (p, club) => (p.trial && p.trial.c === club.id && now() < p.trial.until ? 0.95 : 1);

  // ---------- Loanees who aren't playing ----------
  M.loanedOut = (clubId) => Object.values(S().players).filter((p) => p.loan && p.loan.from === clubId && !p.retired);
  M.loanMinutes = function (p) {
    const l = p.loan,
      sp = W.spell(p);
    if (l.wg == null) {
      l.wg = FM.Season.gamesPlayed(p.clubId);
      l.wa = sp.apps;
    }
    return { games: FM.Season.gamesPlayed(p.clubId) - l.wg, apps: sp.apps - l.wa };
  };
  // How a loan is going for the player: his average rating, the change in his ability since he left, and a verdict on his development
  M.loanVerdict = function (p, sp, elapsed) {
    const l = p.loan,
      share = elapsed > 0 ? sp.apps / elapsed : 0,
      gain = l.ca0 != null ? p.ca - l.ca0 : 0,
      rated = p.season.apps ? p.season.rsum / p.season.apps : 0;
    const bits = [];
    if (rated) bits.push('rated ' + rated.toFixed(1));
    if (l.ca0 != null)
      bits.push(gain === 0 ? 'no change in ability yet' : 'ability ' + (gain > 0 ? '+' : '') + gain + ' since he left');
    const verdict =
      share >= 0.6 && gain >= 1
        ? 'Developing well.'
        : share >= 0.5
          ? 'Playing regularly; the progress will follow.'
          : share >= 0.3
            ? 'Playing some, but not enough to develop.'
            : 'Not getting the football he went for.';
    return (bits.length ? bits.join(', ').replace(/^./, (c) => c.toUpperCase()) + '. ' : '') + verdict;
  };
  // The loan report: every four games at the host the feed says how the loan stands against its goal, and when it is behind the
  // desk offers the recall
  M.loanReport = function (p) {
    const g = p.loan.goal,
      host = S().clubs[p.clubId],
      sp = W.spell(p);
    if (!g || !host || !sp) return;
    const games = FM.Season.gamesPlayed(host.id),
      since = games - (p.loan.reportAt ?? g.at);
    if (since < 4) return;
    p.loan.reportAt = games;
    const elapsed = games - g.at,
      k = Math.min(1, elapsed / g.total);
    const appsOk = sp.apps >= Math.floor(g.apps * k * 0.8),
      goalsOk = !g.goals || sp.goals >= Math.floor(g.goals * k * 0.8);
    const line = `${U.plural(sp.apps, 'appearance')} of ${g.apps}${g.goals ? `, ${U.plural(sp.goals, 'goal')} of ${g.goals}` : ''} after ${U.plural(elapsed, 'game')} at ${host.name}. ${M.loanVerdict(p, sp, elapsed)}`;
    if (appsOk && goalsOk) {
      FM.News.add({
        type: 'club',
        title: `${W.name(p)}'s loan is on track`,
        body: `Goal: ${g.label}. ${line}`,
        pid: p.id,
        clubId: W.userClub().id,
      });
      return;
    }
    if (S().news.some((n) => n.type === 'desk' && n.kind === 'loan' && !n.resolved && n.pid === p.id)) return;
    M.desk({
      kind: 'loan',
      title: `${W.name(p)}'s loan is behind its goal`,
      body: `Goal: ${g.label}. ${line} ${W.age(p) <= 21 ? 'He needs games more than anything.' : 'He is not getting what he went for.'}`,
      pid: p.id,
      rec: 0,
      def: 2,
      choices: [
        { k: 'recall', label: FM.Season.windowOpen() ? 'Recall him' : 'Recall him when the window opens' },
        ...(p.loan.promised ? [] : [{ k: 'complain', label: `Tell ${host.name} to play him` }]),
        { k: 'leave', label: 'Leave him there' },
      ],
    });
  };
  M.loanWatch = function () {
    const c = W.userClub(),
      open = FM.Season.windowOpen();
    for (const p of M.loanedOut(c.id)) {
      if (p.loan.military) continue; // doing national service: nothing to recall or complain about
      if (p.loan.recall && open) {
        const was = S().clubs[p.clubId];
        M.recall(p);
        FM.News.add({
          type: 'club',
          title: `${W.name(p)} recalled from ${was.name}`,
          body: 'The window is open and he is back with us.',
          pid: p.id,
          clubId: c.id,
        });
        continue;
      }
      if (p.loan.recall) continue;
      M.loanReport(p);
      if (p.inj) continue;
      const cl = p.loan.clause;
      if (cl && !p.loan.clauseBreach) {
        const m = M.loanMinutes(p);
        if (m.games >= 6 && m.apps < m.games * cl.share * 0.75) {
          p.loan.clauseBreach = true;
          const host = S().clubs[p.clubId];
          M.desk({
            kind: 'loan',
            title: host.name + ' are in breach of ' + W.short(p) + "'s loan",
            body:
              'The loan guaranteed him ' +
              Math.round(cl.share * 100) +
              '% of their matches; he has played ' +
              U.plural(m.apps, 'game') +
              ' of ' +
              U.plural(m.games, 'game') +
              '. The clause lets you end the loan at once, whatever the window.',
            pid: p.id,
            rec: 0,
            def: 1,
            choices: [
              { k: 'recallNow', label: 'End the loan now' },
              { k: 'leave', label: 'Leave him there' },
            ],
          });
          continue;
        }
      }
      const { games, apps } = M.loanMinutes(p);
      if (games < M.LOAN_GAMES || apps >= games * M.LOAN_SHARE) continue;
      const host = S().clubs[p.clubId];
      p.loan.wg += games; // judge the next stretch on its own
      p.loan.wa += apps;
      M.desk({
        kind: 'loan',
        title: `${W.name(p)} isn't playing at ${host.name}`,
        body: `${apps} appearance${apps === 1 ? '' : 's'} in their last ${U.plural(games, 'game')}${p.loan.promised ? `, even after ${host.name} promised him more minutes` : ''}. ${W.age(p) <= 21 ? 'He was sent there to develop.' : 'He needs games.'}`,
        pid: p.id,
        rec: p.loan.promised ? 0 : 1,
        def: p.loan.promised ? 1 : 2, // (no "tell them to play him" choice once they have promised)
        choices: [
          { k: 'recall', label: open ? 'Recall him' : 'Recall him when the window opens' },
          ...(p.loan.promised ? [] : [{ k: 'complain', label: `Tell ${host.name} to play him` }]),
          { k: 'leave', label: 'Leave him there' },
        ],
      });
    }
  };
  function loanChoice(n, k, p) {
    const c = W.userClub();
    if (!p || !p.loan || p.loan.from !== c.id) return { msg: 'He is no longer out on loan.' };
    const host = S().clubs[p.clubId];
    if (k === 'recall') {
      if (FM.Season.windowOpen()) {
        M.recall(p);
        return { msg: `${W.name(p)} is back with us.` };
      }
      p.loan.recall = true;
      return { msg: `He'll come back as soon as the window opens.` };
    }
    if (k === 'recallNow') {
      M.recall(p);
      return { msg: 'The clause is called in: ' + W.name(p) + ' is back with us.' };
    }
    if (k === 'complain') {
      p.loan.promised = true;
      p.morale = Math.min(100, p.morale + 5);
      return { msg: `${host.name} promise to give him more minutes. He appreciates you fighting his corner.` };
    }
    if (p.hid.amb >= 13) p.morale = Math.max(0, p.morale - 6);
    return { msg: p.hid.amb >= 13 ? 'He is frustrated to be left there.' : 'He stays and keeps working.' };
  }
  // End a loan early: the player goes back to his club
  M.recall = function (p) {
    const s = S(),
      sp = W.spell(p);
    if (sp) sp.to = s.year;
    const parent = p.loan.from;
    delete p.loan;
    p.team = undefined;
    W.startSpell(p, parent);
  };

  // ---------- Relative market ----------
  // A player not getting games, unhappy or wanting a move: his club will take less
  M.wantsAway = function (p) {
    if (p.wantsOut || p.listed || p.morale < 35) return true;
    const a = W.age(p),
      games = FM.Season.gamesPlayed(p.clubId);
    return a >= 21 && a <= 30 && games >= 6 && p.season.apps < games * 0.3 && !FM.Transfers.isKey(p);
  };
  // The seller's position: a player who wants away, a club short of money or with more than it needs at his
  // position sells for less
  M.sellFactor = function (p) {
    const c = S().clubs[p.clubId];
    let f = 1;
    if (M.wantsAway(p)) f *= 0.85;
    // running down his contract: better a fee now than nothing in the summer
    if (p.contract <= S().year && !T().isKey(p)) f *= 0.75;
    if (c.balance < 0) f *= c.balance < -2e7 ? 0.8 : 0.9;
    if (!W.isUser(c.id)) {
      // (how many a club has in a position is asked for every player when prices are worked out: counted once a day, not each time)
      const s = S(),
        stamp = `${s.year}.${s.day}.${W.rosterVer}`;
      if (M._sameS !== s || M._sameStamp !== stamp) {
        M._sameS = s;
        M._sameStamp = stamp;
        M._same = new Map();
      }
      const key = c.id + '|' + p.pos;
      let same = M._same.get(key);
      if (same === undefined) {
        same = W.squad(c.id).filter((q) => q.pos === p.pos && !q.loan).length;
        M._same.set(key, same);
      }
      if (same > (W.squadWant(c)[p.pos] || 2) + 1) f *= 0.9;
    }
    return f;
  };
  // The buyer's position: a club short at the position, or buying on deadline day, pays over the odds
  M.urgency = function (c, pos) {
    const want = W.squadWant(c)[pos] || 2;
    const have = W.squad(c.id).filter((q) => q.pos === pos && !q.loan).length;
    let f = have < want - 1 ? 1.15 : have < want ? 1.07 : 1;
    if (FM.Season.windowOpen() && M.isDeadline()) f *= 1.1;
    return f;
  };

  // ---------- Fee talks (your bids) ----------
  // The selling club opens at its asking price and, if you're in the right area, comes down a little each round to
  // a floor it won't go below; three counters and that's its final word. Offers far below the floor annoy them:
  // twice, and they stop taking your calls for a few days.
  const talks = function (p) {
    const s = S(),
      u = s.user;
    u.neg = u.neg || {};
    const n = (u.neg[p.id] = u.neg[p.id] || { left: D.AGENTS[FM.Contracts.agentOf(p).style].patience, year: s.year });
    if (!n.fee || n.fee.year !== s.year || n.fee.from !== state().from || n.fee.club !== p.clubId) {
      const ask = FM.Transfers.userAsk(p);
      const firm = FM.Transfers.isKey(p) ? 1 : M.wantsAway(p) ? U.rand(0.8, 0.9) : U.rand(0.88, 0.97);
      n.fee = {
        year: s.year,
        from: state().from,
        club: p.clubId,
        ask,
        floor: U.roundMoney(ask * firm),
        rounds: 0,
        angry: 0,
        until: 0,
      };
    }
    return n.fee;
  };
  M.feeState = (p) => (p.clubId ? talks(p) : null);
  M.FEE_ROUNDS = 3;
  // value: what the offer is worth to the seller (M.dealValue). Returns { ok } or { counter, msg } or { msg }
  M.offerFee = function (p, value, fee, deal) {
    const s = S(),
      t = talks(p),
      club = s.clubs[p.clubId];
    if (now() < t.until)
      return { msg: `${club.name} aren't taking your calls after those last offers. Try again in a few days.` };
    if (value >= t.ask * 0.995) return { ok: true }; // within rounding of what they asked
    const back = (target) => M.feeFor(p, target, deal);
    if (value < t.floor * 0.8) {
      t.angry++;
      if (t.angry >= 2) {
        t.until = now() + 4;
        return { msg: `${club.name} feel insulted and break off talks for a few days.` };
      }
      return {
        counter: back(t.ask),
        msg: `${club.name} reject it out of hand — nowhere near. They still want ${U.money(back(t.ask))}.`,
      };
    }
    if (t.rounds >= M.FEE_ROUNDS)
      return { counter: back(t.ask), msg: `${club.name}: "${U.money(back(t.ask))}, and that is our final word."` };
    t.rounds++;
    t.ask = Math.max(t.floor, U.roundMoney(t.ask - (t.ask - value) * 0.4));
    const last = t.rounds >= M.FEE_ROUNDS || t.ask === t.floor;
    return {
      counter: back(t.ask),
      msg: `${club.name} won't accept ${U.money(fee)}, but they'll do it for ${U.money(back(t.ask))}${last ? ' — and they say they can go no lower' : ''}.`,
    };
  };

  // ---------- Structured fees ----------
  // deal: { inst: number of yearly payments (1–3), addOn: extra paid once he makes addApps appearances,
  // addApps, sellOn: share of his next fee }. What it is worth to the seller today:
  M.PAY = { 1: 1, 2: 0.95, 3: 0.92 }; // money later is worth less than money now
  M.sellOnValue = function (p, pct) {
    const a = W.age(p);
    return pct * p.value * (a <= 21 ? 1 : a <= 24 ? 0.6 : a <= 27 ? 0.3 : 0.1);
  };
  M.dealValue = (p, fee, deal) =>
    !deal ? fee : fee * (M.PAY[deal.inst || 1] || 1) + (deal.addOn || 0) * 0.5 + M.sellOnValue(p, deal.sellOn || 0);
  // The fee that, with this structure, is worth `target` to the seller
  // The fee that, with this structure, is worth `target` to the seller (rounded up, so it really is)
  M.feeFor = function (p, target, deal) {
    const extra = deal ? (deal.addOn || 0) * 0.5 + M.sellOnValue(p, deal.sellOn || 0) : 0,
      raw = Math.max(0, target - extra) / (deal ? M.PAY[deal.inst || 1] || 1 : 1),
      step = U.moneyStep(raw);
    return Math.ceil(raw / step) * step;
  };
  // An instalment deal pays the fee in equal parts (the first now, the rest a year apart); the first part takes any
  // rounding, so the parts always add up to the fee
  M.instPart = (fee, deal) => (deal && deal.inst > 1 ? U.roundMoney(fee / deal.inst) : fee);
  M.cashNow = (fee, deal) => (deal && deal.inst > 1 ? fee - M.instPart(fee, deal) * (deal.inst - 1) : fee);
  M.describeDeal = function (fee, deal) {
    if (!deal) return U.money(fee);
    const bits = [];
    bits.push(
      deal.inst > 1
        ? `${U.money(fee)} in all: ${U.money(M.cashNow(fee, deal))} now + ${deal.inst - 1} × ${U.money(M.instPart(fee, deal))} yearly`
        : `${U.money(fee)} up front`,
    );
    if (deal.addOn) bits.push(`${U.money(deal.addOn)} after ${U.plural(deal.addApps || 25, 'appearance')}`);
    if (deal.sellOn) bits.push(`${Math.round(deal.sellOn * 100)}% sell-on`);
    return bits.join(' · ');
  };
  // Called by T.execute for a sale between clubs: pays any sell-on clause the selling club owes from this fee, and
  // books the instalments and add-ons of this deal
  M.onSale = function (p, from, to, fee, deal) {
    const s = S();
    if (p.sellOn && p.sellOn.length) {
      for (const so of p.sellOn) {
        const ben = s.clubs[so.c];
        if (!ben || ben.id === to.id || !fee) continue;
        const amt = U.roundMoney(fee * so.pct);
        from.balance -= amt;
        ben.balance += amt;
        if (W.isUser(ben.id))
          FM.News.add({
            type: 'club',
            title: `Sell-on windfall: ${U.money(amt)}`,
            body: `${W.name(p)} has moved from ${from.name} to ${to.name} for ${U.money(fee)}, and our ${Math.round(so.pct * 100)}% sell-on clause pays out.`,
            pid: p.id,
            clubId: ben.id,
          });
        else if (W.isUser(from.id))
          FM.News.add({
            type: 'club',
            title: `${U.money(amt)} of the fee goes to ${ben.name}`,
            body: `Their ${Math.round(so.pct * 100)}% sell-on clause on ${W.name(p)}.`,
            pid: p.id,
            clubId: from.id,
          });
      }
      delete p.sellOn;
    }
    if (!deal) return;
    const per = M.instPart(fee, deal);
    for (let k = 1; k < (deal.inst || 1); k++)
      payments().push({ pid: p.id, from: to.id, to: from.id, amt: per, due: now() + 1000 * k, why: 'inst' });
    if (deal.addOn)
      payments().push({
        pid: p.id,
        from: to.id,
        to: from.id,
        amt: deal.addOn,
        apps: deal.addApps || 25,
        a0: p.career.apps,
        exp: now() + 3000,
        why: 'addon',
      });
    if (deal.sellOn) p.sellOn = [{ c: from.id, pct: deal.sellOn }];
  };
  const transfer = function (pay) {
    const s = S(),
      a = s.clubs[pay.from],
      b = s.clubs[pay.to];
    if (!a || !b) return;
    a.balance -= pay.amt;
    b.balance += pay.amt;
    if (!W.isUser(b.id) && (b.sim === 'full' || b.sim === 'light')) b.budget += pay.amt * 0.5;
  };
  // Instalments that fall due, and add-ons whose condition has been met (or has lapsed)
  M.payDue = function () {
    const s = S(),
      t = now();
    if (!s.payments || !s.payments.length) return;
    s.payments = s.payments.filter((pay) => {
      if (pay.why === 'addon') {
        const p = s.players[pay.pid];
        if (!p || p.retired || p.clubId !== pay.from || t > pay.exp) return false;
        if (p.career.apps - pay.a0 < pay.apps) return true;
        transfer(pay);
        if (W.isUser(pay.from) || W.isUser(pay.to))
          FM.News.add({
            type: 'club',
            title: `Add-on triggered: ${U.money(pay.amt)}`,
            body: `${W.name(p)} has made ${U.plural(pay.apps, 'appearance')} for ${s.clubs[pay.from].name}, so ${U.money(pay.amt)} goes to ${s.clubs[pay.to].name}.`,
            pid: p.id,
            clubId: W.isUser(pay.from) ? pay.from : pay.to,
          });
        return false;
      }
      if (pay.due > t) return true;
      transfer(pay);
      return false;
    });
  };
  // What a club owes and is owed: { owe: [...], owed: [...] }
  M.ledger = (clubId) => ({
    owe: payments().filter((x) => x.from === clubId),
    owed: payments().filter((x) => x.to === clubId),
  });

  // ---------- Players choosing between clubs ----------
  const leagueTop = (c) => {
    const l = c.comp && D.LEAGUES.find((x) => x.id === c.comp);
    return l ? l.repBand[0] : 45;
  };
  const STATUS_PT = { key: 2.2, regular: 1.6, rotation: 0.5, backup: -1, prospect: 0.6 };
  // How a move looks to the player: the league, the club, playing time, wages, home. Parts, so we can say why.
  M.appeal = function (p, c, wage, status) {
    const amb = 0.6 + p.hid.amb / 25,
      age = W.age(p);
    return {
      league: (leagueTop(c) - 60) * 0.08 * amb,
      club: (c.rep - 60) * 0.06 * amb,
      time: (STATUS_PT[status] ?? 0.5) * (age >= 23 ? 1.3 : 0.8),
      money:
        Math.log2(Math.max(0.3, wage / Math.max(500, p.wage || W.wageFor(p)))) * (W.hasTrait(p, 'Mercenary') ? 3 : 1.6),
      home: c.nat === p.nat ? (age >= 30 ? 1.2 : 0.5) : 0,
      identity: M.identityAppeal(p, c),
      manager: W.isUser(c.id) ? FM.Style.appealFor(p) : 0,
    };
  };
  // What the club's identity says to this player: a youth club is a pathway for a teenager and a dead end for a veteran, a giant
  // or an oil-backed club speaks to the ambitious and the mercenary, a fallen giant puts the ambitious off, a fan-owned club
  // is loved by its own countrymen, a selling club is a stepping stone
  M.identityAppeal = function (p, c) {
    const age = W.age(p),
      amb = p.hid.amb;
    switch (c.identity) {
      case 'youth':
        return age <= 21 ? 0.6 : age >= 30 ? -0.3 : 0;
      case 'giant':
        return amb >= 13 ? 0.5 : 0.2;
      case 'oil':
        return W.hasTrait(p, 'Mercenary') ? 0.7 : amb >= 13 ? 0.3 : 0;
      case 'fallen':
        return amb >= 13 ? -0.4 : 0;
      case 'fan':
        return p.nat === c.nat ? 0.4 : 0;
      case 'selling':
        return age <= 22 ? 0.3 : -0.2;
      default:
        return 0;
    }
  };
  const total = (a) => a.league + a.club + a.time + a.money + a.home + (a.identity || 0) + (a.manager || 0);
  const WHY = {
    league: 'a bigger league',
    club: 'the bigger club',
    time: 'the promise of regular football',
    money: 'the better contract',
    home: 'the chance to go home',
    identity: 'what the club stands for',
    manager: 'the manager and how he plays',
  };
  // Other clubs chasing the same player this window (decided once, so you can see them in your talks)
  M.rivals = function (p) {
    const s = S(),
      u = s.user;
    u.neg = u.neg || {};
    const n = (u.neg[p.id] = u.neg[p.id] || { left: D.AGENTS[FM.Contracts.agentOf(p).style].patience, year: s.year });
    if (n.rivals && n.rivals.year === s.year && n.rivals.from === state().from)
      return n.rivals.ids.map((id) => s.clubs[id]).filter(Boolean);
    const uc = W.userClub(),
      g = D.POS_GROUP[p.pos];
    let ids = [];
    if (Math.random() < M.RIVAL_CHANCE * (1 + Math.min(1, W.interest(p) * 0.3))) {
      const ask = p.clubId ? FM.Transfers.askPrice(p) : 0;
      ids = U.shuffle(
        Object.values(s.clubs).filter((c) => {
          if ((c.sim !== 'full' && c.sim !== 'light') || W.isUserSide(c.id) || c.id === p.clubId) return false;
          const lvl = W.levelFor(c.rep);
          if (p.ca < lvl - 6 || p.ca > lvl + 10 || c.budget < ask) return false;
          if (W.squad(c.id).length >= W.squadTarget(c) + 4) return false;
          const best = W.squad(c.id)
            .filter((q) => D.POS_GROUP[q.pos] === g)
            .sort((a, b) => b.ca - a.ca)[g === 'GK' ? 0 : 2];
          return (!best || best.ca < p.ca + 1) && FM.Reg.canSign(c, p).ok;
        }),
      )
        .filter((c) => c.id !== uc.id)
        .slice(0, 2)
        .map((c) => c.id);
    }
    n.rivals = { year: s.year, from: state().from, ids };
    return ids.map((id) => s.clubs[id]);
  };
  // The player weighs your offer against the rivals'. Returns { club, fee, wage, why, beat: [names] }
  M.choose = function (p, fee, wage, status) {
    const uc = W.userClub(),
      rivals = M.rivals(p);
    if (!rivals.length) return { club: uc };
    const opts = [{ c: uc, fee, wage, a: M.appeal(p, uc, wage, status) }].concat(
      rivals.map((c) => {
        const w = Math.round((FM.Transfers.wageDemand(p, c) * U.rand(1, 1.15)) / 50) * 50,
          f = p.clubId
            ? Math.min(c.budget, U.roundMoney(Math.max(fee, FM.Transfers.askPrice(p)) * U.rand(1, 1.08)))
            : 0;
        return { c, fee: f, wage: w, a: M.appeal(p, c, w, FM.Contracts.expectedStatus(p, c)) };
      }),
    );
    opts.forEach((o) => (o.score = total(o.a) + U.gauss(0, 0.8)));
    opts.sort((a, b) => b.score - a.score);
    const win = opts[0],
      mine = opts.find((o) => o.c === uc);
    // the biggest reason the winner looked better than the runner-up
    const vs = (win === mine ? opts[1] : mine) || win; // (the runner-up; the winner itself if there is none)
    const key = Object.keys(WHY).sort((a, b) => win.a[b] - vs.a[b] - (win.a[a] - vs.a[a]))[0];
    return {
      club: win.c,
      fee: win.fee,
      wage: win.wage,
      why: WHY[key],
      beat: opts.filter((o) => o !== win).map((o) => o.c.name),
    };
  };
  // A player you've agreed to sell can still say no: a move that looks worse than staying (a smaller club, less
  // football, no more money) is turned down unless he wants out
  // How one of your players takes a move to a bidding club, before you agree anything: keen, in doubt or a flat no, and the
  // reason that weighs most. A player you have listed (or who wants out) goes readily, but not a long way down in his prime.
  const STANCE_WHY = {
    league: 'it is a weaker league',
    club: 'it is a smaller club',
    time: 'he expects he would play less',
    money: 'the wages would not match',
    home: 'he would be leaving his home country',
    identity: 'the club does not appeal to him',
    manager: 'he wants to keep working with you',
  };
  M.FAR_DOWN = 22; // points of reputation: a drop a good player under thirty-three will not take
  M.moveStance = function (p, buyer) {
    const home = S().clubs[p.clubId];
    const tier = (c) => (S().comps[c.comp] && S().comps[c.comp].tier) || 1;
    const farDown = buyer.rep <= home.rep - M.FAR_DOWN || (buyer.nat === home.nat && tier(buyer) >= tier(home) + 2);
    if (farDown && W.age(p) < 33 && p.ca >= W.levelFor(buyer.rep) + 8)
      return { k: 'no', why: 'it is too big a step down' };
    if (p.wantsOut || p.listed) return { k: 'keen', why: '' };
    const here = M.appeal(p, home, p.wage, FM.Contracts.expectedStatus(p, home)),
      there = M.appeal(p, buyer, FM.Transfers.wageDemand(p, buyer), FM.Contracts.expectedStatus(p, buyer));
    if (total(there) >= total(here) - 1.2) return { k: 'keen', why: '' };
    const worst = Object.keys(STANCE_WHY).sort((x, y) => there[x] - here[x] - (there[y] - here[y]))[0];
    return { k: 'doubt', why: STANCE_WHY[worst] };
  };
  // (in doubt, he says no seven times in ten)
  M.refusesMove = function (p, buyer) {
    const st = M.moveStance(p, buyer);
    return st.k === 'no' || (st.k === 'doubt' && Math.random() < 0.7);
  };

  // ---------- Deadline day, hour by hour ----------
  // On deadline day the AI market runs in hourly slices you step through (or let run): deals land on a ticker,
  // late bids arrive, a move collapses now and then, until the window shuts at 23:00. Whatever hours are left
  // when the day is played run at once (Sea.advance → M.finishDeadline).
  M.DD_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
  M.dd = () => {
    const d = state().dd;
    return d && d.year === S().year && d.day === S().day ? d : null;
  };
  M.startDeadline = function () {
    const s = S();
    if (!M.isDeadline()) return null;
    return M.dd() || (state().dd = { year: s.year, day: s.day, i: 0, log: [] });
  };
  // Play the next hour: returns the new ticker lines
  M.deadlineHour = function () {
    const s = S(),
      d = M.startDeadline();
    if (!d || d.i >= M.DD_HOURS.length) return [];
    const hour = M.DD_HOURS[d.i++],
      share = 1 / M.DD_HOURS.length,
      n0 = s.seasonLog.transfers.length,
      bids0 = s.news.filter((n) => n.type === 'bid').length,
      lines = [];
    FM.Transfers.aiWindow(share);
    if (W.employed() && Math.random() < 0.35) FM.Transfers.aiBidsForUser();
    if (W.employed() && Math.random() < 0.15) M.aiLoanBids(true);
    const deals = s.seasonLog.transfers.slice(n0).filter((t) => !t.loan || t.fee);
    const uc = W.userClub(),
      mine = (t) => uc && (t.to === uc.id || t.from === uc.id),
      league = (t) => uc && [t.to, t.from].some((id) => id && s.clubs[id] && s.clubs[id].comp === uc.comp);
    // the ticker: your deals and your league's first, then the biggest elsewhere
    deals
      .sort((a, b) => mine(b) - mine(a) || league(b) - league(a) || b.fee - a.fee)
      .slice(0, 6)
      .forEach((t) =>
        lines.push({
          h: hour,
          pid: t.pid,
          t: `${t.name} ${t.from && s.clubs[t.from] ? `${s.clubs[t.from].name} → ` : ''}${s.clubs[t.to].name}${t.fee ? ` · ${U.money(t.fee)}` : t.loan ? ' · loan' : ' · free'}`,
          k: mine(t) ? 'mine' : league(t) ? 'league' : 'world',
        }),
      );
    if (deals.length > 6)
      lines.push({ h: hour, t: `…and ${deals.length - 6} more deals around the world`, k: 'world' });
    s.news
      .filter((n) => n.type === 'bid' && n.data.status === 'open')
      .slice(0, s.news.filter((n) => n.type === 'bid').length - bids0)
      .forEach((n) => lines.push({ h: hour, t: `${n.title}`, k: 'bid', nid: n.id }));
    // a move that falls through at the last minute (a failed medical, a late hitch over personal terms)
    if (Math.random() < 0.18) {
      const cands = Object.values(s.players).filter((p) => p.clubId && !p.loan && p.ca >= 68 && !T().isSettled(p));
      const p = cands.length && U.pick(cands),
        c =
          p &&
          U.pick(
            Object.values(s.clubs).filter(
              (x) => x.sim === 'full' && x.id !== p.clubId && x.rep > s.clubs[p.clubId].rep,
            ),
          );
      if (p && c)
        lines.push({
          h: hour,
          pid: p.id,
          t: `✕ ${W.name(p)}'s move to ${c.name} collapses ${U.pick(['over his medical', 'over personal terms', 'after a late counter-bid', 'as the paperwork misses the deadline'])}`,
          k: 'world',
        });
    }
    if (hour === 23) lines.push({ h: hour, t: 'The window is shut.', k: 'mine' });
    d.log = lines.concat(d.log).slice(0, 80);
    return lines;
  };
  // The day is being played: any hours not stepped through run now. Returns true if the day's market is handled.
  M.finishDeadline = function () {
    const d = M.isDeadline() && M.dd();
    if (!d) return false;
    // each hour moves d.i on; the cap is a guard so a stale record can never stall the day
    for (let g = 0; g < M.DD_HOURS.length && d.i < M.DD_HOURS.length; g++) M.deadlineHour();
    return true;
  };
  const T = () => FM.Transfers;

  // ---------- Pre-contracts ----------
  // A player in the last season of his contract can agree to join you on a free in the summer, from the mid-season
  // window on (p.pre = { c: club, terms }); at the season's end he moves (Sea.endSeason → M.completePre).
  M.preOpen = () => FM.Season.baseRound() >= 11;
  // What a warning about an expiring contract says about rivals: when they may talk to the player
  M.preWhen = () =>
    M.preOpen()
      ? 'Other clubs can offer a pre-contract now.'
      : 'Other clubs can offer a pre-contract from matchday 12.';
  M.canPre = function (p) {
    const s = S();
    if (!p.clubId || W.ownPlayer(p))
      return { ok: false, msg: 'Only players at other clubs can be signed on a pre-contract.' };
    if (p.contract > s.year)
      return {
        ok: false,
        msg: `His contract runs until ${p.contract}: a pre-contract is only possible in its final season.`,
      };
    if (p.loan) return { ok: false, msg: 'He is out on loan; try his parent club after the season.' };
    if (!M.preOpen()) return { ok: false, msg: 'Pre-contracts open with the mid-season window (matchday 12).' };
    if (p.pre)
      return { ok: false, msg: `${W.name(p)} has already agreed to join ${s.clubs[p.pre.c].name} in the summer.` };
    const pc = FM.Reg.policy(W.userClub(), p);
    if (!pc.ok) return { ok: false, msg: pc.why };
    return { ok: true };
  };
  // Agree a pre-contract with full terms (the agent haggles as for a free agent; other clubs may compete)
  M.preContract = function (pid, t) {
    const s = S(),
      p = s.players[pid],
      club = W.userClub(),
      Co = FM.Contracts;
    const chk = M.canPre(p);
    if (!chk.ok) return chk;
    if (Co.blocked(p)) return { ok: false, msg: `${W.name(p)}'s agent has broken off talks for now.` };
    const fz = FM.Finance.freezeWhy(t.wage);
    if (fz) return { ok: false, msg: `${fz}.` };
    const ev = Co.evaluate(p, club, t, 'transfer');
    if (!ev.ok) {
      if (!ev.hard) Co.logDemand(p, ev, t);
      const walked = !ev.hard && Co.spendPatience(p);
      return {
        ok: false,
        msg: ev.msg + (walked ? ' Talks have broken down for now.' : ''),
        terms: !ev.hard && !walked ? { ...t, wage: Co.wageNeeded(p, club, t, 'transfer') } : null,
      };
    }
    const ch = M.choose(p, 0, t.wage, t.status);
    if (ch.club !== club) {
      p.pre = { c: ch.club.id, wage: ch.wage };
      return {
        ok: false,
        lost: true,
        msg: `${W.name(p)} has agreed to join ${ch.club.name} in the summer instead — ${ch.why} swung it.`,
      };
    }
    p.pre = { c: club.id, terms: { ...t } };
    W.addInterest(p, 1);
    FM.News.add({
      type: 'transfer',
      title: `${W.name(p)} agrees to join ${club.name} in the summer`,
      body: `A pre-contract: he leaves ${s.clubs[p.clubId].name} on a free when his deal runs out.`,
      pid: p.id,
      clubId: club.id,
      big: true,
    });
    return { ok: true, msg: `✓ ${W.name(p)} will join you on a free when his contract ends this summer.` };
  };
  // Season end: the pre-contract comes good (returns true if he moved)
  M.completePre = function (p) {
    const s = S(),
      pre = p.pre;
    delete p.pre;
    const to = pre && s.clubs[pre.c];
    if (!to || p.retired) return false;
    if (W.isUserSide(to.id) && !pre.terms) return false; // an AI club's approach, and you have since taken over that club
    if (W.isUser(to.id)) {
      FM.Transfers.execute(p, to.id, 0, pre.terms.wage, { pre: true });
      FM.Contracts.applyTerms(p, to, pre.terms, 'transfer', 0);
      FM.News.add({
        type: 'club',
        title: `${W.name(p)} arrives on his pre-contract`,
        body: 'Signed in the winter, here for the new season.',
        pid: p.id,
        clubId: to.id,
      });
    } else {
      if (!FM.Transfers.canRegister(to, p)) return false; // the squad has filled up since the approach
      FM.Transfers.execute(p, to.id, 0, pre.wage || FM.Transfers.wageDemand(p, to), { pre: true });
    }
    return true;
  };
  // AI clubs approach good players in the last year of their contracts; yours get a warning first (a desk
  // decision: open talks or let him go), and agree if you haven't renewed him within a week
  M.PRE_DAILY = 0.15;
  M.aiPreContracts = function () {
    const s = S();
    if (!M.preOpen()) return;
    M.aiToAiPre();
    if (Math.random() > M.PRE_DAILY * W.dayScale()) return;
    const uc = W.userClub();
    // your own players first: the best one running down his contract
    if (uc) {
      for (const p of W.squad(uc.id)) {
        if (p.contract > s.year || p.pre || p.preWarned || p.loan) continue;
        if (p.ca < W.levelFor(uc.rep) - 6) continue;
        const suitor = Object.values(s.clubs)
          .filter(
            (c) =>
              (c.sim === 'full' || c.sim === 'light') &&
              !W.isUserSide(c.id) &&
              FM.Reg.policy(c, p).ok &&
              Math.abs(W.levelFor(c.rep) - p.ca) <= 8,
          )
          .sort((a, b) => b.rep - a.rep)[0];
        if (!suitor) continue;
        p.preWarned = { c: suitor.id, until: now() + 7 };
        M.desk({
          kind: 'pre',
          title: `${suitor.name} approach ${W.name(p)} about a pre-contract`,
          body: `His contract ends this summer and they want him on a free. Renew him now, or he'll probably agree to go.`,
          pid: p.id,
          rec: 0,
          def: 1,
          choices: [
            { k: 'renew', label: 'Open contract talks' },
            { k: 'let', label: 'Let him go in the summer' },
          ],
        });
        break;
      }
    }
  };
  // AI to AI: clubs line up players whose contracts run out this summer, for nothing: the free transfer is a third
  // of real football's market. A player his club would not renew (a first-teamer at his level is usually kept)
  // is courted by clubs at his level, mostly the nearer ones, and the ones short in his position more so.
  M.PRE_AI = 20;
  M.aiToAiPre = function () {
    const s = S(),
      T = FM.Transfers,
      Sea = FM.Season;
    const clubs = Object.values(s.clubs).filter((c) => (c.sim === 'full' || c.sim === 'light') && !W.isUserSide(c.id));
    const n =
      Math.floor(M.PRE_AI * W.dayScale() * (clubs.length / 110)) +
      (Math.random() < (M.PRE_AI * W.dayScale() * (clubs.length / 110)) % 1 ? 1 : 0);
    if (!n) return;
    // a club under squad rules takes one pre-contract at a time (each is checked against today's squad)
    const incoming = new Set(
      Object.values(s.players)
        .filter((p) => p.pre)
        .map((p) => p.pre.c),
    );
    const cands = Object.values(s.players).filter(
      (p) =>
        p.clubId &&
        !W.ownPlayer(p) &&
        !p.pre &&
        !p.loan &&
        p.contract <= s.year &&
        W.age(p) <= 34 &&
        s.clubs[p.clubId].sim !== 'minimal',
    );
    for (let i = 0, tries = 0; i < n && cands.length && tries < n * 4; tries++) {
      const p = cands.splice(Math.floor(Math.random() * cands.length), 1)[0],
        from = s.clubs[p.clubId];
      if (Sea.aiRenews(p, from)) continue; // his club will keep him
      const fits = clubs.filter(
        (x) =>
          x.id !== p.clubId &&
          Math.abs(W.levelFor(x.rep) - p.ca) <= 7 &&
          !(incoming.has(x.id) && FM.Reg.rulesFor(x)) &&
          W.squad(x.id).length < W.squadTarget(x) + 3 &&
          T.canRegister(x, p),
      );
      if (!fits.length) continue;
      const need = (x) =>
        W.squad(x.id).filter((q) => q.pos === p.pos && !q.loan).length < (W.squadWant(x)[p.pos] || 2) ? 2 : 1;
      const c = U.wpick(
        fits,
        (x) =>
          (need(x) * (x.nat === from.nat ? 4 : 1) * (x.rep >= from.rep - 2 ? 1.3 : 1)) /
          (1 + Math.abs(W.levelFor(x.rep) - p.ca)),
      );
      p.pre = { c: c.id, wage: T.wageDemand(p, c) };
      incoming.add(c.id);
      i++;
    }
  };
  // Your warned players: if not renewed in time, the suitor gets him
  M.preWatch = function () {
    const uc = W.userClub(),
      s = S();
    if (!uc) return;
    for (const p of W.squad(uc.id)) {
      const w = p.preWarned;
      if (!w || p.pre || now() < w.until) continue;
      delete p.preWarned;
      if (p.contract > s.year || !s.clubs[w.c]) continue; // renewed meanwhile
      if (W.hasTrait(p, 'Loyal') && Math.random() < 0.5) continue;
      p.pre = { c: w.c, wage: FM.Transfers.wageDemand(p, s.clubs[w.c]) };
      FM.News.add({
        type: 'club',
        title: `${W.name(p)} agrees to join ${s.clubs[w.c].name} in the summer`,
        body: 'A pre-contract: he plays out the season for you, then leaves on a free.',
        pid: p.id,
        clubId: uc.id,
      });
    }
  };

  // ---------- Loan offers for your players ----------
  // Clubs ask to borrow your youngsters who aren't playing and your fringe seniors: wage share, the minutes they
  // promise and sometimes an option to buy (exercised at the season's end if he did well: T.endLoans)
  M.aiLoanBids = function (force) {
    const s = S(),
      uc = W.userClub();
    if (!uc || !FM.Season.windowOpen() || (!force && Math.random() > 0.25 * W.dayScale())) return;
    const games = FM.Season.gamesPlayed(uc.id);
    const xi = new Set(
      W.pickXI(uc.id, s.user.tactic)
        .xi.filter(Boolean)
        .map((p) => p.id),
    );
    const cands = W.squad(uc.id).filter(
      (p) =>
        !p.loan &&
        !xi.has(p.id) &&
        W.age(p) >= 18 &&
        W.age(p) <= 29 &&
        p.season.apps <= Math.max(2, games * 0.3) &&
        !s.news.some((n) => n.type === 'bid' && n.data.pid === p.id && n.data.status === 'open'),
    );
    // players on your loan list are the ones they ask about first
    const listed = W.squad(uc.id).filter(
      (p) =>
        p.loanListed &&
        !p.loan &&
        !s.news.some((n) => n.type === 'bid' && n.data.pid === p.id && n.data.status === 'open'),
    );
    const p = listed.length
      ? U.pick(listed)
      : cands.length && U.wpick(cands, (q) => (W.age(q) <= 22 ? 2 : 1) * (q.pa - q.ca + 5));
    if (!p) return;
    const dest = M.loanTarget(p);
    if (!dest) return;
    M.makeLoanBid(p, dest);
  };
  // A club's request to borrow one of your players: the wage share, the minutes promised, sometimes an option to buy
  M.makeLoanBid = function (p, dest) {
    const s = S();
    const starts = W.levelFor(dest.rep) <= p.ca + 2;
    const share = Math.min(1, Math.round((0.5 + Math.random() * 0.4 + (starts ? 0.1 : 0)) * 20) / 20);
    const buy = FM.Transfers.optionToBuy(p, dest);
    FM.News.add({
      type: 'bid',
      title: `${dest.name} want ${W.name(p)} on loan`,
      body: `${starts ? 'They see him as a regular starter' : 'He would be in their rotation'} in the ${s.comps[dest.comp] ? s.comps[dest.comp].name : 'league'}, and they'd pay ${Math.round(share * 100)}% of his wages${buy ? `, with an option to buy him for ${U.money(buy)} in the summer` : ''}.`,
      pid: p.id,
      clubId: dest.id,
      data: { pid: p.id, from: dest.id, fee: 0, status: 'open', loan: { share, starts, buy } },
    });
  };
  // Offer a loan-listed player to clubs: up to two that would use him ask for him at once; then he is left alone for a
  // few days
  M.offerLoan = function (p) {
    const s = S();
    if (!p || !W.ownPlayer(p) || p.loan) return { ok: false, msg: 'He cannot be offered on loan.' };
    if (!p.loanListed) return { ok: false, msg: 'Put him on the loan list first.' };
    if (!FM.Season.windowOpen())
      return { ok: false, msg: 'The transfer window is closed: loans can only be offered while it is open.' };
    if (p.loanShopYear === s.year && s.day - p.loanShopDay < 3)
      return { ok: false, msg: `You have only just offered ${W.short(p)} on loan: give the clubs a few days.` };
    p.loanShopYear = s.year;
    p.loanShopDay = s.day;
    const dests = [];
    for (let i = 0; i < 2; i++) {
      const d = M.loanTarget(
        p,
        dests.map((x) => x.id),
      );
      if (d) dests.push(d);
    }
    if (!dests.length) return { ok: false, msg: `No club has a place for ${W.short(p)} on loan right now.` };
    dests.forEach((d) => M.makeLoanBid(p, d));
    return {
      ok: true,
      msg: `${W.short(p)} has been offered on loan: ${dests.length} club${dests.length === 1 ? ' wants' : 's want'} him. See your inbox.`,
    };
  };

  // Where a player would go on loan: a smaller club where he'd start or rotate, at a level that stretches him,
  // in the strongest league that fits
  M.loanTarget = function (p, skip = []) {
    const s = S(),
      parent = s.clubs[p.clubId],
      g = D.POS_GROUP[p.pos];
    const wish = p.loanWish || {};
    const fits = Object.values(s.clubs).filter((c) => {
      if ((c.sim !== 'full' && c.sim !== 'light') || c.id === p.clubId || W.isUserSide(c.id) || skip.includes(c.id))
        return false;
      if (wish.home && c.nat !== parent.nat) return false; // (his wish: stay in the country)
      if (c.rep >= parent.rep - 3 || !FM.Reg.policy(c, p).ok) return false;
      const lvl = W.levelFor(c.rep);
      if (p.ca < lvl - 6 || p.ca > lvl + 10) return false;
      const best = W.squad(c.id)
        .filter((q) => D.POS_GROUP[q.pos] === g)
        .sort((a, b) => b.ca - a.ca)[g === 'GK' ? 0 : 2];
      // (his wish: a place as a starter, not a place in the rotation)
      // (keepers do not rotate: he goes only where he is at least as good as the first choice)
      const slack = wish.starter ? -1 : g === 'GK' ? 0 : 2;
      return (!best || best.ca <= p.ca + slack) && W.squad(c.id).length < W.squadTarget(c) + 3;
    });
    // the higher the level he'd still start at, the better for his development
    return fits.sort((a, b) => leagueTop(b) + b.rep * 0.5 - (leagueTop(a) + a.rep * 0.5))[0] || null;
  };

  // ---------- Fan and board reactions to your transfers ----------
  M.reactions = function (p, from, to, fee, flags = {}) {
    const uc = W.userClub();
    if (!uc || flags.pre) return; // a pre-contract was reacted to when it was agreed
    const buying = to.id === uc.id;
    const sq = W.squad(uc.id).filter((q) => q.id !== p.id);
    const xiAvg = U.avg(sq.sort((a, b) => b.ca - a.ca).slice(0, 11), (q) => q.ca);
    const a = W.age(p),
      posts = [],
      board = [];
    const handle = () =>
      U.pick([
        `@${uc.short}_ultras`,
        `@${uc.city}Loyal`,
        `@${uc.name.split(' ').pop()}Faithful`,
        '@TheRealTerraceTalk',
        `@${uc.short}Til1Die`,
      ]);
    let mood = 0,
      conf = 0;
    if (buying) {
      const star = p.ca >= xiAvg + 4 || fee >= 2.5e7;
      if (star) {
        mood += 4;
        posts.push(`What a signing. ${W.short(p)} is exactly what we needed`, `${uc.name} mean business this season.`);
      } else if (p.ca < xiAvg - 8 && fee > 0) {
        mood -= 2;
        posts.push(`${U.money(fee)} for ${W.short(p)}? Who's watched him play?`, 'Not convinced by this one.');
      } else posts.push(`Welcome ${W.short(p)}! Solid addition.`, `Squad needed depth, this does the job.`);
      if (from && from.id === uc.rival) {
        mood += 3;
        posts.push(`Taking ${W.short(p)} from ${from.name}. Love it`);
      }
      // the board: fee against the budget, wages, age
      if (fee > 0 && a >= 30 && fee >= 5e6) {
        conf -= 2;
        board.push(`The board question ${U.money(fee)} on a ${a}-year-old with little resale value.`);
      } else if (a <= 23 && p.pa >= xiAvg + 2) {
        conf += 1;
        board.push('The board like the investment in a young player with resale value.');
      }
      if (p.wage >= 2 * U.avg(sq, (q) => q.wage) && p.ca < xiAvg + 4) {
        conf -= 1;
        board.push(`The board raise an eyebrow at ${U.money(p.wage)} a week for a player who isn't a star.`);
      }
    } else {
      const ranked = W.squad(uc.id)
        .concat([p])
        .sort((x, y) => y.ca - x.ca);
      const key = ranked.indexOf(p) < 3,
        fav = (p.form.length >= 4 && U.avg(p.form) >= 7) || (p.cult || 0) >= 10;
      if (to.id === uc.rival) {
        mood -= 8;
        posts.push(`Selling ${W.short(p)} to ${to.name}?! Unforgivable.`, 'Board out. Today.');
      } else if (a <= 21 && p.pa >= W.levelFor(uc.rep) + 2 && fee < 1000 * Math.pow(1.13, p.pa) * W.VALUE_SCALE * 0.6) {
        // a teenager with a future, gone for a fraction of what he could be worth
        mood -= 6;
        posts.push(
          `Selling a ${a}-year-old with that talent for ${U.money(fee)}? Madness.`,
          `${W.short(p)} could have been ours for a decade. Robbed.`,
        );
      } else if (key || fav) {
        mood -= 5;
        posts.push(`Gutted to see ${W.short(p)} go. One of our best.`, `${U.money(fee)} isn't enough for him.`);
      } else if (fee >= p.value * 1.2) {
        mood += 1;
        posts.push(`${U.money(fee)} for ${W.short(p)} is great business.`);
      } else posts.push(`Thanks for everything, ${W.short(p)}.`);
      if (fee >= p.value * 1.1 || (a >= 29 && fee > 0)) {
        conf += 1;
        board.push(`The board welcome ${U.money(fee)} for ${W.short(p)}${a >= 29 ? ', sold at the right time' : ''}.`);
      } else if (key && fee < p.value * 0.9) {
        conf -= 2;
        board.push(`The board are unhappy that one of the club's best players went for less than he's worth.`);
      }
    }
    uc.fanMood = U.clamp((uc.fanMood ?? 60) + mood, 0, 100);
    uc.boardConf = U.clamp((uc.boardConf ?? 60) + conf, 0, 100);
    if (posts.length)
      FM.News.add({
        type: 'social',
        title: `Fans react: ${W.name(p)} ${buying ? 'arrives' : 'leaves'}`,
        posts: posts.slice(0, 3).map((t) => ({ h: handle(), t, likes: U.randi(40, 900) * (Math.abs(mood) + 1) })),
        clubId: uc.id,
        pid: p.id,
      });
    if (board.length)
      FM.News.add({ type: 'board', title: 'The board on the deal', body: board.join(' '), clubId: uc.id, pid: p.id });
  };
})();
