import { useState } from "react";
import { FiArrowLeft, FiCamera, FiLock, FiMail, FiSave, FiUser } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import axiosInstance from "../src/api/axios";
import { useAuth } from "../src/context/AuthContext";

export default function Profile() {
  const navigate = useNavigate();
  const { user: auth, updateUser } = useAuth();
  const currentUser = auth?.user;

  const [form, setForm] = useState({
    name: currentUser?.name || "",
    email: currentUser?.email || "",
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [avatar, setAvatar] = useState(null);
  const [preview, setPreview] = useState(currentUser?.avatar || "");
  const [loading, setLoading] = useState(false);

  const handleChange = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const handleAvatar = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Avatar must be smaller than 5 MB");
      return;
    }

    setAvatar(file);
    setPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.name.trim() || !form.email.trim()) {
      toast.error("Name and email are required");
      return;
    }

    if (form.newPassword !== form.confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }

    if (form.newPassword && !form.currentPassword) {
      toast.error("Enter your current password");
      return;
    }

    const data = new FormData();
    data.append("name", form.name.trim());
    data.append("email", form.email.trim());
    data.append("currentPassword", form.currentPassword);
    data.append("newPassword", form.newPassword);
    if (avatar) data.append("avatar", avatar);

    try {
      setLoading(true);
      const response = await axiosInstance.put("/auth/profile", data);
      updateUser(response.data.user);
      setForm((current) => ({
        ...current,
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      }));
      setAvatar(null);
      setPreview(response.data.user.avatar || "");
      toast.success(response.data.message || "Profile updated");
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || "Profile update failed");
    } finally {
      setLoading(false);
    }
  };

  return (
   <div className="theme-app flex h-screen items-center justify-center px-4">
  <div className="w-full max-w-4xl">
    <button
      type="button"
      onClick={() => navigate(-1)}
      className="mb-3 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
    >
      <FiArrowLeft />
      Back
    </button>

    <form
      onSubmit={handleSubmit}
      className="theme-panel rounded-2xl border p-5 shadow-lg"
    >
      <div className="mb-4">
        <h1 className="text-xl font-bold">Edit Profile</h1>
        <p className="text-sm text-slate-400">
          Update your account information.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-[220px_1fr]">
        {/* LEFT SIDE */}
        <div className="flex flex-col items-center justify-start">
          <div className="grid h-24 w-24 place-items-center overflow-hidden rounded-full border-4 border-slate-800 bg-slate-800">
            {preview ? (
              <img
                src={preview}
                alt="Profile"
                className="h-full w-full object-cover"
              />
            ) : (
              <FiUser size={36} className="text-slate-500" />
            )}
          </div>

          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/20">
            <FiCamera />
            Change Photo
            <input
              type="file"
              accept="image/*"
              onChange={handleAvatar}
              className="hidden"
            />
          </label>

          <p className="mt-2 text-center text-xs text-slate-500">
            JPG, PNG, WebP
          </p>
        </div>

        {/* RIGHT SIDE */}
        <div className="grid gap-3">
          {/* Name */}
          <div>
            <label className="mb-1 block text-sm text-slate-300">
              Full Name
            </label>

            <div className="relative">
              <FiUser className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />

              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                className="theme-field w-full rounded-lg py-2 pl-10 pr-3 outline-none"
              />
            </div>
          </div>

          {/* Email */}
          <div>
            <label className="mb-1 block text-sm text-slate-300">
              Email
            </label>

            <div className="relative">
              <FiMail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />

              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                className="theme-field w-full rounded-lg py-2 pl-10 pr-3 outline-none"
              />
            </div>
          </div>

          {/* Password Section */}
          <div className="mt-2 border-t border-white/10 pt-3">
            <h2 className="mb-2 text-sm font-semibold">
              Change Password
            </h2>

            <div className="grid gap-3 md:grid-cols-3">
              {/* Current Password */}
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Current Password
                </label>

                <div className="relative">
                  <FiLock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />

                  <input
                    type="password"
                    name="currentPassword"
                    value={form.currentPassword}
                    onChange={handleChange}
                    className="theme-field w-full rounded-lg py-2 pl-10 pr-3 outline-none"
                  />
                </div>
              </div>

              {/* New Password */}
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  New Password
                </label>

                <div className="relative">
                  <FiLock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />

                  <input
                    type="password"
                    name="newPassword"
                    value={form.newPassword}
                    onChange={handleChange}
                    className="theme-field w-full rounded-lg py-2 pl-10 pr-3 outline-none"
                  />
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Confirm Password
                </label>

                <div className="relative">
                  <FiLock className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />

                  <input
                    type="password"
                    name="confirmPassword"
                    value={form.confirmPassword}
                    onChange={handleChange}
                    className="theme-field w-full rounded-lg py-2 pl-10 pr-3 outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Button */}
          <button
            type="submit"
            disabled={loading}
            className="primary-button mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg py-2.5 font-semibold text-white disabled:opacity-60"
          >
            <FiSave />
            {loading ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </form>
  </div>
</div>
  );
}
