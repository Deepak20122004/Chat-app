import { useEffect, useState } from "react";
import { FiX } from "react-icons/fi";
import axiosInstance from "../api/axios";
import toast from "react-hot-toast";

export default function CreateRoomModal({ onClose, onSuccess }) {

  const [roomName, setRoomName] = useState("");
  const [loading, setLoading] = useState(false);

  const createRoom = async () => {
    if (!roomName.trim()) {
      toast.error("Group name is required");
      return;
    }

    try {
      setLoading(true);
      const res = await axiosInstance.post("/rooms/create", { roomName: roomName.trim() });

      onSuccess?.(res.data.room);
      toast.success("Room created");
      onClose();
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || "Create Room Failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="theme-popover relative w-full max-w-[400px] rounded-2xl border p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="theme-soft absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full"
          aria-label="Close create room"
        >
          <FiX size={20} />
        </button>

        <h2 className="font-heading mb-1 text-xl font-semibold">Create group</h2>
        <p className="theme-muted mb-5 text-sm">Start a focused space for your team or friends.</p>

        <input
          className="theme-field w-full rounded-lg p-3"
          placeholder="Room Name"
          value={roomName}
          onChange={(e) =>
            setRoomName(
              e.target.value
            )
          }
        />

        <button
          onClick={createRoom}
          disabled={loading}
          className="primary-button mt-4 w-full rounded-lg p-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Creating..." : "Create Room"}
        </button>

      </div>
    </div>
  );
}
