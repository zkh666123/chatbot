import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { VariableSizeList } from "react-window";

import { assets } from "../../assets/assets";
import type { ChatMessage } from "../../types/chat";
import "./MessageList.css";

function estimateRowHeight(content: string): number {
  const lineCount = Math.max(1, Math.ceil((content || "").length / 34));
  return Math.max(78, 30 + lineCount * 22);
}

interface RowData {
  messages: ChatMessage[];
}

interface MessageRowProps {
  index: number;
  style: CSSProperties;
  data: RowData;
}

const MessageRow = ({ index, style, data }: MessageRowProps) => {
  const message = data.messages[index];
  const isUser = message.role === "user";

  return (
    <div style={style} className="message-row-wrapper">
      <div className={`message-row ${isUser ? "user" : "assistant"}`}>
        <img
          src={isUser ? assets.user_icon : assets.gemini_icon}
          alt={isUser ? "user" : "assistant"}
        />
        <div className="bubble">
          <p>{message.content || (message.streaming ? "..." : "")}</p>
          {message.streaming ? <span className="typing-dot">Generating...</span> : null}
        </div>
      </div>
    </div>
  );
};

interface MessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
}

const MessageList = ({ messages, isStreaming }: MessageListProps) => {
  const listRef = useRef<VariableSizeList<RowData> | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(420);
  const [autoFollow, setAutoFollow] = useState(true);

  useEffect(() => {
    const updateHeight = () => {
      if (!wrapperRef.current) {
        return;
      }

      setHeight(wrapperRef.current.clientHeight);
    };

    updateHeight();
    window.addEventListener("resize", updateHeight);

    return () => {
      window.removeEventListener("resize", updateHeight);
    };
  }, []);

  useEffect(() => {
    if (!autoFollow || messages.length === 0) {
      return;
    }

    listRef.current?.scrollToItem(messages.length - 1, "end");
  }, [messages, autoFollow]);

  const rowHeights = useMemo(
    () => messages.map((message) => estimateRowHeight(message.content)),
    [messages],
  );

  const getItemSize = (index: number) => rowHeights[index] || 82;

  const onListScroll = () => {
    const outer = (listRef.current as unknown as { _outerRef?: HTMLDivElement })?._outerRef;

    if (!outer) {
      return;
    }

    const distanceToBottom =
      outer.scrollHeight - outer.scrollTop - outer.clientHeight;
    setAutoFollow(distanceToBottom < 64);
  };

  if (messages.length === 0) {
    return (
      <div className="message-empty" ref={wrapperRef}>
        <p className="message-empty-title">hello, yuan</p>
        <p>How can I help you today?</p>
      </div>
    );
  }

  return (
    <div className="message-list-wrapper" ref={wrapperRef}>
      <VariableSizeList
        ref={listRef}
        className="message-list"
        height={height}
        itemCount={messages.length}
        itemData={{ messages }}
        itemSize={getItemSize}
        width="100%"
        onScroll={onListScroll}
      >
        {MessageRow}
      </VariableSizeList>
      {!autoFollow && isStreaming ? (
        <button
          className="jump-latest-btn"
          type="button"
          onClick={() => {
            setAutoFollow(true);
            listRef.current?.scrollToItem(messages.length - 1, "end");
          }}
        >
          Jump to latest
        </button>
      ) : null}
    </div>
  );
};

export default MessageList;
