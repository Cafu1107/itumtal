-- KVKK: kişisel verileri silinen başvuruları işaretlemek için.
-- Silinince öğretmenin adı, görevi, telefonu, e-postası, IP adresi, notu ve mesajlar boşaltılır;
-- okul adı, ilçe, öğrenci sayısı ve tarih (kişisel veri değil, yıllık rapor için) kalır.

ALTER TABLE applications ADD COLUMN erased_at TEXT;
