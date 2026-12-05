import { BaseAgent } from "./base.js";
import { AgentContext, Script } from "./types.js";

export interface ScriptwriterInput {
  topic: string;
  research: string;
  language: string;
  mode: string;
}

export interface ScriptwriterOutput {
  script: Script;
}

export class ScriptwriterAgent extends BaseAgent<ScriptwriterInput, ScriptwriterOutput> {
  name = "ScriptwriterAgent";
  version = "1.0.0";
  timeoutMs = 90000;
  maxRetries = 3;

  protected async executeInternal(input: ScriptwriterInput, ctx: AgentContext): Promise<ScriptwriterOutput> {
    const script: Script = {
      hook: `Did you know about ${input.topic}?`,
      body: `Here is what you need to know about ${input.topic}. ${input.research}`,
      cta: "Follow for more!",
      variants: [`Variant 1: ${input.topic}`, `Variant 2: ${input.topic}`],
      language: input.language,
    };
    return { script };
  }
}
