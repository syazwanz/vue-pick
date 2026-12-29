import { mount } from "@vue/test-utils"
import { VPick } from "../../src/vue2"
import { keyboardSuite } from "../helpers/keyboardSuite"

keyboardSuite("VPick (Vue 2)", (props, parent) => {
  // Vue 2 replaces the element it is attached to, so a parent gets a
  // placeholder to give up instead of being replaced itself.
  const wrapper = mount(VPick, {
    propsData: props,
    attachTo: parent
      ? parent.appendChild(document.createElement("div"))
      : document.body,
  })
  return {
    find: (selector) => wrapper.find(selector),
    unmount: () => wrapper.destroy(),
  }
})
