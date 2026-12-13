// Task titles and descriptions allow a little Markdown: links, bold, italic, code, strikethrough.
// Everything is escaped first, and only http(s) and mailto links become links, so pasted text can never run as HTML.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const safeUrl = (u: string) => /^(https?:\/\/|mailto:)/i.test(u)
const link = (url: string, text: string) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`

export function inline(src: string): string {
  const held: string[] = []
  const hold = (html: string) => `\u0000${held.push(html) - 1}\u0000`
  let s = esc(src)
  s = s.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${c}</code>`))
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, text, url) => (safeUrl(url) ? hold(link(url, text)) : all))
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, (_, pre, url) => pre + hold(link(url, url.replace(/^https?:\/\//, ''))))
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/~~([^~]+)~~/g, '<s>$1</s>')
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => held[+i])
}
/** A description: the same inline rules, with line breaks kept. */
export const block = (src: string) => src.split('\n').map(inline).join('<br>')
