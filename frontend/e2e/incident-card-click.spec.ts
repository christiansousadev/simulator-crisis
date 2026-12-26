import { expect, test } from "@playwright/test";
import { BACKEND_URL } from "../playwright.config";
import { enterOffice, resetSession, withCleanLocalStorage } from "./helpers";

// regression: the incident card is one big "stretched" button (its ::after covers the card). The
// global press-squash (`button:active { transform: scale(.96) }`) turned that button into the
// containing block of its own pseudo-element, so the clickable area shrank to the button's small
// box the instant the mouse went down and a click anywhere else on the card never fired. Clicking
// the BODY of the card (not only its title) must open the incident briefing, every time.
test.beforeEach(async ({ page, request }) => {
  await resetSession(request, { difficulty: "intern", pause: true });
  await withCleanLocalStorage(page);
});

test("clicking the body of an incident card opens its briefing, repeatedly", async ({ page, request }) => {
  // Budget for the initial office load and two full open/close cycles.
  test.setTimeout(60_000);
  const incident = await request.post(`${BACKEND_URL}/api/tutorial/incident`);
  expect(incident.ok()).toBeTruthy();
  await enterOffice(page);

  const card = page.locator('[data-tour="incident-card"]').first();
  await expect(card).toBeVisible();
  // The dock animates after entry and can move again when the dialog closes.
  // Check that the body belongs to the stretched control before each real click.
  for (let attempt = 0; attempt < 2; attempt++) {
    await card.scrollIntoViewIfNeeded();
    await expect.poll(() => card.evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const target = document.elementFromPoint(left + width * 0.5, top + height * 0.4);
      return target?.closest("[data-stretched]") === element.querySelector("[data-stretched]")
        ? "briefing" : target?.outerHTML.slice(0, 140);
    })).toBe("briefing");
    const box = await card.boundingBox();
    if (!box) throw new Error("incident card has no layout box");
    await card.click({ position: { x: box.width * 0.5, y: box.height * 0.4 } });
    // A lazy-loading placeholder is also a dialog. Escape must target the real briefing.
    await expect(page.getByRole("dialog").locator("#incident-detail-title")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  }
});
