import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useGameStore } from "../../store/useGameStore";
import { InfrastructureNode } from "../../types/game";
import InstalledHardware from "./InstalledHardware";

const node: InfrastructureNode = {
  id: "infra-1",
  session_id: "s",
  node_type: "redis_cache",
  grid_x: 0,
  grid_y: 0,
  status: "active",
  config_json: JSON.stringify({ target_service_id: "srv-auth", producer_service_id: null }),
};

function setNodes(nodes: InfrastructureNode[]) {
  useGameStore.setState({
    language: "en",
    floatingTexts: [],
    telemetry: { ...useGameStore.getState().telemetry, infrastructure_nodes: nodes, is_running: true },
  });
}

beforeEach(() => setNodes([node]));

describe("InstalledHardware", () => {
  it("renders nothing for a service without installed hardware", () => {
    const { container } = render(<InstalledHardware serviceId="srv-payment" />);
    expect(container.firstChild).toBeNull();
  });

  it("shows legacy modules without any control to edit them", () => {
    render(<InstalledHardware serviceId="srv-auth" />);
    expect(screen.getByText("Redis Cache Cluster")).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
