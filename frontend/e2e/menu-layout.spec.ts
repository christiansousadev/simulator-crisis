import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { resetSession, withCleanLocalStorage } from "./helpers";

// The side menu and the console scroll vertically when necessary. No option
// should rely on horizontal scrolling, including the mobile grid and the mixer.
async function checkLayout(page: Page, info: TestInfo, name: string, width = 1600, height = 1000) {
  await page.setViewportSize({ width, height });
  await page.mouse.move(width - 2, 1);
  await page.evaluate(() => document.fonts.ready);
  const menu = name === "title" || name === "share" ? page.getByTestId("title-screen")
    : name === "audio" || name === "graphics" ? page.locator(".m-settings") : page.getByTestId("mode-catalog");
  await expect(menu).toBeVisible();
  await expect.poll(() => menu.locator(".m-opt, .m-cable, .m-bank, .m-level, .m-stage-list, .m-ledge, .m-fader, .m-console")
    .evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 2)
      .map((el) => el.className + " " + el.textContent?.slice(0, 24)))).toEqual([]);
  if (name === "graphics") {
    await expect(page.locator("#settings-graphics :focus")).toBeInViewport({ ratio: 0.95 });
    await expect(menu.locator("[data-key=graphics]")).toHaveAttribute("data-current", "true");
  } else if (name === "difficulty") {
    await expect(menu.getByTestId("catalog-next")).toBeInViewport({ ratio: 0.95 });
  }
  if (process.env.MENU_REVIEW_SHOTS === "1") {
    if (name !== "title" && name !== "share") await expect(menu.locator(".ms-canvas")).toBeVisible();
    await page.screenshot({
      path: info.outputPath(name + "-" + width + ".png"),
      animations: "disabled",
      // The public sharing preview follows the game art across development and release builds.
      style: name === "share" ? '[data-testid="title-version"] {display:none}' : undefined,
    });
  }
}

for (const language of ["pt-BR", "en", "es"] as const) {
  test(`the menu and mixer adapt to a narrow screen (${language})`, async ({ page, request }, info) => {
    test.setTimeout(100_000);
    await resetSession(request, { pause: true });
    await withCleanLocalStorage(page, language);
    if (language === "es") await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const id = (name: string) => page.getByTestId(name);
    await id("title-primary").waitFor({ state: "visible", timeout: 30_000 });
    await expect(id("title-server-status").locator(".m-led")).toHaveAttribute("data-state", "up");
    await checkLayout(page, info, "title", 1280, 720);
    await checkLayout(page, info, "title", 360, 640);
    await expect(page.locator(".m-title-nav button").last()).toBeInViewport({ ratio: 0.95 });
    if (language === "en" && process.env.MENU_REVIEW_SHOTS === "1") {
      await checkLayout(page, info, "share", 1200, 630);
    }
    await checkLayout(page, info, "title", 390, 844);
    const settings = page.locator(".m-title [data-key=settings]");
    await expect(settings).toBeInViewport();
    await settings.click();
    const music = id("audio-bus-music").getByRole("slider");
    const master = id("audio-bus-master").getByRole("slider");
    await expect(music).toBeVisible();
    await checkLayout(page, info, "audio", 390, 844);
    await expect(music).toHaveCSS("writing-mode", "horizontal-tb");
    const shortcuts = page.locator(".m-settings nav");
    await expect(shortcuts.getByRole("button")).toHaveCount(6);
    await shortcuts.locator("[data-key=audio]").focus();
    await page.keyboard.press("ArrowRight");
    const graphics = shortcuts.locator("[data-key=graphics]");
    await expect(graphics).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(graphics).toHaveAttribute("data-current", "true");
    await expect(page.locator("#settings-graphics :focus")).toBeInViewport();
    await checkLayout(page, info, "graphics", 1280, 720);
    await shortcuts.locator("[data-key=audio]").click();
    await checkLayout(page, info, "audio");
    await expect(music).toHaveCSS("writing-mode", "vertical-lr");
    await expect(master).toHaveCSS("writing-mode", "horizontal-tb");
    const before = Number(await music.inputValue());
    const globalLevel = await master.inputValue();
    await music.press("ArrowUp");
    await expect(music).toHaveValue(String(before + 5));
    await expect(master).toHaveValue(globalLevel);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(music).toHaveValue(String(before + 5));
    await music.press("ArrowLeft");
    await expect(music).toHaveValue(String(before));
    await page.keyboard.press("Escape");
    await expect(page.locator(".m-settings")).toHaveCount(0);
    await id("new-game").click();
    await expect(id("mode-help_desk")).toBeFocused();
    await checkLayout(page, info, "catalog", 390, 844);
    await checkLayout(page, info, "catalog", 1280, 720);
    await id("mode-help_desk").click();
    await expect(id("mode-difficulty-standard")).toBeFocused();
    await checkLayout(page, info, "difficulty", 821, 720);
    await checkLayout(page, info, "difficulty", 1280, 720);
    await checkLayout(page, info, "difficulty");
    await checkLayout(page, info, "difficulty", 390, 844);
    await id("catalog-next").click();
    await expect(id("catalog-start")).toBeVisible();
    await checkLayout(page, info, "briefing", 1366, 768);
  });
}
