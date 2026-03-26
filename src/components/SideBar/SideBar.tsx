import { useState } from "react";

import { assets } from "../../assets/assets";
import { useChatStore } from "../../store/chatStore";
import "./SideBard.css";

const SideBar = () => {
  const [extended, setExtended] = useState(true);
  const onSent = useChatStore((state) => state.onSent);
  const prevPrompt = useChatStore((state) => state.prevPrompt);
  const setRecentPrompt = useChatStore((state) => state.setRecentPrompt);
  const newChat = useChatStore((state) => state.newChat);
  const deletePromptByIndex = useChatStore((state) => state.deletePromptByIndex);

  const loadPrompt = async (prompt: string) => {
    setRecentPrompt(prompt);
    await onSent(prompt);
  };

  return (
    <div className="sidebar">
      <div className="top">
        <img
          className="menu"
          src={assets.menu_icon}
          alt="menu"
          onClick={() => setExtended(!extended)}
        />
        <div onClick={() => newChat()} className="new-chat">
          <img src={assets.plus_icon} alt="new-chat" />
          {extended ? <p>New Chat</p> : null}
        </div>
        {extended ? (
          <div className="recent">
            <p className="recent-title">Recent</p>
            {prevPrompt.map((item, index) => (
              <div
                key={item}
                onClick={() => {
                  void loadPrompt(item);
                }}
                onDoubleClick={() => deletePromptByIndex(index)}
                className="recent-entry"
              >
                <img src={assets.message_icon} alt="message" />
                <p>{item.slice(0, 18)}...</p>
                <img
                  src={assets.trash}
                  onClick={(event) => {
                    event.stopPropagation();
                    deletePromptByIndex(index);
                  }}
                  alt="delete"
                />
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div className="bottom">
        <div className="bottom-item recent-entry">
          <img src={assets.question_icon} alt="help" />
          {extended ? <p>Help</p> : null}
        </div>
        <div className="bottom-item recent-entry">
          <img src={assets.history_icon} alt="activity" />
          {extended ? <p>Activity</p> : null}
        </div>
        <div className="bottom-item recent-entry">
          <img src={assets.setting_icon} alt="settings" />
          {extended ? <p>Setting</p> : null}
        </div>
      </div>
    </div>
  );
};

export default SideBar;
