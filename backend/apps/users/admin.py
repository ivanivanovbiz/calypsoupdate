from django.contrib import admin

from .models import AllowedIP, BankDetails, User, UserActionLog


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    filter_horizontal = ("allowed_method_types",)


admin.site.register(UserActionLog)
admin.site.register(BankDetails)
admin.site.register(AllowedIP)
