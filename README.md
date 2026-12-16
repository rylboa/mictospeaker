# SuaraLink Mic

Proyek Android berbasis Kotlin & Jetpack Compose untuk mengalirkan suara dari mikrofon HP Android ke speaker Bluetooth secara real-time lengkap dengan kontrol volume dan penguatan gain.

## Konfigurasi Proyek
- Package: `com.suaralink.micbluetooth`
- Sample Rate: 48000 Hz (PCM 16-bit Mono)
- Profil Bluetooth Default: A2DP
- Min SDK: 26 (Android 8.0) · Target SDK: 35 (Android 15)

## Cara Menjalankan di Android Studio
1. Ekstrak file ZIP ini ke folder komputer Anda.
2. Buka Android Studio (versi Ladybug atau lebih baru), pilih **Open** lalu arahkan ke folder hasil ekstrak.
3. Tunggu proses Gradle Sync selesai.
4. Hubungkan HP Android dengan USB Debugging aktif dan sambungkan HP ke Speaker Bluetooth terlebih dahulu.
5. Tekan tombol **Run (Shift + F10)** untuk menginstal aplikasi di HP.
6. Berikan izin **Mikrofon** dan **Perangkat Terdekat (Bluetooth)** saat aplikasi pertama kali dijalankan.

## Cara Build APK Otomatis di GitHub Actions
Proyek ini sudah menyertakan workflow `.github/workflows/build-apk.yml`.
1. Upload seluruh isi proyek ini ke repository GitHub Anda (branch `main` atau `master`).
2. Buka tab **Actions** di GitHub, pilih workflow **Build Android APK**.
3. Setelah selesai, unduh file `.apk` dari bagian **Artifacts** lalu instal di HP Android.
4. Untuk membuat **Release APK bertanda tangan (signed)** otomatis saat push tag `v1.0.0`, tambahkan Repository Secrets: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, dan `KEY_PASSWORD`.
