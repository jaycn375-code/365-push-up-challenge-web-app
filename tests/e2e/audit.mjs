export const WIDTHS = [360, 390, 768, 1024, 1440, 1920]

/** Läuft im Browser: sucht sichtbaren Text, der aus dem Bild oder einem beschneidenden Kasten ragt. */
function findProblems() {
  const out = [], vw = document.documentElement.clientWidth
  if (document.documentElement.scrollWidth > vw) out.push(`Seite ist ${document.documentElement.scrollWidth}px breit`)
  const h1 = [...document.querySelectorAll('h1')].filter((e) => e.checkVisibility()).length
  if (h1 !== 1) out.push(`${h1} Hauptüberschriften`)
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n; (n = walk.nextNode());) {
    const el = n.parentElement
    if (!n.data.trim() || !el.checkVisibility() || el.closest('.sr-only, [aria-hidden=true], script, style, option')) continue
    const range = document.createRange()
    range.selectNodeContents(n)
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue
      let left = 0, right = vw, top = -Infinity, bottom = Infinity, free = false
      for (let p = el; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p), b = p.getBoundingClientRect()
        if (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth) { free = true; break }
        if (/hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis') { left = Math.max(left, b.left); right = Math.min(right, b.right) }
        if (/hidden|clip/.test(s.overflowY) && s.textOverflow !== 'ellipsis') { top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom) }
        if (s.position === 'fixed') break
      }
      // Zeilenkästen sind höher als die Schrift, deshalb senkrecht mit Spielraum.
      const slack = r.height * 0.4
      if (!free && (r.left < left - 1.5 || r.right > right + 1.5 || r.top < top - slack || r.bottom > bottom + slack)) { out.push(`abgeschnitten: „${n.data.trim().slice(0, 40)}“`); break }
    }
  }
  return [...new Set(out)]
}

/** Misst die Seite in allen Breiten. */
export async function auditWidths(page, label) {
  const found = []
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 700 ? 800 : 900 })
    // Nach dem Umstellen darf sich die Seite kurz setzen; gemeldet wird nur, was bleibt.
    let problems = []
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(80)
      problems = await page.evaluate(findProblems)
      if (!problems.length) break
    }
    for (const p of problems) found.push(`${label} @${width}: ${p}`)
  }
  return found
}
