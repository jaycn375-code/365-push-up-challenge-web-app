export const MAX_CENTS = 100_000
export type EuroResult = { cents: number } | { error: string }

/** Liest deutsche Betragseingaben: „5“, „5,00“, „2.50“, „5 €“, „1.000“, „1.000,00“. Rechnet ohne Fließkommazahlen. */
export function parseEuro(input: string): EuroResult {
  const s = input.replace(/€|eur(o)?/gi, '').replace(/\s/g, '')
  if (!s) return { error: 'Bitte gib einen Betrag ein.' }
  const m = /^(\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(s) ?? /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s)
  if (!m || /^0\d*\.\d{3}/.test(s)) return { error: 'Das ist kein gültiger Betrag. Beispiel: 5 oder 2,50.' }
  const cents = Number(m[1]!.replace(/\./g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  if (cents < 1) return { error: 'Der Betrag muss größer als 0 sein.' }
  if (cents > MAX_CENTS) return { error: 'Höchstens 1.000 € pro Fehltag.' }
  return { cents }
}
/** Für das Eingabefeld: 250 → „2,50“ */
export const centsToInput = (cents: number) => `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`
