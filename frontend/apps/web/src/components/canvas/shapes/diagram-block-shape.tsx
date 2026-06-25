"use client";

import {
  BaseBoxShapeUtil,
  HTMLContainer,
  Rectangle2d,
  T,
} from "tldraw";
import "./registry";

export type DiagramBlockShape = {
  id: string;
  type: "diagram-block";
  props: {
    format: "mermaid" | "svg";
    source_code: string;
    w: number;
    h: number;
  };
};

export class DiagramBlockShapeUtil extends BaseBoxShapeUtil<any> {
  static override type = "diagram-block" as const;

  static override props = {
    format: T.literalEnum("mermaid", "svg"),
    source_code: T.string,
    w: T.number,
    h: T.number,
  };

  override getDefaultProps(): DiagramBlockShape["props"] {
    return {
      format: "svg",
      source_code: "",
      w: 360,
      h: 280,
    };
  }

  override getGeometry(shape: DiagramBlockShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;

  override component(shape: DiagramBlockShape) {
    return <DiagramView shape={shape} />;
  }

  override getIndicatorPath(shape: DiagramBlockShape) {
    const { w, h } = shape.props;
    const p = new Path2D();
    p.roundRect(-w / 2, -h / 2, w, h, 8);
    return p;
  }
}

/**
 * Renders the diagram source. SVG path is injected via dangerouslySetInnerHTML
 * (the SVG is LLM-generated, treated as backend-trusted) — sanitize with
 * DOMPurify before injection when wiring the real mermaid pipeline.
 *
 * TODO(backend): when mermaid is wired, call `mermaid.render(id, source_code)`
 * in a useEffect keyed on source_code and inject the returned SVG string.
 */
function DiagramView({ shape }: { shape: DiagramBlockShape }) {
  const { format, source_code, w, h } = shape.props;
  return (
    <HTMLContainer
      className="flex flex-col overflow-hidden rounded-xl border-2 border-[#25211b] bg-white shadow-[0_4px_0_#25211b]"
      style={{ width: w, height: h, pointerEvents: "all" }}
    >
      <div className="flex items-center gap-2 bg-[#b8f7d4] px-3 py-1.5 text-xs font-bold text-[#25211b]">
        {format === "mermaid" ? "Mermaid diagram" : "Diagram"}
      </div>
      <div className="relative flex-1 overflow-auto bg-[#fff7df] p-2">
        {format === "svg" && source_code ? (
          <div
            className="h-full w-full [&_svg]:h-full [&_svg]:w-full"
            dangerouslySetInnerHTML={{ __html: source_code }}
          />
        ) : (
          <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-[#25211b]">
            {source_code || "Awaiting diagram…"}
          </pre>
        )}
      </div>
    </HTMLContainer>
  );
}
