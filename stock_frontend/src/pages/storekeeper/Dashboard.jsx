import React, { useState } from "react";
import DashboardWrapper from "../../components/dashboardlayout";
import {
  Package,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Calendar,
  Plus,
  BarChart3,
  Bell,
} from "lucide-react";

const StoreKeeperDashboard = () => {
  const [quickActions] = useState([
    {
      id: 1,
      title: "Record Stock In",
      icon: TrendingUp,
      color: "bg-green-500",
      desc: "Add new stock",
    },
    {
      id: 2,
      title: "Record Stock Out",
      icon: TrendingDown,
      color: "bg-blue-500",
      desc: "Issue items",
    },
    {
      id: 3,
      title: "Report Loss",
      icon: AlertTriangle,
      color: "bg-red-500",
      desc: "Damaged/Stolen items",
    },
    {
      id: 4,
      title: "Request Change",
      icon: Bell,
      color: "bg-purple-500",
      desc: "Adjust food limits",
    },
  ]);

  const [recentActivities] = useState([
    {
      id: 1,
      item: "Rice",
      action: "Stock In",
      quantity: "50 kg",
      user: "You",
      time: "2 hours ago",
    },
    {
      id: 2,
      item: "Cooking Oil",
      action: "Stock Out",
      quantity: "5 liters",
      user: "You",
      time: "4 hours ago",
    },
    {
      id: 3,
      item: "Plates",
      action: "Loss Reported",
      quantity: "3 pcs",
      user: "You",
      time: "1 day ago",
    },
    {
      id: 4,
      item: "Flour",
      action: "Stock In",
      quantity: "25 kg",
      user: "You",
      time: "2 days ago",
    },
  ]);

  const [lowStockItems] = useState([
    { id: 1, name: "Sugar", current: 5, min: 10, unit: "kg" },
    { id: 2, name: "Salt", current: 2, min: 5, unit: "kg" },
    { id: 3, name: "Soap", current: 8, min: 15, unit: "pcs" },
  ]);

  return (
    <DashboardWrapper>
      <div className="min-h-screen bg-gray-50 p-6">
        {/* Header */}
        <div className="mb-8">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">
                Store Keeper Dashboard
              </h1>
              <p className="text-gray-600 mt-2">
                Welcome back, John Doe • Today:{" "}
                {new Date().toLocaleDateString()}
              </p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="relative">
                <Bell className="w-6 h-6 text-gray-600 cursor-pointer" />
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-xs text-white flex items-center justify-center">
                  3
                </span>
              </div>
              <div className="flex items-center space-x-3 bg-white px-4 py-2 rounded-lg shadow-sm">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <span className="font-bold text-blue-600">JD</span>
                </div>
                <div>
                  <p className="font-medium">Store Keeper</p>
                  <p className="text-sm text-gray-500">Active</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-500 text-sm">Total Items</p>
                <p className="text-3xl font-bold mt-2">142</p>
              </div>
              <div className="p-3 bg-blue-50 rounded-lg">
                <Package className="w-8 h-8 text-blue-600" />
              </div>
            </div>
            <div className="mt-4 pt-4 border-t">
              <span className="text-green-600 text-sm font-medium">
                +12 this month
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-500 text-sm">Low Stock Items</p>
                <p className="text-3xl font-bold mt-2">8</p>
              </div>
              <div className="p-3 bg-red-50 rounded-lg">
                <AlertTriangle className="w-8 h-8 text-red-600" />
              </div>
            </div>
            <div className="mt-4 pt-4 border-t">
              <span className="text-red-600 text-sm font-medium">
                Require attention
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-500 text-sm">Pending Requests</p>
                <p className="text-3xl font-bold mt-2">3</p>
              </div>
              <div className="p-3 bg-yellow-50 rounded-lg">
                <Bell className="w-8 h-8 text-yellow-600" />
              </div>
            </div>
            <div className="mt-4 pt-4 border-t">
              <span className="text-yellow-600 text-sm font-medium">
                Awaiting approval
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-500 text-sm">Today's Usage</p>
                <p className="text-3xl font-bold mt-2">24</p>
              </div>
              <div className="p-3 bg-green-50 rounded-lg">
                <Calendar className="w-8 h-8 text-green-600" />
              </div>
            </div>
            <div className="mt-4 pt-4 border-t">
              <span className="text-gray-600 text-sm">Items issued today</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Quick Actions */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl shadow p-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-gray-800">
                  Quick Actions
                </h2>
                <BarChart3 className="w-5 h-5 text-gray-500" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                {quickActions.map((action) => (
                  <button
                    key={action.id}
                    className="group p-4 border-2 border-gray-100 rounded-xl hover:border-blue-200 hover:bg-blue-50 transition-all duration-200 text-left"
                  >
                    <div className="flex items-center space-x-3">
                      <div
                        className={`p-3 ${action.color} rounded-lg group-hover:scale-110 transition`}
                      >
                        <action.icon className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <h3 className="font-bold text-gray-800">
                          {action.title}
                        </h3>
                        <p className="text-sm text-gray-600">{action.desc}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Recent Activities */}
            <div className="bg-white rounded-xl shadow p-6 mt-6">
              <h2 className="text-xl font-bold text-gray-800 mb-6">
                Recent Activities
              </h2>
              <div className="space-y-4">
                {recentActivities.map((activity) => (
                  <div
                    key={activity.id}
                    className="flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg"
                  >
                    <div className="flex items-center space-x-4">
                      <div
                        className={`p-2 rounded-lg ${
                          activity.action === "Stock In"
                            ? "bg-green-100"
                            : activity.action === "Stock Out"
                            ? "bg-blue-100"
                            : "bg-red-100"
                        }`}
                      >
                        {activity.action === "Stock In" ? (
                          <TrendingUp className="w-5 h-5 text-green-600" />
                        ) : activity.action === "Stock Out" ? (
                          <TrendingDown className="w-5 h-5 text-blue-600" />
                        ) : (
                          <AlertTriangle className="w-5 h-5 text-red-600" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium">{activity.item}</p>
                        <p className="text-sm text-gray-500">
                          {activity.action} • {activity.user}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{activity.quantity}</p>
                      <p className="text-sm text-gray-500">{activity.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Sidebar */}
          <div className="space-y-6">
            {/* Low Stock Alert */}
            <div className="bg-white rounded-xl shadow p-6">
              <h2 className="text-xl font-bold text-gray-800 mb-4">
                Low Stock Alert
              </h2>
              <div className="space-y-3">
                {lowStockItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 border border-red-100 bg-red-50 rounded-lg"
                  >
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="font-medium">{item.name}</p>
                        <p className="text-sm text-gray-600">
                          Current: {item.current} {item.unit}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-red-600 font-bold">Re-order!</p>
                        <p className="text-sm text-gray-600">
                          Min: {item.min} {item.unit}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-red-500 h-2 rounded-full"
                        style={{ width: `${(item.current / item.min) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
              <button className="w-full mt-4 py-2 border-2 border-blue-500 text-blue-600 font-medium rounded-lg hover:bg-blue-50 transition">
                View All Items
              </button>
            </div>

            {/* Daily Usage */}
            <div className="bg-white rounded-xl shadow p-6">
              <h2 className="text-xl font-bold text-gray-800 mb-4">
                Today's Food Usage
              </h2>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-gray-600">Rice</span>
                    <span className="font-medium">8/10 kg</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-green-500 h-2 rounded-full"
                      style={{ width: "80%" }}
                    ></div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-gray-600">Beans</span>
                    <span className="font-medium">12/15 kg</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-yellow-500 h-2 rounded-full"
                      style={{ width: "80%" }}
                    ></div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-gray-600">Oil</span>
                    <span className="font-medium">3/5 liters</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-red-500 h-2 rounded-full"
                      style={{ width: "60%" }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardWrapper>
  );
};

export default StoreKeeperDashboard;
