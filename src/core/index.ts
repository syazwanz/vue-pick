// Core — framework-agnostic logic
// Option normalization, filtering, keyboard nav, selection state

export interface OptionItem {
  label: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value: any
  disabled?: boolean
  // An array (even an empty one) marks this node as a branch. Omit the key
  // entirely for a leaf.
  children?: OptionItem[]
  // The caller's original object, kept so `select`/`deselect` can hand back
  // what was passed in rather than our converted shape.
  raw?: unknown
}

export interface OptionGroup {
  label: string
  disabled?: boolean
  options: OptionItem[]
}

export type OptionOrGroup = OptionItem | OptionGroup

export function isOptionGroup(item: OptionOrGroup): item is OptionGroup {
  return "options" in item && Array.isArray(item.options)
}

export { generateId, resetIdCounter } from "./id"
export { flattenOptions } from "./flatten"
export type { FlatOption } from "./flatten"
export {
  filterFlat,
  filterFlatWith,
  foldForSearch,
  optionMatches,
} from "./filter"
export { normalizeOptions, isUnloaded, DEFAULT_KEYS } from "./normalize"
export type { OptionKeys, LazyChildren } from "./normalize"
export { computePosition } from "./positioning"
export type { FloatingUiLibrary } from "./positioning"
export type { PositionResult } from "./positioning"
export { lockScroll, lockBodyScroll, unlockBodyScroll } from "./bodyScrollLock"
export {
  setupScrollListeners,
  findScrollParent,
  isPinnedWithin,
  scrollParents,
} from "./scrollListeners"
export {
  establishesContainingBlock,
  promoteToContainingBlock,
  releaseContainingBlock,
} from "./containingBlock"
export { isClippedOutOfView } from "./visibility"
export { createKeyboardFit, fixedOrigin, keyboardVisibleArea } from "./keyboard"
export type { VerticalRange } from "./keyboard"
export { setupResizeObserver } from "./resizeObserver"
export { resolveOptionAttrs, NO_OPTION_ATTRS } from "./optionAttrs"
export type { OptionAttrsFn, ResolvedOptionAttrs } from "./optionAttrs"
export { resolvePartClass } from "./classes"
export type { VPickClasses } from "./classes"
export { createHiddenMoveGuard } from "./hiddenMove"
