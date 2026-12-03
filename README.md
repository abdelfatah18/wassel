# Wassel - Backend

## تشغيل على جهازك
python manage.py makemigrations billing
python manage.py migrate
python manage.py runserver

## ترقية عميل للباقة الاحترافية (يدويًا لحد ما نربط بوابة دفع)
1. استلم الفلوس (فودافون كاش / انستاباي).
2. افتح /admin  ->  Subscriptions  ->  Add.
3. اختار المستخدم، الباقة pro، وتاريخ الانتهاء (مثلًا بعد شهر).

## متغيرات البيئة للإنتاج
DEBUG=0
SECRET_KEY=<نص عشوائي طويل>
ALLOWED_HOSTS=api.yourdomain.com
CORS_ORIGINS=https://yourdomain.com
UPGRADE_WHATSAPP=201012345678

## تشغيل الإنتاج
python manage.py collectstatic --noinput
gunicorn config.wsgi
"# wassel" 
