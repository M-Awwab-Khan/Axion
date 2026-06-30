"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { type Editor, type TLComponents } from "tldraw";

import { customShapeUtils } from "./shapes";

// tldraw is browser-only, so it must never be SSR'd.
const Tldraw = dynamic(
  () => import("tldraw").then((mod) => mod.Tldraw),
  { ssr: false },
);

type Props = {
  /** Fired once with the editor instance once tldraw has mounted. */
  onEditorReady: (editor: Editor) => void;
};

/**
 * Thin wrapper around the tldraw engine. Registers our custom content-block
 * shapes, hides tldraw's default drawing UI (this is a content-blocks product,
 * not a drawing tool), and exposes the editor instance upward.
 */
export default function TldrawCanvas({ onEditorReady }: Props) {
  // components override must be memoized (tldraw requirement).
  const components = useMemo<TLComponents>(
    () => ({
      // Hide tldraw's top-left chrome (MainMenu + PageMenu) so it doesn't
      // overlap our back/save overlay buttons.
      MenuPanel: null,
      MainMenu: null,
      PageMenu: null,
      Minimap: null,
      // StylePanel (top-right) and the native Toolbar (bottom) are kept so
      // users have full access to drawing tools and stroke/fill styling.
    }),
    [],
  );

  return (
    <Tldraw
      shapeUtils={[...customShapeUtils]}
      components={components}
      // No persistenceKey — all shapes (custom blocks + native tldraw) are
      // persisted to the backend. Removing this key ensures each canvas loads
      // only its own data and new canvases start blank.
      onMount={(editor) => {
        onEditorReady(editor);
      }}
    />
  );
}
