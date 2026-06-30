"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { DefaultMainMenu, type Editor, type TLComponents } from "tldraw";

import { customShapeUtils } from "./shapes";

// tldraw is browser-only, so it must never be SSR'd.
const Tldraw = dynamic(
  () => import("tldraw").then((mod) => mod.Tldraw),
  { ssr: false },
);

// Replaces the default NavigationPanel (zoom % + nav controls) with just the
// main menu hamburger button. This places the menu at the bottom-left without
// the zoom-percentage readout cluttering that corner.
function BottomMainMenu() {
  return <DefaultMainMenu />;
}

type Props = {
  /** Fired once with the editor instance once tldraw has mounted. */
  onEditorReady: (editor: Editor) => void;
};

export default function TldrawCanvas({ onEditorReady }: Props) {
  // components override must be memoized (tldraw requirement).
  const components = useMemo<TLComponents>(
    () => ({
      // Remove the top-left menu panel so it doesn't overlap our back/save buttons.
      MenuPanel: null,
      PageMenu: null,
      Minimap: null,
      // Move MainMenu to the bottom-left by swapping it into the NavigationPanel slot.
      NavigationPanel: BottomMainMenu,
      // Clear the bottom-right HelpMenu so our chat-toggle button can live there.
      HelpMenu: null,
      // StylePanel (top-right) and Toolbar (bottom-center) are kept for full drawing support.
    }),
    [],
  );

  return (
    <Tldraw
      licenseKey={process.env.NEXT_PUBLIC_TLDRAW_LICENSE_KEY}
      shapeUtils={[...customShapeUtils]}
      components={components}
      // No persistenceKey — all shapes (custom blocks + native tldraw) are
      // persisted to the backend, so each canvas loads only its own data and
      // new canvases start blank.
      onMount={(editor) => {
        onEditorReady(editor);
      }}
    />
  );
}
