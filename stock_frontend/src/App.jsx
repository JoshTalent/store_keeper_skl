import { Routes, Route } from "react-router-dom";

// import main page
import Login from "./pages/login"

// {/* StoreKeeper Pages */}
import StoreKeeperDashboard from "./pages/storekeeper/Dashboard";
import ItemsListPage from "./pages/storekeeper/ItemsListPage";
import StockOutPage from "./pages/storekeeper/StockOutPage";
import SProfile from "./pages/storekeeper/Profile";



const App = () => {
  return (
    <>
      <Routes>
        {/* Public route */}

        <Route path="/" element={<Login />} />

        {/* StoreKeeper Routes */}
        <Route path="/storekeeper/dashboard" element={<StoreKeeperDashboard />} />
        <Route path="/storekeeper/items" element={<ItemsListPage />} />
        <Route path="/storekeeper/stock-out" element={<StockOutPage />} />
        <Route path="/storekeeper/profile" element={<SProfile />} />

      </Routes>
    </>
  );
};

export default App;
