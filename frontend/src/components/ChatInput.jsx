import { useEffect, useMemo, useRef, useState } from "react";
import axiosInstance from "../api/axios";
import toast from "react-hot-toast";
import { FiMic, FiPaperclip, FiSend, FiSmile, FiSquare, FiX } from "react-icons/fi";

const emojis = ["😀", "😂", "😍", "👍", "🙏", "🎉", "❤️", "🔥", "😢", "😮", "✅", "💯"];

export default function ChatInput({ sendMessage, onTyping, replyTo, onCancelReply, mentionUsers = [] }) {
  const [message, setMessage] = useState("");
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [recording, setRecording] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentions, setMentions] = useState([]);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSubmit = async () => {
    if (!message.trim() && !file) return;

    if (file) {
      setUploading(true);

      try {
        const formData = new FormData();
        formData.append("file", file);

        const res = await axiosInstance.post("/messages/upload", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        const uploaded = res.data.file;

        sendMessage({ text: message, attachments: [uploaded], replyTo: replyTo?._id, mentions });
      } catch (error) {
        console.log(error);
        toast.error("Upload failed");
      } finally {
        setUploading(false);
        setFile(null);
        setMessage("");
      }

      return;
    }

    sendMessage({ text: message, replyTo: replyTo?._id, mentions });
    setMessage("");
    setMentions([]);
    onCancelReply?.();
    onTyping?.(false);
  };

  const uploadVoice = async (blob) => {
    try {
      setUploading(true);
      const data = new FormData();
      data.append("file", new File([blob], `voice-${Date.now()}.webm`, { type: "audio/webm" }));
      const response = await axiosInstance.post("/messages/upload", data);
      sendMessage({ text: "", attachments: [response.data.file], replyTo: replyTo?._id, mentions });
      onCancelReply?.();
    } catch (error) {
      toast.error(error.response?.data?.message || "Voice message failed");
    } finally {
      setUploading(false);
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (!chunksRef.current.length) {
          toast.error("No audio recorded");
          return;
        }
        uploadVoice(new Blob(chunksRef.current, { type: "audio/webm" }));
      };
      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
    } catch {
      toast.error("Microphone permission is required");
    }
  };

  const matchingMentions = mentionQuery
    ? mentionUsers.filter((user) => user.name?.toLowerCase().includes(mentionQuery.toLowerCase())).slice(0, 5)
    : [];

  const selectMention = (user) => {
    setMessage((current) => current.replace(/@\w*$/, `@${user.name} `));
    setMentions((current) => current.includes(user._id) ? current : [...current, user._id]);
    setMentionQuery("");
  };

  return (
    <div className="composer-wrap px-2 pb-3 pt-2 sm:px-6 sm:pb-5">
      {replyTo && (
        <div className="mx-auto mb-3 flex max-w-5xl items-center justify-between rounded-xl border-l-4 border-blue-500 bg-white/5 px-4 py-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-blue-300">
              Replying to {replyTo.sender?.name || "message"}
            </div>
            <div className="truncate text-sm text-slate-300">{replyTo.text || "Attachment"}</div>
          </div>
          <button type="button" onClick={onCancelReply} aria-label="Cancel reply">
            <FiX />
          </button>
        </div>
      )}

      {file && (
        <div className="mx-auto mb-3 flex max-w-5xl items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-800">
            {file.type.startsWith("image") ? (
              <img src={previewUrl} alt="preview" className="object-cover w-full h-full" />
            ) : file.type.startsWith("video") ? (
              <video src={previewUrl} className="object-cover w-full h-full" />
            ) : (
              <div className="px-2 text-xs text-slate-300">{file.name}</div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="mb-1 truncate text-sm font-medium text-slate-100">{file.name}</div>
            <div className="text-xs text-slate-400">{Math.round(file.size / 1024)} KB</div>
          </div>

          <div>
            <button className="h-9 w-9 rounded-full border border-white/10 text-slate-300 hover:bg-white/10" onClick={() => setFile(null)} aria-label="Remove attachment">
              <FiX className="mx-auto" />
            </button>
          </div>
        </div>
      )}

      <div className="floating-composer mx-auto flex max-w-5xl items-center gap-1.5 rounded-2xl p-2 sm:gap-3">
        {matchingMentions.length > 0 && (
          <div className="theme-popover absolute bottom-20 left-1/2 z-50 w-64 -translate-x-1/2 rounded-xl border p-2 shadow-xl">
            {matchingMentions.map((user) => (
              <button key={user._id} type="button" onClick={() => selectMention(user)} className="conversation-row w-full rounded-lg px-3 py-2 text-left text-sm">
                @{user.name}
              </button>
            ))}
          </div>
        )}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowEmojis((open) => !open)}
            className="theme-soft grid h-10 w-10 place-items-center rounded-xl sm:h-11 sm:w-11"
            aria-label="Open emoji picker"
          >
            <FiSmile />
          </button>
          {showEmojis && (
            <div className="theme-popover absolute bottom-14 left-0 z-40 grid w-52 grid-cols-6 gap-1 rounded-xl border p-2 shadow-2xl">
              {emojis.map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  onClick={() => {
                    setMessage((value) => value + emoji);
                    setShowEmojis(false);
                  }}
                  className="rounded p-1.5 text-xl hover:bg-white/10"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        <label className="theme-soft grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl sm:h-11 sm:w-11" title="Attach file">
          <input
            type="file"
            accept="image/*,video/*"
            onChange={(e) => setFile(e.target.files[0] || null)}
            className="hidden"
          />
          <FiPaperclip />
        </label>

        <input
          type="text"
          placeholder="Type a message"
          className="theme-field h-10 min-w-0 flex-1 rounded-xl px-3 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/15 sm:h-11 sm:px-4"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            onTyping?.(Boolean(e.target.value));
            const match = e.target.value.match(/@([\w]*)$/);
            setMentionQuery(match?.[1] || "");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
        />

        <button
          type="button"
          onClick={toggleRecording}
          disabled={uploading}
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl sm:h-11 sm:w-11 ${
            recording ? "animate-pulse bg-red-600 text-white" : "theme-soft"
          }`}
          aria-label={recording ? "Stop recording" : "Record voice message"}
        >
          {recording ? <FiSquare /> : <FiMic />}
        </button>

        <button
          onClick={handleSubmit}
          disabled={uploading}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60 sm:h-11 sm:px-4"
        >
          <FiSend />
          <span className="hidden sm:inline">{uploading ? "Sending" : "Send"}</span>
        </button>
      </div>
    </div>
  );
}
