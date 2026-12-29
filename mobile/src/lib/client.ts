import { isApiError } from "@shared/index";

/*
 * The HTTP side of talking to the GreenPath API, with nothing from React
 * Native in it so it can be tested on its own. The app uses the bound copy
 * in ./api.ts; every endpoint the app calls is there.
 */

/**
 * The server said no, or could not be reached. `code` is short and
 * machine-readable ("outside_pilot_area", "unauthorized"); `message` is the
 * server's own English text, for logs, not for the screen.
 */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** A plain object, sent as JSON. */
  body?: unknown;
  signal?: AbortSignal;
};

export type ClientConfig = {
  /** Where the Worker is, without a trailing slash. */
  baseUrl: string;
  /** The signed-in person's access token, or null. */
  getToken?: () => Promise<string | null>;
  fetch?: typeof fetch;
};

/** A function that calls `${baseUrl}${path}` and returns the JSON body. */
export function createClient(config: ClientConfig) {
  const doFetch = config.fetch ?? fetch;
  const baseUrl = config.baseUrl.replace(/\/+$/, "");

  return async function request<T = unknown>(
    path: string,
    { method = "GET", body, signal }: RequestOptions = {},
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json" };
    const token = (await config.getToken?.()) ?? null;
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";

    let response: Response;
    try {
      response = await doFetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiRequestError(0, "network_error", String(error));
    }

    if (response.status === 204) return undefined as T;
    const payload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      if (isApiError(payload)) {
        throw new ApiRequestError(
          response.status,
          payload.error.code,
          payload.error.message,
          payload.error.fields,
        );
      }
      throw new ApiRequestError(
        response.status,
        "unexpected_error",
        `The server returned ${response.status}.`,
      );
    }
    return payload as T;
  };
}
