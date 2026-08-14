const { formatAssetUrl } = require('./request')

const BLOCK = 'margin:0 0 22rpx;color:#c3d4e8;line-height:1.8;word-break:break-word;'

function text(value) {
  return { type: 'text', text: String(value || '') }
}

function element(name, attrs, children) {
  return { name, attrs: attrs || {}, children: children || [] }
}

function inline(source) {
  const nodes = []
  const pattern = /(!\[[^\]]*\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g
  let cursor = 0
  let match
  while ((match = pattern.exec(source))) {
    if (match.index > cursor) nodes.push(text(source.slice(cursor, match.index)))
    const token = match[0]
    if (token.startsWith('![')) {
      const parts = token.match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
      if (parts && /^(https?:\/\/|\/)/.test(parts[2])) {
        const src = formatAssetUrl(parts[2])
        nodes.push(element('img', { src, alt: parts[1], style: 'display:block;max-width:100%;height:auto;margin:18rpx auto;border-radius:10rpx;' }))
      } else {
        nodes.push(text(parts ? parts[1] : token))
      }
    } else if (token[0] === '`') {
      nodes.push(element('code', { style: 'padding:2rpx 8rpx;border-radius:5rpx;background:#0d1a2e;color:#9ed2ff;font-family:monospace;' }, [text(token.slice(1, -1))]))
    } else if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(element('strong', {}, [text(token.slice(2, -2))]))
    } else if (token[0] === '[') {
      const parts = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
      const href = /^(https?:\/\/|\/)/.test(parts[2]) ? formatAssetUrl(parts[2]) : parts[2]
      nodes.push(element('a', { href, style: 'color:#71bdff;text-decoration:underline;' }, [text(parts[1])]))
    } else {
      nodes.push(element('em', {}, [text(token.slice(1, -1))]))
    }
    cursor = pattern.lastIndex
  }
  if (cursor < source.length) nodes.push(text(source.slice(cursor)))
  return nodes
}

function markdownToNodes(markdown) {
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n')
  const nodes = []
  let paragraph = []
  let code = []
  let inCode = false

  const flushParagraph = () => {
    if (!paragraph.length) return
    nodes.push(element('p', { style: BLOCK }, inline(paragraph.join(' '))))
    paragraph = []
  }
  const flushCode = () => {
    nodes.push(element('pre', { style: 'margin:0 0 24rpx;padding:22rpx;overflow-x:auto;border:1rpx solid rgba(126,174,219,.18);border-radius:8rpx;background:#0d1a2e;color:#eef6ff;font-family:monospace;line-height:1.6;white-space:pre-wrap;' }, [text(code.join('\n'))]))
    code = []
  }

  lines.forEach(line => {
    if (/^```/.test(line.trim())) {
      if (inCode) flushCode()
      else flushParagraph()
      inCode = !inCode
      return
    }
    if (inCode) { code.push(line); return }
    if (!line.trim()) { flushParagraph(); return }

    const heading = line.match(/^(#{1,6})\s+(.+)$/)
    if (heading) {
      flushParagraph()
      const level = heading[1].length
      const sizes = [42, 36, 32, 29, 27, 26]
      nodes.push(element(`h${level}`, { style: `margin:${level === 1 ? 8 : 26}rpx 0 16rpx;color:#eef6ff;font-size:${sizes[level - 1]}rpx;line-height:1.4;font-weight:700;` }, inline(heading[2])))
      return
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      flushParagraph()
      nodes.push(element('hr', { style: 'margin:28rpx 0;border:0;border-top:1rpx solid rgba(126,174,219,.2);' }))
      return
    }
    const quote = line.match(/^>\s?(.*)$/)
    if (quote) {
      flushParagraph()
      nodes.push(element('blockquote', { style: 'margin:0 0 22rpx;padding:14rpx 20rpx;border-left:6rpx solid #42a5ff;background:#101f37;color:#c3d4e8;' }, inline(quote[1])))
      return
    }
    const list = line.match(/^\s*([-+*]|\d+[.)])\s+(.+)$/)
    if (list) {
      flushParagraph()
      const marker = /^\d/.test(list[1]) ? list[1] : '•'
      nodes.push(element('p', { style: 'display:flex;margin:0 0 10rpx;padding-left:10rpx;color:#c3d4e8;line-height:1.7;' }, [element('span', { style: 'flex:none;width:48rpx;color:#71bdff;font-weight:600;' }, [text(marker)]), element('span', {}, inline(list[2]))]))
      return
    }
    paragraph.push(line.trim())
  })
  if (inCode) flushCode()
  flushParagraph()
  return nodes
}

module.exports = { markdownToNodes }
