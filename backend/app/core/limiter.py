import ipaddress

from slowapi import Limiter
from slowapi.util import get_remote_address


def connection_address(request):
    # Render's proxy adds the address it received the connection from as the last
    # X-Forwarded-For entry. Earlier entries are supplied by the caller and can be forged.
    forwarded = request.headers.get("x-forwarded-for", "")
    last = forwarded.rsplit(",", 1)[-1].strip()
    return last or get_remote_address(request)


def client_address(request):
    # The website calls this API from its own server, so every visitor shares the website's
    # outgoing address. The website passes the visitor's address along so each visitor gets
    # their own allowance. A caller can set this header too, which is why every limited route
    # also has a wider limit on the real connection address (see `limited`).
    connection = connection_address(request)
    claimed = request.headers.get("x-ayusphere-client", "").strip()
    try:
        visitor = str(ipaddress.ip_address(claimed))
    except ValueError:
        return connection
    return f"{connection}|{visitor}"


limiter = Limiter(key_func=client_address)
# One website server address can carry many visitors at once.
CONNECTION_FACTOR = 20


def limited(per_visitor: int, period: str = "minute"):
    """Allow `per_visitor` requests per visitor, and a wider ceiling per connecting address."""
    visitor = limiter.limit(f"{per_visitor}/{period}")
    connection = limiter.limit(f"{per_visitor * CONNECTION_FACTOR}/{period}", key_func=connection_address)
    return lambda handler: connection(visitor(handler))
