// Matchday leadership and set pieces: captain choice, penalty / free-kick / corner takers,
// the pre-match team talk, and the weekly matchday digest in the feed.
// Pure game logic (no DOM) so the headless season harness can load it.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W;
  const Md = (FM.Matchday = {});
  const P = (id) => FM.S.players[id];

  // ---------- Captain ----------
  // Who should wear the armband: leadership first, then experience and standing in the squad
  Md.captainScore = (p) =>
    p.hid.lead +
    (W.hasTrait(p, 'Leader') ? 3 : 0) +
    U.clamp(W.age(p) - 21, 0, 8) * 0.25 +
    Math.min(3, ((W.spell(p) && W.spell(p).apps) || 0) / 40) +
    p.ca / 40;
  Md.leadWord = (p) =>
    p.hid.lead >= 16 ? 'Inspirational' : p.hid.lead >= 13 ? 'Strong leader' : p.hid.lead >= 9 ? 'Steady' : 'Quiet';
  // A club's captain: the manager's pick while he's at the club, otherwise the natural choice. At your club the
  // squad's choice sticks (tactic.captAuto) until he leaves or you let the squad choose again, so the armband
  // doesn't drift from week to week as form and ability change.
  Md.captainOf = function (clubId) {
    const T = W.isUser(clubId) ? FM.S.user.tactic : null;
    const at = (id) => {
      const p = id && P(id);
      return p && p.clubId === clubId && !p.retired ? p : null;
    };
    const mine = T && (at(T.capt) || at(T.captAuto));
    if (mine) return mine;
    // (a player on loan from another club does not wear the armband by default: he has no say in a club he will leave)
    const own = W.squad(clubId).filter((p) => !(p.loan && !p.loan.military)),
      sq = (own.length >= 11 ? own : W.squad(clubId)).sort((a, b) => b.ca - a.ca).slice(0, 16);
    const natural = sq.sort((a, b) => Md.captainScore(b) - Md.captainScore(a))[0] || null;
    if (T) T.captAuto = natural && natural.id;
    return natural;
  };
  // The armband on the pitch: the club captain if he plays, otherwise the best leader on the field
  Md.armband = function (sd, onPitch) {
    const nc = sd.club.sim === 'nation' && sd.club.capt && P(sd.club.capt); // a national manager's pick
    const club = sd.club.sim === 'nation' ? nc || null : Md.captainOf(sd.club.id);
    const on = onPitch.map((o) => o.p);
    if (club && on.includes(club)) return club;
    return on.slice().sort((a, b) => Md.captainScore(b) - Md.captainScore(a))[0] || null;
  };
  // Team boost from the man wearing the armband: about ±1–3%
  Md.capBoost = (p) => (p ? 1 + (p.hid.lead - 10) * 0.002 + (W.hasTrait(p, 'Leader') ? 0.01 : 0) : 1);
  // How much a defeat stings the dressing room with this captain (1 = full, 0.5 = halved)
  Md.calm = (p) => (!p ? 1 : W.hasTrait(p, 'Leader') ? 0.5 : p.hid.lead >= 14 ? 0.75 : 1);

  // Appoint the user's captain. Returns a short message for a toast.
  Md.setCaptain = function (pid) {
    const S = FM.S,
      T = S.user.tactic,
      club = W.userClub();
    const old = Md.captainOf(club.id),
      p = P(pid);
    if (!p || old === p) {
      T.capt = pid;
      return `${W.short(p)} keeps the armband`;
    }
    T.capt = pid;
    p.morale = Math.min(100, p.morale + 8);
    let msg = `${W.name(p)} is your new captain`;
    // An explicit captain who loses the armband takes it personally; an automatic one less so
    if (old && old.clubId === club.id) {
      const hurt =
        (T.captSet ? 10 : 5) *
        (W.hasTrait(old, 'Loyal') || old.hid.prof >= 15 ? 0.5 : 1) *
        (old.hid.temp <= 6 ? 1.4 : 1);
      old.morale = Math.max(0, old.morale - Math.round(hurt));
      msg += ` — ${W.short(old)} ${hurt >= 8 ? 'is unhappy to lose it' : 'accepts the decision'}`;
    }
    // Changing captain again within a few weeks unsettles everyone
    if (T.captSet && T.captDay != null && T.captYear === S.year && S.day - T.captDay < 6) {
      W.squad(club.id).forEach((q) => {
        if (q !== p) q.morale = Math.max(0, q.morale - 2);
      });
      msg += '. Another change so soon unsettles the squad';
    }
    T.captSet = true;
    T.captDay = S.day;
    T.captYear = S.year;
    FM.News.add({
      type: 'dressing',
      title: `${W.name(p)} named club captain`,
      body: `${Md.leadWord(p)}${W.hasTrait(p, 'Leader') ? ', a natural leader' : ''}. ${old && old.clubId === club.id ? `He takes the armband from ${W.name(old)}.` : ''}`.trim(),
      pid: p.id,
      clubId: club.id,
      quiet: true,
    });
    return msg;
  };

  // ---------- Set-piece takers ----------
  Md.SP = {
    pen: {
      label: 'Penalties',
      icon: 'target',
      score: (A) => (A.finishing * 1.2 + A.composure * 1.3 + A.technique * 0.5) / 3,
    },
    fk: {
      label: 'Free kicks',
      icon: 'curve',
      score: (A) => (A.technique * 1.3 + A.finishing * 0.8 + A.vision * 0.4 + A.composure * 0.5) / 3,
    },
    cor: { label: 'Corners', icon: 'flag', score: (A) => (A.passing * 1.1 + A.technique + A.vision * 0.9) / 3 },
  };
  Md.spScore = (p, k) => Md.SP[k].score(p.attrs) + (W.hasTrait(p, 'Set-Piece Expert') ? 3 : 0);
  // Defenders rarely take penalties or free kicks, however good their numbers: a small handicap by position
  const TAKER_BIAS = { pen: { CB: 3, FB: 1.8, WB: 1.8, DM: 1 }, fk: { CB: 1.5, FB: 0.8, WB: 0.8 } };
  const takerScore = (p, k) => Md.spScore(p, k) - ((TAKER_BIAS[k] || {})[p.pos] || 0);
  Md.bestTaker = (players, k) =>
    players.filter((p) => p.pos !== 'GK').sort((a, b) => takerScore(b, k) - takerScore(a, k))[0] || null;
  // The user's chosen taker (if picked), else the best candidate in the XI
  Md.takerFor = function (clubId, k, xi) {
    const T = W.isUser(clubId) ? FM.S.user.tactic : null;
    const id = T && T.sp && T.sp[k];
    const chosen = id && xi.find((p) => p && p.id === id);
    return { p: chosen || Md.bestTaker(xi.filter(Boolean), k), chosen: !!chosen, set: !!id };
  };
  // In the engine: the side's taker if he is on the pitch, else the best one left out there
  Md.taker = function (sd, k, on) {
    const id = sd.tactic.sp && sd.tactic.sp[k];
    const c = id && on.find((o) => o.p.id === id);
    if (c) return c;
    const best = Md.bestTaker(
      on.map((o) => o.p),
      k,
    );
    return best ? on.find((o) => o.p === best) : null;
  };

  // ---------- Pre-match team talk ----------
  Md.TALKS = {
    calm: { label: 'Keep it calm', desc: 'No pressure. Safe with nervous players' },
    focus: { label: 'Stay focused', desc: 'No complacency. Best when we are favourites' },
    free: { label: 'Go and enjoy it', desc: 'Nothing to lose. Best as underdogs' },
    fire: { label: 'Fire them up', desc: 'For derbies and big nights. Hot-heads may overdo it' },
    pressure: { label: 'Demand a win', desc: 'Pros respond to it; nervous players can freeze. Best as favourites' },
    tactics: {
      label: 'Talk tactics',
      desc: 'Calm, clear instructions. A small, reliable lift that grows with familiarity',
    },
  };
  // The warm-up: how the side starts and how its legs last
  Md.WARMUPS = {
    standard: { label: 'Standard', desc: 'The usual routine' },
    intense: { label: 'Intense', desc: 'Sharp from the first whistle, but legs tire sooner' },
    light: { label: 'Light', desc: 'Fresher legs late on, a slower start' },
    setpieces: { label: 'Set pieces', desc: 'Rehearse corners and free kicks: better set-piece chances' },
  };
  Md.applyWarmup = function (m, kind) {
    const sd = m.sides.find((s) => s.user);
    if (sd && Md.WARMUPS[kind]) sd.warm = kind;
  };
  // ---------- Opposition report and match instructions ----------
  // The report reads the opponent's real system and XI; each instruction answers one thing in it and changes the engine's chance
  // table the same way (Md.insWeights / Md.insXg, called from FM.Match.chance), so advice and result agree. A right answer pays,
  // a wrong one costs (a counter plan against a side that sits deep gets no space, patience against a press loses the ball).
  const DANGER_T = { ST: 1, W: 0.9, AM: 0.85, WM: 0.6, CM: 0.4 };
  Md.dangerMan = function (xi) {
    return (
      xi
        .filter((p) => p && p.pos !== 'GK')
        .sort((a, b) => b.ca * (DANGER_T[b.pos] ?? 0.3) - a.ca * (DANGER_T[a.pos] ?? 0.3))[0] || null
    );
  };
  // The weaker flank of a side's back line (full-backs, wing-backs, wide midfielders): { side, gap } in rating points
  Md.flankBias = function (xi, slots) {
    const q = { left: [], right: [] };
    slots.forEach((s, i) => {
      const p = xi[i];
      if (!p || !['FB', 'WB', 'WM'].includes(s.t)) return;
      if (s.y < 0.35) q.left.push(p.ca);
      else if (s.y > 0.65) q.right.push(p.ca);
    });
    if (!q.left.length || !q.right.length) return { side: null, gap: 0 };
    const l = U.avg(q.left, (v) => v),
      r = U.avg(q.right, (v) => v);
    return { side: l < r ? 'left' : 'right', gap: Math.round(Math.abs(l - r) * 10) / 10 };
  };
  Md.INS = {
    counter: {
      label: 'Hit them on the break',
      short: 'Counter',
      desc: 'Quick, direct runs into the space a high line leaves. Against a side that sits deep there is no space',
      w: (w, sd, od) => {
        const hi = od.tactic.press === 'High Press';
        w.counter += hi ? 0.14 : 0.03;
        w.cutback -= hi ? 0.03 : 0.06;
      },
      fit: (r) =>
        r.press === 'High Press'
          ? [1, 'They press high: there is space behind their line']
          : r.press === 'Low Block'
            ? [-1, 'They sit deep: no space to run into']
            : [0, ''],
    },
    patience: {
      label: 'Be patient',
      short: 'Patience',
      desc: 'Work the ball side to side and wait for the gap. Pays against a deep block; against a press it loses the ball',
      w: (w, sd, od) => {
        const lb = od.tactic.press === 'Low Block';
        w.through += lb ? 0.06 : 0.015;
        w.cutback += lb ? 0.06 : 0.015;
        w.longshot -= 0.06;
      },
      vs: (w, holder, att) => {
        if (att.tactic.press === 'High Press') w.counter += 0.07;
      },
      fit: (r) =>
        r.press === 'Low Block'
          ? [1, 'They sit deep: wait for the gap']
          : r.press === 'High Press'
            ? [-1, 'They press: slow build-up loses the ball']
            : [0, ''],
    },
    crosses: {
      label: 'Get the ball wide',
      short: 'Wide',
      desc: 'Cross early from the flanks. Works against a narrow side; costs central chances',
      w: (w, sd, od) => {
        w.cross += od.tactic.width === 'Narrow' ? 0.14 : 0.05;
        w.through -= 0.04;
      },
      fit: (r) =>
        r.width === 'Narrow'
          ? [1, 'They play narrow: the flanks are open']
          : r.width === 'Wide'
            ? [-1, 'They defend wide: crosses come to a packed box']
            : [0, ''],
    },
    flank: {
      label: 'Attack their weak side',
      short: 'Weak side',
      desc: 'Overload the flank where their full-back is the weaker. No use when the two sides are alike',
      w: (w, sd, od) => {
        const g = Md.flankOf(od).gap;
        w.cross += Math.min(0.12, g * 0.012);
        w.cutback += Math.min(0.05, g * 0.005);
        w.through -= 0.03;
      },
      x: (sd, od, type) =>
        type === 'cross' || type === 'cutback' ? 1 + Math.min(0.06, Md.flankOf(od).gap * 0.006) : 1,
      fit: (r) =>
        r.fb.gap >= 8
          ? [1, `Their ${r.fb.side} flank is weaker by ${U.plural(r.fb.gap, 'point')}`]
          : r.fb.gap < 4
            ? [-1, 'Their flanks are evenly matched']
            : [0, ''],
    },
    tight: {
      label: 'Man-mark their danger man',
      short: 'Mark him',
      desc: 'Take their best attacker out of the game. Costs us a little in the build-up, and counts for nothing if the danger is spread',
      cost: { att: -0.006 },
      xv: (holder, att, type, p) => (p && att.dangerId && p.id === att.dangerId ? 0.78 : 1),
      fit: (r) =>
        r.lead >= 6
          ? [1, `${r.key ? W.short(r.key) : 'He'} is well clear of their other attackers`]
          : r.lead <= 2
            ? [-1, 'Their threat is spread: no one man to stop']
            : [0, ''],
    },
    drop: {
      label: 'Drop the line',
      short: 'Drop off',
      desc: 'A deeper line against pace in behind: fewer through balls and counters for them, a little less pressure from us',
      cost: { att: -0.008 },
      vs: (w) => {
        w.through -= 0.07;
        w.counter -= 0.05;
      },
      fit: (r) =>
        r.pace >= 15
          ? [1, `${r.key ? W.short(r.key) : 'Their forward'} has the pace to run in behind`]
          : r.pace <= 12
            ? [-1, 'Nothing quick up front to fear']
            : [0, ''],
    },
  };
  Md.flankOf = (sd) => sd.flank || (sd.flank = Md.flankBias(sd.xi, sd.slots));
  // The engine hooks: the side's own instructions, and the ones the other side holds against it
  Md.insWeights = function (sd, od, w) {
    (sd.ins || []).forEach((id) => Md.INS[id] && Md.INS[id].w && Md.INS[id].w(w, sd, od));
    (od.ins || []).forEach((id) => Md.INS[id] && Md.INS[id].vs && Md.INS[id].vs(w, od, sd));
  };
  Md.insXg = function (sd, od, type, p) {
    let k = 1;
    (sd.ins || []).forEach((id) => (k *= Md.INS[id] && Md.INS[id].x ? Md.INS[id].x(sd, od, type, p) : 1));
    (od.ins || []).forEach((id) => (k *= Md.INS[id] && Md.INS[id].xv ? Md.INS[id].xv(od, sd, type, p) : 1));
    return k;
  };
  // Set the user's side up with up to two instructions (the engine reads sd.ins)
  Md.applyInstructions = function (m, list, side) {
    const sd = side || m.sides.find((s) => s.user);
    if (!sd) return null;
    sd.ins = (list || []).filter((id) => Md.INS[id]).slice(0, 2);
    const od = m.sides[1 - sd.idx];
    od.dangerId = (Md.dangerMan(od.xi) || {}).id;
    sd.dangerId = (Md.dangerMan(sd.xi) || {}).id;
    sd.ins.forEach((id) => {
      const c = Md.INS[id].cost;
      if (c) Object.keys(c).forEach((k) => (sd.mods[k] += c[k]));
    });
    return sd.ins.length ? `Instructions: ${sd.ins.map((id) => Md.INS[id].label).join(', ')}.` : null;
  };
  // The report: what they are, what it means, and which instructions answer it
  Md.opposition = function (fx) {
    const home = W.isMine(fx.h),
      opp = FM.clubOf(home ? fx.a : fx.h);
    const T = opp.tactic;
    const { xi } = W.pickXI(opp.id, T);
    const slots = D.FORMATIONS[T.formation];
    const fb = Md.flankBias(xi, slots),
      key = Md.dangerMan(xi);
    const others = xi.filter((p) => p && p !== key && ['ST', 'W', 'AM'].includes(p.pos));
    const lead = key ? Math.round(key.ca - U.avg(others, (p) => p.ca)) || 0 : 0;
    const rep = { press: T.press, width: T.width, buildup: T.buildup, fb, key, lead, pace: key ? key.attrs.pace : 0 };
    const lines = [];
    if (T.press === 'High Press')
      lines.push(['flame', 'They press high: the space behind their line is there for counters.']);
    if (T.press === 'Low Block')
      lines.push(['wall', 'They sit deep and compact: the middle is shut, and they give up shots from distance.']);
    if (T.width === 'Narrow') lines.push(['↔', 'A narrow side: the flanks are open to crosses.']);
    if (T.width === 'Wide') lines.push(['↔', 'They play wide: stretched in the middle, strong on the wings.']);
    if (T.buildup === 'Direct') lines.push(['rocket', 'They go long early: win the first ball.']);
    if (T.buildup === 'Counter') lines.push(['↩', 'Built to counter: do not leave space behind us.']);
    if (fb.side && fb.gap >= 6)
      lines.push([
        'target',
        `Their ${fb.side} side is the weaker: ${fb.gap >= 10 ? 'a big gap' : 'a clear step down'} between their flanks.`,
      ]);
    // (in words: everything else in the game uses stars, not rating points)
    if (key && lead >= 5)
      lines.push([
        'star',
        `${W.name(key)} is their danger: ${lead >= 14 ? 'in a different class from' : lead >= 9 ? 'far better than' : 'clearly better than'} their other attackers.`,
      ]);
    const advice = Object.keys(Md.INS)
      .map((id) => {
        const [s, why] = Md.INS[id].fit(rep);
        return { id, s, why };
      })
      .filter((a) => a.s !== 0)
      .sort((a, b) => b.s - a.s);
    return { opp, rep, lines, advice, best: advice.filter((a) => a.s > 0).slice(0, 2) };
  };
  // After the match: did the instructions work? Returns causes for Md.why
  Md.insCauses = function (m, us) {
    const me = m.sides[us],
      op = m.sides[1 - us],
      out = [];
    const ty = (s, t) => (s.types && s.types[t]) || [0, 0, 0];
    const n = (s, ...ts) => ts.reduce((a, t) => a + ty(s, t)[0], 0);
    const x = (s, ...ts) => ts.reduce((a, t) => a + ty(s, t)[2], 0);
    (me.ins || []).forEach((id) => {
      const L = Md.INS[id].label;
      let ok, text;
      if (id === 'counter') {
        ok = n(me, 'counter') >= 2;
        text = `${n(me, 'counter')} counter-attack chance${n(me, 'counter') === 1 ? '' : 's'} (${x(me, 'counter').toFixed(2)} xG)${ok ? '' : `: they did not leave the space (${op.tactic.press})`}.`;
      } else if (id === 'patience') {
        const c = n(me, 'through', 'cutback');
        ok = c >= 5;
        text = `${c} through balls and cutbacks${ok ? ' found the gaps' : ': the gaps did not come'}.`;
      } else if (id === 'crosses' || id === 'flank') {
        ok = x(me, 'cross', 'cutback') >= 0.6;
        text = `${n(me, 'cross')} crosses and ${n(me, 'cutback')} cutbacks, ${x(me, 'cross', 'cutback').toFixed(2)} xG${ok ? '' : ': not enough from the flanks'}.`;
      } else if (id === 'tight') {
        const s = op.ps[op.dangerId] || { sh: 0 };
        ok = s.sh <= 1;
        text = `${P(op.dangerId) ? W.short(P(op.dangerId)) : 'Their danger man'} had ${s.sh} shot${s.sh === 1 ? '' : 's'}${ok ? ': taken out of the game' : ': the marking did not hold'}.`;
      } else if (id === 'drop') {
        const t = n(op, 'through', 'counter');
        ok = t <= 3;
        text = `They had ${t} through balls and counters${ok ? ': nothing in behind' : ': the line was still beaten'}.`;
      }
      out.push({
        tag: 'instruction',
        kind: ok ? 'good' : 'bad',
        icon: 'clipboard',
        weight: ok ? 1.1 : 1.15,
        title: `${L}: ${ok ? 'it worked' : 'it did not work'}`,
        text,
      });
    });
    return out;
  };
  // Half-time: what the first 45 minutes say, from the engine's own counts. Returns { lines, fix } where fix is the one change
  // that answers the biggest problem ({ label, text, apply() }), or null when nothing needs fixing
  Md.halfRead = function (m, sd) {
    const op = m.sides[1 - sd.idx],
      T = sd.tactic;
    const ty = (s, t) => (s.types && s.types[t]) || [0, 0, 0];
    const lines = [];
    let fix = null;
    const offer = (label, text, apply) => (fix = fix || { label, text, apply });
    const cAg = ty(op, 'counter');
    if (T.press === 'High Press' && cAg[0] >= 2) {
      lines.push([
        '↩',
        `${cAg[0]} counter-attack chances against us (${cAg[2].toFixed(2)} xG): the press leaves space behind.`,
      ]);
      offer('Drop the press a notch', 'Mid block: they get fewer runs in behind.', () => {
        T.press = 'Mid Block';
        return 'Press dropped to a mid block; the space behind closes.';
      });
    }
    const central = ty(op, 'through')[2] + ty(op, 'cutback')[2];
    if (T.press === 'Low Block' && central >= 0.7) {
      lines.push(['hole', `They have found ${central.toFixed(2)} xG through the middle: the block is being opened.`]);
      offer('Step up to a mid block', 'Get tighter to them so the passes through are cut off.', () => {
        T.press = 'Mid Block';
        return 'Stepping up: the block moves higher.';
      });
    }
    const crossAg = ty(op, 'cross')[2] + ty(op, 'cutback')[2];
    if (crossAg >= 0.7 && T.width === 'Narrow') {
      lines.push(['↔', `${crossAg.toFixed(2)} xG from crosses against our narrow shape.`]);
      offer('Widen the shape', 'Cover the flanks they are using.', () => {
        T.width = 'Balanced';
        return 'Wider: the flanks are covered.';
      });
    }
    if (
      sd.shots <= 2 &&
      (sd.ins || []).includes('patience') === false &&
      op.tactic.press === 'Low Block' &&
      sd.goals <= op.goals
    ) {
      lines.push(['wall', `Only ${sd.shots} shot${sd.shots === 1 ? '' : 's'}: the block is not being worked open.`]);
      offer('Get the ball wide', 'Stretch them: more crosses and cutbacks.', () => {
        sd.ins = (sd.ins || [])
          .filter((x) => x !== 'patience')
          .concat(['crosses'])
          .slice(-2);
        return 'Instruction changed: get the ball wide.';
      });
    }
    const poss = m.sides.reduce((a, s) => a + s.possTicks, 0) || 1,
      mine = Math.round((sd.possTicks / poss) * 100);
    if (mine <= 40 && op.xg > sd.xg + 0.5) {
      lines.push([
        'scales',
        `${100 - mine}% of the ball to them and ${op.xg.toFixed(2)} xG to ${sd.xg.toFixed(2)}: we are being overrun.`,
      ]);
      offer('Compact the midfield', 'More bodies in the middle to win it back.', () => {
        sd.mods.mid += 0.012;
        sd.mods.att -= 0.006;
        return 'More compact in the middle; fewer forward.';
      });
    }
    if (!lines.length) {
      if (sd.xg > op.xg + 0.5 && sd.goals <= op.goals)
        lines.push([
          'target',
          `${sd.xg.toFixed(2)} xG to ${op.xg.toFixed(2)}: the plan is working, the goals will come.`,
        ]);
      else if (op.xg > sd.xg + 0.5)
        lines.push(['alert', `They have had the better chances (${op.xg.toFixed(2)} xG to ${sd.xg.toFixed(2)}).`]);
      else lines.push(['eyes', 'An even half: nothing to fix, just a decision to make.']);
    }
    return { lines, fix };
  };
  // ---------- What your calls were followed by ----------
  // Every call from the touchline is noted with the minute (calls in one minute are one); after the match each is read against
  // the shots before and after it. It says what followed, not that the call caused it.
  // The last minute played (the match clock itself reads 0 at the half-time and full-time whistles)
  const played = (m) => {
    for (let i = m.idx - 1; m.timeline && i >= 0; i--) if (m.timeline[i].m) return m.timeline[i].m;
    return m.minute;
  };
  Md.call = function (m, text, pid) {
    const now = played(m);
    const list = (m.calls = m.calls || []);
    let c = list[list.length - 1];
    if (!c || c.min !== now) list.push((c = { min: now, ev: m.events.length, text: [], pids: [] }));
    if (!c.text.includes(text)) c.text.push(text);
    if (pid) c.pids.push(pid);
  };
  Md.calls = function (m, us) {
    const tally = (events) => {
      const t = { xg: [0, 0], goals: [0, 0] };
      for (const e of events) {
        if (e.k !== 'chance' && e.k !== 'goal') continue;
        const k = e.side === us ? 0 : 1;
        t.xg[k] += e.xg || 0;
        if (e.k === 'goal') t.goals[k]++;
      }
      return t;
    };
    return (m.calls || []).map((c) => {
      const before = tally(m.events.slice(0, c.ev)),
        after = tally(m.events.slice(c.ev)),
        left = played(m) - c.min;
      // (ten minutes either side at least, or there is nothing to compare)
      let verdict = null;
      if (c.min >= 10 && left >= 10) {
        const net = (t, mins) => ((t.xg[0] - t.xg[1]) / mins) * 30,
          shift = net(after, left) - net(before, c.min);
        verdict = shift > 0.25 ? 'better' : shift < -0.25 ? 'worse' : 'same';
      }
      // what the players brought on by it then did
      const did = c.pids
        .map((pid) => ({
          pid,
          goals: m.events.slice(c.ev).filter((e) => e.k === 'goal' && e.pid === pid).length,
          assists: m.events.slice(c.ev).filter((e) => e.k === 'goal' && e.ast === pid && !e.noAst).length,
        }))
        .filter((x) => x.goals || x.assists);
      return { min: c.min, text: c.text, before, after, left, verdict, did };
    });
  };

  // ---------- Why it went that way ----------
  // After a match: what decided it, from what the engine counted, set against what each tactic is supposed to do. Each cause
  // names the tactic or the event behind it (a high press and the counters it left room for, a low block and the chances it
  // starved, tired legs, a narrow shape against crosses, a red card, finishing) with the numbers, so a result can be read
  // and a tactic judged. Returns { headline, tone, causes: [{ tag, kind, icon, title, text }] }, the strongest first.
  Md.why = function (m, us) {
    const me = m.sides[us],
      op = m.sides[1 - us],
      res = m.result();
    const T = me.tactic || {},
      OT = op.tactic || {};
    const poss = res.poss[us];
    const ty = (s, t) => (s.types && s.types[t]) || [0, 0, 0];
    const shots = (s, ...ts) => ts.reduce((n, t) => n + ty(s, t)[0], 0);
    const xgOf = (s, ...ts) => ts.reduce((n, t) => n + ty(s, t)[2], 0);
    const f2 = (v) => v.toFixed(2);
    const winsOf = (s) => U.sum(Object.values(s.ps || {}), (p) => (p.tk || 0) + (p.ic || 0));
    const minute = (e) => parseInt(String(e.min || '0'), 10) || 0;
    const causes = [];
    const add = (tag, kind, icon, weight, title, text) => causes.push({ tag, kind, icon, weight, title, text });
    const dx = me.xg - op.xg,
      gd = me.goals - op.goals;

    // finishing and luck
    if (me.goals - me.xg >= 1.2)
      add(
        'finishing',
        'good',
        'target',
        1 + (me.goals - me.xg) * 0.5,
        'Clinical',
        `${U.plural(me.goals, 'goal')} from ${f2(me.xg)} expected: you took what you made.`,
      );
    else if (me.goals - me.xg <= -1.2)
      add(
        'finishing',
        'bad',
        'glove',
        1 + (me.xg - me.goals) * 0.5,
        'Wasteful',
        `${me.goals} goal${me.goals === 1 ? '' : 's'} from ${f2(me.xg)} expected: the chances were there.`,
      );
    if (op.goals - op.xg >= 1.2)
      add(
        'finishing',
        'bad',
        'target',
        1 + (op.goals - op.xg) * 0.5,
        'They took everything',
        `${U.plural(op.goals, 'goal')} from ${f2(op.xg)} expected: hard to defend against.`,
      );
    else if (op.goals - op.xg <= -1.2)
      add(
        'finishing',
        'good',
        'glove',
        1 + (op.xg - op.goals) * 0.5,
        'They wasted it',
        `${op.goals} goal${op.goals === 1 ? '' : 's'} from ${f2(op.xg)} expected: a bit of fortune, or a good keeper.`,
      );

    // pressing and the block
    const counterAg = shots(op, 'counter'),
      counterFor = shots(me, 'counter');
    if (T.press === 'High Press') {
      if (counterAg >= 2)
        add(
          'press',
          'bad',
          '↩',
          1.2 + xgOf(op, 'counter') * 2,
          'Space behind the press',
          `Their ${counterAg} counter-attack chances (${f2(xgOf(op, 'counter'))} xG) came in the space your press left.`,
        );
      else if (poss >= 54)
        add(
          'press',
          'good',
          'flame',
          1 + (poss - 50) / 10,
          'The press worked',
          `${poss}% of the ball and ${winsOf(me)} tackles and interceptions: they had no time on it.`,
        );
    } else if (T.press === 'Low Block') {
      const theirPoss = 100 - poss,
        central = shots(op, 'through', 'cutback');
      if (op.xg < 1 && theirPoss >= 55)
        add(
          'block',
          'good',
          'wall',
          1.3,
          'The block held',
          `They had ${theirPoss}% of the ball but only ${f2(op.xg)} xG and ${central} central chance${central === 1 ? '' : 's'}.`,
        );
      else if (op.xg >= 1.8 || central >= 6)
        add(
          'block',
          'bad',
          'hole',
          1.2 + op.xg * 0.3,
          'The block was broken',
          `${central} through balls and cutbacks (${f2(xgOf(op, 'through', 'cutback'))} xG): sitting deep was not enough.`,
        );
      if (counterFor >= 2)
        add(
          'block',
          'good',
          'bolt',
          1 + counterFor * 0.2,
          'Chances on the break',
          `${counterFor} counter-attack chances (${f2(xgOf(me, 'counter'))} xG) from winning it back deep.`,
        );
    }
    if (OT.press === 'High Press' && poss <= 42)
      add(
        'press',
        'bad',
        'flame',
        1.2,
        'Pressed out of the game',
        `Their high press left you ${poss}% of the ball: hard to play out.`,
      );
    if (OT.press === 'High Press' && counterFor >= 2)
      add(
        'press',
        'good',
        'bolt',
        1.2 + xgOf(me, 'counter') * 2,
        'Behind their press',
        `${counterFor} counter-attack chances (${f2(xgOf(me, 'counter'))} xG) in the space they left.`,
      );

    // legs
    const xi = me.xi.filter(Boolean),
      tired = xi.length ? U.avg(xi, (p) => me.st[p.id] ?? 100) : 100;
    const late = m.events.filter((e) => e.k === 'goal' && e.side === 1 - us && minute(e) >= 70).length;
    if (tired < 58 && (late || T.press === 'High Press'))
      add(
        'fatigue',
        'bad',
        'batteryLow',
        1.1 + (60 - tired) / 20 + late * 0.4,
        'The legs went',
        `Your starting eleven had ${Math.round(tired)}% energy left at the final whistle (a fresh player has 100%)${late ? `, and ${U.plural(late, 'goal')} went in after the 70th minute` : ''}${T.press === 'High Press' ? '. A high press is expensive' : ''}.`,
      );

    // width and style
    if (T.width === 'Narrow' && shots(op, 'cross') >= 4)
      add(
        'width',
        'bad',
        '↔',
        1 + shots(op, 'cross') * 0.12,
        'The flanks were open',
        `A narrow shape: they crossed it ${shots(op, 'cross')} times (${f2(xgOf(op, 'cross'))} xG).`,
      );
    if (T.width === 'Wide' && shots(me, 'cross') >= 5 && xgOf(me, 'cross') < 0.6)
      add(
        'width',
        'bad',
        '↔',
        1,
        'Plenty of crosses, little threat',
        `${shots(me, 'cross')} crosses for ${f2(xgOf(me, 'cross'))} xG: the delivery was not enough.`,
      );
    if (T.width === 'Narrow' && shots(me, 'through', 'cutback') >= 6)
      add(
        'width',
        'good',
        '↔',
        1,
        'Through the middle',
        `${shots(me, 'through', 'cutback')} chances through the centre (${f2(xgOf(me, 'through', 'cutback'))} xG) with a narrow shape.`,
      );
    if ((T.buildup === 'Possession' || T.buildup === 'Short') && poss >= 58 && me.xg < 1)
      add(
        'style',
        'bad',
        'repeat',
        1.2,
        'Possession without penetration',
        `${poss}% of the ball, but only ${f2(me.xg)} xG: nothing behind their back line.`,
      );
    if (T.buildup === 'Counter' && poss <= 42 && counterFor === 0)
      add('style', 'bad', 'bolt', 1, 'No counters came', `You gave them the ball and then did not get a break on it.`);
    if (T.buildup === 'Direct' && shots(me, 'cross', 'longshot') >= 8 && me.xg < 1)
      add(
        'style',
        'bad',
        'rocket',
        1,
        'Direct, but low quality',
        `${shots(me, 'cross', 'longshot')} crosses and long shots for ${f2(me.xg)} xG.`,
      );

    // red cards, injuries, dead balls
    for (const e of m.events) {
      if (e.k === 'red') {
        // the number left on the pitch after this red card (sent-off players so far on that side)
        const left =
            11 -
            m.events.filter((x) => x.k === 'red' && x.side === e.side && m.events.indexOf(x) <= m.events.indexOf(e))
              .length,
          word = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][
            Math.max(0, left)
          ];
        add(
          'discipline',
          e.side === us ? 'bad' : 'good',
          'redCard',
          e.side === us ? 1.6 : 1.4,
          e.side === us ? `Down to ${word}` : `They were down to ${word}`,
          `${e.side === us ? 'Your' : 'Their'} player was sent off in the ${minute(e)}th minute.`,
        );
      }
      if (e.k === 'injury' && e.side === us && minute(e) < 45)
        add(
          'injury',
          'bad',
          'medical',
          0.9,
          'An early injury',
          `A key player went down in the ${minute(e)}th minute and the plan changed.`,
        );
    }
    const dead = (side) =>
      m.events.filter((e) => e.k === 'goal' && e.side === side && (e.sp || e.type === 'penalty')).length;
    if (dead(us) >= 2)
      add('setpiece', 'good', '', 1, 'Dead balls', `${U.plural(dead(us), 'goal')} from set pieces and penalties.`);
    if (dead(1 - us) >= 2) add('setpiece', 'bad', '', 1, 'Set pieces', `They scored ${dead(1 - us)} from dead balls.`);

    const won = gd > 0 || (m.pens && m.pens[us] > m.pens[1 - us]),
      lost = gd < 0 || (m.pens && m.pens[us] < m.pens[1 - us]);
    let headline, tone;
    if (won && dx >= 0.4) [headline, tone] = ['Deserved: you created more.', 'good'];
    else if (won && dx < -0.6) [headline, tone] = ['A fortunate win: they had the better chances.', 'luck'];
    else if (won) [headline, tone] = ['A narrow, even win.', 'good'];
    else if (lost && dx >= 0.6) [headline, tone] = ['Unlucky: you made the better chances.', 'luck'];
    else if (lost && dx <= -0.4) [headline, tone] = ['Beaten on chances.', 'bad'];
    else if (lost) [headline, tone] = ['A close defeat.', 'bad'];
    else if (dx >= 0.6) [headline, tone] = ['A draw you should have won.', 'luck'];
    else if (dx <= -0.6) [headline, tone] = ['A draw you were lucky to get.', 'luck'];
    else [headline, tone] = ['An even draw.', 'neutral'];
    Md.insCauses(m, us).forEach((c) => causes.push(c));
    causes.sort((a, b) => b.weight - a.weight);
    // (a stat is said once: a tactic's cause and the instruction check can both quote the same counter-attack chances, under two labels)
    const seen = new Set();
    const unique = causes.filter((c) => {
      const nums = (String(c.text).match(/\d+(\.\d+)?/g) || []).join(',');
      const what = (String(c.text).match(/counter|press|cross|through ball|cutback|block|corner|set piece/i) || [
        '',
      ])[0].toLowerCase();
      if (!nums || !what) return true;
      const key = `${what}|${nums}`;
      return seen.has(key) ? false : (seen.add(key), true);
    });
    return { headline, tone, dx, causes: unique.slice(0, 4) };
  };
  // Pressure before a match: an opponent in form, or a full house at their ground, weighs on a squad (nervy players most; a
  // big-game player or a veteran hardly notices). Returns what weighs and by how many morale points for a steady player.
  Md.pressure = function (fx) {
    const home = W.isMine(fx.h),
      me = FM.clubOf(home ? fx.h : fx.a),
      opp = FM.clubOf(home ? fx.a : fx.h);
    const out = { notes: [], d: 0, opp };
    if (!opp || fx.intl || fx.friendly || opp.sim === 'nation') return out;
    const f = opp.form || [],
      wins = f.filter((r) => r === 'W').length;
    if (f.length >= 4 && wins >= 4) {
      out.d -= 2.5;
      out.notes.push(`${opp.name} are flying: ${U.plural(wins, 'win')} in their last ${f.length}`);
    } else if (f.length >= 4 && wins >= 3 && !f.includes('L')) {
      out.d -= 1.2;
      out.notes.push(`${opp.name} are unbeaten and in form`);
    }
    if (!home && !fx.neutral && opp.stadium) {
      const fill = FM.Finance.attendance(opp, me, me.rival === opp.id || opp.rival === me.id).fill;
      if (fill >= 0.93) {
        const big = opp.stadium.cap >= 40000 ? 1.5 : opp.stadium.cap >= 20000 ? 1 : 0.5;
        out.d -= 1 + big;
        out.crowd = Math.round(fill * opp.stadium.cap);
        out.notes.push(`a full house of ${out.crowd.toLocaleString()} at ${opp.stadium.name}`);
      }
    }
    return out;
  };
  // How much of that one player feels
  Md.pressureFeel = function (p) {
    let k = 1;
    if (p.hid.big <= 7 && !W.hasTrait(p, 'Big Game Player')) k *= 1.7;
    if (W.hasTrait(p, 'Big Game Player') || W.hasTrait(p, 'Clutch')) k *= 0.3;
    if (W.hasTrait(p, 'Big-Match Nerves')) k *= 1.4;
    if (p.hid.temp <= 6) k *= 1.2;
    if (W.age(p) >= 30) k *= 0.7;
    else if (W.age(p) <= 20) k *= 1.2;
    return k;
  };
  // Once per fixture, on the morning of your match: the squad feels it, and the feed says why
  Md.pregame = function () {
    const S = FM.S,
      c = W.employed() && W.userClub(),
      fx = c && FM.Season.userFixture();
    if (!fx || fx.intl) return;
    const key = `${S.year}:${S.day}`;
    if (S.user.pressureDay === key) return;
    S.user.pressureDay = key;
    const pr = Md.pressure(fx);
    if (!pr.d) return;
    const hit = [];
    for (const p of W.squad(c.id)) {
      if (p.loan && p.loan.from === c.id) continue;
      const d = Math.round(pr.d * Md.pressureFeel(p) * 2) / 2;
      if (!d) continue;
      p.morale = U.clamp(p.morale + d, 0, 100);
      if (d <= -3) hit.push(p);
    }
    const asst = FM.Staff.get('assistant');
    FM.News.add({
      type: 'dressing',
      title: 'Nerves in the dressing room',
      body: `${pr.notes.join('; ')}, and it shows.${
        hit.length
          ? ` ${hit
              .slice(0, 3)
              .map((p) => W.short(p))
              .join(', ')}${hit.length > 3 ? ' and others' : ''} look${hit.length === 1 ? 's' : ''} rattled.`
          : ''
      } A calm word before kick-off would help.\n\n${asst.fn} ${asst.ln}: "Remind them who they are."`,
      clubId: c.id,
    });
  };
  // Context the talk lands in: our chance of winning and how big the occasion is
  Md.talkContext = function (fx) {
    const S = FM.S,
      home = W.isMine(fx.h),
      me = FM.clubOf(home ? fx.h : fx.a),
      opp = FM.clubOf(home ? fx.a : fx.h);
    const str = (t) => U.avg(W.pickXI(t.id, W.isUser(t.id) ? S.user.tactic : t.tactic).xi.filter(Boolean), (p) => p.ca);
    const derby = me.rival === opp.id;
    const pw = FM.Season.matchOdds(me, opp, home, str(me), str(opp), fx.neutral, derby);
    const comp = S.comps[fx.comp];
    const big = derby || !!fx.ko || !!fx.first || !!fx.intl || opp.rep >= 80 || (comp && comp.type === 'continental');
    const pr = Md.pressure(fx);
    return {
      pw,
      fav: pw >= 0.5,
      under: pw < 0.33,
      big,
      derby,
      pressure: pr.d,
      notes: pr.notes,
      fam: (S.user.tactic && S.user.tactic.fam) || 55,
    };
  };
  Md.suggestTalk = (ctx) =>
    ctx.pressure <= -2
      ? 'calm'
      : ctx.derby
        ? 'fire'
        : ctx.under
          ? 'free'
          : ctx.fav
            ? 'focus'
            : ctx.big
              ? 'fire'
              : 'calm';
  // Per-player reaction to a talk (morale points)
  Md.talkReaction = function (p, kind, ctx) {
    const volatile = p.hid.temp <= 6 || W.hasTrait(p, 'Temperamental');
    const nervy = p.hid.big <= 7 && !W.hasTrait(p, 'Big Game Player');
    let d = 0;
    if (kind === 'calm') d = (nervy || volatile ? 3 : ctx.big ? -1 : 1) + (ctx.pressure < 0 ? 1.5 : 0); // a calm word lifts the weight of the occasion
    if (kind === 'focus') d = (ctx.fav ? 3 : ctx.under ? -2 : 1) + (p.hid.prof >= 14 ? 1 : 0);
    if (kind === 'free') d = (ctx.under ? 4 : ctx.fav ? -3 : 1) + (nervy ? 1 : 0);
    if (kind === 'fire')
      d =
        (ctx.big ? 4 : ctx.fav ? -1 : 1) +
        (volatile ? (ctx.big ? -2 : -3) : 0) +
        (W.hasTrait(p, 'Leader') ? 1 : 0) +
        (nervy && ctx.big ? -2 : 0);
    if (kind === 'pressure')
      d =
        (ctx.fav ? 3 : ctx.under ? -2 : 0) +
        (p.hid.prof >= 14 ? 2 : 0) +
        (nervy ? -3 : 0) +
        (W.hasTrait(p, 'Leader') ? 1 : 0);
    if (kind === 'tactics') d = (ctx.fam >= 75 ? 2 : 1) + (p.hid.prof >= 15 ? 1 : 0);
    return d;
  };
  // Apply the talk to a live FM.Match (user side). Returns the dressing-room verdict.
  Md.applyTalk = function (m, kind, ctx) {
    const sd = m.sides.find((s) => s.user);
    if (!sd || !Md.TALKS[kind]) return null;
    const on = m.onPitch(sd),
      capt = Md.armband(sd, on),
      steady = capt && W.hasTrait(capt, 'Leader');
    let good = 0,
      bad = 0;
    on.forEach(({ p }) => {
      let d = Md.talkReaction(p, kind, ctx);
      if (d < 0 && steady) d = Math.ceil(d / 2); // a Leader captain keeps heads level
      p.morale = U.clamp(p.morale + d, 0, 100);
      sd.rating[p.id] += d * 0.02;
      d > 0 ? good++ : d < 0 ? bad++ : 0;
    });
    sd.mods.att += (good - bad) * 0.003;
    sd.mods.mid += (good - bad) * 0.003;
    if (kind === 'fire') sd.hot = 1.3; // more bookings
    const outcome = good >= 8 ? 'fired' : bad > good ? 'flat' : bad >= 3 ? 'mixed' : 'ok';
    const verdict = {
      fired: 'The players look right up for it.',
      flat: "That didn't land — a few heads have gone down.",
      mixed: 'A mixed reaction in the dressing room.',
      ok: 'The message gets through.',
    }[outcome];
    Md.recordTalk(kind, outcome);
    return `${Md.TALKS[kind].label}: ${verdict}${steady && bad ? ` ${W.short(capt)} settles the doubters.` : ''}`;
  };
  // Career record of pre-match talks (Manager tab): totals by outcome, and per talk how often it landed
  Md.recordTalk = function (kind, outcome) {
    const u = FM.S.user;
    if (!u) return;
    const t = (u.teamTalks = u.teamTalks || { n: 0, fired: 0, ok: 0, mixed: 0, flat: 0, kinds: {} });
    t.n++;
    t[outcome]++;
    const k = (t.kinds[kind] = t.kinds[kind] || { n: 0, good: 0 });
    k.n++;
    if (outcome === 'fired' || outcome === 'ok') k.good++;
  };

  // ---------- Weekly matchday digest ----------
  // Table order before the round, so the digest can show who moved
  Md.snapshot = function () {
    const c = FM.S.comps[W.userClub().comp];
    return { comp: c.id, order: W.sortedTable(c).map((r) => r.id) };
  };
  Md.digest = function (cal, snap) {
    const S = FM.S,
      club = W.userClub(),
      comp = S.comps[snap.comp];
    const today = comp && comp.fixtures && W.roundFixtures(comp, cal.round),
      round = comp ? W.roundOn(comp, cal.round) : -1;
    if (!comp || comp.id !== club.comp || !today) return;
    const fxs = today.filter((f) => f.res);
    if (!fxs.length) return;
    const table = W.sortedTable(comp),
      n = table.length;
    const pos = (id) => table.findIndex((r) => r.id === id) + 1;
    // Movement means nothing after the opening round (the table started alphabetical)
    const move = (id) => (round === 0 ? 0 : snap.order.indexOf(id) + 1 - pos(id));
    const mine = fxs.find((f) => f.h === club.id || f.a === club.id);
    // Headline moments of the round
    const notes = [];
    const big = fxs
      .slice()
      .sort(
        (a, b) =>
          Math.abs(b.res.hg - b.res.ag) - Math.abs(a.res.hg - a.res.ag) || b.res.hg + b.res.ag - (a.res.hg + a.res.ag),
      )[0];
    if (big && Math.abs(big.res.hg - big.res.ag) >= 3) {
      const w = big.res.hg > big.res.ag ? big.h : big.a,
        l = w === big.h ? big.a : big.h;
      notes.push(
        `Biggest win: ${S.clubs[w].name} ${Math.max(big.res.hg, big.res.ag)}–${Math.min(big.res.hg, big.res.ag)} ${S.clubs[l].name}`,
      );
    }
    const cnt = {},
      ga = {};
    fxs.forEach((f) =>
      (f.res.goals || []).forEach((g) => {
        cnt[g.pid] = (cnt[g.pid] || 0) + 1;
        ga[g.pid] = (ga[g.pid] || 0) + 1;
        if (g.ast) ga[g.ast] = (ga[g.ast] || 0) + 1;
      }),
    );
    Object.entries(cnt)
      .filter(([, k]) => k >= 3)
      .forEach(
        ([pid, k]) =>
          P(pid) &&
          notes.push(
            `${k === 3 ? 'Hat-trick' : k + ' goals'} for ${W.name(P(pid))} (${S.clubs[P(pid).clubId] ? S.clubs[P(pid).clubId].name : ''})`,
          ),
      );
    const star = Object.entries(ga).sort((a, b) => b[1] - a[1] || (cnt[b[0]] || 0) - (cnt[a[0]] || 0))[0];
    const upset = fxs.find((f) => {
      const hw = f.res.hg > f.res.ag,
        aw = f.res.ag > f.res.hg;
      if (!hw && !aw) return false;
      const w = S.clubs[hw ? f.h : f.a],
        l = S.clubs[hw ? f.a : f.h];
      return l.rep - w.rep >= 12 && pos(l.id) <= 4;
    });
    if (upset) {
      const hw = upset.res.hg > upset.res.ag;
      notes.push(`Shock: ${S.clubs[hw ? upset.h : upset.a].name} beat ${S.clubs[hw ? upset.a : upset.h].name}`);
    }
    const leader = table[0];
    if (snap.order[0] !== leader.id && round > 0) notes.push(`${S.clubs[leader.id].name} go top`);
    // Golden boot race in this league
    const leaguePlayers = comp.clubs.flatMap((id) => W.squad(id));
    const scorer = leaguePlayers.filter((p) => p.season.goals > 0).sort((a, b) => b.season.goals - a.season.goals)[0];
    // Hot and cold: average of the last three ratings, among regulars with at least three games this season
    const last3 = (p) => U.avg(p.form.slice(-3));
    const regulars = leaguePlayers
      .filter((p) => p.season.apps >= 3 && p.form.length >= 3)
      .sort((a, b) => last3(b) - last3(a));
    const hot = regulars[0],
      cold = regulars.length > 1 ? regulars[regulars.length - 1] : null;
    const next = FM.Season.nextUserFixture();
    const rels = comp.rules.relegate ? comp.rules.relegate.n : 0;
    const my = table.find((r) => r.id === club.id);
    const gap = my && pos(club.id) > 1 ? table[0].pts - my.pts : my && table[1] ? my.pts - table[1].pts : 0;
    // Near the bottom: points clear of the drop zone (vs the first relegated place), or points from safety when in it
    const lastSafe = n - rels,
      inZone = !!rels && pos(club.id) > lastSafe;
    const safety =
      rels && my && pos(club.id) > lastSafe - 3 ? my.pts - table[inZone ? lastSafe - 1 : lastSafe].pts : null;
    FM.News.add({
      type: 'digest',
      clubId: club.id,
      title: `${comp.name} · Matchday ${round + 1} round-up`,
      data: {
        comp: comp.id,
        round,
        mine: mine && { h: mine.h, a: mine.a, hg: mine.res.hg, ag: mine.res.ag },
        pos: pos(club.id),
        pts: my ? my.pts : 0,
        move: move(club.id),
        gap,
        top: pos(club.id) === 1,
        safety,
        inZone,
        table: table.slice(0, 4).map((r) => [r.id, r.pts, move(r.id)]),
        results: fxs.map((f) => [f.h, f.a, f.res.hg, f.res.ag]),
        notes: notes.slice(0, 4),
        star: star && star[1] >= 2 && P(star[0]) ? [star[0], cnt[star[0]] || 0, star[1] - (cnt[star[0]] || 0)] : null,
        scorer: scorer ? [scorer.id, scorer.season.goals] : null,
        hot: hot ? [hot.id, Math.round(last3(hot) * 10) / 10] : null,
        cold: cold ? [cold.id, Math.round(last3(cold) * 10) / 10] : null,
        next: next && { h: next.h, a: next.a, round: next.round, comp: next.comp },
      },
    });
  };
})();
