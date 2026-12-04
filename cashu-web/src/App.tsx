import { Route, Routes } from "react-router-dom";

import Layout from "./components/Layout";
import RequireAuth from "./components/RequireAuth";
import BillDetailPage from "./pages/BillDetailPage";
import CategoriesPage from "./pages/CategoriesPage";
import DashboardPage from "./pages/DashboardPage";
import ExpensesPage from "./pages/ExpensesPage";
import LoginPage from "./pages/LoginPage";
import SplitBillPage from "./pages/SplitBillPage";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<DashboardPage />} />

        <Route path="/expenses" element={<ExpensesPage />} />

        <Route path="/categories" element={<CategoriesPage />} />

        <Route path="/split" element={<SplitBillPage />} />

        <Route path="/split/:id" element={<BillDetailPage />} />
      </Route>
    </Routes>
  );
}
