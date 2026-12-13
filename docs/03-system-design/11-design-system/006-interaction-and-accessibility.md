# Interaction and Accessibility

**Parent:** [Design System](./README.md)  
**Status:** Working foundation / ready for page-level validation

## 10. Interaction & accessibility foundations

### 10.1 Interactive states

Setiap kontrol interaktif harus memiliki state yang dirancang dan konsisten:

- Default
- Hover (untuk pointer-capable devices)
- Focus-visible
- Pressed/active
- Disabled
- Loading
- Error
- Success (jika relevan)

Jangan menghilangkan focus indicator. Focus-visible harus mudah ditemukan dan tidak hanya berupa perubahan warna yang sangat halus.

### 10.2 Accessibility target

Target kualitas: **WCAG 2.2 Level AA** untuk alur utama MVP.

- Teks normal: contrast ratio minimal 4.5:1.
- Teks besar: minimal 3:1.
- Informasi/status tidak boleh disampaikan dengan warna saja.
- Pastikan navigasi keyboard dan focus order masuk akal.
- Berikan label yang jelas untuk form controls.
- Error message harus menjelaskan apa yang salah dan bagaimana pengguna memperbaikinya.
- Untuk touch UI mobile, targetkan area interaksi sekitar 44×44px atau lebih bila ruang memungkinkan; WCAG 2.2 AA menetapkan kriteria minimum target size 24×24 CSS px dengan pengecualian tertentu.

### 10.3 Forms & transaction clarity

- Label tidak boleh hanya mengandalkan placeholder.
- Tandai field wajib dan opsional dengan jelas.
- Tampilkan format harga dan satuan sebelum konfirmasi.
- Ringkas biaya dan total sebelum pengguna menyelesaikan transaksi.
- Bedakan status menunggu, diproses, berhasil, gagal, dan dibatalkan dengan label eksplisit.

---
