"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface FlowSubjectActionCardProps {
  name: string;
  onHub: () => void;
  onSystem: () => void;
  onFocus: () => void;
  onAnalysis: () => void;
}

export function FlowSubjectActionCard({
  name,
  onHub,
  onSystem,
  onFocus,
  onAnalysis,
}: FlowSubjectActionCardProps) {
  return (
    <Card className="content-card overflow-hidden">
      <button
        type="button"
        aria-label={`${name}，进入科目分流`}
        className="flex h-24 min-h-24 w-full items-center justify-center px-4 py-4 text-center font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        onClick={onHub}
      >
        {name}
      </button>
      <div className="grid grid-cols-3 gap-1 border-t px-2 py-3">
        <Button
          type="button"
          size="sm"
          aria-label={`${name}，系统学习`}
          className="h-11 min-h-11 px-1 py-1"
          onClick={onSystem}
        >
          <span className="leading-4">
            系统
            <br />
            学习
          </span>
        </Button>
        <Button
          type="button"
          size="sm"
          aria-label={`${name}，重点复习`}
          className="h-11 min-h-11 px-1 py-1"
          onClick={onFocus}
        >
          <span className="leading-4">
            重点
            <br />
            复习
          </span>
        </Button>
        <Button
          type="button"
          size="sm"
          aria-label={`${name}，科目分析`}
          className="h-11 min-h-11 px-1 py-1"
          onClick={onAnalysis}
        >
          <span className="leading-4">
            科目
            <br />
            分析
          </span>
        </Button>
      </div>
    </Card>
  );
}
