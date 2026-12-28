import { ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { CmsTemplateRegistry } from './cms-template.registry.js';
import { SiteConfigurationRegistry } from './site-configuration.registry.js';

type StarterPage = {
  slug: string;
  templateKey: 'HOME' | 'ABOUT' | 'CONTACT' | 'FAQ' | 'POLICY' | 'TEAM_DIRECTORY';
  content: Record<string, unknown>;
};

const faqItems = [
  {
    question: 'Apa perbedaan Open Trip dan Private Trip?',
    answer:
      'Open Trip adalah perjalanan dengan peserta yang bergabung bersama peserta lainnya dalam satu jadwal keberangkatan.\n\nPrivate Trip adalah perjalanan yang disiapkan untuk kelompok atau rombongan sendiri sesuai pengaturan perjalanan yang disepakati bersama NUN ADVENTURE.',
    category: 'Perjalanan',
  },
  {
    question: 'Bagaimana pilihan pembayaran untuk pemesanan trip?',
    answer:
      'Tersedia dua pilihan pembayaran:\n\n- DP (Down Payment): pembayaran sebesar 50% dari total kewajiban Booking.\n- FULL: pembayaran sebesar 100% dari total kewajiban Booking.\n\nJumlah pembayaran dihitung berdasarkan total kewajiban Booking oleh sistem.',
    category: 'Pembayaran',
  },
  {
    question: 'Bagaimana jika saya belum melunasi pembayaran?',
    answer:
      'Untuk pemesanan dengan skema DP, sisa pembayaran harus dilunasi paling lambat H-3 sebelum keberangkatan.\n\nApabila sampai batas tersebut pembayaran belum dilunasi, Booking dinyatakan forfeited sesuai ketentuan pembayaran yang berlaku.',
    category: 'Pembayaran',
  },
  {
    question: 'Bagaimana ketentuan pembatalan dan refund?',
    answer:
      'Ketentuan pembatalan perjalanan dan pengembalian dana diatur dalam Kebijakan Refund NUN ADVENTURE. Silakan baca halaman Kebijakan Refund untuk mengetahui persentase pengembalian dana, ketentuan pembatalan oleh peserta maupun NUN ADVENTURE, serta proses pengajuan refund.',
    category: 'Pembatalan dan Refund',
  },
  {
    question: 'Bagaimana cara melakukan pembayaran?',
    answer:
      'Pembayaran dilakukan melalui kanal pembayaran Midtrans yang disediakan pada proses pemesanan. Status pembayaran diproses melalui integrasi sistem pembayaran. Peserta tidak perlu mengirim bukti transfer secara manual.',
    category: 'Pembayaran',
  },
  {
    question: 'Jenis perjalanan apa saja yang tersedia?',
    answer:
      'NUN ADVENTURE menyediakan Open Trip, Private Trip, Camping, dan One Day Trip resmi. Ketersediaan perjalanan mengikuti paket dan jadwal yang dipublikasikan.',
    category: 'Perjalanan',
  },
  {
    question: 'Bisakah saya mendaftarkan lebih dari satu peserta dalam satu pemesanan?',
    answer:
      'Bisa. Satu pemesanan dapat mencakup beberapa peserta. Pemesan wajib mengisi data setiap peserta untuk keperluan administrasi dan manifest keberangkatan.',
    category: 'Pemesanan',
  },
  {
    question: 'Bagaimana saya mengetahui informasi keberangkatan?',
    answer:
      'Informasi jadwal, paket, dan ketentuan perjalanan disampaikan melalui kanal komunikasi resmi NUN ADVENTURE dan informasi pemesanan yang tersedia.',
    category: 'Perjalanan',
  },
] as const;

const starterPages: StarterPage[] = [
  {
    slug: 'home',
    templateKey: 'HOME',
    content: {
      hero: {
        title: 'Jelajahi alam bersama NUN ADVENTURE',
        subtitle: 'Open Trip · Private Trip · Camping · One Day Trip',
        body: 'Temukan perjalanan yang sesuai dengan tujuan dan ritmemu. Kenali destinasi, pilihan paket, jadwal keberangkatan, dan informasi penting sebelum memulai petualangan.',
      },
      story: {
        heading: 'Mulai perjalanan dengan informasi yang jelas',
        body: 'Setiap perjalanan memiliki karakter, kebutuhan persiapan, dan kondisi lapangan yang berbeda. NUN ADVENTURE menyajikan informasi perjalanan agar kamu dapat mengenali pilihan trip dan mempersiapkan diri sebelum mendaftar.',
      },
      highlights: [
        {
          title: 'Pilihan perjalanan',
          description: 'Jelajahi Open Trip, Private Trip, Camping, dan One Day Trip resmi.',
        },
        {
          title: 'Informasi sebelum berangkat',
          description:
            'Kenali destinasi, itinerary, paket, titik pertemuan, dan persyaratan perjalanan.',
        },
        {
          title: 'Pemesanan terarah',
          description:
            'Pilih jadwal dan paket yang tersedia, lalu ikuti proses pemesanan melalui website.',
        },
      ],
    },
  },
  {
    slug: 'gallery',
    templateKey: 'HOME',
    content: {
      hero: {
        title: 'Ada banyak cara untuk dekat dengan alam.',
        subtitle: 'Jurnal visual',
        body: 'Lanskap, perjalanan, dan persiapan kecil yang membuat pengalaman di alam terasa berarti. Jelajahi inspirasi visual untuk merencanakan perjalanan berikutnya.',
      },
      story: {
        heading: 'Lanskap, langkah, dan jeda.',
        body: 'Kumpulan foto perjalanan NUN ADVENTURE yang dipilih dan diterbitkan melalui revisi CMS. Setiap foto membawa cerita tentang alam, perjalanan, dan persiapan.',
      },
    },
  },
  {
    slug: 'about',
    templateKey: 'ABOUT',
    content: {
      hero: {
        title: 'Tentang NUN ADVENTURE',
        subtitle: 'Teman merencanakan perjalanan alam',
        body: 'NUN ADVENTURE menghadirkan informasi dan pilihan perjalanan alam melalui Open Trip, Private Trip, Camping, dan One Day Trip resmi.',
      },
      story: {
        heading: 'Perjalanan dimulai dari persiapan yang baik',
        body: 'Kami percaya setiap perjalanan perlu dipahami sebelum dijalani. Karena itu, informasi destinasi, jadwal, paket, titik pertemuan, dan persyaratan perjalanan disajikan agar calon peserta dapat menentukan pilihan dengan lebih jelas. Kondisi alam dan akses lokasi dapat berubah; selalu periksa informasi terbaru sebelum keberangkatan.',
      },
      highlights: [
        {
          title: 'Kenali tujuan',
          description: 'Baca informasi destinasi dan karakter perjalanan sebelum memilih.',
        },
        {
          title: 'Pilih format trip',
          description: 'Sesuaikan Open Trip atau Private Trip dengan rencana perjalananmu.',
        },
        {
          title: 'Persiapkan diri',
          description:
            'Perhatikan itinerary, perlengkapan, persyaratan, dan informasi keselamatan.',
        },
      ],
    },
  },
  {
    slug: 'contact',
    templateKey: 'CONTACT',
    content: {
      title: 'Hubungi NUN ADVENTURE',
      intro:
        'Untuk pertanyaan mengenai pilihan trip, jadwal, pemesanan, atau informasi perjalanan, hubungi NUN ADVENTURE melalui kanal sosial resmi yang tercantum pada website ini. Pastikan informasi keberangkatan dan kondisi lokasi telah dikonfirmasi sebelum melakukan perjalanan.',
    },
  },
  {
    slug: 'team',
    templateKey: 'TEAM_DIRECTORY',
    content: {
      title: 'Kenali tim NUN ADVENTURE',
      intro:
        'Kenali para pemandu dan anggota tim yang mendampingi perjalanan bersama NUN ADVENTURE.',
    },
  },
  {
    slug: 'faq',
    templateKey: 'FAQ',
    content: {
      title: 'Pertanyaan Umum',
      intro:
        'Temukan jawaban atas pertanyaan seputar pemesanan dan perjalanan bersama NUN ADVENTURE.',
    },
  },
  {
    slug: 'refund',
    templateKey: 'POLICY',
    content: {
      title: 'Kebijakan Refund',
      lastUpdated: '22 Desember 2026',
      sections: [
        {
          heading: '1. Ketentuan Umum',
          body: 'Kebijakan Refund ini mengatur pengembalian dana atas pembatalan Booking perjalanan NUN ADVENTURE.\n\nPerhitungan refund mengikuti waktu pembatalan terhadap tanggal keberangkatan yang tercatat pada Booking.',
        },
        {
          heading: '2. Persentase Pengembalian Dana',
          body: 'Besaran refund mengikuti ketentuan berikut:\n\n- H-14 atau lebih awal: 100%.\n- H-13 sampai H-7: 50%.\n- H-6 sampai H-0: 0%.',
        },
        {
          heading: '3. Dasar Perhitungan',
          body: 'Persentase refund diterapkan berdasarkan total kewajiban Booking yang menjadi dasar perhitungan refund.\n\nPerhitungan dilakukan oleh sistem berdasarkan kebijakan yang berlaku dan disimpan sebagai catatan perhitungan refund.',
        },
        {
          heading: '4. Proses Pengajuan',
          body: 'Peserta atau pemesan dapat mengajukan pembatalan melalui kanal resmi NUN ADVENTURE.\n\nPengajuan harus dapat dikaitkan dengan Booking yang bersangkutan dan diverifikasi oleh pihak berwenang.',
        },
        {
          heading: '5. Pemeriksaan dan Persetujuan',
          body: 'Setelah pengajuan diterima:\n\n1. Data Booking diperiksa.\n2. Waktu pembatalan ditentukan.\n3. Sistem menghitung jumlah refund sesuai kebijakan.\n4. Admin memeriksa hasil perhitungan.\n5. Admin dapat menyetujui jumlah hasil perhitungan atau menolak pengajuan.\n\nAdmin tidak mengubah sendiri persentase atau nominal hasil perhitungan kebijakan.',
        },
        {
          heading: '6. Pembayaran Refund',
          body: 'Refund yang disetujui diproses melalui mekanisme pembayaran yang ditetapkan NUN ADVENTURE.\n\nSetiap refund yang disetujui memiliki satu catatan payout untuk menjaga keterlacakan transaksi.',
        },
        {
          heading: '7. Ketentuan Tambahan',
          body: 'Pengajuan refund harus mengikuti prosedur verifikasi yang ditetapkan.\n\nInformasi status pengajuan dan hasil pemeriksaan disampaikan melalui kanal komunikasi resmi NUN ADVENTURE.',
        },
        {
          heading: '8. Bagaimana jika NUN ADVENTURE membatalkan keberangkatan?',
          body: 'Jika NUN ADVENTURE membatalkan trip karena kondisi cuaca, keadaan kahar (force majeure), kuota peserta tidak terpenuhi, atau alasan pembatalan operasional lainnya yang berlaku, peserta berhak memilih salah satu:\n\n1. Pengembalian dana sebesar 100% dari seluruh dana yang telah dibayarkan kepada NUN ADVENTURE, tanpa potongan.\n2. Pemindahan jadwal keberangkatan ke tanggal lain tanpa biaya tambahan.\n\nPilihan tersebut ditentukan oleh peserta, bukan dipaksakan oleh penyelenggara.',
        },
        {
          heading: '9. Kontak',
          body: 'Untuk pertanyaan mengenai pembatalan dan refund:\n\nSilakan gunakan kanal sosial resmi NUN ADVENTURE yang tercantum pada halaman Kontak.',
        },
      ],
    },
  },
  {
    slug: 'terms',
    templateKey: 'POLICY',
    content: {
      title: 'Syarat & Ketentuan',
      lastUpdated: '22 Desember 2026',
      sections: [
        {
          heading: '1. Ketentuan Umum',
          body: 'Dengan melakukan pemesanan perjalanan melalui NUN ADVENTURE, peserta dianggap telah membaca dan memahami Syarat & Ketentuan ini.\n\nKetentuan ini berlaku untuk layanan Open Trip, Private Trip, Camping, dan One Day Trip resmi yang ditawarkan NUN ADVENTURE.',
        },
        {
          heading: '2. Pemesanan',
          body: '1. Pemesanan dilakukan melalui kanal resmi NUN ADVENTURE.\n2. Pemesan wajib memberikan informasi kontak yang dapat dihubungi.\n3. Informasi peserta harus diberikan secara benar dan sesuai kebutuhan administrasi perjalanan.\n4. Pemesanan dicatat dalam sistem berdasarkan informasi dan pilihan perjalanan yang dikirimkan.\n5. Ketentuan konfirmasi Booking mengikuti status pemesanan dan pembayaran yang berlaku.',
        },
        {
          heading: '3. Ketentuan Pembayaran',
          body: 'Peserta dapat memilih salah satu skema pembayaran:\n\n- DP sebesar tepat 50% dari total kewajiban Booking.\n- FULL sebesar 100% dari total kewajiban Booking.\n\nBesaran kewajiban pembayaran dihitung oleh sistem berdasarkan total Booking.\n\nPembayaran dilakukan melalui kanal pembayaran resmi yang disediakan NUN ADVENTURE.',
        },
        {
          heading: '4. Pelunasan',
          body: 'Untuk peserta yang memilih DP, sisa kewajiban pembayaran harus dilunasi paling lambat H-3 sebelum keberangkatan.\n\nApabila sisa pembayaran belum dilunasi sampai batas tersebut, Booking dinyatakan forfeited sesuai ketentuan yang berlaku.',
        },
        {
          heading: '5. Informasi Peserta',
          body: 'Pemesan bertanggung jawab memastikan informasi peserta yang diberikan benar dan lengkap.\n\nData peserta digunakan untuk administrasi Booking dan manifest keberangkatan.',
        },
        {
          heading: '6. Pelaksanaan Perjalanan',
          body: 'Peserta wajib memperhatikan informasi perjalanan, jadwal, arahan, dan ketentuan operasional yang disampaikan oleh NUN ADVENTURE.\n\nPeserta diharapkan mengikuti arahan tim perjalanan selama kegiatan berlangsung.\n\nKetentuan keselamatan, perubahan jadwal, kondisi cuaca, dan keadaan di luar kendali penyelenggara perlu mengikuti kebijakan operasional perjalanan yang berlaku.',
        },
        {
          heading: '7. Pembatalan dan Refund',
          body: 'Pembatalan dan pengembalian dana mengikuti Kebijakan Refund NUN ADVENTURE yang berlaku.\n\nBesaran refund ditentukan berdasarkan waktu pembatalan sesuai kategori kebijakan.',
        },
        {
          heading: '8. Perubahan Informasi dan Ketentuan',
          body: 'NUN ADVENTURE dapat memperbarui informasi perjalanan atau ketentuan layanan apabila diperlukan.\n\nPerubahan yang berdampak pada pemesanan peserta harus dikomunikasikan melalui kanal resmi.',
        },
        {
          heading: '9. Penyalahgunaan Layanan',
          body: 'Peserta dilarang memberikan informasi palsu, melakukan penyalahgunaan sistem pemesanan, atau menggunakan layanan untuk tujuan yang melanggar hukum.',
        },
        {
          heading: '10. Kontak Resmi',
          body: 'Pertanyaan mengenai pemesanan dan perjalanan dapat disampaikan melalui:\n\nSilakan gunakan kanal sosial resmi NUN ADVENTURE yang tercantum pada halaman Kontak.',
        },
      ],
    },
  },
  {
    slug: 'privacy',
    templateKey: 'POLICY',
    content: {
      title: 'Kebijakan Privasi',
      lastUpdated: '22 Desember 2026',
      sections: [
        {
          heading: '1. Pendahuluan',
          body: 'NUN ADVENTURE menghargai privasi setiap calon peserta, peserta, dan pihak yang menggunakan layanan kami.\n\nKebijakan Privasi ini menjelaskan bagaimana NUN ADVENTURE mengumpulkan, menggunakan, menyimpan, melindungi, dan mengelola informasi pribadi dalam proses pemesanan serta pelaksanaan perjalanan.',
        },
        {
          heading: '2. Data yang Dikumpulkan',
          body: 'Dalam menyediakan layanan, kami dapat mengumpulkan informasi yang diperlukan, antara lain:\n\n- Nama dan identitas peserta.\n- Nomor telepon dan informasi kontak.\n- Informasi pemesanan dan perjalanan.\n- Data identitas yang diperlukan untuk administrasi perjalanan.\n- Informasi pembayaran dan status transaksi.\n- Informasi komunikasi dengan tim NUN ADVENTURE.\n\nData yang dikumpulkan dibatasi pada kebutuhan operasional dan administrasi layanan.',
        },
        {
          heading: '3. Tujuan Penggunaan Data',
          body: 'Informasi peserta digunakan untuk:\n\n- Memproses dan mengelola pemesanan.\n- Mengelola data peserta dan manifest keberangkatan.\n- Menghubungi peserta terkait jadwal dan informasi perjalanan.\n- Memproses pembayaran dan verifikasi status transaksi.\n- Menangani perubahan, pembatalan, dan refund.\n- Memenuhi kewajiban administrasi dan hukum yang berlaku.\n- Menjaga keamanan serta mencegah penyalahgunaan layanan.',
        },
        {
          heading: '4. Perlindungan Data',
          body: 'NUN ADVENTURE menerapkan langkah perlindungan teknis dan operasional untuk menjaga kerahasiaan dan keamanan informasi peserta.\n\nAkses terhadap data dibatasi sesuai kebutuhan dan kewenangan pekerjaan.\n\nInformasi pribadi tidak boleh diakses atau digunakan di luar tujuan layanan yang sah.',
        },
        {
          heading: '5. Pembagian Informasi',
          body: 'Informasi peserta dapat diproses atau dibagikan secara terbatas kepada pihak yang diperlukan untuk menjalankan layanan, termasuk penyedia pembayaran dan pihak operasional perjalanan.\n\nPembagian informasi dilakukan sesuai kebutuhan layanan dan ketentuan hukum yang berlaku.',
        },
        {
          heading: '6. Penyimpanan dan Retensi Data',
          body: 'Informasi pribadi disimpan selama diperlukan untuk tujuan layanan, administrasi, keamanan, penyelesaian transaksi, dan pemenuhan kewajiban hukum.\n\nJangka waktu retensi serta mekanisme penghapusan mengikuti kebijakan retensi data yang ditetapkan NUN ADVENTURE.',
        },
        {
          heading: '7. Hak Pemilik Data',
          body: 'Peserta dapat menghubungi NUN ADVENTURE untuk mengajukan permintaan terkait informasi pribadinya, termasuk permintaan akses, koreksi, atau penanganan data sesuai hak yang diberikan oleh peraturan perundang-undangan.\n\nPermintaan akan diproses dengan memperhatikan kebutuhan verifikasi identitas dan kewajiban hukum.',
        },
        {
          heading: '8. Cookies dan Teknologi Situs',
          body: 'Situs NUN ADVENTURE dapat menggunakan teknologi teknis yang diperlukan untuk menjaga keamanan, menjalankan fungsi situs, dan meningkatkan pengalaman penggunaan.\n\nInformasi lebih lanjut mengenai kategori cookies dan teknologi analitik akan disampaikan apabila fitur tersebut digunakan.',
        },
        {
          heading: '9. Perubahan Kebijakan',
          body: 'NUN ADVENTURE dapat memperbarui Kebijakan Privasi ini apabila terdapat perubahan layanan, proses pengelolaan data, atau ketentuan hukum.\n\nVersi terbaru akan dipublikasikan melalui situs resmi.',
        },
        {
          heading: '10. Kontak',
          body: 'Untuk pertanyaan atau permintaan terkait privasi dan data pribadi, silakan hubungi:\n\nSilakan gunakan kanal sosial resmi NUN ADVENTURE yang tercantum pada halaman Kontak.',
        },
      ],
    },
  },
];

@Injectable()
export class CmsStarterProvisioningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly pages: CmsTemplateRegistry,
    private readonly site: SiteConfigurationRegistry,
  ) {}

  async provision(actor: string, ctx: AuditRequestContext) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ locked: number }>>`
        SELECT 1::int AS locked FROM (
          SELECT pg_advisory_xact_lock(hashtextextended('cms.starter.provision.v1', 0))
        ) AS lock_acquired
      `;

      const existing = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM site_configurations WHERE code = 'PRIMARY' LIMIT 1
      `;
      if (existing[0]) return { provisioned: false, reason: 'ALREADY_PROVISIONED' as const };

      const slugs = starterPages.map((page) => page.slug);
      const pageCollisions = await tx.$queryRaw<Array<{ slug: string }>>`
        SELECT slug FROM pages WHERE lower(slug) = ANY(${slugs}::text[])
      `;
      const menuCollisions = await tx.$queryRaw<Array<{ code: string }>>`
        SELECT code FROM navigation_menus WHERE code IN ('HEADER_PRIMARY', 'FOOTER_PRIMARY')
      `;
      const faqCount = await tx.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*)::bigint AS count FROM faq_items
      `;
      if (pageCollisions.length || menuCollisions.length || Number(faqCount[0]?.count ?? 0n) > 0) {
        throw new ConflictException({ code: 'CMS_STARTER_PROVISIONING_EXISTING_SOURCE_CONFLICT' });
      }

      for (const page of starterPages) {
        const pageId = randomUUID();
        const revisionId = randomUUID();
        const snapshot = this.pages.validate(page.templateKey, {
          schemaVersion: 1,
          templateVersion: 1,
          content: page.content,
          mediaSlots: {},
        });
        await tx.$executeRaw`
          INSERT INTO pages (id, slug, template_key, status)
          VALUES (${pageId}::uuid, ${page.slug}, ${page.templateKey}, 'PUBLISHED')
        `;
        await tx.$executeRaw`
          INSERT INTO page_revisions (id, page_id, revision_number, content_snapshot, publication_state, edited_by_user_id, published_at)
          VALUES (${revisionId}::uuid, ${pageId}::uuid, 1, ${JSON.stringify(snapshot)}::jsonb, 'PUBLISHED', ${actor}::uuid, clock_timestamp())
        `;
        await tx.$executeRaw`
          UPDATE pages SET published_revision_id = ${revisionId}::uuid, updated_at = clock_timestamp()
          WHERE id = ${pageId}::uuid
        `;
      }

      const faqIds: string[] = [];
      for (let index = 0; index < faqItems.length; index += 1) {
        const item = faqItems[index]!;
        const id = randomUUID();
        await tx.$executeRaw`
          INSERT INTO faq_items (id, question, answer, category, sort_order, is_published)
          VALUES (${id}::uuid, ${item.question}, ${item.answer}, ${item.category}, ${index}, TRUE)
        `;
        faqIds.push(id);
      }

      const headerMenuId = randomUUID();
      const footerMenuId = randomUUID();
      await tx.$executeRaw`
        INSERT INTO navigation_menus (id, code, name)
        VALUES (${headerMenuId}::uuid, 'HEADER_PRIMARY', 'Header')
      `;
      await tx.$executeRaw`
        INSERT INTO navigation_menus (id, code, name)
        VALUES (${footerMenuId}::uuid, 'FOOTER_PRIMARY', 'Footer')
      `;

      const headerItems = [
        ['Beranda', 'PAGE', 'home'],
        ['Tentang Kami', 'PAGE', 'about'],
        ['Paket Trip', 'SYSTEM_ROUTE', 'TRIP_CATALOG'],
        ['FAQ', 'PAGE', 'faq'],
        ['Kontak', 'PAGE', 'contact'],
      ] as const;
      const footerItems = [
        ['Kebijakan Privasi', 'PAGE', 'privacy'],
        ['Syarat & Ketentuan', 'PAGE', 'terms'],
        ['Kebijakan Refund', 'PAGE', 'refund'],
        ['Kontak', 'PAGE', 'contact'],
      ] as const;
      for (const [index, item] of headerItems.entries()) {
        await tx.$executeRaw`
          INSERT INTO navigation_items (menu_id, label, target_type, target_value, sort_order, is_active)
          VALUES (${headerMenuId}::uuid, ${item[0]}, ${item[1]}, ${item[2]}, ${index}, TRUE)
        `;
      }
      for (const [index, item] of footerItems.entries()) {
        await tx.$executeRaw`
          INSERT INTO navigation_items (menu_id, label, target_type, target_value, sort_order, is_active)
          VALUES (${footerMenuId}::uuid, ${item[0]}, ${item[1]}, ${item[2]}, ${index}, TRUE)
        `;
      }

      const siteId = randomUUID();
      const siteRevisionId = randomUUID();
      const snapshot = this.site.validate({
        schemaVersion: 1,
        header: { brandName: 'NUN ADVENTURE' },
        footer: {
          brandName: 'NUN ADVENTURE',
          description: 'Informasi perjalanan dan layanan resmi NUN ADVENTURE.',
          physicalAddress: null,
          policyLinks: {
            privacy: { label: 'Kebijakan Privasi', pageSlug: 'privacy' },
            terms: { label: 'Syarat & Ketentuan', pageSlug: 'terms' },
            refund: { label: 'Kebijakan Refund', pageSlug: 'refund' },
          },
        },
        headerCta: null,
        headerNavigation: headerItems.map(([label, targetType, target]) => ({
          label,
          targetType,
          target,
        })),
        footerNavigation: footerItems.map(([label, targetType, target]) => ({
          label,
          targetType,
          target,
        })),
        faqs: faqItems.map((item) => ({ ...item })),
        seo: {
          title: 'NUN ADVENTURE | Perjalanan dan Petualangan',
          description: 'Informasi perjalanan dan layanan resmi NUN ADVENTURE.',
          canonicalPath: null,
          robots: 'index,follow',
        },
        contact: { whatsappNumber: null, email: null },
        social: {
          instagramUrl: 'https://www.instagram.com/nunadventure/',
          tiktokUrl: 'https://www.tiktok.com/@nunadventureindonesia',
        },
      });

      await tx.$executeRaw`
        INSERT INTO site_configurations (id, code, status)
        VALUES (${siteId}::uuid, 'PRIMARY', 'PUBLISHED')
      `;
      await tx.$executeRaw`
        INSERT INTO site_configuration_revisions (
          id, site_configuration_id, revision_number, content_snapshot, publication_state, edited_by_user_id, published_at
        ) VALUES (
          ${siteRevisionId}::uuid, ${siteId}::uuid, 1, ${JSON.stringify(snapshot)}::jsonb, 'PUBLISHED', ${actor}::uuid, clock_timestamp()
        )
      `;
      await tx.$executeRaw`
        UPDATE site_configurations
        SET published_revision_id = ${siteRevisionId}::uuid, updated_at = clock_timestamp()
        WHERE id = ${siteId}::uuid
      `;

      await this.audit.record(tx, {
        actorType: 'HUMAN',
        actorUserId: actor,
        action: 'CMS_STARTER_CONTENT_PROVISIONED',
        entityType: 'SITE_CONFIGURATION',
        entityId: siteId,
        outcome: 'SUCCESS',
        requestId: ctx.requestId,
        sourceIp: ctx.sourceIp,
        userAgent: ctx.userAgent,
        metadata: {
          siteConfigurationRevisionId: siteRevisionId,
          pageSlugs: starterPages.map((page) => page.slug),
          faqCount: faqIds.length,
          headerMenuId,
          footerMenuId,
        },
      });

      return {
        provisioned: true,
        siteConfigurationId: siteId,
        siteConfigurationRevisionId: siteRevisionId,
        pageSlugs: starterPages.map((page) => page.slug),
        faqCount: faqIds.length,
        headerMenuId,
        footerMenuId,
      };
    });
  }
}
