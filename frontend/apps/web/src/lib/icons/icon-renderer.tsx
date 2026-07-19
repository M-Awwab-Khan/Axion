import * as LucideIcons from "lucide-react";
import type { ComponentType } from "react";
import type { LucideProps } from "lucide-react";

import { getIconById } from "@/lib/icons/icon-catalog";

type Props = LucideProps & { iconId: string };

export function IconRenderer({ iconId, ...props }: Props) {
  const item = getIconById(iconId);
  const icons = LucideIcons as unknown as Record<
    string,
    ComponentType<LucideProps>
  >;
  const Icon = item ? icons[item.lucide] : undefined;
  const Fallback = icons.SquareHelp ?? icons.Square;
  const Component = Icon ?? Fallback;
  return <Component {...props} />;
}
