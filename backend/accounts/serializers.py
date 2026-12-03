from django.contrib.auth.models import User
from rest_framework import serializers

class RegisterSerializer(serializers.ModelSerializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ["username", "email", "password"]

    def validate_email(self, v):
        v = v.strip().lower()
        if User.objects.filter(email__iexact=v).exists():
            raise serializers.ValidationError("الإيميل ده مسجل قبل كده. لو ماأكدتوش، اطلب إعادة إرسال رسالة التأكيد من صفحة الدخول.")
        return v

    def create(self, data):
        # الحساب بيتعمل غير مفعّل لحد ما صاحب الإيميل يأكده من الرسالة
        return User.objects.create_user(username=data["username"], email=data["email"], password=data["password"], is_active=False)
