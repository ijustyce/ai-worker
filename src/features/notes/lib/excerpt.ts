const EXCERPT_MAX_LENGTH = 120

/** Derive a readable title from the first meaningful Markdown line. */
export function deriveTitle(markdown: string) {
  const line =
    markdown
      .split('\n')
      .map((item) => item.trim())
      .find(Boolean) ?? ''

  return line
    .replace(/^#+\s*/, '')
    .replace(/^`+|`+$/g, '')
    .replace(/^>\s*/, '')
    .trim()
}

/** Derive a short plain-text excerpt from the first Markdown paragraph. */
export function deriveExcerpt(markdown: string) {
  const text = (markdown.split(/\n{2,}/)[0] ?? '')
    .split('\n')
    .map((line) =>
      line
        .trim()
        .replace(/^#+\s*/, '')
        .replace(/^`+|`+$/g, '')
        .replace(/^>\s*/, '')
        .replace(/^[-*+]\s+/, '')
    )
    .filter(Boolean)
    .join(' ')

  return text.length > EXCERPT_MAX_LENGTH
    ? `${text.slice(0, EXCERPT_MAX_LENGTH)}…`
    : text
}
