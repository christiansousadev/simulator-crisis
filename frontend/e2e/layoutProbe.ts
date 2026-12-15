import type { Page } from "@playwright/test";

// GEOMETRY PROBES FOR LAYOUT REGRESSION TESTS. They read real rendered boxes in the browser and
// report every pair of elements that overlap, every element that leaks out of its container and
// every text that is clipped. Used by layout-evolution.spec.ts and hud-overlap.spec.ts.

export interface Overlap {
  a: string;
  b: string;
  px: number;
}

export interface MeterReport {
  meters: number;
  // meters whose content (icon, label, value, bar, badge) leaks outside the meter box
  leaks: Array<{ meter: string; px: number; part: string }>;
  // pairs of parts from different meters, or siblings inside one meter, that intersect
  overlaps: Overlap[];
  // text nodes whose content is wider than their box (clipped / truncated without a title)
  clipped: Array<{ meter: string; text: string }>;
}

/**
 * Inner-element check of the topbar KPI meters: every part of every `[data-kpi]` meter (icon tile,
 * label, value, progress bar, freeze badge, burn rate) must stay inside its meter and must not
 * intersect any part of another meter or a sibling part.
 */
export async function probeTopbarMeters(page: Page): Promise<MeterReport> {
  return page.evaluate(() => {
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0.5 && r.height > 0.5 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05;
    };
    const name = (el: Element) => {
      const kpi = el.closest("[data-kpi]")?.getAttribute("data-kpi") ?? "?";
      const txt = (el.textContent ?? "").trim().slice(0, 18);
      return `${kpi}:${el.tagName.toLowerCase()}${txt ? `(${txt})` : ""}`;
    };
    const meters = Array.from(document.querySelectorAll("header [data-kpi]")).filter(visible);
    const leaks: MeterReport["leaks"] = [];
    const overlaps: Overlap[] = [];
    const clipped: MeterReport["clipped"] = [];
    // parts = the meter's leaf-level visual pieces, ignoring the floating change chips
    const partsOf = (meter: Element) =>
      Array.from(meter.querySelectorAll("span, svg, [role='progressbar'], [data-part]")).filter(
        (el) => visible(el) && !el.closest(".absolute") && !(el.parentElement?.closest("svg"))
      );
    const allParts: Array<{ el: Element; meter: Element; r: DOMRect }> = [];
    for (const meter of meters) {
      const mr = meter.getBoundingClientRect();
      for (const el of partsOf(meter)) {
        const r = el.getBoundingClientRect();
        const px = Math.max(mr.left - r.left, r.right - mr.right, mr.top - r.top, r.bottom - mr.bottom);
        if (px > 0.75) leaks.push({ meter: meter.getAttribute("data-kpi") ?? "?", px: Math.round(px * 10) / 10, part: name(el) });
        allParts.push({ el, meter, r });
        // any clipped text counts, tooltip or not: the HUD must not truncate ("CONGEL…", "COLAPSO …")
        const box = el as HTMLElement;
        const cs = getComputedStyle(box);
        const clipsText = cs.textOverflow === "ellipsis" || cs.overflow === "hidden" || box.scrollWidth > box.clientWidth + 1;
        if (el.children.length === 0 && el.tagName === "SPAN" && (el.textContent ?? "").trim() && clipsText && box.scrollWidth > box.clientWidth + 1) {
          clipped.push({ meter: meter.getAttribute("data-kpi") ?? "?", text: (el.textContent ?? "").trim() });
        }
      }
    }
    for (let i = 0; i < allParts.length; i++) {
      for (let j = i + 1; j < allParts.length; j++) {
        const a = allParts[i];
        const b = allParts[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 0.75 && h > 0.75) overlaps.push({ a: name(a.el), b: name(b.el), px: Math.round(Math.min(w, h) * 10) / 10 });
      }
    }
    // every other text of the top bar (DEFCON level name, clock, connection) must not be clipped either
    for (const el of Array.from(document.querySelectorAll("header span"))) {
      const box = el as HTMLElement;
      if (el.closest("[data-kpi]") || el.children.length > 0 || !visible(el) || !(el.textContent ?? "").trim()) continue;
      if (box.scrollWidth > box.clientWidth + 1) clipped.push({ meter: "header", text: (el.textContent ?? "").trim() });
    }
    // the meters themselves (and the KPI cluster's separators) must not overlap either
    for (let i = 0; i < meters.length; i++) {
      for (let j = i + 1; j < meters.length; j++) {
        const a = meters[i].getBoundingClientRect();
        const b = meters[j].getBoundingClientRect();
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 0.75 && h > 0.75) overlaps.push({ a: meters[i].getAttribute("data-kpi")!, b: meters[j].getAttribute("data-kpi")!, px: Math.round(w * 10) / 10 });
      }
    }
    return { meters: meters.length, leaks, overlaps, clipped };
  });
}

/**
 * Overlays drawn over the office (scene HUD regions, toolbar, inspector, banners, alerts, minimap,
 * hint, build palette, follow chip) must not intersect each other.
 */
export async function probeSceneOverlays(page: Page): Promise<{ boxes: Array<{ id: string; r: number[] }>; overlaps: Overlap[]; outside: string[] }> {
  return page.evaluate(() => {
    const ids = [
      "camera-toolbar",
      "node-inspector",
      "objective-hint",
      "feature-freeze-banner",
      "camera-follow-chip",
      "camera-cinematic-chip",
      "build-palette",
      "objective-tracker",
      "incident-alert-stack",
      "tactical-minimap",
    ];
    const canvas = document.querySelector('[data-tour="office-canvas"]')!.getBoundingClientRect();
    const boxes: Array<{ id: string; r: number[]; rect: DOMRect }> = [];
    for (const id of ids) {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (rect.width < 1 || rect.height < 1 || cs.display === "none" || cs.visibility === "hidden") continue;
      boxes.push({ id, rect, r: [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)] });
    }
    const overlaps: Overlap[] = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].rect;
        const b = boxes[j].rect;
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 0.5 && h > 0.5) overlaps.push({ a: boxes[i].id, b: boxes[j].id, px: Math.round(Math.min(w, h)) });
      }
    }
    const outside = boxes
      .filter((b) => b.rect.left < canvas.left - 0.5 || b.rect.right > canvas.right + 0.5 || b.rect.top < canvas.top - 0.5 || b.rect.bottom > canvas.bottom + 0.5)
      .map((b) => b.id);
    return { boxes: boxes.map(({ id, r }) => ({ id, r })), overlaps, outside };
  });
}
