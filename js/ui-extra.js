// Extra screens: season preview, pre-season planner, assistant notes, staff market,
// scouting hub, offers/loans with fine-grained steppers, comparison, richer post-match analysis.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W,
    UI = FM.UI,
    C = UI.C,
    MV = FM.MatchView;
  const esc = U.esc;
  const S = () => FM.S;
  const club = () => W.userClub();
  const P = (id) => FM.S.players[id];
  const CL = (id) => FM.S.clubs[id];
  const chipRow = (act, key, cur, opts, extra = '') =>
    `<div class="chips" style="flex-wrap:wrap;margin-top:6px">${opts.map(([v, l]) => `<button class="chip ${String(cur) === String(v) ? 'on' : ''}" data-act="${act}" data-k="${key}" data-v="${v}" ${extra}>${l}</button>`).join('')}</div>`;
  const gradeBadge = (g, size = 30) =>
    `<span class="grade g${g === '?' ? 'X' : g}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.55)}px">${g}</span>`;
  // The advice with its reason, so "Sign" on a poor player or "Monitor" on a good one is explained: a scout's own advice carries the
  // reason that scout gave
  const REC_WHY = {
    Sign: 'good value',
    Loan: 'one for the future',
    Avoid: 'below your level',
    Monitor: 'not good enough yet',
    covered: 'squad covered there',
    pricey: 'too expensive',
  };
  const recPill = (x) => {
    const r = x.rec,
      why = x.why ?? x.recWhy;
    return r
      ? `<span class="pill ${r === 'Sign' ? 'good' : r === 'Loan' ? 'acc' : r === 'Avoid' ? 'bad' : ''}" title="Value verdict: the scouts' advice and why">${esc(r === 'Scout' ? 'Scout more' : r + ': ' + (REC_WHY[why] || REC_WHY[r] || ''))}</span>`
      : '';
  };
  const knowBar = (k) =>
    `<div class="bar" style="height:4px;width:54px"><i style="width:${k}%;background:${k >= 70 ? 'var(--good)' : k >= 35 ? 'var(--warn)' : 'var(--bad)'}"></i></div>`;

  // ======================= Player card pieces =======================
  // What each scout who has watched him makes of the player: his grade, his advice and what he singled out. Two scouts can
  // disagree, and one leans toward athletes, another toward technique.
  UI.opinionsBlock = function (p, v) {
    if (!v.opinions || !v.opinions.length)
      return v.quote
        ? `<div class="q" style="margin:8px 0;padding:10px 12px;background:var(--card2);border-radius:12px;font-size:13.5px;border-left:3px solid var(--acc2);font-style:italic">${esc(v.quote)}</div>`
        : '';
    const u = S().user,
      lean = {
        physical: 'is impressed by athletes',
        technical: 'is impressed by technique',
        rounded: 'weighs the whole player',
      };
    const one = (o) =>
      `<div class="q" style="margin:8px 0;padding:10px 12px;background:var(--card2);border-radius:12px;font-size:13.5px;border-left:3px solid var(--acc2)"><div class="row" style="gap:8px;align-items:center">${gradeBadge(o.grade, 26)}<div class="grow"><div class="small b">${o.scout ? esc(o.scout.fn + ' ' + o.scout.ln) : 'The assistant'}</div><div class="tiny dim">${o.scout ? lean[o.lean] : 'a quick look'}</div></div>${recPill(o)}</div><div style="margin-top:6px;font-style:italic">${esc(o.quote)}</div></div>`;
    const more = v.opinions.length === 1 && u.scouts.length >= 2 && v.k < 100 && !v.own;
    return `${v.opinions.map(one).join('')}${v.disagree ? '<div class="warnline" style="margin:8px 0">The scouts disagree. Weigh them up: it is your decision.</div>' : ''}${more ? `<button class="btn sm block" style="margin:4px 0 8px" data-act="scoutPlayer" data-id="${p.id}">Ask another scout for a second opinion</button>` : ''}`;
  };
  // What he would cost, three ways, and what he would do for the side
  UI.pricesBlock = function (p, v, isFree) {
    const pr = FM.Scouting.prices(p, v.k);
    const need = v.need;
    const needLine = need
      ? need.helps
        ? `<div class="phrase"><span>${UI.ico('wall')}</span><span>${need.replaces ? `He would push <b>${esc(W.short(need.replaces))}</b> for a place (${need.delta >= 0 ? '+' : ''}${Math.round(need.delta)})` : 'He fills a gap in the squad'}${need.short ? ` · you are short at ${esc(p.pos)} (${need.depth} of ${need.want})` : ''}</span></div>`
        : `<div class="phrase"><span>${UI.ico('wall')}</span><span>Your <b>${p.pos}</b> spot is covered: he would not improve the eleven (${Math.round(need.delta)})</span></div>`
      : '';
    if (isFree || !pr || !p.clubId)
      return `${needLine}<div class="row small" style="margin-top:10px"><span class="grow muted">${isFree ? 'Free agent — wants' : 'Estimated fee'}</span><b>${isFree ? U.money(FM.Transfers.wageDemand(p, club())) + '/wk' : v.fee != null ? '~' + U.money(v.fee) : '?'}</b></div>`;
    const row = (l, val, note) =>
      `<div class="row small" style="margin-top:6px"><span class="grow muted">${l}${note ? `<div class="tiny dim">${note}</div>` : ''}</span><b>${val}</b></div>`;
    const gap = pr.analytics ? Math.round((pr.agent / pr.analytics - 1) * 100) : null;
    return `${needLine}<div class="h3" style="margin-top:12px">What he would cost</div>
      ${row('Analytics: his worth', pr.analytics ? `~${U.money(pr.analytics)}` : '?', pr.analytics ? 'from his output, age and potential' : 'needs an analytics department (level 1)')}
      ${row('The seller wants', `~${U.money(pr.agent)}`, gap != null ? `${gap >= 0 ? gap + '% above' : -gap + '% below'} the analytics estimate` : '')}
      ${pr.director == null ? row('Sporting director', 'Vacant', 'hire one in the staff screen for a view on the price') : row('Sporting director: could get it done for', `~${U.money(pr.director)}`, `${pr.directorKnows === 'sure' ? 'he is sure' : pr.directorKnows === 'fairly sure' ? 'he is fairly sure' : 'he is guessing'}`)}
      <div class="tiny dim" style="margin-top:6px">Three views of one price: which to believe is your decision.</div>`;
  };
  UI.reportCard = function (p, v) {
    const s = S();
    const reg = FM.Scouting.region(p);
    const isFree = !p.clubId;
    const loanT = p.clubId && !p.loan ? FM.Transfers.loanTerms(p) : null;
    return `<div class="card"><div class="row" style="align-items:flex-start">${gradeBadge(v.grade, 44)}<div class="grow"><div class="h3">Scout report</div><div class="small dim">${v.scout ? `${esc(v.scout.fn + ' ' + v.scout.ln)} · ${Math.round(v.scout.regions[reg] * 100)}% knowledge of ${D.REGIONS[reg]}` : 'No dedicated report yet'}</div><div class="row" style="margin-top:6px;gap:6px">${recPill(v)}<span class="pill">${Math.round(v.k)}% known</span></div></div></div>
      <div class="h2" style="margin:12px 0 4px">“${esc(v.verdict)}”</div>
      ${v.expect ? `<div class="phrase"><span>${UI.ico('shirt')}</span><span${v.expect[1] ? ` style="color:var(--${v.expect[1]})"` : ''}>${esc(v.expect[0])}</span></div>` : ''}
      ${UI.opinionsBlock(p, v)}
      ${v.strengths.map((t) => `<div class="phrase"><span>✓</span><span>${esc(t)}</span></div>`).join('')}
      ${v.weaknesses.map((t) => `<div class="phrase"><span>${UI.ico('alert')}</span><span>${esc(t)}</span></div>`).join('')}
      ${v.k < 25 ? '<div class="lock">Strengths & weaknesses — needs more scouting</div>' : ''}
      <div class="hr"></div>
      <div class="phrase"><span>${UI.ico('brain')}</span><span>${v.personality ? `Personality: <b>${esc(v.personality)}</b>` : '<span class="dim">Personality unknown (50%)</span>'}</span></div>
      <div class="phrase"><span>${UI.ico('stethoscope')}</span><span>${v.injury ? esc(v.injury) : '<span class="dim">Injury history unknown (55%)</span>'}</span></div>
      ${v.hidden ? v.hidden.map((h) => `<div class="phrase"><span>${UI.ico('search')}</span><span>${esc(h)}</span></div>`).join('') : `<div class="phrase"><span>${UI.ico('search')}</span><span class="dim">Hidden attributes unlock at 75%</span></div>`}
      ${v.foot ? `<div class="phrase"><span>${UI.ico('foot')}</span><span>${esc(v.foot)}-footed${v.alt && v.alt.length ? ` · can also play ${v.alt.join(', ')}` : ''}</span></div>` : ''}
      ${v.role ? `<div class="phrase"><span>${UI.ico('masks')}</span><span>Best suited to <b>${esc(v.role)}</b></span></div>` : ''}
      ${v.situation ? `<div class="phrase"><span>${UI.ico('clipboard')}</span><span>${esc(v.situation)}</span></div>` : ''}
      ${v.mental ? v.mental.map((t) => `<div class="phrase"><span>${UI.ico('compass')}</span><span>${esc(t)}</span></div>`).join('') : ''}
      ${v.agent ? `<div class="phrase"><span>${UI.ico('briefcase')}</span><span>${esc(v.agent.name)} (${esc(v.agent.style)}) · would want ~${U.money(v.wageAsk)}/wk from us</span></div>` : ''}
      <div class="phrase"><span>${UI.ico('puzzle')}</span><span>Tactical fit: best as <b>${v.fit.slot}</b> (${esc(v.fit.role)}) in your ${s.user.tactic.formation}</span></div>
      ${(() => {
        const su = FM.Scouting.suits(p, v);
        return su
          ? `<div class="phrase" style="margin-top:6px"><span>${UI.ico('compass')}</span><span${su.tone ? ` style="color:var(--${su.tone === 'warn' ? 'warn' : su.tone})"` : ''}><b>${esc(su.label)}</b></span></div>${su.lines.map(([t, tone]) => `<div class="tiny" style="margin:1px 0 1px 26px;${tone ? `color:var(--${tone})` : 'opacity:.75'}">${esc(t)}</div>`).join('')}`
          : '';
      })()}
      ${!v.own && FM.Scouting.nextRung(v.k) ? `<div class="tiny dim" style="margin-top:6px">${Math.round(v.k)}% known · at ${FM.Scouting.nextRung(v.k)[0]}%: ${esc(FM.Scouting.nextRung(v.k)[1])}</div>` : ''}
      <div class="phrase"><span>${UI.ico('trendUp')}</span><span>Potential confidence: <b>${v.confidence}</b>${v.own ? '' : ` · ${Math.round(v.k)}% known`}</span></div>
      ${v.moneyball ? `<div class="warnline" style="margin-top:8px;color:var(--acc2);background:color-mix(in srgb,var(--acc2) 12%,transparent)">${esc(v.moneyball)}</div>` : ''}
      ${UI.pricesBlock(p, v, isFree)}
      ${loanT && loanT.available ? `<div class="row small" style="margin-top:4px"><span class="grow muted">Loan possible</span><b>~${Math.round(Math.min(1, loanT.share) * 100)}% of wages</b></div>` : ''}
      <div class="row btnrow" style="gap:6px;margin-top:12px;flex-wrap:wrap"><button class="btn sm grow" data-act="scoutPlayer" data-id="${p.id}">Scout</button><button class="btn sm grow" data-act="shortlist" data-id="${p.id}">${s.user.shortlist.includes(p.id) ? '★ Listed' : '☆ Shortlist'}</button><button class="btn sm grow" data-act="compare" data-id="${p.id}" style="flex:1 1 auto;padding:11px 10px;white-space:nowrap">Compare</button>${UI.trialButton(p)}${p.loan ? '' : holdLine(p) ? `<button class="btn sm grow" disabled style="opacity:.6">Make offer</button>` : `<button class="btn sm pri grow" data-act="offer" data-id="${p.id}">${isFree ? 'Offer contract' : 'Make offer'}</button>`}</div>${s.user.shortlist.includes(p.id) ? tagBlock(p) : ''}${holdLine(p) ? `<div class="warnline" style="margin-top:8px">${esc(holdLine(p))}</div>` : ''}</div>`;
  };

  // what is helping and holding back a young player of yours
  UI.growthNote = (p) => {
    const r = FM.Season.growthReasons(p);
    if (!r || !(r.good.length + r.bad.length)) return '';
    const line = (t, icon, tone) =>
      `<div class="phrase"><span style="color:var(--${tone})">${icon}</span><span>${esc(t)}</span></div>`;
    return `<div class="card flat" style="margin-bottom:12px"><div class="h3">${esc(r.title)}</div>${r.good.map((t) => line(t, '✓', 'good')).join('')}${r.bad.map((t) => line(t, UI.ico('alert'), 'warn')).join('')}</div>`;
  };
  UI.ownActions = function (p) {
    if (p.loan && W.isUser(p.loan.from)) return UI.growthNote(p) + UI.loanLine(p); // (yours, out on loan: his club, his games, bringing him back)
    if (p.loan)
      return `<div class="warnline">On loan from ${esc(CL(p.loan.from).name)} until the end of the season. You pay ${Math.round(p.loan.share * 100)}% of his wages.</div>`;
    return `${UI.growthNote(p)}<div class="row pbtns" style="gap:6px;margin-bottom:12px;flex-wrap:wrap"><button class="btn sm grow" data-act="listPlayer" data-id="${p.id}">${p.listed ? 'Unlist' : 'Transfer list'}</button>${p.listed ? `<button class="btn sm grow pri" data-act="offerClubs" data-id="${p.id}">Offer to clubs</button>` : ''}<button class="btn sm grow" data-act="renew" data-id="${p.id}">Renew</button><button class="btn sm grow" data-act="pMore" data-id="${p.id}">More ▾</button></div>`;
  };

  // a nation's youth rating with its last move (▲ or ▼)
  UI.regionYouth = (reg) => {
    const y = FM.Season.regionYouth(reg);
    return `${Math.round(y.r)}${y.d >= 0.5 ? ' ▲' : y.d <= -0.5 ? ' ▼' : ''}`;
  };
  // a nation's youth rating over the seasons: a line, its range and where it stands in the world
  UI.youthLine = (code) => {
    const h = FM.Season.youthHistory(code);
    const rank = D.nationCodes().filter((k) => FM.Season.youthRating(k) > FM.Season.youthRating(code)).length + 1;
    let svg = '';
    if (h.length >= 3) {
      const v = h.map((p) => p[1]),
        lo = Math.min(...v),
        hi = Math.max(...v),
        w = 120,
        ht = 26,
        pts = v
          .map(
            (x, i) =>
              `${((i / (v.length - 1)) * w).toFixed(1)},${(ht - 2 - ((x - lo) / (hi - lo || 1)) * (ht - 4)).toFixed(1)}`,
          )
          .join(' ');
      svg = `<svg width="${w}" height="${ht}" viewBox="0 0 ${w} ${ht}" style="vertical-align:middle;margin-left:8px" aria-label="Youth rating by season"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg> <span style="opacity:.7">${h[0][0]}–${h[h.length - 1][0]}: ${lo.toFixed(0)} to ${hi.toFixed(0)}</span>`;
    }
    return `<div class="small" style="margin-top:8px">Youth rating ${UI.youthBadge(code)} · #${rank} in the world${svg}</div>`;
  };
  UI.youthBadge = (code) => {
    const r = FM.Season.youthRating(code),
      d = FM.Season.youthTrend(code);
    return `${Math.round(r)}${d >= 0.5 ? ' ▲' : d <= -0.5 ? ' ▼' : ''}`;
  };
  // "Loan out" (the assistant's suggestion) now puts him on the loan list: clubs ask for him, or offer him around
  UI.acts.loanOut = (d) => {
    const p = P(d.id);
    p.loanListed = true;
    UI.toast(`${W.short(p)} is on the loan list: wait for offers, or offer him to clubs from the Transfers tab`, 4000);
    UI.save();
    UI.render();
  };
  UI.acts.acceptLoanOut = (d) => {
    const o = UI._loanOffers[+d.i],
      p = P(d.id);
    FM.Transfers.loan(p, o.club, o.share, 0);
    UI.closeAllSheets();
    UI.toast(`${W.short(p)} joins ${CL(o.club).name} on loan`);
    UI.save();
    UI.render();
  };
  // Loan and release are kept a tap away from the everyday buttons; release still asks first
  UI.acts.pMore = (d) => {
    const p = P(d.id);
    UI.sheet(
      `<div class="col" style="gap:8px"><button class="btn block" data-act="pMoreDo" data-a="loanList" data-id="${p.id}">${p.loanListed ? 'Take off the loan list' : 'Loan list'}</button>${p.loanListed ? `<div class="row" style="gap:4px;flex-wrap:wrap"><span class="tiny dim" style="align-self:center">Loan wishes</span><button class="chip${p.loanWish && p.loanWish.starter ? ' on' : ''}" data-act="loanWish" data-id="${p.id}" data-v="starter">A guaranteed starter</button><button class="chip${p.loanWish && p.loanWish.home ? ' on' : ''}" data-act="loanWish" data-id="${p.id}" data-v="home">In the same country</button></div><button class="btn block pri" data-act="pMoreDo" data-a="offerLoan" data-id="${p.id}">Offer him on loan</button>` : ''}<button class="btn block danger" data-act="pMoreDo" data-a="release" data-id="${p.id}">Release…</button></div>`,
      { title: 'More for ' + W.short(p) },
    );
  };
  // What he asks of a loan: a place as a starter, a club in his own country; the clubs that bid are picked to fit
  UI.acts.loanWish = (d) => {
    const p = P(d.id);
    p.loanWish = { ...(p.loanWish || {}), [d.v]: !(p.loanWish && p.loanWish[d.v]) };
    UI.save();
    UI.acts.pMore(d);
  };
  UI.acts.pMoreDo = (d) => {
    UI.closeSheet();
    UI.acts[d.a](d);
  };
  UI.acts.release = (d) => {
    const p = P(d.id);
    const yrs = Math.max(1, p.contract - S().year + 1);
    const pay = U.roundMoney(p.wage * 52 * yrs * 0.5);
    UI.sheet(
      `<div class="h3">Release ${esc(W.name(p))}?</div><div class="small muted" style="margin:8px 0 14px">He has ${yrs} year(s) left on ${U.money(p.wage)}/wk. Terminating costs a settlement of <b>${U.money(pay)}</b>. He becomes a free agent.</div><button class="btn block danger" data-act="doRelease" data-id="${p.id}">Release for ${U.money(pay)}</button>`,
      { title: 'Release player' },
    );
  };
  UI.acts.doRelease = (d) => {
    const p = P(d.id),
      c = club(),
      yrs = Math.max(1, p.contract - S().year + 1),
      pay = U.roundMoney(p.wage * 52 * yrs * 0.5);
    // what to put back if it was a slip of the finger (UI.acts.releaseUndo)
    const sp = W.spell(p);
    UI._released = {
      id: p.id,
      day: S().day,
      year: S().year,
      pay,
      club: c.id,
      team: p.team,
      contract: p.contract,
      listed: p.listed,
      to: sp.to,
      lineup: (S().user.tactic.lineup || []).slice(),
    };
    c.balance -= pay;
    sp.to = S().year;
    p.clubId = null;
    p.team = undefined; // a free agent is in no youth side
    p.contract = S().year;
    p.listed = false;
    if (S().user.tactic.lineup) S().user.tactic.lineup = S().user.tactic.lineup.map((x) => (x === p.id ? null : x));
    UI.closeAllSheets();
    UI.toast(`${W.short(p)} released`, 2600, { label: 'Undo', act: 'releaseUndo', id: p.id });
    UI.save();
    UI.render();
  };

  // Takes back a release made a moment ago: the player returns on his old contract and the settlement is paid back. Only while
  // he is still nobody's and the day has not moved on.
  UI.acts.releaseUndo = (d) => {
    const r = UI._released,
      p = r && P(d.id);
    if (!r || r.id !== d.id || !p || p.clubId || r.day !== S().day || r.year !== S().year) {
      UI.toast('Too late to undo that');
      return;
    }
    const c = S().clubs[r.club];
    c.balance += r.pay;
    p.clubId = r.club;
    p.team = r.team;
    p.contract = r.contract;
    p.listed = r.listed;
    W.spell(p).to = r.to;
    S().user.tactic.lineup = r.lineup;
    UI._released = null;
    UI.toast(`${W.short(p)} is back`);
    UI.save();
    UI.render();
  };

  // ---------- Compare ----------
  C.radar2 = function (a, b, size = 240) {
    const axes = a.pos === 'GK' ? D.RADAR_GK : D.RADAR;
    const keys = Object.keys(axes),
      n = keys.length,
      cx = size / 2,
      cy = size / 2,
      R = size / 2 - 32;
    const pt = (i, v) => {
      const t = -Math.PI / 2 + (i / n) * Math.PI * 2;
      return [cx + Math.cos(t) * R * v, cy + Math.sin(t) * R * v];
    };
    let g = '';
    [0.25, 0.5, 0.75, 1].forEach(
      (f) =>
        (g += `<polygon points="${keys.map((_, i) => pt(i, f).join(',')).join(' ')}" fill="none" stroke="var(--line)"/>`),
    );
    const poly = (p, col, dash) =>
      `<polygon points="${keys.map((k, i) => pt(i, U.avg(axes[k], (x) => FM.Scouting.noisy(p, x)) / 20).join(',')).join(' ')}" fill="${col}" fill-opacity=".18" stroke="${col}" stroke-width="2" ${dash ? 'stroke-dasharray="5 3"' : ''}/>`;
    const labels = keys
      .map((k, i) => {
        const [x, y] = pt(i, 1.2);
        return `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--ink2)">${k}</text>`;
      })
      .join('');
    return `<svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:${size}px;display:block;margin:auto">${g}${poly(a, 'var(--acc2)')}${poly(b, 'var(--acc)', true)}${labels}</svg>`;
  };
  UI.acts.compare = (d) => {
    const t = P(d.id),
      v = FM.Scouting.view(t);
    const sq = W.squad(club().id).filter((p) => (t.pos === 'GK') === (p.pos === 'GK'));
    const mine = sq.sort((a, b) => W.effAt(b, v.fit.slot) - W.effAt(a, v.fit.slot))[0];
    if (!mine) return UI.toast('No comparable player in your squad');
    if (v.k < 40) return UI.toast('Scout him more first (40% knowledge needed)');
    const unc = Math.round((1 - v.k / 100) * 6);
    const keys = D.ATTRS.filter((k) => t.pos === 'GK' || !['reflexes', 'handling'].includes(k));
    const rows = keys
      .map((k) => {
        const a = Math.round(mine.attrs[k]),
          b = Math.round(t.attrs[k]);
        const rg = unc ? FM.Scouting.attrRange(t, k, v.k) : null,
          lo = rg ? rg[0] : b,
          hi = rg ? rg[1] : b,
          better = lo > a ? 'var(--good)' : hi < a ? 'var(--bad)' : 'var(--ink2)';
        return `<div class="row small" style="padding:4px 0"><b style="width:28px;text-align:center;color:var(--acc2)">${a}</b><span class="grow center muted">${D.ATTR_LABEL[k]}</span><b style="width:44px;text-align:center;color:${better}">${rg ? `${rg[0]}–${rg[1]}` : b}</b></div>`;
      })
      .join('');
    UI.sheet(
      `<div class="row" style="justify-content:space-between"><div><div class="tiny dim b">YOUR BEST AT ${v.fit.slot}</div><div class="b" style="color:var(--acc2)">${esc(W.name(mine))}</div><div class="tiny dim">${W.age(mine)} · ${U.money(mine.value)} · ${U.money(mine.wage)}/wk</div></div><div style="text-align:right"><div class="tiny dim b">TARGET</div><div class="b" style="color:var(--acc)">${esc(W.name(t))}</div><div class="tiny dim">${W.age(t)} · ${v.fee ? '~' + U.money(v.fee) : 'free'}</div></div></div>
      <div class="card" style="margin-top:12px">${C.radar2(mine, t)}<div class="row tiny" style="justify-content:center;gap:14px;margin-top:4px"><span style="color:var(--acc2)">■ ${esc(mine.ln)}</span><span style="color:var(--acc)">■ ${esc(t.ln)}${unc ? ' (approx.)' : ''}</span></div></div>
      <div class="card">${rows}</div>
      <div class="small muted center">Green = clearly better than your man. Ranges narrow as scouting knowledge grows.</div>`,
      { title: 'Compare' },
    );
  };

  // ---------- Offers: fine-grained steppers, contract length, loans ----------
  UI.acts.offer = (d) => {
    const p = P(d.id),
      c = club();
    const held = p.clubId && !p.loan && FM.Transfers.blockOf(p);
    if (held) return UI.toast(held, 5000);
    const mode = p.clubId && !p.loan && FM.Scouting.view(p).rec === 'Loan' ? 'loan' : 'transfer';
    UI._offer = {
      pid: p.id,
      mode,
      fee: p.clubId ? FM.Transfers.userAsk(p) : 0,
      wage: FM.Transfers.wageDemand(p, c),
      years: 3,
      share: 0.5,
      loanFee: 0,
    };
    UI.offerSheet();
  };
  // Steps of 5%, 10% and 25% of the figure being negotiated (a flat ±1M is nothing on a fee of 20M and everything on one of 100K), each
  // rounded to a figure that reads well
  const pctSteps = (base) => {
    const b = Math.max(base, 1000),
      s = [0.05, 0.1, 0.25].map((x) => niceStep(b * x));
    return [-s[2], -s[1], -s[0], s[0], s[1], s[2]];
  };
  const stepBtns = (field, steps) =>
    `<div class="row" style="gap:4px;margin-top:6px;flex-wrap:wrap">${steps.map((st) => `<button class="btn sm" style="flex:1;padding:7px 2px;font-size:12px" data-act="ofStep" data-f="${field}" data-v="${st}">${st > 0 ? '+' : '−'}${U.money(Math.abs(st)).replace('$', '')}</button>`).join('')}</div>`;
  UI.offerSheet = function (msg) {
    const o = UI._offer,
      p = P(o.pid),
      c = club(),
      T = FM.Transfers;
    const ask = p.clubId ? T.userAsk(p) : 0,
      dem = T.wageDemand(p, c);
    const loanable = p.clubId && !p.loan;
    const dir = FM.Staff.get('director');
    const tabs = loanable
      ? `<div class="seg" style="margin:10px 0">${[
          ['transfer', 'Permanent'],
          ['loan', 'Loan'],
        ]
          .map(([k, l]) => `<button class="${o.mode === k ? 'on' : ''}" data-act="ofMode" data-v="${k}">${l}</button>`)
          .join('')}</div>`
      : '';
    let body = '';
    if (o.mode === 'transfer') {
      body = `${
        p.clubId
          ? `<div class="row" style="margin-top:12px"><div class="h3 grow">Transfer fee</div><span class="tiny dim">asking ~${U.money(ask)}</span></div>
        <div class="row" style="gap:8px;margin-top:6px"><input type="number" inputmode="numeric" min="0" step="1000" value="${o.fee}" data-input="ofNum" data-f="fee" class="numin"><b id="ofFee" style="min-width:74px;text-align:right">${U.money(o.fee)}</b></div>
        ${stepBtns('fee', pctSteps(ask || o.fee))}`
          : `<div class="warnline" style="margin-top:12px">Free agent — no fee. Signing-on bonus ${U.money(T.signingBonus(p, o.wage))} (10 weeks' wages).</div>`
      }
        <div class="row" style="margin-top:14px"><div class="h3 grow">Weekly wage</div><span class="tiny dim">agent wants ${U.money(dem)}</span></div>
        <div class="row" style="gap:8px;margin-top:6px"><input type="number" inputmode="numeric" min="0" step="50" value="${o.wage}" data-input="ofNum" data-f="wage" class="numin"><b id="ofWage" style="min-width:74px;text-align:right">${U.money(o.wage)}</b></div>
        ${stepBtns('wage', pctSteps(o.wage))}
        <div class="h3" style="margin-top:14px">Contract length</div>${chipRow('ofSet', 'years', o.years, [
          [1, '1 yr'],
          [2, '2 yrs'],
          [3, '3 yrs'],
          [4, '4 yrs'],
          [5, '5 yrs'],
        ])}
        <div class="small dim" style="margin-top:6px">Total cost over the deal: <b>${U.money(o.fee + o.wage * D.WAGE_WEEKS * o.years + T.signingBonus(p, o.wage))}</b> <span class="tiny">(wages are paid for ${U.plural(D.WAGE_WEEKS, 'week')} a year)</span></div>`;
    } else {
      body = `<div class="h3" style="margin-top:12px">Share of wages you pay</div>${chipRow('ofSet', 'share', o.share, [
        [0.25, '25%'],
        [0.5, '50%'],
        [0.75, '75%'],
        [1, '100%'],
      ])}
        <div class="small dim" style="margin-top:6px">That's ${U.money(p.wage * o.share)}/wk of his ${U.money(p.wage)}/wk.</div>
        <div class="row" style="margin-top:14px"><div class="h3 grow">Loan fee (optional)</div></div>
        <div class="row" style="gap:8px;margin-top:6px"><input type="number" inputmode="numeric" min="0" step="1000" value="${o.loanFee}" data-input="ofNum" data-f="loanFee" class="numin"><b id="ofLoanFee" style="min-width:74px;text-align:right">${U.money(o.loanFee)}</b></div>
        ${stepBtns('loanFee', pctSteps(ask * 0.2 || o.loanFee).slice(1, 5))}
        <div class="small dim" style="margin-top:6px">A fee of ~5% of his value (${U.money(p.value * 0.05)}) makes his club more flexible on wages. He returns at the end of the season.</div>`;
    }
    const html = `<div class="row">${C.pos(p)}<div class="grow b">${esc(W.name(p))} <span class="dim small">${W.age(p)}</span></div>${p.clubId ? C.crest(CL(p.clubId), 26) : '<span class="pill">Free agent</span>'}</div>
      <div class="small dim" style="margin-top:6px">Budget ${U.money(c.budget)} · Window ${FM.Season.windowOpen() ? '<b style="color:var(--acc)">open</b>' : '<b style="color:var(--bad)">closed</b>'}${dir.vacant ? '' : ` · ${esc(dir.fn + ' ' + dir.ln)} negotiating (${U.staffText(dir.ability)})`}</div>
      ${tabs}${body}
      ${msg ? `<div class="reply" style="margin-top:12px">${esc(msg)}</div>` : ''}
      <button class="btn pri block" style="margin-top:16px" data-act="submitOffer">${o.mode === 'loan' ? 'Propose loan' : p.clubId ? 'Submit offer' : 'Offer contract'}</button>`;
    if (document.querySelector('.sheet-wrap .offer-sheet')) UI.refreshSheet(`<div class="offer-sheet">${html}</div>`);
    else UI.sheet(`<div class="offer-sheet">${html}</div>`, { title: 'Negotiation' });
  };
  UI.acts.ofMode = (d) => {
    UI._offer.mode = d.v;
    UI.offerSheet();
  };
  UI.acts.ofSet = (d) => {
    UI._offer[d.k] = +d.v;
    UI.offerSheet();
  };
  UI.acts.ofStep = (d) => {
    const o = UI._offer;
    o[d.f] = Math.max(0, o[d.f] + +d.v);
    UI.offerSheet();
  };
  UI.acts.ofNum = (d, el) => {
    const o = UI._offer;
    o[d.f] = Math.max(0, Math.round(+el.value || 0));
    const id = { fee: 'ofFee', wage: 'ofWage', loanFee: 'ofLoanFee' }[d.f];
    const b = document.getElementById(id);
    if (b) b.textContent = U.money(o[d.f]);
  };
  // The reason a player cannot be bid for yet, shown beside the greyed-out button (the date it lifts is in it)
  const holdLine = (p) => (p.clubId && !p.loan ? FM.Transfers.blockOf(p) : '');
  UI.acts.submitOffer = () => {
    const o = UI._offer,
      p = P(o.pid);
    const r =
      o.mode === 'loan'
        ? FM.Transfers.loanOffer(o.pid, o.share, o.loanFee)
        : FM.Transfers.offer(o.pid, p.clubId ? o.fee : 0, o.wage);
    if (r.ok) {
      if (o.mode === 'transfer') p.contract = S().year + o.years - 1;
      UI.closeAllSheets();
      UI.toast(r.msg, 3500);
      UI.save();
      UI.render();
      return;
    }
    // (a refusal is never silent: it is said in the sheet and, when the player would not hear of it, kept in the feed)
    if (r.block)
      FM.News.add({
        type: 'club',
        title: `${W.short(p)}: no offer possible yet`,
        body: r.msg,
        pid: p.id,
        clubId: p.clubId,
      });
    if (r.counter) {
      if (o.mode === 'loan') o.share = r.counter;
      else o.fee = r.counter;
    }
    if (r.wageDemand) o.wage = r.wageDemand;
    UI.offerSheet(r.msg);
  };

  // ======================= Squad: assistant notes + loans =======================
  const origSquad = UI.screens.squad;
  UI.screens.squad = function () {
    const html = origSquad();
    if (UI.sub.squad !== 'list') return html;
    const a = FM.Advice.assistant();
    const out = Object.values(S().players).filter((p) => p.loan && W.isUser(p.loan.from));
    const notesFull = `<div class="card"><div class="row"><div class="grow"><div class="h3">${esc(a.who)}'s notes</div><div class="tiny dim">${a.role}${a.personality ? ' · ' + esc(a.personality) : ''}</div></div></div>
      ${a.notes
        .slice(0, UI._notesAll ? 99 : 2)
        .map(
          (n) =>
            `<div class="row small note" style="padding:8px 0;border-top:1px solid var(--line);align-items:flex-start"><span>${UI.ico(n.icon)}</span><span class="grow ${n.pid ? 'tap' : ''}" ${n.pid ? `data-act="player" data-id="${n.pid}"` : ''}>${esc(n.text)}</span>${n.act ? `<button class="btn sm" data-act="noteAct" data-key="${n.key}" data-a="${n.act.act}" ${n.act.id ? `data-id="${n.act.id}"` : ''}>${esc(n.act.label)}</button>` : ''}${n.key ? `<button class="icon-btn" style="width:40px;height:40px;font-size:14px" title="Done" data-act="noteDone" data-key="${n.key}">✓</button>` : ''}</div>`,
        )
        .join(
          '',
        )}${a.notes.length > 2 ? `<button class="btn sm block" style="margin-top:8px" data-act="notesMore">${UI._notesAll ? 'Show fewer' : `Show ${a.notes.length - 2} more`}</button>` : ''}</div>`;
    const notes = !a.notes.length
      ? ''
      : UI._notesAll
        ? notesFull
        : `<button class="card row tap" style="width:100%;text-align:left;min-height:44px" data-act="notesMore"><div class="grow small"><b>${U.plural(a.notes.length, 'note')}</b> from your assistant</div><span class="dim">›</span></button>`;
    const loans = out.length
      ? `<div class="sec"><div class="h3">Out on loan</div><span class="dim small">${out.length}</span></div><div class="card flat list" style="padding:4px 12px">${out.map((p) => C.playerRow(p, ` · at ${esc(CL(p.clubId).name)} · ${p.season.apps} apps${p.form.length ? ' · ' + U.avg(p.form.slice(-5)).toFixed(1) : ''}`)).join('')}</div>`
      : '';
    const i = html.indexOf('<div class="row small dim"');
    return html.slice(0, i) + notes + html.slice(i) + loans;
  };
  UI.acts.notesMore = () => {
    UI._notesAll = !UI._notesAll;
    UI.render();
  };
  // Acting on a note (or ticking it off) removes it from the assistant's list
  UI.acts.noteAct = (d) => {
    FM.Advice.done(d.key);
    const tab = UI.tab;
    UI.acts[d.a]({ id: d.id });
    if (UI.tab === tab && !['loanOut', 'release'].includes(d.a)) UI.render();
    else if (UI.tab === tab) {
      const y = document.getElementById('main').scrollTop;
      UI.render();
      document.getElementById('main').scrollTop = y;
    }
    UI.save();
  };
  UI.acts.noteDone = (d, el) => {
    FM.Advice.done(d.key);
    const row = el.closest('.note');
    if (row) {
      row.style.transition = 'opacity .25s, transform .25s';
      row.style.opacity = '0';
      row.style.transform = 'translateX(24px)';
      setTimeout(() => UI.render(), 260);
    } else UI.render();
    UI.save();
  };
  UI.acts.swapIn = (d) => {
    const [i, pid] = d.id.split(':');
    UI.acts.pickSlot({ i, id: pid });
    UI.toast('Lineup updated');
  };
  UI.acts.scoutNeed = (d) => {
    UI.sub.scout = 'hub';
    UI._as = { ...UI._as, pos: d.id, scout: S().user.scouts[0] };
    UI.go('scout');
    UI.assignSheet();
  };
  UI.acts.goFree = (d) => {
    UI.sub.transfers = 'free';
    UI._fq = { pos: d.id };
    UI.go('transfers');
  };

  // ======================= Staff =======================
  // A member of staff's attributes for his role as bars (1 to 20): what he is good and bad at
  UI.staffAttrsHtml = (st) => {
    const list = st && !st.vacant && D.STAFF_ATTRS[st.role];
    if (!list) return '';
    const at = W.staffAttrs(st);
    return `<div class="tiny dim" style="margin-top:10px;letter-spacing:1px">ATTRIBUTES</div>${list
      .map(
        ([k, label]) =>
          `<div class="row tiny" style="gap:6px;margin-top:3px"><span style="width:138px;flex:none" class="dim">${esc(label)}</span><div class="grow">${C.bar((at[k] / 20) * 100, at[k] >= 15 ? 'var(--good)' : at[k] >= 10 ? 'var(--acc2)' : 'var(--bad)')}</div><b style="width:22px;text-align:right">${at[k]}</b></div>`,
      )
      .join('')}`;
  };
  UI.staffView = function () {
    const s = S();
    const roles = Object.entries(D.STAFF_ROLES).filter(([, r]) => r.key !== 'scout');
    const card = (st, role, key) => {
      const r = D.STAFF_ROLES[role];
      return `<div class="card"><div class="row"><div style="font-size:26px">${st.vacant ? UI.ico('chair') : C.flag(st.nat)}</div><div class="grow"><div class="b">${esc(st.vacant && r.optional ? 'Not appointed' : st.fn + ' ' + st.ln)}</div><div class="small dim">${esc(role)}${st.vacant ? '' : ` · ${esc(st.personality)} · age ${st.age}`}</div></div>${st.vacant ? `<span class="pill${r.optional ? '">Optional' : ' bad">Vacant'}</span>` : `<b>${U.money(st.wage)}/wk</b>`}</div>
        ${st.vacant && r.optional ? '' : `<div class="row small" style="margin-top:10px"><span class="dim" style="width:64px">Ability</span><div class="grow">${C.bar((st.ability / 20) * 100, st.ability >= 15 ? 'var(--good)' : st.ability >= 10 ? 'var(--acc2)' : 'var(--bad)')}</div><b style="margin-left:8px">${U.staffText(st.judge || st.ability)}</b></div>`}
        ${FM.Staff.traitLine(st) ? `<div class="small" style="margin-top:8px"><span class="pill">${esc(FM.Staff.traitLine(st))}</span></div>` : ''}
        ${key === 'setpiece' ? `<div class="small" style="margin-top:8px">${FM.Staff.setPieceRecord()}</div>` : ''}
        ${st.regions ? `<div class="tiny dim" style="margin-top:6px">${esc(st.note || '')}</div><details style="margin-top:6px"><summary class="tiny dim" style="cursor:pointer;min-height:44px;display:flex;align-items:center">Where he knows players</summary>${UI.scoutRegionBars(st)}</details>` : ''}
        <div class="small" style="margin-top:6px">${esc(FM.Staff.IMPACT[key](st.ability, st.vacant ? null : (W.staffAttrs(st), st)).text)}</div>${UI.staffAttrsHtml(st)}${FM.People.callRecord(key) ? `<div class="tiny dim" style="margin-top:4px">On youth calls: ${FM.People.callRecord(key)}</div>` : ''}
        <div class="tiny dim" style="margin-top:4px">${r.effect}${st.vacant ? '' : ` · contract to ${st.contract}`}</div>
        <div class="row" style="gap:8px;margin-top:10px"><button class="btn sm grow" data-act="staffMarket" data-role="${esc(role)}">${st.vacant ? 'Hire' : key === 'scout' ? 'Hire another' : 'Replace'}</button>${st.vacant ? '' : `<button class="btn sm grow danger" data-act="staffFire" data-id="${st.id}">Release (${U.money(FM.Staff.compensation(st))})</button>`}</div></div>`;
    };
    const wageBill = U.sum(W.userStaff(), (x) => x.wage);
    // the weakest of the backroom, when it is clearly behind the rest (a vacant post counts as nothing)
    const ranked = roles
      .filter(([, r]) => !(r.optional && FM.Staff.get(r.key).vacant))
      .map(([role, r]) => {
        const st = FM.Staff.get(r.key);
        return { role, ab: st.vacant ? 0 : st.ability, vacant: !!st.vacant };
      })
      .sort((x, y) => x.ab - y.ab);
    const weak =
      ranked[0] && ranked[0].ab <= 9 && ranked[ranked.length - 1].ab - ranked[0].ab >= 5
        ? `<div class="card flat" style="padding:8px 10px;margin-bottom:8px"><span class="pill bad">Weakest link</span> <span class="small">${esc(ranked[0].role)}${ranked[0].vacant ? ' is vacant' : ` is the weakest post (${esc(U.staffText(ranked[0].ab))})`}, well behind your best.</span></div>`
        : '';
    return `${weak}<div class="small muted" style="margin:0 2px 10px">Staff ability matters: coaches develop players, physios speed recovery, analysts spot bargains, directors negotiate. Staff wages: <b>${U.money(wageBill)}/wk</b>.</div>
      ${roles.map(([role, r]) => card(FM.Staff.get(r.key), role, r.key)).join('')}
      <div class="sec"><div class="h3">Scouts</div><span class="dim small">${s.user.scouts.length}/${W.maxScouts()}</span></div>
      ${s.user.scouts.map((id) => card(s.staff[id], 'Scout', 'scout')).join('')}`;
  };
  // ======================= Manager profiles =======================
  // Any club's manager as a profile: who he is, what he is good at, how his teams play, where he has worked and what he has won
  const seasonText = (y) => `${y}/${String((y + 1) % 100).padStart(2, '0')}`;
  const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
  UI.acts.manager = (d) => UI.managerSheet(d.id);
  UI.managerSheet = function (id) {
    const s = S(),
      m = s.staff[id];
    if (!m || m.role !== 'Manager') return UI.toast('He has left the game');
    const club = Object.values(s.clubs).find((c) => c.manager === id),
      rec = FM.Records.managerRecord(m),
      rep = m.rep || 50,
      tac = club && club.tactic;
    const stat = (v, l) =>
      `<div class="kpi" style="padding:8px 4px"><div class="v" style="font-size:18px">${v}</div><div class="l">${l}</div></div>`;
    const career = (m.career || [])
      .slice()
      .reverse()
      .map((x) => {
        const c = s.clubs[x[0]];
        const span = x[1] ? `${x[1]}${x[2] ? '–' + x[2] : '–now'}` : x[2] ? `until ${x[2]}` : '';
        return `<div class="row small ${c ? 'tap' : ''}" style="padding:6px 0;border-top:1px solid var(--line)" ${c ? `data-act="clubView" data-id="${c.id}"` : ''}>${c ? C.crest(c, 18) : ''}<span class="grow">${esc(c ? c.name : '—')}</span><span class="dim">${span}${x[3] ? ` · ${esc(x[3])}` : ''}</span></div>`;
      })
      .join('');
    const seasons = rec.rows
      .slice()
      .reverse()
      .map((r) => {
        const c = s.clubs[r.club];
        const tags = [
          r.title ? 'Champions' : '',
          r.up ? 'Promoted' : '',
          r.down ? 'Relegated' : '',
          r.cups ? `${U.plural(r.cups, 'cup')} won` : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return `<div class="row small" style="padding:6px 0;border-top:1px solid var(--line);gap:8px"><span class="dim" style="width:58px;flex:none">${seasonText(r.year)}</span><span class="grow ellip">${esc(c ? c.name : '—')}${tags ? ` <span class="tiny" style="color:var(--acc)">${esc(tags)}</span>` : ''}</span><span class="dim">${r.pos ? ordinal(r.pos) : '—'}</span><b>${r.w}-${r.d}-${r.l}</b></div>`;
      })
      .join('');
    UI.sheet(
      `<div class="card"><div class="row" style="gap:12px"><div style="font-size:34px">${C.flag(m.nat)}</div><div class="grow"><div class="h2">${esc(m.fn + ' ' + m.ln)}</div><div class="small dim">${esc(D.NATIONS[m.nat].name)} · ${m.age} yrs · ${esc(m.personality)}</div><div class="small" style="margin-top:4px">${club ? `Manager of <span class="tap" data-act="clubView" data-id="${club.id}" style="text-decoration:underline dotted">${esc(club.name)}</span>${m.career && m.career.at(-1) && m.career.at(-1)[1] ? ` since ${m.career.at(-1)[1]}` : ''}` : 'Out of work'}</div></div>${club ? C.crest(club, 44) : ''}</div>
        <div class="row small" style="margin-top:10px;gap:8px" title="How well the game rates him, from his results and the clubs he has managed"><span class="dim">Reputation</span><b>${W.repLabel(rep).replace('World star', 'World-renowned')}</b><div class="grow">${C.bar(rep, 'var(--acc2)')}</div><span class="dim">${rep}</span></div>
        <div class="row small" style="margin-top:6px"><span class="dim" style="width:64px">Ability</span><div class="grow">${C.bar((m.ability / 20) * 100, m.ability >= 15 ? 'var(--good)' : m.ability >= 10 ? 'var(--acc2)' : 'var(--bad)')}</div><b style="margin-left:8px">${U.staffText(m.ability)}</b></div></div>
      <div class="card"><div class="h3">How he works</div>${UI.staffAttrsHtml(m)}${
        tac
          ? `<div class="tiny dim" style="margin-top:12px;letter-spacing:1px">HIS TEAM PLAYS</div><div class="small" style="margin-top:4px">${esc(tac.formation)} · ${esc(tac.buildup)} build-up · ${esc(tac.press)} · ${esc(tac.width)} width</div>`
          : ''
      }</div>
      <div class="card"><div class="h3">Record in this career</div>${
        rec.games
          ? `<div class="kpis" style="grid-template-columns:repeat(4,1fr);margin-top:8px">${stat(rec.games, 'Matches')}${stat(`${rec.w}-${rec.d}-${rec.l}`, 'W-D-L')}${stat(rec.winPct + '%', 'Wins')}${stat(rec.titles + rec.cups, 'Trophies')}</div><div class="tiny dim" style="margin-top:6px">${[rec.titles ? `${U.plural(rec.titles, 'league title')}` : '', rec.cups ? `${U.plural(rec.cups, 'cup')}` : '', rec.promotions ? `${U.plural(rec.promotions, 'promotion')}` : '', rec.relegations ? `${U.plural(rec.relegations, 'relegation')}` : ''].filter(Boolean).join(' · ') || 'No trophies yet'}</div>${seasons}`
          : '<div class="small dim" style="margin-top:6px">No finished seasons with him in charge yet.</div>'
      }</div>
      <div class="card"><div class="h3">Career</div>${career || '<div class="small dim" style="margin-top:6px">Nothing recorded before this save.</div>'}</div>`,
      { title: m.fn + ' ' + m.ln },
    );
  };
  // A national team's manager: the same, with what the game knows (no club career)
  UI.acts.natManager = (d) => UI.nationManagerSheet(d.code);
  UI.nationManagerSheet = function (code) {
    const s = S(),
      t = s.nteams && s.nteams['n_' + code],
      m = t && t.mgr;
    if (!m) return UI.toast('The job is vacant');
    const st = { role: 'Manager', ability: m.ability, id: 'nm_' + code + m.ln };
    const rank = FM.Intl.ranked().indexOf(t) + 1;
    UI.sheet(
      `<div class="card"><div class="row" style="gap:12px"><div style="font-size:34px">${C.flag(m.nat)}</div><div class="grow"><div class="h2">${esc(m.fn + ' ' + m.ln)}</div><div class="small dim">${esc(D.NATIONS[m.nat].name)}${m.nat !== t.code ? ' · a foreign manager' : ''}</div><div class="small" style="margin-top:4px">Manager of <span class="tap" data-act="nation" data-id="${t.id}" style="text-decoration:underline dotted">${C.flag(t.code)} ${esc(t.name)}</span> since ${m.since}</div></div></div>
        <div class="row small" style="margin-top:10px"><span class="dim" style="width:64px">Ability</span><div class="grow">${C.bar((m.ability / 20) * 100, m.ability >= 15 ? 'var(--good)' : m.ability >= 10 ? 'var(--acc2)' : 'var(--bad)')}</div><b style="margin-left:8px">${U.staffText(m.ability)}</b></div>
        <div class="row small" style="margin-top:6px"><span class="dim" style="width:64px">Backing</span><div class="grow">${C.bar(m.conf ?? 60, 'var(--acc2)')}</div><b style="margin-left:8px">${Math.round(m.conf ?? 60)}%</b></div>
        <div class="tiny dim" style="margin-top:6px">The federation's confidence moves with every result against what was expected; when it is gone he is sacked. ${esc(t.name)} are ranked ${rank} in the world.</div></div>
      <div class="card"><div class="h3">How he works</div>${UI.staffAttrsHtml({ ...st, attrs: W.rollStaffAttrs('Manager', m.ability, st.id) })}</div>`,
      { title: m.fn + ' ' + m.ln },
    );
  };
  UI.acts.staffMarket = (d) => {
    const s = S(),
      role = d.role;
    // (a save from before the post existed has nobody on offer for it until the pool is next renewed)
    if (D.STAFF_ROLES[role].optional && !(s.staffPool || []).some((id) => s.staff[id] && s.staff[id].role === role))
      for (let i = 0; i < 2; i++)
        (s.staffPool = s.staffPool || []).push(
          W.genStaff(role, W.staffNation(W.userClub().nat), { ability: U.randi(8, 17) }).id,
        );
    const cands = (s.staffPool || [])
      .map((id) => s.staff[id])
      .filter((x) => x && x.role === role)
      .sort((a, b) => (b.judge || b.ability) - (a.judge || a.ability));
    UI.sheet(
      `<div class="small muted" style="margin-bottom:10px">${esc(D.STAFF_ROLES[role].effect)}. Signing-on fee = 4 weeks' wages. Replacing someone costs their compensation.</div>${
        cands
          .map(
            (
              st,
            ) => `<div class="card"><div class="row"><div style="font-size:24px">${C.flag(st.nat)}</div><div class="grow"><div class="b">${esc(st.fn + ' ' + st.ln)}</div><div class="small dim">${esc(st.personality)} · age ${st.age}</div></div><b>${U.money(st.wage)}/wk</b></div>
      <div class="row small" style="margin-top:8px"><span class="dim" style="width:64px">Ability</span><div class="grow">${C.bar(((st.judge || st.ability) / 20) * 100)}</div><b style="margin-left:8px">${U.staffText(st.judge || st.ability)}</b></div>
      ${st.regions ? `<div class="tiny dim" style="margin-top:6px">${esc(st.note)}</div>` : ''}${FM.Staff.traitLine(st) ? `<div class="tiny" style="margin-top:6px">${esc(FM.Staff.traitLine(st))}</div>` : ''}${UI.staffAttrsHtml(st)}
      <button class="btn sm pri block" style="margin-top:10px" data-act="staffHire" data-id="${st.id}">Hire · ${U.money(U.roundMoney(st.wage * 4))} fee</button></div>`,
          )
          .join('') || '<div class="empty">Nobody available right now. The market refreshes each season.</div>'
      }`,
      { title: `Hire: ${role}` },
    );
  };
  UI.acts.staffHire = (d) => {
    const r = FM.Staff.hire(d.id);
    UI.toast(r.msg);
    if (r.ok) {
      UI.closeAllSheets();
      UI.save();
      UI.render();
    }
  };
  UI.acts.staffFire = (d) => {
    const r = FM.Staff.fire(d.id);
    UI.toast(r.msg, 3200);
    if (r.ok) {
      UI.save();
      UI.render();
    }
  };

  // ======================= Home: pre-season planner + season preview =======================
  const origHome = UI.screens.home;
  UI.screens.home = function () {
    const html = origHome();
    const s = S(),
      cal = FM.Season.today();
    if (!W.employed() || !cal) return html;
    let top = '';
    if (cal.type === 'pre') {
      if (!s.user.previewSeen && !s.settings.skipPreview)
        setTimeout(() => {
          if (!document.querySelector('.sheet-wrap')) UI.seasonPreview();
        }, 350);
      top += planner(cal.idx);
    }
    const aim = FM.Season.aim();
    if (aim)
      top += `<div class="card row" style="${aim.done ? 'border-color:var(--good)' : ''}"><div class="grow"><div class="h3">${esc(aim.title)}</div><div class="small dim">${esc(aim.sub)}</div></div>${aim.done ? '<button class="btn sm" data-act="aimOk">Got it</button>' : ''}</div>`;
    const lr = FM.Season.baseRound();
    if (cal.type === 'pre' || lr <= 2)
      top += `<button class="card row tap" style="width:100%;text-align:left" data-act="preview2"><div class="grow"><div class="h3">Season preview</div><div class="small dim">Predicted finish, title odds and your best XI</div></div><span class="dim">›</span></button>`;
    // the main action stays at the top; the planner and the preview come under it
    return html.includes('<div class="kpis">')
      ? html.replace('<div class="kpis">', top + '<div class="kpis">')
      : html + top;
  };
  function planner(today) {
    const s = S(),
      plan = s.user.preseason;
    const slot = (i) => {
      const x = plan[i],
        done = i < today,
        cur = i === today;
      const label = !x
        ? done
          ? 'Rest'
          : 'Not booked'
        : x.type === 'camp'
          ? `${UI.ico(D.CAMPS[x.key].icon)} ${D.CAMPS[x.key].name}`
          : `${CL(x.fx.h === club().id ? x.fx.a : x.fx.h).name} (${x.fx.h === club().id ? 'H' : 'A'})${x.fx.res ? ` · ${x.fx.res.hg}–${x.fx.res.ag}` : ''}`;
      return `<div class="row small" style="padding:9px 0;border-top:1px solid var(--line)"><span class="pill ${cur ? 'acc' : ''}">Day ${i + 1}</span><span class="grow ellip ${done ? 'dim' : ''}">${esc(label)}</span>${!done ? `<button class="btn sm" data-act="plan" data-i="${i}">${x ? 'Change' : 'Book'}</button>` : ''}</div>`;
    };
    // shown in full until you have seen it once; after that it folds to a line (tap to open it)
    const open = UI.sub.planOpen != null ? UI.sub.planOpen : !(s.user.planSeen || today > 0);
    const left = [...Array(D.PRESEASON_DAYS).keys()].filter((i) => i >= today && !plan[i]).length;
    if (!open)
      return `<button class="card row tap" style="width:100%;text-align:left;min-height:44px" data-act="planToggle"><div class="grow small"><b>Pre-season:</b> ${left ? U.plural(left, 'day') + ' to book' : 'every day booked'}</div><span class="dim">›</span></button>`;
    return `<div class="card"><div class="row"><div class="grow"><div class="h3">Pre-season</div><div class="tiny dim">Book friendlies or camps for each day, then continue. Familiarity ${Math.round(s.user.tactic.fam ?? 60)}%.</div></div><button class="btn sm" data-act="planToggle">Hide</button></div>${[...Array(D.PRESEASON_DAYS).keys()].map(slot).join('')}</div>`;
  }
  UI.acts.planToggle = () => {
    const s = S();
    const open = UI.sub.planOpen != null ? UI.sub.planOpen : !(s.user.planSeen || FM.Season.today().idx > 0);
    s.user.planSeen = true;
    UI.sub.planOpen = !open;
    UI.render();
  };
  UI.acts.plan = (d) => {
    S().user.planSeen = true;
    const i = +d.i,
      opts = FM.Season.friendlyOptions();
    UI.sheet(
      `<div class="h3">Friendly</div><div class="small dim" style="margin:4px 0 8px">Home games earn gate money; away tours earn an appearance fee. Stronger opponents test you harder.</div>
      ${opts.map((c) => `<div class="card row">${C.crest(c, 32)}<div class="grow"><div class="b">${C.flag(c.nat)} ${esc(c.name)}</div><div class="small dim">${c.comp ? esc(S().comps[c.comp].name) : D.NATIONS[c.nat].name} · rep ${U.repText(c.rep)}</div></div><button class="btn sm" data-act="bookF" data-i="${i}" data-id="${c.id}" data-h="1">Home</button><button class="btn sm" data-act="bookF" data-i="${i}" data-id="${c.id}" data-h="0">Away</button></div>`).join('')}
      <div class="h3" style="margin-top:14px">Camp</div>
      ${Object.entries(D.CAMPS)
        .map(([k, x]) => {
          const cc = FM.Season.campCost(k);
          return `<div class="card row tap" data-act="bookC" data-i="${i}" data-k="${k}"><span style="font-size:24px">${UI.ico(x.icon)}</span><div class="grow"><div class="b">${esc(x.name)}</div><div class="small dim">${esc(x.desc)}</div></div><b style="color:${cc > 0 ? 'var(--bad)' : 'var(--good)'}">${cc > 0 ? '−' : '+'}${U.money(Math.abs(cc))}</b></div>`;
        })
        .join('')}
      <button class="btn block" data-act="bookClear" data-i="${i}">Rest day</button>`,
      { title: `Pre-season day ${i + 1}` },
    );
  };
  UI.acts.bookF = (d) => {
    FM.Season.bookFriendly(+d.i, d.id, d.h === '1');
    UI.closeAllSheets();
    UI.save();
    UI.render();
  };
  UI.acts.bookC = (d) => {
    FM.Season.bookCamp(+d.i, d.k);
    UI.closeAllSheets();
    UI.save();
    UI.render();
  };
  UI.acts.bookClear = (d) => {
    delete S().user.preseason[+d.i];
    UI.closeAllSheets();
    UI.save();
    UI.render();
  };
  UI.acts.aimOk = () => {
    const a = S().user.aims;
    if (a) a.msg = null;
    UI.save();
    UI.render();
  };
  UI.acts.preview2 = () => UI.seasonPreview();

  UI.seasonPreview = function () {
    const s = S(),
      pv = FM.Advice.preview(),
      c = club();
    s.user.previewSeen = true;
    UI.save();
    const slots = D.FORMATIONS[pv.formation];
    const dots = slots
      .map((sl, i) => {
        const p = pv.xi[i];
        return `<div class="slot-dot" style="left:${sl.y * 100}%;top:${13 + (1 - (sl.x - 0.04) / 0.76) * 70}%"><div class="d" style="background:${c.colors[0]};color:${U.ink(c.colors[0])}">${p ? W.stars(p.ca, p.pos) : '—'}</div><div class="n">${p ? esc(p.ln) : ''}</div></div>`;
      })
      .join('');
    const objs = FM.Season.objectives(c);
    UI.sheet(
      `<div class="hero" style="--c1:${U.heroShade(c.colors[0])};--c2:${U.heroShade(c.colors[1])}"><div class="tag">${FM.Season.seasonLabel()} preview · ${esc(pv.comp.name)}</div><div class="row" style="margin-top:10px"><div class="grow"><div class="small" style="opacity:.85">Predicted finish</div><div class="h1" style="font-size:54px">${U.ordinal(pv.pos)}</div></div>${C.crest(c, 60)}</div><div class="small" style="opacity:.92;margin-top:6px">“${esc(pv.verdict)}” — ${esc(pv.who)}</div><div class="tiny" style="opacity:.8;margin-top:4px">Your assistant's prediction. The board expects ${U.ordinal(FM.Season.expectedPos(c))}.</div></div>
      <div class="card"><div class="h3">Board expects</div>${objs.map((o) => `<div class="small" style="margin-top:6px">• ${esc(o.text)}${o.minText ? ` <span class="dim">(at least ${esc(o.minText)})</span>` : ''} <span class="tiny dim">· ${esc(FM.Board.WEIGHT[o.weight || 'important'].label.toLowerCase())}</span></div>`).join('')}</div>
      <div class="card"><div class="h3">Title odds</div>${pv.odds.map((o) => `<div class="row small" style="padding:5px 0">${C.crest(CL(o.id), 18)}<span class="grow ${W.isUser(o.id) ? 'b' : ''}">${esc(CL(o.id).name)}</span><b>${o.odds}</b></div>`).join('')}</div>
      <div class="card"><div class="h3">Predicted table</div><table class="t" style="margin-top:6px">${pv.rows.map((r, i) => `<tr class="${W.isUser(r.id) ? 'me' : ''}"><td>${i + 1}</td><td class="l"><div class="row" style="gap:6px">${C.crest(CL(r.id), 16)}<span class="ellip">${esc(CL(r.id).name)}</span></div></td><td class="dim">${r.pts}</td></tr>`).join('')}</table><div class="tiny dim" style="margin-top:6px">Number = predicted points. Your assistant's read — a better assistant predicts more accurately.</div></div>
      <div class="card"><div class="h3" style="margin-bottom:8px">Pre-season best XI · ${pv.formation}</div><div class="tpitch">${dots}</div></div>
      <div class="card">${pv.star ? `<div class="row small tap" data-act="player" data-id="${pv.star.id}" style="padding:6px 0"><span class="grow">Key man: <b>${esc(W.name(pv.star))}</b></span>${C.playerStars(pv.star)}</div>` : ''}${pv.kid ? `<div class="row small tap" data-act="player" data-id="${pv.kid.id}" style="padding:6px 0"><span class="grow">One to watch: <b>${esc(W.name(pv.kid))}</b> (${W.age(pv.kid)})</span>${C.playerStars(pv.kid)}</div>` : ''}${pv.signings.length ? `<div class="small" style="padding:6px 0">Summer signings: ${pv.signings.map((p) => esc(W.short(p))).join(', ')}</div>` : ''}</div>
      <button class="btn pri block" data-act="closeSheet">Let's go</button>`,
      { title: 'Season preview' },
    );
  };

  // ======================= Scouting hub =======================
  UI.sub.scout = 'hub';
  UI.views = { free: () => freeView(), market: () => marketView() }; // (shown in the Transfers tab)
  UI.screens.scout = function () {
    const away = !FM.W.employed(); // (out of work: no scouts to send and no club to buy for, but his shortlist, search and reports are his)
    let t = UI.sub.scout;
    if (away && !['reports', 'search', 'shortlist'].includes(t)) t = 'shortlist';
    const s = S();
    const newCount = FM.Scouting.unseen();
    // Scouting is about finding and judging players; the market (window, offers, lists, free agents, deals) is the
    // Transfers tab
    const nScouts = s.user.scouts.length,
      busy = s.user.assignments.length;
    const head = `<div class="card flat row" style="padding:10px 14px"><span style="font-size:20px">${UI.ico('telescope')}</span><div class="grow"><div class="b small">Scouting network</div><div class="tiny dim">${nScouts} scout${nScouts === 1 ? '' : 's'} · ${busy} on assignment · ${newCount} new report${newCount === 1 ? '' : 's'}</div></div><button class="btn sm" data-act="tab" data-tab="transfers">Transfers</button></div>`;
    const tabs = [
      ...(away ? [] : [['hub', 'Hub']]),
      ['reports', `Reports${newCount ? ` (${newCount})` : ''}`],
      ['search', 'Search'],
      ['shortlist', 'Shortlist'],
    ];
    const views = {
      hub: hubView,
      reports: reportsView,
      search: searchView,
      free: freeView,
      shortlist: shortlistView,
      market: marketView,
    };
    return (
      (away
        ? `<div class="card flat" style="padding:10px 14px"><div class="b small">Out of work</div><div class="tiny dim" style="line-height:1.5">Scouts and assignments come with a club. Until then you can search every player, keep a shortlist and read what the game knows of them: useful for the interview with your next board.</div></div>`
        : head) +
      `<div class="chips">${tabs.map(([v, l]) => `<button class="chip ${t === v ? 'on' : ''}" data-act="sub" data-k="scout" data-v="${v}">${l}</button>`).join('')}</div>` +
      (views[t] || hubView)()
    );
  };
  const reportRow = (p, v, extra = '', dismiss = false) => {
    const c = p.clubId && CL(p.clubId);
    const clause = p.clubId && v.k >= 40 && p.deal && p.deal.release ? ` · ${U.money(p.deal.release)}` : '';
    return `<div class="prow tap" data-act="player" data-id="${p.id}">${gradeBadge(v.grade)}<div class="grow" style="min-width:0"><div class="b ellip">${C.flags(p)} ${esc(W.name(p))} <span class="dim small">${W.age(p)} · ${p.pos}</span></div><div class="tiny dim ellip">${c ? esc(c.name) : 'Free agent'}${p.loan ? ' (loan)' : ''} · ${v.fee != null ? (p.clubId ? '~' + U.money(v.fee) : U.money(FM.Transfers.wageDemand(p, club())) + '/wk') : '?'}${clause}${extra}</div><div class="row" style="gap:6px;margin-top:3px">${recPill(v).replace('class="pill', 'style="font-size:12px;padding:1px 6px" class="pill')}${knowBar(v.k)}</div></div><div class="col" style="align-items:flex-end;gap:4px">${C.playerStars(p)}</div>${dismiss === 'restore' ? `<button class="btn sm" style="flex:none" data-act="restoreReport" data-id="${p.id}">Restore</button>` : dismiss ? `<div class="col" style="gap:4px;flex:none"><button class="btn sm" style="flex:none;padding:11px 8px" title="Compare with your best at his position" aria-label="Compare" data-act="compare" data-id="${p.id}">Compare</button><button class="icon-btn" style="width:30px;height:30px;font-size:13px" title="Dismiss report" aria-label="Dismiss report" data-act="dismissReport" data-id="${p.id}">✕</button></div>` : ''}</div>`;
  };
  function hubView() {
    const s = S();
    const picks = FM.Advice.scoutPicks(5);
    const asg = s.user.scouts
      .map((id) => {
        const sc = s.staff[id],
          a = s.user.assignments.find((x) => x.scout === id);
        const best = Object.entries(sc.regions)
          .sort((x, y) => y[1] - x[1])
          .slice(0, 2)
          .map(([k]) => FM.Scouting.regionName(k))
          .join(', ');
        return `<div class="row" style="padding:10px 0;border-top:1px solid var(--line)"><span style="font-size:22px">${C.flag(sc.nat)}</span><div class="grow" style="min-width:0"><div class="b small">${esc(sc.fn + ' ' + sc.ln)} <span class="dim">· ${U.staffText(sc.judge)}</span></div><div class="tiny dim ellip">${a ? (a.type === 'player' ? `Watching ${esc(P(a.pid) ? W.name(P(a.pid)) : '?')} · ${FM.Scouting.weeksLeft(a)}w left` : esc(FM.Scouting.focusLabel(a))) : `Idle · best in ${best}`}</div></div><button class="btn sm ${a ? '' : 'pri'}" data-act="assignScout" data-id="${id}">${a ? 'Change' : 'Assign'}</button></div>`;
      })
      .join('');
    return `<div class="card"><div class="row"><div class="h3 grow">Scout picks</div><span class="tiny dim">best-graded targets</span></div>${picks.length ? picks.map(({ p, v }) => reportRow(p, v)).join('') : '<div class="small dim" style="margin-top:6px">No A/B-graded targets yet. Give your scouts assignments and advance a few days.</div>'}</div>
      <div class="card"><div class="row"><div class="h3 grow">Assignments</div><button class="btn sm" data-act="goStaff">Hire scouts</button></div>${asg}</div>
      <div class="card"><div class="h3">Scouting knowledge</div><div class="small dim" style="margin:4px 0 8px">Your network's best coverage per region</div>${(() => {
        const Sc = FM.Scouting,
          best = (k) => Math.max(0, ...s.user.scouts.map((id) => Sc.regionKnow(s.staff[id], k))),
          bar = (k) => {
            const b = best(k);
            return `<div class="row tiny" style="margin:5px 0"><span style="width:110px;flex:none" class="dim">${esc(Sc.regionName(k))}</span><div class="grow">${C.bar(b * 100, b >= 0.8 ? 'var(--good)' : b >= 0.45 ? 'var(--acc2)' : 'var(--bad)')}</div><b style="width:34px;text-align:right">${Math.round(b * 100)}%</b></div>`;
          },
          parts = Sc.partKeys().sort((a, b) => best(b) - best(a));
        return `${Object.keys(D.REGIONS).map(bar).join('')}<details style="margin-top:6px"><summary class="tiny dim" style="cursor:pointer;min-height:44px;display:flex;align-items:center">Parts of the world (${parts.length})</summary>${parts.map(bar).join('')}</details>`;
      })()}</div>`;
  }
  UI.acts.goStaff = () => {
    UI.sub.club = 'staff';
    UI.go('club');
  };

  // Chips that toggle: a position is added to the list or taken off it; "Any" clears it
  const asPosChips = (a, opts) => {
    const on = FM.Scouting.posList(a.pos);
    return `<div class="chips" style="flex-wrap:wrap;margin-top:6px">${opts.map(([v, l]) => `<button class="chip ${v === 'any' ? (on.length ? '' : 'on') : on.includes(v) ? 'on' : ''}" data-act="asPos" data-v="${v}" aria-pressed="${v === 'any' ? !on.length : on.includes(v)}">${l}</button>`).join('')}</div>`;
  };
  // The fee slider's steps (the last is no limit); the age slider runs to FM.Scouting.AGE_ANY
  const FEE_STEPS = [2.5e5, 5e5, 1e6, 2e6, 3e6, 5e6, 8e6, 1.2e7, 2e7, 3.5e7, 5e7, 7.5e7, 1e8];
  const feeStep = (fee) => {
    if (!fee) return FEE_STEPS.length;
    const i = FEE_STEPS.findIndex((x) => x >= fee);
    return i < 0 ? FEE_STEPS.length : i;
  };
  const feeText = (fee) => (fee ? `under ${U.money(fee)}` : 'Any fee');
  const ageText = (age) => (age >= FM.Scouting.AGE_ANY ? 'Any age' : `${age} or younger`);
  const slider = (label, key, min, max, val, text) =>
    `<div class="row" style="margin-top:10px"><div class="h3 grow">${label}</div><b class="as-val">${text}</b></div><input type="range" class="as-range" min="${min}" max="${max}" step="1" value="${val}" data-input="asSlide" data-k="${key}" aria-label="${label}">`;
  // The regions a scout can be sent to or asked about, as a select: the continents, then the named parts of the world (the Baltics,
  // the Balkans, Western Europe, Southeast Asia ...), each with his knowledge of it and its youth rating
  UI.scoutRegionSelect = (id, sc, cur) => {
    const Sc = FM.Scouting,
      opt = (k) =>
        `<option value="${esc(k)}" ${cur === k ? 'selected' : ''}>${esc(Sc.regionName(k))} · ${Math.round(Sc.regionKnow(sc, k) * 100)}% · ${UI.regionYouth(k)}</option>`;
    return `<select id="${id}" class="as-nat" aria-label="Region"><optgroup label="Continents">${Object.keys(D.REGIONS).map(opt).join('')}</optgroup><optgroup label="Parts of the world">${Sc.partKeys()
      .sort((a, b) => a.localeCompare(b))
      .map(opt)
      .join('')}</optgroup></select>`;
  };
  // A scout's knowledge of each continent as bars, and of the parts of the world behind a fold
  UI.scoutRegionBars = (sc) => {
    const Sc = FM.Scouting,
      bar = (k) => {
        const b = Sc.regionKnow(sc, k);
        return `<div class="row tiny" style="margin:5px 0"><span style="width:110px;flex:none" class="dim">${esc(Sc.regionName(k))}</span><div class="grow">${C.bar(b * 100, b >= 0.8 ? 'var(--good)' : b >= 0.45 ? 'var(--acc2)' : 'var(--bad)')}</div><b style="width:34px;text-align:right">${Math.round(b * 100)}%</b></div>`;
      };
    const parts = Sc.partKeys().sort((a, b) => Sc.regionKnow(sc, b) - Sc.regionKnow(sc, a));
    return `${Object.keys(D.REGIONS).map(bar).join('')}<details style="margin-top:6px"><summary class="tiny dim" style="cursor:pointer;min-height:44px;display:flex;align-items:center">Parts of the world (${parts.length})</summary>${parts.map(bar).join('')}</details>`;
  };
  UI._as = {
    type: 'region',
    region: 'SAM',
    comp: 'ES1',
    pos: 'any',
    nat: 'any',
    maxAge: 23,
    minStars: 0,
    maxFee: 0,
    focus: 'any',
  };
  // the search's part-of-the-world select
  UI.acts.srPart = (d, el) => {
    UI._q.region = el.value || 'any';
    UI.render();
  };
  UI.acts.assignScout = (d) => {
    UI._as.scout = d.id;
    const a = S().user.assignments.find((x) => x.scout === d.id && x.type !== 'player');
    UI._as.role = null;
    if (a) Object.assign(UI._as, a, { scout: d.id });
    UI.assignSheet();
  };
  UI.assignSheet = function () {
    const a = UI._as,
      s = S(),
      sc = s.staff[a.scout || s.user.scouts[0]];
    a.scout = sc.id;
    const bud = club().budget;
    // Nationality: the nations of the chosen region, or the nationalities actually playing in the chosen league
    const natOpts = (
      a.type === 'region'
        ? FM.Scouting.nationsIn(a.region)
        : [...new Set(s.comps[a.comp].clubs.flatMap((id) => W.squad(id).map((p) => p.nat)))]
    ).sort((x, y) => D.NATIONS[x].name.localeCompare(D.NATIONS[y].name));
    if (a.nat !== 'any' && !natOpts.includes(a.nat)) a.nat = 'any';
    const html = `<div class="row small" style="margin-bottom:6px">${C.flag(sc.nat)} <b>${esc(sc.fn + ' ' + sc.ln)}</b><span class="dim">· judging ${U.staffText(sc.judge)}</span></div>
      <div class="seg">${[
        ['region', 'By region'],
        ['league', 'By league'],
      ]
        .map(
          ([k, l]) =>
            `<button class="${a.type === k ? 'on' : ''}" data-act="as" data-k="type" data-v="${k}">${l}</button>`,
        )
        .join('')}</div>
      ${
        a.type === 'region'
          ? `<div class="h3" style="margin-top:12px">Region</div>${UI.scoutRegionSelect('as-region', sc, a.region)}`
          : `<div class="h3" style="margin-top:12px">League</div>${chipRow(
              'as',
              'comp',
              a.comp,
              W.leagues().map((c) => [c.id, c.name]),
            )}`
      }
      <div class="h3" style="margin-top:6px">Positions</div><div class="tiny dim">Tap as many as you like</div>${asPosChips(
        a,
        [
          ['any', 'Any'],
          ['GK', 'GK'],
          ['DEF', 'DEF'],
          ['MID', 'MID'],
          ['ATT', 'ATT'],
        ],
      )}
      <div class="tiny dim" style="margin-top:6px">Or exact positions</div>${asPosChips(a, [
        ['ST', 'ST'],
        ['W:L', 'LW'],
        ['W:R', 'RW'],
        ['AM', 'AM'],
        ['WM:L', 'LM'],
        ['WM:R', 'RM'],
        ['CM', 'CM'],
        ['DM', 'DM'],
        ['WB:L', 'LWB'],
        ['WB:R', 'RWB'],
        ['FB:L', 'LB'],
        ['FB:R', 'RB'],
        ['CB', 'CB'],
      ])}
      <div class="tiny dim" style="margin-top:6px">Or a type of player: the position and the role he plays best</div><div class="chips" style="flex-wrap:wrap;margin-top:6px">${FM.Scouting.TYPES.map(([label, pos, role], i) => `<button class="chip ${a.role === role && FM.Scouting.posList(a.pos).length === 1 && FM.Scouting.posList(a.pos)[0] === pos ? 'on' : ''}" data-act="asType" data-i="${i}">${label}</button>`).join('')}</div>
      <div class="h3" style="margin-top:6px">Nationality</div><select id="as-nat" class="as-nat"><option value="any">Any nationality</option>${natOpts.map((k) => `<option value="${k}" ${a.nat === k ? 'selected' : ''}>${D.NATIONS[k].flag} ${esc(D.NATIONS[k].name)}</option>`).join('')}</select>
      ${slider('Max age', 'maxAge', 16, FM.Scouting.AGE_ANY, a.maxAge >= FM.Scouting.AGE_ANY ? FM.Scouting.AGE_ANY : a.maxAge, ageText(a.maxAge))}
      <div class="h3" style="margin-top:6px">Minimum potential</div>${chipRow('as', 'minStars', a.minStars, [
        [0, 'Any'],
        [3, '3★'],
        [3.5, '3.5★'],
        [4, '4★'],
        [4.5, '4.5★'],
      ])}
      ${slider('Max fee', 'maxFee', 0, FEE_STEPS.length, feeStep(a.maxFee), feeText(a.maxFee))}
      <button class="chip" data-act="asFeeBudget" style="margin-top:4px">Use my budget (${U.money(bud)})</button>
      <div class="h3" style="margin-top:6px">Focus</div>${chipRow('as', 'focus', a.focus, [
        ['any', 'Best available'],
        ['moneyball', 'Undervalued'],
        ['wonderkid', 'Wonderkids'],
        ['ready', 'Ready now'],
        ['gem', 'Overlooked'],
      ])}
      <button class="btn pri block" data-act="doAssign" style="margin-top:12px">Send ${esc(sc.fn)}</button>
      ${s.user.assignments.some((x) => x.scout === sc.id) ? `<button class="btn block" data-act="stopAssign" style="margin-top:8px">Stop current assignment</button>` : ''}`;
    if (document.querySelector('.sheet-wrap .assign-sheet')) UI.refreshSheet(`<div class="assign-sheet">${html}</div>`);
    else UI.sheet(`<div class="assign-sheet">${html}</div>`, { title: 'Scouting assignment' });
    const nat = document.querySelector('.assign-sheet #as-nat');
    if (nat) nat.addEventListener('change', () => (UI._as.nat = nat.value));
    const rg = document.querySelector('.assign-sheet #as-region');
    if (rg)
      rg.addEventListener('change', () => {
        UI._as.region = rg.value;
        UI.assignSheet();
      });
  };
  // a type of player: a position and a role in one tap
  UI.acts.asType = (d) => {
    const t = FM.Scouting.TYPES[+d.i];
    if (t) Object.assign(UI._as, { pos: t[1], role: t[2] });
    UI.assignSheet();
  };
  UI.acts.as = (d) => {
    const num = ['maxAge', 'minStars', 'maxFee'].includes(d.k);
    UI._as[d.k] = num ? +d.v : d.v;
    if (d.k === 'pos') UI._as.role = null; // (a position chosen by itself leaves the role open)
    UI.assignSheet();
  };
  // a position added to or taken off the list of positions wanted
  UI.acts.asPos = (d) => {
    const list = FM.Scouting.posList(UI._as.pos).slice();
    if (d.v === 'any') list.length = 0;
    else if (list.includes(d.v)) list.splice(list.indexOf(d.v), 1);
    else list.push(d.v);
    UI._as.pos = list.length ? list : 'any';
    if (list.length !== 1) UI._as.role = null; // (a role belongs to one position)
    UI.assignSheet();
  };
  // a slider moves: the age and the fee are set as it is dragged (the sheet is not redrawn under the finger)
  UI.acts.asSlide = (d, el) => {
    const v = +el.value,
      label = el.parentElement.querySelector('.as-val');
    if (d.k === 'maxAge') {
      UI._as.maxAge = v >= FM.Scouting.AGE_ANY ? 45 : v;
      if (label) label.textContent = ageText(UI._as.maxAge);
    } else {
      UI._as.maxFee = v >= FEE_STEPS.length ? 0 : FEE_STEPS[v];
      if (label) label.textContent = feeText(UI._as.maxFee);
    }
  };
  UI.acts.asFeeBudget = () => {
    UI._as.maxFee = Math.max(1e5, U.roundMoney(club().budget));
    UI.assignSheet();
  };
  // Sending a scout who is already on a job asks first (his reports so far are kept: what he learned stays in the knowledge)
  UI.acts.doAssign = () => {
    const a = UI._as,
      cur = S().user.assignments.find((x) => x.scout === a.scout);
    if (cur && !a.replaceOk) {
      const sc = S().staff[a.scout];
      return UI.sheet(
        `<div class="small" style="line-height:1.5">${esc(sc.fn + ' ' + sc.ln)} is on ${esc(FM.Scouting.focusLabel(cur))}. Replace it? What he has found so far stays in your reports and your knowledge of those players.</div>
        <div class="actions" style="margin-top:14px"><button class="btn pri block" data-act="doAssignGo">Replace it</button><button class="btn block" data-act="closeSheet">Keep it</button></div>`,
        { title: 'Replace the assignment?' },
      );
    }
    UI.acts.doAssignGo();
  };
  UI.acts.doAssignGo = () => {
    const a = UI._as;
    a.replaceOk = false;
    const spec = {
      type: a.type,
      pos: a.pos,
      role: a.role || null,
      nat: a.nat,
      maxAge: a.maxAge,
      minStars: a.minStars,
      maxFee: a.maxFee,
      focus: a.focus,
    };
    if (a.type === 'region') spec.region = a.region;
    else spec.comp = a.comp;
    FM.Scouting.assign(a.scout, spec);
    UI.save();
    UI.closeAllSheets();
    UI.render();
    UI.toast('Reports will arrive after each matchday');
  };
  UI.acts.stopAssign = () => {
    const u = S().user;
    u.assignments = u.assignments.filter((x) => x.scout !== UI._as.scout);
    UI.save();
    UI.closeSheet();
    UI.render();
  };

  // ---------- Shared filters for Reports, Search and Free agents ----------
  // Everything is judged on what your scouts know (their estimates), never the hidden truth
  const SF_DEFAULT = () => ({
    pos: 'any', // 'any', or the list of positions wanted
    side: 'any',
    foot: 'any',
    age: 'any',
    ageMin: '',
    ageMax: '',
    ability: 'any',
    potential: 'any',
    level: 'any',
    price: 'any',
    wage: 'any',
    contract: 'any',
    nat: 'any',
    comp: 'any',
    avail: 'any',
  });
  UI._sf = { ...SF_DEFAULT(), more: false, sort: 'default', rev: false, limit: 50 };
  const SF_AGE = { any: [0, 99], u19: [0, 19], u21: [0, 21], u23: [0, 23], prime: [24, 29], vet: [30, 99] };
  // The fee and wage bands follow the club: a third-tier club with a small budget is offered bands that sort its market, not the top flight's
  // (the keys stay: m1, m5, m20 are the three fee bands; k10 to k100 the four wage bands)
  const niceStep = (v) => {
    const e = 10 ** Math.floor(Math.log10(Math.max(v, 1))),
      m = v / e;
    return (m < 1.5 ? 1 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * e;
  };
  const SF_PRICE = () => {
    const me = W.userClub(),
      u = me ? Math.max(1e3, niceStep(me.budget / 20)) : 5e4;
    return { any: Infinity, m1: u, m5: u * 5, m20: u * 20 };
  };
  const SF_WAGE = () => {
    const me = W.userClub(),
      sq = me
        ? W.squad(me.id)
            .map((p) => p.wage || 0)
            .sort((a, b) => a - b)
        : [],
      u = Math.max(100, niceStep((sq[sq.length >> 1] || 400) * 1.5));
    return { any: Infinity, k10: u, k25: u * 2.5, k50: u * 5, k100: u * 10 };
  };
  const SF_STARS = [
    ['any', 'Any'],
    ['2', '2★+'],
    ['3', '3★+'],
    ['3.5', '3.5★+'],
    ['4', '4★+'],
    ['4.5', '4.5★+'],
  ];
  const SF_KEYS = Object.keys(SF_DEFAULT());
  const sfIsOn = (k, v) => (Array.isArray(v) ? v.length > 0 : v !== 'any' && v !== '');
  const sfActive = () => SF_KEYS.filter((k) => sfIsOn(k, UI._sf[k])).length;
  // Your XI's level: "a starter for us" means at least that
  const myLevel = () => {
    const c = club();
    return c ? U.avg(W.pickXI(c.id, S().user.tactic).xi.filter(Boolean), (p) => p.ca) : 60;
  };
  const mid = (r) => (r ? (r[0] + r[1]) / 2 : null);
  // (slack widens the age limits by some years and the fee and wage limits by a factor: for the closest players)
  function sfApply(players, slack = { age: 0, money: 1 }, limit = Infinity) {
    const f = UI._sf,
      s = S(),
      me = club(),
      lvl = f.level === 'any' ? 0 : myLevel();
    const aMin = f.ageMin === '' ? 0 : +f.ageMin,
      aMax = f.ageMax === '' ? 99 : +f.ageMax;
    const needView = f.level !== 'any' || f.price !== 'any' || f.ability !== 'any' || f.potential !== 'any';
    const fits = (p) => {
      if (Array.isArray(f.pos) && f.pos.length && !f.pos.includes(p.pos)) return false;
      if (f.side !== 'any' && p.side !== f.side) return false;
      if (f.foot !== 'any' && p.foot !== f.foot) return false;
      const a = W.age(p),
        [lo, hi] = SF_AGE[f.age];
      if (a < Math.max(lo, aMin) - slack.age || a > Math.min(hi, aMax) + slack.age) return false;
      if (f.nat === 'home' && !(me && p.nat === me.nat)) return false;
      if (f.nat === 'foreign' && !(me && p.nat !== me.nat)) return false;
      if (f.nat !== 'any' && f.nat !== 'home' && f.nat !== 'foreign' && p.nat !== f.nat) return false;
      if (f.comp !== 'any' && !(p.clubId && CL(p.clubId).comp === f.comp)) return false;
      if (f.contract !== 'any' && !(p.clubId && p.contract <= s.year + (f.contract === 'now' ? 0 : 1))) return false;
      if (f.avail === 'free' && p.clubId) return false;
      if (f.avail === 'loan' && !(p.clubId && !p.loan && FM.Transfers.loanTerms(p).available)) return false;
      if (f.avail === 'cheap' && !(p.clubId && FM.Market.wantsAway(p))) return false;
      if (f.avail === 'listed' && !(p.clubId && p.listed)) return false;
      if (needView) {
        const v = FM.Scouting.view(p),
          ca = mid(v.ca),
          pa = mid(v.pa);
        if (f.ability !== 'any' && !(ca != null && +W.stars(ca, p.pos) >= +f.ability)) return false;
        if (f.potential !== 'any' && !(pa != null && +W.stars(pa, p.pos) >= +f.potential)) return false;
        if (f.level === 'starter' && !(ca != null && ca >= lvl)) return false;
        if (f.level === 'squad' && !(ca != null && ca >= lvl - 6)) return false;
        if (f.level === 'prospect' && !(a <= 21 && pa != null && pa >= lvl + 2)) return false;
        if (f.price !== 'any') {
          const fee = p.clubId ? v.fee : 0;
          if (fee == null) return false;
          if (fee > slack.money * (f.price === 'budget' ? (me ? me.budget : 0) : SF_PRICE()[f.price])) return false;
        }
      }
      if (f.wage !== 'any' && me && FM.Transfers.wageDemand(p, me) > SF_WAGE()[f.wage] * slack.money) return false;
      return true;
    };
    // (a loop, not a filter: with a limit it stops as soon as it has enough, before the scouts judge the whole market)
    const out = [];
    for (const p of players) {
      if (out.length >= limit) break;
      if (fits(p)) out.push(p);
    }
    return out;
  }
  // A search that finds nobody still answers: the players a little over the age, fee or wage limits, or else those who
  // fit with one filter left out (the position is the last to go). null when nothing is filtered or nothing is close.
  const SF_DROP = {
    price: 'fee',
    wage: 'wage',
    potential: 'potential',
    ability: 'ability',
    level: 'level',
    contract: 'contract',
    avail: 'availability',
    ageMin: 'lowest age',
    ageMax: 'highest age',
    age: 'age',
    foot: 'foot',
    side: 'side',
    comp: 'league',
    nat: 'nationality',
    pos: 'position',
  };
  function sfClosest(base) {
    const f = UI._sf,
      on = (k) => sfIsOn(k, f[k]);
    if (!sfActive()) return null;
    // Cheapest first where money is what is in the way (the closest to affordable), else the most valuable first; the
    // search stops at thirty, of which the ten your scouts rate best are shown
    const up = base.slice().sort((a, b) => a.value - b.value),
      down = up.slice().reverse(),
      find = (money, slack) => sfApply(money ? up : down, slack, 30);
    if (['age', 'ageMin', 'ageMax', 'price', 'wage'].some(on)) {
      const hits = find(on('price') || on('wage'), { age: 2, money: 1.5 });
      if (hits.length)
        return { why: 'These are up to two years outside your ages, or half as much again in fee or wage.', hits };
    }
    for (const k of Object.keys(SF_DROP)) {
      if (!on(k)) continue;
      const keep = f[k];
      f[k] = SF_DEFAULT()[k];
      const hits = find(k === 'price' || k === 'wage');
      f[k] = keep;
      if (hits.length) return { why: `These fit everything but your ${SF_DROP[k]} filter.`, hits };
    }
    return null;
  }
  // (working it out reads the whole market a few times over, so it is kept until the filters, the day or the list change)
  let sfKept = null;
  const sfClosestKept = (base) => {
    const at = S(),
      key = JSON.stringify([sfSnapshot(), at.year, at.day, base.length, base[0] && base[0].id]);
    if (!sfKept || sfKept.at !== at || sfKept.key !== key) sfKept = { at, key, found: sfClosest(base) };
    return sfKept.found;
  };
  // The list for an empty result: ten of the closest, under a line saying how they differ
  function sfNone(base, none) {
    const c = sfClosestKept(base);
    if (!c) return `<div class="empty">${none}</div>`;
    const list = sfSort(
      c.hits.map((p) => ({ p, v: FM.Scouting.view(p) })),
      (x) => x.p,
      (a, b) => b.v.score - a.v.score || b.p.ca - a.p.ca,
    ).slice(0, 10);
    return `<div class="small" style="padding:10px 0;line-height:1.5"><b>Nobody fits every filter.</b> ${esc(c.why)}</div>${list.map(({ p, v }) => reportRow(p, v)).join('')}`;
  }
  // Sorting a list of players by what you know of them: his ability or potential as your scouts judge it (a range's
  // middle; unknown last), his value, age, or when his contract ends. 'default' keeps each list's own order.
  const SF_SORTS = [
    ['default', 'Best known'],
    ['ca', 'Ability'],
    ['pa', 'Potential'],
    ['value', 'Value'],
    ['age', 'Youngest'],
    ['wage', 'Wage'],
    ['contract', 'Contract ends'],
  ];
  const sfSortRow = () =>
    `<div class="chips noswipe" style="margin-top:6px"><span class="chip-lbl">Sort</span>${SF_SORTS.map(([v, l]) => `<button class="chip ${UI._sf.sort === v ? 'on' : ''}" data-act="sf" data-k="sort" data-v="${v}">${l}</button>`).join('')}${UI._sf.sort === 'default' ? '' : `<button class="chip on" data-act="sfRev" title="Reverse the order">${UI._sf.rev ? '↑ Low to high' : '↓ High to low'}</button>`}</div>`;
  UI.acts.sfRev = () => {
    UI._sf.rev = !UI._sf.rev;
    UI.render();
  };
  const sfSort = (list, getP, base) => {
    const k = UI._sf.sort;
    if (k === 'default') return base ? list.sort(base) : list;
    const key = (x) => {
      const p = getP(x),
        v = FM.Scouting.view(p);
      if (k === 'value') return p.value;
      if (k === 'age') return -W.age(p);
      if (k === 'wage') return p.wage || 0;
      if (k === 'contract') return p.clubId ? -p.contract : -S().year;
      return mid(k === 'ca' ? v.ca : v.pa) ?? (v.own ? (k === 'ca' ? p.ca : p.pa) : null) ?? -1;
    };
    return list.sort((a, b) => (UI._sf.rev ? key(a) - key(b) : key(b) - key(a)));
  };
  // The saved filters of a list (Search, Free agents, Reports), kept with the manager
  let sfScope = 'search';
  const sfPresets = () => {
    const u = S().user;
    u.filterPresets = u.filterPresets || {};
    return (u.filterPresets[sfScope] = u.filterPresets[sfScope] || []);
  };
  const sfSnapshot = () => Object.fromEntries(SF_KEYS.map((k) => [k, JSON.parse(JSON.stringify(UI._sf[k]))]));
  // Position chips for any list: All, the four groups (a tap picks or drops the whole group) and each position
  UI.posFilter = (on, actPos, actGroup, short = false) => {
    const group = (g) => D.POS.filter((x) => D.POS_GROUP[x] === g);
    const chip = (act, v, l, isOn) =>
      `<button class="chip ${isOn ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`;
    return `<div class="chips noswipe">${chip(actPos, 'any', 'All', !on.length)}${['GK', 'DEF', 'MID', 'ATT']
      .map((g) =>
        chip(
          actGroup,
          g,
          g,
          group(g).every((x) => on.includes(x)),
        ),
      )
      .join('')}</div>${
      short
        ? ''
        : `
      <div class="chips noswipe" style="margin-top:4px">${D.POS.map((x) => chip(actPos, x, x, on.includes(x))).join('')}</div>`
    }`;
  };
  const posChips = () => UI.posFilter(Array.isArray(UI._sf.pos) ? UI._sf.pos : [], 'sfPos', 'sfPosGroup');
  // (how many match, and a button for more when the list is cut short)
  const sfFoot = (total, shown) =>
    total > shown
      ? `<div class="row" style="margin:6px 0 0;gap:8px"><span class="tiny dim grow">Showing ${shown} of ${total}</span><button class="btn sm" data-act="sfShowMore">Show 50 more</button></div>`
      : total > 0
        ? `<div class="tiny dim" style="margin:6px 2px 0">${total} player${total === 1 ? '' : 's'}</div>`
        : '';
  function sfPanel(scope = 'search', total = null) {
    sfScope = scope;
    const f = UI._sf,
      n = sfActive();
    const row = (k, opts) =>
      `<div class="chips noswipe" style="margin-top:4px">${opts.map(([v, l]) => `<button class="chip ${f[k] === v ? 'on' : ''}" data-act="sf" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const sel = (k, opts) =>
      `<select data-input="sfSel" data-k="${k}" style="flex:1;min-width:0;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink)">${opts.map(([v, l]) => `<option value="${esc(v)}" ${f[k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const num = (k, ph) =>
      `<input type="number" inputmode="numeric" min="14" max="45" placeholder="${ph}" value="${esc(f[k])}" data-input="sfNum" data-k="${k}" style="flex:1;min-width:0;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink)">`;
    const lbl = (t) => `<div class="tiny dim" style="margin:8px 0 0">${t}</div>`;
    const more = f.more
      ? `${lbl('Foot and side')}<div class="chips noswipe" style="margin-top:4px">${[
          ['foot', 'any', 'Any foot'],
          ['foot', 'Left', 'Left foot'],
          ['foot', 'Right', 'Right foot'],
          ['foot', 'Both', 'Two-footed'],
        ]
          .map(
            ([k, v, l]) =>
              `<button class="chip ${f[k] === v ? 'on' : ''}" data-act="sf" data-k="${k}" data-v="${v}">${l}</button>`,
          )
          .join('')}${[
          ['any', 'Either side'],
          ['L', 'Left side'],
          ['R', 'Right side'],
        ]
          .map(
            ([v, l]) =>
              `<button class="chip ${f.side === v ? 'on' : ''}" data-act="sf" data-k="side" data-v="${v}">${l}</button>`,
          )
          .join('')}</div>
        ${lbl('Age')}<div class="row" style="gap:6px;margin-top:4px">${num('ageMin', 'From')}<span class="dim">–</span>${num('ageMax', 'To')}</div>
        ${lbl('Ability, as your scouts see it')}${row('ability', SF_STARS)}
        ${lbl('Potential, as your scouts see it')}${row('potential', SF_STARS)}
        ${lbl('Level')}${row('level', [
          ['any', 'Any level'],
          ['starter', 'Would start for us'],
          ['squad', 'Squad player'],
          ['prospect', 'Prospect'],
        ])}
        ${lbl('Fee')}${row('price', [
          ['any', 'Any fee'],
          ['budget', 'Within budget'],
          ['m1', `≤ ${U.money(SF_PRICE().m1)}`],
          ['m5', `≤ ${U.money(SF_PRICE().m5)}`],
          ['m20', `≤ ${U.money(SF_PRICE().m20)}`],
        ])}
        <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">${sel('wage', [
          ['any', 'Any wage'],
          ...Object.keys(SF_WAGE())
            .filter((k) => k !== 'any')
            .map((k) => [k, `Wants ≤ ${U.money(SF_WAGE()[k])}/wk`]),
        ])}${sel('contract', [
          ['any', 'Any contract'],
          ['now', 'Ends this season'],
          ['next', 'Ends within a year'],
        ])}</div>
        <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">${sel('nat', [
          ['any', 'Any nationality'],
          ['home', 'From my country'],
          ['foreign', 'Foreign'],
          ...Object.entries(D.NATIONS)
            .filter(([k]) => D.nationOn(k))
            .sort((a, b) => a[1].name.localeCompare(b[1].name))
            .map(([k, x]) => [k, `${x.flag} ${x.name}`]),
        ])}${sel('comp', [['any', 'Any league'], ...W.leagues().map((c) => [c.id, c.name.replace('The ', '')])])}</div>
        <div class="row" style="gap:6px;margin-top:6px">${sel('avail', [
          ['any', 'Any availability'],
          ['loan', 'Available on loan'],
          ['cheap', 'Wants away / sells cheaply'],
          ['listed', 'Transfer-listed'],
          ['free', 'Free agents only'],
        ])}</div>`
      : '';
    const saved = sfPresets();
    const presets = `<div class="chips noswipe" style="margin-top:8px"><span class="chip-lbl">Saved</span>${saved
      .map(
        (p, i) =>
          `<button class="chip" data-act="sfApplyPreset" data-i="${i}">${esc(p.name)}</button><button class="chip ${p.alert ? 'on' : ''}" data-act="sfAlertPreset" data-i="${i}" aria-label="${p.alert ? 'Stop alerting me about' : 'Alert me about'} ${esc(p.name)}" title="${p.alert ? 'Alerts on: the feed tells you when a new player matches' : 'Alert me in the feed when a new player matches'}">${p.alert ? '' : ''}</button><button class="chip" data-act="sfDelPreset" data-i="${i}" aria-label="Delete ${esc(p.name)}">✕</button>`,
      )
      .join('')}${saved.length ? '' : '<span class="tiny dim">none yet</span>'}</div>`;
    return `<div class="card flat" style="padding:8px 10px;margin-bottom:8px">
      ${posChips()}
      ${sfSortRow()}
      ${row('age', [
        ['any', 'Any age'],
        ['u19', '≤19'],
        ['u21', '≤21'],
        ['u23', '≤23'],
        ['prime', '24–29'],
        ['vet', '30+'],
      ])}
      ${more}
      ${presets}
      <div class="row" style="margin-top:6px;gap:6px"><button class="btn sm" data-act="sfMore">${f.more ? 'Fewer filters ▴' : 'More filters ▾'}</button>${n ? `<input type="text" id="sf-name" maxlength="18" placeholder="Name" style="width:90px;padding:6px 8px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink)"><button class="btn sm" data-act="sfSave">Save these</button>` : ''}<span class="grow"></span>${n ? `<button class="btn sm" data-act="sfReset">Clear ${n} filter${n === 1 ? '' : 's'}</button>` : ''}</div>${total != null && n ? `<div class="tiny dim" style="margin-top:6px">${total} match${total === 1 ? '' : 'es'}</div>` : ''}</div>`;
  }
  const sfReset = () => {
    Object.assign(UI._sf, SF_DEFAULT(), { limit: 50 });
  };
  UI.acts.sf = (d) => {
    UI._sf[d.k] = d.v;
    UI._sf.limit = 50;
    UI.render();
  };
  UI.acts.sfSel = (d, el) => {
    UI._sf[d.k] = el.value;
    UI._sf.limit = 50;
    UI.render();
  };
  UI.acts.sfPos = (d) => {
    const f = UI._sf;
    if (d.v === 'any') f.pos = 'any';
    else {
      const on = Array.isArray(f.pos) ? f.pos.slice() : [];
      f.pos = on.includes(d.v) ? on.filter((x) => x !== d.v) : [...on, d.v];
      if (!f.pos.length) f.pos = 'any';
    }
    f.limit = 50;
    UI.render();
  };
  UI.acts.sfPosGroup = (d) => {
    const f = UI._sf,
      grp = D.POS.filter((x) => D.POS_GROUP[x] === d.v),
      on = Array.isArray(f.pos) ? f.pos : [];
    f.pos = grp.every((x) => on.includes(x)) ? on.filter((x) => !grp.includes(x)) : [...new Set([...on, ...grp])];
    if (!f.pos.length) f.pos = 'any';
    f.limit = 50;
    UI.render();
  };
  // (a typed number is applied once he stops typing, and the box keeps the cursor)
  let sfT;
  UI.acts.sfNum = (d, el) => {
    UI._sf[d.k] = el.value;
    clearTimeout(sfT);
    sfT = setTimeout(() => {
      UI._sf.limit = 50;
      UI.render();
      const i = document.querySelector(`[data-input="sfNum"][data-k="${d.k}"]`);
      if (i) {
        i.focus();
        i.setSelectionRange(i.value.length, i.value.length);
      }
    }, 450);
  };
  UI.acts.sfMore = () => {
    UI._sf.more = !UI._sf.more;
    UI.render();
  };
  UI.acts.sfShowMore = () => {
    UI._sf.limit += 50;
    UI.render();
  };
  UI.acts.sfReset = () => {
    sfReset();
    UI.render();
  };
  UI.acts.sfSave = () => {
    const box = document.getElementById('sf-name'),
      name = (box && box.value) || '';
    if (!name.trim()) return UI.toast('Type a name for these filters first', 2000);
    const list = sfPresets();
    const at = list.findIndex((p) => p.name === name.trim());
    const entry = { name: name.trim().slice(0, 18), f: sfSnapshot() };
    if (at >= 0) list[at] = entry;
    else list.push(entry);
    if (list.length > 6) list.shift();
    UI.save();
    UI.toast('Filters saved', 1500);
    UI.render();
  };
  UI.acts.sfApplyPreset = (d) => {
    const p = sfPresets()[+d.i];
    if (!p) return;
    sfReset();
    Object.assign(UI._sf, { ...SF_DEFAULT(), ...JSON.parse(JSON.stringify(p.f)) });
    UI.render();
  };
  // A saved search that alerts you: switched on with the bell, it is looked at every few days and the feed names any player who now
  // matches that it has not named before (the first look only notes who matches already)
  UI.acts.sfAlertPreset = (d) => {
    const p = sfPresets()[+d.i];
    if (!p) return;
    p.alert = !p.alert;
    if (p.alert) p.seen = null; // (a fresh baseline)
    UI.toast(p.alert ? `The feed will tell you when a new player matches “${p.name}”` : 'Alerts off', 2500);
    UI.save();
    UI.render();
  };
  UI.checkAlerts = function () {
    const s = S(),
      u = s.user;
    if (!u || !u.filterPresets || !W.employed()) return;
    const key = s.year * 1000 + s.day; // (a look every three days, however the days were played)
    if (u.alertAt != null && key >= u.alertAt && key - u.alertAt < 3) return;
    if (!Object.values(u.filterPresets).some((l) => (l || []).some((p) => p.alert))) return;
    u.alertAt = key;
    const keep = { f: { ...UI._sf }, scope: sfScope };
    try {
      for (const [scope, list] of Object.entries(u.filterPresets)) {
        for (const pr of list || []) {
          if (!pr.alert) continue;
          sfScope = scope;
          UI._sf = {
            ...SF_DEFAULT(),
            ...JSON.parse(JSON.stringify(pr.f)),
            more: false,
            sort: 'default',
            rev: false,
            limit: 50,
          };
          let pool = Object.values(s.players).filter((p) => !p.retired && !W.ownPlayer(p) && FM.Scouting.scoutable(p));
          if (scope === 'free') pool = pool.filter((p) => !p.clubId);
          const hits = sfApply(pool);
          const seen = new Set(pr.seen || []);
          const fresh = hits.filter((p) => !seen.has(p.id));
          if (pr.seen && fresh.length) {
            fresh
              .sort((a, b) => b.ca - a.ca)
              .slice(0, 3)
              .forEach((p) =>
                FM.News.add({
                  type: 'club',
                  title: `Saved search “${pr.name}”: ${W.name(p)}`,
                  body: `${W.age(p)}, ${D.POS_NAME[p.pos].toLowerCase()}, ${p.clubId ? s.clubs[p.clubId].name : 'a free agent'}${p.clubId && p.value ? ` · valued at ${U.money(p.value)}` : ''}. A new match for a search you saved${fresh.length > 3 ? ` (and ${fresh.length - 3} more)` : ''}.`,
                  pid: p.id,
                  clubId: u.clubId,
                }),
              );
          }
          pr.seen = hits.map((p) => p.id).slice(0, 400);
        }
      }
    } finally {
      UI._sf = keep.f;
      sfScope = keep.scope;
    }
  };
  UI.acts.sfDelPreset = (d) => {
    sfPresets().splice(+d.i, 1);
    UI.save();
    UI.render();
  };

  UI._rf = { grade: 'all', pos: 'any', age: 99, sort: 'grade', rev: false };
  const RF_ASC = new Set(['fee', 'age']); // (the sorts that run low to high by themselves)
  function reportsView() {
    const s = S(),
      f = UI._rf;
    let reps = Object.entries(s.user.reports)
      .map(([pid, r]) => ({ p: P(pid), r }))
      .filter(({ p }) => p && !W.ownPlayer(p))
      .map((x) => ({ ...x, v: FM.Scouting.view(x.p) }));
    if (f.grade !== 'all') reps = reps.filter((x) => (f.grade === 'AB' ? ['A', 'B'] : [f.grade]).includes(x.v.grade));
    const keep = new Set(sfApply(reps.map((x) => x.p)));
    reps = reps.filter((x) => keep.has(x.p));
    const sorts = {
      grade: (a, b) => b.v.score - a.v.score,
      newest: (a, b) => b.r.year - a.r.year || b.r.day - a.r.day,
      fee: (a, b) => (a.v.fee || 0) - (b.v.fee || 0),
      age: (a, b) => W.age(a.p) - W.age(b.p),
      ability: (a, b) => (mid(b.v.ca) ?? -1) - (mid(a.v.ca) ?? -1),
      potential: (a, b) => (mid(b.v.pa) ?? -1) - (mid(a.v.pa) ?? -1),
    };
    reps.sort(sorts[f.sort]);
    if (f.rev) reps.reverse();
    const rfAsc = RF_ASC.has(f.sort) !== !!f.rev;
    const disList = Object.keys(s.user.dismissed || {})
      .map(P)
      .filter((p) => p && !p.retired && !W.ownPlayer(p));
    const nDis = disList.length;
    const cnt = (g) =>
      Object.keys(s.user.reports).filter(
        (id) => P(id) && !W.isUser(P(id).clubId) && FM.Scouting.view(P(id)).grade === g,
      ).length;
    return `<div class="row" style="gap:6px;margin-bottom:8px">${['A', 'B', 'C', 'D'].map((g) => `<div class="kpi tap grow" style="padding:8px;text-align:center" data-act="rf" data-k="grade" data-v="${f.grade === g ? 'all' : g}">${gradeBadge(g, 24)}<div class="tiny dim" style="margin-top:4px">${cnt(g)}</div></div>`).join('')}</div>
      ${sfPanel('reports', reps.length)}
      <div class="row" style="justify-content:flex-end;gap:6px;margin:-2px 0 6px;flex-wrap:wrap">${nDis ? `<button class="btn sm ${f.dismissed ? 'pri' : ''}" data-act="rfDismissed">${f.dismissed ? '← Back to reports' : `Dismissed (${nDis})`}</button>` : ''}${!f.dismissed && cnt('C') + cnt('D') ? `<button class="btn sm" data-act="dismissWeak">Dismiss all C & D (${cnt('C') + cnt('D')})</button>` : ''}</div>
      ${chipRow('rf', 'sort', f.sort, [
        ['grade', 'Sort: grade'],
        ['newest', 'Newest'],
        ['ability', 'Ability'],
        ['potential', 'Potential'],
        ['fee', 'Cheapest'],
        ['age', 'Youngest'],
      ])}
      <div class="row" style="justify-content:flex-end;margin:-6px 0 6px"><button class="chip on" data-act="rf" data-k="rev" data-v="${f.rev ? '' : '1'}">${rfAsc ? '↑ Low to high' : '↓ High to low'}</button></div>
      <div class="card flat list" style="padding:4px 12px">${
        f.dismissed
          ? disList.map((p) => reportRow(p, FM.Scouting.view(p), '', 'restore')).join('') ||
            '<div class="empty">Nothing dismissed.</div>'
          : reps
              .slice(0, UI._sf.limit)
              .map(({ p, v, r }) =>
                reportRow(p, v, r.isNew ? ' · <span style="color:var(--acc)">NEW</span>' : '', true),
              )
              .join('') || '<div class="empty">No reports match. Assign scouts from the Hub.</div>'
      }</div>${f.dismissed ? '' : sfFoot(reps.length, Math.min(reps.length, UI._sf.limit))}`;
  }
  UI.acts.rf = (d) => {
    UI._rf[d.k] = d.k === 'age' ? +d.v : d.v;
    UI.render();
  };

  UI._q = { text: '', pos: 'any', region: 'any', comp: 'any' };
  function searchView() {
    const q = UI._q,
      s = S();
    let ps = Object.values(s.players).filter((p) => !p.retired && !W.ownPlayer(p) && FM.Scouting.scoutable(p));
    if (q.text)
      ps = ps.filter((p) =>
        (W.name(p) + ' ' + (p.clubId ? CL(p.clubId).name : '') + ' ' + D.NATIONS[p.nat].name)
          .toLowerCase()
          .includes(q.text.toLowerCase()),
      );
    if (q.region !== 'any') ps = ps.filter((p) => FM.Scouting.regionsOf(p).includes(q.region));
    // the cheap filters first, so the scouting estimates are worked out only for what's left
    const base = ps;
    ps = sfSort(
      sfApply(ps),
      (p) => p,
      (a, b) => FM.Scouting.know(b.id) - FM.Scouting.know(a.id) || b.value - a.value,
    );
    return `<input type="text" placeholder="Search players, clubs or nations…" value="${esc(q.text)}" data-input="searchText" style="width:100%;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);margin-bottom:6px">
      <div class="chips" style="margin-top:6px">${[['any', 'Everywhere'], ...Object.entries(D.REGIONS)].map(([v, l]) => `<button class="chip ${q.region === v ? 'on' : ''}" data-act="q" data-k="region" data-v="${v}">${l}</button>`).join('')}<select data-input="srPart" class="chip ${FM.Scouting.partKeys().includes(q.region) ? 'on' : ''}" aria-label="A part of the world" style="min-height:44px"><option value="">A part of the world…</option>${FM.Scouting.partKeys()
        .sort((a, b) => a.localeCompare(b))
        .map((k) => `<option value="${esc(k)}" ${q.region === k ? 'selected' : ''}>${esc(k)}</option>`)
        .join('')}</select></div>
      ${sfPanel('search', ps.length)}
      ${W.userClub() && W.userClub().policy ? `<div class="tiny dim" style="margin:6px 2px">${esc(W.userClub().name)} ${W.userClub().policy.military ? 'only take conscripts on national service' : `only sign ${esc(W.userClub().policy.label)} players`}, so only they are scouted and listed.</div>` : ''}
      <div class="card flat list" style="padding:4px 12px">${
        ps
          .slice(0, UI._sf.limit)
          .map((p) => reportRow(p, FM.Scouting.view(p)))
          .join('') || sfNone(base, 'No matches')
      }</div>${sfFoot(ps.length, Math.min(ps.length, UI._sf.limit))}`;
  }
  UI.acts.q = (d) => {
    UI._q[d.k] = d.v;
    UI.render();
  };

  UI._fq = { pos: 'any' };
  function freeView() {
    const base = Object.values(S().players).filter((p) => !p.clubId && !p.retired && FM.Scouting.scoutable(p));
    let ps = sfApply(base);
    ps = sfSort(
      ps.map((p) => ({ p, v: FM.Scouting.view(p) })),
      (x) => x.p,
      (a, b) => b.v.score - a.v.score || b.p.ca - a.p.ca,
    );
    return `<div class="small muted" style="margin:0 2px 8px">Out-of-contract players can sign any time, window open or not — no fee, but they want a signing-on bonus and slightly higher wages. Scout them to see what you're getting.</div>
      ${sfPanel('free', ps.length)}
      <div class="card flat list" style="padding:4px 12px">${
        ps
          .slice(0, UI._sf.limit)
          .map(({ p, v }) => reportRow(p, v))
          .join('') || sfNone(base, 'No free agents.')
      }</div>${sfFoot(ps.length, Math.min(ps.length, UI._sf.limit))}`;
  }
  UI.acts.fq = (d) => {
    UI._fq[d.k] = d.v;
    UI.render();
  };
  UI._sl = { smart: 'all', tag: 'any' };
  function shortlistView() {
    const Sc = FM.Scouting,
      all = S().user.shortlist.filter(P);
    const used = Sc.TAGS.filter((t) => all.some((id) => Sc.tag(id).t === t));
    // (a filter left on a tag no longer in use, or one that needs a club when there is none, falls back to everything)
    if (!used.includes(UI._sl.tag)) UI._sl.tag = 'any';
    const smart = Object.entries(Sc.SHORT).filter(([k]) => club() || k === 'expiring');
    if (!smart.some(([k]) => k === UI._sl.smart)) UI._sl.smart = 'all';
    const sl = sfSort(
      all.filter(
        (id) =>
          (UI._sl.smart === 'all' || Sc.passes(P(id), UI._sl.smart)) &&
          (UI._sl.tag === 'any' || Sc.tag(id).t === UI._sl.tag),
      ),
      (id) => P(id),
    );
    const chip = (k, v, l) =>
      `<button class="chip ${UI._sl[k] === v ? 'on' : ''}" style="min-height:44px" data-act="sfSmart" data-k="${k}" data-v="${v}">${l}</button>`;
    const extra = (id) => {
      const { t, n } = Sc.tag(id);
      // (its own line, wrapping: on the row's line a phone cuts it off)
      return t || n
        ? `<div class="tiny" style="white-space:normal;margin-top:2px">${t ? `<b>${esc(t)}</b>` : ''}${t && n ? ' · ' : ''}${esc(n || '')}</div>`
        : '';
    };
    const list = sl.length
      ? `<div class="card flat list" style="padding:4px 12px">${sl.map((id) => reportRow(P(id), Sc.view(P(id)), extra(id))).join('')}</div>`
      : `<div class="empty">${all.length ? 'Nobody on your shortlist fits this filter.' : 'Your shortlist is empty. Tap ☆ on a player card.'}</div>`;
    const news = all.map((id) => [P(id), Sc.updates(P(id))]).filter(([, u]) => u.length);
    const digest = news.length
      ? `<div class="card"><div class="h3">Your targets now</div>${news
          .slice(0, 8)
          .map(
            ([p, u]) =>
              `<div class="row tap" style="padding:8px 0;min-height:44px;border-top:1px solid var(--line)" data-act="player" data-id="${p.id}"><div class="grow" style="min-width:0"><div class="small b">${esc(W.name(p))}</div><div class="tiny dim">${u.map(esc).join(' · ')}</div></div></div>`,
          )
          .join('')}${news.length > 8 ? `<div class="tiny dim">And ${news.length - 8} more below.</div>` : ''}</div>`
      : '';
    const seen = (S().user.viewed || []).filter((id) => P(id) && !all.includes(id) && !W.ownPlayer(P(id)));
    return `${digest}${all.length ? `<div class="chips noswipe">${chip('smart', 'all', 'All')}${smart.map(([k, f]) => chip('smart', k, f[0])).join('')}</div>` : ''}${used.length ? `<div class="chips noswipe">${chip('tag', 'any', 'Any tag')}${used.map((t) => chip('tag', t, t)).join('')}</div>` : ''}${sl.length ? sfSortRow() : ''}${list}${seen.length ? `<div class="h3" style="margin:12px 2px 6px">Recently viewed</div><div class="card flat list" style="padding:4px 12px">${seen.map((id) => reportRow(P(id), Sc.view(P(id)))).join('')}</div>` : ''}`;
  }
  UI.acts.sfSmart = (d) => {
    UI._sl[d.k] = d.v;
    UI.render();
  };
  UI.acts.sfTag = (d) => {
    FM.Scouting.setTag(d.id, d.v);
    UI.refreshSheet(UI.playerHTML(P(d.id)));
    UI.save();
  };
  let noteT;
  UI.acts.sfNote = (d, el) => {
    FM.Scouting.setNote(d.id, el.value);
    clearTimeout(noteT); // (saved once he stops typing: the save is the whole world)
    noteT = setTimeout(() => UI.save(), 800);
  };
  // Your own tag and note on a shortlisted player
  const tagBlock = (p) => {
    const { t, n } = FM.Scouting.tag(p.id);
    return `<div class="chips" style="flex-wrap:wrap;margin-top:8px">${FM.Scouting.TAGS.map((x) => `<button class="chip ${t === x ? 'on' : ''}" style="min-height:44px" data-act="sfTag" data-id="${p.id}" data-v="${x}">${x}</button>`).join('')}</div><input type="text" maxlength="80" placeholder="Your note on him" aria-label="Your note on him" value="${esc(n || '')}" data-input="sfNote" data-id="${p.id}" style="width:100%;min-height:44px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card)">`;
  };
  UI._mk = 'all';
  // The Transfer Centre's own filters: who (name or club), the position, the league or country of either club, the size of the fee
  UI._tf = { text: '', pos: [], nat: 'any', fee: 'any', dir: 'any', limit: 60 };
  const TF_FEE = {
    any: ['Any fee', 0],
    m1: ['≥ 1M', 1e6],
    m5: ['≥ 5M', 5e6],
    m20: ['≥ 20M', 2e7],
    m50: ['≥ 50M', 5e7],
  };
  const tfActive = () =>
    (UI._tf.text.trim() !== '') +
    (UI._tf.pos.length > 0) +
    (UI._tf.nat !== 'any') +
    (UI._tf.fee !== 'any') +
    (UI._tf.dir !== 'any');
  UI.acts.tfSet = (d) => {
    UI._tf[d.k] = d.v;
    UI._tf.limit = 60;
    UI.render();
  };
  UI.acts.tfSel = (d, el) => {
    UI._tf[d.k] = el.value;
    UI._tf.limit = 60;
    UI.render();
  };
  UI.acts.tfText = (d, el) => {
    UI._tf.text = el.value;
    UI._tf.limit = 60;
    clearTimeout(UI._tfT);
    UI._tfT = setTimeout(() => {
      UI.render();
      const i = document.querySelector('[data-input="tfText"]');
      if (i) {
        i.focus();
        i.setSelectionRange(i.value.length, i.value.length);
      }
    }, 250);
  };
  UI.acts.tfPos = (d) => {
    const f = UI._tf;
    f.pos = d.v === 'any' ? [] : f.pos.includes(d.v) ? f.pos.filter((x) => x !== d.v) : [...f.pos, d.v];
    f.limit = 60;
    UI.render();
  };
  UI.acts.tfPosGroup = (d) => {
    const f = UI._tf,
      grp = D.POS.filter((x) => D.POS_GROUP[x] === d.v);
    f.pos = grp.every((x) => f.pos.includes(x))
      ? f.pos.filter((x) => !grp.includes(x))
      : [...new Set([...f.pos, ...grp])];
    f.limit = 60;
    UI.render();
  };
  UI.acts.tfMore = () => {
    UI._tf.limit += 60;
    UI.render();
  };
  UI.acts.tfReset = () => {
    UI._tf = { text: '', pos: [], nat: 'any', fee: 'any', dir: 'any', limit: 60 };
    UI._mk = 'all';
    UI.render();
  };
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
    const f = UI._tf,
      q = f.text.trim().toLowerCase();
    const posOf = (t) => (s.players[t.pid] || {}).pos;
    const natOf = (id) => (id && CL(id) ? CL(id).nat : null);
    let list =
      UI._mk === 'intl'
        ? intl
        : UI._mk === 'loans'
          ? all.filter((t) => t.loan)
          : UI._mk === 'mine'
            ? all.filter((t) => W.isUser(t.to) || W.isUser(t.from))
            : all;
    list = list.filter((t) => {
      if (
        q &&
        !(t.name + ' ' + (t.from && CL(t.from) ? CL(t.from).name : '') + ' ' + (CL(t.to) ? CL(t.to).name : ''))
          .toLowerCase()
          .includes(q)
      )
        return false;
      if (f.pos.length && !f.pos.includes(posOf(t))) return false;
      if (f.nat !== 'any' && natOf(t.from) !== f.nat && natOf(t.to) !== f.nat) return false;
      if (t.fee < TF_FEE[f.fee][1]) return false;
      if (f.dir === 'in' && !W.isUser(t.to)) return false;
      if (f.dir === 'out' && !W.isUser(t.from)) return false;
      if (f.dir === 'free' && !(t.fee === 0 && !t.loan)) return false;
      return true;
    });
    const spend = U.sum(all, (t) => t.fee);
    const nations = [...new Set(all.flatMap((t) => [natOf(t.from), natOf(t.to)]).filter(Boolean))].sort((a, b) =>
      D.NATIONS[a].name.localeCompare(D.NATIONS[b].name),
    );
    return `<div class="kpis"><div class="kpi"><div class="v">${all.length}</div><div class="l">Deals</div></div><div class="kpi"><div class="v">${intl.length}</div><div class="l">International</div></div><div class="kpi"><div class="v">${U.money(spend)}</div><div class="l">Total fees</div></div></div>
      ${
        Object.keys(flows).length
          ? `<div class="card flat"><div class="h3" style="margin-bottom:6px">Cross-border flows</div>${Object.values(
              flows,
            )
              .sort((a, b) => b.fee - a.fee)
              .slice(0, 8)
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
        ['loans', 'Loans'],
        ['mine', 'My club'],
      ]
        .map(([k, l]) => `<button class="chip ${UI._mk === k ? 'on' : ''}" data-act="mk" data-v="${k}">${l}</button>`)
        .join('')}${[
        ['in', 'Signed by us'],
        ['out', 'Sold by us'],
        ['free', 'Free transfers'],
      ]
        .map(
          ([k, l]) =>
            `<button class="chip ${f.dir === k ? 'on' : ''}" data-act="tfSet" data-k="dir" data-v="${f.dir === k ? 'any' : k}">${l}</button>`,
        )
        .join('')}</div>
      <input type="text" placeholder="Search a player or club…" value="${esc(f.text)}" data-input="tfText" style="width:100%;padding:10px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);margin:6px 0 4px">
      ${UI.posFilter(f.pos, 'tfPos', 'tfPosGroup')}
      <div class="row" style="gap:6px;margin:6px 0">
        <select data-input="tfSel" data-k="nat" style="flex:1;min-width:0;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink)">${[['any', 'Any country'], ...nations.map((n) => [n, `${D.NATIONS[n].flag} ${esc(D.NATIONS[n].name)}`])].map(([v, l]) => `<option value="${v}" ${f.nat === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <select data-input="tfSel" data-k="fee" style="flex:1;min-width:0;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink)">${Object.entries(
          TF_FEE,
        )
          .map(([v, [l]]) => `<option value="${v}" ${f.fee === v ? 'selected' : ''}>${l}</option>`)
          .join('')}</select>
      </div>
      <div class="row" style="margin:0 0 6px;gap:6px"><span class="tiny dim grow">${tfActive() ? `${list.length} deal${list.length === 1 ? '' : 's'} match` : ''}</span>${tfActive() ? `<button class="btn sm" data-act="tfReset">Clear ${tfActive()} filter${tfActive() === 1 ? '' : 's'}</button>` : ''}</div>
      <div class="card flat" style="padding:2px 12px">${
        list
          .slice(0, f.limit)
          .map((t) => {
            const from = t.from && CL(t.from),
              to = CL(t.to);
            return `<div class="row small tap" style="padding:9px 0;border-top:1px solid var(--line)" data-act="player" data-id="${t.pid}"><div class="grow" style="min-width:0"><div class="b ellip">${C.flag(t.nat)} ${esc(t.name)} ${t.loan ? '<span class="pill">LOAN</span>' : ''} ${t.intl ? '<span class="pill acc">INTL</span>' : ''}</div><div class="tiny dim ellip">${from ? `${C.flag(from.nat)} ${esc(from.name)}` : 'Free agent'} → ${C.flag(to.nat)} ${esc(to.name)}${t.age ? ` · age ${t.age}` : ''}</div></div>${C.fee(t.fee, W.isUser(t.to) ? 'in' : W.isUser(t.from) ? 'out' : null, t.loan)}</div>`;
          })
          .join('') ||
        `<div class="empty">${all.length ? 'No deals match these filters.' : 'No deals yet this season.'}</div>`
      }</div>${list.length > f.limit ? `<div class="row" style="margin:6px 0 0;gap:8px"><span class="tiny dim grow">Showing ${f.limit} of ${list.length}</span><button class="btn sm" data-act="tfMore">Show 60 more</button></div>` : ''}`;
  }
  UI.acts.mk = (d) => {
    UI._mk = d.v;
    UI.render();
  };

  // ======================= Post-match: shots, xG race, player stats, insights =======================
  MV._origPost = MV.post;
  MV.post = function () {
    MV._origPost();
    const chips = document.getElementById('postChips');
    if (chips)
      chips.innerHTML = [
        ['summary', 'Summary'],
        ['insights', 'Insights'],
        ['shots', 'Shots & xG'],
        ['stats', 'Player stats'],
        ['analysis', 'Shape'],
      ]
        .map(
          ([k, l]) =>
            `<button class="chip ${k === 'summary' ? 'on' : ''}" data-act="postTab" data-v="${k}">${l}</button>`,
        )
        .join('');
  };
  MV._origRender = MV.renderPost;
  MV.renderPost = function () {
    const t = MV.postTab,
      body = document.getElementById('postBody');
    if (!['shots', 'stats', 'insights'].includes(t)) return MV._origRender();
    const m = MV.m,
      us = MV.us,
      me = m.sides[us],
      op = m.sides[1 - us];
    if (t === 'shots')
      body.innerHTML = `<div class="card"><div class="h3">The match in numbers</div>${MV.matchBars(m)}</div>
      <div class="card"><div class="h3">Shot map</div><div class="tiny dim">Circle size = xG · filled = goal · ringed = on target · faded = off target / blocked</div>${MV.shotMap(m)}<div class="row tiny" style="justify-content:space-between;margin-top:6px"><span style="color:${colOf(op)}">◀ ${esc(op.club.name)} attack</span><span style="color:${colOf(me)}">${esc(me.club.name)} attack ▶︎</span></div></div>
      <div class="card"><div class="h3">xG timeline ${UI.term('xg')}</div><div class="tiny dim">Each step is a shot; a ring is a goal; a red mark a sending-off; ▾ a substitution</div>${MV.xgTimeline(m)}</div>
      <div class="card"><div class="h3">Who was threatening</div><div class="tiny dim">${esc(m.sides[0].club.name)} above the line, ${esc(m.sides[1].club.name)} below: how dangerous each side was, minute by minute</div>${MV.momentumChart(m)}</div>
      <div class="card"><div class="h3">Shooters</div>${MV.shooters(m)}</div>
      <div class="card"><div class="h3">Chance types</div>${MV.typeTable(m)}</div>`;
    if (t === 'stats') body.innerHTML = MV.statTable(me) + MV.statTable(op, true);
    if (t === 'insights') {
      const a = FM.Staff.get('analyst');
      body.innerHTML = `<div class="card"><div class="row"><span style="font-size:24px">${UI.ico('chart')}</span><div class="grow"><div class="h3">${esc(a.fn + ' ' + a.ln)}</div><div class="tiny dim">Head of Analytics · ${U.staffText(a.ability)}</div></div></div>${MV.insights(
        m,
      )
        .map(
          (x) =>
            `<div class="phrase" style="border-top:1px solid var(--line);padding:9px 0"><span>${UI.ico(x[0])}</span><span>${esc(x[1])}</span></div>`,
        )
        .join('')}</div>`;
    }
  };
  const colOf = (sd) =>
    U.readable(
      sd.club.colors[0] === '#FFFFFF' || sd.club.colors[0].toUpperCase() === '#FFFFFF'
        ? sd.club.colors[1]
        : sd.club.colors[0],
    );
  MV.shotMap = function (m) {
    const w = 340,
      h = 220,
      pad = 10,
      us = MV.us;
    const X = (x, side) => (side === us ? pad + x * (w - 2 * pad) : pad + (1 - x) * (w - 2 * pad));
    const Y = (y, side) => pad + (side === us ? y : 1 - y) * (h - 2 * pad);
    const lines = `<rect x="${pad}" y="${pad}" width="${w - 2 * pad}" height="${h - 2 * pad}" fill="none" stroke="rgba(255,255,255,.45)"/><line x1="${w / 2}" y1="${pad}" x2="${w / 2}" y2="${h - pad}" stroke="rgba(255,255,255,.45)"/><circle cx="${w / 2}" cy="${h / 2}" r="26" fill="none" stroke="rgba(255,255,255,.45)"/><rect x="${pad}" y="${h * 0.22}" width="${(w - 2 * pad) * 0.157}" height="${h * 0.56}" fill="none" stroke="rgba(255,255,255,.45)"/><rect x="${w - pad - (w - 2 * pad) * 0.157}" y="${h * 0.22}" width="${(w - 2 * pad) * 0.157}" height="${h * 0.56}" fill="none" stroke="rgba(255,255,255,.45)"/>`;
    const dots = m.shotLog
      .map((s) => {
        const col = colOf(m.sides[s.side]),
          r = 3.5 + s.xg * 16;
        const goal = s.outcome === 'goal',
          on = s.outcome === 'saved';
        return `<circle cx="${X(s.x, s.side)}" cy="${Y(s.y, s.side)}" r="${r}" fill="${goal ? col : 'none'}" fill-opacity="${goal ? 0.95 : 0}" stroke="${goal ? '#fff' : col}" stroke-width="${goal ? 1.6 : on ? 2 : 1.2}" stroke-opacity="${goal || on ? 1 : 0.5}"><title>${s.m}' ${esc(W.short(P(s.pid)))} · ${s.type} · xG ${s.xg.toFixed(2)} · ${s.outcome}</title></circle>`;
      })
      .join('');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;margin-top:8px;background:#1f7a3f;border-radius:10px">${lines}${dots}</svg>`;
  };
  // ---------- Analyst view: the match in charts ----------
  // The tick (minute) a clock label such as 65' or 45+2' falls on: the charts run along the ticks the match was played in
  const tickOf = (m, label) => {
    let n = 0;
    for (const e of m.timeline) {
      if (!e.label) continue;
      if (e.label === label) return n;
      n++;
    }
    return n;
  };
  const halfTick = (m) => m.timeline.filter((e) => e.label && e.half === 1).length;
  const sideCol = (m, k) => (k === 1 && colOf(m.sides[0]) === colOf(m.sides[1]) ? '#e9a23b' : colOf(m.sides[k]));
  MV.matchBars = function (m) {
    const r = m.result(),
      [H, A] = m.sides,
      cH = sideCol(m, 0),
      cA = sideCol(m, 1);
    const bar = (l, a, b, fmt = (v) => v) => {
      const tot = a + b || 1;
      return `<div class="sbar"><div class="lbl"><b>${fmt(a)}</b><span>${l}</span><b>${fmt(b)}</b></div><div class="tr"><i style="width:${(a / tot) * 100}%;background:${cH};margin-left:auto"></i><i style="width:${(b / tot) * 100}%;background:${cA}"></i></div></div>`;
    };
    return `<div class="row b small" style="justify-content:space-between;margin-bottom:6px"><span>${C.crest(H.club, 18)} ${esc(H.club.name)}</span><span>${esc(A.club.name)} ${C.crest(A.club, 18)}</span></div>${bar('Goals', r.hg, r.ag)}${bar('xG', +r.xg[0], +r.xg[1], (v) => v.toFixed(2))}${bar('Shots', r.shots[0], r.shots[1])}${bar('On target', r.sot[0], r.sot[1])}${bar('Possession', r.poss[0], r.poss[1], (v) => v + '%')}`;
  };
  MV.xgTimeline = function (m) {
    const w = 340,
      h = 190,
      pl = 26,
      pr = 12,
      pt = 30,
      pb = 24;
    const N = Math.max(90, m.momentum.length),
      X = (i) => pl + (i / N) * (w - pl - pr);
    const shots = m.shotLog.slice().sort((a, b) => a.mi - b.mi);
    const max = Math.max(1, m.sides[0].xg, m.sides[1].xg) * 1.15,
      Y = (v) => h - pb - (v / max) * (h - pt - pb);
    const steps = (k) => {
      let cum = 0,
        d = `${X(0)},${Y(0)}`;
      for (const s of shots) {
        if (s.side !== k) continue;
        d += ` ${X(s.mi)},${Y(cum)}`;
        cum += s.xg;
        d += ` ${X(s.mi)},${Y(cum)}`;
      }
      return d + ` ${X(m.xgLine.length)},${Y(cum)}`;
    };
    const grid = [0.5, 1, 1.5, 2, 2.5, 3, 4]
      .filter((v) => v < max)
      .map(
        (v) =>
          `<line x1="${pl}" x2="${w - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="3" y="${Y(v) + 3}" font-size="9" fill="var(--ink3)">${v}</text>`,
      )
      .join('');
    const axis = [0, 15, 30, 45, 60, 75, 90]
      .map((min) => {
        const i = min === 0 ? 0 : min === 45 ? halfTick(m) : min > 45 ? tickOf(m, `${min}'`) + 1 : min;
        return `<text x="${X(i)}" y="${h - 8}" font-size="9" text-anchor="middle" fill="var(--ink3)">${min}'</text>`;
      })
      .join('');
    // goals, with the scorer, the minute and the score
    let lastX = -99,
      lift = 0;
    const goals = m.events
      .filter((e) => e.k === 'goal')
      .map((e) => {
        const mi = tickOf(m, e.min),
          cum = m.shotLog.filter((s) => s.side === e.side && s.mi <= mi).reduce((a, s) => a + s.xg, 0),
          x = X(mi),
          y = Y(cum);
        lift = x - lastX < 46 ? lift + 1 : 0;
        lastX = x;
        const txt = `${esc(W.short(P(e.pid)))} ${esc(e.min)}${e.score ? ' ' + e.score[0] + '–' + e.score[1] : ''}`,
          tw = txt.length * 4.4, // (the label's width, about, at this size)
          ly = Math.max(10, y - 12 - lift * 10),
          lx = Math.min(w - pr - tw, Math.max(4, x - tw / 2));
        return `<line x1="${x}" x2="${x}" y1="${y - 4}" y2="${ly + 2}" stroke="${sideCol(m, e.side)}" stroke-width="0.8"/><circle cx="${x}" cy="${y}" r="4" fill="#fff" stroke="${sideCol(m, e.side)}" stroke-width="2"/><text x="${lx}" y="${ly}" font-size="8" font-weight="700" fill="${sideCol(m, e.side)}">${txt}</text>`;
      })
      .join('');
    const reds = m.events
      .filter((e) => e.k === 'red')
      .map(
        (e) =>
          `<rect x="${X(tickOf(m, e.min)) - 3}" y="${pt - 22}" width="6" height="8" rx="1" fill="#d32f2f"><title>${esc(e.min)} ${esc(W.short(P(e.pid)))} sent off</title></rect>`,
      )
      .join('');
    const subs = m.events
      .filter((e) => e.k === 'sub')
      .map(
        (e) =>
          `<text x="${X(tickOf(m, e.min))}" y="${h - pb + 9}" font-size="8" text-anchor="middle" fill="${sideCol(m, e.side)}">▾<title>${esc(e.min)} ${esc(W.short(P(e.pid)))} on</title></text>`,
      )
      .join('');
    const [H, A] = m.sides;
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;margin-top:6px">${grid}<line x1="${X(halfTick(m))}" x2="${X(halfTick(m))}" y1="${pt - 14}" y2="${h - pb}" stroke="var(--ink3)" stroke-dasharray="3 3"/><text x="${X(halfTick(m)) + 3}" y="${pt - 6}" font-size="8" fill="var(--ink3)">HT</text><polyline points="${steps(0)}" fill="none" stroke="${sideCol(m, 0)}" stroke-width="2.4" stroke-linejoin="round"/><polyline points="${steps(1)}" fill="none" stroke="${sideCol(m, 1)}" stroke-width="2.4" stroke-linejoin="round"/>${goals}${reds}${axis}${subs}</svg>
      <div class="row tiny" style="gap:14px;justify-content:center"><span style="color:${sideCol(m, 0)}">■ ${esc(H.club.name)} ${H.xg.toFixed(2)} xG</span><span style="color:${sideCol(m, 1)}">■ ${esc(A.club.name)} ${A.xg.toFixed(2)} xG</span></div>`;
  };
  // how dangerous each side was, minute by minute (the engine's own momentum, smoothed): the home side above the line, the away side below
  MV.momentumChart = function (m) {
    const w = 340,
      h = 130,
      pl = 8,
      pr = 8,
      mid = h / 2;
    const M = m.momentum,
      N = Math.max(90, M.length),
      X = (i) => pl + (i / N) * (w - pl - pr);
    const sm = M.map((_, i) => {
      let s = 0,
        c = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(M.length - 1, i + 2); j++) {
        s += M[j];
        c++;
      }
      return s / c;
    });
    const half = (k) => {
      let d = `${X(0)},${mid}`;
      sm.forEach((v, i) => {
        const p = k === 0 ? Math.max(0, v) : Math.max(0, -v);
        d += ` ${X(i + 1)},${mid + (k === 0 ? -1 : 1) * p * (mid - 14)}`;
      });
      d += ` ${X(sm.length)},${mid}`;
      return `<polygon points="${d}" fill="${sideCol(m, k)}" fill-opacity="0.6" stroke="${sideCol(m, k)}" stroke-width="1"/>`;
    };
    const goals = m.events
      .filter((e) => e.k === 'goal')
      .map(
        (e) =>
          `<circle cx="${X(tickOf(m, e.min))}" cy="${e.side === 0 ? 8 : h - 8}" r="4.5" fill="#fff" stroke="${sideCol(m, e.side)}" stroke-width="2"><title>${esc(e.min)} ${esc(W.short(P(e.pid)))}</title></circle>`,
      )
      .join('');
    const reds = m.events
      .filter((e) => e.k === 'red')
      .map(
        (e) =>
          `<rect x="${X(tickOf(m, e.min)) - 2.5}" y="${e.side === 0 ? 2 : h - 12}" width="5" height="9" rx="1" fill="#d32f2f"/>`,
      )
      .join('');
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;margin-top:6px"><line x1="${pl}" x2="${w - pr}" y1="${mid}" y2="${mid}" stroke="var(--ink3)"/><line x1="${X(halfTick(m))}" x2="${X(halfTick(m))}" y1="0" y2="${h}" stroke="var(--ink3)" stroke-dasharray="3 3"/>${half(0)}${half(1)}${goals}${reds}</svg>`;
  };
  // who shot: each side's shooters by expected goals, and what they scored beside what they should have
  MV.shooters = function (m) {
    const side = (k) => {
      const o = {};
      m.shotLog
        .filter((s) => s.side === k)
        .forEach((s) => {
          const x = (o[s.pid] = o[s.pid] || { n: 0, xg: 0, g: 0, sot: 0 });
          x.n++;
          x.xg += s.xg;
          if (s.outcome === 'goal') x.g++;
          if (s.outcome === 'goal' || s.outcome === 'saved') x.sot++;
        });
      return Object.entries(o)
        .sort((a, b) => b[1].xg - a[1].xg)
        .slice(0, 5)
        .map(
          ([pid, x]) =>
            `<tr><td class="l ellip" style="max-width:110px">${esc(W.short(P(pid)))}</td><td>${x.n}</td><td>${x.sot}</td><td>${x.xg.toFixed(2)}</td><td style="color:${x.g > x.xg + 0.3 ? 'var(--good)' : x.g < x.xg - 0.3 ? 'var(--warn)' : 'inherit'}">${x.g}</td></tr>`,
        )
        .join('');
    };
    return [0, 1]
      .map(
        (k) =>
          `<div class="row b small" style="margin:8px 0 4px;color:${sideCol(m, k)}">${C.crest(m.sides[k].club, 16)} ${esc(m.sides[k].club.name)}</div><table class="t"><tr><th class="l">Player</th><th>Shots</th><th>On</th><th>xG</th><th>Goals</th></tr>${side(k) || '<tr><td class="l dim" colspan="5">No shots</td></tr>'}</table>`,
      )
      .join('');
  };
  MV.xgRace = function (m) {
    const w = 320,
      h = 120,
      pad = 22,
      L = m.xgLine,
      n = Math.max(90, L.length);
    const max = Math.max(1, ...L.map((x) => Math.max(x[0], x[1]))) * 1.1;
    const pt = (i, v) => `${pad + (i / n) * (w - pad - 8)},${h - pad - (v / max) * (h - pad - 10)}`;
    const line = (k) => {
      let d = `${pad},${h - pad}`;
      L.forEach((x, i) => (d += ` ${pt(i + 1, x[k])}`));
      return d;
    };
    const goals = m.shotLog
      .filter((s) => s.outcome === 'goal')
      .map((s) => {
        const v = (L[s.mi] || L[L.length - 1] || [0, 0])[s.side];
        const [x, y] = pt(s.mi + 1, v).split(',');
        return `<circle cx="${x}" cy="${y}" r="4" fill="#fff" stroke="${colOf(m.sides[s.side])}" stroke-width="2"/>`;
      })
      .join('');
    const [H, A] = m.sides;
    return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;margin-top:6px">${[0.5, 1, 1.5, 2, 2.5, 3]
      .filter((v) => v < max)
      .map(
        (v) =>
          `<line x1="${pad}" x2="${w - 8}" y1="${h - pad - (v / max) * (h - pad - 10)}" y2="${h - pad - (v / max) * (h - pad - 10)}" stroke="var(--line)"/><text x="4" y="${h - pad - (v / max) * (h - pad - 10) + 3}" font-size="9" fill="var(--ink3)">${v}</text>`,
      )
      .join(
        '',
      )}<polyline points="${line(0)}" fill="none" stroke="${colOf(H)}" stroke-width="2.5" stroke-linejoin="round"/><polyline points="${line(1)}" fill="none" stroke="${colOf(A)}" stroke-width="2.5" stroke-linejoin="round" ${colOf(H) === colOf(A) ? 'stroke-dasharray="5 3"' : ''}/>${goals}<text x="${pad}" y="${h - 6}" font-size="9" fill="var(--ink3)">0'</text><text x="${w - 30}" y="${h - 6}" font-size="9" fill="var(--ink3)">90'</text></svg>
      <div class="row tiny" style="gap:14px;justify-content:center"><span style="color:${colOf(H)}">■ ${esc(H.club.name)} ${H.xg.toFixed(2)}</span><span style="color:${colOf(A)}">■ ${esc(A.club.name)} ${A.xg.toFixed(2)}</span><span class="dim">○ goal</span></div>`;
  };
  const TYPE_NAME = {
    through: 'Through balls',
    cross: 'Crosses',
    cutback: 'Cutbacks',
    longshot: 'Long shots',
    counter: 'Counters',
    setpiece: 'Set pieces',
    penalty: 'Penalties',
  };
  MV.typeTable = function (m) {
    const [H, A] = m.sides;
    const agg = (side) => {
      const o = {};
      m.shotLog
        .filter((s) => s.side === side)
        .forEach((s) => {
          o[s.type] = o[s.type] || { n: 0, xg: 0, g: 0 };
          o[s.type].n++;
          o[s.type].xg += s.xg;
          if (s.outcome === 'goal') o[s.type].g++;
        });
      return o;
    };
    const a = agg(0),
      b = agg(1);
    const types = Object.keys(TYPE_NAME).filter((t) => a[t] || b[t]);
    return `<table class="t"><tr><th class="l">Type</th><th>${esc(H.club.name)}</th><th>xG</th><th>${esc(A.club.name)}</th><th>xG</th></tr>${types.map((t) => `<tr><td class="l">${TYPE_NAME[t]}</td><td>${a[t] ? `${a[t].n}${a[t].g ? ` (${a[t].g})` : ''}` : '–'}</td><td class="dim">${a[t] ? a[t].xg.toFixed(2) : '–'}</td><td>${b[t] ? `${b[t].n}${b[t].g ? ` (${b[t].g})` : ''}` : '–'}</td><td class="dim">${b[t] ? b[t].xg.toFixed(2) : '–'}</td></tr>`).join('')}</table>`;
  };
  MV.statTable = function (sd, compact) {
    // each player's share of the team's full passing total (the engine simulates only the passes that matter)
    const scale = MV.m && sd.passCount ? MV.m.passStats(sd.idx).total / sd.passCount : 1;
    const marks = MV.m ? MV.markers(MV.m) : () => '';
    const rows = Object.keys(sd.mins)
      .map((pid) => ({ p: P(pid), s: sd.ps[pid] || {}, r: sd.rating[pid], min: sd.mins[pid], st: sd.st[pid] }))
      .sort((a, b) => b.r - a.r);
    return `<div class="card"><div class="row b small" style="margin-bottom:6px">${C.crest(sd.club, 18)} ${esc(sd.club.name)}</div><table class="t"><tr><th class="l">Player</th><th>Min</th><th>Pas</th><th>KP</th><th>Sh</th><th>Tk</th><th>Int</th><th>En</th><th>Rt</th></tr>${rows.map((x) => `<tr><td class="l"><span class="ellip" style="display:inline-block;max-width:74px;vertical-align:bottom">${x.p ? C.pname(x.p, (MV.numOf(sd.club, x.p) ? MV.numOf(sd.club, x.p) + ' ' : '') + x.p.ln) : '?'}</span>${x.p ? marks(x.p.id) : ''}</td><td class="dim">${x.min}</td><td>${Math.round((x.s.pass || 0) * scale)}</td><td>${x.s.kp || 0}</td><td>${x.s.sh || 0}${x.s.sot ? `<span class="dim">/${x.s.sot}</span>` : ''}</td><td>${x.s.tk || 0}</td><td>${x.s.ic || 0}</td><td style="color:${x.st < 45 ? 'var(--bad)' : x.st < 65 ? 'var(--warn)' : 'var(--ink2)'}">${Math.round(x.st)}</td><td>${C.rating(x.r)}</td></tr>`).join('')}</table>${compact ? '' : '<div class="tiny dim" style="margin-top:6px">Pas passes · KP key passes · Sh shots/on target · Tk tackles · Int interceptions · En energy at the end</div>'}</div>`;
  };
  // Analyst insights — a better analyst says more (and more precisely)
  MV.insights = function (m) {
    const us = MV.us,
      me = m.sides[us],
      op = m.sides[1 - us],
      out = [];
    const a = FM.Staff.get('analyst'),
      n = 3 + Math.round(((a.vacant ? a.ability : (W.staffAttrs(a).dataAnalysis ?? a.ability)) - 6) / 2.5);
    // (a vacant post gives no insight: a caretaker is not an analyst)
    if (a.vacant)
      return [['alert', 'The Head of Analytics post is vacant: nobody is reading the data. Hire one in Staff.']];
    const gd = me.goals - op.goals,
      xgd = me.xg - op.xg;
    if (xgd > 0.8 && gd <= 0)
      out.push([
        'clover',
        `We created ${me.xg.toFixed(2)} xG to their ${op.xg.toFixed(2)} and didn't win — on another day that's a comfortable victory. Keep doing the same things.`,
      ]);
    else if (xgd < -0.8 && gd >= 0)
      out.push([
        'worried',
        `We rode our luck: they generated ${op.xg.toFixed(2)} xG to our ${me.xg.toFixed(2)}. The result flatters us.`,
      ]);
    else
      out.push([UI.ico('scales'), `On balance the result was fair — xG ${me.xg.toFixed(2)} vs ${op.xg.toFixed(2)}.`]);
    const typ = (side) => {
      const o = {};
      m.shotLog
        .filter((s) => s.side === side)
        .forEach((s) => {
          o[s.type] = (o[s.type] || 0) + s.xg;
        });
      return Object.entries(o).sort((x, y) => y[1] - x[1]);
    };
    const mt = typ(us)[0],
      ot = typ(1 - us)[0];
    if (mt)
      out.push([
        'target',
        `Most of our threat came from ${TYPE_NAME[mt[0]].toLowerCase()} (${mt[1].toFixed(2)} xG, ${Math.round((mt[1] / Math.max(0.01, me.xg)) * 100)}% of our total).`,
      ]);
    if (ot && ot[1] >= 0.4)
      out.push([
        'stop',
        `Their ${TYPE_NAME[ot[0]].toLowerCase()} hurt us (${ot[1].toFixed(2)} xG).${ot[0] === 'counter' ? ' A deeper line or less aggressive press would help.' : ot[0] === 'cross' ? ' We need to stop the crosses at source.' : ot[0] === 'longshot' ? ' Closing down shooters earlier would help.' : ''}`,
      ]);
    const half = (side, h2) =>
      m.shotLog.filter((s) => s.side === side && (h2 ? s.m > 45 : s.m <= 45)).reduce((t, s) => t + s.xg, 0);
    const h1 = half(us, false),
      h2 = half(us, true);
    if (Math.abs(h1 - h2) > 0.5)
      out.push([
        'stopwatch',
        `${h2 > h1 ? 'We were much better after the break' : 'We faded in the second half'}: ${h1.toFixed(2)} xG before half-time, ${h2.toFixed(2)} after.`,
      ]);
    if (m.changeAt != null && m.changeAt > 5 && m.changeAt < m.xgLine.length - 5) {
      const at = m.changeAt,
        L = m.xgLine,
        end = L[L.length - 1],
        mid = L[at - 1] || [0, 0];
      const rate = (v, mins) => (v / Math.max(1, mins)) * 90;
      const bF = rate(mid[us], at),
        aF = rate(end[us] - mid[us], L.length - at),
        bA = rate(mid[1 - us], at),
        aA = rate(end[1 - us] - mid[1 - us], L.length - at);
      out.push([
        'clipboard',
        `Your first tactical change came at ~${Math.min(90, at)}'. Before: ${bF.toFixed(1)} xG for / ${bA.toFixed(1)} against per 90. After: ${aF.toFixed(1)} / ${aA.toFixed(1)}. ${aF - aA > bF - bA ? 'It worked.' : "It didn't shift the balance."}`,
      ]);
    }
    const tired = Object.keys(me.mins)
      .filter((pid) => me.st[pid] < 38 && !me.off[pid])
      .sort((x, y) => me.st[x] - me.st[y])
      .map(P)
      .filter(Boolean);
    if (tired.length)
      out.push([
        'battery',
        `${tired
          .slice(0, 3)
          .map((p) => `${W.short(p)} (${Math.round(me.st[p.id])}%)`)
          .join(
            ', ',
          )}${tired.length > 3 ? ` and ${tired.length - 3} more` : ''} finished on empty. Earlier substitutions would have kept our shape.`,
      ]);
    const tk = (sd) => U.sum(Object.values(sd.ps), (x) => x.tk || 0);
    out.push([
      'magnet',
      `We won possession back ${tk(me)} times to their ${tk(op)}${me.tactic.press === 'High Press' ? ' — the high press is doing its job' : ''}.`,
    ]);
    const creators = Object.entries(me.ps).sort((x, y) => (y[1].kp || 0) - (x[1].kp || 0))[0];
    if (creators && creators[1].kp >= 2)
      out.push([UI.ico('key'), `${W.short(P(creators[0]))} was our chief creator with ${creators[1].kp} key passes.`]);
    const zone = (grid) => {
      let fin = 0,
        tot = 0;
      grid.forEach((v, i) => {
        tot += v;
        if (i % 12 >= 8) fin += v;
      });
      return tot ? Math.round((fin / tot) * 100) : 0;
    };
    out.push([
      'map',
      `${zone(me.heat)}% of our touches came in the final third${zone(me.heat) < 25 ? ' — we struggled to get into dangerous areas' : zone(me.heat) > 38 ? ' — we pinned them back' : ''}.`,
    ]);
    {
      const mp = m.passStats(us).total,
        op2 = m.passStats(1 - us).total;
      out.push([
        'repeat',
        `Passes: ${mp} vs ${op2}. ${mp > op2 * 1.3 ? 'We dominated the ball.' : op2 > mp * 1.3 ? 'They had far more of it.' : 'An even contest for control.'}`,
      ]);
    }
    if (a.vacant)
      out.unshift([
        UI.ico('chair'),
        "No Head of Analytics — this is the caretaker's best effort. Hire one for deeper analysis.",
      ]);
    return out.slice(0, n + (a.vacant ? 1 : 0));
  };
  // ---------- Sim to half-time ----------
  MV._origStart = MV.start;
  MV.start = function (fx, instant) {
    MV._origStart(fx, instant);
  };
  const origHT = FM.Prompts.halftime;
  FM.Prompts.halftime = (m) => {
    document.getElementById('mHT')?.remove();
    return origHT(m);
  };
  // Skip: to half-time or to full time, from one button
  UI.acts.mSkip = () => {
    const st = MV.st,
      m = MV.m;
    st.paused = true;
    UI.sheet(
      `<div class="col" style="gap:8px">${m.htAhead ? '<button class="btn block" data-act="mSkipDo" data-a="mSimHT">Skip to half-time</button>' : ''}<button class="btn block" data-act="mSkipDo" data-a="mSim">Skip to full time</button><button class="btn block" data-act="mSkipDo" data-a="">Keep watching</button></div>`,
      { title: 'Skip ahead', onClose: () => (MV.st.paused = false) },
    );
  };
  UI.acts.mSkipDo = (d) => {
    MV.st.paused = false;
    UI.closeSheet();
    if (d.a) UI.acts[d.a]();
  };
  UI.acts.mSimHT = () => {
    const st = MV.st,
      m = MV.m;
    if (!m.htAhead) return UI.toast('Already past half-time — use End to sim the rest');
    const goalsBefore = m.events.filter((e) => e.k === 'goal').length;
    st.actions = [];
    st.act = null;
    st.pendingEv = [];
    st.hold = 0;
    st.checkPrompt = false;
    let out;
    while (!m.finished && m.htAhead) {
      out = m.step();
      if (out && out.ev === 'HT') break;
    }
    // Summarise what happened while skipping
    m.events
      .filter((e) => e.k === 'goal')
      .slice(goalsBefore)
      .forEach((e) => MV.ticker(`${e.min} ${W.short(P(e.pid))} (${m.sides[e.side].club.name})`));
    st.ball = { x: 0.5, y: 0.5, side: 1, slot: m.kickoffSlot(m.sides[1]), h: 0 };
    MV.initDots();
    MV.updateHUD();
    document.getElementById('mClock').textContent = 'HALF-TIME';
    document.getElementById('mHT')?.remove();
    MV.banner(
      'HALF-TIME',
      `${m.sides[0].club.name} ${m.sides[0].goals}–${m.sides[1].goals} ${m.sides[1].club.name}. Time for the team talk.`,
    );
    MV.showPrompt(FM.Prompts.halftime(m));
  };

  // Remember when the user first changed tactics (for the insights "before/after")
  const mark = () => {
    if (MV.m && MV.m.changeAt == null) MV.m.changeAt = MV.m.momentum.length;
  };
  const o1 = UI.acts.mOpt,
    o2 = UI.acts.mTac,
    o3 = UI.acts.mSubIn;
  UI.acts.mOpt = (d) => {
    mark();
    o1(d);
  };
  UI.acts.mTac = (d) => {
    mark();
    o2(d);
  };
  UI.acts.mSubIn = (d) => {
    mark();
    o3(d);
  };
})();

// ======================= International football =======================
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W,
    UI = FM.UI,
    C = UI.C;
  const esc = U.esc,
    S = () => FM.S;
  const T = (id) => FM.S.nteams[id];
  const TNAME = FM.Intl.TNAME; // (the tournaments' names, as a world definition may have renamed them)
  const resultRow = (g, focus) => {
    const h = T(g.h),
      a = T(g.a),
      bold = (id) => (focus && id === focus ? 'font-weight:800' : '');
    return `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="grow ellip tap" style="text-align:right;${bold(g.h)}" data-act="nation" data-id="${g.h}">${esc(h.name)} ${C.flag(h.code)}</span><b style="min-width:48px;text-align:center">${g.hg}–${g.ag}</b><span class="grow ellip tap" style="${bold(g.a)}" data-act="nation" data-id="${g.a}">${C.flag(a.code)} ${esc(a.name)}</span></div><div class="tiny dim center" style="margin-top:-2px">${esc(g.label)}${g.pens ? ` · pens ${g.pens[0]}–${g.pens[1]}` : ''}</div>`;
  };
  UI.intlView = function () {
    const s = S(),
      uc = W.userClub();
    const nextBreak = FM.Season.nextWhere((d) => d.type === 'intl');
    const nt = FM.Intl.nextTournament();
    // (out of work there is no squad of your own: only the national-team side of the screen)
    const own = uc ? W.squad(uc.id) : [];
    const mine = own.filter((p) => p.intl && p.intl.caps).sort((a, b) => b.intl.caps - a.intl.caps);
    const called = new Set(own.filter((p) => FM.Intl.squad(FM.Intl.nationOf(p)).includes(p)).map((p) => p.id));
    const ranked = FM.Intl.ranked();
    const history = s.archive.flatMap((e) => (e.intl || []).map((x) => ({ ...x, label: e.label }))).reverse();
    return `<div class="card"><div class="row"><span style="font-size:26px">${UI.ico('globe')}</span><div class="grow"><div class="h3">International football</div><div class="tiny dim">${nextBreak ? `Next international break: ${nextBreak.text}` : 'No more breaks this season'} · ${nt ? `${nt.kind === 'world' ? 'World Championship' : nt.kind === 'confed' ? 'Continental Champions Trophy' : 'Continental championships'} in summer ${nt.year} · ${esc(FM.Intl.hostsText())}` : ''}</div></div></div></div>
      <div class="sec"><div class="h3">Your internationals</div><span class="dim small">${called.size} in current squads</span></div>
      <div class="card flat list" style="padding:4px 12px">${
        mine.length
          ? mine
              .slice(0, 12)
              .map(
                (p) =>
                  `<div class="prow tap" data-act="player" data-id="${p.id}">${C.pos(p)}<div class="grow"><div class="b ellip">${C.flags(p)} ${esc(W.name(p))} ${called.has(p.id) ? '<span class="pill acc">In squad</span>' : ''}</div><div class="tiny dim">${esc(D.NATIONS[p.nat].name)} · since ${p.intl.first}</div></div><b>${p.intl.caps}</b><span class="dim tiny" style="margin-left:4px">caps · ${p.pos === 'GK' ? `${p.intl.cs ?? '—'} cs` : `${p.intl.goals} gls`}</span></div>`,
              )
              .join('')
          : '<div class="empty">None of your players have been capped yet.</div>'
      }</div>
      <details class="card flat cupfold" data-cup="wrank" ${(UI._cupsOpen || {}).wrank ? 'open' : ''} style="padding:6px 10px"><summary><div class="row" style="flex-wrap:wrap"><div class="h3 grow" style="flex:none">World ranking</div><span class="dim small">${U.plural(ranked.length, 'nation')} · coefficient · youth rating</span></div></summary>
      <select data-input="intlRegion" style="margin:8px 0" aria-label="Part of the world"><option value="all">The whole world</option>${FM.Guide.CONTINENTS.map(([k, n]) => `<option value="${k}" ${UI._intlReg === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <table class="t">${ranked
        .map((t, i) => [t, i])
        .filter(([t]) => !UI._intlReg || UI._intlReg === 'all' || FM.Guide.continentOf(t.code) === UI._intlReg)
        .map(
          ([t, i]) =>
            `<tr class="tap" data-act="nation" data-id="${t.id}"><td>${i + 1}</td><td class="l"><div class="row" style="gap:6px"><span>${C.flag(t.code)}</span><span class="ellip" style="max-width:120px">${esc(t.name)}</span>${
              Object.keys(t.titles).length
                ? `<span class="tiny">${UI.ico('trophy').repeat(
                    Math.min(
                      3,
                      Object.values(t.titles).reduce((a, b) => a + b, 0),
                    ),
                  )}</span>`
                : ''
            }</div></td><td class="b">${t.coef.toFixed(1)}</td><td class="tiny" title="Youth rating">${UI.youthBadge(t.code)}</td><td class="l">${C.form((t.form || []).slice(-4))}</td></tr>`,
        )
        .join('')}</table></details>
      <div class="sec"><div class="h3">Recent results</div></div>
      <div class="card flat" style="padding:2px 12px">${
        s.intlLog
          .slice(0, 14)
          .map((g) => resultRow(g))
          .join('') || '<div class="empty">No internationals played yet.</div>'
      }</div>
      <div class="sec"><div class="h3">Tournament history</div></div>
      <div class="card flat" style="padding:4px 12px">${history.length ? history.map((x) => `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line)"><span class="dim" style="width:48px">${x.year + 1}</span><div class="grow"><div class="b">${esc(x.name)}</div><div class="tiny dim">Final ${esc(x.final)} v ${esc(T(x.runnerUp).name)}${x.topScorer ? ` · top scorer ${esc(x.topScorer.name)} (${x.topScorer.goals})` : ''}</div></div><b>${C.flag(T(x.winner).code)} ${esc(T(x.winner).name)}</b></div>`).join('') : '<div class="empty">The first tournament is played at the end of this season.</div>'}</div>`;
  };
  // The world ranking's part-of-the-world filter
  UI.acts.intlRegion = (d, el) => {
    UI._intlReg = el.value;
    UI.render();
  };
  // ---------- A nation's profile, laid out like a club's ----------
  // Overview (manager, form, the next match, the group, honours), Squad (the best XI on the pitch and the squad), History (honours and
  // tournaments) and Head-to-head (against the nation you manage).
  const NAT_TABS = [
    ['overview', 'Overview'],
    ['squad', 'Squad'],
    ['history', 'History'],
    ['h2h', 'Head-to-head'],
  ];
  // The match a nation plays next and where it stands in its group: from its qualifying group or Nations League group
  const nextMatch = (t) => {
    const s = S(),
      I = FM.Intl;
    const q = s.quals && s.quals.groups.find((x) => x.teams.includes(t.id));
    const nl = !q && I.nlGroupOf ? I.nlGroupOf(t.id) : null;
    const g = q || (nl && nl.g);
    if (!g || !g.table[t.id]) return null;
    const played = g.table[t.id].p,
      // (the next round it plays in: a group of three has a free round)
      fx = g.rounds
        .slice(played)
        .map((rd) => (rd || []).find((f) => f.h === t.id || f.a === t.id))
        .find(Boolean),
      pos = W.sortedTable({ table: g.table }).findIndex((r) => r.id === t.id) + 1,
      label = q ? `${I.TNAME[g.tn] || 'Qualifying'} qualifier` : 'Nations League';
    return { fx, pos, size: g.teams.length, row: g.table[t.id], label, group: g.name };
  };
  UI.nationSheet = function (id) {
    const s = S(),
      t = T(id);
    if (!t) return;
    const I = FM.Intl,
      tab = UI._natTab || 'overview',
      mine = s.user.nation && T(s.user.nation),
      isMine = !!mine && mine.id === t.id;
    const rank = I.ranked().indexOf(t) + 1;
    const hero = `<div class="hero" style="--c1:${U.heroShade(t.colors[0] === '#FFFFFF' ? t.colors[1] : t.colors[0])};--c2:#111"><div class="row"><div style="font-size:46px">${C.flag(t.code)}</div><div class="grow"><div class="h1">${esc(t.name)}</div><div class="small" style="opacity:.9">World ranking #${rank} · Coefficient ${t.coef.toFixed(1)} · ${esc(D.NATIONS[t.code].style)}</div></div>${UI.followBtn('nation', t.id, true)}</div>
        ${(t.form || []).length ? `<div class="row small" style="margin-top:10px;gap:10px;flex-wrap:wrap"><span>Form</span>${C.form(t.form.slice(-5))}</div>` : ''}</div>`;
    const chips = `<div class="chips" style="margin:8px 0;flex-wrap:wrap">${NAT_TABS.map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-act="natTab" data-k="${k}">${l}</button>`).join('')}</div>`;
    const natName = (x) => `${C.flag(x.code)} ${esc(x.name)}`;
    let body = '';
    if (tab === 'overview') {
      const m = t.mgr,
        mgrLine = isMine
          ? 'You'
          : m
            ? `<span class="tap" data-act="natManager" data-code="${t.code}" style="text-decoration:underline dotted">${esc(m.fn)} ${esc(m.ln)}</span>${m.nat !== t.code ? ` (${C.flag(m.nat)})` : ''} · ability ${U.staffText(m.ability)} · since ${m.since}`
            : t.vacantSince != null
              ? 'Vacant: the federation is looking for a manager'
              : '—';
      const nm = nextMatch(t),
        opp = nm && nm.fx ? T(nm.fx.h === t.id ? nm.fx.a : nm.fx.h) : null;
      const games = s.intlLog.filter((g) => g.h === t.id || g.a === t.id).slice(0, 8);
      body = `<div class="card"><div class="h3">Overview</div>
          <div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="dim" style="width:92px">Manager</span><div class="grow">${mgrLine}</div></div>
          <div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="dim" style="width:92px">Next match</span><div class="grow">${opp ? `${nm.fx.h === t.id ? 'Home' : 'Away'} to ${natName(opp)} <span class="dim">· ${esc(nm.label)}</span>` : 'Nothing scheduled'}</div></div>
          ${nm ? `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="dim" style="width:92px">Group</span><div class="grow">${U.ordinal(nm.pos)} of ${nm.size} in Group ${esc(nm.group.trim())} · ${nm.row.p} played, ${U.plural(nm.row.pts, 'point')} <span class="dim">· ${esc(nm.label)}</span></div></div>` : ''}
          ${
            Object.keys(t.titles).length
              ? `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="dim" style="width:92px">Honours</span><div class="grow">${Object.entries(
                  t.titles,
                )
                  .map(([k, n]) => `${esc(TNAME[k] || k)} ×${n}`)
                  .join(' · ')}</div></div>`
              : ''
          }
          ${isMine ? `<div class="actions" style="margin-top:10px"><button class="btn sm pri" data-act="ntSquad" data-tab="lineup">Squad & tactics</button></div>` : ''}
          ${UI.youthLine(t.code)}</div>
        ${
          D.archetypeText && D.archetypeText(t.code).length
            ? `<div class="card"><div class="h3">Known for</div>${D.archetypeText(t.code)
                .map(
                  (a) =>
                    `<div class="small" style="margin-top:6px;line-height:1.5"><b>${esc(a.label)}</b> · <span class="dim">${esc(a.desc)}</span></div>`,
                )
                .join('')}</div>`
            : ''
        }
        <div class="card"><div class="h3">Recent results</div>${games.map((g) => resultRow(g, t.id)).join('') || '<div class="small dim">No matches yet.</div>'}</div>`;
    } else if (tab === 'squad') {
      const squad = I.squad(t.code),
        { xi } = W.pickXI(t.id, t.tactic),
        slots = D.FORMATIONS[t.tactic.formation];
      const dots = slots
        .map((sl, i) => {
          const p = xi[i];
          return `<div class="slot-dot" style="left:${U.clamp(sl.y * 100, 11, 89)}%;top:${sl.t === 'GK' ? 90 : Math.min(74, 13 + (1 - (sl.x - 0.04) / 0.76) * 70)}%" ${p ? `data-act="player" data-id="${p.id}"` : ''}><div class="d" style="background:${t.colors[0]};color:${U.ink(t.colors[0])}">${p ? FM.Intl.stars(W.slotOverall(p, sl.t, sl, t.tactic.roles[i]), sl.t) : '—'}</div><div class="n">${p ? esc(p.ln) : 'Empty'}</div><div class="r">${D.slotLabel(sl)}</div></div>`;
        })
        .join('');
      const caps = squad.slice().sort((x, y) => ((y.intl && y.intl.caps) || 0) - ((x.intl && x.intl.caps) || 0))[0],
        goals = squad.slice().sort((x, y) => ((y.intl && y.intl.goals) || 0) - ((x.intl && x.intl.goals) || 0))[0];
      body = `<div class="card"><div class="h3">Best XI <span class="dim small">${esc(t.tactic.formation)} · average ${C.starText(U.avg(xi.filter(Boolean), (p) => p.ca))}</span></div><div class="tpitch noswipe" style="margin-top:8px">${dots}</div>
          <div class="tiny dim" style="margin-top:6px">${isMine ? 'Your lineup. Change it in Squad & tactics.' : 'The side the manager would pick today.'} Tap a player to open him.</div></div>
        <div class="card"><div class="h3">Squad</div><div class="tiny dim" style="margin-bottom:6px">The best ${squad.length} available ${esc(D.NATIONS[t.code].name)} players${caps && caps.intl && caps.intl.caps ? ` · most caps ${esc(W.short(caps))} (${caps.intl.caps})` : ''}${goals && goals.intl && goals.intl.goals ? ` · top scorer ${esc(W.short(goals))} (${goals.intl.goals})` : ''}</div>${squad
          .map(
            (p) =>
              `<div class="prow tap" data-act="player" data-id="${p.id}">${C.pos(p)}<div class="grow"><div class="b ellip">${esc(W.name(p))}${W.ownPlayer(p) ? ' <span class="pill acc">Yours</span>' : ''}</div><div class="tiny dim ellip">${p.clubId ? esc(s.clubs[p.clubId].name) : 'Free agent'} · ${W.age(p)} · ${p.intl ? p.intl.caps : 0} caps</div></div>${C.playerStars(p)}</div>`,
          )
          .join('')}</div>`;
    } else if (tab === 'history') {
      const rows = s.archive.flatMap((e) => (e.intl || []).map((x) => ({ ...x, label: e.label }))).reverse();
      const won = rows.filter((x) => x.winner === t.id),
        lost = rows.filter((x) => x.runnerUp === t.id);
      const spells = (s.user.ntHistory || []).filter((x) => x.nation === t.id);
      body = `<div class="card"><div class="h3">Honours</div>${
        Object.keys(t.titles).length
          ? Object.entries(t.titles)
              .map(
                ([k, n]) =>
                  `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="grow">${esc(TNAME[k] || k)}</span><b>×${n}</b></div>`,
              )
              .join('')
          : '<div class="small dim">No titles yet.</div>'
      }<div class="tiny dim" style="margin-top:6px">${won.length ? `Won ${U.plural(won.length, 'tournament')} in this save` : 'No tournament won in this save yet'}${lost.length ? ` · runners-up ${lost.length}×` : ''}</div></div>
        <div class="card"><div class="h3">Tournaments</div>${
          rows.length
            ? rows
                .slice(0, 12)
                .map((x) => {
                  const w = x.winner === t.id ? 'Winners' : x.runnerUp === t.id ? 'Runners-up' : '';
                  return `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="dim" style="width:48px">${x.year + 1}</span><div class="grow"><div class="b">${esc(x.name)}</div><div class="tiny dim">${esc(T(x.winner).name)} won${w && x.winner !== t.id ? ' · ' + esc(t.name) + ' ' + w.toLowerCase() : ''}</div></div>${w ? `<span class="pill ${w === 'Winners' ? 'acc' : ''}">${w}</span>` : ''}</div>`;
                })
                .join('')
            : '<div class="small dim">The first tournament is played at the end of this season.</div>'
        }</div>
        ${
          spells.length
            ? `<div class="card"><div class="h3">Your spells</div>${spells.map((x) => `<div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="grow">${x.from}${x.to ? ' to ' + x.to : ' to now'}</span><span class="dim">${x.how ? esc(x.how) : x.to ? '' : 'in charge'}</span></div>`).join('')}</div>`
            : ''
        }`;
    } else {
      // Head-to-head: against the nation you manage (the games kept in the international log)
      if (!mine)
        body =
          '<div class="card"><div class="small dim">Take a national team job to see how this nation has done against yours.</div></div>';
      else if (isMine) body = '<div class="card"><div class="small dim">This is your nation.</div></div>';
      else {
        const gs = s.intlLog.filter((g) => (g.h === t.id && g.a === mine.id) || (g.h === mine.id && g.a === t.id));
        const tally = gs.reduce(
          (n, g) => {
            const mineHome = g.h === mine.id,
              gf = mineHome ? g.hg : g.ag,
              ga = mineHome ? g.ag : g.hg;
            g.winner == null ? n.d++ : g.winner === mine.id ? n.w++ : n.l++;
            n.gf += gf;
            n.ga += ga;
            return n;
          },
          { w: 0, d: 0, l: 0, gf: 0, ga: 0 },
        );
        const rank2 = I.ranked().indexOf(mine) + 1;
        body = `<div class="card"><div class="row"><div class="h3 grow">${natName(mine)} against ${natName(t)}</div></div>
          <div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="dim" style="width:92px">World ranking</span><div class="grow">#${rank2} against #${rank}</div></div>
          <div class="row small" style="padding:7px 0;border-top:1px solid var(--line)"><span class="dim" style="width:92px">Record</span><div class="grow">${gs.length ? `<b>${tally.w}W ${tally.d}D ${tally.l}L</b> · goals ${tally.gf}–${tally.ga}` : 'No games between you in the log'}</div></div>
          <div class="tiny dim" style="margin-top:4px">From the international log (the last 120 games of the world).</div></div>
          ${
            gs.length
              ? `<div class="card"><div class="h3">Meetings</div>${gs
                  .slice(0, 8)
                  .map((g) => resultRow(g, mine.id))
                  .join('')}</div>`
              : ''
          }`;
      }
    }
    const html = `${hero}${chips}${body}`;
    if (document.querySelector('.sheet-wrap .nat-sheet')) UI.refreshSheet(`<div class="nat-sheet">${html}</div>`);
    else UI.sheet(`<div class="nat-sheet">${html}</div>`, { title: t.name });
  };
  UI.acts.nation = (d) => {
    UI._natId = d.id;
    UI._natTab = 'overview';
    UI.nationSheet(d.id);
  };
  UI.acts.natTab = (d) => {
    UI._natTab = d.k;
    UI.nationSheet(UI._natId);
  };
  // a player of your own B team or youth sides is yours already: there is no offer to buy him
  // (offerLoan and offerClubs are the other way round: your own player, offered out)
  const buyOffer = UI.acts.offer;
  UI.acts.offer = (d, ...rest) => {
    const p = d && FM.S.players[d.id];
    if (p && W.ownPlayer(p)) return UI.toast(`${W.name(p)} is already your player.`, 2500);
    return buyOffer(d, ...rest);
  };
})();
