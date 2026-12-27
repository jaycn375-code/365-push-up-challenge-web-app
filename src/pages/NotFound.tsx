import { LinkButton } from '@/components/ui'
export default function NotFound() {
  return <main id="inhalt" className="wrap grid min-h-[80dvh] content-center justify-items-start gap-5"><h1 className="display text-[clamp(2.6rem,9vw,6rem)]">Diese Seite gibt es nicht</h1><p className="text-lg text-mute">Vielleicht ist der Link veraltet.</p><LinkButton to="/">Zur Startseite</LinkButton></main>
}
