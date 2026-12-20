from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.core.limiter import limited, limiter

app = FastAPI()
app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)


@app.exception_handler(RateLimitExceeded)
async def too_many(request, exc):
    return JSONResponse({"detail": "Too many requests"}, status_code=429)


@app.post("/limited")
@limited(3)
async def limited_route(request: Request):
    return {"ok": True}


client = TestClient(app)


def hit(connection, visitor=None):
    headers = {"x-forwarded-for": connection}
    if visitor:
        headers["x-ayusphere-client"] = visitor
    return client.post("/limited", headers=headers).status_code


def test_each_visitor_gets_their_own_allowance_with_a_ceiling():
    limiter.reset()
    # Two visitors behind the website's one server address no longer share one allowance.
    assert [hit("1.1.1.1", "9.9.9.9") for _ in range(5)] == [200, 200, 200, 429, 429]
    assert [hit("1.1.1.1", "8.8.8.8") for _ in range(3)] == [200, 200, 200]
    # A caller that invents a new visitor address each time still meets the per-connection ceiling.
    assert sum(hit("2.2.2.2", f"10.0.0.{i}") == 200 for i in range(80)) == 60
    # A header that is not an address is ignored.
    assert [hit("3.3.3.3", "not-an-address") for _ in range(5)] == [200, 200, 200, 429, 429]
