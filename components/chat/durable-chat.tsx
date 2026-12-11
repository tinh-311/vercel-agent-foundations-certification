"use client";

import type { ReactNode } from "react";
import { ChatPanel } from "@/components/chat/chat-panel";
import type { ToolPartLike } from "@/components/chat/tool-status";
import { Spinner } from "@/components/ui/spinner";
import { useDurableChat, useStoredChat } from "@/hooks/use-durable-chat";

interface DurableChatProps {
  api: string;
  storageKey: string;
  placeholder: string;
  emptyTitle: string;
  emptyDescription: string;
  suggestions: string[];
  renderToolPart: (part: ToolPartLike, key: string) => ReactNode;
}

type Initial = NonNullable<ReturnType<typeof useStoredChat>>;

function Session({
  initial,
  api,
  storageKey,
  ...panel
}: DurableChatProps & { initial: Initial }) {
  const chat = useDurableChat({ api, storageKey, initial });
  return (
    <ChatPanel
      messages={chat.messages}
      status={chat.status}
      error={chat.error}
      onSend={(text) => chat.sendMessage({ text })}
      onStop={chat.stop}
      onReset={chat.reset}
      {...panel}
    />
  );
}

/** A resumable workflow chat: restores saved state after mount, then renders. */
export function DurableChat(props: DurableChatProps) {
  const initial = useStoredChat(props.storageKey);
  if (!initial) {
    return (
      <div className="flex h-full items-center justify-center" role="status" aria-label="Loading chat">
        <Spinner />
      </div>
    );
  }
  return <Session initial={initial} {...props} />;
}
