# Design system Smart Finance Tracker

Sumber kebenaran token: `tailwind.config.ts`. Komponen memakai kelas Tailwind (`brand-*`, `slate-*`, `red-*`, `income`, `expense`, `transfer`, `warning`); jangan menulis warna heksa langsung di komponen.

## Warna
| Peran | Terang | Gelap |
|---|---|---|
| Latar (`slate-50` / `slate-950`) | #F7F7F4 | #0B0B0C (abu netral) |
| Permukaan | #FFFFFF | `slate-900` #1C1C1E |
| Teks utama (`slate-900`) | #1B1E1A | `slate-100` #F4F4F5 |
| Aksen (`brand-600`) | #47745D | `brand-400` #6C9479 |
| Aksen lembut (`brand-100`) | #D9E4DA | `brand-900` |
| Pemasukan / untung (`income`) | #2F6B4F | #86B79D |
| Pengeluaran / rugi (`expense`, `red-600`) | #A5483A | #E0917F |
| Transfer / info (`transfer`) | #3B6584 | #8DB4D3 |
| Peringatan (`warning`) | #9A6A16 | #D9AE5C |

Aturan: status tidak boleh hanya berbeda warna; sertakan tanda +/−, ikon, atau label. Kontras teks minimal WCAG AA (4,5:1).

## Tipografi
Geist (`next/font`). Angka uang memakai `tabular` (tabular-nums). Skala: nominal utama 32/600, judul halaman 24/600, judul bagian 16/600, isi 15/400, label 12/500.

## Ikon
Lucide (`lucide-react`), garis 1,75. Pemetaan ke SF Symbols untuk iOS ada di proposal Phase 1.

## Logo dan ikon aplikasi
Konsep A+C (S bersudut dengan titik saldo). Berkas: `src/app/icon.svg`, `public/brand/logo-icon.svg`, `public/brand/logo-mono.svg`, `public/icons/*` (PNG dibuat dari tanda yang sama: ikon membulat, maskable dengan tanda 80% di zona aman, apple-touch tanpa sudut membulat).
