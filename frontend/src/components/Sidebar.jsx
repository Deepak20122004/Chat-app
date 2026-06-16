import { useEffect, useRef, useState } from "react";
import {
  FiEdit2,
  FiHash,
  FiLogOut,
  FiMessageCircle,
  FiMoon,
  FiPlus,
  FiSearch,
  FiSun,
  FiUser,
  FiMoreVertical,
  FiTrash2,
} from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import axiosInstance from "../api/axios";
import CreateRoomModal from "./CreateRoomModal";
import JoinRoomModal from "./JoinRoomModal";
import NewChatModal from "./NewChatModal";
import socket from "../socket";
import { useTheme } from "../context/ThemeContext";

export default function Sidebar({ hideOnMobile = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [showJoinRoom, setShowJoinRoom] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [search, setSearch] = useState("");
  const [openMenu, setOpenMenu] = useState(null);
  const profileMenuRef = useRef(null);

  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const handleEditProfile = () => {
    setShowProfileMenu(false);
    navigate("/profile");
  };

  const fetchRooms = async () => {
    try {
      const res = await axiosInstance.get("/rooms/my-rooms");
      setRooms(res.data.rooms || []);
    } catch (error) {
      console.log(error);
    }
  };

  const fetchConversations = async () => {
    try {
      const response = await axiosInstance.get("/conversations");
      setConversations(response.data.conversations || []);
    } catch (error) {
      console.log(error);
    }
  };

  useEffect(() => {
    // Initial room loading is intentionally triggered when the sidebar mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchRooms();
    fetchConversations();
  }, []);

  useEffect(() => {
    const refreshConversations = (message) => {
      if (message?.conversation || message?.conversationId) fetchConversations();
      if (message?.room || message?.roomId) fetchRooms();
    };
    const updatePresence = ({ userId, isOnline, lastSeen }) => {
      setConversations((current) =>
        current.map((conversation) => ({
          ...conversation,
          participants: conversation.participants.map((participant) =>
            participant._id === userId
              ? { ...participant, isOnline, lastSeen }
              : participant,
          ),
        })),
      );
    };

    socket.on("receive-message", refreshConversations);
    socket.on("messages-read", refreshConversations);
    socket.on("presence-changed", updatePresence);
    const handlePrivateNotification = (message) => {
      fetchConversations();
      const conversationId = (
        message.conversation?._id || message.conversation
      )?.toString();
      if (location.pathname === `/chat/${conversationId}`) return;

      if (
        document.hidden &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(message.sender?.name || "New private message", {
          body: message.text || "Sent an attachment",
          icon: message.sender?.avatar || undefined,
        });
      } else {
        toast(
          message.sender?.name
            ? `New message from ${message.sender.name}`
            : "New private message",
        );
      }
    };
    const handleGroupNotification = (message) => {
      fetchRooms();
      const roomId = (message.room?._id || message.room)?.toString();
      if (location.pathname === `/room/${roomId}`) return;

      if (
        document.hidden &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(message.sender?.name || "New group message", {
          body: message.text || "Sent an attachment",
          icon: message.sender?.avatar || undefined,
        });
      } else {
        toast(
          message.sender?.name
            ? `New group message from ${message.sender.name}`
            : "New group message",
        );
      }
    };
    socket.on("private-message-notification", handlePrivateNotification);
    socket.on("group-message-notification", handleGroupNotification);
    return () => {
      socket.off("receive-message", refreshConversations);
      socket.off("messages-read", refreshConversations);
      socket.off("presence-changed", updatePresence);
      socket.off("private-message-notification", handlePrivateNotification);
      socket.off("group-message-notification", handleGroupNotification);
    };
  }, [location.pathname]);

  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!showProfileMenu) return;

    const closeOnOutsideClick = (event) => {
      if (!profileMenuRef.current?.contains(event.target)) {
        setShowProfileMenu(false);
      }
    };

    const closeOnEscape = (event) => {
      if (event.key === "Escape") setShowProfileMenu(false);
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [showProfileMenu]);

  const deleteChat = async (conversationId) => {
    if (!window.confirm("Delete this chat and all messages?")) {
      return;
    }

    try {
      await axiosInstance.delete(`/conversations/${conversationId}`);

      setConversations((prev) => prev.filter((c) => c._id !== conversationId));

      toast.success("Chat deleted successfully");

      if (location.pathname === `/chat/${conversationId}`) {
        navigate("/dashboard");
      }
    } catch {
      toast.error("Failed to delete chat");
    }
  };

  const handleCreateSuccess = (room) => {
    fetchRooms();
    if (room && room._id) navigate(`/room/${room._id}`);
  };

  const handleJoinSuccess = (room) => {
    fetchRooms();
    if (room && room._id) navigate(`/room/${room._id}`);
  };

  const normalizedSearch = search.trim().toLowerCase();
  const filteredConversations = conversations.filter((conversation) => {
    const other = conversation.participants.find(
      (participant) => participant._id !== user?.user?._id,
    );
    return (
      !normalizedSearch ||
      `${other?.name || ""} ${other?.email || ""}`
        .toLowerCase()
        .includes(normalizedSearch)
    );
  });
  const filteredRooms = rooms.filter(
    (room) =>
      !normalizedSearch ||
      `${room.roomName} ${room.roomCode}`
        .toLowerCase()
        .includes(normalizedSearch),
  );

  return (
    <div
      className={`theme-sidebar h-screen w-full shrink-0 flex-col border-r md:w-[320px] ${
        hideOnMobile ? "hidden md:flex" : "flex"
      }`}
    >
      <div className="sidebar-top border-b p-5">
        <div className="mb-5 flex items-center gap-3">
          <div className="brand-mark grid h-11 w-11 place-items-center rounded-xl text-lg font-bold text-white">
            C
          </div>
          <div>
            <div className="font-heading text-lg font-bold">ChatApp</div>
            <div className="theme-muted text-xs">
              Personal & group messenger
            </div>
          </div>
        </div>

        <div className="relative mb-4">
          <FiSearch className="theme-muted absolute left-4 top-3.5" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search conversations"
            className="search-field h-11 w-full rounded-full py-2 pl-11 pr-4 text-sm outline-none"
          />
        </div>

        <div className="relative flex items-center justify-between gap-3">
          <div className="relative" ref={profileMenuRef}>
            <button
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="profile-button flex h-11 w-11 items-center justify-center overflow-hidden rounded-full transition"
              aria-label="Open profile menu"
            >
              {user?.user?.avatar ? (
                <img
                  src={user.user.avatar}
                  alt={user.user.name || "Profile"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <FiUser size={22} />
              )}
            </button>

            {showProfileMenu && (
              <div className="theme-popover absolute left-0 top-14 z-50 w-60 overflow-hidden rounded-xl border shadow-xl">
                <div className="border-b px-4 py-3">
                  <p className="font-semibold truncate">{user?.user?.name}</p>

                  <p className="text-xs text-slate-500 truncate">
                    {user?.user?.email}
                  </p>
                </div>

                <button
                  onClick={handleEditProfile}
                  className="menu-row flex w-full items-center gap-3 px-4 py-3 text-sm transition"
                >
                  <FiEdit2 />
                  Edit Profile
                </button>

                <button
                  onClick={handleLogout}
                  className="menu-row flex w-full items-center gap-3 px-4 py-3 text-sm text-red-600 transition"
                >
                  <FiLogOut />
                  Logout
                </button>
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowJoinRoom(true)}
              className="secondary-button h-10 rounded-lg px-4 text-sm font-semibold"
            >
              Join
            </button>

            <button
              onClick={() => setShowCreateRoom(true)}
              className="primary-button inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-white"
            >
              <FiPlus /> Create
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="secondary-button mt-4 flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium"
        >
          {theme === "dark" ? <FiSun /> : <FiMoon />}
          {theme === "dark" ? "Light theme" : "Dark theme"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="mb-3 flex items-center justify-between px-1">
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
            Private chats
          </div>
          <button
            type="button"
            onClick={() => setShowNewChat(true)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Start private chat"
          >
            <FiMessageCircle />
          </button>
        </div>

        <div className="mb-6 space-y-2">
          {filteredConversations.map((conversation) => {
            const other = conversation.participants.find(
              (participant) => participant._id !== user?.user?._id,
            );
            return (
              <div key={conversation._id} className="relative">
                <button
                  type="button"
                  onClick={() => navigate(`/chat/${conversation._id}`)}
                  className={`conversation-row flex w-full items-center gap-3 rounded-xl p-3 pr-14 text-left ${
                    location.pathname === `/chat/${conversation._id}`
                      ? "active"
                      : ""
                  }`}
                >
                  <div className="avatar-shell relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full">
                    {other?.avatar ? (
                      <img
                        src={other.avatar}
                        alt={other.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <FiUser />
                    )}

                    <span
                      className={`status-dot absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full ${
                        other?.isOnline ? "online" : "offline"
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="font-heading truncate text-sm font-semibold">
                      {other?.name || "User"}
                    </div>

                    <div className="theme-muted truncate text-xs">
                      {conversation.lastMessage?.text || "Start a conversation"}
                    </div>
                  </div>

                  {conversation.unreadCount > 0 && (
                    <span className="mr-3 min-w-5 rounded-full bg-[#0066ff] px-1.5 py-0.5 text-center text-[10px] font-bold text-white">
                      {conversation.unreadCount > 99
                        ? "99+"
                        : conversation.unreadCount}
                    </span>
                  )}
                </button>

                {/* 3 Dot Menu */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenu(
                      openMenu === conversation._id ? null : conversation._id,
                    );
                  }}
                  className="absolute right-2 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <FiMoreVertical />
                </button>

                {openMenu === conversation._id && (
                  <div className="absolute right-2 top-12 z-50 w-44 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-xl">
                    <button
                      onClick={() => {
                        setOpenMenu(null);
                        deleteChat(conversation._id);
                      }}
                      className="flex w-full items-center gap-2 px-4 py-3 text-sm text-red-400 hover:bg-slate-800"
                    >
                      <FiTrash2 />
                      Delete Chat
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mb-3 flex items-center justify-between px-1">
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
            Rooms
          </div>
          <div className="text-xs text-slate-500">{rooms.length}</div>
        </div>

        {filteredRooms.length === 0 && (
          <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-slate-400">
            No rooms yet
          </div>
        )}

        {filteredRooms.map((room) => (
          <div
            key={room._id}
            onClick={() => navigate(`/room/${room._id}`)}
            className={`conversation-row relative mb-2 cursor-pointer rounded-xl p-3 ${
              location.pathname === `/room/${room._id}` ? "active" : ""
            }`}
          >
            <div className="font-heading truncate font-semibold">
              {room.roomName}
            </div>
            <div className="theme-muted mt-1 flex items-center gap-1.5 font-mono text-xs">
              <FiHash />
              {room.roomCode}
            </div>
            {room.unreadCount > 0 && (
              <span className="absolute right-3 top-1/2 min-w-5 -translate-y-1/2 rounded-full bg-[#0066ff] px-1.5 py-0.5 text-center text-[10px] font-bold text-white">
                {room.unreadCount > 99 ? "99+" : room.unreadCount}
              </span>
            )}
          </div>
        ))}
      </div>

      {showCreateRoom && (
        <CreateRoomModal
          onClose={() => setShowCreateRoom(false)}
          onSuccess={handleCreateSuccess}
        />
      )}

      {showJoinRoom && (
        <JoinRoomModal
          onClose={() => setShowJoinRoom(false)}
          onSuccess={handleJoinSuccess}
        />
      )}

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onCreated={fetchConversations}
        />
      )}
    </div>
  );
}
