import type { LanguageFn } from 'highlight.js'
import { all } from 'lowlight'

const withName =
  (language: LanguageFn, name: string): LanguageFn =>
  (hljs) => ({
    ...language(hljs),
    name,
  })

export const codeBlockLanguages: Record<string, LanguageFn> = {
  go: all.go,
  java: all.java,
  nodejs: withName(all.javascript, 'Node.js'),
  yaml: all.yaml,
  toml: withName(all.ini, 'TOML'),
  properties: all.properties,
  bash: all.bash,
}
