import { atom, read, update } from 'claude-code'
import type { EngineInterface, FsEntry, Register, Timer } from 'claude-code'

import type { Snapshot } from '../types'
import {
  CLAIM_TTL_MS, MARKER_PREFIX, NO_OWN, changedFiles, pruneStart, clean, order, ownTree, ownKey, othersOf, parseClaimed, parseOwn, parentOf, decisionRows, parseDecisions, parseGitdir, parseMarker, parseTitle, parseWorktrees,
  MAX_ROWS, MAX_TREES, boundOf, fitsName, isResumeSwap, isInside, isStaleAt, labelOf, markerTicket, moreText, redSet, resolvePath, rowText, section, skillTicket, ticketOf, under,
} from './model'
import type { Others, Own } from './model'

const PANE = 'shawarma-companion'
/** One row per live marker, in drawing order (Q4). */
const rowsAtom = atom({ plugin: 'shawarma-companion', key: 'rows' } as const, [])
/** The marker path the pane shows: set by a row press or the command. */
const chosen = atom({ plugin: 'shawarma-companion', key: 'chosen' } as const, null)
/** Q6, round 2 N3: markers listed but not read, and worktrees not scanned: one dimmed more-row. */
const hiddenAtom = atom({ plugin: 'shawarma-companion', key: 'hidden' } as const, { markers: 0, trees: 0, others: 0, otherTickets: [] as string[] })
/**
 * skills-4zmj: the session's ticket (`Own`). Kept in `$.state` (a hot reload keeps it),
 * in `own` (a `/clear` keeps the process, D5), and in the store under the session id
 * (a `--resume` starts a new process).
 */
const ownAtom = atom({ plugin: 'shawarma-companion', key: 'own' } as const, NO_OWN)
let own: Own = NO_OWN
/**
 * Whether the ticket was set in this process since it started or since a `/resume` in it (a skill
 * call, a taken write, a listed ticket, a restore): the store then never overrides it (lane X2).
 */
let isOwnSet = false
/**
 * Counts the skill calls that set the ticket, and the `/resume`s that drop one: a write whose update ends after
 * a later one takes nothing (review round 1, 3a-F2).
 */
let skillSeq = 0
/** The marker paths a call wrote, in order, and `skillSeq` when the call started. */
type Wrote = { paths: readonly string[]; seq: number }
const NO_WROTE: Wrote = { paths: [], seq: -1 }
/** Whether `own` was read back from `$.state` since this module loaded (a hot reload). */
let isOwnLoaded = false
/** The session id and the value the store last took for it (JSON); null when a write is owed. */
let stored: { id: string; value: string } | null = null
/**
 * The session id whose stored ticket was read in. Set only once that read succeeded: until then
 * the store is not written for that id, so a failed read never overwrites what a resumed session had.
 */
let restoredFor: string | null = null
/** The main session's working directory, last read outside a subagent's hook (lane A9g). */
let mainCwd: string | null = null
/**
 * skills-oz54 Q1: set when a read of the main working directory gave up or failed
 * (after a tool call, at a turn end, in the 15 s check); cleared when a main read
 * answers or a session starts. While set, every refresh draws nothing, a
 * subagent's or the check's included (attack B1, B4 d). While set, the 15 s check
 * reads the directory again and refreshes from a new discovery, not from the trees
 * found before (W3-R1, W3-R3).
 */
let isCwdLost = false
/** Q4: at most this many other store keys are examined per session id. */
export const MAX_PRUNE = 100

/**
 * The check's signature (round 2 N4): the markers that would be drawn, from
 * the listings, plus the hidden counts. A hidden marker rewritten while it
 * stays hidden changes nothing; one that rises into the top MAX_ROWS does.
 */
let lastListed: string | null = null
/**
 * What the last scan found, for the pane's reasons (round 2 N1, round 3):
 * `none` until a refresh ran since load, `failed` when the last one threw.
 * `trees` are the trees whose `.shawarma` listing answered; `paths` every
 * listed marker; `shown` those the band may draw (the session's own, and the
 * others when `others` is `full`). A picked marker that fails to read is a row (cm2l Q1).
 */
type Scan = { status: 'none' | 'ok' | 'failed'; trees: Set<string>; paths: Set<string>; shown: Set<string> }
const NO_SCAN = (status: 'none' | 'failed'): Scan => ({ status, trees: new Set(), paths: new Set(), shown: new Set() })
let lastScan: Scan = NO_SCAN('none')

/** Why the chosen marker is not drawn, from facts the last scan holds only. */
function reasonFor(want: string): string {
  if (lastScan.status !== 'ok') return 'not shown (not in the last scan)'
  if (lastScan.shown.has(want)) return `not shown (past the ${MAX_ROWS}-row limit)`
  // Review round 1, 3a-F4: listed, but another ticket's run, hidden or counted by `others`.
  if (lastScan.paths.has(want)) return "not shown (not this session's ticket)"
  const tree = want.slice(0, want.lastIndexOf('/.shawarma/')) || '/'
  return lastScan.trees.has(tree) ? 'no longer active' : 'not shown (not in the last scan)'
}

/**
 * The trees to scan, and the one holding the session's cwd. `reals` maps each
 * scanned root to its real path, links followed (R3); a root missing from it
 * is used as given.
 */
type Trees = { own: string | null; roots: string[]; reals: ReadonlyMap<string, string>; isFromGit?: boolean }
/** Per cwd, from `git worktree list` (or the fallback) and the roots' real paths: cleared at each turn end and at session start (Q2, R3). */
const worktrees = new Map<string, Trees>()
/** Fallback only: the file-API walk per cwd, kept for the session when it found a repo. */
const walks = new Map<string, { own: string; main: string | null }>()
/** The trees of the last refresh: the check scans these and runs no process. */
let lastTrees: Trees | null = null
/** Derived values per path and `mtimeMs`: a file is read again only when its time changed (Q3). */
type Cached<T> = Map<string, { at: number; value: T }>
const titles: Cached<string | null> = new Map()
const counts: Cached<number> = new Map()
/**
 * R1, R3: per marker path, the real path of its plan dir, asked with one
 * `$.fs.stat(dir, { resolve: true })` for the marker's time and plan dir.
 * Only a real path is kept: a stat that rejects or answers none is asked
 * again next time; one that runs past RUN_MS is kept as outside in
 * `lateDirs` until the turn ends. An entry is dropped when its plan dir does
 * not list in a refresh (the row not found or not readable), so a folder seen
 * missing is checked afresh (R5). One entry per marker path, and each refresh
 * drops the markers it no longer lists.
 */
const realDirs = new Map<string, { at: number; dir: string; real: string }>()
/**
 * R4 (b): per marker path, a plan dir whose real-path stat gave no answer in
 * RUN_MS, for the marker's time: read as outside without asking again until
 * the turn ends (cleared with `worktrees`), so a hanging stat costs 2 s once
 * per turn. Written by the refresh and by the pane, read by both (R5).
 * Pruned with `realDirs`.
 */
const lateDirs = new Map<string, { at: number; dir: string }>()

const WRITERS = new Set(['Write', 'Edit', 'NotebookEdit', 'Bash'])
/** Every `$.process.run`, store call and session call gives up after this; a timeout is a failed list (lane 3a F9) or a failed call (skills-oz54). */
export const RUN_MS = 2_000

/** How a call raced against RUN_MS ended: its value, a rejection, or no answer in time. */
type Raced<T> = { kind: 'ok'; value: T } | { kind: 'failed' } | { kind: 'late' }

/** `work` raced against RUN_MS on the engine clock. */
async function within<T>($: EngineInterface, work: Promise<T>): Promise<Raced<T>> {
  let timer: Timer | null = null
  const late = new Promise<Raced<T>>(resolve => { timer = $.clock.after(RUN_MS, () => resolve({ kind: 'late' })) })
  const out = await Promise.race([
    work.then((value): Raced<T> => ({ kind: 'ok', value }), (): Raced<T> => ({ kind: 'failed' })),
    late,
  ]).catch((): Raced<T> => ({ kind: 'failed' }))
  ;(timer as Timer | null)?.cancel()
  return out
}

/** Lane 3a F7: `work`'s value, raced against RUN_MS; a rejection or no answer in time throws. */
async function bounded<T>($: EngineInterface, work: Promise<T>): Promise<T> {
  const out = await within($, work)
  if (out.kind === 'ok') return out.value
  throw new Error(out.kind === 'late' ? `no answer in ${RUN_MS} ms` : 'call failed')
}

/** `argv` in `cwd`, or null when it rejects, runs past RUN_MS, or its stdout was cut. */
async function run($: EngineInterface, argv: readonly string[], cwd: string): Promise<{ exitCode: number; stdout: string } | null> {
  const out = await within($, $.process.run(argv, { cwd, timeoutMs: RUN_MS }))
  return out.kind === 'ok' && !out.value.isStdoutTruncated ? out.value : null
}

/** The real path of `path`, links followed, or null when the stat rejects, answers none, or runs past RUN_MS. */
async function realOf($: EngineInterface, path: string): Promise<string | null> {
  const out = await within($, $.fs.stat(path, { resolve: true }))
  return out.kind === 'ok' ? (out.value?.realPath ?? null) : null
}
/** While a row is drawn, the trees and drawn plan dirs are listed this often (R5). */
export const CHECK_MS = 15_000
/** The running check, or null; a reload cancels it with the old module. */
let check: Timer | null = null
/** Set from `options.band` at register: the check runs only while a row can be drawn. */
let isBandOn = false

/** The session's ticket, read back from `$.state` once per module load (a hot reload keeps the state). */
async function ownNow($: EngineInterface): Promise<Own> {
  if (!isOwnLoaded) {
    own = await bounded($, read($, ownAtom)).catch(() => own)
    isOwnLoaded = true
  }
  return own
}

/** Sets the session's ticket in the module and in `$.state`; the next refresh stores it. */
async function setOwn($: EngineInterface, next: Own): Promise<void> {
  await ownNow($)
  own = next
  isOwnSet = true
  await bounded($, update($, ownAtom, () => next)).catch(() => undefined)
}

/**
 * skills-zthu: how many conversation swaps (`session.load`) are between their call and their answer.
 * The id may change at any point in one, so `settle` starts no store read or write meanwhile.
 */
let swapping = 0

/**
 * skills-zthu Q4: a `/clear` or `/branch` from the session `from` to the new session `to`: the
 * ticket set for `from` moves to `to` once `settle` reads `to`. Used up by the first change `follow` sees
 * from a ticket set for a known session, or by a refresh that reads `from` again (W3-R1); a later swap
 * replaces it.
 */
let keep: { from: string; to: string } | null = null

/**
 * skills-zthu W3-R1 to W3-R6: the id the latest refresh, 15-second check, skill call or swap read.
 * A refresh that read another one sets no ticket and records no restore. Ordered by when the read
 * answered, not by when the refresh started. A refresh's, the check's or the swap hook's read that
 * answers while another swap is under way does not count; a skill call's does.
 */
let seen: string | null = null

/**
 * skills-zthu Q2, Q4: the ticket held was set for another session than `id`. It moves to `id` when a
 * `/clear` or `/branch` from that session made `id`; a ticket set for no known id is taken as
 * `id`'s; otherwise the change is a resume: the ticket is dropped and `id`'s stored one is read in
 * (`restore`). Every change is made before the first await, so a skill call landing after it wins.
 */
async function follow($: EngineInterface, id: string): Promise<void> {
  const held = await ownNow($)
  const was = held.for ?? null
  if (was === id) {
    if (keep !== null && keep.from === id) keep = null
    return
  }
  const isMove = keep !== null && keep.from === was && keep.to === id
  if (was !== null) keep = null
  if (was === null || isMove) {
    if (held.ticket === null && was === null) return
    own = { ...held, for: id }
    await bounded($, update($, ownAtom, () => own)).catch(() => undefined)
    return
  }
  own = NO_OWN
  isOwnSet = false
  skillSeq += 1
  restoredFor = null
  stored = null
  await bounded($, update($, ownAtom, () => own)).catch(() => undefined)
}

/**
 * skills-4zmj: the ticket after this refresh, then the store. A resumed session reads its stored
 * ticket in once (`restore`). While armed: a ticket whose marker is listed stops the watch (lane X1);
 * else the first marker path the session's own calls wrote (`wrote`, in order) that is a listed
 * marker's path (`byPath`: tree path and real path) sets the ticket (Q2, step 3 of the ticket; a
 * deleted marker, or one outside the scanned trees with the same name, is not listed: lane X3, A3b,
 * review round 1 3b-F1). Writes from a call that started before the last skill call take nothing
 * (3a-F2). The store is written when the ticket or the id changed, and only under the session the
 * ticket was set for; a refresh that read an id a later read has left sets, records and stores nothing
 * more (skills-zthu W3-R1, W3-R2). Throws only when the engine's
 * clock does (3b-F4).
 */
async function settle($: EngineInterface, found: readonly Found[], wrote: Wrote, byPath: ReadonlyMap<string, string>): Promise<Own> {
  const asked = await bounded($, $.session.id()).catch(() => null)
  const id = typeof asked === 'string' && asked !== '' ? asked : null
  if (swapping > 0) return ownNow($)
  if (id !== null) seen = id
  if (id !== null) await follow($, id)
  if (id !== null && id !== restoredFor) {
    await restore($, id).then(() => { if (seen === id) restoredFor = id }, (err: unknown) =>
      $.ui.log(`shawarma-companion: ${String(err)}`, { to: 'debug' }))
  }
  if (id !== null && seen !== id) return ownNow($)
  const now0 = await ownNow($)
  if (now0.isArmed) {
    const listed = new Set(found.map(one => one.ticket))
    const paths = wrote.seq === skillSeq ? wrote.paths : []
    let taken = now0.ticket !== null && listed.has(now0.ticket) ? now0.ticket
      : paths.map(one => byPath.get(one)).find((one): one is string => one !== undefined)
    // Round 2, fix1-F2: a path through a link alias of a tree (`/tmp` for git's `/private/tmp`): its directory's real path.
    let isAlias = false
    for (const one of taken === undefined ? paths : []) {
      const at = one.lastIndexOf('/')
      const real = await realOf($, one.slice(0, at) || '/')
      taken = real === null ? undefined : byPath.get(under(real, one.slice(at + 1)))
      isAlias = taken !== undefined
      if (isAlias) break
    }
    // Round 3, fix2-N1: a skill call, a resume or another write may have landed during the stat; it wins.
    if (isAlias && (wrote.seq !== skillSeq || !(await ownNow($)).isArmed)) taken = undefined
    if (taken !== undefined && (id === null || seen === id)) await setOwn($, { ticket: taken, isArmed: false, for: id ?? seen })
  }
  const mine = own
  const value = JSON.stringify(mine.ticket)
  // A session with no ticket that never had one stores nothing (as 0.3.x stored no claims for a session in no tree).
  const isBlank = mine.ticket === null && stored?.id !== id
  // skills-zthu Q4: a ticket is stored only under the session it was set for.
  if (id === null || id !== restoredFor || mine.for !== id || isBlank || (stored?.id === id && stored.value === value)) return mine
  const at = await $.clock.now()
  const key = ownKey(id)
  // A conditional write: one given up on that lands after a newer one is refused, as the version moved.
  const write = async () => {
    const held = await $.store.get(key, { isVersioned: true })
    return $.store.set(key, { ticket: mine.ticket, at }, { ifVersion: held.version })
  }
  await bounded($, write()).then(out => {
    // Refused: another write landed between the read and this one; the next refresh writes again.
    stored = out.isSet ? { id, value } : null
  }, (err: unknown) => {
    stored = null
    $.ui.log(`shawarma-companion: ${String(err)}`, { to: 'debug' })
  })
  return mine
}

/** The root whose real path holds the real path `path`, the longest, else null (B7a). */
function byReal(trees: Trees, path: string): string | null {
  let best: { root: string; real: string } | null = null
  for (const root of trees.roots) {
    const real = trees.reals.get(root) ?? root
    if (isInside(real, path) && (best === null || real.length > best.real.length)) best = { root, real }
  }
  return best?.root ?? null
}

/**
 * The ticket stored for `id` read in when this process has none from a skill call or a write
 * (a `--resume`), then the other entries pruned (`prune`). Throws when the read of `id`'s entry fails.
 */
async function restore($: EngineInterface, id: string): Promise<void> {
  const now = await $.clock.now()
  const mine = parseOwn(await bounded($, $.store.get(ownKey(id))))
  const held = await ownNow($)
  if (seen !== id) return
  // A resumed session watches again until its ticket's marker is listed (Q3: only the ticket is stored).
  if (mine !== null && !isOwnSet && held.ticket === null) await setOwn($, { ticket: mine.ticket, isArmed: true, for: id })
  await prune($, id, now)
}

/**
 * Q4, skills-bnbu Q1, Q2: at most MAX_PRUNE other `ticket:` and `claims:` entries together
 * left by 0.3.x (skills-4zmj Q3), examined, from `pruneStart(id)`, wrapping: one untouched
 * for 30 days, dated in the future, or malformed, deleted. The whole pass (key list, reads, deletes)
 * ends RUN_MS after it starts, when the engine's timer fires; a read that
 * fails or answers none skips its entry; a call still running at the deadline
 * ends the pass, and a delete given up on may still land. Never throws.
 */
async function prune($: EngineInterface, id: string, now: number): Promise<void> {
  let timer: Timer | null = null
  const deadline = new Promise<Raced<never>>(resolve => { timer = $.clock.after(RUN_MS, () => resolve({ kind: 'late' })) })
  const race = <T,>(work: Promise<T>): Promise<Raced<T>> => Promise.race([
    work.then((value): Raced<T> => ({ kind: 'ok', value }), (): Raced<T> => ({ kind: 'failed' })),
    deadline,
  ]).catch((): Raced<T> => ({ kind: 'failed' }))
  try {
    // F8: a key list of another shape reads as none.
    const listed = await race($.store.keys())
    if (listed.kind !== 'ok' || !Array.isArray(listed.value)) return
    const keys = listed.value.filter((key): key is string =>
      typeof key === 'string' && (key.startsWith('claims:') || key.startsWith('ticket:')) && key !== ownKey(id))
    const start = pruneStart(id, keys.length)
    for (let i = 0; i < Math.min(keys.length, MAX_PRUNE); i++) {
      const key = keys[(start + i) % keys.length] as string
      // Only an entry read in time is judged; a failed read skips it (6y0d), a late one ends the pass.
      const read = await race($.store.get(key))
      if (read.kind === 'late') return
      // A key listed but unset reads as `undefined`: nothing to delete, and a fault answering none spares a live entry.
      if (read.kind === 'failed' || read.value === undefined) continue
      const entry = key.startsWith('ticket:') ? parseOwn(read.value) : parseClaimed(read.value)
      if (entry === null || now - entry.at > CLAIM_TTL_MS || entry.at > now + CLAIM_TTL_MS) {
        if ((await race($.store.delete(key))).kind === 'late') return
      }
    }
  } finally {
    ;(timer as Timer | null)?.cancel()
  }
}

/** One pass's listings, each path listed at most once; a failed listing is null (D6: it rejects on a missing folder). */
type Lister = (path: string) => Promise<FsEntry[] | null>
function lister($: EngineInterface): Lister {
  const memo = new Map<string, Promise<FsEntry[] | null>>()
  return path => {
    let hit = memo.get(path)
    if (hit === undefined) {
      hit = $.fs.list(path).then(entries => entries, () => null)
      memo.set(path, hit)
    }
    return hit
  }
}

/** `fn(text)` of the file at `path`, read only when `at` differs from the cached time. */
async function derived<T>($: EngineInterface, cache: Cached<T>, path: string, at: number, fn: (text: string) => T): Promise<T> {
  const hit = cache.get(path)
  if (hit !== undefined && hit.at === at) return hit.value
  const value = fn(String(await $.fs.read(path)))
  cache.set(path, { at, value })
  return value
}

/** The time of `name` in a plan-dir listing when it is a regular file and not a link, else null (D12). */
function timeIn(entries: readonly FsEntry[], name: string): number | null {
  return entries.find(entry => entry.name === name && entry.kind === 'file' && entry.isLink !== true)?.mtimeMs ?? null
}

/**
 * The pane's plan.md and decisions.md, each null when missing (D12): one
 * listing of `dir`, then a read only of a name it shows as a regular file and
 * not a link. A dir that does not list and does not exist reads both as
 * missing; one that exists and does not list, or a read that fails, throws.
 */
async function planFiles($: EngineInterface, dir: string): Promise<[string | null, string | null]> {
  const entries = await $.fs.list(dir).catch(async (err: unknown) => {
    if (await $.fs.exists(dir)) throw err
    return [] as FsEntry[]
  })
  const readIf = async (name: string) => (timeIn(entries, name) === null ? null : String(await $.fs.read(`${dir}/${name}`)))
  return Promise.all([readIf('plan.md'), readIf('decisions.md')])
}

/**
 * The trees of the session's cwd: `git worktree list --porcelain` once per cwd
 * per turn, NUL-framed, prunable and bare records skipped, locked and detached
 * ones kept (D3). When it cannot run, runs past RUN_MS, exits non-zero, is cut
 * or prints no record: the file-API
 * walk (no process), then the main checkout, `<main>/.worktrees/*` and the
 * cwd's own tree (Q2). A sibling-folder worktree is then missed. Each scanned
 * root's real path is then asked with one stat, raced against RUN_MS (R3).
 */
async function discover($: EngineInterface, isSub = false): Promise<Trees> {
  // B7f: in a subagent's hook with no main cwd known, discover from the project root.
  const cwd = mainCwd ?? (isSub
    ? await bounded($, $.session.root()).catch(() => bounded($, $.session.cwd()))
    : await bounded($, $.session.cwd()))
  const hit = worktrees.get(cwd)
  if (hit !== undefined) return hit
  const git = await run($, ['git', 'worktree', 'list', '--porcelain', '-z'], cwd)
  const listed = git !== null && git.exitCode === 0 ? parseWorktrees(git.stdout) : null
  let found: Omit<Trees, 'reals'>
  if (listed !== null) {
    const roots = [...new Set(listed.filter(tree => !tree.isPrunable && !tree.isBare).map(tree => tree.path))]
    found = { own: ownTree(cwd, roots), roots }
  } else {
    found = await fallback($, cwd)
  }
  const reals = new Map<string, string>()
  for (const root of scanned({ ...found, reals }).roots) {
    const real = await realOf($, root)
    if (real !== null) reals.set(root, real)
  }
  // B7a: git may spell the roots through a link; the cwd and root are real paths.
  const probe: Trees = { ...found, reals }
  let own = byReal(probe, cwd) ?? found.own
  if (own === null) {
    const root = await bounded($, $.session.root()).catch(() => null)
    own = root === null ? null : byReal(probe, root) ?? ownTree(root, found.roots)
  }
  const trees: Trees = { ...found, own, reals, isFromGit: listed !== null }
  worktrees.set(cwd, trees)
  return trees
}

/**
 * Q2 fallback, the file API only: walk up from the cwd to the first folder
 * holding `.git` (one stat per level). A `.git` folder: that folder is the
 * main checkout. A `.git` file: its `gitdir:` line names `<common>/worktrees/<name>`,
 * whose `commondir` file (else `../..`) names the common `.git`; the main
 * checkout is the folder above it. A found repo is kept per cwd for the
 * session; a failed walk is not, so the next turn end or session start tries
 * again (lane 3a F8).
 */
async function walk($: EngineInterface, cwd: string): Promise<{ own: string; main: string | null } | null> {
  for (let dir = cwd; ; dir = parentOf(dir)) {
    const git = `${dir === '/' ? '' : dir}/.git`
    const stat = await $.fs.stat(git).then(one => one, () => null)
    if (stat?.kind === 'dir') return { own: dir, main: dir }
    if (stat?.kind === 'file') {
      const gitdir = parseGitdir(String(await $.fs.read(git)), dir)
      if (gitdir === null) return { own: dir, main: null }
      const common = (await $.fs.read(`${gitdir}/commondir`).then(text => String(text).trim(), () => '')) || '../..'
      const commonDir = resolvePath(gitdir, common)
      return { own: dir, main: commonDir.endsWith('/.git') ? parentOf(commonDir) : null }
    }
    if (dir === '/') return null
  }
}

async function fallback($: EngineInterface, cwd: string): Promise<Omit<Trees, 'reals'>> {
  const at = walks.get(cwd) ?? (await walk($, cwd).catch(() => null))
  if (at === null) return { own: null, roots: [] }
  walks.set(cwd, at)
  const main = at.main
  const linked = main === null ? [] : ((await $.fs.list(under(main, '.worktrees')).then(entries => entries, () => null)) ?? [])
    .filter(entry => entry.kind === 'dir')
    .map(entry => under(main, `.worktrees/${entry.name}`))
  return { own: at.own, roots: [...new Set([...(main === null ? [] : [main]), ...linked, at.own])] }
}

/** Every live marker of `roots`: one listing per tree's `.shawarma` (a missing or unreadable one has none). */
async function markersOf(list: Lister, roots: readonly string[], answered: Set<string> = new Set()): Promise<{ root: string; ticket: string; at: number }[]> {
  const found: { root: string; ticket: string; at: number }[] = []
  for (const root of roots) {
    const entries = await list(under(root, '.shawarma'))
    if (entries !== null) answered.add(root)
    for (const entry of entries ?? []) {
      const ticket = ticketOf(entry.name)
      if (entry.kind === 'file' && ticket !== null) found.push({ root, ticket, at: entry.mtimeMs })
    }
  }
  return found
}

/**
 * Whether the plan dir `dir` of the marker at `marker` (time `at`) lies in its tree (D11, R1, R3). First the folded
 * text of `dir` against `root`: outside as written is outside, with no file call. Then its real path, links followed,
 * against `realRoot`: one stat raced against RUN_MS, its real path kept per marker path, time and plan dir. No real
 * path is outside and not kept; no answer in time is outside and kept until the turn ends (R4). A stat that rejects is
 * `unknown`, not kept: the caller lists and reads nothing there that call (R3a).
 */
async function isPlanInside($: EngineInterface, marker: string, at: number, root: string, realRoot: string,
  dir: string): Promise<'inside' | 'outside' | 'unknown'> {
  const verdict = (real: string) => (isInside(realRoot, real) ? 'inside' : 'outside')
  if (!isInside(root, dir)) return 'outside'
  const hit = realDirs.get(marker)
  if (hit !== undefined && hit.at === at && hit.dir === dir) return verdict(hit.real)
  const late = lateDirs.get(marker)
  if (late !== undefined && late.at === at && late.dir === dir) return 'outside'
  const out = await within($, $.fs.stat(dir, { resolve: true }))
  if (out.kind === 'failed') return 'unknown'
  if (out.kind === 'late') {
    lateDirs.set(marker, { at, dir })
    return 'outside'
  }
  const real = out.kind === 'ok' ? (out.value?.realPath ?? null) : null
  if (real === null) return 'outside'
  realDirs.set(marker, { at, dir, real })
  return verdict(real)
}

/**
 * One row. The marker is read once; the plan dir is listed once (both files' times, and whether it is there); plan.md and
 * decisions.md are read only when their times changed (Q3), and only when listed as regular files, not links (D12). A plan
 * dir outside the marker's own tree, as written or links followed (R1, R3; `realRoot` is the tree's real path), is a
 * problem row with no plan dir: nothing there is listed or read (D11). When its real-path stat rejects, nothing there is
 * listed or read either: the row says the plan dir is not readable when it exists, not found when not (R3a).
 */
async function rowOf($: EngineInterface, list: Lister, found: { root: string; ticket: string; at: number },
  startedAt: number, now: number, realRoot: string): Promise<Snapshot> {
  const { root, ticket, at } = found
  const marker = under(root, `.shawarma/${MARKER_PREFIX}${ticket}`)
  // The marker is read each pass: a rewrite keeping its time still shows (pi0y L13).
  const parsed = parseMarker(String(await $.fs.read(marker)), root)
  // D5: a row reads current only when its marker is newer than the session
  // start. startedAt is whole ms (the true start lies in [startedAt,
  // startedAt + 1)), mtimes are fractional: current only past startedAt + 1
  // (lane 3a F3), so a marker written in the start's own ms reads earlier.
  const base = { ticket, marker, tree: root, since: at, isEarlier: !(at > startedAt + 1), isStale: isStaleAt(at, now), decisions: 0,
    planDir: '', planAt: null, decisionsAt: null }
  if (parsed === null) return { ...base, title: '', step: '', problem: 'malformed marker' }
  if (parsed.kind === 'trivial') return { ...base, title: ticket, step: 'trivial' }
  const where = await isPlanInside($, marker, at, root, realRoot, parsed.planDir)
  if (where === 'outside') return { ...base, title: '', step: '', problem: 'plan dir outside its tree' }
  const dir = parsed.planDir
  const dirName = dir.split('/').pop() ?? dir
  const entries = where === 'unknown' ? null : await list(dir)
  if (entries === null) {
    // R5: a folder seen missing or unreadable is checked afresh next time, not through a kept real path.
    realDirs.delete(marker)
    const problem = (await $.fs.exists(dir)) ? `plan dir not readable: ${dir}` : `plan dir not found: ${dir}`
    return { ...base, title: dirName, step: parsed.step, planDir: dir, problem }
  }
  const planAt = timeIn(entries, 'plan.md')
  const decisionsAt = timeIn(entries, 'decisions.md')
  const title = planAt === null ? null : await derived($, titles, `${dir}/plan.md`, planAt, parseTitle)
  const decisions = decisionsAt === null ? 0
    : await derived($, counts, `${dir}/decisions.md`, decisionsAt, text => parseDecisions(text).decisions)
  return { ...base, title: title ?? dirName, step: parsed.step, planDir: dir, planAt, decisionsAt, decisions }
}

/** The trees scanned: the own tree first, at most MAX_TREES (Q6); how many were left out. */
function scanned(trees: Trees): { roots: string[]; left: number } {
  const rest = trees.roots.filter(root => root !== trees.own)
  const all = [...(trees.own === null ? [] : [trees.own]), ...rest]
  return { roots: all.slice(0, MAX_TREES), left: Math.max(0, all.length - MAX_TREES) }
}

const keyOf = (one: { root: string; ticket: string; at: number }) => `${under(one.root, `.shawarma/${MARKER_PREFIX}${one.ticket}`)}@${one.at}`

/** A listed marker: its tree root, its ticket and its time. */
type Found = { root: string; ticket: string; at: number }
/**
 * The markers to draw, in order, and the signature the check compares (N4): the
 * session's ticket's markers, then, with `others` full, every other marker; with
 * `others` count, the others are counted; hidden, they are left out (skills-4zmj).
 */
function pick(found: Found[], trees: Trees, left: number, ticket: string | null, others: Others): { picked: Found[]; others: Found[];
  signature: string; eligible: Found[] } {
  const ordered = (list: Found[]) => order(list.map(one => ({ ...one, tree: one.root, since: one.at })), trees.own)
  const mine = found.filter(one => ticket !== null && one.ticket === ticket)
  const rest = found.filter(one => ticket === null || one.ticket !== ticket)
  const shown = others === 'full' ? [...ordered(mine), ...ordered(rest)] : ordered(mine)
  const counted = others === 'count' ? rest : []
  const picked = shown.slice(0, MAX_ROWS)
  return { picked, others: counted, eligible: shown,
    signature: `${picked.map(keyOf).join('\n')}\n#${shown.length - picked.length}\n#${left}\n#${counted.length}` }
}

/** cm2l Q1: the problem a row reads when its marker, plan dir or plan files fail to read. */
export const UNREAD = 'could not be read'

/**
 * Every row, in drawing order: the listings are ordered first (own tree,
 * newest, ticket), then at most MAX_ROWS markers are read; the rest only
 * counted (Q6). A row whose files fail to read is drawn as an UNREAD problem
 * row: its ticket, nothing it would have read (cm2l Q1).
 */
async function snapshot($: EngineInterface, trees: Trees, list: Lister, wrote: Wrote = NO_WROTE): Promise<{ rows: Snapshot[];
  hidden: { markers: number; trees: number; others: number; otherTickets: string[] }; listed: string; scan: Scan }> {
  const scan = scanned(trees)
  const answered = new Set<string>()
  const found = await markersOf(list, scan.roots, answered)
  const pathOf = (one: Found) => under(one.root, `.shawarma/${MARKER_PREFIX}${one.ticket}`)
  const byPath = new Map<string, string>()
  for (const one of found) {
    byPath.set(pathOf(one), one.ticket)
    byPath.set(under(trees.reals.get(one.root) ?? one.root, `.shawarma/${MARKER_PREFIX}${one.ticket}`), one.ticket)
  }
  const mine = await settle($, found, wrote, byPath)
  const { picked, others, eligible, signature: listed } = pick(found, trees, scan.left, mine.ticket, othersMode)
  const shown = eligible.length
  const facts: Scan = { status: 'ok', trees: answered, paths: new Set(found.map(pathOf)), shown: new Set(eligible.map(pathOf)) }
  const hidden = { markers: shown - picked.length, trees: scan.left, others: others.length,
    otherTickets: [...new Set(others.map(one => one.ticket))].sort().slice(0, MAX_ROWS) }
  for (const marker of realDirs.keys()) if (!facts.paths.has(marker)) realDirs.delete(marker)
  for (const marker of lateDirs.keys()) if (!facts.paths.has(marker)) lateDirs.delete(marker)
  if (picked.length === 0) return { rows: [], hidden, listed, scan: facts }
  const { startedAt } = await bounded($, $.session.usage())
  const now = await $.clock.now()
  const rows: Snapshot[] = []
  for (const one of picked) {
    const row = await rowOf($, list, one, startedAt, now, trees.reals.get(one.root) ?? one.root).then(
      made => ({ ...made, isOtherTree: one.root !== trees.own }), (err: unknown) => {
      $.ui.log(`shawarma-companion: ${String(err)}`, { to: 'debug' })
      return null
    })
    if (row !== null) {
      rows.push(row)
      continue
    }
    const marker = under(one.root, `.shawarma/${MARKER_PREFIX}${one.ticket}`)
    rows.push({ ticket: one.ticket, marker, tree: one.root, since: one.at, isEarlier: !(one.at > startedAt + 1),
      isStale: isStaleAt(one.at, now), decisions: 0, planDir: '', planAt: null, decisionsAt: null, title: '', step: '',
      problem: UNREAD, isOtherTree: one.root !== trees.own })
  }
  return { rows, hidden, listed, scan: facts }
}

/** Q1: the main working directory read again; a give-up or a failure forgets it and marks it lost. */
async function readMainCwd($: EngineInterface): Promise<void> {
  const read = await bounded($, $.session.cwd()).catch(() => null)
  mainCwd = read
  isCwdLost = read === null
}

/**
 * Never throws: a failed discovery or pass draws nothing, and a row whose files fail to read is drawn as
 * `could not be read`, never with a value read earlier.
 * `wrote`: the tickets of the markers this session's call just wrote, in order (skills-4zmj).
 */
async function refresh($: EngineInterface, trees: Trees | null = null, list: Lister = lister($), isSub = false,
  wrote: Wrote = NO_WROTE): Promise<void> {
  const next = await (async () => {
    const at = trees ?? (await discover($, isSub))
    if (isCwdLost) throw new Error('working directory not read')
    lastTrees = at
    return snapshot($, at, list, wrote)
  })().catch((err: unknown) => {
    $.ui.log(`shawarma-companion: ${String(err)}`, { to: 'debug' })
    return { rows: [] as Snapshot[], hidden: { markers: 0, trees: 0, others: 0, otherTickets: [] as string[] }, listed: null,
      scan: NO_SCAN('failed') }
  })
  lastListed = next.listed
  lastScan = next.scan
  await update($, rowsAtom, () => next.rows)
  await update($, hiddenAtom, () => next.hidden)
  // cm2l Q3: a failed refresh while the check runs keeps it running, so the rows come back once the error clears.
  watch($, next.rows.length > 0 || moreText(next.hidden.markers, next.hidden.trees, next.hidden.others) !== null
    || (next.scan.status === 'failed' && check !== null))
}

/** cm2l Q3: a check that throws acts as a failed refresh: no rows, no counts, the scan failed; the check goes on. */
async function failed($: EngineInterface): Promise<void> {
  lastScan = NO_SCAN('failed')
  lastListed = null
  await update($, rowsAtom, () => [])
  await update($, hiddenAtom, () => ({ markers: 0, trees: 0, others: 0, otherTickets: [] as string[] }))
}

/** Starts the check when a row or the more-row is drawn (round 3 R3-3), stops it when neither is. */
function watch($: EngineInterface, isDrawn: boolean): void {
  if (!isDrawn || !isBandOn) {
    check?.cancel()
    check = null
  } else if (check === null) {
    check = $.clock.every(CHECK_MS, () => void stale($).catch(() => failed($)).catch(() => undefined))
  }
}

/**
 * Lists only: each tree's `.shawarma` and each drawn plan dir, at most W + M
 * calls, no read and no stat (Q3). A refresh, reusing those listings, only
 * when a marker appeared, went or changed time, or a drawn plan dir's plan.md
 * or decisions.md did. A row that could not be read, or whose plan dir is not
 * readable, starts the refresh every pass (cm2l Q2, Q4); the refresh asks the
 * plan dir's real path before it lists it. A plan dir the row says is not found
 * was not confirmed inside its tree since it was last found missing: it is not
 * listed, only asked whether it exists, and a change in that (found now), or a
 * failed ask, starts the refresh (R4).
 */
async function stale($: EngineInterface): Promise<void> {
  const rows = await read($, rowsAtom)
  const hidden = await read($, hiddenAtom)
  if (rows.length === 0 && moreText(hidden.markers, hidden.trees, hidden.others ?? 0) === null && lastScan.status !== 'failed') {
    return watch($, false)
  }
  if (lastTrees === null || isCwdLost) {
    // W3-R1, W3-R3: after a lost read, the check reads the directory again and finds the trees from it.
    if (isCwdLost) await readMainCwd($)
    await refresh($); return
  }
  const trees = lastTrees
  const list = lister($)
  const scan = scanned(trees)
  // A9i: the timer reads the session's own directory; a `/cd` with no tool call moves the own tree here.
  await readMainCwd($)
  // W3-R3: the check's own read lost empties the band now, not at the next tick.
  if (isCwdLost) { await refresh($); return }
  const found = await markersOf(list, scan.roots)
  const mine = await settle($, found, NO_WROTE, new Map())
  let isChanged = lastListed === null || pick(found, trees, scan.left, mine.ticket, othersMode).signature !== lastListed
  for (const row of rows) {
    if (isChanged) break
    // cm2l Q2: a row that could not be read is read again each pass, for as long as it fails; so is a plan dir that did
    // not list (Q4): the refresh asks its real path first, as at any update, then lists it.
    if (row.problem === UNREAD || row.problem?.startsWith('plan dir not readable') === true) {
      isChanged = true
      continue
    }
    if (row.planDir === '') continue
    if (row.problem?.startsWith('plan dir not') === true) {
      // cm2l: an exists that rejects starts the refresh, which draws the row again from what it reads now.
      const isThere = await $.fs.exists(row.planDir).catch(() => null)
      isChanged = isThere === null || isThere !== row.problem.startsWith('plan dir not readable')
      continue
    }
    const entries = await list(row.planDir)
    isChanged = entries === null || timeIn(entries, 'plan.md') !== row.planAt || timeIn(entries, 'decisions.md') !== row.decisionsAt
  }
  if (isChanged) { await refresh($, trees, list); return }
  // Q5: a row crosses 12 h (or out of the future window) with no file change: flip it on the clock, no file call.
  const now = await $.clock.now()
  if (rows.some(row => isStaleAt(row.since, now) !== row.isStale)) {
    await update($, rowsAtom, all => all.map(row => ({ ...row, isStale: isStaleAt(row.since, now) })))
  }
}

/** Opens the pane on `marker`; never throws. */
export async function openOn($: EngineInterface, marker: string | null): Promise<{ isOpen: boolean; err?: unknown }> {
  // try, not .catch: a call that throws before it returns a promise must not reject openOn (skills-15ej).
  try { await update($, chosen, () => marker) } catch { /* the pane opens on the earlier choice */ }
  try {
    await $.ui.open({ id: PANE, title: 'Shawarma' })
    return { isOpen: true }
  } catch (err) {
    return { isOpen: false, err }
  }
}

/** Button keys, one per ticket; a ticket live in two trees gets its index too. */
function keysOf(rows: readonly Snapshot[]): string[] {
  return rows.map((row, i) => (rows.filter(other => other.ticket === row.ticket).length > 1 ? `row:${row.ticket}:${i}` : `row:${row.ticket}`))
}

/** Whether a tool or command result says the call failed or was refused (`isError`, `deny`). */
function isRefused(result: unknown): boolean {
  return result === null || typeof result !== 'object' || (result as { isError?: unknown }).isError === true
    || (result as { deny?: unknown }).deny !== undefined
}

/** skills-4zmj Q1: the `others` setting, read at register. */
let othersMode: Others = 'hidden'

/** skills-4zmj D1, D2: a main-session call of the shawarma skill naming a ticket sets it and arms the next write. */
async function onSkill($: EngineInterface, skill: unknown, args: unknown): Promise<boolean> {
  const ticket = skillTicket(skill, args)
  if (ticket === null) return false
  // skills-zthu Q4, W3-R1 to W3-R5: the ticket is set for the session answering now; if that read
  // fails, for `seen`, the latest id read that counted (null when none has).
  const asked = await bounded($, $.session.id()).catch(() => null)
  const id = typeof asked === 'string' && asked !== '' ? asked : null
  if (id !== null) seen = id
  // A name longer than a file name can be names no marker: the session waits for its own write, storing no long text.
  await setOwn($, { ticket: fitsName(ticket) ? ticket : null, isArmed: true, for: id ?? seen })
  skillSeq += 1
  return true
}

export const register: Register = (on, options) => {
  isBandOn = options.band === true
  othersMode = othersOf(options.others)
  on('session.start', async ($, e, next) => {
    worktrees.clear()
    lateDirs.clear()
    stored = null
    restoredFor = null
    mainCwd = e.cwd
    isCwdLost = false
    if (options.pane === true) {
      await $.command
        .register({
          name: 'shawarma-companion',
          description: 'Show the active shawarma plans or runs: recap, decisions, amendments',
        })
        .catch((err: unknown) => $.ui.log(`shawarma-companion: ${String(err)}`, { to: 'debug' }))
    }
    await refresh($)
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const isMain = (e as { agentId?: unknown }).agentId === undefined
    if (e.tool === 'Skill') {
      // D1, D3: the Skill tool's input names the skill and its arguments (spike Q2). A call refused or
      // failed beneath sets nothing (review round 1, 3a-F3).
      const input = e as { skill?: unknown; args?: unknown }
      const result = await next(e)
      if (isMain && !isRefused(result) && await onSkill($, input.skill, input.args).catch(() => false)) await refresh($, null, lister($))
      return result
    }
    if (!WRITERS.has(e.tool)) return next(e)
    // The hook's own cwd: a subagent's in a subagent's call (d.ts `$.session.cwd`), for its relative paths.
    const cwd = await bounded($, $.session.cwd()).catch(() => null)
    const seq = skillSeq
    const result = await next(e)
    if (isMain) await readMainCwd($)
    // Q2 (skills-4zmj): the markers the call wrote by path: a file tool's path (relative to the cwd read
    // before the call), or a Bash call's changed files. A call that failed wrote nothing of its own.
    const input = e as { file_path?: unknown; notebook_path?: unknown }
    const path = e.tool === 'NotebookEdit' ? input.notebook_path : e.tool === 'Bash' ? undefined : input.file_path
    const paths = typeof path === 'string' && path !== '' && (path.startsWith('/') || cwd !== null) ? [resolvePath(cwd ?? '/', path)] : []
    if (e.tool === 'Bash' && 'result' in result) paths.push(...changedFiles(result.result).map(one => resolvePath('/', one)))
    const isFailed = (result as { isError?: unknown }).isError === true
    const wrote = { paths: isFailed ? [] : [...new Set(paths.filter(one => markerTicket(one) !== null))], seq }
    await refresh($, null, lister($), !isMain, wrote)
    return result
  })

  on('turn.complete', async ($, e, next) => {
    worktrees.clear()
    lateDirs.clear()
    const isMain = (e as { agentId?: unknown }).agentId === undefined
    if (isMain) await readMainCwd($)
    await refresh($, null, lister($), !isMain)
    return next(e)
  })

  // D3: a typed `/shawarma plan <ticket>` (or `/<plugin>:shawarma …`) arrives here with its arguments (spike Q1).
  // The command runs first: a command that fails beneath (it throws; a command result has no deny)
  // sets nothing, and the call beneath does not wait for the refresh (review round 1, 3a-F3, 3a-F5).
  on('command.run', async ($, e, next) => {
    const result = await next(e)
    if (await onSkill($, e.command, e.args).catch(() => false)) await refresh($, null, lister($))
    return result
  })

  // skills-zthu Q1, Q4: a swap of this process's conversation, heard by a user's mod where the
  // built-in guard passes the classic SessionStart over (live, 2.1.340). `settle` starts no store read
  // or write while it runs. Once it has bound an id, a /clear or /branch from the session the ticket
  // was set for moves the ticket there (D5); the refresh that follows reads any other change as a
  // resume (`follow`).
  on('session.load', async ($, e, next) => {
    // The id answering before the swap is the one it starts from: the held ticket is brought up to it first.
    const asked = await bounded($, $.session.id()).catch(() => null)
    if (typeof asked === 'string' && asked !== '' && swapping === 0) {
      seen = asked
      await follow($, asked)
    }
    const from = (await ownNow($)).for ?? null
    swapping += 1
    let out: Awaited<ReturnType<typeof next>>
    try {
      out = await next(e)
    } finally {
      swapping -= 1
    }
    const to = boundOf(out)
    if (to !== null) {
      if (!isResumeSwap(e) && from !== null && from !== to) keep = { from, to }
      await refresh($, null, lister($))
    }
    return out
  })

  // Review round 1, 3a-F1; skills-zthu Q4: where the classic SessionStart reaches the mod, a /clear
  // (source `clear`) or /branch (`fork`) names the new session: the ticket moves there (D5). A resume
  // needs no mark: `follow` reads the changed id as one.
  on('classic.SessionStart', async ($, e, next) => {
    const { source, session_id: to } = e as { source?: unknown; session_id?: unknown }
    if ((source === 'clear' || source === 'fork') && typeof to === 'string' && to !== '') {
      const from = (await ownNow($)).for ?? null
      if (from !== null && from !== to) keep = { from, to }
    }
    return next(e)
  })

  on('command.run', { command: 'shawarma-companion' }, async $ => {
    const first = (await read($, rowsAtom))[0]?.marker ?? null
    const out = await openOn($, first)
    return out.isOpen ? { text: 'Shawarma pane opened.' } : { text: `Shawarma pane could not open: ${String(out.err)}` }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const rows = await read($, rowsAtom)
    const hidden = await read($, hiddenAtom)
    const more = moreText(hidden.markers, hidden.trees, hidden.others ?? 0)
    // N3: the more-row is drawn even when no other row is.
    if (options.band !== true || (rows.length === 0 && more === null) || e.props.hasSurvey) return next(e)
    // A settings change re-registers the module without a session.start: the
    // first drawing after it restarts the check.
    watch($, true)
    const context =
      options.context === true
        ? await bounded($, $.session.usage()).then(usage => usage.context.percent, () => null)
        : undefined
    if (context === null) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const now = await $.clock.now()
    const keys = keysOf(rows)
    return (
      <Box flexDirection="column">
        {rows.map((row, i) => {
          const key = keys[i] ?? `row:${i}`
          const text = (
            // skills-1tr4 Q1: a row the mod measured short is cut at its end by the host, never wrapped.
            <Text key={key} dimColor={row.isEarlier || row.isStale} wrap="truncate-end">
              {rowText({ ...row, context: i === 0 ? context : undefined }, e.props.bodyColumns, now)}
            </Text>
          )
          if (options.pane !== true) return text
          return (
            <Button key={key} plain onPress={() => void openOn($, row.marker)}>
              {text}
            </Button>
          )
        })}
        {more !== null ? <Text key="more" dimColor>{more.length <= e.props.bodyColumns ? more : `${more.slice(0, Math.max(0, e.props.bodyColumns - 1))}…`}</Text> : null}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Markdown, Text } = $.ui.resolve(e)
    const rows = await read($, rowsAtom)
    // Round 3: every sentence here comes from facts the last scan holds.
    if (lastScan.status === 'failed') return <Text dimColor>Shawarma state could not be read.</Text>
    const want = await read($, chosen)
    const picked = rows.find(one => one.marker === want)
    if (want !== null && picked === undefined) {
      const ticket = ticketOf(want.split('/').pop() ?? '') ?? want
      return <Text dimColor>{clean(`${ticket}: ${reasonFor(want)}`)}</Text>
    }
    if (rows.length === 0) {
      const hidden = await read($, hiddenAtom)
      const more = moreText(hidden.markers, hidden.trees, hidden.others ?? 0)
      const line = lastScan.status === 'none' ? 'No scan has run since the mod loaded.'
        : more !== null ? `No row drawn: ${more}` : 'No shawarma marker in the last scan.'
      const away = hidden.otherTickets ?? []
      return <Text dimColor>{clean(away.length === 0 ? line : `${line}\nOther runs: ${away.map(one => clean(one)).join(', ')}`, true)}</Text>
    }
    const row = picked ?? rows[0]!
    // N2: the others with their labels, never called live.
    const others = rows.filter(one => one !== row)
      .map(one => `${one.ticket}${one.isStale ? ' (stale)' : one.isEarlier ? ' (earlier session)' : ''}`)
    const away = (await read($, hiddenAtom)).otherTickets ?? []
    // B6d: each name with no line break, so a ticket cannot open a Markdown line of its own.
    const lines2 = [...(others.length === 0 ? [] : [`Other tickets: ${others.map(one => clean(one)).join(', ')}`]),
      ...(away.length === 0 ? [] : [`Other runs: ${away.map(one => clean(one)).join(', ')}`])]
    const header = lines2.length === 0 ? null : clean(lines2.join('\n'), true)
    const label = labelOf(row)
    const problemLine = (problem: string) => {
      const line = <Text dimColor>{clean(`${label}shawarma: ${row.ticket}: ${problem} (${row.marker})`)}</Text>
      return header === null ? line : <Box flexDirection="column">{line}<Text dimColor>{header}</Text></Box>
    }
    if (row.planDir === '' && row.step !== 'trivial') return problemLine(row.problem ?? 'malformed marker')
    if (row.step === 'trivial') {
      const parts = [`${label}**${row.ticket}** · trivial`, ...(header === null ? [] : [header]), 'Trivial run: no brief.']
      return <Box flexDirection="column"><Markdown text={clean(parts.join('\n\n'), true)} /></Box>
    }
    // R4, R5: a plan dir the refresh found missing or unreadable was not confirmed inside since: its real path first.
    // A late answer this turn (the refresh's or the pane's own) reads as missing without asking again.
    let isMissing = false
    if (row.problem?.startsWith('plan dir not') === true) {
      const kept = lateDirs.get(row.marker)
      const isKept = kept !== undefined && kept.at === row.since && kept.dir === row.planDir
      const out = isKept ? { kind: 'late' as const } : await within($, $.fs.stat(row.planDir, { resolve: true }))
      if (out.kind === 'late') lateDirs.set(row.marker, { at: row.since, dir: row.planDir })
      const real = out.kind === 'ok' ? (out.value?.realPath ?? null) : null
      if (real !== null && !isInside(lastTrees?.reals.get(row.tree) ?? row.tree, real)) return problemLine('plan dir outside its tree')
      isMissing = real === null
    }
    const files = isMissing ? [null, null] as [null, null] : await planFiles($, row.planDir).catch((err: unknown) => String(err))
    if (typeof files === 'string') {
      return <Text dimColor>{clean(`The plan files could not be read: ${files}`)}</Text>
    }
    const [plan, decisions] = files
    const dated = decisions === null ? [] : decisionRows(decisions)
    const parts = [
      `${label}**${row.title}** · ${row.step}`,
      ...(header === null ? [] : [header]),
      plan === null ? '_No brief yet: the plan is in progress._' : `### Recap\n\n${section(plan, 1) ?? '_§1 not found._'}`,
      `### Decisions\n\n${dated.length === 0 ? '_None recorded._' : dated.map(line => `- ${line}`).join('\n')}`,
      ...(plan === null ? [] : [
        `### Amendments\n\n${section(plan, 9) ?? '_§9 not found._'}`,
        `### Red set\n\n${redSet(plan) ?? '_No predicted red set in §4._'}`,
      ]),
    ]
    return (
      <Box flexDirection="column">
        <Markdown text={clean(parts.join('\n\n'), true)} />
      </Box>
    )
  })
}
