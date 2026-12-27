import { execFileSync } from 'node:child_process'

// Fest auf die lokale Adresse verdrahtet, damit die Suite nie eine echte Datenbank trifft.
const DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'

export function sql(query: string): string {
  return execFileSync('psql', [DB, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8' }).trim()
}
export const sqlJson = <T>(query: string): T[] => JSON.parse(sql(`select coalesce(json_agg(q), '[]') from (${query}) q`))

const define = (body: string) =>
  sql(`create or replace function private.now() returns timestamptz language sql stable set search_path = '' as $f$ ${body} $f$`)

/** Stellt die Serverzeit, z. B. '2027-01-01 00:00:00 Europe/Berlin'. */
export const setNow = (t: string) => define(`select timestamptz '${t}'`)
export const berlin = (t: string) => setNow(`${t} Europe/Berlin`)
export const resetClock = () => define('select pg_catalog.now()')
/** Stellt die Serverzeit und lässt sie von dort weiterlaufen (Berliner Zeit). */
export const runFrom = (t: string) =>
  define(`select pg_catalog.now() + (timestamptz '${t} Europe/Berlin' - timestamptz '${new Date().toISOString()}')`)
