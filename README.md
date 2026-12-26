# QCMs

Application web en français pour créer et administrer des questionnaires à choix multiples, puis les faire passer aux élèves et consulter leurs réponses.

## Fonctionnalités

- **Espace élève** : ouvrir un QCM avec son numéro, renseigner l’identité d’un ou deux élèves, répondre à des questions à choix unique ou multiples et suivre sa progression. Les questions peuvent être affichées une par une ou toutes ensemble.
- **Administration** : gérer les classes et les élèves, créer/modifier/dupliquer/supprimer des QCM, et importer ou exporter des questionnaires.
- **Suivi des résultats** : consulter les réponses, les notes et les statistiques par QCM et période, ainsi que le détail d’une réponse.

## Technologies et prérequis

- Serveur web Apache avec PHP et l’extension PDO MySQL.
- Base de données MySQL ou MariaDB.
- Navigateur avec JavaScript activé.
- Pour exécuter les tests JavaScript : Node.js.

Les bibliothèques côté navigateur sont fournies dans `resources/`.

## Installation locale (exemple XAMPP sous Windows)

1. Placez le projet dans le répertoire web d’Apache, par exemple `C:\xampp-school\htdocs\QCMs`, puis démarrez Apache et MySQL/MariaDB.
2. Configurez la base de données. Sans variables d’environnement, `dbconnect.php` utilise `127.0.0.1`, la base `qcm_answers`, l’utilisateur `root` et un mot de passe vide. Vous pouvez définir `QCM_DB_HOST`, `QCM_DB_NAME`, `QCM_DB_USER` et `QCM_DB_PASSWORD` dans la configuration du serveur pour remplacer ces valeurs.
3. Pour initialiser rapidement une base avec les données fournies, importez `qcm_answers.sql` dans une instance adaptée. **Attention : ce dump exécute `DROP DATABASE IF EXISTS qcm_answers` et contient des enregistrements (élèves, réponses et adresses IP).** Ne l’importez pas sur une base à conserver ; sauvegardez-la et vérifiez le contenu du dump avant toute utilisation.
4. Configurez le compte administrateur avant d’ouvrir l’interface d’administration. Aucun identifiant par défaut n’est fourni. Suivez les instructions de [`ADMIN_SETUP.md`](ADMIN_SETUP.md) ; ne stockez ni mot de passe ni hash dans le dépôt.

Une fois le serveur démarré, les pages locales sont accessibles à ces adresses (si le projet se trouve sous `htdocs/QCMs`) :

- Élèves : <http://127.0.0.1/QCMs/index.html>
- Administration : <http://127.0.0.1/QCMs/admin.php>

L’administration est limitée aux requêtes locales ; elle n’est pas conçue pour être exposée directement sur un réseau public. Consultez `ADMIN_SETUP.md` avant de la configurer.

## Organisation du dépôt

| Chemin | Contenu |
| --- | --- |
| `index.html` | Interface de passage des QCM |
| `admin.php`, `adminindex.php` | Interface d’administration et point d’accès aux opérations administratives |
| `db/` | Accès aux données et validation des QCM |
| `qcms/`, `eleves/` | Écrans d’administration des questionnaires, résultats et élèves |
| `resources/` | Scripts JavaScript, styles et bibliothèques front-end |
| `qcm_answers.sql` | Dump SQL de la base, contenant également des données ; voir l’avertissement ci-dessus |
| `samples/`, `exports/` | Exemples et exports de questionnaires au format JSON |
| `tests/` | Tests PHP et JavaScript |
| `ADMIN_SETUP.md` | Configuration détaillée de l’administration et de la connexion MySQL |

Les données sont principalement stockées dans les tables `qcms`, `eleves_classes` et `answers`.

## Tests

Depuis la racine du dépôt, lancez le test PHP de validation de l’administration :

```powershell
php .\tests\admin_validation.php
```

Les tests JavaScript peuvent être lancés individuellement avec Node.js :

```powershell
node .\tests\action_fragments.js
node .\tests\qcm_student_flow.js
node .\tests\qcms_bookmarks.js
```

`tests/validate_existing_qcms.php` vérifie les QCM de la base configurée en lecture seule et nécessite une connexion MySQL fonctionnelle.

## Licence

Ce projet est distribué sous licence MIT. Consultez le fichier [LICENSE](LICENSE) pour en connaître les conditions.