import { beforeEach, describe, expect, it } from "vitest";
import {
  API_KEY_STORAGE_KEY,
  REMEMBERED_API_KEY_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "@/lib/constants";
import {
  DEFAULT_SETTINGS,
  forgetApiKey,
  loadSettings,
  rememberApiKey,
  saveSettings,
} from "@/lib/settings-storage";

/**
 * Minimal in-memory Storage stand-in, so these tests need no browser.
 * @returns a Storage-compatible object backed by a Map
 */
function memoryStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    get length() {
      return entries.size;
    },
    clear: () => entries.clear(),
    getItem: (key: string) => entries.get(key) ?? null,
    key: (index: number) => [...entries.keys()][index] ?? null,
    removeItem: (key: string) => entries.delete(key),
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  } as Storage;
}

let storage: Storage;

beforeEach(() => {
  storage = memoryStorage();
});

const FIXTURE_KEY = "synthetic-key";
const PREFERENCES = { baseUrl: "https://api.example.com", model: "fixture-model" };

describe("provider preferences", () => {
  it("saves preferences without writing an API key even when given one", () => {
    const preferences = { ...PREFERENCES, apiKey: FIXTURE_KEY };
    saveSettings(storage, preferences);

    expect(JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY) ?? "")).toEqual(PREFERENCES);
    expect(storage.getItem(API_KEY_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(REMEMBERED_API_KEY_STORAGE_KEY)).toBeNull();
    expect(loadSettings(storage)).toEqual({
      settings: PREFERENCES,
      apiKey: "",
      remembered: false,
      legacy: "none",
    });
  });

  it.each(["corrupt", "null", "[]"])("uses defaults for an invalid settings record", (raw) => {
    storage.setItem(SETTINGS_STORAGE_KEY, raw);
    expect(loadSettings(storage).settings).toEqual(DEFAULT_SETTINGS);
  });

  it("reads only known string preferences", () => {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
      baseUrl: PREFERENCES.baseUrl,
      model: 42,
      injected: "ignored",
    }));
    expect(loadSettings(storage).settings).toEqual({ ...DEFAULT_SETTINGS, baseUrl: PREFERENCES.baseUrl });
  });

  it("leaves an empty browser store empty after reading defaults", () => {
    expect(loadSettings(storage).settings).toEqual(DEFAULT_SETTINGS);
    expect(storage.length).toBe(0);
  });
});

describe("API key storage", () => {
  it("restores an explicitly remembered key across preference changes", () => {
    rememberApiKey(storage, FIXTURE_KEY);
    saveSettings(storage, PREFERENCES);

    expect(loadSettings(storage)).toEqual({
      settings: PREFERENCES,
      apiKey: FIXTURE_KEY,
      remembered: true,
      legacy: "none",
    });
  });

  it("forgets every saved key while leaving preferences and other records intact", () => {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ...PREFERENCES, apiKey: FIXTURE_KEY }));
    storage.setItem(API_KEY_STORAGE_KEY, FIXTURE_KEY);
    storage.setItem(REMEMBERED_API_KEY_STORAGE_KEY, FIXTURE_KEY);
    storage.setItem("unrelated-record", "untouched");

    forgetApiKey(storage);
    const loaded = loadSettings(storage);

    expect(loaded.settings).toEqual(PREFERENCES);
    expect(loaded.apiKey).toBe("");
    expect(loaded.remembered).toBe(false);
    expect(storage.getItem(API_KEY_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(REMEMBERED_API_KEY_STORAGE_KEY)).toBeNull();
    expect(storage.getItem("unrelated-record")).toBe("untouched");
  });

  it.each(["separate", "combined"])("moves an old %s key into the current page only", (format) => {
    const settings = format === "combined" ? { ...PREFERENCES, apiKey: FIXTURE_KEY } : PREFERENCES;
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    if (format === "separate") storage.setItem(API_KEY_STORAGE_KEY, FIXTURE_KEY);

    const loaded = loadSettings(storage);

    expect(loaded).toEqual({
      settings: PREFERENCES,
      apiKey: FIXTURE_KEY,
      remembered: false,
      legacy: "migrated",
    });
    expect(JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY) ?? "")).toEqual(PREFERENCES);
    expect(storage.getItem(API_KEY_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(REMEMBERED_API_KEY_STORAGE_KEY)).toBeNull();
    expect(loadSettings(storage).apiKey).toBe("");
  });

  it("prefers the separate old record even if it recorded a cleared key", () => {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ...PREFERENCES, apiKey: FIXTURE_KEY }));
    storage.setItem(API_KEY_STORAGE_KEY, "");

    expect(loadSettings(storage).apiKey).toBe("");
    expect(storage.getItem(API_KEY_STORAGE_KEY)).toBeNull();
    expect(JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY) ?? "")).toEqual(PREFERENCES);
  });

  it("keeps a remembered key when removing stale legacy copies", () => {
    rememberApiKey(storage, FIXTURE_KEY);
    storage.setItem(API_KEY_STORAGE_KEY, "older-example");

    const loaded = loadSettings(storage);

    expect(loaded.apiKey).toBe(FIXTURE_KEY);
    expect(loaded.remembered).toBe(true);
    expect(loaded.legacy).toBe("none");
    expect(storage.getItem(API_KEY_STORAGE_KEY)).toBeNull();
  });

  it("keeps the legacy key usable and reports a failed cleanup", () => {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ...PREFERENCES, apiKey: FIXTURE_KEY }));
    storage.setItem = () => { throw new Error("storage unavailable"); };

    const loaded = loadSettings(storage);

    expect(loaded.apiKey).toBe(FIXTURE_KEY);
    expect(loaded.remembered).toBe(false);
    expect(loaded.legacy).toBe("cleanup-failed");
    expect(storage.getItem(REMEMBERED_API_KEY_STORAGE_KEY)).toBeNull();
  });
});
