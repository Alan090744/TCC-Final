#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""

import os
import sys


def main() -> None:
    """Run administrative commands using the project settings module."""
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

    try:
        from django.core.management import execute_from_command_line
    except ImportError as error:  # pragma: no cover - Django emits the useful details.
        raise ImportError(
            "Django não está disponível. Ative o ambiente virtual e instale as dependências.",
        ) from error

    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
