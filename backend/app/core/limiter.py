from slowapi import Limiter
from slowapi.util import get_remote_address


def client_address(request):
    # Render's proxy adds the address it received the connection from as the last
    # X-Forwarded-For entry. Earlier entries are supplied by the caller and can be forged.
    forwarded = request.headers.get("x-forwarded-for", "")
    last = forwarded.rsplit(",", 1)[-1].strip()
    return last or get_remote_address(request)


limiter = Limiter(key_func=client_address)
