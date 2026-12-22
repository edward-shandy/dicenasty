# Rencana M7: Dunia baru (satu match, satu tema)

Desain disetujui 22 Desember 2026. Acuan visual: folder `preview/`.

## Hasil akhir

- Setiap match memakai satu dari lima tema: Nusantara, Jepang, Italia, Swiss, Gunung Api.
- Semua pemain dalam satu room melihat tema yang sama.
- Laut, kapal, dan pembuka match seperti di prototipe.
- Popup Buy memakai gambar landmark realistis untuk ke-24 petak (20 negara dan 4 keajaiban dunia).
- Aturan game dan bot tidak berubah. Di sisi server hanya satu angka jeda awal match yang diubah (fase 1, langkah 5).

## Keputusan yang dipakai

| Hal | Keputusan | Alasan |
|---|---|---|
| Pemilihan tema | Otomatis dari `seed` match | Seed sudah dikirim ke semua pemain, jadi tidak perlu data baru dari server |
| Unduhan | Hanya tema yang dipakai | Satu tema 1,6–2,0 MB terkompresi; semua tema sekaligus sekitar 9 MB |
| Waktu | Siang dulu; senja dan malam menyusul di fase 4 | Lampu malam masih redup |
| Tampilan 2D (`?view=2d`) | Tidak disentuh | Tetap jadi cadangan untuk perangkat tanpa WebGL |
| Pilih tema di lobby | Di luar rencana ini | Perlu mengubah data room; bisa ditambah nanti |

## Fase 1: Pindahkan dunia baru ke game ✅

Selesai di branch `m7-world-themes`.

1. Simpan pembuat pulau ke `tools/blender/world/` dan hasil modelnya ke `apps/client/public/models/world/`.
2. Pindahkan `world.ts`, `water.ts`, `sailing.ts`, `board3d.ts`, `textures.ts`, dan CSS pembuka dari prototipe.
3. Ganti saklar URL prototipe dengan tema dari seed. `Board3D` dan pemuat model menerima tema sebagai parameter (`main.ts`, jalur lokal dan online).
4. Susun ulang pulau saat HP diputar. Di prototipe susunan hanya dipilih sekali di awal.
5. Naikkan jeda awal match di `packages/room/src/room.ts` dari 1,5 menjadi sekitar 4 detik, supaya pembuka tidak memakan waktu giliran pertama dan bot tidak jalan duluan. Pembuka tidak diulang saat pemain tersambung kembali.
6. Hapus kode pulau lama (`island.ts`, 645 baris) dan model `pirate/` (sekitar 800 KB) setelah dipastikan tidak dipakai lagi.
7. Tambah tes: seed yang sama selalu memberi tema yang sama, dan kelima tema bisa muncul.

**Selesai jika:** dua tab dalam satu room menampilkan tema yang sama, satu game bot tamat di tiap tema tanpa error, dan semua tes lolos.

## Fase 2: Ringan di HP

Selesai di branch `m7-phone-performance`, kecuali langkah 4 (uji di HP asli). Hasil: satu tema sekitar 1 MB, dan semua model dalam satu match sekitar 1,5 MB.

1. Kompres model dengan meshopt, lalu bandingkan tampilannya sebelum dan sesudah.
2. Tambah mode hemat untuk perangkat lambat: riak dan jaring laut lebih kasar, tanpa pulau paling jauh. Ini melengkapi `adaptQuality`, yang sekarang hanya menurunkan resolusi.
3. Pastikan Cloudflare benar-benar mengirim model dalam bentuk terkompresi dan tersimpan di cache.
4. Uji di HP asli.

**Selesai jika:** satu tema di bawah 1,5 MB saat diunduh, laptop tetap sekitar 10 ms per frame, dan HP kelas menengah stabil di 40 fps ke atas. Angka 1,5 MB dan 40 fps adalah target, belum terbukti.

## Fase 3: Gambar landmark di popup Buy

Sudah ada: Indonesia, Jepang, Prancis, India. Sisa 20 gambar, dikerjakan per kelompok dan kamu lihat tiap kelompok sebelum lanjut:

| Kelompok | Petak |
|---|---|
| Asia dan Pasifik | Korea Selatan, Filipina, Vietnam, Turki, Australia |
| Eropa | Inggris, Jerman, Belanda, Swiss, Italia, Spanyol |
| Amerika dan Afrika | Amerika Serikat, Meksiko, Brasil, Argentina, Afrika Selatan |
| Keajaiban dunia | Piramida Giza, Machu Picchu, Tembok Besar, Moai |

- Buat versi kecil untuk kartu pos di layar awal, yang memakai gambar yang sama. Tanpa ini layar awal bisa mengunduh sekitar 3,5 MB.
- Rapikan popup: cap harga yang menimpa pagoda dan pita negara yang menutup kaki landmark.
- Gambar SVG lama tetap dipakai sampai penggantinya siap, lalu dihapus di akhir.

**Selesai jika:** ke-24 petak memakai gambar baru, tiap gambar di bawah 160 KB, dan tidak ada bagian penting yang tertutup.

## Fase 4: Pemolesan

Selesai dikerjakan, kecuali uji di HP asli. Tambahan di luar rencana awal: mode auto untuk pemain yang sedang pergi.

1. Senja dan malam: terangkan lampu dan jendela, lalu pilih waktu dari seed.
2. Kurangi bagian pulau utama yang tertutup kartu pemain di pojok atas.
3. Suara ombak lembut yang mengikuti tombol suara yang sudah ada.
4. Perbarui README: arah seni, cara membangun ulang model, dan roadmap M7.

**Selesai jika:** kelima tema dicek di siang, senja, dan malam, pada laptop dan HP.

## Urutan

- Fase 1, lalu 2, lalu 4 berurutan karena menyentuh file yang sama.
- Fase 3 berdiri sendiri dan bisa berjalan kapan saja.
- Tiap fase satu branch dan satu PR, jadi bisa dirilis atau dibatalkan sendiri-sendiri.

| Fase | Perkiraan waktu kerja Claude |
|---|---|
| 1 | 30–45 menit |
| 2 | 30 menit, ditambah uji di HP kamu |
| 3 | 1–1,5 jam, ditambah waktu kamu meninjau |
| 4 | 30–45 menit |

## Risiko

| Risiko | Penanganan |
|---|---|
| Laut terlalu berat di HP lama | Mode hemat di fase 2; bila belum cukup, pakai laut lama untuk perangkat itu |
| Unduhan pertama lebih lama | Main sendiri: tema dipilih sejak layar awal, jadi model bisa dimuat lebih dulu. Online: seed baru dibuat saat match dimulai, jadi di lobby hanya kode 3D dan model umum yang dimuat; tema menyusul dengan layar tunggu singkat |
| Kompresi merusak detail kecil | Bandingkan gambar sebelum dan sesudah untuk tiap tema |
| Gambar landmark tidak mirip aslinya | Tinjauan per kelompok sebelum dipasang |

## Yang dibutuhkan dari kamu

- HP untuk uji di fase 2 (merek dan tipenya).
- Tinjauan gambar landmark per kelompok di fase 3.
- Persetujuan sebelum tiap PR digabung dan dirilis.

## Ide setelah M7

Belum masuk rencana: bidak karakter 3D, diorama di petak sudut, landmark sebagai bangunan di papan, cuaca yang mengikuti event game, dan pilihan tema di lobby.
