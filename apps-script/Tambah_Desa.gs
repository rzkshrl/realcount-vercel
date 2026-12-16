/**
 * Tambah_Desa.gs - tambahan untuk menu admin "Daftar desa" (tambah / hapus desa dan kecamatan).
 *
 * Pakai file ini HANYA bila Code.gs Anda sudah diubah di tempat lain, jadi tidak bisa diganti utuh.
 * (Bila Code.gs belum pernah diubah sendiri, cukup ganti seluruh Code.gs dengan versi terbaru.)
 *
 * Cara pasang:
 * 1. Apps Script > tombol + di samping "Files" > Script > beri nama Tambah_Desa > tempel seluruh isi file ini.
 * 2. Di Code.gs, fungsi admin_, cari baris "const f = { saveTps: saveTps_, ..." lalu tambahkan sebelum "}[fn];":
 *        , addDesa: addDesa_, deleteDesa: deleteDesa_
 * 3. Masih di admin_, cari baris:
 *        return Object.assign(list, { ok: true, info: r.info || '', me: me });
 *    ganti menjadi (agar sandi akun desa baru tampil di admin):
 *        return Object.assign(list, { ok: true, info: r.info || '', me: me }, r.created ? { created: r.created } : {});
 * 4. Simpan, lalu Deploy > Manage deployments > Edit (ikon pensil) > Version: New version > Deploy.
 *
 * Memakai fungsi yang sudah ada di Code.gs versi TPS: sheet_, rows_, dk_, ensureTps_, ensureAccounts_, log_, who_,
 * dropSessionsOf_, TPS_PER_DESA, STATUS.
 */

/** ---------- Kabupaten: tambah / hapus desa ---------- */
/** d.rows = [{k, d, calon:[{nama, nomor_urut, petahana}]}]
 *  Desa baru: dibuat 3 TPS + akun desa (sandi dikembalikan sekali). Calon ditambahkan hanya untuk desa yang belum punya calon. */
function addDesa_(d, me) {
  const rows = Array.isArray(d.rows) ? d.rows : [];
  if (!rows.length) return { error: 'Belum ada desa yang ditambahkan.' };
  if (rows.length > 300) return { error: 'Maksimal 300 desa sekali simpan.' };
  const clean = v => String(v == null ? '' : v).trim().replace(/\s+/g, ' ');
  const haveTps = {};
  rows_(sheet_('TPS')).forEach(r => haveTps[dk_(r.kecamatan, r.desa)] = 1);
  const cs = sheet_('CFG'), cv = cs.getDataRange().getValues(), head = cv[0], c = n => head.indexOf(n), nCalon = {};
  let max = 0;
  cv.slice(1).forEach(r => { const m = /^C(\d+)$/.exec(String(r[c('id')])); if (m) max = Math.max(max, +m[1]); if (r[c('kecamatan')]) { const k = dk_(r[c('kecamatan')], r[c('desa')]); nCalon[k] = (nCalon[k] || 0) + 1; } });
  const seen = {}, newDesa = [], calonRows = [], skipped = [];
  for (let i = 0; i < rows.length; i++) {
    const x = rows[i] || {}, kec = clean(x.k).toUpperCase().slice(0, 60), ds = clean(x.d).toUpperCase().slice(0, 60);
    if (!kec || !ds) return { error: 'Baris ' + (i + 1) + ': kecamatan dan desa wajib diisi.' };
    if (/[<>]/.test(kec + ds)) return { error: 'Baris ' + (i + 1) + ': nama berisi karakter tidak valid.' };
    const key = dk_(kec, ds);
    if (seen[key]) return { error: 'Desa ' + ds + ' (Kec. ' + kec + ') muncul dua kali.' };
    seen[key] = 1;
    const calon = (Array.isArray(x.calon) ? x.calon : []).filter(cn => clean(cn && cn.nama));
    if (calon.length > 5) return { error: 'Desa ' + ds + ': maksimal 5 calon.' };
    const nos = {};
    for (const cn of calon) {
      const nm = clean(cn.nama), no = clean(cn.nomor_urut);
      if (nm.length > 80 || /[<>]/.test(nm)) return { error: 'Desa ' + ds + ': nama calon terlalu panjang atau tidak valid.' };
      if (!/^\d{0,2}$/.test(no)) return { error: 'Desa ' + ds + ': nomor urut harus angka 1-2 digit.' };
      if (no && nos[no]) return { error: 'Desa ' + ds + ': nomor urut ' + no + ' dipakai dua kali.' };
      if (no) nos[no] = 1;
    }
    if (haveTps[key] && nCalon[key]) { skipped.push(ds); continue; }   // desa lama yang sudah punya calon: tidak diubah
    if (!haveTps[key]) newDesa.push([kec, ds]);
    calon.forEach((cn, j) => {
      const o = { id: 'C' + String(++max).padStart(3, '0'), kecamatan: kec, desa: ds, urut_daftar: j + 1, nama_calon: clean(cn.nama),
        petahana: cn.petahana ? 'ya' : '', aktif: 'ya', nomor_urut: clean(cn.nomor_urut) === '' ? '' : Number(clean(cn.nomor_urut)), foto_url: '', foto_rasio: '4x6' };
      calonRows.push(head.map(h => o[h] !== undefined ? o[h] : ''));
    });
  }
  if (!newDesa.length && !calonRows.length) return { error: 'Semua desa di daftar ini sudah ada dan sudah punya calon. Tidak ada yang ditambahkan.' };
  if (calonRows.length) cs.getRange(cs.getLastRow() + 1, 1, calonRows.length, head.length).setValues(calonRows);
  ensureTps_(newDesa);
  const made = ensureAccounts_(newDesa);
  log_([[new Date(), 'desa', newDesa.length === 1 ? newDesa[0][0] : '', newDesa.length === 1 ? newDesa[0][1] : '', '', '', '',
    newDesa.length + ' desa baru (' + newDesa.length * TPS_PER_DESA + ' TPS, ' + made.length + ' akun), ' + calonRows.length + ' calon', who_(me)]]);
  const info = [newDesa.length ? newDesa.length + ' desa baru dengan ' + newDesa.length * TPS_PER_DESA + ' TPS dan ' + made.length + ' akun desa' : '',
    calonRows.length ? calonRows.length + ' calon' : '', skipped.length ? skipped.length + ' desa dilewati karena sudah punya calon' : ''].filter(Boolean).join(', ');
  return { ok: true, info: 'Ditambahkan: ' + info + '.', created: made.map(m => ({ username: m.username, password: m.password, kecamatan: m.kecamatan, desa: m.desa })) };
}

/** Hapus desa yang salah tambah: hanya bila belum ada suara/status di TPS-nya. Ikut terhapus: TPS, calon, akun desa. */
function deleteDesa_(d, me) {
  const kec = String(d.kecamatan || ''), ds = String(d.desa || ''), key = dk_(kec, ds);
  const ts = sheet_('TPS'), tv = ts.getDataRange().getValues(), th = tv[0];
  const ids = {};
  tv.forEach((r, i) => { if (i && dk_(r[th.indexOf('kecamatan')], r[th.indexOf('desa')]) === key) ids[String(r[th.indexOf('tps_id')])] = 1; });
  if (!Object.keys(ids).length) return { error: 'Desa tidak ditemukan.' };
  const used = sheet_('VOTE').getDataRange().getValues().some((r, i) => i && ids[String(r[0])] && r[2] !== '') ||
    sheet_('TST').getDataRange().getValues().some((r, i) => i && ids[String(r[0])] && r[1] && r[1] !== STATUS[0]);
  if (used) return { error: 'Desa ini sudah punya data suara, jadi tidak bisa dihapus. Kosongkan suaranya dulu bila memang salah.' };
  const delRows = (sh, test) => { const v = sh.getDataRange().getValues(), h = v[0]; for (let i = v.length - 1; i >= 1; i--) if (test(v[i], h)) sh.deleteRow(i + 1); };
  const users = [];
  delRows(ts, (r, h) => dk_(r[h.indexOf('kecamatan')], r[h.indexOf('desa')]) === key);
  delRows(sheet_('CFG'), (r, h) => dk_(r[h.indexOf('kecamatan')], r[h.indexOf('desa')]) === key);
  delRows(sheet_('AKUN'), (r, h) => { const hit = r[h.indexOf('role')] === 'desa' && dk_(r[h.indexOf('kecamatan')], r[h.indexOf('desa')]) === key; if (hit) users.push(String(r[h.indexOf('username')])); return hit; });
  delRows(sheet_('VOTE'), r => ids[String(r[0])]);
  delRows(sheet_('TST'), r => ids[String(r[0])]);
  users.forEach(dropSessionsOf_);
  log_([[new Date(), 'desa', kec, ds, '', '', '', 'desa dihapus (TPS, calon, akun ' + (users.join(', ') || '-') + ')', who_(me)]]);
  return { ok: true, info: 'Desa ' + ds + ' dihapus.' };
}
