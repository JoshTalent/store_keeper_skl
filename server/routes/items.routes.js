// routes/items.routes.js
const express = require("express");
const router = express.Router();
const itemsController = require("../controllers/items.controller");

// Search and check routes (place before /:id routes)
router.get("/search", itemsController.searchItems);
router.get("/low-stock", itemsController.getLowStockItems);
router.get("/stats", itemsController.getItemStats);
router.get("/check-name/:name", itemsController.checkItemName);
router.get("/category/:category", itemsController.getItemsByCategory);

// Bulk operations
router.post("/bulk", itemsController.bulkUpsertItems);

// CRUD routes
router.get("/", itemsController.getAllItems);
router.get("/:id", itemsController.getItemById);
router.post("/", itemsController.createItem);
router.put("/:id", itemsController.updateItem);
router.delete("/:id", itemsController.deleteItem);

// Quantity update
router.patch("/:id/quantity", itemsController.updateItemQuantity);

module.exports = router;
