// models/Report.js
const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Report name is required"],
      trim: true,
      maxlength: [200, "Report name cannot exceed 200 characters"],
    },
    type: {
      type: String,
      required: [true, "Report type is required"],
      enum: {
        values: ["inventory", "transaction", "loss", "summary", "custom"],
        message:
          "Report type must be inventory, transaction, loss, summary, or custom",
      },
    },
    parameters: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Creator reference is required"],
      validate: {
        validator: async function (value) {
          const User = mongoose.model("User");
          const user = await User.findById(value);
          return user !== null;
        },
        message: "Referenced creator does not exist",
      },
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    format: {
      type: String,
      enum: {
        values: ["json", "csv", "pdf", "excel"],
        message: "Format must be json, csv, pdf, or excel",
      },
      default: "json",
    },
    status: {
      type: String,
      enum: {
        values: ["pending", "generating", "completed", "failed"],
        message: "Status must be pending, generating, completed, or failed",
      },
      default: "pending",
    },
    file_path: {
      type: String,
      trim: true,
    },
    file_size: {
      type: Number,
      min: 0,
    },
    error_message: {
      type: String,
      trim: true,
    },
    scheduled: {
      type: Boolean,
      default: false,
    },
    schedule_config: {
      frequency: {
        type: String,
        enum: ["daily", "weekly", "monthly", "quarterly", null],
      },
      next_run: Date,
      recipients: [
        {
          type: String,
          match: [/^\S+@\S+\.\S+$/, "Please provide a valid email"],
        },
      ],
      last_run: Date,
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    description: {
      type: String,
      trim: true,
      maxlength: [500, "Description cannot exceed 500 characters"],
    },
  },
  {
    timestamps: {
      createdAt: "created_at",
      updatedAt: "generated_at",
    },
  },
);

// Indexes for better query performance
reportSchema.index({ created_by: 1, created_at: -1 });
reportSchema.index({ type: 1, status: 1 });
reportSchema.index({ scheduled: 1, "schedule_config.next_run": 1 });
reportSchema.index({ tags: 1 });
reportSchema.index({ status: 1, created_at: -1 });

// Pre-save middleware
reportSchema.pre("save", function (next) {
  if (this.scheduled && this.schedule_config) {
    // Calculate next run date if not set
    if (!this.schedule_config.next_run) {
      this.schedule_config.next_run = this.calculateNextRun();
    }
  }
  console.log("Pre-saving report:", this.name, "Status:", this.status);
});

// Method to calculate next run date
reportSchema.methods.calculateNextRun = function () {
  if (
    !this.scheduled ||
    !this.schedule_config ||
    !this.schedule_config.frequency
  ) {
    return null;
  }

  const now = new Date();
  const nextRun = new Date(now);

  switch (this.schedule_config.frequency) {
    case "daily":
      nextRun.setDate(now.getDate() + 1);
      nextRun.setHours(0, 0, 0, 0);
      break;
    case "weekly":
      nextRun.setDate(now.getDate() + 7);
      nextRun.setHours(0, 0, 0, 0);
      break;
    case "monthly":
      nextRun.setMonth(now.getMonth() + 1);
      nextRun.setDate(1);
      nextRun.setHours(0, 0, 0, 0);
      break;
    case "quarterly":
      nextRun.setMonth(now.getMonth() + 3);
      nextRun.setDate(1);
      nextRun.setHours(0, 0, 0, 0);
      break;
  }

  return nextRun;
};

// Method to generate inventory report
reportSchema.methods.generateInventoryReport = async function () {
  const Item = mongoose.model("Item");

  const items = await Item.find().sort({ category: 1, name: 1 }).lean();

  // Add stock status
  const itemsWithStatus = items.map((item) => ({
    ...item,
    stock_status:
      item.current_qty <= item.min_qty
        ? "LOW"
        : item.current_qty <= item.min_qty * 2
          ? "WARNING"
          : "OK",
  }));

  // Group by category
  const grouped = itemsWithStatus.reduce((acc, item) => {
    if (!acc[item.category]) {
      acc[item.category] = {
        category: item.category,
        items: [],
        total_items: 0,
        total_quantity: 0,
        low_stock_count: 0,
      };
    }

    acc[item.category].items.push(item);
    acc[item.category].total_items++;
    acc[item.category].total_quantity += item.current_qty;
    if (item.stock_status === "LOW") {
      acc[item.category].low_stock_count++;
    }

    return acc;
  }, {});

  this.data = {
    generated_at: new Date(),
    summary: {
      total_items: items.length,
      total_categories: Object.keys(grouped).length,
      low_stock_items: itemsWithStatus.filter((i) => i.stock_status === "LOW")
        .length,
      out_of_stock_items: itemsWithStatus.filter((i) => i.current_qty === 0)
        .length,
      total_quantity: items.reduce((sum, item) => sum + item.current_qty, 0),
    },
    categories: Object.values(grouped),
    all_items: itemsWithStatus,
  };

  this.status = "completed";
  this.generated_at = new Date();

  return this;
};

// Method to generate transaction report
reportSchema.methods.generateTransactionReport = async function (params = {}) {
  const StockTransaction = mongoose.model("StockTransaction");

  const {
    startDate = new Date(new Date().setDate(new Date().getDate() - 30)),
    endDate = new Date(),
    transactionType,
    limit = 1000,
  } = { ...this.parameters, ...params };

  const query = {
    transaction_date: { $gte: startDate, $lte: endDate },
  };

  if (transactionType) {
    query.transaction_type = transactionType;
  }

  const transactions = await StockTransaction.find(query)
    .populate("item_id", "name category unit")
    .populate("user_id", "full_name username")
    .sort({ transaction_date: -1 })
    .limit(limit)
    .lean();

  // Calculate summary statistics
  const summary = await StockTransaction.aggregate([
    {
      $match: {
        transaction_date: { $gte: startDate, $lte: endDate },
      },
    },
    {
      $group: {
        _id: "$transaction_type",
        total_count: { $sum: 1 },
        total_quantity: { $sum: "$quantity" },
        total_value: { $sum: { $ifNull: ["$total_value", 0] } },
        unique_items: { $addToSet: "$item_id" },
        unique_users: { $addToSet: "$user_id" },
      },
    },
  ]);

  this.data = {
    generated_at: new Date(),
    date_range: { startDate, endDate },
    summary: {
      total_transactions: transactions.length,
      in_count: summary.find((s) => s._id === "IN")?.total_count || 0,
      out_count: summary.find((s) => s._id === "OUT")?.total_count || 0,
      in_quantity: summary.find((s) => s._id === "IN")?.total_quantity || 0,
      out_quantity: summary.find((s) => s._id === "OUT")?.total_quantity || 0,
      unique_items: [...new Set(transactions.map((t) => t.item_id._id))].length,
      unique_users: [...new Set(transactions.map((t) => t.user_id._id))].length,
    },
    transactions,
  };

  this.status = "completed";
  this.generated_at = new Date();

  return this;
};

// Method to generate loss report
reportSchema.methods.generateLossReport = async function (params = {}) {
  const Loss = mongoose.model("Loss");

  const {
    startDate = new Date(new Date().setDate(new Date().getDate() - 30)),
    endDate = new Date(),
    lossType,
    status,
  } = { ...this.parameters, ...params };

  const query = {
    loss_date: { $gte: startDate, $lte: endDate },
  };

  if (lossType) {
    query.loss_type = lossType;
  }

  if (status) {
    query.status = status;
  }

  const losses = await Loss.find(query)
    .populate("item_id", "name category unit")
    .populate("user_id", "full_name username")
    .populate("resolved_by", "full_name username")
    .sort({ loss_date: -1 })
    .lean();

  // Get loss summary by type
  const lossSummary = await Loss.getLossSummary(startDate, endDate);

  // Get most affected items
  const affectedItems = await Loss.getMostAffectedItems();

  this.data = {
    generated_at: new Date(),
    date_range: { startDate, endDate },
    summary: {
      total_losses: losses.length,
      total_quantity: losses.reduce((sum, loss) => sum + loss.quantity, 0),
      total_value: losses.reduce(
        (sum, loss) => sum + (loss.estimated_value || 0),
        0,
      ),
      by_type: lossSummary,
      most_affected_items: affectedItems,
    },
    losses,
  };

  this.status = "completed";
  this.generated_at = new Date();

  return this;
};

// Method to generate report based on type
reportSchema.methods.generate = async function () {
  this.status = "generating";
  await this.save();

  try {
    switch (this.type) {
      case "inventory":
        await this.generateInventoryReport();
        break;
      case "transaction":
        await this.generateTransactionReport();
        break;
      case "loss":
        await this.generateLossReport();
        break;
      case "summary":
        await this.generateSummaryReport();
        break;
      case "custom":
        // Custom report logic would go here
        this.status = "completed";
        break;
    }

    await this.save();
    return this;
  } catch (error) {
    this.status = "failed";
    this.error_message = error.message;
    await this.save();
    throw error;
  }
};

// Method to generate summary report
reportSchema.methods.generateSummaryReport = async function () {
  const Item = mongoose.model("Item");
  const StockTransaction = mongoose.model("StockTransaction");
  const Loss = mongoose.model("Loss");
  const User = mongoose.model("User");

  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 30);

  // Get inventory summary
  const inventorySummary = await Item.getInventorySummary();

  // Get transaction summary
  const transactionSummary = await StockTransaction.aggregate([
    {
      $match: {
        transaction_date: { $gte: startDate, $lte: endDate },
      },
    },
    {
      $group: {
        _id: null,
        total_in: {
          $sum: {
            $cond: [{ $eq: ["$transaction_type", "IN"] }, "$quantity", 0],
          },
        },
        total_out: {
          $sum: {
            $cond: [{ $eq: ["$transaction_type", "OUT"] }, "$quantity", 0],
          },
        },
        in_count: {
          $sum: {
            $cond: [{ $eq: ["$transaction_type", "IN"] }, 1, 0],
          },
        },
        out_count: {
          $sum: {
            $cond: [{ $eq: ["$transaction_type", "OUT"] }, 1, 0],
          },
        },
      },
    },
  ]);

  // Get loss summary
  const lossSummary = await Loss.getLossSummary(startDate, endDate);

  // Get user stats
  const userStats = await User.aggregate([
    {
      $group: {
        _id: "$role",
        count: { $sum: 1 },
        active: {
          $sum: { $cond: ["$is_active", 1, 0] },
        },
      },
    },
  ]);

  // Get low stock items
  const lowStockItems = await Item.findLowStock()
    .select("name category current_qty min_qty unit")
    .limit(10)
    .lean();

  this.data = {
    generated_at: new Date(),
    date_range: { startDate, endDate },
    inventory: {
      by_category: inventorySummary,
      low_stock_items: lowStockItems,
      low_stock_count: lowStockItems.length,
    },
    transactions: {
      total_in: transactionSummary[0]?.total_in || 0,
      total_out: transactionSummary[0]?.total_out || 0,
      in_count: transactionSummary[0]?.in_count || 0,
      out_count: transactionSummary[0]?.out_count || 0,
    },
    losses: {
      total_count: lossSummary.reduce((sum, l) => sum + l.total_count, 0),
      total_quantity: lossSummary.reduce((sum, l) => sum + l.total_quantity, 0),
      by_type: lossSummary,
    },
    users: userStats,
  };

  this.status = "completed";
  this.generated_at = new Date();

  return this;
};

// Static method to get scheduled reports
reportSchema.statics.getScheduledReports = function () {
  return this.find({
    scheduled: true,
    status: { $ne: "failed" },
    "schedule_config.next_run": { $lte: new Date() },
  }).populate("created_by", "full_name email");
};

// Static method to get recent reports by user
reportSchema.statics.getRecentByUser = function (userId, limit = 10) {
  return this.find({ created_by: userId })
    .sort({ created_at: -1 })
    .limit(limit)
    .select("name type status created_at");
};

// Static method to get report statistics
reportSchema.statics.getReportStats = async function () {
  return await this.aggregate([
    {
      $group: {
        _id: {
          type: "$type",
          status: "$status",
        },
        count: { $sum: 1 },
      },
    },
    {
      $group: {
        _id: "$_id.type",
        statuses: {
          $push: {
            status: "$_id.status",
            count: "$count",
          },
        },
        total: { $sum: "$count" },
      },
    },
  ]);
};

const Report = mongoose.model("Report", reportSchema);

module.exports = Report;
