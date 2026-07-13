/**
 * Optional TinyPNG / Tinify post-process.
 *
 * When enabled in settings with an API key, uploads the locally encoded blob to
 * https://api.tinify.com/shrink and returns the compressed result.
 */

const TINIFY_SHRINK_URL = "https://api.tinify.com/shrink";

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

/**
 * Compress a blob with the Tinify API.
 * @param {Blob} blob
 * @param {string} apiKey
 * @returns {Promise<Blob>}
 */
export async function tinifyBlob(blob, apiKey) {
  const key = String(apiKey || "").trim();
  if (!key) {
    throw new Error("TinyPNG API key is missing.");
  }

  const shrinkResponse = await fetch(TINIFY_SHRINK_URL, {
    method: "POST",
    headers: {
      Authorization: authHeader(key),
    },
    body: blob,
  });

  if (!shrinkResponse.ok) {
    throw new Error(await parseTinifyError(shrinkResponse));
  }

  const location = shrinkResponse.headers.get("Location");
  if (!location) {
    throw new Error("TinyPNG did not return a download URL.");
  }

  const outputResponse = await fetch(location, {
    method: "GET",
    headers: {
      Authorization: authHeader(key),
    },
  });

  if (!outputResponse.ok) {
    throw new Error(await parseTinifyError(outputResponse));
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
    throw new Error("TinyPNG is enabled but no API key is set. Add one in Settings.");
  }

  const compressed = await tinifyBlob(blob, key);
  return { blob: compressed, tinified: true };
}
