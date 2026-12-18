# KR Social Search — Kapsamlı Proje Dokümantasyonu

**Canlı Site:** https://kr-social-search.vercel.app  
**GitHub (Private Repo):** https://github.com/Mustafa-Yanar/kr-social-search  
**Vercel Proje Paneli:** https://vercel.com/mustafayanar54-1837s-projects/kr-social-search

---

## 1. Proje Nedir ve Hangi Problemi Çözer?

**KR Social Search**, doğal dilde yazılan bir arama isteğini **YouTube, TikTok, Instagram ve X** üzerinde arayıp en alakalı videoları tek bir web ekranında listeleyen hibrit bir arama sistemidir.

- **Problem:** Sosyal medya platformlarının her birinin arama mantığı farklıdır (YouTube uzun başlık/cümle, TikTok/Instagram kısa anahtar kelime ve hashtag, X anahtar kelime/video filtresi). Doğrudan uzun bir cümleyle tüm platformlarda kaliteli sonuç alınamaz.
- **Çözüm:**
  1. Kullanıcı web sitesinde (Vercel) doğal dilde ne aramak istediğini yazar.
  2. İşlem bulutta değil, kullanıcının kendi **Windows bilgisayarındaki** yerel worker'da çalışır.
  3. Windows bilgisayarda kurulu olan ve arayüzden seçtiğin **AI CLI** (**Gemini `agy`**, **Claude `claude`** veya **ChatGPT `codex`**) çağrılarak metin her platforma özel arama sorgularına çevrilir (mevcut aboneliğinle, ekstra LLM API maliyeti olmadan).
  4. YouTube resmi **YouTube Data API v3** ile, TikTok / Instagram / X ise arayüzdeki **dropdown menüden seçilen sağlayıcı** ile taranır.
  5. Bulunan videolar tekrar seçili AI CLI üzerinden geçirilip alakasızlar elenir, her videoya 1 cümlelik Türkçe alaka özeti eklenir ve sonuçlar anlık olarak web sitesinde kartlar halinde gösterilir.

---

## 2. Sistem Mimarisi ve Çalışma Akışı

Sistem, Windows bilgisayara dışarıdan **hiçbir port veya tünel (Cloudflare/ngrok) açmadan**, tamamen **Supabase Realtime (WebSocket)** üzerinden haberleşir.

```mermaid
flowchart LR
    U["Kullanıcı (Tarayıcı / Telefon)"] -->|"1. @krakademi.com giriş & arama"| V["Vercel Web (Next.js)"]
    V -->|"2. INSERT pending iş"| S["Supabase (Auth + Postgres + Realtime)"]
    S -->|"3. WebSocket anlık tetikleme"| W["Windows PC Worker (Node.js)"]
    W -->|"4a. Sorgu dönüştürme"| A1["Seçili AI CLI (agy / claude / codex)"]
    W -->|"4b. YouTube araması"| YT["YouTube Data API v3"]
    W -->|"4c. TikTok / IG / X araması"| SP["Dropdown Sağlayıcı (Serper/Apify/RapidAPI/ScrapeCreators/EnsembleData)"]
    W -->|"4d. Opsiyonel metrik tamamlama"| YD["Lokal yt-dlp"]
    W -->|"4e. Alaka eleme & özet"| A2["Seçili AI CLI (agy / claude / codex)"]
    W -->|"5. UPDATE done + videolar"| S
    S -->|"6. Canlı güncelleme"| V
```

### Adım Adım Yaşam Döngüsü (`search_jobs.status`)
1. `pending`: Web sitesi yeni aramayı Supabase'e yazar.
2. `expanding`: Windows worker işi atomik olarak (`pending → expanding`) devralır ve seçili AI CLI (`agy`, `claude` veya `codex`) ile her seçili platform için 2'şer optimize sorgu üretir.
3. `searching`: YouTube Data API v3 + dropdown'dan seçilen sosyal medya sağlayıcısı paralel çalıştırılır; eksikler varsa lokal `yt-dlp` ile tamamlanır.
4. `ranking`: Seçili AI CLI (`agy`, `claude` veya `codex`) gelen adayları değerlendirir, alakasızları eler ve her video için kısa Türkçe açıklama yazar.
5. `done` (veya `error`): Sonuçlar Supabase'e kaydedilir ve web arayüzünde anında görünür.

### Hata, Kısmi Sonuç ve Çift Worker Davranışı
- **Kısmi sonuçlar:** Platformlar birbirinden bağımsız çalışır. Bir platform hata verirken diğerleri video döndürürse iş `done` olarak tamamlanır; dönen videolar ekranda listelenir ve hata veren platformun uyarısı üstte sarı bilgi bandı olarak gösterilir. Yalnızca **hiçbir platformdan video dönmez ve hata oluşursa** iş `error` durumuna geçer.
- **Birden fazla worker açıksa:** Worker işi alırken veritabanında `status = 'pending'` şartıyla atomik güncelleme yapar; dolayısıyla iki Windows worker aynı anda açık olsa bile aynı işi yalnızca biri işler.
- **Worker işlem ortasında kapanırsa:** `pending` aşamasındaki işler worker tekrar açıldığında veya 15 saniyelik yedek taramada otomatik alınır. Ancak worker `expanding`, `searching` veya `ranking` ortasında kapanırsa yarım kalan iş otomatik olarak yeniden kuyruğa alınmaz; kullanıcı siteden aramayı yeniden başlatır.

---

## 3. Klasör ve Dosya Yapısı

```text
kr-social-search/
├── README.md                         # Hızlı başlangıç özeti
├── DOKUMANTASYON.md                  # Bu kapsamlı dokümantasyon
├── supabase/
│   └── schema.sql                    # Tablolar, @krakademi.com trigger'ı, RLS ve Realtime
├── web/                              # Vercel'de çalışan Next.js 15 App Router uygulaması
│   ├── .env.example                  # Vercel için gerekli env şablonu
│   └── src/
│       ├── app/
│       │   ├── layout.tsx            # Koyu tema düzen ve sayfa başlığı
│       │   └── page.tsx              # Oturum kontrolü (LoginForm veya SearchDashboard)
│       ├── components/
│       │   ├── LoginForm.tsx         # @krakademi.com kısıtlı Giriş Yap / Kayıt Ol ekranı
│       │   ├── SearchDashboard.tsx   # Arama kutusu, provider dropdown, platform sekmeleri, canlı durum
│       │   ├── VideoCard.tsx         # Ortak video kartı (kapak, izlenme, beğeni, süre, tarih, özet)
│       │   └── HistorySidebar.tsx    # Arama geçmişi + Admin için hesap filtresi
│       └── lib/
│           ├── supabase.ts           # Tarayıcı Supabase istemcisi
│           ├── types.ts              # Ortak TypeScript tipleri ve sağlayıcı/platform listeleri
│           └── format.ts             # Türkçe sayı (12,4B / 1,2M) ve tarih formatlayıcılar
└── worker/                           # Windows PC'de çalışan tünelsiz Node.js worker
    ├── .env.example                  # Worker API anahtarları şablonu
    ├── baslat.bat                    # Windows için çift tıkla başlatıcı
    └── src/
        ├── index.js                  # Supabase Realtime dinleyici + seri iş kuyruğu + 15 sn yedek tarama
        ├── llm.js                    # Windows güvenli stdin üzerinden çoklu AI CLI (agy / claude / codex)
        ├── enrich.js                 # Opsiyonel lokal yt-dlp --dump-json metrik tamamlayıcı
        ├── scoring.js                # Gelecekte eklenecek özel puanlama metriği için hazır kanca
        └── providers/
            ├── index.js              # Sağlayıcı yönlendirici ve URL tekilleştirme
            ├── youtube.js            # Resmi YouTube Data API v3 (search.list + videos.list)
            ├── serper.js             # Serper.dev Google /videos & /search adaptörü
            ├── apify.js              # Apify Actor adaptörü (TikTok, IG, X)
            ├── rapidapi.js           # RapidAPI adaptörü (TikTok, IG, X)
            ├── scrapecreators.js     # ScrapeCreators API adaptörü
            └── ensembledata.js       # EnsembleData API adaptörü
```

---

## 4. Güvenlik, `@krakademi.com` Kısıtı ve Admin Sistemi

Sistemde güvenlik **üç katmanlı** olarak kurgulanmıştır:

1. **Arayüz Kilidi (`LoginForm.tsx`):** `@krakademi.com` ile bitmeyen hiçbir e-posta ile giriş veya kayıt formu gönderilemez.
2. **Veritabanı Trigger Kilidi (`supabase/schema.sql`):** `auth.users` tablosundaki `trg_enforce_krakademi_signup` trigger'ı, biri arayüzü atlayıp doğrudan Supabase API'sine başka bir domain ile kayıt isteği atsa bile sunucu tarafında reddeder.
3. **E-posta Doğrulama & RLS:**
   - Supabase'de **Confirm email** açık tutulduğunda, sahte bir `ornek@krakademi.com` adresiyle kayıt olunsa bile o mail kutusuna gelen doğrulama bağlantısına tıklanmadan giriş yapılamaz.
   - `search_jobs` tablosundaki Row Level Security (RLS) kuralları sayesinde:
     - **Normal kullanıcılar** yalnızca kendi yaptıkları aramaları görür ve silebilir.
     - **`admin_users` tablosundaki hesaplar** tüm `@krakademi.com` kullanıcılarının yaptığı aramaları görebilir ve sol menüdeki **Hesap Filtresi (Admin)** dropdown'ı ile kullanıcı bazlı filtreleyebilir.
4. **Tünelsiz Windows Güvenliği:** Windows bilgisayarda dışarıya açık hiçbir port/HTTP sunucu yoktur; yalnızca worker içeriden dışarıya Supabase'e bağlanır.

---

## 5. Arama Sağlayıcıları ve API Anahtarları

Web arayüzündeki **TikTok / IG / X Sağlayıcısı** dropdown'ından her aramada istediğin sağlayıcıyı seçebilirsin. **YouTube** her zaman resmi **YouTube Data API v3** üzerinden taranır.

| Sağlayıcı | Tipik Hız* | Ücretsiz Kota / Plan Notu* | Güçlü Yönü | `.env` Anahtarı |
|---|---|---|---|---|
| **YouTube Data API v3** | ~1 sn | Günde 10.000 birim (kullanıcı araması başına 2 `search.list` + 1 `videos.list` = 201 birim → **günde ~49 kullanıcı araması**) | Resmi API; izlenme, beğeni, süre, tarih ve HD kapak eksiksiz | `YOUTUBE_API_KEY` |
| **Serper.dev (+ yt-dlp)** | 2–5 sn | Başlangıç ücretsiz sorgu kredisi (sağlayıcı planına göre değişebilir) | Hızlı, doğrudan hesap otomasyonu gerektirmez; lokal `yt-dlp` ile metrik tamamlar | `SERPER_API_KEY` |
| **Apify** | 15–60 sn | Ücretsiz katmanda aylık sınırlı kredi | Platform içi canlı ve en güncel derin tarama | `APIFY_TOKEN` |
| **RapidAPI** | 1–3 sn | Seçilen API'ye göre değişen aylık ücretsiz kota | Hızlı sosyal medya JSON endpoint'leri (host özelleştirilebilir) | `RAPIDAPI_KEY` |
| **ScrapeCreators** | 1–3 sn | Ücretsiz deneme kredisi | TikTok, Instagram Reels ve X için doğrudan yapılandırılmış JSON | `SCRAPECREATORS_API_KEY` |
| **EnsembleData** | 1–3 sn | Ücretsiz deneme kredisi | Sosyal medya arama ve metrik API'si | `ENSEMBLEDATA_TOKEN` |

*\*Tablodaki hızlar tipik gözlemlerdir; ücretsiz kota ve kredi miktarları ilgili sağlayıcıların güncel planlarına göre zamanla değişebilir.*

> **Not:** Hepsinin anahtarını baştan alman gerekmez. Sadece kullanmak istediğin sağlayıcının anahtarını `worker/.env` dosyasına girmen yeterlidir. Anahtarı girilmemiş bir sağlayıcıyı dropdown'dan seçersen arayüzde hangi anahtarın eksik olduğu açıkça gösterilir.

### YouTube Data API v3 Anahtarı Nasıl Alınır?
1. [Google Cloud Console](https://console.cloud.google.com) üzerinden bir proje oluştur (veya mevcut bir projeyi seç).
2. **APIs & Services → Library** ekranında **YouTube Data API v3** aratıp **Enable** (Etkinleştir) de.
3. **APIs & Services → Credentials → Create Credentials → API key** ile anahtarını oluştur ve `worker/.env` içindeki `YOUTUBE_API_KEY` satırına yapıştır.

---

## 6. Sıfırdan Adım Adım Kurulum Rehberi

### Aşama 1: Supabase Kurulumu
1. [Supabase](https://supabase.com) hesabınla yeni bir ücretsiz proje oluştur.
2. Sol menüden **SQL Editor**'a gir, `supabase/schema.sql` dosyasının tüm içeriğini yapıştır ve **Run** butonuna bas.
3. Kendi admin e-postanı `admin_users` tablosuna ekle:
   ```sql
   insert into public.admin_users (email) values ('ad.soyad@krakademi.com');
   ```
4. **Authentication → Providers → Email** ayarlarında **Confirm email** seçeneğinin açık olduğunu doğrula.
   *(İstersen **Authentication → URL Configuration → Site URL** değerini `https://kr-social-search.vercel.app` olarak ayarla; böylece doğrulama mailleri doğrudan canlı siteye yönlendirir.)*
5. **Project Settings → API** sayfasından şu 3 değeri kopyala:
   - `Project URL`
   - `anon public` key
   - `service_role` key *(Gizli anahtardır, yalnızca Windows PC'deki `worker/.env` dosyasına yazılır; asla Vercel'e veya GitHub'a eklenmez.)*

### Aşama 2: Vercel Ortam Değişkenleri ve Yayın
1. [Vercel Environment Variables](https://vercel.com/mustafayanar54-1837s-projects/kr-social-search/settings/environment-variables) sayfasını aç.
2. Şu iki değişkeni **Production** (ve istersen Preview) için ekle:
   - `NEXT_PUBLIC_SUPABASE_URL` = *(Supabase Project URL)*
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = *(Supabase anon public key)*
3. **Deployments** sekmesinden son dağıtıma **Redeploy** yap.
4. `https://kr-social-search.vercel.app` adresini açtığında artık `@krakademi.com` giriş/kayıt ekranı görünecektir.

### Aşama 3: Windows PC Kurulumu
1. **Node.js LTS** kur: https://nodejs.org (v18 veya üzeri).
2. **Kullanacağın AI CLI'ı kur ve giriş yap** *(Arayüzdeki **AI Motoru (CLI)** dropdown'ından hangilerini kullanmak istiyorsan sadece onları kurman yeterli)*:

   - **Seçenek A — Gemini (`agy` — Antigravity CLI):**
     - Antigravity CLI kurulu olsun, ardından PowerShell'de:
       ```powershell
       agy login
       agy --version
       ```
   - **Seçenek B — Claude (`claude` — Claude Code CLI, Claude Pro / Max aboneliği ile):**
     - PowerShell'de kur ve giriş yap:
       ```powershell
       npm install -g @anthropic-ai/claude-code
       claude login
       claude --version
       ```
   - **Seçenek C — ChatGPT (`codex` — OpenAI Codex CLI, ChatGPT Plus / Pro aboneliği ile):**
     - PowerShell'de kur ve giriş yap:
       ```powershell
       npm install -g @openai/codex
       codex login
       codex --version
       ```
   *(Not: Worker her üç CLI'a da prompt'u Windows'ta Türkçe karakter/tırnak hatası çıkmaması için `stdin` üzerinden verir. İstersen `worker/.env` içinde `AGY_MODEL`, `CLAUDE_MODEL` veya `CODEX_MODEL` ile özel model seçebilirsin.)*

3. *(Opsiyonel — Serper için önerilir)* **`yt-dlp`** kur:
   ```powershell
   winget install yt-dlp.yt-dlp
   ```
4. **Projeyi Windows'a indir:**
   ```powershell
   git clone https://github.com/Mustafa-Yanar/kr-social-search.git
   ```
   *(Git yoksa GitHub sayfasından **Code → Download ZIP** indirip çıkar.)*
5. **`worker\.env` dosyasını oluştur:**
   - `kr-social-search\worker\.env.example` dosyasını kopyalayıp adını `.env` yap.
   - En azından `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_API_KEY` ve seçtiğin sağlayıcının (ör. `SERPER_API_KEY`) değerini doldur.
6. **Worker'ı başlat:**
   - `kr-social-search\worker\baslat.bat` dosyasına **çift tıkla**.
   - İlk açılışta `npm install` otomatik çalışır; ardından konsolda `Supabase Realtime dinleniyor` mesajını görürsün.

#### Windows Açılışında Otomatik Başlatma (Opsiyonel)
1. `Win + R` tuşlarına basıp `shell:startup` yaz ve Enter'a bas.
2. `worker\baslat.bat` dosyasına sağ tık → **Kısayol oluştur** de ve bu kısayolu açılan Başlangıç klasörüne taşı.

---

## 7. Günlük Kullanım

1. Windows bilgisayarında `baslat.bat` penceresi açık dursun.
2. Herhangi bir cihazdan (telefon, Mac, Windows) **https://kr-social-search.vercel.app** adresine gir.
3. `@krakademi.com` hesabınla giriş yap.
4. Arama kutusuna istediğin konuyu doğal dilde yaz, platformları ve sağlayıcıyı seçip **Ara** butonuna bas.
5. Ekranda canlı aşama çubuğundan Windows worker'ın ilerleyişini izle; sonuçlar gelince platform sekmeleriyle filtreleyip videolara tek tıkla git.

---

## 8. Gelecek Özellik: Özel Puanlama Metriği

Sistemdeki tüm sağlayıcılar sonuçları şu ortak video formatına dönüştürür:

```json
{
  "platform": "youtube | tiktok | instagram | x",
  "title": "Video başlığı",
  "url": "https://...",
  "thumbnail": "https://...",
  "author": "Kanal / Hesap adı",
  "views": 125000,
  "likes": 8400,
  "duration": "12:34",
  "publishedAt": "2026-12-10T14:00:00Z",
  "reason": "Seçili AI motorunun alaka özeti"
}
```

İleride kendi puanlama formülünü eklemek istediğinde tek dokunulacak yer `worker/src/scoring.js` içindeki `applyCustomScoring(videos)` fonksiyonudur.

---

## 9. Sorun Giderme (Troubleshooting)

| Sorun | Olası Neden ve Çözüm |
|---|---|
| Sitede **"Ortam Değişkenleri Eksik"** yazıyor | Vercel'de `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` girilmemiş veya girdikten sonra Redeploy yapılmamış. |
| Arama **"Windows worker bekleniyor..."** aşamasında kalıyor | Windows PC'de `baslat.bat` çalışmıyor veya `worker/.env` içindeki `SUPABASE_SERVICE_ROLE_KEY` yanlış. |
| `agy / claude / codex çalıştırılamadı` hatası | Windows'ta ilgili CLI PATH içinde değil veya henüz giriş yapılmamış. PowerShell'de `where.exe agy` (veya `claude` / `codex`) ile tam yolunu bulup `worker/.env` içindeki `AGY_PATH` / `CLAUDE_PATH` / `CODEX_PATH` satırına yaz; ayrıca `<cli> login` ile oturum açtığından emin ol. |
| Kayıt olurken `@krakademi.com` doğrulama maili gelmiyor | Spam klasörünü kontrol et; Supabase ücretsiz katmanında saatlik mail limiti (genelde 2–4 mail/saat) vardır. Gerekirse Supabase **Authentication → Users → Add user** ile hesabı anında manuel ekleyebilirsin. |
| TikTok/IG/X sonuçlarında izlenme/beğeni `—` görünüyor | `Serper.dev` kullanıyorsan Windows'ta `yt-dlp` kurulu olduğundan ve `worker/.env` içinde `ENABLE_YTDLP_ENRICH=true` olduğundan emin ol. Instagram'da bazı login korumalı Reels'lerde metrik gelmeyebilir. |
| Seçilen sağlayıcı hata veriyor | `worker/.env` dosyasında o sağlayıcıya ait API anahtarının doğru tanımlandığını ve **kotanın tükenmediğini** kontrol et (değişiklikten sonra `baslat.bat` penceresini kapatıp yeniden aç). |

---

## 10. Windows'taki AI Ajanı İçin Otomatik Kurulum Talimatı

> **Bu bölüm, Windows bilgisayarda kurulumu yapacak yapay zeka ajanı içindir.**  
> Kullanıcıdan gereksiz teknik işlem isteme; yapabileceğin her kontrolü ve dosya düzenlemesini kendin yap, sadece tarayıcıda hesap açma / giriş yapma veya gizli API anahtarı gerektiren adımlarda kullanıcıdan bilgi iste.

### Adım 1 — Ortamı Otomatik Kontrol Et (Kullanıcıya Sormadan)
PowerShell'de şunları kontrol et:
1. `node -v` (v18+ olmalı; yoksa kullanıcıya `winget install OpenJS.NodeJS.LTS` çalıştırmayı öner veya onayla kur).
2. `git --version` (repo zaten klonlanmamışsa `git clone https://github.com/Mustafa-Yanar/kr-social-search.git` yap).
3. Kurulu AI CLI'ları kontrol et: `where.exe agy`, `where.exe claude`, `where.exe codex`.
4. `where.exe yt-dlp` (yoksa ve kullanıcı Serper kullanacaksa `winget install yt-dlp.yt-dlp` ile kur).

### Adım 2 — Kullanıcıya Sadece Gereken Adımları Yaptır (Gizli Anahtarları Sohbetten İsteme)
1. **Hangi AI CLI'ları kullanmak istiyor?** (`agy` / `claude` / `codex`) — kurulu olmayanları sen kur (`npm i -g @anthropic-ai/claude-code` veya `npm i -g @openai/codex`), sadece `<cli> login` tarayıcı girişini kullanıcıya yaptır.
2. **Supabase & Vercel hazırlığı:**
   - Kullanıcıya Supabase'de proje açtır, `supabase/schema.sql` dosyasını SQL Editor'da çalıştırmasını ve kendi `@krakademi.com` adresini `admin_users` tablosuna eklemesini söyle.
   - `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` değerlerini doğrudan Vercel paneline (`https://vercel.com/mustafayanar54-1837s-projects/kr-social-search/settings/environment-variables`) girip **Redeploy** yapmasını sağla.
3. **Gizli anahtar güvenliği (`worker/.env`):**
   - `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_API_KEY` ve sağlayıcı anahtarlarını (`SERPER_API_KEY`, `APIFY_TOKEN` vb.) **sohbet üzerinden paylaşmasını isteme**.
   - Bunun yerine `worker/.env.example` dosyasını `worker/.env` olarak kopyala, Not Defteri ile aç (`notepad worker\.env`) ve kullanıcının gizli anahtarları doğrudan yerel dosyaya yazıp kaydetmesini bekle.

### Adım 3 — Worker Kurulumunu ve Uçtan Uca Testi Tamamla
1. `worker` klasöründe `npm install` çalıştır ve `worker/.env` dosyasında zorunlu değişkenlerin boş olmadığını (değerlerini ekrana basmadan) kontrol et.
2. Seçili AI CLI için kısa bir duman testi yap (ör. `echo merhaba | agy -p --output-format text --disable-slash-commands`).
3. `worker/baslat.bat` ile worker'ı başlat ve konsolda `Supabase Realtime dinleniyor` + `[realtime] Bağlantı durumu: SUBSCRIBED` mesajını doğrula.
4. **Uçtan uca ilk arama doğrulaması:** Kullanıcıdan **https://kr-social-search.vercel.app** adresinden `@krakademi.com` hesabıyla giriş yapıp kısa bir deneme araması göndermesini iste. Worker konsolunda işin `expanding → searching → ranking → done` aşamalarını geçtiğini ve web arayüzünde video kartlarının göründüğünü doğrula.
5. İsterse `shell:startup` içine `baslat.bat` kısayolunu ekle.
