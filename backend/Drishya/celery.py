import os
import sys
from concurrent.futures import ThreadPoolExecutor

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Drishya.settings")

try:
    from celery import Celery, shared_task  # type: ignore

    app = Celery("Drishya")
    app.config_from_object("django.conf:settings", namespace="CELERY")
    app.autodiscover_tasks()
    CELERY_AVAILABLE = True
except ImportError:
    CELERY_AVAILABLE = False
    _executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="drishya-task")

    class _MockAsyncResult:
        def __init__(self, value=None):
            self.result = value

    def shared_task(fn=None, **_kwargs):
        """
        Drop-in Celery `@shared_task` fallback when `celery` worker/package
        is not installed locally. Runs synchronously in tests / eager mode
        and asynchronously via a thread pool in live requests.
        """
        def decorator(func):
            def delay(*args, **kwargs):
                from django.conf import settings
                is_test = "test" in sys.argv or getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False)
                if is_test:
                    return _MockAsyncResult(func(*args, **kwargs))
                _executor.submit(func, *args, **kwargs)
                return _MockAsyncResult(None)

            func.delay = delay
            func.apply_async = lambda args=None, kwargs=None, **_: delay(*(args or ()), **(kwargs or {}))
            return func

        return decorator(fn) if fn is not None else decorator

    class _FallbackApp:
        task = staticmethod(shared_task)

    app = _FallbackApp()
