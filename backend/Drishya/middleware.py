from django.conf import settings


class CDNCacheHeadersMiddleware:
    """
    Applies CDN/browser caching headers for static and media assets and
    exposes cache/CDN status metadata cleanly.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        path = request.path or ""

        if path.startswith("/static/"):
            response.setdefault("Cache-Control", "public, max-age=31536000, immutable")
        elif path.startswith(settings.MEDIA_URL):
            response.setdefault("Cache-Control", "public, max-age=86400")

        if getattr(settings, "CDN_URL", ""):
            response.setdefault("X-CDN-Origin", settings.CDN_URL)

        response.setdefault("Vary", "Accept-Encoding")
        return response
