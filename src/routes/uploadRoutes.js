import express from "express";
import multer from "multer";
import { uploadBufferToS3 } from "../config/s3.js";
import { authenticate } from "../middleware/auth.js";
import { ApiError, asyncHandler } from "../utils/http.js";

const router = express.Router();

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.mimetype)) {
      return cb(new ApiError(400, "Only JPG, PNG, and WEBP files are allowed."));
    }

    cb(null, true);
  }
});

router.post(
  "/creator-image",
  authenticate,
  upload.single("image"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError(400, "Image file is required.");
    }

    const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `creators/${req.user.id}/${Date.now()}-${safeName}`;

    const imageUrl = await uploadBufferToS3({
      key,
      contentType: req.file.mimetype,
      body: req.file.buffer
    });

    res.status(201).json({ imageUrl, key });
  })
);

export default router;
