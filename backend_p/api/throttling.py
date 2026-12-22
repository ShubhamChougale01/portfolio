from django.conf import settings
from rest_framework.throttling import SimpleRateThrottle


class ClientIPThrottle(SimpleRateThrottle):
    """Rate limit by visitor IP.

    DRF's default identity is the X-Forwarded-For header, which the visitor can
    set to anything and so dodge the limit. Render sits behind Cloudflare, which
    overwrites CF-Connecting-IP on every request, so that one is trusted - but
    only there, since nothing rewrites it on a machine reached directly.
    """

    def get_cache_key(self, request, view):
        ident = request.META.get("REMOTE_ADDR", "")
        if settings.BEHIND_CLOUDFLARE:
            ident = request.META.get("HTTP_CF_CONNECTING_IP") or ident
        return self.cache_format % {"scope": self.scope, "ident": ident}


class ChatThrottle(ClientIPThrottle):
    scope = "chat"


class ContactThrottle(ClientIPThrottle):
    scope = "contact"
