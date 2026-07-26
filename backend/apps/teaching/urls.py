from rest_framework.routers import DefaultRouter

from .views import AssessmentViewSet, SupportTicketViewSet


router = DefaultRouter()
router.register("assessments", AssessmentViewSet, basename="assessment")
router.register("support-tickets", SupportTicketViewSet, basename="support-ticket")

urlpatterns = router.urls
