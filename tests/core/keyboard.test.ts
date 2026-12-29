import { describe, it, expect, afterEach } from "vitest"
import {
  fixedOrigin,
  keyboardSide,
  keyboardVisibleArea,
} from "../../src/core/keyboard"
import { computePosition } from "../../src/core/positioning"
import { isClippedOutOfView } from "../../src/core/visibility"
import { setupScrollListeners } from "../../src/core/scrollListeners"

function define(target: object, name: string, value: unknown) {
  Object.defineProperty(target, name, { value, configurable: true })
}

function screen(
  viewport: Record<string, number> | undefined,
  scrollY = 0,
  clientHeight = 714,
) {
  define(window, "visualViewport", viewport)
  define(window, "scrollY", scrollY)
  define(document.documentElement, "clientHeight", clientHeight)
}

afterEach(() => {
  screen(undefined)
  document.body.innerHTML = ""
})

describe("keyboardVisibleArea", () => {
  it("is the space above the keyboard, in client rect coordinates", () => {
    // An iPhone with the keyboard open: the page has slid up by 300px.
    screen({ height: 384, scale: 1, pageTop: 300, offsetTop: 300 }, 300)
    expect(keyboardVisibleArea()).toEqual({ top: 0, bottom: 384 })
  })

  it("follows a browser that reports the slide in the viewport alone", () => {
    screen({ height: 384, scale: 1, pageTop: 300, offsetTop: 300 }, 0)
    expect(keyboardVisibleArea()).toEqual({ top: 300, bottom: 684 })
  })

  it("is null with the keyboard closed", () => {
    screen({ height: 714, scale: 1, pageTop: 0, offsetTop: 0 })
    expect(keyboardVisibleArea()).toBeNull()
  })

  it("is null with no visual viewport", () => {
    screen(undefined)
    expect(keyboardVisibleArea()).toBeNull()
  })

  it("is null under pinch zoom alone", () => {
    screen({ height: 357, scale: 2, pageTop: 100, offsetTop: 100 })
    expect(keyboardVisibleArea()).toBeNull()
  })

  it("ignores a browser toolbar's worth of difference", () => {
    screen({ height: 614, scale: 1, pageTop: 0, offsetTop: 0 })
    expect(keyboardVisibleArea()).toBeNull()
  })
})

describe("keyboardSide", () => {
  const bounds = { top: 0, bottom: 384 }

  it("opens below when the list fits there", () => {
    const side = keyboardSide({
      triggerRect: { top: 290, bottom: 324 },
      bounds,
      naturalHeight: 40,
    })
    expect(side).toBe("bottom")
  })

  it("opens below with a usable amount of room, even if more is above", () => {
    const side = keyboardSide({
      triggerRect: { top: 200, bottom: 234 },
      bounds,
      naturalHeight: 300,
    })
    expect(side).toBe("bottom")
  })

  it("opens above when below is tight and above has more", () => {
    const side = keyboardSide({
      triggerRect: { top: 250, bottom: 284 },
      bounds,
      naturalHeight: 300,
    })
    expect(side).toBe("top")
  })

  it("stays below when neither side is better", () => {
    const side = keyboardSide({
      triggerRect: { top: 60, bottom: 324 },
      bounds,
      naturalHeight: 300,
    })
    expect(side).toBe("bottom")
  })
})

describe("computePosition with a forced side", () => {
  const input = {
    triggerRect: { top: 100, bottom: 136, left: 0, right: 100, width: 100 },
    listboxHeight: 50,
    bounds: { top: 0, bottom: 800, left: 0, right: 1000 },
  }

  it("opens above although below has the room", () => {
    const placed = computePosition({ ...input, placement: "top" })
    expect(placed.placement).toBe("top")
    expect(placed.top).toBe(100 - 50 - 4)
  })

  it("chooses for itself when no side is given", () => {
    expect(computePosition(input).placement).toBe("bottom")
  })
})

describe("fixedOrigin", () => {
  function panel(style: string, top: number, left: number) {
    const el = document.createElement("div")
    el.setAttribute("style", style)
    document.body.appendChild(el)
    el.getBoundingClientRect = () =>
      ({ top, left, width: 200, height: 100 }) as DOMRect
    return el
  }
  const placed = "position: fixed; transform: translate3d(100px, 213px, 0)"

  it("is zero when the panel sits where it was put", () => {
    expect(fixedOrigin(panel(placed, 213, 100))).toEqual({ top: 0, left: 0 })
  })

  it("reports how far the panel's start has moved", () => {
    expect(fixedOrigin(panel(placed, -87, 100))).toEqual({ top: -300, left: 0 })
  })

  it("treats less than a pixel as rounding", () => {
    expect(fixedOrigin(panel(placed, 213.6, 99.5))).toEqual({
      top: 0,
      left: 0,
    })
  })

  it("leaves an absolute panel alone", () => {
    const el = panel(
      "position: absolute; transform: translate3d(100px, 213px, 0)",
      -87,
      100,
    )
    expect(fixedOrigin(el)).toEqual({ top: 0, left: 0 })
  })

  it("has nothing to report before the panel is placed or rendered", () => {
    expect(fixedOrigin(null)).toEqual({ top: 0, left: 0 })
    expect(fixedOrigin(panel("position: fixed", -300, 0))).toEqual({
      top: 0,
      left: 0,
    })
    const hidden = panel(placed, 0, 0)
    hidden.getBoundingClientRect = () =>
      ({ top: 0, left: 0, width: 0, height: 0 }) as DOMRect
    expect(fixedOrigin(hidden)).toEqual({ top: 0, left: 0 })
  })
})

describe("isClippedOutOfView with a visible area", () => {
  const rect = { top: 400, bottom: 430, left: 10, right: 110 } as DOMRect

  it("counts a field behind the keyboard as out of view", () => {
    define(window, "innerHeight", 714)
    define(window, "innerWidth", 1000)
    expect(isClippedOutOfView(rect)).toBe(false)
    expect(isClippedOutOfView(rect, [], { top: 0, bottom: 384 })).toBe(true)
  })
})

describe("setupScrollListeners and the visual viewport", () => {
  it("repositions on its resize and scroll, until cleaned up", () => {
    const viewport = new EventTarget()
    define(window, "visualViewport", viewport)
    const el = document.createElement("div")
    document.body.appendChild(el)
    let calls = 0
    const cleanup = setupScrollListeners(el, () => calls++)

    viewport.dispatchEvent(new Event("resize"))
    viewport.dispatchEvent(new Event("scroll"))
    expect(calls).toBe(2)

    cleanup()
    viewport.dispatchEvent(new Event("resize"))
    viewport.dispatchEvent(new Event("scroll"))
    expect(calls).toBe(2)
  })
})
