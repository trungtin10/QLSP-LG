import express from "express";
import rateLimit from "express-rate-limit";
import {
    changeToolPassword,
    createToolUser,
    deleteToolUser,
    getToolUsers,
    resetToolDevices,
    toolLogin,
    updateToolUser,
    verifyToolToken,
} from "../controllers/toolController.js";
import { authorizeRoles, protect } from "../middlewares/authMiddleware.js";

const router = express.Router();

const toolLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: {
        ok: false,
        message: "Quá nhiều lần thử đăng nhập. Vui lòng đợi 15 phút rồi thử lại.",
    },
});

const passwordChangeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: {
        ok: false,
        message: "Quá nhiều lần thử đổi mật khẩu. Vui lòng đợi 15 phút rồi thử lại.",
    },
});

router.post("/login", toolLoginLimiter, toolLogin);
router.post("/verify", verifyToolToken);
router.post("/change-password", passwordChangeLimiter, changeToolPassword);

router.get("/admin/users", protect, authorizeRoles("superadmin", "admin"), getToolUsers);
router.post("/admin/users", protect, authorizeRoles("superadmin", "admin"), createToolUser);
router.put("/admin/users/:id", protect, authorizeRoles("superadmin", "admin"), updateToolUser);
router.delete("/admin/users/:id", protect, authorizeRoles("superadmin"), deleteToolUser);
router.post(
    "/admin/users/:id/reset-devices",
    protect,
    authorizeRoles("superadmin", "admin"),
    resetToolDevices
);

export default router;
