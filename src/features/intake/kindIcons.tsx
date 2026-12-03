import { Globe, Megaphone, Webhook } from "lucide-react";
import type { ReactNode } from "react";

import type { LeadSourceKind } from "../../api/types";

export const KIND_ICON: Record<LeadSourceKind, ReactNode> = {
  website: <Globe className="size-5" />,
  webhook: <Webhook className="size-5" />,
  meta: <Megaphone className="size-5" />,
};
