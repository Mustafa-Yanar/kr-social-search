# KR Social Search

Vercel üzerinde çalışan çoklu platform video arama arayüzü (`kr-social-search.vercel.app`) ve tünelsiz çalışan Windows yerel AI CLI (`agy` / `claude` / `codex`) worker'ı.

## Mimari

```text
Vercel (Next.js) ──► Supabase (Auth + Postgres + Realtime) ◄── Windows PC Worker (Node.js)
                                                                 ├─ Seçili AI CLI (Gemini agy / Claude / ChatGPT codex)
                                                                 ├─ YouTube Data API v3
                                                                 ├─ Dropdown sağlayıcı (Serper / Apify / RapidAPI / ScrapeCreators / EnsembleData)
                                                                 ├─ Opsiyonel lokal yt-dlp metrik tamamlama
                                                                 └─ Seçili AI CLI ile alaka eleme & özet
```

---

## 1. Supabase Kurulumu (5 Dakika)

1. [Supabase](https://supabase.com) üzerinden ücretsiz bir proje oluştur.
2. Sol menüden **SQL Editor**'a gir, `supabase/schema.sql` dosyasının tamamını yapıştırıp **Run** butonuna bas.
3. **Hesap ve `@krakademi.com` kısıtı:**
   - Hem arayüzde hem de `schema.sql` içindeki veritabanı trigger'ında sadece **`@krakademi.com`** uzantılı e-postaların kayıt/giriş yapabilmesi zorunludur.
   - **Authentication → Providers → Email** bölümünde **Confirm email** seçeneğini açık tut; böylece sahte `@krakademi.com` adresiyle kayıt olunsa bile gelen kutusundaki doğrulama linkine tıklanmadan giriş yapılamaz.
   - İstersen kullanıcıları yine **Authentication → Users → Add user** üzerinden manuel de ekleyebilirsin.
4. **Admin hesabını tanımlama (tüm hesapların aramalarını görebilmek için):**
   - SQL Editor'da kendi ana e-postanı çalıştır:
     ```sql
     insert into public.admin_users (email) values ('senin-mailin@example.com');
     ```
5. **Project Settings → API** sayfasından 3 bilgiyi not al:
   - `Project URL`
   - `anon public` key (Vercel için)
   - `service_role` key (Sadece Windows PC'deki `worker/.env` için — asla tarayıcıya/GitHub'a koyma!)

---

## 2. Vercel'e Deploy (`kr-social-search.vercel.app`)

1. Vercel'de **Add New Project** → bu private GitHub reposunu seç.
2. **Project Name:** `kr-social-search` (böylece `kr-social-search.vercel.app` olarak yayına girer).
3. **Root Directory:** `web` olarak seç.
4. **Environment Variables** kısmına ekle:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
5. **Deploy** butonuna bas.

---

## 3. Windows PC'de Worker Kurulumu

### Gereksinimler
- [Node.js LTS](https://nodejs.org) (v18 veya üzeri)
- Kullanacağın AI CLI'lardan en az biri (kurulu ve giriş yapılmış):
  - **Gemini:** `agy` (`agy login`)
  - **Claude:** `npm i -g @anthropic-ai/claude-code` (`claude login`)
  - **ChatGPT:** `npm i -g @openai/codex` (`codex login`)
- *(Opsiyonel)* `Serper.dev` kullanırken izlenme/beğeni/süre tamamlaması için `yt-dlp`:
  ```powershell
  winget install yt-dlp.yt-dlp
  ```

### Çalıştırma
1. Bu repoyu Windows bilgisayarına klonla ve `worker` klasörüne gir.
2. `.env.example` dosyasını `.env` olarak kopyala ve en azından şu alanları doldur:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `YOUTUBE_API_KEY` (Google Cloud Console → YouTube Data API v3)
   - Dropdown'dan kullanmak istediğin sağlayıcı anahtarı (ör. `SERPER_API_KEY`, `APIFY_TOKEN`, `RAPIDAPI_KEY`, `SCRAPECREATORS_API_KEY` veya `ENSEMBLEDATA_TOKEN`)
3. `worker/baslat.bat` dosyasına **çift tıkla**. İlk açılışta `npm install` otomatik çalışır ve worker Supabase Realtime'ı dinlemeye başlar.

### Windows Açılışında Otomatik Başlatma (İsteğe Bağlı)
1. `Win + R` tuşlarına basıp `shell:startup` yaz ve Enter'a bas.
2. `worker/baslat.bat` dosyasının bir kısayolunu bu klasöre kopyala.

---

## Klasör Yapısı

- `supabase/schema.sql` — Veritabanı tablosu, admin/kullanıcı RLS kuralları ve Realtime ayarı
- `web/` — Vercel Next.js arayüzü
- `worker/` — Windows PC üzerinde çalışan tünelsiz Node.js worker (`agy` + tüm sağlayıcı adaptörleri)
  - `worker/src/scoring.js` — İleride eklenecek özel puanlama metriği için hazır modül
