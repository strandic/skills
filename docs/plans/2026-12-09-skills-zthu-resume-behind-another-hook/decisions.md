2026-12-09 | Q1 RULING | A: catch an in-process resume on `session.load` (the new id from `next(e)`), keep `classic.SessionStart` as a fallback, both through the one resume handler; README notes that an administrator can install the mod as the organization's own | reco A; owner: "Go with reco"
2026-12-09 | Q2 RULING | A: an id change no event explained is treated as a resume (reset, read the new id's stored ticket); session.load marks a /clear so it keeps its ticket (D5) | reco A; owner: "Go with reco"
2026-12-09 | Q3 RULING | A: live probe in an interactive work-login session in a herdr tab, probe mod via --plugin-dir from the scratchpad, /resume /clear /branch /rewind; personal login as control | reco A; owner: "Go with reco"
2026-12-09 | Q4 RULING | A: the ticket carries the session id it was set for, kept in session state; stored only under that id; /clear and /branch move it only when the swap started from that id; any other change is a resume; the classic SessionStart hook only marks clear and fork (narrows Q1) | reco A; owner: "Go with reco"
2026-12-09 | D1 DEFAULT | two or more id changes with no update between, classic-only path: a /clear or /branch session can show the earlier session's ticket; accept | lane enumeration on v2: 384 of 2954 differ, all with two unsettled changes; none overwrites another session's saved ticket
2026-12-09 | D2 DEFAULT | a ticket with an unknown session (failed id read, 0.4.0 state) is taken as the next-read session's; accept | code reading; Z17 pins restore
2026-12-09 | D3 DEFAULT | W3-1 middle assertion flips to the old ticket (follows Q4); accept | base Received [], sketch pass
2026-12-09 | D4 DEFAULT | T31 and W3-2 send the classic clear with the session_id the engine sends (L6); expectations unchanged; accept | both pass on base and sketch
2026-12-09 | D5 DEFAULT | the code after a bound session.load has no kit test (kit limit); R3 reads it live; accept | kit: test hook may answer only { skip }
2026-12-09 | D6 DEFAULT | mutant V3 survives; keep the write's mine.for === id check behind follow | follow leaves for === id or empties own before every write
2026-12-09 | D7 DEFAULT | version 0.4.1, read again at Wave 4 as next after main; accept | skills-cm2l lesson
2026-12-09 | D8 DEFAULT | session.load shapes of /btw, a plan swap and {} not read live; read from the d.ts text; accept | Z9
