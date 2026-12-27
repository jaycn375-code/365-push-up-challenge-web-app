// Browsertest gegen das lokale Supabase. Löscht dessen Nutzer und Videos und verstellt die Serverzeit.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { build } from 'vite'
import { resetClock, runFrom, sql, sqlJson } from '../backend/db.ts'
import { auditWidths } from './audit.mjs'
import { serve } from './server.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const VIDEO = fileURLToPath(new URL('./video.webm', import.meta.url))
const PORT = 4173 // steht in supabase/config.jsonc als erlaubte Rücksprungadresse
const BASE = `http://127.0.0.1:${PORT}`
const { chromium } = (() => { try { return createRequire(import.meta.url)('playwright') } catch { return createRequire('/opt/')('playwright') } })()

const env = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
const tmp = mkdtempSync(join(tmpdir(), 'pushup-e2e-'))
const shots = join(tmpdir(), 'pushup-e2e-fehler')
const service = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })

/* ---------- Gerüst ---------- */
const began = Date.now(), failures = []
let passed = 0
const pages = new Set()
async function test(name, fn) {
  const t = Date.now()
  try { await fn(); passed++; console.log(`  ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`) } catch (e) {
    failures.push(name)
    console.log(`  FEHLER ${name}\n       ${String(e?.message ?? e).split('\n').slice(0, 12).join('\n       ')}`)
    mkdirSync(shots, { recursive: true })
    await Promise.all([...pages].map((p) => p.screenshot({ path: join(shots, `${failures.length}-${p.label}.png`) }).catch(() => {})))
  }
}
const equal = (is, want, what) => { if (JSON.stringify(is) !== JSON.stringify(want)) throw new Error(`${what}: erwartet ${JSON.stringify(want)}, bekommen ${JSON.stringify(is)}`) }
const ok = (v, what) => { if (!v) throw new Error(what) }

async function wipe() {
  const names = sqlJson(`select name from storage.objects where bucket_id = 'proofs'`).map((o) => o.name)
  if (names.length) await service.storage.from('proofs').remove(names)
  sql(`delete from auth.users; update public.settings set penalty_cents = null, week_penalty_cents = null, video_retention_days = 14, admin_claimed = false`)
  await fetch(`${env.MAILPIT_URL}/api/v1/messages`, { method: 'DELETE' }).catch(() => {})
  resetClock()
}

/* ---------- Browser ---------- */
const noise = []
let browser
/** Neues Gerät. Jede unerwartete Konsolenmeldung, auch ein CSP-Verstoß, lässt den Lauf scheitern. */
async function device(label, { desktop = false, still = false, state } = {}) {
  const ctx = await browser.newContext({ baseURL: BASE, locale: 'de-DE', storageState: state, reducedMotion: still ? 'reduce' : 'no-preference', ...(desktop ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }) })
  ctx.setDefaultTimeout(10_000)
  const page = await ctx.newPage()
  page.label = label
  page.allowed = []
  pages.add(page)
  const note = (text) => { if (!page.allowed.some((r) => r.test(text))) noise.push(`${label} ${new URL(page.url()).pathname}: ${text}`) }
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) note(`${m.text()} ${m.location().url ?? ''}`) })
  page.on('pageerror', (e) => note(`Ausnahme: ${e.message}`))
  page.done = async () => { pages.delete(page); await ctx.close() }
  return page
}
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' })
const link = (p, name) => p.getByRole('link', { name, exact: typeof name === 'string' })
const see = (p, text) => p.getByText(text).filter({ visible: true }).first().waitFor()
const heading = (p, name) => p.getByRole('heading', { level: 1, name }).waitFor()

async function register(p, name, email) {
  await p.goto('/registrieren')
  await p.getByLabel('Anzeigename').fill(name)
  await p.getByLabel('E-Mail').fill(email)
  await p.getByLabel('Passwort', { exact: true }).fill(PASSWORD)
  await button(p, 'Konto erstellen').click()
}
async function login(p, email, password) {
  await p.getByLabel('E-Mail').fill(email)
  await p.getByLabel('Passwort', { exact: true }).fill(password)
  await button(p, 'Anmelden').click()
}
/** Ruft eine Datenbankfunktion mit der Anmeldung der Seite auf, also mit genau deren Rechten. */
async function rpc(p, fn, args = {}) {
  const token = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('-auth-token')))).access_token)
  const r = await fetch(`${env.API_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: env.ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) })
  const body = await r.text()
  return r.ok ? (body ? JSON.parse(body) : null) : `Fehler ${JSON.parse(body).message}`
}
const day = async (p, n) => (await rpc(p, 'get_calendar'))[n - 1]

async function submit(p, target, { drop = false } = {}) {
  await p.goto('/einreichen')
  await heading(p, new RegExp(`^${target} Liegestütze?$`))
  if (drop) {
    // Echtes Ablegen über das Eingabesystem des Browsers, kein nachgebautes Ereignis.
    const box = await p.getByText('Video hierher ziehen').boundingBox()
    const cdp = await p.context().newCDPSession(p)
    const send = (type) => cdp.send('Input.dispatchDragEvent', { type, x: box.x + 20, y: box.y + 10, data: { items: [], files: [VIDEO], dragOperationsMask: 1 } })
    await send('dragEnter'); await send('dragOver')
    await see(p, 'Loslassen')
    await send('dragOver'); await send('drop')
  } else await p.getByTestId('datei').setInputFiles(VIDEO)
  await see(p, 'video.webm')
  await button(p, 'Video einreichen').click()
  await p.locator('p.display', { hasText: 'Nachweis eingereicht' }).waitFor() // Erfolgsanimation
  await see(p, 'Dein Video ist angekommen und wartet auf die Prüfung.')
  await see(p, 'Video eingereicht')
}
/** Öffnet das Video eines Teilnehmers in der Prüfung und sieht nach, ob es wirklich läuft. */
async function openReview(p, name, n) {
  await p.goto('/admin')
  await button(p, new RegExp(`Tag ${n}\\b.*${name}`)).click()
  await button(p, /Video ansehen/).click()
  await p.waitForFunction(() => { const v = document.querySelector('[role=dialog] video'); return v && v.currentTime > 0.3 && v.videoWidth > 0 })
}
async function reject(p, note, penalty) {
  await button(p, 'Ablehnen').click()
  await p.getByLabel('Grund der Ablehnung').fill(note)
  if (penalty) await p.getByLabel(/Zusätzlich Strafe/).check()
  await button(p, penalty ? 'Ablehnen, Strafe buchen' : 'Video ablehnen').click()
  await see(p, penalty ? /abgelehnt, Strafe gebucht/ : /abgelehnt\./)
}
const accept = async (p) => { await button(p, 'Akzeptieren').click(); await see(p, /akzeptiert\./) }

/* ---------- Seitenprüfung ---------- */
const PUBLIC = ['/', '/login', '/registrieren', '/passwort-vergessen', '/passwort', '/gibt-es-nicht']
const MEMBER = ['/dashboard', '/kalender', '/einreichen', '/strafkasse', '/team', '/profil']
const TABS = ['Prüfung', 'Strafen', 'Teilnehmer', 'Einstellungen']
async function auditAll(phase, memberState, adminState) {
  await test(`Alle Seiten in 6 Breiten, ${phase}`, async () => {
    const found = []
    const settle = async (p) => {
      await p.waitForLoadState('networkidle')
      await p.waitForFunction(() => !document.querySelector('main [role=status].grid'))
      // Einmal durchscrollen, damit nachgeladene und eingeblendete Teile da sind.
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)) } scrollTo(0, 0) })
      ok(!(await p.locator('[role=alert]').count()), `${p.url()}: Fehlermeldung ${await p.locator('[role=alert]').allTextContents()}`)
    }
    const visit = async (label, state, paths) => {
      const p = await device(`${label}-${phase}`, { desktop: true, still: true, state })
      for (const path of paths) { await p.goto(path); await settle(p); found.push(...await auditWidths(p, path)) }
      return p
    }
    await Promise.all([
      visit('gast', undefined, phase === 'vor dem Start' ? PUBLIC : ['/']).then((p) => p.done()),
      visit('teilnehmer', memberState, MEMBER.slice(0, 3)).then(async (p) => {
        await p.goto('/kalender')
        await p.locator('[data-day="1"], [data-day="32"]').first().click()
        await p.getByRole('dialog').waitFor()
        await p.waitForTimeout(500)
        found.push(...await auditWidths(p, 'Tagesdialog'))
        await p.done()
      }),
      visit('teilnehmer2', memberState, MEMBER.slice(3)).then((p) => p.done()),
      phase === 'vor dem Start' ? null : visit('pruefung', adminState, ['/admin']).then(async (p) => {
        await button(p, /^Geprüft/).click()
        await button(p, /^Tag \d+/).first().click()
        await button(p, 'Doch ablehnen').click()
        found.push(...await auditWidths(p, 'Prüfdialog'))
        await p.done()
      }),
      visit('admin', adminState, []).then(async (p) => {
        await p.goto('/admin')
        for (const t of TABS) { await p.getByRole('tab', { name: t }).click(); await settle(p); found.push(...await auditWidths(p, `/admin ${t}`)) }
        await p.done()
      }),
    ])
    equal(found, [], 'Layoutfehler')
  })
}

/* ---------- Ablauf ---------- */
const PASSWORD = 'Startklar-2027', NEW_PASSWORD = 'Neuer-Anlauf-2027'
const ADMIN = 'admin@e2e.example', MEMBER_MAIL = 'mia@e2e.example', NAME = 'Mia Probe'
let server
async function main() {
  await wipe()
  Object.assign(process.env, { VITE_SUPABASE_URL: env.API_URL, VITE_SUPABASE_ANON_KEY: env.ANON_KEY })
  await build({ root: ROOT, logLevel: 'error', build: { outDir: tmp, emptyOutDir: true } })
  const films = ['hero', 'plank', 'chalk', 'gym'].flatMap((f) => ['jpg', 'webm', 'mp4'].map((x) => `media/${f}.${x}`)).filter((f) => !existsSync(join(tmp, f)))
  if (films.length) console.log(`Hinweis: Es fehlen Filme, die Seite zeigt dafür dunkle Flächen: ${films.join(', ')}`)
  server = await serve(tmp, PORT, env.API_URL)
  browser = await chromium.launch()

  console.log('\nVor dem Start')
  runFrom('2026-12-30 20:15:00') // weicht von der Geräteuhr ab
  const admin = await device('admin'), mia = await device('mia')
  await Promise.all([
    test('Startseite: Countdown nach Serverzeit, Navigation, 404, Rücksprung nach /login', async () => {
      const p = await device('gast')
      await p.goto('/')
      await p.getByText(/^Noch 1 Tag, 3 Stunden, 4\d Minuten bis zum Start$/).waitFor({ state: 'attached' })
      const digits = () => p.getByRole('timer').locator('.figure').allInnerTexts().then((t) => t.join('|'))
      const first = await digits()
      await p.waitForFunction((a) => [...document.querySelectorAll('[role=timer] .figure')].map((e) => e.innerText).join('|') !== a, first, { timeout: 3000 })
      await link(p, 'Platz sichern').first().click(); await p.waitForURL('**/registrieren'); await heading(p, 'Sei dabei')
      await link(p, 'Ich habe schon ein Konto').click(); await p.waitForURL('**/login'); await heading(p, 'Weiter geht’s')
      await link(p, '365 Push-up Challenge').click(); await p.waitForURL(`${BASE}/`)
      await link(p, 'Anmelden').first().click(); await p.waitForURL('**/login')
      for (const path of ['/dashboard', '/admin', '/team']) { await p.goto(path); await p.waitForURL('**/login') }
      await p.goto('/gibt/es/nicht'); await heading(p, 'Diese Seite gibt es nicht')
      await p.reload(); await heading(p, 'Diese Seite gibt es nicht')
      await link(p, 'Zur Startseite').click(); await p.waitForURL(`${BASE}/`)
      await p.done()
    }),
    test('Registrierung, Freischaltung, Anmelden, Abmelden, falsches Passwort', async () => {
      await register(admin, 'Admin Probe', ADMIN)
      await admin.waitForURL('**/dashboard'); await heading(admin, 'Am 1. Januar geht es los')
      await register(mia, NAME, MEMBER_MAIL)
      await heading(mia, `Fast drin, ${NAME}`)
      equal(await rpc(mia, 'get_calendar'), 'Fehler not_approved', 'Kalender vor der Freischaltung')
      await link(admin, 'Verwaltung').click()
      await admin.getByRole('tab', { name: 'Teilnehmer' }).click()
      await button(admin, 'Freischalten').click()
      await see(admin, `${NAME} ist freigeschaltet.`)
      await button(mia, 'Status prüfen').click(); await heading(mia, 'Am 1. Januar geht es los')
      await link(mia, 'Profil').click(); await button(mia, 'Abmelden').click(); await mia.waitForURL('**/login')
      mia.allowed = [/status of 400/]
      await login(mia, MEMBER_MAIL, 'falsches-passwort'); await see(mia, 'E-Mail-Adresse oder Passwort ist falsch.')
      mia.allowed = []
      await mia.goto('/kalender'); await mia.waitForURL('**/login')
      await login(mia, MEMBER_MAIL, PASSWORD); await mia.waitForURL('**/kalender') // zurück zum eigentlichen Ziel
      await mia.reload(); await heading(mia, 'Kalender 2027')
    }),
    test('Fehlt eine Programmdatei, erscheint eine Meldung statt einer leeren Seite', async () => {
      const p = await device('altversion')
      p.allowed = [/./]
      await p.route('**/assets/Login-*.js', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
      await p.goto('/login'); await see(p, 'Diese Seite konnte nicht geladen werden.')
      await p.unroute('**/assets/Login-*.js'); await button(p, 'Neu laden').click(); await heading(p, 'Weiter geht’s')
      await p.done()
    }),
  ])
  sql(`do $$ declare n text; i uuid; begin
    foreach n in array array['Maximiliane-Friederike Schmidt-Rottluff', 'Donaudampfschifffahrtsgesellschaftskapit'] loop
      i := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
      values ('00000000-0000-0000-0000-000000000000', i, 'authenticated', 'authenticated', i || '@e2e.example', jsonb_build_object('display_name', n), now(), now(), now());
      update public.profiles set approved = true, starts_on = '2027-01-01' where id = i;
    end loop; end $$`)
  const states = async () => [await mia.context().storageState(), await admin.context().storageState()]
  await Promise.all([
    auditAll('vor dem Start', ...await states()),
    test('Vor dem Start: nichts versäumt, Upload gesperrt', async () => {
      const cal = await rpc(mia, 'get_calendar')
      equal([cal.length, cal.every((d) => d.status === 'not_started' && d.penalty_cents === null)], [365, true], 'Kalender')
      equal(await rpc(mia, 'begin_submission', { p_mime: 'video/webm', p_size: 10 }), 'Fehler challenge_not_started', 'Upload')
      await see(mia, 'Bis zum 1. Januar ist kein Tag offen und nichts versäumt.')
      await link(mia, 'Einreichen').click(); await heading(mia, 'Ab 1. Januar zählt dein Video')
      equal(await mia.locator('input[type=file]').count(), 0, 'Dateifelder')
    }),
    test('Passwort vergessen: Mail, Link, neues Passwort', async () => {
      const p = await device('passwort')
      await p.goto('/login'); await link(p, 'Passwort vergessen').click(); await heading(p, 'Passwort vergessen')
      await p.getByLabel('E-Mail').fill(MEMBER_MAIL); await button(p, 'Link anfordern').click(); await heading(p, 'Schau in dein Postfach')
      let mail
      for (let i = 0; !mail && i < 40; i++) {
        const box = await (await fetch(`${env.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${MEMBER_MAIL}`)}`)).json()
        if (box.messages?.[0]) mail = await (await fetch(`${env.MAILPIT_URL}/api/v1/message/${box.messages[0].ID}`)).json()
        else await p.waitForTimeout(100)
      }
      const url = /href="([^"]+verify[^"]+)"/.exec(mail.HTML)[1].replaceAll('&amp;', '&')
      await p.goto(url); await heading(p, 'Neues Passwort')
      await p.getByLabel('Neues Passwort').fill(NEW_PASSWORD); await button(p, 'Passwort speichern').click()
      await p.waitForURL('**/dashboard')
      ok(!p.url().includes('token'), 'Zugangsdaten stehen noch in der Adresse')
      await link(p, 'Profil').click(); await button(p, 'Abmelden').click(); await p.waitForURL('**/login')
      p.allowed = [/status of 400/]
      await login(p, MEMBER_MAIL, PASSWORD); await see(p, 'E-Mail-Adresse oder Passwort ist falsch.')
      await login(p, MEMBER_MAIL, NEW_PASSWORD); await p.waitForURL('**/profil')
      await p.goto(url); await heading(p, /Neues Passwort|gilt nicht mehr/) // Link ist verbraucht
      await p.done()
    }),
  ])

  console.log('\nTag 1')
  runFrom('2027-01-01 10:00:00')
  const desk = await device('admin-desktop', { desktop: true, state: await admin.context().storageState() })
  await Promise.all([
    test('Tag 1: Ziel 1, Video per Dateiauswahl eingereicht', async () => {
      await mia.goto('/dashboard'); await heading(mia, /^1\s*Liegestütz heute$/)
      await submit(mia, 1)
      equal((await day(mia, 1)).status, 'submitted', 'Status')
    }),
    test('Tag 1: Video per Drag-and-drop eingereicht', async () => { await submit(desk, 1, { drop: true }); equal((await day(desk, 1)).status, 'submitted', 'Status') }),
  ])
  await test('Tag 1: Admin spielt ab und lehnt mit Notiz ab, Teilnehmer reicht neu ein, Admin akzeptiert', async () => {
    await openReview(admin, NAME, 1)
    equal((await day(mia, 1)).status, 'in_review', 'Status')
    await see(admin, NAME)
    await reject(admin, 'Das Video bricht vorher ab.')
    await mia.goto('/dashboard'); await see(mia, 'Das Video bricht vorher ab.')
    await link(mia, 'Neues Video einreichen').click(); await see(mia, 'Notiz: Das Video bricht vorher ab.')
    await submit(mia, 1)
    await openReview(admin, NAME, 1); await accept(admin)
    await link(mia, 'Kalender').click()
    await mia.locator('[data-day="1"]').click()
    const dialog = mia.getByRole('dialog')
    await dialog.getByText('Akzeptiert', { exact: true }).waitFor(); await dialog.getByText('Gespeichert').waitFor()
    await dialog.getByText('Keine', { exact: true }).waitFor()
    await dialog.getByRole('button', { name: 'Video ansehen' }).click()
    await mia.waitForFunction(() => document.querySelector('[role=dialog] video')?.currentTime > 0.3)
    await mia.goto('/dashboard'); await see(mia, 'Akzeptiert'); await see(mia, 'Erledigt. Morgen sind es 2.')
  })

  console.log('\nTag 47')
  runFrom('2027-02-16 10:00:00')
  const total = async (p) => (await rpc(p, 'get_pool')).total_cents
  await test('Ohne Betrag wird nichts gebucht, nach dem Festlegen korrekt nachgebucht', async () => {
    await mia.goto('/strafkasse'); await see(mia, 'Der Betrag pro Fehltag ist noch nicht festgelegt.')
    equal([await total(mia), sql('select count(*) from public.penalties')], [0, '0'], 'Kasse ohne Betrag')
    equal((await day(mia, 2)).status, 'open', 'Fehltag ohne Betrag')
    await admin.goto('/admin'); await admin.getByRole('tab', { name: 'Einstellungen' }).click()
    await admin.getByLabel('Betrag pro Fehltag in Euro').fill('2,50'); await button(admin, 'Betrag speichern').click()
    await button(admin, /^2,50\s€ festlegen$/).click(); await see(admin, /Ein Fehltag kostet jetzt/)
    // Mia und Admin haben Tag 1 eingereicht: je 45 Fehltage. Zwei weitere haben nie eingereicht: je 46.
    equal(sql(`select string_agg(n::text, ',' order by n) from (select count(*) n from public.penalties group by user_id) x`), '45,45,46,46', 'Buchungen je Person')
    equal(await total(mia), 182 * 250, 'Kasse')
    equal((await day(mia, 46)).status, 'penalty', 'Fehltag mit Betrag')
  })
  await Promise.all([
    auditAll('Tag 47', ...await states()),
    test('Tag 47: Ablehnung mit Strafe, neues Video, akzeptiert, Strafe erlassen', async () => {
      await mia.goto('/dashboard'); await heading(mia, /^47\s*Liegestütze heute$/)
      await submit(mia, 47)
      await openReview(desk, NAME, 47); await reject(desk, 'Nicht alle Wiederholungen sind zu sehen.', true)
      let d = await day(mia, 47)
      equal([d.status, d.penalty_cents, d.penalty_status], ['penalty', 250, 'open'], 'Nach Ablehnung')
      await mia.goto('/einreichen'); await see(mia, 'Notiz: Nicht alle Wiederholungen sind zu sehen.')
      await submit(mia, 47)
      await openReview(desk, NAME, 47); await accept(desk)
      d = await day(mia, 47)
      equal([d.status, d.penalty_status, d.review_note], ['accepted', 'waived', null], 'Nach dem zweiten Video')
      await mia.goto('/kalender'); await mia.locator('[data-day="47"]').click()
      await mia.getByRole('dialog').getByText(/2,50\s€, erlassen/).waitFor()
    }),
    test('Strafe als bezahlt markiert, Summen in der Kasse stimmen', async () => {
      await admin.getByRole('tab', { name: 'Strafen' }).click()
      const group = admin.getByRole('region', { name: `Strafen von ${NAME}` })
      await group.getByRole('listitem').filter({ hasText: 'Tag 46' }).getByRole('button', { name: 'Als bezahlt markieren' }).click()
      await see(admin, `Tag 46 von ${NAME} ist bezahlt.`)
      equal((await day(mia, 46)).penalty_status, 'paid', 'Buchung')
    }),
    test('Rechte: /admin gesperrt, fremde Videos nicht abrufbar, Adressen laufen ab', async () => {
      const p = await device('rechte', { state: await mia.context().storageState() })
      await p.goto('/admin'); await p.waitForURL('**/dashboard')
      equal(await p.getByRole('link', { name: 'Verwaltung' }).count(), 0, 'Verwaltungslink')
      const foreign = JSON.parse(sql(`select row_to_json(x) from (select s.id, s.path from public.submissions s join public.profiles p on p.id = s.user_id where p.role = 'admin') x`))
      equal(await rpc(p, 'get_video_path', { p_id: foreign.id }), 'Fehler not_found', 'Fremder Pfad')
      for (const fn of ['admin_list_profiles', 'admin_list_expired_videos']) equal(await rpc(p, fn), 'Fehler not_admin', fn)
      const token = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('-auth-token')))).access_token)
      const sb = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } }).storage.from('proofs')
      ok((await sb.createSignedUrl(foreign.path, 60)).error, 'Fremdes Video ließ sich signieren')
      ok((await sb.download(foreign.path)).error, 'Fremdes Video ließ sich laden')
      const own = sql(`select s.path from public.submissions s join public.profiles p on p.id = s.user_id where p.display_name = '${NAME}' and s.day = '2027-01-01'`)
      const { data } = await sb.createSignedUrl(own, 2)
      const status = async (u) => (await fetch(u)).status
      equal(await status(data.signedUrl), 200, 'Frische Adresse')
      const bare = data.signedUrl.split('?')[0]
      for (const u of [bare, bare.replace('/sign/', '/public/'), `${data.signedUrl}x`]) ok([400, 403].includes(await status(u)), `${u} liefert ${await status(u)}`)
      await p.waitForTimeout(3100)
      ok([400, 403].includes(await status(data.signedUrl)), 'Abgelaufene Adresse liefert noch')
      await p.done()
    }),
  ])
  await test('Kasse zeigt die Summen', async () => {
    await mia.goto('/strafkasse')
    await mia.locator('main .sr-only', { hasText: /^455,00\s€$/ }).waitFor({ state: 'attached' })
    const mine = await mia.locator('dl dd').allInnerTexts()
    equal(mine.map((t) => t.replace(/\s/g, ' ')), ['112,50 €', '2,50 €', '110,00 €'], 'Mein Anteil: gebucht, bezahlt, offen')
  })

  console.log('\nMitternacht')
  await test('Offene Seiten wechseln um Mitternacht von selbst auf Tag 48', async () => {
    const p = await device('gast-nacht')
    runFrom('2027-02-16 23:59:51')
    await Promise.all([
      p.goto('/').then(() => see(p, 'Tag 47')),
      desk.goto('/dashboard').then(() => heading(desk, /^47\s*Liegestütze heute$/)),
      admin.goto('/einreichen').then(() => heading(admin, '47 Liegestütze')),
    ])
    await admin.getByTestId('datei').setInputFiles(VIDEO)
    const late = { timeout: 35_000 }
    await Promise.all([
      p.getByText('Tag 48', { exact: true }).waitFor(late),
      desk.getByRole('heading', { level: 1, name: /^48\s*Liegestütze heute$/ }).waitFor(late),
      admin.getByRole('heading', { level: 1, name: '48 Liegestütze' }).waitFor(late),
    ])
    await see(admin, /Dieses Video würde jetzt für Tag 48 zählen/)
    equal((await day(desk, 47)).status, 'penalty', 'Versäumter Tag des Admins')
    await p.done()
  })

  console.log('\nTag 365')
  // Mias Jahr auffüllen, damit das Finale echt ist.
  sql(`insert into public.submissions (user_id, day, status, path, submitted_at, reviewed_at, video_deleted_at)
    select p.id, d::date, 'accepted', p.id || '/' || d::date || '/x.webm', d, d, d from public.profiles p, generate_series(timestamp '2027-01-02', timestamp '2027-12-30', interval '1 day') d
    where p.display_name = '${NAME}' on conflict (user_id, day) do nothing`)
  runFrom('2027-12-31 18:00:00')
  await test('Tag 365: einreichen, akzeptieren, Finale', async () => {
    await mia.goto('/dashboard'); await see(mia, '300 akzeptierte Tage') // Meilenstein
    await mia.keyboard.press('Escape')
    await submit(mia, 365)
    await openReview(desk, NAME, 365); await accept(desk)
    await mia.locator('p.display', { hasText: 'Nachweis eingereicht' }).waitFor({ state: 'detached' })
    await link(mia, 'Zur Zentrale').click()
    const finale = mia.getByRole('dialog', { name: 'Das Jahr ist voll' })
    await finale.getByText(/Von dir akzeptiert: 365 Tage mit 66\.795 Liegestützen/).waitFor()
    await finale.getByRole('button', { name: 'Schließen' }).click(); await finale.waitFor({ state: 'detached' })
    await see(mia, 'Geschafft. Der letzte Nachweis ist akzeptiert.')
  })

  console.log('\nNach dem Ende')
  runFrom('2028-01-01 00:10:00')
  await Promise.all([auditAll('nach dem Ende', ...await states()), test('Nach dem Ende: Jahr beendet, keine Einreichung mehr', async () => {
    equal(await rpc(mia, 'begin_submission', { p_mime: 'video/webm', p_size: 10 }), 'Fehler challenge_finished', 'Upload')
    await mia.goto('/einreichen'); await heading(mia, 'Das Jahr ist vorbei')
    await mia.goto('/dashboard'); await heading(mia, 'Dein Jahr 2027'); await see(mia, 'keiner ausgelassen')
    const p = await device('gast-ende'); await p.goto('/'); await see(p, 'Das Jahr ist voll'); await p.done()
  })])
  await test('Keine Konsolenfehler, Warnungen oder CSP-Verstöße', async () => equal([...new Set(noise)], [], 'Konsole'))
}

try { await main() } catch (e) { failures.push('Ablauf'); console.error(e) } finally {
  await browser?.close(); server?.close()
  await wipe().catch((e) => { failures.push('Aufräumen'); console.error(e) })
  rmSync(tmp, { recursive: true, force: true })
}
console.log(`\n${passed} bestanden, ${failures.length} fehlgeschlagen, ${((Date.now() - began) / 1000).toFixed(0)} s${failures.length ? `\nBilder: ${shots}` : ''}`)
process.exit(failures.length ? 1 : 0)
