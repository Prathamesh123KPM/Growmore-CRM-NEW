import { BrowserRouter, Routes, Route } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import Home from "./pages/Home";
import PropertiesPage from "./pages/PropertiesPage";
import PropertyDetail from "./pages/PropertyDetail";
import AboutPage from "./pages/AboutPage";
import ServicesPage from "./pages/ServicesPage";
import ContactPage from "./pages/ContactPage";
import LeadsPage from "./pages/LeadsPage";
import User1Page from "./pages/User1Page";
import User2Page from "./pages/User2Page";
import User3Page from "./pages/User3Page";
import User4Page from "./pages/User4Page";
import User5Page from "./pages/User5Page";
import BoisarPage from "./pages/BoisarPage";
import SaphalePage from "./pages/SaphalePage";
import PalgharPage from "./pages/PalgharPage";
import VirarPage from "./pages/VirarPage";
import BossPage from "./pages/BossPage";
import EmployeePage from "./pages/EmployeePage";
import LeadToBookingSummaryPage from "./pages/LeadToBookingSummaryPage";
import CustomDashboardPage from "./pages/CustomDashboardPage";
import TodaysAgenda from "./pages/TodaysAgenda";
import BookingsPage from "./pages/BookingsPage";
import WhatsAppPage from "./pages/WhatsAppPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainLayout />}>
          <Route index element={<Home />} />
          <Route path="properties" element={<PropertiesPage />} />
          <Route path="property/:id" element={<PropertyDetail />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="user1" element={<User1Page />} />
          <Route path="user2" element={<User2Page />} />
          <Route path="user3" element={<User3Page />} />
          <Route path="user4" element={<User4Page />} />
          <Route path="user5" element={<User5Page />} />
          <Route path="boisar" element={<BoisarPage />} />
          <Route path="saphale" element={<SaphalePage />} />
          <Route path="palghar" element={<PalgharPage />} />
          <Route path="virar" element={<VirarPage />} />
          <Route path="boss" element={<BossPage />} />
          <Route path="employee" element={<EmployeePage />} />
          <Route path="employee/:employeeId" element={<EmployeePage />} />
          <Route path="lead-to-booking-summary" element={<LeadToBookingSummaryPage />} />
          <Route path="custom-dashboard" element={<CustomDashboardPage />} />
          <Route path="agenda" element={<TodaysAgenda />} />
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="whatsapp" element={<WhatsAppPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
