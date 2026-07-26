from django.contrib import admin

from .models import Assessment, SupportMessage, SupportTicket


class SupportMessageInline(admin.TabularInline):
    model = SupportMessage
    extra = 0
    readonly_fields = ("author", "created_at")


@admin.register(Assessment)
class AssessmentAdmin(admin.ModelAdmin):
    list_display = ("student", "course", "teacher", "score", "updated_at")
    list_filter = ("course", "teacher")
    search_fields = ("student__email", "course__title")


@admin.register(SupportTicket)
class SupportTicketAdmin(admin.ModelAdmin):
    list_display = ("subject", "student", "assigned_to", "status", "updated_at")
    list_filter = ("status", "course")
    search_fields = ("subject", "student__email")
    inlines = (SupportMessageInline,)
