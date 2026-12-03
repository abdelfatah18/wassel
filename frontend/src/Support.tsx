import { useEffect, useState } from "react";
import { api } from "./api";
import "./onboarding.css";

// زرار مساعدة ثابت بيفتح واتساب على رقمك (نفس رقم الترقية UPGRADE_WHATSAPP في إعدادات السيرفر)
export default function Support() {
  const [num, setNum] = useState("");
  useEffect(() => {
    api<{ upgrade_whatsapp: string }>("/plan/").then((p) => setNum(p.upgrade_whatsapp || "")).catch(() => setNum(""));
  }, []);
  if (!num) return null;
  const href = `https://wa.me/${num.replace(/\D/g, "")}?text=${encodeURIComponent("محتاج مساعدة في واصل")}`;
  return <a className="support" href={href} target="_blank" rel="noreferrer">محتاج مساعدة؟ واتساب</a>;
}
