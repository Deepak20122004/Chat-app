import { useState } from "react";
import axiosInstance from "../src/api/axios";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../src/context/AuthContext";
import toast from "react-hot-toast";

export default function Login() {
  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const navigate = useNavigate();

  const { login } = useAuth();

  const handleLogin = async () => {
    try {
      const res = await axiosInstance.post("/auth/login", {
        email,
        password,
      });

      login({
        user: res.data.user,
        token: res.data.token,
      });

      toast.success("Logged in");
      navigate("/dashboard");
    } catch (error) {
      console.log(error);
      toast.error(error.response?.data?.message || "Login failed");
    }
  };

  return (
    <div className="auth-page min-h-screen flex items-center justify-center px-4">
      <div className="auth-card w-full max-w-md p-8 rounded-3xl">
        <h1 className="text-3xl font-bold text-center mb-6 font-heading">
          Login
        </h1>

        <input
          type="email"
          placeholder="Email"
          className="auth-input w-full p-3 rounded-xl mb-4 outline-none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <input
          type="password"
          placeholder="Password"
          className="auth-input w-full p-3 rounded-xl mb-4 outline-none"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <button
          className="primary-button w-full p-3 rounded-xl text-white font-medium mb-3"
          onClick={handleLogin}
        >
          Login
        </button>

        <p className="text-center theme-muted mt-4 text-sm">
          Don't have an account?{" "}
          <span
            className="text-blue-500 cursor-pointer hover:underline"
            onClick={() => navigate("/register")}
          >
            Register Now
          </span>
        </p>
      </div>
    </div>
  );
}
