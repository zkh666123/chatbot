import { assets } from "../../assets/assets";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder";

interface VoiceRecorderProps {
  onTranscript: (transcript: string) => void;
  disabled?: boolean;
}

const VoiceRecorder = ({ onTranscript, disabled = false }: VoiceRecorderProps) => {
  const { isSupported, isRecording, startRecording, stopRecording } =
    useVoiceRecorder({
      onTranscript,
    });

  if (!isSupported) {
    return null;
  }

  return (
    <button
      type="button"
      className={`voice-btn ${isRecording ? "recording" : ""}`}
      onClick={isRecording ? stopRecording : startRecording}
      disabled={disabled}
      aria-label="voice-input"
    >
      <img src={assets.mic_icon} alt="mic" />
    </button>
  );
};

export default VoiceRecorder;
