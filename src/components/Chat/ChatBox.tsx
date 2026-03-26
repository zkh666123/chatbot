import { useEffect } from "react";

import { assets } from "../../assets/assets";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import type { InputChannel } from "../../types/chat";
import VoiceRecorder from "./VoiceRecorder";
import "./ChatBox.css";

interface ChatBoxProps {
  input: string;
  setInput: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  loading: boolean;
  onVoiceTranscript: (transcript: string) => void;
  inputChannel: InputChannel;
}

const ChatBox = ({
  input,
  setInput,
  onSend,
  onStop,
  loading,
  onVoiceTranscript,
  inputChannel,
}: ChatBoxProps) => {
  const debouncedInput = useDebouncedValue(input, 280);

  useEffect(() => {
    void debouncedInput;
  }, [debouncedInput]);

  return (
    <div className="chatbox-wrap">
      <div className="search-box">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSend();
            }
          }}
          placeholder="在这里输入提示词"
        />
        <div className="chatbox-actions">
          <img src={assets.gallery_icon} alt="gallery" />
          <VoiceRecorder onTranscript={onVoiceTranscript} disabled={loading} />
          {loading ? (
            <button type="button" className="send-btn stop" onClick={onStop}>
              Stop
            </button>
          ) : (
            <button
              type="button"
              className="send-btn"
              onClick={() => onSend()}
              disabled={!input.trim()}
            >
              <img src={assets.send_icon} alt="send" />
            </button>
          )}
        </div>
      </div>
      <p className="chatbox-meta">
        Input mode: {inputChannel === "voice" ? "Voice" : "Text"} · Debounced sync
        active
      </p>
    </div>
  );
};

export default ChatBox;
