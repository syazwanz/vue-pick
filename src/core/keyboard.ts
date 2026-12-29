import { computePosition } from "./positioning"
import type { PositionInput, PositionResult } from "./positioning"

// Placement while an on-screen keyboard is open.
//
// A phone keyboard does not resize the page. It shrinks the visual viewport,
// and the browser may also slide the page up to keep the focused field in
// sight. The part of the screen the panel can use is then smaller than the
// window, and on iOS a `position: fixed` element no longer starts where client
// rects are measured from. Everything here runs only while the keyboard is
// open, apart from `fixedOrigin`, which is a no-op wherever the two already
// agree.

export interface VerticalRange {
  top: number
  bottom: number
}

// How much shorter than the page the visual viewport must be before a keyboard
// is assumed. Browser toolbars and rounding stay well under this.
const KEYBOARD_MIN_HEIGHT = 150

// Below this much room under the trigger, the panel may open above instead.
const KEYBOARD_MIN_BELOW = 120

/**
 * The part of the screen left above an open on-screen keyboard, in the same
 * coordinates as client rects. Null when no keyboard is open, or when the
 * browser has no visual viewport to ask.
 *
 * The height is multiplied by the zoom level so pinch zoom, which also shrinks
 * the visual viewport, is not mistaken for a keyboard.
 */
export function keyboardVisibleArea(): VerticalRange | null {
  if (typeof window === "undefined") return null
  const vv = window.visualViewport
  if (!vv) return null
  const covered = document.documentElement.clientHeight - vv.height * vv.scale
  if (!(covered > KEYBOARD_MIN_HEIGHT)) return null
  const top = vv.pageTop - window.scrollY
  return { top, bottom: top + vv.height }
}

/**
 * Which side the panel opens on while the keyboard is up.
 *
 * Below when the whole list fits there, or when there is a usable amount of
 * room. Otherwise whichever side has more.
 */
export function keyboardSide({
  triggerRect,
  bounds,
  naturalHeight,
  offset = 4,
  margin = 8,
}: {
  triggerRect: Pick<DOMRect, "top" | "bottom">
  bounds: VerticalRange
  naturalHeight: number
  offset?: number
  margin?: number
}): "top" | "bottom" {
  const below = bounds.bottom - triggerRect.bottom - offset - margin
  const above = triggerRect.top - bounds.top - offset - margin
  if (naturalHeight <= below || below >= KEYBOARD_MIN_BELOW) return "bottom"
  return above > below ? "top" : "bottom"
}

const TRANSLATE = /translate3d\(\s*(-?[\d.]+)px,\s*(-?[\d.]+)px/

/**
 * Where a `position: fixed` panel really starts, measured from the point client
 * rects are measured from.
 *
 * The two normally agree, and this returns zero. They part ways when iOS slides
 * the page for the keyboard, and when the panel sits inside an element with a
 * transform. Subtracting the result from the wanted position puts the panel
 * where it was meant to go in both cases.
 *
 * Reads the transform already in the DOM, so it reports nothing until the panel
 * has been placed once. A difference under a pixel is rounding, not an offset.
 */
export function fixedOrigin(el: HTMLElement | null): {
  top: number
  left: number
} {
  const none = { top: 0, left: 0 }
  if (!el || el.style.position !== "fixed") return none
  const match = el.style.transform.match(TRANSLATE)
  if (!match) return none
  const box = el.getBoundingClientRect()
  // No size means it is not laid out, hidden or in an environment with no
  // layout at all, and the rect says nothing about where it is.
  if (!box.width && !box.height) return none
  const left = box.left - Number(match[1])
  const top = box.top - Number(match[2])
  return {
    top: Math.abs(top) < 1 ? 0 : top,
    left: Math.abs(left) < 1 ? 0 : left,
  }
}

/**
 * Keeps the list inside the space above the keyboard. One per component.
 *
 * It owns three pieces of state: the height cap written to the listbox, the
 * list's own height without that cap, and the side chosen for the current
 * layout.
 */
export function createKeyboardFit() {
  let natural: number | null = null
  let sideKey = ""
  let side: "top" | "bottom" = "bottom"
  let limited: HTMLElement | null = null

  // The list's height with only the caller's own max-height applied. The side
  // is chosen from this: a capped list would always seem to fit below.
  function naturalHeight(el: HTMLElement, reuse: boolean): number {
    if (reuse && natural !== null) return natural
    const cap = el.style.maxHeight
    let height: number
    if (cap) {
      // Lifting the cap makes the list taller for a moment. A list scrolled
      // near its end has less to scroll then, so the browser pulls the scroll
      // position back and does not return it with the cap.
      const scrollTop = el.scrollTop
      el.style.maxHeight = ""
      height = el.offsetHeight
      el.style.maxHeight = cap
      if (el.scrollTop !== scrollTop) el.scrollTop = scrollTop
    } else {
      height = el.offsetHeight
    }
    natural = height || null
    return height
  }

  /**
   * Position the panel inside `input.bounds`, which the caller has already
   * narrowed to the visible area. `input.listboxHeight` is only the fallback
   * for a list that cannot be measured yet.
   *
   * `reuse` keeps the last measured height, for scroll frames where the list
   * itself cannot have changed.
   */
  function place(
    el: HTMLElement | null,
    input: PositionInput,
    reuse = false,
  ): PositionResult {
    const { triggerRect, bounds, offset = 4, margin = 8 } = input
    const measured = el ? naturalHeight(el, reuse) : 0
    const height = measured || input.listboxHeight

    // The side holds until the layout changes. Results coming and going while
    // typing change the list's height, and choosing again each time would make
    // the panel jump from one side of the trigger to the other.
    const key = [triggerRect.top, triggerRect.bottom, bounds.top, bounds.bottom]
      .map(Math.round)
      .join()
    if (key !== sideKey) {
      side = keyboardSide({
        triggerRect,
        bounds,
        naturalHeight: height,
        offset,
        margin,
      })
      // A guessed height is not worth holding on to.
      sideKey = measured ? key : ""
    }

    const space =
      side === "bottom"
        ? bounds.bottom - triggerRect.bottom
        : triggerRect.top - bounds.top
    const room = Math.max(0, space - offset - margin)
    if (el) {
      // Only ever a cap below the list's own height, which the caller's
      // max-height has already limited, so it can never raise theirs.
      el.style.maxHeight = height > room ? `${room}px` : ""
      limited = el.style.maxHeight ? el : null
    }
    return computePosition({
      ...input,
      listboxHeight: Math.min(height, room),
      placement: side,
    })
  }

  // Back to the list's own height, and forget the layout it was fitted to.
  function reset() {
    if (limited) limited.style.maxHeight = ""
    limited = null
    natural = null
    sideKey = ""
  }

  return { place, reset }
}
