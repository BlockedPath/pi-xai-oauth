/**
 * Minimal structural views of the Pi host surfaces this extension calls.
 *
 * They are narrower than Pi's own exported types: they name only what this
 * code calls, so helpers can be exercised with small test doubles and stay
 * valid across the supported peer range. Command and shortcut handlers receive
 * Pi's context through one cast at the `registerCommand`/`registerShortcut`
 * boundary; everything behind that boundary is typed against these views.
 * Prefer Pi's own types where they already fit (event handlers use
 * `ExtensionContext` directly).
 */

/**
 * Context fields some Pi builds supply beyond the typed `ExtensionContext`;
 * read them defensively and never assume they exist.
 */
export interface PiContextExtras {
  modelRuntime?: unknown;
}

export type PiNotifyLevel = "info" | "warning" | "error";

/** Pi's keybinding manager, as far as overlays use it. */
export interface PiKeybindingsView {
  matches?(data: string, keybinding: string): boolean;
}

/** Pi's TUI handle, as far as overlays use it. */
export interface PiTuiView {
  requestRender?(): void;
}

/** Pi's theme, as far as overlays use it. */
export interface PiThemeView {
  fg?(role: string, text: string): string;
}

/** The component an extension overlay returns from `ui.custom`. */
export interface PiOverlayComponent {
  render(width: number): string[];
  invalidate(): void;
  handleInput(data: string): void;
  dispose(): void;
}

/** Pi's extension UI context, limited to the calls this extension makes. */
export interface PiUiView {
  notify(message: string, type?: PiNotifyLevel): void;
  select(title: string, options: string[], opts?: { signal?: AbortSignal }): Promise<string | undefined>;
  custom?<T>(
    factory: (
      tui: PiTuiView | undefined,
      theme: PiThemeView | undefined,
      keybindings: PiKeybindingsView | undefined,
      done: (result: T) => void,
    ) => PiOverlayComponent,
  ): Promise<T>;
  getEditorText?(): string;
  pasteToEditor?(text: string): void;
  setEditorText(text: string): void;
}

/** Pi's session manager, limited to reading the current branch. */
export interface PiSessionManagerView {
  getBranch?(): unknown;
}

/** Pi's command/shortcut context, limited to the fields this extension reads. */
export interface PiCommandContextView {
  mode?: string;
  hasUI?: boolean;
  ui: PiUiView;
  sessionManager?: PiSessionManagerView;
}

/** A Pi registry model, limited to its identity. */
export interface PiModelView {
  id: string;
  provider: string;
}

/** Request auth as Pi's registry resolves it; check `ok` before the credential fields. */
export interface PiRequestAuth {
  ok: boolean;
  apiKey?: string;
  headers?: Record<string, string | null | undefined>;
  error?: string;
}

/** What `getAuth`/`getProviderAuth` resolve to; `auth` is missing without a credential. */
export interface PiAuthResolution {
  auth?: { apiKey?: string; headers?: Record<string, string | null | undefined> };
}

/** The runtime surface some Pi builds expose for resolving auth directly. */
export interface PiAuthRuntimeView {
  getAuth(target: unknown): Promise<PiAuthResolution | undefined>;
}

/**
 * Pi's model registry, limited to the calls this extension makes. Every member
 * is optional because the set differs across the supported peer range; probe
 * before calling.
 */
export interface PiModelRegistryView {
  find?(provider: string, modelId: string): PiModelView | undefined;
  isUsingOAuth?(model: PiModelView): boolean;
  getApiKeyAndHeaders?(model: PiModelView): Promise<PiRequestAuth>;
  getProviderAuth?(provider: string): Promise<PiAuthResolution | undefined>;
  getProviderAuthStatus?(provider: string): { configured?: boolean; source?: string } | undefined;
  /** Pi 0.80 credential storage; later builds keep it private. */
  authStorage?: { get?(provider: string): unknown };
}

/** The context fields used to resolve an xAI credential. */
export interface PiCredentialContextView extends PiContextExtras {
  model?: { id?: string; provider?: string };
  modelRegistry?: PiModelRegistryView;
  apiKey?: string;
}
