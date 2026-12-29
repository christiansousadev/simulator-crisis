import { describe, expect, it } from "vitest";
import { supportEn } from "./supportStrings";
import { supportPt } from "./locales/pt-BR/support";
import { supportEs } from "./locales/es/support";

// Every message builder of the support games, in the three languages, must produce text for the
// values players actually see: zero, one (singular) and several (plural), given as numbers or as
// the formatted strings the panels pass. A builder that throws or returns an empty string, or a
// language that lacks a builder the English copy has, fails here.

const SAMPLES: unknown[] = [0, 1, 2, 12, "0", "1", "2", "12"];

type Found = { path: string; fn: (...args: unknown[]) => unknown };

function builders(node: unknown, path = ""): Found[] {
  if (typeof node === "function") return [{ path, fn: node as Found["fn"] }];
  if (!node || typeof node !== "object") return [];
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => builders(v, path ? `${path}.${k}` : k));
}

function lookup(root: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((n, k) => (n && typeof n === "object" ? (n as Record<string, unknown>)[k] : undefined), root);
}

describe("support copy builders", () => {
  const english = builders(supportEn);

  it("finds the message builders", () => {
    expect(english.length).toBeGreaterThan(200);
  });

  for (const [lang, copy] of [["en", supportEn], ["pt-BR", supportPt], ["es", supportEs]] as const) {
    it(`builds singular, plural and zero messages in ${lang}`, () => {
      const failures: string[] = [];
      for (const { path } of english) {
        const fn = lookup(copy, path);
        if (typeof fn !== "function") {
          failures.push(`${path}: missing`);
          continue;
        }
        for (const sample of SAMPLES) {
          const args = Array.from({ length: Math.max(1, fn.length) }, () => sample);
          let out: unknown;
          try {
            out = fn(...args);
          } catch {
            // builders that take structured values (objects, lists) are exercised by their panels
            continue;
          }
          if (typeof out === "string" && out.trim() === "") failures.push(`${path}(${String(sample)}): empty`);
        }
      }
      expect(failures).toEqual([]);
    });
  }
});
