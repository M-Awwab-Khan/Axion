"use client";

import {
  BaseBoxShapeUtil,
  HTMLContainer,
  Rectangle2d,
  T,
  type TLShapeId,
} from "tldraw";
import "./registry";

export type TextBlockShape = {
  id: TLShapeId;
  type: "text-block";
  props: {
    text: string;
    w: number;
    h: number;
  };
};

export class TextBlockShapeUtil extends BaseBoxShapeUtil<any> {
  static override type = "text-block" as const;

  static override props = {
    text: T.string,
    w: T.number,
    h: T.number,
  };

  override getDefaultProps(): TextBlockShape["props"] {
    return { text: "", w: 320, h: 160 };
  }

  override getGeometry(shape: TextBlockShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  override getIndicatorPath(shape: TextBlockShape) {
    const { w, h } = shape.props;
    const p = new Path2D();
    p.roundRect(-w / 2, -h / 2, w, h, 8);
    return p;
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;

  override component(shape: TextBlockShape) {
    return (
      <HTMLContainer
        className="flex h-full w-full flex-col overflow-hidden rounded-xl border-2 border-[#25211b] bg-white shadow-[0_4px_0_#25211b]"
        style={{ pointerEvents: "all" }}
      >
        <textarea
          value={shape.props.text}
          placeholder="Type a note…"
          onChange={(e) => {
            this.editor.updateShape({
              id: shape.id,
              type: "text-block",
              props: { text: e.target.value },
            } as any);
          }}
          // Debounced persistence is wired at the orchestrator level via a
          // side-effect change handler, so no per-keystroke PATCH is needed.
          className="h-full w-full resize-none bg-[#fff7df] p-3 font-[var(--font-nunito)] text-sm font-semibold text-[#25211b] outline-none placeholder:text-[#7a6b5c]"
        />
      </HTMLContainer>
    );
  }
}
