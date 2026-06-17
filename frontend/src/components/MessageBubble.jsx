import { useState } from "react";
import {
  FiCheck,
  FiCornerUpLeft,
  FiEdit2,
  FiShare2,
  FiHeart,
  FiMoreHorizontal,
  FiStar,
  FiSlash,
  FiTrash2,
  FiX,
} from "react-icons/fi";
import scrollToMessage from "../utils/scrollToMessage";

const reactionOptions = ["❤️", "👍", "😂", "😮", "😢", "🙏"];

export default function MessageBubble({
  m,
  currentUserId,
  onDelete,
  onEdit,
  onReply,
  onReact,
  onPin,
  onForward,
}) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(m?.text || "");
  const [showDeleteOptions, setShowDeleteOptions] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [showReactions, setShowReactions] = useState(false);

  if (!m) return null;

  if (m.type === "system") {
    return (
      <div className="flex w-full items-center justify-center">
        <div className="theme-soft rounded-full px-3 py-1 text-xs font-medium">
          {m.text}
        </div>
      </div>
    );
  }

  const senderId = m.sender?._id || m.sender;
  const own = senderId?.toString() === currentUserId?.toString();
  const deleted = Boolean(m.isDeleted);
  const time = m.createdAt
    ? new Date(m.createdAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  const readCount =
    m.readBy?.filter(
      (entry) =>
        (entry.user?._id || entry.user)?.toString() !==
        currentUserId?.toString(),
    ).length || 0;

  const saveEdit = async () => {
    if (!editText.trim()) return;
    await onEdit(m._id, editText.trim());
    setEditing(false);
  };

  const scrollToRepliedMessage = () => {
    if (!m.replyTo?._id) return;
    scrollToMessage(m.replyTo._id);
  };

  return (
    <div
      id={`message-${m._id}`}
      className={`flex ${own ? "justify-end" : "justify-start"}`}
    >
      <div className="max-w-[88%] sm:max-w-[min(76%,680px)]">
        {!own && (
          <div className="theme-muted mb-1 px-1 text-xs font-medium">
            {m.sender?.name}
          </div>
        )}

        <div
          onDoubleClick={() => !deleted && onReact?.(m._id, "❤️")}
          className={`break-words rounded-2xl px-3 py-2.5 text-sm leading-6 shadow-lg sm:px-4 sm:py-3 ${
            own
              ? "rounded-br-md bg-blue-600 text-white shadow-blue-950/20"
              : "message-received rounded-bl-md"
          }`}
        >
          {m.replyTo && !deleted && (
            <div
              onClick={scrollToRepliedMessage}
              className={`mb-2 cursor-pointer rounded-lg border-l-4 px-3 py-2 text-xs transition-all duration-300 ${
                own
                  ? "border-blue-200 bg-blue-950/20 hover:bg-blue-950/40"
                  : "theme-soft border-blue-500 hover:bg-white/10"
              }`}
            >
              <div className="font-semibold">
                {m.replyTo.sender?.name || "User"}
              </div>
              <div className="truncate opacity-75">
                {m.replyTo.isDeleted
                  ? "This message was deleted"
                  : m.replyTo.text || "Attachment"}
              </div>
            </div>
          )}

          {!deleted && m.attachments?.length > 0 && (
            <div className="mb-2 space-y-2">
              {m.attachments.map((attachment, index) => (
                <div key={index}>
                  {attachment.type === "image" ? (
                    <img
                      src={attachment.url}
                      alt={attachment.filename || "image"}
                      className="max-h-96 max-w-full rounded-xl object-cover"
                    />
                  ) : attachment.type === "video" ? (
                    <video
                      controls
                      src={attachment.url}
                      className="max-h-96 max-w-full rounded-xl"
                    />
                  ) : attachment.type === "audio" ? (
                    <div
                      className={`rounded-xl p-3 ${own ? "bg-blue-950/30" : "bg-white/10"}`}
                    >
                      <audio
                        controls
                        src={attachment.url}
                        className="max-w-full"
                      />
                      <p className="text-xs mt-2 opacity-70">
                        {attachment.filename || "Voice message"}
                      </p>
                    </div>
                  ) : (
                    <a
                      href={attachment.url}
                      target="_blank"
                      rel="noreferrer"
                      className={
                        own
                          ? "text-blue-100 underline"
                          : "text-blue-700 underline"
                      }
                    >
                      {attachment.filename || "file"}
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {deleted ? (
            <div className="flex items-center gap-2 italic opacity-75">
              <FiSlash />
              <span>This message was deleted</span>
            </div>
          ) : editing ? (
            <div className="flex items-center gap-2">
              <input
                value={editText}
                onChange={(event) => setEditText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") saveEdit();
                  if (event.key === "Escape") setEditing(false);
                }}
                className="min-w-0 flex-1 rounded bg-white px-2 py-1 text-slate-950 outline-none"
                autoFocus
              />
              <button type="button" onClick={saveEdit} aria-label="Save edit">
                <FiCheck />
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Cancel edit"
              >
                <FiX />
              </button>
            </div>
          ) : (
            m.text
          )}
          {!deleted && m.forwardedFrom && (
            <div className="mt-1 flex items-center gap-1 text-[10px] italic opacity-70">
              <FiShare2 /> Forwarded
            </div>
          )}
        </div>

        {!deleted && m.reactions?.length > 0 && (
          <div
            className={`mt-1 flex flex-wrap gap-1 ${own ? "justify-end" : "justify-start"}`}
          >
            {Object.entries(
              m.reactions.reduce((groups, reaction) => {
                groups[reaction.emoji] = (groups[reaction.emoji] || 0) + 1;
                return groups;
              }, {}),
            ).map(([emoji, count]) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onReact?.(m._id, emoji)}
                className="theme-soft rounded-full px-2 py-0.5 text-xs"
              >
                {emoji} {count}
              </button>
            ))}
          </div>
        )}

        <div
          className={`theme-muted mt-1 flex items-center gap-2 px-1 text-[11px] ${
            own ? "justify-end" : "justify-start"
          }`}
        >
          <span>
            {time}
            {m.editedAt ? " · edited" : ""}
          </span>
          {own && !deleted && (
            <span
              className="relative flex w-5"
              title={readCount ? `Read by ${readCount}` : "Sent"}
            >
              {readCount ? (
                <>
                  <FiCheck className="absolute left-0 text-[#34b7f1]" />
                  <FiCheck className="absolute left-1.5 text-[#34b7f1]" />
                </>
              ) : (
                <FiCheck />
              )}
            </span>
          )}
          {!deleted && onReply && (
            <button
              type="button"
              onClick={() => onReply?.(m)}
              className="rounded p-1 hover:bg-black/10"
              aria-label="Reply to message"
              title="Reply"
            >
              <FiCornerUpLeft size={13} />
            </button>
          )}
          {/* {own && !deleted && onEdit && (
            <button
              type="button"
              onClick={() => {
                setEditText(m.text || "");
                setEditing(true);
              }}
              className="rounded p-1 hover:bg-black/10"
              aria-label="Edit message"
              title="Edit"
            >
              <FiEdit2 size={13} />
            </button>
          )} */}

          {/* {!deleted && onDelete && (
            <button
              type="button"
              onClick={() => setShowDeleteOptions(true)}
              className="rounded p-1 transition hover:bg-red-500/10 hover:text-red-500"
              aria-label="Delete message"
              title="Delete message"
            >
              <FiTrash2 size={13} />
            </button>
          )} */}

          {!deleted && (onReact || onPin || onForward) && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowActions((open) => !open)}
                className="rounded p-1"
                aria-label="More actions"
              >
                <FiMoreHorizontal size={14} />
              </button>
              {showActions && (
                <div
                  className="fixed inset-0 z-[99]"
                  onClick={() => setShowActions(false)}
                />
              )}
              {showActions && (
                <div
                  className="theme-popover fixed bottom-24 right-4 z-[100] min-w-[180px] rounded-xl border p-1 shadow-xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  {own && onEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditText(m.text || "");
                        setEditing(true);
                        setShowActions(false);
                      }}
                      className="menu-row flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
                    >
                      <FiEdit2 />
                      Edit
                    </button>
                  )}

                  {onReact && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowReactions(true);
                        setShowActions(false);
                      }}
                      className="menu-row flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
                    >
                      <FiHeart /> React
                    </button>
                  )}
                  {onPin && (
                    <button
                      type="button"
                      onClick={() => {
                        onPin?.(m._id);
                        setShowActions(false);
                      }}
                      className="menu-row flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
                    >
                      <FiStar /> {m.isPinned ? "Unpin" : "Pin"}
                    </button>
                  )}
                  {onForward && (
                    <button
                      type="button"
                      onClick={() => {
                        onForward?.(m);
                        setShowActions(false);
                      }}
                      className="menu-row flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm"
                    >
                      <FiShare2 /> Forward
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteOptions(true);
                        setShowActions(false);
                      }}
                      className="menu-row flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-500"
                    >
                      <FiTrash2 />
                      Delete
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showReactions && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/30"
          onClick={() => setShowReactions(false)}
        >
          <div
            className="theme-popover flex gap-2 rounded-full border p-2 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            {reactionOptions.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onReact?.(m._id, emoji);
                  setShowReactions(false);
                }}
                className="rounded-full p-2 text-xl hover:bg-black/10"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {showDeleteOptions && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-4 sm:items-center"
          onClick={() => setShowDeleteOptions(false)}
        >
          <div
            className="theme-panel w-full max-w-sm rounded-2xl p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Delete message?</h3>
                <p className="theme-muted mt-1 text-xs">
                  Choose how you want to remove it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteOptions(false)}
                className="rounded-full p-2 hover:bg-black/10"
                aria-label="Close delete options"
              >
                <FiX />
              </button>
            </div>

            <div className="space-y-2">
              {own && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(m._id, "everyone");
                    setShowDeleteOptions(false);
                  }}
                  className="w-full rounded-xl bg-red-600 px-4 py-3 text-left font-medium text-white hover:bg-red-500"
                >
                  Delete for everyone
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onDelete(m._id, "me");
                  setShowDeleteOptions(false);
                }}
                className="theme-soft w-full rounded-xl px-4 py-3 text-left font-medium"
              >
                Delete for me
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
