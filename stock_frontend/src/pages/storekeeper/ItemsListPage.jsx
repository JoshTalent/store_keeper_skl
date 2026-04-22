import React, { useState, useEffect, useCallback } from "react";
import DashboardWrapper from "../../components/dashboardlayout";
import {
  Search,
  Package,
  Utensils,
  Wrench,
  Plus,
  Download,
  X,
  TrendingUp,
  Clock,
  AlertCircle,
  CheckCircle,
} from "lucide-react";
import { itemsApi, stockApi } from "../../../services/api";

// Modal component moved OUTSIDE to prevent re-renders
const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  onSave,
  saveText = "Save",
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
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
            type="button"
          >
            {saveText}
          </button>
        </div>
      </div>
    </div>
  );
};

const ItemsListPage = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showStockInModal, setShowStockInModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);

  // Form states
  const [newItem, setNewItem] = useState({
    name: "",
    category: "food",
    currentQty: 0,
    unit: "kg",
    minQty: 0,
    dailyLimit: 0,
  });

  const [stockInQuantity, setStockInQuantity] = useState("");
  const [stockInNotes, setStockInNotes] = useState("");

  const categories = [
    { id: "all", name: "All Items", icon: Package, color: "bg-gray-500" },
    { id: "food", name: "Food", icon: Utensils, color: "bg-green-500" },
    { id: "equipment", name: "Equipment", icon: Package, color: "bg-blue-500" },
    { id: "tools", name: "Tools", icon: Wrench, color: "bg-purple-500" },
  ];

  const units = ["kg", "liters", "pcs", "boxes", "packets"];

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

  // Fetch items from API - memoized with useCallback
  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {};
      if (selectedCategory !== "all") params.category = selectedCategory;
      if (searchTerm) params.search = searchTerm;

      const data = await itemsApi.getAllItems(params);
      setItems(data);
    } catch (error) {
      setError(error.message);
      console.error("Error fetching items:", error);
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, searchTerm]);

  // Fetch items on component mount and when filters change
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      fetchItems();
    }, 300); // Debounce search

    return () => clearTimeout(timeoutId);
  }, [fetchItems]);

  // Stats data
  const [stats, setStats] = useState({
    foodCount: 0,
    equipmentCount: 0,
    toolsCount: 0,
    limitedItemsCount: 0,
  });

  // Fetch stats
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const statsData = await itemsApi.getItemStats();
        setStats(statsData);
      } catch (error) {
        console.error("Error fetching stats:", error);
      }
    };

    fetchStats();
  }, []);

  // Open modals
  const handleOpenAddModal = () => {
    setNewItem({
      name: "",
      category: "food",
      currentQty: 0,
      unit: "kg",
      minQty: 0,
      dailyLimit: 0,
    });
    setShowAddModal(true);
  };

  const handleOpenStockInModal = (item) => {
    setSelectedItem(item);
    setStockInQuantity("");
    setStockInNotes("");
    setShowStockInModal(true);
  };

  // Handle form submissions
  const handleAddItem = async () => {
    try {
      await itemsApi.createItem(newItem);
      setShowAddModal(false);
      fetchItems();
      // Reset form
      setNewItem({
        name: "",
        category: "food",
        currentQty: 0,
        unit: "kg",
        minQty: 0,
        dailyLimit: 0,
      });
    } catch (error) {
      alert(`Failed to add item: ${error.message}`);
    }
  };

  const handleStockIn = async () => {
    const quantity = parseFloat(stockInQuantity);
    if (quantity <= 0 || isNaN(quantity)) {
      alert("Please enter a valid quantity");
      return;
    }

    const userId = getUserId();
    if (!userId) {
      alert("User not authenticated. Please log in again.");
      return;
    }

    try {
      await stockApi.stockIn(selectedItem.id, quantity, stockInNotes, userId);
      setShowStockInModal(false);
      fetchItems();
      setSelectedItem(null);
      setStockInQuantity("");
      setStockInNotes("");
    } catch (error) {
      alert(`Failed to add stock: ${error.message}`);
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesSearch = item.name
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    const matchesCategory =
      selectedCategory === "all" || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const getCategoryIcon = (category) => {
    const cat = categories.find((c) => c.id === category);
    return cat ? cat.icon : Package;
  };

  const getCategoryColor = (category) => {
    const cat = categories.find((c) => c.id === category);
    return cat ? cat.color : "bg-gray-500";
  };

  const getStockStatus = (current, min) => {
    if (current <= min * 0.3) return { text: "Critical", color: "bg-red-500" };
    if (current <= min) return { text: "Low", color: "bg-yellow-500" };
    return { text: "Good", color: "bg-green-500" };
  };

  const getDailyUsageStatus = (item) => {
    if (item.category !== "food") {
      return {
        hasLimit: false,
        status: "Not Applicable",
        color: "bg-gray-100 text-gray-800",
        icon: X,
      };
    }

    return {
      hasLimit: true,
      limit: item.dailyLimit || 0,
      status: item.dailyLimit > 0 ? "Set" : "Not Set",
      color:
        item.dailyLimit > 0
          ? "bg-blue-100 text-blue-800"
          : "bg-gray-100 text-gray-800",
      icon: item.dailyLimit > 0 ? CheckCircle : X,
    };
  };

  // Helper function to handle number input changes
  const handleNumberChange = (setter, value) => {
    // Allow empty string for better UX
    if (value === "") {
      setter("");
    } else {
      const num = parseFloat(value);
      if (!isNaN(num) && num >= 0) {
        setter(num);
      }
    }
  };

  if (loading && items.length === 0) {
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
                Stock Items
              </h1>
              <p className="text-gray-600 mt-1 md:mt-2">
                Manage all food, equipment, and tools in stock
              </p>
              {error && (
                <div className="mt-2 p-3 bg-red-100 text-red-700 rounded-lg">
                  Error: {error}
                </div>
              )}
            </div>
            <div className="flex items-center space-x-3">
              <button className="px-3 py-2 md:px-4 md:py-2 border border-gray-300 rounded-lg flex items-center space-x-2 hover:bg-gray-50 transition">
                <Download className="w-4 h-4" />
                <span className="hidden md:inline">Export</span>
              </button>
              <button
                onClick={handleOpenAddModal}
                className="px-3 py-2 md:px-4 md:py-2 bg-blue-600 text-white rounded-lg flex items-center space-x-2 hover:bg-blue-700 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Item</span>
              </button>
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

        {/* Stats Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-xl shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Food Items</p>
                <p className="text-2xl font-bold mt-1">{stats.foodCount}</p>
              </div>
              <div className="p-3 bg-green-100 rounded-lg">
                <Utensils className="w-6 h-6 text-green-600" />
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Equipment</p>
                <p className="text-2xl font-bold mt-1">
                  {stats.equipmentCount}
                </p>
              </div>
              <div className="p-3 bg-blue-100 rounded-lg">
                <Package className="w-6 h-6 text-blue-600" />
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Tools</p>
                <p className="text-2xl font-bold mt-1">{stats.toolsCount}</p>
              </div>
              <div className="p-3 bg-purple-100 rounded-lg">
                <Wrench className="w-6 h-6 text-purple-600" />
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">With Daily Limits</p>
                <p className="text-2xl font-bold mt-1">
                  {stats.limitedItemsCount}
                </p>
              </div>
              <div className="p-3 bg-yellow-100 rounded-lg">
                <Clock className="w-6 h-6 text-yellow-600" />
              </div>
            </div>
          </div>
        </div>

        {/* Items Table */}
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 md:px-6 md:py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Item Details
                  </th>
                  <th className="px-4 py-3 md:px-6 md:py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Category
                  </th>
                  <th className="px-4 py-3 md:px-6 md:py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Current Stock
                  </th>
                  <th className="px-4 py-3 md:px-6 md:py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Daily Limit
                  </th>
                  <th className="px-4 py-3 md:px-6 md:py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 md:px-6 md:py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredItems.map((item) => {
                  const Icon = getCategoryIcon(item.category);
                  const status = getStockStatus(item.currentQty, item.minQty);
                  const dailyUsage = getDailyUsageStatus(item);
                  const DailyIcon = dailyUsage.icon;

                  return (
                    <tr key={item.id} className="hover:bg-gray-50 transition">
                      <td className="px-4 py-4 md:px-6">
                        <div className="flex items-center">
                          <div
                            className={`p-2 ${getCategoryColor(
                              item.category,
                            )} bg-opacity-10 rounded-lg mr-3`}
                          >
                            <Icon
                              className="w-5 h-5"
                              style={{
                                color: getCategoryColor(item.category).replace(
                                  "bg-",
                                  "text-",
                                ),
                              }}
                            />
                          </div>
                          <div>
                            <div className="font-medium text-gray-900">
                              {item.name}
                            </div>
                            <div className="text-sm text-gray-500">
                              Min: {item.minQty} {item.unit}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 md:px-6">
                        <span
                          className={`inline-flex items-center px-2 py-1 md:px-3 rounded-full text-xs md:text-sm font-medium ${
                            item.category === "food"
                              ? "bg-green-100 text-green-800"
                              : item.category === "equipment"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-purple-100 text-purple-800"
                          }`}
                        >
                          {item.category.charAt(0).toUpperCase() +
                            item.category.slice(1)}
                        </span>
                      </td>
                      <td className="px-4 py-4 md:px-6">
                        <div>
                          <div className="font-bold text-gray-900">
                            {item.currentQty} {item.unit}
                          </div>
                          <div className="w-24 md:w-32 bg-gray-200 rounded-full h-2 mt-1">
                            <div
                              className={`h-2 rounded-full ${status.color}`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  (item.currentQty / (item.minQty * 2)) * 100,
                                )}%`,
                              }}
                            ></div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 md:px-6">
                        {dailyUsage.hasLimit ? (
                          <div>
                            <div className="font-bold text-blue-600">
                              {dailyUsage.limit} {item.unit}
                            </div>
                            <div className="flex items-center mt-1">
                              <DailyIcon className="w-3 h-3 mr-1" />
                              <span className={`text-xs ${dailyUsage.color}`}>
                                {dailyUsage.status}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="text-sm text-gray-500">
                            No limit set
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 md:px-6">
                        <span
                          className={`inline-flex items-center px-2 py-1 md:px-3 rounded-full text-xs md:text-sm font-medium ${status.color
                            .replace("bg-", "bg-")
                            .replace("500", "100")} ${status.color
                            .replace("bg-", "text-")
                            .replace("500", "800")}`}
                        >
                          {status.text}
                        </span>
                      </td>
                      <td className="px-4 py-4 md:px-6">
                        <div className="flex space-x-1 md:space-x-2">
                          <button
                            onClick={() => handleOpenStockInModal(item)}
                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition"
                            type="button"
                            title="Stock In"
                          >
                            <TrendingUp className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Empty state */}
          {filteredItems.length === 0 && !loading && (
            <div className="text-center py-12">
              <Package className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                No items found
              </h3>
              <p className="text-gray-500">
                {searchTerm || selectedCategory !== "all"
                  ? "Try changing your search or filter criteria"
                  : "Start by adding your first item"}
              </p>
            </div>
          )}

          {/* Pagination */}
          {filteredItems.length > 0 && (
            <div className="px-4 md:px-6 py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-sm text-gray-500">
                Showing <span className="font-medium">1</span> to{" "}
                <span className="font-medium">{filteredItems.length}</span> of{" "}
                <span className="font-medium">{items.length}</span> results
              </div>
              <div className="flex space-x-2">
                <button className="px-3 py-1 border border-gray-300 rounded-lg hover:bg-gray-50 transition">
                  Previous
                </button>
                <button className="px-3 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
                  1
                </button>
                <button className="px-3 py-1 border border-gray-300 rounded-lg hover:bg-gray-50 transition">
                  2
                </button>
                <button className="px-3 py-1 border border-gray-300 rounded-lg hover:bg-gray-50 transition">
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Add Item Modal */}
        <Modal
          key="add-modal"
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          title="Add New Item"
          onSave={handleAddItem}
        >
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Item Name *
              </label>
              <input
                type="text"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                value={newItem.name}
                onChange={(e) =>
                  setNewItem((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Enter item name"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Category *
              </label>
              <select
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                value={newItem.category}
                onChange={(e) =>
                  setNewItem((prev) => ({ ...prev, category: e.target.value }))
                }
              >
                {categories.slice(1).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Initial Quantity *
                </label>
                <input
                  type="number"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  value={newItem.currentQty}
                  onChange={(e) =>
                    handleNumberChange(
                      (val) =>
                        setNewItem((prev) => ({ ...prev, currentQty: val })),
                      e.target.value,
                    )
                  }
                  min="0"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Unit *
                </label>
                <select
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  value={newItem.unit}
                  onChange={(e) =>
                    setNewItem((prev) => ({ ...prev, unit: e.target.value }))
                  }
                >
                  {units.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Daily Limit (only for food items) */}
            {newItem.category === "food" && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Daily Usage Limit *
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="number"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    value={newItem.dailyLimit}
                    onChange={(e) =>
                      handleNumberChange(
                        (val) =>
                          setNewItem((prev) => ({ ...prev, dailyLimit: val })),
                        e.target.value,
                      )
                    }
                    min="0"
                    required
                  />
                  <span className="text-gray-600">{newItem.unit}/day</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Maximum quantity that can be used per day
                </p>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Minimum Quantity (Alert Level) *
              </label>
              <input
                type="number"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                value={newItem.minQty}
                onChange={(e) =>
                  handleNumberChange(
                    (val) => setNewItem((prev) => ({ ...prev, minQty: val })),
                    e.target.value,
                  )
                }
                min="0"
                required
              />
              <p className="text-xs text-gray-500 mt-1">
                System will alert when stock falls below this level
              </p>
            </div>
          </div>
        </Modal>

        {/* Stock In Modal */}
        <Modal
          key="stock-modal"
          isOpen={showStockInModal}
          onClose={() => {
            setShowStockInModal(false);
            setSelectedItem(null);
          }}
          title="Stock In"
          onSave={handleStockIn}
          saveText="Add Stock"
        >
          {selectedItem && (
            <div className="space-y-6">
              <div className="bg-gray-50 p-4 rounded-lg">
                <div className="flex items-center space-x-3">
                  <div
                    className={`p-2 ${getCategoryColor(selectedItem.category)} bg-opacity-10 rounded-lg`}
                  >
                    {React.createElement(
                      getCategoryIcon(selectedItem.category),
                      {
                        className: "w-6 h-6",
                        style: {
                          color: getCategoryColor(
                            selectedItem.category,
                          ).replace("bg-", "text-"),
                        },
                      },
                    )}
                  </div>
                  <div>
                    <h4 className="font-medium text-gray-900">
                      {selectedItem.name}
                    </h4>
                    <p className="text-sm text-gray-500">
                      Current Stock: {selectedItem.currentQty}{" "}
                      {selectedItem.unit}
                    </p>
                    {selectedItem.dailyLimit > 0 && (
                      <p className="text-sm text-gray-500">
                        Daily Limit: {selectedItem.dailyLimit}{" "}
                        {selectedItem.unit}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Quantity to Add *
                </label>
                <input
                  type="number"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  value={stockInQuantity}
                  onChange={(e) =>
                    handleNumberChange(setStockInQuantity, e.target.value)
                  }
                  min="1"
                  placeholder="Enter quantity"
                  required
                />
                <p className="text-sm text-gray-500 mt-2">
                  After adding:{" "}
                  <span className="font-medium text-green-600">
                    {(
                      parseFloat(selectedItem.currentQty) +
                      (parseFloat(stockInQuantity) || 0)
                    ).toFixed(2)}{" "}
                    {selectedItem.unit}
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Notes (Optional)
                </label>
                <textarea
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows="3"
                  placeholder="Add any notes about this stock in..."
                  value={stockInNotes}
                  onChange={(e) => setStockInNotes(e.target.value)}
                />
              </div>
            </div>
          )}
        </Modal>

        {/* Information Panel */}
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-xl p-4">
          <div className="flex items-start space-x-3">
            <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
            <div>
              <h4 className="font-medium text-blue-800">
                Daily Limits Information
              </h4>
              <ul className="mt-2 space-y-1 text-sm text-blue-700">
                <li>• Daily limits only apply to food items</li>
                <li>
                  • Storekeepers must provide reasons for exceeding daily limits
                </li>
                <li>• Limits help prevent uncontrolled usage and wastage</li>
                <li>• All limit changes are tracked in the activity review</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </DashboardWrapper>
  );
};

export default ItemsListPage;
