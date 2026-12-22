import type {
  Api,
  Context,
  Model,
  OAuthCredentials,
  OAuthLoginCallbacks,
  SimpleStreamOptions,
} from "@earendil-works/pi-ai";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { selectXaiModelCatalog, type XaiCatalogSelection } from "./xai/catalog";
import { getGrokAuthCredentials, getStartupXaiCatalogAuth, resolveRegistryRequestAuth } from "./xai/auth";
import { DEFAULT_XAI_MODEL, XAI_PROVIDER_ID } from "./xai/constants";
import {
  cloneXaiCatalogModels,
  CURATED_FALLBACK_MODELS,
  expandXaiCatalogWithAliases,
  setXaiRuntimeModels,
  type XaiCatalogModel,
} from "./xai/models";
import { createXaiOAuth } from "./xai/oauth";
import type { PiContextExtras } from "./xai/pi-host";
import { streamSimpleXaiResponses } from "./xai/responses";
import { resolveXaiRoute } from "./xai/routing";
import { registerXaiTools, syncXaiToolsForModel } from "./xai/tools";
import { registerXaiUsage } from "./xai/usage";
import { createXaiVisionRoutingController } from "./xai/vision-routing";
import { registerXaiVoice } from "./xai/voice/dictation";
import { registerXaiTalk } from "./xai/voice/talk";

/** Register the xAI OAuth provider and its authenticated model catalog. */
export default async function (pi: ExtensionAPI) {
  const oauthResponsesRoute = resolveXaiRoute("oauth-session", "responses");
  let currentModels: readonly XaiCatalogModel[] = CURATED_FALLBACK_MODELS;
  let needsSessionRefresh = false;
  let deferredRetryAfter = 0;
  let refreshGeneration = 0;
  let loginCatalogGeneration = 0;
  let activeLoginRefreshes = 0;
  let refreshAbortController: AbortController | undefined;
  let oauth: ReturnType<typeof createXaiOAuth>;
  const xaiUsage = registerXaiUsage(pi);
  const visionRouting = createXaiVisionRoutingController();

  const providerModels = (models: readonly XaiCatalogModel[]) =>
    models.map(({ apiBackend: _apiBackend, inputProvenance: _inputProvenance, ...model }) => model);

  // One stable reference: hosts that share a provider registry across sessions can then
  // accept a catalog refresh as a models-only update instead of a new implementation.
  const streamSimple = (model: Model<Api>, context: Context, options?: SimpleStreamOptions) =>
    streamSimpleXaiResponses(model, context, options, visionRouting);

  const providerConfig = () => ({
    name: "xAI (OAuth)",
    baseUrl: oauthResponsesRoute.baseUrl,
    api: "xai-responses" as const,
    models: providerModels(currentModels),
    authHeader: true,
    streamSimple,
    oauth,
  });

  const curatedFallbackSelection = (): XaiCatalogSelection => ({
    models: cloneXaiCatalogModels(CURATED_FALLBACK_MODELS),
    source: "curated-fallback",
    needsAuthenticatedRefresh: true,
  });

  const applyCatalog = (selection: XaiCatalogSelection, replaceExisting: boolean) => {
    visionRouting.replaceCatalog(selection.models);
    // Cache/remote selection stays exact; advertise known aliases of entitled models
    // so renamed settings patterns (e.g. Composer → Grok 4.5) keep matching.
    currentModels = expandXaiCatalogWithAliases(selection.models);
    needsSessionRefresh = selection.needsAuthenticatedRefresh;
    setXaiRuntimeModels(currentModels);
    if (replaceExisting) pi.unregisterProvider(XAI_PROVIDER_ID);
    // Pi's ProviderConfig differs across the supported peer range, so cast only here.
    pi.registerProvider(XAI_PROVIDER_ID, providerConfig() as any);
  };

  const refreshCatalog = async (
    access: string,
    options: { forceRefresh: boolean; signal?: AbortSignal },
  ): Promise<{ selection: XaiCatalogSelection; isCurrent: boolean }> => {
    // Never coalesce across credentials: a forced login may switch accounts
    // while an older session refresh is still in flight.
    const generation = ++refreshGeneration;
    refreshAbortController?.abort();
    const controller = new AbortController();
    refreshAbortController = controller;
    const forwardAbort = () => controller.abort();
    options.signal?.addEventListener("abort", forwardAbort, { once: true });
    if (options.signal?.aborted) controller.abort();
    try {
      const selection = await selectXaiModelCatalog({
        credential: { access },
        forceRefresh: options.forceRefresh,
        signal: controller.signal,
        commitAllowed: () => generation === refreshGeneration && !controller.signal.aborted,
      });
      return {
        selection,
        isCurrent: generation === refreshGeneration && !controller.signal.aborted,
      };
    } finally {
      options.signal?.removeEventListener("abort", forwardAbort);
      if (refreshAbortController === controller) refreshAbortController = undefined;
    }
  };

  oauth = createXaiOAuth({
    getExistingCredentials: getGrokAuthCredentials,
    onLoginCredentials: async (credentials: OAuthCredentials, callbacks: OAuthLoginCallbacks) => {
      // A successful login can replace the account. Drop prior account-scoped
      // session authorization before performing other authenticated work.
      xaiUsage.reset();
      visionRouting.reset();
      const loginGeneration = ++loginCatalogGeneration;
      activeLoginRefreshes++;
      // Progress text is chosen here but reported only after the catalog state is
      // committed, so a failing notification cannot roll back a good catalog.
      let notice: string | undefined;
      try {
        const { selection, isCurrent } = await refreshCatalog(credentials.access, {
          forceRefresh: true,
          signal: callbacks.signal,
        });
        // Deferred refreshes cannot start while login catalog work is active.
        // If another login superseded this one, only the newest login may apply.
        if (loginGeneration !== loginCatalogGeneration || !isCurrent) return;
        applyCatalog(selection, true);
        deferredRetryAfter = selection.needsAuthenticatedRefresh ? Date.now() + 60_000 : 0;
        notice =
          selection.source === "remote"
            ? `Refreshed ${selection.models.length} OAuth-visible xAI model${selection.models.length === 1 ? "" : "s"}.`
            : "The authenticated xAI model catalog was unavailable; using the curated fallback.";
      } catch (error) {
        if (callbacks.signal?.aborted) throw error;
        if (loginGeneration === loginCatalogGeneration) {
          applyCatalog(curatedFallbackSelection(), true);
          deferredRetryAfter = Date.now() + 60_000;
          notice = "The authenticated xAI model catalog was unavailable; using the curated fallback.";
        }
      } finally {
        activeLoginRefreshes--;
      }
      if (notice !== undefined) {
        // Cosmetic, like the turn_end usage footer: a host UI failure must not fail
        // the completed login or disturb the applied entitlement snapshot.
        try {
          callbacks.onProgress?.(notice);
        } catch {
          // Ignored on purpose; the catalog above is already committed.
        }
      }
    },
  });

  const startupAuth = getStartupXaiCatalogAuth();
  const startupSelection = await selectXaiModelCatalog({
    credential: startupAuth.credential,
    refreshWhenCredentialsAvailable: startupAuth.needsRegistryRefresh,
    credentialChangedAt: startupAuth.credentialChangedAt,
  });
  applyCatalog(startupSelection, false);

  const refreshDeferredCatalog = async (ctx: ExtensionContext) => {
    if (activeLoginRefreshes > 0 || !needsSessionRefresh || Date.now() < deferredRetryAfter) return;
    const loginGenerationAtStart = loginCatalogGeneration;
    const lookupModel =
      ctx?.modelRegistry?.find?.(XAI_PROVIDER_ID, DEFAULT_XAI_MODEL) ||
      currentModels.map((model) => ctx?.modelRegistry?.find?.(XAI_PROVIDER_ID, model.id)).find(Boolean);
    if (!lookupModel || !ctx?.modelRegistry) {
      deferredRetryAfter = Date.now() + 5_000;
      return;
    }
    const auth = await resolveRegistryRequestAuth(
      ctx.modelRegistry,
      lookupModel,
      (ctx as ExtensionContext & PiContextExtras).modelRuntime,
    );
    const authorization = auth?.ok && typeof auth.headers?.Authorization === "string"
      ? auth.headers.Authorization
      : "";
    const access =
      (auth?.ok && typeof auth.apiKey === "string" && auth.apiKey) ||
      (authorization.toLowerCase().startsWith("bearer ")
        ? authorization.slice("bearer ".length)
        : "");
    if (activeLoginRefreshes > 0 || loginGenerationAtStart !== loginCatalogGeneration) return;
    if (!access) {
      deferredRetryAfter = Date.now() + 5_000;
      return;
    }
    try {
      // The bearer became available only after pi's lock-protected refresh;
      // revalidate entitlements instead of accepting a prior fresh cache.
      const { selection, isCurrent } = await refreshCatalog(access, { forceRefresh: true });
      if (isCurrent) {
        applyCatalog(selection, true);
        deferredRetryAfter = selection.needsAuthenticatedRefresh ? Date.now() + 60_000 : 0;
      }
    } catch {
      // A superseded older attempt must not shorten a newer transient
      // refresh's one-minute retry deadline.
      deferredRetryAfter = Math.max(deferredRetryAfter, Date.now() + 5_000);
    }
  };

  registerXaiTools(pi, visionRouting);
  const xaiVoice = registerXaiVoice(pi);
  const xaiTalk = registerXaiTalk(pi);

  if (typeof pi.on === "function") {
    // Active-tool accessors belong to the ExtensionAPI (`pi`), while models
    // and pi-managed credentials are supplied by the event/context payload.
    pi.on("session_start", async (_event, ctx) => {
      xaiUsage.reset(ctx);
      visionRouting.reset();
      xaiVoice.reset();
      xaiTalk.reset();
      await refreshDeferredCatalog(ctx);
      syncXaiToolsForModel(pi, ctx?.model, { resetNetworkTools: true });
    });
    pi.on("input", async (_event, ctx) => {
      xaiUsage.clearIfInactive(ctx);
      await refreshDeferredCatalog(ctx);
      const activeModel = ctx?.model;
      const entitled =
        typeof activeModel?.id === "string" &&
        currentModels.some((model) => model.id.toLowerCase() === activeModel.id.toLowerCase());
      if (activeModel?.provider !== XAI_PROVIDER_ID || entitled) return { action: "continue" };

      const replacement = currentModels
        .map((model) => ctx?.modelRegistry?.find?.(XAI_PROVIDER_ID, model.id))
        .find(Boolean);
      if (replacement && (await pi.setModel(replacement))) {
        ctx?.ui?.notify?.(
          `The refreshed xAI catalog no longer includes ${activeModel.id}; switched to ${replacement.id}.`,
          "warning",
        );
        return { action: "continue" };
      }
      ctx?.ui?.notify?.(
        `The refreshed xAI catalog no longer includes ${activeModel.id}, and no entitled xAI replacement is available.`,
        "error",
      );
      return { action: "handled" };
    });
    pi.on("model_select", (event, ctx) => {
      // Model changes invalidate account/model-scoped authorizations. Require
      // explicit opt-in again even when switching between two xAI models.
      xaiUsage.reset(ctx);
      visionRouting.reset();
      return syncXaiToolsForModel(pi, event?.model ?? ctx?.model);
    });
    pi.on("before_agent_start", async (_event, ctx) => {
      xaiUsage.clearIfInactive(ctx);
      await refreshDeferredCatalog(ctx);
      // ctx.model is a live getter: capture the selection before setModel replaces it.
      const selectedModel = ctx?.model;
      let activeModel = selectedModel;
      if (selectedModel?.provider !== XAI_PROVIDER_ID) visionRouting.reset();
      const selectedId = selectedModel?.id;
      const entitled =
        typeof selectedId === "string" &&
        currentModels.some((model) => model.id.toLowerCase() === selectedId.toLowerCase());
      if (selectedModel?.provider === XAI_PROVIDER_ID && !entitled) {
        const replacement = currentModels
          .map((model) => ctx?.modelRegistry?.find?.(XAI_PROVIDER_ID, model.id))
          .find(Boolean);
        if (replacement && (await pi.setModel(replacement))) {
          activeModel = replacement;
          ctx?.ui?.notify?.(
            `The refreshed xAI catalog no longer includes ${selectedModel.id}; switched to ${replacement.id}.`,
            "warning",
          );
        } else {
          ctx?.ui?.notify?.(
            `The refreshed xAI catalog no longer includes ${selectedModel.id}, and no entitled xAI replacement is available.`,
            "error",
          );
          // The provider transport also checks the active entitlement snapshot
          // and returns a local error before any network request.
        }
      }
      return syncXaiToolsForModel(pi, activeModel);
    });
    pi.on("turn_end", (_event, ctx) => {
      // Footer usage is cosmetic. Never delay pi's awaited turn lifecycle on
      // credential resolution or two bounded network requests.
      void xaiUsage.refreshStatus(ctx).catch(() => undefined);
    });
    pi.on("session_shutdown", (_event, ctx) => {
      xaiUsage.reset(ctx);
      visionRouting.reset();
      xaiVoice.reset();
      xaiTalk.reset();
    });
  }
}
