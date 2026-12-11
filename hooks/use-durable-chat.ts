"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import type { UIMessage } from "ai";
import { useEffect, useMemo, useState } from "react";
import { RUN_ID_HEADER } from "@/lib/chat-routes-shared";

interface Stored {
  messages: UIMessage[];
  /** Run id of a response that had not finished when the page went away. */
  runId: string | null;
}

const runKey = (key: string) => `${key}:run`;

function load(key: string): Stored {
  let messages: UIMessage[] = [];
  let runId: string | null = null;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(parsed)) messages = parsed;
    runId = localStorage.getItem(runKey(key));
  } catch {
    /* ignore corrupt/unavailable storage */
  }
  return { messages, runId };
}

function setItem(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage full/unavailable: chat still works, just not restorable */
  }
}

/** Reads persisted chat state after mount (avoids hydration mismatches). */
export function useStoredChat(key: string): Stored | null {
  const [stored, setStored] = useState<Stored | null>(null);
  useEffect(() => setStored(load(key)), [key]);
  return stored;
}

/**
 * useChat over a resumable workflow stream. The messages and the in-flight
 * run id are kept in localStorage so a refresh restores the conversation and
 * reconnects to the same run instead of starting a new one.
 */
export function useDurableChat({
  api,
  storageKey,
  initial,
}: {
  api: string;
  storageKey: string;
  initial: Stored;
}) {
  const transport = useMemo(
    () =>
      new WorkflowChatTransport({
        api,
        maxConsecutiveErrors: 5,
        onChatSendMessage: (response) => {
          setItem(runKey(storageKey), response.headers.get(RUN_ID_HEADER));
        },
        onChatEnd: () => setItem(runKey(storageKey), null),
      }),
    [api, storageKey],
  );

  const chat = useChat({
    // The reconnect URL is `${api}/${id}/stream`, so resume with the run id.
    id: initial.runId ?? storageKey,
    messages: initial.messages,
    transport,
    resume: initial.runId !== null,
  });

  const { messages, status, error } = chat;

  useEffect(() => {
    // Persist at rest (and right after submit); not on every streamed chunk.
    if (status === "ready" || status === "submitted") {
      setItem(storageKey, JSON.stringify(messages));
    }
  }, [messages, status, storageKey]);

  useEffect(() => {
    if (error) setItem(runKey(storageKey), null);
  }, [error, storageKey]);

  const reset = () => {
    chat.stop();
    setItem(storageKey, null);
    setItem(runKey(storageKey), null);
    chat.setMessages([]);
  };

  return { ...chat, reset };
}
