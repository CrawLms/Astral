# Astral

## Pocket TTS Türkçe öğretmen sesi

Python 3.10 veya üzeri ile aşağıdaki komutları çalıştır. Model ilk açılışta indirilir ve servis açık kaldığı sürece bellekte tutulur.

```sh
python -m pip install pocket-tts-turkish==0.1.0
python -m uvicorn app:app --app-dir services/pocket-tts --host 127.0.0.1 --port 8765
```

Ayrı bir terminalde `npm run dev` ile Astral'ı başlat. Yerel geliştirmede Astral ses servisine `http://127.0.0.1:8765` üzerinden ulaşır. İlk ses isteğinde model belleğe alınır.

Vercel Services, Astral ve Pocket TTS'i birlikte dağıtır. `POCKET_TTS_INTERNAL_URL` özel servis bağlantısından gelir. Mevcut Vercel projelerinde Python modelinin dağıtım boyutu için Fluid Compute ve `VERCEL_SUPPORT_LARGE_FUNCTIONS=1` gerekir.

Öğretmen sesleri [wite-tech/Pocket TTS Turkish](https://huggingface.co/wite-tech/pocket-tts-turkish) modelinden gelir (CC BY 4.0). Varsayılan kadın sesi `female_1`, erkek sesi `male_3`.
