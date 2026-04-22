// services/reports.service.js - MongoDB Version
const { Item, StockTransaction, Loss, User } = require("../models");
const mongoose = require("mongoose");

class ReportsService {
  /**
   * Stock Level Report - Enhanced with MongoDB aggregation
   */
  async getStockLevelReport(criteria = {}) {
    try {
      const { category, status, min_qty, max_qty } = criteria;

      // Build match stage
      const matchStage = {};

      if (category) {
        matchStage.category = category;
      }

      if (min_qty || max_qty) {
        matchStage.current_qty = {};
        if (min_qty) matchStage.current_qty.$gte = parseInt(min_qty);
        if (max_qty) matchStage.current_qty.$lte = parseInt(max_qty);
      }

      // Get items with additional data using aggregation
      const items = await Item.aggregate([
        { $match: matchStage },
        {
          $lookup: {
            from: "stocktransactions",
            let: { itemId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ["$item_id", "$$itemId"] },
                  transaction_date: {
                    $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                  },
                },
              },
              {
                $group: {
                  _id: "$transaction_type",
                  total: { $sum: "$quantity" },
                },
              },
            ],
            as: "monthly_stats",
          },
        },
        {
          $lookup: {
            from: "losses",
            let: { itemId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ["$item_id", "$$itemId"] },
                  loss_date: {
                    $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                  },
                },
              },
              {
                $group: {
                  _id: null,
                  total: { $sum: "$quantity" },
                },
              },
            ],
            as: "monthly_losses",
          },
        },
        {
          $lookup: {
            from: "stocktransactions",
            let: { itemId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ["$item_id", "$$itemId"] },
                },
              },
              { $sort: { transaction_date: -1 } },
              { $limit: 1 },
              { $project: { transaction_date: 1 } },
            ],
            as: "last_transaction",
          },
        },
        {
          $addFields: {
            monthly_incoming: {
              $ifNull: [
                {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: {
                          $filter: {
                            input: "$monthly_stats",
                            cond: { $eq: ["$$this._id", "IN"] },
                          },
                        },
                        as: "stat",
                        in: "$$stat.total",
                      },
                    },
                    0,
                  ],
                },
                0,
              ],
            },
            monthly_outgoing: {
              $ifNull: [
                {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: {
                          $filter: {
                            input: "$monthly_stats",
                            cond: { $eq: ["$$this._id", "OUT"] },
                          },
                        },
                        as: "stat",
                        in: "$$stat.total",
                      },
                    },
                    0,
                  ],
                },
                0,
              ],
            },
            monthly_losses: {
              $ifNull: [{ $arrayElemAt: ["$monthly_losses.total", 0] }, 0],
            },
            last_transaction_date: {
              $ifNull: [
                { $arrayElemAt: ["$last_transaction.transaction_date", 0] },
                null,
              ],
            },
          },
        },
        {
          $addFields: {
            stock_status: {
              $cond: [
                { $lte: ["$current_qty", "$min_qty"] },
                "LOW",
                {
                  $cond: [
                    {
                      $lte: ["$current_qty", { $multiply: ["$min_qty", 1.5] }],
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
            turnover_rate: {
              $cond: [
                { $gt: ["$current_qty", 0] },
                {
                  $round: [
                    {
                      $multiply: [
                        { $divide: ["$monthly_outgoing", "$current_qty"] },
                        100,
                      ],
                    },
                    2,
                  ],
                },
                0,
              ],
            },
            daily_limit_percentage: {
              $cond: [
                {
                  $and: [
                    { $ne: ["$daily_limit", null] },
                    { $gt: ["$daily_limit", 0] },
                  ],
                },
                {
                  $round: [
                    {
                      $multiply: [
                        { $divide: ["$current_qty", "$daily_limit"] },
                        100,
                      ],
                    },
                    2,
                  ],
                },
                0,
              ],
            },
            safety_stock: { $subtract: ["$current_qty", "$min_qty"] },
          },
        },
        {
          $project: {
            name: 1,
            category: 1,
            current_qty: 1,
            unit: 1,
            min_qty: 1,
            daily_limit: 1,
            last_updated: 1,
            created_at: 1,
            stock_status: 1,
            turnover_rate: 1,
            monthly_incoming: 1,
            monthly_outgoing: 1,
            monthly_losses: 1,
            last_transaction_date: 1,
            daily_limit_percentage: 1,
            safety_stock: 1,
          },
        },
        { $sort: { category: 1, name: 1 } },
      ]);

      // Apply status filter if specified
      let filteredItems = items;
      if (status) {
        if (status === "LOW") {
          filteredItems = items.filter((item) => item.stock_status === "LOW");
        } else if (status === "WARNING") {
          filteredItems = items.filter(
            (item) => item.stock_status === "WARNING",
          );
        } else if (status === "HIGH") {
          filteredItems = items.filter((item) => item.stock_status === "HIGH");
        } else if (status === "OUT_OF_STOCK") {
          filteredItems = items.filter((item) => item.current_qty === 0);
        } else if (status === "OK") {
          filteredItems = items.filter(
            (item) =>
              item.stock_status === "OK" ||
              (item.stock_status !== "LOW" &&
                item.stock_status !== "WARNING" &&
                item.stock_status !== "HIGH"),
          );
        }
      }

      // Generate summary statistics
      const summary = {
        total_items: filteredItems.length,
        total_quantity: filteredItems.reduce(
          (sum, item) => sum + item.current_qty,
          0,
        ),
        low_stock_count: filteredItems.filter(
          (item) => item.stock_status === "LOW",
        ).length,
        warning_stock_count: filteredItems.filter(
          (item) => item.stock_status === "WARNING",
        ).length,
        high_stock_count: filteredItems.filter(
          (item) => item.stock_status === "HIGH",
        ).length,
        ok_stock_count: filteredItems.filter(
          (item) => item.stock_status === "OK",
        ).length,
        categories: {},
      };

      // Category-wise summary
      filteredItems.forEach((item) => {
        if (!summary.categories[item.category]) {
          summary.categories[item.category] = {
            count: 0,
            total_quantity: 0,
            low_stock: 0,
            warning_stock: 0,
            high_stock: 0,
          };
        }
        summary.categories[item.category].count++;
        summary.categories[item.category].total_quantity += item.current_qty;
        if (item.stock_status === "LOW")
          summary.categories[item.category].low_stock++;
        if (item.stock_status === "WARNING")
          summary.categories[item.category].warning_stock++;
        if (item.stock_status === "HIGH")
          summary.categories[item.category].high_stock++;
      });

      return {
        success: true,
        summary,
        items: filteredItems,
        report_generated: new Date().toISOString(),
        criteria_applied: criteria,
      };
    } catch (error) {
      console.error("❌ Error in getStockLevelReport:", error.message);
      throw error;
    }
  }

  /**
   * Stock Movement Report - Enhanced with MongoDB aggregation
   */
  async getStockMovementReport(filters = {}) {
    try {
      const {
        item_id,
        category,
        type,
        start_date,
        end_date,
        limit = 1000,
      } = filters;

      const matchStage = {};

      // Build match stage
      if (item_id) {
        if (!mongoose.Types.ObjectId.isValid(item_id)) {
          throw new Error("Invalid item ID format");
        }
        matchStage.item_id = mongoose.Types.ObjectId(item_id);
      }

      if (type) {
        if (!["IN", "OUT"].includes(type.toUpperCase())) {
          throw new Error("Invalid transaction type");
        }
        matchStage.transaction_type = type.toUpperCase();
      }

      if (start_date || end_date) {
        matchStage.transaction_date = {};
        if (start_date) {
          matchStage.transaction_date.$gte = new Date(start_date);
        }
        if (end_date) {
          const endDate = new Date(end_date);
          endDate.setHours(23, 59, 59, 999);
          matchStage.transaction_date.$lte = endDate;
        }
      }

      // Get transactions with populated data
      const transactions = await StockTransaction.aggregate([
        { $match: matchStage },
        {
          $lookup: {
            from: "items",
            localField: "item_id",
            foreignField: "_id",
            as: "item",
          },
        },
        { $unwind: { path: "$item", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "users",
            localField: "user_id",
            foreignField: "_id",
            as: "user",
          },
        },
        { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
        {
          $match: category ? { "item.category": category } : {},
        },
        {
          $project: {
            id: "$_id",
            item_id: "$item._id",
            item_name: "$item.name",
            category: "$item.category",
            unit: "$item.unit",
            item_current_qty: "$item.current_qty",
            transaction_type: 1,
            quantity: 1,
            reason: 1,
            notes: 1,
            transaction_date: 1,
            user_id: "$user._id",
            user_name: "$user.full_name",
            user_role: "$user.role",
            user_email: "$user.email",
            transaction_type_label: {
              $cond: [
                { $eq: ["$transaction_type", "IN"] },
                "Stock In",
                "Stock Out",
              ],
            },
          },
        },
        { $sort: { transaction_date: -1 } },
        { $limit: parseInt(limit) },
      ]);

      // Generate summary statistics
      const summary = {
        total_transactions: transactions.length,
        total_in: transactions
          .filter((t) => t.transaction_type === "IN")
          .reduce((sum, t) => sum + t.quantity, 0),
        total_out: transactions
          .filter((t) => t.transaction_type === "OUT")
          .reduce((sum, t) => sum + t.quantity, 0),
        unique_items: [
          ...new Set(transactions.map((t) => t.item_id?.toString())),
        ].filter(Boolean).length,
        unique_users: [
          ...new Set(transactions.map((t) => t.user_id?.toString())),
        ].filter(Boolean).length,
        transactions_by_type: {},
        transactions_by_category: {},
      };

      // Type-wise summary
      transactions.forEach((transaction) => {
        const type = transaction.transaction_type;
        if (!summary.transactions_by_type[type]) {
          summary.transactions_by_type[type] = { count: 0, quantity: 0 };
        }
        summary.transactions_by_type[type].count++;
        summary.transactions_by_type[type].quantity += transaction.quantity;

        const category = transaction.category;
        if (category) {
          if (!summary.transactions_by_category[category]) {
            summary.transactions_by_category[category] = {
              count: 0,
              quantity: 0,
            };
          }
          summary.transactions_by_category[category].count++;
          summary.transactions_by_category[category].quantity +=
            transaction.quantity;
        }
      });

      return {
        success: true,
        summary,
        transactions,
        report_generated: new Date().toISOString(),
        filters_applied: filters,
      };
    } catch (error) {
      console.error("❌ Error in getStockMovementReport:", error.message);
      throw error;
    }
  }

  /**
   * Loss Analysis Report - Enhanced with MongoDB aggregation
   */
  async getLossAnalysisReport(filters = {}) {
    try {
      const {
        item_id,
        category,
        loss_type,
        start_date,
        end_date,
        limit = 500,
      } = filters;

      const matchStage = {};

      // Build match stage
      if (item_id) {
        if (!mongoose.Types.ObjectId.isValid(item_id)) {
          throw new Error("Invalid item ID format");
        }
        matchStage.item_id = mongoose.Types.ObjectId(item_id);
      }

      if (loss_type) {
        matchStage.loss_type = loss_type;
      }

      if (start_date || end_date) {
        matchStage.loss_date = {};
        if (start_date) {
          matchStage.loss_date.$gte = new Date(start_date);
        }
        if (end_date) {
          const endDate = new Date(end_date);
          endDate.setHours(23, 59, 59, 999);
          matchStage.loss_date.$lte = endDate;
        }
      }

      // Get losses with populated data
      const losses = await Loss.aggregate([
        { $match: matchStage },
        {
          $lookup: {
            from: "items",
            localField: "item_id",
            foreignField: "_id",
            as: "item",
          },
        },
        { $unwind: { path: "$item", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "users",
            localField: "user_id",
            foreignField: "_id",
            as: "user",
          },
        },
        { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
        {
          $match: category ? { "item.category": category } : {},
        },
        {
          $project: {
            id: "$_id",
            item_id: "$item._id",
            item_name: "$item.name",
            category: "$item.category",
            unit: "$item.unit",
            item_current_qty: "$item.current_qty",
            loss_type: 1,
            quantity: 1,
            description: 1,
            loss_date: 1,
            status: 1,
            estimated_value: 1,
            reported_by: "$user.full_name",
            reporter_role: "$user.role",
            reporter_email: "$user.email",
            loss_type_label: {
              $switch: {
                branches: [
                  { case: { $eq: ["$loss_type", "stolen"] }, then: "Stolen" },
                  { case: { $eq: ["$loss_type", "damaged"] }, then: "Damaged" },
                  { case: { $eq: ["$loss_type", "expired"] }, then: "Expired" },
                ],
                default: "Unknown",
              },
            },
          },
        },
        { $sort: { loss_date: -1 } },
        { $limit: parseInt(limit) },
      ]);

      // Generate summary statistics
      const summary = {
        total_losses: losses.length,
        total_quantity: losses.reduce((sum, loss) => sum + loss.quantity, 0),
        total_value: losses.reduce(
          (sum, loss) => sum + (loss.estimated_value || 0),
          0,
        ),
        by_loss_type: {},
        by_category: {},
        losses_by_day: {},
      };

      losses.forEach((loss) => {
        // By loss type
        if (!summary.by_loss_type[loss.loss_type]) {
          summary.by_loss_type[loss.loss_type] = {
            count: 0,
            quantity: 0,
            value: 0,
          };
        }
        summary.by_loss_type[loss.loss_type].count++;
        summary.by_loss_type[loss.loss_type].quantity += loss.quantity;
        summary.by_loss_type[loss.loss_type].value += loss.estimated_value || 0;

        // By category
        if (loss.category) {
          if (!summary.by_category[loss.category]) {
            summary.by_category[loss.category] = {
              count: 0,
              quantity: 0,
              value: 0,
            };
          }
          summary.by_category[loss.category].count++;
          summary.by_category[loss.category].quantity += loss.quantity;
          summary.by_category[loss.category].value += loss.estimated_value || 0;
        }

        // By day
        const day = loss.loss_date.toISOString().split("T")[0];
        if (!summary.losses_by_day[day]) {
          summary.losses_by_day[day] = {
            count: 0,
            quantity: 0,
            value: 0,
          };
        }
        summary.losses_by_day[day].count++;
        summary.losses_by_day[day].quantity += loss.quantity;
        summary.losses_by_day[day].value += loss.estimated_value || 0;
      });

      return {
        success: true,
        summary,
        losses,
        report_generated: new Date().toISOString(),
        filters_applied: filters,
      };
    } catch (error) {
      console.error("❌ Error in getLossAnalysisReport:", error.message);
      throw error;
    }
  }

  /**
   * Item Performance Report - Enhanced with MongoDB aggregation
   */
  async getItemPerformanceReport(filters = {}) {
    try {
      const { category, period = "30", limit = 100 } = filters;
      const daysAgo = parseInt(period);
      const startDate = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);

      const matchStage = category ? { category } : {};

      const items = await Item.aggregate([
        { $match: matchStage },
        {
          $lookup: {
            from: "stocktransactions",
            let: { itemId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ["$item_id", "$$itemId"] },
                  transaction_date: { $gte: startDate },
                },
              },
              {
                $group: {
                  _id: "$transaction_type",
                  total: { $sum: "$quantity" },
                  count: { $sum: 1 },
                  avg_quantity: { $avg: "$quantity" },
                },
              },
            ],
            as: "period_stats",
          },
        },
        {
          $lookup: {
            from: "losses",
            let: { itemId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ["$item_id", "$$itemId"] },
                  loss_date: { $gte: startDate },
                },
              },
              {
                $group: {
                  _id: null,
                  total: { $sum: "$quantity" },
                  count: { $sum: 1 },
                },
              },
            ],
            as: "period_losses",
          },
        },
        {
          $lookup: {
            from: "stocktransactions",
            let: { itemId: "$_id" },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: ["$item_id", "$$itemId"] },
                },
              },
              { $sort: { transaction_date: -1 } },
              { $limit: 1 },
              { $project: { transaction_date: 1 } },
            ],
            as: "last_transaction",
          },
        },
        {
          $addFields: {
            total_incoming: {
              $ifNull: [
                {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: {
                          $filter: {
                            input: "$period_stats",
                            cond: { $eq: ["$$this._id", "IN"] },
                          },
                        },
                        as: "stat",
                        in: "$$stat.total",
                      },
                    },
                    0,
                  ],
                },
                0,
              ],
            },
            total_outgoing: {
              $ifNull: [
                {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: {
                          $filter: {
                            input: "$period_stats",
                            cond: { $eq: ["$$this._id", "OUT"] },
                          },
                        },
                        as: "stat",
                        in: "$$stat.total",
                      },
                    },
                    0,
                  ],
                },
                0,
              ],
            },
            transaction_count: {
              $sum: {
                $map: {
                  input: "$period_stats",
                  as: "stat",
                  in: "$$stat.count",
                },
              },
            },
            avg_outgoing_per_transaction: {
              $ifNull: [
                {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: {
                          $filter: {
                            input: "$period_stats",
                            cond: { $eq: ["$$this._id", "OUT"] },
                          },
                        },
                        as: "stat",
                        in: "$$stat.avg_quantity",
                      },
                    },
                    0,
                  ],
                },
                0,
              ],
            },
            total_losses: {
              $ifNull: [{ $arrayElemAt: ["$period_losses.total", 0] }, 0],
            },
            loss_count: {
              $ifNull: [{ $arrayElemAt: ["$period_losses.count", 0] }, 0],
            },
            last_transaction_date: {
              $ifNull: [
                { $arrayElemAt: ["$last_transaction.transaction_date", 0] },
                null,
              ],
            },
          },
        },
        {
          $addFields: {
            turnover_rate_percentage: {
              $cond: [
                { $gt: ["$current_qty", 0] },
                {
                  $round: [
                    {
                      $multiply: [
                        { $divide: ["$total_outgoing", "$current_qty"] },
                        100,
                      ],
                    },
                    2,
                  ],
                },
                0,
              ],
            },
            days_of_supply: {
              $cond: [
                { $gt: ["$total_outgoing", 0] },
                {
                  $round: [
                    {
                      $divide: [
                        "$current_qty",
                        { $divide: ["$total_outgoing", daysAgo] },
                      ],
                    },
                    2,
                  ],
                },
                0,
              ],
            },
            net_change: {
              $subtract: [
                { $subtract: ["$total_incoming", "$total_outgoing"] },
                "$total_losses",
              ],
            },
            safety_stock: { $subtract: ["$current_qty", "$min_qty"] },
            demand_level: {
              $cond: [
                {
                  $gt: [
                    "$total_outgoing",
                    { $multiply: ["$current_qty", 0.5] },
                  ],
                },
                "HIGH",
                {
                  $cond: [
                    {
                      $gt: [
                        "$total_outgoing",
                        { $multiply: ["$current_qty", 0.2] },
                      ],
                    },
                    "MEDIUM",
                    "LOW",
                  ],
                },
              ],
            },
          },
        },
        {
          $project: {
            name: 1,
            category: 1,
            current_qty: 1,
            unit: 1,
            min_qty: 1,
            daily_limit: 1,
            last_updated: 1,
            total_incoming: 1,
            total_outgoing: 1,
            total_losses: 1,
            loss_count: 1,
            transaction_count: 1,
            last_transaction_date: 1,
            avg_outgoing_per_transaction: {
              $round: ["$avg_outgoing_per_transaction", 2],
            },
            turnover_rate_percentage: 1,
            days_of_supply: 1,
            demand_level: 1,
            net_change: 1,
            safety_stock: 1,
          },
        },
        { $sort: { turnover_rate_percentage: -1 } },
        { $limit: parseInt(limit) },
      ]);

      // Generate summary statistics
      const summary = {
        total_items: items.length,
        avg_turnover_rate:
          items.length > 0
            ? items.reduce(
                (sum, item) => sum + item.turnover_rate_percentage,
                0,
              ) / items.length
            : 0,
        avg_days_of_supply:
          items.length > 0
            ? items.reduce((sum, item) => sum + item.days_of_supply, 0) /
              items.length
            : 0,
        total_incoming: items.reduce(
          (sum, item) => sum + item.total_incoming,
          0,
        ),
        total_outgoing: items.reduce(
          (sum, item) => sum + item.total_outgoing,
          0,
        ),
        total_losses: items.reduce((sum, item) => sum + item.total_losses, 0),
        performance_metrics: {
          high_turnover: items.filter(
            (item) => item.turnover_rate_percentage > 50,
          ).length,
          medium_turnover: items.filter(
            (item) =>
              item.turnover_rate_percentage >= 20 &&
              item.turnover_rate_percentage <= 50,
          ).length,
          low_turnover: items.filter(
            (item) => item.turnover_rate_percentage < 20,
          ).length,
        },
      };

      const top_performers = [...items]
        .sort((a, b) => b.turnover_rate_percentage - a.turnover_rate_percentage)
        .slice(0, 5);

      const low_performers = [...items]
        .sort((a, b) => a.turnover_rate_percentage - b.turnover_rate_percentage)
        .slice(0, 5);

      return {
        success: true,
        summary,
        items,
        top_performers,
        low_performers,
        period_days: daysAgo,
        report_generated: new Date().toISOString(),
        filters_applied: filters,
      };
    } catch (error) {
      console.error("❌ Error in getItemPerformanceReport:", error.message);
      throw error;
    }
  }

  /**
   * Dashboard Report - Comprehensive overview
   */
  async getDashboardReport() {
    try {
      console.log("📊 Generating comprehensive dashboard report...");

      // Get current date boundaries
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const startOfMonth = new Date(today);
      startOfMonth.setDate(1);

      // Run all aggregations in parallel
      const [
        alerts,
        recentTransactions,
        recentLosses,
        categoryDistribution,
        overallStats,
        todayActivity,
        monthlyActivity,
        userStats,
      ] = await Promise.all([
        // Alerts (low stock items)
        Item.aggregate([
          {
            $match: {
              $expr: { $lte: ["$current_qty", "$min_qty"] },
            },
          },
          {
            $addFields: {
              stock_status: "LOW",
              required_quantity: { $subtract: ["$min_qty", "$current_qty"] },
            },
          },
          {
            $project: {
              name: 1,
              category: 1,
              current_qty: 1,
              unit: 1,
              min_qty: 1,
              stock_status: 1,
              required_quantity: 1,
            },
          },
          { $sort: { category: 1, name: 1 } },
          { $limit: 10 },
        ]),

        // Recent transactions
        StockTransaction.find()
          .populate("item_id", "name category")
          .populate("user_id", "full_name")
          .sort({ transaction_date: -1 })
          .limit(15)
          .lean(),

        // Recent losses
        Loss.find()
          .populate("item_id", "name category")
          .populate("user_id", "full_name")
          .sort({ loss_date: -1 })
          .limit(10)
          .lean(),

        // Category distribution
        Item.aggregate([
          {
            $group: {
              _id: "$category",
              count: { $sum: 1 },
              total_quantity: { $sum: "$current_qty" },
            },
          },
          { $sort: { count: -1 } },
        ]),

        // Overall statistics
        Item.aggregate([
          {
            $group: {
              _id: null,
              total_items: { $sum: 1 },
              total_quantity: { $sum: "$current_qty" },
              low_stock_items: {
                $sum: {
                  $cond: [{ $lte: ["$current_qty", "$min_qty"] }, 1, 0],
                },
              },
              out_of_stock_items: {
                $sum: {
                  $cond: [{ $eq: ["$current_qty", 0] }, 1, 0],
                },
              },
            },
          },
        ]),

        // Today's activity
        StockTransaction.aggregate([
          {
            $match: {
              transaction_date: { $gte: today },
            },
          },
          {
            $group: {
              _id: null,
              today_transactions: { $sum: 1 },
              today_in: {
                $sum: {
                  $cond: [{ $eq: ["$transaction_type", "IN"] }, "$quantity", 0],
                },
              },
              today_out: {
                $sum: {
                  $cond: [
                    { $eq: ["$transaction_type", "OUT"] },
                    "$quantity",
                    0,
                  ],
                },
              },
            },
          },
        ]),

        // Monthly activity
        StockTransaction.aggregate([
          {
            $match: {
              transaction_date: { $gte: startOfMonth },
            },
          },
          {
            $group: {
              _id: null,
              monthly_transactions: { $sum: 1 },
              monthly_in: {
                $sum: {
                  $cond: [{ $eq: ["$transaction_type", "IN"] }, "$quantity", 0],
                },
              },
              monthly_out: {
                $sum: {
                  $cond: [
                    { $eq: ["$transaction_type", "OUT"] },
                    "$quantity",
                    0,
                  ],
                },
              },
            },
          },
        ]),

        // User statistics
        User.aggregate([
          {
            $group: {
              _id: "$role",
              count: { $sum: 1 },
              active: {
                $sum: { $cond: ["$is_active", 1, 0] },
              },
            },
          },
        ]),
      ]);

      const kpis = {
        total_items: overallStats[0]?.total_items || 0,
        total_quantity: overallStats[0]?.total_quantity || 0,
        low_stock_items: overallStats[0]?.low_stock_items || 0,
        out_of_stock_items: overallStats[0]?.out_of_stock_items || 0,
        today_transactions: todayActivity[0]?.today_transactions || 0,
        today_stock_in: todayActivity[0]?.today_in || 0,
        today_stock_out: todayActivity[0]?.today_out || 0,
        monthly_transactions: monthlyActivity[0]?.monthly_transactions || 0,
        monthly_stock_in: monthlyActivity[0]?.monthly_in || 0,
        monthly_stock_out: monthlyActivity[0]?.monthly_out || 0,
        total_losses: recentLosses.length,
      };

      const category_distribution = {};
      categoryDistribution.forEach((row) => {
        category_distribution[row._id] = {
          count: row.count,
          total_quantity: row.total_quantity,
          percentage: Math.round((row.count / kpis.total_items) * 100),
        };
      });

      const user_distribution = {};
      userStats.forEach((row) => {
        user_distribution[row._id] = {
          total: row.count,
          active: row.active,
        };
      });

      return {
        success: true,
        report_date: new Date().toISOString(),
        kpis,
        category_distribution,
        user_distribution,
        recent_alerts: alerts,
        recent_transactions: recentTransactions.map((t) => ({
          id: t._id,
          transaction_date: t.transaction_date,
          item_name: t.item_id?.name || "Unknown",
          category: t.item_id?.category || "Unknown",
          transaction_type: t.transaction_type,
          quantity: t.quantity,
          reason: t.reason,
          user_name: t.user_id?.full_name || "Unknown",
        })),
        recent_losses: recentLosses.map((l) => ({
          id: l._id,
          loss_date: l.loss_date,
          item_name: l.item_id?.name || "Unknown",
          category: l.item_id?.category || "Unknown",
          loss_type: l.loss_type,
          quantity: l.quantity,
          description: l.description,
          reported_by: l.user_id?.full_name || "Unknown",
        })),
        system_status: "operational",
      };
    } catch (error) {
      console.error(
        "❌ Error generating comprehensive dashboard:",
        error.message,
      );
      throw error;
    }
  }

  /**
   * Export Data for Reports - Simplified
   */
  async exportReportData(reportType, filters = {}) {
    console.log(`📤 Exporting ${reportType} report with filters:`, filters);

    try {
      let result;

      switch (reportType) {
        case "stock_level":
        case "stock-level":
          result = await this.getStockLevelReport(filters);
          break;
        case "stock_movement":
        case "stock-movement":
          result = await this.getStockMovementReport(filters);
          break;
        case "loss_analysis":
        case "loss-analysis":
          result = await this.getLossAnalysisReport(filters);
          break;
        case "item_performance":
        case "item-performance":
          result = await this.getItemPerformanceReport(filters);
          break;
        case "dashboard":
          result = await this.getDashboardReport();
          break;
        default:
          throw new Error(`Invalid report type: ${reportType}`);
      }

      return {
        ...result,
        export_format: "json",
        export_timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.error(`❌ Error exporting ${reportType} report:`, error.message);
      throw error;
    }
  }

  /**
   * Generate CSV from report data
   */
  async generateCSV(reportType, filters = {}) {
    try {
      const reportData = await this.exportReportData(reportType, filters);

      // Convert to CSV format based on report type
      let csvRows = [];
      let headers = [];

      if (reportType.includes("stock-level")) {
        headers = [
          "Item Name",
          "Category",
          "Current Quantity",
          "Unit",
          "Min Quantity",
          "Stock Status",
          "Last Updated",
        ];
        csvRows.push(headers.join(","));

        reportData.items.forEach((item) => {
          const row = [
            `"${item.name}"`,
            item.category,
            item.current_qty,
            `"${item.unit}"`,
            item.min_qty,
            item.stock_status,
            new Date(item.last_updated).toLocaleDateString(),
          ];
          csvRows.push(row.join(","));
        });
      } else if (reportType.includes("stock-movement")) {
        headers = [
          "Date",
          "Item",
          "Category",
          "Type",
          "Quantity",
          "Reason",
          "User",
        ];
        csvRows.push(headers.join(","));

        reportData.transactions.forEach((t) => {
          const row = [
            new Date(t.transaction_date).toLocaleDateString(),
            `"${t.item_name}"`,
            t.category || "",
            t.transaction_type,
            t.quantity,
            `"${t.reason || ""}"`,
            `"${t.user_name || ""}"`,
          ];
          csvRows.push(row.join(","));
        });
      } else if (reportType.includes("loss-analysis")) {
        headers = [
          "Date",
          "Item",
          "Category",
          "Loss Type",
          "Quantity",
          "Description",
          "Reported By",
        ];
        csvRows.push(headers.join(","));

        reportData.losses.forEach((l) => {
          const row = [
            new Date(l.loss_date).toLocaleDateString(),
            `"${l.item_name}"`,
            l.category || "",
            l.loss_type_label || l.loss_type,
            l.quantity,
            `"${l.description || ""}"`,
            `"${l.reported_by || ""}"`,
          ];
          csvRows.push(row.join(","));
        });
      }

      return csvRows.join("\n");
    } catch (error) {
      console.error("❌ Error generating CSV:", error.message);
      throw error;
    }
  }
}

module.exports = new ReportsService();
