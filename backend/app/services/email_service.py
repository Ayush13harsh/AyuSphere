import logging

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


async def send_otp_email(to_email: str, otp: str, purpose: str = "signup") -> bool:
    subjects = {"signup": "Verify your AyuSphere email", "reset_password": "Reset your AyuSphere password"}
    if purpose not in subjects or not settings.BREVO_API_KEY or not settings.SMTP_FROM_EMAIL:
        return False
    payload = {
        "sender": {"name": "AyuSphere", "email": settings.SMTP_FROM_EMAIL},
        "to": [{"email": to_email}],
        "subject": subjects[purpose],
        "textContent": f"Your AyuSphere verification code is {otp}. It expires in 10 minutes. "
                       "If you did not make this request, you can ignore this email.",
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post("https://api.brevo.com/v3/smtp/email", json=payload,
                                         headers={"api-key": settings.BREVO_API_KEY})
            if response.status_code == 201 and response.json().get("messageId"):
                return True
            logger.warning("Verification email was not accepted (HTTP %s)", response.status_code)
    except (httpx.HTTPError, ValueError, AttributeError):
        logger.warning("Verification email provider unavailable")
    return False
