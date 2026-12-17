# Kich hoat quan ly tai khoan Tool KQSH

## 1. Du lieu MongoDB

Tinh nang dung lai collection `users`; khong can tao collection hoac luu mat khau rieng cho Tool. Mongoose them nhanh `tool` vao user, va tai khoan moi mac dinh co `tool.enabled: false`.

Neu muon ghi cac gia tri mac dinh vao cac user cu truoc khi deploy, chay mot lan trong MongoDB Compass > Playground hoac `mongosh` sau khi chon dung database:

```javascript
db.users.updateMany(
  { tool: { $exists: false } },
  {
    $set: {
      "tool.enabled": false,
      "tool.role": "ThuKy",
      "tool.customerName": "",
      "tool.sanThi": "",
      "tool.expiredAt": null,
      "tool.maxDevices": 1,
      "tool.devices": [],
      "tool.tokenVersion": 0
    }
  }
);
```

Kiem tra tai khoan:

```javascript
db.users.find(
  {},
  { username: 1, email: 1, "tool.enabled": 1, "tool.role": 1, "tool.maxDevices": 1 }
);
```

Khong tao user Tool bang cach chen truc tiep vao MongoDB, vi `password` phai duoc backend bam bang bcrypt. Tao tai khoan trong trang quan tri Tool KQSH.

## 2. Cau hinh Render

Trong Render > service website > Environment, them:

- `TOOL_JWT_SECRET`: secret ngau nhien toi thieu 32 ky tu. Co the tao bang lenh Node: `node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`.
- Dam bao `JWT_SECRET` hien co cua website cung da duoc cau hinh va khac `TOOL_JWT_SECRET`.

Khong dung lai `JWT_SECRET` cua website. Route Tool tra loi 503 neu secret nay thieu hoac ngan hon 32 ky tu. Sau khi them bien, deploy lai service.
Khi chay local, them `TOOL_JWT_SECRET` vao file `.env` ma backend dang nap.

## 3. Su dung trang quan tri

Dang nhap bang tai khoan website co vai tro `admin` hoac `superadmin`, mo **Tai khoan Tool KQSH**, tao user moi hoac sua user hien co. User moi duoc tao voi vai tro website `user`; `Admin`, `ThuKy`, `Viewer` chi la vai tro ben trong Tool. Mac dinh Tool bi tat cho den khi bat `Cho phep dung Tool KQSH`.

Nut reset thiet bi xoa cac device da ghi nhan va thu hoi cac token Tool dang ton tai. Nguoi dung se can dang nhap lai.

## 4. API Tool

- `POST /api/tool/login`: `{ "username", "password", "deviceId", "deviceName" }`
- `POST /api/tool/verify`: `{ "token", "deviceId" }`
- `POST /api/tool/change-password`: `{ "token", "deviceId", "currentPassword", "newPassword" }`
- `GET /api/tool/admin/users?search=...`: danh sach user; yeu cau JWT website va role `admin` hoac `superadmin`
- `POST /api/tool/admin/users`: tao tai khoan user website va cau hinh Tool
- `PUT /api/tool/admin/users/:id`: cap nhat `{ "tool": { ... } }`
- `POST /api/tool/admin/users/:id/reset-devices`: reset danh sach may

JWT cua Tool het han sau 12 gio mac dinh. `verify` van kiem tra user, trang thai Tool, han dung, thiet bi dang ky va phien ban token trong MongoDB.
Login va doi mat khau gioi han 10 yeu cau that bai moi IP trong 15 phut.

## 5. Kiem tra

Chay test va build:

```powershell
npm test --prefix Backend
npm run build --prefix Frontend
```

Sau deploy, tao mot user thu trong trang quan tri, bat Tool va thu dang nhap bang client API/Postman. Thu them mat khau sai, user bi khoa, ngay het han, vuot so may, reset thiet bi va verify token cu.
