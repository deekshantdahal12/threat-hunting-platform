"""One convention for the whole backend: naive datetimes that are always UTC."""

from datetime import datetime, timezone


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def parse_ts(value) -> datetime:
    """Convert a datetime or ISO string to naive UTC, or return the current time."""
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value)
        except ValueError:
            return utcnow()
    if not isinstance(value, datetime):
        return utcnow()
    if value.tzinfo:
        value = value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def from_epoch(seconds: float) -> datetime:
    """Naive UTC time from a Unix timestamp."""
    return datetime.fromtimestamp(seconds, timezone.utc).replace(tzinfo=None)
