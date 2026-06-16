const express = require("express");
const fs = require("fs");
const multer = require("multer");
const path = require("path");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

const {
  registerUser,
  loginUser,
  logoutUser,
  getProfile,
  updateProfile,
  getUsers,
} = require("../controllers/authController");

const uploadDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `avatar-${Date.now()}-${Math.random().toString(36).slice(2, 9)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Avatar must be an image"));
    }
    cb(null, true);
  },
});

router.post("/register", registerUser);

router.post("/login", loginUser);

router.post("/logout", logoutUser);
router.get("/profile", protect, getProfile);
router.get("/users", protect, getUsers);
router.put("/profile", protect, (req, res, next) => {
  upload.single("avatar")(req, res, (error) => {
    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    next();
  });
}, updateProfile);

module.exports = router;
