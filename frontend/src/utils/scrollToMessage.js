export default function scrollToMessage(messageId) {
  if (!messageId) return;

  const targetMessage = document.getElementById(`message-${messageId}`);
  if (!targetMessage) return;

  targetMessage.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });

  targetMessage.classList.add("reply-highlight");

  setTimeout(() => {
    targetMessage.classList.remove("reply-highlight");
  }, 2000);
}
