// The new-career screen's "create a club" form (step 1, view 'found'); FM.Found does the work when the career starts.
(() => {
  const FM = window.FM;
  const { UI, D, U } = FM,
    C = UI.C;
  const esc = U.esc;
  const $ = (s) => document.querySelector(s);

  const draft = () => {
    const NG = UI._ng();
    if (!NG.found) {
      const league = D.LEAGUES.find((l) => l.nat === NG.nat) || D.LEAGUES[0];
      NG.found = {
        league: league.id,
        replace: '',
        name: '',
        short: '',
        shortSet: false,
        city: '',
        nick: '',
        stadium: '',
        colors: ['#1d4ed8', '#ffffff'],
        crest: [0, 1, 0],
        size: 'small',
        identity: 'fan',
        cap: 3000,
      };
    }
    const f = NG.found;
    const out = FM.Found.replaceable(f.league);
    if (!out.some((r) => r[1] === f.replace)) f.replace = out.length ? out[0][1] : '';
    return f;
  };

  const shortFrom = (name) => {
    const words = name
      .normalize('NFD')
      .replace(/[^A-Za-z ]/g, '')
      .split(' ')
      .filter(Boolean);
    const s = words.length >= 3 ? words.map((w) => w[0]).join('') : words.join('');
    return s.slice(0, 3).toUpperCase();
  };
  const fakeClub = (f) => ({ id: 'c_' + (f.short || 'NEW'), short: f.short, colors: f.colors, crest: f.crest });
  const preview = (f) =>
    `${C.crest(fakeClub(f), 64)}<div class="grow"><div class="b" style="font-size:18px">${esc(f.name.trim() || 'Your club')}</div><div class="small" style="color:#9fb0c5">${esc(f.short || '---')}${f.city.trim() ? ` · ${esc(f.city.trim())}` : ''}</div></div>`;

  UI.ngFoundView = function () {
    const f = draft();
    const league = D.LEAGUES.find((l) => l.id === f.league);
    const size = FM.Found.SIZES.find((x) => x.id === f.size);
    const leagues = FM.Guide.byContinent()
      .flatMap((c) => c.nations)
      .sort((a, b) => D.NATIONS[a].name.localeCompare(D.NATIONS[b].name))
      .map(
        (nat) =>
          `<optgroup label="${D.NATIONS[nat].flag} ${esc(D.NATIONS[nat].name)}">${D.LEAGUES.filter((l) => l.nat === nat)
            .map((l) => `<option value="${l.id}" ${f.league === l.id ? 'selected' : ''}>${esc(l.name)}</option>`)
            .join('')}</optgroup>`,
      )
      .join('');
    const input = (key, label, max, hint = '') =>
      `<div class="ng-label">${label}${hint ? ` <span style="color:#6f7f96">· ${hint}</span>` : ''}</div><input type="text" class="ng-f" data-k="${key}" maxlength="${max}" value="${esc(f[key])}" aria-label="${label}" autocomplete="off">`;
    const seg = (key, opts) =>
      `<div class="seg">${opts
        .map(
          ([v, t]) =>
            `<button class="${f[key] === v ? 'on' : ''}" data-act="ngFoundSet" data-k="${key}" data-v="${v}">${esc(t)}</button>`,
        )
        .join('')}</div>`;
    return `<div class="h1" style="margin-top:2vh">Create a club</div><div class="tag">A new name on the map. It takes a league place from a club that folds.</div>
      <div class="row" id="ng-crest" style="gap:14px;margin-top:16px;align-items:center">${preview(f)}</div>
      ${input('name', 'Club name', 28)}
      ${input('short', 'Short name', 4, '3 or 4 letters')}
      ${input('city', 'Town or city', 24)}
      ${input('nick', 'Nickname', 20, 'optional')}
      <div class="ng-label">Colours</div>
      <div class="row" style="gap:10px">${[0, 1]
        .map(
          (i) =>
            `<input type="color" class="ng-col" data-i="${i}" value="${esc(f.colors[i])}" aria-label="${i ? 'Second colour' : 'Main colour'}" style="flex:1;height:48px;border:0;background:none;padding:0">`,
        )
        .join('')}</div>
      <div class="row" style="gap:8px;margin-top:8px">${['Shape', 'Pattern', 'Emblem']
        .map((t, i) => `<button class="btn sm grow" data-act="ngFoundCrest" data-i="${i}">${t}</button>`)
        .join('')}</div>
      <div class="ng-label">League</div><select id="ng-flg" aria-label="League">${leagues}</select>
      <div class="ng-label">Who makes way</div><select id="ng-fout" aria-label="The club that folds">${FM.Found.replaceable(
        f.league,
      )
        .map(
          (r, i) =>
            `<option value="${esc(r[1])}" ${f.replace === r[1] ? 'selected' : ''}>${esc(r[0])}${i ? '' : ' (the weakest)'}</option>`,
        )
        .join('')}</select>
      <div class="ng-label">Money behind it</div>${seg(
        'size',
        FM.Found.SIZES.map((x) => [x.id, x.label]),
      )}
      <div class="tiny" style="color:#6f7f96;margin-top:6px">${esc(size.desc)}</div>
      <div class="ng-label">What kind of club</div>${seg(
        'identity',
        FM.Found.IDENTITIES.map((id) => [id, id === 'oil' ? 'New money' : D.IDENTITY[id].label]),
      )}
      <div class="tiny" style="color:#6f7f96;margin-top:6px">Supporters: ${esc(D.IDENTITY[f.identity].fans)}</div>
      ${input('stadium', 'Ground name', 32, 'optional')}
      <div class="ng-label">Seats ${league.tier > 1 ? '<span style="color:#6f7f96">· limited by the division</span>' : ''}</div>
      <select id="ng-fcap" aria-label="Seats">${FM.Found.CAPS.filter(
        (c) => FM.W.groundCap(c, f.league, f.identity, false) === c,
      )
        .map((c) => `<option value="${c}" ${f.cap === c ? 'selected' : ''}>${c.toLocaleString()}</option>`)
        .join('')}</select>
      <div class="ng-err" id="ng-ferr" role="alert" hidden></div>
      <div class="actions ng-foot"><button class="btn sm" data-act="ngView" data-v="ask" aria-label="Back">←</button><button class="btn sm pri grow" data-act="ngFoundDone">Found the club →</button></div>`;
  };

  // The text fields, colours and menus write to the draft as they change (no redraw: the keyboard stays up)
  UI.ngFoundBind = function () {
    const f = draft();
    const show = () => ($('#ng-crest').innerHTML = preview(f));
    document.querySelectorAll('.ng-f').forEach((el) =>
      el.addEventListener('input', () => {
        const k = el.dataset.k;
        f[k] = el.value;
        if (k === 'short') f.shortSet = !!el.value;
        if (k === 'name' && !f.shortSet) {
          f.short = shortFrom(el.value);
          $('.ng-f[data-k=short]').value = f.short;
        }
        el.classList.remove('bad');
        show();
      }),
    );
    document.querySelectorAll('.ng-col').forEach((el) =>
      el.addEventListener('input', () => {
        f.colors[+el.dataset.i] = el.value;
        show();
      }),
    );
    $('#ng-flg').addEventListener('change', (e) => {
      f.league = e.target.value;
      f.replace = '';
      redraw();
    });
    $('#ng-fout').addEventListener('change', (e) => (f.replace = e.target.value));
    $('#ng-fcap').addEventListener('change', (e) => (f.cap = +e.target.value));
  };

  const redraw = () => {
    const y = $('.title').scrollTop;
    UI.newCareer();
    $('.title').scrollTop = y;
  };
  UI.acts.ngFound = () => {
    UI._ng().view = 'found';
    UI.newCareer();
  };
  UI.acts.ngFoundSet = (d) => {
    draft()[d.k] = d.v;
    redraw();
  };
  UI.acts.ngFoundCrest = (d) => {
    const f = draft(),
      i = +d.i,
      n = [C.CREST_COUNTS.shapes, C.CREST_COUNTS.patterns, C.CREST_COUNTS.emblems][i];
    f.crest[i] = (f.crest[i] + 1) % n;
    $('#ng-crest').innerHTML = preview(f);
  };
  UI.acts.ngFoundDone = () => {
    const NG = UI._ng(),
      f = draft();
    const { errors } = FM.Found.check(f);
    if (errors.length) {
      const el = $('#ng-ferr');
      el.textContent = errors.map((e) => e[1]).join(' ');
      el.hidden = false;
      errors.forEach(([k]) => {
        const box = $(`.ng-f[data-k=${k}]`);
        if (box) box.classList.add('bad');
      });
      el.scrollIntoView({ block: 'center' });
      return;
    }
    NG.founding = true;
    NG.club = 'c_' + f.replace; // (the league the career is in: the sim focus follows it)
    NG.step = 2;
    UI.newCareer();
  };
})();
