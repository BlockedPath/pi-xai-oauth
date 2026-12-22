import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CURATED_FALLBACK_MODELS,
  isXaiMultiAgentModel,
  KNOWN_XAI_MODEL_METADATA,
  setXaiRuntimeModels,
  type XaiCatalogModel,
} from "../../extensions/xai/models";
import { registerCustomXaiTools } from "../../extensions/xai/tools/custom-tools";
import { setXaiNetworkToolActive } from "../../extensions/xai/tools/model-scope";
import { createExtensionHarness } from "../fixtures/extension-api";
import { jsonResponse, requestBody } from "../fixtures/http";
import { authContext, BUILTIN_XAI_TEST_MODEL, TEST_MODEL } from "../fixtures/models";
import { stubHome } from "../fixtures/temp";

const LEGACY_ID = "grok-4.20-multi-agent-0309";
const known = (id: string) => KNOWN_XAI_MODEL_METADATA.find((model) => model.id === id)!;
const grok45 = known("grok-4.5");
const otherMultiAgent: XaiCatalogModel = {
  ...known(LEGACY_ID),
  id: "grok-5-multi-agent",
  name: "Grok 5 Multi-Agent",
  thinkingLevelMap: { medium: "medium", high: "high" },
};
let h: ReturnType<typeof createExtensionHarness>;
let requests: Array<{ url: string; body: any }>;

beforeEach(() => {
  stubHome(`/tmp/pi-xai-no-auth-${crypto.randomUUID()}`);
  h = createExtensionHarness();
  registerCustomXaiTools(h.api);
  requests = [];
  vi.stubGlobal("fetch", vi.fn(async (url: any, init: RequestInit = {}) => {
    requests.push({ url: String(url), body: requestBody(init) });
    return jsonResponse({ id: "resp", output_text: "OK" });
  }));
});
afterEach(() => setXaiRuntimeModels(CURATED_FALLBACK_MODELS));

async function research(model: any = TEST_MODEL, credentialType: "oauth" | "api_key" = "oauth") {
  setXaiNetworkToolActive(h.api, model, "xai_multi_agent", true);
  return h.tools.get("xai_multi_agent").execute(
    "call",
    { query: "latest", num_agents: 16 },
    undefined,
    () => {},
    authContext(model, "oauth-token", credentialType),
  );
}

describe("xai_multi_agent model selection", () => {
  it("prefers the known slug when it is entitled", async () => {
    setXaiRuntimeModels([grok45, otherMultiAgent, known(LEGACY_ID)]);
    const result = await research();
    expect(requests.map(({ body }) => body.model)).toEqual([LEGACY_ID]);
    expect(result.details).toEqual({ model: LEGACY_ID, agents_used: 16, response_id: "resp" });
  });

  it("uses another entitled model labelled multi-agent", async () => {
    setXaiRuntimeModels([grok45, otherMultiAgent]);
    const result = await research();
    expect(requests).toHaveLength(1);
    expect(requests[0].body).toMatchObject({ model: "grok-5-multi-agent", reasoning: { effort: "high" } });
    expect(result.details).toEqual({ model: "grok-5-multi-agent", agents_used: 16, response_id: "resp" });
  });

  it("claims no agent count when the model takes no effort", async () => {
    const { thinkingLevelMap: _levels, ...withoutLevels } = otherMultiAgent;
    setXaiRuntimeModels([withoutLevels]);
    const result = await research();
    expect(requests[0].body.reasoning).toBeUndefined();
    expect(result.details).toEqual({ model: "grok-5-multi-agent", response_id: "resp" });
  });

  it("sends nothing and names usable alternatives when none is entitled", async () => {
    setXaiRuntimeModels([grok45, known("grok-4.20-0309-reasoning")]);
    setXaiNetworkToolActive(h.api, TEST_MODEL, "xai_deep_research", true);
    const result = await research();
    expect(requests).toHaveLength(0);
    expect(result.content[0].text).toBe(
      "Error: This account's xAI model catalog has no multi-agent model, so xai_multi_agent cannot run. " +
      "No research request was sent. Alternatives with the selected model: " +
      "xai_deep_research (enabled) or web_search (enable it with /xai-tools).",
    );
    expect(result.details).toEqual({
      error: true,
      code: "multi_agent_unavailable",
      agents_used: 0,
      response_id: "",
    });
  });

  it("suggests no alternative tool when the selected model is not entitled", async () => {
    setXaiRuntimeModels(CURATED_FALLBACK_MODELS);
    const result = await research();
    expect(requests).toHaveLength(0);
    expect(result.content[0].text).toMatch(/no multi-agent model.*choose an entitled xAI model with \/model/);
    expect(result.content[0].text).not.toMatch(/xai_deep_research|web_search/);
  });

  it.each([
    ["oauth", "https://cli-chat-proxy.grok.com/v1/responses"],
    ["api_key", "https://api.x.ai/v1/responses"],
  ] as const)("keeps the known slug for the built-in xai provider with %s", async (credentialType, url) => {
    setXaiRuntimeModels([grok45, otherMultiAgent]);
    await research(BUILTIN_XAI_TEST_MODEL, credentialType);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ url, body: { model: LEGACY_ID } });
  });

  it.each([
    ["grok-5-multi-agent-0101", "Grok 5", true],
    ["grok-5-multiagent", "Grok 5", true],
    ["grok-5-research", "Grok 5 Multi-Agent", true],
    ["grok-5", "Grok 5", false],
    ["grok-5-agent", "Grok 5 Agentic", false],
    ["grok-5-multi", "Grok 5 Multimodal Agent", false],
    ["grok-5-non-multi-agent", "Grok 5", false],
    ["grok-5-single", "Grok 5 Non-Multi-Agent", false],
  ])("classifies %s (%s) as multi-agent: %s", (id, name, expected) => {
    expect(isXaiMultiAgentModel({ id, name })).toBe(expected);
  });
});
