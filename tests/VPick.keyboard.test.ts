import { mount } from "@vue/test-utils"
import VPick from "../src/vue3/VPick.vue"
import { keyboardSuite } from "./helpers/keyboardSuite"

keyboardSuite("VPick", (props, parent) => {
  const wrapper = mount(VPick, {
    props: props as { options: unknown[] },
    attachTo: parent ?? document.body,
    global: { stubs: { Teleport: false } },
  })
  return {
    find: (selector) => wrapper.find(selector),
    unmount: () => wrapper.unmount(),
  }
})
