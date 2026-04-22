// controllers/losses.controller.js - MongoDB Version (No Authentication)
const lossesService = require('../services/losses.service');
const itemsService = require('../services/items.service');
const mongoose = require('mongoose');

/**
 * Report a new loss
 * POST /api/losses
 */
const reportLoss = async (req, res) => {
  try {
    const { 
      item_id, 
      quantity, 
      loss_type, 
      description,
      estimated_value,
      reported_to,
      status,
      action_taken,
      user_id
    } = req.body;

    // Validate required fields
    if (!item_id || !quantity || !loss_type) {
      return res.status(400).json({ 
        success: false,
        error: 'Item ID, quantity, and loss type are required' 
      });
    }

    // Validate quantity
    if (quantity <= 0) {
      return res.status(400).json({ 
        success: false,
        error: 'Quantity must be greater than 0' 
      });
    }

    if (!Number.isInteger(quantity)) {
      return res.status(400).json({ 
        success: false,
        error: 'Quantity must be an integer' 
      });
    }

    // Validate loss type
    const validLossTypes = ['stolen', 'damaged', 'expired'];
    if (!validLossTypes.includes(loss_type)) {
      return res.status(400).json({ 
        success: false,
        error: 'Loss type must be one of: stolen, damaged, expired' 
      });
    }

    // Validate description
    if (!description || description.trim().length < 3) {
      return res.status(400).json({ 
        success: false,
        error: 'Description must be at least 3 characters long' 
      });
    }

    // Validate MongoDB ObjectId
    if (!mongoose.Types.ObjectId.isValid(item_id)) {
      return res.status(400).json({ 
        success: false,
        error: 'Invalid item ID format' 
      });
    }

    // Use provided user_id or default to system
    const userId = user_id || 'system';

    // Validate user ID format if it's a MongoDB ObjectId
    if (userId !== 'system' && !mongoose.Types.ObjectId.isValid(userId)) {
      // Allow string user IDs that are not MongoDB ObjectIds
      console.log('Using non-MongoDB user ID:', userId);
    }

    // Get item info to verify existence and check stock
    const item = await itemsService.getItemById(item_id);
    if (!item || !item.success) {
      return res.status(404).json({ 
        success: false,
        error: 'Item not found' 
      });
    }

    // Check if enough stock is available
    if (item.item.currentQty < quantity) {
      return res.status(400).json({ 
        success: false,
        error: `Insufficient stock. Available: ${item.item.currentQty} ${item.item.unit || ''}`,
        available: item.item.currentQty,
        unit: item.item.unit
      });
    }

    // Validate estimated value if provided
    if (estimated_value && estimated_value < 0) {
      return res.status(400).json({
        success: false,
        error: 'Estimated value cannot be negative'
      });
    }

    // Validate status if provided
    if (status && !['pending', 'investigating', 'resolved', 'closed'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Status must be one of: pending, investigating, resolved, closed'
      });
    }

    const loss = await lossesService.reportLoss(
      item_id, 
      quantity, 
      loss_type, 
      description, 
      userId,
      {
        estimated_value: estimated_value ? parseFloat(estimated_value) : null,
        reported_to: reported_to || null,
        status: status || 'pending',
        action_taken: action_taken || null
      }
    );
    
    res.status(201).json({
      success: true,
      message: 'Loss reported successfully',
      data: loss
    });
  } catch (error) {
    console.error('Report loss error:', error.message);
    
    // Handle specific error messages
    if (error.message.includes('Insufficient stock')) {
      return res.status(400).json({ 
        success: false,
        error: error.message 
      });
    }
    
    if (error.message.includes('not found')) {
      return res.status(404).json({ 
        success: false,
        error: error.message 
      });
    }
    
    if (error.message.includes('Invalid')) {
      return res.status(400).json({ 
        success: false,
        error: error.message 
      });
    }
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to report loss' 
    });
  }
};

/**
 * Get all losses with filters
 * GET /api/losses
 */
const getAllLosses = async (req, res) => {
  try {
    const { 
      item_id, 
      loss_type, 
      start_date, 
      end_date,
      user_id,
      status,
      limit,
      page,
      sort_by,
      sort_order
    } = req.query;

    // Validate loss type if provided
    if (loss_type && !['stolen', 'damaged', 'expired'].includes(loss_type)) {
      return res.status(400).json({ 
        success: false,
        error: 'Loss type must be one of: stolen, damaged, expired' 
      });
    }

    // Validate status if provided
    if (status && !['pending', 'investigating', 'resolved', 'closed'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Status must be one of: pending, investigating, resolved, closed'
      });
    }

    // Parse pagination parameters
    const options = {
      item_id,
      loss_type,
      start_date,
      end_date,
      user_id,
      status,
      limit: limit ? parseInt(limit) : 100,
      page: page ? parseInt(page) : 1,
      sort_by: sort_by || 'loss_date',
      sort_order: sort_order || 'desc'
    };

    const losses = await lossesService.getAllLosses(options);
    
    res.json({
      success: true,
      ...losses
    });
  } catch (error) {
    console.error('Get all losses error:', error.message);
    
    if (error.message.includes('Invalid')) {
      return res.status(400).json({ 
        success: false,
        error: error.message 
      });
    }
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to fetch losses' 
    });
  }
};

/**
 * Get loss statistics
 * GET /api/losses/stats
 */
const getLossStats = async (req, res) => {
  try {
    const { start_date, end_date, item_id, user_id } = req.query;

    const filters = {
      start_date,
      end_date,
      item_id,
      user_id
    };

    const stats = await lossesService.getLossStats(filters);
    
    res.json({
      success: true,
      ...stats
    });
  } catch (error) {
    console.error('Get loss stats error:', error.message);
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to fetch loss statistics' 
    });
  }
};

/**
 * Get loss by ID
 * GET /api/losses/:id
 */
const getLossById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ 
        success: false,
        error: 'Loss ID is required' 
      });
    }

    const loss = await lossesService.getLossById(id);
    
    res.json(loss);
  } catch (error) {
    console.error('Get loss by ID error:', error.message);
    
    if (error.message.includes('Invalid loss ID format')) {
      return res.status(400).json({ 
        success: false,
        error: error.message 
      });
    }
    
    if (error.message.includes('Loss not found')) {
      return res.status(404).json({ 
        success: false,
        error: error.message 
      });
    }
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to fetch loss' 
    });
  }
};

/**
 * Update loss status (resolve loss)
 * PUT /api/losses/:id/status
 */
const updateLossStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, notes, user_id } = req.body;

    if (!id) {
      return res.status(400).json({ 
        success: false,
        error: 'Loss ID is required' 
      });
    }

    if (!status) {
      return res.status(400).json({ 
        success: false,
        error: 'Status is required' 
      });
    }

    // Use provided user_id or default to system
    const resolverId = user_id || 'system';

    // Validate status
    const validStatuses = ['pending', 'investigating', 'resolved', 'closed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Status must be one of: pending, investigating, resolved, closed'
      });
    }

    const result = await lossesService.updateLossStatus(id, status, resolverId, notes);
    
    res.json(result);
  } catch (error) {
    console.error('Update loss status error:', error.message);
    
    if (error.message.includes('Invalid loss ID format')) {
      return res.status(400).json({ 
        success: false,
        error: error.message 
      });
    }
    
    if (error.message.includes('Loss not found')) {
      return res.status(404).json({ 
        success: false,
        error: error.message 
      });
    }
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to update loss status' 
    });
  }
};

/**
 * Delete a loss record
 * DELETE /api/losses/:id
 */
const deleteLoss = async (req, res) => {
  try {
    const { id } = req.params;
    const { user_id } = req.body;

    if (!id) {
      return res.status(400).json({ 
        success: false,
        error: 'Loss ID is required' 
      });
    }

    // Use provided user_id or default to system
    const userId = user_id || 'system';

    const result = await lossesService.deleteLoss(id, userId);
    
    res.json(result);
  } catch (error) {
    console.error('Delete loss error:', error.message);
    
    if (error.message.includes('Invalid loss ID format')) {
      return res.status(400).json({ 
        success: false,
        error: error.message 
      });
    }
    
    if (error.message.includes('Loss not found')) {
      return res.status(404).json({ 
        success: false,
        error: error.message 
      });
    }
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to delete loss' 
    });
  }
};

/**
 * Get loss summary for dashboard
 * GET /api/losses/summary
 */
const getLossSummary = async (req, res) => {
  try {
    const summary = await lossesService.getLossSummary();
    
    res.json({
      success: true,
      data: summary
    });
  } catch (error) {
    console.error('Get loss summary error:', error.message);
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to fetch loss summary' 
    });
  }
};

/**
 * Get losses by item
 * GET /api/losses/item/:itemId
 */
const getLossesByItem = async (req, res) => {
  try {
    const { itemId } = req.params;
    const { start_date, end_date, limit } = req.query;

    if (!itemId) {
      return res.status(400).json({ 
        success: false,
        error: 'Item ID is required' 
      });
    }

    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      return res.status(400).json({ 
        success: false,
        error: 'Invalid item ID format' 
      });
    }

    const losses = await lossesService.getAllLosses({
      item_id: itemId,
      start_date,
      end_date,
      limit: limit ? parseInt(limit) : 50
    });

    res.json({
      success: true,
      item_id: itemId,
      ...losses
    });
  } catch (error) {
    console.error('Get losses by item error:', error.message);
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to fetch losses for item' 
    });
  }
};

/**
 * Get losses by user/reporter
 * GET /api/losses/user/:userId
 */
const getLossesByUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const { start_date, end_date, limit } = req.query;

    if (!userId) {
      return res.status(400).json({ 
        success: false,
        error: 'User ID is required' 
      });
    }

    // Accept both MongoDB ObjectId and string user IDs
    if (userId !== 'system' && !mongoose.Types.ObjectId.isValid(userId)) {
      // Allow string user IDs
      console.log('Using non-MongoDB user ID for filtering:', userId);
    }

    const losses = await lossesService.getAllLosses({
      user_id: userId,
      start_date,
      end_date,
      limit: limit ? parseInt(limit) : 50
    });

    res.json({
      success: true,
      user_id: userId,
      ...losses
    });
  } catch (error) {
    console.error('Get losses by user error:', error.message);
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to fetch losses for user' 
    });
  }
};

/**
 * Bulk create losses (for testing/initialization)
 * POST /api/losses/bulk
 */
const bulkCreateLosses = async (req, res) => {
  try {
    const { losses, user_id } = req.body;

    if (!losses || !Array.isArray(losses) || losses.length === 0) {
      return res.status(400).json({ 
        success: false,
        error: 'Valid losses array is required' 
      });
    }

    // Use provided user_id or default to system
    const userId = user_id || 'system';

    const results = {
      created: 0,
      failed: 0,
      errors: []
    };

    for (const lossData of losses) {
      try {
        const { item_id, quantity, loss_type, description, loss_user_id, estimated_value, status } = lossData;
        
        if (!item_id || !quantity || !loss_type || !description) {
          results.failed++;
          results.errors.push({ loss: lossData, error: 'Missing required fields' });
          continue;
        }

        const reportUserId = loss_user_id || userId;

        await lossesService.reportLoss(
          item_id,
          quantity,
          loss_type,
          description,
          reportUserId,
          { estimated_value, status }
        );
        
        results.created++;
      } catch (error) {
        results.failed++;
        results.errors.push({ loss: lossData, error: error.message });
      }
    }

    res.status(201).json({
      success: true,
      message: `Bulk loss creation: ${results.created} succeeded, ${results.failed} failed`,
      results
    });
  } catch (error) {
    console.error('Bulk create losses error:', error.message);
    
    res.status(500).json({ 
      success: false,
      error: error.message || 'Failed to create bulk losses' 
    });
  }
};

/**
 * Export losses data
 * GET /api/losses/export
 */
const exportLosses = async (req, res) => {
  try {
    const { format = 'csv', ...filters } = req.query;
    const ExportService = require('../services/export.service');

    const losses = await lossesService.getAllLosses(filters);

    const exportResult = await ExportService.exportReport(
      'loss-analysis',
      format,
      { data: losses, filters }
    );

    res.setHeader('Content-Type', exportResult.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="losses_export_${new Date().toISOString().split('T')[0]}.${exportResult.fileName.split('.').pop()}"`
    );
    res.send(exportResult.buffer);
  } catch (error) {
    console.error('Export losses error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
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
  getLossesByItem,
  getLossesByUser,
  bulkCreateLosses,
  exportLosses
};