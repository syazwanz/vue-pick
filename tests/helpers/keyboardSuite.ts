import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"

// Placement while an on-screen keyboard is open, shared by the Vue 3 and Vue 2
// builds. The test environment has no layout and no visual viewport, so both
// are faked here: the screen, the trigger's rect, the list's own height, and
// where a `position: fixed` panel starts.

export interface Mounted {
  find(selector: string): {
    trigger(event: string): unknown
    setValue(value: string): unknown
  }
  unmount(): void
}

export type MountPick = (
  props: Record<string, unknown>,
  parent?: HTMLElement,
) => Mounted

const options = [
  { label: "Todo", value: "todo" },
  { label: "Doing", value: "doing" },
  { label: "Done", value: "done" },
  { label: "Blocked", value: "blocked" },
]

function box(top: number, height: number, left = 100, width = 200): DOMRect {
  return {
    top,
    bottom: top + height,
    left,
    right: left + width,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect
}

class FakeViewport extends EventTarget {
  height = 714
  scale = 1
  pageTop = 0
  offsetTop = 0
  added = 0
  removed = 0
  addEventListener(...args: Parameters<EventTarget["addEventListener"]>) {
    this.added++
    super.addEventListener(...args)
  }
  removeEventListener(...args: Parameters<EventTarget["removeEventListener"]>) {
    this.removed++
    super.removeEventListener(...args)
  }
}

const PAGE_HEIGHT = 714

let viewport: FakeViewport
let triggerRect: DOMRect
let containerRect: DOMRect | null
let naturalHeight: number
// Where a fixed panel sits when its transform is zero.
let origin: { top: number; left: number }
// The list's scroll position. As in a browser, a layout pulls it back to the
// furthest the list can scroll at its height at that moment.
const CONTENT_HEIGHT = 3600
let listScrollTop: number

function listHeight(el: HTMLElement) {
  const cap = parseFloat(el.style.maxHeight)
  return Number.isNaN(cap) ? naturalHeight : Math.min(naturalHeight, cap)
}

const saved = {
  rect: Element.prototype.getBoundingClientRect,
  offsetHeight: Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "offsetHeight",
  ),
  offsetWidth: Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "offsetWidth",
  ),
  scrollTop: Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop"),
}

function translate(el: HTMLElement | null) {
  const match = el?.style.transform.match(
    /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/,
  )
  return match ? { x: Number(match[1]), y: Number(match[2]) } : { x: 0, y: 0 }
}

function define(target: object, name: string, value: unknown) {
  Object.defineProperty(target, name, { value, configurable: true })
}

function setScreen(scrollY: number, innerHeight: number) {
  define(window, "scrollY", scrollY)
  define(window, "innerHeight", innerHeight)
}

// An iPhone with the keyboard open, in real numbers: the page slid up
// by 300px and 384px of it are left above the keyboard.
function openKeyboard() {
  viewport.height = 384
  viewport.pageTop = 300
  viewport.offsetTop = 300
  setScreen(300, 414)
  origin = { top: -300, left: 0 }
}

function closeKeyboard() {
  viewport.height = PAGE_HEIGHT
  viewport.pageTop = 0
  viewport.offsetTop = 0
  setScreen(0, PAGE_HEIGHT)
  origin = { top: 0, left: 0 }
}

const positioner = () =>
  document.body.querySelector<HTMLElement>(".vpick-positioner")
const listbox = () => document.body.querySelector<HTMLElement>(".vpick-listbox")

async function settle() {
  for (let i = 0; i < 4; i++) await Promise.resolve()
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  for (let i = 0; i < 4; i++) await Promise.resolve()
}

beforeEach(() => {
  viewport = new FakeViewport()
  triggerRect = box(175, 34)
  containerRect = null
  naturalHeight = 300
  origin = { top: 0, left: 0 }
  listScrollTop = 0
  define(window, "visualViewport", viewport)
  define(document.documentElement, "clientHeight", PAGE_HEIGHT)
  define(document.documentElement, "clientWidth", 1000)
  setScreen(0, PAGE_HEIGHT)

  Element.prototype.getBoundingClientRect = function (this: Element) {
    const el = this as HTMLElement
    if (el.classList.contains("vpick-positioner")) {
      const at = translate(el)
      return box(origin.top + at.y, 100, origin.left + at.x, 200)
    }
    if (containerRect && el.dataset.container !== undefined) {
      return containerRect
    }
    return triggerRect
  }
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get() {
      const el = this as HTMLElement
      if (!el.classList.contains("vpick-listbox")) return 0
      const height = listHeight(el)
      listScrollTop = Math.min(listScrollTop, CONTENT_HEIGHT - height)
      return height
    },
  })
  Object.defineProperty(Element.prototype, "scrollTop", {
    configurable: true,
    get() {
      const el = this as HTMLElement
      return el.classList.contains("vpick-listbox") ? listScrollTop : 0
    },
    set(value: number) {
      const el = this as HTMLElement
      if (!el.classList.contains("vpick-listbox")) return
      listScrollTop = Math.min(value, CONTENT_HEIGHT - listHeight(el))
    },
  })
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get() {
      return (this as HTMLElement).classList.contains("vpick-listbox") ? 200 : 0
    },
  })
})

afterEach(() => {
  Element.prototype.getBoundingClientRect = saved.rect
  if (saved.offsetHeight) {
    Object.defineProperty(
      HTMLElement.prototype,
      "offsetHeight",
      saved.offsetHeight,
    )
  }
  if (saved.offsetWidth) {
    Object.defineProperty(
      HTMLElement.prototype,
      "offsetWidth",
      saved.offsetWidth,
    )
  }
  if (saved.scrollTop) {
    Object.defineProperty(Element.prototype, "scrollTop", saved.scrollTop)
  }
  define(window, "visualViewport", undefined)
  document.body.innerHTML = ""
  vi.restoreAllMocks()
})

export function keyboardSuite(name: string, mountPick: MountPick) {
  async function openPick(
    props: Record<string, unknown> = {},
    parent?: HTMLElement,
  ) {
    const wrapper = mountPick(
      { options, strategy: "fixed", animate: false, ...props },
      parent,
    )
    await wrapper
      .find(props.searchable ? "input" : '[role="combobox"]')
      .trigger(props.searchable ? "focus" : "click")
    await settle()
    return wrapper
  }

  describe(`${name}: unchanged without a keyboard`, () => {
    it("places and sizes the list as before with a full-height viewport", async () => {
      const wrapper = await openPick()
      expect(translate(positioner())).toEqual({ x: 100, y: 209 + 4 })
      expect(listbox()!.style.maxHeight).toBe("")
      wrapper.unmount()
    })

    it("places and sizes the list as before with no visual viewport", async () => {
      define(window, "visualViewport", undefined)
      const wrapper = await openPick()
      expect(translate(positioner())).toEqual({ x: 100, y: 209 + 4 })
      expect(listbox()!.style.maxHeight).toBe("")
      wrapper.unmount()
    })

    it("does not take pinch zoom for a keyboard", async () => {
      viewport.height = PAGE_HEIGHT / 2
      viewport.scale = 2
      viewport.pageTop = 120
      viewport.offsetTop = 120
      // Low enough that the list only fits above: as before, it flips, and
      // nothing caps it.
      triggerRect = box(600, 34)
      const wrapper = await openPick()
      expect(positioner()!.dataset.placement).toBe("top")
      expect(translate(positioner()).y).toBe(600 - 300 - 4)
      expect(listbox()!.style.maxHeight).toBe("")
      wrapper.unmount()
    })
  })

  describe(`${name}: on-screen keyboard open`, () => {
    it("puts a fixed list under its field after the page has slid", async () => {
      openKeyboard()
      const wrapper = await openPick()
      // 4px under the field, plus the 300px the panel's start has moved by.
      expect(translate(positioner())).toEqual({ x: 100, y: 209 + 4 + 300 })
      expect(positioner()!.dataset.placement).toBe("bottom")
      wrapper.unmount()
    })

    it("caps the list to the room left above the keyboard", async () => {
      openKeyboard()
      const wrapper = await openPick()
      // 384 visible, field ends at 209, less the 4px gap and 8px margin.
      expect(listbox()!.style.maxHeight).toBe(`${384 - 209 - 4 - 8}px`)
      wrapper.unmount()
    })

    it("leaves a list that fits at its own height", async () => {
      openKeyboard()
      naturalHeight = 120
      const wrapper = await openPick()
      expect(listbox()!.style.maxHeight).toBe("")
      wrapper.unmount()
    })

    it("opens above when there is little room below", async () => {
      openKeyboard()
      triggerRect = box(250, 34)
      const wrapper = await openPick()
      const above = 250 - 4 - 8
      expect(positioner()!.dataset.placement).toBe("top")
      expect(listbox()!.style.maxHeight).toBe(`${above}px`)
      expect(translate(positioner()).y).toBe(250 - above - 4 + 300)
      wrapper.unmount()
    })

    it("keeps its side while typing shortens the list", async () => {
      openKeyboard()
      triggerRect = box(250, 34)
      const wrapper = await openPick({ searchable: true })
      expect(positioner()!.dataset.placement).toBe("top")

      // One result left: short enough to fit below, which is where it would
      // have jumped to.
      naturalHeight = 60
      await wrapper.find("input").setValue("Block")
      await settle()
      expect(positioner()!.dataset.placement).toBe("top")
      expect(listbox()!.style.maxHeight).toBe("")
      expect(translate(positioner()).y).toBe(250 - 60 - 6 + 300)
      wrapper.unmount()
    })

    it("keeps the list's scroll position when it is measured again", async () => {
      openKeyboard()
      const wrapper = await openPick({ multiple: true, searchable: true })
      // A searchable field keeps a 6px gap.
      const cap = 384 - 209 - 6 - 8
      expect(listbox()!.style.maxHeight).toBe(`${cap}px`)

      // Scrolled to the very end, then a change that has the list measured
      // again. Measuring it uncapped must not pull the scroll back.
      listbox()!.scrollTop = CONTENT_HEIGHT - cap
      await wrapper.find("input").setValue("Do")
      await settle()
      expect(listbox()!.style.maxHeight).toBe(`${cap}px`)
      expect(listbox()!.scrollTop).toBe(CONTENT_HEIGHT - cap)
      wrapper.unmount()
    })

    it("chooses the side again once the field moves", async () => {
      openKeyboard()
      triggerRect = box(250, 34)
      const wrapper = await openPick()
      expect(positioner()!.dataset.placement).toBe("top")

      triggerRect = box(40, 34)
      viewport.dispatchEvent(new Event("scroll"))
      await settle()
      expect(positioner()!.dataset.placement).toBe("bottom")
      wrapper.unmount()
    })

    it("moves and caps the list when the keyboard opens after the list", async () => {
      const wrapper = await openPick()
      expect(listbox()!.style.maxHeight).toBe("")

      openKeyboard()
      viewport.dispatchEvent(new Event("resize"))
      await settle()
      expect(listbox()!.style.maxHeight).toBe(`${384 - 209 - 4 - 8}px`)
      expect(translate(positioner()).y).toBe(209 + 4 + 300)
      wrapper.unmount()
    })

    it("removes the cap when the keyboard closes", async () => {
      openKeyboard()
      const wrapper = await openPick()
      expect(listbox()!.style.maxHeight).not.toBe("")

      closeKeyboard()
      viewport.dispatchEvent(new Event("resize"))
      await settle()
      expect(listbox()!.style.maxHeight).toBe("")
      expect(translate(positioner())).toEqual({ x: 100, y: 209 + 4 })
      wrapper.unmount()
    })

    it("fits a list in a scroll container to the part still on show", async () => {
      openKeyboard()
      const container = document.createElement("div")
      container.dataset.container = ""
      container.style.overflow = "auto"
      container.style.position = "relative"
      document.body.appendChild(container)
      // Runs well past the keyboard, so only 100 to 384 is usable.
      containerRect = box(100, 500, 0, 1000)

      const wrapper = await openPick({ strategy: "absolute" }, container)
      expect(listbox()!.style.maxHeight).toBe(`${384 - 209 - 4 - 8}px`)
      // Container coordinates, which the slide does not touch.
      expect(translate(positioner()).y).toBe(209 + 4 - 100)
      wrapper.unmount()
    })
  })

  describe(`${name}: fixed panel that does not start at the corner`, () => {
    it("corrects for a transformed container, keyboard or not", async () => {
      origin = { top: 20, left: 50 }
      const wrapper = await openPick()
      expect(translate(positioner())).toEqual({ x: 100 - 50, y: 213 - 20 })
      wrapper.unmount()
    })

    it("ignores a difference under a pixel", async () => {
      origin = { top: 0.4, left: -0.4 }
      const wrapper = await openPick()
      expect(translate(positioner())).toEqual({ x: 100, y: 213 })
      wrapper.unmount()
    })

    it("holds the correction through scroll updates", async () => {
      openKeyboard()
      const wrapper = await openPick()
      window.dispatchEvent(new Event("scroll"))
      await settle()
      expect(translate(positioner()).y).toBe(209 + 4 + 300)
      wrapper.unmount()
    })
  })

  describe(`${name}: visual viewport listeners`, () => {
    it("listens while open and stops on close", async () => {
      const wrapper = await openPick()
      expect(viewport.added).toBe(2)
      expect(viewport.removed).toBe(0)

      await wrapper.find('[role="combobox"]').trigger("click")
      await settle()
      expect(viewport.removed).toBe(2)
      wrapper.unmount()
    })

    it("stops on unmount", async () => {
      const wrapper = await openPick()
      wrapper.unmount()
      expect(viewport.removed).toBe(2)
    })
  })
}
