import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";
import { useGameStore } from "../../store/useGameStore";
import type { SupportAgent } from "../../types/support";
import { AgentPerformance } from "./SupportDock";

const agent: SupportAgent = {
  agent_id: "A-01", name: "Rafa", tier: "N1", role: "agent", specialties: [],
  work_mode: "onsite", shift_state: "on_shift", energy: 92, ticket_id: null, worked_ticks: 4,
  seat: 0, busy_reason: null, task: null, tired: false,
};

afterEach(() => { useGameStore.setState({ language: "en" }); });

describe("individual support metrics", () => {
  it("does not infer a service sample from the task timer of an old client", () => {
    const { container } = render(<AgentPerformance agent={agent} />);
    expect(container).toBeEmptyDOMElement();
  });
  it.each(["en", "pt-BR", "es"] as const)("keeps the observed period and the sample visible in %s", (language) => {
    useGameStore.setState({ language });
    const t = TRANSLATIONS[language].support;
    const { rerender } = render(<AgentPerformance agent={{ ...agent, service_ticks: 0, closed_count: 0, quality_count: 0 }} />);
    expect(screen.getAllByText(t.metrics.noSample)).toHaveLength(2);
    rerender(<AgentPerformance agent={{ ...agent, service_ticks: 24, closed_count: 3, quality_count: 2,
      productivity_per_hour: 1.5, quality_pct: 200 / 3, metrics_since_tick: 42 }} />);
    const summary = screen.getByTestId("performance-A-01");
    expect(summary).toHaveTextContent(t.agent.sampleSince(42));
    expect(summary).toHaveTextContent(t.agent.service(3, 120));
    expect(summary).toHaveTextContent(language === "en" ? "1.5" : "1,5");
    expect(summary).toHaveTextContent(language === "en" ? "66.7% (2/3)" : "66,7% (2/3)");
  });
});
