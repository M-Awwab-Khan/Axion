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

const SOURCE = {
  source: "lucide",
  license: "ISC",
  sourceUrl: "https://lucide.dev/license",
} as const;

function icon(
  id: string,
  name: string,
  category: IconCategory,
  lucide: string,
  aliases: string[] = [],
): IconCatalogItem {
  return { id, name, category, lucide, aliases, ...SOURCE };
}

export const ICON_CATALOG: IconCatalogItem[] = [
  icon("general-box", "Box", "general", "Box", ["node", "component", "module"]),
  icon("general-circle", "Circle", "general", "Circle", [
    "state",
    "step",
    "round",
  ]),
  icon("general-diamond", "Diamond", "general", "Diamond", [
    "decision",
    "choice",
    "gateway",
  ]),
  icon("general-triangle", "Triangle", "general", "Triangle", [
    "warning",
    "delta",
  ]),
  icon("general-square", "Square", "general", "Square", ["block", "unit"]),
  icon("general-layers", "Layers", "general", "Layers", [
    "stack",
    "levels",
    "architecture",
  ]),
  icon("general-component", "Component", "general", "Component", [
    "part",
    "module",
    "service",
  ]),
  icon("general-puzzle", "Puzzle", "general", "Puzzle", [
    "plugin",
    "integration",
    "piece",
  ]),
  icon("general-target", "Target", "general", "Target", [
    "goal",
    "objective",
    "focus",
  ]),
  icon("general-flag", "Flag", "general", "Flag", ["milestone", "marker"]),
  icon("people-user", "User", "people", "User", [
    "person",
    "customer",
    "actor",
  ]),
  icon("people-users", "Users", "people", "Users", ["team", "group", "people"]),
  icon("people-team", "Team", "people", "UsersRound", ["department", "squad"]),
  icon("people-user-check", "Approved User", "people", "UserCheck", [
    "verified",
    "approved",
  ]),
  icon("people-user-plus", "New User", "people", "UserPlus", [
    "signup",
    "invite",
  ]),
  icon("people-contact", "Contact", "people", "Contact", ["profile", "card"]),
  icon("business-building", "Building", "business", "Building2", [
    "office",
    "company",
    "organization",
  ]),
  icon("business-briefcase", "Briefcase", "business", "BriefcaseBusiness", [
    "work",
    "job",
  ]),
  icon("business-factory", "Factory", "business", "Factory", [
    "manufacturing",
    "plant",
  ]),
  icon("business-store", "Store", "business", "Store", ["shop", "retail"]),
  icon("business-chart", "Chart", "business", "ChartColumn", [
    "bar chart",
    "analytics",
    "report",
  ]),
  icon("business-presentation", "Presentation", "business", "Presentation", [
    "slides",
    "deck",
    "meeting",
  ]),
  icon("education-school", "School", "education", "School", [
    "education",
    "campus",
  ]),
  icon("education-book", "Book", "education", "BookOpen", [
    "learn",
    "docs",
    "manual",
  ]),
  icon("education-graduation", "Graduation", "education", "GraduationCap", [
    "training",
    "course",
  ]),
  icon("education-library", "Library", "education", "Library", [
    "knowledge",
    "books",
  ]),
  icon("education-clipboard", "Checklist", "education", "ClipboardCheck", [
    "task",
    "assessment",
  ]),
  icon("devices-monitor", "Monitor", "devices", "Monitor", [
    "desktop",
    "screen",
  ]),
  icon("devices-laptop", "Laptop", "devices", "Laptop", ["computer", "client"]),
  icon("devices-phone", "Phone", "devices", "Smartphone", ["mobile", "device"]),
  icon("devices-tablet", "Tablet", "devices", "Tablet", ["ipad", "mobile"]),
  icon("devices-printer", "Printer", "devices", "Printer", [
    "print",
    "hardware",
  ]),
  icon("devices-cpu", "CPU", "devices", "Cpu", [
    "chip",
    "processor",
    "compute",
  ]),
  icon("network-api", "API", "network", "Braces", [
    "endpoint",
    "gateway",
    "rest",
    "graphql",
  ]),
  icon("network-gateway", "Gateway", "network", "Route", [
    "api gateway",
    "entrypoint",
    "ingress",
  ]),
  icon("network-router", "Router", "network", "Router", [
    "routing",
    "network device",
  ]),
  icon("network-globe", "Internet", "network", "Globe", [
    "web",
    "world",
    "public",
  ]),
  icon("network-wifi", "Wi-Fi", "network", "Wifi", ["wireless", "network"]),
  icon("network-webhook", "Webhook", "network", "Webhook", [
    "callback",
    "event",
  ]),
  icon("network-share", "Network", "network", "Network", [
    "graph",
    "connected",
  ]),
  icon("network-cdn", "CDN", "network", "RadioTower", [
    "edge",
    "distribution",
    "cache",
  ]),
  icon("security-lock", "Lock", "security", "Lock", [
    "secure",
    "private",
    "encrypted",
  ]),
  icon("security-unlock", "Unlock", "security", "Unlock", ["open", "access"]),
  icon("security-shield", "Shield", "security", "Shield", [
    "protection",
    "defense",
  ]),
  icon("security-firewall", "Firewall", "security", "BrickWall", [
    "waf",
    "network security",
    "filter",
  ]),
  icon("security-key", "Key", "security", "KeyRound", [
    "secret",
    "credential",
    "auth",
  ]),
  icon("security-fingerprint", "Fingerprint", "security", "Fingerprint", [
    "identity",
    "biometric",
  ]),
  icon("security-scan", "Scan", "security", "ScanSearch", ["audit", "inspect"]),
  icon("data-database", "Database", "data", "Database", [
    "db",
    "sql",
    "postgres",
    "mysql",
  ]),
  icon("data-cache", "Cache", "data", "DatabaseZap", [
    "redis",
    "memory",
    "fast storage",
  ]),
  icon("data-warehouse", "Warehouse", "data", "Warehouse", [
    "data warehouse",
    "storage",
  ]),
  icon("data-table", "Table", "data", "Table", ["spreadsheet", "rows"]),
  icon("data-queue", "Queue", "data", "ListOrdered", [
    "message queue",
    "jobs",
    "buffer",
  ]),
  icon("data-stream", "Stream", "data", "ListRestart", [
    "events",
    "kafka",
    "topic",
  ]),
  icon("data-folder-db", "Data Folder", "data", "FolderOpen", [
    "dataset",
    "files",
  ]),
  icon("data-hard-drive", "Disk", "data", "HardDrive", ["storage", "volume"]),
  icon("cloud-generic", "Cloud", "cloud", "Cloud", [
    "cloud provider",
    "hosted",
    "saas",
  ]),
  icon("cloud-upload", "Cloud Upload", "cloud", "CloudUpload", [
    "backup",
    "sync",
  ]),
  icon("cloud-download", "Cloud Download", "cloud", "CloudDownload", [
    "restore",
    "sync",
  ]),
  icon("cloud-sync", "Cloud Sync", "cloud", "CloudCog", [
    "managed cloud",
    "settings",
  ]),
  icon("cloud-off", "Offline Cloud", "cloud", "CloudOff", [
    "outage",
    "disconnected",
  ]),
  icon("infrastructure-server", "Server", "infrastructure", "Server", [
    "host",
    "machine",
    "compute",
  ]),
  icon(
    "infrastructure-server-rack",
    "Server Rack",
    "infrastructure",
    "ServerCog",
    ["rack", "datacenter"],
  ),
  icon(
    "infrastructure-load-balancer",
    "Load Balancer",
    "infrastructure",
    "Scale",
    ["balancer", "traffic"],
  ),
  icon("infrastructure-cluster", "Cluster", "infrastructure", "Boxes", [
    "nodes",
    "pool",
  ]),
  icon(
    "infrastructure-datacenter",
    "Datacenter",
    "infrastructure",
    "Landmark",
    ["facility", "colo"],
  ),
  icon("infrastructure-package", "Package", "infrastructure", "Package", [
    "artifact",
    "bundle",
  ]),
  icon("containers-container", "Container", "containers", "Container", [
    "docker",
    "pod",
    "runtime",
  ]),
  icon("containers-cube", "Cube", "containers", "Box", [
    "image",
    "container image",
  ]),
  icon("containers-orchestration", "Orchestration", "containers", "Boxes", [
    "kubernetes",
    "cluster",
    "pods",
  ]),
  icon("containers-helm", "Chart", "containers", "ShipWheel", [
    "helm",
    "release",
    "deploy",
  ]),
  icon("containers-registry", "Registry", "containers", "PackageOpen", [
    "image registry",
    "repository",
  ]),
  icon("devops-pipeline", "Pipeline", "devops", "Workflow", [
    "ci",
    "cd",
    "workflow",
    "automation",
  ]),
  icon("devops-git-branch", "Git Branch", "devops", "GitBranch", [
    "branch",
    "version control",
  ]),
  icon("devops-git-merge", "Git Merge", "devops", "GitMerge", [
    "merge",
    "pull request",
  ]),
  icon("devops-terminal", "Terminal", "devops", "Terminal", [
    "shell",
    "cli",
    "command",
  ]),
  icon("devops-code", "Code", "devops", "Code2", ["source", "programming"]),
  icon("devops-bug", "Bug", "devops", "Bug", ["defect", "issue"]),
  icon("devops-test", "Test Tube", "devops", "TestTube2", ["tests", "qa"]),
  icon("devops-rocket", "Deploy", "devops", "Rocket", ["release", "launch"]),
  icon(
    "observability-dashboard",
    "Dashboard",
    "observability",
    "ChartNoAxesCombined",
    ["metrics", "monitoring", "grafana"],
  ),
  icon("observability-activity", "Activity", "observability", "Activity", [
    "heartbeat",
    "health",
  ]),
  icon("observability-alert", "Alert", "observability", "TriangleAlert", [
    "warning",
    "alarm",
    "incident",
  ]),
  icon("observability-bell", "Notification", "observability", "Bell", [
    "notify",
    "alert",
  ]),
  icon("observability-logs", "Logs", "observability", "ScrollText", [
    "logging",
    "events",
  ]),
  icon("observability-search", "Search", "observability", "Search", [
    "inspect",
    "query",
  ]),
  icon("ai-bot", "Bot", "ai", "Bot", ["agent", "assistant", "automation"]),
  icon("ai-brain", "Brain", "ai", "Brain", ["model", "intelligence", "ml"]),
  icon("ai-sparkles", "Sparkles", "ai", "Sparkles", ["generation", "magic"]),
  icon("ai-chip", "AI Chip", "ai", "Cpu", ["accelerator", "gpu", "tpu"]),
  icon("ai-network", "Neural Network", "ai", "Waypoints", [
    "graph",
    "embedding",
  ]),
  icon("communication-mail", "Mail", "communication", "Mail", [
    "email",
    "message",
  ]),
  icon("communication-message", "Message", "communication", "MessageSquare", [
    "chat",
    "comment",
  ]),
  icon("communication-chat", "Chat", "communication", "MessagesSquare", [
    "conversation",
    "support",
  ]),
  icon("communication-phone", "Phone", "communication", "Phone", [
    "call",
    "voice",
  ]),
  icon("communication-send", "Send", "communication", "Send", [
    "deliver",
    "submit",
  ]),
  icon("finance-dollar", "Dollar", "finance", "DollarSign", [
    "money",
    "cost",
    "price",
  ]),
  icon("finance-credit-card", "Credit Card", "finance", "CreditCard", [
    "payment",
    "billing",
  ]),
  icon("finance-wallet", "Wallet", "finance", "Wallet", ["cash", "funds"]),
  icon("finance-receipt", "Receipt", "finance", "Receipt", ["invoice", "bill"]),
  icon("finance-cart", "Cart", "finance", "ShoppingCart", [
    "shopping",
    "checkout",
  ]),
  icon("files-file", "File", "files", "File", ["document", "page"]),
  icon("files-document", "Document", "files", "FileText", [
    "text",
    "doc",
    "report",
  ]),
  icon("files-folder", "Folder", "files", "Folder", [
    "directory",
    "collection",
  ]),
  icon("files-archive", "Archive", "files", "Archive", ["zip", "storage"]),
  icon("files-clipboard", "Clipboard", "files", "ClipboardList", [
    "checklist",
    "tasks",
  ]),
  icon("files-calendar", "Calendar", "files", "Calendar", ["date", "schedule"]),
  icon("media-image", "Image", "media", "Image", ["picture", "photo"]),
  icon("media-video", "Video", "media", "Video", ["movie", "recording"]),
  icon("media-mic", "Microphone", "media", "Mic", ["audio", "voice"]),
  icon("media-camera", "Camera", "media", "Camera", ["photo", "capture"]),
  icon("media-play", "Play", "media", "Play", ["start", "run"]),
  icon("maps-map", "Map", "maps", "Map", ["location", "geography"]),
  icon("maps-pin", "Map Pin", "maps", "MapPin", ["location", "marker"]),
  icon("maps-navigation", "Navigation", "maps", "Navigation", [
    "route",
    "direction",
  ]),
  icon("maps-compass", "Compass", "maps", "Compass", [
    "direction",
    "orientation",
  ]),
  icon("maps-home", "Home", "maps", "House", ["house", "residence"]),
];

export function getIconById(id: string): IconCatalogItem | undefined {
  return ICON_CATALOG.find((icon) => icon.id === id);
}

export function searchIcons(
  query: string,
  category?: IconCategory,
): IconCatalogItem[] {
  const normalized = query.trim().toLowerCase();
  return ICON_CATALOG.filter((icon) => {
    if (category && icon.category !== category) return false;
    if (!normalized) return true;
    const haystack = [
      icon.id,
      icon.name,
      icon.category,
      icon.lucide,
      ...icon.aliases,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function getAgentIconCatalogSummary() {
  return ICON_CATALOG.map(({ id, name, category, aliases }) => ({
    id,
    name,
    category,
    aliases,
  }));
}
