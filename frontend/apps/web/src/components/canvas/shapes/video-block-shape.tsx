"use client";

import { useState } from "react";
import {
  BaseBoxShapeUtil,
  HTMLContainer,
  Rectangle2d,
  T,
} from "tldraw";
import "./registry";

export type VideoBlockShape = {
  id: string;
  type: "video-block";
  props: {
    video_url: string;
    title: string;
    w: number;
    h: number;
  };
};

export class VideoBlockShapeUtil extends BaseBoxShapeUtil<any> {
  static override type = "video-block" as const;

  static override props = {
    video_url: T.string,
    title: T.string,
    w: T.number,
    h: T.number,
  };

  override getDefaultProps(): VideoBlockShape["props"] {
    return { video_url: "", title: "Animation", w: 360, h: 240 };
  }

  override getGeometry(shape: VideoBlockShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;

  override component(shape: VideoBlockShape) {
    return <VideoView shape={shape} />;
  }

  override getIndicatorPath(shape: VideoBlockShape) {
    const { w, h } = shape.props;
    const p = new Path2D();
    p.roundRect(-w / 2, -h / 2, w, h, 8);
    return p;
  }
}

/** Split out so we can use hooks (the util's component must be a render fn). */
function VideoView({ shape }: { shape: VideoBlockShape }) {
  const { video_url, title, w, h } = shape.props;
  const [errored, setErrored] = useState(false);

  return (
    <HTMLContainer
      className="flex flex-col overflow-hidden rounded-xl border-2 border-[#25211b] bg-[#25211b] shadow-[0_4px_0_#7c5cff]"
      style={{ width: w, height: h, pointerEvents: "all" }}
    >
      <div className="flex items-center gap-2 bg-[#7c5cff] px-3 py-1.5 text-xs font-bold text-white">
        <span className="truncate">{title}</span>
      </div>
      <div className="relative flex-1 bg-black">
        {!video_url || errored ? (
          <div className="grid h-full w-full place-items-center gap-1 px-4 text-center text-xs text-white/70">
            {errored ? "Video failed to load" : "Rendering animation…"}
          </div>
        ) : (
          <video
            key={video_url}
            controls
            playsInline
            preload="metadata"
            onError={() => setErrored(true)}
            onLoadedData={() => setErrored(false)}
            className="h-full w-full bg-black object-contain"
          >
            <source src={video_url} />
          </video>
        )}
      </div>
    </HTMLContainer>
  );
}
