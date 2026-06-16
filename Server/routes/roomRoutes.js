const express = require("express");

const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
  createRoom,
  joinRoom,
  getMyRooms,
  getRoomById,
  leaveRoom,
  removeMember,
  deleteRoom,
} = require("../controllers/roomController");

router.post("/create", protect, createRoom);

router.post("/join", protect, joinRoom);

router.get("/my-rooms", protect, getMyRooms);

router.get("/:id", protect, getRoomById);

router.post("/leave", protect, leaveRoom);

router.delete("/:id", protect, deleteRoom);
router.post("/:id/remove-member", protect, removeMember);

module.exports = router;
