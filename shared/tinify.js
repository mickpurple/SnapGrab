/**
 * Optional TinyPNG / Tinify post-process.
 *
 * When enabled in settings with an API key, uploads the locally encoded blob to
 * https://api.tinify.com/shrink and returns the compressed result.
 */

const TINIFY_SHRINK_URL = "https://api.tinify.com/shrink";

/** @typedef {"TINYPNG_AUTH" | "TINYPNG_MISSING_KEY" | "TINYPNG_ERROR"} TinifyErrorCode */

export class TinifyError extends Error {
  /**
   * @param {string} message
   * @param {{ code?: TinifyErrorCode, status?: number }} [options]
   */
  constructor(message, { code = "TINYPNG_ERROR", status = 0 } = {}) {
    super(message);
    this.name = "TinifyError";
    this.code = code;
    this.status = status;
  }
}

export function isTinifyAuthError(error) {
  return Boolean(error && error.code === "TINYPNG_AUTH");
}

function authHeader(apiKey) {
  // Basic auth: user "api", password = API key
  return `Basic ${btoa(`api:${apiKey}`)}`;
}

async function parseTinifyError(response) {
  try {
    const data = await response.json();
    if (data?.message) return data.message;
    if (data?.error) return String(data.error);
  } catch {
    // ignore
  }
  return `TinyPNG request failed (${response.status})`;
}

function isAuthStatus(status) {
  return status === 401 || status === 403;
}

function authErrorMessage() {
  return "TinyPNG API key is invalid or disabled. Change the key under Download & compression, or turn off TinyPNG compression.";
}

/**
 * Compress a blob with the Tinify API.
 * @param {Blob} blob
 * @param {string} apiKey
 * @returns {Promise<Blob>}
 */
export async function tinifyBlob(blob, apiKey) {
  const key = String(apiKey || "").trim();
  if (!key) {
    throw new TinifyError("TinyPNG API key is missing.", {
      code: "TINYPNG_MISSING_KEY",
    });
  }

  const shrinkResponse = await fetch(TINIFY_SHRINK_URL, {
    method: "POST",
    headers: {
      Authorization: authHeader(key),
    },
    body: blob,
  });

  if (!shrinkResponse.ok) {
    if (isAuthStatus(shrinkResponse.status)) {
      throw new TinifyError(authErrorMessage(), {
        code: "TINYPNG_AUTH",
        status: shrinkResponse.status,
      });
    }
    const detail = await parseTinifyError(shrinkResponse);
    throw new TinifyError(detail, {
      code: "TINYPNG_ERROR",
      status: shrinkResponse.status,
    });
  }

  const location = shrinkResponse.headers.get("Location");
  if (!location) {
    throw new TinifyError("TinyPNG did not return a download URL.");
  }

  const outputResponse = await fetch(location, {
    method: "GET",
    headers: {
      Authorization: authHeader(key),
    },
  });

  if (!outputResponse.ok) {
    if (isAuthStatus(outputResponse.status)) {
      throw new TinifyError(authErrorMessage(), {
        code: "TINYPNG_AUTH",
        status: outputResponse.status,
      });
    }
    throw new TinifyError(await parseTinifyError(outputResponse), {
      code: "TINYPNG_ERROR",
      status: outputResponse.status,
    });
  }

  const outputBlob = await outputResponse.blob();
  // Preserve original mime when Tinify omits or generic-types the body.
  if (!outputBlob.type || outputBlob.type === "application/octet-stream") {
    return new Blob([outputBlob], { type: blob.type || "application/octet-stream" });
  }
  return outputBlob;
}

/**
 * @param {Blob} blob
 * @param {{ tinypngEnabled?: boolean, tinypngApiKey?: string } | null} localSettings
 * @returns {Promise<{ blob: Blob, tinified: boolean }>}
 */
export async function maybeTinify(blob, localSettings = null) {
  if (!localSettings?.tinypngEnabled) {
    return { blob, tinified: false };
  }

  const key = String(localSettings.tinypngApiKey || "").trim();
  if (!key) {
    throw new TinifyError(
      "TinyPNG is enabled but no API key is set. Add a key under Download & compression, or turn TinyPNG off.",
      { code: "TINYPNG_MISSING_KEY" }
    );
  }

  const compressed = await tinifyBlob(blob, key);
  return { blob: compressed, tinified: true };
}
