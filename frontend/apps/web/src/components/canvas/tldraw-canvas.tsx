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
      // Hide the default drawing toolbar, style panel, page menu, minimap —
      // our custom toolbar overlay handles creation + editing instead.
      Toolbar: null,
      StylePanel: null,
      PageMenu: null,
      Minimap: null,
      // Keep the main menu + context menu for zoom/undo/etc.
    }),
    [],
  );

  return (
    <Tldraw
      shapeUtils={[...customShapeUtils]}
      components={components}
      // persistenceKey caches only the viewport locally; block data goes via
      // the mock data layer, not tldraw's built-in local persistence.
      persistenceKey="axion-canvas-viewport"
      onMount={(editor) => {
        onEditorReady(editor);
      }}
    />
  );
}
