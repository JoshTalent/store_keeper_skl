// controllers/stock.controller.js - MongoDB Version (No Authentication)
const stockService = require("../services/stock.service");
const itemsService = require("../services/items.service");

/**
 * Handle stock IN transaction
 * POST /api/stock/in
 */
const stockIn = async (req, res) => {
  try {
    const { item_id, quantity, notes, reason, user_id } = req.body;

    // Validate required fields
    if (!item_id || !quantity) {
      return res.status(400).json({
        success: false,
        error: "Item ID and quantity are required",
      });
    }

    // Validate quantity
    if (quantity <= 0) {
      return res.status(400).json({
        success: false,
        error: "Quantity must be greater than 0",
      });
    }

    if (!Number.isInteger(quantity)) {
      return res.status(400).json({
        success: false,
        error: "Quantity must be an integer",
      });
    }

    // Get item info to verify existence
    const item = await itemsService.getItemById(item_id);
    if (!item || !item.success) {
      return res.status(404).json({
        success: false,
        error: "Item not found",
      });
    }

    // Process stock in
    const transaction = await stockService.stockIn(
      item_id,
      quantity,
      user_id, // This will be the system user ID from middleware
      notes || null,
      reason || "Stock addition",
    );

    res.status(201).json({
      success: true,
      message: "Stock added successfully",
      data: transaction,
    });
  } catch (error) {
    console.error("Stock in error:", error.message);

    // Handle specific error messages
    if (
      error.message.includes("Invalid item ID format") ||
      error.message.includes("Invalid user ID format")
    ) {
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
      error: error.message || "Failed to process stock in transaction",
    });
  }
};

/**
 * Handle stock OUT transaction
 * POST /api/stock/out
 * Now allows stock out even when daily limit is exceeded, but requires a reason
 */
const stockOut = async (req, res) => {
  try {
    const { item_id, quantity, reason, notes, user_id, confirm_limit_exceeded } = req.body;

    console.log("Stock out request:", { item_id, quantity, reason, user_id });

    // Validate required fields
    if (!item_id || !quantity || !reason) {
      return res.status(400).json({
        success: false,
        error: "Item ID, quantity, and reason are required",
      });
    }

    // Validate quantity
    if (quantity <= 0) {
      return res.status(400).json({
        success: false,
        error: "Quantity must be greater than 0",
      });
    }

    if (!Number.isInteger(quantity)) {
      return res.status(400).json({
        success: false,
        error: "Quantity must be an integer",
      });
    }

    // Validate reason length
    if (reason.trim().length < 3) {
      return res.status(400).json({
        success: false,
        error: "Reason must be at least 3 characters long",
      });
    }

    // Get item info to verify existence and check stock
    const item = await itemsService.getItemById(item_id);
    if (!item || !item.success) {
      return res.status(404).json({
        success: false,
        error: "Item not found",
      });
    }

    // Check if enough stock is available
    if (item.item.currentQty < quantity) {
      return res.status(400).json({
        success: false,
        error: `Insufficient stock. Available: ${item.item.currentQty} ${item.item.unit || ""}`,
        available: item.item.currentQty,
      });
    }

    // Check if this would exceed daily limit and warn the user
    if (item.item.dailyLimit) {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      
      // Get today's transactions for this item
      const todayTransactions = await stockService.getStockTransactions({
        item_id,
        type: 'OUT',
        start_date: startOfDay.toISOString(),
        limit: 1000
      });
      
      const totalToday = todayTransactions.data.reduce((sum, t) => sum + t.quantity, 0);
      const newTotal = totalToday + quantity;
      
      if (newTotal > item.item.dailyLimit) {
        // If this is a limit-exceeding transaction and user hasn't confirmed, return a warning
        if (!confirm_limit_exceeded) {
          return res.status(409).json({
            success: false,
            warning: "DAILY_LIMIT_EXCEEDED",
            message: `This transaction will exceed the daily limit of ${item.item.dailyLimit} ${item.item.unit || 'units'}`,
            details: {
              daily_limit: item.item.dailyLimit,
              already_used: totalToday,
              requested: quantity,
              new_total: newTotal,
              exceeded_by: newTotal - item.item.dailyLimit,
              unit: item.item.unit,
            },
            action_required: "Set confirm_limit_exceeded to true to proceed with this transaction"
          });
        }
      }
    }

    // Process stock out
    const transaction = await stockService.stockOut(
      item_id,
      quantity,
      reason,
      user_id, // This will be the system user ID from middleware
      notes || null,
    );

    // Prepare response message
    let message = "Stock removed successfully";
    let responseData = { data: transaction };

    // Add warning message if daily limit was exceeded
    if (transaction.warning === "DAILY_LIMIT_EXCEEDED") {
      message = "Stock removed successfully (Daily limit exceeded - recorded with warning)";
      responseData.warning = "DAILY_LIMIT_EXCEEDED";
      responseData.daily_limit_info = transaction.daily_limit_info;
    }

    res.status(201).json({
      success: true,
      message,
      ...responseData,
    });
  } catch (error) {
    console.error("Stock out error:", error.message);

    // Handle specific error messages
    if (
      error.message.includes("Invalid item ID format") ||
      error.message.includes("Invalid user ID format")
    ) {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("Insufficient stock")) {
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
      error: error.message || "Failed to process stock out transaction",
    });
  }
};

/**
 * Check if a stock out would exceed daily limit
 * GET /api/stock/check-limit/:itemId
 * Useful for frontend to check before attempting stock out
 */
const checkDailyLimit = async (req, res) => {
  try {
    const { itemId } = req.params;
    const { quantity } = req.query;

    if (!itemId) {
      return res.status(400).json({
        success: false,
        error: "Item ID is required",
      });
    }

    if (!quantity || isNaN(quantity) || parseInt(quantity) <= 0) {
      return res.status(400).json({
        success: false,
        error: "Valid quantity is required",
      });
    }

    // Get item info
    const item = await itemsService.getItemById(itemId);
    if (!item || !item.success) {
      return res.status(404).json({
        success: false,
        error: "Item not found",
      });
    }

    const requestedQty = parseInt(quantity);
    
    // If no daily limit, return success
    if (!item.item.dailyLimit) {
      return res.json({
        success: true,
        within_limit: true,
        message: "No daily limit set for this item",
        daily_limit: null,
      });
    }

    // Get today's transactions
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    
    const todayTransactions = await stockService.getStockTransactions({
      item_id: itemId,
      type: 'OUT',
      start_date: startOfDay.toISOString(),
      limit: 1000
    });
    
    const totalToday = todayTransactions.data.reduce((sum, t) => sum + t.quantity, 0);
    const newTotal = totalToday + requestedQty;
    const withinLimit = newTotal <= item.item.dailyLimit;

    res.json({
      success: true,
      within_limit: withinLimit,
      daily_limit: item.item.dailyLimit,
      unit: item.item.unit,
      current_usage: {
        used_today: totalToday,
        requested: requestedQty,
        total_after_transaction: newTotal,
        remaining: Math.max(0, item.item.dailyLimit - totalToday),
      },
      message: withinLimit 
        ? "Transaction is within daily limit" 
        : `Transaction will exceed daily limit by ${newTotal - item.item.dailyLimit} ${item.item.unit}`,
    });
  } catch (error) {
    console.error("Check daily limit error:", error.message);

    if (error.message.includes("Invalid item ID format")) {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to check daily limit",
    });
  }
};

/**
 * Get stock transactions with filters
 * GET /api/stock/transactions
 * GET /api/stock
 */
const getStockTransactions = async (req, res) => {
  try {
    const {
      item_id,
      type,
      start_date,
      end_date,
      user_id,
      limit,
      page,
      sort_by,
      sort_order,
      include_limit_exceeded,
    } = req.query;

    // Validate transaction type if provided
    if (type && !["IN", "OUT"].includes(type.toUpperCase())) {
      return res.status(400).json({
        success: false,
        error: "Invalid transaction type. Must be IN or OUT",
      });
    }

    // Parse pagination parameters
    const options = {
      item_id,
      type: type ? type.toUpperCase() : undefined,
      start_date,
      end_date,
      user_id,
      limit: limit ? parseInt(limit) : 100,
      page: page ? parseInt(page) : 1,
      sort_by: sort_by || "transaction_date",
      sort_order: sort_order || "desc",
      include_limit_exceeded: include_limit_exceeded === 'true',
    };

    const transactions = await stockService.getStockTransactions(options);

    res.json({
      success: true,
      ...transactions,
    });
  } catch (error) {
    console.error("Get stock transactions error:", error.message);

    if (error.message.includes("Invalid")) {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to fetch stock transactions",
    });
  }
};

/**
 * Get single stock transaction by ID
 * GET /api/stock/:id
 */
const getTransactionById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        success: false,
        error: "Transaction ID is required",
      });
    }

    const transaction = await stockService.getTransactionById(id);

    if (!transaction.success) {
      return res.status(404).json({
        success: false,
        error: "Transaction not found",
      });
    }

    res.json(transaction);
  } catch (error) {
    console.error("Get transaction by ID error:", error.message);

    if (error.message.includes("Invalid transaction ID format")) {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to fetch transaction",
    });
  }
};

/**
 * Get stock summary for dashboard
 * GET /api/stock/summary
 */
const getStockSummary = async (req, res) => {
  try {
    const summary = await stockService.getStockSummary();

    res.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    console.error("Get stock summary error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message || "Failed to fetch stock summary",
    });
  }
};

/**
 * Get item movement report
 * GET /api/stock/item/:itemId/movement
 */
const getItemMovementReport = async (req, res) => {
  try {
    const { itemId } = req.params;
    const { start_date, end_date } = req.query;

    if (!itemId) {
      return res.status(400).json({
        success: false,
        error: "Item ID is required",
      });
    }

    const report = await stockService.getItemMovementReport(itemId, {
      start_date,
      end_date,
    });

    res.json(report);
  } catch (error) {
    console.error("Get item movement report error:", error.message);

    if (error.message.includes("Invalid item ID format")) {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("Item not found")) {
      return res.status(404).json({
        success: false,
        error: error.message,
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to fetch item movement report",
    });
  }
};

/**
 * Delete a transaction
 * DELETE /api/stock/:id
 */
const deleteTransaction = async (req, res) => {
  try {
    const { id } = req.params;
    const { user_id } = req.body;

    if (!id) {
      return res.status(400).json({
        success: false,
        error: "Transaction ID is required",
      });
    }

    const result = await stockService.deleteTransaction(id, user_id);

    res.json(result);
  } catch (error) {
    console.error("Delete transaction error:", error.message);

    if (error.message.includes("Invalid transaction ID format")) {
      return res.status(400).json({
        success: false,
        error: error.message,
      });
    }

    if (error.message.includes("Transaction not found")) {
      return res.status(404).json({
        success: false,
        error: error.message,
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || "Failed to delete transaction",
    });
  }
};

/**
 * Get daily stock summary
 * GET /api/stock/daily-summary
 */
const getDailySummary = async (req, res) => {
  try {
    const { date } = req.query;
    const targetDate = date ? new Date(date) : new Date();

    const { StockTransaction } = require("../models");
    const summary = await StockTransaction.getDailySummary(targetDate);

    res.json({
      success: true,
      date: targetDate.toISOString().split("T")[0],
      summary: {
        in: summary.find((s) => s._id === "IN") || {
          total_transactions: 0,
          total_quantity: 0,
          total_value: 0,
        },
        out: summary.find((s) => s._id === "OUT") || {
          total_transactions: 0,
          total_quantity: 0,
          total_value: 0,
        },
      },
    });
  } catch (error) {
    console.error("Get daily summary error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message || "Failed to fetch daily summary",
    });
  }
};

/**
 * Get monthly trends
 * GET /api/stock/monthly-trends
 */
const getMonthlyTrends = async (req, res) => {
  try {
    const { months = 6 } = req.query;

    const { StockTransaction } = require("../models");
    const trends = await StockTransaction.getMonthlyTrends(parseInt(months));

    res.json({
      success: true,
      months_analyzed: parseInt(months),
      data: trends,
    });
  } catch (error) {
    console.error("Get monthly trends error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message || "Failed to fetch monthly trends",
    });
  }
};

/**
 * Bulk create transactions (for testing/initialization)
 * POST /api/stock/bulk
 */
const bulkCreateTransactions = async (req, res) => {
  try {
    const { transactions, user_id } = req.body;

    if (
      !transactions ||
      !Array.isArray(transactions) ||
      transactions.length === 0
    ) {
      return res.status(400).json({
        success: false,
        error: "Valid transactions array is required",
      });
    }

    const results = {
      created: 0,
      failed: 0,
      errors: [],
      warnings: [],
    };

    for (const t of transactions) {
      try {
        const { item_id, quantity, type, reason, notes, transaction_user_id } =
          t;

        if (!item_id || !quantity || !type) {
          results.failed++;
          results.errors.push({
            transaction: t,
            error: "Missing required fields",
          });
          continue;
        }

        const transactionUserId = transaction_user_id || user_id;

        if (type.toUpperCase() === "IN") {
          await stockService.stockIn(
            item_id,
            quantity,
            transactionUserId,
            notes || null,
            reason || "Bulk import",
          );
        } else if (type.toUpperCase() === "OUT") {
          const result = await stockService.stockOut(
            item_id,
            quantity,
            reason || "Bulk export",
            transactionUserId,
            notes || null,
          );
          
          // Track warnings for limit exceeded transactions
          if (result.warning === "DAILY_LIMIT_EXCEEDED") {
            results.warnings.push({
              item_id,
              quantity,
              daily_limit_info: result.daily_limit_info,
            });
          }
        } else {
          results.failed++;
          results.errors.push({
            transaction: t,
            error: "Invalid transaction type",
          });
          continue;
        }

        results.created++;
      } catch (error) {
        results.failed++;
        results.errors.push({ transaction: t, error: error.message });
      }
    }

    res.status(201).json({
      success: true,
      message: `Bulk transaction created: ${results.created} succeeded, ${results.failed} failed`,
      results,
    });
  } catch (error) {
    console.error("Bulk create transactions error:", error.message);

    res.status(500).json({
      success: false,
      error: error.message || "Failed to create bulk transactions",
    });
  }
};

module.exports = {
  stockIn,
  stockOut,
  checkDailyLimit,
  getStockTransactions,
  getTransactionById,
  getStockSummary,
  getItemMovementReport,
  deleteTransaction,
  getDailySummary,
  getMonthlyTrends,
  bulkCreateTransactions,
};