# Mise en service de l’authentification sécurisée

1. Appliquer les migrations `20261224120000_secure_access_sessions.sql` et `20261225120000_recoverable_access_codes.sql` à la base Supabase avant de publier la nouvelle version.
2. Définir `ACCESS_CODE_PEPPER` comme une valeur aléatoire dédiée d’au moins 32 octets, `ACCESS_CODE_ENCRYPTION_KEY` comme une clé aléatoire de 32 octets encodée en 64 caractères hexadécimaux, puis `ADMIN_AUTH_USER_IDS` comme la liste des UUID Supabase Auth autorisés, séparés par des virgules. Conserver ces valeurs dans les secrets du serveur et garder une sauvegarde sûre de la clé de chiffrement.
3. Retirer l’ancien secret `ADMIN_CODE` des variables de déploiement. Il n’est plus accepté pour aucune connexion.
4. Ouvrir `/?admin=login` et se connecter avec le courriel et le mot de passe d’un compte configuré. Au premier accès, scanner le QR code avec une application TOTP et valider le code à six chiffres. Les connexions administrateur exigent ensuite ce second facteur.
5. Dans **Codes d’accès**, régénérer les codes actifs existants après la mise en service du stockage chiffré. Cette action révoque les anciens codes et les sessions correspondantes; remettre chaque nouveau code au titulaire. Les nouveaux secrets restent chiffrés dans la base et sont consultables dans l’espace admin; l’identifiant interne du compte et l’historique restent les mêmes.

Les tentatives de code, de mot de passe administrateur et de vérification TOTP sont limitées à cinq échecs par identifiant et adresse IP, et vingt échecs par adresse IP sur quinze minutes. Les essais admin sont enregistrés côté serveur avant chaque vérification; une réussite n’est comptée qu’après validation du jeton Supabase. Une session VIVIS expire après deux heures.

La mise en service nécessite les migrations Supabase et les trois variables serveur ci-dessus. Les codes créés avant le stockage chiffré ne peuvent pas être reconstruits : ils doivent être régénérés. Le dépôt ne crée pas les comptes administrateur externes.
