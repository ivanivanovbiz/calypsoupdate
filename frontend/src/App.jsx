import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { Wrapper } from "@/components/widgets";
import "@/assets/css/main.scss";

import { Login, Owner, Profile, PartnerProfile, PartnerTransactions } from "@/pages";
import Finance from "./pages/Finance/Finance";
import Transactions from "./pages/Transactions/Transactions";
import BankDetails from "./pages/BankDetails/BankDetails";
import Appeals from "./pages/Appeals/Appeals";
import Statistics from "./pages/Statistics/Statistics";
import { Employees } from "./pages/Admin/Employees/Employees";
import Analytics from "./pages/Master/Analytics/Analytics";
import { BankDetails as BankDetailsMaster } from "./pages/Master/BankDetails/BankDetails";
import Notifications from "./pages/Notifications/Notifications";
import AppealsMaster from "./pages/Master/Appeals/AppealsMaster";
import Application from "./pages/Master/Application/Application";
import Settings from "./pages/Master/Settings/Settings";
import PaymentRequests from "./pages/PaymentRequest/PaymentRequest";
import MerchantsSettings from "./pages/Master/MerchantsSettings/MerchantsSettings";
import MethodsSettings from "./pages/Master/MethodsSettings/MethodsSettings";
import MerchantProfile from "./pages/MerchantProfile/MerchantProfile";
import MerchantTransactions from "./pages/MerchantProfile/MerchantTransactions";
import MerchantWallet from "./pages/MerchantProfile/MerchantWallet";
import TransactionsMaster from "./pages/Master/Transactions/Transactions";
import { PartnersSettings } from "@/pages";
function App() {
  const theme = localStorage.getItem("theme") || "light";
  document.documentElement.setAttribute("data-theme", theme);
  const user = useSelector((s) => s.auth.user);

  return (
    <BrowserRouter>
      <Routes>
        {/* login на /id/login */}
        <Route path="/id/login" element={<Login />} />
        {/* редирект корня на логин, чтобы nginx мог просто слать все на SPA */}
        <Route path="/" element={<Navigate to="/id/login" replace />} />

        {/* ADMIN */}
        <Route element={<Wrapper />}>
          <Route path="/administration" element={<Employees />} />
          <Route path="/administration/analytics" element={<Analytics />} />
          <Route path="/administration/requisite" element={<BankDetailsMaster />} />
          <Route path="/administration/appeals" element={<AppealsMaster />} />
          <Route path="/administration/application" element={<Application />} />
          <Route path="/administration/settings" element={<Settings />} />
          <Route path="/administration/payment-requests" element={<PaymentRequests />} />
          <Route path="/administration/notifications" element={<Notifications />} />
        </Route>

        {/* SUPERADMIN */}
        <Route element={<Wrapper />}>
          <Route path="/superadmin" element={<Employees />} />
          <Route path="/superadmin/analytics" element={<Analytics />} />
          <Route path="/superadmin/requisite" element={<BankDetailsMaster />} />
          <Route path="/superadmin/appeals" element={<AppealsMaster />} />
          <Route path="/superadmin/application" element={<Application />} />
          <Route path="/superadmin/transactions" element={<TransactionsMaster />} />
          <Route path="/superadmin/settings" element={<Settings />} />
          <Route path="/superadmin/merchants" element={<MerchantsSettings />} />
          <Route path="/superadmin/methods" element={<MethodsSettings />} />
          <Route path="/superadmin/partners" element={<PartnersSettings />} />
          <Route path="/superadmin/payment-requests" element={<PaymentRequests />} />
          <Route path="/superadmin/notifications" element={<Notifications />} />
        </Route>

        {/* TRADER (worker) */}
        <Route element={<Wrapper />}>
          <Route path="/trader" element={<Owner />} />
          <Route path="/trader/profile" element={<Profile />} />
          <Route path="/trader/transactions" element={<Transactions />} />
          <Route path="/trader/requisites" element={<BankDetails />} />
          <Route path="/trader/appeals" element={<Appeals />} />
          <Route path="/trader/statistics" element={<Statistics />} />
          <Route path="/trader/finances" element={<Finance />} />
          <Route path="/trader/payment-requests" element={<PaymentRequests />} />
          <Route path="/trader/notifications" element={<Notifications />} />
        </Route>

        {/* MERCHANT */}
        <Route element={<Wrapper />}>
          <Route path="/merchant" element={<MerchantProfile />} />
          <Route path="/merchant/transactions" element={<MerchantTransactions />} />
          <Route path="/merchant/wallet" element={<MerchantWallet />} />
        </Route>

        {/* PARTNER */}
        <Route element={<Wrapper />}>
          <Route path="/partner" element={<PartnerProfile />} />
          <Route path="/partner/transactions" element={<PartnerTransactions />} />
        </Route>

        {/* 404 */}
        <Route path="*" element={<h1>404 - Not Found</h1>} />
      </Routes>
    </BrowserRouter>
  );
}
export default App;
