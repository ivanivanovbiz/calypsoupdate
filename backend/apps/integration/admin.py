from django.contrib import admin
from .models import (
    Merchant, MerchantMethod, RateProvider, PaymentRequest, 
    Appeal, MerchantPayout, MethodType, Partner, PartnerMethod, PartnerTransaction
)

@admin.register(Merchant)
class MerchantAdmin(admin.ModelAdmin):
    list_display = ("name", "user", "method", "is_active", "created_at")
    list_filter = ("is_active", "method")
    search_fields = ("name", "user__email", "user__full_name")
    filter_horizontal = ("assigned_workers", "assigned_partners")

admin.site.register(MerchantMethod)
admin.site.register(RateProvider)
admin.site.register(PaymentRequest)
admin.site.register(Appeal)
admin.site.register(MerchantPayout)

@admin.register(MethodType)
class MethodTypeAdmin(admin.ModelAdmin):
    list_display = ("slug", "name")
    search_fields = ("slug", "name")

@admin.register(Partner)
class PartnerAdmin(admin.ModelAdmin):
    list_display = ('name', 'user', 'is_active', 'created_at')
    search_fields = ('name', 'user__email', 'user__full_name')

@admin.register(PartnerMethod)
class PartnerMethodAdmin(admin.ModelAdmin):
    list_display = ('id', 'partner', 'display_name', 'is_active', 'currency', 'commission_pct')
    list_filter = ('is_active', 'currency', 'partner')
    search_fields = ('partner__name', 'display_name', 'api_url')
    filter_horizontal = ('method_types',)

@admin.register(PartnerTransaction)
class PartnerTransactionAdmin(admin.ModelAdmin):
    list_display = ('external_payment_id', 'partner_method', 'external_status', 'payment_request', 'created_at')
    list_filter = ('external_status', 'partner_method', 'created_at')
    search_fields = ('external_payment_id', 'payment_request__payment_id')
    readonly_fields = ('created_at', 'updated_at')
