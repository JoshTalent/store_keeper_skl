// models/Item.js - Enhanced with daily limit tracking
const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Item name is required"],
      unique: true,
      trim: true,
      maxlength: [200, "Item name cannot exceed 200 characters"],
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      enum: {
        values: ["food", "equipment", "tools"],
        message: "Category must be food, equipment, or tools",
      },
    },
    current_qty: {
      type: Number,
      required: [true, "Current quantity is required"],
      default: 0,
      min: [0, "Quantity cannot be negative"],
      validate: {
        validator: Number.isInteger,
        message: "Quantity must be an integer",
      },
    },
    unit: {
      type: String,
      required: [true, "Unit of measurement is required"],
      trim: true,
      maxlength: [50, "Unit cannot exceed 50 characters"],
    },
    min_qty: {
      type: Number,
      required: [true, "Minimum quantity is required"],
      default: 0,
      min: [0, "Minimum quantity cannot be negative"],
      validate: {
        validator: Number.isInteger,
        message: "Minimum quantity must be an integer",
      },
    },
    daily_limit: {
      type: Number,
      min: [0, "Daily limit cannot be negative"],
      validate: {
        validator: function (value) {
          return value === null || (Number.isInteger(value) && value >= 0);
        },
        message: "Daily limit must be a positive integer or null",
      },
      default: null,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description cannot exceed 500 characters"],
    },
    location: {
      type: String,
      trim: true,
      maxlength: [100, "Location cannot exceed 100 characters"],
    },
    supplier: {
      type: String,
      trim: true,
      maxlength: [100, "Supplier name cannot exceed 100 characters"],
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "last_updated",
    },
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

// Virtual for stock status
itemSchema.virtual("stock_status").get(function () {
  if (this.current_qty <= this.min_qty) {
    return "LOW";
  } else if (this.current_qty <= this.min_qty * 1.5) {
    return "WARNING";
  } else if (this.current_qty >= this.min_qty * 3) {
    return "HIGH";
  } else {
    return "OK";
  }
});

// Virtual for safety stock
itemSchema.virtual("safety_stock").get(function () {
  return this.current_qty - this.min_qty;
});

// Virtual for stock health percentage
itemSchema.virtual("stock_health_percentage").get(function () {
  if (this.min_qty === 0) return 100;
  const percentage = (this.current_qty / this.min_qty) * 100;
  return Math.min(100, Math.round(percentage * 100) / 100);
});

// Method to check if stock is low
itemSchema.methods.isLowStock = function () {
  return this.current_qty <= this.min_qty;
};

// Method to check if stock is critically low
itemSchema.methods.isCriticallyLow = function () {
  return this.current_qty <= this.min_qty * 0.5;
};

// Method to check if daily limit is set
itemSchema.methods.hasDailyLimit = function () {
  return this.daily_limit !== null && this.daily_limit > 0;
};

// Method to get today's usage
itemSchema.methods.getTodayUsage = async function () {
  const StockTransaction = mongoose.model("StockTransaction");

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const result = await StockTransaction.aggregate([
    {
      $match: {
        item_id: this._id,
        transaction_type: "OUT",
        transaction_date: { $gte: startOfDay },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: "$quantity" },
        count: { $sum: 1 },
      },
    },
  ]);

  return result.length > 0 ? result[0].total : 0;
};

// Method to get daily limit status
itemSchema.methods.getDailyLimitStatus = async function () {
  if (!this.hasDailyLimit()) {
    return {
      has_limit: false,
      daily_limit: null,
      used_today: 0,
      remaining: null,
      percentage_used: 0,
      is_exceeded: false,
      is_near_limit: false,
      can_take: true,
      max_allowed_today: null,
    };
  }

  const todayUsage = await this.getTodayUsage();
  const remaining = Math.max(0, this.daily_limit - todayUsage);
  const percentageUsed = (todayUsage / this.daily_limit) * 100;

  return {
    has_limit: true,
    daily_limit: this.daily_limit,
    used_today: todayUsage,
    remaining: remaining,
    percentage_used: Math.round(percentageUsed * 100) / 100,
    is_exceeded: todayUsage > this.daily_limit,
    is_near_limit:
      todayUsage >= this.daily_limit * 0.8 && todayUsage < this.daily_limit,
    can_take: todayUsage < this.daily_limit,
    max_allowed_today: this.daily_limit,
  };
};

// Method to check if quantity can be taken today considering daily limit
itemSchema.methods.canTakeQuantity = async function (requestedQty) {
  if (!this.hasDailyLimit()) {
    return {
      allowed: true,
      reason: null,
      daily_limit_status: await this.getDailyLimitStatus(),
    };
  }

  const todayUsage = await this.getTodayUsage();
  const newTotal = todayUsage + requestedQty;
  const allowed = true; // Always allowed, but with warning if limit exceeded

  const status = await this.getDailyLimitStatus();

  if (newTotal > this.daily_limit) {
    return {
      allowed: true,
      warning: "DAILY_LIMIT_EXCEEDED",
      reason: `This transaction will exceed the daily limit of ${this.daily_limit} ${this.unit}`,
      daily_limit_status: {
        ...status,
        would_exceed_by: newTotal - this.daily_limit,
        new_total_would_be: newTotal,
      },
    };
  }

  return {
    allowed: true,
    warning: null,
    reason: null,
    daily_limit_status: {
      ...status,
      new_total_would_be: newTotal,
      remaining_after: this.daily_limit - newTotal,
    },
  };
};

// Method to update quantity - Enhanced with daily limit tracking
itemSchema.methods.updateQuantity = async function (
  change,
  type,
  options = {},
) {
  const { userId, reason, notes, session: providedSession } = options;

  const session = providedSession || (await mongoose.startSession());
  let sessionCreated = !providedSession;

  if (sessionCreated) {
    session.startTransaction();
  }

  try {
    const StockTransaction = mongoose.model("StockTransaction");

    // Validate quantity change
    if (type === "OUT") {
      if (this.current_qty < change) {
        throw new Error(
          `Insufficient quantity. Available: ${this.current_qty} ${this.unit}, Requested: ${change} ${this.unit}`,
        );
      }

      // Check daily limit if applicable
      if (this.hasDailyLimit()) {
        const limitCheck = await this.canTakeQuantity(change);
        if (limitCheck.warning) {
          // Log warning but continue with transaction
          console.warn(
            `Daily limit exceeded for item ${this.name}:`,
            limitCheck.reason,
          );
        }
      }
    }

    // Create transaction record
    const transactionData = {
      item_id: this._id,
      user_id: userId || "system",
      transaction_type: type,
      quantity: change,
      reason: reason || (type === "IN" ? "Stock addition" : "Stock removal"),
      notes: notes,
    };

    // Check if daily limit would be exceeded and add to notes
    if (type === "OUT" && this.hasDailyLimit()) {
      const todayUsage = await this.getTodayUsage();
      const newTotal = todayUsage + change;

      if (newTotal > this.daily_limit) {
        const exceededBy = newTotal - this.daily_limit;
        const limitNote = `[DAILY LIMIT EXCEEDED: ${exceededBy} ${this.unit} over limit of ${this.daily_limit} ${this.unit}]`;
        transactionData.notes = transactionData.notes
          ? `${transactionData.notes}\n${limitNote}`
          : limitNote;
      }
    }

    const transaction = new StockTransaction(transactionData);
    await transaction.save({ session });

    // Update quantity
    if (type === "IN") {
      this.current_qty += change;
    } else if (type === "OUT") {
      this.current_qty -= change;
    }

    this.last_updated = new Date();
    await this.save({ session });

    if (sessionCreated) {
      await session.commitTransaction();
    }

    return {
      success: true,
      item: this,
      transaction: transaction,
      daily_limit_exceeded:
        type === "OUT" && transaction.notes.includes("[DAILY LIMIT EXCEEDED:"),
    };
  } catch (error) {
    if (sessionCreated) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    if (sessionCreated) {
      session.endSession();
    }
  }
};

// Method to get transaction history
itemSchema.methods.getTransactionHistory = async function (limit = 50) {
  const StockTransaction = mongoose.model("StockTransaction");

  return await StockTransaction.find({ item_id: this._id })
    .sort({ transaction_date: -1 })
    .limit(limit)
    .lean();
};

// Method to get daily limit violations (last 30 days)
itemSchema.methods.getDailyLimitViolations = async function (days = 30) {
  const StockTransaction = mongoose.model("StockTransaction");

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return await StockTransaction.find({
    item_id: this._id,
    transaction_type: "OUT",
    notes: { $regex: /\[DAILY LIMIT EXCEEDED:/ },
    transaction_date: { $gte: startDate },
  })
    .sort({ transaction_date: -1 })
    .lean();
};

// Static method to find low stock items
itemSchema.statics.findLowStock = function () {
  return this.find({
    $expr: { $lte: ["$current_qty", "$min_qty"] },
  }).sort({ category: 1, name: 1 });
};

// Static method to find items with daily limits
itemSchema.statics.findWithDailyLimits = function () {
  return this.find({
    daily_limit: { $ne: null, $gt: 0 },
  }).sort({ category: 1, name: 1 });
};

// Static method to find items by category with stock status
itemSchema.statics.findByCategoryWithStatus = async function (category) {
  const items = await this.find({ category }).sort({ name: 1 }).lean();

  return items.map((item) => ({
    ...item,
    stock_status:
      item.current_qty <= item.min_qty
        ? "LOW"
        : item.current_qty <= item.min_qty * 1.5
          ? "WARNING"
          : item.current_qty >= item.min_qty * 3
            ? "HIGH"
            : "OK",
  }));
};

// Static method to get inventory summary
itemSchema.statics.getInventorySummary = async function () {
  const summary = await this.aggregate([
    {
      $group: {
        _id: "$category",
        total_items: { $sum: 1 },
        total_quantity: { $sum: "$current_qty" },
        low_stock_count: {
          $sum: {
            $cond: [{ $lte: ["$current_qty", "$min_qty"] }, 1, 0],
          },
        },
        out_of_stock_count: {
          $sum: {
            $cond: [{ $eq: ["$current_qty", 0] }, 1, 0],
          },
        },
        items_with_daily_limit: {
          $sum: {
            $cond: [{ $ne: ["$daily_limit", null] }, 1, 0],
          },
        },
        avg_quantity: { $avg: "$current_qty" },
      },
    },
    {
      $project: {
        category: "$_id",
        total_items: 1,
        total_quantity: 1,
        low_stock_count: 1,
        out_of_stock_count: 1,
        items_with_daily_limit: 1,
        avg_quantity: { $round: ["$avg_quantity", 2] },
      },
    },
    { $sort: { category: 1 } },
  ]);

  return summary;
};

// Static method to get daily limit summary
itemSchema.statics.getDailyLimitSummary = async function () {
  const StockTransaction = mongoose.model("StockTransaction");
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [itemsWithLimits, limitViolations] = await Promise.all([
    this.countDocuments({ daily_limit: { $ne: null, $gt: 0 } }),
    StockTransaction.countDocuments({
      transaction_type: "OUT",
      notes: { $regex: /\[DAILY LIMIT EXCEEDED:/ },
      transaction_date: { $gte: startOfDay },
    }),
  ]);

  return {
    total_items_with_limits: itemsWithLimits,
    limit_violations_today: limitViolations,
    has_violations: limitViolations > 0,
  };
};

// Static method to bulk check daily limit status for multiple items
itemSchema.statics.bulkCheckDailyLimits = async function (itemIds) {
  const items = await this.find({
    _id: { $in: itemIds },
    daily_limit: { $ne: null, $gt: 0 },
  }).lean();

  const StockTransaction = mongoose.model("StockTransaction");
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const statuses = {};

  for (const item of items) {
    const usage = await StockTransaction.aggregate([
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

    const usedToday = usage.length > 0 ? usage[0].total : 0;

    statuses[item._id] = {
      daily_limit: item.daily_limit,
      used_today: usedToday,
      remaining: Math.max(0, item.daily_limit - usedToday),
      percentage_used: (usedToday / item.daily_limit) * 100,
      is_exceeded: usedToday > item.daily_limit,
      is_near_limit:
        usedToday >= item.daily_limit * 0.8 && usedToday < item.daily_limit,
    };
  }

  return statuses;
};

// Indexes for performance
itemSchema.index({ category: 1, name: 1 });
itemSchema.index({ current_qty: 1 });
itemSchema.index({ daily_limit: 1 });
itemSchema.index({ created_at: -1 });

const Item = mongoose.model("Item", itemSchema);

module.exports = Item;
