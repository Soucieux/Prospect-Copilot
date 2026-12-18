/** Browser storage for provider preferences and explicitly remembered keys. */

import {
  API_KEY_STORAGE_KEY,
  DEFAULT_LLM_BASE_URL,
  DEFAULT_LLM_MODEL,
  REMEMBERED_API_KEY_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "@/lib/constants";

/** Non-secret provider preferences. */
export interface Settings {
  baseUrl: string;
  model: string;
}

/** Settings before the user saves provider preferences. */
export const DEFAULT_SETTINGS: Settings = {
  baseUrl: DEFAULT_LLM_BASE_URL,
  model: DEFAULT_LLM_MODEL,
};

/**
 * Read the settings object, including any legacy fields needed for migration.
 * @param storage the browser store
 * @returns the parsed object or an empty record when unavailable or malformed
 */
function readSettingsRecord(storage: Storage): Record<string, unknown> {
  const raw = storage.getItem(SETTINGS_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/**
 * Remove both older credential representations while preserving the other data.
 * @param storage the browser store
 * @param record the saved settings object before any changes
 */
function clearLegacyApiKey(storage: Storage, record: Record<string, unknown>): void {
  if (Object.hasOwn(record, "apiKey")) {
    const { apiKey: _legacyKey, ...preferences } = record;
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(preferences));
  }
  storage.removeItem(API_KEY_STORAGE_KEY);
}

/**
 * Restore preferences and the current key. Automatically saved older keys are
 * offered for use in the current page and removed from persistent storage.
 * @param storage the browser store to read, injectable for tests
 * @returns provider preferences, the active key and any migration status
 */
export function loadSettings(storage: Storage): {
  settings: Settings;
  apiKey: string;
  remembered: boolean;
  legacy: "none" | "migrated" | "cleanup-failed";
} {
  const record = readSettingsRecord(storage);
  const settings = {
    baseUrl: typeof record.baseUrl === "string" ? record.baseUrl : DEFAULT_SETTINGS.baseUrl,
    model: typeof record.model === "string" ? record.model : DEFAULT_SETTINGS.model,
  };
  const rememberedKey = storage.getItem(REMEMBERED_API_KEY_STORAGE_KEY);
  const oldKey = storage.getItem(API_KEY_STORAGE_KEY);
  const combinedKey = typeof record.apiKey === "string" ? record.apiKey : "";
  const apiKey = rememberedKey ?? oldKey ?? combinedKey;
  const remembered = Boolean(rememberedKey);
  let legacy: ReturnType<typeof loadSettings>["legacy"] = "none";
  if (oldKey !== null || Object.hasOwn(record, "apiKey")) {
    try {
      clearLegacyApiKey(storage, record);
      if (!remembered && apiKey) legacy = "migrated";
    } catch {
      legacy = "cleanup-failed";
    }
  }
  return { settings, apiKey, remembered, legacy };
}

/**
 * Save only the model and endpoint. Editing preferences never writes a key.
 * @param storage the browser store to write
 * @param settings the provider preferences
 */
export function saveSettings(storage: Storage, { baseUrl, model }: Settings): void {
  storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ baseUrl, model }));
}

/**
 * Save the current key after the user explicitly chooses Remember.
 * @param storage the browser store to write
 * @param apiKey the active key
 */
export function rememberApiKey(storage: Storage, apiKey: string): void {
  clearLegacyApiKey(storage, readSettingsRecord(storage));
  storage.setItem(REMEMBERED_API_KEY_STORAGE_KEY, apiKey);
}

/**
 * Remove any saved key independently of the provider preferences.
 * @param storage the browser store to update
 */
export function forgetApiKey(storage: Storage): void {
  clearLegacyApiKey(storage, readSettingsRecord(storage));
  storage.removeItem(REMEMBERED_API_KEY_STORAGE_KEY);
}
