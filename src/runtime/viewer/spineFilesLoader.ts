import { ref } from 'valtio'
import type { SpineFiles } from '../../pages/Index'
import { FileSpineLoader } from '../../lib/FileSpineLoader'
import { spineViewerStore } from '../../store/spineViewerStore'

export const SPINE_KEY = 'viewer-spine'
export const SECOND_SPINE_KEY = 'viewer-spine-2'

function isSkelFile(file: File): boolean {
	return file.name.toLowerCase().endsWith('.skel')
}

/** `"key"` for a single skeleton, `"key/skeleton"` when several share one atlas. */
export function primarySpineKey(files: SpineFiles | null, selectedSkeleton: string): string {
	const multi = !!files?.skeletonFiles && files.skeletonFiles.length > 1
	return multi && selectedSkeleton ? `${SPINE_KEY}/${selectedSkeleton}` : SPINE_KEY
}

// Wait for decoding to settle even if the scene closes mid-load. Destroying
// earlier would miss textures added to the loader after destroy() returned.
async function loadForScene(loader: FileSpineLoader, key: string, signal: AbortSignal) {
	try {
		await loader.loadSpine(key)
		signal.throwIfAborted()
	} catch (error) {
		loader.destroy()
		throw error
	}

	// Let Svelte unmount the SpineNode before freeing the atlas it references.
	signal.addEventListener('abort', () => queueMicrotask(() => loader.destroy()), { once: true })
	return loader
}

/**
 * Parse the dropped files and load the primary skeleton. Publishes the loader (and the raw data
 * the atlas explorer/export need) to the store before the skeleton finishes loading, because the
 * mipmap atlas-source lookup reads `refs.fileSpineLoader` while textures are being created.
 */
export async function loadPrimarySpine(
	files: SpineFiles,
	selectedSkeleton: string,
	signal: AbortSignal,
): Promise<FileSpineLoader> {
	const atlasText = await files.atlasFile.text()
	signal.throwIfAborted()
	const multi = !!files.skeletonFiles && files.skeletonFiles.length > 1

	let loader: FileSpineLoader
	if (multi) {
		loader = new FileSpineLoader(files, atlasText)
		spineViewerStore.refs.spineData = { skeletonData: '', atlasText }
	} else {
		const skeletonData = isSkelFile(files.jsonFile)
			? await files.jsonFile.arrayBuffer()
			: await files.jsonFile.text()
		signal.throwIfAborted()
		spineViewerStore.refs.spineData = { skeletonData, atlasText }
		loader = new FileSpineLoader(skeletonData, atlasText, files.imageFiles)
	}
	spineViewerStore.refs.imageFiles = ref(files.imageFiles)
	spineViewerStore.refs.fileSpineLoader = ref(loader)

	return loadForScene(loader, primarySpineKey(files, selectedSkeleton), signal)
}

export async function loadSecondSpine(files: SpineFiles, signal: AbortSignal): Promise<FileSpineLoader> {
	const atlasText = await files.atlasFile.text()
	const skeletonData = isSkelFile(files.jsonFile)
		? await files.jsonFile.arrayBuffer()
		: await files.jsonFile.text()

	signal.throwIfAborted()
	const loader = new FileSpineLoader(skeletonData, atlasText, files.imageFiles)
	spineViewerStore.refs.secondFileSpineLoader = ref(loader)

	return loadForScene(loader, SECOND_SPINE_KEY, signal)
}
