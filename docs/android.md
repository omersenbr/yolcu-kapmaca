# Google Play hazırlığı

Oyunun kod tarafı Capacitor’a hazır; Android projesi henüz kurulmadı. Kod eklentileri `window.Capacitor.Plugins` üzerinden bulur, eklenti yoksa tarayıcı davranışı sürer.

## Hazır olanlar

- **Çevrimdışı:** yazı tipleri, veriler ve görseller uygulamanın içinde; oyun dışarıya istek atmaz (çok oyunculu sunucu adresi hariç).
- **Geri tuşu ve arka plan:** `src/ui/yasam.ts`. `@capacitor/app` kuruluysa `backButton` ve `appStateChange` dinlenir. Geri tuşu sırası: karar penceresi, harita, mola, gün sonu, oyun (mola açar), sayfa; ana ekranda uygulamayı küçültür.
- **Ödüllü reklam:** `src/dialog/adProvider.ts`. `@capacitor-community/admob` kuruluysa ve `data/ekonomi.json` → `reklam.admobOdullu` doluysa gerçek reklam, yoksa 5 saniyelik simülasyon.
- **Kayıt:** `src/sim/storage.ts` → `exportSave()` / `importSave()`. Bulut kaydı bu iki fonksiyondan geçecek. İçe aldıktan sonra sayfa yenilenmeli (isim ve süsler açılışta okunur).

## Kalan adımlar

1. `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/app`, `@capacitor-community/admob` kurulumu; `webDir: dist`; uygulama kimliği ve adı (kullanıcı kararı).
2. AdMob hesabı ve ödüllü reklam birimi (kullanıcıda). Uygulama kimliği Android manifest’ine, birim kimliği `ekonomi.json`’a. Geliştirirken Google’ın deneme birimleri kullanılır.
3. Avrupa’daki kullanıcılar için reklam izni penceresi (eklentinin izin akışı), gizlilik politikası adresi, Play veri güvenliği formu.
4. Simge, açılış ekranı, mağaza görselleri, yaş sınırı anketi (dövüş ve argo içerik işaretlenmeli).
5. Gerçek düşük güçlü telefonda performans ve geri tuşu denemesi: bunlar şimdiye dek yalnız tarayıcıda sınandı.
