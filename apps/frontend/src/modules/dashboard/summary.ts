export type DashboardSummaryCopy = {
  packageLabel: string;
  packageDetail: string;
  destinationLabel: string;
  destinationDetail: string;
  teamDetail: string;
  contentDetail: string;
};

export function getDashboardSummaryCopy(apiMode: boolean): DashboardSummaryCopy {
  if (apiMode) {
    return {
      packageLabel: 'Trip terbit',
      packageDetail: 'Trip yang tampil pada katalog publik',
      destinationLabel: 'Destinasi terbit',
      destinationDetail: 'Destinasi yang tampil di website publik',
      teamDetail: 'Profil aktif yang sudah dipublikasikan',
      contentDetail: 'Konten dibaca dari halaman HOME',
    };
  }

  return {
    packageLabel: 'Paket perjalanan',
    packageDetail: 'Semua data berlabel SAMPLE',
    destinationLabel: 'Destinasi',
    destinationDetail: 'Fixture katalog publik',
    teamDetail: 'Anggota fiktif · DEMO',
    contentDetail: 'Konten editorial · SAMPLE',
  };
}
