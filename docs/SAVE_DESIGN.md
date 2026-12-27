# Saving only what changed: design

Status: proposal, not built. No game code has changed.

## The problem

Every save writes the whole career as one piece of text: about 65 MB for a phone-sized world. It is packed, then written (and, in the native app, compressed first). Low-memory phones therefore save at most every two minutes, so a killed app can lose up to two minutes of play.

## What changes between saves

Six simulated days on the phone world (82,800 players, growing by 500 to 600 a day):

| Day | Players changed | Their size | Other sections changed |
|---|---|---|---|
| Ordinary (5 of 6) | 2,500 to 6,800 | 1.2 to 2.9 MB of about 41 | 11 to 19 MB |
| Heavy (1 of 6) | 60,800 | 29.5 MB | 19 MB |

The heavy day is the periodic pass that moves nearly every player (development and values).

Sections other than players, at the start: clubs 9.0 MB, competitions 6.7, lore 3.3, archive 1.3, manager 1.0, staff 0.9. Lore and archive did not change in these six days. The other sections were measured whole: one changed club counts as all 9 MB.

## What this can and cannot fix

- **Writing and compressing** shrink with the amount written: on an ordinary day about 15 to 20 MB instead of 65, a third or less.
- **Packing does not shrink.** To know which players changed, each one still has to be packed and compared. In the last split timing on a slowed desktop, packing was the larger part of a browser save (8.5 s packing, 3.1 s writing, full world), and compression the largest part of a native save (11.5 s).
- An earlier single figure of 77 s for a save does not match that split, and was taken on a busy machine. Treat it as unreliable until measured again.

So this design mainly helps the native app, and browser saves only modestly. It should not be built before step 0 below confirms the cost on a real phone.

## The layout

A slot holds a **base**, a list of **changes** since that base, and a **manifest** naming them.

- Base: the career as today, cut into parts (players in blocks of 4,000; each other section on its own).
- Change: the players whose packed text differs, the ids removed, and every section whose text differs.
- Manifest: format number, the base parts, the changes in order, the length and a checksum of each.
- Loading reads the base and applies the changes in order. The result is the same object `unpack` takes today, so migrations and repairs are untouched.
- A new base replaces base and changes when the changes pass 40% of the base's size, when one change alone would (the heavy day), after a save format upgrade, and at the season break.

Change detection keeps one hash per player and per section from the last write (about 2 MB of memory).

## Not losing careers

- Browser: a change and its manifest are written in one IndexedDB transaction, so they are stored whole or not at all.
- Native app: each part is its own file; the manifest is written to a temporary file and renamed last. Files the manifest does not name are deleted afterwards.
- A part that is missing or fails its checksum: load the base with the changes before it, and say so to the player with the date of that point.
- Export stays a single `.touchline` file in today's format, so backups and problem reports are unaffected.

## Carrying over old saves

- A slot in today's layout loads as it does now.
- Its first save in the new layout writes a base, and keeps the old value as the slot's backup until a second save has been written and read back.
- A version of the game from before this change cannot read the new layout. On the web this only happens if a release is rolled back, so the change that reads the new layout ships one release before the change that writes it.

## Steps

0. **Measure first.** Time pack, compress and write separately on a real Android phone, on a quiet machine. Stop here if a save is within budget. Settings → Save now reports the time taken, split into packing and storing (compressing and writing together).
1. **Cheaper packing, no format change.** Measured, and not worth doing now (see below).
2. **Read the new layout** (nothing writes it yet), with tests: apply changes, a missing part, a bad checksum, an old save.
3. **Write it in the browser**, with a test that plays many days and compares loading the changes against a full save, field by field.
4. **Write it in the native app**, then try killing the app during a save on a device.

## Past seasons: measured

Timed in Node on an unslowed desktop, so compare the figures within a run, not with the browser figures above. Runs differed by up to half.

- **Phone world:** shipped with no past seasons, so a new phone career has nothing to reuse. Rows build up as seasons are played.
- **Full world:** 874,000 season rows are about half of the players' 105 MB.
- **Keeping their packed text between saves** took packing the players from 10.8 s to 7.3 s in one run. It holds 54 MB more memory, the first save is no faster, and it must be dropped after any edit. Memory is already the tighter limit on a phone, so this is not worth it.
- **Dropping each row's trailing zeros** (today's reader already reads them as zero) took the players from 105 to 84 MB, but saved only about 0.3 s writing text, none packing, and 1.4 MB of 23.5 compressed. Too small to bother.

## Open questions

- Is a real phone's save over budget at all? Step 0 decides whether steps 2 to 4 are worth their risk.
- Would splitting clubs and competitions into smaller blocks cut ordinary changes further? Not measured.
