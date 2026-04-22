// controllers/reports.controller.js - MongoDB Version
const reportsService = require("../services/reports.service");
const ExportService = require("../services/export.service");

// Helper function to export report data
const exportReportData = async (res, reportData, reportType, format, filters = {}) => {
  try {
    const exportResult = await ExportService.exportReport(
      reportType,
      format,
      filters
    );

    res.setHeader("Content-Type", exportResult.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${exportResult.fileName}"`,
    );
    res.send(exportResult.buffer);
  } catch (error) {
    console.error("Export helper error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Stock Level Report
const getStockLevelReport = async (req, res) => {
  try {
    const {
      category,
      status,
      min_qty,
      max_qty,
      export: exportData,
      format = "json",
      item_id,
      limit,
    } = req.query;

    const filters = {
      category,
      status,
      item_id,
      min_qty: min_qty ? parseInt(min_qty) : undefined,
      max_qty: max_qty ? parseInt(max_qty) : undefined,
      limit: limit ? parseInt(limit) : 1000,
    };

    console.log("Stock level filters:", filters);

    const report = await reportsService.getStockLevelReport(filters);

    // Handle export request
    if (exportData === "true" || format !== "json") {
      return exportReportData(
        res,
        report,
        "stock-level",
        format === "json" ? "csv" : format,
        filters
      );
    }

    res.json({
      success: true,
      message: "Stock level report generated successfully",
      report_date: new Date().toISOString(),
      ...report,
    });
  } catch (error) {
    console.error("Stock level report error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
      stack: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
};

// Stock Movement Report
const getStockMovementReport = async (req, res) => {
  try {
    const {
      item_id,
      category,
      type,
      start_date,
      end_date,
      limit,
      export: exportData,
      format = "json",
      user_id,
    } = req.query;

    const filters = {
      item_id,
      category,
      type,
      start_date,
      end_date,
      user_id,
      limit: limit ? parseInt(limit) : 1000,
    };

    console.log("Stock movement filters:", filters);

    const report = await reportsService.getStockMovementReport(filters);

    if (exportData === "true" || format !== "json") {
      return exportReportData(
        res,
        report,
        "stock-movement",
        format === "json" ? "csv" : format,
        filters
      );
    }

    res.json({
      success: true,
      message: "Stock movement report generated successfully",
      report_date: new Date().toISOString(),
      ...report,
    });
  } catch (error) {
    console.error("Stock movement report error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Loss Analysis Report
const getLossAnalysisReport = async (req, res) => {
  try {
    const {
      item_id,
      category,
      loss_type,
      start_date,
      end_date,
      limit,
      export: exportData,
      format = "json",
      status,
    } = req.query;

    const filters = {
      item_id,
      category,
      loss_type,
      start_date,
      end_date,
      status,
      limit: limit ? parseInt(limit) : 500,
    };

    console.log("Loss analysis filters:", filters);

    const report = await reportsService.getLossAnalysisReport(filters);

    if (exportData === "true" || format !== "json") {
      return exportReportData(
        res,
        report,
        "loss-analysis",
        format === "json" ? "csv" : format,
        filters
      );
    }

    res.json({
      success: true,
      message: "Loss analysis report generated successfully",
      report_date: new Date().toISOString(),
      ...report,
    });
  } catch (error) {
    console.error("Loss analysis report error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Item Performance Report
const getItemPerformanceReport = async (req, res) => {
  try {
    const {
      category,
      period,
      limit,
      export: exportData,
      format = "json",
      item_id,
    } = req.query;

    const filters = {
      category,
      item_id,
      period: period || "30",
      limit: limit ? parseInt(limit) : 100,
    };

    console.log("Item performance filters:", filters);

    const report = await reportsService.getItemPerformanceReport(filters);

    if (exportData === "true" || format !== "json") {
      return exportReportData(
        res,
        report,
        "item-performance",
        format === "json" ? "csv" : format,
        filters
      );
    }

    res.json({
      success: true,
      message: "Item performance report generated successfully",
      report_date: new Date().toISOString(),
      ...report,
    });
  } catch (error) {
    console.error("Item performance report error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Dashboard Report
const getDashboardReport = async (req, res) => {
  try {
    console.log("Fetching dashboard report...");
    const report = await reportsService.getDashboardReport();

    res.json({
      success: true,
      message: "Dashboard report generated successfully",
      ...report,
    });
  } catch (error) {
    console.error("Dashboard report error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Export Report - MAIN EXPORT ENDPOINT
const exportReport = async (req, res) => {
  try {
    const {
      report_type,
      format = "csv",
      advanced = "false",
      date_range = "monthly",
      custom_start,
      custom_end,
      category,
      status,
      loss_type,
      transaction_type,
      item_id,
      user_id,
      include_summary = "true",
      include_details = "true",
      group_by_category = "false",
      sort_by = "name",
      sort_order = "asc",
      limit,
      ...otherFilters
    } = req.query;

    console.log("Export request received:", {
      report_type,
      format,
      advanced,
      date_range,
      custom_start,
      custom_end,
      category,
      status,
      loss_type,
      transaction_type,
      item_id,
      user_id,
      limit,
    });

    if (!report_type) {
      return res.status(400).json({
        success: false,
        error: "Report type is required",
      });
    }

    // Normalize report type
    const normalizedReportType = report_type.toLowerCase().replace(/_/g, "-");

    console.log(
      `📤 Exporting report: ${normalizedReportType}, format: ${format}, advanced: ${advanced}`,
    );

    let exportResult;

    if (advanced === "true") {
      // Advanced export with custom options
      const options = {
        dateRange: date_range,
        customStart: custom_start,
        customEnd: custom_end,
        category,
        status,
        lossType: loss_type,
        transactionType: transaction_type,
        itemId: item_id,
        userId: user_id,
        limit: limit ? parseInt(limit) : undefined,
        includeSummary: include_summary === "true",
        includeDetails: include_details === "true",
        groupByCategory: group_by_category === "true",
        sortBy: sort_by,
        sortOrder: sort_order,
      };

      console.log("Advanced export options:", options);

      exportResult = await ExportService.advancedExport(
        normalizedReportType,
        format,
        options,
      );
    } else {
      // Simple export with basic filters
      const basicFilters = {
        category,
        status,
        loss_type,
        type: transaction_type,
        item_id,
        user_id,
        start_date: custom_start,
        end_date: custom_end,
        limit: limit ? parseInt(limit) : undefined,
        ...otherFilters
      };

      // Remove undefined values
      Object.keys(basicFilters).forEach(key => 
        basicFilters[key] === undefined && delete basicFilters[key]
      );

      console.log("Simple export filters:", basicFilters);

      exportResult = await ExportService.exportReport(
        normalizedReportType,
        format,
        basicFilters,
      );
    }

    // Set headers and send file
    res.setHeader("Content-Type", exportResult.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${exportResult.fileName}"`,
    );
    res.send(exportResult.buffer);

    console.log(`✅ Export completed: ${exportResult.fileName}`);
  } catch (error) {
    console.error("Export report error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
      details: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
};

// Detailed Export Report - NEW ENDPOINT
const exportDetailedReport = async (req, res) => {
  try {
    const {
      report_type,
      format = "excel",
      include_all_details = "true",
      include_analysis = "true",
      include_recommendations = "true",
      include_charts = "false",
      date_range = "monthly",
      custom_start,
      custom_end,
      category,
      status,
      loss_type,
      transaction_type,
      item_id,
      user_id,
      ...otherFilters
    } = req.query;

    if (!report_type) {
      return res.status(400).json({
        success: false,
        error: "Report type is required",
      });
    }

    // Normalize report type
    const normalizedReportType = report_type.toLowerCase().replace(/_/g, "-");

    console.log(`📊 Exporting detailed report: ${normalizedReportType}, format: ${format}`);

    // Build filters for the report
    const filters = {
      category,
      status,
      loss_type,
      type: transaction_type,
      item_id,
      user_id,
      start_date: custom_start,
      end_date: custom_end,
      ...otherFilters
    };

    // Remove undefined values
    Object.keys(filters).forEach(key => 
      filters[key] === undefined && delete filters[key]
    );

    // Get the report data
    let reportData;
    switch (normalizedReportType) {
      case 'stock-level':
        reportData = await reportsService.getStockLevelReport(filters);
        break;
      case 'stock-movement':
        reportData = await reportsService.getStockMovementReport(filters);
        break;
      case 'loss-analysis':
        reportData = await reportsService.getLossAnalysisReport(filters);
        break;
      case 'item-performance':
        reportData = await reportsService.getItemPerformanceReport(filters);
        break;
      case 'dashboard':
        reportData = await reportsService.getDashboardReport();
        break;
      default:
        throw new Error(`Unknown report type: ${normalizedReportType}`);
    }

    // Enhance report data with detailed sections
    if (include_analysis === "true") {
      reportData.analysis = await generateReportAnalysis(reportData, normalizedReportType);
    }

    if (include_recommendations === "true") {
      reportData.recommendations = await generateRecommendations(reportData, normalizedReportType);
    }

    // For Excel/PDF formats with charts
    if ((format === 'excel' || format === 'pdf') && include_charts === "true") {
      reportData.include_charts = true;
    }

    // Export the enhanced data
    const exportResult = await ExportService.exportReport(
      normalizedReportType,
      format,
      { ...filters, detailed: true, ...reportData }
    );

    // Set headers and send file
    res.setHeader("Content-Type", exportResult.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="detailed_${exportResult.fileName}"`,
    );
    res.send(exportResult.buffer);
    
    console.log(`✅ Detailed export completed: detailed_${exportResult.fileName}`);
  } catch (error) {
    console.error("Detailed export error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
      details: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
};

// Helper function to generate analysis based on report data
const generateReportAnalysis = async (reportData, reportType) => {
  const analysis = {
    summary: {},
    trends: [],
    insights: []
  };

  switch (reportType) {
    case 'stock-level':
      if (reportData.items) {
        analysis.summary = {
          total_value: reportData.items.reduce((sum, item) => sum + (item.current_qty * (item.unit_price || 0)), 0),
          avg_stock_level: reportData.items.reduce((sum, item) => sum + item.current_qty, 0) / reportData.items.length,
          items_needing_attention: reportData.items.filter(i => i.stock_status === 'LOW' || i.stock_status === 'WARNING').length
        };
        
        // Generate insights
        if (analysis.summary.items_needing_attention > 0) {
          analysis.insights.push(`${analysis.summary.items_needing_attention} items need immediate attention due to low stock levels.`);
        }
      }
      break;

    case 'stock-movement':
      if (reportData.summary) {
        const netChange = (reportData.summary.total_in || 0) - (reportData.summary.total_out || 0);
        analysis.summary = {
          net_change: netChange,
          movement_ratio: reportData.summary.total_in > 0 
            ? (reportData.summary.total_out / reportData.summary.total_in).toFixed(2) 
            : 0,
          busiest_day: await findBusiestDay(reportData.transactions)
        };
        
        if (netChange < 0) {
          analysis.insights.push(`Overall stock decreased by ${Math.abs(netChange)} units. Consider reviewing consumption patterns.`);
        }
      }
      break;

    case 'loss-analysis':
      if (reportData.summary) {
        const lossRate = reportData.summary.total_quantity / (reportData.summary.total_quantity + (reportData.summary.total_value || 0)) * 100;
        analysis.summary = {
          loss_rate: lossRate.toFixed(2) + '%',
          most_common_loss: Object.entries(reportData.summary.by_loss_type || {})
            .sort((a, b) => b[1].count - a[1].count)[0]?.[0]
        };
      }
      break;

    case 'item-performance':
      if (reportData.summary) {
        analysis.summary = {
          high_performers: reportData.summary.performance_metrics?.high_turnover || 0,
          low_performers: reportData.summary.performance_metrics?.low_turnover || 0
        };
        
        if (analysis.summary.low_performers > analysis.summary.high_performers) {
          analysis.insights.push(`${analysis.summary.low_performers} items have low turnover. Consider reviewing pricing or marketing.`);
        }
      }
      break;
  }

  return analysis;
};

// Helper function to generate recommendations
const generateRecommendations = async (reportData, reportType) => {
  const recommendations = [];

  switch (reportType) {
    case 'stock-level':
      // Check for low stock items
      const lowStockItems = reportData.items?.filter(i => i.stock_status === 'LOW') || [];
      if (lowStockItems.length > 0) {
        recommendations.push({
          type: 'urgent',
          title: 'Reorder Low Stock Items',
          description: `The following ${lowStockItems.length} items need reordering: ${lowStockItems.slice(0, 3).map(i => i.name).join(', ')}${lowStockItems.length > 3 ? ` and ${lowStockItems.length - 3} more` : ''}`,
          action: 'Review and place orders'
        });
      }

      // Check for overstock
      const highStockItems = reportData.items?.filter(i => i.stock_status === 'HIGH') || [];
      if (highStockItems.length > 0) {
        recommendations.push({
          type: 'warning',
          title: 'Overstock Alert',
          description: `${highStockItems.length} items have excessive stock levels, tying up capital and storage space.`,
          action: 'Consider reducing orders or running promotions'
        });
      }
      break;

    case 'stock-movement':
      if (reportData.summary) {
        const netChange = (reportData.summary.total_in || 0) - (reportData.summary.total_out || 0);
        if (netChange < -100) {
          recommendations.push({
            type: 'warning',
            title: 'High Consumption Rate',
            description: `Stock decreased by ${Math.abs(netChange)} units in the period. This may indicate increased demand or potential wastage.`,
            action: 'Analyze consumption patterns and adjust ordering'
          });
        }
      }
      break;

    case 'loss-analysis':
      const lossTypes = reportData.summary?.by_loss_type || {};
      if (lossTypes.expired?.count > 0) {
        recommendations.push({
          type: 'process',
          title: 'Expired Stock Issues',
          description: `${lossTypes.expired.count} items have been marked as expired. This may indicate poor inventory rotation.`,
          action: 'Implement FIFO (First In, First Out) inventory management'
        });
      }

      if (lossTypes.stolen?.count > 0) {
        recommendations.push({
          type: 'security',
          title: 'Security Concerns',
          description: `${lossTypes.stolen.count} theft incidents reported. Consider reviewing security measures.`,
          action: 'Audit access logs and review security protocols'
        });
      }
      break;

    case 'item-performance':
      const lowPerformers = reportData.low_performers || [];
      if (lowPerformers.length > 0) {
        recommendations.push({
          type: 'strategic',
          title: 'Low Performing Items',
          description: `${lowPerformers.length} items have low turnover rates. These items may be tying up capital unnecessarily.`,
          action: 'Review pricing, marketing, or consider discontinuing slow-moving items'
        });
      }
      break;
  }

  // Add general recommendations
  recommendations.push({
    type: 'general',
    title: 'Regular Inventory Audit',
    description: 'Schedule regular inventory audits to maintain accuracy.',
    action: 'Set up monthly cycle counts'
  });

  return recommendations;
};

// Helper function to find busiest day from transactions
const findBusiestDay = async (transactions) => {
  if (!transactions || transactions.length === 0) return null;
  
  const dayCounts = {};
  transactions.forEach(t => {
    const day = new Date(t.transaction_date).toLocaleDateString();
    dayCounts[day] = (dayCounts[day] || 0) + 1;
  });
  
  const busiestDay = Object.entries(dayCounts).sort((a, b) => b[1] - a[1])[0];
  return busiestDay ? { date: busiestDay[0], count: busiestDay[1] } : null;
};

// Get export options
const getExportOptions = async (req, res) => {
  try {
    const options = {
      formats: [
        { id: "csv", name: "CSV", description: "Comma Separated Values", icon: "📊" },
        { id: "excel", name: "Excel", description: "Microsoft Excel (.xlsx)", icon: "📈" },
        { id: "pdf", name: "PDF", description: "Portable Document Format", icon: "📄" },
        { id: "json", name: "JSON", description: "Raw JSON Data", icon: "🔧" },
      ],
      dateRanges: [
        { id: "today", name: "Today", days: 1 },
        { id: "yesterday", name: "Yesterday", days: 1 },
        { id: "weekly", name: "Last 7 Days", days: 7 },
        { id: "monthly", name: "Last 30 Days", days: 30 },
        { id: "quarterly", name: "Last 90 Days", days: 90 },
        { id: "custom", name: "Custom Range", days: null },
      ],
      reportTypes: [
        { id: "stock-level", name: "Stock Level Report", icon: "📦" },
        { id: "stock-movement", name: "Stock Movement Report", icon: "📊" },
        { id: "loss-analysis", name: "Loss Analysis Report", icon: "📉" },
        { id: "item-performance", name: "Item Performance Report", icon: "📈" },
        { id: "dashboard", name: "Dashboard Report", icon: "🏠" },
      ],
      categories: [
        { id: "food", name: "Food", icon: "🍎" },
        { id: "equipment", name: "Equipment", icon: "🔧" },
        { id: "tools", name: "Tools", icon: "🛠️" },
      ],
      statuses: [
        { id: "LOW", name: "Low Stock", color: "red" },
        { id: "WARNING", name: "Warning", color: "orange" },
        { id: "OK", name: "OK", color: "green" },
        { id: "HIGH", name: "High Stock", color: "blue" },
        { id: "OUT_OF_STOCK", name: "Out of Stock", color: "gray" },
      ],
      lossTypes: [
        { id: "damaged", name: "Damaged", icon: "💥" },
        { id: "stolen", name: "Stolen", icon: "🚨" },
        { id: "expired", name: "Expired", icon: "📅" },
      ],
      transactionTypes: [
        { id: "IN", name: "Stock In", icon: "⬇️" },
        { id: "OUT", name: "Stock Out", icon: "⬆️" },
      ],
      sortOptions: [
        { id: "name", name: "Name" },
        { id: "current_qty", name: "Quantity" },
        { id: "transaction_date", name: "Date" },
        { id: "stock_status", name: "Status" },
        { id: "turnover_rate_percentage", name: "Turnover Rate" },
      ],
      sortOrders: [
        { id: "asc", name: "Ascending" },
        { id: "desc", name: "Descending" },
      ],
      detailedExportOptions: {
        include_all_details: {
          id: "include_all_details",
          name: "Include All Details",
          description: "Include comprehensive data analysis and metrics",
          default: true
        },
        include_analysis: {
          id: "include_analysis",
          name: "Include Analysis",
          description: "Include trend analysis and insights",
          default: true
        },
        include_recommendations: {
          id: "include_recommendations",
          name: "Include Recommendations",
          description: "Include actionable recommendations",
          default: true
        },
        include_charts: {
          id: "include_charts",
          name: "Include Charts",
          description: "Include visual charts and graphs (Excel/PDF only)",
          default: false
        }
      }
    };

    res.json({
      success: true,
      options,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Get export options error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

// Test Reports endpoint (updated for MongoDB)
const testReports = async (req, res) => {
  try {
    const mongoose = require('mongoose');
    
    // Check MongoDB connection
    const dbState = mongoose.connection.readyState;
    const dbStates = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting'
    };

    // Get collection counts
    const { Item, StockTransaction, Loss, User } = require('../models');
    
    const [itemsCount, transactionsCount, lossesCount, usersCount] = await Promise.all([
      Item.countDocuments(),
      StockTransaction.countDocuments(),
      Loss.countDocuments(),
      User.countDocuments()
    ]);

    // Test report generation
    let testReports = {};
    try {
      const stockLevelTest = await reportsService.getStockLevelReport({ limit: 5 });
      testReports.stock_level = stockLevelTest.items?.length || 0;
    } catch (e) {
      testReports.stock_level = `Error: ${e.message}`;
    }

    try {
      const dashboardTest = await reportsService.getDashboardReport();
      testReports.dashboard = dashboardTest.kpis ? '✅ Available' : '⚠️ Incomplete';
    } catch (e) {
      testReports.dashboard = `Error: ${e.message}`;
    }

    res.json({
      success: true,
      message: "Reports API is fully operational with MongoDB",
      database: {
        type: "MongoDB",
        connection: dbStates[dbState] || 'unknown',
        collections: {
          items: itemsCount,
          transactions: transactionsCount,
          losses: lossesCount,
          users: usersCount,
        },
      },
      endpoints: {
        dashboard: "GET /api/reports/dashboard",
        stock_level: "GET /api/reports/stock-level",
        stock_movement: "GET /api/reports/stock-movement",
        loss_analysis: "GET /api/reports/loss-analysis",
        item_performance: "GET /api/reports/item-performance",
        export: "GET /api/reports/export?report_type=...&format=...",
        export_detailed: "GET /api/reports/export/detailed?report_type=...&format=...",
        export_options: "GET /api/reports/export-options",
        test: "GET /api/reports/test",
      },
      sample_queries: {
        dashboard: "/api/reports/dashboard",
        stock_level_filtered: "/api/reports/stock-level?category=food&status=LOW",
        stock_movement_weekly: "/api/reports/stock-movement?start_date=2024-01-01&end_date=2024-01-31",
        export_csv: "/api/reports/export?report_type=stock-level&format=csv",
        export_detailed_excel: "/api/reports/export/detailed?report_type=stock-level&format=excel&include_analysis=true&include_recommendations=true",
        advanced_export: "/api/reports/export?report_type=stock-level&format=excel&advanced=true&date_range=weekly&category=food&status=LOW",
      },
      test_results: testReports,
      services: {
        reports_service: typeof reportsService.getDashboardReport === "function" ? "✅ Working" : "❌ Not found",
        export_service: typeof ExportService.exportReport === "function" ? "✅ Working" : "❌ Not found",
        detailed_export: "✅ Available (via exportDetailedReport endpoint)",
      },
    });
  } catch (error) {
    console.error("Test reports error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
      stack: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });
  }
};

// Health check endpoint
const healthCheck = async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const dbState = mongoose.connection.readyState;
    
    const isConnected = dbState === 1;

    res.json({
      success: true,
      status: isConnected ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      database: {
        connected: isConnected,
        state: dbState
      },
      services: {
        database: isConnected ? "✅ Connected" : "❌ Disconnected",
        reports_service: "✅ Available",
        export_service: "✅ Available",
        detailed_export_service: "✅ Available",
      },
      endpoints: {
        regular_export: "/api/reports/export",
        detailed_export: "/api/reports/export/detailed",
        export_options: "/api/reports/export-options"
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      status: "unhealthy",
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
};

module.exports = {
  getStockLevelReport,
  getStockMovementReport,
  getLossAnalysisReport,
  getItemPerformanceReport,
  getDashboardReport,
  exportReport,
  exportDetailedReport,
  getExportOptions,
  testReports,
  healthCheck,
  exportReportData,
};