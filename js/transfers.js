// @ts-check
// Transfer market: asking prices, wage demands, loans, user offers, the AI market (windows, loans, winter exits)
// and bids for your players.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W;

  const T = (FM.Transfers = /** @type {any} */ ({}));
  // A player who has just moved or signed a new contract is settled for a year: he doesn't talk about leaving,
  // and clubs don't try to prise him away (p.settled = the day index it ends, same day next season)
  T.settle = (p) => {
    p.settled = FM.Season.dayIndex() + 1000;
    // (the date he moved, in the calendar's own days: the rule below is about how long ago it was, not about a season)
    p.movedY = FM.S.year;
    p.movedDn = FM.Season.dnToday();
  };
  // A player who has just joined a club: for T.BLOCK_DAYS after the move he will not hear of another (the offer is not made, and the
  // button says why and when it lifts); until the season ends after that he can be had at a premium (T.SETTLED_PREMIUM of the ask).
  // A Mercenary is never held. Free agents and loanees are not held.
  T.BLOCK_DAYS = 60;
  T.SETTLED_PREMIUM = 1.4;
  T.moveRule = function (p) {
    if (!p.clubId || p.loan || !T.isSettled(p) || W.hasTrait(p, 'Mercenary')) return null;
    const dn = FM.Season.dnToday();
    if (typeof p.movedDn !== 'number' || typeof dn !== 'number') return { premium: true }; // (a save from before the date was kept)
    const since = (FM.S.year - p.movedY) * 365 + dn - p.movedDn;
    if (since < T.BLOCK_DAYS) {
      const liftDn = dn + (T.BLOCK_DAYS - since);
      return { block: true, since, liftDn, lifts: W.dateText(liftDn, FM.S.year) };
    }
    return { premium: true };
  };
  T.isSettled = (p) => p.settled != null && FM.Season.dayIndex() < p.settled;
  // A club's five best players (cached per matchday: the AI market asks this for thousands of players)
  /** @type {any} */
  let keyCache = { k: null };
  T.isKey = function (p) {
    if (!p.clubId) return false;
    const k = `${FM.S.year}-${FM.S.day}`;
    if (keyCache.k !== k || keyCache.S !== FM.S) {
      const by = {};
      for (const id in FM.S.players) {
        const q = FM.S.players[id];
        if (q.clubId && !q.retired) (by[q.clubId] = by[q.clubId] || []).push(q);
      }
      // (a club's five are sorted only when somebody asks about that club)
      keyCache = { k, by, m: {}, S: FM.S };
    }
    const five = (keyCache.m[p.clubId] ||= (keyCache.by[p.clubId] || [])
      .slice()
      .sort((a, b) => b.ca - a.ca)
      .slice(0, 5)
      .map((q) => q.id));
    return five.includes(p.id);
  };
  T.askPrice = function (p) {
    if (!p.clubId) return 0;
    const c = FM.S.clubs[p.clubId];
    let f = p.value * D.IDENTITY[c.identity].sell;
    if (T.isKey(p)) f *= 1.25;
    if (c.sim === 'minimal') f *= 0.85;
    if (W.hasTrait(p, 'Loyal')) f *= 1.2;
    f *= 1 + (W.rep(p) - 20) / 500; // a name commands a premium (a quiet player a small discount; the average player none)
    f *= FM.Market.sellFactor(p); // a player who wants away, a club that needs the money, a surplus: cheaper
    if (p.deal && p.deal.release) f = Math.min(f, p.deal.release); // nobody asks more than the clause
    return U.roundMoney(f);
  };
  // A good sporting director shaves the fee and the agent's demands when you buy
  T.dirFactor = () => FM.Staff.impact('director').buy;
  // Why a player cannot be bid for now, in words, with the date it lifts ('' when he can)
  T.blockOf = function (p) {
    const r = T.moveRule(p),
      c = p.clubId && FM.S.clubs[p.clubId];
    return r && r.block
      ? `${W.name(p)} joined ${c ? c.name : 'his club'} ${U.plural(Math.max(0, r.since), 'day')} ago and will not hear of another move until ${r.lifts}.`
      : '';
  };
  // What your club's name adds to the price: a derby rival (or a club you have a rivalry with) asks more of you, a hot streak lifts the bidding, and a homegrown player costs more where the league has homegrown places
  T.askExtra = function (p) {
    const c = p.clubId && FM.S.clubs[p.clubId],
      me = FM.S.user && FM.S.user.clubId;
    let f = 1;
    if (c && me) {
      if (c.rival === me || FM.S.clubs[me].rival === c.id) f *= 1.2;
      else if (FM.Records.heated(c.id, me)) f *= 1.1;
    }
    if (p.form && p.form.length >= 5 && U.avg(p.form.slice(-5)) >= 7.5) f *= 1.08;
    // a league with homegrown places makes a homegrown player from a club of the same nation worth a tenth more to a club in it
    const mine = me && FM.S.clubs[me],
      rules = mine && FM.Reg.rulesFor(mine);
    if (rules && rules.hg && c && c.nat === mine.nat && FM.Reg.homegrown(p, mine.nat)) f *= 1.1;
    return f;
  };
  T.userAsk = (p) => {
    const rule = T.moveRule(p);
    return U.roundMoney(T.askPrice(p) * T.askExtra(p) * T.dirFactor() * (rule && rule.premium ? T.SETTLED_PREMIUM : 1));
  };
  T.wageDemand = function (p, toClub) {
    // (he asks for a rise on what he earns, but not more than the club pays for his ability by much: a star coming down a division
    // does not drag the wage bill of the club that signs him past its income)
    const fair = W.wageFor(p, toClub) * (0.8 + toClub.rep / 250);
    let w = Math.max(Math.min(p.wage * 1.15, fair * 1.1), fair);
    if (W.hasTrait(p, 'Mercenary')) w *= 1.3;
    if (!p.clubId) w *= 1.1; // free agents want a bit more
    if (W.isUser(toClub.id)) w *= T.dirFactor();
    return Math.round(w / 50) * 50;
  };
  T.signingBonus = (p, wage) => (p.clubId ? 0 : U.roundMoney(wage * 10));

  // ----- Loans -----
  // Share = proportion of the wage the borrowing club pays
  T.loanTerms = function (p) {
    const S = FM.S,
      parent = S.clubs[p.clubId],
      age = W.age(p);
    const round = FM.Season.gamesPlayed(p.clubId);
    let share = 0.45;
    if (T.isKey(p)) share += 0.6;
    if (p.season.apps > Math.max(3, round * 0.6)) share += 0.25;
    if (age <= 21) share -= 0.2;
    if (parent.rep >= 75) share -= 0.05;
    return {
      share: U.clamp(share, 0.25, 1.2),
      available: share <= 1 && age <= 30 && !p.loan && parent.sim !== 'minimal',
    };
  };
  T.loanOffer = function (pid, share, fee = 0) {
    const S = FM.S,
      p = S.players[pid],
      club = W.userClub();
    if (W.ownPlayer(p)) return { ok: false, msg: `${W.name(p)} is already your player.` };
    if (!FM.Season.windowOpen()) return { ok: false, msg: 'Loans can only be agreed while the window is open.' };
    if (!p.clubId) return { ok: false, msg: 'He is a free agent — just offer him a contract.' };
    if (p.loan) return { ok: false, msg: `He's already on loan at ${S.clubs[p.clubId].name}.` };
    if (!FM.Reg.policy(club, p).ok) return { ok: false, msg: FM.Reg.policy(club, p).why };
    const t = T.loanTerms(p);
    if (!t.available)
      return { ok: false, msg: `${S.clubs[p.clubId].name} won't loan him out — he's too important to them.` };
    const need = t.share - (fee >= p.value * 0.05 ? 0.2 : 0);
    if (share + 1e-9 < need)
      return {
        ok: false,
        counter: Math.min(1, Math.ceil(need * 20) / 20),
        msg: `${S.clubs[p.clubId].name} want you to cover at least ${Math.round(Math.min(1, need) * 100)}% of his wages${fee ? '' : ' (a small loan fee would help)'}.`,
      };
    // (registration is sorted out by the deadline, not by calling the deal off: FM.Reg.registerSquad)
    const fz = FM.Finance.freezeWhy(p.wage * share);
    if (fz) return { ok: false, msg: `${fz}: no new wages until it comes down.` };
    const lvl = FM.Scouting.level();
    if (p.ca < lvl - 14 && W.age(p) > 21)
      return { ok: false, msg: `His club want him to play regularly — they don't think he'd get minutes with you.` };
    if (fee > club.budget) return { ok: false, msg: `The loan fee exceeds your budget.` };
    T.loan(p, club.id, share, fee);
    return { ok: true, msg: `✓ ${W.name(p)} joins on a season-long loan (${Math.round(share * 100)}% of wages).` };
  };
  // A goal for a player we send out on loan: so many appearances at the host (and goals, for a forward), judged pro rata in the
  // monthly loan report (FM.Market.loanWatch)
  T.loanGoal = function (p, host) {
    const S = FM.S,
      comp = S.comps[host.comp];
    const total = Math.max(4, ((comp && comp.fixtures && comp.fixtures.length) || 30) - FM.Season.gamesPlayed(host.id));
    const apps = Math.max(3, Math.round(total * (W.age(p) <= 21 ? 0.6 : 0.5)));
    const goals =
      ['ST', 'W', 'AM'].includes(p.pos) && total >= 12
        ? Math.max(2, Math.round(apps * (p.pos === 'ST' ? 0.3 : 0.15)))
        : 0;
    return {
      apps,
      goals,
      total,
      at: FM.Season.gamesPlayed(host.id),
      label: goals
        ? `${U.plural(apps, 'appearance')} and ${U.plural(goals, 'goal')}`
        : `${U.plural(apps, 'appearance')}`,
    };
  };
  // The price of an option to buy written into a loan, or 0 when this one carries none: a borrower does not ask for an option
  // it could never pay
  T.optionToBuy = (p, host) => {
    if (W.age(p) < 21 || Math.random() >= 0.35) return 0;
    const fee = U.roundMoney(p.value * U.rand(1.05, 1.3));
    return fee <= T.optionFunds(host) ? fee : 0;
  };
  // What a club can find for an option: taken up at the season's end, it is paid out of next season's budget
  T.optionFunds = (c) => Math.max(c.budget, FM.Finance.budgetFor(c));
  T.CLAUSE_SHARE = 0.6; // the share of the borrower's matches a guaranteed-minutes clause asks for
  T.loan = function (p, toId, share, fee = 0) {
    const S = FM.S,
      from = S.clubs[p.clubId],
      to = S.clubs[toId];
    from.balance += fee;
    to.balance -= fee;
    to.budget = Math.max(0, to.budget - fee);
    const sp = W.spell(p);
    if (sp) sp.to = S.year;
    p.loan = { from: from.id, share, fee, year: S.year, wg: FM.Season.gamesPlayed(toId), wa: 0, ca0: p.ca }; // wg/wa: minutes watch; ca0: his ability when he left
    p.team = undefined; // out on loan he plays for the borrower's first team, not a youth side
    p.loanListed = false;
    W.startSpell(p, toId);
    W.spell(p).loan = true;
    W.spell(p).signed = true;
    if (W.isUser(from.id)) p.loan.goal = T.loanGoal(p, to); // one simple goal for the loan
    if (W.isUser(from.id) && W.age(p) <= 23) FM.People.threadStart(p, 'loan');
    p.morale = Math.min(100, p.morale + 6);
    if (W.isUser(toId)) S.user.knowledge[p.id] = 100;
    if (W.isUser(from.id) && S.user.tactic.lineup)
      S.user.tactic.lineup = S.user.tactic.lineup.map((x) => (x === p.id ? null : x));
    S.seasonLog.transfers.push({
      pid: p.id,
      name: W.name(p),
      nat: p.nat,
      from: from.id,
      to: toId,
      fee,
      intl: from.nat !== to.nat,
      day: S.day,
      age: W.age(p),
      loan: true,
    });
    FM.Stories.loan(p, from, to, share);
    T.closeBids(p, `${to.name} on loan`);
  };
  // AI clubs interested in taking one of the user's players on loan
  // Clubs that would take your player on loan, and make sense for him: he would start or rotate in his position, at
  // a level that stretches him without burying him, in as strong a league as possible (young players), and the
  // club can register him. Best fits first, each with why.
  T.loanOutOffers = function (pid) {
    const S = FM.S,
      p = S.players[pid],
      uc = W.userClub(),
      g = D.POS_GROUP[p.pos],
      young = W.age(p) <= 23,
      top = (c) => {
        const l = c.comp && D.LEAGUES.find((x) => x.id === c.comp);
        return l ? l.repBand[0] : 45;
      };
    const out = [];
    for (const c of Object.values(S.clubs)) {
      if ((c.sim !== 'full' && c.sim !== 'light') || W.isUserSide(c.id) || c.rep >= uc.rep + 5) continue;
      const lvl = W.levelFor(c.rep);
      if (p.ca < lvl - 6 || p.ca > lvl + 12) continue; // out of his depth, or wasted at that level
      if (!T.canRegister(c, p)) continue;
      // where he'd rank in his position group there
      const rank = W.squad(c.id).filter((q) => D.POS_GROUP[q.pos] === g && q.ca > p.ca).length;
      const need = g === 'GK' ? 1 : g === 'DEF' ? 4 : g === 'MID' ? 3 : 2; // starters in that group
      // he'd sit on the bench. A backup keeper never gets a game, so a keeper is only offered where he would be first choice
      if (rank > need || (g === 'GK' && rank >= need)) continue;
      const starts = rank < need;
      const score =
        (starts ? 30 : 12) +
        (young ? top(c) * 0.5 : 0) -
        Math.abs(p.ca - lvl) * 1.2 +
        (c.nat === p.nat ? 4 : 0) +
        U.rand(0, 6);
      out.push({ c, starts, score, lvl });
    }
    return out
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map(({ c, starts, lvl }) => ({
        club: c.id,
        share: Math.min(1, Math.round((0.5 + Math.random() * 0.4 + (starts ? 0.1 : 0)) * 20) / 20),
        minutes: starts ? 'Regular starter' : 'Rotation',
        why: `${starts ? 'Would start' : 'Would rotate'} · ${p.ca >= lvl ? 'a level he can lead' : 'a step up that stretches him'}${c.nat === p.nat ? ' · close to home' : ''}`,
      }));
  };
  // Return every loanee to their parent club (season end)
  // Returns what each borrower spent on options, for the new season's budgets to be reduced by
  T.endLoans = function () {
    const S = FM.S,
      spent = {};
    Object.values(S.players).forEach((p) => {
      if (!p.loan || p.loan.military) return; // (the army's conscripts stay until their service ends: FM.Asia)
      // An option to buy: the borrower takes it up if he played most of their games
      const o = p.loan;
      const host = S.clubs[p.clubId];
      if (
        o.buy &&
        !W.ownPlayer(p) &&
        host &&
        W.spell(p).apps >= 15 &&
        T.optionFunds(host) - (spent[host.id] || 0) >= o.buy &&
        FM.Finance.wageRatio(host) < FM.Finance.LIMIT.freeze
      ) {
        const buyer = S.clubs[p.clubId],
          parent = S.clubs[o.from];
        W.spell(p).to = S.year - 1;
        delete p.loan;
        p.clubId = parent.id; // the sale is from the parent club
        T.execute(p, buyer.id, o.buy, T.wageDemand(p, buyer));
        spent[buyer.id] = (spent[buyer.id] || 0) + o.buy;
        if (W.isUser(parent.id))
          FM.News.add({
            type: 'club',
            title: `${buyer.name} make ${W.name(p)}'s move permanent`,
            body: `They took up the option to buy him for ${U.money(o.buy)}.`,
            pid: p.id,
            clubId: parent.id,
          });
        return;
      }
      const sp = W.spell(p);
      if (sp) sp.to = S.year - 1;
      const parent = p.loan.from,
        was = p.clubId;
      delete p.loan;
      p.team = undefined; // back in the first-team squad (the youth sides are re-sorted each summer)
      W.startSpell(p, parent);
      if (W.isUser(parent))
        FM.News.add({
          type: 'club',
          title: `${W.name(p)} returns from loan`,
          body: `Back from ${S.clubs[was].name} after ${U.plural(W.spell(p) && p.career.spells.slice(-2)[0].apps, 'appearance')}.`,
          pid: p.id,
          clubId: parent,
        });
    });
    return spent;
  };

  T.offer = function (pid, fee, wage) {
    const S = FM.S,
      p = S.players[pid],
      club = W.userClub();
    // (a player of your B team or your youth sides is yours already: nothing to buy)
    if (W.ownPlayer(p)) return { ok: false, msg: `${W.name(p)} is already your player.` };
    if (p.loan && W.isUser(p.loan.from))
      return { ok: false, msg: `${W.name(p)} is already your player, on loan at ${S.clubs[p.clubId].name}.` };
    if (p.loan)
      return {
        ok: false,
        msg: `He's on loan at ${S.clubs[p.clubId].name}. Try again when he returns to ${S.clubs[p.loan.from].name}.`,
      };
    if (p.clubId && !FM.Season.windowOpen())
      return {
        ok: false,
        msg: `The transfer window is closed. ${FM.Market.windowInfo().text}. Free agents can be signed any time.`,
      };
    // (a player who has just moved is held whatever the offer: said first, with the date)
    const held = p.clubId && T.blockOf(p);
    if (held) return { ok: false, block: true, msg: held };
    if (fee > club.budget) return { ok: false, msg: `That exceeds your transfer budget of ${U.money(club.budget)}.` };
    const seller = p.clubId && S.clubs[p.clubId];
    if (seller) {
      const ask = T.userAsk(p);
      if (fee < ask * 0.85)
        return {
          ok: false,
          msg: `${seller.name} reject the offer out of hand. They value him closer to ${U.money(ask)}.`,
        };
      if (fee < ask)
        return { ok: false, counter: ask, msg: `${seller.name} want ${U.money(ask)}. Close, but not enough.` };
    }
    // Player's view
    // (a recent signing's price already carries the premium: userAsk above; the block is stated before any of it, in T.blockOf)
    if (seller && W.hasTrait(p, 'Loyal') && T.isKey(p) && fee < T.userAsk(p) * 1.4)
      return { ok: false, msg: `${W.name(p)} is loyal to ${seller.name} and won't consider the move.` };
    if (seller && seller.rep > club.rep + 10 && p.hid.amb >= 12)
      return { ok: false, msg: `${W.name(p)} doesn't see ${club.name} as a step up.` };
    const dem = T.wageDemand(p, club);
    if (wage < dem)
      return { ok: false, counter: null, wageDemand: dem, msg: `${W.name(p)}'s agent wants ${U.money(dem)}/wk.` };
    const bonus = T.signingBonus(p, wage);
    if (bonus) club.balance -= bonus;
    T.execute(p, club.id, fee, wage);
    return {
      ok: true,
      msg: `✓ ${W.name(p)} signs for ${club.name}!${bonus ? ` Signing-on bonus: ${U.money(bonus)}.` : ''}`,
    };
  };

  // flags.deal: a structured fee (instalments, add-on, sell-on: FM.Market). Only the first instalment changes hands
  // now; the buyer's budget also sets aside half of what is still to pay.
  // Once a player has gone (sold, or out on loan), every other offer for him that is still waiting for your answer is
  // withdrawn on the spot: the bids are rejected with a note saying where he went
  T.closeBids = function (p, where) {
    for (const n of FM.S.news)
      if (n.type === 'bid' && n.data && n.data.pid === p.id && n.data.status === 'open') {
        n.data.status = 'rejected';
        n.reply = `Withdrawn: ${W.short(p)} has joined ${where}.`;
      }
  };
  // Training compensation: a club that signs a young player it did not train, for nothing, pays the club that did. A simplified form
  // of the real rule (FIFA's training compensation, England's youth tariff): the years he spent in the academy, up to seven, at a yearly
  // rate that rises with the training club's standing. Not the real tariffs, which differ by country and category.
  // After FIFA's categories of club (the UEFA rates, from secondary sources and not checked against the current circular): a training
  // club is Category I, II, III or IV by its standing at 90,000, 60,000, 30,000 and 10,000 a year; his years from twelve to fifteen
  // are all costed at the Category IV rate, and from sixteen to twenty-one at his club's category; nothing is due when the club that
  // signs him is a Category IV club.
  T.trainingCategory = (c) => (c.rep >= 75 ? 1 : c.rep >= 60 ? 2 : c.rep >= 45 ? 3 : 4);
  T.CATEGORY_RATE = { 1: 90000, 2: 60000, 3: 30000, 4: 10000 };
  T.trainingFee = function (p, origin, to) {
    if (to && T.trainingCategory(to) === 4) return 0;
    const age = Math.min(W.age(p), 21);
    const young = Math.max(0, Math.min(age, 15) - 11) * T.CATEGORY_RATE[4];
    const older = Math.max(0, age - 15) * T.CATEGORY_RATE[T.trainingCategory(origin)];
    return U.roundMoney(young + older);
  };
  T.trainingComp = function (p, to) {
    const S = FM.S,
      origin = p.youth && S.clubs[p.youth];
    if (!origin || origin.id === to.id || FM.Youth.owner(to.id) === origin.id || W.age(p) > 22) return 0;
    // (never more than a tenth of what the buyer has: a club short of money pays what it can)
    const fee = Math.min(T.trainingFee(p, origin, to), U.roundMoney(Math.max(0, to.balance) * 0.1));
    if (fee <= 0) return 0;
    to.balance -= fee;
    origin.balance += fee;
    S.seasonLog.net[origin.id] = (S.seasonLog.net[origin.id] || 0) + fee;
    S.seasonLog.net[to.id] = (S.seasonLog.net[to.id] || 0) - fee;
    if (W.isUser(origin.id) || W.isUser(to.id))
      FM.News.add({
        type: 'club',
        title: to.name + ' pay ' + U.money(fee) + ' in training compensation for ' + W.name(p),
        body:
          W.name(p) +
          ' left ' +
          origin.name +
          "'s academy, where he trained, on a free: " +
          to.name +
          ' owe the club that trained him ' +
          U.money(fee) +
          '.',
        pid: p.id,
        clubId: W.isUser(origin.id) ? origin.id : to.id,
      });
    return fee;
  };
  T.execute = function (p, toId, fee, wage, flags = {}) {
    const icon = W.ownPlayer(p) && FM.Season.isIcon(p);
    const S = FM.S,
      from = p.clubId && S.clubs[FM.Youth.owner(p.clubId)], // a B-team player is sold by the parent club
      to = S.clubs[toId];
    p.team = undefined; // a new club: he starts in its first-team squad
    // a find from a small club: the seller asks for a share of his next fee (AI sellers only, when a bigger club takes him)
    const gem = !!from && FM.Season.isGem(p);
    if (gem && !flags.deal && !W.isUser(from.id) && !W.isUser(toId) && to.rep > from.rep + 10 && Math.random() < 0.6)
      flags = { ...flags, deal: { inst: 1, addOn: 0, addApps: 0, sellOn: U.pick([0.1, 0.15, 0.2]) } };
    const deal = from ? flags.deal : null,
      cash = FM.Market.cashNow(fee, deal);
    if (from) {
      FM.Market.onSale(p, from, to, fee, deal);
      from.balance += cash;
      if (icon) {
        from.fanMood = Math.max(0, from.fanMood - 10);
        FM.News.add({
          type: 'club',
          title: `Fans furious as club icon ${W.name(p)} is sold`,
          body: `${U.plural(W.spell(p).apps, 'appearance')} for ${from.name}, and now he's gone to ${S.clubs[toId].name}. The supporters won't forget this one.`,
          pid: p.id,
          clubId: from.id,
        });
      }
      if (from.sim === 'full' || from.sim === 'light') from.budget += cash * FM.Finance.mix(from).sell; // selling leagues reinvest more
      from.bestSales = (from.bestSales || [])
        .concat([{ pid: p.id, name: W.name(p), fee, to: toId, year: S.year }])
        .sort((a, b) => b.fee - a.fee)
        .slice(0, 5);
      const sp = W.spell(p);
      if (sp) sp.to = S.year;
      S.seasonLog.net[from.id] = (S.seasonLog.net[from.id] || 0) + fee;
      if (W.isUser(from.id)) {
        S.user.stats.sold++;
        FM.Style.afterTransfer(from, p, fee, false);
      }
    }
    if (!from) T.trainingComp(p, to); // (a free signing of a young player: the club that trained him is paid)
    to.balance -= cash;
    to.budget = Math.max(0, to.budget - cash - (fee - cash) * 0.5);
    S.seasonLog.net[toId] = (S.seasonLog.net[toId] || 0) - fee;
    // a big step up (a club whose level is well above where he has been playing) is judged at the end of the season
    const oldRep = from ? from.rep : p.lastRep != null ? p.lastRep : null;
    if (oldRep != null && !flags.loan) {
      const gap = W.levelFor(to.rep) - W.levelFor(oldRep);
      if (gap >= 8) p.stepUp = { y: S.year, gap };
      else delete p.stepUp;
    }
    p.lastRep = to.rep;
    W.startSpell(p, toId);
    W.spell(p).signed = true;
    W.spell(p).fee = fee; // remembered on the career timeline (0 = free transfer)
    FM.Records.onTransfer(p, from && from.id, toId, fee);
    p.wage = wage || T.wageDemand(p, to);
    // (older players get shorter deals: a long one at a wage that fits a 29-year-old is a wage that outlives his ability)
    const age = W.age(p);
    p.contract =
      S.year +
      (W.hasTrait(p, 'Journeyman')
        ? U.randi(1, 2)
        : age >= 33
          ? U.randi(1, 2)
          : age >= 30
            ? U.randi(2, 3)
            : U.randi(3, 5));
    p.morale = Math.min(100, p.morale + 10);
    p.listed = false;
    p.wantsOut = false;
    delete p.freeSince;
    delete p.trial;
    T.settle(p);
    p.value = W.value(p);
    if (!W.isUser(toId)) FM.Contracts.aiDeal(p, to);
    if (W.isUser(toId)) {
      FM.Board.reactSigning(to, p, fee);
      FM.Style.afterTransfer(to, p, fee, true);
      S.user.knowledge[p.id] = 100;
      S.user.stats.bought++;
      S.user.shortlist = S.user.shortlist.filter((x) => x !== p.id);
    }
    if (W.isUser(from && from.id) && S.user.tactic.lineup)
      S.user.tactic.lineup = S.user.tactic.lineup.map((x) => (x === p.id ? null : x));
    const intl = !!from && from.nat !== to.nat;
    S.seasonLog.transfers.push({
      pid: p.id,
      name: W.name(p),
      nat: p.nat,
      from: from && from.id,
      to: toId,
      fee,
      inst: deal && deal.inst > 1 ? deal.inst : 0, // paid in this many instalments (fee is the total)
      intl,
      day: S.day,
      age: W.age(p),
    });
    FM.Stories.transfer(p, from, to, fee, {
      ...flags,
      intl,
      gem,
      stops: W.hasTrait(p, 'Journeyman') ? FM.Season.permClubs(p) : 0,
    });
    T.closeBids(p, to.name);
    if (W.isUser(toId) || (from && W.isUser(from.id))) FM.Market.reactions(p, from, to, fee, flags);
  };

  const nationOf = (clubId) => (clubId && FM.S.clubs[clubId] ? FM.S.clubs[clubId].nat : null);
  T.foreignCount = (c) => W.squad(c.id).filter((p) => p.nat !== c.nat).length;

  // AI market for one window day: squad upgrades (at home or abroad), marquee raids, veterans heading abroad.
  // Each day a batch of clubs looks at its weakest starting spot — an ageing starter judged on where he is
  // heading, a youngster on where he could get to — and buys someone clearly better, from a smaller club or,
  // at a premium, from a peer.
  // Players climb the pyramid as they improve and slide down it as they fade: the player who lost his place is
  // sold to a smaller club that needs him, and that fee funds the next deal. Leftover surplus goes at the summer trim.
  T.AI_SHOPPERS = 60;
  const STARTERS = { GK: 1, DEF: 4, MID: 3, ATT: 3 };
  const starterLevel = (sq, g) =>
    sq
      .filter((p) => D.POS_GROUP[p.pos] === g && !p.loan)
      .map(T.outlook)
      .sort((a, b) => b - a)[STARTERS[g] - 1] ?? 0;
  T.offload = function (c, g, clubs) {
    const sq = W.squad(c.id);
    if (sq.length <= W.squadTarget(c) + 2) return;
    const out = sq
      .filter((p) => D.POS_GROUP[p.pos] === g && !p.loan && W.age(p) >= 22)
      .sort((a, b) => T.outlook(a) - T.outlook(b))[0];
    if (!out) return;
    const fee = U.roundMoney(T.askPrice(out) * 0.8);
    const b = clubs
      .filter(
        (x) =>
          x.id !== c.id &&
          x.rep < c.rep - 3 &&
          fee <= x.budget &&
          W.squad(x.id).length < W.squadTarget(x) + 5 &&
          out.ca >= starterLevel(W.squad(x.id), g) + 2,
      )
      // the best club below that wants him, a club at home before one abroad
      .sort((x, y) => y.rep + (y.nat === c.nat ? 12 : 0) - (x.rep + (x.nat === c.nat ? 12 : 0)))
      .find((x) => T.canRegister(x, out));
    if (b) T.execute(out, b.id, fee, T.wageDemand(out, b));
  };
  // A computer club whose wage bill has passed the board's own limit (FM.Finance.LIMIT.freeze of revenue) still fills a real gap
  // in its squad, but signs nobody else, and moves its dearest player outside the best eleven on: sold to a smaller club that
  // will take him, and otherwise listed
  T.stretched = (c) => FM.Finance.wageRatio(c) > FM.Finance.LIMIT.freeze;
  T.trimWages = function (c, clubs) {
    const sq = W.squad(c.id);
    if (sq.length <= W.squadTarget(c) - 2) return null;
    const starters = new Set();
    for (const g of Object.keys(STARTERS))
      sq.filter((p) => D.POS_GROUP[p.pos] === g && !p.loan)
        .sort((a, b) => T.outlook(b) - T.outlook(a))
        .slice(0, STARTERS[g])
        .forEach((p) => starters.add(p));
    const out = sq
      .filter((p) => !starters.has(p) && !p.loan && !p.service && W.age(p) >= 22)
      .sort((a, b) => b.wage - a.wage)[0];
    if (!out) return null;
    const fee = U.roundMoney(T.askPrice(out) * 0.6);
    const b = clubs
      .filter(
        (x) =>
          x.id !== c.id &&
          x.rep < c.rep &&
          fee <= x.budget &&
          W.squad(x.id).length < W.squadTarget(x) + 3 &&
          !T.stretched(x),
      )
      .sort((x, y) => y.rep + (y.nat === c.nat ? 12 : 0) - (x.rep + (x.nat === c.nat ? 12 : 0)))
      .find((x) => T.canRegister(x, out));
    if (b) T.execute(out, b.id, fee, T.wageDemand(out, b));
    else out.listed = true;
    return out;
  };
  T.outlook = (p) => {
    const a = W.age(p);
    return p.ca - Math.max(0, a - (p.pos === 'GK' ? 31 : 29)) * 3.5 + (a <= 21 ? Math.max(0, p.pa - p.ca) * 0.3 : 0);
  };
  const premium = (p, c) => (p.clubId && FM.S.clubs[p.clubId].rep >= c.rep - 2 ? 1.25 : 1); // prising a player from a rival costs more
  // Clubs don't sell to a direct domestic rival (same league, similar standing)
  const rivalSale = (p, c) => {
    const s = p.clubId && FM.S.clubs[p.clubId];
    return !!s && s.comp === c.comp && s.rep >= c.rep - 6;
  };
  // A club short of players (under its squad size, with a position below the tier's numbers) buys one for the
  // thinnest position while the window is open. Returns true if it signed someone. Free agents fill whatever is
  // still missing once the window has shut (Sea.freeAgents).
  // The AI market, indexed once per day: market players by position and by group, strongest first, and asking
  // prices cached (each shopper used to scan every player and price each one: most of a window day's time)
  const indexMarket = (market) => {
    const byPos = {},
      byGroup = {},
      ask = new Map();
    const sorted = market.slice().sort((a, b) => b.ca - a.ca);
    for (const p of sorted) {
      (byPos[p.pos] = byPos[p.pos] || []).push(p);
      (byGroup[D.POS_GROUP[p.pos]] = byGroup[D.POS_GROUP[p.pos]] || []).push(p);
    }
    const price = (p) => {
      let v = ask.get(p.id);
      if (v == null) ask.set(p.id, (v = T.askPrice(p)));
      return v;
    };
    return { byPos, byGroup, price };
  };
  T.OFFLOAD = 0.4; // how often a signing's displaced player is sold on to a smaller club straight away
  T.FREE_PULL = 4; // how much likelier a free agent is than a signing with a fee, all else equal
  // and a player from the club's own country: small clubs know and can afford their own market and almost never
  // look abroad, the biggest ones scout the world
  T.HOME_SCALE = 1; // a multiplier on the home pull below (a tuning knob for the developer sweeps)
  // (a league with many foreign players looks abroad more: the pull is raised to a power that falls as the league's foreign share
  // (S.natTarget) rises, so the squads keep the share they began with instead of filling up with countrymen)
  T.homePull = (c) => {
    const base = (c.rep >= 75 ? 16 : c.rep >= 62 ? 34 : 70) * T.HOME_SCALE,
      tgt = FM.S && FM.S.natTarget && c.comp ? FM.S.natTarget[c.comp] : null;
    return tgt == null ? base : Math.pow(base, 1 - U.clamp(tgt, 0, 0.8));
  };
  // What a club's identity makes it look for: a weight on each target from his age, potential, nationality and standing. A
  // youth club wants youngsters, a selling club young players it can sell on, a fan-owned club its own countrymen and not the
  // old, an oil-backed or giant club stars, a fallen giant experience for the rebuild.
  T.identityFit = function (c, p) {
    const age = W.age(p),
      room = p.pa - p.ca,
      lvl = W.levelFor(c.rep);
    switch (c.identity) {
      case 'youth':
        return age <= 22 ? 1.6 : age >= 28 ? 0.45 : 1;
      case 'selling':
        return age <= 24 && room >= 8 ? 1.8 : age >= 29 ? 0.4 : 1;
      case 'fan':
        return (p.nat === c.nat ? 1.5 : 0.8) * (age >= 31 ? 0.7 : 1);
      case 'oil':
        return p.ca >= lvl ? 1.5 : 0.8;
      case 'giant':
        return p.ca >= lvl - 2 ? 1.3 : 0.9;
      case 'fallen':
        return age >= 27 ? 1.35 : 1;
      default:
        return 1;
    }
  };
  // The corridors keep the league's mix alive: a club leans toward the nationalities its league's mix is rich in (a French winger for a
  // Belgian club, a Brazilian for a Portuguese one) and away from those it hardly draws, as a mild preference on every AI target.
  // His own countrymen are the home pull's business, not this one's.
  const affinityCache = { S: null, by: {} };
  T.natAffinity = (c, p) => {
    if (p.nat === c.nat || !c.comp) return 1;
    if (affinityCache.S !== FM.S) ((affinityCache.S = FM.S), (affinityCache.by = {}));
    let a = affinityCache.by[c.comp];
    if (a === undefined) {
      const mix = FM.D.NAT_MIX[c.comp];
      const foreign = mix ? Object.entries(mix).filter(([k]) => k !== c.nat) : [];
      a = affinityCache.by[c.comp] = foreign.length
        ? { mix, mean: foreign.reduce((t, [, v]) => t + v, 0) / foreign.length }
        : null;
    }
    if (!a || !(a.mean > 0)) return 1;
    return U.clamp(Math.pow((a.mix[p.nat] || a.mean * 0.1) / a.mean, 0.35), 0.5, 1.8);
  };
  // A club keeps to its league's mix of home and foreign players: the share of foreigners in each league as the world began
  // (S.natTarget, W.seedNatTargets) is what its squad drifts back to. Below it a foreign target is worth more and a countryman less;
  // above it the reverse. Without this the academies (mostly home-grown) and the home pull wear the foreign share down over the seasons.
  const shareCache = { S: null, ver: -1, by: {} };
  T.foreignShare = (c) => {
    if (shareCache.S !== FM.S || shareCache.ver !== W.rosterVer)
      Object.assign(shareCache, { S: FM.S, ver: W.rosterVer, by: {} });
    let v = shareCache.by[c.id];
    if (v === undefined) {
      const sq = W.squad(c.id).filter((q) => !q.team && !q.loan);
      v = shareCache.by[c.id] = sq.length ? sq.filter((q) => q.nat !== c.nat).length / sq.length : null;
    }
    return v;
  };
  T.natBalance = (c, p) => {
    const tgt = FM.S.natTarget && FM.S.natTarget[c.comp];
    if (tgt == null) return 1;
    const have = T.foreignShare(c);
    if (have == null) return 1;
    const gap = tgt - have; // positive: too few foreigners
    return U.clamp(1 + (p.nat === c.nat ? -gap : gap) * 14, 0.15, 5);
  };
  const identityBase = T.identityFit;
  T.identityFit = (c, p) => identityBase(c, p) * T.natAffinity(c, p) * T.natBalance(c, p);
  T.fillGap = function (c, sq, mkt) {
    if (sq.length >= W.squadTarget(c)) return false;
    const want = W.squadWant(c);
    const short = Object.keys(want)
      .map((pos) => ({ pos, gap: want[pos] - sq.filter((p) => p.pos === pos && !p.loan).length }))
      .filter((x) => x.gap > 0)
      .sort((a, b) => b.gap - a.gap)[0];
    if (!short) return false;
    const lvl = W.levelFor(c.rep),
      regOK = T.regCheck(c),
      urg = FM.Market.urgency(c, short.pos); // short-handed: pays over the odds
    const pool = [];
    for (const p of mkt.byPos[short.pos] || []) {
      if (p.ca > lvl + 4) continue;
      if (p.ca < lvl - 12) break; // strongest first: nobody further down is good enough
      if (!p.clubId) {
        // out of contract: no fee to pay, so a gap is often filled this way
        if (regOK(p) && !T.isSettled(p)) pool.push(p);
      } else if (
        p.clubId !== c.id &&
        !T.isSettled(p) &&
        FM.S.clubs[p.clubId].rep < c.rep + 3 &&
        !rivalSale(p, c) &&
        regOK(p) &&
        mkt.price(p) * premium(p, c) * urg <= c.budget
      )
        pool.push(p);
    }
    if (!pool.length) return false;
    // a quick fix is usually found close to home, and a free agent is a bargain
    const p = U.wpick(
      pool,
      (x) =>
        Math.pow(x.ca, 3) *
        (W.age(x) <= 25 ? 1.25 : W.age(x) >= 31 ? 0.6 : 1) *
        T.identityFit(c, x) *
        (!x.clubId ? T.FREE_PULL : nationOf(x.clubId) === c.nat ? T.homePull(c) : 1),
    );
    T.execute(p, c.id, U.roundMoney(T.askPrice(p) * premium(p, c) * urg), T.wageDemand(p, c));
    return true;
  };
  // Can club c register a player? A checker for many candidates: each league's rules (FM.Reg), or the world-wide
  // foreign limit (with a little slack: the limit is for the matchday squad)
  T.regCheck = function (c) {
    if (FM.Reg.real()) {
      const st = FM.Reg.status(c);
      return st ? (p) => FM.Reg.canSign(c, p, st).ok : (p) => FM.Reg.policy(c, p).ok;
    }
    const full = T.foreignCount(c) >= FM.S.rules.foreignLimit + 3;
    return (p) => FM.Reg.policy(c, p).ok && !(full && p.nat !== c.nat);
  };
  T.canRegister = (c, p) => T.regCheck(c)(p);
  // Squad planning by age: a starter past his best (31+, keepers 33+) with no heir in the squad is replaced now,
  // by someone of his level aged 27 or under, rather than once he has already declined. Returns true if it bought.
  T.SUCCESSION = { age: 31, gk: 33, heir: 27, min: 0, chance: 0.4 };
  T.succession = function (c, sq, mkt, full, regOK) {
    const K = T.SUCCESSION;
    for (const g of U.shuffle(Object.keys(STARTERS))) {
      const grp = sq.filter((p) => D.POS_GROUP[p.pos] === g && !p.loan).sort((a, b) => b.ca - a.ca);
      const starters = grp.slice(0, STARTERS[g]);
      const old = starters
        .filter((p) => W.age(p) >= (g === 'GK' ? K.gk : K.age))
        .sort((a, b) => W.age(b) - W.age(a))[0];
      if (!old) continue;
      if (grp.some((p) => p !== old && W.age(p) <= K.heir && p.ca >= old.ca - 4)) continue; // an heir is in place
      if (Math.random() > K.chance) continue;
      const pool = [];
      for (const p of mkt.byPos[old.pos] || []) {
        if (p.ca > old.ca + 6) continue;
        if (p.ca < old.ca - 2) break; // strongest first
        if (
          W.age(p) <= K.heir &&
          W.age(p) >= K.min &&
          p.clubId !== c.id &&
          !T.isSettled(p) &&
          (!p.clubId || FM.S.clubs[p.clubId].rep < c.rep + 3) &&
          !rivalSale(p, c) &&
          regOK(p) &&
          mkt.price(p) * premium(p, c) <= c.budget
        )
          pool.push(p);
      }
      if (!pool.length) continue;
      const p = U.wpick(
        pool,
        (x) =>
          Math.pow(x.ca, 3) *
          (W.age(x) <= 24 ? 1.25 : 1) *
          T.identityFit(c, x) *
          (nationOf(x.clubId) === c.nat ? T.homePull(c) / 2 : 1),
      );
      T.execute(p, c.id, U.roundMoney(T.askPrice(p) * premium(p, c)), T.wageDemand(p, c));
      T.offload(c, g, full);
      return true;
    }
    return false;
  };
  // In the window, good free agents don't stay unemployed: the best club at his level that has room signs him.
  // (Once it has shut, free agents only fill real squad gaps: Sea.freeAgents.)
  // A daily quota in whole deals: share = the part of the day being played (deadline day runs hour by hour)
  const quota = (q) => Math.floor(q) + (Math.random() < q % 1 ? 1 : 0);
  T.aiTopFreeAgents = function (share = 1) {
    const full = Object.values(FM.S.clubs).filter(
      (c) => (c.sim === 'full' || c.sim === 'light') && !W.isUserSide(c.id),
    );
    Object.values(FM.S.players)
      .filter((p) => !p.clubId && !p.retired && W.age(p) <= 33)
      .sort((a, b) => b.ca - a.ca)
      .slice(0, Math.max(1, Math.round((4 * full.length) / 110)))
      .forEach((p) => {
        const suitors = full
          .filter(
            (c) =>
              W.levelFor(c.rep) >= p.ca - 8 &&
              W.levelFor(c.rep) <= p.ca + 4 &&
              W.squad(c.id).length < 26 &&
              !T.stretched(c),
          )
          .sort((a, b) => b.rep - a.rep);
        const c = suitors.find((x) => T.canRegister(x, p));
        if (c && Math.random() < 0.6 * W.dayScale() * share) T.execute(p, c.id, 0, T.wageDemand(p, c));
      });
  };
  // A signing for the future: a young player (21 or under) with the potential to outgrow the club's level, at a
  // price the club can carry, from a smaller or similar club (most often at home)
  T.PROSPECT_CHANCE = 0.18;
  T.prospect = function (c, mkt, regOK, dd) {
    const S = FM.S,
      lvl = W.levelFor(c.rep),
      cands = [];
    for (const g of Object.keys(mkt.byGroup))
      for (const p of mkt.byGroup[g]) {
        if (W.age(p) > 21 || p.clubId === c.id || p.pa < lvl + 4 || p.ca < lvl - 14 || p.ca > lvl + 2) continue;
        if (p.clubId && S.clubs[p.clubId].rep >= c.rep) continue;
        if (T.isSettled(p) || rivalSale(p, c) || !regOK(p)) continue;
        const price = mkt.price(p) * premium(p, c) * (dd ? 1.1 : 1);
        if (price > c.budget * 0.4) continue;
        cands.push(p);
      }
    if (!cands.length) return false;
    const p = U.wpick(
      cands,
      (x) => Math.pow(x.pa - lvl + 2, 2) * (nationOf(x.clubId) === c.nat || !x.clubId ? T.homePull(c) / 3 : 1),
    );
    T.execute(p, c.id, U.roundMoney(T.askPrice(p) * premium(p, c) * (dd ? 1.1 : 1)), T.wageDemand(p, c));
    return true;
  };
  // Real transfer flows. Selling leagues (their best players leave for bigger leagues): a bonus on the score a giant
  // gives a player from there. Veteran leagues: where ageing stars go for a last big contract.
  T.SELLER_LEAGUES = { PT1: 4, NL1: 4, BE1: 4, AR1: 3, BR1: 3, FR1: 2, AT1: 2, CH1: 2, DK1: 2, RS1: 2, TR1: 1, SC1: 2 };
  T.VETERAN_LEAGUES = { US1: 4, JP1: 2, MX1: 2, AU1: 1.5, KR1: 1.5, TR1: 2, TH1: 1, GR1: 1.2 };
  T.BLOCKBUSTER = 0.3; // star moves between giants, per league-day tuned on 110 clubs
  T.MARQUEE = 1.8; // marquee raids per league-day tuned on 110 clubs (was 0.6, and always the single best player)
  // The end of a rumour (Stories.rumour): a week or three later the club signs the player, or the talks collapse. Quiet
  // when it is neither your club nor your player.
  T.sagas = function () {
    const S = FM.S,
      all = S.sagas || [];
    if (!all.length) return;
    // the middle of a saga that touches your club or your player: the bid, in the same thread as the rumour
    for (const x of all) {
      if (x.bid || x.y !== S.year || !x.mid || x.mid > S.day || x.due <= S.day) continue;
      x.bid = true;
      const p = S.players[x.pid],
        c = S.clubs[x.cid];
      if (!p || !c || p.retired || p.clubId === c.id || !(W.isUser(p.clubId || '') || W.isUser(c.id))) continue;
      const fee = U.roundMoney(T.askPrice(p) * premium(p, c) * U.rand(0.8, 1.05));
      FM.News.add({
        type: 'rumour',
        title: W.isUser(c.id)
          ? `Your enquiry for ${W.name(p)} goes in`
          : `${c.name} bid ${U.money(fee)} for ${W.name(p)}`,
        body: W.isUser(c.id)
          ? `${p.clubId ? S.clubs[p.clubId].name : 'His agent'} have the figure and are said to be thinking it over.`
          : `The offer is said to be below what you would want for him. The talks go on.`,
        pid: p.id,
        clubId: c.id,
      });
      // now and then a second club joins in for your player (it may win him in the end)
      if (W.isUser(p.clubId || '') && Math.random() < 0.3) {
        const rivals = Object.values(S.clubs).filter(
          (r) =>
            (r.sim === 'full' || r.sim === 'light') &&
            !W.isUserSide(r.id) &&
            r.id !== c.id &&
            r.id !== p.clubId &&
            Math.abs(r.rep - c.rep) <= 12 &&
            r.budget >= fee * 0.8,
        );
        const r = rivals.length && U.pick(rivals);
        if (r) {
          x.rival = r.id;
          FM.News.add({
            type: 'rumour',
            title: `${r.name} join the race for ${W.name(p)}`,
            body: `${c.name} are no longer the only club interested.`,
            pid: p.id,
            clubId: r.id,
          });
        }
      }
    }
    const due = all.filter((x) => x.y !== S.year || x.due <= S.day);
    if (!due.length) return;
    S.sagas = all.filter((x) => !due.includes(x));
    for (const x of due) {
      const p = S.players[x.pid];
      let c = S.clubs[x.cid];
      if (x.rival && S.clubs[x.rival] && Math.random() < 0.4) c = S.clubs[x.rival]; // the rival wins the race
      if (!p || p.retired || !c || p.clubId === c.id || p.loan || W.ownPlayer(p) || T.isSettled(p)) continue;
      const fee = U.roundMoney(T.askPrice(p) * premium(p, c)),
        sq = W.squad(c.id);
      if (
        Math.random() < 0.55 &&
        c.budget >= fee &&
        sq.length < W.squadTarget(c) + 3 &&
        T.regCheck(c)(p) &&
        (W.isUser(c.id) || !T.stretched(c))
      ) {
        T.execute(p, c.id, fee, T.wageDemand(p, c));
      } else if (W.isUser(p.clubId || '') || W.isUser(c.id))
        FM.News.add({
          type: 'rumour',
          title: !x.bid
            ? `${c.name} drop their interest in ${W.name(p)}`
            : W.isUser(c.id)
              ? `${p.clubId ? S.clubs[p.clubId].name : 'His agent'} turn down your enquiry for ${W.name(p)}`
              : `${c.name}'s bid for ${W.name(p)} is turned down`,
          body: !x.bid
            ? 'Talks have gone cold, and the club is said to have moved on.'
            : W.isUser(c.id)
              ? 'They will not talk at that figure, and the door is not quite shut.'
              : `The two clubs could not agree a fee, and ${c.name} are said to have moved on.`,
          pid: p.id,
          clubId: c.id,
        });
    }
  };
  T.aiWindow = function (share = 1) {
    const S = FM.S;
    T.sagas();
    const full = Object.values(S.clubs).filter((c) => (c.sim === 'full' || c.sim === 'light') && !W.isUserSide(c.id));
    const market = [];
    for (const id in S.players) {
      const p = S.players[id];
      if (p.retired || p.loan || W.ownPlayer(p) || p.pre || T.isSettled(p)) continue; // (a pre-contract is a promise to another club)
      const a = W.age(p);
      if (a >= 19 && (a <= (p.pos === 'GK' ? 31 : 29) || (!p.clubId && a <= (p.pos === 'GK' ? 34 : 32))))
        market.push(p); // (a free agent, a little older)
    }
    const k = W.dayScale() * (full.length / 110) * share; // per-day quotas tuned on 110 clubs and 22 league days
    const dd = FM.Market.isDeadline(); // deadline day: more clubs in the market, paying a premium
    const mkt = indexMarket(market);
    U.shuffle(full)
      .slice(0, quota(T.AI_SHOPPERS * k * (dd ? 1.6 : 1)))
      .forEach((c) => {
        const sq = W.squad(c.id);
        if (T.fillGap(c, sq, mkt)) return; // squad gaps come first, while the window is open
        if (T.stretched(c)) return void T.trimWages(c, full); // then nothing more until the wage bill is back in line
        if (sq.length >= W.squadTarget(c) + 5) return;
        const regOK = T.regCheck(c);
        if (T.succession(c, sq, mkt, full, regOK)) return; // then a successor for an ageing starter
        if (Math.random() < T.PROSPECT_CHANCE && T.prospect(c, mkt, regOK, dd)) return; // or one for the future
        const spots = Object.keys(STARTERS)
          .map((g) => ({ g, v: starterLevel(sq, g) }))
          .sort((a, b) => a.v - b.v);
        if (spots[0].v >= W.levelFor(c.rep) + 6 && Math.random() < 0.5) return; // strong everywhere: mostly stand pat
        // the weakest spot first; if nobody better is available there, the next one
        let pool = [];
        for (const spot of spots.slice(0, 2)) {
          pool = [];
          for (const p of mkt.byGroup[spot.g] || []) {
            if (p.ca < spot.v + 3) break; // strongest first: nobody further down would improve the side
            if (
              p.clubId !== c.id &&
              !T.isSettled(p) &&
              (!p.clubId || S.clubs[p.clubId].rep < c.rep + (p.contract <= S.year || p.wantsOut ? 10 : 3)) &&
              !rivalSale(p, c) &&
              regOK(p) &&
              mkt.price(p) * premium(p, c) * (dd ? 1.1 : 1) <= c.budget &&
              FM.Season.noticed(p, c) // their scouts have seen him (hidden gems are found late)
            )
              pool.push(p);
          }
          if (pool.length) break;
        }
        if (!pool.length) return;
        // Clubs know their own league best (most deals are domestic); big clubs' networks reach abroad; younger
        // ones have resale value
        const p = U.wpick(
          pool,
          (x) =>
            Math.pow(x.ca, 3) *
            (W.age(x) <= 25 ? 1.25 : W.age(x) >= 31 ? 0.6 : 1) *
            T.identityFit(c, x) *
            (!x.clubId
              ? (T.FREE_PULL / 2) * (W.hasTrait(x, 'Journeyman') && c.rep < 65 ? 1.3 : 1)
              : nationOf(x.clubId) === c.nat
                ? T.homePull(c)
                : c.rep >= 70
                  ? 1.3
                  : 1),
        );
        if (Math.random() < 0.15) {
          FM.Stories.rumour(p, c);
          return;
        }
        T.execute(p, c.id, U.roundMoney(T.askPrice(p) * premium(p, c) * (dd ? 1.1 : 1)), T.wageDemand(p, c));
        if (Math.random() < T.OFFLOAD) T.offload(c, D.POS_GROUP[p.pos], full); // (the rest of the surplus is trimmed in the summer)
      });
    T.aiTopFreeAgents(share);

    // Marquee raids: a giant prises a star (28 or under) out of a smaller club, at home or abroad — never from a
    // direct rival. The best players are not simply the ones who move: the selling leagues (Portugal, the
    // Netherlands, Belgium, South America, France) and selling clubs lose theirs most often, and the young and
    // improving are the ones the giants want.
    for (let i = quota(T.MARQUEE * k); i > 0; i--) {
      const giants = full.filter((c) => c.rep >= 78 && c.budget > 1e7 && !T.stretched(c));
      const g = giants.length && U.pick(giants);
      if (!g) break;
      const cands = Object.values(S.players).filter(
        (p) =>
          p.clubId &&
          !p.loan &&
          !W.ownPlayer(p) &&
          !p.pre &&
          !T.isSettled(p) &&
          p.ca >= W.levelFor(g.rep) - 6 &&
          S.clubs[p.clubId].rep < g.rep - 5 &&
          !rivalSale(p, g) &&
          W.age(p) <= 28 &&
          T.askPrice(p) * 1.15 <= g.budget + Math.max(0, g.balance) * 0.4, // a star is worth dipping into reserves
      );
      if (!cands.length) continue;
      const score = (p) => {
        const sc = S.clubs[p.clubId];
        return (
          p.ca +
          (p.pa - p.ca) * 0.5 +
          (T.SELLER_LEAGUES[sc.comp] || 0) +
          (D.IDENTITY[sc.identity].sell < 1 ? 3 : 0) +
          (W.age(p) <= 24 ? 2 : 0) +
          (p.contract <= S.year + 1 ? 2 : 0)
        );
      };
      const top = cands.sort((a, b) => score(b) - score(a)).slice(0, 20);
      const best = score(top[0]);
      const star = U.wpick(top, (p) => Math.exp((score(p) - best) / 3));
      if (T.canRegister(g, star))
        T.execute(star, g.id, U.roundMoney(T.askPrice(star) * 1.15), T.wageDemand(star, g), { marquee: true });
    }

    // Blockbusters: one of the very best (ability 80+, 31 or under) moves on, between giants or from one giant to
    // another that can pay for him: usually when his deal is running down, he wants out or the seller is a selling
    // club, now and then simply because the money is there. A few a season, as in the real summer window.
    for (let i = quota(T.BLOCKBUSTER * k); i > 0; i--) {
      const stars = Object.values(S.players).filter((p) => {
        if (!p.clubId || p.loan || p.ca < 80 || W.age(p) > 31 || W.ownPlayer(p) || p.pre || T.isSettled(p))
          return false;
        const sc = S.clubs[p.clubId];
        if (sc.sim === 'minimal' || W.isUserSide(sc.id)) return false;
        return p.contract <= S.year + 1 || p.wantsOut || D.IDENTITY[sc.identity].sell < 1 || Math.random() < 0.15;
      });
      if (!stars.length) break;
      const star = U.pick(stars),
        from = S.clubs[star.clubId],
        price = U.roundMoney(T.askPrice(star) * 1.1);
      const buyers = full.filter(
        (c) =>
          c.id !== from.id &&
          c.rep >= 75 &&
          c.rep >= from.rep &&
          W.levelFor(c.rep) <= star.ca + 4 && // he would start for them
          !rivalSale(star, c) &&
          price <= c.budget + Math.max(0, c.balance) * 0.6 &&
          !T.stretched(c) &&
          T.canRegister(c, star),
      );
      if (!buyers.length) continue;
      const to = U.wpick(buyers, (c) => Math.pow(c.rep, 3));
      T.execute(star, to.id, price, T.wageDemand(star, to), { marquee: true });
    }

    // Veterans head abroad for one last adventure or a big pay day: to the leagues that pay the most for a famous
    // name late in his career (MLS above all), or to a smaller club that wants the experience
    if (Math.random() < 0.5 * k) {
      const vets = Object.values(S.players).filter(
        (p) =>
          p.clubId &&
          !p.loan &&
          !W.ownPlayer(p) &&
          S.clubs[p.clubId].sim === 'full' &&
          W.age(p) >= 30 &&
          p.season.apps < Math.max(3, FM.Season.gamesPlayed(p.clubId) * 0.4),
      );
      const v = vets.length && U.pick(vets);
      if (v) {
        const dests = Object.values(S.clubs).filter(
          (c) =>
            c.id !== v.clubId &&
            !c.dissolved &&
            c.nat !== nationOf(v.clubId) &&
            (c.sim === 'minimal' || c.rep < S.clubs[v.clubId].rep - 5) &&
            !W.isUserSide(c.id),
        );
        const d = dests.length && U.wpick(dests, (c) => (T.VETERAN_LEAGUES[c.comp] || 0.5) * (1 + c.rep / 50));
        if (d && T.canRegister(d, v))
          T.execute(v, d.id, U.roundMoney(v.value * 0.6), Math.round(v.wage * (d.sim === 'minimal' ? 1.4 : 1)), {
            veteran: true,
          });
      }
    }

    // Gulf money: an Oil-Backed club in the Saudi Pro League buys a famous name in his late twenties or thirties, paying
    // well over the going rate in fee and wages. The league's rule on foreign places still decides if he can be registered,
    // and the clubs he leaves in Europe and South America feel it. One or two a window.
    if (Math.random() < 0.55 * k) {
      const gulf = full.filter((c) => c.identity === 'oil' && c.comp === 'SA1' && !W.isUserSide(c.id));
      const stars = gulf.length
        ? Object.values(S.players).filter((p) => {
            if (!p.clubId || p.loan || p.ca < 76 || W.age(p) < 27 || W.age(p) > 35 || W.ownPlayer(p) || p.pre)
              return false;
            const sc = S.clubs[p.clubId];
            return sc.sim === 'full' && sc.comp !== 'SA1' && !W.isUserSide(sc.id) && !T.isSettled(p);
          })
        : [];
      if (stars.length) {
        const star = U.wpick(stars, (p) => Math.exp((p.ca - 76) / 6)),
          price = U.roundMoney(T.askPrice(star) * 1.3);
        const buyers = gulf.filter((c) => price <= c.budget + Math.max(0, c.balance) * 0.5 && T.canRegister(c, star));
        if (buyers.length) {
          const to = U.wpick(buyers, (c) => c.rep),
            from = S.clubs[star.clubId];
          T.execute(star, to.id, price, Math.round(T.wageDemand(star, to) * 2), { marquee: true, gulf: true });
          FM.News.add({
            type: 'transfer',
            title: `Gulf money: ${W.short(star)} to ${to.name}`,
            body: `${to.name}'s owners pay ${U.money(price)} and a wage far above the European market for ${W.name(star)} (${from.name}), at ${W.age(star)}. ${from.name} lose a ${star.ca}-rated player; the Saudi Pro League's foreign places are filling with famous names.`,
            clubId: to.id,
          });
        }
      }
    }

    T.aiProspects(full, share, true); // wonderkids and key prospects: minutes or a loan
    T.aiLoans(full, share);
    if (FM.Season.baseRound() >= 10) T.winterExits(full, share);
  };

  // Loans: clubs send players who aren't getting games to clubs where they will. Young ones (22 and under, with
  // room to grow) go to develop; some fringe seniors go to stay sharp or off the wage bill. The borrower must
  // be a smaller club where he'd start or rotate, and the parent keeps enough bodies in his position.
  T.LOANS_PER_DAY = 40;
  // A 23 to 27-year-old with a Late Bloomer's growth still to come, or a hidden gem, who is not getting games: worth a loan
  T.lateLoan = (p, a) =>
    a >= 23 && a <= 27 && p.pa - p.ca >= 4 && (W.hasTrait(p, 'Late Bloomer') || FM.Season.isGem(p));
  T.aiLoans = function (full, share = 1) {
    const levels = new Map(); // club|group → starter level (a loan changes only the borrowing club's)
    const sizes = new Map(); // club → squad size (a loan changes only the two clubs it joins)
    const sizeOf = (c) => {
      if (!sizes.has(c.id)) sizes.set(c.id, W.squad(c.id).length);
      return sizes.get(c.id);
    };
    const levelOf = (c, g) => {
      const key = c.id + '|' + g;
      if (!levels.has(key)) levels.set(key, starterLevel(W.squad(c.id), g));
      return levels.get(key);
    };
    const S = FM.S,
      played = Math.max(2, FM.Season.baseRound() * 0.35 * 1.7); // ~games played by a typical club
    const pool = Object.values(S.players).filter((p) => {
      if (!p.clubId || p.loan || p.inj || W.ownPlayer(p) || p.contract <= S.year || p.season.apps > played)
        return false;
      const c = S.clubs[p.clubId],
        a = W.age(p);
      if (c.sim === 'minimal' || a < 18 || a > 29) return false;
      if (T.lateLoan(p, a)) return true; // a late bloomer or a find who is not playing
      return a <= 22 ? p.pa - p.ca >= 5 && p.ca >= W.levelFor(c.rep) - 30 : p.ca < W.levelFor(c.rep) - 4;
    });
    const n = quota(T.LOANS_PER_DAY * W.dayScale() * (full.length / 110) * share);
    for (let i = 0; i < n && pool.length; i++) {
      // late bloomers and finds who are not playing are looked at first, now and then (a sharper eye than the usual draw)
      const late = Math.random() < 0.4 ? pool.filter((p) => T.lateLoan(p, W.age(p))) : [];
      const k = pool.splice(
          pool.indexOf(late.length ? U.pick(late) : pool[Math.floor(Math.random() * pool.length)]),
          1,
        )[0],
        parent = S.clubs[k.clubId],
        g = D.POS_GROUP[k.pos];
      if (W.age(k) > 22 && !T.lateLoan(k, W.age(k)) && Math.random() < 0.5) continue; // much senior surplus stays put
      const home = W.squad(parent.id).filter((p) => !p.loan);
      if (
        home.length <= W.squadTarget(parent) - 1 ||
        home.filter((p) => D.POS_GROUP[p.pos] === g).length <= (g === 'GK' ? 3 : STARTERS[g] + 1)
      )
        continue;
      const dests = full
        .filter(
          (c) =>
            c.id !== parent.id &&
            FM.Youth.owner(c.id) !== parent.id && // its own B team is a move within the club, not a loan
            c.rep < parent.rep - 3 &&
            k.ca <= W.levelFor(c.rep) + 12 &&
            sizeOf(c) < W.squadTarget(c) + 3 &&
            k.ca >= levelOf(c, g) + 1,
        )
        .sort((a, b) => b.rep - a.rep);
      const ok = dests.slice(0, 8).filter((x) => T.canRegister(x, k)); // clubs that could register him
      const d = ok[Math.floor(Math.random() * Math.min(3, ok.length))];
      if (d) {
        T.loan(k, d.id, W.age(k) <= 22 ? U.pick([0.5, 0.75, 1]) : U.pick([0.75, 1]), 0);
        // a player the parent can spare for good may go with an option to buy
        if (!W.isUserSide(d.id) && k.ca < W.levelFor(parent.rep) - 2) {
          const buy = T.optionToBuy(k, d);
          if (buy) k.loan.buy = buy;
        }
        levels.delete(d.id + '|' + g);
        levels.delete(parent.id + '|' + g);
        sizes.delete(d.id);
        sizes.delete(parent.id);
      }
    }
  };

  // A new world starts as football is: clubs in the lower divisions have players on loan from the better clubs of their country (two or
  // three a club in the second and third divisions, now and then in the fourth), mostly young players who would not play at home.
  T.seedLoans = function () {
    const S = FM.S;
    const fresh = !S.seasonLog;
    if (fresh) S.seasonLog = { upsets: [], transfers: [], net: {}, spend: {} };
    const byNat = {};
    for (const c of Object.values(S.clubs)) {
      const comp = S.comps[c.comp];
      if (!comp || comp.type !== 'league' || c.sim === 'nation' || c.sim === 'minimal' || c.parent || W.army(c))
        continue;
      (byNat[c.nat] = byNat[c.nat] || []).push({ c, tier: comp.tier || 1 });
    }
    let made = 0;
    for (const list of Object.values(byNat)) {
      const bottom = Math.max(...list.map((x) => x.tier));
      if (bottom < 2) continue;
      for (const b of U.shuffle(list.filter((x) => x.tier >= 2))) {
        const want = b.tier <= 3 ? U.randi(1, 3) + (b.tier === 3 && Math.random() < 0.4 ? 1 : 0) : U.randi(0, 2);
        const level = W.levelFor(b.c.rep);
        for (let k = 0; k < want; k++) {
          if (W.squad(b.c.id).length >= W.squadTarget(b.c) + 3) break;
          const lenders = list.filter((x) => x.tier < b.tier && x.c.rep > b.c.rep + 2);
          if (!lenders.length) break;
          let done = false;
          for (let tries = 0; tries < 30 && !done; tries++) {
            const from = U.wpick(lenders, (x) => x.c.rep + (x.tier === b.tier - 1 ? 10 : 0)).c;
            const home = W.squad(from.id).filter((p) => !p.loan);
            const prospects = home.filter((p) => {
              const a = W.age(p),
                g = D.POS_GROUP[p.pos];
              if (a < 18 || a > 24 || p.contract <= S.year) return false;
              if (p.ca < level - 7 || p.ca > level + 9) return false;
              if (a <= 21 ? p.pa - p.ca < 3 : Math.random() < 0.6) return false;
              // the parent keeps enough in his position, and he is not one of its starters
              const same = home.filter((q) => !q.team && D.POS_GROUP[q.pos] === g);
              const rank = same.filter((q) => q.ca > p.ca).length;
              return same.length > STARTERS[g] + 1 && rank >= STARTERS[g] && (g !== 'GK' || Math.random() < 0.3);
            });
            const p = prospects.length ? U.pick(prospects) : null;
            if (!p || !T.canRegister(b.c, p)) continue;
            T.loan(p, b.c.id, U.pick([0.5, 0.75, 1]), 0);
            made++;
            done = true;
          }
          if (!done) break;
        }
      }
    }
    S.seasonLog.transfers.length = 0; // (the loans were there before the season began: they are not its transfers)
    if (fresh) delete S.seasonLog;
    return made;
  };

  // Wonderkids and key prospects at the AI clubs: a young player with a future who is not playing is either given minutes (a boost in
  // picking the team: p.minutesPlan) when he is close to the first eleven, or sent on loan to a club where he would play, as the best
  // clubs do with theirs. Run each week of the season and in the transfer windows.
  T.aiProspects = function (full, share = 1, windowOpen = false) {
    const S = FM.S;
    const levels = new Map();
    const levelOf = (c, g) => {
      const key = c.id + '|' + g;
      if (!levels.has(key)) levels.set(key, starterLevel(W.squad(c.id), g));
      return levels.get(key);
    };
    // (every prospect used to look through every club of the world, working out each one's squad again each time)
    const everyClub = Object.values(S.clubs).filter((c) => !c.dissolved);
    const squads = new Map();
    let squadsVer = -1;
    const squadOf = (d) => {
      if (squadsVer !== W.rosterVer) {
        squads.clear();
        squadsVer = W.rosterVer;
      }
      let sq = squads.get(d.id);
      if (!sq) squads.set(d.id, (sq = W.squad(d.id)));
      return sq;
    };
    let loans = 0;
    for (const c of full) {
      if (W.isUserSide(c.id) || W.army(c) || c.sim === 'minimal') continue;
      const games = FM.Season.gamesPlayed(c.id),
        level = W.levelFor(c.rep);
      const sq = W.squad(c.id).filter((p) => !p.loan);
      for (const p of sq) {
        const a = W.age(p);
        if (a > 21 || p.inj) {
          if (p.minutesPlan) p.minutesPlan = false;
          continue;
        }
        const key = p.pa >= level + 6 || (p.pa >= 78 && a <= 20); // a prospect the club has plans for
        if (!key) {
          if (p.minutesPlan) p.minutesPlan = false;
          continue;
        }
        const g = D.POS_GROUP[p.pos],
          start = levelOf(c, g),
          share0 = games >= 5 ? p.season.apps / games : 1;
        const close = T.outlook(p) >= start - 6; // close to the first eleven
        if (close) {
          // minutes: picked ahead of a slightly better player until he has played his share
          p.minutesPlan = share0 < 0.5;
          continue;
        }
        p.minutesPlan = false;
        if (!windowOpen || p.contract <= S.year || (games >= 5 && share0 >= 0.3) || p.devLoan === S.year) continue;
        // too far from the team to play: out on loan to a club where he would
        const home = sq.filter((q) => !q.team);
        if (
          home.length <= W.squadTarget(c) - 2 ||
          home.filter((q) => D.POS_GROUP[q.pos] === g).length <= STARTERS[g] + 1
        )
          continue;
        const dests = everyClub
          .filter(
            (d) =>
              (d.sim === 'full' || d.sim === 'light') &&
              d.id !== c.id &&
              FM.Youth.owner(d.id) !== c.id &&
              d.rep < c.rep - 2 &&
              squadOf(d).length < W.squadTarget(d) + 3 &&
              p.ca >= levelOf(d, g) - 1 &&
              p.ca <= W.levelFor(d.rep) + 12,
          )
          .sort((x, y) => (x.nat === c.nat ? 0 : 1) - (y.nat === c.nat ? 0 : 1) || y.rep - x.rep);
        const ok = dests.slice(0, 8).filter((d) => T.canRegister(d, p));
        const d = ok[Math.floor(Math.random() * Math.min(3, ok.length))];
        if (d) {
          T.loan(p, d.id, U.pick([0.5, 0.75, 1]), 0);
          p.devLoan = S.year;
          levels.delete(d.id + '|' + g);
          loans++;
        }
      }
    }
    return loans;
  };
  // Winter exits: a few clubs with a bloated squad agree to cancel the contract of a veteran who isn't playing
  T.winterExits = function (full, share = 1) {
    const S = FM.S,
      played = Math.max(2, FM.Season.baseRound() * 0.25 * 1.7);
    for (const c of U.shuffle(full.slice()).slice(
      0,
      quota(Math.max(1, 4 * W.dayScale() * (full.length / 110)) * share),
    )) {
      const sq = W.squad(c.id);
      if (sq.length <= W.squadTarget(c) + 2) continue;
      const p = sq
        .filter((x) => !x.loan && W.age(x) >= 28 && x.season.apps <= played && x.pos !== 'GK')
        .sort((a, b) => T.outlook(a) - T.outlook(b))[0];
      if (!p || Math.random() < 0.5) continue;
      W.spell(p).to = S.year;
      p.clubId = null;
      p.team = undefined; // a free agent is in no youth side
      p.listed = false;
      p.freeSince = FM.Season.dayIndex();
    }
  };

  T.aiBidsForUser = function () {
    const S = FM.S,
      uc = W.userClub();
    const sq = W.squad(uc.id).filter((p) => !p.loan && (p.listed || !T.isSettled(p)));
    const listed = sq.filter((p) => p.listed);
    if (!listed.length && Math.random() > 0.3) return;
    const target = listed.length
      ? U.pick(listed)
      : U.wpick(sq, (p) => Math.pow(p.value, 1.2) * (p.form.length ? U.avg(p.form) / 6.5 : 1));
    if (!target) return;
    const bidders = Object.values(S.clubs).filter(
      (c) =>
        (c.sim === 'full' || c.sim === 'light') &&
        !W.isUserSide(c.id) &&
        c.rep >= uc.rep - (target.listed ? 20 : 4) &&
        FM.Reg.policy(c, target).ok &&
        c.budget >= target.value * 0.8,
    );
    if (!bidders.length) return;
    const b = U.pick(bidders);
    if (S.news.some((n) => n.type === 'bid' && n.data.pid === target.id && n.data.status === 'open')) return;
    T.makeBid(target, b);
  };
  // A club's bid for one of your players, put in your inbox
  T.makeBid = function (target, b) {
    // A club short at his position (or buying on deadline day) bids higher and has more room to go up
    const urg = FM.Market.urgency(b, target.pos);
    // a good sporting director gets more out of the clubs bidding for your players
    let fee = U.roundMoney(
      target.value * U.rand(target.listed ? 0.75 : 0.9, 1.35) * urg * FM.Staff.impact('director').sell,
    );
    const r = Math.random(),
      deal = r < 0.25 ? { inst: U.pick([2, 3]) } : r < 0.4 ? { addOn: U.roundMoney(fee * 0.15), addApps: 20 } : null;
    if (deal && deal.inst) fee = U.roundMoney(fee * (deal.inst === 3 ? 1.1 : 1.06)); // paying later costs them more
    const max = U.roundMoney(fee * U.rand(1, 1.3) * (urg > 1 ? 1.1 : 1)); // as far as they'd go
    W.addInterest(target, 2);
    FM.News.add({
      type: 'bid',
      title: `${b.name} bid ${U.money(fee)} for ${W.name(target)}`,
      body: `${W.name(target)} is valued at ${U.money(target.value)}.${urg > 1.05 ? ` They're short at ${D.POS_NAME[target.pos].toLowerCase()} and keen to get it done.` : ''} ${W.hasTrait(target, 'Loyal') ? 'He has said he is happy here.' : target.hid.amb >= 14 ? 'He is known to be ambitious — rejecting could unsettle him.' : ''}`,
      pid: target.id,
      clubId: b.id,
      data: { pid: target.id, from: b.id, fee, status: 'open', max, deal, rounds: 0 },
    });
  };
  // Offer a transfer-listed player to clubs: up to three that could afford him respond with bids at once (instead of
  // waiting for them to come in over the days), then he is left alone for a few days
  T.offerToClubs = function (p) {
    const S = FM.S,
      uc = W.userClub();
    if (!p || !W.ownPlayer(p) || p.loan) return { ok: false, msg: 'He cannot be offered to clubs.' };
    if (!p.listed) return { ok: false, msg: 'Put him on the transfer list first.' };
    if (!FM.Season.windowOpen())
      return { ok: false, msg: 'The transfer window is closed: offers can only be made while it is open.' };
    if (p.shopYear === S.year && S.day - p.shopDay < 3)
      return { ok: false, msg: `You have only just offered ${W.short(p)} around: give the clubs a few days.` };
    const open = new Set(
      S.news.filter((n) => n.type === 'bid' && n.data.pid === p.id && n.data.status === 'open').map((n) => n.data.from),
    );
    const bidders = U.shuffle(
      Object.values(S.clubs).filter(
        (c) =>
          (c.sim === 'full' || c.sim === 'light') &&
          !W.isUserSide(c.id) &&
          !open.has(c.id) &&
          c.rep >= uc.rep - 20 &&
          FM.Reg.policy(c, p).ok &&
          c.budget >= p.value * 0.8,
      ),
    ).slice(0, 3);
    p.shopYear = S.year;
    p.shopDay = S.day;
    if (!bidders.length)
      return { ok: false, msg: `No club can afford ${W.short(p)} at his value right now. Try again in a few days.` };
    bidders.forEach((b) => T.makeBid(p, b));
    return {
      ok: true,
      n: bidders.length,
      msg: `${W.short(p)} has been offered around: ${bidders.length} club${bidders.length === 1 ? ' has' : 's have'} bid. See your inbox.`,
    };
  };

  T.respondBid = function (n, accept) {
    const S = FM.S,
      p = S.players[n.data.pid];
    if (n.data.status !== 'open') return 'Already resolved.';
    if (!p || !W.ownPlayer(p)) {
      n.data.status = 'void';
      return 'The player is no longer at the club.';
    }
    if (!FM.Season.windowOpen()) {
      n.data.status = 'expired';
      return 'The window has closed — the bid lapsed.';
    }
    if (accept) return T.completeBid(n, p);
    n.data.status = 'rejected';
    if (n.data.loan) return 'Loan offer turned down.';
    if (FM.People.onBidRejected(p, n.data.fee))
      return `Bid rejected. ${W.name(p)} feels betrayed — you promised to let him go for the right offer.`;
    if (!W.hasTrait(p, 'Loyal') && p.hid.amb >= 13 && !T.isSettled(p)) {
      p.morale = Math.max(0, p.morale - 15);
      return `Bid rejected. ${W.name(p)} is unhappy — he wanted the move.`;
    }
    return 'Bid rejected. The player accepts the decision.';
  };
  // You've agreed to sell: the player can still turn the move down (registration is the buyer's to sort out by its
  // deadline)
  T.completeBid = function (n, p) {
    const S = FM.S,
      buyer = S.clubs[n.data.from];
    if (n.data.loan) {
      // (the borrower has until its registration deadline to make room; the deal stands)
      n.data.status = 'accepted';
      T.loan(p, buyer.id, n.data.loan.share, n.data.loan.fee || 0);
      if (n.data.loan.buy) p.loan.buy = n.data.loan.buy;
      if (n.data.loan.starts) p.loan.promised = true;
      // a guaranteed-minutes clause (written in when you accept with it): if he plays too little the loan can be ended at once
      if (n.data.loan.clause) p.loan.clause = { share: T.CLAUSE_SHARE };
      const extra = [
        n.data.loan.fee ? `loan fee ${U.money(n.data.loan.fee)}` : '',
        n.data.loan.buy ? `option to buy: ${U.money(n.data.loan.buy)}` : '',
      ].filter(Boolean);
      return `${W.name(p)} joins ${buyer.name} on loan${extra.length ? ` (${extra.join(', ')})` : ''}.`;
    }
    const why = FM.Market.moveStance(p, buyer).why;
    if (FM.Market.refusesMove(p, buyer)) {
      n.data.status = 'refused';
      return `${W.name(p)} turns down the move to ${buyer.name}: ${why}.`;
    }
    n.data.status = 'accepted';
    T.execute(p, buyer.id, n.data.fee, null, { deal: n.data.deal });
    // (what part of the fee goes to the transfer budget: the rule of the club's way of working, said so the budget's rise is explained)
    const uc = W.userClub(),
      share = uc ? Math.round(FM.Finance.mix(uc).sell * 100) : 0;
    return `${W.name(p)} has joined ${buyer.name} for ${FM.Market.describeDeal(n.data.fee, n.data.deal)}.${share ? ` ${share}% of what is paid now goes to your transfer budget; the rest stays in the club's accounts.` : ''}`;
  };
  // Negotiate a bid for your player in full: your fee and how it's paid (instalments, add-on, a sell-on clause for
  // you). The bidder accepts anything that costs them no more than their limit; above it they come back part of
  // the way (three times at most), and a demand far beyond it twice and they walk away.
  T.negotiateBid = function (n, fee, deal) {
    const S = FM.S,
      d = n.data,
      p = S.players[d.pid],
      buyer = S.clubs[d.from],
      M = FM.Market;
    if (d.status !== 'open') return { msg: 'Already resolved.' };
    if (!p || !W.ownPlayer(p)) {
      d.status = 'void';
      return { msg: 'The player is no longer at the club.' };
    }
    if (!FM.Season.windowOpen()) {
      d.status = 'expired';
      return { msg: 'The window has closed — the bid lapsed.' };
    }
    const cost = M.dealValue(p, fee, deal),
      max = d.max || d.fee,
      now = M.dealValue(p, d.fee, d.deal);
    if (cost <= max * 1.005) {
      d.fee = fee;
      d.deal = deal;
      return { done: true, msg: `${buyer.name} agree to ${M.describeDeal(fee, deal)}. ` + T.completeBid(n, p) };
    }
    if (cost > max * 1.6) {
      d.angry = (d.angry || 0) + 1;
      if (d.angry >= 2) {
        d.status = 'withdrawn';
        return { msg: `${buyer.name} find your demands insulting and pull out.` };
      }
      return { msg: `${buyer.name} won't even discuss that. Their offer stands at ${M.describeDeal(d.fee, d.deal)}.` };
    }
    d.rounds = (d.rounds || 0) + 1;
    if (d.rounds > 3) {
      d.status = 'withdrawn';
      return { msg: `${buyer.name} have gone as far as they will and walk away.` };
    }
    const target = Math.min(max, now + (cost - now) * U.rand(0.4, 0.7));
    d.fee = M.feeFor(p, target, deal);
    d.deal = deal;
    n.title = `${buyer.name} improve their offer for ${W.name(p)}`;
    n.read = false;
    return {
      counter: d.fee,
      msg: `${buyer.name} come back with ${M.describeDeal(d.fee, deal)}${d.rounds >= 3 ? ' — their final offer' : ''}.`,
    };
  };
  // Ask the bidding club for more (mult × their bid). Up to what they'd pay, they agree; beyond it they raise their
  // bid part of the way, twice at most, or walk away
  // Asking for better loan terms: more of his wages, a loan fee, or no option to buy. The borrower has a little room
  // (more if they see him as a starter). Within it they agree; above it they move part of the way once, and that is
  // final; far above it they refuse, and pull out the second time.
  T.negotiateLoan = function (n, ask) {
    const S = FM.S,
      d = n.data,
      l = d.loan,
      p = S.players[d.pid],
      buyer = S.clubs[d.from];
    if (d.status !== 'open' || !l) return { msg: 'Already resolved.' };
    if (!p || !W.ownPlayer(p)) {
      d.status = 'void';
      return { msg: 'The player is no longer at the club.' };
    }
    if (!FM.Season.windowOpen()) {
      d.status = 'expired';
      return { msg: 'The window has closed — the offer lapsed.' };
    }
    const fee = l.fee || 0,
      year = p.wage * 52,
      drop = !!(ask.drop && l.buy),
      cost = Math.max(0, ask.share - l.share) * year + Math.max(0, ask.fee - fee) + (drop ? p.value * 0.03 : 0),
      room = year * (l.starts ? 0.25 : 0.15) + p.value * (l.starts ? 0.03 : 0.01);
    const terms = () =>
      `${Math.round(l.share * 100)}% of his wages${l.fee ? `, a ${U.money(l.fee)} loan fee` : ''}${l.buy ? `, option to buy for ${U.money(l.buy)}` : ''}`;
    const agree = (share, f, noBuy) => {
      l.share = share;
      l.fee = f;
      if (noBuy) l.buy = 0;
      if (ask.clause && l.starts) l.clause = true;
      const said = `${buyer.name} agree: ${terms()}. `;
      return { done: true, msg: said + T.completeBid(n, p) };
    };
    const affords = ask.fee <= Math.max(fee, buyer.budget || 0);
    const within = ask.share <= l.share + 1e-9 && ask.fee <= fee && !drop;
    if (within || (!l.final && affords && cost <= room)) return agree(ask.share, ask.fee, drop);
    if (l.final) {
      d.status = 'withdrawn';
      return { msg: `${buyer.name} had made their last offer and pull out.` };
    }
    if (cost > room * 2.5) {
      d.angry = (d.angry || 0) + 1;
      if (d.angry >= 2) {
        d.status = 'withdrawn';
        return { msg: `${buyer.name} find your terms out of reach and pull out.` };
      }
      return { msg: `${buyer.name} won't discuss that. Their offer stands: ${terms()}.` };
    }
    const part = affords ? (room * 0.8) / cost : 0;
    if (part) {
      l.share = Math.max(l.share, Math.floor((l.share + Math.max(0, ask.share - l.share) * part) * 20 + 1e-9) / 20);
      if (ask.fee > fee) l.fee = U.roundMoney(fee + (ask.fee - fee) * part);
    }
    l.final = true;
    n.body = `Their final terms: ${terms()}.`;
    n.read = false;
    return { msg: `${buyer.name} come back with ${terms()} — their final offer.` };
  };
  T.counterBid = function (n, mult) {
    const S = FM.S,
      d = n.data,
      p = S.players[d.pid],
      buyer = S.clubs[d.from];
    if (d.status !== 'open') return 'Already resolved.';
    if (!p || !W.ownPlayer(p)) {
      d.status = 'void';
      return 'The player is no longer at the club.';
    }
    if (!FM.Season.windowOpen()) {
      d.status = 'expired';
      return 'The window has closed — the bid lapsed.';
    }
    if (d.loan) return 'Loan offers are accepted or turned down.';
    const ask = U.roundMoney(d.fee * mult);
    if (ask <= (d.max || d.fee)) {
      d.fee = ask;
      return `${buyer.name} agree to ${U.money(ask)}. ` + T.completeBid(n, p);
    }
    d.rounds = (d.rounds || 0) + 1;
    if (d.rounds > 2 || Math.random() < 0.25) {
      d.status = 'withdrawn';
      return `${buyer.name} won't go that high and pull out.`;
    }
    d.fee = U.roundMoney(d.fee + ((d.max || d.fee) - d.fee) * U.rand(0.4, 0.7));
    n.title = `${buyer.name} raise their bid to ${U.money(d.fee)} for ${W.name(p)}`;
    n.read = false;
    return `${buyer.name} won't pay ${U.money(ask)}, but they've raised their bid to ${U.money(d.fee)}.`;
  };
})();
