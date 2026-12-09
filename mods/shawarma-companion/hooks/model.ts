// Pure parsing and layout: no `$`, so tests call these directly.

/** A marker's file name under `<tree root>/.shawarma/`: `active-<ticket>`. */
export const MARKER_PREFIX = 'active-'

/** Q5: a marker not rewritten for this long reads `stale:`. */
export const STALE_MS = 12 * 3600 * 1000
/** Q5: a marker dated more than this past now reads `stale:`. */
export const FUTURE_MS = 60_000
/** Q6: at most this many worktrees are scanned, the own tree first. */
export const MAX_TREES = 50
/** Q6: at most this many markers are read and drawn, in drawing order. */
export const MAX_ROWS = 20

/** Q5: stale when not rewritten for STALE_MS, or dated more than FUTURE_MS ahead of `now`. */
export function isStaleAt(at: number, now: number): boolean {
  return now - at > STALE_MS || at > now + FUTURE_MS
}

/**
 * The more-row (Q6, round 2 N3): `+<n> more not shown` for listed markers not
 * read, `<k> worktree(s) not scanned` for trees past MAX_TREES; null when both are 0.
 */
export function moreText(markers: number, trees: number, others = 0): string | null {
  const parts = [
    ...(markers > 0 ? [`+${markers} more not shown`] : []),
    // skills-4zmj: other sessions' runs may be in this session's own tree, so the count names no tree.
    ...(others > 0 ? [`${others} ${others === 1 ? 'other run' : 'other runs'}`] : []),
    ...(trees > 0 ? [`${trees} ${trees === 1 ? 'worktree' : 'worktrees'} not scanned`] : []),
  ]
  return parts.length === 0 ? null : parts.join(' · ')
}

/**
 * The label a row's title carries: `other tree: ` when the row is in a tree
 * that is not the current one (s6qg Q2), then `stale: `, `earlier session: `
 * or nothing (Q5 order).
 */
export function labelOf(row: { isStale?: boolean; isEarlier: boolean; isOtherTree?: boolean }): string {
  const where = row.isOtherTree === true ? 'other tree: ' : ''
  return `${where}${row.isStale === true ? 'stale: ' : row.isEarlier ? 'earlier session: ' : ''}`
}

/**
 * skills-4zmj: the session's ticket, and whether a marker its own calls write may set it
 * (`isArmed`): at start, after a skill call and after a resume, until the ticket's marker is
 * listed or the session's own write is taken. Only the ticket is stored (Q3). skills-zthu Q4:
 * `for` is the session id the ticket was set for, null when unknown (an id read that failed, or
 * session state 0.4.0 wrote): it is stored only under that id.
 */
export type Own = { ticket: string | null; isArmed: boolean; for?: string | null }
export const NO_OWN: Own = { ticket: null, isArmed: true, for: null }
/** skills-4zmj Q1: which other sessions' runs the band shows. */
export type Others = 'hidden' | 'count' | 'full'
export const othersOf = (value: unknown): Others => (value === 'count' || value === 'full' ? value : 'hidden')
/** The store key of a session's ticket. */
export const ownKey = (sessionId: string) => `ticket:${sessionId}`
/**
 * The longest file name common file systems hold, in UTF-16 units: APFS and NTFS count 255 of them,
 * ext4 255 bytes, which are never fewer (review round 1, 3a-F6).
 */
export const MAX_NAME_UNITS = 255
/** Whether `active-<ticket>` fits in a file name on some common file system: a longer ticket can name no marker (lane A1-a, A7-a). */
export function fitsName(ticket: string): boolean {
  return MARKER_PREFIX.length + ticket.length <= MAX_NAME_UNITS
}
/** A stored ticket entry `{ ticket, at }`, or null when the value has another shape or a ticket no marker can name. */
export function parseOwn(value: unknown): { ticket: string | null; at: number } | null {
  if (value === null || typeof value !== 'object') return null
  const { ticket, at } = value as { ticket?: unknown; at?: unknown }
  if (!(ticket === null || (typeof ticket === 'string' && ticket !== '' && fitsName(ticket)))) return null
  return typeof at === 'number' && Number.isFinite(at) ? { ticket, at } : null
}
/**
 * skills-4zmj D2: the ticket a call of the shawarma skill names: the skill `shawarma` or
 * `<plugin>:shawarma`, its arguments `plan <ticket> …` or `run <ticket> …`; else null.
 */
export function skillTicket(skill: unknown, args: unknown): string | null {
  if (typeof skill !== 'string' || !(skill === 'shawarma' || skill.endsWith(':shawarma'))) return null
  const named = /^(?:plan|run)\s+(\S+)/.exec(typeof args === 'string' ? args : '')
  return named?.[1] ?? null
}
/** The ticket of a marker path `<tree>/.shawarma/active-<ticket>`, else null. */
export function markerTicket(path: string): string | null {
  const at = path.lastIndexOf('/')
  return path.slice(0, at).endsWith('/.shawarma') ? ticketOf(path.slice(at + 1)) : null
}

/** One session's saved claims (s6qg Q4, before skills-4zmj): read only to age them out. */
export type Claimed = { trees: string[]; at: number }
/** Q4: a store entry untouched for this long is pruned. */
export const CLAIM_TTL_MS = 30 * 24 * 3600 * 1000
/** The store key of a session's claims. */
export const claimKey = (sessionId: string) => `claims:${sessionId}`

/**
 * skills-bnbu Q2: where a session's prune starts among `count` keys: FNV-1a of
 * the id, mod `count`, so sessions start at different keys and one entry that
 * never answers stops none of them for good. 0 when `count` is 0.
 */
export function pruneStart(sessionId: string, count: number): number {
  if (count <= 0) return 0
  let hash = 0x811c9dc5
  for (let i = 0; i < sessionId.length; i++) {
    hash ^= sessionId.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash % count
}

/** A stored claims entry, or null when the value has another shape (an older or foreign write). */
export function parseClaimed(value: unknown): Claimed | null {
  if (value === null || typeof value !== 'object') return null
  const { trees, at } = value as { trees?: unknown; at?: unknown }
  if (!Array.isArray(trees) || !trees.every(tree => typeof tree === 'string' && tree.startsWith('/'))) return null
  return typeof at === 'number' && Number.isFinite(at) ? { trees: trees as string[], at } : null
}

/**
 * s6qg Q3: the absolute paths a Bash call changed, from its result's internal
 * `bashEditDiff.changedFiles`; empty when the field is absent or has another
 * shape, so a change in it only takes fewer markers (skills-4zmj Q2).
 */
export function changedFiles(result: unknown): string[] {
  if (result === null || typeof result !== 'object') return []
  const diff = (result as { bashEditDiff?: unknown }).bashEditDiff
  if (diff === null || typeof diff !== 'object') return []
  const files = (diff as { changedFiles?: unknown }).changedFiles
  return Array.isArray(files) ? files.filter((file): file is string => typeof file === 'string' && file.startsWith('/')) : []
}

/** `name` under the folder `root`; a root of `/` gives `/<name>`. */
export function under(root: string, name: string): string {
  return root === '/' ? `/${name}` : `${root}/${name}`
}

/** The ticket a `.shawarma/` entry name carries, or null when it is not a marker. */
export function ticketOf(name: string): string | null {
  return name.startsWith(MARKER_PREFIX) && name.length > MARKER_PREFIX.length ? name.slice(MARKER_PREFIX.length) : null
}

export type Marker = { kind: 'plan'; planDir: string; step: string } | { kind: 'trivial'; step: 'trivial' }

/**
 * Line 1: the plan dir, relative to the tree root or absolute; when line 2 is
 * `trivial`, the ticket id. Line 2: `plan <step>`, `run <wave>` or `trivial`.
 * Exactly two lines after trimming. Anything else is malformed: null. The plan
 * dir is `resolvePath(treeRoot, line 1)`, `.` and `..` folded; it may lie
 * outside the tree: the caller (`rowOf` in register.tsx, through
 * `isPlanInside`) checks the text with `isInside`, then the real path (D11,
 * R1, R3).
 */
export function parseMarker(text: string, treeRoot: string): Marker | null {
  const lines = text.split('\n').map(line => line.trim())
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  if (lines.length !== 2) return null
  const first = (lines[0] ?? '').replace(/\/+$/, '')
  const step = lines[1] ?? ''
  if (first === '') return null
  if (step === 'trivial') return { kind: 'trivial', step }
  if (!/^(plan|run) \S/.test(step)) return null
  return { kind: 'plan', planDir: resolvePath(treeRoot, first), step }
}

/** Whether `path` is `root` or under it, at a `/` boundary (`/repo-evil` is not under `/repo`); a root of `/` holds every path. */
export function isInside(root: string, path: string): boolean {
  return root === '/' || path === root || path.startsWith(`${root}/`)
}

/** One record of `git worktree list --porcelain`. */
export type Worktree = { path: string; isBare: boolean; isPrunable: boolean; isLocked: boolean; isDetached: boolean }

/**
 * The records of `git worktree list --porcelain -z`, the main checkout first:
 * each attribute ends in NUL, each record in one more NUL, so a path holding a
 * newline stays one path (lane 3a F1). Null when the output holds no NUL or no
 * `worktree /<abs>` record (garbage, empty, or the newline form).
 */
export function parseWorktrees(stdout: string): Worktree[] | null {
  if (!stdout.includes('\0')) return null
  const records: Worktree[] = []
  let fields: string[] = []
  const flush = () => {
    const head = fields[0] ?? ''
    if (head.startsWith('worktree /')) {
      const has = (word: string) => fields.some(field => field === word || field.startsWith(`${word} `))
      records.push({ path: head.slice('worktree '.length).replace(/\/+$/, '') || '/', isBare: has('bare'),
        isPrunable: has('prunable'), isLocked: has('locked'), isDetached: has('detached') })
    }
    fields = []
  }
  for (const field of stdout.split('\0')) {
    if (field === '') flush()
    else fields.push(field)
  }
  flush()
  return records.length === 0 ? null : records
}

/** The folder above `path` (`/` above itself). */
export function parentOf(path: string): string {
  const cut = path.replace(/\/+$/, '').lastIndexOf('/')
  return cut <= 0 ? '/' : path.slice(0, cut)
}

/** `rel` against the folder `base`, `.` and `..` folded; an absolute `rel` as it is. */
export function resolvePath(base: string, rel: string): string {
  const parts: string[] = []
  for (const part of `${rel.startsWith('/') ? '' : `${base}/`}${rel}`.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return `/${parts.join('/')}`
}

/** The folder a `.git` file's `gitdir: <path>` line names, resolved against `dir`; null without one. */
export function parseGitdir(text: string, dir: string): string | null {
  const line = lines(text).find(one => one.startsWith('gitdir:'))
  const path = line?.slice('gitdir:'.length).trim() ?? ''
  return path === '' ? null : resolvePath(dir, path)
}

/** The tree holding `cwd`: the longest root that is `cwd` or one of its parents, else null. */
export function ownTree(cwd: string, roots: readonly string[]): string | null {
  let best: string | null = null
  for (const root of roots) {
    if (isInside(root, cwd) && (best === null || root.length > best.length)) best = root
  }
  return best
}

/** Rows in drawing order: the own tree's first, then newest first, the ticket breaking a tie. */
export function order<R extends { tree: string; since: number; ticket: string }>(rows: readonly R[], own: string | null): R[] {
  return [...rows].sort((a, b) =>
    Number(b.tree === own) - Number(a.tree === own) || b.since - a.since || (a.ticket < b.ticket ? -1 : a.ticket > b.ticket ? 1 : 0))
}

/**
 * Control characters (C0, DEL, C1), which a surface refuses to draw, and bidi
 * controls (U+061C, U+200E, U+200F, U+202A-U+202E, U+2066-U+2069), which can
 * reorder a row (lane 3a F5), and the line and paragraph separators U+2028,
 * U+2029 (round 2 N6), as spaces; `\n` kept only when asked. skills-1tr4: then
 * the characters that draw nothing (HIDDEN) are dropped, except inside an RGI
 * emoji and a variation selector after a visible start of its cluster (Q2), with a
 * space where a drop would join two clusters (D4).
 */
export function clean(text: string, keepNewlines = false): string {
  const spaced = text
    .replace(keepNewlines ? /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g : /[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069\u2028\u2029]/g, ' ')
  if (!HIDDEN_ANY.test(spaced)) return spaced
  // Only the clusters holding a hidden character change; the text between them is copied.
  const clusters = GRAPHEMES.segment(spaced)
  let out = ''
  let from = 0
  let last = ''
  let dropped = false
  const append = (piece: string, changed: boolean) => {
    // A dropped character must not join two clusters into one (an emoji and a
    // mark, two regional indicators into another flag): a space keeps them apart.
    const glue = (dropped || changed) && last !== '' && mayJoin(last, piece) && firstCluster(`${last}${String.fromCodePoint(piece.codePointAt(0) as number)}`) !== last ? ' ' : ''
    out += `${glue}${piece}`
    // A cluster that lost characters may now join the next one, as a dropped one does.
    dropped = changed
  }
  for (const match of spaced.matchAll(HIDDEN)) {
    if (match.index < from) continue
    const at = clusters.containing(match.index) as { segment: string; index: number }
    if (at.index > from) {
      append(spaced.slice(from, at.index), false)
      last = (clusters.containing(at.index - 1) as { segment: string }).segment
    }
    const kept = keepVisible(at.segment)
    if (kept === '') dropped = true
    else {
      append(kept, kept !== at.segment)
      last = lastCluster(kept)
    }
    from = at.index + at.segment.length
  }
  if (from < spaced.length) append(spaced.slice(from), false)
  return out
}

/**
 * Whether `next` may join the cluster `last` ends with: false only when `next`
 * starts with printable ASCII and `last` does not end with a prepended mark
 * (UAX #29 GB9b), the one rule that joins an ASCII character to what is before
 * it. A cheap test before the exact one.
 */
export function mayJoin(last: string, next: string): boolean {
  return !/^[\u0020-\u007E]/.test(next) || PREPENDED.test(last)
}

/**
 * One cluster less the characters that draw nothing: the RGI emoji it starts
 * with is kept whole, and a variation selector after a visible first character.
 */
function keepVisible(cluster: string): string {
  const emoji = EMOJI_PREFIX.exec(cluster)?.[0] ?? ''
  const rest = cluster.slice(emoji.length)
  const based = emoji !== '' || !HIDDEN_ANY.test(String.fromCodePoint(cluster.codePointAt(0) as number))
  return `${emoji}${rest.replace(HIDDEN, (ch: string, at: number) => (based && (emoji !== '' || at > 0) && SELECTOR.test(ch) ? ch : ''))}`
}

function firstCluster(text: string): string {
  for (const { segment } of GRAPHEMES.segment(text)) return segment
  return ''
}

function lastCluster(text: string): string {
  let last = ''
  for (const { segment } of GRAPHEMES.segment(text)) last = segment
  return last
}

/**
 * skills-1tr4: characters that draw nothing: Default_Ignorable_Code_Point and
 * the host's hidden list (U+FFF9-U+FFFB, U+1107F, U+13430-U+1343F, U+16FE4),
 * less the joiners U+200C and U+200D, which shape the text around them (Q4).
 */
const HIDDEN_SRC = '[\\u00AD\\u034F\\u115F\\u1160\\u17B4\\u17B5\\u180B-\\u180F\\u200B\\u2060-\\u206F\\u3164\\uFE00-\\uFE0F\\uFEFF\\uFFA0\\uFFF0-\\uFFFB\\u{1107F}\\u{13430}-\\u{1343F}\\u{16FE4}\\u{1BCA0}-\\u{1BCA3}\\u{1D173}-\\u{1D17A}\\u{E0000}-\\u{E0FFF}]'
const HIDDEN = new RegExp(HIDDEN_SRC, 'gu')
const HIDDEN_ANY = new RegExp(HIDDEN_SRC, 'u')
const PREPENDED = /[\u0600-\u0605\u06DD\u070F\u0890\u0891\u08E2\u0D4E\u{110BD}\u{110CD}\u{111C2}\u{111C3}\u{1193F}\u{11941}\u{11A84}-\u{11A89}\u{113D1}\u{11D46}\u{11F02}]$/u
const SELECTOR = /^[\u180B-\u180D\u180F\uFE00-\uFE0F\u{E0100}-\u{E01EF}]$/u
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
// The `v` flag (a property of strings) is built at run time: the mod's tsconfig targets es2023.
const EMOJI_PREFIX = new RegExp('^\\p{RGI_Emoji}', 'v')
/** A keycap base with VS16, or a regional indicator (alone or paired): 2 cells. */
const EMOJI_START = /^(?:[0-9#*]\uFE0F|[0-9#*]?\u20E3|\p{Regional_Indicator})/u
/** The host adds a cell to these when its table says 1 (research report §1, `e0r`). */
const HOST_PLUS_ONE = /[\u17A4\u17D8\u261D\u26F9\u270C\u270D\u2E3A\u2E3B\u3248-\u324F\u{1F3CB}\u{1F3CC}\u{1F574}\u{1F575}\u{1F590}\u{1F93B}\u{1F946}]/u
/** The prepended concatenation marks, format characters drawn as a visible sign: 1 cell (lane A3). */
const SHOWN_FORMAT = /^[\u0600-\u0605\u06DD\u070F\u0890\u0891\u08E2\u{110BD}\u{110CD}]$/u
// Review round 1: the Mongolian free variation selectors `clean` keeps after their letter; the host counts each 1 cell.
const MONGOLIAN_SELECTOR = /^[\u180B-\u180D\u180F]$/u
const REGIONAL = /^\p{Regional_Indicator}$/u
const ZERO = /^[\p{Mn}\p{Me}\p{Cf}\p{Default_Ignorable_Code_Point}]$/u
const SPACING_MARK = /^\p{Mc}$/u
/** East_Asian_Width W and F at Unicode 17.0.0, unassigned CJK defaults included: [first, last] pairs. */
const WIDE: readonly number[] = [0x1100,0x115F,0x231A,0x231B,0x2329,0x232A,0x23E9,0x23EC,0x23F0,0x23F0,0x23F3,0x23F3,0x25FD,0x25FE,0x2614,0x2615,0x2630,0x2637,0x2648,0x2653,0x267F,0x267F,0x268A,0x268F,0x2693,0x2693,0x26A1,0x26A1,0x26AA,0x26AB,0x26BD,0x26BE,0x26C4,0x26C5,0x26CE,0x26CE,0x26D4,0x26D4,0x26EA,0x26EA,0x26F2,0x26F3,0x26F5,0x26F5,0x26FA,0x26FA,0x26FD,0x26FD,0x2705,0x2705,0x270A,0x270B,0x2728,0x2728,0x274C,0x274C,0x274E,0x274E,0x2753,0x2755,0x2757,0x2757,0x2795,0x2797,0x27B0,0x27B0,0x27BF,0x27BF,0x2B1B,0x2B1C,0x2B50,0x2B50,0x2B55,0x2B55,0x2E80,0x2E99,0x2E9B,0x2EF3,0x2F00,0x2FD5,0x2FF0,0x303E,0x3041,0x3096,0x3099,0x30FF,0x3105,0x312F,0x3131,0x318E,0x3190,0x31E5,0x31EF,0x321E,0x3220,0x3247,0x3250,0xA48C,0xA490,0xA4C6,0xA960,0xA97C,0xAC00,0xD7A3,0xF900,0xFAFF,0xFE10,0xFE19,0xFE30,0xFE52,0xFE54,0xFE66,0xFE68,0xFE6B,0xFF01,0xFF60,0xFFE0,0xFFE6,0x16FE0,0x16FE4,0x16FF0,0x16FF6,0x17000,0x18CD5,0x18CFF,0x18D1E,0x18D80,0x18DF2,0x1AFF0,0x1AFF3,0x1AFF5,0x1AFFB,0x1AFFD,0x1AFFE,0x1B000,0x1B122,0x1B132,0x1B132,0x1B150,0x1B152,0x1B155,0x1B155,0x1B164,0x1B167,0x1B170,0x1B2FB,0x1D300,0x1D356,0x1D360,0x1D376,0x1F004,0x1F004,0x1F0CF,0x1F0CF,0x1F18E,0x1F18E,0x1F191,0x1F19A,0x1F200,0x1F202,0x1F210,0x1F23B,0x1F240,0x1F248,0x1F250,0x1F251,0x1F260,0x1F265,0x1F300,0x1F320,0x1F32D,0x1F335,0x1F337,0x1F37C,0x1F37E,0x1F393,0x1F3A0,0x1F3CA,0x1F3CF,0x1F3D3,0x1F3E0,0x1F3F0,0x1F3F4,0x1F3F4,0x1F3F8,0x1F43E,0x1F440,0x1F440,0x1F442,0x1F4FC,0x1F4FF,0x1F53D,0x1F54B,0x1F54E,0x1F550,0x1F567,0x1F57A,0x1F57A,0x1F595,0x1F596,0x1F5A4,0x1F5A4,0x1F5FB,0x1F64F,0x1F680,0x1F6C5,0x1F6CC,0x1F6CC,0x1F6D0,0x1F6D2,0x1F6D5,0x1F6D8,0x1F6DC,0x1F6DF,0x1F6EB,0x1F6EC,0x1F6F4,0x1F6FC,0x1F7E0,0x1F7EB,0x1F7F0,0x1F7F0,0x1F90C,0x1F93A,0x1F93C,0x1F945,0x1F947,0x1F9FF,0x1FA70,0x1FA7C,0x1FA80,0x1FA8A,0x1FA8E,0x1FAC6,0x1FAC8,0x1FAC8,0x1FACD,0x1FADC,0x1FADF,0x1FAEA,0x1FAEF,0x1FAF8,0x20000,0x2FFFD,0x30000,0x3FFFD]

function isWide(cp: number): boolean {
  let lo = 0
  let hi = WIDE.length / 2 - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (cp < (WIDE[mid * 2] as number)) hi = mid - 1
    else if (cp > (WIDE[mid * 2 + 1] as number)) lo = mid + 1
    else return true
  }
  return false
}

/**
 * skills-1tr4: the cells one grapheme cluster takes, never fewer than the host
 * counts where the research could see its rule. An RGI emoji, a keycap or a
 * regional indicator the cluster starts with is 2; each other code point is 2
 * when wide or a regional indicator, 1 for a spacing mark, a visible format
 * character (SHOWN_FORMAT) or a kept Mongolian selector, 0 for another non-spacing mark, format or ignorable
 * character, 1 for any other. A cluster is at least 1 cell, at least 2 plus its
 * spacing marks with U+FE0F after its start, and 2 for a host-plus-one character
 * the sum puts at 1.
 */
function clusterWidth(cluster: string): number {
  const head = EMOJI_PREFIX.exec(cluster)?.[0] ?? EMOJI_START.exec(cluster)?.[0] ?? ''
  let cells = head === '' ? 0 : 2
  let marks = 0
  for (const ch of cluster.slice(head.length)) {
    const cp = ch.codePointAt(0) as number
    if (SPACING_MARK.test(ch)) marks += 1
    cells += isWide(cp) || REGIONAL.test(ch) ? 2 : SPACING_MARK.test(ch) || SHOWN_FORMAT.test(ch) || MONGOLIAN_SELECTOR.test(ch) ? 1 : ZERO.test(ch) ? 0 : 1
  }
  // U+FE0F after the start: 2 cells for the emoji, and the host still adds each spacing mark (lane A3).
  if (cluster.indexOf('\uFE0F') > 0) cells = Math.max(cells, 2 + marks)
  return cells <= 1 ? (HOST_PLUS_ONE.test(cluster) ? 2 : 1) : cells
}

/** skills-1tr4: the cells `text` takes on one terminal row. */
export function cellWidth(text: string): number {
  let cells = 0
  for (const { segment } of GRAPHEMES.segment(text)) cells += clusterWidth(segment)
  return cells
}

/** skills-1tr4: the longest run of whole clusters from the start of `text` that fits `room` cells. */
function headCells(text: string, room: number): string {
  let out = ''
  let cells = 0
  for (const { segment } of GRAPHEMES.segment(text)) {
    const w = clusterWidth(segment)
    if (cells + w > room) break
    out += segment
    cells += w
  }
  return out
}

/** Lines ending in `\r\n`, `\r` or `\n`. */
export function lines(text: string): string[] {
  return text.split(/\r\n|\r|\n/)
}

/** The `Predicted red set` line of §4, else null. */
export function redSet(plan: string): string | null {
  const body = section(plan, 4)
  const line = body?.split('\n').find(one => one.startsWith('Predicted red set'))
  return line ?? null
}

export type Decisions = { decisions: number }

/**
 * One decision per row `<date> | <label> | <decision> | <why>`: a line that
 * starts with a `YYYY-MM-DD` date followed by `|`, a leading `|` allowed (a
 * Markdown table). The label is not read: the skill does not define it yet.
 * Every other line (heading, table header, wrapped text) is skipped.
 */
export function parseDecisions(text: string): Decisions {
  return { decisions: decisionRows(text).length }
}

/** The lines parseDecisions counts, as written, in file order. */
export function decisionRows(text: string): string[] {
  return lines(text).filter(line => /^\d{4}-\d{2}-\d{2}\s*\|/.test(line.trim().replace(/^\|\s*/, '')))
}

/** `# <ticket> — <title>` from plan.md's first line, else null. */
export function parseTitle(plan: string): string | null {
  const first = lines(plan)[0] ?? ''
  return first.startsWith('# ') ? first.slice(2).trim() : null
}

/** The body under the first `## <n>.` heading, up to the next `## `. */
export function section(plan: string, n: number): string | null {
  const all = lines(plan)
  const start = all.findIndex(line => line.startsWith(`## ${n}.`))
  if (start === -1) return null
  const rest = all.slice(start + 1)
  const end = rest.findIndex(line => line.startsWith('## '))
  return (end === -1 ? rest : rest.slice(0, end)).join('\n').trim()
}

/** `HH:MM` local time, with `MM-DD ` before it when `ms` is not on `now`'s day. */
export function clockTime(ms: number, now: number = ms): string {
  const d = new Date(ms)
  const pad = (n: number) => String(n).padStart(2, '0')
  const sameDay = d.toDateString() === new Date(now).toDateString()
  const day = sameDay ? '' : `${pad(d.getMonth() + 1)}-${pad(d.getDate())} `
  return `${day}${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export type RowInput = {
  ticket?: string
  title: string
  step: string
  since: number
  isEarlier: boolean
  isStale?: boolean
  decisions: number
  context?: number
  problem?: string
}

/** Whether `title` starts with exactly `ticket`, then the end, a space or ` —`. */
export function namesTicket(title: string, ticket: string): boolean {
  return title === ticket || title.startsWith(`${ticket} `)
}

/**
 * skills-1tr4: a row part is read up to this many UTF-16 units, so the work per
 * row stays bounded however long a title, step, ticket or path is.
 */
export const PART_UNITS = 1024

/**
 * skills-1tr4: `text` cleaned, its whole clusters within the first PART_UNITS
 * units only, `…` after them when there were more.
 */
function part(text: string): string {
  // A lone surrogate half reads as U+FFFD, as the host draws it (lane A4). Only the first PART_UNITS + 2
  // units are read, so the work stays bounded (review round 1); the two extra units let the pair at the
  // cut and the cluster check below see past PART_UNITS.
  const whole = text.slice(0, PART_UNITS + 2).replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD')
  if (text.length <= PART_UNITS) return clean(whole)
  // The cut falls on the last cluster boundary at or before PART_UNITS, never inside an emoji (lane A6).
  let end = 0
  for (const { index } of GRAPHEMES.segment(whole.slice(0, PART_UNITS + 2))) {
    if (index > PART_UNITS) break
    end = index
  }
  return clean(`${whole.slice(0, end)}…`)
}

/** `text` in at most `room` cells, `…` last when cut; empty below 2. */
function cut(text: string, room: number): string {
  return room >= cellWidth(text) ? text : room >= 2 ? `${headCells(text, room - 1)}…` : ''
}

/**
 * One line, at most `columns` cells wide by `cellWidth`, cut between grapheme
 * clusters (skills-1tr4); every part cleaned before it is measured. The ticket leads and is kept (Q1, lane 3a
 * F10): the title is cut first, then the problem text, then the line's end.
 * Every part is true when drawn: the time is when the marker was written,
 * never an age that goes stale on screen.
 */
export function rowText(row: RowInput, columns: number, now: number = row.since): string {
  if (columns < 1) return ''
  const fit = (line: string) => (cellWidth(line) <= columns ? line : `${headCells(line, columns - 1)}…`)
  if (row.problem !== undefined && row.step === '') {
    // round 3 R3-4: the label, as the pane draws it.
    return fit(`${labelOf(row)}shawarma: ${row.ticket !== undefined ? `${part(row.ticket)}: ` : ''}${part(row.problem)}`)
  }
  const isTrivial = row.step === 'trivial'
  const ticket = row.ticket === undefined ? undefined : part(row.ticket)
  const title = part(row.title)
  // Q5: `stale:` wins over `earlier session:` when both apply (an old marker that is also stale says the stronger thing).
  const head = `${labelOf(row)}${ticket ?? ''}`
  const rest = ticket === undefined ? title
    : isTrivial ? '' : namesTicket(title, ticket) ? title.slice(ticket.length) : ` · ${title}`
  const body = [
    part(row.step),
    `since ${clockTime(row.since, now)}`,
    ...(isTrivial ? [] : [`${row.decisions} ${row.decisions === 1 ? 'decision' : 'decisions'}`]),
  ].join(' · ')
  const problem = row.problem !== undefined ? ` · ${part(row.problem)}` : ''
  const ctx = row.context !== undefined ? ` · ctx ${row.context}%` : ''
  const avail = columns - cellWidth(head) - 3 - cellWidth(body) - ctx.length
  const shownTitle = cut(rest, avail - cellWidth(problem))
  const shown = cut(problem, avail - cellWidth(shownTitle))
  const name = `${head}${shownTitle}`
  const sep = ticket === undefined && shownTitle === '' ? '' : ' · '
  return fit(`${name}${sep}${body}${shown}${ctx}`)
}

/**
 * skills-zthu: whether a conversation swap (`session.load`'s `e`) is a resume: it names a saved
 * session (`id`) and sends no `messages`. `/clear` (`messages: []`), `/branch` (`messages`), a rewind
 * (both, the running id) and a new session (neither) are not (live, 2.1.340; d.ts SessionLoadInput).
 */
export function isResumeSwap(e: { id?: unknown; messages?: unknown }): boolean {
  return typeof e.id === 'string' && e.id !== '' && e.messages === undefined
}

/**
 * skills-zthu: the id a swap bound, from what `session.load`'s `next(e)` answered: `{ id }` once
 * bound; `{ skip }`, or anything else, binds nothing (null).
 */
export function boundOf(out: unknown): string | null {
  const id = typeof out === 'object' && out !== null ? (out as { id?: unknown }).id : undefined
  return typeof id === 'string' && id !== '' ? id : null
}
