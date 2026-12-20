from fastapi import APIRouter, Query, Depends, HTTPException, Request
from app.services.maps_service import DirectoryUnavailable, maps_service
from app.api.auth import get_current_user
from app.core.limiter import limiter

router = APIRouter()

@router.get("/hospitals")
@limiter.limit("10/minute")
async def get_hospitals(
    request: Request,
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    specialty: str = Query(None, max_length=80),
    current_user: dict = Depends(get_current_user)
):
    try:
        return await maps_service.get_nearby_hospitals(lat, lng, specialty=specialty)
    except DirectoryUnavailable as exc:
        raise HTTPException(status_code=503, detail="Hospital search is busy right now. Try again in a moment, or open your maps app.") from exc

