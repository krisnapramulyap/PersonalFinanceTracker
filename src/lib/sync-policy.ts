/** Kebijakan percobaan ulang antrean offline (murni, mudah diuji). */
export const MAX_AUTO_ATTEMPTS = 3;

/** Item yang ditolak server berulang kali tidak dicoba otomatis lagi tiap menit; pengguna dapat mencoba manual. */
export const shouldAttempt = (item: { attempts: number }, manual: boolean) => manual || item.attempts < MAX_AUTO_ATTEMPTS;

/** Beri tahu pengguna hanya saat ada kegagalan baru (percobaan pertama), atau saat manual; bukan tiap putaran otomatis. */
export const shouldNotifyFailure = (failedBefore: number[], manual: boolean) => manual || failedBefore.some((a) => a === 0);
