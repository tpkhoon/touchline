// Runs matchday simulation in a Web Worker (sim-worker.js) with a progress overlay, falling back
// to the main thread (yielding between days so the overlay still paints) when workers are unavailable.
(function () {
  const FM = window.FM,
    UI = FM.UI;
  const R = (FM.SimRunner = {});
  // Everything the season simulation needs, in load order (no UI files)
  R.SCRIPTS = [
    'core',
    'data',
    'names',
    'nations',
    'archetypes',
    'names-more',
    'names-more2',
    'names-more3',
    'shapes',
    'shots',
    'passes',
    'setpieces',
    'clubs',
    'expansion',
    'geo',
    'regions',
    'world',
    'citizenship',
    'refstats',
    'realstats',
    'worlddef',
    'dbimport',
    'histimport',
    'csvworld',
    'engine',
    'season',
    'failure',
    'founding',
    'careers',
    'cups',
    'regional',
    'intl',
    'youthcomps',
    'tiers',
    'contracts',
    'people',
    'mstyle',
    'asia',
    'scouting',
    'transfers',
    'registration',
    'market',
    'finance',
    'youth',
    'training',
    'analytics',
    'board',
    'stories',
    'media',
    'advice',
    'matchday',
    'records',
    'history',
    'rankings',
    'lore',
    'injuries',
    'draft',
    'save',
  ];
  R.broken = false;
  // The save string the worker packed for the state it returned (used once by the next save)
  R.packed = null;
  // The save is packed in the worker after the day's result is sent. R.afterPack(fn) runs fn (a save) when it has arrived, or at once when
  // no worker run is waiting for one; a save made in between (the state may have changed) makes the late one useless, and it is dropped.
  let waiting = null;
  R.afterPack = (fn) => {
    if (!waiting) return fn();
    waiting.fn = fn;
    clearTimeout(waiting.t);
    waiting.t = setTimeout(() => {
      const w = waiting;
      waiting = null;
      if (w && w.fn) w.fn(); // (it never came: save the slow way)
    }, 4000);
  };
  R.takePacked = (S) => {
    const p = R.packed;
    R.packed = null;
    return p && p.S === S ? p.parts : null;
  };
  R.last = null;

  // Scripts for the worker, relative to js/: the bundle in a built app, else the individual files
  R.scripts = function () {
    const bundle = document.querySelector('script[src*="sim.min.js"]');
    if (bundle) return [bundle.getAttribute('src').replace(/^.*\//, '')];
    const core = document.querySelector('script[src*="js/core.js"]');
    const q = core && core.getAttribute('src').includes('?') ? '?' + core.getAttribute('src').split('?')[1] : '';
    return R.SCRIPTS.map((f) => `${f}.js${q}`);
  };
  // A phone or tablet (the native app, or a touch screen) plays on the main thread: the worker works on a copy of the world, which is sent to
  // it as text (about 250 MB for this world), opened there (another 340 MB), and sent back the same way: with the world already open
  // here that is about 1.5 GB, and the browser engine of a phone closes the app after the first day. The days are a little less smooth
  // (the overlay still paints between days), and the world is held once.
  R.lowMemory = () =>
    !!(
      (FM.Native && FM.Native.isNative && FM.Native.isNative()) ||
      (window.matchMedia && matchMedia('(pointer: coarse)').matches)
    );
  R.available = () => !R.broken && typeof Worker !== 'undefined' && location.protocol !== 'file:' && !R.lowMemory();

  let worker = null,
    ready = null,
    seq = 0;
  function getWorker() {
    if (ready) return ready;
    ready = new Promise((res, rej) => {
      try {
        const q = R.scripts()[0].split('?')[1] || '';
        worker = new Worker(`js/sim-worker.js${q ? '?' + q : ''}`);
        worker.onmessage = (e) => {
          if (e.data.type === 'ready') res(worker);
          else if (e.data.type === 'error') rej(new Error(e.data.message));
        };
        worker.onerror = (e) => rej(new Error(e.message || 'worker failed to start'));
        worker.postMessage({ type: 'init', scripts: R.scripts() });
      } catch (e) {
        rej(e);
      }
    });
    ready.catch(() => {
      ready = null;
      worker = null;
    });
    return ready;
  }
  // Warm the worker up in the background so the first matchday doesn't pay the start-up cost
  R.warm = () => {
    if (R.available())
      getWorker().catch(() => {
        R.broken = true;
      });
  };

  function viaWorker(mode, prog, arg) {
    return getWorker().then(
      (w) =>
        new Promise((res, rej) => {
          const id = ++seq;
          w.onmessage = (e) => {
            const m = e.data;
            if (m.id !== id) return;
            if (m.type === 'progress') prog(m.n, m.label);
            else if (m.type === 'done') {
              FM.S = FM.Save.relink(FM.Save.parse(m.parts, { release: true }));
              R.packed = null;
              waiting = { S: FM.S, saves: (FM.UI && FM.UI._saves) || 0, fn: null, t: null };
              res(m.out);
            } else if (m.type === 'packed') {
              const w = waiting;
              if (!w || w.S !== FM.S) return;
              clearTimeout(w.t);
              waiting = null;
              // (kept only if nothing was saved since the day came back: a save made since is fresher than this one)
              if (((FM.UI && FM.UI._saves) || 0) === w.saves) R.packed = { S: FM.S, parts: m.packed };
              if (w.fn) w.fn();
            } else if (m.type === 'error') rej(Object.assign(new Error(m.message), { sim: true })); // the season code threw
          };
          w.onerror = (e) => rej(new Error(e.message || 'worker error'));
          w.postMessage({ type: 'run', id, mode, arg, parts: FM.Save.packParts(FM.S, { plain: true }) });
        }),
    );
  }
  // Let the overlay paint between days; browsers pause animation frames in a hidden tab, so don't wait on one then
  const frame = () =>
    new Promise((r) => (document.hidden ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))));
  async function viaMain(mode, prog, arg) {
    const Sea = FM.Season;
    if (mode !== 'toMatch' && mode !== 'days') {
      prog(0, Sea.dayLabel());
      await frame();
      return { summary: Sea.advance(null), n: 1 };
    }
    const it = mode === 'days' ? Sea.simDaysSteps(arg) : Sea.skipSteps();
    let r;
    while (!(r = it.next()).done) {
      prog(...r.value);
      await frame();
    }
    return r.value;
  }

  // ---------- Progress overlay ----------
  // The layer goes up at once (invisible) so no tap can change the old state while the new one is computed;
  // its content only appears if the day takes longer than 180 ms, so quick days never flash
  let ov = null,
    showT = null;
  function show(mode, arg) {
    ov = document.createElement('div');
    ov.className = 'simov wait';
    document.getElementById('app').appendChild(ov);
    showT = setTimeout(() => {
      if (!ov) return;
      ov.classList.remove('wait');
      ov.innerHTML = `<div class="simbox"><div class="simball">${UI.ico('ball')}</div><div class="h3">${mode === 'toMatch' ? 'Simulating to your next match' : mode === 'days' ? (typeof arg === 'object' && arg.until ? (arg.until === 'match' ? 'Simulating to your next match' : 'Simulating to the end of the season') : `Simulating ${typeof arg === 'object' ? arg.days : arg} day${(typeof arg === 'object' ? arg.days : arg) === 1 ? '' : 's'}${typeof arg === 'object' && arg.auto ? ', staff in charge' : ''}`) : 'Simulating the matchday'}</div><div class="small dim" id="simLabel">Kicking off around the world…</div><div class="simbar"><i></i></div>${mode === 'toMatch' || mode === 'days' ? '<button class="btn sm" id="simStopBtn" data-act="simStop" style="margin-top:14px">Stop simming</button>' : ''}</div>`;
      if (R._label) progress(R._n, R._label);
    }, 180);
  }
  function progress(n, label) {
    R._label = label;
    R._n = n;
    const el = document.getElementById('simLabel');
    if (el) el.textContent = `${n ? `Day ${n + 1} · ` : ''}${label}`;
  }
  function hide() {
    clearTimeout(showT);
    if (ov) ov.remove();
    ov = null;
  }

  // Stop a sim forward or a skip to the next match at the end of the day it is on: the days played so far are kept
  R.stop = () => {
    FM.Season.stopRequested = true; // (the main-thread run looks at this between days)
    if (worker) worker.postMessage({ type: 'stop' });
    const b = document.getElementById('simStopBtn');
    if (b) {
      b.disabled = true;
      b.textContent = 'Stopping at the end of the day…';
    }
  };
  // mode: 'day' (advance one day), 'toMatch' (skip to our next match) or 'days' (sim forward `arg` days, matches included). Resolves to
  // { summary, n, ... } once FM.S holds the new state, or null if a simulation is already running.
  R.run = async function (mode = 'day', arg) {
    if (UI.simBusy) return null;
    UI.simBusy = true;
    const t0 = performance.now();
    let usedWorker = false;
    R._label = null;
    show(mode, arg);
    try {
      let out = null;
      if (R.available()) {
        try {
          out = await viaWorker(mode, progress, arg);
          usedWorker = true;
        } catch (e) {
          // A bug in the season code would fail on the main thread too, and there it would leave a half-played
          // day behind; the worker only ever touched a copy, so stop here with the world untouched
          if (e.sim) throw e;
          console.warn('Worker unavailable — simulating on the main thread', e);
          R.broken = true;
        }
      }
      if (!out) out = await viaMain(mode, progress, arg);
      return out;
    } catch (e) {
      console.error('Simulation failed', e);
      UI.toast(
        `Something went wrong simulating the day: ${(e && e.message) || 'unknown error'} Your save is unchanged — please report this bug.`,
        9000,
      );
      return null;
    } finally {
      UI.simBusy = false;
      hide();
      R.last = { mode, ms: Math.round(performance.now() - t0), worker: usedWorker };
    }
  };
})();
