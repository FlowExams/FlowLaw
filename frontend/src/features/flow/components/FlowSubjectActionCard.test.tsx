// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FlowSubjectActionCard } from "./FlowSubjectActionCard";

describe("FlowSubjectActionCard", () => {
  it("keeps the card body and three shortcuts as independent actions", () => {
    const onHub = vi.fn();
    const onSystem = vi.fn();
    const onFocus = vi.fn();
    const onAnalysis = vi.fn();
    render(
      <FlowSubjectActionCard
        name="刑法"
        onHub={onHub}
        onSystem={onSystem}
        onFocus={onFocus}
        onAnalysis={onAnalysis}
      />,
    );

    const systemButton = screen.getByRole("button", {
      name: "刑法，系统学习",
    });
    const focusButton = screen.getByRole("button", {
      name: "刑法，重点复习",
    });
    const analysisButton = screen.getByRole("button", {
      name: "刑法，科目分析",
    });

    for (const button of [systemButton, focusButton, analysisButton]) {
      expect(button.className).toContain("bg-primary");
      expect(button.className).toContain("text-xs");
      expect(button.querySelector("br")).not.toBeNull();
    }

    fireEvent.click(systemButton);
    fireEvent.click(focusButton);
    fireEvent.click(analysisButton);

    expect(onSystem).toHaveBeenCalledOnce();
    expect(onFocus).toHaveBeenCalledOnce();
    expect(onAnalysis).toHaveBeenCalledOnce();
    expect(onHub).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "刑法，进入科目分流" }));
    expect(onHub).toHaveBeenCalledOnce();
  });
});
