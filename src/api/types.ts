import type { components } from "./schema";

type Schemas = components["schemas"];

export type Me = Schemas["Me"];
export type User = Schemas["User"];
export type Workspace = Schemas["Workspace"];
export type Membership = Schemas["Membership"];
export type Role = Schemas["Role"];
export type Session = Schemas["Session"];
export type Registry = Schemas["Registry"];
export type MemberCreate = Schemas["MemberCreateRequest"];
export type Authenticated = Schemas["Authenticated"];
export type OtpRequired = Schemas["OtpRequired"];

export type Lead = Schemas["Lead"];
export type LeadCreate = Schemas["LeadCreateRequest"];
export type LeadUpdate = Schemas["PatchedLeadUpdateRequest"];
export type LeadEvent = Schemas["LeadEvent"];
export type LeadSummary = Schemas["LeadSummary"];
export type LeadSettings = Schemas["LeadSettings"];
export type Pipeline = Schemas["Pipeline"];
export type Stage = Schemas["Stage"];
export type Reason = Schemas["Reason"];
export type Project = Schemas["Project"];
export type ProjectInput = Schemas["ProjectRequest"];
export type MemberRef = Schemas["MemberRef"];
export type Source = Schemas["SourceEnum"];
export type StageCategory = Schemas["CategoryEnum"];

export type Call = Schemas["Call"];
export type CallOutcome = Schemas["CallOutcomeEnum"];
export type CallDirection = Schemas["CallDirectionEnum"];
export type Appointment = Schemas["Appointment"];
export type AppointmentStatus = Schemas["AppointmentStatusEnum"];
export type AppointmentKind = Schemas["AppointmentKindEnum"];
export type VisitSummary = Schemas["VisitSummary"];

export type AssignmentRule = Schemas["AssignmentRule"];
export type AssignmentRuleInput = Schemas["AssignmentRuleInputRequest"];
export type RuleMember = Schemas["RuleMember"];
export type Strategy = Schemas["StrategyEnum"];
export type Preview = Schemas["Preview"];
export type Availability = Schemas["Availability"];

export type LeadSource = Schemas["LeadSource"];
export type LeadSourceInput = Schemas["LeadSourceInputRequest"];
export type LeadSourceUpdate = Schemas["PatchedLeadSourceInputRequest"];
export type LeadSourceKind = Schemas["LeadSourceKindEnum"];
export type InboundEvent = Schemas["InboundEvent"];
export type InboundEventStatus = Schemas["InboundEventStatusEnum"];
export type TryResult = Schemas["TryResult"];
export type CrmField = Schemas["CrmField"];
export type ImportJob = Schemas["ImportJob"];
export type ImportJobStatus = Schemas["ImportJobStatusEnum"];
export type ImportCheck = Schemas["ImportCheck"];
export type ImportUpdate = Schemas["PatchedImportUpdateRequest"];

export type AppNotification = Schemas["Notification"];
export type NotificationKind = Schemas["NotificationKindEnum"];
export type NotificationSettings = Schemas["NotificationSettings"];
export type NotificationSettingsUpdate = Schemas["NotificationSettingsUpdateRequest"];
export type PushDevice = Schemas["Device"];

export type ReportOverview = Schemas["Overview"];
export type ReportCounts = Schemas["Counts"];
export type ReportActivity = Schemas["Activity"];
export type ReportSpeed = Schemas["Speed"];
export type ReportPeriod = Schemas["Period"];
export type ReportTrend = Schemas["Trend"];
export type ReportTrendPoint = Schemas["TrendPoint"];
export type ReportBreakdown = Schemas["Breakdown"];
export type ReportBreakdownRow = Schemas["BreakdownRow"];
export type TeamPerformance = Schemas["TeamPerformance"];
export type TeamPerformanceRow = Schemas["TeamPerformanceRow"];
export type ReportOptions = Schemas["ReportOptions"];

export type BulkPreview = Schemas["BulkPreview"];
export type BulkJob = Schemas["BulkJob"];
export type BulkAction = Schemas["BulkInputRequest"]["action"];
export type AuditEntry = Schemas["AuditEntry"];

export type Task = Schemas["Task"];
export type TaskSummary = Schemas["TaskSummary"];
export type SavedView = Schemas["SavedView"];
export type LeadFilters = Schemas["LeadFilters"];
