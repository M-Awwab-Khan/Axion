# Generic Icon Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a built-in open/generic icon library that users can access from the canvas toolbar and the diagram agent can use when creating diagrams.

**Architecture:** Icons are first-class persisted `icon` blocks rendered by a custom `icon-block` tldraw shape. The frontend owns the catalog, search UI, rendering, and agent action application; the backend only validates persisted icon content and exposes an agent tool schema for `create_icons`.

**Tech Stack:** Next.js/React, tldraw custom ShapeUtil, `lucide-react`, FastAPI/Pydantic, existing block REST API, existing SSE diagram agent flow.

## Global Constraints

- MVP uses only open/generic icon sources; do not bundle official AWS, Azure, or Google Cloud service icons.
- Use the existing `lucide-react` dependency as the initial icon source.
- Persist icons through the existing block API as `type: "icon"` with JSONB content.
- Add a toolbar **Icons** button that opens a searchable picker.
- Agent must create icons by semantic `icon_id`; it must not receive SVG payloads in prompt context.
- No database migration is expected because `blocks.type` is a string and `blocks.content` is JSONB.
- Run frontend type-check from `frontend/apps/web` with `npx tsc --noEmit`.
- Run backend Ruff checks from `backend` with `uv run ruff check ...`.

---

## File Structure

- Create `frontend/apps/web/src/lib/icons/icon-catalog.ts`: catalog metadata, category types, lookup/search helpers, agent summary helper.
- Create `frontend/apps/web/src/lib/icons/icon-renderer.tsx`: maps catalog ids to Lucide components and renders fallback icon.
- Create `frontend/apps/web/src/components/canvas/shapes/icon-block-shape.tsx`: custom tldraw shape for persisted icon blocks.
- Create `frontend/apps/web/src/components/canvas/icon-library-panel.tsx`: searchable user icon picker overlay.
- Modify `frontend/apps/web/src/types/blocks.ts`: add `IconBlockContent` and `BlockType = "icon"` support.
- Modify `backend/app/schemas/block.py`: add `IconBlockContent` and `BlockType = "icon"` support.
- Modify `frontend/apps/web/src/components/canvas/shapes/index.ts`: register `IconBlockShapeUtil` and map `icon` to `icon-block`.
- Modify `frontend/apps/web/src/lib/block-to-shape.ts`: map persisted icon content to shape props and back.
- Modify `frontend/apps/web/src/lib/shape-persist.ts`: include `icon-block` in custom shape persistence.
- Modify `frontend/apps/web/src/components/canvas/canvas-toolbar.tsx`: add Icons button, panel state, and icon block creation.
- Modify `frontend/apps/web/src/types/agent.ts`: add icon create action fields and icon summary fields.
- Modify `backend/app/schemas/agent.py`: add icon action model/tool and icon fields to shape summaries.
- Modify `backend/app/agents/diagram/prompts.py`: include compact icon catalog instructions and icon usage guidance.
- Modify `frontend/apps/web/src/lib/agent/apply-agent-action.ts`: create icon shapes for agent actions.
- Modify `frontend/apps/web/src/lib/agent/canvas-context.ts`: serialize icon identity, category, label, and color.

---

## Task 1: Catalog And Rendering Foundation

**Files:**
- Create: `frontend/apps/web/src/lib/icons/icon-catalog.ts`
- Create: `frontend/apps/web/src/lib/icons/icon-renderer.tsx`

**Interfaces:**
- Produces: `IconCategory`, `IconCatalogItem`, `ICON_CATALOG`, `ICON_CATEGORIES`, `getIconById(id)`, `searchIcons(query, category?)`, `getAgentIconCatalogSummary()`, `IconRenderer`.
- Consumes: existing `lucide-react` package.

- [ ] **Step 1: Create catalog metadata**

Create `frontend/apps/web/src/lib/icons/icon-catalog.ts` with this structure and at least 100 entries across the listed categories. Use Lucide icon names only for MVP.

```ts
export type IconCategory =
  | "general"
  | "people"
  | "business"
  | "education"
  | "devices"
  | "network"
  | "security"
  | "data"
  | "cloud"
  | "infrastructure"
  | "containers"
  | "devops"
  | "observability"
  | "ai"
  | "communication"
  | "finance"
  | "files"
  | "media"
  | "maps";

export type IconCatalogItem = {
  id: string;
  name: string;
  category: IconCategory;
  aliases: string[];
  lucide: string;
  source: "lucide";
  license: "ISC";
  sourceUrl: "https://lucide.dev/license";
};

export const ICON_CATEGORIES: { id: IconCategory; label: string }[] = [
  { id: "general", label: "General" },
  { id: "people", label: "People" },
  { id: "business", label: "Business" },
  { id: "education", label: "Education" },
  { id: "devices", label: "Devices" },
  { id: "network", label: "Network" },
  { id: "security", label: "Security" },
  { id: "data", label: "Data" },
  { id: "cloud", label: "Cloud" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "containers", label: "Containers" },
  { id: "devops", label: "DevOps" },
  { id: "observability", label: "Observability" },
  { id: "ai", label: "AI / ML" },
  { id: "communication", label: "Communication" },
  { id: "finance", label: "Finance" },
  { id: "files", label: "Files" },
  { id: "media", label: "Media" },
  { id: "maps", label: "Maps" },
];

export const ICON_CATALOG: IconCatalogItem[] = [
  { id: "general-box", name: "Box", category: "general", aliases: ["node", "component", "module"], lucide: "Box", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
  { id: "network-api", name: "API", category: "network", aliases: ["endpoint", "gateway", "rest", "graphql"], lucide: "Braces", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
  { id: "data-database", name: "Database", category: "data", aliases: ["db", "sql", "postgres", "mysql"], lucide: "Database", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
  { id: "data-cache", name: "Cache", category: "data", aliases: ["redis", "memory", "fast storage"], lucide: "DatabaseZap", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
  { id: "infrastructure-server", name: "Server", category: "infrastructure", aliases: ["host", "machine", "compute"], lucide: "Server", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
  { id: "cloud-generic", name: "Cloud", category: "cloud", aliases: ["cloud provider", "hosted", "saas"], lucide: "Cloud", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
  { id: "containers-container", name: "Container", category: "containers", aliases: ["docker", "pod", "runtime"], lucide: "Container", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
  { id: "devops-pipeline", name: "Pipeline", category: "devops", aliases: ["ci", "cd", "workflow", "automation"], lucide: "Workflow", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
  { id: "observability-dashboard", name: "Dashboard", category: "observability", aliases: ["metrics", "monitoring", "grafana"], lucide: "ChartNoAxesCombined", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
  { id: "people-user", name: "User", category: "people", aliases: ["person", "customer", "actor"], lucide: "User", source: "lucide", license: "ISC", sourceUrl: "https://lucide.dev/license" },
];

export function getIconById(id: string): IconCatalogItem | undefined {
  return ICON_CATALOG.find((icon) => icon.id === id);
}

export function searchIcons(query: string, category?: IconCategory): IconCatalogItem[] {
  const normalized = query.trim().toLowerCase();
  return ICON_CATALOG.filter((icon) => {
    if (category && icon.category !== category) return false;
    if (!normalized) return true;
    const haystack = [icon.id, icon.name, icon.category, ...icon.aliases].join(" ").toLowerCase();
    return haystack.includes(normalized);
  });
}

export function getAgentIconCatalogSummary() {
  return ICON_CATALOG.map(({ id, name, category, aliases }) => ({ id, name, category, aliases }));
}
```

After adding the initial 10 entries, expand `ICON_CATALOG` to at least 100 entries before moving on. Use these required concepts: `api`, `gateway`, `database`, `db`, `cache`, `queue`, `cdn`, `firewall`, `server`, `container`, `pipeline`, `monitor`, `chart`, `team`, `document`, `calendar`, `user`, `building`, `school`, `book`, `mail`, `phone`, `chat`, `money`, `map`, `image`, `video`, `lock`, `shield`, `globe`, `router`, `package`, `terminal`, `code`, `bug`, `bot`, `brain`, `cpu`, `workflow`, `branch`, `folder`, `presentation`, `shopping`, `location`.

- [ ] **Step 2: Create renderer**

Create `frontend/apps/web/src/lib/icons/icon-renderer.tsx`.

```tsx
import * as LucideIcons from "lucide-react";
import type { LucideProps } from "lucide-react";

import { getIconById } from "@/lib/icons/icon-catalog";

type Props = LucideProps & { iconId: string };

export function IconRenderer({ iconId, ...props }: Props) {
  const item = getIconById(iconId);
  const icons = LucideIcons as unknown as Record<string, React.ComponentType<LucideProps>>;
  const Icon = item ? icons[item.lucide] : undefined;
  const Fallback = icons.SquareHelp ?? icons.Square;
  const Component = Icon ?? Fallback;
  return <Component {...props} />;
}
```

- [ ] **Step 3: Verify frontend type-check**

Run: `npx tsc --noEmit` from `frontend/apps/web`.

Expected: PASS. If Lucide icon names do not exist, replace those catalog entries with valid Lucide exports.

---

## Task 2: Persisted Icon Block Type

**Files:**
- Modify: `backend/app/schemas/block.py`
- Modify: `frontend/apps/web/src/types/blocks.ts`
- Modify: `frontend/apps/web/src/lib/block-to-shape.ts`

**Interfaces:**
- Consumes: `IconBlockContent` shape from spec.
- Produces: backend and frontend block schema support for `type: "icon"`.

- [ ] **Step 1: Add backend schema**

In `backend/app/schemas/block.py`, add:

```py
class IconBlockContent(BaseModel):
    type: Literal["icon"]
    icon_id: str
    label: str | None = None
    color: str | None = None
    background: str | None = None
```

Add `IconBlockContent` to `BlockContent` and add `"icon"` to `BlockType`.

- [ ] **Step 2: Add frontend block types**

In `frontend/apps/web/src/types/blocks.ts`, add:

```ts
export interface IconBlockContent extends BaseBlockContent {
  type: "icon";
  icon_id: string;
  label?: string;
  color?: string;
  background?: string;
}
```

Add `IconBlockContent` to `BlockContent` and add `"icon"` to `BlockType`.

- [ ] **Step 3: Map icon content in block conversion**

In `frontend/apps/web/src/lib/block-to-shape.ts`, update `contentToProps()`:

```ts
case "icon":
  return {
    icon_id: content.icon_id,
    label: content.label ?? "",
    color: content.color ?? "#25211b",
    background: content.background ?? "#ffffff",
    w,
    h,
  };
```

Update `shapePropsToContent()`:

```ts
case "icon-block":
  return {
    type: "icon",
    icon_id: (props.icon_id as string) ?? "general-box",
    label: (props.label as string) || undefined,
    color: (props.color as string) || undefined,
    background: (props.background as string) || undefined,
  };
```

Update `blockDisplayName()`:

```ts
case "icon":
  return c.label || c.icon_id;
```

- [ ] **Step 4: Verify backend and frontend**

Run backend: `uv run ruff check app/schemas/block.py` from `backend`.

Run frontend: `npx tsc --noEmit` from `frontend/apps/web`.

Expected: both PASS after later tasks finish registering the shape; if frontend fails because `icon` is not mapped yet, continue to Task 3 and rerun.

---

## Task 3: Icon Custom Shape

**Files:**
- Create: `frontend/apps/web/src/components/canvas/shapes/icon-block-shape.tsx`
- Modify: `frontend/apps/web/src/components/canvas/shapes/index.ts`
- Modify: `frontend/apps/web/src/lib/shape-persist.ts`

**Interfaces:**
- Consumes: `IconRenderer`, icon block props from Task 2.
- Produces: tldraw custom shape type `icon-block`.

- [ ] **Step 1: Create shape util**

Create `frontend/apps/web/src/components/canvas/shapes/icon-block-shape.tsx` using the existing custom shape style patterns.

```tsx
import { HTMLContainer, Rectangle2d, ShapeUtil, resizeBox, type TLBaseShape } from "tldraw";

import { IconRenderer } from "@/lib/icons/icon-renderer";

export type IconBlockShape = TLBaseShape<
  "icon-block",
  {
    icon_id: string;
    label: string;
    color: string;
    background: string;
    w: number;
    h: number;
  }
>;

export class IconBlockShapeUtil extends ShapeUtil<IconBlockShape> {
  static override type = "icon-block" as const;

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

  override canResize() {
    return true;
  }

  override getGeometry(shape: IconBlockShape) {
    return new Rectangle2d({ width: shape.props.w, height: shape.props.h, isFilled: true });
  }

  override component(shape: IconBlockShape) {
    const { icon_id, label, color, background, w, h } = shape.props;
    const iconSize = Math.max(28, Math.min(w, h - (label ? 26 : 0)) * 0.58);
    return (
      <HTMLContainer>
        <div
          className="flex h-full w-full flex-col items-center justify-center rounded-2xl border-2 border-[#25211b] p-2 text-center shadow-[0_3px_0_#25211b]"
          style={{ width: w, height: h, background, color }}
        >
          <IconRenderer iconId={icon_id} size={iconSize} strokeWidth={2.2} />
          {label ? <div className="mt-2 max-w-full truncate text-xs font-semibold">{label}</div> : null}
        </div>
      </HTMLContainer>
    );
  }

  override indicator(shape: IconBlockShape) {
    return <rect width={shape.props.w} height={shape.props.h} />;
  }

  override onResize(shape: IconBlockShape, info: Parameters<typeof resizeBox>[1]) {
    return resizeBox(shape, info);
  }
}
```

If existing shape utils use `getIndicatorPath(0, 0, w, h)` instead of a `rect`, match the existing pattern exactly.

- [ ] **Step 2: Register shape**

In `frontend/apps/web/src/components/canvas/shapes/index.ts`, import and add `IconBlockShapeUtil` to `customShapeUtils`, and add `icon: "icon-block"` to `BLOCK_TYPE_TO_SHAPE_TYPE`.

- [ ] **Step 3: Include shape in persistence**

In `frontend/apps/web/src/lib/shape-persist.ts`, add `"icon-block"` to `CUSTOM_BLOCK_SHAPE_TYPES`.

- [ ] **Step 4: Verify frontend**

Run: `npx tsc --noEmit` from `frontend/apps/web`.

Expected: PASS.

---

## Task 4: Toolbar Icon Picker

**Files:**
- Create: `frontend/apps/web/src/components/canvas/icon-library-panel.tsx`
- Modify: `frontend/apps/web/src/components/canvas/canvas-toolbar.tsx`

**Interfaces:**
- Consumes: `ICON_CATEGORIES`, `searchIcons`, `IconRenderer`, existing `createBlock()` and `blockToShape()`.
- Produces: user-visible **Icons** toolbar button and picker panel.

- [ ] **Step 1: Create picker panel**

Create `frontend/apps/web/src/components/canvas/icon-library-panel.tsx`.

```tsx
"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";

import { IconRenderer } from "@/lib/icons/icon-renderer";
import { ICON_CATEGORIES, searchIcons, type IconCatalogItem, type IconCategory } from "@/lib/icons/icon-catalog";

type Props = {
  onClose: () => void;
  onSelect: (icon: IconCatalogItem) => void;
};

export default function IconLibraryPanel({ onClose, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<IconCategory | undefined>();
  const icons = searchIcons(query, category).slice(0, 240);

  return (
    <div className="absolute left-20 top-1/2 z-50 flex max-h-[78vh] w-[min(720px,calc(100vw-7rem))] -translate-y-1/2 flex-col rounded-3xl border-2 border-[#25211b] bg-[#fff7df] p-4 shadow-[0_6px_0_#25211b]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-[#25211b]">Icon library</h2>
          <p className="text-xs font-medium text-[#62594b]">Open generic icons for diagrams</p>
        </div>
        <button onClick={onClose} className="grid size-9 place-items-center rounded-full bg-white ring-2 ring-[#25211b]" aria-label="Close icon library">
          <X className="size-4" />
        </button>
      </div>
      <label className="mb-3 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 ring-2 ring-[#25211b]">
        <Search className="size-4 text-[#62594b]" />
        <input className="w-full bg-transparent text-sm outline-none" placeholder="Search server, team, chart, API..." value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setCategory(undefined)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ring-2 ring-[#25211b] ${!category ? "bg-[#25211b] text-white" : "bg-white text-[#25211b]"}`}>All</button>
        {ICON_CATEGORIES.map((item) => (
          <button key={item.id} onClick={() => setCategory(item.id)} className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ring-2 ring-[#25211b] ${category === item.id ? "bg-[#25211b] text-white" : "bg-white text-[#25211b]"}`}>{item.label}</button>
        ))}
      </div>
      {icons.length ? (
        <div className="grid flex-1 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
          {icons.map((icon) => (
            <button key={icon.id} onClick={() => onSelect(icon)} className="flex min-h-24 flex-col items-center justify-center rounded-2xl bg-white p-2 text-[#25211b] ring-1 ring-[#25211b]/20 transition hover:-translate-y-0.5 hover:ring-2 hover:ring-[#25211b]" title={icon.name}>
              <IconRenderer iconId={icon.id} className="mb-2 size-7" />
              <span className="line-clamp-2 text-center text-[11px] font-bold leading-tight">{icon.name}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="grid min-h-40 place-items-center rounded-2xl bg-white text-sm font-semibold text-[#62594b]">No icons found</div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Add toolbar button and create handler**

In `canvas-toolbar.tsx`, import `Shapes` from `lucide-react`, import `IconLibraryPanel`, and add state:

```ts
const [iconLibraryOpen, setIconLibraryOpen] = useState(false);
```

Add a handler:

```ts
const handleCreateIcon = async (icon: IconCatalogItem) => {
  setIconLibraryOpen(false);
  if (!editor) return;
  const bounds = editor.getViewportPageBounds();
  await addBlock(editor, canvasId, {
    type: "icon",
    source: "user",
    content: { type: "icon", icon_id: icon.id, label: icon.name, color: "#25211b", background: "#ffffff" },
    position: { x: bounds.center.x - 48, y: bounds.center.y - 56 },
    size: { width: 96, height: 112 },
  });
};
```

If `bounds.center` is unavailable in tldraw’s `Box` type, use `{ x: bounds.x + bounds.w / 2 - 48, y: bounds.y + bounds.h / 2 - 56 }`.

Add the button near the add/upload buttons:

```tsx
<button className={btn} disabled={disabled} onClick={() => setIconLibraryOpen(true)} title="Open icon library" aria-label="Open icon library">
  <Shapes className="size-5" />
</button>
```

Render panel:

```tsx
{iconLibraryOpen && <IconLibraryPanel onClose={() => setIconLibraryOpen(false)} onSelect={handleCreateIcon} />}
```

- [ ] **Step 3: Verify frontend**

Run: `npx tsc --noEmit` from `frontend/apps/web`.

Expected: PASS.

Manual check when app runs: toolbar button opens the panel; selecting `Database` creates an icon block.

---

## Task 5: Agent Icon Actions

**Files:**
- Modify: `backend/app/schemas/agent.py`
- Modify: `backend/app/agents/diagram/prompts.py`
- Modify: `frontend/apps/web/src/types/agent.ts`
- Modify: `frontend/apps/web/src/lib/agent/apply-agent-action.ts`

**Interfaces:**
- Consumes: catalog summary from Task 1.
- Produces: agent `create_icons` tool and frontend handling for `shape_type: "icon"` or dedicated `create_icon` action.

- [ ] **Step 1: Extend backend action schema**

In `backend/app/schemas/agent.py`, add `"icon"` to `AgentShapeType` and add icon fields to `CreateShapeAction`:

```py
icon_id: str | None = None
label: str | None = None
background: str | None = None
```

Update validation so `shape_type == "icon"` requires `icon_id`, `x`, and `y`.

- [ ] **Step 2: Add create_icons tool**

In `AGENT_TOOLS`, add an `_array_tool("create_icons", ...)` entry that expands to create actions. Update `expand_tool_call()` so `create_icons` returns:

```py
{
    "action": "create",
    "shape_type": "icon",
    "shape_id": icon["shape_id"],
    "icon_id": icon["icon_id"],
    "label": icon.get("label"),
    "x": icon["x"],
    "y": icon["y"],
    "w": icon.get("w", 96),
    "h": icon.get("h", 112),
    "color": icon.get("color"),
    "background": icon.get("background"),
}
```

- [ ] **Step 3: Add frontend agent types**

In `frontend/apps/web/src/types/agent.ts`, add `"icon"` to create shape type and add optional `icon_id`, `label`, and `background` fields on create actions.

- [ ] **Step 4: Apply agent icon creates**

In `frontend/apps/web/src/lib/agent/apply-agent-action.ts`, add a `case "icon"` in `applyCreate()`:

```ts
case "icon": {
  editor.createShape({
    id: realId,
    type: "icon-block",
    x,
    y,
    props: {
      icon_id: action.icon_id ?? "general-box",
      label: action.label ?? action.text ?? "",
      color: action.color ?? "#25211b",
      background: action.background ?? "#ffffff",
      w: action.w ?? 96,
      h: action.h ?? 112,
    },
  });
  return;
}
```

- [ ] **Step 5: Update prompt guidance**

In `backend/app/agents/diagram/prompts.py`, add guidance:

```py
"Use create_icons for architecture, process, business, people, and general diagrams when an icon communicates the concept better than a plain box.",
"Use only icon ids from the provided icon_catalog. If no exact icon exists, choose the closest generic icon.",
```

Also include a compact catalog in context. If backend cannot import the frontend catalog, create a small backend mirror list with the same ids used most often by the agent: `network-api`, `data-database`, `data-cache`, `infrastructure-server`, `cloud-generic`, `containers-container`, `devops-pipeline`, `observability-dashboard`, `people-user`, and expand it to the top 50 IDs. Keep the list id/name/category/aliases only.

- [ ] **Step 6: Verify**

Run backend: `uv run ruff check app/schemas/agent.py app/agents/diagram/prompts.py` from `backend`.

Run frontend: `npx tsc --noEmit` from `frontend/apps/web`.

Expected: both PASS.

---

## Task 6: Canvas Context For Icons

**Files:**
- Modify: `backend/app/schemas/agent.py`
- Modify: `frontend/apps/web/src/types/agent.ts`
- Modify: `frontend/apps/web/src/lib/agent/canvas-context.ts`

**Interfaces:**
- Consumes: icon shape props.
- Produces: icon metadata in agent context.

- [ ] **Step 1: Extend shape summaries**

In backend and frontend `AgentShapeSummary`, add:

```ts
icon_id?: string;
label?: string;
category?: string;
```

Use Python equivalents in `backend/app/schemas/agent.py`.

- [ ] **Step 2: Serialize icon props**

In `canvas-context.ts`, import `getIconById` and update `serializeShapesForAgent()`:

```ts
if (shape.type === "icon-block") {
  const iconId = props.icon_id as string | undefined;
  const icon = iconId ? getIconById(iconId) : undefined;
  return {
    id: shape.id,
    type: "icon",
    x: shape.x,
    y: shape.y,
    ...(typeof props.w === "number" ? { w: props.w } : {}),
    ...(typeof props.h === "number" ? { h: props.h } : {}),
    ...(iconId ? { icon_id: iconId } : {}),
    ...(typeof props.label === "string" && props.label ? { label: props.label } : {}),
    ...(icon ? { category: icon.category } : {}),
    ...(typeof props.color === "string" ? { color: props.color } : {}),
  };
}
```

- [ ] **Step 3: Verify**

Run frontend: `npx tsc --noEmit` from `frontend/apps/web`.

Expected: PASS.

---

## Task 7: End-To-End Verification And Docs

**Files:**
- Modify: `docs/canvas.md`
- Modify: `docs/backend.md` if block schema docs mention block types.
- Modify: `CLAUDE.md` only if new non-obvious rule is discovered.

**Interfaces:**
- Consumes: all previous tasks.
- Produces: documented icon block behavior and verified MVP.

- [ ] **Step 1: Update docs**

Add to `docs/canvas.md`:

```md
### Icon Blocks

Built-in generic icons are persisted as `type: "icon"` blocks. Content JSON stores `{ icon_id, label?, color?, background? }`; geometry is stored in the normal block position/size fields. Icons render through the frontend catalog and do not upload assets to Cloudinary.
```

If `docs/backend.md` lists block types, add `icon` with the same JSON shape.

- [ ] **Step 2: Run verification commands**

Run frontend: `npx tsc --noEmit` from `frontend/apps/web`.

Run backend: `uv run ruff check app/schemas/block.py app/schemas/agent.py app/agents/diagram/prompts.py` from `backend`.

Expected: both PASS.

- [ ] **Step 3: Manual verification checklist**

Start the app through the project’s normal dev flow, then verify:

- Toolbar **Icons** button opens the picker.
- Search finds `database`, `api`, `server`, `team`, `calendar`, and `chart`.
- Category chips filter results.
- Selecting an icon creates a shape at the viewport center.
- Dragging/resizing the icon persists after reload.
- The optional label renders and persists.
- Agent can create at least one icon diagram using `create_icons` and arrows.

---

## Plan Self-Review

- Spec coverage: catalog, open-only licensing, toolbar picker, persistence, custom shape, agent creation, context, error handling, and verification are covered.
- Placeholder scan: no `TBD` or unspecified implementation steps remain.
- Type consistency: `icon_id`, `label`, `color`, `background`, `icon-block`, and `type: "icon"` are used consistently across tasks.
