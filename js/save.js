// Saves: versioned format with step-by-step migrations, a repair pass on every load, and storage
// backends (real files in the native app, IndexedDB in the browser, localStorage as a last resort).
// Also compressed backup export/import. No DOM here, so the headless harness can test migrations.
(function () {
  const FM = window.FM,
    W = FM.W;
  const Sv = (FM.Save = {});
  Sv.SLOTS = [1, 2, 3, 4, 5]; // (three until the extra slots arrived: the save keys are per slot, so nothing else changes)
  Sv.VERSION = FM.SAVE_VERSION;
  // Saves older than this cannot be opened: format 9 renamed every club's id (the ids had been the real clubs' abbreviations), and the
  // old-to-new table is not kept in the game (it would keep the real abbreviations in it). The migrations below it are kept as they were.
  Sv.OLDEST = 9;

  const REGIONAL_RENAMES = {
    'Adriatic and Aegean Cup': 'Adriatic Cup',
    'Northern League Cup': 'Northern Cup',
    'Southeast Asian Club Cup': 'Southeast Asian Cup',
    'Gulf Club Cup': 'Gulf Cup',
    'Arab Club Cup': 'Arab Cup',
    'West African Club Cup': 'West African Cup',
    'East and Southern African Club Cup': 'East African Cup',
    'Central American Club Cup': 'Central American Cup',
    'Andean Club Cup': 'Andes Cup',
    'Atlantic Club Cup': 'Atlantic Cup',
  };
  // ---------- Migrations ----------
  // MIG[v] upgrades an unpacked state from version v to v + 1. Never edit a shipped migration:
  // add the next one and bump FM.SAVE_VERSION in core.js.
  const MIG = {
    // v7 → v8 (economy): player values are on a new scale (a top squad is worth one to two years of its club's revenue, not four
    // or five), so every value is worked out again; transfer budgets follow each club's accounts instead of its bank balance
    7(s) {
      const W = FM.W;
      if (!W || !s.players) return;
      for (const p of Object.values(s.players)) if (p.attrs) p.value = W.value(p);
      try {
        for (const c of Object.values(s.clubs || {}))
          if (c.sim === 'full' || c.sim === 'light') c.budget = Math.max(5e5, FM.Finance.budgetFor(c));
      } catch (e) {
        /* (the budgets stay as they were: the next season's are worked out from the accounts) */
      }
    },
    // v4 → v5 (mobile readiness): fill everything later v4 builds added lazily, mark old feed items read
    4(s) {
      s.settings = Object.assign({ theme: 'dark', speed: 1 }, s.settings);
      (s.news || []).forEach((n) => {
        if (n.read === undefined) n.read = true;
      });
      const u = s.user;
      const defaults = {
        promises: [],
        talks: {},
        trust: 60,
        board: { year: s.year, meetings: 0 },
        nation: null,
        ntHistory: [],
        course: null,
        pendingPrompts: [],
        shortlist: [],
        reports: {},
        knowledge: {},
        assignments: [],
        history: [],
        preseason: {},
        adviceDone: {},
        neg: {},
      };
      for (const k in defaults) if (u[k] === undefined) u[k] = defaults[k];
      if (u.tactic && u.tactic.fam == null) u.tactic.fam = 55;
    },
    // v6 → v7 (measured ability): the rating counts what the match engine rewards (D.RATE_W), so every player's ability,
    // and his market value with it, is worked out again from the same attributes
    6(s) {
      const W = FM.W;
      if (!W || !s.players) return;
      for (const p of Object.values(s.players)) {
        if (!p.attrs) continue;
        p.ca = W.calcCA(p);
        if (p.pa < p.ca) p.pa = p.ca;
        p.value = W.value(p);
      }
    },
    // v5 → v6 (long saves): slimmer retired-player records (no duplicated spells, history kept only for the greats)
    5(s) {
      s.retired = (s.retired || []).map((r) => {
        const car = r.career || {},
          spells = (r.spells || car.spells || [])
            .filter((x) => x.apps >= 10)
            .map(({ c, from, to, apps, goals }) => ({ c, from, to, apps, goals }));
        const apps = r.apps != null ? r.apps : car.apps || 0,
          goals = r.goals != null ? r.goals : car.goals || 0;
        const great = apps >= 450 || spells.some((x) => x.apps >= 200) || (r.cult || 0) >= 40;
        const out = {
          id: r.id,
          fn: r.fn,
          ln: r.ln,
          nat: r.nat,
          pos: r.pos,
          youth: r.youth,
          spells,
          apps,
          goals,
          cult: r.cult,
          derbyGoals: r.derbyGoals,
          year: r.year,
          lead: r.lead,
        };
        if (r.became) out.became = r.became;
        if (great) Object.assign(out, { great: true, traits: r.traits, history: r.history });
        return out;
      });
    },
  };
  Sv.MIGRATIONS = MIG;

  // In memory the user's tactic and their club's tactic are one object; JSON (saves, the simulation worker)
  // splits them into copies, so point the club back at the tactic the manager actually edits
  Sv.relink = function (s) {
    if (FM.Found) FM.Found.adoptGeo(s); // (a founded club plays where the club it replaced did)
    const c = s.user && s.clubs[s.user.clubId];
    if (c && s.user.tactic) c.tactic = s.user.tactic;
    return s;
  };
  // Consistency fixes on every load: references to players who have since left or retired
  // Worlds made while the lower divisions of about eighty leagues had an empty nationality mix filled their clubs with players of one
  // foreign nation (Swedish squads in Japan's regional leagues). A club in such a league where one foreign nation holds two in five
  // of the squad has those players made of the club's own nation: a new name from its pool, the passports started again. Nothing else
  // about a player changes (his id, ratings, contract and history), and a squad that is already right is not touched, so this is safe
  // to run on every load.
  Sv.repairSquadNations = function (s) {
    const W = FM.W,
      D = FM.D;
    if (!W || !D.BROKEN_MIX || !s.players || !s.clubs || !s.comps) return 0;
    const byClub = {};
    for (const p of Object.values(s.players))
      if (p.clubId && !p.retired) (byClub[p.clubId] = byClub[p.clubId] || []).push(p);
    const taken = new Set(Object.values(s.players).map((q) => `${q.fn} ${q.ln}`));
    let fixed = 0;
    for (const c of Object.values(s.clubs)) {
      const comp = s.comps[c.comp];
      if (!comp || !D.BROKEN_MIX[c.comp] || c.sim === 'nation' || c.policy || !D.NATIONS[c.nat] || comp.nat !== c.nat)
        continue;
      const sq = byClub[c.id] || [];
      const count = {};
      for (const p of sq) if (p.nat !== c.nat) count[p.nat] = (count[p.nat] || 0) + 1;
      const [nat, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0] || [];
      if (!nat || n < 0.4 * sq.length) continue;
      for (const p of sq) {
        if (p.nat !== nat) continue;
        let nm = W.rollName(c.nat, null, p.born);
        for (let t = 0; t < 40 && taken.has(`${nm.fn} ${nm.ln}`); t++) nm = W.rollName(c.nat, null, p.born);
        taken.add(`${nm.fn} ${nm.ln}`);
        Object.assign(p, { nat: c.nat, nat2: null, fn: nm.fn, ln: nm.ln });
        delete p.heritage;
        if (W.resetNationality) W.resetNationality(p);
        fixed++;
      }
    }
    return fixed;
  };
  Sv.repair = function (s) {
    Sv.relink(s);
    // a role that doesn't exist for its slot (a 4-4-2 flank was a winger's slot before wide midfielders): the slot's
    // first role instead
    const D = FM.D,
      fixRoles = (t) => {
        const slots = t && D.FORMATIONS[t.formation];
        if (!slots || !t.roles) return;
        t.roles = slots.map((sl, i) => (D.ROLES[sl.t][t.roles[i]] ? t.roles[i] : Object.keys(D.ROLES[sl.t])[0]));
      };
    for (const c of Object.values(s.clubs || {})) fixRoles(c.tactic);
    for (const c of Object.values(s.nteams || {})) fixRoles(c.tactic);
    if (s.user) {
      fixRoles(s.user.tactic);
      fixRoles(s.user.tactic2);
    }
    // calendar days have dates (midweek and weekend, days of rest): a save from before them is dated now, in its own order
    if (s.calendar && s.calendar.some((e) => e.dn === undefined) && FM.W) FM.W.dateCalendar(s.calendar, s.year);
    // squad numbers arrived later: number every club's players (existing numbers stay)
    if (s.players && FM.W) FM.W.numberAll(s.players);
    // wing-backs arrived as a position: each club's most attacking full-backs become wing-backs, as many as its
    // squad now carries (two at full-tier clubs, one at light), and free agents clearly better there (once)
    if ((s.wbPos || 0) < 2 && s.players && FM.W) {
      s.wbPos = 2;
      const gain = (p) => FM.W.calcCA(p, 'WB') - FM.W.calcCA(p, 'FB');
      const toWB = (p) => {
        p.pos = 'WB';
        (p.alt = p.alt || {}).FB = Math.max(p.alt.FB || 0, 0.92);
        p.ca = FM.W.calcCA(p); // (its value follows at the next refresh)
        if (p.pa < p.ca) p.pa = p.ca;
      };
      const byClub = {};
      for (const p of Object.values(s.players)) {
        if (p.retired || (p.pos !== 'FB' && p.pos !== 'WB')) continue;
        if (!p.clubId) {
          if (p.pos === 'FB' && gain(p) >= 2) toWB(p);
          continue;
        }
        (byClub[p.clubId] = byClub[p.clubId] || []).push(p);
      }
      for (const [id, list] of Object.entries(byClub)) {
        const c = s.clubs[id],
          want = c ? FM.W.squadWant(c).WB || 0 : 0;
        let have = list.filter((p) => p.pos === 'WB').length;
        // the best on each flank first (a left and a right wing-back), then the next best
        const cands = list.filter((x) => x.pos === 'FB' && gain(x) >= -1).sort((a, b) => gain(b) - gain(a));
        const sides = new Set(list.filter((p) => p.pos === 'WB').map((p) => FM.W.side(p)));
        const order = [
          ...cands.filter((p) => !sides.has(FM.W.side(p)) && (sides.add(FM.W.side(p)), true)),
          ...cands,
        ].filter((p, i, arr) => arr.indexOf(p) === i);
        for (const p of order) {
          if (have >= want) break;
          toWB(p);
          have++;
        }
      }
    }
    // each league's real promotion, relegation and play-off rules (Germany's relegation play-offs, two-legged
    // play-off finals): older saves take the current ones, once
    if (s.compRules !== 3 && s.comps && FM.D.LEAGUES) {
      s.compRules = 3;
      for (const l of FM.D.LEAGUES)
        if (s.comps[l.id] && s.comps[l.id].type === 'league') s.comps[l.id].rules = JSON.parse(JSON.stringify(l.rules));
    }
    // the traits added later (Engine, Clutch, Mentor ...): older players are given the ones they qualify for, up to three
    if (!s.traitsV2 && s.players && FM.W && FM.W.rollNewTraits) {
      s.traitsV2 = s.traitsV3 = 1;
      for (const p of Object.values(s.players))
        if (p.hid && p.traits && p.traits.length < 3)
          p.traits = p.traits
            .concat(FM.W.rollNewTraits(p, p.traits.slice()))
            .filter((t, i, a) => a.indexOf(t) === i)
            .slice(0, 3);
    }
    // Ambitious, Homebody and Troublemaker: once, for players with room for one
    if (!s.traitsV3 && s.players && FM.W && FM.W.rollLateTraits) {
      s.traitsV3 = 1;
      for (const p of Object.values(s.players))
        if (p.hid && p.traits && !p.retired && p.traits.length < 3)
          p.traits = FM.W.rollLateTraits(p, p.traits.slice()).slice(0, 3);
    }
    // the regional club cups have shorter names now ("Gulf Club Cup" is the Gulf Cup)
    if (s.comps)
      for (const c of Object.values(s.comps))
        if (c.type === 'continental' && REGIONAL_RENAMES[c.name]) c.name = REGIONAL_RENAMES[c.name];
    // the Continental Champions Trophy has its own id now (it shared 'CT' with the Carpathian Cup)
    if (FM.Intl && FM.Intl.renameTrophy) FM.Intl.renameTrophy(s);
    // clubs with a signing policy (Eibar: Basque players only; Andorra: Catalan): older saves get the policy
    if (!s.policyV1 && s.clubs && FM.D.CLUB_POLICY) {
      s.policyV1 = 1;
      for (const [id, c] of Object.entries(s.clubs)) if (!c.policy) c.policy = FM.D.CLUB_POLICY[id.slice(2)] || null;
    }
    // real-life club abbreviations and nicknames (the id keeps the club's code)
    if (!s.clubAbbr && s.clubs && FM.D.CLUB_INFO) {
      s.clubAbbr = 1;
      for (const [id, c] of Object.entries(s.clubs)) {
        const code = id.slice(2),
          info = FM.D.CLUB_INFO[code];
        c.short = (info && info[0]) || code.replace(/([A-Z]{3,})\d$/, '$1');
        if (info && info[1] && !c.nick) c.nick = info[1];
      }
    }
    // abbreviations come from the club's own name now (many carried the codes of its old, real-life name: CHE3, CON)
    if ((s.clubAbbr || 0) < 3 && s.clubs && FM.D.CLUB_INFO) {
      s.clubAbbr = 3;
      // (only where the club still has the name the abbreviation was made from)
      const named = new Map(FM.D.LEAGUES.flatMap((l) => FM.D[l.clubs] || []).map((r) => [r[1], r[0]]));
      for (const [id, c] of Object.entries(s.clubs)) {
        const info = FM.D.CLUB_INFO[id.slice(2)];
        if (info && info[0] && named.get(id.slice(2)) === c.name) c.short = info[0];
      }
    }
    // England's divisions were labelled D1–D4 ("D1" read as the First Division, which is D2): ENG1–ENG4
    if (s.comps && FM.D.LEAGUES)
      for (const l of FM.D.LEAGUES) {
        const c = s.comps[l.id];
        if (c && /^D\d$/.test(c.short) && l.short !== c.short) c.short = l.short;
      }
    // Catalonia and the Basque Country were once nations a world could add: they are part of Spain again (a nation of that
    // name can be made in the world editor). Players who had chosen one go back to their own nation, and its national team and
    // games are taken out.
    if (s.rules && s.rules.regionNations !== undefined) delete s.rules.regionNations;
    {
      const gone = ['CAT', 'EUS'].filter((c) => !(FM.D.NATIONS && FM.D.NATIONS[c]));
      if (s.players && gone.length)
        for (const p of Object.values(s.players)) {
          if (gone.includes(p.nat2)) p.nat2 = null;
          if (gone.includes(p.alleg)) p.alleg = undefined;
          if (gone.includes(p.nat)) p.nat = 'ESP';
        }
      if (gone.length) {
        for (const c of gone) {
          if (s.nteams) delete s.nteams['n_' + c];
          if (s.intlGames) delete s.intlGames[c];
        }
        const dead = (id) => gone.some((c) => id === 'n_' + c);
        if (s.intlLog) s.intlLog = s.intlLog.filter((g) => !dead(g.h) && !dead(g.a));
        if (s.user && dead(s.user.nation)) s.user.nation = null;
      }
    }
    // second nationalities (through family heritage) for players made before they existed
    if (s.players && FM.W && FM.D.POOL_NATS)
      for (const p of Object.values(s.players))
        if (p.heritage && p.nat2 === undefined) p.nat2 = FM.W.dualNat(p.nat, p.heritage, null);
    // birthplace, heritage countries and passports (js/citizenship.js) for players made before they existed
    if (s.players && FM.W && FM.W.migrateNationality)
      for (const p of Object.values(s.players)) FM.W.migrateNationality(p);
    Sv.repairSquadNations(s);
    // scouts made while the county-cup data overwrote the scouting regions have numbered regions: new profiles, and
    // any assignment to a region that does not exist is cleared
    if (s.staff && FM.W && FM.D.REGIONS) {
      for (const st of Object.values(s.staff))
        if (
          st.role === 'Scout' &&
          st.regions &&
          Object.keys(st.regions).some((k) => !FM.D.REGIONS[k] && !FM.D.SUBREGIONS[k])
        )
          Object.assign(st, FM.W.scoutProfile(st.nat in FM.D.NATIONS ? st.nat : 'ENG', st.ability || 12));
      if (s.user && s.user.assignments)
        s.user.assignments = s.user.assignments.filter(
          (a) => a.region == null || FM.D.REGIONS[a.region] || FM.D.SUBREGIONS[a.region],
        );
    }
    // three clubs were renamed when the name generator learned to avoid rude words ("Cabrona FC")
    if (s.clubs && FM.D.LEAGUES)
      for (const row of FM.D.LEAGUES.flatMap((l) => FM.D[l.clubs] || [])) {
        const c = s.clubs['c_' + row[1]];
        if (c && ['Cabrona FC', 'FC Unter Furtbach', 'FC Unter Neckarhafen'].includes(c.name)) {
          c.name = row[0];
          c.city = row[2];
          if (row[7] && c.stadium) c.stadium.name = row[7];
        }
      }
    // "Born Leader" duplicated the Leader trait: the personality is read from the other hidden traits now
    if (s.players && FM.W)
      for (const p of Object.values(s.players))
        if (p.personality === 'Born Leader' && p.hid) p.personality = FM.W.personality(p.hid);
    // the world ranking is a coefficient now (it was an Elo rating, 1500 for an average side)
    for (const t of Object.values(s.nteams || {}))
      if (t.coef == null && t.elo != null) {
        t.coef = Math.round(t.elo - 1000) / 10;
        delete t.elo;
      }
    // wide midfielders arrived as a position: at each club the wingers who are better suited to wide midfield
    // (less of a finisher, more stamina and passing) become LM/RM, as many as its squad now carries, one per flank first
    if (!s.wmPos && s.players && FM.W) {
      s.wmPos = 1;
      const gain = (p) => FM.W.calcCA(p, 'WM') - FM.W.calcCA(p, 'W');
      const byClub = {};
      for (const p of Object.values(s.players)) {
        if (p.retired || (p.pos !== 'W' && p.pos !== 'WM')) continue;
        if (!p.clubId) {
          if (p.pos === 'W' && gain(p) >= 1) {
            p.pos = 'WM';
            (p.alt = p.alt || {}).W = Math.max(p.alt.W || 0, 0.9);
            p.ca = FM.W.calcCA(p);
            if (p.pa < p.ca) p.pa = p.ca;
          }
          continue;
        }
        (byClub[p.clubId] = byClub[p.clubId] || []).push(p);
      }
      for (const [id, list] of Object.entries(byClub)) {
        const c = s.clubs[id],
          want = c ? FM.W.squadWant(c).WM || 0 : 0;
        let have = list.filter((p) => p.pos === 'WM').length;
        const cands = list.filter((x) => x.pos === 'W' && gain(x) >= -2).sort((a, b) => gain(b) - gain(a));
        const sides = new Set(list.filter((p) => p.pos === 'WM').map((p) => FM.W.side(p)));
        const order = [
          ...cands.filter((p) => !sides.has(FM.W.side(p)) && (sides.add(FM.W.side(p)), true)),
          ...cands,
        ].filter((p, i, arr) => arr.indexOf(p) === i);
        for (const p of order) {
          if (have >= want) break;
          p.pos = 'WM';
          (p.alt = p.alt || {}).W = Math.max(p.alt.W || 0, 0.9);
          p.ca = FM.W.calcCA(p);
          if (p.pa < p.ca) p.pa = p.ca;
          have++;
        }
      }
    }
    for (const p of Object.values(s.players || {})) {
      // a second position equal to his own (a conversion to wing-back or wide midfielder can leave one)
      if (p.alt && p.alt[p.pos] != null) {
        delete p.alt[p.pos];
        if (!Object.keys(p.alt).length) delete p.alt;
      }
      if (p.pos !== 'GK' || !p.attrs) continue;
      const h = (parseInt(String(p.id).replace(/\D/g, ''), 10) || 0) % 4;
      for (const [k, [lo, hi]] of Object.entries(FM.D.GK_OUTFIELD))
        if (p.attrs[k] > hi) p.attrs[k] = Math.min(hi, lo + h);
    }
    // every career plays by the real rules now (older saves could choose their own at the start)
    if (s.rules && !s.rules.v && FM.W.REAL_RULES) Object.assign(s.rules, FM.W.REAL_RULES, { v: 2 });
    if (s.comps && FM.Cups) FM.Cups.ensureContinentals(s);
    const u = s.user,
      has = (id) => id && s.players[id] && !s.players[id].retired;
    const T = u && u.tactic;
    if (T) {
      if (T.lineup) T.lineup = T.lineup.map((id) => (has(id) && s.players[id].clubId === u.clubId ? id : null));
      if (T.capt && !(has(T.capt) && s.players[T.capt].clubId === u.clubId)) T.capt = null;
      if (T.sp)
        for (const k in T.sp) if (T.sp[k] && !(has(T.sp[k]) && s.players[T.sp[k]].clubId === u.clubId)) T.sp[k] = null;
    }
    if (u && Array.isArray(u.shortlist)) u.shortlist = u.shortlist.filter(has);
    if (u && Array.isArray(u.viewed)) u.viewed = u.viewed.filter(has);
    if (u && u.tags) for (const id in u.tags) if (!has(id)) delete u.tags[id];
    if (Array.isArray(s.news) && s.news.length > 2 * FM.News.CAP) FM.News.trim(s);
    for (const id in s.clubs || {}) delete s.clubs[id].tradition; // (clubs no longer have a tradition)
    return s;
  };

  // ---------- Fixes to the world's data ----------
  // DATA_FIXES[n] brings a save made with world data version n to n + 1 (FM.DATA_VERSION in core.js): what the world holds changes in
  // a later release (a club's ground, a name, a place on the map held in the save) and a save already made has the old value. A fix
  // changes the AI clubs and the players nobody manages, never the club or the squad the manager has: it returns a line saying what
  // it did (shown once on opening the save), or nothing when it had nothing to change. Never edit a shipped fix: add the next one.
  Sv.DATA_FIXES = {};
  Sv.fixData = function (s) {
    const notes = [];
    let v = s.dataVer || 1;
    if (v > FM.DATA_VERSION) {
      // (made by a newer game: it opens, with the world data it came with)
      s.dataNewer = true;
      return notes;
    }
    delete s.dataNewer;
    for (; v < FM.DATA_VERSION; v++) {
      const fix = Sv.DATA_FIXES[v];
      if (fix) {
        const note = fix(s);
        if (note) notes.push(note);
      }
      s.dataVer = v + 1;
    }
    s.dataVer = FM.DATA_VERSION;
    if (notes.length) s.dataNote = notes.join(' ');
    return notes;
  };

  // Upgrade a state in place. Returns the version it started from.
  Sv.upgrade = function (s) {
    const from = s.version || 1;
    if (from < Sv.OLDEST)
      throw Object.assign(
        new Error(
          "This save is from an earlier prototype (before save format 9, when every club's id changed) and can't be opened. Start a new career — the old save is kept.",
        ),
        { code: 'too-old' },
      );
    if (from > Sv.VERSION)
      throw Object.assign(
        new Error('This save was made by a newer version of Touchline. Update the game to open it.'),
        { code: 'too-new' },
      );
    for (let v = from; v < Sv.VERSION; v++) {
      if (!MIG[v]) throw Object.assign(new Error(`No upgrade path from save version ${v}.`), { code: 'no-path' });
      MIG[v](s);
      s.version = v + 1;
    }
    Sv.repair(s);
    Sv.fixData(s);
    return from;
  };

  // ---------- Serialise ----------
  // Compact player format (attributes rounded, derived fields dropped) — much smaller saves
  Sv.pack = (s) => JSON.stringify({ ...s, players: W.packPlayers(s.players), pz: 1 });

  // ---------- A save in parts ----------
  // A long career's save is hundreds of megabytes of text: one string of it ran a computer out of memory after thirty seasons, and an
  // engine cannot hold a string much over 500 million characters at all. So the game stores it as lines, each a complete piece of JSON
  // ([key, kind, value]: 'v' the whole value, 'o' some entries of an object, 'a' some items of a list), gathered into parts of about
  // Sv.CHUNK characters: nothing ever needs the whole save as one string, writing or reading. A save from before (one JSON object) is
  // still read as it is. Players go last, so each line of them is unpacked as it arrives, with the rest of the world already there.
  Sv.HEAD = '{"tlp":1}\n';
  Sv.LINE = 1e6; // characters (a line passes it by one entry at most)
  Sv.isParts = (raw) => (Array.isArray(raw) ? raw[0] || '' : String(raw)).startsWith(Sv.HEAD);
  // opts.plain: the state as it is (what the simulation worker is sent), not with the players packed as a save keeps them
  Sv.packParts = function (s, opts) {
    const plain = !!(opts && opts.plain);
    const parts = [];
    let lines = [Sv.HEAD],
      size = Sv.HEAD.length;
    const flush = () => {
      if (lines.length) parts.push(lines.join(''));
      lines = [];
      size = 0;
    };
    const line = (key, kind, body) => {
      const text = `[${JSON.stringify(key)},"${kind}",${body}]\n`;
      if (size && size + text.length > Sv.CHUNK) flush();
      lines.push(text);
      size += text.length;
    };
    const entries = (key, kind, items) => {
      let buf = [],
        len = 0,
        wrote = false;
      const out = () => {
        line(key, kind, kind === 'a' ? `[${buf.join(',')}]` : `{${buf.join(',')}}`);
        buf = [];
        len = 0;
        wrote = true;
      };
      for (const item of items) {
        buf.push(item);
        len += item.length;
        if (len >= Sv.LINE) out();
      }
      if (buf.length || !wrote) out();
    };
    const list = function* (a) {
      for (let i = 0; i < a.length; i++) yield JSON.stringify(a[i]) ?? 'null';
    };
    const object = function* (o, form) {
      for (const k in o) {
        const text = JSON.stringify(form ? form(o[k]) : o[k]);
        if (text !== undefined) yield `${JSON.stringify(k)}:${text}`;
      }
    };
    if (!plain) line('pz', 'v', '1');
    for (const key in s) {
      if (key === 'players' || key === 'pz') continue;
      const v = s[key];
      if (Array.isArray(v)) entries(key, 'a', list(v));
      else if (v && typeof v === 'object') entries(key, 'o', object(v));
      else if (v !== undefined) line(key, 'v', JSON.stringify(v));
    }
    if (s.players) entries('players', 'o', object(s.players, plain ? null : W.packPlayer));
    flush();
    return parts;
  };
  // Each line of a save in parts, wherever the parts are cut. release: a part is let go (taken out of the list) once it is read
  const eachLine = function (parts, release, fn) {
    let rest = '';
    for (let i = 0; i < parts.length; i++) {
      const text = rest ? rest + parts[i] : parts[i];
      if (release) parts[i] = '';
      let from = 0;
      for (let end = text.indexOf('\n'); end >= 0; end = text.indexOf('\n', from)) {
        fn(text.slice(from, end));
        from = end + 1;
      }
      rest = text.slice(from);
    }
    if (rest) fn(rest);
  };
  // The object a save holds, in either form (players still packed when the save keeps them so). opts.players(state, entries): takes the
  // players of a save in parts line by line, in place of keeping them as they are
  Sv.parse = function (raw, opts) {
    if (!Sv.isParts(raw)) return JSON.parse(Array.isArray(raw) ? raw.join('') : raw);
    const out = {};
    let first = true;
    eachLine(Array.isArray(raw) ? raw : [raw], opts && opts.release, (text) => {
      if (first) return void (first = false); // (the head)
      const [key, kind, value] = JSON.parse(text);
      if (kind === 'v') out[key] = value;
      else if (kind === 'a') {
        const a = out[key] || (out[key] = []);
        for (const x of value) a.push(x);
      } else if (key === 'players' && opts && opts.players) {
        opts.players(out, value);
      } else Object.assign(out[key] || (out[key] = {}), value);
    });
    return out;
  };

  // Parse, unpack and upgrade. Returns { state, from }.
  // opts.world: a prepared world (no manager yet) rather than a career, so it has no user
  Sv.unpack = function (raw, opts) {
    const fromText = typeof raw === 'string' || Array.isArray(raw);
    let st = raw;
    if (fromText) {
      const inParts = Sv.isParts(raw);
      const before = FM.S;
      try {
        st = Sv.parse(raw, {
          release: Array.isArray(raw) && !!(opts && opts.holder),
          players: inParts
            ? (state, entries) => {
                FM.S = state; // (a player is unpacked with the save's own date)
                if (!state.pz) return void Object.assign(state.players || (state.players = {}), entries);
                const into = state.players || (state.players = {});
                for (const id in entries) into[id] = W.unpackPlayer(entries[id]);
              }
            : null,
        });
      } finally {
        FM.S = before;
      }
      if (inParts) delete st.pz;
    }
    raw = null; // (the text is not needed again; a caller that gave it in opts.holder lets go of it too, so a big save is not in memory three times over)
    if (opts && opts.holder) opts.holder.raw = null;
    if (!st || typeof st !== 'object' || !st.players || !st.clubs || (!st.user && !(opts && opts.world)))
      throw Object.assign(new Error('That file is not a Touchline save.'), { code: 'invalid' });
    // Unpacking recomputes ages and values from the save's own date, so it runs with this state current
    const prev = FM.S;
    FM.S = st;
    try {
      if (st.pz) {
        st.players = W.unpackPlayers(st.players, fromText); // (opened from text: the packed players are let go as they are unpacked, so the two forms are not in memory together)
        delete st.pz;
      }
      const from = Sv.upgrade(st);
      return { state: st, from };
    } finally {
      FM.S = prev;
    }
  };
  Sv.meta = (S) => {
    const c = S.clubs[S.user.clubId] || {
      id: null,
      name: `${S.user.name} (out of work)`,
      short: '—',
      colors: ['#1b2533', '#0c1118'],
    };
    return {
      club: { id: c.id, name: c.name, short: c.short, colors: c.colors },
      year: S.year,
      day: S.day,
      name: S.user.name,
      version: S.version,
      saved: Date.now(),
    };
  };

  // ---------- Storage backends ----------
  const KEY = (n) => 'touchline.save.' + n;
  const META = (n) => 'touchline.meta.' + n;
  const BACKUP = (n) => 'touchline.backup.' + n;
  Sv.KEY = KEY;
  Sv.META = META;
  const ls = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
        return true;
      } catch (e) {
        return false;
      }
    },
    del: (k) => {
      try {
        localStorage.removeItem(k);
      } catch (e) {}
    },
  };
  Sv.ls = ls;

  // IndexedDB refuses one value over about 127 MiB (Chrome: "The serialized keys and/or value are too large"), and the save of a big
  // world is that size (text with accents counts two bytes a character). Before this, such a save aborted without a word, the
  // write never finished, and the slot read back empty. A long value is kept as chunks (k#c0, k#c1 ...) with a small manifest
  // under k, all in one transaction, so a save is stored whole or not at all.
  Sv.CHUNK = 12e6; // characters (24 MB at most)
  Sv.splitValue = (v) =>
    Array.isArray(v)
      ? v // (already in parts)
      : typeof v === 'string' && v.length > Sv.CHUNK
        ? Array.from({ length: Math.ceil(v.length / Sv.CHUNK) }, (_, i) => v.slice(i * Sv.CHUNK, (i + 1) * Sv.CHUNK))
        : null;
  const lengthOf = (v) => (Array.isArray(v) ? v.reduce((n, p) => n + p.length, 0) : v.length);
  Sv.lengthOf = lengthOf;
  const IDB = {
    kind: 'idb',
    open() {
      if (IDB._p) return IDB._p;
      IDB._p = new Promise((res, rej) => {
        try {
          const r = indexedDB.open('touchline', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('saves');
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        } catch (e) {
          rej(e);
        }
      });
      return IDB._p;
    },
    async raw(k) {
      const db = await IDB.open();
      return new Promise((res, rej) => {
        const t = db.transaction('saves', 'readonly');
        const q = t.objectStore('saves').get(k);
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      });
    },
    // how many chunks the value under k is kept in (0: it is kept whole)
    async chunks(k) {
      const v = await IDB.raw(k);
      return v && typeof v === 'object' && v.chunks > 0 ? v.chunks : 0;
    },
    async put(k, v) {
      const db = await IDB.open();
      const parts = Sv.splitValue(v),
        old = await IDB.chunks(k);
      return new Promise((res, rej) => {
        const t = db.transaction('saves', 'readwrite'),
          os = t.objectStore('saves');
        if (parts) {
          parts.forEach((p, i) => os.put(p, k + '#c' + i));
          os.put({ chunks: parts.length }, k);
        } else os.put(v, k);
        for (let i = parts ? parts.length : 0; i < old; i++) os.delete(k + '#c' + i); // (a longer save before this one)
        t.oncomplete = () => res(true);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error('The browser did not store the save.'));
      });
    },
    async getParts(k) {
      const v = await IDB.raw(k);
      if (!(v && typeof v === 'object' && v.chunks > 0)) return typeof v === 'string' ? [v] : null;
      const parts = await Promise.all(Array.from({ length: v.chunks }, (_, i) => IDB.raw(k + '#c' + i)));
      return parts.every((p) => typeof p === 'string') ? parts : null; // (a part missing: nothing, not half a save)
    },
    async get(k) {
      const parts = await IDB.getParts(k);
      return parts ? parts.join('') : null;
    },
    async del(k) {
      const db = await IDB.open(),
        n = await IDB.chunks(k);
      return new Promise((res) => {
        const t = db.transaction('saves', 'readwrite'),
          os = t.objectStore('saves');
        os.delete(k);
        for (let i = 0; i < n; i++) os.delete(k + '#c' + i);
        t.oncomplete = () => res(true);
        t.onerror = () => res(false);
        t.onabort = () => res(false);
      });
    },
  };

  // Native app: one file per key in the app's private data folder. Written to a temp file first and
  // renamed, so a crash mid-write never leaves a half-written save.
  const FILES = {
    kind: 'files',
    fs: () => window.Capacitor.Plugins.Filesystem,
    path: (k) => `saves/${k}.json`,
    // A save of a big world is 65 MB of text: sent to the file plugin as text it is escaped and copied on the way (a phone ran out of room, and the
    // write never finished, with no word). It is stored compressed (about 13 MB, as base64) in a .gz file; a file from before is still read.
    async put(k, v) {
      const F = FILES.fs(),
        path = FILES.path(k),
        gz = path + '.gz',
        tmp = gz + '.tmp';
      let data = null,
        size = 0;
      if (lengthOf(v) > 1e6 && typeof CompressionStream !== 'undefined') {
        const bytes = await Sv.gzip(v);
        size = bytes.length;
        let b = '';
        for (let i = 0; i < bytes.length; i += 0x8000)
          b += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        data = btoa(b);
      }
      if (data === null) {
        // (small: a summary, or no compression here): plain text as before
        const text = Array.isArray(v) ? v.join('') : v;
        await F.writeFile({ path: path + '.tmp', data: text, directory: 'DATA', encoding: 'utf8', recursive: true });
        try {
          await F.deleteFile({ path, directory: 'DATA' });
        } catch (e) {
          /* first write */
        }
        await F.rename({ from: path + '.tmp', to: path, directory: 'DATA', toDirectory: 'DATA' });
        try {
          await F.deleteFile({ path: gz, directory: 'DATA' });
        } catch (e) {}
        return true;
      }
      await F.writeFile({ path: tmp, data, directory: 'DATA', recursive: true });
      // (the new file is checked before the old one is touched: a write that ran out of room leaves a short file, and the old save stays)
      if (F.stat) {
        const st = await F.stat({ path: tmp, directory: 'DATA' });
        if (st && typeof st.size === 'number' && st.size !== size) {
          try {
            await F.deleteFile({ path: tmp, directory: 'DATA' });
          } catch (e) {}
          throw new Error('The device did not store the whole save (is its storage full?). The earlier save is kept.');
        }
      }
      try {
        await F.deleteFile({ path: gz, directory: 'DATA' });
      } catch (e) {
        /* first write */
      }
      await F.rename({ from: tmp, to: gz, directory: 'DATA', toDirectory: 'DATA' });
      try {
        await F.deleteFile({ path, directory: 'DATA' }); // (the older plain-text copy is stale now)
      } catch (e) {}
      return true;
    },
    async get(k) {
      const parts = await FILES.getParts(k);
      return parts ? parts.join('') : null;
    },
    async getParts(k) {
      const F = FILES.fs(),
        path = FILES.path(k);
      // (the finished file, then one left behind by a write that was cut off between the old file going and the new one being named)
      for (const p of [path + '.gz', path + '.gz.tmp']) {
        try {
          const b64 = (await F.readFile({ path: p, directory: 'DATA' })).data;
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const parts = await Sv.gunzipParts(bytes);
          if (parts.length) return parts;
        } catch (e) {
          /* not there, or cut short: the next one */
        }
      }
      for (const p of [path, path + '.tmp']) {
        try {
          return [(await F.readFile({ path: p, directory: 'DATA', encoding: 'utf8' })).data];
        } catch (e) {
          /* try next */
        }
      }
      return null;
    },
    async del(k) {
      const F = FILES.fs(),
        path = FILES.path(k);
      for (const p of [path, path + '.tmp', path + '.gz', path + '.gz.tmp']) {
        try {
          await F.deleteFile({ path: p, directory: 'DATA' });
        } catch (e) {}
      }
      return true;
    },
  };

  Sv.native = () =>
    !!(
      window.Capacitor &&
      window.Capacitor.isNativePlatform &&
      window.Capacitor.isNativePlatform() &&
      window.Capacitor.Plugins &&
      window.Capacitor.Plugins.Filesystem
    );
  Sv.store = () => (Sv.native() ? FILES : IDB);
  Sv.backend = () =>
    Sv.native()
      ? 'Device storage (files)'
      : typeof indexedDB !== 'undefined'
        ? 'Browser storage (IndexedDB)'
        : 'Browser storage (basic)';

  // Writes are queued so two saves in quick succession can never interleave
  let queue = Promise.resolve();
  Sv.pending = 0;
  // packed: an already-packed save string for S (the simulation worker prepares one)
  // Sv.last: how long the last write took, in ms: packing (null when the text came ready) and storing (the app compresses there too)
  Sv.last = null;
  Sv.write = function (slot, S, packed) {
    const began = Date.now();
    const json = packed || Sv.packParts(S);
    const size = lengthOf(json);
    const pack = packed ? null : Date.now() - began;
    const m0 = Sv.meta(S),
      prev = Sv.metaOf(slot);
    if (prev && prev.label) m0.label = prev.label; // (the name the player gave the save stays through every save)
    m0.size = size; // (characters of text: the load list shows it, so a player can see what a slot weighs)
    const meta = JSON.stringify(m0);
    const stored = () => {
      ls.set(META(slot), meta);
      ls.set('touchline.last', String(slot));
    };
    Sv.pending++;
    const job = queue.then(async () => {
      const st = Sv.store();
      const from = Date.now(); // (after any write queued ahead of this one)
      const timed = () => (Sv.last = { pack, store: Date.now() - from, size });
      try {
        await st.put(KEY(slot), json);
        await st.put(META(slot), meta);
        ls.del(KEY(slot)); // an old localStorage copy is now stale
        stored();
        timed();
        return true;
      } catch (e) {
        // No IndexedDB (private mode) or the file write failed: fall back to localStorage
        if (size < 1e7 && ls.set(KEY(slot), Array.isArray(json) ? json.join('') : json)) {
          stored();
          timed();
          return true;
        }
        throw e;
      } finally {
        Sv.pending--;
      }
    });
    queue = job.catch(() => {});
    return job;
  };
  // The save in a slot as the parts it is kept in (what loading and exporting use: no step joins a long save into one string)
  Sv.readParts = async function (slot) {
    // (a copy in localStorage is only there when the store refused the last write, and every write that the store takes removes it: so it is
    // the newer one, and is read first)
    const local = ls.get(KEY(slot));
    let parts = local ? [local] : null;
    if (!parts)
      try {
        parts = await Sv.store().getParts(KEY(slot));
      } catch (e) {}
    if (!parts && Sv.native()) {
      try {
        parts = await IDB.getParts(KEY(slot));
      } catch (e) {}
    }
    return parts || null;
  };
  // The same as one string (for the tools and tests)
  Sv.read = async function (slot) {
    const parts = await Sv.readParts(slot);
    return parts ? parts.join('') : null;
  };
  Sv.remove = async function (slot) {
    ls.del(KEY(slot));
    ls.del(META(slot));
    const st = Sv.store();
    await Promise.all([st.del(KEY(slot)), st.del(META(slot)), st.del(BACKUP(slot))].map((p) => p.catch(() => {})));
  };
  // Keep the pre-upgrade save, in case a migration ever gets something wrong (readBackup and remove complete the
  // storage API for a future restore / delete-slot screen)
  Sv.keepBackup = (slot, raw) =>
    Sv.store()
      .put(BACKUP(slot), raw)
      .catch(() => {});
  Sv.readBackup = (slot) =>
    Sv.store()
      .get(BACKUP(slot))
      .catch(() => null);

  // Title-screen summaries are read synchronously from localStorage. The native app rebuilds that cache
  // from its files at start-up (the OS may clear WebView storage, but never the app's own files).
  Sv.metaOf = function (n) {
    try {
      const m = ls.get(META(n));
      if (m) return JSON.parse(m);
      const raw = ls.get(KEY(n));
      if (!raw) return null;
      const s = Sv.parse(raw),
        c = s.clubs[s.user.clubId];
      return { club: c, year: s.year, day: s.day, name: s.user.name, version: s.version };
    } catch (e) {
      return null;
    }
  };
  // Give a save a name of your own (empty: none, the club and year show again); the save itself is untouched
  Sv.rename = async function (slot, label) {
    const m = Sv.metaOf(slot);
    if (!m) return false;
    const text = String(label || '')
      .trim()
      .slice(0, 40);
    if (text) m.label = text;
    else delete m.label;
    const meta = JSON.stringify(m);
    ls.set(META(slot), meta);
    try {
      await Sv.store().put(META(slot), meta);
    } catch (e) {}
    return true;
  };
  Sv.syncMeta = async function () {
    if (!Sv.native()) return;
    for (const n of Sv.SLOTS) {
      try {
        const m = await FILES.get(META(n));
        if (m) ls.set(META(n), m);
        else if (!(await FILES.get(KEY(n)))) ls.del(META(n));
      } catch (e) {}
    }
  };

  // ---------- Backup export / import ----------
  // A .touchline file is the packed save, gzip-compressed when the browser can (about 5× smaller)
  Sv.gzip = async function (str) {
    const pieces = Array.isArray(str) ? str : [str];
    if (typeof CompressionStream === 'undefined') return new Uint8Array(await new Blob(pieces).arrayBuffer());
    const cs = new Blob(pieces).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(cs).arrayBuffer());
  };
  Sv.gunzip = async function (bytes) {
    if (!(bytes[0] === 0x1f && bytes[1] === 0x8b)) return new TextDecoder().decode(bytes);
    if (typeof DecompressionStream === 'undefined')
      throw Object.assign(new Error("This device can't open compressed backups."), { code: 'no-gzip' });
    const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(ds).text();
  };
  // The text of a file in parts (a long career's is too big to open as one string)
  Sv.gunzipParts = async function (bytes) {
    let stream = new Blob([bytes]).stream();
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined')
        throw Object.assign(new Error("This device can't open compressed backups."), { code: 'no-gzip' });
      stream = stream.pipeThrough(new DecompressionStream('gzip'));
    }
    const reader = stream.getReader(),
      decoder = new TextDecoder(),
      parts = [];
    let buf = [],
      size = 0;
    const flush = () => {
      if (size) parts.push(buf.join(''));
      buf = [];
      size = 0;
    };
    for (;;) {
      const { value, done } = await reader.read();
      const text = done ? decoder.decode() : decoder.decode(value, { stream: true });
      if (text) {
        buf.push(text);
        size += text.length;
        if (size >= Sv.CHUNK) flush();
      }
      if (done) break;
    }
    flush();
    return parts;
  };
  // report: what a problem report adds to the file (the player's note, the version details, the part of the game it was about) as a
  // "report" section after the save; opening the file as a backup ignores it, and the developer dashboard's report inspector reads it
  Sv.exportFile = async function (slot, report) {
    const raw = await Sv.readParts(slot);
    const m = Sv.metaOf(slot);
    if (!raw) throw new Error('Nothing saved in that slot yet.');
    if (report) {
      if (Sv.isParts(raw)) raw.push(`["report","v",${JSON.stringify(report)}]\n`);
      else {
        const end = raw.length - 1;
        raw[end] = raw[end].replace(/\}\s*$/, ',"report":' + JSON.stringify(report) + '}');
      }
    }
    const bytes = await Sv.gzip(raw);
    const slug = (m && m.club ? m.club.name : 'career')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return { bytes, name: `touchline-${slug}-${m ? m.year : ''}.touchline`, type: 'application/octet-stream' };
  };
  // Returns the upgraded state (throws with a readable message on a bad file)
  Sv.importBytes = async function (bytes) {
    let parts;
    try {
      parts = await Sv.gunzipParts(bytes);
    } catch (e) {
      throw e.code ? e : new Error('That file could not be read.');
    }
    let res;
    try {
      res = Sv.unpack(parts, { holder: {} });
    } catch (e) {
      if (e.code) throw e;
      throw new Error('That file is not a Touchline save.');
    }
    delete res.state.report; // (a problem report is a backup with a note after it)
    FM.U.cleanDeep(res.state); // (a backup somebody else made: its names and notes are cleaned once, as it comes in)
    return res;
  };
})();
