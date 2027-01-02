// Web Worker: simulates matchdays off the main thread so the UI stays responsive.
// Receives the whole world state, runs the same season code as the main thread, and sends the
// updated state back (structured clone keeps shared references intact).
self.window = self;
self.onmessage = async function (e) {
  const d = e.data;
  if (d.type === 'stop') {
    // (a run in progress looks at this between two days)
    if (self.FM && self.FM.Season) self.FM.Season.stopRequested = true;
    return;
  }
  if (d.type === 'init') {
    try {
      importScripts(...d.scripts);
      self.postMessage({ type: 'ready' });
    } catch (err) {
      self.postMessage({ type: 'error', message: 'init: ' + (err && err.message) });
    }
    return;
  }
  if (d.type !== 'run') return;
  const FM = self.FM,
    Sea = FM.Season;
  const state = FM.Save.parse(d.parts, { release: true }); // JSON is ~2.5× cheaper than structured clone for a world this size
  FM.DbImport.restore(state); // a world from a database has its own clubs and leagues in the game's data
  FM.S = FM.Save.relink(state);
  const progress = (n, label) => self.postMessage({ type: 'progress', id: d.id, n, label });
  try {
    let out;
    if (d.mode === 'toMatch' || d.mode === 'days') {
      // a day at a time, with a pause between days so a Stop message can be heard
      const it = d.mode === 'days' ? Sea.simDaysSteps(d.arg) : Sea.skipSteps();
      let r;
      while (!(r = it.next()).done) {
        progress(...r.value);
        await new Promise((res) => setTimeout(res, 0));
      }
      out = r.value;
    } else {
      progress(0, Sea.dayLabel());
      out = { summary: Sea.advance(null), n: 1 };
    }
    // Send back the new world, plus the save file already packed, so the main thread doesn't have to
    // The day's result goes back at once; the save file is packed after, so the screen does not wait for it (about a second)
    self.postMessage({ type: 'done', id: d.id, parts: FM.Save.packParts(FM.S, { plain: true }), out });
    self.postMessage({ type: 'packed', id: d.id, packed: FM.Save.packParts(FM.S) });
  } catch (err) {
    self.postMessage({ type: 'error', id: d.id, message: String((err && err.stack) || err) });
  }
  // The world is let go as soon as the day has been sent back: the worker kept a whole copy of it (hundreds of megabytes in a big
  // world) for as long as the page was open, on top of the one the screens use, which on a phone is memory the system takes back from
  // other apps (the music player's, say). The next run sends a fresh copy.
  FM.S = null;
};
