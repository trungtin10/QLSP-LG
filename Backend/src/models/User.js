import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const toolDeviceSchema = new mongoose.Schema(
    {
        deviceId: { type: String, required: true, trim: true },
        deviceName: { type: String, default: "", trim: true },
        firstSeenAt: { type: Date, default: Date.now },
        lastSeenAt: { type: Date, default: Date.now },
    },
    { _id: false }
);

const toolSchema = new mongoose.Schema(
    {
        enabled: { type: Boolean, default: false },
        role: {
            type: String,
            enum: ["Admin", "ThuKy", "Viewer"],
            default: "ThuKy",
        },
        customerName: { type: String, default: "", trim: true },
        sanThi: { type: String, default: "", trim: true },
        expiredAt: { type: Date, default: null },
        maxDevices: { type: Number, min: 1, default: 1 },
        devices: { type: [toolDeviceSchema], default: [] },
        tokenVersion: { type: Number, default: 0, select: false },
    },
    { _id: false }
);

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: [true, "Vui lòng nhập họ và tên"],
            trim: true,
        },
        username: {
            type: String,
            required: [true, "Vui lòng nhập tên đăng nhập"],
            unique: true,
            lowercase: true,
            trim: true,
        },
        email: {
            type: String,
            lowercase: true,
            trim: true,
            default: "",
        },
        password: {
            type: String,
            required: [true, "Vui lòng nhập mật khẩu"],
            minlength: [6, "Mật khẩu phải có ít nhất 6 ký tự"],
            select: false, // Mặc định không trả về password khi query
        },
        role: {
            type: String,
            enum: ["superadmin", "admin", "user"],
            default: "user",
        },
        status: {
            type: String,
            enum: ["active", "blocked"],
            default: "active",
        },
        avatar: {
            type: String,
            default: "",
        },
        lastLogin: {
            type: Date,
            default: null,
        },
        tool: {
            type: toolSchema,
            default: () => ({}),
        },
    },
    {
        timestamps: true,
    }
);

// Tự động hash mật khẩu trước khi lưu vào MongoDB (Chuẩn Mongoose Async Promise)
userSchema.pre("save", async function () {
    if (!this.isModified("password")) return;

    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
});

// Hàm so khớp mật khẩu người dùng nhập vào
userSchema.methods.comparePassword = async function (enteredPassword) {
    if (!this.password) return false;
    return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model("User", userSchema);

export default User;
