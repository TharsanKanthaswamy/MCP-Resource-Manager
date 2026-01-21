-- Update all users with correct password hashes for: changeme123
UPDATE users SET password_hash = '$2b$10$m/U.T4Q15cPRxLTOFcvHgOiOvj0ZG5AmfJBsgNI77fOEQSGEcW0kK' WHERE user_id = 'user:tharsan';
UPDATE users SET password_hash = '$2b$10$Z0UiP1B3Oe863SPcCa9C2OGtJ6raMbCzBf8NIU5AwOASwGjaUa8yi' WHERE user_id = 'user:admin';
UPDATE users SET password_hash = '$2b$10$KMhY.GaR.kI/ZdhsXoY91eHHC9eLzdx.e70P1H.Wy2GUEykg5H.Y2' WHERE user_id = 'user:sarah';
UPDATE users SET password_hash = '$2b$10$B8GBZQzciJgk51c9pl.sH.n6OtauKukaW8xEqJT.Qiw4cxxCCy/si' WHERE user_id = 'user:john';
