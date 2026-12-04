import type { ApiErrorPayload } from "@orbis/shared";

export const API_BASE = "/api";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = "REQUEST_FAILED") {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

export async function toApiRequestError(
  response: Response,
  fallback = "No pudimos completar la solicitud.",
): Promise<ApiRequestError> {
  try {
    const payload = (await response.json()) as ApiErrorPayload;
    const message = payload.error?.message ?? fallback;
    const code = payload.error?.code ?? "REQUEST_FAILED";

    return new ApiRequestError(message, response.status, code);
  } catch {
    return new ApiRequestError(fallback, response.status);
  }
}
