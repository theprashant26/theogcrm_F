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
