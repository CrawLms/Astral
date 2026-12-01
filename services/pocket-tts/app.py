import io
import os
import wave
from functools import cache
from hmac import compare_digest
from pathlib import Path
from threading import Lock
from typing import Annotated, Literal

import numpy as np
from fastapi import FastAPI, Header, HTTPException, Response
from pocket_tts_turkish import TurkishTTS
from pydantic import BaseModel, StringConstraints


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
model_lock = Lock()
model_directory = Path(__file__).with_name("model")
model_revision = "fcbd37c74dc127be846face0ff36062e9a939f7b"
token = os.environ.get("POCKET_TTS_TOKEN", "").strip()


class SpeechRequest(BaseModel):
    metin: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]
    sesId: Literal["female_1", "male_3"]


@cache
def load_model():
    if model_directory.is_dir():
        return TurkishTTS.from_pretrained(model_directory, device="cpu")
    return TurkishTTS.from_pretrained(revision=model_revision, device="cpu")


@app.post("/ses")
def speech(request: SpeechRequest, authorization: Annotated[str, Header()] = ""):
    if token and not compare_digest(authorization.encode(), f"Bearer {token}".encode()):
        raise HTTPException(status_code=401)

    with model_lock:
        model = load_model()
        audio = model.generate(request.metin, voice=request.sesId)

    samples = (np.clip(audio, -1, 1) * 32767).astype("<i2")
    with io.BytesIO() as buffer:
        with wave.open(buffer, "wb") as wav:
            wav.setparams((1, 2, model.sample_rate, 0, "NONE", "not compressed"))
            wav.writeframes(samples.tobytes())
        return Response(buffer.getvalue(), media_type="audio/wav")
