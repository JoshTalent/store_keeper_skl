// controllers/items.controller.js - MongoDB Version
const itemsService = require("../services/items.service");
const mongoose = require("mongoose");

/**
 * Get all items with optional filters
 * GET /api/items
 */
const getAllItems = async (req, res) => {
  try {
    const {
      category,
      search,
      status,
      min_qty,
      max_qty,
      limit,
      page,
      sort_by,
      sort_order,
    } = req.query;

    // Parse pagination parameters
    const options = {
      category,
      search,
      status,
      min_qty: min_qty ? parseInt(min_qty) : undefined,
      max_qty: max_qty ? parseInt(max_qty) : undefined,
      limit: limit ? parseInt(limit) : 100,
      page: page ? parseInt(page) : 1,
      sort_by: sort_by || "name",
      sort_order: sort_order || "asc",
    };

    const result = await itemsService.getAllItems(options);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Get all items error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Get item by ID
 * GET /api/items/:id
 */
const getItemById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: "Invalid item ID format",
      });
    }

    const result = await itemsService.getItemById(id);

    if (!result || !result.success) {
      return res.status(404).json({
        success: false,
        error: "Item not found",
      });
    }

    res.json(result);
  } catch (error) {
    console.error("Get item by ID error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Create new item
 * POST /api/items
 */
const createItem = async (req, res) => {
  try {
    const itemData = req.body;

    // Validate required fields
    if (!itemData.name || !itemData.category || !itemData.unit) {
      return res.status(400).json({
        success: false,
        error: "Name, category, and unit are required",
      });
    }

    // Validate category
    if (!["food", "equipment", "tools"].includes(itemData.category)) {
      return res.status(400).json({
        success: false,
        error: "Category must be food, equipment, or tools",
      });
    }

    // Validate quantities
    if (itemData.currentQty !== undefined && itemData.currentQty < 0) {
      return res.status(400).json({
        success: false,
        error: "Current quantity cannot be negative",
      });
    }

    if (itemData.minQty !== undefined && itemData.minQty < 0) {
      return res.status(400).json({
        success: false,
        error: "Minimum quantity cannot be negative",
      });
    }

    // Only set daily_limit for food items
    if (itemData.category !== "food") {
      itemData.dailyLimit = null;
    } else {
      // Validate daily limit for food items
      if (itemData.dailyLimit !== undefined && itemData.dailyLimit < 0) {
        return res.status(400).json({
          success: false,
          error: "Daily limit cannot be negative",
        });
      }
    }

    // Validate name length
    if (itemData.name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: "Item name must be at least 2 characters long",
      });
    }

    const newItem = await itemsService.createItem(itemData);

    res.status(201).json({
      success: true,
      message: "Item created successfully",
      ...newItem,
    });
  } catch (error) {
    console.error("Create item error:", error);

    // Handle duplicate name error
    if (error.message.includes("already exists")) {
      return res.status(409).json({
        success: false,
        error: error.message,
      });
    }

    res.status(400).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Update existing item
 * PUT /api/items/:id
 */
const updateItem = async (req, res) => {
  try {
    const itemId = req.params.id;
    const itemData = req.body;

    // Validate ID
    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      return res.status(400).json({
        success: false,
        error: "Invalid item ID format",
      });
    }

    // Get old item data for validation
    const oldItem = await itemsService.getItemById(itemId);
    if (!oldItem || !oldItem.success) {
      return res.status(404).json({
        success: false,
        error: "Item not found",
      });
    }

    // Validate category if provided
    if (
      itemData.category &&
      !["food", "equipment", "tools"].includes(itemData.category)
    ) {
      return res.status(400).json({
        success: false,
        error: "Category must be food, equipment, or tools",
      });
    }

    // Validate quantities if provided
    if (itemData.currentQty !== undefined && itemData.currentQty < 0) {
      return res.status(400).json({
        success: false,
        error: "Current quantity cannot be negative",
      });
    }

    if (itemData.minQty !== undefined && itemData.minQty < 0) {
      return res.status(400).json({
        success: false,
        error: "Minimum quantity cannot be negative",
      });
    }

    // Handle daily limit based on category
    const category = itemData.category || oldItem.item.category;
    if (category !== "food") {
      itemData.dailyLimit = null;
    } else if (itemData.dailyLimit !== undefined && itemData.dailyLimit < 0) {
      return res.status(400).json({
        success: false,
        error: "Daily limit cannot be negative",
      });
    }

    // Validate name if provided
    if (itemData.name && itemData.name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: "Item name must be at least 2 characters long",
      });
    }

    const updatedItem = await itemsService.updateItem(itemId, itemData);

    res.json({
      success: true,
      message: "Item updated successfully",
      ...updatedItem,
    });
  } catch (error) {
    console.error("Update item error:", error);

    // Handle duplicate name error
    if (error.message.includes("already exists")) {
      return res.status(409).json({
        success: false,
        error: error.message,
      });
    }

    res.status(400).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Delete item
 * DELETE /api/items/:id
 */
const deleteItem = async (req, res) => {
  try {
    const itemId = req.params.id;
    const adminId = req.headers["user-id"] || req.body.adminId;

    // Validate ID
    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      return res.status(400).json({
        success: false,
        error: "Invalid item ID format",
      });
    }

    // Check if admin ID is provided
    if (!adminId) {
      return res.status(401).json({
        success: false,
        error: "Admin authentication required",
      });
    }

    // Validate admin ID
    if (!mongoose.Types.ObjectId.isValid(adminId)) {
      return res.status(400).json({
        success: false,
        error: "Invalid admin ID format",
      });
    }

    // Delete the item
    const result = await itemsService.deleteItem(itemId, adminId);

    res.json({
      success: true,
      message: result.message || "Item deleted successfully",
      data: result,
    });
  } catch (error) {
    console.error("Delete item error:", error);

    // Handle specific error messages
    if (
      error.message.includes("Cannot delete item with existing transactions")
    ) {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("Admin access required")) {
      return res.status(403).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("not found")) {
      return res.status(404).json({
        success: false,
        error: error.message,
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to delete item",
    });
  }
};

/**
 * Get item statistics
 * GET /api/items/stats
 */
const getItemStats = async (req, res) => {
  try {
    const stats = await itemsService.getItemStats();

    res.json({
      success: true,
      ...stats,
    });
  } catch (error) {
    console.error("Get item stats error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Get low stock items
 * GET /api/items/low-stock
 */
const getLowStockItems = async (req, res) => {
  try {
    const { limit } = req.query;

    const result = await itemsService.getLowStockItems(
      limit ? parseInt(limit) : 20,
    );

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Get low stock items error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Get items by category
 * GET /api/items/category/:category
 */
const getItemsByCategory = async (req, res) => {
  try {
    const { category } = req.params;

    if (!["food", "equipment", "tools"].includes(category)) {
      return res.status(400).json({
        success: false,
        error: "Invalid category. Must be food, equipment, or tools",
      });
    }

    const result = await itemsService.getItemsByCategory(category);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Get items by category error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Update item quantity directly
 * PATCH /api/items/:id/quantity
 */
const updateItemQuantity = async (req, res) => {
  try {
    const { id } = req.params;
    const { quantity, type } = req.body;

    // Validate ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: "Invalid item ID format",
      });
    }

    // Validate input
    if (!quantity || quantity <= 0) {
      return res.status(400).json({
        success: false,
        error: "Valid quantity greater than 0 is required",
      });
    }

    if (!type || !["IN", "OUT"].includes(type.toUpperCase())) {
      return res.status(400).json({
        success: false,
        error: "Valid type (IN or OUT) is required",
      });
    }

    const result = await itemsService.updateItemQuantity(
      id,
      quantity,
      type.toUpperCase(),
    );

    res.json({
      success: true,
      message: `Stock ${type.toUpperCase() === "IN" ? "added" : "removed"} successfully`,
      ...result,
    });
  } catch (error) {
    console.error("Update item quantity error:", error);

    if (error.message.includes("Insufficient quantity")) {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("not found")) {
      return res.status(404).json({
        success: false,
        error: error.message,
      });
    }

    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Bulk create/update items
 * POST /api/items/bulk
 */
const bulkUpsertItems = async (req, res) => {
  try {
    const { items } = req.body;
    const adminId = req.headers["user-id"] || req.body.adminId;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Valid items array is required",
      });
    }

    if (!adminId) {
      return res.status(401).json({
        success: false,
        error: "Admin authentication required",
      });
    }

    // Validate admin ID
    if (!mongoose.Types.ObjectId.isValid(adminId)) {
      return res.status(400).json({
        success: false,
        error: "Invalid admin ID format",
      });
    }

    // Validate each item
    for (const item of items) {
      if (!item.name || !item.category || !item.unit) {
        return res.status(400).json({
          success: false,
          error: "Each item must have name, category, and unit",
        });
      }

      if (!["food", "equipment", "tools"].includes(item.category)) {
        return res.status(400).json({
          success: false,
          error: `Invalid category for item ${item.name}. Must be food, equipment, or tools`,
        });
      }

      if (item.currentQty !== undefined && item.currentQty < 0) {
        return res.status(400).json({
          success: false,
          error: `Current quantity cannot be negative for item ${item.name}`,
        });
      }
    }

    const result = await itemsService.bulkUpsertItems(items);

    res.status(201).json({
      success: true,
      message: `Bulk operation completed: ${result.created} created, ${result.updated} updated, ${result.failed} failed`,
      ...result,
    });
  } catch (error) {
    console.error("Bulk upsert items error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Search items
 * GET /api/items/search
 */
const searchItems = async (req, res) => {
  try {
    const { q, limit } = req.query;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: "Search query must be at least 2 characters long",
      });
    }

    const options = {
      search: q,
      limit: limit ? parseInt(limit) : 20,
    };

    const result = await itemsService.getAllItems(options);

    res.json({
      success: true,
      count: result.data?.length || 0,
      items: result.data || [],
    });
  } catch (error) {
    console.error("Search items error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

/**
 * Check if item name exists
 * GET /api/items/check-name/:name
 */
const checkItemName = async (req, res) => {
  try {
    const { name } = req.params;
    const { excludeId } = req.query;

    if (!name) {
      return res.status(400).json({
        success: false,
        error: "Item name is required",
      });
    }

    const { Item } = require("../models");
    const query = { name: { $regex: new RegExp(`^${name}$`, "i") } };

    if (excludeId && mongoose.Types.ObjectId.isValid(excludeId)) {
      query._id = { $ne: excludeId };
    }

    const existingItem = await Item.findOne(query);

    res.json({
      success: true,
      name: name,
      exists: !!existingItem,
      available: !existingItem,
    });
  } catch (error) {
    console.error("Check item name error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

module.exports = {
  getAllItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
  getItemStats,
  getLowStockItems,
  getItemsByCategory,
  updateItemQuantity,
  bulkUpsertItems,
  searchItems,
  checkItemName,
};
