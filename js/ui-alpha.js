// Alpha 1 screens: contract negotiation with clauses and agents, player talks and promises,
// the boardroom, coaching badges, and national team management (call-ups, tactics, qualifiers, finals).
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W,
    UI = FM.UI,
    C = UI.C;
  const esc = U.esc,
    S = () => FM.S,
    P = (id) => FM.S.players[id],
    CL = (id) => FM.clubOf(id);
  const club = () => W.userClub();
  const Co = FM.Contracts,
    Pe = FM.People;
  const withCur = (opts, cur, fmt) =>
    opts.some(([v]) => String(v) === String(cur)) ? opts : opts.concat([[cur, fmt(cur)]]).sort((a, b) => a[0] - b[0]);
  const chipRow = (act, key, cur, opts) =>
    `<div class="chips" style="flex-wrap:wrap;margin-top:6px">${opts.map(([v, l]) => `<button class="chip ${String(cur) === String(v) ? 'on' : ''}" data-act="${act}" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const dots = (n, max) =>
    `<span style="letter-spacing:2px">${'●'.repeat(Math.max(0, n))}${'○'.repeat(Math.max(0, max - n))}</span>`;

  // ======================= Player card: contract, agent, talks =======================
  const origOwn = UI.ownActions;
  UI.ownActions = function (p) {
    const base = origOwn(p);
    if (p.loan) return base;
    const d = p.deal || {},
      ag = Co.agentInfo(p),
      open = Pe.openPromises(p.id);
    const clauses = [
      d.status ? `${D.STATUS[d.status].label}` : '',
      d.release ? `Release clause ${U.money(d.release)}` : '',
      d.app ? `${U.money(d.app)} per appearance` : '',
      d.goal ? `${U.money(d.goal)} per goal` : '',
      d.rise ? `+${Math.round(d.rise * 100)}% a year` : '',
      d.relegCut ? '▼ 25% wage cut if relegated' : '',
    ].filter(Boolean);
    const talk = `<button class="btn sm grow pri" data-act="talk" data-id="${p.id}">Talk</button>`;
    const card = `<div class="card"><div class="row"><div class="h3 grow">Contract</div><span class="small dim">until ${p.contract}</span></div>
      <div class="row small" style="margin-top:6px"><span class="grow muted">Wage</span><b>${U.money(p.wage)}/wk</b></div>
      ${clauses.length ? `<div style="margin-top:6px">${clauses.map((x) => `<span class="trait">${esc(x)}</span>`).join('')}</div>` : '<div class="tiny dim" style="margin-top:6px">No clauses.</div>'}
      <div class="row small" style="margin-top:8px"><span class="grow muted">Agent</span><b data-nolink>${UI.ico(ag.icon)} ${esc(ag.name)}</b></div><div class="tiny dim">${esc(ag.firm)} · ${esc(ag.style)} — ${esc(ag.desc)}</div>
      ${open.length ? `<div class="h3" style="margin-top:10px">Promises</div>${open.map((x) => `<div class="row small" style="margin-top:4px"><span>${UI.ico('handshake')}</span><span class="grow">${esc(Pe.PROMISE[x.type].label)}</span><span class="dim tiny">${esc(Pe.PROMISE[x.type].desc(x))}</span>${Pe.canRenegotiate(x) ? `<button class="btn sm" data-act="renegotiate" data-id="${x.id}" aria-label="New deadline">New deadline</button>` : ''}</div>`).join('')}` : ''}
      ${p.wantsOut ? '<div class="warnline" style="margin-top:8px">He wants to leave the club.</div>' : ''}${p.retiring === S().year ? '<div class="warnline" style="margin-top:8px">He retires at the end of the season.</div>' : ''}</div>`;
    return (
      base.replace(
        '<div class="row pbtns" style="gap:6px;margin-bottom:12px;flex-wrap:wrap">',
        `<div class="row pbtns" style="gap:6px;margin-bottom:12px;flex-wrap:wrap">${talk}`,
      ) + card
    );
  };
  const origReport = UI.reportCard;
  UI.reportCard = function (p, v) {
    let html = origReport(p, v);
    const bits = [];
    if (v.k >= 40 && p.clubId)
      bits.push(
        `<div class="row small" style="margin-top:4px"><span class="grow muted">Release clause ${UI.term('release')}</span><b>${p.deal && p.deal.release ? U.money(p.deal.release) : 'None'}</b></div>`,
      );
    if (v.k >= 30) {
      const ag = Co.agentInfo(p);
      bits.push(
        `<div class="row small" style="margin-top:4px"><span class="grow muted">Agent</span><b>${UI.ico(ag.icon)} ${esc(ag.style)}</b></div>`,
      );
    }
    if (bits.length)
      html = html.replace(
        '<div class="row" style="gap:6px;margin-top:12px;flex-wrap:wrap">',
        bits.join('') + '<div class="row" style="gap:6px;margin-top:12px;flex-wrap:wrap">',
      );
    return html;
  };

  // ---------- Talks ----------
  UI.acts.talk = (d) => {
    const p = P(d.id);
    const opts = Pe.talkOptions(p);
    const f = p.form.length ? U.avg(p.form.slice(-3)).toFixed(1) : '—';
    UI.sheet(
      `<div class="row">${C.pos(p)}<div class="grow"><div class="b">${esc(W.name(p))}</div><div class="tiny dim">${esc(p.personality)} · morale ${UI.moodFace(W.moraleLabel(p.morale)[1])} ${W.moraleLabel(p.morale)[0]} · recent form ${f}</div></div></div>
      <div class="small muted" style="margin:10px 0">Your word matters: kept promises lift morale and trust; broken ones cost both — and the whole dressing room notices. Squad trust <b>${Math.round(S().user.trust ?? 60)}%</b>.</div>
      ${Pe.canTalk(p) ? opts.map((k) => `<button class="card row tap" style="width:100%;text-align:left" data-act="doTalk" data-id="${p.id}" data-k="${k}"><span style="font-size:22px">${UI.ico(Pe.TALKS[k].icon)}</span><div class="grow"><div class="b small">${esc(Pe.TALKS[k].label)}</div>${Pe.PROMISE[k] ? `<div class="tiny dim">Promise: ${esc(Pe.PROMISE[k].desc({ ...{ target: p.season.apps + 4, base: p.season.apps, days: Pe.PROMISE[k].days, status: 'regular' } }))}</div>` : ''}</div></button>`).join('') : '<div class="empty">You spoke to him recently. Give it a few days.</div>'}`,
      { title: 'Talk to player' },
    );
  };
  // A new deadline on a promise (once; it costs a little trust)
  UI.acts.renegotiate = (d) => {
    const r = Pe.renegotiate(d.id);
    UI.toast(r.msg, 4200);
    if (!r.ok) return;
    UI.closeAllSheets();
    UI.save();
    UI.render();
  };
  UI.acts.doTalk = (d) => {
    const r = Pe.talk(d.id, d.k);
    UI.closeAllSheets();
    UI.toast(r.msg, 4200);
    UI.save();
    UI.render();
    if (r.ok) UI.playerSheet(d.id);
  };

  // ======================= Negotiation =======================
  UI.acts.offer = (d) => {
    const p = P(d.id),
      c = club();
    if (p.loan && W.isUser(p.loan.from))
      return UI.toast(`${W.name(p)} is your player, on loan at ${CL(p.clubId).name} until the end of the season.`);
    if (p.loan)
      return UI.toast(
        `${W.name(p)} is on loan at ${CL(p.clubId).name}. Try again when he returns to ${CL(p.loan.from).name}.`,
      );
    const mode =
      p.clubId && !p.loan && FM.Scouting.view(p).rec === 'Loan'
        ? 'loan'
        : p.clubId && FM.Market.canPre(p).ok && !FM.Season.windowOpen()
          ? 'pre' // window shut: a pre-contract is the only way to get him
          : 'transfer';
    UI._offer = {
      pid: p.id,
      mode,
      fee: p.clubId ? FM.Market.feeState(p).ask : 0, // where talks with his club stand
      terms: Co.defaultTerms(p, c, 'transfer'),
      share: 0.5,
      loanFee: 0,
    };
    UI.offerSheet();
  };
  UI.acts.renew = (d) => {
    const p = P(d.id),
      c = club();
    if (p.retiring === S().year) return UI.toast(`${W.short(p)} is retiring at the end of the season.`);
    UI._offer = { pid: p.id, mode: 'renew', fee: 0, terms: Co.defaultTerms(p, c, 'renew') };
    UI.offerSheet();
  };
  const stepBtns = (field, steps) =>
    `<div class="row" style="gap:4px;margin-top:6px;flex-wrap:wrap">${steps.map((st) => `<button class="btn sm" style="flex:1;padding:7px 2px;font-size:12px" data-act="ngStep" data-f="${field}" data-v="${st}">${st > 0 ? '+' : '−'}${U.money(Math.abs(st)).replace('$', '')}</button>`).join('')}</div>`;
  // Sliders for the money terms: the figure follows the thumb, and the sheet is drawn again when it is let go (a drag that
  // redrew the sheet would drop the thumb). Each slider runs from nothing to a sensible ceiling for that term (always above the
  // value it holds), in round steps.
  const niceStep = (max) => {
    const raw = Math.max(1, max / 200),
      p = Math.pow(10, Math.floor(Math.log10(raw))),
      m = raw / p;
    return Math.max(1, p * (m < 2 ? 1 : m < 5 ? 2 : 5));
  };
  const ceilFor = (field, val) => {
    const o = UI._offer,
      p = P(o.pid),
      t = o.terms || {},
      w = Math.max(t.wage || 0, p.wage || 0, 1000);
    const need =
      (!['fee', 'loanFee'].includes(field) && Co.wageNeeded(p, club(), t, o.mode === 'renew' ? 'renew' : 'transfer')) ||
      0;
    const base = {
      fee: Math.max(FM.Transfers.userAsk(p) * 2.5, 1e5),
      loanFee: Math.max(p.value * 0.3, 1e5),
      wage: Math.max(p.wage * 3, need * 2, 5000),
      bonus: w * 52,
      app: w * 1.5,
      goal: w * 3,
      release: Math.max(p.value * 8, 1e6),
    }[field];
    return Math.max(base || 1000, val);
  };
  const slideIn = (field, val, max, step, fmt, id, min = 0) =>
    `<div class="row" style="gap:8px;margin-top:6px"><input type="range" min="${min}" max="${Math.ceil(max / step) * step}" step="${step}" value="${val}" data-input="ngNum" data-f="${field}" data-fmt="${fmt}" ${id ? `data-l="${id}"` : ''} aria-label="${field}" style="flex:1;min-width:0;height:44px"><b ${id ? `id="${id}"` : ''} style="min-width:78px;text-align:right">${fmt === 'years' ? val + (val === 1 ? ' year' : ' years') : fmt === 'pct' ? '+' + val + '%' : U.money(val)}</b></div>`;
  const numIn = (field, val, id) => {
    const max = ceilFor(field, val);
    return slideIn(field, val, max, niceStep(max), 'money', id);
  };
  const plainIn = (field, val, min, max) =>
    slideIn(field, val, max, 1, field === 'years' ? 'years' : 'pct', 'ngl_' + field, min);
  const custom = (field, val) => numIn(field, val, 'ng_' + field);
  UI.offerSheet = function (msg) {
    const o = UI._offer,
      p = P(o.pid),
      c = club(),
      T = FM.Transfers;
    const renew = o.mode === 'renew';
    const loanable = !renew && p.clubId && !p.loan;
    const dir = FM.Staff.get('director'),
      ag = Co.agentInfo(p),
      pat = Co.patience(p);
    // Pre-contract: a player in the final season of his deal can agree now to join on a free in the summer
    const preOk = !renew && p.clubId && FM.Market.canPre(p).ok;
    const modes = [
      ['transfer', 'Permanent'],
      ...(loanable ? [['loan', 'Loan']] : []),
      ...(preOk ? [['pre', 'Pre-contract']] : []),
    ];
    const tabs =
      modes.length > 1
        ? `<div class="seg" style="margin:10px 0">${modes
            .map(
              ([k, l]) => `<button class="${o.mode === k ? 'on' : ''}" data-act="ofMode" data-v="${k}">${l}</button>`,
            )
            .join(
              '',
            )}</div>${o.mode === 'pre' ? `<div class="tiny dim" style="margin:-4px 2px 8px">No fee: his contract ends this summer and he joins you then. Other clubs may be after him too. ${UI.term('precontract')}</div>` : ''}`
        : '';
    let body = '';
    if (o.mode === 'loan') {
      body = `<div class="h3" style="margin-top:12px">Share of wages you pay ${UI.term('wageshare')}</div>${chipRow(
        'ofSet',
        'share',
        o.share,
        [
          [0.25, '25%'],
          [0.5, '50%'],
          [0.75, '75%'],
          [1, '100%'],
        ],
      )}
        <div class="small dim" style="margin-top:6px">That's ${U.money(p.wage * o.share)}/wk of his ${U.money(p.wage)}/wk.</div>
        <div class="row" style="margin-top:14px"><div class="h3 grow">Loan fee (optional)</div></div>
        ${numIn('loanFee', o.loanFee, 'ngLoanFee')}${stepBtns('loanFee', [-1e5, -1e4, 1e4, 1e5])}
        <div class="small dim" style="margin-top:6px">A fee of ~5% of his value (${U.money(p.value * 0.05)}) makes his club more flexible on wages. He returns at the end of the season.</div>`;
    } else {
      const t = o.terms,
        mode = renew ? 'renew' : 'transfer';
      const ev = Co.evaluate(p, c, t, mode);
      const need = Co.wageNeeded(p, c, t, mode);
      const pct = ev.hard ? 0 : U.clamp(Math.round((ev.value / ev.need) * 100), 0, 100);
      const clause = p.clubId && !renew && p.deal && p.deal.release;
      const fee =
        !renew && p.clubId && o.mode !== 'pre'
          ? `<div class="row" style="margin-top:12px"><div class="h3 grow">Transfer fee</div><span class="tiny dim">asking ~${U.money(T.userAsk(p))}</span></div>
          ${numIn('fee', o.fee, 'ngFee')}${stepBtns('fee', [-1e6, -1e5, -1e4, 1e4, 1e5, 1e6])}
          ${clause ? `<div class="tiny" style="margin-top:6px;color:var(--acc2)">Release clause ${U.money(clause)} — pay it and ${esc(S().clubs[p.clubId].name)} can't refuse. <button class="btn sm" data-act="ngClause">Pay clause</button></div>` : ''}
          ${dealBlock(o, p)}`
          : '';
      const w = p.wage;
      const cost = Co.costPlan(p, c, t, renew || o.mode === 'pre' ? 0 : o.fee, mode);
      body = `${fee}
        <div class="row" style="margin-top:14px"><div class="h3 grow">Weekly wage</div><span class="tiny dim">${need == null ? '' : `needs ~${U.money(need)} with these terms`}</span></div>
        ${numIn('wage', t.wage, 'ngWage')}${stepBtns('wage', [-1000, -250, -50, 50, 250, 1000])}${(() => {
          const n = FM.Reg.real() ? FM.Reg.mlsNote(c, p, t.wage * D.WAGE_WEEKS, renew) : '';
          return n ? `<div class="tiny dim" style="margin-top:6px">${esc(n)}</div>` : '';
        })()}
        <div class="h3" style="margin-top:14px">${renew ? 'Extend by' : 'Contract length'}</div>${chipRow(
          'ngSet',
          'years',
          t.years,
          [1, 2, 3, 4, 5].map((y) => [
            y,
            renew ? `+${y} (to ${Co.renewedUntil(p.contract, y)})` : `${y} yr${y > 1 ? 's' : ''}`,
          ]),
        )}${plainIn('years', t.years, 1, 6, t.years === 1 ? 'year' : 'years')}
        <div class="h3" style="margin-top:12px">Squad status <span class="tiny dim">(he expects: ${esc(D.STATUS[ev.expSt || Co.expectedStatus(p, c)].label.toLowerCase())})</span></div>${chipRow(
          'ngSet',
          'status',
          t.status,
          Co.STATUS_ORDER.map((k) => [k, D.STATUS[k].label]),
        )}
        <div class="h3" style="margin-top:12px">Signing-on fee</div>${chipRow('ngSet', 'bonus', t.bonus, withCur([[0, 'None'], ...[4, 10, 26].map((k) => [U.roundMoney((w || t.wage) * k), U.money(U.roundMoney((w || t.wage) * k))])], t.bonus, U.money))}${custom('bonus', t.bonus)}
        <div class="h3" style="margin-top:12px">Appearance fee</div>${chipRow('ngSet', 'app', t.app, withCur([[0, 'None'], ...[0.1, 0.25, 0.5].map((f) => [Math.round((t.wage * f) / 50) * 50, U.money(Math.round((t.wage * f) / 50) * 50)])], t.app, U.money))}${custom('app', t.app)}
        ${['ST', 'W', 'WM', 'AM', 'CM'].includes(p.pos) ? `<div class="h3" style="margin-top:12px">Goal bonus</div>${chipRow('ngSet', 'goal', t.goal, withCur([[0, 'None'], ...[0.25, 0.5, 1].map((f) => [Math.round((t.wage * f) / 50) * 50, U.money(Math.round((t.wage * f) / 50) * 50)])], t.goal, U.money))}${custom('goal', t.goal)}` : ''}
        <div class="h3" style="margin-top:12px">Release clause ${UI.term('release')}</div>${chipRow('ngSet', 'release', t.release, withCur([[0, 'None'], ...[1.5, 2.5, 4].map((f) => [U.roundMoney(p.value * f), `${U.money(p.value * f)}`])], t.release, U.money))}${custom('release', t.release)}
        <div class="h3" style="margin-top:12px">Yearly wage rise</div>${chipRow(
          'ngSet',
          'rise',
          t.rise,
          withCur(
            [
              [0, 'None'],
              [0.05, '+5%'],
              [0.1, '+10%'],
            ],
            t.rise,
            (v) => `+${Math.round(v * 100)}%`,
          ),
        )}${plainIn('rise', Math.round((t.rise || 0) * 100), 0, 50, '% a year')}
        ${FM.Season.isClosed(c.comp) ? '' : `<div class="row" style="margin-top:12px"><div class="grow"><div class="h3">Relegation wage cut</div><div class="tiny dim">Wage drops 25% if we go down</div></div><button class="btn sm ${t.relegCut ? 'pri' : ''}" data-act="ngToggle">${t.relegCut ? 'Included' : 'Off'}</button></div>`}
        <div class="card flat" style="margin-top:14px"><div class="row small"><span class="grow">Package vs his demands</span><b style="color:${ev.ok ? 'var(--good)' : pct >= 90 ? 'var(--warn)' : 'var(--bad)'}">${ev.hard ? 'Refuses the role' : ev.ok ? 'Acceptable' : pct + '%'}</b></div>${C.bar(pct, ev.ok ? 'var(--good)' : pct >= 90 ? 'var(--warn)' : 'var(--bad)')}
          <div class="small" style="margin-top:8px"><b>This deal:</b> ${U.money(cost.first)}/yr in wages, ${renew ? 'adding' : ''} ${Math.round(cost.share * 100)}% ${renew ? 'to' : 'of'} your wage bill, ${U.money(cost.total)} over the contract${!renew && o.mode !== 'pre' && o.fee ? ` plus the ${U.money(o.fee)} fee` : ''}</div>
          <table class="t" style="margin-top:6px"><tr><th class="l">Season</th><th>Wages</th><th>Bonuses &amp; fees</th><th>Total</th></tr>${cost.rows.map((r) => `<tr><td class="l">${esc(r.label)}</td><td>${U.money(r.wages)}</td><td>${r.extras ? U.money(r.extras) : '—'}</td><td class="b">${U.money(r.total)}</td></tr>`).join('')}</table>
          <div class="tiny dim" style="margin-top:6px">Bonuses are what he'd earn at his expected appearances and goals; the first season includes the agent's fee (${Math.round(Co.agentInfo(p).fee * 100)}% of the first year's wages, ${D.WAGE_WEEKS} pay weeks: ${U.money(Co.agentFee(p, o.fee, t.wage, mode))}). Your wage bill would be ${Math.round(cost.ratio * 100)}% of revenue${(() => {
            const wo = FM.Board.list(c).find((x) => x.id === 'wages');
            return wo && cost.ratio > wo.limit
              ? ` — past the ${Math.round(wo.limit * 100)}% the board set as an objective`
              : '';
          })()}${cost.ratio >= FM.Finance.LIMIT.cut ? ` — over the ${Math.round(FM.Finance.LIMIT.cut * 100)}% where the board cut budgets` : ''}.${t.release ? ` A club paying ${U.money(t.release)} can take him.` : ''}</div></div>`;
    }
    const rivals = !renew && o.mode !== 'loan' ? FM.Market.rivals(p) : [];
    const reg = !renew ? (FM.Reg.real() ? FM.Reg.canSign(c, p, undefined, true) : FM.Reg.policy(c, p)) : { ok: true };
    const extraLines = `${rivals.length ? `<div class="warnline" style="margin-top:10px">Also in for him: <b>${rivals.map((x) => esc(x.name)).join(', ')}</b>. Once everything is agreed he'll weigh up the league, the club, playing time, wages and home.</div>` : ''}${reg.ok ? (reg.warn ? `<div class="warnline" style="margin-top:10px;color:var(--warn)">${esc(reg.warn)} You can still sign him: the squad is registered within the rules at the deadline, and whoever is over a limit is left out until the next window closes.</div>` : '') : `<div class="warnline" style="margin-top:10px;color:var(--bad)">${esc(reg.why)}</div>`}`;
    const agentBtn =
      o.counterTerms && o.mode !== 'loan'
        ? `<button class="btn block" style="margin-top:10px" data-act="ngAgentTerms">Take the agent's proposal: ${U.money(o.counterTerms.wage)}/wk, rest unchanged</button>`
        : '';
    const cashBtn =
      o.cashTerms && o.mode !== 'loan'
        ? `<button class="btn block" style="margin-top:10px" data-act="ngCashTerms">Or the agent's other version: ${U.money(o.cashTerms.wage)}/wk with a ${U.money(o.cashTerms.bonus)} signing-on fee</button>`
        : '';
    const html = `<div class="row">${C.pos(p)}<div class="grow b">${esc(W.name(p))} <span class="dim small">${W.age(p)}</span></div>${p.clubId && !renew ? C.crest(CL(p.clubId), 26) : renew ? '<span class="pill acc">Renewal</span>' : '<span class="pill">Free agent</span>'}</div>
      <div class="small dim" style="margin-top:6px">${renew ? `Current: ${U.money(p.wage)}/wk until ${p.contract}` : `Budget ${U.money(c.budget)} · Window ${FM.Season.windowOpen() ? '<b style="color:var(--acc)">open</b>' : '<b style="color:var(--bad)">closed</b>'}`}${dir.vacant ? '' : ` · ${esc(dir.fn + ' ' + dir.ln)} negotiating (${U.staffText(dir.ability)})`}</div>
      <div class="card flat row" style="margin-top:10px;padding:10px 12px"><span style="font-size:22px">${UI.ico(ag.icon)}</span><div class="grow"><div class="small b" data-nolink>${esc(ag.name)} · ${esc(ag.firm)}</div><div class="tiny dim">${esc(ag.style)} — ${esc(ag.desc)} Agent fee ${Math.round(ag.fee * 100)}%.</div></div><div class="tiny dim" style="text-align:right">Patience<br>${Co.blocked(p) ? '<b style="color:var(--bad)">Walked out</b>' : dots(pat.left, ag.patience)}</div></div>
      ${o.mode !== 'loan' ? talksLine(p) : ''}${extraLines}${tabs}${body}
      ${msg ? `<div class="reply" style="margin-top:12px">${esc(msg)}</div>` : ''}${o.mode !== 'loan' && o.mode !== 'pre' ? momentCard(p) : ''}${agentBtn}${cashBtn}
      <button class="btn pri block" style="margin-top:16px" data-act="submitOffer">${o.mode === 'loan' ? 'Propose loan' : o.mode === 'pre' ? 'Offer pre-contract' : renew ? 'Offer new contract' : p.clubId ? 'Submit offer' : 'Offer contract'}</button>`;
    if (document.querySelector('.sheet-wrap .offer-sheet')) {
      const b = document.querySelector('.sheet-wrap:last-child .sh-body');
      const y = b ? b.scrollTop : 0;
      UI.refreshSheet(`<div class="offer-sheet">${html}</div>`);
      if (b) b.scrollTop = y;
    } else UI.sheet(`<div class="offer-sheet">${html}</div>`, { title: renew ? 'Contract talks' : 'Negotiation' });
  };
  // The agent says another club has offered more: three ways to answer
  const momentCard = (p) => {
    const m = Co.moment(p);
    if (!m) return '';
    const btn = (k, label, cls = '') =>
      `<button class="btn block ${cls}" style="margin-top:8px;min-height:44px" data-act="ngMoment" data-v="${k}">${label}</button>`;
    return `<div class="card" style="margin-top:12px;border-color:var(--warn)"><div class="h3">Another offer on the table</div><div class="small" style="margin-top:4px">"${m.who ? esc(m.who) : 'Another club'} will pay him ${U.money(m.claim)} a week. What are you going to do?"</div>${btn('match', `Match it: ${U.money(m.claim)}/wk`, 'pri')}${btn('bluff', 'Call the bluff')}${btn('walk', 'Walk away')}</div>`;
  };
  UI.acts.ngMoment = (d) => {
    const o = UI._offer,
      r = Co.answerMoment(P(o.pid), o.terms, d.v);
    o.counterTerms = o.cashTerms = null;
    if (r.terms) {
      o.terms = r.terms;
      return UI.acts.submitOffer();
    }
    UI.save();
    UI.offerSheet(r.msg);
  };
  // What happened in earlier rounds of these talks
  const talksLine = (p) => {
    const log = Co.talksSoFar(p);
    if (!log) return '';
    const first = log[0].gap,
      last = log[log.length - 1];
    const closed = first > 0 ? Math.round((1 - last.gap / first) * 100) : 0;
    return `<div class="warnline" style="margin-top:10px">${log.length} offer${log.length === 1 ? '' : 's'} so far · last time the agent wanted <b>${U.money(last.need)}/wk</b> (you offered ${U.money(last.wage)})${log.length > 1 ? ` · gap ${U.money(first)} → ${U.money(last.gap)}${closed > 0 ? ` (${closed}% closed)` : ''}` : ''}</div>`;
  };
  // How the fee is paid (permanent transfers): instalments, an add-on, a sell-on clause for the seller
  const dealOf = (o) =>
    o.deal && (o.deal.inst > 1 || o.deal.addPct || o.deal.sellOn)
      ? {
          inst: o.deal.inst,
          addOn: o.deal.addPct ? U.roundMoney(o.fee * o.deal.addPct) : 0,
          addApps: 25,
          sellOn: o.deal.sellOn,
        }
      : null;
  function dealBlock(o, p) {
    const d = (o.deal = o.deal || { inst: 1, addPct: 0, sellOn: 0 }),
      deal = dealOf(o),
      seller = S().clubs[p.clubId];
    const st = FM.Market.feeState(p),
      worth = FM.Market.dealValue(p, o.fee, deal);
    return `<div class="h3" style="margin-top:12px">How you pay</div>${chipRow('ofDeal', 'inst', d.inst, [
      [1, 'Up front'],
      [2, '2 yearly instalments'],
      [3, '3 yearly instalments'],
    ])}
      <div class="h3" style="margin-top:12px">Add-on <span class="tiny dim">(paid if he makes 25 appearances for you)</span></div>${chipRow(
        'ofDeal',
        'addPct',
        d.addPct,
        [[0, 'None'], ...[0.1, 0.2].map((f) => [f, `+${U.money(U.roundMoney(o.fee * f))}`])],
      )}
      <div class="h3" style="margin-top:12px">Sell-on for ${esc(seller.name)} <span class="tiny dim">(their share of his next fee)</span> ${UI.term('sellon')}</div>${chipRow(
        'ofDeal',
        'sellOn',
        d.sellOn,
        [
          [0, 'None'],
          [0.1, '10%'],
          [0.2, '20%'],
        ],
      )}
      ${deal && (deal.inst > 1 || deal.addOn) ? `<div class="small" style="margin-top:8px">Total fee ${U.money(o.fee)}: ${U.money(FM.Market.cashNow(o.fee, deal))} now${deal.inst > 1 ? ` + ${deal.inst - 1} × ${U.money(FM.Market.instPart(o.fee, deal))} a year apart` : ''}${deal.addOn ? `, plus up to ${U.money(deal.addOn)} in add-ons (${U.money(o.fee + deal.addOn)} at most)` : ''}</div>` : ''}
      <div class="tiny dim" style="margin-top:8px">Worth ${U.money(worth)} to ${esc(seller.name)} today${st ? ` · they want ${U.money(st.ask)}${st.rounds ? ` (after ${st.rounds} counter${st.rounds === 1 ? '' : 's'})` : ''}` : ''}. Money later is worth less to them; add-ons count for half, a sell-on more on a young player.${deal ? ` You pay: ${FM.Market.describeDeal(o.fee, deal)}.` : ''}</div>`;
  }
  UI.acts.ofDeal = (d) => {
    const o = UI._offer;
    o.deal = o.deal || { inst: 1, addPct: 0, sellOn: 0 };
    o.deal[d.k] = +d.v;
    UI.offerSheet();
  };
  UI.acts.ngAgentTerms = () => {
    const o = UI._offer;
    if (o.counterTerms) o.terms = { ...o.counterTerms };
    o.counterTerms = o.cashTerms = null;
    UI.offerSheet();
  };
  UI.acts.ngCashTerms = () => {
    const o = UI._offer;
    if (o.cashTerms) o.terms = { ...o.cashTerms };
    o.counterTerms = o.cashTerms = null;
    UI.offerSheet();
  };
  UI.acts.ofMode = (d) => {
    UI._offer.mode = d.v;
    UI.offerSheet();
  };
  UI.acts.ofSet = (d) => {
    UI._offer[d.k] = +d.v;
    UI.offerSheet();
  };
  UI.acts.ngSet = (d) => {
    const t = UI._offer.terms;
    t[d.k] = d.k === 'status' ? d.v : +d.v;
    UI.offerSheet();
  };
  UI.acts.ngToggle = () => {
    const t = UI._offer.terms;
    t.relegCut = !t.relegCut;
    UI.offerSheet();
  };
  UI.acts.ngClause = () => {
    const o = UI._offer,
      p = P(o.pid);
    o.fee = p.deal.release;
    UI.offerSheet();
  };
  const TERM_FIELDS = ['wage', 'bonus', 'app', 'goal', 'release'];
  const field = (o, f) => (TERM_FIELDS.includes(f) ? [o.terms, f] : [o, f]);
  UI.acts.ngStep = (d) => {
    const [obj, k] = field(UI._offer, d.f);
    obj[k] = Math.max(0, obj[k] + +d.v);
    UI.offerSheet();
  };
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el && el.type === 'range' && el.dataset && el.dataset.input === 'ngNum' && UI._offer) UI.offerSheet();
  });
  UI.acts.ngNum = (d, el) => {
    const o = UI._offer;
    let shown;
    if (d.f === 'years') {
      o.terms.years = U.clamp(Math.round(+el.value || 1), 1, 6);
      shown = o.terms.years + (o.terms.years === 1 ? ' year' : ' years');
    } else if (d.f === 'rise') {
      o.terms.rise = U.clamp(Math.round(+el.value || 0), 0, 50) / 100;
      shown = '+' + Math.round(o.terms.rise * 100) + '%';
    } else {
      const [obj, k] = field(o, d.f);
      obj[k] = Math.max(0, Math.round(+el.value || 0));
      shown = U.money(obj[k]);
    }
    const lab = document.getElementById(el.dataset.l || '');
    if (lab) lab.textContent = shown;
    if (el.type === 'range') return; // (the sheet is drawn again when the slider is let go: see the change listener below)
    clearTimeout(UI._ngT);
    UI._ngT = setTimeout(() => {
      const pos = el.selectionStart;
      UI.offerSheet();
      const n = document.querySelector(`.offer-sheet [data-f="${d.f}"]`);
      if (n) {
        n.focus();
        try {
          n.setSelectionRange(pos, pos);
        } catch (e) {}
      }
    }, 700);
  };
  UI.acts.submitOffer = () => {
    const o = UI._offer,
      p = P(o.pid);
    const r =
      o.mode === 'loan'
        ? FM.Transfers.loanOffer(o.pid, o.share, o.loanFee)
        : o.mode === 'pre'
          ? FM.Market.preContract(o.pid, { ...o.terms })
          : o.mode === 'renew'
            ? Co.renewOffer(o.pid, { ...o.terms })
            : Co.transferOffer(o.pid, p.clubId ? o.fee : 0, { ...o.terms }, dealOf(o));
    if (r.ok || r.lost) {
      UI.closeAllSheets();
      UI.toast(r.msg, r.lost ? 5000 : 4000);
      UI.save();
      UI.render();
      return;
    }
    // (a refusal that says he will not hear of a move yet is kept in the feed, as well as said in the sheet)
    if (r.block)
      FM.News.add({
        type: 'club',
        title: `${FM.W.short(p)}: no offer possible yet`,
        body: r.msg,
        pid: p.id,
        clubId: p.clubId,
      });
    o.counterTerms = r.terms || null;
    o.cashTerms = r.cashTerms || null;
    if (r.counter) {
      if (o.mode === 'loan') o.share = r.counter;
      else o.fee = r.counter;
    }
    UI.offerSheet(r.msg);
  };

  // ======================= Scout reports: dismiss =======================
  UI.acts.dismissReport = (d) => {
    FM.Scouting.dismiss(d.id);
    UI.save();
    if (document.querySelector('.sheet-wrap')) UI.closeAllSheets();
    UI.render();
    UI.toast('Report dismissed — scouts will leave him alone unless you ask');
  };
  UI.acts.restoreReport = (d) => {
    FM.Scouting.restore(d.id);
    UI.save();
    UI.render();
    UI.toast('Report restored');
  };
  UI.acts.rfDismissed = () => {
    UI._rf.dismissed = !UI._rf.dismissed;
    UI.render();
  };
  UI.acts.dismissWeak = () => {
    const s = S();
    let n = 0;
    Object.keys(s.user.reports).forEach((id) => {
      const p = P(id);
      if (!p || W.ownPlayer(p)) return;
      if (['C', 'D'].includes(FM.Scouting.view(p).grade)) {
        FM.Scouting.dismiss(id);
        n++;
      }
    });
    UI.save();
    UI.render();
    UI.toast(`${n} report${n === 1 ? '' : 's'} dismissed`);
  };
  const origReport2 = UI.reportCard;
  UI.reportCard = function (p, v) {
    const html = origReport2(p, v);
    return S().user.reports[p.id]
      ? html.replace(
          /<\/div>$/,
          `<button class="btn sm block" style="margin-top:8px" data-act="dismissReport" data-id="${p.id}">Dismiss report</button></div>`,
        )
      : html;
  };

  // ======================= Home icon jumps to what needs attention =======================
  UI.pendingNews = () => S().news.filter(FM.News.isOpen);
  UI.acts.tab = (d) => {
    const pend = d.tab === 'home' ? UI.pendingNews() : [];
    if (!pend.length) return UI.go(d.tab);
    UI.sub.feed = W.employed() ? 'reply' : 'all';
    UI.go('home');
    const n = pend[0];
    const el = document.querySelector(`#main [data-nid="${n.id}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.classList.add('attn');
    } else UI.sheet(`<div class="attn-sheet">${UI.newsCard(n)}</div>`, { title: 'Needs your attention' });
  };
  // Answering from the attention sheet closes it
  ['press', 'bid', 'meet', 'medical'].forEach((k) => {
    const f = UI.acts[k];
    UI.acts[k] = (d, el, e) => {
      const inSheet = el && el.closest('.attn-sheet');
      f(d, el, e);
      if (inSheet) UI.closeSheet();
    };
  });

  // ======================= Team overview (from league and group tables) =======================
  UI.acts.clubView = (d) => UI.clubSheet(d.id);
  // The club's seasons from the archive: league, position, record, goals, points, and what it won, went up or down; and
  // under each season its manager, top scorer and cup runs (kept from the season the game began recording them)
  UI.clubSeasons = function (id) {
    const s = S(),
      rows = [];
    for (const e of (s.archive || []).slice().reverse()) {
      let line = null;
      for (const cid in e.comps || {}) {
        const c = e.comps[cid],
          i = (c.table || []).findIndex((r) => r.id === id);
        if (i < 0) continue;
        line = { e, c, pos: i + 1, r: c.table[i], cid };
        break;
      }
      if (!line) continue;
      const tn = (line.c.torneos || []).map((t, k) => (t.champion === id ? t.name : '')).filter(Boolean);
      const won = Object.values(e.cups || {})
        .filter((x) => x.winner === id)
        .map((x) => x.name);
      if (line.c.champion === id || (line.c.champions || []).includes(id))
        won.unshift(tn.length ? `${line.c.name} (${tn.join(' and ')})` : line.c.name);
      if (line.c.shield === id) won.push("Supporters' Shield");
      const move = (e.promoted || []).includes(id) ? '▲' : (e.relegated || []).includes(id) ? '▼' : '';
      const info = e.clubInfo && e.clubInfo[id];
      rows.push({ e, ...line, won, move, info });
    }
    return rows;
  };
  // League finishes over the years, first place at the top; a dashed line where a lower division begins
  const positionChart = function (rows) {
    if (rows.length < 3) return '';
    const { points, lines } = W.pyramidPath(rows),
      worst = Math.max(10, ...points.map((p) => p.place), ...lines.map((l) => l.at + 1));
    const X = (i) => Math.round((8 + (i / (points.length - 1)) * 304) * 10) / 10,
      Y = (v) => Math.round((8 + ((v - 1) / (worst - 1)) * 96) * 10) / 10;
    const best = points.reduce((a, b) => (b.place < a.place ? b : a)),
      year = (p) => esc(p.row.e.label || String(p.row.e.year));
    return `<svg viewBox="0 0 320 112" role="img" aria-label="League finishes from ${year(points[0])} to ${year(points[points.length - 1])}; best ${U.ordinal(best.pos)} in ${year(best)}" style="width:100%;height:auto;margin-top:8px;display:block">
      <line x1="8" x2="312" y1="${Y(1)}" y2="${Y(1)}" stroke="var(--line)" stroke-width="1"/>
      ${lines.map((l) => `<line x1="8" x2="312" y1="${Y(l.at)}" y2="${Y(l.at)}" stroke="var(--line)" stroke-width="1" stroke-dasharray="4 4"/>`).join('')}
      <polyline points="${points.map((p, i) => `${X(i)},${Y(p.place)}`).join(' ')}" fill="none" stroke="var(--acc2)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${points.map((p, i) => (p.row.won.length ? `<circle cx="${X(i)}" cy="${Y(p.place)}" r="4" fill="var(--warn)" stroke="var(--card)" stroke-width="2"/>` : '')).join('')}
    </svg><div class="row tiny dim" style="margin-top:4px"><span class="grow">${year(points[0])}</span><span>${year(points[points.length - 1])}</span></div>
    <div class="tiny dim" style="margin:4px 0 2px">Higher is better. Best: ${U.ordinal(best.pos)} in ${year(best)}.${lines.length ? ' Dashed lines mark the lower divisions.' : ''}${points.some((p) => p.row.won.length) ? ' Gold dots are seasons with a trophy.' : ''}</div>`;
  };
  UI.clubSeasonsCard = function (id, all) {
    const rows = UI.clubSeasons(id);
    if (!rows.length) return '';
    const lines = (all ? rows : rows.slice(0, 8)).map(
      ({ e, c, pos, r, won, move, info, cid }) =>
        `<tr class="tap" data-act="seasonTable" data-y="${e.year}" data-cid="${esc(cid)}" data-id="${id}" style="height:44px"><td class="l">${esc(e.label || String(e.year))}</td><td class="l"><span class="ellip" style="max-width:120px;display:inline-block">${esc(c.name)}</span></td><td>${U.ordinal(pos)}${move}</td><td style="white-space:nowrap">${r.w != null ? `${r.w}-${r.d}-${r.l}` : '—'}</td><td style="white-space:nowrap">${r.gf != null ? `${r.gf}–${r.ga}` : '—'}</td><td class="b">${r.pts}</td></tr>${
          won.length || info
            ? `<tr><td colspan="6" class="l tiny dim" style="padding:0 0 6px">${[
                won.length ? `${esc(won.join(', '))}` : '',
                info && info.m ? `Manager ${esc(info.m)}` : '',
                info && info.t ? `${esc(info.t[0])} ${info.t[1]}` : '',
                info && info.a ? `${esc(info.a[0])} ${U.plural(info.a[1], 'app')}` : '',
                ...((info && info.c) || []).map(([n, run]) => `${esc(n)}: ${esc(run)}`),
              ]
                .filter(Boolean)
                .join(' · ')}</td></tr>`
            : ''
        }`,
    );
    const titles = rows.filter((x) => x.won.length).length;
    return `<div class="card"><div class="h3">Season by season</div><div class="tiny dim" style="margin-top:2px">${rows.length} season${rows.length === 1 ? '' : 's'} on record${titles ? ` · ${titles} with a trophy` : ''}</div>${positionChart(rows)}<div class="tiny dim" style="margin-top:6px">Tap a season for its table.</div><table class="t" style="margin-top:4px"><tr><th class="l">Season</th><th class="l">League</th><th>Pos</th><th style="white-space:nowrap">W-D-L</th><th style="white-space:nowrap">GF–GA</th><th>Pts</th></tr>${lines.join('')}</table>${!all && rows.length > 8 ? `<button class="btn sm block" style="margin-top:8px" data-act="clubHistory" data-id="${id}">All ${U.plural(rows.length, 'season')}</button>` : ''}</div>`;
  };
  // The club's all-time leaders, from the squad, those who have retired and the club's legends: the top five scorers and
  // appearance makers, with the years they played and (for the current squad) how far from the next one up
  // The squad by how each player came: home-grown first, then the buys (dearest first), frees, loans and the rest
  const HOW = [
    ['academy', 'Academy'],
    ['bought', 'Bought'],
    ['free', 'Free transfers'],
    ['loan', 'On loan'],
    ['moved', 'Joined, fee not known'],
    ['early', 'Here from the start'],
  ];
  UI.squadBuiltCard = function (id) {
    const sq = W.squad(id)
      .filter((p) => !p.team)
      .map((p) => ({ p, how: W.howJoined(p, id) }));
    if (!sq.length) return '';
    const note = (h) =>
      h.k === 'loan'
        ? S().clubs[h.from]
          ? `from ${esc(S().clubs[h.from].name)}`
          : ''
        : h.k === 'bought'
          ? `${U.money(h.fee)} · ${h.year}`
          : h.year && h.k !== 'early'
            ? String(h.year)
            : '';
    const groups = HOW.map(([k, label]) => ({
      label,
      list: sq.filter((x) => x.how.k === k).sort((a, b) => (b.how.fee || 0) - (a.how.fee || 0) || b.p.ca - a.p.ca),
    })).filter((g) => g.list.length);
    return `<div class="card"><div class="h3">How this squad was built</div>${groups
      .map(
        (g) =>
          `<details style="border-top:1px solid var(--line);margin-top:6px"><summary class="row small" style="min-height:44px;cursor:pointer"><span class="grow b">${esc(g.label)}</span><b>${g.list.length}</b></summary>${g.list
            .map(
              ({ p, how }) =>
                `<div class="row small tap" data-act="player" data-id="${p.id}" style="min-height:44px;gap:8px">${C.flag(p.nat)}<span class="grow ellip">${esc(W.name(p))} <span class="dim">${p.pos}</span></span><span class="dim tiny">${note(how)}</span></div>`,
            )
            .join('')}</details>`,
      )
      .join('')}</div>`;
  };
  UI.clubLegendsCard = function (id) {
    const at = FM.Records.allTime(id);
    if (!at.all.length) return '';
    const five = (title, list, val, unit, plain) => {
      const top = list.slice(0, 5);
      return `<div class="small b dim" style="margin:10px 0 2px">${title}</div>${top
        .map((x, i) => {
          const live = x.id && S().players[x.id] && S().players[x.id].clubId === id;
          const chase =
            live && i > 0 ? ` · ${val(top[i - 1]) - val(x) + 1} to pass ${esc(top[i - 1].name.split(' ').pop())}` : '';
          return `<div class="row small" style="padding:5px 0;border-top:1px solid var(--line)"><span class="dim" style="width:18px">${i + 1}</span><div class="grow" style="min-width:0"><div class="b row ${x.id && S().players[x.id] ? 'tap' : ''}" style="gap:6px;min-width:0" ${x.id && S().players[x.id] ? `data-act="player" data-id="${x.id}"` : ''}><span class="ellip">${esc(x.name)}</span>${live ? '<span class="pill acc" style="flex:none">Squad</span>' : ''}</div>${plain ? '' : `<div class="tiny dim">${esc(x.pos || '')}${x.era ? ' · ' + esc(x.era) : ''}${chase}</div>`}</div><b>${val(x)} ${unit}</b></div>`;
        })
        .join('')}`;
    };
    const caps = FM.Records.captains(id);
    const captains = caps.length
      ? `<div class="small b dim" style="margin:10px 0 2px">LONGEST-SERVING CAPTAINS</div>${caps
          .map(
            (r, i) =>
              `<div class="row small" style="padding:5px 0;border-top:1px solid var(--line)"><span class="dim" style="width:18px">${i + 1}</span><div class="grow" style="min-width:0"><div class="b ellip">${esc(r.name)}${r.done ? '' : ' <span class="pill acc">Captain now</span>'}</div><div class="tiny dim">${r.from}–${r.to}</div></div><b>${r.n}</b><span class="dim tiny" style="margin-left:4px">${r.n === 1 ? 'year' : 'years'}</span></div>`,
          )
          .join('')}`
      : '';
    // the armband season by season (as far back as the club's record of it goes)
    const reigns = ((S().clubs[id] || {}).capt || []).slice().sort((a, b) => b.from - a.from || b.to - a.to);
    const timeline =
      reigns.length > 1
        ? `<div class="small b dim" style="margin:10px 0 2px">CAPTAINS, SEASON BY SEASON</div>${reigns
            .map(
              (r) =>
                `<div class="row small" style="padding:5px 0;border-top:1px solid var(--line)"><span class="dim" style="width:92px">${r.from === r.to ? r.from : `${r.from}–${r.to}`}</span><span class="grow ellip">${esc(r.name)}</span></div>`,
            )
            .join('')}`
        : '';
    return `<div class="card"><div class="h3">Club legends</div>${five('TOP SCORERS', at.scorers, (x) => x.goals, 'goals')}${five('MOST APPEARANCES', at.apps, (x) => x.apps, 'games', true)}${captains}${timeline}</div>`;
  };
  // One season's final table from the archive, the club picked out
  UI.acts.seasonTable = (d) => {
    const e = (S().archive || []).find((x) => x.year === +d.y),
      c = e && e.comps && e.comps[d.cid];
    if (!c || !c.table) return;
    const rows = c.table
      .map(
        (r, i) =>
          `<tr${r.id === d.id ? ' style="background:var(--card2);font-weight:700"' : ''}><td>${i + 1}</td><td class="l"><span class="ellip" style="max-width:150px;display:inline-block">${esc(S().clubs[r.id] ? S().clubs[r.id].name : 'A club since gone')}</span></td><td>${r.p ?? '—'}</td><td>${r.gd > 0 ? '+' : ''}${r.gd ?? '—'}</td><td class="b">${r.pts}</td></tr>`,
      )
      .join('');
    UI.sheet(
      `<div class="card"><table class="t"><tr><th>Pos</th><th class="l">Club</th><th>P</th><th>GD</th><th>Pts</th></tr>${rows}</table></div>`,
      { title: `${c.name} ${e.label || e.year}` },
    );
  };
  // The football world your career has made: who ruled, who rose and fell, how the leagues changed
  UI.acts.footballWorld = () => {
    const c = club() || null,
      nat = c ? c.nat : S().user.nat,
      w = FM.History.world(nat),
      name = (id) => (S().clubs[id] ? S().clubs[id].name : 'A club no longer in the game'),
      nation = (id) => (S().nteams && S().nteams[id] ? S().nteams[id].name : 'A nation'),
      row = (left, right, tap) =>
        `<div class="row small${tap ? ' tap' : ''}" ${tap ? `data-act="clubView" data-id="${tap}"` : ''} style="min-height:44px;border-top:1px solid var(--line);gap:8px"><span class="grow">${left}</span><span class="dim" style="text-align:right">${right}</span></div>`,
      card = (title, rows, none) =>
        `<div class="card"><div class="h3">${title}</div>${rows.length ? rows.join('') : `<div class="small dim" style="margin-top:6px">${none}</div>`}</div>`,
      land = (code) => (D.NATIONS[code] || {}).name || code,
      moved = (x) => row(esc(name(x.id)), `${U.ordinal(x.from)} to ${U.ordinal(x.to)} in the pyramid`, x.id);
    if (!w.seasons)
      return UI.sheet('<div class="empty">Finish a season and its story starts here.</div>', {
        title: 'Your football world',
      });
    UI.sheet(
      `<div class="small muted" style="margin-bottom:8px">${U.plural(w.seasons, 'season')}, ${esc(w.from)} to ${esc(w.to)}: ${esc((D.NATIONS[nat] || {}).name || 'your country')} and the national teams.</div>${card(
        'Dynasties',
        w.dynasties
          .slice(0, 8)
          .map((x) =>
            row(
              `<b>${esc(name(x.id))}</b><div class="tiny dim">${esc(x.league)}</div>`,
              x.run ? `${x.n} in a row, ${esc(x.run.from)} to ${esc(x.run.to)}` : U.plural(x.n, 'title'),
              x.id,
            ),
          ),
        'No club has taken hold of a league yet.',
      )}${card('On the rise', w.risers.map(moved), 'No club has climbed far.')}${card('Fallen', w.fallers.map(moved), 'No club has dropped far.')}${card(
        'Changes to the leagues',
        w.changes.slice(0, 20).map((x) => row(esc(x.text), esc(x.label))),
        'The leagues are as they were.',
      )}${card(
        'National teams',
        w.nations.map((x) =>
          row(
            `<b>${esc(nation(x.id))}</b><div class="tiny dim">${esc(x.names.join(', '))}</div>`,
            U.plural(x.n, 'title'),
          ),
        ),
        'No tournament has been won yet.',
      )}${card(
        'National generations',
        w.waves
          .map((x) =>
            row(
              `<b>${esc(land(x.code))}</b><div class="tiny dim">A generation came through</div>`,
              `${x.from} to ${x.peak}, at its best in ${esc(x.label)}`,
            ),
          )
          .concat(
            w.faded.map((x) =>
              row(
                `<b>${esc(land(x.code))}</b><div class="tiny dim">A generation has gone</div>`,
                `${x.from} to ${x.to}`,
              ),
            ),
          ),
        'No nation has changed much. This is judged from two finished seasons on.',
      )}<button class="btn sm pri block" data-act="shareWorld">Share as a card</button>`,
      { title: 'Your football world' },
    );
  };
  UI.acts.shareWorld = () => {
    const c = club(),
      w = FM.History.world(c ? c.nat : S().user.nat),
      top = w.dynasties[0],
      up = w.risers[0],
      name = (id) => (S().clubs[id] ? S().clubs[id].name : 'A club');
    UI.shareStory({
      kicker: 'YOUR FOOTBALL WORLD',
      title: top
        ? `${name(top.id)}: ${top.run ? `${U.plural(top.n, 'title')} in a row` : U.plural(top.n, 'title')}`
        : up
          ? `${name(up.id)} climbed ${U.plural(up.by, 'place')}`
          : `${U.plural(w.seasons, 'season')} of football`,
      sub: `${w.from} to ${w.to}.${up && top ? ` ${name(up.id)} climbed ${U.plural(up.by, 'place')}.` : ''}`,
      big: String(w.seasons),
      clubId: c && c.id,
    });
  };
  UI.acts.clubHistory = (d) =>
    UI.sheet(UI.clubSeasonsCard(d.id, true) + UI.clubLegendsCard(d.id), {
      title: `${esc(S().clubs[d.id].name)} · history`,
      full: true,
    });
  // The Analyst view's team card: the club's season in its league per match, ranked among the league's clubs; a six-axis radar of its
  // style, what it adds up to in words, the formations used, the run of its expected goals and (for your own club) where its chances come from
  UI.teamProfileCard = function (id) {
    const A = FM.Analytics.teamProfile(id),
      head = '<div class="h3">Analyst profile</div>';
    if (A.none) return '';
    if (A.thin)
      return `<div class="card">${head}<div class="small dim" style="margin-top:6px">${A.n ? `Only ${A.n} league matches with details so far: the numbers need ${A.need}.` : 'No league matches played yet.'}</div></div>`;
    const c = S().clubs[id],
      col = U.readable(
        c.colors[0] === '#FFFFFF' || c.colors[0].toUpperCase() === '#FFFFFF' ? c.colors[1] : c.colors[0],
      );
    // the radar: six percentiles (the best rank in the league is the rim)
    const cx = 130,
      cy = 108,
      R = 74,
      n = A.radar.length;
    const pt = (i, v) => {
      const a = -Math.PI / 2 + (i / n) * 2 * Math.PI;
      return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v];
    };
    const ring = (v) =>
      A.radar
        .map((_, i) =>
          pt(i, v)
            .map((x) => x.toFixed(1))
            .join(','),
        )
        .join(' ');
    const poly = A.radar
      .map(([, v], i) =>
        pt(i, Math.max(0.04, v / 100))
          .map((x) => x.toFixed(1))
          .join(','),
      )
      .join(' ');
    const radar = `<svg viewBox="0 0 260 216" style="width:100%;max-width:340px;display:block;margin:6px auto 0"><polygon points="${ring(1)}" fill="none" stroke="var(--line)"/><polygon points="${ring(0.5)}" fill="none" stroke="var(--line)" stroke-dasharray="3 3"/>${A.radar.map((_, i) => `<line x1="${cx}" y1="${cy}" x2="${pt(i, 1)[0].toFixed(1)}" y2="${pt(i, 1)[1].toFixed(1)}" stroke="var(--line)"/>`).join('')}<polygon points="${poly}" fill="${col}" fill-opacity="0.35" stroke="${col}" stroke-width="2"/>${A.radar
      .map(([l, v], i) => {
        const [x, y] = pt(i, 1.2);
        return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="9" text-anchor="middle" dominant-baseline="middle" fill="var(--ink2)">${l}<tspan x="${x.toFixed(1)}" dy="10" font-weight="700" fill="var(--ink)">${v}</tspan></text>`;
      })
      .join('')}</svg>`;
    const good = (v) => (v >= 70 ? 'var(--good)' : v <= 30 ? 'var(--bad)' : 'var(--ink2)');
    const rowsHtml = A.metrics
      .map(
        (m) =>
          `<div class="row small" style="padding:4px 0;gap:8px;border-top:1px solid var(--line)"><span class="grow">${esc(m.label)}</span><b>${m.unit === '%' ? m.v.toFixed(0) + '%' : m.v.toFixed(m.dec)}</b><span style="width:46px;text-align:right;color:${good(m.pct)}">${m.text}</span></div>`,
      )
      .join('');
    // the run of expected goals for and against, three-match averages
    const run = A.run.slice(-24),
      avg = (k, i) => {
        const w = run.slice(Math.max(0, i - 2), i + 1);
        return w.reduce((a, x) => a + x[k], 0) / w.length;
      };
    const W3 = 300,
      H3 = 110,
      pl = 22,
      max = Math.max(1, ...run.map((_, i) => Math.max(avg(0, i), avg(1, i)))) * 1.15,
      X = (i) => pl + (run.length > 1 ? (i / (run.length - 1)) * (W3 - pl - 8) : 0),
      Y = (v) => H3 - 16 - (v / max) * (H3 - 28);
    const line = (k) => run.map((_, i) => `${X(i).toFixed(1)},${Y(avg(k, i)).toFixed(1)}`).join(' ');
    const trend =
      run.length >= 3
        ? `<svg viewBox="0 0 ${W3} ${H3}" style="width:100%;margin-top:6px">${[0.5, 1, 1.5, 2, 2.5]
            .filter((v) => v < max)
            .map(
              (v) =>
                `<line x1="${pl}" x2="${W3 - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="3" y="${Y(v) + 3}" font-size="9" fill="var(--ink3)">${v}</text>`,
            )
            .join(
              '',
            )}<polyline points="${line(1)}" fill="none" stroke="var(--ink3)" stroke-width="2" stroke-dasharray="4 3"/><polyline points="${line(0)}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round"/></svg><div class="row tiny" style="gap:14px;justify-content:center"><span style="color:${col}">■ xG for</span><span class="dim">- - xG against</span><span class="dim">(three-match average, last ${U.plural(run.length, 'match', 'matches')})</span></div>`
        : '';
    const forms = A.forms.length
      ? `<div class="small b dim" style="margin:14px 0 4px;text-transform:uppercase;letter-spacing:.6px">Formations used</div>${A.forms.map((f) => `<div class="row small" style="padding:3px 0;gap:8px"><b style="width:60px">${esc(f.f)}</b><span class="grow" style="height:8px;background:var(--line);border-radius:4px;overflow:hidden"><i style="display:block;height:100%;width:${Math.round(f.share * 100)}%;background:${col}"></i></span><span class="dim" style="width:64px;text-align:right">${f.n} · ${Math.round(f.share * 100)}%</span></div>`).join('')}`
      : '';
    const TYPE = {
      through: 'Through balls',
      cross: 'Crosses',
      cutback: 'Cutbacks',
      longshot: 'Long shots',
      counter: 'Counters',
      setpiece: 'Set pieces',
      penalty: 'Penalties',
    };
    const mix = A.mix
      ? `<div class="small b dim" style="margin:14px 0 4px;text-transform:uppercase;letter-spacing:.6px">Where your chances come from</div>${A.mix.map((x) => `<div class="row small" style="padding:3px 0;gap:8px"><span style="width:84px">${TYPE[x.ty] || x.ty}</span><span class="grow" style="height:8px;background:var(--line);border-radius:4px;overflow:hidden"><i style="display:block;height:100%;width:${Math.round(x.share * 100)}%;background:${col}"></i></span><span class="dim" style="width:92px;text-align:right">${Math.round(x.share * 100)}% · ${x.n} (${x.g})</span></div>`).join('')}`
      : '';
    return `<div class="card">${head}<div class="tiny dim" style="margin-top:2px">${U.plural(A.n, 'match', 'matches')} in ${esc(A.comp)}, per match, ranked among ${U.plural(A.of, 'club')}. The radar's rim is the best in the league.</div><div class="small" style="line-height:1.5;margin-top:8px">${esc(A.summary)}</div>${radar}<div style="margin-top:6px">${rowsHtml}</div>${trend}${forms}${mix}</div>`;
  };
  UI.clubSheet = function (id, keepTab) {
    const s = S(),
      c = s.clubs[id];
    if (!c) return;
    const comp = c.comp && s.comps[c.comp],
      row = comp && comp.table[id];
    const I = FM.Lore.identity(c.identity, c),
      mgr = c.manager && s.staff[c.manager];
    const tac = W.isUser(id) ? s.user.tactic : c.tactic;
    const sq = W.squad(id).sort((a, b) => b.ca - a.ca);
    const { xi } = W.pickXI(id, tac);
    const avg = U.avg(xi.filter(Boolean), (p) => p.ca); // (shown as stars)
    // This season's league rounds (for the matchday labels) and cup and continental ties
    const mine = (f) => f && (f.h === id || f.a === id);
    const leagueFx = comp ? comp.fixtures.map((rd, i) => ({ f: rd.find(mine), i })).filter((x) => x.f) : [];
    const cupFx = FM.Cups.allFixtures().filter((f) => mine(f) && f.comp !== c.comp);
    const roundOf = new Map(leagueFx.map((x) => [x.f, x.i]));
    const fxWhere = (f) =>
      roundOf.has(f)
        ? `${comp.short} · MD ${roundOf.get(f) + 1}`
        : `${s.comps[f.comp] ? s.comps[f.comp].name : ''}${f.po ? ' · ' + f.po : ''}`;
    // Head-to-head against your club this season (all competitions)
    const me = s.user.clubId;
    const h2h = W.isUser(id) ? [] : FM.Cups.allFixtures().filter((f) => mine(f) && (f.h === me || f.a === me));
    const tally = h2h
      .filter((f) => f.res)
      .reduce(
        (t, f) => {
          const w = FM.Season.winnerOf(f);
          const draw = f.res.hg === f.res.ag && !f.res.pens && f.res.win == null;
          if (draw) t.d++;
          else if (w === me) t.w++;
          else t.l++;
          return t;
        },
        { w: 0, d: 0, l: 0 },
      );
    const h2hRec = h2h.some((f) => f.res)
      ? `<span class="small b">You: ${tally.w}W ${tally.d}D ${tally.l}L</span>`
      : '<span class="tiny dim">Not played yet</span>';
    // All-time record against your club (every competition since the save began) and how heated it has become
    const at = !W.isUser(id) && s.records && s.records.h2h[`${me}|${id}`];
    const heat = !me || W.isUser(id) ? 0 : FM.Records.heat(me, id);
    const rivalTag = !me
      ? ''
      : s.clubs[me].rival === id
        ? 'Derby rivals'
        : heat >= FM.Records.RIVALRY
          ? 'Rivals'
          : heat >= FM.Records.EMERGING
            ? 'A rivalry is emerging'
            : '';
    const allTimeCard = at
      ? `<div class="card"><div class="row"><div class="h3 grow">All-time head-to-head</div><span class="small b">P${at.p} · ${at.w}W ${at.d}D ${at.l}L · ${at.gf}–${at.ga}</span></div>
      ${at.last.map(([y, gf, ga, home, comp, pens]) => `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span class="dim" style="width:44px">${y}</span><span class="pill" style="min-width:26px;text-align:center;color:${gf > ga ? 'var(--good)' : gf < ga ? 'var(--bad)' : 'var(--ink3)'}">${gf > ga ? 'W' : gf < ga ? 'L' : 'D'}</span><span class="grow" style="margin-left:8px">${gf}–${ga}${pens ? ` (${pens[0]}–${pens[1]} pens)` : ''} ${home ? 'home' : 'away'}</span><span class="tiny dim ellip" style="max-width:40%">${esc(s.comps[comp] ? s.comps[comp].name : '')}</span></div>`).join('')}</div>`
      : '';
    // The next five fixtures in date order: walk the calendar from today (a cup round shows once it's drawn)
    const upcoming = [],
      dates = new Map();
    for (let d = s.day; d < s.calendar.length && upcoming.length < 5; d++) {
      const cal = s.calendar[d];
      let fs = [];
      if (cal.type === 'league' && comp) fs = W.roundFixtures(comp, cal.round) || [];
      else if (cal.type === 'cup')
        fs = cal.comps.flatMap((cid) => {
          const cc = s.comps[cid];
          if (cc.groups && cal.stage && cal.stage[0] === 'G')
            return cc.groups.flatMap((g) => g.fixtures[+cal.stage.slice(1) - 1] || []);
          return cupFx.filter((f) => f.comp === cid);
        });
      for (const f of fs)
        if (mine(f) && !f.res && !upcoming.includes(f)) {
          upcoming.push(f);
          dates.set(f, cal.dn);
        }
    }
    const vsRow = (f) =>
      `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line)"><span class="grow ellip" style="text-align:right;${f.h === id ? 'font-weight:700' : ''}">${esc(s.clubs[f.h].name)}</span>${C.crest(s.clubs[f.h], 18)}<b style="min-width:44px;text-align:center" class="dim">v</b>${C.crest(s.clubs[f.a], 18)}<span class="grow ellip" style="${f.a === id ? 'font-weight:700' : ''}">${esc(s.clubs[f.a].name)}</span></div>`;
    const nextCard = upcoming.length
      ? `<div class="card"><div class="h3">Next fixtures</div>${upcoming.map((f) => `<div class="tiny dim" style="padding-top:6px">${dates.get(f) !== undefined ? W.dateText(dates.get(f)) + ' · ' : ''}${esc(fxWhere(f))}</div>${vsRow(f)}`).join('')}</div>`
      : '';
    // Transfer history: permanent moves in and out, newest first, from the players' career timelines
    const moves = [];
    for (const p of Object.values(s.players)) {
      const sp = p.career.spells;
      sp.forEach((x, i) => {
        if (!x.signed || x.loan) return;
        const prev = sp
          .slice(0, i)
          .reverse()
          .find((q) => !q.loan);
        if (x.c === id) moves.push({ y: x.from, p, dir: 'in', other: prev && prev.c, fee: x.fee });
        else if (prev && prev.c === id) moves.push({ y: x.from, p, dir: 'out', other: x.c, fee: x.fee });
      });
    }
    moves.sort((a, b) => b.y - a.y);
    const feeText = (m) =>
      m.fee == null
        ? ''
        : `<span style="color:${m.dir === 'in' ? 'var(--good)' : 'var(--bad)'}">${m.fee ? U.money(m.fee) : 'Free'}</span>`;
    const movesCard = moves.length
      ? `<div class="card"><div class="row"><div class="h3 grow">Transfer history</div><span class="tiny dim">${moves.filter((m) => m.dir === 'in').length} in · ${moves.filter((m) => m.dir === 'out').length} out</span></div>${moves
          .slice(0, 12)
          .map(
            (m) =>
              `<div class="row small tap" data-act="player" data-id="${m.p.id}" style="padding:7px 0;border-top:1px solid var(--line);gap:8px"><span class="dim" style="width:38px">${m.y}</span><span style="color:${m.dir === 'in' ? 'var(--good)' : 'var(--bad)'};width:30px" class="tiny b">${m.dir === 'in' ? 'IN' : 'OUT'}</span><span class="grow ellip">${esc(W.name(m.p))} <span class="dim tiny">${m.p.pos}</span><div class="tiny dim ellip">${m.other && s.clubs[m.other] ? `${m.dir === 'in' ? 'from' : 'to'} ${esc(s.clubs[m.other].name)}` : m.dir === 'in' ? 'free agent' : ''}</div></span><b class="small">${feeText(m)}</b></div>`,
          )
          .join('')}</div>`
      : '';
    const groups = [
      ['GK', 'Goalkeepers'],
      ['DEF', 'Defenders'],
      ['MID', 'Midfielders'],
      ['ATT', 'Attackers'],
    ];
    const squadHtml = `<div class="sec"><div class="h3">Squad</div><span class="dim small">${U.plural(sq.length, 'player')}</span></div>
      ${groups
        .map(([g, l]) => {
          const ps = sq.filter((p) => D.POS_GROUP[p.pos] === g);
          return ps.length
            ? `<div class="small b dim" style="margin:8px 2px 2px">${l.toUpperCase()}</div><div class="card flat list" style="padding:4px 12px">${ps.map((p) => C.playerRow(p, xi.includes(p) ? ' · <span style="color:var(--acc)">XI</span>' : '')).join('')}</div>`
            : '';
        })
        .join('')}`;
    const secOverview = `<div class="kpis"><div class="kpi"><div class="v">${row ? row.pts : '—'}</div><div class="l">Points</div></div><div class="kpi"><div class="v">${row ? `${row.w}-${row.d}-${row.l}` : '—'}</div><div class="l">W-D-L</div></div><div class="kpi"><div class="v">${avg ? C.starText(avg) : '—'}</div><div class="l">XI rating</div></div></div>
      <div class="card"><div class="row small"><span class="grow muted">Manager</span><b data-nolink>${W.isUser(id) ? `${s.user.nat ? C.flag(s.user.nat) + ' ' : ''}${esc(s.user.name)}` : mgr ? `${C.flag(mgr.nat)} <span class="tap" data-act="manager" data-id="${mgr.id}" style="text-decoration:underline dotted">${esc(mgr.fn + ' ' + mgr.ln)}</span>` : '—'}</b></div>
        ${!W.isUser(id) && mgr && FM.Records.managerLine(mgr, id) ? `<div class="tiny dim" style="text-align:right;margin-top:2px">${esc(FM.Records.managerLine(mgr, id))}</div>` : ''}
        ${!W.isUser(id) && UI.mgrLegendLine ? UI.mgrLegendLine(mgr, id, s.user.clubId) : ''}
        <div class="row small" style="margin-top:6px"><span class="grow muted">System</span><b>${tac.formation} · ${tac.buildup} · ${tac.press}</b></div>
        ${c.founded ? `<div class="row small" style="margin-top:6px"><span class="grow muted">Founded</span><b>${c.founded}</b></div>` : ''}
        <div class="row small" style="margin-top:6px"><span class="grow muted">Stadium</span><b>${esc(c.stadium ? c.stadium.name : '—')}${c.stadium ? ` · ${c.stadium.cap.toLocaleString()}${c.sim === 'full' ? ` · opened ${esc(FM.Records.stadium(c).opened)}` : ''}` : ''}</b></div>
        ${UI.clubAttrRows(c)}
        ${c.policy ? `<div class="row small" style="margin-top:6px"><span class="grow muted">Signing policy</span><b>${c.policy.military ? 'Conscripts on national service' : `Only ${esc(c.policy.label)} players`}</b></div>` : ''}
        ${c.rival ? `<div class="row small" style="margin-top:6px"><span class="grow muted">Rival</span><b class="tap" data-act="clubView" data-id="${c.rival}">${esc(s.clubs[c.rival].name)}</b></div>` : ''}
        ${rivalTag ? `<div class="row small" style="margin-top:6px"><span class="grow muted">With your club</span><b>${rivalTag}</b></div>` : ''}
        ${row ? `<div class="row small" style="margin-top:6px"><span class="grow muted">Form</span>${C.form(row.form)}</div>` : ''}
        ${c.sim && c.sim !== 'full' ? `<div class="tiny dim" style="margin-top:8px">${FM.Tiers.ICON[c.sim]} ${FM.Tiers.LABEL[c.sim]}</div>` : ''}</div>
      ${UI.teamProfileCard(id)}`;
    const secSquad = `${squadHtml}`;
    const secMatches = `${nextCard}
      ${h2h.length ? `<div class="card"><div class="row"><div class="h3 grow">Head-to-head this season</div>${h2hRec}</div>${h2h.map((f) => `<div class="tiny dim" style="padding-top:6px">${esc(fxWhere(f))}</div>${f.res ? UI.fxLine(f) : `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line)"><span class="grow ellip" style="text-align:right">${esc(s.clubs[f.h].name)}</span><b style="min-width:44px;text-align:center">v</b><span class="grow ellip">${esc(s.clubs[f.a].name)}</span></div>`}`).join('')}</div>` : ''}
      ${allTimeCard}`;
    const secHistory = `${UI.graduatesCard ? UI.graduatesCard(id) : ''}${movesCard}
      ${UI.clubSeasonsCard(id)}
      ${UI.squadBuiltCard(id)}
      ${UI.clubLegendsCard(id)}
      ${UI.loreCard ? UI.loreCard(c) : ''}
      ${UI.honoursCard(c)}`;
    const tab = keepTab && UI._ctab && UI._ctab.id === id ? UI._ctab.v : 'overview';
    const tabs = [
      ['overview', 'Overview'],
      ['squad', 'Squad'],
      ['matches', 'Matches'],
      ['history', 'History'],
    ];
    const body =
      { overview: secOverview, squad: secSquad, matches: secMatches, history: secHistory }[tab] || secOverview;
    const html = `<div class="hero" style="--c1:${U.heroShade(c.colors[0])};--c2:${U.heroShade(c.colors[1])}"><div class="row">${C.crest(c, 58)}<div class="grow"><div class="h2">${esc(c.name)}</div><div class="small" style="opacity:.9;margin-top:4px">${C.flag(c.nat)}${D.clubRegion && D.clubRegion(c) ? ` ${esc(D.clubRegion(c))} ·` : ''}${c.nick ? ` “${esc(c.nick)}” ·` : ''} ${comp ? `${esc(comp.name)} · ${U.ordinal(W.position(id))}` : 'No league'}</div><div style="margin-top:8px"><span class="pill" style="background:rgba(0,0,0,.3);color:#fff;border:0">${UI.ico(I.icon)} ${esc(I.label)}</span> <span class="pill" style="background:rgba(0,0,0,.3);color:#fff;border:0">Rep ${U.repText(c.rep)}</span> ${UI.kindPill ? UI.kindPill(c) : ''} <span class="pill" style="background:rgba(0,0,0,.3);color:#fff;border:0" title="Confidence from recent results">Form: ${FM.Season.confLabel(c)}</span></div></div></div></div>
      ${W.isUser(id) ? `<button class="btn block" style="margin-bottom:10px" data-act="clubGoMine">This is your club → Club tab</button>` : `<div class="row" style="margin-bottom:10px"><span class="grow"></span>${UI.followBtn('club', id)}</div>`}
      <div class="seg ctabs" style="margin:4px 0 12px">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="ctab" data-v="${k}" data-id="${id}">${l}</button>`).join('')}</div>
      ${body}`;
    UI._ctab = { id, v: tab };
    if (keepTab) UI.refreshSheet(html);
    else UI.sheet(html, { full: true, title: esc(c.name) });
  };
  UI.acts.ctab = (d) => {
    UI._ctab = { id: d.id, v: d.v };
    UI.clubSheet(d.id, true);
    const body = document.querySelector('.sheet-wrap:last-child .sh-body');
    if (body) body.scrollTop = 0;
  };
  UI.acts.clubGoMine = () => {
    UI.closeAllSheets();
    UI.sub.club = 'overview';
    UI.go('club');
  };

  // ======================= Settings during a live match (pauses play) =======================
  const MV = FM.MatchView;
  const origStart = MV.start;
  MV.start = function (fx, instant) {
    origStart(fx, instant);
    const ctrl = document.querySelector('#matchOv .m-ctrl');
    if (ctrl)
      ctrl.insertAdjacentHTML(
        'beforeend',
        `<button class="m-gear" data-act="mSettings" aria-label="Settings" title="Settings">${UI.icon.gear}</button>`,
      );
  };
  UI.acts.mSettings = () => {
    const st = MV.st;
    if (!st) return;
    UI._mWasPaused = st.paused;
    st.paused = true;
    MV.settingsSheet();
  };
  MV.settingsSheet = function () {
    const s = S(),
      st = MV.st;
    const seg = (act, cur, opts) =>
      `<div class="seg" style="width:170px">${opts.map(([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const html = `<div class="small muted" style="margin-bottom:10px">The match is paused while you change settings.</div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Match speed</div><div class="small dim">This match and future ones</div></div>${seg(
        'mSetSpeed',
        st.speed,
        [
          [1, '1×'],
          [2, '2×'],
          [4, '4×'],
        ],
      )}</div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Theme</div><div class="small dim">Menus and sheets</div></div>${seg(
        'mSetTheme',
        s.settings.theme,
        [
          ['dark', 'Dark'],
          ['light', 'Light'],
        ],
      )}</div></div>
      <div class="card"><div class="row"><div class="grow"><div class="h3">Haptics</div><div class="small dim">Taps and goal buzz</div></div>${seg(
        'mSetHaptics',
        s.settings.noHaptics ? 0 : 1,
        [
          [1, 'On'],
          [0, 'Off'],
        ],
      )}</div></div>
      <div class="tiny dim" style="margin:4px 2px 12px">Everything else is under the in the top bar after the match.</div>
      <button class="btn pri block" data-act="mSettingsDone">Resume</button>`;
    if (document.querySelector('.sheet-wrap .m-settings')) UI.refreshSheet(`<div class="m-settings">${html}</div>`);
    else
      UI.sheet(`<div class="m-settings">${html}</div>`, {
        title: 'Settings',
        onClose: () => {
          if (MV.st) MV.st.paused = !!UI._mWasPaused;
        },
      });
  };
  UI.acts.mSetSpeed = (d) => {
    const st = MV.st;
    st.speed = +d.v;
    S().settings.speed = +d.v;
    const b = document.getElementById('mSpeed');
    if (b) b.textContent = st.speed + '×';
    UI.save();
    MV.settingsSheet();
  };
  UI.acts.mSetTheme = (d) => {
    S().settings.theme = d.v;
    try {
      localStorage.setItem('touchline.theme', d.v);
    } catch (e) {}
    UI.applyTheme();
    UI.save();
    MV.settingsSheet();
  };
  UI.acts.mSetHaptics = (d) => {
    S().settings.noHaptics = d.v === '0';
    UI.save();
    MV.settingsSheet();
  };
  UI.acts.mSettingsDone = () => UI.closeSheet(); // onClose restores the pause state from before

  // ======================= Install as an app (PWA) =======================
  UI._installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    UI._installEvt = e;
    if (document.querySelector('.title')) UI.title();
  });
  window.addEventListener('appinstalled', () => {
    UI._installEvt = null;
    UI.toast('✓ Touchline installed — find it on your home screen');
  });
  UI.standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  UI.installCard = function () {
    const offline = navigator.serviceWorker && navigator.serviceWorker.controller;
    let body;
    if (UI.standalone()) body = '<div class="small muted" style="margin-top:6px">✓ Running as an installed app.</div>';
    else if (UI._installEvt)
      body = '<button class="btn sm pri" style="margin-top:8px" data-act="installApp">Install Touchline</button>';
    else if (isIOS())
      body =
        '<div class="small muted" style="margin-top:6px;line-height:1.5">In Safari, tap <b>Share</b> ⎋ then <b>Add to Home Screen</b>.</div>';
    else
      body =
        '<div class="small muted" style="margin-top:6px;line-height:1.5">Open the game in Chrome, Edge or Safari over https (or localhost) to install it.</div>';
    return `<div class="card"><div class="h3">Install as an app</div>${body}<div class="tiny dim" style="margin-top:8px">${offline ? '● Offline ready — the game works without internet.' : '● Offline mode starts after the first load over https or localhost.'}</div></div>`;
  };
  UI.acts.installApp = async () => {
    const e = UI._installEvt;
    if (!e)
      return UI.toast(isIOS() ? 'In Safari: Share → Add to Home Screen' : 'Install is not available in this browser');
    e.prompt();
    const r = await e.userChoice.catch(() => null);
    UI._installEvt = null;
    if (r && r.outcome === 'accepted') UI.toast('Installing…');
    if (document.querySelector('.title')) UI.title();
    else UI.render();
  };
  // Title screen: offer the install when the browser supports it
  const origTitle = UI.title;
  UI.title = function () {
    origTitle();
    const a = document.querySelector('.title .actions');
    if (a && !UI.standalone() && (UI._installEvt || isIOS()))
      a.insertAdjacentHTML(
        'beforeend',
        `<button class="btn block" data-act="installApp">Install app${isIOS() && !UI._installEvt ? ' (Share → Add to Home Screen)' : ''}</button>`,
      );
  };
  // Ask the browser not to evict saves under storage pressure (once per session)
  const origSave = UI.save;
  UI.save = function (force) {
    if (!UI._persistAsked && navigator.storage && navigator.storage.persist) {
      UI._persistAsked = true;
      navigator.storage.persist().catch(() => {});
    }
    return origSave(force);
  };

  // ======================= Boardroom =======================
  // The boardroom: confidence, the four meetings of the season (when the next one is) and the board's own demand
  // What a club can become: its market, supporters, youth catchment, owner and the most it can grow to (W.clubAttr)
  UI.clubAttrRows = function (c) {
    if (!c.comp || c.sim === 'nation') return '';
    const a = W.clubAttr(c);
    const size = (v) => (v >= 8 ? 'Very large' : v >= 6 ? 'Large' : v >= 4 ? 'Medium' : v >= 2.5 ? 'Small' : 'Tiny');
    const own = {
      sovereign: 'Sovereign wealth',
      fans: 'Fan-owned',
      state: 'State-backed',
      society: 'Society-owned',
      company: 'Company-owned',
      investors: 'Investment group',
      private: 'Private owner',
    }[a.own];
    const row = (l, v, t) =>
      `<div class="row small" style="margin-top:6px"><span class="grow muted">${l}</span><b${t ? ` title="${esc(t)}"` : ''}>${v}</b></div>`;
    return `${row('Market', `${size(a.market)} (${a.market.toFixed(0)}/10)`, 'The size of its city and catchment')}${row('Supporters', `${size(a.support)} (${a.support.toFixed(0)}/10)`, 'Its support base: it grows with success')}${row('Youth catchment', `${size(a.catchment)}`, 'How many good young players live nearby')}${row('Owner', own)}${row('Can grow to', C.stars(U.repStars(a.ceil)), 'The most its market, supporters and owner allow, until something changes')}`;
  };
  UI.boardroomCard = function () {
    const c = club(),
      B = FM.Board,
      held = B.held(),
      next = B.next(),
      ult = Pe.ultimatum(),
      b = S().user.board || {};
    const row = S().comps[c.comp].table[c.id];
    const days = next && S().calendar ? Math.max(0, Math.floor(S().calendar.length * next.at) - S().day) : 0;
    const open = S().news.find((n) => n.type === 'desk' && n.kind === 'board' && !n.resolved);
    return `<div class="card"><div class="row"><div class="h3 grow">Boardroom</div><span class="tiny dim">${held.length} of ${B.MEETINGS.length} meetings held</span></div>
      <div class="row small" style="margin-top:8px"><span style="width:90px" class="dim">Confidence</span><div class="grow">${C.bar(c.boardConf, C.moodColor(c.boardConf))}</div><b style="margin-left:8px">${Math.round(c.boardConf)}%</b></div>
      ${(() => {
        const n = [
          B.styleNote(c, S().user.tactic),
          FM.Style.ready(S().user) && Math.abs(FM.Style.match(c)) >= 0.25
            ? FM.Style.match(c) > 0
              ? 'The board like how you run the club.'
              : 'The board are uneasy about your approach.'
            : '',
        ].filter(Boolean);
        return n.length ? `<div class="tiny dim" style="margin-top:8px">${n.map(esc).join(' ')}</div>` : '';
      })()}
      ${ult ? `<div class="warnline" style="margin-top:10px">Ultimatum: ${U.plural(ult.need, 'point')} from 5 league games. So far ${row.pts - ult.pts} from ${row.p - ult.from}.</div>` : ''}
      ${b.agenda ? `<div class="warnline" style="margin-top:10px">The board's demand: ${esc(b.agenda.text)}. They will check at the next meeting.</div>` : ''}
      <div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap">${B.MEETINGS.map((m) => `<span class="pill ${held.includes(m.k) ? 'good' : next && next.k === m.k ? 'acc' : ''}" title="${esc(m.label)}">${held.includes(m.k) ? '✓ ' : ''}${esc(m.label.replace(/ board (meeting|review)/, '').replace('Pre-season', 'Pre-season'))}</span>`).join('')}</div>
      <div class="small muted" style="margin-top:8px">${open ? 'A board meeting is waiting for you in the feed.' : next ? `Next: ${esc(next.label)}${days ? `, in about ${days} day${days === 1 ? '' : 's'}` : ', today'}.` : 'No more meetings this season.'}</div>
      <div class="tiny dim" style="margin-top:8px">Four meetings a season. At each the board say how they see things, may make a demand of their own, and hear one request: they answer on confidence, money, recent form, your reputation and what you have asked before.</div></div>`;
  };

  // The manager you are turning out to be (FM.Style): four axes from what you do, and your standing in each country
  UI.styleCard = function () {
    const u = S().user,
      St = FM.Style,
      st = St.get(u);
    const rows = St.ready(u)
      ? Object.keys(St.AXES)
          .map((k) => {
            const v = st[k],
              w = St.word(st, k);
            return `<div class="small" style="margin-top:10px"><div class="row"><span class="tiny dim">${St.AXES[k][0]}</span><span class="grow"></span><span class="tiny dim">${St.AXES[k][1]}</span></div><div style="position:relative;height:6px;border-radius:3px;background:var(--line);margin-top:4px"><i style="position:absolute;top:-3px;left:calc(${(v + 1) * 50}% - 6px);width:12px;height:12px;border-radius:50%;background:var(--acc)"></i></div>${w ? `<div class="tiny b" style="margin-top:6px">${esc(w)}</div>` : ''}</div>`;
          })
          .join('')
      : `<div class="small dim" style="margin-top:6px">Your style appears after ${U.plural(St.MIN_GAMES, 'match', 'matches')} (${st.n} so far): it comes from who you play, how you set up and what you spend, not from a choice.</div>`;
    const nat = Object.entries(u.repNat || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    return `<div class="card"><div class="h3">Your style</div>${rows}${
      nat.length
        ? `<div class="small b dim" style="margin:14px 0 4px;text-transform:uppercase;letter-spacing:.6px">Standing by country</div>${nat.map(([n, v]) => `<div class="row small" style="margin-top:4px">${C.flag(n)} <span class="grow">${esc(D.NATIONS[n] ? D.NATIONS[n].name : n)}</span>${C.stars(U.repStars(v))}</div>`).join('')}<div class="tiny dim" style="margin-top:6px">A name made in one country carries less in another: clubs judge you first by your standing in their own.</div>`
        : ''
    }</div>`;
  };

  // ======================= Manager: badges + national team =======================
  UI.careerExtras = function () {
    const s = S(),
      u = s.user,
      nb = Pe.nextBadge(),
      course = u.course;
    const spec = nb && D.BADGE_COURSE[nb];
    const lic = `<div class="card"><div class="row"><span style="font-size:24px"></span><div class="grow"><div class="h3">Coaching licence: ${esc(u.badges)}</div><div class="tiny dim">${D.BADGES.map((b) => (b === u.badges ? `<b>${b}</b>` : b)).join(' → ')}</div></div></div>
      ${course ? `<div class="small" style="margin-top:8px">Studying for the ${esc(course.badge)} — ${Math.max(0, course.until - s.day)} day(s) to go.</div>` : nb ? `<div class="small muted" style="margin-top:8px">Next: ${esc(nb)} — ${U.money(spec.cost)}, ${U.plural(spec.days, 'day')}, needs ${U.plural(Pe.courseReq(nb), 'game')} in charge (<b>${Math.min(Pe.gamesInCharge(), Pe.courseReq(nb))} of ${Pe.courseReq(nb)}</b> so far, club and national-team matches both count). Higher licences unlock bigger national team jobs and speed up tactical familiarity (+12% per level).</div><button class="btn sm pri" style="margin-top:8px" data-act="course">Enrol</button>` : '<div class="small muted" style="margin-top:8px">You hold the highest licence.</div>'}</div>`;
    const t = u.nation && s.nteams[u.nation];
    const nt = t
      ? `<div class="card row tap" data-act="goNation"><span style="font-size:30px">${C.flag(t.code)}</span><div class="grow"><div class="h3">${esc(t.name)} manager</div><div class="tiny dim">World #${FM.Intl.ranked().indexOf(t) + 1} · ${u.ntStats ? `${u.ntStats.w}W ${u.ntStats.d}D ${u.ntStats.l}L` : ''} · tap to manage</div></div><span class="dim">›</span></div>`
      : `<div class="card row tap" data-act="goNation"><span style="font-size:26px">${UI.ico('globe')}</span><div class="grow"><div class="h3">National team jobs</div><div class="tiny dim">${(s.ntJobs || []).length} vacanc${(s.ntJobs || []).length === 1 ? 'y' : 'ies'} — manage a country alongside your club</div></div><span class="dim">›</span></div>`;
    const pay = Pe.weeklyPay();
    const money = `<div class="card"><div class="row small"><span class="grow muted">${pay ? 'Your pay' : 'Your pay: no job'}</span><b>${pay ? U.money(pay) + '/wk' : '—'}</b></div><div class="row small" style="margin-top:6px"><span class="grow muted">Kept so far</span><b>${U.money(u.savings || 0)}</b></div></div>`;
    return lic + nt + money;
  };
  UI.acts.course = () => {
    const r = Pe.startCourse();
    UI.toast(r.msg, 4000);
    UI.save();
    UI.render();
  };
  UI.acts.goNation = () => {
    UI.closeAllSheets();
    UI.go('intl');
  };

  // ======================= International: my nation, qualifiers, finals =======================
  const T = (id) => S().nteams[id];
  const miniTable = (tb, ids, mark = 0, hl) =>
    `<table class="t">${W.sortedTable({ table: tb })
      .map(
        (r, i) =>
          `<tr class="tap ${i < mark ? 'zone-up' : ''} ${r.id === hl ? 'me' : ''}" data-act="nation" data-id="${r.id}"><td>${i + 1}</td><td class="l"><span class="ellip">${C.flag(T(r.id).code)} ${esc(T(r.id).name)}</span></td><td>${r.p}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="b">${r.pts}</td></tr>`,
      )
      .join('')}</table>`;
  // The manager's overview of the national job: what the federation wants and how it feels, what is coming up, the
  // last results, and players you could win over
  const ntOverview = (t) => {
    const I = FM.Intl,
      u = S().user,
      obj = I.objective(),
      conf = Math.round(u.ntConf ?? 65),
      up = I.upcoming(),
      recent = I.recent(),
      elig = I.eligibleSwitch(t.code).filter((p) => !I.nationOf(p) || I.nationOf(p) !== t.code);
    const g = obj && obj.group,
      pos = g ? W.sortedTable(g).findIndex((r) => r.id === u.nation) + 1 : 0;
    const res = (r) => {
      const home = r.h === u.nation,
        gf = home ? r.hg : r.ag,
        ga = home ? r.ag : r.hg,
        opp = T(home ? r.a : r.h),
        w = gf > ga || (r.pens && (home ? r.pens[0] > r.pens[1] : r.pens[1] > r.pens[0]));
      return `<div class="row small" style="padding:5px 0;border-top:1px solid var(--line)"><span class="wdl" style="background:${w ? 'var(--good)' : gf < ga || r.pens ? 'var(--bad)' : 'var(--warn)'};width:22px;height:22px;font-size:12px">${w ? 'W' : gf < ga || r.pens ? 'L' : 'D'}</span><span class="grow ellip">${home ? 'v' : 'at'} ${C.flag(opp.code)} ${esc(opp.name)}</span><b>${gf}–${ga}</b></div>`;
    };
    return `<div class="card"><div class="h3">The federation</div>
      <div class="row small" style="margin-top:8px;gap:10px"><span class="dim" style="width:84px">Confidence</span><div class="grow">${C.bar(conf, C.moodColor(conf))}</div><b style="width:36px;text-align:right">${conf}%</b></div>
      ${obj ? `<div class="small" style="margin-top:10px">${esc(obj.text)}${pos ? ` — you are ${U.ordinal(pos)}` : ''}.</div>` : ''}
      ${up.length ? `<div class="small b dim" style="margin-top:12px">COMING UP</div>${up.map((x) => `<div class="row small" style="padding:5px 0;border-top:1px solid var(--line)"><span class="dim" style="width:60px">in ${x.in}d</span><span class="grow ${x.rest ? '' : 'ellip'}">${x.opp ? `${x.home ? 'v' : 'at'} ${C.flag(x.opp.code)} ${esc(x.opp.name)}` : x.rest ? `<span class="dim">${x.dn != null ? esc(W.dateText(x.dn)) + ': ' : ''}no match for your nation. ${esc(x.note)}.</span>` : 'Friendly: opponent drawn on the day'}</span><span class="tiny dim">${esc(x.label)}</span></div>`).join('')}` : ''}
      ${recent.length ? `<div class="small b dim" style="margin-top:12px">RECENT</div>${recent.map(res).join('')}` : ''}
      ${elig.length ? `<button class="btn sm block" style="margin-top:12px" data-act="ntSquad" data-tab="eligible">${elig.length} eligible player${elig.length === 1 ? '' : 's'} you could win over</button>` : ''}</div>`;
  };
  // A card that folds away behind its title (what the player chose is kept: UI._cupsOpen, as on the Cups screen)
  // The World Championship's intercontinental play-offs (FM.Intl.icpoDay): the entrants, the semi-finals and the finals
  const icpoCard = (q) => {
    const ic = q && q.icpo;
    if (!ic || ic.none || !ic.teams) return '';
    const T_ = (id) => FM.S.nteams[id];
    const score = (f) =>
      f.res ? `${f.res.hg}–${f.res.ag}${f.res.pens ? ` (${f.res.pens[0]}–${f.res.pens[1]} pens)` : ''}` : 'v';
    const row = (f) =>
      `<div class="small" style="padding:4px 0">${C.flag(T_(f.h).code)} ${esc(T_(f.h).name)} <b>${score(f)}</b> ${C.flag(T_(f.a).code)} ${esc(T_(f.a).name)}</div>`;
    const won = FM.Intl.icpoWinners(ic.tn);
    return `<div class="card flat"><div class="row"><div class="h3 grow">Intercontinental play-offs</div><span class="tiny dim">${U.plural(ic.P, 'place')}</span></div>
      <div class="tiny dim" style="margin:4px 0 6px;line-height:1.5">The best nation of each part of the world that did not qualify, and the next best to make ${ic.teams.length}. The top ${ic.P === 1 ? 'seed waits' : `${ic.P} seeds wait`} for the final; the rest play semi-finals.</div>
      <div class="small b dim">Seeded</div><div class="small" style="padding:2px 0">${ic.seeds.map((id) => `${C.flag(T_(id).code)} ${esc(T_(id).name)}`).join(' · ')}</div>
      <div class="small b dim" style="margin-top:6px">Semi-finals</div>${ic.sf.map(row).join('')}
      ${ic.final ? `<div class="small b dim" style="margin-top:6px">Finals</div>${ic.final.map(row).join('')}` : ''}
      ${won.length ? `<div class="small" style="margin-top:6px"><b>Through:</b> ${won.map((id) => `${C.flag(T_(id).code)} ${esc(T_(id).name)}`).join(' · ')}</div>` : ''}</div>`;
  };
  const nfold = (id, summary, body, open, cls = 'card') =>
    `<details class="${cls} cupfold" data-cup="${id}" ${((UI._cupsOpen || {})[id] ?? open) ? 'open' : ''}><summary>${summary}</summary>${body}</details>`;
  const origIntl = UI.intlView;
  UI.intlView = function () {
    const s = S(),
      u = s.user,
      t = u.nation && T(u.nation);
    let top = '',
      vac = ''; // (the job vacancies: first when you have no club, after the tournaments when you do)
    if (t) {
      const rank = FM.Intl.ranked().indexOf(t) + 1;
      const next = FM.Season.nextWhere((d) => d.type === 'intl' || d.type === 'tourn');
      top += `<div class="hero" style="--c1:${U.heroShade(t.colors[0] === '#FFFFFF' ? t.colors[1] : t.colors[0])};--c2:#111"><div class="row"><div style="font-size:44px">${C.flag(t.code)}</div><div class="grow"><div class="tag">Your national team</div><div class="h2" style="margin-top:4px">${esc(t.name)}</div><div class="small" style="opacity:.9">World #${rank} · Coefficient ${t.coef.toFixed(1)} · ${u.ntStats ? `${u.ntStats.w}W ${u.ntStats.d}D ${u.ntStats.l}L` : ''}</div></div></div>
        <div class="small" style="margin-top:8px;opacity:.9">${next ? `Next international match: ${next.text}.` : 'No more internationals this season.'} ${t.picks ? `${U.plural(t.picks.length, 'player')} hand-picked.` : 'Squad auto-picked (best available).'}</div>
        <div class="row" style="gap:8px;margin-top:12px"><button class="btn sm grow" data-act="ntSquad">Squad & tactics</button><button class="btn sm grow danger" data-act="ntResign">Resign</button></div></div>${ntOverview(t)}`;
    } else {
      vac = `<div class="card"><div class="row"><div class="h3 grow">National team vacancies</div><span class="tiny dim">refreshed each season</span></div>${
        (s.ntJobs || [])
          .map((id) => {
            const n = T(id),
              ok = FM.Intl.canTake(n);
            return `<div class="row small" style="padding:11px 0;min-height:44px;border-top:1px solid var(--line)"><span style="font-size:22px">${C.flag(n.code)}</span><div class="grow"><div class="b tap" data-act="nation" data-id="${id}" style="padding:14px 0;margin:-14px 0">${esc(n.name)} <span class="small dim">· squad ›</span></div><div class="tiny dim">World #${FM.Intl.ranked().indexOf(n) + 1} · needs ${FM.Intl.badgeNeeded(n)}${ok.ok ? '' : ' · ' + esc(ok.why)}</div></div><button class="btn sm ${ok.ok && !(s.ntApps || {})[id] ? 'pri' : ''}" data-act="ntTake" data-id="${id}" ${ok.ok && !(s.ntApps || {})[id] ? '' : 'disabled'}>${(s.ntApps || {})[id] ? 'Applied' : 'Apply'}</button></div>`;
          })
          .join('') || '<div class="small dim" style="margin-top:6px">No vacancies right now.</div>'
      }<div class="tiny dim" style="margin-top:8px">${W.employed() ? 'You keep your club job. ' : ''}National teams play in the international breaks and the summer finals; failing to qualify ends the job.</div></div>`;
    }
    if (s.tourns) {
      top += s.tourns
        .map((tn) => {
          const summary = `<div class="row"><div class="h3 grow">${esc(tn.name)}</div>${tn.winner ? `<span class="pill acc">${C.flag(T(tn.winner).code)} ${esc(T(tn.winner).name)}</span>` : ''}</div>`;
          const pots =
            tn.pots && tn.pots.length === 4
              ? `<div class="small b dim" style="margin:10px 0 2px">DRAW · POTS${tn.hosts && tn.hosts.length ? ` · host ${esc(tn.hosts.map((h) => T(h).name).join(', '))}` : ''}</div>${tn.pots
                  .map(
                    (p, i) =>
                      `<div class="tiny" style="margin:2px 0"><b>Pot ${i + 1}</b> ${p.map((id) => `${C.flag(T(id).code)} ${esc(T(id).name)}`).join(' · ')}</div>`,
                  )
                  .join('')}`
              : '';
          const body = `${pots}${tn.groups.map((g) => `<div class="small b dim" style="margin:10px 0 2px">${tn.groups.length > 1 ? 'GROUP ' + g.name : 'GROUP'}</div>${miniTable(g.table, g.teams, 2, u.nation)}`).join('')}
        ${FM.Intl.tournKo(tn)
          .map(
            (f) =>
              `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span class="pill">${UI.stagePill(f.po.split(' · ').pop())}</span><span class="grow ellip" style="text-align:right" data-act="nation" data-id="${f.h}">${esc(T(f.h).name)} ${C.flag(T(f.h).code)}</span><b style="min-width:44px;text-align:center">${f.res ? `${f.res.hg}–${f.res.ag}` : 'v'}</b><span class="grow ellip" data-act="nation" data-id="${f.a}">${C.flag(T(f.a).code)} ${esc(T(f.a).name)}</span></div>${f.res && f.res.pens ? `<div class="tiny dim center">pens ${f.res.pens[0]}–${f.res.pens[1]}</div>` : ''}`,
          )
          .join(
            '',
          )}${tn.awards ? `<div class="small b dim" style="margin:14px 0 0">AWARDS</div>${UI.awardsHTML(tn.awards)}` : ''}`;
          // open for a tournament your nation is in (or the only one), folded away for the rest
          return nfold('tn_' + tn.id, summary, body, s.tourns.length === 1 || tn.teams.includes(u.nation));
        })
        .join('');
    } else if (s.quals && s.quals.groups.length) {
      const q = s.quals,
        mineFirst = q.groups
          .slice()
          .sort((a, b) => (b.teams.includes(u.nation) ? 1 : 0) - (a.teams.includes(u.nation) ? 1 : 0));
      top += icpoCard(q);
      top += `<div class="sec"><div class="h3">Qualifying · ${q.kind === 'world' ? 'World Championship' : 'continental championships'} ${q.year + 1}</div></div>
        <div class="small muted" style="margin:0 2px 8px">Group winners go through first, then the best runners-up by points per game; the last places are played for in single-match play-offs between the next best teams on the last matchday.</div>
        ${(() => {
          // nations in without playing: a part of the world with no more nations than places, a tournament with no qualifying, or
          // the winner of a regional tournament that feeds it
          const by = {};
          for (const [key, ids] of Object.entries(q.direct))
            if (ids.length) (by[key.split(':')[0]] ||= { direct: [], auto: [] }).direct.push(...ids);
          for (const [key, ids] of Object.entries(q.auto || {}))
            (by[key.split(':')[0]] ||= { direct: [], auto: [] }).auto.push(...ids);
          const flags = (ids) => ids.map((id) => `${C.flag(T(id).code)} ${esc(T(id).name)}`).join(' · ');
          const rows = Object.entries(by).map(
            ([tid, x]) =>
              `<div class="tiny" style="margin:4px 0;line-height:1.5"><b>${esc(FM.Intl.TNAME[tid] || tid)}</b>${x.direct.length ? ` · in without qualifying (its part of the world has no more nations than places, or it has no qualifying): ${flags(x.direct)}` : ''}${x.auto.length ? ` · winners of a regional tournament: ${flags(x.auto)}` : ''}</div>`,
          );
          return rows.length
            ? `<div class="card flat" style="margin:0 0 8px;padding:6px 12px">${rows.join('')}</div>`
            : '';
        })()}
        ${(() => {
          // the first rounds of the staged pools (two legs, the groups are drawn after them) and the runners-up play-off
          const row = (f, pill) =>
            `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span class="pill">${esc(pill)}</span><span class="grow ellip" style="text-align:right" data-act="nation" data-id="${f.h}">${esc(T(f.h).name)} ${C.flag(T(f.h).code)}</span><b style="min-width:44px;text-align:center">${f.res ? `${f.res.hg}–${f.res.ag}` : 'v'}</b><span class="grow ellip" data-act="nation" data-id="${f.a}">${C.flag(T(f.a).code)} ${esc(T(f.a).name)}</span></div>${f.res && f.res.pens ? `<div class="tiny dim center">pens ${f.res.pens[0]}–${f.res.pens[1]}</div>` : ''}`;
          const first = Object.values(q.pending || {}).map(
              (p) =>
                `<div class="tiny dim" style="margin:8px 0 2px">${esc(FM.Intl.TNAME[p.tn])} · first round: ${U.plural(p.low.length, 'nation')} play two-legged ties, the groups are drawn after them</div>${p.ties
                  .flatMap((t) => [t.l1, t.l2])
                  .filter(Boolean)
                  .map((f) => row(f, f.leg === 2 ? '2nd leg' : '1st leg'))
                  .join('')}`,
            ),
            runners = Object.values(q.runners || {}).map((r) =>
              r.sf
                .concat(r.final || [])
                .map((f) => row(f, r.final === f ? 'Final' : 'Semi-final'))
                .join(''),
            );
          return first.concat(runners).join('');
        })()}
        ${Object.values(q.pos || {})
          .flat()
          .map(
            (f) =>
              `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line)"><span class="pill">Play-off</span><span class="grow ellip" style="text-align:right" data-act="nation" data-id="${f.h}">${esc(T(f.h).name)} ${C.flag(T(f.h).code)}</span><b style="min-width:44px;text-align:center">${f.res ? `${f.res.hg}–${f.res.ag}` : 'v'}</b><span class="grow ellip" data-act="nation" data-id="${f.a}">${C.flag(T(f.a).code)} ${esc(T(f.a).name)}</span></div>${f.res && f.res.pens ? `<div class="tiny dim center">pens ${f.res.pens[0]}–${f.res.pens[1]}</div>` : ''}`,
          )
          .join('')}
        ${(() => {
          // your own group first, then your confederation, then the rest of the world folded away
          const focus = u.nation ? T(u.nation).code : FM.W.userClub() && FM.W.userClub().nat,
            fid = focus && 'n_' + focus,
            home = focus && D.NATIONS[focus] ? FM.Intl.region(focus) : null,
            mineG = q.groups.find((g) => g.teams.includes(fid));
          const keys = [...new Set(mineFirst.map((g) => g.key))];
          const regionOf = (key) => FM.Intl.region(T(mineFirst.find((g) => g.key === key).teams[0]).code);
          const near = keys.filter((k) => home && regionOf(k) === home),
            far = keys.filter((k) => !near.includes(k));
          const poolHtml = (key) => {
            const gs = mineFirst.filter((g) => g.key === key),
              mine = gs.some((g) => g.teams.includes(u.nation));
            const pool = gs[0].name.replace(/\s+\S+$/, '').trim() || 'Pool';
            const leader = (g) => {
              const r = W.sortedTable({ table: g.table })[0];
              return r && r.p
                ? `${C.flag(T(r.id).code)} ${esc(T(r.id).name)} · ${r.pts}`
                : U.plural(g.teams.length, 'team');
            };
            return nfold(
              'qp_' + key,
              `<div class="row small b" style="margin:4px 0"><span class="grow">${esc(pool)}</span><span class="tiny dim">${U.plural(gs.length, 'group')} · ${U.plural(gs[0].slots, 'place')}</span></div>`,
              gs
                .map((g) =>
                  nfold(
                    'q_' + g.name,
                    `<div class="row small" style="margin:4px 0"><span class="grow b dim">${esc(g.name.trim())}</span><span class="tiny">${leader(g)}</span></div>`,
                    miniTable(g.table, g.teams, 1, u.nation),
                    g.teams.includes(u.nation),
                    'card flat',
                  ),
                )
                .join(''),
              mine,
            );
          };
          const pools = (list) => list.map(poolHtml).join('');
          return `${
            mineG
              ? `<div class="sec"><div class="h3">Your group</div></div><div class="card flat"><div class="row small" style="margin-bottom:4px"><span class="grow b">${esc(mineG.name.trim())}</span><span class="tiny dim">${U.plural(mineG.slots, 'place')}</span></div>${miniTable(mineG.table, mineG.teams, 1, fid)}</div>`
              : ''
          }${near.length ? `<div class="sec"><div class="h3">Your confederation</div></div>${pools(near)}` : ''}${far.length ? nfold('q_rest', `<div class="row small b" style="margin:4px 0"><span class="grow">The rest of the world</span><span class="tiny dim">${U.plural(far.length, 'pool')}</span></div>`, pools(far), false) : ''}`;
        })()}`;
    }
    top += nationsLeagueSection(s, u);
    return UI.foldBar() + (W.employed() ? top + origIntl() + vac : vac + top + origIntl());
  };
  // The Nations League: a fold for each confederation (yours first), its leagues and their groups
  const nationsLeagueSection = (s, u) => {
    const I = FM.Intl,
      nl = s.nl;
    if (!nl) {
      const hist = (s.nlHistory || []).slice(0, 5);
      let back = null;
      for (let y = s.year + 1; y <= s.year + 4 && back == null; y++) if (I.nlYear(y)) back = y;
      const kind = I.tournamentFor(s.year);
      return `<div class="card"><div class="h3">Nations League</div><div class="small dim" style="margin-top:4px;line-height:1.5">No Nations League this season: the breaks are ${kind === 'world' ? 'World Championship' : 'continental championship'} qualifiers. The Nations League is played in the seasons with no qualifying${back != null ? `, next in ${back + 1}` : ''}.${hist.length ? ' Last played:' : ''}</div>${hist.map((h) => `<div class="row small" style="margin-top:6px"><span class="dim" style="width:48px">${h.year + 1}</span><span class="grow ellip">${esc(h.name)}</span><b>${C.flag(T(h.winner).code)} ${esc(T(h.winner).name)}</b></div>`).join('')}</div>`;
    }
    const club = FM.W.userClub && FM.W.userClub(),
      focus = u.nation ? T(u.nation).code : club && club.nat,
      mine = focus && D.NATIONS[focus] ? I.region(focus) : null,
      id = u.nation;
    const cfs = Object.values(nl.confeds).sort(
      (a, b) => ((b.members || [b.id]).includes(mine) ? 1 : 0) - ((a.members || [a.id]).includes(mine) ? 1 : 0),
    );
    return `<div class="sec"><div class="h3">Nations League ${nl.year + 1}</div></div>
      <div class="small muted" style="margin:0 2px 8px">Every nation plays the other three in its group on the first three matchdays of the breaks: no friendlies. The group winners go up a league, the last in each group go down, and the best League A group winner is the champion.</div>
      ${cfs
        .map((c) => {
          const body = c.leagues
            .map(
              (lg, li) =>
                `<div class="small b dim" style="margin:12px 0 2px">${esc(lg.name.toUpperCase())}</div>${lg.groups
                  .map(
                    (g) =>
                      `<div class="tiny dim" style="margin:8px 0 2px">${esc(g.label)}</div>${miniTable(g.table, g.teams, 1, id || (focus && g.teams.find((x) => T(x).code === focus)))}`,
                  )
                  .join('')}`,
            )
            .join('');
          const summary = `<div class="row"><div class="h3 grow">${esc(c.name)}</div>${c.winner ? `<span class="pill acc">${C.flag(T(c.winner).code)} ${esc(T(c.winner).name)}</span>` : ''}</div>`;
          return nfold('nl_' + c.id, summary, body, c.id === mine);
        })
        .join('')}`;
  };
  UI.acts.ntTake = (d) => {
    const r = FM.Intl.applyJob(d.id);
    UI.toast(r.msg, 3500);
    UI.save();
    UI.render();
  };
  UI.acts.ntResign = () => {
    FM.Intl.leaveNational('resigned');
    UI.toast('You have resigned.');
    UI.save();
    UI.render();
  };
  UI.acts.ntSquad = (d) => {
    if (d && d.tab) UI._ntTab = d.tab;
    UI.ntSquadSheet();
  };
  UI._ntTab = 'lineup';
  // The national squad: a screen of the Nations tab (not a sheet). The Lineup tab is the club's lineup editor (pitch, XI, bench, formation,
  // roles); the call-ups, favourites and Quick pick are in Call-ups.
  UI.ntSquadSheet = () => (UI.tab === 'ntsquad' ? UI.render() : UI.go('ntsquad'));
  UI.screens.ntsquad = () => {
    const t = S().user.nation && T(S().user.nation);
    if (!t) return '<div class="empty">You are not managing a national team.</div>';
    return `<div class="row" style="gap:8px;margin-bottom:8px"><button class="btn sm" data-act="tab" data-tab="intl" aria-label="Back to Nations">←</button><div class="h2 grow">${esc(t.name)} squad</div></div>${UI.ntSquadHtml()}`;
  };
  UI.ntSquadHtml = function () {
    const s = S(),
      t = T(s.user.nation);
    if (!t) return '';
    const I = FM.Intl,
      tab = UI._ntTab || 'lineup';
    const pool = I.pool(t.code),
      squad = I.squad(t.code),
      picked = new Set(squad.map((p) => p.id));
    // the sort of the pool, the thin places of the squad, and a final squad's withdrawals (shown for a while)
    const sort = UI._ntSort || 'ca',
      avgForm = (p) => (p.form && p.form.length ? U.avg(p.form.slice(-5)) : 0),
      by = (a, b) =>
        sort === 'form'
          ? avgForm(b) - avgForm(a)
          : sort === 'apps'
            ? b.season.apps - a.season.apps
            : sort === 'fit'
              ? b.fitness - a.fitness
              : b.ca - a.ca;
    const warns = I.depthWarnings(t.code, [...picked]),
      fin = t.finalNote && s.year === t.finalNote.year && s.day - t.finalNote.day <= 12 ? t.finalNote : null;
    const Tc = t.tactic;
    const seg = (k, vals) =>
      `<div class="seg" style="margin-top:6px">${vals.map((v) => `<button class="${Tc[k] === v ? 'on' : ''}" data-act="ntTac" data-k="${k}" data-v="${v}">${v.replace(' Press', '').replace(' Block', '')}</button>`).join('')}</div>`;
    const sub = (k, l) =>
      `<button class="chip ${tab === k ? 'on' : ''}" data-act="ntSquad" data-tab="${k}">${l}</button>`;
    const sel = (k, label, cur) =>
      `<div class="row small" style="margin-top:6px;gap:8px"><span class="dim" style="width:84px">${label}</span><select data-input="ntRole" data-k="${k}" style="flex:1;min-width:0;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink)"><option value="">Automatic</option>${squad.map((p) => `<option value="${p.id}" ${cur === p.id ? 'selected' : ''}>${esc(W.short(p))} (${p.pos})</option>`).join('')}</select></div>`;
    const form = (p) => (p.form && p.form.length ? U.avg(p.form.slice(-5)).toFixed(1) : '—');
    // What a manager looks at before a call-up: is he fit, in form, playing at his club, new to the side
    const tags = (p) => {
      const out = [];
      if (p.inj) out.push(`<span class="pill bad">Out ${FM.Injury.weeksLeft(p)}w</span>`);
      else if (p.susp) out.push('<span class="pill warn">Suspended</span>');
      else if (p.ntBan > 0) out.push('<span class="pill warn">Banned for the next match</span>');
      else if (p.service && !(p.loan && p.loan.military)) out.push('<span class="pill warn">Military service</span>');
      else {
        if (p.fitness < 70) out.push(`<span class="pill warn">Tired ${Math.round(p.fitness)}%</span>`);
        if (p.form && p.form.length >= 3 && U.avg(p.form.slice(-5)) < 6)
          out.push('<span class="pill warn">Poor form</span>');
      }
      const g = p.clubId ? FM.Season.gamesPlayed(p.clubId) : 0;
      if (p.clubId && g >= 5 && p.season.apps < g * 0.3) out.push('<span class="pill warn">Rarely plays</span>');
      else if (!p.clubId) out.push('<span class="pill warn">No club</span>');
      const caps = p.intl && p.intl.caps > 0,
        other = W.eligibleFor(p).length > 1;
      if (!caps) out.push(`<span class="pill">Uncapped${other ? ' · could switch' : ''}</span>`);
      else if (other) out.push('<span class="pill">Cap-tied</span>');
      if (W.citizenships(p).length > 1) out.push('<span class="pill">2nd passport</span>');
      return out.length ? `<div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap">${out.join('')}</div>` : '';
    };
    // Why a player of the nation is not in the squad
    const whyNot = (p) => {
      if (p.inj) return `Injured: back in ${FM.Injury.range(FM.Injury.weeksLeft(p))}.`;
      if (p.susp) return 'Suspended.';
      if (p.ntBan > 0) return "Banned for his nation's next match.";
      if (p.service && !(p.loan && p.loan.military)) return 'On military service.';
      if (t.picks) return 'You left him out of your call-ups.';
      const rank = pool.indexOf(p) + 1;
      return rank > 23
        ? `Ranked ${rank} of the nation's players: just outside the 23.`
        : 'Not in the best 23 for the balance of the squad.';
    };
    const row = (p, click, extra = '', why = '') =>
      `<div class="prow tap" data-act="${click === 'ntPick' ? 'player' : click}" ${click === 'ntPick' ? 'data-lp="ntPick"' : ''} data-id="${p.id}" style="${click === 'ntPick' && !picked.has(p.id) ? 'opacity:.55' : ''}">${C.pos(p)}<div class="grow"><div class="b ellip">${click === 'ntPick' && picked.has(p.id) ? '✓ ' : ''}${t.capt === p.id ? '<span class="capt-tag">C</span> ' : ''}${C.flags(p)} ${esc(W.name(p))}${W.ownPlayer(p) ? ' <span class="pill acc">Yours</span>' : ''}</div><div class="tiny dim ellip">${p.clubId ? esc(S().clubs[p.clubId].name) : 'Free agent'} · ${W.age(p)} · ${U.plural(p.intl ? p.intl.caps : 0, 'cap')} · ${U.plural(p.season.apps, 'game')} this season · form ${form(p)}</div>${tags(p)}${why ? `<div class="tiny" style="margin-top:3px">${esc(why)}</div>` : ''}</div><b>${FM.Intl.stars(p.ca, p.pos)}★</b>${extra}</div>`;
    let body;
    if (tab === 'lineup') {
      body = `${UI.tacticsView()}<div class="sec"><div class="h3">Captain & set pieces</div></div>${sel('capt', 'Captain', t.capt)}${sel('pen', 'Penalties', Tc.sp && Tc.sp.pen)}${sel('fk', 'Free kicks', Tc.sp && Tc.sp.fk)}${sel('cor', 'Corners', Tc.sp && Tc.sp.cor)}`;
    } else if (tab === 'youth') {
      const yt = I.u21Of(t).sort((x, y) => y.pa - x.pa),
        rec = t.yth,
        gen = I.generation(t);
      body = `<div class="tiny dim" style="margin:4px 0 6px">The ${esc(D.NATIONS[t.code].name)} Under-21 side: the 18 best young players who have not played for the seniors. They play a youth match every window and earn youth caps. A youth cap does not tie a player to a nation.</div>
        <div class="card flat" style="margin:6px 0;padding:8px 10px"><div class="small b">${rec ? `W${rec.w} D${rec.d} L${rec.l}` : 'No youth matches yet'}${rec && rec.last ? ` · last: ${rec.last.gf}–${rec.last.ga} v ${esc(T(rec.last.opp) ? T(rec.last.opp).name : '')}` : ''}</div>${gen ? `<div class="tiny dim" style="margin-top:3px;line-height:1.5">${gen.golden ? 'A golden generation: the best eleven have a potential of ' + gen.pa + ", above the seniors' " + gen.senior + '.' : gen.lean ? 'A thin generation: the best eleven have a potential of ' + gen.pa + " against the seniors' " + gen.senior + '.' : 'The best eleven have a potential of ' + gen.pa + ', the seniors ' + gen.senior + '.'}</div>` : ''}</div>
        <div class="row" style="margin-top:8px;gap:10px"><div class="grow"><div class="small b">Let them play</div><div class="tiny dim">More minutes for the Under-21s: they come on a little faster (about a quarter of a point of ability a match).</div></div><button class="chip ${t.youthFocus === 'play' ? 'on' : ''}" data-act="ntYouthFocus">${t.youthFocus === 'play' ? 'On' : 'Off'}</button></div>
        <div class="list" style="margin-top:8px">${yt.map((p) => row(p, 'player', `<button class="btn sm" style="margin-left:6px;min-height:44px" data-act="ntPick" data-id="${p.id}">${picked.has(p.id) ? 'In the seniors' : 'Call up'}</button>`, `${U.plural((p.youthCaps && p.youthCaps[t.code]) || 0, 'youth cap')} · potential ${Math.round(p.pa)}`)).join('') || '<div class="empty">No Under-21 squad: the nation has too few young players who have not played for the seniors. It is picked at the start of each season.</div>'}</div>`;
    } else if (tab === 'prepare') {
      const cx = I.complexity(Tc.formation),
        fam = Math.round(I.nationFam(t)),
        focus = t.campFocus || 'tactics',
        opts = I.friendlyOptions(),
        booked = t.friendly && T(t.friendly.opp),
        fed = I.fed(t),
        left = I.fedLeft(t);
      const staffRow = (key) => {
        const st = I.staffOf(t, key),
          r = I.FED_ROLES[key],
          cands = UI._ntStaff === key ? I.staffOptions(t, key) : [];
        return `<div class="card flat" style="margin:6px 0;padding:8px 10px"><div class="row" style="gap:8px"><div class="grow"><div class="small b">${esc(r.label)}</div><div class="tiny dim" style="margin-top:2px">${st ? `${esc(st.fn)} ${esc(st.ln)} · ability ${U.staffText(st.ability)} · ${U.money(I.staffCost(st))} a year` : 'Vacant'}</div><div class="tiny dim" style="margin-top:2px">${esc(r.effect)}</div></div><button class="btn sm" data-act="ntStaff" data-k="${key}">${UI._ntStaff === key ? 'Close' : st ? 'Change' : 'Appoint'}</button></div>${
          cands.length
            ? `<div style="margin-top:6px">${cands.map((c) => `<div class="prow tap" data-act="ntAppoint" data-k="${key}" data-id="${c.id}"><div class="grow"><div class="b ellip">${D.NATIONS[c.nat].flag} ${esc(c.fn)} ${esc(c.ln)}</div><div class="tiny dim">${c.age} · ${esc(c.personality)} · ability ${U.staffText(c.ability)} · ${U.money(I.staffCost(c))} a year</div></div><button class="btn sm">Appoint</button></div>`).join('')}${st ? `<div class="actions" style="margin-top:6px"><button class="btn sm" data-act="ntRelease" data-k="${key}">Release ${esc(st.ln)}</button></div>` : ''}</div>`
            : ''
        }</div>`;
      };
      body = `<div class="tiny dim" style="margin:4px 0 6px">A national manager has days, not months. Each window brings three days in camp (six before a tournament). What the team learns fades by a quarter between windows.</div>
        <div class="h3">Tactical familiarity</div>
        <div class="row small" style="margin-top:6px;gap:10px"><div class="grow"><div style="height:8px;border-radius:4px;background:var(--card2);overflow:hidden"><div style="height:100%;width:${fam}%;background:var(--acc,#c8f03c)"></div></div></div><b>${fam}%</b></div>
        <div class="tiny dim" style="margin-top:4px;line-height:1.5">${cx ? `The ${esc(Tc.formation)} is hard to learn in so little time: it can reach ${I.famCap(t)}% at most and is learned ${cx >= 2 ? 'half' : 'a little'} slower. A simple system such as 4-3-3 or 4-4-2 is learned fastest.` : `The ${esc(Tc.formation)} is simple enough to learn in a camp.`} Under 60% it costs a little in every match; above it, it helps.</div>
        <div class="h3" style="margin-top:14px">Federation budget</div>
        <div class="row small" style="margin-top:6px;gap:10px"><div class="grow"><div style="height:8px;border-radius:4px;background:var(--card2);overflow:hidden"><div style="height:100%;width:${U.clamp(Math.round(((fed.spent + I.committed(t)) / fed.total) * 100), 0, 100)}%;background:${left < 0 ? 'var(--bad,#f87171)' : 'var(--acc,#c8f03c)'}"></div></div></div><b>${left < 0 ? 'Over by ' + U.money(-left) : U.money(left) + ' left'}</b></div>
        <div class="tiny dim" style="margin-top:4px;line-height:1.5">${U.money(fed.total)} this season: ${U.money(I.committed(t))} for the staff below (a year of wages each)${fed.spent ? `, ${U.money(fed.spent)} on camps` : ''}. Spending more than the budget costs you the federation's confidence at the start of the next season.</div>
        <div class="h3" style="margin-top:14px">Backroom team</div>
        ${Object.keys(I.FED_ROLES).map(staffRow).join('')}
        <div class="row" style="margin-top:10px;gap:10px"><div class="grow"><div class="small b">Let the assistant handle it</div><div class="tiny dim">Each window he picks the squad (Quick pick, your favourites first) and runs a camp of tactics, so a busy club schedule is not a chore.</div></div><button class="chip ${t.auto ? 'on' : ''}" data-act="ntAuto2">${t.auto ? 'On' : 'Off'}</button></div>
        <div class="row" style="margin-top:10px;gap:10px"><div class="grow"><div class="small b">Rotation in a tournament</div><div class="tiny dim">Tired starters (under 72% fitness) sit out the next match when the squad can spare them. Off: you keep your team and ask a lot of tired legs.</div></div><button class="chip ${t.rotate ? 'on' : ''}" data-act="ntRotate">${t.rotate ? 'Rest the tired' : 'Keep the team'}</button></div>
        <div class="h3" style="margin-top:14px">Camp focus</div>
        <div class="chips" style="margin-top:6px">${Object.entries(I.CAMPS)
          .map(
            ([k, c]) =>
              `<button class="chip ${focus === k ? 'on' : ''}" data-act="ntCamp" data-k="${k}">${esc(c.label)}</button>`,
          )
          .join('')}</div>
        <div class="tiny dim" style="margin-top:4px">${esc(I.CAMPS[focus].desc)}</div>
        <div class="chips" style="margin-top:8px"><button class="chip ${t.campLength === 'extended' ? '' : 'on'}" data-act="ntCampLen" data-k="standard">Three days</button><button class="chip ${t.campLength === 'extended' ? 'on' : ''}" data-act="ntCampLen" data-k="extended">Five days · ${U.money(I.EXTENDED_COST)}</button></div>
        <div class="tiny dim" style="margin-top:4px">A longer camp builds more, for a price.</div>
        <div class="h3" style="margin-top:14px">Friendly</div>
        ${
          booked
            ? `<div class="card flat" style="margin:6px 0;padding:8px 10px"><div class="small b">${D.NATIONS[booked.code].flag} ${esc(booked.name)}</div><div class="tiny dim" style="margin-top:3px">Booked for the first free matchday of the next window. ${{ test: 'A test against a stronger side: the team learns.', equal: 'An even contest.', confidence: 'A game to build confidence.' }[t.friendly.kind] || ''}</div><div class="actions" style="margin-top:6px"><button class="btn sm" data-act="ntFriendly" data-id="">Cancel it</button></div></div>`
            : `<div class="tiny dim" style="margin:4px 0 6px">A friendly fills a window you have nothing else in. Pick an opponent: a stronger side tests and teaches, a weaker one builds confidence. Playing more costs fitness.</div>${opts.map((o) => `<div class="prow tap" data-act="ntFriendly" data-id="${o.team.id}" data-kind="${o.kind}"><div class="grow"><div class="b ellip">${D.NATIONS[o.team.code].flag} ${esc(o.team.name)}</div><div class="tiny dim">${esc(o.label)} · world ranking ${I.ranked().indexOf(o.team) + 1}</div></div><button class="btn sm">Book</button></div>`).join('') || '<div class="empty">No opponent available.</div>'}`
        }`;
    } else if (tab === 'leftout') {
      const out = pool.filter((p) => !picked.has(p.id));
      body = `<div class="tiny dim" style="margin:4px 0 6px">The best players of ${esc(D.NATIONS[t.code].name)} who are not in the squad, and why. Explaining the decision to a player who is fit keeps him on side; call him up if you have changed your mind.</div>
        <div class="list">${
          out
            .map((p) =>
              row(
                p,
                'player',
                `<div style="display:flex;flex-direction:column;gap:4px;margin-left:6px">${W.available(p) ? `<button class="btn sm" data-act="ntPick" data-id="${p.id}">Call up</button><button class="btn sm" data-act="ntTalk" data-id="${p.id}" ${p.ntTalked === s.day ? 'disabled' : ''}>Explain</button>` : ''}</div>`,
                whyNot(p),
              ),
            )
            .join('') || '<div class="empty">Everyone worth picking is in.</div>'
        }</div>`;
    } else if (tab === 'natural') {
      const w = I.naturalWatch(t.code);
      body = `<div class="tiny dim" style="margin:4px 0 6px">Foreign players at clubs in ${esc(t.name)} who have never played for a senior nation and are good enough for the squad. Each year at a club here counts towards citizenship; once a player has served the years ${esc(t.name)} asks of him, the federation can push it through, up to its limit for the season. He is then eligible, though he may still choose his own nation if he has not been capped.</div>
        <div class="list">${
          w
            .map(({ p, years, need, ready, rate }) =>
              row(
                p,
                'player',
                `<div style="width:64px;margin-left:6px;text-align:right"><div class="tiny b">${ready ? 'Qualified' : `${years}/${need} yrs`}</div>${C.bar(Math.min(100, (years / need) * 100), ready ? 'var(--good)' : 'var(--acc2)')}</div>`,
                `${D.NATIONS[p.nat] ? D.NATIONS[p.nat].name : p.nat}: ${ready ? `qualified, about a ${Math.round(rate * 100)}% chance each year the federation takes one` : `${U.plural(need - years, 'year')} to go`}`,
              ),
            )
            .join('') || '<div class="empty">Nobody is on the way to a passport right now.</div>'
        }</div>`;
    } else if (tab === 'eligible') {
      const el = I.eligibleSwitch(t.code);
      body = `<div class="tiny dim" style="margin:4px 0 6px">Players eligible for ${esc(t.name)} through birth or family who have not yet played for a senior national team. Open one to ask him to commit. A player who has been capped is tied to that nation for good.</div>
        <div class="list">${
          el
            .map((p) =>
              row(
                p,
                'player',
                `<span class="tiny dim" style="margin-left:6px">${Math.round(I.persuadeChance(p) * 100)}%</span>`,
                I.persuadeFactors(p)
                  .map(([l, d]) => `${d < 0 ? '−' : '+'}${Math.abs(d)} ${l}`)
                  .join(' · '),
              ),
            )
            .join('') || '<div class="empty">Nobody eligible right now.</div>'
        }</div>`;
    } else {
      const groups = [
        ['GK', 'Goalkeepers'],
        ['DEF', 'Defenders'],
        ['MID', 'Midfielders'],
        ['ATT', 'Attackers'],
      ];
      body = `<div class="row" style="margin-top:6px"><div class="h3 grow">Call-ups <span class="dim small">${picked.size}/23</span></div><button class="btn sm" data-act="ntQuick">Quick pick</button><button class="btn sm" data-act="ntAuto" style="margin-left:6px">Auto-pick</button></div>
        ${
          fin
            ? `<div class="card flat" style="margin:6px 0;padding:8px 10px"><div class="tiny b">Final squad</div><div class="tiny dim" style="margin-top:3px;line-height:1.5">${fin.out.map(([id, why], i) => `${esc(W.short(P(id)))} withdrew (${esc(why)})${fin.ins[i] ? `, ${esc(W.short(P(fin.ins[i])))} called up` : ''}`).join('; ')}.</div></div>`
            : ''
        }
        ${warns.length ? `<div class="card flat" style="margin:6px 0;padding:8px 10px;border:1px solid var(--warn)"><div class="tiny b">Depth</div>${warns.map((w) => `<div class="tiny" style="margin-top:3px">${esc(w)}</div>`).join('')}</div>` : ''}
        <div class="tiny dim" style="margin:4px 0 6px">The best ${pool.length} ${esc(D.NATIONS[t.code].name)} players. Tap a player to open his profile; hold to call him up or drop him. The star keeps a favourite in every Quick pick and Auto-pick. Injured players can't be picked.</div>
        <div class="chips" style="margin-bottom:4px">${[
          ['ca', 'Ability'],
          ['form', 'Form'],
          ['apps', 'Games'],
          ['fit', 'Fitness'],
        ]
          .map(
            ([k, l]) => `<button class="chip ${sort === k ? 'on' : ''}" data-act="ntSort" data-k="${k}">${l}</button>`,
          )
          .join('')}</div>
        ${groups
          .map(([g, l]) => {
            const ps = pool.filter((p) => D.POS_GROUP[p.pos] === g).sort(by);
            return ps.length
              ? `<div class="small b dim" style="margin:10px 0 2px">${l.toUpperCase()} · ${ps.filter((p) => picked.has(p.id)).length}/${ps.length}</div><div class="list">${ps.map((p) => row(p, 'ntPick', `<button class="btn sm" style="margin-left:6px;min-width:44px;min-height:44px" data-act="ntLock" data-id="${p.id}" aria-label="Favourite">${(t.locks || []).includes(p.id) ? '★' : '☆'}</button>`)).join('')}</div>`
              : '';
          })
          .join('')}`;
    }
    const html = `<div class="chips" style="margin-bottom:6px;flex-wrap:wrap">${sub('lineup', 'Lineup')}${sub('squad', 'Call-ups')}${sub('prepare', 'Prepare')}${sub('youth', 'Under-21s')}${sub('leftout', 'Left out')}${sub('eligible', 'Eligible players')}${sub('natural', 'Naturalising')}</div>
      ${body}`;
    return html;
  };
  UI.acts.ntRole = (d, el) => {
    const t = T(S().user.nation),
      v = el.value || null;
    if (d.k === 'capt') t.capt = v;
    else {
      t.tactic.sp = t.tactic.sp || {};
      if (v) t.tactic.sp[d.k] = v;
      else delete t.tactic.sp[d.k];
    }
    UI.save();
  };
  UI.acts.ntPersuade = (d) => {
    const r = FM.Intl.persuade(d.id);
    UI.toast(r.msg, 4500);
    UI.save();
    UI.render();
    if (document.querySelector('.sheet-wrap')) UI.acts.player({ id: d.id });
  };
  UI.acts.ntTac = (d) => {
    const t = T(S().user.nation);
    if (d.k === 'formation') {
      t.tactic.formation = d.v;
      t.tactic.roles = W.defaultRoles(d.v);
    } else t.tactic[d.k] = d.v;
    UI.save();
    UI.ntSquadSheet();
  };
  // Telling a player who has been left out why: a fit, senior player takes it better from a manager who explains
  UI.acts.ntTalk = (d) => {
    const p = P(d.id);
    if (!p || p.ntTalked === S().day) return;
    p.ntTalked = S().day;
    const senior = p.intl && p.intl.caps >= 20;
    p.morale = U.clamp(p.morale + (senior ? 3 : 5), 0, 100);
    UI.save();
    UI.toast(
      senior
        ? `${W.short(p)} is not happy to be left out, but he appreciates the call.`
        : `${W.short(p)} takes it well: he knows where he stands.`,
      3500,
    );
    UI.ntSquadSheet();
  };
  UI.acts.ntYouthFocus = () => {
    const t = T(S().user.nation);
    t.youthFocus = t.youthFocus === 'play' ? null : 'play';
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntRotate = () => {
    const t = T(S().user.nation);
    t.rotate = !t.rotate;
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntCampLen = (d) => {
    T(S().user.nation).campLength = d.k;
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntAuto2 = () => {
    const t = T(S().user.nation);
    t.auto = !t.auto;
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntStaff = (d) => {
    UI._ntStaff = UI._ntStaff === d.k ? null : d.k;
    UI.ntSquadSheet();
  };
  UI.acts.ntAppoint = (d) => {
    const r = FM.Intl.appoint(T(S().user.nation), d.k, d.id);
    UI.toast(r.msg, 3500);
    if (r.ok) UI._ntStaff = null;
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntRelease = (d) => {
    FM.Intl.release(T(S().user.nation), d.k);
    UI._ntStaff = null;
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntCamp = (d) => {
    T(S().user.nation).campFocus = d.k;
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntFriendly = (d) => {
    FM.Intl.bookFriendly(d.id || null, d.kind);
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntSort = (d) => {
    UI._ntSort = d.k;
    UI.ntSquadSheet();
  };
  UI.acts.ntLock = (d) => {
    const on = FM.Intl.toggleLock(S().user.nation.replace(/^n_/, ''), d.id);
    UI.toast(
      on
        ? `${W.short(P(d.id))} is a favourite: he is picked whenever he is fit.`
        : `${W.short(P(d.id))} is no longer a favourite.`,
      2500,
    );
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntQuick = () => {
    const t = T(S().user.nation);
    t.picks = FM.Intl.quickPick(t.code);
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntAuto = () => {
    T(S().user.nation).picks = null;
    UI.save();
    UI.ntSquadSheet();
  };
  UI.acts.ntPick = (d) => {
    const t = T(S().user.nation),
      p = P(d.id);
    let picks = FM.Intl.squad(t.code).map((q) => q.id);
    if (picks.includes(d.id)) {
      // (a squad keeps three goalkeepers)
      if (p.pos === 'GK' && picks.filter((x) => P(x).pos === 'GK').length <= FM.Intl.MIN_KEEPERS)
        return UI.toast(`A squad needs at least ${U.plural(FM.Intl.MIN_KEEPERS, 'goalkeeper')}.`);
      picks = picks.filter((x) => x !== d.id);
    } else {
      if (!FM.Intl.fit(p)) return UI.toast('He is unavailable.');
      if (picks.length >= 23) return UI.toast('Squad is full (23). Drop someone first.');
      picks.push(d.id);
    }
    t.picks = picks;
    UI.save();
    UI.ntSquadSheet();
  };
})();
