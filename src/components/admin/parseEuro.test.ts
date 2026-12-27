import { describe, expect, it } from 'vitest'
import { centsToInput, parseEuro } from './parseEuro'

describe('parseEuro', () => {
  it.each([
    ['5', 500], ['5,00', 500], ['2.50', 250], ['2,5', 250], ['0,05', 5], ['5 €', 500], [' 7,99 EUR ', 799],
    ['10 Euro', 1000], ['1.000', 100_000], ['1.000,00', 100_000], ['999,99', 99_999], ['0.29', 29], ['1,15', 115],
  ])('%s → %i Cent', (text, cents) => expect(parseEuro(text)).toEqual({ cents }))
  it.each(['', '  ', '€', '0', '0,00', '-5', '5,', ',5', '5,005', '1,000', '0.500', '1.00.00', 'abc', '1e3', '1.000,01', '99999999999'])('lehnt „%s“ ab', (text) =>
    expect(parseEuro(text)).toHaveProperty('error'))
  it('ist die Umkehrung der Anzeige', () => { for (const c of [1, 50, 250, 500, 12_345]) expect(parseEuro(centsToInput(c))).toEqual({ cents: c }) })
})
