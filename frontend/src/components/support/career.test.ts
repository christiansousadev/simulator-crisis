import { describe, expect, it } from "vitest";
import { careerEn } from "../../i18n/careerStrings";
import { careerEs } from "../../i18n/locales/es/career";
import { careerPt } from "../../i18n/locales/pt-BR/career";

// ids the server sends (backend/app/engine/support/career.py); every one needs copy in each language
const RANKS = ["intern", "support_technician", "analyst_n1", "analyst_n2", "analyst_n3", "network_specialist",
  "it_coordinator", "it_manager", "technology_director", "cto"];
const REQUIREMENTS = ["help_desk_win", "help_desk_fcr5", "field_first_visits3", "investigation_first_hypothesis",
  "isp_north_fiber", "night_handover", "time_attack_win", "it_management_cash", "company_win", "crisis_room_win",
  "survival_retreat"];
const REWARDS = ["badge_provisional", "triage_guide", "badge_technician", "service_history", "service_insignia",
  "quality_sheet", "toolcase_finish", "diagnosis_badge", "incident_compare", "network_emblem", "regional_timeline",
  "coordination_id", "shift_history", "management_badge", "monthly_compare", "executive_emblem", "client_gallery",
  "final_badge", "retrospective"];
const REASONS = ["condition_missing", "xp_short", "learning_already_paid", "abandoned", "mission_outdated"];

describe("career copy (M11)", () => {
  for (const [lang, copy] of [["en", careerEn], ["pt-BR", careerPt], ["es", careerEs]] as const) {
    it(`${lang} names every rank, requirement, reward and receipt reason`, () => {
      for (const id of RANKS) expect(copy.ranks[id]?.title, id).toBeTruthy();
      // the initial track has a colleague presentation for every role it reaches
      for (const id of RANKS.slice(0, 5)) expect(copy.ranks[id].intro, id).toBeTruthy();
      for (const id of REQUIREMENTS) expect(copy.requirement[id]?.(1), id).toBeTruthy();
      for (const id of REWARDS) expect(copy.rewards[id], id).toBeTruthy();
      for (const id of REASONS) expect(copy.receipt.reason[id], id).toBeTruthy();
      expect(copy.blocked.version_limit).toBeTruthy();
      expect(copy.receipt.condition("x", 4, 5)).toContain("4");
    });
  }

  it("the requirement wording carries the server minimum", () => {
    expect(careerPt.requirement.help_desk_fcr5(5)).toContain("5");
    expect(careerEn.requirement.field_first_visits3(3)).toContain("3");
  });
});

describe("CTO retrospective copy (M11 complete)", () => {
  it("exists in the three languages", async () => {
    const { careerEn } = await import("../../i18n/careerStrings");
    const { careerPt } = await import("../../i18n/locales/pt-BR/career");
    const { careerEs } = await import("../../i18n/locales/es/career");
    for (const c of [careerEn, careerPt, careerEs]) {
      expect(c.retro.totals(11, 11, 1150)).toContain("1150");
      expect(c.retro.wins(2, 3)).toContain("2");
    }
  });
});
