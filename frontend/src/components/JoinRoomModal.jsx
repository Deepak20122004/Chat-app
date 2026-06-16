import { useEffect, useState } from "react";
import axiosInstance from "../api/axios";
import toast from "react-hot-toast";
import { FiX } from "react-icons/fi";

export default function JoinRoomModal({ onClose, onSuccess }) {
  const [roomCode, setRoomCode] = useState("");

  const joinRoom = async () => {
    try {
      const res = await axiosInstance.post("/rooms/join", { roomCode });

      onSuccess?.(res.data.room);
      toast.success("Joined room");
      onClose();
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || "Join Room Failed");
    }
  };
  useEffect(() => {
  const handleEsc = (e) => {
    if (e.key === "Escape") {
      onClose();
    }
  };

  window.addEventListener("keydown", handleEsc);

  return () => {
    window.removeEventListener("keydown", handleEsc);
  };
}, [onClose]);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="theme-popover relative w-full max-w-[400px] rounded-2xl border p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" onClick={onClose} className="theme-soft absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full" aria-label="Close">
          <FiX />
        </button>
        <h2 className="font-heading mb-1 text-xl font-semibold">Join a group</h2>
        <p className="theme-muted mb-5 text-sm">Enter the invite code shared by a group member.</p>
        <input
          className="theme-field w-full rounded-lg p-3 font-mono"
          placeholder="ROOM-XXXXXX"
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value)}
        />

        <button
          onClick={joinRoom}
          className="primary-button mt-4 w-full rounded-lg p-3 font-semibold text-white"
        >
          Join Room
        </button>
      </div>
    </div>
  );
}
