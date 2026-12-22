-- Hesap ilk kez (ya da yönetici şifresini sıfırladıktan sonra) kullanılırken şifre değiştirmek zorunlu.
ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;

-- Yönetici hesabı kurulumdan beri ilk şifresiyle kullanılıyor olabilir: bir sonraki girişte değiştirilsin.
UPDATE users SET must_change_password = 1 WHERE username = 'admin';
