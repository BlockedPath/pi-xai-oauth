/**
 * Collects a streamed Responses call into the object a non-streaming call
 * would have returned.
 *
 * Callers that only want the final result still stream, because Pi drops a
 * request that receives no bytes for its HTTP idle timeout (5 minutes by
 * default), and a research call answers only once it has finished.
 */

import { streamBoundedBody } from "../bounded-body";
import { cancellationError } from "../abort";

/** Bounds and fixed errors for one collected stream; no error may carry response text. */
export interface StreamedResponseOptions {
  /** Largest single event, and the most finished output held, in characters. */
  maxRetainedChars: number;
  /** Most bytes accepted over the whole stream. */
  maxTotalBytes: number;
  signal: AbortSignal;
  overflowError: () => Error;
  /** A malformed event, or a stream that ended before its final event. */
  invalidError: () => Error;
  /** xAI reported a failure; `detail` is raw and only for classification. */
  failureError: (detail: string) => Error;
}

/** Whether the server answered with server-sent events rather than plain JSON. */
export function isEventStream(response: Response): boolean {
  const mime = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  return mime === "text/event-stream";
}

function failureDetail(event: any): string {
  const error = event.response?.error ?? event.error ?? event;
  return [error?.code, error?.message].filter((part) => typeof part === "string").join(": ");
}

/**
 * Read server-sent Responses events until the final one and return its response.
 *
 * @throws The matching error from `options`, or the signal's reason when it aborts.
 */
export async function collectStreamedResponse(
  response: Response,
  options: StreamedResponseOptions,
): Promise<any> {
  const { maxRetainedChars, overflowError, invalidError, failureError, signal } = options;
  if (!response.body) throw invalidError();

  const decoder = new TextDecoder();
  const finishedItems: Array<{ index: number; item: unknown }> = [];
  let finishedChars = 0;
  let result: any;
  let partialLine = "";
  let eventData: string[] = [];
  let eventChars = 0;

  const handleEvent = () => {
    if (eventData.length === 0) return;
    const data = eventData.join("\n");
    eventData = [];
    eventChars = 0;
    if (data === "[DONE]") return;
    let event: any;
    try {
      event = JSON.parse(data);
    } catch {
      // V8's SyntaxError quotes the event, so never rethrow it.
      throw invalidError();
    }
    switch (event?.type) {
      case "response.output_item.done":
        finishedChars += data.length;
        if (finishedChars > maxRetainedChars) throw overflowError();
        finishedItems.push({ index: Number(event.output_index) || 0, item: event.item });
        return;
      case "response.completed":
      case "response.incomplete":
        if (!event.response || typeof event.response !== "object") throw invalidError();
        result = event.response;
        return;
      case "response.failed":
      case "error":
        throw failureError(failureDetail(event));
    }
  };

  const handleLine = (rawLine: string) => {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line === "") {
      handleEvent();
      return;
    }
    // The payload repeats its type, so `event:`, `id:` and comment lines add nothing.
    if (!line.startsWith("data:")) return;
    const data = line.slice(line[5] === " " ? 6 : 5);
    eventChars += data.length;
    if (eventChars > maxRetainedChars) throw overflowError();
    eventData.push(data);
  };

  /** Handle every complete line; returns true once the final event has arrived. */
  const handleText = (text: string): boolean => {
    let start = 0;
    let end = text.indexOf("\n");
    while (end !== -1) {
      const line = partialLine + text.slice(start, end);
      partialLine = "";
      handleLine(line);
      if (result) return true;
      start = end + 1;
      end = text.indexOf("\n", start);
    }
    partialLine += text.slice(start);
    if (partialLine.length > maxRetainedChars) throw overflowError();
    return false;
  };

  await streamBoundedBody(
    response.body,
    { maxBytes: options.maxTotalBytes, overflowError, signal },
    () => signal.reason ?? cancellationError(),
    (chunk) => handleText(decoder.decode(chunk, { stream: true })),
  );
  // Accept a final event whose closing blank line was cut off.
  if (!result) {
    handleText(`${decoder.decode()}\n\n`);
  }
  if (!result) throw invalidError();

  // The final event normally repeats the whole output; rebuild it when it does not.
  if ((!Array.isArray(result.output) || result.output.length === 0) && finishedItems.length > 0) {
    finishedItems.sort((left, right) => left.index - right.index);
    return { ...result, output: finishedItems.map(({ item }) => item) };
  }
  return result;
}
