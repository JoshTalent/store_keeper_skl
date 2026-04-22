// services/losses.service.js - MongoDB Version (No Transactions)
const { Loss, Item, User } = require("../models");
const mongoose = require("mongoose");

/**
 * Report a loss (stolen, damaged, expired) - Without Transactions
 * ALWAYS deducts stock immediately when loss is reported
 */
const reportLoss = async (
  itemId,
  quantity,
  lossType,
  description,
  userId,
  options = {},
) => {
  try {
    // Validate item ID
    if (!itemId || !mongoose.Types.ObjectId.isValid(itemId)) {
      throw new Error("Invalid item ID format");
    }

    // Check if item exists
    const item = await Item.findById(itemId);
    if (!item) {
      throw new Error("Item not found");
    }

    // Validate quantity
    const lossQuantity = parseInt(quantity);
    if (isNaN(lossQuantity) || lossQuantity <= 0) {
      throw new Error("Quantity must be a positive number");
    }

    // Check if enough stock is available
    if (item.current_qty < lossQuantity) {
      throw new Error(
        `Insufficient stock. Available: ${item.current_qty} ${item.unit}`,
      );
    }

    // Validate loss type
    const validLossTypes = ["stolen", "damaged", "expired"];
    if (!validLossTypes.includes(lossType)) {
      throw new Error(
        `Invalid loss type. Must be one of: ${validLossTypes.join(", ")}`,
      );
    }

    // Validate description
    if (!description || description.trim().length < 3) {
      throw new Error("Description must be at least 3 characters long");
    }

    // Use provided userId or default to system
    const effectiveUserId = userId || "system";

    // Store previous quantity for response
    const previousStock = item.current_qty;

    // Create loss record
    const loss = new Loss({
      item_id: itemId,
      user_id: effectiveUserId,
      loss_type: lossType,
      quantity: lossQuantity,
      description: description,
      estimated_value: options.estimated_value || null,
      reported_to: options.reported_to || null,
      status: options.status || "pending",
      action_taken: options.action_taken || null,
      quantity_deducted: true, // Mark as deducted immediately
    });

    await loss.save();

    // ALWAYS deduct item quantity when a loss is reported (regardless of status)
    item.current_qty -= lossQuantity;
    item.last_updated = new Date();
    await item.save();

    console.log(
      `✅ Stock deducted for loss: ${item.name} from ${previousStock} to ${item.current_qty} (Loss: ${lossQuantity} ${item.unit})`,
    );

    // Get user name if available (for non-system users)
    let userName = "System";
    let userEmail = null;
    if (
      effectiveUserId !== "system" &&
      mongoose.Types.ObjectId.isValid(effectiveUserId)
    ) {
      try {
        const user = await User.findById(effectiveUserId);
        if (user) {
          userName = user.full_name || user.username;
          userEmail = user.email;
        }
      } catch (err) {
        console.log("User not found in database, using ID as identifier");
      }
    }

    // Get populated loss details
    const populatedLoss = await Loss.findById(loss._id).populate(
      "item_id",
      "name category unit current_qty min_qty",
    );

    return {
      success: true,
      message: `Loss reported and ${lossQuantity} ${item.unit} deducted from stock`,
      loss: {
        id: populatedLoss._id,
        item_id: populatedLoss.item_id._id,
        item_name: populatedLoss.item_id.name,
        category: populatedLoss.item_id.category,
        unit: populatedLoss.item_id.unit,
        previous_stock: previousStock,
        current_stock: populatedLoss.item_id.current_qty,
        min_qty: populatedLoss.item_id.min_qty,
        loss_type: populatedLoss.loss_type,
        loss_type_label: getLossTypeLabel(populatedLoss.loss_type),
        quantity: populatedLoss.quantity,
        description: populatedLoss.description,
        loss_date: populatedLoss.loss_date,
        status: populatedLoss.status,
        estimated_value: populatedLoss.estimated_value,
        reported_to: populatedLoss.reported_to,
        action_taken: populatedLoss.action_taken,
        reported_by: {
          id: effectiveUserId,
          name: userName,
          email: userEmail,
        },
        resolution_notes: populatedLoss.resolution_notes,
        resolved_at: populatedLoss.resolved_at,
        quantity_deducted: true,
      },
    };
  } catch (error) {
    console.error("Error in reportLoss:", error.message);
    throw error;
  }
};

/**
 * Update loss status (resolve loss) - Without Transactions
 * Only deducts stock if it wasn't deducted already (safety check)
 */
const updateLossStatus = async (lossId, status, resolverId, notes = null) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(lossId)) {
      throw new Error("Invalid loss ID format");
    }

    // Validate status
    const validStatuses = ["pending", "investigating", "resolved", "closed"];
    if (!validStatuses.includes(status)) {
      throw new Error(
        `Invalid status. Must be one of: ${validStatuses.join(", ")}`,
      );
    }

    // Use provided resolverId or default to system
    const effectiveResolverId = resolverId || "system";

    // Get loss
    const loss = await Loss.findById(lossId);
    if (!loss) {
      throw new Error("Loss not found");
    }

    const oldStatus = loss.status;

    // Update loss
    loss.status = status;
    loss.resolved_by = effectiveResolverId;
    loss.resolved_at = new Date();
    if (notes) {
      loss.resolution_notes = notes;
    }

    await loss.save();

    // Safety check: If quantity wasn't deducted yet, deduct now
    // (This handles legacy losses or any edge cases)
    if (!loss.quantity_deducted) {
      const item = await Item.findById(loss.item_id);
      if (item) {
        const previousStock = item.current_qty;
        item.current_qty -= loss.quantity;
        item.last_updated = new Date();
        await item.save();

        loss.quantity_deducted = true;
        await loss.save();

        console.log(
          `✅ Stock deducted for loss ${lossId}: ${loss.quantity} ${item.unit} (from ${previousStock} to ${item.current_qty})`,
        );
      }
    }

    // Get item name for response
    const item = await Item.findById(loss.item_id);

    return {
      success: true,
      message: `Loss status updated to ${status}`,
      loss: {
        id: loss._id,
        item_name: item?.name || "Unknown",
        loss_type: loss.loss_type,
        quantity: loss.quantity,
        status: loss.status,
        resolved_by:
          effectiveResolverId === "system" ? "System" : effectiveResolverId,
        resolved_at: loss.resolved_at,
        resolution_notes: loss.resolution_notes,
        quantity_deducted: loss.quantity_deducted,
      },
    };
  } catch (error) {
    console.error("Error in updateLossStatus:", error.message);
    throw error;
  }
};

/**
 * Delete a loss record - Without Transactions
 * Restores stock if it was deducted
 */
const deleteLoss = async (lossId, userId) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(lossId)) {
      throw new Error("Invalid loss ID format");
    }

    // Get loss
    const loss = await Loss.findById(lossId);
    if (!loss) {
      throw new Error("Loss not found");
    }

    // Restore the quantity if it was deducted
    const shouldRestore = loss.quantity_deducted === true;
    let restoredQuantity = 0;

    if (shouldRestore) {
      const item = await Item.findById(loss.item_id);
      if (item) {
        const previousStock = item.current_qty;
        item.current_qty += loss.quantity;
        item.last_updated = new Date();
        await item.save();
        restoredQuantity = loss.quantity;

        console.log(
          `✅ Stock restored for deleted loss: ${item.name} from ${previousStock} to ${item.current_qty} (Restored: ${loss.quantity} ${item.unit})`,
        );
      }
    }

    // Get item name for response
    const item = await Item.findById(loss.item_id);

    // Delete loss
    await Loss.deleteOne({ _id: lossId });

    return {
      success: true,
      message:
        "Loss record deleted successfully" +
        (shouldRestore
          ? ` and ${restoredQuantity} ${item?.unit || "units"} restored to stock`
          : ""),
      restored_quantity: restoredQuantity,
      loss_details: {
        item_name: item?.name || "Unknown",
        loss_type: loss.loss_type,
        quantity: loss.quantity,
        was_deducted: shouldRestore,
      },
    };
  } catch (error) {
    console.error("Error in deleteLoss:", error.message);
    throw error;
  }
};

// Helper function to get loss type label
const getLossTypeLabel = (type) => {
  const labels = {
    stolen: "Stolen",
    damaged: "Damaged",
    expired: "Expired",
  };
  return labels[type] || type;
};

// Helper function to get status label
const getStatusLabel = (status) => {
  const labels = {
    pending: "Pending Investigation",
    investigating: "Under Investigation",
    resolved: "Resolved",
    closed: "Closed",
  };
  return labels[status] || status;
};

// Get all losses with filters
const getAllLosses = async ({
  start_date,
  end_date,
  loss_type,
  item_id,
  user_id,
  status,
  limit = 100,
  page = 1,
  sort_by = "loss_date",
  sort_order = "desc",
} = {}) => {
  try {
    const query = {};
    const skip = (page - 1) * limit;

    // Build filter query
    if (start_date || end_date) {
      query.loss_date = {};
      if (start_date) {
        query.loss_date.$gte = new Date(start_date);
      }
      if (end_date) {
        const endDate = new Date(end_date);
        endDate.setHours(23, 59, 59, 999);
        query.loss_date.$lte = endDate;
      }
    }

    if (loss_type) {
      if (!["stolen", "damaged", "expired"].includes(loss_type)) {
        throw new Error("Invalid loss type");
      }
      query.loss_type = loss_type;
    }

    if (item_id) {
      if (!mongoose.Types.ObjectId.isValid(item_id)) {
        throw new Error("Invalid item ID format");
      }
      query.item_id = new mongoose.Types.ObjectId(item_id);
    }

    if (user_id) {
      query.user_id = user_id;
    }

    if (status) {
      if (
        !["pending", "investigating", "resolved", "closed"].includes(status)
      ) {
        throw new Error("Invalid status");
      }
      query.status = status;
    }

    // Build sort options
    const sortOptions = {};
    sortOptions[sort_by] = sort_order === "desc" ? -1 : 1;

    // Get total count for pagination
    const total = await Loss.countDocuments(query);

    // Get losses with populated data
    const losses = await Loss.find(query)
      .populate("item_id", "name category unit current_qty")
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .lean();

    // Format losses
    const formattedLosses = losses.map((loss) => {
      return {
        id: loss._id,
        item_id: loss.item_id?._id,
        item_name: loss.item_id?.name || "Unknown",
        category: loss.item_id?.category || "Unknown",
        unit: loss.item_id?.unit || "N/A",
        current_stock: loss.item_id?.current_qty || 0,
        loss_type: loss.loss_type,
        loss_type_label: getLossTypeLabel(loss.loss_type),
        quantity: loss.quantity,
        description: loss.description,
        loss_date: loss.loss_date,
        status: loss.status,
        status_label: getStatusLabel(loss.status),
        estimated_value: loss.estimated_value,
        reported_to: loss.reported_to,
        action_taken: loss.action_taken,
        resolution_notes: loss.resolution_notes,
        resolved_at: loss.resolved_at,
        quantity_deducted: loss.quantity_deducted || false,
        reported_by: {
          id: loss.user_id,
          name:
            loss.user_id === "system" ? "System" : loss.user_id || "Unknown",
        },
      };
    });

    return {
      success: true,
      data: formattedLosses,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    console.error("Error in getAllLosses:", error.message);
    throw error;
  }
};

// Get loss statistics
const getLossStats = async (filters = {}) => {
  try {
    const { start_date, end_date, item_id, user_id } = filters;

    const matchStage = {};

    // Apply filters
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

    if (item_id) {
      if (!mongoose.Types.ObjectId.isValid(item_id)) {
        throw new Error("Invalid item ID format");
      }
      matchStage.item_id = new mongoose.Types.ObjectId(item_id);
    }

    if (user_id) {
      matchStage.user_id = user_id;
    }

    // Get comprehensive statistics
    const [byType, byStatus, byMonth, overall, topItems, topReporters] =
      await Promise.all([
        Loss.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: "$loss_type",
              count: { $sum: 1 },
              total_quantity: { $sum: "$quantity" },
              total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
              avg_quantity: { $avg: "$quantity" },
              max_quantity: { $max: "$quantity" },
            },
          },
          { $sort: { count: -1 } },
        ]),

        Loss.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
              total_quantity: { $sum: "$quantity" },
              total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
            },
          },
        ]),

        Loss.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: {
                year: { $year: "$loss_date" },
                month: { $month: "$loss_date" },
              },
              count: { $sum: 1 },
              total_quantity: { $sum: "$quantity" },
              total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
            },
          },
          { $sort: { "_id.year": -1, "_id.month": -1 } },
          { $limit: 12 },
        ]),

        Loss.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: null,
              total_losses: { $sum: 1 },
              total_quantity: { $sum: "$quantity" },
              total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
              avg_quantity: { $avg: "$quantity" },
              max_quantity: { $max: "$quantity" },
              unique_items: { $addToSet: "$item_id" },
              unique_reporters: { $addToSet: "$user_id" },
            },
          },
          {
            $project: {
              _id: 0,
              total_losses: 1,
              total_quantity: 1,
              total_value: 1,
              avg_quantity: { $round: ["$avg_quantity", 2] },
              max_quantity: 1,
              unique_items: { $size: "$unique_items" },
              unique_reporters: { $size: "$unique_reporters" },
            },
          },
        ]),

        Loss.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: "$item_id",
              count: { $sum: 1 },
              total_quantity: { $sum: "$quantity" },
              total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
            },
          },
          { $sort: { total_quantity: -1 } },
          { $limit: 5 },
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
              unit: "$item.unit",
              count: 1,
              total_quantity: 1,
              total_value: 1,
            },
          },
        ]),

        Loss.aggregate([
          { $match: matchStage },
          {
            $group: {
              _id: "$user_id",
              count: { $sum: 1 },
              total_quantity: { $sum: "$quantity" },
              total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 5 },
        ]),
      ]);

    // Format by type
    const byTypeFormatted = {};
    byType.forEach((item) => {
      byTypeFormatted[item._id] = {
        count: item.count,
        quantity: item.total_quantity,
        value: item.total_value,
        avg_quantity: Math.round(item.avg_quantity * 100) / 100,
        max_quantity: item.max_quantity,
      };
    });

    // Format by status
    const byStatusFormatted = {};
    byStatus.forEach((item) => {
      byStatusFormatted[item._id] = {
        count: item.count,
        quantity: item.total_quantity,
        value: item.total_value,
      };
    });

    // Format monthly trend
    const monthlyTrend = byMonth.map((item) => ({
      year: item._id.year,
      month: item._id.month,
      month_name: new Date(item._id.year, item._id.month - 1, 1).toLocaleString(
        "default",
        { month: "short" },
      ),
      count: item.count,
      quantity: item.total_quantity,
      value: item.total_value,
    }));

    // Format top reporters
    const formattedTopReporters = topReporters.map((reporter) => ({
      reporter_id: reporter._id,
      reporter_name:
        reporter._id === "system" ? "System" : reporter._id || "Unknown",
      count: reporter.count,
      total_quantity: reporter.total_quantity,
      total_value: reporter.total_value,
    }));

    return {
      success: true,
      stats: {
        overall: overall[0] || {
          total_losses: 0,
          total_quantity: 0,
          total_value: 0,
          avg_quantity: 0,
          max_quantity: 0,
          unique_items: 0,
          unique_reporters: 0,
        },
        by_type: byTypeFormatted,
        by_status: byStatusFormatted,
        monthly_trend: monthlyTrend,
        top_affected_items: topItems,
        top_reporters: formattedTopReporters,
      },
    };
  } catch (error) {
    console.error("Error in getLossStats:", error.message);
    throw error;
  }
};

// Get loss by ID
const getLossById = async (lossId) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(lossId)) {
      throw new Error("Invalid loss ID format");
    }

    const loss = await Loss.findById(lossId)
      .populate("item_id", "name category unit current_qty min_qty")
      .lean();

    if (!loss) {
      throw new Error("Loss not found");
    }

    return {
      success: true,
      loss: {
        id: loss._id,
        item_id: loss.item_id?._id,
        item_name: loss.item_id?.name || "Unknown",
        category: loss.item_id?.category || "Unknown",
        unit: loss.item_id?.unit || "N/A",
        current_stock: loss.item_id?.current_qty || 0,
        min_qty: loss.item_id?.min_qty || 0,
        loss_type: loss.loss_type,
        loss_type_label: getLossTypeLabel(loss.loss_type),
        quantity: loss.quantity,
        description: loss.description,
        loss_date: loss.loss_date,
        status: loss.status,
        status_label: getStatusLabel(loss.status),
        estimated_value: loss.estimated_value,
        reported_to: loss.reported_to,
        action_taken: loss.action_taken,
        resolution_notes: loss.resolution_notes,
        resolved_at: loss.resolved_at,
        quantity_deducted: loss.quantity_deducted || false,
        reported_by: {
          id: loss.user_id,
          name:
            loss.user_id === "system" ? "System" : loss.user_id || "Unknown",
        },
      },
    };
  } catch (error) {
    console.error("Error in getLossById:", error.message);
    throw error;
  }
};

// Get losses summary for dashboard
const getLossSummary = async () => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const thisMonth = new Date(today);
    thisMonth.setDate(1);

    const [todayStats, monthStats, pendingCount, recentLosses] =
      await Promise.all([
        Loss.aggregate([
          {
            $match: {
              loss_date: { $gte: today },
            },
          },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              total_quantity: { $sum: "$quantity" },
              total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
            },
          },
        ]),

        Loss.aggregate([
          {
            $match: {
              loss_date: { $gte: thisMonth },
            },
          },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              total_quantity: { $sum: "$quantity" },
              total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
            },
          },
        ]),

        Loss.countDocuments({ status: "pending" }),

        Loss.find()
          .populate("item_id", "name")
          .sort({ loss_date: -1 })
          .limit(5)
          .lean(),
      ]);

    return {
      success: true,
      summary: {
        today: todayStats[0] || { count: 0, total_quantity: 0, total_value: 0 },
        this_month: monthStats[0] || {
          count: 0,
          total_quantity: 0,
          total_value: 0,
        },
        pending_investigations: pendingCount,
        recent_losses: recentLosses.map((l) => ({
          id: l._id,
          item_name: l.item_id?.name || "Unknown",
          loss_type: l.loss_type,
          quantity: l.quantity,
          quantity_deducted: l.quantity_deducted || false,
          reported_by:
            l.user_id === "system" ? "System" : l.user_id || "Unknown",
          loss_date: l.loss_date,
        })),
      },
    };
  } catch (error) {
    console.error("Error in getLossSummary:", error.message);
    throw error;
  }
};

module.exports = {
  reportLoss,
  getAllLosses,
  getLossStats,
  getLossById,
  updateLossStatus,
  deleteLoss,
  getLossSummary,
};
