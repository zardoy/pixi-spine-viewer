// Automation page (agent.html): renders one Spine skeleton frame by frame for tools that drive a headless browser,
// such as the studio's render_spine. No UI. It uses the same runtime and spine-svelte code as the viewer, so a
// frame looks the way the skeleton looks in a game built on spine-svelte.
//
// The driver calls window.spineAgent (see SpineAgent below): load() fetches the skeleton, its atlas and the atlas
// pages from URLs, play() sets up a composition (tracks, queued animations, mixes), frame() picks the view, and
// step() advances time by an exact amount and renders, so the driver screenshots each frame with exact timing
// whatever the machine's speed. Time never moves on its own: nothing animates between step() calls.

import { Application, Container } from 'pixi.js'
import { AnimationState, AnimationStateData, Physics, Skeleton, TextureAtlas } from '@esotericsoftware/spine-core'
import {
  type AnySkeletonData,
  type AnySpine,
  SpineDisplay,
  boundsToContainTransform,
  computeDrawableAttachmentBounds,
  configureSpineSvelte,
  createSpineFromData,
  getSkeletonDrawOrderSlots,
  isDrawableAttachment,
  pickInitialSkinName,
  skeletonSetupPose,
  skeletonSetupPoseSlots,
  slotGetAttachment,
  slotGetColor,
} from 'spine-svelte'

configureSpineSvelte({
  runtimeVersion: __SPINE_RUNTIME_PACKAGE_VERSION__,
  supportedExportPrefixes: ['4.3'],
  dev: false,
})

export type AgentStep = { animation: string; track?: number; loop?: boolean; delay?: number; mix?: number; timeScale?: number }
type Bounds = { x: number; y: number; width: number; height: number }

const AGENT_API_VERSION = 1

let app: Application | null = null
let stage: Container | null = null
let spine: AnySpine | null = null
let data: AnySkeletonData | null = null
let size = { width: 720, height: 540 }

async function fetchOk(url: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return res
}

/** Queues the steps on an AnimationState the way the runtime plays them: the first per track starts, the rest queue. */
function queue(state: AnimationState, steps: AgentStep[]) {
  const started = new Set<number>()
  for (const step of steps) {
    const track = step.track ?? 0
    const entry = started.has(track)
      ? state.addAnimation(track, step.animation, Boolean(step.loop), step.delay ?? 0)
      : state.setAnimation(track, step.animation, Boolean(step.loop))
    if (!started.has(track) && step.delay) entry.delay = step.delay
    started.add(track)
    if (typeof step.mix === 'number') entry.mixDuration = step.mix
    if (typeof step.timeScale === 'number') entry.timeScale = step.timeScale
  }
}

/** The skin asked for, else the one the viewer opens with: the first that is not "default", else the first. */
function skinFor(skeletonData: AnySkeletonData, skin: string | undefined | null) {
  return skin || pickInitialSkinName(skeletonData.skins.map((s) => s.name))
}

function applySkin(skeleton: Skeleton, skin: string | undefined) {
  if (!skin) return
  ;(skeleton as unknown as { setSkin(name: string): void }).setSkin(skin)
  skeletonSetupPoseSlots(skeleton as never)
}

/** Slots the animations move: keyed directly, or attached to a keyed bone that is not the root (or below one). */
function movingSlots(skeletonData: AnySkeletonData, names: string[]) {
  const bones = new Set<number>()
  const slots = new Set<number>()
  for (const name of names) {
    for (const timeline of skeletonData.findAnimation(name)?.timelines ?? []) {
      const t = timeline as { boneIndex?: number; slotIndex?: number }
      if (typeof t.boneIndex === 'number') bones.add(t.boneIndex)
      if (typeof t.slotIndex === 'number') slots.add(t.slotIndex)
    }
  }
  return (slot: { data: { index: number }; bone: { data: { index: number }; parent: unknown } }) => {
    if (slots.has(slot.data.index)) return true
    for (let bone = slot.bone as { data: { index: number }; parent: unknown } | null; bone; bone = bone.parent as typeof bone) {
      if (bones.has(bone.data.index) && bone.parent) return true
    }
    return false
  }
}

/**
 * Box around the visible attachments of the slots `keep` accepts, in the skeleton's (Pixi, y-down) units. An
 * attachment that dwarfs everything else together (more than 8 times as wide or tall as the box of all the others:
 * a full-screen dimmer, a backdrop scaled up to cover any screen) is left out, up to three of them, or it would
 * shrink the rest to a dot. Additive and screen attachments (glow, fire, light) only count when nothing else is
 * drawn: they spread far around the subject.
 */
function poseBounds(skeleton: Skeleton, keep: (slot: never) => boolean): Bounds | null {
  const boxes: { minX: number; minY: number; maxX: number; maxY: number }[] = []
  const glows: typeof boxes = []
  for (const slot of getSkeletonDrawOrderSlots(skeleton) as never[]) {
    if (!keep(slot)) continue
    const attachment = slotGetAttachment(slot)
    if (!attachment || !isDrawableAttachment(attachment)) continue
    const color = slotGetColor(slot)
    if (color && color.a < 0.02) continue
    const b = computeDrawableAttachmentBounds(attachment, slot, skeleton)
    if (!b || !Number.isFinite(b.minX) || !Number.isFinite(b.maxY)) continue
    // Glows, fire and light (additive / screen) are left out of the framing when there is anything drawn normally.
    const blend = (slot as { data?: { blendMode?: number } }).data?.blendMode ?? 0
    ;(blend === 0 ? boxes : glows).push(b)
  }
  if (!boxes.length) boxes.push(...glows)
  const kept = [...boxes].sort((a, b) => (b.maxX - b.minX) * (b.maxY - b.minY) - (a.maxX - a.minX) * (a.maxY - a.minY))
  for (let i = 0; i < 3 && kept.length >= 2; i++) {
    const [big, ...rest] = kept
    const restW = Math.max(...rest.map((b) => b.maxX)) - Math.min(...rest.map((b) => b.minX))
    const restH = Math.max(...rest.map((b) => b.maxY)) - Math.min(...rest.map((b) => b.minY))
    if (big!.maxX - big!.minX > restW * 8 || big!.maxY - big!.minY > restH * 8) kept.shift()
    else break
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const b of kept) {
    minX = Math.min(minX, b.minX); minY = Math.min(minY, b.minY); maxX = Math.max(maxX, b.maxX); maxY = Math.max(maxY, b.maxY)
  }
  return Number.isFinite(minX) && maxX - minX > 1 && maxY - minY > 1 ? { x: minX, y: minY, width: maxX - minX, height: maxY - minY } : null
}

function join(a: Bounds | null, b: Bounds | null): Bounds | null {
  if (!a) return b
  if (!b) return a
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y)
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y }
}

const SpineAgent = {
  version: AGENT_API_VERSION,

  /** Loads a skeleton (.skel or .json) and its atlas from URLs; atlas pages are fetched next to the atlas. */
  async load(options: { skeletonUrl: string; atlasUrl: string; width: number; height: number; background: string }) {
    size = { width: options.width, height: options.height }
    if (!app) {
      app = new Application()
      await app.init({
        width: size.width,
        height: size.height,
        background: options.background,
        antialias: true,
        preserveDrawingBuffer: true,
        autoStart: false,
        resolution: 1,
      })
      document.body.appendChild(app.canvas)
      stage = new Container()
      app.stage.addChild(stage)
    } else {
      app.renderer.resize(size.width, size.height)
      app.renderer.background.color = options.background
    }
    app.ticker.stop()
    const [skeletonRes, atlasRes] = await Promise.all([fetchOk(options.skeletonUrl), fetchOk(options.atlasUrl)])
    const binary = !/\.json(\?|$)/i.test(options.skeletonUrl)
    const skeletonBytes = binary ? await skeletonRes.arrayBuffer() : await skeletonRes.text()
    const atlasText = await atlasRes.text()
    const pages = new TextureAtlas(atlasText).pages.map((page) => page.name)
    const images = await Promise.all(
      pages.map(async (name) => {
        const blob = await (await fetchOk(new URL(name, options.atlasUrl).toString())).blob()
        return new File([blob], name)
      }),
    )
    const loaded = await SpineDisplay.loadSpineDataFromFiles(skeletonBytes, atlasText, images)
    data = loaded.skeletonData
    spine?.destroy()
    spine = createSpineFromData(data)
    spine.autoUpdate = false
    stage!.addChild(spine)
    return {
      animations: data.animations.map((a) => ({ name: a.name, duration: a.duration })),
      skins: data.skins.map((s) => s.name),
      version: data.version,
    }
  },

  /** Starts the composition from the setup pose with the skin (default: the viewer's initial skin); says which skin. */
  play(steps: AgentStep[], skin?: string | null): { error?: string; skin?: string } {
    if (!spine || !data) return { error: 'nothing loaded' }
    const missing = steps.filter((s) => !data!.findAnimation(s.animation)).map((s) => s.animation)
    if (missing.length) return { error: `no animation ${missing.join(', ')}. It has: ${data.animations.map((a) => a.name).join(', ')}` }
    if (skin && !data.findSkin(skin)) return { error: `no skin ${skin}. It has: ${data.skins.map((s) => s.name).join(', ')}` }
    const chosen = skinFor(data, skin)
    applySkin(spine.skeleton, chosen)
    spine.state.clearTracks()
    skeletonSetupPose(spine.skeleton as never)
    queue(spine.state, steps)
    spine.update(0)
    app!.render()
    return { skin: chosen }
  },

  /**
   * Frames the view. Default: what the steps move, where it ends up (60%, 80% and 100% of `seconds`, joined), so an
   * intro that flies in from far away is framed where it lands; a skeleton holding larger still things (another
   * screen, a full-screen dimmer) does not shrink it. Given bounds (skeleton units) are used as they are.
   */
  frame(options: { steps: AgentStep[]; skin?: string; seconds: number; bounds?: Bounds | null; padding?: number }) {
    if (!spine || !data) return null
    let box = options.bounds ?? null
    if (!box) {
      const skeleton = new Skeleton(data as never)
      applySkin(skeleton, skinFor(data, options.skin))
      skeletonSetupPose(skeleton as never)
      const state = new AnimationState(new AnimationStateData(data as never))
      queue(state, options.steps)
      const keep = movingSlots(data, options.steps.map((s) => s.animation))
      let time = 0
      for (const at of [0.6, 0.8, 1].map((k) => k * options.seconds)) {
        while (time + 1e-6 < at) {
          const dt = Math.min(1 / 60, at - time)
          state.update(dt)
          state.apply(skeleton)
          skeleton.update(dt)
          time += dt
        }
        skeleton.updateWorldTransform(Physics.update)
        box = join(box, poseBounds(skeleton, keep as never) ?? poseBounds(skeleton, () => true))
      }
    }
    if (!box) return null
    const fit = boundsToContainTransform(box, size.width, size.height, options.padding ?? Math.round(Math.min(size.width, size.height) * 0.06))
    spine.position.set(fit.x, fit.y)
    spine.scale.set(fit.scale)
    app!.render()
    return box
  },

  /** Advances time by `seconds` and renders the frame. */
  step(seconds: number) {
    if (!spine) return
    spine.update(seconds)
    app!.render()
  },
}

declare global {
  interface Window {
    spineAgent: typeof SpineAgent
  }
}

window.spineAgent = SpineAgent
document.documentElement.dataset.spineAgent = String(AGENT_API_VERSION)
