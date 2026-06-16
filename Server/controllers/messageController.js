const Message = require("../models/Message");
const mongoose = require("mongoose");
const Room = require("../models/Room");
const Conversation = require("../models/Conversation");

const messagePopulate = [
  { path: "sender", select: "name email avatar" },
  { path: "readBy.user", select: "name" },
  { path: "reactions.user", select: "name" },
  { path: "mentions", select: "name" },
  {
    path: "replyTo",
    select: "text sender attachments isDeleted",
    populate: { path: "sender", select: "name" },
  },
];

const getMessageAccess = async (message, userId) => {
  if (message.room) {
    return Room.exists({ _id: message.room, members: userId });
  }
  return Conversation.exists({ _id: message.conversation, participants: userId });
};

// Get Messages By Room
exports.getRoomMessages = async (req, res) => {
  try {
    const room = await Room.findOne({
      _id: req.params.roomId,
      members: req.user._id,
    });

    if (!room) {
      return res.status(403).json({
        success: false,
        message: "You are not a member of this group",
      });
    }

    const messages = await Message.find({
      room: req.params.roomId,
      hiddenFor: { $ne: req.user._id },
    })
      .populate(messagePopulate)
      .sort({ createdAt: 1 });

    res.status(200).json({
      success: true,
      messages,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

exports.editMessage = async (req, res) => {
  try {
    const text = req.body.text?.trim();
    const message = await Message.findById(req.params.messageId);

    if (!message) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own messages",
      });
    }

    if (message.isDeleted) {
      return res.status(400).json({
        success: false,
        message: "Deleted messages cannot be edited",
      });
    }

    if (!text) {
      return res.status(400).json({ success: false, message: "Message cannot be empty" });
    }

    message.text = text;
    message.editedAt = new Date();
    await message.save();
    await message.populate(messagePopulate);

    const targetId = message.room?.toString() || message.conversation?.toString();
    const io = req.app.get("io");
    if (io && targetId) {
      io.to(targetId).emit("message-edited", message);
    }

    res.status(200).json({ success: true, message });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.markMessagesRead = async (req, res) => {
  try {
    const { roomId, conversationId } = req.body;

    if (!roomId && !conversationId) {
      return res.status(400).json({ success: false, message: "Chat id is required" });
    }

    if (roomId) {
      const room = await Room.findOne({ _id: roomId, members: req.user._id });
      if (!room) {
        return res.status(403).json({ success: false, message: "Not authorized" });
      }
    }

    if (conversationId) {
      const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: req.user._id,
      });
      if (!conversation) {
        return res.status(403).json({ success: false, message: "Not authorized" });
      }
    }

    const filter = {
      sender: { $ne: req.user._id },
      "readBy.user": { $ne: req.user._id },
      ...(roomId ? { room: roomId } : { conversation: conversationId }),
    };
    const readAt = new Date();

    await Message.updateMany(filter, {
      $push: { readBy: { user: req.user._id, readAt } },
    });

    const targetId = roomId || conversationId;
    const io = req.app.get("io");
    if (io) {
      io.to(targetId).emit("messages-read", {
        roomId,
        conversationId,
        userId: req.user._id.toString(),
        readAt,
      });
    }

    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.reactToMessage = async (req, res) => {
  try {
    const emoji = req.body.emoji?.trim();
    const message = await Message.findById(req.params.messageId);
    if (!message || message.isDeleted) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }
    if (!(await getMessageAccess(message, req.user._id))) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    message.reactions = message.reactions.filter(
      (reaction) => reaction.user.toString() !== req.user._id.toString(),
    );
    if (emoji) message.reactions.push({ emoji, user: req.user._id });
    await message.save();
    await message.populate(messagePopulate);

    const targetId = message.room?.toString() || message.conversation?.toString();
    req.app.get("io")?.to(targetId).emit("message-updated", message);
    res.status(200).json({ success: true, message });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.togglePinMessage = async (req, res) => {
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message || message.isDeleted) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }
    if (!(await getMessageAccess(message, req.user._id))) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    message.isPinned = !message.isPinned;
    message.pinnedAt = message.isPinned ? new Date() : null;
    message.pinnedBy = message.isPinned ? req.user._id : null;
    await message.save();
    await message.populate(messagePopulate);

    const targetId = message.room?.toString() || message.conversation?.toString();
    req.app.get("io")?.to(targetId).emit("message-updated", message);
    res.status(200).json({ success: true, message });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.forwardMessage = async (req, res) => {
  try {
    const { roomId, conversationId } = req.body;
    const original = await Message.findById(req.params.messageId);
    if (!original || original.isDeleted) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }
    if (!(await getMessageAccess(original, req.user._id))) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    if (roomId && !(await Room.exists({ _id: roomId, members: req.user._id }))) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }
    if (conversationId && !(await Conversation.exists({
      _id: conversationId,
      participants: req.user._id,
    }))) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }
    if (!roomId && !conversationId) {
      return res.status(400).json({ success: false, message: "Forward destination required" });
    }

    const forwarded = await Message.create({
      sender: req.user._id,
      room: roomId || null,
      conversation: conversationId || null,
      text: original.text,
      attachments: original.attachments,
      forwardedFrom: original._id,
      readBy: [{ user: req.user._id, readAt: new Date() }],
    });
    if (conversationId) {
      await Conversation.findByIdAndUpdate(conversationId, {
        lastMessage: forwarded._id,
        updatedAt: new Date(),
      });
    }
    await forwarded.populate(messagePopulate);
    const targetId = roomId || conversationId;
    req.app.get("io")?.to(targetId).emit("receive-message", forwarded);
    res.status(201).json({ success: true, message: forwarded });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Delete a message for the current user or replace it for everyone
exports.deleteMessage = async (req, res) => {
  try {
    const { messageId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(messageId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message id",
      });
    }

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    const roomId = message.room?.toString();
    const conversationId = message.conversation?.toString();
    const targetId = roomId || conversationId;
    const mode = req.body.mode === "me" ? "me" : "everyone";

    if (roomId) {
      const room = await Room.findOne({ _id: roomId, members: req.user._id });
      if (!room) {
        return res.status(403).json({ success: false, message: "Not authorized" });
      }
    } else {
      const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: req.user._id,
      });
      if (!conversation) {
        return res.status(403).json({ success: false, message: "Not authorized" });
      }
    }

    if (mode === "me") {
      if (!message.hiddenFor.some((userId) => userId.toString() === req.user._id.toString())) {
        message.hiddenFor.push(req.user._id);
        await message.save();
      }

      return res.status(200).json({
        success: true,
        mode,
        message: "Message deleted for you",
      });
    }

    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own messages for everyone",
      });
    }

    message.isDeleted = true;
    message.deletedAt = new Date();
    message.deletedBy = req.user._id;
    message.text = "";
    message.attachments = [];
    message.replyTo = null;
    message.editedAt = null;
    await message.save();

    const io = req.app.get("io");
    if (io && targetId) {
      io.to(targetId).emit("message-deleted", {
        messageId: message._id.toString(),
        roomId,
        conversationId,
        mode,
        deletedAt: message.deletedAt,
      });
    }

    res.status(200).json({
      success: true,
      mode,
      message: "Message deleted for everyone",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Upload a file (image/video)
exports.uploadFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    const file = req.file;

    const url = `${req.protocol}://${req.get("host")}/uploads/${file.filename}`;

    const mime = file.mimetype || "";

    const isVoiceRecording = file.originalname?.startsWith("voice-") || file.filename?.startsWith("voice-");

    const type = isVoiceRecording || mime.startsWith("audio")
      ? "audio"
      : mime.startsWith("image")
      ? "image"
      : mime.startsWith("video")
        ? "video"
        : "file";

    res.status(200).json({
      success: true,
      file: {
        url,
        filename: file.filename,
        mimeType: mime,
        type,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
