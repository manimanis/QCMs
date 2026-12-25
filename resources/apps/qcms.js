function sanitizeQcmHtmlClient(html) {
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const allowedTags = new Set(['a', 'b', 'blockquote', 'br', 'code', 'del', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'li', 'ol', 'p', 'pre', 's', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul']);
  const blockedTags = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript']);

  function safeLink(href) {
    if (!href || /[\u0000-\u0020\u007f]/.test(href)) {
      return false;
    }
    if (/^(https?:\/\/|mailto:)/i.test(href)) {
      try {
        return ['http:', 'https:', 'mailto:'].includes(new URL(href, window.location.href).protocol);
      } catch (error) {
        return false;
      }
    }
    return href.startsWith('#') || href.startsWith('?') || (href.startsWith('/') && !href.startsWith('//'));
  }

  function cleanChildren(parent) {
    Array.from(parent.childNodes).forEach(node => {
      if (node.nodeType === Node.COMMENT_NODE) {
        node.remove();
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        return;
      }
      const tag = node.tagName.toLowerCase();
      if (blockedTags.has(tag)) {
        node.remove();
        return;
      }
      cleanChildren(node);
      if (!allowedTags.has(tag)) {
        while (node.firstChild) {
          node.parentNode.insertBefore(node.firstChild, node);
        }
        node.remove();
        return;
      }
      Array.from(node.attributes).forEach(attribute => {
        const name = attribute.name.toLowerCase();
        const keepHref = tag === 'a' && name === 'href' && safeLink(attribute.value);
        const keepTitle = tag === 'a' && name === 'title';
        const keepClass = ['code', 'pre', 'span'].includes(tag) && name === 'class' && /^[a-zA-Z0-9 _-]{1,80}$/.test(attribute.value);
        const keepTarget = tag === 'a' && name === 'target' && attribute.value === '_blank';
        if (!keepHref && !keepTitle && !keepClass && !keepTarget) {
          node.removeAttribute(attribute.name);
        }
      });
      if (tag === 'a' && node.getAttribute('target') === '_blank') {
        node.setAttribute('rel', 'noopener noreferrer');
      }
    });
  }

  cleanChildren(parsed.body);
  return parsed.body.innerHTML;
}

Vue.component('qcm-rich-editor', {
  props: {
    value: { type: String, default: '' },
    label: { type: String, default: 'Contenu' },
    minHeight: { type: String, default: '6rem' }
  },
  data: function () {
    return { sourceMode: false };
  },
  template: `
    <div class="qcm-rich-editor">
      <div class="qcm-rich-editor-toolbar d-flex flex-wrap gap-1" role="toolbar" :aria-label="'Mise en forme de '+label">
        <button type="button" class="btn btn-outline-secondary btn-sm" title="Gras" aria-label="Gras" @mousedown.prevent @click.prevent="format('bold')"><i class="fa-solid fa-bold"></i></button>
        <button type="button" class="btn btn-outline-secondary btn-sm" title="Italique" aria-label="Italique" @mousedown.prevent @click.prevent="format('italic')"><i class="fa-solid fa-italic"></i></button>
        <button type="button" class="btn btn-outline-secondary btn-sm" title="Liste à puces" aria-label="Liste à puces" @mousedown.prevent @click.prevent="format('insertUnorderedList')"><i class="fa-solid fa-list-ul"></i></button>
        <button type="button" class="btn btn-outline-secondary btn-sm" title="Bloc de code" aria-label="Bloc de code" @mousedown.prevent @click.prevent="format('formatBlock', 'pre')"><i class="fa-solid fa-code"></i></button>
        <button type="button" class="btn btn-outline-secondary btn-sm" :aria-pressed="sourceMode" @mousedown.prevent @click.prevent="toggleSourceMode()">{{sourceMode ? 'Mode visuel' : 'HTML'}}</button>
      </div>
      <div ref="visualEditor" class="form-control qcm-rich-editor-content" contenteditable="true" role="textbox" aria-multiline="true" :aria-label="label" :style="{ minHeight: minHeight }" v-show="!sourceMode" @input="updateValue" @paste.prevent="pasteText" @drop.prevent></div>
      <textarea class="form-control qcm-rich-editor-source font-monospace" :aria-label="label+' (HTML)'" :style="{ minHeight: minHeight }" v-show="sourceMode" :value="value" @input="updateValue"></textarea>
      <small class="text-muted d-block mt-1">Les modifications seront enregistrées avec le QCM.</small>
    </div>
  `,
  mounted: function () {
    this.setVisualContent();
  },
  watch: {
    value: function (value) {
      const editor = this.$refs.visualEditor;
      const cleanValue = sanitizeQcmHtmlClient(value);
      if (editor && document.activeElement !== editor && editor.innerHTML !== cleanValue) {
        editor.innerHTML = cleanValue;
      }
      if (cleanValue !== (value || '')) {
        this.$emit('input', cleanValue);
      }
    },
    sourceMode: function (sourceMode) {
      if (!sourceMode) {
        this.setVisualContent();
      }
    }
  },
  methods: {
    setVisualContent: function () {
      const cleanValue = sanitizeQcmHtmlClient(this.value);
      this.$refs.visualEditor.innerHTML = cleanValue;
      if (cleanValue !== (this.value || '')) {
        this.$emit('input', cleanValue);
      }
    },
    updateValue: function (event) {
      const value = event.target === this.$refs.visualEditor ? event.target.innerHTML : event.target.value;
      window.markActionFragment('qcms-editor', 'input', this.label);
      this.$emit('input', value);
    },
    pasteText: function (event) {
      window.markActionFragment('qcms-editor', 'paste', this.label);
      const text = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
      document.execCommand('insertText', false, text);
      this.$emit('input', this.$refs.visualEditor.innerHTML);
    },
    format: function (command, value) {
      window.markActionFragment('qcms-editor', 'format', this.label, command, value || '');
      const editor = this.$refs.visualEditor;
      editor.focus();
      document.execCommand(command, false, value || null);
      this.$emit('input', editor.innerHTML);
    },
    toggleSourceMode: function () {
      window.markActionFragment('qcms-editor', 'toggle-source', this.label, !this.sourceMode);
      this.sourceMode = !this.sourceMode;
    }
  }
});

const app = new Vue({
  el: '#liste-qcm',
  data: {
    classes: [],
    classesLoaded: false,
    selectedClasse: '',
    qcms: [],
    mode: 'liste',
    selectedQcm: {},
    selectedQcmIndex: -1,
    importCan: "",
    searchTerm: '',
    sortBy: 'id-asc',
    errorMessage: '',
    successMessage: '',
    busy: false,
    editSnapshot: ''
  },
  computed: {
    filteredQcms: function () {
      const search = this.searchTerm.trim().toLocaleLowerCase();
      const filtered = search === '' ? this.qcms.slice() : this.qcms.filter(qcm => String(qcm.id).includes(search) || String(qcm.titre || '').toLocaleLowerCase().includes(search));
      return filtered.sort((left, right) => {
        if (this.sortBy.startsWith('title')) {
          const compare = String(left.titre || '').localeCompare(String(right.titre || ''), 'fr', { sensitivity: 'base' });
          return this.sortBy === 'title-desc' ? -compare : compare;
        }
        const compare = Number(left.id) - Number(right.id);
        return this.sortBy === 'id-desc' ? -compare : compare;
      });
    }
  },
  mounted: function () {
    this.beforeUnloadHandler = event => {
      if (this.isEditing() && this.hasUnsavedChanges()) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', this.beforeUnloadHandler);
    this.hashChangeHandler = () => {
      if (this.classesLoaded) {
        this.applyLocationHash();
      }
    };
    window.addEventListener('hashchange', this.hashChangeHandler);
    this.fetchClasses()
      .then(() => {
        this.classesLoaded = true;
        this.applyLocationHash();
      })
      .catch(error => this.showError(error));
  },
  beforeDestroy: function () {
    window.removeEventListener('beforeunload', this.beforeUnloadHandler);
    window.removeEventListener('hashchange', this.hashChangeHandler);
  },
  methods: {
    readResponse: function (response) {
      return response.json().then(data => {
        if (!response.ok || !data.isok) {
          throw new Error(data.error || 'La requête a échoué.');
        }
        return data;
      });
    },
    postForm: function (formData) {
      formData.append('csrf_token', window.QCM_CSRF_TOKEN || '');
      return fetch('adminindex.php', { method: 'post', body: formData }).then(this.readResponse);
    },
    showError: function (error) {
      this.errorMessage = error && error.message ? error.message : 'Une erreur inattendue est survenue.';
      this.successMessage = '';
    },
    isEditing: function () {
      return this.mode === 'newQcm' || this.mode === 'editQcm';
    },
    hasUnsavedChanges: function () {
      return this.mode === 'newQcm' || (this.mode === 'editQcm' && JSON.stringify(this.selectedQcm) !== this.editSnapshot);
    },
    setEditSnapshot: function () {
      this.editSnapshot = JSON.stringify(this.selectedQcm);
    },
    confirmDiscard: function () {
      return !this.hasUnsavedChanges() || confirm('Des modifications ne sont pas enregistrées. Les abandonner ?');
    },
    markQcmAction: function (action) {
      const context = Array.prototype.slice.call(arguments, 1);
      context.push(this.selectedClasse || '');
      return window.markActionFragment.apply(window, ['qcms', action].concat(context));
    },
    fetchClasses: function () {
      return fetch(`adminindex.php?op=classes`)
        .then(this.readResponse)
        .then(data => {
          this.classes = data.classes;
        });
    },
    classBookmark: function (classe) {
      return window.location.pathname + window.location.search + '#classe_' + encodeURIComponent(classe);
    },
    classFromLocationHash: function () {
      const prefix = '#classe_';
      try {
        if (window.location.hash.startsWith(prefix)) {
          return decodeURIComponent(window.location.hash.substring(prefix.length));
        }
        const actionParts = window.location.hash.substring(1).split('/');
        if (actionParts[0] === 'action' && actionParts[1] === 'qcms' && actionParts.length > 3) {
          return decodeURIComponent(actionParts[actionParts.length - 1]);
        }
        return '';
      } catch (error) {
        return null;
      }
    },
    updateLocationHash: function (classe) {
      const hash = '#classe_' + encodeURIComponent(classe);
      if (window.location.hash !== hash) {
        window.location.hash = hash;
      }
    },
    applyLocationHash: function () {
      if (!this.classesLoaded) {
        return;
      }
      const classe = this.classFromLocationHash();
      const nextClasse = classe && this.classes.includes(classe) ? classe : '';
      const isClassBookmark = window.location.hash.startsWith('#classe_');
      const isQcmAction = window.location.hash.startsWith('#action/qcms/');
      if (nextClasse !== this.selectedClasse && this.isEditing() && !this.confirmDiscard()) {
        const currentUrl = this.selectedClasse ? this.classBookmark(this.selectedClasse) : window.location.pathname + window.location.search;
        window.history.replaceState(null, '', currentUrl);
        return;
      }
      if (nextClasse) {
        if (this.selectedClasse !== nextClasse) {
          this.mode = 'liste';
          this.selectedClasse = nextClasse;
          this.searchTerm = '';
          this.errorMessage = '';
          this.fetchQcmbyClasse(nextClasse).catch(error => this.showError(error));
        }
        return;
      }
      this.mode = 'liste';
      this.selectedClasse = '';
      this.qcms = [];
      this.errorMessage = isClassBookmark || (isQcmAction && classe) ? 'Le signet indique une classe inconnue. Sélectionnez une classe valide.' : '';
    },
    fetchQcmbyClasse: function (classe) {
      return fetch(`adminindex.php?op=qcms&classe=${encodeURIComponent(classe)}`)
        .then(this.readResponse)
        .then(data => {
          this.qcms = data.qcms;
          this.qcms.forEach(qcm => this.prepareQcm(qcm));
          this.errorMessage = '';
        });
    },
    /**
     * 
     * @param {string} answers 
     * @returns an array of reponses
     */
    splitAnswers: function (answers) {
      const newAns = [];
      let i = 0, n = answers.length;
      while (i < n) {
        let ans = "";
        while (i < n && answers[i] >= "0" && answers[i] <= "9") {
          ans += answers[i];
          i++;
        }
        while (i < n && answers[i] >= "A" && answers[i] <= "Z") {
          ans += answers[i];
          i++;
        }
        newAns.push(ans);
      }
      return newAns;
    },
    /**
     * Sends a new QCM
     * @param {object} qcmDocument 
     * @returns 
     */
    postQcm: function (qcmDocument, op) {
      const data = new FormData();
      data.append("id", qcmDocument.id);
      data.append("classe", qcmDocument.classe);
      data.append("titre", qcmDocument.titre);
      data.append("description", qcmDocument.description);
      data.append("nbr_questions", qcmDocument.nbr_questions);
      data.append("questions", qcmDocument.questions);
      data.append("reponses", qcmDocument.reponses);
      data.append("op", op);
      return this.postForm(data).then(result => {
        if (op === 'insertQcm') {
          qcmDocument.id = result.id;
        }
        return qcmDocument;
      });
    },
    removeQcm: function (qcmDocument) {
      const data = new FormData();
      data.append("id", qcmDocument.id);
      data.append("op", "deleteQcm");
      return this.postForm(data).then(() => qcmDocument.id);
    },
    /**
     * Prepare QCM object to be ready for viewing in the Form
     * @param {Object} qcm 
     */
    prepareQcm: function (qcm) {
      qcm.questions = typeof qcm.questions === 'string' ? JSON.parse(qcm.questions) : qcm.questions;
      if (typeof qcm.reponses !== 'string') {
        qcm.reponses = qcm.reponses || [];
        return qcm;
      }
      qcm.reponses = this.splitAnswers(qcm.reponses);
      qcm.reponses.forEach((rep, idx) => {
        let i = 0, numQ = '';
        while (i < rep.length && rep[i] >= '0' && rep[i] <= '9') {
          numQ += rep[i];
          i++;
        }
        numQ = +numQ - 1;
        if (numQ < 0 || numQ >= qcm.questions.length) {
          return;
        }
        if (qcm.questions[numQ].is_single) {
          qcm.questions[numQ]['single_answer'] = rep[i];
        } else {
          if (!qcm.questions[numQ]['answers']) {
            qcm.questions[numQ]['answers'] = [];
          }
          qcm.questions[numQ]['answers'].push(rep[i]);
        }
      });
      return qcm;
    },
    /**
     * Creates an object ready to POST from the object created in the form
     * @param {Object} rawObject 
     * @returns 
     */
    createQcmDocument: function (rawObject) {
      const doc = {
        "id": rawObject.id,
        "classe": rawObject.classe,
        "titre": rawObject.titre,
        "description": rawObject.description,
        "nbr_questions": rawObject.questions.length,
        "questions": JSON.stringify(rawObject.questions.map(question => {
          return {
            "enonce": question.enonce,
            "is_single": question.is_single,
            "propositions": [...question.propositions]
          };
        })),
        "reponses": rawObject.questions
          .reduce((pv, question, idx) => pv + ((question.is_single) ? ((idx + 1) + (question.single_answer || '')) : ((question.answers || []).reduce((value, answer) => value + (idx + 1) + answer, ""))), "")
      };
      return doc;
    },
    createMockupQcm: function () {
      return {
        "id": -1,
        "classe": "2TI",
        "titre": "Titre",
        "description": "Description",
        "nbr_questions": 1,
        "questions": [{
          "enonce": "Question 1 / 1",
          "is_single": false,
          "propositions": [
            "Proposition A",
            "Proposition B"
          ],
          "answers": ["A", "B"],
          "single_answer": ""
        }],
        "reponses": "1A1B"
      };
    },
    /**
     * Creates a copy to show in the Form from this qcm object
     * @param {Object} obj 
     * @returns 
     */
    createNewQcm: function (obj) {
      const newQcm = {
        classe: obj.classe || "",
        description: obj.description || "",
        id: +obj.id || -1,
        nbr_questions: +obj.nbr_questions || 0,
        questions: obj.questions?.map(question => this.createQuestion(question)) || [],
        reponses: obj.reponses?.map(reponse => reponse) || [],
        titre: obj.titre || ""
      };
      return newQcm;
    },
    validateQcmForm: function (qcm) {
      qcm = qcm || this.selectedQcm;
      const htmlText = value => {
        const container = document.createElement('div');
        container.innerHTML = value || '';
        return container.textContent.trim();
      };
      if (!qcm.classe || qcm.classe.trim().length > 16 || !qcm.titre || !qcm.titre.trim() || qcm.titre.trim().length > 255) {
        throw new Error('La classe (16 caractères maximum) et le titre (255 caractères maximum) sont obligatoires.');
      }
      if ((qcm.description || '').length > 1024) {
        throw new Error('La description dépasse 1024 caractères.');
      }
      if (!Array.isArray(qcm.questions) || qcm.questions.length < 1 || qcm.questions.length > 50) {
        throw new Error('Un QCM doit contenir de 1 à 50 questions.');
      }
      qcm.questions.forEach((question, index) => {
        if (!htmlText(question.enonce) || question.enonce.length > 10000) {
          throw new Error(`L’énoncé de la question ${index + 1} est vide ou trop long.`);
        }
        if (!Array.isArray(question.propositions) || question.propositions.length < 2 || question.propositions.length > 10) {
          throw new Error(`La question ${index + 1} doit avoir de 2 à 10 propositions.`);
        }
        question.propositions.forEach((proposal, proposalIndex) => {
          if (!htmlText(proposal) || proposal.length > 5000) {
            throw new Error(`La proposition ${String.fromCharCode(65 + proposalIndex)} de la question ${index + 1} est vide ou trop longue.`);
          }
        });
        const answers = question.is_single ? [question.single_answer] : (question.answers || []);
        const availableLetters = question.propositions.map((proposal, proposalIndex) => String.fromCharCode(65 + proposalIndex));
        if (!Array.isArray(answers) || answers.length < 1 || (question.is_single && answers.length !== 1)
          || answers.some((answer, answerIndex) => !availableLetters.includes(answer) || answers.indexOf(answer) !== answerIndex)) {
          throw new Error(`Sélectionnez un corrigé cohérent pour la question ${index + 1}.`);
        }
      });
      qcm.classe = qcm.classe.trim();
      qcm.titre = qcm.titre.trim();
      qcm.nbr_questions = qcm.questions.length;
    },
    /**
     * Creates a copy of the question to show in the Form
     * @param {Object} obj 
     * @returns 
     */
    createQuestion: function (obj) {
      const newQ = {
        enonce: obj.enonce || "",
        is_single: !!obj.is_single || false,
        propositions: obj.propositions?.map(prop => prop) || Array(2).fill(""),
        answers: obj.answers?.map(ans => ans) || [],
        single_answer: obj.single_answer || ""
      };
      return newQ;
    },
    onSelectedClasseChanged: function () {
      this.selectClasse(this.selectedClasse);
    },
    selectClasse: function (classe) {
      if (!this.classes.includes(classe)) {
        return;
      }
      this.markQcmAction('select-class', classe);
      this.selectedClasse = classe;
      this.searchTerm = '';
      this.errorMessage = '';
      this.updateLocationHash(classe);
      this.fetchQcmbyClasse(classe).catch(error => this.showError(error));
    },
    onAjouterClicked: function () {
      this.markQcmAction('add');
      this.errorMessage = '';
      this.successMessage = '';
      this.mode = "newQcm";
      this.selectedQcmIndex = -1;
      this.selectedQcm = this.createNewQcm({
        classe: this.selectedClasse
      });
      this.setEditSnapshot();
    },
    onCancelAjouter: function () {
      if (!this.confirmDiscard()) {
        return;
      }
      this.markQcmAction(this.mode === 'preview' ? 'close-preview' : 'cancel-add', this.mode === 'preview' ? this.selectedQcm.id : '');
      this.mode = "liste";
    },
    onApplyAjouter: function () {
      this.markQcmAction('save-new');
      try {
        this.validateQcmForm();
        const newDoc = this.createQcmDocument(this.selectedQcm);
        this.busy = true;
        this.errorMessage = '';
        this.postQcm(newDoc, 'insertQcm').then(qcmDocument => {
          if (!this.classes.includes(qcmDocument.classe)) {
            this.classes.push(qcmDocument.classe);
          }
          this.selectedClasse = qcmDocument.classe;
          this.markQcmAction('save-new', qcmDocument.id);
          return this.fetchQcmbyClasse(this.selectedClasse);
        }).then(() => {
          this.mode = 'liste';
          this.successMessage = 'Le QCM a été ajouté.';
        }).catch(error => this.showError(error)).finally(() => { this.busy = false; });
      } catch (error) {
        this.showError(error);
      }
    },
    onEditClicked: function (qcm) {
      this.markQcmAction('edit', qcm.id);
      this.errorMessage = '';
      this.successMessage = '';
      this.mode = "editQcm";
      this.selectedQcmIndex = this.qcms.indexOf(qcm);
      this.selectedQcm = this.createNewQcm(qcm);
      this.setEditSnapshot();
    },
    onCancelEditer: function () {
      if (!this.confirmDiscard()) {
        return;
      }
      this.markQcmAction('cancel-edit', this.selectedQcm.id);
      this.mode = 'liste';
    },
    onApplyEditer: function () {
      this.markQcmAction('save-edit', this.selectedQcm.id);
      try {
        this.validateQcmForm();
        const oldClass = this.qcms[this.selectedQcmIndex].classe;
        const newDoc = this.createQcmDocument(this.selectedQcm);
        this.busy = true;
        this.errorMessage = '';
        this.postQcm(newDoc, 'updateQcm').then(qcmDocument => {
          if (!this.classes.includes(qcmDocument.classe)) {
            this.classes.push(qcmDocument.classe);
          }
          if (oldClass !== qcmDocument.classe) {
            this.selectedClasse = qcmDocument.classe;
            this.markQcmAction('save-edit', qcmDocument.id);
          }
          return this.fetchQcmbyClasse(this.selectedClasse);
        }).then(() => {
          this.mode = 'liste';
          this.successMessage = 'Les modifications ont été enregistrées.';
        }).catch(error => this.showError(error)).finally(() => { this.busy = false; });
      } catch (error) {
        this.showError(error);
      }
    },
    onDeleteClicked: function (qcm) {
      this.markQcmAction('request-delete', qcm.id);
      this.errorMessage = '';
      this.mode = 'deleteQcm';
      this.selectedQcmIndex = this.qcms.indexOf(qcm);
      this.selectedQcm = this.createNewQcm(qcm);
    },
    onApplySupprimer: function () {
      this.markQcmAction('confirm-delete', this.selectedQcm.id);
      if (!confirm("Ceci est un dernier avertissement. Voulez-vous vraiment supprimer ce QCM ?")) {
        return;
      }
      this.busy = true;
      this.errorMessage = '';
      this.removeQcm(this.selectedQcm)
        .then(id => {
          this.qcms.splice(this.selectedQcmIndex, 1);
          this.mode = 'liste';
          this.successMessage = 'Le QCM a été supprimé.';
        }).catch(error => this.showError(error)).finally(() => { this.busy = false; });
    },
    onCancelSupprimer: function () {
      this.markQcmAction('cancel-delete', this.selectedQcm.id);
      this.mode = 'liste';
    },
    onDuplicateClicked: function (qcm) {
      this.markQcmAction('duplicate', qcm.id);
      this.errorMessage = '';
      this.successMessage = '';
      this.selectedQcmIndex = -1;
      this.selectedQcm = this.createNewQcm(qcm);
      this.selectedQcm.id = -1;
      this.selectedQcm.titre = `${this.selectedQcm.titre} (copie)`;
      this.mode = 'newQcm';
      this.setEditSnapshot();
    },
    onRawFormatClicked: function (qcm) {
      this.markQcmAction('open-export-format', qcm.id);
      this.mode = "rawFormat";
      this.selectedQcm = this.createNewQcm(qcm);
      this.selectedQcm.id = -1;
      const newDoc = this.createQcmDocument(this.selectedQcm);
      this.selectedQcm = newDoc;
    },
    onCancelRawFormat: function () {
      this.markQcmAction('cancel-export-format', this.selectedQcm.id);
      this.mode = "liste";
    },
    onExportRawFormat: function () {
      this.markQcmAction('export-one', this.selectedQcm.id);
      var dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(this.selectedQcm));
      var dlAnchorElem = document.getElementById('downloadAnchorElem');
      const date = new Date().toISOString()
        .replaceAll(':', '-')
        .replaceAll(' ', '_')
        .substring(0, 19);
      dlAnchorElem.setAttribute("href", dataStr);
      dlAnchorElem.setAttribute("download", `one-${this.selectedClasse}-qcm-${date}.json`);
      dlAnchorElem.click();
    },
    onImporterClicked: function () {
      this.markQcmAction('open-import');
      this.mode = 'import';
    },
    onContinueImport: function () {
      this.markQcmAction('import');
      try {
        if (!this.importCan.trim() || this.importCan.length > 2097152) {
          throw new Error('Le contenu importé est vide ou dépasse 2 Mo.');
        }
        const imported = JSON.parse(this.importCan);
        const isBatch = Array.isArray(imported);
        const inputs = isBatch ? imported : [imported];
        if (inputs.length < 1 || inputs.length > 100) {
          throw new Error('Importez de 1 à 100 QCM à la fois.');
        }
        const qcms = inputs.map(item => {
          this.verifyAndSanitizeQcm(item);
          const prepared = JSON.parse(JSON.stringify(item));
          this.prepareQcm(prepared);
          return prepared;
        });
        if (!isBatch) {
          this.selectedQcm = this.createNewQcm(qcms[0]);
          this.selectedQcm.id = -1;
          this.mode = "newQcm";
          this.selectedQcmIndex = -1;
          this.setEditSnapshot();
        } else {
          const documents = qcms.map(qcm => {
            const draft = this.createNewQcm(qcm);
            draft.id = -1;
            this.validateQcmForm(draft);
            return this.createQcmDocument(draft);
          });
          const data = new FormData();
          data.append('op', 'insertQcms');
          data.append('qcms', JSON.stringify(documents));
          this.busy = true;
          this.errorMessage = '';
          this.postForm(data).then(result => {
            documents.forEach((document, index) => {
              if (!this.classes.includes(document.classe)) {
                this.classes.push(document.classe);
              }
            });
            return this.fetchQcmbyClasse(this.selectedClasse).then(() => {
              this.mode = 'liste';
              this.importCan = '';
              this.successMessage = `${result.ids.length} QCM importé(s) en une seule opération.`;
            });
          }).catch(error => this.showError(error)).finally(() => { this.busy = false; });
        }
      }
      catch (error) {
        this.showError(error);
      }
    },
    onCancelImport: function () {
      this.markQcmAction('cancel-import');
      this.mode = 'liste';
    },
    onExporterToutClicked: function () {
      this.markQcmAction('export-all');
      var dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(this.qcms));
      var dlAnchorElem = document.getElementById('downloadAnchorElem');
      const date = new Date().toISOString()
        .replaceAll(':', '-')
        .replaceAll(' ', '_')
        .substring(0, 19);
      dlAnchorElem.setAttribute("href", dataStr);
      dlAnchorElem.setAttribute("download", `all-${this.selectedClasse}-qcm-${date}.json`);
      dlAnchorElem.click();
    },
    onPreviewClicked: function (qcm) {
      this.markQcmAction('preview', qcm.id);
      this.mode = 'preview';
      this.selectedQcm = this.createNewQcm(qcm);
      this.$nextTick(() => {
        document.querySelectorAll(".card pre").forEach(pre => hljs.highlightBlock(pre));
      });
    },
    verifyAndSanitizeQcm: function (qcm) {
      const fields = ["id", "classe", "titre", "description", "questions", "reponses", "nbr_questions"];
      if (!qcm || typeof qcm !== 'object' || Array.isArray(qcm)) {
        throw new Error('Le document importé doit être un objet QCM.');
      }
      fields.forEach(field => {
        if (qcm[field] == null) {
          throw new Error(`${field} est introuvable, structure incorrecte.`);
        }
      });
      if (typeof qcm.classe !== 'string' || typeof qcm.titre !== 'string' || typeof qcm.description !== 'string'
        || (!Array.isArray(qcm.questions) && typeof qcm.questions !== 'string')
        || (!Array.isArray(qcm.reponses) && typeof qcm.reponses !== 'string')) {
        throw new Error('Le document importé contient des champs de type incorrect.');
      }
      Object.keys(qcm).forEach(key => {
        if (!fields.includes(key)) {
          delete qcm[key];
        }
      });
    },
    onIncrementQuestions: function () {
      this.markQcmAction('add-question', this.selectedQcm.nbr_questions + 1);
      const newCount = this.selectedQcm.nbr_questions + 1;
      if (newCount >= 0 && newCount < 50) {
        this.selectedQcm.nbr_questions = newCount;
        this.selectedQcm.questions.push(this.createQuestion({}));
      }
    },
    onRemoveQuestion: function (idx) {
      this.markQcmAction('remove-question', idx + 1);
      if (!confirm("Voulez-vous supprimer cette question ?")) {
        return;
      }
      this.selectedQcm.questions.splice(idx, 1);
      this.selectedQcm.nbr_questions = this.selectedQcm.questions.length;
      this.$forceUpdate();
    },
    onInsertQuestion: function (idx) {
      this.markQcmAction('insert-question', idx + 1);
      const newCount = this.selectedQcm.nbr_questions + 1;
      if (newCount >= 0 && newCount < 50) {
        this.selectedQcm.nbr_questions = newCount;
        this.selectedQcm.questions.splice(idx, 0, this.createQuestion({}));
      }
    },
    onDuplicateQuestion: function (idx) {
      this.markQcmAction('duplicate-question', idx + 1);
      const newCount = this.selectedQcm.nbr_questions + 1;
      if (newCount >= 0 && newCount < 50) {
        this.selectedQcm.nbr_questions = newCount;
        this.selectedQcm.questions.splice(idx, 0, this.createQuestion(this.selectedQcm.questions[idx]));
      }
    },
    onInsertProposition: function (idx) {
      this.markQcmAction('add-proposition', idx + 1, this.selectedQcm.questions[idx].propositions.length + 1);
      const newCount = this.selectedQcm.questions[idx].propositions.length + 1;
      if (newCount <= 10) {
        this.selectedQcm.questions[idx].propositions.push("");
      }
    },
    onDuplicateProposition: function (idx, idx2) {
      this.markQcmAction('duplicate-proposition', idx + 1, idx2 + 1);
      const propositions = this.selectedQcm.questions[idx].propositions;
      const newCount = propositions.length + 1;
      if (newCount <= 10) {
        propositions.splice(idx2, 0, propositions[idx2]);
      }
    },
    onRemoveProposition: function (idx, idx2) {
      this.markQcmAction('remove-proposition', idx + 1, idx2 + 1);
      if (!confirm("Voulez-vous supprimer cette proposition ?")) {
        return;
      }
      const propositions = this.selectedQcm.questions[idx].propositions;
      propositions.splice(idx2, 1);
    }
  }
});
/*
<div class="question">
    <div class="enonce">
      <p><strong>Qu'affiche le programme suivant (le "/" indique un retour à la ligne)</strong></p>
      <pre><code class="python">for k in range(3):
    print(k)</code></pre>
    </div>
    <div class="propositions" data-issingle="true">
      <div class="proposition">0 / 1 / 2</div>
      <div class="proposition">0 / 3 / 6</div>
      <div class="proposition">1 / 2 / 3</div>
      <div class="proposition">0 / 1 / 2 / 3</div>
    </div>
  </div>
*/