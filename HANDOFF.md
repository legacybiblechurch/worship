# LBC Worship — Handoff

Everything for Sunday-morning lyrics lives on the church website. Nothing to install.

Start here: **https://worship.legacybiblechurch.com**

## The two things a person does

**Before Sunday — Prepare the songs** (`worship-studio.html`)
1. Type a song name in the box on the left.
   - A song we've sung before appears in the list as you type. Pick it — done, it already has its words.
   - A new song: choose **Find "…" on YouTube**. The site searches, listens to the recording, and drafts the words (1–3 min). It then shows the videos it found; click **Use this one** on the one that sounds right. That saves the song for good.
2. Put the songs in order with ▲ ▼. ✕ removes one.
3. Fix any wording by typing in the **Words** box. Blank line = new slide. `[Chorus]` on its own line names a slide (Control only — never shown to the congregation). The right pane shows exactly what the TV will show. **Save.**
4. Click **Ready for Sunday**. It checks every song has words and nothing is unsaved, then publishes the set.

**Sunday morning — Run the service** (`worship-control.html`)
- Open Control on the laptop. Click **Open display** and drag that window to the TV. Control shows a green **Display connected** when the TV window is open.
- ← → or the big buttons move slides. **B** blanks the TV (shows the church logo). **Play on YouTube** opens the song's audio.
- If either window is closed or refreshed by accident, reopen it — it picks up on the same slide.
- **Built to the Legacy build standard (2026-12-19).** Gold is the church app's bright gold (`#f0d585`) and only ever a thin line: no button is filled with gold. One travelling gold line sits on the thing to do right now (`paintLine()`): the first window still to open in the start strip and **Next** from then on. The footer says what the next press puts on the TV (`nextUp()`). While **Blank** is on the footer says in red that the words are off the TV and the live card reads Blank (`paintBlank()`). A click in the list or on a slide card goes through `jump()`, which shows **Go back to where it was** for fifteen seconds; if that click also switched the music `Deck.resumeAt()` picks the recording up at the second it was cut off. Guards against slips: a held key never runs through slides, Command or Control with a key does nothing (Command F used to fade the music out), a double click on Next or Previous moves one slide, a second Fade out no longer jumps the volume back up, a double Fade into next no longer skips a song and a double Play no longer starts two players. The deck shows how far into the recording it is (`1:42 of 4:10`). On a phone or tablet remote every footer button is 54px tall. The volume is not remembered on purpose: a slider left low must never make next Sunday quiet.
- **The sermon records itself.** When Control moves onto the sermon item it records the pastor's mic and when it moves off it saves **YYYY-MM-DD Sermon.m4a** to the computer's Downloads folder, already cut to the sermon. A red **Recording sermon** dot with a timer shows in the header. The start strip's third button (**Allow the sermon recorder**) asks Chrome for the mic before the service. After the service someone listens to the start and end and drags the file into Drive **Sermon Recordings/Ready to post**. Voice Memos on the iPad stays the backup. The team steps are the hub's **Post the Sermon** job (`jobs/sermon/`).

## One-time setup on each computer that will *prepare* songs

Saving needs permission to write to the website. The Studio walks through it (click **Connect this computer**): create a GitHub token on the church account with **Contents** and **Actions** set to *Read and write* for the `worship` repository, paste it in. Stored only in that browser. Running the service on Sunday needs no setup at all.

## How it works (for whoever maintains it)

- **Song library:** `js/songs-data.js` — every song ever prepared: title, YouTube link, words in labelled blocks. The permanent memory; the Studio writes to it directly through the GitHub API.
- **This Sunday:** `js/worship-service.js` — the whole order of service: `WORSHIP_SERVICE` is a list of items (`{type:'song', slug}`, `{type:'scripture', ref, version, verses}`, `{type:'sermon', title, passage, points}`, `{type:'words', id}`, `{type:'video', title, note}`, `{type:'logo'}`), and `WORSHIP_SAVED` holds words written once and kept (the Lord's Table), keyed by id. Written by **Ready for Sunday**. `LBCSheet.loadService()` turns every item into slides, the one builder Control, Display, the stream overlay and the Studio preview all use. `js/worship-songs.js` (just the song ids) is still written alongside for the Song Videos page and the sung-songs list. Readings fetch WEB/KJV from bible-api.com (free, no key) and the NASB from API.Bible with the church's key, which the Studio keeps in that browser's localStorage (`lbc-bible-key`) like the GitHub token, never in the repo. `LBCSheet.parseRef` turns "1 John 3:16-18" into API.Bible's `1JN.3.16-1JN.3.18`.
- **Shared logic:** `js/sheet.js` (`LBCSheet`) — the one slide builder used by the Studio preview, Control and Display, plus search and the editor's text format. Sunday depends on nothing outside the site.
- **Finding a new song:** the Studio triggers the GitHub Action `worship-prep.yml` with the song name → `scripts/prep/run.py --song` searches YouTube, fetches the top two candidates' audio **through the residential proxy** (`YT_PROXY` secret — YouTube refuses GitHub's own addresses), and runs the **Exact Lyrics Engine** with three independent listens plus captions and the song's verified library words. Everything happens on GitHub; no church computer is involved. About 1–2 minutes per song.
- **The engine** (`scripts/engine/`): every witness — captions, the library, a previously human-verified recording, three Whisper listens — is aligned to the performance and decided line by line by weighted agreement. Sound-alike mishearings are resolved by the verified words; repeated sections vote; Whisper's instrumental hallucinations are dropped. An LLM never supplies lyrics. Output per line: text, time, confidence, status (verified / check / excluded) and alternatives. Only genuinely ambiguous lines become a "Quick check" in the Studio: the video cues 2 s before the line, the person clicks the right words.
- **Memory:** every Save writes `verified/<videoId>.json` — the human-confirmed words for that exact recording. Adding that video again is instant and final. Raw evidence is cached in `evidence/<videoId>.json` so nothing is transcribed twice.
- **Accuracy is measured:** `python3 scripts/engine/eval.py` scores the engine against the verified library on cached evidence (`tests/engine_report.json`); the `Lyrics engine accuracy` workflow fails any engine change that lowers it. Current: known songs 2.8% word errors per line, 96% of lines found, ~1 flagged line per song; unknown songs ~5% word errors with breath-based line breaks.
- **Sermon recorder:** `js/sermon-recorder.js` (`SermonRec`). Control calls `SermonRec.follow(item)` from `render()`, so the slide buttons, the keys and the phone remote all drive it, and a phone remote never records. getUserMedia with echo cancelling, noise suppression and auto gain off; it picks the input whose name has "Lark" or "Wireless" (the Hollyland receiver) and otherwise the default, and says so in a note. MediaRecorder prefers `audio/mp4;codecs=mp4a.40.2` (Chrome on Mac and Windows) and falls back to webm/opus. If Control opens already on the sermon (it reopens on its last slide) it does not record: a note offers **Record now**, and going to the sermon from any other item records as usual. Leaving the sermon pauses; coming back within 3 minutes carries on in the same file; after 3 minutes (or **Save now** on the pill) it stops and downloads. Under 30 seconds is treated as clicking past and nothing is saved. The file date is today when today is Sunday in Pacific time, otherwise `WORSHIP_FOR`. Every 2 seconds the audio so far is also kept in IndexedDB `lbc-sermonrec-v1`: closing Control mid-sermon saves what there is as "YYYY-MM-DD Sermon before Control closed", and the next Control that opens saves any copy left behind (so a refresh mid-sermon can give two files; the team keeps the full one). Every entry point is wrapped so a failure only shows a note (no mic, mic blocked, mic unplugged mid-sermon, "No sound from the mic" after 20 silent seconds). Nothing in the TV, stream or relay protocol changed. Chrome's mp4 is written in pieces, so `church-website/scripts/publish_sermons.py` rewrites it as an ordinary .m4a with macOS `afconvert` before upload; it also takes .webm and .ogg (ffmpeg converts them when the Mac has it, otherwise they go up as they are).
- **Control ↔ Display:** `BroadcastChannel('lbc-worship')` in the same browser, state mirrored in `localStorage` so a refresh resumes.

### The proxy (the one paid thing)
IPRoyal residential proxy, pay-per-GB, account `legacybiblechurchadmin@gmail.com`. A song costs ~5 MB, so 2 GB ≈ 400 songs. When the dashboard shows it running low, buy more; the credentials don't change. Test it any time: Actions → **yt-diag** → Run workflow → look for `PROXY OK`. If the proxy ever fails, finds still complete using captions/library and the draft says "Unclear" rather than inventing words.

### Optional: a listener machine instead of the proxy
`scripts/helper/setup.sh` on any always-on Mac runs the same engine locally for drafts still marked `needsAudio`. Not needed while the proxy is set.

### Secrets (GitHub → Settings → Secrets → Actions)
`YOUTUBE_API_KEY` (search; keyless yt-dlp search is the fallback) · `SUPADATA_API_KEY` (captions — one witness among several; its free tier has a monthly limit, after which the engine simply runs without captions) · `GROQ_API_KEY` (the Whisper listens — the important one) · `YT_PROXY` (`http://USER:PASS@geo.iproyal.com:12321`, from the IPRoyal dashboard).

### When a song comes back "Unclear" or with many checks
The candidate card says why in plain words. Usual causes: the listener Mac is off (the draft waits, marked "listening"), the recording is a live/echoey one, or the video is a different arrangement from the library. Pick the other candidate video, answer the checks by ear, or open the Words box and fix a line — every fix is remembered for that exact recording.

### Old pieces, kept for compatibility
`worship-prep.html` redirects to the Studio. The Google-Sheet-driven schedule in `worship-prep.yml` is commented out; `scripts/prep/sheet.py` remains only because `run.py` reuses its `Row` type.

## STRICT RULE: CCLI line on the last slide of every song (Quaid, 2026-12-18)
The last slide of every song, on the TV and the stream, carries "CCLI License #23579942 · CCLI Streaming License #23579928",
whatever the occasion. It is set in one place (`CCLI` in `js/sheet.js`, applied in `buildItem`) and drawn by
`worship-display.html` (#ccli-credit) and `worship-stream.html` (#ccli). The worship guide page adds it at the bottom.
Never drop it. (Quaid first said every slide, then the same day: the last slide only.) Renew the licenses each December and change the numbers only in sheet.js.
