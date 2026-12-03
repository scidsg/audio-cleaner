import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { fixture } from "../fixtures";
test("accessible entry and keyboard controls", async ({ browser }) => {
  const context = await browser.newContext({ bypassCSP: true });
  const page = await context.newPage();
  await page.goto(test.info().project.use.baseURL!);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .setLegacyMode()
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(scan.violations).toEqual([]);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toBeFocused();
  await context.close();
});
for (const engine of ["Traditional", "Fast", "High quality"])
  test(`${engine}: real inference, compare and lossless export without external requests`, async ({
    page,
  }) => {
    const external: string[] = [];
    const errors: string[] = [];
    page.context().on("request", (r) => {
      if (
        /^https?:/.test(r.url()) &&
        !r.url().startsWith("http://127.0.0.1:4173/")
      )
        external.push(r.url());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("./");
    const original = Buffer.from(fixture().wav);
    await page.getByLabel("Choose a recording").setInputFiles({
      name: "test.wav",
      mimeType: "audio/wav",
      buffer: original,
    });
    await expect(
      page.getByText("Recording ready.", { exact: false }),
    ).toBeVisible({ timeout: 60000 });
    await page.getByRole("radio", { name: new RegExp(`^${engine}`) }).check();
    await page.getByRole("button", { name: "Remove background noise" }).click();
    await expect(
      page.getByText("Restoration ready.", { exact: false }),
    ).toBeVisible({ timeout: 60000 });
    await page.getByRole("radio", { name: "Processed", exact: true }).check();
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Pause", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page
      .getByRole("checkbox", { name: "Include a processing report" })
      .uncheck();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download result" }).click();
    expect((await download).suggestedFilename()).toBe("audio-cleaned.wav");
    await expect(
      page.getByText("Download ready.", { exact: false }),
    ).toBeVisible();
    expect(external).toEqual([]);
    expect(errors).toEqual([]);
  });
test("offline import, process and export after full acquisition", async ({
  page,
  context,
}) => {
  await page.goto("./");
  await expect(
    page.getByText("Ready for offline use", { exact: true }),
  ).toBeVisible({ timeout: 120000 });
  await context.setOffline(true);
  await page.reload();
  await page.getByLabel("Choose a recording").setInputFiles({
    name: "offline.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(fixture(1).wav),
  });
  await expect(
    page.getByText("Recording ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await page.getByRole("radio", { name: /^Fast/ }).check();
  await page.getByRole("button", { name: "Remove background noise" }).click();
  await expect(
    page.getByText("Restoration ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download result" }).click();
  expect((await download).suggestedFilename()).toBe("audio-cleaned.wav");
});
test("rejects corrupted media and recovers", async ({ page }) => {
  await page.goto("./");
  await page.getByLabel("Choose a recording").setInputFiles({
    name: "broken.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from("broken"),
  });
  await expect(page.getByRole("alert")).toContainText("corrupted", {
    timeout: 60000,
  });
  await page.getByLabel("Choose a recording").setInputFiles({
    name: "valid.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(fixture(1).wav),
  });
  await expect(
    page.getByText("Recording ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
});

test("FLAC/MP3 export and report hashes", async ({ page }) => {
  const { readFile } = await import("node:fs/promises");
  const { createHash } = await import("node:crypto");
  await page.goto("./");
  const input = Buffer.from(fixture().wav);
  await page.getByLabel("Choose a recording").setInputFiles({
    name: "private-name.wav",
    mimeType: "audio/wav",
    buffer: input,
  });
  await expect(
    page.getByText("Recording ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await page.getByRole("radio", { name: /^Fast/ }).check();
  await page.getByRole("button", { name: "Remove background noise" }).click();
  await expect(
    page.getByText("Restoration ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  for (const format of ["flac", "mp3"]) {
    await page.getByRole("combobox", { name: /^Format/ }).selectOption(format);
    const media = page.waitForEvent("download", {
        predicate: (d) => d.suggestedFilename().endsWith("." + format),
      }),
      report = page.waitForEvent("download", {
        predicate: (d) => d.suggestedFilename().endsWith(".json"),
      });
    await page.getByRole("button", { name: "Download result" }).click();
    const bytes = await readFile((await (await media).path()) as string);
    await page
      .getByRole("button", { name: "Download processing report" })
      .click();
    const data = JSON.parse(
      await readFile((await (await report).path()) as string, "utf8"),
    );
    expect(data.original_sha256).toBe(
      createHash("sha256").update(input).digest("hex"),
    );
    expect(data.exported_sha256).toBe(
      createHash("sha256").update(bytes).digest("hex"),
    );
    expect(JSON.stringify(data)).not.toContain("private-name");
    expect(bytes.length).toBeGreaterThan(100);
  }
});
test("cancellation preserves the original and allows recovery", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByLabel("Choose a recording").setInputFiles({
    name: "cancel.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(fixture(10).wav),
  });
  await expect(
    page.getByText("Recording ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await page.getByRole("button", { name: "Remove background noise" }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    page.getByText("Cancelled. The original recording is unchanged."),
  ).toBeVisible();
  await page.getByRole("radio", { name: /^Traditional/ }).check();
  await page.getByRole("button", { name: "Remove background noise" }).click();
  await expect(
    page.getByText("Restoration ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
});
test("mobile dark layout and expanded controls are accessible", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
    reducedMotion: "reduce",
    bypassCSP: true,
  });
  const page = await context.newPage();
  await page.goto(test.info().project.use.baseURL!);
  await page.getByText("Advanced controls", { exact: true }).click();
  const scan = await new AxeBuilder({ page })
    .setLegacyMode()
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(scan.violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await context.close();
});

test("model integrity failures stop processing", async ({ page }) => {
  await page.route("**/vendor/df.wasm", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/wasm",
      body: Buffer.from("tampered"),
    }),
  );
  await page.goto("./");
  await page.getByLabel("Choose a recording").setInputFiles({
    name: "integrity.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(fixture(1).wav),
  });
  await expect(
    page.getByText("Recording ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await page.getByRole("button", { name: "Remove background noise" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Integrity check failed",
    { timeout: 60000 },
  );
  await expect(
    page.getByRole("button", { name: "Remove background noise" }),
  ).toBeEnabled();
});
test("explicit local save and clearing remove the stored original", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByLabel("Choose a recording").setInputFiles({
    name: "saved.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from(fixture(1).wav),
  });
  await expect(
    page.getByText("Recording ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await page
    .getByText("Privacy, offline use & local storage", { exact: true })
    .click();
  const storageAvailable = await page.evaluate(async () => {
    try {
      const root = await navigator.storage.getDirectory();
      const d = await root.getDirectoryHandle("test-capability", {
        create: true,
      });
      await d.getFileHandle("test", { create: true });
      await root.removeEntry("test-capability", { recursive: true });
      return true;
    } catch {
      return false;
    }
  });
  if (!storageAvailable) {
    await page
      .getByRole("button", { name: "Save original on this device" })
      .click();
    await expect(page.getByRole("alert")).toContainText(
      "Saving did not finish",
    );
    await expect(
      page.getByRole("button", { name: "Remove background noise" }),
    ).toBeEnabled();
    return;
  }
  const before = await page.evaluate(async () => {
    try {
      await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("audio-cleaner");
      return true;
    } catch {
      return false;
    }
  });
  expect(before).toBe(false);
  await page
    .getByRole("button", { name: "Save original on this device" })
    .click();
  await expect(
    page.getByText("Original recording saved on this device", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear local data" }).click();
  await expect(
    page.getByText("Recordings released and local application data cleared.", {
      exact: false,
    }),
  ).toBeVisible();
  const after = await page.evaluate(async () => {
    try {
      await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("audio-cleaner");
      return true;
    } catch {
      return false;
    }
  });
  expect(after).toBe(false);
});
