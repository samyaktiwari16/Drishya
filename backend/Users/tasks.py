import html
import logging
from django.conf import settings
from django.core.mail import EmailMultiAlternatives

from Drishya.celery import shared_task

logger = logging.getLogger(__name__)


def _render_html_email(heading: str, body_lines: list[str], badge: str = "Drishya Notification") -> str:
    safe_heading = html.escape(heading)
    safe_badge = html.escape(badge)
    paragraphs = "".join(
        f'<p style="margin:0 0 12px;color:#334155;font-size:14px;line-height:1.6;">{html.escape(line)}</p>'
        for line in body_lines
    )
    return f"""
    <div style="font-family:'Plus Jakarta Sans',Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f8fafc;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;">
        <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#ecfdf5;color:#047857;font-size:12px;font-weight:700;margin-bottom:14px;">
          {safe_badge}
        </span>
        <h2 style="margin:0 0 16px;color:#0f172a;font-size:20px;font-weight:800;">{safe_heading}</h2>
        {paragraphs}
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
        <p style="margin:0;color:#64748b;font-size:12px;">
          Drishya School Management System • Automated Academic Mailer
        </p>
      </div>
    </div>
    """


@shared_task
def send_drishya_email_task(
    subject: str,
    body_lines: list[str],
    recipient_list: list[str],
    badge: str = "Drishya Notification",
):
    """
    Async Celery task (or thread-pool/eager fallback) to dispatch HTML + plain-text emails.
    """
    valid_recipients = [r.strip() for r in (recipient_list or []) if r and "@" in r]
    if not valid_recipients:
        return 0

    text_body = "\n\n".join(body_lines)
    html_body = _render_html_email(subject, body_lines, badge=badge)

    try:
        msg = EmailMultiAlternatives(
            subject=subject,
            body=text_body,
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=valid_recipients,
        )
        msg.attach_alternative(html_body, "text/html")
        return msg.send(fail_silently=False)
    except Exception as exc:
        logger.warning("Email dispatch failed for %s: %s", valid_recipients, exc)
        return 0


def dispatch_email(
    subject: str,
    body_lines: list[str],
    recipient_list: list[str],
    badge: str = "Drishya Notification",
):
    """Helper to trigger async email dispatch cleanly without blocking request cycle."""
    clean_recipients = list(dict.fromkeys(r.strip() for r in (recipient_list or []) if r and "@" in r))
    if not clean_recipients:
        return None
    return send_drishya_email_task.delay(
        subject,
        body_lines,
        clean_recipients,
        badge,
    )
