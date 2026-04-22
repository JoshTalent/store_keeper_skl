// models/Loss.js - Fixed to always deduct stock for new losses
const mongoose = require("mongoose");

const lossSchema = new mongoose.Schema(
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
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      validate: {
        validator: async function (value) {
          const User = mongoose.model("User");
          const user = await User.findById(value);
          return user !== null;
        },
        message: "Referenced user does not exist",
      },
    },
    loss_type: {
      type: String,
      required: [true, "Loss type is required"],
      enum: {
        values: ["stolen", "damaged", "expired"],
        message: "Loss type must be stolen, damaged, or expired",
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
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
      maxlength: [500, "Description cannot exceed 500 characters"],
    },
    estimated_value: {
      type: Number,
      min: [0, "Estimated value cannot be negative"],
      default: null,
    },
    reported_to: {
      type: String,
      trim: true,
      maxlength: [100, "Reported to field cannot exceed 100 characters"],
    },
    action_taken: {
      type: String,
      trim: true,
      maxlength: [500, "Action taken cannot exceed 500 characters"],
    },
    status: {
      type: String,
      enum: {
        values: ["pending", "investigating", "resolved", "closed"],
        message: "Status must be pending, investigating, resolved, or closed",
      },
      default: "pending",
    },
    resolution_notes: {
      type: String,
      trim: true,
      maxlength: [500, "Resolution notes cannot exceed 500 characters"],
    },
    resolved_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      validate: {
        validator: async function (value) {
          if (!value) return true;
          const User = mongoose.model("User");
          const user = await User.findById(value);
          return user !== null;
        },
        message: "Referenced resolver does not exist",
      },
    },
    // NEW FIELD: Track if quantity has been deducted from stock
    quantity_deducted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: {
      createdAt: "loss_date",
      updatedAt: "updated_at",
    },
  },
);

// Indexes for better query performance
lossSchema.index({ item_id: 1, loss_date: -1 });
lossSchema.index({ user_id: 1, loss_date: -1 });
lossSchema.index({ loss_type: 1 });
lossSchema.index({ status: 1 });
lossSchema.index({ loss_date: -1 });
lossSchema.index({ item_id: 1, loss_type: 1 });
lossSchema.index({ quantity_deducted: 1 });

// Pre-save middleware to validate quantity against available stock
lossSchema.pre("save", async function() {
  if (this.isNew || this.isModified("quantity")) {
    try {
      const Item = mongoose.model("Item");
      const item = await Item.findById(this.item_id);

      if (!item) {
        console.error(`❌ Item not found for loss: ${this.item_id}`);
        throw new Error(`Item not found: ${this.item_id}`);
      }

      // For existing losses being updated, we need to check differently
      if (!this.isNew && this.isModified("quantity")) {
        const originalLoss = await this.constructor.findById(this._id);
        if (originalLoss) {
          const quantityDiff = this.quantity - originalLoss.quantity;
          const availableStock = item.current_qty + (originalLoss.quantity_deducted ? originalLoss.quantity : 0);
          
          if (availableStock < this.quantity) {
            console.error(`❌ Insufficient quantity for item ${item.name}: Available: ${availableStock}, Requested: ${this.quantity}`);
            throw new Error(
              `Insufficient quantity. Available: ${availableStock}, Loss: ${this.quantity}`,
            );
          }
        }
      } else if (this.isNew) {
        // For new losses, check against current stock
        if (item.current_qty < this.quantity) {
          console.error(`❌ Insufficient quantity for item ${item.name}: Available: ${item.current_qty}, Requested: ${this.quantity}`);
          throw new Error(
            `Insufficient quantity. Available: ${item.current_qty}, Loss: ${this.quantity}`,
          );
        }
      }
      
      console.log(`✅ Quantity validation passed for item: ${item.name}, Quantity: ${this.quantity}`);
    } catch (error) {
      console.error("❌ Error in pre-save validation:", error);
      throw error;
    }
  }
});

// Post-save middleware to update item quantity - ALWAYS deduct for new losses
lossSchema.post("save", async function(doc) {
  try {
    const Item = mongoose.model("Item");
    const item = await Item.findById(doc.item_id);

    if (!item) {
      console.error(`❌ Item not found for quantity update: ${doc.item_id}`);
      return;
    }

    // Check if this is a NEW loss and quantity hasn't been deducted yet
    const shouldDeduct = doc.isNew && !doc.quantity_deducted;

    if (shouldDeduct) {
      const oldQuantity = item.current_qty;
      item.current_qty -= doc.quantity;
      item.last_updated = new Date();
      await item.save();
      
      // Mark as deducted to prevent double deduction
      await this.constructor.updateOne(
        { _id: doc._id }, 
        { quantity_deducted: true }
      );
      
      console.log(`✅ Stock deducted for loss: ${item.name} from ${oldQuantity} to ${item.current_qty} (Loss: ${doc.quantity})`);
    }
    
    // For existing losses where status changed to resolved/closed but not deducted yet
    if (!doc.isNew && (doc.status === "resolved" || doc.status === "closed") && !doc.quantity_deducted) {
      const oldQuantity = item.current_qty;
      item.current_qty -= doc.quantity;
      item.last_updated = new Date();
      await item.save();
      
      await this.constructor.updateOne(
        { _id: doc._id }, 
        { quantity_deducted: true }
      );
      
      console.log(`✅ Stock deducted for resolved loss: ${item.name} from ${oldQuantity} to ${item.current_qty} (Loss: ${doc.quantity})`);
    }
  } catch (error) {
    console.error("❌ Error updating item quantity after loss:", error);
  }
});

// Method to get loss details with populated references
lossSchema.methods.getDetails = async function() {
  try {
    await this.populate([
      { path: "item_id", select: "name category unit current_qty" },
      { path: "user_id", select: "full_name username" },
      { path: "resolved_by", select: "full_name username" },
    ]);
    console.log(`✅ Retrieved details for loss: ${this._id}`);
    return this;
  } catch (error) {
    console.error(`❌ Error getting loss details for ${this._id}:`, error);
    throw error;
  }
};

// Method to resolve loss
lossSchema.methods.resolve = async function(resolverId, notes) {
  try {
    const Item = mongoose.model("Item");
    
    this.status = "resolved";
    this.resolution_notes = notes;
    this.resolved_by = resolverId;
    this.updated_at = new Date();

    await this.save();
    
    // If quantity wasn't deducted before, deduct it now
    if (!this.quantity_deducted) {
      const item = await Item.findById(this.item_id);
      if (item) {
        const oldQuantity = item.current_qty;
        item.current_qty -= this.quantity;
        item.last_updated = new Date();
        await item.save();
        
        this.quantity_deducted = true;
        await this.save();
        
        console.log(`✅ Stock deducted on resolve: ${item.name} from ${oldQuantity} to ${item.current_qty} (Loss: ${this.quantity})`);
      }
    }
    
    console.log(`✅ Loss resolved: ${this._id} by ${resolverId}`);
    return this;
  } catch (error) {
    console.error(`❌ Error resolving loss ${this._id}:`, error);
    throw error;
  }
};

// Method to restore stock (for when loss is cancelled/deleted)
lossSchema.methods.restoreStock = async function() {
  try {
    const Item = mongoose.model("Item");
    const item = await Item.findById(this.item_id);
    
    if (item && this.quantity_deducted) {
      const oldQuantity = item.current_qty;
      item.current_qty += this.quantity;
      item.last_updated = new Date();
      await item.save();
      
      this.quantity_deducted = false;
      await this.save();
      
      console.log(`✅ Stock restored: ${item.name} from ${oldQuantity} to ${item.current_qty} (Restored: ${this.quantity})`);
      return true;
    }
    return false;
  } catch (error) {
    console.error(`❌ Error restoring stock for loss ${this._id}:`, error);
    throw error;
  }
};

// Static method to find losses by type
lossSchema.statics.findByType = function(lossType, limit = 50) {
  console.log(`🔍 Finding losses by type: ${lossType}, limit: ${limit}`);
  return this.find({ loss_type: lossType })
    .populate("item_id", "name category")
    .populate("user_id", "full_name")
    .sort({ loss_date: -1 })
    .limit(limit);
};

// Static method to get loss summary by type
lossSchema.statics.getLossSummary = async function(startDate, endDate) {
  try {
    const matchStage = {};
    if (startDate || endDate) {
      matchStage.loss_date = {};
      if (startDate) matchStage.loss_date.$gte = startDate;
      if (endDate) matchStage.loss_date.$lte = endDate;
    }

    console.log(`📊 Generating loss summary from ${startDate || 'start'} to ${endDate || 'end'}`);

    const summary = await this.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            loss_type: "$loss_type",
            status: "$status",
          },
          total_losses: { $sum: 1 },
          total_quantity: { $sum: "$quantity" },
          total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
          avg_quantity: { $avg: "$quantity" },
        },
      },
      {
        $group: {
          _id: "$_id.loss_type",
          statuses: {
            $push: {
              status: "$_id.status",
              count: "$total_losses",
              quantity: "$total_quantity",
              value: "$total_value",
            },
          },
          total_count: { $sum: "$total_losses" },
          total_quantity: { $sum: "$total_quantity" },
          total_value: { $sum: "$total_value" },
        },
      },
      {
        $project: {
          loss_type: "$_id",
          statuses: 1,
          total_count: 1,
          total_quantity: 1,
          total_value: 1,
          avg_quantity: { $round: [{ $avg: "$total_quantity" }, 2] },
        },
      },
      { $sort: { loss_type: 1 } },
    ]);

    console.log(`✅ Loss summary generated: ${summary.length} loss types found`);
    return summary;
  } catch (error) {
    console.error("❌ Error getting loss summary:", error);
    throw error;
  }
};

// Static method to get monthly loss trends
lossSchema.statics.getMonthlyTrends = async function(months = 6) {
  try {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - months);

    console.log(`📈 Generating monthly trends for last ${months} months`);

    const trends = await this.aggregate([
      {
        $match: {
          loss_date: { $gte: sixMonthsAgo },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: "$loss_date" },
            month: { $month: "$loss_date" },
            loss_type: "$loss_type",
          },
          total_quantity: { $sum: "$quantity" },
          total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
          loss_count: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          year: "$_id.year",
          month: "$_id.month",
          loss_type: "$_id.loss_type",
          total_quantity: 1,
          total_value: 1,
          loss_count: 1,
          date: {
            $dateFromParts: {
              year: "$_id.year",
              month: "$_id.month",
              day: 1,
            },
          },
        },
      },
      { $sort: { date: 1, loss_type: 1 } },
    ]);

    console.log(`✅ Monthly trends generated: ${trends.length} data points`);
    return trends;
  } catch (error) {
    console.error("❌ Error getting monthly trends:", error);
    throw error;
  }
};

// Static method to get most affected items
lossSchema.statics.getMostAffectedItems = async function(limit = 10) {
  try {
    console.log(`🔍 Getting top ${limit} most affected items`);

    const affectedItems = await this.aggregate([
      {
        $group: {
          _id: "$item_id",
          total_losses: { $sum: 1 },
          total_quantity: { $sum: "$quantity" },
          total_value: { $sum: { $ifNull: ["$estimated_value", 0] } },
          loss_types: { $addToSet: "$loss_type" },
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
          item_category: "$item.category",
          current_qty: "$item.current_qty",
          total_losses: 1,
          total_quantity: 1,
          total_value: 1,
          loss_types: 1,
          loss_percentage: {
            $multiply: [
              {
                $divide: [
                  "$total_quantity",
                  { $add: ["$item.current_qty", "$total_quantity"] },
                ],
              },
              100,
            ],
          },
        },
      },
      { $sort: { total_quantity: -1 } },
      { $limit: limit },
    ]);

    console.log(`✅ Found ${affectedItems.length} most affected items`);
    return affectedItems;
  } catch (error) {
    console.error("❌ Error getting most affected items:", error);
    throw error;
  }
};

const Loss = mongoose.model("Loss", lossSchema);

module.exports = Loss;