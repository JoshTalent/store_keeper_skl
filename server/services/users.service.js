// services/users.service.js - MongoDB Version
const { User } = require("../models");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

// Helper function to safely get user with all expected fields
const safeGetUser = (user) => {
  if (!user) return null;

  const userObj = user.toObject ? user.toObject() : user;

  return {
    id: userObj._id || userObj.id,
    _id: userObj._id,
    username: userObj.username || "",
    role: userObj.role || "store_keeper",
    full_name: userObj.full_name || "",
    email: userObj.email || "",
    created_at:
      userObj.created_at || userObj.createdAt || new Date().toISOString(),
    updated_at:
      userObj.updated_at ||
      userObj.updatedAt ||
      userObj.created_at ||
      new Date().toISOString(),
    is_active: userObj.is_active !== undefined ? userObj.is_active : true,
  };
};

// Get user by username
const getUserByUsername = async (username) => {
  try {
    const user = await User.findOne({
      username: username.toLowerCase().trim(),
      is_active: true,
    });

    return safeGetUser(user);
  } catch (error) {
    console.error("Error in getUserByUsername:", error.message);
    throw error;
  }
};

// Get user by ID
const getUserById = async (id) => {
  try {
    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }

    const user = await User.findById(id).where("is_active").equals(true);
    return safeGetUser(user);
  } catch (error) {
    console.error("Error in getUserById:", error.message);
    throw error;
  }
};

// Get all users
const getAllUsers = async () => {
  try {
    const users = await User.find().select("-password").sort({ username: 1 });

    return users.map((user) => safeGetUser(user));
  } catch (error) {
    console.error("Error in getAllUsers:", error.message);
    throw error;
  }
};

// Get user by username with password (for authentication)
const getUserByUsernameWithPassword = async (username) => {
  try {
    const user = await User.findOne({
      username: username.toLowerCase().trim(),
    });

    return user;
  } catch (error) {
    console.error("Error in getUserByUsernameWithPassword:", error.message);
    throw error;
  }
};

// Get user by ID with password (for internal use)
const getUserByIdWithPassword = async (id) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }

    const user = await User.findById(id);
    return user;
  } catch (error) {
    console.error("Error in getUserByIdWithPassword:", error.message);
    throw error;
  }
};

// Create new user
const createUser = async (userData) => {
  try {
    const { username, password, role, full_name, email } = userData;

    // Check if user already exists
    const existingUser = await User.findOne({
      username: username.toLowerCase().trim(),
    });

    if (existingUser) {
      throw new Error("Username already exists");
    }

    // Check if email already exists (if provided)
    if (email) {
      const existingEmail = await User.findOne({
        email: email.toLowerCase().trim(),
      });

      if (existingEmail) {
        throw new Error("Email already exists");
      }
    }

    // Create new user (password will be hashed by pre-save hook)
    const user = new User({
      username: username.toLowerCase().trim(),
      password,
      role,
      full_name: full_name.trim(),
      email: email ? email.toLowerCase().trim() : undefined,
      is_active: true,
    });

    await user.save();

    return safeGetUser(user);
  } catch (error) {
    console.error("Error in createUser:", error.message);
    throw error;
  }
};

// Update user profile (username, email, full_name)
const updateUserProfile = async (userId, updates, currentPassword) => {
  try {
    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new Error("Invalid user ID");
    }

    // Get user with password
    const user = await User.findById(userId);

    if (!user) {
      throw new Error("User not found");
    }

    // Verify current password
    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      throw new Error("Current password is incorrect");
    }

    const { username, email, full_name } = updates;
    const updateFields = {};

    // Validate and add username
    if (username && username !== user.username) {
      // Check if username exists
      const existingUser = await User.findOne({
        username: username.toLowerCase().trim(),
        _id: { $ne: userId },
      });

      if (existingUser) {
        throw new Error("Username already exists");
      }

      updateFields.username = username.toLowerCase().trim();
    }

    // Validate and add email
    if (email && email !== user.email) {
      // Check if email exists
      const existingEmail = await User.findOne({
        email: email.toLowerCase().trim(),
        _id: { $ne: userId },
      });

      if (existingEmail) {
        throw new Error("Email already exists");
      }

      updateFields.email = email.toLowerCase().trim();
    }

    // Add full_name if provided and different
    if (full_name && full_name !== user.full_name) {
      updateFields.full_name = full_name.trim();
    }

    // If no changes, throw error
    if (Object.keys(updateFields).length === 0) {
      throw new Error("No changes to update");
    }

    // Update user
    const updatedUser = await User.findByIdAndUpdate(userId, updateFields, {
      new: true,
      runValidators: true,
    }).select("-password");

    return safeGetUser(updatedUser);
  } catch (error) {
    console.error("Error in updateUserProfile:", error.message);
    throw error;
  }
};

// Update username only (for backward compatibility)
const updateUserUsername = async (
  userId,
  newUsername,
  newEmail,
  currentPassword,
) => {
  try {
    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new Error("Invalid user ID");
    }

    // Get user with password
    const user = await User.findById(userId);

    if (!user) {
      throw new Error("User not found");
    }

    // Verify current password
    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      throw new Error("Current password is incorrect");
    }

    const updateFields = {};

    // Check if new username exists (if username is being changed)
    if (newUsername && newUsername !== user.username) {
      const existingUser = await User.findOne({
        username: newUsername.toLowerCase().trim(),
        _id: { $ne: userId },
      });

      if (existingUser) {
        throw new Error("Username already exists");
      }

      updateFields.username = newUsername.toLowerCase().trim();
    }

    // Check if new email exists (if email is being changed)
    if (newEmail && newEmail !== user.email) {
      const existingEmail = await User.findOne({
        email: newEmail.toLowerCase().trim(),
        _id: { $ne: userId },
      });

      if (existingEmail) {
        throw new Error("Email already exists");
      }

      updateFields.email = newEmail.toLowerCase().trim();
    }

    // If no changes, throw error
    if (Object.keys(updateFields).length === 0) {
      throw new Error("No changes to update");
    }

    // Update user
    const updatedUser = await User.findByIdAndUpdate(userId, updateFields, {
      new: true,
      runValidators: true,
    }).select("-password");

    return safeGetUser(updatedUser);
  } catch (error) {
    console.error("Error in updateUserUsername:", error.message);
    throw error;
  }
};

// Update user password
const updateUserPassword = async (userId, currentPassword, newPassword) => {
  try {
    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new Error("Invalid user ID");
    }

    // Get user with password
    const user = await User.findById(userId);

    if (!user) {
      throw new Error("User not found");
    }

    // Verify current password
    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      throw new Error("Current password is incorrect");
    }

    // Validate new password strength
    if (newPassword.length < 6) {
      throw new Error("New password must be at least 6 characters long");
    }

    // Update password (will be hashed by pre-save hook)
    user.password = newPassword;
    await user.save();

    return true;
  } catch (error) {
    console.error("Error in updateUserPassword:", error.message);
    throw error;
  }
};

// Get user profile with statistics
const getUserProfileWithStats = async (userId) => {
  try {
    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return null;
    }

    const user = await User.findById(userId).select("-password");

    if (!user) {
      return null;
    }

    // Get additional statistics using aggregation
    const { StockTransaction, Loss, ChangeRequest } = require("../models");

    const [transactionStats, lossStats, requestStats] = await Promise.all([
      StockTransaction.aggregate([
        { $match: { user_id: user._id } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            lastActivity: { $max: "$transaction_date" },
            totalIn: {
              $sum: { $cond: [{ $eq: ["$transaction_type", "IN"] }, 1, 0] },
            },
            totalOut: {
              $sum: { $cond: [{ $eq: ["$transaction_type", "OUT"] }, 1, 0] },
            },
          },
        },
      ]),
      Loss.countDocuments({ user_id: user._id }),
      ChangeRequest.countDocuments({ user_id: user._id }),
    ]);

    const stats = transactionStats[0] || {};

    return {
      ...safeGetUser(user),
      stats: {
        totalTransactions: stats.total || 0,
        totalIn: stats.totalIn || 0,
        totalOut: stats.totalOut || 0,
        totalLossesReported: lossStats || 0,
        totalChangeRequests: requestStats || 0,
        lastActivity: stats.lastActivity || null,
      },
    };
  } catch (error) {
    console.error("Error in getUserProfileWithStats:", error.message);

    // Return user without stats if there's an error
    const user = await getUserById(userId);
    return {
      ...user,
      stats: {
        totalTransactions: 0,
        totalIn: 0,
        totalOut: 0,
        totalLossesReported: 0,
        totalChangeRequests: 0,
        lastActivity: null,
      },
    };
  }
};

// Deactivate user (soft delete)
const deactivateUser = async (userId, adminId) => {
  try {
    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new Error("Invalid user ID");
    }

    // Check if admin exists and is admin
    const admin = await User.findById(adminId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin access required");
    }

    // Don't allow deactivating yourself
    if (userId === adminId) {
      throw new Error("Cannot deactivate your own account");
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { is_active: false },
      { new: true },
    ).select("-password");

    return safeGetUser(user);
  } catch (error) {
    console.error("Error in deactivateUser:", error.message);
    throw error;
  }
};

// Activate user
const activateUser = async (userId, adminId) => {
  try {
    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      throw new Error("Invalid user ID");
    }

    // Check if admin exists and is admin
    const admin = await User.findById(adminId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin access required");
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { is_active: true },
      { new: true },
    ).select("-password");

    return safeGetUser(user);
  } catch (error) {
    console.error("Error in activateUser:", error.message);
    throw error;
  }
};

// Get users by role
const getUsersByRole = async (role) => {
  try {
    const users = await User.find({
      role,
      is_active: true,
    })
      .select("-password")
      .sort({ full_name: 1 });

    return users.map((user) => safeGetUser(user));
  } catch (error) {
    console.error("Error in getUsersByRole:", error.message);
    throw error;
  }
};

// Search users
const searchUsers = async (searchTerm) => {
  try {
    const users = await User.find({
      $and: [
        { is_active: true },
        {
          $or: [
            { username: { $regex: searchTerm, $options: "i" } },
            { full_name: { $regex: searchTerm, $options: "i" } },
            { email: { $regex: searchTerm, $options: "i" } },
          ],
        },
      ],
    })
      .select("-password")
      .sort({ full_name: 1 })
      .limit(20);

    return users.map((user) => safeGetUser(user));
  } catch (error) {
    console.error("Error in searchUsers:", error.message);
    throw error;
  }
};

// Get user statistics (for admin dashboard)
const getUserStatistics = async () => {
  try {
    const stats = await User.aggregate([
      {
        $group: {
          _id: null,
          totalUsers: { $sum: 1 },
          activeUsers: {
            $sum: { $cond: ["$is_active", 1, 0] },
          },
          inactiveUsers: {
            $sum: { $cond: ["$is_active", 0, 1] },
          },
          admins: {
            $sum: { $cond: [{ $eq: ["$role", "admin"] }, 1, 0] },
          },
          storeKeepers: {
            $sum: { $cond: [{ $eq: ["$role", "store_keeper"] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          _id: 0,
          totalUsers: 1,
          activeUsers: 1,
          inactiveUsers: 1,
          admins: 1,
          storeKeepers: 1,
        },
      },
    ]);

    // Get recent users
    const recentUsers = await User.find()
      .select("-password")
      .sort({ created_at: -1 })
      .limit(5);

    return {
      ...(stats[0] || {
        totalUsers: 0,
        activeUsers: 0,
        inactiveUsers: 0,
        admins: 0,
        storeKeepers: 0,
      }),
      recentUsers: recentUsers.map((u) => safeGetUser(u)),
    };
  } catch (error) {
    console.error("Error in getUserStatistics:", error.message);
    throw error;
  }
};

// Bulk create users (for testing/initialization)
const bulkCreateUsers = async (usersData) => {
  try {
    const results = {
      created: 0,
      failed: 0,
      errors: [],
    };

    for (const userData of usersData) {
      try {
        await createUser(userData);
        results.created++;
      } catch (error) {
        results.failed++;
        results.errors.push({
          username: userData.username,
          error: error.message,
        });
      }
    }

    return results;
  } catch (error) {
    console.error("Error in bulkCreateUsers:", error.message);
    throw error;
  }
};

// Check if email exists
const emailExists = async (email, excludeUserId = null) => {
  try {
    const query = { email: email.toLowerCase().trim() };
    if (excludeUserId) {
      query._id = { $ne: excludeUserId };
    }

    const user = await User.findOne(query);
    return !!user;
  } catch (error) {
    console.error("Error in emailExists:", error.message);
    throw error;
  }
};

// Check if username exists
const usernameExists = async (username, excludeUserId = null) => {
  try {
    const query = { username: username.toLowerCase().trim() };
    if (excludeUserId) {
      query._id = { $ne: excludeUserId };
    }

    const user = await User.findOne(query);
    return !!user;
  } catch (error) {
    console.error("Error in usernameExists:", error.message);
    throw error;
  }
};

// No need for fixMissingColumns in MongoDB - schemas are fixed
const fixMissingColumns = async () => {
  console.log("✅ MongoDB schemas already have all required fields");
  return true;
};

// Check if updated_at column exists (always true for MongoDB)
const checkUpdatedAtColumn = async () => {
  return true; // MongoDB always has timestamps if schema includes them
};

module.exports = {
  getUserByUsername,
  getUserById,
  getAllUsers,
  createUser,
  updateUserUsername,
  updateUserPassword,
  updateUserProfile,
  getUserProfileWithStats,
  deactivateUser,
  activateUser,
  getUsersByRole,
  searchUsers,
  getUserStatistics,
  bulkCreateUsers,
  emailExists,
  usernameExists,
  getUserByUsernameWithPassword,
  getUserByIdWithPassword,
  safeGetUser,
  fixMissingColumns,
  checkUpdatedAtColumn,
};

