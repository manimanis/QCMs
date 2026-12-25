<?php
require_once 'admin_auth.php';
startAdminSession();
header('Cache-Control: no-store');

if (!adminIsLocalRequest()) {
  http_response_code(403);
  echo 'Administration accessible uniquement depuis le serveur local.';
  exit();
}

$loginError = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  $action = isset($_POST['action']) && is_string($_POST['action']) ? $_POST['action'] : '';
  if (!adminVerifyCsrfToken(isset($_POST['csrf_token']) ? $_POST['csrf_token'] : null)) {
    http_response_code(400);
    $loginError = 'La session a expiré. Rechargez la page puis réessayez.';
  } elseif ($action === 'login') {
    if (!adminCredentialsConfigured()) {
      $loginError = 'Les identifiants administrateur ne sont pas configurés. Consultez ADMIN_SETUP.md.';
    } elseif (adminLogin(isset($_POST['username']) ? $_POST['username'] : null, isset($_POST['password']) ? $_POST['password'] : null)) {
      $returnHash = isset($_POST['return_hash']) && is_string($_POST['return_hash']) ? $_POST['return_hash'] : '';
      if (!preg_match("/^#(?:classe_(?:[A-Za-z0-9._!*'()~-]|%[0-9A-Fa-f]{2})*|action(?:\/(?:[A-Za-z0-9._!*'()~-]|%[0-9A-Fa-f]{2})*)*)$/D", $returnHash)) {
        $returnHash = '';
      }
      $returnOp = isset($_POST['return_op']) && is_string($_POST['return_op']) ? $_POST['return_op'] : '';
      $allowedOps = ['reponses', 'eleves', 'gestion_qcms', 'reponse_eleve'];
      if (!in_array($returnOp, $allowedOps, true)) {
        $returnOp = 'gestion_qcms';
      }
      $returnUrl = 'admin.php?op=' . rawurlencode($returnOp);
      if ($returnOp === 'reponse_eleve' && isset($_POST['return_ans_id']) && is_string($_POST['return_ans_id']) && ctype_digit($_POST['return_ans_id'])) {
        $returnUrl .= '&ans_id=' . rawurlencode($_POST['return_ans_id']);
      }
      header('Location: ' . $returnUrl . $returnHash, true, 303);
      exit();
    } else {
      $loginError = 'Identifiant ou mot de passe incorrect.';
    }
  } elseif ($action === 'logout' && adminIsAuthenticated()) {
    adminLogout();
    header('Location: admin.php#action/admin/logout', true, 303);
    exit();
  }
}

if (!adminIsAuthenticated()) {
  $csrfToken = adminCsrfToken();
  ?>
  <!DOCTYPE html>
  <html lang="fr">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Connexion à l’administration</title>
    <link rel="stylesheet" href="resources/css/bootstrap.min.css">
    <link rel="stylesheet" href="resources/css/style.css">
    <script src="resources/apps/action-fragments.js"></script>
  </head>
  <body>
    <main class="container admin-login my-5">
      <h1>Administration des QCM</h1>
      <?php if ($loginError !== ''): ?>
        <div class="alert alert-danger" role="alert"><?= htmlspecialchars($loginError, ENT_QUOTES, 'UTF-8') ?></div>
      <?php endif; ?>
      <?php if (!adminCredentialsConfigured()): ?>
        <div class="alert alert-warning" role="status">Configurez l’utilisateur et le mot de passe administrateur côté serveur avant la première connexion. Consultez <a href="ADMIN_SETUP.md">ADMIN_SETUP.md</a>.</div>
      <?php endif; ?>
      <form method="post" action="admin.php" class="card card-body" autocomplete="on" onsubmit="window.markActionFragment('admin', 'login');">
        <input type="hidden" name="action" value="login">
        <input type="hidden" name="csrf_token" value="<?= htmlspecialchars($csrfToken, ENT_QUOTES, 'UTF-8') ?>">
        <input type="hidden" name="return_hash" id="return_hash" value="">
        <input type="hidden" name="return_op" id="return_op" value="">
        <input type="hidden" name="return_ans_id" id="return_ans_id" value="">
        <div class="my-2">
          <label for="username">Identifiant</label>
          <input type="text" id="username" name="username" class="form-control" autocomplete="username" required>
        </div>
        <div class="my-2">
          <label for="password">Mot de passe</label>
          <input type="password" id="password" name="password" class="form-control" autocomplete="current-password" required>
        </div>
        <button type="submit" class="btn btn-primary" <?= adminCredentialsConfigured() ? '' : 'disabled' ?>>Se connecter</button>
      </form>
    </main>
    <script>
      const returnHash = window.location.hash;
      if (/^#(?:classe_(?:[A-Za-z0-9._!*'()~-]|%[0-9a-f]{2})*|action(?:\/(?:[A-Za-z0-9._!*'()~-]|%[0-9a-f]{2})*)*)$/i.test(returnHash)) {
        document.getElementById('return_hash').value = returnHash;
      }
      const returnParams = new URLSearchParams(window.location.search);
      const returnOp = returnParams.get('op');
      if (['reponses', 'eleves', 'gestion_qcms', 'reponse_eleve'].includes(returnOp)) {
        document.getElementById('return_op').value = returnOp;
      }
      const returnAnswerId = returnParams.get('ans_id');
      if (returnAnswerId && /^\d+$/.test(returnAnswerId)) {
        document.getElementById('return_ans_id').value = returnAnswerId;
      }
    </script>
  </body>
  </html>
  <?php
  exit();
}

require_once 'dbconnect.php';
$csrfToken = adminCsrfToken();
?>
<!DOCTYPE html>
<html lang="fr">

<head>
  <meta charset="UTF-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Administration</title>
  <link rel="stylesheet" href="resources/css/bootstrap.min.css">
  <link rel="stylesheet" href="resources/css/default.css">
  <link rel="stylesheet" href="resources/css/style.css">
  <link rel="stylesheet" href="resources/fa/css/all.min.css">
  <script src="resources/apps/action-fragments.js"></script>
  <script>window.QCM_CSRF_TOKEN = <?= json_encode($csrfToken) ?>;</script>
</head>

<body>
  <nav class="navbar navbar-expand-sm navbar-dark bg-dark d-print-none">
    <button class="navbar-toggler" type="button" data-toggle="collapse" data-target="#aside_navbar" aria-controls="navbarNavDropdown" aria-expanded="false" aria-label="Toggle navigation">
      <span class="navbar-toggler-icon"></span> Menu
    </button>
    <div class="collapse navbar-collapse" id="aside_navbar">
      <ul class="navbar-nav me-auto mb-2 mb-lg-0">
        <li class="nav-item">
          <a class="nav-link" href="?op=reponses#action/admin/reponses"><i class="fa-solid fa-comment-dots"></i> Réponses</a>
        </li>
        <li class="nav-item">
          <a class="nav-link" href="?op=eleves#action/admin/eleves"><i class="fa-solid fa-graduation-cap"></i> Elèves</a>
        </li>
        <li class="nav-item">
          <a class="nav-link" href="?op=gestion_qcms#action/admin/qcms"><i class="fa-solid fa-list-check"></i> QCMs</a>
        </li>
      </ul>
      <form method="post" action="admin.php" class="d-flex" autocomplete="off" onsubmit="window.markActionFragment('admin', 'logout');">
        <input type="hidden" name="action" value="logout">
        <input type="hidden" name="csrf_token" value="<?= htmlspecialchars($csrfToken, ENT_QUOTES, 'UTF-8') ?>">
        <button type="submit" class="btn btn-outline-light btn-sm">Déconnexion</button>
      </form>
    </div>
  </nav>
  <main class="container my-4">
    <?php
    include_once 'db/eleves.php';
    include_once 'db/qcms.php';
    include_once 'db/answers.php';

    $op = isset($_GET['op']) ? $_GET['op'] : "";

    if ($op == "reponses") {
      require_once './qcms/reponses.php';
    } else if ($op == "eleves") {
      require_once './eleves/eleves.php';
    } else if ($op == "gestion_qcms") {
      require_once './qcms/gestion.php';
    } else if ($op == "reponse_eleve") {
      require_once './qcms/reponse_eleve.php';
    }
    ?>
  </main>
  <footer class="d-print-none bg-dark text-white p-2 d-print-none">
    <div class="text-center">Page créée avec ♥ par Mohamed Anis MANI</div>
    <div class="text-center small">Année scolaire : 2021/2022</div>
  </footer>
</body>

</html>