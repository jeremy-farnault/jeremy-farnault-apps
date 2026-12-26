"use client";

import { Breadcrumb } from "@/components/breadcrumb";
import { ColorPicker } from "@/components/color-picker";
import { NoteActionsMenu } from "@/components/note-actions-menu";
import {
  EditorCharacterCount,
  FormattingToolbar,
  RichTextEditor,
  useNoteEditor,
} from "@/components/rich-text-editor";
import { useNoteAutosave } from "@/hooks/use-note-autosave";
import type { Folder, Note } from "@/lib/types";
import { TextInput } from "@jf/ui";

type Props = {
  note: Note;
  crumbs: { id: string; name: string; href?: string }[];
  allFolders: Folder[];
};

export function NotePageClient({ note, crumbs, allFolders }: Props) {
  const { title, setTitle, setBody, color, setColor } = useNoteAutosave(note, note.parentFolderId);
  const editor = useNoteEditor(note.body, setBody, note.id);

  return (
    // Pinned to the viewport (minus the shell header, and the shell's mobile bottom
    // padding) so the editor owns the only scroll: the toolbar and actions stay put
    // while a long note scrolls underneath them.
    <div className="flex h-[calc(100dvh-7.5rem)] w-full flex-col px-4 pt-6 pb-6 md:h-[calc(100dvh-3.5rem)]">
      <div className="shrink-0">
        <Breadcrumb crumbs={crumbs} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <TextInput
          value={title}
          onChange={setTitle}
          placeholder="Title"
          className="shrink-0 text-base font-semibold"
        />
        <RichTextEditor
          editor={editor}
          containerClassName="min-h-0 flex-1 overflow-y-auto rounded-control bg-(--lift-150) lift-edge"
        />
        <div className="flex shrink-0 flex-col gap-4">
          <FormattingToolbar editor={editor} noteId={note.id ?? ""} />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <ColorPicker value={color} onChange={setColor} />
            <div className="flex items-center gap-2">
              <EditorCharacterCount editor={editor} />
              <NoteActionsMenu note={note} allFolders={allFolders} alwaysVisible />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
