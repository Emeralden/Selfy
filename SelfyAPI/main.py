from contextlib import asynccontextmanager
import json

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse, Response
import selfy_engine

from SelfyAPI import database
from SelfyAPI.config import settings
from SelfyAPI.services.llm import preload_flavor_cache
from SelfyAPI.routers import (
    auth,
    character,
    exam_prep,
    finance,
    life,
    lifestyle,
    npc,
    office,
    participate,
    pre_school,
    school,
    university,
    v3_sims,
)
from SelfyAPI.routers import self as self_router
from SelfyAPI.routers.actions import make_action_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    database.create_db_and_tables()
    selfy_engine.configure(
        avatar_provider=settings.avatar_provider,
        avatar_base_url=settings.avatar_base_url,
        figma_token=settings.figma_token,
    )
    validated = selfy_engine.validate_all_rules()
    cached_flavors = preload_flavor_cache()
    print(f"selfy_engine ready — validated {len(validated)} YAML rule files, preloaded {cached_flavors} cached flavors.")
    yield


app = FastAPI(title="Selfy", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://selfy-web.vercel.app",
    ],
    allow_origin_regex=r"https://selfy-web.*\.vercel\.app|http://localhost:\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def read_root():
    return {"Hello": "Welcome to Selfy"}


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/avatar/render")
async def avatar_render(traits: str = "{}"):
    """Render a composite SVG avatar directly in-process via selfy_engine (public for <img> tags)."""
    try:
        trait_dict = json.loads(traits)
    except (json.JSONDecodeError, TypeError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid traits JSON: {exc}")

    if selfy_engine.config.avatar_provider != "figma":
        return RedirectResponse(url=selfy_engine.build_dicebear_url(trait_dict), status_code=302)

    try:
        svg = await selfy_engine.render_avatar_svg(trait_dict)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    return Response(
        content=svg,
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=60"},
    )


app.include_router(self_router.router, tags=["Self"])
app.include_router(finance.router, tags=["Finance"])
app.include_router(life.router, tags=["Lifecycle"])
app.include_router(npc.router, tags=["NPC"])
app.include_router(pre_school.router, tags=["Pre-School"])
app.include_router(school.router, tags=["School"])
app.include_router(lifestyle.router, tags=["Lifestyle"])
app.include_router(exam_prep.router, tags=["Exam-Prep"])
app.include_router(make_action_router("intermediate", "intermediate"), tags=["Intermediate"])
app.include_router(university.router, tags=["University"])
app.include_router(office.router, tags=["Office"])
app.include_router(make_action_router("prison", "prison"), tags=["Prison"])
app.include_router(v3_sims.router)
app.include_router(participate.router, tags=["Participate"])
app.include_router(character.router, tags=["Character"])
app.include_router(auth.router, tags=["Security"])
