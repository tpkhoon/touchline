// @ts-check
// The media: five outlets with voices of their own cover your club. After every match, big signing, sale and season they
// print a headline in their own register, and each keeps a view of you (-100 to 100) that moves with results at its own
// speed: the tabloid swings fast and hunts for a crisis, the broadsheet weighs a run of games, the local paper is on your
// side, the television panel argues about the tactics, the radio phone-in is the fans on a bad night. Together their
// mood is the pressure on the club: a hostile press wears down the board's confidence and the fans' patience a little
// every match, a friendly one props them up. It builds on the story feed (FM.Stories) and the press conferences.
//
// State is S.media, made on first use (older saves have none). Choices of wording come from a hash of the match and the
// day, not from random numbers, so nothing here changes how the rest of the world plays out.
(function () {
  const FM = window.FM,
    D = FM.D,
    W = FM.W,
    U = FM.U;
  const M = (FM.Media = /** @type {any} */ ({}));

  // The outlets. vol: how fast their view of you moves; base: where it settles when nothing happens.
  M.OUTLETS = {
    tabloid: {
      name: 'The Daily Roar',
      kind: 'Tabloid',
      icon: 'newspaper',
      vol: 1.6,
      base: -8,
      line: 'Looks for a crisis. Quick to turn on you and quick to forgive.',
    },
    paper: {
      name: 'The Chronicle',
      kind: 'Broadsheet',
      icon: 'newspaper',
      vol: 0.6,
      base: 0,
      line: 'Weighs a run of games, not one. Hard to win over, hard to lose.',
    },
    local: {
      name: null,
      kind: 'Local paper',
      icon: 'houses',
      vol: 0.5,
      base: 18,
      line: 'Your own town’s paper: on your side, and sorry when you lose.',
    },
    tv: {
      name: 'Touchline Tonight',
      kind: 'Television',
      icon: 'tv',
      vol: 1.0,
      base: 0,
      line: 'A panel that argues about your tactics and picks sides.',
    },
    radio: {
      name: 'Radio Terrace',
      kind: 'Phone-in',
      icon: 'radio',
      vol: 1.3,
      base: -4,
      line: 'The fans on the line: loud, fair-weather, and mostly right.',
    },
  };
  M.name = (id, club) => (id === 'local' ? `${(club || W.userClub() || {}).city || 'The'} Echo` : M.OUTLETS[id].name);
  M.order = ['tabloid', 'paper', 'local', 'tv', 'radio'];

  // ---------- State ----------
  M.state = function () {
    const S = FM.S;
    if (!S.media) {
      S.media = {
        att: Object.fromEntries(M.order.map((k) => [k, M.OUTLETS[k].base])),
        run: { w: 0, d: 0, l: 0, unbeaten: 0, winless: 0 },
        last: {},
        pundits: [],
      };
      // three regular pundits: made from fixed name lists, not dice, so nothing else in the world is disturbed
      const N = D.NATIONS.ENG;
      ['sensible', 'contrarian', 'hothead'].forEach((style, i) =>
        S.media.pundits.push({
          name: `${N.fn[(i * 7 + 3 + (S.year % 5)) % N.fn.length]} ${N.ln[(i * 11 + 5) % N.ln.length]}`,
          style,
        }),
      );
    }
    return S.media;
  };
  const hash = (s) => {
    let h = 2166136261;
    for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  const pick = (arr, seed) => arr[hash(seed) % arr.length];
  M.mood = function () {
    const a = M.state().att;
    return Math.round(M.order.reduce((t, k) => t + a[k] * (k === 'tabloid' ? 1.2 : k === 'paper' ? 1.2 : 1), 0) / 5.4);
  };
  M.moodLabel = (v) =>
    v >= 45 ? 'Adoring' : v >= 20 ? 'Friendly' : v > -15 ? 'Neutral' : v > -40 ? 'Critical' : 'Hostile';
  // The pull on the club each match: -1 (hostile) to +1 (adoring)
  M.pressure = () => U.clamp(M.mood() / 60, -1, 1);
  M.view = (id) => {
    const v = M.state().att[id];
    return v >= 45
      ? 'Adores you'
      : v >= 20
        ? 'Likes you'
        : v > -15
          ? 'Undecided'
          : v > -40
            ? 'Sceptical'
            : 'Against you';
  };

  // ---------- Press conference questions ----------
  // More questions for the press conference (FM.Stories.pressQuestion mixes them with the ones in stories.js). Each takes your
  // club and returns { body, pid?, choices: [{ label, fx, reply }] } or null when it does not fit the moment. Answers move
  // squad morale (morale), the young players (youth), the fans, the board and one player (player, with pid); several have a
  // risky answer that pays or costs by the club's situation.
  const squadOf = (c) => W.squad(c.id).filter((p) => !p.team);
  const lastN = (c, n) => (c.recent || []).slice(-n);
  const inTable = (c) => {
    const comp = FM.S.comps[c.comp];
    return comp && comp.table[c.id] && comp.table[c.id].p >= 6
      ? { pos: W.position(c.id), n: W.rivalsOf(comp, c.id).length }
      : null;
  };
  M.PRESS_BANK = [
    // injuries
    (c) => {
      const out = squadOf(c).filter((p) => p.inj);
      if (out.length < 3) return null;
      return {
        body: `${U.plural(out.length, 'player')} are injured. Is the training load too heavy?`,
        choices: [
          { label: 'Just bad luck', fx: { morale: 1, board: -1 }, reply: 'The medical staff are relieved to hear it.' },
          {
            label: 'We are looking at it',
            fx: { board: 2 },
            reply: 'A sensible answer. The board like a manager who reviews things.',
          },
          { label: 'Rotation was needed', fx: { fans: -2, morale: -1 }, reply: 'Some fans hear an excuse.' },
        ],
      };
    },
    (c) => {
      const p = squadOf(c)
        .filter((q) => q.inj && q.ca >= 70)
        .sort((a, b) => b.value - a.value)[0];
      if (!p) return null;
      return {
        body: `How long will ${W.name(p)} be out, and can you cope without him?`,
        pid: p.id,
        choices: [
          {
            label: 'We have the depth',
            fx: { morale: 2, player: -2 },
            reply: `The squad take it as a challenge; ${W.short(p)} feels a little replaceable.`,
          },
          {
            label: 'He is a huge miss',
            fx: { player: 5, fans: -1 },
            reply: `${W.short(p)} is touched. The fans start to worry.`,
          },
          { label: 'No timescale yet', fx: { board: 1 }, reply: 'Safe. The rumours fill the gap.' },
        ],
      };
    },
    // contracts and transfers
    (c) => {
      const p = squadOf(c)
        .filter((q) => !q.loan && q.contract <= FM.S.year && q.ca >= 66)
        .sort((a, b) => b.ca - a.ca)[0];
      if (!p) return null;
      return {
        body: `${W.name(p)}'s contract is running down. Will he sign a new one?`,
        pid: p.id,
        choices: [
          { label: 'We want him to stay', fx: { player: 5, fans: 2 }, reply: `${W.short(p)} likes being wanted.` },
          { label: 'Talks are private', fx: { board: 1 }, reply: 'The papers fill the silence themselves.' },
          {
            label: 'Every player is replaceable',
            fx: { player: -7, board: 2, morale: -1 },
            reply: 'The dressing room hears that too.',
          },
        ],
      };
    },
    (c) => {
      if (!FM.Season.windowOpen() || (c.budget || 0) < 5e6) return null;
      return {
        body: 'The window is open. Are you going to spend, or are you happy with the squad?',
        choices: [
          {
            label: 'We will strengthen',
            fx: { fans: 4, board: -1 },
            reply: 'The fans want names. The board want a figure.',
          },
          {
            label: 'Happy with what we have',
            fx: { morale: 2, fans: -2 },
            reply: 'The players feel trusted. Some supporters feel short-changed.',
          },
          { label: 'Only the right player', fx: { board: 2 }, reply: 'Disciplined. Exactly the board line.' },
        ],
      };
    },
    (c) => {
      const old = squadOf(c)
        .filter((q) => W.age(q) >= 34 && q.ca >= 68)
        .sort((a, b) => b.ca - a.ca)[0];
      if (!old) return null;
      return {
        body: `${W.name(old)} is ${W.age(old)} and still playing. How long can he go on?`,
        pid: old.id,
        choices: [
          {
            label: 'As long as he performs',
            fx: { player: 3, board: 1 },
            reply: `${W.short(old)} is happy to hear it.`,
          },
          { label: 'He has earned a say', fx: { player: 5, morale: 1 }, reply: 'The senior players nod along.' },
          {
            label: 'We are planning for life after him',
            fx: { player: -5, youth: 2 },
            reply: 'Honest, and it stings a little.',
          },
        ],
      };
    },
    // form
    (c) => {
      const r = lastN(c, 5);
      if (r.length < 5 || r.some((x) => x === 0)) return null;
      return {
        body: `Unbeaten in ${r.length}. What is the secret?`,
        choices: [
          {
            label: 'The work on the training ground',
            fx: { morale: 3, board: 1 },
            reply: 'The staff get the credit they wanted.',
          },
          { label: 'The players', fx: { morale: 4 }, reply: 'The squad glow.' },
          {
            label: 'Do not mention it, you will jinx it',
            fx: { fans: 3 },
            reply: 'The fans laugh. They are all doing it too.',
          },
        ],
      };
    },
    (c) => {
      const r = lastN(c, 4);
      if (r.length < 4 || r.some((x) => x === 1)) return null;
      return {
        body: 'No win in four. Where is the problem?',
        choices: [
          {
            label: 'In front of goal',
            fx: { morale: -1, board: 1 },
            reply: 'The forwards hear it in the dressing room.',
          },
          {
            label: 'It is on me',
            fx: { board: 3, fans: 2, morale: 1 },
            reply: 'The squad respect you taking the heat.',
          },
          { label: 'We are unlucky', fx: { fans: -3 }, reply: 'Luck is not what the fans want to hear about.' },
        ],
      };
    },
    (c) => {
      const t = inTable(c);
      if (!t || t.pos > 3) return null;
      return {
        body: `${U.ordinal(t.pos)} in the table. Is this a title challenge?`,
        choices: [
          {
            label: 'Yes, we are in it',
            fx: { fans: 6, morale: 3, board: -2 },
            reply: 'The ambition thrills the fans. The board hear a promise.',
          },
          {
            label: 'Let us see in May',
            fx: { board: 2, morale: 1 },
            reply: 'Measured. Nobody can quote it back at you.',
          },
          { label: 'Ask me after the next game', fx: { fans: 1 }, reply: 'The press have their headline anyway.' },
        ],
      };
    },
    (c) => {
      const t = inTable(c);
      if (!t || t.pos <= t.n - 3 || t.n < 10) return null;
      return {
        body: 'You are in the bottom three. Is this a relegation fight?',
        choices: [
          {
            label: 'We will fight',
            fx: { fans: 4, morale: 2, board: -1 },
            reply: 'The fans love the honesty and the fight.',
          },
          {
            label: 'We are better than this table',
            fx: { board: 1, morale: 2 },
            reply: 'The players agree. The table does not.',
          },
          { label: 'I will not use that word', fx: { fans: -2 }, reply: 'The press use it for you.' },
        ],
      };
    },
    // rivalry
    (c) => {
      if (!c.rival || !FM.S.clubs[c.rival]) return null;
      const r = FM.S.clubs[c.rival];
      return {
        body: `${r.name} are your rivals. How much does ${c.derby ? U.theName(c.derby) : 'the derby'} mean to you?`,
        choices: [
          {
            label: 'Everything',
            fx: { fans: 6, morale: 2, board: -1 },
            reply: 'The supporters roar. The opposition pin it on the wall.',
          },
          {
            label: 'Three points like any other',
            fx: { board: 2, fans: -1 },
            reply: 'The fans want more heart; the board want less noise.',
          },
          {
            label: 'Respect them, beat them',
            fx: { fans: 3, board: 1 },
            reply: 'A measured line, the right side of the rivalry.',
          },
        ],
      };
    },
    // youth
    (c) => {
      const kids = squadOf(c).filter((q) => W.age(q) <= 21);
      if (kids.length < 5) return null;
      return {
        body: `You have ${kids.length} young players in the squad. Is this a youth-first club?`,
        choices: [
          {
            label: 'Yes, they are the future',
            fx: { youth: 4, fans: 2, board: 1 },
            reply: 'The youngsters walk taller; the academy staff smile.',
          },
          { label: 'The best play, whatever age', fx: { morale: 2 }, reply: 'Clear, and the senior players like it.' },
          {
            label: 'Do not rush them',
            fx: { youth: 1, board: 1 },
            reply: 'Cautious, as expected from a careful manager.',
          },
        ],
      };
    },
    (c) => {
      const p = squadOf(c)
        .filter((q) => W.age(q) <= 20 && q.pa >= 78 && q.season.apps <= 2)
        .sort((a, b) => b.pa - a.pa)[0];
      if (!p) return null;
      return {
        body: `Why is ${W.name(p)} not getting any minutes?`,
        pid: p.id,
        choices: [
          {
            label: 'His time will come',
            fx: { player: 2, youth: 1 },
            reply: `${W.short(p)} takes the hint, patiently.`,
          },
          { label: 'He has to earn it', fx: { player: -3, morale: 1 }, reply: 'The senior players like that line.' },
          {
            label: 'Give him a game soon',
            fx: { player: 5, youth: 2, morale: -1 },
            reply: `${W.short(p)} is delighted. Others expect to be asked too.`,
          },
        ],
      };
    },
    // scorers
    (c) => {
      const p = squadOf(c)
        .filter((q) => q.season && q.season.goals >= 8)
        .sort((a, b) => b.season.goals - a.season.goals)[0];
      if (!p) return null;
      return {
        body: `${W.name(p)} has ${U.plural(p.season.goals, 'goal')}. Could he be the league's top scorer?`,
        pid: p.id,
        choices: [
          { label: 'Why not?', fx: { player: 5, fans: 2 }, reply: `${W.short(p)} sees the chance.` },
          { label: 'It is a team effort', fx: { morale: 3 }, reply: 'The team share the credit.' },
          {
            label: 'Let him keep his feet on the ground',
            fx: { player: 1, board: 1 },
            reply: 'Sensible. And a little dry.',
          },
        ],
      };
    },
    // board and supporters
    (c) => {
      if ((c.boardConf ?? 60) < 40 || (c.boardConf ?? 60) >= 58) return null;
      return {
        body: 'Will the board back you with money in the next window?',
        choices: [
          {
            label: 'We have their trust',
            fx: { board: -1, fans: 2 },
            reply: 'Brave. The chairman will read it twice.',
          },
          { label: 'Those talks are private', fx: { board: 1 }, reply: 'Discreet. The papers decide what that means.' },
          {
            label: 'I will manage with what I have',
            fx: { board: 3, morale: -1 },
            reply: 'The board like it; the squad wanted a signal.',
          },
        ],
      };
    },
    (c) => {
      if ((c.fanMood ?? 60) >= 35) return null;
      return {
        body: 'There are boos and empty seats. What do you say to the supporters?',
        choices: [
          { label: 'They have every right', fx: { fans: 5, board: -1 }, reply: 'They respect you for not hiding.' },
          { label: 'Stick with us', fx: { fans: 3, morale: 2 }, reply: 'A plea, taken kindly by some.' },
          {
            label: 'The noise hurts the players',
            fx: { fans: -5, morale: 1 },
            reply: 'That goes down badly in the stands.',
          },
        ],
      };
    },
    (c) => {
      if ((c.fanMood ?? 60) < 78) return null;
      return {
        body: 'The fans adore you. Does that put extra pressure on the team?',
        choices: [
          { label: 'It is a privilege', fx: { fans: 3, morale: 2 }, reply: 'It goes down very well.' },
          {
            label: 'Pressure is for others',
            fx: { fans: 4, board: -1 },
            reply: 'A confident line. Expectations rise with it.',
          },
          { label: 'We have not won anything yet', fx: { board: 2 }, reply: 'Down to earth. The board nod.' },
        ],
      };
    },
    // the press
    (c) => {
      if (M.mood() > -25) return null;
      return {
        body: 'The papers are calling for change. How do you answer them?',
        choices: [
          { label: 'I do not read them', fx: { fans: 1 }, reply: 'Of course you do. The papers say so.' },
          {
            label: 'They are entitled to an opinion',
            fx: { board: 2, fans: 1 },
            reply: 'A calm answer; the tone softens a little.',
          },
          {
            label: 'They have never played the game',
            fx: { fans: 3, board: -2 },
            reply: 'The fans love it. The tabloid sharpens its pen.',
          },
        ],
      };
    },
    (c) => {
      if (M.mood() < 20) return null;
      return {
        body: 'The press have been kind to you lately. Is that a danger?',
        choices: [
          { label: 'Praise is cheap', fx: { board: 2 }, reply: 'Hard to argue with. They like you for it.' },
          { label: 'I am grateful', fx: { fans: 2, morale: 1 }, reply: 'Warmth is returned.' },
          { label: 'Wait until we lose', fx: { fans: 1 }, reply: 'The headline writes itself.' },
        ],
      };
    },
    (c) => {
      const p = FM.S.user.poach && FM.S.user.poach[0];
      if (!p || !FM.S.clubs[p.id]) return null;
      return {
        body: `You are being linked with ${FM.S.clubs[p.id].name}. Are you thinking of leaving?`,
        choices: [
          {
            label: 'I am committed here',
            fx: { fans: 5, board: 3, morale: 2 },
            reply: 'The supporters cheer it. The rumour does not die.',
          },
          { label: 'I will not speculate', fx: { board: -1 }, reply: 'The story runs for another week.' },
          { label: 'It is flattering', fx: { fans: -4, board: -3 }, reply: 'It will be quoted in the boardroom.' },
        ],
      };
    },
    // squad shape
    (c) => {
      const sq = squadOf(c);
      const f = sq.filter((p) => p.nat !== c.nat).length;
      if (sq.length < 18 || f / sq.length < 0.6) return null;
      return {
        body: 'Most of your squad are foreign. Is the club losing its identity?',
        choices: [
          {
            label: 'Quality matters most',
            fx: { board: 1, fans: -2 },
            reply: 'Supporters in the stand do not all agree.',
          },
          { label: 'We value our own players', fx: { fans: 4, youth: 2 }, reply: 'The locals appreciate it.' },
          { label: 'They are all one of us now', fx: { morale: 3 }, reply: 'A good line for the dressing room.' },
        ],
      };
    },
    (c) => {
      if (!['oil', 'giant'].includes(c.identity)) return null;
      return {
        body: 'Critics say money wins trophies, not management. What is your reply?',
        choices: [
          {
            label: 'Money does not play the game',
            fx: { fans: 3, morale: 1 },
            reply: 'A decent answer; the critics are not convinced.',
          },
          { label: 'We have been well run', fx: { board: 3 }, reply: 'The owners enjoy hearing it.' },
          {
            label: 'Ask the clubs that spend and fail',
            fx: { fans: 2, board: -1 },
            reply: 'Spicy. It gets picked up.',
          },
        ],
      };
    },
    // international duty
    (c) => {
      const u = FM.S.user;
      if (!u.nation || !FM.S.nteams || !FM.S.nteams[u.nation]) return null;
      const nt = FM.S.nteams[u.nation];
      return {
        body: `You manage ${nt.name} as well as your club. Can you give both your full attention?`,
        choices: [
          { label: 'Both get everything', fx: { board: 1, fans: 2 }, reply: 'Ambitious, and a little hopeful.' },
          {
            label: 'The club comes first',
            fx: { board: 3, fans: 1 },
            reply: 'The board are pleased; the federation noted it.',
          },
          {
            label: 'Country is a calling',
            fx: { fans: 3, board: -2 },
            reply: 'Admired by neighbours, noted in the boardroom.',
          },
        ],
      };
    },
    (c) => {
      const away = squadOf(c).filter((p) => p.intl && p.intl.caps && p.ca >= 70);
      if (away.length < 3) return null;
      return {
        body: `${away.length} of your players are on international duty again. Does it hurt the club?`,
        choices: [
          {
            label: 'It is an honour for them',
            fx: { morale: 3, player: 0 },
            reply: 'The internationals appreciate it.',
          },
          { label: 'It is a risk we manage', fx: { board: 1 }, reply: 'A fair summary of the dilemma.' },
          {
            label: 'I would rather keep them fit',
            fx: { morale: -2, fans: 1 },
            reply: 'The players hear a grumble in it.',
          },
        ],
      };
    },
    // tactics
    (c) => {
      if (lastN(c, 3).filter((x) => x === 0.5).length < 2) return null;
      return {
        body: 'Too many draws. Are you too cautious?',
        choices: [
          {
            label: 'We will be braver',
            fx: { fans: 4, board: -1 },
            reply: 'The fans want that. The board want points.',
          },
          { label: 'Points are points', fx: { board: 2 }, reply: 'A pragmatic answer.' },
          { label: 'Ask the players to finish chances', fx: { morale: -1, fans: 1 }, reply: 'A little pointed.' },
        ],
      };
    },
    // the world remembers: a promise that was broken
    (c) => {
      const s = FM.S;
      const x = ((s.user && s.user.promises) || []).find(
        (y) =>
          y.state === 'broken' &&
          !y.minor &&
          y.year >= s.year - 1 &&
          s.players[y.pid] &&
          s.players[y.pid].clubId === c.id,
      );
      if (!x) return null;
      const p = s.players[x.pid];
      return {
        body: `You promised ${W.name(p)} ${FM.People.PROMISE[x.type].label.toLowerCase()} and it did not happen. Can your players trust your word?`,
        pid: p.id,
        choices: [
          {
            label: 'I got that wrong',
            fx: { player: 6, morale: 1, board: -1 },
            reply: `${W.short(p)} appreciates the honesty; the dressing room notes it.`,
          },
          {
            label: 'Circumstances changed',
            fx: { board: 1, player: -2 },
            reply: 'It sounds like an excuse to the player concerned.',
          },
          { label: 'That stays private', fx: { fans: -1 }, reply: 'The papers fill the silence themselves.' },
        ],
      };
    },
    // the fans' nickname for one of your players
    (c) => {
      const p = squadOf(c).find((x) => W.nickname(x));
      if (!p) return null;
      const nick = W.nickname(p);
      return {
        body: `The fans call ${W.short(p)} "${nick}". Does he live up to it?`,
        choices: [
          { label: 'He is that good', fx: { fans: 2, player: 2 }, reply: 'He will like hearing it.' },
          {
            label: 'He has more to give',
            fx: { player: 1, morale: 1 },
            reply: 'A manager who wants more. The player nods.',
          },
          { label: 'Nicknames do not win games', fx: { board: 1, fans: -1 }, reply: 'Dry, and a little deflating.' },
        ],
      };
    },
    // the world remembers: a good player sold this season
    (c) => {
      const log = (FM.S.seasonLog && FM.S.seasonLog.transfers) || [];
      const t = log
        .filter((x) => x.from === c.id && !x.loan && x.fee > 0 && FM.S.players[x.pid] && FM.S.players[x.pid].ca >= 68)
        .sort((a, b) => b.fee - a.fee)[0];
      const to = t && FM.S.clubs[t.to];
      if (!to) return null;
      const p = FM.S.players[t.pid];
      return {
        body: `You sold ${W.name(p)} to ${to.name} this season. Was that a mistake?`,
        choices: [
          { label: 'The price was right', fx: { board: 3, fans: -2 }, reply: 'The board approve. Some fans do not.' },
          { label: 'He wanted to go', fx: { fans: 1, morale: 1 }, reply: 'A fair account, kindly received.' },
          { label: 'We will replace him', fx: { fans: 2, board: -1 }, reply: 'The fans wait for the name.' },
        ],
      };
    },
    // the world remembers: last season's trophy, or last season's relegation
    (c) => {
      const h = ((FM.S.user && FM.S.user.history) || []).filter((x) => x.club === c.id && x.year === FM.S.year - 1)[0];
      if (!h) return null;
      if (h.trophies && h.trophies.length)
        return {
          body: `${h.trophies[0]} last season. Can ${c.name} do it again?`,
          choices: [
            { label: 'We want more', fx: { fans: 3, morale: 2, board: 1 }, reply: 'The fans love the hunger.' },
            { label: 'One game at a time', fx: { board: 1, morale: 1 }, reply: 'Careful, and well received.' },
            {
              label: 'Others have their turn now',
              fx: { fans: -2, morale: -2 },
              reply: 'A joke that lands badly in the dressing room.',
            },
          ],
        };
      if (h.relegated)
        return {
          body: `${c.name} went down last season. Is the club ready to bounce straight back?`,
          choices: [
            {
              label: 'We will go back up',
              fx: { fans: 4, board: -1 },
              reply: 'The fans want it. The board want it delivered.',
            },
            { label: 'It is a rebuild', fx: { board: 2, fans: -1 }, reply: 'Honest, if a little deflating.' },
            { label: 'Ask me in the spring', fx: { board: 1 }, reply: 'A sensible answer.' },
          ],
        };
      return null;
    },
    // the world remembers: a final lost last season
    (c) => {
      const e = (FM.S.archive || []).filter((x) => x.year === FM.S.year - 1)[0];
      const cup = e && e.cups && Object.values(e.cups).find((x) => x.runnerUp === c.id && x.winner !== c.id);
      if (!cup || !FM.S.clubs[cup.winner]) return null;
      return {
        body: `${c.name} lost the ${cup.name} final to ${FM.S.clubs[cup.winner].name} last season. Does it still hurt?`,
        choices: [
          { label: 'We want that final back', fx: { fans: 3, morale: 1 }, reply: 'The fans love the edge in it.' },
          { label: 'We learned from it', fx: { board: 1, morale: 1 }, reply: 'A mature answer.' },
          { label: 'It is in the past', fx: { fans: -1 }, reply: 'Some supporters wanted more feeling.' },
        ],
      };
    },
    // the world remembers: a heavy defeat by the next opponent
    (c) => {
      const fx = FM.Season.userFixture();
      if (!fx) return null;
      const opp = fx.h === c.id ? fx.a : fx.h;
      const h = FM.S.records && FM.S.records.h2h[`${c.id}|${opp}`];
      const last = h && h.last[0];
      if (!last || last[2] - last[1] < 3 || last[0] < FM.S.year - 2 || !FM.S.clubs[opp]) return null;
      return {
        body: `You lost ${last[1]}–${last[2]} to ${FM.S.clubs[opp].name} in ${last[0]}. Is this a chance for revenge?`,
        choices: [
          {
            label: 'We have not forgotten',
            fx: { fans: 3, morale: 1, board: -1 },
            reply: 'The fans love the edge in it.',
          },
          { label: 'A different team now', fx: { board: 2 }, reply: 'Calm and sensible.' },
          { label: 'Every game is new', fx: { morale: 1 }, reply: 'The standard answer, politely received.' },
        ],
      };
    },
  ];

  // ---------- Headlines ----------
  const post = (outlet, kicker, title, body, extra = {}) => {
    const club = W.userClub();
    if (!club) return;
    FM.News.add({ type: 'headline', paper: M.name(outlet, club), outlet, title, body, clubId: club.id, ...extra });
  };
  // What each outlet says for an event. {c} club, {o} opponent, {s} score, {m} manager's surname, {n} run length.
  const T = {
    win: {
      tabloid: ['{c} ROAR PAST {O}', 'Boss {m} is the toast of {city}', '{c} {s}: {o} sent packing'],
      paper: [
        '{c} take the points against {o}',
        'A professional {s} for {c}',
        'Control and a clean finish: {c} beat {o}',
      ],
      local: [
        'Magic night at home as {c} beat {o}',
        '{city} celebrates: {c} {s} {o}',
        'Great win for the lads, says {m}',
      ],
      tv: [
        'Pundits: {c} deserved it, {o} had no answer',
        '{c} look a team with a plan, says the panel',
        'The panel on {c}’s {s} win: tactics made the difference',
      ],
      radio: [
        'Callers delighted after {c} {s} {o}',
        '"Best I’ve seen them play" — the lines light up',
        'Phone-in: has {m} turned the corner?',
      ],
    },
    bigwin: {
      tabloid: ['{c} DEMOLISH {O}!', '{s}! {o} humiliated', 'Hammered! {o} fall apart at {c}'],
      paper: ['A statement win: {c} {s} {o}', 'Dominant {c} leave {o} with questions', '{c} show what they can be'],
      local: ['Goal-fest! {c} {s} {o}', 'Best result in years, say supporters', '{city} dares to dream after {s}'],
      tv: [
        'Pundits stunned by {c}’s {s} win',
        '"They can beat anyone": panel on {c}',
        'Where did that come from? The panel on {c}',
      ],
      radio: [
        'Callers beside themselves: {s}!',
        '"I want a pay rise" jokes caller after {c} win',
        'Phone-in lines jammed after {s}',
      ],
    },
    draw: {
      tabloid: ['Dull draw: {c} {s} {o}', '{m} settles for a point, fans want more', 'Snooze at {c}: {s}'],
      paper: [
        '{c} and {o} cancel each other out',
        'A point that suits neither: {c} {s} {o}',
        'Honours even between {c} and {o}',
      ],
      local: ['A hard-earned point for {c}', 'Plenty of effort, not quite enough: {s}', '{city} left wanting more'],
      tv: ['Panel split on {c}’s {s} draw', '"Two points dropped," says the panel', 'Fine margins in {c} {s} {o}'],
      radio: ['Callers split on the draw', '"We should have won": radio phone-in', 'A point is a point, say callers'],
    },
    loss: {
      tabloid: ['{c} FLOP: {o} win {s}', 'Pressure builds on {m} after defeat', 'Shambles! {c} beaten by {o}'],
      paper: [
        '{c} fall short against {o}',
        'Questions for {m} after {s} defeat',
        'Defensive lapses cost {c} against {o}',
      ],
      local: ['Heartbreak for {c}: {s}', 'The lads deserved more, says {m}', '{city} licks its wounds after defeat'],
      tv: [
        'Panel: {c} got the tactics wrong',
        '"{o} were better everywhere": the panel',
        'Where did {c} go wrong? The panel decides',
      ],
      radio: [
        'Callers furious after {s} defeat',
        '"{m} has to go" — one caller',
        'Phone-in: is the season slipping away?',
      ],
    },
    heavyloss: {
      tabloid: ['{m} OUT? {c} thrashed {s}', 'Humiliation! {c} routed by {o}', 'Shambles at {c}: {s} disaster'],
      paper: [
        'A damaging {s} defeat for {c}',
        'Serious questions after {c}’s heavy loss',
        '{c} undone by {o}: the manager’s position',
      ],
      local: ['A dark day for {c}: {s}', 'Not good enough, says {m} after {s}', '{city} stunned by a heavy defeat'],
      tv: [
        'Panel: "This is a real problem for {c}"',
        '{s}: the panel on a collapse',
        'No excuses: pundits on {c}’s heavy loss',
      ],
      radio: [
        'Callers demand answers after {s}',
        '"I want my money back": phone-in',
        'The phone lines are on fire after {c}’s loss',
      ],
    },
    derbywin: {
      tabloid: ['DERBY DAY GLORY! {c} rule {city}', 'Bragging rights: {c} crush the neighbours'],
      paper: ['{c} win the derby: a result that will be remembered'],
      local: ['We own the city! Derby win for {c}', 'The derby is ours: {s}'],
      tv: ['Derby verdict: {c} wanted it more'],
      radio: ['Derby day delirium on the phone-in'],
    },
    derbyloss: {
      tabloid: ['DERBY DISGRACE: {c} humbled by rivals', 'Neighbours have the last laugh: {s}'],
      paper: ['Derby defeat leaves {c} questions to answer'],
      local: ['A derby we’d rather forget'],
      tv: ['Derby verdict: {o} wanted it more'],
      radio: ['Derby defeat: the phone-in will not sleep tonight'],
    },
    upset: {
      tabloid: ['GIANT-KILLERS! {c} topple {o}', 'Shock of the season: {c} beat {o}'],
      paper: ['{c} upset the odds against {o}'],
      local: ['What a night! {c} beat mighty {o}'],
      tv: ['Pundits on {c}’s upset: "no fluke"'],
      radio: ['Callers can’t believe it: {c} beat {o}'],
    },
    hot: {
      tabloid: ['{n} WINS IN A ROW! Is {c} the team to beat?', 'Unstoppable! {c}’s run reaches {n}'],
      paper: ['{n} straight wins: what has changed at {c}?', 'A run that cannot be ignored: {c}'],
      local: ['{n} in a row! {city} is dreaming', 'The lads keep winning: {n} straight'],
      tv: ['The panel: {c} are now genuine contenders'],
      radio: ['Callers: "Can we really do it?" {n} wins and counting'],
    },
    cold: {
      tabloid: ['{m} ON THE BRINK: {n} defeats in a row', 'The end is nigh? {c} lose again'],
      paper: ['{n} defeats: the pressure on {m} grows', 'A losing run that the board cannot ignore'],
      local: ['A tough spell for {c}: {n} without a win', 'Stick with the lads, says {city}'],
      tv: ['The panel: {m} has a month to fix this'],
      radio: ['Callers: "Sack him!" after {n} defeats'],
    },
    signing: {
      tabloid: ['{c} SPLASH THE CASH: {p} for {fee}', 'Big money! {p} is the new hero'],
      paper: ['{c} sign {p} in a {fee} deal: a considered move', '{p} arrives: what he adds to {c}'],
      local: ['Welcome to {city}, {p}!', 'Our new man {p} cost {fee}'],
      tv: ['Pundits on {p}: "a statement of intent"'],
      radio: ['Callers on {p}’s {fee} fee: worth it?'],
    },
    sale: {
      tabloid: ['{c} CASH IN: {p} sold for {fee}', 'Why are they selling {p}? The inside story'],
      paper: ['{c} sell {p} for {fee}: a sensible decision?'],
      local: ['A sad day: {p} leaves {c}'],
      tv: ['The panel on {p}’s exit: "good business"'],
      radio: ['Callers split on {p} sale'],
    },
    title: {
      tabloid: ['CHAMPIONS! {c} are on top of the world'],
      paper: ['{c} crowned champions: the story of the season'],
      local: ['Champions! {city} will never forget this'],
      tv: ['The panel: champions deserved it'],
      radio: ['The phone lines are in party mode: champions!'],
    },
    relegated: {
      tabloid: ['DOWN! {c} relegated in disgrace'],
      paper: ['Relegation for {c}: how it went wrong'],
      local: ['Heartbreak: {city} faces life in the lower division'],
      tv: ['The panel on {c}’s relegation: "a long time coming"'],
      radio: ['Callers in tears as {c} go down'],
    },
    season: {
      tabloid: ['Season over: {c} finish {pos}'],
      paper: ['{c} finish {pos}: the season in review'],
      local: ['A season to remember? {c} finish {pos}'],
      tv: ['The panel’s verdict on {c}’s season: {pos}'],
      radio: ['Callers rate the season: {c} finish {pos}'],
    },
  };
  const fill = (t, x) =>
    t
      .replace(/\{O\}/g, String(x.o || '').toUpperCase())
      .replace(/\{c\}/g, x.c || '')
      .replace(/\{o\}/g, x.o || '')
      .replace(/\{s\}/g, x.s || '')
      .replace(/\{m\}/g, x.m || '')
      .replace(/\{n\}/g, x.n || '')
      .replace(/\{p\}/g, x.p || '')
      .replace(/\{fee\}/g, x.fee || '')
      .replace(/\{pos\}/g, x.pos || '')
      .replace(/\{city\}/g, x.city || '');
  const line = (kind, outlet, x, seed) => fill(pick(T[kind][outlet], seed + outlet + kind), x);

  // The pundits' take, in their own style, for the television item
  M.punditTake = function (kind, x, seed, clubId) {
    // a pundit who played for the club speaks for the occasion
    const all = M.state().pundits,
      own = clubId ? all.filter((q) => q.cids && q.cids[clubId]) : [],
      p = pick(own.length ? own : all, seed + 'pundit');
    const good = ['win', 'bigwin', 'hot', 'derbywin', 'upset'].includes(kind);
    const said = {
      sensible: good
        ? [
            'A sensible performance. They looked organised and they stuck to the plan.',
            'It was the shape that won it: compact, patient and clinical.',
          ]
        : [
            'They were open in the middle and it cost them. It is fixable.',
            'Too many mistakes at the back. The shape needs work, not a revolution.',
          ],
      contrarian: good
        ? [
            'I will say it: they were fortunate. Do not get carried away.',
            'Good result, but I am not convinced they will do it again.',
          ]
        : [
            'I thought they were unlucky. The manager’s plan was right.',
            'People will pile on, but the performance was better than the score.',
          ],
      hothead: good
        ? ['That is how you do it! They wanted it more, simple as that.', 'Put that team in any league: tremendous.']
        : [
            'I would have sat them down at half-time and told them where to go.',
            'Unacceptable. Where was the fight? Where was the desire?',
          ],
    }[p.style];
    const text = pick(said, seed + 'text'),
      games = clubId && p.cids && p.cids[clubId];
    return { who: p.name, text: games ? `I played ${U.plural(games, 'game')} for them, so I know. ${text}` : text };
  };
  // A great who has just retired joins the panel (a former player, so the panel is not only invented names): his
  // manner follows his personality, and he speaks with weight about the clubs he played for. At most six; the
  // invented pundits make way first, then the longest-serving.
  M.PANEL_MAX = 6;
  M.addPundit = function (p, entry) {
    const S = FM.S,
      st = M.state(),
      name = W.name(p);
    if (st.pundits.some((q) => q.name === name)) return;
    const cids = {};
    for (const sp of entry.spells) cids[sp.c] = (cids[sp.c] || 0) + sp.apps;
    const top = Object.keys(cids).sort((a, b) => cids[b] - cids[a])[0],
      topClub = top && S.clubs[top];
    const style = p.hid.temp >= 14 ? 'hothead' : p.hid.cons >= 12 ? 'sensible' : 'contrarian';
    st.pundits.push({
      name,
      style,
      cids,
      year: S.year,
      bio: `Former ${D.POS_NAME[p.pos] ? D.POS_NAME[p.pos].toLowerCase() : 'player'}${topClub ? `, ${U.plural(cids[top], 'game')} for ${topClub.name}` : `, ${U.plural(entry.apps, 'game')}`}${entry.caps ? `, ${U.plural(entry.caps, 'cap')}` : ''}`,
    });
    while (st.pundits.length > M.PANEL_MAX) {
      const i = st.pundits.findIndex((q) => !q.cids);
      st.pundits.splice(i >= 0 ? i : 0, 1);
    }
    const mine = S.user && S.user.clubId && cids[S.user.clubId];
    if (mine || entry.caps >= 50)
      FM.News.add({
        type: 'club',
        title: `${name} joins the Touchline Tonight panel`,
        body: `${st.pundits[st.pundits.length - 1].bio}. ${mine ? 'He knows your club well' : 'A familiar voice on a Monday night'}: expect his opinion after the big results.`,
        quiet: !mine,
      });
  };

  // ---------- Reaction to events ----------
  const react = (id, d) => {
    const a = M.state().att,
      o = M.OUTLETS[id];
    a[id] = U.clamp(a[id] + d * o.vol, -100, 100);
  };
  const SWING = {
    win: 7,
    bigwin: 11,
    draw: -1,
    loss: -8,
    heavyloss: -13,
    derbywin: 9,
    derbyloss: -10,
    upset: 10,
    hot: 6,
    cold: -9,
  };
  // Which outlet speaks after this event: the one whose opinion moved most (the tabloid on drama, the paper on runs)
  const speaker = (kind, seed) => {
    const w = { tabloid: 1.5, paper: 1, local: 1, tv: 0.8, radio: 0.8 };
    if (['hot', 'cold'].includes(kind)) w.paper = 2;
    if (['bigwin', 'heavyloss', 'derbywin', 'derbyloss', 'upset'].includes(kind)) w.tabloid = 2.5;
    const list = M.order.flatMap((k) => Array(Math.round(w[k] * 2)).fill(k));
    return pick(list, seed + 'speaker');
  };
  // After one of your matches (called by Stories.userMatch's wrapper)
  M.afterMatch = function (fx, m, side) {
    const S = FM.S,
      st = M.state(),
      club = m.sides[side].club,
      opp = m.sides[1 - side].club;
    if (!W.isUser(club.id)) return;
    const gf = m.sides[side].goals,
      ga = m.sides[1 - side].goals,
      r = fx.res || {};
    const won = gf > ga || (r.pens && r.pens[side] > r.pens[1 - side]),
      lost = ga > gf || (r.pens && r.pens[side] < r.pens[1 - side]);
    const run = st.run;
    if (won) {
      run.w++;
      run.l = 0;
      run.unbeaten++;
      run.winless = 0;
    } else if (lost) {
      run.l++;
      run.w = 0;
      run.winless++;
      run.unbeaten = 0;
    } else {
      run.w = 0;
      run.l = 0;
      run.winless++;
      run.unbeaten++;
    }
    const diff = Math.abs(gf - ga),
      upset = won && opp.rep - club.rep >= 10;
    let kind = won ? (diff >= 3 ? 'bigwin' : 'win') : lost ? (diff >= 3 ? 'heavyloss' : 'loss') : 'draw';
    if (m.derby) kind = won ? 'derbywin' : lost ? 'derbyloss' : kind;
    else if (upset) kind = 'upset';
    else if (won && run.w >= 3) kind = 'hot';
    else if (lost && run.l >= 3) kind = 'cold';
    // each outlet's view moves by the result, at its own speed; the local paper softens a defeat, the broadsheet reads runs
    const swing = SWING[kind];
    for (const id of M.order) {
      let d = swing;
      if (id === 'local' && d < 0) d *= 0.5;
      if (id === 'paper') d += run.w >= 4 ? 3 : run.l >= 3 ? -3 : 0;
      if (id === 'tabloid' && (kind === 'draw' || kind === 'win')) d += run.winless >= 3 ? -5 : 0;
      react(id, d);
    }
    // everything drifts back toward where it settles
    for (const id of M.order) st.att[id] += (M.OUTLETS[id].base - st.att[id]) * 0.06;
    const seed = `${S.year}.${S.day}.${club.id}`;
    const x = {
      c: club.name,
      o: opp.name,
      s: `${gf}–${ga}`,
      m: (S.user.name || '').split(' ').pop(),
      n: kind === 'hot' ? run.w : run.l,
      city: club.city,
    };
    // Not every match makes the papers: derbies, upsets, heavy results and runs always do, the rest now and then
    const news =
      ['derbywin', 'derbyloss', 'upset', 'bigwin', 'heavyloss', 'hot', 'cold'].includes(kind) ||
      hash(seed + 'n') % 100 < 40;
    if (news) {
      const id = speaker(kind, seed);
      const mood = st.att[id];
      post(
        id,
        kind,
        line(kind, id, x, seed),
        `${M.OUTLETS[id].kind} · ${M.view(id).toLowerCase()} (${mood > 0 ? '+' : ''}${Math.round(mood)})`,
        { mediaKind: kind },
      );
      st.last[id] = { kind, day: S.day, year: S.year };
    }
    // The television panel weighs in on the big ones
    if (
      ['derbywin', 'derbyloss', 'upset', 'heavyloss', 'bigwin', 'cold'].includes(kind) &&
      hash(seed + 'tv') % 100 < 70
    ) {
      const t = M.punditTake(kind, x, seed, club.id);
      post('tv', kind, `${t.who} on ${club.name}: “${t.text}”`, 'Touchline Tonight panel', { mediaKind: 'pundit' });
    }
    // Pressure: the press moves the board and the fans a little every match
    const p = M.pressure();
    club.boardConf = U.clamp(club.boardConf + p * 0.6, 0, 100);
    club.fanMood = U.clamp(club.fanMood + p * 0.5, 0, 100);
  };
  M.afterTransfer = function (p, from, to, fee) {
    if (!W.userClub() || fee < 8e6) return;
    const club = W.userClub(),
      buying = to.id === club.id,
      selling = from && from.id === club.id;
    if (!buying && !selling) return;
    const S = FM.S,
      seed = `${S.year}.${S.day}.${p.id}`,
      kind = buying ? 'signing' : 'sale';
    const x = { c: club.name, p: W.name(p), fee: U.money(fee), city: club.city };
    const id = speaker(kind, seed);
    post(
      id,
      kind,
      line(kind, id, x, seed),
      `${M.OUTLETS[id].kind} · on the ${U.money(fee)} ${buying ? 'signing' : 'sale'}`,
      { mediaKind: kind, pid: p.id },
    );
    react('tabloid', buying ? 1 : -2);
    react('local', buying ? 3 : -3);
    react('radio', buying ? 2 : -2);
  };
  M.afterSeason = function (e) {
    const club = W.userClub();
    if (!club || !e || !e.comps || !e.comps[club.comp]) return;
    const x0 = e.comps[club.comp],
      pos = x0.table.findIndex((r) => r.id === club.id) + 1,
      n = x0.table.length;
    const champ = x0.champion === club.id,
      down =
        pos >
        n -
          (club.comp && FM.S.comps[club.comp].rules && FM.S.comps[club.comp].rules.relegate
            ? FM.S.comps[club.comp].rules.relegate.n
            : 3);
    const kind = champ ? 'title' : down ? 'relegated' : 'season';
    const seed = `${FM.S.year}.${club.id}.end`;
    const x = { c: club.name, pos: U.ordinal(pos), city: club.city };
    for (const id of ['tabloid', 'paper', 'local']) {
      post(id, kind, line(kind, id, x, seed), `${M.OUTLETS[id].kind} · ${x0.name} ${e.label || ''}`, {
        mediaKind: kind,
      });
      react(id, champ ? 14 : down ? -16 : pos <= 4 ? 6 : pos > n / 2 ? -5 : 1);
    }
  };
  // Your answer in a press conference: the papers pick it up (the choice's effect on fans and the board is the existing one)
  M.afterPress = function (n, i) {
    const club = W.userClub(),
      c = n && n.choices && n.choices[i];
    if (!club || !c) return;
    const loud = /blame|referee|slam|attack|rival|mind games/i.test(c.label),
      humble = /responsib|honest|respect|credit/i.test(c.label);
    const id = loud ? 'tabloid' : humble ? 'paper' : 'radio';
    react(id, loud ? 2 : humble ? 3 : 1);
    if (loud && hash(`${FM.S.year}.${FM.S.day}.${c.label}`) % 100 < 60)
      post(
        'tabloid',
        'press',
        `Boss ${(FM.S.user.name || '').split(' ').pop()}: “${c.label}”`,
        'The Daily Roar · on yesterday’s press conference',
        { mediaKind: 'press' },
      );
  };

  // ---------- Hooks: wrap the story functions so no other file has to change ----------
  const wrap = (name, after) => {
    const St = FM.Stories;
    if (!St || !St[name] || St[name]._media) return;
    const orig = St[name];
    St[name] = function () {
      const r = orig.apply(this, arguments);
      try {
        after.apply(null, arguments);
      } catch (e) {
        console.warn('media', e);
      }
      return r;
    };
    St[name]._media = true;
  };
  M.install = function () {
    wrap('userMatch', (fx, m, side) => M.afterMatch(fx, m, side));
    wrap('transfer', (p, from, to, fee) => M.afterTransfer(p, from, to, fee));
    wrap('seasonEnd', (e) => M.afterSeason(e));
    wrap('applyPress', (n, i) => M.afterPress(n, i));
  };
  M.install();
})();
