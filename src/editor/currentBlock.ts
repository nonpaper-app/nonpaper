import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** Marks the paragraph the cursor is in, so composition mode can dim the others. Only a view class: nothing is saved. */
export const CurrentBlock = Extension.create({
  name: "currentBlock",
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        decorations: (state) => {
          const { $from } = state.selection;
          if (!$from.depth) return null;
          return DecorationSet.create(state.doc, [Decoration.node($from.before(1), $from.after(1), { class: "np-current" })]);
        },
      },
    }),
  ],
});
