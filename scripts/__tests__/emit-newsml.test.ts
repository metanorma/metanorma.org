import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { emitNewsml, parseNewsItem, parseNewsMessage, validateOutput } from 'newsmlg2'
import { defaultPipeline } from '../../src/lib/render-pipeline'
import { loadSpokeConfig, loadSpokePosts, postStem, renderPostBodies } from '../emit-newsml'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'newsml-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('NewsML-G2 spoke emission', () => {
  const spoke = loadSpokeConfig('spoke.yaml')

  it('discovers one Post per dated _posts/*.adoc file, newest first, using filename dates', () => {
    const datedFiles = readdirSync('_posts').filter((f) => /^\d{4}-\d{2}-\d{2}-.*\.adoc$/.test(f))
    const posts = loadSpokePosts(spoke)

    expect(posts).toHaveLength(datedFiles.length)
    for (let i = 1; i < posts.length; i++) {
      expect(posts[i - 1].date >= posts[i].date).toBe(true)
    }

    const stems = new Set(posts.map((p) => postStem(p)))
    for (const f of datedFiles) {
      expect(stems.has(f.replace(/\.adoc$/, ''))).toBe(true)
    }
  })

  it('emits a valid tree with newsml.xml and per-article newsml.xml, preserving pinned shapes', async () => {
    const posts = loadSpokePosts(spoke).slice(0, 10)
    const rendered = await renderPostBodies(posts)
    const outDir = makeTempDir()

    const count = emitNewsml({
      spoke,
      posts,
      outDir,
      renderBody: (body, post) => rendered.get(postStem(post)) ?? body,
    })

    expect(count).toBe(posts.length)
    expect(validateOutput(outDir)).toEqual([])

    const index = parseNewsMessage(readFileSync(join(outDir, 'newsml.xml'), 'utf8'))
    expect(index.header.sender).toBe('Ribose')
    expect(index.items).toHaveLength(posts.length)

    const sample = posts[0]
    const stem = postStem(sample)
    const articleXml = readFileSync(join(outDir, 'articles', stem, 'newsml.xml'), 'utf8')
    const item = parseNewsItem(articleXml)

    expect(item.itemMeta.guid).toBe(`urn:ribose:news:${sample.date}:metanorma:${sample.slug}`)
    expect(item.itemMeta.canonical).toBe(`https://www.metanorma.org/blog/${stem}/`)
    expect(item.itemMeta.provider).toEqual({ qcode: 'nprov:metanorma', name: 'Metanorma' })
    expect(item.contentMeta?.by).toBeTruthy()
  })

  it('falls back to Metanorma byline when author frontmatter is absent', () => {
    const outDir = makeTempDir()
    const synthetic = {
      date: '2026-01-01',
      slug: 'byline-fallback-test',
      title: 'Byline Fallback Test',
      format: 'adoc' as const,
      author: 'Metanorma',
      canonical: 'https://www.metanorma.org/blog/2026-01-01-byline-fallback-test/',
      body: '= Byline Fallback Test\n\nBody.\n',
    }
    emitNewsml({
      spoke,
      posts: [synthetic],
      outDir,
      renderBody: () => '<p>Body.</p>',
    })

    const item = parseNewsItem(readFileSync(join(outDir, 'articles/2026-01-01-byline-fallback-test/newsml.xml'), 'utf8'))
    expect(item.contentMeta?.by).toBe('Metanorma')
  })

  it('is deterministic across two emits over identical input', async () => {
    const posts = loadSpokePosts(spoke).slice(0, 5)
    const rendered = await renderPostBodies(posts)
    const outA = makeTempDir()
    const outB = makeTempDir()

    emitNewsml({ spoke, posts, outDir: outA, renderBody: (b, p) => rendered.get(postStem(p)) ?? b })
    emitNewsml({ spoke, posts, outDir: outB, renderBody: (b, p) => rendered.get(postStem(p)) ?? b })

    expect(readFileSync(join(outA, 'newsml.xml'), 'utf8')).toBe(readFileSync(join(outB, 'newsml.xml'), 'utf8'))
    const stem = postStem(posts[0])
    expect(readFileSync(join(outA, 'articles', stem, 'newsml.xml'), 'utf8')).toBe(
      readFileSync(join(outB, 'articles', stem, 'newsml.xml'), 'utf8'),
    )
  })

  it('emits bodyXhtml matching the site mirror-loader render pipeline', async () => {
    const sample = loadSpokePosts(spoke)[0]
    const stem = postStem(sample)
    const rendered = await renderPostBodies([sample])
    const outDir = makeTempDir()

    emitNewsml({
      spoke,
      posts: [sample],
      outDir,
      renderBody: (b, p) => rendered.get(postStem(p)) ?? b,
    })

    const envelope = JSON.parse(readFileSync(join('mirror-json/blog', `${stem}.json`), 'utf8')) as {
      title?: string
      mirror_json?: string
    }
    const { html: loaderHtml } = await defaultPipeline.run(envelope.mirror_json ?? '', {
      stripFirstHeadingIf: envelope.title || undefined,
    })

    const item = parseNewsItem(readFileSync(join(outDir, 'articles', stem, 'newsml.xml'), 'utf8'))
    expect(item.contentMeta?.bodyXhtml).toBe(loaderHtml.trim())
  })
})
