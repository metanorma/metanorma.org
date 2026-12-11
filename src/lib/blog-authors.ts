// Single normalization point for blog bylines.
//
// The Jekyll-era posts use two frontmatter shapes for the same concept:
// `authors:` (plural list — 76 of 92 posts) and `author:` (singular
// block — 15 posts). Rendering code must never read either key directly:
// call normalizeAuthors/authorByline here, and both shapes work.
//
// This is a content-layer helper: BlogPostArticle.astro (visible byline
// and author cards) and BaseLayout.astro (meta author / Article JSON-LD)
// both consume it, so the two shapes are handled in exactly one place.

import type { MirrorFrontmatterAuthor } from './mirror-schema'

// Loose input: frontmatter may carry either key (or both). Values are
// tolerated as a single block, a list, or a bare name string so malformed
// legacy frontmatter still renders a byline instead of throwing.
export interface AuthorFrontmatterInput {
  author?: unknown
  authors?: unknown
}

function asAuthor(value: unknown): MirrorFrontmatterAuthor | null {
  if (typeof value === 'string') {
    const name = value.trim()
    return name ? { name } : null
  }
  if (value && typeof value === 'object') {
    return value as MirrorFrontmatterAuthor
  }
  return null
}

// Canonical author list for a page. `authors:` (plural) wins when both
// keys are present; otherwise the legacy singular `author:` is promoted
// to a one-element list.
export function normalizeAuthors(frontmatter: AuthorFrontmatterInput): MirrorFrontmatterAuthor[] {
  const plural = Array.isArray(frontmatter.authors)
    ? frontmatter.authors
    : frontmatter.authors == null
      ? []
      : [frontmatter.authors]
  const raw = plural.length > 0 ? plural : frontmatter.author == null ? [] : [frontmatter.author]
  return raw.map(asAuthor).filter((author): author is MirrorFrontmatterAuthor => author !== null)
}

// Named authors only, in frontmatter order. Used for the visible byline,
// meta tags, and JSON-LD, which all need display names.
export function authorNames(authors: MirrorFrontmatterAuthor[]): string[] {
  return authors
    .map(author => (author.name || '').trim())
    .filter((name): name is string => name.length > 0)
}

// "Nick Nicholas", "Ronald Tse, Nick Nicholas", or "" when nameless.
export function authorByline(frontmatter: AuthorFrontmatterInput): string {
  return authorNames(normalizeAuthors(frontmatter)).join(', ')
}

export interface AuthorPictureInput extends MirrorFrontmatterAuthor {
  email?: string
}

// Author headshot path convention shared by every byline renderer.
// Legacy posts declare `use_picture: assets`, which meant "use the photo
// in assets/blog/authors/ keyed by email" (the Jekyll theme convention);
// explicit paths such as `assets/blog/x.png` are used as-is. Returns null
// when there is no usable picture, so the card renders without a broken
// <img>.
export function authorPictureUrl(author: AuthorPictureInput): string | null {
  const picture = author.use_picture?.trim()
  if (!picture) return null
  const explicit = picture.replace(/^assets\/?/, '')
  if (explicit) return `/assets/${explicit}`
  const email = author.email?.trim()
  return email ? `/assets/blog/authors/${email}.jpg` : null
}
