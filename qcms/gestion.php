<div id="liste-qcm">

  <a id="downloadAnchorElem" style="display:none"></a>
  <div class="alert alert-danger" role="alert" v-if="errorMessage">{{errorMessage}}</div>
  <div class="alert alert-success" role="status" v-if="successMessage">{{successMessage}}</div>
  <div class="alert alert-info" role="status" v-if="busy">Traitement en cours…</div>

  <div class="my-2" v-if="mode == 'liste'">
    <label for="classe">Classe</label>
    <select name="classe" id="classe" class="form-control" v-model="selectedClasse" v-on:change="onSelectedClasseChanged()">
      <option value="" disabled>Choisir une classe</option>
      <option v-for="classe in classes">{{classe}}</option>
    </select>
    <div v-if="!classesLoaded" class="form-text" role="status">Chargement des classes…</div>
    <div v-else-if="classes.length == 0" class="alert alert-warning mt-2" role="status">Aucune classe disponible.</div>
    <div v-else-if="selectedClasse == '' && !errorMessage" class="form-text">Sélectionnez une classe pour afficher ses QCM.</div>
    <a v-if="selectedClasse != ''" class="btn btn-link btn-sm px-0" v-bind:href="classBookmark(selectedClasse)">Lien direct vers cette classe</a>
  </div>

  <div class="my-2" v-if="selectedClasse != '' && mode == 'liste'">
    <h2>Liste des QCMs</h2>
    <div class="my-2">
      <label for="qcm-search">Rechercher par titre ou identifiant</label>
      <input id="qcm-search" type="search" class="form-control" v-model.trim="searchTerm" v-on:input="markQcmAction('search', searchTerm)" placeholder="Titre ou numéro du QCM">
    </div>
    <div class="my-2">
      <label for="qcm-sort">Trier la liste</label>
      <select id="qcm-sort" class="form-control" v-model="sortBy" v-on:change="markQcmAction('sort', sortBy)">
        <option value="id-asc">Identifiant croissant</option>
        <option value="id-desc">Identifiant décroissant</option>
        <option value="title-asc">Titre A à Z</option>
        <option value="title-desc">Titre Z à A</option>
      </select>
    </div>
    <table class="table table-sm table-bordered table-striped border-dark align-middle">
      <thead>
        <tr>
          <th scope="col" width="60">ID</th>
          <th scope="col">Titre</th>
          <th scope="col" width="60">NBQ</th>
          <th scope="col" width="170">Actions</th>
        </tr>
      </thead>
      <tbody>
      <tr v-for="qcm in filteredQcms" v-bind:key="qcm.id">
        <td>{{qcm.id}}</td>
        <td>{{qcm.titre}}</td>
        <td>{{qcm.nbr_questions}}</td>
        <td class="qcm-list-actions">
          <button type="button" class="btn btn-outline-secondary btn-sm" title="Prévisualiser" aria-label="Prévisualiser" v-bind:disabled="busy" v-on:click="onPreviewClicked(qcm)"><i class="fa-solid fa-eye"></i></button>
          <button type="button" class="btn btn-outline-primary btn-sm" title="Éditer" aria-label="Éditer" v-bind:disabled="busy" v-on:click="onEditClicked(qcm)"><i class="fa-solid fa-pen-to-square"></i></button>
          <button type="button" class="btn btn-outline-secondary btn-sm" title="Dupliquer" aria-label="Dupliquer" v-bind:disabled="busy" v-on:click="onDuplicateClicked(qcm)"><i class="fa-solid fa-copy"></i></button>
          <button type="button" class="btn btn-outline-danger btn-sm" title="Supprimer" aria-label="Supprimer" v-bind:disabled="busy" v-on:click="onDeleteClicked(qcm)"><i class="fa-solid fa-trash-can"></i></button>
          <button type="button" class="btn btn-outline-secondary btn-sm" title="Exporter" aria-label="Exporter" v-bind:disabled="busy" v-on:click="onRawFormatClicked(qcm)"><i class="fa-solid fa-file-export"></i></button>
        </td>
      </tr>
      <tr v-if="qcms.length == 0">
        <td colspan="4">Aucun QCM pour cette classe</td>
      </tr>
      <tr v-if="qcms.length > 0 && filteredQcms.length == 0">
        <td colspan="4">Aucun QCM ne correspond à la recherche.</td>
      </tr>
      </tbody>
    </table>
    <div class="my-2">
      <button class="btn btn-primary" v-bind:disabled="busy" v-on:click="onAjouterClicked()"><i class="fa-solid fa-circle-plus"></i> Ajouter</button>
      <button class="btn btn-primary" v-bind:disabled="busy" v-on:click="onImporterClicked()"><i class="fa-solid fa-file-import"></i> Importer</button>
      <button class="btn btn-primary" v-bind:disabled="busy" v-on:click="onExporterToutClicked()"><i class="fa-solid fa-file-export"></i> Exporter Tout</button>
    </div>
  </div>

  <div class="my-2" v-if="mode == 'newQcm' || mode == 'editQcm'">
    <h2 v-if="mode == 'newQcm'">Nouveau QCM</h2>
    <h2 v-if="mode == 'editQcm'">Edition d'un QCM</h2>
    <div class="my-2">
      <label for="classe">Classe</label>
      <input type="text" id="classe" class="form-control" v-model="selectedQcm.classe" v-on:input="markQcmAction('edit-field', 'classe')">
    </div>
    <div class="my-2">
      <label for="titre">Titre</label>
      <input type="text" id="titre" class="form-control" v-model="selectedQcm.titre" v-on:input="markQcmAction('edit-field', 'titre')">
    </div>
    <div class="my-2">
      <label>Description</label>
      <qcm-rich-editor v-model="selectedQcm.description" label="Description du QCM" min-height="6rem"></qcm-rich-editor>
    </div>
    <div class="my-2 card" v-for="question, idx in selectedQcm.questions">
      <div class="card-body">
        <div class="row">
          <div class="col-10">
            <h4>Question {{idx+1}} / {{selectedQcm.questions.length}}</h4>
          </div>
          <div class="text-end col-2">
            <a href="#" title="Dupliquer la question" v-on:click.prevent="onDuplicateQuestion(idx)"><i class="fa-solid fa-copy"></i></a>
            <a href="#" title="Insérer une question avant" v-on:click.prevent="onInsertQuestion(idx)"><i class="fa-solid fa-square-plus"></i></a>
            <a href="#" title="Supprimer" v-on:click.prevent="onRemoveQuestion(idx)"><i class="fa-solid fa-trash-can"></i></a>
          </div>
        </div>
        <div class="my-2">
          <label>Énoncé</label>
          <qcm-rich-editor v-model="question.enonce" v-bind:label="'Énoncé de la question '+(idx+1)" min-height="8rem"></qcm-rich-editor>
        </div>
        <div class="my-2">
          <label><input type="checkbox" v-model="question.is_single" v-on:change="markQcmAction('answer-mode', idx + 1)"> {{question.is_single ? "Une seule réponse" : "Plusieurs réponses"}}</label>
        </div>

        <h5 class="card-title">Propositions</h5>
        <div class="my-2 card">
          <div class="card-body">
            <div v-for="proposition, idx2 in question.propositions">
              <div class="row">
                <div class="col-9">
                  <a href="#" title="Dupliquer la proposition" v-if="question.propositions.length < 10" v-on:click.prevent="onDuplicateProposition(idx, idx2)"><i class="fa-solid fa-copy"></i></a>
                  <label>Proposition {{String.fromCharCode(65+idx2)}}</label> -
                  <label v-if="question.is_single"><input type="radio" v-bind:name="'prop'+idx" v-bind:value="String.fromCharCode(65+idx2)" v-model="question.single_answer" v-on:change="markQcmAction('set-correct-answer', idx + 1, String.fromCharCode(65 + idx2))"> {{question.single_answer == String.fromCharCode(65+idx2) ? 'Correcte' : 'Incorrecte'}}</label>
                  <label v-if="!question.is_single"><input type="checkbox" v-bind:name="'prop'+idx+'_'+idx2" v-bind:value="String.fromCharCode(65+idx2)" v-model="question.answers" v-on:change="markQcmAction('toggle-correct-answer', idx + 1, String.fromCharCode(65 + idx2))"> {{question.answers.includes(String.fromCharCode(65+idx2)) ? 'Correcte' : 'Incorrecte'}}</label>
                </div>
                <div class="col-3 text-end" v-if="question.propositions.length > 1">
                  <a href="#" title="Supprimer la proposition" v-on:click.prevent="onRemoveProposition(idx, idx2)"><i class="fa-solid fa-trash-can"></i></a>
                </div>
              </div>
              <qcm-rich-editor v-model="question.propositions[idx2]" v-bind:label="'Proposition '+String.fromCharCode(65+idx2)+' de la question '+(idx+1)" min-height="3.5rem"></qcm-rich-editor>
            </div>
            <div v-if="question.propositions.length < 10" class="my-2">
              <a href="#" v-on:click.prevent="onInsertProposition(idx)"><i class="fa-solid fa-square-plus"></i> Ajouter une proposition</a>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="my-2">
      <button class="btn btn-secondary w-100" v-on:click="onIncrementQuestions()"><i class="fa-solid fa-circle-question"></i> Nouvelle Question</button>
    </div>
    <div class="mt-4 mb-2" v-if="mode == 'newQcm'">
      <button class="btn btn-success" v-bind:disabled="busy" v-on:click="onApplyAjouter()"><i class="fa-solid fa-circle-plus"></i> Ajouter</button>
      <button class="btn btn-secondary" v-bind:disabled="busy" v-on:click="onCancelAjouter()"><i class="fa-solid fa-person-running"></i> Annuler</button>
    </div>
    <div class="mt-4 mb-2" v-if="mode == 'editQcm'">
      <button class="btn btn-success" v-bind:disabled="busy" v-on:click="onApplyEditer()"><i class="fa-solid fa-pen-to-square"></i> Enregistrer</button>
      <button class="btn btn-secondary" v-bind:disabled="busy" v-on:click="onCancelEditer()"><i class="fa-solid fa-person-running"></i> Annuler</button>
    </div>
  </div>

  <div class="my-2" v-if="mode == 'deleteQcm'">
    <h2>Suppression d'un QCM</h2>
    <div class="my-2">
      <label>Classe</label>
      <p>{{selectedQcm.classe}}</p>
    </div>
    <div class="my-2">
      <label>Titre</label>
      <p>{{selectedQcm.titre}}</p>
    </div>
    <div class="my-2">
      <label>Description</label>
      <p>{{selectedQcm.description}}</p>
    </div>
    <div class="my-2 card" v-for="question, idx in selectedQcm.questions">
      <div class="card-body">
        <h4>Question {{idx+1}} / {{selectedQcm.questions.length}}</h4>
        <div class="my-2">
          <label>Enoncé</label>
          <p>{{question.enonce}}</p>
        </div>
        <div class="my-2">
          <label><input type="checkbox" v-model="question.is_single" disabled> {{question.is_single ? "Une seule réponse" : "Plusieurs réponses"}}</label>
        </div>

        <h5 class="card-title">Propositions</h5>
        <div class="my-2 card">
          <div class="card-body">
            <div v-for="proposition, idx2 in question.propositions">
              <div class="my-2">
                <label>Proposition {{String.fromCharCode(65+idx2)}}</label> -
                <label v-if="question.is_single"><input type="radio" v-bind:name="'prop'+idx" v-bind:value="String.fromCharCode(65+idx2)" v-model="question.single_answer" disabled> {{question.single_answer == String.fromCharCode(65+idx2) ? 'Correcte' : 'Incorrecte'}}</label>
                <label v-if="!question.is_single"><input type="checkbox" v-bind:name="'prop'+idx+'_'+idx2" v-bind:value="String.fromCharCode(65+idx2)" v-model="question.answers" disabled> {{question.answers.includes(String.fromCharCode(65+idx2)) ? 'Correcte' : 'Incorrecte'}}</label>
              </div>
              <p>{{question.propositions[idx2]}}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="mt-4 mb-2">
      <p>Les réponses d’élèves ne seront jamais supprimées : un QCM ayant des réponses associées ne peut pas être supprimé.</p>
      <button class="btn btn-danger" v-bind:disabled="busy" v-on:click="onApplySupprimer()"><i class="fa-solid fa-trash-can"></i> Supprimer</button>
      <button class="btn btn-secondary" v-bind:disabled="busy" v-on:click="onCancelSupprimer()"><i class="fa-solid fa-person-running"></i> Annuler</button>
    </div>
  </div>

  <div class="my-2" v-if="mode == 'rawFormat'">
    <div class="my-2">
      <label><b>Classe</b></label>
      <p>{{selectedQcm.classe}}</p>
    </div>
    <div class="my-2">
      <label><b>Titre</b></label>
      <p>{{selectedQcm.titre}}</p>
    </div>
    <div class="my-2">
      <label><b>Description</b></label>
      <p>{{selectedQcm.description}}</p>
    </div>
    <div class="my-2">
      <label for="questions"><b>Questions</b></label>
      <textarea id="questions" cols="30" rows="4" class="form-control" v-model="selectedQcm.questions" v-on:input="markQcmAction('edit-export-json', 'questions')"></textarea>
    </div>
    <div class="my-2">
      <label for="reponses"><b>Réponses</b></label>
      <input type="text" class="form-control" v-model="selectedQcm.reponses" v-on:input="markQcmAction('edit-export-json', 'answers')">
    </div>
    <div class="mt-4 mb-2">
      <button class="btn btn-primary" v-on:click="onExportRawFormat()"><i class="fa-solid fa-file-export"></i> Exporter</button>
      <button class="btn btn-secondary" v-on:click="onCancelRawFormat()"><i class="fa-solid fa-person-running"></i> Annuler</button>
    </div>
  </div>

  <div class="my-2" v-if="mode == 'import'">
    <h2>Importer un QCM</h2>
    <div class="my-2">
      <label for="questions"><b>Copier/Coller le texte à importer</b></label>
      <textarea id="questions" cols="30" rows="4" class="form-control" v-model="importCan" v-on:input="markQcmAction('edit-import-content')"></textarea>
    </div>
    <div class="mt-4 mb-2">
      <button class="btn btn-primary" v-bind:disabled="busy" v-on:click="onContinueImport()"><i class="fa-solid fa-file-import"></i> Importer</button>
      <button class="btn btn-secondary" v-on:click="onCancelImport()"><i class="fa-solid fa-person-running"></i> Annuler</button>
    </div>
  </div>

  <div class="my-2" v-if="mode == 'preview'">
    <h2>Prévisulisation d'un QCM</h2>
    <div class="my-2">
      <h3>{{selectedQcm.classe}} - {{selectedQcm.titre}}</h3>
    </div>
    <div class="my-2">
      <label for="description"><strong>Description</strong></label>
      <p v-html="selectedQcm.description"></p>
    </div>
    <div class="my-2 card" style="page-break-inside: avoid;" v-for="question, idx in selectedQcm.questions">
      <div class="card-body">
        <div>
          <h4>Question {{idx+1}} / {{selectedQcm.questions.length}}</h4>
        </div>
        <div class="my-2">
          <div v-html="question.enonce"></div>
        </div>
        <div class="my-2 card">
          <div class="card-body">
            <div v-for="proposition, idx2 in question.propositions">
              <div class="row">
                <div class="col-9">
                  <label v-if="question.is_single">
                    <input type="radio" v-bind:name="'prop'+idx" v-bind:value="String.fromCharCode(65+idx2)" v-model="question.single_answer" disabled>
                    <span v-bind:id="'prop-'+idx+'-'+idx2" v-html="String.fromCharCode(65+idx2) + ' - ' + question.propositions[idx2]"></span>
                  </label>
                  <label v-if="!question.is_single">
                    <input type="checkbox" v-bind:name="'prop'+idx+'_'+idx2" v-bind:value="String.fromCharCode(65+idx2)" v-model="question.answers" disabled>
                    <span v-bind:id="'prop-'+idx+'-'+idx2" v-html="String.fromCharCode(65+idx2) + ' - ' + question.propositions[idx2]"></span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="mt-4 mb-2 d-print-none">
      <button class="btn btn-secondary" v-on:click="onCancelAjouter()"><i class="fa-solid fa-person-running"></i> Annuler</button>
    </div>
  </div>
</div>
<script src="resources/js/bootstrap.bundle.min.js"></script>
<script src="resources/js/highlight.pack.js"></script>
<script src="resources/js/hljs.algorithm.js"></script>
<script src="resources/js/vue.min.js"></script>
<script src="resources/apps/qcms.js"></script>
<script>
  document.addEventListener("DOMContentLoaded", () => {
    hljs.initHighlighting();
  });
</script>