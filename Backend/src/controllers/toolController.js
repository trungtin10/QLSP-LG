import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";

const TOOL_ROLES = ["Admin", "ThuKy", "Viewer"];
const MAX_DEVICES_LIMIT = 100;

const getToolSecret = (res) => {
    const secret = process.env.TOOL_JWT_SECRET;
    if (!secret || secret.length < 32) {
        res.status(503).json({
            ok: false,
            message: "Máy chủ chưa được cấu hình TOOL_JWT_SECRET hợp lệ.",
        });
        return null;
    }
    return secret;
};

const getBearerToken = (req) => {
    const authorization = req.headers.authorization || "";
    if (authorization.startsWith("Bearer ")) {
        return authorization.slice(7).trim();
    }
    return typeof req.body?.token === "string" ? req.body.token.trim() : "";
};

const isToolAccessActive = (user, now = new Date()) => (
    user?.status === "active" &&
    user?.tool?.enabled === true &&
    (!user.tool.expiredAt || user.tool.expiredAt > now)
);

const isDeviceRegistered = (user, deviceId) => (
    user?.tool?.devices?.some((device) => device.deviceId === deviceId) || false
);

const makeToolUserResponse = (user) => ({
    id: user._id,
    username: user.username,
    fullName: user.fullName,
    customerName: user.tool.customerName,
    sanThi: user.tool.sanThi,
    role: user.tool.role,
    expiredAt: user.tool.expiredAt,
});

const activeDeviceFilter = (now) => ({
    status: "active",
    "tool.enabled": true,
    $or: [
        { "tool.expiredAt": null },
        { "tool.expiredAt": { $gt: now } },
    ],
});

const validateDevice = (deviceId, deviceName) => {
    if (typeof deviceId !== "string" || !deviceId.trim() || deviceId.length > 256) {
        return "Mã thiết bị không hợp lệ.";
    }
    if (deviceName !== undefined && (typeof deviceName !== "string" || deviceName.length > 160)) {
        return "Tên thiết bị không hợp lệ.";
    }
    return null;
};

const touchDevice = (userId, deviceId, deviceName, now) => {
    const fields = { "tool.devices.$.lastSeenAt": now };
    if (deviceName !== undefined) {
        fields["tool.devices.$.deviceName"] = deviceName;
    }

    return User.updateOne({
        _id: userId,
        ...activeDeviceFilter(now),
        "tool.devices.deviceId": deviceId,
    }, { $set: fields });
};

const issueToolToken = (user, deviceId, secret) => jwt.sign(
    {
        typ: "kqsh-tool",
        deviceId,
        tokenVersion: user.tool.tokenVersion || 0,
    },
    secret,
    {
        subject: user._id.toString(),
        expiresIn: process.env.TOOL_JWT_EXPIRES_IN || "12h",
    }
);

export const toolLogin = async (req, res) => {
    try {
        const secret = getToolSecret(res);
        if (!secret) return;

        const { username, password, deviceId, deviceName = "" } = req.body || {};
        const invalidDevice = validateDevice(deviceId, deviceName);
        if (typeof username !== "string" || !username.trim() ||
            typeof password !== "string" || !password ||
            password.length > 128 || invalidDevice) {
            return res.status(400).json({
                ok: false,
                message: invalidDevice || "Vui lòng nhập tên đăng nhập và mật khẩu hợp lệ.",
            });
        }

        const loginIdentifier = username.trim().toLowerCase();
        const user = await User.findOne({
            $or: [
                { username: loginIdentifier },
                { email: loginIdentifier },
            ],
        }).select("+password +tool.tokenVersion");

        if (!user || !(await user.comparePassword(password))) {
            return res.status(401).json({
                ok: false,
                message: "Tên đăng nhập hoặc mật khẩu không chính xác.",
            });
        }

        const now = new Date();
        if (!isToolAccessActive(user, now)) {
            return res.status(403).json({
                ok: false,
                message: user.status !== "active"
                    ? "Tài khoản website đang bị khóa."
                    : user.tool.enabled !== true
                        ? "Tài khoản chưa được bật quyền dùng Tool KQSH."
                        : "Tài khoản Tool KQSH đã hết hạn.",
            });
        }

        const deviceNameValue = deviceName.trim();
        let updateResult = await touchDevice(user._id, deviceId.trim(), deviceNameValue, now);
        if (updateResult.matchedCount === 0) {
            updateResult = await User.updateOne(
                {
                    _id: user._id,
                    ...activeDeviceFilter(now),
                    "tool.devices.deviceId": { $ne: deviceId.trim() },
                    $expr: {
                        $lt: [
                            { $size: { $ifNull: ["$tool.devices", []] } },
                            { $ifNull: ["$tool.maxDevices", 1] },
                        ],
                    },
                },
                {
                    $push: {
                        "tool.devices": {
                            deviceId: deviceId.trim(),
                            deviceName: deviceNameValue,
                            firstSeenAt: now,
                            lastSeenAt: now,
                        },
                    },
                }
            );
        }

        if (updateResult.matchedCount === 0) {
            updateResult = await touchDevice(user._id, deviceId.trim(), deviceNameValue, now);
        }

        if (updateResult.matchedCount === 0) {
            const latestUser = await User.findById(user._id).select("+tool.tokenVersion");
            if (!isToolAccessActive(latestUser, now)) {
                return res.status(403).json({
                    ok: false,
                    message: "Quyền dùng Tool KQSH không còn hiệu lực.",
                });
            }

            const maxDevices = latestUser.tool.maxDevices || 1;
            if (latestUser.tool.devices.length >= maxDevices) {
                return res.status(403).json({
                    ok: false,
                    code: "device_limit",
                    message: `Tài khoản đã sử dụng tối đa ${maxDevices} thiết bị.`,
                });
            }

            return res.status(409).json({
                ok: false,
                message: "Không thể đăng ký thiết bị lúc này. Vui lòng thử lại.",
            });
        }

        const currentUser = await User.findById(user._id).select("+tool.tokenVersion");
        if (!isToolAccessActive(currentUser, new Date())) {
            return res.status(403).json({
                ok: false,
                message: "Quyền dùng Tool KQSH không còn hiệu lực.",
            });
        }

        return res.status(200).json({
            ok: true,
            token: issueToolToken(currentUser, deviceId.trim(), secret),
            user: makeToolUserResponse(currentUser),
        });
    } catch (error) {
        console.error("Tool login error:", error);
        return res.status(500).json({
            ok: false,
            message: "Không thể đăng nhập Tool KQSH lúc này.",
        });
    }
};

const authenticateToolRequest = async (req, res) => {
    const secret = getToolSecret(res);
    if (!secret) return null;

    const token = getBearerToken(req);
    const { deviceId } = req.body || {};
    const invalidDevice = validateDevice(deviceId);
    if (!token || invalidDevice) {
        res.status(400).json({
            ok: false,
            message: invalidDevice || "Thiếu token hoặc mã thiết bị.",
        });
        return null;
    }

    let decoded;
    try {
        decoded = jwt.verify(token, secret);
    } catch {
        res.status(401).json({ ok: false, message: "Token không hợp lệ hoặc đã hết hạn." });
        return null;
    }

    if (
        decoded.typ !== "kqsh-tool" ||
        decoded.deviceId !== deviceId.trim() ||
        !mongoose.isValidObjectId(decoded.sub)
    ) {
        res.status(401).json({ ok: false, message: "Token không hợp lệ cho thiết bị này." });
        return null;
    }

    const user = await User.findById(decoded.sub).select("+tool.tokenVersion");
    if (
        !isToolAccessActive(user) ||
        (user.tool.tokenVersion || 0) !== decoded.tokenVersion ||
        !isDeviceRegistered(user, deviceId.trim())
    ) {
        res.status(401).json({
            ok: false,
            message: "Phiên Tool không còn hiệu lực. Vui lòng đăng nhập lại.",
        });
        return null;
    }

    return { user, deviceId: deviceId.trim() };
};

export const verifyToolToken = async (req, res) => {
    try {
        const session = await authenticateToolRequest(req, res);
        if (!session) return;

        const now = new Date();
        const result = await touchDevice(session.user._id, session.deviceId, undefined, now);
        if (result.matchedCount === 0) {
            return res.status(401).json({
                ok: false,
                message: "Thiết bị không còn được đăng ký. Vui lòng đăng nhập lại.",
            });
        }

        return res.status(200).json({
            ok: true,
            user: makeToolUserResponse(session.user),
        });
    } catch (error) {
        console.error("Tool token verification error:", error);
        return res.status(500).json({
            ok: false,
            message: "Không thể xác minh phiên Tool KQSH lúc này.",
        });
    }
};

export const changeToolPassword = async (req, res) => {
    try {
        const session = await authenticateToolRequest(req, res);
        if (!session) return;

        const { currentPassword, newPassword } = req.body || {};
        if (
            typeof currentPassword !== "string" ||
            typeof newPassword !== "string" ||
            newPassword.length < 6 ||
            newPassword.length > 128
        ) {
            return res.status(400).json({
                ok: false,
                message: "Mật khẩu mới phải có ít nhất 6 ký tự.",
            });
        }

        const user = await User.findById(session.user._id).select("+password +tool.tokenVersion");
        if (!user || !(await user.comparePassword(currentPassword))) {
            return res.status(401).json({
                ok: false,
                message: "Mật khẩu hiện tại không chính xác.",
            });
        }

        user.password = newPassword;
        user.tool.tokenVersion = (user.tool.tokenVersion || 0) + 1;
        await user.save();

        return res.status(200).json({
            ok: true,
            message: "Đổi mật khẩu thành công. Vui lòng đăng nhập lại trên các thiết bị.",
        });
    } catch (error) {
        console.error("Tool password change error:", error);
        return res.status(500).json({
            ok: false,
            message: "Không thể đổi mật khẩu Tool KQSH lúc này.",
        });
    }
};

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

export const normalizeToolSettings = (input, defaults = {}) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        return { error: "Cấu hình Tool không hợp lệ." };
    }

    const settings = { ...defaults };
    if (hasOwn(input, "enabled")) {
        if (typeof input.enabled !== "boolean") {
            return { error: "Trường enabled phải là true hoặc false." };
        }
        settings.enabled = input.enabled;
    }
    if (hasOwn(input, "role")) {
        if (!TOOL_ROLES.includes(input.role)) {
            return { error: "Vai trò Tool không hợp lệ." };
        }
        settings.role = input.role;
    }

    for (const [field, maxLength] of [["customerName", 160], ["sanThi", 160]]) {
        if (hasOwn(input, field)) {
            if (typeof input[field] !== "string" || input[field].length > maxLength) {
                return { error: `${field} không hợp lệ.` };
            }
            settings[field] = input[field].trim();
        }
    }

    if (hasOwn(input, "expiredAt")) {
        if (input.expiredAt === null || input.expiredAt === "") {
            settings.expiredAt = null;
        } else {
            const expiredAt = new Date(input.expiredAt);
            if (Number.isNaN(expiredAt.getTime())) {
                return { error: "Ngày hết hạn không hợp lệ." };
            }
            settings.expiredAt = expiredAt;
        }
    }

    if (hasOwn(input, "maxDevices")) {
        const maxDevices = Number(input.maxDevices);
        if (
            !Number.isInteger(maxDevices) ||
            maxDevices < 1 ||
            maxDevices > MAX_DEVICES_LIMIT
        ) {
            return { error: `Số thiết bị tối đa phải từ 1 đến ${MAX_DEVICES_LIMIT}.` };
        }
        settings.maxDevices = maxDevices;
    }

    return { settings };
};

const serializeToolAdminUser = (user) => ({
    _id: user._id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    websiteRole: user.role,
    status: user.status,
    tool: {
        enabled: user.tool.enabled,
        role: user.tool.role,
        customerName: user.tool.customerName,
        sanThi: user.tool.sanThi,
        expiredAt: user.tool.expiredAt,
        maxDevices: user.tool.maxDevices,
        devices: user.tool.devices.map((device) => ({
            deviceName: device.deviceName,
            firstSeenAt: device.firstSeenAt,
            lastSeenAt: device.lastSeenAt,
        })),
    },
});

export const getToolUsers = async (req, res) => {
    try {
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const query = escapedSearch
            ? {
                $or: [
                    { fullName: { $regex: escapedSearch, $options: "i" } },
                    { username: { $regex: escapedSearch, $options: "i" } },
                    { email: { $regex: escapedSearch, $options: "i" } },
                    { "tool.customerName": { $regex: escapedSearch, $options: "i" } },
                ],
            }
            : {};

        const users = await User.find(query)
            .select("fullName username email role status tool")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            ok: true,
            users: users.map(serializeToolAdminUser),
        });
    } catch (error) {
        console.error("Get Tool users error:", error);
        return res.status(500).json({
            ok: false,
            message: "Không thể tải danh sách tài khoản Tool.",
        });
    }
};

export const createToolUser = async (req, res) => {
    try {
        const { fullName, username, email = "", password, tool = {} } = req.body || {};
        if (
            typeof fullName !== "string" || !fullName.trim() || fullName.length > 160 ||
            typeof username !== "string" ||
            !/^[a-zA-Z0-9._-]{3,40}$/.test(username.trim()) ||
            typeof password !== "string" || password.length < 6 || password.length > 128 ||
            typeof email !== "string" || email.length > 254
        ) {
            return res.status(400).json({
                ok: false,
                message: "Họ tên, username, email hoặc mật khẩu không hợp lệ.",
            });
        }

        const normalizedUsername = username.trim().toLowerCase();
        const duplicate = await User.findOne({ username: normalizedUsername }).select("_id");
        if (duplicate) {
            return res.status(409).json({
                ok: false,
                message: `Username '${normalizedUsername}' đã được sử dụng.`,
            });
        }

        const normalizedTool = normalizeToolSettings(tool, {
            enabled: false,
            role: "ThuKy",
            customerName: "",
            sanThi: "",
            expiredAt: null,
            maxDevices: 1,
        });
        if (normalizedTool.error) {
            return res.status(400).json({ ok: false, message: normalizedTool.error });
        }

        const user = new User({
            fullName: fullName.trim(),
            username: normalizedUsername,
            email: email.trim().toLowerCase(),
            password,
            role: "user",
            status: "active",
            tool: normalizedTool.settings,
        });
        await user.save();

        return res.status(201).json({
            ok: true,
            message: "Đã tạo tài khoản Tool KQSH.",
            user: serializeToolAdminUser(user),
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                ok: false,
                message: "Username đã được sử dụng.",
            });
        }
        console.error("Create Tool user error:", error);
        return res.status(500).json({
            ok: false,
            message: "Không thể tạo tài khoản Tool.",
        });
    }
};

export const updateToolUser = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ ok: false, message: "ID người dùng không hợp lệ." });
        }

        const user = await User.findById(id).select("+tool.tokenVersion");
        if (!user) {
            return res.status(404).json({ ok: false, message: "Không tìm thấy người dùng." });
        }

        const normalizedTool = normalizeToolSettings(req.body?.tool, {
            enabled: user.tool.enabled,
            role: user.tool.role,
            customerName: user.tool.customerName,
            sanThi: user.tool.sanThi,
            expiredAt: user.tool.expiredAt,
            maxDevices: user.tool.maxDevices,
        });
        if (normalizedTool.error) {
            return res.status(400).json({ ok: false, message: normalizedTool.error });
        }

        user.tool.set(normalizedTool.settings);
        user.tool.tokenVersion = (user.tool.tokenVersion || 0) + 1;
        await user.save();

        return res.status(200).json({
            ok: true,
            message: "Đã cập nhật cấu hình Tool.",
            user: serializeToolAdminUser(user),
        });
    } catch (error) {
        console.error("Update Tool user error:", error);
        return res.status(500).json({
            ok: false,
            message: "Không thể cập nhật cấu hình Tool.",
        });
    }
};

export const resetToolDevices = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ ok: false, message: "ID người dùng không hợp lệ." });
        }

        const user = await User.findById(id).select("+tool.tokenVersion");
        if (!user) {
            return res.status(404).json({ ok: false, message: "Không tìm thấy người dùng." });
        }

        user.tool.devices = [];
        user.tool.tokenVersion = (user.tool.tokenVersion || 0) + 1;
        await user.save();

        return res.status(200).json({
            ok: true,
            message: "Đã xóa danh sách thiết bị. Các phiên Tool hiện tại đã bị thu hồi.",
        });
    } catch (error) {
        console.error("Reset Tool devices error:", error);
        return res.status(500).json({
            ok: false,
            message: "Không thể đặt lại danh sách thiết bị.",
        });
    }
};

// Tài khoản Tool dùng chung collection User với website.
// Chỉ Superadmin được xóa tài khoản website thường; bảo vệ tài khoản quản trị.
export const deleteToolUser = async (req, res) => {
    try {
        const { id } = req.params;
        if (req.user?.role !== "superadmin") {
            return res.status(403).json({ ok: false, message: "Chỉ Superadmin được xóa tài khoản." });
        }
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ ok: false, message: "ID người dùng không hợp lệ." });
        }
        if (String(req.user._id) === String(id).toLowerCase()) {
            return res.status(400).json({ ok: false, message: "Không thể tự xóa tài khoản của chính mình." });
        }
        // Kiểm tra vai trò ngay trong điều kiện xóa để tránh xóa nhầm tài khoản vừa được nâng quyền.
        const deleted = await User.findOneAndDelete({ _id: id, role: "user" });
        if (!deleted) {
            const existing = await User.exists({ _id: id });
            return res.status(existing ? 403 : 404).json({
                ok: false,
                message: existing ? "Không thể xóa tài khoản quản trị website từ trang Tool." : "Không tìm thấy tài khoản cần xóa.",
            });
        }
        return res.status(200).json({ ok: true, message: "Đã xóa tài khoản khỏi hệ thống." });
    } catch (error) {
        console.error("Delete Tool user error:", error);
        return res.status(500).json({ ok: false, message: "Không thể xóa tài khoản Tool." });
    }
};
