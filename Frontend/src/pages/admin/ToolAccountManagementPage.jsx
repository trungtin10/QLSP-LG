import { useEffect, useState } from "react";
import {
  CalendarDays,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Monitor,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../contexts/AuthContext";
import toolAccountService from "../../services/toolAccountService";

const EMPTY_FORM = {
  fullName: "",
  username: "",
  password: "",
  enabled: false,
  toolRole: "ThuKy",
  customerName: "",
  sanThi: "",
  maxDevices: "1",
  expiredAt: "",
};

const toForm = (user) => ({
  ...EMPTY_FORM,
  fullName: user.fullName || "",
  username: user.username || "",
  enabled: user.tool?.enabled === true,
  toolRole: user.tool?.role || "ThuKy",
  customerName: user.tool?.customerName || "",
  sanThi: user.tool?.sanThi || "",
  maxDevices: String(user.tool?.maxDevices || 1),
  expiredAt: user.tool?.expiredAt
    ? new Date(user.tool.expiredAt).toISOString().slice(0, 10)
    : "",
});

const formatDate = (date) => (
  date ? new Date(date).toLocaleDateString("vi-VN") : "Không giới hạn"
);

export default function ToolAccountManagementPage() {
  const { user: currentUser, isSuperAdmin } = useAuth();
  const [deletingUser, setDeletingUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [busyUserId, setBusyUserId] = useState("");

  const loadUsers = async (query = "") => {
    try {
      setLoading(true);
      const response = await toolAccountService.getUsers({ search: query });
      setUsers(response.users || []);
    } catch (error) {
      toast.error(error.response?.data?.message || "Không thể tải danh sách tài khoản Tool.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => loadUsers(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const openCreate = () => {
    setEditingUser(null);
    setForm({ ...EMPTY_FORM, enabled: true });
    setModalOpen(true);
  };

  const openEdit = (user) => {
    setEditingUser(user);
    setForm(toForm(user));
    setModalOpen(true);
  };

  const buildToolSettings = () => ({
    enabled: form.enabled,
    role: form.toolRole,
    customerName: form.customerName.trim(),
    sanThi: form.sanThi.trim(),
    maxDevices: Number(form.maxDevices),
    expiredAt: form.expiredAt
      ? new Date(`${form.expiredAt}T23:59:59.999Z`).toISOString()
      : null,
  });

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!editingUser && !form.fullName.trim()) {
      toast.warning("Vui lòng nhập tên TTSH.");
      return;
    }
    if (!editingUser && form.password.length < 6) {
      toast.warning("Mật khẩu ban đầu phải có ít nhất 6 ký tự.");
      return;
    }

    try {
      setSubmitting(true);
      const tool = buildToolSettings();
      if (editingUser) {
        await toolAccountService.updateUser(editingUser._id, tool);
        toast.success(`Đã cập nhật quyền Tool cho @${editingUser.username}.`);
      } else {
        await toolAccountService.createUser({
          fullName: form.fullName.trim(),
          username: form.username.trim(),
          password: form.password,
          tool: { ...tool, customerName: form.fullName.trim() },
        });
        toast.success(`Đã tạo tài khoản Tool cho @${form.username.trim()}.`);
      }
      setModalOpen(false);
      setForm({ ...EMPTY_FORM });
      await loadUsers(search);
    } catch (error) {
      toast.error(error.response?.data?.message || "Không thể lưu tài khoản Tool.");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleEnabled = async (user) => {
    try {
      setBusyUserId(user._id);
      const enabled = !user.tool?.enabled;
      const response = await toolAccountService.updateUser(user._id, { enabled });
      setUsers((current) => current.map((item) => (
        item._id === user._id ? response.user : item
      )));
      toast.success(enabled ? "Đã mở quyền dùng Tool." : "Đã khóa quyền dùng Tool.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Không thể cập nhật trạng thái Tool.");
    } finally {
      setBusyUserId("");
    }
  };

  const resetDevices = async (user) => {
    if (!window.confirm(`Xóa toàn bộ thiết bị đã đăng ký của @${user.username}? Các phiên hiện tại sẽ bị thu hồi.`)) {
      return;
    }
    try {
      setBusyUserId(user._id);
      await toolAccountService.resetDevices(user._id);
      setUsers((current) => current.map((item) => (
        item._id === user._id
          ? { ...item, tool: { ...item.tool, devices: [] } }
          : item
      )));
      toast.success("Đã reset thiết bị và thu hồi các phiên Tool.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Không thể reset thiết bị.");
    } finally {
      setBusyUserId("");
    }
  };

  const canDelete = (user) => isSuperAdmin && user.websiteRole === "user" &&
    String(user._id) !== String(currentUser?._id || currentUser?.id);

  const handleDelete = async () => {
    if (!deletingUser || !canDelete(deletingUser) || busyUserId) return;
    const target = deletingUser;
    try {
      setBusyUserId(target._id);
      await toolAccountService.deleteUser(target._id);
      setUsers((current) => current.filter((item) => item._id !== target._id));
      setDeletingUser(null);
      toast.success(`Đã xóa tài khoản @${target.username}.`);
      await loadUsers(search);
    } catch (error) {
      toast.error(error.response?.data?.message || "Không thể xóa tài khoản.");
    } finally {
      setBusyUserId("");
    }
  };

  return (
    <div className="max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2.5 text-xl font-bold text-white sm:text-2xl">
            <ShieldCheck className="h-6 w-6 text-blue-500" />
            Tài khoản Tool KQSH
          </h2>
          <p className="mt-1 text-xs text-slate-400 sm:text-sm">
            Cấp quyền Tool độc lập với vai trò quản trị của website.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500"
        >
          <UserPlus className="h-4 w-4" />
          Tạo tài khoản Tool
        </button>
      </div>

      <div className="relative max-w-xl">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm username, email hoặc khách hàng..."
          className="w-full rounded-xl border border-slate-800 bg-slate-950/80 py-2.5 pl-10 pr-4 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/80 shadow-xl">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <LoaderCircle className="mb-2 h-8 w-8 animate-spin text-blue-500" />
            <p className="text-xs">Đang tải tài khoản...</p>
          </div>
        ) : users.length === 0 ? (
          <div className="py-20 text-center text-slate-400">
            <Users className="mx-auto mb-3 h-12 w-12 text-slate-600" />
            <p className="text-sm font-semibold text-slate-300">Chưa tìm thấy tài khoản</p>
            <p className="mt-1 text-xs text-slate-500">Tạo tài khoản mới hoặc thử từ khóa khác.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs text-slate-300">
              <thead className="border-b border-slate-800 bg-slate-900/90 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Tài khoản</th>
                  <th className="px-4 py-3">Khách hàng / Sân thi</th>
                  <th className="px-4 py-3 text-center">Vai trò Tool</th>
                  <th className="px-4 py-3 text-center">Thiết bị</th>
                  <th className="px-4 py-3">Hạn dùng</th>
                  <th className="px-4 py-3 text-center">Trạng thái</th>
                  <th className="px-4 py-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {users.map((user) => {
                  const deviceCount = user.tool?.devices?.length || 0;
                  const busy = busyUserId === user._id;
                  return (
                    <tr key={user._id} className="hover:bg-slate-900/60">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-white">{user.fullName}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-blue-400">@{user.username}</p>
                        {user.email && <p className="mt-0.5 text-[11px] text-slate-500">{user.email}</p>}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-slate-200">{user.tool?.customerName || "Chưa gán khách hàng"}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{user.tool?.sanThi || "Chưa gán sân thi"}</p>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="rounded-full border border-blue-800/70 bg-blue-950/70 px-2.5 py-1 text-[10px] font-semibold text-blue-300">
                          {user.tool?.role || "ThuKy"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <p className="font-semibold text-white">
                          {deviceCount}/{user.tool?.maxDevices || 1}
                        </p>
                        {deviceCount > 0 && (
                          <p className="mt-0.5 max-w-40 truncate text-[10px] text-slate-500">
                            {user.tool.devices.map((device) => device.deviceName || "Thiết bị").join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="h-3.5 w-3.5 text-slate-500" />
                          {formatDate(user.tool?.expiredAt)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {user.status !== "active" ? (
                          <span className="rounded-full border border-rose-800 bg-rose-950/70 px-2.5 py-1 text-[10px] font-semibold text-rose-300">
                            Website bị khóa
                          </span>
                        ) : user.tool?.enabled ? (
                          <span className="rounded-full border border-emerald-800 bg-emerald-950/70 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                            Đang bật
                          </span>
                        ) : (
                          <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                            Đã khóa
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            disabled={Boolean(busyUserId)}
                            onClick={() => openEdit(user)}
                            title="Sửa quyền Tool"
                            className="rounded-lg p-2 text-blue-400 transition hover:bg-blue-950/60 hover:text-white"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyUserId) || user.status !== "active"}
                            onClick={() => toggleEnabled(user)}
                            title={user.tool?.enabled ? "Khóa Tool" : "Mở Tool"}
                            className="rounded-lg p-2 text-amber-400 transition hover:bg-amber-950/60 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {user.tool?.enabled ? <LockKeyhole className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyUserId) || deviceCount === 0}
                            onClick={() => resetDevices(user)}
                            title="Reset thiết bị"
                            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                          </button>
                          {canDelete(user) && (
                            <button
                              type="button"
                              disabled={Boolean(busyUserId)}
                              onClick={() => setDeletingUser(user)}
                              title="Xóa tài khoản"
                              aria-label={`Xóa tài khoản @${user.username}`}
                              className="rounded-lg p-2 text-rose-400 transition hover:bg-rose-950/60 hover:text-rose-300 disabled:opacity-40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-xs">
          <div className={`my-auto w-full ${editingUser ? "max-w-2xl" : "max-w-lg"} overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl`}>
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4 sm:px-6">
              <div>
                <h3 className="flex items-center gap-2 font-bold text-white">
                  {editingUser ? <Pencil className="h-4 w-4 text-blue-400" /> : <Plus className="h-4 w-4 text-blue-400" />}
                  {editingUser ? `Cấu hình Tool: @${editingUser.username}` : "Tạo tài khoản Tool mới"}
                </h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  {editingUser ? "Cập nhật cấu hình sử dụng Tool." : "Tạo tài khoản đăng nhập KQSH cho trung tâm sát hạch."}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setModalOpen(false); setForm({ ...EMPTY_FORM }); }}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
              {!editingUser ? (
                <>
                  <label className="block text-xs font-medium text-slate-300">
                    Tên TTSH *
                    <input
                      required
                      maxLength={160}
                      autoFocus
                      placeholder="Nhập tên trung tâm sát hạch"
                      value={form.fullName}
                      onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-300">
                    Username *
                    <input
                      required
                      minLength={3}
                      maxLength={40}
                      pattern={String.raw`[A-Za-z0-9._\-]+`}
                      autoComplete="off"
                      placeholder="3–40 ký tự"
                      value={form.username}
                      onChange={(event) => setForm({ ...form, username: event.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-300">
                    Mật khẩu *
                    <span className="relative mt-1.5 block">
                      <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        maxLength={128}
                        autoComplete="new-password"
                        placeholder="Ít nhất 6 ký tự"
                        value={form.password}
                        onChange={(event) => setForm({ ...form, password: event.target.value })}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </span>
                  </label>
                  <label className="block text-xs font-medium text-slate-300">
                    Vai trò trong Tool
                    <select
                      value={form.toolRole}
                      onChange={(event) => setForm({ ...form, toolRole: event.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="Admin">Admin</option>
                      <option value="ThuKy">Thư ký</option>
                      <option value="Viewer">Chỉ xem</option>
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                    <span>
                      <span className="block text-xs font-semibold text-white">Cho phép dùng Tool KQSH</span>
                      <span className="mt-0.5 block text-[11px] text-slate-500">Tắt quyền sẽ chặn đăng nhập và xác minh phiên.</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={form.enabled}
                      onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
                      className="h-4 w-4 accent-blue-500"
                    />
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-medium text-slate-300">
                      Vai trò trong Tool
                      <select
                        value={form.toolRole}
                        onChange={(event) => setForm({ ...form, toolRole: event.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="Admin">Admin</option>
                        <option value="ThuKy">Thư ký</option>
                        <option value="Viewer">Chỉ xem</option>
                      </select>
                    </label>
                    <label className="text-xs font-medium text-slate-300">
                      Số thiết bị tối đa (1-100)
                      <span className="relative mt-1.5 block">
                        <Monitor className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          type="number"
                          required
                          min={1}
                          max={100}
                          step={1}
                          value={form.maxDevices}
                          onChange={(event) => setForm({ ...form, maxDevices: event.target.value })}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </span>
                    </label>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-medium text-slate-300">
                      Khách hàng / Trung tâm
                      <input
                        maxLength={160}
                        value={form.customerName}
                        onChange={(event) => setForm({ ...form, customerName: event.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-300">
                      Sân thi (tùy chọn)
                      <input
                        maxLength={160}
                        value={form.sanThi}
                        onChange={(event) => setForm({ ...form, sanThi: event.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </label>
                  </div>

                  <label className="block text-xs font-medium text-slate-300 sm:max-w-xs">
                    Ngày hết hạn (để trống nếu không giới hạn)
                    <span className="relative mt-1.5 block">
                      <CalendarDays className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type="date"
                        value={form.expiredAt}
                        onChange={(event) => setForm({ ...form, expiredAt: event.target.value })}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </span>
                  </label>

                </>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => { setModalOpen(false); setForm({ ...EMPTY_FORM }); }}
                  className="rounded-lg px-4 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
                  {editingUser ? "Lưu cấu hình" : "Tạo tài khoản"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {deletingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div role="alertdialog" aria-modal="true" aria-labelledby="delete-tool-title" aria-describedby="delete-tool-desc" className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <h3 id="delete-tool-title" className="flex items-center gap-2 text-lg font-bold text-white">
              <Trash2 className="h-5 w-5 text-rose-400" /> Xóa tài khoản?
            </h3>
            <p id="delete-tool-desc" className="mt-3 text-sm leading-relaxed text-slate-300">
              Bạn có chắc muốn xóa vĩnh viễn tài khoản <strong className="text-white">@{deletingUser.username}</strong> ({deletingUser.fullName})? Tài khoản sẽ mất quyền đăng nhập cả website và Tool KQSH. Thao tác không thể hoàn tác.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" autoFocus disabled={Boolean(busyUserId)} onClick={() => setDeletingUser(null)} className="rounded-lg px-4 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50">Hủy</button>
              <button type="button" disabled={Boolean(busyUserId)} onClick={handleDelete} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50">
                {busyUserId && <LoaderCircle className="h-4 w-4 animate-spin" />}
                Xóa tài khoản
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
