# Sayfa PDF Okuyucu — Android (.apk) İndirme ve Kurulum Rehberi

Bu proje Capacitor ile Android **`.apk`** dosyası üretecek şekilde yapılandırılmıştır.

## GitHub Üzerinden Hazır `.apk` İndirme (Önerilen)

1. AI Studio'daki **GitHub** düğmesiyle projeyi deponuza senkronize edin.
2. GitHub'da deponuzu açıp **Actions** sekmesine girin.
3. **Build Android APK** iş akışının yeşil tik olmasını bekleyin (~3–4 dakika).
4. Yeşil tikli çalışmaya tıklayın ve sayfanın altındaki **Artifacts** bölümünden **`sayfa-pdf-okuyucu-android-apk`** paketini indirin.
5. İnen ZIP dosyasını açıp içindeki **`Sayfa-PDF-Okuyucu.apk`** dosyasına Android telefonunuzdan dokunun ve gerekirse **"Bilinmeyen kaynaklardan uygulama yüklemeye izin ver"** seçeneğini onaylayarak kurun.

## Kendi Bilgisayarınızda APK Derleme

Android Studio (Java 21 + Android SDK 36) kuruluysa:

```bash
npm install
npm run build:android-web
npm run android:prepare
cd android
./gradlew assembleDebug
```

Oluşan APK dosyası `android/app/build/outputs/apk/debug/app-debug.apk` konumunda yer alır.
