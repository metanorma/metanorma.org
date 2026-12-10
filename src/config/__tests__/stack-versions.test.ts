import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const NETWORK_CORE_BASELINE = {
  astro: '^7.4.14',
  vite: '^8.4',
  tailwindcss: '^4.3.5',
  vue: '^3.5.47',
} as const

describe('network core stack versions (www.ribose.com#217)', () => {
  const pkg = JSON.parse(
    readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
  ) as {
    dependencies?: Record<string, string>
    devDependencies?: Record<string, string>
  }

  const declared = { ...pkg.dependencies, ...pkg.devDependencies }

  it.each(Object.entries(NETWORK_CORE_BASELINE))(
    'matches baseline for %s (%s)',
    (name, expected) => {
      expect(declared[name]).toBe(expected)
    },
  )
})
