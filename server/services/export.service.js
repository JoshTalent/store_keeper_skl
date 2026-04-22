// services/export.service.js - MongoDB Version
const ExcelJS = require("exceljs");
const PDFDocument = require("pdfkit");
const reportsService = require("./reports.service");

class ExportService {
  constructor() {
    this.formats = {
      csv: "text/csv",
      excel:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      pdf: "application/pdf",
      json: "application/json",
    };
  }

  // Main export function
  async exportReport(reportType, format, filters = {}) {
    try {
      console.log(
        `📤 Exporting ${reportType} report in ${format} format with filters:`,
        filters,
      );

      // Get data from reports service based on report type
      let data;
      const reportTypeMap = {
        "stock-level": "getStockLevelReport",
        stock_level: "getStockLevelReport",
        "stock-movement": "getStockMovementReport",
        stock_movement: "getStockMovementReport",
        "loss-analysis": "getLossAnalysisReport",
        loss_analysis: "getLossAnalysisReport",
        "item-performance": "getItemPerformanceReport",
        item_performance: "getItemPerformanceReport",
        dashboard: "getDashboardReport",
      };

      const methodName = reportTypeMap[reportType];
      if (!methodName) {
        throw new Error(`Unknown report type: ${reportType}`);
      }

      data = await reportsService[methodName](filters);

      // Ensure data has proper structure
      if (!data) {
        throw new Error("No data returned from report service");
      }

      // Add metadata
      data.timePeriod = this.getTimePeriodLabel(filters);
      data.filters_applied = filters;
      data.report_generated = new Date().toISOString();

      let buffer;
      let contentType;
      let fileExtension;

      // Generate based on format
      switch (format.toLowerCase()) {
        case "pdf":
          console.log("📄 Generating PDF report...");
          buffer = await this.generatePDF(data, reportType);
          contentType = this.formats.pdf;
          fileExtension = "pdf";
          break;

        case "excel":
        case "xlsx":
          console.log("📊 Generating Excel report...");
          buffer = await this.generateExcel(data, reportType);
          contentType = this.formats.excel;
          fileExtension = "xlsx";
          break;

        case "json":
          console.log("📋 Generating JSON export...");
          buffer = Buffer.from(JSON.stringify(data, null, 2), "utf-8");
          contentType = this.formats.json;
          fileExtension = "json";
          break;

        case "csv":
        default:
          console.log("📈 Generating CSV report...");
          const csvContent = this.generateCSV(data, reportType);
          buffer = Buffer.from(csvContent, "utf-8");
          contentType = this.formats.csv;
          fileExtension = "csv";
      }

      return {
        buffer,
        contentType,
        fileName: `${reportType.replace(/-/g, "_")}_report_${new Date().toISOString().split("T")[0]}.${fileExtension}`,
        data: data, // Include data for JSON format
      };
    } catch (error) {
      console.error("Export error:", error);
      throw new Error(`Failed to generate ${format} export: ${error.message}`);
    }
  }

  // ==================== CSV GENERATION ====================

  generateCSV(data, reportType) {
    let csvContent = "";

    // Add report metadata
    csvContent += "SCHOOL STOCK MANAGEMENT SYSTEM REPORT\n";
    csvContent += `Report Type:,${this.formatReportType(reportType)}\n`;
    csvContent += `Generated At:,${new Date().toLocaleString()}\n`;
    csvContent += `Time Period:,${data.timePeriod || "N/A"}\n`;
    csvContent += `\n`;

    // Add report-specific content
    switch (reportType) {
      case "stock-level":
      case "stock_level":
        csvContent += this.generateStockLevelCSV(data);
        break;
      case "stock-movement":
      case "stock_movement":
        csvContent += this.generateStockMovementCSV(data);
        break;
      case "loss-analysis":
      case "loss_analysis":
        csvContent += this.generateLossAnalysisCSV(data);
        break;
      case "item-performance":
      case "item_performance":
        csvContent += this.generateItemPerformanceCSV(data);
        break;
      case "dashboard":
        csvContent += this.generateDashboardCSV(data);
        break;
      default:
        csvContent += this.generateGenericCSV(data);
    }

    return csvContent;
  }

  generateStockLevelCSV(data) {
    let csvContent = "STOCK LEVEL REPORT\n\n";

    // Summary
    if (data.summary) {
      csvContent += "SUMMARY\n";
      csvContent += "Metric,Value\n";
      csvContent += `Total Items,${data.summary.total_items || 0}\n`;
      csvContent += `Total Quantity,${data.summary.total_quantity || 0}\n`;
      csvContent += `Low Stock Items,${data.summary.low_stock_count || 0}\n`;
      csvContent += `Warning Stock Items,${data.summary.warning_stock_count || 0}\n`;
      csvContent += `OK Stock Items,${data.summary.ok_stock_count || 0}\n`;
      csvContent += `High Stock Items,${data.summary.high_stock_count || 0}\n`;

      if (data.summary.categories) {
        csvContent += `\nCATEGORY BREAKDOWN\n`;
        Object.entries(data.summary.categories).forEach(([category, stats]) => {
          csvContent += `${category},Items: ${stats.count},Qty: ${stats.total_quantity}\n`;
        });
      }
      csvContent += `\n`;
    }

    // Items data
    if (data.items && data.items.length > 0) {
      csvContent += "ITEMS DETAILS\n";
      csvContent +=
        "Name,Category,Current Qty,Unit,Min Qty,Stock Status,Daily Limit,Location,Supplier,Last Updated\n";

      data.items.forEach((item) => {
        csvContent +=
          [
            `"${item.name || ""}"`,
            item.category || "",
            item.current_qty || 0,
            `"${item.unit || ""}"`,
            item.min_qty || 0,
            item.stock_status || "",
            item.daily_limit || "N/A",
            `"${item.location || ""}"`,
            `"${item.supplier || ""}"`,
            item.last_updated
              ? new Date(item.last_updated).toLocaleDateString()
              : "N/A",
          ].join(",") + "\n";
      });
    }

    return csvContent;
  }

  generateStockMovementCSV(data) {
    let csvContent = "STOCK MOVEMENT REPORT\n\n";

    // Summary
    if (data.summary) {
      csvContent += "SUMMARY\n";
      csvContent += "Metric,Value\n";
      csvContent += `Total Transactions,${data.summary.total_transactions || 0}\n`;
      csvContent += `Total In,${data.summary.total_in || 0}\n`;
      csvContent += `Total Out,${data.summary.total_out || 0}\n`;
      csvContent += `Net Change,${(data.summary.total_in || 0) - (data.summary.total_out || 0)}\n`;
      csvContent += `Unique Items,${data.summary.unique_items || 0}\n`;
      csvContent += `Unique Users,${data.summary.unique_users || 0}\n`;

      if (data.summary.transactions_by_type) {
        csvContent += `\nBY TYPE\n`;
        Object.entries(data.summary.transactions_by_type).forEach(
          ([type, stats]) => {
            csvContent += `${type},Count: ${stats.count},Qty: ${stats.quantity}\n`;
          },
        );
      }
      csvContent += `\n`;
    }

    // Transactions data
    if (data.transactions && data.transactions.length > 0) {
      csvContent += "TRANSACTIONS DETAILS\n";
      csvContent +=
        "Date,Item,Category,Type,Quantity,Unit,User,Reason,Reference,Notes\n";

      data.transactions.forEach((t) => {
        csvContent +=
          [
            new Date(t.transaction_date).toLocaleDateString(),
            `"${t.item_name || ""}"`,
            t.category || "",
            t.transaction_type || t.type || "",
            t.quantity || 0,
            `"${t.unit || ""}"`,
            `"${t.user_name || ""}"`,
            `"${t.reason || ""}"`,
            `"${t.reference_document || ""}"`,
            `"${t.notes || ""}"`,
          ].join(",") + "\n";
      });
    }

    return csvContent;
  }

  generateLossAnalysisCSV(data) {
    let csvContent = "LOSS ANALYSIS REPORT\n\n";

    // Summary
    if (data.summary) {
      csvContent += "SUMMARY\n";
      csvContent += "Metric,Value\n";
      csvContent += `Total Losses,${data.summary.total_losses || 0}\n`;
      csvContent += `Total Quantity,${data.summary.total_quantity || 0}\n`;
      csvContent += `Total Value,$${data.summary.total_value || 0}\n`;

      if (data.summary.by_loss_type) {
        csvContent += `\nBY LOSS TYPE\n`;
        Object.entries(data.summary.by_loss_type).forEach(([type, stats]) => {
          csvContent += `${type},Count: ${stats.count},Qty: ${stats.quantity},Value: $${stats.value || 0}\n`;
        });
      }
      csvContent += `\n`;
    }

    // Losses data
    if (data.losses && data.losses.length > 0) {
      csvContent += "LOSSES DETAILS\n";
      csvContent +=
        "Date,Item,Category,Loss Type,Quantity,Unit,Value,Description,Status,Reported By\n";

      data.losses.forEach((loss) => {
        csvContent +=
          [
            new Date(loss.loss_date).toLocaleDateString(),
            `"${loss.item_name || ""}"`,
            loss.category || "",
            loss.loss_type_label || loss.loss_type || "",
            loss.quantity || 0,
            `"${loss.unit || ""}"`,
            loss.estimated_value || 0,
            `"${loss.description || ""}"`,
            loss.status || "",
            `"${loss.reported_by || ""}"`,
          ].join(",") + "\n";
      });
    }

    return csvContent;
  }

  generateItemPerformanceCSV(data) {
    let csvContent = "ITEM PERFORMANCE REPORT\n\n";

    // Summary
    if (data.summary) {
      csvContent += "SUMMARY\n";
      csvContent += "Metric,Value\n";
      csvContent += `Total Items,${data.summary.total_items || 0}\n`;
      csvContent += `Avg Turnover Rate,${data.summary.avg_turnover_rate || 0}%\n`;
      csvContent += `Avg Days of Supply,${data.summary.avg_days_of_supply || 0}\n`;
      csvContent += `Total Incoming,${data.summary.total_incoming || 0}\n`;
      csvContent += `Total Outgoing,${data.summary.total_outgoing || 0}\n`;
      csvContent += `Total Losses,${data.summary.total_losses || 0}\n`;
      csvContent += `Net Change,${(data.summary.total_incoming || 0) - (data.summary.total_outgoing || 0) - (data.summary.total_losses || 0)}\n`;

      if (data.summary.performance_metrics) {
        csvContent += `\nPERFORMANCE METRICS\n`;
        Object.entries(data.summary.performance_metrics).forEach(
          ([level, count]) => {
            csvContent += `${level} Turnover,${count}\n`;
          },
        );
      }
      csvContent += `\n`;
    }

    // Items data
    if (data.items && data.items.length > 0) {
      csvContent += "ITEMS PERFORMANCE DETAILS\n";
      csvContent +=
        "Name,Category,Current Qty,Unit,Min Qty,Turnover %,Days Supply,Demand Level,Total In,Total Out,Total Losses,Net Change\n";

      data.items.forEach((item) => {
        const netChange =
          (item.total_incoming || 0) -
          (item.total_outgoing || 0) -
          (item.total_losses || 0);
        csvContent +=
          [
            `"${item.name || ""}"`,
            item.category || "",
            item.current_qty || 0,
            `"${item.unit || ""}"`,
            item.min_qty || 0,
            `${item.turnover_rate_percentage || 0}%`,
            item.days_of_supply || 0,
            item.demand_level || "",
            item.total_incoming || 0,
            item.total_outgoing || 0,
            item.total_losses || 0,
            netChange,
          ].join(",") + "\n";
      });
    }

    // Top and low performers
    if (data.top_performers && data.top_performers.length > 0) {
      csvContent += "\nTOP PERFORMERS\n";
      csvContent += "Name,Turnover %,Demand Level\n";
      data.top_performers.forEach((item) => {
        csvContent +=
          [
            `"${item.name}"`,
            `${item.turnover_rate_percentage}%`,
            item.demand_level,
          ].join(",") + "\n";
      });
    }

    if (data.low_performers && data.low_performers.length > 0) {
      csvContent += "\nLOW PERFORMERS\n";
      csvContent += "Name,Turnover %,Demand Level\n";
      data.low_performers.forEach((item) => {
        csvContent +=
          [
            `"${item.name}"`,
            `${item.turnover_rate_percentage}%`,
            item.demand_level,
          ].join(",") + "\n";
      });
    }

    return csvContent;
  }

  generateDashboardCSV(data) {
    let csvContent = "DASHBOARD REPORT\n\n";

    // KPIs
    if (data.kpis) {
      csvContent += "KEY PERFORMANCE INDICATORS\n";
      csvContent += "Metric,Value\n";
      csvContent += `Total Items,${data.kpis.total_items || 0}\n`;
      csvContent += `Total Quantity,${data.kpis.total_quantity || 0}\n`;
      csvContent += `Low Stock Items,${data.kpis.low_stock_items || 0}\n`;
      csvContent += `Out of Stock Items,${data.kpis.out_of_stock_items || 0}\n`;
      csvContent += `Today's Transactions,${data.kpis.today_transactions || 0}\n`;
      csvContent += `Today's Stock In,${data.kpis.today_stock_in || 0}\n`;
      csvContent += `Today's Stock Out,${data.kpis.today_stock_out || 0}\n`;
      csvContent += `Monthly Transactions,${data.kpis.monthly_transactions || 0}\n`;
      csvContent += `Monthly Stock In,${data.kpis.monthly_stock_in || 0}\n`;
      csvContent += `Monthly Stock Out,${data.kpis.monthly_stock_out || 0}\n`;
      csvContent += `Total Losses,${data.kpis.total_losses || 0}\n`;
      csvContent += `\n`;
    }

    // Category Distribution
    if (data.category_distribution) {
      csvContent += "CATEGORY DISTRIBUTION\n";
      csvContent += "Category,Items,Total Quantity,Percentage\n";

      Object.entries(data.category_distribution).forEach(
        ([category, stats]) => {
          csvContent +=
            [
              category,
              stats.count || 0,
              stats.total_quantity || 0,
              `${stats.percentage || 0}%`,
            ].join(",") + "\n";
        },
      );
      csvContent += `\n`;
    }

    // User Distribution
    if (data.user_distribution) {
      csvContent += "USER DISTRIBUTION\n";
      csvContent += "Role,Total,Active\n";
      Object.entries(data.user_distribution).forEach(([role, stats]) => {
        csvContent +=
          [role, stats.total || 0, stats.active || 0].join(",") + "\n";
      });
      csvContent += `\n`;
    }

    // Alerts
    if (data.recent_alerts && data.recent_alerts.length > 0) {
      csvContent += "CURRENT ALERTS\n";
      csvContent += "Item,Category,Current Qty,Min Qty,Status,Shortage\n";

      data.recent_alerts.forEach((alert) => {
        csvContent +=
          [
            `"${alert.name || alert.item_name || ""}"`,
            alert.category || "",
            alert.current_qty || 0,
            alert.min_qty || 0,
            alert.stock_status || "LOW",
            alert.required_quantity || alert.min_qty - alert.current_qty || 0,
          ].join(",") + "\n";
      });
      csvContent += `\n`;
    }

    // Recent Transactions
    if (data.recent_transactions && data.recent_transactions.length > 0) {
      csvContent += "RECENT TRANSACTIONS\n";
      csvContent += "Date,Item,Category,Type,Quantity,User,Reason\n";

      data.recent_transactions.forEach((t) => {
        csvContent +=
          [
            new Date(t.transaction_date).toLocaleDateString(),
            `"${t.item_name || ""}"`,
            t.category || "",
            t.transaction_type || t.type || "",
            t.quantity || 0,
            `"${t.user_name || ""}"`,
            `"${t.reason || ""}"`,
          ].join(",") + "\n";
      });
      csvContent += `\n`;
    }

    // Recent Losses
    if (data.recent_losses && data.recent_losses.length > 0) {
      csvContent += "RECENT LOSSES\n";
      csvContent += "Date,Item,Category,Loss Type,Quantity,Reported By\n";

      data.recent_losses.forEach((loss) => {
        csvContent +=
          [
            new Date(loss.loss_date).toLocaleDateString(),
            `"${loss.item_name || ""}"`,
            loss.category || "",
            loss.loss_type || "",
            loss.quantity || 0,
            `"${loss.reported_by || ""}"`,
          ].join(",") + "\n";
      });
    }

    return csvContent;
  }

  generateGenericCSV(data) {
    let csvContent = "DATA REPORT\n\n";

    // Flatten the data structure
    const flattened = this.flattenData(data);

    if (Object.keys(flattened).length > 0) {
      const headers = Object.keys(flattened);
      csvContent += headers.join(",") + "\n";

      const maxRows = Math.max(
        ...Object.values(flattened).map((arr) => arr.length),
      );
      for (let i = 0; i < maxRows; i++) {
        const row = headers.map((header) => {
          const value = flattened[header][i];
          if (value === null || value === undefined) return "";
          if (
            typeof value === "string" &&
            (value.includes(",") || value.includes('"'))
          ) {
            return `"${value.replace(/"/g, '""')}"`;
          }
          return value;
        });
        csvContent += row.join(",") + "\n";
      }
    }

    return csvContent;
  }

  // ==================== EXCEL GENERATION ====================

  async generateExcel(data, reportType) {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "School Stock Management System";
    workbook.created = new Date();
    workbook.modified = new Date();

    // Add metadata sheet
    const infoSheet = workbook.addWorksheet("Report Info");
    infoSheet.addRow(["School Stock Management System"]);
    infoSheet.addRow([this.formatReportType(reportType)]);
    infoSheet.addRow([`Generated: ${new Date().toLocaleString()}`]);
    infoSheet.addRow([`Time Period: ${data.timePeriod || "N/A"}`]);
    infoSheet.addRow([]);

    if (data.filters_applied) {
      infoSheet.addRow(["Filters Applied:"]);
      Object.entries(data.filters_applied).forEach(([key, value]) => {
        if (value) infoSheet.addRow([key, value.toString()]);
      });
    }

    // Add summary sheet
    const summarySheet = workbook.addWorksheet("Summary");
    this.addSummaryToExcel(summarySheet, data, reportType);

    // Add data sheet based on report type
    const dataSheet = workbook.addWorksheet("Data");
    switch (reportType) {
      case "stock-level":
      case "stock_level":
        this.addStockLevelExcel(dataSheet, data);
        break;
      case "stock-movement":
      case "stock_movement":
        this.addStockMovementExcel(dataSheet, data);
        break;
      case "loss-analysis":
      case "loss_analysis":
        this.addLossAnalysisExcel(dataSheet, data);
        break;
      case "item-performance":
      case "item_performance":
        this.addItemPerformanceExcel(dataSheet, data);
        break;
      case "dashboard":
        this.addDashboardExcel(dataSheet, data);
        break;
    }

    // Auto-fit columns
    workbook.eachSheet((sheet) => {
      sheet.columns.forEach((column) => {
        column.width = 15;
      });
    });

    // Generate buffer
    return await workbook.xlsx.writeBuffer();
  }

  addSummaryToExcel(sheet, data, reportType) {
    sheet.addRow([`${this.formatReportType(reportType)} - Summary`]);
    sheet.addRow([]);

    switch (reportType) {
      case "stock-level":
      case "stock_level":
        if (data.summary) {
          sheet.addRow(["Total Items:", data.summary.total_items || 0]);
          sheet.addRow(["Total Quantity:", data.summary.total_quantity || 0]);
          sheet.addRow(["Low Stock:", data.summary.low_stock_count || 0]);
          sheet.addRow(["Warning:", data.summary.warning_stock_count || 0]);
          sheet.addRow(["OK:", data.summary.ok_stock_count || 0]);
          sheet.addRow(["High Stock:", data.summary.high_stock_count || 0]);
        }
        break;

      case "stock-movement":
      case "stock_movement":
        if (data.summary) {
          sheet.addRow([
            "Total Transactions:",
            data.summary.total_transactions || 0,
          ]);
          sheet.addRow(["Total In:", data.summary.total_in || 0]);
          sheet.addRow(["Total Out:", data.summary.total_out || 0]);
          sheet.addRow([
            "Net Change:",
            (data.summary.total_in || 0) - (data.summary.total_out || 0),
          ]);
          sheet.addRow(["Unique Items:", data.summary.unique_items || 0]);
        }
        break;

      case "loss-analysis":
      case "loss_analysis":
        if (data.summary) {
          sheet.addRow(["Total Losses:", data.summary.total_losses || 0]);
          sheet.addRow(["Total Quantity:", data.summary.total_quantity || 0]);
          sheet.addRow(["Total Value:", `$${data.summary.total_value || 0}`]);
        }
        break;

      case "item-performance":
      case "item_performance":
        if (data.summary) {
          sheet.addRow(["Total Items:", data.summary.total_items || 0]);
          sheet.addRow([
            "Avg Turnover:",
            `${data.summary.avg_turnover_rate || 0}%`,
          ]);
          sheet.addRow([
            "Avg Days Supply:",
            data.summary.avg_days_of_supply || 0,
          ]);
          sheet.addRow(["Total Outgoing:", data.summary.total_outgoing || 0]);
          sheet.addRow([
            "High Turnover:",
            data.summary.performance_metrics?.high_turnover || 0,
          ]);
          sheet.addRow([
            "Medium Turnover:",
            data.summary.performance_metrics?.medium_turnover || 0,
          ]);
          sheet.addRow([
            "Low Turnover:",
            data.summary.performance_metrics?.low_turnover || 0,
          ]);
        }
        break;

      case "dashboard":
        if (data.kpis) {
          sheet.addRow(["Total Items:", data.kpis.total_items || 0]);
          sheet.addRow(["Low Stock:", data.kpis.low_stock_items || 0]);
          sheet.addRow(["Out of Stock:", data.kpis.out_of_stock_items || 0]);
          sheet.addRow([
            "Today's Transactions:",
            data.kpis.today_transactions || 0,
          ]);
          sheet.addRow([
            "Monthly Transactions:",
            data.kpis.monthly_transactions || 0,
          ]);
        }
        break;
    }
  }

  addStockLevelExcel(sheet, data) {
    if (data.items && data.items.length > 0) {
      sheet.addRow([
        "Name",
        "Category",
        "Current Qty",
        "Unit",
        "Min Qty",
        "Status",
        "Location",
        "Supplier",
      ]);

      data.items.forEach((item) => {
        sheet.addRow([
          item.name || "",
          item.category || "",
          item.current_qty || 0,
          item.unit || "",
          item.min_qty || 0,
          item.stock_status || "",
          item.location || "",
          item.supplier || "",
        ]);
      });
    }
  }

  addStockMovementExcel(sheet, data) {
    if (data.transactions && data.transactions.length > 0) {
      sheet.addRow([
        "Date",
        "Item",
        "Category",
        "Type",
        "Quantity",
        "Unit",
        "User",
        "Reason",
      ]);

      data.transactions.forEach((t) => {
        sheet.addRow([
          new Date(t.transaction_date).toLocaleDateString(),
          t.item_name || "",
          t.category || "",
          t.transaction_type || t.type || "",
          t.quantity || 0,
          t.unit || "",
          t.user_name || "",
          t.reason || "",
        ]);
      });
    }
  }

  addLossAnalysisExcel(sheet, data) {
    if (data.losses && data.losses.length > 0) {
      sheet.addRow([
        "Date",
        "Item",
        "Category",
        "Loss Type",
        "Quantity",
        "Unit",
        "Value",
        "Status",
        "Reported By",
      ]);

      data.losses.forEach((loss) => {
        sheet.addRow([
          new Date(loss.loss_date).toLocaleDateString(),
          loss.item_name || "",
          loss.category || "",
          loss.loss_type_label || loss.loss_type || "",
          loss.quantity || 0,
          loss.unit || "",
          loss.estimated_value || 0,
          loss.status || "",
          loss.reported_by || "",
        ]);
      });
    }
  }

  addItemPerformanceExcel(sheet, data) {
    if (data.items && data.items.length > 0) {
      sheet.addRow([
        "Name",
        "Category",
        "Current Qty",
        "Unit",
        "Turnover %",
        "Days Supply",
        "Demand Level",
        "Total Out",
      ]);

      data.items.forEach((item) => {
        sheet.addRow([
          item.name || "",
          item.category || "",
          item.current_qty || 0,
          item.unit || "",
          `${item.turnover_rate_percentage || 0}%`,
          item.days_of_supply || 0,
          item.demand_level || "",
          item.total_outgoing || 0,
        ]);
      });
    }
  }

  addDashboardExcel(sheet, data) {
    let rowNum = 1;

    // Alerts
    if (data.recent_alerts && data.recent_alerts.length > 0) {
      sheet.addRow(["ALERTS"]);
      sheet.addRow(["Item", "Category", "Current", "Min", "Status"]);

      data.recent_alerts.forEach((alert) => {
        sheet.addRow([
          alert.name || alert.item_name || "",
          alert.category || "",
          alert.current_qty || 0,
          alert.min_qty || 0,
          alert.stock_status || "LOW",
        ]);
      });
      rowNum += data.recent_alerts.length + 2;
    }

    // Recent Transactions
    if (data.recent_transactions && data.recent_transactions.length > 0) {
      sheet.addRow([""]);
      sheet.addRow(["RECENT TRANSACTIONS"]);
      sheet.addRow(["Date", "Item", "Type", "Quantity", "User"]);

      data.recent_transactions.forEach((t) => {
        sheet.addRow([
          new Date(t.transaction_date).toLocaleDateString(),
          t.item_name || "",
          t.transaction_type || t.type || "",
          t.quantity || 0,
          t.user_name || "",
        ]);
      });
    }
  }

  // ==================== PDF GENERATION ====================

  async generatePDF(data, reportType) {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          margin: 50,
          size: "A4",
          info: {
            Title: `${this.formatReportType(reportType)} Report`,
            Author: "School Stock Management System",
            Subject: "Stock Management Report",
            Keywords: "stock, inventory, report",
            CreationDate: new Date(),
          },
        });

        const buffers = [];

        doc.on("data", buffers.push.bind(buffers));
        doc.on("end", () => {
          const pdfData = Buffer.concat(buffers);
          resolve(pdfData);
        });
        doc.on("error", reject);

        // Add header
        doc
          .fontSize(20)
          .font("Helvetica-Bold")
          .text("SCHOOL STOCK MANAGEMENT SYSTEM", { align: "center" });

        doc.moveDown();
        doc.fontSize(16).text(this.formatReportType(reportType).toUpperCase(), {
          align: "center",
        });

        doc.moveDown();
        doc.fontSize(10).text(`Generated: ${new Date().toLocaleString()}`, {
          align: "center",
        });

        doc.moveDown();
        doc.fontSize(10).text(`Time Period: ${data.timePeriod || "N/A"}`, {
          align: "center",
        });

        doc.moveDown();
        doc.moveDown();

        // Add summary section
        doc
          .fontSize(14)
          .font("Helvetica-Bold")
          .text("SUMMARY", { underline: true });

        doc.moveDown(0.5);
        doc.fontSize(10).font("Helvetica");

        this.addPDFSummary(doc, data, reportType);

        // Add data section
        doc.addPage();
        doc
          .fontSize(14)
          .font("Helvetica-Bold")
          .text("DETAILS", { underline: true });

        doc.moveDown();
        this.addPDFDetails(doc, data, reportType);

        doc.end();
      } catch (error) {
        console.error("PDF generation error:", error);
        reject(new Error(`Failed to generate PDF: ${error.message}`));
      }
    });
  }

  addPDFSummary(doc, data, reportType) {
    switch (reportType) {
      case "stock-level":
      case "stock_level":
        if (data.summary) {
          doc.text(`Total Items: ${data.summary.total_items || 0}`);
          doc.text(`Total Quantity: ${data.summary.total_quantity || 0}`);
          doc.text(`Low Stock Items: ${data.summary.low_stock_count || 0}`);
          doc.text(`Warning Stock: ${data.summary.warning_stock_count || 0}`);
          doc.text(`OK Stock: ${data.summary.ok_stock_count || 0}`);
          doc.text(`High Stock: ${data.summary.high_stock_count || 0}`);
        }
        break;

      case "stock-movement":
      case "stock_movement":
        if (data.summary) {
          doc.text(
            `Total Transactions: ${data.summary.total_transactions || 0}`,
          );
          doc.text(`Total In: ${data.summary.total_in || 0}`);
          doc.text(`Total Out: ${data.summary.total_out || 0}`);
          doc.text(
            `Net Change: ${(data.summary.total_in || 0) - (data.summary.total_out || 0)}`,
          );
          doc.text(`Unique Items: ${data.summary.unique_items || 0}`);
        }
        break;

      case "loss-analysis":
      case "loss_analysis":
        if (data.summary) {
          doc.text(`Total Losses: ${data.summary.total_losses || 0}`);
          doc.text(`Total Quantity: ${data.summary.total_quantity || 0}`);
          doc.text(`Total Value: $${data.summary.total_value || 0}`);

          if (data.summary.by_loss_type) {
            doc.moveDown();
            doc.text("By Loss Type:");
            Object.entries(data.summary.by_loss_type).forEach(
              ([type, stats]) => {
                doc.text(
                  `  ${type}: ${stats.count} incidents, ${stats.quantity} units`,
                );
              },
            );
          }
        }
        break;

      case "item-performance":
      case "item_performance":
        if (data.summary) {
          doc.text(`Total Items: ${data.summary.total_items || 0}`);
          doc.text(
            `Avg Turnover Rate: ${data.summary.avg_turnover_rate || 0}%`,
          );
          doc.text(
            `Avg Days of Supply: ${data.summary.avg_days_of_supply || 0}`,
          );
          doc.text(`Total Outgoing: ${data.summary.total_outgoing || 0}`);

          if (data.summary.performance_metrics) {
            doc.moveDown();
            doc.text("Performance Distribution:");
            doc.text(
              `  High Turnover: ${data.summary.performance_metrics.high_turnover || 0}`,
            );
            doc.text(
              `  Medium Turnover: ${data.summary.performance_metrics.medium_turnover || 0}`,
            );
            doc.text(
              `  Low Turnover: ${data.summary.performance_metrics.low_turnover || 0}`,
            );
          }
        }
        break;

      case "dashboard":
        if (data.kpis) {
          doc.text(`Total Items: ${data.kpis.total_items || 0}`);
          doc.text(`Low Stock Items: ${data.kpis.low_stock_items || 0}`);
          doc.text(`Out of Stock: ${data.kpis.out_of_stock_items || 0}`);
          doc.text(
            `Today's Transactions: ${data.kpis.today_transactions || 0}`,
          );
          doc.text(
            `Monthly Transactions: ${data.kpis.monthly_transactions || 0}`,
          );
          doc.text(`Total Losses: ${data.kpis.total_losses || 0}`);
        }
        break;
    }
  }

  addPDFDetails(doc, data, reportType) {
    let items = [];

    switch (reportType) {
      case "stock-level":
      case "stock_level":
        items = (data.items || []).slice(0, 50);
        items.forEach((item, index) => {
          if (index > 0 && index % 20 === 0) doc.addPage();
          doc
            .fontSize(9)
            .text(
              `${item.name} - ${item.category}: ${item.current_qty} ${item.unit} (${item.stock_status})`,
            );
        });
        break;

      case "stock-movement":
      case "stock_movement":
        items = (data.transactions || []).slice(0, 50);
        items.forEach((t, index) => {
          if (index > 0 && index % 20 === 0) doc.addPage();
          doc
            .fontSize(9)
            .text(
              `${new Date(t.transaction_date).toLocaleDateString()} - ${t.item_name}: ` +
                `${t.transaction_type || t.type} ${t.quantity} ${t.unit || ""} (${t.user_name})`,
            );
        });
        break;

      case "loss-analysis":
      case "loss_analysis":
        items = (data.losses || []).slice(0, 50);
        items.forEach((loss, index) => {
          if (index > 0 && index % 20 === 0) doc.addPage();
          doc
            .fontSize(9)
            .text(
              `${new Date(loss.loss_date).toLocaleDateString()} - ${loss.item_name}: ` +
                `${loss.loss_type} ${loss.quantity} ${loss.unit || ""} - ${loss.reported_by}`,
            );
        });
        break;

      case "item-performance":
      case "item_performance":
        items = (data.items || []).slice(0, 50);
        items.forEach((item, index) => {
          if (index > 0 && index % 20 === 0) doc.addPage();
          doc
            .fontSize(9)
            .text(
              `${item.name} - Turnover: ${item.turnover_rate_percentage}%, ` +
                `Demand: ${item.demand_level}, Days Supply: ${item.days_of_supply}`,
            );
        });
        break;

      case "dashboard":
        // Show alerts
        if (data.recent_alerts && data.recent_alerts.length > 0) {
          doc.fontSize(10).font("Helvetica-Bold").text("Alerts:");
          doc.fontSize(9).font("Helvetica");
          data.recent_alerts.slice(0, 10).forEach((alert) => {
            doc.text(
              `  ${alert.name}: ${alert.current_qty}/${alert.min_qty} (${alert.stock_status})`,
            );
          });
          doc.moveDown();
        }

        // Show recent transactions
        if (data.recent_transactions && data.recent_transactions.length > 0) {
          doc.fontSize(10).font("Helvetica-Bold").text("Recent Transactions:");
          doc.fontSize(9).font("Helvetica");
          data.recent_transactions.slice(0, 10).forEach((t) => {
            doc.text(
              `  ${new Date(t.transaction_date).toLocaleDateString()} - ${t.item_name}: ` +
                `${t.transaction_type || t.type} ${t.quantity}`,
            );
          });
        }
        break;
    }

    if (this.getTotalRecords(data, reportType) > items.length) {
      doc.moveDown();
      doc
        .fontSize(9)
        .text(
          `... and ${this.getTotalRecords(data, reportType) - items.length} more records`,
        );
    }
  }

  // ==================== HELPER METHODS ====================

  formatReportType(reportType) {
    return reportType
      .replace(/-/g, " ")
      .replace(/_/g, " ")
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }

  getTimePeriodLabel(filters) {
    if (filters.start_date && filters.end_date) {
      return `${new Date(filters.start_date).toLocaleDateString()} to ${new Date(filters.end_date).toLocaleDateString()}`;
    } else if (filters.period) {
      const days = parseInt(filters.period);
      if (days === 1) return "Today";
      if (days === 7) return "Last 7 days";
      if (days === 30) return "Last 30 days";
      if (days === 90) return "Last 90 days";
      return `Last ${days} days`;
    }
    return "All time";
  }

  getTotalRecords(data, reportType) {
    switch (reportType) {
      case "stock-level":
      case "stock_level":
        return data.items?.length || 0;
      case "stock-movement":
      case "stock_movement":
        return data.transactions?.length || 0;
      case "loss-analysis":
      case "loss_analysis":
        return data.losses?.length || 0;
      case "item-performance":
      case "item_performance":
        return data.items?.length || 0;
      case "dashboard":
        return (
          (data.recent_transactions?.length || 0) +
          (data.recent_losses?.length || 0) +
          (data.recent_alerts?.length || 0)
        );
      default:
        return 0;
    }
  }

  flattenData(obj, prefix = "", result = {}) {
    if (Array.isArray(obj)) {
      obj.forEach((item, index) => {
        this.flattenData(item, `${prefix}[${index}]`, result);
      });
    } else if (obj !== null && typeof obj === "object") {
      Object.entries(obj).forEach(([key, value]) => {
        const newKey = prefix ? `${prefix}.${key}` : key;
        if (Array.isArray(value)) {
          value.forEach((item, index) => {
            this.flattenData(item, `${newKey}[${index}]`, result);
          });
        } else if (value !== null && typeof value === "object") {
          this.flattenData(value, newKey, result);
        } else {
          if (!result[newKey]) result[newKey] = [];
          result[newKey].push(value);
        }
      });
    } else {
      if (!result[prefix]) result[prefix] = [];
      result[prefix].push(obj);
    }
    return result;
  }

  // Advanced export with custom options
  async advancedExport(reportType, format, options = {}) {
    const {
      dateRange = "monthly",
      customStart = null,
      customEnd = null,
      category = null,
      status = null,
      lossType = null,
      transactionType = null,
      itemId = null,
      userId = null,
      limit = 1000,
    } = options;

    // Build filters based on options
    const filters = { limit };

    // Set date range
    const today = new Date();
    switch (dateRange) {
      case "today":
        filters.start_date = today.toISOString().split("T")[0];
        filters.end_date = today.toISOString().split("T")[0];
        break;
      case "yesterday":
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);
        filters.start_date = yesterday.toISOString().split("T")[0];
        filters.end_date = yesterday.toISOString().split("T")[0];
        break;
      case "weekly":
        const lastWeek = new Date(today);
        lastWeek.setDate(today.getDate() - 7);
        filters.start_date = lastWeek.toISOString().split("T")[0];
        filters.end_date = today.toISOString().split("T")[0];
        break;
      case "monthly":
        const lastMonth = new Date(today);
        lastMonth.setDate(today.getDate() - 30);
        filters.start_date = lastMonth.toISOString().split("T")[0];
        filters.end_date = today.toISOString().split("T")[0];
        break;
      case "quarterly":
        const lastQuarter = new Date(today);
        lastQuarter.setDate(today.getDate() - 90);
        filters.start_date = lastQuarter.toISOString().split("T")[0];
        filters.end_date = today.toISOString().split("T")[0];
        break;
      case "yearly":
        const lastYear = new Date(today);
        lastYear.setDate(today.getDate() - 365);
        filters.start_date = lastYear.toISOString().split("T")[0];
        filters.end_date = today.toISOString().split("T")[0];
        break;
      case "custom":
        if (customStart && customEnd) {
          filters.start_date = customStart;
          filters.end_date = customEnd;
        }
        break;
    }

    // Apply other filters
    if (category) filters.category = category;
    if (status) filters.status = status;
    if (lossType) filters.loss_type = lossType;
    if (transactionType) filters.type = transactionType;
    if (itemId) filters.item_id = itemId;
    if (userId) filters.user_id = userId;

    console.log(`Advanced export filters:`, filters);

    // Call regular export with the built filters
    return await this.exportReport(reportType, format, filters);
  }

  // Simple export for backward compatibility
  async simpleExport(reportType, format, filters = {}) {
    return this.exportReport(reportType, format, filters);
  }
}

module.exports = new ExportService();
