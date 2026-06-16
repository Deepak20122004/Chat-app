const jwt = require("jsonwebtoken");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Room = require("../models/Room");
const User = require("../models/User");

const roomMembers = {};
const userSockets = new Map();
const activeGroupCalls = new Map();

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

const callStatusText = (callType, status) => {
  const label = callType === "video" ? "Video call" : "Voice call";
  if (status === "declined") return `${label} declined`;
  if (status === "missed") return `Missed ${label.toLowerCase()}`;
  return `${label} ended`;
};

const createCallMessage = async (io, socket, { roomId, conversationId, userId, callType, status }) => {
  const targetId = roomId || conversationId;
  if (!targetId || !["voice", "video"].includes(callType)) return;

  let roomDoc = null;
  let conversationDoc = null;

  if (roomId) {
    roomDoc = await Room.findOne({
      _id: roomId,
      members: socket.data.user._id,
    });
    if (!roomDoc) return;
  } else {
    if (!userId) return;
    conversationDoc = await Conversation.findOne({
      _id: conversationId,
      participants: { $all: [socket.data.user._id, userId] },
    });
    if (!conversationDoc) return;
  }

  const message = await Message.create({
    sender: socket.data.user._id,
    room: roomId || null,
    conversation: conversationId || null,
    text: callStatusText(callType, status),
    readBy: [{ user: socket.data.user._id, readAt: new Date() }],
  });

  if (conversationId) {
    await Conversation.findByIdAndUpdate(conversationId, {
      lastMessage: message._id,
      updatedAt: new Date(),
    });
  }

  await message.populate(messagePopulate);
  io.to(targetId).emit("receive-message", message);
  if (roomDoc) {
    roomDoc.members.forEach((memberId) => {
      if (memberId.toString() !== socket.data.user._id) {
        io.to(`user:${memberId}`).emit("group-message-notification", message);
      }
    });
  }
};

const getMembers = (roomId) => {
  const map = roomMembers[roomId];
  if (!map) return [];

  return Array.from(map.entries()).map(([id, value]) => ({
    _id: id,
    name: value.name,
    avatar: value.avatar || "",
  }));
};

const emitMembers = (io, roomId) => {
  const members = getMembers(roomId);
  io.to(roomId).emit("room-members", { roomId, members, count: members.length });
};

const removeSocketFromRoom = (io, socket, roomId) => {
  if (!roomId || !socket.data.user) return;

  socket.leave(roomId);
  socket.data.rooms.delete(roomId);

  const map = roomMembers[roomId];
  const entry = map?.get(socket.data.user._id);
  if (!entry) return;

  entry.sockets.delete(socket.id);
  if (entry.sockets.size === 0) map.delete(socket.data.user._id);
  if (map.size === 0) delete roomMembers[roomId];
  emitMembers(io, roomId);
};

const addOnlineSocket = async (io, socket) => {
  const userId = socket.data.user._id;
  const sockets = userSockets.get(userId) || new Set();
  const wasOffline = sockets.size === 0;
  sockets.add(socket.id);
  userSockets.set(userId, sockets);

  socket.join(`user:${userId}`);

  if (wasOffline) {
    await User.findByIdAndUpdate(userId, { isOnline: true });
    io.emit("presence-changed", { userId, isOnline: true, lastSeen: null });
  }
};

const removeOnlineSocket = async (io, socket) => {
  const userId = socket.data.user?._id;
  if (!userId) return;

  const sockets = userSockets.get(userId);
  sockets?.delete(socket.id);

  if (!sockets || sockets.size === 0) {
    userSockets.delete(userId);
    const lastSeen = new Date();
    await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen });
    io.emit("presence-changed", { userId, isOnline: false, lastSeen });
  }
};

const getGroupCall = (callId) => activeGroupCalls.get(callId);

const leaveGroupCall = (io, socket, callId, notify = true) => {
  const session = getGroupCall(callId);
  if (!session) return;

  const participant = session.participants.get(socket.data.user._id);
  participant?.sockets.delete(socket.id);
  socket.leave(`call:${callId}`);

  if (participant && participant.sockets.size === 0) {
    session.participants.delete(socket.data.user._id);
    if (notify) {
      socket.to(`call:${callId}`).emit("group-call-user-left", {
        callId,
        userId: socket.data.user._id,
      });
    }
  }

  if (session.participants.size === 0) {
    activeGroupCalls.delete(callId);
  }
};

const endGroupCall = async (io, socket, { callId, status = "ended" } = {}) => {
  const session = getGroupCall(callId);
  if (!session) return;

  activeGroupCalls.delete(callId);
  io.to(`call:${callId}`).emit("group-call-ended", {
    callId,
    roomId: session.roomId,
    callType: session.callType,
    status,
    from: socket.data.user,
  });

  try {
    const room = await Room.findById(session.roomId).select("members");
    room?.members?.forEach((memberId) => {
      if (memberId.toString() !== socket.data.user._id) {
        io.to(`user:${memberId}`).emit("group-call-ended", {
          callId,
          roomId: session.roomId,
          callType: session.callType,
          status,
          from: socket.data.user,
        });
      }
    });

    await createCallMessage(io, socket, {
      roomId: session.roomId,
      callType: session.callType,
      status,
    });
  } catch (error) {
    console.log("group call end error", error.message);
  }
};

const socketHandler = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Not authorized"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("name email avatar");
      if (!user) return next(new Error("User not found"));

      socket.data.user = {
        _id: user._id.toString(),
        name: user.name,
        email: user.email,
        avatar: user.avatar,
      };
      next();
    } catch {
      next(new Error("Not authorized"));
    }
  });

  io.on("connection", async (socket) => {
    socket.data.rooms = new Set();
    socket.data.conversations = new Set();
    await addOnlineSocket(io, socket);

    socket.on("join-room", async (payload) => {
      try {
        const roomId = typeof payload === "string" ? payload : payload?.roomId;
        if (!roomId) return;

        const room = await Room.findOne({
          _id: roomId,
          members: socket.data.user._id,
        });
        if (!room) return;

        if (!roomMembers[roomId]) roomMembers[roomId] = new Map();
        const existing = roomMembers[roomId].get(socket.data.user._id) || {
          name: socket.data.user.name,
          avatar: socket.data.user.avatar,
          sockets: new Set(),
        };

        socket.join(roomId);
        socket.data.rooms.add(roomId);
        existing.sockets.add(socket.id);
        roomMembers[roomId].set(socket.data.user._id, existing);
        emitMembers(io, roomId);
      } catch (error) {
        console.log("join-room error", error.message);
      }
    });

    socket.on("join-conversation", async ({ conversationId } = {}) => {
      try {
        if (!conversationId) return;
        const conversation = await Conversation.findOne({
          _id: conversationId,
          participants: socket.data.user._id,
        });
        if (!conversation) return;

        socket.join(conversationId);
        socket.data.conversations.add(conversationId);
      } catch (error) {
        console.log("join-conversation error", error.message);
      }
    });

    socket.on("leave-socket-room", ({ roomId } = {}) => {
      removeSocketFromRoom(io, socket, roomId);
    });

    socket.on("leave-room", ({ roomId } = {}) => {
      removeSocketFromRoom(io, socket, roomId);
    });

    socket.on("leave-conversation", ({ conversationId } = {}) => {
      if (!conversationId) return;
      socket.leave(conversationId);
      socket.data.conversations.delete(conversationId);
    });

    socket.on("typing-start", async ({ roomId, conversationId } = {}) => {
      const targetId = roomId || conversationId;
      if (!targetId) return;

      const allowed = roomId
        ? await Room.exists({ _id: roomId, members: socket.data.user._id })
        : await Conversation.exists({ _id: conversationId, participants: socket.data.user._id });
      if (!allowed) return;

      socket.to(targetId).emit("typing-changed", {
        roomId,
        conversationId,
        user: socket.data.user,
        isTyping: true,
      });
    });

    socket.on("typing-stop", async ({ roomId, conversationId } = {}) => {
      const targetId = roomId || conversationId;
      if (!targetId) return;

      const allowed = roomId
        ? await Room.exists({ _id: roomId, members: socket.data.user._id })
        : await Conversation.exists({ _id: conversationId, participants: socket.data.user._id });
      if (!allowed) return;

      socket.to(targetId).emit("typing-changed", {
        roomId,
        conversationId,
        user: socket.data.user,
        isTyping: false,
      });
    });

    socket.on("send-message", async (data = {}, acknowledge) => {
      try {
        const { roomId, conversationId, text, attachments, replyTo, mentions } = data;
        const targetId = roomId || conversationId;
        let conversationDoc = null;
        let roomDoc = null;
        if (!targetId || (!text?.trim() && !attachments?.length)) return;

        if (roomId) {
          roomDoc = await Room.findOne({
            _id: roomId,
            members: socket.data.user._id,
          });
          if (!roomDoc) throw new Error("Not authorized for this group");
        } else {
          conversationDoc = await Conversation.findOne({
            _id: conversationId,
            participants: socket.data.user._id,
          });
          if (!conversationDoc) throw new Error("Not authorized for this conversation");
        }

        if (replyTo) {
          const repliedMessage = await Message.findOne({
            _id: replyTo,
            isDeleted: false,
            ...(roomId ? { room: roomId } : { conversation: conversationId }),
          });
          if (!repliedMessage) throw new Error("Reply message not found");
        }

        const message = await Message.create({
          sender: socket.data.user._id,
          room: roomId || null,
          conversation: conversationId || null,
          text: text?.trim() || "",
          attachments: attachments || [],
          replyTo: replyTo || null,
          mentions: mentions || [],
          readBy: [{ user: socket.data.user._id, readAt: new Date() }],
        });

        if (conversationId) {
          await Conversation.findByIdAndUpdate(conversationId, {
            lastMessage: message._id,
            updatedAt: new Date(),
          });
        }

        await message.populate(messagePopulate);
        io.to(targetId).emit("receive-message", message);
        if (conversationDoc) {
          conversationDoc.participants.forEach((participantId) => {
            if (participantId.toString() !== socket.data.user._id) {
              io.to(`user:${participantId}`).emit("private-message-notification", message);
            }
          });
        }
        if (roomDoc) {
          roomDoc.members.forEach((memberId) => {
            if (memberId.toString() !== socket.data.user._id) {
              io.to(`user:${memberId}`).emit("group-message-notification", message);
            }
          });
        }
        acknowledge?.({ success: true, message });
      } catch (error) {
        acknowledge?.({ success: false, message: error.message });
      }
    });

    socket.on("call-user", ({ userId, offer, callType, roomId, conversationId } = {}) => {
      if (!userId || !offer || !["voice", "video"].includes(callType)) return;
      io.to(`user:${userId}`).emit("incoming-call", {
        from: socket.data.user,
        offer,
        callType,
        roomId,
        conversationId,
      });
    });

    socket.on("answer-call", ({ userId, answer, roomId, conversationId } = {}) => {
      if (!userId || !answer) return;
      io.to(`user:${userId}`).emit("call-answered", {
        from: socket.data.user,
        answer,
        roomId,
        conversationId,
      });
    });

    socket.on("ice-candidate", ({ userId, candidate } = {}) => {
      if (!userId || !candidate) return;
      io.to(`user:${userId}`).emit("ice-candidate", {
        from: socket.data.user,
        candidate,
      });
    });

    socket.on("end-call", async ({ userId, callType, status = "ended", roomId, conversationId } = {}) => {
      if (!userId && !roomId) return;
      if (userId) {
        io.to(`user:${userId}`).emit("call-ended", {
          from: socket.data.user,
          callType,
          status,
          roomId,
          conversationId,
        });
      }

      try {
        await createCallMessage(io, socket, {
          roomId,
          conversationId,
          userId,
          callType,
          status,
        });
      } catch (error) {
        console.log("call message error", error.message);
      }
    });

    socket.on("group-call-start", async ({ roomId, callId, callType } = {}) => {
      try {
        if (!roomId || !callId || !["voice", "video"].includes(callType)) return;

        const room = await Room.findOne({
          _id: roomId,
          members: socket.data.user._id,
        }).populate("members", "name email avatar");
        if (!room) return;

        const session = {
          callId,
          roomId,
          callType,
          startedBy: socket.data.user,
          participants: new Map(),
        };
        session.participants.set(socket.data.user._id, {
          user: socket.data.user,
          sockets: new Set([socket.id]),
        });
        activeGroupCalls.set(callId, session);
        socket.join(`call:${callId}`);

        room.members.forEach((member) => {
          const memberId = member._id.toString();
          if (memberId === socket.data.user._id) return;
          io.to(`user:${memberId}`).emit("incoming-group-call", {
            callId,
            roomId,
            roomName: room.roomName,
            from: socket.data.user,
            callType,
          });
        });
      } catch (error) {
        console.log("group-call-start error", error.message);
      }
    });

    socket.on("group-call-join", async ({ roomId, callId } = {}) => {
      try {
        const session = getGroupCall(callId);
        if (!roomId || !session || session.roomId !== roomId) return;

        const allowed = await Room.exists({ _id: roomId, members: socket.data.user._id });
        if (!allowed) return;

        const existingParticipants = Array.from(session.participants.values()).map(({ user }) => user);
        socket.emit("group-call-existing-participants", {
          callId,
          roomId,
          participants: existingParticipants,
        });

        const participant = session.participants.get(socket.data.user._id) || {
          user: socket.data.user,
          sockets: new Set(),
        };
        participant.sockets.add(socket.id);
        session.participants.set(socket.data.user._id, participant);
        socket.join(`call:${callId}`);

        socket.to(`call:${callId}`).emit("group-call-user-joined", {
          callId,
          roomId,
          user: socket.data.user,
        });
      } catch (error) {
        console.log("group-call-join error", error.message);
      }
    });

    socket.on("group-call-offer", ({ callId, toUserId, offer } = {}) => {
      if (!callId || !toUserId || !offer || !getGroupCall(callId)) return;
      io.to(`user:${toUserId}`).emit("group-call-offer", {
        callId,
        from: socket.data.user,
        offer,
      });
    });

    socket.on("group-call-answer", ({ callId, toUserId, answer } = {}) => {
      if (!callId || !toUserId || !answer || !getGroupCall(callId)) return;
      io.to(`user:${toUserId}`).emit("group-call-answer", {
        callId,
        from: socket.data.user,
        answer,
      });
    });

    socket.on("group-call-ice-candidate", ({ callId, toUserId, candidate } = {}) => {
      if (!callId || !toUserId || !candidate || !getGroupCall(callId)) return;
      io.to(`user:${toUserId}`).emit("group-call-ice-candidate", {
        callId,
        from: socket.data.user,
        candidate,
      });
    });

    socket.on("group-call-leave", ({ callId } = {}) => {
      if (!callId) return;
      leaveGroupCall(io, socket, callId);
    });

    socket.on("group-call-end", async ({ callId, status = "ended" } = {}) => {
      if (!callId) return;
      await endGroupCall(io, socket, { callId, status });
    });

    socket.on("disconnect", async () => {
      for (const callId of activeGroupCalls.keys()) {
        leaveGroupCall(io, socket, callId);
      }
      for (const roomId of socket.data.rooms) {
        removeSocketFromRoom(io, socket, roomId);
      }
      await removeOnlineSocket(io, socket);
    });
  });
};

module.exports = socketHandler;
