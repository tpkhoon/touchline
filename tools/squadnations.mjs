// Checks that a generated club's squad belongs to the league's nation: a league mix always has weight for its own nation (a mix of
// zeros once gave Japan's regional leagues Swedish squads), and in every league below the top flight, and at nearly every club, most
// players have the league's nationality or a name from its pool; no foreign nationality dominates a squad.
//   node tools/squadnations.mjs [--seed 7]
import { parseArgs, loadSim, cachedWorld } from './harness.mjs';

const args = parseArgs();
const { FM } = loadSim(+(args.seed || 7), { getItem: () => null, setItem() {}, removeItem() {} });
const { W, D } = FM;
cachedWorld(FM, { seed: +(args.seed || 7), world: args.world }); // (the prepared world: made once, then opened in seconds)
const S = FM.S;
const fails = [];

for (const l of D.LEAGUES) {
  const m = D.NAT_MIX[l.id];
  if (m && !(m[l.nat] > 0)) fails.push(`${l.id}: the mix has no weight for ${l.nat}`);
}

const leagues = {};
for (const c of Object.values(S.clubs)) {
  if (!c.comp || c.sim === 'nation' || c.parent || c.policy) continue;
  const comp = S.comps[c.comp];
  if (!comp || (comp.nats && comp.nats.length) || comp.nat !== c.nat) continue; // (a cross-nation league keeps its own mix)
  const sq = W.squad(c.id).filter((p) => !p.youth);
  if (sq.length < 8) continue;
  const lns = new Set(D.NATIONS[c.nat].ln),
    fns = new Set(D.NATIONS[c.nat].fn);
  const mine = sq.filter((p) => p.nat === c.nat || (lns.has(p.ln) && (!p.fn || fns.has(p.fn))));
  const byNat = {};
  for (const p of sq) if (p.nat !== c.nat) byNat[p.nat] = (byNat[p.nat] || 0) + 1;
  const [topNat, top] = Object.entries(byNat).sort((a, b) => b[1] - a[1])[0] || [null, 0];
  if (top / sq.length > 0.4) fails.push(`${c.name} (${c.nat}): ${top} of ${sq.length} are ${topNat}`);
  if (comp.tier >= 3 && mine.length / sq.length < 0.4)
    fails.push(
      `${c.name} (${c.nat}, tier ${comp.tier}): only ${mine.length} of ${sq.length} have a ${c.nat} nationality or name`,
    );
  const L = (leagues[c.comp] = leagues[c.comp] || { tier: comp.tier, n: 0, mine: 0 });
  L.n += sq.length;
  L.mine += mine.length;
}
for (const [id, L] of Object.entries(leagues)) {
  const need = L.tier >= 3 ? 0.7 : L.tier === 2 ? 0.6 : 0;
  if (L.n && L.mine / L.n < need)
    fails.push(
      `${id}: ${Math.round((100 * L.mine) / L.n)}% of its players are of the nation (at least ${need * 100}%)`,
    );
}

// a player with a family heritage has the passport or origin that goes with his name (a Saudi first name on a Swedish flag has a Saudi origin)
{
  const odd = Object.values(S.players).filter(
    (p) => p.heritage && !p.nat2 && !p.origins && !(p.cit && p.cit.length > 1),
  );
  const tot = Object.values(S.players).filter((p) => p.heritage).length;
  if (tot && odd.length / tot > 0.15)
    fails.push(`${odd.length} of ${tot} players of a heritage have no origin or second nation`);
}
// managers: mostly of the club's own nation (a small share of foreigners, fewer in the lower divisions)
{
  let n = 0,
    foreign = 0,
    lowN = 0,
    lowForeign = 0;
  for (const c of Object.values(S.clubs)) {
    const m = c.manager && S.staff[c.manager];
    if (!m || c.parent || c.sim === 'nation') continue;
    const tier = (S.comps[c.comp] || {}).tier || 1;
    n++;
    if (m.nat !== c.nat) foreign++;
    if (tier >= 3) {
      lowN++;
      if (m.nat !== c.nat) lowForeign++;
    }
  }
  if (foreign / n > 0.25) fails.push(`${Math.round((100 * foreign) / n)}% of managers are foreign (at most 25%)`);
  if (lowN && lowForeign / lowN > 0.15)
    fails.push(
      `${Math.round((100 * lowForeign) / lowN)}% of the managers below the second tier are foreign (at most 15%)`,
    );
}
// a ground opens on or after its club's founding; an old ground dated before it is put right
{
  let early = 0;
  for (const c of Object.values(S.clubs))
    if (c.stadium && c.founded && c.sim !== 'minimal' && FM.Records.stadium(c).opened < c.founded) early++;
  if (early) fails.push(`${early} grounds opened before their club was founded`);
  const old = Object.values(S.clubs).find((c) => c.stadium && c.founded && c.founded > 1900);
  if (old) {
    old.stadium.opened = old.founded - 40;
    if (FM.Records.stadium(old).opened < old.founded) fails.push('a ground dated before its club is not put right');
  }
}
// the board asks for a derby result only where the rival is in the club's league or a cup it plays
{
  const asked = Object.values(S.clubs).filter((c) => {
    const r = c.rival && S.clubs[c.rival];
    return r && r.comp !== c.comp && (c.identity === 'giant' || c.identity === 'historic');
  });
  const rolled = asked.slice(0, 40).filter((c) => {
    try {
      return FM.Board.otherDemands(c).some((d) => d.id === 'derby');
    } catch (e) {
      return false;
    }
  });
  if (rolled.length) fails.push(`${rolled.length} clubs are asked to win a derby against a club of another division`);
}
// a ground follows its division: no ground of a lower division is larger than that division's ceiling (a proud club's a quarter more)
{
  let big = 0,
    ex = '';
  for (const c of Object.values(S.clubs)) {
    const t = c.comp && S.comps[c.comp] && S.comps[c.comp].tier;
    if (!t || t < 2 || c.parent || c.sim === 'nation' || c.policy) continue;
    const cap = c.stadium.cap0 || c.stadium.cap,
      ceil = Math.round((W.GROUND_CEIL[Math.min(t, 5)] * 1.25) / 500) * 500;
    if (cap > ceil && D.CLUB_INFO) (big++, (ex ||= `${c.name} (${cap}, tier ${t})`));
  }
  if (big) fails.push(`${big} grounds of the lower divisions are over their division's ceiling, such as ${ex}`);
}
// a club whose city is one of its nation's regions sits in that region (a club of Nagano put on the map in Okayama came from a place
// taken from another club's)
{
  const off = [];
  for (const l of D.LEAGUES) {
    const cents = D.REGION_CENTRES[l.nat],
      rows = D[l.clubs];
    if (!cents || !rows) continue;
    const names = new Set(cents.map((c) => c.n));
    for (const r of rows)
      if (names.has(r[2]) && D.clubRegion({ id: 'c_' + r[1], nat: l.nat }) !== r[2]) off.push(`${r[0]} (${r[2]})`);
  }
  if (off.length)
    fails.push(`${off.length} clubs sit in another region than their city: ${off.slice(0, 4).join(', ')}`);
}
// a club's coordinates are in its own part of the world: in a league of one nation no club is more than 1,100 km from the league's middle
// (a nation of islands, or the far north or south, may be further: Madeira, the Azores, the Canaries, Cape Town, northern Chile), except
// in the nations big enough to stand more than that apart (a Spanish club once stood in South Africa and a Korean one in China, and a
// league's longest trip was 9,500 km)
{
  const km = (a, b) => {
      const r = Math.PI / 180,
        x =
          Math.sin(((b[0] - a[0]) * r) / 2) ** 2 +
          Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
      return 12742 * Math.asin(Math.sqrt(x));
    },
    med = (v) => v.slice().sort((x, y) => x - y)[v.length >> 1],
    BIG = new Set(['USA', 'CAN', 'BRA', 'CHN', 'IDN', 'IND', 'RUS', 'AUS', 'ARG', 'KAZ', 'MEX']),
    ISLANDS = new Set([
      'POR',
      'ESP',
      'NOR',
      'RSA',
      'CHI',
      'COD',
      'PER',
      'FRA',
      'ITA',
      'JPN',
      'NZL',
      'ECU',
      'COL',
      'VEN',
    ]),
    far = [];
  for (const l of D.LEAGUES) {
    const rows = D[l.clubs];
    if (!rows || l.nats || BIG.has(l.nat)) continue;
    const pts = rows.map((r) => [r, D.GEO[r[1]]]).filter(([, g]) => g);
    if (pts.length < 4) continue;
    const mid = [med(pts.map(([, g]) => g[0])), med(pts.map(([, g]) => g[1]))];
    for (const [r, g] of pts) if (km(mid, g) > (ISLANDS.has(l.nat) ? 2500 : 1100)) far.push(`${r[0]} (${l.id})`);
  }
  if (far.length) fails.push(`${far.length} clubs stand far from their league: ${far.slice(0, 4).join(', ')}`);
}
// club text written for Europe is put in terms of the club's own continent
if (FM.Cups.regional('dreaming of European nights', 'JPN') !== 'dreaming of Asian nights')
  fails.push('regional text: a Japanese club dreams of European nights');
if (FM.Cups.regional('dreaming of European nights', 'ENG') !== 'dreaming of European nights')
  fails.push('regional text: an English club lost its European nights');

if (fails.length) {
  console.log(`FAIL (${fails.length})`);
  fails.slice(0, 60).forEach((f) => console.log('  ' + f));
  process.exit(1);
}
console.log(`ok: ${Object.keys(leagues).length} leagues checked`);
