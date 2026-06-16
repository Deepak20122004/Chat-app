import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";

import Sidebar from "../src/components/Sidebar";
import ChatHeader from "../src/components/ChatHeader";
import ChatInput from "../src/components/ChatInput";
import MessageBubble from "../src/components/MessageBubble";
import scrollToMessage from "../src/utils/scrollToMessage";

import axiosInstance from "../src/api/axios";
import socket from "../src/socket";
import { useAuth } from "../src/context/AuthContext";
import toast from "react-hot-toast";
import { FiStar, FiX } from "react-icons/fi";
import { useCall } from "../src/context/CallContext";

export default function ChatRoom() {
  const { id } = useParams();
  const { user: auth } = useAuth();
  const { startGroupCall } = useCall();
  const currentUser = auth?.user;

  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [onlineMembers, setOnlineMembers] = useState([]);
  const [showMembers, setShowMembers] = useState(false);

  const messagesEndRef = useRef(null);
  const navigate = useNavigate();
  const activeRoomRef = useRef(id);

  const pinnedMessages = messages
    .filter((message) => message.isPinned && !message.isDeleted)
    .sort((a, b) => new Date(b.pinnedAt || b.createdAt) - new Date(a.pinnedAt || a.createdAt));

  const markCurrentRoomRead = useCallback(async () => {
    if (!id || !currentUser) return;

    try {
      await axiosInstance.post("/messages/read", { roomId: id });
    } catch (error) {
      console.log(error);
    }
  }, [id, currentUser]);

  useEffect(() => {
    if (!id || !currentUser) return;
    activeRoomRef.current = id;

    const load = async () => {
      try {
        const resRoom = await axiosInstance.get(`/rooms/${id}`);
        setRoom(resRoom.data.room);

        const resMsgs = await axiosInstance.get(`/messages/${id}`);
        setMessages(resMsgs.data.messages || []);

        socket.emit("join-room", { roomId: id, user: currentUser });
      } catch (error) {
        console.log(error);
      }
    };

    load();

    return () => {
      socket.emit("leave-socket-room", { roomId: id, user: currentUser });
      setOnlineMembers([]);
    };
  }, [id, currentUser]);

  useEffect(() => {
    const isCurrentRoomMessage = (message) =>
      (message.room?._id || message.room)?.toString() ===
      activeRoomRef.current?.toString();

    const handleReceiveMessage = (msg) => {
      if (!isCurrentRoomMessage(msg)) return;

      setMessages((prev) =>
        prev.some((message) => message._id?.toString() === msg._id?.toString())
          ? prev.map((message) =>
              message._id?.toString() === msg._id?.toString() ? msg : message,
            )
          : [...prev, msg],
      );
      const senderId = msg.sender?._id || msg.sender;
      if (senderId?.toString() !== currentUser?._id?.toString()) {
        markCurrentRoomRead();
      }
    };

    const handleMessageUpdated = (updatedMessage) => {
      if (!isCurrentRoomMessage(updatedMessage)) return;

      setMessages((prev) =>
        prev.map((message) =>
          message._id?.toString() === updatedMessage._id?.toString()
            ? updatedMessage
            : message,
        ),
      );
    };

    const handleSystemMessage = (msg) => {
      if (msg?.roomId && msg.roomId.toString() !== activeRoomRef.current?.toString()) return;
      setMessages((prev) => [...prev, msg]);
    };

    const handleRoomMembers = (payload) => {
      if (payload?.roomId === activeRoomRef.current) {
        setOnlineMembers(payload.members || []);
      }
    };

    const handleRoomDeleted = (payload) => {
      if (payload?.roomId === activeRoomRef.current) {
        toast("This group was deleted");
        navigate("/dashboard");
      }
    };

    const handleMessagesRead = ({ roomId, userId, readAt }) => {
      if (roomId?.toString() !== activeRoomRef.current?.toString()) return;

      setMessages((prev) =>
        prev.map((message) => {
          const senderId = message.sender?._id || message.sender;
          const alreadyRead = message.readBy?.some(
            (entry) => (entry.user?._id || entry.user)?.toString() === userId?.toString(),
          );

          if (senderId?.toString() === userId?.toString() || alreadyRead) {
            return message;
          }

          return {
            ...message,
            readBy: [...(message.readBy || []), { user: userId, readAt }],
          };
        }),
      );
    };
 
    const handleMessageDeleted = (payload) => {
      if (payload?.roomId?.toString() !== activeRoomRef.current?.toString()) return;

      setMessages((prev) =>
        payload.mode === "me"
          ? prev.filter((message) => message._id?.toString() !== payload.messageId?.toString())
          : prev.map((message) =>
              message._id?.toString() === payload.messageId?.toString()
                ? {
                    ...message,
                    text: "",
                    attachments: [],
                    replyTo: null,
                    isDeleted: true,
                    editedAt: null,
                  }
                : message,
            ),
      );
    };

    socket.on("receive-message", handleReceiveMessage);
    socket.on("message-edited", handleMessageUpdated);
    socket.on("message-updated", handleMessageUpdated);
    socket.on("system-message", handleSystemMessage);
    socket.on("room-members", handleRoomMembers);
    socket.on("room-deleted", handleRoomDeleted);
    socket.on("messages-read", handleMessagesRead);
    socket.on("message-deleted", handleMessageDeleted);

    return () => {
      socket.off("receive-message", handleReceiveMessage);
      socket.off("message-edited", handleMessageUpdated);
      socket.off("message-updated", handleMessageUpdated);
      socket.off("system-message", handleSystemMessage);
      socket.off("room-members", handleRoomMembers);
      socket.off("room-deleted", handleRoomDeleted);
      socket.off("messages-read", handleMessagesRead);
      socket.off("message-deleted", handleMessageDeleted);
    };
  }, [navigate, currentUser, markCurrentRoomRead]);

  useEffect(() => {
    markCurrentRoomRead();
  }, [markCurrentRoomRead, messages.length]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = (text) => {
    const payload = typeof text === "string" ? { text } : text || {};
    if (!currentUser || (!payload.text?.trim() && !payload.attachments?.length)) return;

    socket.emit("send-message", {
      roomId: id,
      senderId: currentUser._id,
      text: payload.text || "",
      attachments: payload.attachments || [],
    });
  };

  const handleCopy = async () => {
    try {
      const code = room?.roomCode || room?._id;
      if (code) {
        await navigator.clipboard.writeText(code);
        toast.success("Room code copied to clipboard");
      }
    } catch (error) {
      console.log(error);
    }
  };

  const replaceMessage = (messageId, updatedMessage) => {
    setMessages((prev) =>
      prev.map((message) =>
        message._id?.toString() === messageId?.toString()
          ? updatedMessage
          : message,
      ),
    );
  };

  const handleDeleteMessage = async (messageId, mode) => {
    try {
      await axiosInstance.delete(`/messages/${messageId}`, {
        data: { mode },
      });
      setMessages((prev) =>
        mode === "me"
          ? prev.filter((message) => message._id?.toString() !== messageId?.toString())
          : prev.map((message) =>
              message._id?.toString() === messageId?.toString()
                ? {
                    ...message,
                    text: "",
                    attachments: [],
                    replyTo: null,
                    isDeleted: true,
                    editedAt: null,
                  }
                : message,
            ),
      );
      toast.success(`Message deleted for ${mode === "me" ? "you" : "everyone"}`);
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || "Failed to delete message");
    }
  };

  const handleEditMessage = async (messageId, text) => {
    try {
      const response = await axiosInstance.put(`/messages/${messageId}`, { text });
      if (response.data.message) replaceMessage(messageId, response.data.message);
      toast.success("Message updated");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to edit message");
    }
  };

  const handleReactMessage = async (messageId, emoji) => {
    try {
      const response = await axiosInstance.post(`/messages/${messageId}/react`, { emoji });
      if (response.data.message) replaceMessage(messageId, response.data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to add reaction");
    }
  };

  const handlePinMessage = async (messageId) => {
    try {
      const response = await axiosInstance.post(`/messages/${messageId}/pin`);
      if (response.data.message) replaceMessage(messageId, response.data.message);
      toast.success(response.data.message?.isPinned ? "Message pinned" : "Message unpinned");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to pin message");
    }
  };

  const handleLeave = async () => {
    const ok = window.confirm("Are you sure you want to leave this group?");
    if (!ok) return;

    try {
      await axiosInstance.post("/rooms/leave", { roomId: id });

      socket.emit("leave-room", { roomId: id, user: currentUser });

      toast.success("You left the group");
      navigate("/dashboard");
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || "Failed to leave room");
    }
  };

  const isMember = !!(
    room?.members?.some((m) =>
      (m?._id ? m._id.toString() : m.toString()) === currentUser?._id?.toString(),
    )
  );

  const isCreator = !!(
    (room?.createdBy?._id && room.createdBy._id.toString() === currentUser?._id?.toString()) ||
    (room?.createdBy && room.createdBy.toString && room.createdBy.toString() === currentUser?._id?.toString())
  );

  const handleDelete = async () => {
    const ok = window.confirm("Delete this group? This cannot be undone.");
    if (!ok) return;

    try {
      await axiosInstance.delete(`/rooms/${id}`);

      // notify members via socket (best-effort)
      socket.emit("system-message", { roomId: id, text: `${currentUser?.name} deleted the group` });

      toast.success("Group deleted");
      navigate("/dashboard");
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || "Failed to delete room");
    }
  };

  return (
    <div className="theme-dashboard flex h-[100dvh] overflow-hidden">
      <Sidebar hideOnMobile={true} />

      <div className="theme-chat flex min-w-0 flex-1 flex-col">
        <ChatHeader
          room={room}
          onlineCount={onlineMembers.length}
          onBack={() => navigate("/dashboard")}
          onCopy={handleCopy}
          onLeave={handleLeave}
          isMember={isMember}
          isCreator={isCreator}
          onDelete={handleDelete}
          onShowMembers={() => setShowMembers(true)}
          onVoiceCall={() => room && startGroupCall(room, "voice")}
          onVideoCall={() => room && startGroupCall(room, "video")}
        />

        {showMembers && (
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setShowMembers(false)}
          >
            <div
              className="bg-white text-slate-950 w-full max-w-md rounded-2xl shadow-2xl border border-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div>
                  <h3 className="font-semibold">Members</h3>
                  <p className="text-sm text-slate-500">{onlineMembers.length} online now</p>
                </div>
                <button
                  className="h-9 w-9 rounded-full border border-slate-200 text-slate-500 hover:bg-slate-100"
                  onClick={() => setShowMembers(false)}
                  aria-label="Close members"
                >
                  <FiX className="mx-auto" />
                </button>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto p-4">
                {room?.members?.map((m) => {
                  const memberKey = m?._id || m;
                  const online = onlineMembers.some((om) => (om?._id || om).toString() === memberKey.toString());

                  return (
                    <div
                      key={memberKey}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`h-2.5 w-2.5 rounded-full ${online ? "bg-emerald-500" : "bg-slate-300"}`} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <div className="truncate font-medium">{m?.name || m}</div>
                            {memberKey.toString() ===
                              (room?.createdBy?._id || room?.createdBy)?.toString() && (
                              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                                Admin
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">{online ? "Online" : "Offline"}</div>
                        </div>
                      </div>
                      {isCreator && (
                        <div>
                          {m?._id && m._id.toString() !== room?.createdBy?._id?.toString() && (
                            <button
                              onClick={async () => {
                                const ok = window.confirm(`Remove ${m?.name || "user"} from group?`);
                                if (!ok) return;

                                try {
                                  await axiosInstance.post(`/rooms/${id}/remove-member`, { memberId: m._id });
                                  // refresh room
                                  const res = await axiosInstance.get(`/rooms/${id}`);
                                  setRoom(res.data.room);
                                  toast.success("Member removed");
                                } catch (error) {
                                  console.log(error);
                                  toast.error(error.response?.data?.message || "Failed to remove member");
                                }
                              }}
                              className="text-sm px-3 py-1.5 bg-red-600 rounded-lg text-white hover:bg-red-500"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {pinnedMessages.length > 0 && (
          <div className="border-b px-4 py-2 sm:px-6">
            <div className="mx-auto flex max-w-5xl gap-2 overflow-x-auto">
              {pinnedMessages.map((message) => (
                <button
                  key={message._id}
                  type="button"
                  onClick={() => scrollToMessage(message._id)}
                  className="theme-soft inline-flex max-w-xs shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-white/10"
                  title="Go to pinned message"
                >
                  <FiStar className="shrink-0 text-amber-400" />
                  <span className="truncate">
                    {message.text || message.attachments?.[0]?.filename || "Pinned message"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
          {messages.map((m) => (
            <MessageBubble
              key={m._id}
              m={m}
              currentUserId={currentUser?._id}
              onDelete={handleDeleteMessage}
              onEdit={handleEditMessage}
              onReact={handleReactMessage}
              onPin={handlePinMessage}
            />
          ))}

          <div ref={messagesEndRef} />
          </div>
        </div>

        <ChatInput sendMessage={sendMessage} />
      </div>
    </div>
  );
}
