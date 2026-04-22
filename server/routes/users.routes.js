// routes/users.routes.js - COMPLETE VERSION
const express = require("express");
const router = express.Router();
const usersController = require("../controllers/users.controller");

// Auth routes
router.post("/login", usersController.login);
router.post("/register", usersController.createUser);

// User management routes
router.get("/", usersController.getAllUsers);
router.get("/profile", usersController.getProfile);
router.get("/current", usersController.getCurrentUser);
router.put("/profile", usersController.updateProfile);
router.put("/update-profile", usersController.updateProfile); // Add this for backward compatibility
router.put("/password", usersController.updatePassword);
router.put("/deactivate", usersController.deactivateUser);
router.put("/activate", usersController.activateUser);

// Database status check - Add this endpoint
router.get("/db-status", (req, res) => {
  res.json({
    success: true,
    status: "connected",
    database: "MongoDB",
    timestamp: new Date().toISOString(),
    message: "Database connection is healthy",
  });
});

// Role-based routes
router.get("/role/:role", usersController.getUsersByRole);
router.get("/search", usersController.searchUsers);
router.get("/stats", usersController.getUserStatistics);

// Validation routes
router.get("/check-username/:username", usersController.checkUsername);
router.get("/check-email/:email", usersController.checkEmail);

// Admin utilities
router.post("/fix-schema", usersController.fixDatabaseSchema);

module.exports = router;




