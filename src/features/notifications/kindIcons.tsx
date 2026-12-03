import {
  AlarmClock,
  ArrowRightLeft,
  Bell,
  CalendarClock,
  FileCheck2,
  Hand,
  Hourglass,
  Inbox,
  PlugZap,
  Repeat,
  ShieldAlert,
  TimerOff,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import type { NotificationKind } from "../../api/types";

export const KIND_ICON: Record<NotificationKind, LucideIcon> = {
  lead_assigned: UserPlus,
  lead_claimable: Hand,
  re_enquiry: Repeat,
  follow_up_due: AlarmClock,
  follow_up_overdue: AlarmClock,
  visit_booked: CalendarClock,
  visit_reminder: CalendarClock,
  lead_moved: ArrowRightLeft,
  qualified_by_delay: Hourglass,
  sla_breached: TimerOff,
  leads_waiting: Inbox,
  import_finished: FileCheck2,
  source_failing: PlugZap,
  unusual_activity: ShieldAlert,
  test: Bell,
};
