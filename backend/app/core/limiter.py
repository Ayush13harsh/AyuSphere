from slowapi import Limiter
from slowapi.util import get_remote_address

# Let the server's trusted ingress policy resolve the peer address.
limiter = Limiter(key_func=get_remote_address)
