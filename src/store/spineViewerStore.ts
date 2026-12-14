import { proxy } from 'valtio';
import { Container, Application as PIXIApplication } from 'pixi.js';
import type { AnySpine } from 'spine-svelte';
import { AnimationViewport } from 'spine-svelte';
import { SpineFiles } from '../pages/Index';
import type { FileSpineLoader } from '../lib/FileSpineLoader';

export interface SyncedDirHandles {
  jsonHandle: FileSystemFileHandle;
  atlasHandle: FileSystemFileHandle;
  imageHandles: FileSystemFileHandle[];
}

export interface SpineViewerState {
  refs: {
    container: Container | null;
    app: PIXIApplication | null;
    spine: AnySpine | null;
    stressTestRunning: boolean;
    perfSpines: AnySpine[];
    spineData: { skeletonData: string | ArrayBuffer; atlasText: string } | null;
    imageFiles: File[] | null;
    currentViewport: AnimationViewport | null;
    previousViewport: AnimationViewport | null;
    viewportTransitionStart: number;
    /** Raw handles (ref-wrapped to avoid proxy breaking getFile() this context) */
    syncedDirHandles: SyncedDirHandles | null;
    /** Ref-wrapped — mipmap atlas-source lookups read these directly, not through valtio. */
    fileSpineLoader: FileSpineLoader | null;
    secondFileSpineLoader: FileSpineLoader | null;
  };

  ui: {
    isPlaying: boolean;
    loop: boolean;
    speed: number;
    scale: number;
    /** When true, auto viewport tick must not overwrite ui.scale. */
    userScaleOverride: boolean;
    /** When true, auto viewport tick must not overwrite manualPosition. */
    userPositionOverride: boolean;
    timeline: number;
    timelineDuration: number;
    debugBones: boolean;
    /** Mip chain on the loaded spine's atlas pages — QA tool for texture minification. */
    mipmapsEnabled: boolean;
    /** Overrides every slot's blend mode; 'original' keeps the authored ones */
    blendMode: 'original' | 'normal' | 'add' | 'multiply' | 'screen';
    /** Red/green origin axes at skeleton (0, 0), matching the Spine editor. */
    debugOriginAxes: boolean;
    /** Green overlay: current pose bounds (spine.bounds). */
    debugBoundsLive: boolean;
    /** Yellow overlay: full-animation union bounds. */
    debugBoundsMax: boolean;
    /** Cyan hairline box around the size1, size2, ... bones. Only drawn when the skeleton has them. */
    debugSizeBones: boolean;
    selectedAnimation: string;
    previousAnimation: string;
    animations: string[];
    /** Second spine animations */
    secondAnimations: string[];
    /** Second spine animation (null = follow first spine) */
    secondSelectedAnimation: string | null;
    selectedSkin: string;
    skins: string[];
    infoPanelPos: { x: number; y: number };
    fps: number;
    fpsRendered: number;
    /** JS heap used in MB (Chrome only) */
    memoryMB: number | null;
    /** Average frame time in ms (computed every second from ticker) */
    frameTimeMs: number | null;
    /** WebGL draw calls in the last rendered frame */
    drawCalls: number;
    /** GPU time for last measured frame (ms), WebGL timer query when supported */
    gpuTimeMs: number | null;
    /** Whether EXT_disjoint_timer_query is available in this browser */
    gpuTimerSupported: boolean;
    backgroundColor: string;
    mixTime: number;
    /** When false, animation switches use mixTime 0 (instant). */
    mixTimeEnabled: boolean;
    /**
     * Blend the rendered result between animations instead of Spine mixing — for frame-by-frame
     * art whose attachment swaps can't mix. 'off' = plain mixing.
     */
    crossfadeMode: 'off' | 'over' | 'dissolve';
    /** Seconds the crossfade takes. */
    crossfadeDuration: number;
    /** 'auto' = only when an involved animation keys attachments; 'always' = every switch. */
    crossfadeTrigger: 'auto' | 'always';
    spinePosition: { x: number; y: number };
    /** Interactive viewport position (drag-pan); auto-fit writes here until user pans. */
    manualPosition: { x: number; y: number };
    manualGuideSize: { width: number; height: number };
    /** Guide rect position (fixed); spine offset by manualPosition from this */
    manualGuidePosition: { x: number; y: number };
    /** When true, render the yellow guide border (auto + manual). */
    guideBoundsEnabled: boolean;
    /** How auto viewport / scale is chosen on load and when autoscale settings change. */
    autoViewportMode: 'first' | 'per-animation' | 'all';
    /** Animation name for `first` mode; empty string = first animation in list. */
    autoViewportAnimation: string;
    attachmentTestPanelVisible: boolean;
    attachmentTestPanelPos: { x: number; y: number };
    /** Attachment test marker: blue instead of red */
    attachmentTestBoxBlue: boolean;
    /** Attachment test marker: 2× size (20×20 vs 10×10) */
    attachmentTestBoxLarge: boolean;
    /** Slot follow: use spine draw order (above target slot only) instead of top overlay. */
    attachmentTestUseSpineDrawOrder: boolean;
    /** U key: hide texture attachments by path */
    attachmentHidePanelVisible: boolean;
    attachmentHidePanelPos: { x: number; y: number };
    /** Paths to hide (forceHideAttachment array). Unchecked = hidden. */
    hiddenAttachmentPaths: string[];
    /** Current texture attachment paths from spine (path or name for Region/Mesh) */
    availableTextureAttachmentPaths: string[];
    selectedAttachmentSlot: string;
    availableAttachmentSlots: string[];
    /** 'slot' = follow attachment slot, 'bone' = follow bone directly */
    attachmentFollowMode: 'slot' | 'bone';
    selectedAttachmentBone: string;
    availableBones: string[];
    /** Bone follow: apply an extra x/y offset (in bone-local units) to the marker. */
    attachmentTestBoneOffsetEnabled: boolean;
    attachmentTestBoneOffsetX: number;
    attachmentTestBoneOffsetY: number;
    attachmentDownloadModalOpen: boolean;
    atlasExplorerModalOpen: boolean;
    skeletonSelectModalOpen: boolean;
    /** When spine has multiple .skel/.json, which skeleton variant is selected (filename without ext) */
    selectedSkeleton: string;
    /** When spine has multiple .skel/.json, list of available skeleton names for dropdown */
    availableSkeletonNames: string[];
    /** Second spine multi-skeleton: selected variant (filename without ext) */
    selectedSecondSkeleton: string;
    /** Second spine multi-skeleton names for dropdown */
    availableSecondSkeletonNames: string[];
    resetCounter: number;
    /** When true, increment resetCounter whenever the selected animation changes (so animation starts from beginning with mix). */
    increaseResetCounterOnAnimSwitch: boolean;
    /** When true, play animation in reverse. */
    isReversed: boolean;
    /** After switching animation: keep current play state, or force play/pause. */
    actionAfterAnimSwitch: 'same state' | 'force play' | 'force pause';
    mountCount: number;
    particleGeneratorPanelVisible: boolean;
    particleGeneratorPanelPos: { x: number; y: number } | null;
    showSpawnBounds: boolean;
    spawnBounds: { x: [number, number]; y: [number, number] } | null;
    /** Custom events added via N key: { animationName: { eventName: time } } */
    customEvents: Record<string, Record<string, number>>;
    /** Set when skeleton/atlas parsing fails after files were opened */
    loadError: string | null;
  };

  files: SpineFiles | null;
  /** Second spine files for comparison */
  secondFiles: SpineFiles | null;
  /** Offset for second spine (x, y, scale) */
  secondSpineOffset: { x: number; y: number; scale: number };
  /** Opacity for second spine (0-1) */
  secondSpineOpacity: number;
  /** When true, we poll for JSON changes and reload on change (handles in refs.syncedDirHandles) */
  syncedDir: boolean | null;
  /** Pending skeleton selection: multiple .skel/.json with shared atlas (ref-wrapped to avoid proxy) */
  pendingSkeletonSelection: { current: { skeletonFiles: File[]; atlasFile: File; imageFiles: File[] } } | null;
  /** Callback when user picks a skeleton from SkeletonSelectModal (ref-wrapped to avoid proxy) */
  skeletonSelectOnSelect: { current: (files: import("../pages/Index").SpineFiles) => void } | null;
  /** When reloading from synced dir, preserve this animation */
  reloadPreserveAnimation: string | null;
}

export const initialState: SpineViewerState = {
  refs: {
    container: null,
    app: null,
    spine: null,
    stressTestRunning: false,
    perfSpines: [],
    spineData: null,
    imageFiles: null,
    fileSpineLoader: null,
    secondFileSpineLoader: null,
    currentViewport: null,
    previousViewport: null,
    viewportTransitionStart: 0,
    syncedDirHandles: null,
  },
  ui: {
    isPlaying: true,
    loop: true,
    speed: 1.0,
    scale: 1.0,
    /** When true, auto viewport tick must not overwrite ui.scale. */
    userScaleOverride: false,
    userPositionOverride: false,
    timeline: 0,
    timelineDuration: 0,
    debugBones: false,
    mipmapsEnabled: false,
    blendMode: 'original',
    debugOriginAxes: true,
    debugBoundsLive: false,
    debugBoundsMax: false,
    debugSizeBones: true,
    selectedAnimation: '',
    previousAnimation: '',
    animations: [],
    secondAnimations: [],
    secondSelectedAnimation: null,
    selectedSkin: '',
    skins: [],
    infoPanelPos: { x: 0, y: 0 },
    fps: 0,
    fpsRendered: 0,
    memoryMB: null,
    frameTimeMs: null,
    drawCalls: 0,
    gpuTimeMs: null,
    gpuTimerSupported: false,
    backgroundColor: '#2a2a2a',
    mixTime: 0.25,
    mixTimeEnabled: true,
    crossfadeMode: 'off',
    crossfadeDuration: 0.3,
    crossfadeTrigger: 'auto',
    spinePosition: { x: 0, y: 0 },
    manualPosition: { x: 0, y: 0 },
    manualGuideSize: { width: 800, height: 600 },
    manualGuidePosition: { x: 0, y: 0 },
    guideBoundsEnabled: false,
    autoViewportMode: 'first',
    autoViewportAnimation: '',
    attachmentTestPanelVisible: false,
    attachmentTestPanelPos: { x: 0, y: 0 },
    attachmentTestBoxBlue: false,
    attachmentTestBoxLarge: false,
    attachmentTestUseSpineDrawOrder: false,
    attachmentHidePanelVisible: false,
    attachmentHidePanelPos: { x: 0, y: 0 },
    hiddenAttachmentPaths: [],
    availableTextureAttachmentPaths: [],
    selectedAttachmentSlot: '',
    availableAttachmentSlots: [],
    attachmentFollowMode: 'slot',
    selectedAttachmentBone: '',
    attachmentTestBoneOffsetEnabled: false,
    attachmentTestBoneOffsetX: 0,
    attachmentTestBoneOffsetY: 0,
    availableBones: [],
    attachmentDownloadModalOpen: false,
    atlasExplorerModalOpen: false,
    skeletonSelectModalOpen: false,
    selectedSkeleton: '',
    availableSkeletonNames: [],
    selectedSecondSkeleton: '',
    availableSecondSkeletonNames: [],
    resetCounter: 0,
    increaseResetCounterOnAnimSwitch: false,
    isReversed: false,
    actionAfterAnimSwitch: 'same state',
    mountCount: 0,
    particleGeneratorPanelVisible: false,
    particleGeneratorPanelPos: null,
    showSpawnBounds: false,
    spawnBounds: null,
    customEvents: {},
    loadError: null,
  },
  files: null,
  secondFiles: null,
  secondSpineOffset: { x: 0, y: 0, scale: 1 },
  secondSpineOpacity: 1,
  syncedDir: null,
  reloadPreserveAnimation: null,
  pendingSkeletonSelection: null,
  skeletonSelectOnSelect: null,
};

export const spineViewerStore = proxy<SpineViewerState>(structuredClone(initialState));

export function resetSpineViewerState(): void {
  const fresh = structuredClone(initialState);
  Object.assign(spineViewerStore.refs, fresh.refs);
  Object.assign(spineViewerStore.ui, fresh.ui);
  spineViewerStore.files = fresh.files;
  spineViewerStore.secondFiles = fresh.secondFiles;
  spineViewerStore.secondSpineOffset = fresh.secondSpineOffset;
  spineViewerStore.secondSpineOpacity = fresh.secondSpineOpacity;
  spineViewerStore.syncedDir = fresh.syncedDir;
  spineViewerStore.reloadPreserveAnimation = fresh.reloadPreserveAnimation;
  spineViewerStore.pendingSkeletonSelection = fresh.pendingSkeletonSelection;
  spineViewerStore.skeletonSelectOnSelect = fresh.skeletonSelectOnSelect;
}

/** Apply playback state after animation switch based on actionAfterAnimSwitch. */
export function applyActionAfterAnimSwitch(): void {
  const action = spineViewerStore.ui.actionAfterAnimSwitch;
  if (action === 'force play') spineViewerStore.ui.isPlaying = true;
  else if (action === 'force pause') spineViewerStore.ui.isPlaying = false;
}

(window as any).spineViewerStore = spineViewerStore;
(window as any).state = spineViewerStore;
