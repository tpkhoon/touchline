// Builds the measured reference table of the real-stats converter (js/refstats.js) from the Wyscout public soccer-event dataset
// (Pappalardo and Massucco, 2019, CC BY 4.0, https://doi.org/10.6084/m9.figshare.c.4415000): the five league seasons of 2017/18,
// 1,826 matches. Per 90 minutes, the average and spread of each count for each position group.
//
//   node --max-old-space-size=4096 tools/refstats-wyscout.mjs --data <folder with events_*.json> [--write]
//
// The events file has no line-ups, positions or minutes, so they are worked out:
//   position  from where a player acts: his average depth (x, from his own goal) and how far from the middle of the pitch (y); a
//             keeper is whoever makes save attempts or leaves his line. Depth under 38 is a defender (a full-back if wide), 38 to
//             47 a defensive midfielder (a full-back if wide), 47 to 55 a central midfielder (a winger if wide), 55 to 62 an
//             attacking midfielder (a winger if wide), over 62 a striker (a winger if wide).
//   minutes   the span between a player's first and last action in each half, a minute added at each end, then every side's
//             players scaled so that a match adds up to 990 minutes (eleven men for ninety).
// What the counts are, in Wyscout's words:
//   tkl  ground defending duels won        clr  clearances
//   drb  take-ons won                      aer  air duels won                         sav  save attempts that kept it out
//   xg   the game's own shot model (data/shot-table.json) on each shot               xa   the xg of the shot a key pass set up
// Wyscout has no pressures, and tags some five times as many interceptions as others count, so the table has neither and the
// converter keeps its estimates for them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geom, prob } from './wyscout-shots.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/shot-table.json'), 'utf8'));
const PERIOD = { '1H': 0, '2H': 1, E1: 2, E2: 3, P: 4 };

const LEAGUES = ['England', 'France', 'Germany', 'Italy', 'Spain'];
const SUMS = ['gls', 'ast', 'xg', 'xa', 'sh', 'pas', 'att', 'kp', 'prg', 'tkl', 'clr', 'drb', 'aer', 'sav', 'con'];
const toGoal = ([x, y]) => Math.hypot(105 - x, 34 - y);
const progressive = (from, to) => {
  const d = toGoal(from) - toGoal(to);
  if (from[0] < 52.5 && to[0] < 52.5) return d >= 30;
  if (from[0] < 52.5 && to[0] >= 52.5) return d >= 15;
  return d >= 10;
};
const has = (e, id) => e.tags.some((t) => t.id === id);
const groupOf = (depth, width) => {
  const wide = width > 28;
  if (depth < 38) return wide ? 'FB' : 'CB';
  if (depth < 47) return wide ? 'FB' : 'DM';
  if (depth < 55) return wide ? 'W' : 'CM';
  if (depth < 62) return wide ? 'W' : 'AM';
  return wide ? 'W' : 'ST';
};

export function wyscoutGroups(dir, min = 450) {
  const out = {};
  let matches = 0;
  for (const lg of LEAGUES) {
    const ev = JSON.parse(fs.readFileSync(path.join(dir, `events_${lg}.json`), 'utf8'));
    const players = {}; // id → { depth, width, n, gk, minutes, ...sums }
    const spans = {}; // matchId|teamId|playerId|period → [first, last]
    ev.sort(
      (a, b) => a.matchId - b.matchId || PERIOD[a.matchPeriod] - PERIOD[b.matchPeriod] || a.eventSec - b.eventSec,
    );
    const lastPass = {}; // matchId|teamId → the side's last pass or free kick
    for (const e of ev) {
      const id = `${lg}${e.playerId}`;
      if (!e.playerId) continue;
      const p = (players[id] = players[id] || {
        n: 0,
        depth: 0,
        width: 0,
        gk: 0,
        minutes: 0,
        ...Object.fromEntries(SUMS.map((s) => [s, 0])),
      });
      const k = `${e.matchId}|${e.teamId}|${id}|${e.matchPeriod}`;
      const s = spans[k];
      if (!s) spans[k] = [e.eventSec, e.eventSec];
      else {
        if (e.eventSec < s[0]) s[0] = e.eventSec;
        if (e.eventSec > s[1]) s[1] = e.eventSec;
      }
      if (e.eventId === 9 || e.eventId === 4) p.gk++;
      if (e.positions && e.positions[0] && e.eventId !== 3) {
        p.depth += e.positions[0].x;
        p.width += Math.abs(e.positions[0].y - 50);
        p.n++;
      }
      const shot = e.eventId === 10 || (e.eventId === 3 && (e.subEventId === 33 || e.subEventId === 35));
      if (shot) {
        p.sh++;
        if (has(e, 101)) p.gls++;
        const at = e.positions && e.positions[0];
        const xg =
          e.subEventId === 35
            ? SHOTS.types.penalty.xg
            : at
              ? prob(SHOTS.model.coef, { ...geom(at.x, at.y), head: has(e, 403), fk: e.subEventId === 33 })
              : 0;
        p.xg += xg;
        const q = lastPass[`${e.matchId}|${e.teamId}`];
        if (q && q.period === e.matchPeriod && e.eventSec - q.sec <= 10) players[q.id].xa += xg;
      }
      if (e.eventId === 8 || e.eventId === 3) {
        const set = has(e, 301) || has(e, 302);
        lastPass[`${e.matchId}|${e.teamId}`] = set ? { id, sec: e.eventSec, period: e.matchPeriod } : null;
      }
      if (e.subEventId === 12 && has(e, 703)) p.tkl++;
      if (e.subEventId === 71) p.clr++;
      if (e.subEventId === 11 && (has(e, 503) || has(e, 504)) && has(e, 703)) p.drb++;
      if (e.subEventId === 10 && has(e, 703)) p.aer++;
      if (e.eventId === 9) {
        if (has(e, 101)) p.con++;
        else if (has(e, 1801)) p.sav++;
      }
      if (e.eventId === 8 || (e.eventId === 3 && (e.subEventId === 30 || e.subEventId === 31 || e.subEventId === 32))) {
        if (has(e, 301)) p.ast++;
        if (has(e, 302)) p.kp++;
      }
      if (e.eventId === 8) {
        p.att++;
        if (has(e, 1801)) {
          p.pas++;
          const [a, b] = e.positions || [];
          if (a && b && progressive([a.x * 1.05, a.y * 0.68], [b.x * 1.05, b.y * 0.68])) p.prg++;
        }
      }
    }
    // minutes: the spans, scaled to eleven men for ninety per side
    const sideSum = {};
    const mins = {};
    for (const [k, [a, b]] of Object.entries(spans)) {
      const [m, t, id] = k.split('|');
      const v = (b - a) / 60 + 2;
      mins[`${m}|${t}|${id}`] = (mins[`${m}|${t}|${id}`] || 0) + v;
      sideSum[`${m}|${t}`] = (sideSum[`${m}|${t}`] || 0) + v;
    }
    for (const [k, v] of Object.entries(mins)) {
      const [m, t, id] = k.split('|');
      const f = Math.min(1.6, Math.max(0.8, 990 / sideSum[`${m}|${t}`]));
      players[id].minutes += v * f;
    }
    matches += new Set(ev.map((e) => e.matchId)).size;
    out[lg] = players;
  }
  // per group
  const by = {};
  for (const lg of LEAGUES)
    for (const p of Object.values(out[lg])) {
      if (p.n < 30) continue;
      const g = p.gk >= 3 ? 'GK' : groupOf(p.depth / p.n, p.width / p.n);
      (by[g] = by[g] || []).push(p);
    }
  const per90 = {
    gls: (a) => (a.gls * 90) / a.minutes,
    ast: (a) => (a.ast * 90) / a.minutes,
    sh: (a) => (a.sh * 90) / a.minutes,
    pas: (a) => (a.pas * 90) / a.minutes,
    pct: (a) => (a.att ? (a.pas * 100) / a.att : null),
    ...Object.fromEntries(
      ['xg', 'xa', 'kp', 'prg', 'tkl', 'clr', 'drb', 'aer'].map((m) => [m, (a) => (a[m] * 90) / a.minutes]),
    ),
  };
  const keeping = {
    sav: (a) => (a.sav * 90) / a.minutes,
    svp: (a) => (a.sav + a.con ? (a.sav * 100) / (a.sav + a.con) : null),
    cgp: (a) => (a.con * 90) / a.minutes,
  };
  const groups = {};
  for (const [g, list] of Object.entries(by)) {
    const rows = list.filter((p) => p.minutes >= min);
    const pooled = { minutes: 0, ...Object.fromEntries(SUMS.map((s) => [s, 0])) };
    for (const p of list) for (const k of ['minutes', ...SUMS]) pooled[k] += p[k];
    const G = { players: rows.length, minutes: Math.round(pooled.minutes) };
    for (const [m, fn] of Object.entries(g === 'GK' ? { ...per90, ...keeping } : per90)) {
      const mean = fn(pooled);
      const vals = rows.map((a) => [fn(a), a.minutes]).filter(([v]) => v != null);
      if (vals.length < 8) continue;
      const w = vals.reduce((n, [, x]) => n + x, 0);
      const mu = vals.reduce((n, [v, x]) => n + v * x, 0) / w;
      const sd = Math.sqrt(vals.reduce((n, [v, x]) => n + x * (v - mu) ** 2, 0) / w);
      G[m] = [mean, sd];
    }
    groups[g] = G;
  }
  return { matches, groups };
}

function main() {
  const a = process.argv.slice(2);
  const dir = a[a.indexOf('--data') + 1];
  if (!a.includes('--data') || !dir) throw new Error('usage: tools/refstats-wyscout.mjs --data <folder> [--write]');
  const { matches, groups } = wyscoutGroups(dir);
  for (const G of Object.values(groups))
    for (const [k, v] of Object.entries(G)) if (Array.isArray(v)) G[k] = v.map((x) => +x.toFixed(3));
  console.log(matches, 'matches');
  console.table(
    Object.fromEntries(
      Object.entries(groups).map(([g, G]) => [
        g,
        Object.fromEntries(Object.entries(G).map(([k, v]) => [k, Array.isArray(v) ? +v[0].toFixed(2) : v])),
      ]),
    ),
  );
  if (!a.includes('--write')) return;
  const table = { meta: { matches, source: SHOTS.source, min: 450 }, groups };
  fs.writeFileSync(
    path.join(ROOT, 'js/refstats.js'),
    [
      '// Generated by tools/refstats-wyscout.mjs (npm run refstats) from the Wyscout public soccer-event dataset (Pappalardo and',
      '// Massucco, 2019, CC BY 4.0): [mean, spread] per 90 minutes by position group, for the real-stats converter.',
      '(function () {',
      '  const FM = (window.FM = window.FM || {});',
      `  (FM.D = FM.D || {}).REFSTATS = ${JSON.stringify(table)};`,
      '})();',
      '',
    ].join('\n'),
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
