import { isIP } from 'node:net'

const MAX_BYTES = 800 * 1024
const MAX_CHARS = 12000

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (!host) return true
  if (host === 'localhost' || host.endsWith('.localhost')) return true
  if (host === 'metadata.google.internal' || host === 'metadata' || host.endsWith('.internal')) return true
  if (host.endsWith('.local') || host.endsWith('.home.arpa')) return true

  const version = isIP(host)
  if (version === 4) {
    const parts = host.split('.').map(Number)
    if (parts.some((part) => !Number.isFinite(part))) return true
    if (parts[0] === 10) return true
    if (parts[0] === 127) return true
    if (parts[0] === 0) return true
    if (parts[0] === 169 && parts[1] === 254) return true
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
    if (parts[0] === 192 && parts[1] === 168) return true
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true
    return false
  }
  if (version === 6) {
    const value = host.replace(/^\[|\]$/g, '')
    if (value === '::1' || value === '::') return true
    if (value.startsWith('fc') || value.startsWith('fd')) return true
    if (value.startsWith('fe8') || value.startsWith('fe9') || value.startsWith('fea') || value.startsWith('feb')) return true
    if (value.startsWith('::ffff:')) {
      const mapped = value.slice('::ffff:'.length)
      if (mapped.includes('.')) return isPrivateHost(mapped)
    }
  }
  return false
}

export function assertPublicUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('链接格式不正确')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('只支持 http/https 链接')
  }
  if (isPrivateHost(url.hostname)) {
    throw new Error('出于安全原因，不能读取本机或内网地址')
  }
  return url
}

function decodeEntities(text: string): string {
  const named: Record<string, string> = {
    nbsp: ' ',
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    mdash: '—',
    ndash: '–',
    hellip: '…',
    middot: '·',
    lsquo: '‘',
    rsquo: '’',
    ldquo: '“',
    rdquo: '”',
  }
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&([a-z]+);/gi, (match, name) => named[name.toLowerCase()] ?? match)
}

function htmlToText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const title = titleMatch ? decodeEntities(titleMatch[1].replace(/<[^>]+>/g, '')).trim() : ''
  const text = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|header|footer|li|h[1-6]|tr|table|ul|ol|blockquote)>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<[^>]+>/g, ' ')
  return {
    title,
    text: decodeEntities(text)
      .replace(/\r/g, '')
      .replace(/[ \t\u00a0]+/g, ' ')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  }
}

export async function readUrlText(
  rawUrl: string,
  options: { maxChars?: number } = {},
): Promise<{ ok: boolean; text: string; error?: string }> {
  const maxChars = Math.max(500, Math.min(options.maxChars ?? MAX_CHARS, 30000))
  let current = assertPublicUrl(rawUrl)
  let response: Response | null = null

  for (let redirect = 0; redirect < 4; redirect += 1) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 20000)
    try {
      response = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Agent OS/0.1 (local desktop; web reader)',
          Accept: 'text/html,application/xhtml+xml,application/json,text/plain;q=0.9,*/*;q=0.5',
        },
      })
    } catch (error) {
      clearTimeout(timer)
      const message = error instanceof Error && error.name === 'AbortError' ? '读取超时（20 秒）' : '无法连接该链接'
      return { ok: false, text: '', error: message }
    } finally {
      clearTimeout(timer)
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) return { ok: false, text: '', error: `链接返回 ${response.status}，但没有跳转地址` }
      current = assertPublicUrl(new URL(location, current).toString())
      continue
    }
    break
  }

  if (!response) return { ok: false, text: '', error: '无法读取该链接' }
  if (!response.ok) return { ok: false, text: '', error: `链接返回 HTTP ${response.status}` }

  const contentType = (response.headers.get('content-type') ?? '').toLowerCase()
  if (!/text\/|json|xml|html/.test(contentType)) {
    return { ok: false, text: '', error: `不支持的内容类型：${contentType || '未知'}` }
  }

  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length > MAX_BYTES) {
    return { ok: false, text: '', error: '页面内容超过 800KB，已停止读取' }
  }
  const raw = buffer.toString('utf8')

  let text = raw
  let title = ''
  if (/html/.test(contentType) || /<html|<body|<div/i.test(raw.slice(0, 2000))) {
    const parsed = htmlToText(raw.slice(0, MAX_BYTES))
    title = parsed.title
    text = parsed.text
  } else if (/json/.test(contentType)) {
    try {
      text = JSON.stringify(JSON.parse(raw), null, 2)
    } catch {
      text = raw
    }
  }

  text = text.slice(0, maxChars).trim()
  if (text.length < 80 && /html/.test(contentType)) {
    return {
      ok: false,
      text: '',
      error: '页面没有返回可读正文，可能是需要脚本渲染的动态页面',
    }
  }
  if (!text) return { ok: false, text: '', error: '页面没有可读文本' }
  const header = title ? `标题：${title}\n来源：${current.toString()}\n\n` : `来源：${current.toString()}\n\n`
  return { ok: true, text: header + text }
}

export function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"'）)】\]]+/g) ?? []
  return [...new Set(matches.map((url) => url.replace(/[.,;:!?]+$/, '')))].slice(0, 3)
}
