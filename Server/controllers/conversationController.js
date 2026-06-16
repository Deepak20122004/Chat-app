const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");

const populateConversation = (query) =>
  query
    .populate("participants", "name email avatar isOnline lastSeen")
    .populate({
      path: "lastMessage",
      populate: [
        { path: "sender", select: "name email avatar" },
        {
          path: "replyTo",
          select: "text sender isDeleted",
          populate: { path: "sender", select: "name" },
        },
      ],
    });

exports.getConversations = async (req, res) => {
  try {
    const conversations = await populateConversation(
      Conversation.find({ participants: req.user._id }).sort({ updatedAt: -1 }),
    );
    const data = await Promise.all(
      conversations.map(async (conversation) => ({
        ...conversation.toObject(),
        unreadCount: await Message.countDocuments({
          conversation: conversation._id,
          sender: { $ne: req.user._id },
          "readBy.user": { $ne: req.user._id },
          hiddenFor: { $ne: req.user._id },
        }),
      })),
    );

    res.status(200).json({ success: true, conversations: data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createConversation = async (req, res) => {
  try {
    const { userId } = req.body;

    if (!userId || userId.toString() === req.user._id.toString()) {
      return res
        .status(400)
        .json({ success: false, message: "Select another user" });
    }

    const otherUser = await User.findById(userId);
    if (!otherUser) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const participantKey = [req.user._id.toString(), userId.toString()]
      .sort()
      .join(":");
    let conversation = await Conversation.findOne({ participantKey });

    if (!conversation) {
      conversation = await Conversation.create({
        participants: [req.user._id, userId],
        participantKey,
      });
    }

    conversation = await populateConversation(
      Conversation.findById(conversation._id),
    );
    res.status(200).json({ success: true, conversation });
  } catch (error) {
    if (error?.code === 11000) {
      const participantKey = [
        req.user._id.toString(),
        req.body.userId.toString(),
      ]
        .sort()
        .join(":");
      const conversation = await populateConversation(
        Conversation.findOne({ participantKey }),
      );
      return res.status(200).json({ success: true, conversation });
    }

    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getConversation = async (req, res) => {
  try {
    const conversation = await populateConversation(
      Conversation.findOne({
        _id: req.params.id,
        participants: req.user._id,
      }),
    );

    if (!conversation) {
      return res
        .status(404)
        .json({ success: false, message: "Conversation not found" });
    }

    res.status(200).json({ success: true, conversation });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getConversationMessages = async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      participants: req.user._id,
    });

    if (!conversation) {
      return res
        .status(404)
        .json({ success: false, message: "Conversation not found" });
    }

    const messages = await Message.find({
      conversation: conversation._id,
      hiddenFor: { $ne: req.user._id },
    })
      .populate("sender", "name email avatar")
      .populate("readBy.user", "name")
      .populate({
        path: "replyTo",
        select: "_id text sender attachments isDeleted",
        populate: { path: "sender", select: "name" },
      })
      .sort({ createdAt: 1 });

    res.status(200).json({ success: true, messages });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteConversation = async (req, res) => {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      participants: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // Delete all messages of this conversation
    await Message.deleteMany({
      conversation: conversation._id,
    });

    // Delete conversation
    await Conversation.findByIdAndDelete(conversation._id);

    res.status(200).json({
      success: true,
      message: "Conversation and all messages deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
