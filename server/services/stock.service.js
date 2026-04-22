// services/stock.service.js - MongoDB Version (No Authentication, No Transactions)
const { StockTransaction, Item, User } = require("../models");
const mongoose = require("mongoose");

/**
 * Process stock IN transaction (Without Transactions)
 */
const stockIn = async (
  itemId,
  quantity,
  userId,
  notes = null,
  reason = null,
) => {
  try {
    console.log("Processing stock in:", { itemId, quantity, userId });

    // Validate item ID
    if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
      throw new Error("Invalid item ID format");
    }

    // Validate quantity
    if (!quantity || quantity <= 0) {
      throw new Error("Quantity must be greater than 0");
    }

    // Validate user ID
    if (!userId) {
      throw new Error("User ID is required");
    }

    // Convert to ObjectId properly
    const itemObjectId = new mongoose.Types.ObjectId(itemId);

    // Check if item exists
    const item = await Item.findById(itemObjectId);
    if (!item) {
      throw new Error("Item not found");
    }

    console.log("Item found:", {
      name: item.name,
      currentQty: item.current_qty,
    });

    // Get user name if available (optional)
    let userName = "System";
    if (mongoose.Types.ObjectId.isValid(userId)) {
      try {
        const userObjectId = new mongoose.Types.ObjectId(userId);
        const user = await User.findById(userObjectId);
        if (user) {
          userName = user.full_name || user.username;
        }
      } catch (err) {
        console.log("Could not fetch user details:", err.message);
      }
    } else if (userId === "system") {
      userName = "System";
    }

    // Create transaction record
    const transactionData = {
      item_id: itemObjectId,
      user_id: userId,
      transaction_type: "IN",
      quantity: parseInt(quantity),
      reason: reason || "Stock addition",
      notes: notes,
    };

    console.log("Creating transaction with data:", transactionData);

    const transaction = new StockTransaction(transactionData);
    await transaction.save();

    // Update item quantity
    item.current_qty += parseInt(quantity);
    item.last_updated = new Date();
    await item.save();

    console.log("Stock in completed. New quantity:", item.current_qty);

    // Get populated transaction
    const populatedTransaction = await StockTransaction.findById(
      transaction._id,
    ).populate("item_id", "name category unit");

    return {
      success: true,
      transaction: {
        id: populatedTransaction._id,
        item_id: populatedTransaction.item_id._id,
        item_name: populatedTransaction.item_id.name,
        category: populatedTransaction.item_id.category,
        unit: populatedTransaction.item_id.unit,
        transaction_type: populatedTransaction.transaction_type,
        quantity: populatedTransaction.quantity,
        reason: populatedTransaction.reason,
        notes: populatedTransaction.notes,
        transaction_date: populatedTransaction.transaction_date,
        user_id: userId,
        user_name: userName,
        username: userName.toLowerCase(),
        new_quantity: item.current_qty,
      },
    };
  } catch (error) {
    console.error("Error in stockIn:", error.message);
    throw error;
  }
};

/**
 * Process stock OUT transaction (Without Transactions)
 * Allows stock out even if daily limit is exceeded, but requires a reason
 */
const stockOut = async (itemId, quantity, reason, userId, notes = null) => {
  try {
    console.log("Processing stock out:", { itemId, quantity, reason, userId });

    // Validate item ID
    if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
      throw new Error("Invalid item ID format");
    }

    // Validate quantity
    if (!quantity || quantity <= 0) {
      throw new Error("Quantity must be greater than 0");
    }

    // Validate reason - required for all stock outs
    if (!reason || reason.trim().length < 3) {
      throw new Error("Reason must be at least 3 characters long");
    }

    // Validate user ID
    if (!userId) {
      throw new Error("User ID is required");
    }

    // Convert to ObjectId properly
    const itemObjectId = new mongoose.Types.ObjectId(itemId);

    // Check if item exists and has enough stock
    const item = await Item.findById(itemObjectId);
    if (!item) {
      throw new Error("Item not found");
    }

    console.log("Item found:", {
      name: item.name,
      currentQty: item.current_qty,
      dailyLimit: item.daily_limit,
    });

    if (item.current_qty < quantity) {
      throw new Error(
        `Insufficient stock. Available: ${item.current_qty} ${item.unit}`,
      );
    }

    // Check daily limit - but only as a warning, not a blocker
    let dailyLimitExceeded = false;
    let dailyLimitInfo = null;

    if (item.daily_limit) {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const todayOut = await StockTransaction.aggregate([
        {
          $match: {
            item_id: item._id,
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

      const totalToday = todayOut.length > 0 ? todayOut[0].total : 0;
      const newTotal = totalToday + quantity;

      if (newTotal > item.daily_limit) {
        dailyLimitExceeded = true;
        dailyLimitInfo = {
          daily_limit: item.daily_limit,
          already_used: totalToday,
          requested: quantity,
          new_total: newTotal,
          exceeded_by: newTotal - item.daily_limit,
        };

        console.log(
          "Daily limit exceeded - but allowing transaction with reason:",
          {
            daily_limit: item.daily_limit,
            already_used: totalToday,
            requested: quantity,
            exceeded_by: newTotal - item.daily_limit,
            reason: reason,
          },
        );
      }
    }

    // Get user name if available (optional)
    let userName = "System";
    if (mongoose.Types.ObjectId.isValid(userId)) {
      try {
        const userObjectId = new mongoose.Types.ObjectId(userId);
        const user = await User.findById(userObjectId);
        if (user) {
          userName = user.full_name || user.username;
        }
      } catch (err) {
        console.log("Could not fetch user details:", err.message);
      }
    } else if (userId === "system") {
      userName = "System";
    }

    // Create transaction record with enhanced notes for limit exceeded cases
    const enhancedNotes = dailyLimitExceeded
      ? `${notes || ""}\n[DAILY LIMIT EXCEEDED: ${dailyLimitInfo.exceeded_by} ${item.unit} over limit of ${item.daily_limit} ${item.unit}]`.trim()
      : notes;

    const transactionData = {
      item_id: itemObjectId,
      user_id: userId,
      transaction_type: "OUT",
      quantity: parseInt(quantity),
      reason: reason,
      notes: enhancedNotes,
    };

    console.log("Creating transaction with data:", transactionData);

    const transaction = new StockTransaction(transactionData);
    await transaction.save();

    // Update item quantity
    item.current_qty -= parseInt(quantity);
    item.last_updated = new Date();
    await item.save();

    console.log("Stock out completed. New quantity:", item.current_qty);

    // Get populated transaction
    const populatedTransaction = await StockTransaction.findById(
      transaction._id,
    ).populate("item_id", "name category unit current_qty");

    const response = {
      success: true,
      transaction: {
        id: populatedTransaction._id,
        item_id: populatedTransaction.item_id._id,
        item_name: populatedTransaction.item_id.name,
        category: populatedTransaction.item_id.category,
        unit: populatedTransaction.item_id.unit,
        transaction_type: populatedTransaction.transaction_type,
        quantity: populatedTransaction.quantity,
        reason: populatedTransaction.reason,
        notes: populatedTransaction.notes,
        transaction_date: populatedTransaction.transaction_date,
        user_id: userId,
        user_name: userName,
        username: userName.toLowerCase(),
        new_quantity: item.current_qty,
      },
    };

    // Add daily limit warning if exceeded
    if (dailyLimitExceeded) {
      response.warning = "DAILY_LIMIT_EXCEEDED";
      response.daily_limit_info = dailyLimitInfo;
    }

    return response;
  } catch (error) {
    console.error("Error in stockOut:", error.message);
    throw error;
  }
};

/**
 * Get stock transactions with filters
 */
const getStockTransactions = async ({
  item_id,
  type,
  start_date,
  end_date,
  user_id,
  limit = 100,
  page = 1,
  sort_by = "transaction_date",
  sort_order = "desc",
  include_limit_exceeded = false,
} = {}) => {
  try {
    const query = {};
    const skip = (page - 1) * limit;

    // Build filter query
    if (item_id) {
      if (!mongoose.Types.ObjectId.isValid(item_id)) {
        throw new Error("Invalid item ID format");
      }
      query.item_id = new mongoose.Types.ObjectId(item_id);
    }

    if (type) {
      if (!["IN", "OUT"].includes(type.toUpperCase())) {
        throw new Error("Invalid transaction type. Must be IN or OUT");
      }
      query.transaction_type = type.toUpperCase();
    }

    if (user_id) {
      // Handle both ObjectId and string user IDs
      if (mongoose.Types.ObjectId.isValid(user_id)) {
        query.user_id = new mongoose.Types.ObjectId(user_id);
      } else {
        query.user_id = user_id;
      }
    }

    // Filter for limit exceeded transactions if requested
    if (include_limit_exceeded) {
      query.notes = { $regex: /\[DAILY LIMIT EXCEEDED:/ };
    }

    if (start_date || end_date) {
      query.transaction_date = {};
      if (start_date) {
        query.transaction_date.$gte = new Date(start_date);
      }
      if (end_date) {
        const endDate = new Date(end_date);
        endDate.setHours(23, 59, 59, 999);
        query.transaction_date.$lte = endDate;
      }
    }

    // Build sort options
    const sortOptions = {};
    sortOptions[sort_by] = sort_order === "desc" ? -1 : 1;

    // Get total count for pagination
    const total = await StockTransaction.countDocuments(query);

    // Get transactions
    const transactions = await StockTransaction.find(query)
      .populate("item_id", "name category unit daily_limit")
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .lean();

    // Format transactions
    const formattedTransactions = transactions.map((t) => {
      // Check if user_id is an ObjectId and populate user name
      let userName = t.user_id;
      if (mongoose.Types.ObjectId.isValid(t.user_id)) {
        userName = "User";
      } else if (t.user_id === "system") {
        userName = "System";
      }

      // Check if this transaction exceeded daily limit
      const limitExceeded =
        t.notes && t.notes.includes("[DAILY LIMIT EXCEEDED:");

      return {
        id: t._id,
        item_id: t.item_id?._id,
        item_name: t.item_id?.name || "Unknown",
        category: t.item_id?.category,
        unit: t.item_id?.unit,
        transaction_type: t.transaction_type,
        quantity: t.quantity,
        reason: t.reason,
        notes: t.notes,
        transaction_date: t.transaction_date,
        user_id: t.user_id,
        user_name: userName,
        username:
          typeof userName === "string" ? userName.toLowerCase() : "user",
        limit_exceeded: limitExceeded,
      };
    });

    return {
      success: true,
      data: formattedTransactions,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    console.error("Error in getStockTransactions:", error.message);
    throw error;
  }
};

/**
 * Get stock transaction by ID
 */
const getTransactionById = async (transactionId) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
      throw new Error("Invalid transaction ID format");
    }

    const transactionObjectId = new mongoose.Types.ObjectId(transactionId);
    const transaction = await StockTransaction.findById(transactionObjectId)
      .populate("item_id", "name category unit daily_limit")
      .lean();

    if (!transaction) {
      throw new Error("Transaction not found");
    }

    // Format user name
    let userName = transaction.user_id;
    if (mongoose.Types.ObjectId.isValid(transaction.user_id)) {
      try {
        const userObjectId = new mongoose.Types.ObjectId(transaction.user_id);
        const user = await User.findById(userObjectId);
        if (user) {
          userName = user.full_name || user.username;
        }
      } catch (err) {
        userName = "User";
      }
    } else if (transaction.user_id === "system") {
      userName = "System";
    }

    // Check if this transaction exceeded daily limit
    const limitExceeded =
      transaction.notes && transaction.notes.includes("[DAILY LIMIT EXCEEDED:");

    return {
      success: true,
      transaction: {
        id: transaction._id,
        item_id: transaction.item_id?._id,
        item_name: transaction.item_id?.name || "Unknown",
        category: transaction.item_id?.category,
        unit: transaction.item_id?.unit,
        transaction_type: transaction.transaction_type,
        quantity: transaction.quantity,
        reason: transaction.reason,
        notes: transaction.notes,
        transaction_date: transaction.transaction_date,
        user_id: transaction.user_id,
        user_name: userName,
        limit_exceeded: limitExceeded,
      },
    };
  } catch (error) {
    console.error("Error in getTransactionById:", error.message);
    throw error;
  }
};

/**
 * Check if a stock out would exceed daily limit
 */
const checkDailyLimit = async (itemId, quantity) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      throw new Error("Invalid item ID format");
    }

    const itemObjectId = new mongoose.Types.ObjectId(itemId);
    const item = await Item.findById(itemObjectId).lean();

    if (!item) {
      throw new Error("Item not found");
    }

    // If no daily limit, return within limit
    if (!item.daily_limit) {
      return {
        success: true,
        within_limit: true,
        daily_limit: null,
        unit: item.unit,
        current_usage: {
          used_today: 0,
          requested: parseFloat(quantity),
          total_after_transaction: parseFloat(quantity),
          remaining: null,
        },
        message: "No daily limit set for this item",
      };
    }

    // Get today's usage
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayOut = await StockTransaction.aggregate([
      {
        $match: {
          item_id: itemObjectId,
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

    const totalToday = todayOut.length > 0 ? todayOut[0].total : 0;
    const newTotal = totalToday + parseFloat(quantity);
    const withinLimit = newTotal <= item.daily_limit;

    return {
      success: true,
      within_limit: withinLimit,
      daily_limit: item.daily_limit,
      unit: item.unit,
      current_usage: {
        used_today: totalToday,
        requested: parseFloat(quantity),
        total_after_transaction: newTotal,
        remaining: Math.max(0, item.daily_limit - totalToday),
      },
      message: withinLimit
        ? "Transaction is within daily limit"
        : `Transaction will exceed daily limit by ${newTotal - item.daily_limit} ${item.unit}`,
    };
  } catch (error) {
    console.error("Error in checkDailyLimit:", error.message);
    throw error;
  }
};

/**
 * Get stock summary for dashboard
 */
const getStockSummary = async () => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [
      todayStats,
      monthStats,
      recentTransactions,
      popularItems,
      limitExceededStats,
    ] = await Promise.all([
      StockTransaction.aggregate([
        {
          $match: {
            transaction_date: { $gte: startOfDay },
          },
        },
        {
          $group: {
            _id: "$transaction_type",
            total_quantity: { $sum: "$quantity" },
            count: { $sum: 1 },
          },
        },
      ]),
      StockTransaction.aggregate([
        {
          $match: {
            transaction_date: { $gte: startOfMonth },
          },
        },
        {
          $group: {
            _id: "$transaction_type",
            total_quantity: { $sum: "$quantity" },
            count: { $sum: 1 },
          },
        },
      ]),
      StockTransaction.find()
        .populate("item_id", "name")
        .sort({ transaction_date: -1 })
        .limit(10)
        .lean(),
      StockTransaction.aggregate([
        {
          $match: {
            transaction_type: "OUT",
          },
        },
        {
          $group: {
            _id: "$item_id",
            total_out: { $sum: "$quantity" },
            transaction_count: { $sum: 1 },
          },
        },
        {
          $lookup: {
            from: "items",
            localField: "_id",
            foreignField: "_id",
            as: "item",
          },
        },
        { $unwind: "$item" },
        {
          $project: {
            item_name: "$item.name",
            category: "$item.category",
            total_out: 1,
            transaction_count: 1,
          },
        },
        { $sort: { total_out: -1 } },
        { $limit: 5 },
      ]),
      // Count limit exceeded transactions for today
      StockTransaction.countDocuments({
        transaction_date: { $gte: startOfDay },
        transaction_type: "OUT",
        notes: { $regex: /\[DAILY LIMIT EXCEEDED:/ },
      }),
    ]);

    const today = {
      total_in: todayStats.find((s) => s._id === "IN")?.total_quantity || 0,
      total_out: todayStats.find((s) => s._id === "OUT")?.total_quantity || 0,
      in_count: todayStats.find((s) => s._id === "IN")?.count || 0,
      out_count: todayStats.find((s) => s._id === "OUT")?.count || 0,
      limit_exceeded_count: limitExceededStats,
    };

    const month = {
      total_in: monthStats.find((s) => s._id === "IN")?.total_quantity || 0,
      total_out: monthStats.find((s) => s._id === "OUT")?.total_quantity || 0,
      in_count: monthStats.find((s) => s._id === "IN")?.count || 0,
      out_count: monthStats.find((s) => s._id === "OUT")?.count || 0,
    };

    const formattedRecent = recentTransactions.map((t) => {
      let userName = "System";
      if (mongoose.Types.ObjectId.isValid(t.user_id)) {
        userName = "User";
      }
      const limitExceeded =
        t.notes && t.notes.includes("[DAILY LIMIT EXCEEDED:");
      return {
        id: t._id,
        item_name: t.item_id?.name || "Unknown",
        transaction_type: t.transaction_type,
        quantity: t.quantity,
        user_name: userName,
        transaction_date: t.transaction_date,
        limit_exceeded: limitExceeded,
      };
    });

    return {
      success: true,
      summary: {
        today,
        month,
        popular_items: popularItems,
        recent_transactions: formattedRecent,
      },
    };
  } catch (error) {
    console.error("Error in getStockSummary:", error.message);
    throw error;
  }
};

/**
 * Get stock movement report for an item
 */
const getItemMovementReport = async (itemId, { start_date, end_date } = {}) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      throw new Error("Invalid item ID format");
    }

    const itemObjectId = new mongoose.Types.ObjectId(itemId);
    const query = { item_id: itemObjectId };

    if (start_date || end_date) {
      query.transaction_date = {};
      if (start_date) {
        query.transaction_date.$gte = new Date(start_date);
      }
      if (end_date) {
        const endDate = new Date(end_date);
        endDate.setHours(23, 59, 59, 999);
        query.transaction_date.$lte = endDate;
      }
    }

    const [item, transactions, summary, limitExceededCount] = await Promise.all(
      [
        Item.findById(itemObjectId).lean(),
        StockTransaction.find(query).sort({ transaction_date: -1 }).lean(),
        StockTransaction.aggregate([
          { $match: query },
          {
            $group: {
              _id: "$transaction_type",
              total_quantity: { $sum: "$quantity" },
              count: { $sum: 1 },
              avg_quantity: { $avg: "$quantity" },
              max_quantity: { $max: "$quantity" },
              min_quantity: { $min: "$quantity" },
            },
          },
        ]),
        StockTransaction.countDocuments({
          ...query,
          transaction_type: "OUT",
          notes: { $regex: /\[DAILY LIMIT EXCEEDED:/ },
        }),
      ],
    );

    if (!item) {
      throw new Error("Item not found");
    }

    const inStats = summary.find((s) => s._id === "IN") || {};
    const outStats = summary.find((s) => s._id === "OUT") || {};

    const formattedTransactions = transactions.map((t) => {
      let userName = "System";
      if (mongoose.Types.ObjectId.isValid(t.user_id)) {
        userName = "User";
      }
      const limitExceeded =
        t.notes && t.notes.includes("[DAILY LIMIT EXCEEDED:");
      return {
        id: t._id,
        type: t.transaction_type,
        quantity: t.quantity,
        reason: t.reason,
        user: userName,
        date: t.transaction_date,
        notes: t.notes,
        limit_exceeded: limitExceeded,
      };
    });

    return {
      success: true,
      item: {
        id: item._id,
        name: item.name,
        category: item.category,
        unit: item.unit,
        current_qty: item.current_qty,
        min_qty: item.min_qty,
        daily_limit: item.daily_limit,
      },
      summary: {
        total_in: inStats.total_quantity || 0,
        total_out: outStats.total_quantity || 0,
        in_count: inStats.count || 0,
        out_count: outStats.count || 0,
        avg_in: inStats.avg_quantity || 0,
        avg_out: outStats.avg_quantity || 0,
        max_in: inStats.max_quantity || 0,
        max_out: outStats.max_quantity || 0,
        min_in: inStats.min_quantity || 0,
        min_out: outStats.min_quantity || 0,
        limit_exceeded_count: limitExceededCount,
      },
      transactions: formattedTransactions,
    };
  } catch (error) {
    console.error("Error in getItemMovementReport:", error.message);
    throw error;
  }
};

/**
 * Delete a transaction (no admin check required)
 */
const deleteTransaction = async (transactionId, userId) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
      throw new Error("Invalid transaction ID format");
    }

    const transactionObjectId = new mongoose.Types.ObjectId(transactionId);

    // Get transaction
    const transaction = await StockTransaction.findById(transactionObjectId);

    if (!transaction) {
      throw new Error("Transaction not found");
    }

    // Reverse the quantity change
    const item = await Item.findById(transaction.item_id);

    if (!item) {
      throw new Error("Item not found");
    }

    if (transaction.transaction_type === "IN") {
      item.current_qty -= transaction.quantity;
    } else {
      item.current_qty += transaction.quantity;
    }

    await item.save();

    // Delete transaction
    await StockTransaction.deleteOne({ _id: transactionObjectId });

    // Check if this was a limit exceeded transaction
    const wasLimitExceeded =
      transaction.notes && transaction.notes.includes("[DAILY LIMIT EXCEEDED:");

    return {
      success: true,
      message: "Transaction deleted successfully",
      reversed_quantity: transaction.quantity,
      transaction_type: transaction.transaction_type,
      item_name: item.name,
      new_quantity: item.current_qty,
      was_limit_exceeded: wasLimitExceeded,
    };
  } catch (error) {
    console.error("Error in deleteTransaction:", error.message);
    throw error;
  }
};

module.exports = {
  stockIn,
  stockOut,
  getStockTransactions,
  getTransactionById,
  checkDailyLimit,
  getStockSummary,
  getItemMovementReport,
  deleteTransaction,
};
