import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../src/context/AuthContext";
import socket from "../src/socket";
import axiosInstance from "../src/api/axios";
import toast from "react-hot-toast";

import Sidebar from "../src/components/Sidebar";
import ChatInput from "../src/components/ChatInput";
import MessageBubble from "../src/components/MessageBubble";
import ForwardModal from "../src/components/ForwardModal";
import {
  FiAlertCircle,
  FiMenu,
  FiPhone,
  FiRefreshCw,
  FiVideo,
} from "react-icons/fi";
import { useCall } from "../src/context/CallContext";

export default function PrivateChat() {
  const { id: conversationId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { startCall } = useCall();
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [otherUser, setOtherUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showSidebar, setShowSidebar] = useState(false);
  const [typingUsers, setTypingUsers] = useState(new Set());
  const [replyTo, setReplyTo] = useState(null);
  const [forwardMessage, setForwardMessage] = useState(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (!conversationId) return;

    const fetchConversation = async () => {
      try {
        setLoading(true);
        setLoadError("");
        const [conversationResponse, messagesResponse] = await Promise.all([
          axiosInstance.get(`/conversations/${conversationId}`),
          axiosInstance.get(`/conversations/${conversationId}/messages`),
        ]);
        const nextConversation = conversationResponse.data.conversation;
        setConversation(nextConversation);
        setMessages(messagesResponse.data.messages || []);
        const other = nextConversation.participants.find(
          (p) => p._id !== user?.user?._id,
        );
        setOtherUser(other);
      } catch (error) {
        console.error(error);
        const message =
          error?.response?.data?.message ||
          "Messages load nahi ho paaye. Please try again.";
        setLoadError(message);
        toast.error(message);
      } finally {
        setLoading(false);
      }
    };

    fetchConversation();
    socket.emit("join-conversation", { conversationId });

    return () => {
      socket.emit("leave-conversation", { conversationId });
    };
  }, [conversationId, user, navigate]);

  useEffect(() => {
    const handleReceiveMessage = (message) => {
      if (
        message.conversation?._id === conversationId ||
        message.conversation === conversationId
      ) {
        setMessages((prev) =>
          prev.some((current) => current._id === message._id)
            ? prev
            : [...prev, message],
        );
      }
    };

    const handleTypingChanged = ({
      conversationId: convId,
      user: typingUser,
      isTyping,
    }) => {
      if (convId === conversationId) {
        setTypingUsers((prev) => {
          const next = new Set(prev);
          if (isTyping) {
            next.add(typingUser._id);
          } else {
            next.delete(typingUser._id);
          }
          return next;
        });
      }
    };

    socket.on("receive-message", handleReceiveMessage);
    socket.on("typing-changed", handleTypingChanged);

    return () => {
      socket.off("receive-message", handleReceiveMessage);
      socket.off("typing-changed", handleTypingChanged);
    };
  }, [conversationId]);

  const sendMessage = (data) => {
    socket.emit("send-message", { conversationId, ...data }, (response) => {
      if (!response?.success) {
        toast.error(response?.message || "Failed to send message");
      } else {
        if (response.message) {
          setMessages((prev) =>
            prev.some((message) => message._id === response.message._id)
              ? prev
              : [...prev, response.message],
          );
        }
        setReplyTo(null);
      }
    });
  };

  const handleTyping = (isTyping) => {
    if (isTyping) {
      socket.emit("typing-start", { conversationId });
    } else {
      socket.emit("typing-stop", { conversationId });
    }
  };

  const typingText =
    typingUsers.size > 0
      ? Array.from(typingUsers)
          .map(
            (userId) =>
              conversation?.participants.find((p) => p._id === userId)?.name,
          )
          .join(", ") + " is typing..."
      : "";

  if (loading) {
    return (
      <div className="theme-dashboard flex h-screen items-center justify-center">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="theme-dashboard flex h-screen overflow-hidden">
        <Sidebar hideOnMobile={true} />
        <main className="flex flex-1 items-center justify-center p-6">
          <div className="theme-soft w-full max-w-md rounded-2xl p-6 text-center">
            <FiAlertCircle className="mx-auto mb-3 text-3xl text-red-500" />
            <h2 className="font-heading text-xl font-semibold">
              Conversation load nahi hui
            </h2>
            <p className="theme-muted mt-2 text-sm">{loadError}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="primary-button inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white"
              >
                <FiRefreshCw />
                Retry
              </button>
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="secondary-button rounded-lg px-4 py-2 text-sm font-semibold"
              >
                Dashboard
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="theme-dashboard flex h-screen overflow-hidden">
      {showSidebar && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setShowSidebar(false)}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 md:static md:z-auto ${showSidebar ? "" : "-translate-x-full"} md:translate-x-0 transition-transform`}
      >
        <Sidebar />
      </div>

      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex items-center gap-2 md:hidden p-4 border-b">
          <button
            onClick={() => setShowSidebar(true)}
            className="p-2 hover:bg-white/10 rounded-lg"
          >
            <FiMenu />
          </button>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold truncate">{otherUser?.name}</h3>
            <p className="text-xs text-gray-500">
              {otherUser?.isOnline ? "Online" : "Offline"}
            </p>
          </div>
          <button
            onClick={() => {
              if (otherUser) startCall(otherUser, "voice", { conversationId });
            }}
            className="p-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg transition"
            title="Voice call"
          >
            <FiPhone size={18} />
          </button>
          <button
            onClick={() => {
              if (otherUser) startCall(otherUser, "video", { conversationId });
            }}
            className="p-2 bg-green-500 hover:bg-green-600 text-white rounded-lg transition"
            title="Video call"
          >
            <FiVideo size={18} />
          </button>
        </div>

        <div className="hidden md:flex items-center justify-between min-h-[76px] gap-2 border-b px-6 py-3 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2 flex-1">
            <div className="min-w-0">
              <h2 className="font-heading truncate text-lg font-semibold">
                {otherUser?.name || "Chat"}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 rounded-full ${otherUser?.isOnline ? "bg-emerald-400" : "bg-gray-500"}`}
                  />
                  {otherUser?.isOnline ? "Online" : "Offline"}
                </span>
                {typingText && (
                  <span className="font-medium text-blue-300">
                    {typingText}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => {
                if (otherUser)
                  startCall(otherUser, "voice", { conversationId });
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700 transition"
              title="Start voice call"
            >
              <FiPhone size={18} />
              <span className="hidden sm:inline">Voice</span>
            </button>

            <button
              onClick={() => {
                if (otherUser)
                  startCall(otherUser, "video", { conversationId });
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-green-600 px-3 text-sm font-medium text-white hover:bg-green-700 transition"
              title="Start video call"
            >
              <FiVideo size={18} />
              <span className="hidden sm:inline">Video</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-5xl px-3 py-4 sm:px-6">
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center py-20">
                <p className="text-gray-500 text-center">
                  Start a conversation with {otherUser?.name || "this user"}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {messages.map((message) => (
                  <MessageBubble
                    key={
                      message._id ||
                      `${message.sender?._id}-${message.createdAt}`
                    }
                    m={message}
                    currentUserId={user?.user?._id}
                    onReply={setReplyTo}
                    onDelete={async (messageId, mode) => {
                      try {
                        await axiosInstance.delete(`/messages/${messageId}`, {
                          data: { mode },
                        });
                        toast.success(
                          `Message deleted for ${mode === "me" ? "you" : "everyone"}`,
                        );
                      } catch {
                        toast.error("Failed to delete message");
                      }
                    }}
                    onEdit={async (messageId, text) => {
                      try {
                        await axiosInstance.put(`/messages/${messageId}`, {
                          text,
                        });
                        toast.success("Message updated");
                      } catch {
                        toast.error("Failed to edit message");
                      }
                    }}
                    onReact={async (messageId, emoji) => {
                      try {
                        await axiosInstance.post(
                          `/messages/${messageId}/react`,
                          { emoji },
                        );
                      } catch {
                        toast.error("Failed to add reaction");
                      }
                    }}
                    onPin={async (messageId) => {
                      try {
                        await axiosInstance.post(`/messages/${messageId}/pin`);
                        toast.success("Message pinned");
                      } catch {
                        toast.error("Failed to pin message");
                      }
                    }}
                    onForward={(msg) => setForwardMessage(msg)}
                  />
                ))}
              </div>
            )}
            {typingText && (
              <div className="mt-4 text-sm text-slate-400 italic">
                {typingText}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <ChatInput
          sendMessage={sendMessage}
          onTyping={handleTyping}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          mentionUsers={conversation?.participants || []}
        />
      </div>

      {forwardMessage && (
        <ForwardModal
          message={forwardMessage}
          onClose={() => setForwardMessage(null)}
        />
      )}
    </div>
  );
}
