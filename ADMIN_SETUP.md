# Configuration de l’administration

L’administration reste limitée au serveur local (`127.0.0.1` ou `::1`) et exige maintenant une authentification. Aucun identifiant par défaut n’est fourni.

## Configurer le compte administrateur

1. Générer un hash de mot de passe depuis PowerShell, en remplaçant le chemin si PHP est installé ailleurs :

   ```powershell
   & 'C:\xampp-school\php\php.exe' -r "echo password_hash('remplacer-par-un-mot-de-passe-long', PASSWORD_DEFAULT), PHP_EOL;"
   ```

2. Dans la configuration Apache locale, par exemple `C:\xampp-school\apache\conf\httpd.conf`, définir les variables suivantes avec le hash obtenu, puis redémarrer Apache :

   ```apache
   SetEnv QCM_ADMIN_USER "admin"
   SetEnv QCM_ADMIN_PASSWORD_HASH "$2y$..."
   ```

   Ne pas placer le mot de passe en clair ni le hash dans un fichier versionné du projet. Les changements de mot de passe se font en générant un nouveau hash et en redémarrant Apache.

3. Ouvrir `http://127.0.0.1/QCMs/admin.php` et se connecter. Les sessions utilisent un cookie `HttpOnly`, `SameSite=Strict`, une régénération d’identifiant après connexion, une expiration après deux heures d’inactivité et un jeton CSRF pour les écritures.

## Configurer MySQL (facultatif en local)

Les variables `QCM_DB_HOST`, `QCM_DB_NAME`, `QCM_DB_USER` et `QCM_DB_PASSWORD` remplacent les valeurs locales par défaut de `dbconnect.php`. Pour un déploiement, créer un utilisateur MySQL dédié avec les permissions minimales et fournir ses secrets uniquement dans la configuration Apache, jamais dans le dépôt. Les erreurs de connexion ne renvoient plus les détails PDO au navigateur.

L’accès local par adresse IP est conservé comme défense supplémentaire : cette interface n’est pas destinée à être exposée directement sur un réseau public.

## Vérifications

Depuis la racine du projet, lancer `& 'C:\xampp-school\php\php.exe' 'tests\admin_validation.php'` pour les tests d’authentification, de CSRF, de validation et de filtrage HTML. `tests\validate_existing_qcms.php` effectue une vérification en lecture seule des QCM de la base configurée.