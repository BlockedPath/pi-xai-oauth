import type { PiCommandContextView, PiKeybindingsView } from "../pi-host";

/** How often an open voice overlay repaints its timer and level meter. */
export const VOICE_RENDER_INTERVAL_MS = 250;

const LEVEL_BARS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"] as const;

/** One block character for a microphone level in [0, 1]. */
export function voiceLevelBar(level: number): string {
  return LEVEL_BARS[Math.min(LEVEL_BARS.length - 1, Math.floor(level * LEVEL_BARS.length))];
}

/** `m:ss` for a non-negative duration in milliseconds. */
export function formatVoiceElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function matchesBinding(data: string, keybindings: PiKeybindingsView | undefined, binding: string): boolean {
  try {
    return keybindings?.matches?.(data, binding) === true;
  } catch {
    return false;
  }
}

/** Enter, or whatever Pi binds to `tui.select.confirm`. */
export function isVoiceConfirmKey(data: string, keybindings: PiKeybindingsView | undefined): boolean {
  return data === "\r" || data === "\n" || matchesBinding(data, keybindings, "tui.select.confirm");
}

/** Esc or Ctrl+C, or whatever Pi binds to `tui.select.cancel`. */
export function isVoiceCancelKey(data: string, keybindings: PiKeybindingsView | undefined): boolean {
  return data === "\x1b" || data === "\x03" || matchesBinding(data, keybindings, "tui.select.cancel");
}

/** Whether this context can show a live voice overlay rather than a select dialog. */
export function supportsVoiceOverlay(ctx: PiCommandContextView): boolean {
  return ctx.mode === "tui" && typeof ctx.ui.custom === "function";
}

/**
 * Open a repainting voice overlay that closes when `outcome` settles. The
 * first line is painted as the accent, the last as muted hint text.
 */
export function openVoiceOverlay<T>(
  ctx: PiCommandContextView,
  options: {
    outcome: Promise<T>;
    render: (width: number) => string[];
    handleInput: (data: string, keybindings: PiKeybindingsView | undefined) => void;
    dispose: () => void;
  },
): Promise<T> {
  if (!ctx.ui.custom) return Promise.reject(new Error("Pi overlays are unavailable."));
  return ctx.ui.custom<T>((tui, theme, keybindings, done) => {
    const timer = setInterval(() => tui?.requestRender?.(), VOICE_RENDER_INTERVAL_MS);
    timer.unref?.();
    void options.outcome.then((result) => {
      clearInterval(timer);
      done(result);
    });
    const paint = (role: string, text: string) => {
      try {
        return theme?.fg?.(role, text) ?? text;
      } catch {
        return text;
      }
    };
    return {
      render(width: number) {
        const lines = options.render(width);
        return lines.map((line, index) =>
          paint(index === 0 ? "accent" : index === lines.length - 1 ? "muted" : "text", line));
      },
      invalidate() {},
      handleInput(data: string) {
        options.handleInput(data, keybindings);
        tui?.requestRender?.();
      },
      dispose() {
        clearInterval(timer);
        options.dispose();
      },
    };
  });
}

/** Show a select dialog that Pi dismisses as soon as `outcome` settles some other way. */
export async function selectUntilSettled(
  ctx: PiCommandContextView,
  outcome: Promise<unknown>,
  title: string,
  choices: string[],
): Promise<string | undefined> {
  const dialog = new AbortController();
  void outcome.then(() => dialog.abort());
  return ctx.ui.select(title, choices, { signal: dialog.signal });
}

/**
 * Append text to Pi's editor draft, joined to existing text by `separator`
 * unless the draft already ends in whitespace. The TUI pastes at the cursor;
 * Pi's RPC host cannot read the client's draft, so there it sets the text.
 */
export function insertVoiceText(ctx: PiCommandContextView, text: string, separator: string): void {
  let current = "";
  try {
    const value = ctx.ui.getEditorText?.();
    if (typeof value === "string") current = value;
  } catch {
    current = "";
  }
  const fragment = current && !/\s$/.test(current) ? `${separator}${text}` : text;
  if (ctx.mode === "tui" && typeof ctx.ui.pasteToEditor === "function") {
    ctx.ui.pasteToEditor(fragment);
    return;
  }
  ctx.ui.setEditorText(`${current}${fragment}`);
}
