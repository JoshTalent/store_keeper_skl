// models/StockTransaction.js - Enhanced with daily limit tracking
const mongoose = require("mongoose");

const stockTransactionSchema = new mongoose.Schema(
  {
    item_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
      required: [true, "Item reference is required"],
      validate: {
        validator: async function (value) {
          const Item = mongoose.model("Item");
          const item = await Item.findById(value);
          return item !== null;
        },
        message: "Referenced item does not exist",
      },
    },
    user_id: {
      type: mongoose.Schema.Types.Mixed,
      required: [true, "User reference is required"],
      validate: {
        validator: function (value) {
          if (
            value === "system" ||
            (typeof value === "string" && value !== "")
          ) {
            return true;
          }
          if (mongoose.Types.ObjectId.isValid(value)) {
            return true;
          }
          return false;
        },
        message: 'User reference must be a valid ObjectId or "system"',
      },
    },
    transaction_type: {
      type: String,
      required: [true, "Transaction type is required"],
      enum: {
        values: ["IN", "OUT"],
        message: "Transaction type must be IN or OUT",
      },
    },
    quantity: {
      type: Number,
      required: [true, "Quantity is required"],
      min: [1, "Quantity must be at least 1"],
      validate: {
        validator: Number.isInteger,
        message: "Quantity must be an integer",
      },
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [200, "Reason cannot exceed 200 characters"],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, "Notes cannot exceed 500 characters"],
    },
    reference_document: {
      type: String,
      trim: true,
      maxlength: [100, "Reference document cannot exceed 100 characters"],
    },
    unit_price: {
      type: Number,
      min: [0, "Unit price cannot be negative"],
      default: null,
    },
    total_value: {
      type: Number,
      min: [0, "Total value cannot be negative"],
      default: null,
    },
    daily_limit_exceeded: {
      type: Boolean,
      default: false,
    },
    daily_limit_info: {
      daily_limit: Number,
      used_before: Number,
      total_after: Number,
      exceeded_by: Number,
    },
    requires_review: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: {
      createdAt: "transaction_date",
      updatedAt: false,
    },
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

// Virtual to check if this transaction exceeded daily limit
stockTransactionSchema.virtual("is_limit_exceeded").get(function () {
  return (
    this.daily_limit_exceeded ||
    (this.notes && this.notes.includes("[DAILY LIMIT EXCEEDED:"))
  );
});

// Virtual for formatted daily limit info
stockTransactionSchema.virtual("daily_limit_summary").get(function () {
  if (!this.daily_limit_exceeded || !this.daily_limit_info) return null;
  return `Exceeded daily limit of ${this.daily_limit_info.daily_limit} by ${this.daily_limit_info.exceeded_by} units`;
});

// Indexes for better query performance
stockTransactionSchema.index({ item_id: 1, transaction_date: -1 });
stockTransactionSchema.index({ user_id: 1, transaction_date: -1 });
stockTransactionSchema.index({ transaction_type: 1 });
stockTransactionSchema.index({ transaction_date: -1 });
stockTransactionSchema.index({ reason: 1 });
stockTransactionSchema.index({ daily_limit_exceeded: 1 });
stockTransactionSchema.index({ requires_review: 1 });
stockTransactionSchema.index({
  item_id: 1,
  transaction_type: 1,
  transaction_date: -1,
});
stockTransactionSchema.index({
  item_id: 1,
  transaction_type: 1,
  daily_limit_exceeded: 1,
});
stockTransactionSchema.index({
  transaction_date: -1,
  daily_limit_exceeded: 1,
  item_id: 1,
});

// Pre-save middleware to calculate total value and detect daily limit exceeded
stockTransactionSchema.pre("save", async function () {
  try {
    console.log(
      "Pre-save middleware running for transaction:",
      this._id || "new",
    );

    // Calculate total value
    if (this.unit_price && this.quantity) {
      this.total_value = this.unit_price * this.quantity;
      console.log("Total value calculated:", this.total_value);
    }

    // Check for daily limit exceeded in notes
    if (this.notes && this.notes.includes("[DAILY LIMIT EXCEEDED:")) {
      console.log("Daily limit exceeded detected in notes");
      this.daily_limit_exceeded = true;
      this.requires_review = true;

      // Parse daily limit info from notes
      const match = this.notes.match(
        /\[DAILY LIMIT EXCEEDED: (\d+(?:\.\d+)?) .+ over limit of (\d+(?:\.\d+)?)/,
      );
      if (match) {
        this.daily_limit_info = {
          exceeded_by: parseFloat(match[1]),
          daily_limit: parseFloat(match[2]),
        };
        console.log("Parsed daily limit info:", this.daily_limit_info);
      }
    }

    // For OUT transactions, check if they should be flagged for review
    if (this.transaction_type === "OUT") {
      console.log("Checking OUT transaction for daily limit...");
      const Item = mongoose.model("Item");
      const item = await Item.findById(this.item_id);

      if (item && item.daily_limit) {
        console.log(`Item ${item.name} has daily limit: ${item.daily_limit}`);

        // Get today's usage before this transaction
        const startOfDay = new Date(this.transaction_date || new Date());
        startOfDay.setHours(0, 0, 0, 0);

        const existingTransactions = await this.constructor.find({
          item_id: this.item_id,
          transaction_type: "OUT",
          transaction_date: {
            $gte: startOfDay,
            $lt: this.transaction_date || new Date(),
          },
          _id: { $ne: this._id },
        });

        const usedBefore = existingTransactions.reduce(
          (sum, t) => sum + t.quantity,
          0,
        );
        const totalAfter = usedBefore + this.quantity;

        console.log(`Used before: ${usedBefore}, Total after: ${totalAfter}`);

        if (totalAfter > item.daily_limit) {
          console.log(
            `DAILY LIMIT EXCEEDED! Limit: ${item.daily_limit}, Total: ${totalAfter}`,
          );
          this.daily_limit_exceeded = true;
          this.requires_review = true;
          this.daily_limit_info = {
            daily_limit: item.daily_limit,
            used_before: usedBefore,
            total_after: totalAfter,
            exceeded_by: totalAfter - item.daily_limit,
          };

          // Add to notes if not already present
          if (!this.notes || !this.notes.includes("[DAILY LIMIT EXCEEDED:")) {
            const limitNote = `[DAILY LIMIT EXCEEDED: ${totalAfter - item.daily_limit} ${item.unit} over limit of ${item.daily_limit} ${item.unit}]`;
            this.notes = this.notes ? `${this.notes}\n${limitNote}` : limitNote;
            console.log("Added limit exceeded note:", limitNote);
          }
        }
      }
    }

    console.log("Pre-save middleware completed successfully");
  } catch (error) {
    console.error("Error in pre-save middleware:", error.message);
    console.error("Error stack:", error.stack);
    throw error;
  }
});

// Post-save middleware to update item quantity
stockTransactionSchema.post("save", async function (doc) {
  try {
    console.log(`Post-save middleware running for transaction ${doc._id}`);
    console.log(
      `Transaction type: ${doc.transaction_type}, Quantity: ${doc.quantity}`,
    );

    const Item = mongoose.model("Item");
    const item = await Item.findById(doc.item_id);

    if (!item) {
      console.error(`Item ${doc.item_id} not found for transaction ${doc._id}`);
      return;
    }

    console.log(`Item ${item.name} current quantity: ${item.current_qty}`);

    if (doc.transaction_type === "IN") {
      item.current_qty += doc.quantity;
      console.log(`Added ${doc.quantity}, new quantity: ${item.current_qty}`);
    } else {
      item.current_qty -= doc.quantity;
      console.log(
        `Subtracted ${doc.quantity}, new quantity: ${item.current_qty}`,
      );
    }

    item.last_updated = new Date();
    await item.save();

    console.log("Item quantity updated successfully");
  } catch (error) {
    console.error("Error in post-save middleware:", error.message);
    console.error("Error stack:", error.stack);
    throw error;
  }
});

// Method to get transaction details with populated references
stockTransactionSchema.methods.getDetails = async function () {
  console.log(`Getting details for transaction ${this._id}`);

  const populateOptions = [
    { path: "item_id", select: "name category unit daily_limit" },
  ];

  if (mongoose.Types.ObjectId.isValid(this.user_id)) {
    populateOptions.push({ path: "user_id", select: "full_name username" });
  }

  await this.populate(populateOptions);
  return this;
};

// Method to reverse this transaction (for deletions/corrections)
stockTransactionSchema.methods.reverse = async function (userId, reason) {
  console.log(`Reversing transaction ${this._id}`);

  const Item = mongoose.model("Item");
  const item = await Item.findById(this.item_id);

  if (!item) {
    console.error(`Item ${this.item_id} not found for reversal`);
    throw new Error("Item not found");
  }

  const reverseType = this.transaction_type === "IN" ? "OUT" : "IN";
  const reverseReason = reason || `Reversal of transaction ${this._id}`;

  const reverseTransaction = new this.constructor({
    item_id: this.item_id,
    user_id: userId || "system",
    transaction_type: reverseType,
    quantity: this.quantity,
    reason: reverseReason,
    notes: `Reversing transaction ${this._id} (${this.transaction_type} ${this.quantity} ${item.unit})`,
    reference_document: this._id.toString(),
    requires_review: false,
  });

  await reverseTransaction.save();
  console.log(`Reversal transaction created: ${reverseTransaction._id}`);
  return reverseTransaction;
};

// Static method to get transactions by date range
stockTransactionSchema.statics.findByDateRange = function (startDate, endDate) {
  console.log(`Finding transactions between ${startDate} and ${endDate}`);
  return this.find({
    transaction_date: {
      $gte: startDate,
      $lte: endDate,
    },
  })
    .populate("item_id", "name category unit daily_limit")
    .populate("user_id", "full_name")
    .sort({ transaction_date: -1 });
};

// Static method to get transactions by item
stockTransactionSchema.statics.findByItem = function (itemId, limit = 50) {
  console.log(`Finding transactions for item ${itemId}, limit: ${limit}`);
  return this.find({ item_id: itemId })
    .populate("user_id", "full_name")
    .sort({ transaction_date: -1 })
    .limit(limit);
};

// Static method to get daily summary with limit violation tracking
stockTransactionSchema.statics.getDailySummary = async function (
  date = new Date(),
) {
  console.log(`Getting daily summary for ${date}`);

  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  const summary = await this.aggregate([
    {
      $match: {
        transaction_date: { $gte: startOfDay, $lte: endOfDay },
      },
    },
    {
      $group: {
        _id: "$transaction_type",
        total_transactions: { $sum: 1 },
        total_quantity: { $sum: "$quantity" },
        total_value: { $sum: { $ifNull: ["$total_value", 0] } },
        limit_exceeded_count: {
          $sum: { $cond: ["$daily_limit_exceeded", 1, 0] },
        },
      },
    },
  ]);

  console.log("Daily summary:", summary);
  return summary;
};

// Static method to get monthly trends with limit violation tracking
stockTransactionSchema.statics.getMonthlyTrends = async function (months = 6) {
  console.log(`Getting monthly trends for last ${months} months`);

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - months);

  return await this.aggregate([
    {
      $match: {
        transaction_date: { $gte: sixMonthsAgo },
      },
    },
    {
      $group: {
        _id: {
          year: { $year: "$transaction_date" },
          month: { $month: "$transaction_date" },
          type: "$transaction_type",
        },
        total_quantity: { $sum: "$quantity" },
        transaction_count: { $sum: 1 },
        avg_quantity: { $avg: "$quantity" },
        limit_exceeded_count: {
          $sum: { $cond: ["$daily_limit_exceeded", 1, 0] },
        },
      },
    },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        month: "$_id.month",
        type: "$_id.type",
        total_quantity: 1,
        transaction_count: 1,
        avg_quantity: { $round: ["$avg_quantity", 2] },
        limit_exceeded_count: 1,
        date: {
          $dateFromParts: {
            year: "$_id.year",
            month: "$_id.month",
            day: 1,
          },
        },
      },
    },
    { $sort: { date: 1, type: 1 } },
  ]);
};

// Static method to get limit exceeded transactions
stockTransactionSchema.statics.getLimitExceededTransactions = async function (
  options = {},
) {
  console.log("Getting limit exceeded transactions with options:", options);

  const { startDate, endDate, itemId, limit = 100, page = 1 } = options;

  const query = { daily_limit_exceeded: true };
  const skip = (page - 1) * limit;

  if (startDate || endDate) {
    query.transaction_date = {};
    if (startDate) query.transaction_date.$gte = new Date(startDate);
    if (endDate) query.transaction_date.$lte = new Date(endDate);
  }

  if (itemId) {
    query.item_id = mongoose.Types.ObjectId.isValid(itemId)
      ? new mongoose.Types.ObjectId(itemId)
      : itemId;
  }

  const [transactions, total] = await Promise.all([
    this.find(query)
      .populate("item_id", "name category unit daily_limit")
      .sort({ transaction_date: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    this.countDocuments(query),
  ]);

  console.log(`Found ${total} limit exceeded transactions`);

  return {
    transactions,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    },
  };
};

// Static method to get items with most limit violations
stockTransactionSchema.statics.getTopLimitViolators = async function (
  days = 30,
  limit = 10,
) {
  console.log(
    `Getting top limit violators for last ${days} days, limit: ${limit}`,
  );

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return await this.aggregate([
    {
      $match: {
        transaction_date: { $gte: startDate },
        daily_limit_exceeded: true,
      },
    },
    {
      $group: {
        _id: "$item_id",
        violation_count: { $sum: 1 },
        total_quantity: { $sum: "$quantity" },
        total_exceeded: { $sum: "$daily_limit_info.exceeded_by" },
        last_violation: { $max: "$transaction_date" },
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
        item_id: "$_id",
        item_name: "$item.name",
        category: "$item.category",
        unit: "$item.unit",
        daily_limit: "$item.daily_limit",
        violation_count: 1,
        total_quantity_exceeded: 1,
        avg_exceeded_per_violation: {
          $round: [{ $divide: ["$total_exceeded", "$violation_count"] }, 2],
        },
        last_violation: 1,
      },
    },
    { $sort: { violation_count: -1 } },
    { $limit: limit },
  ]);
};

// Static method to get user limit violation summary
stockTransactionSchema.statics.getUserViolationSummary = async function (
  days = 30,
) {
  console.log(`Getting user violation summary for last ${days} days`);

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  return await this.aggregate([
    {
      $match: {
        transaction_date: { $gte: startDate },
        daily_limit_exceeded: true,
      },
    },
    {
      $group: {
        _id: "$user_id",
        violation_count: { $sum: 1 },
        items_affected: { $addToSet: "$item_id" },
        total_quantity: { $sum: "$quantity" },
        first_violation: { $min: "$transaction_date" },
        last_violation: { $max: "$transaction_date" },
      },
    },
    {
      $project: {
        user_id: "$_id",
        violation_count: 1,
        unique_items_affected: { $size: "$items_affected" },
        total_quantity: 1,
        first_violation: 1,
        last_violation: 1,
      },
    },
    { $sort: { violation_count: -1 } },
  ]);
};

// Static method to get daily limit compliance report
stockTransactionSchema.statics.getDailyLimitComplianceReport = async function (
  days = 30,
) {
  console.log(`Getting daily limit compliance report for last ${days} days`);

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  startDate.setHours(0, 0, 0, 0);

  return await this.aggregate([
    {
      $match: {
        transaction_date: { $gte: startDate },
        transaction_type: "OUT",
      },
    },
    {
      $group: {
        _id: {
          date: {
            $dateToString: { format: "%Y-%m-%d", date: "$transaction_date" },
          },
          item_id: "$item_id",
        },
        total_quantity: { $sum: "$quantity" },
        transaction_count: { $sum: 1 },
        limit_exceeded_count: {
          $sum: { $cond: ["$daily_limit_exceeded", 1, 0] },
        },
      },
    },
    {
      $lookup: {
        from: "items",
        localField: "_id.item_id",
        foreignField: "_id",
        as: "item",
      },
    },
    { $unwind: "$item" },
    {
      $match: {
        "item.daily_limit": { $ne: null, $gt: 0 },
      },
    },
    {
      $project: {
        date: "$_id.date",
        item_id: "$_id.item_id",
        item_name: "$item.name",
        daily_limit: "$item.daily_limit",
        total_quantity: 1,
        transaction_count: 1,
        limit_exceeded_count: 1,
        within_limit: {
          $lte: ["$total_quantity", "$item.daily_limit"],
        },
        compliance_percentage: {
          $cond: [
            { $gt: ["$item.daily_limit", 0] },
            {
              $min: [
                100,
                {
                  $multiply: [
                    { $divide: ["$total_quantity", "$item.daily_limit"] },
                    100,
                  ],
                },
              ],
            },
            100,
          ],
        },
      },
    },
    { $sort: { date: -1, compliance_percentage: 1 } },
  ]);
};

const StockTransaction = mongoose.model(
  "StockTransaction",
  stockTransactionSchema,
);

module.exports = StockTransaction;
