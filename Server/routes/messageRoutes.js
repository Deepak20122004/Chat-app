const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
	getRoomMessages,
	uploadFile,
	deleteMessage,
	editMessage,
	markMessagesRead,
	reactToMessage,
	togglePinMessage,
	forwardMessage,
} = require("../controllers/messageController");

// multer storage
const uploadDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
	destination: function (req, file, cb) {
		cb(null, uploadDir);
	},
	filename: function (req, file, cb) {
		const ext = path.extname(file.originalname);
		const name = Date.now() + "-" + Math.random().toString(36).slice(2, 9) + ext;
		cb(null, name);
	},
});

const upload = multer({ storage });

router.post("/upload", protect, upload.single("file"), uploadFile);
router.post("/read", protect, markMessagesRead);
router.post("/:messageId/react", protect, reactToMessage);
router.post("/:messageId/pin", protect, togglePinMessage);
router.post("/:messageId/forward", protect, forwardMessage);

router.delete("/:messageId", protect, deleteMessage);
router.put("/:messageId", protect, editMessage);

router.get("/:roomId", protect, getRoomMessages);

module.exports = router;
