export const MAX_STANDARD_REQUEST_BYTES = 65_536;
export const MAX_AUTH_REQUEST_BYTES = 16_384;

export type RequestBodyErrorCode = "PAYLOAD_TOO_LARGE" | "INVALID_CONTENT_LENGTH" | "INVALID_JSON";

export class RequestBodyError extends Error {
  constructor(readonly code: RequestBodyErrorCode) {
    super(code);
    this.name = "RequestBodyError";
  }
}

/** Reads and bounds the raw request bytes before decoding or parsing JSON. */
export async function parseJsonWithLimit<T = unknown>(
  request: Request,
  maxBytes = MAX_STANDARD_REQUEST_BYTES,
): Promise<T> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    if (!/^\d{1,15}$/.test(declaredLength)) throw new RequestBodyError("INVALID_CONTENT_LENGTH");
    const contentLength = Number(declaredLength);
    if (!Number.isSafeInteger(contentLength)) throw new RequestBodyError("INVALID_CONTENT_LENGTH");
    if (contentLength > maxBytes) throw new RequestBodyError("PAYLOAD_TOO_LARGE");
  }

  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          try {
            await reader.cancel();
          } catch {
            // The request may already be cancelled by the runtime.
          }
          throw new RequestBodyError("PAYLOAD_TOO_LARGE");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let rawBody: string;
  try {
    rawBody = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new RequestBodyError("INVALID_JSON");
  }
  try {
    return JSON.parse(rawBody) as T;
  } catch {
    throw new RequestBodyError("INVALID_JSON");
  }
}

export type SafePayloadSchema<T> = {
  safeParse(value: unknown):
    | { success: true; data: T }
    | { success: false; error: { issues: Array<{ path: PropertyKey[]; code: string; message: string }> } };
};

export type PayloadValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 400 | 413 | 422; error: string; details?: Array<{ path: PropertyKey[]; code: string; message: string }> };

/** Bounds and parses a request, then validates it without exposing internal errors. */
export async function validatePayload<T>(
  request: Request,
  schema: SafePayloadSchema<T>,
  maxBytes = MAX_STANDARD_REQUEST_BYTES,
): Promise<PayloadValidationResult<T>> {
  let data: unknown;
  try {
    data = await parseJsonWithLimit(request, maxBytes);
  } catch (error) {
    if (error instanceof RequestBodyError && error.code === "PAYLOAD_TOO_LARGE") {
      return { ok: false, status: 413, error: "Le contenu dépasse la taille autorisée." };
    }
    return { ok: false, status: 400, error: "Le corps de la requête doit être un JSON valide." };
  }

  const result = schema.safeParse(data);
  if (!result.success) {
    return {
      ok: false,
      status: 422,
      error: "Les données de la requête sont invalides.",
      details: result.error.issues.slice(0, 20).map((issue) => ({
        path: issue.path,
        code: issue.code,
        message: issue.message.slice(0, 200),
      })),
    };
  }
  return { ok: true, data: result.data };
}
