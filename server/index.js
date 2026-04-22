// index.js - MongoDB Version (Fixed Connection Options)
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");
const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");

dotenv.config();

const app = require("./app");

const PORT = process.env.PORT || 3000;
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/school_stock";

let serverStarted = false;
let serverInstance = null;
let systemUserId = null; // Cache system user ID

// MongoDB connection options - Removed deprecated options
const mongooseOptions = {
  autoIndex: true,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  family: 4, // Use IPv4, skip trying IPv6
};

// Function to create or get system user
const initializeSystemUser = async () => {
  try {
    const { User } = require("./models");

    // Check if system user already exists
    let systemUser = await User.findOne({ username: "system" });

    if (!systemUser) {
      console.log("📝 Creating system user for unauthenticated operations...");

      // Create system user with a secure random password (won't be used for login)
      const randomPassword =
        Math.random().toString(36).slice(-16) +
        Math.random().toString(36).slice(-16);
      const hashedPassword = await bcrypt.hash(randomPassword, 10);

      systemUser = await User.create({
        username: "system",
        full_name: "System User",
        email: "system@system.local",
        password: hashedPassword,
        role: "admin",
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      });

      console.log(`✅ System user created with ID: ${systemUser._id}`);
    } else {
      console.log(`✅ System user already exists with ID: ${systemUser._id}`);
    }

    systemUserId = systemUser._id;
    return systemUserId;
  } catch (error) {
    console.error("❌ Error creating system user:", error.message);
    return null;
  }
};

// Database connection verification middleware
const verifyDatabaseConnection = async (req, res, next) => {
  try {
    // Check MongoDB connection state
    if (mongoose.connection.readyState !== 1) {
      throw new Error("MongoDB not connected");
    }

    // Quick test query
    await mongoose.connection.db.admin().ping();
    next();
  } catch (error) {
    console.error("❌ Database connection error:", error.message);

    // For health checks, allow to proceed
    const isHealthCheck =
      req.path === "/health" ||
      req.path === "/api/db-status" ||
      req.path === "/api/test-db";
    if (isHealthCheck) {
      next();
    } else {
      res.status(503).json({
        success: false,
        error: "Database temporarily unavailable",
        message: "Please try again in a moment",
        timestamp: new Date().toISOString(),
      });
    }
  }
};

// Apply database verification to all API routes except health checks
app.use((req, res, next) => {
  const healthRoutes = ["/health", "/api/db-status", "/api/test-db"];
  if (healthRoutes.includes(req.path)) {
    next();
  } else {
    verifyDatabaseConnection(req, res, next);
  }
});

// Middleware to inject system user ID for unauthenticated requests
app.use((req, res, next) => {
  // For stock operations without user authentication, attach system user ID
  const stockRoutes = ["/api/stock/in", "/api/stock/out", "/api/losses/report"];
  if (stockRoutes.includes(req.path) && !req.body.user_id) {
    req.body.user_id = systemUserId;
  }
  next();
});

// MongoDB status endpoint
app.get("/api/db-status", async (req, res) => {
  try {
    const state = mongoose.connection.readyState;
    const states = {
      0: "disconnected",
      1: "connected",
      2: "connecting",
      3: "disconnecting",
    };

    // Get collection counts
    const collections = {};
    if (state === 1) {
      const models = [
        "users",
        "items",
        "stocktransactions",
        "losses",
        "reports",
      ];
      for (const model of models) {
        try {
          const count = await mongoose.connection.db
            .collection(model)
            .countDocuments();
          collections[model] = count;
        } catch (err) {
          collections[model] = 0;
        }
      }
    }

    res.json({
      status: state === 1 ? "healthy" : "degraded",
      database: {
        type: "MongoDB",
        connection_state: states[state] || "unknown",
        uri: MONGODB_URI.replace(/:[^:@]{1,100}@/, ":****@"), // Hide password
        collections: collections,
      },
      system_user: systemUserId
        ? {
            id: systemUserId,
            username: "system",
          }
        : null,
      timestamp: new Date().toISOString(),
      server_time: new Date().toLocaleString(),
    });
  } catch (error) {
    console.error("DB status error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// Test database connection
app.get("/api/test-db", async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({
        success: false,
        message: "MongoDB not connected",
        connection: {
          state: "disconnected",
          readyState: mongoose.connection.readyState,
        },
      });
    }

    // Test connection
    const admin = mongoose.connection.db.admin();
    const serverInfo = await admin.serverInfo();

    // Get collection stats
    const collections = await mongoose.connection.db
      .listCollections()
      .toArray();

    res.json({
      success: true,
      message: "MongoDB connection successful",
      stats: {
        database: mongoose.connection.name,
        host: mongoose.connection.host,
        port: mongoose.connection.port,
        collections: collections.length,
        mongodb_version: serverInfo.version,
      },
      connection: {
        state: "connected",
        readyState: mongoose.connection.readyState,
      },
      system_user: systemUserId
        ? {
            id: systemUserId,
            username: "system",
          }
        : null,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Test DB error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// Endpoint to get system user info
app.get("/api/system-user", async (req, res) => {
  try {
    if (!systemUserId) {
      return res.status(404).json({
        success: false,
        error: "System user not initialized",
      });
    }

    const { User } = require("./models");
    const systemUser = await User.findById(systemUserId).select("-password");

    res.json({
      success: true,
      user: systemUser,
    });
  } catch (error) {
    console.error("Error getting system user:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Create default users endpoint
app.post("/api/create-default-users", async (req, res) => {
  try {
    const { User } = require("./models");

    console.log("📝 Creating default users...");

    const defaultUsers = [
      {
        username: "admin",
        password: "admin123",
        role: "admin",
        full_name: "System Administrator",
        email: "admin@school.edu",
      },
      {
        username: "storekeeper",
        password: "store123",
        role: "store_keeper",
        full_name: "Store Manager",
        email: "store@school.edu",
      },
      {
        username: "josh_talent123",
        password: "One dance1",
        role: "admin",
        full_name: "Josh Talent",
        email: "josh@school.edu",
      },
    ];

    const results = [];

    for (const userData of defaultUsers) {
      try {
        // Check if user exists
        const existingUser = await User.findOne({
          username: userData.username,
        });

        if (existingUser) {
          results.push({
            username: userData.username,
            success: true,
            message: "User already exists",
            userId: existingUser._id,
          });
          console.log(`✅ User ${userData.username} already exists`);
          continue;
        }

        // Hash password and create user
        const hashedPassword = await bcrypt.hash(userData.password, 10);

        const user = await User.create({
          ...userData,
          password: hashedPassword,
        });

        results.push({
          username: user.username,
          success: true,
          message: "Created successfully",
          userId: user._id,
          role: user.role,
        });

        console.log(`✅ Created user: ${user.username} (${user.role})`);
      } catch (error) {
        results.push({
          username: userData.username,
          success: false,
          error: error.message,
        });
        console.error(
          `❌ Error creating user ${userData.username}:`,
          error.message,
        );
      }
    }

    const created = results.filter(
      (r) => r.success && r.message === "Created successfully",
    ).length;
    const existing = results.filter(
      (r) => r.success && r.message === "User already exists",
    ).length;
    const failed = results.filter((r) => !r.success).length;

    res.json({
      success: true,
      summary: {
        total: defaultUsers.length,
        created: created,
        existing: existing,
        failed: failed,
      },
      details: results,
      login_info: {
        admin: { username: "admin", password: "admin123" },
        storekeeper: { username: "storekeeper", password: "store123" },
        josh: { username: "josh_talent123", password: "One dance1" },
      },
      system_user: systemUserId
        ? {
            id: systemUserId,
            username: "system",
          }
        : null,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error in create-default-users:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Check users endpoint
app.get("/api/check-users", async (req, res) => {
  try {
    const { User } = require("./models");

    const users = await User.find().select("-password").sort({ username: 1 });

    const stats = await User.aggregate([
      {
        $group: {
          _id: "$role",
          count: { $sum: 1 },
          active: { $sum: { $cond: ["$is_active", 1, 0] } },
        },
      },
    ]);

    res.json({
      success: true,
      userCount: users.length,
      stats: stats,
      system_user: systemUserId
        ? {
            id: systemUserId,
            username: "system",
          }
        : null,
      users: users.map((user) => ({
        ...user.toObject(),
        created_at: user.created_at,
        updated_at: user.updated_at,
        is_active: user.is_active,
      })),
    });
  } catch (error) {
    console.error("Error checking users:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Test login endpoint
app.post("/api/test-login", async (req, res) => {
  try {
    const { User } = require("./models");
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        error: "Username and password are required",
      });
    }

    // Find user
    const user = await User.findOne({ username });

    if (!user) {
      return res.json({
        success: false,
        error: "User not found",
      });
    }

    // Check if user is active
    if (!user.is_active) {
      return res.json({
        success: false,
        error: "User account is deactivated",
      });
    }

    // Compare password
    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      return res.json({
        success: false,
        error: "Incorrect password",
      });
    }

    res.json({
      success: true,
      message: "Login successful",
      user: user.toJSON(), // Removes password automatically
    });
  } catch (error) {
    console.error("Test login error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Graceful shutdown
const shutdown = async () => {
  console.log("\n👋 Shutting down gracefully...");

  if (serverInstance) {
    serverInstance.close(() => {
      console.log("🛑 HTTP server closed");
    });
  }

  if (mongoose.connection.readyState === 1) {
    try {
      await mongoose.disconnect();
      console.log("✅ MongoDB connection closed");
    } catch (err) {
      console.error("Error closing MongoDB connection:", err.message);
    }
  }
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// Connect to MongoDB and start server
const startServer = async () => {
  if (serverStarted) {
    console.log("⚠️ Server already running, skipping start");
    return;
  }

  try {
    serverStarted = true;

    console.log("🚀 Starting School Stock Management System...");
    console.log("=".repeat(50));
    console.log(`📊 Database: MongoDB`);
    console.log(
      `🔗 Connection: ${MONGODB_URI.replace(/:[^:@]{1,100}@/, ":****@")}`,
    );
    console.log("=".repeat(50));

    // Connect to MongoDB with retry logic
    let retryCount = 0;
    const maxRetries = 3;

    while (retryCount < maxRetries) {
      try {
        await mongoose.connect(MONGODB_URI);
        console.log("✅ MongoDB connected successfully");
        break;
      } catch (error) {
        retryCount++;
        console.error(
          `❌ MongoDB connection attempt ${retryCount} failed:`,
          error.message,
        );

        if (retryCount < maxRetries) {
          console.log(`🔄 Retrying in 2 seconds...`);
          await new Promise((r) => setTimeout(r, 2000));
        } else {
          console.error(
            "❌ Max retries reached. Starting server without database connection.",
          );
        }
      }
    }

    // Initialize system user after database connection
    if (mongoose.connection.readyState === 1) {
      await initializeSystemUser();
    }

    // Start server
    serverInstance = app.listen(PORT, () => {
      console.log("\n" + "=".repeat(50));
      console.log(`✅ Server running on port ${PORT}`);
      console.log("=".repeat(50));
      console.log(`🌐 API: http://localhost:${PORT}/api`);
      console.log(`❤️ Health: http://localhost:${PORT}/health`);
      console.log(`🗄️  DB Status: http://localhost:${PORT}/api/db-status`);
      console.log(`🔧 Test DB: http://localhost:${PORT}/api/test-db`);
      if (systemUserId) {
        console.log(`👤 System User ID: ${systemUserId}`);
        console.log(`🔓 Unauthenticated stock operations enabled`);
      }
      console.log("\n🚀 Ready to use!");
    });
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    serverStarted = false;
    process.exit(1);
  }
};

// Export for testing
module.exports = { startServer, app, getSystemUserId: () => systemUserId };

// Auto-start if not in test environment
if (require.main === module) {
  startServer();
}
