// controllers/users.controller.js - MongoDB Version
const usersService = require("../services/users.service");
const { User } = require("../models");

// Helper function to ensure user object has all required fields
const normalizeUserResponse = (user) => {
  if (!user) return null;

  return {
    id: user._id || user.id,
    username: user.username || "",
    role: user.role || "store_keeper",
    full_name: user.full_name || "",
    email: user.email || "",
    created_at: user.created_at || user.createdAt || new Date().toISOString(),
    updated_at:
      user.updated_at ||
      user.updatedAt ||
      user.created_at ||
      new Date().toISOString(),
    is_active: user.is_active !== undefined ? user.is_active : true,
  };
};

// Email validation helper
const isValidEmail = (email) => {
  if (!email) return true; // Email is optional
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// Login user
const login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        error: "Username and password are required",
      });
    }

    // Find user with password (for comparison)
    const user = await usersService.getUserByUsernameWithPassword(username);

    if (!user) {
      return res.status(401).json({
        success: false,
        error: "Invalid credentials",
      });
    }

    // Check if user is active
    if (!user.is_active) {
      return res.status(401).json({
        success: false,
        error: "Account is deactivated. Please contact administrator.",
      });
    }

    // Verify password
    const isValidPassword = await user.comparePassword(password);

    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        error: "Invalid credentials",
      });
    }

    // Get user without password for response
    const userWithoutPassword = await usersService.getUserById(user._id);

    // Normalize user response
    const normalizedUser = normalizeUserResponse(userWithoutPassword);

    res.json({
      success: true,
      message: "Login successful",
      user: {
        id: normalizedUser.id,
        username: normalizedUser.username,
        role: normalizedUser.role,
        full_name: normalizedUser.full_name,
        email: normalizedUser.email,
        created_at: normalizedUser.created_at,
        updated_at: normalizedUser.updated_at,
        is_active: normalizedUser.is_active,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    res.status(500).json({
      success: false,
      error: "Server error during login",
      details:
        process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

// Get user profile with statistics
const getProfile = async (req, res) => {
  try {
    // Get user ID from query params, body, or headers
    const userId =
      req.query.userId || req.body.userId || req.headers["user-id"];

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: "User ID is required",
      });
    }

    // Get user profile with stats
    const userProfile = await usersService.getUserProfileWithStats(userId);

    if (!userProfile) {
      return res.status(404).json({
        success: false,
        error: "User not found",
      });
    }

    res.json({
      success: true,
      user: userProfile,
    });
  } catch (error) {
    console.error("Get profile error:", error.message);

    // Handle invalid ObjectId
    if (error.message.includes("Invalid user ID format")) {
      return res.status(400).json({
        success: false,
        error: "Invalid user ID format",
      });
    }

    res.status(500).json({
      success: false,
      error: "Failed to fetch profile",
      details:
        process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

// Update user profile (username, full_name, email)
const updateProfile = async (req, res) => {
  try {
    const { userId, username, full_name, email, currentPassword } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: "User ID is required",
      });
    }

    // Check if any updates are provided
    if (!username && !full_name && !email) {
      return res.status(400).json({
        success: false,
        error:
          "At least one field (username, full_name, or email) is required to update",
      });
    }

    if (!currentPassword) {
      return res.status(400).json({
        success: false,
        error: "Current password is required for verification",
      });
    }

    // Validate email if provided
    if (email && !isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        error: "Invalid email format",
      });
    }

    // Validate username if provided
    if (username && username.length < 3) {
      return res.status(400).json({
        success: false,
        error: "Username must be at least 3 characters long",
      });
    }

    // Validate full_name if provided
    if (full_name && full_name.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: "Full name cannot be empty",
      });
    }

    // Update user profile
    const updatedUser = await usersService.updateUserProfile(
      userId,
      { username, full_name, email },
      currentPassword,
    );

    res.json({
      success: true,
      message: "Profile updated successfully",
      user: updatedUser,
    });
  } catch (error) {
    console.error("Update profile error:", error.message);

    // Handle specific error messages
    if (error.message === "Current password is incorrect") {
      return res.status(401).json({
        success: false,
        error: error.message,
      });
    }

    if (
      error.message === "Username already exists" ||
      error.message === "Email already exists"
    ) {
      return res.status(409).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message === "No changes to update") {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("Invalid user ID format")) {
      return res.status(400).json({
        success: false,
        error: "Invalid user ID format",
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to update profile",
    });
  }
};

// Legacy update username method (for backward compatibility)
const updateUsername = async (req, res) => {
  try {
    const { userId, username, currentPassword, email } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: "User ID is required",
      });
    }

    if (!username && !email) {
      return res.status(400).json({
        success: false,
        error: "New username or email is required",
      });
    }

    if (!currentPassword) {
      return res.status(400).json({
        success: false,
        error: "Current password is required",
      });
    }

    // Validate email if provided
    if (email && !isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        error: "Invalid email format",
      });
    }

    // Validate username if provided
    if (username && username.length < 3) {
      return res.status(400).json({
        success: false,
        error: "Username must be at least 3 characters long",
      });
    }

    const updatedUser = await usersService.updateUserUsername(
      userId,
      username,
      email,
      currentPassword,
    );

    res.json({
      success: true,
      message: "Profile updated successfully",
      user: updatedUser,
    });
  } catch (error) {
    console.error("Update username error:", error.message);

    if (error.message === "Current password is incorrect") {
      return res.status(401).json({
        success: false,
        error: error.message,
      });
    }

    if (
      error.message === "Username already exists" ||
      error.message === "Email already exists"
    ) {
      return res.status(409).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("Invalid user ID format")) {
      return res.status(400).json({
        success: false,
        error: "Invalid user ID format",
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to update profile",
    });
  }
};

// Update password
const updatePassword = async (req, res) => {
  try {
    const { userId, currentPassword, newPassword, confirmPassword } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: "User ID is required",
      });
    }

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        error: "All password fields are required",
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: "New passwords do not match",
      });
    }

    // Additional password validation
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: "Password must be at least 6 characters long",
      });
    }

    await usersService.updateUserPassword(userId, currentPassword, newPassword);

    res.json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    console.error("Update password error:", error.message);

    if (error.message === "Current password is incorrect") {
      return res.status(401).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("Invalid user ID format")) {
      return res.status(400).json({
        success: false,
        error: "Invalid user ID format",
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to update password",
    });
  }
};

// Get all users
const getAllUsers = async (req, res) => {
  try {
    const users = await usersService.getAllUsers();

    res.json({
      success: true,
      count: users.length,
      users: users,
    });
  } catch (error) {
    console.error("Get all users error:", error.message);

    res.status(500).json({
      success: false,
      error: "Failed to fetch users",
      details:
        process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

// Check users (simplified version)
const checkUsers = async (req, res) => {
  try {
    const users = await usersService.getAllUsers();

    res.json({
      success: true,
      count: users.length,
      users: users,
    });
  } catch (error) {
    console.error("Check users error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Create new user
const createUser = async (req, res) => {
  try {
    const { username, password, role, full_name, email } = req.body;

    if (!username || !password || !role || !full_name) {
      return res.status(400).json({
        success: false,
        error: "Username, password, role, and full_name are required",
      });
    }

    // Validate username
    if (username.length < 3) {
      return res.status(400).json({
        success: false,
        error: "Username must be at least 3 characters long",
      });
    }

    // Validate password
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        error: "Password must be at least 6 characters long",
      });
    }

    // Validate role
    if (!["admin", "store_keeper"].includes(role)) {
      return res.status(400).json({
        success: false,
        error: "Role must be either 'admin' or 'store_keeper'",
      });
    }

    // Validate email if provided
    if (email && !isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        error: "Invalid email format",
      });
    }

    const newUser = await usersService.createUser({
      username,
      password,
      role,
      full_name,
      email,
    });

    res.status(201).json({
      success: true,
      message: "User created successfully",
      user: newUser,
    });
  } catch (error) {
    console.error("Create user error:", error.message);

    // Handle duplicate key errors
    if (error.message === "Username already exists") {
      return res.status(409).json({
        success: false,
        error: "Username already exists",
      });
    }

    if (error.message === "Email already exists") {
      return res.status(409).json({
        success: false,
        error: "Email already exists",
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to create user",
    });
  }
};

// Get current user (from session/token)
const getCurrentUser = async (req, res) => {
  try {
    // Get user ID from query params, body, or headers
    const userId =
      req.query.userId || req.body.userId || req.headers["user-id"];

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: "User ID is required",
      });
    }

    const user = await usersService.getUserById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: "User not found",
      });
    }

    res.json({
      success: true,
      user: user,
    });
  } catch (error) {
    console.error("Get current user error:", error.message);

    if (error.message.includes("Invalid user ID format")) {
      return res.status(400).json({
        success: false,
        error: "Invalid user ID format",
      });
    }

    res.status(500).json({
      success: false,
      error: "Failed to fetch user",
    });
  }
};

// Deactivate user (soft delete)
const deactivateUser = async (req, res) => {
  try {
    const { userId, adminId } = req.body;

    if (!userId || !adminId) {
      return res.status(400).json({
        success: false,
        error: "User ID and Admin ID are required",
      });
    }

    const result = await usersService.deactivateUser(userId, adminId);

    res.json({
      success: true,
      message: "User deactivated successfully",
      user: result,
    });
  } catch (error) {
    console.error("Deactivate user error:", error.message);

    if (error.message === "Unauthorized: Admin access required") {
      return res.status(403).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message === "Cannot deactivate your own account") {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("Invalid user ID format")) {
      return res.status(400).json({
        success: false,
        error: "Invalid user ID format",
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to deactivate user",
    });
  }
};

// Activate user
const activateUser = async (req, res) => {
  try {
    const { userId, adminId } = req.body;

    if (!userId || !adminId) {
      return res.status(400).json({
        success: false,
        error: "User ID and Admin ID are required",
      });
    }

    const result = await usersService.activateUser(userId, adminId);

    res.json({
      success: true,
      message: "User activated successfully",
      user: result,
    });
  } catch (error) {
    console.error("Activate user error:", error.message);

    if (error.message === "Unauthorized: Admin access required") {
      return res.status(403).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("Invalid user ID format")) {
      return res.status(400).json({
        success: false,
        error: "Invalid user ID format",
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to activate user",
    });
  }
};

// Get users by role
const getUsersByRole = async (req, res) => {
  try {
    const { role } = req.params;

    if (!role || !["admin", "store_keeper"].includes(role)) {
      return res.status(400).json({
        success: false,
        error: "Valid role (admin or store_keeper) is required",
      });
    }

    const users = await usersService.getUsersByRole(role);

    res.json({
      success: true,
      count: users.length,
      users: users,
    });
  } catch (error) {
    console.error("Get users by role error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message || "Failed to fetch users",
    });
  }
};

// Search users
const searchUsers = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: "Search query must be at least 2 characters long",
      });
    }

    const users = await usersService.searchUsers(q);

    res.json({
      success: true,
      count: users.length,
      users: users,
    });
  } catch (error) {
    console.error("Search users error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message || "Failed to search users",
    });
  }
};

// Get user statistics
const getUserStatistics = async (req, res) => {
  try {
    const stats = await usersService.getUserStatistics();

    res.json({
      success: true,
      stats: stats,
    });
  } catch (error) {
    console.error("Get user statistics error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message || "Failed to fetch user statistics",
    });
  }
};

// Check if username exists
const checkUsername = async (req, res) => {
  try {
    const { username } = req.params;
    const { excludeUserId } = req.query;

    if (!username) {
      return res.status(400).json({
        success: false,
        error: "Username is required",
      });
    }

    const exists = await usersService.usernameExists(username, excludeUserId);

    res.json({
      success: true,
      username: username,
      exists: exists,
      available: !exists,
    });
  } catch (error) {
    console.error("Check username error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message || "Failed to check username",
    });
  }
};

// Check if email exists
const checkEmail = async (req, res) => {
  try {
    const { email } = req.params;
    const { excludeUserId } = req.query;

    if (!email) {
      return res.status(400).json({
        success: false,
        error: "Email is required",
      });
    }

    const exists = await usersService.emailExists(email, excludeUserId);

    res.json({
      success: true,
      email: email,
      exists: exists,
      available: !exists,
    });
  } catch (error) {
    console.error("Check email error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message || "Failed to check email",
    });
  }
};

// Fix database schema (for MongoDB this is just a health check)
const fixDatabaseSchema = async (req, res) => {
  try {
    console.log("🔧 Manual database schema check requested");

    // For MongoDB, we don't need to fix columns, just check connection
    const result = await usersService.fixMissingColumns();

    res.json({
      success: true,
      message: "MongoDB schema check completed",
      fixed: result,
      note: "MongoDB schemas are fixed and don't need runtime alterations",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Schema check error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

module.exports = {
  login,
  getProfile,
  getCurrentUser,
  updateProfile,
  updateUsername,
  updatePassword,
  getAllUsers,
  checkUsers,
  createUser,
  deactivateUser,
  activateUser,
  getUsersByRole,
  searchUsers,
  getUserStatistics,
  checkUsername,
  checkEmail,
  fixDatabaseSchema,
  isValidEmail,
  normalizeUserResponse,
};
