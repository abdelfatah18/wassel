"""
طبقة شركات الشحن. Bosta هي أول شركة، وأي شركة تانية تتضاف بنفس الشكل (Client + دالة بتبني الطلب).

اللي اتأكدت منه (من وثائق Bosta الثابتة ومستودعات الـ SDK):
  - الرابط: POST /api/v2/deliveries?apiVersion=1
  - الـ header: Authorization: <المفتاح كما هو> (من غير Bearer)
  - نوع الشحنة SEND = 10، والتحصيل في حقل cod
  - الرابطين: staging = https://stg-app.bosta.co  و production = https://app.bosta.co
  - الويب هوك بيبعت: _id, trackingNumber, state, type, cod, exceptionReason, businessReference ...
اللي لسه لازم يتأكد في staging (أسماء حقول العنوان): بتتحدد في دالة build_bosta_payload بس.
"""
import json
import urllib.error
import urllib.request
from decimal import Decimal

from .services import norm_phone

BASES = {"staging": "https://stg-app.bosta.co", "production": "https://app.bosta.co"}
SEND = 10  # نوع "إرسال عادي"

class BostaError(Exception):
    pass

class BostaClient:
    def __init__(self, api_key: str, environment: str = "staging"):
        self.api_key = api_key
        self.base = BASES.get(environment, BASES["staging"])

    def _request(self, method, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(
            self.base + path, data=data, method=method,
            headers={"Authorization": self.api_key, "Content-Type": "application/json", "Accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                raw = r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                msg = json.loads(raw).get("message") or raw
            except ValueError:
                msg = raw
            raise BostaError(f"Bosta رفض الطلب ({e.code}): {str(msg)[:300]}")
        except (urllib.error.URLError, TimeoutError, OSError):
            raise BostaError("مقدرناش نوصل لـ Bosta، جرّب تاني بعد شوية")
        try:
            return json.loads(raw) if raw else {}
        except ValueError:
            raise BostaError("رد غير متوقع من Bosta")

    def create_delivery(self, payload):
        return self._request("POST", "/api/v2/deliveries?apiVersion=1", payload)

    def cities(self):
        return self._request("GET", "/api/v2/cities")  # مسار من مكتبة طرف تالت، بيتأكد في staging

def local_phone(order):
    """01012345678 (الصيغة المحلية) من أي صيغة العميل كتبها."""
    key = norm_phone(order.phone)
    return "0" + key if len(key) == 10 else order.phone

def cod_for(order):
    return Decimal("0") if order.is_paid else order.total

def build_bosta_payload(order, city_code, webhook_url=""):
    """بيبني طلب إنشاء الشحنة. حقول dropOffAddress هي اللي محتاجة تأكيد في staging."""
    parts = order.customer_name.split(None, 1)
    cod = cod_for(order)
    payload = {
        "type": SEND,
        "cod": int(cod) if cod == int(cod) else float(cod),
        "businessReference": f"WASSEL-{order.id}",
        "notes": f"طلب #{order.id} من {order.store.name}",
        "receiver": {"firstName": parts[0], "lastName": parts[1] if len(parts) > 1 else "-", "phone": local_phone(order)},
        "dropOffAddress": {"cityCode": city_code, "firstLine": order.address},
    }
    if webhook_url:
        payload["webhookUrl"] = webhook_url
    return payload
