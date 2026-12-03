from django.contrib import admin
from .models import BlockedPhone, CarrierAccount, Coupon, Order, OrderItem, Shipment, ShippingRate
admin.site.register(Order)
admin.site.register(OrderItem)
admin.site.register(Coupon)
admin.site.register(ShippingRate)
admin.site.register(BlockedPhone)
admin.site.register(Shipment)
