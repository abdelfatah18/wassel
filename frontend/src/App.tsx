import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import Nav from "./Nav";
import Support from "./Support";
import Onboarding from "./Onboarding";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import CreateStore from "./pages/CreateStore";
import Dashboard from "./pages/Dashboard";
import Products from "./pages/Products";
import Orders from "./pages/Orders";
import Coupons from "./pages/Coupons";
import Plan from "./pages/Plan";
import PublicStore from "./pages/PublicStore";
import TrackOrder from "./pages/TrackOrder";
import Shipping from "./pages/Shipping";
import PrintOrder from "./pages/PrintOrder";
import Appearance from "./pages/Appearance";
import Protection from "./pages/Protection";
import Carrier from "./pages/Carrier";
import { Privacy, Terms } from "./pages/Legal";
import VerifyEmail from "./pages/VerifyEmail";
import { hostSlug } from "./host";

export default function App() {
  const { loading, loggedIn, store } = useAuth();
  const { pathname } = useLocation();

  // لو الزائر جاي من دومين المتجر الفرعي (slug.موقعك.com) نعرض المتجر علطول
  const sub = hostSlug();
  if (sub) {
    const mapped = pathname.startsWith("/store/") ? pathname : `/store/${sub}${pathname === "/" ? "" : pathname}`;
    return (
      <Routes location={{ pathname: mapped, search: window.location.search }}>
        <Route path="/store/:slug" element={<PublicStore />} />
        <Route path="/store/:slug/track" element={<TrackOrder />} />
        <Route path="*" element={<p className="center">الصفحة مش موجودة.</p>} />
      </Routes>
    );
  }

  if (pathname.startsWith("/store/"))
    return (
      <Routes>
        <Route path="/store/:slug" element={<PublicStore />} />
        <Route path="/store/:slug/track" element={<TrackOrder />} />
      </Routes>
    );

  // الصفحات القانونية مفتوحة لأي حد
  if (pathname === "/terms" || pathname === "/privacy" || pathname === "/verify-email")
    return (
      <Routes>
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
      </Routes>
    );

  if (loading) return <p className="center">جاري التحميل...</p>;

  if (!loggedIn)
    return (
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    );
  if (!store)
    return (
      <Routes>
        <Route path="/create-store" element={<CreateStore />} />
        <Route path="*" element={<Navigate to="/create-store" />} />
      </Routes>
    );
  return (
    <>
      <Nav />
      <Routes>
        <Route path="/dashboard" element={<><Onboarding /><Dashboard /></>} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/products" element={<Products />} />
        <Route path="/coupons" element={<Coupons />} />
        <Route path="/shipping" element={<Shipping />} />
        <Route path="/design" element={<Appearance />} />
        <Route path="/protection" element={<Protection />} />
        <Route path="/carrier" element={<Carrier />} />
        <Route path="/orders/:id/print" element={<PrintOrder />} />
        <Route path="/plan" element={<Plan />} />
        <Route path="*" element={<Navigate to="/dashboard" />} />
      </Routes>
      <Support />
    </>
  );
}
