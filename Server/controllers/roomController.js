const Room = require("../models/Room");
const generateRoomCode = require("../utils/generateRoomCode");
const Message = require("../models/Message");

// Create Room
exports.createRoom = async (req, res) => {
  try {
    const roomName = req.body.roomName?.trim();

    if (!roomName) {
      return res.status(400).json({
        success: false,
        message: "Group name is required",
      });
    }

    const roomNameNormalized = roomName.toLowerCase();
    const existingRoom = await Room.findOne({
      $or: [{ roomNameNormalized }, { roomName }],
    }).collation({ locale: "en", strength: 2 });

    if (existingRoom) {
      return res.status(409).json({
        success: false,
        message: "A group with this name already exists",
      });
    }

    const room = await Room.create({
      roomName,
      roomNameNormalized,
      roomCode: generateRoomCode(),
      createdBy: req.user._id,
      members: [req.user._id],
    });

    res.status(201).json({
      success: true,
      room,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A group with this name already exists",
      });
    }

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Join Room
exports.joinRoom = async (req, res) => {
  try {
    const { roomCode } = req.body;

    const room = await Room.findOne({
      roomCode,
    });

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room Not Found",
      });
    }

    if (room.createdBy.toString() === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: "You created this group, so you cannot join it again",
      });
    }

    const alreadyJoined = room.members.some(
      (member) => member.toString() === req.user._id.toString(),
    );

    if (alreadyJoined) {
      return res.status(400).json({
        success: false,
        message: "You are already a member of this group",
      });
    }

    room.members.push(req.user._id);
    await room.save();

    const io = req.app.get("io");
    if (io) {
      const roomId = room._id.toString();
      const sysMsg = {
        _id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        roomId,
        type: "system",
        action: "join",
        text: `${req.user.name} joined the group`,
        createdAt: new Date(),
      };

      io.to(roomId).emit("system-message", sysMsg);
    }

    res.status(200).json({
      success: true,
      room,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// My Rooms
exports.getMyRooms = async (req, res) => {
  try {
    const rooms = await Room.find({
      members: req.user._id,
    }).lean();

    const roomsWithUnread = await Promise.all(rooms.map(async (room) => ({
      ...room,
      unreadCount: await Message.countDocuments({
        room: room._id,
        sender: { $ne: req.user._id },
        "readBy.user": { $ne: req.user._id },
        hiddenFor: { $ne: req.user._id },
      }),
    })));

    res.status(200).json({
      success: true,
      rooms: roomsWithUnread,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Single Room
exports.getRoomById = async (req, res) => {
  try {
    const room = await Room.findById(req.params.id)
      .populate("createdBy", "name email avatar isOnline lastSeen")
      .populate("members", "name email avatar isOnline lastSeen");

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room Not Found",
      });
    }

    res.status(200).json({
      success: true,
      room,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Leave Room
exports.leaveRoom = async (req, res) => {
  try {
    const { roomId } = req.body;

    const room = await Room.findById(roomId);

    if (!room) {
      return res.status(404).json({
        success: false,
        message: "Room Not Found",
      });
    }

    if (room.createdBy.toString() === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: "Group admin cannot leave the group. Delete the group instead",
      });
    }

    room.members = room.members.filter(
      (m) => m.toString() !== req.user._id.toString(),
    );

    await room.save();

    res.status(200).json({
      success: true,
      room,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Delete Room (creator only)
exports.deleteRoom = async (req, res) => {
  try {
    const roomId = req.params.id;

    const room = await Room.findById(roomId);

    if (!room) {
      return res.status(404).json({ success: false, message: "Room Not Found" });
    }

    if (room.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Not Authorized" });
    }

    // delete messages for this room
    await Message.deleteMany({ room: room._id });
    await room.deleteOne();


    
    // notify via socket
    const io = req.app.get("io");
    if (io) {
      io.to(roomId).emit("room-deleted", { roomId });
    }

    res.status(200).json({ success: true, message: "Room Deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Remove member (admin only)
exports.removeMember = async (req, res) => {
  try {
    const roomId = req.params.id;
    const { memberId } = req.body;

    if (!memberId) {
      return res.status(400).json({ success: false, message: "memberId required" });
    }

    const room = await Room.findById(roomId).populate("members", "name email");

    if (!room) {
      return res.status(404).json({ success: false, message: "Room Not Found" });
    }

    if (room.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Not Authorized" });
    }

    if (memberId.toString() === room.createdBy.toString()) {
      return res.status(400).json({ success: false, message: "Cannot remove creator" });
    }

    const exists = room.members.some((m) => m._id.toString() === memberId.toString());
    if (!exists) {
      return res.status(400).json({ success: false, message: "Member not in room" });
    }

    room.members = room.members.filter((m) => m._id.toString() !== memberId.toString());
    await room.save();

    // emit updated members and system message
    const io = req.app.get("io");
    const membersPublic = room.members.map((m) => ({ _id: m._id, name: m.name }));

    if (io) {
      io.to(roomId).emit("room-members", { roomId, members: membersPublic, count: membersPublic.length });

      const sysMsg = {
        _id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        type: "system",
        action: "remove",
        text: `A member was removed by the admin`,
        createdAt: new Date(),
      };

      io.to(roomId).emit("system-message", sysMsg);
    }

    res.status(200).json({ success: true, room });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
