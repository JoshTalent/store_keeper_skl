// app.js - MongoDB Version
const express = require("express");
const cors = require("cors");
const path = require("path");

// Import routes
const itemsRoutes = require("./routes/items.routes");
const stockRoutes = require("./routes/stock.routes");
const usersRoutes = require("./routes/users.routes");
const lossesRoutes = require("./routes/losses.routes");
const reportsRoutes = require("./routes/reports.routes");
const testRoutes = require("./routes/test.routes");

const app = express();

// Middleware
app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`${timestamp} ${req.method} ${req.url}`);

  // Log request body for debugging (excluding sensitive data)
  if (req.body && Object.keys(req.body).length > 0) {
    const safeBody = { ...req.body };
    if (safeBody.password) safeBody.password = "***HIDDEN***";
    if (safeBody.currentPassword) safeBody.currentPassword = "***HIDDEN***";
    if (safeBody.newPassword) safeBody.newPassword = "***HIDDEN***";
    console.log(`  Body: ${JSON.stringify(safeBody)}`);
  }

  next();
});

// API Routes - Mount them at /api
app.use("/api/test", testRoutes);
app.use("/api/items", itemsRoutes);
app.use("/api/stock", stockRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/losses", lossesRoutes);
app.use("/api/reports", reportsRoutes);

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    server_time: new Date().toLocaleString(),
    uptime: process.uptime(),
    database: "MongoDB",
  });
});

// Root endpoint
app.get("/api", (req, res) => {
  res.json({
    message: "School Stock Management System API - MongoDB Version",
    version: "3.0.0",
    description: "Comprehensive stock management with MongoDB",
    endpoints: {
      items: "/api/items",
      stock: "/api/stock",
      users: "/api/users",
      losses: "/api/losses",
      reports: "/api/reports",
    },
    health: "/health",
    database: {
      type: "MongoDB",
      models: ["User", "Item", "StockTransaction", "Loss", "Report"],
    },
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error("Error:", err.stack);

  // Handle MongoDB duplicate key error
  if (err.code === 11000) {
    return res.status(400).json({
      error: "Duplicate key error",
      field: Object.keys(err.keyPattern)[0],
    });
  }

  // Handle MongoDB validation error
  if (err.name === "ValidationError") {
    return res.status(400).json({
      error: "Validation error",
      details: Object.values(err.errors).map((e) => e.message),
    });
  }

  // Handle MongoDB cast error (invalid ID)
  if (err.name === "CastError") {
    return res.status(400).json({
      error: "Invalid ID format",
      message: `Invalid ${err.path}: ${err.value}`,
    });
  }

  res.status(500).json({ error: "Something went wrong!" });
});

// 404 handler for API routes
app.use("/api/*", (req, res) => {
  res.status(404).json({ error: "API endpoint not found" });
});

module.exports = app;
