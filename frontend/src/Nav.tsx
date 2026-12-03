import { NavLink } from "react-router-dom";
import "./orders.css";

export default function Nav() {
  return (
    <nav className="nav">
      <NavLink to="/dashboard">الرئيسية</NavLink>
      <NavLink to="/orders">الطلبات</NavLink>
      <NavLink to="/products">المنتجات</NavLink>
      <NavLink to="/coupons">الكوبونات</NavLink>
      <NavLink to="/shipping">الشحن</NavLink>
      <NavLink to="/carrier">شركة الشحن</NavLink>
      <NavLink to="/design">المظهر</NavLink>
      <NavLink to="/protection">الحماية</NavLink>
      <NavLink to="/plan">الباقة</NavLink>
    </nav>
  );
}
