import type { RegistryEntry } from "../../shared.ts";

const FREEBUFF_PAID_MODELS = "https://freebuff.com/api/v1/paid/models";

function model(
  id: string,
  name: string,
  options: { toolCalling?: boolean; thinkingEfforts?: readonly string[] } = {}
) {
  return {
    id,
    name,
    ...(options.toolCalling ? { toolCalling: true } : {}),
    ...(options.thinkingEfforts ? { supportedThinkingEfforts: options.thinkingEfforts } : {}),
  };
}

export const freebuffProvider: RegistryEntry = {
  id: "freebuff",
  alias: "fb",
  format: "openai",
  executor: "freebuff",
  // Official paid Developer API (freebuff.com/account/api). The CLI/Desktop
  // free-mode session flow is intentionally not part of this provider: it is
  // official-client-only and third-party use is strikeable.
  baseUrl: "https://freebuff.com/api/v1/paid",
  modelsUrl: FREEBUFF_PAID_MODELS,
  authType: "apikey",
  authHeader: "bearer",
  passthroughModels: true,
  models: [
    model("deepseek-v4-flash", "DeepSeek V4 Flash"),
    model("deepseek-v4.1-flash", "DeepSeek V4.1 Flash", { toolCalling: true }),
    model("deepseek-v4-pro", "DeepSeek V4 Pro"),
    model("gpt-6-luna", "GPT-6 Luna", { toolCalling: true }),
    model("gpt-5.6-luna", "GPT-5.6 Luna"),
    model("claude-opus-5-5", "Claude Opus 5.5"),
    model("claude-sonnet-5-5", "Claude Sonnet 5.5"),
    model("claude-fable-5", "Claude Fable 5", {
      thinkingEfforts: ["low", "medium", "high", "xhigh", "max"],
    }),
    model("minimax-m3", "MiniMax M3", { toolCalling: true }),
    model("mimo-v2.5", "MiMo v2.5"),
    model("glm-5.3", "GLM 5.3"),
    model("kimi-k3", "Kimi K3"),
    model("gemini-3.8-flash", "Gemini 3.8 Flash", { toolCalling: true }),
    model("qwen3.8-max", "Qwen3.8 Max", { toolCalling: true }),
  ],
};
