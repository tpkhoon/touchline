// Fast unit tests for the pure functions (a few seconds, no world is built): text helpers, name rules, the name generator's
// shares, the signing rules, the escaping, the real-stats converter. The deploy runs these before it publishes (npm run test:unit);
// the long simulation tests (npm run test:quick, test:suite, test:long) stay for before a release.
//   node tools/unit.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadSim, ROOT } from './harness.mjs';

const { FM, ctx } = loadSim(5);
const U = FM.U,
  D = FM.D,
  W = FM.W;
const WD_validatePlayer = (p) => FM.WorldDef.validatePlayer(p, { clubs: new Set(), year: 2026 }).errors;
const fails = [];
let n = 0;
const eq = (got, want, what) => {
  n++;
  if (JSON.stringify(got) !== JSON.stringify(want))
    fails.push(`${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
};
const ok = (cond, what) => {
  n++;
  if (!cond) fails.push(what);
};

// ---- qualifying: the groups add up with the places ----
{
  const I = FM.Intl;
  // the World Championship's table: the pools' places and the play-off places make the finals' size
  const wc = I.TOURNS.world[0];
  eq(
    wc.pools.reduce((a, p) => a + p[1], 0) + wc.playoff,
    wc.size,
    'the places of the world pools and the play-off make the finals',
  );
  for (const [n, slots, size, runners] of [
    [36, 8, 4, false], // Asia after its first round: nine groups of four for eight places
    [33, 6, 4, false], // North America after its first round
    [53, 14, 4, false], // Europe
    [7, 3, 4, false],
    [50, 20, 4, false],
  ]) {
    const g = I.groupCount(n, slots, size, runners);
    ok(
      g <= slots || Math.ceil(n / 6) > slots,
      `${n} teams for ${slots} places are drawn in ${g} groups: a group winner has no place`,
    );
    ok(Math.floor(n / g) >= (n >= 12 ? 4 : 3), `${n} teams in ${g} groups leave a group of ${Math.floor(n / g)}`);
    ok(
      Math.ceil(n / g) <= 6,
      `${n} teams in ${g} groups leave a group of ${Math.ceil(n / g)} (the window has six matchdays)`,
    );
  }
  eq(I.groupCount(53, 8, 6, true), 9, 'a pool with a runners-up play-off keeps its groups');
  // a ground follows the division: the top flight keeps its capacity, a lower division holds it to what it fills
  {
    const lg = (t) => D.LEAGUES.find((l) => l.tier === t).id;
    for (const h of [
      { prof: 17, amb: 14 },
      { loy: 17 },
      { amb: 17, loy: 5 },
      { temp: 3 },
      { prof: 4 },
      { amb: 17, loy: 12 },
      { prof: 15 },
      {},
    ]) {
      const per = W.personality({ prof: 10, amb: 10, loy: 10, temp: 10, ...h });
      ok(!!W.PERSONALITY_DESC[per], `personality "${per}" has a description`);
    }
    eq(W.groundCap(70000, lg(1), 'giant', false), 70000, 'a top-flight ground is not held down');
    eq(W.groundCap(70000, lg(2), 'giant', false), 36000, 'a second-division ground is held to 36,000');
    eq(W.groundCap(70000, lg(3), 'fallen', false), 27500, 'a fallen club of the third division keeps a quarter more');
    eq(W.groundCap(5000, lg(4), 'youth', false), 5000, 'a small ground is left as it is');
    eq(W.groundCap(70000, lg(4), 'youth', true), 70000, 'a capacity from reputation is left as it is');
  }
  // a squad is balanced: a pool deep in one position does not fill it, and every part of the pitch is covered
  const mk = (pos, n, ca) => Array.from({ length: n }, (_, i) => ({ pos, ca: ca - i, id: pos + i }));
  const ordered = [
    ...mk('CB', 14, 80),
    ...mk('ST', 2, 70),
    ...mk('CM', 3, 60),
    ...mk('FB', 2, 55),
    ...mk('GK', 4, 50),
  ].sort((a, b) => b.ca - a.ca);
  const sq = I.balanced(ordered, 23);
  eq(sq.length, 23, 'a balanced squad has 23');
  const cnt = (g) => sq.filter((p) => D.POS_GROUP[p.pos] === g).length;
  ok(
    cnt('GK') >= 3 && cnt('MID') >= 3 && cnt('ATT') >= 2,
    `a balanced squad leaves a part of the pitch bare (GK ${cnt('GK')}, MID ${cnt('MID')}, ATT ${cnt('ATT')})`,
  );
}

// ---- text: plurals and a / an ----
eq(U.plural(1, 'point'), '1 point', 'plural of one');
eq(U.plural(0, 'point'), '0 points', 'plural of none');
eq(U.plural(2, 'cap'), '2 caps', 'plural of two');
eq(U.plural(1, 'match', 'matches'), '1 match', 'an irregular plural of one');
eq(U.plural(3, 'match', 'matches'), '3 matches', 'an irregular plural');
eq(U.plural('1', 'goal'), '1 goal', 'plural of a count written as text');
eq(U.a('attacking midfielder'), 'an attacking midfielder', 'an before a vowel');
eq(U.a('giant'), 'a giant', 'a before a consonant');
eq(U.a('ST'), 'an ST', 'an before an acronym said with a vowel (ess-tee)');
eq(U.a('CB'), 'a CB', 'a before an acronym said with a consonant (see-bee)');
eq(U.a('AM'), 'an AM', 'an before AM');
eq(U.a('hour'), 'an hour', 'an before a silent h');
eq(U.a('university'), 'a university', 'a before a yoo sound');
eq(U.a('European'), 'a European', 'a before a yoo sound (Eu)');

// ---- escaping ----
eq(U.esc('<b>"x" & \'y\'</b>'), '&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;', 'esc');
eq(String(U.html`<b>${'<script>'}</b>`), '<b>&lt;script&gt;</b>', 'html escapes what goes in');
eq(String(U.html`<i>${U.raw('<u>ok</u>')}</i>`), '<i><u>ok</u></i>', 'raw passes through');
eq(String(U.html`<p>${U.html`<b>${'&'}</b>`}</p>`), '<p><b>&amp;</b></p>', 'html nests without escaping twice');
eq(
  String(U.html`<ul>${['a<', 'b'].map((x) => U.html`<li>${x}</li>`)}</ul>`),
  '<ul><li>a&lt;</li><li>b</li></ul>',
  'html joins lists',
);
eq(String(U.html`${null}${undefined}${0}`), '0', 'html treats nothing as empty and zero as zero');

// ---- text from other people's files ----
eq(
  U.clean('<img src=x onerror=alert(1)>"Bob"'),
  'img src=x onerror=alert(1)Bob',
  'clean takes out < > " and control characters',
);
eq(U.clean("O'Neill & Sons"), "O'Neill & Sons", 'clean leaves apostrophes and ampersands');
{
  const bad = {
    clubs: [{ name: '<b>Evil</b>', nick: 'He said "hi"', ok: 'Fine', n: 3 }],
    deep: { a: [{ b: ['<x>'] }] },
  };
  const changed = U.cleanDeep(bad);
  eq(
    [changed, bad.clubs[0].name, bad.clubs[0].nick, bad.deep.a[0].b[0], bad.clubs[0].ok],
    [3, 'bEvil/b', 'He said hi', 'x', 'Fine'],
    'cleanDeep cleans nested text',
  );
}
{
  // a malicious database file is cleaned as it is read, whatever its format
  const def = JSON.parse(JSON.stringify(FM.WorldDef.blank('<script>alert(1)</script>')));
  def.meta.author = 'a"onmouseover="x';
  const read = FM.DbImport.read([{ name: 'x.json', text: JSON.stringify(def) }]);
  ok(!/[<>"]/.test(read.def.meta.name + read.def.meta.author), 'a database name or author keeps a < > or "');
  ok(
    read.notes.some((x) => /taken out/.test(x)),
    'the reader says it took characters out',
  );
}

// ---- names ----
ok(D.isRude('Fuck City') && D.isRude('SEX') && D.isRude('Mierda FC'), 'rude names are caught');
ok(!D.isRude('Dickens United') && !D.isRude('Cocker Town') && !D.isRude('Baywick United'), 'real names are not rude');
ok(W.nickClash('Canaries', ['#6cabdd', '#1c2c5b']), 'a Canaries nickname on a blue kit clashes');
ok(!W.nickClash('Canaries', ['#ffd100', '#111111']), 'a Canaries nickname on a yellow kit fits');
ok(!W.nickClash('Hammers', ['#6cabdd', '#1c2c5b']), 'a nickname that names no colour never clashes');
const roll = (nat, k = 3000) => Array.from({ length: k }, () => W.pickSurname(nat));
const share = (list, set) => list.filter((x) => set.includes(x)).length / list.length;
ok(share(roll('KOR'), ['Kim', 'Lee', 'Park']) > 0.38, 'Korean surnames follow their real shares');
ok(share(roll('VIE'), ['Nguyễn']) > 0.3, 'Nguyễn is the commonest Vietnamese surname');
ok(
  roll('VIE').every((x) => !/^(Nguyen|Tran|Pham)$/.test(x)),
  'Vietnamese surnames keep their accents',
);
for (const nat of Object.keys(D.SURNAME_WEIGHTS)) {
  const total = Object.values(D.SURNAME_WEIGHTS[nat]).reduce((a, b) => a + b, 0);
  ok(total > 0 && total < 100, `${nat}: the listed surname shares add up to ${total}`);
}
const dup = (nat) => {
  const N = D.NATIONS[nat];
  return N.fn.length === new Set(N.fn).size && N.ln.length === new Set(N.ln).size;
};
ok(['ENG', 'ESP', 'KOR', 'VIE', 'SGP'].every(dup), 'a nation lists a name twice');
// communities: no Malay first name with a Chinese surname
const malayFn = new Set(D.NAME_POOLS.malay.fn);
const chinese = new Set(['Tan', 'Lim', 'Lee', 'Ng', 'Goh', 'Teo', 'Chua', 'Koh', 'Ong', 'Wong']);
ok(
  Array.from({ length: 1500 }, () => W.rollName('SGP', null, 2000)).every(
    (x) => !(malayFn.has(x.fn) && chinese.has(x.ln)),
  ),
  'Singapore mixes communities in a name',
);
ok(
  Array.from({ length: 300 }, () => W.rollName('KSA', null, 2000)).every((x) => /^Al-/.test(x.ln)),
  'a Saudi surname without Al-',
);

// ---- signing rules ----
const club = (policy) => ({ name: 'Test FC', policy });
const man = (o) => ({ nat: 'AUT', nat2: null, heritage: null, ...o });
const R = FM.Reg;
ok(R.policy(club(null), man({})).ok, 'a club without a rule signs anyone');
ok(R.policy(club({ nat: 'AUT', label: 'Austrian' }), man({})).ok, 'a nation rule takes its own nation');
ok(!R.policy(club({ nat: 'AUT', label: 'Austrian' }), man({ nat: 'GER' })).ok, 'a nation rule refuses another nation');
ok(
  R.policy(club({ nat: 'AUT', label: 'Austrian' }), man({ nat: 'GER', nat2: 'AUT' })).ok,
  'a nation rule takes a second nationality',
);
ok(
  R.policy(club({ region: 'AFR', label: 'African' }), man({ nat: 'NGA' })).ok,
  'a region rule takes a player of that region',
);
ok(
  !R.policy(club({ region: 'AFR', label: 'African' }), man({ nat: 'ENG' })).ok,
  'a region rule refuses another region',
);
ok(
  R.policy(club({ heritage: 'basque', label: 'Basque' }), man({ nat: 'ESP', heritage: 'basque' })).ok,
  'a heritage rule takes that heritage',
);
ok(!R.policy(club({ heritage: 'basque', label: 'Basque' }), man({ nat: 'ESP' })).ok, 'a heritage rule refuses another');

// ---- the real-stats converter and the reference table ----
const rs = FM.RealStats;
const g = D.REFSTATS && D.REFSTATS.groups;
// (a table is optional; when there is one it must be complete and sensible)
if (g) {
  ok(
    ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST'].every((k) => g[k]),
    'the reference table lacks a position group',
  );
  ok(g.ST.gls[0] > g.CB.gls[0] * 4, 'strikers score far more than centre-backs in the table');
}
// data whose licence bars commercial use is never shipped
{
  const dir = path.join(ROOT, 'js');
  eq(
    fs.readdirSync(dir).filter((f) => /statsbomb/i.test(fs.readFileSync(path.join(dir, f), 'utf8'))),
    [],
    'no StatsBomb data in the game',
  );
}
eq(rs.position('LWB'), 'WB', 'a position alias');
const st = { pos: 'ST', age: 25, minutes: 2700, league: 'D1', goals: 15, xg: 14, shots: 90, passes: 500, passPct: 76 };
eq(JSON.stringify(rs.convert(st)), JSON.stringify(rs.convert(st)), 'the converter is deterministic');
ok(rs.convert({ ...st, goals: 25, xg: 22 }).ca > rs.convert(st).ca, 'more goals, a better striker');
ok(
  rs.convert({ ...st, age: 19, minutes: 2500 }).paRange[1] > rs.convert({ ...st, age: 30 }).paRange[1] - 1,
  'a young regular has room to grow',
);
// no place writes a count before a plural word without the singular check ("1 caps")
try {
  execFileSync(process.execPath, [fileURLToPath(new URL('./plural-sweep.mjs', import.meta.url)), '--check'], {
    stdio: 'pipe',
  });
  n++;
} catch (e) {
  fails.push(
    'a count is written before a plural word without U.plural: node tools/plural-sweep.mjs --write fixes it. ' +
      String(e.stdout || '').slice(0, 200),
  );
}
// the converter's own command-line test (the same suite the dashboard runs)
try {
  execFileSync(process.execPath, [fileURLToPath(new URL('./realstats.mjs', import.meta.url)), '--test'], {
    stdio: 'pipe',
  });
  n++;
} catch (e) {
  fails.push('tools/realstats.mjs --test failed: ' + String(e.stdout || e.message).slice(0, 200));
}

// the generator refuses real players' names, which the game keeps only as hashes (the list itself is in the private folder, and is
// checked when it is here)
{
  ok(
    typeof W.isRealName === 'function' && !W.isRealName('Quentin Fictionaire'),
    'a made-up name is taken for a real one',
  );
  const list = (await import('./private.mjs')).privateFile('real-player-names.txt');
  if (list) {
    const names = fs.readFileSync(list, 'utf8').split(/\r?\n/).filter(Boolean);
    eq(
      names.filter((n) => !W.isRealName(n)),
      [],
      'a real name is not refused by the generator',
    );
  }
}
// the private inbox: what the game posts is kept and grouped by version and area; nonsense is refused
{
  const { startInbox, readInbox, groupInbox } = await import('./inbox.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'touchline-inbox-'));
  const server = await startInbox({ port: 0, dir, perHour: 4 });
  const url = `http://127.0.0.1:${server.address().port}/`;
  const post = (body) =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const tag = { version: '0.5.0', build: 147, platform: 'web', saveFormat: 7, area: 'Match day', at: 1 };
  eq((await post({ kind: 'feedback', note: 'More tactics', ...tag })).status, 200, 'the inbox takes feedback');
  eq(
    (await post({ kind: 'problem', note: 'It froze', ...tag, file: Buffer.from('a save').toString('base64') })).status,
    200,
    'the inbox takes a problem report',
  );
  eq((await post({ kind: 'spam', note: 'x' })).status, 400, 'the inbox refuses an unknown kind');
  const rows = readInbox(dir);
  eq(rows.length, 2, 'both items are kept');
  ok(
    rows.some((r) => r.kind === 'problem' && r.hasFile),
    'a problem report keeps its file',
  );
  eq(
    groupInbox(rows).map((g) => [g.version, g.area, g.problems, g.feedback]),
    [['0.5.0', 'Match day', 1, 1]],
    'items are grouped by version and area',
  );
  await post({ kind: 'feedback', note: 'a', ...tag });
  await post({ kind: 'feedback', note: 'b', ...tag });
  eq(
    (await post({ kind: 'feedback', note: 'c', ...tag })).status,
    429,
    'the inbox limits what one address can send in an hour',
  );
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---- the editor: tournament frequency, a club's squad as a CSV, youth and homegrown rules ----
{
  const I = FM.Intl,
    WD = FM.WorldDef,
    CS = FM.CsvWorld,
    NL = String.fromCharCode(10);
  const lrules = (squad) => ({ id: 'X', name: 'X', nat: 'ENG', tier: 1, rules: { squad } });
  // (the game's own cycle is unchanged: continental 2024, Trophy 2025, World Championship 2026, a World Club Championship 2027)
  eq(
    [2024, 2025, 2026, 2027].map((y) => I.tournamentFor(y)),
    ['continental', 'confed', 'world', null],
    'the default tournament cycle',
  );
  ok(FM.Cups.cwcYear(2027) && !FM.Cups.cwcYear(2026), 'the World Club Championship year follows the cycle');
  I.EVERY.world = 2;
  ok(I.tournamentFor(2024) === 'world' && I.tournamentFor(2026) === 'world', 'a World Championship every two years');
  I.EVERY.world = 4;
  eq(WD.validateIntl({ every: { world: 2, cwc: 8 } }), [], 'a World Championship every two years is allowed');
  ok(WD.validateIntl({ every: { world: 0 } }).length === 1, 'a frequency of 0 years is refused');
  ok(WD.validateIntl({ every: { nonsense: 2 } }).length === 1, 'an unknown tournament is refused');
  const okRules = { youthMin: 3, youthScope: 'pitch', youthAge: 21, hgMin: 8, hgScope: 'registered' };
  ok(
    WD.validateLeagueRules(lrules(okRules), { clubs: [], leagues: [] }).length === 0,
    'youth and homegrown rules are accepted',
  );
  ok(
    WD.validateLeagueRules(lrules({ youthMin: 21, youthAge: 20, hgScope: 'bench' }), { clubs: [], leagues: [] })
      .length === 3,
    'a youth minimum of 21, a youth age of 20 and a scope of the bench are refused',
  );
  const reqs = FM.Reg.requirements({ youthMin: 3, youthScope: 'xi', youthAge: 19, hgMin: 5 }, { nat: 'ENG' });
  eq(
    reqs.map((q) => [q.kind, q.n, q.scope]),
    [
      ['youth', 3, 'xi'],
      ['hg', 5, 'squad'],
    ],
    'each requirement has a scope (the matchday squad unless set)',
  );
  ok(
    FM.Reg.SCOPES.length === 4 && reqs[0].label.includes('19'),
    'the scopes are the XI, the pitch, the XI and subs and the registered players',
  );
  const def = WD.blank('Unit'),
    lg = FM.D.LEAGUES[0];
  def.clubs.push({
    id: 'c_UT',
    name: 'Unit FC',
    short: 'UTF',
    nick: '',
    city: 'Unit',
    nat: lg.nat,
    colors: ['#112233', '#ffffff'],
    identity: 'historic',
    rep: 60,
    league: lg.id,
    parent: null,
    founded: 1900,
    stadium: { name: 'Park', cap: 9000 },
  });
  const E = WD.editor(def, null);
  for (const [fn, pos, ca] of [
    ['Ann', 'ST', 70],
    ['Ben', 'CB', 65],
    ['Cal', 'GK', 60],
  ])
    E.addPlayer({
      fn,
      ln: 'Test',
      nat: lg.nat,
      pos,
      born: 2000,
      foot: 'Right',
      attrs: WD.suggestAttrs(pos, ca),
      pa: ca + 5,
      club: 'c_UT',
      contract: 2029,
    });
  const head = CS.SQUAD_COLUMNS.join(','),
    ids = def.players.map((p) => p.id);
  eq(CS.squadExport(def, 'c_UT').split(NL)[0].trim(), head, 'the squad CSV has its header');
  const file = [
    head,
    `${ids[0]},,,,,,,80,,2031,12000,9,`,
    `${ids[1]},,,,,,,,,,,,x`,
    `,Dan,Test,${lg.nat},2005,CM,Left,55,70,2030,,,`,
    `,Bad,Row,XXX,1700,ZZ,Up,5,,,,,`,
  ].join(NL);
  const r = CS.squadApply(def, 'c_UT', file);
  eq([r.added, r.updated, r.removed], [1, 1, 1], 'the squad CSV adds, changes and takes out a player');
  ok(
    r.errors.length >= 4 && r.errors.every((e) => e.startsWith('row 5')),
    'a bad row is reported by its row and left out',
  );
  // separate groups (rules.pools): two to nine, made of regions (the clubs that lie nearest each other), named from the north to the
  // south; a club that comes in joins the nearest of the smallest groups
  {
    // (three places of four clubs each: one in the north, one in the middle, one in the south)
    const spots = [
      [60, 10],
      [50, 12],
      [40, 8],
    ];
    const ids = [];
    spots.forEach(([la, lo], s) => {
      for (let i = 0; i < 4; i++) {
        const code = 'ZP' + s + i;
        FM.D.GEO[code] = [la + i * 0.1, lo + i * 0.1];
        ids.push('c_' + code);
      }
    });
    const comp = { rules: { pools: ['A', 'B', 'C'] }, clubs: ids.slice().reverse() };
    const pools = FM.W.poolsOf(comp);
    eq(
      pools.map((p) => p.length),
      [4, 4, 4],
      'twelve clubs in three groups of four',
    );
    eq(
      pools.map((p) => [...new Set(p.map((id) => id.slice(4, 5)))]),
      [['0'], ['1'], ['2']],
      'each group is one region, the first in the north',
    );
    const south = pools[2][0],
      north = pools[0][0];
    comp.clubs = comp.clubs.filter((id) => id !== south && id !== north);
    FM.W.poolsOf(comp);
    comp.clubs.push(south, north);
    const again = FM.W.poolsOf(comp);
    ok(
      again[2].includes(south) && again[0].includes(north) && again.every((p) => p.length === 4),
      'a club that comes in joins the nearest of the smallest groups',
    );
    for (const id of ids) delete FM.D.GEO[id.slice(2)];
    const bad = (pools) =>
      WD.validateLeagueRules(
        { id: 'X', name: 'X', nat: 'ENG', tier: 3, rules: { pools } },
        { clubs: [], leagues: [] },
      ).filter((e) => /groups/.test(e)).length;
    eq(
      [bad(['A', 'B', 'C']), bad(['A', 'B', 'C', 'D', 'E']), bad(['A']), bad(['A', 'A']), bad(['A', ''])],
      [0, 0, 1, 1, 1],
      'two to nine groups, each with a name of its own',
    );
  }
  // the leagues that take clubs of other nations (the cross-border clubs) keep them through a CSV round trip
  {
    const d = WD.fromStatic({ name: 'csv nats' });
    const cross = d.leagues.filter((x) => x.nats && x.nats.length).map((x) => [x.id, x.nats.slice()]);
    ok(cross.length >= 9, 'the world has the leagues with other nations to test (' + cross.length + ')');
    const ex = CS.export(d);
    const bare = WD.fromStatic({ name: 'csv nats 2' });
    for (const x of bare.leagues) delete x.nats;
    const back = CS.apply(bare, [{ name: 'leagues.csv', text: ex.leagues }]);
    eq(back.errors, [], 'the leagues CSV with a nats column is read back whole');
    eq(
      cross.map(([id]) => [id, (bare.leagues.find((x) => x.id === id).nats || []).slice()]),
      cross,
      'a CSV round trip keeps the nations of the leagues with cross-border clubs',
    );
    // an older file without the column leaves the league as it is
    const old = ex.leagues.replace(/,nats(\r?\n)/, ',unused$1');
    ok(old !== ex.leagues, 'the leagues CSV has a nats column to take out');
    const d2 = WD.fromStatic({ name: 'csv nats 3' });
    CS.apply(d2, [{ name: 'leagues.csv', text: old }]);
    eq(
      cross.map(([id]) => (d2.leagues.find((x) => x.id === id).nats || []).slice()),
      cross.map(([, n]) => n),
      'an older leagues CSV without the nats column keeps the nations',
    );
  }
  eq(
    [E.player(ids[0]).wage, E.player(ids[0]).no, E.player(ids[0]).contract],
    [12000, 9, 2031],
    'a changed row sets its cells',
  );
  ok(
    Math.round(FM.W.calcCA({ attrs: E.player(ids[0]).attrs }, 'ST')) === 80,
    'a changed ability makes the attributes again',
  );
  const eve = [head, `,Eve,Test,${lg.nat},2001,W,Right,60,,2030,,,`].join(NL);
  ok(
    CS.squadApply(def, 'c_UT', eve, { replace: true }).removed === 3,
    'replacing the squad takes out everyone the file leaves out',
  );
  ok(
    CS.squadRows(def, 'c_UT')
      .map((x) => x.first_name)
      .join() === 'Eve',
    'and leaves the file as the squad',
  );
}

// ---- scouting regions: the continents and the named parts of the world ----
{
  const Sc = FM.Scouting;
  ok(
    Sc.partKeys().length >= 30 && !Sc.partKeys().includes('British Isles') && !Sc.partKeys().includes('Oceania'),
    'the parts a scout can be sent to leave out the ones a continent already is',
  );
  ok(
    ['EST', 'LVA', 'LTU'].every((n) => Sc.nationsIn('Baltics').includes(n)) && Sc.nationsIn('Baltics').length === 3,
    'the Baltics are Estonia, Latvia and Lithuania',
  );
  ok(Sc.nationsIn('EUR').includes('DEN') && !Sc.nationsIn('EUR').includes('BRA'), 'a continent is its nations');
  const legacy = { regions: { EUR: 0.9, ASIA: 0.2, AFR: 0.2, SAM: 0.2, NAM: 0.2, OFC: 0.2, ENG: 0.3 } };
  ok(
    Math.abs(Sc.regionKnow(legacy, 'Nordics') - 0.9) < 1e-9 &&
      Math.abs(Sc.regionKnow(legacy, 'Southeast Asia') - 0.2) < 1e-9,
    'a scout made before the parts knows each part as well as its continent',
  );
  const dane = W.scoutProfile('DEN', 14);
  ok(
    dane.regions.Nordics >= 0.8 && dane.regions.Scandinavia >= 0.8,
    'a Danish scout knows the Nordics and Scandinavia best',
  );
  ok(
    Sc.partKeys().every((k) => dane.regions[k] >= 0.1 && dane.regions[k] <= 0.97) &&
      Object.keys(D.REGIONS).every((k) => dane.regions[k] != null),
    'and has a knowledge of every part and continent',
  );
  ok(
    Sc.regionName('SAM') === 'South America' && Sc.regionName('Balkans') === 'Balkans',
    'a region is named by its continent or itself',
  );
}

// ---- staff attributes and player reputation ----
{
  const roles = Object.keys(D.STAFF_ROLES);
  ok(
    roles.every((r) => (D.STAFF_ATTRS[r] || []).length >= 2) && D.STAFF_ATTRS.Manager.length === 8,
    'every staff role has attributes, a manager eight',
  );
  const a1 = W.rollStaffAttrs('First-Team Coach', 13, 's99'),
    a2 = W.rollStaffAttrs('First-Team Coach', 13, 's99');
  eq(a1, a2, 'the same person always has the same attributes');
  const vals = Object.values(a1);
  ok(
    vals.every((v) => v >= 1 && v <= 20) && Math.abs(vals.reduce((t, v) => t + v, 0) / vals.length - 13) < 0.7,
    'attributes are 1 to 20 around his ability',
  );
  ok(
    Object.keys(a1).join() === D.STAFF_ATTRS['First-Team Coach'].map((x) => x[0]).join(),
    'and are the ones his role is judged on',
  );
  // (with no attributes a role's effects are what its ability always gave)
  const old = FM.Staff.IMPACT.coach(12);
  ok(
    Math.abs(old.dev - 0.24) < 1e-9 && Math.abs(old.learn - 1.1) < 1e-9,
    'a coach with only an ability gives the same effects as before',
  );
  const sharp = FM.Staff.IMPACT.coach(10, { attrs: { youth: 18, goalkeeping: 4 } });
  ok(sharp.young > 1.1 && sharp.gk < 0.9, 'a coach good with the young and poor with keepers shows it');
  ok(
    FM.Staff.IMPACT.physio(10, { attrs: { rehab: 18 } }).layoff < 0.8,
    'a physio good at rehabilitation shortens layoffs',
  );
  // (the editor: attributes of a member of staff and a player's reputation in a definition)
  eq(
    FM.WorldDef.validateStaffAttrs('Head Physio', { rehab: 20, sportsScience: 3 }, 's'),
    [],
    'staff attributes of his role are accepted',
  );
  ok(
    FM.WorldDef.validateStaffAttrs('Head Physio', { goalkeeping: 5 }, 's').length === 1,
    'an attribute his role does not have is refused',
  );
  ok(FM.WorldDef.validateStaffAttrs('Manager', { tactical: 25 }, 's').length === 1, 'an attribute above 20 is refused');
  const part = { role: 'Manager', ability: 12, id: 's77', attrs: { tactical: 19 } };
  const full = W.staffAttrs(part);
  ok(
    full.tactical === 19 && Object.keys(full).length === 8 && full.youth >= 1,
    "a partly set list is completed with the game's own",
  );
  const pdef = {
    id: 'dp_x',
    fn: 'A',
    ln: 'B',
    nat: 'ENG',
    pos: 'ST',
    born: 2000,
    foot: 'Right',
    attrs: Object.fromEntries(D.ATTRS.map((k) => [k, 10])),
    pa: 70,
    club: null,
    contract: 2029,
  };
  eq(
    FM.WorldDef.validatePlayer({ ...pdef, rep: 80 }, { clubs: new Set(), year: 2026 }).errors,
    [],
    'a player with a reputation is accepted',
  );
  ok(
    FM.WorldDef.validatePlayer({ ...pdef, rep: 120 }, { clubs: new Set(), year: 2026 }).errors.length === 1,
    'a reputation above 99 is refused',
  );
  eq(
    [W.repLabel(90), W.repLabel(66), W.repLabel(51), W.repLabel(36), W.repLabel(21), W.repLabel(3)],
    ['World star', 'International name', 'National name', 'Known in the league', 'Local name', 'Unknown'],
    'reputation bands',
  );
}

// ---- parts of the world: every nation is in at least one (D.SUBREGIONS, D.subregionsOf) ----
{
  const listed = new Set(Object.values(D.SUBREGIONS).flatMap((v) => v.split(' ')));
  eq(
    Object.keys(D.NATIONS).filter((c) => !listed.has(c)),
    [],
    'every nation is in at least one named part of the world',
  );
  eq(
    [...listed].filter((c) => !D.NATIONS[c]),
    [],
    'every code in a part of the world is a nation',
  );
  eq(D.subregionsOf('DEN'), ['Nordics', 'Scandinavia'], 'Denmark is in the Nordics and in Scandinavia');
  eq(D.subregionsOf('VIE'), ['Southeast Asia'], 'Vietnam is in Southeast Asia');
  ok(D.subregionsOf('XXX').length === 0, 'an unknown nation is in none');
  // (the editor changes a nation's regions and gives a new nation its own: setSubregions, and what it replaced puts it back)
  const was = D.explicitSubregions('DEN');
  D.setSubregions('DEN', ['Nordics', 'Baltic Sea']);
  eq(D.subregionsOf('DEN'), ['Nordics', 'Baltic Sea'], 'a nation can be given other regions, a new one among them');
  ok(
    !D.SUBREGIONS.Scandinavia.split(' ').includes('DEN') && D.SUBREGIONS['Baltic Sea'] === 'DEN',
    'and the regions list it',
  );
  D.setSubregions('DEN', was);
  eq(D.subregionsOf('DEN'), ['Nordics', 'Scandinavia'], 'giving it back what it had restores it');
  ok(D.SUBREGIONS['Baltic Sea'] === undefined, 'a region left with no nation is gone');
  eq(FM.WorldDef.validateParts(['Nordics', 'Baltic Sea'], 'n'), [], 'regions of a nation are accepted');
  ok(FM.WorldDef.validateParts(['X'], 'n').length === 1, 'a region name of one letter is refused');
  ok(FM.WorldDef.validateParts(new Array(9).fill('Region'), 'n').length === 1, 'more than eight regions are refused');
}

// ---- managers and staff: where they come from (W.foreignNation, W.managerNation) ----
{
  const pickMany = (host, n = 3000) => {
    const m = {};
    for (let i = 0; i < n; i++) {
      const x = W.foreignNation(host);
      m[x] = (m[x] || 0) + 1;
    }
    return m;
  };
  const tog = pickMany('TOG'),
    ger = pickMany('GER');
  ok(tog.FRA > tog.ENG && tog.FRA > 300, 'a Frenchman is the likeliest foreign manager for Togo');
  ok((ger.FIJ || 0) <= 3, 'a Fijian almost never manages in Germany');
  ok(!pickMany('GER').GER, 'a foreign pick is never the host nation');
  ok(W.mgrTie('TOG', 'FRA') > W.mgrTie('TOG', 'FIJ'), 'France is closer to Togo than Fiji is');
  ok(W.mgrTie('BUL', 'BRA') >= 1.6 && W.mgrExport('BRA') >= 6, 'a Brazilian can manage anywhere (the big exporters)');
  let foreign = 0;
  for (let i = 0; i < 4000; i++) if (W.managerNation('BUL', 60) !== 'BUL') foreign++;
  ok(
    foreign > 4000 * 0.08 && foreign < 4000 * 0.22,
    `about one club in seven have a foreign manager (${foreign} of 4000)`,
  );
}

// ---- nationality archetypes: how a nation's players are made ----
{
  const lean = (nat, pos, k) => D.archetypeLean(nat, pos)[k] || 0;
  ok(
    lean('BRA', 'ST', 'dribbling') > 0.8 && lean('BRA', 'ST', 'technique') > 0.5,
    'a Brazilian forward leans to dribbling and technique',
  );
  ok(lean('BRA', 'FB', 'dribbling') > 0.5 && lean('BRA', 'CB', 'tackling') < 0, 'a Brazilian defender is adventurous');
  ok(
    lean('SRB', 'CB', 'tackling') > 1 && lean('SRB', 'CB', 'passing') > 0.5,
    'a Serbian defender tackles hard and plays the ball out',
  );
  ok(lean('SRB', 'CM', 'technique') > 0.5, 'a Serbian midfielder is technical');
  ok(
    lean('GER', 'GK', 'handling') > 0.5 && lean('THA', 'GK', 'handling') <= 0.3,
    'Germany has a goalkeeping school, Thailand has none',
  );
  ok(lean('ITA', 'CB', 'positioning') > 1.2, 'an Italian centre-back reads the game');
  ok(
    D.archetypesOf('KOR').includes('engine') && D.archetypesOf('KOR').includes('orient'),
    'Korea is in two archetypes',
  );
  ok(
    D.archetypesOf('SOM').length > 0 && D.archetypeText('SOM').every((a) => a.label && a.desc),
    "a nation outside the lists has its part of the world's archetype",
  );
  ok(
    D.archetypeTraits('BRA').some(([t]) => t === 'Flair') &&
      D.archetypeTraits('DEN').some(([t]) => t === 'Aerial Threat'),
    'Flair for Brazil, Aerial Threat for Denmark',
  );
  const worst = Object.keys(D.NATIONS).filter(
    (c) => Math.abs(Object.values(D.archetypeLean(c, 'CM')).reduce((t, v) => t + Math.abs(v), 0)) > 12,
  );
  ok(!worst.length, `an archetype leans too far: ${worst.slice(0, 3)}`);
}

// ---- nationality in pieces: birth, heritage origins, passports (js/citizenship.js) ----
{
  const plain = { id: 'p1', nat: 'ENG' };
  eq(W.birthOf(plain), 'ENG', 'a player with no birthplace was born where he grew up');
  eq(W.citizenships(plain), ['ENG'], 'a player with no passports list holds the passport of his own nation');
  eq(W.originsOf(plain), [], 'a player with no origins has none');
  eq(W.eligibleFor(plain), ['ENG'], 'a home-grown player is eligible for his own nation only');
  const dual = { id: 'p2', nat: 'FRA', birth: 'COD', cit: ['FRA', 'COD'], origins: [['COD', 1]], nat2: 'COD' };
  eq(W.eligibleFor(dual), ['FRA', 'COD'], 'born in DR Congo, raised in France: eligible for both');
  ok(W.holdsPassport(dual, 'COD') && !W.holdsPassport(dual, 'MAR'), 'a passport held, and one not');
  // an older player: his heritage and second nation give his origin; a naturalised player holds the new passport
  const old = { id: 'p3', nat: 'FRA', nat2: 'MAR', heritage: 'maghrebi' };
  W.migrateNationality(old);
  eq(old.origins, [['MAR', 0.5]], 'the heritage of an older player becomes an origin');
  const before = JSON.stringify(old);
  W.migrateNationality(old);
  eq(JSON.stringify(old), before, 'migrating twice changes nothing');
  const nat = { id: 'p4', nat: 'ENG', nat2: 'ESP', natur: { code: 'ESP', year: 2020 } };
  W.migrateNationality(nat);
  ok(W.holdsPassport(nat, 'ESP'), 'a naturalised player holds the new passport');
  const plain2 = { id: 'p5', nat: 'ENG' };
  W.migrateNationality(plain2);
  eq(Object.keys(plain2), ['id', 'nat'], 'a home-grown player keeps no extra field');
  // the draw for a player of heritage: about seven in ten of those with an origin country can play for it
  let withOrigin = 0,
    eligible = 0,
    held = 0,
    abroad = 0;
  for (let i = 0; i < 4000; i++) {
    const p = { id: 'q' + i, nat: 'FRA' };
    W.rollOrigin(p, 'FRA', 'maghrebi', null);
    if (p.origins) withOrigin++;
    if (p.nat2) eligible++;
    if (p.cit) held++;
    if (p.birth) abroad++;
    if (p.nat2) ok(W.eligibleFor(p).includes(p.nat2), 'a second nation is in his eligible list');
    if (p.cit) ok(p.cit.includes('FRA') && p.nat2, 'a heritage passport comes with eligibility');
  }
  ok(withOrigin === 4000, 'a Maghrebi heritage always has an origin country');
  ok(
    eligible / withOrigin > 0.95,
    `Morocco's law reaches any ancestor, so every Maghrebi origin can play for it (${(eligible / withOrigin).toFixed(2)})`,
  );
  ok(
    held < eligible && held / eligible > 0.5 && held / eligible < 0.85,
    `most of those eligible hold the passport, not all (${(held / eligible).toFixed(2)})`,
  );
  ok(
    abroad / withOrigin > 0.04 && abroad / withOrigin < 0.1,
    `some are born abroad (${(abroad / withOrigin).toFixed(2)})`,
  );
  // the laws decide who can claim: a parent is enough nearly everywhere, a grandparent in some nations, and a nation that bans another passport makes holding both rare
  ok(
    W.canRepresent({ id: 'a', nat: 'ENG', origins: [['IND', 0.5]] }, 'IND').via === 'descent',
    'one Indian parent: could claim Indian citizenship',
  );
  ok(
    !W.canRepresent({ id: 'b', nat: 'ENG', origins: [['IND', 0.25]] }, 'IND').ok,
    "an Indian grandparent is not enough: India's law reaches back one generation",
  );
  ok(
    W.canRepresent({ id: 'c', nat: 'ENG', origins: [['ITA', 0.25]] }, 'ITA').via === 'descent',
    'an Italian grandparent is enough',
  );
  ok(
    W.canRepresent({ id: 'd', nat: 'FRA', cit: ['FRA', 'MAR'] }, 'MAR').via === 'passport',
    'a Moroccan passport is held',
  );
  ok(
    W.canRepresent({ id: 'e', nat: 'FRA', birth: 'COD' }, 'COD').via === 'birth',
    'born in DR Congo: eligible through birth',
  );
  ok(
    W.canRepresent({ id: 'f', nat: 'ENG', nat2: 'ESP' }, 'ESP').via === 'family',
    "an older save's second nation is still eligible",
  );
  ok(!W.canRepresent({ id: 'g', nat: 'ENG' }, 'ESP').ok, 'no link, no eligibility');
  eq(W.law('XXX'), { soli: 'none', descent: 1, dual: 'yes' }, 'a nation with no listed law has the default');
  {
    // comparing two worlds
    const WD = FM.WorldDef,
      A = {
        meta: { name: 'One' },
        rules: { win: 3, subs: 5 },
        leagues: [{ id: 'L1', name: 'Top', tier: 1 }],
        clubs: [
          { id: 'a', name: 'Alpha', league: 'L1', rep: 50 },
          { id: 'b', name: 'Beta', league: 'L1', rep: 50 },
        ],
        players: [{ fn: 'Jo', ln: 'Bo', born: 2000, club: 'a' }],
        rivals: [['a', 'b', 'Derby']],
      },
      B = JSON.parse(JSON.stringify(A));
    eq(WD.diff(A, B).total, 0, 'a world against itself has no differences');
    B.meta.name = 'Two';
    B.rules.win = 2;
    B.clubs[0].rep = 60;
    B.clubs[0].name = 'Alpha Town';
    B.clubs.push({ id: 'c', name: 'Gamma', league: 'L1' });
    B.leagues[0].name = 'Premier';
    B.players.push({ fn: 'Al', ln: 'Cy', born: 1999, club: 'c' });
    B.rivals = [];
    const t = WD.diff(A, B)
      .sections.map((s) => s.title + ': ' + s.lines.join(' / '))
      .join(' || ');
    ok(/Name: One to Two/.test(t) && /Rule win: 3 to 2/.test(t), 'the name and the rules show');
    ok(
      /1 club added: Gamma/.test(t) && /1 club changed: Alpha Town \((name|rep)/.test(t),
      'clubs added and changed show with their fields',
    );
    ok(/1 league changed: Premier \(name\)/.test(t), 'a league change names the field');
    ok(/1 player added: Al Cy \(1999\)/.test(t), 'a player added shows by name and birth year');
    ok(/Derbies: 1 to 0/.test(t), 'a list that differs says how many each holds');
  }
  {
    // what depends on a league, a cup, a club
    const WD = FM.WorldDef,
      def = {
        leagues: [
          { id: 'X1', name: 'Top', rules: { relegate: { to: 'X2' }, qualify: { to: 'CUPX', n: 2 } } },
          { id: 'X2', name: 'Second', rules: { schedule: [{ round: 1, h: 'a', a: 'b' }] } },
        ],
        clubs: [
          { id: 'a', league: 'X2' },
          { id: 'b', league: 'X2' },
          { id: 'c', league: 'X1' },
        ],
        players: [{ club: 'a' }, { club: 'a' }, { club: 'c' }],
        rivals: [['a', 'b', 'Derby']],
        regionals: [{ id: 'r', clubs: ['a'] }],
        history: { seasons: [{ comps: { X2: {} } }] },
        failure: { proof: ['a'] },
      };
    const l2 = WD.dependents(def, 'league', 'X2').join(' | ');
    ok(
      /2 clubs/.test(l2) &&
        /2 players/.test(l2) &&
        /Top relegates clubs into it/.test(l2) &&
        /custom schedule/.test(l2) &&
        /1 past season/.test(l2) &&
        /1 derby/.test(l2) &&
        /1 regional cup/.test(l2),
      'a league lists its clubs, players, links, schedule, history and derbies',
    );
    ok(
      WD.dependents(def, 'cup', 'CUPX').join(' ').includes('Top sends 2 clubs to it'),
      'a cup lists the leagues that send clubs to it',
    );
    ok(
      WD.dependents(def, 'club', 'a').join(' | ').includes('unable to fail'),
      'a club listed as unable to fail says so',
    );
    eq(WD.dependents(def, 'club', 'zzz'), [], 'a club nothing refers to has no dependents');
    eq(WD.dependents(def, 'league', 'nope'), [], 'a league nothing refers to has no dependents');
  }
  {
    // the way a competition is said, and what it was called before
    const lg = (name, extra = {}) => ({ type: 'league', name, ...extra });
    eq(W.compShort(lg('English Premier Division')), 'Premier Division', 'the league without its place');
    eq(W.compShort(lg('Spanish Liga de Honor')), 'Liga de Honor', 'a three-word name keeps its words');
    eq(W.compShort(lg('Fruška Gora Energo Prva Liga')), 'Prva Liga', 'a long name is cut to the last two words');
    eq(W.compShort(lg('Portucale Superliga')), 'Superliga', 'a one-word rest is kept when it says something');
    eq(W.compShort(lg('Welsh League')), 'Welsh League', 'a name that would become generic stays');
    eq(W.compShort({ type: 'cup', name: 'Welsh Cup' }), 'Welsh Cup', 'cups keep their name');
    eq(W.compShort(lg('Whatever', { spoken: 'The Big One' })), 'The Big One', 'a competition can carry its own');
    eq(
      W.formerName(lg('English Premier Division')),
      'English First Division',
      'a Premier Division was a First Division',
    );
    ok(
      ['Neckar Meisterliga', 'Thai Super League', 'Welsh Uwch Division'].every((n) => W.formerName(lg(n)) !== n),
      'a former name is never the name',
    );
  }
  {
    // known by one name
    const mk = (nat, i, fn = 'Francisco') => ({ id: 'kn' + i, nat, fn, ln: 'García' });
    const sp = Array.from({ length: 2000 }, (_, i) => mk('ESP', i)),
      known = sp.filter((p) => W.knownAs(p));
    ok(known.length > 150 && known.length < 330, 'about one Spaniard in eight goes by one name');
    ok(
      known.every((p) => W.knownAs(p) === 'Paco' && W.short(p) === 'Paco' && W.shirt(p) === 'Paco'),
      'Francisco is Paco on the shirt',
    );
    ok(
      known.every((p) => W.name(p) === 'Francisco García'),
      'the full name stays',
    );
    ok(
      !W.knownAs(mk('BRA', 1)) && !W.knownAs(mk('ENG', 1)) && !W.knownAs({ ...mk('ESP', 1), heritage: 'x' }),
      'only the nations with two surnames, and not heritage players',
    );
    ok(W.knownAs(mk('ESP', 7)) === W.knownAs(mk('ESP', 7)), 'the same every time');
  }
  {
    // patronymics and fathers' names
    eq(
      ['Jón', 'Guðmundur', 'Árni', 'Magnús', 'Gunnar', 'Sigurður'].map(W.patronym),
      ['Jónsson', 'Guðmundsson', 'Árnason', 'Magnússon', 'Gunnarsson', 'Sigurðsson'],
      'Icelandic surnames come from the father',
    );
    const is = Array.from({ length: 300 }, () => W.rollName('ISL', null, 2000).ln);
    ok(
      is.every((x) => /(son|sson)$/.test(x)),
      'every Icelandic surname is a patronymic',
    );
    ok(new Set(is).size > 40, 'the surnames vary with the fathers');
    const ks = Array.from({ length: 600 }, () => W.rollName('KSA', null, 2000));
    ok(
      ks.some((x) => x.fn.includes(' ')) && ks.some((x) => !x.fn.includes(' ')),
      'some Saudi players carry the father name',
    );
  }
  {
    // surnames come up as often as they do in life where the game has the shares
    for (const [c, w] of Object.entries(D.SURNAME_WEIGHTS))
      ok(
        Object.values(w).reduce((x, y) => x + y, 0) < 100,
        c + ': the shares of the commonest surnames add up to less than all of them',
      );
    const n = { ESP: 0, tail: 0 };
    for (let i = 0; i < 4000; i++) {
      const s = W.pickSurname('ESP');
      if (s === 'García') n.ESP++;
      else if (!(s in D.SURNAME_WEIGHTS.ESP)) n.tail++;
    }
    ok(n.ESP > (n.tail / (D.NATIONS.ESP.ln.length - 20)) * 3, 'García is far commoner than a name in the tail');
  }
  {
    // phase 4: a second passport changes how registration sees a player
    const R = FM.Reg,
      club = { nat: 'ESP' };
    ok(R.isForeign({ id: 'x1', nat: 'ARG' }, club, null), 'an Argentine is foreign in Spain');
    ok(!R.isForeign({ id: 'x2', nat: 'ARG', cit: ['ARG', 'ESP'] }, club, null), 'with a Spanish passport he is local');
    ok(!R.isEU({ id: 'x3', nat: 'ARG' }), 'an Argentine is not an EU player');
    ok(R.isEU({ id: 'x4', nat: 'ARG', cit: ['ARG', 'ITA'] }), 'with an Italian passport he is an EU player');
    ok(
      R.isForeign({ id: 'x5', nat: 'ARG', cit: ['ARG', 'ITA'] }, club, null),
      'an EU passport does not make him Spanish',
    );
  }
  {
    const rate = (nat, her) => {
      let e = 0,
        h = 0;
      for (let i = 0; i < 3000; i++) {
        const p = { id: 'r' + i, nat };
        W.rollOrigin(p, nat, her, null);
        if (p.nat2) e++;
        if (p.cit) h++;
      }
      return h / e;
    };
    ok(
      rate('AUS', 'southasian') < rate('ENG', 'caribbean') * 0.5,
      'an Australian of Indian family rarely holds both passports: India bans another',
    );
  }
  ok(
    WD_validatePlayer({ id: 'x', fn: 'A', ln: 'B', nat: 'ENG', pos: 'ST', born: 2000, birth: 'XXX' }).length > 0,
    'an unknown birth country is refused',
  );
  ok(
    WD_validatePlayer({ id: 'x', fn: 'A', ln: 'B', nat: 'ENG', pos: 'ST', born: 2000, origins: [['ENG', 1.5]] })
      .length > 0,
    'an origin share above 1 is refused',
  );
}

// the past seasons of a player (W.pastSeason): rates of the match engine, injuries, minutes, and totals that agree
{
  const W = FM.W;
  const club = { id: 'c_x', rep: 70 };
  const mk = (pos) => ({ pos, hid: { inj: 11 }, attrs: { finishing: 12, vision: 12 } });
  const run = (pos, n = 600, rel = 0) => {
    const p = mk(pos),
      form = { v: 0 };
    let g = 0,
      m = 0,
      apps = 0,
      yc = 0;
    const per = [];
    for (let i = 0; i < n; i++) {
      const r = W.pastSeason(p, { y: 2020, a: 26, k: 2, club, then: 60, rel, share: 0.86, games: 46, cap: 50, form });
      g += r.g;
      m += (r.mins || 0) / 90;
      apps += r.apps;
      yc += r.yc || 0;
      per.push(r.apps);
    }
    return { g90: g / m, apps: apps / n, per, mpa: (m * 90) / apps, yc90: yc / m };
  };
  const st = run('ST'),
    cb = run('CB');
  ok(st.g90 > 0.34 && st.g90 < 0.5, `a regular striker's past goals per 90 are ${st.g90.toFixed(2)}, not about 0.42`);
  ok(cb.g90 > 0.05 && cb.g90 < 0.11, `a centre-back's past goals per 90 are ${cb.g90.toFixed(2)}, not about 0.08`);
  ok(cb.yc90 > 0.18 && cb.yc90 < 0.34, 'a centre-back collects about a yellow card every four games');
  ok(
    st.apps > 30 && st.apps < 44,
    `a regular starter plays ${st.apps.toFixed(0)} games a season in the past, not about 38`,
  );
  ok(
    Math.min(...st.per) < 22 && Math.max(...st.per) <= 50,
    'a season now and then lost to injury, never past the club cap',
  );
  ok(st.mpa > 65 && st.mpa < 82, 'minutes per appearance of a regular are about 70 to 80');
  ok(run('ST', 400, 8).g90 > st.g90 * 1.2, 'a striker well above his club level scores more');
  const gk = run('GK', 200);
  ok(gk.mpa > 86, 'a keeper plays the whole match');
}

// ---- lower divisions, cross-border clubs and youth tournaments (real-formats sheets 07, 08, 11, 12 to 14) ----
{
  const L = Object.fromEntries(D.LEAGUES.map((l) => [l.id, l]));
  const codes = new Set();
  let dup = 0;
  for (const l of D.LEAGUES)
    for (const r of D[l.clubs] || []) {
      if (codes.has(r[1])) dup++;
      codes.add(r[1]);
    }
  eq(dup, 0, 'no club code is used twice');
  const bad = [];
  for (const l of D.LEAGUES) {
    ok((D[l.clubs] || []).length >= 4, `${l.id} has clubs`);
    const pr = l.rules.promote,
      rel = l.rules.relegate;
    if (pr) {
      const up = L[pr.to],
        down = up && up.rules.relegate;
      // the division above sends down as many as come up (one more when a play-off decides a further place)
      // (a division of separate groups counts its places in each group)
      const groups = (x) => (x.rules.pools ? x.rules.pools.length : 1);
      // (a promotion play-off over the groups' places sends up a club a group, or one in all; promote.best only the best winners)
      const po = l.rules.playoffs && l.rules.playoffs.promo,
        want =
          (pr.best != null ? pr.best : pr.auto * groups(l)) +
          (pr.playoff ? groups(l) : 0) +
          (po ? (po === 'groups' ? groups(l) : 1) : 0);
      if (!up || !down || down.to !== l.id || down.n * groups(up) !== want || !!down.playoff !== !!pr.tie)
        bad.push(l.id);
      else if (up.nat !== l.nat) bad.push(l.id + ' (nation)');
    }
    if (rel && !(L[rel.to] && L[rel.to].rules.promote && L[rel.to].rules.promote.to === l.id))
      bad.push(l.id + ' (down)');
  }
  eq(bad, [], 'every promotion has the matching relegation, in the same nation');
  for (const [code, nat] of Object.entries(D.CLUB_NAT || {})) {
    ok(D.NATIONS[nat] && codes.has(code), `cross-border club ${code} is a club and its nation ${nat} is a nation`);
    const home = D.LEAGUES.find((l) => (D[l.clubs] || []).some((r) => r[1] === code));
    ok(home && (home.nat === nat || (home.nats || []).includes(nat)), `the league of ${code} is open to ${nat}`);
  }
  const YC = FM.YouthComps;
  const field = (n) => Array.from({ length: n }, (_, i) => ({ id: 't' + i, name: 'T' + i, nat: 'XXX', r: 60 - i }));
  for (const [n, cfg] of [
    [48, { fmt: 'groups', groups: [4, 2, 8] }],
    [16, { fmt: 'groups', groups: [4, 2, 0] }],
    [10, { fmt: 'rr' }],
    [37, { fmt: 'ko' }],
    [10, { fmt: 'groups', groups: [5, 1, 0] }],
  ]) {
    const r = YC.play(field(n), cfg);
    ok(
      r.winner && r.runnerUp && r.winner.id !== r.runnerUp.id,
      `a youth competition of ${n} (${cfg.fmt}) has a winner and a runner-up`,
    );
  }
  let top = 0;
  for (let i = 0; i < 200; i++) if (YC.play(field(16), { fmt: 'groups', groups: [4, 2, 0] }).winner.id === 't0') top++;
  ok(top > 200 / 16, 'the strongest side wins a youth tournament more often than a one in sixteen chance');
  ok(YC.NATIONAL.length === 26 && YC.CLUBS.length === 17, 'the youth competitions are all listed');
  // qualifying: more teams than places, the places filled, no team twice
  {
    const q = YC.qualify(field(54), 16);
    eq(q.teams.length, 16, 'qualifying fills the places');
    eq(new Set(q.teams.map((e) => e.id)).size, 16, 'a team qualifies once');
    ok(
      q.teams.some((e) => e.id === 't0'),
      'the strongest team is through',
    );
    eq(YC.qualify(field(10), 16).teams.length, 10, 'a field smaller than the places needs no qualifying');
  }
  ok(YC.SCHOOLS.length === 2, 'the Japanese and Korean school tournaments are listed');
  for (const [code, host] of Object.entries(D.CUP_HOSTS)) {
    ok(
      codes.has(code) && D.CLUB_NAT[code] && D.NATIONS[host],
      `cup-host club ${code} is a cross-border club in a nation`,
    );
    ok(D.CLUB_NAT[code] !== host, `${code} has a home nation other than the one whose cup it also enters`);
  }
  ok(
    L.OC1 && L.OC1.rules.playoffs && L.OC1.clubs && (D[L.OC1.clubs] || []).length === 8,
    'the Oceania league has eight clubs and play-off groups',
  );
}

// ---- saves: a big world's save is stored in pieces (browsers refuse one IndexedDB value over about 127 MiB) ----
{
  const Sv = FM.Save;
  eq(Sv.splitValue('short'), null, 'a short save is stored whole');
  eq(Sv.splitValue(null), null, 'nothing to split is nothing');
  const long = 'ā'.repeat(Sv.CHUNK * 2 + 5); // (accented text counts two bytes a character in a stored value)
  const parts = Sv.splitValue(long);
  ok(parts && parts.length === 3, 'a save of two chunks and a little more is three pieces');
  ok(parts && parts.join('') === long, 'the pieces put back together are the save');
  ok(parts && parts.every((p) => p.length <= Sv.CHUNK && p.length * 2 < 64e6), 'no piece is near the browser limit');
  // (a packed world is about 130 MB: it must come out in pieces, none over the limit)
  ok(Sv.CHUNK * 2 * 4 < 133169152, 'a handful of chunks in one transaction stays far under the value limit');

  // a save in parts: lines of JSON, so a long career is never one string
  const was = [Sv.CHUNK, Sv.LINE];
  [Sv.CHUNK, Sv.LINE] = [120, 40]; // (small, so a little state is cut many times)
  const state = {
    version: Sv.VERSION,
    year: 2040,
    none: null,
    news: [],
    archive: Array.from({ length: 30 }, (_, i) => ({ year: 2010 + i, note: 'Đặng\nline' + i })),
    clubs: Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['c' + i, { id: 'c' + i, gone: undefined }])),
    records: {},
  };
  const pieces = Sv.packParts(state, { plain: true });
  ok(pieces.length > 5 && Sv.isParts(pieces), 'a state is packed in many parts');
  eq(
    Sv.parse(pieces),
    JSON.parse(JSON.stringify(state)),
    'and opens as the same state, empty lists and objects and all',
  );
  const joined = pieces.join('');
  eq(Sv.parse(joined), Sv.parse(pieces), 'the same from one string');
  eq(Sv.parse([joined.slice(0, 3e1), joined.slice(3e1, 2e2), joined.slice(2e2)]), Sv.parse(pieces), 'or cut anywhere');
  eq(Sv.parse(JSON.stringify(state)), Sv.parse(pieces), 'a save from before, in one string, still opens');
  eq(Sv.lengthOf(pieces), joined.length, 'its length is the length of its parts');
  eq(Sv.splitValue(pieces), pieces, 'and the parts are stored as they are');
  [Sv.CHUNK, Sv.LINE] = was;
}

// ---- derby names: one article ("win the The Old Firm" was in two playtest reports) ----
eq(U.theName('Dorrez Derby'), 'the Dorrez Derby', 'a derby name without an article gets one');
eq(U.theName('The Old Firm'), 'the Old Firm', 'a derby name with its article is not given a second');
eq(U.theName('the Salt Road Derby'), 'the Salt Road Derby', 'a lower-case article is kept once');

// ---- scouting: an attribute range always holds the truth, narrows with knowledge, and is not centred on it ----
{
  const hadS = FM.S;
  FM.S = { user: { reports: {} } };
  let inside = true,
    centred = 0,
    total = 0,
    narrower = true;
  for (let i = 0; i < 400; i++) {
    const p = { id: 'p' + i, attrs: { pace: 4 + (i % 14) } };
    const wide = FM.Scouting.attrRange(p, 'pace', 40),
      narrow = FM.Scouting.attrRange(p, 'pace', 85),
      val = p.attrs.pace;
    if (val < wide[0] || val > wide[1]) inside = false;
    if (narrow && (val < narrow[0] || val > narrow[1])) inside = false;
    if (narrow && narrow[1] - narrow[0] > wide[1] - wide[0]) narrower = false;
    total++;
    if (wide[0] + wide[1] === 2 * val) centred++;
    eq(FM.Scouting.attrRange(p, 'pace', 40), wide, 'the same read gives the same range every time');
  }
  ok(inside, 'an attribute range always holds the true value');
  ok(narrower, 'a range narrows as knowledge grows');
  ok(centred < total * 0.5, `the middle of a range is not usually the true value (${centred} of ${total} were)`);
  eq(FM.Scouting.attrRange({ id: 'x', attrs: { pace: 10 } }, 'pace', 100), null, 'a fully known player has no range');
  FM.S = hadS;
}

// ---- scout reports: a growth line fits his age and the gap to his potential ----
{
  const G = FM.Scouting.growthLine;
  ok(/only getting better/.test(G(19, 8)), 'a teenager with a big gap to his potential is only getting better');
  ok(!/getting better|more to come/.test(G(30, 8)), 'a 30-year-old is not said to be getting better, whatever the gap');
  ok(!/getting better/.test(G(27, 0)), 'a player at his ceiling is not said to be getting better');
  ok(/not for long/.test(G(34, 0)), 'a veteran is told for what he is: for now');
}

// ---- national-team persuasion: his answer says what weighed with him ----
{
  const I = FM.Intl,
    real = I.persuadeFactors;
  const why = (f, yes) => {
    I.persuadeFactors = () => f;
    return I.persuadeWhy({}, yes);
  };
  ok(
    /place in the squad/.test(
      why(
        [
          ['A fair hearing', 25],
          ["He is not in Spain's squad: a place with us is a place", 35],
        ],
        true,
      ),
    ),
    'a player left out of his own squad says it was a place',
  );
  ok(
    /family/.test(
      why(
        [
          ['A fair hearing', 25],
          ['His family is from there', 15],
        ],
        true,
      ),
    ),
    'a player with family there says so',
  );
  ok(
    /Spain's youth sides/.test(
      why(
        [
          ['A fair hearing', 25],
          ["He has played for Spain's youth sides", -9],
        ],
        false,
      ),
    ),
    'a player who came through another nation youth sides says his heart is there',
  );
  ok(
    /stronger team/.test(
      why(
        [
          ['A fair hearing', 25],
          ['We are the weaker side', -8],
        ],
        false,
      ),
    ),
    'a player who turns down a weaker side says so',
  );
  eq(why([['A fair hearing', 25]], true), '', 'nothing special weighed, nothing is said');
  I.persuadeFactors = real;
}

// ---- the computer's manager reads the score late on and changes the shape of his side ----
{
  const mk = (idx, goals) => ({
    idx,
    goals,
    club: { name: 'Albion' },
    tactic: { press: 'Mid Block', buildup: 'Mixed' },
    mods: { att: 0, mid: 0, def: 0 },
    subsLeft: 0,
  });
  const shape = (hg, ag, m) => {
    const sides = [mk(0, hg), mk(1, ag)];
    const fake = { sides, events: [], aiShape: FM.Match.prototype.aiShape };
    fake.aiShape(sides[0], { m, label: `${m}'` });
    return { sd: sides[0], events: fake.events, fake, sides };
  };
  let r = shape(1, 0, 70);
  eq(r.sd.tactic.press, 'Low Block', 'a side a goal up after 70 minutes drops into a low block');
  ok(r.sd.mods.def > 0 && r.sd.mods.att < 0, 'a side protecting a lead gives up a little attack for defence');
  ok(/deeper/.test(r.events[0].text), 'the commentary says they sit deeper');
  r = shape(1, 0, 60);
  eq(r.sd.tactic.press, 'Mid Block', 'a one-goal lead at 60 minutes is not yet protected');
  r = shape(2, 0, 60);
  eq(r.sd.tactic.press, 'Low Block', 'a two-goal lead at 60 minutes is');
  r = shape(0, 1, 78);
  eq(
    [r.sd.tactic.press, r.sd.tactic.buildup],
    ['High Press', 'Direct'],
    'a side behind late on presses high and goes direct',
  );
  r.sides[0].goals = 1;
  r.fake.aiShape(r.sd, { m: 85, label: "85'" });
  eq([r.sd.tactic.press, r.sd.tactic.buildup], ['Mid Block', 'Mixed'], 'a level score puts the shape back as it was');
  eq(r.sd.mods, { att: 0, mid: 0, def: 0 }, 'and the changes to attack and defence are undone');
  r = shape(1, 1, 70);
  eq(r.events.length, 0, 'a level game at 70 minutes is left alone');
  // the shape itself: a back five to hold a lead, a second striker to chase; yours is left alone in an instant result
  const reshaped = (hg, ag, formation, strikers, user = false) => {
    const sides = [mk(0, hg), mk(1, ag)],
      asked = [];
    Object.assign(sides[0], { user, slots: Array(strikers).fill({ t: 'ST' }) });
    sides[0].tactic.formation = formation;
    const fake = {
      sides,
      events: [],
      aiShape: FM.Match.prototype.aiShape,
      changeFormation: (sd, f) => {
        asked.push(f);
        sd.tactic = { ...sd.tactic, formation: f };
        return true;
      },
      switchTactic: (sd, t) => (sd.tactic = t),
    };
    fake.aiShape(sides[0], { m: 78, label: "78'" });
    return { asked, sides, fake, events: fake.events };
  };
  let s = reshaped(1, 0, '4-3-3', 1);
  eq(s.asked, ['5-4-1'], 'a lead is held with a back five');
  ok(/back five/.test(s.events[0].text), 'and the commentary says so');
  s.sides[1].goals = 1;
  s.fake.aiShape(s.sides[0], { m: 85, label: "85'" });
  eq(s.sides[0].tactic.formation, '4-3-3', 'a level score puts the formation back');
  eq(reshaped(1, 0, '5-3-2', 2).asked, [], 'a side with five at the back keeps its shape');
  eq(reshaped(0, 1, '4-3-3', 1).asked, ['4-4-2'], 'a lone striker gets a partner when chasing');
  eq(reshaped(0, 1, '4-4-2', 2).asked, [], 'two up front stay as they are');
  eq(reshaped(1, 0, '4-3-3', 1, true).asked, [], 'your formation is your own');
}

// ---- matchday insight: the assistant names what the other side's chances have in common ----
{
  const realGet = FM.Staff.get,
    realS = FM.S;
  FM.Staff.get = (key) => ({ fn: 'A', ln: 'B', role: key, personality: 'Cautious' });
  FM.S = { players: { p9: { id: 'p9', fn: 'Sam', ln: 'Wing' } } };
  const sd = (idx, user) => ({
    idx,
    user,
    goals: 0,
    injured: {},
    mods: { att: 0, mid: 0, def: 0 },
    tactic: {},
    subsLeft: 3,
  });
  const run = (events, min = 40) => {
    const m = {
      sides: [sd(0, true), { ...sd(1, false), club: { name: 'Rovers' } }],
      events,
      minute: min,
      momentum: [],
      finished: false,
      onPitch: () => [],
    };
    return { m, pr: FM.Prompts.check(m) };
  };
  const ch = (type, ast) => ({ k: 'chance', side: 1, type, xg: 0.1, ast });
  let r = run([ch('cross', 'p9'), ch('through', 'p9'), ch('cutback', 'p9'), ch('cross', 'p1')]);
  ok(r.pr && /Wing/.test(r.pr.title), 'three of four chances through one player names him');
  const before = r.m.sides[1].mods.att;
  r.pr.options[0].apply();
  ok(r.m.sides[1].mods.att < before, 'closing him down takes something off their attack');
  r = run([ch('counter', 'p1'), ch('counter', 'p2'), ch('counter', 'p3'), ch('counter', 'p4'), ch('cross', 'p5')]);
  ok(r.pr && /break on us/.test(r.pr.title), 'a run of counter chances is called out');
  r = run([ch('cross', 'p1'), ch('through', 'p2'), ch('counter', 'p3')]);
  eq(r.pr, null, 'a mixed set of chances says nothing');
  r = run([ch('counter', 'p1'), ch('counter', 'p2'), ch('counter', 'p3'), ch('counter', 'p4')], 20);
  eq(r.pr, null, 'nothing is said before the 25th minute');
  FM.Staff.get = realGet;
  FM.S = realS;
}

// ---- personal milestones: marked once each, in the feed ----
{
  const realAdd = FM.News.add,
    realS = FM.S;
  const feed = [];
  FM.News.add = (n) => feed.push(n.title);
  FM.S = { year: 2030 };
  const u = { clubId: 'c1', stats: { games: 99, w: 49 } },
    club = { name: 'Albion' };
  u.stats.games++;
  FM.Season.matchMilestones(u, club, true, null);
  ok(feed.includes('100 matches in charge'), 'the hundredth match is marked');
  u.stats.w++;
  FM.Season.matchMilestones(u, club, true, 'Giants');
  ok(feed.includes('50 wins as a manager'), 'the fiftieth win is marked');
  ok(feed.includes('Your first win over a far bigger club'), 'a first win over a far bigger club is marked');
  const n = feed.length;
  FM.Season.matchMilestones(u, club, true, 'Giants');
  eq(feed.length, n, 'a milestone already marked is not marked again');
  u.stats.games = 101;
  FM.Season.matchMilestones(u, club, false, null);
  eq(feed.length, n, 'a match that is not a milestone says nothing');
  FM.News.add = realAdd;
  FM.S = realS;
}

// ---- promises: missing by one appearance is a grumble, an injury excuses it, a big miss is a betrayal ----
{
  const r = {
    S: FM.S,
    add: FM.News.add,
    uc: FM.W.userClub,
    sq: FM.W.squad,
    ht: FM.W.hasTrait,
    name: FM.W.name,
    wo: FM.Season.windowOpen,
  };
  const feed = [];
  const club = { id: 'c1', comp: 'L' };
  const mk = (apps, inj) => ({
    id: 'p1',
    clubId: 'c1',
    morale: 70,
    hid: { amb: 5 },
    form: [],
    season: { apps },
    inj,
    traits: [],
  });
  FM.News.add = (n) => feed.push(n.title);
  FM.W.userClub = () => club;
  FM.W.squad = () => [];
  FM.W.hasTrait = () => false;
  FM.W.name = () => 'Pat';
  const run = (apps, inj) => {
    const p = mk(apps, inj);
    FM.S = {
      year: 2030,
      day: 50,
      players: { p1: p },
      user: {
        trust: 60,
        promises: [{ id: 'x', pid: 'p1', type: 'minutes', state: 'open', year: 2030, due: 10, base: 0, target: 4 }],
      },
    };
    FM.People.evalPromises(false);
    return { p, x: FM.S.user.promises[0] };
  };
  let o = run(3, null);
  ok(o.x.minor && o.p.morale === 64 && !o.p.wantsOut, 'one appearance short is a grumble');
  o = run(1, null);
  ok(!o.x.minor && o.p.morale === 45, 'a big miss costs the full morale');
  o = run(3, { out: 5 });
  eq(o.x.state, 'void', 'an injury excuses a missed promise');
  FM.S = r.S;
  FM.News.add = r.add;
  FM.W.userClub = r.uc;
  FM.W.squad = r.sq;
  FM.W.hasTrait = r.ht;
  FM.W.name = r.name;
}

// ---- commentary at kick-off recalls the last meeting ----
{
  const realS = FM.S,
    realClub = FM.clubOf;
  FM.S = {
    records: { h2h: { 'a|b': { p: 3, w: 2, d: 0, l: 1, gf: 5, ga: 3, last: [[2029, 2, 1, 1, 'L', 0]] } } },
    comps: { L: { type: 'league' } },
    clubs: { a: { name: 'Albion' }, b: { name: 'Bridge' } },
  };
  const line = FM.Records.meetingLine('a', 'b');
  ok(line.includes('2029') && line.includes('Albion won 2–1'), 'the last meeting is recalled with its score');
  ok(line.includes('won 2, drawn 0 and lost 1'), 'a run of three meetings gives the record');
  eq(FM.Records.meetingLine('a', 'z'), '', 'clubs that never met have no line');
  FM.S.archive = [{ year: 2027, cups: { lc: { name: 'League Cup', winner: 'b', runnerUp: 'a' } } }];
  ok(
    FM.Records.meetingLine('a', 'b').includes('League Cup final in 2027, and Bridge won it'),
    'a past final between the two is named',
  );
  ok(FM.Records.meetingLine('a', 'z') === '', 'a final between others is not');
  FM.S = realS;
  FM.clubOf = realClub;
}

// ---- a club moves to a new ground ----
{
  const real = FM.S;
  FM.S = { year: 2031 };
  const c = {
    id: 'a',
    city: 'Marlow',
    stadium: { name: 'Old Ground', cap: 20000, opened: 1950, hist: [[2000, 'Capacity', 20000]] },
  };
  let moved = false;
  for (let i = 0; i < 40 && !moved; i++) moved = FM.Records.moveGround(c);
  ok(moved && c.stadium.name.startsWith('Marlow ') && c.stadium.cap === 28000, 'a club can move to a bigger ground');
  eq(c.stadium.was, 'Old Ground', 'the old ground is remembered');
  eq(c.stadium.opened, 2031, 'the new ground opens this year');
  ok(!FM.Records.moveGround(c), 'a club moves only once');
  FM.S = real;
}

// ---- a club's longest unbeaten run ----
{
  const real = FM.S;
  FM.S = {
    year: 2031,
    comps: { L: { type: 'league' } },
    clubs: { a: { id: 'a', name: 'Albion', sim: 'full' }, b: { id: 'b', name: 'Bridge', sim: 'minimal' } },
    players: {
      old: { id: 'old', born: 1990, clubId: 'a', name: 'Old' },
      kid: { id: 'kid', born: 2014, clubId: 'a', name: 'Kid' },
    },
    records: { since: 2030, clubs: {}, h2h: {}, heat: {}, world: {} },
  };
  const play = (hg, ag, goals) => FM.Records.onMatch({ id: 'f', comp: 'L', h: 'a', a: 'b' }, { hg, ag, goals });
  for (let i = 0; i < 7; i++) play(1, 0);
  eq(FM.S.records.clubs.a.unbeaten.n, 7, 'seven games without defeat is a run of seven');
  play(0, 2);
  eq(FM.S.records.clubs.a.run, 0, 'a defeat ends the run');
  for (let i = 0; i < 3; i++) play(2, 2);
  eq(FM.S.records.clubs.a.unbeaten.n, 7, 'a shorter run does not replace the record');
  eq(FM.S.records.clubs.a.winRun.n, 7, 'seven wins in a row is a winning run of seven');
  play(6, 4);
  eq(FM.S.records.world.goals.n, 10, 'a ten-goal game sets the world mark');
  play(5, 4);
  play(1, 0, [{ pid: 'old' }, { pid: 'kid' }]);
  eq(FM.S.records.world.oldest.age, 41, 'the oldest scorer is kept');
  eq(FM.S.records.world.youngest.age, 17, 'the youngest scorer is kept');
  const addNews = FM.News.add,
    told = [];
  FM.News.add = (o) => told.push(o);
  try {
    const goalsBy = (pid, n) => Array.from({ length: n }, () => ({ pid }));
    play(3, 0, goalsBy('kid', 3));
    ok(!FM.S.players.kid.deed, 'a hat-trick in an ordinary game names nobody');
    FM.Records.onMatch({ id: 'f', comp: 'L', h: 'a', a: 'b', final: true }, { hg: 3, ag: 0, goals: goalsBy('kid', 3) });
    eq(FM.S.players.kid.deed, 'Mr Final', 'a hat-trick in a final does');
    eq(FM.W.nickname(FM.S.players.kid), 'Mr Final', 'and it is his nickname');
    play(5, 0, goalsBy('old', 5));
    eq(FM.S.players.old.deed, 'Five-Star', 'so do five goals in a game');
    eq(told.filter((o) => /is "(Mr Final|Five-Star)" now/.test(o.title)).length, 2, 'each new name makes the feed');
  } finally {
    FM.News.add = addNews;
  }
  play(1, 0, [
    { pid: 'old', min: 30 },
    { pid: 'kid', min: "1'", pen: true },
  ]);
  ok(!FM.S.records.world.fastest, 'neither a later goal nor a penalty is the fastest');
  play(1, 0, [{ pid: 'kid', min: "1'" }]);
  const quick = FM.S.records.world.fastest.secs;
  ok(quick >= 8 && quick < 60, 'a first-minute goal is timed in seconds');
  play(1, 0, [{ pid: 'kid', min: 1 }]);
  eq(FM.S.records.world.fastest.secs, quick, 'the same goal gets the same time');
  FM.S.players.old.season = { goals: 31 };
  FM.Records.noteSeasonGoals();
  FM.S.players.kid.season = { goals: 25 };
  FM.Records.noteSeasonGoals();
  FM.S.players.kid.season = { goals: 0, ast: 17 };
  FM.Records.noteSeasonAssists();
  eq(FM.S.records.world.seasonAssists.n, 17, 'the most assists in a season is kept');
  FM.S.players.old.intl = { caps: 80 };
  eq(FM.Records.mostCaps().n, 80, 'the most caps is found');
  FM.S.players.old.intl = null;
  FM.Records.noteDebut(FM.S.players.old);
  FM.Records.noteDebut(FM.S.players.kid);
  eq(FM.S.records.world.debut.age, 17, 'the youngest debut is kept (and a veteran is not one)');
  eq(FM.S.records.world.seasonGoals.n, 31, 'the most goals in a season is kept');
  FM.Records.noteCrowd({ id: 'a', name: 'Albion' }, 40000, { a: 'b' });
  FM.Records.noteCrowd({ id: 'a', name: 'Albion' }, 39000, { a: 'b' });
  eq(FM.S.records.world.crowd.n, 40000, 'the biggest crowd is kept');
  eq(FM.S.records.world.goals.n, 10, 'a smaller game does not');
  FM.S = real;
}

// ---- a rumour ends in a signing or a collapse ----
{
  const real = {};
  for (const k of ['S']) real[k] = FM[k];
  const T = FM.Transfers,
    keep = { ex: T.execute, ask: T.askPrice, wd: T.wageDemand, rc: T.regCheck, set: T.isSettled, own: FM.W.ownPlayer };
  const signed = [];
  T.execute = (p, to) => signed.push([p.id, to]);
  const stretched = T.stretched;
  T.stretched = () => false; // (these clubs have no accounts)
  T.askPrice = () => 1e6;
  T.wageDemand = () => 1e4;
  T.regCheck = () => () => true;
  T.isSettled = () => false;
  FM.W.ownPlayer = () => false;
  FM.S = {
    year: 2031,
    day: 10,
    players: { p1: { id: 'p1', clubId: 'b' } },
    clubs: { a: { id: 'a', name: 'Albion', rep: 60, budget: 1e9 }, b: { id: 'b', name: 'Bridge', rep: 40 } },
    sagas: [{ pid: 'p1', cid: 'a', due: 20, y: 2031 }],
  };
  const realSquad = FM.W.squad;
  FM.W.squad = () => [];
  const sq = FM.W.squadTarget;
  FM.W.squadTarget = () => 25;
  T.sagas();
  eq(FM.S.sagas.length, 1, 'a rumour not yet due stays open');
  // the bid, half way through, when it is your player
  {
    const realAdd = FM.News.add,
      realIs = FM.W.isUser,
      got = [];
    FM.News.add = (n) => got.push(n.title);
    FM.W.isUser = (id) => id === 'b';
    FM.S.day = 15;
    FM.S.sagas = [{ pid: 'p1', cid: 'a', due: 20, mid: 14, y: 2031 }];
    T.sagas();
    T.sagas();
    FM.W.isUser = realIs;
    FM.News.add = realAdd;
    FM.S.day = 10;
    // a second club can join the race (tried until it does: it is a three in ten chance)
    {
      const realAdd3 = FM.News.add,
        realSide = FM.W.isUserSide,
        out = [];
      FM.News.add = (n) => out.push(n.title);
      FM.W.isUser = (id) => id === 'b';
      FM.W.isUserSide = (id) => id === 'b';
      FM.S.clubs.r = { id: 'r', name: 'Rovers', rep: 58, budget: 1e9, sim: 'full' };
      FM.S.day = 15;
      for (let i = 0; i < 80 && !out.some((t) => /join the race/.test(t)); i++)
        ((FM.S.sagas = [{ pid: 'p1', cid: 'a', due: 20, mid: 14, y: 2031 }]), T.sagas());
      delete FM.S.clubs.r;
      FM.W.isUser = realIs;
      FM.W.isUserSide = realSide;
      FM.News.add = realAdd3;
      FM.S.day = 10;
      ok(
        out.some((t) => /join the race/.test(t)),
        'a rival can join the race for your player',
      );
    }
    // and a collapse after a bid is a refusal
    {
      const realAdd2 = FM.News.add,
        out = [];
      FM.News.add = (n) => out.push(n.title);
      FM.W.isUser = (id) => id === 'b';
      FM.S.day = 25;
      const budget = FM.S.clubs.a.budget;
      FM.S.clubs.a.budget = 0; // (the talks collapse: they cannot pay)
      FM.S.sagas = [{ pid: 'p1', cid: 'a', due: 20, mid: 14, bid: true, y: 2031 }];
      T.sagas();
      FM.S.clubs.a.budget = budget;
      FM.W.isUser = realIs;
      FM.News.add = realAdd2;
      FM.S.day = 10;
      ok(/turned down/.test(out[0] || ''), 'a rumour that ends after a bid says the bid was turned down');
    }
    eq(got.length, 1, 'a bid for your player is one line in the feed, once');
    ok(/bid/.test(got[0] || ''), 'and it says so');
  }
  FM.S.day = 21;
  for (let i = 0; i < 60 && !signed.length; i++) {
    FM.S.sagas = [{ pid: 'p1', cid: 'a', due: 20, y: 2031 }];
    T.sagas();
  }
  ok(signed.length === 1 && signed[0][1] === 'a', 'a rumour that is due can end in the signing');
  eq(FM.S.sagas.length, 0, 'and it is closed');
  Object.assign(T, {
    execute: keep.ex,
    askPrice: keep.ask,
    wageDemand: keep.wd,
    regCheck: keep.rc,
    isSettled: keep.set,
    stretched,
  });
  FM.W.ownPlayer = keep.own;
  FM.W.squadTarget = sq;
  FM.W.squad = realSquad;
  FM.S = real.S;
}

// ---- a ground named after a retiring legend ----
{
  const real = { S: FM.S, add: FM.News.add, isUser: FM.W.isUser },
    news = [];
  FM.News.add = (n) => news.push(n);
  FM.W.isUser = (id) => id === 'a';
  const mk = (apps) => ({ fn: 'Ray', ln: 'Cole', career: { spells: [{ c: 'a', apps }] } });
  FM.S = {
    clubs: {
      a: {
        id: 'a',
        name: 'Albion',
        stadium: { name: 'Old Ground', cap: 20000, opened: 1950, hist: [[2000, 'Capacity', 20000]] },
      },
    },
  };
  for (let i = 0; i < 80 && !FM.S.clubs.a.stadium.was; i++) FM.Season.groundNamedAfter(mk(100));
  ok(!FM.S.clubs.a.stadium.was, 'a player with under 250 games does not get the ground');
  for (let i = 0; i < 80 && !FM.S.clubs.a.stadium.was; i++) FM.Season.groundNamedAfter(mk(300));
  eq(FM.S.clubs.a.stadium.name, 'Ray Cole Stadium', 'a long-serving player can have the ground named after him');
  eq(FM.S.clubs.a.stadium.was, 'Old Ground', 'the old name is kept');
  ok(FM.S.clubs.a.stadium.hist[1][1].includes('Ray Cole'), "the ground's history records the renaming");
  ok(news.length === 1, 'your own club hears of it in the feed');
  for (let i = 0; i < 80; i++)
    FM.Season.groundNamedAfter({ fn: 'Tom', ln: 'Bell', career: { spells: [{ c: 'a', apps: 400 }] } });
  eq(FM.S.clubs.a.stadium.name, 'Ray Cole Stadium', 'a ground is renamed only once');
  FM.S = real.S;
  FM.News.add = real.add;
  FM.W.isUser = real.isUser;
}

// ---- press questions that refer back ----
{
  const real = { S: FM.S, uf: FM.Season.userFixture };
  FM.S = {
    year: 2031,
    clubs: { a: { id: 'a' }, b: { id: 'b', name: 'Bridge' } },
    players: {},
    user: { promises: [] },
    records: { h2h: { 'a|b': { last: [[2030, 0, 4, 1, 'L', 0]] } } },
  };
  FM.Season.userFixture = () => ({ h: 'a', a: 'b' });
  const qs = FM.Media.PRESS_BANK.map((f) => {
    try {
      return f({ id: 'a', recent: [], budget: 0 });
    } catch {
      return null;
    }
  }).filter(Boolean);
  ok(
    qs.some((q) => q.body.includes('0–4 to Bridge in 2030')),
    'a heavy defeat by the next opponent comes up in the press',
  );
  FM.S.records.h2h['a|b'].last = [[2030, 1, 2, 1, 'L', 0]];
  ok(
    !FM.Media.PRESS_BANK.some((f) => {
      try {
        const q = f({ id: 'a', recent: [], budget: 0 });
        return q && q.body.includes('to Bridge');
      } catch {
        return false;
      }
    }),
    'a narrow defeat does not',
  );
  FM.S.records.h2h['a|b'].last = [];
  FM.S.user.history = [{ year: 2030, club: 'a', trophies: ['League Cup'], relegated: false }];
  const ask = () =>
    FM.Media.PRESS_BANK.map((f) => {
      try {
        return f({ id: 'a', name: 'Albion', recent: [], budget: 0 });
      } catch {
        return null;
      }
    }).filter(Boolean);
  ok(
    ask().some((q) => q.body.startsWith('League Cup last season')),
    "last season's trophy comes up in the press",
  );
  FM.S.user.history = [{ year: 2030, club: 'a', trophies: [], relegated: true }];
  ok(
    ask().some((q) => q.body.includes('went down last season')),
    "last season's relegation comes up in the press",
  );
  FM.S.seasonLog = { transfers: [{ pid: 'p9', from: 'a', to: 'b', fee: 5e6 }] };
  FM.S.players.p9 = { ca: 75, fn: 'Ray', ln: 'Cole', nat: 'ENG' };
  ok(
    ask().some((q) => q.body.includes('to Bridge this season')),
    'a good player sold this season comes up in the press',
  );
  FM.S.players.p9.ca = 50;
  ok(!ask().some((q) => q.body.includes('to Bridge this season')), 'a minor sale does not');
  const pl = { fn: 'Ray', ln: 'Cole', nat: 'ENG' };
  const goal = (moves) =>
    FM.Commentary.chance({ type: 'cutback', outcome: 'goal', side: 0, moves }, pl, pl, pl, {
      sides: [{ club: { name: 'A' } }],
    });
  ok(goal(11).startsWith('An 11-pass move ends it.'), 'a long passing move is told in the goal commentary');
  ok(!goal(5).includes('pass move'), 'a short one is not');
  const star = { ...pl, id: 'x1', ca: 88, pos: 'ST', born: 1990, retired: false };
  const starGoal = () =>
    FM.Commentary.chance({ type: 'cutback', outcome: 'goal', side: 0 }, star, pl, pl, {
      sides: [{ club: { name: 'A' } }],
    });
  let told = 0;
  for (let i = 0; i < 300; i++) if (starGoal().includes('as the fans call him')) told++;
  ok(told > 10 && told < 120, 'a goal by a nicknamed player sometimes says so');
  ok(!goal(5).includes('fans call him'), 'a player without a nickname never does');
  FM.S.archive = [{ year: FM.S.year - 1, cups: { lc: { name: 'League Cup', winner: 'b', runnerUp: 'a' } } }];
  ok(
    ask().some((q) => q.body.includes('lost the League Cup final to Bridge')),
    'a lost final comes up in the press',
  );
  FM.S.archive = [{ year: FM.S.year - 2, cups: { lc: { name: 'League Cup', winner: 'b', runnerUp: 'a' } } }];
  ok(!ask().some((q) => q.body.includes('lost the')), 'an older lost final does not');
  const realSq = FM.W.squad;
  FM.W.squad = () => [{ ...star, id: 'x1', fn: 'Ray', ln: 'Cole', nat: 'ENG' }];
  ok(
    ask().some((q) => q.body.includes('The fans call') && q.body.includes('Does he live up to it')),
    'a nicknamed player of yours comes up in the press',
  );
  FM.W.squad = () => [{ ...star, ca: 60 }];
  ok(!ask().some((q) => q.body.includes('The fans call')), 'a player without a nickname does not');
  FM.W.squad = realSq;
  FM.S.archive = [];
  FM.S.user.history = [{ year: 2028, club: 'a', trophies: ['League Cup'] }];
  ok(!ask().some((q) => q.body.includes('last season')), 'an older season does not');
  FM.S = real.S;
  FM.Season.userFixture = real.uf;
}

// ---- nicknames: only the very best, and always the same ----
{
  const star = { id: 'p77', pos: 'ST', ca: 85, byear: FM.S ? 0 : 0 };
  const realAge = FM.W.age;
  FM.W.age = () => 25;
  const n = FM.W.nickname(star);
  ok(FM.W.NICKNAMES.ST.includes(n), "a star striker gets a striker's nickname");
  eq(FM.W.nickname(star), n, 'the nickname is always the same');
  eq(FM.W.nickname({ id: 'p78', pos: 'ST', ca: 70 }), '', 'an ordinary player has none');
  eq(FM.W.nickname({ id: 'p79', pos: 'ST', ca: 76 }), '', 'a very good young player has none yet');
  FM.W.age = () => 31;
  ok(FM.W.nickname({ id: 'p79', pos: 'ST', ca: 76 }) !== '', 'a very good veteran has one');
  FM.W.age = realAge;
}

// ---- staff who all agree speak once in the feed ----
{
  const r = {
    S: FM.S,
    add: FM.News.add,
    uc: FM.W.userClub,
    sq: FM.W.squad,
    lf: FM.W.levelFor,
    sg: FM.Staff.get,
    age: FM.W.age,
    name: FM.W.name,
  };
  const feed = [];
  const p = { id: 'y1', team: 'u21', ca: 70, pa: 80, loan: null };
  FM.S = { year: 2030, news: [], user: { sacked: false, debates: [] } };
  FM.News.add = (n) => feed.push(n.title);
  FM.W.userClub = () => ({ id: 'c1', rep: 50 });
  FM.W.squad = () => [p];
  FM.W.levelFor = () => 70;
  FM.W.age = () => 18;
  FM.W.name = () => 'Mace';
  FM.Staff.get = () => ({ vacant: false, personality: 'Ambitious', ability: 10, fn: 'Ann', ln: 'Lee' });
  for (let i = 0; i < 600 && !feed.length; i++) FM.People.staffDebate(); // (a few days in a hundred raise it)
  ok(feed.length === 1 && feed[0].includes('backs Mace'), 'staff who all agree back a ready youngster in the feed');
  for (let i = 0; i < 600; i++) FM.People.staffDebate();
  eq(feed.length, 1, 'he is not backed twice in a year');
  FM.S = r.S;
  FM.News.add = r.add;
  FM.W.userClub = r.uc;
  FM.W.squad = r.sq;
  FM.W.levelFor = r.lf;
  FM.Staff.get = r.sg;
  FM.W.age = r.age;
  FM.W.name = r.name;
}

// ---- the price depends on who is asking ----
{
  const r = { S: FM.S, heated: FM.Records.heated };
  FM.S = {
    user: { clubId: 'me' },
    clubs: { me: { id: 'me', rival: 'rv' }, rv: { id: 'rv', rival: 'me' }, ot: { id: 'ot' } },
  };
  FM.Records.heated = () => false;
  eq(FM.Transfers.askExtra({ clubId: 'ot', form: [] }), 1, 'an ordinary club asks the usual price');
  eq(FM.Transfers.askExtra({ clubId: 'rv', form: [] }), 1.2, 'a derby rival asks a fifth more');
  FM.Records.heated = () => true;
  eq(FM.Transfers.askExtra({ clubId: 'ot', form: [] }), 1.1, 'a club with a rivalry asks a tenth more');
  FM.Records.heated = () => false;
  ok(
    Math.abs(FM.Transfers.askExtra({ clubId: 'ot', form: [8, 8, 7.5, 8, 7.6] }) - 1.08) < 1e-9,
    'a hot streak lifts the price',
  );
  FM.S = r.S;
  FM.Records.heated = r.heated;
}

// ---- national-team chemistry follows how settled the eleven is ----
{
  const mk = (ids) => ({ club: t, mins: Object.fromEntries(ids.map((i) => [i, 90])) });
  const t = { sim: 'nation' };
  const A = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11'];
  FM.Intl.noteChemistry(mk(A));
  eq(t.chem, undefined, 'the first game sets no chemistry');
  FM.Intl.noteChemistry(mk(A));
  ok(t.chem > 0.5 && t.chem <= 1, 'the same eleven again builds chemistry');
  const c1 = t.chem;
  FM.Intl.noteChemistry(mk(['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10', 'b11']));
  ok(t.chem < c1, 'a new eleven loses chemistry');
}

// ---- pre-season camps: the price follows the club's size, and the tour never pays more than 40% of a year's revenue ----
{
  const realRev = FM.Finance.revenue;
  let rev = 1.5e6;
  FM.Finance.revenue = () => rev;
  const cost = (k) => FM.Season.campCost(k, {});
  eq(cost('fitness'), U.roundMoney(D.CAMPS.fitness.cost), 'a middle club pays the listed price for a camp');
  rev = 0.75e6;
  ok(cost('fitness') < D.CAMPS.fitness.cost * 0.6, 'a club with half the revenue pays about half for a camp');
  rev = 60e6;
  eq(cost('fitness'), U.roundMoney(D.CAMPS.fitness.cost * 4), 'a rich club pays at most four times the listed price');
  rev = 0.86e6;
  ok(-cost('tour') <= 0.4 * rev + 1, 'the tour pays a small club at most 40% of its revenue');
  ok(cost('tour') < 0, 'the tour is income, not a cost');
  FM.Finance.revenue = realRev;
}

// A centre-back with slightly better numbers does not take the penalty over a forward
{
  const mk = (id, pos, f) => ({
    id,
    pos,
    traits: [],
    attrs: { finishing: f, composure: f, technique: f, passing: f, vision: f },
  });
  const cb = mk(1, 'CB', 15),
    st = mk(2, 'ST', 14);
  eq(FM.Matchday.bestTaker([cb, st], 'pen').id, 2, 'a forward takes the penalty over a slightly better centre-back');
  eq(FM.Matchday.bestTaker([mk(3, 'CB', 19), st], 'pen').id, 3, 'a far better centre-back still takes it');
}
// A calm first feed: the world's news in a new career's first weeks arrives read; the own club's does not
{
  const realS = FM.S;
  const mkS = (day, games) => ({
    news: [],
    archive: [],
    day,
    year: 2027,
    clubs: {},
    players: {},
    user: {
      clubId: 'c1',
      joinedClubYear: 2027,
      stats: { games },
      follows: { clubs: [], players: [], comps: [], nations: [] },
    },
  });
  FM.S = mkS(2, 0);
  const w = FM.News.add({ type: 'world', title: 'Elsewhere', clubId: 'c9' }),
    mine = FM.News.add({ type: 'story', title: 'Ours', clubId: 'c1' });
  eq(w.read, true, 'the world news of a first week arrives already read');
  eq(mine.read, false, 'the own club news does not');
  FM.S = mkS(20, 0);
  eq(
    FM.News.add({ type: 'world', title: 'Later', clubId: 'c9' }).read,
    false,
    'after the first weeks it counts as unread',
  );
  FM.S = mkS(2, 5);
  eq(
    FM.News.add({ type: 'world', title: 'Old career', clubId: 'c9' }).read,
    false,
    'a manager who has played is not new',
  );
  FM.S = realS;
}
// The first aims: the opening match, then a signing
{
  const realS = FM.S,
    realWin = FM.Season.windowOpen;
  FM.S = { archive: [], user: { aims: { step: 0, base: 0, msg: null }, stats: { games: 0, w: 0, bought: 0 } } };
  const u = FM.S.user;
  ok(/opening match/.test(FM.Season.aim().title), 'the first aim is the opening match');
  u.stats.games = 1;
  u.stats.w = 1;
  eq(FM.Season.aim().title, 'First win', 'a win is celebrated');
  u.aims.msg = null;
  FM.Season.windowOpen = () => true;
  ok(/sign one player/.test(FM.Season.aim().title), 'then the aim is a signing while the window is open');
  u.stats.bought = 1;
  eq(FM.Season.aim().title, 'First signing', 'a signing is celebrated');
  u.aims.msg = null;
  eq(FM.Season.aim(), null, 'then no more aims');
  FM.Season.windowOpen = realWin;
  FM.S = realS;
}
// The club with the most trophies in the archive
{
  const realS = FM.S;
  FM.S = {
    archive: [
      { comps: { L: { champion: 'a' } }, cups: { c: { winner: 'b' } } },
      { comps: { L: { champion: 'a' } }, cups: { c: { winner: 'a' } } },
    ],
  };
  eq(JSON.stringify(FM.Records.mostTrophies()), '{"club":"a","n":3}', 'trophies are counted across titles and cups');
  FM.S = { archive: [] };
  eq(FM.Records.mostTrophies(), null, 'none before a season is archived');
  FM.S = realS;
}
// The best academy of the season
{
  const realS = FM.S,
    realAge = FM.W.age;
  const pl = (id, youth, apps) => [id, { id, youth, clubId: 'x', retired: false, season: { apps } }];
  FM.S = {
    clubs: { x: { comp: 'L' }, a: {}, b: {} },
    comps: { L: { tier: 1 } },
    players: Object.fromEntries([
      ...[1, 2, 3, 4, 5].map((i) => pl('a' + i, 'a', 10)),
      ...[1, 2, 3, 4, 5, 6].map((i) => pl('b' + i, 'b', 20)),
      pl('c1', 'a', 30),
    ]),
  };
  FM.W.age = () => 20;
  const r = FM.Season.bestAcademy();
  eq(r && r.club, 'b', 'the academy with the most senior games from five or more graduates wins');
  eq(r && r.n, 6, 'its graduates are counted');
  FM.W.age = () => 25;
  eq(FM.Season.bestAcademy(), null, 'graduates older than 23 do not count');
  FM.W.age = realAge;
  FM.S = realS;
}
// A homegrown player costs a tenth more where the buyer's league has homegrown places
{
  const realS = FM.S,
    realRules = FM.Reg.rulesFor,
    realHg = FM.Reg.homegrown;
  FM.S = { user: { clubId: 'me' }, clubs: { me: { id: 'me', nat: 'ENG' }, sel: { id: 'sel', nat: 'ENG' } } };
  const p = { clubId: 'sel', form: [] };
  FM.Reg.rulesFor = () => ({ hg: 8 });
  FM.Reg.homegrown = () => true;
  eq(FM.Transfers.askExtra(p), 1.1, 'a homegrown player from a club in the same nation costs a tenth more');
  FM.Reg.homegrown = () => false;
  eq(FM.Transfers.askExtra(p), 1, 'a player who is not homegrown does not');
  FM.Reg.homegrown = () => true;
  FM.Reg.rulesFor = () => ({});
  eq(FM.Transfers.askExtra(p), 1, 'nor where the league has no homegrown places');
  FM.Reg.rulesFor = realRules;
  FM.Reg.homegrown = realHg;
  FM.S = realS;
}
// An AI club's habit at corners: fixed by the club, and an explicit choice wins
{
  const h = (id) => FM.Match.cornerHabit({ id });
  eq(h('ab'), h('ab'), 'a club defends corners the same way every time');
  const seen = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map(h));
  ok(seen.has('zonal') && seen.has('man') && seen.has(''), 'clubs differ: zonal, man-to-man and mixed all occur');
  eq(FM.Match.cornerHabit({ id: 'a', tactic: { spDef: 'man' } }), 'man', 'a set habit wins');
}
// Nicknames earned by deeds
{
  const mk = (pos, goals, apps, spells) => ({
    id: 'z1',
    pos,
    ca: 60,
    retired: false,
    born: 2000,
    career: { goals, apps, spells: new Array(spells).fill({}) },
  });
  eq(FM.W.nickname(mk('ST', 210, 400, 3)), 'The Machine', 'a forward with 200 career goals is The Machine');
  eq(FM.W.nickname(mk('CB', 5, 320, 1)), 'Mr Loyal', 'a one-club man with 300 games is Mr Loyal');
  eq(FM.W.nickname(mk('CM', 30, 650, 4)), 'Mr Reliable', '600 games earn Mr Reliable');
  eq(FM.W.nickname(mk('CM', 30, 100, 2)), '', 'an ordinary player has none');
}
// First cap: a graduate of your own academy is named in the line
{
  const realAdd = FM.News.add,
    realS = FM.S;
  const got = [];
  FM.News.add = (n) => got.push(n);
  FM.S = { user: { clubId: 'c1' }, clubs: { c1: { id: 'c1', name: 'Mine' } }, players: {} };
  const p = { id: 'p1', nat: 'ENG', pos: 'ST', youth: 'c1', clubId: 'c1', ca: 60, born: 2008, name: 'A B' };
  const team = { name: 'Test' };
  try {
    FM.Stories.firstCap(p, team, team);
    p.youth = 'other';
    FM.Stories.firstCap(p, team, team);
  } finally {
    FM.News.add = realAdd;
    FM.S = realS;
  }
  ok(got[0] && /your academy/.test(got[0].sub), 'first cap names an own graduate');
  ok(got[1] && !/your academy/.test(got[1].sub), 'first cap leaves others alone');
}

// ---- a cup table says nothing before a ball is kicked ----
{
  const g = { name: 'A', clubs: ['a', 'b'], fixtures: [[{ h: 'a', a: 'b' }]] };
  const cup = { clubs: ['a', 'b'], format: 'groups', groups: [g] };
  eq(FM.Regional.status(cup, 'b').text, 'League phase: not started', 'no place is shown before the first match');
}

// ---- home: what needs the manager's attention ----
{
  const S0 = FM.S,
    keep = { employed: W.employed, userClub: W.userClub, squad: W.squad, pickXI: W.pickXI };
  const Sea = FM.Season,
    keepSea = { userFixture: Sea.userFixture, gamesPlayed: Sea.gamesPlayed };
  const mk = (id, o) => ({ id, clubId: 'c1', pos: 'CM', ca: 60, fitness: 95, contract: 2030, ...o });
  const hurt = mk('a', { inj: { weeks: 3 } }),
    fit = mk('b', {}),
    tired = mk('t', { fitness: 55 }),
    gk = mk('g', { pos: 'GK' });
  const club = { id: 'c1', comp: 'L' };
  let played = 0;
  try {
    W.employed = () => true;
    W.userClub = () => club;
    W.squad = () => [hurt, fit, tired, gk];
    W.pickXI = () => ({ xi: [fit, tired] });
    Sea.userFixture = () => null;
    Sea.gamesPlayed = () => played;
    FM.S = {
      year: 2026,
      players: { a: hurt, b: fit, t: tired, g: gk },
      comps: { L: { fixtures: new Array(10).fill([]) } },
      user: { tactic: { lineup: null } },
    };
    eq(Sea.needs(), [], 'an auto-picked side with a fit keeper needs nothing');
    FM.S.user.tactic.lineup = ['a', 't'];
    eq(
      Sea.needs().map((x) => x.kind),
      ['lineup', 'tired'],
      'a chosen starter who is hurt, and one short of fitness, are both named',
    );
    ok(/injured/.test(Sea.needs()[0].text), 'the reason is given');
    FM.S.user.tactic.lineup = null;
    gk.susp = 1;
    fit.contract = 2026;
    eq(
      Sea.needs().map((x) => x.kind),
      ['keeper'],
      'no fit keeper is said, and contracts are left alone early on',
    );
    played = 5;
    const open = FM.Market.preOpen;
    FM.Market.preOpen = () => false;
    eq(
      Sea.needs().map((x) => x.kind),
      ['keeper', 'contracts'],
      'from half way, expiring key contracts show',
    );
    ok(/from matchday 12/.test(Sea.needs()[1].text), 'the warning says when rivals may talk to him');
    FM.Market.preOpen = () => true;
    ok(/pre-contract now/.test(Sea.needs()[1].text), 'and says when they already may');
    FM.Market.preOpen = open;
  } finally {
    Object.assign(W, keep);
    Object.assign(Sea, keepSea);
    FM.S = S0;
  }
}

// ---- what your player thinks of a bid
{
  const M = FM.Market;
  const was = {
    S: FM.S,
    age: FM.W.age,
    appeal: M.appeal,
    st: FM.Contracts.expectedStatus,
    wd: FM.Transfers.wageDemand,
  };
  try {
    const home = { id: 'h', nat: 'ENG', rep: 80, comp: 'top' },
      near = { id: 'n', nat: 'ENG', rep: 74, comp: 'top' },
      low = { id: 'l', nat: 'ENG', rep: 50, comp: 'third' };
    FM.S = { clubs: { h: home, n: near, l: low }, comps: { top: { tier: 1 }, third: { tier: 3 } } };
    FM.W.age = (p) => p.age;
    FM.Contracts.expectedStatus = () => 'regular';
    FM.Transfers.wageDemand = () => 1000;
    let time = 0;
    M.appeal = (p, c) => ({
      league: 0,
      club: 0,
      time: c === home ? 0 : time,
      money: 0,
      home: 0,
      identity: 0,
      manager: 0,
    });
    const p = { clubId: 'h', age: 26, ca: 75, wage: 1000 };
    eq(M.moveStance(p, near).k, 'keen', 'a move much like home is taken');
    time = -3;
    eq(M.moveStance(p, near), { k: 'doubt', why: 'he expects he would play less' }, 'doubt names the biggest reason');
    eq(M.moveStance({ ...p, listed: true }, near).k, 'keen', 'a listed player goes');
    eq(M.moveStance({ ...p, listed: true }, low).k, 'no', 'but not a long way down in his prime');
    ok(M.refusesMove({ ...p, wantsOut: true }, low), 'and a flat no is a refusal every time');
    eq(M.moveStance({ ...p, listed: true, age: 34 }, low).k, 'keen', 'an older player will drop down');
  } finally {
    FM.S = was.S;
    FM.W.age = was.age;
    M.appeal = was.appeal;
    FM.Contracts.expectedStatus = was.st;
    FM.Transfers.wageDemand = was.wd;
  }
}

// ---- a veteran thinking of retiring
{
  const Pe = FM.People;
  const was = {
    S: FM.S,
    club: FM.W.userClub,
    squad: FM.W.squad,
    age: FM.W.age,
    name: FM.W.name,
    short: FM.W.short,
    chance: FM.Season.retireChance,
    games: FM.Season.gamesPlayed,
    desk: FM.Market.desk,
    stay: FM.People.stayChance,
  };
  try {
    const c = { id: 'c', fanMood: 50 };
    const p = { id: 'p', clubId: 'c', morale: 60, contract: 2026, hid: { prof: 14 }, season: { apps: 8 } };
    const desk = [];
    FM.S = { year: 2026, day: 10, calendar: { length: 100 }, news: [], user: {} };
    FM.W.userClub = () => c;
    FM.W.squad = () => [p];
    FM.W.age = () => 34;
    FM.W.name = FM.W.short = () => 'Vet';
    FM.Season.retireChance = () => 0.4;
    FM.Season.gamesPlayed = () => 10;
    FM.Market.desk = (n) => desk.push(n);
    Pe.retireTalk();
    eq(desk.length, 0, 'not early in the season');
    FM.S.day = 70;
    Pe.retireTalk();
    Pe.retireTalk();
    eq([desk.length, p.retireAsked], [1, 2026], 'he comes to you once');
    ok(Pe.stayChance({ ...p, morale: 90 }) > Pe.stayChance({ ...p, morale: 20 }), 'a happy player is easier to keep');
    Pe.stayChance = () => 1;
    Pe.retireAnswer({}, 'stay', p);
    eq([p.stayOn, p.contract], [2026, 2027], 'asked, he can stay a year, with the contract to match');
    Pe.stayChance = () => 0;
    Pe.retireAnswer({}, 'stay', p);
    eq(p.retiring, 2026, 'or say no');
  } finally {
    FM.S = was.S;
    FM.W.userClub = was.club;
    FM.W.squad = was.squad;
    FM.W.age = was.age;
    FM.W.name = was.name;
    FM.W.short = was.short;
    FM.Season.retireChance = was.chance;
    FM.Season.gamesPlayed = was.games;
    FM.Market.desk = was.desk;
    FM.People.stayChance = was.stay;
  }
}

// ---- next season's outlook on the season review
{
  const was = { S: FM.S, rivalsOf: W.rivalsOf, squad: W.squad, expected: FM.Season.expectedPos };
  try {
    const squads = {};
    const side = (id, def) =>
      (squads[id] = ['GK', 'CB', 'CB', 'CB', 'CB', 'CM', 'CM', 'CM', 'ST', 'ST'].map((pos) => ({
        pos,
        ca: pos === 'CB' ? def : 60,
      })));
    side('me', 50);
    side('b', 60);
    side('c', 60);
    W.squad = (id) => squads[id];
    W.rivalsOf = () => ['me', 'b', 'c'];
    FM.Season.expectedPos = () => 3;
    FM.S = { comps: { L: { id: 'L', name: 'League', rules: { relegate: { n: 1 } } } } };
    const o = FM.Board.outlook({ id: 'me', comp: 'L' });
    ok(/defence is behind/.test(o.note), 'the outlook names the line that trails the division');
    eq(o.aim.id, 'pos', 'and carries the league aim');
    side('me', 70);
    ok(/strength is the defence/.test(FM.Board.outlook({ id: 'me', comp: 'L' }).note), 'or the one that leads it');
  } finally {
    FM.S = was.S;
    W.rivalsOf = was.rivalsOf;
    W.squad = was.squad;
    FM.Season.expectedPos = was.expected;
  }
}

// ---- Plan B suggested for a kind of opponent
{
  const was = { S: FM.S, club: W.userClub };
  try {
    const at = (when, x) => W.planFits(when, { press: 'Balanced', home: true, gap: 0, ...x });
    ok(at('press', { press: 'High Press' }) && !at('press', {}), 'a high-press mark fits only a pressing side');
    ok(at('tough', { home: false, gap: 4 }) && !at('tough', { gap: 4 }), 'tough away needs the away leg');
    ok(at('weak', { gap: -6 }) && !at(undefined, { gap: -6 }), 'and an unmarked plan is never offered');
    W.userClub = () => null;
    FM.S = { user: { tactic: { formation: 'a', capt: 'p' }, tactic2: { formation: 'b' } } };
    W.startWithPlanB();
    W.startWithPlanB();
    eq([FM.S.user.tactic.formation, FM.S.user.tactic.capt], ['b', 'p'], 'Plan B starts, keeping the captain');
    W.restorePlan();
    W.restorePlan();
    eq([FM.S.user.tactic.formation, FM.S.user.swapBack], ['a', undefined], 'and Plan A returns once');
  } finally {
    FM.S = was.S;
    W.userClub = was.club;
  }
}

// ---- the season's stars, for the end-of-season cards
{
  const was = W.name;
  try {
    W.name = (p) => p.id;
    const who = (id, apps, avg, goals) => ({ id, season: { apps, rsum: apps * avg, goals } });
    const s = FM.Season.seasonStars([who('a', 30, 7.1, 4), who('b', 2, 9, 0), who('c', 25, 6.8, 12)]);
    eq([s.poty.pid, s.scorer.pid], ['a', 'c'], 'two games do not make a player of the season');
    eq(FM.Season.seasonStars([who('a', 0, 0, 0)]), { poty: null, scorer: null }, 'an unused squad has neither');
  } finally {
    W.name = was;
  }
}

// ---- a promise only just missed
{
  const was = W.hasTrait;
  try {
    W.hasTrait = (p, t) => p.t === t;
    const near = (t, short, games) => FM.People.nearMiss({ t }, short, games);
    eq(
      [near('', 1), near('', 2), near('Loyal', 2), near('Mercenary', 1), near('', 2, 38), near('', 3, 38)],
      [true, false, true, false, true, false],
      'one game, two for a patient man, one in twenty over a season, none for a mercenary',
    );
  } finally {
    W.hasTrait = was;
  }
}

// ---- unrest reaches friends and the influential, never the whole squad
{
  const was = [W.hasTrait, W.squad, W.age, W.short, FM.Matchday.captainOf];
  try {
    const man = (id, nat, age, extra = {}) => ({ id, nat, age, morale: 50, ...extra });
    const p = man('p', 'ENG', 24),
      sq = [
        p,
        man('a', 'ENG', 25),
        man('b', 'ENG', 32),
        man('c', 'ESP', 24),
        man('d', 'ESP', 30, { mentor: 'p' }),
        man('e', 'FRA', 33, { t: 'Leader' }),
        man('f', 'FRA', 20),
      ];
    W.hasTrait = (q, t) => q.t === t;
    W.squad = () => sq;
    W.age = (q) => q.age;
    W.short = (q) => q.id;
    FM.Matchday.captainOf = () => sq[6];
    eq(FM.People.spread(p, 'c1'), ['d', 'a'], 'his mentee and a countryman of his age are his friends');
    eq(
      sq.map((q) => q.morale),
      [50, 46, 50, 50, 46, 48, 48],
      'friends lose most, the captain and a leader a little, the rest of the squad nothing',
    );
  } finally {
    [W.hasTrait, W.squad, W.age, W.short, FM.Matchday.captainOf] = was;
  }
}

// ---- another club has offered more: match it, call the bluff or walk away
{
  const Co = FM.Contracts,
    wasS = FM.S,
    was = [Co.agentOf, Co.agentInfo, Co.wageNeeded];
  try {
    FM.S = { day: 20, year: 2026, user: {} };
    Co.agentOf = () => ({ style: 'Pragmatic' });
    Co.agentInfo = () => ({ bluff: 0.25 });
    Co.wageNeeded = () => 1000;
    const p = { id: 'p1' },
      open = (real) => {
        FM.S.user.neg = {
          p1: { left: 3, year: 2026, until: null, moment: { claim: 1100, real, who: '', open: true } },
        };
        return FM.S.user.neg.p1;
      };
    open(true);
    eq(
      Co.answerMoment(p, { wage: 900, years: 3 }, 'match').terms,
      { wage: 1100, years: 3 },
      'matching offers his figure',
    );
    eq(Co.moment(p), null, 'and the moment is over');
    let n = open(false);
    Co.answerMoment(p, {}, 'bluff');
    eq([n.left, n.ease < 1], [3, true], 'a bluff called brings the price down and costs no patience');
    n = open(true);
    Co.answerMoment(p, {}, 'bluff');
    eq([n.left, n.ease > 1], [2, true], 'calling a real offer a bluff puts the price up and costs patience');
    n = open(false);
    ok(Co.answerMoment(p, {}, 'walk').walked && Co.blocked(p), 'walking away ends the talks for now');
    FM.S.day = 27;
    eq(
      [Co.patience(p).ease < 1, Co.moment(p)],
      [true, null],
      'back later, the lower price holds and it is not replayed',
    );
  } finally {
    FM.S = wasS;
    [Co.agentOf, Co.agentInfo, Co.wageNeeded] = was;
  }
}

// ---- a loose ball after a save or a blocked corner: a second shot from close in
{
  const man = (id) => ({ id, ln: id, fn: '', attrs: { finishing: 12, composure: 12, positioning: 12 } });
  const run = (first, chance = 1) => {
    const was = FM.Match.SCRAP.loose;
    FM.Match.SCRAP.loose = chance;
    try {
      const side = (idx) => ({
        idx,
        xi: [man('k' + idx), man('s' + idx)],
        slots: [{ t: 'GK' }, { t: 'ST' }, { t: 'ST' }],
        goals: 0,
        shots: 0,
        sot: 0,
        xg: 0,
        ps: {},
        rating: { k0: 6, s0: 6, b0: 6, k1: 6, s1: 6, b1: 6 },
      });
      const sides = [side(0), side(1)],
        out = { events: [], script: [] };
      sides.forEach((sd) => sd.xi.push(man('b' + sd.idx)));
      const fake = {
        sides,
        onPitch: (sd) => sd.xi.map((p, i) => ({ p, i })),
        o: {},
        factor: () => 1,
        looseBall: FM.Match.prototype.looseBall,
      };
      const ev = fake.looseBall({ side: 0, type: 'cross', min: "60'", m: 60, ...first }, 1, 10, { m: 60 }, out);
      return { ev, sd: sides[0], out };
    } finally {
      FM.Match.SCRAP.loose = was;
    }
  };
  const r = run({ outcome: 'saved' });
  eq([r.ev.scrap, r.ev.pid, r.sd.shots], ['rebound', 'b0', 1], 'a save can fall to a team-mate, not the man who shot');
  eq(r.sd.goals, r.ev.k === 'goal' ? 1 : 0, 'and it counts only if it goes in');
  eq(run({ outcome: 'blocked', sp: 'cor' }).ev.scrap, 'scramble', 'a blocked corner is a scramble');
  eq(run({ outcome: 'blocked' }).ev, null, 'a block in open play is not a loose ball');
  eq(run({ outcome: 'saved', type: 'penalty' }).ev, null, 'nor is a saved penalty');
  eq(run({ outcome: 'saved' }, 0).out.events.length, 0, 'most saves are held');
}

// ---- a computer club over its wage limit moves its dearest spare man on
{
  const T = FM.Transfers;
  const keep = { squad: W.squad, target: W.squadTarget, ratio: FM.Finance.wageRatio, ask: T.askPrice, S: FM.S };
  try {
    FM.S = { year: 2030 };
    const man = (id, pos, ca, wage) => ({ id, pos, ca, pa: ca, wage, born: FM.S.year - 27 });
    const sq = [man('gk', 'GK', 70, 900), man('gk2', 'GK', 50, 5000)];
    for (let i = 0; i < 5; i++) sq.push(man('d' + i, 'CB', 70 - i, 1000 + i * 100));
    W.squad = () => sq;
    W.squadTarget = () => 8;
    T.askPrice = () => 1e6;
    FM.Finance.wageRatio = () => 0.9;
    eq(T.stretched({}), true, 'past 85% of revenue a club is stretched');
    const out = T.trimWages({ id: 'c', rep: 50, nat: 'ENG' }, []);
    eq([out.id, out.listed], ['gk2', true], 'the dearest man outside the best eleven is listed');
    FM.Finance.wageRatio = () => 0.6;
    eq(T.stretched({}), false, 'and under it is not');
  } finally {
    Object.assign(W, { squad: keep.squad, squadTarget: keep.target });
    FM.Finance.wageRatio = keep.ratio;
    T.askPrice = keep.ask;
    FM.S = keep.S;
  }
}

// ---- the set-piece coach: nothing without one, and the goals are counted
{
  const St = FM.Staff;
  const none = St.IMPACT.setpiece(6, null);
  eq([none.att, none.def], [1, 1], 'an empty post changes nothing');
  const good = St.IMPACT.setpiece(16, { attrs: { setPieces: 18, defending: 13 } });
  eq(
    [good.att, good.def].map((x) => Math.round(x * 100)),
    [115, 94],
    'a good one helps at both ends',
  );
  const keep = FM.S;
  try {
    FM.S = { year: 2031, staff: { s1: { joined: 2031 } }, user: { clubId: 'a', staff: { setpiece: 's1' } } };
    const fx = { h: 'b', a: 'a' };
    St.noteSetPiece(fx, { type: 'setpiece', side: 1 });
    St.noteSetPiece(fx, { type: 'setpiece', side: 0 });
    St.noteSetPiece(fx, { type: 'cross', side: 1 });
    St.noteSetPiece({ h: 'x', a: 'y' }, { type: 'setpiece', side: 1 });
    eq(FM.S.user.spGoals.years[2031], { f: 1, a: 1 }, 'yours and theirs, set pieces only');
    FM.S.user.spGoals.years[2030] = { f: 4, a: 6 };
    ok(/1 scored, 1 conceded\. Last season: 4 scored, 6 conceded/.test(St.setPieceRecord()), 'against last season');
    FM.S.year = 2032;
    ok(/before this coach joined: 4 scored/.test(St.setPieceRecord()), 'and against the one before he came');
  } finally {
    FM.S = keep;
  }
}

// ---- the sports psychologist: nothing without one, and a bad run is worked on until it ends
{
  const St = FM.Staff;
  const none = St.IMPACT.psychologist(6, null);
  eq([none.nerves, none.clutch, none.lift], [0, 0, 0], 'an empty post changes nothing');
  const keep = { S: FM.S, squad: W.squad, short: W.short, add: FM.News.add, impact: St.impact };
  const news = [];
  try {
    const p = { id: 'p1', morale: 50, form: [5.8, 6, 6.1] };
    FM.S = { staff: { s1: { fn: 'A', ln: 'B' } }, user: { clubId: 'a', staff: { psychologist: 's1' } } };
    W.squad = () => [p];
    W.short = () => 'Cole';
    FM.News.add = (n) => news.push(n.title);
    St.impact = () => ({ lift: 4 });
    St.mindWeek();
    eq([p.morale, FM.S.user.slumps], [54, ['p1']], 'a player in a bad run is lifted');
    p.form = [6.5, 6.6, 6.7];
    St.mindWeek();
    eq([p.morale, news.length], [58, 0], 'and stays in his care until he is properly out of it');
    p.form = [7, 7.1, 7.2];
    St.mindWeek();
    eq([p.morale, news, FM.S.user.slumps], [58, ['Cole out of a bad patch'], []], 'then the feed says so');
  } finally {
    Object.assign(W, { squad: keep.squad, short: keep.short });
    FM.News.add = keep.add;
    St.impact = keep.impact;
    FM.S = keep.S;
  }
}

// ---- the board's three-year plan
{
  const B = FM.Board;
  const keep = { S: FM.S, add: FM.News.add, ratio: FM.Finance.wageRatio };
  const news = [];
  try {
    FM.S = { year: 2030, user: {} };
    FM.News.add = (n) => news.push(n.title);
    FM.Finance.wageRatio = () => 0.8;
    const club = { id: 'a', identity: 'selling', balance: -5, facilities: { academy: 5, training: 2, stadium: 3 } };
    const plan = B.plan(club);
    eq(
      [plan.aims.map((a) => a.k), plan.to],
      [['debt', 'wages'], 2032],
      'a debt comes first; a full academy is passed over',
    );
    eq(B.plan(club), plan, 'and the plan stands');
    eq([B.judgePlan(club), news.length], [0, 1], 'nothing is judged before the last season');
    FM.S.year = 2032;
    club.balance = 10;
    eq(B.judgePlan(club), 0, 'one met, one missed');
    FM.Finance.wageRatio = () => 0.5;
    eq(B.judgePlan(club), 16, 'both met');
    FM.S.year = 2033;
    eq(B.plan(club).from, 2033, 'then a new plan is drawn up');
  } finally {
    FM.S = keep.S;
    FM.News.add = keep.add;
    FM.Finance.wageRatio = keep.ratio;
  }
}

// ---- a corner routine answers how they defend
{
  const M = FM.Match;
  eq(
    [M.cornerEdge('near', 'man'), M.cornerEdge('centre', 'man'), M.cornerEdge('near', ''), M.cornerEdge('', 'man')],
    [1.07, 0.96, 1, 1],
    'the posts beat man-to-man; no routine, or a mixed defence, changes nothing',
  );
  const S = {
    rows: [
      [0, 0, 0, 0, 0.1, 0, 1],
      [0, 0, 0, 0, 0.3, 0, 1],
      [0, 0, 0, 0, 0.5, 0, 3],
    ],
  };
  eq([M.cornerRows(S, 1).rows.length, M.cornerRows(S, 1).mean, M.cornerRows(S, 0)], [2, 0.2, null], 'by delivery');
}

// ---- staff traits
{
  const St = FM.Staff;
  const keep = FM.S;
  try {
    const st = (id, role, extra) => ({ id, role, ability: 10, ...extra });
    const many = Array.from({ length: 400 }, (_, i) => st('s' + i, 'First-Team Coach'));
    const got = many.map(St.traitOf);
    const share = got.filter(Boolean).length / got.length;
    ok(share > 0.3 && share < 0.6, 'a little under half have a trait');
    ok(
      got.every((t) => !t || St.TRAITS[t].roles.includes('coach')),
      'and only one that fits the job',
    );
    eq([St.traitOf(st('x', 'Scout')), St.traitOf({ vacant: true })], [null, null], 'none for a scout or an empty post');
    FM.S = { year: 2031, day: 100, user: { staff: { coach: 'a' } }, staff: {} };
    const mine = st('a', 'First-Team Coach', { trait: 'youth', joined: 2031, joinedDay: 90 });
    FM.S.staff.a = mine;
    ok(/not worked with him/.test(St.traitLine(mine)), 'your new man is not yet known');
    FM.S.day = 130;
    ok(/^Youth developer/.test(St.traitLine(mine)), 'after some weeks he is');
    ok(/not yet known/.test(St.traitLine(st('b', 'First-Team Coach', { trait: 'youth' }))), 'a modest candidate');
    eq([St.has('youth'), St.has('disciplinarian'), St.cardsK()], [true, false, 1], 'who is on the staff');
    eq(St.traitLine(st('c', 'Scout')), '', 'a scout has no trait line');
    mine.trait = 'disciplinarian';
    eq(St.cardsK(), 0.85, 'a disciplinarian cuts the bookings');
  } finally {
    FM.S = keep;
  }
}

// ---- your club moves to a new ground
{
  const Se = FM.Season;
  const keep = { S: FM.S, club: W.userClub, add: FM.News.add, isUser: W.isUser };
  try {
    const c = {
      id: 'a',
      name: 'A',
      city: 'Town',
      balance: 1e9,
      boardConf: 70,
      facilities: {},
      stadium: { name: 'Old Road', cap: 20000, opened: 1900, hist: [[2030, 'Capacity', 20000]] },
    };
    FM.S = { year: 2031, records: { since: 2030 } };
    W.userClub = () => c;
    W.isUser = () => false;
    FM.News.add = () => {};
    eq([Se.moveCost(c), Se.moveWhy(c)], [42e6, ''], 'the price goes by the new seats');
    c.boardConf = 40;
    ok(/confidence/.test(Se.moveWhy(c)), 'the board must trust you');
    c.boardConf = 70;
    eq(Se.startMove('Nonsense'), false, 'only the names on offer');
    eq([Se.startMove('Park'), c.balance, c.building.k], [true, 958e6, 'move'], 'paid up front');
    ok(/under way/.test(Se.moveWhy(c)), 'one job at a time');
    c.building.weeks = 1;
    Se.facilities();
    eq(
      [c.stadium.name, c.stadium.was, c.stadium.cap, c.building],
      ['Town Park', 'Old Road', 28000, undefined],
      'the new ground opens',
    );
    ok(/already moved/.test(Se.moveWhy(c)), 'and it cannot be done twice');
  } finally {
    FM.S = keep.S;
    Object.assign(W, { userClub: keep.club, isUser: keep.isUser });
    FM.News.add = keep.add;
  }
}

// ---- the football world your career has made
{
  const H = FM.History;
  const keep = FM.S;
  try {
    const table = (...ids) => ids.map((id) => ({ id }));
    const season = (year, champion, order, lower, extra) => ({
      year,
      label: String(year),
      user: null,
      comps: {
        a: { name: 'Top', nat: 'X', champion, table: table(...order) },
        b: { name: 'Second', nat: 'X', champion: lower[0], table: table(...lower) },
        ...extra,
      },
    });
    const ids = ['c1', 'c2', 'c3', 'c4', 'c5'];
    FM.S = {
      comps: { a: { tier: 1 }, b: { tier: 2 } },
      archive: [
        { year: 2028, label: 'long before', comps: {} },
        { year: 2029, label: 'before', comps: {}, user: null, seeded: true },
        season(2030, 'c1', ids, ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']),
        season(2031, 'c1', ids, ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']),
        {
          ...season(2032, 'c1', ['c1', 'd6', 'c2', 'c3', 'c4'], ['d1', 'd2', 'd3', 'd4', 'd5', 'c5', 'd7'], {
            n: { name: 'New League', nat: 'X', champion: 'e1', table: table('e1') },
          }),
          intl: [{ winner: 'n1', name: 'World Cup' }],
        },
      ],
    };
    const w = H.world('X');
    eq([w.seasons, w.from, w.to], [3, '2030', '2032'], 'only the seasons played');
    eq(
      w.dynasties.map((x) => [x.id, x.n]),
      [
        ['c1', 3],
        ['d1', 3],
      ],
      'three in a row is a dynasty',
    );
    eq([w.risers[0].id, w.risers[0].from, w.risers[0].to], ['d6', 11, 2], 'up the pyramid');
    eq(w.fallers[0].id, 'c5', 'and down it');
    eq(
      w.changes.map((x) => x.text),
      ['Second went from 6 to 7 clubs', 'New League began'],
      'the leagues changed',
    );
    eq([w.nations[0].id, w.nations[0].n], ['n1', 1], 'and who won abroad');
    const played = FM.S.archive.filter((e) => e.year >= 2030);
    [
      { P: 70, Q: 75, R: 60 },
      { P: 78, Q: 74, R: 61 },
      { P: 72, Q: 68, R: 62 },
    ].forEach((v, i) => (played[i].strength = v));
    FM.S.comps.k = { type: 'continental' };
    played[2].cups = { k: { name: 'Super League' } };
    const g = H.world('X');
    eq(g.waves, [{ code: 'P', from: 70, peak: 78, label: '2031' }], 'a generation peaks');
    eq(g.faded, [{ code: 'Q', from: 75, to: 68 }], 'and another goes');
    ok(
      g.changes.some((x) => x.text === 'Super League was played for the first time'),
      'a new continental competition',
    );
    FM.S.archive = [];
    eq(H.world('X').seasons, 0, 'nothing before a season is finished');
  } finally {
    FM.S = keep;
  }
}

// ---- traits read age and club
{
  const Se = FM.Season;
  const keep = { S: FM.S, rand: ctx.Math.random, own: W.ownPlayer, age: W.age, level: W.levelFor };
  try {
    W.age = (p) => p.age;
    W.levelFor = () => 60;
    W.ownPlayer = () => false;
    FM.S = { year: 2040 };
    const club = { id: 'c', nat: 'X', rep: 50 };
    const man = (age, ...traits) => ({
      age,
      traits,
      ca: 70,
      nat: 'X',
      clubId: 'c',
      hid: { amb: 16, loy: 14, prof: 10 },
      career: { spells: [{ c: 'c', from: 2030 }] },
    });
    eq(
      [Se.restless(man(19, 'Ambitious'), club), Se.restless(man(34, 'Ambitious'), club)],
      [10, 0],
      'youth is restless',
    );
    ok(Se.benchK(man(19, 'Ambitious')) > 1 && Se.benchK(man(34, 'Loyal')) < 1, 'and takes the bench worse');
    ok(
      Se.traitWage(man(19, 'Ambitious'), club) > 1 && Se.traitWage(man(30, 'Homebody'), club) < 1,
      'demands differ by trait',
    );
    ctx.Math.random = () => 0;
    const old = man(31, 'Ambitious');
    Se.traitYear(old);
    eq(old.traits, [], 'ambition mellows');
    const settled = man(29, 'Journeyman');
    Se.traitYear(settled);
    eq(settled.traits, [], 'a journeyman settles');
    const young = man(20);
    Se.traitYear(young);
    eq(young.traits, ['Ambitious'], 'and a young man can grow hungry');
  } finally {
    ctx.Math.random = keep.rand;
    FM.S = keep.S;
    Object.assign(W, { ownPlayer: keep.own, age: keep.age, levelFor: keep.level });
  }
}

// ---- a choice is followed across the seasons
{
  const Pe = FM.People;
  const keep = { S: FM.S, add: FM.News.add, age: FM.W.age };
  try {
    const news = [];
    FM.News.add = (n) => news.push(n.title);
    FM.S = {
      year: 2030,
      user: { clubId: 'me' },
      comps: { l: { table: { me: { p: 38 } } } },
      clubs: { me: { name: 'Me', comp: 'l' }, you: { name: 'Town' } },
    };
    const p = {
      id: 1,
      fn: 'Al',
      ln: 'Bo',
      clubId: 'me',
      wantsOut: true,
      morale: 50,
      value: 1e6,
      career: { apps: 10 },
      season: { apps: 25 },
      hid: { amb: 15 },
      traits: [],
    };
    Pe.requestAnswer({}, 'play', p);
    eq([p.wantsOut, p.morale, p.chain.length], [false, 58, 1], 'football is promised');
    FM.S.year = 2031;
    Pe.threadYear(p);
    ok(/glad of it/.test(p.chain[1].text) && p.morale === 66, 'kept, and judged after a season');
    Pe.threadYear(p);
    eq(p.chain.length, 2, 'only once');
    FM.S.year = 2033;
    p.clubId = 'you';
    p.value = 18e6;
    Pe.threadYear(p);
    ok(/at Town, worth/.test(p.chain[2].text) && !p.thread, 'and the payoff years later');
    eq(news.length, 2, 'both are told');
    p.clubId = 'me';
    Pe.threadStart(p, 'loan');
    p.season.apps = 3;
    FM.S.year = 2034;
    Pe.threadYear(p);
    ok(/little/.test(p.chain.at(-1).text), 'a wasted loan');
  } finally {
    FM.S = keep.S;
    FM.News.add = keep.add;
    FM.W.age = keep.age;
  }
}

// ---- sales and title races feed a rivalry, and the club can say why
{
  const R = FM.Records;
  const keep = {
    S: FM.S,
    add: FM.News.add,
    squad: FM.W.squad,
    name: FM.W.name,
    leagues: FM.W.leagues,
    sort: FM.W.sortedTable,
  };
  try {
    FM.News.add = () => {};
    const mk = (name, nat) => ({ name, nat, sim: 'full' });
    FM.S = {
      year: 2030,
      user: { clubId: 'a' },
      clubs: { a: mk('Ayton', 'X'), b: mk('Beeby', 'X'), c: mk('Ceeley', 'Y') },
    };
    FM.S.records = { since: 2030, clubs: {}, h2h: {}, heat: {}, world: {} };
    FM.W.name = (p) => p.n;
    FM.W.squad = () => [
      { id: 1, ca: 60 },
      { id: 2, ca: 55 },
    ];
    const star = { id: 9, n: 'Star', ca: 70, cult: 12 };
    R.onStarSale(star, 'a', 'c');
    eq(R.heat('a', 'c'), 0, 'a sale abroad makes no rivalry');
    R.onStarSale(star, 'a', 'b');
    eq(R.heat('a', 'b'), R.SALE.heat + R.SALE.favourite, 'selling a favourite to a neighbour does');
    FM.W.leagues = () => [{ name: 'Top', table: {} }];
    FM.W.sortedTable = () => [
      { id: 'a', p: 30, pts: 70 },
      { id: 'b', p: 30, pts: 68 },
    ];
    R.titleHeat([['a', 'c', 1, 'Top', 't']], { t: { champion: 'c' } });
    eq(R.heat('a', 'c'), 0, 'a title taken in a play-off is no race between the two on top');
    R.titleHeat(R.titleRaces());
    const [r] = R.rivalries('a');
    eq([r.id, r.level], ['b', 'Rivals'], 'a close title on top of it makes them rivals');
    ok(r.why[0][1] === 'Ayton beat Beeby to the Top by 2 points', 'and the reason is kept');
    FM.W.sortedTable = () => [
      { id: 'a', p: 30, pts: 80 },
      { id: 'b', p: 30, pts: 68 },
    ];
    eq(R.titleRaces(), [], 'a title won by a distance does not');
  } finally {
    FM.S = keep.S;
    FM.News.add = keep.add;
    Object.assign(FM.W, { squad: keep.squad, name: keep.name, leagues: keep.leagues, sortedTable: keep.sort });
  }
}

// ---- the shortlist: filters, tags, notes and who you looked at last
{
  const Sc = FM.Scouting;
  const keep = { S: FM.S, view: Sc.view, level: Sc.level, club: FM.W.userClub, age: FM.W.age, own: FM.W.ownPlayer };
  try {
    FM.S = { year: 2030, user: {}, players: { a: { id: 'a' }, b: { id: 'b' }, mine: { id: 'mine', mine: true } } };
    Sc.level = () => 60;
    Sc.view = (p) => ({ ca: p.known, pa: p.pot, fee: p.fee });
    FM.W.userClub = () => ({ budget: 100, nat: 'X' });
    FM.W.age = (p) => p.age;
    FM.W.ownPlayer = (p) => !!p.mine;
    const p = { clubId: 'c', contract: 2030, age: 19, known: [58, 62], pot: [66, 70], fee: 90 };
    eq(
      ['ready', 'prospect', 'expiring', 'affordable'].map((k) => Sc.passes(p, k)),
      [true, true, true, true],
      'a young, ready, affordable man in his last year passes them all',
    );
    eq(
      ['ready', 'prospect', 'expiring', 'affordable'].map((k) =>
        Sc.passes({ clubId: 'c', contract: 2033, age: 30, known: null, pot: null, fee: 500 }, k),
      ),
      [false, false, false, false],
      'and an unscouted, dear one none',
    );
    Sc.setTag('a', 'Watch');
    Sc.setNote('a', 'good feet');
    eq(Sc.tag('a'), { t: 'Watch', n: 'good feet' }, 'a tag and a note are kept');
    Sc.setTag('a', 'Watch');
    Sc.setNote('a', '');
    ok(!('a' in FM.S.user.tags), 'and clearing both forgets him');
    ['a', 'b', 'mine', 'a'].forEach((id) => Sc.sawPlayer(id));
    eq(FM.S.user.viewed, ['a', 'b'], 'the last looked at comes first, once each, your own left out');
  } finally {
    FM.S = keep.S;
    Sc.view = keep.view;
    Sc.level = keep.level;
    Object.assign(FM.W, { userClub: keep.club, age: keep.age, ownPlayer: keep.own });
  }
}

// ---- a long passing move takes the right article
// ---- an older save is given the later traits once
{
  const keep = { S: FM.S, rand: ctx.Math.random };
  try {
    FM.S = { year: 2030 };
    ctx.Math.random = () => 0;
    const man = (traits, hid) => ({ born: 2010, traits, hid });
    eq(
      W.rollLateTraits(man([], { amb: 16, loy: 5, temp: 3, prof: 6 }), []),
      ['Ambitious', 'Troublemaker'],
      'hunger and temper',
    );
    eq(W.rollLateTraits(man([], { amb: 8, loy: 14, temp: 12, prof: 12 }), []), ['Homebody'], 'a man of his own town');
    eq(
      W.rollLateTraits(man([], { amb: 8, loy: 14, temp: 12, prof: 12 }), ['Homesick']),
      ['Homesick'],
      'but not one already homesick',
    );
  } finally {
    FM.S = keep.S;
    ctx.Math.random = keep.rand;
  }
}

// ---- what is going on with a target
{
  const Sc = FM.Scouting;
  const keep = { S: FM.S, weeks: FM.Injury.weeksLeft };
  try {
    FM.S = { year: 2030 };
    FM.Injury.weeksLeft = () => 1;
    eq(
      Sc.updates({ clubId: 'c', contract: 2030, inj: {}, form: [8, 8, 7, 8], listed: true }),
      ['Injured: 1 week out', 'In form: 7.75 over 4 games', 'Transfer listed', 'Contract ends this season'],
      'all that is going on',
    );
    eq(Sc.updates({ clubId: 'c', contract: 2033, form: [5, 5] }), [], 'two games are no form, and nothing else is new');
  } finally {
    FM.S = keep.S;
    FM.Injury.weeksLeft = keep.weeks;
  }
}

// ---- every button in the screens has something behind it
{
  const src = fs
    .readdirSync(path.join(ROOT, 'js'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'))
    .join('');
  const all = (re) => new Set([...src.matchAll(re)].map((m) => m[1]));
  const done = all(/\bacts\.([A-Za-z]\w*)\s*=[^=]/g);
  eq(
    [...all(/data-act="([A-Za-z]\w*)"/g)].filter((a) => !done.has(a)),
    [],
    'no data-act without an action',
  );
}

eq(
  [9, 11, 12, 18].map((k) => FM.Match.passMove(k)),
  ['a 9-pass move', 'an 11-pass move', 'a 12-pass move', 'an 18-pass move'],
  'a or an by how the number is said',
);

// ---- stoppage time follows the half
{
  const none = { goals: 0, red: 0, yellow: 0, injury: 0, sub: 0 };
  const st = FM.Match.stoppage;
  eq([st(1, none, 0.5), st(2, none, 0.5)], [1, 2], 'a quiet match adds little');
  eq(st(2, { goals: 4, red: 1, yellow: 4, injury: 1, sub: 8 }, 0.5), 9, 'goals, cards, injuries and changes add to it');
  eq(st(2, { ...none, goals: 40 }, 0.5), 10, 'and it stops at ten');
}

// ---- how a player came to his club
{
  const how = (p) => W.howJoined(p, 'me').k;
  const at = (...spells) => ({ career: { spells } });
  eq(how({ youth: 'me', ...at({ c: 'me', from: 2026 }) }), 'academy', 'an academy player');
  eq(how({ loan: { from: 'x' }, youth: 'me' }), 'loan', 'a loan comes first');
  eq(
    [
      how(at({ c: 'x' }, { c: 'me', from: 2027, fee: 5e6 })),
      how(at({ c: 'x' }, { c: 'me', from: 2027, fee: 0 })),
      how(at({ c: 'x' }, { c: 'me', from: 2027 })),
      how(at({ c: 'me', from: 2024 })),
    ],
    ['bought', 'free', 'moved', 'early'],
    'bought, free, unknown fee, or there from the start',
  );
}

// ---- what the season wrote down about the club
{
  const item = (title, type, clubId, year) => ({ title, type, clubId, year });
  const got = FM.Season.seasonNews(
    [
      item('Town turn the corner', 'headline', 'me', 2026),
      item('Club record: Town biggest win', 'club', 'me', 2026),
      item('Elsewhere', 'headline', 'other', 2026),
      item('Last year', 'headline', 'me', 2025),
    ],
    'me',
    2026,
  );
  eq(
    got,
    { records: ['Club record: Town biggest win'], headlines: ['Town turn the corner'] },
    'this season and this club only',
  );
}

// ---- league finishes as places in the whole pyramid
{
  const was = FM.S;
  try {
    const league = (nat, tier, n) => ({ type: 'league', nat, tier, clubs: Array(n).fill('x') });
    FM.S = { comps: { a: league('E', 1, 20), b: league('E', 2, 24), z: league('F', 1, 18) } };
    const path = W.pyramidPath([
      { cid: 'a', pos: 18 },
      { cid: 'b', pos: 1 },
    ]);
    eq(
      path.points.map((p) => p.place),
      [21, 18],
      'oldest first, the second tier counted under the first',
    );
    eq(path.lines, [{ tier: 2, at: 20.5 }], 'with a line where it begins');
  } finally {
    FM.S = was;
  }
}

// ---- stories that carry on over a run of results
{
  const St = FM.Stories;
  const was = { S: FM.S, add: FM.News.add };
  try {
    const seen = [];
    FM.News.add = (n) => seen.push(n);
    FM.S = { year: 2026, day: 1, user: {} };
    const club = { id: 'c', name: 'Town', boardConf: 50 };
    [...'LWLL'].forEach((x) => St.narrative(x, club));
    eq(
      seen.map((n) => n.title),
      ['Rough patch for Town'],
      'three defeats in four starts a story',
    );
    St.narrative('L', club);
    eq(seen.length, 3, 'it peaks with a headline and a question');
    FM.S.user.run.arc.said = 'backed';
    ['L', 'L', 'L'].forEach((x) => St.narrative(x, club));
    eq([FM.S.user.run.arc.stage, club.boardConf], [3, 47], 'then your job is the story');
    St.narrative('W', club);
    St.narrative('W', club);
    ok(FM.S.user.run.arc === null, 'two wins end it');
    ok(/stood by your players/.test(seen[seen.length - 1].body), 'and your answer is remembered');
    seen.length = 0;
    FM.S = { year: 2027, day: 1, user: FM.S.user };
    [...'WWDWW'].forEach((x) => St.narrative(x, club));
    eq(
      seen.map((n) => n.title),
      ['Town are flying'],
      'a winning run is a story too, and a new season starts clean',
    );
    St.narrative('L', club);
    eq([seen.length, FM.S.user.run.arc], [1, null], 'a short burst ends without a headline');
    seen.length = 0;
    FM.S = { year: 2028, day: 1, user: FM.S.user };
    [...'WWDWWWW'].forEach((x) => St.narrative(x, club));
    St.narrative('L', club);
    ok(/run is over/.test(seen[seen.length - 1].title), 'a long unbeaten run gets its ending');
  } finally {
    FM.S = was.S;
    FM.News.add = was.add;
  }
}

// ---- the development graph's points
{
  const was = FM.S;
  try {
    FM.S = { year: 2026, day: 4 };
    const p = { ca: 60.04 };
    FM.Season.logGrowth(p);
    FM.S.day = 20;
    FM.Season.logGrowth(p);
    FM.S.day = 36;
    p.ca = 61;
    FM.Season.logGrowth(p);
    FM.S = { year: 2027, day: 0 };
    FM.Season.logGrowth(p);
    eq(
      p.devLog,
      [
        [2026, 4, 60],
        [2026, 36, 61],
        [2027, 0, 61],
      ],
      'a point a month, and one as a new season starts',
    );
  } finally {
    FM.S = was;
  }
}

// ---- changing the terms of a loan offer
{
  const T = FM.Transfers;
  const was = { S: FM.S, own: FM.W.ownPlayer, open: FM.Season.windowOpen, done: T.completeBid };
  try {
    FM.S = { players: { p: { id: 'p', wage: 1000, value: 1e6 } }, clubs: { b: { id: 'b', name: 'B', budget: 1e6 } } };
    FM.W.ownPlayer = () => true;
    FM.Season.windowOpen = () => true;
    T.completeBid = (n) => ((n.data.status = 'accepted'), 'Done.');
    const offer = () => ({ data: { pid: 'p', from: 'b', status: 'open', loan: { share: 0.6, starts: true, buy: 0 } } });
    let n = offer();
    ok(T.negotiateLoan(n, { share: 0.7, fee: 1e4 }).done, 'a modest ask is agreed');
    eq([n.data.loan.share, n.data.loan.fee], [0.7, 1e4], 'at the terms asked');
    n = offer();
    T.negotiateLoan(n, { share: 1, fee: 3e4 });
    ok(n.data.status === 'open' && n.data.loan.final, 'a big ask gets a final offer');
    ok(n.data.loan.share > 0.6 && n.data.loan.share < 1, 'part of the way on wages');
    T.negotiateLoan(n, { share: 1, fee: 5e4 });
    eq(n.data.status, 'withdrawn', 'pushing past the final offer ends it');
    n = offer();
    T.negotiateLoan(n, { share: 1, fee: 5e5 });
    eq([n.data.status, n.data.angry], ['open', 1], 'far too much is refused first');
    T.negotiateLoan(n, { share: 1, fee: 5e5 });
    eq(n.data.status, 'withdrawn', 'and then they pull out');
  } finally {
    FM.S = was.S;
    FM.W.ownPlayer = was.own;
    FM.Season.windowOpen = was.open;
    T.completeBid = was.done;
  }
}

// ---- the roll of a competition: titles by club and the longest run
{
  const year = (y, w) => ({ year: y, label: String(y), comps: { L: { champion: w } } });
  const roll = FM.History.roll({
    id: 'L',
    kind: 'league',
    years: [year(2030, 'b'), year(2029, 'a'), year(2028, 'b'), year(2027, 'b'), year(2026, 'a')],
  });
  eq(
    roll.titles.map((t) => [t.id, t.n]),
    [
      ['b', 3],
      ['a', 2],
    ],
    'titles are counted, most first',
  );
  eq([roll.run.id, roll.run.n, roll.run.from, roll.run.to], ['b', 2, '2027', '2028'], 'the longest run in a row');
}

// ---- out of work: the buttons that only look, move about or find a job must not be blocked, and club business must be
{
  const src = fs.readFileSync(path.join(ROOT, 'js/ui-core.js'), 'utf8');
  const ok = new RegExp(src.match(/const OUT_OF_WORK_OK =\s*\/(.*)\/;/)[1]);
  eq(
    'jobApply takeJob ctab ptab natManager primer tipOk tutReplay tutNext errLogClear arcView histComp find'
      .split(' ')
      .filter((a) => !ok.test(a)),
    [],
    'looking around and applying for jobs work out of work',
  );
  eq(
    'offer scoutPlayer resign'.split(' ').filter((a) => ok.test(a)),
    [],
    'club business stays blocked out of work',
  );
}

// ---- half-time: something to fix is asked as a yes-or-no question
{
  const keep = { read: FM.Matchday.halfRead, get: FM.Staff.get, impact: FM.Staff.impact };
  let fixed = 0;
  FM.Staff.get = () => ({ fn: 'Sam', ln: 'Reid', role: 'Assistant' });
  FM.Staff.impact = () => ({ fam: 1 });
  FM.Matchday.halfRead = () => ({
    lines: [['hole', 'They are opening the block.']],
    fix: { label: 'Step up to a mid block', text: 'Get tighter.', apply: () => String(++fixed) },
  });
  const side = (idx) => ({ idx, user: !idx, goals: 0, xg: 0.5, mods: { att: 1, mid: 1, def: 1 } });
  try {
    const pr = FM.Prompts.halftime({ sides: [side(0), side(1)] });
    eq(pr.options[0].label, 'Yes, step up to a mid block', 'the fix is the first answer');
    ok(/Shall we step up/.test(pr.quote.text), 'the assistant asks it');
    pr.options[0].apply();
    eq(fixed, 1, 'yes makes the change');
    eq(
      pr.options.filter((o) => o.hidden).map((o) => o.label),
      ['Tactical tweaks'],
      'the same change is not offered twice',
    );
  } finally {
    FM.Matchday.halfRead = keep.read;
    FM.Staff.get = keep.get;
    FM.Staff.impact = keep.impact;
  }
}

// ---- squad rows: the quota marks follow the league's rules
{
  const keep = { rules: FM.Reg.rulesFor, real: FM.Reg.real, foreign: FM.Reg.isForeign, home: FM.Reg.homegrown };
  const reqs = FM.Reg.requirements;
  try {
    FM.Reg.real = () => true;
    FM.Reg.requirements = () => [];
    FM.Reg.isForeign = (p) => p.id === 'a';
    FM.Reg.homegrown = (p) => p.id === 'b';
    const labels = (rule, id) => {
      FM.Reg.rulesFor = () => rule;
      return FM.Reg.marks({ id: 'c1', nat: 'ENG' })({ id }).map((m) => m[0]);
    };
    eq(labels({ foreign: 3 }, 'a'), ['Foreign'], 'a foreign limit marks the foreign player');
    eq(labels({ foreign: 3 }, 'b'), [], 'no homegrown rule, no homegrown mark');
    eq(labels({ squad: 25, hg: 8 }, 'b'), ['HG'], 'a squad list marks the homegrown player');
    eq(labels({ squad: 25, hg: 8 }, 'a'), [], 'no foreign limit, no foreign mark');
  } finally {
    FM.Reg.rulesFor = keep.rules;
    FM.Reg.real = keep.real;
    FM.Reg.isForeign = keep.foreign;
    FM.Reg.homegrown = keep.home;
    FM.Reg.requirements = reqs;
  }
}

// ---- the development note names what helps and what holds back
{
  const Sea = FM.Season;
  const keys = ['growthCurve', 'gamesPlayed', 'challengeK', 'devCap', 'mentorOf'];
  const keep = Object.fromEntries(keys.map((k) => [k, Sea[k]]));
  const was = { S: FM.S, age: FM.W.age, trait: FM.W.hasTrait, squad: FM.W.squad, devK: FM.Training.devK };
  try {
    FM.S = { clubs: { c1: { id: 'c1' } } };
    Object.assign(FM.W, { age: () => 20, hasTrait: () => false, squad: () => [] });
    FM.Training.devK = () => 1;
    Object.assign(Sea, {
      growthCurve: () => 1,
      gamesPlayed: () => 10,
      challengeK: () => 1,
      devCap: () => 90,
      mentorOf: () => null,
    });
    const p = { clubId: 'c1', ca: 60, pa: 80, season: { apps: 1 }, hid: { prof: 17 } };
    const r = Sea.growthReasons(p);
    eq(r.bad, ['Rarely plays: more starts or a loan would help'], 'few games are named');
    eq(r.good, ['Trains like a model professional'], 'so is a good attitude');
    eq(r.title, 'Developing steadily', 'one each way');
    const share = (mins) => Sea.playShare({ clubId: 'c1', season: { apps: 8, mins } });
    eq([share(810), share(90), share(2000)], [0.9, 0.1, 1], 'playing time is a share of the minutes on offer');
    eq(Sea.playShare({ season: { mins: 900 } }), 0, 'none without a club');
    eq(
      Sea.growthReasons({ ...p, season: { apps: 8, mins: 810 } }).good[0],
      'Playing regularly',
      'a regular is told so',
    );
    const kid = Sea.growthReasons({ ...p, team: 'u18', season: { apps: 0, yapps: 8 } });
    eq(kid.bad, [], 'a youth-side player is not told he rarely plays');
    ok(kid.good.includes('Getting games in the youth side'), 'his youth games are named');
    Sea.growthCurve = () => -1;
    eq(Sea.growthReasons(p), null, 'no note past the growing years');
  } finally {
    Object.assign(Sea, keep);
    Object.assign(FM.W, { age: was.age, hasTrait: was.trait, squad: was.squad });
    FM.Training.devK = was.devK;
    FM.S = was.S;
  }
}

// ---- a position learned by playing there is recorded once
{
  const was = { S: FM.S, fit: FM.W.fitAt, user: FM.W.isUser, rate: FM.Season.learnRate };
  try {
    FM.S = { year: 2030 };
    FM.W.isUser = () => false;
    FM.Season.learnRate = () => 1;
    const p = { id: 'p', pos: 'ST' };
    FM.W.fitAt = (q) => (q.alt && q.alt.AM) || 0.845;
    const m = { sides: [{ club: {}, xi: [p], slots: [{ t: 'AM' }], sentOff: {} }] };
    FM.Season.learnPositions(m);
    FM.Season.learnPositions(m);
    eq(p.posLog, [{ y: 2030, learned: 'AM' }], 'one entry, the season he got there');
  } finally {
    FM.S = was.S;
    Object.assign(FM.W, { fitAt: was.fit, isUser: was.user });
    FM.Season.learnRate = was.rate;
  }
}

// ---- a loan carries an option to buy only when the borrower could pay it
{
  const was = { age: FM.W.age, budgetFor: FM.Finance.budgetFor, random: ctx.Math.random };
  try {
    FM.W.age = (p) => p.age;
    FM.Finance.budgetFor = () => 2e6;
    ctx.Math.random = () => 0;
    const p = { age: 24, value: 1e6 };
    ok(FM.Transfers.optionToBuy(p, { budget: 0 }) > 0, "next season's budget counts, with nothing left of this one");
    eq(FM.Transfers.optionToBuy({ ...p, value: 5e6 }, { budget: 0 }), 0, 'no option beyond what it could pay');
    ok(FM.Transfers.optionToBuy({ ...p, value: 5e6 }, { budget: 9e6 }) > 0, 'money in hand counts too');
    eq(FM.Transfers.optionToBuy({ ...p, age: 19 }, { budget: 9e6 }), 0, 'no option on a teenager');
  } finally {
    FM.W.age = was.age;
    FM.Finance.budgetFor = was.budgetFor;
    ctx.Math.random = was.random;
  }
}

// ---- a decision left behind by a sacking or a move is closed, never acted on
{
  const was = { S: FM.S };
  try {
    const item = () => ({
      kind: 'loan',
      clubId: 'old',
      pid: 'p',
      def: 0,
      choices: [{ k: 'recall', label: 'Recall him' }],
    });
    for (const [clubId, what] of [
      [null, 'out of work'],
      ['new', 'at another club'],
    ]) {
      FM.S = { user: { clubId }, clubs: { new: { id: 'new' } }, players: {} };
      const n = item();
      FM.Market.resolve(n, 0);
      eq([n.resolved, n.reply], ['—', 'You left the club before answering.'], `closed when ${what}`);
    }
  } finally {
    FM.S = was.S;
  }
}

// ---- a keeper is offered on loan only where he would be first choice (a backup keeper never plays)
{
  const was = {
    S: FM.S,
    W: {
      userClub: FM.W.userClub,
      isUserSide: FM.W.isUserSide,
      levelFor: FM.W.levelFor,
      age: FM.W.age,
      squad: FM.W.squad,
    },
    reg: FM.Transfers.canRegister,
  };
  try {
    const host = (id) => ({ id, sim: 'light', rep: 40, nat: 'ENG' });
    const squads = { taken: [{ pos: 'GK', ca: 60 }], free: [{ pos: 'GK', ca: 40 }] };
    FM.S = { clubs: { taken: host('taken'), free: host('free') }, players: { k: { pos: 'GK', ca: 50, nat: 'ENG' } } };
    Object.assign(FM.W, {
      userClub: () => ({ rep: 60 }),
      isUserSide: () => false,
      levelFor: () => 50,
      age: () => 18,
      squad: (id) => squads[id],
    });
    FM.Transfers.canRegister = () => true;
    eq(
      FM.Transfers.loanOutOffers('k').map((o) => o.club),
      ['free'],
      'not where a better keeper is',
    );
  } finally {
    FM.S = was.S;
    Object.assign(FM.W, was.W);
    FM.Transfers.canRegister = was.reg;
  }
}

// Tactics travel: new managers sometimes take up the champion's formation; without a champion nothing changes
{
  const was = { S: FM.S, userClub: FM.W.userClub, isUser: FM.W.isUser, add: FM.News.add };
  try {
    const news = [];
    FM.S = { user: { tactic: { formation: '5-4-1' } } };
    Object.assign(FM.W, { userClub: () => ({ id: 'me', nat: 'ENG' }), isUser: (id) => id === 'me' });
    FM.News.add = (x) => news.push(x.title);
    const share = () => {
      let hits = 0;
      for (let i = 0; i < 4000; i++) hits += FM.W.aiTactic({ rep: 60, nat: 'ENG' }).formation === '5-4-1';
      return hits / 4000;
    };
    ok(share() < 0.15, 'with no champion yet, 5-4-1 stays rare');
    FM.Season.noteTrend('ENG', { id: 'me', name: 'Us' });
    eq(FM.S.trend.ENG, { f: '5-4-1', c: 'me' }, 'your title makes your shape the one studied');
    const after = share();
    ok(after > 0.25 && after < 0.42, `some new managers copy it, most do not (${after})`);
    FM.Season.noteTrend('ENG', { id: 'me', name: 'Us' });
    eq(news.length, 1, 'the news tells it once, not again while the shape stays');
    FM.Season.noteTrend('ESP', { id: 'x', name: 'Them', tactic: { formation: '3-5-2' } });
    eq([FM.S.trend.ESP.f, news.length], ['3-5-2', 1], 'abroad it is noted without news');
  } finally {
    FM.S = was.S;
    Object.assign(FM.W, { userClub: was.userClub, isUser: was.isUser });
    FM.News.add = was.add;
  }
}

// ---- founding your own club: who can make way, what the money buys, what the form refuses ----
{
  const F = FM.Found;
  const out = F.replaceable('D1');
  ok(out.length > 10 && out[0][6] <= out[out.length - 1][6], 'the weakest club is offered first');
  const parents = new Set(D.allClubRows().map((r) => r[9]));
  ok(
    out.every((r) => !r[9] && !parents.has(r[1])),
    'no B team and no club with one makes way',
  );
  const [small, mid, backed] = ['small', 'mid', 'backed'].map((s) => F.repFor('D1', s, out[0][1]));
  ok(small < mid && mid < backed, 'more money, higher standing');
  const good = { league: 'D1', replace: out[0][1], name: 'Harbour Athletic', short: 'har', city: 'Northport' };
  eq(F.check(good).errors.length, 0, 'a filled form passes');
  eq(F.check(good).spec.short, 'HAR', 'the short name is put in capitals');
  eq(F.check({ ...good, name: '<b>"x"</b>  Town' }).spec.name, 'bx/b Town', 'markup characters are taken out');
  eq(
    F.check({ ...good, name: out[1][0].toUpperCase(), short: 'A1', city: ' ', replace: 'NOPE' }).errors.map(
      (e) => e[0],
    ),
    ['name', 'short', 'city', 'replace'],
    'a taken name, a bad short name, no city and no club are each refused',
  );
  eq(F.check({ ...good, nick: 'Canaries' }).spec.nick, 'Canaries', "the manager's nickname is kept as typed");
}

// ---- a goal tally going past a mark is told once, however many he scored that day ----
{
  const St = FM.Stories;
  eq(St.crossed(49, 50, [50, 100]), 50, 'the fiftieth goal');
  eq(St.crossed(98, 101, [50, 100]), 100, 'past a mark with a hat-trick');
  eq(St.crossed(50, 51, [50, 100]), 0, 'not told again');
}

// ---- what followed a call from the touchline ----
{
  const Md = FM.Matchday;
  const shot = (k, side, xg, pid) => ({ k, side, xg, pid });
  const m = { minute: 30, events: [shot('chance', 1, 0.6), shot('goal', 1, 0.4)] };
  Md.call(m, 'High Press');
  Md.call(m, 'Sub', 'p1');
  eq(m.calls.length, 1, 'calls in one minute are one');
  m.events.push(shot('goal', 0, 0.5, 'p1'), shot('chance', 0, 0.3));
  m.minute = 90;
  const [c] = Md.calls(m, 0);
  eq(
    [c.before.goals, c.after.goals],
    [
      [0, 1],
      [1, 0],
    ],
    'goals are split at the call',
  );
  eq([c.verdict, c.left, c.did[0].goals], ['better', 60, 1], 'and read as better, with what the substitute did');
  m.minute = 35;
  eq(Md.calls(m, 0)[0].verdict, null, 'too late to tell');
  // at a whistle the clock reads 0: the last minute played counts
  const w = { minute: 0, timeline: [{ m: 45 }, { ev: 'HT' }], idx: 2, events: [] };
  Md.call(w, 'Praise them');
  w.timeline.push({ m: 90 }, { ev: 'FT' });
  w.idx = 4;
  eq([w.calls[0].min, Md.calls(w, 0)[0].left], [45, 45], 'half-time is 45 and full time is 90');
}

console.log(
  fails.length ? `FAIL (${fails.length} of ${n})\n - ${fails.join('\n - ')}` : `Unit tests: ${n} checks passed.`,
);
// (the exit code is set, not forced: ending the process with a socket still closing crashes Node on Windows)
process.exitCode = fails.length ? 1 : 0;
