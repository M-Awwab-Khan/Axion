"use client";

import {
  BaseBoxShapeUtil,
  HTMLContainer,
  Rectangle2d,
  T,
} from "tldraw";
import "./registry";

export type ImageBlockShape = {
  id: string;
  type: "image-block";
  props: {
    image_url: string;
    alt: string;
    w: number;
    h: number;
  };
};

export class ImageBlockShapeUtil extends BaseBoxShapeUtil<any> {
  static override type = "image-block" as const;

  static override props = {
    image_url: T.string,
    alt: T.string,
    w: T.number,
    h: T.number,
  };

  override getDefaultProps(): ImageBlockShape["props"] {
    return {
      image_url: "",
      alt: "",
      w: 320,
      h: 240,
    };
  }

  override getGeometry(shape: ImageBlockShape) {
    return new Rectangle2d({
      width: shape.props.w,
      height: shape.props.h,
      isFilled: true,
    });
  }

  override canResize = () => true;
  override hideRotateHandle = () => true;

  override component(shape: ImageBlockShape) {
    const { image_url, alt, w, h } = shape.props;
    return (
      <HTMLContainer
        className="overflow-hidden rounded-xl border-2 border-[#25211b] bg-white shadow-[0_4px_0_#25211b]"
        style={{ width: w, height: h, pointerEvents: "all" }}
      >
        {image_url ? (
          <img
            src={image_url}
            alt={alt}
            className="h-full w-full object-contain"
            draggable={false}
          />
        ) : (
          <div className="grid h-full w-full place-items-center text-xs text-[#7a6b5c]">
            image
          </div>
        )}
      </HTMLContainer>
    );
  }

  override getIndicatorPath(shape: ImageBlockShape) {
    const { w, h } = shape.props;
    const p = new Path2D();
    p.roundRect(-w / 2, -h / 2, w, h, 8);
    return p;
  }
}
