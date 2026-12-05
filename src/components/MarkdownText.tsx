import type { ReactNode } from 'react'

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g
  let lastIndex = 0
  let key = 0
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0
    if (index > lastIndex) nodes.push(text.slice(lastIndex, index).replace(/[*#]/g, ''))
    const token = match[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${key++}`} className="font-semibold text-slate-900">
          {token.slice(2, -2).replace(/[*#]/g, '')}
        </strong>,
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={`c-${key++}`} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-800">
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith('[')) {
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
      if (link) {
        nodes.push(
          <a key={`a-${key++}`} href={link[2]} target="_blank" rel="noreferrer" className="text-emerald-700 underline underline-offset-2">
            {link[1]}
          </a>,
        )
      } else {
        nodes.push(token.replace(/[*#]/g, ''))
      }
    }
    lastIndex = index + token.length
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex).replace(/[*#]/g, ''))
  return nodes
}

function splitBlocks(content: string): ReactNode[] {
  let text = content.replace(/\r\n/g, '\n')
  // Some imported task goals are flattened to a single line with double spaces
  // between Markdown blocks. Restore those block boundaries before parsing.
  if (!text.includes('\n')) {
    text = text.replace(/[ \t]{2,}/g, '\n\n')
  } else {
    text = text.replace(/[ \t]{2,}(?=#{1,4}\s|\*\*\d+[.、]|[-*]\s|\d+\.\s)/g, '\n')
  }
  const lines = text.split('\n')
  const blocks: ReactNode[] = []
  let paragraph: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  let code: string[] | null = null
  let key = 0

  const flushParagraph = () => {
    if (!paragraph.length) return
    blocks.push(
      <p key={`p-${key++}`} className="whitespace-pre-wrap text-[14px] leading-8 text-slate-700">
        {renderInline(paragraph.join('\n'))}
      </p>,
    )
    paragraph = []
  }
  const flushList = () => {
    if (!list) return
    const items = list.items.map((item, index) => (
      <li key={`li-${key++}-${index}`} className="leading-8">
        {renderInline(item)}
      </li>
    ))
    blocks.push(
      list.ordered ? (
        <ol key={`ol-${key++}`} className="list-decimal space-y-1.5 pl-6 text-[14px] leading-8 text-slate-700">
          {items}
        </ol>
      ) : (
        <ul key={`ul-${key++}`} className="list-disc space-y-1.5 pl-6 text-[14px] leading-8 text-slate-700">
          {items}
        </ul>
      ),
    )
    list = null
  }

  for (const line of lines) {
    if (code) {
      if (/^```/.test(line.trim())) {
        blocks.push(
          <pre key={`pre-${key++}`} className="overflow-auto rounded-xl bg-slate-900 p-3.5 text-[12px] leading-6 text-slate-100">
            <code>{code.join('\n')}</code>
          </pre>,
        )
        code = null
      } else {
        code.push(line)
      }
      continue
    }
    if (/^```/.test(line.trim())) {
      flushParagraph()
      flushList()
      code = []
      continue
    }
    if (!line.trim()) {
      flushParagraph()
      flushList()
      continue
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      flushParagraph()
      flushList()
      const level = heading[1].length
      const text = renderInline(heading[2])
      if (level === 1) {
        blocks.push(<h1 key={`h-${key++}`} className="mt-2 text-[19px] font-bold leading-8 text-slate-900 first:mt-0">{text}</h1>)
      } else if (level === 2) {
        blocks.push(<h2 key={`h-${key++}`} className="mt-5 text-[16px] font-bold leading-7 text-slate-900 first:mt-0">{text}</h2>)
      } else {
        blocks.push(<h3 key={`h-${key++}`} className="mt-4 text-[14.5px] font-bold leading-7 text-slate-900 first:mt-0">{text}</h3>)
      }
      continue
    }
    if (/^\s*---+\s*$/.test(line)) {
      flushParagraph()
      flushList()
      blocks.push(<hr key={`hr-${key++}`} className="my-5 border-slate-200" />)
      continue
    }
    const unordered = line.match(/^\s*[-*]\s+(.*)$/)
    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/)
    if (unordered || ordered) {
      flushParagraph()
      if (!list || list.ordered !== Boolean(ordered)) {
        flushList()
        list = { ordered: Boolean(ordered), items: [] }
      }
      list.items.push((unordered || ordered)?.[1] ?? '')
      continue
    }
    if (list) flushList()
    paragraph.push(line)
  }
  flushParagraph()
  flushList()
  if (code) {
    blocks.push(
      <pre key={`pre-${key++}`} className="overflow-auto rounded-xl bg-slate-900 p-3.5 text-[12px] leading-6 text-slate-100">
        <code>{code.join('\n')}</code>
      </pre>,
    )
  }
  return blocks
}

export function MarkdownText({ content }: { content: string }) {
  return (
    <div className="markdown-body space-y-3.5 text-[14px] leading-8 text-slate-700">
      {splitBlocks(content)}
    </div>
  )
}
