import { useEffect, useState } from "react";
import { FiSearch, FiUser, FiX } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axiosInstance from "../api/axios";

export default function NewChatModal({ onClose, onCreated }) {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [loadingUser, setLoadingUser] = useState("");

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const response = await axiosInstance.get("/auth/users", {
          params: search ? { search } : {},
        });
        setUsers(response.data.users || []);
      } catch (error) {
        toast.error(error.response?.data?.message || "Could not load users");
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [search]);

  const startChat = async (userId) => {
    try {
      setLoadingUser(userId);
      const response = await axiosInstance.post("/conversations", { userId });
      onCreated?.();
      onClose();
      navigate(`/chat/${response.data.conversation._id}`);
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not start chat");
    } finally {
      setLoadingUser("");
    }
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="theme-popover w-full max-w-md rounded-2xl border p-5" onClick={(event) => event.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-heading text-lg font-semibold">New private chat</h2>
          <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-white/10" aria-label="Close">
            <FiX />
          </button>
        </div>

        <div className="relative mb-4">
          <FiSearch className="absolute left-3 top-3.5 text-slate-500" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name or email"
            className="search-field w-full rounded-full py-3 pl-10 pr-3 outline-none"
          />
        </div>

        <div className="max-h-80 space-y-2 overflow-y-auto">
          {users.map((user) => (
            <button
              type="button"
              key={user._id}
              onClick={() => startChat(user._id)}
              disabled={loadingUser === user._id}
              className="conversation-row flex w-full items-center gap-3 rounded-xl p-3 text-left disabled:opacity-60"
            >
              <div className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-700">
                {user.avatar ? <img src={user.avatar} alt={user.name} className="h-full w-full object-cover" /> : <FiUser />}
                <span className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-slate-900 ${user.isOnline ? "bg-emerald-500" : "bg-slate-500"}`} />
              </div>
              <div className="min-w-0">
                <div className="truncate font-medium">{user.name}</div>
                <div className="truncate text-xs text-slate-400">{user.email}</div>
              </div>
            </button>
          ))}
          {!users.length && <div className="py-8 text-center text-sm text-slate-500">No users found</div>}
        </div>
      </div>
    </div>
  );
}
