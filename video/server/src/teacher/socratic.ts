import { randomUUID } from "node:crypto";
import type { SocraticTurn } from "./types.js";

const MAX_HINTS = 3;

export function nextSocraticPrompt(opts: {
  topic: string;
  hintCount: number;
  lastLearnerAnswer?: string;
}): { turn: SocraticTurn; forceDirect: boolean; nextHintCount: number } {
  const hintCount = opts.hintCount;
  if (hintCount >= MAX_HINTS) {
    return {
      forceDirect: true,
      nextHintCount: hintCount,
      turn: {
        turnId: `turn-${randomUUID()}`,
        role: "teacher",
        text: `We've used ${MAX_HINTS} guided prompts. Switching to a direct explanation of ${opts.topic}, then you can practice.`,
        hintLevel: hintCount,
        at: new Date().toISOString(),
      },
    };
  }

  const prompts = [
    `Before I explain fully: what do you already think ${opts.topic} means?`,
    `Good — now, what ingredients or assumptions does ${opts.topic} need to make sense?`,
    `One more step: where might ${opts.topic} fail or be misapplied?`,
  ];
  const text = prompts[Math.min(hintCount, prompts.length - 1)]!;
  return {
    forceDirect: false,
    nextHintCount: hintCount + 1,
    turn: {
      turnId: `turn-${randomUUID()}`,
      role: "teacher",
      text:
        opts.lastLearnerAnswer && hintCount > 0
          ? `Noted your point. ${text}`
          : text,
      hintLevel: hintCount + 1,
      at: new Date().toISOString(),
    },
  };
}

export function recordLearnerTurn(text: string): SocraticTurn {
  return {
    turnId: `turn-${randomUUID()}`,
    role: "learner",
    text,
    at: new Date().toISOString(),
  };
}
