import { describe, expect, it } from 'vitest'
import { authorByline, authorNames, authorPictureUrl, normalizeAuthors } from '../blog-authors'

describe('normalizeAuthors', () => {
  it('normalizes the plural `authors` list used by most posts', () => {
    const frontmatter = {
      authors: [
        { name: 'Nick Nicholas', email: 'nick.nicholas@ribose.com', social_links: ['https://github.com/opoudjis'] },
        { name: 'Ronald Tse' },
      ],
    }
    expect(normalizeAuthors(frontmatter)).toEqual(frontmatter.authors)
    expect(authorNames(frontmatter.authors)).toEqual(['Nick Nicholas', 'Ronald Tse'])
  })

  it('promotes the legacy singular `author` block to a one-element list', () => {
    const frontmatter = { author: { name: 'Ronald Tse', use_picture: 'assets' } }
    expect(normalizeAuthors(frontmatter)).toEqual([frontmatter.author])
  })

  it('prefers `authors` when both keys are present', () => {
    const frontmatter = { author: { name: 'Legacy' }, authors: [{ name: 'Modern' }] }
    expect(authorByline(frontmatter)).toBe('Modern')
  })

  it('tolerates a bare string author name', () => {
    expect(normalizeAuthors({ authors: ['Nick Nicholas'] })).toEqual([{ name: 'Nick Nicholas' }])
    expect(normalizeAuthors({ author: 'Nick Nicholas' })).toEqual([{ name: 'Nick Nicholas' }])
  })

  it('returns an empty list when no author frontmatter exists', () => {
    expect(normalizeAuthors({})).toEqual([])
    expect(normalizeAuthors({ authors: [] })).toEqual([])
    expect(authorByline({})).toBe('')
  })
})

describe('authorNames', () => {
  it('drops authors without names', () => {
    expect(authorNames([{ name: 'Ronald Tse' }, { social_links: ['https://github.com/metanorma'] }]))
      .toEqual(['Ronald Tse'])
  })
})

describe('authorPictureUrl', () => {
  it('maps the legacy `use_picture: assets` value to the email-keyed photo dir', () => {
    expect(authorPictureUrl({ use_picture: 'assets', email: 'tse@ribose.com' }))
      .toBe('/assets/blog/authors/tse@ribose.com.jpg')
  })

  it('uses an explicit path under /assets/ as-is', () => {
    expect(authorPictureUrl({ use_picture: 'assets/blog/x.png' })).toBe('/assets/blog/x.png')
  })

  it('returns null when there is no usable picture', () => {
    expect(authorPictureUrl({})).toBeNull()
    expect(authorPictureUrl({ use_picture: 'assets' })).toBeNull()
  })
})
