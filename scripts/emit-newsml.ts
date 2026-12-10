// NewsML-G2 spoke emission: reads spoke.yaml, discovers dated posts in
// _posts/, pre-renders AsciiDoc bodies through the site's own mirror-json
// pipeline (defaultPipeline), emits dist/news-data/, and validates output.

import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { load } from 'js-yaml'
import { emitNewsml, loadMarkdownPosts, validateOutput, type Post, type Spoke } from 'newsmlg2'
import { MIRROR_DIR, mapConcurrent } from '../src/lib/mirror-store'
import { defaultPipeline } from '../src/lib/render-pipeline'

const RENDER_CONCURRENCY = 16

export interface SpokeConfig extends Spoke {
  contentDir?: string
  outDir?: string
}

export function loadSpokeConfig(configPath = 'spoke.yaml'): SpokeConfig {
  const raw = load(readFileSync(configPath, 'utf8'))
  if (!raw || typeof raw !== 'object') {
    throw new Error(`Invalid spoke config in ${configPath}`)
  }
  return raw as SpokeConfig
}

export function postStem(post: Pick<Post, 'date' | 'slug'>): string {
  return `${post.date}-${post.slug}`
}

export function loadSpokePosts(spoke: SpokeConfig): Post[] {
  const contentDir = spoke.contentDir ?? '_posts'
  const base = spoke.base.replace(/\/$/, '')
  const postsPath = spoke.postsPath ?? 'blog'
  const posts = loadMarkdownPosts({ contentDir, authorFallback: spoke.name })
  for (const post of posts) {
    post.canonical = `${base}/${postsPath}/${postStem(post)}/`
  }
  return posts
}

export async function renderPostBodies(
  posts: readonly Post[],
  mirrorDir = MIRROR_DIR,
): Promise<Map<string, string>> {
  const adocPosts = posts.filter((p) => p.format === 'adoc')
  const rendered = await mapConcurrent(adocPosts, RENDER_CONCURRENCY, async (post) => {
    const stem = postStem(post)
    const envelopePath = join(mirrorDir, 'blog', `${stem}.json`)
    const envelope = JSON.parse(await readFile(envelopePath, 'utf8')) as {
      title?: string
      mirror_json?: string
    }
    const { html } = await defaultPipeline.run(envelope.mirror_json ?? '', {
      stripFirstHeadingIf: envelope.title || undefined,
    })
    return [stem, html] as const
  })
  return new Map(rendered)
}

export async function emitSiteNewsml(options: {
  configPath?: string
  outDir?: string
  mirrorDir?: string
} = {}): Promise<{ count: number; errors: string[]; outDir: string }> {
  const spoke = loadSpokeConfig(options.configPath)
  const outDir = options.outDir ?? spoke.outDir ?? 'dist/news-data'
  const posts = loadSpokePosts(spoke)
  const renderedBodies = await renderPostBodies(posts, options.mirrorDir)
  const count = emitNewsml({
    spoke,
    posts,
    outDir,
    renderBody: (body, post) => renderedBodies.get(postStem(post)) ?? body,
  })
  const errors = validateOutput(outDir)
  return { count, errors, outDir }
}

const isMain =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isMain) {
  const { count, errors, outDir } = await emitSiteNewsml()
  if (errors.length > 0) {
    for (const e of errors) console.error(`newsml: ${e}`)
    process.exit(1)
  }
  console.log(`newsml: ${count} item(s) -> ${outDir}`)
}
