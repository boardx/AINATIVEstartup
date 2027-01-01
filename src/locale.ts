export type Locale = 'zh' | 'en'

export function normalizeLocale(raw: unknown): Locale | null {
  if (typeof raw !== 'string') return null
  const v = raw.trim().toLowerCase()
  if (v === 'en' || v.startsWith('en-')) return 'en'
  if (v === 'zh' || v.startsWith('zh-')) return 'zh'
  return null
}

// Parse RFC 9110 Accept-Language weights. Any non-Chinese primary preference
// defaults to English; absent or wildcard-only headers use the caller fallback.
export function parseAcceptLanguage(header: string | null | undefined, fallback: Locale = 'zh'): Locale {
  if (typeof header !== 'string' || !header.trim()) return fallback
  const entries: { tag: string; q: number; index: number }[] = []
  const parts = header.split(',')
  for (let index = 0; index < parts.length; index++) {
    const tokens = parts[index].trim().split(';')
    const tag = tokens[0]?.trim().toLowerCase() ?? ''
    if (!tag || tag === '*' || !/^[a-z]{2,3}(?:-[a-z0-9]+)*$/.test(tag)) continue
    let q = 1
    for (let i = 1; i < tokens.length; i++) {
      const param = tokens[i].trim()
      if (/^q=/i.test(param)) {
        const parsed = Number(param.slice(2))
        q = Number.isFinite(parsed) ? parsed : -1
      }
    }
    if (q <= 0 || q > 1) continue
    entries.push({ tag, q, index })
  }
  if (!entries.length) return fallback
  entries.sort((a, b) => b.q - a.q || a.index - b.index)
  const best = entries[0].tag
  return best === 'zh' || best.startsWith('zh-') ? 'zh' : 'en'
}

export function resolveLocale(req: Request, fallback: Locale = 'zh', bodyLocale?: unknown): Locale {
  const fromBody = normalizeLocale(bodyLocale)
  if (fromBody) return fromBody
  try {
    const fromQuery = normalizeLocale(new URL(req.url).searchParams.get('lang'))
    if (fromQuery) return fromQuery
  } catch { /* ignore malformed URL */ }
  const fromHeader = normalizeLocale(req.headers.get('X-GS-Locale'))
  if (fromHeader) return fromHeader
  return parseAcceptLanguage(req.headers.get('Accept-Language'), fallback)
}

export function pickLocale<T>(locale: Locale | boolean, zh: T, en: T): T {
  return locale === true || locale === 'en' ? en : zh
}
