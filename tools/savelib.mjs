// The library of old saves and kept problem reports. A long career is what a player has most to lose, so every release keeps one
// save in the repo (tests/saves/), and every problem report that was turned into a fix is kept as a test case (tests/reports/).
// Each one must still open in the current version, pass the world checks, play a few days without a fault and survive a pack and
// unpack.
//   node tools/savelib.mjs [--days 5] [--only name]       test every file in tests/saves and tests/reports
//   node tools/savelib.mjs --snapshot [--seasons 1]        add a save made by this version (tests/saves/v<version>-save<format>.touchline)
//   node tools/savelib.mjs --add file.touchline [--name n] [--reports]   add a save, or with --reports a problem report, to the library
// A report keeps the note the player sent (its "report" section), so the file says what the bug was.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseArgs, loadSim, ROOT } from './harness.mjs';
import { attach } from './worldchecks.mjs';

export const SAVES = path.join(ROOT, 'tests', 'saves');
export const REPORTS = path.join(ROOT, 'tests', 'reports');
const read = (f) => {
  const buf = fs.readFileSync(f);
  try {
    return zlib.gunzipSync(buf).toString('utf8');
  } catch (e) {
    return buf.toString('utf8');
  }
};
const files = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => /\.(touchline|json)$/.test(f) && !f.endsWith('.meta.json'))
        .sort()
        .map((f) => path.join(dir, f))
    : [];

// One file: opens, upgrades, checks, plays days, round-trips. Returns { ok, problems, version, ... }
export function testFile(file, { days = 5 } = {}) {
  const problems = [];
  const info = { file: path.relative(ROOT, file), name: path.basename(file), bytes: fs.statSync(file).size };
  let text, parsed;
  try {
    text = read(file);
    parsed = loadSim(7).FM.Save.parse(text); // (either form of save)
  } catch (e) {
    return { ...info, ok: false, problems: ['is not a readable save: ' + e.message] };
  }
  info.report = parsed.report || null;
  delete parsed.report;
  info.version = parsed.version;
  info.year = parsed.year;
  const { ctx, FM } = loadSim(7);
  info.current = FM.SAVE_VERSION;
  if (parsed.version > FM.SAVE_VERSION) return { ...info, ok: false, problems: ['was made by a newer version'] };
  if (parsed.version < (FM.Save.OLDEST || 4))
    return { ...info, ok: false, problems: ['is older than the oldest version that is upgraded'] };
  const checks = attach(ctx);
  let state;
  const t0 = Date.now();
  try {
    state = FM.Save.unpack(parsed).state;
    FM.S = FM.Save.relink(state);
    FM.W.rosterVer++;
  } catch (e) {
    return {
      ...info,
      ok: false,
      problems: ['could not be opened: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | ')],
    };
  }
  info.openMs = Date.now() - t0;
  // a save made while a division's nationality mix was empty has its squads of one foreign nation made of the club's own (js/save.js)
  {
    const D = FM.D,
      S = FM.S,
      mixed = [];
    const by = {};
    for (const p of Object.values(S.players)) if (p.clubId && !p.retired) (by[p.clubId] = by[p.clubId] || []).push(p);
    for (const c of Object.values(S.clubs)) {
      const sq = by[c.id] || [];
      if (!D.BROKEN_MIX[c.comp] || c.policy || c.sim === 'nation' || sq.length < 8) continue;
      const n = {};
      for (const p of sq) if (p.nat !== c.nat) n[p.nat] = (n[p.nat] || 0) + 1;
      const top = Math.max(0, ...Object.values(n));
      if (top >= 0.4 * sq.length) mixed.push(c.name);
    }
    if (mixed.length)
      problems.push(
        `${mixed.length} squads are still of one foreign nation after the upgrade (${mixed.slice(0, 3).join(', ')})`,
      );
    if (FM.Save.repairSquadNations(S)) problems.push('the squad nationality repair is not idempotent');
  }
  const before = new Set(checks.failing().map((r) => r.id));
  for (const f of checks.failing())
    problems.push(
      `world check fails after the upgrade: ${f.label}${f.detail.length ? ' (' + f.detail.slice(0, 3).join('; ') + ')' : ''}`,
    );
  const { W, Season: Sea } = FM;
  let played = 0;
  try {
    for (let i = 0; i < days; i++) {
      const S = FM.S;
      const fx = Sea.userFixture();
      if (fx && S.user && !S.user.sacked) Sea.applyUserMatch(FM.quickSim(fx, !!fx.ko));
      Sea.advance(null);
      if (!W.employed() && S.user.offers && S.user.offers.length)
        W.takeCharge(S.user.offers[0].id, 'Library Manager', false);
      played++;
    }
  } catch (e) {
    problems.push(`fault on day ${played + 1}: ${(e.stack || e.message).split('\n').slice(0, 5).join(' | ')}`);
  }
  info.played = played;
  // the first day of a season puts a league preview, a pre-season note and a rumour in the feed (an employed manager of a league club)
  if (W.employed() && FM.S.comps[W.userClub().comp] && FM.S.comps[W.userClub().comp].type === 'league' && played > 0) {
    if (!FM.S.news.some((x) => / preview: /.test(x.title))) problems.push('no league preview in the feed');
  }
  // scouting: the unseen badge is the list's own count, and a finished watch leaves one report that is listed
  try {
    const S = FM.S,
      Sc = FM.Scouting;
    if (W.employed() && S.user.scouts && S.user.scouts.length) {
      const others = Object.values(S.players).filter((p) => p.clubId && !W.ownPlayer(p));
      const own = Object.values(S.players).find((p) => W.ownPlayer(p));
      S.user.reports = {};
      const before = Sc.unseen();
      S.user.reports[own.id] = { scout: S.user.scouts[0], err: 0, errP: 0, day: S.day, year: S.year, isNew: true };
      if (Sc.unseen() !== before) problems.push('a report on his own player is counted in the unseen badge');
      const target = others[0];
      Sc.assign(S.user.scouts[0], { type: 'player', pid: target.id });
      const a = S.user.assignments.find((x) => x.pid === target.id);
      for (let i = 0; i < 45 && FM.S.user.assignments.includes(a); i++) {
        const fx = FM.Season.userFixture();
        if (fx && !FM.S.user.sacked) FM.Season.applyUserMatch(FM.quickSim(fx, !!fx.ko));
        FM.Season.advance(null);
      }
      if (FM.S.user.assignments.includes(a)) problems.push('a watch of one player never finished');
      else if (!FM.S.user.reports[target.id] || !S.user.reports[target.id].isNew)
        problems.push('a finished watch left no new report');
      else if (Sc.unseen() !== before + 1) problems.push('a finished watch is not counted once in the unseen badge');
    }
  } catch (e) {
    problems.push('the scouting check failed: ' + e.message);
  }
  // every way of making an offer answers with a result that says something (never undefined), a player who has just moved is held with a
  // date and a reason, and after the hold the price carries the premium
  try {
    const S = FM.S,
      T = FM.Transfers,
      uc = W.userClub();
    if (W.employed() && uc) {
      const targets = Object.values(S.players)
        .filter((p) => p.clubId && !p.loan && !W.ownPlayer(p) && S.clubs[p.clubId].sim !== 'nation')
        .slice(0, 12);
      const was = uc.budget;
      uc.budget = 0;
      for (const p of targets)
        for (const [fee, wage] of [
          [0, 0],
          [1, 1],
          [T.userAsk(p), 1],
          [T.userAsk(p) * 3, 1e9],
        ]) {
          const r = T.offer(p.id, fee, wage);
          if (!r || typeof r !== 'object' || typeof r.msg !== 'string' || !r.msg)
            problems.push(`an offer for ${p.id} answered ${JSON.stringify(r)}`);
        }
      uc.budget = was;
      const q = targets.find((p) => p.clubId !== uc.id);
      delete q.settled;
      const base = T.userAsk(q);
      T.settle(q);
      if (!T.blockOf(q) || !/until/.test(T.blockOf(q)))
        problems.push('a player who has just moved is not held with a date');
      const wo = FM.Season.windowOpen;
      FM.Season.windowOpen = () => true; // (the hold is about the player: the test is made in any part of the season)
      const r = T.offer(q.id, 1e12, 1e9);
      FM.Season.windowOpen = wo;
      if (r.ok || !r.block) problems.push('an offer for a player who has just moved was not refused with a reason');
      // (the sheet's own path, with a full package: the same hold, and an answer that says something)
      FM.Season.windowOpen = () => true;
      const Co = FM.Contracts,
        terms = { wage: q.wage + 1, years: 3, status: 'rotation', bonus: 0 };
      const r2 = Co.transferOffer(q.id, 1e12, { ...terms });
      if (!r2 || r2.ok || !r2.block)
        problems.push('a full offer for a player who has just moved was not held with a reason');
      for (const fee of [0, 1, T.userAsk(q)]) {
        const r3 = Co.transferOffer(q.id, fee, { ...terms });
        if (!r3 || typeof r3 !== 'object' || typeof r3.msg !== 'string' || !r3.msg)
          problems.push(`a full offer for ${q.id} answered ${JSON.stringify(r3)}`);
      }
      q.movedDn -= 61;
      const r4 = Co.transferOffer(q.id, T.userAsk(q) * 1.1, { ...terms });
      FM.Season.windowOpen = wo;
      if (r4 && /only just committed/.test(r4.msg || '')) problems.push('a recent signing is still held after 60 days');
      if (T.blockOf(q)) problems.push('the hold on a recent move does not lift after 60 days');
      if (T.userAsk(q) < base * 1.3) problems.push('after the hold a recent signing does not cost a premium');
    }
  } catch (e) {
    problems.push('the offer check failed: ' + e.message);
  }
  // watching a match live, tired legs late on bring the assistant's call (the computer's sides and an instant result make the changes by the
  // same rule), and a national squad wears unique numbers: 1, 12 and 23 for the keepers, nobody twice
  try {
    const S = FM.S,
      uc = W.userClub();
    if (W.employed() && uc) {
      const opp = Object.values(S.clubs).find((c) => c.comp === uc.comp && c.id !== uc.id);
      // (another call may come first, a red card or an injury: the tired call is looked for in a few matches, each a new one)
      let seen = false,
        changed = false,
        last = 'no prompt';
      for (let attempt = 0; attempt < 10 && !changed; attempt++) {
        const m = new FM.Match({ h: uc.id, a: opp.id, comp: uc.comp, live: true });
        for (let i = 0; i < 60; i++) m.step();
        const sd = m.sides.find((x) => x.user);
        if (m.finished || !sd || !(sd.subsLeft > 0)) continue;
        m.onPitch(sd)
          .filter(({ i }) => sd.slots[i].t !== 'GK')
          .slice(0, 2)
          .forEach(({ p }) => (sd.st[p.id] = 40));
        const pr = FM.Prompts.check(m);
        if (!pr || pr.id !== 'tired') {
          last = pr ? pr.id : 'no prompt';
          continue;
        }
        seen = true;
        const made = sd.subsMade.length;
        pr.options[0].apply();
        changed = sd.subsMade.length > made; // (a match with no one on the bench to bring on makes none: another is tried)
      }
      if (!seen) problems.push(`tired legs live brought ${last}, not the tired call`);
      else if (!changed) problems.push('the tired call did not make a change');
    }
    const I = FM.Intl;
    if (S.nteams) {
      const code = I.ranked()[3].code,
        nos = I.shirtNos(code),
        vals = Object.values(nos);
      if (new Set(vals).size !== vals.length) problems.push(`${code}'s squad has a shirt number twice`);
      if (vals.some((n) => n < 1 || n > 26)) problems.push(`${code}'s squad has a number outside 1 to 26`);
      const gks = I.squad(code).filter((p) => p.pos === 'GK');
      if (gks.slice(0, 3).some((p) => ![1, 12, 23].includes(nos[p.id])))
        problems.push(`a ${code} keeper does not wear 1, 12 or 23`);
    }
    // the club is told who is away on international duty: the list holds only players of the club who are in their nation's squad
    if (S.nteams && uc) {
      const away = I.dutyList(uc);
      for (const { p, code } of away) {
        if (p.clubId !== uc.id) problems.push('a player away on duty is not at the club');
        if (!I.squad(code).includes(p))
          problems.push(`${W.short(p)} is listed away for ${code} but is not in its squad`);
      }
    }
    // a manager with a club and a national team is stopped the day before the nation's first match of a window, once
    if (S.nteams && uc && W.employed() && S.quals && S.quals.groups.length) {
      const day0 = S.day,
        nat0 = S.user.nation,
        eve0 = S.eveDay,
        at = S.calendar.findIndex((d, i) => i >= day0 && d.type === 'intl' && /a$/.test(d.tag));
      if (at >= 0) {
        try {
          S.user.nation = S.quals.groups[0].teams[0];
          S.day = at;
          S.eveDay = undefined;
          const up = I.upcoming()[0];
          if (up && up.opp && up.md === 1) {
            if (!W.hasNationJob()) problems.push('the national job did not count for the eve check');
            else if (!FM.Season.natEve())
              problems.push('a manager of a club and a nation was not stopped before the window');
            S.eveDay = `${S.year}.${S.day}`;
            if (FM.Season.natEve()) problems.push('the stop before the window came twice');
          }
        } finally {
          S.day = day0;
          S.user.nation = nat0;
          S.eveDay = eve0;
        }
      }
    }
    // a national job is applied for: the answer comes in a few days, a no closes the vacancy for the year
    if (S.nteams && (S.ntJobs || []).length) {
      const id = S.ntJobs[0],
        u = S.user,
        keep = JSON.stringify({
          ntJobs: S.ntJobs,
          rep: u.rep,
          badges: u.badges,
          ntApps: S.ntApps,
          ntRefused: S.ntRefused,
        }),
        rnd = ctx.Math.random;
      try {
        u.rep = 100;
        u.badges = FM.D.BADGES[FM.D.BADGES.length - 1];
        S.ntApps = {};
        const r1 = I.applyJob(id);
        if (!r1.ok) problems.push(`applying for a national job failed: ${r1.msg}`);
        else {
          if (I.applyJob(id).ok) problems.push('a second application to the same federation was accepted');
          if (!S.ntApps[id] || S.ntApps[id].due <= FM.Season.dnToday())
            problems.push('the federation answered on the day of the application');
          S.ntApps[id].due = FM.Season.dnToday();
          ctx.Math.random = () => 0.999;
          I.processApps();
          if (S.ntApps[id]) problems.push('a federation did not answer an application that was due');
          if (S.ntJobs.includes(id)) problems.push('a refused vacancy is still on the board');
          if (I.applyJob(id).ok) problems.push('a refused vacancy took a new application in the same year');
        }
      } finally {
        ctx.Math.random = rnd;
        const k = JSON.parse(keep);
        S.ntJobs = k.ntJobs;
        u.rep = k.rep;
        u.badges = k.badges;
        S.ntApps = k.ntApps;
        S.ntRefused = k.ntRefused;
      }
    }
    // the days of a window are spread out (a home match and an away match across a continent are not on consecutive days), and the
    // qualifying's format text says what the draw does
    {
      const intl = S.calendar.filter((d) => d.type === 'intl' && d.dn != null);
      for (let i = 1; i < intl.length; i++)
        if (intl[i].dn - intl[i - 1].dn < 3)
          problems.push(`two international days are ${intl[i].dn - intl[i - 1].dn} days apart (${intl[i].tag})`);
      if (!I.qualFormatText().includes(`up to ${I.QUAL_HOME_AWAY_MAX} plays home and away`))
        problems.push('the qualifying format text does not say what the draw does');
    }
    // a release clause on a key player is not paid while the sim runs without stopping (the staff do not sell the side's best player
    // for you), and the warning day stops a sim you are running
    if (uc && W.employed()) {
      const key = W.squad(uc.id)
          .filter((p) => !p.loan)
          .sort((x, y) => y.ca - x.ca)[0],
        buyer = Object.values(S.clubs).find((c) => c.id !== uc.id && !W.isUser(c.id));
      if (key && buyer) {
        const keep = JSON.stringify({
          deal: key.deal || null,
          warn: key.clauseWarn || null,
          auto: S.autoSim,
          budget: buyer.budget,
        });
        try {
          key.deal = { ...(key.deal || {}), release: 1e6 };
          buyer.budget = 1e9;
          key.clauseWarn = { club: buyer.id, fee: 1e6, day: S.day - 1 };
          S.autoSim = true;
          if (!FM.Contracts.keyStarter(key)) problems.push('the best player of the squad is not a key starter');
          FM.Contracts.releaseClauses();
          if (key.clubId !== uc.id)
            problems.push('a key player was sold on a release clause while the sim ran without stopping');
        } finally {
          const k = JSON.parse(keep);
          if (k.deal) key.deal = k.deal;
          else delete key.deal;
          if (k.warn) key.clauseWarn = k.warn;
          else delete key.clauseWarn;
          S.autoSim = k.auto;
          buyer.budget = k.budget;
        }
      }
    }
    // what the match report says of an injury names the part that is hurt (the report and the medical inbox are one injury), and a
    // played-on injury is given to the physios with the type the event named
    for (const t of FM.Injury.TYPES) {
      const w = FM.Injury.matchWords(t);
      if (typeof w !== 'string' || !w) problems.push(`the match words for ${t.name} are empty`);
      else if (['hamstring', 'ankle', 'knee', 'thigh', 'calf', 'groin'].includes(t.part) && !w.includes(t.part))
        problems.push(`"${w}" does not name the ${t.part} of a ${t.name}`);
    }
    {
      const p = W.squad(uc.id).find((x) => !x.inj && !x.retired);
      if (p) {
        const saved = JSON.stringify(p.inj || null),
          r = FM.Injury.hurt(p, { where: 'match', type: 'Knee sprain', weeks: 2 });
        if (r && p.inj.type !== 'Knee sprain') problems.push(`an injury given a type came out as ${p.inj.type}`);
        p.inj = JSON.parse(saved);
        if (!p.inj) delete p.inj;
      }
    }
    // a fix to the world's data reaches a save made with the earlier data version, once, and a save from a newer game opens as it is
    {
      const Sv = FM.Save,
        v0 = FM.DATA_VERSION,
        fixes = Sv.DATA_FIXES;
      let runs = 0;
      try {
        FM.DATA_VERSION = v0 + 1;
        Sv.DATA_FIXES = {
          [v0]: (st) => {
            runs++;
            st.fixed = true;
            return 'A ground was corrected.';
          },
        };
        const old = { dataVer: v0 },
          none = {}; // (a save from before the number existed holds the first version)
        Sv.fixData(old);
        if (!old.fixed || old.dataVer !== v0 + 1 || old.dataNote !== 'A ground was corrected.')
          problems.push('a fix to the world data did not reach an older save');
        Sv.fixData(old);
        if (runs !== 1) problems.push(`a fix to the world data ran ${runs} times on one save`);
        FM.DATA_VERSION = v0;
        Sv.DATA_FIXES = fixes;
        Sv.fixData(none);
        if (none.dataVer !== v0) problems.push('a save with no data version was not given the current one');
        const newer = { dataVer: v0 + 5 };
        Sv.fixData(newer);
        if (!newer.dataNewer || newer.dataVer !== v0 + 5) problems.push('a save from a newer game was changed');
        if (S.dataVer !== v0) problems.push(`a new world holds data version ${S.dataVer}, not ${v0}`);
      } finally {
        FM.DATA_VERSION = v0;
        Sv.DATA_FIXES = fixes;
      }
    }
  } catch (e) {
    problems.push('the substitution or number check failed: ' + e.message);
  }
  // one star scale for the national teams: the thirty-two best nations' starters average about three stars, and a nation's pool is not five
  // stars for everyone; the squad of a nation not run by the user has every part of the pitch
  try {
    const I = FM.Intl;
    if (FM.S.nteams && I.ranked().length > 40) {
      const top = I.ranked()[0],
        xi = I.pool(top.code).slice(0, 11);
      const at5 = xi.filter((p) => I.stars(p.ca, p.pos) >= 5).length;
      if (at5 > 8) problems.push(`${at5} of the best nation's eleven are five stars on the international scale`);
      const mean = xi.reduce((t, p) => t + I.stars(p.ca, p.pos), 0) / (xi.length || 1);
      if (mean < 2.5 || mean > 4.6)
        problems.push(`the best nation's eleven average ${mean.toFixed(1)} stars on the international scale`);
      const other = I.ranked().find((t) => !FM.W.isUserNation(t.id) && t !== top);
      const sq = I.squad(other.code);
      const grp = (g) => sq.filter((p) => FM.D.POS_GROUP[p.pos] === g).length;
      if (grp('GK') < 3 || grp('DEF') < 5 || grp('MID') < 4 || grp('ATT') < 2)
        problems.push(
          `${other.name}'s squad is lopsided (GK ${grp('GK')}, DEF ${grp('DEF')}, MID ${grp('MID')}, ATT ${grp('ATT')})`,
        );
    }
  } catch (e) {
    problems.push('the national-team rating check failed: ' + e.message);
  }
  // the next international day is told by the calendar's own dates: the days to it are the days between the dates (a week between two league
  // rounds is seven), never the number of calendar entries, and it comes with a date
  try {
    const Sea = FM.Season,
      cal = FM.S.calendar || [];
    const nx = Sea.nextWhere((d) => d.type === 'intl');
    if (nx) {
      const cur = Sea.dnToday();
      if (nx.dn != null && nx.days !== Math.max(0, nx.dn - cur))
        problems.push('the days to the next break are not the days of the calendar');
      if (nx.dn != null && nx.idx - FM.S.day >= 3 && nx.days < nx.idx - FM.S.day)
        problems.push(`the next break is ${nx.days} days away but ${nx.idx - FM.S.day} calendar days on`);
      if (nx.dn != null && !/\d/.test(nx.text) && nx.days > 0) problems.push(`the next break has no date: ${nx.text}`);
      if (cal[nx.idx].type !== 'intl') problems.push('the next break is not a break');
    }
  } catch (e) {
    problems.push('the calendar check failed: ' + e.message);
  }
  // the window speaks in dates from the calendar, and a bid still open when it closes is void (nothing completes after the deadline)
  try {
    const S = FM.S,
      M = FM.Market,
      w = M.windowInfo();
    if (!/\d/.test(w.text) && w.text.indexOf('Opens again') < 0)
      problems.push(`the window text has no date: ${w.text}`);
    if (W.employed() && W.userClub()) {
      const mine = W.squad(W.userClub().id).find((p) => W.ownPlayer(p)),
        buyer = Object.values(S.clubs).find((c) => c.id !== W.userClub().id && c.comp && c.sim !== 'nation');
      const n = FM.News.add({
        type: 'bid',
        title: 'late bid',
        body: '',
        pid: mine.id,
        clubId: buyer.id,
        data: { pid: mine.id, from: buyer.id, fee: 1e6, max: 2e6, status: 'open', rounds: 0 },
      });
      const wo = FM.Season.windowOpen;
      FM.Season.windowOpen = () => false;
      const r = FM.Transfers.respondBid(n, true);
      FM.Season.windowOpen = wo;
      if (n.data.status === 'accepted' || mine.clubId === buyer.id)
        problems.push('a bid answered after the window closed went through');
      if (typeof r !== 'string' && !(r && r.msg))
        problems.push('a bid answered after the window closed gave no answer');
    }
  } catch (e) {
    problems.push('the window check failed: ' + e.message);
  }
  // international football as a world sets it: the Himalaya Cup, competitions turned off, Nations Leagues of several confederations and with
  // tiers of the world's own size, and the ways of drawing groups
  try {
    const I = FM.Intl,
      S = FM.S,
      hid = I.INVITES.find((v) => v.id === 'HIM');
    if (!hid || I.invitePool(hid).length !== 10)
      problems.push('the Himalaya Cup is not in the game with its ten nations');
    else if (!hid.pool.every((c) => FM.D.NATIONS[c])) problems.push('a nation of the Himalaya Cup is not in the game');
    else {
      // (a world from an older build has fewer national teams: the rest are made up for the check, as clones of one, and taken out again)
      const proto = Object.values(S.nteams)[0],
        made = [];
      hid.pool.forEach((c, i) => {
        if (!Object.values(S.nteams).some((x) => x.code === c)) {
          S.nteams['n_' + c] = { ...proto, id: 'n_' + c, code: c, coef: 30 + i };
          made.push('n_' + c);
        }
      });
      const saved = I.INVITES.slice(),
        nowY = S.year;
      I.INVITES.splice(0, I.INVITES.length, hid);
      S.year = 0; // (the cup in turn: the only one there is)
      const inv = I.planInvite(0, new Set());
      I.INVITES.splice(0, I.INVITES.length, ...saved);
      S.year = nowY;
      const codes = inv && inv.teams.map((id) => S.nteams[id].code);
      if (!inv || inv.teams.length !== 4 || !codes.every((c) => hid.pool.includes(c)))
        problems.push('the Himalaya Cup is not played by four of its nations');
      made.forEach((id) => delete S.nteams[id]);
    }
    const oldYear = I.nlYear,
      oldCfg = I.NLCFG,
      oldOff = { ...I.OFF };
    I.nlYear = () => true;
    I.NLCFG = {
      confeds: { 'ASIA+OFC': { group: 3, groups: 2, leagues: 2 }, EUR: { on: false } },
      links: [['ASIA', 'OFC']],
    };
    const nl = I.nlBuild();
    I.nlYear = oldYear;
    I.NLCFG = oldCfg;
    if (!nl || !nl.confeds['ASIA+OFC']) problems.push('two confederations did not make one Nations League');
    else {
      const c = nl.confeds['ASIA+OFC'];
      if (c.leagues.length > 2) problems.push(`a Nations League set to two tiers has ${c.leagues.length}`);
      if (c.leagues.some((lg) => lg.groups.some((g) => g.teams.length > 4)))
        problems.push('a Nations League group is bigger than the set size allows');
      const regions = new Set(
        c.leagues.flatMap((lg) => lg.groups.flatMap((g) => g.teams.map((id) => I.region(S.nteams[id].code)))),
      );
      if (!(regions.has('ASIA') && regions.has('OFC')))
        problems.push('the combined Nations League has nations of only one confederation');
    }
    if (nl && nl.confeds.EUR) problems.push('a confederation turned off still plays a Nations League');
    I.OFF.world = true;
    if (I.heldIn('world', 2026) || I.heldIn('world', 2028) || I.heldIn('world', 2030))
      problems.push('a tournament turned off is still played');
    I.OFF.nl = true;
    if (I.nlYear(2027)) problems.push('a Nations League turned off is still played');
    for (const k of Object.keys(I.OFF)) delete I.OFF[k];
    Object.assign(I.OFF, oldOff);
    const eight = Object.values(S.nteams).slice(0, 16);
    for (const m of I.DRAW_METHODS) {
      const d = I.draw(eight, [], false, m);
      const all = d.groups.flat();
      if (d.groups.length !== 4 || new Set(all).size !== 16)
        problems.push(`the ${m} draw did not make four groups of sixteen distinct teams`);
    }
  } catch (e) {
    problems.push('the international check failed: ' + e.message);
  }
  // the interview before a job: answers that fit the club impress the board and add trust and budget; answers against its grain leave a
  // doubtful board with less of both; nobody is turned away
  try {
    const S = FM.S,
      Pe = FM.People,
      c = Object.values(S.clubs).find((x) => x.comp && x.sim !== 'nation' && !x.parent && x.id !== S.user.clubId);
    const saved = c.identity,
      rep = S.user.rep;
    S.user.rep = Math.max(S.user.rep, c.rep);
    c.identity = 'oil';
    const good = Pe.interviewResult(c, { plan: 'ambitious', money: 'spend', style: 'attack' });
    c.identity = 'fan';
    const bad = Pe.interviewResult(c, { plan: 'ambitious', money: 'spend', style: 'solid' });
    c.identity = saved;
    S.user.rep = rep;
    if (
      good.outcome !== 'impressed' ||
      bad.outcome !== 'doubtful' ||
      good.trust <= bad.trust ||
      good.budget <= bad.budget
    )
      problems.push(`the interview does not tell fitting answers from poor ones (${good.outcome}, ${bad.outcome})`);
    const conf = c.boardConf,
      bud = c.budget;
    Pe.interviewApply(c, bad);
    if (!(c.boardConf < conf) || !(c.budget <= bud))
      problems.push('a doubtful interview leaves the club trust and budget as they were');
    c.boardConf = conf;
    c.budget = bud;
  } catch (e) {
    problems.push('the interview check failed: ' + e.message);
  }
  // a cup with replays: a tie level after ninety minutes is not played on; it is replayed as a match of its own on the next cup day with
  // the grounds swapped, before the next round is drawn, and the replay decides the tie. The cup is played out here, day by day.
  try {
    const S = FM.S,
      Cu = FM.Cups,
      cup = Object.values(S.comps).find((c) => c.type === 'cup' && !c.euro && c.clubs && c.clubs.length >= 16);
    if (cup) {
      const was = { opts: cup.opts, clubs: cup.clubs, rounds: cup.rounds, winner: cup.winner, late: cup.late },
        day0 = S.day,
        pool = was.clubs.filter((id) => !W.isUser(id)).slice(0, 16);
      // up to eight whole cups with no rest or healing between matches: the players are put back afterwards, or the last world
      // check reads the injuries and bans of this test as the game's own
      const rest = pool.flatMap((id) => W.squad(id)).map((p) => [p, structuredClone({ ...p })]);
      cup.opts = { legs: [], neutral: [2], replay: true };
      let replays = [],
        finished = false;
      for (let attempt = 0; attempt < 8 && !replays.length; attempt++) {
        cup.clubs = pool.slice();
        cup.rounds = [];
        delete cup.winner;
        cup.late = undefined;
        let d = day0;
        for (let i = 0; i < 40 && !cup.winner; i++) {
          S.day = ++d;
          for (const fx of Cu.domestic(cup)) if (!fx.res) FM.Season.apply(fx, FM.quickSim(fx, !!fx.ko));
        }
        finished = !!cup.winner;
        replays = cup.rounds.flatMap((r) => r.replays || []);
      }
      S.day = day0;
      if (!replays.length) problems.push('a cup with replays never had a replay in eight tries');
      else {
        if (!finished) problems.push('a cup with replays was never won');
        for (const rp of replays) {
          const orig = cup.rounds.flatMap((r) => [...r.ties, ...(r.ties2 || [])]).find((x) => x.id === rp.replayOf);
          if (!rp.res || !orig || !orig.res.replay) problems.push('a replay was not played or not kept with its tie');
          else if (rp.h !== orig.a || rp.a !== orig.h)
            problems.push('a replay was not played with the grounds swapped');
          else if (!(orig.res.win === 0 || orig.res.win === 1) || ![orig.h, orig.a].includes(FM.Season.winnerOf(orig)))
            problems.push('the replay did not decide the tie');
        }
        const rd = cup.rounds.find((r) => r.replays && r.replays.length),
          next = cup.rounds[cup.rounds.indexOf(rd) + 1];
        if (next && next.ties.some((f) => rd.replays.some((x) => x.id === f.id)))
          problems.push('a replay was played as a round of the cup');
      }
      Object.assign(cup, was);
      if (was.opts === undefined) delete cup.opts;
      for (const [p, as] of rest)
        for (const k of ['inj', 'injRisk', 'susp', 'fitness']) {
          if (as[k] === undefined) delete p[k];
          else p[k] = as[k];
        }
    }
  } catch (e) {
    problems.push('the replay check failed: ' + e.message);
  }
  // a new tier of international club competition below the ones the game has: a continental cup up to tier six, and no further
  try {
    const WD = FM.WorldDef,
      def = WD.blank('Tier test'),
      ed = WD.editor(def, FM.S);
    const ok = ed.addContinental({
      id: 'CNT6',
      name: 'Lowest Cup of Europe',
      short: 'LOW6',
      region: 'Europe',
      tier: 6,
    });
    if (!ok.ok) problems.push('a continental cup of tier six was refused: ' + ok.errors.join('; '));
    const south = ed.addContinental({
      id: 'CNT3',
      name: 'South American Trophy',
      short: 'SAT3',
      region: 'South America',
      tier: 3,
    });
    if (!south.ok) problems.push('a tier three cup in South America was refused: ' + south.errors.join('; '));
    const bad = ed.addContinental({ id: 'CNT7', name: 'Too Low', short: 'LOW7', region: 'Europe', tier: 7 });
    if (bad.ok) problems.push('a continental cup of tier seven was accepted');
  } catch (e) {
    problems.push('the continental tier check failed: ' + e.message);
  }
  // a past season row as it is opened holds only the numbers it has and reads the rest as 0, and a copy of it (the career table's) does too
  try {
    const rows = Object.values(FM.S.players).flatMap((p) => (p.history || []).map((h) => [p, h]));
    const bad = rows.filter(([, h]) =>
      ['mins', 'sh', 'kp', 'tk', 'cs', 'sv', 'ga', 'xga', 'motm', 'yc', 'rc', 'ic', 'sot', 'pas', 'xg', 'xa'].some(
        (k) => !Number.isFinite(h[k] + 0),
      ),
    );
    if (bad.length) problems.push(`${bad.length} past season rows have a number that does not read as a number`);
    const r = FM.W.histRow([2014, 'c_X', 2, 1, 6.98, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    if (Object.keys(r).length > 6 || r.sh !== 0 || r.xa !== 0 || r.apps !== 2)
      problems.push('a past season row is not held sparse and read as zeros');
    const mine = Object.values(FM.S.players).find((p) => p.history && p.history.length > 3);
    const full = FM.W.fullHistory(mine, mine.history.slice().reverse());
    if (full.filter((h) => !h.est).some((h) => !Number.isFinite(h.tk + 0) || !Number.isFinite(h.xg + 0)))
      problems.push('the career table has a row with a number that is not one');
    const packed = JSON.parse(JSON.stringify(FM.W.packPlayer(mine))).Y;
    if (
      !packed ||
      packed.length !== mine.history.length ||
      packed.some((a) => a.some((v, i) => i !== 1 && !Number.isFinite(v)))
    )
      problems.push('a past season row did not pack as numbers');
  } catch (e) {
    problems.push('the history rows check failed: ' + e.message);
  }
  // a manager in a job is paid a little each day, and what he has kept shows
  if (W.employed() && played > 0 && !(FM.S.user.savings > 0))
    problems.push('a manager in a job has kept nothing of his pay');
  // an offer left unanswered lapses with a line in the feed (it is not found gone), and the head physio's decision is his, not the manager's
  try {
    const S = FM.S,
      uc = W.userClub();
    if (uc && !S.user.sacked) {
      const mine = W.squad(uc.id).find((p) => W.ownPlayer(p)),
        buyer = Object.values(S.clubs).find((c) => c.id !== uc.id && c.comp && c.sim !== 'nation');
      FM.News.add({
        type: 'bid',
        title: 'test bid',
        body: '',
        pid: mine.id,
        clubId: buyer.id,
        data: { pid: mine.id, from: buyer.id, fee: 1e6, status: 'open', max: 1e6, rounds: 0 },
      });
      FM.Market.BID_DAYS = 0;
      FM.Market.expireBids();
      const n = S.news.find((x) => x.title === 'test bid');
      if (n.data.status !== 'expired') problems.push('an unanswered bid did not lapse');
      if (!S.news.some((x) => /lapsed$/.test(x.title) && x.pid === mine.id))
        problems.push('a lapsed bid left no line in the feed');
      FM.News.add({
        type: 'medical',
        title: 'test medical',
        body: '',
        pid: mine.id,
        clubId: uc.id,
        choices: [{ k: 'rehab', label: 'Rehab' }],
        rec: 0,
      });
      FM.Injury.expireDecisions(true);
      const m = S.news.find((x) => x.title === 'test medical');
      if (m.resolved && m.handledBy !== 'physio')
        problems.push("the head physio's decision is recorded as the manager's");
    }
  } catch (e) {
    problems.push('the lapse check failed: ' + e.message);
  }
  for (const f of checks.failing())
    if (!before.has(f.id)) problems.push(`world check fails after ${played} days: ${f.label}`);
  try {
    const again = FM.Save.unpack(FM.Save.pack(FM.S), { world: true }).state;
    if (
      Object.keys(again.players).length !== Object.keys(FM.S.players).length ||
      again.year !== FM.S.year ||
      again.day !== FM.S.day
    )
      problems.push('is not the same world after a pack and unpack');
  } catch (e) {
    problems.push('could not be packed and opened again: ' + e.message);
  }
  return { ...info, ok: !problems.length, problems };
}

// A world made while Japan's (and some eighty other) lower divisions had an empty nationality mix: squads of one foreign nation.
// The mix is made by hand here the way the old build left it, and the save must come back with the clubs' own nations and names.
export function testSquadNationRepair() {
  const problems = [];
  const { FM } = loadSim(7);
  const { W, D } = FM;
  W.newWorld({ win: 3, subs: 5, foreignLimit: 6, twoLegs: true, awayGoals: false });
  const clubs = Object.values(FM.S.clubs).filter((c) => D.BROKEN_MIX[c.comp] && c.sim !== 'nation' && !c.policy);
  if (!clubs.length) return ['no club in a league that had a broken mix'];
  const hit = clubs.slice(0, 12);
  const old = {};
  for (const c of hit)
    for (const p of W.squad(c.id)) {
      const nm = W.rollName('SWE', null, p.born);
      old[p.id] = { id: p.id, ca: p.ca, fn: nm.fn, ln: nm.ln };
      Object.assign(p, { nat: 'SWE', nat2: null, fn: nm.fn, ln: nm.ln });
      delete p.heritage;
    }
  const state = FM.Save.unpack(FM.Save.pack(FM.S), { world: true }).state;
  for (const c of hit) {
    const sq = Object.values(state.players).filter((p) => p.clubId === c.id && !p.retired);
    const home = sq.filter((p) => p.nat === c.nat).length;
    if (home < 0.8 * sq.length) problems.push(`${c.name}: ${home} of ${sq.length} are ${c.nat} after the upgrade`);
    for (const p of sq) {
      if (p.nat === 'SWE') problems.push(`${c.name}: ${p.fn} ${p.ln} is still Swedish`);
      if (old[p.id] && old[p.id].ca !== p.ca) problems.push(`${p.fn} ${p.ln}: his ability changed`);
      if (old[p.id] && p.nat === c.nat && `${p.fn} ${p.ln}` === `${old[p.id].fn} ${old[p.id].ln}`)
        problems.push(`${c.name}: ${p.fn} ${p.ln} kept his old name`);
    }
  }
  if (FM.Save.repairSquadNations(state)) problems.push('the repair is not idempotent');
  return problems.slice(0, 10);
}

// Storage that is full: a save that cannot be stored must never take the earlier one with it. The store refuses a write (and the backup in
// browser storage has no room either): the write is refused with an error, the slot still reads back the earlier save, and its summary is
// the earlier one. When the browser storage does have room for the new one, it is read in preference to the older copy in the store.
export async function testFailedWrite() {
  const problems = [];
  const mem = {};
  const cap = 400; // (characters a value of the browser storage can hold, here)
  const localStorage = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem(k, v) {
      if (String(v).length > cap) throw new Error('QuotaExceededError');
      mem[k] = String(v);
    },
    removeItem: (k) => void delete mem[k],
  };
  const { FM } = loadSim(5, localStorage);
  const Sv = FM.Save;
  const disk = new Map();
  let full = false;
  Sv.store = () => ({
    kind: 'fake',
    put: async (k, v) => {
      if (full && !k.startsWith('touchline.meta')) throw new Error('storage full');
      disk.set(k, v);
      return true;
    },
    get: async (k) => disk.get(k) ?? null,
    getParts: async (k) => (disk.has(k) ? [disk.get(k)] : null),
    del: async (k) => disk.delete(k),
  });
  const state = (day) => ({
    version: Sv.VERSION,
    year: 2030,
    day,
    clubs: { c: { id: 'c', name: 'Test FC', short: 'TFC', colors: ['#000000', '#111111'] } },
    user: { clubId: 'c', name: 'Mgr' },
  });
  const old = 'O'.repeat(2000),
    fresh = 'N'.repeat(2000);
  try {
    await Sv.write(1, state(1), old);
    full = true;
    let refused = false;
    try {
      await Sv.write(1, state(2), fresh);
    } catch (e) {
      refused = true;
    }
    if (!refused) problems.push('a write that nothing could store did not say so');
    if ((await Sv.read(1)) !== old) problems.push('a refused write took the earlier save with it');
    const m = Sv.metaOf(1);
    if (!m || m.day !== 1) problems.push('a refused write changed the slot summary');
    // browser storage with room for the new save: it is the newer one and is read first
    const small = 'S'.repeat(100);
    await Sv.write(1, state(3), small);
    if ((await Sv.read(1)) !== small)
      problems.push('a save kept in browser storage was not read in preference to the older one');
    full = false;
    await Sv.write(1, state(4), fresh);
    if ((await Sv.read(1)) !== fresh) problems.push('a save written after room came back was not read');
  } catch (e) {
    problems.push('the full-storage check failed: ' + e.message);
  }
  return problems;
}

// A career that starts with no club, in a world where every league is Minimal (the least a world can hold): it is saved, opened and played
// through its first weeks without a fault, and over those weeks offers come to a manager of modest name (an out-of-work career had no way
// back into the game once). Every day the sim runs is in this test: a skip that goes round without end is caught by the harness's cap.
export function testNoClubCareer({ days = 45, minOffers = 2 } = {}) {
  const problems = [];
  const { FM } = loadSim(7);
  const { W, D, Season: Sea } = FM;
  try {
    const sims = Object.fromEntries(D.LEAGUES.map((l) => [l.id, 'minimal']));
    W.newWorld({ ...W.REAL_RULES, sims });
    Sea.init();
    W.newManager({ fn: 'Test', ln: 'Manager', nat: 'ENG', avatar: 0 }, 38, 'ENG');
    if (!FM.S.staffPool) W.refreshStaffPool();
    W.goUnemployed('start');
    const { state } = FM.Save.unpack(FM.Save.pack(FM.S));
    if (state.user.clubId !== null) problems.push('a career with no club does not open as one');
    FM.S = FM.Save.relink(state);
    FM.W.rosterVer++;
    const seen = new Set((FM.S.user.offers || []).map((o) => o.id));
    let waited = 0,
      guard = 0;
    while (waited < days && guard++ < 60) {
      const r = Sea.skipToMatch();
      waited += Math.max(1, r.n);
      for (const o of FM.S.user.offers || []) seen.add(o.id);
      if (r.summary) break;
    }
    if (seen.size < minOffers) problems.push(`${seen.size} job offers in ${waited} days (at least ${minOffers})`);
  } catch (e) {
    problems.push(
      'a career with no club failed: ' + (e.stack || e.message).split(String.fromCharCode(10)).slice(0, 4).join(' | '),
    );
  }
  return problems;
}

export function list() {
  return [
    ...files(SAVES).map((f) => ({ kind: 'release', file: f })),
    ...files(REPORTS).map((f) => ({ kind: 'report', file: f })),
  ];
}

// ---------- Command line ----------
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const args = parseArgs();
  if ('snapshot' in args) {
    const { FM } = loadSim(7);
    const { W, Season: Sea } = FM;
    W.newWorld(W.REAL_RULES);
    Sea.init();
    W.takeCharge(Object.values(FM.S.clubs).find((c) => c.comp === 'D1' && c.rep < 70).id, 'Library Manager');
    const seasons = +(args.seasons || 1);
    const start = FM.S.year;
    let guard = 2000;
    // a career that has been going a while: the seasons asked for, and a few weeks of the next
    while (guard-- > 0 && (FM.S.year < start + seasons || FM.S.day < 40)) {
      const fx = Sea.userFixture();
      if (fx && !FM.S.user.sacked) Sea.applyUserMatch(FM.quickSim(fx, !!fx.ko));
      Sea.advance(null);
      if (!W.employed() && FM.S.user.offers && FM.S.user.offers.length)
        W.takeCharge(FM.S.user.offers[0].id, 'Library Manager', false);
    }
    fs.mkdirSync(SAVES, { recursive: true });
    const name = `v${FM.VERSION}-save${FM.SAVE_VERSION}.touchline`;
    const out = path.join(SAVES, name);
    fs.writeFileSync(out, zlib.gzipSync(Buffer.from(FM.Save.pack(FM.S), 'utf8'), { level: 9 }));
    console.log(
      `Added ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB): season ${FM.S.year}, day ${FM.S.day}, ${seasons} season${seasons === 1 ? '' : 's'} played`,
    );
    process.exit(0);
  }
  if (args.add) {
    const src = String(args.add).trim();
    if (!fs.existsSync(src)) {
      console.error('No such file: ' + src);
      process.exit(1);
    }
    const dir = 'reports' in args ? REPORTS : SAVES;
    fs.mkdirSync(dir, { recursive: true });
    const t = testFile(src, { days: 0 });
    const name =
      String(args.name || '').replace(/[^\w.-]/g, '') ||
      `${'reports' in args ? 'report' : 'v'}${t.version ?? 'x'}-${path.basename(src).replace(/\.[^.]+$/, '')}`;
    const out = path.join(dir, name.replace(/\.touchline$/, '') + '.touchline');
    fs.copyFileSync(src, out);
    console.log(`Added ${path.relative(ROOT, out)}`);
    process.exit(0);
  }
  const repair = testSquadNationRepair();
  console.log(`${repair.length ? '✗' : '✓'} Squads of one foreign nation are repaired on load`);
  repair.forEach((p) => console.log('    ' + p));
  const failedWrite = await testFailedWrite();
  console.log(`${failedWrite.length ? '✗' : '✓'} A save that cannot be stored keeps the earlier one`);
  failedWrite.forEach((p) => console.log('    ' + p));
  const noClub = 'noclub' in args || !args.only ? testNoClubCareer() : [];
  console.log(`${noClub.length ? '✗' : '✓'} A career with no club opens, plays and gets offers (every league Minimal)`);
  noClub.forEach((p) => console.log('    ' + p));
  repair.push(...noClub, ...failedWrite);
  const all = list().filter((x) => !args.only || x.file.includes(String(args.only)));
  if (!all.length) {
    console.log(
      "The library is empty: add this version's save with --snapshot (and reports from the dashboard's Reports tab).",
    );
    console.log('· Saves in the library   0   real 1–');
    process.exit(1);
  }
  let good = 0;
  for (const x of all) {
    const r = testFile(x.file, { days: +(args.days || 5) });
    if (r.ok) good++;
    console.log(
      `${r.ok ? '✓' : '✗'} ${r.name} (${x.kind}; format ${r.version ?? '?'} → ${r.current ?? '?'}, ${(r.bytes / 1048576).toFixed(1)} MB${r.played != null ? `, ${r.played} days played` : ''})${
        r.report && r.report.note ? `\n    report: ${String(r.report.note).split('\n')[0].slice(0, 120)}` : ''
      }`,
    );
    for (const p of r.problems) console.log(`    ${p}`);
  }
  console.log(`\n${good}/${all.length} saves open and play on`);
  console.log(`${good === all.length ? '✓' : '✗'} Saves that open and play on   ${good}   real ${all.length}–`);
  console.log(`· Saves in the library   ${all.length}   real 1–`);
  if (good === all.length && !repair.length) console.log('All checks passed');
  process.exit(good === all.length && !repair.length ? 0 : 1);
}
