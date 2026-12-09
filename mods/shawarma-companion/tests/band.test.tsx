import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import * as model from '../hooks/model'

import { clean, clockTime, isInside, isStaleAt, order, ownTree, parentOf, parseDecisions, parseGitdir, parseMarker, parseWorktrees, redSet, resolvePath, rowText } from '../hooks/model'
import { openOn } from '../hooks/register'

const ROOT = '/repo'
const TICKET = 'skills-x'
const MARKER = `${ROOT}/.shawarma/active-${TICKET}`
const WT = `${ROOT}/.worktrees/w`
const DIR = `${ROOT}/docs/plans/2026-10-16-skills-x-thing`
// 2026-10-16 14:00 local: written times read as literal `14:01` (an oracle apart from clockTime).
const STARTED = new Date(2026, 9, 16, 14, 0).getTime()
const BAND = {
  hasSurvey: false, isWorking: false, maxRows: 4, bodyColumns: 120,
  scroll: { offset: 0, bodyRows: 4 }, view: {},
} as const

type File = { text: string; mtimeMs: number; isLink?: boolean }
type Files = Map<string, File>

const MARKER_TEXT = (step: string) => `docs/plans/2026-10-16-skills-x-thing\n${step}\n`

/**
 * A fake tree beneath the plugin: fs, git, cwd and usage answer from it. Its
 * tools act on it: Write sets a file (mtime from a counter; content holding
 * `#race` is then replaced inside the same call by another writer), Edit
 * replaces `old_string` with `new_string` (not found: an error, nothing
 * changed, as the real Edit), Bash `rm <path>`
 * deletes one, Bash `echo <step> > .shawarma/active-<ticket>` writes that
 * marker of the cwd, `sh mark.sh <step>` writes MARKER, any other Bash changes
 * nothing. `fs.list` lists a folder as the Map holds it (a file: ENOTDIR; no
 * entry beneath: ENOENT, as the real engine, probe D6; `list <path>` in `fail`:
 * EACCES). `process.run` answers `git worktree list --porcelain` from `git.trees`
 * (default ROOT and WT) or `git.worktree` (`'reject'` or a raw answer), and
 * `git rev-parse` from `git.revparse` (default: the cwd's tree, ROOT's .git).
 * `fs.stat` of a path with entries beneath it answers a folder. ROOT holds
 * `.git/HEAD` (a main checkout's `.git` folder) unless `git.noRepo`. `fs.stat` rejects
 * `ENOENT` on a missing path, as the real one. Each name in `fail` makes that
 * call throw: `cwd`, `usage`, `open`, `register`, or `read <path>`; `cwd after
 * call` makes `cwd` throw once a tool call has run; `stat once <path>` makes
 * the next stat of that path fail with EACCES. A Write whose content holds
 * `#fail` errors and changes nothing; an Edit whose `old_string` is
 * `#appear` errors while another writer creates the file. Errors take core's
 * shape: `{ isError: true, result, text }`.
 */
type Answer = 'reject' | 'hang' | { exitCode: number; stdout: string | ((z: boolean) => string); truncated?: boolean }
type Git = { trees?: string[]; extra?: Record<string, string>; records?: string[][]; worktree?: Answer; revparse?: Answer;
  noRepo?: boolean; inits?: unknown[]; now?: number; links?: Record<string, string>; noReal?: boolean; hangStat?: string
  /** s6qg: the project root (default: the cwd), the session id (default SESSION), the store's entries (shared with the test when given). */
  root?: string | (() => string); id?: string | (() => string); store?: Map<string, unknown>
  /** s6qg: the working directory `$.session.cwd()` answers, when it moves during the test (tool paths still resolve against `cwd`). */
  cwdNow?: () => string
  /** s6qg: what a Bash call's result carries as `bashEditDiff` (raw); default: `touch <abs>` answers `{ changedFiles: [<abs>] }`. */
  bashDiff?: unknown
  /** Run review (Q6): replace or stall the engine's answer to the named call; undefined passes it on. */
  hold?: Record<string, (e: any) => Promise<unknown> | undefined>
  /** Run review (Q6): awaited after the fake tool ran, before the call answers (a long call). */
  after?: (e: any) => Promise<unknown> | undefined }
const SESSION = 'sess-1'
/** Porcelain as git prints it: `-z` ends each attribute with NUL and each record with one more; else newlines. */
const render = (records: string[][], z: boolean) => z
  ? records.map(r => `${r.map(a => `${a}\0`).join('')}\0`).join('')
  : records.map(r => `${r.join('\n')}\n`).join('\n')
const recordsOf = (trees: string[], extra: Record<string, string> = {}) =>
  trees.map(tree => [`worktree ${tree}`, 'HEAD 0123abcd', extra[tree] ?? 'branch refs/heads/x'])

function world(on0: On, files: Files, cwd = ROOT, log: string[] = [], fail: Set<string> = new Set(), git: Git = {}) {
  let tick = STARTED + 60_000
  const on = ((name: string, ...args: any[]) => {
    const h = args[args.length - 1]
    if (git.hold?.[name] !== undefined) {
      args[args.length - 1] = async (...a: any[]) => { const r = await git.hold![name]!(a[1]); return r !== undefined ? r : h(...a) }
    } else if (name === 'tool.call' && git.after !== undefined) {
      args[args.length - 1] = async (...a: any[]) => { const r = await h(...a); await git.after!(a[1]); return r }
    }
    return (on0 as any)(name, ...args)
  }) as unknown as On
  if (git.noRepo !== true && !files.has(`${ROOT}/.git/HEAD`)) files.set(`${ROOT}/.git/HEAD`, { text: 'ref: refs/heads/main\n', mtimeMs: 1 })
  const clock = mock.clock(on, { now: git.now ?? STARTED + 120_000 })
  const failing = (name: string) => { if (fail.has(name)) throw new Error(`${name} failed`) }
  on('fs.exists', (_$, e) => (log.push(`exists ${e.path}`), { value: files.has(e.path) || [...files.keys()].some(k => k.startsWith(`${e.path}/`)) }))
  on('fs.read', (_$, e) => (log.push(`read ${e.path}`), failing(`read ${e.path}`), { value: files.get(e.path)?.text ?? '' }))
  // R1: `git.links` maps a link's path to its target; a stat with resolve answers realPath through them (absent with noReal).
  const realOf = (path: string): string => {
    const link = Object.keys(git.links ?? {}).sort((a, b) => b.length - a.length).find(k => path === k || path.startsWith(`${k}/`))
    return link === undefined ? path : realOf(`${git.links![link]}${path.slice(link.length)}`)
  }
  on('fs.stat', (_$, e) => {
    log.push(e.resolve === true ? `stat ${e.path} resolve` : `stat ${e.path}`)
    if (e.path === git.hangStat) return new Promise<never>(() => undefined)
    if (fail.delete(`stat once ${e.path}`)) throw new Error(`EACCES: permission denied, stat '${e.path}'`)
    const file = files.get(e.path)
    const real = e.resolve === true && git.noReal !== true ? { realPath: realOf(e.path) } : {}
    if (file === undefined && [...files.keys()].some(k => k.startsWith(`${e.path}/`))) {
      return { value: { kind: 'dir', size: 0, mtimeMs: 0, isLink: e.path in (git.links ?? {}), ...real } }
    }
    if (file === undefined) throw new Error(`ENOENT: no such file, stat '${e.path}'`)
    return { value: { kind: 'file', size: 1, mtimeMs: file.mtimeMs, isLink: false, ...real } }
  })
  on('fs.list', (_$, e) => {
    log.push(`list ${e.path}`)
    if (fail.has(`list ${e.path}`)) throw new Error(`EACCES: permission denied, scandir '${e.path}'`)
    if (files.has(e.path)) throw new Error(`ENOTDIR: not a directory, scandir '${e.path}'`)
    const entries = new Map<string, any>()
    for (const [key, file] of files) {
      if (!key.startsWith(`${e.path}/`)) continue
      const rest = key.slice(e.path.length + 1)
      const name = rest.split('/')[0]!
      // A File with isLink lists as the real engine lists a link: kind 'other', isLink, time 0; stat and read follow it.
      entries.set(name, rest.includes('/') ? { name, kind: 'dir', size: 0, mtimeMs: 0, isLink: false }
        : file.isLink === true ? { name, kind: 'other', size: 0, mtimeMs: 0, isLink: true }
        : { name, kind: 'file', size: 1, mtimeMs: file.mtimeMs, isLink: false })
    }
    if (entries.size === 0) throw new Error(`ENOENT: no such file or directory, scandir '${e.path}'`)
    return { value: [...entries.values()] }
  })
  on('session.cwd', () => (failing('cwd'), { value: git.cwdNow?.() ?? cwd }))
  const pick = (v: string | (() => string) | undefined, fallback: string) => (typeof v === 'function' ? v() : v ?? fallback)
  on('session.root', () => (failing('root'), { value: pick(git.root, cwd) }))
  on('session.id', () => (failing('id'), { value: pick(git.id, SESSION) }))
  const store = git.store ?? new Map<string, unknown>()
  // skills-4zmj: each key's version, as the engine keeps it: a versioned read answers it beside the value, and a
  // conditional write lands only while the key stands at that version. A test's own Map writes do not move it.
  const versions = new Map<string, number>()
  on('store.get', (_$, e: any) => (failing('store'), fail.delete('store.get once') && (() => { throw new Error('store.get failed') })(),
    e.isVersioned === true ? { value: store.get(e.key), version: versions.get(e.key) ?? 0 } : { value: store.get(e.key) }) as any)
  on('store.set', (_$, e: any) => {
    failing('store')
    const now = versions.get(e.key) ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== now) return { value: { isSet: false, version: now } } as any
    store.set(e.key, JSON.parse(JSON.stringify(e.value)))
    versions.set(e.key, now + 1)
    return { value: e.ifVersion === undefined ? undefined : { isSet: true, version: now + 1 } } as any
  })
  on('store.delete', (_$, e: any) => (store.delete(e.key), { value: undefined }) as any)
  on('store.keys', () => ({ value: [...store.keys()] }) as any)
  on('process.run', (_$, e) => {
    log.push(`run ${e.argv.join(' ')}`)
    git.inits?.push(e.init)
    const trees = git.trees ?? [ROOT, WT]
    const isList = e.argv[1] === 'worktree'
    const z = e.argv.includes('-z')
    const answer = (isList ? git.worktree : git.revparse) ?? (isList
      ? { exitCode: 0, stdout: render(git.records ?? recordsOf(trees, git.extra), z) }
      : { exitCode: 0, stdout: `${[...trees].sort((a, b) => b.length - a.length).find(t => cwd === t || cwd.startsWith(`${t}/`)) ?? cwd}\n${e.argv.includes('--git-common-dir') ? `${ROOT}/.git\n` : ''}` })
    if (answer === 'reject') throw new Error('process.run denied')
    if (answer === 'hang') return new Promise<never>(() => undefined)
    const stdout = typeof answer.stdout === 'function' ? answer.stdout(z) : answer.stdout
    return { value: { exitCode: answer.exitCode, stdout, stderr: '', isStdoutTruncated: answer.truncated === true, isStderrTruncated: false } }
  })
  on('session.usage', () => (failing('usage'), {
    value: { startedAt: STARTED, context: { tokens: 1, window: 100, percent: 42 } } as any,
  }))
  on('ui.render', ($, e) => { const { Box } = $.ui.resolve(e); return <Box /> })
  on('session.start', () => ({ cwd }) as any)
  on('turn.complete', () => ({ text: '' }))
  on('command.register', (_$, e) => { failing('register'); log.push(`command ${e.name}`); return { value: undefined } as any })
  // skills-4zmj: a slash command the mod hears but does not serve (`/strandic:shawarma plan …`) runs beneath it.
  on('command.run', () => ({ text: '' }) as any)
  on('ui.open', (_$, e) => { log.push(`open ${e.id}`); failing('open'); return { value: { isPlaced: true } } as any })
  on('tool.call', (_$, e: any) => {
    if (fail.has('cwd after call')) fail.add('cwd')
    tick += 1000
    const at = (path: string) => (path.startsWith('/') ? path : `${cwd}/${path}`)
    if (e.tool === 'Write' && e.content.includes('#fail')) {
      return { isError: true, result: 'Write failed', text: 'Write failed' } as any
    }
    if (e.tool === 'Edit' && e.old_string === '#appear') {
      files.set(at(e.file_path), { text: MARKER_TEXT('run OTHER'), mtimeMs: tick })
      return { isError: true, result: 'String to replace not found', text: 'String to replace not found' } as any
    }
    if (e.tool === 'Write') files.set(at(e.file_path), { text: e.content, mtimeMs: tick })
    if (e.tool === 'Write' && e.content.includes('#race')) {
      files.set(at(e.file_path), { text: MARKER_TEXT('run OTHER'), mtimeMs: tick + 1 })
    }
    if (e.tool === 'Edit') {
      const old = files.get(at(e.file_path))?.text
      if (old === undefined || !old.includes(e.old_string)) {
        return { isError: true, result: 'String to replace not found', text: 'String to replace not found' } as any
      }
      files.set(at(e.file_path), { text: old.replace(e.old_string, e.new_string), mtimeMs: tick })
    }
    if (e.tool === 'Bash' && e.command.startsWith('rm ')) files.delete(e.command.slice(3))
    const echo = /^echo (.*) > \.shawarma\/active-(\S+)$/.exec(e.command ?? '')
    if (e.tool === 'Bash' && echo !== null) {
      files.set(`${cwd}/.shawarma/active-${echo[2]}`, { text: MARKER_TEXT(echo[1] ?? ''), mtimeMs: tick })
    }
    const mark = /^sh mark\.sh (.*)$/.exec(e.command ?? '')
    if (e.tool === 'Bash' && mark !== null) files.set(MARKER, { text: MARKER_TEXT(mark[1] ?? ''), mtimeMs: tick })
    // `mark <tree> <ticket> [<ms>]`: a marker written during the call, its time the engine clock plus <ms> (default 0).
    const markIn = /^mark (\/\S+) (\S+)(?: (-?\d+))?$/.exec(e.command ?? '')
    if (e.tool === 'Bash' && markIn !== null) {
      files.set(`${markIn[1]}/.shawarma/active-${markIn[2]}`, { text: `${markIn[2]}\ntrivial\n`,
        mtimeMs: (git.now ?? STARTED + 120_000) + Number(markIn[3] ?? 0) })
    }
    const touch = /^touch (\/\S+)$/.exec(e.command ?? '')
    if (e.tool === 'Bash' && touch !== null) files.set(touch[1]!, { text: '', mtimeMs: tick })
    if (e.tool === 'Bash' && ('bashDiff' in git || touch !== null)) {
      return { result: { stdout: '', stderr: '', interrupted: false,
        bashEditDiff: 'bashDiff' in git ? git.bashDiff : { files: [], moreFiles: 0, changedFiles: [touch![1]] } } } as any
    }
    return { result: { type: 'text', text: 'ok' } } as any
  })
  return clock
}

const plan: [string, File] = [`${DIR}/plan.md`, { text: '# skills-x — the thing\n\n## 1. What\n\nwhy\n', mtimeMs: 0 }]
const decisions: [string, File] = [`${DIR}/decisions.md`, {
  text: '2026-10-16 | Q1 RULING | a | b\n2026-10-16 | D1 DEFAULT | c | d\n', mtimeMs: 0 }]

const write = ($: any, path: string, content: string) =>
  $.tool.call({ tool: 'Write', file_path: path, content } as any)
const bash = ($: any, command: string) => $.tool.call({ tool: 'Bash', command } as any)
/**
 * skills-ob78: a promise a test does not await. Its rejection is handled here, so a call
 * the kit lets go after the test has ended does not fail the file. A rejection during the
 * test is not reported either: assert on the call's result where it matters.
 */
const drop = (work: Promise<unknown>): void => { work.catch(() => undefined) }

async function bandText($: any): Promise<string | undefined> {
  const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND })
  return (await ui.find({ type: 'Text' }))?.text
}

const ON = { band: true, pane: true, context: false, others: 'full' }
const SINCE = (_n: number) => 'since 14:01'

describe('band', () => {
  test('no marker: nothing drawn', { options: ON }, async ($, on) => {
    world(on, new Map())
    await bash($, 'true')
    expect(await bandText($)).toBe(undefined)
  })

  test('marker this session wrote, plan and decisions: the row', { options: ON }, async ($, on) => {
    world(on, new Map([plan, decisions]))
    await write($, MARKER, MARKER_TEXT('run W3 review'))
    expect(await bandText($)).toBe(`skills-x — the thing · run W3 review · ${SINCE(1)} · 2 decisions`)
  })

  test('marker written through Bash: no label (Q1)', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await bash($, `echo plan 2 spike > .shawarma/active-${TICKET}`)
    expect(await bandText($)).toBe(`skills-x — the thing · plan 2 spike · ${SINCE(1)} · 0 decisions`)
  })

  test('marker changed by a call that did not name it: no label (Q1)', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await bash($, 'sh mark.sh plan 2 spike')
    expect(await bandText($)).toMatch(/^skills-x — the thing · plan 2 spike/)
  })

  test('marker older than the session: earlier-session label', { options: ON }, async ($, on) => {
    world(on, new Map([[MARKER, { text: MARKER_TEXT('plan 2 spike'), mtimeMs: STARTED - 1 }], plan]))
    await bash($, 'true')
    expect(await bandText($)).toMatch(/^earlier session: skills-x — the thing · plan 2 spike/)
  })

  test('marker another session wrote after this one started: no label (Q1)', { options: ON }, async ($, on) => {
    world(on, new Map([[MARKER, { text: MARKER_TEXT('plan 3'), mtimeMs: STARTED + 5 }], plan]))
    await bash($, 'true')
    expect(await bandText($)).toMatch(/^skills-x — the thing · plan 3/)
  })

  test('a worktree\'s marker is drawn (git worktree list)', { options: ON }, async ($, on) => {
    const tree = WT
    world(on, new Map([[`${tree}/docs/plans/2026-10-16-skills-x-thing/plan.md`, plan[1]]]))
    await write($, `${tree}/.shawarma/active-${TICKET}`, MARKER_TEXT('run W0'))
    expect(await bandText($)).toMatch(/^other tree: skills-x — the thing · run W0 · /)
  })

  test('marker deleted by a Bash call: the row goes', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await write($, MARKER, MARKER_TEXT('run W3 review'))
    expect(await bandText($)).toMatch(/run W3 review/)
    await bash($, `rm ${MARKER}`)
    expect(await bandText($)).toBe(undefined)
  })

  test('band off: nothing drawn', { options: { ...ON, band: false } }, async ($, on) => {
    world(on, new Map([plan]))
    await write($, MARKER, MARKER_TEXT('run W3 review'))
    expect(await bandText($)).toBe(undefined)
  })

  test('context on: ctx field', { options: { ...ON, context: true } }, async ($, on) => {
    world(on, new Map([plan]))
    await write($, MARKER, MARKER_TEXT('run W3 review'))
    expect(await bandText($)).toMatch(/ · ctx 42%$/)
  })

  test('malformed marker: a problem line', { options: ON }, async ($, on) => {
    world(on, new Map())
    await write($, MARKER, 'just one line\n')
    expect(await bandText($)).toBe(`shawarma: ${TICKET}: malformed marker`)
  })
})

describe('band, more', () => {
  test('an edit of decisions.md updates the count', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await write($, MARKER, MARKER_TEXT('run W3'))
    expect(await bandText($)).toMatch(/ · 0 decisions$/)
    await write($, `${DIR}/decisions.md`, '2026-10-16 | R1 (Q1, bound) | a | b\n')
    expect(await bandText($)).toMatch(/ · 1 decision$/)
  })

  test('plan dir missing: the row says so', { options: ON }, async ($, on) => {
    world(on, new Map())
    await write($, MARKER, MARKER_TEXT('plan 1'))
    expect(await bandText($)).toMatch(/ · plan dir not found: \/repo\/docs\/plans\/2026-10-16-skills-x-thing$/)
  })

  test('a Write of a relative marker path is drawn', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await write($, `.shawarma/active-${TICKET}`, MARKER_TEXT('run W1'))
    expect(await bandText($)).toMatch(/^skills-x — the thing · run W1/)
  })

  test('control characters in the title are not drawn', { options: ON }, async ($, on) => {
    world(on, new Map([[`${DIR}/plan.md`, { text: '# skills-x \u001b[31mred\n', mtimeMs: 0 }]]))
    await write($, MARKER, MARKER_TEXT('run W1'))
    const text = await bandText($)
    expect(text).toMatch(/^skills-x  \[31mred · run W1/)
  })

  test('a survey above the prompt: nothing drawn', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await write($, MARKER, MARKER_TEXT('run W1'))
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt',
      props: { ...BAND, hasSurvey: true } } as any)
    expect((await ui.find({ type: 'Text' }))?.text).toBe(undefined)
  })

  test('earlier-session rows are dimmed, current rows are not (Q1)', { options: ON }, async ($, on) => {
    const files = new Map([[MARKER, { text: MARKER_TEXT('plan 2'), mtimeMs: STARTED - 1 }], plan])
    world(on, files)
    await bash($, 'true')
    const mount = () => $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND } as any)
    expect((await (await mount()).find({ type: 'Text' }))?.props.dimColor).toBe(true)
    await write($, MARKER, MARKER_TEXT('plan 3'))
    expect((await (await mount()).find({ type: 'Text' }))?.props.dimColor).toBe(false)
    await bash($, 'sh mark.sh plan 4')
    expect((await (await mount()).find({ type: 'Text' }))?.props.dimColor).toBe(false)
  })

  test('desktop surface draws the row', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await write($, MARKER, MARKER_TEXT('run W1'))
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'desktop', component: 'AbovePrompt', props: BAND } as any)
    expect((await ui.find({ type: 'Text' }))?.text).toMatch(/run W1/)
  })

  test('no options given: the manifest defaults apply (band on, context off)', async ($, on) => {
    world(on, new Map([plan]))
    await write($, MARKER, MARKER_TEXT('run W1'))
    const text = await bandText($)
    expect(text).toMatch(/run W1/)
    expect(text).not.toMatch(/ctx/)
  })
})

describe('writes of the marker (was: own writes, R6)', () => {
  test('an Edit of the marker path is drawn', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await write($, MARKER, MARKER_TEXT('run W1'))
    await $.tool.call({ tool: 'Edit', file_path: MARKER, old_string: 'run W1', new_string: 'run W2' } as any)
    expect(await bandText($)).toMatch(/^skills-x — the thing · run W2 · /)
  })

  test('another writer landing inside this session\'s Write: its text, no label', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await write($, MARKER, `${MARKER_TEXT('run W1')}#race\n`)
    expect(await bandText($)).toMatch(/^skills-x — the thing · run OTHER · /)
  })

  test('replaced after the call with the same mtime: the new text, no label', { options: ON }, async ($, on) => {
    const files = new Map([plan])
    world(on, files)
    await write($, MARKER, MARKER_TEXT('run W1'))
    files.set(MARKER, { text: MARKER_TEXT('run OTHER'), mtimeMs: files.get(MARKER)!.mtimeMs })
    await bash($, 'true')
    expect(await bandText($)).toMatch(/^skills-x — the thing · run OTHER · /)
  })

  test('turn end re-reads the marker', { options: ON }, async ($, on) => {
    const files = new Map([plan])
    world(on, files)
    await write($, MARKER, MARKER_TEXT('run W1'))
    files.set(MARKER, { text: MARKER_TEXT('run W2'), mtimeMs: STARTED + 130_000 })
    await $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any)
    expect(await bandText($)).toMatch(/^skills-x — the thing · run W2/)
  })
})

describe('session start', () => {
  test('a marker already there at session start is drawn before any tool call', { options: ON }, async ($, on) => {
    world(on, new Map([[MARKER, { text: MARKER_TEXT('plan 2 spike'), mtimeMs: STARTED - 1 }], plan]))
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    expect(await bandText($)).toMatch(/^earlier session: skills-x — the thing · plan 2 spike/)
  })
})

describe('check every 15 s (R5)', () => {
  test('marker replaced while idle: the row follows within 15 s, not before', { options: ON }, async ($, on) => {
    const files = new Map([plan])
    const clock = world(on, files)
    await write($, MARKER, MARKER_TEXT('run W1'))
    files.set(MARKER, { text: MARKER_TEXT('run W2'), mtimeMs: STARTED + 130_000 })
    await clock.advance(14_000)
    expect(await bandText($)).toMatch(/run W1/)
    await clock.advance(1_000)
    expect(await bandText($)).toMatch(/^skills-x — the thing · run W2/)
  })

  test('marker deleted while idle: the row goes within 15 s', { options: ON }, async ($, on) => {
    const files = new Map([plan])
    const clock = world(on, files)
    await write($, MARKER, MARKER_TEXT('run W1'))
    expect(await bandText($)).toMatch(/run W1/)
    files.delete(MARKER)
    await clock.advance(15_000)
    expect(await bandText($)).toBe(undefined)
  })

  test('unchanged files: at most W + 2M fs calls a period, no re-read (Q3)', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, new Map([plan]), ROOT, log)
    await write($, MARKER, MARKER_TEXT('run W1'))
    const n0 = log.length
    await clock.advance(60_000)
    const calls = log.slice(n0)
    expect(calls.filter(line => line.startsWith('read ')).length).toBe(0)
    expect(calls.filter(line => line === `list ${ROOT}/.shawarma`).length).toBe(4)
    expect(calls.length <= 4 * (2 + 2 * 1)).toBe(true)
  })

  test('no row drawn: no check runs', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, new Map([plan]), ROOT, log)
    await bash($, 'true')
    const before = log.length
    await clock.advance(60_000)
    expect(log.length).toBe(before)
  })

  test('band off: no check runs', { options: { ...ON, band: false } }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, new Map([plan]), ROOT, log)
    await write($, MARKER, MARKER_TEXT('run W1'))
    const before = log.length
    await clock.advance(60_000)
    expect(log.length).toBe(before)
  })
})

describe('pane', () => {
  const PLAN = '# skills-x — the thing\n\n## 1. What\n\nthe recap\n\n## 4. Tests\n\nPredicted red set: **t1, t2**\n\n## 9. Amendments\n\n| W0 | row |\n'
  const pane = async ($: any) => {
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await ui.find({ type: 'Markdown' }))?.props.text as string | undefined
  }

  test('recap, decisions, amendments, red set', { options: ON }, async ($, on) => {
    world(on, new Map([[`${DIR}/plan.md`, { text: PLAN, mtimeMs: 0 }], decisions]))
    await write($, MARKER, MARKER_TEXT('run W3'))
    const text = await pane($)
    expect(text).toMatch(/### Recap\n\nthe recap/)
    expect(text).toMatch(/- 2026-10-16 \| Q1 RULING \| a \| b/)
    expect(text).toMatch(/### Amendments\n\n\| W0 \| row \|/)
    expect(text).toMatch(/### Red set\n\nPredicted red set: \*\*t1, t2\*\*/)
  })

  test('no brief yet', { options: ON }, async ($, on) => {
    world(on, new Map([[`${DIR}/x`, { text: '', mtimeMs: 0 }]]))
    await write($, MARKER, MARKER_TEXT('plan 2'))
    expect(await pane($)).toMatch(/_No brief yet: the plan is in progress._\n\n### Decisions\n\n_None recorded._$/)
  })

  test('pane on: the command is registered and a press on the row opens the pane', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([plan]), ROOT, log)
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    await write($, MARKER, MARKER_TEXT('run W1'))
    await bandText($)
    await $.ui.press({ plugin: 'shawarma-companion', key: `row:${TICKET}` })
    expect(log.filter(line => !/^(exists|stat|read|list|run) /.test(line))).toEqual(['command shawarma-companion', 'open shawarma-companion'])
  })

  test('pane off: no command, no button', { options: { ...ON, pane: false } }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([plan]), ROOT, log)
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    await write($, MARKER, MARKER_TEXT('run W1'))
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND } as any)
    expect(await ui.find({ type: 'Button' })).toBe(undefined)
    expect(log.filter(line => !/^(exists|stat|read|list|run) /.test(line))).toEqual([])
  })

  test('openOn: a $.ui.open that throws before it returns answers isOpen false, never rejects (skills-15ej)', { options: { pane: true } }, async ($) => {
    const thrower: any = { ...$, ui: { ...($ as any).ui, open: () => { throw new Error('sync throw') } } }
    let got: unknown
    try { got = await openOn(thrower, null) } catch (err) { got = { rejected: String(err) } }
    expect(got).toEqual({ isOpen: false, err: expect.anything() })
  })
})

describe('model', () => {
  test('parseMarker', async () => {
    expect(parseMarker('d\nrun W0\n', ROOT)).toEqual({ kind: 'plan', planDir: `${ROOT}/d`, step: 'run W0' })
    expect((parseMarker('/abs\nplan 1\n', ROOT) as any)?.planDir).toBe('/abs')
    expect(parseMarker('d\nwalk W0\n', ROOT)).toBe(null)
    expect(parseMarker('d\nplan\n', ROOT)).toBe(null)
    expect(parseMarker('d\nplanning 2\n', ROOT)).toBe(null)
    expect(parseMarker('', ROOT)).toBe(null)
  })

  test('parseMarker: exactly two lines, trailing slashes dropped', async () => {
    expect(parseMarker('d\nrun W0\nextra\n', ROOT)).toBe(null)
    expect((parseMarker('d/\nrun W1\n\n', ROOT) as any)?.planDir).toBe(`${ROOT}/d`)
  })

  test('clean and redSet', async () => {
    expect(clean('a\u001b[0m\tb\nc')).toBe('a [0m b c')
    expect(clean('a\nb', true)).toBe('a\nb')
    expect(redSet('## 4. Tests\n\nPredicted red set: x\n## 5. Gate\n')).toBe('Predicted red set: x')
    expect(redSet('## 4. Tests\n\nnone\n')).toBe(null)
  })

  test('parseDecisions counts dated rows only', async () => {
    expect(parseDecisions([
      '# T-1 decisions', '', '`<date> | <label> | <decision> | <why>`',
      '2026-10-21 | Q1 RULING | a | b', '2026-10-21 | D1–D8 DEFAULT | c | d', '2026-10-21 | R1 (Q1, bound) | e | f',
      '| date | label | decision | why |', '| ---- | ----- | -------- | --- |', '| 2026-10-24 | D1 DEFAULT | g | h |',
      '  wrapped text of the row above', 'x | RULING | a | b', 'On 2026-10-21 the owner ruled', '2026-10-21 no pipe',
    ].join('\n'))).toEqual({ decisions: 4 })
  })

  test('clockTime adds the day only when it is not today', async () => {
    const at = new Date(2026, 9, 16, 14, 2).getTime()
    expect(clockTime(at, at + 60_000)).toBe('14:02')
    expect(clockTime(at, at + 86_400_000)).toBe('10-16 14:02')
  })

  test('rowText cuts the title first, never past columns', async () => {
    const row = { title: 'a long ticket title', step: 'run W3', since: 0, isEarlier: false,
      decisions: 0 }
    for (const columns of [0, 1, 10, 30, 40, 200]) {
      expect(rowText(row, columns).length <= Math.max(columns, 0)).toBe(true)
    }
    expect(rowText(row, 200).startsWith('a long ticket title · run W3')).toBe(true)
  })
})

describe('review round 1', () => {
  const TREE = `${ROOT}/.worktrees/w`
  const fsCalls = (log: string[], from: number) => log.slice(from).filter(line => /^(exists|stat|read|list) /.test(line))
  const pane = async ($: any) => {
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return ui
  }

  // W3-R1: the check also stats plan.md and decisions.md.
  test('decisions.md written while idle: the count follows within 15 s', { options: ON }, async ($, on) => {
    const files = new Map([plan])
    const clock = world(on, files)
    await write($, MARKER, MARKER_TEXT('run W1'))
    files.set(`${DIR}/decisions.md`, { ...decisions[1], mtimeMs: STARTED + 200_000 })
    await clock.advance(15_000)
    expect(await bandText($)).toMatch(/ · 2 decisions$/)
  })

  test('plan.md retitled while idle: the title follows within 15 s', { options: ON }, async ($, on) => {
    const files = new Map([plan])
    const clock = world(on, files)
    await write($, MARKER, MARKER_TEXT('run W1'))
    files.set(`${DIR}/plan.md`, { text: '# skills-x — renamed\n', mtimeMs: STARTED + 200_000 })
    await clock.advance(15_000)
    expect(await bandText($)).toMatch(/^skills-x — renamed · run W1/)
  })

  // Q3 then Q6 (was W3-R2, 10 a call): at most W + 3M fs calls per tool call, inside the Q6 bound W + 4M.
  test('a Bash call with two markers: at most W + 3M fs calls, inside the Q6 bound W + 4M (Q6)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([plan, [MARKER, { text: MARKER_TEXT('run A'), mtimeMs: STARTED + 5 }],
      [`${TREE}/docs/plans/2026-10-16-skills-x-thing/plan.md`, plan[1]],
      [`${TREE}/docs/plans/2026-10-16-skills-x-thing/decisions.md`, decisions[1]]]), ROOT, log)
    await write($, `${TREE}/.shawarma/active-other`, MARKER_TEXT('run W0'))
    const n0 = log.length
    await bash($, 'true')
    expect(fsCalls(log, n0).length <= 2 + 3 * 2).toBe(true)
  })

  test('a marker Write, one marker: at most W + 3M fs calls, inside the Q6 bound W + 4M (Q6)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([plan, decisions]), ROOT, log)
    await write($, MARKER, MARKER_TEXT('run W1'))
    const n0 = log.length
    await write($, MARKER, MARKER_TEXT('run W2'))
    expect(fsCalls(log, n0).length <= 2 + 3 * 1).toBe(true)
  })

  // W3-R3: CR and CRLF line ends.
  test('parseDecisions splits on \\r\\n, \\r and \\n', async () => {
    const rows = ['2026-10-21 | Q1 RULING | a | b', '2026-10-21 | D1 DEFAULT | c | d', '| 2026-10-21 | D2 DEFAULT | e | f |']
    expect(parseDecisions(rows.join('\r'))).toEqual({ decisions: 3 })
    expect(parseDecisions(rows.join('\r\n'))).toEqual({ decisions: 3 })
  })

  // W3-D1: a failed Edit records no own write.
  test('a failed Edit of another session\'s worktree marker: its text, no label', { options: ON }, async ($, on) => {
    world(on, new Map([[`${TREE}/.shawarma/active-${TICKET}`, { text: MARKER_TEXT('run OTHER'), mtimeMs: STARTED + 5 }],
      [`${TREE}/docs/plans/2026-10-16-skills-x-thing/plan.md`, plan[1]]]))
    await $.tool.call({ tool: 'Edit', file_path: `${TREE}/.shawarma/active-${TICKET}`, old_string: 'run W9', new_string: 'run W10' } as any)
    expect(await bandText($)).toMatch(/^other tree: skills-x — the thing · run OTHER/)
  })

  // W3-D2: C1 controls.
  test('clean blanks C1 controls', async () => {
    expect(clean('a\u0085b\u009bc\u0080d')).toBe('a b c d')
    expect(clean('a\u009f\nb', true)).toBe('a \nb')
  })

  test('a C1 control in the title: the row is still drawn', { options: ON }, async ($, on) => {
    world(on, new Map([[`${DIR}/plan.md`, { text: '# skills-x \u009b31mred\n', mtimeMs: 0 }]]))
    await write($, MARKER, MARKER_TEXT('run W1'))
    expect(await bandText($)).toMatch(/run W1/)
  })

  test('a C1 control in decisions.md: the pane is still drawn', { options: ON }, async ($, on) => {
    world(on, new Map([plan, [`${DIR}/decisions.md`, { text: '2026-10-16 | Q1 RULING | a\u009b | b\n', mtimeMs: 0 }]]))
    await write($, MARKER, MARKER_TEXT('run W1'))
    expect((await (await pane($)).find({ type: 'Markdown' }))?.props.text).toMatch(/### Decisions/)
  })

  // W3-D3: every hook catches its own errors.
  test('pane: a read that fails draws a short line, not an error', { options: ON }, async ($, on) => {
    const fail = new Set<string>()
    world(on, new Map([plan, decisions]), ROOT, [], fail)
    await write($, MARKER, MARKER_TEXT('run W1'))
    fail.add(`read ${DIR}/decisions.md`)
    const ui = await pane($).catch((err: unknown) => String(err))
    expect(typeof ui).not.toBe('string')
    expect((await (ui as any).find({ type: 'Text' }))?.text).toMatch(/could not be read/)
  })

  test('row: a failing usage call with context on draws nothing, not an error', { options: { ...ON, context: true } }, async ($, on) => {
    const fail = new Set<string>()
    world(on, new Map([plan]), ROOT, [], fail)
    await write($, MARKER, MARKER_TEXT('run W1'))
    fail.add('usage')
    expect(await bandText($).catch((err: unknown) => `threw ${String(err)}`)).toBe(undefined)
  })

  test('command: the pane failing to open is said, not thrown', { options: ON }, async ($, on) => {
    world(on, new Map([plan]), ROOT, [], new Set(['open']))
    const out = await $.command.run({ command: 'shawarma-companion', args: '' } as any).catch((err: unknown) => ({ text: `threw ${String(err)}` }))
    expect(out.text).toMatch(/^Shawarma pane could not open: /)
  })

  test('session start: a failed command registration still draws the row', { options: ON }, async ($, on) => {
    world(on, new Map([[MARKER, { text: MARKER_TEXT('plan 2'), mtimeMs: STARTED - 1 }], plan]), ROOT, [], new Set(['register']))
    await $.session.start({ source: 'startup', cwd: ROOT } as any).catch(() => undefined)
    expect(await bandText($)).toMatch(/^earlier session: .* plan 2/)
  })

  test('tool call: the cwd failing after the call still returns the result', { options: ON }, async ($, on) => {
    world(on, new Map([plan]), ROOT, [], new Set(['cwd after call']))
    const out: any = await $.tool.call({ tool: 'Write', file_path: 'notes.txt', content: 'x' } as any).catch((err: unknown) => ({ threw: String(err) }))
    expect(out?.result?.text).toBe('ok')
  })

  // W3-D4: the check timer.
  test('the check stops when the row goes', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, new Map([plan]), ROOT, log)
    await write($, MARKER, MARKER_TEXT('run W1'))
    await bash($, `rm ${MARKER}`)
    const n0 = log.length
    await clock.advance(60_000)
    expect(log.slice(n0).filter(line => line === `list ${ROOT}/.shawarma`)).toEqual([])
  })

  test('row, gone, row again: one check, not two', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, new Map([plan]), ROOT, log)
    await write($, MARKER, MARKER_TEXT('run W1'))
    await bash($, `rm ${MARKER}`)
    await write($, MARKER, MARKER_TEXT('run W2'))
    const n0 = log.length
    await clock.advance(60_000)
    expect(log.slice(n0).filter(line => line === `list ${ROOT}/.shawarma`).length).toBe(4)
  })

  test('reload with a row kept in state: the first drawing restarts the check', { options: ON }, async ($, on) => {
    const files = new Map([plan, [MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 61_000 }]])
    const clock = world(on, files)
    const kept = { ticket: TICKET, marker: MARKER, tree: ROOT, title: 'skills-x — the thing', step: 'run W1', since: STARTED + 61_000,
      isEarlier: false, decisions: 0, planDir: DIR, planAt: 0, decisionsAt: null }
    on('state.get', { plugin: 'shawarma-companion' } as any, async (_$, e: any, next: any) => {
      const r = await next(e)
      return e.key === 'rows' && r.value.version === 0 ? { value: { value: [kept], version: 0 } } : r
    })
    expect(await bandText($)).toMatch(/run W1/)
    files.set(MARKER, { text: MARKER_TEXT('run W2'), mtimeMs: STARTED + 130_000 })
    await clock.advance(15_000)
    expect(await bandText($)).toMatch(/^skills-x — the thing · run W2/)
  })
})

describe('review round 3 (W3-R4)', () => {
  const TREE = `${ROOT}/.worktrees/w`
  const fsCalls = (log: string[], from: number) => log.slice(from).filter(line => /^(exists|stat|read|list) /.test(line))
  const paneText = async ($: any) => {
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await ui.find({ type: 'Markdown' }))?.props.text ?? (await ui.find({ type: 'Text' }))?.text
  }

  test('F2 a worktree marker and the cwd marker: both rows, the own tree first (Q4)', { options: ON }, async ($, on) => {
    world(on, new Map([plan,
      [`${TREE}/.shawarma/active-${TICKET}`, { text: MARKER_TEXT('run OLD'), mtimeMs: STARTED + 5 }],
      [`${TREE}/docs/plans/2026-10-16-skills-x-thing/plan.md`, { text: '# tree plan\n', mtimeMs: 0 }],
      [MARKER, { text: MARKER_TEXT('run CWD'), mtimeMs: STARTED + 5 }]]), ROOT, [], new Set([`stat once ${TREE}/.shawarma/active-${TICKET}`]))
    await write($, `${TREE}/.shawarma/active-${TICKET}`, MARKER_TEXT('run W1'))
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND } as any)
    const texts = (await ui.findAll({ type: 'Text' })).map((one: any) => one.text)
    expect(texts.length).toBe(2)
    expect(texts[0]).toMatch(/^skills-x — the thing · run CWD · /)
    expect(texts[1]).toMatch(/^other tree: skills-x · tree plan · run W1 · /)
  })

  test('F2 an Edit whose before-call stat fails: drawn, no label', { options: ON }, async ($, on) => {
    world(on, new Map([plan, [MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 5 }]]), ROOT, [], new Set([`stat once ${MARKER}`]))
    await $.tool.call({ tool: 'Edit', file_path: MARKER, old_string: 'run W1', new_string: 'run W2' } as any)
    expect(await bandText($)).toMatch(/^skills-x — the thing · run W2/)
  })

  test('F4 a CR-only plan.md: title, recap and decision lines', { options: ON }, async ($, on) => {
    world(on, new Map([[`${DIR}/plan.md`, { text: '# skills-x — the thing\r\r## 1. What\r\rwhy\r', mtimeMs: 0 }],
      [`${DIR}/decisions.md`, { text: '2026-10-16 | Q1 RULING | a | b\r2026-10-16 | D1 DEFAULT | c | d\r', mtimeMs: 0 }]]))
    await write($, MARKER, MARKER_TEXT('run W1'))
    expect(await bandText($)).toBe(`skills-x — the thing · run W1 · ${SINCE(1)} · 2 decisions`)
    const text = await paneText($)
    expect(text).toMatch(/### Recap\n\nwhy/)
    expect(text).toMatch(/- 2026-10-16 \| Q1 RULING \| a \| b\n- 2026-10-16 \| D1 DEFAULT \| c \| d/)
  })

  test('F5 a malformed marker: the pane says so and reads no plan file', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([['/plan.md', { text: '# root plan\n\n## 1. What\n\nROOT FILE\n', mtimeMs: 0 }]]), ROOT, log)
    await write($, MARKER, 'bad\n')
    const n0 = log.length
    const text = await paneText($)
    expect(text).toBe(`shawarma: ${TICKET}: malformed marker (${MARKER})`)
    expect(fsCalls(log, n0)).toEqual([])
  })

  test('F6 plan dir created while idle: the problem line goes within 15 s', { options: ON }, async ($, on) => {
    const files = new Map<string, File>()
    const clock = world(on, files)
    await write($, MARKER, MARKER_TEXT('run W1'))
    expect(await bandText($)).toMatch(/plan dir not found/)
    files.set(`${DIR}/notes.txt`, { text: '', mtimeMs: 0 })
    await clock.advance(15_000)
    expect(await bandText($)).toBe(`skills-x · 2026-10-16-skills-x-thing · run W1 · ${SINCE(1)} · 0 decisions`)
  })

  test('F1 a failed Edit of a missing marker, cwd marker, plan dir missing: a new marker, first call of the turn, at most 2W + 5M fs calls (R1, R3)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run A'), mtimeMs: STARTED + 5 }]]), ROOT, log)
    const n0 = log.length
    await $.tool.call({ tool: 'Edit', file_path: `${TREE}/.shawarma/active-other`, old_string: 'run W0', new_string: 'run W1' } as any)
    expect(fsCalls(log, n0).length <= 2 * 2 + 5 * 1).toBe(true)
  })

  test('F1 a failed Write of a new marker, cwd marker, plan dir missing: a new marker, first call of the turn, at most 2W + 5M fs calls (R1, R3)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run A'), mtimeMs: STARTED + 5 }]]), ROOT, log)
    const n0 = log.length
    await write($, `${TREE}/.shawarma/active-other`, `${MARKER_TEXT('run W0')}#fail`)
    expect(fsCalls(log, n0).length <= 2 * 2 + 5 * 1).toBe(true)
  })

  test('F3 a press on the row when the pane cannot open: nothing escapes', { options: ON }, async ($, on) => {
    const fail = new Set<string>()
    const log: string[] = []
    world(on, new Map([plan]), ROOT, log, fail)
    await write($, MARKER, MARKER_TEXT('run W1'))
    await bandText($)
    fail.add('open')
    const n0 = log.length
    expect(await $.ui.press({ plugin: 'shawarma-companion', key: `row:${TICKET}` }).then(() => 'resolved', () => 'rejected')).toBe('resolved')
    expect(log.slice(n0).filter(line => line.startsWith('open '))).toEqual(['open shawarma-companion'])
    expect(await bandText($)).toMatch(/run W1/)
  })

  test('D9 each check period: at most W + 2M fs calls, plan dir missing', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, new Map(), ROOT, log)
    await write($, MARKER, MARKER_TEXT('run W1'))
    for (let period = 0; period < 3; period += 1) {
      const n0 = log.length
      await clock.advance(15_000)
      expect(fsCalls(log, n0).length <= 2 + 2 * 1).toBe(true)
    }
  })
})

describe('review round 4 (W3-R5)', () => {
  const TREE = `${ROOT}/.worktrees/w`
  const fsCalls = (log: string[], from: number) => log.slice(from).filter(line => /^(exists|stat|read|list) /.test(line))

  test('N1 a failed Edit of a missing marker, no brief yet: a new marker, first call of the turn, at most 2W + 5M fs calls (R1, R3)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run A'), mtimeMs: STARTED + 5 }], decisions]), ROOT, log)
    const n0 = log.length
    await $.tool.call({ tool: 'Edit', file_path: `${TREE}/.shawarma/active-other`, old_string: 'run W0', new_string: 'run W1' } as any)
    expect(fsCalls(log, n0).length <= 2 * 2 + 5 * 1).toBe(true)
  })

  test('N1 a failed Write of a missing marker, no brief yet: a new marker, first call of the turn, at most 2W + 5M fs calls (R1, R3)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run A'), mtimeMs: STARTED + 5 }], decisions]), ROOT, log)
    const n0 = log.length
    await write($, `${TREE}/.shawarma/active-other`, `${MARKER_TEXT('run W0')}#fail`)
    expect(fsCalls(log, n0).length <= 2 * 2 + 5 * 1).toBe(true)
  })

  test('N1 a failed Edit of a missing marker, plan dir with neither file: first call of the turn, at most 2W + 3M fs calls (R3)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run A'), mtimeMs: STARTED + 5 }],
      [`${DIR}/notes.txt`, { text: '', mtimeMs: 0 }]]), ROOT, log)
    const n0 = log.length
    await $.tool.call({ tool: 'Edit', file_path: `${TREE}/.shawarma/active-other`, old_string: 'run W0', new_string: 'run W1' } as any)
    expect(fsCalls(log, n0).length <= 2 * 2 + 3 * 1).toBe(true)
  })

  test('N2 an Edit of a missing marker that another writer creates inside the call: drawn, no label', { options: ON }, async ($, on) => {
    world(on, new Map([plan]))
    await $.tool.call({ tool: 'Edit', file_path: MARKER, old_string: '#appear', new_string: 'x' } as any)
    expect(await bandText($)).toMatch(/^skills-x — the thing · run OTHER/)
  })

  test('N3 a failed Write, the file already holding its text: drawn, no label', { options: ON }, async ($, on) => {
    const text = MARKER_TEXT('run W1 #fail')
    world(on, new Map([plan, [MARKER, { text, mtimeMs: STARTED + 5 }]]), ROOT, [], new Set([`stat once ${MARKER}`]))
    await write($, MARKER, text)
    expect(await bandText($)).toMatch(/^skills-x — the thing · run W1 #fail · /)
  })

  test('a successful Write whose before-call stat fails: drawn, no label', { options: ON }, async ($, on) => {
    world(on, new Map([plan, [MARKER, { text: MARKER_TEXT('run OLD'), mtimeMs: STARTED + 5 }]]), ROOT, [], new Set([`stat once ${MARKER}`]))
    await write($, MARKER, MARKER_TEXT('run W1'))
    expect(await bandText($)).toMatch(/^skills-x — the thing · run W1 · /)
  })
})

describe('v2tm per-ticket markers', () => {
  const SIB = '/elsewhere/repo-t5b2'
  const A = `${ROOT}/.worktrees/a`
  const fsCalls = (log: string[], from: number) => log.slice(from).filter(line => /^(exists|stat|read|list) /.test(line))
  const mountBand = ($: any, props: any = BAND) =>
    $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props } as any)
  const texts = async ($: any): Promise<string[]> => (await (await mountBand($)).findAll({ type: 'Text' })).map((one: any) => one.text as string)
  const paneMd = async ($: any) => {
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await ui.find({ type: 'Markdown' }))?.props.text ?? (await ui.findAll({ type: 'Text' })).map((one: any) => one.text).join('\n')
  }
  const planIn = (tree: string, slug: string, title: string, rows = 0): [string, File][] => [
    [`${tree}/docs/plans/${slug}/plan.md`, { text: `# ${title}\n\n## 1. What\n\nrecap of ${title}\n`, mtimeMs: 0 }],
    [`${tree}/docs/plans/${slug}/decisions.md`, { text: '2026-10-16 | Q1 RULING | a | b\n'.repeat(rows), mtimeMs: 0 }],
  ]
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]

  test('the marker is .shawarma/active-<ticket>, the ticket from its name', { options: ON }, async ($, on) => {
    world(on, new Map([plan, decisions, markerAt(ROOT, 'skills-x', MARKER_TEXT('run W3'), STARTED + 5)]))
    await bash($, 'true')
    expect(await bandText($)).toBe(`skills-x — the thing · run W3 · since 14:00 · 2 decisions`)
  })

  test('D4 the old .shawarma/active is not read', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([plan, [`${ROOT}/.shawarma/active`, { text: MARKER_TEXT('run W3'), mtimeMs: STARTED + 5 }]]), ROOT, log)
    await bash($, 'true')
    expect(await bandText($)).toBe(undefined)
    expect(log.filter(line => line === `read ${ROOT}/.shawarma/active`)).toEqual([])
  })

  test('a name that is not active-<ticket> is no marker', { options: ON }, async ($, on) => {
    world(on, new Map([plan, markerAt(ROOT, '', MARKER_TEXT('run W3'), STARTED + 5),
      [`${ROOT}/.shawarma/.gitignore`, { text: '*\n', mtimeMs: STARTED + 5 }],
      [`${ROOT}/.shawarma/active-dir/x`, { text: '', mtimeMs: STARTED + 5 }]]))
    await bash($, 'true')
    expect(await bandText($)).toBe(undefined)
  })

  test('D1 a trivial marker: <ticket> · trivial · since HH:MM, no plan file read', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'skills-t', 'skills-t\ntrivial\n', STARTED + 60_000)]), ROOT, log)
    await bash($, 'true')
    expect(await bandText($)).toBe('skills-t · trivial · since 14:01')
    expect(log.filter(line => /^(list|read|stat|exists) .*docs/.test(line))).toEqual([])
  })

  test('D1 a trivial marker: the pane reads "Trivial run: no brief" with the ticket', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'skills-t', 'skills-t\ntrivial\n', STARTED + 60_000)]))
    await bash($, 'true')
    const text = await paneMd($)
    expect(text).toMatch(/\*\*skills-t\*\* · trivial/)
    expect(text).toMatch(/Trivial run: no brief/)
  })

  test('Q4 many markers: the own tree first, then newest first, one Text each', { options: ON }, async ($, on) => {
    world(on, new Map([
      ...planIn(ROOT, 'p-own', 'own-1 — mine'), ...planIn(A, 'p-a', 'a-1 — in a'), ...planIn(SIB, 'p-s', 's-1 — sibling'),
      markerAt(ROOT, 'own-1', 'docs/plans/p-own\nplan 2\n', STARTED + 10),
      markerAt(A, 'a-1', 'docs/plans/p-a\nrun W1\n', STARTED + 30),
      markerAt(SIB, 's-1', 'docs/plans/p-s\nrun W2\n', STARTED + 20)]), ROOT, [], new Set(), { trees: [ROOT, A, SIB] })
    await bash($, 'true')
    const all = await texts($)
    expect(all.map(line => line.split(' — ')[0])).toEqual(['own-1', 'other tree: a-1', 'other tree: s-1'])
  })

  test('Q4 a cwd inside a linked worktree: that tree is own', { options: ON }, async ($, on) => {
    world(on, new Map([
      ...planIn(ROOT, 'p-own', 'own-1 — main'), ...planIn(A, 'p-a', 'a-1 — in a'),
      markerAt(ROOT, 'own-1', 'docs/plans/p-own\nplan 2\n', STARTED + 30),
      markerAt(A, 'a-1', 'docs/plans/p-a\nrun W1\n', STARTED + 10)]), `${A}/sub`, [], new Set(), { trees: [ROOT, A] })
    await bash($, 'true')
    expect((await texts($)).map(line => line.split(' — ')[0])).toEqual(['a-1', 'other tree: own-1'])
  })

  test('Q4 two markers with the same mtime: ticket order', { options: ON }, async ($, on) => {
    world(on, new Map([
      markerAt(WT, 'zz', 'zz\ntrivial\n', STARTED + 10), markerAt(WT, 'aa', 'aa\ntrivial\n', STARTED + 10)]))
    await bash($, 'true')
    expect(await texts($)).toEqual(['other tree: aa · trivial · since 14:00', 'other tree: zz · trivial · since 14:00'])
  })

  test('Q4 one Button per row, keyed per ticket; a press opens the pane on that ticket, the header lists the others', { options: ON }, async ($, on) => {
    world(on, new Map([
      ...planIn(ROOT, 'p-own', 'own-1 — mine'), ...planIn(SIB, 'p-s', 's-1 — sibling', 3),
      markerAt(ROOT, 'own-1', 'docs/plans/p-own\nplan 2\n', STARTED + 10),
      markerAt(SIB, 's-1', 'docs/plans/p-s\nrun W2\n', STARTED + 20)]), ROOT, [], new Set(), { trees: [ROOT, SIB] })
    await bash($, 'true')
    const ui = await mountBand($)
    expect((await ui.findAll({ type: 'Button' })).map((one: any) => one.key)).toEqual(['row:own-1', 'row:s-1'])
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:s-1' })
    const text = await paneMd($)
    expect(text).toMatch(/^other tree: \*\*s-1 — sibling\*\* · run W2\n\nOther tickets: own-1\n\n### Recap\n\nrecap of s-1 — sibling/)
  })

  test('Q4 /shawarma-companion opens the pane on the first row', { options: ON }, async ($, on) => {
    world(on, new Map([
      ...planIn(ROOT, 'p-own', 'own-1 — mine'), ...planIn(SIB, 'p-s', 's-1 — sibling'),
      markerAt(ROOT, 'own-1', 'docs/plans/p-own\nplan 2\n', STARTED + 10),
      markerAt(SIB, 's-1', 'docs/plans/p-s\nrun W2\n', STARTED + 20)]), ROOT, [], new Set(), { trees: [ROOT, SIB] })
    await bash($, 'true')
    await mountBand($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:s-1' })
    const pane = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    expect((await pane.find({ type: 'Markdown' }))?.props.text).toMatch(/^other tree: \*\*s-1 — sibling\*\*/)
    await $.command.run({ command: 'shawarma-companion', args: '' } as any)
    expect((await pane.find({ type: 'Markdown' }))?.props.text).toMatch(/^\*\*own-1 — mine\*\* · plan 2\n\nOther tickets: s-1/)
  })

  test('Q2 a sibling-folder worktree is found by git worktree list', { options: ON }, async ($, on) => {
    world(on, new Map([...planIn(SIB, 'p-s', 's-1 — sibling'), markerAt(SIB, 's-1', 'docs/plans/p-s\nrun W2\n', STARTED + 20)]),
      ROOT, [], new Set(), { trees: [ROOT, SIB] })
    await bash($, 'true')
    expect(await bandText($)).toMatch(/^other tree: s-1 — sibling · run W2/)
  })

  test('D3 prunable and bare records skipped; locked and detached read', { options: ON }, async ($, on) => {
    const P = '/x/prunable', L = '/x/locked', T = '/x/detached'
    world(on, new Map([markerAt(P, 'p', 'p\ntrivial\n', STARTED + 4), markerAt(L, 'l', 'l\ntrivial\n', STARTED + 3),
      markerAt(T, 't', 't\ntrivial\n', STARTED + 2), markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 1)]), ROOT, [], new Set(), {
      records: [[`worktree ${ROOT}`, 'bare'], [`worktree ${P}`, 'HEAD 1', 'branch refs/heads/p', 'prunable gitdir file points to non-existent location'],
        [`worktree ${L}`, 'HEAD 2', 'branch refs/heads/l', 'locked on a USB stick'], [`worktree ${T}`, 'HEAD 3', 'detached']],
    })
    await bash($, 'true')
    expect((await texts($)).map(line => line.split(' · ')[0])).toEqual(['other tree: l', 'other tree: t'])
  })

  test('Q2 git worktree list exits non-zero: the file-API fallback, main plus <main>/.worktrees/*, a sibling missed', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 3), markerAt(A, 'a', 'a\ntrivial\n', STARTED + 2),
      markerAt(SIB, 's', 's\ntrivial\n', STARTED + 1)]), ROOT, [], new Set(), { trees: [ROOT, A, SIB], worktree: { exitCode: 129, stdout: '' } })
    await bash($, 'true')
    expect((await texts($)).map(line => line.split(' · ')[0])).toEqual(['m', 'other tree: a'])
  })

  test('Q2 git worktree list prints garbage: the fallback', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(A, 'a', 'a\ntrivial\n', STARTED + 2)]), ROOT, [], new Set(),
      { worktree: { exitCode: 0, stdout: 'warning: something\nnot a record\n' } })
    await bash($, 'true')
    expect((await texts($)).map(line => line.split(' · ')[0])).toEqual(['other tree: a'])
  })

  // Q2 fallback by the file API: no process at all.
  const NOPROC: Git = { worktree: 'reject', revparse: 'reject' }
  const linkedGit = (tree: string, name: string, commondir = true): [string, File][] => [
    [`${tree}/.git`, { text: `gitdir: ${ROOT}/.git/worktrees/${name}\n`, mtimeMs: 1 }],
    ...(commondir ? [[`${ROOT}/.git/worktrees/${name}/commondir`, { text: '../..\n', mtimeMs: 1 }] as [string, File]] : []),
  ]
  const three = (): Files => new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 3), markerAt(A, 'a', 'a\ntrivial\n', STARTED + 2),
    markerAt(SIB, 's', 's\ntrivial\n', STARTED + 2), ...linkedGit(A, 'a'), ...linkedGit(SIB, 's')])

  test('Q2 process.run rejects for every command, cwd in main: main and .worktrees/* drawn, the sibling not (known limit)', { options: ON }, async ($, on) => {
    world(on, three(), ROOT, [], new Set(), NOPROC)
    const out: any = await bash($, 'true')
    expect(out?.result?.text).toBe('ok')
    expect((await texts($)).map(line => line.split(' · ')[0])).toEqual(['m', 'other tree: a'])
  })

  test('Q2 process.run rejects, cwd deep in a linked worktree under .worktrees: that tree first, then main', { options: ON }, async ($, on) => {
    world(on, three(), `${A}/x/y`, [], new Set(), NOPROC)
    await bash($, 'true')
    expect((await texts($)).map(line => line.split(' · ')[0])).toEqual(['a', 'other tree: m'])
  })

  test('Q2 process.run rejects, a linked worktree with no commondir file: gitdir/../.. is the common dir', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 3), markerAt(A, 'a', 'a\ntrivial\n', STARTED + 2),
      ...linkedGit(A, 'a', false)]), A, [], new Set(), NOPROC)
    await bash($, 'true')
    expect((await texts($)).map(line => line.split(' · ')[0])).toEqual(['a', 'other tree: m'])
  })

  test('Q2 process.run rejects, cwd in a sibling worktree: its own tree, main and .worktrees/*, not other siblings', { options: ON }, async ($, on) => {
    const OTHER = '/elsewhere/repo-wb64'
    world(on, new Map([...three(), markerAt(OTHER, 'o', 'o\ntrivial\n', STARTED + 9), ...linkedGit(OTHER, 'o')]), SIB, [], new Set(), NOPROC)
    await bash($, 'true')
    expect((await texts($)).map(line => line.split(' · ')[0])).toEqual(['s', 'other tree: m', 'other tree: a'])
  })

  test('Q2 process.run rejects, no .git up to /: nothing drawn', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt('/x', 'm', 'm\ntrivial\n', STARTED + 3)]), '/x/y', [], new Set(), { ...NOPROC, noRepo: true })
    await bash($, 'true')
    expect(await bandText($)).toBe(undefined)
  })

  test('Q2 the walk: one stat per level, kept per cwd across calls and turns', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, three(), `${ROOT}/a/b/c/d`, log, new Set(), NOPROC)
    const walkCalls = (from: number) => log.slice(from).filter(line => /^(stat|read) .*(\.git|commondir)/.test(line))
    await bash($, 'true')
    expect(walkCalls(0)).toEqual(['/repo/a/b/c/d', '/repo/a/b/c', '/repo/a/b', '/repo/a', '/repo'].map(d => `stat ${d}/.git`))
    const n0 = log.length
    await bash($, 'true')
    await $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any)
    await bash($, 'true')
    expect(walkCalls(n0)).toEqual([])
  })

  test('parseGitdir, resolvePath, parentOf', async () => {
    expect(parseGitdir('gitdir: /repo/.git/worktrees/a\n', '/repo/.worktrees/a')).toBe('/repo/.git/worktrees/a')
    expect(parseGitdir('gitdir: ../../.git/worktrees/a\n', '/repo/.worktrees/a')).toBe('/repo/.git/worktrees/a')
    expect(parseGitdir('nonsense\n', '/r')).toBe(null)
    expect(resolvePath('/repo/.git/worktrees/a', '../..')).toBe('/repo/.git')
    expect(resolvePath('/x', '/abs/./y/')).toBe('/abs/y')
    expect([parentOf('/a/b'), parentOf('/a'), parentOf('/')]).toEqual(['/a', '/', '/'])
  })

  test('D6 .shawarma missing, a file, or unreadable in one tree: the others still draw', { options: ON }, async ($, on) => {
    const F = '/x/file', U = '/x/unreadable', N = '/x/none'
    world(on, new Map([[`${F}/.shawarma`, { text: 'x', mtimeMs: 1 }], markerAt(U, 'u', 'u\ntrivial\n', STARTED + 9),
      markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 2)]), ROOT, [], new Set([`list ${U}/.shawarma`]), { trees: [ROOT, F, U, N] })
    await bash($, 'true')
    expect(await texts($)).toEqual(['m · trivial · since 14:00'])
  })

  test('malformed markers: 1 line, 3 lines, empty, bad step, each its own row', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'one', 'd\n', STARTED + 4), markerAt(ROOT, 'three', 'd\nrun W1\nx\n', STARTED + 3),
      markerAt(ROOT, 'empty', '', STARTED + 2), markerAt(ROOT, 'bad', 'd\nwalk W1\n', STARTED + 1)]))
    await bash($, 'true')
    expect(await texts($)).toEqual(['one', 'three', 'empty', 'bad'].map(t => `${t === 'bad' ? 'earlier session: ' : ''}shawarma: ${t}: malformed marker`))
  })

  test('parseMarker: trivial, and a plan dir that says trivial is not', async () => {
    expect(parseMarker('skills-t\ntrivial\n', ROOT)).toEqual({ kind: 'trivial', step: 'trivial' })
    expect(parseMarker('\ntrivial\n', ROOT)).toBe(null)
    expect(parseMarker('skills-t\ntrivial extra\n', ROOT)).toBe(null)
    expect(parseMarker('skills-t\nTRIVIAL\n', ROOT)).toBe(null)
  })

  test('parseWorktrees: records, flags, garbage', async () => {
    expect(parseWorktrees(`worktree /a\0HEAD 1\0branch b\0\0worktree /b\0detached\0locked\0\0worktree /c\0prunable x\0\0`)).toEqual([
      { path: '/a', isBare: false, isPrunable: false, isLocked: false, isDetached: false },
      { path: '/b', isBare: false, isPrunable: false, isLocked: true, isDetached: true },
      { path: '/c', isBare: false, isPrunable: true, isLocked: false, isDetached: false }])
    expect(parseWorktrees('')).toBe(null)
    expect(parseWorktrees('fatal: not a git repository\n')).toBe(null)
  })

  test('order: own first, newest first, ticket on a tie', async () => {
    const r = (ticket: string, tree: string, since: number) => ({ ticket, tree, since })
    expect(order([r('b', '/s', 5), r('a', '/s', 5), r('o', '/own', 1), r('c', '/s', 9)], '/own').map(x => x.ticket))
      .toEqual(['o', 'c', 'a', 'b'])
  })

  test('D5 a marker as old as the session start reads earlier session; one newer than start + 1 ms reads current (F3)', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'eq', 'eq\ntrivial\n', STARTED), markerAt(ROOT, 'new', 'new\ntrivial\n', STARTED + 2)]))
    await bash($, 'true')
    const ui = await mountBand($)
    const found = await ui.findAll({ type: 'Text' })
    expect(found.map((one: any) => [one.text, one.props.dimColor])).toEqual([
      ['new · trivial · since 14:00', false], ['earlier session: eq · trivial · since 14:00', true]])
  })

  test('D2 a leftover marker stays, dimmed (a day old: stale, Q5), beside a live one', { options: ON }, async ($, on) => {
    world(on, new Map([...planIn(ROOT, 'p-old', 'old-1 — crashed'), ...planIn(ROOT, 'p-new', 'new-1 — live'),
      markerAt(ROOT, 'old-1', 'docs/plans/p-old\nrun W2\n', STARTED - 86_400_000),
      markerAt(ROOT, 'new-1', 'docs/plans/p-new\nplan 1\n', STARTED + 5)]))
    await bash($, 'true')
    expect(await texts($)).toEqual(['new-1 — live · plan 1 · since 14:00 · 0 decisions',
      'stale: old-1 — crashed · run W2 · since 10-15 14:00 · 0 decisions'])
  })

  test('a title not naming its ticket gets the ticket in front (Q1)', { options: ON }, async ($, on) => {
    world(on, new Map([...planIn(ROOT, 'p', 'Untitled thing'), markerAt(ROOT, 'skills-q', 'docs/plans/p\nplan 1\n', STARTED + 5)]))
    await bash($, 'true')
    expect(await bandText($)).toMatch(/^skills-q · Untitled thing · plan 1/)
  })

  test('plan dir missing in one row only', { options: ON }, async ($, on) => {
    world(on, new Map([...planIn(ROOT, 'p', 'ok-1 — here'), markerAt(ROOT, 'ok-1', 'docs/plans/p\nplan 1\n', STARTED + 5),
      markerAt(ROOT, 'gone-1', 'docs/plans/gone\nplan 1\n', STARTED + 4)]))
    await bash($, 'true')
    expect(await texts($)).toEqual(['ok-1 — here · plan 1 · since 14:00 · 0 decisions',
      `gone-1 · gone · plan 1 · since 14:00 · 0 decisions · plan dir not found: ${ROOT}/docs/plans/gone`])
  })

  // Q3 at W=3 worktrees, M=2 markers.
  const W3M2 = (): Files => new Map([
    ...planIn(ROOT, '2026-10-16-skills-x-thing', 'own-1 — mine', 2), ...planIn(SIB, 'p-s', 's-1 — sibling', 1),
    markerAt(ROOT, 'own-1', MARKER_TEXT('plan 2'), STARTED + 10),
    markerAt(SIB, 's-1', 'docs/plans/p-s\nrun W2\n', STARTED + 20)])

  test('Q3 W=3, M=2: per tool call at most W + 3M fs calls, inside the Q6 bound W + 4M and one git worktree list per turn', { options: ON }, async ($, on) => {
    const log: string[] = []
    const files = W3M2()
    world(on, files, ROOT, log, new Set(), { trees: [ROOT, A, SIB] })
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    const runs = () => log.filter(line => line.startsWith('run git worktree list --porcelain')).length
    expect(runs()).toBe(1)
    for (const command of ['true', 'echo plan 3 > .shawarma/active-own-1', 'echo run W3 > .shawarma/active-own-1', 'true']) {
      const n0 = log.length
      await bash($, command)
      expect(fsCalls(log, n0).length <= 3 + 3 * 2).toBe(true)
    }
    expect(runs()).toBe(1)
    await $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any)
    expect(runs()).toBe(2)
    await bash($, 'true')
    expect(runs()).toBe(2)
  })

  test('Q3 W=3, M=2: per check at most W + 2M fs calls, no read, no process', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, W3M2(), ROOT, log, new Set(), { trees: [ROOT, A, SIB] })
    await bash($, 'true')
    expect((await texts($)).length).toBe(2)
    for (let period = 0; period < 4; period += 1) {
      const n0 = log.length
      await clock.advance(15_000)
      const calls = log.slice(n0)
      expect(fsCalls(log, n0).length <= 3 + 2 * 2).toBe(true)
      expect(calls.filter(line => /^(read|run) /.test(line))).toEqual([])
    }
  })

  test('Q3 a sibling marker rewritten while idle: the row follows within 15 s, one marker read', { options: ON }, async ($, on) => {
    const log: string[] = []
    const files = W3M2()
    const clock = world(on, files, ROOT, log, new Set(), { trees: [ROOT, A, SIB] })
    await bash($, 'true')
    files.set(`${SIB}/.shawarma/active-s-1`, { text: 'docs/plans/p-s\nrun W9\n', mtimeMs: STARTED + 130_000 })
    const n0 = log.length
    await clock.advance(15_000)
    expect((await texts($))[1]).toMatch(/^other tree: s-1 — sibling · run W9/)
    expect(log.slice(n0).filter(line => line.startsWith('read '))).toEqual([`read ${ROOT}/.shawarma/active-own-1`, `read ${SIB}/.shawarma/active-s-1`])
  })
})

describe('lane 3a fixes', () => {
  const SIB = '/elsewhere/repo-t5b2'
  const NOPROC: Git = { worktree: 'reject', revparse: 'reject' }
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]
  const mountBand = ($: any, props: any = BAND) =>
    $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props } as any)
  const found = async ($: any, props: any = BAND): Promise<{ text: string; dim: boolean }[]> => (await (await mountBand($, props)).findAll({ type: 'Text' }))
    .map((one: any) => ({ text: one.text as string, dim: one.props.dimColor as boolean }))
  const names = async ($: any) => (await found($)).map(one => one.text.replace(/^earlier session: /, '').split(' ')[0])

  test('F1 a worktree path holding "\\n\\nworktree /X" injects no tree (-z)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 9), markerAt('/X', 'x', 'x\ntrivial\n', STARTED + 9)]), ROOT, log, new Set(), {
      records: [[`worktree ${ROOT}`, 'HEAD 1', 'branch refs/heads/main'], [`worktree ${ROOT}/a\n\nworktree /X`, 'HEAD 2', 'detached']] })
    await bash($, 'true')
    expect(await names($)).toEqual(['m'])
    expect(log.filter(line => line === 'list /X/.shawarma')).toEqual([])
  })

  test('F1 a truncated worktree list is a failed list: the fallback', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 9), markerAt(SIB, 's', 's\ntrivial\n', STARTED + 8)]), ROOT, [], new Set(), {
      worktree: { exitCode: 0, stdout: z => render(recordsOf([ROOT, SIB]), z), truncated: true } })
    await bash($, 'true')
    expect(await names($)).toEqual(['m'])
  })

  test('F1 parseWorktrees reads NUL-framed records, a "/" root kept as "/"', async () => {
    expect(parseWorktrees('worktree /a\nb\0HEAD 1\0locked held\nprunable\0\0worktree /\0HEAD 2\0detached\0\0')).toEqual([
      { path: '/a\nb', isBare: false, isPrunable: false, isLocked: true, isDetached: false },
      { path: '/', isBare: false, isPrunable: false, isLocked: false, isDetached: true }])
    expect(parseWorktrees('worktree /a\nHEAD 1\n\nworktree /b\nHEAD 2\n')).toBe(null)
  })

  test('F1 a worktree at "/": its .shawarma is /.shawarma', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt('', 'r', 'r\ntrivial\n', STARTED + 9)]), '/', log, new Set(), { records: [['worktree /', 'HEAD 1', 'detached']] })
    await bash($, 'true')
    expect(await names($)).toEqual(['r'])
    expect(log.filter(line => line.startsWith('list ') && line.includes('.shawarma'))).toEqual(['list /.shawarma'])
  })

  test('F3 fractional mtimes against a whole-ms start: current only past start + 1 ms', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'a', 'a\ntrivial\n', STARTED + 0.5), markerAt(ROOT, 'b', 'b\ntrivial\n', STARTED + 1),
      markerAt(ROOT, 'c', 'c\ntrivial\n', STARTED + 1.25), markerAt(ROOT, 'd', 'd\ntrivial\n', STARTED - 0.5)]))
    await bash($, 'true')
    expect((await found($)).map(one => [one.text.replace(/ · since.*/, ''), one.dim])).toEqual([
      ['c · trivial', false], ['earlier session: b · trivial', true], ['earlier session: a · trivial', true],
      ['earlier session: d · trivial', true]])
  })

  test('F5 clean blanks bidi controls', async () => {
    expect(clean('a\u061Cb\u200Ec\u200Fd\u202Ae\u202Bf\u202Cg\u202Dh\u202Ei\u2066j\u2067k\u2068l\u2069m'))
      .toBe('a b c d e f g h i j k l m')
    expect(clean('a\u202Eb\nc', true)).toBe('a b\nc')
  })

  test('F5 a ticket holding U+202E draws no bidi control', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'ev\u202Eil', 'x\ntrivial\n', STARTED + 9)]))
    await bash($, 'true')
    const [row] = await found($)
    expect(row?.text).toBe('ev il · trivial · since 14:00')
  })

  test('F8 a walk that failed once is tried again at the turn end', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 9)]), ROOT, [], new Set([`stat once ${ROOT}/.git`]), NOPROC)
    await bash($, 'true')
    expect(await bandText($)).toBe(undefined)
    await $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any)
    expect(await names($)).toEqual(['m'])
  })

  test('F8 a walk that failed once is tried again at session start', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 9)]), ROOT, [], new Set([`stat once ${ROOT}/.git`]), NOPROC)
    await bash($, 'true')
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    expect(await names($)).toEqual(['m'])
  })

  test('F9 every process.run carries timeoutMs 2000', { options: ON }, async ($, on) => {
    const inits: unknown[] = []
    world(on, new Map(), ROOT, [], new Set(), { worktree: 'reject', inits })
    await bash($, 'true')
    expect(inits.length > 0).toBe(true)
    expect(inits.every((init: any) => init?.timeoutMs === 2000)).toBe(true)
  })

  test('F9 git never answers: the tool call answers by 2 s on the clock, from the fallback', { options: ON }, async ($, on) => {
    const clock = world(on, new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 9)]), ROOT, [], new Set(), { worktree: 'hang' })
    let out: any = 'pending'
    drop(bash($, 'true').then((r: unknown) => { out = r }))
    await clock.advance(1_999)
    expect(out).toBe('pending')
    await clock.advance(1)
    expect(out?.result?.text).toBe('ok')
    expect(await names($)).toEqual(['m'])
  })

  const LONG = `docs/plans/${'x'.repeat(150)}`
  for (const columns of [120, 40]) {
    test(`F10 plan dir missing, long path, ${columns} columns: the row keeps its ticket`, { options: ON }, async ($, on) => {
      world(on, new Map([markerAt(ROOT, 'skills-long', `${LONG}\nplan 1\n`, STARTED + 9)]))
      await bash($, 'true')
      const [row] = await found($, { ...BAND, bodyColumns: columns })
      expect(row!.text.startsWith('skills-long')).toBe(true)
      expect(row!.text.length <= columns).toBe(true)
    })

    test(`F10 malformed marker, ${columns} columns: shawarma: <ticket>: malformed marker`, { options: ON }, async ($, on) => {
      world(on, new Map([markerAt(ROOT, 'skills-mal', 'one line only\n', STARTED + 9)]))
      await bash($, 'true')
      const [row] = await found($, { ...BAND, bodyColumns: columns })
      expect(row!.text).toBe('shawarma: skills-mal: malformed marker')
    })
  }

  test('F10 rowText: the title and problem are cut before the ticket', async () => {
    const row = { ticket: 'skills-x', title: `skills-x — ${'long '.repeat(30)}`, step: 'run W1', since: 0, isEarlier: true,
      decisions: 3, problem: `plan dir not found: /${'p'.repeat(200)}` }
    for (const columns of [120, 60, 40, 30]) {
      const text = rowText(row, columns)
      expect(text.length <= columns).toBe(true)
      expect(text.startsWith('earlier session: skills-x')).toBe(true)
    }
  })

  test('the ticket prefix needs the exact ticket at the title start', { options: ON }, async ($, on) => {
    world(on, new Map([[`${ROOT}/docs/plans/p/plan.md`, { text: '# skills-x2 — other\n', mtimeMs: 0 }],
      markerAt(ROOT, 'skills-x', 'docs/plans/p\nplan 1\n', STARTED + 9)]))
    await bash($, 'true')
    expect(await bandText($)).toMatch(/^skills-x · skills-x2 — other · plan 1/)
  })

  test('a pane whose chosen ticket is gone says so, not another row', { options: ON }, async ($, on) => {
    const files = new Map([markerAt(ROOT, 'own-1', 'own-1\ntrivial\n', STARTED + 9), markerAt(WT, 's-1', 's-1\ntrivial\n', STARTED + 8),
      [`${WT}/.shawarma/.gitignore`, { text: '*\n', mtimeMs: 1 }] as [string, File]])
    world(on, files)
    await bash($, 'true')
    await mountBand($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:s-1' })
    files.delete(`${WT}/.shawarma/active-s-1`)
    await bash($, 'true')
    const pane = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    const text = (await pane.find({ type: 'Markdown' }))?.props.text ?? (await pane.findAll({ type: 'Text' })).map((one: any) => one.text).join('\n')
    expect(text).toMatch(/^s-1: no longer active/)
  })
})

describe('Q5 liveness (stale)', () => {
  const H12 = 12 * 3600 * 1000
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]
  const found = async ($: any): Promise<{ text: string; dim: boolean }[]> =>
    (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND } as any))
      .findAll({ type: 'Text' })).map((one: any) => ({ text: one.text as string, dim: one.props.dimColor as boolean }))

  test('Q5 a run that crashed after the start reads current until 12 h, then stale on the check, no file change', { options: ON }, async ($, on) => {
    const log: string[] = []
    const at = STARTED + 60_000
    const clock = world(on, new Map([markerAt(WT, 'dead', 'dead\ntrivial\n', at)]), ROOT, log, new Set(), { now: at + H12 - 20_000 })
    await bash($, 'true')
    expect(await found($)).toEqual([{ text: 'other tree: dead · trivial · since 10-16 14:01', dim: false }])
    await clock.advance(15_000)
    expect((await found($))[0]?.dim).toBe(false)
    const n0 = log.length
    await clock.advance(15_000)
    expect(await found($)).toEqual([{ text: 'other tree: stale: dead · trivial · since 10-16 14:01', dim: true }])
    expect(log.slice(n0).filter(line => line.startsWith('read '))).toEqual([])
  })

  test('Q5 dated 2 min in the future: stale; 30 s in the future: current', { options: ON }, async ($, on) => {
    const now = STARTED + 120_000
    world(on, new Map([markerAt(ROOT, 'fut', 'fut\ntrivial\n', now + 120_000), markerAt(ROOT, 'near', 'near\ntrivial\n', now + 30_000)]))
    await bash($, 'true')
    expect((await found($)).map(one => [one.text.replace(/ · since.*/, ''), one.dim])).toEqual([
      ['stale: fut · trivial', true], ['near · trivial', false]])
  })

  test('Q5 both earlier and stale: stale wins', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'old', 'old\ntrivial\n', STARTED - 13 * 3600 * 1000), markerAt(ROOT, 'prev', 'prev\ntrivial\n', STARTED - 60_000)]))
    await bash($, 'true')
    expect((await found($)).map(one => [one.text.replace(/ · since.*/, ''), one.dim])).toEqual([
      ['earlier session: prev · trivial', true], ['stale: old · trivial', true]])
  })
})

describe('Q6 cost bounds and caps', () => {
  const fsCalls = (log: string[], from: number) => log.slice(from).filter(line => /^(exists|stat|read|list) /.test(line))
  const setup = (W: number, Mk: number) => {
    const trees = Array.from({ length: W }, (_, i) => (i === 0 ? ROOT : `/wt/t${i}`))
    const files: Files = new Map()
    const markers: string[] = []
    for (let m = 0; m < Mk; m += 1) {
      const tree = trees[m % W]!
      files.set(`${tree}/docs/plans/p${m}/plan.md`, { text: `# k${m} — t\n`, mtimeMs: 1 })
      files.set(`${tree}/docs/plans/p${m}/decisions.md`, { text: '2026-10-16 | Q1 | a | b\n', mtimeMs: 1 })
      files.set(`${tree}/.shawarma/active-k${m}`, { text: `docs/plans/p${m}\nrun W1\n`, mtimeMs: STARTED + 100 + m })
      markers.push(`${tree}/.shawarma/active-k${m}`)
    }
    return { trees, files, markers }
  }
  const texts = async ($: any): Promise<{ text: string; dim: boolean }[]> =>
    (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt',
      props: { ...BAND, maxRows: 40, scroll: { offset: 0, bodyRows: 40 } } } as any))
      .findAll({ type: 'Text' })).map((one: any) => ({ text: one.text as string, dim: one.props.dimColor as boolean }))

  for (const [W, Mk] of [[3, 2], [6, 4]] as const) {
    test(`Q6 W=${W}, M=${Mk}: new markers (session start) <= 2W + 5M (R1, R3), every plan file changed <= W + 4M, steady <= W + 2M, check <= W + M`, { options: ON }, async ($, on) => {
      const log: string[] = []
      const { trees, files } = setup(W, Mk)
      const clock = world(on, files, ROOT, log, new Set(), { trees })
      let n0 = log.length
      await $.session.start({ source: 'startup', cwd: ROOT } as any)
      expect(fsCalls(log, n0).length <= 2 * W + 5 * Mk).toBe(true)
      expect((await texts($)).length).toBe(Mk)
      for (const [path, file] of [...files]) if (/(plan|decisions)\.md$/.test(path)) files.set(path, { ...file, mtimeMs: STARTED + 5_000 })
      n0 = log.length
      await bash($, 'true')
      expect(fsCalls(log, n0).length <= W + 4 * Mk).toBe(true)
      expect(fsCalls(log, n0).filter(line => line.startsWith('read ')).length).toBe(3 * Mk)
      n0 = log.length
      await bash($, 'true')
      expect(fsCalls(log, n0).length <= W + 2 * Mk).toBe(true)
      for (let period = 0; period < 3; period += 1) {
        n0 = log.length
        await clock.advance(15_000)
        expect(fsCalls(log, n0).length <= W + Mk).toBe(true)
      }
    })
  }

  test('Q6 50 worktrees: all scanned, no more-row', { options: ON }, async ($, on) => {
    const log: string[] = []
    const { trees, files } = setup(50, 1)
    world(on, files, ROOT, log, new Set(), { trees })
    await bash($, 'true')
    expect(log.filter(line => /^list .*\.shawarma$/.test(line)).length).toBe(50)
    expect((await texts($)).map(one => one.text).filter(text => text.includes('more not shown'))).toEqual([])
  })

  test('Q6 51 worktrees (FAIL size): 50 scanned, the own tree among them, one dimmed "1 worktree not scanned" (N3)', { options: ON }, async ($, on) => {
    const log: string[] = []
    const { trees, files } = setup(51, 1)
    files.set(`${trees[50]}/.shawarma/active-last`, { text: 'last\ntrivial\n', mtimeMs: STARTED + 900 })
    world(on, files, trees[50]!, log, new Set(), { trees })
    await bash($, 'true')
    expect(log.filter(line => /^list .*\.shawarma$/.test(line)).length).toBe(50)
    const rows = await texts($)
    expect(rows[0]?.text).toMatch(/^last · trivial/)
    expect(rows.at(-1)).toEqual({ text: '1 worktree not scanned', dim: true })
  })

  test('Q6 20 markers: 20 rows, no more-row', { options: ON }, async ($, on) => {
    const { trees, files } = setup(2, 20)
    world(on, files, ROOT, [], new Set(), { trees })
    await bash($, 'true')
    const rows = await texts($)
    expect(rows.length).toBe(20)
    expect(rows.filter(one => one.text.includes('more not shown'))).toEqual([])
  })

  test('Q6 21 markers (FAIL size): 20 read and drawn, the oldest own-tree marker kept, "+1 more not shown", no read for the 21st', { options: ON }, async ($, on) => {
    const log: string[] = []
    const SIB = '/wt/t1'
    const files: Files = new Map([[`${ROOT}/.shawarma/active-k0`, { text: 'k0\ntrivial\n', mtimeMs: STARTED + 2 }]])
    for (let m = 1; m <= 20; m += 1) files.set(`${SIB}/.shawarma/active-k${m}`, { text: `k${m}\ntrivial\n`, mtimeMs: STARTED + 100 + m })
    world(on, files, ROOT, log, new Set(), { trees: [ROOT, SIB] })
    await bash($, 'true')
    const rows = await texts($)
    expect(rows.length).toBe(21)
    expect(rows[0]?.text).toMatch(/^k0 · trivial/)
    expect(rows.slice(1, 20).every(one => !one.text.startsWith('k1 '))).toBe(true)
    expect(rows[20]).toEqual({ text: '+1 more not shown', dim: true })
    expect(log.filter(line => /^read .*\.shawarma\/active-/.test(line)).length).toBe(20)
    expect(fsCalls(log, 0).length <= 2 + 4 * 20).toBe(true)
  })
})

describe('lane 3a round 2 fixes', () => {
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]
  const BIG = { ...BAND, maxRows: 40, scroll: { offset: 0, bodyRows: 40 } }
  const band = async ($: any): Promise<string[]> =>
    (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
      .findAll({ type: 'Text' })).map((one: any) => one.text as string)
  const mountPane = ($: any) => $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
    requestId: 'shawarma-companion', props: {} } as any)
  const paneOf = async (pane: any): Promise<string> =>
    (await pane.find({ type: 'Markdown' }))?.props.text ?? (await pane.findAll({ type: 'Text' })).map((one: any) => one.text).join('\n')
  const fsCalls = (log: string[], from: number) => log.slice(from).filter(line => /^(exists|stat|read|list) /.test(line))

  test('N1 a chosen ticket pushed past the 20-row limit: "not shown", not "no longer active"', { options: ON }, async ($, on) => {
    const files: Files = new Map()
    for (let m = 0; m < 25; m += 1) files.set(`${ROOT}/.shawarma/active-k${m}`, { text: 'x\ntrivial\n', mtimeMs: STARTED + 100 + m })
    world(on, files, ROOT, [], new Set(), { trees: [ROOT] })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:k5' })
    for (let m = 25; m < 30; m += 1) files.set(`${ROOT}/.shawarma/active-k${m}`, { text: 'x\ntrivial\n', mtimeMs: STARTED + 100 + m })
    await bash($, 'true')
    const pane = await mountPane($)
    expect(await paneOf(pane)).toBe('k5: not shown (past the 20-row limit)')
    files.delete(`${ROOT}/.shawarma/active-k5`)
    await bash($, 'true')
    expect(await paneOf(pane)).toBe('k5: no longer active')
  })

  test('N2 a stale chosen row: the pane title carries "stale: ", the header labels the others', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(WT, 'dead', 'docs/p\nrun W2\n', STARTED + 60_000), markerAt(ROOT, 'old', 'old\ntrivial\n', STARTED - 5),
      [`${WT}/docs/p/plan.md`, { text: '# dead — x\n\n## 1. What\n\nr\n', mtimeMs: 1 }]]), ROOT, [], new Set(), { now: STARTED + 13 * 3600 * 1000 })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:dead' })
    expect(await paneOf(await mountPane($))).toMatch(/^other tree: stale: \*\*dead — x\*\* · run W2\n\nOther tickets: old \(stale\)\n\n### Recap/)
  })

  test('N2 an earlier-session chosen row: labelled in the pane; a current other listed bare', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'old', 'old\ntrivial\n', STARTED - 5), markerAt(WT, 'live', 'live\ntrivial\n', STARTED + 100)]))
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:old' })
    expect(await paneOf(await mountPane($))).toMatch(/^earlier session: \*\*old\*\* · trivial\n\nOther tickets: live\n\nTrivial run: no brief/)
  })

  const treesN = (n: number) => Array.from({ length: n }, (_, i) => (i === 0 ? ROOT : `/t/w${String(i).padStart(3, '0')}`))

  test('N3 the only marker in an unscanned 51st tree: one dimmed "1 worktree not scanned" row', { options: ON }, async ($, on) => {
    const trees = treesN(51)
    world(on, new Map([markerAt(trees[50]!, 'lost', 'x\ntrivial\n', STARTED + 5)]), ROOT, [], new Set(), { trees })
    await bash($, 'true')
    expect(await band($)).toEqual(['1 worktree not scanned'])
  })

  test('N3 markers in tree 1 and 51: the row counts no unlisted marker', { options: ON }, async ($, on) => {
    const trees = treesN(51)
    world(on, new Map([markerAt(ROOT, 'one', 'x\ntrivial\n', STARTED + 5), markerAt(trees[50]!, 'a', 'x\ntrivial\n', STARTED + 6),
      markerAt(trees[50]!, 'b', 'x\ntrivial\n', STARTED + 7)]), ROOT, [], new Set(), { trees })
    await bash($, 'true')
    expect(await band($)).toEqual(['one · trivial · since 14:00', '1 worktree not scanned'])
  })

  test('N3 52 trees, none past 50 holding markers: "2 worktrees not scanned", no "+n"', { options: ON }, async ($, on) => {
    const trees = treesN(52)
    world(on, new Map([markerAt(ROOT, 'one', 'x\ntrivial\n', STARTED + 5)]), ROOT, [], new Set(), { trees })
    await bash($, 'true')
    expect(await band($)).toEqual(['one · trivial · since 14:00', '2 worktrees not scanned'])
  })

  test('N3 both caps: "+1 more not shown · 1 worktree not scanned"', { options: ON }, async ($, on) => {
    const trees = treesN(51)
    const files: Files = new Map()
    for (let m = 0; m < 21; m += 1) files.set(`${ROOT}/.shawarma/active-k${m}`, { text: 'x\ntrivial\n', mtimeMs: STARTED + 100 + m })
    world(on, files, ROOT, [], new Set(), { trees })
    await bash($, 'true')
    const rows = await band($)
    expect(rows.length).toBe(21)
    expect(rows[20]).toBe('+1 more not shown · 1 worktree not scanned')
  })

  test('N4 a hidden marker touched each period: no refresh, each check <= W + M', { options: ON }, async ($, on) => {
    const log: string[] = []
    const files: Files = new Map()
    for (let m = 0; m < 25; m += 1) {
      files.set(`${ROOT}/.shawarma/active-k${m}`, { text: `docs/p${m}\nrun W1\n`, mtimeMs: STARTED + 100 + m })
      files.set(`${ROOT}/docs/p${m}/plan.md`, { text: `# k${m} — t\n`, mtimeMs: 1 })
      files.set(`${ROOT}/docs/p${m}/decisions.md`, { text: '2026-11-02 | Q | a | b\n', mtimeMs: 1 })
    }
    const clock = world(on, files, ROOT, log, new Set(), { trees: [ROOT] })
    await bash($, 'true')
    const ops: number[] = []
    for (let p = 0; p < 4; p += 1) {
      files.set(`${ROOT}/.shawarma/active-k0`, { ...files.get(`${ROOT}/.shawarma/active-k0`)!, mtimeMs: STARTED + 50 - p })
      const n0 = log.length
      await clock.advance(15_000)
      ops.push(fsCalls(log, n0).length)
    }
    expect(ops).toEqual([21, 21, 21, 21])
  })

  test('N4 a hidden marker rewritten to the newest: drawn within 15 s', { options: ON }, async ($, on) => {
    const files: Files = new Map()
    for (let m = 0; m < 25; m += 1) files.set(`${ROOT}/.shawarma/active-k${m}`, { text: 'x\ntrivial\n', mtimeMs: STARTED + 100 + m })
    const clock = world(on, files, ROOT, [], new Set(), { trees: [ROOT] })
    await bash($, 'true')
    files.set(`${ROOT}/.shawarma/active-k0`, { text: 'x\ntrivial\n', mtimeMs: STARTED + 125_000 })
    await clock.advance(15_000)
    expect((await band($))[0]).toMatch(/^k0 · trivial/)
  })

  test('N6 clean blanks U+2028 and U+2029', async () => {
    expect(clean('a\u2028b\u2029c')).toBe('a b c')
    expect(clean('a\u2028b\nc', true)).toBe('a b\nc')
  })
})

describe('lane 3a round 3 fixes', () => {
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]
  const BIG = { ...BAND, maxRows: 40, scroll: { offset: 0, bodyRows: 40 } }
  const band = async ($: any): Promise<string[]> =>
    (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
      .findAll({ type: 'Text' })).map((one: any) => one.text as string)
  const paneText = async ($: any): Promise<string> => {
    const pane = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await pane.find({ type: 'Markdown' }))?.props.text ?? (await pane.findAll({ type: 'Text' })).map((one: any) => one.text).join('\n')
  }
  const turnEnd = ($: any) => $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any)

  test('R3-1 the chosen marker\'s tree moved past 50 worktrees: "not shown (not in the last scan)"', { options: ON }, async ($, on) => {
    const many = Array.from({ length: 60 }, (_, i) => `/t/w${String(i).padStart(3, '0')}`)
    const X = many[5]!
    const trees = [ROOT, ...many]
    world(on, new Map([markerAt(X, 'x', 'x\ntrivial\n', STARTED + 5), markerAt(ROOT, 'own', 'own\ntrivial\n', STARTED + 6)]), ROOT, [], new Set(), { trees })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:x' })
    trees.splice(trees.indexOf(X), 1)
    trees.push(X)
    await turnEnd($)
    expect(await paneText($)).toBe('x: not shown (not in the last scan)')
  })

  test('R3-2 the chosen marker cannot be read: "could not be read"', { options: ON }, async ($, on) => {
    const fail = new Set<string>()
    world(on, new Map([markerAt(ROOT, 'a', 'a\ntrivial\n', STARTED + 5), markerAt(ROOT, 'b', 'b\ntrivial\n', STARTED + 6)]), ROOT, [], fail, { trees: [ROOT] })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:a' })
    fail.add(`read ${ROOT}/.shawarma/active-a`)
    await bash($, 'true')
    // cm2l Q1: the unread marker is a problem row, chosen and drawn as one.
    expect(await paneText($)).toBe('shawarma: a: could not be read (/repo/.shawarma/active-a)\nOther tickets: b')
  })

  test('R3-1 the chosen marker deleted, every tree scanned: "no longer active"', { options: ON }, async ($, on) => {
    const files = new Map([markerAt(ROOT, 'a', 'a\ntrivial\n', STARTED + 5), markerAt(ROOT, 'b', 'b\ntrivial\n', STARTED + 6)])
    world(on, files, ROOT, [], new Set(), { trees: [ROOT] })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:a' })
    files.delete(`${ROOT}/.shawarma/active-a`)
    await bash($, 'true')
    expect(await paneText($)).toBe('a: no longer active')
  })

  test('R3 reload window: rows and chosen kept in state, no listing since load: "not in the last scan"', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'a', 'a\ntrivial\n', STARTED + 5)]), ROOT, [], new Set(), { trees: [ROOT] })
    const kept = { ticket: 'a', marker: `${ROOT}/.shawarma/active-a`, tree: ROOT, title: 'a', step: 'trivial', since: STARTED + 5,
      isEarlier: false, isStale: false, decisions: 0, planDir: '', planAt: null, decisionsAt: null }
    on('state.get', { plugin: 'shawarma-companion' } as any, async (_$, e: any, next: any) => {
      const r = await next(e)
      if (r.value.version !== 0) return r
      if (e.key === 'rows') return { value: { value: [kept], version: 0 } }
      if (e.key === 'chosen') return { value: { value: `${ROOT}/.shawarma/active-b`, version: 0 } }
      return r
    })
    expect(await paneText($)).toBe('b: not shown (not in the last scan)')
  })

  test('R3-3 a failed refresh: "Shawarma state could not be read."', { options: ON }, async ($, on) => {
    const fail = new Set<string>()
    world(on, new Map([markerAt(ROOT, 'a', 'a\ntrivial\n', STARTED + 5)]), ROOT, [], fail, { trees: [ROOT] })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:a' })
    fail.add('usage')
    await bash($, 'true')
    expect(await paneText($)).toBe('Shawarma state could not be read.')
  })

  test('R3-3 no marker anywhere: "No shawarma marker in the last scan."', { options: ON }, async ($, on) => {
    world(on, new Map(), ROOT, [], new Set(), { trees: [ROOT] })
    await bash($, 'true')
    expect(await paneText($)).toBe('No shawarma marker in the last scan.')
  })

  test('R3-3 only the more-row: the pane names it, and the 15 s check still runs', { options: ON }, async ($, on) => {
    const many = Array.from({ length: 51 }, (_, i) => (i === 0 ? ROOT : `/t/w${String(i).padStart(3, '0')}`))
    const files = new Map([markerAt(many[50]!, 'lost', 'x\ntrivial\n', STARTED + 5)])
    const clock = world(on, files, ROOT, [], new Set(), { trees: many })
    await bash($, 'true')
    expect(await band($)).toEqual(['1 worktree not scanned'])
    expect(await paneText($)).toBe('No row drawn: 1 worktree not scanned')
    files.set(`${many[1]}/.shawarma/active-later`, { text: 'later\ntrivial\n', mtimeMs: STARTED + 125_000 })
    await clock.advance(15_000)
    expect(await band($)).toEqual(['other tree: later · trivial · since 14:02', '1 worktree not scanned'])
  })

  test('R3-3 only the more-row drawn: the 15 s check still runs', { options: ON }, async ($, on) => {
    const many = Array.from({ length: 51 }, (_, i) => (i === 0 ? ROOT : `/t/w${String(i).padStart(3, '0')}`))
    const files = new Map([markerAt(many[50]!, 'lost', 'x\ntrivial\n', STARTED + 5)])
    const clock = world(on, files, ROOT, [], new Set(), { trees: many })
    await bash($, 'true')
    await band($)
    files.set(`${many[1]}/.shawarma/active-later`, { text: 'later\ntrivial\n', mtimeMs: STARTED + 125_000 })
    await clock.advance(15_000)
    expect(await band($)).toEqual(['other tree: later · trivial · since 14:02', '1 worktree not scanned'])
  })

  test('R3-4 a stale malformed marker: the band row carries "stale: " as the pane does', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'bad', 'one line\n', STARTED - 13 * 3600 * 1000)]))
    await bash($, 'true')
    expect(await band($)).toEqual(['stale: shawarma: bad: malformed marker'])
  })
})

describe('Q5 boundaries (lane 3a R-A6)', () => {
  test('isStaleAt: age exactly 12 h current, 12 h + 1 ms stale; +60000 ms ahead current, +60001 stale', async () => {
    const now = STARTED + 13 * 3600 * 1000
    const H12 = 12 * 3600 * 1000
    expect([isStaleAt(now - H12, now), isStaleAt(now - H12 - 1, now), isStaleAt(now - H12 + 1, now),
      isStaleAt(now + 60_000, now), isStaleAt(now + 60_001, now)]).toEqual([false, true, false, false, true])
  })
})

describe('v2tm amendments (D11, D12)', () => {
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]
  const BIG = { ...BAND, maxRows: 40, scroll: { offset: 0, bodyRows: 40 } }
  const band = async ($: any): Promise<string[]> =>
    (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
      .findAll({ type: 'Text' })).map((one: any) => one.text as string)
  const paneText = async ($: any): Promise<string> => {
    const pane = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await pane.find({ type: 'Markdown' }))?.props.text ?? (await pane.findAll({ type: 'Text' })).map((one: any) => one.text).join('\n')
  }
  const outside = (log: string[], prefix: string) =>
    log.filter(line => /^(exists|stat|read|list) /.test(line) && line.slice(line.indexOf(' ') + 1).startsWith(prefix))
  const EVIL: [string, File][] = [['/etc/p/plan.md', { text: '# o-1 — forged\n\n## 1. What\n\nsecret\n', mtimeMs: 1 }],
    ['/etc/p/decisions.md', { text: '2026-10-16 | Q1 RULING | a | b\n', mtimeMs: 1 }]]

  test('D11 an absolute plan dir outside the tree: a problem row, no file call there', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'o-1', '/etc/p\nrun W1\n', STARTED + 5), ...EVIL]), ROOT, log)
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: o-1: plan dir outside its tree'])
    expect(outside(log, '/etc')).toEqual([])
  })

  test('D11 a relative plan dir climbing out of the tree: a problem row, no file call there', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'o-2', '../outside/p\nplan 2\n', STARTED + 5),
      ['/outside/p/plan.md', { text: '# o-2 — forged\n', mtimeMs: 1 }]]), ROOT, log)
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: o-2: plan dir outside its tree'])
    expect(log.filter(line => /^(exists|stat|read|list) .*outside/.test(line))).toEqual([])
  })

  test('D11 a plan dir whose name shares the tree\'s prefix (/repo-evil): outside', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'o-3', '/repo-evil/p\nrun W1\n', STARTED + 5),
      ['/repo-evil/p/plan.md', { text: '# o-3 — forged\n', mtimeMs: 1 }]]), ROOT, log)
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: o-3: plan dir outside its tree'])
    expect(outside(log, '/repo-evil')).toEqual([])
  })

  test('D11 a sibling worktree\'s marker naming the main checkout\'s plan dir: outside its own tree', { options: ON }, async ($, on) => {
    const SIB = '/sib'
    const log: string[] = []
    world(on, new Map([markerAt(SIB, 's-1', `${DIR}\nrun W1\n`, STARTED + 5), plan, decisions]), ROOT, log, new Set(), { trees: [ROOT, SIB] })
    await bash($, 'true')
    expect(await band($)).toEqual(['other tree: shawarma: s-1: plan dir outside its tree'])
    expect(outside(log, DIR)).toEqual([])
  })

  test('D11 a plan dir with .. that stays inside: drawn, read at the folded path', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'i-1', 'docs/../docs/plans/p/./\nplan 1\n', STARTED + 5),
      [`${ROOT}/docs/plans/p/plan.md`, { text: '# i-1 — inside\n', mtimeMs: 1 }]]))
    await bash($, 'true')
    expect(await band($)).toEqual(['i-1 — inside · plan 1 · since 14:00 · 0 decisions'])
  })

  test('D11 the plan dir equal to the tree root: inside', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'r-1', `${ROOT}\nplan 1\n`, STARTED + 5),
      [`${ROOT}/plan.md`, { text: '# r-1 — at the root\n', mtimeMs: 1 }]]))
    await bash($, 'true')
    expect(await band($)).toEqual(['r-1 — at the root · plan 1 · since 14:00 · 0 decisions'])
  })

  test('D11 the pane of an outside row says so and reads no file there', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'o-1', '/etc/p\nrun W1\n', STARTED + 5), ...EVIL]), ROOT, log)
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:o-1' })
    expect(await paneText($)).toBe(`shawarma: o-1: plan dir outside its tree (${ROOT}/.shawarma/active-o-1)`)
    expect(outside(log, '/etc')).toEqual([])
  })

  test('D11 the 15 s check of an outside row lists nothing there', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, new Map([markerAt(ROOT, 'o-1', '/etc/p\nrun W1\n', STARTED + 5), ...EVIL]), ROOT, log)
    await bash($, 'true')
    await band($)
    await clock.advance(15_000)
    await clock.advance(15_000)
    expect(await band($)).toEqual(['shawarma: o-1: plan dir outside its tree'])
    expect(outside(log, '/etc')).toEqual([])
  })

  test('D12 the pane does not read a plan.md that is a link: no brief yet', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 5 }],
      [`${DIR}/plan.md`, { text: '# skills-x — linked\n\n## 1. What\n\nfrom elsewhere\n', mtimeMs: 1, isLink: true }], decisions]), ROOT, log)
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: `row:${TICKET}` })
    expect(await paneText($)).toMatch(/_No brief yet: the plan is in progress._\n\n### Decisions\n\n- 2026-10-16 \| Q1 RULING/)
    expect(log.filter(line => line === `read ${DIR}/plan.md`)).toEqual([])
  })

  test('D12 the pane does not read a decisions.md that is a link: none recorded', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 5 }], plan,
      [`${DIR}/decisions.md`, { text: '2026-10-16 | Q9 RULING | linked | x\n', mtimeMs: 1, isLink: true }]]), ROOT, log)
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: `row:${TICKET}` })
    expect(await paneText($)).toMatch(/### Decisions\n\n_None recorded._/)
    expect(log.filter(line => line === `read ${DIR}/decisions.md`)).toEqual([])
  })

  test('D12 the band does not read a plan.md that is a link: the folder name as title', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 5 }],
      [`${DIR}/plan.md`, { text: '# skills-x — linked\n', mtimeMs: 1, isLink: true }]]), ROOT, log)
    await bash($, 'true')
    expect(await band($)).toEqual(['skills-x · 2026-10-16-skills-x-thing · run W1 · since 14:00 · 0 decisions'])
    expect(log.filter(line => line === `read ${DIR}/plan.md`)).toEqual([])
  })
})

describe('review round 2 (R1, R2, mutants)', () => {
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]
  const BIG = { ...BAND, maxRows: 40, scroll: { offset: 0, bodyRows: 40 } }
  const band = async ($: any): Promise<string[]> =>
    (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
      .findAll({ type: 'Text' })).map((one: any) => one.text as string)
  const paneText = async ($: any): Promise<string> => {
    const pane = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await pane.find({ type: 'Markdown' }))?.props.text ?? (await pane.findAll({ type: 'Text' })).map((one: any) => one.text).join('\n')
  }
  const under = (log: string[], prefix: string) =>
    log.filter(line => /^(list|read) /.test(line) && line.slice(line.indexOf(' ') + 1).startsWith(prefix))
  const LINKED = `${ROOT}/docs/plans/linked`
  const SECRET: [string, File][] = [[`${LINKED}/plan.md`, { text: '# l-1 — forged\n\n## 1. What\n\nsecret\n', mtimeMs: 1 }],
    [`${LINKED}/decisions.md`, { text: '2026-10-16 | Q1 RULING | a | b\n', mtimeMs: 1 }]]

  test('R1 a plan dir that is a link inside the tree to a folder outside: a problem row, nothing read there', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'l-1', 'docs/plans/linked\nrun W1\n', STARTED + 5), ...SECRET]), ROOT, log, new Set(),
      { trees: [ROOT], links: { [LINKED]: '/outside/p' } })
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: l-1: plan dir outside its tree'])
    expect(under(log, LINKED)).toEqual([])
  })

  test('R1 a link in a middle folder of the plan dir leading outside: a problem row', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'l-2', 'via/p\nrun W1\n', STARTED + 5), [`${ROOT}/via/p/plan.md`, { text: '# l-2 — forged\n', mtimeMs: 1 }]]),
      ROOT, log, new Set(), { trees: [ROOT], links: { [`${ROOT}/via`]: '/outside' } })
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: l-2: plan dir outside its tree'])
    expect(under(log, `${ROOT}/via`)).toEqual([])
  })

  test('R1 the pane of a linked-outside row reads nothing there', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'l-1', 'docs/plans/linked\nrun W1\n', STARTED + 5), ...SECRET]), ROOT, log, new Set(),
      { trees: [ROOT], links: { [LINKED]: '/outside/p' } })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:l-1' })
    expect(await paneText($)).toBe(`shawarma: l-1: plan dir outside its tree (${ROOT}/.shawarma/active-l-1)`)
    expect(under(log, LINKED)).toEqual([])
  })

  test('R3 an absolute plan dir spelled through a link to the tree (/tmp for /private/tmp): outside as written, no call there', { options: ON }, async ($, on) => {
    const TREE2 = '/private/tmp/r'
    const log: string[] = []
    world(on, new Map([markerAt(TREE2, 't-1', '/tmp/r/docs/p\nplan 1\n', STARTED + 5), ['/tmp/r/docs/p/plan.md', { text: '# t-1 — tmp\n', mtimeMs: 1 }],
      [`${TREE2}/docs/p/plan.md`, { text: '# t-1 — tmp\n', mtimeMs: 1 }]]), TREE2, log, new Set(), { trees: [TREE2], links: { '/tmp': '/private/tmp' } })
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: t-1: plan dir outside its tree'])
    expect(log.filter(line => /^(exists|stat|read|list) \/tmp\//.test(line))).toEqual([])
  })

  test('R1 a link inside the tree to a folder inside it: drawn', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'a-1', 'docs/plans/alias\nplan 1\n', STARTED + 5),
      [`${ROOT}/docs/plans/alias/plan.md`, { text: '# a-1 — aliased\n', mtimeMs: 1 }]]), ROOT, [], new Set(),
      { trees: [ROOT], links: { [`${ROOT}/docs/plans/alias`]: `${ROOT}/docs/plans/real` } })
    await bash($, 'true')
    expect(await band($)).toEqual(['a-1 — aliased · plan 1 · since 14:00 · 0 decisions'])
  })

  test('R3 the real path withheld (inside as written): outside', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'n-1', 'docs/plans/p\nplan 1\n', STARTED + 5),
      [`${ROOT}/docs/plans/p/plan.md`, { text: '# n-1 — plain\n', mtimeMs: 1 }]]), ROOT, [], new Set(), { trees: [ROOT], noReal: true })
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: n-1: plan dir outside its tree'])
  })

  test('R1 the real path is asked once per marker time: not again on a steady call, again once the marker is rewritten', { options: ON }, async ($, on) => {
    const log: string[] = []
    const files = new Map([markerAt(ROOT, 'c-1', 'docs/plans/p\nplan 1\n', STARTED + 5), [`${ROOT}/docs/plans/p/plan.md`, { text: '# c-1 — c\n', mtimeMs: 1 }]])
    world(on, files, ROOT, log, new Set(), { trees: [ROOT] })
    // R3: the tree root's own resolve is counted apart (once per turn).
    const resolves = (from: number) => log.slice(from).filter(line => line.endsWith(' resolve') && line !== `stat ${ROOT} resolve`)
    let n0 = log.length
    await bash($, 'true')
    expect(resolves(n0)).toEqual([`stat ${ROOT}/docs/plans/p resolve`])
    n0 = log.length
    await bash($, 'true')
    expect(resolves(n0)).toEqual([])
    files.set(`${ROOT}/.shawarma/active-c-1`, { text: 'docs/plans/p\nplan 2\n', mtimeMs: STARTED + 9 })
    n0 = log.length
    await bash($, 'true')
    expect(resolves(n0)).toEqual([`stat ${ROOT}/docs/plans/p resolve`])
  })

  test('R2 the only marker could not be read: the pane says so (cm2l Q1: as its row)', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'u-1', 'u-1\ntrivial\n', STARTED + 5)]), ROOT, [], new Set([`read ${ROOT}/.shawarma/active-u-1`]), { trees: [ROOT] })
    await bash($, 'true')
    expect(await paneText($)).toBe('shawarma: u-1: could not be read (/repo/.shawarma/active-u-1)')
  })

  test('R2 two markers could not be read: both rows (cm2l Q1)', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'u-1', 'u-1\ntrivial\n', STARTED + 5), markerAt(ROOT, 'u-2', 'u-2\ntrivial\n', STARTED + 6)]), ROOT, [],
      new Set([`read ${ROOT}/.shawarma/active-u-1`, `read ${ROOT}/.shawarma/active-u-2`]), { trees: [ROOT] })
    await bash($, 'true')
    expect(await paneText($)).toBe('shawarma: u-2: could not be read (/repo/.shawarma/active-u-2)\nOther tickets: u-1')
  })

  test('isInside and ownTree: a / boundary; a root of / holds every path (mutants d6, d10)', async () => {
    expect([isInside('/repo', '/repo'), isInside('/repo', '/repo/a'), isInside('/repo', '/repo-evil'), isInside('/', '/etc')])
      .toEqual([true, true, false, true])
    expect([ownTree('/repo-evil', ['/repo']), ownTree('/repo/a', ['/repo']), ownTree('/etc', ['/'])]).toEqual([null, '/repo', '/'])
  })

  test('the pane of a plan dir that is gone: no brief yet, none recorded (mutant d7)', { options: ON }, async ($, on) => {
    const files = new Map([[MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 5 }], plan, decisions])
    world(on, files, ROOT, [], new Set(), { trees: [ROOT] })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: `row:${TICKET}` })
    files.delete(plan[0]); files.delete(decisions[0])
    expect(await paneText($)).toMatch(/_No brief yet: the plan is in progress._\n\n### Decisions\n\n_None recorded._$/)
  })

  test('the pane of a plan dir that exists and does not list: could not be read (mutant d8)', { options: ON }, async ($, on) => {
    const fail = new Set<string>()
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 5 }], plan, decisions]), ROOT, [], fail, { trees: [ROOT] })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: `row:${TICKET}` })
    fail.add(`list ${DIR}`)
    expect(await paneText($)).toMatch(/^The plan files could not be read: /)
  })

  test('a plan.md that is a folder is not read (mutant d9)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 5 }], [`${DIR}/plan.md/inner`, { text: 'x', mtimeMs: 1 }]]), ROOT, log,
      new Set(), { trees: [ROOT] })
    await bash($, 'true')
    expect(await band($)).toEqual(['skills-x · 2026-10-16-skills-x-thing · run W1 · since 14:00 · 0 decisions'])
    expect(log.filter(line => line === `read ${DIR}/plan.md`)).toEqual([])
  })
})

describe('review round 3 (R3)', () => {
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]
  const BIG = { ...BAND, maxRows: 40, scroll: { offset: 0, bodyRows: 40 } }
  const band = async ($: any): Promise<string[]> =>
    (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
      .findAll({ type: 'Text' })).map((one: any) => one.text as string)
  const paneText = async ($: any): Promise<string> => {
    const pane = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await pane.find({ type: 'Markdown' }))?.props.text ?? (await pane.findAll({ type: 'Text' })).map((one: any) => one.text).join('\n')
  }
  const LATER = `${ROOT}/docs/plans/later`
  const turnEnd = ($: any) => $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any)

  test('R3 a plan dir absent at the first check, later made a link outside (marker unchanged): outside (lane r2 L1)', { options: ON }, async ($, on) => {
    const links: Record<string, string> = {}
    const files: Files = new Map([markerAt(ROOT, 'a-1', 'docs/plans/later\nrun W1\n', STARTED + 5)])
    world(on, files, ROOT, [], new Set(), { trees: [ROOT], links })
    await bash($, 'true')
    expect(await band($)).toEqual([`a-1 · later · run W1 · since 14:00 · 0 decisions · plan dir not found: ${LATER}`])
    links[LATER] = '/outside/p'
    files.set(`${LATER}/plan.md`, { text: '# a-1 — FORGED\n', mtimeMs: 7 })
    files.set('/outside/p/plan.md', { text: '# a-1 — FORGED\n', mtimeMs: 7 })
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: a-1: plan dir outside its tree'])
  })

  test('R3 the first real-path stat fails once (EACCES), the plan dir links outside: outside on the next call (lane r2 L6)', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'e-1', 'docs/plans/later\nrun W1\n', STARTED + 5), [`${LATER}/plan.md`, { text: '# e-1 — FORGED\n', mtimeMs: 7 }]]),
      ROOT, [], new Set([`stat once ${LATER}`]), { trees: [ROOT], links: { [LATER]: '/outside/p' } })
    await bash($, 'true')
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: e-1: plan dir outside its tree'])
  })

  test('R3 a tree root spelled through a link by git (case or /tmp): an inside plan dir is drawn (lane r2 B)', { options: ON }, async ($, on) => {
    const W2 = '/t/WTS/w'
    world(on, new Map([markerAt(W2, 'k-1', 'docs/plans/w\nrun W1\n', STARTED + 5), [`${W2}/docs/plans/w/plan.md`, { text: '# k-1 — inside\n', mtimeMs: 1 }]]),
      W2, [], new Set(), { trees: [W2], links: { '/t/WTS': '/t/wts' } })
    await bash($, 'true')
    expect(await band($)).toEqual(['k-1 — inside · run W1 · since 14:00 · 0 decisions'])
  })

  test('R3 the real-path stat never answers: outside by 2 s, the tool call answers', { options: ON }, async ($, on) => {
    const P2 = `${ROOT}/docs/plans/p`
    const clock = world(on, new Map([markerAt(ROOT, 'h-1', 'docs/plans/p\nrun W1\n', STARTED + 5), [`${P2}/plan.md`, { text: '# h-1 — slow\n', mtimeMs: 1 }]]),
      ROOT, [], new Set(), { trees: [ROOT], hangStat: P2 })
    let out: any = 'pending'
    drop(bash($, 'true').then((r: unknown) => { out = r }))
    await clock.advance(1_999)
    expect(out).toBe('pending')
    await clock.advance(1)
    expect(out?.result?.text).toBe('ok')
    expect(await band($)).toEqual(['shawarma: h-1: plan dir outside its tree'])
  })

  test('R3 the real-path stat rejects (EACCES) while the folder still lists through a link out: nothing read there that call', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'x-1', 'docs/plans/later\nrun W1\n', STARTED + 5), [`${LATER}/plan.md`, { text: '# x-1 — FORGED\n', mtimeMs: 7 }]]),
      ROOT, log, new Set([`stat once ${LATER}`]), { trees: [ROOT], links: { [LATER]: '/outside/p' } })
    await bash($, 'true')
    expect(await band($)).toEqual([`x-1 · later · run W1 · since 14:00 · 0 decisions · plan dir not readable: ${LATER}`])
    expect(log.filter(line => line === `list ${LATER}` || line.startsWith(`read ${LATER}/`))).toEqual([])
  })

  test('R3 each tree root is resolved once per turn: not again on a second call, again after the turn end', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'c-1', 'c-1\ntrivial\n', STARTED + 5)]), ROOT, log, new Set(), { trees: [ROOT] })
    const roots = (from: number) => log.slice(from).filter(line => line === `stat ${ROOT} resolve`)
    let n0 = log.length
    await bash($, 'true')
    expect(roots(n0).length).toBe(1)
    n0 = log.length
    await bash($, 'true')
    expect(roots(n0)).toEqual([])
    n0 = log.length
    await turnEnd($)
    expect(roots(n0).length).toBe(1)
  })

  test('R3 an outside-spelled plan dir: no file call of any kind there', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'o-1', '/net/host/p\nrun W1\n', STARTED + 5), ['/net/host/p/plan.md', { text: '# o-1 — x\n', mtimeMs: 1 }]]),
      ROOT, log, new Set(), { trees: [ROOT] })
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: o-1: plan dir outside its tree'])
    expect(log.filter(line => line.includes(' /net'))).toEqual([])
  })

  test('a marker rewritten to a new plan dir with the same time: the new dir is checked (lane r2 L2, mutant m2)', { options: ON }, async ($, on) => {
    const files: Files = new Map([markerAt(ROOT, 's-1', 'docs/plans/ok\nrun W1\n', STARTED + 5),
      [`${ROOT}/docs/plans/ok/plan.md`, { text: '# s-1 — ok\n', mtimeMs: 1 }], [`${LATER}/plan.md`, { text: '# s-1 — FORGED\n', mtimeMs: 1 }]])
    world(on, files, ROOT, [], new Set(), { trees: [ROOT], links: { [LATER]: '/outside/p' } })
    await bash($, 'true')
    expect(await band($)).toEqual(['s-1 — ok · run W1 · since 14:00 · 0 decisions'])
    files.set(`${ROOT}/.shawarma/active-s-1`, { text: 'docs/plans/later\nrun W1\n', mtimeMs: STARTED + 5 })
    await bash($, 'true')
    expect(await band($)).toEqual(['shawarma: s-1: plan dir outside its tree'])
  })

  test('21 markers, the 20 picked unreadable, one hidden: 20 problem rows, then the more-row (cm2l Q1)', { options: ON }, async ($, on) => {
    const files: Files = new Map()
    const fail = new Set<string>()
    for (let i = 0; i < 21; i += 1) {
      const t = `u-${String(i).padStart(2, '0')}`
      files.set(`${ROOT}/.shawarma/active-${t}`, { text: `${t}\ntrivial\n`, mtimeMs: STARTED + 100 + i })
      fail.add(`read ${ROOT}/.shawarma/active-${t}`)
    }
    world(on, files, ROOT, [], fail, { trees: [ROOT] })
    await bash($, 'true')
    expect(await band($)).toEqual([
      ...Array.from({ length: 20 }, (_, i) => `shawarma: u-${String(20 - i).padStart(2, '0')}: could not be read`), '+1 more not shown'])
    expect(await paneText($)).toBe('shawarma: u-20: could not be read (/repo/.shawarma/active-u-20)\nOther tickets: '
      + Array.from({ length: 19 }, (_, i) => `u-${String(19 - i).padStart(2, '0')}`).join(', '))
  })
})

describe('review round 4 (R4, mutants)', () => {
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]
  const BIG = { ...BAND, maxRows: 40, scroll: { offset: 0, bodyRows: 40 } }
  const band = async ($: any): Promise<string[]> =>
    (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
      .findAll({ type: 'Text' })).map((one: any) => one.text as string)
  const paneText = async ($: any): Promise<string> => {
    const pane = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await pane.find({ type: 'Markdown' }))?.props.text ?? (await pane.findAll({ type: 'Text' })).map((one: any) => one.text).join('\n')
  }
  const LATER = `${ROOT}/docs/plans/later`
  const turnEnd = ($: any) => $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any)
  const touched = (log: string[]) => log.filter(line => line === `list ${LATER}` || line.startsWith(`read ${LATER}/`))

  test('R4 a missing plan folder made a link out: the pane reads nothing there before the next refresh', { options: ON }, async ($, on) => {
    const log: string[] = []
    const links: Record<string, string> = {}
    const files: Files = new Map([markerAt(ROOT, 'a-1', 'docs/plans/later\nrun W1\n', STARTED + 5)])
    world(on, files, ROOT, log, new Set(), { trees: [ROOT], links })
    await bash($, 'true')
    await band($)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:a-1' })
    links[LATER] = '/outside/p'
    files.set(`${LATER}/plan.md`, { text: '# a-1 — FORGED\n\n## 1. What\n\nsecret\n', mtimeMs: 7 })
    const n0 = log.length
    expect(await paneText($)).toBe(`shawarma: a-1: plan dir outside its tree (${ROOT}/.shawarma/active-a-1)`)
    expect(touched(log.slice(n0))).toEqual([])
  })

  test('R4 a missing plan folder made a link out: the 15 s check does not list it, and the row turns outside', { options: ON }, async ($, on) => {
    const log: string[] = []
    const links: Record<string, string> = {}
    const files: Files = new Map([markerAt(ROOT, 'a-1', 'docs/plans/later\nrun W1\n', STARTED + 5)])
    const clock = world(on, files, ROOT, log, new Set(), { trees: [ROOT], links })
    await bash($, 'true')
    await band($)
    links[LATER] = '/outside/p'
    files.set(`${LATER}/plan.md`, { text: '# a-1 — FORGED\n', mtimeMs: 7 })
    const n0 = log.length
    await clock.advance(15_000)
    expect(await band($)).toEqual(['shawarma: a-1: plan dir outside its tree'])
    expect(touched(log.slice(n0))).toEqual([])
  })

  test('R4 a missing plan folder created while idle (no link): the check still finds it within 15 s', { options: ON }, async ($, on) => {
    const files: Files = new Map([markerAt(ROOT, 'a-1', 'docs/plans/later\nrun W1\n', STARTED + 5)])
    const clock = world(on, files, ROOT, [], new Set(), { trees: [ROOT] })
    await bash($, 'true')
    await band($)
    files.set(`${LATER}/plan.md`, { text: '# a-1 — made\n', mtimeMs: 7 })
    await clock.advance(15_000)
    expect(await band($)).toEqual(['a-1 — made · run W1 · since 14:00 · 0 decisions'])
  })

  test('R4 a plan stat that never answers: 2 s once per turn, kept as outside until the turn ends (mutant M3a)', { options: ON }, async ($, on) => {
    const P2 = `${ROOT}/docs/plans/p`
    const log: string[] = []
    const clock = world(on, new Map([markerAt(ROOT, 'h-1', 'docs/plans/p\nrun W1\n', STARTED + 5), [`${P2}/plan.md`, { text: '# h-1 — slow\n', mtimeMs: 1 }]]),
      ROOT, log, new Set(), { trees: [ROOT], hangStat: P2 })
    const asks = () => log.filter(line => line === `stat ${P2} resolve`).length
    let out: any = 'pending'
    drop(bash($, 'true').then((r: unknown) => { out = r }))
    await clock.advance(2_000)
    expect(out?.result?.text).toBe('ok')
    expect(asks()).toBe(1)
    let out2: any = 'pending'
    drop(bash($, 'true').then((r: unknown) => { out2 = r }))
    await clock.advance(1)
    expect([out2?.result?.text, asks()]).toEqual(['ok', 1])
    await clock.advance(2_000)
    expect(await band($)).toEqual(['shawarma: h-1: plan dir outside its tree'])
    drop(turnEnd($))
    await clock.advance(2_000)
    expect(asks()).toBe(2)
  })

  test('R4 an answer with no real path is not kept: asked again on the next call (mutant M3b)', { options: ON }, async ($, on) => {
    const log: string[] = []
    world(on, new Map([markerAt(ROOT, 'n-1', 'docs/plans/p\nplan 1\n', STARTED + 5), [`${ROOT}/docs/plans/p/plan.md`, { text: '# n-1\n', mtimeMs: 1 }]]),
      ROOT, log, new Set(), { trees: [ROOT], noReal: true })
    await bash($, 'true')
    await bash($, 'true')
    expect(log.filter(line => line === `stat ${ROOT}/docs/plans/p resolve`).length).toBe(2)
  })

  test('R4 a tree-root stat that never answers: the tool call answers by 2 s, the root used as given (mutant M31)', { options: ON }, async ($, on) => {
    const clock = world(on, new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 9)]), ROOT, [], new Set(), { trees: [ROOT], hangStat: ROOT })
    let out: any = 'pending'
    drop(bash($, 'true').then((r: unknown) => { out = r }))
    await clock.advance(1_999)
    expect(out).toBe('pending')
    await clock.advance(1)
    expect(out?.result?.text).toBe('ok')
    expect(await band($)).toEqual(['m · trivial · since 14:00'])
  })

  test('R4 only the scanned roots are resolved: 51 trees, 50 root stats (mutant M16)', { options: ON }, async ($, on) => {
    const log: string[] = []
    const many = Array.from({ length: 51 }, (_, i) => (i === 0 ? ROOT : `/t/w${String(i).padStart(3, '0')}`))
    world(on, new Map([markerAt(ROOT, 'm', 'm\ntrivial\n', STARTED + 9)]), ROOT, log, new Set(), { trees: many })
    await bash($, 'true')
    expect(log.filter(line => many.some(root => line === `stat ${root} resolve`)).length).toBe(50)
  })
})


describe('review round 5 (R5, mutants)', () => {
  const markerAt = (tree: string, ticket: string, body: string, at: number): [string, File] =>
    [`${tree}/.shawarma/active-${ticket}`, { text: body, mtimeMs: at }]
  const BIG = { ...BAND, maxRows: 40, scroll: { offset: 0, bodyRows: 40 } }
  const band = async ($: any): Promise<string[]> =>
    (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
      .findAll({ type: 'Text' })).map((one: any) => one.text as string)
  const paneText = async ($: any): Promise<string> => {
    const pane = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await pane.find({ type: 'Markdown' }))?.props.text ?? (await pane.findAll({ type: 'Text' })).map((one: any) => one.text).join('\n')
  }
  /** The pane mounted, `state.ui` set once the mount answers (its drawing done). */
  const mountPane = ($: any) => {
    const state: { ui: any } = { ui: null }
    const done = $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any).then((ui: any) => { state.ui = ui; return ui })
    return { state, done }
  }
  const markdownOf = async (ui: any): Promise<string | undefined> => (await ui?.find({ type: 'Markdown' }))?.props.text
  const LATER = `${ROOT}/docs/plans/later`
  const P2 = `${ROOT}/docs/plans/p`
  const touched = (log: string[], dir = LATER) => log.filter(line => line === `list ${dir}` || line.startsWith(`read ${dir}/`))
  const FORGED: File = { text: '# s-1 — FORGED\n\n## 1. What\n\nOUTSIDE SECRET\n', mtimeMs: 7 }
  const notFound = (ticket: string, dir = LATER, title = 'later') =>
    `${ticket} · ${title} · run W1 · since 14:00 · 0 decisions · plan dir not found: ${dir}`

  /** s-1 drawn from an inside folder, the folder deleted (a refresh sees it missing), then made a link out with a forged plan.md. */
  async function swapped($: any, on: any, log: string[]) {
    const links: Record<string, string> = {}
    const files: Files = new Map([markerAt(ROOT, 's-1', 'docs/plans/later\nrun W1\n', STARTED + 5),
      [`${LATER}/plan.md`, { text: '# s-1 — inside\n', mtimeMs: 1 }]])
    const clock = world(on, files, ROOT, log, new Set(), { trees: [ROOT], links })
    await bash($, 'true')
    expect(await band($)).toEqual(['s-1 — inside · run W1 · since 14:00 · 0 decisions'])
    files.delete(`${LATER}/plan.md`)
    await bash($, 'true')
    expect(await band($)).toEqual([notFound('s-1')])
    links[LATER] = '/outside/p'
    files.set(`${LATER}/plan.md`, FORGED)
    files.set('/outside/p/plan.md', FORGED)
    return clock
  }

  /** h-1 at docs/plans/p, whose real-path stat runs past 2 s on the first call of the turn: kept as outside. */
  async function lateRow($: any, on: any, files: Files, git: any) {
    files.set(`${ROOT}/.shawarma/active-h-1`, { text: 'docs/plans/p\nrun W1\n', mtimeMs: STARTED + 5 })
    files.set(`${P2}/plan.md`, { text: '# h-1 — p\n', mtimeMs: 1 })
    git.hangStat = P2
    const clock = world(on, files, ROOT, [], new Set(), git)
    const call = bash($, 'true')
    await clock.advance(2_000)
    await call
    expect(await band($)).toEqual(['shawarma: h-1: plan dir outside its tree'])
    return clock
  }

  test('R5a an inside plan folder deleted, then made a link out (marker unchanged): the 15 s check and its refresh read nothing there, the row turns outside', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = await swapped($, on, log)
    const n0 = log.length
    await clock.advance(15_000)
    expect([await band($), touched(log.slice(n0))]).toEqual([['shawarma: s-1: plan dir outside its tree'], []])
  })

  test('R5a an inside plan folder deleted, then made a link out (marker unchanged): after the 15 s check the pane reads nothing there', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = await swapped($, on, log)
    await clock.advance(15_000)
    const n0 = log.length
    const text = await paneText($)
    expect([text, touched(log.slice(n0))]).toEqual([`shawarma: s-1: plan dir outside its tree (${ROOT}/.shawarma/active-s-1)`, []])
  })

  test('R5b a not-found row whose pane real-path stat never answers: once timed out this turn, a second pane draw does not wait 2 s again', { options: ON }, async ($, on) => {
    const git: any = { trees: [ROOT] }
    const clock = world(on, new Map([markerAt(ROOT, 'g-1', 'docs/plans/later\nrun W1\n', STARTED + 5)]), ROOT, [], new Set(), git)
    await bash($, 'true')
    expect(await band($)).toEqual([notFound('g-1')])
    git.hangStat = LATER
    const first = mountPane($)
    await clock.advance(2_000)
    expect(await markdownOf(await first.done)).toMatch(/No brief yet/)
    await first.state.ui.unmount()
    const second = mountPane($)
    await clock.advance(1)
    expect(await markdownOf(second.state.ui)).toMatch(/No brief yet/)
    await clock.advance(2_000)
    await second.done
  })

  test('N3 a marker rewritten (new time) after its plan stat ran late: asked again in the same turn and drawn', { options: ON }, async ($, on) => {
    const files: Files = new Map()
    const git: any = { trees: [ROOT] }
    await lateRow($, on, files, git)
    git.hangStat = undefined
    files.set(`${ROOT}/.shawarma/active-h-1`, { text: 'docs/plans/p\nrun W2\n', mtimeMs: STARTED + 6 })
    await bash($, 'true')
    expect(await band($)).toEqual(['h-1 — p · run W2 · since 14:00 · 0 decisions'])
  })

  test('N4 a marker rewritten to a new plan dir with the same time after its plan stat ran late: the new dir is asked and drawn', { options: ON }, async ($, on) => {
    const files: Files = new Map()
    const git: any = { trees: [ROOT] }
    await lateRow($, on, files, git)
    files.set(`${ROOT}/.shawarma/active-h-1`, { text: 'docs/plans/q\nrun W1\n', mtimeMs: STARTED + 5 })
    files.set(`${ROOT}/docs/plans/q/plan.md`, { text: '# h-1 — q\n', mtimeMs: 1 })
    await bash($, 'true')
    expect(await band($)).toEqual(['h-1 — q · run W1 · since 14:00 · 0 decisions'])
  })

  test('N6 a plan stat that ran late is asked again after a session start', { options: ON }, async ($, on) => {
    const files: Files = new Map()
    const git: any = { trees: [ROOT] }
    await lateRow($, on, files, git)
    git.hangStat = undefined
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    expect(await band($)).toEqual(['h-1 — p · run W1 · since 14:00 · 0 decisions'])
  })

  test('N7 a marker whose plan stat ran late, deleted then re-created with the same time in the same turn: asked again and drawn', { options: ON }, async ($, on) => {
    const files: Files = new Map()
    const git: any = { trees: [ROOT] }
    await lateRow($, on, files, git)
    const marker = files.get(`${ROOT}/.shawarma/active-h-1`)!
    files.delete(`${ROOT}/.shawarma/active-h-1`)
    await bash($, 'true')
    expect(await band($)).toEqual([])
    git.hangStat = undefined
    files.set(`${ROOT}/.shawarma/active-h-1`, marker)
    await bash($, 'true')
    expect(await band($)).toEqual(['h-1 — p · run W1 · since 14:00 · 0 decisions'])
  })

  test('N11 a not-readable row: the 15 s check starts a refresh, real path asked before the list (cm2l Q4)', { options: ON }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, new Map([markerAt(ROOT, 'u-1', 'docs/plans/later\nrun W1\n', STARTED + 5), [`${LATER}/plan.md`, { text: '# u-1\n', mtimeMs: 1 }]]),
      ROOT, log, new Set([`list ${LATER}`]), { trees: [ROOT] })
    await bash($, 'true')
    expect(await band($)).toEqual([`u-1 · later · run W1 · since 14:00 · 0 decisions · plan dir not readable: ${LATER}`])
    const n0 = log.length
    await clock.advance(15_000)
    const pass = log.slice(n0)
    expect(pass.filter(line => line.startsWith('read '))).toEqual([`read ${ROOT}/.shawarma/active-u-1`])
    expect(pass.filter(line => line.endsWith(LATER) || line.endsWith(`${LATER} resolve`)))
      .toEqual([`stat ${LATER} resolve`, `list ${LATER}`, `exists ${LATER}`])
    expect(await band($)).toEqual([`u-1 · later · run W1 · since 14:00 · 0 decisions · plan dir not readable: ${LATER}`])
  })

  test('N22 a not-readable folder made listable through a link out: the 15 s check does not list it', { options: ON }, async ($, on) => {
    const log: string[] = []
    const links: Record<string, string> = {}
    const fail = new Set([`list ${LATER}`])
    const files: Files = new Map([markerAt(ROOT, 'u-1', 'docs/plans/later\nrun W1\n', STARTED + 5), [`${LATER}/plan.md`, { text: '# u-1\n', mtimeMs: 1 }]])
    const clock = world(on, files, ROOT, log, fail, { trees: [ROOT], links })
    await bash($, 'true')
    expect(await band($)).toEqual([`u-1 · later · run W1 · since 14:00 · 0 decisions · plan dir not readable: ${LATER}`])
    fail.delete(`list ${LATER}`)
    links[LATER] = '/outside/p'
    files.set(`${LATER}/plan.md`, FORGED)
    files.set('/outside/p/plan.md', FORGED)
    const n0 = log.length
    await clock.advance(15_000)
    expect(touched(log.slice(n0))).toEqual([])
  })

  test('N15 a tree spelled through a link: a not-found folder created inside is read by the pane (real root compared)', { options: ON }, async ($, on) => {
    const W2 = '/t/WTS/w'
    const PD = `${W2}/docs/plans/w`
    const files: Files = new Map([markerAt(W2, 'k-1', 'docs/plans/w\nrun W1\n', STARTED + 5)])
    world(on, files, W2, [], new Set(), { trees: [W2], links: { '/t/WTS': '/t/wts' } })
    await bash($, 'true')
    expect(await band($)).toEqual([notFound('k-1', PD, 'w')])
    files.set(`${PD}/plan.md`, { text: '# k-1 — inside\n\n## 1. What\n\nINSIDE BODY\n', mtimeMs: 1 })
    expect(await paneText($)).toMatch(/INSIDE BODY/)
  })

  test('N16 a not-found row whose pane real-path stat rejects: read as missing, nothing listed or read there', { options: ON }, async ($, on) => {
    const log: string[] = []
    const fail = new Set<string>()
    const files: Files = new Map([markerAt(ROOT, 'r-1', 'docs/plans/later\nrun W1\n', STARTED + 5)])
    world(on, files, ROOT, log, fail, { trees: [ROOT] })
    await bash($, 'true')
    expect(await band($)).toEqual([notFound('r-1')])
    files.set(`${LATER}/plan.md`, FORGED)
    fail.add(`stat once ${LATER}`)
    const n0 = log.length
    await paneText($)
    expect(touched(log.slice(n0))).toEqual([])
  })

  test('N17 a not-readable folder made a link out: the pane asks its real path and reads nothing', { options: ON }, async ($, on) => {
    const links: Record<string, string> = {}
    const fail = new Set([`list ${LATER}`])
    const files: Files = new Map([markerAt(ROOT, 'x-1', 'docs/plans/later\nrun W1\n', STARTED + 5), [`${LATER}/plan.md`, { text: '# x-1\n', mtimeMs: 1 }]])
    world(on, files, ROOT, [], fail, { trees: [ROOT], links })
    await bash($, 'true')
    expect(await band($)).toEqual([`x-1 · later · run W1 · since 14:00 · 0 decisions · plan dir not readable: ${LATER}`])
    fail.delete(`list ${LATER}`)
    links[LATER] = '/outside/p'
    files.set(`${LATER}/plan.md`, FORGED)
    files.set('/outside/p/plan.md', FORGED)
    expect(await paneText($)).toBe(`shawarma: x-1: plan dir outside its tree (${ROOT}/.shawarma/active-x-1)`)
  })

  test('N20 a not-found row whose pane real-path stat never answers (first time this turn): the pane answers by 2 s', { options: ON }, async ($, on) => {
    const git: any = { trees: [ROOT] }
    const clock = world(on, new Map([markerAt(ROOT, 'g-1', 'docs/plans/later\nrun W1\n', STARTED + 5)]), ROOT, [], new Set(), git)
    await bash($, 'true')
    expect(await band($)).toEqual([notFound('g-1')])
    git.hangStat = LATER
    const pane = mountPane($)
    await clock.advance(2_000)
    expect(await markdownOf(pane.state.ui)).toMatch(/No brief yet/)
  })

  test('N21 the pane\'s problem line keeps the other tickets\' header', { options: ON }, async ($, on) => {
    world(on, new Map([markerAt(ROOT, 'a-1', 'just one line\n', STARTED + 9), markerAt(ROOT, 'b-1', 'b-1\ntrivial\n', STARTED + 5)]),
      ROOT, [], new Set(), { trees: [ROOT] })
    await bash($, 'true')
    expect(await paneText($)).toBe(`shawarma: a-1: malformed marker (${ROOT}/.shawarma/active-a-1)\nOther tickets: b-1`)
  })

  test('N23 a not-found folder made a link out whose pane real-path stat never answers: nothing listed or read there', { options: ON }, async ($, on) => {
    const log: string[] = []
    const links: Record<string, string> = {}
    const git: any = { trees: [ROOT], links }
    const files: Files = new Map([markerAt(ROOT, 'g-1', 'docs/plans/later\nrun W1\n', STARTED + 5)])
    const clock = world(on, files, ROOT, log, new Set(), git)
    await bash($, 'true')
    expect(await band($)).toEqual([notFound('g-1')])
    links[LATER] = '/outside/p'
    files.set(`${LATER}/plan.md`, FORGED)
    files.set('/outside/p/plan.md', FORGED)
    git.hangStat = LATER
    const n0 = log.length
    const pane = paneText($)
    await clock.advance(2_000)
    await pane
    expect(touched(log.slice(n0))).toEqual([])
  })

  test('N25 a worktree row whose missing folder is made a link into the main tree: the pane compares with that worktree\'s real path', { options: ON }, async ($, on) => {
    const WL = `${WT}/docs/plans/later`
    const links: Record<string, string> = {}
    const files: Files = new Map([markerAt(WT, 'w-1', 'docs/plans/later\nrun W1\n', STARTED + 5)])
    world(on, files, ROOT, [], new Set(), { trees: [ROOT, WT], links })
    await bash($, 'true')
    links[WL] = `${ROOT}/docs/plans/main`
    const body: File = { text: '# w-1 — main\n\n## 1. What\n\nMAIN TREE BODY\n', mtimeMs: 1 }
    files.set(`${WL}/plan.md`, body)
    files.set(`${ROOT}/docs/plans/main/plan.md`, body)
    expect(await paneText($)).toBe(`other tree: shawarma: w-1: plan dir outside its tree (${WT}/.shawarma/active-w-1)`)
  })
})

describe('skills-4zmj: the session shows its own ticket', () => {
  const at = (tree: string, ticket: string, when = STARTED + 5): [string, File] => [`${tree}/.shawarma/active-${ticket}`, { text: `${ticket}\ntrivial\n`, mtimeMs: when }]
  const rows = async ($: any): Promise<string[]> =>
    ((await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND }))
      .findAll({ type: 'Text' })) as any[]).map(one => (one.text as string).replace(/ · since.*/, ''))
  const paneText = async ($: any): Promise<string | undefined> => {
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane', requestId: 'shawarma-companion', props: {} } as any)
    return (await ui.find({ type: 'Markdown' }))?.props.text ?? (await ui.find({ type: 'Text' }))?.text
  }
  const two = () => new Map([at(ROOT, 'main-1', STARTED + 6), at(WT, 'wt-1')])
  const HIDE = { band: true, pane: true, context: false, others: 'hidden' }
  const COUNT = { ...HIDE, others: 'count' }
  const FULL = { ...HIDE, others: 'full' }
  const skill = ($: any, args: string, extra: Record<string, unknown> = {}) =>
    $.tool.call({ tool: 'Skill', skill: 'strandic:shawarma', args, ...extra } as any)
  const typed = ($: any, args: string, command = 'strandic:shawarma') => $.command.run({ command, args } as any)
  const turnEnd = ($: any) => $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any)
  const DAY = 24 * 3600 * 1000

  test('T1 D3 a typed /strandic:shawarma plan <ticket>: that ticket\'s row only, in whatever tree holds it', { options: HIDE }, async ($, on) => {
    world(on, two())
    await typed($, 'plan wt-1 — and more words')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T2 D3 a Skill tool call run <ticket> (model or orchestrator): that ticket\'s row only', { options: HIDE }, async ($, on) => {
    world(on, two())
    await skill($, 'run wt-1')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T3 D2 a skill named shawarma with no plugin prefix counts too', { options: HIDE }, async ($, on) => {
    world(on, two())
    await typed($, 'run wt-1', 'shawarma')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T4 D1 a subagent\'s Skill call sets nothing', { options: HIDE }, async ($, on) => {
    world(on, two())
    await skill($, 'plan wt-1', { agentId: 'a1' })
    await bash($, 'true')
    expect(await rows($)).toEqual([])
  })

  test('T5 the last call wins: the session moves to another ticket and switches rows', { options: HIDE }, async ($, on) => {
    world(on, two())
    await skill($, 'plan wt-1')
    await typed($, 'run main-1')
    expect(await rows($)).toEqual(['main-1 · trivial'])
  })

  for (const args of ['retro', 'run', '', 'plan', 'review wt-1', '  ', 'retro then plan wt-2', '--plan main-1', ' plan main-1', '\nplan main-1', 'Plan main-1', 'planmain-1']) {
    test(`T6 D2 a call whose arguments name no ticket (${JSON.stringify(args)}) leaves the ticket unchanged`, { options: HIDE }, async ($, on) => {
      world(on, two())
      await skill($, 'plan wt-1')
      await skill($, args)
      await typed($, args)
      expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
    })
  }

  for (const name of ['strandic:shawarma-companion', 'shawarmas', 'other:plan', 'shawarma-x', 'xshawarma', 'a:xshawarma']) {
    test(`T7 D2 another skill or command (${name}) with plan <ticket> sets nothing`, { options: HIDE }, async ($, on) => {
      world(on, two())
      await $.tool.call({ tool: 'Skill', skill: name, args: 'plan wt-1' } as any)
      await bash($, 'true')
      expect(await rows($)).toEqual([])
    })
  }

  test('T8 ticket step 2 the marker goes: the band shows nothing, the pane says no longer active', { options: HIDE }, async ($, on) => {
    // The skill's `.shawarma/.gitignore` stays in the folder, so it still lists.
    world(on, new Map([...two(), [`${WT}/.shawarma/.gitignore`, { text: '*\n', mtimeMs: 1 }] as [string, File]]))
    await skill($, 'run wt-1')
    await $.command.run({ command: 'shawarma-companion', args: '' } as any)
    await bash($, `rm ${WT}/.shawarma/active-wt-1`)
    expect(await rows($)).toEqual([])
    expect(await paneText($)).toBe('wt-1: no longer active')
  })

  test('T9 rule 1 of the ticket: another session\'s marker in this session\'s own tree is hidden; its own write shows', { options: HIDE }, async ($, on) => {
    world(on, new Map([at(ROOT, 'other-1', STARTED + 6)]))
    await bash($, 'true')
    expect(await rows($)).toEqual([])
    await write($, `${ROOT}/.shawarma/active-mine-1`, 'mine-1\ntrivial\n')
    expect(await rows($)).toEqual(['mine-1 · trivial'])
  })

  test('T10 rule 2 of the ticket: a marker another tree gets during this session\'s Bash call (no changed files) is not taken', { options: HIDE }, async ($, on) => {
    world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]))
    await bash($, `mark ${WT} wt-7`)
    expect(await rows($)).toEqual([])
  })

  test('T11 Q2 a Bash call whose changed files name a marker: the session takes it', { options: HIDE }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(), { bashDiff: { changedFiles: [`${WT}/.shawarma/active-wt-1`] } })
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T12 Q2 a changed file spelled with .. and //: folded before it is read as a marker', { options: HIDE }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(), { bashDiff: { changedFiles: [`${ROOT}/x/..//.worktrees/w/.shawarma/active-wt-1`] } })
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  for (const [name, diff] of [['absent', undefined], ['null', null], ['a string', 'x'], ['changedFiles not a list', { changedFiles: `${WT}/.shawarma/active-wt-1` }],
    ['relative paths', { changedFiles: ['.worktrees/w/.shawarma/active-wt-1'] }], ['non-strings', { changedFiles: [1, null, { p: WT }] }]] as const) {
    test(`T13 Q2 a Bash result whose changed-files field is ${name}: nothing taken`, { options: HIDE }, async ($, on) => {
      world(on, two(), ROOT, [], new Set(), { bashDiff: diff })
      await bash($, 'true')
      expect(await rows($)).toEqual([])
    })
  }

  test('T14 Q2 a NotebookEdit or a relative Write of a marker path: taken; a Write that fails: not', { options: HIDE }, async ($, on) => {
    world(on, two())
    await write($, '.shawarma/active-x-1', 'x-1\ntrivial\n#fail')
    expect(await rows($)).toEqual([])
    await write($, '.worktrees/w/.shawarma/active-wt-1', 'wt-1\ntrivial\n')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T15 Q2 a Write of a file that is not a marker takes nothing', { options: HIDE }, async ($, on) => {
    world(on, two())
    await write($, `${WT}/.shawarma/notes`, 'x')
    await write($, `${WT}/active-wt-1`, 'x')
    await write($, `${WT}/.shawarma/active-`, 'x')
    await write($, `${WT}/x.shawarma/active-wt-1`, 'x')
    expect(await rows($)).toEqual([])
  })

  test('T16 ticket step 3 an argument naming no marker: the first marker the session writes after the call is taken', { options: HIDE }, async ($, on) => {
    world(on, two())
    await skill($, 'plan https://tracker/x/42')
    expect(await rows($)).toEqual([])
    await write($, `${WT}/.shawarma/active-wt-2`, 'wt-2\ntrivial\n')
    await write($, `${ROOT}/.shawarma/active-main-9`, 'main-9\ntrivial\n')
    expect(await rows($)).toEqual(['other tree: wt-2 · trivial'])
  })

  test('T17 ticket step 3 an argument naming a listed marker: a later write of another marker does not move the session', { options: HIDE }, async ($, on) => {
    world(on, two())
    await skill($, 'run wt-1')
    await write($, `${ROOT}/.shawarma/active-main-9`, 'main-9\ntrivial\n')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T18 ticket step 3 a fresh plan: the ticket\'s own marker, written after the call, is the row; later writes elsewhere do not move it', { options: HIDE }, async ($, on) => {
    world(on, new Map())
    await skill($, 'plan new-1')
    await write($, `${WT}/.shawarma/active-new-1`, 'new-1\ntrivial\n')
    await write($, `${ROOT}/.shawarma/active-main-9`, 'main-9\ntrivial\n')
    expect(await rows($)).toEqual(['other tree: new-1 · trivial'])
  })

  test('T19 D4 the ticket\'s marker in two trees: both rows, the current tree first', { options: HIDE }, async ($, on) => {
    world(on, new Map([at(ROOT, 'x-1', STARTED + 6), at(WT, 'x-1', STARTED + 9), at(WT, 'wt-1')]))
    await skill($, 'run x-1')
    expect(await rows($)).toEqual(['x-1 · trivial', 'other tree: x-1 · trivial'])
  })

  test('T20 Q1 others count: the other runs counted in one dimmed row, in this tree or another; the pane lists them', { options: COUNT }, async ($, on) => {
    world(on, new Map([at(ROOT, 'main-1', STARTED + 6), at(ROOT, 'main-2', STARTED + 7), at(WT, 'wt-1')]))
    await skill($, 'run main-1')
    expect(await rows($)).toEqual(['main-1 · trivial', '2 other runs'])
    expect(await paneText($)).toBe('**main-1** · trivial\n\nOther runs: main-2, wt-1\n\nTrivial run: no brief.')
  })

  test('T21 Q1 others count, no ticket: the count row alone, and the pane says so', { options: COUNT }, async ($, on) => {
    world(on, new Map([at(WT, 'wt-1'), at(WT, 'wt-2')]))
    await bash($, 'true')
    expect(await rows($)).toEqual(['2 other runs'])
    expect(await paneText($)).toBe('No row drawn: 2 other runs\nOther runs: wt-1, wt-2')
  })

  test('T22 Q1 others count: a ticket name holding a line break is drawn on one line in the pane', { options: COUNT }, async ($, on) => {
    world(on, new Map([at(ROOT, 'main-1', STARTED + 6), [`${WT}/.shawarma/active-x\n### Fake`, { text: 'x\ntrivial\n', mtimeMs: STARTED + 5 }]]))
    await skill($, 'run main-1')
    expect(await paneText($)).toBe('**main-1** · trivial\n\nOther runs: x ### Fake\n\nTrivial run: no brief.')
  })

  test('T23 Q1 others full: every run a full row, the session\'s own first', { options: FULL }, async ($, on) => {
    world(on, new Map([at(ROOT, 'main-1', STARTED + 6), at(ROOT, 'main-2', STARTED + 7), at(WT, 'wt-1')]))
    await skill($, 'run wt-1')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial', 'main-2 · trivial', 'main-1 · trivial'])
  })

  test('T24 Q1 no setting given: the manifest default hides the other runs', async ($, on) => {
    world(on, two())
    await skill($, 'run main-1')
    expect(await rows($)).toEqual(['main-1 · trivial'])
  })

  test('T25 Q1 others hidden, no ticket: nothing drawn, and the 15 s check does not run', { options: HIDE }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, two(), ROOT, log)
    await bash($, 'true')
    expect(await rows($)).toEqual([])
    const n0 = log.length
    await clock.advance(15_000)
    expect(log.slice(n0)).toEqual([])
  })

  test('T26 Q1 others count: a run appearing in another tree while idle is counted within 15 s', { options: COUNT }, async ($, on) => {
    const files = new Map([at(ROOT, 'main-1', STARTED + 6)])
    const clock = world(on, files)
    await skill($, 'run main-1')
    expect(await rows($)).toEqual(['main-1 · trivial'])
    files.set(...at(WT, 'wt-9', STARTED + 60_000))
    await clock.advance(15_000)
    expect(await rows($)).toEqual(['main-1 · trivial', '1 other run'])
  })

  test('T27 Q3 the ticket is saved under the session id; an unchanged ticket writes nothing', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>()
    world(on, two(), ROOT, [], new Set(), { store })
    await skill($, 'run wt-1')
    expect(store.get(`ticket:${SESSION}`)).toEqual({ ticket: 'wt-1', at: STARTED + 120_000 })
    await bash($, 'true')
    store.set(`ticket:${SESSION}`, { ticket: 'wt-1', at: 7 })
    await bash($, 'true')
    expect((store.get(`ticket:${SESSION}`) as any).at).toBe(7)
  })

  test('T28 Q3 a session that never had a ticket writes no store entry', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>()
    world(on, two(), ROOT, [], new Set(), { store })
    await bash($, 'true')
    await turnEnd($)
    expect([...store.keys()]).toEqual([])
  })

  test('T29 Q3 a resumed session (a stored ticket for its id) draws its run at once', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([[`ticket:${SESSION}`, { ticket: 'wt-1', at: STARTED }]])
    world(on, two(), ROOT, [], new Set(), { store })
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T30 Q3 a fork (a new id; the parent\'s entry under another id): no row until its own marker write', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([['ticket:parent', { ticket: 'wt-1', at: STARTED }]])
    world(on, two(), ROOT, [], new Set(), { store, id: 'fork' })
    await bash($, 'true')
    expect(await rows($)).toEqual([])
    await $.tool.call({ tool: 'Edit', file_path: `${WT}/.shawarma/active-wt-1`, old_string: 'trivial', new_string: 'trivial' } as any)
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T31 D5 /clear: a new session id keeps the ticket and saves it under the new id', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>()
    let id = 'before'
    world(on, two(), ROOT, [], new Set(), { store, id: () => id })
    on('classic.SessionStart', () => ({}) as any)
    await skill($, 'run wt-1')
    id = 'after'
    // As the engine does without the guard (live, 2.1.340): the classic event names the new id. With the guard, session.load marks it (live L-readings, §5).
    await $.classic.SessionStart({ source: 'clear', session_id: 'after' } as any)
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
    expect((store.get('ticket:after') as any)?.ticket).toBe('wt-1')
  })

  test('T32 D5 session state emptied (a /clear that wipes it): the ticket kept in the process still draws the run', { options: HIDE }, async ($, on) => {
    let isWiped = false
    world(on, two())
    on('state.get', ($s: any, e: any, next: any) => (isWiped && e.key === 'own' ? { value: { value: undefined, version: 0 } } : next(e)))
    await skill($, 'run wt-1')
    isWiped = true
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T33 Q3 a failed read of the stored ticket: nothing overwritten, read again next refresh', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([[`ticket:${SESSION}`, { ticket: 'wt-1', at: STARTED }]])
    world(on, two(), ROOT, [], new Set(['store.get once']), { store })
    await write($, `${ROOT}/.shawarma/active-main-1`, 'main-1\ntrivial\n')
    expect((store.get(`ticket:${SESSION}`) as any).ticket).toBe('wt-1')
    await bash($, 'true')
    expect((store.get(`ticket:${SESSION}`) as any).ticket).toBe('main-1')
  })

  test('T34 Q3 a store that fails: the rows are still drawn', { options: HIDE }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(['store']))
    await skill($, 'run wt-1')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T35 Q3 prune: ticket and 0.3.x claims entries untouched for 30 days, dated ahead, or malformed are deleted; young and foreign kept', { options: HIDE }, async ($, on) => {
    const now = STARTED + 120_000
    const store = new Map<string, unknown>([
      ['claims:old', { trees: [ROOT], at: now - 31 * DAY }], ['claims:young', { trees: [ROOT], at: now - 29 * DAY }],
      ['claims:bad', { trees: 'x', at: 1 }], ['claims:ahead', { trees: [ROOT], at: now + 31 * DAY }],
      ['ticket:old', { ticket: 'a', at: now - 31 * DAY }], ['ticket:young', { ticket: null, at: now - 29 * DAY }],
      ['ticket:bad', { ticket: 3, at: now }], ['ticket:ahead', { ticket: 'a', at: now + 31 * DAY }],
      ['ticket:long', { ticket: 'h'.repeat(300), at: now }],
      ['other', { at: 0 }]])
    world(on, two(), ROOT, [], new Set(), { store })
    await skill($, 'run wt-1')
    expect([...store.keys()].sort()).toEqual(['claims:young', 'other', 'ticket:sess-1', 'ticket:young'])
  })

  test('T36 lane B7a git spells the roots through a link; the cwd is real: its tree is current', { options: FULL }, async ($, on) => {
    const L = '/lnk'
    world(on, new Map([at(L, 'main-1', STARTED + 6), at(`${L}/.worktrees/w`, 'wt-1')]), WT, [], new Set(),
      { trees: [L, `${L}/.worktrees/w`], links: { [L]: ROOT } })
    await bash($, 'true')
    expect(await rows($)).toEqual(['wt-1 · trivial', 'other tree: main-1 · trivial'])
  })

  test('T37 lane B7f no main cwd yet, a subagent\'s call reading WT: WT is not current', { options: FULL }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(), { cwdNow: () => WT })
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'a1' } as any)
    expect(await rows($)).toEqual(['main-1 · trivial', 'other tree: wt-1 · trivial'])
  })

  test('T38 lane A9g a subagent\'s call reading its own cwd: the current tree stays the main session\'s', { options: FULL }, async ($, on) => {
    let now = ROOT
    world(on, two(), ROOT, [], new Set(), { cwdNow: () => now })
    await bash($, 'true')
    now = WT
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'a1' } as any)
    expect(await rows($)).toEqual(['main-1 · trivial', 'other tree: wt-1 · trivial'])
  })

  test('T39 a cd into a worktree makes it current; back in main, main is current again', { options: FULL }, async ($, on) => {
    let now = ROOT
    world(on, two(), ROOT, [], new Set(), { cwdNow: () => now })
    await bash($, 'true')
    now = `${WT}/src`
    await bash($, 'true')
    expect(await rows($)).toEqual(['wt-1 · trivial', 'other tree: main-1 · trivial'])
    now = ROOT
    await bash($, 'true')
    expect(await rows($)).toEqual(['main-1 · trivial', 'other tree: wt-1 · trivial'])
  })

  test('T40 a cwd in no tree: the project root\'s tree is current', { options: FULL }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(), { root: WT, cwdNow: () => '/elsewhere', worktree: { exitCode: 0, stdout: render(recordsOf([ROOT, WT]), true) } })
    await bash($, 'true')
    expect(await rows($)).toEqual(['wt-1 · trivial', 'other tree: main-1 · trivial'])
  })

  test('T41 a cwd and root in no tree (no repository): no real-path stat for them', { options: HIDE }, async ($, on) => {
    const log: string[] = []
    world(on, new Map(), '/plain', log, new Set(), { noRepo: true, worktree: 'reject', revparse: 'reject' })
    await bash($, 'true')
    const n0 = log.length
    await bash($, 'true')
    expect(log.slice(n0).filter(line => line.startsWith('stat /') && line.endsWith(' resolve'))).toEqual([])
  })

  test('T42 others count: a steady other run: the 15 s check lists and reads nothing more (no refresh)', { options: COUNT }, async ($, on) => {
    const log: string[] = []
    const clock = world(on, two(), ROOT, log)
    await skill($, 'run main-1')
    const n0 = log.length
    await clock.advance(15_000)
    expect(log.slice(n0).filter(line => line.startsWith('read '))).toEqual([])
  })

  test('T43 lane C5d no main cwd, a subagent\'s call while the root call fails: the rows are still drawn', { options: FULL }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(['root']))
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'a1' } as any)
    expect((await rows($)).length).toBeGreaterThan(0)
  })

  test('T45 Q1 an unset or unknown others value reads as hidden', () => {
    expect([model.othersOf(undefined), model.othersOf('bogus'), model.othersOf(''), model.othersOf('count'), model.othersOf('full')])
      .toEqual(['hidden', 'hidden', 'hidden', 'count', 'full'])
  })

  for (const [name, call] of [['main', {}], ['subagent', { agentId: 'a1' }]] as const) {
    test(`T46 README one update asks the session at most six things (${name} call, cwd and root in no tree)`, { options: HIDE }, async ($, on) => {
      const asked: string[] = []
      const count = (key: string) => () => { asked.push(key); return undefined }
      world(on, two(), ROOT, [], new Set(), { cwdNow: () => '/elsewhere', root: '/nowhere',
        hold: { 'session.cwd': count('cwd'), 'session.root': count('root'), 'session.id': count('id'), 'session.usage': count('usage') } })
      await skill($, 'run main-1')
      asked.splice(0)
      await $.tool.call({ tool: 'Bash', command: 'true', ...call } as any)
      expect(asked.length <= 6 ? 'within' : asked.join(',')).toBe('within')
    })
  }

  test('T47 Q3 a store write given up on that lands after a newer one does not replace it', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>()
    let land: (() => void) | null = null
    let sets = 0
    const clock = world(on, two(), ROOT, [], new Set(), { store,
      hold: { 'store.set': () => (sets++ === 0 ? new Promise<undefined>(resolve => { land = () => resolve(undefined) }) : undefined) } })
    const first = skill($, 'run wt-1')
    for (let i = 0; i < 4 && sets === 0; i++) await clock.advance(0)
    await clock.advance(2_500)
    await first
    await skill($, 'run main-1')
    expect((store.get(`ticket:${SESSION}`) as any)?.ticket).toBe('main-1')
    land!()
    await clock.advance(0)
    await bash($, 'true')
    expect((store.get(`ticket:${SESSION}`) as any)?.ticket).toBe('main-1')
  })

  test('T48 an argument too long to name a marker file: no ticket stored, the next own marker write is taken', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>()
    world(on, two(), ROOT, [], new Set(), { store })
    await skill($, 'run main-1')
    await skill($, `plan ${'x'.repeat(256)}`)
    expect(store.get(`ticket:${SESSION}`)).toEqual({ ticket: null, at: STARTED + 120_000 })
    expect(await rows($)).toEqual([])
    await write($, `${WT}/.shawarma/active-wt-1`, 'wt-1\ntrivial\n')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T49 lane A3b a marker path outside every scanned tree is not taken; the session still takes its own later', { options: HIDE }, async ($, on) => {
    world(on, two())
    await $.tool.call({ tool: 'Write', file_path: '/scratch/fx/.shawarma/active-fixture', content: 'fixture\ntrivial\n', agentId: 'a1' } as any)
    expect(await rows($)).toEqual([])
    await write($, `${WT}/.shawarma/active-wt-1`, 'wt-1\ntrivial\n')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T50 lane X3 a Bash call that deletes a marker does not take it', { options: HIDE }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(), { bashDiff: { changedFiles: [`${WT}/.shawarma/active-old-1`], deletedFiles: [`${WT}/.shawarma/active-old-1`] } })
    await skill($, 'plan https://tracker/x/1')
    await bash($, `rm ${WT}/.shawarma/active-old-1`)
    await write($, `${WT}/.shawarma/active-new-1`, 'new-1\ntrivial\n')
    expect(await rows($)).toEqual(['other tree: new-1 · trivial'])
  })

  test('T51 lane X1 once the ticket\'s marker was listed, its run ending and a later write of another marker do not move the session', { options: HIDE }, async ($, on) => {
    world(on, two())
    await skill($, 'run wt-1')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
    await bash($, `rm ${WT}/.shawarma/active-wt-1`)
    await write($, `${ROOT}/.shawarma/active-main-9`, 'main-9\ntrivial\n')
    expect(await rows($)).toEqual([])
  })

  test('T52 lane X2 a stored ticket never overrides a skill call made before the first store read', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([[`ticket:${SESSION}`, { ticket: 'wt-1', isArmed: false, at: STARTED }]])
    world(on, two(), ROOT, [], new Set(), { store })
    await skill($, `plan ${'y'.repeat(300)}`)
    expect(await rows($)).toEqual([])
    await write($, `${ROOT}/.shawarma/active-main-1`, 'main-1\ntrivial\n')
    expect(await rows($)).toEqual(['main-1 · trivial'])
  })

  test('T53 lane A7 a stored ticket no marker can name (300 characters) is ignored; the session takes its own write', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([[`ticket:${SESSION}`, { ticket: 'h'.repeat(300), isArmed: false, at: STARTED }]])
    world(on, two(), ROOT, [], new Set(), { store })
    await write($, `${WT}/.shawarma/active-wt-1`, 'wt-1\ntrivial\n')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T54 lane A1-a, round 1 3a-F6 a ticket fits when active-<ticket> is at most 255 UTF-16 units (APFS counts units; any longer name fits no common file system)', () => {
    expect([model.fitsName('a'.repeat(248)), model.fitsName('a'.repeat(249)), model.fitsName('\u00e9'.repeat(248)),
      model.fitsName('\u00e9'.repeat(249)), model.fitsName('\u65e5'.repeat(248)), model.fitsName('\u65e5'.repeat(249)),
      model.fitsName('\u{1F600}'.repeat(124)), model.fitsName('\u{1F600}'.repeat(125))])
      .toEqual([true, false, true, false, true, false, true, false])
  })

  test('T55 a resumed session watches again: its stored ticket\'s marker gone, its first own write is taken', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([[`ticket:${SESSION}`, { ticket: 'gone-1', isArmed: false, at: STARTED }]])
    world(on, two(), ROOT, [], new Set(), { store })
    await write($, `${WT}/.shawarma/active-wt-1`, 'wt-1\ntrivial\n')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T56 a Bash result listing 200 changed files, the marker last: taken', { options: HIDE }, async ($, on) => {
    const changed = [...Array.from({ length: 199 }, (_, i) => `${ROOT}/src/f${i}.ts`), `${WT}/.shawarma/active-wt-1`]
    world(on, two(), ROOT, [], new Set(), { bashDiff: { changedFiles: changed } })
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T57 a failed Edit of another session\'s listed marker while armed is not taken', { options: HIDE }, async ($, on) => {
    world(on, two())
    await skill($, 'plan x-1')
    await $.tool.call({ tool: 'Edit', file_path: `${WT}/.shawarma/active-wt-1`, old_string: '#absent', new_string: 'y' } as any)
    expect(await rows($)).toEqual([])
    await write($, `${ROOT}/.shawarma/active-x-1`, 'x-1\ntrivial\n')
    expect(await rows($)).toEqual(['x-1 · trivial'])
  })

  // Review round 1 (3a: lane 3a's report, 3b: lane 3b's report), built from the reviewers' reproductions.
  test('W3-1 round 1 3a-F1 an in-process /resume of X: X\'s stored ticket is drawn and kept, not the old session\'s', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
    let id = 'Y'
    world(on, two(), ROOT, [], new Set(), { store, id: () => id })
    on('classic.SessionStart', () => ({}) as any)
    await skill($, 'run wt-1')
    // As the engine does (live, 2.1.337): the resume is raised while the old id still answers; the event names the new one.
    await $.classic.SessionStart({ source: 'resume', session_id: 'X' } as any)
    await bash($, 'true')
    // skills-zthu Q4: until the id changes the session is still Y, and Y's ticket is drawn.
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
    id = 'X'
    await bash($, 'true')
    expect(await rows($)).toEqual(['main-1 · trivial'])
    expect((store.get('ticket:X') as any)?.ticket).toBe('main-1')
    expect((store.get('ticket:Y') as any)?.ticket).toBe('wt-1')
  })

  for (const order of ['start, then resume', 'resume, then start'] as const) {
    test(`W3-13 round 2 fix1-F1 a startup --resume (the id is the resumed one from the start, ${order}): its ticket comes back and later calls still store`, { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      world(on, two(), ROOT, [], new Set(), { store, id: 'X' })
      on('classic.SessionStart', () => ({}) as any)
      const event = () => $.classic.SessionStart({ source: 'resume', session_id: 'X' } as any)
      if (order === 'start, then resume') { await $.session.start({ cwd: ROOT } as any); await event() }
      else { await event(); await $.session.start({ cwd: ROOT } as any) }
      await bash($, 'true')
      expect(await rows($)).toEqual(['main-1 · trivial'])
      await skill($, 'run wt-1')
      await bash($, 'true')
      expect((store.get('ticket:X') as any)?.ticket).toBe('wt-1')
    })
  }

  test('W3-14 round 2 fix1-F1 /resume of the session already running keeps its ticket and its store', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>()
    world(on, two(), ROOT, [], new Set(), { store, id: 'Y' })
    on('classic.SessionStart', () => ({}) as any)
    await skill($, 'run wt-1')
    await $.classic.SessionStart({ source: 'resume', session_id: 'Y' } as any)
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
    await skill($, 'run main-1')
    await bash($, 'true')
    expect((store.get('ticket:Y') as any)?.ticket).toBe('main-1')
  })

  test('W3-14 round 2 fix1-F1 /resume of the running session whose store write was refused keeps its ticket', { options: HIDE }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(), { id: 'Y',
      hold: { 'store.set': (e: any) => (String(e.key).startsWith('ticket:') ? Promise.resolve({ value: { isSet: false, version: 1 } }) : undefined) } })
    on('classic.SessionStart', () => ({}) as any)
    await skill($, 'run wt-1')
    await $.classic.SessionStart({ source: 'resume', session_id: 'Y' } as any)
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('W3-19 round 2 a resume event that names no session keeps the ticket', { options: HIDE }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(), { id: 'Y' })
    on('classic.SessionStart', () => ({}) as any)
    await skill($, 'run wt-1')
    await $.classic.SessionStart({ source: 'resume', session_id: '' } as any)
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('W3-15 round 2 fix1-A9 the id has already changed when the resume is raised: the resumed ticket is read in', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
    let id = 'Y'
    world(on, two(), ROOT, [], new Set(), { store, id: () => id })
    on('classic.SessionStart', () => ({}) as any)
    await skill($, 'run wt-1')
    id = 'X'
    await $.classic.SessionStart({ source: 'resume', session_id: 'X' } as any)
    await bash($, 'true')
    expect(await rows($)).toEqual(['main-1 · trivial'])
    expect((store.get('ticket:Y') as any)?.ticket).toBe('wt-1')
  })

  test('W3-16 round 2 fix1-F1 --continue: the event names the resumed id while a fresh one still answers', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
    let id = 'fresh'
    world(on, two(), ROOT, [], new Set(), { store, id: () => id })
    on('classic.SessionStart', () => ({}) as any)
    await $.classic.SessionStart({ source: 'resume', session_id: 'X' } as any)
    await bash($, 'true')
    id = 'X'
    await bash($, 'true')
    expect(await rows($)).toEqual(['main-1 · trivial'])
    expect(store.get('ticket:fresh')).toBe(undefined)
  })

  test('W3-17 round 2 fix1-F2 a Write through a link alias of a scanned tree is taken', { options: HIDE }, async ($, on) => {
    const files = two()
    world(on, files, ROOT, [], new Set(), { trees: [ROOT], links: { '/alias': ROOT }, after: async (e: any) => {
      if (e.tool === 'Write' && String(e.file_path).startsWith('/alias/')) files.set(`${ROOT}${String(e.file_path).slice(6)}`, { text: e.content, mtimeMs: STARTED + 9 })
    } })
    await skill($, 'plan https://tracker/1')
    await write($, '/alias/.shawarma/active-new-1', 'new-1\ntrivial\n')
    expect(await rows($)).toEqual(['new-1 · trivial'])
  })

  // Round 3, fix2-N1: the alias lookup waits on a stat; what lands meanwhile wins.
  const slowAlias = (files: Map<string, any>, extra: Record<string, unknown> = {}) => {
    const held = { release: null as (() => void) | null }
    const options = { trees: [ROOT], links: { '/alias': ROOT }, ...extra,
      after: async (e: any) => {
        if (e.tool === 'Write' && String(e.file_path).startsWith('/alias/')) files.set(`${ROOT}${String(e.file_path).slice(6)}`, { text: e.content, mtimeMs: STARTED + 9 })
      },
      hold: { 'fs.stat': (e: any) => (e.path === '/alias/.shawarma' && held.release === null ? new Promise<undefined>(r => { held.release = () => r(undefined) }) : undefined) } }
    return { held, options }
  }
  const spinUntil = async (clock: any, cond: () => boolean) => { for (let i = 0; i < 50 && !cond(); i++) await clock.advance(0) }

  test('W3-20 round 3 fix2-N1 a skill call that lands while an alias write is resolved wins', { options: HIDE }, async ($, on) => {
    const files = two()
    const { held, options } = slowAlias(files)
    const clock = world(on, files, ROOT, [], new Set(), options)
    await skill($, 'plan https://tracker/1')
    const w = write($, '/alias/.shawarma/active-new-1', 'new-1\ntrivial\n')
    await spinUntil(clock, () => held.release !== null)
    expect(held.release).not.toBe(null)
    await skill($, 'run main-1')
    held.release!(); await w
    await bash($, 'true')
    expect(await rows($)).toEqual(['main-1 · trivial'])
  })

  test('W3-21 round 3 fix2-N1 a /resume that lands while an alias write is resolved: the write is not stored under the resumed id', { options: HIDE }, async ($, on) => {
    const files = two()
    const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
    let id = 'Y'
    const { held, options } = slowAlias(files, { store, id: () => id })
    const clock = world(on, files, ROOT, [], new Set(), options)
    on('classic.SessionStart', () => ({}) as any)
    await skill($, 'plan https://tracker/1')
    const w = write($, '/alias/.shawarma/active-new-1', 'new-1\ntrivial\n')
    await spinUntil(clock, () => held.release !== null)
    expect(held.release).not.toBe(null)
    await $.classic.SessionStart({ source: 'resume', session_id: 'X' } as any)
    held.release!(); await w
    id = 'X'; await bash($, 'true')
    expect(await rows($)).toEqual(['main-1 · trivial'])
    expect((store.get('ticket:X') as any)?.ticket).toBe('main-1')
  })

  test('W3-22 round 3 fix2-N1 a direct write that lands while an alias write is resolved wins', { options: HIDE }, async ($, on) => {
    const files = two()
    const { held, options } = slowAlias(files)
    const clock = world(on, files, ROOT, [], new Set(), options)
    await skill($, 'plan https://tracker/1')
    const w = write($, '/alias/.shawarma/active-new-1', 'new-1\ntrivial\n')
    await spinUntil(clock, () => held.release !== null)
    expect(held.release).not.toBe(null)
    await write($, `${ROOT}/.shawarma/active-b-1`, 'b-1\ntrivial\n')
    held.release!(); await w
    await bash($, 'true')
    expect(await rows($)).toEqual(['b-1 · trivial'])
  })

  test('W3-18 round 2 fix1-F3 a Skill result whose deny is undefined is not a refusal', { options: HIDE }, async ($, on) => {
    let n = 0
    world(on, two(), ROOT, [], new Set(), { hold: { 'tool.call': (e: any) => (e.tool === 'Skill' && n++ === 0 ? Promise.resolve({ result: 'ok', deny: undefined }) : undefined) } })
    await skill($, 'run wt-1')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('W3-2 round 1 3a-F1 a /clear (classic SessionStart, source clear) keeps the ticket (D5)', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>()
    let id = 'before'
    world(on, two(), ROOT, [], new Set(), { store, id: () => id })
    on('classic.SessionStart', () => ({}) as any)
    await skill($, 'run wt-1')
    id = 'after'
    await $.classic.SessionStart({ source: 'clear', session_id: 'after' } as any)
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
    expect((store.get('ticket:after') as any)?.ticket).toBe('wt-1')
  })

  test('W3-3 round 1 3a-F2 a write whose update ends after a later skill call does not take its marker', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>()
    let release: (() => void) | null = null
    let ids = 0
    const clock = world(on, two(), ROOT, [], new Set(), { store,
      hold: { 'session.id': () => (ids++ === 0 ? new Promise<undefined>(resolve => { release = () => resolve(undefined) }) : undefined) } })
    const first = write($, `${ROOT}/.shawarma/active-b-1`, 'b-1\ntrivial\n')
    for (let i = 0; i < 20 && release === null; i++) await clock.advance(0)
    expect(release).not.toBe(null)
    await skill($, 'plan c-1')
    release!()
    await first
    await write($, `${ROOT}/.shawarma/active-c-1`, 'c-1\ntrivial\n')
    expect(await rows($)).toEqual(['c-1 · trivial'])
    expect((store.get(`ticket:${SESSION}`) as any)?.ticket).toBe('c-1')
  })

  for (const [how, answer] of [['an error result', { isError: true, result: 'Permission to use Skill has been denied.', text: 'denied' }],
    ['a deny from a hook beneath', { deny: 'no' }]] as const) {
    test(`W3-4 round 1 3a-F3 a Skill call refused with ${how} leaves the ticket`, { options: HIDE }, async ($, on) => {
      let n = 0
      world(on, two(), ROOT, [], new Set(), { hold: { 'tool.call': (e: any) => (e.tool === 'Skill' && n++ === 1 ? Promise.resolve(answer) : undefined) } })
      await skill($, 'run main-1')
      await skill($, 'run wt-1').catch(() => undefined)
      expect(await rows($)).toEqual(['main-1 · trivial'])
    })
  }

  test('W3-4 round 1 3a-F3 a typed command that fails beneath leaves the ticket', { options: HIDE }, async ($, on) => {
    let n = 0
    world(on, two(), ROOT, [], new Set(), { hold: { 'command.run': () => (n++ === 1 ? Promise.reject(new Error('Unknown skill')) : undefined) } })
    await typed($, 'run main-1')
    await typed($, 'run wt-1').catch(() => undefined)
    expect(await rows($)).toEqual(['main-1 · trivial'])
  })

  test('W3-5 round 1 3a-F4 the pane on a run hidden as another ticket\'s says so, not "past the 20-row limit"', { options: HIDE }, async ($, on) => {
    world(on, two())
    await skill($, 'run wt-1')
    await $.command.run({ command: 'shawarma-companion', args: '' } as any)
    await typed($, 'run main-1')
    expect(await rows($)).toEqual(['main-1 · trivial'])
    expect(await paneText($)).toBe('wt-1: not shown (not this session\'s ticket)')
  })

  test('W3-6 round 1 3a-F6 a stored ticket of 100 CJK characters (307 bytes) is restored', { options: HIDE }, async ($, on) => {
    const long = '\u65e5'.repeat(100)
    const store = new Map<string, unknown>([[`ticket:${SESSION}`, { ticket: long, at: STARTED }]])
    world(on, new Map([at(ROOT, long)]), ROOT, [], new Set(), { store })
    await bash($, 'true')
    expect((await rows($)).map(one => one.slice(0, 40))).toEqual([long.slice(0, 40)])
  })

  test('W3-7 round 1 3b-F1 a Write outside every scanned tree is not taken, even when a listed marker has its name', { options: HIDE }, async ($, on) => {
    world(on, two())
    await skill($, 'plan https://tracker/x/1')
    await $.tool.call({ tool: 'Write', file_path: '/scratch/fx/.shawarma/active-wt-1', content: 'wt-1\ntrivial\n' } as any)
    expect(await rows($)).toEqual([])
    await $.tool.call({ tool: 'Write', file_path: '/tmp/fixture/.shawarma/active-main-1', content: 'main-1\ntrivial\n' } as any)
    expect(await rows($)).toEqual([])
    await write($, `${ROOT}/.shawarma/active-new-1`, 'new-1\ntrivial\n')
    expect(await rows($)).toEqual(['new-1 · trivial'])
  })

  test('W3-7 round 1 3b-F1 git spells the root through a link, the cwd is real (B7a): a relative Write of a marker is taken', { options: HIDE }, async ($, on) => {
    const L = '/lnk'
    const files = new Map([at(L, 'main-1', STARTED + 6)])
    world(on, files, ROOT, [], new Set(), { trees: [L], links: { [L]: ROOT }, after: async (e: any) => {
      if (e.tool === 'Write') files.set(`${L}/${String(e.file_path)}`, { text: e.content, mtimeMs: STARTED + 9 })
    } })
    await skill($, 'plan https://tracker/x/2')
    await write($, '.shawarma/active-new-2', 'new-2\ntrivial\n')
    expect(await rows($)).toEqual(['new-2 · trivial'])
  })

  test('W3-8 round 1 3b-F2 a read of the ticket\'s state that never answers: the Skill call still answers within 2 s of engine clock', { options: HIDE }, async ($, on) => {
    const never = () => new Promise<never>(() => undefined)
    const settle = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => (globalThis as any).setTimeout(r, 1)) }
    const clock = world(on, two())
    on('state.get', ($s: any, e: any, next: any) => (e.key === 'own' ? never() : next(e)))
    let done = false
    drop(skill($, 'run wt-1').then(() => { done = true }))
    for (let i = 0; i < 6; i++) { await settle(); await clock.advance(2_000) }
    await settle()
    expect(done).toBe(true)
  })

  test('W3-9 round 1 3b-O11 a refused conditional write is written again at the next update', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>()
    let n = 0
    world(on, two(), ROOT, [], new Set(), { store,
      hold: { 'store.set': (e: any) => (String(e.key).startsWith('ticket:') && n++ === 0 ? Promise.resolve({ value: { isSet: false, version: 1 } }) : undefined) } })
    await skill($, 'run wt-1')
    expect(store.get(`ticket:${SESSION}`)).toBe(undefined)
    await bash($, 'true')
    expect((store.get(`ticket:${SESSION}`) as any)?.ticket).toBe('wt-1')
  })

  test('W3-10 round 1 3b-O20 a resumed ticket whose marker is listed stays when the first update writes another marker', { options: HIDE }, async ($, on) => {
    const store = new Map<string, unknown>([[`ticket:${SESSION}`, { ticket: 'main-1', at: STARTED }]])
    world(on, two(), ROOT, [], new Set(), { store })
    await write($, `${WT}/.shawarma/active-wt-1`, 'wt-1\ntrivial\n')
    expect(await rows($)).toEqual(['main-1 · trivial'])
  })

  test('W3-11 round 1 3b-O45 a taken written marker stops the watch: a later write of another marker does not move it', { options: HIDE }, async ($, on) => {
    world(on, two())
    await write($, `${ROOT}/.shawarma/active-new-1`, 'new-1\ntrivial\n')
    await write($, `${ROOT}/.shawarma/active-new-2`, 'new-2\ntrivial\n')
    expect(await rows($)).toEqual(['new-1 · trivial'])
  })

  test('W3-12 round 1 3b-O46 two listed markers in one call: the first is taken', { options: HIDE }, async ($, on) => {
    world(on, two(), ROOT, [], new Set(), { bashDiff: { changedFiles: [`${WT}/.shawarma/active-wt-1`, `${ROOT}/.shawarma/active-main-1`] } })
    await bash($, 'true')
    expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
  })

  test('T44 a turn end draws the ticket\'s marker another session wrote meanwhile; its other markers stay hidden', { options: HIDE }, async ($, on) => {
    const files = new Map([at(ROOT, 'main-1', STARTED + 6)])
    world(on, files)
    await skill($, 'run wt-5')
    expect(await rows($)).toEqual([])
    files.set(...at(WT, 'wt-5', STARTED + 60_000))
    files.set(...at(WT, 'wt-6', STARTED + 60_000))
    await turnEnd($)
    expect(await rows($)).toEqual(['other tree: wt-5 · trivial'])
  })

  describe('skills-zthu: a swap the classic SessionStart does not announce', () => {
    // The kit answers no successful session.load: a test hook may answer only { skip }, and nothing beneath answers { id }
    // (2.1.340). The settled swap is read live (§5); here, its parts: the id-change rule in settle, the pure readers, a skipped swap.
    test('Z3 the id changes and no event says why (Q2): read as a resume, so the old ticket is not stored under the new id', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      world(on, two(), ROOT, [], new Set(), { store, id: () => id })
      await skill($, 'run wt-1')
      await bash($, 'true')
      id = 'X'
      await bash($, 'true')
      expect(await rows($)).toEqual(['main-1 · trivial'])
      expect((store.get('ticket:X') as any)?.ticket).toBe('main-1')
      expect((store.get('ticket:Y') as any)?.ticket).toBe('wt-1')
    })

    test('Z4 a /clear no event announces (Q2): the band shows no ticket and nothing is stored under the new id', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>()
      let id = 'before'
      world(on, two(), ROOT, [], new Set(), { store, id: () => id })
      await skill($, 'run wt-1')
      await bash($, 'true')
      id = 'after'
      await bash($, 'true')
      expect(await rows($)).toEqual([])
      expect(store.get('ticket:after')).toBe(undefined)
    })

    test('Z2 a /resume where the classic event comes first, the old id still answering (no guard): X\'s ticket is read in', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      world(on, two(), ROOT, [], new Set(), { store, id: () => id })
      on('classic.SessionStart', () => ({}) as any)
      await skill($, 'run wt-1')
      await bash($, 'true')
      await $.classic.SessionStart({ source: 'resume', session_id: 'X' } as any)
      await bash($, 'true')
      id = 'X'
      await bash($, 'true')
      expect(await rows($)).toEqual(['main-1 · trivial'])
      expect((store.get('ticket:X') as any)?.ticket).toBe('main-1')
      expect((store.get('ticket:Y') as any)?.ticket).toBe('wt-1')
    })

    test('Z5 a /branch the classic event names (source fork): the ticket stays and is stored under the new id', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>()
      let id = 'before'
      world(on, two(), ROOT, [], new Set(), { store, id: () => id })
      on('classic.SessionStart', () => ({}) as any)
      await skill($, 'run wt-1')
      await bash($, 'true')
      id = 'branch'
      await $.classic.SessionStart({ source: 'fork', session_id: 'branch' } as any)
      await bash($, 'true')
      expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
      expect((store.get('ticket:branch') as any)?.ticket).toBe('wt-1')
    })

    test('Z7 a refresh during a swap stores nothing; a swap answered with skip changes nothing and later calls store again', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>()
      world(on, two(), ROOT, [], new Set(), { store, id: 'Y' })
      let during: unknown = 'unread'
      on('session.load', async () => {
        await skill($, 'run wt-2')
        await bash($, 'true')
        during = (store.get('ticket:Y') as any)?.ticket
        return { skip: 'on hold' } as any
      })
      await skill($, 'run wt-1')
      await bash($, 'true')
      await $.session.load({ id: 'X' } as any)
      expect(during).toBe('wt-1')
      await bash($, 'true')
      expect((store.get('ticket:Y') as any)?.ticket).toBe('wt-2')
    })

    test('Z8 a swap that rejects: the rejection reaches the caller and later calls store again', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>()
      world(on, two(), ROOT, [], new Set(), { store, id: 'Y' })
      on('session.load', () => { throw new Error('dismissed') })
      await skill($, 'run wt-1')
      let isRejected = false
      await $.session.load({ id: 'X' } as any).catch(() => { isRejected = true })
      expect(isRejected).toBe(true)
      await skill($, 'run wt-2')
      await bash($, 'true')
      expect((store.get('ticket:Y') as any)?.ticket).toBe('wt-2')
    })

    test('Z10 a kept id counts once: /clear to K, a resume to A, then an unannounced change back to K reads K\'s ticket and leaves it', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:A', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      world(on, two(), ROOT, [], new Set(), { store, id: () => id })
      on('classic.SessionStart', () => ({}) as any)
      await skill($, 'run wt-1')
      await bash($, 'true')
      id = 'K'
      await $.classic.SessionStart({ source: 'clear', session_id: 'K' } as any)
      await bash($, 'true')
      expect((store.get('ticket:K') as any)?.ticket).toBe('wt-1')
      id = 'A'
      await $.classic.SessionStart({ source: 'resume', session_id: 'A' } as any)
      await bash($, 'true')
      expect(await rows($)).toEqual(['main-1 · trivial'])
      id = 'K'
      await bash($, 'true')
      expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
      expect((store.get('ticket:K') as any)?.ticket).toBe('wt-1')
      expect((store.get('ticket:A') as any)?.ticket).toBe('main-1')
    })

    // Attack lane on sketch v1 (reports/attack/report.md): the cases that stored one session's ticket under another's.
    const four = () => new Map([...two(), at(WT, 'new-2'), at(WT, 'k1')])
    const tickets = (store: Map<string, unknown>) => Object.fromEntries([...store].filter(([k]) => k.startsWith('ticket:')).map(([k, v]) => [k, (v as any)?.ticket]))

    test('Z11 lane A1b: a skill call that is the first event after an unannounced change is kept and stored under the new id', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      world(on, four(), ROOT, [], new Set(), { store, id: () => id })
      await skill($, 'run wt-1')
      await bash($, 'true')
      id = 'X'
      await skill($, 'run new-2')
      await bash($, 'true')
      expect(await rows($)).toEqual(['other tree: new-2 · trivial'])
      expect(tickets(store)).toEqual({ 'ticket:X': 'new-2', 'ticket:Y': 'wt-1' })
    })

    test('Z12 lane A4c: a session.start (a reload) after an unannounced change does not store the old ticket under the new id', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      world(on, four(), ROOT, [], new Set(), { store, id: () => id })
      await skill($, 'run wt-1')
      await bash($, 'true')
      id = 'X'
      await $.session.start({ cwd: ROOT } as any)
      await bash($, 'true')
      expect(tickets(store)).toEqual({ 'ticket:X': 'main-1', 'ticket:Y': 'wt-1' })
    })

    test('Z13 lane A4b: a session.start during a swap that changes the id does not store the old ticket under the new id', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      world(on, four(), ROOT, [], new Set(), { store, id: () => id })
      on('session.load', async () => {
        id = 'X'
        await $.session.start({ cwd: ROOT } as any)
        return { skip: 'the kit binds no id' } as any
      })
      await skill($, 'run wt-1')
      await bash($, 'true')
      await $.session.load({ id: 'X' } as any)
      await bash($, 'true')
      expect(tickets(store)).toEqual({ 'ticket:X': 'main-1', 'ticket:Y': 'wt-1' })
    })

    test('Z14 lane A5b: /clear to K with no update under K, a resume to A, then back to K: K keeps its own stored ticket', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:A', { ticket: 'main-1', at: STARTED }], ['ticket:K', { ticket: 'k1', at: STARTED }]])
      let id = 'Y'
      world(on, four(), ROOT, [], new Set(), { store, id: () => id })
      on('classic.SessionStart', () => ({}) as any)
      await skill($, 'run wt-1')
      await bash($, 'true')
      await $.classic.SessionStart({ source: 'clear', session_id: 'K' } as any)
      id = 'K'
      await $.classic.SessionStart({ source: 'resume', session_id: 'A' } as any)
      id = 'A'
      await bash($, 'true')
      id = 'K'
      await bash($, 'true')
      expect(tickets(store)).toEqual({ 'ticket:A': 'main-1', 'ticket:K': 'k1', 'ticket:Y': 'wt-1' })
    })

    test('Z15 lane A6b: the first store read fails, then an unannounced change: the old ticket is not stored under the new id', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      const fail = new Set<string>(['store'])
      world(on, four(), ROOT, [], fail, { store, id: () => id })
      await skill($, 'run wt-1')
      await bash($, 'true')
      id = 'X'
      fail.delete('store')
      await bash($, 'true')
      expect(tickets(store)['ticket:X']).toBe('main-1')
      expect(await rows($)).toEqual(['main-1 · trivial'])
    })

    test('Z16 a /clear mark counts once: /clear Y to K, back to Y, a new ticket in Y, then an unannounced change to K reads K\'s own', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>()
      let id = 'Y'
      world(on, four(), ROOT, [], new Set(), { store, id: () => id })
      on('classic.SessionStart', () => ({}) as any)
      await skill($, 'run wt-1')
      await bash($, 'true')
      id = 'K'
      await $.classic.SessionStart({ source: 'clear', session_id: 'K' } as any)
      await bash($, 'true')
      id = 'Y'
      await bash($, 'true')
      await skill($, 'run new-2')
      await bash($, 'true')
      id = 'K'
      await bash($, 'true')
      expect(tickets(store)).toEqual({ 'ticket:K': 'wt-1', 'ticket:Y': 'new-2' })
      expect(await rows($)).toEqual(['other tree: wt-1 · trivial'])
    })

    test('Z17 a restored ticket is set for its session: an unannounced change right after a restore does not carry it to the new id', { options: HIDE }, async ($, on) => {
      // gone-1 names no listed marker (its run ended), so the restore leaves the ticket armed and nothing re-sets it.
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'gone-1', at: STARTED }]])
      let id = 'X'
      world(on, four(), ROOT, [], new Set(), { store, id: () => id })
      await bash($, 'true')
      id = 'W'
      await bash($, 'true')
      await bash($, 'true')
      expect(tickets(store)).toEqual({ 'ticket:X': 'gone-1' })
    })

    // Run review round 1 (reports/3a/report.md, reports/3b/report.md): the lanes' reproductions.
    const gated = (key: string) => {
      let release!: () => void
      let entered!: () => void
      const gate = new Promise<void>(r => { release = r })
      const reached = new Promise<void>(r => { entered = r })
      let isOn = true
      const hold = { 'store.get': async (e: any) => { if (isOn && e.key === key && e.isVersioned !== true) { isOn = false; entered(); await gate } return undefined } }
      return { hold, release: () => release(), reached }
    }

    test('Z18 lane 3b B1: a refresh that read Y, held in its store read while a refresh under X runs, stores nothing under Y', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }], ['ticket:Y', { ticket: 'wt-1', at: STARTED }]])
      let id = 'Y'
      const g = gated('ticket:Y')
      world(on, four(), ROOT, [], new Set(), { store, id: () => id, hold: g.hold } as any)
      const first = bash($, 'true')
      await g.reached
      id = 'X'
      await bash($, 'true')
      g.release()
      await first
      expect(tickets(store)).toEqual({ 'ticket:X': 'main-1', 'ticket:Y': 'wt-1' })
    })

    test('Z19 lane 3b B2: a refresh that read Y, held while a refresh under X runs, does not draw Y\'s ticket under X', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:Y', { ticket: 'wt-1', at: STARTED }]])
      let id = 'Y'
      const g = gated('ticket:Y')
      world(on, four(), ROOT, [], new Set(), { store, id: () => id, hold: g.hold } as any)
      const first = bash($, 'true')
      await g.reached
      id = 'X'
      await bash($, 'true')
      const between = await rows($)
      g.release()
      await first
      const after = await rows($)
      await bash($, 'true')
      const healed = await rows($)
      expect({ between, after, healed, store: tickets(store) }).toEqual({ between: [], after: [], healed: [], store: { 'ticket:Y': 'wt-1' } })
    })

    for (const order of ['A-then-B', 'B-then-A'] as const) {
      test(`Z20 lane 3a B2 ${order}: two refreshes around an id change, the first held in its restore: Y keeps its saved ticket`, { options: HIDE }, async ($, on) => {
        const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }], ['ticket:Y', { ticket: 'wt-1', at: STARTED }]])
        let id = 'Y'
        let relA: () => void = () => undefined
        let relB: () => void = () => undefined
        const gA = new Promise<void>(r => { relA = r })
        const gB = new Promise<void>(r => { relB = r })
        let heldA = false
        let heldB = false
        let armB = false
        let reachA: () => void = () => undefined
        let reachB: () => void = () => undefined
        const reachedA = new Promise<void>(r => { reachA = r })
        const reachedB = new Promise<void>(r => { reachB = r })
        world(on, four(), ROOT, [], new Set(), { store, id: () => id, hold: {
          'store.get': async (e: any) => { if (!heldA && e.key === 'ticket:Y' && e.isVersioned !== true) { heldA = true; reachA(); await gA } return undefined },
          'store.keys': async () => { if (armB && !heldB) { heldB = true; reachB(); await gB } return undefined },
        } } as any)
        const pA = bash($, 'true')
        await reachedA
        id = 'X'
        armB = true
        const pB = bash($, 'true')
        await reachedB
        if (order === 'A-then-B') { relA(); await pA; relB(); await pB } else { relB(); await pB; relA(); await pA }
        await bash($, 'true')
        expect(tickets(store)).toEqual({ 'ticket:X': 'main-1', 'ticket:Y': 'wt-1' })
        expect(await rows($)).toEqual(['main-1 · trivial'])
      })
    }

    test('Z21 lane 3b K3: a /clear mark Y to K, then a resume to Z, back to Y, then K: K keeps its own saved ticket', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:K', { ticket: 'k1', at: STARTED }]])
      let id = 'Y'
      world(on, four(), ROOT, [], new Set(), { store, id: () => id })
      on('classic.SessionStart', () => ({}) as any)
      await skill($, 'run wt-1')
      await bash($, 'true')
      await $.classic.SessionStart({ source: 'clear', session_id: 'K' } as any)
      id = 'Z'
      await bash($, 'true')
      await bash($, 'true')
      id = 'Y'
      await bash($, 'true')
      id = 'K'
      await bash($, 'true')
      expect({ rows: await rows($), store: tickets(store) }).toEqual({ rows: ['other tree: k1 · trivial'], store: { 'ticket:K': 'k1', 'ticket:Y': 'wt-1' } })
    })

    for (const isNewSkill of [false, true]) {
      test(`Z22 lane 3a B4: a /clear mark Y to K, the id back to Y before any update under K, then K (a skill in Y: ${isNewSkill}): K keeps its own saved ticket`, { options: HIDE }, async ($, on) => {
        const store = new Map<string, unknown>([['ticket:K', { ticket: 'k1', at: STARTED }]])
        let id = 'Y'
        world(on, four(), ROOT, [], new Set(), { store, id: () => id })
        on('classic.SessionStart', () => ({}) as any)
        await skill($, 'run wt-1')
        await bash($, 'true')
        await $.classic.SessionStart({ source: 'clear', session_id: 'K' } as any)
        await bash($, 'true')
        if (isNewSkill) {
          await skill($, 'run new-2')
          await bash($, 'true')
        }
        id = 'K'
        await bash($, 'true')
        expect(tickets(store)['ticket:K']).toBe('k1')
      })
    }

    test('Z23 lane 3b K5: a resume whose store read fails, then back to X: X\'s saved ticket is read in again', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'X'
      const fail = new Set<string>()
      world(on, four(), ROOT, [], fail, { store, id: () => id })
      await bash($, 'true')
      const first = await rows($)
      id = 'Y'
      fail.add('store')
      await bash($, 'true')
      fail.delete('store')
      id = 'X'
      await bash($, 'true')
      expect({ first, back: await rows($), store: tickets(store) }).toEqual({ first: ['main-1 · trivial'], back: ['main-1 · trivial'], store: { 'ticket:X': 'main-1' } })
    })

    test('Z24 D2: one refresh read Y, then a skill call whose id read fails, then the id changes to X: X keeps its own saved ticket', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      const fail = new Set<string>()
      world(on, four(), ROOT, [], fail, { store, id: () => id })
      await bash($, 'true')
      fail.add('id')
      await skill($, 'run wt-1')
      await bash($, 'true')
      fail.delete('id')
      id = 'X'
      await bash($, 'true')
      expect({ rows: await rows($), store: tickets(store) }).toEqual({ rows: ['main-1 · trivial'], store: { 'ticket:X': 'main-1' } })
    })

    test('Z25 lane 3a B1: a skill call that lands while the resume writes session state: the state keeps the skill\'s ticket', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      world(on, four(), ROOT, [], new Set(), { store, id: () => id })
      let release: () => void = () => undefined
      const gate = new Promise<void>(r => { release = r })
      let isArmed = false
      let isHeld = false
      let reach: () => void = () => undefined
      const reached = new Promise<void>(r => { reach = r })
      let landed: unknown = 'none'
      on('state.set', (async (_$: any, e: any, next: any) => {
        if (isArmed && !isHeld && e.key === 'own' && e.value?.ticket === null && e.value?.for === null) {
          isHeld = true
          reach()
          await gate
        }
        const out = await next(e)
        if (e.key === 'own' && ((out as any)?.value?.isSet ?? (out as any)?.isSet) === true) landed = e.value
        return out
      }) as any)
      await skill($, 'run wt-1')
      await bash($, 'true')
      id = 'X'
      isArmed = true
      const p1 = bash($, 'true')
      await reached
      await typed($, 'plan new-2')
      release()
      await p1
      await bash($, 'true')
      expect(landed).toEqual({ ticket: 'new-2', isArmed: false, for: 'X' })
    })

    // Fix-review lane 1 (reports/fix1/report.md): its reproductions.
    test('Z26 lane fix1 N1: a refresh that read Y, held in its restore while a refresh under X (no ticket) runs; then back to Y: Y shows its saved ticket', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:Y', { ticket: 'wt-1', at: STARTED }]])
      let id = 'Y'
      const g = gated('ticket:Y')
      world(on, four(), ROOT, [], new Set(), { store, id: () => id, hold: g.hold } as any)
      const first = bash($, 'true')
      await g.reached
      id = 'X'
      await bash($, 'true')
      g.release()
      await first
      id = 'Y'
      await bash($, 'true')
      const back = await rows($)
      await bash($, 'true')
      const again = await rows($)
      expect({ back, again, store: tickets(store) }).toEqual({ back: ['other tree: wt-1 · trivial'], again: ['other tree: wt-1 · trivial'], store: { 'ticket:Y': 'wt-1' } })
    })

    test('Z27 lane fix1 P9: a skill call whose id read fails after a refresh read Y, its ticket listed nowhere; then the id changes to X: X keeps its saved ticket', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      const fail = new Set<string>()
      world(on, four(), ROOT, [], fail, { store, id: () => id })
      await bash($, 'true')
      fail.add('id')
      await skill($, 'run zz-9')
      fail.delete('id')
      id = 'X'
      await bash($, 'true')
      expect({ rows: await rows($), store: tickets(store) }).toEqual({ rows: ['main-1 · trivial'], store: { 'ticket:X': 'main-1' } })
    })

    test('Z28 lane fix1 C-b2: the id read once, by a skill call; every later read fails through a second skill call; then X: X keeps its saved ticket', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      let n = 0
      let isLate = true
      world(on, four(), ROOT, [], new Set(), { store, id: () => id, hold: { 'session.id': async () => { n += 1; if (n >= 2 && isLate) throw new Error('id failed'); return undefined } } } as any)
      await skill($, 'run zz-9')
      await skill($, 'run zz-8')
      isLate = false
      id = 'X'
      await bash($, 'true')
      expect({ rows: await rows($), store: tickets(store) }).toEqual({ rows: ['main-1 · trivial'], store: { 'ticket:X': 'main-1' } })
    })

    test('Z29 lane fix2 G1: the only id read that answers is the session.load hook\'s (Y, skipped swap); a skill call whose read fails; then X: the ticket is set for Y and dropped; X keeps main-1', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      let isOpen = false
      let isFailing = true
      let reads = 0
      world(on, four(), ROOT, [], new Set(), { store, id: () => id, hold: {
        'session.id': async () => { if (isOpen) { isOpen = false; reads += 1; return undefined } if (isFailing) throw new Error('id failed'); return undefined } } } as any)
      on('session.load', async () => ({ skip: 'kit' }) as any)
      isOpen = true
      await $.session.load({ id: 'Y' } as any)
      await skill($, 'run zz-9')
      isFailing = false
      id = 'X'
      await bash($, 'true')
      expect({ reads, rows: await rows($), store: tickets(store) }).toEqual({ reads: 1, rows: ['main-1 · trivial'], store: { 'ticket:X': 'main-1' } })
    })

    // Z30 lane fix2 F-S: the held Y refresh is released while the skill call's id read answers X, k microtasks before it (k=0 pins mutant Mc, k=2 the overwrite 2de058a fixed).
    for (const k of [0, 2]) {
      test(`Z30 lane fix2 F-S k=${k}: a refresh that read Y held in its restore, released k microtasks before a skill call's id read answers X: Y keeps wt-1, X gets new-2`, { options: HIDE }, async ($, on) => {
        const store = new Map<string, unknown>([['ticket:Y', { ticket: 'wt-1', at: STARTED }]])
        let id = 'Y'
        const g = gated('ticket:Y')
        let isArmed = false
        world(on, four(), ROOT, [], new Set(), { store, id: () => id, hold: { ...g.hold,
          'session.id': async () => { if (isArmed) { isArmed = false; g.release(); for (let i = 0; i < k; i += 1) await Promise.resolve() } return undefined } } } as any)
        const first = bash($, 'true')
        await g.reached
        id = 'X'
        isArmed = true
        await skill($, 'run new-2')
        await first
        await bash($, 'true')
        expect({ rows: await rows($), store: tickets(store) }).toEqual({ rows: ['other tree: new-2 · trivial'], store: { 'ticket:X': 'new-2', 'ticket:Y': 'wt-1' } })
      })
    }

    test('Z31 lane fix4 K1: a skill call\'s id read that answers inside an open swap counts; then skill k1 with failed reads; then X: k1 for X', { options: HIDE }, async ($, on) => {
      const store = new Map<string, unknown>([['ticket:X', { ticket: 'main-1', at: STARTED }]])
      let id = 'Y'
      let isFailing = false
      let reads = 0
      world(on, four(), ROOT, [], new Set(), { store, id: () => id, hold: {
        'session.id': async () => { if (isFailing) throw new Error('id failed'); reads += 1; return undefined } } } as any)
      let open!: () => void
      const gate = new Promise<void>(r => { open = r })
      let entered!: () => void
      const reached = new Promise<void>(r => { entered = r })
      on('session.load', async () => { entered(); await gate; return { skip: 'kit' } as any })
      await bash($, 'true')
      const first = $.session.load({ messages: [] } as any)
      await reached
      id = 'X'
      const before = reads
      await skill($, 'run new-2')
      const readX = reads - before
      open()
      await first
      isFailing = true
      await skill($, 'run k1')
      isFailing = false
      await bash($, 'true')
      expect({ readX, rows: await rows($), store: tickets(store) }).toEqual({ readX: 2, rows: ['other tree: k1 · trivial'], store: { 'ticket:X': 'k1' } })
    })

    test('Z9 isResumeSwap and boundOf over the shapes the docs and the engine give', () => {
      // d.ts SessionLoadInput: `{ id }` resumes, `{ messages: [] }` clears, `{ messages }` branches, both rewind; no id, a new session.
      expect(model.isResumeSwap({ id: 'X' })).toBe(true)
      expect(model.isResumeSwap({ messages: [] })).toBe(false)
      expect(model.isResumeSwap({ messages: [{}, {}, {}] })).toBe(false)
      expect(model.isResumeSwap({ id: 'Y', messages: [] })).toBe(false)
      expect(model.isResumeSwap({})).toBe(false)
      expect(model.isResumeSwap({ id: '' })).toBe(false)
      expect(model.boundOf({ id: 'X' })).toBe('X')
      expect(model.boundOf({ skip: 'on hold' })).toBe(null)
      expect(model.boundOf({ id: '' })).toBe(null)
      expect(model.boundOf({ id: 7 })).toBe(null)
      expect(model.boundOf(null)).toBe(null)
      expect(model.boundOf(undefined)).toBe(null)
    })
  })
})

describe('run review (Q6): lane 3a reproductions', () => {
  const at = (tree: string, ticket: string, when = STARTED + 5): [string, File] => [`${tree}/.shawarma/active-${ticket}`, { text: `${ticket}\ntrivial\n`, mtimeMs: when }]
  const rows = async ($: any): Promise<string[]> =>
    ((await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND }))
      .findAll({ type: 'Text' })) as any[]).map(one => (one.text as string).replace(/ · since.*/, ''))
  const V = `${ROOT}/.worktrees/v`
  const settle = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => (globalThis as any).setTimeout(r, 1)) }
  const never = () => new Promise<never>(() => undefined)

  test('Q6-1 the 15 s check lists the new marker while the writing Bash call is still running', { options: ON }, async ($, on) => {
    let release!: () => void
    const gate = new Promise<void>(r => (release = r))
    const log: string[] = []
    const clock = world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, log, new Set(), { after: (e: any) => (String(e.command ?? '').startsWith('mark ') ? gate : undefined) })
    await bash($, 'true')
    await clock.advance(10_000)
    const call = bash($, `mark ${WT} wt-7 10000`)
    await settle()
    const n0 = log.length
    await clock.advance(15_000)
    await settle()
    const during = log.slice(n0).filter(l => l === `list ${WT}/.shawarma`).length
    release()
    await call
    await bash($, 'true')
    expect({ during, rows: await rows($) }).toEqual({ during: 1, rows: ['main-1 · trivial', 'other tree: wt-7 · trivial'] })
  })

  test('Q6-1c control: same long call, no check in between', { options: ON }, async ($, on) => {
    let release!: () => void
    const gate = new Promise<void>(r => (release = r))
    const clock = world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { after: (e: any) => (String(e.command ?? '').startsWith('mark ') ? gate : undefined) })
    await bash($, 'true')
    await clock.advance(10_000)
    const call = bash($, `mark ${WT} wt-7 10000`)
    await settle()
    await clock.advance(2_000)
    release()
    await call
    expect(await rows($)).toEqual(['main-1 · trivial', 'other tree: wt-7 · trivial'])
  })

  test('Q6-2 a parallel Write (4 s later) refreshes while the marker-writing Bash call runs', { options: ON }, async ($, on) => {
    let release!: () => void
    const gate = new Promise<void>(r => (release = r))
    const clock = world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { after: (e: any) => (String(e.command ?? '').startsWith('mark ') ? gate : undefined) })
    await bash($, 'true')
    await clock.advance(10_000)
    const call = bash($, `mark ${WT} wt-7 10000`)
    await settle()
    await clock.advance(4_000)
    await write($, `${ROOT}/notes.txt`, 'x')
    release()
    await call
    await bash($, 'true')
    expect(await rows($)).toEqual(['main-1 · trivial', 'other tree: wt-7 · trivial'])
  })

  for (const name of ['session.id', 'session.root', 'store.get', 'store.keys', 'store.set', 'store.delete']) {
    test(`Q6-5 ${name} never answers: the Bash call still answers within 2 s of engine clock`, { options: ON }, async ($, on) => {
      const store = new Map<string, unknown>([['claims:old', { trees: [], at: 0 }]])
      const clock = world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store,
        hold: { [name]: () => never() } })
      let done = false
      drop(bash($, 'true').then(() => { done = true }))
      await settle()
      await clock.advance(2_000)
      await settle()
      await clock.advance(60_000)
      await settle()
      expect(done).toBe(true)
    })
  }

  for (const [label, value] of [['null', null], ['an object', {}], ['a string', 'claims:x']] as const) {
    test(`Q6-6 store.keys answers ${label}: the entry for this id is still written`, { options: ON }, async ($, on) => {
      const store = new Map<string, unknown>()
      world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store,
        hold: { 'store.keys': () => Promise.resolve({ value }) } })
      await $.tool.call({ tool: 'Skill', skill: 'strandic:shawarma', args: 'run main-1' } as any)
      await bash($, 'true')
      expect((store.get(`ticket:${SESSION}`) as any)?.ticket).toBe('main-1')
    })
  }

  test('Q6-7 session.id answers undefined: no shared key written', { options: ON }, async ($, on) => {
    const store = new Map<string, unknown>()
    world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store,
      hold: { 'session.id': () => Promise.resolve({ value: undefined }) } })
    await bash($, 'true')
    expect([...store.keys()]).toEqual([])
  })

  test('Q6-9 a session in no repository writes no store entry', { options: ON }, async ($, on) => {
    const store = new Map<string, unknown>()
    world(on, new Map(), '/scratch', [], new Set(), { store, noRepo: true, worktree: { exitCode: 128, stdout: '' } })
    await bash($, 'true')
    expect([...store.entries()]).toEqual([])
  })

  test('Q6-10 a worktree path with spaces and unicode; git lists NFC, the cwd is NFD (real path NFD)', { options: ON }, async ($, on) => {
    const SP = `${ROOT}/.worktrees/w x`
    const NFC = `${ROOT}/.worktrees/café`
    const NFD = `${ROOT}/.worktrees/café`
    let cwdNow = `${SP}/src`
    world(on, new Map([at(ROOT, 'main-1', STARTED + 6), at(SP, 'sp-1'), at(NFC, 'u-1')]), ROOT, [], new Set(), { trees: [ROOT, SP, NFC], cwdNow: () => cwdNow, links: { [NFC]: NFD } })
    await bash($, 'true')
    expect(await rows($)).toEqual(['sp-1 · trivial', 'other tree: main-1 · trivial', 'other tree: u-1 · trivial'])
    cwdNow = `${NFD}/src`
    await bash($, 'true')
    expect((await rows($))[0]).toBe('u-1 · trivial')
  })

})

describe('run review round 3 (Q7): lane 3a-fix reproductions', () => {
  const at = (tree: string, ticket: string, when = STARTED + 5): [string, File] => [`${tree}/.shawarma/active-${ticket}`, { text: `${ticket}\ntrivial\n`, mtimeMs: when }]
  const rows = async ($: any): Promise<string[]> =>
    ((await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND }))
      .findAll({ type: 'Text' })) as any[]).map(one => (one.text as string).replace(/ · since.*/, ''))
  const V = `${ROOT}/.worktrees/v`
  const T0 = STARTED + 120_000
  const settle = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => (globalThis as any).setTimeout(r, 1)) }
  const never = () => new Promise<never>(() => undefined)
  const turnEnd = ($: any) => $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any)

  test('Q7-1 (N1) a long subagent call outlives a main turn end and 64 main writes; it writes its marker at its end: own run', { options: ON }, async ($, on) => {
    let release!: () => void
    const gate = new Promise<void>(r => (release = r))
    const files = new Map([at(ROOT, 'main-1', STARTED + 6)])
    const clock = world(on, files, ROOT, [], new Set(), { after: (e: any) => (e.command === 'long' ? gate : undefined) })
    await bash($, 'true')
    const call = $.tool.call({ tool: 'Bash', command: 'long', agentId: 'a1' } as any)
    await settle()
    await turnEnd($)
    for (let i = 0; i < 64; i++) await write($, `${ROOT}/src/f${i}.ts`, 'x')
    await clock.advance(10_000)
    files.set(...at(WT, 'wt-7', T0 + 10_000))
    release()
    await call
    expect(await rows($)).toEqual(['main-1 · trivial', 'other tree: wt-7 · trivial'])
  })

  test('Q7-3 (N3) other sessions\' entries whose store.get runs past 2 s: kept, and the call answers within 2 advances', { options: ON }, async ($, on) => {
    const store = new Map<string, unknown>()
    for (let i = 0; i < 100; i++) store.set(`claims:o${i}`, { trees: ['/other'], at: T0 - 1000 })
    const clock = world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store,
      hold: { 'store.get': (e: any) => (e.key === `claims:${SESSION}` ? undefined : never()) } })
    let done = false
    drop(bash($, 'true').then(() => { done = true }))
    let advances = 0
    while (!done && advances < 400) { await settle(5); await clock.advance(2_000); advances += 1 }
    await settle()
    const others = [...store.keys()].filter(k => k.startsWith('claims:o')).length
    expect({ advances, others }).toEqual({ advances: 1, others: 100 })
  })

})

describe('skills-bnbu: one deadline per prune pass (Q1); a failed read skipped, sessions start apart (Q2)', () => {
  const at = (tree: string, ticket: string, when = STARTED + 5): [string, File] => [`${tree}/.shawarma/active-${ticket}`, { text: `${ticket}\ntrivial\n`, mtimeMs: when }]
  const T0 = STARTED + 120_000
  const DAY = 24 * 3600 * 1000
  const settle = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => (globalThis as any).setTimeout(r, 1)) }
  const never = () => new Promise<never>(() => undefined)
  /** Engine seconds until `work` settles, advancing 1 s at a time (at most 400). */
  const held = async (clock: any, work: Promise<unknown>): Promise<number> => {
    let done = false
    drop(work.then(() => { done = true }, () => { done = true }))
    let seconds = 0
    await settle(5)
    while (!done && seconds < 400) { await clock.advance(1_000); seconds += 1; await settle(5) }
    return seconds
  }
  const left = (store: Map<string, unknown>, prefix: string) => [...store.keys()].filter(k => k.startsWith(prefix)).length

  // Hand count: the own read, then reads asked at 0, ms, 2ms… after it while under 2 000 ms: 4 at 500 ms, 2 at 1 900 ms.
  for (const [ms, reads] of [[500, 5], [1_900, 3]] as const) {
    test(`U1 every store.get answers in ${ms} ms, 100 fresh other entries: the first Bash call is held 4 s or less, ${reads} reads asked`, { options: ON }, async ($, on) => {
      const store = new Map<string, unknown>()
      for (let i = 0; i < 100; i++) store.set(`claims:o${i}`, { trees: ['/other'], at: T0 - 1000 })
      // Each read answers `ms` of engine clock after it was asked; the loop below releases it.
      let t = 0
      let asked = 0
      const pending: { due: number; go: () => void }[] = []
      const clock = world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store,
        hold: { 'store.get': () => new Promise<undefined>(r => { asked++; pending.push({ due: t + ms, go: () => r(undefined) }) }) } })
      let done = false
      drop(bash($, 'true').then(() => { done = true }, () => { done = true }))
      await settle(5)
      while (!done && t < 10_000) {
        await clock.advance(100)
        t += 100
        for (const one of pending.filter(p => p.due <= t)) { pending.splice(pending.indexOf(one), 1); one.go() }
        await settle(3)
      }
      await settle(5)
      expect({ heldMs: t <= 4_000 ? 'at most 4000' : t, asked, others: left(store, 'claims:o') }).toEqual({ heldMs: 'at most 4000', asked: reads, others: 100 })
    })
  }

  test('U2 store.delete never answers, 100 expired other entries: the first Bash call is held 2 s or less, 2 reads asked', { options: ON }, async ($, on) => {
    const store = new Map<string, unknown>()
    for (let i = 0; i < 100; i++) store.set(`claims:o${i}`, { trees: ['/other'], at: T0 - 31 * DAY })
    let gets = 0
    const clock = world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store,
      hold: { 'store.delete': () => never(), 'store.get': () => { gets += 1; return undefined } } })
    const seconds = await held(clock, bash($, 'true'))
    await settle(5)
    // Hand count: the own read, then one other read whose delete hangs until the deadline ends the pass.
    expect({ atMost2: seconds <= 2, gets }).toEqual({ atMost2: true, gets: 2 })
  })

  test('U3 the first-inserted other entry\'s read rejects: it is kept, and the 50 expired entries after it are deleted', { options: ON }, async ($, on) => {
    const store = new Map<string, unknown>([['claims:bad', { trees: ['/other'], at: T0 - 31 * DAY }]])
    for (let i = 0; i < 50; i++) store.set(`claims:old-${i}`, { trees: ['/other'], at: T0 - 31 * DAY })
    world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store,
      hold: { 'store.get': (e: any) => (e.key === 'claims:bad' ? Promise.reject(new Error('unreadable')) : undefined) } })
    await bash($, 'true')
    expect({ bad: store.has('claims:bad'), old: left(store, 'claims:old-') }).toEqual({ bad: true, old: 0 })
  })

  test('U4 the first-inserted other entry\'s read never answers: three session ids in turn still delete expired entries', { options: ON }, async ($, on) => {
    const store = new Map<string, unknown>([['claims:hang', { trees: ['/other'], at: T0 - 31 * DAY }]])
    for (let i = 0; i < 150; i++) store.set(`claims:old-${String(i).padStart(3, '0')}`, { trees: ['/other'], at: T0 - 31 * DAY })
    let id = 'a'
    const clock = world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store, id: () => id,
      hold: { 'store.get': (e: any) => (e.key === 'claims:hang' ? never() : undefined) } })
    const seen: number[] = []
    for (const next of ['a', 'b', 'c']) {
      id = next
      await held(clock, bash($, 'true'))
      seen.push(left(store, 'claims:old-'))
    }
    // skills-4zmj: a session with no ticket writes no entry, so each pass starts over fewer keys than in 0.3.x (16 then).
    expect({ seen, hang: store.has('claims:hang') }).toEqual({ seen: [50, 6, 0], hang: true })
  })

  test('U6 a listed entry whose read answers none: kept (not deleted as malformed)', { options: ON }, async ($, on) => {
    const store = new Map<string, unknown>([['claims:live', { trees: ['/other'], at: T0 - 1000 }], ['claims:old', { trees: ['/other'], at: T0 - 31 * DAY }]])
    world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store,
      hold: { 'store.get': (e: any) => (e.key === 'claims:live' ? Promise.resolve({ value: undefined }) : undefined) } })
    await bash($, 'true')
    expect({ live: store.has('claims:live'), old: store.has('claims:old') }).toEqual({ live: true, old: false })
  })

  test('U7 session start, every store.get answering in 1900 ms, 100 fresh other entries: held 4 s or less, 3 reads asked', { options: ON }, async ($, on) => {
    const store = new Map<string, unknown>()
    for (let i = 0; i < 100; i++) store.set(`claims:o${i}`, { trees: ['/other'], at: T0 - 1000 })
    let t = 0
    let asked = 0
    const pending: { due: number; go: () => void }[] = []
    const clock = world(on, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store,
      hold: { 'store.get': () => new Promise<undefined>(r => { asked++; pending.push({ due: t + 1_900, go: () => r(undefined) }) }) } })
    let done = false
    drop($.session.start({ source: 'startup', cwd: ROOT } as any).then(() => { done = true }, () => { done = true }))
    await settle(5)
    while (!done && t < 10_000) {
      await clock.advance(100)
      t += 100
      for (const one of pending.filter(p => p.due <= t)) { pending.splice(pending.indexOf(one), 1); one.go() }
      await settle(3)
    }
    await settle(5)
    expect({ heldMs: t <= 4_000 ? 'at most 4000' : t, asked, others: left(store, 'claims:o') }).toEqual({ heldMs: 'at most 4000', asked: 3, others: 100 })
  })

  test('U5 pruneStart: FNV-1a of the id, mod the key count; 0 for no keys', () => {
    const start = (model as any).pruneStart as ((id: string, n: number) => number) | undefined
    expect(typeof start).toBe('function')
    expect([start!('sess-1', 151), start!('sess-1', 51), start!('a', 152), start!('', 5), start!('sess-1', 1), start!('x', 0)])
      .toEqual([6, 26, 36, 1, 0, 0])
  })
  test('K9 (review W3-2) after the first Bash call and a 10 s advance, no 2 s timer resolves: the pass cancels its deadline', { options: ON }, async ($, on) => {
    const store = new Map<string, unknown>()
    for (let i = 0; i < 5; i++) store.set(`claims:o${i}`, { trees: ['/other'], at: T0 - 1000 })
    const fired: number[] = []
    // The clock.after handler, wrapped: each 2 s timer that resolves is recorded.
    const tapped = ((name: string, ...args: any[]) => {
      if (name === 'clock.after') {
        const h = args[args.length - 1]
        args[args.length - 1] = async (...a: any[]) => { const r = await h(...a); if (a[1]?.ms === 2_000) fired.push(a[1].ms); return r }
      }
      return (on as any)(name, ...args)
    }) as any
    const clock = world(tapped, new Map([at(ROOT, 'main-1', STARTED + 6)]), ROOT, [], new Set(), { store })
    await bash($, 'true')
    await clock.advance(10_000)
    expect(fired.length).toBe(0)
  })
})

describe('cm2l: the 15 s check survives a failed pass', () => {
  const DEC = `${DIR}/decisions.md`
  const dec = (n: number, at: number): [string, File] =>
    [DEC, { text: Array.from({ length: n }, (_, i) => `2026-11-20 | Q${i + 1} RULING | A | x\n`).join(''), mtimeMs: at }]
  const pane = async ($: any): Promise<string> => {
    const view = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane', requestId: 'shawarma-companion',
      props: {} } as any)
    return (await view.findAll({ type: 'Text' })).map((one: any) => one.text as string).join('\n')
  }

  test('C1 decisions.md fails to read once in the check: a problem row, then the full row within 15 s', { options: ON }, async ($, on) => {
    const fail = new Set<string>()
    const files = new Map([plan, dec(1, 1)])
    const clock = world(on, files, ROOT, [], fail)
    await write($, MARKER, MARKER_TEXT('run W1'))
    expect(await bandText($)).toBe('skills-x — the thing · run W1 · since 14:01 · 1 decision')
    files.set(...dec(2, 2))
    fail.add(`read ${DEC}`)
    await clock.advance(15_000)
    expect(await bandText($)).toBe('shawarma: skills-x: could not be read')
    fail.delete(`read ${DEC}`)
    await clock.advance(15_000)
    expect(await bandText($)).toBe('skills-x — the thing · run W1 · since 14:01 · 2 decisions')
  })

  test('C2 a read that keeps failing: the problem row stays, read again once each 15 s (Q2)', { options: ON }, async ($, on) => {
    const log: string[] = []
    const fail = new Set<string>()
    const files = new Map([plan, dec(1, 1)])
    const clock = world(on, files, ROOT, log, fail)
    await write($, MARKER, MARKER_TEXT('run W1'))
    files.set(...dec(2, 2))
    fail.add(`read ${DEC}`)
    await clock.advance(15_000)
    const n0 = log.length
    await clock.advance(60_000)
    expect(log.slice(n0).filter(line => line === `read ${DEC}`).length).toBe(4)
    expect(await bandText($)).toBe('shawarma: skills-x: could not be read')
  })

  test('C3 the check\'s exists rejects once on a not-found row: the check goes on and follows a later marker change', { options: ON }, async ($, on) => {
    const st = { boom: false }
    const files = new Map<string, File>()
    const clock = world(on, files, ROOT, [], new Set(), { hold: { 'fs.exists': (e: any) =>
      (st.boom && e.path === DIR ? (st.boom = false, Promise.reject(new Error('EACCES'))) : undefined) } })
    await write($, MARKER, MARKER_TEXT('run W1'))
    expect(await bandText($)).toMatch(/plan dir not found/)
    st.boom = true
    await clock.advance(15_000)
    // The row as before the failed call: the step and the problem, both hand-written (lane flag on a copied prefix).
    expect(await bandText($)).toMatch(/· run W1 ·/)
    expect(await bandText($)).toMatch(/· plan dir not found: \/repo\/docs\/plans\/2026-10-16-skills-x-thing$/)
    files.set(MARKER, { text: MARKER_TEXT('run W2'), mtimeMs: STARTED + 200_000 })
    await clock.advance(15_000)
    expect(await bandText($)).toMatch(/· run W2 ·/)
  })

  test('C4 (skills-0wsk) a check that throws: no row, no more-row, the pane says so; both back within 15 s', { options: { ...ON, others: 'count' } }, async ($, on) => {
    const st = { boom: false }
    const files = new Map([plan, [`${WT}/.shawarma/active-skills-y`, { text: 'skills-y\ntrivial\n', mtimeMs: STARTED + 70_000 }] as [string, File]])
    const clock = world(on, files, ROOT, [], new Set(), { hold: { 'clock.now': () =>
      (st.boom ? (st.boom = false, Promise.reject(new Error('clock failed'))) : undefined) } })
    await write($, MARKER, MARKER_TEXT('run W1'))
    const BIG = { ...BAND, maxRows: 8, scroll: { offset: 0, bodyRows: 8 } }
    const band = async (): Promise<string[]> =>
      (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
        .findAll({ type: 'Text' })).map((one: any) => one.text as string)
    await clock.advance(15_000)
    expect(await band()).toEqual(['skills-x — the thing · run W1 · since 14:01 · 0 decisions', '1 other run'])
    st.boom = true
    await clock.advance(15_000)
    expect(await band()).toEqual([])
    expect(await pane($)).toBe('Shawarma state could not be read.')
    await clock.advance(15_000)
    expect(await band()).toEqual(['skills-x — the thing · run W1 · since 14:01 · 0 decisions', '1 other run'])
  })

  test('C5 a refresh that fails inside the check: the check goes on and draws the row again', { options: ON }, async ($, on) => {
    const fail = new Set<string>()
    const files = new Map([plan])
    const clock = world(on, files, ROOT, [], fail)
    await write($, MARKER, MARKER_TEXT('run W1'))
    files.set(MARKER, { text: MARKER_TEXT('run W2'), mtimeMs: STARTED + 200_000 })
    fail.add('usage')
    await clock.advance(15_000)
    expect(await bandText($)).toBe(undefined)
    fail.delete('usage')
    await clock.advance(15_000)
    expect(await bandText($)).toMatch(/^skills-x — the thing · run W2 ·/)
  })

  for (const site of ['marker', 'plan.md', 'exists'] as const) {
    test(`C6 ${site} fails once in the check: the problem row, then the full row within 15 s (Q1, lane A1)`, { options: ON }, async ($, on) => {
      const fail = new Set<string>()
      const st = { boom: false }
      const files = new Map([plan, dec(1, 1)])
      const clock = world(on, files, ROOT, [], fail, { hold: { 'fs.exists': (e: any) =>
        (st.boom && e.path === DIR ? (st.boom = false, Promise.reject(new Error('EACCES'))) : undefined) } })
      await write($, MARKER, MARKER_TEXT('run W1'))
      files.set(MARKER, { text: MARKER_TEXT('run W2'), mtimeMs: STARTED + 125_000 })
      files.set(`${DIR}/plan.md`, { text: '# skills-x — the new thing\n', mtimeMs: 3 })
      if (site === 'marker') fail.add(`read ${MARKER}`)
      if (site === 'plan.md') fail.add(`read ${DIR}/plan.md`)
      if (site === 'exists') { fail.add(`list ${DIR}`); st.boom = true }
      await clock.advance(15_000)
      expect(await bandText($)).toBe('shawarma: skills-x: could not be read')
      fail.clear()
      await clock.advance(15_000)
      expect(await bandText($)).toBe('skills-x — the new thing · run W2 · since 14:02 · 1 decision')
    })
  }

  test('C11 a stale unreadable row keeps its stale label, which wins over earlier session (review 3b F1)', { options: ON }, async ($, on) => {
    const S = `${ROOT}/.shawarma/active-skills-s`
    const files = new Map<string, File>([[S, { text: 'skills-s\ntrivial\n', mtimeMs: STARTED + 120_000 - 13 * 3_600_000 }]])
    world(on, files, ROOT, [], new Set([`read ${S}`]))
    await bash($, 'true')
    const BIG = { ...BAND, maxRows: 8, scroll: { offset: 0, bodyRows: 8 } }
    const band = (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
      .findAll({ type: 'Text' })).map((one: any) => one.text as string)
    expect(band).toEqual(['stale: shawarma: skills-s: could not be read'])
  })

  test('C7 labels on an unreadable row: other tree, earlier session (lane A2)', { options: ON }, async ($, on) => {
    const Y = `${WT}/.shawarma/active-skills-y`
    const Z = `${ROOT}/.shawarma/active-skills-z`
    const fail = new Set<string>([`read ${Y}`, `read ${Z}`])
    const files = new Map<string, File>([[Y, { text: 'skills-y\ntrivial\n', mtimeMs: STARTED + 70_000 }],
      [Z, { text: 'skills-z\ntrivial\n', mtimeMs: STARTED - 60_000 }]])
    world(on, files, ROOT, [], fail)
    await bash($, 'true')
    const BIG = { ...BAND, maxRows: 8, scroll: { offset: 0, bodyRows: 8 } }
    const band = (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BIG } as any))
      .findAll({ type: 'Text' })).map((one: any) => one.text as string)
    expect(band).toEqual(['earlier session: shawarma: skills-z: could not be read', 'other tree: shawarma: skills-y: could not be read'])
  })

  test('C8 the command opens the pane on an unreadable first row (lane A10)', { options: ON }, async ($, on) => {
    const fail = new Set<string>()
    world(on, new Map([plan]), ROOT, [], fail)
    await write($, MARKER, MARKER_TEXT('run W1'))
    fail.add(`read ${MARKER}`)
    await bash($, 'true')
    await $.command.run({ command: 'shawarma-companion', args: '' } as any)
    expect(await pane($)).toBe(`shawarma: skills-x: could not be read (${MARKER})`)
  })

  for (const n of [20, 40]) {
    test(`C9 cost: ${n} unreadable trivial markers, one tree: 21 fs calls per check pass (Q2, lane A9)`, { options: ON }, async ($, on) => {
      const log: string[] = []
      const files: Files = new Map()
      const fail = new Set<string>()
      for (let i = 0; i < n; i += 1) files.set(`${ROOT}/.shawarma/active-c-${i}`, { text: `c-${i}\ntrivial\n`, mtimeMs: STARTED + 100 + i })
      const clock = world(on, files, ROOT, log, fail, { trees: [ROOT] })
      for (let i = 0; i < n; i += 1) fail.add(`read ${ROOT}/.shawarma/active-c-${i}`)
      await bash($, 'true')
      await clock.advance(15_000)
      const n0 = log.length
      await clock.advance(60_000)
      // Each pass: one listing of the tree's .shawarma, then one marker read per drawn row, at most 20 rows.
      expect((log.length - n0) / 4).toBe(1 + 20)
    })
  }

  test('C10 the plan dir fails to list once in the check: the full row within 15 s (Q4, lane A1+)', { options: ON }, async ($, on) => {
    const fail = new Set<string>()
    const files = new Map([plan, dec(1, 1)])
    const clock = world(on, files, ROOT, [], fail)
    await write($, MARKER, MARKER_TEXT('run W1'))
    files.set(...dec(2, 2))
    fail.add(`list ${DIR}`)
    await clock.advance(15_000)
    expect(await bandText($)).toMatch(/· plan dir not readable: \/repo\/docs\/plans\/2026-10-16-skills-x-thing$/)
    fail.clear()
    await clock.advance(15_000)
    expect(await bandText($)).toBe('skills-x — the thing · run W1 · since 14:01 · 2 decisions')
  })

  test('G1 a refresh that fails with no check running starts none', { options: ON }, async ($, on) => {
    const log: string[] = []
    const fail = new Set<string>(['usage'])
    const clock = world(on, new Map([plan]), ROOT, log, fail)
    await write($, MARKER, MARKER_TEXT('run W1'))
    const n0 = log.length
    await clock.advance(60_000)
    expect(log.length).toBe(n0)
  })
})

describe('skills-lhwh: the pane lists only the dated rows the band counts', () => {
  const paneText = async ($: any): Promise<string> => {
    const pane = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane',
      requestId: 'shawarma-companion', props: {} } as any)
    return (await pane.find({ type: 'Markdown' }))?.props.text ?? ''
  }
  const open = async ($: any, on: any, text: string) => {
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 5 }], plan,
      [`${DIR}/decisions.md`, { text, mtimeMs: 0 }]]), ROOT, [])
    await bash($, 'true')
    await bandText($)
    await $.ui.press({ plugin: 'shawarma-companion', key: `row:${TICKET}` })
    return (await paneText($)).split('### Decisions\n\n')[1]?.split('\n\n')[0]
  }

  test('L1 heading, blank, header and wrapped lines are not drawn as bullets', { options: ON }, async ($, on) => {
    expect(await open($, on, [
      '# skills-x decisions', '', '`<date> | <label> | <decision> | <why>`',
      '2026-10-21 | Q1 RULING | a | b', '| date | label | decision | why |', '| ---- | ----- | -------- | --- |',
      '| 2026-10-24 | D1 DEFAULT | g | h |', '  wrapped text of the row above', '', '2026-10-25 | D2 DEFAULT | c | d', '',
    ].join('\n'))).toBe('- 2026-10-21 | Q1 RULING | a | b\n- | 2026-10-24 | D1 DEFAULT | g | h |\n- 2026-10-25 | D2 DEFAULT | c | d')
  })

  test('L2 a decisions.md with no dated row reads none recorded', { options: ON }, async ($, on) => {
    expect(await open($, on, '# skills-x decisions\n\n')).toBe('_None recorded._')
  })
})

describe('skills-oz54: every session call gives up after 2 s', () => {
  const at = (tree: string, ticket: string, when = STARTED + 5): [string, File] => [`${tree}/.shawarma/active-${ticket}`, { text: `${ticket}\ntrivial\n`, mtimeMs: when }]
  const settle = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => (globalThis as any).setTimeout(r, 1)) }
  const never = () => new Promise<never>(() => undefined)
  /** Engine seconds until `work` settles, advancing 1 s at a time (at most 60). */
  const held = async (clock: any, work: Promise<unknown>): Promise<number> => {
    let done = false
    drop(work.then(() => { done = true }, () => { done = true }))
    let seconds = 0
    await settle(5)
    while (!done && seconds < 60) { await clock.advance(1_000); seconds += 1; await settle(5) }
    return seconds
  }
  const band = async ($: any) => (await (await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND })).findAll({ type: 'Text' })).map((one: any) => one.text)

  // Hand count: the cwd before the call (2 s), the cwd after it (2 s), discover's cwd with no main cwd known (2 s).
  test('V1 session.cwd never answers: the first Bash call runs at 2 s and answers by 6 s; nothing is drawn', { options: ON }, async ($, on) => {
    let ran = 0
    const clock = world(on, new Map([at(ROOT, 'm')]), ROOT, [], new Set(), { hold: { 'session.cwd': () => never(), 'tool.call': () => { ran += 1; return undefined } } })
    let out: any = 'pending'
    const call = bash($, 'true').then((r: unknown) => { out = r })
    await settle(5)
    await clock.advance(1_999)
    await settle(5)
    const before = ran
    await clock.advance(1)
    await settle(5)
    expect({ before, after: ran }).toEqual({ before: 0, after: 1 })
    expect(await held(clock, call) <= 4).toBe(true)
    expect(out?.result?.text).toBe('ok')
    expect(await band($)).toEqual([])
  })

  // Hand count: discover's root with the cwd in no tree (2 s), claim's root (2 s).
  test('V2 session.root never answers, the cwd in no listed tree: the Bash call answers by 4 s', { options: ON }, async ($, on) => {
    const clock = world(on, new Map([at(ROOT, 'm')]), '/elsewhere', [], new Set(), { trees: [ROOT], hold: { 'session.root': () => never() } })
    let out: any = 'pending'
    const seconds = await held(clock, bash($, 'true').then((r: unknown) => { out = r }))
    expect({ atMost4: seconds <= 4, text: out?.result?.text }).toEqual({ atMost4: true, text: 'ok' })
  })

  test('V3 session.usage never answers, a row to draw: the Bash call answers by 2 s and nothing is drawn, as when usage fails', { options: ON }, async ($, on) => {
    const clock = world(on, new Map([at(ROOT, 'm')]), ROOT, [], new Set(), { hold: { 'session.usage': () => never() } })
    let out: any = 'pending'
    const seconds = await held(clock, bash($, 'true').then((r: unknown) => { out = r }))
    expect({ atMost2: seconds <= 2, text: out?.result?.text }).toEqual({ atMost2: true, text: 'ok' })
    expect(await band($)).toEqual([])
  })

  test('V4 context on, session.usage never answers at drawing time: the band draw answers by 2 s with nothing drawn', { options: { ...ON, context: true } }, async ($, on) => {
    let hang = false
    const clock = world(on, new Map([at(ROOT, 'm')]), ROOT, [], new Set(), { hold: { 'session.usage': () => (hang ? never() : undefined) } })
    await bash($, 'true')
    expect((await band($)).length).toBe(1)
    hang = true
    let drawn: any = 'pending'
    const seconds = await held(clock, band($).then((t: unknown) => { drawn = t }))
    expect({ atMost2: seconds <= 2, drawn }).toEqual({ atMost2: true, drawn: [] })
  })

  // Hand count (Q1): the check's cwd gives up (2 s, the directory is lost), then claim's cwd (2 s); the refresh then draws nothing.
  test('V5 session.cwd stops answering after the first call: the 15 s check draws nothing by 19 s, not rows labelled by a directory it could not read', { options: ON }, async ($, on) => {
    let hang = false
    const files = new Map([at(ROOT, 'm')])
    const clock = world(on, files, ROOT, [], new Set(), { hold: { 'session.cwd': () => (hang ? never() : undefined) } })
    await bash($, 'true')
    expect(await band($)).toEqual(['m · trivial · since 14:00'])
    hang = true
    files.set(`${ROOT}/.shawarma/active-m`, { text: 'm\ntrivial\n', mtimeMs: STARTED + 7 })
    await clock.advance(15_000)
    await settle(10)
    await clock.advance(3_999)
    await settle(30)
    const before = await band($)
    await clock.advance(1)
    await settle(30)
    expect({ before, after: await band($) }).toEqual({ before: ['m · trivial · since 14:00'], after: [] })
  })

  // Hand count: the cwd before the call (2 s); discover's root then its cwd with no main cwd known (2 s + 2 s).
  test('V6 a subagent Bash call, session.root and session.cwd never answer: it answers by 6 s', { options: ON }, async ($, on) => {
    const clock = world(on, new Map([at(ROOT, 'm')]), ROOT, [], new Set(), { hold: { 'session.cwd': () => never(), 'session.root': () => never() } })
    let out: any = 'pending'
    const seconds = await held(clock, $.tool.call({ tool: 'Bash', command: 'true', agentId: 'a1' } as any).then((r: unknown) => { out = r }))
    expect({ atMost6: seconds <= 6, text: out?.result?.text }).toEqual({ atMost6: true, text: 'ok' })
  })

  test('V8 after a session start, session.cwd never answers: a turn end answers by 4 s and draws nothing (Q1)', { options: ON }, async ($, on) => {
    let hang = false
    const clock = world(on, new Map([at(ROOT, 'm')]), ROOT, [], new Set(), { hold: { 'session.cwd': () => (hang ? never() : undefined) } })
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    hang = true
    // Hand count (Q1): the turn end's cwd (2 s), then discover's, the known one forgotten (2 s).
    const seconds = await held(clock, $.turn.complete({ answer: '', reason: 'answer', durationMs: 1 } as any))
    expect({ atMost4: seconds <= 4, band: await band($) }).toEqual({ atMost4: true, band: [] })
  })

  // Attack B4 d: a forget, then a subagent's call; with the main directory unknown, its discover reads the project root.
  test('V9 the main working directory lost after a call, then a subagent Bash call: nothing drawn, no row labelled by the project root', { options: ON }, async ($, on) => {
    let dir = ROOT
    let fail = false
    const clock = world(on, new Map([at(ROOT, 'm'), at(WT, 'w')]), ROOT, [], new Set(), { cwdNow: () => dir, root: ROOT,
      hold: { 'session.cwd': () => (fail ? Promise.reject(new Error('cwd failed')) : undefined) } })
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    dir = WT
    await bash($, 'true')
    expect(await band($)).toEqual(['w · trivial · since 14:00', 'other tree: m · trivial · since 14:00'])
    fail = true
    await bash($, 'true')
    fail = false
    await $.tool.call({ tool: 'Bash', command: 'true', agentId: 'a1' } as any)
    const afterSub = await band($)
    await bash($, 'true')
    expect({ afterSub, afterMain: await band($) }).toEqual({ afterSub: [], afterMain: ['w · trivial · since 14:00', 'other tree: m · trivial · since 14:00'] })
  })

  test('V13 the main working directory lost, then a session start (a /clear): its rows are drawn again', { options: ON }, async ($, on) => {
    let fail = false
    world(on, new Map([at(ROOT, 'm')]), ROOT, [], new Set(), { hold: { 'session.cwd': () => (fail ? Promise.reject(new Error('cwd failed')) : undefined) } })
    await bash($, 'true')
    fail = true
    await bash($, 'true')
    const lost = await band($)
    fail = false
    await $.session.start({ source: 'clear', cwd: ROOT } as any)
    expect({ lost, after: await band($) }).toEqual({ lost: [], after: ['m · trivial · since 14:00'] })
  })

  // Attack A4: the session moves to WT; its cwd then answers 3 s late, past the 2 s give-up.
  test('V10 after a move to another worktree, a late session.cwd: no drawn row calls the own tree another tree (Q1)', { options: ON }, async ($, on) => {
    let late = false
    let dir = ROOT
    let clock: any
    const hold = { 'session.cwd': () => (late ? clock.sleep(3_000).then(() => undefined) : undefined) }
    clock = world(on, new Map([at(ROOT, 'm'), at(WT, 'w')]), ROOT, [], new Set(), { cwdNow: () => dir, root: ROOT, hold })
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    await bash($, 'true')
    expect(await band($)).toEqual(['m · trivial · since 14:00', 'other tree: w · trivial · since 14:00'])
    dir = WT
    late = true
    const seen: string[][] = []
    await held(clock, bash($, 'true'))
    seen.push(await band($))
    await clock.advance(3_000); await settle(10)
    seen.push(await band($))
    await clock.advance(15_000); await settle(10); await clock.advance(4_000); await settle(10)
    seen.push(await band($))
    late = false
    await bash($, 'true')
    expect({ seen, after: await band($) }).toEqual({ seen: [[], [], []], after: ['w · trivial · since 14:00', 'other tree: m · trivial · since 14:00'] })
  })

  // W3-R1 (review 3a F1): the 15 s check after a lost read must find the trees again, not reuse those found before a move.
  test('V14 after a move, a cwd read given up, then the 15 s check with the cwd answering: the rows are labelled by the new folder', { options: ON }, async ($, on) => {
    let late = false
    let dir = ROOT
    let clock: any
    const hold = { 'session.cwd': () => (late ? clock.sleep(3_000).then(() => undefined) : undefined) }
    clock = world(on, new Map([at(ROOT, 'm'), at(WT, 'w')]), ROOT, [], new Set(), { cwdNow: () => dir, root: ROOT, hold })
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    await bash($, 'true')
    dir = WT
    late = true
    drop(bash($, 'true'))
    for (let i = 0; i < 10; i++) { await clock.advance(1_000); await settle(3) }
    const lost = await band($)
    late = false
    for (let i = 0; i < 10; i++) { await clock.advance(1_000); await settle(3) }
    expect({ lost, afterCheck: await band($) }).toEqual({ lost: [], afterCheck: ['w · trivial · since 14:00', 'other tree: m · trivial · since 14:00'] })
  })

  // W3-R1: the rows come back at the first check that reads the directory, with no tool call or turn end (README :40).
  test('V15 a cwd read rejected after a Bash call, no move: nothing drawn, then the 15 s check draws the rows again', { options: ON }, async ($, on) => {
    let fail = false
    const clock = world(on, new Map([at(ROOT, 'm')]), ROOT, [], new Set(), { hold: { 'session.cwd': () => (fail ? Promise.reject(new Error('x')) : undefined) } })
    await bash($, 'true')
    fail = true
    await bash($, 'true')
    const lost = await band($)
    fail = false
    await clock.advance(15_000); await settle(30); await clock.advance(15_000); await settle(30)
    expect({ lost, afterCheck: await band($) }).toEqual({ lost: [], afterCheck: ['m · trivial · since 14:00'] })
  })

  // W3-R3 (fix review F1): the check's own read lost empties the band at that tick, not at the next one.
  test('V16 rows drawn, then the 15 s check\'s own cwd read rejected: nothing drawn after that tick', { options: ON }, async ($, on) => {
    let bad = false
    const clock = world(on, new Map([at(ROOT, 'm'), at(WT, 'w')]), ROOT, [], new Set(), { root: ROOT,
      hold: { 'session.cwd': () => (bad ? Promise.reject(new Error('x')) : undefined) } })
    await $.session.start({ source: 'startup', cwd: ROOT } as any)
    await bash($, 'true')
    const before = await band($)
    bad = true
    for (let t = 0; t < 20_000; t += 500) { await clock.advance(500); await settle(3) }
    expect({ before, tick1: await band($) }).toEqual({ before: ['m · trivial · since 14:00', 'other tree: w · trivial · since 14:00'], tick1: [] })
  })

  // W3-R3 (fix review F2): between a lost read and the refresh that empties the rows, the pane does not call an inside plan dir outside.
  test('V17 a tree git spells through a link, a cwd read never answering: the pane never says the plan dir is outside its tree', { options: ON }, async ($, on) => {
    let bad = false
    const T = '/lnk/r'
    const files: Files = new Map([[`${T}/.shawarma/active-p`, { text: 'docs/p\nplan 1\n', mtimeMs: STARTED + 5 }]])
    const clock = world(on, files, '/real/r', [], new Set(), { trees: [T], links: { '/lnk': '/real' }, root: '/real/r',
      hold: { 'session.cwd': () => (bad ? never() : undefined) } })
    const paneText = async () => {
      const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'Pane', requestId: 'shawarma-companion', props: {} } as any)
      const text = (await ui.find({ type: 'Markdown' }))?.props.text ?? (await ui.find({ type: 'Text' }))?.text
      await ui.unmount()
      return String(text)
    }
    await bash($, 'true')
    expect(await band($)).toHaveLength(1)
    await $.ui.press({ plugin: 'shawarma-companion', key: 'row:p' })
    files.set(`${T}/docs/p/plan.md`, { text: '# p — inside\n', mtimeMs: 1 })
    bad = true
    drop(bash($, 'true'))
    await settle(5); await clock.advance(2_000); await settle(5); await clock.advance(2_000); await settle(5); await clock.advance(500); await settle(5)
    expect(await paneText()).not.toContain('outside its tree')
  })

  test('V7 session calls answering at once: after a Bash call, a band draw with context on and a 10 s advance, no 2 s timer resolves', { options: { ...ON, context: true } }, async ($, on) => {
    const fired: number[] = []
    const tapped = ((name: string, ...args: any[]) => {
      if (name === 'clock.after') {
        const h = args[args.length - 1]
        args[args.length - 1] = async (...a: any[]) => { if (a[1]?.ms === 2_000) asked += 1; const r = await h(...a); if (a[1]?.ms === 2_000) fired.push(a[1].ms); return r }
      }
      return (on as any)(name, ...args)
    }) as any
    let asked = 0
    const clock = world(tapped, new Map([at(ROOT, 'm')]), ROOT, [], new Set(), {})
    await bash($, 'true')
    expect((await band($)).length).toBe(1)
    await clock.advance(10_000)
    // Attack A9: 11 timers asked by the first Bash call and 1 by the draw, none fired.
    expect({ asked: asked > 0, fired: fired.length }).toEqual({ asked: true, fired: 0 })
  })
})

describe('skills-ob78: drop handles the rejection of a promise a test does not await', () => {
  const settle = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => (globalThis as any).setTimeout(r, 1)) }

  test('O1 drop: a rejected promise is handled, so the file does not end on a rejection nothing handled', async () => {
    drop(Promise.reject(new Error('skills-ob78 O1: rejected after drop')))
    drop(Promise.resolve(1).then(() => { throw new Error('skills-ob78 O1: rejected in a chained then') }))
    // The oracle is the kit's own file-end check: a rejection nothing handled fails the file, not this test.
    await settle()
  })
})

describe('skills-1tr4: the row is measured in screen cells (Q1); characters that draw nothing are dropped (Q2)', () => {
  const ROW = { ticket: 'skills-x', step: 'run W1', since: STARTED, isEarlier: false, decisions: 3 }
  const FAMILY = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'

  // Hand count at 60 columns: body `run W1 · since 14:00 · 3 decisions` is 34 cells, so the title part gets
  // 60 - 8 (ticket) - 3 - 34 = 15 cells; ` — ` is 3 and each ideograph 2, so 5 fit in 14, then `…`.
  test('W1 a CJK title is cut to the row\'s cells', async () => {
    expect(rowText({ ...ROW, title: 'skills-x \u2014 \u6F22\u5B57\u306E\u30BF\u30A4\u30C8\u30EB\u304C\u3068\u3066\u3082\u9577\u3044' }, 60))
      .toBe('skills-x \u2014 \u6F22\u5B57\u306E\u30BF\u30A4\u2026 \u00B7 run W1 \u00B7 since 14:00 \u00B7 3 decisions')
  })

  // Same budget: 3 + 2 × 5 emoji = 13 ≤ 14; a sixth would make 15.
  test('W2 an emoji title is cut between emoji, never through one', async () => {
    expect(rowText({ ...ROW, title: `skills-x \u2014 ${'\u{1F600}'.repeat(20)}` }, 60))
      .toBe(`skills-x \u2014 ${'\u{1F600}'.repeat(5)}\u2026 \u00B7 run W1 \u00B7 since 14:00 \u00B7 3 decisions`)
  })

  test('W3 clean drops characters that draw nothing', async () => {
    expect(clean('a\u200Bb\uFEFFc\uFFF9d\u{E0041}e\u00ADf\u2060g')).toBe('abcdefg')
    expect(clean('a\u200Bb\nc\uFEFF', true)).toBe('ab\nc')
  })

  test('W4 clean keeps the joiners of an emoji and a variation selector after its character', async () => {
    expect(clean(FAMILY)).toBe(FAMILY)
    expect(clean('\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}')).toBe('\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}')
    expect(clean('\u2764\uFE0F \u6F22\u{E0100}')).toBe('\u2764\uFE0F \u6F22\u{E0100}')
    expect(clean('\uFE0Fa')).toBe('a')
  })

  test('W5 a dropped character never joins its neighbours into another flag or cluster', async () => {
    expect(clean('\u{1F1EF}\u200B\u{1F1EF}\u{1F1F5}')).toBe('\u{1F1EF} \u{1F1EF}\u{1F1F5}')
    expect(clean(`${FAMILY}\u200B\u0301`)).toBe(`${FAMILY} \u0301`)
    expect(clean('\u1100\u200B\u1161')).toBe('\u1100 \u1161')
    expect(clean('a\u200Bb')).toBe('ab')
    expect(clean('\u0600\u200Ba')).toBe('\u0600 a')
    expect(clean('\u0600\u{E0041}a')).toBe('\u0600 a')
  })

  test('W6 clean twice is clean once', async () => {
    const kinds = ['a', ' ', '\u6F22', '\u{1F600}', FAMILY, '\u0301', '\u200B', '\u202E', '\u0007', '\u1100', '\u1161',
      '\u{1F1EF}', '\uFE0F', '\u{E0041}', '\u200D', '\u0600', '\u0915\u094D', '\n']
    for (const a of kinds) for (const b of kinds) for (const c of kinds) {
      const text = `${a}${b}${c}`
      expect([clean(clean(text)), clean(clean(text, true), true)]).toEqual([clean(text), clean(text, true)])
    }
  })

  // Hand values: UAX #11 (W/F 2, ambiguous narrow 1), UTS #51 (RGI emoji, keycaps, flags 2), marks 0 with
  // a base, and the host's extra cell for a lone regional indicator, ☝ and a spacing mark; U+FE0F after a
  // narrow character makes it 2 (Bun 1.3.11 reads 2 for `—` + U+FE0F).
  // From the design (§2 2a), not from Bun: a lone mark is 1 (the floor; Bun and wcwidth say 0), Hangul
  // L+V+T is the sum 4 (a terminal draws 2); both err long, the safe way. U+FE0F with a spacing mark is 2 + 1,
  // a visible prepended mark 1, a regional indicator 2 wherever it sits (lane A3).
  test('W7 cellWidth counts cells per cluster', async () => {
    const widths = (model as any).cellWidth === undefined ? 'no cellWidth' : ([
      'a', '\u6F22\u5B57', 'e\u0301', '\u0301', FAMILY, '\u{1F1EF}\u{1F1F5}', '\u{1F1EF}', '1\uFE0F\u20E3', '#\u20E3',
      '\u261D', '\u1100\u1161\u11A8', '\u2026', '\u2014', '\u2764\uFE0F', '\u2764', '\u0915\u093E', '\u{1FAEA}', '\u2014\uFE0F', '\u0915\uFE0F\u093E', '\u0890a', '\u0600\u{1F1EF}',
    ] as const).map(text => (model as any).cellWidth(text))
    expect(widths).toEqual([1, 4, 1, 1, 2, 2, 2, 2, 2, 2, 4, 1, 1, 2, 1, 2, 2, 2, 3, 2, 3])
  })

  test('W8 the band row is cut at its end by the host when it is still too wide', { options: ON }, async ($, on) => {
    world(on, new Map([[MARKER, { text: MARKER_TEXT('run W1'), mtimeMs: STARTED + 5 }], plan]))
    await bash($, 'true')
    const ui = await $.ui.mount({ plugin: 'shawarma-companion', surface: 'terminal', component: 'AbovePrompt', props: BAND } as any)
    expect((await ui.find({ type: 'Text' }))?.props.wrap).toBe('truncate-end')
  })

  // 'skills-x — ' is 11 units, so the first 1024 hold 1013 zero-width spaces and no `tail`.
  test('W9 a part is read only up to PART_UNITS units', async () => {
    expect(rowText({ ...ROW, title: `skills-x \u2014 ${'\u200B'.repeat(2000)}tail` }, 200))
      .toBe('skills-x \u2014 \u2026 \u00B7 run W1 \u00B7 since 14:00 \u00B7 3 decisions')
  })

  test('W10 the work per row does not grow with the title (64 000 against 16 000 units, best of 5)', async () => {
    const now = () => (globalThis as any).performance?.now?.() ?? Date.now()
    const best = (n: number) => {
      const title = `skills-x \u2014 ${'a\u200B'.repeat(n / 2)}`
      let ms = Infinity
      for (let k = 0; k < 5; k++) { const t0 = now(); rowText({ ...ROW, title }, 120); ms = Math.min(ms, now() - t0) }
      return ms
    }
    best(16_000)
    // Margin: an unbounded part reads ×4 (cost probe: 135.6 against 36.9 ms); bounded, about ×1.
    expect(best(64_000) / Math.max(best(16_000), 0.05) < 2).toBe(true)
  })
  // The ticket's own case (F8): no ticket, 41 columns: avail 41 - 3 - 34 = 4, so one emoji (2) and `…`.
  test('W11 the ticket\'s 41-column row draws a whole emoji, not half of one', async () => {
    expect(rowText({ step: 'run W1', since: STARTED, isEarlier: false, decisions: 3, title: '\u{1F600}'.repeat(20) }, 41))
      .toBe('\u{1F600}\u2026 \u00b7 run W1 \u00b7 since 14:00 \u00b7 3 decisions')
  })

  // 'skills-x — ' is 11 units and 1009 zero-width spaces make 1020; the family spans units 1020-1027, past
  // 1024, so the cut falls before it (lane A6).
  test('W12 the PART_UNITS cut falls between clusters', async () => {
    expect(rowText({ ...ROW, title: `skills-x \u2014 ${'\u200B'.repeat(1009)}${FAMILY}tail` }, 60))
      .toBe('skills-x \u2014 \u2026 \u00b7 run W1 \u00b7 since 14:00 \u00b7 3 decisions')
  })

  test('W13 a lone surrogate half in a part draws as U+FFFD', async () => {
    expect(rowText({ ...ROW, title: 'skills-x \u2014 a\uD83Db' }, 60))
      .toBe('skills-x \u2014 a\uFFFDb \u00b7 run W1 \u00b7 since 14:00 \u00b7 3 decisions')
  })

  test('W14 clean stays linear on text dense with dropped characters (256 000 against 16 000 units, best of 5)', { timeoutMs: 60_000 }, async () => {
    const now = () => (globalThis as any).performance?.now?.() ?? Date.now()
    const best = (n: number) => {
      const text = '\u{1F1EF}\u200B'.repeat(n / 3)
      let ms = Infinity
      for (let k = 0; k < 5; k++) { const t0 = now(); clean(text, true); ms = Math.min(ms, now() - t0) }
      return ms
    }
    best(16_000)
    // Readings (fix review, round 2): correct code ×11 to ×16 idle, up to ×58 with every core busy; a full quadratic
    // rescan ×97 idle, ×204 busy (red); a rescan 8 times lighter ×63 idle (green), ×180 busy (red). So W14 catches a
    // full quadratic rescan, not reliably a light one, and a fully busy machine comes near the bound (ruling W3-R4).
    expect(best(256_000) / Math.max(best(16_000), 0.05) < 64).toBe(true)
  })
  // Q4: the joiners shape the text around them: an Indic half form, a Persian non-join, a non-RGI emoji sequence.
  test('W15 clean keeps the joiners U+200C and U+200D', async () => {
    for (const text of ['\u0915\u094D\u200D\u0937', '\u06CC\u200C\u062E', '\u2764\u200D\u{1F525}', 'a\u200D', '\u200Ca']) {
      expect(clean(text)).toBe(text)
    }
  })
  // Review round 1 (3b F1): the lone-surrogate repair ran over the whole part before the PART_UNITS cut, so the
  // work grew with each field. One case per field rowText reads: ticket, title, step, problem. 1 024 000 lone
  // halves against 16 000: unbounded reads x44 to x77 (fix review); bounded, about x1. Bound 16: one round read x4.05 with
  // every core busy (review round 2).
  test('W16 the work per row does not grow with any field, lone surrogate halves included (1 024 000 against 16 000 units, best of 3)', async () => {
    const now = () => (globalThis as any).performance?.now?.() ?? Date.now()
    const rows: Record<string, (fill: string) => any> = {
      ticket: fill => ({ ...ROW, ticket: fill, title: 'x' }),
      title: fill => ({ ...ROW, title: fill }),
      step: fill => ({ ...ROW, title: 'x', step: fill }),
      problem: fill => ({ ...ROW, title: 'x', problem: fill }),
    }
    for (const [field, row] of Object.entries(rows)) {
      const best = (n: number) => {
        const input = row('\uD83D'.repeat(n))
        let ms = Infinity
        for (let k = 0; k < 3; k++) { const t0 = now(); rowText(input, 120); ms = Math.min(ms, now() - t0) }
        return ms
      }
      best(16_000)
      expect(`${field} ${best(1_024_000) / Math.max(best(16_000), 0.05) < 16}`).toBe(`${field} true`)
    }
  })

  // Review round 1 (3a F2): a Mongolian free variation selector is kept after its letter, and the host counts it
  // 1 cell (Bun 1.3.11: U+1820 U+180B reads 2). Hand count at 60 columns as W1: 'skills-x — ' 11 + 5 pairs of 2
  // cells = 21 before the cut; a sixth pair would make 23.
  test('W17 a kept Mongolian free variation selector counts one cell', async () => {
    expect(['\u1820\u180B', '\u1820\u180C', '\u1820\u180D', '\u1820\u180F'].map(text => model.cellWidth(text))).toEqual([2, 2, 2, 2])
    expect(rowText({ ...ROW, title: `skills-x \u2014 ${'\u1820\u180B'.repeat(20)}` }, 60))
      .toBe(`skills-x \u2014 ${'\u1820\u180B'.repeat(5)}\u2026 \u00B7 run W1 \u00B7 since 14:00 \u00B7 3 decisions`)
  })
})

