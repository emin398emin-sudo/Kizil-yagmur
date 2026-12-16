# 20. Bölge: Kızıl Yağmur (v3.0)

Tokyo Ghoul temalı, %100 Türkçe, kurulum/derleme gerektirmeyen Three.js (WebGL) tabanlı 3D TPS Açık Dünya Aksiyon-RPG. Mobil ve tabletlerde **16:9 yatay** tam ekran için tasarlanmıştır.

## v3.0 Yenilikleri
- **Savaş Derinliği:** Savuşturma (Parry), boss duruş (poise) çubuğu ve sinematik Bitirici saldırılar, atılma vuruşu, asimetrik ağır çekim (düşman %25 / oyuncu %85) ve Mükemmel Kaçış iç bekleme süresi.
- **2. Perde & Yeni Bölgeler:** 10 bölümlük ana hikâye, **20. Bölge Metro İstasyonu** (4 yeni boss), **Kızıl Kule** sonsuz dalga arenası, dinamik sokak baskınları ve Kanlı Ay (+%35 ödül) hava döngüsü.
- **Canlı Dünya & Keşif:** Yükseltilmiş metro treni, kırılabilir sokak kasaları, şemsiyeli siviller, tam ekran harita ile hızlı seyahat ve Fotoğraf Modu.
- **Görünüm & Ekipman:** Parlayan neon-noir stilinde **Yarım/Tam Kakuja** ve **Arata Proto/II** zırhları, 4+4 yeni kıyafet, saç modeli/rengi, 6 maske, Chimera ikincil RC yuvası, Quinque modül çipleri, çağrılabilir müttefik ve üs içinde 3D karakter önizlemesi.
- **Arayüz & Kayıt:** Çakışmasız mobil HUD, sürükle-bırak buton düzenleyici, 12 başarım, tehdit/rütbe indirimi, JSON kayıt dışa/içe aktarma ve v1/v2 kayıtlarıyla tam uyum.

## GitHub Pages Yayınlama
1. Arşivdeki tüm dosyaları (`index.html` kök dizinde olacak şekilde) GitHub deposuna yükleyin.
2. **Settings → Pages → Branch: `main` / `(root)`** seçip kaydedin.
3. İlk açılışta Three.js CDN'den yüklenir; ardından Service Worker önbelleğiyle çevrimdışı da açılır.

## Kontroller (Masaüstü)
- `WASD` / Ok tuşları: Hareket
- Fare sürükle: Kamera (`Space` / `Shift`: Atıl)
- `J` / Sol Tık: Saldır (duruşu kırık boss yakında Bitirici)
- `K` / Sağ Tık: Özel Beceri
- `L` / `V`: Savuşturma (Parry)
- `F`: Silahı Aç / Kapat / Mod Değiştir
- `R`: Kakuja / Arata Zırhı
- `Q`: İyileş • `C`: CRc Gazı • `X`: RC Tarayıcı • `G`: Ortak Çağır
- `M`: Harita • `E`: Etkileşim • `T`: Hedef Kilidi • `P` / `Esc`: Ayarlar
