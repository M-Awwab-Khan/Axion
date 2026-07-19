"use client";

import { BaseBoxShapeUtil, HTMLContainer, Rectangle2d, T } from "tldraw";
import "./registry";

import { IconRenderer } from "@/lib/icons/icon-renderer";

export type IconBlockShape = {
  id: string;
  type: "icon-block";
  props: {
    icon_id: string;
    label: string;
    color: string;
    background: string;
    w: number;
    h: number;
  };
};

export class IconBlockShapeUtil extends BaseBoxShapeUtil<any> {
  static override type = "icon-block" as const;

  static override props = {
    icon_id: T.string,
    label: T.string,
    color: T.string,
    background: T.string,
    w: T.number,
    h: T.number,
  };

  override getDefaultProps(): IconBlockShape["props"] {
    return {
      icon_id: "general-box",
      label: "",
      color: "#25211b",
      background: "#ffffff",
      w: 96,
      h: 112,
    };
  }

  override getGeometry(shape: IconBlockShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;

  override component(shape: IconBlockShape) {
    const { icon_id, label, color, background, w, h } = shape.props;
    const labelSpace = label ? 26 : 0;
    const iconSize = Math.max(28, Math.min(w, h - labelSpace) * 0.58);
    return (
      <HTMLContainer
        className="flex flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-[#25211b] p-2 text-center shadow-[0_3px_0_#25211b]"
        style={{ width: w, height: h, background, color, pointerEvents: "all" }}
      >
        <IconRenderer iconId={icon_id} size={iconSize} strokeWidth={2.2} />
        {label ? (
          <div className="mt-2 max-w-full truncate text-xs font-semibold">
            {label}
          </div>
        ) : null}
      </HTMLContainer>
    );
  }

  override getIndicatorPath(shape: IconBlockShape) {
    const { w, h } = shape.props;
    const p = new Path2D();
    p.roundRect(0, 0, w, h, 8);
    return p;
  }
}
