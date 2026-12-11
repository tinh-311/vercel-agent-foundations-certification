"use client";

import type { ChatStatus, UIMessage } from "ai";
import { RotateCcw } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { type ToolPartLike, ToolProblem } from "./tool-status";

interface ChatPanelProps {
  messages: UIMessage[];
  status: ChatStatus;
  error?: Error;
  onSend: (text: string) => void;
  onStop: () => void;
  onReset: () => void;
  placeholder: string;
  emptyTitle: string;
  emptyDescription: string;
  suggestions?: string[];
  renderToolPart: (part: ToolPartLike, key: string) => ReactNode;
}

export function ChatPanel({
  messages,
  status,
  error,
  onSend,
  onStop,
  onReset,
  placeholder,
  emptyTitle,
  emptyDescription,
  suggestions,
  renderToolPart,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const busy = status === "submitted" || status === "streaming";

  const send = (text: string) => {
    const value = text.trim();
    if (!value || busy) return;
    onSend(value);
    setInput("");
  };

  const handleSubmit = (message: PromptInputMessage) => send(message.text);

  const last = messages[messages.length - 1];
  const waitingForFirstPart =
    status === "submitted" || (status === "streaming" && last?.role === "user");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1">
        <ConversationContent>
          {messages.length === 0 ? (
            <ConversationEmptyState
              title={emptyTitle}
              description={emptyDescription}
            />
          ) : (
            messages.map((message) => (
              <Message from={message.role} key={message.id}>
                <MessageContent>
                  {message.parts.map((part, i) => {
                    const key = `${message.id}-${i}`;
                    if (part.type === "text") {
                      return part.text ? (
                        <MessageResponse key={key}>{part.text}</MessageResponse>
                      ) : null;
                    }
                    if (part.type.startsWith("tool-")) {
                      return renderToolPart(part as ToolPartLike, key);
                    }
                    return null;
                  })}
                </MessageContent>
              </Message>
            ))
          )}
          {waitingForFirstPart && (
            <div
              role="status"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Spinner /> Thinking…
            </div>
          )}
          {(error || (status === "ready" && last?.role === "user")) && (
            <ToolProblem message="Something went wrong reaching the assistant. Please try again in a moment." />
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="flex flex-col gap-2 border-t p-3">
        {messages.length === 0 && suggestions && suggestions.length > 0 && (
          <Suggestions aria-label="Suggested questions">
            {suggestions.map((s) => (
              <Suggestion key={s} suggestion={s} onClick={send} disabled={busy} />
            ))}
          </Suggestions>
        )}
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              value={input}
              onChange={(e) => setInput(e.currentTarget.value)}
              placeholder={placeholder}
              aria-label={placeholder}
            />
          </PromptInputBody>
          <PromptInputFooter>
            <PromptInputTools>
              {messages.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onReset}
                  className="text-muted-foreground"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  New chat
                </Button>
              )}
            </PromptInputTools>
            <PromptInputSubmit
              status={status}
              onStop={onStop}
              disabled={!busy && !input.trim()}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
