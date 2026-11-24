
# This file purpose is toList all registered Django API endpoints in Drishya Project.
# To run this file, use the following command: python list_urls.py

import os
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Drishya.settings")

import django
django.setup()

from django.urls import get_resolver

def show_urls(patterns, prefix=""):
    for pattern in patterns:
        route = prefix + str(pattern.pattern)

        if hasattr(pattern, "url_patterns"):
            show_urls(pattern.url_patterns, route)
        else:
            print(f"/{route}")

show_urls(get_resolver().url_patterns)