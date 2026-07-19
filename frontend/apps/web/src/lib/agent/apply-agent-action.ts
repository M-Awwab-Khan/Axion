import {
  createShapeId,
  toRichText,
  type Editor,
  type TLDefaultColorStyle,
  type TLDefaultFillStyle,
  type TLShapeId,
} from "tldraw";

import type { AgentAction, AgentGeoKind } from "@/types/agent";

const ALLOWED_GEO_KINDS: readonly AgentGeoKind[] = [
  "rectangle",
  "ellipse",
  "diamond",
  "triangle",
  "cloud",
  "hexagon",
  "oval",
];

// tldraw's default style palettes — kept in sync with @tldraw/tlschema's
// DefaultColorStyle / DefaultFillStyle enums (there's no public export of
// just the string[] of values, only the StyleProp validator).
const ALLOWED_COLORS: readonly string[] = [
  "black",
  "grey",
  "light-violet",
  "violet",
  "blue",
  "light-blue",
  "yellow",
  "orange",
  "green",
  "light-green",
  "light-red",
  "red",
  "white",
];
const ALLOWED_FILLS: readonly string[] = [
  "none",
  "semi",
  "solid",
  "pattern",
  "fill",
  "lined-fill",
];

function asColor(
  color: string | undefined,
  fallback: TLDefaultColorStyle,
): TLDefaultColorStyle {
  return color && ALLOWED_COLORS.includes(color)
    ? (color as TLDefaultColorStyle)
    : fallback;
}

function asFill(
  fill: string | undefined,
  fallback: TLDefaultFillStyle,
): TLDefaultFillStyle {
  return fill && ALLOWED_FILLS.includes(fill)
    ? (fill as TLDefaultFillStyle)
    : fallback;
}

const X_BOUND = 50000;
const MIN_SIZE = 1;
const MAX_SIZE = 5000;
const MIN_SCALE = 0.1;
const MAX_SCALE = 10;
const MAX_TEXT_LENGTH = 4000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Resolves a placeholder id (invented earlier in this batch) to a real shape
 * id, falling back to treating it as an existing id verbatim. */
function resolveId(idMap: Map<string, TLShapeId>, id: string): TLShapeId {
  return idMap.get(id) ?? (id as TLShapeId);
}

function shapeExists(
  editor: Editor,
  idMap: Map<string, TLShapeId>,
  id: string,
): boolean {
  return editor.getShape(resolveId(idMap, id)) != null;
}

// ── Sanitization ────────────────────────────────────────────────────────────

/**
 * Validate/clamp an action before it's applied. Returns `null` if the action
 * should be dropped entirely (e.g. it references a shape that no longer
 * exists). For batch actions, filters `shape_ids` down to existing shapes
 * rather than dropping the whole action.
 */
export function sanitizeAgentAction(
  editor: Editor,
  action: AgentAction,
  idMap: Map<string, TLShapeId>,
): AgentAction | null {
  switch (action.action) {
    case "create": {
      // x/y are required unless this is a fully-bound arrow (position comes
      // from the binding, not x/y) — mirrors the backend's model_validator.
      const isFullyBoundArrow =
        action.shape_type === "arrow" &&
        Boolean(action.from_shape_id) &&
        Boolean(action.to_shape_id);
      if (!isFullyBoundArrow && (action.x == null || action.y == null))
        return null;

      if (
        action.shape_type === "geo" &&
        action.geo &&
        !ALLOWED_GEO_KINDS.includes(action.geo)
      ) {
        action = { ...action, geo: "rectangle" };
      }
      return {
        ...action,
        x: action.x != null ? clamp(action.x, -X_BOUND, X_BOUND) : action.x,
        y: action.y != null ? clamp(action.y, -X_BOUND, X_BOUND) : action.y,
        w: action.w != null ? clamp(action.w, MIN_SIZE, MAX_SIZE) : action.w,
        h: action.h != null ? clamp(action.h, MIN_SIZE, MAX_SIZE) : action.h,
        text:
          action.text != null
            ? action.text.slice(0, MAX_TEXT_LENGTH)
            : action.text,
      };
    }
    case "update": {
      if (!shapeExists(editor, idMap, action.shape_id)) return null;
      return {
        ...action,
        x: action.x != null ? clamp(action.x, -X_BOUND, X_BOUND) : action.x,
        y: action.y != null ? clamp(action.y, -X_BOUND, X_BOUND) : action.y,
        w: action.w != null ? clamp(action.w, MIN_SIZE, MAX_SIZE) : action.w,
        h: action.h != null ? clamp(action.h, MIN_SIZE, MAX_SIZE) : action.h,
        text:
          action.text != null
            ? action.text.slice(0, MAX_TEXT_LENGTH)
            : action.text,
      };
    }
    case "move": {
      if (!shapeExists(editor, idMap, action.shape_id)) return null;
      return {
        ...action,
        x: clamp(action.x, -X_BOUND, X_BOUND),
        y: clamp(action.y, -X_BOUND, X_BOUND),
      };
    }
    case "delete": {
      if (!shapeExists(editor, idMap, action.shape_id)) return null;
      return action;
    }
    case "message":
      return action.text.trim() ? action : null;
    case "resize": {
      const shape_ids = action.shape_ids.filter((id) =>
        shapeExists(editor, idMap, id),
      );
      if (!shape_ids.length) return null;
      return {
        ...action,
        shape_ids,
        scale: clamp(action.scale, MIN_SCALE, MAX_SCALE),
      };
    }
    case "rotate":
    case "align":
    case "distribute":
    case "stack":
    case "reorder": {
      const shape_ids = action.shape_ids.filter((id) =>
        shapeExists(editor, idMap, id),
      );
      if (!shape_ids.length) return null;
      return { ...action, shape_ids };
    }
    default: {
      const _exhaustive: never = action;
      return _exhaustive;
    }
  }
}

// ── Apply ────────────────────────────────────────────────────────────────────

/** Resolves an arrow binding target: a placeholder from earlier in this batch,
 * or an existing shape id. Returns `null` if neither resolves to a real shape. */
function resolveBindingTarget(
  editor: Editor,
  idMap: Map<string, TLShapeId>,
  id: string | undefined,
): TLShapeId | null {
  if (!id) return null;
  const resolved = resolveId(idMap, id);
  return editor.getShape(resolved) ? resolved : null;
}

function arrowBinding(
  arrowId: TLShapeId,
  targetId: TLShapeId,
  terminal: "start" | "end",
) {
  return {
    type: "arrow" as const,
    fromId: arrowId,
    toId: targetId,
    props: {
      terminal,
      normalizedAnchor: { x: 0.5, y: 0.5 },
      isExact: false,
      isPrecise: false,
      snap: "none" as const,
    },
  };
}

function applyCreate(
  editor: Editor,
  action: Extract<AgentAction, { action: "create" }>,
  idMap: Map<string, TLShapeId>,
): void {
  const realId = createShapeId();
  idMap.set(action.shape_id, realId);

  // The sanitizer guarantees x/y are present except for a fully-bound arrow
  // (see sanitizeAgentAction) — default to 0 for that one case, since a bound
  // arrow's rendered position comes from its bindings, not x/y.
  const x = action.x ?? 0;
  const y = action.y ?? 0;

  switch (action.shape_type) {
    case "geo": {
      editor.createShape({
        id: realId,
        type: "geo",
        x,
        y,
        props: {
          geo: action.geo ?? "rectangle",
          w: action.w ?? 150,
          h: action.h ?? 80,
          fill: asFill(action.fill, "solid"),
          color: asColor(action.color, "black"),
          richText: toRichText(action.text ?? ""),
        },
      });
      return;
    }
    case "text": {
      editor.createShape({
        id: realId,
        type: "text",
        x,
        y,
        props: {
          color: asColor(action.color, "black"),
          w: action.w ?? 200,
          richText: toRichText(action.text ?? ""),
        },
      });
      return;
    }
    case "note": {
      editor.createShape({
        id: realId,
        type: "note",
        x,
        y,
        props: {
          color: asColor(action.color, "yellow"),
          richText: toRichText(action.text ?? ""),
        },
      });
      return;
    }
    case "arrow": {
      // Resolve binding targets FIRST so we can anchor start/end to the
      // targets' actual page-space centers. Without this, a fully-bound
      // arrow (which omits x/y/w/h — see sanitizeAgentAction) would fall
      // back to identical default coordinates for every arrow, and since
      // bindings are visual-only (not persisted — see block-to-shape.ts),
      // every arrow would render stacked on top of the others after a
      // page reload.
      const fromTarget = resolveBindingTarget(
        editor,
        idMap,
        action.from_shape_id,
      );
      const toTarget = resolveBindingTarget(editor, idMap, action.to_shape_id);
      const fromCenter = fromTarget
        ? editor.getShapePageBounds(fromTarget)?.center
        : undefined;
      const toCenter = toTarget
        ? editor.getShapePageBounds(toTarget)?.center
        : undefined;

      const startPoint = fromCenter ?? { x, y };
      const endPoint = toCenter ?? {
        x: x + (action.w ?? 100),
        y: y + (action.h ?? 0),
      };

      editor.createShape({
        id: realId,
        type: "arrow",
        x: startPoint.x,
        y: startPoint.y,
        props: {
          color: asColor(action.color, "black"),
          start: { x: 0, y: 0 },
          end: { x: endPoint.x - startPoint.x, y: endPoint.y - startPoint.y },
          bend: action.bend ?? 0,
        },
      });

      const bindings = [];
      if (fromTarget) bindings.push(arrowBinding(realId, fromTarget, "start"));
      if (toTarget) bindings.push(arrowBinding(realId, toTarget, "end"));
      if (bindings.length) editor.createBindings(bindings);
      return;
    }
    case "icon": {
      editor.createShape({
        id: realId,
        type: "icon-block",
        x,
        y,
        meta: { source: "ai_generated" },
        props: {
          icon_id: action.icon_id ?? "general-box",
          label: action.label ?? action.text ?? "",
          color: action.color ?? "#25211b",
          background: action.background ?? "#ffffff",
          w: action.w ?? 96,
          h: action.h ?? 112,
        },
      } as never);
      return;
    }
  }
}

function applyUpdate(
  editor: Editor,
  action: Extract<AgentAction, { action: "update" }>,
  idMap: Map<string, TLShapeId>,
): void {
  const id = resolveId(idMap, action.shape_id);
  const shape = editor.getShape(id);
  if (!shape) return;

  const props: Record<string, unknown> = {};
  if (action.w != null) props.w = action.w;
  if (action.h != null) props.h = action.h;
  if (action.text != null) props.richText = toRichText(action.text);
  if (action.color != null && ALLOWED_COLORS.includes(action.color))
    props.color = action.color;
  if (shape.type === "arrow" && action.bend != null) props.bend = action.bend;

  editor.updateShape({
    id,
    type: shape.type,
    ...(action.x != null ? { x: action.x } : {}),
    ...(action.y != null ? { y: action.y } : {}),
    ...(Object.keys(props).length ? { props } : {}),
  });
}

function applyMove(
  editor: Editor,
  action: Extract<AgentAction, { action: "move" }>,
  idMap: Map<string, TLShapeId>,
): void {
  const id = resolveId(idMap, action.shape_id);
  const shape = editor.getShape(id);
  if (!shape) return;
  editor.updateShape({ id, type: shape.type, x: action.x, y: action.y });
}

function applyDelete(
  editor: Editor,
  action: Extract<AgentAction, { action: "delete" }>,
  idMap: Map<string, TLShapeId>,
): void {
  editor.deleteShape(resolveId(idMap, action.shape_id));
}

function resolveIds(idMap: Map<string, TLShapeId>, ids: string[]): TLShapeId[] {
  return ids.map((id) => resolveId(idMap, id));
}

/**
 * Translate one agent action into tldraw `Editor` mutations. Batch actions
 * (rotate/resize/align/distribute/stack/reorder) delegate to tldraw's own
 * built-in multi-shape Editor methods rather than hand-rolled geometry math.
 */
export function applyAgentAction(
  editor: Editor,
  action: AgentAction,
  idMap: Map<string, TLShapeId>,
): void {
  switch (action.action) {
    case "create":
      return applyCreate(editor, action, idMap);
    case "update":
      return applyUpdate(editor, action, idMap);
    case "move":
      return applyMove(editor, action, idMap);
    case "delete":
      return applyDelete(editor, action, idMap);
    case "message":
      return; // handled by the caller, not the editor
    case "rotate":
      editor.rotateShapesBy(
        resolveIds(idMap, action.shape_ids),
        action.radians,
      );
      return;
    case "resize": {
      const scale = { x: action.scale, y: action.scale };
      for (const id of resolveIds(idMap, action.shape_ids)) {
        editor.resizeShape(id, scale);
      }
      return;
    }
    case "align":
      editor.alignShapes(resolveIds(idMap, action.shape_ids), action.alignment);
      return;
    case "distribute":
      editor.distributeShapes(
        resolveIds(idMap, action.shape_ids),
        action.direction,
      );
      return;
    case "stack":
      editor.stackShapes(
        resolveIds(idMap, action.shape_ids),
        action.direction,
        action.gap,
      );
      return;
    case "reorder": {
      const ids = resolveIds(idMap, action.shape_ids);
      switch (action.operation) {
        case "to_front":
          editor.bringToFront(ids);
          return;
        case "to_back":
          editor.sendToBack(ids);
          return;
        case "forward":
          editor.bringForward(ids);
          return;
        case "backward":
          editor.sendBackward(ids);
          return;
      }
      return;
    }
    default: {
      const _exhaustive: never = action;
      void _exhaustive;
    }
  }
}
