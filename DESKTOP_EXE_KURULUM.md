# Sayfa PDF Okuyucu — Windows (.exe) Oluşturma Rehberi

Bu proje hem **kurulumsuz taşınabilir `.exe`** (`Sayfa-PDF-Okuyucu-Tasinabilir.exe`) hem de **standart kurulum `.exe`** (`Sayfa-PDF-Okuyucu-Kurulum.exe`) üretecek şekilde Electron ile yapılandırılmıştır.

## Yöntem 1: Windows Bilgisayarınızda Tek Komutla Derleme

1. Bilgisayarınızda [Node.js 20+](https://nodejs.org/) kurulu olduğundan emin olun.
2. Proje klasöründe bir terminal (PowerShell veya CMD) açın ve şu komutları çalıştırın:

```bash
npm install
npm run dist:win
```

3. İşlem tamamlandığında `release/` klasöründe iki dosya oluşur:
   - `Sayfa-PDF-Okuyucu-Tasinabilir.exe` — Kurulum gerektirmez, doğrudan çift tıklayıp çalıştırabilirsiniz.
   - `Sayfa-PDF-Okuyucu-Kurulum.exe` — Masaüstü kısayolu ve `.pdf` dosya ilişkilendirmesiyle kurulum yapar.

> **Geliştirme sırasında Electron'da denemek için:** İlk terminalde `npm run dev`, ikinci terminalde `npm run electron:dev` çalıştırabilirsiniz.

## Yöntem 2: Bilgisayarınıza Node.js Kurmadan GitHub Üzerinden `.exe` İndirme

1. Projeyi GitHub deponuza aktarın (AI Studio'daki GitHub aktarımı veya `git push` ile).
2. GitHub deponuzda **Actions** sekmesine girin.
3. **Build Windows EXE** iş akışını çalıştırın (veya `main` dalına push sonrası otomatik çalışmasını bekleyin).
4. İşlem bittiğinde sayfanın altındaki **Artifacts** bölümünden `sayfa-pdf-okuyucu-windows-exe` paketini indirin.
