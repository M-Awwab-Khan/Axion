"use client";

import {
  BaseBoxShapeUtil,
  HTMLContainer,
  Rectangle2d,
  T,
} from "tldraw";
import "./registry";

export type PdfBlockShape = {
  id: string;
  type: "pdf-block";
  props: {
    file_url: string;
    filename: string;
    w: number;
    h: number;
  };
};

export class PdfBlockShapeUtil extends BaseBoxShapeUtil<any> {
  static override type = "pdf-block" as const;

  static override props = {
    file_url: T.string,
    filename: T.string,
    w: T.number,
    h: T.number,
  };

  override getDefaultProps(): PdfBlockShape["props"] {
    return { file_url: "", filename: "document.pdf", w: 420, h: 540 };
  }

  override getGeometry(shape: PdfBlockShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;

  override component(shape: PdfBlockShape) {
    const { file_url, filename, w, h } = shape.props;
    return (
      <HTMLContainer
        className="flex flex-col overflow-hidden rounded-xl border-2 border-[#25211b] bg-white shadow-[0_4px_0_#25211b]"
        style={{ width: w, height: h, pointerEvents: "all" }}
      >
        <div className="flex items-center gap-2 bg-[#ffc4df] px-3 py-1.5 text-xs font-bold text-[#25211b]">
          <span className="truncate">{filename}</span>
        </div>
        <div className="relative flex-1 bg-[#fff7df]">
          {file_url ? (
            <iframe
              src={file_url}
              title={filename}
              className="h-full w-full border-0 bg-white"
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-xs text-[#7a6b5c]">
              PDF
            </div>
          )}
        </div>
      </HTMLContainer>
    );
  }

  override getIndicatorPath(shape: PdfBlockShape) {
    const { w, h } = shape.props;
    const p = new Path2D();
    p.roundRect(-w / 2, -h / 2, w, h, 8);
    return p;
  }
}
