import { expect, test, type Page } from "@playwright/test";
import { API_KEY_STORAGE_KEY, LLM_API_KEY_HEADER } from "@/lib/constants";
import { API_KEY, API_KEY_KEY, SETTINGS_KEY, sendMessage, stubChat } from "./support/harness";

/**
 * Open the settings dialog, waiting for the form to appear.
 * @param page the page to drive
 */
async function openSettings(page: Page): Promise<void> {
  await page.getByRole("button", { name: /Settings/ }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
}

/**
 * Read only the presence of the browser's provider records.
 * @param page the page whose storage to inspect
 * @returns whether each record exists and whether preferences contain a key
 */
async function savedRecords(page: Page) {
  return page.evaluate(([settingsKey, keyKey, legacyKey]) => {
    const record = window.localStorage.getItem(settingsKey);
    return {
      settings: record !== null,
      embeddedKey: record ? Object.hasOwn(JSON.parse(record), "apiKey") : false,
      rememberedKey: window.localStorage.getItem(keyKey) !== null,
      legacyKey: window.localStorage.getItem(legacyKey) !== null,
    };
  }, [SETTINGS_KEY, API_KEY_KEY, API_KEY_STORAGE_KEY] as const);
}

test("uses a key for requests while keeping it in the current page by default", async ({ page }) => {
  await stubChat(page, [{ type: "token", text: "Fixture reply" }]);
  await page.goto("/");
  await openSettings(page);
  await page.getByLabel("API key", { exact: true }).fill(API_KEY);
  await page.getByLabel("Model", { exact: true }).fill("deepseek-reasoner");

  expect(await savedRecords(page)).toEqual({
    settings: true, embeddedKey: false, rememberedKey: false, legacyKey: false,
  });
  await page.getByRole("button", { name: "Done" }).click();
  const pending = page.waitForRequest(request => new URL(request.url()).pathname === "/api/chat");
  await sendMessage(page, "Fixture question");
  const request = await pending;
  expect(request.headers()[LLM_API_KEY_HEADER] === API_KEY).toBe(true);
  await expect(page.locator(".message.assistant")).toContainText("Fixture reply");

  await page.reload();
  await openSettings(page);
  await expect(page.getByLabel("API key", { exact: true })).toBeEmpty();
  await expect(page.getByLabel("Model", { exact: true })).toHaveValue("deepseek-reasoner");
});

test("restores a remembered key until it is forgotten", async ({ page }) => {
  await page.goto("/");
  await openSettings(page);
  await page.getByLabel("API key", { exact: true }).fill(API_KEY);
  await page.getByLabel("Model", { exact: true }).fill("deepseek-reasoner");
  await page.getByRole("button", { name: "Remember API key" }).click();
  expect(await savedRecords(page)).toEqual({
    settings: true, embeddedKey: false, rememberedKey: true, legacyKey: false,
  });

  await page.reload();
  await openSettings(page);
  await expect(page.getByLabel("API key", { exact: true })).toHaveValue(API_KEY);
  await expect(page.getByRole("status")).toContainText("saved in this browser");
  await page.getByRole("button", { name: "Forget API key" }).click();
  await expect(page.getByLabel("API key", { exact: true })).toBeEmpty();
  expect((await savedRecords(page)).rememberedKey).toBe(false);

  await page.reload();
  await openSettings(page);
  await expect(page.getByLabel("API key", { exact: true })).toBeEmpty();
  await expect(page.getByLabel("Model", { exact: true })).toHaveValue("deepseek-reasoner");
});

test("requires a new Remember choice when a remembered key is edited", async ({ page }) => {
  await page.goto("/");
  await openSettings(page);
  const key = page.getByLabel("API key", { exact: true });
  await key.fill(API_KEY);
  await page.getByRole("button", { name: "Remember API key" }).click();
  await key.fill("synthetic-replacement");

  await expect(page.getByRole("button", { name: "Remember API key" })).toBeEnabled();
  expect((await savedRecords(page)).rememberedKey).toBe(false);
});

test("shows a migration notice and retains the old key for the current page", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(([settingsKey, key]) => {
    window.localStorage.setItem(settingsKey, JSON.stringify({ model: "deepseek-reasoner", apiKey: key }));
  }, [SETTINGS_KEY, API_KEY] as const);

  await page.reload();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("previously saved key");
  await expect(page.getByLabel("API key", { exact: true })).toHaveValue(API_KEY);
  await expect(page.getByLabel("Model", { exact: true })).toHaveValue("deepseek-reasoner");
  expect(await savedRecords(page)).toEqual({
    settings: true, embeddedKey: false, rememberedKey: false, legacyKey: false,
  });

  await page.reload();
  await openSettings(page);
  await expect(page.getByLabel("API key", { exact: true })).toBeEmpty();
  await expect(page.getByLabel("Model", { exact: true })).toHaveValue("deepseek-reasoner");
});

test("leaves storage empty after opening untouched settings and masks the key input", async ({ page }) => {
  await page.goto("/");
  await openSettings(page);
  await expect(page.getByLabel("API key", { exact: true })).toHaveAttribute("type", "password");
  expect(await savedRecords(page)).toEqual({
    settings: false, embeddedKey: false, rememberedKey: false, legacyKey: false,
  });
});
