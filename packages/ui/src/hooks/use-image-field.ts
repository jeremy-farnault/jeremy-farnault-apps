"use client";

import { type ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import { type PresignUpload, uploadImage } from "../lib/upload";

/** A form's one image: none, the saved one, a picked file not uploaded yet, or removed. */
export type ImageFieldState =
  | { status: "none" }
  | { status: "existing"; key: string; url: string }
  | { status: "pending"; file: File; previewUrl: string }
  | { status: "removed" };

/** The image a saved record has, when it has one. */
export type SavedImage = { key: string; url: string } | null | undefined;

/**
 * The image field of a form: what the user picked, its preview, and on submit the key to save.
 * Previews are freed when replaced or unmounted, and the upload is checked
 * (`uploadImage`), so a failed upload throws instead of saving a key that points at nothing.
 */
export function useImageField() {
  const [state, setState] = useState<ImageFieldState>({ status: "none" });
  // Changing it remounts the file input, so picking the same file again still fires.
  const [inputKey, setInputKey] = useState(0);
  const previous = useRef<ImageFieldState>(state);

  useEffect(() => {
    const prev = previous.current;
    if (prev.status === "pending" && prev !== state) URL.revokeObjectURL(prev.previewUrl);
    previous.current = state;
  }, [state]);

  useEffect(
    () => () => {
      const last = previous.current;
      if (last.status === "pending") URL.revokeObjectURL(last.previewUrl);
    },
    []
  );

  /** Starts over from a record's saved image (or none), e.g. when the form opens. */
  const reset = useCallback((saved?: SavedImage) => {
    setState(saved ? { status: "existing", key: saved.key, url: saved.url } : { status: "none" });
    setInputKey((k) => k + 1);
  }, []);

  /** The file input's change handler. */
  const pick = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setState({ status: "pending", file, previewUrl: URL.createObjectURL(file) });
  }, []);

  /** Removes the image: the saved one is deleted on save, a picked one is dropped. */
  const remove = useCallback(() => {
    setState((current) =>
      current.status === "existing" ? { status: "removed" } : { status: "none" }
    );
    setInputKey((k) => k + 1);
  }, []);

  /**
   * On submit: uploads a picked file and returns the key to save, and whether the saved image
   * was removed. Throws an Error with a message for the user when the upload fails.
   * `prepare` turns the picked file into what is uploaded (Unifier shrinks avatars first).
   */
  const resolve = useCallback(
    async (
      presign: PresignUpload,
      prepare?: (file: File) => Promise<Blob>
    ): Promise<{ imageKey: string | null; removeImage: boolean }> => {
      if (state.status === "existing") return { imageKey: state.key, removeImage: false };
      if (state.status === "pending") {
        const body = prepare ? await prepare(state.file) : state.file;
        return { imageKey: await uploadImage(body, presign), removeImage: false };
      }
      return { imageKey: null, removeImage: state.status === "removed" };
    },
    [state]
  );

  const previewUrl =
    state.status === "existing" ? state.url : state.status === "pending" ? state.previewUrl : null;

  return { state, previewUrl, inputKey, reset, pick, remove, resolve };
}
