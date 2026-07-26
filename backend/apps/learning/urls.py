from rest_framework.routers import DefaultRouter

from .views import CategoryViewSet, CourseViewSet, EnrollmentViewSet, LessonViewSet


router = DefaultRouter()
router.register("categories", CategoryViewSet, basename="category")
router.register("courses", CourseViewSet, basename="course")
router.register("enrollments", EnrollmentViewSet, basename="enrollment")
router.register("lessons", LessonViewSet, basename="lesson")

urlpatterns = router.urls
