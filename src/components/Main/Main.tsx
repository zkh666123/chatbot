import { lazy, Suspense } from "react";

import { assets } from "../../assets/assets";
import { useChatStore } from "../../store/chatStore";
import "./Main.css";

const MessageList = lazy(() => import("../Chat/MessageList"));
const ChatBox = lazy(() => import("../Chat/ChatBox"));

const PROMPT_CARDS = [
  "建议一些即将自驾游时可去的风景点",
  "简要总结一下“城市规划”这个概念",
  "为我们的团队拓展活动集思广益",
  "提升以下代码的可读性",
];

const Main = () => {
  const messages = useChatStore((state) => state.messages);
  const onSent = useChatStore((state) => state.onSent);
  const input = useChatStore((state) => state.input);
  const setInput = useChatStore((state) => state.setInput);
  const loading = useChatStore((state) => state.loading);
  const stopGenerating = useChatStore((state) => state.stopGenerating);
  const syncVoiceTranscript = useChatStore((state) => state.syncVoiceTranscript);
  const inputChannel = useChatStore((state) => state.inputChannel);
  const setRecentPrompt = useChatStore((state) => state.setRecentPrompt);

  return (
    <div className="main">
      <div className="nav">
        <p>yuanAI</p>
        <img src={assets.user_icon} alt="user" />
      </div>

      <div className="main-container">
        {messages.length === 0 ? (
          <div className="cards">
            {PROMPT_CARDS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="card"
                onClick={() => {
                  setRecentPrompt(prompt);
                  void onSent(prompt);
                }}
              >
                <p>{prompt}</p>
              </button>
            ))}
          </div>
        ) : null}

        <Suspense fallback={<div className="module-loading">Loading messages...</div>}>
          <MessageList messages={messages} isStreaming={loading} />
        </Suspense>

        <div className="main-bottom">
          <Suspense fallback={<div className="module-loading">Loading chat box...</div>}>
            <ChatBox
              input={input}
              setInput={setInput}
              onSend={() => {
                void onSent();
              }}
              onStop={stopGenerating}
              loading={loading}
              onVoiceTranscript={syncVoiceTranscript}
              inputChannel={inputChannel}
            />
          </Suspense>
          <p className="bottom-info">
            yuanAI 可能显示不准确的信息，请务必仔细核查回复内容。
          </p>
        </div>
      </div>
    </div>
  );
};

export default Main;
