// Accessibility, first-time help and a local error log (UI only): the text-size setting, screen-reader labels for
// buttons that are only an icon, the first-time tutorial, and a record of the errors a player ran into that the
// problem report carries (nothing leaves the device unless the player shares a report).
(function () {
  const FM = window.FM,
    UI = FM.UI,
    W = FM.W,
    D = FM.D,
    esc = FM.U.esc;
  const get = (k) => {
    try {
      return localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  };
  const set = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {
      /* private mode: the setting lasts for this session only */
    }
  };

  // ---------------- Text size ----------------
  // The whole app scales (CSS zoom on #app, with its height divided back so it still fills the screen)
  UI.TEXT_SIZES = [
    ['Small', 0.9],
    ['Default', 1],
    ['Large', 1.1],
    ['Largest', 1.2],
  ];
  UI.textScale = () => {
    const v = parseFloat(get('touchline.textSize'));
    return v >= 0.8 && v <= 1.5 ? v : 1;
  };
  UI.applyTextSize = () => document.documentElement.style.setProperty('--tz', String(UI.textScale()));
  UI.applyTextSize();
  UI.acts.textSize = (d) => {
    set('touchline.textSize', d.v);
    UI.applyTextSize();
    UI.render();
  };
  UI.textSizeCard = () =>
    `<div class="card"><div class="h3">Text size</div><div class="small dim">Makes everything in the game larger or smaller</div><div class="seg" style="margin-top:8px">${UI.TEXT_SIZES.map(
      ([label, v]) =>
        `<button class="${UI.textScale() === v ? 'on' : ''}" data-act="textSize" data-v="${v}">${label}</button>`,
    ).join('')}</div></div>`;

  // ---------------- Screen-reader labels ----------------
  // A button that is only an icon has no name for a screen reader: give it one from its title, then from the icon,
  // then from what it does. Things that act when tapped but are not buttons become buttons (reachable by keyboard).
  const ICONS = {
    '✕': 'Close',
    '×': 'Close',
    '←': 'Back',
    '→': 'Next',
    '‹': 'Back',
    '›': 'Open',
    '☆': 'Favourite',
    '▶': 'Play',
    '＋': 'Add',
    '+': 'Add',
    '−': 'Remove',
  };
  const words = (act) =>
    act
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .replace(/^./, (c) => c.toUpperCase());
  const WORDS = new RegExp('[\\p{L}\\p{N}]', 'u'),
    ICON_ONLY = new RegExp('^[\\p{Extended_Pictographic}\\s\\uFE0F]*$', 'u');
  UI.a11y = function (root) {
    root = root || document.getElementById('app');
    if (!root) return;
    root.querySelectorAll('button:not([aria-label]), [data-al], [data-act]:not(button):not([role])').forEach((el) => {
      if (el.tagName !== 'BUTTON') {
        el.setAttribute('role', 'button');
        if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
      }
      // a label of ours from an earlier pass is worked out again (the button may have gained words since); one set
      // by the screen itself is left alone
      if (!el.dataset.al && el.hasAttribute('aria-label')) return;
      const t = (el.textContent || '').trim();
      if (WORDS.test(t) && !ICON_ONLY.test(t)) {
        if (el.dataset.al) {
          delete el.dataset.al; // it has words now: those are its name
          el.removeAttribute('aria-label');
        }
        return;
      }
      const label =
        el.getAttribute('title') ||
        ICONS[t] ||
        (el.dataset.act === 'tab' ? words(el.dataset.tab || '') : el.dataset.act ? words(el.dataset.act) : '');
      // (only written when it changes: a screen reader hears nothing for a label that stays the same)
      if (label && el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
      if (label) el.dataset.al = '1';
    });
    root.querySelectorAll('.sheet:not([role])').forEach((el) => {
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
    });
    root.querySelectorAll('.toast:not([role])').forEach((el) => el.setAttribute('role', 'status'));
  };
  // Enter and Space press what looks like a button (a keyboard or switch user, a screen reader's activate)
  document.addEventListener('keydown', (e) => {
    const el = e.target;
    if (el && el.getAttribute && el.getAttribute('role') === 'button' && el.tagName !== 'BUTTON') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.click();
      }
    }
  });
  // Labels follow the screen as it changes (a trailing pass at most every 250 ms: cheap, and out of the match's way)
  let pending = null;
  const schedule = () => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      UI.a11y();
    }, 250);
  };
  const watch = () => {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    schedule();
  };
  if (document.body) watch();
  else document.addEventListener('DOMContentLoaded', watch);

  // ---------------- First-time tutorial ----------------
  const TUT = [
    [
      'Welcome, manager',
      'You run the football side of your club. The <b>Home</b> tab shows what needs you now: replies, decisions and the next fixture. <b>Next match</b> plays the days forward and stops when something needs an answer, so nothing slips past.',
    ],
    [
      'Squad and tactics',
      "The <b>Squad</b> tab holds your players, their stars (measured against your league), fitness and mood. <b>Tactics</b> sets the formation, each player's role and a Plan B you can switch to during a match. Pick a captain and give a team talk before kick-off.",
    ],
    [
      'Matchdays',
      'Watch the match on the pitch or as text only (Club → Settings), change speed, and answer the prompts that come up: substitutions, shouts, set pieces. You can also take an instant result when you would rather not watch.',
    ],
    [
      'Transfers and scouting',
      "Use <b>Scouting</b> to assign scouts and filter players. Transfers and loans happen in the windows; free agents can be signed any time. Make offers, haggle, and watch the deadline: every deal needs a registration place under your league's rules.",
    ],
    [
      'The feed',
      "Board meetings, press questions, injuries, contract talks and offers arrive in the Home feed. Some need a choice; the rest are the story of your season. Tap any player's name to see his profile.",
    ],
    [
      'Your club and your saves',
      'The <b>Club</b> tab has finances, training, the youth teams and the board. The game saves itself after every matchday and when you leave the app. Under Settings you can export a backup, switch save slots, and replay this tutorial.',
    ],
  ];
  // The world primer: the league you are in, how promotion and the places in Europe work, the cups and the foreign-player rules,
  // read from the world you are playing, so a new manager in an unfamiliar country knows what the season is about
  UI.primer = function () {
    const S = FM.S,
      c = W.userClub();
    if (!c || !S.comps[c.comp]) return UI.toast('Take a club first');
    const L = S.comps[c.comp],
      r = L.rules || {},
      nat = D.NATIONS[c.nat];
    const cont = (id) => (D.CONTINENTALS || []).find((x) => x.id === id);
    const rows = [];
    rows.push(
      `<b>${esc(L.name)}</b> is tier ${L.tier} of ${esc(nat ? nat.name : '')}'s football: ${FM.U.plural(L.clubs.length, 'club')}, each played twice${r.splits || r.torneos ? ' (with its own format: see the league table)' : ''}.`,
    );
    const pr = [];
    if (r.promote)
      pr.push(
        `The top ${r.promote.auto} go up${r.promote.playoff ? ` and a play-off decides ${r.promote.playoff > 1 ? 'more' : 'one more'}` : ''}.`,
      );
    else if (L.tier > 1) pr.push('The champions go up.');
    if (r.relegate) pr.push(`The bottom ${r.relegate.n} go down.`);
    else pr.push('Nobody is relegated from here.');
    if (r.qualify) {
      const ct = cont(r.qualify.to);
      pr.push(`The top ${r.qualify.n} qualify for the ${ct ? esc(ct.name) : 'continental competition'}.`);
    }
    rows.push(pr.join(' '));
    const cups = Object.values(S.comps).filter((x) => x.type === 'cup' && x.nat === c.nat);
    if (cups.length)
      rows.push(
        `Domestic cup${cups.length > 1 ? 's' : ''}: ${cups.map((x) => esc(x.name)).join(', ')}. A cup run is money and reputation, and sometimes the only trophy you can win.`,
      );
    rows.push(esc(FM.Reg.describe(c.comp).join(' ')));
    rows.push(
      'The board judges you on its objective for the season; the fans on style and results; the players on playing time. Everything on <b>Home</b> comes back to those three.',
    );
    UI.sheet(
      `<div style="line-height:1.6">${rows.map((t) => `<p style="margin:0 0 10px">${t}</p>`).join('')}</div><div class="tiny dim">Skippable, and it is always under Help.</div>`,
      { title: 'How this world works' },
    );
  };
  UI.acts.primer = () => UI.primer();
  let tutStep = 0;
  const tutHTML = (i) => {
    const [, body] = TUT[i];
    return `<div style="line-height:1.6">${body}</div>
      <div class="row" style="gap:6px;justify-content:center;margin:14px 0 4px">${TUT.map((_, k) => `<span style="width:7px;height:7px;border-radius:50%;background:${k === i ? 'var(--acc)' : 'var(--line2)'}"></span>`).join('')}</div>
      <div class="actions" style="margin-top:10px"><div class="row" style="gap:8px">${i > 0 ? '<button class="btn grow" data-act="tutBack">Back</button>' : '<button class="btn grow" data-act="tutSkip">Skip</button>'}<button class="btn pri grow" data-act="${i === TUT.length - 1 ? 'tutSkip' : 'tutNext'}">${i === TUT.length - 1 ? 'Start playing' : 'Next'}</button></div></div>`;
  };
  UI.tutorial = function (i = 0) {
    tutStep = i;
    const open = document.querySelector('.sheet-wrap[data-tut]');
    if (open) {
      open.querySelector('.sh-body').innerHTML = tutHTML(i);
      open.querySelector('.sh-head .h2').textContent = TUT[i][0];
      return;
    }
    const w = UI.sheet(tutHTML(i), {
      title: TUT[i][0],
      onClose: () => set('touchline.tutorial', 'done'),
    });
    w.dataset.tut = '1';
  };
  UI.acts.tutNext = () => UI.tutorial(Math.min(TUT.length - 1, tutStep + 1));
  UI.acts.tutBack = () => UI.tutorial(Math.max(0, tutStep - 1));
  UI.acts.tutSkip = () => UI.closeSheet();
  UI.acts.tutReplay = () => {
    UI.closeAllSheets();
    set('touchline.tips', '[]');
    set('touchline.tutorial', '');
    UI.toast('The tips will show again as you go');
    UI.render();
  };
  // ---------------- First-time tips ----------------
  // Short tips that point at the real button, each shown once the first time the screen it is about is up. They sit over the
  // screen without blocking it, and go with a tap anywhere else.
  const TIPS = [
    [
      'home',
      'home',
      '.hero .play',
      '<b>Continue</b> plays forward until something needs you, so nothing slips past. <b>One day</b> moves a single day.',
    ],
    [
      'more',
      'home',
      '#nav-more',
      'Scouting, Nations, the Club (staff, finances, press) and Settings are under <b>More</b>.',
    ],
    [
      'squad',
      'squad',
      '[data-act=sqSheet]',
      'Tap a player for his profile. <b>Sort &amp; filter</b> finds anyone fast.',
    ],
    [
      'transfers',
      'transfers',
      'main .chips',
      "Deals happen in the transfer windows (free agents can be signed any time), and every signing needs a registration place under your league's rules.",
    ],
  ];
  const tipsDone = () => {
    try {
      return JSON.parse(get('touchline.tips') || '[]');
    } catch (e) {
      return [];
    }
  };
  UI.tipOff = () => get('touchline.tutorial') === 'done' && !get('touchline.tips');
  // Plain words for the terms many football fans do not know: a "?" beside the term (UI.term) opens a short explanation
  // over whatever is on screen, and Settings lists them all
  const TERMS = {
    xg: [
      'xG (expected goals)',
      'How good the chances were. Each shot is worth between 0 and 1: its chance of being scored. A side with 2.0 xG made chances that usually bring two goals.',
    ],
    press: ['Pressing', 'How high up the pitch your side tries to win the ball back. A high press means more running.'],
    rest: ['Rest defence', 'The players who stay back while you attack, ready for a counter-attack.'],
    invfb: ['Inverted full-backs', 'Full-backs who move into midfield, not up the wing, when your side has the ball.'],
    fam: ['Familiarity', 'How well the players know this way of playing. It grows as you use it and in pre-season.'],
    homegrown: [
      'Homegrown',
      'A player who spent three seasons at clubs of a country between the ages of 15 and 21. Some leagues save squad places for them.',
    ],
    permit: [
      'Work permit',
      'Permission to play in a country. In Britain a player from abroad usually earns it with international games and club minutes.',
    ],
    precontract: [
      'Pre-contract',
      'A player in the last season of his deal agrees now to join you in the summer, with no fee to pay.',
    ],
    wageshare: [
      'Wage share',
      'A loaned player keeps his wage. This is the part your club pays; his own club pays the rest, and may refuse if your part is too small.',
    ],
    release: ['Release clause', 'A fee written into a contract. A club that pays it cannot be turned down.'],
    sellon: ['Sell-on clause', 'The selling club gets a share of the fee the next time the player is sold.'],
  };
  UI.TERMS = TERMS;
  UI.term = (k) =>
    `<button class="qmark" data-act="term" data-k="${k}" aria-label="What is ${TERMS[k][0]}?"><span aria-hidden="true">?</span></button>`;
  UI.acts.term = (d) => {
    UI.hideTip();
    const t = TERMS[d.k],
      app = document.getElementById('app');
    if (!t || !app) return;
    const b = document.createElement('div');
    b.className = 'tipbubble termbubble';
    b.setAttribute('role', 'status');
    b.innerHTML = `<div><b>${t[0]}.</b> ${t[1]}</div><button class="btn sm pri" data-act="termOk">Got it</button>`;
    app.appendChild(b);
  };
  UI.acts.termOk = () => UI.hideTip();
  UI.acts.termList = () =>
    UI.sheet(
      Object.values(TERMS)
        .map(
          ([n, x]) =>
            `<div class="card flat"><div class="b">${n}</div><div class="small muted" style="margin-top:4px;line-height:1.5">${x}</div></div>`,
        )
        .join(''),
      { title: 'Football terms' },
    );
  UI.hideTip = () => document.querySelectorAll('.tipbubble').forEach((e) => e.remove());
  UI.acts.tipOk = (d) => {
    set('touchline.tips', JSON.stringify([...new Set([...tipsDone(), d.k])]));
    UI.hideTip();
  };
  UI.showTips = function () {
    UI.hideTip();
    if (UI.tipOff() || !FM.S || !FM.S.user || document.querySelector('.sheet-wrap, #matchOv, .simov')) return;
    const seen = tipsDone();
    const app = document.getElementById('app');
    for (const [k, tab, sel, text] of TIPS) {
      if (seen.includes(k) || tab !== UI.tab) continue;
      const el = document.querySelector(sel);
      if (!el || !app) continue;
      // (the home tip names the button that is on screen: Continue on a day with no match, MATCHDAY on a match day)
      const said =
        k === 'home' && /matchday/i.test(el.textContent || '')
          ? '<b>MATCHDAY</b> opens the match: watch it live or take the result. <b>Skip days</b> moves on without playing it.'
          : text;
      const b = document.createElement('div');
      b.className = 'tipbubble';
      b.innerHTML = `<div>${said}</div><button class="btn sm pri" data-act="tipOk" data-k="${k}">Got it</button>`;
      app.appendChild(b);
      return;
    }
  };
  UI.afterRender = () => setTimeout(UI.showTips, 400);
  // After a new career begins (never on loading a save, never twice)
  const mount = UI.mount;
  UI.mount = function () {
    // the welcome comes first; the season preview stays a tap away on Home instead of opening over it
    if (UI._newCareer && FM.S && FM.S.user) FM.S.user.previewSeen = true;
    const r = mount.apply(this, arguments);
    // (a new career gets the tips as each screen comes up, not a wall of text over the buttons)
    UI._newCareer = false;
    return r;
  };

  // ---------------- Error log ----------------
  const LOG = 'touchline.errors';
  const readLog = () => {
    try {
      return JSON.parse(get(LOG) || '[]');
    } catch (e) {
      return [];
    }
  };
  let told = false;
  const record = (kind, msg, stack) => {
    try {
      const a = readLog(),
        m = String(msg || 'Unknown error').slice(0, 300),
        last = a[a.length - 1];
      if (last && last.m === m) last.n = (last.n || 1) + 1;
      else
        a.push({
          t: Date.now(),
          k: kind,
          m,
          s: String(stack || '')
            .split('\n')
            .slice(0, 5)
            .join('\n')
            .slice(0, 600),
        });
      set(LOG, JSON.stringify(a.slice(-20)));
      if (!told && UI.toast && document.getElementById('app')) {
        told = true;
        UI.toast('Something went wrong. It is logged: Club → Settings → Report a problem sends it.', 4200);
      }
    } catch (e) {
      /* the log itself must never throw */
    }
  };
  window.addEventListener('error', (e) => {
    if (e.message) record('error', e.message, e.error && e.error.stack);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    record('promise', (r && r.message) || r, r && r.stack);
  });
  UI.errorLog = readLog;
  UI.errorText = () =>
    readLog()
      .map(
        (x) =>
          `${new Date(x.t).toISOString().slice(0, 16).replace('T', ' ')} ${x.k}${x.n > 1 ? ` ×${x.n}` : ''}: ${x.m}${x.s ? '\n  ' + x.s.split('\n').join('\n  ') : ''}`,
      )
      .join('\n');
  UI.helpExtras = () => {
    const n = readLog().length;
    return `<button class="btn sm block" style="margin-top:8px" data-act="primer">How this world works</button><button class="btn sm block" style="margin-top:8px" data-act="termList">Football terms</button><button class="btn sm block" style="margin-top:8px" data-act="tutReplay">Show the tips again</button>${n ? `<div class="row small" style="margin-top:10px"><span class="grow dim">${n} error${n > 1 ? 's' : ''} logged on this device; the problem report includes them</span><button class="btn sm" data-act="errLogClear">Clear</button></div>` : ''}`;
  };
  UI.acts.errLogClear = () => {
    set(LOG, '[]');
    UI.render();
  };
  const diagnostics = UI.diagnostics;
  UI.diagnostics = async function () {
    const base = await diagnostics.apply(this, arguments),
      log = UI.errorText();
    return log ? `${base}\n\nErrors logged on this device:\n${log}` : base;
  };
})();

// The bottom bar's height, as it is on this screen (a notch, a larger text size, a wrapped label): the page leaves exactly that room
// at the foot of the scroll, so the last card, the tip card and the full-time summary are never hidden behind the navigation
(function () {
  let queued = false;
  const fit = () => {
    queued = false;
    try {
      const nav = document.querySelector('.nav');
      if (nav && nav.offsetHeight) document.documentElement.style.setProperty('--nav-h', nav.offsetHeight + 'px');
    } catch (e) {
      /* (no document: nothing to measure) */
    }
  };
  const soon = () => {
    if (queued || typeof requestAnimationFrame !== 'function') return;
    queued = true;
    requestAnimationFrame(fit);
  };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  window.addEventListener('resize', soon);
  window.addEventListener('orientationchange', soon);
  const start = () => {
    const app = document.getElementById('app');
    if (app && typeof MutationObserver === 'function')
      new MutationObserver(soon).observe(app, { childList: true, subtree: true });
    soon();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
