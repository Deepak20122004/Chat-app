import {
  FiArrowLeft,
  FiCopy,
  FiLogOut,
  FiTrash2,
  FiUsers,
  FiPhone,
  FiVideo,
} from "react-icons/fi";

export default function ChatHeader({
  room,
  onlineCount,
  typingText,
  onBack,
  onCopy,
  onLeave,
  isMember,
  isCreator,
  onDelete,
  onShowMembers,
  onVoiceCall,
  onVideoCall,
}) {
  return (
    <div className="theme-header flex min-h-[76px] items-center justify-between gap-2 border-b px-3 py-3 backdrop-blur sm:gap-4 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <button
          type="button"
          onClick={onBack}
          className="theme-soft grid h-9 w-9 shrink-0 place-items-center rounded-lg md:hidden"
          aria-label="Back to chats"
        >
          <FiArrowLeft />
        </button>

        <div className="min-w-0">
          <h2 className="font-heading truncate text-lg font-semibold tracking-normal">
            {room?.roomName || "Chat"}
          </h2>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-400">
            <div className="mr-1 hidden -space-x-2 sm:flex">
              {room?.members?.slice(0, 3).map((member) => (
                <div
                  key={member._id || member}
                  className="avatar-shell grid h-7 w-7 place-items-center overflow-hidden rounded-full text-[10px] font-bold"
                >
                  {member.avatar ? (
                    <img
                      src={member.avatar}
                      alt={member.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (member.name || "?").slice(0, 1).toUpperCase()
                  )}
                </div>
              ))}
            </div>

            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {room?.members?.length || 0} members · {onlineCount || 0} online
            </span>

            {typingText && (
              <span className="font-medium text-blue-300">
                {typingText}
              </span>
            )}

            {room?.roomCode && (
              <span className="hidden items-center overflow-hidden rounded-md border border-white/10 bg-white/5 font-mono text-xs text-slate-300 sm:inline-flex">
                <span className="px-2 py-0.5">{room.roomCode}</span>

                <button
                  type="button"
                  onClick={onCopy}
                  className="border-l border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                  aria-label="Copy room code"
                  title="Copy room code"
                >
                  <FiCopy size={13} />
                </button>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        {/* Voice Call */}
        <button
          onClick={onVoiceCall}
          disabled={!onVoiceCall}
          className="grid h-10 w-10 place-items-center rounded-lg border border-white/10 bg-white/5 text-slate-100 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
          title="Voice Call"
        >
          <FiPhone size={18} />
        </button>

        {/* Video Call */}
        <button
          onClick={onVideoCall}
          disabled={!onVideoCall}
          className="grid h-10 w-10 place-items-center rounded-lg border border-white/10 bg-white/5 text-slate-100 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
          title="Video Call"
        >
          <FiVideo size={18} />
        </button>

        {/* Members */}
        <button
          onClick={onShowMembers}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 text-sm font-medium text-slate-100 hover:bg-white/10"
        >
          <FiUsers />
          <span className="hidden sm:inline">Members</span>
        </button>

        {/* Leave */}
        {isMember && !isCreator && (
          <button
            onClick={onLeave}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 text-sm font-medium text-red-300 hover:bg-red-500/20"
          >
            <FiLogOut />
            <span className="hidden sm:inline">Leave</span>
          </button>
        )}

        {/* Delete */}
        {isCreator && (
          <button
            onClick={onDelete}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-600 px-3 text-sm font-medium text-white hover:bg-red-500"
          >
            <FiTrash2 />
            <span className="hidden sm:inline">Delete</span>
          </button>
        )}
      </div>
    </div>
  );
}
