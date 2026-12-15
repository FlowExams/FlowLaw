// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { KnowledgeHeatmapLegend } from "./KnowledgeHeatmapLegend";

describe("KnowledgeHeatmapLegend", () => {
  it("places green, yellow, red from high to low before unpracticed", () => {
    render(<KnowledgeHeatmapLegend />);

    const legend = screen.getByLabelText("知识热力图图例");
    const colors = legend.querySelectorAll("[data-state]");

    expect(legend.textContent).toBe("掌握度高掌握度低未练习");
    expect(
      Array.from(colors, (item) => item.getAttribute("data-state")),
    ).toEqual(["high", "medium", "low"]);
  });
});
