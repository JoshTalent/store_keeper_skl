// components/Profile.jsx - MINIMAL FIX VERSION
import React, { useState, useEffect } from "react";
import DashboardWrapper from "../../components/dashboardlayout";
import {
  Eye,
  EyeOff,
  Lock,
  User,
  CheckCircle,
  AlertCircle,
  Save,
  Key,
  Mail,
  Shield,
  LogOut,
  RefreshCw,
  Activity,
  AlertTriangle,
  Calendar,
  Database,
  Settings,
  Package,
  TrendingUp,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import axios from "axios";

const API_BASE_URL = "http://127.0.0.1:3000/api";

const Profile = () => {
  // User state
  const [user, setUser] = useState({
    id: null,
    username: "",
    full_name: "",
    role: "",
    email: "",
    created_at: "",
    updated_at: "",
    is_active: true,
    stats: {
      totalTransactions: 0,
      totalLossesReported: 0,
      totalChangeRequests: 0,
      monthlyActivity: 0,
      lowStockItems: 0,
      pendingRequests: 0,
    },
    activity: [],
  });

  // Form states
  const [profileForm, setProfileForm] = useState({
    username: "",
    email: "",
    full_name: "",
    currentPassword: "",
  });

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  // UI states
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
  });

  const [loading, setLoading] = useState({
    profile: true,
    updateProfile: false,
    updatePassword: false,
    activity: false,
  });

  const [errors, setErrors] = useState({
    profile: {},
    password: {},
  });

  const [notifications, setNotifications] = useState({
    success: "",
    error: "",
    info: "",
  });

  const [passwordStrength, setPasswordStrength] = useState(0);
  const [activeTab, setActiveTab] = useState("profile");
  const [recentActivity, setRecentActivity] = useState([]);

  // Initialize user data
  useEffect(() => {
    loadUserData();
    loadUserActivity();
  }, []);

  const loadUserData = async () => {
    try {
      console.log("Loading user data...");

      // Get user from localStorage
      const storedUser = localStorage.getItem("user");
      console.log("Stored user:", storedUser);

      if (storedUser) {
        const userData = JSON.parse(storedUser);
        console.log("Parsed user data:", userData);

        // Ensure we have all required fields
        const enhancedUser = {
          ...userData,
          stats: userData.stats || {
            totalTransactions: 0,
            totalLossesReported: 0,
            totalChangeRequests: 0,
            monthlyActivity: 0,
            lowStockItems: 0,
            pendingRequests: 0,
          },
          created_at: userData.created_at || new Date().toISOString(),
          updated_at:
            userData.updated_at ||
            userData.created_at ||
            new Date().toISOString(),
        };

        setUser(enhancedUser);

        // Set form values
        setProfileForm({
          username: userData.username || "",
          email: userData.email || "",
          full_name: userData.full_name || "",
          currentPassword: "",
        });

        // Also try to fetch fresh data from API
        await fetchUserProfile(userData.id || userData._id);
      } else {
        // Try to get user ID from localStorage
        const userId = localStorage.getItem("userId");
        if (userId) {
          await fetchUserProfile(userId);
        } else {
          showNotification("Please login to access profile", "error");
          setTimeout(() => {
            window.location.href = "/login";
          }, 2000);
        }
      }
    } catch (error) {
      console.error("Error loading user data:", error);
      showNotification("Failed to load user data", "error");
    } finally {
      setLoading((prev) => ({ ...prev, profile: false }));
    }
  };

  const fetchUserProfile = async (userId) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/users/profile`, {
        params: { userId },
      });

      if (response.data.success) {
        const userData = response.data.user;
        setUser(userData);

        // Update localStorage with fresh data
        localStorage.setItem("user", JSON.stringify(userData));

        // Update form
        setProfileForm((prev) => ({
          ...prev,
          username: userData.username || "",
          email: userData.email || "",
          full_name: userData.full_name || "",
        }));
      }
    } catch (error) {
      console.error("Error fetching profile:", error);
      // Don't show error if API fails, use cached data
    }
  };

  const loadUserActivity = async () => {
    try {
      setLoading((prev) => ({ ...prev, activity: true }));

      // Get user ID
      const storedUser = localStorage.getItem("user");
      const userData = storedUser ? JSON.parse(storedUser) : null;
      const userId =
        userData?.id || userData?._id || localStorage.getItem("userId");

      if (!userId) return;

      // Try to fetch recent transactions
      try {
        const response = await axios.get(`${API_BASE_URL}/stock/transactions`, {
          params: { limit: 5 },
        });

        if (response.data.success && response.data.data) {
          setRecentActivity(response.data.data || []);
        }
      } catch (stockError) {
        console.log("No recent transactions available");
        setRecentActivity([]);
      }
    } catch (error) {
      console.error("Error loading activity:", error);
    } finally {
      setLoading((prev) => ({ ...prev, activity: false }));
    }
  };

  // Calculate password strength
  useEffect(() => {
    if (!passwordForm.newPassword) {
      setPasswordStrength(0);
      return;
    }

    let strength = 0;
    const password = passwordForm.newPassword;

    // Length checks
    if (password.length >= 8) strength += 20;
    if (password.length >= 12) strength += 10;
    if (password.length >= 16) strength += 10;

    // Character type checks
    if (/[a-z]/.test(password)) strength += 10;
    if (/[A-Z]/.test(password)) strength += 15;
    if (/[0-9]/.test(password)) strength += 15;
    if (/[^A-Za-z0-9]/.test(password)) strength += 20;

    setPasswordStrength(Math.min(strength, 100));
  }, [passwordForm.newPassword]);

  const showNotification = (message, type = "success") => {
    setNotifications({
      [type]: message,
      ...(type === "success"
        ? { error: "", info: "" }
        : type === "error"
          ? { success: "", info: "" }
          : { success: "", error: "" }),
    });

    setTimeout(() => {
      setNotifications((prev) => ({ ...prev, [type]: "" }));
    }, 5000);
  };

  const handleProfileInputChange = (e) => {
    const { name, value } = e.target;
    setProfileForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Clear error for this field
    if (errors.profile[name]) {
      setErrors((prev) => ({
        ...prev,
        profile: { ...prev.profile, [name]: "" },
      }));
    }
  };

  const handlePasswordInputChange = (e) => {
    const { name, value } = e.target;
    setPasswordForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Clear error for this field
    if (errors.password[name]) {
      setErrors((prev) => ({
        ...prev,
        password: { ...prev.password, [name]: "" },
      }));
    }
  };

  const togglePasswordVisibility = (field) => {
    setShowPasswords((prev) => ({
      ...prev,
      [field]: !prev[field],
    }));
  };

  const validateProfileForm = () => {
    const newErrors = {};

    if (!profileForm.username.trim()) {
      newErrors.username = "Username is required";
    } else if (profileForm.username.length < 3) {
      newErrors.username = "Username must be at least 3 characters";
    }

    if (!profileForm.email.trim()) {
      newErrors.email = "Email is required";
    } else if (!/\S+@\S+\.\S+/.test(profileForm.email)) {
      newErrors.email = "Email is invalid";
    }

    if (!profileForm.currentPassword) {
      newErrors.currentPassword =
        "Current password is required to update profile";
    }

    setErrors((prev) => ({ ...prev, profile: newErrors }));
    return Object.keys(newErrors).length === 0;
  };

  const validatePasswordForm = () => {
    const newErrors = {};

    if (!passwordForm.currentPassword) {
      newErrors.currentPassword = "Current password is required";
    }

    if (!passwordForm.newPassword) {
      newErrors.newPassword = "New password is required";
    } else if (passwordForm.newPassword.length < 6) {
      newErrors.newPassword = "Password must be at least 6 characters";
    }

    if (!passwordForm.confirmPassword) {
      newErrors.confirmPassword = "Please confirm your new password";
    } else if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match";
    }

    setErrors((prev) => ({ ...prev, password: newErrors }));
    return Object.keys(newErrors).length === 0;
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();

    if (!validateProfileForm()) return;

    setLoading((prev) => ({ ...prev, updateProfile: true }));
    setErrors((prev) => ({ ...prev, profile: {} }));

    try {
      // Get user ID
      const storedUser = localStorage.getItem("user");
      const userData = storedUser ? JSON.parse(storedUser) : null;
      const userId =
        user?.id ||
        userData?.id ||
        userData?._id ||
        localStorage.getItem("userId");

      if (!userId) {
        throw new Error("User not found. Please login again.");
      }

      console.log("Updating profile for user ID:", userId);
      console.log("Profile data:", profileForm);

      // Use the correct endpoint with PUT method
      const response = await axios.put(`${API_BASE_URL}/users/profile`, {
        userId: userId,
        username: profileForm.username.trim(),
        email: profileForm.email.trim(),
        full_name: profileForm.full_name.trim(),
        currentPassword: profileForm.currentPassword,
      });

      if (response.data.success) {
        // Update local storage
        const updatedUser = {
          ...user,
          username: response.data.user.username,
          email: response.data.user.email,
          full_name: response.data.user.full_name,
          updated_at: response.data.user.updated_at || new Date().toISOString(),
        };

        localStorage.setItem("user", JSON.stringify(updatedUser));
        setUser(updatedUser);

        // Clear password field
        setProfileForm((prev) => ({
          ...prev,
          currentPassword: "",
        }));

        showNotification(
          response.data.message || "Profile updated successfully!",
          "success",
        );

        // Refresh user data
        setTimeout(() => {
          loadUserData();
        }, 1000);
      }
    } catch (error) {
      console.error("Update profile error:", error);

      const errorMsg =
        error.response?.data?.error ||
        error.response?.data?.message ||
        error.message ||
        "Failed to update profile";

      setErrors((prev) => ({
        ...prev,
        profile: {
          general: errorMsg,
          ...(error.response?.data?.errors || {}),
        },
      }));

      showNotification(errorMsg, "error");
    } finally {
      setLoading((prev) => ({ ...prev, updateProfile: false }));
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();

    if (!validatePasswordForm()) return;

    setLoading((prev) => ({ ...prev, updatePassword: true }));
    setErrors((prev) => ({ ...prev, password: {} }));

    try {
      // Get user ID
      const storedUser = localStorage.getItem("user");
      const userData = storedUser ? JSON.parse(storedUser) : null;
      const userId =
        user?.id ||
        userData?.id ||
        userData?._id ||
        localStorage.getItem("userId");

      if (!userId) {
        throw new Error("User not found. Please login again.");
      }

      console.log("Updating password for user ID:", userId);

      // Use the correct endpoint
      const response = await axios.put(`${API_BASE_URL}/users/password`, {
        userId: userId,
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
        confirmPassword: passwordForm.confirmPassword,
      });

      if (response.data.success) {
        // Clear form
        setPasswordForm({
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        });

        // Reset password visibility
        setShowPasswords({
          current: false,
          new: false,
          confirm: false,
        });

        showNotification(
          response.data.message || "Password updated successfully!",
          "success",
        );
      }
    } catch (error) {
      console.error("Update password error:", error);

      const errorMsg =
        error.response?.data?.error ||
        error.response?.data?.message ||
        error.message ||
        "Failed to update password";

      setErrors((prev) => ({
        ...prev,
        password: {
          general: errorMsg,
          ...(error.response?.data?.errors || {}),
        },
      }));

      showNotification(errorMsg, "error");
    } finally {
      setLoading((prev) => ({ ...prev, updatePassword: false }));
    }
  };

  const handleLogout = () => {
    // Clear all auth data
    localStorage.removeItem("user");
    localStorage.removeItem("userId");
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("token");
    localStorage.removeItem("userRole");

    // Redirect to login
    window.location.href = "/login";
  };

  const getPasswordStrengthColor = () => {
    if (passwordStrength < 40) return "bg-red-500";
    if (passwordStrength < 70) return "bg-yellow-500";
    if (passwordStrength < 90) return "bg-blue-500";
    return "bg-green-500";
  };

  const getPasswordStrengthText = () => {
    if (passwordStrength < 40) return "Weak";
    if (passwordStrength < 70) return "Moderate";
    if (passwordStrength < 90) return "Strong";
    return "Excellent";
  };

  const getPasswordStrengthTextColor = () => {
    if (passwordStrength < 40) return "text-red-400";
    if (passwordStrength < 70) return "text-yellow-400";
    if (passwordStrength < 90) return "text-blue-400";
    return "text-green-400";
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch (error) {
      return "N/A";
    }
  };

  const formatDateTime = (dateString) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (error) {
      return "N/A";
    }
  };

  const getRoleBadgeColor = (role) => {
    if (!role) return "bg-gray-500/20 text-gray-400 border-gray-500/30";

    const roleLower = role.toLowerCase();
    switch (roleLower) {
      case "admin":
        return "bg-red-500/20 text-red-400 border-red-500/30";
      case "store_keeper":
      case "storekeeper":
        return "bg-blue-500/20 text-blue-400 border-blue-500/30";
      case "manager":
        return "bg-purple-500/20 text-purple-400 border-purple-500/30";
      default:
        return "bg-gray-500/20 text-gray-400 border-gray-500/30";
    }
  };

  const getRoleDisplay = (role) => {
    if (!role) return "User";
    return role.replace("_", " ").toUpperCase();
  };

  if (loading.profile) {
    return (
      <DashboardWrapper>
        <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-blue-900 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-4 border-blue-500 border-t-transparent mx-auto mb-6"></div>
            <h2 className="text-xl font-semibold text-white mb-2">
              Loading Profile
            </h2>
            <p className="text-gray-400">
              Please wait while we load your data...
            </p>
          </div>
        </div>
      </DashboardWrapper>
    );
  }

  return (
    <DashboardWrapper>
      <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-blue-900 py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          {/* Notifications */}
          <AnimatePresence>
            {notifications.success && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="mb-6 bg-gradient-to-r from-green-500/20 to-emerald-500/10 border border-green-500/30 rounded-xl p-4 flex items-center"
              >
                <CheckCircle className="w-6 h-6 text-green-400 mr-3 flex-shrink-0" />
                <div className="flex-grow">
                  <div className="text-green-400 font-medium">
                    {notifications.success}
                  </div>
                </div>
                <button
                  onClick={() =>
                    setNotifications((prev) => ({ ...prev, success: "" }))
                  }
                  className="text-green-400 hover:text-green-300"
                >
                  ×
                </button>
              </motion.div>
            )}

            {notifications.error && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="mb-6 bg-gradient-to-r from-red-500/20 to-red-600/10 border border-red-500/30 rounded-xl p-4 flex items-center"
              >
                <AlertCircle className="w-6 h-6 text-red-400 mr-3 flex-shrink-0" />
                <div className="flex-grow">
                  <div className="text-red-400 font-medium">
                    {notifications.error}
                  </div>
                  {errors.profile.general && (
                    <p className="text-red-400/80 text-sm mt-1">
                      {errors.profile.general}
                    </p>
                  )}
                  {errors.password.general && (
                    <p className="text-red-400/80 text-sm mt-1">
                      {errors.password.general}
                    </p>
                  )}
                </div>
                <button
                  onClick={() =>
                    setNotifications((prev) => ({ ...prev, error: "" }))
                  }
                  className="text-red-400 hover:text-red-300"
                >
                  ×
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Header */}
          <div className="mb-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-3xl font-bold text-white">
                  Profile Settings
                </h1>
                <p className="text-gray-400 mt-2">
                  Manage your account credentials and security
                </p>
              </div>
              <div className="flex items-center space-x-3 mt-4 sm:mt-0">
                <span className="text-sm text-gray-400">
                  Last updated:{" "}
                  {formatDateTime(user.updated_at || user.created_at)}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
            {/* Left Column - User Info & Stats */}
            <div className="lg:col-span-1 space-y-6">
              {/* User Card */}
              <div className="bg-gray-800/50 backdrop-blur-xl rounded-2xl border border-gray-700/50 p-6 hover:border-gray-600/50 transition-all duration-300">
                <div className="flex flex-col items-center text-center">
                  <div className="w-28 h-28 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 rounded-full flex items-center justify-center mb-4 ring-4 ring-blue-500/20">
                    <User className="w-14 h-14 text-white" />
                  </div>
                  <h2 className="text-xl font-bold text-white">
                    {user.full_name || "User"}
                  </h2>
                  <p className="text-gray-300 mt-1">@{user.username}</p>
                  <span
                    className={`inline-block mt-3 px-4 py-1.5 rounded-full text-sm font-medium border ${getRoleBadgeColor(user.role)}`}
                  >
                    {getRoleDisplay(user.role)}
                  </span>
                  <p className="text-gray-400 text-sm mt-3 flex items-center">
                    <Mail className="w-4 h-4 mr-2" />
                    {user.email || "No email set"}
                  </p>
                  <p className="text-gray-500 text-xs mt-2 flex items-center">
                    <Calendar className="w-3 h-3 mr-1" />
                    Joined {formatDate(user.created_at)}
                  </p>
                </div>

                <div className="mt-6 space-y-3">
                  <button
                    onClick={handleLogout}
                    className="w-full py-3 bg-gradient-to-r from-red-500/20 to-red-600/10 hover:from-red-500/30 hover:to-red-600/20 text-red-400 rounded-xl transition-all duration-300 flex items-center justify-center border border-red-500/30 hover:border-red-500/50"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    Sign Out
                  </button>
                </div>
              </div>

              {/* Activity Stats */}
              <div className="bg-gray-800/50 backdrop-blur-xl rounded-2xl border border-gray-700/50 p-6 hover:border-gray-600/50 transition-all duration-300">
                <h3 className="text-lg font-semibold text-white mb-4 flex items-center">
                  <Activity className="w-5 h-5 mr-2 text-blue-400" />
                  Activity Overview
                </h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-gray-900/30 rounded-lg hover:bg-gray-900/50 transition-colors">
                    <div className="flex items-center">
                      <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center mr-3">
                        <Database className="w-4 h-4 text-blue-400" />
                      </div>
                      <span className="text-gray-300">Transactions</span>
                    </div>
                    <span className="text-white font-bold text-lg">
                      {user.stats.totalTransactions || 0}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-gray-900/30 rounded-lg hover:bg-gray-900/50 transition-colors">
                    <div className="flex items-center">
                      <div className="w-8 h-8 rounded-lg bg-red-500/20 flex items-center justify-center mr-3">
                        <AlertTriangle className="w-4 h-4 text-red-400" />
                      </div>
                      <span className="text-gray-300">Losses Reported</span>
                    </div>
                    <span className="text-white font-bold text-lg">
                      {user.stats.totalLossesReported || 0}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-gray-900/30 rounded-lg hover:bg-gray-900/50 transition-colors">
                    <div className="flex items-center">
                      <div className="w-8 h-8 rounded-lg bg-yellow-500/20 flex items-center justify-center mr-3">
                        <RefreshCw className="w-4 h-4 text-yellow-400" />
                      </div>
                      <span className="text-gray-300">Change Requests</span>
                    </div>
                    <span className="text-white font-bold text-lg">
                      {user.stats.totalChangeRequests || 0}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-gray-900/30 rounded-lg hover:bg-gray-900/50 transition-colors">
                    <div className="flex items-center">
                      <div className="w-8 h-8 rounded-lg bg-green-500/20 flex items-center justify-center mr-3">
                        <TrendingUp className="w-4 h-4 text-green-400" />
                      </div>
                      <span className="text-gray-300">Monthly Activity</span>
                    </div>
                    <span className="text-white font-bold text-lg">
                      {user.stats.monthlyActivity || 0}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column - Update Forms & Activity */}
            <div className="lg:col-span-3 space-y-8">
              {/* Tabs */}
              <div className="flex space-x-2 border-b border-gray-700/50">
                <button
                  onClick={() => setActiveTab("profile")}
                  className={`px-4 py-3 text-sm font-medium rounded-t-lg transition-colors ${
                    activeTab === "profile"
                      ? "text-blue-400 border-b-2 border-blue-500 bg-blue-500/10"
                      : "text-gray-400 hover:text-gray-300 hover:bg-gray-800/30"
                  }`}
                >
                  <Settings className="w-4 h-4 inline mr-2" />
                  Profile Settings
                </button>
                <button
                  onClick={() => setActiveTab("security")}
                  className={`px-4 py-3 text-sm font-medium rounded-t-lg transition-colors ${
                    activeTab === "security"
                      ? "text-green-400 border-b-2 border-green-500 bg-green-500/10"
                      : "text-gray-400 hover:text-gray-300 hover:bg-gray-800/30"
                  }`}
                >
                  <Shield className="w-4 h-4 inline mr-2" />
                  Security
                </button>
                <button
                  onClick={() => setActiveTab("activity")}
                  className={`px-4 py-3 text-sm font-medium rounded-t-lg transition-colors ${
                    activeTab === "activity"
                      ? "text-purple-400 border-b-2 border-purple-500 bg-purple-500/10"
                      : "text-gray-400 hover:text-gray-300 hover:bg-gray-800/30"
                  }`}
                >
                  <Activity className="w-4 h-4 inline mr-2" />
                  Recent Activity
                </button>
              </div>

              {/* Profile Update Form */}
              {activeTab === "profile" && (
                <div className="bg-gray-800/50 backdrop-blur-xl rounded-2xl border border-gray-700/50 p-6">
                  <div className="flex items-center mb-6">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-r from-blue-500 to-blue-600 flex items-center justify-center mr-3">
                      <Settings className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h2 className="text-xl font-semibold text-white">
                        Update Profile Information
                      </h2>
                      <p className="text-gray-400 text-sm">
                        Change your personal details and contact information
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleUpdateProfile}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Full Name
                        </label>
                        <input
                          type="text"
                          name="full_name"
                          value={profileForm.full_name}
                          onChange={handleProfileInputChange}
                          className="w-full h-12 bg-gray-900/50 border border-gray-700/50 rounded-xl px-4 focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all text-white"
                          placeholder="Enter your full name"
                        />
                        {errors.profile.full_name && (
                          <p className="mt-1 text-sm text-red-400">
                            {errors.profile.full_name}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Username
                        </label>
                        <input
                          type="text"
                          name="username"
                          value={profileForm.username}
                          onChange={handleProfileInputChange}
                          className="w-full h-12 bg-gray-900/50 border border-gray-700/50 rounded-xl px-4 focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all text-white"
                          placeholder="Enter new username"
                        />
                        {errors.profile.username && (
                          <p className="mt-1 text-sm text-red-400">
                            {errors.profile.username}
                          </p>
                        )}
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Email Address
                        </label>
                        <input
                          type="email"
                          name="email"
                          value={profileForm.email}
                          onChange={handleProfileInputChange}
                          className="w-full h-12 bg-gray-900/50 border border-gray-700/50 rounded-xl px-4 focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all text-white"
                          placeholder="Enter new email address"
                        />
                        {errors.profile.email && (
                          <p className="mt-1 text-sm text-red-400">
                            {errors.profile.email}
                          </p>
                        )}
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Current Password
                          <span className="text-gray-500 text-xs ml-2">
                            (Required to confirm changes)
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            type={showPasswords.current ? "text" : "password"}
                            name="currentPassword"
                            value={profileForm.currentPassword}
                            onChange={handleProfileInputChange}
                            className="w-full h-12 bg-gray-900/50 border border-gray-700/50 rounded-xl px-4 pr-12 focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all text-white"
                            placeholder="Enter your current password"
                          />
                          <button
                            type="button"
                            className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-white transition-colors"
                            onClick={() => togglePasswordVisibility("current")}
                          >
                            {showPasswords.current ? (
                              <EyeOff className="h-5 w-5" />
                            ) : (
                              <Eye className="h-5 w-5" />
                            )}
                          </button>
                        </div>
                        {errors.profile.currentPassword && (
                          <p className="mt-1 text-sm text-red-400">
                            {errors.profile.currentPassword}
                          </p>
                        )}
                      </div>
                    </div>

                    {errors.profile.general && (
                      <div className="mt-4 bg-red-500/10 border border-red-500/20 rounded-xl p-4">
                        <div className="flex items-center">
                          <AlertCircle className="w-5 h-5 text-red-400 mr-2" />
                          <p className="text-red-400 font-medium">
                            {errors.profile.general}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="mt-6">
                      <button
                        type="submit"
                        disabled={loading.updateProfile}
                        className="w-full h-12 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-white font-medium transition-all duration-300 flex items-center justify-center shadow-lg shadow-blue-500/20"
                      >
                        {loading.updateProfile ? (
                          <>
                            <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent mr-3"></div>
                            Updating Profile...
                          </>
                        ) : (
                          <>
                            <Save className="w-5 h-5 mr-2" />
                            Update Profile Information
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Password Update Form */}
              {activeTab === "security" && (
                <div className="bg-gray-800/50 backdrop-blur-xl rounded-2xl border border-gray-700/50 p-6">
                  <div className="flex items-center mb-6">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-r from-green-500 to-emerald-600 flex items-center justify-center mr-3">
                      <Shield className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h2 className="text-xl font-semibold text-white">
                        Update Password
                      </h2>
                      <p className="text-gray-400 text-sm">
                        Change your account password for enhanced security
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleUpdatePassword}>
                    <div className="space-y-6">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Current Password
                        </label>
                        <div className="relative">
                          <input
                            type={showPasswords.current ? "text" : "password"}
                            name="currentPassword"
                            value={passwordForm.currentPassword}
                            onChange={handlePasswordInputChange}
                            className="w-full h-12 bg-gray-900/50 border border-gray-700/50 rounded-xl px-4 pr-12 focus:ring-2 focus:ring-green-500/50 focus:border-green-500/50 transition-all text-white"
                            placeholder="Enter current password"
                          />
                          <button
                            type="button"
                            className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-white transition-colors"
                            onClick={() => togglePasswordVisibility("current")}
                          >
                            {showPasswords.current ? (
                              <EyeOff className="h-5 w-5" />
                            ) : (
                              <Eye className="h-5 w-5" />
                            )}
                          </button>
                        </div>
                        {errors.password.currentPassword && (
                          <p className="mt-1 text-sm text-red-400">
                            {errors.password.currentPassword}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          New Password
                        </label>
                        <div className="relative">
                          <input
                            type={showPasswords.new ? "text" : "password"}
                            name="newPassword"
                            value={passwordForm.newPassword}
                            onChange={handlePasswordInputChange}
                            className="w-full h-12 bg-gray-900/50 border border-gray-700/50 rounded-xl px-4 pr-12 focus:ring-2 focus:ring-green-500/50 focus:border-green-500/50 transition-all text-white"
                            placeholder="Enter new password"
                          />
                          <button
                            type="button"
                            className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-white transition-colors"
                            onClick={() => togglePasswordVisibility("new")}
                          >
                            {showPasswords.new ? (
                              <EyeOff className="h-5 w-5" />
                            ) : (
                              <Eye className="h-5 w-5" />
                            )}
                          </button>
                        </div>
                        {errors.password.newPassword && (
                          <p className="mt-1 text-sm text-red-400">
                            {errors.password.newPassword}
                          </p>
                        )}
                      </div>

                      {/* Password Strength Indicator */}
                      {passwordForm.newPassword && (
                        <div className="space-y-3">
                          <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-400">
                              Password Strength
                            </span>
                            <span
                              className={`text-sm font-medium ${getPasswordStrengthTextColor()}`}
                            >
                              {getPasswordStrengthText()}
                            </span>
                          </div>
                          <div className="w-full bg-gray-700 rounded-full h-2">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${getPasswordStrengthColor()}`}
                              style={{ width: `${passwordStrength}%` }}
                            ></div>
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Confirm New Password
                        </label>
                        <div className="relative">
                          <input
                            type={showPasswords.confirm ? "text" : "password"}
                            name="confirmPassword"
                            value={passwordForm.confirmPassword}
                            onChange={handlePasswordInputChange}
                            className="w-full h-12 bg-gray-900/50 border border-gray-700/50 rounded-xl px-4 pr-12 focus:ring-2 focus:ring-green-500/50 focus:border-green-500/50 transition-all text-white"
                            placeholder="Confirm new password"
                          />
                          <button
                            type="button"
                            className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-white transition-colors"
                            onClick={() => togglePasswordVisibility("confirm")}
                          >
                            {showPasswords.confirm ? (
                              <EyeOff className="h-5 w-5" />
                            ) : (
                              <Eye className="h-5 w-5" />
                            )}
                          </button>
                        </div>
                        {errors.password.confirmPassword && (
                          <p className="mt-1 text-sm text-red-400">
                            {errors.password.confirmPassword}
                          </p>
                        )}
                      </div>
                    </div>

                    {errors.password.general && (
                      <div className="mt-4 bg-red-500/10 border border-red-500/20 rounded-xl p-4">
                        <div className="flex items-center">
                          <AlertCircle className="w-5 h-5 text-red-400 mr-2" />
                          <p className="text-red-400 font-medium">
                            {errors.password.general}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="mt-6">
                      <button
                        type="submit"
                        disabled={loading.updatePassword}
                        className="w-full h-12 bg-gradient-to-r from-green-600 to-emerald-700 hover:from-green-500 hover:to-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-white font-medium transition-all duration-300 flex items-center justify-center shadow-lg shadow-green-500/20"
                      >
                        {loading.updatePassword ? (
                          <>
                            <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent mr-3"></div>
                            Updating Password...
                          </>
                        ) : (
                          <>
                            <Key className="w-5 h-5 mr-2" />
                            Update Password
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Recent Activity Tab */}
              {activeTab === "activity" && (
                <div className="bg-gray-800/50 backdrop-blur-xl rounded-2xl border border-gray-700/50 p-6">
                  <div className="flex items-center mb-6">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-r from-purple-500 to-pink-600 flex items-center justify-center mr-3">
                      <Activity className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h2 className="text-xl font-semibold text-white">
                        Recent Activity
                      </h2>
                      <p className="text-gray-400 text-sm">
                        Your recent transactions and system activities
                      </p>
                    </div>
                  </div>

                  {loading.activity ? (
                    <div className="flex items-center justify-center py-12">
                      <div className="animate-spin rounded-full h-8 w-8 border-2 border-purple-500 border-t-transparent"></div>
                      <span className="ml-3 text-gray-400">
                        Loading activity...
                      </span>
                    </div>
                  ) : recentActivity.length > 0 ? (
                    <div className="space-y-4">
                      {recentActivity.map((activity, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between p-4 bg-gray-900/30 rounded-xl hover:bg-gray-900/50 transition-colors border border-gray-700/30"
                        >
                          <div className="flex items-center">
                            <div className="w-10 h-10 rounded-lg bg-purple-500/20 flex items-center justify-center mr-3">
                              <Package className="w-5 h-5 text-purple-400" />
                            </div>
                            <div>
                              <h4 className="text-white font-medium">
                                {activity.transaction_type === "IN"
                                  ? "Stock In"
                                  : "Stock Out"}{" "}
                                - {activity.item_name || "Item"}
                              </h4>
                              <p className="text-gray-400 text-sm">
                                Quantity: {activity.quantity || 0}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm text-gray-300">
                              {formatDateTime(activity.transaction_date)}
                            </div>
                            <div
                              className={`text-xs px-2 py-1 rounded-full mt-1 inline-block ${
                                activity.transaction_type === "IN"
                                  ? "bg-green-500/20 text-green-400"
                                  : "bg-red-500/20 text-red-400"
                              }`}
                            >
                              {activity.transaction_type === "IN"
                                ? "Stock In"
                                : "Stock Out"}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-12">
                      <div className="w-16 h-16 bg-gray-900/50 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Activity className="w-8 h-8 text-gray-500" />
                      </div>
                      <h3 className="text-lg font-medium text-gray-300 mb-2">
                        No Recent Activity
                      </h3>
                      <p className="text-gray-500">
                        Your recent transactions will appear here
                      </p>
                    </div>
                  )}

                  <div className="mt-6">
                    <button
                      onClick={loadUserActivity}
                      disabled={loading.activity}
                      className="w-full py-3 bg-gray-900/50 hover:bg-gray-900/70 text-gray-300 rounded-xl transition-colors flex items-center justify-center border border-gray-700/50"
                    >
                      {loading.activity ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-2 border-gray-400 border-t-transparent mr-2"></div>
                          Refreshing...
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-4 h-4 mr-2" />
                          Refresh Activity
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardWrapper>
  );
};

export default Profile;
