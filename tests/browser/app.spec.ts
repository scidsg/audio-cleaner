import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { fixture } from "../fixtures";
test("accessible entry and keyboard controls", async ({ browser }) => {
  const context = await browser.newContext({ bypassCSP: true });
  const page = await context.newPage();
  await page.goto(test.info().project.use.baseURL!);
  await expect(
    page.getByRole("heading", { level: 1, name: "Import a recording" }),
  ).toBeVisible();
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByText("Your recording is yours.")).toHaveCount(0);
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
    if (engine === "Traditional") {
      await page.getByText("Spectrogram", { exact: true }).click();
      const spectrum = page.getByRole("img", {
        name: "Frequency spectrum over time",
      });
      await expect(spectrum.locator("canvas").last()).toBeVisible();
      await spectrum.click({ position: { x: 120, y: 100 } });
      await expect
        .poll(async () =>
          Number(
            await page
              .getByRole("slider", { name: "Playback position", exact: true })
              .inputValue(),
          ),
        )
        .toBeGreaterThan(0);
    }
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
  browser,
}) => {
  const context = await browser.newContext({
    serviceWorkers: "block",
    baseURL: test.info().project.use.baseURL,
  });
  const page = await context.newPage();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/vendor/df.wasm", async (route) => {
    await gate;
    await route.abort().catch(() => {});
  });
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
  release();
  await expect(
    page.getByText("Cancelled. The original recording is unchanged."),
  ).toBeVisible();
  await page.getByRole("radio", { name: /^Traditional/ }).check();
  await page.getByRole("button", { name: "Remove background noise" }).click();
  await expect(
    page.getByText("Restoration ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await context.close();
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

test("model integrity failures stop processing", async ({ browser }) => {
  const context = await browser.newContext({
    serviceWorkers: "block",
    baseURL: test.info().project.use.baseURL,
  });
  const page = await context.newPage();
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
  await context.close();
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

test("video export copies the visual bitstream unchanged", async ({ page }) => {
  page.on("requestfailed", (r) => console.log("FAILED", r.url(), r.failure()));
  page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
  const { readFile } = await import("node:fs/promises");
  await page.goto("./");
  const input = await page.evaluate(async () => {
    const base = new URL("./", location.href).href;
    // Test fixture generation only; the application decodes in a worker.
    const module = await import(
      /* @vite-ignore */ new URL("vendor/ffmpeg-core.js", base).href
    );
    const ff = await module.default({
      wasmBinary: new Uint8Array(
        await (
          await fetch(new URL("vendor/ffmpeg-core.wasm", base), {
            cache: "no-store",
          })
        ).arrayBuffer(),
      ),
    });
    ff.exec(
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=160x90:r=10:d=2",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=2",
      "-c:v",
      "mpeg4",
      "-c:a",
      "aac",
      "-shortest",
      "input.mp4",
    );
    return Array.from(ff.FS.readFile("input.mp4")) as number[];
  });
  await page.getByLabel("Choose a recording").setInputFiles({
    name: "test.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from(input),
  });
  await expect(
    page.getByText("Recording ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await page.getByRole("radio", { name: /^Traditional/ }).check();
  await page.getByRole("button", { name: "Remove background noise" }).click();
  await expect(
    page.getByText("Restoration ready.", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await page.getByRole("combobox", { name: /^Format/ }).selectOption("video");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download result" }).click();
  const output = await readFile((await (await downloading).path()) as string);
  const hashes = await page.evaluate(
    async ({ input, output }) => {
      const base = new URL("./", location.href).href;
      const module = await import(
        /* @vite-ignore */ new URL("vendor/ffmpeg-core.js", base).href
      );
      const ff = await module.default({
        wasmBinary: new Uint8Array(
          await (
            await fetch(new URL("vendor/ffmpeg-core.wasm", base), {
              cache: "no-store",
            })
          ).arrayBuffer(),
        ),
      });
      const result = [];
      for (const [name, bytes] of [
        ["original", input],
        ["exported", output],
      ] as const) {
        ff.FS.writeFile(name + ".mp4", Uint8Array.from(bytes));
        ff.exec(
          "-v",
          "error",
          "-i",
          name + ".mp4",
          "-map",
          "0:v:0",
          "-c",
          "copy",
          "-f",
          "m4v",
          name + ".m4v",
        );
        const data = ff.FS.readFile(name + ".m4v");
        result.push(
          Array.from(
            new Uint8Array(
              await crypto.subtle.digest("SHA-256", new Uint8Array(data)),
            ),
          )
            .map((x) => x.toString(16).padStart(2, "0"))
            .join(""),
        );
      }
      return result;
    },
    { input, output: Array.from(output) },
  );
  expect(hashes[0]).toBe(hashes[1]);
});
