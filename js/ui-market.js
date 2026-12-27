// Transfer market depth in the interface: the deadline countdown, desk decisions, counter-bids, trials, recalling
// loanees, structured fees in negotiations, payments in the finances and squad registration.
(function () {
  const FM = window.FM,
    UI = FM.UI,
    U = FM.U,
    W = FM.W,
    M = FM.Market,
    C = UI.C;
  const S = () => FM.S;
  const P = (id) => FM.S.players[id];
  const esc = U.esc;

  // "Window open · 3 days left" / "Deadline day"
  UI.windowLabel = (short) => {
    const w = M.windowInfo();
    if (short) return w.daysLeft === 1 ? 'Deadline day' : `Window · ${U.plural(w.daysLeft, 'day')} left`;
    return w.open ? `Window open · ${w.text}` : `Window closed · ${w.text}`;
  };

  // ======================= The Transfers tab =======================
  // One place for the market: the window, offers waiting for your answer, your transfer list, loans, payments to come, your
  // deals this season and the biggest deals elsewhere, with a way into search and the shortlist (free agents and the Transfer Centre are the tabs above)
  UI.screens.transfers = function () {
    const s = S(),
      c = W.userClub(),
      win = FM.Season.windowOpen();
    const CL = (id) => FM.clubOf(id);
    const head = `<div class="card flat row" style="padding:10px 14px"><span style="font-size:20px"><span style="color:var(--${win ? 'good' : 'bad'})">●</span></span><div class="grow"><div class="b small">Transfer window ${win ? 'OPEN' : 'closed'}</div><div class="tiny dim">${win ? `${UI.windowLabel()}.` : `${M.windowInfo().text}. Until then only free agents can sign.`}</div></div><div class="col" style="align-items:flex-end"><div class="tiny dim">Budget</div><b>${U.money(c.budget)}</b></div></div>`;
    const links = `<div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px">${[
      ['search', 'Search players'],
      ['shortlist', 'Shortlist'],
      ...(c &&
      (s.comps[c.comp].rules.mls || s.comps[c.comp].rules.uni) &&
      (FM.Draft.current() || (s.draftLog || []).length)
        ? [['draft', FM.Draft.isUni(c.comp) ? 'Graduates' : 'Draft']]
        : []),
    ]
      .map(([v, l]) => `<button class="btn sm grow" data-act="trGo" data-v="${v}">${l}</button>`)
      .join('')}</div>`;
    // offers for your players
    const bids = s.news.filter((n) => n.type === 'bid' && n.data && n.data.status === 'open');
    const offers = bids.length
      ? `<div class="sec"><div class="h3">Offers for your players</div><span class="dim small">${bids.length}</span></div>${bids
          .map(
            (n) =>
              `<div class="card"><div class="b">${esc(n.title)}</div><div class="small dim" style="margin-top:4px">${esc(n.body)}</div>${UI.bidButtons(n)}</div>`,
          )
          .join('')}`
      : `<div class="card flat small dim">No offers waiting. List a player (Squad → his profile → Transfer list) to invite bids.</div>`;
    // your transfer list and loan list: always shown, so you can see who is on them and offer them around
    const listCard = (title, players, act, empty) =>
      `<div class="sec"><div class="h3">${title}</div><span class="dim small">${players.length}</span></div><div class="card flat" style="padding:2px 12px">${
        players.length
          ? players
              .map(
                (p) =>
                  `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line);gap:8px"><div class="grow tap" data-act="player" data-id="${p.id}" style="min-width:0"><div class="b ellip">${C.flags(p)} ${esc(W.name(p))}</div><div class="tiny dim">${C.pos(p)} ${W.age(p)} · ${C.starText(p.ca, p.pos)} · ${U.money(p.value)}</div></div><button class="btn sm pri" data-act="${act}" data-id="${p.id}">Offer</button></div>`,
              )
              .join('')
          : `<div class="small dim" style="padding:10px 0">${empty}</div>`
      }</div>`;
    const sqd = W.squad(c.id);
    const list =
      listCard(
        'Your transfer list',
        sqd.filter((p) => p.listed && !p.loan),
        'offerClubs',
        'Nobody listed for sale. Open a player and tap Transfer list.',
      ) +
      listCard(
        'Your loan list',
        sqd.filter((p) => p.loanListed && !p.loan),
        'offerLoan',
        'Nobody listed for loan. Open a player and tap Loan list.',
      );
    // loans
    const loansIn = W.squad(c.id).filter((p) => p.loan),
      loansOut = Object.values(s.players).filter((p) => p.loan && p.loan.from === c.id && p.clubId !== c.id);
    const loanRow = (p, out) =>
      `<div class="row small tap" style="padding:7px 0;border-top:1px solid var(--line)" data-act="player" data-id="${p.id}"><span class="grow ellip">${C.flags(p)} ${esc(W.name(p))}</span><span class="tiny dim">${out ? `at ${esc(CL(p.clubId).name)}` : `from ${esc(CL(p.loan.from).name)}`} · ${p.season.apps} apps</span></div>`;
    const loans =
      loansIn.length || loansOut.length
        ? `<div class="sec"><div class="h3">Loans</div></div><div class="card flat" style="padding:2px 12px">${loansIn.map((p) => loanRow(p, false)).join('')}${loansOut.map((p) => loanRow(p, true)).join('')}</div>`
        : '';
    // payments
    const led = M.ledger(c.id),
      owe = U.sum(led.owe, (x) => x.amt),
      owed = U.sum(led.owed, (x) => x.amt);
    const pays =
      led.owe.length || led.owed.length
        ? `<div class="card flat small"><div class="h3" style="margin-bottom:6px">Payments to come</div>${led.owe.length ? `<div class="row"><span class="grow">You owe in instalments and add-ons</span><b>${U.money(owe)}</b></div>` : ''}${led.owed.length ? `<div class="row" style="margin-top:4px"><span class="grow">Owed to you</span><b>${U.money(owed)}</b></div>` : ''}</div>`
        : '';
    // your deals
    const mine = s.seasonLog.transfers.filter((t) => W.isUser(t.to) || W.isUser(t.from)).reverse();
    const deal = (t) => {
      const buy = W.isUser(t.to),
        other = buy ? t.from && CL(t.from) : CL(t.to);
      return `<div class="row small tap" style="padding:8px 0;border-top:1px solid var(--line)" data-act="player" data-id="${t.pid}"><span style="width:20px"><span style="color:var(--${buy ? 'good' : 'bad'})">●</span></span><div class="grow" style="min-width:0"><div class="b ellip">${esc(t.name)} ${t.loan ? '<span class="pill">LOAN</span>' : ''}</div><div class="tiny dim">${buy ? 'from' : 'to'} ${other ? esc(other.name) : 'free agency'}</div></div><div style="text-align:right"><b>${t.fee ? U.money(t.fee) : 'Free'}</b>${t.inst ? `<div class="tiny dim">total · ${t.inst} instalments</div>` : ''}</div></div>`;
    };
    const deals = `<div class="sec"><div class="h3">Your deals this season</div><span class="dim small">${mine.length}</span></div><div class="card flat" style="padding:2px 12px">${mine.slice(0, 10).map(deal).join('') || '<div class="empty">No deals yet this season.</div>'}</div>`;
    // the biggest elsewhere
    const big = s.seasonLog.transfers
      .filter((t) => !W.isUser(t.to) && !W.isUser(t.from) && !t.loan)
      .sort((a, b) => b.fee - a.fee)
      .slice(0, 5);
    const elsewhere = big.length
      ? `<div class="sec"><div class="h3">Biggest deals elsewhere</div><button class="btn sm" data-act="trGo" data-v="market">All deals</button></div><div class="card flat" style="padding:2px 12px">${big
          .map(
            (t) =>
              `<div class="row small tap" style="padding:8px 0;border-top:1px solid var(--line)" data-act="player" data-id="${t.pid}"><div class="grow" style="min-width:0"><div class="b ellip">${C.flag(t.nat)} ${esc(t.name)}</div><div class="tiny dim ellip">${t.from && CL(t.from) ? esc(CL(t.from).name) : '—'} → ${esc(CL(t.to).name)}</div></div><b>${U.money(t.fee)}</b></div>`,
          )
          .join('')}</div>`
      : '';
    const sub = UI.sub.transfers || 'overview';
    const tabs = `<div class="chips">${[
      ['overview', 'Overview'],
      ['free', 'Free agents'],
      ['market', 'Transfer Centre'],
    ]
      .map(([v, l]) => `<button class="chip ${sub === v ? 'on' : ''}" data-act="trSub" data-v="${v}">${l}</button>`)
      .join('')}</div>`;
    if (sub === 'free' || sub === 'market') return head + tabs + UI.views[sub]();
    return head + tabs + links + offers + list + loans + pays + deals + elsewhere;
  };
  UI.acts.trSub = (d) => {
    UI.sub.transfers = d.v;
    UI.render();
  };
  // the shortcuts: search and the shortlist live in Scout, free agents and the Transfer Centre here
  UI.acts.trGo = (d) => {
    if (d.v === 'draft') UI.draftSheet();
    else if (d.v === 'free' || d.v === 'market') {
      UI.sub.transfers = d.v;
      UI.render();
    } else {
      UI.sub.scout = d.v;
      UI.go('scout');
    }
  };

  // ---------- Desk decisions ----------
  UI.deskChoices = (n) =>
    n.resolved
      ? `<div class="reply">${esc(n.resolved)}${n.reply ? ' — ' + esc(n.reply) : ''}</div>`
      : `<div class="choices">${n.choices.map((ch, i) => `<button class="btn sm${i === n.rec ? ' pri' : ''}" data-act="desk" data-id="${n.id}" data-i="${i}">${esc(ch.label)}</button>`).join('')}</div>${n.pid && P(n.pid) ? `<div style="margin-top:8px"><button class="btn sm" data-act="player" data-id="${n.pid}">View ${esc(W.short(P(n.pid)))} ›</button></div>` : ''}`;
  UI.acts.desk = (d, el) => {
    const n = S().news.find((x) => x.id === d.id);
    if (!n) return;
    const inSheet = el && el.closest('.attn-sheet');
    const r = M.resolve(n, +d.i);
    UI.save();
    if (inSheet) UI.closeSheet();
    UI.render();
    if (r.msg) UI.toast(r.msg, 3500);
    if (r.offer) UI.acts.offer({ id: r.offer });
    if (r.renew) UI.acts.renew({ id: r.renew });
  };

  // ---------- Counter-bids for your players ----------
  // What the player thinks of the move, said before a fee is haggled over
  UI.stanceLine = (n) => {
    const p = S().players[n.data.pid],
      buyer = S().clubs[n.data.from];
    if (!p || !buyer || n.data.loan) return '';
    const st = M.moveStance(p, buyer);
    const [tone, text] =
      st.k === 'keen'
        ? ['good', `${W.short(p)} would go.`]
        : st.k === 'doubt'
          ? ['warn', `${W.short(p)} has doubts: ${st.why}.`]
          : ['bad', `${W.short(p)} will not go: ${st.why}.`];
    return `<div class="small" style="margin-top:8px;color:var(--${tone})">${esc(text)}</div>`;
  };
  UI.bidButtons = (n) =>
    n.data.loan
      ? `<div class="row" style="margin-top:10px;gap:6px;flex-wrap:wrap"><button class="btn sm pri" data-act="bid" data-id="${n.id}" data-v="1">Accept the loan</button>${n.data.loan.starts ? `<button class="btn sm" data-act="bid" data-id="${n.id}" data-v="2">Accept with guaranteed minutes</button>` : ''}<button class="btn sm" data-act="loanNeg" data-id="${n.id}">Change terms…</button><button class="btn sm" data-act="bid" data-id="${n.id}" data-v="0">Turn it down</button><span class="grow"></span><button class="btn sm" data-act="player" data-id="${n.data.pid}">View</button></div>`
      : UI.stanceLine(n) +
        (n.data.deal
          ? `<div class="tiny" style="margin-top:8px">Paid as ${esc(M.describeDeal(n.data.fee, n.data.deal))}</div>`
          : '') +
        `<div class="row" style="margin-top:10px;gap:6px;flex-wrap:wrap"><button class="btn sm pri" data-act="bid" data-id="${n.id}" data-v="1">Accept ${U.money(n.data.fee)}</button>${[1.15, 1.3].map((m) => `<button class="btn sm" data-act="bidCounter" data-id="${n.id}" data-v="${m}">Ask ${U.money(U.roundMoney(n.data.fee * m))}</button>`).join('')}<button class="btn sm" data-act="bidNeg" data-id="${n.id}">Negotiate…</button><button class="btn sm" data-act="bid" data-id="${n.id}" data-v="0">Reject</button><span class="grow"></span><button class="btn sm" data-act="player" data-id="${n.data.pid}">View</button></div>`;
  // ---------- Changing the terms of a loan offer for your player ----------
  UI.acts.loanNeg = (d) => {
    const n = S().news.find((x) => x.id === d.id);
    if (!n || n.data.status !== 'open') return;
    const l = n.data.loan;
    UI._loan = { nid: n.id, share: l.share, fee: l.fee || 0, drop: 0, clause: l.clause ? 1 : 0, msg: '' };
    UI.loanNegSheet();
  };
  UI.loanNegSheet = function () {
    const g = UI._loan,
      n = S().news.find((x) => x.id === g.nid);
    if (!n) return;
    const l = n.data.loan,
      p = P(n.data.pid),
      buyer = S().clubs[n.data.from];
    const chips = (k, opts) =>
      `<div class="chips" style="flex-wrap:wrap;margin-top:6px">${opts.map(([v, t]) => `<button class="chip ${Math.abs(g[k] - v) < 1e-9 ? 'on' : ''}" data-act="loanSet" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
    const pct = (x) => `${Math.round(x * 100)}%`;
    const shares = [
      ...new Set([l.share, l.share + 0.1, l.share + 0.2, 1].map((x) => Math.min(1, Math.round(x * 20) / 20))),
    ]
      .filter((x) => x >= l.share - 1e-9)
      .map((x) => [x, pct(x)]);
    const had = l.fee || 0;
    const fees = [...new Set([had, ...[0.01, 0.03, 0.05].map((m) => U.roundMoney(p.value * m))])]
      .filter((x) => x >= had)
      .sort((a, b) => a - b)
      .map((x) => [x, x ? U.money(x) : 'None']);
    const html = `<div class="row">${C.pos(p)}<div class="grow b">${esc(W.name(p))} <span class="dim small">${W.age(p)}</span></div>${C.crest(buyer, 26)}</div>
      <div class="warnline" style="margin-top:10px">${esc(buyer.name)} offer to pay <b>${pct(l.share)}</b> of his wages${had ? `, a <b>${U.money(had)}</b> loan fee` : ''}${l.buy ? `, with an option to buy for <b>${U.money(l.buy)}</b>` : ''}.</div>
      <div class="h3" style="margin-top:12px">Wages they pay</div>${chips('share', shares)}
      <div class="h3" style="margin-top:12px">Loan fee</div>${chips('fee', fees)}
      ${
        l.buy
          ? `<div class="h3" style="margin-top:12px">Option to buy</div>${chips('drop', [
              [0, 'Keep it'],
              [1, 'Remove it'],
            ])}`
          : ''
      }${
        l.starts
          ? `<div class="h3" style="margin-top:12px">Guaranteed minutes</div>${chips('clause', [
              [0, 'Not written in'],
              [1, 'Write it in'],
            ])}`
          : ''
      }
      <div class="tiny dim" style="margin-top:8px">A club that sees him as a starter has more room to move. Ask for far too much and they may walk away.</div>
      ${g.msg ? `<div class="reply" style="margin-top:12px">${esc(g.msg)}</div>` : ''}
      <div class="row" style="gap:8px;margin-top:14px"><button class="btn pri grow" data-act="loanSend">Send terms</button><button class="btn grow" data-act="bid" data-id="${n.id}" data-v="1">Accept their offer</button></div>`;
    if (document.querySelector('.sheet-wrap .loan-sheet')) UI.refreshSheet(`<div class="loan-sheet">${html}</div>`);
    else UI.sheet(`<div class="loan-sheet">${html}</div>`, { title: 'Loan terms' });
  };
  UI.acts.loanSet = (d) => {
    UI._loan[d.k] = +d.v;
    UI.loanNegSheet();
  };
  UI.acts.loanSend = () => {
    const g = UI._loan,
      n = S().news.find((x) => x.id === g.nid);
    if (!n) return;
    const r = FM.Transfers.negotiateLoan(n, g);
    n.reply = r.msg;
    UI.save();
    if (r.done || n.data.status !== 'open') {
      UI.closeAllSheets();
      UI.toast(r.msg, 4500);
      UI.render();
      return;
    }
    // their answer becomes the new offer on the sheet
    Object.assign(g, { share: n.data.loan.share, fee: n.data.loan.fee || 0, drop: 0, msg: r.msg });
    UI.loanNegSheet();
    UI.render();
  };
  // ---------- Negotiating a bid for your player ----------
  UI.acts.bidNeg = (d) => {
    const n = S().news.find((x) => x.id === d.id);
    if (!n || n.data.status !== 'open') return;
    UI._neg = { nid: n.id, fee: U.roundMoney(n.data.fee * 1.2), inst: 1, addPct: 0, sellOn: 0, msg: '' };
    UI.bidNegSheet();
  };
  const negDeal = (g) =>
    g.inst > 1 || g.addPct || g.sellOn
      ? { inst: g.inst, addOn: g.addPct ? U.roundMoney(g.fee * g.addPct) : 0, addApps: 25, sellOn: g.sellOn }
      : null;
  UI.bidNegSheet = function () {
    const g = UI._neg,
      n = S().news.find((x) => x.id === g.nid);
    if (!n) return;
    const p = P(n.data.pid),
      buyer = S().clubs[n.data.from];
    const chips = (k, opts) =>
      `<div class="chips" style="flex-wrap:wrap;margin-top:6px">${opts.map(([v, l]) => `<button class="chip ${g[k] === v ? 'on' : ''}" data-act="negSet" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const steps = [-1e6, -1e5, 1e5, 1e6];
    const html = `<div class="row">${C.pos(p)}<div class="grow b">${esc(W.name(p))} <span class="dim small">${W.age(p)} · valued at ${U.money(p.value)}</span></div>${C.crest(buyer, 26)}</div>
      <div class="warnline" style="margin-top:10px">${esc(buyer.name)} offer <b>${esc(M.describeDeal(n.data.fee, n.data.deal))}</b></div>
      <div class="h3" style="margin-top:12px">Your asking fee</div>
      <div class="row" style="gap:8px;margin-top:6px"><input type="range" min="0" max="${Math.ceil(Math.max(p.value * 3, g.fee * 1.5, 2e5) / 1e5) * 1e5}" step="1e5" value="${g.fee}" data-input="negFee" aria-label="Asking fee" style="flex:1;min-width:0;height:44px"><b id="negFee" style="min-width:74px;text-align:right">${U.money(g.fee)}</b></div>
      <div class="row" style="gap:4px;margin-top:6px">${steps.map((st) => `<button class="btn sm" style="flex:1" data-act="negStep" data-v="${st}">${st > 0 ? '+' : '−'}${U.money(Math.abs(st))}</button>`).join('')}</div>
      <div class="h3" style="margin-top:12px">How they pay</div>${chips('inst', [
        [1, 'Up front'],
        [2, '2 yearly instalments'],
        [3, '3 yearly instalments'],
      ])}
      <div class="h3" style="margin-top:12px">Add-on <span class="tiny dim">(if he makes 25 appearances for them)</span></div>${chips(
        'addPct',
        [
          [0, 'None'],
          [0.1, `+${U.money(U.roundMoney(g.fee * 0.1))}`],
          [0.2, `+${U.money(U.roundMoney(g.fee * 0.2))}`],
        ],
      )}
      <div class="h3" style="margin-top:12px">Sell-on clause for us</div>${chips('sellOn', [
        [0, 'None'],
        [0.1, '10%'],
        [0.2, '20%'],
      ])}
      <div class="tiny dim" style="margin-top:8px">Your demand is worth ${U.money(M.dealValue(p, g.fee, negDeal(g)))} to them today. Money later counts for less; a sell-on clause counts for more on a young player.</div>
      ${g.msg ? `<div class="reply" style="margin-top:12px">${esc(g.msg)}</div>` : ''}
      <div class="row" style="gap:8px;margin-top:14px"><button class="btn pri grow" data-act="negSend">Send demand</button><button class="btn grow" data-act="bid" data-id="${n.id}" data-v="1">Accept their offer</button></div>`;
    if (document.querySelector('.sheet-wrap .neg-sheet')) UI.refreshSheet(`<div class="neg-sheet">${html}</div>`);
    else UI.sheet(`<div class="neg-sheet">${html}</div>`, { title: 'Negotiate the sale' });
  };
  UI.acts.negSet = (d) => {
    UI._neg[d.k] = +d.v;
    UI.bidNegSheet();
  };
  UI.acts.negStep = (d) => {
    UI._neg.fee = Math.max(0, UI._neg.fee + +d.v);
    UI.bidNegSheet();
  };
  // (the sheet is drawn again when the slider is let go, so the add-on amounts follow the fee)
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el && el.type === 'range' && el.dataset && el.dataset.input === 'negFee' && UI._neg) UI.bidNegSheet();
  });
  UI.acts.negFee = (d, el) => {
    UI._neg.fee = Math.max(0, Math.round(+el.value || 0));
    const b = document.getElementById('negFee');
    if (b) b.textContent = U.money(UI._neg.fee);
  };
  UI.acts.negSend = () => {
    const g = UI._neg,
      n = S().news.find((x) => x.id === g.nid);
    if (!n) return;
    const r = FM.Transfers.negotiateBid(n, g.fee, negDeal(g));
    n.reply = r.msg;
    UI.save();
    if (r.done || n.data.status !== 'open') {
      UI.closeAllSheets();
      UI.toast(r.msg, 4500);
      UI.render();
      return;
    }
    g.msg = r.msg;
    UI.bidNegSheet();
    UI.render();
  };

  // ---------- Deadline day, hour by hour ----------
  UI.deadlineCard = function () {
    if (!W.employed() || !M.isDeadline()) return '';
    const d = M.dd(),
      i = d ? d.i : 0,
      next = M.DD_HOURS[i];
    return `<div class="card row tap" data-act="ddOpen" style="border:1px solid var(--warn)"><span style="font-size:28px">${UI.ico('clock')}</span><div class="grow"><div class="h3">Deadline day${next ? ` · ${String(next).padStart(2, '0')}:00` : ' · window shut'}</div><div class="tiny dim">${next ? 'Follow it hour by hour: late bids, panic buys, deals collapsing.' : 'The window has shut. Advance to play the day.'}</div></div><span class="dim">›</span></div>`;
  };
  UI.acts.ddOpen = () => UI.deadlineSheet();
  UI.deadlineSheet = function () {
    const d = M.startDeadline();
    if (!d) return UI.toast('Not deadline day');
    const next = M.DD_HOURS[d.i];
    const tone = { mine: 'var(--acc)', league: 'var(--ink)', bid: 'var(--warn)', world: 'var(--ink2)' };
    const log = d.log.length
      ? d.log
          .map(
            (l) =>
              `<div class="row small ${l.pid ? 'tap' : ''}" ${l.pid ? `data-act="player" data-id="${l.pid}"` : ''} style="padding:6px 0;border-top:1px solid var(--line);gap:8px"><span class="dim" style="width:42px">${String(l.h).padStart(2, '0')}:00</span><span class="grow" style="color:${tone[l.k] || 'var(--ink)'}">${esc(l.t)}</span></div>`,
          )
          .join('')
      : '<div class="small dim" style="padding:8px 0">09:00. Phones are ringing. Step through the day hour by hour.</div>';
    const html = `<div class="row"><div class="h2 grow">${next ? `${String(next).padStart(2, '0')}:00` : 'Window shut'}</div><span class="tiny dim">Budget ${U.money(W.userClub().budget)}</span></div>
      <div class="row" style="gap:8px;margin:10px 0">${next ? `<button class="btn pri grow" data-act="ddNext">Next hour ▶︎</button><button class="btn grow" data-act="ddAll">To 23:00</button>` : '<button class="btn grow" data-act="closeSheet">Done</button>'}</div>
      <div class="row" style="gap:8px;margin-bottom:6px"><button class="btn sm grow" data-act="ddGo" data-v="market">Transfer Centre</button><button class="btn sm grow" data-act="ddGo" data-v="reply">Bids to answer</button></div>
      <div class="card flat" style="padding:2px 12px;max-height:55vh;overflow:auto">${log}</div>`;
    if (document.querySelector('.sheet-wrap .dd-sheet')) UI.refreshSheet(`<div class="dd-sheet">${html}</div>`);
    else UI.sheet(`<div class="dd-sheet">${html}</div>`, { title: 'Deadline day' });
  };
  UI.acts.ddNext = () => {
    M.deadlineHour();
    UI.save();
    UI.deadlineSheet();
    UI.render();
  };
  UI.acts.ddAll = () => {
    for (let g = 0; g < M.DD_HOURS.length && M.dd() && M.dd().i < M.DD_HOURS.length; g++) M.deadlineHour();
    UI.save();
    UI.deadlineSheet();
    UI.render();
  };
  UI.acts.ddGo = (d) => {
    UI.closeAllSheets();
    if (d.v === 'market') {
      UI.sub.transfers = 'market';
      UI.go('transfers');
    } else {
      UI.sub.feed = 'reply';
      UI.go('home');
    }
  };
  const homeScreen = UI.screens.home;
  UI.screens.home = (...a) => UI.deadlineCard() + UI.draftCard() + homeScreen(...a);

  // ======================= The draft =======================
  // The league's college draft (the American league): a card on Home while your club is on the clock, and a board to
  // pick from. Each prospect shows a fogged ability range, like any player you haven't scouted.
  const Dr = FM.Draft;
  UI.draftCard = function () {
    const d = Dr && Dr.current();
    if (!d || !W.employed() || !Dr.userToPick()) return '';
    const left = d.order.slice(d.pick).filter((id) => W.isUser(id)).length;
    return `<div class="card row tap" data-act="draftOpen" style="border:1px solid var(--acc)"><span style="font-size:28px">${UI.ico('cap')}</span><div class="grow"><div class="h3">You're on the clock · pick ${d.pick + 1}</div><div class="tiny dim">${left} pick${left === 1 ? '' : 's'} left in the ${d.year} draft. Advancing the day lets your assistant pick for you.</div></div><span class="dim">›</span></div>`;
  };
  const prospectRow = (p, act) => {
    const star = (ca, pos) => W.stars(ca, pos);
    return `<div class="prow"><span class="pos ${FM.D.POS_GROUP[p.pos]}">${W.posLabel(p)}</span><div class="grow"><div class="b ellip">${C.flags(p)} ${esc(W.name(p))}</div><div class="small dim ellip">${W.age(p)} yrs · ${esc(FM.D.NATIONS[p.nat] ? FM.D.NATIONS[p.nat].name : p.nat)}</div></div><div class="col" style="align-items:flex-end;gap:4px">${C.stars(star(p.ca - 4, p.pos), star(p.ca + 4, p.pos), star(p.pa + 4, p.pos))}${act || ''}</div></div>`;
  };
  UI.draftSheet = function () {
    const d = Dr.current(),
      log = (S().draftLog || []).slice(-1)[0];
    document.querySelectorAll('.sheet-wrap').forEach((x) => x.remove());
    if (!d && !log) return UI.toast('No draft yet');
    let html;
    if (d) {
      const mine = Dr.userToPick(),
        recent = d.picks.slice(-6).reverse();
      html = `<div class="card flat"><div class="b">${mine ? `You're on the clock — pick ${d.pick + 1} (round ${Math.floor(d.pick / d.size) + 1})` : `Pick ${d.pick + 1} of ${d.order.length}`}</div><div class="small dim" style="margin-top:4px">Clubs that missed the playoffs pick first; the champions pick last. Undrafted prospects leave the game.</div><div class="row" style="gap:8px;margin-top:8px"><button class="btn sm grow" data-act="draftAuto">Let the assistant finish the draft</button></div></div>
      ${recent.length ? `<div class="sec"><div class="h3">Latest picks</div></div><div class="card flat" style="padding:2px 12px">${recent.map((x) => `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span class="pill">#${x.n}</span><span class="grow ellip">${esc(W.name(S().players[x.pid]))} <span class="dim">${S().players[x.pid].pos}</span></span><span class="ellip" style="max-width:120px">${esc(FM.clubOf(x.club).name)}</span></div>`).join('')}</div>` : ''}
      <div class="sec"><div class="h3">Available prospects</div><span class="dim small">${d.pool.length}</span></div><div class="card flat list" style="padding:4px 12px">${d.pool
        .slice(0, 40)
        .map((p) =>
          prospectRow(p, mine ? `<button class="btn sm" data-act="draftPick" data-id="${p.id}">Draft</button>` : ''),
        )
        .join('')}</div>`;
    } else {
      const own = log.picks.filter((x) => W.isUser(x.club));
      html = `<div class="small dim" style="margin-bottom:8px">The ${log.year} draft.</div>${log.picks
        .slice(0, 30)
        .map((x) => {
          const p = S().players[x.pid];
          return p
            ? `<div class="row small tap" style="padding:6px 0;border-top:1px solid var(--line)" data-act="player" data-id="${p.id}"><span class="pill">#${x.n}</span><span class="grow ellip">${esc(W.name(p))} <span class="dim">${p.pos}</span></span><span class="ellip" style="max-width:120px;${W.isUser(x.club) ? 'font-weight:800' : ''}">${esc(FM.clubOf(x.club).name)}</span></div>`
            : '';
        })
        .join('')}${own.length ? '' : ''}`;
    }
    UI.sheet(html, {
      title: d ? `${d.year} ${Dr.isUni(d.comp) ? 'Graduate draft' : 'Draft'}` : 'Draft results',
      full: true,
    });
  };
  UI.acts.draftOpen = () => UI.draftSheet();
  UI.acts.draftPick = (d) => {
    const r = Dr.userPick(d.id);
    if (!r.ok) return UI.toast(r.msg);
    UI.toast(`Drafted ${W.name(r.p)}`);
    if (Dr.current() && Dr.userToPick()) UI.draftSheet();
    else {
      UI.closeAllSheets();
      UI.render();
    }
  };
  UI.acts.draftAuto = () => {
    Dr.finish();
    UI.closeAllSheets();
    UI.toast('Draft complete');
    UI.render();
  };
  UI.BID_STATUS = {
    accepted: '✓ Accepted',
    rejected: '✕ Rejected',
    expired: 'Expired',
    refused: 'He said no',
    withdrawn: 'They pulled out',
    void: '—',
  };
  UI.acts.bidCounter = (d, el) => {
    const n = S().news.find((x) => x.id === d.id);
    if (!n) return;
    const inSheet = el && el.closest('.attn-sheet');
    n.reply = FM.Transfers.counterBid(n, +d.v);
    UI.toast(n.reply, 3500);
    UI.save();
    if (inSheet && n.data.status !== 'open') UI.closeSheet();
    UI.render();
  };

  // ---------- Trials ----------
  UI.trialButton = (p) => {
    if (p.clubId || !W.employed()) return '';
    if (M.onTrial(p)) return '<button class="btn sm grow" disabled>On trial</button>';
    return `<button class="btn sm grow" data-act="trial" data-id="${p.id}">Trial</button>`;
  };
  // The free agents on trial with you: how long is left, with a way to offer a contract or send him home
  UI.trialistsCard = function () {
    if (!W.employed()) return '';
    const ts = M.trials()
      .map((t) => ({ t, p: P(t.pid) }))
      .filter((x) => x.p);
    const left = (t) => {
      const wk = Math.ceil(M.trialLeft(t) / 2);
      return wk <= 0 ? 'verdict due' : `about ${U.plural(wk, 'week')} left`;
    };
    const rows = ts
      .map(
        ({ t, p }) =>
          `<div class="prow tap" data-act="player" data-id="${p.id}">${C.pos(p)}<div class="grow"><div class="b ellip">${C.flags(p)} ${esc(W.name(p))}</div><div class="small dim">${W.age(p)} yrs · ${left(t)}${t.ext ? ' · extended' : ''}</div></div><div class="col" style="align-items:flex-end;gap:4px">${C.playerStars(p)}<div class="row" style="gap:6px"><button class="btn sm" data-act="offer" data-id="${p.id}">Offer a deal</button><button class="btn sm" data-act="endTrial" data-id="${p.id}">Send home</button></div></div></div>`,
      )
      .join('');
    return `<details class="card flat cupfold" data-cup="trialists" ${((UI._cupsOpen || {}).trialists ?? ts.length > 0) ? 'open' : ''} style="padding:6px 12px;margin-bottom:8px"><summary><div class="row"><div class="h3 grow">Trialists</div><span class="dim small">${ts.length} of ${M.MAX_TRIALS}</span></div></summary>${
      ts.length
        ? `<div class="list">${rows}</div><div class="tiny dim" style="margin:6px 0">Other clubs can still sign a trialist. When a trial ends you are asked whether to offer a contract.</div>`
        : '<div class="small dim" style="padding:8px 0">No one is on trial. A free agent can come in for a fortnight from his profile (Trial).</div>'
    }</details>`;
  };
  UI.acts.endTrial = (d) => {
    const p = P(d.id);
    if (p && M.endTrial(p.id)) UI.toast(`${W.short(p)} is sent home`);
    UI.save();
    UI.render();
  };
  UI.acts.trial = (d) => {
    const r = M.startTrial(d.id);
    UI.toast(r.msg, 4000);
    if (!r.ok) return;
    UI.save();
    UI.render();
    if (document.querySelector('.sheet-wrap')) {
      UI.closeAllSheets();
      UI.playerSheet(d.id);
    }
  };

  // ---------- Your players out on loan ----------
  UI.loanLine = function (p) {
    if (!p.loan || !W.isUser(p.loan.from)) return '';
    const host = S().clubs[p.clubId],
      sp = W.spell(p),
      open = FM.Season.windowOpen();
    const g = p.loan.goal;
    return `<div class="warnline" style="margin-bottom:12px">${g ? `Loan goal: ${esc(g.label)} · ` : ''}On loan at ${esc(host.name)}: ${sp.apps} appearance${sp.apps === 1 ? '' : 's'}${g && g.goals ? `, ${sp.goals} goal${sp.goals === 1 ? '' : 's'}` : ''} so far${p.loan.promised ? ' · they promised him minutes' : ''}${p.loan.recall ? ' · recall booked for the next window' : ''}. <button class="btn sm" data-act="recallLoan" data-id="${p.id}" ${p.loan.recall && !open ? 'disabled' : ''}>${open ? 'Recall now' : 'Recall when the window opens'}</button></div>`;
  };
  UI.acts.recallLoan = (d) => {
    const p = P(d.id);
    if (!p || !p.loan) return;
    if (FM.Season.windowOpen()) {
      M.recall(p);
      UI.toast(`${W.short(p)} is back from loan`);
    } else {
      p.loan.recall = true;
      UI.toast('He will come back as soon as the window opens');
    }
    UI.save();
    UI.closeAllSheets();
    UI.render();
    UI.playerSheet(p.id);
  };

  // ---------- Payments still to come ----------
  UI.paymentsCard = function (c) {
    const s = S(),
      { owe, owed } = M.ledger(c.id);
    if (
      !owe.length &&
      !owed.length &&
      !(s.players && Object.values(s.players).some((p) => p.sellOn && p.sellOn.some((x) => x.c === c.id)))
    )
      return '';
    const row = (x, out) => {
      const p = P(x.pid),
        other = s.clubs[out ? x.to : x.from];
      const when =
        x.why === 'addon'
          ? `after ${U.plural(x.apps, 'appearance')}`
          : `${Math.floor(x.due / 1000)}/${String((Math.floor(x.due / 1000) + 1) % 100).padStart(2, '0')}`;
      return `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span class="grow ellip">${out ? '→' : '←'} ${C.pname(p)} <span class="tiny dim">${esc(x.why === 'addon' ? 'add-on' : 'instalment')} · ${other ? esc(other.name) : ''} · ${when}</span></span><b style="color:${out ? 'var(--bad)' : 'var(--good)'}">${out ? '−' : '+'}${U.money(x.amt)}</b></div>`;
    };
    const clauses = Object.values(s.players).filter(
      (p) => !p.retired && p.sellOn && p.sellOn.some((x) => x.c === c.id),
    );
    return `<div class="card"><div class="row"><div class="h3 grow">Payments to come</div><span class="tiny dim">owed ${U.money(U.sum(owed, (x) => x.amt))} · we owe ${U.money(U.sum(owe, (x) => x.amt))}</span></div>
      ${owed.map((x) => row(x, false)).join('')}${owe.map((x) => row(x, true)).join('')}
      ${clauses.length ? `<div class="small b dim" style="margin:12px 0 2px">SELL-ON CLAUSES WE HOLD</div>${clauses.map((p) => `<div class="row small tap" style="padding:5px 0" data-act="player" data-id="${p.id}"><span class="grow ellip">${esc(W.name(p))} <span class="tiny dim">${p.clubId ? esc(s.clubs[p.clubId].name) : 'free agent'}</span></span><b>${Math.round(p.sellOn.find((x) => x.c === c.id).pct * 100)}%</b></div>`).join('')}` : ''}
      <div class="tiny dim" style="margin-top:8px">Instalments fall due a year apart; add-ons when the player reaches the appearances agreed.</div></div>`;
  };

  // ---------- Prize money ----------
  // What each competition pays and what your club has won from them this season
  UI.prizeCard = function (c) {
    const s = S(),
      won = (s.seasonLog && s.seasonLog.prizes) || [],
      comp = s.comps[c.comp],
      pr = comp && FM.Finance.leaguePrizeRange(comp),
      cups = Object.values(s.comps).filter(
        (x) => (x.type === 'cup' || x.type === 'continental' || x.type === 'world') && (x.clubs || []).includes(c.id),
      );
    const list = [
      pr
        ? `${esc(comp.name)}: a fund of ${U.money(pr.fund)}, ${U.money(pr.first)} to the champions and ${U.money(pr.last)} to the last club.`
        : comp
          ? `${esc(comp.name)}: prize money by finishing position, more for a richer club.`
          : '',
      ...cups.map((x) => `${esc(x.name)}: prize fund ${U.money(x.prize || 0)}`),
    ].filter(Boolean);
    return `<div class="card"><div class="row"><div class="h3 grow">Prize money</div><b>${U.money(U.sum(won, (x) => x.amt))}</b></div>
      ${won.map((x) => `<div class="row small" style="margin-top:6px"><span class="grow ellip">${esc(x.why)}</span><b>${U.money(x.amt)}</b></div>`).join('') || '<div class="small dim" style="margin-top:6px">Nothing won yet this season.</div>'}
      ${list.length ? `<div class="tiny dim" style="margin-top:10px;line-height:1.6">${list.join('<br>')}</div>` : ''}</div>`;
  };

  // ---------- Income, attendance, the wage bill ----------
  UI.incomeCard = function (c) {
    const F = FM.Finance,
      f = c.fin || { tv: 0, com: 0, gate: 0, att: 0, homes: 0 },
      a = F.annual(c),
      mix = F.mix(c);
    const pz = f.prize || 0,
      total = f.tv + f.com + f.gate + pz || 1;
    const row = (l, v, note) =>
      `<div class="row small" style="margin-top:8px"><span style="width:110px" class="dim">${l}</span><div class="grow">${C.bar((v / total) * 100, 'var(--good)')}</div><b style="width:72px;text-align:right">${U.money(v)}</b></div>${note ? `<div class="tiny dim" style="margin-left:110px">${note}</div>` : ''}`;
    const ratio = F.wageRatio(c),
      pctR = Math.round(ratio * 100),
      col = ratio > F.LIMIT.freeze ? 'var(--bad)' : ratio > F.LIMIT.cut ? 'var(--warn)' : 'var(--good)';
    const t = F.ticket(c),
      avg = f.homes ? Math.round(f.att / f.homes) : 0,
      cap = c.stadium.cap;
    const fp = S().user.finPressure;
    return `<div class="card"><div class="row"><div class="h3 grow">Income this season</div><b>${U.money(f.tv + f.com + f.gate + pz)}</b></div>
      ${row('TV money', f.tv, mix.tv >= 1.3 ? 'A rich TV deal: the biggest share of income here' : mix.tv <= 0.75 ? 'TV money is thin in this league' : '')}
      ${row('Commercial', f.com)}
      ${row('Matchday', f.gate, mix.gate >= 1.2 ? 'Packed grounds and cheap tickets: gate receipts matter most here' : '')}
      ${pz ? row('Prize money', pz) : ''}
      ${mix.sell >= 0.75 ? `<div class="tiny dim" style="margin-top:8px">A selling league: ${Math.round(mix.sell * 100)}% of every fee you receive goes back into the transfer budget.</div>` : ''}
      <div class="tiny dim" style="margin-top:6px">Expected over a season: ${U.money(a.tv + a.com + a.gate)} before prize money.</div></div>
      ${UI.prizeCard(c)}
      <div class="card"><div class="row"><div class="h3 grow">Attendance</div><span class="small b">${avg ? `${avg.toLocaleString()} average` : 'No home games yet'}</span></div>
        ${avg ? `<div style="margin-top:8px">${C.bar((avg / cap) * 100, 'var(--acc2)')}</div><div class="tiny dim" style="margin-top:4px">${Math.round((avg / cap) * 100)}% of ${cap.toLocaleString()} · last ${(f.last || 0).toLocaleString()} · results, fan mood, the opponent and derbies move it</div>` : ''}
        <div class="h3" style="margin-top:12px">Ticket prices</div>
        <div class="seg" style="margin-top:6px">${Object.keys(F.TICKETS)
          .map((k) => `<button class="${t === k ? 'on' : ''}" data-act="tickets" data-v="${k}">${k}</button>`)
          .join('')}</div>
        <div class="tiny dim" style="margin-top:6px">${t === 'Low' ? 'Cheaper seats: fuller ground, happier fans, less money per fan.' : t === 'High' ? 'Dearer seats: more money per fan, emptier stands, grumbling in the terraces.' : 'Normal prices.'}</div></div>
      <div class="card"><div class="row"><div class="h3 grow">Wages against revenue</div><b style="color:${col}">${pctR}%</b></div>
        <div style="margin-top:8px">${C.bar(Math.min(100, pctR), col)}</div>
        <div class="tiny dim" style="margin-top:6px">The board want wages under ${Math.round(F.LIMIT.cut * 100)}% of revenue: above it they cut the transfer budget, above ${Math.round(F.LIMIT.freeze * 100)}% they freeze new wages.${fp && fp.freeze && fp.year === S().year ? ' <b style="color:var(--bad)">Wage freeze in force.</b>' : ''}${c.balance < 0 ? ` In debt: ${Math.round(F.LIMIT.interest * 100)}% interest a month, and administration below ${U.money(-F.adminThreshold(c))}.` : ''}</div></div>
      ${UI.budgetCard(c)}`;
  };
  // Adjust the transfer budget (within your cash) and set a wage budget (below the board's limit)
  UI.budgetCard = function (c) {
    const F = FM.Finance,
      u = S().user,
      wb = F.wageBudget(c),
      own = !!u.wageBudget && wb < F.wageLimit(c);
    // One slider for both: the money the club can commit is shared between transfer fees (up to the cash in the bank) and the wage
    // ceiling (from 30% of revenue to the board's limit), and the thumb moves it from one to the other. The figures follow the thumb at
    // once and the state is saved a moment after it stops (a tap used to save the whole game and draw the screen again).
    const cash = Math.max(0, c.balance),
      wMin = 0.3 * F.revenue(c),
      wTop = F.wageLimit(c);
    const pos = cash > 0 ? c.budget / cash : wTop > wMin ? 1 - (wb - wMin) / (wTop - wMin) : 0;
    const t = Math.round(U.clamp(pos, 0, 1) * 1000);
    return `<div class="card"><div class="h3">Budgets</div>
      <div class="row" style="margin-top:12px;gap:8px"><div class="grow"><div class="small b">Transfer budget</div></div><b id="bud-transfer" style="min-width:72px;text-align:right">${U.money(c.budget)}</b></div>
      <div class="row" style="margin-top:6px;gap:8px"><div class="grow"><div class="small b">Wage budget</div></div><b id="bud-wage" style="min-width:72px;text-align:right">${U.money(wb)}</b></div>
      <input type="range" data-input="budgetSlide" min="0" max="1000" step="10" value="${t}" aria-label="Share the club's money between wages and transfers" style="width:100%;height:44px;margin-top:8px">
      <div class="row tiny dim" style="justify-content:space-between"><span>More for wages</span><span>More for transfers</span></div>
      <div class="tiny dim" style="margin-top:8px;line-height:1.5">One pot, shared out: slide towards transfers for more to spend on fees (up to the ${U.money(cash)} in the bank) and a lower ceiling on the yearly wage bill; towards wages for the board's limit (${Math.round(F.LIMIT.freeze * 100)}% of revenue) and less for fees. A signing past ${own ? 'your' : 'the'} wage ceiling is refused. The wage bill is ${U.money(F.wageBill(c))} a year.</div></div>`;
  };
  UI.acts.budgetSlide = (d, el) => {
    const c = W.userClub();
    if (!c) return;
    const F = FM.Finance,
      t = U.clamp(+el.value / 1000, 0, 1),
      step = F.budgetStep(c),
      wMin = 0.3 * F.revenue(c),
      wTop = F.wageLimit(c);
    F.setBudget(c, 'transfer', Math.round((t * Math.max(0, c.balance)) / step) * step);
    F.setBudget(c, 'wage', wTop - t * (wTop - wMin));
    const set = (k, v) => {
      const b = document.getElementById('bud-' + k);
      if (b) b.textContent = U.money(v);
    };
    set('transfer', c.budget);
    set('wage', F.wageBudget(c));
    clearTimeout(UI._budT);
    UI._budT = setTimeout(() => UI.save(), 1200);
  };
  UI.acts.budgetStep = (d) => {
    const c = W.userClub();
    if (!c) return;
    FM.Finance.adjustBudget(c, d.k, +d.d);
    UI.save();
    UI.render();
  };
  UI.acts.tickets = (d) => {
    S().user.tickets = d.v;
    UI.save();
    UI.render();
  };

  // ---------- Squad registration ----------
  UI.regLine = function (c) {
    const sum = FM.Reg.summary(c);
    if (!sum) return '';
    const over = FM.Reg.over(c),
      dl = FM.Reg.deadlineIn(),
      un = W.squad(c.id).filter((p) => p.unreg).length;
    const short = FM.Reg.shortfalls(c);
    const shortLine = short.length
      ? `<div class="warnline tap" style="margin:-4px 0 8px" data-act="regInfo">Short of the registration minimums (${short.map((x) => `${esc(x.label)} ${x.have}/${x.need}`).join(', ')}): ${dl != null ? `at the deadline in ${U.plural(dl, 'day')}` : 'at the next deadline'} each one short costs a place on the registered list. Sign or promote players, or choose who is left out ›</div>`
      : '';
    const warn = over.length
      ? `<div class="warnline tap" style="margin:-4px 0 8px" data-act="regInfo">Over the registration limits (${over.map((g) => `${esc(g.label)} ${g.n}/${g.cap}`).join(', ')}). ${dl != null ? `Deadline in ${dl} day${dl === 1 ? '' : 's'}: sell, loan out or choose who to leave out ›` : 'Fixed at the next window ›'}</div>`
      : '';
    return `${warn}${shortLine}<div class="small dim tap" style="margin:-4px 2px 8px;padding:12px 0" data-act="regInfo">Registration: ${esc(sum)}${un ? ` · ${un} unregistered` : ''} ›</div>`;
  };
  UI.acts.regInfo = () => {
    const c = W.userClub(),
      comp = S().comps[c.comp];
    UI.sheet(
      `<div class="small muted" style="line-height:1.6">${esc(comp ? comp.name : '')}: ${esc(FM.Reg.describe(c.comp).join(' '))}</div><div class="card flat small" style="margin-top:12px;line-height:1.6">${esc(FM.Reg.summary(c) || 'No limit')}</div>${UI.regChoices(c)}<div class="tiny dim" style="margin-top:10px">Simplified from the real rules. You can sign anyone: the squad is registered at the deadline (the window's last day), and anyone over the limits then sits out until the next window closes.</div>`,
      { title: 'Squad registration' },
    );
  };
  // Over a limit: tick who to leave out at the deadline (otherwise the weakest in the group)
  UI.regChoices = function (c) {
    const over = FM.Reg.over(c),
      dl = FM.Reg.deadlineIn(),
      un = W.squad(c.id).filter((p) => p.unreg);
    const unl = un.length
      ? `<div class="card flat small" style="margin-top:10px"><b>Unregistered</b> (can't play until the next deadline): ${un.map((p) => C.pname(p, W.name(p))).join(', ')}</div>`
      : '';
    // a minimum of registered youth or homegrown players the squad is short of: each one short leaves a player out
    const shorts = FM.Reg.shortfalls(c)
      .map(
        (g) =>
          `<div class="card flat small" style="margin-top:10px"><div class="b">Short of ${esc(g.label)}: ${g.have} of ${g.need}</div><div class="tiny dim" style="margin-bottom:6px">${dl != null ? `At the deadline (${U.plural(dl, 'day')}) ${U.plural(g.cost, 'player')} cannot be registered: tick who, or sign or promote ${U.plural(g.need - g.have, 'more player')} who count. Unticked, the weakest are left out.` : `${U.plural(g.cost, 'player')} cannot be registered until the next window closes.`}</div>${g.players
            .slice(0, 12)
            .map(
              (p) =>
                `<div class="row small" style="padding:4px 0">${C.pos(p)}<span class="grow">${C.pname(p, W.name(p))} <span class="dim">${C.starText(p.ca, p.pos)}</span></span>${dl != null ? `<button class="chip ${p.leaveOut ? 'on' : ''}" data-act="regLeaveOut" data-id="${p.id}">${p.leaveOut ? 'Leaving out' : 'Leave out'}</button>` : ''}</div>`,
            )
            .join('')}</div>`,
      )
      .join('');
    if (!over.length) return unl + shorts;
    return (
      unl +
      shorts +
      over
        .map(
          (g) =>
            `<div class="card flat small" style="margin-top:10px"><div class="b">${esc(g.label)}: ${g.n} for ${U.plural(g.cap, 'place')}</div><div class="tiny dim" style="margin-bottom:6px">${dl != null ? `Leave ${g.n - g.cap} out by the deadline (${dl} day${dl === 1 ? '' : 's'}), or sell or loan someone out. Unticked, the weakest are left out.` : 'Too many: the weakest sit out until the next window closes.'}</div>${g.players
              .map(
                (p) =>
                  `<div class="row small" style="padding:4px 0">${C.pos(p)}<span class="grow">${C.pname(p, W.name(p))} <span class="dim">${C.starText(p.ca, p.pos)}</span></span>${dl != null ? `<button class="chip ${p.leaveOut ? 'on' : ''}" data-act="regLeaveOut" data-id="${p.id}">${p.leaveOut ? 'Leaving out' : 'Leave out'}</button>` : ''}</div>`,
              )
              .join('')}</div>`,
        )
        .join('')
    );
  };
  UI.acts.regLeaveOut = (d) => {
    const p = S().players[d.id];
    if (!p) return;
    p.leaveOut = !p.leaveOut;
    UI.save();
    UI.closeSheet();
    UI.acts.regInfo();
  };
})();
