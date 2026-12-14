import type { SpineEntry, SpineBoundsData } from '../types/spinesMap'

/** Ordered PNG URLs from a map entry (png, png2, …). */
export function getSortedPngUrlsFromEntry(spine: SpineEntry): string[] {
  const pngKeys = Object.keys(spine)
    .filter((k) => k.startsWith('png') && typeof spine[k] === 'string')
    .sort((a, b) => {
      const numA = a === 'png' ? 0 : parseInt(a.replace('png', ''), 10) || 0
      const numB = b === 'png' ? 0 : parseInt(b.replace('png', ''), 10) || 0
      return numA - numB
    })
  return pngKeys.map((k) => spine[k] as string).filter(Boolean)
}

/** Safe unique key for FileSpineLoader / SpineNode inside one Application. */
export function spineKeyFromMapPath(path: string): string {
  return `map-${path.replace(/[^a-zA-Z0-9_-]+/g, '_')}`
}

/**
 * Resolve saved bounds data for an entry. The `bounds` map is keyed by the
 * skeleton's name; we try the skeleton name first, then the entry name, then
 * fall back to the sole entry when there is exactly one.
 */
export function resolveSpineBoundsData(
  spine: SpineEntry,
  skeletonName?: string | null,
): SpineBoundsData | undefined {
  const map = spine.bounds
  if (!map) return undefined
  if (skeletonName && map[skeletonName]) return map[skeletonName]
  if (map[spine.name]) return map[spine.name]
  const keys = Object.keys(map)
  if (keys.length === 1) return map[keys[0]]
  return undefined
}

/**
 * Short names for display: drops the folders every entry shares
 * ("src/shared/assets/textures/spine/symbols/coins" → "symbols/coins") and a folder named like its
 * skeleton ("logo/logo" → "logo"). `name` itself is kept (saved bounds are keyed by it).
 */
export function withShortLabels(spines: SpineEntry[]): SpineEntry[] {
  const parts = spines.map((s) => s.name.split('/'))
  let common = 0
  if (parts.length > 1) {
    const first = parts[0]
    while (
      common < first.length - 1 &&
      parts.every((p) => common < p.length - 1 && p[common] === first[common])
    ) {
      common++
    }
  } else if (parts.length === 1) {
    common = Math.max(0, parts[0].length - 2)
  }
  return spines.map((s, i) => {
    const rest = parts[i].slice(common)
    const last = rest.length
    if (last >= 2 && rest[last - 2] === rest[last - 1].replace(/ \((skel|json)\)$/, '')) rest.splice(last - 2, 1)
    return { ...s, label: s.label ?? rest.join('/') }
  })
}
