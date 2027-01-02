// UI shell: components, sheets, navigation, save/load, title + new-career flow.
(function () {
  const FM = window.FM,
    U = FM.U,
    D = FM.D,
    W = FM.W;
  const UI = (FM.UI = {
    tab: 'home',
    sub: { squad: 'list', scout: 'scouts', league: null, club: 'overview', feed: 'club' },
    acts: {},
  });
  const esc = U.esc;
  const $ = (s, r = document) => r.querySelector(s);

  // ---------------- Components ----------------
  const C = (UI.C = {});
  // Club badge in the club's own two colours: a shape and a pattern picked from its id (the same every time).
  // 4 shapes × 11 patterns; on busy patterns the initials get a dark outline so they stay readable.
  const CREST_SHAPES = [
    'M20 1.5 L38 7.5 V22 C38 34 29 41 20 44.5 C11 41 2 34 2 22 V7.5 Z', // classic shield
    'M20 4 A19 19 0 1 1 19.99 4 Z', // round badge
    'M3 3 H37 V20 C37 33 28 40 20 44.5 C12 40 3 33 3 20 Z', // flat-topped heater
    'M6 2 H34 Q38 2 38 6 V31 Q38 35 34 37.5 L20 44.5 L6 37.5 Q2 35 2 31 V6 Q2 2 6 2 Z', // rounded plaque
    'M20 1.5 L37 10 V32 L20 44.5 L3 32 V10 Z', // hexagon
    'M20 1.5 L38 23 L20 44.5 L2 23 Z', // lozenge
    'M20 1.5 C32 1.5 38 12 38 24 C38 36 30 44.5 20 44.5 C10 44.5 2 36 2 24 C2 12 8 1.5 20 1.5 Z', // oval
    'M3 5 Q11 1.5 20 5 Q29 1.5 37 5 V24 C37 35 28 41 20 44.5 C12 41 3 35 3 24 Z', // scalloped-top shield
  ];
  const CREST_PATTERNS = [
    [(c) => `<path d="M20 2 L37 8 V16 H3 V8Z" fill="${c}"/>`, false], // top band
    [
      (c) =>
        `<rect x="10" y="0" width="6" height="46" fill="${c}"/><rect x="24" y="0" width="6" height="46" fill="${c}"/>`,
      true,
    ], // twin stripes
    [(c) => `<path d="M3 30 L37 10 V18 L3 38Z" fill="${c}"/>`, true], // sash
    [(c) => `<rect x="20" y="0" width="20" height="46" fill="${c}"/>`, true], // halves
    [
      (c) =>
        `<rect y="6" width="40" height="6" fill="${c}"/><rect y="18" width="40" height="6" fill="${c}"/><rect y="30" width="40" height="6" fill="${c}"/>`,
      true,
    ], // hoops
    [(c) => `<rect width="20" height="23" fill="${c}"/><rect x="20" y="23" width="20" height="23" fill="${c}"/>`, true], // quarters
    [
      (c) => [5, 12.5, 20, 27.5, 35].map((x) => `<rect x="${x - 1}" width="2" height="46" fill="${c}"/>`).join(''),
      true,
    ], // pinstripes
    [(c) => `<rect x="14" width="12" height="46" fill="${c}"/>`, true], // centre stripe
    [(c) => `<rect x="16" width="8" height="46" fill="${c}"/><rect y="17" width="40" height="8" fill="${c}"/>`, true], // cross
    [(c) => `<path d="M0 4 L20 20 L40 4 V13 L20 29 L0 13Z" fill="${c}"/>`, true], // chevron
    [(c) => `<rect y="35" width="40" height="11" fill="${c}"/>`, false], // bottom band
    [(c) => `<path d="M-6 30 L30 -6 M-6 44 L44 -6 M6 52 L52 6" stroke="${c}" stroke-width="6" fill="none"/>`, true], // diagonal stripes
    [
      (c) =>
        [0, 1, 2, 3]
          .flatMap((r) =>
            [0, 1, 2, 3]
              .filter((k) => (r + k) % 2 === 0)
              .map((k) => `<rect x="${k * 10}" y="${r * 11.5}" width="10" height="11.5" fill="${c}"/>`),
          )
          .join(''),
      true,
    ], // chequers
    [(c) => `<path d="M0 6 L34 46 M40 6 L6 46" stroke="${c}" stroke-width="6" fill="none"/>`, true], // saltire
    [(c) => `<path d="M0 0 H40 L0 46Z" fill="${c}"/>`, true], // split on the diagonal
    [(c) => `<circle cx="20" cy="25" r="16" fill="none" stroke="${c}" stroke-width="4"/>`, true], // target
    [(c) => `<path d="M0 8 L20 22 L40 8 V14 L20 28 L0 14Z M0 24 L20 38 L40 24 V30 L20 44 L0 30Z" fill="${c}"/>`, true], // double chevron
    [
      (c) =>
        `<rect y="0" width="40" height="13" fill="${c}"/><rect y="13" width="40" height="2" fill="#fff" opacity=".5"/>`,
      false,
    ], // chief with a fine line
  ];
  // Emblems in the middle of a crest (no lettering): drawn around (20, 25), inside every shape
  const CREST_EMBLEMS = [
    (f, bg) =>
      `<circle cx="20" cy="25" r="6.2" fill="${f}"/><path d="M20 21.3 L23.4 23.8 L22.1 27.8 H17.9 L16.6 23.8 Z" fill="${bg}"/>`, // ball
    (f) =>
      `<path d="M20 17.5 L22.3 22.6 L27.8 23.1 L23.6 26.7 L24.9 32.1 L20 29.2 L15.1 32.1 L16.4 26.7 L12.2 23.1 L17.7 22.6 Z" fill="${f}"/>`, // star
    (f) => `<path d="M13 30.5 L13.8 21 L17.3 24.6 L20 19 L22.7 24.6 L26.2 21 L27 30.5 Z" fill="${f}"/>`, // crown
    (f) => `<path d="M14 31 V21.5 H16.4 V23.6 H18.6 V21.5 H21.4 V23.6 H23.6 V21.5 H26 V31 Z" fill="${f}"/>`, // tower
    (f) => `<path d="M20 18 L26.5 25 L20 32 L13.5 25 Z" fill="${f}"/>`, // diamond
    (f, bg) => `<circle cx="20" cy="25" r="6.5" fill="${f}"/><circle cx="20" cy="25" r="3.2" fill="${bg}"/>`, // ring
    // themed ones, chosen from a club's nickname and town (see crestEmblem)
    (f) =>
      `<ellipse cx="20" cy="28.6" rx="5" ry="3.8" fill="${f}"/><circle cx="14.3" cy="23.2" r="2" fill="${f}"/><circle cx="18" cy="20.3" r="2.1" fill="${f}"/><circle cx="22" cy="20.3" r="2.1" fill="${f}"/><circle cx="25.7" cy="23.2" r="2" fill="${f}"/>`, // paw
    (f) =>
      `<path d="M20 31.5 L9.5 22 L14.5 21.2 L20 26 L25.5 21.2 L30.5 22 Z" fill="${f}"/><circle cx="20" cy="20.2" r="2.1" fill="${f}"/>`, // wings
    (f) =>
      `<circle cx="20" cy="19" r="1.9" fill="none" stroke="${f}" stroke-width="1.3"/><rect x="19.2" y="21" width="1.6" height="10.5" fill="${f}"/><rect x="16" y="22.6" width="8" height="1.5" fill="${f}"/><path d="M12.5 26 Q14 32.5 20 32.5 Q26 32.5 27.5 26 L25.2 27.4 Q24 30.6 20 30.6 Q16 30.6 14.8 27.4 Z" fill="${f}"/>`, // anchor
    (f) =>
      `<path d="M20 17.5 L26.5 25 H22.8 L27 31 H13 L17.2 25 H13.5 Z" fill="${f}"/><rect x="19" y="31" width="2" height="3.2" fill="${f}"/>`, // tree
    (f) =>
      `<g transform="rotate(45 20 25)"><rect x="19.2" y="17" width="1.6" height="16" fill="${f}"/><rect x="16.5" y="17" width="7" height="3.2" fill="${f}"/></g><g transform="rotate(-45 20 25)"><rect x="19.2" y="17" width="1.6" height="16" fill="${f}"/><rect x="16.5" y="17" width="7" height="3.2" fill="${f}"/></g>`, // crossed hammers
    (f) =>
      `<circle cx="20" cy="25" r="3.6" fill="${f}"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="19.2" y="17.6" width="1.6" height="3" fill="${f}" transform="rotate(${a} 20 25)"/>`).join('')}`, // sun
    (f) =>
      `<path d="M20 17.5 V28 H13.5 Z" fill="${f}"/><path d="M21.5 20.5 V28 H27 Z" fill="${f}"/><path d="M12 29.2 H28 L25 33 H15 Z" fill="${f}"/>`, // sailing boat
    (f) => `<path d="M9.5 31 L17 19 L21.2 26 L24.2 22 L30.5 31 Z" fill="${f}"/>`, // mountains
    (f) =>
      `<path d="M10.5 24.5 q3.2 -4 6.4 0 t6.4 0 t6.4 0" fill="none" stroke="${f}" stroke-width="2"/><path d="M10.5 30 q3.2 -4 6.4 0 t6.4 0 t6.4 0" fill="none" stroke="${f}" stroke-width="2"/>`, // waves
  ];
  // The emblem a club's own identity suggests: its nickname first (animals, trades, the sea), then its town; clubs with
  // neither take one by chance of their id. Indexes follow CREST_EMBLEMS.
  const EMBLEM_WORDS = [
    [
      6,
      /lion|leon|leone|löwe|leão|leões|wolf|wolves|lobo|wölfe|lupi|loup|bear|oso|bär|tiger|tigre|jaguar|panther|puma|fox|badger|otter|ulv|bjørn|orso|ours|lynx|cat\b/i,
    ],
    [
      7,
      /eagle|águila|aguia|águia|adler|aquil|aigle|falcon|halc|falke|falco|faucon|hawk|kestrel|heron|swan|cygne|cisne|crane|phoenix|dove|owl|ørn|örn|gaviõ|cigogne|stork/i,
    ],
    [
      8,
      /mariner|marin|sailor|pirate|corsair|fisher|fischer|harbour|dock|marinero|marinheiro|corsari|schiffer|pêcheur/i,
    ],
    [9, /forest|forester|oak|stag|deer|venado|veado|hirsch|cerf|cervi|rams?\b|ram\b|elk|elge/i],
    [
      10,
      /miner|minero|mineiro|minatori|mineur|bergleute|knappen|ironmen|smith|schmied|forgeron|fabbri|kovář|steel|hammer|forge/i,
    ],
    [11, /\bsun\b|sol\b|soleil|sonne|sole\b|sonnen/i],
    [1, /star|estrella|stella|stern|etoile|étoile|stjerne/i],
  ];
  const crestEmblem = (club, h) => {
    const nick = club.nick || '';
    for (const [i, re] of EMBLEM_WORDS) if (re.test(nick)) return i;
    const town = `${club.city || ''} ${club.name || ''}`;
    if (/sea|mouth|haven|port\b|mar\b|mer\b|coast|bay|harbour|beach|playa|praia|strand|havn/i.test(town))
      return h % 2 ? 14 : 8;
    if (/mount|monte|berg|alp|highland|peak|sierra|serra|montagne|hegy|gora/i.test(town)) return 13;
    return Math.floor(h / 97) % CREST_EMBLEMS.length;
  };
  const lum = (hex) => {
    const c = String(hex).replace('#', '');
    return (
      (parseInt(c.substr(0, 2), 16) * 299 + parseInt(c.substr(2, 2), 16) * 587 + parseInt(c.substr(4, 2), 16) * 114) /
      1000
    );
  };
  let crestN = 0;
  // (a club can carry its own design, club.crest = [shape, pattern, emblem] with -1 for the automatic one; the editor's
  // pickers need the numbers of each)
  C.CREST_COUNTS = { shapes: CREST_SHAPES.length, patterns: CREST_PATTERNS.length, emblems: CREST_EMBLEMS.length };
  const pick = (own, list, auto) => (Number.isInteger(own) && own >= 0 ? own % list.length : auto);
  C.crest = function (club, size = 36) {
    if (!club) return '';
    const [c1, c2] = club.colors,
      h = U.hash(club.id),
      own = club.crest || [],
      shape = CREST_SHAPES[pick(own[0], CREST_SHAPES, h % CREST_SHAPES.length)],
      [pattern, busy] = CREST_PATTERNS[pick(own[1], CREST_PATTERNS, (h >>> 3) % CREST_PATTERNS.length)],
      emblem = CREST_EMBLEMS[pick(own[2], CREST_EMBLEMS, crestEmblem(club, h))];
    // every crest its own clip: a shared id breaks the clipping when the first copy sits in a hidden part of the page
    const id = `cl${++crestN}`;
    // a depth to the badge: a soft light from the top left, a dark or light edge by the base colour, and (on about two crests in
    // three) a fine inner border in the second colour; shapes and patterns come from different parts of the club's hash so they
    // pair freely
    const light = lum(c1) > 150,
      edge = light ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.6)',
      inner = Math.abs(lum(c1) - lum(c2)) > 60 ? c2 : edge,
      bordered = (h >>> 5) % 3 !== 0;
    // the emblem in the second colour (or the colour that reads on the first), on a disc of the main colour over a
    // busy pattern so stripes never cross it; too small to see under 20 px
    const ink = Math.abs(lum(c1) - lum(c2)) > 60 ? c2 : U.ink(c1);
    const mark = size < 20 ? '' : `${busy ? `<circle cx="20" cy="25" r="9" fill="${c1}"/>` : ''}${emblem(ink, c1)}`;
    // drawn a touch inside the frame so the border is never cut off at the edge
    const gloss = size < 20 ? '' : `<rect width="40" height="46" fill="url(#${id}g)"/>`;
    const border =
      bordered && size >= 20
        ? `<path d="${shape}" transform="translate(20 23) scale(.84) translate(-20 -23)" fill="none" stroke="${inner}" stroke-width="1" opacity=".85"/>`
        : '';
    return `<svg class="crest" data-club="${esc(club.id)}" width="${size}" height="${Math.round(size * 1.15)}" viewBox="0 0 40 46"><defs><clipPath id="${id}"><path d="${shape}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient></defs><g transform="translate(1 1.15) scale(0.95)"><g clip-path="url(#${id})"><rect width="40" height="46" fill="${c1}"/>${pattern(c2)}${mark}${gloss}</g>${border}<path d="${shape}" fill="none" stroke="${edge}" stroke-width="1.5"/></g></svg>`;
  };
  C.stars = function (lo, hi = lo, pot = null) {
    const a = (Math.round(lo * 2) / 2 / 5) * 100,
      b = (Math.round(hi * 2) / 2 / 5) * 100;
    const p = pot != null ? (Math.round(pot * 2) / 2 / 5) * 100 : b;
    return `<span class="stars" style="background:linear-gradient(90deg,var(--gold) ${a}%,color-mix(in srgb,var(--gold) 55%,transparent) ${a}% ${Math.max(b, a)}%,color-mix(in srgb,var(--gold) 28%,transparent) ${Math.max(b, a)}% ${Math.max(p, b)}%,color-mix(in srgb,var(--ink3) 50%,transparent) ${Math.max(p, b)}%);-webkit-background-clip:text;background-clip:text;color:transparent" role="img" aria-label="${Math.round(lo * 2) / 2} out of 5 stars">★★★★★</span>`;
  };
  // His rating in stars against the league you manage in (no numbers): a scouted player's is a range.
  C.playerOverall = function (p) {
    const v = FM.Scouting.view(p);
    if (v.own) return `${W.stars(p.ca, p.pos)}★`;
    if (!v.ca) return '?';
    const lo = W.stars(v.ca[0], p.pos),
      hi = W.stars(v.ca[1], p.pos);
    return lo === hi ? `${lo}★` : `${lo}–${hi}★`;
  };
  // Stars for an ability value, as text ("3.5★")
  C.starText = (ca, pos) => `${W.stars(ca, pos)}★`;
  // Overall at each position he can play (his own first), when his attributes are known
  C.posOveralls = function (p) {
    if (p.pos === 'GK') return '';
    return W.positionTable(p, 0.8)
      .map(
        (x) =>
          `${x.t === p.pos ? W.posLabel(p) : W.altLabel(p, x.t)} ${C.starText(x.ovr, x.t)}${x.fam === 'natural' ? '' : ` (${x.fam})`}`,
      )
      .join(' · ');
  };
  C.playerStars = function (p) {
    const v = FM.Scouting.view(p);
    if (v.own) return C.stars(W.stars(p.ca, p.pos), W.stars(p.ca, p.pos), W.stars(p.pa, p.pos));
    if (!v.ca) return `<span class="dim small b">? ? ?</span>`;
    return C.stars(W.stars(v.ca[0], p.pos), W.stars(v.ca[1], p.pos), v.pa ? W.stars(v.pa[1], p.pos) : null);
  };
  // A player's name that opens his profile when tapped (text: what to show, his short name by default)
  C.pname = (p, text) =>
    p
      ? `<span class="tap pname" data-act="player" data-id="${p.id}">${esc(text != null ? text : W.short(p))}</span>`
      : '—';
  C.pos = (p) => `<span class="pos ${D.POS_GROUP[p.pos]}">${W.posLabel(p)}</span>`;
  // His flag, and a smaller one beside it for a second nationality he is eligible for
  C.flags = (p) => {
    const mine = (FM.Intl && FM.Intl.nationOf(p)) || p.nat,
      other = mine === p.nat ? p.nat2 : p.nat;
    return (
      C.flag(mine) +
      (p.nat2 && D.NATIONS[other] && (!FM.Intl || FM.Intl.uncapped(p)) // (capped: tied to his nation, so no second flag)
        ? `<span class="flag2" title="Also eligible for ${esc(D.NATIONS[other].name)}">${C.flag(other)}</span>`
        : '')
    );
  };
  // Northern Ireland has no flag emoji (it would show the UK's): the Ulster Banner is drawn instead, wherever a flag sits in
  // a screen (plain-text places, like a news story or a drop-down list, keep the emoji)
  const ULSTER =
    '<svg class="flagsvg" viewBox="0 0 30 20" width="1.35em" height="0.9em" aria-hidden="true" style="vertical-align:-0.12em"><rect width="30" height="20" fill="#fff"/><path d="M0 8.4h30v3.2H0zM13.4 0h3.2v20h-3.2z" fill="#c8102e"/><circle cx="15" cy="10" r="4.6" fill="#fff"/><path d="M15 6.1l1.1 2.2 2.4.1-1.9 1.5.7 2.4-2.3-1.4-2.3 1.4.7-2.4-1.9-1.5 2.4-.1z" fill="#c8102e"/><circle cx="15" cy="10.2" r="1" fill="#fff"/></svg>';
  // Catalonia (the Senyera) and the Basque Country (the Ikurriña) have no flag emoji either
  const flagSvg = (label, body) =>
    `<svg class="flagsvg" viewBox="0 0 30 20" width="1.35em" height="0.9em" aria-hidden="true" data-flag="${label}" style="vertical-align:-0.12em">${body}</svg>`;
  const SENYERA = flagSvg(
    'Catalonia',
    '<rect width="30" height="20" fill="#fcdd09"/><path d="M0 2.2h30M0 6.7h30M0 11.1h30M0 15.6h30" stroke="#da121a" stroke-width="2.2"/>',
  );
  const IKURRINA = flagSvg(
    'Basque Country',
    '<rect width="30" height="20" fill="#d52b1e"/><path d="M0 0L30 20M30 0L0 20" stroke="#009b48" stroke-width="2.4"/><path d="M15 0v20M0 10h30" stroke="#fff" stroke-width="2.4"/>',
  );
  C.flag = (nat) =>
    nat === 'NIR'
      ? ULSTER
      : nat === 'CAT'
        ? SENYERA
        : nat === 'EUS'
          ? IKURRINA
          : D.NATIONS[nat]
            ? D.NATIONS[nat].flag
            : '🏳️';
  // The manager's avatar (older careers without one get a neutral face)
  C.avatar = (user, size = 40) => {
    const a = (user && user.avatar) || { bg: '#243042' };
    const ini = String((user && user.name) || '')
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
    return `<div class="avatar" style="width:${size}px;height:${size}px;background:${a.bg};font-size:${Math.round(size * 0.4)}px;font-weight:800;color:#fff">${esc(ini)}</div>`;
  };
  C.vcls = (v) => (v >= 16 ? 'v-e' : v >= 13 ? 'v-g' : v >= 9 ? 'v-m' : 'v-p');
  C.fitColor = (f) => (f >= 90 ? 'var(--good)' : f >= 75 ? 'var(--acc2)' : f >= 60 ? 'var(--warn)' : 'var(--bad)');
  C.fit = (f) => `<div class="fitbar"><i style="width:${f}%;background:${C.fitColor(f)}"></i></div>`;
  // Match fitness: bar plus percentage, coloured by how ready he is to start
  // A transfer fee: green for a player coming in, red for one going out (dir null: someone else's deal)
  C.fee = (fee, dir, loan) =>
    `<b style="white-space:nowrap${dir === 'in' ? ';color:var(--good)' : dir === 'out' ? ';color:var(--bad)' : ''}">${fee ? U.money(fee) : loan ? 'Loan' : 'Free'}</b>`;
  C.fitTag = (f) => {
    f = Math.round(f);
    return `<span class="fitw" title="Match fitness">${C.fit(f)}<span style="color:${C.fitColor(f)}">${f}%</span></span>`;
  };
  C.form = (form) => `<div class="formdots">${form.map((r) => `<i class="f${r}">${r}</i>`).join('')}</div>`;
  C.rating = (r) =>
    `<span class="pill" style="color:${r >= 7.5 ? 'var(--good)' : r >= 6.5 ? 'var(--ink)' : 'var(--bad)'};font-weight:800">${r.toFixed(1)}</span>`;
  C.radar = function (p, approx = false, size = 220) {
    const axes = p.pos === 'GK' ? D.RADAR_GK : D.RADAR;
    const keys = Object.keys(axes),
      n = keys.length,
      cx = size / 2,
      cy = size / 2,
      R = size / 2 - 30;
    const pt = (i, v) => {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
      return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v];
    };
    let g = '';
    [0.25, 0.5, 0.75, 1].forEach(
      (f) =>
        (g += `<polygon points="${keys.map((_, i) => pt(i, f).join(',')).join(' ')}" fill="none" stroke="var(--line)" stroke-width="1"/>`),
    );
    keys.forEach((_, i) => {
      const [x, y] = pt(i, 1);
      g += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="var(--line)"/>`;
    });
    const vals = keys.map((k) => U.avg(axes[k], (a) => FM.Scouting.noisy(p, a)) / 20); // (as he is read: a player you do not know fully is blurred)
    const poly = vals.map((v, i) => pt(i, v).join(',')).join(' ');
    const labels = keys
      .map((k, i) => {
        const [x, y] = pt(i, 1.22);
        return `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--ink2)">${k}</text>`;
      })
      .join('');
    return `<svg viewBox="-36 0 ${size + 72} ${size}" width="100%" style="max-width:${size + 72}px;display:block;margin:auto">${g}<polygon points="${poly}" fill="color-mix(in srgb, var(--acc) 30%, transparent)" stroke="var(--acc)" stroke-width="2" ${approx ? 'stroke-dasharray="4 3" style="filter:blur(1.2px)"' : ''}/>${labels}</svg>`;
  };
  C.bar = (v, color) =>
    `<div class="bar"><i style="width:${U.clamp(v, 0, 100)}%;${color ? 'background:' + color : ''}"></i></div>`;
  C.moodColor = (v) => (v >= 65 ? 'var(--good)' : v >= 40 ? 'var(--warn)' : 'var(--bad)');
  // (worked out once for a screen's worth of rows, not once a row)
  let marksFor = null;
  const quotaMarks = (clubId) => {
    if (!marksFor || marksFor.id !== clubId) {
      marksFor = { id: clubId, f: FM.Reg.marks(FM.clubOf(clubId)) };
      Promise.resolve().then(() => (marksFor = null));
    }
    return marksFor.f;
  };
  C.playerRow = function (p, extra = '', right = '') {
    const own = W.ownPlayer(p);
    const [ml, me] = W.moraleLabel(p.morale);
    const tags = [];
    if (own && FM.Matchday && FM.Matchday.captainOf(p.clubId) === p)
      tags.push('<span class="capt-tag" title="Club captain">C</span>');
    if (p.inj) tags.push(`<span class="pill bad" title="${esc(p.inj.type)}">${FM.Injury.weeksLeft(p)}w</span>`);
    else if (own && p.injRisk)
      tags.push(
        `<span class="pill warn" title="Just back from injury: higher risk of a setback">${UI.ico('bandage')}</span>`,
      );
    if (p.susp) tags.push(`<span class="pill warn">${p.susp}</span>`);
    if (p.listed) tags.push(`<span class="pill acc" title="On the transfer list">Listed</span>`);
    if (p.loanListed) tags.push(`<span class="pill acc" title="On the loan list">Loan list</span>`);
    if (p.cupApps && Object.values(p.cupApps).some((c) => c !== p.clubId))
      tags.push(
        `<span class="pill" title="Played in a cup for another club this season: he cannot play in it for this one">Cup-tied</span>`,
      );
    if (own && FM.Reg)
      for (const [label, why] of quotaMarks(p.clubId)(p))
        tags.push(`<span class="pill" title="${why}" aria-label="${why}">${label}</span>`);
    if (own && p.unreg)
      tags.push(
        '<span class="pill bad" title="Left off the registered squad: out until the next window closes">Unregistered</span>',
      );
    // a player we have on loan names the club he belongs to
    if (p.loan && W.ownPlayer(p)) {
      const from = FM.S.clubs[p.loan.from];
      tags.push(
        `<span class="pill acc" title="${from ? `On loan from ${esc(from.name)} until the end of the season` : 'On loan'}">Loan${from ? ` · ${esc(from.short || from.name)}` : ''}</span>`,
      );
    }
    const uc = own && W.userClub();
    const nz = FM.Intl && FM.Intl.naturalFor ? FM.Intl.naturalFor(p) : null;
    if (nz)
      tags.push(
        `<span class="pill acc" title="Could be naturalised for the nation you manage: ${nz.ready ? 'qualified' : `${nz.years} of ${U.plural(nz.need, 'year')} served`}">${nz.ready ? 'Naturalise' : `Natur. ${nz.years}/${nz.need}`}</span>`,
      );
    const reg = uc && p.clubId === uc.id ? FM.Reg.tag(p, uc) : null;
    if (reg) tags.push(`<span class="pill" title="${esc(reg.why)}">${esc(reg.label)}</span>`);
    const club = p.clubId ? FM.S.clubs[p.clubId] : null;
    // what is moving his mood, when it is moving it (the biggest reason, with its size)
    const f = own && FM.People ? FM.People.moodFactors(p)[0] : null;
    const why =
      f && (Math.abs(f.d) >= 8 || p.morale <= 50) ? ` · ${esc(f.t)} (${f.d > 0 ? '+' : '−'}${Math.abs(f.d)})` : '';
    return `<div class="prow tap" data-act="player" data-id="${p.id}">${C.pos(p)}<div class="grow"><div class="b prow-name"><span class="ellip" style="min-width:0">${p.clubId && p.no ? `<span class="sqno">${p.no}</span>` : ''}${C.flags(p)} ${esc(W.name(p))}</span>${tags.length ? `<span class="prow-tags">${tags.join(' ')}</span>` : ''}</div><div class="small dim">${W.age(p)} yrs · ${own ? `${UI.moodFace(me)} ${ml}${why}` : club ? esc(club.name) : 'Free agent'}${extra}</div></div><div class="col" style="align-items:flex-end;gap:4px"><div class="row" style="gap:6px">${C.playerStars(p)}${own && Math.round(p.lastGrowth || 0) ? `<span class="tiny b" title="Grown or slipped this season" style="color:${p.lastGrowth > 0 ? 'var(--good)' : 'var(--bad)'}">${p.lastGrowth > 0 ? '▲' : '▼'}</span>` : ''}</div>${own ? C.fitTag(p.fitness) : ''}${right}</div></div>`;
  };
  C.heat = function (canvas, grid, cols = 12, rows = 8, color = [61, 200, 255]) {
    const ctx = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height;
    ctx.fillStyle = '#17532d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      if (i % 2) {
        ctx.fillStyle = '#1a5c32';
        ctx.fillRect((i * w) / 10, 0, w / 10, h);
      }
    }
    const max = Math.max(1, ...grid);
    const cw = w / cols,
      ch = h / rows;
    ctx.globalCompositeOperation = 'lighter';
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const v = grid[y * cols + x] / max;
        if (v <= 0.02) continue;
        const g = ctx.createRadialGradient((x + 0.5) * cw, (y + 0.5) * ch, 0, (x + 0.5) * cw, (y + 0.5) * ch, cw * 1.3);
        const hot = v > 0.65 ? [255, 70, 50] : v > 0.35 ? [255, 210, 50] : color;
        g.addColorStop(0, `rgba(${hot.join(',')},${0.25 + v * 0.65})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect((x - 1) * cw, (y - 1) * ch, cw * 3, ch * 3);
      }
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(1, 1, w - 2, h - 2);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(0, h * 0.22, w * 0.14, h * 0.56);
    ctx.strokeRect(w * 0.86, h * 0.22, w * 0.14, h * 0.56);
  };
  // Synthetic heat for a player based on position (for scouting reports)
  C.posHeat = function (p) {
    const g = new Array(96).fill(0);
    const base = {
      GK: [0.05, 0.5],
      CB: [0.22, 0.5],
      FB: [0.35, p.foot === 'Left' ? 0.12 : 0.88],
      DM: [0.4, 0.5],
      CM: [0.52, 0.5],
      AM: [0.65, 0.5],
      WB: [0.4, p.foot === 'Left' ? 0.1 : 0.9],
      WM: [0.55, p.foot === 'Left' ? 0.15 : 0.85],
      W: [0.72, p.foot === 'Left' ? 0.85 : 0.15],
      ST: [0.8, 0.5],
    }[p.pos];
    const spread = 0.12 + (p.attrs.workRate / 20) * 0.12 + (p.attrs.stamina / 20) * 0.06;
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 12; x++) {
        const dx = (x + 0.5) / 12 - base[0],
          dy = (y + 0.5) / 8 - base[1];
        g[y * 12 + x] =
          Math.exp(-(dx * dx) / (2 * spread * spread) - (dy * dy) / (2 * (spread * 1.2) ** 2)) *
          (0.7 + ((U.hash(p.id + x + '' + y) % 100) / 100) * 0.6);
      }
    return g;
  };

  // ---------------- Sheets / toasts ----------------
  UI.sheet = function (html, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    const tid = 'sh-t' + ++sheetN;
    wrap.innerHTML = `<div class="sheet ${opts.full ? 'full' : ''}" role="dialog" aria-modal="true" aria-labelledby="${tid}" tabindex="-1">${opts.full ? '' : '<div class="grab"></div>'}<div class="sh-head"><div class="grow h2 ellip" id="${tid}">${esc(opts.title || '')}</div><button class="icon-btn" data-act="closeSheet" aria-label="Close">✕</button></div><div class="sh-body">${html}</div></div>`;
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) UI.closeSheet();
    });
    wrap._opener = document.activeElement;
    $('#app').appendChild(wrap);
    wrap._opts = opts;
    // keyboard and screen reader users are taken into the sheet (focus returns to where it was when the sheet closes)
    const box = wrap.querySelector('.sheet');
    if (box) box.focus({ preventScroll: true });
    // drag the handle or the title bar down to close it
    let y0 = null,
      dy = 0,
      t0 = 0;
    const move = (e) => {
      if (y0 == null) return;
      dy = Math.max(0, e.clientY - y0);
      box.style.transition = 'none';
      box.style.transform = `translateY(${dy}px)`;
    };
    const end = () => {
      if (y0 == null) return;
      const fast = dy / Math.max(1, performance.now() - t0) > 0.6;
      y0 = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      box.style.transition = '';
      if (dy > 90 || (fast && dy > 30)) UI.closeSheet();
      box.style.transform = '';
    };
    wrap.querySelectorAll('.grab, .sh-head').forEach((h) =>
      h.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
        y0 = e.clientY;
        dy = 0;
        t0 = performance.now();
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
      }),
    );
    return wrap;
  };
  let sheetN = 0;
  // Escape closes the top sheet; Tab stays inside it
  document.addEventListener('keydown', (e) => {
    const all = document.querySelectorAll('.sheet-wrap');
    const top = all[all.length - 1];
    if (!top) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      return UI.closeSheet();
    }
    if (e.key !== 'Tab') return;
    const f = [...top.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(
      (x) => !x.disabled && x.offsetParent !== null,
    );
    if (!f.length) return;
    const first = f[0],
      last = f[f.length - 1],
      at = document.activeElement;
    if (!top.contains(at)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && (at === first || at === top.querySelector('.sheet'))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  });
  UI.closeSheet = function () {
    const all = document.querySelectorAll('.sheet-wrap');
    const last = all[all.length - 1];
    if (last) {
      if (last._opts && last._opts.onClose) last._opts.onClose();
      // it slides away; meanwhile it no longer counts as an open sheet
      last.classList.replace('sheet-wrap', 'sheet-closing');
      const back = last._opener;
      if (back && back.isConnected && typeof back.focus === 'function') back.focus({ preventScroll: true });
      setTimeout(() => last.remove(), 220);
    }
  };
  // A match left unfinished (the app closed or reloaded mid-match) is played to the end when the save opens, from the seed
  // saved at kick-off. This is the full-time screen for it: what happened, and why it is already counted.
  UI.matchLeft = function (m) {
    const S = FM.S,
      r = m.result(),
      [H, A] = m.sides,
      mine = S.user && S.user.clubId,
      us = H.club.id === mine ? 0 : A.club.id === mine ? 1 : -1;
    const g = [r.hg, r.ag],
      verdict = us < 0 ? '' : g[us] > g[1 - us] ? 'You won.' : g[us] < g[1 - us] ? 'You lost.' : 'It was a draw.';
    const name = (id) => (S.players[id] ? FM.W.name(S.players[id]) : 'Unknown');
    const goals = r.goals
      .slice()
      .sort((x, y) => x.min - y.min)
      .map(
        (e) =>
          `<div class="row small" style="gap:8px;padding:3px 0"><span class="dim" style="width:34px">${String(e.min).replace(/'/g, '')}'</span><span class="grow">${esc(name(e.pid))}${e.pen ? ' (pen)' : ''}</span><span class="tiny dim">${esc((e.side === 0 ? H : A).club.name)}</span></div>`,
      )
      .join('');
    UI.sheet(
      `<div class="center" style="padding:6px 0 10px"><div class="small dim">${esc(FM.Season.seasonLabel())}</div><div class="row" style="justify-content:center;gap:12px;align-items:center;margin-top:8px">${C.crest(H.club, 34)}<div class="h1" style="margin:0">${r.hg} – ${r.ag}</div>${C.crest(A.club, 34)}</div><div class="small" style="margin-top:6px">${esc(H.club.name)} v ${esc(A.club.name)}</div>${verdict ? `<div class="b" style="margin-top:6px">${verdict}</div>` : ''}</div>
      ${goals ? `<div class="small b" style="margin-top:8px">Goals</div>${goals}` : '<div class="small dim">No goals.</div>'}
      <div class="tiny dim" style="margin-top:12px;line-height:1.5">The match was not finished when the game closed, so it was played to the end for you, from the same kick-off, and it counts: the table, the board and the supporters have all moved. Leave a match only after full time, or you will find a result you did not see.</div>
      <div class="actions" style="margin-top:12px"><button class="btn pri block" data-act="closeSheet">Continue</button></div>`,
      { title: 'Played while you were away' },
    );
  };
  UI.closeAllSheets = () => document.querySelectorAll('.sheet-wrap').forEach((s) => s.remove());
  UI.refreshSheet = function (html) {
    const all = document.querySelectorAll('.sheet-wrap');
    const last = all[all.length - 1];
    if (last) last.querySelector('.sh-body').innerHTML = html;
  };
  // A short message at the bottom. action ({ label, act, id }): a button on it, for an undo that lasts a few seconds longer.
  UI.toast = function (msg, ms = 2600, action) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    if (action) {
      const b = document.createElement('button');
      b.className = 'tbtn';
      b.textContent = action.label;
      b.dataset.act = action.act;
      if (action.id) b.dataset.id = action.id;
      t.appendChild(b);
      ms = Math.max(ms, 7000);
    }
    $('#app').appendChild(t);
    setTimeout(() => t.remove(), ms);
  };

  // ---------------- Save / load ----------------
  // Storage, versioning and migrations live in save.js (FM.Save)
  UI.slot = 1;
  // On a phone a save is a pass over the whole world (a minute of the main thread's time in a bad case, and a copy of it in memory): the day's
  // saves are put off until two minutes have passed since the last, and the game saves when it goes to the background (force). The state is
  // still packed from what is current when it does.
  const SAVE_EVERY = 120000;
  // Elsewhere, turning a big world into text stops the screen for seconds, so changes made one after another (a few taps on the
  // tactics board) are saved together: after a short quiet, and never later than SAVE_MAX after the first of them. Saved at once
  // when forced (leaving the page, going to the title, "Save now"), and when the simulation worker has the text ready.
  const SAVE_QUIET = 1500,
    SAVE_MAX = 10000;
  let soon = null;
  const dropSoon = () => {
    if (soon) clearTimeout(soon.t);
    soon = null;
  };
  // write what is waiting before the world is swapped for another
  UI.flushSave = () => {
    if (soon && soon.S === FM.S) UI.save(true);
    dropSoon();
  };
  UI.save = function (force) {
    const lite = FM.SimRunner && FM.SimRunner.lowMemory && FM.SimRunner.lowMemory();
    if (lite && force !== true && Date.now() - (UI._lastSave || 0) < SAVE_EVERY) {
      UI._saveDue = true;
      if (!UI._saveT)
        UI._saveT = setTimeout(
          () => {
            UI._saveT = null;
            if (UI._saveDue) UI.save(true);
          },
          Math.max(1000, SAVE_EVERY - (Date.now() - (UI._lastSave || 0))),
        );
      return true;
    }
    const ready = FM.SimRunner && FM.SimRunner.packed && FM.SimRunner.packed.S === FM.S;
    if (!lite && force !== true && !ready) {
      const first = soon && soon.S === FM.S ? soon.first : Date.now();
      dropSoon();
      soon = {
        S: FM.S,
        first,
        t: setTimeout(
          () => {
            const due = soon;
            soon = null;
            if (due && due.S === FM.S) UI.save(true);
          },
          Math.max(0, Math.min(SAVE_QUIET, first + SAVE_MAX - Date.now())),
        ),
      };
      return true;
    }
    // (the worker's text is of the world as the days left it: a change made since means it is packed afresh)
    const changed = soon && soon.S === FM.S;
    dropSoon();
    UI._lastSave = Date.now();
    UI._saveDue = false;
    UI._saves = (UI._saves || 0) + 1;
    if (UI.simBusy) return false; // the world is being simulated elsewhere; it saves when it comes back
    try {
      let pre = FM.SimRunner && FM.SimRunner.takePacked(FM.S);
      if (changed) pre = null;
      FM.Save.write(UI.slot, FM.S, pre).catch((e) => {
        console.warn('save failed', e);
        UI.toast(
          `Could not save: ${(e && e.message) || 'storage full?'} Use Settings → Export save to keep your career.`,
          8000,
        );
      });
      return true;
    } catch (e) {
      console.warn('save failed', e);
      UI.toast('Could not save');
      return false;
    }
  };
  UI.slotMeta = (n) => FM.Save.metaOf(n);
  UI.load = async function (n) {
    UI.flushSave();
    FM.mark('load-start');
    let raw = null;
    try {
      raw = await FM.Save.readParts(n);
    } catch (e) {
      console.warn('save read failed', e);
    }
    if (!raw) {
      // (the title screen lists a slot from its small summary: the save itself can be gone, e.g. cleared storage or a write that
      // ran out of room. Say so rather than doing nothing.)
      // (the title lists a slot from its small summary: the save itself can be gone: cleared storage, or a write that did not finish. Say
      // so on the screen with the way out, not in a toast that is gone in seconds.)
      UI.loadFailed(
        n,
        'finding the save in this device’s storage',
        new Error(
          `Slot ${n} is listed, but there is no save data in it. A write may not have finished, or the browser cleared its storage.`,
        ),
        null,
      );
      return false;
    }
    let step = 'reading the save';
    try {
      // (a big save is 65 MB of text and opens to about 460 MB: the text is let go as soon as it is parsed, and read again from storage if it
      // is needed after that: for a backup before an upgrade, or to export a save that would not open)
      const hold = { raw };
      raw = null;
      FM.mark('load-read');
      const { state, from } = FM.Save.unpack(hold.raw, { holder: hold });
      FM.mark('load-unpacked');
      step = 'rebuilding the world';
      FM.DbImport.restore(state); // the game's clubs and leagues as this world has them (a database's, or the built-in ones)
      NG.db = null;
      FM.S = state;
      step = "the world's history";
      if (FM.Lore) FM.Lore.ensure(); // (a save made before the world's lore existed gets it)
      UI.slot = n;
      step = 'upgrading the save';
      if (from < FM.Save.VERSION) {
        // Keep the original, then write the upgraded save straight away
        await FM.Save.keepBackup(n, await FM.Save.readParts(n));
        UI.save();
        setTimeout(() => UI.toast(`Save upgraded to the latest format (v${from} → v${FM.Save.VERSION})`, 3200), 400);
      }
      if (FM.S.dataNote) {
        // (a fix to the world's data was applied on opening: said once)
        const note = FM.S.dataNote;
        delete FM.S.dataNote;
        setTimeout(() => UI.toast(note, 6000), 900);
      }
      step = 'finishing the day that was in progress';
      FM.mark('load-ready');
      const left = FM.Season.resolveLive();
      if (left) {
        UI.save();
        // (the card waits for the rest of the day to be simulated: shown over the progress layer it would sit blurred behind it)
        const showLeft = () => (UI.simBusy ? setTimeout(showLeft, 250) : UI.matchLeft(left));
        setTimeout(showLeft, 700);
      }
      return true;
    } catch (e) {
      console.warn(`load failed while ${step}`, e);
      if (!raw)
        try {
          raw = await FM.Save.readParts(n);
        } catch (e2) {}
      UI.loadFailed(n, step, e, raw);
      return false;
    }
  };
  // A save that would not open: the reason and the step it failed in on the screen (a silent return to the title hides the cause from
  // the player and from whoever they tell), and what can still be done with it: take the file out, or delete the slot
  UI.loadFailed = function (n, step, e, raw) {
    const why = (e && e.message) || 'unknown error';
    UI._failedLoad = { n, raw, confirm: false };
    UI.sheet(
      `<div class="small" style="line-height:1.5">This save could not be opened. Nothing was changed: it is still in slot ${n}.</div><div class="card"><div class="small b">${esc(why)}</div><div class="tiny dim" style="margin-top:4px">It failed while ${esc(step)}.</div></div><div class="tiny dim" style="line-height:1.5">${raw ? 'Export the save to keep the file (and send it with a problem report), or delete the slot to start again.' : /^finding/.test(step) ? 'There is no file to export. Delete the slot to clear it from the list, or import a save file from Settings.' : 'The save was read but the game could not start it.'}</div><div class="row" style="gap:8px;margin-top:10px">${raw ? '<button class="btn sm grow" data-act="failedExport">Export this save</button>' : ''}<button class="btn sm grow" data-act="failedDelete" id="failed-delete">Delete this save</button></div><button class="btn sm block" style="margin-top:8px" data-act="closeSheet">Close</button>`,
      { title: 'This save could not be opened' },
    );
  };
  UI.acts.failedExport = async () => {
    const f = UI._failedLoad;
    if (!f || !f.raw) return;
    try {
      const bytes = await FM.Save.gzip(f.raw);
      await FM.Native.shareFile({
        bytes,
        name: `touchline-slot${f.n}-unopened.touchline`,
        type: 'application/octet-stream',
        title: 'Touchline save',
        preferShare: matchMedia('(pointer: coarse)').matches,
      });
    } catch (e) {
      UI.toast(`The save could not be exported: ${(e && e.message) || 'unknown error'}`, 5000);
    }
  };
  UI.acts.failedDelete = async () => {
    const f = UI._failedLoad;
    if (!f) return;
    const b = document.getElementById('failed-delete');
    if (!f.confirm) {
      f.confirm = true; // (a second tap confirms)
      if (b) {
        b.textContent = 'Tap again to delete';
        b.classList.add('danger');
      }
      return;
    }
    await FM.Save.remove(f.n);
    UI._failedLoad = null;
    UI.closeAllSheets();
    UI.toast(`Slot ${f.n} deleted`, 2000);
    UI.title();
  };

  // Your club's colours as the app's accent (header ticks, buttons, highlights): the kit colour that reads best on the
  // page (a pale one is darkened on the light theme, a dark one lightened on the dark theme), the more colourful of the
  // two when both read, and white or black for a black-and-white club. Out of work or at the title screen: the default.
  const rgb = (hex) => {
    const c = hex.replace('#', '');
    return [0, 2, 4].map((i) => parseInt(c.substr(i, 2), 16));
  };
  const relLum = (hex) => {
    const [r, g, b] = rgb(hex).map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => (Math.max(relLum(a), relLum(b)) + 0.05) / (Math.min(relLum(a), relLum(b)) + 0.05);
  const toHex = (c) =>
    '#' +
    c
      .map((v) =>
        Math.round(U.clamp(v, 0, 255))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('');
  const mixTo = (hex, to, t) => toHex(rgb(hex).map((v, i) => v + (to[i] - v) * t));
  UI.clubAccent = function (colors, theme) {
    const bg = theme === 'light' ? '#eef1f6' : '#0a0e14',
      toward = theme === 'light' ? [0, 0, 0] : [255, 255, 255];
    const sat = (h) => Math.max(...rgb(h)) - Math.min(...rgb(h));
    const ok = (h) => contrast(h, bg) >= 3;
    const pool = colors.filter((h) => /^#[0-9a-f]{6}$/i.test(h));
    if (!pool.length) return null;
    // the more colourful kit colour that reads; else the most colourful one, brought into range
    const reading = pool.filter(ok).sort((a, b) => sat(b) - sat(a));
    let pick = reading[0] || pool.sort((a, b) => sat(b) - sat(a))[0];
    // a colourless kit (white, black, grey): the end of the scale that reads on this page
    if (sat(pick) < 40) pick = theme === 'light' ? '#111827' : '#f4f6fa';
    // (4.5:1 on the palest card of the theme, not only on the page behind it)
    const card = theme === 'light' ? bg : '#1a2331';
    for (let t = 0.1; contrast(pick, card) < 4.5 && t <= 1; t += 0.1) pick = mixTo(pick, toward, 0.1);
    return pick;
  };
  UI.applyClubTheme = function () {
    const root = document.documentElement,
      club = FM.S && FM.S.user && W.userClub();
    const theme = root.dataset.theme || 'dark',
      off = !!(FM.S && FM.S.settings && FM.S.settings.noClubAccent),
      key = club && !off ? `${club.id}|${theme}|${club.colors.join()}` : '';
    if (UI._themeKey === key) return;
    UI._themeKey = key;
    const acc = club && !off && UI.clubAccent(club.colors, theme);
    if (!acc) {
      root.style.removeProperty('--acc');
      root.style.removeProperty('--acc-ink');
    } else {
      root.style.setProperty('--acc', acc);
      root.style.setProperty('--acc-ink', U.ink(acc));
    }
  };
  UI.applyTheme = function () {
    const t =
      (FM.S && FM.S.settings && FM.S.settings.theme) ||
      (() => {
        try {
          return localStorage.getItem('touchline.theme');
        } catch (e) {
          return null;
        }
      })() ||
      'dark';
    document.documentElement.dataset.theme = t;
    UI.applyClubTheme();
    UI.applyMotion();
  };
  // The in-game reduced-motion switch (the system's own setting is honoured by the stylesheet)
  UI.applyMotion = function () {
    // (the in-game reduced motion switch is gone: the device's own setting is honoured by the stylesheet)
    if (FM.S && FM.S.settings) delete FM.S.settings.reduceMotion;
    document.documentElement.classList.remove('reduce-motion');
  };

  // ---------------- Shell ----------------
  // Five tabs on a phone; Scout, Nations and Club sit behind More (they are still screens of their own, UI.tab 'scout' ...)
  const svg = (d) =>
    `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  // a competition's own name, without its title sponsor (for tight places: cards, pills, objectives, titles)
  UI.cname = (c) => (c && (c.baseName || c.name)) || '';
  // For tight spaces (a pill, a chip, a stat label): the full name when it fits, else the competition's short name (every league
  // and cup has one: ENG1, FA Cup ...). The full name stays in the title and wherever there is room.
  UI.cshort = (c, max = 22) => {
    const n = UI.cname(c);
    return n.length <= max || !c || !c.short ? n : c.short;
  };
  UI.icon = {
    home: svg('<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>'),
    squad: svg('<path d="M8 4l-5 3 2 4 3-1v10h8V10l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>'),
    transfers: svg('<path d="M4 8h14l-3-3M20 16H6l3 3"/>'),
    league: svg('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 20h8"/>'),
    more: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
    gear: svg(
      '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    ),
  };
  const TABS = [
    ['home', UI.icon.home, 'Home'],
    ['squad', UI.icon.squad, 'Squad'],
    ['transfers', UI.icon.transfers, 'Transfers'],
    ['league', UI.icon.league, 'League'],
    ['more', UI.icon.more, 'More'],
  ];
  // the screens More leads to: the tab that lights is More
  const MORE_TABS = ['scout', 'intl', 'club', 'ntsquad'];
  const navOf = (tab) => (MORE_TABS.includes(tab) ? 'more' : tab);
  const SWIPE = ['home', 'squad', 'transfers', 'league'];
  UI.mount = function () {
    if (UI.dropLinks) UI.dropLinks(); // (another career may be opening)
    const app = $('#app');
    app.innerHTML = `<header class="topbar" id="topbar"></header><main id="main"></main><nav class="nav" id="nav">${TABS.map(([k, i, l]) => `<button data-act="tab" data-tab="${k}" id="nav-${k}"><span class="ni">${i}</span><span class="nl">${l}</span></button>`).join('')}</nav>`;
    UI.render();
    // swipe between tabs
    const main = $('#main');
    let sx = 0,
      sy = 0,
      st = 0;
    main.addEventListener(
      'touchstart',
      (e) => {
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
        st = Date.now();
      },
      { passive: true },
    );
    main.addEventListener(
      'touchend',
      (e) => {
        const dx = e.changedTouches[0].clientX - sx,
          dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8 && Date.now() - st < 500) {
          if (e.target.closest('.chips, canvas, input, .noswipe')) return;
          const i = SWIPE.indexOf(UI.tab);
          if (i < 0) return;
          const ni = U.clamp(i + (dx < 0 ? 1 : -1), 0, SWIPE.length - 1);
          if (ni !== i) UI.go(SWIPE[ni], dx < 0 ? 'fromR' : 'fromL');
        }
      },
      { passive: true },
    );
  };
  UI.noClubView = (tab) =>
    `<div class="empty" style="margin-top:12vh;line-height:1.6">${tab === 'squad' ? UI.ico('shirt') : tab === 'transfers' ? UI.ico('repeat') : UI.ico('telescope')}<br><b>${FM.W.hasNationJob() && tab === 'squad' ? 'No club squad: your players are the national team’s.' : `No club, no ${tab === 'squad' ? 'squad' : tab === 'transfers' ? 'transfer market' : 'scouting network'}.`}</b><br>Job offers are on the Home tab — take one and this fills up.<br><button class="btn sm pri" style="margin-top:12px" data-act="tab" data-tab="home">See job offers</button>${
      FM.W.hasNationJob()
        ? `<div class="small dim" style="margin-top:14px">You manage a national team: its ${tab === 'squad' ? 'squad and lineup are' : 'players are'} under International.</div><button class="btn sm" style="margin-top:8px" data-act="goNation">Your national team</button>`
        : ''
    }</div>`;
  // Going to a tab slides it in from the side of the tab you tapped; the same tab again just fades
  UI.go = function (tab, anim) {
    if (!anim) {
      const order = [...SWIPE, 'more', ...MORE_TABS],
        a = order.indexOf(UI.tab),
        b = order.indexOf(tab);
      anim = a < 0 || b < 0 || a === b ? 'fadeIn' : b > a ? 'fromR' : 'fromL';
    }
    UI.tab = tab;
    UI.render(anim);
    $('#main').scrollTop = 0;
  };
  // Where you were: the screen and its sub-tabs, kept on the device for each save slot (not in the save, so moving about
  // never writes the world), and opened again by Continue
  const PLACE = (n) => `touchline-place-${n}`;
  const PLACE_NAMES = {
    home: 'Home',
    squad: 'Squad',
    transfers: 'Transfers',
    league: 'League',
    more: 'More',
    scout: 'Scouting',
    intl: 'International',
    club: 'Club',
    ntsquad: 'National squad',
  };
  let lastPlace = '';
  UI.rememberPlace = function () {
    // (settings is a detour, not where you were)
    if (UI.tab === 'club' && UI.sub.club === 'settings') return;
    const sub = Object.fromEntries(Object.entries(UI.sub).filter(([, v]) => typeof v === 'string'));
    const text = JSON.stringify({ club: FM.S.user.clubId || '', tab: UI.tab, sub });
    if (lastPlace === UI.slot + text) return;
    lastPlace = UI.slot + text;
    try {
      localStorage.setItem(PLACE(UI.slot), text);
    } catch (e) {}
  };
  UI.forgetPlace = function (n) {
    lastPlace = '';
    try {
      localStorage.removeItem(PLACE(n));
    } catch (e) {}
  };
  // Sets the tab and sub-tabs back to where they were and returns their name ('' for home or nothing kept)
  UI.restorePlace = function () {
    UI.tab = 'home';
    let p = null;
    try {
      p = JSON.parse(localStorage.getItem(PLACE(UI.slot)));
    } catch (e) {}
    if (!p || p.club !== (FM.S.user.clubId || '') || !PLACE_NAMES[p.tab] || !UI.screens[p.tab]) return '';
    Object.assign(UI.sub, p.sub);
    UI.tab = p.tab;
    if (p.tab === 'home') return '';
    // (on the tactics board on a match day, say what the board was for)
    const fx = p.tab === 'squad' && p.sub.squad === 'tactics' && W.employed() && FM.Season.userFixture();
    if (fx) return `Picking the XI against ${FM.clubOf(W.isMine(fx.h) ? fx.a : fx.h).name}`;
    const part = p.tab === 'squad' && p.sub.squad !== 'list' ? p.sub.squad : '';
    return PLACE_NAMES[p.tab] + (part ? `, ${part[0].toUpperCase()}${part.slice(1)}` : '');
  };
  UI.acts.goHome = () => {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    UI.go('home');
  };
  UI.render = function (anim) {
    if (UI.hideTip) UI.hideTip(); // (a tip belongs to the screen it was shown on)
    // (the game's screen is not up, say the title screen after a day's simulation finished behind it: nothing to draw)
    if (!document.getElementById('nav-home') || !FM.S || !FM.S.user) return;
    const S = FM.S,
      club = W.userClub();
    UI.applyClubTheme();
    UI.rememberPlace();
    TABS.forEach(([k]) => $('#nav-' + k).classList.toggle('on', k === navOf(UI.tab)));
    const unread = S.news.filter(FM.News.isOpen).length;
    $('#nav-home').querySelector('.badge')?.remove();
    if (unread) $('#nav-home').insertAdjacentHTML('beforeend', `<span class="badge">${unread}</span>`);
    const cal = FM.Season.today();
    const md = !cal
      ? ''
      : cal.type === 'league'
        ? FM.Season.matchdayLabel(cal)
        : cal.type === 'cup'
          ? cal.regional
            ? 'Regional cups'
            : cal.super
              ? 'Super Cups'
              : cal.world
                ? cal.summer
                  ? 'World Club Championship'
                  : 'Intercontinental Cup'
                : cal.stage
                  ? 'Continental night'
                  : 'Cup day'
          : cal.type === 'pre'
            ? `Pre-season ${cal.idx + 1}/${FM.D.PRESEASON_DAYS}`
            : cal.type === 'intl'
              ? 'International break' + (FM.Intl.windowName(cal.tag) ? ' · ' + FM.Intl.windowName(cal.tag) : '')
              : cal.type === 'tourn'
                ? 'Summer finals'
                : cal.stage === 'F'
                  ? 'Playoff final'
                  : cal.stage === 'F2'
                    ? 'Playoff final · 2nd leg'
                    : cal.stage === 'M4'
                      ? 'Playoff final'
                      : /^M/.test(cal.stage)
                        ? 'Playoffs'
                        : 'Playoff semis';
    // On a cup, continental or international day, still show how far the league season has got
    const lc = club && S.comps[club.comp];
    const mdAll =
      cal && cal.type !== 'league' && cal.type !== 'pre' && lc && lc.fixtures
        ? `${md} · MD ${FM.Season.gamesPlayed(club.id)}/${lc.fixtures.length} played`
        : md;
    // (the real date of the day, beside what kind of day it is)
    // (the date today: after a sim by days that stopped on a quiet day it is that day's, before the next day with something on)
    const dt = cal && cal.dn != null && cal.type !== 'pre' ? FM.W.dateText(FM.Season.dnToday()) + ' · ' : '';
    const nt = !club && S.user.nation && S.nteams && S.nteams[S.user.nation];
    $('#topbar').innerHTML = club
      ? `${C.crest(club, 30)}<div class="t-main"><div class="t-title">${esc(club.name)}</div><div class="t-sub">${FM.Season.seasonLabel()} · ${dt}${mdAll}${FM.Season.windowOpen() ? ` · <span style="color:var(--acc)">${UI.windowLabel(true)}</span>` : ''}</div></div><button class="money" data-act="goFinances" aria-label="Finances: balance ${esc(U.money(club.balance))}">${U.money(club.balance)}</button><button class="icon-btn settings-btn ${UI.tab === 'club' && UI.sub.club === 'settings' ? 'on' : ''}" data-act="openSettings" aria-label="Settings" title="Settings">${UI.icon.gear}</button>`
      : `${C.avatar(S.user, 32)}<div class="t-main"><div class="t-title">${esc(S.user.name)}</div><div class="t-sub">${FM.Season.seasonLabel()} · ${dt}${md} · ${nt ? `<span style="color:var(--acc)">${esc(nt.name)} manager</span>` : '<span style="color:var(--warn)">Out of work</span>'}</div></div><button class="icon-btn settings-btn ${UI.tab === 'club' && UI.sub.club === 'settings' ? 'on' : ''}" data-act="openSettings" aria-label="Settings" title="Settings">${UI.icon.gear}</button>`;
    // Squad and scouting belong to a club; out of work they explain themselves instead
    const html = !club && ['squad', 'transfers'].includes(UI.tab) ? UI.noClubView(UI.tab) : UI.screens[UI.tab]();
    $('#main').innerHTML = `<div class="screen ${anim || ''}">${html}</div>`;
    UI.afterRender && UI.afterRender();
  };

  // ---------------- Event delegation ----------------
  // Out of work, only actions that make sense without a club run (anything club-bound — offers, talks, tactics,
  // old feed decisions — would reach for a club that isn't there). A whitelist fails safe: a toast, never a crash.
  const OUT_OF_WORK_OK =
    /^(tab|sub|openSettings|liveEdit|liveEditPlayer|liveEditClub|liveBulk|live[A-Z]\w*|edOpenLive|ed[A-Z]\w*|wvFold|lrank[A-Z]\w*|slot|formation|tac|invfb|autoXI|fixXI|role|pickSlot|coverToggle|lnkComp|spotsFold|spotsRegion|totwComp|totwRound|awardsComp|chartsKind|fxSet|closeSheet|player|clubView|ctab|ptab|attr[A-Z]\w*|natManager|primer|exportDb|intlRegion|simDetail\w*|simNext\w*|jobApply|takeJob|iv[A-Z]\w*|takeJobGo|advance|skipToMatch|skipToMatchGo|simDaysAsk|simDays|simAuto|simDaysGo|simUntil|simPick|simType|simGo|simStop|expandSet|expandMode|bulkUndo|expandReroll|reviewFollow|expandEdit|expandSave|expandReset|preview|kickoff|instant|talkPick|warmPick|follow|leagueGo|post[A-Z]\w*|m[A-Z]\w*|theme|setFlag|ngSim|ngSimPreset|textSize|tipOk|tut[A-Z]\w*|errLog\w*|setMatchView|speedDef|saveNow|exportSave|importSave|dev[A-Z]\w*|reportProblem|sendReport|shareReport|sendFeedback|sendFeedbackGo|importTo|toTitle|continue|newCareer|ng(LiveEdit|Slot|Back|Next|Club|Random|Rule|Start|Unemployed|Avatar|AvatarBg|Want|Diff|View|Suggest|DbPick|DbClear)|matchReport|share|clearRead|roundupAll|currency|statsComp|charts[A-Z]\w*|cupsView|cupsFold|foldAll|wvFoldAll|digestTable|goCups|goHome|goNeed|arc[A-Z]\w*|hist[A-Z]\w*|find|findText|manager|term|termOk|termList|goNation|nation|natTab|nt[A-Z]\w*|course|installApp|sqSort|sqStat|sqAlt|sqFilter|shortlist|sf[A-Z]\w*|rf[A-Z]\w*|compare|restoreReport|dismissReport|dismissWeak)$/;
  // A club badge anywhere opens that club's overview, except where choosing the club is the point of the button,
  // and not during a match
  const CREST_KEEP = /^(ngClub|ngRandom|clubView|clubGoMine|takeJob)$/;
  // Long press: an element with data-lp="act" runs that action when it is held (about half a second) without moving, and the click that
  // ends the hold is ignored, so a tap still does what the element's data-act says. Used where a tap opens something and a hold selects.
  {
    let timer = null,
      from = null,
      held = false,
      swallow = 0;
    const cancel = () => {
      clearTimeout(timer);
      timer = null;
    };
    document.addEventListener('pointerdown', (e) => {
      const el = e.target.closest && e.target.closest('[data-lp]');
      if (!el || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('button, a, select, input')) return;
      from = [e.clientX, e.clientY];
      cancel();
      timer = setTimeout(() => {
        timer = null;
        const fn = UI.acts[el.dataset.lp];
        if (!fn) return;
        held = true;
        if (FM.Native && FM.Native.haptic) FM.Native.haptic('medium');
        fn(el.dataset, el, e);
      }, 480);
    });
    document.addEventListener('pointermove', (e) => {
      if (timer && from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8) cancel();
    });
    ['pointerup', 'pointercancel', 'scroll'].forEach((t) => document.addEventListener(t, cancel, true));
    // (the click that follows the release of a hold comes at once: only that one is ignored)
    document.addEventListener(
      'pointerup',
      () => {
        if (held) swallow = Date.now() + 120;
        held = false;
      },
      true,
    );
    // (a held row opens a menu on some phones: not here)
    document.addEventListener(
      'contextmenu',
      (e) => e.target.closest && e.target.closest('[data-lp]') && e.preventDefault(),
    );
    document.addEventListener(
      'click',
      (e) => {
        if (Date.now() < swallow && e.target.closest && e.target.closest('[data-lp]')) {
          e.stopPropagation();
          e.preventDefault();
          swallow = 0;
        }
      },
      true,
    );
  }
  document.addEventListener('click', (e) => {
    const crest = e.target.closest('svg.crest[data-club]');
    if (crest && FM.S && FM.S.clubs && FM.S.clubs[crest.dataset.club] && !crest.closest('#matchOv')) {
      const host = crest.closest('[data-act]');
      if (!host || !CREST_KEEP.test(host.dataset.act)) {
        e.preventDefault();
        return UI.clubSheet(crest.dataset.club);
      }
    }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const fn = UI.acts[el.dataset.act];
    if (
      fn &&
      FM.S &&
      FM.S.user &&
      document.getElementById('main') &&
      !W.employed() &&
      !OUT_OF_WORK_OK.test(el.dataset.act)
    ) {
      e.preventDefault();
      return UI.toast(
        'That needs a club. While you wait you can shortlist players and read reports under Scouting, and follow clubs. Job offers are on the Home tab.',
        5000,
      );
    }
    if (fn) {
      e.preventDefault();
      FM.Native.haptic('light');
      fn(el.dataset, el, e);
    }
  });
  // ---------------- Keyboard and screen reader support ----------------
  // A card, row or link that does something is a button to the keyboard and to a screen reader: it can be focused, Enter or
  // Space presses it, and the tab, filter or switch that is on says so. (One sweep after the page changes keeps every screen's markup
  // free of it.)
  const NATIVE = /^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/;
  UI.a11ySweep = function () {
    document.querySelectorAll('#app [data-act]:not([role]):not([tabindex])').forEach((el) => {
      if (NATIVE.test(el.tagName) || el.closest('svg')) return;
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
    });
    document.querySelectorAll('#app .chip[data-act], #app .seg > button, #app .chips > button').forEach((el) => {
      el.setAttribute('aria-pressed', el.classList.contains('on') ? 'true' : 'false');
    });
    document.querySelectorAll('#nav button').forEach((el) => {
      if (el.classList.contains('on')) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
  };
  // ---------------- Tappable names ----------------
  // A club, a competition, a nation or a player named in a line of text (a headline, a result, a report) opens its own screen when
  // tapped. One sweep over the text on the page finds the names (from the world's own lists) and wraps each in a link, so no
  // screen needs to remember to do it; names already inside a button or a link, the match itself and the screen's own title are
  // left alone.
  let linkIndex = null,
    linkKey = '';
  const NAME_START = /\p{Lu}[\p{L}'’.-]*/gu;
  // Kept for the season and only added to when the squads change (W.rosterVer): naming every player of a big world again after
  // each signing stopped a phone for seconds. A transfer changes nobody's name; an edit or another career drops the list.
  UI.dropLinks = () => (linkIndex = null);
  const buildLinks = () => {
    const S = FM.S;
    if (!linkIndex || linkIndex.year !== S.year)
      linkIndex = { year: S.year, by: new Map(), seen: new Set(), done: new Set() };
    const ix = linkIndex,
      key = `${W.rosterVer}|${Object.keys(S.clubs).length}|${Object.keys(S.comps).length}`;
    if (key === linkKey && ix.ready) return ix.by;
    const { by, seen, done } = ix,
      grown = new Set();
    const add = (name, act, id) => {
      if (!name || name.length < 4) return;
      const first = name.match(/^\p{Lu}[\p{L}'’.-]*/u);
      if (!first || seen.has(name)) return;
      seen.add(name);
      const list = by.get(first[0]);
      if (list) {
        list.push({ name, act, id });
        grown.add(list);
      } else by.set(first[0], [{ name, act, id }]);
    };
    for (const c of Object.values(S.clubs)) if (c.comp) add(c.name, 'clubView', c.id);
    for (const c of Object.values(S.comps)) {
      add(c.name, 'lnkComp', c.id);
      if (c.baseName && c.baseName !== c.name) add(c.baseName, 'lnkComp', c.id);
    }
    for (const t of Object.values(S.nteams || {})) add(t.name, 'nation', t.id);
    for (const id in S.players) {
      if (done.has(id)) continue;
      done.add(id);
      const p = S.players[id];
      if (!p.retired) add(W.name(p), 'player', p.id);
    }
    // (longest first, so the whole of a name is taken before a shorter one inside it)
    for (const list of grown) list.sort((a, b) => b.name.length - a.name.length);
    linkKey = key;
    ix.ready = true;
    return by;
  };
  const SKIP_LINK =
    '[data-act],[data-nolink],button,a,input,select,textarea,option,script,style,svg,.sh-head,.hero,.pcard-hero,#topbar,#matchOv,.nav,.tag,.h1,.h2,.t-title';
  const seenText = new WeakSet();
  UI.linkSweep = function () {
    if (!FM.S || !FM.S.user || !FM.S.clubs) return;
    const roots = [document.querySelector('#main'), ...document.querySelectorAll('.sheet-wrap .sh-body')].filter(
      Boolean,
    );
    if (!roots.length) return;
    const by = buildLinks();
    for (const root of roots) {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const todo = [];
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (seenText.has(n) || n.textContent.trim().length < 4) continue;
        seenText.add(n);
        if (n.parentElement && !n.parentElement.closest(SKIP_LINK)) todo.push(n);
      }
      for (const node of todo) {
        const text = node.textContent;
        const hits = [];
        NAME_START.lastIndex = 0;
        let m;
        let upto = 0;
        while ((m = NAME_START.exec(text))) {
          if (m.index < upto) continue;
          const list = by.get(m[0]);
          if (!list) continue;
          const hit = list.find((x) => {
            if (!text.startsWith(x.name, m.index)) return false;
            const after = text[m.index + x.name.length];
            return !after || !/[\p{L}\p{N}]/u.test(after);
          });
          if (!hit) continue;
          hits.push([m.index, hit]);
          upto = m.index + hit.name.length;
          NAME_START.lastIndex = upto;
        }
        if (!hits.length) continue;
        const frag = document.createDocumentFragment();
        let at = 0;
        for (const [i, hit] of hits) {
          if (i > at) frag.appendChild(document.createTextNode(text.slice(at, i)));
          const a = document.createElement('span');
          a.className = 'tap lnk';
          a.dataset.act = hit.act;
          a.dataset.id = hit.id;
          a.textContent = hit.name;
          seenText.add(a.firstChild);
          frag.appendChild(a);
          at = i + hit.name.length;
        }
        if (at < text.length) frag.appendChild(document.createTextNode(text.slice(at)));
        node.replaceWith(frag);
      }
    }
  };
  // a competition's name opens its table (a league) or the cups screen
  UI.acts.lnkComp = (d) => {
    const c = FM.S.comps[d.id];
    if (!c) return;
    UI.closeAllSheets();
    UI.sub.league = c.type === 'league' ? c.id : 'cups';
    UI.go('league');
  };
  let sweepT = 0;
  new MutationObserver(() => {
    clearTimeout(sweepT);
    sweepT = setTimeout(() => {
      UI.linkSweep();
      UI.a11ySweep();
    }, 40);
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = e.target;
    if (!el || !el.matches || !el.matches('[data-act][role="button"]')) return;
    e.preventDefault();
    el.click();
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-input]');
    if (el && UI.acts[el.dataset.input]) UI.acts[el.dataset.input](el.dataset, el, e);
  });

  UI.acts.tab = (d) => UI.go(d.tab);
  // Settings live under Club, but the top bar's gear reaches them from anywhere
  // The balance in the top bar is a shortcut to the club's finances
  UI.acts.goFinances = () => {
    UI.closeAllSheets();
    UI.sub.club = 'finances';
    UI.go('club');
  };
  UI.acts.openSettings = () => {
    UI.closeAllSheets();
    UI.sub.club = 'settings';
    UI.go('club');
  };
  UI.acts.closeSheet = () => UI.closeSheet();
  UI.acts.sub = (d) => {
    UI.sub[d.k] = d.v;
    UI.render('subIn');
  };

  // ---------------- Title / new career ----------------
  UI.title = function () {
    UI.applyTheme();
    const app = $('#app');
    const last = (() => {
      try {
        return +localStorage.getItem('touchline.last') || 1;
      } catch (e) {
        return 1;
      }
    })();
    const slots = FM.Save.SLOTS.map((n) => ({ n, m: UI.slotMeta(n) }));
    const cont = slots.find((s) => s.n === last && s.m) || slots.find((s) => s.m);
    app.innerHTML = `<div class="title"><div class="pitchlines"></div>
      <div class="logo">TOUCH<br>LINE<span>.</span></div>
      <div class="tag">${esc(D.HOOK)}</div>
      <div class="actions">
        ${cont ? `<button class="btn pri block" data-act="continue" data-n="${cont.n}">▶︎ Continue: ${esc(cont.m.label || cont.m.club.name)} · ${cont.m.year}</button>` : ''}
        ${cont ? '<button class="btn block" data-act="loadPick">Load a save</button>' : ''}
        <button class="btn ${cont ? '' : 'pri'} block" data-act="newCareer">＋ New career</button>
        <button class="btn block" style="background:transparent;border-color:#243042;color:#9fb0c5" data-act="edOpenTitle">World editor</button>
        <button class="btn block" style="background:transparent;border-color:#243042;color:#9fb0c5" data-act="importSave">▼ Import a save</button>
        <div class="tiny center" style="color:#5d6d82;margin-top:8px">Prototype build · One-time purchase · No energy · No packs · No pay-to-win</div>
        <div class="tiny center" style="color:#5d6d82;line-height:1.5">Match figures summarised from Wyscout (Pappalardo and Massucco, 2019) and DFL / Sportec (Bassek and others, 2025), both CC BY 4.0, with PFF FC and Metrica Sports data</div>
      </div></div>`;
  };
  // Load a save: the slots that have one, to pick from. Each can be renamed (a name of your own) or deleted (a second tap confirms)
  UI._loadAsk = { del: null, ren: null };
  UI.acts.loadPick = () => {
    UI.closeAllSheets();
    const ask = UI._loadAsk,
      saves = FM.Save.SLOTS.map((n) => ({ n, m: UI.slotMeta(n) })).filter((s) => s.m);
    if (!saves.length) return UI.title();
    UI.sheet(
      `<div class="tiny dim" style="margin-bottom:8px">Choose a save to open.</div><div class="list">${saves
        .map((s) => {
          if (ask.ren === s.n)
            return `<div class="prow"><b style="width:52px">Slot ${s.n}</b><input type="text" id="load-ren" maxlength="40" class="grow" value="${esc(s.m.label || '')}" placeholder="${esc(s.m.club.name)} · ${s.m.year}" style="min-width:0"><button class="btn sm pri" data-act="loadRenameSave" data-n="${s.n}">Save</button><button class="btn sm" data-act="loadRenameCancel">✕</button></div>`;
          const del = ask.del === s.n;
          return `<div class="prow"><div class="row tap grow" style="gap:8px;min-width:0" data-act="continue" data-n="${s.n}"><b style="width:52px">Slot ${s.n}</b><div class="grow small ellip">${s.m.label ? `<b>${esc(s.m.label)}</b> · ` : ''}${esc(s.m.club.name)} · ${s.m.year}${s.m.name ? ` · ${esc(s.m.name)}` : ''}${s.m.size ? ` · ${Math.max(1, Math.round(s.m.size / 1e6))} MB` : ''}</div></div><button class="btn sm" data-act="loadRename" data-n="${s.n}" aria-label="Rename save ${s.n}">Rename</button><button class="btn sm ${del ? 'danger' : ''}" data-act="loadDelete" data-n="${s.n}" aria-label="Delete save ${s.n}">${del ? 'Delete?' : 'Delete'}</button></div>`;
        })
        .join('')}</div>`,
      { title: 'Load a save' },
    );
    const box = document.getElementById('load-ren');
    if (box) {
      box.focus();
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') UI.acts.loadRenameSave({ n: ask.ren });
      });
    }
  };
  UI.acts.loadRename = (d) => {
    UI._loadAsk = { del: null, ren: +d.n };
    UI.acts.loadPick();
  };
  UI.acts.loadRenameCancel = () => {
    UI._loadAsk = { del: null, ren: null };
    UI.acts.loadPick();
  };
  UI.acts.loadRenameSave = async (d) => {
    const box = document.getElementById('load-ren');
    await FM.Save.rename(+d.n, box ? box.value : '');
    UI._loadAsk = { del: null, ren: null };
    UI.acts.loadPick();
  };
  UI.acts.loadDelete = async (d) => {
    const n = +d.n;
    if (UI._loadAsk.del !== n) {
      UI._loadAsk = { del: n, ren: null };
      return UI.acts.loadPick();
    }
    await FM.Save.remove(n);
    UI._loadAsk = { del: null, ren: null };
    UI.toast(`Slot ${n} deleted`, 1500);
    const left = FM.Save.SLOTS.some((k) => UI.slotMeta(k));
    if (left) UI.acts.loadPick();
    else {
      UI.closeAllSheets();
      UI.title();
    }
  };
  UI.acts.continue = async (d) => {
    UI.closeAllSheets();
    if (!(await UI.load(+d.n))) return;
    try {
      UI.applyTheme();
      const place = UI.restorePlace();
      try {
        UI.mount();
      } catch (e) {
        // (a place that no longer draws is not worth losing the career over: home always does)
        if (!place) throw e;
        console.warn('could not reopen the last screen', e);
        UI.tab = 'home';
        UI.mount();
      }
      if (place)
        UI.toast(place.startsWith('Picking') ? place : `Back where you were: ${place}`, 4000, {
          label: 'Home',
          act: 'goHome',
        });
      UI.finishPendingDay();
    } catch (e) {
      // (an error after the save was read used to leave the title screen as it was: say what happened)
      console.warn('load failed while drawing the first screen', e);
      UI.loadFailed(+d.n, 'drawing the first screen', e, null);
    }
  };
  // Your result is saved at full time, but the rest of that day (every other match) runs when you leave the
  // post-match screens. Closed before then, the save holds a half-played day: finish it as soon as it loads.
  UI.finishPendingDay = async function () {
    if (!FM.S || !FM.S.user || UI.simBusy || !FM.Season.today()) return;
    // our match today has its result, but other fixtures of the day are still unplayed
    const fxs = FM.Season.dayFixtures(),
      mine = fxs.find((f) => W.isMine(f.h) || W.isMine(f.a));
    if (!mine || !mine.res || fxs.every((f) => f.res)) return;
    const r = await FM.SimRunner.run('day');
    UI.afterDay(r && r.summary);
    UI.toast('The rest of the matchday has been played', 3000);
  };

  const NG = {
    step: 0,
    fn: '',
    ln: '',
    nat: 'ENG',
    avatar: { e: '', bg: '#1f6feb' },
    club: null,
    q: '', // club picker search
    lg: 'all', // club picker league filter
    rg: '', // club picker real-life region filter: 'NAT|Region name' (D.clubRegion), or none
    df: 'all', // club picker difficulty filter
    view: null, // club picker: 'ask' (three questions), 'rec' (suggestions) or 'browse' (every club)
    want: { diff: 'balanced', project: 'underdog', where: 'any' },
    recs: [],
    db: null, // an imported database (FM.DbImport.import result) the world is built from, or null for the built-in world
    slot: 1,
    world: 'fixed', // 'fixed': the world made when the game was built (loads in seconds), or 'random': a new one made now (minutes)
    liveEdit: true, // the in-game editor (Settings → Edit the world) is on: it can be switched off for a purist career
    sims: {}, // leagues whose simulation tier was changed from the default: { id: 'full' | 'light' | 'minimal' }
  };
  // The simulation tiers a world can run each league in (the new-career screen lets you choose before the save starts).
  // load: the work a club costs a day next to a fully simulated one
  const TIERS = [
    ['full', 'Full', 1, 'every match in the engine, with finances, transfers and cups'],
    ['light', 'Light', 0.1, 'every fixture played by a fast statistical model, with honest player numbers'],
    ['minimal', 'Minimal', 0.02, 'scores only, with squads kept for scouting and the market'],
  ];
  // Your league and the leagues just above and below it always run in full
  const lockedLeagues = () => {
    const code = NG.club && NG.club !== 'none' ? String(NG.club).replace(/^c_/, '') : null,
      mine = code && D.LEAGUES.find((l) => D[l.clubs].some((r) => r[1] === code)),
      out = new Set();
    if (mine) {
      out.add(mine.id);
      const r = mine.rules || {};
      if (r.promote) out.add(r.promote.to);
      if (r.relegate) out.add(r.relegate.to);
    }
    return out;
  };
  // A league the player has not chosen starts as Minimal (scores only: a day of play stays quick, a Light league costs about a tenth
  // of Full and with the world at 4,800 clubs all of them Light made a day of play take half a minute or more); the leagues next to
  // yours are Full whatever is chosen, and every league can be set to any tier on the new-career screen.
  const START_TIER = 'minimal';
  const simOfLeague = (l, locked) => (locked.has(l.id) ? 'full' : NG.sims[l.id] || START_TIER);
  // The leagues at a simulation tier, by name (the "wider world" text on the new-career screen reads the choice)
  const tierList = (sim) => {
    const locked = lockedLeagues(),
      n = D.LEAGUES.filter((l) => simOfLeague(l, locked) === sim).map((l) => l.name);
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0] || 'none';
  };
  // With no club the world has no league of its own to be fully simulated: when every league is set to Minimal, say what that means
  // (offers still come, from any club, and the league of the job you take is played in full from then on)
  const noClubWorldNote = () => {
    const locked = lockedLeagues(),
      detailed = D.LEAGUES.filter((l) => simOfLeague(l, locked) !== 'minimal').length;
    return detailed
      ? ''
      : ' Every league is set to Minimal, so nothing is played in detail until you take a job; the league of your first club then becomes fully simulated, and its season starts from the scores played so far. Choose some detail under "Customise the wider world" if you want to watch a league while you wait.';
  };
  UI.simSetup = function () {
    const locked = lockedLeagues();
    const load = (f) => D.LEAGUES.reduce((t, l) => t + D[l.clubs].length * TIERS.find((x) => x[0] === f(l))[2], 0);
    const mine = load((l) => simOfLeague(l, locked)),
      everything = load(() => 'full');
    const counts = { full: 0, light: 0, minimal: 0 };
    D.LEAGUES.forEach((l) => (counts[simOfLeague(l, locked)] += D[l.clubs].length));
    const pct = Math.round((100 * mine) / everything);
    const seg = (l) =>
      `<div class="seg" style="width:174px">${TIERS.map(([k, label]) => {
        const on = simOfLeague(l, locked) === k;
        return `<button class="${on ? 'on' : ''}" ${locked.has(l.id) && k !== 'full' ? 'disabled style="opacity:.35"' : ''} data-act="ngSim" data-id="${l.id}" data-v="${k}">${label}</button>`;
      }).join('')}</div>`;
    const nations = [...new Set(D.LEAGUES.map((l) => l.nat))];
    return `<div style="margin-top:16px"><div class="small b" style="color:#c9d4e3">How much of the world to play</div>${simMixHtml()}</div><details id="ng-sim" ${NG.simOpen === true ? 'open' : ''} style="margin-top:16px"><summary class="small" style="color:#c9d4e3;cursor:pointer">Customise the wider world <span class="dim" style="color:#6f7f96">· ${U.plural(counts.full, 'club')} in full, ${counts.light} light, ${counts.minimal} minimal</span></summary>
      <div class="tiny" style="color:#6f7f96;margin-top:8px;line-height:1.5">${TIERS.map(([, label, , d]) => `<b style="color:#c9d4e3">${label}</b>: ${d}.`).join(' ')} Choose any league yourself: the ones you do not choose start as Minimal, which keeps every day quick. Your league and the ones just above and below it are always full. More full leagues means a richer world but slower days and bigger saves; at this setting the game does ${pct}% of the work it would if every league were in full.</div>
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn sm" data-act="ngSimPreset" data-v="minimal">All minimal</button><button class="btn sm" data-act="ngSimPreset" data-v="light">All light</button><button class="btn sm" data-act="ngSimPreset" data-v="full">All full</button></div>
      ${nations
        .map((nat) => {
          const ls = D.LEAGUES.filter((l) => l.nat === nat);
          return `<div class="small b" style="margin:12px 0 4px;color:#c8ff3d">${D.NATIONS[nat].flag} ${esc(D.NATIONS[nat].name)}</div>${ls.map((l) => `<div class="row" style="padding:5px 0;align-items:center"><div class="grow small" style="color:#c9d4e3">${esc(l.name)} <span style="color:#6f7f96">· ${U.plural(D[l.clubs].length, 'club')}${locked.has(l.id) ? ' · always full' : ''}</span></div>${seg(l)}</div>`).join('')}`;
        })
        .join('')}</details>`;
  };
  // The screen is drawn again after each choice, where you were (the list is long) and with the list still open
  const redrawKeepingPlace = () => {
    NG.simOpen = true;
    const y = window.scrollY,
      t = document.querySelector('.title'),
      ty = t ? t.scrollTop : 0;
    UI.newCareer();
    window.scrollTo(0, y);
    const t2 = document.querySelector('.title');
    if (t2) t2.scrollTop = ty;
  };
  UI.acts.ngSim = (d) => {
    if (lockedLeagues().has(d.id)) return;
    NG.sims[d.id] = d.v;
    redrawKeepingPlace();
  };
  // The nation of the league you start in (null for a career with no club)
  const simHome = () => {
    const id = [...lockedLeagues()][0];
    return id ? (D.LEAGUES.find((l) => l.id === id) || {}).nat || null : null;
  };
  const confedOf = (nat) => {
    const n = D.NATIONS[nat];
    return n ? n.confed || (n.region === 'ENG' ? 'EUR' : n.region) : null;
  };
  const confedName = (c) => (FM.Intl && FM.Intl.CONFEDS && FM.Intl.CONFEDS[c]) || c;
  const leagueNations = () => [...new Set(D.LEAGUES.map((l) => l.nat))];
  // Where a nation lies: the middle of its clubs (their places are in the data)
  const natPoints = {};
  const natPoint = (nat) => {
    if (natPoints[nat]) return natPoints[nat];
    const pts = [];
    for (const l of D.LEAGUES)
      if (l.nat === nat) for (const r of D[l.clubs]) if (D.GEO && D.GEO[r[1]]) pts.push(D.GEO[r[1]]);
    return (natPoints[nat] = pts.length
      ? [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length]
      : null);
  };
  const kmBetween = (a, b) => {
    const p = natPoint(a),
      q = natPoint(b);
    if (!p || !q) return Infinity;
    const r = Math.PI / 180,
      h =
        Math.sin(((q[0] - p[0]) * r) / 2) ** 2 +
        Math.cos(p[0] * r) * Math.cos(q[0] * r) * Math.sin(((q[1] - p[1]) * r) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  };
  const shared = (a, b) => {
    const mine = D.subregionsOf(a);
    return D.subregionsOf(b).filter((r) => mine.includes(r)).length;
  };
  // The nations that share a part of the world with a nation and have leagues, the nearest first,
  // at most eight; a nation in a part of its own is given its nearest neighbours up to four
  const neighboursOf = (nat) => {
    const all = leagueNations().filter((n) => n !== nat),
      byDistance = (a, b) => kmBetween(nat, a) - kmBetween(nat, b);
    const near = all
      .filter((n) => shared(nat, n))
      .sort(byDistance) // (the nearest first: a nation's neighbours are the countries around it, not those that share the most named regions)
      .slice(0, 8);
    for (const n of all.slice().sort(byDistance)) if (near.length < 4 && !near.includes(n)) near.push(n);
    return near;
  };
  // Every nation with leagues in any part of the world a nation is in
  const regionOf = (nat) => leagueNations().filter((n) => n !== nat && shared(nat, n));
  // The nations with the strongest top flights (by the reputation a league's clubs reach), among the nations given
  const strongest = (n, among) => {
    const best = {};
    for (const l of D.LEAGUES)
      if (l.tier === 1 && l.repBand && (!among || among(l.nat))) best[l.nat] = Math.max(best[l.nat] || 0, l.repBand[0]);
    return Object.keys(best)
      .sort((a, b) => best[b] - best[a])
      .slice(0, n);
  };
  const majorNations = () => strongest(8);
  const confedMajors = (confed) => strongest(confed === 'EUR' ? 8 : 6, (n) => confedOf(n) === confed);
  const nameList = (nats) => nats.map((n) => (D.NATIONS[n] ? D.NATIONS[n].name : n)).join(', ');
  // Your nation in full, then whichever of the four groups are on in light (the top two divisions of the major leagues), the rest
  // minimal. The groups combine: neighbours and the top leagues of your confederation, say.
  const applyMix = () => {
    const mix = NG.simMix || {},
      home = simHome(),
      near = new Set(home && mix.neighbours ? neighboursOf(home) : []),
      region = new Set(home && mix.region ? regionOf(home) : []),
      major = new Set(mix.major ? majorNations() : []),
      confed = new Set(home && mix.confed ? confedMajors(confedOf(home)) : []);
    NG.sims = {};
    for (const l of D.LEAGUES)
      NG.sims[l.id] =
        l.nat === home
          ? 'full'
          : near.has(l.nat) || region.has(l.nat) || ((major.has(l.nat) || confed.has(l.nat)) && l.tier <= 2)
            ? 'light'
            : 'minimal';
  };
  // The groups to switch on, built from the league you start in (each says who it covers); a career with no club has the major
  // leagues alone
  const simMixHtml = () => {
    const home = simHome(),
      mix = NG.simMix || {};
    const chip = (k, label, who) =>
      `<button class="chip ${mix[k] ? 'on' : ''}" data-act="ngSimMix" data-k="${k}" aria-pressed="${!!mix[k]}" title="${esc(who)}">${label}</button>`;
    const note = (text) => `<div class="tiny" style="color:#6f7f96;margin:6px 0 0;line-height:1.5">${text}</div>`;
    if (!home)
      return `<div class="tiny" style="color:#6f7f96;margin:10px 0 4px">Pick a club to build starting points from its league (its neighbours, its part of the world, the top leagues of its confederation).</div><div class="row" style="gap:8px;flex-wrap:wrap">${chip('major', 'Major leagues of the world', nameList(majorNations()))}</div>`;
    const cf = confedOf(home),
      parts = D.subregionsOf(home);
    const on = (k, label, who) => (mix[k] ? note(`<b style="color:#c9d4e3">${label}:</b> ${esc(who)}.`) : '');
    const nbr = neighboursOf(home),
      reg = regionOf(home),
      maj = majorNations(),
      cm = confedMajors(cf);
    return `<div class="tiny" style="color:#6f7f96;margin:10px 0 4px">Starting points built from your league: your nation is full, what you switch on is light (the major leagues from their top two divisions), everything else minimal. Switch on any of them, then adjust league by league below.</div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm ${Object.values(mix).some(Boolean) ? '' : 'pri'}" data-act="ngSimMix" data-k="none">My nation only</button>${chip('neighbours', 'Neighbours', nameList(nbr))}${chip('region', `My region (${parts.join(', ')})`, nameList(reg))}${chip('major', 'Major leagues of the world', nameList(maj))}${chip('confed', `Top leagues of ${confedName(cf)}`, nameList(cm))}</div>
      ${on('neighbours', 'Neighbours', nameList(nbr))}${on('region', parts.join(' and '), nameList(reg))}${on('major', 'Major leagues', nameList(maj))}${on('confed', `Top leagues of ${confedName(cf)}`, nameList(cm))}`;
  };
  UI.acts.ngSimMix = (d) => {
    NG.simMix = d.k === 'none' ? {} : { ...NG.simMix, [d.k]: !(NG.simMix || {})[d.k] };
    applyMix();
    redrawKeepingPlace();
  };
  UI.acts.ngSimPreset = (d) => {
    NG.simMix = {};
    NG.sims = {};
    for (const l of D.LEAGUES) NG.sims[l.id] = d.v;
    redrawKeepingPlace();
  };
  // A career needs a manager's name: flag the empty fields and say which (updates as you type once shown)
  const nameError = () => {
    const fields = [
      ['fn', 'first name', NG.fn],
      ['ln', 'last name', NG.ln],
    ];
    const missing = fields.filter(([, , v]) => !v.trim());
    fields.forEach(([k, , v]) => $('#ng-' + k).classList.toggle('bad', !v.trim()));
    const err = $('#ng-err');
    err.textContent = missing.length
      ? `Enter your ${missing.map(([, label]) => label).join(' and ')} to start your career.`
      : '';
    err.hidden = !missing.length;
    return missing.map(([k]) => k);
  };
  const ngProfile = () => ({
    fn: NG.fn.trim() || 'New', // only if the name check is bypassed; not a real person's name
    ln: NG.ln.trim() || 'Manager',
    nat: NG.nat,
    avatar: NG.avatar,
  });
  UI.acts.newCareer = () => {
    Object.assign(NG, { founding: false, found: null });
    if (NG.view === 'found') NG.view = 'ask';
    NG.step = 0;
    const free = FM.Save.SLOTS.find((n) => !UI.slotMeta(n));
    NG.slot = free || 1;
    UI.newCareer();
  };
  // The rules of one league, from the game's own data: format, tiebreakers, promotion and relegation, continental
  // places, cups and the squad and foreign-player rules (the new-career screen shows the league you picked)
  // How a league's season runs, in lines: the plain double round-robin, or its conferences, split, tournaments and playoffs
  const formatLines = (n, r) => {
    const out = [];
    if (r.pools)
      out.push(
        `${U.plural(n, 'club')} in ${r.pools.length} separate groups (${r.pools.length > 1 ? r.pools.slice(0, -1).join(', ') + ' and ' + r.pools[r.pools.length - 1] : r.pools[0]}) of ${Math.floor(n / r.pools.length)}: each club plays its group home and away, ${U.plural((Math.floor(n / r.pools.length) - 1) * 2, 'match', 'matches')}. The places for promotion and relegation are counted in each group.`,
      );
    else if (r.conferences)
      out.push(
        `${U.plural(n, 'club')} in two conferences (${Object.keys(r.conferences).join(' and ')}): ${U.plural(r.rounds, 'match', 'matches')}, most of them against the conference.`,
      );
    else if (r.zones)
      out.push(
        `${U.plural(n, 'club')} in two zones of ${n / 2}, twice a year (${r.torneos.join(' and ')}): each plays its zone once and one match against the other zone.`,
      );
    else if (r.torneos)
      out.push(
        `${U.plural(n, 'club')}, two tournaments a year (${r.torneos.join(' and ')}): ${
          r.rounds
            ? `each of ${U.plural(Math.floor(r.rounds / 2), 'match', 'matches')}`
            : 'each plays every other club once'
        }${r.intermedio ? `, with an Intermedio between them: two groups of ${Math.ceil(n / 2)} playing each other once, made from the first tournament's table (${U.plural(Math.floor(r.rounds / 2) * 2 + (Math.ceil(n / 2) % 2 ? Math.ceil(n / 2) : Math.ceil(n / 2) - 1), 'match', 'matches')} in all)` : ''}.`,
      );
    else if (r.split) {
      const sp = r.split;
      out.push(
        `${U.plural(n, 'club')} play ${U.plural(sp.after, 'match', 'matches')}, then the table splits into groups of ${sp.groups.join(', ')} (${sp.names.join(', ')}) that play on${sp.halve ? ' with the points halved' : ' with the points carried over'}.`,
      );
    } else
      out.push(
        `${U.plural(n, 'club')}, each playing every other home and away: ${U.plural((n - 1) * 2, 'match', 'matches')}.`,
      );
    const t = r.playoffs && r.playoffs.type;
    if (r.mls)
      out.push(
        `The top ${r.mls.playoff} of each conference play off (single matches) for the cup; the best record wins the Supporters' Shield.`,
      );
    if (t === 'finals6')
      out.push('The top six play off: elimination finals, semi-finals and a Grand Final decide the champion.');
    if (t === 'liguilla')
      out.push(
        'Each tournament ends with a Liguilla: places 7–10 play in, then the top eight play quarter-finals, semi-finals and a final. Each has a champion.',
      );
    if (t === 'zones')
      out.push(
        'Each tournament ends with knockouts for the top eight of each zone (round of 16 to the final). Each has a champion.',
      );
    if (t === 'ko' && r.playoffs.europe) {
      const P = r.playoffs,
        k = P.n || 4;
      out.push(
        `The clubs placed ${U.ordinal((P.from || 0) + 1)} to ${U.ordinal((P.from || 0) + k)} play a knockout (${k === 4 ? 'semi-finals, then the final' : 'to the final'}${P.legs === 2 ? ', every round over two legs' : ''}) for a Europe place; the winner is ranked first of them, the runner-up second.`,
      );
    } else if (t === 'ko') {
      const P = r.playoffs;
      out.push(
        `${P.once ? 'After both tournaments' : r.torneos ? 'Each tournament ends with' : 'The season ends with'} a knockout for ${P.pool === 'winners' ? 'the two tournament winners and the leaders of the season table' : `the top ${P.n || 4}`}${P.legs === 2 ? ', every round over two legs' : P.finalLegs === 2 ? ', the final over two legs' : ''}; ${(P.n || 4) & ((P.n || 4) - 1) ? 'the best seeds have byes. ' : ''}${P.once ? 'The winner is champion.' : r.torneos ? 'Each has a champion.' : 'The winner is champion.'}`,
      );
    }
    if (t === 'groups4')
      out.push(
        `Each tournament ends with the top eight in two groups of four (each plays the others once); the group winners meet in the final${r.playoffs.legs === 2 ? ' over two legs' : ''}. Each has a champion.`,
      );
    return out;
  };
  UI.leagueRules = function (l) {
    const R = FM.Reg,
      nat = D.NATIONS[l.nat],
      lname = (id) => (D.LEAGUES.find((x) => x.id === id) || {}).name || id;
    const n = D[l.clubs].length;
    const TB = { gd: 'goal difference', gf: 'goals scored', h2h: 'head-to-head record', wins: 'number of wins' };
    const tb = (D.TIEBREAK[l.id] || D.TIEBREAK_DEFAULT).map((k) => TB[k]).join(', then ');
    const r = l.rules || {};
    const move = [];
    if (r.promote) {
      move.push(`The top ${r.promote.auto}${r.pools ? ' of each group' : ''} go up to the ${lname(r.promote.to)}.`);
      if (r.promote.playoff)
        move.push(
          `Places ${r.promote.playoff[0]}–${r.promote.playoff[1]} play off for a further place (semi-finals over two legs, the final ${r.promote.finalLegs === 2 ? 'over two legs' : 'a single match'}).`,
        );
    } else move.push(l.tier === 1 ? 'The top division: no promotion.' : 'No promotion from here.');
    if (r.relegate)
      move.push(
        `${r.average ? `The ${U.plural(r.relegate.n, 'club')} with the lowest points average over ${U.plural(r.average, 'season')}` : `The bottom ${r.relegate.n}${r.pools ? ' of each group' : ''}`} go down to the ${lname(r.relegate.to)}${
          r.relegate.playoff
            ? `, and ${r.relegate.playoff > 1 ? `the ${U.plural(r.relegate.playoff, 'club')} just above them play` : 'the club just above them plays'} a two-legged play-off against ${r.relegate.playoff > 1 ? `the ${lname(r.relegate.to)}'s next ${r.relegate.playoff} sides` : `the ${lname(r.relegate.to)}'s third-placed side`}`
            : ''
        }.`,
      );
    else move.push('No relegation from here.');
    const europe = [];
    if (r.qualify) {
      const cc = D.CONTINENTALS.find((c) => c.id === r.qualify.to);
      if (cc) europe.push(`The top ${r.qualify.n} qualify for the ${cc.name}.`);
    }
    for (const cc of D.CONTINENTALS) {
      const k = cc.feeders && FM.Cups.feedersOf(cc)[l.id];
      if (k)
        europe.push(
          k === 1 ? `The next place goes to the ${cc.name}.` : `The next ${U.plural(k, 'place')} go to the ${cc.name}.`,
        );
    }
    const cups = D.DOMESTIC_CUPS.filter((c) => c[1] === l.nat).map((c) => c[2]);
    const block = (title, lines) =>
      lines.length
        ? `<div class="ng-rules"><div class="ng-label" style="margin-top:14px">${esc(title)}</div>${lines.map((x) => `<div class="small" style="color:#c9d4e3;line-height:1.55;margin-top:4px">• ${esc(x)}</div>`).join('')}</div>`
        : '';
    return `<div class="h3" style="margin-top:14px;color:#c8ff3d">${nat.flag} ${esc(l.name)} · ${esc(nat.name)}</div>
      ${block('Format', [...formatLines(n, r), '3 points for a win, 1 for a draw.', `Level on points: ${tb}.`])}
      ${block('Promotion and relegation', move)}
      ${block('Continental places', europe.length ? europe : ['No continental places from this league.'])}
      ${block('Domestic cups', cups.length ? [`${cups.join(', ')}: one-off ties with extra time and penalties.`] : ['No domestic cup is played.'])}
      ${block('Squad and foreign-player rules', R.describe(l.id))}
      ${block('Matchday', ['Five substitutions from a bench of nine.', 'Knockout ties: extra time, then penalties; no away-goals rule.'])}`;
  };
  UI.newCareer = function () {
    const app = $('#app');
    let body = '';
    if (NG.step === 0) {
      const nations = Object.entries(D.NATIONS).sort((a, b) => a[1].name.localeCompare(b[1].name));
      body = `<div class="h1" style="margin-top:4vh">Who are you?</div><div class="tag">Every legend starts somewhere.</div>
        <div class="row" style="gap:14px;margin-top:18px;align-items:center">${C.avatar({ avatar: NG.avatar }, 64)}<div class="grow"><div class="b" id="ng-preview" style="font-size:18px">${esc([NG.fn, NG.ln].join(' ').trim() || 'Your name')}</div><div class="small" style="color:#9fb0c5">${C.flag(NG.nat)} ${esc(D.NATIONS[NG.nat].name)}</div></div></div>
        <div class="ng-names"><input type="text" id="ng-fn" placeholder="First name" maxlength="16" value="${esc(NG.fn)}" autocomplete="given-name"><input type="text" id="ng-ln" placeholder="Last name" maxlength="20" value="${esc(NG.ln)}" autocomplete="family-name"></div><div class="ng-err" id="ng-err" role="alert" hidden></div>
        <div class="ng-label">Country <span style="color:#6f7f96">· your own national team will know your name</span></div>
        <select id="ng-nat">${nations.map(([k, n]) => `<option value="${k}" ${NG.nat === k ? 'selected' : ''}>${n.flag} ${esc(n.name)}</option>`).join('')}</select>
        <div class="ng-label">World <span style="color:#6f7f96">· the same world for everyone, or a new random one (takes a few minutes to build)</span></div>
        <div class="seg">${[
          ['fixed', 'The shared world'],
          ['random', 'A random world'],
        ]
          .map(
            ([v, t]) => `<button class="${NG.world === v ? 'on' : ''}" data-act="ngWorld" data-v="${v}">${t}</button>`,
          )
          .join('')}</div>
        <div class="ng-label">Editing the world in game <span style="color:#6f7f96">· fix a name or rating, or change many at once, while you play</span></div>
        <div class="seg">${[
          [true, 'On'],
          [false, 'Off'],
        ]
          .map(
            ([v, t]) =>
              `<button class="${!!NG.liveEdit === v ? 'on' : ''}" data-act="ngLiveEdit" data-v="${v}">${t}</button>`,
          )
          .join('')}</div>
        <div class="ng-label">Avatar</div>
        <div class="swatches">${W.AVATAR_BG.map((bg) => `<button class="swatch ${NG.avatar.bg === bg ? 'on' : ''}" style="background:${bg}" data-act="ngAvatarBg" data-bg="${bg}" aria-label="Avatar background"></button>`).join('')}</div>
        <div class="ng-label">Save slot</div>
        <div class="seg">${FM.Save.SLOTS.map((n) => `<button class="${NG.slot === n ? 'on' : ''}" data-act="ngSlot" data-n="${n}">Slot ${n}${UI.slotMeta(n) ? ' (overwrite)' : ''}</button>`).join('')}</div>
        <div class="actions ng-foot"><button class="btn sm" data-act="ngBack" aria-label="Back">←</button><button class="btn sm pri grow" data-act="ngNext">Choose your club →</button></div>`;
    } else if (NG.step === 1) {
      const G = FM.Guide;
      const view = NG.view || (NG.club ? 'browse' : 'ask');
      // (backing out of the create-a-club form drops the club that would have made way)
      if (NG.founding && view !== 'found') Object.assign(NG, { founding: false, club: null });
      const money = (idt) =>
        idt.budget >= 1.6
          ? 'Deep pockets'
          : idt.budget >= 1.1
            ? 'Healthy budget'
            : idt.budget >= 0.9
              ? 'Modest budget'
              : 'Tight budget';
      // The story of a club, from the static data: shown on the chosen card so the choice can be made before the career starts
      const story = (r) => {
        const code = r[1],
          e = G.entry(code),
          d = G.diff(code),
          I = FM.Lore.identity(r[5], { name: r[0] }),
          rv = G.rival(code),
          inf = G.info(code);
        if (!e) return '';
        const rvFake = rv && { id: 'c_' + rv.code, short: rv.code, colors: [rv.row[3], rv.row[4]] };
        return `<div style="margin-top:10px;padding-top:10px;border-top:1px solid #223044;line-height:1.5">
          <div class="small" style="color:#e6edf6">${esc(G.hook(code))}</div>
          <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">${G.tags(code)
            .slice(1)
            .map(
              (t) =>
                `<span class="tiny" style="padding:2px 8px;border-radius:99px;background:#1a2433;color:#c9d4e3">${esc(t)}</span>`,
            )
            .join('')}</div>
          <div class="tiny" style="color:#9fb0c5;margin-top:8px"><b style="color:${d.color}">${esc(d.label)}</b>: ${esc(d.why)}.</div>
          <div class="tiny" style="color:#9fb0c5;margin-top:4px">The board will likely ask: ${esc(G.objective(code))}.</div>
          <div class="tiny" style="color:#9fb0c5;margin-top:4px">${esc(r[7] || `${r[2]} Stadium`)}, ${G.capOf(r).toLocaleString()} seats · ${money(I)}${inf.founded ? ` · founded ${inf.founded}` : ''}${inf.nick ? ` · "${esc(inf.nick)}"` : ''}</div>
          <div class="tiny" style="color:#9fb0c5;margin-top:4px">${esc(FM.Cups.regional(I.fans, e.l.nat))}</div>
          ${rv ? `<div class="row tiny" style="gap:8px;align-items:center;color:#c9d4e3;margin-top:8px">${C.crest(rvFake, 22)}<span>The ${esc(rv.derby)} against ${esc(rv.name)}</span></div>` : ''}
        </div>`;
      };
      const row = (r, div, note, where) => {
        const [name, short, , c1, c2, idt] = r;
        const fake = { id: 'c_' + short, short, colors: [c1, c2], crest: (D.CLUB_INFO[short] || [])[3] || null };
        const I = FM.Lore.identity(idt, { name }),
          d = G.diff(short),
          on = NG.club === fake.id;
        return `<button class="clubpick ${on ? 'on' : ''}" data-act="ngClub" data-id="${fake.id}">${C.crest(fake, 38)}<div class="grow"><div class="b">${esc(name)}</div>${where ? `<div class="small" style="color:#c9d4e3">${where}</div>` : ''}<div class="small" style="color:#9fb0c5">${UI.ico(I.icon)} ${esc(I.label)} · <span style="color:${d.color}">● ${esc(d.label)}</span></div><div class="tiny" style="color:#6f7f96;margin-top:2px">${esc(note || d.why)}</div>${on ? story(r) : ''}</div><div class="tiny" style="color:#9fb0c5">${div}</div></button>`;
      };
      const plain = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      // The list, filtered by the search box (club or city, accents ignored), the league picker and difficulty; each
      // league opens with a card that says what it is like. Redrawn on its own as you type so the keyboard stays up
      UI._ngList = () => {
        const names = Object.fromEntries(D.LEAGUES.map((l) => [l.id, l.name]));
        const tier = Object.fromEntries(D.LEAGUES.map((l) => [l.id, `Tier ${l.tier}`]));
        const cols = ['#c8ff3d', '#3de0ff', '#a78bfa', '#ffb347', '#fbbf24', '#f87171', '#60a5fa', '#34d399'];
        const q = plain(NG.q.trim());
        const html = D.LEAGUES.map((l, i) => {
          const { id: cid, clubs: key, nat } = l;
          if (NG.lg.startsWith('cont:') ? G.continentOf(nat) !== NG.lg.slice(5) : NG.lg !== 'all' && NG.lg !== cid)
            return '';
          // B teams (row[9] names the parent) aren't yours to manage: their players belong to the parent club
          const [rgNat, rgName] = NG.rg ? NG.rg.split('|') : [];
          if (rgNat && nat !== rgNat) return '';
          const rows = D[key].filter(
            (r) =>
              !r[9] &&
              (!rgName || D.clubRegion({ id: 'c_' + r[1], nat }) === rgName) &&
              (NG.df === 'all' || G.diffKey(r[1]) === NG.df) &&
              (!q || plain(r[0]).includes(q) || plain(r[2] || '').includes(q)),
          );
          return rows.length
            ? `<div class="small b" style="color:${cols[i % cols.length]};margin:16px 0 4px;letter-spacing:1px">${D.NATIONS[nat].flag} ${esc(names[cid].toUpperCase())} · ${esc(D.NATIONS[nat].name.toUpperCase())}</div><div class="tiny" style="color:#6f7f96;margin-bottom:8px;line-height:1.45">${esc(G.leagueCard(l))}</div>${rows.map((r) => row(r, tier[cid], undefined, D.clubRegion({ id: 'c_' + r[1], nat }) || '')).join('')}`
            : '';
        }).join('');
        return html || '<div class="empty">No club matches that search.</div>';
      };
      const seg = (key, opts) =>
        `<div class="seg" style="margin-top:6px">${opts
          .map(
            ([v, t]) =>
              `<button class="${NG.want[key] === v ? 'on' : ''}" data-act="ngWant" data-k="${key}" data-v="${v}">${t}</button>`,
          )
          .join('')}</div>`;
      const foot = (extra) =>
        `<div class="actions ng-foot"><button class="btn sm" data-act="ngBack" aria-label="Back">←</button>${extra}<button class="btn sm" data-act="ngRandom">Random</button><button class="btn sm" data-act="ngUnemployed">No club</button><button class="btn sm pri grow" data-act="ngNext" ${NG.club && NG.club !== 'none' ? '' : 'disabled'}><span style="display:block;overflow:hidden;text-overflow:ellipsis">${NG.club && NG.club !== 'none' ? `${esc(D.allClubRows().find((r) => 'c_' + r[1] === NG.club)[0])} →` : 'Next →'}</span></button></div>`;
      const rowOf = (code) => D.allClubRows().find((r) => r[1] === code);
      if (view === 'found') {
        body = UI.ngFoundView();
      } else if (view === 'ask') {
        // (arranged by continent: each has an "anywhere in" line, then its nations, each with its leagues)
        const leagueOpts = G.byContinent()
          .map(
            (c) =>
              `<optgroup label="${esc(c.name.toUpperCase())}"><option value="cont:${c.key}" ${NG.want.where === 'cont:' + c.key ? 'selected' : ''}>Anywhere in ${esc(c.name)}</option>${c.nations
                .map(
                  (nat) =>
                    `<option value="nat:${nat}" ${NG.want.where === 'nat:' + nat ? 'selected' : ''}>${D.NATIONS[nat].flag} ${esc(D.NATIONS[nat].name)}</option>${D.LEAGUES.filter(
                      (l) => l.nat === nat,
                    )
                      .map(
                        (l) =>
                          `<option value="${l.id}" ${NG.want.where === l.id ? 'selected' : ''}>&nbsp;&nbsp;&nbsp;${esc(l.name)}</option>`,
                      )
                      .join('')}`,
                )
                .join('')}</optgroup>`,
          )
          .join('');
        body = `<div class="h1" style="margin-top:4vh">Choose your club</div><div class="tag">Don't know the clubs yet? Three questions and we'll suggest three.</div>
          <div class="ng-label">How hard?</div>${seg('diff', [
            ['relaxed', 'Relaxed'],
            ['balanced', 'Balanced'],
            ['fight', 'A real fight'],
          ])}
          <div class="tiny" style="color:#6f7f96;margin-top:6px">${{ relaxed: 'A strong, well-funded club that is expected to win.', balanced: 'Mid-table, with room to grow.', fight: 'Expected to struggle with little money, up to relegation favourites.' }[NG.want.diff]}</div>
          <div class="ng-label">What kind of project?</div>${seg('project', [
            ['trophies', 'Win trophies now'],
            ['rebuild', 'Rebuild a giant'],
            ['youth', 'Develop youth'],
            ['underdog', 'Underdog climb'],
          ])}
          <div class="ng-label">Where?</div><select id="ng-where"><option value="any" ${NG.want.where === 'any' ? 'selected' : ''}>Anywhere in the world</option>${leagueOpts}</select>
          <div class="actions" style="margin-top:18px"><button class="btn pri" data-act="ngSuggest">Suggest clubs</button><button class="btn" data-act="ngView" data-v="browse">Browse all ${U.plural(D.facts().clubs, 'club')}</button></div>
          <div class="actions" style="margin-top:8px"><button class="btn sm" data-act="ngStories">Story starts</button><button class="btn sm" data-act="ngFirst">Good first clubs</button></div>
          <div class="actions" style="margin-top:8px"><button class="btn sm" data-act="ngFound">Create your own club</button></div>
          ${UI.dbCard()}
          ${foot('')}`;
      } else if (view === 'story') {
        body = `<div class="h1" style="margin-top:2vh">Story starts</div><div class="tag">A club with something at stake. Tap one to see its story.</div><div class="sp"></div>
          ${NG.stories
            .map((x) => {
              const l = G.entry(x.code).l,
                n = D.NATIONS[l.nat];
              return `<div class="tiny" style="color:#9fb0c5;margin:12px 0 4px">${UI.ico(x.icon)} <b style="color:#e6edf6">${esc(x.title)}</b> · ${esc(x.blurb)}</div>${row(rowOf(x.code), `Tier ${l.tier}`, G.hook(x.code), `${n.flag} ${esc(n.name)} · ${esc(l.name)}`)}<div class="tiny" style="margin:2px 0 0"><button class="btn sm" data-act="ngStoryAgain" data-id="${x.id}">Show another club like this</button></div>`;
            })
            .join('')}
          <div class="actions" style="margin-top:10px"><button class="btn sm" data-act="ngView" data-v="ask">Change answers</button><button class="btn sm" data-act="ngView" data-v="browse">Browse all</button></div>
          ${foot('')}`;
      } else if (view === 'first') {
        body = `<div class="h1" style="margin-top:2vh">Good first clubs</div><div class="tag">A fair job, a top division and a story to learn from, each in a different league.</div><div class="sp"></div>
          ${NG.firsts
            .map((code) => {
              const l = G.entry(code).l,
                n = D.NATIONS[l.nat];
              return row(rowOf(code), `Tier ${l.tier}`, G.hook(code), `${n.flag} ${esc(n.name)} · ${esc(l.name)}`);
            })
            .join('')}
          <div class="actions" style="margin-top:6px"><button class="btn sm" data-act="ngFirst">Six others</button><button class="btn sm" data-act="ngView" data-v="ask">Change answers</button></div>
          ${foot('')}`;
      } else if (view === 'rec') {
        body = `<div class="h1" style="margin-top:2vh">Three clubs for you</div><div class="tag">Tap one to see its story. ${NG.recs.length ? '' : 'Nothing matches that: loosen a question.'}</div><div class="sp"></div>
          ${NG.recs
            .map((x) => {
              const l = G.entry(x.code).l,
                n = D.NATIONS[l.nat];
              return row(rowOf(x.code), `Tier ${l.tier}`, x.reason, `${n.flag} ${esc(n.name)} · ${esc(l.name)}`);
            })
            .join('')}
          <div class="actions" style="margin-top:6px"><button class="btn sm" data-act="ngSuggest">Three others</button><button class="btn sm" data-act="ngView" data-v="ask">Change answers</button><button class="btn sm" data-act="ngView" data-v="browse">Browse all</button></div>
          ${foot('')}`;
      } else {
        body = `<div class="h1" style="margin-top:2vh">Browse all clubs</div><div class="tag">Every club has an identity and a difficulty. The board and fans will judge you by them.</div><div class="sp"></div>
          <div class="ng-find"><input type="search" id="ng-q" placeholder="Search club or city" value="${esc(NG.q)}" autocomplete="off"></div>
          <div class="ng-conts">${G.byContinent()
            .map((c) => {
              const inC = (id) => {
                const l = D.LEAGUES.find((x) => x.id === id);
                return l && G.continentOf(l.nat) === c.key;
              };
              const on = NG.lg === 'cont:' + c.key || inC(NG.lg);
              return `<select class="ng-lg ${on ? 'on' : ''}" data-k="${c.key}" aria-label="${esc(c.name)}">${on ? '' : `<option value="" disabled hidden selected>${esc(c.name)}</option>`}<option value="cont:${c.key}" ${NG.lg === 'cont:' + c.key ? 'selected' : ''}>${esc(c.name)}: all</option>${c.nations
                .map(
                  (nat) =>
                    `<optgroup label="${D.NATIONS[nat].flag} ${esc(D.NATIONS[nat].name)}">${D.LEAGUES.filter(
                      (l) => l.nat === nat,
                    )
                      .map((l) => `<option value="${l.id}" ${NG.lg === l.id ? 'selected' : ''}>${esc(l.name)}</option>`)
                      .join('')}</optgroup>`,
                )
                .join('')}</select>`;
            })
            .join(
              '',
            )}${NG.lg !== 'all' || NG.rg ? '<button class="chip" data-act="ngLgAll">All leagues and regions</button>' : ''}</div>
          ${UI.ngRegionPicker()}
          <div class="seg" style="margin:0 0 4px">${[
            ['all', 'Any'],
            ['relaxed', 'Relaxed'],
            ['balanced', 'Balanced'],
            ['tough', 'Tough'],
            ['brutal', 'Brutal'],
          ]
            .map(([v, t]) => `<button class="${NG.df === v ? 'on' : ''}" data-act="ngDiff" data-v="${v}">${t}</button>`)
            .join('')}</div>
          <div id="ng-list">${UI._ngList()}</div>
          ${foot('<button class="btn sm" data-act="ngView" data-v="ask" aria-label="Questions">?</button>')}`;
      }
    } else {
      // (a first career is offered the short way first: straight past the pre-season to a match to play)
      const first = FM.Save.SLOTS.every((n) => !UI.slotMeta(n));
      // Your world: what's in it and the rules it plays by (each competition's real ones; not chosen here)
      body = `<div class="h1" style="margin-top:4vh">Your world</div><div class="tag">Real league structures and rules, simplified where the game needs it.</div>
        ${(() => {
          const code = NG.club && NG.club !== 'none' ? String(NG.club).replace(/^c_/, '') : null;
          const lg = code && D.LEAGUES.find((l) => D[l.clubs].some((r) => r[1] === code));
          return lg
            ? `<details style="margin-top:14px"><summary class="small b" style="color:#c8ff3d;cursor:pointer;padding:6px 0">${esc(lg.name)} — format, relegation, cups and squad rules</summary>${UI.leagueRules(lg)}</details>`
            : '<div class="small" style="color:#c9d4e3;margin-top:16px;line-height:1.6">Three points for a win and five substitutions, as everywhere today. Each league has its own promotion and relegation, continental places and foreign-player rules; you will see your league\'s when you take a job. Knockout ties go to extra time and penalties, with no away-goals rule.</div>';
        })()}
        ${UI.dbCard()}
        ${UI.simSetup()}
        <details style="margin-top:16px"><summary class="tiny" style="color:#6f7f96;cursor:pointer">What is in the world</summary><div class="tiny" style="color:#6f7f96;margin-top:8px;line-height:1.5">${U.plural(D.facts().clubs, 'club')} in ${U.plural(D.facts().leagues, 'league')} across ${U.plural(D.facts().nations, 'nation')}, in three simulation tiers. Full: ${tierList('full')} — every match in the engine. Light: ${tierList('light')} — every fixture played by a fast statistical model (your own league, and the leagues just above and below it, always play in the full engine). Minimal: ${tierList('minimal')} — scores only, squads for scouting. ${D.facts().continentalCups} continental cups, feed a World Club Championship, and ${D.facts().domesticCups} domestic cups run alongside them. National teams play qualifiers and friendlies in two double-header breaks, with the World Championship every four years and continental championships in between.</div></details>
        ${NG.club === 'none' ? `<div class="small" style="color:#c8ff3d;margin-top:14px;line-height:1.5">You start out of work, with a modest reputation. Clubs in your range will make offers over the first weeks — the struggling ones first.${noClubWorldNote()}</div>` : ''}
        ${NG.club === 'none' ? '' : '<div class="tiny" style="color:#9fb0c5;margin-top:14px;line-height:1.5">“To first match” skips the pre-season. Offers and questions from those days wait in your feed.</div>'}
        <div class="actions ng-foot"><button class="btn sm" data-act="ngBack" aria-label="Back">←</button>${
          NG.club === 'none'
            ? '<button class="btn sm pri grow" data-act="ngStart">Start career — no club yet</button>'
            : `<button class="btn sm grow ${first ? '' : 'pri'}" data-act="ngStart">Start career</button><button class="btn sm grow ${first ? 'pri' : ''}" data-act="ngStart" data-quick="1">To first match</button>`
        }</div>`;
    }
    app.innerHTML = `<div class="title">${body}</div>`;
    if ($('#ng-flg')) UI.ngFoundBind();
    const simBox = $('#ng-sim');
    if (simBox) simBox.addEventListener('toggle', () => (NG.simOpen = simBox.open));
    // Profile fields update as you type; the preview line follows along
    const preview = () => {
      const el = $('#ng-preview');
      if (el) el.textContent = `${NG.fn} ${NG.ln}`.trim() || 'Your name';
    };
    const clearNameError = () => {
      if (!$('#ng-err').hidden) nameError();
    };
    const ngWhere = $('#ng-where');
    if (ngWhere) ngWhere.addEventListener('change', () => (NG.want.where = ngWhere.value));
    const ngQ = $('#ng-q'),
      ngLgs = document.querySelectorAll('.ng-lg');
    if (ngQ)
      ngQ.addEventListener('input', () => {
        NG.q = ngQ.value;
        $('#ng-list').innerHTML = UI._ngList();
      });
    const ngRg = $('#ng-rg');
    if (ngRg)
      ngRg.addEventListener('change', () => {
        NG.rg = ngRg.value;
        UI.newCareer();
      });
    ngLgs.forEach((sel) =>
      sel.addEventListener('change', () => {
        NG.lg = sel.value;
        UI.newCareer(); // (the other continents' menus go back to their names)
      }),
    );
    const fn = $('#ng-fn'),
      ln = $('#ng-ln'),
      nat = $('#ng-nat');
    if (fn)
      fn.addEventListener('input', () => {
        NG.fn = fn.value;
        clearNameError();
        preview();
      });
    if (ln)
      ln.addEventListener('input', () => {
        NG.ln = ln.value;
        clearNameError();
        preview();
      });
    if (nat)
      nat.addEventListener('change', () => {
        NG.nat = nat.value;
        UI.newCareer();
      });
  };
  UI.acts.ngLiveEdit = (d) => {
    NG.liveEdit = d.v === 'true';
    UI.newCareer();
  };
  UI.acts.ngWorld = (d) => {
    NG.world = d.v === 'random' ? 'random' : 'fixed';
    UI.newCareer();
  };
  // The prepared world (tools/buildworld.mjs): made when the game was built, so a new career loads it instead of generating one.
  // Null when there is none for this build (a game run from its sources, an older build, a failed download): the world is made then.
  UI.loadPreparedWorld = async function () {
    try {
      const tag = document.querySelector('script[src*="sim.min.js"]'),
        want = tag && /[?&]v=(\w+)/.exec(tag.src);
      if (!want) return null;
      FM.mark('world-start');
      const meta = await fetch('data/world.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null));
      if (!meta || meta.sim !== want[1]) return null;
      // (a phone, a tablet: the world without the players' past, which a page of their browser engine can hold; a computer opens the full one)
      const small =
        meta.phone &&
        ((FM.Native && FM.Native.isNative && FM.Native.isNative()) ||
          (window.matchMedia && matchMedia('(pointer: coarse)').matches));
      const res = await fetch(small ? 'data/' + meta.phone.file : 'data/world.touchline');
      if (!res.ok) return null;
      const bytes = new Uint8Array(await res.arrayBuffer());
      FM.mark('world-downloaded');
      const text = await FM.Save.gunzip(bytes);
      FM.mark('world-unzipped');
      const st = FM.Save.unpack(text, { world: true }).state;
      FM.mark('world-ready');
      return st;
    } catch (e) {
      console.warn('The prepared world was not used', e);
      return null;
    }
  };
  UI.acts.ngSlot = (d) => {
    NG.slot = +d.n;
    UI.newCareer();
  };
  UI.acts.ngAvatar = (d) => {
    NG.avatar = { ...NG.avatar, e: d.e };
    UI.newCareer();
  };
  UI.acts.ngAvatarBg = (d) => {
    NG.avatar = { ...NG.avatar, bg: d.bg };
    UI.newCareer();
  };
  UI.acts.ngBack = () => {
    if (NG.step === 0) UI.title();
    else {
      NG.step--;
      UI.newCareer();
    }
  };
  UI.acts.ngNext = () => {
    if (NG.step === 0) {
      const missing = nameError();
      if (missing.length) return $('#ng-' + missing[0]).focus();
    }
    if (NG.step === 1 && !NG.club) return;
    NG.step++;
    UI.newCareer();
  };
  // Database: the built-in world, or one imported from a file (FM.DbImport reads the formats it has adapters for)
  UI.dbCard = function () {
    const r = NG.db;
    const body = !r
      ? `<div class="tiny" style="color:#9fb0c5;margin-top:6px;line-height:1.5">Most people start in the built-in world. If you have a world file of your own (from the editor, or a set of spreadsheet tables), you can load it here: it can rename clubs, change ratings, add players and bring past seasons.</div><button class="btn sm" style="margin-top:10px" data-act="ngDbPick">Import a world file…</button>`
      : r.ok
        ? `<div class="small b" style="margin-top:6px;color:#c8ff3d">${esc(r.summary.name)}${r.summary.author ? ` <span style="color:#9fb0c5;font-weight:400">by ${esc(r.summary.author)}</span>` : ''}</div>
          ${r.summary.description ? `<div class="tiny" style="color:#c9d4e3;margin-top:4px">${esc(r.summary.description)}</div>` : ''}
          <div class="tiny" style="color:#9fb0c5;margin-top:6px">${U.plural(r.summary.clubs, 'club')}${r.summary.newClubs ? ` (${r.summary.newClubs} new)` : ''} · ${U.plural(r.summary.leagues, 'league')}${r.summary.newLeagues ? ` (${r.summary.newLeagues} new)` : ''} · ${U.plural(r.summary.playerRows, 'player')} · ${r.summary.seasons} past seasons${r.summary.startYear ? ` · starts ${r.summary.startYear}` : ''}</div>
          ${
            r.warnings.length
              ? `<details style="margin-top:6px"><summary class="tiny" style="color:#fbbf24;cursor:pointer">${r.warnings.length} warning${r.warnings.length > 1 ? 's' : ''}</summary>${r.warnings
                  .slice(0, 12)
                  .map((w) => `<div class="tiny" style="color:#9fb0c5;margin-top:3px">• ${esc(w)}</div>`)
                  .join('')}</details>`
              : ''
          }
          <button class="btn sm" style="margin-top:10px" data-act="ngDbClear">Use the built-in world instead</button>`
        : '';
    const err =
      NG.dbErr && NG.dbErr.length
        ? `<div class="tiny" style="color:#f87171;margin-top:8px;line-height:1.5">${NG.dbErr
            .slice(0, 6)
            .map((e) => `• ${esc(e)}`)
            .join('<br>')}</div>`
        : '';
    return `<details class="card" style="margin-top:16px;padding:12px 14px" ${r ? 'open' : ''}><summary class="small b" style="cursor:pointer;min-height:24px">Advanced: your own world</summary>${body}${err}<div class="actions" style="margin-top:10px"><button class="btn sm" data-act="edOpen">${r && r.ok ? 'Edit this world' : 'World editor'}</button></div></details>`;
  };
  // The clubs and leagues the picker lists just changed (a database came or went): a club chosen before may be gone, and
  // the filters and suggestions were made against the old list
  const ngDataChanged = () => {
    Object.assign(NG, { founding: false, found: null });
    if (NG.view === 'found') NG.view = 'ask';
    const there = NG.club && NG.club !== 'none' && D.allClubRows().some((r) => 'c_' + r[1] === NG.club);
    if (NG.club !== 'none' && !there) {
      NG.club = null;
      NG.step = Math.min(NG.step, 1);
    }
    Object.assign(NG, { recs: [], lg: 'all', rg: '', df: 'all', q: '' });
  };
  // The rules a database sets (the points for a win, the substitutes, two-legged ties and away goals): the rest of a world's
  // rules are each competition's real ones
  UI._dbRules = (def) => {
    const r = (def && def.rules) || {};
    return Object.fromEntries(
      ['win', 'subs', 'twoLegs', 'awayGoals', 'reg', 'foreignLimit'].filter((k) => r[k] != null).map((k) => [k, r[k]]),
    );
  };
  UI._ng = () => NG;
  UI._ngDataChanged = ngDataChanged;
  UI.acts.ngDbPick = async () => {
    const picked = await FM.Native.pickFiles(FM.DbImport.accept());
    if (!picked.length) return;
    const r = FM.DbImport.import(picked.map((f) => ({ name: f.name, text: FM.DbImport.decode(f.bytes) })));
    if (r.ok) FM.DbImport.stage(r); // the club picker now shows the database's clubs
    NG.db = r.ok ? r : null;
    if (r.ok) ngDataChanged();
    NG.dbErr = r.ok ? [] : r.errors;
    UI.newCareer();
  };
  UI.acts.ngDbClear = () => {
    FM.DbImport.clear();
    NG.db = null;
    ngDataChanged();
    NG.dbErr = [];
    UI.newCareer();
  };
  UI.acts.ngWant = (d) => {
    NG.want[d.k] = d.v;
    UI.newCareer();
  };
  // The real-life regions the clubs sit in (Bavaria, Yorkshire, Catalonia ...), by nation, for the club browser: a select of the
  // regions that have clubs, grouped by nation, so a start can be chosen by where a club really is
  UI.ngRegionPicker = () => {
    const by = {};
    for (const l of D.LEAGUES)
      for (const r of D[l.clubs]) {
        if (r[9]) continue;
        const g = D.clubRegion({ id: 'c_' + r[1], nat: l.nat });
        if (g) (by[l.nat] = by[l.nat] || {})[g] = (by[l.nat][g] || 0) + 1;
      }
    const nations = Object.keys(by).sort((a, b) => D.NATIONS[a].name.localeCompare(D.NATIONS[b].name));
    if (!nations.length) return '';
    return `<div class="ng-conts" style="margin-top:6px"><select id="ng-rg" class="${NG.rg ? 'on' : ''}" aria-label="Real-life region"><option value="">Any real-life region</option>${nations
      .map(
        (nat) =>
          `<optgroup label="${D.NATIONS[nat].flag} ${esc(D.NATIONS[nat].name)}">${Object.keys(by[nat])
            .sort((a, b) => a.localeCompare(b))
            .map(
              (g) =>
                `<option value="${esc(nat + '|' + g)}" ${NG.rg === nat + '|' + g ? 'selected' : ''}>${esc(g)} (${by[nat][g]})</option>`,
            )
            .join('')}</optgroup>`,
      )
      .join('')}</select></div>`;
  };
  UI.acts.ngLgAll = () => {
    NG.lg = 'all';
    NG.rg = '';
    UI.newCareer();
  };
  UI.acts.ngDiff = (d) => {
    NG.df = d.v;
    UI.newCareer();
  };
  UI.acts.ngView = (d) => {
    NG.view = d.v;
    UI.newCareer();
  };
  UI.acts.ngSuggest = () => {
    const seen = NG.view === 'rec' ? NG.recs.map((x) => x.code) : [];
    NG.recs = FM.Guide.recommend(NG.want, seen);
    if (!NG.recs.length) NG.recs = FM.Guide.recommend(NG.want, []);
    NG.view = 'rec';
    UI.newCareer();
  };
  UI.acts.ngStories = () => {
    NG.stories = FM.Guide.stories();
    NG.view = 'story';
    UI.newCareer();
  };
  UI.acts.ngStoryAgain = (d) => {
    const skip = Object.fromEntries(NG.stories.map((x) => [x.id, x.code]));
    const fresh = FM.Guide.stories(skip).find((x) => x.id === d.id);
    if (fresh) NG.stories = NG.stories.map((x) => (x.id === d.id ? fresh : x));
    UI.newCareer();
  };
  UI.acts.ngFirst = () => {
    NG.firsts = FM.Guide.firstClubs();
    NG.view = 'first';
    UI.newCareer();
  };
  UI.acts.ngUnemployed = () => {
    NG.founding = false;
    NG.club = 'none';
    NG.step = 2;
    UI.newCareer();
  };
  UI.acts.ngClub = (d) => {
    NG.founding = false;
    NG.club = d.id;
    const y = $('.title').scrollTop;
    UI.newCareer();
    $('.title').scrollTop = y;
  };
  // Pick any club at random and scroll it into view
  UI.acts.ngRandom = () => {
    NG.founding = false;
    const all = D.allClubRows()
      .filter((r) => !r[9]) // not a B team
      .map((r) => 'c_' + r[1])
      .filter((id) => id !== NG.club);
    NG.club = U.pick(all);
    Object.assign(NG, { view: 'browse', q: '', lg: 'all', rg: '', df: 'all' });
    UI.newCareer();
    const el = document.querySelector(`[data-act=ngClub][data-id="${NG.club}"]`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    UI.toast('Fate has chosen…');
  };
  UI.acts.ngStart = (d) => {
    UI.flushSave();
    const quick = !!(d && d.quick);
    $('#app').innerHTML =
      `<div class="title"><div class="logo" style="font-size:40px">Building<br>your world<span>…</span></div><div class="tag">Generating clubs, players, personalities and scouting networks. This takes a little while on a phone.</div><div class="buildbar" aria-hidden="true"><i></i></div><div class="small" id="ng-step" role="status" aria-live="polite" style="color:#e6edf6;margin-top:14px">Starting…</div><div class="tiny" style="color:#9fb0c5;margin-top:18px;line-height:1.6;max-width:300px"><b style="color:#e6edf6">While you wait</b><br>${U.pick(['Continue plays forward until something needs you: nothing slips past.', 'Stars are measured against your own league: three and a half is a typical starter there.', 'Young players grow with minutes; a talented teenager on the bench stalls.', 'Every signing needs a registration place under your league rules.', 'A tired side concedes late goals: rotate before a run of games.'])}</div></div>`;
    // (the step shown under the bar: named before it starts and the screen given a frame to paint it, so a long step is not a frozen page)
    const step = (text, pct) =>
      new Promise((resolve) => {
        const el = $('#ng-step');
        if (el) el.textContent = pct != null ? `${text} ${pct}%` : text;
        setTimeout(resolve, 30);
      });
    // A long job made in steps (a generator that yields { text, pct }): the screen is given a frame whenever a step has run for a moment,
    // so the bar moves and a phone does not look frozen
    const runSteps = async (gen, base) => {
      let last = Date.now(),
        r;
      while (!(r = gen.next()).done) {
        if (Date.now() - last > 120) {
          const el = $('#ng-step');
          if (el && r.value) el.textContent = `${base || r.value.text}${r.value.pct != null ? ` ${r.value.pct}%` : ''}`;
          await new Promise((resolve) => setTimeout(resolve, 0));
          last = Date.now();
        }
      }
      return r.value;
    };
    setTimeout(async () => {
      const theme = (FM.S && FM.S.settings) || { theme: document.documentElement.dataset.theme || 'dark', speed: 1 };
      FM.S = null;
      await step('Choosing the leagues you play in', 5);
      // your league and the two next to it are fully simulated whatever else was chosen
      const locked = lockedLeagues(),
        sims = Object.fromEntries(D.LEAGUES.map((l) => [l.id, simOfLeague(l, locked)]));
      let built = false;
      if (NG.db && NG.db.ok) {
        try {
          FM.DbImport.build(NG.db.def, {
            ...W.REAL_RULES,
            ...UI._dbRules(NG.db.def),
            sims,
          });
          built = true;
        } catch (e) {
          console.warn(e);
          UI.toast('The database could not load, so the built-in world is used: ' + e.message.split('\n')[0], 5000);
        }
      }
      // The shared world was made when the game was built (tools/buildworld.mjs): loading it takes seconds, making one minutes
      let prepared = false;
      if (!built && NG.world !== 'random') {
        await step('Opening the shared world', 15);
        const state = await UI.loadPreparedWorld();
        if (state) {
          await step('Setting up the leagues', 55);
          FM.DbImport.restore(state);
          FM.S = state;
          W.fitPreparedWorld(sims);
          built = prepared = true;
        }
      }
      if (!built) {
        await step('Making every club and player: the longest step, a few minutes on a phone', 20);
        await runSteps(W.newWorldSteps({ ...W.REAL_RULES, sims }));
      }
      await step('Taking charge of your club', 70);
      FM.S.settings = { ...theme, noLiveEdit: !NG.liveEdit };
      if (!prepared) FM.Season.init();
      if (NG.club === 'none') {
        // A career without a club: a modest reputation and offers from the lower leagues
        W.newManager(ngProfile(), 38, NG.nat);
        if (!FM.S.staffPool) W.refreshStaffPool();
        W.goUnemployed('start');
      } else if (!NG.founding) W.takeCharge(NG.club, ngProfile());
      await step(prepared ? 'Filling the squads' : 'Writing the history', 85);
      if (prepared)
        W.topUpFullSquads(); // (the leagues you play in full need the bigger squads)
      else {
        await runSteps(W.seedHistorySteps());
        await runSteps(W.seedLegendsSteps());
      }
      // (a club of your own is founded once the world and its past are made, so the past stays with the club it replaces)
      let founded = null;
      if (NG.founding) {
        founded = FM.Found.found(NG.found);
        W.takeCharge(founded.id, ngProfile());
        if (prepared) W.topUpFullSquads();
      }
      await step('Saving your career', 95);
      FM.Stories.welcome();
      if (founded) FM.Found.announce(founded);
      UI.slot = NG.slot;
      UI.forgetPlace(NG.slot);
      UI.save();
      UI.tab = 'home';
      UI._newCareer = true; // (the first-time tutorial follows a new career)
      UI.mount();
      // (the home screen's skip, gone on with until there is a match: an offer or a question of the first days waits in the feed)
      for (let i = 0; quick && i < 10 && !FM.Season.userFixture() && W.employed(); i++) await UI.acts.skipToMatchGo();
    }, 60);
  };
})();
