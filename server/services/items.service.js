// services/items.service.js - MongoDB Version (Fixed ObjectId Issue)
const { Item, StockTransaction, Loss } = require("../models");
const mongoose = require("mongoose");

// Helper function to safely convert to ObjectId
const toObjectId = (id) => {
  if (!id) return null;
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (mongoose.Types.ObjectId.isValid(id)) {
    return new mongoose.Types.ObjectId(id);
  }
  return id;
};

/**
 * Get all items with optional filters
 * @param {Object} filters - Filter options
 * @param {string} filters.category - Filter by category
 * @param {string} filters.search - Search in item name
 * @param {string} filters.status - Filter by stock status (LOW, WARNING, OK, HIGH)
 * @param {number} filters.min_qty - Minimum quantity filter
 * @param {number} filters.max_qty - Maximum quantity filter
 * @param {number} filters.limit - Results limit
 * @param {number} filters.page - Pagination page
 * @returns {Promise<Object>} Items with pagination
 */
const getAllItems = async ({
  category,
  search,
  status,
  min_qty,
  max_qty,
  limit = 100,
  page = 1,
  sort_by = "name",
  sort_order = "asc",
  include_daily_limit_status = false,
} = {}) => {
  try {
    const query = {};
    const skip = (page - 1) * limit;

    // Build filter query
    if (category && category !== "all") {
      if (!["food", "equipment", "tools"].includes(category)) {
        throw new Error("Invalid category. Must be food, equipment, or tools");
      }
      query.category = category;
    }

    if (search) {
      query.name = { $regex: search, $options: "i" };
    }

    if (min_qty !== undefined || max_qty !== undefined) {
      query.current_qty = {};
      if (min_qty !== undefined) {
        query.current_qty.$gte = parseInt(min_qty);
      }
      if (max_qty !== undefined) {
        query.current_qty.$lte = parseInt(max_qty);
      }
    }

    // Build sort options
    const sortOptions = {};
    sortOptions[sort_by] = sort_order === "desc" ? -1 : 1;

    // Get total count for pagination
    const total = await Item.countDocuments(query);

    // Get items
    const items = await Item.find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .lean();

    // Get today's date for daily limit calculations
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    // Add computed fields and status
    const itemsWithStatus = await Promise.all(
      items.map(async (item) => {
        const baseItem = {
          id: item._id,
          name: item.name,
          category: item.category,
          currentQty: item.current_qty,
          unit: item.unit,
          minQty: item.min_qty,
          dailyLimit: item.daily_limit,
          lastUpdated: item.last_updated,
          createdAt: item.created_at,
          description: item.description,
          location: item.location,
          supplier: item.supplier,
          stock_status: getStockStatus(item.current_qty, item.min_qty),
          is_low_stock: item.current_qty <= item.min_qty,
          is_critical: item.current_qty <= item.min_qty * 0.5,
          safety_stock: item.current_qty - item.min_qty,
        };

        // Add daily limit status if requested
        if (include_daily_limit_status && item.daily_limit) {
          const todayUsage = await getTodayUsage(item._id);
          baseItem.daily_limit_status = {
            daily_limit: item.daily_limit,
            used_today: todayUsage,
            remaining: Math.max(0, item.daily_limit - todayUsage),
            percentage_used: (todayUsage / item.daily_limit) * 100,
            is_exceeded: todayUsage > item.daily_limit,
            is_near_limit: todayUsage >= item.daily_limit * 0.8,
          };
        }

        return baseItem;
      }),
    );

    // Apply status filter if specified (client-side filtering since it's computed)
    let filteredItems = itemsWithStatus;
    if (status) {
      filteredItems = itemsWithStatus.filter(
        (item) => item.stock_status === status,
      );
    }

    return {
      success: true,
      data: filteredItems,
      pagination: {
        total: status ? filteredItems.length : total,
        page,
        limit,
        pages: Math.ceil((status ? filteredItems.length : total) / limit),
      },
    };
  } catch (error) {
    console.error("Error in getAllItems:", error.message);
    throw error;
  }
};

/**
 * Get item by ID
 * @param {string} id - Item ID
 * @param {boolean} includeDailyLimitStatus - Include daily limit usage info
 * @returns {Promise<Object>} Item details
 */
const getItemById = async (id, includeDailyLimitStatus = true) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid item ID format");
    }

    const item = await Item.findById(id).lean();

    if (!item) {
      throw new Error("Item not found");
    }

    const baseItem = {
      id: item._id,
      name: item.name,
      category: item.category,
      currentQty: item.current_qty,
      unit: item.unit,
      minQty: item.min_qty,
      dailyLimit: item.daily_limit,
      lastUpdated: item.last_updated,
      createdAt: item.created_at,
      description: item.description,
      location: item.location,
      supplier: item.supplier,
      stock_status: getStockStatus(item.current_qty, item.min_qty),
      is_low_stock: item.current_qty <= item.min_qty,
      safety_stock: item.current_qty - item.min_qty,
    };

    // Add daily limit status if item has a daily limit
    if (includeDailyLimitStatus && item.daily_limit) {
      const todayUsage = await getTodayUsage(item._id);
      baseItem.daily_limit_status = {
        daily_limit: item.daily_limit,
        used_today: todayUsage,
        remaining: Math.max(0, item.daily_limit - todayUsage),
        percentage_used: (todayUsage / item.daily_limit) * 100,
        is_exceeded: todayUsage > item.daily_limit,
        is_near_limit: todayUsage >= item.daily_limit * 0.8,
        can_take_more: todayUsage < item.daily_limit,
      };

      // Add recent limit-exceeded transactions
      const recentLimitExceeded = await StockTransaction.find({
        item_id: item._id,
        transaction_type: "OUT",
        notes: { $regex: /\[DAILY LIMIT EXCEEDED:/ },
        transaction_date: {
          $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        }, // Last 7 days
      })
        .sort({ transaction_date: -1 })
        .limit(5)
        .lean();

      baseItem.daily_limit_status.recent_limit_exceeded =
        recentLimitExceeded.map((t) => ({
          transaction_id: t._id,
          date: t.transaction_date,
          quantity: t.quantity,
          reason: t.reason,
        }));
    }

    return {
      success: true,
      item: baseItem,
    };
  } catch (error) {
    console.error("Error in getItemById:", error.message);
    throw error;
  }
};

/**
 * Create a new item
 * @param {Object} itemData - Item data
 * @returns {Promise<Object>} Created item
 */
const createItem = async (itemData) => {
  try {
    const {
      name,
      category,
      currentQty,
      unit,
      minQty,
      dailyLimit,
      description,
      location,
      supplier,
    } = itemData;

    // Validate required fields
    if (!name || !category || !unit) {
      throw new Error("Name, category, and unit are required");
    }

    // Check if item with same name already exists
    const existingItem = await Item.findOne({
      name: { $regex: new RegExp(`^${name}$`, "i") },
    });

    if (existingItem) {
      throw new Error("An item with this name already exists");
    }

    // Validate category
    if (!["food", "equipment", "tools"].includes(category)) {
      throw new Error("Invalid category. Must be food, equipment, or tools");
    }

    // Validate daily limit if provided
    if (dailyLimit !== undefined && dailyLimit !== null) {
      const limit = parseInt(dailyLimit);
      if (isNaN(limit) || limit < 0) {
        throw new Error("Daily limit must be a positive number or null");
      }
    }

    // Create item
    const item = new Item({
      name: name.trim(),
      category,
      current_qty: parseInt(currentQty) || 0,
      unit: unit.trim(),
      min_qty: parseInt(minQty) || 0,
      daily_limit: dailyLimit ? parseInt(dailyLimit) : null,
      description: description || null,
      location: location || null,
      supplier: supplier || null,
    });

    await item.save();

    return {
      success: true,
      message: "Item created successfully",
      item: {
        id: item._id,
        name: item.name,
        category: item.category,
        currentQty: item.current_qty,
        unit: item.unit,
        minQty: item.min_qty,
        dailyLimit: item.daily_limit,
        lastUpdated: item.last_updated,
        createdAt: item.created_at,
        description: item.description,
        location: item.location,
        supplier: item.supplier,
      },
    };
  } catch (error) {
    console.error("Error in createItem:", error.message);
    throw error;
  }
};

/**
 * Update an existing item
 * @param {string} id - Item ID
 * @param {Object} itemData - Updated item data
 * @returns {Promise<Object>} Updated item
 */
const updateItem = async (id, itemData) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid item ID format");
    }

    const {
      name,
      category,
      currentQty,
      unit,
      minQty,
      dailyLimit,
      description,
      location,
      supplier,
    } = itemData;

    // Check if item exists
    const existingItem = await Item.findById(id);
    if (!existingItem) {
      throw new Error("Item not found");
    }

    // Check if new name conflicts with another item
    if (name && name !== existingItem.name) {
      const nameConflict = await Item.findOne({
        name: { $regex: new RegExp(`^${name}$`, "i") },
        _id: { $ne: id },
      });

      if (nameConflict) {
        throw new Error("An item with this name already exists");
      }
    }

    // Validate category if provided
    if (category && !["food", "equipment", "tools"].includes(category)) {
      throw new Error("Invalid category. Must be food, equipment, or tools");
    }

    // Validate daily limit if provided
    if (dailyLimit !== undefined && dailyLimit !== null) {
      const limit = parseInt(dailyLimit);
      if (isNaN(limit) || limit < 0) {
        throw new Error("Daily limit must be a positive number or null");
      }
    }

    // Build update object
    const updateFields = {};
    if (name !== undefined) updateFields.name = name.trim();
    if (category !== undefined) updateFields.category = category;
    if (currentQty !== undefined)
      updateFields.current_qty = parseInt(currentQty);
    if (unit !== undefined) updateFields.unit = unit.trim();
    if (minQty !== undefined) updateFields.min_qty = parseInt(minQty);
    if (dailyLimit !== undefined) {
      updateFields.daily_limit = dailyLimit ? parseInt(dailyLimit) : null;
    }
    if (description !== undefined)
      updateFields.description = description || null;
    if (location !== undefined) updateFields.location = location || null;
    if (supplier !== undefined) updateFields.supplier = supplier || null;

    updateFields.last_updated = new Date();

    // Update the item
    const updatedItem = await Item.findByIdAndUpdate(id, updateFields, {
      new: true,
      runValidators: true,
    }).lean();

    return {
      success: true,
      message: "Item updated successfully",
      item: {
        id: updatedItem._id,
        name: updatedItem.name,
        category: updatedItem.category,
        currentQty: updatedItem.current_qty,
        unit: updatedItem.unit,
        minQty: updatedItem.min_qty,
        dailyLimit: updatedItem.daily_limit,
        lastUpdated: updatedItem.last_updated,
        createdAt: updatedItem.created_at,
        description: updatedItem.description,
        location: updatedItem.location,
        supplier: updatedItem.supplier,
      },
    };
  } catch (error) {
    console.error("Error in updateItem:", error.message);
    throw error;
  }
};

/**
 * Delete an item
 * @param {string} id - Item ID
 * @param {string} adminId - Admin user ID (for authorization)
 * @returns {Promise<Object>} Deletion result
 */
const deleteItem = async (id, adminId) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid item ID format");
    }

    if (!mongoose.Types.ObjectId.isValid(adminId)) {
      throw new Error("Invalid admin ID format");
    }

    // Check if item exists
    const item = await Item.findById(id).session(session);
    if (!item) {
      throw new Error("Item not found");
    }

    // Check if admin exists and is admin
    const { User } = require("../models");
    const admin = await User.findById(adminId).session(session);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin access required to delete items");
    }

    // Check if item has any transactions
    const transactionCount = await StockTransaction.countDocuments({
      item_id: id,
    }).session(session);

    const lossCount = await Loss.countDocuments({
      item_id: id,
    }).session(session);

    if (transactionCount > 0 || lossCount > 0) {
      throw new Error(
        `Cannot delete item with existing transactions. ` +
          `This item has ${transactionCount} transactions and ${lossCount} loss records.`,
      );
    }

    // Delete the item
    await Item.deleteOne({ _id: id }).session(session);

    await session.commitTransaction();

    return {
      success: true,
      message: "Item deleted successfully",
      deleted_item: {
        id: item._id,
        name: item.name,
        category: item.category,
      },
    };
  } catch (error) {
    await session.abortTransaction();
    console.error("Error in deleteItem:", error.message);
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Get item statistics
 * @param {boolean} includeDailyLimitStats - Include daily limit statistics
 * @returns {Promise<Object>} Item statistics
 */
const getItemStats = async (includeDailyLimitStats = true) => {
  try {
    const stats = await Item.aggregate([
      {
        $facet: {
          byCategory: [
            {
              $group: {
                _id: "$category",
                count: { $sum: 1 },
                total_quantity: { $sum: "$current_qty" },
                avg_quantity: { $avg: "$current_qty" },
                min_quantity: { $min: "$current_qty" },
                max_quantity: { $max: "$current_qty" },
              },
            },
          ],
          limitedItems: [
            {
              $match: {
                daily_limit: { $ne: null },
              },
            },
            {
              $count: "count",
            },
          ],
          stockStatus: [
            {
              $project: {
                status: {
                  $cond: [
                    { $lte: ["$current_qty", "$min_qty"] },
                    "LOW",
                    {
                      $cond: [
                        {
                          $lte: [
                            "$current_qty",
                            { $multiply: ["$min_qty", 1.5] },
                          ],
                        },
                        "WARNING",
                        {
                          $cond: [
                            {
                              $gte: [
                                "$current_qty",
                                { $multiply: ["$min_qty", 3] },
                              ],
                            },
                            "HIGH",
                            "OK",
                          ],
                        },
                      ],
                    },
                  ],
                },
              },
            },
            {
              $group: {
                _id: "$status",
                count: { $sum: 1 },
              },
            },
          ],
          overall: [
            {
              $group: {
                _id: null,
                total_items: { $sum: 1 },
                total_quantity: { $sum: "$current_qty" },
                avg_quantity: { $avg: "$current_qty" },
                items_with_limits: {
                  $sum: { $cond: [{ $ne: ["$daily_limit", null] }, 1, 0] },
                },
              },
            },
          ],
        },
      },
    ]);

    const result = stats[0];

    const formattedStats = {
      foodCount: 0,
      equipmentCount: 0,
      toolsCount: 0,
      limitedItemsCount: result.limitedItems[0]?.count || 0,
      total_items: result.overall[0]?.total_items || 0,
      total_quantity: result.overall[0]?.total_quantity || 0,
      avg_quantity:
        Math.round((result.overall[0]?.avg_quantity || 0) * 100) / 100,
      byCategory: {},
      stockStatus: {},
    };

    result.byCategory.forEach((cat) => {
      formattedStats[`${cat._id}Count`] = cat.count;
      formattedStats.byCategory[cat._id] = {
        count: cat.count,
        total_quantity: cat.total_quantity,
        avg_quantity: Math.round(cat.avg_quantity * 100) / 100,
        min_quantity: cat.min_quantity,
        max_quantity: cat.max_quantity,
      };
    });

    result.stockStatus.forEach((status) => {
      formattedStats.stockStatus[status._id] = status.count;
    });

    if (includeDailyLimitStats) {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const dailyLimitStats = await StockTransaction.aggregate([
        {
          $match: {
            transaction_date: { $gte: startOfDay },
            transaction_type: "OUT",
            notes: { $regex: /\[DAILY LIMIT EXCEEDED:/ },
          },
        },
        {
          $group: {
            _id: null,
            limit_exceeded_today: { $sum: 1 },
            items_affected: { $addToSet: "$item_id" },
          },
        },
        {
          $project: {
            limit_exceeded_today: 1,
            unique_items_affected: { $size: "$items_affected" },
          },
        },
      ]);

      formattedStats.daily_limits = {
        exceeded_today: dailyLimitStats[0]?.limit_exceeded_today || 0,
        unique_items_affected_today:
          dailyLimitStats[0]?.unique_items_affected || 0,
      };
    }

    return {
      success: true,
      stats: formattedStats,
    };
  } catch (error) {
    console.error("Error in getItemStats:", error.message);
    throw error;
  }
};

/**
 * Get low stock items
 * @param {number} limit - Results limit
 * @returns {Promise<Array>} Low stock items
 */
const getLowStockItems = async (limit = 20) => {
  try {
    const items = await Item.find({
      $expr: { $lte: ["$current_qty", "$min_qty"] },
    })
      .sort({ category: 1, name: 1 })
      .limit(limit)
      .lean();

    return {
      success: true,
      count: items.length,
      items: items.map((item) => ({
        id: item._id,
        name: item.name,
        category: item.category,
        currentQty: item.current_qty,
        unit: item.unit,
        minQty: item.min_qty,
        shortage: item.min_qty - item.current_qty,
        lastUpdated: item.last_updated,
        dailyLimit: item.daily_limit,
      })),
    };
  } catch (error) {
    console.error("Error in getLowStockItems:", error.message);
    throw error;
  }
};

/**
 * Get items by category
 * @param {string} category - Category name
 * @returns {Promise<Array>} Items in category
 */
const getItemsByCategory = async (category) => {
  try {
    if (!["food", "equipment", "tools"].includes(category)) {
      throw new Error("Invalid category");
    }

    const items = await Item.find({ category }).sort({ name: 1 }).lean();

    return {
      success: true,
      category,
      count: items.length,
      items: items.map((item) => ({
        id: item._id,
        name: item.name,
        currentQty: item.current_qty,
        unit: item.unit,
        minQty: item.min_qty,
        dailyLimit: item.daily_limit,
        stock_status: getStockStatus(item.current_qty, item.min_qty),
      })),
    };
  } catch (error) {
    console.error("Error in getItemsByCategory:", error.message);
    throw error;
  }
};

/**
 * Update item quantity
 * @param {string} id - Item ID
 * @param {number} quantity - New quantity
 * @param {string} type - Transaction type ('IN' or 'OUT')
 * @returns {Promise<Object>} Updated item
 */
const updateItemQuantity = async (id, quantity, type) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid item ID format");
    }

    const item = await Item.findById(id);
    if (!item) {
      throw new Error("Item not found");
    }

    await item.updateQuantity(quantity, type);

    return {
      success: true,
      message: `Stock ${type === "IN" ? "added" : "removed"} successfully`,
      item: {
        id: item._id,
        name: item.name,
        currentQty: item.current_qty,
        unit: item.unit,
      },
    };
  } catch (error) {
    console.error("Error in updateItemQuantity:", error.message);
    throw error;
  }
};

/**
 * Get items that have exceeded their daily limit today
 * @returns {Promise<Object>} Items with exceeded daily limits
 */
const getItemsWithExceededDailyLimit = async () => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const itemsWithLimits = await Item.find({
      daily_limit: { $ne: null },
    }).lean();

    const exceededItems = [];

    for (const item of itemsWithLimits) {
      const todayUsage = await getTodayUsage(item._id);

      if (todayUsage > item.daily_limit) {
        exceededItems.push({
          id: item._id,
          name: item.name,
          category: item.category,
          unit: item.unit,
          daily_limit: item.daily_limit,
          used_today: todayUsage,
          exceeded_by: todayUsage - item.daily_limit,
          percentage_exceeded:
            ((todayUsage - item.daily_limit) / item.daily_limit) * 100,
        });
      }
    }

    return {
      success: true,
      count: exceededItems.length,
      items: exceededItems.sort((a, b) => b.exceeded_by - a.exceeded_by),
    };
  } catch (error) {
    console.error("Error in getItemsWithExceededDailyLimit:", error.message);
    throw error;
  }
};

/**
 * Get items nearing their daily limit
 * @param {number} threshold - Threshold percentage (default 80%)
 * @returns {Promise<Object>} Items near daily limit
 */
const getItemsNearDailyLimit = async (threshold = 80) => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const itemsWithLimits = await Item.find({
      daily_limit: { $ne: null },
    }).lean();

    const nearLimitItems = [];

    for (const item of itemsWithLimits) {
      const todayUsage = await getTodayUsage(item._id);
      const percentageUsed = (todayUsage / item.daily_limit) * 100;

      if (percentageUsed >= threshold && todayUsage < item.daily_limit) {
        nearLimitItems.push({
          id: item._id,
          name: item.name,
          category: item.category,
          unit: item.unit,
          daily_limit: item.daily_limit,
          used_today: todayUsage,
          remaining: item.daily_limit - todayUsage,
          percentage_used: percentageUsed,
        });
      }
    }

    return {
      success: true,
      threshold_percentage: threshold,
      count: nearLimitItems.length,
      items: nearLimitItems.sort(
        (a, b) => b.percentage_used - a.percentage_used,
      ),
    };
  } catch (error) {
    console.error("Error in getItemsNearDailyLimit:", error.message);
    throw error;
  }
};

/**
 * Bulk create/update items
 * @param {Array} itemsData - Array of item data
 * @returns {Promise<Object>} Bulk operation results
 */
const bulkUpsertItems = async (itemsData) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const results = {
      created: 0,
      updated: 0,
      failed: 0,
      errors: [],
    };

    for (const itemData of itemsData) {
      try {
        const { name, category, currentQty, unit, minQty, dailyLimit } =
          itemData;

        if (dailyLimit !== undefined && dailyLimit !== null) {
          const limit = parseInt(dailyLimit);
          if (isNaN(limit) || limit < 0) {
            throw new Error("Daily limit must be a positive number or null");
          }
        }

        const existingItem = await Item.findOne({
          name: { $regex: new RegExp(`^${name}$`, "i") },
        }).session(session);

        if (existingItem) {
          existingItem.category = category || existingItem.category;
          existingItem.current_qty =
            currentQty !== undefined ? currentQty : existingItem.current_qty;
          existingItem.unit = unit || existingItem.unit;
          existingItem.min_qty =
            minQty !== undefined ? minQty : existingItem.min_qty;
          existingItem.daily_limit =
            dailyLimit !== undefined ? dailyLimit : existingItem.daily_limit;

          await existingItem.save({ session });
          results.updated++;
        } else {
          const newItem = new Item({
            name: name.trim(),
            category,
            current_qty: currentQty || 0,
            unit: unit.trim(),
            min_qty: minQty || 0,
            daily_limit: dailyLimit || null,
          });

          await newItem.save({ session });
          results.created++;
        }
      } catch (error) {
        results.failed++;
        results.errors.push({
          item: itemData.name,
          error: error.message,
        });
      }
    }

    await session.commitTransaction();

    return {
      success: true,
      ...results,
    };
  } catch (error) {
    await session.abortTransaction();
    console.error("Error in bulkUpsertItems:", error.message);
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Helper function to get today's usage for an item
 * @param {string|ObjectId} itemId - Item ID
 * @returns {Promise<number>} Today's total quantity used
 */
const getTodayUsage = async (itemId) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  // FIXED: Use 'new' with mongoose.Types.ObjectId
  let objectId;
  if (itemId instanceof mongoose.Types.ObjectId) {
    objectId = itemId;
  } else if (mongoose.Types.ObjectId.isValid(itemId)) {
    objectId = new mongoose.Types.ObjectId(itemId);
  } else {
    objectId = itemId;
  }

  const todayTransactions = await StockTransaction.aggregate([
    {
      $match: {
        item_id: objectId,
        transaction_type: "OUT",
        transaction_date: { $gte: startOfDay },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: "$quantity" },
      },
    },
  ]);

  return todayTransactions.length > 0 ? todayTransactions[0].total : 0;
};

/**
 * Helper function to determine stock status
 * @param {number} currentQty - Current quantity
 * @param {number} minQty - Minimum quantity
 * @returns {string} Stock status
 */
const getStockStatus = (currentQty, minQty) => {
  if (currentQty <= minQty) {
    return "LOW";
  } else if (currentQty <= minQty * 1.5) {
    return "WARNING";
  } else if (currentQty >= minQty * 3) {
    return "HIGH";
  } else {
    return "OK";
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
  getItemsWithExceededDailyLimit,
  getItemsNearDailyLimit,
  getTodayUsage,
};
