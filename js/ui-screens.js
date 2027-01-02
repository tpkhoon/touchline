// Main tab screens + player card + tactics + scouting + league + club.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W,
    UI = FM.UI,
    C = UI.C;
  const esc = U.esc;
  const S = () => FM.S;
  const club = () => W.userClub();
  // Out of work there is no club: views fall back to the first league, and ids to null
  const myComp = () => (club() ? club().comp : W.leagues()[0].id);
  const NOCLUB = { colors: ['#1b2533', '#0c1118'], short: '', name: '' };
  const P = (id) => FM.S.players[id];
  const CL = (id) => FM.S.clubs[id];
  const chips = (k, opts) =>
    `<div class="chips">${opts.map(([v, l]) => `<button class="chip ${UI.sub[k] === v ? 'on' : ''}" data-act="sub" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
  UI.screens = {};

  // ======================= HOME =======================
  UI.screens.home = function () {
    const s = S(),
      c = club();
    if (!W.employed()) return unemployedView();
    const fx = FM.Season.userFixture();
    const cal = FM.Season.today();
    let hero;
    if (fx) {
      const TM = FM.clubOf,
        home = W.isMine(fx.h),
        me = TM(home ? fx.h : fx.a),
        opp = TM(home ? fx.a : fx.h);
      const derby = me.rival === opp.id;
      const str = (t) =>
        U.avg(W.pickXI(t.id, W.isUser(t.id) ? s.user.tactic : t.tactic).xi.filter(Boolean), (p) => p.ca);
      const us = str(me),
        them = str(opp);
      const pw = FM.Season.matchOdds(me, opp, home, us, them, fx.neutral, derby);
      const compName = fx.intl ? 'International' : UI.cshort(s.comps[fx.comp], 30);
      const f1 = fx.first && FM.Cups.findFixture(fx.first);
      const aggNote =
        f1 && f1.res
          ? `First leg: ${TM(f1.h).name} ${f1.res.hg}–${f1.res.ag} ${TM(f1.a).name}${W.rule(f1.comp, 'awayGoals') ? ' · away goals count' : ''}`
          : '';
      // Their last result: clubs keep one; national teams read the international log
      const lr = (() => {
        if (fx.intl) {
          const g = (s.intlLog || []).find((x) => x.h === opp.id || x.a === opp.id);
          return (
            g && {
              opp: g.h === opp.id ? g.a : g.h,
              gf: g.h === opp.id ? g.hg : g.ag,
              ga: g.h === opp.id ? g.ag : g.hg,
              pens: g.pens && (g.h === opp.id ? g.pens : [g.pens[1], g.pens[0]]),
              label: g.label,
            }
          );
        }
        const r = opp.lastResult;
        return r && r.year === s.year && { ...r, label: s.comps[r.comp] ? UI.cname(s.comps[r.comp]) : '' };
      })();
      const lastLine = lr
        ? `Their last: ${lr.gf > lr.ga || (lr.pens && lr.pens[0] > lr.pens[1]) ? 'W' : lr.gf < lr.ga || (lr.pens && lr.pens[0] < lr.pens[1]) ? 'L' : 'D'} ${lr.gf}–${lr.ga}${lr.pens ? ` (${lr.pens[0]}–${lr.pens[1]} pens)` : ''} v ${TM(lr.opp) ? TM(lr.opp).name : '?'}${lr.label ? ` · ${lr.label}` : ''}`
        : '';
      const oppForm = fx.intl
        ? opp.form || []
        : s.comps[opp.comp] && s.comps[opp.comp].table[opp.id]
          ? s.comps[opp.comp].table[opp.id].form
          : [];
      hero = `<div class="hero" style="--c1:${U.heroShade(me.colors[0])};--c2:${U.heroShade(derby ? '#7a0010' : opp.colors[0])}">
        <div class="row"><span class="tag">${cal.dn != null ? W.dateText(cal.dn) + ' · ' : ''}${fx.po && fx.po !== compName ? esc(fx.po) + ' · ' : cal.type === 'league' ? `${FM.Season.matchdayLabel(cal)} · ` : ''}${esc(compName)}</span><span class="grow"></span>${derby ? `<span class="pill" style="background:#fff;color:#b00020;border:0">${esc(me.derby)}</span>` : ''}</div>
        <div class="vs"><div class="side">${UI.C.crest(TM(fx.h), 54)}<span>${esc(TM(fx.h).name)}</span></div><div class="mid">VS<div class="tiny" style="font-family:var(--font);font-weight:700;opacity:.8">${fx.neutral ? 'NEUTRAL' : home ? 'HOME' : 'AWAY'}</div></div><div class="side">${UI.C.crest(TM(fx.a), 54)}<span>${esc(TM(fx.a).name)}</span></div></div>
        ${aggNote ? `<div class="small center b" style="margin:-4px 0 10px;opacity:.9">${esc(aggNote)}</div>` : ''}
        <div class="row small" style="margin-bottom:${lastLine ? 4 : 12}px;opacity:.9"><span>Win chance ${Math.round(pw * 100)}%</span><span class="grow"></span>${oppForm.length ? `<span>Their form</span>${C.form(oppForm)}` : ''}</div>
        ${lastLine ? `<div class="tiny" style="margin-bottom:12px;opacity:.8;text-align:right">${esc(lastLine)}</div>` : ''}
        <div class="row" style="gap:8px"><button class="play grow" data-act="preview">▶︎ MATCHDAY</button><button class="play sec" style="flex:none;width:auto;padding:14px 16px" data-act="simDaysAsk">Skip days</button></div></div>`;
    } else if (cal) {
      const others = FM.Season.dayFixtures();
      const away =
        cal.type === 'intl'
          ? W.squad(c.id).filter((p) => FM.S.nteams && FM.Intl.squad(FM.Intl.nationOf(p)).includes(p))
          : [];
      // (why a cup day has no match for the club: it has not entered its domestic cup yet, or is out of it)
      const cupWait = (cl) => {
        const cup = Object.values(s.comps).find(
          (x) => x.type === 'cup' && !x.euro && !x.regional && x.nat === cl.nat && x.clubs && x.clubs.includes(cl.id),
        );
        if (!cup) return '';
        if (cup.late && cup.late.includes(cl.id))
          return ` ${cl.name} enter the ${cup.name} in a later round, when the smaller clubs have been thinned out.`;
        return '';
      };
      const what =
        cal.type === 'intl'
          ? `International break. ${
              away.length
                ? `${away.length} of your players are called up: ${away
                    .slice(0, 4)
                    .map((p) => W.short(p))
                    .join(', ')}${away.length > 4 ? '…' : ''}.`
                : 'None of your players were called up.'
            }`
          : cal.type === 'playoff'
            ? 'The playoffs are being contested.'
            : cal.type === 'cup'
              ? `${U.plural(others.length, cal.regional ? 'regional tie' : 'tie')} elsewhere.${cupWait(c)}`
              : '';
      const what2 =
        cal.type === 'tourn'
          ? `${(s.tourns || []).map((t) => t.name).join(' · ') || 'The summer tournaments'} — ${others.length} match${others.length === 1 ? '' : 'es'} today.`
          : what;
      hero = `<div class="hero" style="--c1:#1b2533;--c2:#0c1118"><div class="tag">${cal.type === 'playoff' ? 'Playoffs' : cal.type === 'intl' ? 'International break' : cal.type === 'tourn' ? 'Summer tournament' : cal.type === 'cup' ? (cal.super ? 'Super Cups' : cal.world ? 'World Club Championship' : cal.stage ? 'Continental night' : 'Cup day') : 'Matchday'}</div><div class="h2" style="margin:10px 0 14px">No match for ${esc(c.name)} today</div><div class="small" style="opacity:.8;margin-bottom:12px">${esc(what2)}</div><div class="row" style="gap:8px"><button class="play grow" data-act="skipToMatch">Continue ▶︎</button></div><div class="row" style="gap:8px;margin-top:8px"><button class="play grow sec" data-act="advance">One day</button><button class="play grow sec" data-act="simDaysAsk">Skip some days</button></div></div>`;
    }
    const row = s.comps[c.comp].table[c.id];
    const pos = W.position(c.id);
    const objs = FM.Season.objectives(c);
    // The home feed is about your club; the wider game lives under World (older saves may remember another tab)
    if (!['club', 'reply', 'following', 'press', 'world'].includes(UI.sub.feed)) UI.sub.feed = 'club';
    const waiting = s.news.filter(UI.isOpenDecision).length;
    return `${hero}
      ${UI.simDetailCard()}
      ${UI.poachCards()}
      ${needsCard(s, waiting)}
      <div class="kpis">
        <div class="kpi">${FM.Season.gamesPlayed(c.id) ? `<div class="v">${U.ordinal(pos)}</div><div class="l" title="${esc(UI.cname(s.comps[c.comp]))}">${esc(UI.cshort(s.comps[c.comp], 20))} · ${U.pts(row.pts)}</div>` : `<div class="v">—</div><div class="l" title="${esc(UI.cname(s.comps[c.comp]))}">${esc(UI.cshort(s.comps[c.comp], 20))} · season starts soon</div>`}</div>
        <div class="kpi"><div class="v" style="color:${C.moodColor(c.boardConf)}">${Math.round(c.boardConf)}%</div><div class="l">Board</div></div>
        <div class="kpi"><div class="v" style="color:${C.moodColor(c.fanMood)}">${Math.round(c.fanMood)}%</div><div class="l">Fans</div></div>
      </div>
      ${cupPills(c)}
      <div class="card flat"><div class="row"><div class="h3 grow">Objectives</div>${C.form(row.form)}</div>${objs.map((o) => `<div class="row small" style="margin-top:8px"><span title="${o.ok ? 'Met' : 'Not met yet'}" aria-label="${o.ok ? 'Met' : 'Not met yet'}">${o.ok ? '✓' : '○'}</span><span class="grow">${esc(o.text)}</span><span class="dim">${esc(o.status)}</span></div>`).join('')}</div>
      <div class="sec"><div class="h3">The Feed</div><span class="dim small">${feedUnread(s) ? `${feedUnread(s)} unread · ` : ''}${U.plural(s.news.filter((n) => !n.quiet).length, 'story', 'stories')}</span>${s.news.some((n) => n.read && !UI.isOpenDecision(n)) ? `<button class="btn sm" style="margin-left:8px;flex:none" data-act="clearRead">Clear read</button>` : ''}</div>
      ${chips('feed', [
        ['club', 'My Club'],
        ['reply', waiting ? `Needs reply (${waiting})` : 'Needs reply'],
        ['following', 'Following'],
        ['press', 'Press'],
        ['world', 'World'],
      ])}
      ${UI.sub.feed === 'world' ? chips('wnews', WNEWS) : ''}
      ${feed()}`;
  };

  // "Needs attention": replies waiting and what Season.needs found, each row a tap to the place that fixes it
  function needsCard(s, waiting) {
    const list = FM.Season.needs();
    const reply = waiting && UI.sub.feed !== 'reply' ? FM.Season.pendingText() : '';
    // (the same words run on after "Stopped after 3 days:", so the capital is given here, where they open the line)
    if (reply) list.unshift({ go: 'reply', text: reply[0].toUpperCase() + reply.slice(1) });
    if (!list.length) return '';
    return `<div class="card flat needs"><div class="h3">Needs attention</div>${list
      .map(
        (x) =>
          `<button class="needrow tap" data-act="goNeed" data-go="${x.go}"><span class="grow">${esc(x.text)}</span><span class="dim" aria-hidden="true">›</span></button>`,
      )
      .join('')}</div>`;
  }
  UI.acts.goNeed = (d) => {
    if (d.go === 'reply') {
      UI.sub.feed = 'reply';
      return UI.render();
    }
    if (d.go === 'tactics') {
      UI._planB = false; // (the card speaks of the starting plan)
      UI.sub.squad = 'tactics';
    } else {
      UI.sub.squad = 'list';
      UI._sq.filter = d.go;
    }
    UI.go('squad');
  };

  function cupPills(c) {
    const st = FM.Cups.status(c.id);
    if (!st.length) return '';
    return `<div class="chips noswipe" style="margin-top:-2px">${st.map((x) => `<button class="chip" data-act="goCups" style="${x.text === 'Winners' ? 'border-color:var(--gold);color:var(--gold)' : x.alive === false ? 'opacity:.55' : ''}">${x.c.type === 'continental' ? UI.ico('star') : ''} <span title="${esc(UI.cname(x.c))}">${esc(UI.cshort(x.c, 20))}</span> · ${esc(x.text)}</button>`).join('')}</div>`;
  }
  UI.acts.goCups = () => {
    UI.sub.league = 'cups';
    UI.go('league');
  };

  // World News topics. Items can carry an explicit `cat`; otherwise the topic is read from type and headline
  const WNEWS = [
    ['all', 'Everything'],
    ['transfers', 'Transfers'],
    ['managers', 'Managers'],
    ['competitions', 'Competitions'],
    ['clubs', 'Clubs'],
    ['international', 'International'],
    ['records', 'Records'],
  ];
  UI.sub.wnews = UI.sub.wnews || 'all';
  UI.newsCats = function (n) {
    const t = `${n.title || ''} ${n.kicker || ''}`,
      out = [];
    if (n.cat) out.push(n.cat);
    if (
      ['transfer', 'roundup', 'rumour'].includes(n.type) ||
      /transfer|signs for|joins|\bfee\b|\bloan\b|release clause/i.test(t)
    )
      out.push('transfers');
    if (/manager|\bsack|appoint|part ways|takes over|dugout|leaves \w.* for /i.test(t)) out.push('managers');
    if (/international|national team|world championship|qualif|\bcaps?\b|summer finals|nations/i.test(t))
      out.push('international');
    if (/record/i.test(t)) out.push('records');
    if (/takeover|taken over|administration|bankrupt|owner|stadium|ground|new kit|rebrand|merger|founded/i.test(t))
      out.push('clubs');
    if (
      /\bwin|\bwon|champions|\bcup\b|title|promot|relegat|final|player of the month|crowned|trophy|league|round-up|hat-trick|shock|stun|giant-kill|derby/i.test(
        t,
      )
    )
      out.push('competitions');
    return [...new Set(out)];
  };
  // Unread items that show in the feed; quiet items never appear, so they never count
  function feedUnread(s) {
    return s.news.filter((n) => !n.read && !n.quiet).length;
  }
  function feed() {
    const s = S(),
      f = UI.sub.feed,
      cid = club() ? club().id : null;
    let items = s.news;
    // My Club is only your club; what you follow elsewhere has its own Following feed
    if (f === 'club') items = items.filter((n) => FM.News.isClub(n, cid));
    if (f === 'following') items = items.filter((n) => FM.News.followed(n) && !FM.News.isClub(n, cid));
    if (f === 'reply') items = items.filter(UI.isOpenDecision);
    if (f === 'stories') items = items.filter((n) => n.type === 'story');
    if (f === 'press') items = items.filter((n) => n.outlet || n.type === 'press');
    if (f === 'world') {
      // World News: everything about other clubs and the wider game, filtered by topic
      const w = UI.sub.wnews || 'all';
      items = items.filter(
        (n) =>
          n.clubId !== cid &&
          ['headline', 'world', 'brief', 'award', 'story', 'transfer', 'roundup', 'rumour'].includes(n.type) &&
          (w === 'all' || UI.newsCats(n).includes(w)),
      );
    }
    if (f === 'transfers') items = items.filter((n) => ['transfer', 'roundup', 'rumour', 'bid'].includes(n.type));
    items = items.filter((n) => !n.quiet || f === 'club');
    const top = f === 'following' ? UI.followingPanel() : '';
    if (!items.length)
      return `${top}<div class="empty">${f === 'reply' ? 'Nothing is waiting for your reply.' : f === 'following' ? 'No news from what you follow yet.' : f === 'world' && UI.sub.wnews !== 'all' ? 'No world news on this topic yet.' : 'Nothing here yet. Play some football.'}</div>`;
    // New since you last looked: a dot on the card; everything shown now counts as read
    const shown = items.slice(0, 40);
    shown.forEach((n) => {
      if (!n.read) n._new = true;
    });
    const html = shown.map(UI.newsCard).join('');
    shown.forEach((n) => {
      n.read = true;
      delete n._new;
    });
    return top + html;
  }
  // Open decisions are never cleared: a live bid, an unanswered press conference or meeting
  UI.isOpenDecision = FM.News.isOpen;
  UI.acts.roundupAll = (d) => {
    const n = S().news.find((x) => x.id === d.id);
    if (n) n.open = true;
    UI.render();
  };
  UI.acts.clearRead = () => {
    const s = S(),
      before = s.news.length;
    s.news = s.news.filter((n) => !n.read || UI.isOpenDecision(n));
    UI.save();
    UI.render();
    UI.toast(`${before - s.news.length} read item${before - s.news.length === 1 ? '' : 's'} cleared`);
  };

  const TYPE = {
    roundup: [UI.ico('repeat'), 'Transfer round-up'],
    headline: [UI.ico('newspaper'), 'Headline'],
    social: [UI.ico('chat'), 'Fans'],
    story: ['', ''],
    press: [UI.ico('mic'), 'Press Conference'],
    bid: [UI.ico('briefcase'), 'Transfer Bid'],
    report: [UI.ico('telescope'), 'Scouting'],
    youth: [UI.ico('sprout'), 'Academy'],
    board: [UI.ico('columns'), 'Board'],
    dressing: [UI.ico('people'), 'Dressing Room'],
    world: [UI.ico('globe'), 'World'],
    brief: [UI.ico('bolt'), 'Around the league'],
    transfer: [UI.ico('pen'), 'Transfer'],
    rumour: [UI.ico('eyes'), 'Rumour'],
    award: [UI.ico('medal'), 'Awards'],
    club: [UI.ico('stadium'), 'Club'],
    meeting: [UI.ico('speech'), 'Player meeting'],
    medical: [UI.ico('stethoscope'), 'Medical'],
    contracts: [UI.ico('note'), 'Contracts'],
    desk: [UI.ico('handshake'), 'Transfer desk'],
  };
  UI.newsCard = function (n) {
    const s = S();
    const cal = s.calendar && s.calendar[n.day],
      when = `${n.year !== s.year ? n.year + ' · ' : ''}${cal && cal.dn != null ? W.dateText(cal.dn, n.year) : 'day ' + (n.day + 1)}`; // (a date: "MD 3" meant a day of the calendar, not a league matchday)
    if (n.type === 'story') {
      const c = CL(n.clubId) || club() || NOCLUB;
      return `<div class="story" style="--c1:${U.heroShade(c.colors[0])};--c2:${U.heroShade(c.colors[1])}"><div class="bg"></div><button class="share" data-act="share" data-id="${n.id}" aria-label="Share"></button><div class="in"><span class="kick">${esc(n.kicker)}</span>${n.pid && P(n.pid) ? `<div class="tiny b" style="margin-top:10px;opacity:.85" data-act="player" data-id="${n.pid}">${C.flag(P(n.pid).nat)} ${esc(W.name(P(n.pid)))} ›</div>` : ''}<div class="big">${UI.ICONS[n.big] ? UI.ico(n.big, 96) : esc(n.big)}</div><div class="st">${esc(n.title)}</div><div class="ss">${esc(n.sub)}</div><div class="foot"><span>TOUCHLINE STORIES</span><span>${esc(c.name)} · ${n.year}</span></div></div></div>`;
    }
    if (n.type === 'digest' && n.data) return digestCard(n, when);
    if (n.type === 'roundup') {
      const shown = n.open ? n.deals : n.deals.slice(0, 8);
      return `<div class="news" data-nid="${n.id}"><div class="nh">${n._new ? '<span class="dot" title="New"></span>' : ''}Transfer round-up<span class="grow"></span><span class="tiny dim">${when}</span></div><div class="nb"><div class="nt">${n.deals.length} deal${n.deals.length === 1 ? '' : 's'} around the world</div>${shown
        .map(
          (d) =>
            `<div class="row small tap" data-act="player" data-id="${d.pid}" style="padding:5px 0;border-top:1px solid var(--line);gap:8px">${d.c && CL(d.c) ? C.crest(CL(d.c), 16) : ''}<span class="grow ellip">${esc(d.t)}</span></div>`,
        )
        .join(
          '',
        )}${n.deals.length > shown.length ? `<button class="btn sm" style="margin-top:8px" data-act="roundupAll" data-id="${n.id}">Show all ${n.deals.length}</button>` : ''}</div></div>`;
    }
    const [ic, lab] = TYPE[n.type] || ['•', n.type];
    const c = n.clubId && CL(n.clubId);
    let head = `<div class="nh">${n._new ? '<span class="dot" title="New"></span>' : ''}${ic} ${n.type === 'headline' ? `<span class="paper">${esc(n.paper || 'The Daily Touchline')}</span>` : lab}<span class="grow"></span>${c ? C.crest(c, 16) : ''}<span>${when}</span></div>`;
    let body = '';
    if (n.type === 'social') {
      body = n.posts
        .map(
          (p) =>
            `<div class="post"><div class="av" style="background:${p.rival ? '#3b0d12' : 'var(--card2)'};color:${p.rival ? '#ff8a8a' : 'var(--ink2)'}">${esc(p.h[1].toUpperCase())}</div><div class="grow"><div class="hn">${esc(p.h)}</div><div class="tx">${esc(p.t)}</div><div class="lk">♥ ${p.likes.toLocaleString()} · ↻ ${Math.round(p.likes / 7)}</div></div></div>`,
        )
        .join('');
      return `<div class="news social">${head}<div class="nb"><div class="nt">${esc(n.title)}</div>${body}</div></div>`;
    }
    let extra = '';
    // whose answer it was: the manager's, or what the staff or the head physio decided while the sim ran
    const said = (n) => {
      const old = /^Head physio decided: /.test(n.resolved || ''); // (older saves kept it in the text)
      const by = old ? 'physio' : n.handledBy;
      const text = old ? n.resolved.replace(/^Head physio decided: /, '') : n.resolved;
      return `${by === 'physio' ? 'Head physio' : by === 'staff' ? 'Your staff' : 'You'}: “${esc(text)}”`;
    };
    if (n.type === 'meeting' || n.type === 'medical') {
      const act = n.type === 'medical' ? 'medical' : 'meet';
      extra = n.resolved
        ? `<div class="reply">${said(n)} — ${esc(n.reply || '')}</div>`
        : `<div class="choices">${n.choices.map((ch, i) => `<button class="btn sm${n.type === 'medical' && i === n.rec ? ' pri' : ''}" data-act="${act}" data-id="${n.id}" data-i="${i}">${esc(ch.label)}</button>`).join('')}</div>`;
      if (n.pid && P(n.pid))
        extra += `<div style="margin-top:8px"><button class="btn sm" data-act="player" data-id="${n.pid}">View ${esc(W.short(P(n.pid)))} ›</button></div>`;
    }
    if (n.type === 'press') {
      extra = n.resolved
        ? `<div class="reply">${said(n)} — ${esc(n.reply)}</div>`
        : `<div class="choices">${n.choices.map((ch, i) => `<button class="btn sm" data-act="press" data-id="${n.id}" data-i="${i}">${esc(ch.label)}</button>`).join('')}</div>`;
    }
    if (n.type === 'bid') {
      const st = n.data.status;
      extra =
        st === 'open'
          ? UI.bidButtons(n) + (n.reply ? `<div class="reply">${esc(n.reply)}</div>` : '')
          : `<div class="reply">${UI.BID_STATUS[st] || '—'}${n.reply ? ' — ' + esc(n.reply) : ''}</div>`;
    }
    if (n.type === 'desk') extra = UI.deskChoices(n);
    if (n.type === 'contracts' && n.pids)
      extra = `<div class="chips" style="margin:10px 0 0;flex-wrap:wrap">${n.pids
        .filter((id) => P(id) && W.isUser(P(id).clubId))
        .map(
          (id) =>
            `<button class="chip ${P(id).contract > S().year ? 'on' : ''}" data-act="renew" data-id="${id}">${P(id).contract > S().year ? '✓' : ''} ${esc(W.short(P(id)))} · ${C.starText(P(id).ca, P(id).pos)}</button>`,
        )
        .join('')}</div>`;
    if (n.type === 'youth' && n.report && n.groups)
      extra = `<div style="margin-top:10px">${n.groups
        .map(
          (g) =>
            `<div class="small b dim" style="margin:8px 0 2px">${esc(g.label)}</div>${g.pids
              .filter(P)
              .map(
                (id) =>
                  `<div class="row small" style="padding:5px 0;gap:8px"><span class="grow tap" data-act="player" data-id="${id}">${C.flag(P(id).nat)} ${esc(W.name(P(id)))} <span class="dim">${W.posLabel(P(id))} · ${W.age(P(id))}</span></span>${C.playerStars(P(id))}</div>`,
              )
              .join('')}`,
        )
        .join('')}</div>`;
    else if (n.type === 'youth' && n.trials && n.pids)
      extra = `<div style="margin-top:10px">${n.pids
        .filter((id) => P(id) && !P(id).clubId && P(id).trialOf)
        .map(
          (id) =>
            `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line);gap:8px"><span class="grow tap" data-act="player" data-id="${id}">${C.flag(P(id).nat)} ${esc(W.name(P(id)))} <span class="dim">${W.posLabel(P(id))} · ${W.age(P(id))}</span></span>${C.playerStars(P(id))}<button class="btn sm pri" data-act="trialSign" data-id="${id}" data-nid="${n.id}">Sign</button><button class="btn sm" data-act="trialPass" data-id="${id}" data-nid="${n.id}">Pass</button></div>`,
        )
        .join('')}</div>`;
    else if (n.type === 'youth' && n.review && n.pids)
      extra = `<div style="margin-top:10px">${n.pids
        .filter((id) => P(id) && W.isUser(P(id).clubId))
        .map(
          (id) =>
            `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line);gap:8px"><span class="grow tap" data-act="player" data-id="${id}">${C.flag(P(id).nat)} ${esc(W.name(P(id)))} <span class="dim">${W.posLabel(P(id))} · ${W.age(P(id))}</span></span>${C.playerStars(P(id))}${n.done ? '' : `<button class="chip${P(id).kept === S().year ? ' on' : ''}" data-act="reviewKeep" data-id="${id}" data-nid="${n.id}">Keep</button>${W.age(P(id)) >= 16 ? `<button class="chip" data-act="renew" data-id="${id}">Contract</button>` : ''}<button class="btn sm" data-act="intakeRelease" data-id="${id}" data-nid="${n.id}">Release</button>`}</div>`,
        )
        .join(
          '',
        )}${n.done ? '' : `<button class="btn pri block" style="margin-top:10px" data-act="intakeDone" data-nid="${n.id}">Done</button>`}</div>`;
    else if (n.type === 'youth' && n.intake && n.pids)
      extra = `<div style="margin-top:10px">${n.pids
        .filter((id) => P(id) && W.isUser(P(id).clubId))
        .map(
          (id) =>
            `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line);gap:8px"><span class="grow tap" data-act="player" data-id="${id}">${C.flag(P(id).nat)} ${esc(W.name(P(id)))} <span class="dim">${W.posLabel(P(id))} · ${W.age(P(id))}</span></span>${C.starText(P(id).ca, P(id).pos)}${n.done ? '' : `<button class="btn sm" data-act="intakeRelease" data-id="${id}" data-nid="${n.id}">Release</button>`}</div>`,
        )
        .join(
          '',
        )}${n.done ? '' : `<button class="btn pri block" style="margin-top:10px" data-act="intakeDone" data-nid="${n.id}">Welcome them to the academy</button>`}</div>`;
    else if (n.type === 'youth' && n.pids)
      extra = `<div class="chips" style="margin:10px 0 0">${n.pids
        .filter(P)
        .map(
          (id) =>
            `<button class="chip" data-act="player" data-id="${id}">${C.flag(P(id).nat)} ${esc(W.short(P(id)))} · ${W.posLabel(P(id))}</button>`,
        )
        .join('')}</div>`;
    if (['report', 'transfer', 'rumour', 'award', 'dressing'].includes(n.type) && n.pid && P(n.pid))
      extra += `<div style="margin-top:8px"><button class="btn sm" data-act="player" data-id="${n.pid}">View ${esc(W.short(P(n.pid)))} ›</button></div>`;
    if (n.type === 'headline' && n.fxId)
      extra += `<div style="margin-top:8px"><button class="btn sm" data-act="matchReport" data-id="${n.fxId}">Match report ›</button></div>`;
    return `<div class="news ${n.type}" data-nid="${n.id}">${head}<div class="nb"><div class="nt">${UI.linkNames(n.title, n)}</div>${n.body ? `<div class="nx">${UI.linkNames(n.body, n)}</div>` : ''}${extra}</div></div>`;
  };
  // The players a story is about, their names in its text tappable (full name first, then "F. Surname")
  UI.linkNames = function (text, n) {
    let html = esc(text);
    const ids = [n.pid, ...(n.pids || []), ...((n.deals || []).map((d) => d.pid) || [])].filter(
      (id, i, a) => id && a.indexOf(id) === i && P(id),
    );
    for (const id of ids) {
      const p = P(id);
      for (const nm of [W.name(p), W.short(p)]) {
        const e = esc(nm);
        if (!html.includes(e)) continue;
        html = html.split(e).join(`<span class="tap pname" data-act="player" data-id="${id}">${e}</span>`);
        break;
      }
    }
    return html;
  };

  // The date a league fixture is played on (its matchday number when the calendar has no day for it)
  const nextDate = (f) => {
    const comp = f && S().comps[f.comp],
      e = comp && S().calendar.find((x) => x.type === 'league' && W.roundOn(comp, x.round) === f.round);
    return e && e.dn != null ? W.dateText(e.dn) : `matchday ${f.round + 1}`;
  };
  // Weekly round-up of a league matchday: our result, table movement, the rest of the round
  const TM = (id) => FM.clubOf(id);
  const arrow = (mv) =>
    mv > 0
      ? `<span style="color:var(--good)">▲${mv}</span>`
      : mv < 0
        ? `<span style="color:var(--bad)">▼${-mv}</span>`
        : '<span class="dim">–</span>';
  // (the same in a sentence: a place that did not move says so, in words, in place of a dash that ran into the next word)
  const arrowWords = (mv) => (mv ? ' ' + arrow(mv) : '<span class="dim">, no change</span>');
  function digestCard(n, when) {
    const d = n.data,
      me = club() ? club().id : null,
      comp = S().comps[d.comp];
    let our = '';
    if (d.mine) {
      const home = d.mine.h === me,
        gf = home ? d.mine.hg : d.mine.ag,
        ga = home ? d.mine.ag : d.mine.hg,
        opp = TM(home ? d.mine.a : d.mine.h);
      const r = gf > ga ? ['W', 'var(--good)'] : gf < ga ? ['L', 'var(--bad)'] : ['D', 'var(--ink3)'];
      our = `<div class="big"><span class="wdl" style="background:${r[1]}">${r[0]}</span><div class="grow" style="min-width:0"><div class="b ellip">${gf}–${ga} v ${opp ? esc(opp.name) : '?'} (${home ? 'H' : 'A'})</div><div class="small dim">Now ${U.ordinal(d.pos)}${arrowWords(d.move)} · ${U.pts(d.pts)}${d.top ? ` · ${d.gap ? `${d.gap} clear` : 'top on goal difference'}` : ` · ${d.gap ? `${d.gap} behind the leaders` : 'level on points with the leaders'}`}${d.safety != null ? ` · ${d.inZone ? (d.safety < 0 ? `${U.pts(-d.safety)} from safety` : 'in the drop zone on goal difference') : d.safety > 0 ? `${U.pts(d.safety)} clear of the drop zone` : 'level on points with the drop zone'}` : ''}</div></div></div>`;
    } else
      our = `<div class="small dim" style="margin-top:6px">No league game for us this round. We're ${U.ordinal(d.pos)}${arrowWords(d.move)} on ${U.pts(d.pts)}.</div>`;
    const table = `<div class="dsec">${d.table
      .filter(([id]) => TM(id))
      .map(
        ([id, pts, mv], i) =>
          `<div class="dr ${id === me ? 'me' : ''}"><span style="width:18px" class="dim">${i + 1}</span>${C.crest(TM(id), 16)}<span class="grow ellip">${esc(TM(id).name)}</span>${arrow(mv)}<b style="width:28px;text-align:right">${pts}</b></div>`,
      )
      .join(
        '',
      )}${d.pos > d.table.length ? `<div class="dr me"><span style="width:18px">${d.pos}</span>${C.crest(TM(me), 16)}<span class="grow ellip">${esc(TM(me).name)}</span>${arrow(d.move)}<b style="width:28px;text-align:right">${d.pts}</b></div>` : ''}</div>`;
    const results = `<div class="dsec"><div class="tiny b dim">RESULTS</div><div class="res">${d.results
      .filter(([h, a]) => TM(h) && TM(a)) // (a club that has since left the world has no name to show)
      .map(([h, a, hg, ag]) => {
        const m = h === me || a === me ? 'me' : '';
        return `<span class="ellip ${m}" style="text-align:right">${esc(TM(h).name)}</span><b class="${m}">${hg}–${ag}</b><span class="ellip ${m}">${esc(TM(a).name)}</span>`;
      })
      .join('')}</div></div>`;
    const P2 = (id) => S().players[id];
    const lines = [...d.notes];
    if (d.star && P2(d.star[0]))
      lines.push(
        `Star of the round: ${W.name(P2(d.star[0]))}${d.star[1] ? ` — ${d.star[1]} goal${d.star[1] > 1 ? 's' : ''}` : ''}${d.star[2] ? `${d.star[1] ? ',' : ' —'} ${d.star[2]} assist${d.star[2] > 1 ? 's' : ''}` : ''}`,
      );
    if (d.scorer && P2(d.scorer[0]))
      lines.push(
        `Top scorer: ${W.name(P2(d.scorer[0]))} (${TM(P2(d.scorer[0]).clubId) ? TM(P2(d.scorer[0]).clubId).name : '—'}) — ${d.scorer[1]} this season`,
      );
    const clubShort = (p) => (TM(p.clubId) ? TM(p.clubId).name : '—');
    if (d.hot && P2(d.hot[0]))
      lines.push(
        `In form: ${W.name(P2(d.hot[0]))} (${clubShort(P2(d.hot[0]))}) — ${d.hot[1].toFixed(1)} average over his last 3`,
      );
    if (d.cold && P2(d.cold[0]))
      lines.push(
        `Out of form: ${W.name(P2(d.cold[0]))} (${clubShort(P2(d.cold[0]))}) — ${d.cold[1].toFixed(1)} average over his last 3`,
      );
    if (d.next && TM(d.next.h) && TM(d.next.a)) {
      const home = d.next.h === me;
      lines.push(`→ Next: ${TM(home ? d.next.a : d.next.h).name} (${home ? 'H' : 'A'}) · ${nextDate(d.next)}`);
    }
    return `<div class="news digest" data-nid="${n.id}"><div class="nh">${n._new ? '<span class="dot" title="New"></span>' : ''}Matchday digest<span class="grow"></span><span>${when}</span></div><div class="nb"><div class="nt">${esc(n.title)}</div>${our}${table}${results}${lines.length ? `<div class="dsec">${lines.map((l) => `<div class="small" style="padding:2px 0">${esc(l)}</div>`).join('')}</div>` : ''}${comp ? `<div style="margin-top:10px"><button class="btn sm" data-act="digestTable" data-id="${d.comp}">Full table ›</button></div>` : ''}</div></div>`;
  }
  UI.acts.digestTable = (d) => {
    UI.sub.league = d.id;
    UI.go('league');
  };

  UI.acts.medical = (d) => {
    const n = S().news.find((x) => x.id === d.id);
    FM.Injury.resolve(n, +d.i);
    UI.save();
    UI.render();
  };
  UI.acts.meet = (d) => {
    const n = S().news.find((x) => x.id === d.id);
    FM.People.resolveMeeting(n, +d.i);
    UI.save();
    UI.render();
  };
  UI.acts.press = (d) => {
    const n = S().news.find((x) => x.id === d.id);
    FM.Stories.applyPress(n, +d.i);
    UI.save();
    UI.render();
  };
  UI.acts.bid = (d) => {
    const n = S().news.find((x) => x.id === d.id);
    // (v 2: a loan accepted with a guaranteed-minutes clause, which they give because they see him as a regular starter)
    if (d.v === '2' && n.data.loan) n.data.loan.clause = true;
    // (accepted from the loan terms sheet: its minutes choice counts, and the sheet has nothing left to say)
    if (document.querySelector('.sheet-wrap .loan-sheet')) {
      if (d.v === '1' && UI._loan.clause && n.data.loan.starts) n.data.loan.clause = true;
      UI.closeAllSheets();
    }
    n.reply = FM.Transfers.respondBid(n, d.v === '1' || d.v === '2');
    UI.toast(n.reply);
    UI.save();
    UI.render();
  };
  UI.acts.share = (d) => UI.shareStory(S().news.find((x) => x.id === d.id));
  UI.acts.advance = async () => {
    const r = await FM.SimRunner.run('day');
    if (r) UI.afterDay(r.summary);
  };
  // Sim through days without a match of ours; stop for our next fixture, a decision in the feed, or the season's end
  // With Confirm before skipping on (Settings), a skip to the next match asks first, with what it stops for and how to stop it
  UI.acts.skipToMatch = () => {
    if (!S().settings.confirmSim) return UI.acts.skipToMatchGo();
    UI.sheet(
      `<div class="small" style="line-height:1.5">Skip through the days until your next match. It stops for a decision in the feed, a transfer window opening or closing, deadline day or a job offer, and you can stop it yourself while it runs.</div>
      <div class="actions" style="margin-top:14px"><button class="btn pri block" data-act="skipToMatchGo">▶︎ Start skipping</button></div>`,
      { title: 'Skip to your next match?' },
    );
  };
  UI.acts.skipToMatchGo = async () => {
    UI.closeAllSheets();
    const r = await FM.SimRunner.run('toMatch');
    if (!r) return;
    // stopped for a decision: say what it is and open the list of things waiting for a reply
    if (!r.summary && r.pending && W.employed()) UI.sub.feed = 'reply';
    UI.afterDay(r.summary);
    const days = `${r.n} day${r.n === 1 ? '' : 's'}`;
    if (!r.summary)
      UI.toast(
        r.stopped
          ? `Stopped after ${days}, as you asked`
          : r.newOffer
            ? `${days} simulated — a new job offer has arrived`
            : r.natEve
              ? `Stopped after ${days}: your national team plays in the break ahead, so look at the squad`
              : r.natMatch
                ? `Stopped after ${days}: your national team has a match to play`
                : !W.employed()
                  ? `${days} simulated — no new offers yet`
                  : r.winChange
                    ? `Stopped after ${days}: the transfer window has ${r.win0 ? 'closed' : 'opened'}`
                    : r.deadline
                      ? `Stopped after ${days}: it's deadline day`
                      : r.pending
                        ? `Stopped after ${days}: ${r.pendingText || 'a decision needs a reply'}`
                        : r.cap
                          ? `${days} simulated (the longest skip) — your next match is further off`
                          : `${days} simulated`,
        r.pending ? 5000 : 3500,
      );
  };
  // Sim forward a number of days (our own matches are played for us); stops for what needs you
  // The sheet picks how far to go (a number of days, or a target) and shows what will happen; nothing starts until Start
  const SIM_TARGETS = {
    window: 'until the transfer window changes',
    match: 'until your next match',
    season: 'until the end of the season',
  };
  const simPlan = () => {
    const sel = UI._simSel || { n: 7 };
    return sel.u
      ? `Sim ${SIM_TARGETS[sel.u]}`
      : `Sim ${U.plural(Math.max(1, Math.min(120, Math.floor(+sel.n) || 7)), 'day')}`;
  };
  const simSheetHtml = () => {
    const sel = UI._simSel || { n: 7 };
    const chips = [3, 7, 14, 30, 60]
      .map(
        (n) =>
          `<button class="chip ${!sel.u && +sel.n === n ? 'on' : ''}" data-act="simPick" data-n="${n}">${U.plural(n, 'day')}</button>`,
      )
      .join('');
    const until = Object.entries(SIM_TARGETS)
      .map(
        ([k, label]) =>
          `<button class="chip ${sel.u === k ? 'on' : ''}" data-act="simPick" data-u="${k}">${label.replace('until ', 'Until ')}</button>`,
      )
      .join('');
    return `<div class="tiny dim" style="margin-bottom:8px;line-height:1.5">Sim forward by days of the calendar: exactly the number you choose, even if nothing is on some of them (a day with no match or event just goes by). The Until choices go from one thing to the next. Your own matches are played for you as instant results. It stops early for a decision, a transfer window opening or closing, deadline day, the end of the season or a new job offer (unless you sim without stopping), and you can stop it yourself while it runs.</div>
      <div class="chips" style="flex-wrap:wrap;margin-bottom:10px">${chips}</div>
      <div class="chips" style="flex-wrap:wrap;margin-bottom:10px">${until}</div>
      <div class="row" style="gap:8px;margin-bottom:12px"><input type="number" id="sim-days" min="1" max="120" value="${sel.u ? '' : +sel.n || 7}" placeholder="days" inputmode="numeric" style="width:90px" data-input="simType"><span class="dim small grow">days (1 to 120)</span></div>
      <div class="card flat" id="simPlan" style="margin-bottom:10px"><div class="small b">${simPlan()}</div><div class="tiny dim" style="margin-top:4px">Nothing happens until you press Start.</div></div>
      <div class="row" style="margin-bottom:12px;gap:10px"><div class="grow"><div class="small b">Sim without stopping</div><div class="tiny dim" style="line-height:1.5">Your staff answer offers for players, press questions and meetings, and the sim does not stop for transfer windows or deadline day. It still stops for a sacking or the end. Out of work, it does not stop for job offers either: they wait in your inbox until they run out.</div></div><button class="btn sm ${S().settings && S().settings.simAuto ? 'pri' : ''}" data-act="simAuto">${S().settings && S().settings.simAuto ? 'On' : 'Off'}</button></div>
      <button class="btn pri block" data-act="simGo">▶︎ Start simming</button>`;
  };
  UI.acts.simDaysAsk = () => {
    UI._simSel = (S().settings && S().settings.simLast) || { n: 7 }; // (the choice made last time)
    UI.sheet(simSheetHtml(), { title: 'Sim forward' });
  };
  UI.acts.simPick = (d) => {
    UI._simSel = d.u ? { u: d.u } : { n: +d.n };
    const body = [...document.querySelectorAll('.sheet-wrap')].pop()?.querySelector('.sh-body');
    if (body) body.innerHTML = simSheetHtml();
  };
  // typing a number of days picks it
  UI.acts.simType = (d, el) => {
    UI._simSel = { n: +el.value || 7 };
    document
      .querySelectorAll('.sheet [data-act="simPick"]')
      .forEach((b) => b.classList.toggle('on', !b.dataset.u && +b.dataset.n === +el.value));
    document.querySelectorAll('.sheet [data-act="simPick"][data-u]').forEach((b) => b.classList.remove('on'));
    const p = document.querySelector('#simPlan .small');
    if (p) p.textContent = simPlan();
  };
  UI.acts.simGo = () => {
    const sel = UI._simSel || { n: 7 };
    const auto = !!(S().settings && S().settings.simAuto);
    if (S().settings)
      S().settings.simLast = sel.u ? { u: sel.u } : { n: Math.max(1, Math.min(120, Math.floor(+sel.n) || 7)) };
    UI.acts.simDays(sel.u ? { n: 400, until: sel.u, auto } : { n: sel.n, auto });
  };
  // Sim without stopping: the staff answer offers, press questions and meetings, and the sim runs through windows and deadline day
  UI.acts.simAuto = () => {
    if (!S().settings) return;
    S().settings.simAuto = !S().settings.simAuto;
    const body = [...document.querySelectorAll('.sheet-wrap')].pop()?.querySelector('.sh-body');
    if (body) body.innerHTML = simSheetHtml();
  };
  UI.acts.simStop = () => FM.SimRunner.stop();
  UI.acts.simDays = async (d) => {
    const until = d.until === 'match' || d.until === 'season' || d.until === 'window' ? d.until : null;
    const n = until ? 400 : Math.max(1, Math.min(120, Math.floor(+d.n) || 7));
    UI.closeAllSheets();
    const auto = !!d.auto; // (out of work too: the sim without stopping does not stop for new job offers)
    const r = await FM.SimRunner.run('days', until || auto ? { days: n, ...(until ? { until } : {}), auto } : n);
    if (!r) return;
    if (!r.summary && r.pending && W.employed()) UI.sub.feed = 'reply';
    UI.afterDay(r.summary);
    const days = `${r.n} day${r.n === 1 ? '' : 's'}`;
    const h = r.handled,
      hn = h ? h.bids + h.press + h.meetings + h.desk : 0;
    if (!r.summary && hn)
      UI.toast(
        `${days} simulated. Your staff dealt with ${U.plural(hn, 'decision')}${h.sold ? `, selling ${U.plural(h.sold, 'player')}` : ''}: see the inbox for what they decided`,
        5000,
      );
    else if (!r.summary)
      UI.toast(
        r.stopped
          ? `Stopped after ${days}, as you asked`
          : r.done
            ? `${days} simulated`
            : r.natEve
              ? `Stopped after ${days}: your national team plays in the break ahead, so look at the squad`
              : r.natMatch
                ? `Stopped after ${days}: your national team has a match to play`
                : r.newOffer
                  ? `${days} simulated — a new job offer has arrived`
                  : r.winChange
                    ? `Stopped after ${days}: the transfer window has ${r.win0 ? 'closed' : 'opened'}`
                    : r.deadline
                      ? `Stopped after ${days}: it's deadline day`
                      : r.pending
                        ? `Stopped after ${days}: ${r.pendingText || 'a decision needs a reply'}`
                        : until === 'match'
                          ? `${days} simulated: your next match is today`
                          : `Stopped after ${days} (of ${r.days})`,
        r.pending ? 5000 : 3500,
      );
  };
  // The clubs that will join, each with a button to change its name, look, ground and rating before it does
  const expansionClubRows = (id, q) =>
    `<div style="margin-top:10px">${FM.Season.expansionClubs(id, q)
      .map(
        (r, i) =>
          `<div class="row small tap" data-act="expandEdit" data-id="${id}" data-i="${i}" style="padding:8px 0;border-top:1px solid var(--line);gap:8px"><span style="display:inline-block;width:18px;height:18px;border-radius:50%;background:linear-gradient(135deg,${esc(r[3])} 50%,${esc(r[4])} 50%);border:1px solid var(--line)"></span><span class="grow ellip"><b>${esc(r[0])}</b> <span class="dim">· ${esc(r[2])} · ${esc(r[7])}</span></span><span class="dim">${UI.ico('pen')}</span></div>`,
      )
      .join('')}</div>`;
  // A closed league can take new clubs at the start of the next season, with an expansion draft (FM.Season.runExpansions)
  UI.expansionCard = function (comp) {
    const Sea = FM.Season;
    if (!comp || !Sea.isClosed(comp.id) || (FM.S.settings && FM.S.settings.noLiveEdit)) return '';
    const max = Sea.expansionMax(comp.id),
      q = Sea.expansionQueued(comp.id);
    const draft = Sea.expansionDraft(comp.id);
    const chips = [0, 1, 2, 3]
      .filter((n) => n <= max)
      .map(
        (n) =>
          `<button class="chip ${q === n ? 'on' : ''}" data-act="expandSet" data-id="${comp.id}" data-n="${n}">${n ? `+${n}` : 'None'}</button>`,
      )
      .join('');
    const modes = `<div class="chips" style="flex-wrap:wrap;margin-top:8px"><button class="chip ${draft ? 'on' : ''}" data-act="expandMode" data-id="${comp.id}" data-d="1">With an expansion draft</button><button class="chip ${draft ? '' : 'on'}" data-act="expandMode" data-id="${comp.id}" data-d="0">No draft: start empty</button></div>`;
    return `<div class="card" style="margin-top:10px"><div class="row"><div class="h3 grow">Expansion</div><span class="tiny dim">${U.plural(comp.clubs.length, 'club')}</span></div>
      <div class="tiny dim" style="margin:4px 0 8px;line-height:1.5">${max ? `This league has no promotion or relegation, so it can grow. ${draft ? `Clubs added for the next season fill their squads in an expansion draft: each existing club protects its best twelve players and loses at most ${Sea.expansionSpec(comp.clubs.length, q || 1).maxLoss} of the rest${q ? '' : ' (for one new club; more clubs can mean more)'}: ${q ? `${U.plural(q, 'new club')} draft` : 'a new club drafts'} about ${U.plural(Sea.expansionSpec(comp.clubs.length, q || 1).size, 'player')}.` : 'Clubs added for the next season start with no players and no draft: they sign free agents and young players through the pre-season, and nobody is taken from the existing clubs.'}` : 'No expansion clubs are left for this league.'}</div>
      ${max ? `<div class="chips" style="flex-wrap:wrap">${chips}</div>${modes}` : ''}
      ${q ? expansionClubRows(comp.id, q) : ''}
      ${q ? `<div class="small" style="margin-top:8px">✓ ${U.plural(q, 'new club')} join at the start of next season, ${draft ? 'with a draft' : 'with no players and no draft'}.</div>` : ''}</div>`;
  };
  UI.acts.expandEdit = (d) => {
    const Sea = FM.Season,
      i = +d.i,
      r = Sea.expansionClubs(d.id, Sea.expansionQueued(d.id))[i];
    if (!r) return;
    const f = (id, label, v, extra = '') =>
      `<div style="flex:1;min-width:0"><div class="ng-label" style="margin-top:8px">${label}</div><input type="text" id="${id}" value="${esc(v ?? '')}" ${extra}></div>`;
    const idOpts = Object.entries(D.IDENTITY)
      .map(([k, v]) => `<option value="${k}" ${r[5] === k ? 'selected' : ''}>${esc(v.label)}</option>`)
      .join('');
    UI.sheet(
      `${f('xc-name', 'Name', r[0], 'maxlength="40"')}
      <div class="row" style="gap:8px">${f('xc-abbr', 'Short name (up to 5)', r[9], 'maxlength="5"')}${f('xc-nick', 'Nickname', r[10], 'maxlength="24"')}</div>
      <div class="row" style="gap:8px">${f('xc-city', 'Town', r[2], 'maxlength="32"')}${f('xc-ground', 'Ground', r[7], 'maxlength="40"')}</div>
      <div class="ng-label">Colours</div>
      <div class="row" style="gap:10px"><input type="color" id="xc-c1" value="${esc(r[3])}" style="width:64px;height:44px;padding:2px"><input type="color" id="xc-c2" value="${esc(r[4])}" style="width:64px;height:44px;padding:2px"></div>
      <div class="row" style="gap:8px"><div style="flex:1"><div class="ng-label" style="margin-top:8px">Capacity</div><input type="number" id="xc-cap" min="1000" max="120000" step="500" inputmode="numeric" value="${r[8]}"></div><div style="flex:1"><div class="ng-label" style="margin-top:8px">Reputation</div><input type="number" id="xc-rep" min="20" max="99" inputmode="numeric" value="${r[6]}"></div></div>
      <div class="ng-label">Identity</div><select id="xc-identity">${idOpts}</select>
      <div class="actions" style="margin-top:14px;gap:8px"><button class="btn pri grow" data-act="expandSave" data-id="${esc(d.id)}" data-i="${i}">Save</button><button class="btn" data-act="expandReroll" data-id="${esc(d.id)}" data-i="${i}">Try another club</button><button class="btn" data-act="expandReset" data-id="${esc(d.id)}" data-i="${i}">Back to the original</button></div>`,
      { title: 'Customise the new club', full: true },
    );
  };
  UI.acts.expandSave = (d) => {
    const v = (id) => ((document.getElementById(id) || {}).value || '').trim();
    const name = v('xc-name'),
      abbr = v('xc-abbr').toUpperCase();
    if (!name) return UI.toast('A club needs a name', 2500);
    if (D.isRude && (D.isRude(name) || D.isRude(abbr) || D.isRude(v('xc-nick'))))
      return UI.toast('That name contains a word the game will not use', 3000);
    if (Object.values(S().clubs).some((c) => c.name.toLowerCase() === name.toLowerCase()))
      return UI.toast('A club with that name already exists', 3000);
    const num = (id, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v(id) || 0)));
    FM.Season.customiseExpansion(d.id, +d.i, {
      name,
      abbr: abbr || undefined,
      nick: v('xc-nick'),
      city: v('xc-city'),
      ground: v('xc-ground'),
      c1: v('xc-c1'),
      c2: v('xc-c2'),
      cap: num('xc-cap', 1000, 120000),
      rep: num('xc-rep', 20, 99),
      identity: v('xc-identity'),
    });
    UI.save();
    UI.closeSheet();
    UI.render();
    UI.toast('Saved', 1500);
  };
  UI.acts.expandReroll = (d) => {
    if (!FM.Season.rerollExpansion(d.id, +d.i)) return UI.toast('No other club is waiting for this league', 2500);
    UI.save();
    UI.closeSheet();
    UI.render();
    UI.acts.expandEdit(d);
  };
  UI.acts.expandReset = (d) => {
    FM.Season.customiseExpansion(d.id, +d.i, null);
    UI.save();
    UI.closeSheet();
    UI.render();
  };
  UI.acts.expandMode = (d) => {
    const Sea = FM.Season;
    Sea.setExpansionDraft(d.id, d.d === '1');
    UI.save();
    UI.render();
  };
  UI.acts.expandSet = (d) => {
    FM.Season.queueExpansion(d.id, +d.n);
    UI.save();
    UI.render();
  };
  UI.acts.preview = () => FM.MatchView.preview();

  UI.afterDay = function (summary) {
    if (UI.checkAlerts) UI.checkAlerts(); // saved searches that alert you
    // the save the simulation worker packs after sending the day (a second later, off the main thread)
    FM.SimRunner.afterPack(() => UI.save());
    if (summary) UI.seasonReview(summary);
    UI.render();
    // Rendering marks feed items read; save that a moment later rather than blocking the screen now
    clearTimeout(UI._saveT);
    UI._saveT = setTimeout(() => UI.save(), 2500);
  };

  // Out of work: offers from clubs in your reputation range, time passing while you wait, the world's news
  function unemployedView() {
    if (UI.sub.feed === 'club' || UI.sub.feed === 'reply') UI.sub.feed = 'all';
    const s = S(),
      u = s.user,
      un = u.unemployed || {},
      now = FM.Season.dayIndex();
    const from = un.from && CL(un.from),
      fresh = un.since === s.year && s.day - (un.day || 0) <= 2;
    // (a national team is a job: with one, you are between clubs and not out of work)
    const nt = W.hasNationJob() && s.nteams[u.nation];
    const title =
      un.reason === 'sacked' && fresh
        ? "You've been sacked."
        : un.reason === 'start' && !u.stats.games
          ? nt
            ? `${nt.name} manager`
            : 'Your career starts here.'
          : nt
            ? `${nt.name} manager, between clubs`
            : 'Looking for your next job';
    const line =
      un.reason === 'sacked' && fresh && from
        ? `The board at ${esc(from.name)} have lost patience. Football is cruel — but your reputation still opens doors.`
        : un.reason === 'start' && !u.stats.games
          ? 'No club yet. Clubs in your reputation range will make offers — the struggling ones call first. Take one, or wait for a better one.'
          : nt
            ? `You manage ${esc(nt.name)}${from ? ` and have been without a club since leaving ${esc(from.name)}` : ' and have no club'}. Club offers arrive every few days and last about a week; you can take one and keep the national team.`
            : `Out of work${from ? ` since leaving ${esc(from.name)}` : ''}. Offers arrive every few days and last about a week.`;
    const fx = FM.Season.userFixture(); // a national team job carries on while you are between clubs
    const offers = (u.offers || []).filter((o) => CL(o.id));
    const card = (o) => {
      const c = CL(o.id),
        comp = s.comps[c.comp],
        obj = FM.Season.objectives(c)[0],
        days = Math.max(1, o.until - now);
      return `<div class="card"><div class="row">${C.crest(c, 42)}<div class="grow" style="min-width:0"><div class="b ellip">${esc(c.name)}</div><div class="small dim">${comp ? `${esc(comp.name)}${comp.table[c.id] && comp.table[c.id].p ? ` · ${U.ordinal(W.position(c.id))}` : ''}` : ''} · ${UI.ico(FM.Lore.identity(c.identity, c).icon)} ${esc(FM.Lore.identity(c.identity, c).label)}</div></div><span class="pill">Rep ${U.repText(c.rep)}</span></div>
        <div class="small muted" style="margin-top:8px;line-height:1.5">${esc(o.why === 'struggling' ? 'Struggling and wants a change.' : o.why === 'step up' ? 'A step up for you.' : 'A fresh start.')}${obj ? ` The board expect you to: ${esc(obj.text.toLowerCase())}.` : ''} Budget ${U.money(c.budget || 0)}.</div>
        <div class="row" style="margin-top:10px;gap:8px"><span class="tiny dim grow">Offer open for about ${days} day${days === 1 ? '' : 's'}</span><button class="btn sm" data-act="clubView" data-id="${c.id}">Look closer</button><button class="btn sm pri" data-act="takeJob" data-id="${c.id}">Accept</button></div></div>`;
    };
    return `<div class="hero" style="--c1:${U.heroShade(un.reason === 'sacked' && fresh ? '#5b0b12' : '#1b2533')};--c2:#0c1118"><div class="tag">${un.reason === 'sacked' && fresh ? 'Breaking' : nt ? 'National team job' : 'Out of work'}</div><div class="h1" style="margin:10px 0">${title}</div><div class="small" style="opacity:.85">${line}</div>
        <div class="small" style="opacity:.75;margin-top:8px">Reputation ${U.repText(u.rep)} · ${esc(u.badges)} licence${u.nation && s.nteams && s.nteams[u.nation] ? ` · ${esc(s.nteams[u.nation].name)} manager` : ''}</div>
        <div class="row" style="gap:8px;margin-top:14px">${fx ? '<button class="play grow" data-act="preview">▶︎ MATCHDAY</button>' : '<button class="play grow" data-act="advance">Advance ▶︎</button><button class="play grow" style="background:rgba(255,255,255,.14);color:#fff" data-act="skipToMatch">Wait for an offer</button>'}${'<button class="play sec" style="flex:none;width:auto;padding:14px 16px" data-act="simDaysAsk">Skip days</button>'}</div></div>
      <div class="sec"><div class="h3">${nt ? 'Club offers' : 'Job offers'}</div><span class="dim small">${offers.length ? `${offers.length} on the table` : ''}</span></div>
      ${offers.map(card).join('') || '<div class="empty">No offers right now. Keep waiting — clubs in your range will call.</div>'}
      ${UI.jobBoardHtml()}
      <div class="sec"><div class="h3">The Feed</div></div>
      ${chips('feed', [
        ['all', 'All'],
        ['stories', 'Stories'],
        ['following', 'Following'],
        ['world', 'World'],
        ['transfers', 'Transfers'],
      ])}
      ${UI.sub.feed === 'world' ? chips('wnews', WNEWS) : ''}
      ${feed()}`;
  }
  // A bigger club has come for you while you have a job (FM.Season.poachTick): Accept leaves your club for theirs
  UI.poachCards = function () {
    const s = S(),
      c = club(),
      now = FM.Season.dayIndex();
    return (s.user.poach || [])
      .filter((o) => CL(o.id) && o.until > now)
      .map((o) => {
        const t = CL(o.id),
          comp = s.comps[t.comp],
          days = Math.max(1, o.until - now);
        return `<div class="card"><div class="row">${C.crest(t, 42)}<div class="grow" style="min-width:0"><div class="tiny dim">JOB OFFER · THEY WANT YOU</div><div class="b ellip">${esc(t.name)}</div><div class="small dim">${comp ? esc(UI.cname(comp)) : ''} · ${UI.ico(FM.Lore.identity(t.identity, t).icon)} ${esc(FM.Lore.identity(t.identity, t).label)}</div></div><span class="pill">Rep ${U.repText(t.rep)}</span></div>
        <div class="small muted" style="margin-top:8px;line-height:1.5">A step up from ${esc(c.name)}.${t.budget ? ` Budget ${U.money(t.budget)}.` : ''} Say yes and you leave ${esc(c.name)} at once.</div>
        <div class="row" style="margin-top:10px;gap:8px"><span class="tiny dim grow">${U.plural(days, 'day')} left</span><button class="btn sm" style="min-height:44px" data-act="clubView" data-id="${t.id}">Look closer</button><button class="btn sm" style="min-height:44px" data-act="poachNo" data-id="${t.id}">Decline</button><button class="btn sm pri" style="min-height:44px" data-act="poachAsk" data-id="${t.id}">Accept</button></div></div>`;
      })
      .join('');
  };
  UI.acts.poachAsk = (d) => {
    const c = club(),
      t = CL(d.id);
    if (!c || !t) return;
    UI.sheet(
      `<div class="small" style="line-height:1.5">Leave <b>${esc(c.name)}</b> to manage <b>${esc(t.name)}</b>? ${esc(c.name)} appoint a successor, your promises and plans there end, and the fans and board there will not forget it. You keep any national team job.</div>
      <div class="row" style="gap:8px;margin-top:14px"><button class="btn grow" data-act="closeSheet">Stay</button><button class="btn grow pri" data-act="poachDo" data-id="${t.id}">Take the job</button></div>`,
      { title: `Join ${t.name}?` },
    );
  };
  UI.acts.poachDo = (d) => {
    const s = S(),
      from = club(),
      o = (s.user.poach || []).find((x) => x.id === d.id);
    if (!from || !o || !CL(d.id)) return UI.closeAllSheets();
    const target = CL(d.id);
    W.goUnemployed('poached');
    W.takeCharge(target.id, s.user.name, false);
    W.topUpFullSquads(); // (a league that was Minimal is Full now: its squads fill up to the bigger size)
    s.user.poachCool = FM.Season.dayIndex() + 60;
    FM.Stories.share({
      kicker: 'NEW JOB',
      title: `${s.user.name} leaves ${from.name} for ${target.name}`,
      sub: `${from.name} will appoint a successor.`,
      big: 'handshake',
      clubId: target.id,
    });
    UI.closeAllSheets();
    UI.tab = 'home';
    UI.sub.feed = 'club';
    UI.save();
    UI.render();
    UI.toast(`Welcome to ${target.name}`);
  };
  UI.acts.poachNo = (d) => {
    const s = S(),
      c = club();
    if (!c) return;
    s.user.poach = (s.user.poach || []).filter((x) => x.id !== d.id);
    s.user.poachCool = FM.Season.dayIndex() + 45;
    c.boardConf = U.clamp(c.boardConf + 3, 0, 100); // (the board hear that you turned a bigger club down)
    c.fanMood = U.clamp(c.fanMood + 2, 0, 100);
    UI.save();
    UI.render();
    UI.toast(`You turned ${CL(d.id) ? CL(d.id).name : 'them'} down. The board are pleased.`);
  };
  // The job board: clubs that are looking for a manager, and your applications (Sea.jobBoard, Sea.applyForJob)
  UI.jobBoardHtml = function () {
    const s = S(),
      u = s.user,
      now = FM.Season.dayIndex(),
      apps = (u.apps || []).filter((a) => CL(a.id)),
      board = FM.Season.jobBoard();
    const odds = (c) => {
      const p = FM.Season.jobOdds(c);
      return p >= 0.6 ? 'a good chance' : p >= 0.35 ? 'a fair chance' : 'a long shot';
    };
    const row = (c) => {
      const comp = s.comps[c.comp],
        gate = FM.Season.jobGate(c);
      return `<div class="row" style="padding:8px 0;border-top:1px solid var(--line);gap:10px">${C.crest(c, 34)}<div class="grow" style="min-width:0;overflow-wrap:anywhere"><div class="b">${esc(c.name)}</div><div class="tiny dim">${comp ? esc(comp.name) : ''} · ${gate.ok ? odds(c) : esc(gate.why)}${c.boardConf < 45 ? ' · the board want a change' : ''}</div></div><button class="btn sm" data-act="clubView" data-id="${c.id}">Look</button><button class="btn sm pri" ${gate.ok && apps.length < 3 ? '' : 'disabled style="opacity:.4"'} data-act="jobApply" data-id="${c.id}">Apply</button></div>`;
    };
    return `<div class="sec"><div class="h3">Job board</div><span class="dim small">${U.plural(board.length, 'club')} looking</span></div>
      ${apps.length ? `<div class="card"><div class="tiny dim">YOUR APPLICATIONS (${apps.length} of 3)</div>${apps.map((a) => `<div class="row small" style="padding:6px 0"><span class="grow">${esc(CL(a.id).name)}</span><span class="dim">reply in ${Math.max(1, a.reply - now)} day${a.reply - now <= 1 ? '' : 's'}</span></div>`).join('')}</div>` : ''}
      <div class="card" style="padding-top:4px;padding-bottom:4px">${board.map(row).join('') || '<div class="empty">No club is looking in your range just now. The board is refreshed every week.</div>'}</div>`;
  };
  UI.acts.jobApply = (d) => {
    const r = FM.Season.applyForJob(d.id);
    UI.toast(r.msg, 3500);
    UI.save();
    UI.render();
  };
  // Taking a job starts with the board's interview (three questions): the answers decide the start, and a doubtful board's terms can be left
  UI._iv = null;
  UI.acts.takeJob = (d) => {
    if (!CL(d.id)) return;
    UI._iv = { id: d.id, a: {}, res: null };
    UI.interviewSheet();
  };
  UI.interviewSheet = function () {
    const iv = UI._iv,
      c = CL(iv.id),
      Pe = FM.People;
    const body = iv.res
      ? `<div class="small" style="line-height:1.55">${esc(iv.res.text)}</div>
        <div class="actions" style="margin-top:14px"><button class="btn pri block" data-act="ivAccept">${iv.res.outcome === 'doubtful' ? 'Take the job on their terms' : 'Take the job'}</button><button class="btn block" data-act="closeSheet">${iv.res.outcome === 'doubtful' ? 'Walk away' : 'Not yet'}</button></div>`
      : `<div class="tiny dim" style="margin-bottom:8px;line-height:1.5">${esc(c.name)}'s board want to hear from you before they decide how the job starts.</div>${Pe.INTERVIEW.map(
          (q) =>
            `<div class="h3" style="margin-top:12px">${esc(q.q)}</div><div class="col" style="gap:6px;margin-top:6px">${q.opts
              .map(
                ([k, t]) =>
                  `<button class="btn sm ${iv.a[q.id] === k ? 'pri' : ''}" style="text-align:left;white-space:normal" data-act="ivPick" data-q="${q.id}" data-k="${k}">${esc(t)}</button>`,
              )
              .join('')}</div>`,
        ).join(
          '',
        )}<div class="actions" style="margin-top:14px"><button class="btn pri block" data-act="ivAnswer" ${Object.keys(iv.a).length < Pe.INTERVIEW.length ? 'disabled' : ''}>Answer the board</button></div>`;
    UI.closeAllSheets();
    UI.sheet(body, { title: `Interview: ${c.name}` });
  };
  UI.acts.ivPick = (d) => {
    UI._iv.a[d.q] = d.k;
    UI.interviewSheet();
  };
  UI.acts.ivAnswer = () => {
    const iv = UI._iv;
    iv.res = FM.People.interviewResult(CL(iv.id), iv.a);
    UI.interviewSheet();
  };
  UI.acts.ivAccept = () => {
    const iv = UI._iv;
    if (!iv || !iv.res) return;
    UI.acts.takeJobGo({ id: iv.id });
    FM.People.interviewApply(CL(iv.id), iv.res);
    UI._iv = null;
    UI.save();
    UI.render();
  };
  UI.acts.takeJobGo = (d) => {
    const s = S(),
      prev = s.user.unemployed || {},
      from = prev.from && CL(prev.from);
    if (!CL(d.id)) return;
    W.takeCharge(d.id, s.user.name, false);
    W.topUpFullSquads(); // (a league that was Minimal is Full now: its squads fill up to the bigger size)
    FM.Stories.share({
      kicker: 'NEW JOB',
      title: `${s.user.name} takes over at ${CL(d.id).name}`,
      sub: from ? `A fresh start after leaving ${from.name}.` : 'The first job of a new career.',
      big: 'handshake',
      clubId: d.id,
    });
    UI.closeAllSheets();
    UI.tab = 'home';
    UI.sub.feed = 'club';
    UI.save();
    UI.render();
    UI.toast(`Welcome to ${CL(d.id).name}`);
  };

  // ---------- Share story as image ----------
  UI.shareStory = async function (n) {
    const c = CL(n.clubId) || club() || NOCLUB;
    const cv = document.createElement('canvas');
    cv.width = 1080;
    cv.height = 1350;
    const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, 1080, 1350);
    g.addColorStop(0, c.colors[0]);
    g.addColorStop(0.5, c.colors[0]);
    g.addColorStop(1, c.colors[1]);
    x.fillStyle = g;
    x.fillRect(0, 0, 1080, 1350);
    x.save();
    x.rotate(-0.4);
    x.fillStyle = 'rgba(255,255,255,.06)';
    for (let i = -20; i < 40; i++) x.fillRect(i * 110, -600, 50, 3000);
    x.restore();
    const sh = x.createLinearGradient(0, 400, 0, 1350);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,.75)');
    x.fillStyle = sh;
    x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = '#fff';
    x.fillRect(60, 60, 40 + n.kicker.length * 26, 64);
    x.fillStyle = '#0b0f14';
    x.font = '900 34px Inter, sans-serif';
    x.fillText(n.kicker, 80, 105);
    x.fillStyle = '#fff';
    x.font = '900 260px "Barlow Condensed", Impact, sans-serif';
    if (UI.ICONS[n.big]) x.drawImage(await UI.icoImage(n.big, '#ffffff', 300), 60, 560, 300, 300);
    else x.fillText(n.big, 60, 830);
    x.font = '800 84px "Barlow Condensed", Impact, sans-serif';
    const wrap = (t, maxW, lh, y) => {
      const words = t.toUpperCase().split(' ');
      let line = '';
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (x.measureText(test).width > maxW && line) {
          x.fillText(line, 60, y);
          y += lh;
          line = w;
        } else line = test;
      }
      x.fillText(line, 60, y);
      return y;
    };
    let y = wrap(n.title, 960, 84, 960);
    x.font = '500 38px Inter, sans-serif';
    x.globalAlpha = 0.9;
    const words = n.sub.split(' ');
    let line = '';
    y += 70;
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (x.measureText(t).width > 960 && line) {
        x.fillText(line, 60, y);
        y += 50;
        line = w;
      } else line = t;
    }
    x.fillText(line, 60, y);
    x.globalAlpha = 0.85;
    x.font = '800 30px Inter, sans-serif';
    x.fillText('TOUCHLINE STORIES', 60, 1290);
    x.textAlign = 'right';
    x.fillText(`${c.name} · ${n.year || S().year}`, 1020, 1290);
    cv.toBlob(async (blob) => {
      const r = await FM.Native.shareFile({ blob, name: 'touchline-story.png', type: 'image/png', title: n.title });
      if (r === 'saved') UI.toast('Story image saved');
    });
  };

  // ======================= SQUAD =======================
  UI.screens.squad = function () {
    const tab = UI.sub.squad;
    return (
      chips('squad', [
        ['list', 'Squad'],
        ['tactics', 'Tactics'],
        ['academy', 'Academy'],
        ['depth', 'Depth'],
        ['training', 'Training'],
        ['analytics', 'Analytics'],
        ['promises', 'Promises'],
      ]) +
      (tab === 'tactics'
        ? tacticsView()
        : tab === 'academy'
          ? academyView()
          : tab === 'depth'
            ? UI.depthView()
            : tab === 'training'
              ? UI.trainingView()
              : tab === 'analytics'
                ? UI.analyticsView()
                : tab === 'promises'
                  ? UI.promisesView()
                  : squadView())
    );
  };
  const SQ_DEFAULT = () => ({
    text: '',
    pos: [],
    age: 'any',
    nat: 'any',
    reg: 'any',
    contract: 'any',
    foot: 'any',
    level: 'any',
  });
  // Registration status of a player at your club, for the squad filter: what counts as a foreign, non-EU, Asian or ASEAN place,
  // and who is homegrown (the league's own rules where the world uses them: FM.Reg)
  const SQ_REG = {
    any: ['Any status', () => true],
    foreign: ['Counts as foreign / non-EU', (p, c) => !!FM.Reg.tag(p, c)],
    nonEU: ['Non-EU', (p, c) => FM.Reg.nonEU(p, c)],
    eu: ['EU passport', (p) => FM.Reg.isEU(p)],
    asian: ['Foreign Asian', (p, c) => !W.holdsPassport(p, c.nat) && W.citizenships(p).some(FM.Reg.isAsian)],
    asean: [
      'Foreign ASEAN',
      (p, c) => !W.holdsPassport(p, c.nat) && W.citizenships(p).some((n) => FM.Reg.ASEAN.has(n)),
    ],
    african: [
      'Foreign African',
      (p, c) =>
        !W.holdsPassport(p, c.nat) &&
        W.citizenships(p).some((n) => FM.D.NATIONS[n] && FM.D.NATIONS[n].region === 'AFR'),
    ],
    american: [
      'Foreign South / North American',
      (p, c) =>
        !W.holdsPassport(p, c.nat) &&
        W.citizenships(p).some((n) => FM.D.NATIONS[n] && ['SAM', 'NAM'].includes(FM.D.NATIONS[n].region)),
    ],
    homegrown: ['Homegrown', (p, c) => FM.Reg.homegrown(p, c.nat)],
    notHome: ['Not homegrown', (p, c) => !FM.Reg.homegrown(p, c.nat)],
    dual: ['Dual nationals', (p) => W.citizenships(p).length > 1],
  };
  UI._sq = { sort: 'pos', filter: 'all', stat: false, alt: false, rev: false, more: false, ...SQ_DEFAULT() };
  // which sorts run low to high by themselves (the rest high to low); the arrow button turns either around
  const SQ_ASC = new Set(['fit', 'age', 'contract']);
  const SQ_SORT = {
    pos: ['Position', (a, b) => b.ca - a.ca],
    ca: ['Ability', (a, b) => b.ca - a.ca],
    pa: ['Potential', (a, b) => b.pa - a.pa || b.ca - a.ca],
    fit: ['Fitness', (a, b) => a.fitness - b.fitness],
    age: ['Age', (a, b) => W.age(a) - W.age(b)],
    wage: ['Wage', (a, b) => b.wage - a.wage],
    value: ['Value', (a, b) => b.value - a.value],
    rep: ['Reputation', (a, b) => W.rep(b) - W.rep(a) || b.ca - a.ca],
    apps: ['Appearances', (a, b) => (b.season.apps || 0) - (a.season.apps || 0) || b.ca - a.ca],
    goals: [
      'Goals',
      (a, b) => (b.season.goals || 0) - (a.season.goals || 0) || (b.season.ast || 0) - (a.season.ast || 0),
    ],
    contract: ['Contract', (a, b) => a.contract - b.contract || b.ca - a.ca],
    form: [
      'Form',
      (a, b) => (b.form.length ? U.avg(b.form.slice(-5)) : 0) - (a.form.length ? U.avg(a.form.slice(-5)) : 0),
    ],
  };
  const SQ_FILTER = {
    all: ['All', () => true],
    xi: ['Starting XI', (p, xi) => xi.has(p.id)],
    avail: ['Available', (p) => W.available(p)],
    out: ['Injured / banned', (p) => !W.available(p)],
    tired: ['Tired (<75%)', (p) => p.fitness < 75],
    expiring: ['Contract ending', (p) => p.contract <= S().year + 1],
    young: ['21 & under', (p) => W.age(p) <= 21],
    loan: ['On loan to us', (p) => !!p.loan],
    listed: ['Listed', (p) => !!(p.listed || p.loanListed)],
    bench: ['Out of the squad', (p, xi, bench) => !xi.has(p.id) && !bench.has(p.id)],
  };
  const SQ_AGE = {
    any: ['Any age', () => true],
    u21: ['≤21', (a) => a <= 21],
    mid: ['22–26', (a) => a >= 22 && a <= 26],
    prime: ['27–31', (a) => a >= 27 && a <= 31],
    old: ['32+', (a) => a >= 32],
  };
  // the extra filters of the squad screen, all at once: name, positions, age, nationality, contract, foot and role
  const sqActive = () => {
    const q = UI._sq;
    return (
      (q.filter !== 'all') +
      (q.text.trim() !== '') +
      (q.pos.length > 0) +
      ['age', 'nat', 'reg', 'contract', 'foot', 'level'].filter((k) => q[k] !== 'any').length
    );
  };
  UI.acts.sqText = (d, el) => {
    UI._sq.text = el.value;
    clearTimeout(UI._sqT);
    UI._sqT = setTimeout(() => {
      UI.render();
      const i = document.querySelector('[data-input="sqText"]');
      if (i) {
        i.focus();
        i.setSelectionRange(i.value.length, i.value.length);
      }
    }, 250);
  };
  UI.acts.sqSet = (d) => {
    UI._sq[d.k] = d.v;
    UI.render();
  };
  UI.acts.sqSel = (d, el) => {
    UI._sq[d.k] = el.value;
    UI.render();
  };
  UI.acts.sqPos = (d) => {
    const q = UI._sq;
    q.pos = d.v === 'any' ? [] : q.pos.includes(d.v) ? q.pos.filter((x) => x !== d.v) : [...q.pos, d.v];
    UI.render();
  };
  UI.acts.sqPosGroup = (d) => {
    const q = UI._sq,
      grp = D.POS.filter((x) => D.POS_GROUP[x] === d.v);
    q.pos = grp.every((x) => q.pos.includes(x))
      ? q.pos.filter((x) => !grp.includes(x))
      : [...new Set([...q.pos, ...grp])];
    UI.render();
  };
  UI.acts.sqSheet = () => {
    UI._sqOpen = true;
    UI.sheet(UI._sqSheetHtml(), { title: 'Sort & filter', onClose: () => (UI._sqOpen = false) });
  };
  UI.acts.sqMore = () => {
    UI._sq.more = !UI._sq.more;
    UI.render();
  };
  UI.acts.sqReset = () => {
    Object.assign(UI._sq, SQ_DEFAULT(), { filter: 'all' });
    UI.render();
  };
  // His standout stat in words, against the players in his position in his league (blank when you know too little of
  // him to say, or nothing stands out): " · Finishing: outstanding"
  UI.standout = (p) => {
    if (!(W.ownPlayer(p) || FM.Scouting.know(p.id) >= 40)) return '';
    const r = FM.Scouting.peers(p),
      top = r.best[0],
      low = r.worst[0];
    const pick = top && (!low || top.pct - 50 >= 50 - low.pct) ? top : low;
    if (!pick) return '';
    const w = FM.Scouting.wordPct(pick.pct);
    const label = D.ATTR_LABEL[pick.k] || pick.k;
    return ` · <span style="${w.cls ? `color:var(--${w.cls})` : ''}">${esc(label)}: ${w.word.toLowerCase()}</span>`;
  };
  UI.acts.sqAlt = () => {
    UI._sq.alt = !UI._sq.alt;
    UI.render();
  };
  UI.acts.sqStat = () => {
    UI._sq.stat = !UI._sq.stat;
    UI.render();
  };
  UI.acts.sqRev = () => {
    UI._sq.rev = !UI._sq.rev;
    UI.render();
  };
  UI.acts.sqSort = (d) => {
    UI._sq.sort = d.v;
    UI.render();
  };
  UI.acts.sqFilter = (d) => {
    UI._sq.filter = d.v;
    UI.render();
  };
  // Contract end: highlighted in the final season, amber with one season to go
  // Shown first on the line (rows truncate at the end); ordinary contract years only when sorting by contract
  const contractTag = (p, all) => {
    const y = S().year;
    return p.loan
      ? ''
      : p.contract <= y
        ? `<span class="tiny b" style="color:var(--bad)">… Expires</span>`
        : p.contract === y + 1
          ? `<span class="tiny b" style="color:var(--warn)">to ${p.contract}</span>`
          : all
            ? `<span class="tiny dim">to ${p.contract}</span>`
            : '';
  };
  const sqMore = (q) => {
    const sel = (k, opts) =>
      `<select data-input="sqSel" data-k="${k}" style="flex:1;min-width:0;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink)">${opts.map(([v, l]) => `<option value="${v}" ${q[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    return `<div class="row" style="gap:6px;margin-top:6px">${sel('nat', [
      ['any', 'Any nationality'],
      ['home', 'Homegrown nationals'],
      ['foreign', 'Foreign players'],
    ])}${sel(
      'reg',
      Object.entries(SQ_REG).map(([k, v]) => [k, v[0]]),
    )}</div>
      <div class="row" style="gap:6px;margin-top:6px">${sel('contract', [
        ['any', 'Any contract'],
        ['now', 'Ends this season'],
        ['next', 'Ends within a year'],
        ['long', 'Three years or more'],
      ])}</div>
      <div class="row" style="gap:6px;margin-top:6px">${sel('level', [
        ['any', 'Any role'],
        ['xi', 'Starting XI'],
        ['rotation', 'Rotation players'],
        ['prospect', 'Prospects (21 and under)'],
        ['surplus', 'Surplus: outside the squad'],
      ])}${sel('foot', [
        ['any', 'Any foot'],
        ['Left', 'Left foot'],
        ['Right', 'Right foot'],
        ['Both', 'Two-footed'],
      ])}</div>`;
  };
  function squadView() {
    const sq = W.squad(club().id),
      q = UI._sq;
    const groups = [
      ['GK', 'Goalkeepers'],
      ['DEF', 'Defenders'],
      ['MID', 'Midfielders'],
      ['ATT', 'Attackers'],
    ];
    const { xi } = W.pickXI(club().id, S().user.tactic);
    const starters = new Set(xi.filter(Boolean).map((p) => p.id));
    const foreign = sq.filter((p) => FM.Reg.isForeign(p, club())).length; // (no passport of the club's nation: a dual national is not foreign)
    const expiring = sq.filter((p) => !p.loan && p.contract <= S().year).length;
    const extra = (p) =>
      `${p.loan && p.loan.from && CL(p.loan.from) ? ` · <span style="color:var(--acc)">on loan from ${esc(CL(p.loan.from).name)}</span>` : ''}${q.sort === 'wage' ? ` · ${U.money(p.wage)}/wk` : ''}${q.sort === 'pa' ? ` · potential ${C.starText(p.pa, p.pos)}` : ''}${starters.has(p.id) ? ' · <span style="color:var(--acc)">XI</span>' : ''}${q.alt ? altLine(p) : ''}${q.stat ? UI.standout(p) : ''}${p.form.length ? ' · ' + U.avg(p.form.slice(-5)).toFixed(1) + ' avg' : ''}`;
    const benchIds = new Set(
      W.pickXI(club().id, S().user.tactic)
        .bench.filter(Boolean)
        .map((p) => p.id),
    );
    const t = q.text.trim().toLowerCase(),
      xiAvg = U.avg(xi.filter(Boolean), (p) => p.ca);
    const keep = (p) => {
      if (!SQ_FILTER[q.filter][1](p, starters, benchIds)) return false;
      if (t && !(W.name(p) + ' ' + p.nat).toLowerCase().includes(t)) return false;
      if (q.pos.length && !q.pos.includes(p.pos)) return false;
      if (!SQ_AGE[q.age][1](W.age(p))) return false;
      if (q.nat === 'home' && p.nat !== club().nat) return false;
      if (q.nat === 'foreign' && p.nat === club().nat) return false;
      if (q.reg !== 'any' && !SQ_REG[q.reg][1](p, club())) return false;
      if (q.contract === 'now' && !(!p.loan && p.contract <= S().year)) return false;
      if (q.contract === 'next' && !(!p.loan && p.contract <= S().year + 1)) return false;
      if (q.contract === 'long' && !(!p.loan && p.contract >= S().year + 3)) return false;
      if (q.foot !== 'any' && p.foot !== q.foot) return false;
      if (q.level === 'xi' && !starters.has(p.id)) return false;
      if (q.level === 'rotation' && !(!starters.has(p.id) && p.ca >= xiAvg - 6)) return false;
      if (q.level === 'prospect' && !(W.age(p) <= 21 && p.pa >= xiAvg)) return false;
      if (q.level === 'surplus' && !(!starters.has(p.id) && !benchIds.has(p.id) && p.ca < xiAvg - 6)) return false;
      return true;
    };
    const list = sq.filter(keep).sort(SQ_SORT[q.sort][1]);
    if (q.rev && q.sort !== 'pos') list.reverse();
    const asc = SQ_ASC.has(q.sort) !== !!(q.rev && q.sort !== 'pos');
    const chipsRow = (act, cur, map, label = '', more = '') =>
      `<div class="chips noswipe">${label ? `<span class="chip-lbl">${label}</span>` : ''}${Object.entries(map)
        .map(
          ([k, [l]]) => `<button class="chip ${cur === k ? 'on' : ''}" data-act="${act}" data-v="${k}">${l}</button>`,
        )
        .join('')}${more}</div>`;
    const body =
      q.sort === 'pos'
        ? groups
            .map(([g, l]) => {
              const ps = list.filter((p) => D.POS_GROUP[p.pos] === g);
              return ps.length
                ? `<div class="sec"><div class="h3">${l}</div><span class="dim small">${ps.length}</span></div><div class="card flat list" style="padding:4px 12px">${ps.map((p) => C.playerRow(p, extra(p), contractTag(p, q.sort === 'contract'))).join('')}</div>`
                : '';
            })
            .join('')
        : `<div class="card flat list" style="padding:4px 12px">${list.map((p) => C.playerRow(p, extra(p), contractTag(p, q.sort === 'contract'))).join('')}</div>`;
    // the sort and filter controls live in a sheet; it is rebuilt after every change
    UI._sqSheetHtml = () =>
      `${chipsRow('sqSort', q.sort, SQ_SORT, 'Sort', q.sort === 'pos' ? '' : `<button class="chip on" data-act="sqRev" title="Reverse the order">${asc ? '↑ Low to high' : '↓ High to low'}</button>`)}${chipsRow('sqFilter', q.filter, SQ_FILTER, 'Show', `<button class="chip ${q.stat ? 'on' : ''}" data-act="sqStat">Stats in words</button><button class="chip ${q.alt ? 'on' : ''}" data-act="sqAlt">Other positions</button>`)}
      <div class="chips noswipe">${Object.entries(SQ_AGE)
        .map(
          ([k, [l]]) =>
            `<button class="chip ${q.age === k ? 'on' : ''}" data-act="sqSet" data-k="age" data-v="${k}">${l}</button>`,
        )
        .join('')}</div>
      <div class="tiny dim" style="margin:8px 0 2px">Positions</div>${UI.posFilter(q.pos, 'sqPos', 'sqPosGroup')}
      ${sqMore(q)}
      <div class="row" style="gap:8px;margin-top:12px"><span class="small dim grow">${list.length} of ${U.plural(sq.length, 'player')}</span>${sqActive() ? '<button class="btn sm" data-act="sqReset">Clear filters</button>' : ''}<button class="btn sm pri" data-act="closeSheet">Done</button></div>`;
    return `<div class="row small dim" style="margin:0 2px 8px"><span>${U.plural(sq.length, 'player')}</span><span>·</span><span>Wages ${U.money(U.sum(sq, (p) => p.wage))}/wk</span><span class="grow"></span><span>Foreign ${foreign}${FM.Reg.real() ? '' : ` (${W.foreignLimitText()} in squad)`}</span></div>${UI.regLine(club())}
      ${expiring ? `<button class="warnline tap" style="width:100%;text-align:left;border:0" data-act="sqFilter" data-v="expiring">… ${expiring} contract${expiring === 1 ? '' : 's'} expire this season — unsigned players leave on a free. Show them ›</button>` : ''}
      ${UI.trialistsCard ? UI.trialistsCard() : ''}
      <input type="text" placeholder="Search your squad…" value="${esc(q.text)}" data-input="sqText" aria-label="Search your squad" style="width:100%;min-height:44px;padding:10px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);margin-bottom:4px">
      ${UI.posFilter(q.pos, 'sqPos', 'sqPosGroup', true)}
      <div class="row" style="margin:6px 0 8px;gap:6px"><button class="btn sm" data-act="sqSheet">Sort &amp; filter${sqActive() ? ` (${sqActive()})` : ''}</button><span class="tiny dim grow">${sqActive() ? `${list.length} of ${U.plural(sq.length, 'player')}` : `Sorted by ${SQ_SORT[q.sort][0].toLowerCase()}`}</span>${sqActive() ? `<button class="btn sm" data-act="sqReset">Clear</button>` : ''}</div>
      ${list.length ? body : '<div class="empty">No players match these filters.</div>'}
      ${(() => {
        // your players out on loan stay on the squad screen, with the club they are at
        const out = Object.values(S().players).filter(
          (p) => p.loan && p.loan.from === club().id && p.clubId && p.clubId !== club().id && !p.retired,
        );
        return out.length
          ? `<div class="sec"><div class="h3">Out on loan</div><span class="dim small">${out.length}</span></div><div class="card flat list" style="padding:4px 12px">${out.map((p) => C.playerRow(p, p.season && p.season.apps ? ` · ${U.plural(p.season.apps, 'game')} so far` : '', `<span class="pill acc" title="Loaned out to ${esc(CL(p.clubId).name)}">Loaned out</span>`)).join('')}</div>`
          : '';
      })()}`;
  }
  // a change made inside the sheet shows in the sheet too
  ['sqSort', 'sqFilter', 'sqSet', 'sqSel', 'sqPos', 'sqPosGroup', 'sqStat', 'sqAlt', 'sqRev', 'sqReset'].forEach(
    (k) => {
      const f = UI.acts[k];
      if (!f) return;
      UI.acts[k] = (...a) => {
        f(...a);
        const body = UI._sqOpen && document.querySelector('.sheet-wrap .sh-body');
        if (body && UI._sqSheetHtml) body.innerHTML = UI._sqSheetHtml();
      };
    },
  );
  function academyView() {
    const c = club();
    const grads = W.squad(c.id).filter((p) => p.youth === c.id);
    return `<div class="card"><div class="row"><div class="grow"><div class="h3">Youth Academy</div><div class="small dim">Level ${c.facilities.academy} · Intake arrives around matchday ${Math.round(((D.YOUTH_ROUND + 1) / 22) * (FM.S.comps[c.comp] && FM.S.comps[c.comp].fixtures ? FM.S.comps[c.comp].fixtures.length : 22))}</div></div><div class="lvl">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= c.facilities.academy ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="small muted" style="margin-top:8px">Academy graduates in squad: <b>${grads.length}</b> · Youth debuts under you: <b>${S().user.stats.youthDebuts}</b></div></div>
      ${UI.youthHub ? UI.youthHub(c) : ''}
      ${UI.youthSides(c)}`;
  }

  // ---------- Tactics ----------
  // The tactic being edited: Plan A (the one matches start with) or Plan B (switch to it in a match)
  // (a national team's squad screen, in the Nations tab, edits the nation's own tactic and squad with the same editor)
  const natCtx = () => (UI.tab === 'ntsquad' && S().user.nation ? S().nteams[S().user.nation] : null);
  const ctxClub = () => natCtx() || club();
  const sqOf = (c) => (c.sim === 'nation' ? FM.Intl.squad(c.code) : W.squad(c.id));
  const TT = () => (natCtx() ? natCtx().tactic : UI._planB ? W.secondTactic() : S().user.tactic);
  UI.tacticsView = () => tacticsView();
  function tacticsView() {
    const T = TT(),
      c = ctxClub();
    const slots = D.FORMATIONS[T.formation];
    const { xi, bench } = W.pickXI(c.id, T);
    const sel = UI._slot;
    const arm = FM.Matchday.armband(
      { club: c },
      xi.filter(Boolean).map((p) => ({ p })),
    );
    const dots = slots
      .map((s, i) => {
        const p = xi[i];
        const fit = p ? W.fitAt(p, s.t, s, T.roles[i]) : 0;
        return `<div class="slot-dot ${sel === i ? 'sel' : ''}" style="left:${U.clamp(s.y * 100, 11, 89)}%;top:${s.t === 'GK' ? 90 : Math.min(74, 13 + (1 - (s.x - 0.04) / 0.76) * 70)}%" data-act="slot" data-i="${i}"><div class="d" style="background:${c.colors[0]};color:${U.ink(c.colors[0])};${fit < 0.8 ? 'border-color:var(--warn)' : ''}">${p ? (c.sim === 'nation' ? FM.Intl.stars : W.stars)(W.slotOverall(p, s.t, s, T.roles[i]), s.t) : '—'}</div><div class="n">${p && p === arm ? '<b class="capt">C</b>' : ''}${p ? esc(p.ln) : 'Empty'}</div>${p ? `<div class="fr"><div class="f"><i style="width:${Math.round(p.fitness)}%;background:${C.fitColor(p.fitness)}"></i></div><span style="color:${C.fitColor(p.fitness)}">${Math.round(p.fitness)}%</span></div>` : ''}<div class="r" title="${esc(D.slotLabel(s))} · ${esc(T.roles[i])}">${(D.slotLabel(s) + T.roles[i]).length > 11 ? '' : `${D.slotLabel(s)} · `}${esc(T.roles[i])}</div></div>`;
      })
      .join('');
    const seg = (k, vals) =>
      `<div class="seg" style="margin-top:6px">${vals.map((v) => `<button class="${T[k] === v ? 'on' : ''}" data-act="tac" data-k="${k}" data-v="${v}">${v.replace(' Press', '').replace(' Block', '')}</button>`).join('')}</div>`;
    const planB = !!UI._planB,
      A = S().user.tactic,
      B = S().user.tactic2;
    const plans = `<div class="seg" style="margin-bottom:6px"><button class="${planB ? '' : 'on'}" data-act="tacPlan" data-v="A">Plan A · ${Math.round(A.fam ?? 60)}%</button><button class="${planB ? 'on' : ''}" data-act="tacPlan" data-v="B">Plan B${B ? ` · ${Math.round(B.fam ?? 40)}%` : ''}</button></div>
      <div class="tiny dim" style="margin:0 2px 10px">${planB ? 'Plan B: switch to it during a match from Tactics. It has its own familiarity, which grows when you use it.' : 'Plan A starts every match. Set up a Plan B to switch to during a match (a chase, or shutting up shop).'}${planB ? ` <button class="btn sm" data-act="swapPlans">Make Plan B the starting plan</button>` : ''}</div>${
        planB
          ? `<div class="chips" style="margin:-4px 0 10px;flex-wrap:wrap"><span class="chip-lbl">Suggest it before</span>${Object.entries(
              W.PLAN_WHEN,
            )
              .map(
                ([k, label]) =>
                  `<button class="chip ${B && B.when === k ? 'on' : ''}" style="min-height:44px" data-act="planWhen" data-v="${k}">${label}</button>`,
              )
              .join('')}</div>`
          : ''
      }${S().user.swapBack ? '<div class="warnline" style="margin-bottom:10px">The next match starts with Plan B, shown here as Plan A until it is over.</div>' : ''}`;
    return `${natCtx() ? '' : plans}<div class="chips">${Object.keys(D.FORMATIONS)
      .map(
        (f) => `<button class="chip ${T.formation === f ? 'on' : ''}" data-act="formation" data-v="${f}">${f}</button>`,
      )
      .join('')}</div>
      <div class="row small dim" style="margin:-4px 2px 8px"><span>${D.shapeOf(T.formation)}</span><span>·</span><span>XI ${C.starText(U.avg(xi.filter(Boolean), (p) => p.ca))}</span><span>·</span><span style="white-space:nowrap">Familiarity ${Math.round(natCtx() ? FM.Intl.nationFam(c) : (T.fam ?? 60))}%${UI.term('fam')}</span>${natCtx() && c.chem != null ? `<span>·</span><span>Chemistry ${Math.round(c.chem * 100)}%</span>` : ''}<span class="grow"></span><button class="btn sm" data-act="autoXI">Auto-pick</button></div>
      <div class="tpitch noswipe">${dots}</div>
      <div class="small dim center" style="margin:6px 0 12px">Tap a player to change him or his role. Orange ring = out of position. Bar = match fitness — auto-pick rests tired players.</div>
      <div class="card"><div class="h3">Build-up</div>${seg('buildup', D.BUILDUP)}
        <div class="h3" style="margin-top:14px">Pressing ${UI.term('press')}</div>${seg('press', D.PRESS)}
        <div class="h3" style="margin-top:14px">Width</div>${seg('width', D.WIDTH)}
        <div class="h3" style="margin-top:14px">Rest defence ${UI.term('rest')}</div><div class="seg" style="margin-top:6px">${D.REST.map((v) => `<button class="${(T.rest || 'Three') === v ? 'on' : ''}" data-act="tac" data-k="rest" data-v="${v}">${v} back</button>`).join('')}</div>
        <div class="row" style="margin-top:14px"><div class="grow"><div class="h3">Inverted full-backs ${UI.term('invfb')}</div><div class="small dim">Full-backs step into midfield in possession</div></div><button class="btn sm ${T.invFB ? 'pri' : ''}" data-act="invfb">${T.invFB ? 'On' : 'Off'}</button></div>
        <div class="small muted" style="margin-top:12px;line-height:1.5">${tacticHint(T)}</div></div>
      ${coverCard(T)}
      ${natCtx() ? '' : leadershipCard(xi, arm)}
      <div class="sec"><div class="h3">Bench</div></div><div class="card flat list" style="padding:4px 12px">${bench.map((p) => C.playerRow(p, '', `<button class="btn sm" data-act="benchSwap" data-id="${p.id}">Swap</button>`)).join('')}</div>`;
  }
  // Swap a bench player: with a starter (he takes the place, the starter goes to the bench) or with someone outside the
  // matchday squad (he takes the bench place)
  UI.acts.benchSwap = (d) => {
    const T = TT(),
      c = ctxClub(),
      p = P(d.id);
    const { xi, bench } = W.pickXI(c.id, T);
    const inSquad = new Set(
      xi
        .concat(bench)
        .filter(Boolean)
        .map((q) => q.id),
    );
    const starters = xi
      .map((q, i) => ({ q, i }))
      .filter((x) => x.q && (x.q.pos === 'GK') === (p.pos === 'GK'))
      .map(
        ({ q, i }) =>
          `<div class="prow tap" data-act="benchSwapDo" data-id="${p.id}" data-with="${q.id}">${C.pos(q)}<div class="grow"><div class="b ellip">${esc(W.name(q))}</div><div class="small dim">Starts: ${D.slotLabel(D.FORMATIONS[T.formation][i])} · ${W.fitAt(p, D.FORMATIONS[T.formation][i].t, D.FORMATIONS[T.formation][i], T.roles[i]) >= 0.8 ? 'he suits the place' : 'out of position there'}</div></div>${C.fitTag(q.fitness)}</div>`,
      )
      .join('');
    const others = sqOf(c)
      .filter((q) => !inSquad.has(q.id) && W.available(q) && !q.unreg)
      .sort((a, b) => b.ca - a.ca)
      .map(
        (q) =>
          `<div class="prow tap" data-act="benchSwapDo" data-id="${p.id}" data-with="${q.id}">${C.pos(q)}<div class="grow"><div class="b ellip">${esc(W.name(q))}</div><div class="small dim">Not in the matchday squad</div></div>${C.fitTag(q.fitness)}</div>`,
      )
      .join('');
    UI.sheet(
      `<div class="h3">Swap with a starter</div><div class="list">${starters}</div>
      <div class="h3" style="margin-top:12px">Swap with a player outside the squad</div><div class="list">${others || '<div class="small dim" style="padding:8px 0">No one else is available.</div>'}</div>`,
      { title: `Swap ${W.short(p)}` },
    );
  };
  UI.acts.benchSwapDo = (d) => {
    const T = TT(),
      c = ctxClub(),
      p = P(d.id),
      q = P(d.with);
    if (!p || !q) return;
    const { xi, bench } = W.pickXI(c.id, T);
    const lineup = xi.map((x) => (x ? x.id : null));
    const benchIds = bench.map((x) => x.id);
    const slot = lineup.indexOf(q.id);
    if (slot >= 0) lineup[slot] = p.id;
    benchIds[benchIds.indexOf(p.id)] = q.id;
    T.lineup = lineup;
    T.bench = benchIds;
    UI.save();
    UI.closeSheet();
    UI.render();
    UI.toast(
      slot >= 0
        ? `${W.short(p)} starts, ${W.short(q)} to the bench`
        : `${W.short(q)} replaces ${W.short(p)} on the bench`,
    );
  };
  // Squad cover: for the formation you play, how many players in your squad are at home (accomplished or better) in each
  // position it needs against the places to fill, and how the other formations would line up with the squad you have
  UI._cover = false;
  UI.acts.coverToggle = () => {
    UI._cover = !UI._cover;
    UI.render();
  };
  function coverCard(T) {
    if (!UI._cover)
      return `<div class="card"><div class="row"><div class="grow"><div class="h3">Squad cover</div><div class="small dim">Where you are thin in this shape, and which formations your squad suits</div></div><button class="btn sm" data-act="coverToggle">Show</button></div></div>`;
    const c = ctxClub(),
      sq = sqOf(c).filter((p) => !p.team);
    const slots = D.FORMATIONS[T.formation],
      need = {};
    slots.forEach((s) => (need[s.t] = (need[s.t] || 0) + 1));
    const rows = Object.keys(need).map((t) => {
      const have = sq.filter((p) => (t === 'GK' ? p.pos === 'GK' : p.pos !== 'GK' && W.fitAt(p, t) >= 0.9)).length;
      const k = have < need[t] ? 'bad' : have === need[t] ? 'warn' : 'good';
      return `<span class="chip" style="border-color:var(--${k});color:var(--${k})" title="${have} at home there for ${need[t]} place${need[t] > 1 ? 's' : ''}">${t} ${have}/${need[t]}</span>`;
    });
    // each formation with the squad you have: the XI's average overall in its slots, and where it is weakest
    const fits = Object.keys(D.FORMATIONS)
      .map((f) => {
        const t2 = { ...T, formation: f, roles: W.defaultRoles(f), lineup: null };
        const xi = W.pickXI(c.id, t2).xi,
          sl = D.FORMATIONS[f];
        const ovr = xi.map((p, i) => (p ? W.slotOverall(p, sl[i].t, sl[i], t2.roles[i]) : 0));
        const weak = ovr.reduce((m, v, i) => (i > 0 && v < ovr[m] ? i : m), 1);
        return { f, avg: U.avg(ovr), weak: `${D.slotLabel(sl[weak])} ${C.starText(ovr[weak], sl[weak].t)}` };
      })
      .sort((a, b) => b.avg - a.avg);
    const cur = fits.find((x) => x.f === T.formation);
    return `<div class="card"><div class="row"><div class="grow"><div class="h3">Squad cover</div><div class="small dim">Players at home (accomplished or better) against places to fill in ${esc(T.formation)}. Amber: no cover; red: short.</div></div><button class="btn sm" data-act="coverToggle">Hide</button></div>
      <div class="chips" style="flex-wrap:wrap;margin-top:8px">${rows.join('')}</div>
      <div class="small b dim" style="margin:12px 0 4px">YOUR SQUAD IN EACH SHAPE</div>
      ${fits
        .slice(0, 6)
        .map(
          (x) =>
            `<div class="row small" style="padding:5px 0;border-top:1px solid var(--line)"><span class="grow">${x.f}${x.f === T.formation ? ' <span class="pill acc">now</span>' : ''}</span><span class="dim" style="margin-right:10px">weakest ${esc(x.weak)}</span><b>${C.starText(x.avg)}</b></div>`,
        )
        .join('')}
      ${cur && fits[0].f !== T.formation ? `<div class="tiny dim" style="margin-top:6px">${esc(fits[0].f)} suits this squad better (about ${(Math.round(((fits[0].avg - cur.avg) / W.starStep()) * 20) / 20).toFixed(2)} of a star on the XI).</div>` : ''}</div>`;
  }
  function tacticHint(T) {
    const b = {
      Short: 'Patient short passing — good control, fewer but better chances.',
      Direct: 'Get it forward quickly — more crosses and long shots.',
      Counter: 'Absorb and break — deadly against high-pressing teams.',
      Possession: 'Dominate the ball — starves opponents, can lack cutting edge.',
      'Wing Play': 'Get it wide and into the box — lots of crosses; a Target Man feasts on them.',
    }[T.buildup];
    const w = {
      Narrow: 'Narrow: through the middle, more through balls — but it leaves the flanks to them.',
      Wide: 'Wide: stretch them and cross.',
    }[T.width || 'Balanced'];
    const p = {
      'High Press': 'High press wins the ball high up but tires legs and leaves space behind.',
      'Mid Block': 'Balanced mid block.',
      'Low Block': 'Deep block — hard to break down, but invites pressure.',
    }[T.press];
    return `${b} ${p}${w ? ' ' + w : ''}`;
  }
  // ---------- Captain & set-piece takers ----------
  const spNum = (v) =>
    `<span class="b" style="width:26px;text-align:right;color:${v >= 15 ? 'var(--good)' : v >= 11 ? 'var(--ink)' : 'var(--warn)'}">${Math.round(v)}</span>`;
  function leadershipCard(xi, arm) {
    const Md = FM.Matchday,
      T = S().user.tactic,
      c = club();
    const capt = Md.captainOf(c.id);
    const row = (act, k, icon, label, p, note, right) =>
      `<div class="prow tap" data-act="${act}" ${k ? `data-k="${k}"` : ''}><span style="width:22px;text-align:center">${icon}</span><div class="grow" style="min-width:0"><div class="small dim">${label}</div><div class="b ellip">${p ? esc(W.name(p)) : '—'}</div>${note ? `<div class="tiny dim">${note}</div>` : ''}</div>${right || ''}<span class="dim">›</span></div>`;
    const captNote = !capt
      ? ''
      : `${Md.leadWord(capt)}${W.hasTrait(capt, 'Leader') ? ' · Leader' : ''}${T.capt ? '' : ' · chosen by the squad'}${arm && arm !== capt ? ` · not in the XI — ${esc(W.short(arm))} wears the armband` : ''}`;
    const sp = Object.entries(Md.SP)
      .map(([k, d]) => {
        const t = Md.takerFor(c.id, k, xi),
          id = T.sp && T.sp[k];
        const note =
          id && !t.chosen && S().players[id]
            ? `${esc(W.short(S().players[id]))} isn't in the XI — ${t.p ? esc(W.short(t.p)) : 'best available'} takes them`
            : t.chosen
              ? 'Your choice'
              : 'Auto — best on the pitch';
        return row('spPick', k, UI.ico(d.icon), d.label, t.p, note, t.p ? spNum(Md.spScore(t.p, k)) : '');
      })
      .join('');
    return `<div class="sec"><div class="h3">Captain & set pieces</div></div><div class="card flat list" style="padding:4px 12px">${row('captPick', '', '©', 'Captain', capt, captNote)}${sp}</div>
      <div class="row" style="margin:0 2px 8px"><span class="small dim grow">Our corners</span></div><div class="chips" style="margin-bottom:8px">${[
        ['', 'Mixed'],
        ['near', 'Near post'],
        ['centre', 'Centre'],
        ['far', 'Far post'],
        ['short', 'Short'],
      ]
        .map(
          ([v, l]) =>
            `<button class="chip ${(T.corner || '') === v ? 'on' : ''}" data-act="corner" data-v="${v}" aria-pressed="${(T.corner || '') === v}">${l}</button>`,
        )
        .join('')}</div>
      <div class="tiny dim" style="margin:0 2px 8px;line-height:1.5">A routine pays when it answers how they defend: short against a zone, the posts against man-to-man.</div>
      <div class="row" style="margin:0 2px 8px"><span class="small dim grow">Defending corners</span></div><div class="chips" style="margin-bottom:8px">${[
        ['', 'Mixed'],
        ['zonal', 'Zonal'],
        ['man', 'Man-to-man'],
      ]
        .map(
          ([v, l]) =>
            `<button class="chip ${(T.spDef || '') === v ? 'on' : ''}" data-act="spDef" data-v="${v}" aria-pressed="${(T.spDef || '') === v}">${l}</button>`,
        )
        .join('')}</div>
      <div class="tiny dim" style="margin:0 2px 8px;line-height:1.5">Zonal keeps a steady shape but is open to a short corner; man-to-man helps most when your defenders mark well.</div>
      <div class="small dim" style="margin:-4px 2px 12px;line-height:1.5">A strong captain lifts the side and softens defeats; a Leader keeps heads level in team talks. Numbers are set-piece ability out of 20.</div>`;
  }
  UI.acts.captPick = () => {
    const Md = FM.Matchday,
      c = club(),
      capt = Md.captainOf(c.id),
      T = S().user.tactic;
    // Regular starters first (the squad's own pick comes from them), then everyone else
    const regs = new Set(
      W.squad(c.id)
        .sort((a, b) => b.ca - a.ca)
        .slice(0, 16),
    );
    const list = W.squad(c.id)
      .sort((a, b) => regs.has(b) - regs.has(a) || Md.captainScore(b) - Md.captainScore(a))
      .slice(0, 22);
    UI.sheet(
      `<div class="small muted" style="margin-bottom:8px;line-height:1.5">The new captain gets a morale boost; the one who loses the armband may take it badly. Changing again within a few weeks unsettles the squad.</div>
      <div class="list">${list.map((p) => `<div class="prow tap" data-act="setCapt" data-id="${p.id}">${C.pos(p)}<div class="grow" style="min-width:0"><div class="b ellip">${esc(W.name(p))}${p === capt ? ' ©' : ''}</div><div class="small dim">${Md.leadWord(p)}${W.hasTrait(p, 'Leader') ? ' · Leader' : ''} · ${W.age(p)} yrs · ${(W.spell(p) && W.spell(p).apps) || 0} apps${regs.has(p) ? '' : ' · fringe'}</div></div><b style="margin-right:6px">${Math.round(p.ca)}</b><span title="Morale">${UI.moodFace(W.moraleLabel(p.morale)[1])}</span></div>`).join('')}</div>
      ${T.capt ? `<button class="btn block" style="margin-top:10px" data-act="setCapt" data-id="">Let the squad decide</button>` : ''}`,
      { title: 'Choose your captain' },
    );
  };
  UI.acts.setCapt = (d) => {
    const T = S().user.tactic;
    UI.closeSheet();
    if (!d.id) {
      T.capt = null;
      T.captAuto = null; // the squad chooses afresh
      UI.save();
      UI.render();
      return UI.toast('The squad will pick the captain');
    }
    const msg = FM.Matchday.setCaptain(d.id);
    UI.save();
    UI.render();
    UI.toast(msg, 3500);
  };
  UI.acts.spPick = (d) => {
    const Md = FM.Matchday,
      k = d.k,
      c = club(),
      T = S().user.tactic;
    const { xi } = W.pickXI(c.id, T),
      inXI = new Set(xi.filter(Boolean).map((p) => p.id));
    const cur = Md.takerFor(c.id, k, xi);
    const list = W.squad(c.id)
      .filter((p) => p.pos !== 'GK')
      .sort((a, b) => inXI.has(b.id) - inXI.has(a.id) || Md.spScore(b, k) - Md.spScore(a, k));
    UI.sheet(
      `<div class="small muted" style="margin-bottom:8px">If your taker isn't on the pitch, the best one who is steps up.</div>
      <button class="btn block ${T.sp && T.sp[k] ? '' : 'pri'}" style="margin-bottom:10px" data-act="setSp" data-k="${k}" data-id="">Auto — best on the pitch</button>
      <div class="list">${list.map((p) => `<div class="prow tap" data-act="setSp" data-k="${k}" data-id="${p.id}">${C.pos(p)}<div class="grow" style="min-width:0"><div class="b ellip">${esc(W.name(p))}${cur.chosen && cur.p === p ? ' ✓' : ''}</div><div class="small dim">${inXI.has(p.id) ? 'In the XI' : W.available(p) ? 'Not in the XI' : 'Unavailable'}</div></div>${spNum(Md.spScore(p, k))}</div>`).join('')}</div>`,
      { title: Md.SP[k].label },
    );
  };
  UI.acts.spDef = (d) => {
    const T = S().user.tactic;
    if (d.v) T.spDef = d.v;
    else delete T.spDef;
    UI.save();
    UI.render();
  };
  UI.acts.corner = (d) => {
    const T = S().user.tactic;
    if (d.v) T.corner = d.v;
    else delete T.corner;
    UI.save();
    UI.render();
  };
  UI.acts.setSp = (d) => {
    const T = S().user.tactic,
      Md = FM.Matchday;
    T.sp = Object.assign({}, T.sp, { [d.k]: d.id || null });
    UI.closeSheet();
    UI.save();
    UI.render();
    UI.toast(
      d.id
        ? `${W.short(S().players[d.id])} takes the ${Md.SP[d.k].label.toLowerCase()}`
        : `${Md.SP[d.k].label}: best on the pitch`,
    );
  };
  UI.acts.tacPlan = (d) => {
    UI._planB = d.v === 'B';
    if (UI._planB) W.secondTactic();
    UI._slot = null;
    UI.save();
    UI.render();
  };
  UI.acts.planWhen = (d) => {
    const B = W.secondTactic();
    B.when = B.when === d.v ? '' : d.v;
    UI.save();
    UI.render();
  };
  UI.acts.swapPlans = () => {
    delete S().user.swapBack; // (a permanent swap replaces the one-match one)
    W.swapTactics();
    UI._planB = false;
    UI.save();
    UI.render();
    UI.toast('Plan B is now Plan A: matches start with it');
  };
  UI.acts.formation = (d) => {
    const T = TT();
    T.formation = d.v;
    T.roles = W.defaultRoles(d.v);
    T.lineup = null;
    T.bench = null;
    UI._slot = null;
    UI.save();
    UI.render();
  };
  UI.acts.tac = (d) => {
    TT()[d.k] = d.v;
    UI.save();
    UI.render();
  };
  UI.acts.invfb = () => {
    const T = TT();
    T.invFB = !T.invFB;
    UI.save();
    UI.render();
  };
  UI.acts.autoXI = () => {
    const T = TT(),
      id = ctxClub().id;
    T.lineup = null;
    T.bench = null;
    // Compare with a pick that ignores fitness: whoever drops out was rested
    const withFit = new Set(
      W.pickXI(id, T)
        .xi.filter(Boolean)
        .map((p) => p.id),
    );
    const fp = W.fitnessPick;
    W.fitnessPick = () => 1;
    const noFit = W.pickXI(id, T).xi.filter(Boolean);
    W.fitnessPick = fp;
    const rested = noFit.filter((p) => !withFit.has(p.id));
    // ...and gives each starter the role that suits him
    const { xi } = W.pickXI(id, T);
    T.roles = FM.bestRoles(xi, D.FORMATIONS[T.formation], W.defaultRoles(T.formation));
    UI.save();
    UI.render();
    UI.toast(
      rested.length
        ? `Best XI, bench and roles set — ${rested.length} rested for fitness: ${rested.map((p) => `${W.short(p)} (${Math.round(p.fitness)}%)`).join(', ')}`
        : 'Best XI, bench and roles set — everyone is fit enough to start',
      4000,
    );
  };
  // The same pick, from the match screen: the club's XI, or the national team's when the fixture is an international one
  UI.acts.fixXI = () => {
    const fx = FM.Season.userFixture(),
      nt = fx && fx.intl && S().user.nation ? S().nteams[S().user.nation] : null,
      c = nt || club();
    if (!c) return UI.toast('There is no side to pick.');
    const T = nt ? nt.tactic : UI._planB ? W.secondTactic() : S().user.tactic;
    T.lineup = null;
    T.bench = null;
    const { xi } = W.pickXI(c.id, T);
    T.roles = FM.bestRoles(xi, D.FORMATIONS[T.formation], W.defaultRoles(T.formation));
    UI.save();
    UI.render();
    UI.toast('Best XI, bench and roles set: everyone is in the position that suits him', 3500);
  };
  UI.acts.slot = (d) => UI.slotPicker(+d.i);
  UI.slotPicker = function (i, inMatch) {
    const T = TT(),
      c = ctxClub(),
      s = D.FORMATIONS[T.formation][i];
    const { xi } = W.pickXI(c.id, T);
    const cur = xi[i];
    const roles = Object.keys(D.ROLES[s.t]);
    const cands = sqOf(c)
      .filter((p) => (s.t === 'GK') === (p.pos === 'GK'))
      .sort((a, b) => W.effAt(b, s.t, s, T.roles[i]) - W.effAt(a, s.t, s, T.roles[i]));
    UI.sheet(
      `<div class="h3">Role</div><div class="chips" style="margin-top:8px;flex-wrap:wrap">${roles.map((r) => `<button class="chip ${T.roles[i] === r ? 'on' : ''}" data-act="role" data-i="${i}" data-v="${r}">${r}</button>`).join('')}</div>
      <div class="tiny dim" style="margin:-2px 2px 8px">${esc((D.ROLES[s.t][T.roles[i]] || {}).desc || '')}${['FB', 'WB', 'WM', 'W'].includes(s.t) && D.slotSide(s) ? ` · ${D.slotSide(s) === 'L' ? 'Left' : 'Right'} flank: ${(s.t === 'W' || s.t === 'WM') && (D.ROLES[s.t][T.roles[i]] || {}).inv ? 'best with a ' + (D.slotSide(s) === 'L' ? 'right' : 'left') + '-footer cutting inside' : 'best with a ' + (D.slotSide(s) === 'L' ? 'left' : 'right') + '-footer'}` : ''}</div>
      <div class="h3" style="margin-top:6px">Player</div><div class="list">${cands
        .map((p) => {
          const inXI = xi.findIndex((q) => q && q.id === p.id);
          const fit = W.fitAt(p, s.t, s, T.roles[i]);
          const tag = !W.available(p)
            ? p.inj
              ? 'Injured'
              : 'Suspended'
            : inXI === i
              ? 'Selected'
              : inXI >= 0
                ? 'In XI (swap)'
                : '';
          return `<div class="prow tap" data-act="pickSlot" data-i="${i}" data-id="${p.id}">${C.pos(p)}<div class="grow"><div class="b ellip">${esc(W.name(p))} ${cur && cur.id === p.id ? '✓' : ''}</div><div class="small dim">${fit >= 1 ? 'Natural' : fit >= 0.8 ? 'Accomplished' : fit >= 0.6 ? 'Awkward' : 'Unfamiliar'}${tag ? ' · ' + tag : ''}</div></div>${C.fitTag(p.fitness)}<div class="b" style="min-width:40px;text-align:right">${C.starText(W.effAt(p, s.t, s, T.roles[i]), s.t)}</div></div>`;
        })
        .join('')}</div>`,
      { title: `${D.slotLabel(s)} · ${D.POS_NAME[s.t] || s.t}` },
    );
  };
  UI.acts.role = (d) => {
    TT().roles[+d.i] = d.v;
    UI.save();
    UI.closeSheet();
    UI.render();
  };
  UI.acts.pickSlot = (d) => {
    const T = TT(),
      c = ctxClub(),
      p = P(d.id);
    if (!W.available(p)) return UI.toast(`${W.short(p)} is unavailable`);
    const { xi } = W.pickXI(c.id, T);
    const lineup = xi.map((q) => (q ? q.id : null));
    const i = +d.i,
      j = lineup.indexOf(p.id);
    if (j >= 0) lineup[j] = lineup[i];
    lineup[i] = p.id;
    T.lineup = lineup;
    UI.save();
    UI.closeSheet();
    UI.render();
  };

  // ======================= PLAYER CARD =======================
  UI.acts.player = (d) => UI.playerSheet(d.id);
  UI.playerSheet = function (pid) {
    const p = P(pid);
    if (!p) return UI.toast('That player has retired.');
    UI._ptab = { pid, v: 'overview' };
    FM.Scouting.sawPlayer(p.id);
    UI.sheet(playerHTML(p), { full: true, title: '' });
    const rep = S().user.reports[pid];
    if (rep) rep.isNew = false;
  };
  UI.playerHTML = (p) => playerHTML(p);
  // Second positions he can play (learned, or from the start): "also DM, FB (learning)"
  const altLine = (p) => {
    const alt = W.canPlay(p).map(([t, v]) => `${W.altLabel(p, t)}${v < 0.9 ? ' (learning)' : ''}`);
    return alt.length ? ` · also ${alt.join(', ')}` : '';
  };
  // Every position he could be put in, how at home he is there in words and his overall in it (his own position and any
  // he has learned cost nothing; the rest cost him). Positions under "awkward" are left out.
  const positionsCard = (p, v, own) => {
    if (p.pos === 'GK' || !(own || v.k >= 40)) return '';
    const rows = W.positionTable(p, 0.5).filter((x) => x.t !== 'GK');
    if (rows.length < 2) return '';
    const cls = { natural: 'good', accomplished: 'good', competent: '', unconvincing: 'warn', awkward: 'bad' };
    return `<div class="card"><div class="h3">Positions</div><div class="tiny dim" style="margin-bottom:4px">How at home he is in each position and his rating there${own ? '. Playing and training in a position raises it; a position left alone fades.' : ''}</div>${rows
      .map(
        (x) =>
          `<div class="row small" style="padding:3px 0"><b style="width:44px">${esc(x.t === p.pos ? W.posLabel(p) : W.altLabel(p, x.t))}</b><span class="grow" style="${cls[x.fam] ? `color:var(--${cls[x.fam]})` : ''}">${x.fam}</span><b>${C.starText(x.ovr, x.t)}</b></div>`,
      )
      .join('')}</div>`;
  };
  // Best and worst three stats against the other players in his position (FM.Scouting.peers)
  const peerCard = (p, v, own) => {
    if (!(own || v.k >= 40)) return '';
    const r = FM.Scouting.peers(p),
      comp = p.clubId && S().clubs[p.clubId] && S().comps[S().clubs[p.clubId].comp];
    const label = (k) => D.ATTR_LABEL[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (x) => x.toUpperCase());
    const where =
      r.scope === 'league' && comp
        ? `in ${comp.name}`
        : r.scope === 'nation'
          ? `in ${D.NATIONS[S().clubs[p.clubId].nat].name}`
          : 'in the world';
    const line = (x, good) => {
      const t = good ? Math.max(1, 100 - x.pct) : Math.max(1, x.pct);
      return `<div class="row small" style="padding:4px 0"><span>${good ? '✓' : ''}</span><span class="grow" style="margin-left:8px">${esc(label(x.k))}</span><b style="color:var(--${good ? 'good' : 'bad'})">${good ? 'top' : 'bottom'} ${t}%</b></div>`;
    };
    if (!r.best.length && !r.worst.length) return '';
    return `<div class="card"><div class="h3">Against other ${esc((D.POS_NAME[p.pos] || p.pos).toLowerCase())}s ${esc(where)}</div><div class="tiny dim" style="margin-bottom:4px">His best and worst stats among ${U.plural(r.n, 'player')} in his position${!own && v.k < 70 ? ' (approximate)' : ''}</div>${r.factor < 0.97 ? `<div class="tiny" style="color:var(--warn);margin-bottom:4px">A weaker league than yours: these numbers are discounted by ${Math.round((1 - r.factor) * 100)}%.</div>` : ''}${r.best.map((x) => line(x, true)).join('')}${r.worst.map((x) => line(x, false)).join('')}</div>`;
  };
  // The Analyst view's player card: his numbers this season per 90 minutes as percentiles against the players of his position, what they
  // add up to in words, where his shots came from, and the players whose numbers are nearest his (all public: the season's statistics)
  const profileCard = (p) => {
    const A = FM.Analytics.profile(p);
    const head = '<div class="h3">Analyst profile</div>';
    if (A.thin && !A.mins) return ''; // (no minutes yet: nothing to show)
    if (A.thin)
      return `<div class="card">${head}<div class="small dim" style="margin-top:6px">${A.mins ? `Only ${U.plural(A.mins, 'minute')} this season: his numbers need ${A.need} before they say much.` : 'No minutes yet this season.'}</div></div>`;
    const comp = p.clubId && S().clubs[p.clubId] && S().comps[S().clubs[p.clubId].comp];
    const where = A.scope === 'league' && comp ? comp.name : A.scope === 'nation' ? 'his nation' : 'the world';
    const pos = (D.POS_NAME[p.pos] || p.pos).toLowerCase();
    const col = (v) => (v >= 70 ? 'var(--good)' : v <= 30 ? 'var(--bad)' : 'var(--warn)');
    const fmt = (r) =>
      r.v == null
        ? '–'
        : r.unit === '%'
          ? Math.round(r.v * 100) + '%'
          : (r.dec ? r.v.toFixed(r.dec) : Math.round(r.v)) + '';
    const order = ['Attacking', 'Creating', 'Passing', 'Defending', 'Goalkeeping', 'Overall'];
    const bars = order
      .map((g) => {
        const rs = A.rows.filter((x) => x.group === g);
        if (!rs.length) return '';
        return `<div class="small b dim" style="margin:10px 0 2px;text-transform:uppercase;letter-spacing:.6px">${g}</div>${rs
          .map(
            (x) =>
              `<div class="row small" style="padding:3px 0;gap:8px"><span style="width:118px;flex:none">${esc(x.label)}</span><span class="dim" style="width:40px;flex:none;text-align:right">${fmt(x)}</span><span class="grow" style="height:8px;background:var(--line);border-radius:4px;overflow:hidden"><i style="display:block;height:100%;width:${x.pct == null ? 0 : Math.max(3, x.pct)}%;background:${x.pct == null ? 'transparent' : col(x.pct)}"></i></span><b style="width:26px;flex:none;text-align:right;color:${x.pct == null ? 'var(--ink3)' : col(x.pct)}">${x.pct == null ? '–' : x.pct}</b></div>`,
          )
          .join('')}`;
      })
      .join('');
    // his shots, on the half of the pitch he attacks: the size is the chance, a filled circle a goal, a ring a shot on target
    const W2 = 300,
      H2 = 180,
      P0 = 8,
      px = (x) => P0 + ((x - 0.5) / 0.5) * (W2 - 2 * P0),
      py = (y) => P0 + y * (H2 - 2 * P0);
    const ln = 'rgba(255,255,255,.55)';
    const shotMap = A.shots.length
      ? `<svg viewBox="0 0 ${W2} ${H2}" style="width:100%;margin-top:6px;background:#1f7a3f;border-radius:10px"><rect x="${P0}" y="${P0}" width="${W2 - 2 * P0}" height="${H2 - 2 * P0}" fill="none" stroke="${ln}"/><rect x="${px(0.843)}" y="${py(0.2)}" width="${px(1) - px(0.843)}" height="${py(0.8) - py(0.2)}" fill="none" stroke="${ln}"/><rect x="${px(0.948)}" y="${py(0.37)}" width="${px(1) - px(0.948)}" height="${py(0.63) - py(0.37)}" fill="none" stroke="${ln}"/><circle cx="${px(0.5)}" cy="${py(0.5)}" r="26" fill="none" stroke="${ln}"/>${A.shots
          .map(
            ([x, y, xg, o]) =>
              `<circle cx="${px(Math.max(0.5, x))}" cy="${py(y)}" r="${3 + xg * 16}" fill="${o === 2 ? '#fff' : 'none'}" fill-opacity="${o === 2 ? 0.95 : 0}" stroke="${o === 2 ? '#e53935' : '#fff'}" stroke-width="${o === 2 ? 1.6 : o === 1 ? 2 : 1.1}" stroke-opacity="${o ? 1 : 0.5}"><title>xG ${xg.toFixed(2)} · ${['off target or blocked', 'saved', 'goal'][o]}</title></circle>`,
          )
          .join(
            '',
          )}</svg><div class="tiny dim" style="margin-top:4px">${U.plural(A.shots.length, 'shot')} ${A.shotsFrom} · ${U.plural(A.shots.filter((s) => s[3] === 2).length, 'goal')} · ${A.shots.reduce((a, s) => a + s[2], 0).toFixed(1)} xG · circle size is the chance, filled is a goal, ringed is on target</div>`
      : '<div class="small dim" style="margin-top:6px">No shots recorded yet.</div>';
    const sim = A.similar
      .map((s) => {
        const q = P(s.id),
          qc = q && q.clubId && CL(q.clubId);
        return q
          ? `<div class="row small tap" data-act="player" data-id="${q.id}" style="padding:6px 0;border-top:1px solid var(--line);gap:8px">${qc ? C.crest(qc, 16) : ''}<span class="grow ellip">${esc(W.name(q))}</span><span class="dim">${esc(qc ? qc.name : '')} · ${W.age(q)}</span><b>${s.match}%</b></div>`
          : '';
      })
      .join('');
    return `<div class="card">${head}<div class="tiny dim" style="margin-top:2px">${U.plural(A.mins, 'minute')} this season, per 90 against ${A.n} ${esc(pos)}${A.exact ? 's' : ' and the like'} in ${esc(where)} (300 minutes or more). Higher is better.</div><div class="small" style="line-height:1.5;margin-top:8px">${esc(A.summary)}</div>${bars}<div class="small b dim" style="margin:14px 0 2px;text-transform:uppercase;letter-spacing:.6px">Shot map</div>${shotMap}${sim ? `<div class="small b dim" style="margin:14px 0 2px;text-transform:uppercase;letter-spacing:.6px">Players like him</div><div class="tiny dim" style="margin-bottom:2px">The nearest in how they played this season (a match of 100% would be the same profile)</div>${sim}` : ''}</div>`;
  };
  // The facts at a glance under the header, as on a stats app: age, shirt, foot and the end of his contract
  const statStrip = (p, v, own) => {
    const cell = (val, l) =>
      `<div class="kpi" style="padding:8px 4px"><div class="v" style="font-size:16px">${val}</div><div class="l">${l}</div></div>`;
    return `<div class="kpis" style="grid-template-columns:repeat(4,1fr);margin-bottom:10px">${cell(W.age(p), 'Age')}${cell(p.clubId && p.no ? '#' + p.no : '—', 'Shirt')}${cell(esc(p.foot), 'Foot')}${cell(own || v.k >= 30 ? p.contract || '—' : '?', 'Contract')}</div>`;
  };
  function playerHTML(p) {
    // a past written with the old numbers is drawn again with the realistic model, the first time he is looked at (once, and only for
    // the seasons before the world began)
    FM.W.reworkPast(p);
    const v = FM.Scouting.view(p),
      c = p.clubId && CL(p.clubId),
      own = v.own;
    const col = c ? c.colors[0] : '#334155';
    const age = W.age(p);
    const [ml, me] = W.moraleLabel(p.morale);
    const avg = p.season.apps ? (p.season.rsum / p.season.apps).toFixed(2) : '—';
    // how much his position asks of an attribute: a key one (its weight is high), one it barely uses, or none at all
    const relW = D.RATE_W[p.pos] || {},
      wMax = Math.max(...Object.values(relW)),
      rel = (k) =>
        (relW[k] || 0) >= wMax * 0.6 ? 'key' : (relW[k] || 0) === 0 && !(k === 'stamina' && p.pos !== 'GK') ? 'na' : ''; // (stamina tires every outfield player)
    const attrs = () => {
      if (!(own || v.k >= 40))
        return `<div class="lock">Attributes unknown — assign a scout to learn more (${Math.round(v.k)}% known)</div>`;
      const unc = own ? 0 : Math.round((1 - v.k / 100) * 6);
      // numbers, or words against his league's players in his position, or against your own ("your level / his level")
      const mode = UI._attrMode || 'num';
      const words = mode === 'league' ? FM.Scouting.peers(p).pct : null,
        yours = mode === 'you' && !own ? FM.Scouting.yourLevel(p) : null;
      const toggle = `<div class="seg" style="margin:6px 0 4px">${[
        ['num', 'Numbers'],
        ['league', 'His league'],
        ...(own ? [] : [['you', 'Your level']]),
      ]
        .map(([m, l]) => `<button class="${mode === m ? 'on' : ''}" data-act="attrMode" data-v="${m}">${l}</button>`)
        .join(
          '',
        )}</div>${unc ? `<div class="tiny dim" style="margin-bottom:4px">Each figure is a range: ${Math.round(v.k)}% known. It narrows with more viewings and a better scout, and the middle of it is not the answer.</div>` : ''}`;
      return (
        toggle +
        Object.entries(p.pos === 'GK' ? D.ATTR_GROUPS_GK : D.ATTR_GROUPS)
          .filter(([g]) => g !== 'Goalkeeping' || p.pos === 'GK')
          .map(
            ([g, ks]) =>
              `<div class="small b dim" style="margin:10px 0 2px;text-transform:uppercase;letter-spacing:.6px">${g}</div><div class="attr-grid">${ks
                .map((k) => {
                  if (words || yours) {
                    const w = words ? FM.Scouting.wordPct(words[k]) : yours && yours[k];
                    if (w)
                      return `<div class="attr ${rel(k)}"><span class="muted">${D.ATTR_LABEL[k]}</span><span class="v" style="font-size:12px;${w.cls ? `color:var(--${w.cls})` : ''}">${w.word}</span></div>`;
                  }
                  const val = Math.round(p.attrs[k]);
                  const rg = unc ? FM.Scouting.attrRange(p, k, v.k) : null,
                    shown = rg ? `${rg[0]}–${rg[1]}` : val;
                  return `<div class="attr ${rel(k)}"><span class="muted">${D.ATTR_LABEL[k]}</span><span class="v ${unc ? '' : C.vcls(val)}">${shown}</span></div>`;
                })
                .join('')}</div>`,
          )
          .join('')
      );
    };
    const said = own ? null : FM.Scouting.say(p, v);
    UI._attrPid = p.id;
    const report = own
      ? ''
      : `${said ? `<div class="card flat"><div class="small" style="line-height:1.5">“${esc(said.text)}”</div><div class="tiny dim" style="margin-top:4px">— ${esc(said.who)}</div><div style="margin-top:8px">${C.bar(said.conf, said.conf >= 70 ? 'var(--good)' : said.conf >= 45 ? 'var(--warn)' : 'var(--bad)')}</div><div class="tiny dim" style="margin-top:2px">Confidence ${said.conf}%</div></div>` : ''}${UI.reportCard(p, v)}`;
    const ownActions = own
      ? UI.ownActions(p)
      : p.loan
        ? W.isUser(p.loan.from)
          ? UI.loanLine(p)
          : `<div class="warnline">On loan at ${esc(CL(p.clubId).name)} from ${esc(CL(p.loan.from).name)} until the end of the season.</div>`
        : '';
    // what is driving his mood, each reason with its size
    // what can be done about a reason: talk it over, or a new deal for what money and time on it would mend
    const MOOD_ACT = { time: 'talk', form: 'talk', promise: 'talk', away: 'talk', contract: 'renew', pay: 'renew' };
    const moodButton = (f) => {
      const act = f.d < 0 && MOOD_ACT[f.k];
      if (!act) return '';
      if (act === 'talk' && !FM.People.canTalk(p)) return '<span class="tiny dim">Talked lately</span>';
      return `<button class="btn sm" style="min-height:44px" data-act="${act}" data-id="${p.id}">${act === 'talk' ? 'Talk' : 'Renew'}</button>`;
    };
    const moodCard = () => {
      const fs = FM.People.moodFactors(p),
        friends = FM.People.friends(p);
      return `<div class="card"><div class="row"><div class="h3 grow">Mood</div><span class="small">${UI.moodFace(W.moraleLabel(p.morale)[1])} ${W.moraleLabel(p.morale)[0]}</span></div>${
        fs.length
          ? fs
              .map(
                (f) =>
                  `<div class="row small" style="padding:5px 0;border-top:1px solid var(--line)"><span class="grow">${esc(f.t)}</span><b style="color:var(--${f.d > 0 ? 'good' : 'bad'})">${f.d > 0 ? '+' : '−'}${Math.abs(f.d)}</b>${moodButton(f)}</div>`,
              )
              .join('')
          : '<div class="small dim" style="margin-top:6px">Nothing in particular: he is settled.</div>'
      }<div class="tiny dim" style="margin-top:6px">The biggest things moving his mood, with a rough size.</div>${
        friends.length
          ? `<div class="tiny dim" style="margin-top:8px">CLOSE TO</div>${friends
              .map(
                (q) =>
                  `<div class="row small tap" data-act="player" data-id="${q.id}" style="min-height:44px;gap:8px;border-top:1px solid var(--line)">${C.flag(q.nat)}<span class="grow ellip">${esc(W.name(q))} <span class="dim">${q.pos} · ${W.age(q)}</span></span><span class="tiny dim">${p.mentor === q.id ? 'Mentor' : q.mentor === p.id ? 'Mentee' : ''}</span></div>`,
              )
              .join('')}<div class="tiny dim">If he is let down, they feel it too.</div>`
          : ''
      }</div>`;
    };
    // this season so far comes first, a row for each club he has played for in it (a mid-season move gets two), then the
    // finished seasons, newest first
    const current = W.seasonRows(p, S().year)
      .reverse()
      .map((r) => ({ ...r, now: true }));
    const history = current.concat((p.history || []).slice().reverse());
    // The nation opens its national-team overview (nations without a national team in the world stay plain text)
    const playsFor = FM.Intl.nationOf(p),
      otherNat = playsFor === p.nat ? p.nat2 : p.nat;
    const nt = S().nteams && S().nteams['n_' + playsFor];
    const natLink = (html) =>
      nt
        ? `<span class="tap" data-act="nation" data-id="${nt.id}" style="text-decoration:underline dotted">${html}</span>`
        : html;
    const secOverview = `${statStrip(p, v, own)}
      ${FM.Season.isIcon(p) ? `<div style="margin-bottom:6px"><span class="trait" title="${esc(`${U.plural(p.career.spells.at(-1).apps, 'appearance')} for ${esc(CL(p.clubId).name)}`)}">Club icon</span></div>` : ''}
      ${v.traits.length || own ? `<div style="margin-bottom:8px">${(own ? p.traits : v.traits).map((t) => `<span class="trait" title="${esc(D.TRAITS[t].desc)}">${UI.ico(D.TRAITS[t].icon)} ${t}</span>`).join('')}${own && !p.traits.includes(p.personality) ? `<span class="trait">${esc(p.personality)}</span>` : ''}</div>` : ''}
      ${own ? `<div class="small dim" style="margin:-2px 2px 12px">${[...p.traits.map((t) => `<div style="margin-top:4px"><b>${esc(t)}.</b> ${esc(D.TRAITS[t].desc)}</div>`), !p.traits.includes(p.personality) && FM.W.PERSONALITY_DESC[p.personality] ? `<div style="margin-top:4px"><b>${esc(p.personality)}.</b> ${esc(FM.W.PERSONALITY_DESC[p.personality])}</div>` : ''].join('')}</div>` : ''}
      ${report}
      ${p.totw ? `<div class="card"><div class="row small"><span class="grow">Team of the week</span><b>${p.totwY && p.totwY[0] === S().year ? p.totwY[1] : 0} this season · ${p.totw} career</b></div></div>` : ''}${
        p.form.length
          ? `<div class="card"><div class="row"><div class="h3 grow">Form</div><span class="small dim">last ${p.form.length}</span></div>
        <div class="row" style="align-items:flex-end;gap:5px;height:70px;margin-top:10px">${p.form.length ? p.form.map((r) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px"><div class="tiny b">${r.toFixed(1)}</div><div style="width:100%;border-radius:4px;height:${(r - 4) * 8}px;background:${r >= 7.5 ? 'var(--good)' : r >= 6.5 ? 'var(--acc2)' : 'var(--bad)'}"></div></div>`).join('') : '<div class="dim small">No appearances yet.</div>'}</div>
</div>`
          : ''
      }
      ${UI.statsCard(p, avg)}`;
    const secAttrs = `<div class="card"><div class="row"><div class="h3 grow">Profile</div>${!own && v.k < 70 ? '<span class="pill warn">Approximate</span>' : ''}</div>${own || v.k >= 40 ? C.radar(p, !own && v.k < 70) : '<div class="lock">Profile hidden</div>'}${attrs()}</div>
      ${positionsCard(p, v, own)}${peerCard(p, v, own)}${profileCard(p)}`;
    // (his totals follow the season-by-season table, which has a row for every season)
    const fullRows = W.fullHistory(p, history),
      careerApps = Math.max(
        p.career.apps,
        fullRows.reduce((t, h) => t + h.apps, 0),
      ),
      careerGoals = Math.max(
        p.career.goals,
        fullRows.reduce((t, h) => t + h.g, 0),
      );
    const posName = (k) => (D.POS_NAME[k] || k).toLowerCase();
    // how his ability has moved: the end of each season on record, then a point a month, ending today
    const devCard = () => {
      const days = (S().calendar && S().calendar.length) || 365;
      const ends = new Map((p.history || []).filter((h) => h.ca && h.y < S().year).map((h) => [h.y, h.ca]));
      const pts = [
        ...[...ends].map(([y, ca]) => ({ x: y + 1, y, ca })),
        ...[...(p.devLog || []), [S().year, S().day, p.ca]].map(([y, d, ca]) => ({ x: y + d / days, y, ca })),
      ].sort((a, b) => a.x - b.x);
      const head = (note) => `<div class="row"><div class="h3 grow">Development</div>${note}</div>`;
      if (pts.length < 3)
        return `<div class="card">${head('')}<div class="small dim" style="margin-top:6px">A point is added each month, and the line appears after a couple.</div></div>`;
      const a = pts[0],
        b = pts[pts.length - 1],
        // the heading speaks of the last year, not the whole career: a veteran in decline is not "improving"
        change = b.ca - (pts.filter((q) => q.x <= b.x - 0.9).pop() || a).ca,
        lo = Math.min(...pts.map((q) => q.ca)),
        hi = Math.max(...pts.map((q) => q.ca)),
        mid = (lo + hi) / 2,
        half = Math.max(5, (hi - lo) / 2 + 1);
      const X = (q) => Math.round((6 + ((q.x - a.x) / (b.x - a.x || 1)) * 308) * 10) / 10,
        Y = (q) => Math.round((48 - ((q.ca - mid) / half) * 40) * 10) / 10;
      const word = change >= 1 ? 'Up on a year ago' : change <= -1 ? 'Down on a year ago' : 'Level with a year ago';
      const season = (y) => `${y}/${String((y + 1) % 100).padStart(2, '0')}`;
      return `<div class="card">${head(`<span class="small b">${word}</span>`)}
        <svg viewBox="0 0 320 96" role="img" aria-label="Ability since ${season(a.y)}: ${word.toLowerCase()}" style="width:100%;height:auto;margin-top:8px;display:block">
          ${[8, 48, 88].map((y) => `<line x1="6" x2="314" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/>`).join('')}
          <polyline points="${pts.map((q) => `${X(q)},${Y(q)}`).join(' ')}" fill="none" stroke="var(--acc2)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
          <circle cx="${X(b)}" cy="${Y(b)}" r="4.5" fill="var(--acc2)" stroke="var(--card)" stroke-width="2"/>
        </svg>
        <div class="row tiny" style="margin-top:6px"><span class="grow"><span class="dim">${season(a.y)}</span> ${C.starText(a.ca, p.pos)}</span><span><span class="dim">Now</span> ${C.starText(b.ca, p.pos)}</span></div></div>`;
    };
    const posCard = p.posLog
      ? `<div class="card"><div class="h3">Positions</div>${p.posLog
          .slice()
          .reverse()
          .map(
            (e) =>
              `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span class="grow">${e.to ? `Moved from ${posName(e.from)} to ${posName(e.to)}` : `Became comfortable at ${posName(e.learned)}`}</span><span class="dim">${e.y}</span></div>`,
          )
          .join('')}</div>`
      : '';
    const secCareer = `${own ? devCard() : ''}${UI.seasonsCard(p, history)}
      ${UI.careerCard(p, history)}
      <div class="card"><div class="h3">Career</div><div class="row small" style="margin:8px 0"><span class="grow muted">Total</span><b>${U.plural(careerApps, 'game')} · ${p.pos === 'GK' ? gkSheets(p) : `${U.plural(careerGoals, 'goal')}`}</b></div>
        ${p.career.spells
          .map((sp, i) => ({ ...sp, first: i === 0 }))
          .reverse()
          .map(
            (sp) =>
              `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)">${CL(sp.c) ? C.crest(CL(sp.c), 18) : ''}<div class="grow ${CL(sp.c) ? 'tap' : ''}" ${CL(sp.c) ? `data-act="clubView" data-id="${sp.c}"` : ''}><div>${esc(CL(sp.c) ? CL(sp.c).name : '—')}</div><div class="tiny dim">${sp.loan ? 'Loan · ' : sp.fee != null ? `${sp.fee ? U.money(sp.fee) : 'Free'} · ` : sp.first ? '' : 'Fee undisclosed · '}${sp.to ? seasonSpan(sp.from, sp.to) : `${seasonSpan(sp.from, null)}–now`}</div></div><b style="margin-left:8px">${sp.apps}/${sp.goals}</b></div>`,
          )
          .join('')}
        <div class="row small" style="margin-top:8px"><span class="grow muted">International</span><b>${p.intl && p.intl.caps ? natLink(`${C.flag(playsFor)} ${p.intl.caps} cap${p.intl.caps === 1 ? '' : 's'} · ${p.pos === 'GK' ? `${p.intl.cs ?? '—'} clean sheets` : `${p.intl.goals} goal${p.intl.goals === 1 ? '' : 's'}`}`) : `<span class="dim" style="font-weight:600">Uncapped${p.nat2 ? ' · free to choose' : ''}</span>`}</b></div>
        ${p.honours && p.honours.length ? `<div class="row small" style="margin-top:8px"><span class="grow muted">Honours</span><b>${honoursLine(p)}</b></div>` : ''}
        ${trainedRows(p)}
        <div class="row small" style="margin-top:8px"><span class="grow muted">Contract</span><b>until ${p.contract}</b></div></div>
      ${posCard}
      ${UI.natCard(p)}`;
    const secDetails = `${own ? moodCard() : ''}
      ${naturalCard(p)}
      ${persuadeCard(p)}
      ${bioCard(p)}
      ${injuryCard(p)}`;
    const tab = UI._ptab && UI._ptab.pid === p.id ? UI._ptab.v : 'overview';
    const tabs = [
      ['overview', 'Overview'],
      ['attrs', 'Attributes'],
      ['career', 'Career'],
      ['details', own ? 'Mood and deal' : 'Details'],
    ];
    const body = { overview: secOverview, attrs: secAttrs, career: secCareer, details: secDetails }[tab] || secOverview;
    return `<div class="pcard-hero" style="--c1:${U.heroShade(col)}"><div class="row" style="align-items:flex-start"><div class="grow"><div class="tiny b" style="opacity:.85;letter-spacing:1px;text-transform:uppercase">${p.clubId && p.no ? `#${p.no} · ` : ''}${D.POS_NAME[p.pos]}${altLine(p)} · ${p.foot} foot</div><div class="h1" style="margin-top:6px">${p.fn ? `${esc(p.fn)}<br>` : ''}${esc(p.ln)}</div>${W.nickname(p) && (own || v.k >= 40) ? `<div class="small" style="margin-top:4px;opacity:.9">&ldquo;${esc(W.nickname(p))}&rdquo;</div>` : ''}${own ? '' : `<div style="margin-top:6px">${UI.followBtn('player', p.id, true)}</div>`}<div class="small" style="margin-top:8px;opacity:.9">${natLink(`${C.flag(playsFor)} ${esc(D.NATIONS[playsFor].name)}`)} · <b title="International appearances">${p.intl && p.intl.caps ? `${p.intl.caps} cap${p.intl.caps === 1 ? '' : 's'}` : 'Uncapped'}</b>${p.nat2 && D.NATIONS[otherNat] ? ` · <span title="${p.alleg ? 'Has chosen to play for ' + esc(D.NATIONS[playsFor].name) : p.natur && p.natur.code === otherNat ? 'Naturalised in ' + p.natur.year : 'Eligible through family'}">${C.flag(otherNat)} ${esc(D.NATIONS[otherNat].name)} (${FM.Intl.uncapped(p) ? 'eligible' : 'not available: capped'})</span>` : ''}<br>${age} yrs${p.heritage && D.HERITAGE_LABEL[p.heritage] ? ` · ${esc(D.HERITAGE_LABEL[p.heritage])} heritage` : ''}${c ? ` · <span class="tap" data-act="clubView" data-id="${c.id}" style="text-decoration:underline dotted">${esc(c.name)}</span>` : ''}</div></div>${c ? `<span class="tap" data-act="clubView" data-id="${c.id}">${C.crest(c, 48)}</span>` : ''}</div>
      <div class="row" style="margin-top:14px;gap:14px"><div><div class="tiny" style="opacity:.75">RATING</div>${C.playerStars(p)}<div class="tiny" style="opacity:.85" title="Stars are measured against ${esc(S().comps[W.refComp()].name)}, the league you manage in: three and a half is a typical starter there, five among the best. In a lower league the same player rates higher. The faded stars are his potential.">${C.playerOverall(p)} in the ${esc(S().comps[W.refComp()].name)}${(own || v.k >= 40) && C.posOveralls(p) ? ` · ${C.posOveralls(p)}` : ''}${own && p.pa0 !== undefined && Math.abs(p.pa - p.pa0) >= 4 ? ` · <span title="His potential has ${p.pa > p.pa0 ? 'risen' : 'fallen'} since we first assessed him" style="color:${p.pa > p.pa0 ? '#9be37a' : '#ff9d9d'}">potential ${p.pa > p.pa0 ? '▲' : '▼'}</span>` : ''}</div></div><div><div class="tiny" style="opacity:.75">VALUE</div><b>${own || v.k >= 30 ? U.money(p.value) : '?'}</b></div><div><div class="tiny" style="opacity:.75">WAGE</div><b>${own || v.k >= 30 ? U.money(p.wage) + '/wk' : '?'}</b></div>${own ? `<div><div class="tiny" style="opacity:.75">MORALE</div><b>${UI.moodFace(me)} ${ml}</b></div>` : ''}</div></div>
      <div class="row small" style="margin:10px 2px 0;gap:8px" title="How well known he is, 1 to 99: his ability, caps, honours, games played and the club he plays for"><span class="dim">Reputation</span><b>${W.repLabel(W.rep(p))}</b><div class="grow">${C.bar(W.rep(p), 'var(--acc2)')}</div><span class="dim">${W.rep(p)}</span></div>
      <div class="sp"></div>
      ${ownActions}
      <div class="seg ptabs" style="margin:4px 0 12px">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="ptab" data-v="${k}" data-id="${p.id}">${l}</button>`).join('')}</div>
      ${body}`;
  }
  // The national team you manage and a foreign player at a club in its country who could be naturalised for it: how far he is
  const naturalCard = (p) => {
    const w = FM.Intl.naturalFor ? FM.Intl.naturalFor(p) : null;
    if (!w) return '';
    const nt = S().nteams[S().user.nation];
    return `<div class="card"><div class="row"><div class="h3 grow">Naturalising for ${esc(nt.name)}</div><b class="small">${w.ready ? 'Qualified' : `${w.years} of ${U.plural(w.need, 'year')}`}</b></div><div style="margin-top:8px">${C.bar(Math.min(100, (w.years / w.need) * 100), w.ready ? 'var(--good)' : 'var(--acc2)')}</div><div class="tiny dim" style="margin-top:6px">${w.ready ? `He has lived here long enough. Each year the federation has about a ${Math.round(w.rate * 100)}% chance of pushing his citizenship through, up to its limit for the season.` : `${U.plural(w.need - w.years, 'more year')} at a club in ${esc(nt.name)} before he can be naturalised; the federation wants him for the squad.`} He is eligible only if he has not been capped.</div></div>`;
  };
  // A keeper's clean sheets are counted only in the seasons the game has a record of: said so when his career is longer
  const gkSheets = (p) => {
    const cs = (p.history || []).reduce((t, h) => t + (h.cs || 0), 0) + (p.season.cs || 0),
      tracked = (p.history || []).reduce((t, h) => t + (h.apps || 0), 0) + (p.season.apps || 0);
    return p.career.apps > tracked + 2
      ? `${cs} clean sheets in ${U.plural(tracked, 'game')} on record`
      : `${cs} clean sheets`;
  };
  // A span of seasons as the season rows write them: his first and last season at a club (years are the seasons' starts)
  const seasonSpan = (from, to) => {
    const lab = (y) => `${y}/${String((y + 1) % 100).padStart(2, '0')}`;
    return to && to !== from ? `${lab(from)}–${lab(to)}` : lab(from);
  };
  UI.seasonSpan = seasonSpan;
  // This season's numbers: keepers their own (clean sheets, saves, save %, goals prevented), outfielders theirs,
  // with per-90 figures where they say more than totals
  UI.statsCard = function (p, avg) {
    const st = p.season,
      gk = p.pos === 'GK',
      m = st.mins || 0,
      p90 = (x) => (m >= 270 ? ((x * 90) / m).toFixed(2) : '—');
    const cell = (v, l, sub) =>
      `<div class="kpi" style="padding:8px 4px"><div class="v" style="font-size:18px">${v}</div><div class="l">${l}</div>${sub ? `<div class="tiny dim">${sub}</div>` : ''}</div>`;
    // (a keeper with games and goals against but no saves counted has no shot record to read, as in older and imported seasons:
    // no save rate is shown rather than 0%)
    const faced =
      (st.sv || 0) + (st.ga || 0) && !((st.sv || 0) === 0 && (st.ga || 0) > 0 && (st.apps || 0) >= 3)
        ? (st.sv || 0) + (st.ga || 0)
        : 0;
    const cells = gk
      ? [
          cell(st.apps, 'Apps', `${m} mins`),
          cell(st.cs || 0, 'Clean sheets'),
          cell(st.ga || 0, 'Conceded', m >= 270 ? `${p90(st.ga || 0)} per 90` : ''),
          cell(st.sv || 0, 'Saves'),
          cell(faced ? Math.round((100 * (st.sv || 0)) / faced) + '%' : '—', 'Save %'),
          cell(
            faced ? ((st.xga || 0) - (st.ga || 0) >= 0 ? '+' : '') + ((st.xga || 0) - (st.ga || 0)).toFixed(1) : '—',
            'Goals prevented',
            'xG faced − conceded',
          ),
          cell(avg, 'Avg rating'),
          cell(st.motm, 'MOTM'),
        ]
      : [
          cell(st.apps, 'Apps', `${m} mins`),
          cell(st.goals, 'Goals', p90(st.goals) !== '—' ? `${p90(st.goals)} per 90` : ''),
          cell(st.ast, 'Assists', p90(st.ast) !== '—' ? `${p90(st.ast)} per 90` : ''),
          cell(st.sh || 0, 'Shots', st.sh ? `${st.sot || 0} on target` : ''),
          cell(st.kp || 0, 'Chances made'),
          cell(st.tk || 0, 'Tackles', st.ic ? `${st.ic} interceptions` : ''),
          cell(avg, 'Avg rating'),
          cell(st.motm, 'MOTM', st.yc || st.rc ? `${st.yc}${st.rc}` : ''),
        ];
    return `<div class="card"><div class="row"><div class="h3 grow">${FM.Season.seasonLabel()} season</div>${['DEF'].includes(D.POS_GROUP[p.pos]) && st.cs ? `<span class="tiny dim">${st.cs} clean sheets</span>` : ''}</div>
      <div class="kpis" style="grid-template-columns:repeat(4,1fr);margin-top:8px">${cells.join('')}</div>
      <div class="tiny dim" style="margin-top:6px">Shots, chances, tackles, minutes and keeper numbers come from fully simulated matches.</div></div>`;
  };
  // This season so far and every season he has played, a row per club (a mid-season move gets two)
  // Where he grew up and was born, his family, his passports and the nations he could play for, and why (js/citizenship.js)
  UI.natCard = function (p) {
    const birth = W.birthOf(p),
      cit = W.citizenships(p),
      elig = W.eligibleFor(p).filter((c) => c !== p.nat),
      kin = W.originsOf(p);
    if (birth === p.nat && cit.length === 1 && !kin.length && !elig.length && !p.youthCaps) return '';
    const nm = (c) => (D.NATIONS[c] ? `${C.flag(c)} ${esc(D.NATIONS[c].name)}` : esc(c)),
      row = (label, html) =>
        `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line);align-items:flex-start;gap:10px"><span class="dim" style="width:104px;flex:none">${label}</span><div class="grow" style="min-width:0">${html}</div></div>`;
    const plays = FM.Intl && FM.Intl.nationOf(p),
      capped = p.intl && p.intl.caps > 0;
    return `<div class="card"><div class="h3">Nationality</div>
      ${row('Grew up in', nm(p.nat))}
      ${birth !== p.nat ? row('Born in', nm(birth)) : ''}
      ${kin.length ? row('Family', kin.map(([c, s]) => `${{ 1: 'both parents', 0.5: 'one parent', 0.25: 'a grandparent' }[s] || 'family'} from ${nm(c)}`).join(', ')) : ''}
      ${cit.length > 1 ? row('Passports', cit.map(nm).join(', ')) : ''}
      ${elig.length ? row('Could play for', elig.map((c) => `${nm(c)} <span class="dim">· ${esc(W.eligibilityText(p, c) || '')}</span>`).join('<br>')) : ''}
      ${
        p.youthCaps
          ? row(
              'Youth caps',
              Object.entries(p.youthCaps)
                .map(([c, n]) => `${nm(c)} <span class="dim">· ${U.plural(n, 'cap')}</span>`)
                .join('<br>'),
            )
          : ''
      }
      ${plays && (capped || p.alleg) ? row('Plays for', `${nm(plays)}${capped ? ` <span class="dim">· ${U.plural(p.intl.caps, 'cap')}: tied to this nation</span>` : ''}`) : ''}</div>`;
  };
  UI.seasonsCard = function (p, history) {
    const gk = p.pos === 'GK';
    // The columns: a heading, the value of a row, whether a total makes sense and (for a decimal) its places. A season the game
    // played without the full match detail (a lower league) shows a dash where there is nothing counted.
    const one = (x) => (x ? (Math.round(x * 10) / 10).toFixed(1) : '—');
    const n = (x) => x || '—';
    const cols = gk
      ? [
          ['Level', (h) => (h.ca ? C.starText(h.ca, p.pos) : '—'), null],
          ['Apps', (h) => h.apps, 'apps'],
          ['Mins', (h) => n(h.mins), 'mins'],
          ['CS', (h) => h.cs || 0, 'cs'],
          ['Conc', (h) => h.ga || 0, 'ga'],
          ['xGA', (h) => one(h.xga), 'xga', 1],
          ['Saves', (h) => n(h.sv), 'sv'],
          [
            'Sv%',
            (h) => (h.sv ? Math.round((100 * h.sv) / (h.sv + (h.ga || 0))) + '%' : '—'), // (no saves counted is no record of them, not 0%)
            null,
          ],
          ['Rtg', (h) => (h.r ? h.r.toFixed(2) : '—'), null],
          ['MotM', (h) => h.motm || 0, 'motm'],
          ['YC', (h) => h.yc || 0, 'yc'],
          ['RC', (h) => h.rc || 0, 'rc'],
        ]
      : [
          ['Level', (h) => (h.ca ? C.starText(h.ca, p.pos) : '—'), null],
          ['Apps', (h) => h.apps, 'apps'],
          ['Mins', (h) => n(h.mins), 'mins'],
          ['G', (h) => h.g, 'g'],
          ['A', (h) => h.a || 0, 'a'],
          ['xG', (h) => one(h.xg), 'xg', 1],
          ['xA', (h) => one(h.xa), 'xa', 1],
          ['Sh', (h) => n(h.sh), 'sh'],
          ['SoT', (h) => n(h.sot), 'sot'],
          ['KP', (h) => n(h.kp), 'kp'],
          ['Tkl', (h) => n(h.tk), 'tk'],
          ['Int', (h) => n(h.ic), 'ic'],
          ['Rtg', (h) => (h.r ? h.r.toFixed(2) : '—'), null],
          ['MotM', (h) => h.motm || 0, 'motm'],
          ['YC', (h) => h.yc || 0, 'yc'],
          ['RC', (h) => h.rc || 0, 'rc'],
        ];
    const row = (h) => {
      const c = CL(h.c);
      // (a season the game has no record of is rebuilt: games and goals only, the rest a dash)
      const cell = ([head, f]) => (h.est ? (head === 'Apps' ? h.apps : head === 'G' && !gk ? h.g : '—') : f(h));
      return `<tr${h.est ? ' class="dim"' : ''}><td class="l">${h.y}/${String((h.y + 1) % 100).padStart(2, '0')}${h.now ? ' <span class="tiny" style="color:var(--acc)" title="This season so far">now</span>' : ''}${h.est ? ' <span class="tiny" title="The game has no record of this season: the club and the numbers are worked out from his career">~</span>' : ''}</td><td class="l"><span class="row" style="gap:6px">${c ? C.crest(c, 16) : ''}<span class="ellip ${c ? 'tap' : ''}" ${c ? `data-act="clubView" data-id="${c.id}"` : ''} style="max-width:110px">${c ? esc(c.name) : '—'}</span></span></td>${cols.map((col) => `<td>${cell(col)}</td>`).join('')}</tr>`;
    };
    // Every season since he was 16, one row each: those the game recorded and the others rebuilt from his spells and career totals
    // (W.fullHistory), so there are no "earlier" or "before" lines
    const all = W.fullHistory(p, history);
    if (!all.length) return '';
    const total = ([head, , key, dec]) => {
      if (head === 'Apps') return all.reduce((t, h) => t + h.apps, 0);
      if (head === 'G') return all.reduce((t, h) => t + h.g, 0);
      if (head === 'Sv%') {
        const sv = all.reduce((t, h) => t + (h.sv || 0), 0),
          ga = all.reduce((t, h) => t + (h.ga || 0), 0);
        return sv ? Math.round((100 * sv) / (sv + ga)) + '%' : '';
      }
      if (!key) return '';
      const t = all.reduce((x, h) => x + (h[key] || 0), 0);
      return t ? (dec ? t.toFixed(1) : t) : '';
    };
    return `<div class="card"><div class="h3">Season by season</div>
      <div style="overflow-x:auto"><table class="t" style="margin-top:8px"><tr><th class="l">Season</th><th class="l">Club</th>${cols.map(([h]) => `<th>${h}</th>`).join('')}</tr>
      ${all.map(row).join('')}
      <tr style="font-weight:700"><td class="l">Total</td><td></td>${cols.map((c) => `<td>${total(c)}</td>`).join('')}</tr></table></div>
      <div class="tiny dim" style="margin-top:6px">Scroll across for every column. Level is his ability that season, in stars, so the numbers read against it. Minutes, shots, chances, tackles, expected goals and keeper numbers are counted in fully simulated matches; a dash is a season without them.</div></div>`;
  };
  // Every move he has made (fee, loan or free) and every trophy and award the archive holds for him: league and cup titles in
  // the seasons he played for the winner, and the individual awards of each league and cup
  UI.careerCard = function (p, history) {
    const S_ = S(),
      name = (id) => (CL(id) ? CL(id).name : '—');
    const sp = p.career.spells.filter((x) => CL(x.c));
    const moves = sp
      .map((x, i) => {
        const prev = sp[i - 1];
        const how = x.loan
          ? 'Loan'
          : x.fee != null
            ? x.fee
              ? U.money(x.fee)
              : 'Free'
            : i === 0
              ? 'Start'
              : 'Fee undisclosed';
        return { y: x.from, text: `${prev ? `${name(prev.c)} → ` : ''}${name(x.c)}`, how };
      })
      .reverse();
    const played = new Set(history.filter((h) => h.apps > 0).map((h) => `${h.y}|${h.c}`));
    const titles = [],
      awards = [];
    for (const e of S_.archive || []) {
      const mine = (c) => c && played.has(`${e.year}|${c}`);
      for (const c of Object.values(e.comps || {})) {
        const won = c.champions ? c.champions.some(mine) : mine(c.champion);
        if (won) titles.push([e.year, c.name]);
        const a = c.awards;
        if (!a) continue;
        if (a.player && a.player.pid === p.id) awards.push([e.year, `${c.name}: best player`]);
        if (a.boot && a.boot.pid === p.id) awards.push([e.year, `${c.name}: top scorer (${a.boot.goals})`]);
        if (a.assists && a.assists.pid === p.id)
          awards.push([e.year, `${c.name}: most assists (${a.assists.assists})`]);
        if (a.young && a.young.pid === p.id) awards.push([e.year, `${c.name}: best young player`]);
        if (a.keeper && a.keeper.pid === p.id) awards.push([e.year, `${c.name}: best goalkeeper`]);
        if ((a.xi || []).some((x) => x.id === p.id)) awards.push([e.year, `${c.name}: team of the season`]);
      }
      for (const c of Object.values(e.cups || {})) {
        if (mine(c.winner)) titles.push([e.year, c.name]);
        const a = c.awards;
        if (a && a.player && a.player.pid === p.id) awards.push([e.year, `${c.name}: best player`]);
        if (a && a.boot && a.boot.pid === p.id) awards.push([e.year, `${c.name}: top scorer (${a.boot.goals})`]);
      }
      const w = e.worldXI;
      if (w && w.best && w.best.pid === p.id) awards.push([e.year, 'World player of the year']);
      else if (w && (w.xi || []).some((x) => x.id === p.id)) awards.push([e.year, 'World best XI']);
    }
    for (const h of p.honours || [])
      if (h[1] === 'potm') awards.push([h[0], `Player of the Month (${String(h[3]).slice(0, 3)})`]);
    const label = (y) => `${y}/${String((y + 1) % 100).padStart(2, '0')}`;
    const list = (rows) =>
      rows
        .slice()
        .sort((a, b) => b[0] - a[0])
        .map(
          ([y, t]) =>
            `<div class="row small" style="padding:5px 0;border-top:1px solid var(--line)"><span class="dim" style="width:64px">${label(y)}</span><span class="grow">${esc(t)}</span></div>`,
        )
        .join('');
    if (!moves.length && !titles.length && !awards.length) return '';
    return `${
      moves.length > 1 || moves.some((m) => m.how !== 'Start')
        ? `<div class="card"><div class="h3">Transfers</div>${moves
            .map(
              (m) =>
                `<div class="row small" style="padding:5px 0;border-top:1px solid var(--line)"><span class="dim" style="width:64px">${m.y}</span><span class="grow">${esc(m.text)}</span><b>${esc(m.how)}</b></div>`,
            )
            .join('')}</div>`
        : ''
    }${titles.length ? `<div class="card"><div class="h3">Trophies</div>${list(titles)}</div>` : ''}${awards.length ? `<div class="card"><div class="h3">Awards</div>${list(awards)}</div>` : ''}`;
  };
  // Where he counts as trained and for whom he is homegrown (the registration rules read the same record)
  const trainedRows = (p) => {
    const R = FM.Reg,
      t = R.trained(p);
    const nat = (code) => (D.NATIONS[code] ? `${C.flag(code)} ${esc(D.NATIONS[code].name)}` : esc(code));
    const where = t.club
      ? `<span class="tap" data-act="clubView" data-id="${t.club.id}">${C.crest(t.club, 16)} ${esc(t.club.name)}</span> <span class="dim" style="font-weight:400">(${nat(t.club.nat)})</span>`
      : `<span class="dim" style="font-weight:400">a youth academy in</span> ${nat(t.home)}`;
    // (the seasons are counted from the career table's own rows, so the line agrees with the table: a spell's last year may be the summer he left)
    let rowSeasons = 0;
    if (t.why === 'record' && t.club)
      rowSeasons = W.fullHistory(p, (p.history || []).slice().reverse()).filter(
        (h) => h.c === t.club.id && h.y - p.born >= 15 && h.y - p.born <= 21,
      ).length;
    const how =
      t.why === 'academy'
        ? 'came through its academy'
        : t.why === 'record'
          ? `${U.plural(rowSeasons || t.seasons, 'season')} there between 15 and 21`
          : 'his youth club, from before the game began';
    const others = t.nations.filter((n) => n !== t.home);
    const hg = `${nat(t.home)}${others.length ? `<div class="tiny dim" style="font-weight:400">also homegrown for ${others.map(nat).join(', ')}</div>` : ''}`;
    const own = p.clubId && CL(p.clubId) && CL(p.clubId).nat;
    const need = own && R.rulesFor(CL(p.clubId)) && R.rulesFor(CL(p.clubId)).squad;
    return `<div class="row small" style="margin-top:8px;align-items:flex-start"><span class="grow muted">Trained</span><b style="text-align:right">${where}<div class="tiny dim" style="font-weight:400">${how}</div></b></div>
        ${p.draftClub && CL(p.draftClub) ? `<div class="row small" style="margin-top:8px"><span class="grow muted">${p.uni ? 'University route' : 'Drafted'}</span><b>${p.draftYear} · ${esc(CL(p.draftClub).name)}</b></div>` : ''}
        <div class="row small" style="margin-top:8px;align-items:flex-start"><span class="grow muted">Homegrown in ${UI.term('homegrown')}</span><b style="text-align:right">${hg}${need ? `<div class="tiny" style="font-weight:400;color:var(--${t.nations.includes(own) ? 'good' : 'warn'})">${t.nations.includes(own) ? 'counts as homegrown here' : 'not homegrown here: takes a place on the squad list'}</div>` : ''}</b></div>`;
  };
  // As national team manager: a player eligible for your nation who plays for another (or has not chosen) can be asked
  // to commit, if he has not yet been capped
  function persuadeCard(p) {
    const s = S(),
      t = s.user.nation && s.nteams[s.user.nation];
    if (!t || (p.nat !== t.code && p.nat2 !== t.code) || FM.Intl.nationOf(p) === t.code) return '';
    const live = FM.Intl.uncapped(p) && p.askY !== s.year,
      ch = FM.Intl.persuadeChance(p);
    return `<div class="card"><div class="h3">Play for ${esc(t.name)}?</div>
      <div class="small muted" style="margin:6px 0 10px">${
        !FM.Intl.uncapped(p)
          ? `${esc(W.short(p))} has played for ${esc(D.NATIONS[FM.Intl.nationOf(p)].name)} and is tied to them.`
          : `${esc(W.short(p))} is eligible for ${esc(t.name)} and has not been capped. Chances of winning him over: <b>${ch >= 0.6 ? 'good' : ch >= 0.35 ? 'fair' : 'slim'}</b>.${p.askY === s.year ? ' You have asked him this year.' : ''}`
      }</div>
      ${live ? `<button class="btn pri block" data-act="ntPersuade" data-id="${p.id}">Ask him to commit to ${esc(t.name)}</button>` : ''}</div>`;
  }
  // His story in words, from what the game has recorded: where he started, each move and what it cost, his totals,
  // caps, honours and his worst injury. (A long career shows the first move and the latest few.)
  function bioCard(p) {
    const nat = D.NATIONS[p.nat],
      cn = (id) => (CL(id) ? CL(id).name : null),
      sp = p.career.spells.filter((x) => cn(x.c)),
      out = [];
    out.push(
      `Born in ${p.born}, ${/^[aeiou]/i.test(D.POS_NAME[p.pos]) ? 'an' : 'a'} ${D.POS_NAME[p.pos].toLowerCase()}${nat ? ` from ${nat.name}` : ''}${W.birthOf(p) !== p.nat && D.NATIONS[W.birthOf(p)] ? `, born in ${D.NATIONS[W.birthOf(p)].name}` : ''}${p.nat2 && D.NATIONS[p.nat2] ? (W.holdsPassport(p, p.nat2) ? `, with a ${D.NATIONS[p.nat2].name} passport` : `, also eligible for ${D.NATIONS[p.nat2].name}`) : ''}${p.heritage && D.HERITAGE_LABEL[p.heritage] ? ` of ${D.HERITAGE_LABEL[p.heritage]} heritage${W.originsOf(p)[0] && D.NATIONS[W.originsOf(p)[0][0]] ? ` (${{ 1: 'both parents', 0.5: 'one parent', 0.25: 'a grandparent' }[W.originsOf(p)[0][1]] || 'family'} from ${D.NATIONS[W.originsOf(p)[0][0]].name})` : ''}` : ''}.`,
    );
    // players made with the world have games from before their recorded clubs
    const earlier = p.career.apps - p.career.spells.reduce((t, x) => t + x.apps, 0);
    const moves = sp.map((x, i) => {
      const club = cn(x.c),
        span = UI.seasonSpan(x.from, x.to);
      if (x.loan) return `On loan at ${club} (${span}).`;
      if (i === 0 && earlier > 30)
        return `By ${x.from} he was at ${club}, with about ${U.plural(earlier, 'game')} already behind him.`;
      if (i === 0)
        return p.youth === x.c ? `Came through ${club}'s academy.` : `Began his career at ${club} in ${x.from}.`;
      if (x.fee != null)
        return `Joined ${club} in ${x.from} ${x.fee ? `for ${U.money(x.fee)}` : 'on a free transfer'}.`;
      return `Moved to ${club} in ${x.from} (fee undisclosed).`;
    });
    out.push(...(moves.length > 6 ? [moves[0], '…', ...moves.slice(-4)] : moves));
    if (p.breakout)
      out.push(
        `A late bloomer: he came good in ${p.breakout}, at ${p.breakout - p.born}, after years out of the spotlight.`,
      );
    if (W.hasTrait(p, 'Journeyman'))
      out.push(`A journeyman: ${U.plural(FM.Season.permClubs(p), 'club')} in a career spent moving on.`);
    const gk = p.pos === 'GK',
      cs = (p.history || []).reduce((t, h) => t + (h.cs || 0), 0) + (p.season.cs || 0);
    if (p.career.apps)
      out.push(
        `${U.plural(p.career.apps, 'game')}${gk ? ` and ${cs} clean sheets` : ` and ${U.plural(p.career.goals, 'goal')}`} so far.`,
      );
    if (p.intl && p.intl.caps)
      out.push(`Capped ${p.intl.caps} times by ${nat ? nat.name : 'his country'}, first in ${p.intl.first}.`);
    const potm = (p.honours || []).filter((h) => h[1] === 'potm').length;
    if (potm) out.push(`Player of the Month ${potm > 1 ? `${potm} times` : 'once'}.`);
    const worst = (p.injHist || []).slice().sort((a, b) => b[2] - a[2])[0];
    if (worst && worst[2] >= 8)
      out.push(`His longest layoff: ${worst[1].toLowerCase()}, ${U.plural(worst[2], 'week')} (${worst[0]}).`);
    return `<div class="card"><div class="h3">Story so far</div><div class="small" style="margin-top:8px;line-height:1.6">${out.map(esc).join(' ')}</div>${p.career.apps ? `<button class="btn sm block" style="margin-top:10px" data-act="sharePlayer" data-id="${esc(p.id)}">Share career as a card</button>` : ''}</div>${chainCard(p)}`;
  }
  // His career on one picture (the story card's layout)
  UI.acts.sharePlayer = (d) => {
    const p = S().players[d.id];
    if (!p) return;
    const gk = p.pos === 'GK',
      cs = (p.history || []).reduce((t, h) => t + (h.cs || 0), 0) + (p.season.cs || 0),
      c = p.clubId && CL(p.clubId);
    UI.shareStory({
      kicker: p.retired ? 'A CAREER' : 'CAREER SO FAR',
      title: W.name(p),
      sub: [
        c ? c.name : 'Without a club',
        U.plural(p.career.apps, 'game'),
        gk ? U.plural(cs, 'clean sheet') : U.plural(p.career.goals, 'goal'),
        p.intl && p.intl.caps ? U.plural(p.intl.caps, 'cap') : '',
        U.plural(new Set(p.career.spells.map((s) => s.c)).size, 'club'),
      ]
        .filter(Boolean)
        .join(' · '),
      // (a handful is no headline: a defender's card leads with his games)
      big: String((gk ? cs : p.career.goals) >= 10 ? (gk ? cs : p.career.goals) : p.career.apps),
      clubId: p.clubId,
    });
  };
  // What came of your choices about him (FM.People.threadStart)
  function chainCard(p) {
    if (!p.chain || !p.chain.length) return '';
    return `<div class="card"><div class="h3">What came of it</div>${p.chain.map((x) => `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line);gap:8px"><span class="dim" style="width:44px">${x.y}</span><span class="grow">${esc(x.text)}</span></div>`).join('')}</div>`;
  }
  // Player of the month awards, grouped: "Player of the Month ×2 (Oct 2026, Jan 2027)"
  function honoursLine(p) {
    const potm = p.honours.filter((h) => h[1] === 'potm');
    return potm.length
      ? `Player of the Month${potm.length > 1 ? ` ×${potm.length}` : ''} <span class="dim" style="font-weight:400">(${potm
          .slice(-3)
          .map((h) => `${esc(String(h[3]).slice(0, 3))} ${h[0]}`)
          .join(', ')})</span>`
      : '';
  }
  // Injury history: every layoff at a fully simulated club, and a warning when one problem keeps coming back
  function injuryCard(p) {
    const inj = FM.Records.injurySummary(p);
    const now = p.inj
      ? `<div class="warnline" style="margin:10px 0 4px">${esc(p.inj.type)} — back in ${FM.Injury.range(FM.Injury.weeksLeft(p))}${p.inj.surgery ? ' (after surgery)' : ''}.</div>`
      : W.ownPlayer(p) && p.injRisk
        ? `<div class="warnline" style="margin:10px 0 4px">Just back from ${p.injRisk.rushed ? 'a rushed return' : 'injury'} — a higher risk of a setback for the next few weeks.</div>`
        : '';
    if (!inj) return now ? `<div class="card"><div class="h3">Fitness</div>${now}</div>` : '';
    // Same rule as the scout report: another club's medical record is known only once he's well scouted
    const v = FM.Scouting.view(p);
    if (!v.own && !v.injury) return '';
    const seasons = new Set(inj.list.map((x) => x.y)).size;
    return `<div class="card"><div class="row"><div class="h3 grow">Injury history</div><span class="small dim">${inj.list.length} injur${inj.list.length === 1 ? 'y' : 'ies'} · ${U.plural(inj.weeks, 'week')} out${seasons > 1 ? ` · ${U.plural(seasons, 'season')}` : ''}</span></div>
      ${now}${inj.recurring ? `<div class="warnline" style="margin:10px 0 4px">Recurring ${esc(inj.recurring.part)} problems — ${inj.recurring.n} in the last two seasons. The medical team advise managing his minutes.</div>` : ''}
      ${inj.list
        .slice()
        .reverse()
        .map(
          (x) =>
            `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span class="dim" style="width:44px">${x.y}</span><span class="grow">${esc(x.type)}</span><b>${x.weeks}w</b></div>`,
        )
        .join('')}</div>`;
  }

  UI.acts.shortlist = (d) => {
    const sl = S().user.shortlist,
      i = sl.indexOf(d.id);
    i >= 0 ? sl.splice(i, 1) : sl.push(d.id);
    UI.refreshSheet(playerHTML(P(d.id)));
    UI.save();
  };
  UI.acts.listPlayer = (d) => {
    const p = P(d.id);
    p.listed = !p.listed;
    UI.toast(p.listed ? 'Transfer listed — bids will come in when the window is open' : 'Removed from transfer list');
    UI.refreshSheet(playerHTML(p));
    UI.save();
  };
  UI.acts.loanList = (d) => {
    const p = P(d.id);
    p.loanListed = !p.loanListed;
    UI.toast(
      p.loanListed ? 'Loan listed: clubs will ask for him when the window is open' : 'Removed from the loan list',
    );
    UI.refreshSheet(playerHTML(p));
    UI.save();
  };
  UI.acts.offerLoan = (d) => {
    const p = P(d.id),
      r = FM.Market.offerLoan(p);
    UI.toast(r.msg, 4000);
    UI.save();
    UI.render();
    if (document.querySelector('.sheet-wrap') && P(d.id)) UI.refreshSheet(playerHTML(p));
  };
  UI.acts.offerClubs = (d) => {
    const p = P(d.id),
      r = FM.Transfers.offerToClubs(p);
    UI.toast(r.msg, 4000);
    UI.save();
    UI.render();
    if (document.querySelector('.sheet-wrap') && P(d.id)) UI.refreshSheet(playerHTML(p));
  };
  UI.acts.intakeRelease = (d) => {
    const n = S().news.find((x) => x.id === d.nid);
    if (!n || n.done) return;
    FM.Season.releaseYouth(P(d.id));
    n.pids = n.pids.filter((id) => id !== d.id);
    UI.save();
    UI.render();
    UI.toast('Released: he joins the free agents');
  };
  UI.acts.trialSign = (d) => {
    const r = FM.Season.signTrialist(P(d.id));
    UI.toast(r.msg, 3500);
    UI.save();
    UI.render();
  };
  UI.acts.trialPass = (d) => {
    FM.Season.passTrialist(P(d.id));
    UI.save();
    UI.render();
  };
  UI.acts.reviewKeep = (d) => {
    const p = P(d.id);
    if (!p) return;
    p.kept = p.kept === S().year ? undefined : S().year;
    UI.save();
    UI.render();
  };
  UI.acts.intakeDone = (d) => {
    const n = S().news.find((x) => x.id === d.nid);
    if (!n) return;
    n.done = true;
    n.read = true;
    UI.save();
    UI.render();
  };
  UI.acts.renew = (d) => {
    const p = P(d.id),
      c = club();
    const dem = Math.round((FM.Transfers.wageDemand(p, c) * 1.05) / 50) * 50;
    if (W.hasTrait(p, 'Mercenary') && p.morale < 50)
      return UI.toast(`${W.short(p)} won't discuss a new deal right now`);
    p.contract = Math.max(p.contract, S().year) + 2;
    p.wage = Math.max(p.wage, dem);
    p.morale = Math.min(100, p.morale + 6);
    UI.toast(`${W.short(p)} signs until ${p.contract} on ${U.money(p.wage)}/wk`);
    UI.refreshSheet(playerHTML(p));
    UI.save();
  };
  UI.acts.scoutPlayer = (d) => {
    const p = P(d.id),
      s = S();
    const reg = FM.Scouting.region(p);
    UI.sheet(
      `<div class="small muted" style="margin-bottom:10px">Who should watch ${esc(W.name(p))}? (${D.REGIONS[reg]})</div>${s.user.scouts
        .map((id) => {
          const sc = s.staff[id];
          return `<div class="card row tap" data-act="doScoutPlayer" data-s="${id}" data-id="${p.id}"><div class="grow"><div class="b">${C.flag(sc.nat)} ${esc(sc.fn + ' ' + sc.ln)}</div><div class="small dim">${Math.round(sc.regions[reg] * 100)}% knowledge of ${D.REGIONS[reg]} · ${Math.max(1, Math.round(3 - 2 * sc.regions[reg]))} week(s)</div></div>${C.bar(sc.regions[reg] * 100)}</div>`;
        })
        .join('')}`,
      { title: 'Assign scout' },
    );
  };
  UI.acts.doScoutPlayer = (d) => {
    if (!FM.Scouting.scoutable(P(d.id))) {
      UI.closeSheet();
      return UI.toast(
        W.userClub().policy.military
          ? `${W.userClub().name} only take conscripts on national service`
          : `${W.userClub().name} only look at ${W.userClub().policy.label} players`,
        3500,
      );
    }
    FM.Scouting.assign(d.s, { type: 'player', pid: d.id });
    UI.save();
    UI.closeSheet();
    UI.toast('Scout assigned — report arrives after matchdays');
  };

  UI.acts.offer = (d) => {
    const p = P(d.id),
      c = club();
    const ask = FM.Transfers.askPrice(p);
    UI._offer = { pid: p.id, fee: ask, wage: FM.Transfers.wageDemand(p, c) };
    offerSheet();
  };
  function offerSheet(msg) {
    const o = UI._offer,
      p = P(o.pid),
      c = club();
    const ask = FM.Transfers.askPrice(p);
    const max = Math.max(ask * 2, 1e6);
    const html = `<div class="row">${C.pos(p)}<div class="grow b">${esc(W.name(p))}</div>${p.clubId ? C.crest(CL(p.clubId), 26) : ''}</div>
      <div class="small dim" style="margin-top:6px">Budget ${U.money(c.budget)} · Window ${FM.Season.windowOpen() ? '<b style="color:var(--acc)">open</b>' : '<b style="color:var(--bad)">closed</b>'}</div>
      ${p.clubId ? `<div class="h3" style="margin-top:16px">Transfer fee: <span id="ofee">${U.money(o.fee)}</span></div><input type="range" min="0" max="${max}" step="50000" value="${o.fee}" style="width:100%" data-input="offerFee">` : '<div class="h3" style="margin-top:16px">Free agent — no fee</div>'}
      <div class="h3" style="margin-top:12px">Wage: <span id="owage">${U.money(o.wage)}</span>/wk</div><input type="range" min="${Math.round(p.wage * 0.5)}" max="${Math.round(Math.max(p.wage, o.wage) * 2.5)}" step="100" value="${o.wage}" style="width:100%" data-input="offerWage">
      ${msg ? `<div class="reply" style="margin-top:12px">${esc(msg)}</div>` : ''}
      <button class="btn pri block" style="margin-top:16px" data-act="submitOffer">Submit offer</button>`;
    if (document.querySelector('.sheet-wrap:last-child #ofee, .sheet-wrap:last-child #owage')) UI.refreshSheet(html);
    else UI.sheet(html, { title: 'Make an offer' });
  }
  UI.acts.offerFee = (d, el) => {
    UI._offer.fee = +el.value;
    document.getElementById('ofee').textContent = U.money(+el.value);
  };
  UI.acts.offerWage = (d, el) => {
    UI._offer.wage = +el.value;
    document.getElementById('owage').textContent = U.money(+el.value);
  };
  UI.acts.submitOffer = () => {
    const o = UI._offer,
      p = P(o.pid);
    const r = FM.Transfers.offer(o.pid, p.clubId ? o.fee : 0, o.wage);
    if (r.ok) {
      UI.closeAllSheets();
      UI.toast(r.msg, 3500);
      UI.save();
      UI.render();
      return;
    }
    if (r.counter) o.fee = r.counter;
    if (r.wageDemand) o.wage = r.wageDemand;
    offerSheet(r.msg);
  };

  // ======================= SCOUTING =======================
  UI.screens.scout = function () {
    const t = UI.sub.scout;
    const newCount = FM.Scouting.unseen();
    const win = FM.Season.windowOpen();
    return (
      `<div class="card flat row" style="padding:10px 14px"><span style="font-size:20px">${win ? '●' : '●'}</span><div class="grow"><div class="b small">Transfer window ${win ? 'OPEN' : 'closed'}</div><div class="tiny dim">${win ? `Deals can be completed now. ${UI.windowLabel()}.` : `${FM.Market.windowInfo().text}.`}</div></div><div class="col" style="align-items:flex-end"><div class="tiny dim">Budget</div><b>${U.money(club().budget)}</b></div></div>` +
      chips('scout', [
        ['scouts', 'Scouts'],
        ['reports', `Reports${newCount ? ` (${newCount})` : ''}`],
        ['search', 'Search'],
        ['shortlist', 'Shortlist'],
        ['market', 'Transfer Centre'],
      ]) +
      { scouts: scoutsView, reports: reportsView, search: searchView, shortlist: shortlistView, market: marketView }[
        t
      ]()
    );
  };
  UI._mk = 'all';
  function marketView() {
    const s = S();
    const all = s.seasonLog.transfers.slice().reverse();
    const intl = all.filter((t) => t.intl);
    const land = (id) => (id && CL(id) ? CL(id).nat : null);
    const flows = {};
    intl.forEach((t) => {
      const k = `${land(t.from)}→${land(t.to)}`;
      flows[k] = flows[k] || { n: 0, fee: 0, from: land(t.from), to: land(t.to) };
      flows[k].n++;
      flows[k].fee += t.fee;
    });
    const list =
      UI._mk === 'intl' ? intl : UI._mk === 'mine' ? all.filter((t) => W.isUser(t.to) || W.isUser(t.from)) : all;
    const spend = U.sum(all, (t) => t.fee);
    return `<div class="kpis"><div class="kpi"><div class="v">${all.length}</div><div class="l">Deals</div></div><div class="kpi"><div class="v">${intl.length}</div><div class="l">International</div></div><div class="kpi"><div class="v">${U.money(spend)}</div><div class="l">Total fees</div></div></div>
      ${
        Object.keys(flows).length
          ? `<div class="card flat"><div class="h3" style="margin-bottom:6px">Cross-border flows</div>${Object.values(
              flows,
            )
              .sort((a, b) => b.fee - a.fee)
              .map(
                (f) =>
                  `<div class="row small" style="padding:5px 0"><span>${C.flag(f.from)} → ${C.flag(f.to)}</span><span class="grow dim">${esc(D.NATIONS[f.from].name)} to ${esc(D.NATIONS[f.to].name)}</span><b>${f.n}</b><span class="dim" style="width:64px;text-align:right">${U.money(f.fee)}</span></div>`,
              )
              .join('')}</div>`
          : ''
      }
      <div class="chips">${[
        ['all', 'All deals'],
        ['intl', 'International'],
        ['mine', 'My club'],
      ]
        .map(([k, l]) => `<button class="chip ${UI._mk === k ? 'on' : ''}" data-act="mk" data-v="${k}">${l}</button>`)
        .join('')}</div>
      <div class="card flat" style="padding:2px 12px">${
        list
          .slice(0, 60)
          .map((t) => {
            const from = t.from && CL(t.from),
              to = CL(t.to);
            return `<div class="row small tap" style="padding:9px 0;border-top:1px solid var(--line)" data-act="player" data-id="${t.pid}"><div class="grow" style="min-width:0"><div class="b ellip">${C.flag(t.nat)} ${esc(t.name)} ${t.intl ? '<span class="pill acc">INTL</span>' : ''}</div><div class="tiny dim ellip">${from ? `${C.flag(from.nat)} ${esc(from.name)}` : 'Free agent'} → ${C.flag(to.nat)} ${esc(to.name)}${t.age ? ` · age ${t.age}` : ''}</div></div>${C.fee(t.fee, W.isUser(t.to) ? 'in' : W.isUser(t.from) ? 'out' : null)}</div>`;
          })
          .join('') || '<div class="empty">No deals yet this season. The market moves when the window is open.</div>'
      }</div>`;
  }
  UI.acts.mk = (d) => {
    UI._mk = d.v;
    UI.render();
  };
  function scoutsView() {
    const s = S();
    return (
      `<div class="small muted" style="margin:0 2px 10px">Scouts have regional strengths. A South America specialist uncovers Argentine talent quickly — but struggles in Asia.</div>` +
      s.user.scouts
        .map((id) => {
          const sc = s.staff[id];
          const a = s.user.assignments.find((x) => x.scout === id);
          const task = !a
            ? '<span class="pill">Idle</span>'
            : a.type === 'region'
              ? `<span class="pill acc">Scouting ${esc(FM.Scouting.regionName(a.region))} · ${a.role ? a.role : a.pos === 'any' ? 'all' : FM.Scouting.posLabel(a.pos)} · ≤${a.maxAge}</span>`
              : `<span class="pill acc">Watching ${esc(P(a.pid) ? W.short(P(a.pid)) : '?')} · ${FM.Scouting.weeksLeft(a)}w</span>`;
          return `<div class="card"><div class="row"><div style="font-size:30px">${C.flag(sc.nat)}</div><div class="grow"><div class="b">${esc(sc.fn + ' ' + sc.ln)}</div><div class="small dim">Judging ability ${U.staffText(sc.judge)} · ${esc(sc.personality)}</div></div><button class="btn sm pri" data-act="assignScout" data-id="${id}">Assign</button></div>
        <div class="small muted" style="margin:10px 0 6px">${esc(sc.note)}</div>
        ${Object.entries(D.REGIONS)
          .map(
            ([k, l]) =>
              `<div class="row tiny" style="margin:5px 0"><span style="width:92px" class="dim">${l}</span><div class="grow">${C.bar(sc.regions[k] * 100, sc.regions[k] >= 0.8 ? 'var(--good)' : sc.regions[k] >= 0.45 ? 'var(--acc2)' : 'var(--bad)')}</div></div>`,
          )
          .join('')}
        <div style="margin-top:10px">${task}</div></div>`;
        })
        .join('')
    );
  }
  UI._as = { region: 'SAM', pos: 'any', maxAge: 23 };
  UI.acts.assignScout = (d) => {
    UI._as.scout = d.id;
    assignSheet();
  };
  function assignSheet() {
    const a = UI._as,
      sc = S().staff[a.scout];
    const html = `<div class="h3">Region</div><div class="chips" style="flex-wrap:wrap;margin-top:8px">${Object.entries(
      D.REGIONS,
    )
      .map(
        ([k, l]) =>
          `<button class="chip ${a.region === k ? 'on' : ''}" data-act="as" data-k="region" data-v="${k}">${l} · ${Math.round(sc.regions[k] * 100)}%</button>`,
      )
      .join('')}</div>
      <div class="h3">Position</div><div class="chips" style="margin-top:8px">${[
        ['any', 'Any'],
        ['GK', 'GK'],
        ['DEF', 'DEF'],
        ['MID', 'MID'],
        ['ATT', 'ATT'],
      ]
        .map(
          ([k, l]) =>
            `<button class="chip ${a.pos === k ? 'on' : ''}" data-act="as" data-k="pos" data-v="${k}">${l}</button>`,
        )
        .join('')}</div>
      <div class="h3">Max age</div><div class="chips" style="margin-top:8px">${[19, 21, 23, 27, 35].map((v) => `<button class="chip ${a.maxAge === v ? 'on' : ''}" data-act="as" data-k="maxAge" data-v="${v}">≤ ${v}</button>`).join('')}</div>
      <button class="btn pri block" data-act="doAssign" style="margin-top:8px">Send ${esc(sc.fn)} to ${D.REGIONS[a.region]}</button>`;
    if (document.querySelector('.sheet-wrap')) UI.refreshSheet(html);
    else UI.sheet(html, { title: 'Scouting assignment' });
  }
  UI.acts.as = (d) => {
    UI._as[d.k] = d.k === 'maxAge' ? +d.v : d.v;
    assignSheet();
  };
  UI.acts.doAssign = () => {
    const a = UI._as;
    FM.Scouting.assign(a.scout, { type: 'region', region: a.region, pos: a.pos, maxAge: a.maxAge });
    UI.save();
    UI.closeSheet();
    UI.render();
    UI.toast('Reports will arrive after each matchday');
  };

  function reportsView() {
    const s = S();
    const reps = Object.entries(s.user.reports)
      .filter(([pid]) => P(pid) && !W.isUser(P(pid).clubId))
      .sort((a, b) => b[1].year - a[1].year || b[1].day - a[1].day);
    if (!reps.length)
      return '<div class="empty">No reports yet.<br>Assign a scout to a region, then play a matchday.</div>';
    return `<div class="card flat list" style="padding:4px 12px">${reps
      .slice(0, 60)
      .map(([pid, r]) => {
        const p = P(pid);
        const v = FM.Scouting.view(p);
        return C.playerRow(p, ` · ${r.isNew ? '<span style="color:var(--acc)">NEW</span> · ' : ''}${esc(v.verdict)}`);
      })
      .join('')}</div>`;
  }
  UI._q = { text: '', pos: 'any', region: 'any' };
  function searchView() {
    const q = UI._q,
      s = S();
    let ps = Object.values(s.players).filter((p) => !p.retired && !W.ownPlayer(p) && FM.Scouting.scoutable(p));
    if (q.text)
      ps = ps.filter((p) =>
        (W.name(p) + ' ' + (p.clubId ? CL(p.clubId).name : '')).toLowerCase().includes(q.text.toLowerCase()),
      );
    if (q.pos !== 'any') ps = ps.filter((p) => D.POS_GROUP[p.pos] === q.pos);
    if (q.region !== 'any') ps = ps.filter((p) => FM.Scouting.regionsOf(p).includes(q.region));
    ps.sort((a, b) => FM.Scouting.know(b.id) - FM.Scouting.know(a.id) || b.value - a.value);
    return `<input type="text" placeholder="Search players or clubs…" value="${esc(q.text)}" data-input="searchText" style="width:100%;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);margin-bottom:10px">
      <div class="chips">${[
        ['any', 'All'],
        ['GK', 'GK'],
        ['DEF', 'DEF'],
        ['MID', 'MID'],
        ['ATT', 'ATT'],
      ]
        .map(
          ([k, l]) =>
            `<button class="chip ${q.pos === k ? 'on' : ''}" data-act="q" data-k="pos" data-v="${k}">${l}</button>`,
        )
        .join('')}</div>
      <div class="chips">${[['any', 'Everywhere'], ...Object.entries(D.REGIONS)].map(([k, l]) => `<button class="chip ${q.region === k ? 'on' : ''}" data-act="q" data-k="region" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="card flat list" style="padding:4px 12px" id="searchRes">${
        ps
          .slice(0, 50)
          .map((p) => C.playerRow(p, ` · ${Math.round(FM.Scouting.know(p.id))}% known${UI.standout(p)}`))
          .join('') || '<div class="empty">No matches</div>'
      }</div>`;
  }
  UI.acts.q = (d) => {
    UI._q[d.k] = d.v;
    UI.render();
  };
  let searchT;
  UI.acts.searchText = (d, el) => {
    UI._q.text = el.value;
    clearTimeout(searchT);
    searchT = setTimeout(() => {
      const pos = el.selectionStart;
      UI.render();
      const i = document.querySelector('[data-input="searchText"]');
      i.focus();
      i.setSelectionRange(pos, pos);
    }, 250);
  };
  function shortlistView() {
    const sl = S().user.shortlist.filter(P);
    return sl.length
      ? `<div class="card flat list" style="padding:4px 12px">${sl.map((id) => C.playerRow(P(id), ` · ${Math.round(FM.Scouting.know(id))}% known${UI.standout(P(id))}`)).join('')}</div>`
      : '<div class="empty">Your shortlist is empty. Tap ☆ on a player card.</div>';
  }

  // ======================= LEAGUE =======================
  UI.screens.league = function () {
    const t = UI.sub.league || (UI.sub.league = myComp());
    const mine = myComp(),
      lname = (c) => (c.nat && c.nat !== 'ENG' ? C.flag(c.nat) + ' ' : '') + c.name.replace('The ', '');
    const opts = [[mine, lname(S().comps[mine])]];
    if (S().comps[t] && S().comps[t].type === 'league' && t !== mine) opts.push([t, lname(S().comps[t])]);
    opts.push(['world', 'All leagues']);
    if (W.cups().length || W.continentals().length) opts.push(['cups', 'Cups']);
    opts.push(
      ['fixtures', 'Fixtures'],
      ['totw', 'Team of the week'],
      ['awards', 'Awards'],
      ['stats', 'Stats'],
      ['charts', 'Charts'],
    );
    return (
      chips('league', opts) +
      (t === 'fixtures'
        ? fixturesView()
        : t === 'totw'
          ? totwView()
          : t === 'awards'
            ? awardsView()
            : t === 'charts'
              ? chartsView()
              : t === 'stats'
                ? statsView()
                : t === 'cups'
                  ? cupsView()
                  : t === 'world'
                    ? worldView()
                    : tableView(t))
    );
  };
  // International football has its own tab: national teams, rankings, tournaments and your national job
  UI.screens.intl = () =>
    FM.S.nteams ? UI.intlView() : '<div class="empty">International football starts with your first season.</div>';
  // More: the screens that are not a tab of their own
  UI.screens.more = function () {
    const row = (act, attr, name, hint) =>
      `<div class="card tap" style="margin:8px 0;padding:14px;min-height:44px" data-act="${act}" ${attr}><div class="b">${name}</div><div class="small dim" style="margin-top:2px">${hint}</div></div>`;
    const club = FM.W.userClub();
    return `<div class="h2" style="margin-bottom:6px">More</div>${row('find', '', 'Search', 'Find any player, club, nation, competition or manager by name')}${
      club ? row('tab', 'data-tab="scout"', 'Scout', 'Your scouts, shortlist and the search for players') : ''
    }${row('tab', 'data-tab="intl"', 'Nations', 'National teams, rankings, tournaments and national team jobs')}${row(
      'tab',
      'data-tab="club"',
      club ? 'Club' : 'Manager',
      club ? 'Staff, facilities, finances, press, history and your manager profile' : 'Your profile',
    )}${
      FM.S.settings && FM.S.settings.noLiveEdit
        ? ''
        : row(
            'liveEdit',
            '',
            'Editor',
            'Fix a name, a rating or a colour in the world you are playing, one at a time or in bulk',
          )
    }${row('openSettings', '', 'Settings', 'Saves, text size, theme, match view and help')}`;
  };
  // Every league in the world, grouped by continent, with its simulation tier
  // Each nation's places in the continental cups, by coefficient (they move with the clubs' results)
  const spotsCard = () => {
    const Cu = FM.Cups,
      fam = Cu.spots();
    const region = UI.sub.spotsRegion || (club() && Cu.regionName(club().nat)) || 'Europe';
    const cups = fam[region];
    if (!cups) return '';
    const rows = Cu.spotTable(region);
    const mine = club() && club().nat;
    const shown = rows
      .filter((r, i) => i < 12 || r.nat === mine)
      .filter((r) => r.places.some((n) => n > 0) || r.nat === mine);
    const open = UI.sub.spotsOpen != null ? UI.sub.spotsOpen : false;
    const head = `<button class="sec" style="width:100%;text-align:left;min-height:44px" data-act="spotsFold" aria-expanded="${open}"><div class="h3 grow">Places in the continental cups</div><span class="dim small">by nation coefficient ${open ? '▾' : '▸'}</span></button>`;
    if (!open) return head;
    return `${head}<div class="card flat" style="padding:8px 12px"><div class="chips" style="margin-bottom:6px">${Object.keys(
      fam,
    )
      .map((r) => `<button class="chip ${r === region ? 'on' : ''}" data-act="spotsRegion" data-v="${r}">${r}</button>`)
      .join(
        '',
      )}</div><div class="tiny dim" style="margin-bottom:6px;line-height:1.5">A nation's coefficient is its clubs' points in these cups over the last five seasons (2 for a win, 1 for a draw) per club. At the end of every season the places are handed out again in that order.</div><table class="t"><tr><th>#</th><th class="l">Nation</th><th>Coef.</th>${cups.map((c) => `<th title="${esc(c.name)}">${esc(c.short)}</th>`).join('')}</tr>${shown
      .map(
        (r) =>
          `<tr class="${r.nat === mine ? 'me' : ''}"><td>${rows.indexOf(r) + 1}</td><td class="l">${C.flag(r.nat)} ${esc(D.NATIONS[r.nat].name)}</td><td>${r.coef.toFixed(1)}</td>${r.places.map((n) => `<td>${n || ''}</td>`).join('')}</tr>`,
      )
      .join('')}</table></div>`;
  };
  UI.acts.spotsFold = () => {
    UI.sub.spotsOpen = !UI.sub.spotsOpen;
    UI.render();
  };
  UI.acts.spotsRegion = (d) => {
    UI.sub.spotsRegion = d.v;
    UI.render();
  };
  // The leagues ranked by strength: the world, or one confederation (yours first), top flights or every division
  const rankingCard = () => {
    const R = FM.Rank,
      I = FM.Intl,
      names = I.CONFEDS,
      mine = club() && I.region(club().nat);
    const all = !!UI.sub.lrankAll,
      rows = R.table({ all });
    const confeds = [...new Set(rows.map((r) => r.confed))].sort((a, b) => (b === mine ? 1 : 0) - (a === mine ? 1 : 0));
    const view =
      UI.sub.lrank === 'world' || (UI.sub.lrank && !confeds.includes(UI.sub.lrank)) ? 'world' : UI.sub.lrank || 'world';
    const open = UI.sub.lrankOpen != null ? UI.sub.lrankOpen : false;
    const head = `<button class="sec" style="width:100%;text-align:left;min-height:44px" data-act="lrankFold" aria-expanded="${open}"><div class="h3 grow">League ranking</div><span class="dim small">${view === 'world' ? 'the world' : esc(I.confedName(view))} ${open ? '▾' : '▸'}</span></button>`;
    if (!open) return head;
    const shown = (view === 'world' ? rows : rows.filter((r) => r.confed === view)).slice();
    const limit = UI.sub.lrankMore ? shown.length : 20;
    const list = shown.filter((r, i) => i < limit || (club() && r.nat === club().nat));
    const arrow = (r) => {
      const m = all ? null : R.movement(r.id, r.rank);
      return m == null || m === 0
        ? '<span class="dim">–</span>'
        : m > 0
          ? `<span style="color:var(--acc)">▲${m}</span>`
          : `<span style="color:var(--bad)">▼${-m}</span>`;
    };
    const chip = (v, t) =>
      `<button class="chip ${view === v ? 'on' : ''}" data-act="lrankView" data-v="${esc(v)}">${esc(t)}</button>`;
    return `${head}<div class="card flat" style="padding:8px 12px"><div class="chips" style="margin-bottom:6px">${chip('world', 'World')}${confeds.map((c) => chip(c, names[c] || I.confedName(c))).join('')}</div>
      <div class="row" style="gap:6px;margin-bottom:6px"><button class="chip ${all ? '' : 'on'}" data-act="lrankAll" data-v="0">Top flights</button><button class="chip ${all ? 'on' : ''}" data-act="lrankAll" data-v="1">Every division</button></div>
      <div class="tiny dim" style="margin-bottom:6px;line-height:1.5">A league's rating is the average reputation of its best ${U.plural(R.TOP, 'club')}. Its continental points (its clubs' results in the continental cups over five seasons) add up to ${R.BONUS} more for a top flight. ${all ? 'Lower divisions are placed by their clubs alone, below the top flights.' : 'The arrows show places gained or lost since last season.'}</div>
      <table class="t"><tr><th>#</th>${view === 'world' ? '<th title="Place within its confederation">Conf.</th>' : ''}<th class="l">League</th>${all ? '<th>Tier</th>' : ''}<th>Rating</th>${all ? '' : '<th>Cont.</th><th></th>'}</tr>${list
        .map(
          (r) =>
            `<tr class="${club() && r.id === club().comp ? 'me' : ''} tap" data-act="sub" data-k="league" data-v="${esc(r.id)}"><td>${view === 'world' ? r.rank : shown.indexOf(r) + 1}</td>${view === 'world' ? `<td class="dim">${r.crank}</td>` : ''}<td class="l"><div class="row" style="gap:6px"><span>${C.flag(r.nat)}</span><span class="ellip" style="max-width:150px">${esc(r.name)}</span></div></td>${all ? `<td>${r.tier}</td>` : ''}<td class="b">${r.rating.toFixed(1)}</td>${all ? '' : `<td>${r.coef != null ? r.coef.toFixed(0) : ''}</td><td>${arrow(r)}</td>`}</tr>`,
        )
        .join(
          '',
        )}</table>${shown.length > 20 ? `<button class="btn sm" style="margin-top:8px" data-act="lrankMore">${UI.sub.lrankMore ? 'Show the top 20' : `Show all ${shown.length}`}</button>` : ''}</div>`;
  };
  UI.acts.lrankFold = () => {
    UI.sub.lrankOpen = !UI.sub.lrankOpen;
    UI.render();
  };
  UI.acts.lrankView = (d) => {
    UI.sub.lrank = d.v;
    UI.sub.lrankMore = false;
    UI.render();
  };
  UI.acts.lrankAll = (d) => {
    UI.sub.lrankAll = d.v === '1';
    UI.sub.lrankMore = false;
    UI.render();
  };
  UI.acts.lrankMore = () => {
    UI.sub.lrankMore = !UI.sub.lrankMore;
    UI.render();
  };
  function worldView() {
    const s = S(),
      names = FM.Intl.CONFEDS;
    // leagues by confederation (Oceania's own, though New Zealand's region is Asia); your own part of the world is open, the rest folded
    const by = {};
    W.leagues().forEach((l) => {
      const k = names[FM.Intl.baseConfed(l.nat)];
      (by[k] = by[k] || []).push(l);
    });
    const mine = club() && names[FM.Intl.baseConfed(club().nat)];
    const folded = (k) => (UI.sub.wvFold && UI.sub.wvFold[k] != null ? UI.sub.wvFold[k] : k !== mine);
    const tierPill = (sim) =>
      `<span class="pill ${sim === 'full' ? 'acc' : ''}" title="${FM.Tiers.LABEL[sim]}">${FM.Tiers.ICON[sim]} ${sim}</span>`;
    return (
      `<div class="row" style="gap:8px;margin:0 0 6px"><button class="btn sm grow" style="min-height:44px" data-act="wvFoldAll" data-v="open">Open all</button><button class="btn sm grow" style="min-height:44px" data-act="wvFoldAll" data-v="close">Fold all</button></div>` +
      rankingCard() +
      spotsCard() +
      `<div class="small muted" style="margin:0 2px 10px;line-height:1.5">${U.plural(W.leagues().length, 'league')} in three simulation tiers. <b>Full</b>: every match in the engine. <b>Light</b>: every fixture played by a fast statistical model. <b>Minimal</b>: scores only — squads exist for scouting. Tap a league for its table.</div>` +
      Object.values(names)
        .filter((k) => by[k])
        .map(
          (k) =>
            `<button class="sec" style="width:100%;text-align:left;min-height:44px" data-act="wvFold" data-k="${k}" aria-expanded="${!folded(k)}"><div class="h3 grow">${k}</div><span class="dim small">${U.plural(by[k].length, 'league')} ${folded(k) ? '▸' : '▾'}</span></button>${
              folded(k)
                ? ''
                : `<div class="card flat" style="padding:2px 12px">${by[k]
                    .sort((a, b) => (a.nat + a.tier).localeCompare(b.nat + b.tier))
                    .map((l) => {
                      const t = W.sortedTable(l)[0];
                      return `<div class="row small tap" style="padding:9px 0;border-top:1px solid var(--line)" data-act="sub" data-k="league" data-v="${l.id}"><span style="font-size:18px">${C.flag(l.nat)}</span><div class="grow" style="min-width:0"><div class="b">${esc(l.name)}${club() && l.id === club().comp ? ' <span class="pill acc" style="flex:none">You</span>' : ''}</div><div class="tiny dim">Tier ${l.tier} · ${U.plural(l.clubs.length, 'club')}${l.rules.qualify ? ` · top ${l.rules.qualify.n} → ${esc(s.comps[l.rules.qualify.to].name)}` : ''} · leader ${t && t.p ? esc(CL(t.id).name) : '—'}</div></div>${tierPill(l.sim || 'full')}</div>`;
                    })
                    .join('')}</div>`
            }`,
        )
        .join('')
    );
  }
  // (every part of the world, and the ranking and places cards, opened or folded at once)
  UI.acts.wvFoldAll = (d) => {
    const on = d.v === 'open';
    UI.sub.wvFold = {};
    for (const k of Object.values(FM.Intl.CONFEDS)) UI.sub.wvFold[k] = !on;
    UI.sub.lrankOpen = on;
    UI.sub.spotsOpen = on;
    UI.render();
  };
  UI.acts.wvFold = (d) => {
    const names = FM.Intl.CONFEDS,
      mine = club() && names[FM.Intl.baseConfed(club().nat)];
    UI.sub.wvFold = UI.sub.wvFold || {};
    const cur = UI.sub.wvFold[d.k] != null ? UI.sub.wvFold[d.k] : d.k !== mine;
    UI.sub.wvFold[d.k] = !cur;
    UI.render();
  };
  function tableView(cid) {
    const s = S(),
      comp = s.comps[cid],
      t = W.sortedTable(comp),
      R = comp.rules,
      n = t.length;
    // (relegation by points average: the clubs with the lowest average, not the bottom of this season's table)
    const avg = R.average && R.relegate ? FM.Season.averageRows(comp, t) : null,
      avgDown = avg ? new Set(avg.slice(0, R.relegate.n).map((r) => r.id)) : null;
    const zone = (i) => (avg ? (avgDown.has(t[i].id) ? 'zone-down' : '') || zoneAbove(i) : zoneAbove(i));
    const zoneAbove = (i) =>
      R.relegate && !avg && i >= n - R.relegate.n
        ? 'zone-down'
        : R.promote && i < R.promote.auto
          ? 'zone-up'
          : R.promote && R.promote.tie && i === R.promote.auto
            ? 'zone-po'
            : R.promote && R.promote.playoff && i + 1 >= R.promote.playoff[0] && i + 1 <= R.promote.playoff[1]
              ? 'zone-po'
              : i === 0
                ? 'zone-up'
                : R.qualify && i < R.qualify.n
                  ? 'zone-po'
                  : '';
    const each = R.pools ? ' in each group' : '';
    const legend = [
      R.promote ? `● Promotion (${R.promote.auto}${each})` : '● Champion',
      R.promote
        ? R.promote.playoff
          ? `● Playoffs (${R.promote.playoff.join('–')})`
          : R.promote.tie
            ? `● Relegation play-off (${R.promote.auto + 1})`
            : ''
        : R.qualify
          ? `● ${s.comps[R.qualify.to].name} (top ${R.qualify.n})`
          : '',
      R.relegate
        ? `● Relegation (${R.relegate.n}${each})${R.relegate.playoff ? ` · play-off (${n - R.relegate.n})` : ''}`
        : '',
    ].filter(Boolean);
    const po = comp.playoff;
    const tier =
      comp.sim && comp.sim !== 'full'
        ? `<div class="warnline" style="margin-bottom:8px">${FM.Tiers.ICON[comp.sim]} ${FM.Tiers.LABEL[comp.sim]} — ${comp.sim === 'light' ? 'results come from a fast statistical model; player stats are recorded.' : 'scores only; squads exist for scouting.'}</div>`
        : '';
    const tableHTML = (rows, zoneOf, title) =>
      `${title ? `<div class="h3" style="margin:10px 4px 4px">${esc(title)}</div>` : ''}<div class="card flat" style="padding:6px 10px"><table class="t"><tr><th>#</th><th class="l">Club</th><th>P</th><th>GD</th><th>Pts</th><th class="l">Form</th></tr>${rows.map((r, i) => `<tr class="${zoneOf(i)} ${W.isUser(r.id) ? 'me' : ''} tap" data-act="clubView" data-id="${r.id}"><td>${i + 1}</td><td class="l"><div class="row" style="gap:6px">${C.crest(CL(r.id), 18)}<span class="ellip" style="max-width:130px">${esc(CL(r.id).name)}</span></div></td><td>${r.p}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="b">${r.pts}</td><td class="l">${C.form(r.form.slice(-3))}</td></tr>`).join('')}</table></div>`;
    const mls = R.mls && comp.conf;
    const torn = comp.torneos,
      groups = comp.groups && R.split;
    const confNames = mls ? Object.keys(R.conferences) : [];
    const byConf = mls && UI._confView !== 'all';
    // two tournaments a year: the one on show (the second once it has started), or the season's table
    const started2 =
      torn &&
      comp.fixtures
        .slice(comp.torneoHalf)
        .flat()
        .some((f) => f.res);
    const tv = torn ? (UI._torneoView === undefined ? (started2 ? 1 : 0) : UI._torneoView) : null;
    const finals = R.playoffs && R.playoffs.type === 'finals6',
      kp = W.koPlan(comp); // (a generic title play-off: the top n of the table)
    let tables, shown;
    if (byConf) {
      tables = confNames
        .map((cn) =>
          tableHTML(
            W.confTable(comp, cn),
            (i) => (i < R.mls.playoff ? (i === 0 ? 'zone-up' : 'zone-po') : ''),
            `${cn}ern Conference`,
          ),
        )
        .join('');
      shown = comp.ko && comp.ko[0];
    } else if (torn && tv === 'inter') {
      // the Intermedio between the two tournaments: its two groups
      tables = FM.Season.interTables(comp)
        .map((rows, g) => tableHTML(rows, (i) => (i === 0 ? 'zone-up' : ''), `Intermedio · Group ${'AB'[g]}`))
        .join('');
    } else if (torn && tv !== 'all') {
      const cut = comp.zones ? 8 : kp ? kp.n : 6;
      tables = comp.zones
        ? ['A', 'B']
            .map((z) =>
              tableHTML(
                W.torneoTable(comp, tv, z),
                (i) => (i === 0 ? 'zone-up' : i < cut ? 'zone-po' : ''),
                `${torn[tv].name} · Zone ${z}`,
              ),
            )
            .join('')
        : tableHTML(
            W.torneoTable(comp, tv),
            (i) => (i < cut ? (i === 0 ? 'zone-up' : 'zone-po') : i < 10 && !kp ? 'zone-po' : ''),
            torn[tv].name,
          );
      shown = comp.ko && comp.ko[tv];
    } else if (comp.pools && R.pools) {
      // a division of separate tables: each pool's own places
      tables = comp.pools
        .map((ids, g) => {
          const rows = t.filter((r) => ids.includes(r.id));
          return tableHTML(
            rows,
            (i) =>
              R.relegate && i >= rows.length - R.relegate.n
                ? 'zone-down'
                : R.promote && i < R.promote.auto
                  ? 'zone-up'
                  : '',
            R.pools[g],
          );
        })
        .join('');
    } else if (groups) {
      tables = comp.groups
        .map((ids, g) =>
          tableHTML(
            t.filter((r) => ids.includes(r.id)),
            (i) => (g === 0 && i === 0 ? 'zone-up' : ''),
            R.split.names[g],
          ),
        )
        .join('');
    } else {
      tables = tableHTML(t, (i) =>
        (finals && i < 6) || (kp && !kp.europe && !torn && i < kp.n) ? (i > 0 ? 'zone-po' : zone(i)) : zone(i),
      );
      if (finals || torn || kp) shown = comp.ko && comp.ko[0];
    }
    if (kp && kp.europe) shown = comp.ko && comp.ko[0]; // (a Europe play-off sits beside the split's groups)
    const chip = (on, act, v, label) =>
      `<button class="chip ${on ? 'on' : ''}" data-act="${act}" data-v="${v}">${label}</button>`;
    const confChips = mls
      ? `<div class="row" style="gap:6px;margin:0 2px 6px">${chip(byConf, 'confView', 'conf', 'Conferences')}${chip(!byConf, 'confView', 'all', "Overall (Supporters' Shield)")}</div>`
      : torn
        ? `<div class="row" style="gap:6px;margin:0 2px 6px">${torn.map((x, i) => chip(tv === i, 'torneoView', i, esc(x.name)) + (i === 0 && comp.inter && comp.inter.done ? chip(tv === 'inter', 'torneoView', 'inter', 'Intermedio') : '')).join('')}${chip(tv === 'all', 'torneoView', 'all', 'Season')}</div>`
        : '';
    const splitNote = groups
      ? `<div class="tiny dim" style="margin:0 4px 8px">${comp.split && comp.split.done ? `Split after round ${R.split.after}` : `Splits after round ${R.split.after} into ${R.split.groups.join(' / ')}`}${R.split.halve ? ': points are halved' : ': points carry over'}.</div>`
      : R.split
        ? `<div class="tiny dim" style="margin:0 4px 8px">Splits after round ${R.split.after} into ${R.split.groups.join(' / ')}${R.split.halve ? ', points halved' : ''}.</div>`
        : '';
    const mlsLegend = mls
      ? byConf
        ? [`● Conference leader`, `● Playoffs (top ${R.mls.playoff})`]
        : [`● Supporters' Shield`, `● ${s.comps[R.qualify.to].name} (top ${R.qualify.n})`]
      : torn && tv !== 'all' && tv !== 'inter'
        ? kp
          ? [`● Play-off (top ${kp.n})`]
          : [
              comp.zones ? '● Knockouts (top 8 of each zone)' : '● Direct to the quarter-finals (top 6)',
              ...(comp.zones ? [] : ['● Play-in (7–10)']),
            ]
        : finals
          ? ['● Champion', '● Finals (top 6)']
          : null;
    const avgCard = avg
      ? `<div class="card"><div class="h3">Points average</div><div class="tiny dim" style="margin-bottom:4px">Relegation goes by points a match over ${U.plural(R.average, 'season')}: the ${R.relegate.n} lowest go down.</div><table class="t"><tr><th class="l">Club</th><th>Seasons</th><th>Pts</th><th>P</th><th>Avg</th></tr>${avg
          .slice(0, Math.min(avg.length, R.relegate.n + 4))
          .map(
            (r, i) =>
              `<tr class="${i < R.relegate.n ? 'zone-down' : ''}"><td class="l">${esc(CL(r.id).name)}</td><td>${r.n}</td><td>${r.pts}</td><td>${r.p}</td><td>${r.avg.toFixed(3)}</td></tr>`,
          )
          .join('')}</table></div>`
      : '';
    // (a promotion play-off over the groups' places: one bracket, or one for each group)
    const promoKo = R.playoffs && R.playoffs.promo;
    const bracket = promoKo
      ? (comp.ko || [])
          .map((M, g) => (M ? UI.koBracket(comp, M, promoKo === 'groups' && R.pools ? R.pools[g] : '') : ''))
          .join('')
      : shown
        ? UI.koBracket(comp, shown)
        : '';
    return `<div class="row" style="margin:0 2px 6px"><span class="grow"></span>${UI.followBtn('comp', cid, true)}</div>${tier}${confChips}${splitNote}${UI.travelNote ? UI.travelNote(comp) : ''}${tables}${avgCard}${UI.expansionCard(comp)}
      <div class="row tiny dim" style="gap:12px;margin:0 4px 12px;flex-wrap:wrap">${(mlsLegend || legend).map((l) => `<span>${l}</span>`).join('')}</div>
      ${bracket}${po ? `<div class="card"><div class="h3">Playoffs</div>${po.sf.map((f) => fxLine(f)).join('')}${(po.sf2 || []).map((f) => fxLine(f)).join('')}${po.final ? fxLine(po.final) : ''}</div>` : ''}${UI.compHistoryCard ? `<div class="card flat">${UI.compHistoryCard(comp)}</div>` : ''}`;
  }
  // A title playoff bracket: the seeds, then each round's ties
  UI.koBracket = function (comp, M, group) {
    const rows = [];
    for (const k of ['M1', 'N1', 'M2', 'N2', 'M3', 'N3', 'M4', 'N4']) {
      const ties = M[k] || [];
      if (!ties.length) continue;
      rows.push(
        `<div class="small b dim" style="margin:10px 0 2px">${esc(FM.Season.koLabel(comp, k)).toUpperCase()}</div>${ties.map((f) => fxLine(f)).join('')}`,
      );
    }
    const seeds = Object.entries(M.seeds)
      .map(
        ([cn, ids]) =>
          `<div class="tiny dim" style="margin-top:4px">${cn === 'all' ? '' : `<b>${esc(cn)}</b>: `}${ids.map((id, i) => `${i + 1} ${esc(CL(id).name)}`).join(' · ')}</div>`,
      )
      .join('');
    const eu = comp.rules.playoffs && comp.rules.playoffs.europe,
      pr = comp.rules.playoffs && comp.rules.playoffs.promo;
    return `<div class="card"><div class="h3">${eu ? (FM.Cups.regionName(comp.nat) || 'Europe') + ' play-off' : pr ? 'Promotion play-off' + (group ? ' · ' + esc(group) : '') : 'Playoffs'}</div>${seeds}${rows.join('')}</div>`;
  };
  UI.acts.torneoView = (d) => {
    UI._torneoView = d.v === 'all' || d.v === 'inter' ? d.v : +d.v;
    UI.render();
  };
  UI.acts.confView = (d) => {
    UI._confView = d.v;
    UI.render();
  };
  const stagePill = (po) => {
    const [base, leg] = po.split(' · ');
    const b =
      base === 'Semi-final'
        ? 'SF'
        : base === 'Final' || base === 'Playoff Final'
          ? 'Final'
          : base === 'Quarter-final'
            ? 'QF'
            : base.replace('Round of ', 'R').replace('First round', 'R1').replace('Round ', 'R');
    return b + (leg === '1st leg' ? ' L1' : leg === '2nd leg' ? ' L2' : '');
  };
  UI.stagePill = stagePill;
  function fxLine(f) {
    const r = f.res;
    return `<div class="row small tap" style="padding:8px 0;border-top:1px solid var(--line)" ${r ? `data-act="matchReport" data-id="${f.id}"` : ''}>${f.po && !f.group ? `<span class="pill">${stagePill(f.po)}</span>` : ''}<span class="grow ellip" style="text-align:right;${W.isUser(f.h) ? 'font-weight:800' : ''}" data-act="clubView" data-id="${f.h}">${esc(CL(f.h).name)}</span>${C.crest(CL(f.h), 18)}<b style="min-width:44px;text-align:center">${r ? `${r.hg}–${r.ag}` : 'v'}</b>${C.crest(CL(f.a), 18)}<span class="grow ellip" style="${W.isUser(f.a) ? 'font-weight:800' : ''}" data-act="clubView" data-id="${f.a}">${esc(CL(f.a).name)}</span></div>${r && (r.pens || r.agg) ? `<div class="tiny dim center">${r.agg ? `agg ${r.agg[0]}–${r.agg[1]}${r.pens ? '' : r.agg[0] === r.agg[1] && r.win != null ? ' · away goals' : ''}` : ''}${r.agg && r.pens ? ' · ' : ''}${r.pens ? `pens ${r.pens[0]}–${r.pens[1]}` : ''}</div>` : ''}`;
  }
  UI.fxLine = fxLine;
  // Where your league or cups play by rules of their own (a world definition's), in a line each
  UI.ownRules = () => {
    const c = club(),
      s = S();
    if (!c) return '';
    const lines = [];
    const text = (id, label) => {
      const p = W.playRules(id),
        bits = [];
      if (p.win != null) bits.push(`${U.plural(p.win, 'point')} for a win`);
      if (p.subs != null) bits.push(`${p.subs} substitutes`);
      if (p.extraTime === false) bits.push('no extra time');
      if (p.awayGoals === true) bits.push('away goals count');
      if (bits.length) lines.push(`${label}: <b>${bits.join(', ')}</b>`);
    };
    text(c.comp, esc(s.comps[c.comp].name));
    for (const cc of [...W.cups(), ...W.continentals()]) if (cc.clubs.includes(c.id)) text(cc.id, esc(cc.name));
    return lines.length ? `${lines.join('<br>')}<br>` : '';
  };
  // Your fixtures: the whole season in date order, every competition, with the days of rest before each match
  UI._fx = { comp: 'all', when: 'next' };
  UI.acts.fxSet = (d) => {
    UI._fx[d.k] = d.v;
    UI.render();
  };
  const restPill = (r) =>
    r.rest == null
      ? ''
      : `<span class="tiny b" style="color:var(--${r.rest <= 2 ? 'bad' : r.rest === 3 ? 'warn' : 'dim'})">${r.rest}d rest</span>`;
  function fixturesView() {
    const s = S(),
      c = club();
    if (!c) return '<div class="empty">Take a job to see your fixtures.</div>';
    const all = FM.Season.schedule(c.id),
      q = UI._fx;
    const kindOf = (r) =>
      r.comp.type === 'league'
        ? 'league'
        : r.comp.type === 'continental' || r.comp.type === 'world'
          ? 'continental'
          : 'cups';
    const isPast = (r) => !r.tbd && r.f.res;
    let rows = all.filter((r) => q.comp === 'all' || kindOf(r) === q.comp);
    if (q.when === 'next') rows = rows.filter((r) => !isPast(r));
    else if (q.when === 'played') rows = rows.filter(isPast);
    // the spell ahead: how many matches in the next fortnight, and how short the rest is
    const today = (s.calendar[s.day] || {}).dn ?? 0,
      ahead = all.filter((r) => !r.tbd && !isPast(r) && r.dn <= today + 14);
    const crowded = ahead.filter((r) => r.rest != null && r.rest <= 3).length;
    const spell = `<div class="card flat small"><div class="row"><span class="grow">Next 14 days</span><b>${ahead.length} match${ahead.length === 1 ? '' : 'es'}</b></div>${
      crowded >= 2
        ? `<div class="tiny" style="color:var(--warn);margin-top:6px">${crowded} of them come within three days of another match. Rotate: tired players tire more and get hurt more.</div>`
        : `<div class="tiny dim" style="margin-top:6px">${ahead.length > 2 ? 'A busy spell, but with room to recover.' : 'A light spell: a good time for a friendly or to rest the first team.'}</div>`
    }</div>`;
    const bar = `<div class="chips noswipe">${[
      ['all', 'All'],
      ['league', 'League'],
      ['cups', 'Cups'],
      ['continental', 'Continental'],
    ]
      .map(
        ([v, l]) =>
          `<button class="chip ${q.comp === v ? 'on' : ''}" data-act="fxSet" data-k="comp" data-v="${v}">${l}</button>`,
      )
      .join('')}</div><div class="chips noswipe">${[
      ['next', 'Coming up'],
      ['played', 'Played'],
      ['all', 'Whole season'],
    ]
      .map(
        ([v, l]) =>
          `<button class="chip ${q.when === v ? 'on' : ''}" data-act="fxSet" data-k="when" data-v="${v}">${l}</button>`,
      )
      .join('')}</div>`;
    const line = (r) => {
      const day = W.seasonDate(r.dn),
        wd = day.getUTCDay(),
        mid = wd >= 2 && wd <= 4;
      const left = `<div style="width:70px"><div class="tiny b">${W.dateText(r.dn)}</div><div class="tiny dim">${mid ? 'Midweek' : 'Weekend'}</div></div>`;
      if (r.tbd)
        return `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line);gap:8px">${left}<div class="grow"><div class="b ellip">${esc(UI.cname(r.comp))}</div><div class="tiny dim">${esc(r.text || 'Next round')} · opponent not yet drawn</div></div>${restPill(r)}</div>`;
      const f = r.f,
        home = f.h === c.id,
        opp = CL(home ? f.a : f.h),
        res = f.res;
      const out = res
        ? (home ? res.hg : res.ag) > (home ? res.ag : res.hg) || (res.win != null && res.win === (home ? 0 : 1))
          ? ['W', 'good']
          : (home ? res.hg : res.ag) < (home ? res.ag : res.hg)
            ? ['L', 'bad']
            : res.pens
              ? (home ? res.pens[0] > res.pens[1] : res.pens[1] > res.pens[0])
                ? ['W', 'good']
                : ['L', 'bad']
              : ['D', 'dim']
        : null;
      const where =
        r.comp.type === 'league'
          ? ''
          : `${esc(UI.cname(r.comp))}${f.po && f.po !== UI.cname(r.comp) ? ' · ' + esc(f.po) : f.group ? ' · Group' : ''} · `;
      return `<div class="row small tap" style="padding:8px 0;border-top:1px solid var(--line);gap:8px" ${res ? `data-act="matchReport" data-id="${f.id}"` : `data-act="clubView" data-id="${opp.id}"`}>${left}${C.crest(opp, 22)}<div class="grow" style="min-width:0"><div class="b ellip">${home ? 'v' : 'at'} ${esc(opp.name)}${c.rival === opp.id ? '' : ''}</div><div class="tiny dim ellip">${where}${home ? 'Home' : f.neutral ? 'Neutral' : 'Away'}${r.load >= 4 ? ` · <span style="color:var(--warn)">${U.plural(r.load, 'game')} in 14 days</span>` : ''}</div></div>${res ? `<span class="b" style="color:var(--${out[1]})">${out[0]} ${home ? res.hg : res.ag}–${home ? res.ag : res.hg}</span>` : restPill(r)}</div>`;
    };
    let month = '';
    const body = rows.length
      ? rows
          .map((r) => {
            const m = W.seasonDate(r.dn).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
              head = m !== month ? `<div class="tiny b dim" style="padding:12px 0 2px">${m.toUpperCase()}</div>` : '';
            month = m;
            return head + line(r);
          })
          .join('')
      : '<div class="empty">Nothing here.</div>';
    return `${spell}${bar}<div class="card flat" style="padding:2px 12px">${body}</div>`;
  }
  UI._statsComp = null;
  // Team of the week for any league (a round at a time, newest first) and the team of the season so far
  UI.acts.totwComp = (d) => {
    UI._totwComp = d.v;
    UI._totwRound = null;
    UI.render();
  };
  UI.acts.totwRound = (d) => {
    UI._totwRound = +d.v;
    UI.render();
  };
  function totwView() {
    const s = S(),
      cur = UI._totwComp || myComp();
    const pick = `<div class="chips" style="flex-wrap:wrap">${W.leagues()
      .map(
        (c) =>
          `<button class="chip ${c.id === cur ? 'on' : ''}" data-act="totwComp" data-v="${c.id}">${C.flag(c.nat)} ${esc(c.short)}</button>`,
      )
      .join('')}</div>`;
    const rounds = (s.totw && s.totw.year === s.year && s.totw.by[cur]) || [];
    const sel = rounds.find((r) => r.n === UI._totwRound) || rounds[rounds.length - 1];
    const lines = (xi) =>
      ['GK', 'DEF', 'MID', 'ATT']
        .map((g) => {
          const rows = xi.filter((x) => D.POS_GROUP[x.pos] === g);
          return rows.length
            ? `<div class="small b dim" style="margin:10px 0 2px">${{ GK: 'GOALKEEPER', DEF: 'DEFENCE', MID: 'MIDFIELD', ATT: 'ATTACK' }[g]}</div>${rows
                .map((x) => {
                  const pl = P(x.id),
                    own = pl && W.ownPlayer(pl),
                    cl = CL(x.c);
                  return `<div class="row small tap" style="padding:6px 0;border-top:1px solid var(--line)" data-act="player" data-id="${x.id}"><span class="pos ${D.POS_GROUP[x.pos]}" style="min-width:34px;text-align:center">${x.lab}</span><span class="grow ellip" style="margin-left:8px">${own ? '' : ''}${esc(x.n)} <span class="dim">· ${cl ? esc(cl.name) : '?'}</span></span><b>${x.r.toFixed(1)}</b></div>`;
                })
                .join('')}`
            : '';
        })
        .join('');
    const toty = FM.Records.toty(cur);
    const mgr = sel && sel.mgr && CL(sel.mgr);
    return `${pick}<div class="card" style="margin-top:10px"><div class="row"><div class="h3 grow">Team of the week</div>${sel ? `<span class="pill acc">Matchday ${sel.n}</span>` : ''}</div>
      ${
        rounds.length > 1
          ? `<div class="chips" style="flex-wrap:wrap;margin-top:8px">${rounds
              .slice()
              .reverse()
              .slice(0, 14)
              .map(
                (r) =>
                  `<button class="chip ${sel && r.n === sel.n ? 'on' : ''}" data-act="totwRound" data-v="${r.n}">MD ${r.n}</button>`,
              )
              .join('')}</div>`
          : ''
      }
      ${sel ? `${lines(sel.xi)}${mgr ? `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line)"><span>${UI.ico('mic')}</span><span class="grow" style="margin-left:8px">Manager of the week: <b>${esc(((m) => (m ? `${m} (${esc(mgr.name)})` : mgr.name))(W.isUser(mgr.id) ? s.user.name : s.staff[mgr.manager] ? `${esc(s.staff[mgr.manager].fn)} ${esc(s.staff[mgr.manager].ln)}` : ''))}</b></span></div>` : ''}` : '<div class="small dim" style="margin-top:8px">The first team of the week is picked after the first league matchday.</div>'}</div>
      <div class="card"><div class="row"><div class="h3 grow">Team of the season so far</div></div>${toty ? `<div class="tiny dim">By average rating, for players with a fair share of the games.</div>${lines(toty)}` : '<div class="small dim" style="margin-top:8px">Not enough games played yet.</div>'}</div>`;
  }
  // ---- Awards: the world's best XI, a league's awards, and what a cup or tournament gave out ----
  UI.xiLines = (xi) =>
    ['GK', 'DEF', 'MID', 'ATT']
      .map((g) => {
        const rows = xi.filter((x) => D.POS_GROUP[x.pos] === g);
        return rows.length
          ? `<div class="small b dim" style="margin:10px 0 2px">${{ GK: 'GOALKEEPER', DEF: 'DEFENCE', MID: 'MIDFIELD', ATT: 'ATTACK' }[g]}</div>${rows
              .map((x) => {
                const pl = P(x.id),
                  cl = CL(x.c);
                return `<div class="row small tap" style="padding:6px 0;border-top:1px solid var(--line)" data-act="player" data-id="${x.id}"><span class="pos ${D.POS_GROUP[x.pos]}" style="min-width:34px;text-align:center">${x.lab}</span><span class="grow ellip" style="margin-left:8px">${pl && W.ownPlayer(pl) ? '' : ''}${esc(x.n)} <span class="dim">· ${cl ? (cl.sim === 'nation' ? C.flag(cl.code) + ' ' + esc(cl.name) : esc(cl.name)) : '?'}</span></span><b>${x.r.toFixed(1)}</b></div>`;
              })
              .join('')}`
          : '';
      })
      .join('');
  UI.awardsHTML = (aw, xiLabel = 'TEAM OF THE TOURNAMENT') => {
    if (!aw) return '<div class="small dim" style="margin-top:6px">Nothing to give out yet.</div>';
    const side = (id) => {
      const cl = id && CL(id);
      return cl
        ? ` <span class="dim">· ${cl.sim === 'nation' ? C.flag(cl.code) + ' ' + esc(cl.name) : esc(cl.name)}</span>`
        : '';
    };
    const row = (icon, label, a, tail = '') =>
      a
        ? `<div class="row small tap" style="padding:7px 0;border-top:1px solid var(--line);gap:8px" data-act="player" data-id="${a.pid}"><span>${icon}</span><span class="grow ellip"><span class="dim">${label}</span> <b>${esc(a.name)}</b>${side(a.club)}</span><b>${tail}</b></div>`
        : '';
    return `${row(UI.ico('boot'), 'Golden Boot', aw.boot, aw.boot ? `${aw.boot.goals} goal${aw.boot.goals === 1 ? '' : 's'}` : '')}${row(UI.ico('star'), 'Best player', aw.player, aw.player ? aw.player.avg.toFixed(2) : '')}${row(UI.ico('sprout'), 'Best young player', aw.young, aw.young ? aw.young.avg.toFixed(2) : '')}${row(UI.ico('glove'), 'Best goalkeeper', aw.keeper, aw.keeper ? aw.keeper.avg.toFixed(2) : '')}${row(UI.ico('target'), 'Most assists', aw.assists, aw.assists ? aw.assists.assists : '')}
      ${aw.xi ? `<div class="small b dim" style="margin:12px 0 0">${xiLabel}</div>${UI.xiLines(aw.xi)}` : ''}`;
  };
  function awardsView() {
    const s = S(),
      cur = UI._awardsComp || myComp();
    const pick = `<div class="chips" style="flex-wrap:wrap">${W.leagues()
      .map(
        (c) =>
          `<button class="chip ${c.id === cur ? 'on' : ''}" data-act="awardsComp" data-v="${c.id}">${C.flag(c.nat)} ${esc(c.short)}</button>`,
      )
      .join('')}</div>`;
    const world = FM.Records.worldXI(),
      la = FM.Records.leagueAwards(cur);
    const past = s.archive
      .filter((e) => e.worldXI || (e.comps[cur] && e.comps[cur].awards))
      .slice(-4)
      .reverse();
    return `<div class="card"><div class="row"><div class="h3 grow">World best XI</div><span class="pill acc">${esc(FM.Season.seasonLabel())} so far</span></div>
      <div class="tiny dim">The best average ratings in every league played in full or light, with a little extra for the stronger leagues.</div>
      ${world ? `${UI.xiLines(world.xi)}${world.best ? `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line)"><span>${UI.ico('globe')}</span><span class="grow" style="margin-left:8px">Player of the year so far: <b>${esc(world.best.name)}</b></span></div>` : ''}` : '<div class="small dim" style="margin-top:6px">Awards start once the league seasons are under way.</div>'}</div>
      ${pick}
      <div class="card"><div class="row"><div class="h3 grow">${esc(S().comps[cur].name)} awards</div><span class="pill">so far</span></div>${UI.awardsHTML(la, 'TEAM OF THE SEASON')}</div>
      ${
        past.length
          ? `<div class="sec"><div class="h3">Previous seasons</div></div>${past
              .map(
                (e) =>
                  `<details class="card cupfold" data-cup="aw_${e.year}" ${(UI._cupsOpen || {})['aw_' + e.year] ? 'open' : ''}><summary><div class="row"><div class="h3 grow">${esc(e.label)}</div></div></summary>${
                    e.worldXI
                      ? `<div class="small b dim" style="margin-top:8px">WORLD BEST XI${e.worldXI.best ? ` · player of the year ${esc(e.worldXI.best.name)}` : ''}</div>${UI.xiLines(e.worldXI.xi)}`
                      : ''
                  }${e.comps[cur] && e.comps[cur].awards ? `<div class="small b dim" style="margin-top:12px">${esc(e.comps[cur].name.toUpperCase())}</div>${UI.awardsHTML(e.comps[cur].awards, 'TEAM OF THE SEASON')}` : ''}</details>`,
              )
              .join('')}`
          : ''
      }`;
  }
  UI.acts.awardsComp = (d) => {
    UI._awardsComp = d.v;
    UI.render();
  };
  // ---------- Analyst view: league charts ----------
  // Scatter plots of the clubs (and the scorers) of a league: who creates and allows chances, who scores more than the chances say, how
  // the clubs differ in style. Your club (or your players) is ringed; a tap on a dot opens that club or player.
  UI._chart = 'clx';
  UI._chartsComp = null;
  const CHARTS = {
    clx: {
      label: 'Chances for and against',
      scope: 'club',
      x: 'xf',
      y: 'xa',
      xl: 'Expected goals for, per match',
      yl: 'Expected goals against (fewer at the top)',
      invertY: true,
      quad: ['Solid, but creates little', 'Strong both ways', 'Struggling', 'Open: creates and allows'],
      help: 'The top right is the best place to be: many chances made, few allowed.',
    },
    clfin: {
      label: 'Goals against expected',
      scope: 'club',
      x: 'xf',
      y: 'g',
      xl: 'Expected goals, per match',
      yl: 'Goals scored, per match',
      diag: true,
      quad: ['Scoring more than the chances say', '', '', 'Scoring less than the chances say'],
      help: 'Above the line a club scores more than its chances say it should; below, less.',
    },
    clstyle: {
      label: 'Possession and chance quality',
      scope: 'club',
      x: 'poss',
      y: 'q',
      xl: 'Possession, %',
      yl: 'Expected goals per shot',
      quad: ['Direct and picky', 'Patient and precise', 'Direct and wasteful', 'Patient but wasteful'],
      help: 'How much of the ball a club has, against how good the chances it takes are.',
    },
    clpress: {
      label: 'Pressing and possession',
      scope: 'club',
      x: 'da',
      y: 'poss',
      xl: 'Tackles and interceptions, per match',
      yl: 'Possession, %',
      quad: ['Keeps the ball', 'Wins it and keeps it', 'Sits back and defends', 'Wins it, then gives it away'],
      help: 'How hard a club goes in for the ball, against how much of it it has.',
    },
    plfin: {
      label: 'Scorers: goals against expected',
      scope: 'player',
      x: 'xg',
      y: 'g',
      xl: 'Expected goals, season',
      yl: 'Goals, season',
      diag: true,
      quad: ['Finishing above the chances', '', '', 'Finishing below the chances'],
      help: 'Players with 300 minutes and at least 1 expected goal. Above the line he has scored more than his chances said.',
    },
  };
  function scatter(pts, ch, W2 = 320, H2 = 270) {
    const pad = { l: 36, r: 12, t: 14, b: 34 };
    const xs = pts.map((p) => p.x),
      ys = pts.map((p) => p.y);
    let x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    if (ch.diag) {
      x0 = y0 = Math.min(x0, y0);
      x1 = y1 = Math.max(x1, y1);
    }
    const ex = (x1 - x0) * 0.08 || 1,
      ey = (y1 - y0) * 0.08 || 1;
    x0 -= ex;
    x1 += ex;
    y0 -= ey;
    y1 += ey;
    const X = (v) => pad.l + ((v - x0) / (x1 - x0)) * (W2 - pad.l - pad.r),
      Y = (v) =>
        ch.invertY
          ? pad.t + ((v - y0) / (y1 - y0)) * (H2 - pad.t - pad.b)
          : H2 - pad.b - ((v - y0) / (y1 - y0)) * (H2 - pad.t - pad.b);
    const mx = (x0 + x1) / 2,
      my = (y0 + y1) / 2;
    const tick = (lo, hi) => {
      const span = hi - lo,
        step = span > 20 ? 5 : span > 6 ? 2 : span > 2 ? 0.5 : 0.25;
      const out = [];
      for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(+v.toFixed(2));
      return out;
    };
    const grid =
      tick(x0, x1)
        .map(
          (v) =>
            `<line x1="${X(v)}" x2="${X(v)}" y1="${pad.t}" y2="${H2 - pad.b}" stroke="var(--line)"/><text x="${X(v)}" y="${H2 - pad.b + 11}" font-size="9" text-anchor="middle" fill="var(--ink3)">${v}</text>`,
        )
        .join('') +
      tick(y0, y1)
        .map(
          (v) =>
            `<line x1="${pad.l}" x2="${W2 - pad.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${pad.l - 4}" y="${Y(v) + 3}" font-size="9" text-anchor="end" fill="var(--ink3)">${v}</text>`,
        )
        .join('');
    const diag = ch.diag
      ? `<line x1="${X(x0)}" y1="${Y(x0)}" x2="${X(x1)}" y2="${Y(x1)}" stroke="var(--ink3)" stroke-dasharray="4 3"/>`
      : '';
    // the label of the ringed dot and of the four farthest from the middle
    const far = pts
      .slice()
      .sort(
        (a, b) =>
          Math.hypot((b.x - mx) / (x1 - x0), (b.y - my) / (y1 - y0)) -
          Math.hypot((a.x - mx) / (x1 - x0), (a.y - my) / (y1 - y0)),
      )
      .slice(0, 4);
    const lab = new Set([...far, ...pts.filter((p) => p.hi)]);
    const dots = pts
      .map(
        (p) =>
          `<g class="tap" data-act="${p.act}" data-id="${p.id}"><circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${p.hi ? 6.5 : 4.5}" fill="${p.color}" fill-opacity="0.85" stroke="${p.hi ? 'var(--ink)' : 'rgba(255,255,255,.7)'}" stroke-width="${p.hi ? 2.2 : 1}"><title>${esc(p.tip)}</title></circle></g>`,
      )
      .join('');
    const labels = [...lab]
      .map((p) => {
        const right = X(p.x) < W2 - 90;
        return `<text x="${X(p.x) + (right ? 8 : -8)}" y="${Y(p.y) + 3}" font-size="9" font-weight="${p.hi ? 700 : 500}" text-anchor="${right ? 'start' : 'end'}" fill="var(--ink)" pointer-events="none">${esc(p.label)}</text>`;
      })
      .join('');
    const q = ch.quad || [];
    const quad = [
      [q[0], pad.l + 4, pad.t + 9, 'start'],
      [q[1], W2 - pad.r - 4, pad.t + 9, 'end'],
      [q[2], pad.l + 4, H2 - pad.b - 5, 'start'],
      [q[3], W2 - pad.r - 4, H2 - pad.b - 5, 'end'],
    ]
      .filter((x) => x[0])
      .map(
        ([tx, x, y, a]) =>
          `<text x="${x}" y="${y}" font-size="8" text-anchor="${a}" fill="var(--ink3)" fill-opacity="0.8">${esc(tx)}</text>`,
      )
      .join('');
    return `<svg viewBox="0 0 ${W2} ${H2}" style="width:100%;margin-top:6px">${grid}${diag}${quad}${dots}${labels}<text x="${(pad.l + W2 - pad.r) / 2}" y="${H2 - 4}" font-size="9" text-anchor="middle" fill="var(--ink2)">${esc(ch.xl)}</text><text x="10" y="${(pad.t + H2 - pad.b) / 2}" font-size="9" text-anchor="middle" fill="var(--ink2)" transform="rotate(-90 10 ${(pad.t + H2 - pad.b) / 2})">${esc(ch.yl)}</text></svg>`;
  }
  function chartsView() {
    const s = S(),
      cur = UI._chartsComp && s.comps[UI._chartsComp] ? UI._chartsComp : myComp(),
      ch = CHARTS[UI._chart] || CHARTS.clx;
    const leagues = W.leagues().filter((l) => l.sim === 'full' || l.id === myComp());
    const pickComp = `<div class="chips" style="flex-wrap:wrap">${leagues.map((c) => `<button class="chip ${c.id === cur ? 'on' : ''}" data-act="chartsComp" data-v="${c.id}">${C.flag(c.nat)} ${esc(c.short)}</button>`).join('')}</div>`;
    const pickChart = `<div class="chips" style="flex-wrap:wrap">${Object.entries(CHARTS)
      .map(
        ([k, c]) =>
          `<button class="chip ${k === UI._chart ? 'on' : ''}" data-act="chartsKind" data-v="${k}">${esc(c.label)}</button>`,
      )
      .join('')}</div>`;
    const A = FM.Analytics.charts(cur);
    if (A.none || A.thin)
      return `${pickComp}${pickChart}<div class="card"><div class="small dim">${A.thin ? `Only ${U.plural(A.n, 'club')} have four league matches with details so far: the charts start then.` : esc(A.none)}</div></div>`;
    const me = s.user.clubId;
    let pts,
      lists = '';
    if (ch.scope === 'club') {
      pts = A.clubs.map((c) => ({
        x: c[ch.x],
        y: c[ch.y],
        label: c.short,
        color: c.color,
        hi: c.id === me,
        id: c.id,
        act: 'clubView',
        tip: `${c.name}: ${ch.x === 'poss' ? c.poss.toFixed(0) + '%' : c[ch.x].toFixed(2)} · ${ch.y === 'poss' ? c.poss.toFixed(0) + '%' : c[ch.y].toFixed(2)}`,
      }));
      if (UI._chart === 'clfin') {
        const d = A.clubs.map((c) => ({ c, d: c.g - c.xf })).sort((a, b) => b.d - a.d);
        const row = (x) =>
          `<div class="row small tap" style="padding:5px 0;gap:8px" data-act="clubView" data-id="${x.c.id}">${C.crest(S().clubs[x.c.id], 16)}<span class="grow ellip">${esc(x.c.name)}</span><span class="dim">${x.c.xf.toFixed(2)} xG · ${U.plural(x.c.g.toFixed(2), 'goal')}</span><b style="color:var(--${x.d >= 0 ? 'good' : 'bad'});width:44px;text-align:right">${x.d >= 0 ? '+' : ''}${x.d.toFixed(2)}</b></div>`;
        lists = `<div class="small b dim" style="margin:10px 0 2px">Scoring more than the chances say</div>${d.slice(0, 5).map(row).join('')}<div class="small b dim" style="margin:10px 0 2px">Scoring less than the chances say</div>${d.slice(-5).reverse().map(row).join('')}`;
      }
    } else {
      const myPlayers = (id) => S().players[id] && S().players[id].clubId === me;
      pts = A.players.map((p) => ({
        x: p.xg,
        y: p.g,
        label: p.name,
        color: p.color,
        hi: myPlayers(p.id),
        id: p.id,
        act: 'player',
        tip: `${p.name}: ${p.xg.toFixed(1)} xG, ${U.plural(p.g, 'goal')}`,
      }));
      const d = A.players.map((p) => ({ p, d: p.g - p.xg })).sort((a, b) => b.d - a.d);
      const row = (x, i) =>
        `<div class="row small tap" style="padding:5px 0;gap:8px" data-act="player" data-id="${x.p.id}"><span class="dim" style="width:18px">${i + 1}</span>${C.crest(S().clubs[x.p.club], 16)}<span class="grow ellip">${esc(x.p.name)}</span><span class="dim">${x.p.xg.toFixed(1)} xG · ${U.plural(x.p.g, 'goal')}</span><b style="color:var(--${x.d >= 0 ? 'good' : 'bad'});width:44px;text-align:right">${x.d >= 0 ? '+' : ''}${x.d.toFixed(1)}</b></div>`;
      lists = `<div class="small b dim" style="margin:10px 0 2px">Top ten: most goals above the chances</div>${d.slice(0, 10).map(row).join('')}<div class="small b dim" style="margin:10px 0 2px">Most goals below the chances</div>${d.slice(-5).reverse().map(row).join('')}`;
    }
    if (pts.length < 3)
      return `${pickComp}${pickChart}<div class="card"><div class="small dim">Too few players yet (it needs 300 minutes and 1 expected goal): check back after more matches.</div></div>`;
    return `${pickComp}${pickChart}<div class="card"><div class="h3">${esc(ch.label)}</div><div class="tiny dim">${esc(A.comp)} · ${pts.length} ${ch.scope === 'club' ? 'clubs' : 'players'} · ${esc(ch.help)} Your ${ch.scope === 'club' ? 'club is' : 'players are'} ringed; tap a dot to open it.</div>${scatter(pts, ch)}${lists}</div>`;
  }
  UI.acts.chartsComp = (d) => {
    UI._chartsComp = d.v;
    UI.render();
  };
  UI.acts.chartsKind = (d) => {
    UI._chart = d.v;
    UI.render();
  };
  // How the goals of the season so far have come, in the fully simulated leagues: by chance type and by the scorer's position
  const GOAL_TYPE_LABEL = {
    through: 'Through balls',
    cross: 'Crosses',
    cutback: 'Cutbacks',
    counter: 'Counters',
    setpiece: 'Set pieces',
    longshot: 'Long shots',
    penalty: 'Penalties',
    open: 'Open play',
  };
  const goalTypesCard = () => {
    const t = ((S().goalTypes || {})[S().year] || {}).full;
    if (!t || t.n < 20) return '';
    const share = (v) => `${Math.round((v / t.n) * 100)}%`;
    const line = (label, v) =>
      `<div class="row small" style="padding:4px 0;border-top:1px solid var(--line)"><span class="grow">${label}</span><b>${share(v)}</b><span class="dim tiny" style="width:44px;text-align:right">${v}</span></div>`;
    const types = Object.entries(t.types).sort((a, b) => b[1] - a[1]);
    const grp = [
      ['ATT', 'Forwards'],
      ['MID', 'Midfielders'],
      ['DEF', 'Defenders'],
      ['GK', 'Goalkeepers'],
    ].filter(([k]) => t.pos[k]);
    return `<div class="card"><div class="h3">How the goals come</div><div class="tiny dim" style="margin-bottom:4px">${U.plural(t.n, 'goal')} this season in the fully simulated leagues</div>
      ${types.map(([k, v]) => line(GOAL_TYPE_LABEL[k] || k, v)).join('')}
      <div class="small b dim" style="margin:8px 0 2px">Scored by</div>${grp.map(([k, l]) => line(l, t.pos[k])).join('')}</div>`;
  };
  function statsView() {
    return goalTypesCard() + statsViewBase();
  }
  function statsViewBase() {
    const s = S(),
      cur = UI._statsComp || myComp();
    const pick = `<div class="chips" style="flex-wrap:wrap"><button class="chip ${cur === 'all' ? 'on' : ''}" data-act="statsComp" data-v="all">All leagues</button>${W.leagues()
      .map(
        (c) =>
          `<button class="chip ${c.id === cur ? 'on' : ''}" data-act="statsComp" data-v="${c.id}">${C.flag(c.nat)} ${esc(c.short)}</button>`,
      )
      .join('')}</div>`;
    if (cur === 'all') {
      // Every league, one list: league shown beside each player; minimal-tier stats are synthetic, so marked
      const ps = Object.values(s.players).filter((p) => p.clubId && CL(p.clubId).comp && s.comps[CL(p.clubId).comp]);
      const lg = (p) => s.comps[CL(p.clubId).comp];
      const list = (arr, f, lab) =>
        `<div class="small b dim" style="margin:10px 0 4px">${lab}</div>${
          arr
            .slice(0, 15)
            .map(
              (p, i) =>
                `<div class="row small tap" style="padding:5px 0" data-act="player" data-id="${p.id}"><span class="dim" style="width:20px">${i + 1}</span>${C.crest(CL(p.clubId), 16)}<span class="grow ellip">${esc(W.name(p))} <span class="dim tiny">${C.flag(lg(p).nat)} ${esc(lg(p).short)}${lg(p).sim === 'minimal' ? '*' : ''}</span></span><b>${f(p)}</b></div>`,
            )
            .join('') || '<div class="dim small">—</div>'
        }`;
      return (
        pick +
        `<div class="card"><div class="h3">All leagues</div>
        ${list(
          ps.filter((p) => p.season.goals).sort((a, b) => b.season.goals - a.season.goals),
          (p) => p.season.goals,
          'Top scorers',
        )}
        ${list(
          ps.filter((p) => p.season.ast).sort((a, b) => b.season.ast - a.season.ast),
          (p) => p.season.ast,
          'Assists',
        )}
        ${list(
          ps
            .filter((p) => p.season.apps >= 8)
            .sort((a, b) => b.season.rsum / b.season.apps - a.season.rsum / a.season.apps),
          (p) => (p.season.rsum / p.season.apps).toFixed(2),
          'Average rating (8+ apps)',
        )}
        <div class="tiny dim" style="margin-top:8px">* Minimal-simulation league: results are real, player stats are estimated.</div></div>`
      );
    }
    return (
      pick +
      [cur]
        .map((cid) => {
          const ps = Object.values(s.players).filter((p) => p.clubId && CL(p.clubId).comp === cid);
          const list = (arr, f, lab) =>
            `<div class="small b dim" style="margin:10px 0 4px">${lab}</div>${
              arr
                .slice(0, 5)
                .map(
                  (p, i) =>
                    `<div class="row small tap" style="padding:5px 0" data-act="player" data-id="${p.id}"><span class="dim" style="width:16px">${i + 1}</span>${C.crest(CL(p.clubId), 16)}<span class="grow ellip">${esc(W.name(p))}</span><b>${f(p)}</b></div>`,
                )
                .join('') || '<div class="dim small">—</div>'
            }`;
          return `<div class="card"><div class="h3">${esc(s.comps[cid].name)}</div>
        ${list(
          ps.filter((p) => p.season.goals).sort((a, b) => b.season.goals - a.season.goals),
          (p) => p.season.goals,
          'Top scorers',
        )}
        ${list(
          ps.filter((p) => p.season.ast).sort((a, b) => b.season.ast - a.season.ast),
          (p) => p.season.ast,
          'Assists',
        )}
        ${list(
          ps
            .filter((p) => p.season.apps >= 3)
            .sort((a, b) => b.season.rsum / b.season.apps - a.season.rsum / a.season.apps),
          (p) => (p.season.rsum / p.season.apps).toFixed(2),
          'Average rating (3+ apps)',
        )}
        ${list(
          ps.filter((p) => p.season.kp).sort((a, b) => b.season.kp - a.season.kp),
          (p) => p.season.kp,
          'Chances made',
        )}
        ${list(
          ps.filter((p) => p.season.tk).sort((a, b) => b.season.tk - a.season.tk),
          (p) => p.season.tk,
          'Tackles won',
        )}</div>
        <div class="card"><div class="h3">Goalkeepers</div>
        ${list(
          ps.filter((p) => p.pos === 'GK' && p.season.cs).sort((a, b) => b.season.cs - a.season.cs),
          (p) => p.season.cs,
          'Clean sheets',
        )}
        ${list(
          ps
            .filter((p) => p.pos === 'GK' && (p.season.sv || 0) + (p.season.ga || 0) >= 20)
            .sort((a, b) => b.season.sv / (b.season.sv + b.season.ga) - a.season.sv / (a.season.sv + a.season.ga)),
          (p) => Math.round((100 * p.season.sv) / (p.season.sv + p.season.ga)) + '%',
          'Save % (20+ shots faced)',
        )}
        ${list(
          ps
            .filter((p) => p.pos === 'GK' && p.season.apps >= 3)
            .sort((a, b) => b.season.xga - b.season.ga - (a.season.xga - a.season.ga)),
          (p) => (p.season.xga - p.season.ga >= 0 ? '+' : '') + (p.season.xga - p.season.ga).toFixed(1),
          'Goals prevented (xG faced − conceded)',
        )}</div>`;
        })
        .join('')
    );
  }
  UI.acts.ptab = (d) => {
    UI._ptab = { pid: d.id, v: d.v };
    const body = document.querySelector('.sheet-wrap:last-child .sh-body');
    // the tab strip stays where it was on the screen: switching tabs no longer scrolls back to the top of the profile
    const bar = () => body && body.querySelector('[data-act="ptab"]');
    const top = (el) => el.getBoundingClientRect().top - body.getBoundingClientRect().top;
    const was = bar() ? top(bar()) : null;
    if (P(d.id)) UI.refreshSheet(playerHTML(P(d.id)));
    if (body && was != null && bar()) body.scrollTop += top(bar()) - was;
  };
  UI.acts.attrMode = (d) => {
    UI._attrMode = d.v;
    const body = document.querySelector('.sheet-wrap:last-child .sh-body'),
      y = body ? body.scrollTop : 0;
    if (P(UI._attrPid)) UI.refreshSheet(playerHTML(P(UI._attrPid)));
    if (body) body.scrollTop = y;
  };
  UI.acts.statsComp = (d) => {
    UI._statsComp = d.v;
    UI.render();
  };
  UI._cupsView = 'mine';
  UI._cupsOpen = {}; // which tournaments the player has opened or folded away (competition id → open)
  // a tournament's card folds and opens; what the player chose is remembered across redraws
  document.addEventListener(
    'toggle',
    (e) => {
      const d = e.target;
      if (d && d.matches && d.matches('details.cupfold')) UI._cupsOpen[d.dataset.cup] = d.open;
    },
    true,
  );
  // Open all / Fold all for a screen of folding cards (the nations' tournaments, qualifying pools and Nations League): the cards on
  // screen are opened or folded where they are, and the choice is kept like one made card by card
  UI.foldBar = () =>
    `<div class="row" style="gap:8px;margin:8px 0 4px"><button class="btn sm grow" style="min-height:44px" data-act="foldAll" data-v="open">Open all</button><button class="btn sm grow" style="min-height:44px" data-act="foldAll" data-v="close">Fold all</button></div>`;
  UI.acts.foldAll = (d) => {
    const on = d.v === 'open';
    document.querySelectorAll('#main details.cupfold').forEach((x) => {
      UI._cupsOpen[x.dataset.cup] = on;
      x.open = on;
    });
  };
  UI.acts.cupsFold = (d) => {
    const all = [...W.cups(), ...W.continentals(), ...W.worldCups(), ...FM.Regional.regionals()];
    for (const c of all) UI._cupsOpen[c.id] = d.v === 'open';
    UI.render();
  };
  UI.acts.cupsView = (d) => {
    UI._cupsView = d.v;
    UI.render();
  };
  function cupsView() {
    const s = S(),
      uc = club() ? club().id : null,
      v = UI._cupsView;
    const tabs = `<div class="chips">${[
      ['mine', 'My cups'],
      ['continental', 'Continental'],
      ['domestic', 'Domestic'],
      ['regional', 'Regional'],
      ['youth', 'Youth'],
      ['past', 'Past'],
      ['world', 'World cups'],
    ]
      .map(([k, l]) => `<button class="chip ${v === k ? 'on' : ''}" data-act="cupsView" data-v="${k}">${l}</button>`)
      .join('')}</div>`;
    const inIt = (c) => c.clubs.includes(uc) || !!(c.qual && c.qual.pool.includes(uc));
    // each tournament folds away: open by default for those you are in (and the lone World Club Championship), as you left the rest
    const isOpen = (id) => UI._cupsOpen[id] ?? (!!S().comps[id] && (S().comps[id].clubs.includes(uc) || v === 'world'));
    // a finished competition's awards and team of the tournament close its card
    const awardsOf = (c) =>
      c.awards ? `<div class="small b dim" style="margin:14px 0 0">AWARDS</div>${UI.awardsHTML(c.awards)}` : '';
    const foldAll = (html) =>
      html
        .split(/(?=<div class="card" data-cupid=")/)
        .map((card) => {
          const m = card.match(
            /^<div class="card" data-cupid="([^"]+)">(<div class="row">[\s\S]*?<div class="h3 grow">[\s\S]*?<\/div>(?:<span class="pill acc">[\s\S]*?<\/span>)?<\/div>)([\s\S]*)<\/div>$/,
          );
          return m
            ? `<details class="card cupfold" data-cup="${m[1]}" ${isOpen(m[1]) ? 'open' : ''}><summary>${m[2]}</summary>${m[3]}${awardsOf(S().comps[m[1]] || {})}</details>`
            : card;
        })
        .join('');
    const legs = s.rules.twoLegs
      ? 'two-legged knockouts' + (s.rules.awayGoals ? ' (away goals)' : '')
      : 'single-leg knockouts';
    // each cup's own knockout format: the Asian cup plays single matches at one venue, and the African and North
    // American finals are over two legs
    const cupFormat0 = (c) => {
      if (!s.rules.twoLegs) return `${legs} · neutral final`;
      const f = FM.Cups.formatOf(c),
        one = f.legs.qf === 1 && f.legs.sf === 1;
      return `${one ? 'single-match knockouts' + (f.central ? ' at one venue' : '') : legs} · ${f.legs.f === 2 ? 'two-legged final' : 'neutral final'}`;
    };
    const cupFormat = (c) => cupFormat0(c) + (c.prize ? ` · ${U.money(c.prize)} prize fund` : '');
    // the 36-club league phase: one table, the top eight straight to the round of 16, ninth to 24th into the play-off
    const leaguePhaseHtml = (g) =>
      `<div class="small b dim" style="margin:10px 0 2px">LEAGUE PHASE</div><table class="t"><tr><th>#</th><th class="l">Club</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th></tr>${FM.Cups.groupTable(
        g,
      )
        .map(
          (r, i) =>
            `<tr class="${i < 8 ? 'zone-up' : i < 24 ? 'zone-po' : ''} ${W.isUser(r.id) ? 'me' : ''} tap" data-act="clubView" data-id="${r.id}"><td>${i + 1}</td><td class="l"><div class="row" style="gap:6px">${C.crest(CL(r.id), 16)}<span class="ellip" style="max-width:150px">${C.flag(CL(r.id).nat)} ${esc(CL(r.id).name)}</span></div></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="b">${r.pts}</td></tr>`,
        )
        .join(
          '',
        )}</table><div class="tiny dim" style="margin-top:6px">Top eight: the round of 16 · ninth to 24th: a two-legged knockout play-off · the rest are out</div>`;
    const groupsHtml = (c) =>
      (c.groups || [])
        .map((g) =>
          g.lp
            ? leaguePhaseHtml(g)
            : `<div class="small b dim" style="margin:10px 0 2px">GROUP ${esc(g.name)}</div><table class="t"><tr><th>#</th><th class="l">Club</th><th>P</th><th>GD</th><th>Pts</th><th></th></tr>${((
                mk,
              ) =>
                FM.Cups.groupTable(g)
                  .map(
                    (r, i) =>
                      `<tr class="${i < 2 ? 'zone-up' : ''} ${W.isUser(r.id) ? 'me' : ''} tap" data-act="clubView" data-id="${r.id}"><td>${i + 1}</td><td class="l"><div class="row" style="gap:6px">${C.crest(CL(r.id), 16)}<span class="ellip" style="max-width:150px">${C.flag(CL(r.id).nat)} ${esc(CL(r.id).name)}</span></div></td><td>${r.p}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="b">${r.pts}</td><td title="${{ top: 'Group won', through: 'Through to the knockouts', out: 'Eliminated' }[mk[r.id]] || ''}" style="color:${mk[r.id] === 'out' ? 'var(--bad)' : 'var(--good)'};font-weight:800">${{ top: '★', through: '✓', out: '✗' }[mk[r.id]] || ''}</td></tr>`,
                  )
                  .join(''))(FM.Cups.groupMarks(g, c.groups.length > 4, c.id))}</table>`,
        )
        .join('') +
      (c.groups && c.groups.length && !c.lp
        ? '<div class="tiny dim" style="margin-top:6px">★ group won · ✓ through to the knockouts · ✗ eliminated</div>'
        : '');
    // the qualifying rounds of a main continental cup: who plays, and the ties round by round
    const qualHtml = (c) => {
      if (!c.qual) return '';
      const ties = FM.Cups.qualList(c),
        rounds = [...new Set(ties.map((f) => f.po.replace(/ · .*$/, '')))];
      const intro = c.qual.drawn
        ? `${U.plural(c.qual.through.length, 'club')} came through the qualifying rounds into the groups.`
        : `${U.plural(c.qual.pool.length, 'club')}, the champions of nations with no place of their own, play ${U.plural(c.qual.plan.length, 'qualifying round')} (two legs each) for ${U.plural(c.qual.places, 'place')} in the groups.`;
      return `<div class="small b dim" style="margin:12px 0 2px">QUALIFYING</div><div class="tiny dim" style="margin-bottom:4px">${intro}</div>${rounds
        .map(
          (r) =>
            `<div class="tiny dim" style="margin:8px 0 2px">${esc(r)}</div>${ties
              .filter((f) => f.po.startsWith(r))
              .map(fxLine)
              .join('')}`,
        )
        .join('')}`;
    };
    const wc = W.worldCups()
      .filter((c) => v === 'world' || (v === 'mine' && inIt(c)))
      .sort((x, y) => (x.fmt === 'ic' ? 0 : 1) - (y.fmt === 'ic' ? 0 : 1))
      .map((c) => {
        const ko = FM.Cups.koList(c),
          isIc = c.fmt === 'ic';
        const note = isIc
          ? 'Every season, mid-season · the continental champions · neutral venues: the Asian and African champions meet, the American champions meet, the winners play the Challenger Cup and the European champion joins them in the final'
          : c.on
            ? '32 clubs in eight groups of four · the top two go through to a round of 16 · played in the summer, once every four seasons · neutral venues'
            : `Once every four seasons, in the summer: 32 clubs in eight groups of four, then a round of 16 and the knockouts. Next: the ${FM.Cups.nextCwc()}/${String((FM.Cups.nextCwc() + 1) % 100).padStart(2, '0')} season. Places by continent: ${Object.entries(
                D.CWC_QUOTA,
              )
                .map(([k, n]) => `${k} ${n}`)
                .join(', ')}`;
        const field = isIc
          ? `<div class="chips" style="flex-wrap:wrap;margin-top:8px">${c.clubs.map((id) => `<span class="chip" style="${W.isUser(id) ? 'border-color:var(--acc)' : ''}">${C.flag(CL(id).nat)} ${esc(CL(id).name)}</span>`).join('')}</div>`
          : '';
        const empty = isIc ? 'The first round is drawn after matchday 10.' : c.on ? '' : 'Not this season.';
        return `<div class="card" data-cupid="${c.id}"><div class="row"><div class="h3 grow">${esc(c.name)}</div>${c.winner ? `<span class="pill acc">${esc(CL(c.winner).name)}</span>` : ''}</div><div class="tiny dim" style="margin-top:4px;line-height:1.5">${note}</div>${field}${groupsHtml(c)}${ko.length ? `<div class="small b dim" style="margin:12px 0 2px">KNOCKOUT</div>${ko.map(fxLine).join('')}` : empty ? `<div class="small dim" style="margin-top:8px">${empty}</div>` : ''}${UI.compHistoryCard ? UI.compHistoryCard(c) : ''}</div>`;
      })
      .join('');
    const cont = W.continentals()
      .filter((c) => v === 'continental' || (v === 'mine' && inIt(c)))
      .map((c) => {
        const grp = groupsHtml(c);
        const ko = FM.Cups.koList(c);
        return `<div class="card" data-cupid="${c.id}"><div class="row"><div class="h3 grow">${esc(c.name)}</div>${c.winner ? `<span class="pill acc">${esc(CL(c.winner).name)}</span>` : ''}</div><div class="tiny dim" style="margin-top:4px">${c.region || ''} · ${U.plural(c.clubs.length, 'club')} · ${c.lp ? `a league phase of ${U.plural(c.lp.N, 'club')}, ${U.plural(c.lp.M, 'match', 'matches')} each` : (c.groups || []).length > 4 ? 'the group winners and the best runners-up make the quarter-finals' : `top 2 in each group reach the ${(c.groups || []).length >= 4 ? 'quarter-finals' : 'semi-finals'}`} · ${cupFormat(c)}</div>${qualHtml(c)}${grp}${ko.length ? `<div class="small b dim" style="margin:12px 0 2px">KNOCKOUT</div>${ko.map(fxLine).join('')}` : ''}${UI.compHistoryCard ? UI.compHistoryCard(c) : ''}</div>`;
      })
      .join('');
    // county cups and state championships: the ones you are in, or all of them
    const regional = FM.Regional.regionals()
      // (the county cups and state championships of your own nation only: the ties of another country's are not listed)
      .filter(
        (c) =>
          c.clubs.length > 1 && ((v === 'regional' && (!club() || c.nat === club().nat)) || (v === 'mine' && inIt(c))),
      )
      .sort((a, b) => (inIt(b) ? 1 : 0) - (inIt(a) ? 1 : 0) || a.nat.localeCompare(b.nat))
      .map((c) => {
        const g = c.groups && c.groups[0];
        const table = g
          ? `<table class="t" style="margin-top:8px"><tr><th>#</th><th class="l">Club</th><th>P</th><th>GD</th><th>Pts</th></tr>${FM.Cups.groupTable(
              g,
            )
              .map(
                (r, i) =>
                  `<tr class="${i < 2 ? 'zone-up' : ''} ${W.isUser(r.id) ? 'me' : ''} tap" data-act="clubView" data-id="${r.id}"><td>${i + 1}</td><td class="l"><div class="row" style="gap:6px">${C.crest(CL(r.id), 16)}<span class="ellip" style="max-width:150px">${esc(CL(r.id).name)}</span></div></td><td>${r.p}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="b">${r.pts}</td></tr>`,
              )
              .join('')}</table><div class="tiny dim" style="margin-top:6px">The top two meet in the final.</div>`
          : '';
        const fx =
          c.format === 'ko'
            ? (c.rounds || [])
                .slice()
                .reverse()
                .map(
                  (r) =>
                    `<div class="small b dim" style="margin:12px 0 2px">${esc(r.name.toUpperCase())}</div>${r.ties
                      .concat(r.ties2 || [])
                      .map(fxLine)
                      .join('')}`,
                )
                .join('')
            : (c.final ? `<div class="small b dim" style="margin:12px 0 2px">FINAL</div>${fxLine(c.final)}` : '') +
              (g
                ? g.fixtures
                    .flat()
                    .filter((f) => f.res)
                    .reverse()
                    .map(fxLine)
                    .join('')
                : '');
        return `<div class="card" data-cupid="${c.id}"><div class="row"><div class="h3 grow">${esc(c.name)} ${C.flag(c.nat)}</div>${c.winner ? `<span class="pill acc">Winners: ${esc(CL(c.winner).name)}</span>` : ''}</div><div class="tiny dim" style="margin-top:4px">${U.plural(c.clubs.length, 'club')} · ${c.format === 'ko' ? 'knockout; the big clubs field reserve sides' : 'league phase, then a final'}</div>${table}${fx || '<div class="small dim" style="margin-top:8px">Not started yet.</div>'}</div>`;
      })
      .join('');
    // the super cups: one match at the start of a season (a nation's champions against its cup winners; the champions cup against its Shield)
    const sup = Object.values(s.comps)
      .filter(
        (c) =>
          c.type === 'super' &&
          c.fx &&
          ((v === 'mine' && c.clubs.includes(uc)) || (v === 'domestic' && c.nat) || (v === 'continental' && !c.nat)),
      )
      .map(
        (c) =>
          `<div class="card" data-cupid="${c.id}"><div class="row"><div class="h3 grow">${esc(c.name)}</div>${c.winner ? `<span class="pill acc">${esc(CL(c.winner).name)}</span>` : ''}</div><div class="tiny dim" style="margin-top:4px">One match at a neutral ground early in the season: ${c.nat ? 'the league champions against the cup winners' : 'the champions cup winner against the Shield winner'} of last season</div>${fxLine(c.fx)}</div>`,
      )
      .join('');
    // (the European knockout cups, the Holders' and the Summer Cup, sit with the continental ones)
    const dom = W.cups()
      .filter((c) => (v === 'domestic' && !c.euro) || (v === 'continental' && c.euro) || (v === 'mine' && inIt(c)))
      .map((c) => {
        return `<div class="card" data-cupid="${c.id}"><div class="row"><div class="h3 grow">${c.euro ? UI.ico('star') : UI.ico('trophy')} ${esc(c.name)} ${c.euro ? '' : C.flag(c.nat)}</div>${c.winner ? `<span class="pill acc">Winners: ${esc(CL(c.winner).name)}</span>` : ''}</div><div class="tiny dim" style="margin-top:4px">${c.euro ? 'Europe · ' : ''}${U.plural(c.clubs.length, 'club')} · ${(FM.Cups.optsOf(c).groups ? 'a group stage, then ' : '') + ((FM.Cups.optsOf(c).legs || []).length ? 'knockout with two-legged rounds' : 'single-leg knockout')} · ${W.rule(c.id, 'extraTime') === false ? 'straight to penalties' : FM.Cups.optsOf(c).etFrom ? 'extra time in the later rounds' : 'extra time & penalties'}${c.prize ? ` · ${U.money(c.prize)} fund, paid down the rounds` : ''}</div>
        ${
          // (the ties of another nation's cup are not listed: you see its round and who won, the ties are yours to follow only at home)
          !c.euro && club() && c.nat !== club().nat && !inIt(c)
            ? ((r) =>
                r
                  ? `<div class="small dim" style="margin-top:8px">${esc(r.name)} · ${U.plural(r.ties.length, 'tie')}</div>`
                  : '<div class="small dim" style="margin-top:8px">The draw has not been made yet.</div>')(
                (c.rounds || [])[(c.rounds || []).length - 1],
              )
            : (c.rounds || [])
                .slice()
                .reverse()
                .map(
                  (r) =>
                    `<div class="small b dim" style="margin:12px 0 2px">${esc(r.name.toUpperCase())}${r.byes.length ? ` · ${r.byes.length} byes` : ''}</div>${r.ties
                      .concat(r.ties2 || [])
                      .map(fxLine)
                      .join('')}`,
                )
                .join('') || '<div class="small dim" style="margin-top:8px">The draw has not been made yet.</div>'
        }${c.groups && c.groups.length ? groupsHtml(c) : ''}${UI.compHistoryCard ? UI.compHistoryCard(c) : ''}</div>`;
      })
      .join('');
    if (v === 'youth') return tabs + FM.YouthComps.html(esc, C.flag);
    if (v === 'past') return tabs + FM.YouthComps.pastHtml(esc);
    return (
      tabs +
      (((cards) =>
        cards
          ? `<div class="row" style="gap:8px;margin:8px 0 4px"><button class="btn sm grow" data-act="cupsFold" data-v="open">Open all</button><button class="btn sm grow" data-act="cupsFold" data-v="close">Fold all</button></div>${cards}`
          : '')(foldAll(wc + cont + sup + dom + regional)) ||
        `<div class="empty">${v === 'mine' ? "Your club isn't in any cup competitions right now." : 'Nothing here yet.'}</div>`)
    );
  }

  UI.acts.matchReport = (d) => {
    const f = FM.Cups.allFixtures().find((x) => x.id === d.id);
    if (!f || !f.res) return UI.toast('Report no longer available');
    const r = f.res;
    const side = (k) => Object.entries(f.ratings || {}).filter(([pid]) => P(pid) && P(pid).clubId === (k ? f.a : f.h)); // (the starting XI in formation order, then the substitutes as they came on)
    const tag = (k) => {
      const c = CL(k ? f.a : f.h);
      return `<b class="ev-team" style="background:${c.colors[0]};color:${U.ink(c.colors[0])};flex:none" title="${esc(c.name)}">${esc(c.short || c.name)}</b>`;
    };
    UI.sheet(
      `<div class="row" style="justify-content:space-around;text-align:center"><div>${C.crest(CL(f.h), 48)}<div class="small b">${esc(CL(f.h).name)}</div></div><div class="h1">${r.hg}–${r.ag}</div><div>${C.crest(CL(f.a), 48)}<div class="small b">${esc(CL(f.a).name)}</div></div></div>
      ${r.pens ? `<div class="center small dim">Penalties ${r.pens[0]}–${r.pens[1]}</div>` : ''}
      ${r.agg ? `<div class="center small b">Aggregate ${r.agg[0]}–${r.agg[1]}</div>` : ''}
      <div class="center small dim" style="margin:6px 0">${r.xg ? `xG ${r.xg[0]} – ${r.xg[1]}` : ''}${r.poss ? ` · Possession ${r.poss[0]}% – ${r.poss[1]}%` : ''}${r.weather ? ` · ${r.weather}` : ''}${r.att ? ` · ${r.att.toLocaleString()} crowd` : ''}${r.sim ? ` · ${FM.Tiers.LABEL[r.sim].toLowerCase()}` : ''}</div>
      <div class="card flat">${r.goals.map((g) => `<div class="row small" style="padding:5px 0;gap:8px;align-items:flex-start"><span class="dim" style="width:40px;flex:none">${g.min || ''}</span>${tag(g.side)}<div class="grow"><b>${C.pname(P(g.pid))}</b>${g.pen ? ' <span class="dim">(pen)</span>' : ''}${g.ast && P(g.ast) ? `<div class="tiny dim">assist ${esc(W.short(P(g.ast)))}</div>` : ''}${g.moves ? `<div class="tiny dim">after ${FM.Match.passMove(g.moves)}</div>` : ''}</div></div>`).join('') || `<div class="dim small center">${r.hg + r.ag ? 'Scorers not recorded' : 'No goals'}</div>`}</div>
      ${
        (r.cards || []).length
          ? `<div class="card flat"><div class="tiny dim" style="margin-bottom:4px">CARDS</div>${r.cards
              .filter((c) => P(c.pid))
              .map(
                (c) =>
                  `<div class="row small" style="padding:5px 0;gap:8px;align-items:center"><span class="dim" style="width:40px;flex:none">${c.min || ''}</span>${tag(c.side)}<span class="pill ${c.k === 'red' ? 'bad' : 'warn'}" style="flex:none">${c.k === 'red' ? 'Red' : 'Yellow'}</span><b>${C.pname(P(c.pid))}</b></div>`,
              )
              .join('')}</div>`
          : ''
      }
      <div class="row" style="align-items:flex-start;gap:12px">${[0, 1]
        .map(
          (k) =>
            `<div class="grow">${side(k)
              .map(
                ([pid, rt]) =>
                  `<div class="row small" style="padding:3px 0" data-act="player" data-id="${pid}"><span class="grow ellip">${esc(W.short(P(pid)))}${pid === r.motm ? '' : ''}</span>${C.rating(rt)}</div>`,
              )
              .join('')}</div>`,
        )
        .join('')}</div>`,
      { title: 'Match report' },
    );
  };

  // ======================= CLUB =======================
  // The press room: what each outlet thinks of you, the pressure it puts on the club, and the latest from each
  function pressView() {
    const M = FM.Media,
      st = M.state(),
      mood = M.mood(),
      pr = M.pressure();
    const effect =
      pr <= -0.35
        ? 'A hostile press wears down the board’s confidence and the fans’ patience a little every match.'
        : pr >= 0.35
          ? 'A friendly press props up the board’s confidence and the fans’ mood a little every match.'
          : 'The press is not moving the board or the fans either way.';
    const latest = (id) => S().news.find((n) => n.outlet === id);
    const outlet = (id) => {
      const o = M.OUTLETS[id],
        v = st.att[id],
        n = latest(id);
      return `<div class="card"><div class="row"><span style="font-size:20px">${UI.ico(o.icon)}</span><div class="grow" style="margin-left:10px"><div class="h3">${esc(M.name(id, club()))}</div><div class="tiny dim">${esc(o.kind)} · ${esc(o.line)}</div></div><div style="text-align:right"><b style="color:${C.moodColor(50 + v / 2)}">${M.view(id)}</b></div></div>${C.bar(50 + v / 2, C.moodColor(50 + v / 2))}${n ? `<div class="small" style="margin-top:8px">“${esc(n.title)}”</div>` : '<div class="tiny dim" style="margin-top:8px">Nothing printed about you yet.</div>'}</div>`;
    };
    return `<div class="card"><div class="row"><div class="grow"><div class="h3">Press mood</div><div class="small dim">${esc(effect)}</div></div><div style="text-align:right"><div class="kpi"><div class="v" style="color:${C.moodColor(50 + mood / 2)}">${M.moodLabel(mood)}</div></div></div></div>${C.bar(50 + mood / 2, C.moodColor(50 + mood / 2))}<div class="tiny dim" style="margin-top:6px">Results move each outlet at its own speed. Press conferences, big signings and sales do too.</div></div>
      ${M.order.map(outlet).join('')}
      <div class="card flat"><div class="h3">The panel on Touchline Tonight</div>${st.pundits
        .map(
          (p) =>
            `<div class="row small" style="padding:4px 0"><b style="min-width:120px">${esc(p.name)}</b><span class="dim">${p.bio ? `${esc(p.bio)} · ` : ''}${{ sensible: 'measured, talks about shape', contrarian: 'disagrees on principle', hothead: 'says what he feels' }[p.style]}</span></div>`,
        )
        .join('')}</div>`;
  }
  // The rivalries the club has grown itself (the derby has its own line in "The club")
  function rivalsCard(clubId) {
    const list = FM.Records.rivalries(clubId);
    if (!list.length) return '';
    return `<div class="card"><div class="h3">Rivalries</div>${list
      .map(
        (r) =>
          `<div class="row tap" style="padding:8px 0;min-height:44px;border-top:1px solid var(--line)" data-act="clubView" data-id="${r.id}"><div class="grow"><div class="small b">${esc(FM.S.clubs[r.id].name)}</div>${r.why.map(([y, t]) => `<div class="tiny dim">${y}: ${esc(t)}</div>`).join('')}</div><span class="pill">${r.level}</span></div>`,
      )
      .join(
        '',
      )}<div class="tiny dim" style="margin-top:8px">Cup knockouts, red cards, title races and player sales feed a rivalry; quiet summers cool it.</div></div>`;
  }

  UI.screens.club = function () {
    // Out of work: only your own profile and the settings
    if (!club() && !['manager', 'settings'].includes(UI.sub.club)) UI.sub.club = 'manager';
    const t = UI.sub.club;
    return (
      chips(
        'club',
        club()
          ? [
              ['overview', 'Club'],
              ['staff', 'Staff'],
              ['facilities', 'Facilities'],
              ['finances', 'Finances'],
              ['press', 'Press'],
              ['hof', 'Hall of Fame'],
              ['archive', 'Archive'],
              ['manager', 'Manager'],
              ['settings', 'Settings'],
            ]
          : [
              ['manager', 'Manager'],
              ['settings', 'Settings'],
            ],
      ) +
      {
        overview: overviewView,
        staff: () => UI.staffView(),
        facilities: facilitiesView,
        finances: financesView,
        press: pressView,
        hof: hofView,
        archive: () => (UI.archiveTabs ? UI.archiveTabs(archiveView) : archiveView()),
        manager: managerView,
        settings: settingsView,
      }[t]()
    );
  };
  // Club records: match records and transfer records since the save began, all-time lists including history
  UI.clubRecordsCard = function (c) {
    const s = S(),
      r = (s.records && s.records.clubs[c.id]) || {},
      at = FM.Records.allTime(c.id);
    const since = (s.records && s.records.since) || s.year;
    const oppName = (id) => (CL(id) ? CL(id).name : '?');
    const row = (label, main, sub, act) =>
      `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="dim" style="width:118px;flex:none">${label}</span><div class="grow" style="min-width:0"><div class="b ellip ${act ? 'tap' : ''}" ${act || ''}>${main}</div>${sub ? `<div class="tiny dim ellip">${sub}</div>` : ''}</div></div>`;
    const match = (m) =>
      m
        ? [
            `${m.gf}–${m.ga} v ${esc(oppName(m.opp))}`,
            `${m.year} · ${esc(s.comps[m.comp] ? s.comps[m.comp].name : '')}`,
          ]
        : ['—', ''];
    const deal = (d, dir) =>
      d
        ? [
            `${esc(d.name)} · ${U.money(d.fee)}`,
            `${d.year} · ${dir === 'in' ? 'from' : 'to'} ${esc(oppName(dir === 'in' ? d.from : d.to))}`,
            s.players[d.pid] ? `data-act="player" data-id="${d.pid}"` : '',
          ]
        : ['—', '', ''];
    const top = at.scorers[0],
      most = at.apps[0];
    const person = (x, v) =>
      x
        ? [
            `${esc(x.name)} · ${v}`,
            x.era
              ? esc(x.era)
              : x.id && s.players[x.id] && W.isUser(s.players[x.id].clubId)
                ? 'In the squad'
                : x.hist
                  ? ''
                  : 'Former player',
            x.id && s.players[x.id] ? `data-act="player" data-id="${x.id}"` : '',
          ]
        : ['—', '', ''];
    const [w1, w2] = match(r.bigWin),
      [l1, l2] = match(r.bigLoss),
      [s1, s2, s3] = deal(r.sign, 'in'),
      [o1, o2, o3] = deal(r.sale, 'out');
    const [t1, t2, t3] = person(top, `${top ? top.goals : 0} goals`),
      [m1, , m3] = person(most, `${most ? most.apps : 0} games`);
    return `<div class="card"><div class="row"><div class="h3 grow">Club records</div><span class="tiny dim">matches & transfers since ${since}</span></div>
      ${row('Biggest win', w1, w2)}${row('Heaviest defeat', l1, l2)}${r.winRun ? row('Longest winning run', U.plural(r.winRun.n, 'win'), `${r.winRun.year}${r.wins >= r.winRun.n ? ' · still going' : ''}`) : ''}${r.unbeaten ? row('Longest unbeaten run', `${U.plural(r.unbeaten.n, 'game')}`, `${r.unbeaten.year}${r.run >= r.unbeaten.n ? ' · still going' : ''}`) : ''}${row('Record signing', s1, s2, s3)}${row('Record sale', o1, o2, o3)}${row('Top scorer', t1, t2, t3)}${row('Most appearances', m1, '', m3)}</div>`;
  };
  // World records since the save began: the highest-scoring game, the biggest crowd and the club with most trophies
  UI.worldRecordsCard = function () {
    const s = S(),
      w = (s.records && s.records.world) || {},
      nm = (id) => (CL(id) ? esc(CL(id).name) : '?'),
      top = FM.Records.mostTrophies(),
      caps = FM.Records.mostCaps();
    const row = (label, main, sub) =>
      `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="dim" style="width:118px;flex:none">${label}</span><div class="grow" style="min-width:0"><div class="b ellip">${main}</div>${sub ? `<div class="tiny dim ellip">${sub}</div>` : ''}</div></div>`;
    const rows =
      (w.goals
        ? row('Most goals', `${nm(w.goals.h)} ${w.goals.hg}–${w.goals.ag} ${nm(w.goals.a)}`, `${w.goals.year}`)
        : '') +
      (w.seasonGoals
        ? row(
            'Goals in a season',
            `${esc(w.seasonGoals.name)}, ${w.seasonGoals.n}`,
            `${nm(w.seasonGoals.club)} · ${w.seasonGoals.year}`,
          )
        : '') +
      (w.seasonAssists
        ? row(
            'Assists in a season',
            `${esc(w.seasonAssists.name)}, ${w.seasonAssists.n}`,
            `${nm(w.seasonAssists.club)} · ${w.seasonAssists.year}`,
          )
        : '') +
      (w.fastest
        ? row(
            'Fastest goal',
            `${esc(w.fastest.name)}, ${U.plural(w.fastest.secs, 'second')}`,
            `${nm(w.fastest.club)} · ${w.fastest.year}`,
          )
        : '') +
      (caps
        ? row(
            'Most caps',
            `${esc(caps.name)}`,
            `${U.plural(caps.n, 'cap')}${D.NATIONS[caps.nat] ? ` · ${D.NATIONS[caps.nat].flag}` : ''}`,
          )
        : '') +
      (w.debut
        ? row('Youngest debut', `${esc(w.debut.name)}, ${w.debut.age}`, `${nm(w.debut.club)} · ${w.debut.year}`)
        : '') +
      (w.oldest
        ? row('Oldest scorer', `${esc(w.oldest.name)}, ${w.oldest.age}`, `${nm(w.oldest.club)} · ${w.oldest.year}`)
        : '') +
      (w.youngest
        ? row(
            'Youngest scorer',
            `${esc(w.youngest.name)}, ${w.youngest.age}`,
            `${nm(w.youngest.club)} · ${w.youngest.year}`,
          )
        : '') +
      (w.crowd ? row('Biggest crowd', U.plural(w.crowd.n, 'fan'), `${nm(w.crowd.club)} · ${w.crowd.year}`) : '') +
      (top ? row('Most trophies', nm(top.club), U.plural(top.n, 'trophy', 'trophies')) : '');
    return rows ? `<div class="card"><div class="h3">World records</div>${rows}</div>` : '';
  };
  // The ground's story: opened, capacity changes over the save
  // The ground from above, drawn from what the club has: the stands deepen with every seat added (a main stand first, then
  // the other sides, the corners and upper tiers), and the training ground beside it has a pitch for each of its levels.
  UI.groundShape = (cap) => ({
    depth: Math.round(U.clamp(Math.sqrt(cap) / 9, 6, 36)),
    sides: cap < 4000 ? 1 : cap < 9000 ? 2 : cap < 15000 ? 3 : 4,
    corners: cap >= 30000,
    tiers: cap >= 70000 ? 3 : cap >= 42000 ? 2 : 1,
  });
  UI.groundArt = function (c) {
    if (!c.stadium) return '';
    const g = UI.groundShape(c.stadium.cap),
      d = g.depth,
      col = esc(c.colors[0]),
      trim = esc(c.colors[1]),
      level = c.facilities ? c.facilities.training || 0 : 0,
      work = c.building && (c.building.k === 'move' ? 'stadium' : c.building.k),
      building = work === 'stadium' || work === 'training' ? work : '';
    // the pitch sits at (x, y), w by h; the stands go round it
    const x = 62,
      y = 46,
      w = 116,
      h = 76;
    const block = (bx, by, bw, bh) =>
      `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="3" fill="${col}" stroke="var(--line)"/>`;
    const sideRects = [
      [x, y - d - 3, w, d, 0, 1], // the main stand
      [x, y + h + 3, w, d, 0, -1],
      [x - d - 3, y, d, h, 1, 0],
      [x + w + 3, y, d, h, -1, 0],
    ].slice(0, g.sides);
    const stands = sideRects
      .map(([sx, sy, sw, sh, ix, iy]) => {
        let out = block(sx, sy, sw, sh);
        // the upper tiers, marked by lines in the trim colour
        for (let t = 1; t < g.tiers; t++) {
          const o = (d * t) / g.tiers;
          out += iy
            ? `<path d="M${sx} ${sy + o}h${sw}" stroke="${trim}" stroke-width="2"/>`
            : ix
              ? `<path d="M${sx + o} ${sy}v${sh}" stroke="${trim}" stroke-width="2"/>`
              : '';
        }
        return out;
      })
      .join('');
    const corners = g.corners
      ? [
          [x - d - 3, y - d - 3],
          [x + w + 3, y - d - 3],
          [x - d - 3, y + h + 3],
          [x + w + 3, y + h + 3],
        ]
          .map(([cx, cy]) => block(cx, cy, d, d))
          .join('')
      : '';
    const pitch = (px, py, pw, ph) =>
      `<g><rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="#1f6b39"/><g fill="none" stroke="#cfe8d6" stroke-width="1"><rect x="${px + 2}" y="${py + 2}" width="${pw - 4}" height="${ph - 4}"/><path d="M${px + pw / 2} ${py + 2}v${ph - 4}"/><circle cx="${px + pw / 2}" cy="${py + ph / 2}" r="${ph / 7}"/></g></g>`;
    let train = '';
    for (let i = 0; i < level; i++) train += pitch(248 + (i % 2) * 38, 28 + Math.floor(i / 2) * 30, 34, 23);
    // from the third level the training ground has its own building
    if (level >= 3) train += `<rect x="248" y="122" width="72" height="16" rx="3" fill="${col}" stroke="var(--line)"/>`;
    const crane = (cx, cy) =>
      `<g stroke="var(--warn)" stroke-width="3" fill="none"><path d="M${cx} ${cy}v-30h24M${cx} ${cy - 22}l10 -8M${cx + 20} ${cy - 30}v10"/></g>`;
    const label = `${c.stadium.name}: ${c.stadium.cap.toLocaleString()} seats${level ? `, training ground level ${level}` : ''}${building ? ', building work under way' : ''}`;
    return `<svg viewBox="0 0 330 168" role="img" aria-label="${esc(label)}" style="display:block;width:100%;height:auto;margin-top:10px">${stands}${corners}${pitch(x, y, w, h)}${train}${building === 'stadium' ? crane(14, 160) : building === 'training' ? crane(292, 164) : ''}<g fill="var(--ink3)" font-size="11" text-anchor="middle"><text x="120" y="166">Ground</text>${level ? `<text x="283" y="152">Training · ${level}</text>` : ''}</g></svg>`;
  };
  UI.stadiumCard = function (c) {
    const st = FM.Records.stadium(c),
      first = st.hist[0];
    const grown = st.cap - first[2];
    return `<div class="card"><div class="row"><div class="h3 grow">${esc(st.name)}</div><span class="small dim">opened ${st.opened}</span></div>
      <div class="row small" style="margin-top:8px"><span class="grow muted">Capacity</span><b>${st.cap.toLocaleString()}</b>${grown > 0 ? `<span class="tiny" style="color:var(--good);margin-left:6px">+${grown.toLocaleString()} since ${first[0]}</span>` : ''}</div>
      ${UI.groundArt(c)}
      ${st.hist
        .slice(1)
        .reverse()
        .map(
          ([y, what, cap]) =>
            `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span class="dim" style="width:44px">${y}</span><span class="grow">${esc(what)}</span><b>${cap.toLocaleString()}</b></div>`,
        )
        .join('')}${moveRow(c, st)}</div>`;
  };
  // A new ground for your own club: the button, or how far the building has got
  function moveRow(c, st) {
    if (!W.isUser(c.id) || st.moved || !c.city) return '';
    if (c.building && c.building.k === 'move')
      return `<div class="warnline" style="margin-top:8px">Building ${esc(c.building.name)}: ${U.plural(c.building.weeks, 'week')} left</div>`;
    return `<button class="btn sm block" style="margin-top:10px" data-act="groundMove">Move to a new ground</button>`;
  }
  UI.acts.groundMove = () => {
    const c = club(),
      Se = FM.Season,
      why = Se.moveWhy(c),
      cap = FM.Records.movedCap(c.stadium.cap);
    UI.sheet(
      `<div class="small muted" style="line-height:1.5">A new ground for ${cap.toLocaleString()} (now ${c.stadium.cap.toLocaleString()}), for ${U.money(Se.moveCost(c))} paid now. Building takes about ${U.plural(Se.GROUND.weeks, 'week')}. A bigger ground is harder to fill, and a club can move only once.</div>${
        why
          ? `<div class="warnline" style="margin-top:10px">${esc(why)}.</div>`
          : `<div class="small dim" style="margin-top:12px">Choose its name to start work</div>${FM.Records.GROUND_NAMES.map((n) => (c.city + ' ' + n !== c.stadium.name ? `<button class="btn sm block" style="margin-top:8px" data-act="groundBuild" data-v="${n}">${esc(c.city)} ${esc(n)}</button>` : '')).join('')}`
      }`,
      { title: 'A new ground' },
    );
  };
  UI.acts.groundBuild = (d) => {
    if (!FM.Season.startMove(d.v)) return UI.toast('The work cannot start');
    UI.closeAllSheets();
    UI.save();
    UI.render();
  };
  // The board's three-year plan, under this season's objectives
  function planRows(c) {
    const B = FM.Board,
      plan = B.plan(c);
    if (!plan || !plan.aims.length) return '';
    const season = (y) => `${y}/${String((y + 1) % 100).padStart(2, '0')}`;
    return `<div class="h3" style="margin-top:14px">Three-year plan</div><div class="tiny dim">Judged at the end of ${season(plan.to)}</div>${plan.aims
      .map((a) => {
        const r = B.planProgress(a, c);
        return `<div class="row small" style="margin-top:8px;align-items:flex-start"><span>${r.ok ? '✓' : '…'}</span><span class="grow">${esc(B.planText(a))}</span><span class="dim" style="margin-left:6px">${esc(r.status)}</span></div>`;
      })
      .join('')}`;
  }
  function overviewView() {
    const c = club(),
      I = FM.Lore.identity(c.identity, c);
    const staff = Object.values(D.STAFF_ROLES)
      .filter((r) => r.key !== 'scout')
      .map((r) => FM.Staff.get(r.key))
      .filter((st) => !(st.vacant && D.STAFF_ROLES[st.role].optional));
    return `<div class="hero" style="--c1:${U.heroShade(c.colors[0])};--c2:${U.heroShade(c.colors[1])}"><div class="row">${C.crest(c, 64)}<div class="grow"><div class="h1">${esc(c.name)}</div><div class="small" style="opacity:.85;margin-top:4px">${c.nick ? `“${esc(c.nick)}” · ` : ''}${esc(c.stadium.name)} · ${c.stadium.cap.toLocaleString()}</div><div style="margin-top:8px"><span class="pill" style="background:rgba(0,0,0,.3);color:#fff;border:0">${UI.ico(I.icon)} ${esc(I.label)}</span> <span class="pill" style="background:rgba(0,0,0,.3);color:#fff;border:0">Rep ${U.repText(c.rep)}</span> ${UI.kindPill ? UI.kindPill(c) : ''}</div></div></div></div>
      <div class="card"><div class="h3">Club culture</div><div class="row small" style="margin-top:6px;gap:6px"><span>${UI.ico(I.icon)}</span><b>${esc(I.label)}</b></div><div class="small muted" style="margin-top:4px;line-height:1.5">${esc(FM.Cups.regional(I.fans, c.nat))}</div>
        ${c.policy ? `<div class="phrase"><span>${UI.ico('columns')}</span><span>${c.policy.military ? "The army's club: its squad is conscripts on national service, on loan from their own clubs" : `A <b>${esc(c.policy.label)}</b> club: it signs only players of ${esc(c.policy.label)} heritage, like Athletic Club`}</span></div>` : ''}
        ${c.rival ? `<div class="phrase"><span>${UI.ico('swords')}</span><span>The <b>${esc(c.derby)}</b> vs ${esc(CL(c.rival).name)}</span></div>` : ''}
        <div class="row small" style="margin-top:10px"><span style="width:90px" class="dim">Fan mood</span><div class="grow">${C.bar(c.fanMood, C.moodColor(c.fanMood))}</div></div>
        <div class="row small" style="margin-top:8px"><span style="width:90px" class="dim">Board</span><div class="grow">${C.bar(c.boardConf, C.moodColor(c.boardConf))}</div></div></div>
      ${UI.boardroomCard()}
      ${rivalsCard(c.id)}
      ${UI.clubSeasonsCard(c.id)}
      <button class="btn sm block" style="margin-bottom:10px" data-act="footballWorld">Your football world</button>
      <div class="card"><div class="h3">Board objectives</div>${FM.Season.objectives(c)
        .map(
          (o) =>
            `<div class="row small" style="margin-top:8px;align-items:flex-start"><span>${o.ok ? '✓' : o.minOk ? '●' : '…'}</span><span class="grow">${esc(o.text)}${o.minText ? `<div class="tiny dim">At the very least: ${esc(o.minText)}</div>` : ''}</span><span class="pill ${o.weight === 'critical' ? 'bad' : o.weight === 'bonus' ? '' : 'warn'}">${esc(FM.Board.WEIGHT[o.weight || 'important'].label)}</span><span class="dim" style="margin-left:6px">${esc(o.status)}</span></div>`,
        )
        .join('')}${planRows(c)}</div>
      ${UI.honoursCard(c, 'No trophies in this save — yet.')}
      ${UI.loreCard ? UI.loreCard(c) : ''}
      ${UI.clubRecordsCard(c)}
      ${UI.worldRecordsCard()}
      ${UI.stadiumCard(c)}
      <div class="card"><div class="h3">Backroom staff</div>${staff.map((st) => `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line)"><span>${C.flag(st.nat)}</span><div class="grow"><b>${esc(st.fn + ' ' + st.ln)}</b><div class="dim tiny">${esc(st.role)}</div></div><span class="pill">${esc(st.personality)}</span></div>`).join('')}</div>`;
  }
  function facilitiesView() {
    const c = club(),
      F = FM.Season.FAC;
    return (
      `${c.building ? `<div class="warnline">Building: ${esc(c.building.k === 'move' ? c.building.name : F[c.building.k].name)} — ${c.building.weeks} week(s) left</div>` : ''}<div class="card">${UI.groundArt(c)}</div><div class="card flat list" style="padding:0 14px">` +
      Object.entries(F)
        .map(([k, f]) => {
          const lvl = c.facilities[k],
            cost = FM.Season.facCost(k, lvl);
          return `<div class="fac"><div class="ico">${UI.ico(f.icon)}</div><div class="grow"><div class="b">${esc(f.name)}</div><div class="tiny dim">${f.effect}${k === 'training' ? ` · takes a player to about ${FM.Season.devCap(c)}` : ''}</div><div class="lvl">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= lvl ? 'on' : ''}"></i>`).join('')}</div></div>${lvl >= 5 ? '<span class="pill good">MAX</span>' : `<button class="btn sm" data-act="upgrade" data-k="${k}" ${c.building || c.balance < cost ? 'disabled' : ''}>${U.money(cost)}<br><span class="tiny dim">${FM.Season.facWeeks(k, lvl)}w</span></button>`}</div>`;
        })
        .join('') +
      '</div>'
    );
  }
  UI.acts.upgrade = (d) => {
    if (FM.Season.upgrade(d.k)) {
      UI.toast('Construction started');
      UI.save();
      UI.render();
    }
  };
  function financesView() {
    const c = club(),
      s = S(),
      sq = W.squad(c.id);
    const L = c.ledger.slice(-16);
    const mx = Math.max(1, ...L.map((l) => Math.max(l.inc, l.exp)));
    const net = s.seasonLog.net[c.id] || 0;
    return `<div class="kpis"><div class="kpi"><div class="v">${U.money(c.balance)}</div><div class="l">Balance</div></div><div class="kpi"><div class="v">${U.money(c.budget)}</div><div class="l">Transfer budget</div></div><div class="kpi"><div class="v">${U.money(U.sum(sq, (p) => p.wage))}</div><div class="l">Wages / wk</div></div></div>
      <div class="card"><div class="row"><div class="h3 grow">Weekly cash flow</div><span class="tiny"><span style="color:var(--good)">■</span> income <span style="color:var(--bad)">■</span> wages</span></div>
        <div class="row" style="align-items:flex-end;height:${L.length ? 110 : 24}px;gap:4px;margin-top:10px">${L.length ? L.map((l) => `<div class="grow row" style="align-items:flex-end;gap:1px;height:100%"><div class="grow" style="height:${(l.inc / mx) * 100}%;background:var(--good);border-radius:3px 3px 0 0"></div><div class="grow" style="height:${(l.exp / mx) * 100}%;background:var(--bad);border-radius:3px 3px 0 0;opacity:.8"></div></div>`).join('') : '<div class="dim small">Play a matchday to see cash flow.</div>'}</div>
        <div class="small dim" style="margin-top:8px">Home games bring gate receipts — bigger stadium, happier fans, more money.</div></div>
      ${UI.incomeCard(c)}
      ${spendCard(c, s, sq)}
      ${UI.paymentsCard(c)}
      <div class="card"><div class="row"><div class="h3 grow">Transfer activity this season</div><b style="color:${net >= 0 ? 'var(--good)' : 'var(--bad)'}">${net >= 0 ? '+' : ''}${U.money(net)}</b></div>
        ${
          s.seasonLog.transfers
            .filter((t) => W.isUser(t.to) || W.isUser(t.from))
            .map(
              (t) =>
                `<div class="row small tap" data-act="player" data-id="${t.pid}" style="padding:6px 0;border-top:1px solid var(--line)"><span>${W.isUser(t.to) ? '←' : '→'}</span><span class="grow">${esc(t.name)}${t.loan ? ' <span class="pill">LOAN</span>' : ''}</span>${C.fee(t.fee, W.isUser(t.to) ? 'in' : 'out', t.loan)}</div>`,
            )
            .join('') || '<div class="small dim" style="margin-top:6px">No deals yet.</div>'
        }</div>`;
  }
  // Wages and bonuses this season, by kind, plus the biggest earners
  function spendCard(c, s, sq) {
    const sp = s.seasonLog.spend || {};
    const rows = [
      ['wages', 'Player wages'],
      ['staff', 'Staff wages'],
      ['app', 'Appearance bonuses'],
      ['goal', 'Goal bonuses'],
      ['signing', 'Signing-on fees'],
      ['agent', 'Agent fees'],
      ['interest', 'Interest on debt'],
      ['travel', 'Away travel'],
      ['running', 'Running costs'],
    ];
    const total = U.sum(rows, ([k]) => sp[k] || 0),
      mx = Math.max(1, ...rows.map(([k]) => sp[k] || 0));
    const earners = sq
      .slice()
      .sort((a, b) => b.wage - a.wage)
      .slice(0, 5);
    const bits = (p) =>
      [
        p.deal && p.deal.app ? `${U.money(p.deal.app)}/app` : '',
        p.deal && p.deal.goal ? `${U.money(p.deal.goal)}/goal` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    return `<div class="card"><div class="row"><div class="h3 grow">Wages & bonuses this season</div><b>${U.money(total)}</b></div>
      ${rows.map(([k, l]) => `<div class="row small" style="margin-top:8px"><span style="width:130px" class="dim">${l}</span><div class="grow">${C.bar(((sp[k] || 0) / mx) * 100, k === 'wages' || k === 'staff' ? 'var(--acc2)' : 'var(--warn)')}</div><b style="width:72px;text-align:right">${U.money(sp[k] || 0)}</b></div>`).join('')}
      <div class="small b dim" style="margin:14px 0 4px">TOP EARNERS</div>
      ${earners.map((p) => `<div class="row small tap" style="padding:5px 0" data-act="player" data-id="${p.id}"><span class="grow ellip">${esc(W.name(p))}${bits(p) ? ` <span class="tiny dim">${bits(p)}</span>` : ''}</span><b>${U.money(p.wage)}/wk</b></div>`).join('')}
      <div class="tiny dim" style="margin-top:8px">Bonuses and fees come from contract clauses you agree in negotiations.</div></div>`;
  }
  function hofView() {
    const s = S(),
      c = club();
    const { withClub, all } = FM.Records.allTime(c.id);
    const sec = (title, arr, val, sub) =>
      `<div class="sec"><div class="h3">${title}</div></div><div class="card flat" style="padding:2px 14px">${
        arr.length
          ? arr
              .slice(0, 5)
              .map(
                (x, i) =>
                  `<div class="legend-row ${x.id && s.players[x.id] ? 'tap' : ''}" ${x.id && s.players[x.id] ? `data-act="player" data-id="${x.id}"` : ''}><div class="rank">${i + 1}</div><div class="grow"><div class="b">${C.flag(x.nat)} ${esc(x.name)} ${x.active ? '<span class="pill acc">Active</span>' : ''}</div><div class="tiny dim">${esc(sub(x))}</div></div><div class="era">${val(x)}</div></div>`,
              )
              .join('')
          : '<div class="empty">Your save will write this chapter.</div>'
      }</div>`;
    return `${sec(
      'Top scorers',
      all.filter((x) => x.goals).sort((a, b) => b.goals - a.goals),
      (x) => x.goals,
      (x) => `${x.pos} · ${x.apps} apps${x.era ? ' · ' + x.era : ''}`,
    )}
      ${sec(
        'Most appearances',
        all.slice().sort((a, b) => b.apps - a.apps),
        (x) => x.apps,
        () => '',
      )}
      ${sec(
        'Academy graduates',
        withClub.filter((x) => x.youth === c.id).sort((a, b) => b.apps - a.apps),
        (x) => x.apps,
        (x) => `${x.pos} · ${U.plural(x.goals, 'goal')}${x.became ? ' · ' + x.became : ''}`,
      )}
      ${sec(
        'Cult heroes',
        withClub.filter((x) => x.cult > 0).sort((a, b) => b.cult - a.cult),
        (x) => UI.ico('star') + x.cult,
        (x) => `${x.derbyGoals} derby goals · ${x.apps} apps`,
      )}
      <div class="sec"><div class="h3">Biggest sales</div></div><div class="card flat" style="padding:2px 14px">${(c.bestSales || []).length ? c.bestSales.map((b, i) => `<div class="legend-row ${P(b.pid) ? 'tap' : ''}" ${P(b.pid) ? `data-act="player" data-id="${b.pid}"` : ''}><div class="rank">${i + 1}</div><div class="grow"><div class="b">${esc(b.name)}</div><div class="tiny dim">to ${esc(CL(b.to).name)} · ${b.year}</div></div><div class="era" style="color:var(--bad)">${U.money(b.fee)}</div></div>`).join('') : '<div class="empty">No big sales yet.</div>'}</div>`;
  }
  function archiveView() {
    const s = S();
    if (!s.archive.length)
      return `<div class="empty">The Football Archive<br><br>Every season you play is recorded here — champions, Golden Boots, upsets, record transfers. Fifty seasons from now, scroll back through your alternate football history.<br><br>Finish your first season to write the first entry.</div>`;
    return s.archive
      .slice()
      .reverse()
      .map(
        (
          e,
        ) => `<div class="card"><div class="row"><div class="era grow">${esc(e.label)}</div>${e.user ? `<span class="pill ${e.user.trophies.length ? 'acc' : ''}">You: ${U.ordinal(e.user.pos)} with ${esc(CL(e.user.club).name)}</span>` : ''}</div>
      ${Object.entries(e.comps)
        .filter(([, x]) => W.homeLeague(x))
        .map(
          ([
            cid,
            x,
          ]) => `<div style="margin-top:10px"><div class="small b dim tap" style="text-transform:uppercase;letter-spacing:.6px;min-height:28px" data-act="histComp" data-y="${e.year}" data-id="${esc(cid)}">${esc(x.name)} ›</div>
        <div class="row small" style="margin-top:4px">${C.crest(CL(x.champion), 18)} <b class="grow">${esc(CL(x.champion).name)}</b><span class="dim">runner-up ${esc(CL(x.runnerUp).name)}</span></div>
        ${x.topScorer ? `<div class="small" style="margin-top:3px">${esc(x.topScorer.name)} — ${U.plural(x.topScorer.goals, 'goal')}</div>` : ''}
        ${x.poty ? `<div class="small" style="margin-top:3px">Player of the Season: ${esc(x.poty.name)} (${x.poty.avg})</div>` : ''}
        ${x.playoffWinner ? `<div class="small" style="margin-top:3px">Playoff winners: ${esc(CL(x.playoffWinner).name)}</div>` : ''}</div>`,
        )
        .join('')}
      ${
        Object.values(e.comps).some((x) => !W.homeLeague(x))
          ? `<div style="margin-top:10px"><div class="small b dim" style="text-transform:uppercase;letter-spacing:.6px">Around the world</div>${Object.values(
              e.comps,
            )
              .filter((x) => !W.homeLeague(x))
              .map(
                (x) =>
                  `<div class="row small tap" style="margin-top:4px;min-height:32px" data-act="histComp" data-y="${e.year}" data-id="${esc(Object.keys(e.comps).find((k) => e.comps[k] === x))}">${C.flag(x.nat)} <span class="dim grow" style="min-width:0">${esc(x.name)}</span>${C.crest(CL(x.champion), 16)} <b>${esc(CL(x.champion).name)}</b></div>`,
              )
              .join('')}</div>`
          : ''
      }
      ${UI.regionalSeason(e, false)}
      ${
        e.cups && Object.keys(e.cups).length
          ? `<div style="margin-top:10px"><div class="small b dim" style="text-transform:uppercase;letter-spacing:.6px">Cups</div>${Object.values(
              e.cups,
            )
              .map(
                (x) =>
                  `<div class="row small tap" style="margin-top:4px;min-height:32px" data-act="histComp" data-y="${e.year}" data-id="${esc(Object.keys(e.cups).find((k) => e.cups[k] === x))}"><span class="dim">${esc(x.name)} ›</span><span class="grow"></span>${C.crest(CL(x.winner), 16)} <b>${esc(CL(x.winner).name)}</b></div>`,
              )
              .join('')}</div>`
          : ''
      }
      ${e.intl && e.intl.length ? `<div style="margin-top:10px"><div class="small b dim" style="text-transform:uppercase;letter-spacing:.6px">International</div>${e.intl.map((x) => `<div class="small ${(e.tourns || []).some((t) => t.id === x.id) ? 'tap' : ''}" style="margin-top:4px" ${(e.tourns || []).some((t) => t.id === x.id) ? `data-act="histComp" data-y="${e.year}" data-id="${esc(x.id)}"` : ''}>${esc(x.name)}${(e.tourns || []).some((t) => t.id === x.id) ? ' ›' : ''}: <b>${C.flag(FM.S.nteams[x.winner].code)} ${esc(FM.S.nteams[x.winner].name)}</b> <span class="dim">${esc(x.final)} v ${esc(FM.S.nteams[x.runnerUp].name)}</span></div>`).join('')}</div>` : ''}
      <div class="small" style="margin-top:10px">▲ ${e.promoted.map((id) => esc(CL(id).name)).join(', ')} &nbsp; ▼ ${e.relegated.map((id) => esc(CL(id).name)).join(', ')}</div>
      ${e.upsets.length ? `<div class="small" style="margin-top:6px">Upset of the season: ${esc(CL(e.upsets[0].w).name)} ${e.upsets[0].score.split('–').sort().reverse().join('–')} ${esc(CL(e.upsets[0].l).name)}</div>` : ''}
      ${e.transfers.length ? `<div class="small" style="margin-top:6px">Record deal: ${esc(e.transfers[0].name)} to ${esc(CL(e.transfers[0].to).name)} for ${U.money(e.transfers[0].fee)}</div>` : ''}</div>`,
      )
      .join('');
  }
  // Pre-match team talks: how they landed, and which talk works best for you
  function teamTalkCard(u) {
    const t = u.teamTalks;
    if (!t || !t.n) return '';
    const kinds = Object.entries(t.kinds)
      .map(([k, v]) => [k, v, v.good / v.n])
      .sort((a, b) => b[2] - a[2] || b[1].n - a[1].n);
    const best = kinds.find(([, v]) => v.n >= 3);
    return `<div class="card"><div class="row"><div class="h3 grow">Team talks</div><span class="small dim">${t.n} before kick-off</span></div>
      <div class="row small" style="margin-top:10px;gap:14px;flex-wrap:wrap"><span><b>${t.fired}</b> fired up</span><span><b>${t.ok}</b> got through</span><span><b>${t.mixed}</b> mixed</span><span><b>${t.flat}</b> didn't land</span></div>
      <div class="small dim" style="margin-top:8px;line-height:1.5">${kinds.map(([k, v]) => `${esc(FM.Matchday.TALKS[k].label)} ${v.good}/${v.n}`).join(' · ')}${best ? `<br>Your best: <b>${esc(FM.Matchday.TALKS[best[0]].label)}</b> lands ${Math.round(best[2] * 100)}% of the time.` : ''}</div></div>`;
  }
  function managerView() {
    const s = S(),
      u = s.user,
      st = u.stats;
    const tags = [];
    if (st.youthDebuts >= 3) tags.push([UI.ico('sprout'), 'Youth Developer']);
    if (st.giantKills >= 2) tags.push([UI.ico('dagger'), 'Giant Killer']);
    if (st.promotions >= 1) tags.push([UI.ico('trendUp'), 'Promotion Specialist']);
    if (st.trophies >= 2) tags.push([UI.ico('trophy'), 'Serial Winner']);
    if (u.tactic.buildup === 'Possession' && st.w > st.l && st.games >= 10)
      tags.push([UI.ico('brain'), 'Tactical Innovator']);
    if (st.sold >= 3) tags.push([UI.ico('briefcase'), 'Wheeler-Dealer']);
    return `<div class="card"><div class="row" style="gap:12px">${C.avatar(u, 52)}<div class="grow"><div class="h2">${u.nat ? C.flag(u.nat) + ' ' : ''}${esc(u.name)}</div><div class="small dim">${esc(u.badges)} licence · ${club() ? `Manager of ${esc(club().name)}` : 'Out of work'}</div></div></div>
      <div class="row small" style="margin-top:12px"><span style="width:90px" class="dim">Reputation</span><div class="grow">${C.stars(U.repStars(u.rep))}</div></div>
      <div style="margin-top:12px">${tags.length ? tags.map(([i, t]) => `<span class="trait">${i} ${t}</span>`).join('') : '<span class="small dim">Your managerial identity will emerge from how you manage — youth, giant-killing, promotions, tactics.</span>'}</div></div>
      ${teamTalkCard(u)}
      ${UI.careerExtras()}
      ${UI.styleCard()}
      <div class="kpis"><div class="kpi"><div class="v">${st.games}</div><div class="l">Games</div></div><div class="kpi"><div class="v">${st.games ? Math.round((st.w / st.games) * 100) : 0}%</div><div class="l">Win rate</div></div><div class="kpi"><div class="v">${st.trophies}</div><div class="l">Trophies</div></div></div>
      <div class="card flat small"><div class="row"><span class="grow dim">W / D / L</span><b>${st.w} / ${st.d} / ${st.l}</b></div><div class="row" style="margin-top:6px"><span class="grow dim">Youth debuts</span><b>${st.youthDebuts}</b></div><div class="row" style="margin-top:6px"><span class="grow dim">Giant-killings</span><b>${st.giantKills}</b></div><div class="row" style="margin-top:6px"><span class="grow dim">Signings / sales</span><b>${st.bought} / ${st.sold}</b></div></div>
      <div class="sec"><div class="h3">Career</div></div><div class="card flat">${
        u.history.filter((h) => h.year).length
          ? u.history
              .filter((h) => h.year)
              .slice()
              .reverse()
              .map(
                (h) =>
                  `<div class="row small" style="padding:6px 0">${C.crest(CL(h.club), 20)}<span class="grow">${h.year} · ${esc(h.comp)}</span><b>${U.ordinal(h.pos)}</b>${h.trophies.length ? '' : ''}${h.promoted ? ' ▲' : ''}${h.relegated ? ' ▼' : ''}</div>`,
              )
              .join('')
          : '<div class="small dim">First season in progress.</div>'
      }</div>
      ${W.employed() ? `<div class="card flat"><div class="row"><div class="grow"><div class="b">Resign</div><div class="tiny dim">Leave ${esc(club().name)} and look for another job. The club appoints a successor.</div></div><button class="btn sm danger" data-act="resign">Resign</button></div></div>` : ''}`;
  }
  UI.acts.resign = () => {
    const c = club();
    if (!c) return;
    UI.sheet(
      `<div class="small" style="line-height:1.5">Resign as manager of <b>${esc(c.name)}</b>? Your squad, plans and promises stay with the club, and you will be out of work until you accept another offer.</div>
      <div class="row" style="gap:8px;margin-top:14px"><button class="btn grow" data-act="closeSheet">Stay</button><button class="btn grow danger" data-act="resignDo">Resign</button></div>`,
      { title: 'Resign?' },
    );
  };
  UI.acts.resignDo = () => {
    if (!W.employed()) return UI.closeAllSheets();
    const name = club().name;
    W.goUnemployed('resigned');
    UI.closeAllSheets();
    UI.toast(`You have resigned from ${name}.`);
    UI.tab = 'home';
    UI.save();
    UI.render();
  };
  // Honours of a club: national, continental and world trophies first; county cups and state championships are a
  // category of their own beneath them
  UI.honoursCard = function (c, none) {
    const entries = Object.entries(c.titles || {}).filter(([k]) => S().comps[k]),
      main = entries.filter(([k]) => S().comps[k].type !== 'regional'),
      reg = entries.filter(([k]) => S().comps[k].type === 'regional');
    const line = ([k, n], icon) =>
      `<div class="row small" style="margin-top:6px">${icon} <span class="grow">${esc(S().comps[k].name)}</span><b>${n}</b></div>`;
    // (the trophies of competitions that are over: the Royal League, the Cup Winners' Cup ...)
    const gone = Object.entries(c.pastTitles || {}).filter(([k]) => (D.PAST_GEN || []).some((g) => g.id === k));
    const goneHtml = gone.length
      ? `<div class="small b dim" style="margin-top:12px;text-transform:uppercase;letter-spacing:.6px">Competitions that are over</div>${gone
          .map(
            ([k, n]) =>
              `<div class="row small" style="margin-top:6px">${UI.ico('medal')} <span class="grow">${esc(D.PAST_GEN.find((g) => g.id === k).name)}</span><b>${n}</b></div>`,
          )
          .join('')}`
      : '';
    if (!entries.length && gone.length) return `<div class="card"><div class="h3">Honours</div>${goneHtml}</div>`;
    if (!entries.length && none)
      return `<div class="card"><div class="h3">Honours</div><div class="small dim" style="margin-top:6px">${none}</div></div>`;
    if (!entries.length) return '';
    return `<div class="card"><div class="h3">Honours</div>${main.map((e) => line(e, UI.ico('trophy'))).join('') || (none ? `<div class="small dim" style="margin-top:6px">${none}</div>` : '')}${
      reg.length
        ? `<div class="small b dim" style="margin-top:12px;text-transform:uppercase;letter-spacing:.6px">Regional</div>${reg.map((e) => line(e, UI.ico('medal'))).join('')}`
        : ''
    }${goneHtml}</div>`;
  };
  // A season's county cups and state championships, tucked away under one heading (the winners of every area; yours first)
  UI.regionalSeason = function (e, card) {
    const list = Object.entries(e.regional || {});
    if (!list.length) return '';
    const mine = (x) => FM.W.isUser(x.winner) || FM.W.isUser(x.runnerUp);
    const rows = list
      .sort((a, b) => (mine(b[1]) ? 1 : 0) - (mine(a[1]) ? 1 : 0))
      .map(
        ([, x]) =>
          `<div class="row small" style="margin-top:6px"><span class="grow ${mine(x) ? 'b' : 'dim'}">${esc(x.name)}</span>${C.crest(CL(x.winner), 16)} <b>${esc(CL(x.winner).name)}</b></div>`,
      )
      .join('');
    const head = `Regional competitions (${list.length})`;
    return card
      ? `<div class="card flat"><details><summary class="small b dim" style="cursor:pointer">${head}</summary>${rows}</details></div>`
      : `<div style="margin-top:10px"><details><summary class="small b dim" style="cursor:pointer;text-transform:uppercase;letter-spacing:.6px">${head}</summary>${rows}</details></div>`;
  };
  // ---------------- League detail: how much of the world is simulated ----------------
  // Chosen at the start of the save and on the last day of each season, for the next one (the choices wait in S.simNext until the
  // season ends). Your league and the ones just above and below it are Full while you are at the club and cannot be changed; when the
  // club changes league they follow it, and the leagues they leave go back to the tier chosen here.
  const TIER_NAME = { full: 'Full', light: 'Light', minimal: 'Minimal' };
  const detailEditable = () => !!(S().calendar && S().day === S().calendar.length - 1);
  const tierOfLeague = (c) => (S().simNext || {})[c.id] || c.baseSim || (S().simPrefs || {})[c.id] || c.sim;
  UI.simDetailCard = function () {
    const s = S();
    if (!detailEditable() || s.simAsked === s.year) return '';
    return `<div class="card"><div class="h3">Last day of the season</div><div class="small dim" style="margin-top:4px;line-height:1.5">Choose how much of the world is simulated next season: Full, Light or Minimal for each league. Your league and the ones above and below it stay Full. A quicker world means quicker days.</div><div class="row" style="gap:8px;margin-top:10px"><button class="btn sm pri grow" data-act="simDetail">Choose league detail</button><button class="btn sm" data-act="simDetailKeep">Keep as it is</button></div></div>`;
  };
  UI.simDetailSheet = function () {
    const s = S(),
      edit = detailEditable(),
      focus = W.focusLeagues(),
      mine = W.employed() && W.userClub() ? W.userClub().nat : null,
      leagues = W.leagues();
    const byNat = {};
    for (const c of leagues) (byNat[c.nat] = byNat[c.nat] || []).push(c);
    const natName = (n) => (D.NATIONS[n] ? D.NATIONS[n].name : n);
    const nats = Object.keys(byNat).sort((a, b) =>
      a === mine ? -1 : b === mine ? 1 : natName(a).localeCompare(natName(b)),
    );
    const changes = Object.keys(s.simNext || {}).length;
    const seg = (c) => {
      const locked = focus.has(c.id),
        on = locked ? 'full' : tierOfLeague(c);
      return `<div class="seg" style="width:174px">${['full', 'light', 'minimal']
        .map(
          (k) =>
            `<button class="${on === k ? 'on' : ''}" ${locked || !edit ? 'disabled style="opacity:.4"' : ''} data-act="simNextSet" data-id="${esc(c.id)}" data-v="${k}">${TIER_NAME[k]}</button>`,
        )
        .join('')}</div>`;
    };
    const body = nats
      .map((n) => {
        const ls = byNat[n].sort((a, b) => (a.tier || 0) - (b.tier || 0));
        return `<details ${n === mine ? 'open' : ''} style="margin-top:8px"><summary class="small b" style="cursor:pointer">${esc(natName(n))}<span class="dim"> · ${ls.map((c) => TIER_NAME[focus.has(c.id) ? 'full' : tierOfLeague(c)][0]).join(' ')}</span></summary>${ls
          .map(
            (c) =>
              `<div class="row" style="padding:5px 0;gap:8px"><div class="grow small ellip">${esc(c.name)}${focus.has(c.id) ? ' <span class="dim">· always Full</span>' : ''}</div>${seg(c)}</div>`,
          )
          .join('')}</details>`;
      })
      .join('');
    const help = edit
      ? 'Choose how much of the world is simulated next season. Your league and the ones above and below it are Full while you are at the club, and the leagues you leave go back to what you choose here.'
      : 'You can change these on the last day of the season, for the next one. Until then they are as they are.';
    UI.sheet(
      `<div class="tiny dim" style="line-height:1.5">${help} <b>Full</b>: every match in the engine, with finances, transfers and cups. <b>Light</b>: a fast statistical model with honest player numbers. <b>Minimal</b>: scores only, with squads kept for scouting and the market. The more that is Full or Light, the slower the days.</div>${edit ? '<div class="row" style="gap:8px;margin-top:10px"><button class="btn sm grow" data-act="simNextAll" data-v="minimal">Everything else Minimal</button><button class="btn sm grow" data-act="simNextAll" data-v="light">Everything else Light</button></div>' : ''}<div class="tiny dim" id="sim-changes" style="margin-top:8px">${changes ? U.plural(changes, 'change') + ' for next season' : 'No changes yet'}</div>${body}${edit ? '<button class="btn pri block" style="margin-top:14px" data-act="simNextDone">Done</button>' : ''}`,
      { title: 'League detail', full: true },
    );
  };
  UI.acts.simDetail = () => UI.simDetailSheet();
  UI.acts.simDetailKeep = () => {
    const s = S();
    s.simAsked = s.year;
    UI.save();
    UI.render();
  };
  const noteChanges = () => {
    const el = document.getElementById('sim-changes'),
      n = Object.keys(S().simNext || {}).length;
    if (el) el.textContent = n ? `${U.plural(n, 'change')} for next season` : 'No changes yet';
  };
  UI.acts.simNextSet = (d, el) => {
    if (!detailEditable()) return;
    const s = S(),
      c = s.comps[d.id];
    if (!c || W.focusLeagues().has(c.id) || !TIER_NAME[d.v]) return;
    const base = c.baseSim || (s.simPrefs || {})[c.id] || c.sim;
    s.simNext = s.simNext || {};
    if (d.v === base) delete s.simNext[c.id];
    else s.simNext[c.id] = d.v;
    if (!Object.keys(s.simNext).length) delete s.simNext;
    if (el && el.parentElement)
      el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el));
    noteChanges();
    UI.save();
  };
  UI.acts.simNextAll = (d) => {
    if (!detailEditable() || !TIER_NAME[d.v]) return;
    const s = S(),
      focus = W.focusLeagues();
    s.simNext = {};
    for (const c of W.leagues()) {
      const base = c.baseSim || (s.simPrefs || {})[c.id] || c.sim;
      if (!focus.has(c.id) && d.v !== base) s.simNext[c.id] = d.v;
    }
    if (!Object.keys(s.simNext).length) delete s.simNext;
    UI.save();
    UI.simDetailSheet();
  };
  UI.acts.simNextDone = () => {
    const s = S();
    s.simAsked = s.year;
    UI.save();
    UI.closeAllSheets();
    UI.toast(s.simNext ? 'League detail saved for next season' : 'League detail kept as it is', 2500);
    UI.render();
  };
  function settingsView() {
    const s = S();
    return `<div class="card"><div class="row"><div class="grow"><div class="h3">Theme</div><div class="small dim">Dark or light UI</div></div><div class="seg" style="width:160px"><button class="${s.settings.theme === 'dark' ? 'on' : ''}" data-act="theme" data-v="dark">Dark</button><button class="${s.settings.theme === 'light' ? 'on' : ''}" data-act="theme" data-v="light">Light</button></div></div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Club colours</div><div class="small dim">Use your club's colours as the app's accent (buttons, highlights); off keeps the standard accent</div></div><div class="seg" style="width:120px"><button class="${!s.settings.noClubAccent ? 'on' : ''}" data-act="setFlag" data-k="noClubAccent" data-v="0">On</button><button class="${s.settings.noClubAccent ? 'on' : ''}" data-act="setFlag" data-k="noClubAccent" data-v="1">Off</button></div></div></div>
      ${FM.MatchView.VISUAL ? `<div class="card"><div class="row"><div class="grow"><div class="h3">Match view</div><div class="small dim">The pitch with moving players, or commentary only: the same match, lighter on the battery</div></div><div class="seg" style="width:150px"><button class="${s.settings.matchView !== 'text' ? 'on' : ''}" data-act="setMatchView" data-v="pitch">Pitch</button><button class="${s.settings.matchView === 'text' ? 'on' : ''}" data-act="setMatchView" data-v="text">Text</button></div></div></div>` : ''}
      <div class="card"><div class="row"><div class="grow"><div class="h3">Default match speed</div><div class="small dim">Highlights only skips the quiet minutes and shows the goals, the big chances, the red cards and the injuries</div></div><div class="seg" style="width:230px">${[1, 2, 4].map((v) => `<button class="${!s.settings.highlights && s.settings.speed === v ? 'on' : ''}" data-act="speedDef" data-v="${v}">${v}×</button>`).join('')}<button class="${s.settings.highlights ? 'on' : ''}" data-act="speedDef" data-v="hl">Highlights</button></div></div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Season preview popup</div><div class="small dim">Show it automatically in pre-season (it's always on the Home screen)</div></div><div class="seg" style="width:120px"><button class="${!s.settings.skipPreview ? 'on' : ''}" data-act="setFlag" data-k="skipPreview" data-v="0">On</button><button class="${s.settings.skipPreview ? 'on' : ''}" data-act="setFlag" data-k="skipPreview" data-v="1">Off</button></div></div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Confirm before skipping</div><div class="small dim">Ask first before Next match skips through the days (the sheet always asks)</div></div><div class="seg" style="width:120px"><button class="${s.settings.confirmSim ? 'on' : ''}" data-act="setFlag" data-k="confirmSim" data-v="1">On</button><button class="${!s.settings.confirmSim ? 'on' : ''}" data-act="setFlag" data-k="confirmSim" data-v="0">Off</button></div></div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Haptics</div><div class="small dim">A light tap on every button (phones that support it)</div></div><div class="seg" style="width:120px"><button class="${!s.settings.noHaptics ? 'on' : ''}" data-act="setFlag" data-k="noHaptics" data-v="0">On</button><button class="${s.settings.noHaptics ? 'on' : ''}" data-act="setFlag" data-k="noHaptics" data-v="1">Off</button></div></div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Matchday digest</div><div class="small dim">A round-up card in the feed after every league matchday</div></div><div class="seg" style="width:120px"><button class="${!s.settings.noDigest ? 'on' : ''}" data-act="setFlag" data-k="noDigest" data-v="0">On</button><button class="${s.settings.noDigest ? 'on' : ''}" data-act="setFlag" data-k="noDigest" data-v="1">Off</button></div></div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Currency</div><div class="small dim">Pounds unless you choose another (Auto uses your club's country's currency); prices are converted at fixed rates (the game keeps its money in dollars)</div></div></div><select data-input="currency" style="width:100%;margin-top:8px"><option value="auto" ${s.settings.currency === 'auto' ? 'selected' : ''}>Auto: the club's own currency</option>${Object.entries(
        U.CURRENCIES,
      )
        .map(
          ([k, c]) =>
            `<option value="${k}" ${(s.settings.currency || 'GBP') === k ? 'selected' : ''}>${esc(c.name)} (${esc(c.sym.trim())})</option>`,
        )
        .join('')}</select></div>
      <div class="card"><div class="h3">World rules</div><div class="small muted" style="margin-top:6px;line-height:1.6">Points for a win: <b>${s.rules.win}</b> · Subs: <b>${s.rules.subs}</b> · Foreign players in squad: <b>${W.foreignLimitText()}</b><br>${UI.ownRules()}Rules may change as the football world evolves.</div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">League detail</div><div class="small dim" style="margin-top:4px;line-height:1.5">How much of the world is simulated: Full, Light or Minimal for each league. Your league and the ones above and below it are always Full. Changed on the last day of the season, for the next one${s.simNext ? ` (${U.plural(Object.keys(s.simNext).length, 'change')} waiting)` : ''}.</div></div></div><button class="btn sm block" style="margin-top:10px" data-act="simDetail">${detailEditable() ? 'Choose league detail' : 'See league detail'}</button></div>
      ${UI.textSizeCard()}
      ${UI.installCard()}
      <div class="card"><div class="row"><div class="grow"><div class="h3">Save slot ${UI.slot}</div><div class="small dim">Autosaves after every matchday and whenever you leave the app · ${esc(FM.Save.backend())}</div></div><button class="btn sm" data-act="saveNow">Save now</button></div>
        ${timedSave ? `<div class="tiny dim" style="margin-top:8px;line-height:1.5">Last timed save: ${esc(UI.saveTiming(timedSave))}.</div>` : ''}
        <div class="row" style="gap:8px;margin-top:12px"><button class="btn sm grow" data-act="exportSave">▲ Export backup</button><button class="btn sm grow" data-act="importSave">▼ Import backup</button></div>
        <div class="tiny dim" style="margin-top:8px;line-height:1.5">${backupLine(s)} A backup is one compressed .touchline file. Keep it somewhere safe, or move your career to another device.</div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Edit the world</div><div class="small dim" style="margin-top:4px;line-height:1.5">Fix a name, a rating or a colour in the world you are playing, one at a time or in bulk (players, clubs, prize money, youth ratings). A change takes effect at once, and nothing marks the save. Every player and club sheet has an Edit button too. Switch it off to play without the temptation.</div></div><div class="seg" style="width:120px"><button class="${!s.settings.noLiveEdit ? 'on' : ''}" data-act="setFlag" data-k="noLiveEdit" data-v="0">On</button><button class="${s.settings.noLiveEdit ? 'on' : ''}" data-act="setFlag" data-k="noLiveEdit" data-v="1">Off</button></div></div>
        ${s.settings.noLiveEdit ? '' : '<button class="btn sm block" style="margin-top:10px" data-act="liveEdit">Find a player or a club</button><button class="btn sm block" style="margin-top:8px" data-act="liveBulk">Bulk edit</button>'}</div>
      <div class="card"><div class="h3">Database</div><div class="small dim" style="margin-top:4px;line-height:1.5">Take this world out as a database file: its leagues, clubs, colours, ratings and stadiums, and optionally every player. Anyone can start a career in it from the new-career screen, or edit it first.${s.database ? ` This world came from <b>${esc(s.database.name)}</b>.` : ''}</div>
        <div class="row" style="gap:8px;margin-top:10px"><button class="btn sm grow" data-act="exportDb" data-p="0">Export clubs</button><button class="btn sm grow" data-act="exportDb" data-p="1">Export with players</button></div></div>
      <div class="card"><div class="h3">Help</div><div class="small dim" style="margin-top:4px">Something wrong, or an idea? Tell us — a report carries your game's version and a copy of your save, nothing else.</div>
        <div class="row" style="gap:8px;margin-top:10px"><button class="btn sm grow" data-act="reportProblem">Report a problem</button><button class="btn sm grow" data-act="sendFeedback">Send feedback</button></div>
        <div class="tiny dim" style="margin-top:8px;line-height:1.5">Load timings (ms since the page opened, and since the step before): ${esc(
          FM.perf()
            .map((r) => `${r.mark} ${r.at} (+${r.since})`)
            .join(' · ') || 'none yet',
        )}</div>
        ${UI.helpExtras()}${FM.Dev ? '<button class="btn sm block" style="margin-top:8px" data-act="devPanel">Developer tools</button>' : ''}</div>
      <button class="btn block" data-act="toTitle" style="margin-bottom:10px">Main menu</button>
      <div class="tiny dim center" style="margin-top:14px;line-height:1.6">TOUCHLINE prototype · one-time purchase · no energy · no packs · no pay-to-win</div>`;
  }
  UI.acts.currency = (d, el) => {
    S().settings.currency = (el && el.value) || d.v;
    UI.save();
    UI.render();
  };
  UI.acts.theme = (d) => {
    S().settings.theme = d.v;
    try {
      localStorage.setItem('touchline.theme', d.v);
    } catch (e) {}
    UI.applyTheme();
    UI.save();
    UI.render();
  };
  UI.acts.setFlag = (d) => {
    S().settings[d.k] = d.v === '1';
    if (d.k === 'noClubAccent') UI.applyClubTheme();
    UI.save();
    UI.render();
  };
  UI.acts.setMatchView = (d) => {
    S().settings.matchView = d.v === 'text' ? 'text' : 'pitch';
    UI.save();
    UI.render();
  };
  UI.acts.speedDef = (d) => {
    S().settings.highlights = d.v === 'hl';
    if (d.v !== 'hl') S().settings.speed = +d.v;
    UI.save();
    UI.render();
  };
  // "Save now" packs afresh and says how long it took, so a player (or a bug report) has a real figure for their phone
  const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;
  UI.saveTiming = (t) =>
    `${secs(t.pack + t.store)} (packing ${secs(t.pack)}, storing ${secs(t.store)}) for ${Math.max(1, Math.round(t.size / 1e6))} MB`;
  let timedSave = null;
  UI.acts.saveNow = () => {
    if (UI.simBusy) return UI.toast('The days are still being played: try again in a moment');
    UI.toast('Saving…', 60000);
    // (a moment for the message to show: packing holds the screen)
    setTimeout(async () => {
      try {
        await FM.Save.write(UI.slot, FM.S);
        timedSave = FM.Save.last;
        UI.toast(`Saved in ${UI.saveTiming(timedSave)}`, 8000);
        UI.render();
      } catch (e) {
        console.warn('save failed', e);
        UI.toast(`Could not save: ${(e && e.message) || 'storage full?'}`, 8000);
      }
    }, 60);
  };
  const backupLine = (s) => {
    const b = s.settings.lastBackup;
    if (!b) return '<b>No backup yet.</b>';
    const d = new Date(b.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    return `<b>Last backup: ${esc(d)}</b> (season ${b.year}/${String((b.year + 1) % 100).padStart(2, '0')}).`;
  };
  // Once a season, at the review: nudge towards a backup if there isn't one from the season just finished
  // (the review opens after the new season has started, so "this season" is S().year - 1)
  UI.backupDue = () => {
    const b = S().settings.lastBackup;
    return !b || b.year < S().year - 1;
  };
})();
