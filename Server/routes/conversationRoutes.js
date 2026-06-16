const express = require("express");
const protect = require("../middleware/authMiddleware");
const {
  createConversation,
  getConversation,
  getConversationMessages,
  getConversations,
  deleteConversation,
} = require("../controllers/conversationController");

const router = express.Router();

router.get("/", protect, getConversations);
router.post("/", protect, createConversation);
router.get("/:id/messages", protect, getConversationMessages);
router.get("/:id", protect, getConversation);
router.delete("/:id", protect, deleteConversation);

module.exports = router;
