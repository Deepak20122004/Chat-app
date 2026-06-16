import { useEffect, useState } from "react";
import { FiHash, FiUser, FiX } from "react-icons/fi";
import toast from "react-hot-toast";
import axiosInstance from "../api/axios";
import { useAuth } from "../context/AuthContext";

export default function ForwardModal({ message, onClose }) {
  const { user } = useAuth();
  const [rooms, setRooms] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [sending, setSending] = useState("");

  useEffect(() => {
    Promise.all([
      axiosInstance.get("/rooms/my-rooms"),
      axiosInstance.get("/conversations"),
    ]).then(([roomResponse, conversationResponse]) => {
      setRooms(roomResponse.data.rooms || []);
      setConversations(conversationResponse.data.conversations || []);
    }).catch(() => toast.error("Could not load forward destinations"));
  }, []);

  const forward = async (destination, id) => {
    try {
      setSending(id);
      await axiosInstance.post(`/messages/${message._id}/forward`, {
        [destination]: id,
      });
      toast.success("Message forwarded");
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || "Forward failed");
    } finally {
      setSending("");
    }
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-[80] flex items-center justify-center p-4" onClick={onClose}>
      <div className="theme-popover w-full max-w-md rounded-2xl border p-5" onClick={(event) => event.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-heading font-semibold">Forward message</h3>
            <p className="theme-muted text-xs">Choose a chat or group.</p>
          </div>
          <button type="button" onClick={onClose} className="theme-soft rounded-full p-2"><FiX /></button>
        </div>
        <div className="max-h-96 space-y-2 overflow-y-auto">
          {conversations.map((conversation) => {
            const other = conversation.participants.find((participant) => participant._id !== user?.user?._id);
            return (
              <button key={conversation._id} disabled={sending === conversation._id} onClick={() => forward("conversationId", conversation._id)} className="conversation-row flex w-full items-center gap-3 rounded-xl p-3 text-left">
                <FiUser />
                <span>{other?.name || "Private chat"}</span>
              </button>
            );
          })}
          {rooms.map((room) => (
            <button key={room._id} disabled={sending === room._id} onClick={() => forward("roomId", room._id)} className="conversation-row flex w-full items-center gap-3 rounded-xl p-3 text-left">
              <FiHash />
              <span>{room.roomName}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
