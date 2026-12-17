// Inputs are vault paths, never URLs. Only shorten a shared directory, not a
// filename, a partial segment (News / Newsletter) or the vault root itself.
function segments(path: string): string[] {
  return path.split(/[\\/]+/).filter(part => part && part !== '.')
}

export function localizedLinkPath(notePath: string, localPath: string): string {
  const from = segments(notePath).slice(0, -1)
  const to = segments(localPath)
  let shared = 0
  while (shared < from.length && shared < to.length - 1 && from[shared] === to[shared]) shared++
  if (!shared) return to.join('/')

  // Without ./, Obsidian can prefer a same-named file at the vault root.
  const prefix = shared === from.length ? './' : '../'.repeat(from.length - shared)
  return prefix + to.slice(shared).join('/')
}

export function isRelativeLinkPath(path: string): boolean {
  return path.startsWith('./') || path.startsWith('../')
}

// Obsidian decodes Markdown destinations with decodeURI. Keep slashes, CJK
// and reserved characters such as & literal. Wiki targets need no URL encoding.
export function localMarkdownHref(path: string): string {
  return path
    .replace(/&(?=[a-z][a-z0-9]*;)/gi, '&amp;') // avoid interpreting a literal &amp; as &
    .replace(/[% ()[\]]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
}

export function localLink(path: string, alias = '', subpath = ''): string {
  // Paired brackets in a directory break the wiki token. Keep the embed
  // prefix (!) with the caller so this also works for ordinary attachments.
  if (isRelativeLinkPath(path) && /\[\[|\]\]/.test(path)) {
    // An empty Markdown label would leave a non-embedded file link invisible.
    const label = (alias || path.slice(path.lastIndexOf('/') + 1)).replace(/[\\[\]]/g, '\\$&')
    return `[${label}](${localMarkdownHref(path)}${subpath})`
  }
  return `[[${path}${subpath}${alias ? `|${alias}` : ''}]]`
}
