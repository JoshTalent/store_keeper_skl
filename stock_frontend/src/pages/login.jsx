// src/Login.jsx
import React, { useState, useEffect, useRef } from "react";
import {
  Eye,
  EyeOff,
  Mail,
  User,
  Shield,
  AlertCircle,
  Lock,
  Building,
  Package,
  TrendingUp,
  Users,
  Server,
  CheckCircle,
} from "lucide-react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

const Login = () => {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [remember, setRemember] = useState(false);

  const canvasRef = useRef(null);
  const particles = useRef([]);

  // Particle background
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    let mouse = { x: null, y: null };
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const createParticles = () => {
      particles.current = [];
      for (let i = 0; i < 60; i++) {
        particles.current.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          radius: Math.random() * 2 + 1,
          dx: (Math.random() - 0.5) * 0.3,
          dy: (Math.random() - 0.5) * 0.3,
          color: `rgba(${Math.random() * 100 + 155}, ${Math.random() * 100 + 155}, 255, 0.4)`,
        });
      }
    };

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.current.forEach((p) => {
        p.x += p.dx;
        p.y += p.dy;

        if (mouse.x && mouse.y) {
          const distX = mouse.x - p.x;
          const distY = mouse.y - p.y;
          const dist = Math.sqrt(distX ** 2 + distY ** 2);
          if (dist < 120) {
            p.x -= distX / 60;
            p.y -= distY / 60;
          }
        }

        if (p.x < 0 || p.x > canvas.width) p.dx = -p.dx;
        if (p.y < 0 || p.y > canvas.height) p.dy = -p.dy;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      });
      requestAnimationFrame(animate);
    };

    createParticles();
    animate();

    const handleMouseMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("resize", () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      createParticles();
    });

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, []);

  // Check if already logged in
  useEffect(() => {
    const user = localStorage.getItem("user");
    const isAuthenticated = localStorage.getItem("isAuthenticated");

    if (user && isAuthenticated) {
      const userData = JSON.parse(user);
      if (userData.role === "admin") {
        navigate("/storekeeper/dashboard");
      } else if (userData.role === "store_keeper") {
        navigate("/storekeeper/dashboard");
      } else {
        navigate("/");
      }
    }
  }, [navigate]);

  // Handle login
const handleLogin = async (e) => {
  e.preventDefault();
  setLoading(true);
  setError("");
  setSuccess("");

  try {
    const res = await axios.post(
      "http://localhost:3000/api/users/login",
      { username, password },
      { timeout: 10000 },
    );

    if (res.data.success && res.data.user) {
      const { user } = res.data;

      localStorage.setItem("user", JSON.stringify(user));
      localStorage.setItem("userId", user.id);
      localStorage.setItem("isAuthenticated", "true");
      localStorage.setItem("userRole", user.role);

      setSuccess(`Welcome back, ${user.full_name || user.username}!`);

      setTimeout(() => {
        if (user.role === "admin") navigate("/manager/dashboard");
        else if (user.role === "store_keeper")
          navigate("/storekeeper/dashboard");
        else navigate("/dashboard");
      }, 800);
    } else {
      throw new Error("Invalid login response");
    }
  } catch (err) {
    console.error("Login error:", err);

    if (err.code === "ECONNABORTED") {
      setError("Server timeout. Please try again.");
    } else if (err.response?.data) {
      setError(err.response.data.error || err.response.data.message);
    } else {
      setError("Cannot connect to server");
    }
  } finally {
    setLoading(false); // 🔥 THIS FIXES THE STUCK STATE
  }
};


  return (
    <div className="min-h-screen flex bg-gradient-to-br from-gray-50 via-blue-50 to-gray-100 relative overflow-hidden">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full z-0"
      ></canvas>

      {/* Left Panel - Context Information */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-900 opacity-95"></div>

        {/* Animated background elements */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute w-96 h-96 bg-white rounded-full -top-48 -left-48 blur-3xl"></div>
          <div className="absolute w-96 h-96 bg-blue-300 rounded-full -bottom-48 -right-48 blur-3xl"></div>
        </div>

        <div className="relative z-10 w-full p-12 flex flex-col justify-between">
          {/* Logo and System Name */}
          <div>
            <div className="flex items-center gap-4 mb-8">
              <div className="p-3 bg-white/10 backdrop-blur-sm rounded-xl">
                <Package className="w-10 h-10 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-bold text-white">GSP STOCK</h1>
                <p className="text-blue-200 text-lg">Management System</p>
              </div>
            </div>

            <h2 className="text-3xl font-bold text-white mb-6 mt-16">
              Optimize Your School Inventory Management
            </h2>

            <p className="text-blue-100 text-lg leading-relaxed mb-8 max-w-lg">
              A comprehensive solution for tracking, managing, and optimizing
              school inventory across multiple departments with real-time
              analytics and reporting.
            </p>
          </div>

          {/* Features Grid */}
          <div className="grid grid-cols-2 gap-6 mb-12">
            <div className="bg-white/5 backdrop-blur-sm p-5 rounded-xl border border-white/10">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 bg-blue-500/20 rounded-lg">
                  <TrendingUp className="w-6 h-6 text-blue-300" />
                </div>
                <h3 className="text-white font-semibold">Real-time Tracking</h3>
              </div>
              <p className="text-blue-100 text-sm">
                Monitor stock levels and movements in real-time
              </p>
            </div>

            <div className="bg-white/5 backdrop-blur-sm p-5 rounded-xl border border-white/10">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 bg-green-500/20 rounded-lg">
                  <Users className="w-6 h-6 text-green-300" />
                </div>
                <h3 className="text-white font-semibold">Multi-User Access</h3>
              </div>
              <p className="text-blue-100 text-sm">
                Role-based permissions for staff and administrators
              </p>
            </div>

            <div className="bg-white/5 backdrop-blur-sm p-5 rounded-xl border border-white/10">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 bg-purple-500/20 rounded-lg">
                  <Building className="w-6 h-6 text-purple-300" />
                </div>
                <h3 className="text-white font-semibold">
                  Department Management
                </h3>
              </div>
              <p className="text-blue-100 text-sm">
                Organize inventory across different school departments
              </p>
            </div>

            <div className="bg-white/5 backdrop-blur-sm p-5 rounded-xl border border-white/10">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 bg-red-500/20 rounded-lg">
                  <Server className="w-6 h-6 text-red-300" />
                </div>
                <h3 className="text-white font-semibold">Secure & Reliable</h3>
              </div>
              <p className="text-blue-100 text-sm">
                Enterprise-grade security with encrypted data storage
              </p>
            </div>
          </div>

          {/* Stats */}
          <div className="bg-white/5 backdrop-blur-sm rounded-xl p-6 border border-white/10">
            <div className="flex items-center justify-between">
              <div className="text-center">
                <div className="text-3xl font-bold text-white">24/7</div>
                <div className="text-blue-200 text-sm">Uptime</div>
              </div>
              <div className="h-12 w-px bg-white/20"></div>
              <div className="text-center">
                <div className="text-3xl font-bold text-white">99.9%</div>
                <div className="text-blue-200 text-sm">Accuracy</div>
              </div>
              <div className="h-12 w-px bg-white/20"></div>
              <div className="text-center">
                <div className="text-3xl font-bold text-white">256-bit</div>
                <div className="text-blue-200 text-sm">Encryption</div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-8 pt-6 border-t border-white/10">
            <p className="text-blue-200 text-sm">
              <span className="font-semibold text-white">
                SYSTEM DEVELOPED BY
              </span>
              <br />
              <span className="text-lg font-bold text-white">GNA INTELLEX</span>
              <br />
              <span className="text-blue-300">Advanced Solutions Division</span>
            </p>
          </div>
        </div>
      </div>

      {/* Right Panel - Login Form */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md">
          {/* Mobile Header */}
          <div className="lg:hidden mb-10 text-center">
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="p-3 bg-blue-100 rounded-xl">
                <Package className="w-8 h-8 text-blue-600" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-800">GSPb STOCK</h1>
                <p className="text-gray-600">Management System</p>
              </div>
            </div>
            <p className="text-gray-500">
              Secure access to inventory management portal
            </p>
          </div>

          <div className="relative">
            <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-2xl blur opacity-20"></div>

            <div className="relative bg-white p-8 sm:p-10 rounded-2xl shadow-2xl border border-gray-100">
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl shadow-lg mb-6">
                  <Lock className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-2xl font-bold text-gray-800">
                  Secure Login
                </h2>
                <p className="text-gray-500 mt-2">
                  Enter your credentials to access the system
                </p>
              </div>

              {/* Success Message */}
              {success && (
                <div className="mb-6 p-4 bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl flex items-center gap-3">
                  <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />
                  <span className="text-green-700 text-sm">{success}</span>
                </div>
              )}

              {/* Error Message */}
              {error && (
                <div className="mb-6 p-4 bg-gradient-to-r from-red-50 to-pink-50 border border-red-200 rounded-xl flex items-center gap-3">
                  <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                  <span className="text-red-700 text-sm">{error}</span>
                </div>
              )}

              <form onSubmit={handleLogin} className="flex flex-col gap-6">
                {/* Username Field */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">
                    Username
                  </label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400">
                      <User size={20} />
                    </div>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter your username"
                      required
                      className={`w-full pl-12 pr-4 py-3.5 rounded-xl bg-gray-50 text-gray-800 border ${
                        error ? "border-red-300" : "border-gray-200"
                      } focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all duration-200`}
                    />
                  </div>
                </div>

                {/* Password Field */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-700">
                    Password
                  </label>
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400">
                      <Lock size={20} />
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      className={`w-full pl-12 pr-12 py-3.5 rounded-xl bg-gray-50 text-gray-800 border ${
                        error ? "border-red-300" : "border-gray-200"
                      } focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all duration-200`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    >
                      {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>
                </div>

                {/* Remember Me & Forgot Password */}
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={() => setRemember(!remember)}
                      className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setError(
                        "Contact system administrator for password reset",
                      )
                    }
                    className="text-sm text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>

                {/* Login Button */}
                <button
                  type="submit"
                  className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold py-3.5 rounded-xl flex justify-center items-center gap-3 transition-all duration-200 shadow-lg hover:shadow-xl active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed mt-4"
                  disabled={loading || !username || !password}
                >
                  {loading ? (
                    <>
                      <div className="animate-spin border-2 border-white border-t-transparent rounded-full w-5 h-5"></div>
                      <span>Authenticating...</span>
                    </>
                  ) : (
                    <>
                      <Shield className="w-5 h-5" />
                      <span>Access System</span>
                    </>
                  )}
                </button>
              </form>

              {/* System Status */}
              <div className="mt-8 pt-6 border-t border-gray-100">
                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2 text-gray-600">
                    <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                    <span>System Status: Online</span>
                  </div>
                  <div className="text-gray-500">v2.1.4</div>
                </div>
                <p className="text-xs text-gray-400 mt-3 text-center">
                  © {new Date().getFullYear()} GNA INTELLEX. All rights
                  reserved.
                </p>
              </div>
            </div>
          </div>

          {/* Mobile Footer */}
          <div className="lg:hidden mt-8 text-center">
            <p className="text-gray-500 text-sm">
              <span className="font-semibold">DEVELOPED BY</span>
              <br />
              <span className="text-blue-600 font-bold">GNA INTELLEX</span>
            </p>
          </div>
        </div>
      </div>

      <style>
        {`
          @keyframes float {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-10px); }
          }
          
          @keyframes shimmer {
            0% { background-position: -1000px 0; }
            100% { background-position: 1000px 0; }
          }
          
          .animate-float { animation: float 3s ease-in-out infinite; }
          .animate-shimmer {
            background: linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent);
            background-size: 1000px 100%;
            animation: shimmer 2s infinite;
          }
        `}
      </style>
    </div>
  );
};

export default Login;
