type ErrorEnvelope = {
  error?: { code?: string; message?: string; fields?: Record<string, string[]>; request_id?: string | null };
};

/** An API failure, shaped like the backend's {"error": {...}} envelope. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string[]>;
  readonly requestId: string | null;

  constructor(status: number, code: string, message: string, fields: Record<string, string[]> = {}, requestId: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.requestId = requestId;
  }

  static from(status: number, body: unknown): ApiError {
    const error = (body as ErrorEnvelope | undefined)?.error;
    if (error && typeof error.code === "string") {
      return new ApiError(status, error.code, error.message ?? "Something went wrong.", error.fields ?? {}, error.request_id ?? null);
    }
    if (status === 0) return new ApiError(0, "network_error", "Can't reach the server. Check your connection.");
    if (status >= 500) return new ApiError(status, "server_error", "Something went wrong on our side. Try again.");
    return new ApiError(status, "unexpected", "The server sent an unexpected response.");
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Try again.";
}
