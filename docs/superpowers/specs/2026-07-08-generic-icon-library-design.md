# Generic Icon Library Design

## Goal

Add a built-in icon library that users and the diagram agent can use to create readable technical and non-technical diagrams. The MVP uses only open/generic icon sources and does not bundle official AWS, Azure, or Google Cloud service icons.

## Scope

The MVP includes:

- A first-class `icon-block` canvas shape rendered from a local icon catalog.
- A toolbar **Icons** button that opens a searchable icon library panel.
- A large curated generic catalog covering technical and non-technical diagram needs.
- Agent support for creating icons by semantic `icon_id`.
- Persistence through the existing block API.

The MVP excludes:

- Official AWS, Azure, and Google Cloud service icon packs.
- User-uploaded custom icon packs.
- Icon marketplace/import flows.
- Backend icon search endpoints.

## Icon Sources

Use open/generic sources only:

- Primary source: `lucide-react` for clean, consistent generic symbols.
- Optional expansion source: an Iconify JSON package with a permissive open license, such as Tabler or Material Design Icons, only if the curated Lucide catalog is not broad enough.

Every catalog entry stores source metadata: source collection, license name, and source URL. Brand/vendor cloud icons are not included in this MVP.

## Catalog Shape

Create a frontend catalog module that exports icon metadata and render bindings:

```ts
type IconCategory =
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

type IconCatalogItem = {
  id: string;
  name: string;
  category: IconCategory;
  aliases: string[];
  source: "lucide" | "tabler" | "mdi";
  license: string;
};
```

The initial catalog should be intentionally broad. Technical entries include generic cloud, server, database, storage, API, queue, cache, load balancer, firewall, shield, lock, router, globe, container, package, workflow, pipeline, branch, terminal, code, bug, metrics, alert, dashboard, bot, chip, and brain icons. Non-technical entries include user, users, building, home, school, book, document, checklist, calendar, mail, phone, chat, chart, money, cart, location, map, image, video, and presentation icons.

## Persistence Model

Add a new block content type:

```ts
type IconBlockContent = {
  type: "icon";
  icon_id: string;
  label?: string;
  color?: string;
  background?: string;
};
```

Backend `BlockType` gains `"icon"`. The database already stores block `type` as a string and `content` as JSONB, so no migration is expected.

Frontend `icon-block` shape props mirror the persisted content plus `w` and `h`:

```ts
type IconBlockShapeProps = {
  icon_id: string;
  label?: string;
  color?: string;
  background?: string;
  w: number;
  h: number;
};
```

## Canvas Shape

Add `icon-block-shape.tsx` as a custom tldraw shape.

Behavior:

- Renders the selected SVG icon centered in a resizable box.
- Shows an optional label below or inside the shape depending on size.
- Uses `HTMLContainer` and follows existing tldraw interaction rules.
- Uses `getIndicatorPath(0, 0, w, h)` to keep selection aligned.
- Supports drag, resize, persistence, and deletion through existing side effects.
- Falls back to a generic square/help icon when an unknown `icon_id` is loaded.

## User Interface

Add an **Icons** button to the existing left canvas toolbar.

The picker opens as an overlay panel with:

- Search input.
- Category chips.
- Responsive icon grid.
- Icon name labels or tooltips.
- Empty state for no matches.

Selection behavior:

- Create a backend block with type `icon` and default size, then create the tldraw shape from `blockToShape()`.
- Place the icon at the current viewport center by default.
- If the user has selected a shape, place the icon near the selected shape without overlapping it.

## Agent Integration

The agent gets a compact icon catalog summary in the system prompt. The summary includes `id`, `name`, `category`, and aliases, but not SVG data.

Add a `create_icons` tool with entries like:

```json
{
  "shape_id": "api_gateway",
  "icon_id": "network-api",
  "label": "API Gateway",
  "x": 200,
  "y": 160,
  "w": 96,
  "h": 96,
  "color": "black"
}
```

The frontend action applier creates `icon-block` shapes from these actions. Agent-created icons are persisted by the existing shape persistence system after they appear on the canvas.

The canvas context sent to the agent includes icon summaries with `icon_id`, label text, category, position, size, and color. This lets follow-up prompts edit icon diagrams semantically.

## Search And Matching

Search is client-side for the MVP. Matching checks:

- `id`
- `name`
- `category`
- `aliases`

Search should handle common diagram terms, including `api`, `gateway`, `database`, `db`, `cache`, `queue`, `cdn`, `firewall`, `server`, `container`, `pipeline`, `monitor`, `chart`, `team`, `document`, and `calendar`.

## Error Handling

- Unknown `icon_id`: render a fallback icon and keep the block editable.
- Failed block creation: log the error and do not create a local orphan shape.
- Empty catalog search: show a friendly empty state.
- Agent asks for an unknown icon: sanitize to a generic fallback icon rather than dropping the whole action.

## Verification

Manual verification:

- Toolbar **Icons** button opens the picker.
- Search finds technical and non-technical icons.
- Selecting an icon creates a persisted shape.
- Reloading the canvas restores the icon, size, label, color, and position.
- Agent can create a diagram using icons and arrows.
- Agent follow-up context includes icon identity.

Automated verification:

- Frontend TypeScript check passes.
- Backend Ruff check passes for schema/agent files.

## Future Work

- Optional official cloud provider packs with clear license notes.
- User-imported custom icon packs.
- Icon color presets and style variants.
- Favorites/recent icons.
- Dedicated icon search endpoint if catalog size grows beyond client-side comfort.
