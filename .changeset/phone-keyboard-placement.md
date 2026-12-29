---
"vue-pick": patch
---

Fix the list landing in the wrong place on phones while the on-screen keyboard is open. On iOS Safari it could cover the field or sit off screen. While the keyboard is open, the list now stays attached to the field, is capped to the space above the keyboard, and keeps its side while you type. Apart from the fix below, placement without a keyboard is unchanged.

Fix a `fixed` list inside a transformed element, such as a `teleportTo` target with a `transform`, landing away from its trigger. A scaled element is only partly corrected.
