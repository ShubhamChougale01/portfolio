import httpx
from django.conf import settings
from django.core.mail.backends.base import BaseEmailBackend


class ResendEmailBackend(BaseEmailBackend):
    """Send mail through Resend's HTTPS API.

    Render blocks the SMTP ports on free services, so Gmail can never be reached
    from there. Plain-text messages only, which is all this project sends.
    """

    url = "https://api.resend.com/emails"

    def send_messages(self, email_messages):
        sent = 0
        for message in email_messages:
            payload = {
                "from": message.from_email,
                "to": message.to,
                "subject": message.subject,
                "text": message.body,
            }
            if message.reply_to:
                payload["reply_to"] = message.reply_to
            try:
                response = httpx.post(
                    self.url,
                    json=payload,
                    headers={
                        "Authorization": f"Bearer {settings.RESEND_API_KEY}",
                        # Resend rejects requests without one.
                        "User-Agent": "portfolio-backend/1.0",
                    },
                    timeout=settings.EMAIL_TIMEOUT,
                )
                if response.is_error:
                    # The body says what is wrong, such as an unverified sender.
                    raise RuntimeError(f"Resend returned {response.status_code}: {response.text[:300]}")
                sent += 1
            except (httpx.HTTPError, RuntimeError):
                if not self.fail_silently:
                    raise
        return sent
