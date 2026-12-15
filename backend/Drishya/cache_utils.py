import hashlib
from django.core.cache import cache


def get_cache_version(namespace: str) -> int:
    ver_key = f"drishya:ver:{namespace}"
    ver = cache.get(ver_key)
    if ver is None:
        ver = 1
        cache.set(ver_key, ver, timeout=None)
    return int(ver)


def bump_cache_version(namespace: str) -> int:
    ver_key = f"drishya:ver:{namespace}"
    try:
        return cache.incr(ver_key)
    except ValueError:
        ver = get_cache_version(namespace) + 1
        cache.set(ver_key, ver, timeout=None)
        return ver


def build_versioned_key(namespace: str, *parts) -> str:
    ver = get_cache_version(namespace)
    raw = "|".join(str(p) for p in parts)
    digest = hashlib.md5(raw.encode("utf-8")).hexdigest()[:16] if raw else "default"
    return f"drishya:{namespace}:v{ver}:{digest}"


def cache_get_or_set(namespace: str, parts, builder_fn, timeout: int = 120):
    key = build_versioned_key(namespace, *parts)
    cached = cache.get(key)
    if cached is not None:
        return cached, True
    value = builder_fn()
    cache.set(key, value, timeout=timeout)
    return value, False
