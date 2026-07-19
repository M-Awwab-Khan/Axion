"use client";

import { useEffect, useRef, useState } from "react";
import { BaseBoxShapeUtil, HTMLContainer, Rectangle2d, T } from "tldraw";
import {
  createWidgetDocumentUrl,
  getWidgetStorage,
  setWidgetStorage,
} from "@/lib/api/widgets";
import "./registry";

export type VisualizerBlockShape = {
  id: string;
  type: "visualizer-block";
  props: {
    widget_id: string;
    category: string;
    title: string;
    validation_status: "passed" | "fallback";
    w: number;
    h: number;
  };
};

export class VisualizerBlockShapeUtil extends BaseBoxShapeUtil<any> {
  static override type = "visualizer-block" as const;
  static override props = {
    widget_id: T.string,
    category: T.string,
    title: T.string,
    validation_status: T.literalEnum("passed", "fallback"),
    w: T.number,
    h: T.number,
  };

  override getDefaultProps(): VisualizerBlockShape["props"] {
    return {
      widget_id: "",
      category: "chart",
      title: "Visualizer",
      validation_status: "fallback",
      w: 680,
      h: 460,
    };
  }

  override getGeometry(shape: VisualizerBlockShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;
  override component(shape: VisualizerBlockShape) {
    return <VisualizerView shape={shape} />;
  }

  override getIndicatorPath(shape: VisualizerBlockShape) {
    const path = new Path2D();
    path.roundRect(0, 0, shape.props.w, shape.props.h, 8);
    return path;
  }
}

function VisualizerView({ shape }: { shape: VisualizerBlockShape }) {
  const { widget_id, category, title, validation_status, w, h } = shape.props;
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let active = true;
    setUrl(null);
    setError(false);
    if (!widget_id || validation_status === "fallback") return;
    void createWidgetDocumentUrl(widget_id)
      .then((result) => active && setUrl(result.url))
      .catch(() => active && setError(true));
    return () => {
      active = false;
    };
  }, [widget_id, validation_status]);

  useEffect(() => {
    if (!url) return;
    const expectedOrigin = new URL(url).origin;
    const token = new URL(url).searchParams.get("token");
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== expectedOrigin ||
        event.source !== iframeRef.current?.contentWindow
      )
        return;
      const data = event.data as {
        type?: string;
        token?: string;
        key?: string;
        value?: string;
        request_id?: string;
      };
      if (!token || data.token !== token || !data.key || !data.request_id)
        return;
      const reply = (payload: Record<string, unknown>) => {
        iframeRef.current?.contentWindow?.postMessage(
          { ...payload, request_id: data.request_id, token },
          expectedOrigin,
        );
      };
      if (data.type === "widget:storage:get") {
        void getWidgetStorage(widget_id, data.key)
          .then((result) =>
            reply({ type: "widget:storage:result", value: result.value }),
          )
          .catch(() => reply({ type: "widget:storage:error" }));
      }
      if (
        data.type === "widget:storage:set" &&
        typeof data.value === "string"
      ) {
        void setWidgetStorage(widget_id, data.key, data.value)
          .then(() =>
            reply({ type: "widget:storage:result", value: data.value }),
          )
          .catch(() => reply({ type: "widget:storage:error" }));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [url, widget_id]);

  return (
    <HTMLContainer
      className="flex flex-col overflow-hidden rounded-xl border-2 border-[#25211b] bg-white shadow-[0_4px_0_#25211b]"
      style={{ width: w, height: h, pointerEvents: "all" }}
    >
      <div className="flex items-center gap-2 bg-[#b8f7d4] px-3 py-1.5 text-xs font-bold text-[#25211b]">
        <span className="capitalize">{category.replace("_", " ")}</span>
        <span className="truncate font-normal">{title}</span>
      </div>
      <div
        className="relative flex-1 bg-white]"
        onPointerDown={(event) => event.stopPropagation()}
      >
        {validation_status === "fallback" || error ? (
          <div className="grid h-full place-items-center p-6 text-center text-sm text-[#7a6b5c]">
            This visual could not be generated. Try rephrasing your request.
          </div>
        ) : !url ? (
          <div className="grid h-full place-items-center text-sm text-[#7a6b5c]">
            Loading visualizer…
          </div>
        ) : (
          <iframe
            title={title}
            src={url}
            ref={iframeRef}
            sandbox="allow-scripts allow-same-origin"
            referrerPolicy="no-referrer"
            onError={() => setError(true)}
            className="h-full w-full border-0"
          />
        )}
      </div>
    </HTMLContainer>
  );
}
