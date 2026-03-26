import { useCallback, useEffect, useRef, useState } from "react";

interface VoiceRecorderOptions {
  onTranscript?: (transcript: string) => void;
}

export function useVoiceRecorder({ onTranscript }: VoiceRecorderOptions): {
  isSupported: boolean;
  isRecording: boolean;
  startRecording: () => void;
  stopRecording: () => void;
} {
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const [isSupported, setIsSupported] = useState(true);
  const [isRecording, setIsRecording] = useState(false);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
      return undefined;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "zh-CN";

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();

      if (transcript) {
        onTranscript?.(transcript);
      }
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognition.onerror = () => {
      setIsRecording(false);
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.abort?.();
      recognitionRef.current = null;
    };
  }, [onTranscript]);

  const startRecording = useCallback(() => {
    if (!recognitionRef.current || isRecording) {
      return;
    }

    setIsRecording(true);
    recognitionRef.current.start();
  }, [isRecording]);

  const stopRecording = useCallback(() => {
    if (!recognitionRef.current) {
      return;
    }

    recognitionRef.current.stop();
    setIsRecording(false);
  }, []);

  return {
    isSupported,
    isRecording,
    startRecording,
    stopRecording,
  };
}
