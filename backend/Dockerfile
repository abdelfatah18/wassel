FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt requirements-prod.txt ./
RUN pip install --no-cache-dir -r requirements-prod.txt
COPY . .
ENV DJANGO_SETTINGS_MODULE=config.prod_settings
# بيحدّث قاعدة البيانات ويجهّز الملفات الثابتة كل ما الحاوية تشتغل، وبعدين يشغّل السيرفر
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py collectstatic --noinput && gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 3 --timeout 60 --access-logfile - --access-logformat '%(h)s %(m)s %(U)s %(s)s'"]
