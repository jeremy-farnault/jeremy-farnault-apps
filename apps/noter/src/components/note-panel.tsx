"use client";

import { useNoteAutosave } from "@/hooks/use-note-autosave";
import type { Note } from "@/lib/types";
import { ActionModal, TextInput } from "@jf/ui";
import { ColorPicker } from "./color-picker";
import {
  EditorCharacterCount,
  FormattingToolbar,
  RichTextEditor,
  useNoteEditor,
} from "./rich-text-editor";

type Props = {
  note: Note | null;
  parentFolderId: string | null;
  onClose: () => void;
};

export function NotePanel({ note, parentFolderId, onClose }: Props) {
  const { noteId, title, setTitle, setBody, color, setColor } = useNoteAutosave(
    note,
    parentFolderId
  );
  const editor = useNoteEditor(note?.body ?? null, setBody, note?.id ?? "");

  const content = (
    <div className="flex flex-col gap-4 flex-1 min-h-0">
      <div className="shrink-0 pr-10 sm:pr-0">
        <TextInput
          value={title}
          onChange={setTitle}
          placeholder="Title"
          className="text-base font-semibold"
        />
      </div>
      <RichTextEditor
        editor={editor}
        containerClassName="flex-1 min-h-0 rounded-control overflow-hidden sm:overflow-y-auto sm:min-h-[200px] sm:max-h-[60vh]"
        className="h-full overflow-y-auto sm:h-auto sm:min-h-[200px]"
      />
      <div className="shrink-0 flex flex-col gap-4">
        <FormattingToolbar editor={editor} noteId={noteId ?? ""} />
        <ColorPicker value={color} onChange={setColor} />
        {/* Its own row in the modal's bottom-right corner, clear of the colour swatches. */}
        <div className="flex items-center justify-end gap-2">
          <EditorCharacterCount editor={editor} />
        </div>
      </div>
    </div>
  );

  return (
    <ActionModal isOpen onClose={onClose} size="large" content={content} borderColor={color} />
  );
}
