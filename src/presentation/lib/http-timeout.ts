export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
export const HEAVY_REQUEST_TIMEOUT_MS = 45_000;

export class RequestTimeoutError extends Error {
  constructor(message = "Tempo limite excedido. Verifique sua conexão e tente novamente.") {
    super(message);
    this.name = "RequestTimeoutError";
  }
}

/**
 * Fetch wrapper with strict AbortController timeout so requests can never hang indefinitely.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new RequestTimeoutError();
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Promise timeout guard for async client operations.
 */
export async function withTimeout<T>(
  promise: PromiseLike<T>,
  timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS,
  errorMessage = "Tempo limite excedido. Verifique sua conexão e tente novamente.",
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => {
        timer = globalThis.setTimeout(
          () => reject(new RequestTimeoutError(errorMessage)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) globalThis.clearTimeout(timer);
  }
}

