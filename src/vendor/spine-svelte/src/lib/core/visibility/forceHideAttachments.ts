import type { AnySpine } from '../runtime/spineRuntime'
import {
	getSkeletonDrawOrderSlots,
	slotGetAttachment,
	slotGetColor,
	slotSetAlpha,
	slotSyncAlphaFromPose,
} from '../runtime/spineSlot'
import { isDrawableAttachment, isRegionLikeAttachment } from '../runtime/spineAttachments'

export type ForceHideAttachmentsOptions = {
	/** Hide every drawable attachment — leaves only debug/wireframe overlays visible. */
	wireframe?: boolean
	/** Hide when the attachment path or name starts with any of these. */
	prefixes?: readonly string[] | null
	/** Hide when the attachment path or name equals any of these. */
	exact?: readonly string[] | null
}

export function hasForceHideWork(options: ForceHideAttachmentsOptions): boolean {
	return Boolean(options.wireframe || options.prefixes?.length || options.exact?.length)
}

/**
 * Alpha each slot had before this module zeroed it, per spine. On Spine 4.3 an unconstrained slot's
 * `pose` and `appliedPose` are the same object, so the zero we write is also what "the pose" reads
 * back: nothing else holds the real value, and it has to be remembered here.
 */
const hiddenAlpha = new WeakMap<object, Map<unknown, number>>()

function hiddenSlotsOf(spine: AnySpine): Map<unknown, number> {
	let map = hiddenAlpha.get(spine)
	if (!map) {
		map = new Map()
		hiddenAlpha.set(spine, map)
	}
	return map
}

function hideSlot(hidden: Map<unknown, number>, slot: unknown): void {
	const color = slotGetColor(slot)
	if (!color) return
	// Above 0 it was just (re)written by an animation or the setup pose, so it is the real value.
	// At 0 with an entry it is our own zero from an earlier frame: keep what we remembered.
	if (color.a > 0 || !hidden.has(slot)) hidden.set(slot, color.a)
	slotSetAlpha(slot, 0)
}

function unhideSlot(hidden: Map<unknown, number>, slot: unknown): void {
	const remembered = hidden.get(slot)
	if (remembered === undefined) {
		slotSyncAlphaFromPose(slot)
		return
	}
	hidden.delete(slot)
	const color = slotGetColor(slot)
	if (!color) return
	// Something rewrote the alpha while it was hidden (a skin change, an alpha timeline): it wins.
	if (color.a > 0) return
	// A slot with a separate unmixed pose reads the real alpha from it; otherwise our memory is all there is.
	const poseColor = (slot as { pose?: { color?: unknown } }).pose?.color
	if (poseColor && poseColor !== color) slotSyncAlphaFromPose(slot)
	else slotSetAlpha(slot, remembered)
}

/**
 * Hide attachments by zeroing slot alpha so the batcher skips them.
 *
 * Alpha rather than `setAttachment(null)` because the attachment must stay in place for the
 * animation's own timelines. Un-hiding restores the alpha the slot had before it was zeroed (or the
 * unmixed pose's, when the slot has a separate one) rather than a hardcoded 1, so an animation's
 * alpha timeline keeps working through the toggle. A slot stays restorable when its attachment is
 * swapped away or the whole hide list is emptied while it is hidden.
 *
 * Must run after any attachment-mix pass — see FRAME_PHASE in pixi-svelte.
 */
export function applyForceHideAttachments(
	spine: AnySpine,
	options: ForceHideAttachmentsOptions,
): void {
	const { wireframe, prefixes, exact } = options
	const hasPrefixes = Boolean(prefixes?.length)
	const hasExact = Boolean(exact?.length)
	const hidden = hiddenSlotsOf(spine)
	if (!wireframe && !hasPrefixes && !hasExact) {
		for (const slot of [...hidden.keys()]) unhideSlot(hidden, slot)
		return
	}

	const drawOrder = getSkeletonDrawOrderSlots(spine.skeleton)
	const slots = drawOrder.length > 0 ? drawOrder : [...spine.skeleton.slots]

	for (const slot of slots) {
		const attachment = slotGetAttachment(slot)
		if (!attachment || !isDrawableAttachment(attachment)) {
			if (hidden.has(slot)) unhideSlot(hidden, slot)
			continue
		}

		if (wireframe) {
			hideSlot(hidden, slot)
			continue
		}

		const name = (attachment as { name: string }).name
		const path = (isRegionLikeAttachment(attachment) ? attachment.path : undefined) ?? name

		const matches =
			(hasPrefixes &&
				prefixes!.some((p) => (path && path.startsWith(p)) || (name && name.startsWith(p)))) ||
			(hasExact && exact!.some((p) => path === p || name === p))

		if (matches) hideSlot(hidden, slot)
		else unhideSlot(hidden, slot)
	}
}
