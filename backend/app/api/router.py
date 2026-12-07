from fastapi import APIRouter

from . import campus, history, navigation, users

api_router = APIRouter(prefix="/api")
api_router.include_router(users.router)
api_router.include_router(campus.router)
api_router.include_router(navigation.router)
api_router.include_router(history.router)


@api_router.get("/health", tags=["health"])
async def health():
    return {"status": "ok"}
