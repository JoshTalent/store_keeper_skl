// routes/test.routes.js
const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const { User, Item, StockTransaction, Loss, Report } = require("../models");

// Test endpoint to check if routes are working
router.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Test routes are working!",
    timestamp: new Date().toISOString(),
  });
});

// Test database connection
router.get("/db", async (req, res) => {
  try {
    const state = mongoose.connection.readyState;
    const states = {
      0: "disconnected",
      1: "connected",
      2: "connecting",
      3: "disconnecting",
    };

    // Try to ping the database
    let dbStatus = "unknown";
    if (state === 1) {
      try {
        await mongoose.connection.db.admin().ping();
        dbStatus = "healthy";
      } catch (err) {
        dbStatus = "error";
      }
    }

    res.json({
      success: true,
      connection: {
        state: states[state] || "unknown",
        status: dbStatus,
        host: mongoose.connection.host || null,
        name: mongoose.connection.name || null,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// Test creating a test user
router.post("/create-test-user", async (req, res) => {
  try {
    const bcrypt = require("bcryptjs");

    const testUser = {
      username: "testuser",
      password: "test123",
      role: "store_keeper",
      full_name: "Test User",
      email: "test@example.com",
    };

    // Check if user already exists
    let user = await User.findOne({ username: testUser.username });

    if (!user) {
      // Hash password
      const hashedPassword = await bcrypt.hash(testUser.password, 10);

      // Create user
      user = await User.create({
        ...testUser,
        password: hashedPassword,
      });
    }

    res.json({
      success: true,
      message: user ? "User already exists" : "User created successfully",
      user: {
        id: user._id,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
        email: user.email,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// Test counting collections
router.get("/counts", async (req, res) => {
  try {
    const counts = {
      users: await User.countDocuments(),
      items: await Item.countDocuments(),
      transactions: await StockTransaction.countDocuments(),
      losses: await Loss.countDocuments(),
      reports: await Report.countDocuments(),
    };

    res.json({
      success: true,
      counts,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// Test error handling
router.get("/error", (req, res, next) => {
  next(new Error("This is a test error"));
});

module.exports = router;
