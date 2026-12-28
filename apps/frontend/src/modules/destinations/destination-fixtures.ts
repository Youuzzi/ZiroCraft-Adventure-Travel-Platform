import { visualAssets } from '@/lib/visual-assets';
import type { DestinationRecord } from '@/features/destinations/destination-model';

// Fixture riset internal. Data ini belum disahkan NUN dan tidak diterbitkan oleh mock repository
// publik; harga di dalamnya bukan penawaran atau biaya operasional NUN ADVENTURE.
export const destinationFixtures: DestinationRecord[] = [
  {
    id: 'destination-sumbing',
    slug: 'gunung-sumbing',
    name: 'Gunung Sumbing',
    routeName: 'Jalur Garung',
    city: 'Wonosobo – Temanggung',
    regency: 'Kabupaten Wonosobo dan Kabupaten Temanggung',
    province: 'Jawa Tengah',
    elevationMeters: 3371,
    difficulty: 'Advanced',
    durationFromJakarta: '4 hari 3 malam',
    durationFromBasecamp: '3 hari 2 malam',
    description:
      'Sumbing menjulang di antara Wonosobo dan Temanggung dengan jalur yang menanjak menuju kawasan puncak. Dari Garung, perjalanan melewati kebun warga dan hutan sebelum membuka pemandangan ke lanskap vulkanik di sekitarnya. Pendakian ini menuntut stamina dan persiapan yang serius.',
    routeCharacter:
      'Jalur Garung dikenal dengan tanjakan panjang dari pos-pos awal menuju area camp. Perjalanan menuju puncak melewati medan terbuka dan berbatu; kondisi jalur dapat berubah mengikuti cuaca dan pengelola setempat.',
    image: visualAssets.destinationLandscape,
    packages: [
      {
        id: 'sumbing-self-supported',
        name: 'Pendakian Mandiri',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 650000,
        description: 'Transportasi dan tiket pendakian; peserta menyiapkan kebutuhan pribadi.',
        includes: [
          'Transportasi pulang-pergi dari meeting point',
          'Tiket masuk pendakian',
          'Koordinasi perjalanan',
        ],
      },
      {
        id: 'sumbing-supported',
        name: 'Pendakian dengan Dukungan Logistik',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 950000,
        description: 'Perjalanan dengan dukungan pendamping dan perlengkapan kelompok.',
        includes: [
          'Transportasi pulang-pergi dari meeting point',
          'Tiket masuk pendakian',
          'Guide perjalanan',
          'Tenda dan perlengkapan kelompok',
          'Konsumsi selama pendakian',
        ],
      },
    ],
    meetingPoints: [
      {
        name: 'Jakarta',
        prices: { 'sumbing-self-supported': 1250000, 'sumbing-supported': 1650000 },
      },
      {
        name: 'Terminal Mendolo, Wonosobo',
        prices: { 'sumbing-self-supported': 900000, 'sumbing-supported': 1250000 },
      },
      {
        name: 'Basecamp Garung',
        prices: { 'sumbing-self-supported': 650000, 'sumbing-supported': 950000 },
      },
    ],
    itinerary: [
      {
        day: 1,
        title: 'Menuju Wonosobo dan Basecamp Garung',
        activities: [
          {
            time: 'Sore',
            title: 'Berkumpul di meeting point',
            description: 'Pengecekan peserta dan perjalanan menuju kawasan Wonosobo.',
          },
          {
            time: 'Malam',
            title: 'Briefing di basecamp',
            description: 'Pemeriksaan perlengkapan, istirahat, dan persiapan pendakian.',
          },
        ],
      },
      {
        day: 2,
        title: 'Basecamp Garung menuju area camp',
        activities: [
          {
            time: 'Pagi',
            title: 'Memulai pendakian',
            description: 'Registrasi dan perjalanan bertahap melalui pos pendakian.',
          },
          {
            time: 'Sore',
            title: 'Beristirahat di area camp',
            description: 'Mendirikan tenda dan menyiapkan kebutuhan untuk summit.',
          },
        ],
      },
      {
        day: 3,
        title: 'Puncak Sumbing dan perjalanan turun',
        activities: [
          {
            time: 'Dini hari',
            title: 'Perjalanan menuju puncak',
            description: 'Pendakian dimulai sesuai arahan guide dan kondisi jalur.',
          },
          {
            time: 'Siang',
            title: 'Kembali ke basecamp',
            description: 'Turun melalui jalur Garung dan mengakhiri perjalanan.',
          },
        ],
      },
    ],
    included: ['Transportasi sesuai meeting point', 'Tiket pendakian', 'Koordinasi perjalanan'],
    excluded: ['Perlengkapan pribadi', 'Kebutuhan di luar rincian paket', 'Pengeluaran pribadi'],
    equipment: [
      'Carrier',
      'Sepatu trekking',
      'Jaket hangat',
      'Headlamp',
      'Jas hujan',
      'Obat pribadi',
      'Air minum dan camilan',
    ],
    addOns: ['Sewa perlengkapan pendakian', 'Porter pribadi', 'Dokumentasi perjalanan'],
  },
  {
    id: 'destination-cikuray',
    slug: 'gunung-cikuray',
    name: 'Gunung Cikuray',
    routeName: 'Jalur Pemancar',
    city: 'Garut',
    regency: 'Kabupaten Garut',
    province: 'Jawa Barat',
    elevationMeters: 2821,
    difficulty: 'Intermediate',
    durationFromJakarta: '3 hari 2 malam',
    durationFromBasecamp: '2 hari 1 malam',
    description:
      'Cikuray berada di Kabupaten Garut dan menawarkan pendakian hutan menuju punggungan serta puncak yang terbuka. Saat cuaca cerah, panorama dari puncak mencakup bentang pegunungan Jawa Barat dan lautan awan. Jalur Pemancar memiliki tanjakan yang konsisten, sehingga peserta perlu menyiapkan stamina untuk perjalanan panjang tanpa banyak bagian landai.',
    routeCharacter:
      'Dari kawasan Pemancar, pendaki melewati beberapa pos sebelum mencapai area camp. Perjalanan menuju puncak biasanya dimulai sebelum matahari terbit; durasi aktual mengikuti kondisi rombongan dan jalur.',
    image: visualAssets.dayHike,
    packages: [
      {
        id: 'cikuray-trail-only',
        name: 'Jalur dan Transportasi',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 390000,
        description: 'Pilihan untuk peserta yang membawa perlengkapan dan logistik sendiri.',
        includes: [
          'Transportasi pulang-pergi dari meeting point',
          'Tiket pendakian',
          'Koordinasi keberangkatan',
        ],
      },
      {
        id: 'cikuray-guided',
        name: 'Pendakian dengan Guide',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 700000,
        description: 'Perjalanan dengan pendampingan guide dan perlengkapan kelompok.',
        includes: [
          'Transportasi pulang-pergi dari meeting point',
          'Tiket pendakian',
          'Guide perjalanan',
          'Tenda kelompok',
          'Konsumsi pendakian',
        ],
      },
    ],
    meetingPoints: [
      { name: 'Jakarta', prices: { 'cikuray-trail-only': 760000, 'cikuray-guided': 1100000 } },
      { name: 'Bandung', prices: { 'cikuray-trail-only': 580000, 'cikuray-guided': 900000 } },
      {
        name: 'Basecamp Pemancar',
        prices: { 'cikuray-trail-only': 390000, 'cikuray-guided': 700000 },
      },
    ],
    itinerary: [
      {
        day: 1,
        title: 'Perjalanan menuju Garut',
        activities: [
          {
            time: 'Malam',
            title: 'Berangkat dari meeting point',
            description: 'Perjalanan menuju kawasan pendakian di Kabupaten Garut.',
          },
          {
            time: 'Menjelang pagi',
            title: 'Persiapan di Pemancar',
            description: 'Istirahat singkat, pengecekan perlengkapan, dan briefing.',
          },
        ],
      },
      {
        day: 2,
        title: 'Pemancar menuju area camp',
        activities: [
          {
            time: 'Pagi',
            title: 'Memulai perjalanan di jalur hutan',
            description: 'Melintasi pos-pos pendakian dengan jeda sesuai kebutuhan rombongan.',
          },
          {
            time: 'Sore',
            title: 'Tiba di area camp',
            description: 'Menyiapkan tenda dan beristirahat sebelum perjalanan dini hari.',
          },
        ],
      },
      {
        day: 3,
        title: 'Puncak dan perjalanan kembali',
        activities: [
          {
            time: 'Dini hari',
            title: 'Pendakian menuju puncak',
            description: 'Perjalanan dilakukan bersama guide sesuai kondisi jalur.',
          },
          {
            time: 'Siang',
            title: 'Turun dan kembali ke meeting point',
            description: 'Merapikan perlengkapan, turun ke Pemancar, lalu perjalanan pulang.',
          },
        ],
      },
    ],
    included: ['Transportasi sesuai meeting point', 'Tiket pendakian', 'Koordinasi perjalanan'],
    excluded: ['Perlengkapan pribadi', 'Kebutuhan di luar rincian paket', 'Pengeluaran pribadi'],
    equipment: [
      'Carrier',
      'Sepatu trekking',
      'Jaket hangat',
      'Headlamp',
      'Jas hujan',
      'Obat pribadi',
      'Air minum dan camilan',
    ],
    addOns: ['Sewa perlengkapan pendakian', 'Porter pribadi', 'Dokumentasi perjalanan'],
  },
  {
    id: 'destination-ungaran',
    slug: 'gunung-ungaran',
    name: 'Gunung Ungaran',
    routeName: 'Jalur Perantunan',
    city: 'Kabupaten Semarang',
    regency: 'Kabupaten Semarang',
    province: 'Jawa Tengah',
    elevationMeters: 2050,
    difficulty: 'Beginner',
    durationFromJakarta: '3 hari 2 malam',
    durationFromBasecamp: '2 hari 1 malam',
    description:
      'Gunung Ungaran berada di selatan Kota Semarang. Jalur Perantunan membawa perjalanan melewati kawasan kebun dan hutan pegunungan sebelum mencapai area puncak. Durasi yang relatif ringkas menjadikannya pilihan untuk perjalanan akhir pekan, dengan persiapan tetap mengikuti kondisi peserta dan cuaca.',
    routeCharacter:
      'Perjalanan dimulai dari basecamp Perantunan dan menanjak melalui beberapa pos. Pemandangan kawasan Semarang dapat terlihat ketika cuaca mendukung; jalur dan titik pandang mengikuti kondisi lapangan.',
    image: visualAssets.homeHero,
    packages: [
      {
        id: 'ungaran-basecamp',
        name: 'Mulai dari Basecamp',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 550000,
        description: 'Paket ringkas untuk peserta yang menuju basecamp secara mandiri.',
        includes: ['Tiket pendakian', 'Koordinasi di basecamp', 'Panduan persiapan'],
      },
      {
        id: 'ungaran-semarang',
        name: 'Perjalanan dari Semarang',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 850000,
        description: 'Perjalanan dengan transportasi lokal dan dukungan guide.',
        includes: [
          'Transportasi dari meeting point Semarang',
          'Tiket pendakian',
          'Guide perjalanan',
          'Konsumsi pendakian',
        ],
      },
    ],
    meetingPoints: [
      { name: 'Kota Semarang', prices: { 'ungaran-basecamp': null, 'ungaran-semarang': 950000 } },
      {
        name: 'Basecamp Perantunan',
        prices: { 'ungaran-basecamp': 550000, 'ungaran-semarang': null },
      },
    ],
    itinerary: [
      {
        day: 1,
        title: 'Menuju Basecamp Perantunan',
        activities: [
          {
            time: 'Sore',
            title: 'Berkumpul di Semarang',
            description: 'Koordinasi peserta dan perjalanan menuju basecamp.',
          },
          {
            time: 'Malam',
            title: 'Briefing dan istirahat',
            description: 'Pengecekan kebutuhan perjalanan dan persiapan pendakian.',
          },
        ],
      },
      {
        day: 2,
        title: 'Pendakian Gunung Ungaran',
        activities: [
          {
            time: 'Pagi',
            title: 'Memulai pendakian',
            description: 'Registrasi dan perjalanan melewati jalur Perantunan.',
          },
          {
            time: 'Siang',
            title: 'Menuju puncak dan turun',
            description: 'Menikmati waktu di puncak sesuai kondisi, kemudian kembali ke basecamp.',
          },
        ],
      },
    ],
    included: [
      'Tiket pendakian',
      'Koordinasi perjalanan',
      'Transportasi sesuai paket yang dipilih',
    ],
    excluded: ['Perlengkapan pribadi', 'Kebutuhan di luar rincian paket', 'Pengeluaran pribadi'],
    equipment: [
      'Daypack atau carrier',
      'Sepatu trekking',
      'Jas hujan',
      'Air minum',
      'Camilan',
      'Obat pribadi',
    ],
    addOns: ['Sewa perlengkapan pendakian', 'Guide tambahan', 'Dokumentasi perjalanan'],
  },
  {
    id: 'destination-argopuro',
    slug: 'gunung-argopuro',
    name: 'Gunung Argopuro',
    routeName: 'Lintas Baderan – Bremi',
    city: 'Probolinggo – Situbondo',
    regency: 'Kabupaten Probolinggo dan Kabupaten Situbondo',
    province: 'Jawa Timur',
    elevationMeters: 3088,
    difficulty: 'Advanced',
    durationFromJakarta: '6 hari 5 malam',
    durationFromBasecamp: '5 hari 4 malam',
    description:
      'Lintas Baderan–Bremi membawa pendaki melintasi bentang alam yang berubah dari hutan, padang savana, hingga kawasan danau. Perjalanan panjang ini melewati wilayah Situbondo dan Probolinggo, sehingga membutuhkan waktu, stamina, serta logistik yang direncanakan dengan baik.',
    routeCharacter:
      'Rute lintas menghubungkan Baderan di Situbondo dengan Bremi di Probolinggo. Cikasur dan Danau Taman Hidup menjadi bagian dari perjalanan; jarak dan kondisi medan menuntut pengelolaan tenaga serta air yang cermat.',
    image: visualAssets.documentation,
    packages: [
      {
        id: 'argopuro-independent',
        name: 'Lintas dengan Logistik Mandiri',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 1750000,
        description: 'Dukungan transportasi dan guide; peserta membawa kebutuhan logistik pribadi.',
        includes: [
          'Transportasi sesuai meeting point',
          'Tiket pendakian',
          'Guide lintas jalur',
          'Koordinasi logistik',
        ],
      },
      {
        id: 'argopuro-full-support',
        name: 'Lintas dengan Dukungan Logistik',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 2350000,
        description: 'Perjalanan multi-hari dengan dukungan perlengkapan dan konsumsi kelompok.',
        includes: [
          'Transportasi sesuai meeting point',
          'Tiket pendakian',
          'Guide lintas jalur',
          'Tenda dan perlengkapan kelompok',
          'Logistik serta konsumsi perjalanan',
        ],
      },
    ],
    meetingPoints: [
      {
        name: 'Jakarta',
        prices: { 'argopuro-independent': 3250000, 'argopuro-full-support': 4000000 },
      },
      {
        name: 'Surabaya',
        prices: { 'argopuro-independent': 2250000, 'argopuro-full-support': 2850000 },
      },
      {
        name: 'Basecamp Baderan',
        prices: { 'argopuro-independent': 1750000, 'argopuro-full-support': 2350000 },
      },
    ],
    itinerary: [
      {
        day: 1,
        title: 'Menuju Baderan',
        activities: [
          {
            time: 'Pagi',
            title: 'Berangkat dari meeting point',
            description: 'Perjalanan menuju Situbondo dan koordinasi kebutuhan lintas.',
          },
          {
            time: 'Malam',
            title: 'Persiapan di basecamp',
            description: 'Pengecekan logistik, perlengkapan, dan briefing jalur.',
          },
        ],
      },
      {
        day: 2,
        title: 'Baderan menuju Cikasur',
        activities: [
          {
            time: 'Pagi',
            title: 'Memulai lintas',
            description: 'Pendakian melewati kawasan hutan menuju padang savana Cikasur.',
          },
          {
            time: 'Sore',
            title: 'Mendirikan camp',
            description: 'Istirahat dan pengelolaan logistik untuk hari berikutnya.',
          },
        ],
      },
      {
        day: 3,
        title: 'Cikasur menuju kawasan Sabana Lonceng',
        activities: [
          {
            time: 'Pagi',
            title: 'Melanjutkan perjalanan lintas',
            description: 'Menyusuri jalur antar kawasan camp dengan jeda terencana.',
          },
          {
            time: 'Sore',
            title: 'Persiapan summit',
            description: 'Beristirahat dan menyiapkan kebutuhan pendakian puncak.',
          },
        ],
      },
      {
        day: 4,
        title: 'Puncak dan Danau Taman Hidup',
        activities: [
          {
            time: 'Dini hari',
            title: 'Perjalanan menuju puncak',
            description: 'Pendakian bersama guide menyesuaikan kondisi jalur.',
          },
          {
            time: 'Siang',
            title: 'Menuju Danau Taman Hidup',
            description: 'Turun dan beristirahat di kawasan danau.',
          },
        ],
      },
      {
        day: 5,
        title: 'Danau Taman Hidup menuju Bremi',
        activities: [
          {
            time: 'Pagi',
            title: 'Memulai perjalanan turun',
            description: 'Melanjutkan lintas menuju pintu keluar Bremi.',
          },
          {
            time: 'Sore',
            title: 'Tiba dan perjalanan pulang',
            description: 'Koordinasi akhir perjalanan dan kembali ke meeting point.',
          },
        ],
      },
    ],
    included: [
      'Transportasi sesuai meeting point',
      'Tiket pendakian',
      'Guide lintas jalur',
      'Koordinasi perjalanan',
    ],
    excluded: ['Perlengkapan pribadi', 'Kebutuhan di luar rincian paket', 'Pengeluaran pribadi'],
    equipment: [
      'Carrier 50–60 L',
      'Sepatu trekking',
      'Jaket hangat',
      'Headlamp dan baterai cadangan',
      'Jas hujan',
      'Perlengkapan tidur',
      'Air minum dan obat pribadi',
    ],
    addOns: ['Porter pribadi', 'Perlengkapan tidur', 'Dokumentasi lintas'],
  },
  {
    id: 'destination-ranu-kumbolo',
    slug: 'ranukumbolo-via-ranupani',
    name: 'Ranu Kumbolo',
    routeName: 'Jalur Ranu Pani',
    city: 'Lumajang',
    regency: 'Kabupaten Lumajang',
    province: 'Jawa Timur',
    elevationMeters: 2386,
    difficulty: 'Beginner',
    durationFromJakarta: '4 hari 3 malam · keberangkatan Jakarta',
    durationFromBasecamp: '2 hari 1 malam · keberangkatan Malang',
    description:
      'Ranu Kumbolo berada di jalur pendakian Semeru, di dalam kawasan Taman Nasional Bromo Tengger Semeru. Danau pada ketinggian sekitar 2.386 mdpl ini dikelilingi bukit dan hutan pegunungan. Perjalanan dari Ranu Pani melewati jalur hutan serta punggungan terbuka sebelum mencapai tepian danau; medan yang terus berubah membuat persiapan fisik dan perlengkapan hangat tetap penting.',
    routeCharacter:
      'Jalur dimulai dari Ranu Pani dan melewati empat pos pendakian. Trek bergantian antara hutan, tanjakan, dan bagian terbuka. Setelah tiba di Ranu Kumbolo, aktivitas dan lokasi berkemah harus mengikuti batas serta arahan petugas kawasan.',
    image: visualAssets.destinationLandscape,
    gallery: [
      visualAssets.destinationLandscape,
      visualAssets.dayHike,
      visualAssets.campsiteNight,
      visualAssets.campsiteWoodland,
      visualAssets.documentation,
      visualAssets.footwear,
      visualAssets.planning,
    ],
    overviewParagraphs: [
      'Ranu Kumbolo adalah danau alami di jalur pendakian Semeru, Lumajang, Jawa Timur. Garis perbukitan yang mengapit danau membentuk lanskap terbuka yang menjadi ciri khas kawasan ini.',
      'Perjalanan dimulai dari Desa Ranu Pani. Sebelum memasuki jalur, pendaki melakukan registrasi, pemeriksaan persyaratan, dan briefing sesuai prosedur Balai Besar Taman Nasional Bromo Tengger Semeru.',
      'Pendakian menuju danau melewati empat pos dengan kombinasi jalur hutan dan tanjakan. Jarak serta waktu tempuh bergantung pada kondisi jalur, cuaca, dan ritme rombongan.',
      'Udara malam di kawasan danau dapat terasa sangat dingin. Siapkan lapisan pakaian hangat, perlengkapan tidur yang sesuai, dan rencana hidrasi untuk perjalanan naik maupun turun.',
      'Keindahan danau bergantung pada kelestarian kawasan. Tetap berada di area yang diizinkan, ikuti instruksi petugas, dan bawa kembali seluruh sampah.',
    ],
    routeStages: [
      {
        name: 'Ranu Pani',
        description:
          'Desa dan pintu masuk pendakian. Selesaikan registrasi, pemeriksaan persyaratan, dan briefing sebelum memasuki jalur.',
      },
      {
        name: 'Pos pendakian',
        description:
          'Empat pos membagi perjalanan menuju danau. Trek melewati hutan, tanjakan, dan punggungan dengan jeda sesuai kondisi rombongan.',
      },
      {
        name: 'Ranu Kumbolo',
        description:
          'Danau pegunungan sekitar 2.386 mdpl. Berkemah dan beraktivitas hanya di area yang diizinkan petugas.',
      },
    ],
    packages: [
      {
        id: 'ranu-journey',
        name: 'Paket A · Pendakian dan Camp',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 850000,
        description:
          'Paket untuk peserta yang ingin bergabung dalam pendakian terjadwal dengan dukungan dasar tim dan perlengkapan kelompok.',
        includes: [
          'Koordinasi perjalanan dan registrasi',
          'Guide pendakian',
          'Tenda dan perlengkapan kelompok',
        ],
      },
      {
        id: 'ranu-landscape',
        name: 'Paket B · Camp Lengkap',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 1050000,
        description:
          'Dukungan perjalanan dengan perlengkapan camp bersama, logistik kelompok, dan konsumsi selama pendakian.',
        includes: [
          'Koordinasi perjalanan dan registrasi',
          'Guide pendakian',
          'Tenda dan perlengkapan kelompok',
          'Logistik dan konsumsi kelompok',
        ],
      },
      {
        id: 'ranu-full-support',
        name: 'Paket C · Camp dan Porter Tim',
        tripType: 'OPEN',
        experience: 'CAMPING',
        priceFrom: 1350000,
        description:
          'Pilihan dengan dukungan porter tim untuk membawa perlengkapan dan logistik bersama selama perjalanan.',
        includes: [
          'Koordinasi perjalanan dan registrasi',
          'Guide pendakian',
          'Tenda dan perlengkapan kelompok',
          'Logistik dan konsumsi kelompok',
          'Porter tim',
        ],
      },
    ],
    meetingPoints: [
      {
        name: 'Stasiun Malang',
        prices: {
          'ranu-journey': 1150000,
          'ranu-landscape': 1350000,
          'ranu-full-support': 1650000,
        },
      },
      {
        name: 'Jakarta',
        prices: {
          'ranu-journey': 1750000,
          'ranu-landscape': 2050000,
          'ranu-full-support': 2350000,
        },
      },
      {
        name: 'Ranu Pani',
        prices: {
          'ranu-journey': 850000,
          'ranu-landscape': 1050000,
          'ranu-full-support': 1350000,
        },
      },
      {
        name: 'Tumpang',
        prices: {
          'ranu-journey': 900000,
          'ranu-landscape': 1150000,
          'ranu-full-support': 1450000,
        },
      },
      {
        name: 'Lokasi lain',
        prices: { 'ranu-journey': null, 'ranu-landscape': null, 'ranu-full-support': null },
      },
    ],
    itinerary: [
      {
        day: 1,
        title: 'Ranu Pani menuju Ranu Kumbolo',
        activities: [
          {
            time: 'Sebelum mulai',
            title: 'Registrasi dan pemeriksaan persiapan',
            description: 'Ikuti prosedur pengelola dan briefing perjalanan sebelum memasuki jalur.',
          },
          {
            time: 'Perjalanan',
            title: 'Trekking menuju kawasan danau',
            description:
              'Perjalanan bertahap melalui pos; ritme dan waktu mengikuti kondisi kelompok serta jalur.',
          },
          {
            time: 'Setibanya',
            title: 'Istirahat dan aktivitas di area yang diizinkan',
            description: 'Lokasi camp, kegiatan, dan batas kawasan mengikuti arahan petugas.',
          },
        ],
      },
      {
        day: 2,
        title: 'Ranu Kumbolo kembali ke Ranu Pani',
        activities: [
          {
            time: 'Pagi',
            title: 'Persiapan perjalanan turun',
            description: 'Rapikan perlengkapan dan pastikan area ditinggalkan tanpa sampah.',
          },
          {
            time: 'Perjalanan',
            title: 'Kembali melalui jalur yang sama',
            description:
              'Perjalanan turun dilakukan bersama kelompok dengan jeda sesuai kebutuhan.',
          },
          {
            time: 'Setibanya',
            title: 'Pemeriksaan akhir dan perjalanan pulang',
            description: 'Waktu kepulangan mengikuti kondisi jalur dan pengaturan transportasi.',
          },
        ],
      },
    ],
    itineraryOptions: [
      {
        id: 'ranu-start-malang',
        label: 'Start Malang / Tumpang · 2 hari',
        days: [
          {
            day: 1,
            title: 'Malang menuju Ranu Pani dan Ranu Kumbolo',
            activities: [
              {
                time: 'Sebelum mulai',
                title: 'Berkumpul dan menuju Ranu Pani',
                description:
                  'Titik kumpul dan waktu transportasi mengikuti jadwal yang nantinya dikonfirmasi.',
              },
              {
                time: 'Persiapan',
                title: 'Registrasi dan briefing',
                description: 'Ikuti persyaratan pengelola kawasan dan pemeriksaan perlengkapan.',
              },
              {
                time: 'Perjalanan',
                title: 'Trekking menuju Ranu Kumbolo',
                description:
                  'Ritme, waktu tempuh, dan jeda menyesuaikan keadaan jalur dan peserta.',
              },
            ],
          },
          {
            day: 2,
            title: 'Ranu Kumbolo kembali ke meeting point',
            activities: [
              {
                time: 'Pagi',
                title: 'Persiapan dan perjalanan turun',
                description: 'Tinggalkan area sesuai aturan dan bawa kembali seluruh sampah.',
              },
              {
                time: 'Perjalanan',
                title: 'Kembali ke Ranu Pani',
                description:
                  'Perjalanan turun dilakukan bersama rombongan dan mengikuti arahan petugas.',
              },
              {
                time: 'Kepulangan',
                title: 'Perjalanan ke Malang atau Tumpang',
                description: 'Waktu tiba bergantung pada kondisi jalur dan transportasi.',
              },
            ],
          },
        ],
      },
      {
        id: 'ranu-start-jakarta',
        label: 'Start Jakarta · 4 hari',
        days: [
          {
            day: 1,
            title: 'Perjalanan dari Jakarta menuju Jawa Timur',
            activities: [
              {
                time: 'Sesuai jadwal',
                title: 'Berkumpul dan berangkat',
                description: 'Moda, titik kumpul, dan jam keberangkatan belum ditetapkan.',
              },
              {
                time: 'Perjalanan',
                title: 'Menuju area Malang',
                description: 'Rencana transit dan transportasi darat mengikuti konfigurasi produk.',
              },
            ],
          },
          {
            day: 2,
            title: 'Ranu Pani menuju Ranu Kumbolo',
            activities: [
              {
                time: 'Persiapan',
                title: 'Registrasi, pemeriksaan, dan briefing',
                description: 'Ketentuan resmi mengikuti informasi terbaru dari pengelola kawasan.',
              },
              {
                time: 'Perjalanan',
                title: 'Trekking menuju kawasan danau',
                description: 'Perjalanan bertahap dengan waktu yang mengikuti keadaan lapangan.',
              },
            ],
          },
          {
            day: 3,
            title: 'Ranu Kumbolo kembali ke Ranu Pani',
            activities: [
              {
                time: 'Pagi',
                title: 'Persiapan perjalanan turun',
                description:
                  'Pastikan area ditinggalkan bersih dan ikuti waktu yang ditentukan petugas.',
              },
              {
                time: 'Perjalanan',
                title: 'Kembali melalui jalur yang sama',
                description: 'Perjalanan turun menyesuaikan kondisi kelompok dan jalur.',
              },
            ],
          },
          {
            day: 4,
            title: 'Perjalanan kembali ke Jakarta',
            activities: [
              {
                time: 'Sesuai jadwal',
                title: 'Perjalanan pulang',
                description:
                  'Titik transit, moda, dan jam tiba menunggu konfigurasi keberangkatan resmi.',
              },
            ],
          },
        ],
      },
    ],
    included: [
      'Koordinasi perjalanan dan registrasi',
      'Guide pendakian',
      'Tenda dan perlengkapan kelompok',
      'Porter tim untuk perlengkapan bersama',
      'Konsumsi selama pendakian',
    ],
    excluded: [
      'Transportasi menuju meeting point',
      'Perlengkapan pribadi pendaki',
      'Konsumsi dan kebutuhan di luar rincian paket',
      'Pengeluaran pribadi',
    ],
    equipment: [
      'Carrier sesuai kebutuhan perjalanan',
      'Sepatu trekking dengan daya cengkeram baik',
      'Jaket hangat dan lapisan tahan cuaca',
      'Perlengkapan tidur untuk perjalanan camping',
      'Headlamp dan baterai cadangan',
      'Perlengkapan minum dan obat pribadi',
      'Kantong untuk membawa kembali sampah',
    ],
    addOns: ['Sewa sleeping bag dan matras', 'Porter pribadi', 'Dokumentasi perjalanan'],
    faqs: [
      {
        question: 'Di mana titik awal perjalanan ke Ranu Kumbolo?',
        answer:
          'Akses pendakian menuju Ranu Kumbolo dimulai dari Ranu Pani. Persyaratan dan proses registrasi harus mengikuti informasi terbaru dari pengelola kawasan.',
      },
      {
        question: 'Berapa lama perjalanan menuju Ranu Kumbolo?',
        answer:
          'Dari Ranu Pani, perjalanan umumnya direncanakan selama dua hari satu malam. Keberangkatan dari Jakarta membutuhkan waktu tambahan untuk perjalanan darat. Waktu tempuh trekking mengikuti kondisi jalur dan ritme rombongan.',
      },
      {
        question: 'Apakah Ranu Kumbolo cocok untuk pendaki pemula?',
        answer:
          'Rute dapat dipertimbangkan pendaki pemula yang memiliki kesiapan fisik, perlengkapan, dan waktu istirahat yang cukup. Jalur tetap memiliki tanjakan dan berada di ketinggian; ikuti arahan guide serta ketentuan pengelola kawasan.',
      },
    ],
  },
];
