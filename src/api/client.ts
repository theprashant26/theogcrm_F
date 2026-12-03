import createClient from "openapi-fetch";

import { apiUrl, authFetch } from "./auth";
import { ApiError } from "./errors";
import type { paths } from "./schema";

/** Typed client generated from the backend's OpenAPI contract (npm run api:types). */
export const api = createClient<paths>({
  baseUrl: apiUrl(""),
  fetch: authFetch,
  credentials: "include",
  headers: { "X-Requested-With": "ogcrm" },
});

type Result<T> = { data?: T; error?: unknown; response: Response };

/** Returns the `data` of the {data, meta} envelope, or throws an ApiError. */
export async function unwrap<T extends { data: unknown }>(call: Promise<Result<T>>): Promise<T["data"]> {
  const { data, error, response } = await call;
  if (error !== undefined || !response.ok || data === undefined) throw ApiError.from(response.status, error);
  return data.data;
}

/** For calls that return a full page: {data: [...], meta: {next_cursor, prev_cursor}}. */
export async function unwrapPage<T extends { data: unknown; meta: unknown }>(call: Promise<Result<T>>): Promise<T> {
  const { data, error, response } = await call;
  if (error !== undefined || !response.ok || data === undefined) throw ApiError.from(response.status, error);
  return data;
}

/** For calls with no body in the answer (204). */
export async function ensureOk(call: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const { error, response } = await call;
  if (!response.ok) throw ApiError.from(response.status, error);
}
