import React, { useState, useEffect, useCallback } from "react";
import DashboardWrapper from "../../components/dashboardlayout";
import {
  Search,
  Package,
  Utensils,
  Wrench,
  AlertTriangle,
  CheckCircle,
  X,
  Download,
  BarChart3,
  TrendingDown,
  AlertCircle,
  Clock,
  ShieldAlert,
  Info,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { itemsApi, stockApi, lossesApi } from "../../../services/api";

// Modal component
const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  onSave,
  saveText = "Confirm",
  saveButtonClass = "bg-blue-600 hover:bg-blue-700",
  showFooter = true,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b sticky top-0 bg-white">
          <h3 className="text-xl font-bold text-gray-800">{title}</h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
            type="button"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
        {showFooter && (
          <div className="flex justify-end space-x-3 p-6 border-t sticky bottom-0 bg-white">
            <button
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
              type="button"
            >
              Cancel
            </button>
            <button
              onClick={onSave}
              className={`px-4 py-2 text-white rounded-lg transition ${saveButtonClass}`}
              type="button"
            >
              {saveText}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// Warning Modal for daily limit exceeded
const WarningModal = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  details,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-md">
        <div className="p-6">
          <div className="flex items-center space-x-3 mb-4">
            <div className="p-2 bg-yellow-100 rounded-full">
              <AlertTriangle className="w-6 h-6 text-yellow-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-800">{title}</h3>
          </div>

          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
            <p className="text-gray-700 mb-3">{message}</p>
            {details && (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Daily Limit:</span>
                  <span className="font-medium">
                    {details.daily_limit} {details.unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Already Used Today:</span>
                  <span className="font-medium">
                    {details.already_used} {details.unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Requested Quantity:</span>
                  <span className="font-medium">
                    {details.requested} {details.unit}
                  </span>
                </div>
                <div className="flex justify-between text-red-600">
                  <span>Would Exceed By:</span>
                  <span className="font-bold">
                    {details.exceeded_by} {details.unit}
                  </span>
                </div>
              </div>
            )}
          </div>

          <p className="text-sm text-gray-600 mb-6">
            This transaction will be recorded with a warning flag. Are you sure
            you want to proceed?
          </p>

          <div className="flex justify-end space-x-3">
            <button
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
              type="button"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition"
              type="button"
            >
              Proceed Anyway
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const StockOutPage = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [showStockOutModal, setShowStockOutModal] = useState(false);
  const [showLostItemModal, setShowLostItemModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [expandedItemId, setExpandedItemId] = useState(null);

  // Daily limit warning state
  const [showLimitWarning, setShowLimitWarning] = useState(false);
  const [limitWarningData, setLimitWarningData] = useState(null);
  const [pendingStockOut, setPendingStockOut] = useState(null);

  const [stockOutData, setStockOutData] = useState({
    quantity: "",
    reason: "",
    notes: "",
  });

  const [lostItemData, setLostItemData] = useState({
    quantity: "",
    lossType: "damaged",
    description: "",
    date: new Date().toISOString().split("T")[0],
  });

  const categories = [
    { id: "all", name: "All Items", icon: Package, color: "bg-gray-500" },
    { id: "food", name: "Food", icon: Utensils, color: "bg-green-500" },
    { id: "equipment", name: "Equipment", icon: Package, color: "bg-blue-500" },
    { id: "tools", name: "Tools", icon: Wrench, color: "bg-purple-500" },
  ];

  const lossTypes = [
    {
      id: "damaged",
      name: "Damaged",
      icon: AlertTriangle,
      color: "bg-red-500",
    },
    { id: "stolen", name: "Stolen", icon: ShieldAlert, color: "bg-orange-500" },
    { id: "expired", name: "Expired", icon: Clock, color: "bg-yellow-500" },
  ];

  // Get current user from localStorage
  const getCurrentUser = () => {
    try {
      const userStr = localStorage.getItem("user");
      if (userStr) {
        const user = JSON.parse(userStr);
        return user;
      }
    } catch (error) {
      console.error("Error parsing user from localStorage:", error);
    }
    return null;
  };

  // Get user ID helper function
  const getUserId = () => {
    const user = getCurrentUser();
    return user?.id || user?._id;
  };

  // Check daily limit for an item
  const checkDailyLimit = async (itemId, quantity) => {
    try {
      const response = await stockApi.checkDailyLimit(itemId, quantity);
      return response;
    } catch (error) {
      console.error("Error checking daily limit:", error);
      return { within_limit: true };
    }
  };

  // Fetch items from API
  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {
        include_daily_limit_status: true,
      };
      if (selectedCategory !== "all") params.category = selectedCategory;
      if (searchTerm) params.search = searchTerm;

      const response = await itemsApi.getAllItems(params);
      const data = response?.data || response || [];
      setItems(Array.isArray(data) ? data : []);
    } catch (error) {
      setError(error.message);
      console.error("Error fetching items:", error);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, searchTerm]);

  // Fetch items on component mount and when filters change
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      fetchItems();
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [fetchItems]);

  // Clear success message after 5 seconds
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  // Filter items
  const filteredItems = Array.isArray(items)
    ? items.filter((item) => {
        const matchesSearch =
          item.name?.toLowerCase().includes(searchTerm.toLowerCase()) || false;
        const matchesCategory =
          selectedCategory === "all" || item.category === selectedCategory;
        return matchesSearch && matchesCategory;
      })
    : [];

  // Calculate stats
  const calculateStats = () => {
    const safeItems = Array.isArray(items) ? items : [];
    const foodItems = safeItems.filter((item) => item.category === "food");

    // Calculate items with exceeded daily limits
    const exceededLimits = foodItems.filter(
      (item) => item.daily_limit_status?.is_exceeded,
    ).length;

    return {
      totalItems: safeItems.length,
      foodItems: foodItems.length,
      equipmentItems: safeItems.filter((item) => item.category === "equipment")
        .length,
      toolsItems: safeItems.filter((item) => item.category === "tools").length,
      exceededLimits,
    };
  };

  const stats = calculateStats();

  // Helper function to handle number input changes
  const handleNumberChange = (setter, value) => {
    if (value === "") {
      setter("");
    } else {
      const num = parseFloat(value);
      if (!isNaN(num) && num >= 0) {
        setter(num);
      }
    }
  };

  // Handle stock out click
  const handleStockOutClick = (item) => {
    setSelectedItem(item);
    const defaultQty = item.category === "food" ? item.dailyLimit || 0 : "";
    setStockOutData({
      quantity: defaultQty > 0 ? defaultQty.toString() : "",
      reason: "",
      notes: "",
    });
    setShowStockOutModal(true);
  };

  const handleLostItemClick = (item) => {
    setSelectedItem(item);
    setLostItemData({
      quantity: "",
      lossType: "damaged",
      description: "",
      date: new Date().toISOString().split("T")[0],
    });
    setShowLostItemModal(true);
  };

  // Handle stock out with daily limit check
  const handleStockOutSubmit = async () => {
    const quantity = parseFloat(stockOutData.quantity);

    if (!selectedItem || isNaN(quantity) || quantity <= 0) {
      alert("Please enter a valid quantity");
      return;
    }

    if (quantity > selectedItem.currentQty) {
      alert(
        `Stock out quantity cannot exceed current stock. Available: ${selectedItem.currentQty} ${selectedItem.unit}`,
      );
      return;
    }

    // Require reason for stock out
    if (!stockOutData.reason.trim()) {
      alert("Please provide a reason for stock out");
      return;
    }

    // Check daily limit for food items
    if (selectedItem.category === "food" && selectedItem.dailyLimit) {
      const limitCheck = await checkDailyLimit(selectedItem.id, quantity);

      if (!limitCheck.within_limit) {
        // Store pending stock out and show warning
        setPendingStockOut({
          item: selectedItem,
          quantity,
          reason: stockOutData.reason,
          notes: stockOutData.notes,
        });
        setLimitWarningData({
          daily_limit: limitCheck.daily_limit,
          already_used: limitCheck.current_usage.used_today,
          requested: quantity,
          exceeded_by:
            limitCheck.current_usage.total_after_transaction -
            limitCheck.daily_limit,
          unit: limitCheck.unit,
        });
        setShowLimitWarning(true);
        setShowStockOutModal(false);
        return;
      }
    }

    // Proceed with stock out
    await processStockOut(
      selectedItem,
      quantity,
      stockOutData.reason,
      stockOutData.notes,
    );
  };

  // Process stock out after confirmation
  const processStockOut = async (
    item,
    quantity,
    reason,
    notes,
    skipLimitCheck = false,
  ) => {
    try {
      const userId = getUserId();

      if (!userId) {
        alert("User not authenticated. Please log in again.");
        return;
      }

      const response = await stockApi.stockOut(
        item.id,
        quantity,
        reason,
        notes,
        userId,
        skipLimitCheck,
      );

      setShowStockOutModal(false);
      setSelectedItem(null);
      setStockOutData({ quantity: "", reason: "", notes: "" });
      setPendingStockOut(null);
      await fetchItems();

      // Show success message with warning if applicable
      if (response?.warning === "DAILY_LIMIT_EXCEEDED") {
        setSuccessMessage(
          `Stock out recorded successfully! Note: Daily limit was exceeded by ${response.daily_limit_info.exceeded_by} ${item.unit}.`,
        );
      } else {
        setSuccessMessage("Stock out recorded successfully!");
      }
    } catch (error) {
      console.error("Stock out error:", error);
      alert(
        `Failed to record stock out: ${error.message || "Please try again"}`,
      );
    }
  };

  // Handle confirmation of limit exceeded
  const handleLimitExceededConfirm = async () => {
    setShowLimitWarning(false);
    if (pendingStockOut) {
      await processStockOut(
        pendingStockOut.item,
        pendingStockOut.quantity,
        pendingStockOut.reason,
        pendingStockOut.notes,
        true,
      );
    }
  };

  const handleLostItemSubmit = async () => {
    const quantity = parseFloat(lostItemData.quantity);

    if (!selectedItem || isNaN(quantity) || quantity <= 0) {
      alert("Please enter a valid quantity");
      return;
    }

    if (quantity > selectedItem.currentQty) {
      alert(
        `Lost quantity cannot exceed current stock. Available: ${selectedItem.currentQty} ${selectedItem.unit}`,
      );
      return;
    }

    if (!lostItemData.description.trim()) {
      alert("Please provide a description for the loss");
      return;
    }

    try {
      const userId = getUserId();

      if (!userId) {
        alert("User not authenticated. Please log in again.");
        return;
      }

      await lossesApi.reportLoss(
        selectedItem.id,
        quantity,
        lostItemData.lossType,
        lostItemData.description,
        userId,
        lostItemData.date,
      );

      setShowLostItemModal(false);
      setSelectedItem(null);
      setLostItemData({
        quantity: "",
        lossType: "damaged",
        description: "",
        date: new Date().toISOString().split("T")[0],
      });
      await fetchItems();

      setSuccessMessage("Loss recorded successfully!");
    } catch (error) {
      console.error("Loss recording error:", error);
      alert(`Failed to record loss: ${error.message || "Please try again"}`);
    }
  };

  // Get category color
  const getCategoryColor = (category) => {
    const cat = categories.find((c) => c.id === category);
    return cat ? cat.color : "bg-gray-500";
  };

  // Check if item is food
  const isFoodItem = (item) => item.category === "food";

  // Get status for item
  const getItemStatus = (item) => {
    if (!isFoodItem(item)) {
      return {
        color: "bg-blue-100 text-blue-800",
        text: "Equipment/Tool",
        icon: Info,
      };
    }

    const dailyLimitStatus = item.daily_limit_status;
    const isLowStock = item.currentQty <= item.minQty;
    const isCritical = item.currentQty <= item.minQty * 0.5;

    // Check if daily limit is exceeded
    if (dailyLimitStatus?.is_exceeded) {
      return {
        color: "bg-orange-100 text-orange-800",
        text: "Limit Exceeded",
        icon: AlertTriangle,
      };
    }

    if (isCritical) {
      return {
        color: "bg-red-100 text-red-800",
        text: "Critical",
        icon: AlertTriangle,
      };
    }
    if (isLowStock) {
      return {
        color: "bg-yellow-100 text-yellow-800",
        text: "Low Stock",
        icon: AlertCircle,
      };
    }
    return {
      color: "bg-green-100 text-green-800",
      text: "Sufficient",
      icon: CheckCircle,
    };
  };

 
  if (loading && (!items || items.length === 0)) {
    return (
      <DashboardWrapper>
        <div className="min-h-screen bg-gray-50 p-6 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading items...</p>
          </div>
        </div>
      </DashboardWrapper>
    );
  }

  return (
    <DashboardWrapper>
      <div className="min-h-screen bg-gray-50 p-4 md:p-6">
        {/* Header */}
        <div className="mb-6 md:mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-800">
                Stock Out
              </h1>
              <p className="text-gray-600 mt-1 md:mt-2">
                Process stock usage and record lost items
              </p>
            </div>
          </div>

          {/* Error and Success Messages */}
          {error && (
            <div className="mt-4 p-3 bg-red-100 text-red-700 rounded-lg flex items-center space-x-2">
              <AlertCircle className="w-5 h-5" />
              <span>Error: {error}</span>
            </div>
          )}

          {successMessage && (
            <div className="mt-4 p-3 bg-green-100 text-green-700 rounded-lg flex items-center space-x-2">
              <CheckCircle className="w-5 h-5" />
              <span>{successMessage}</span>
            </div>
          )}
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-xl shadow p-4 md:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm opacity-90">Total Items</p>
                <p className="text-xl md:text-2xl lg:text-3xl font-bold mt-1 md:mt-2">
                  {stats.totalItems}
                </p>
              </div>
              <Package className="w-8 h-8 md:w-10 md:h-10 lg:w-12 lg:h-12 opacity-80" />
            </div>
          </div>
          <div className="bg-gradient-to-r from-green-500 to-green-600 text-white rounded-xl shadow p-4 md:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm opacity-90">Food Items</p>
                <p className="text-xl md:text-2xl lg:text-3xl font-bold mt-1 md:mt-2">
                  {stats.foodItems}
                </p>
              </div>
              <Utensils className="w-8 h-8 md:w-10 md:h-10 lg:w-12 lg:h-12 opacity-80" />
            </div>
          </div>
          <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-xl shadow p-4 md:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm opacity-90">Equipment & Tools</p>
                <p className="text-xl md:text-2xl lg:text-3xl font-bold mt-1 md:mt-2">
                  {stats.equipmentItems + stats.toolsItems}
                </p>
              </div>
              <Wrench className="w-8 h-8 md:w-10 md:h-10 lg:w-12 lg:h-12 opacity-80" />
            </div>
          </div>
          <div
            className={`bg-gradient-to-r ${stats.exceededLimits > 0 ? "from-orange-500 to-orange-600" : "from-gray-500 to-gray-600"} text-white rounded-xl shadow p-4 md:p-6`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm opacity-90">Limit Exceeded Today</p>
                <p className="text-xl md:text-2xl lg:text-3xl font-bold mt-1 md:mt-2">
                  {stats.exceededLimits}
                </p>
              </div>
              <AlertTriangle className="w-8 h-8 md:w-10 md:h-10 lg:w-12 lg:h-12 opacity-80" />
            </div>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="mb-6 bg-white rounded-xl shadow p-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Search */}
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="text"
                placeholder="Search items by name..."
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            {/* Category Filters */}
            <div className="flex space-x-2 overflow-x-auto pb-1">
              {categories.map((category) => (
                <button
                  key={category.id}
                  onClick={() => setSelectedCategory(category.id)}
                  className={`flex items-center space-x-2 px-3 py-2 rounded-lg whitespace-nowrap transition ${
                    selectedCategory === category.id
                      ? "bg-blue-100 text-blue-700 border border-blue-300"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                  type="button"
                >
                  <div
                    className={`w-2 h-2 md:w-3 md:h-3 rounded-full ${category.color}`}
                  ></div>
                  <span className="text-sm md:text-base">{category.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Items Table */}
        <div className="bg-white rounded-xl shadow overflow-hidden">
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <Package className="w-12 h-12 mx-auto text-gray-400" />
              <p className="mt-4">No items found. Try changing your filters.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 md:px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Item Details
                      </th>
                      <th className="px-4 py-3 md:px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Current Stock
                      </th>
                      <th className="px-4 py-3 md:px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Daily Limit Status
                      </th>
                      <th className="px-4 py-3 md:px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-4 py-3 md:px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredItems.map((item) => {
                      const status = getItemStatus(item);
                      const StatusIcon = status.icon;
                      const dailyLimitStatus = item.daily_limit_status;

                      return (
                        <tr
                          key={item.id || item._id}
                          className="hover:bg-gray-50 transition"
                        >
                          <td className="px-4 py-4 md:px-6">
                            <div className="flex items-center">
                              <div
                                className={`p-2 ${getCategoryColor(item.category)} bg-opacity-10 rounded-lg mr-3`}
                              >
                                {item.category === "food" ? (
                                  <Utensils className="w-5 h-5 text-green-600" />
                                ) : item.category === "equipment" ? (
                                  <Package className="w-5 h-5 text-blue-600" />
                                ) : (
                                  <Wrench className="w-5 h-5 text-purple-600" />
                                )}
                              </div>
                              <div>
                                <div className="font-medium text-gray-900">
                                  {item.name}
                                </div>
                                <div className="text-sm text-gray-500">
                                  {item.category.charAt(0).toUpperCase() +
                                    item.category.slice(1)}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4 md:px-6">
                            <div className="font-bold text-gray-900">
                              {item.currentQty} {item.unit}
                            </div>
                            {item.minQty > 0 && (
                              <div className="text-xs text-gray-500">
                                Min: {item.minQty} {item.unit}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-4 md:px-6">
                            {isFoodItem(item) && dailyLimitStatus ? (
                              <div className="space-y-1">
                                <div className="flex items-center space-x-2">
                                  <span className="text-sm font-medium">
                                    {dailyLimitStatus.used_today} /{" "}
                                    {dailyLimitStatus.daily_limit} {item.unit}
                                  </span>
                                </div>
                                <div className="w-24 bg-gray-200 rounded-full h-2">
                                  <div
                                    className={`h-2 rounded-full ${
                                      dailyLimitStatus.is_exceeded
                                        ? "bg-red-500"
                                        : dailyLimitStatus.is_near_limit
                                          ? "bg-yellow-500"
                                          : "bg-green-500"
                                    }`}
                                    style={{
                                      width: `${Math.min(100, dailyLimitStatus.percentage_used)}%`,
                                    }}
                                  ></div>
                                </div>
                                {dailyLimitStatus.is_exceeded && (
                                  <span className="text-xs text-red-600 font-medium">
                                    Exceeded by{" "}
                                    {dailyLimitStatus.used_today -
                                      dailyLimitStatus.daily_limit}{" "}
                                    {item.unit}
                                  </span>
                                )}
                                {dailyLimitStatus.is_near_limit &&
                                  !dailyLimitStatus.is_exceeded && (
                                    <span className="text-xs text-yellow-600">
                                      Near limit (
                                      {Math.round(
                                        dailyLimitStatus.percentage_used,
                                      )}
                                      %)
                                    </span>
                                  )}
                              </div>
                            ) : (
                              <span className="text-sm text-gray-500">-</span>
                            )}
                          </td>
                          <td className="px-4 py-4 md:px-6">
                            <span
                              className={`inline-flex items-center px-2 py-1 md:px-3 rounded-full text-xs md:text-sm font-medium ${status.color}`}
                            >
                              <StatusIcon className="w-3 h-3 mr-1" />
                              {status.text}
                            </span>
                          </td>
                          <td className="px-4 py-4 md:px-6">
                            <div className="flex space-x-1 md:space-x-2 flex-wrap gap-2">
                              <button
                                onClick={() => handleStockOutClick(item)}
                                disabled={item.currentQty === 0}
                                className={`px-3 py-1 md:px-4 md:py-2 rounded-lg flex items-center space-x-2 transition text-sm ${
                                  item.currentQty === 0
                                    ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                                    : "bg-blue-600 text-white hover:bg-blue-700"
                                }`}
                                type="button"
                              >
                                <TrendingDown className="w-3 h-3 md:w-4 md:h-4" />
                                <span>Stock Out</span>
                              </button>
                              <button
                                onClick={() => handleLostItemClick(item)}
                                disabled={item.currentQty === 0}
                                className={`px-3 py-1 md:px-4 md:py-2 border rounded-lg flex items-center space-x-2 transition text-sm ${
                                  item.currentQty === 0
                                    ? "border-gray-300 text-gray-400 cursor-not-allowed"
                                    : "border-red-300 text-red-600 hover:bg-red-50"
                                }`}
                                type="button"
                              >
                                <AlertTriangle className="w-3 h-3 md:w-4 md:h-4" />
                                <span className="hidden sm:inline">
                                  Lost Item
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="px-4 md:px-6 py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-sm text-gray-500">
                  Showing <span className="font-medium">1</span> to{" "}
                  <span className="font-medium">{filteredItems.length}</span> of{" "}
                  <span className="font-medium">{items.length}</span> results
                </div>
              </div>
            </>
          )}
        </div>

        {/* Stock Out Modal */}
        <Modal
          key="stock-out-modal"
          isOpen={showStockOutModal}
          onClose={() => {
            setShowStockOutModal(false);
            setSelectedItem(null);
            setStockOutData({ quantity: "", reason: "", notes: "" });
          }}
          title="Process Stock Out"
          onSave={handleStockOutSubmit}
          saveText="Confirm Stock Out"
        >
          {selectedItem && (
            <div className="space-y-6">
              {/* Item Info */}
              <div
                className={`p-4 rounded-lg border ${
                  isFoodItem(selectedItem)
                    ? "bg-blue-50 border-blue-200"
                    : "bg-gray-50 border-gray-200"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center space-x-3">
                    <div
                      className={`p-2 ${getCategoryColor(selectedItem.category)} bg-opacity-20 rounded-lg`}
                    >
                      {selectedItem.category === "food" ? (
                        <Utensils className="w-5 h-5 md:w-6 md:h-6 text-green-600" />
                      ) : selectedItem.category === "equipment" ? (
                        <Package className="w-5 h-5 md:w-6 md:h-6 text-blue-600" />
                      ) : (
                        <Wrench className="w-5 h-5 md:w-6 md:h-6 text-purple-600" />
                      )}
                    </div>
                    <div>
                      <h4 className="font-bold text-gray-900">
                        {selectedItem.name}
                      </h4>
                      <p className="text-sm text-gray-600">
                        Current: {selectedItem.currentQty} {selectedItem.unit}
                      </p>
                    </div>
                  </div>
                  {isFoodItem(selectedItem) && selectedItem.dailyLimit && (
                    <div className="text-left sm:text-right">
                      <p className="text-sm text-gray-500">Daily Limit</p>
                      <p className="text-lg font-bold text-blue-600">
                        {selectedItem.dailyLimit} {selectedItem.unit}
                      </p>
                      {selectedItem.daily_limit_status && (
                        <p className="text-xs text-gray-500">
                          Used today:{" "}
                          {selectedItem.daily_limit_status.used_today}{" "}
                          {selectedItem.unit}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Quantity Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Quantity to Stock Out
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="number"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    value={stockOutData.quantity}
                    onChange={(e) =>
                      handleNumberChange(
                        (val) =>
                          setStockOutData((prev) => ({
                            ...prev,
                            quantity: val,
                          })),
                        e.target.value,
                      )
                    }
                    min="1"
                    max={selectedItem.currentQty}
                    step={
                      selectedItem.unit?.includes("kg") ||
                      selectedItem.unit?.includes("g")
                        ? "0.1"
                        : "1"
                    }
                  />
                  <span className="text-sm text-gray-500 whitespace-nowrap">
                    {selectedItem.unit}
                  </span>
                </div>
                {isFoodItem(selectedItem) && selectedItem.dailyLimit && (
                  <div className="mt-2 space-y-1">
                    <p className="text-sm text-gray-500">
                      Daily Limit: {selectedItem.dailyLimit} {selectedItem.unit}
                    </p>
                    {selectedItem.daily_limit_status && (
                      <p
                        className={`text-sm ${selectedItem.daily_limit_status.used_today >= selectedItem.daily_limit ? "text-red-600" : "text-gray-500"}`}
                      >
                        Already used today:{" "}
                        {selectedItem.daily_limit_status.used_today}{" "}
                        {selectedItem.unit}
                        {selectedItem.daily_limit_status.used_today >=
                          selectedItem.dailyLimit && (
                          <span className="ml-2 font-medium">
                            (Limit reached)
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                )}
                <p className="text-sm text-gray-500 mt-2">
                  Remaining after stock out:{" "}
                  <span
                    className={`font-medium ${
                      selectedItem.currentQty -
                        (parseFloat(stockOutData.quantity) || 0) <=
                      (selectedItem.minQty || 0)
                        ? "text-red-600"
                        : "text-green-600"
                    }`}
                  >
                    {selectedItem.currentQty -
                      (parseFloat(stockOutData.quantity) || 0)}{" "}
                    {selectedItem.unit}
                  </span>
                </p>
              </div>

              {/* Reason for Stock Out */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Reason for Stock Out *
                </label>
                <textarea
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows="3"
                  placeholder={`Explain why you're stocking out ${selectedItem.name}...`}
                  value={stockOutData.reason}
                  onChange={(e) =>
                    setStockOutData((prev) => ({
                      ...prev,
                      reason: e.target.value,
                    }))
                  }
                />
                <p className="text-xs text-gray-500 mt-1">
                  * Required for all stock out operations
                </p>
              </div>

              {/* Additional Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Additional Notes (Optional)
                </label>
                <textarea
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows="2"
                  placeholder="Add any additional notes..."
                  value={stockOutData.notes}
                  onChange={(e) =>
                    setStockOutData((prev) => ({
                      ...prev,
                      notes: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
          )}
        </Modal>

        {/* Lost Item Modal */}
        <Modal
          key="lost-item-modal"
          isOpen={showLostItemModal}
          onClose={() => {
            setShowLostItemModal(false);
            setSelectedItem(null);
            setLostItemData({
              quantity: "",
              lossType: "damaged",
              description: "",
              date: new Date().toISOString().split("T")[0],
            });
          }}
          title="Record Lost Item"
          onSave={handleLostItemSubmit}
          saveText="Record Loss"
          saveButtonClass="bg-red-600 hover:bg-red-700"
        >
          {selectedItem && (
            <div className="space-y-6">
              {/* Item Info */}
              <div className="bg-red-50 p-4 rounded-lg border border-red-200">
                <div className="flex items-center space-x-3">
                  <div className="p-3 bg-red-100 rounded-lg">
                    <AlertTriangle className="w-5 h-5 md:w-6 md:h-6 text-red-600" />
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900">
                      {selectedItem.name}
                    </h4>
                    <p className="text-sm text-gray-600">
                      Current Stock: {selectedItem.currentQty}{" "}
                      {selectedItem.unit}
                    </p>
                  </div>
                </div>
              </div>

              {/* Loss Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Type of Loss
                </label>
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  {lossTypes.map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() =>
                        setLostItemData((prev) => ({
                          ...prev,
                          lossType: type.id,
                        }))
                      }
                      className={`p-3 rounded-lg border transition-all ${
                        lostItemData.lossType === type.id
                          ? `border-${type.color.split("-")[1]}-500 bg-${type.color.split("-")[1]}-50`
                          : "border-gray-300 hover:border-gray-400"
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <div
                          className={`p-1 rounded ${type.color} bg-opacity-20`}
                        >
                          <type.icon
                            className={`w-4 h-4 ${type.color.replace("bg-", "text-")}`}
                          />
                        </div>
                        <span className="text-sm font-medium">{type.name}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Quantity */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Quantity Lost
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="number"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500"
                    value={lostItemData.quantity}
                    onChange={(e) =>
                      handleNumberChange(
                        (val) =>
                          setLostItemData((prev) => ({
                            ...prev,
                            quantity: val,
                          })),
                        e.target.value,
                      )
                    }
                    min="1"
                    max={selectedItem.currentQty}
                  />
                  <span className="text-sm text-gray-500 whitespace-nowrap">
                    {selectedItem.unit}
                  </span>
                </div>
                <p className="text-sm text-gray-500 mt-2">
                  Remaining after loss:{" "}
                  <span className="font-medium text-red-600">
                    {selectedItem.currentQty -
                      (parseFloat(lostItemData.quantity) || 0)}{" "}
                    {selectedItem.unit}
                  </span>
                </p>
              </div>

              {/* Date */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date of Loss
                </label>
                <input
                  type="date"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  value={lostItemData.date}
                  max={new Date().toISOString().split("T")[0]}
                  onChange={(e) =>
                    setLostItemData((prev) => ({
                      ...prev,
                      date: e.target.value,
                    }))
                  }
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description of Loss *
                </label>
                <textarea
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  rows="3"
                  placeholder={`Provide detailed description of how the ${selectedItem.name} was lost...`}
                  value={lostItemData.description}
                  onChange={(e) =>
                    setLostItemData((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  required
                />
                <p className="text-xs text-gray-500 mt-1">
                  * Required for all lost items
                </p>
              </div>
            </div>
          )}
        </Modal>

        {/* Daily Limit Warning Modal */}
        <WarningModal
          isOpen={showLimitWarning}
          onClose={() => {
            setShowLimitWarning(false);
            setPendingStockOut(null);
            setShowStockOutModal(true);
          }}
          onConfirm={handleLimitExceededConfirm}
          title="Daily Limit Exceeded"
          message="This stock out will exceed the daily limit for this item."
          details={limitWarningData}
        />

        {/* Footer Note */}
        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-start space-x-3">
            <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
            <div>
              <h4 className="font-medium text-blue-800">
                Stock Out Guidelines
              </h4>
              <ul className="text-sm text-blue-700 mt-1 space-y-1">
                <li>
                  • <strong>Food Items:</strong> Have daily limits. You can
                  still stock out beyond the limit, but it will be flagged.
                </li>
                <li>
                  • <strong>Equipment & Tools:</strong> Stock out directly with
                  proper reason.
                </li>
                <li>
                  • <strong>Lost Items:</strong> Record all losses with detailed
                  descriptions for accountability.
                </li>
                <li>
                  • All stock transactions are logged for audit and reporting
                  purposes.
                </li>
                <li>
                  • Items with orange status have exceeded their daily limit
                  today.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </DashboardWrapper>
  );
};

export default StockOutPage;



