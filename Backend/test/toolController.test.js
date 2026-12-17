import assert from "node:assert/strict";
import test from "node:test";
import User from "../src/models/User.js";
import { normalizeToolSettings } from "../src/controllers/toolController.js";

test("Tool access is disabled by default for existing and new users", () => {
    const user = new User({
        fullName: "Nguyen Van A",
        username: "nguyenvana",
        password: "example-password",
    });

    assert.equal(user.tool.enabled, false);
    assert.equal(user.tool.role, "ThuKy");
    assert.equal(user.tool.maxDevices, 1);
    assert.equal(user.tool.expiredAt, null);
    assert.deepEqual(user.tool.devices, []);
});

test("Tool settings accept valid roles and retain omitted values on partial update", () => {
    const result = normalizeToolSettings(
        { enabled: true },
        {
            enabled: false,
            role: "Viewer",
            customerName: "Trung tam A",
            sanThi: "San 1",
            expiredAt: null,
            maxDevices: 2,
        }
    );

    assert.deepEqual(result, {
        settings: {
            enabled: true,
            role: "Viewer",
            customerName: "Trung tam A",
            sanThi: "San 1",
            expiredAt: null,
            maxDevices: 2,
        },
    });
});

test("Tool settings reject invalid roles, device limits, and dates", () => {
    assert.match(normalizeToolSettings({ role: "superadmin" }).error, /vai trò/i);
    assert.match(normalizeToolSettings({ maxDevices: 0 }).error, /thiết bị/i);
    assert.match(normalizeToolSettings({ expiredAt: "not-a-date" }).error, /ngày hết hạn/i);
    assert.match(normalizeToolSettings({ enabled: "false" }).error, /true hoặc false/i);
});
