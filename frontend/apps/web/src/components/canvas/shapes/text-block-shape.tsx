"use client";

import { useState } from "react";
import { Pencil, Eye } from "lucide-react";
import {
  BaseBoxShapeUtil,
  HTMLContainer,
  Rectangle2d,
  T,
  type Editor,
  type TLShapeId,
} from "tldraw";
import "./registry";
import MarkdownContent from "./markdown-content";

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
    return { text: "", w: 320, h: 200 };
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
    p.roundRect(0, 0, w, h, 8);
    return p;
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;

  override component(shape: TextBlockShape) {
    return <TextBlockView shape={shape} editor={this.editor} />;
  }
}

type ViewProps = { shape: TextBlockShape; editor: Editor };

function TextBlockView({ shape, editor }: ViewProps) {
  const { text, w, h } = shape.props;
  // Start in edit mode when the block is empty (freshly created by user).
  const [isEditing, setIsEditing] = useState(!text);

  const updateText = (next: string) =>
    editor.updateShape({
      id: shape.id,
      type: "text-block",
      props: { text: next },
    } as never);

  const stopPropagation = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <HTMLContainer
      className="flex flex-col overflow-hidden rounded-xl border-2 border-[#25211b] bg-white shadow-[0_4px_0_#25211b]"
      style={{ width: w, height: h, pointerEvents: "all" }}
    >
      <BlockHeader
        isEditing={isEditing}
        onToggle={() => setIsEditing((v) => !v)}
      />

      {isEditing ? (
        <textarea
          autoFocus
          value={text}
          placeholder="Write markdown here… (supports **bold**, `code`, $math$, tables)"
          onPointerDown={stopPropagation}
          onChange={(e) => updateText(e.target.value)}
          onBlur={() => {
            if (text.trim()) setIsEditing(false);
          }}
          className="flex-1 resize-none bg-[#fff7df] p-3 font-sans text-sm text-[#25211b] outline-none placeholder:text-[#7a6b5c]"
        />
      ) : (
        <div
          onPointerDown={stopPropagation}
          onDoubleClick={() => setIsEditing(true)}
          className="flex-1 overflow-y-auto p-3"
        >
          {text.trim() ? (
            <MarkdownContent text={text} />
          ) : (
            <span className="text-sm text-[#7a6b5c]">
              Double-click to edit…
            </span>
          )}
        </div>
      )}
    </HTMLContainer>
  );
}

type HeaderProps = { isEditing: boolean; onToggle: () => void };

function BlockHeader({ isEditing, onToggle }: HeaderProps) {
  return (
    <div className="flex items-center justify-between border-b-2 border-[#25211b]/10 bg-[#fff7df] px-3 py-1.5">
      <span className="text-xs font-bold text-[#7a6b5c]">Note</span>
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onToggle}
        className="grid size-6 place-items-center rounded-lg text-[#25211b] transition hover:bg-[#25211b]/10"
        title={isEditing ? "Preview" : "Edit"}
        aria-label={isEditing ? "Switch to preview" : "Switch to edit"}
      >
        {isEditing ? (
          <Eye className="size-3.5" />
        ) : (
          <Pencil className="size-3.5" />
        )}
      </button>
    </div>
  );
}
