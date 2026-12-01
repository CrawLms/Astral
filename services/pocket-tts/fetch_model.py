import os

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

from huggingface_hub import snapshot_download

from app import model_directory, model_revision


if __name__ == "__main__":
    snapshot_download(
        "wite-tech/pocket-tts-turkish",
        revision=model_revision,
        local_dir=model_directory,
        allow_patterns=["config.yaml", "model.safetensors", "tokenizer.model", "voices/female_1.wav", "voices/male_3.wav"],
    )
