const app = new Vue({
  el: "#qcm",
  data: {
    num_question: 0,
    nbr_questions: 0,
    questions: [],
    id: 0,
    titre: "",
    classe: "",
    description: "",
    _nbr_questions_vides: 0,
    rep_array: [],
    eleves: [],
    nbre_eleves: 1,
    nom_prenom: "", // "Mohamed Anis MANI",
    nom_prenom1: "",
    errors: [],
    error_message: "",
    is_sent: false,
    is_success: false,
    is_submitting: false,
    showNameErrors: false,
    nameDialogOpen: false,
    attemptResumed: false,
    loading: false,
    loaded: false,
    rendered: false,
    oneByOne: true
  },
  computed: {
    nbr_questions_vides: function () {
      this._nbr_questions_vides = 0;
      for (let rep of this.rep_array) {
        if (rep.length == 0) {
          this._nbr_questions_vides++;
        }
      }
      return this._nbr_questions_vides;
    },
    firstStudentNameError: function () {
      if (this.nom_prenom.trim() == "") {
        return "Indiquez le nom et le prénom du premier élève.";
      }
      return "";
    },
    secondStudentNameError: function () {
      if (this.nbre_eleves != 2) {
        return "";
      }
      if (this.nom_prenom1.trim() == "") {
        return "Indiquez le nom et le prénom du deuxième élève.";
      }
      if (this.nom_prenom.trim().toLocaleLowerCase() == this.nom_prenom1.trim().toLocaleLowerCase()) {
        return "Les deux élèves doivent avoir des noms différents.";
      }
      return "";
    },
    studentNameError: function () {
      return this.firstStudentNameError || this.secondStudentNameError;
    }
  },
  updated: function () {
    const els = document.querySelectorAll('#qcm .enonce pre:not(.hljs) > code');
    for (const el of els) {
      hljs.highlightBlock(el);
    }
  },
  mounted: function () {
    const urlParams = new URLSearchParams(document.location.search);
    let qcmId = null;
    if (urlParams.has('qcm_id')) {
      qcmId = Number(urlParams.get('qcm_id'));
    }
    if (qcmId === null) {
      const actionParts = document.location.hash.replace(/^#/, '').split('/');
      if (actionParts.length === 5) {
        try {
          const decodedParts = actionParts.map(part => decodeURIComponent(part));
          if (decodedParts[0] === 'action' && decodedParts[1] === 'qcm' && decodedParts[2] === 'load') {
            qcmId = Number(decodedParts[4]);
          }
        } catch (error) {
          // Ignore malformed fragments and continue with the normal selector.
        }
      }
    }
    if (qcmId === null) {
      try {
        const activeQcmId = sessionStorage.getItem('qcm-active-attempt');
        if (activeQcmId !== null) {
          qcmId = Number(activeQcmId);
        }
      } catch (error) {
        // Continue with the QCM selector when session storage is unavailable.
      }
    }
    if (Number.isSafeInteger(qcmId) && qcmId >= 0) {
      return this.loadQcmContent(qcmId);
    }
  },
  methods: {
    nextQuestion: function () {
      if (this.num_question < this.nbr_questions - 1) {
        this.gotoQuestion(this.num_question + 1, 'next-question');
      }
    },
    prevQuestion: function () {
      if (this.num_question > 0) {
        this.gotoQuestion(this.num_question - 1, 'previous-question');
      }
    },
    gotoQuestion: function (num_question, action) {
      if (num_question < 0 || num_question >= this.nbr_questions || num_question === this.num_question) {
        return;
      }
      window.markActionFragment('qcm', action || 'goto-question', this.id, num_question + 1);
      this.num_question = num_question;
      this.rendered = true;
      this.saveDraft();
    },
    isQuestionAnswered: function (questionIndex) {
      const answer = this.rep_array[questionIndex];
      return Array.isArray(answer) ? answer.length > 0 : typeof answer === 'string' && answer.length > 0;
    },
    isAnswerSelected: function (questionIndex, proposition) {
      const question = this.questions[questionIndex];
      if (!question) {
        return false;
      }
      const answer = this.rep_array[questionIndex];
      const value = (question.num + 1) + String.fromCharCode(proposition.propNum + 65);
      return Array.isArray(answer) ? answer.includes(value) : answer === value;
    },
    onStudentNameInput: function (studentNumber) {
      window.markActionFragment('qcm', 'edit-student-name', this.id, studentNumber);
      if (this.is_sent) {
        this.is_sent = false;
        this.is_success = false;
        this.error_message = "";
        this.errors = [];
      }
      this.saveDraft();
    },
    focusNameDialogAction: function () {
      const action = document.querySelector('#qcm-name-dialog [data-dialog-focus]');
      if (action) {
        action.focus();
      }
    },
    focusNameDialog: function () {
      const heading = document.getElementById('qcm-name-dialog-title');
      if (heading) {
        heading.focus();
      }
    },
    focusStudentNameInput: function () {
      const nameInputId = this.firstStudentNameError ? 'nom_prenom' : 'nom_prenom1';
      this.nameDialogOpen = false;
      this.$nextTick(() => {
        const nameInput = document.getElementById(nameInputId);
        if (nameInput) {
          nameInput.focus();
        }
      });
    },
    trapNameDialogFocus: function (event) {
      if (event.key === 'Tab') {
        event.preventDefault();
        this.focusNameDialogAction();
      }
    },
    onStudentCountChanged: function () {
      window.markActionFragment('qcm', 'select-student-count', this.id, this.nbre_eleves);
      this.saveDraft();
    },
    onQuestionModeChanged: function () {
      window.markActionFragment('qcm', 'toggle-question-mode', this.id, this.oneByOne ? 'single' : 'all');
      this.saveDraft();
    },
    onAnswerChanged: function (questionNumber, answer, questionIndex) {
      window.markActionFragment('qcm', 'select-answer', this.id, questionNumber, answer);
      if (this.is_sent) {
        this.is_sent = false;
        this.is_success = false;
        this.error_message = "";
        this.errors = [];
      }
      this.saveDraft();
      const question = this.questions[questionIndex];
      if (this.oneByOne && question && question.is_single && questionIndex === this.num_question &&
        this.isQuestionAnswered(questionIndex) && questionIndex < this.nbr_questions - 1) {
        this.gotoQuestion(questionIndex + 1, 'auto-next-question');
      }
    },
    getDraftKey: function () {
      return `qcm-attempt-${this.id}`;
    },
    getQcmSignature: function () {
      return JSON.stringify(this.questions.slice().sort((a, b) => a.num - b.num).map(question => ({
        num: question.num,
        enonce: question.enonce,
        is_single: question.is_single,
        propositions: question.propositions.slice().sort((a, b) => a.propNum - b.propNum).map(proposition => proposition.proposition)
      })));
    },
    clearDraft: function () {
      try {
        sessionStorage.removeItem(this.getDraftKey());
      } catch (error) {
        // Storage can be unavailable in restricted browser contexts.
      }
    },
    rememberActiveQcm: function () {
      try {
        sessionStorage.setItem('qcm-active-attempt', String(this.id));
      } catch (error) {
        // Keep the current attempt usable when storage is unavailable.
      }
    },
    clearActiveQcm: function () {
      try {
        if (sessionStorage.getItem('qcm-active-attempt') === String(this.id)) {
          sessionStorage.removeItem('qcm-active-attempt');
        }
      } catch (error) {
        // The active QCM will be selected again when storage is unavailable.
      }
    },
    saveDraft: function () {
      if (!this.loaded || this.is_success) {
        return;
      }
      const hasAnswers = this.rep_array.some(answer => Array.isArray(answer) ? answer.length > 0 : answer !== '');
      const hasProgress = hasAnswers || this.nom_prenom.trim() !== '' || this.nom_prenom1.trim() !== '' ||
        this.nbre_eleves == 2 || !this.oneByOne || this.num_question > 0;
      if (!hasProgress) {
        this.clearDraft();
        return;
      }
      const answers = {};
      this.questions.forEach((question, index) => {
        answers[question.num] = Array.isArray(this.rep_array[index]) ? this.rep_array[index].slice() : this.rep_array[index];
      });
      const draft = {
        version: 1,
        qcmId: this.id,
        signature: this.getQcmSignature(),
        questionOrder: this.questions.map(question => question.num),
        propositionOrder: this.questions.map(question => ({
          questionNum: question.num,
          propositionNums: question.propositions.map(proposition => proposition.propNum)
        })),
        answers: answers,
        studentCount: String(this.nbre_eleves),
        studentName: this.nom_prenom,
        secondStudentName: this.nom_prenom1,
        currentQuestionNum: this.questions[this.num_question] ? this.questions[this.num_question].num : null,
        oneByOne: this.oneByOne
      };
      try {
        sessionStorage.setItem(this.getDraftKey(), JSON.stringify(draft));
      } catch (error) {
        // Keep the current attempt usable when storage is unavailable or full.
      }
    },
    restoreDraft: function () {
      const key = this.getDraftKey();
      try {
        const storedDraft = sessionStorage.getItem(key);
        if (!storedDraft) {
          return false;
        }
        const draft = JSON.parse(storedDraft);
        const questionNums = this.questions.map(question => question.num);
        const hasValidQuestionOrder = Array.isArray(draft.questionOrder) &&
          draft.questionOrder.length === questionNums.length &&
          new Set(draft.questionOrder).size === questionNums.length &&
          draft.questionOrder.every(num => questionNums.includes(num));
        if (draft.version !== 1 || draft.qcmId !== this.id || draft.signature !== this.getQcmSignature() ||
          !hasValidQuestionOrder || !Array.isArray(draft.propositionOrder) ||
          !draft.answers || typeof draft.answers !== 'object' ||
          !['1', '2'].includes(draft.studentCount) || typeof draft.studentName !== 'string' ||
          typeof draft.secondStudentName !== 'string' || typeof draft.oneByOne !== 'boolean') {
          this.clearDraft();
          return false;
        }

        const questionsByNum = new Map(this.questions.map(question => [question.num, question]));
        const propositionOrders = new Map(draft.propositionOrder.map(item => [item.questionNum, item.propositionNums]));
        const restoredQuestions = draft.questionOrder.map(num => questionsByNum.get(num));
        for (const question of restoredQuestions) {
          const order = propositionOrders.get(question.num);
          const propositionNums = question.propositions.map(proposition => proposition.propNum);
          if (!Array.isArray(order) || order.length !== propositionNums.length ||
            new Set(order).size !== propositionNums.length || !order.every(num => propositionNums.includes(num))) {
            this.clearDraft();
            return false;
          }
          const propositionsByNum = new Map(question.propositions.map(proposition => [proposition.propNum, proposition]));
          question.propositions = order.map(num => propositionsByNum.get(num));
        }

        const restoredAnswers = [];
        for (const question of restoredQuestions) {
          if (!Object.prototype.hasOwnProperty.call(draft.answers, question.num)) {
            this.clearDraft();
            return false;
          }
          const answer = draft.answers[question.num];
          const allowedAnswers = question.propositions.map(proposition =>
            (question.num + 1) + String.fromCharCode(proposition.propNum + 65));
          if (question.is_single) {
            if (typeof answer !== 'string' || (answer !== '' && !allowedAnswers.includes(answer))) {
              this.clearDraft();
              return false;
            }
            restoredAnswers.push(answer);
          } else {
            if (!Array.isArray(answer) || new Set(answer).size !== answer.length ||
              !answer.every(value => allowedAnswers.includes(value))) {
              this.clearDraft();
              return false;
            }
            restoredAnswers.push(answer.slice());
          }
        }

        this.questions = restoredQuestions;
        this.rep_array = restoredAnswers;
        this.nbre_eleves = draft.studentCount;
        this.nom_prenom = draft.studentName;
        this.nom_prenom1 = draft.secondStudentName;
        this.oneByOne = draft.oneByOne;
        this.num_question = this.questions.findIndex(question => question.num === draft.currentQuestionNum);
        if (this.num_question < 0) {
          this.num_question = 0;
        }
        this.attemptResumed = true;
        return true;
      } catch (error) {
        this.clearDraft();
        return false;
      }
    },
    resetLoadedQcm: function () {
      this.questions = [];
      this.rep_array = [];
      this.eleves = [];
      this.nbr_questions = 0;
      this.num_question = 0;
      this.id = '';
      this.titre = '';
      this.classe = '';
      this.description = '';
      this.nom_prenom = "";
      this.nom_prenom1 = "";
      this.nbre_eleves = 1;
      this.oneByOne = true;
      this.showNameErrors = false;
      this.nameDialogOpen = false;
      this.attemptResumed = false;
      this.loaded = false;
      this.loading = false;
      this.is_submitting = false;
      this.rendered = false;
    },
    submitAnswers: function () {
      window.markActionFragment('qcm', 'submit', this.id);
      if (this.is_submitting) {
        return Promise.resolve();
      }
      this.is_sent = false;
      this.is_success = false;
      this.error_message = "";
      this.errors = [];
      this.nom_prenom = this.nom_prenom.trim();
      this.nom_prenom1 = this.nom_prenom1.trim();
      this.showNameErrors = true;
      if (this.studentNameError) {
        this.nameDialogOpen = true;
        this.$nextTick(() => this.focusNameDialog());
        return;
      }
      this.nameDialogOpen = false;
      if (this.nbr_questions_vides > 0) {
        this.is_sent = true;
        this.error_message = "Répondez à toutes les questions avant de soumettre vos réponses.";
        this.errors = [];
        return;
      }

      let noms_eleves = this.nom_prenom;
      if (this.nbre_eleves == 2) {
        noms_eleves += " - " + this.nom_prenom1;
      }

      const data = new FormData();
      data.append("qcm_id", this.id);
      data.append("nom_prenom", noms_eleves);
      data.append("questions_count", this.rep_array.length);
      this.rep_array.forEach((rep, idx) => {
        const question = this.questions[idx];
        if (Array.isArray(rep)) {
          data.append(`q${question.num + 1}`, rep.join(""));
        } else {
          data.append(`q${question.num + 1}`, rep);
        }
      });
      const qcm = {
        qcm_id: this.id,
        nom_prenom: noms_eleves,
        questions_count: this.rep_array.length,
        rep_array: this.rep_array
      };
      this.errors = [];
      this.error_message = "";
      this.is_sent = false;
      this.is_success = false;
      this.is_submitting = true;
      this.saveDraft();
      return fetch("saveanswer.php", {
        method: 'post',
        body: data,
      })
        .then(response => response.json().then(result => {
          if (!response.ok) {
            throw new Error(result.message || "Le serveur a refusé la soumission.");
          }
          return result;
        }))
        .then(data => {
          this.is_submitting = false;
          this.is_sent = true;
          if (data['isok']) {
            this.is_success = true;
            this.error_message = "Votre réponse a été envoyée. Merci !";
            this.clearDraft();
            this.clearActiveQcm();
            this.resetLoadedQcm();
          } else {
            this.error_message = "Votre réponse n'a pas été envoyée.";
            this.errors = Array.isArray(data['errors']) ? data['errors'] : ["Le serveur n’a pas confirmé l’enregistrement."];
            if (this.exportQcm(qcm)) {
              this.error_message += " Une copie JSON a été téléchargée pour conserver vos réponses.";
            }
          }
        })
        .catch(err => {
          this.is_submitting = false;
          this.is_sent = true;
          this.is_success = false;
          this.errors = [err.message || "Une erreur réseau est survenue."];
          this.error_message = "Erreur : votre réponse n'a pas été envoyée.";
          if (this.exportQcm(qcm)) {
            this.error_message += " Une copie JSON a été téléchargée pour conserver vos réponses.";
          }
        });
    },
    abandonQcm: function () {
      if (!this.loaded || this.is_submitting || !window.confirm('Abandonner ce QCM ? Votre progression sera supprimée.')) {
        return;
      }
      window.markActionFragment('qcm', 'abandon', this.id);
      this.clearDraft();
      this.clearActiveQcm();
      this.resetLoadedQcm();
      this.is_sent = false;
      this.is_success = false;
      this.is_submitting = false;
      this.error_message = '';
      this.errors = [];
    },
    exportQcm: function (qcm) {
      window.markActionFragment('qcm', 'export-submission', qcm.qcm_id);
      try {
        var dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(qcm));
        var dlAnchorElem = document.getElementById('downloadAnchorElem');
        const date = new Date().toISOString()
          .replaceAll(':', '-')
          .replaceAll(' ', '_')
          .substring(0, 19);
        let nom_prenom = qcm.nom_prenom.split('')
          .filter(car => (car >= 'a' && car <= 'z') ||
            (car >= 'A' && car <= 'Z') || (car >= '0' && car <= '9') ||
            (car == ' '))
          .map(car => (car == ' ') ? '_' : car)
          .join('');
        dlAnchorElem.setAttribute("href", dataStr);
        dlAnchorElem.setAttribute("download", `qcm-${qcm.qcm_id}-${nom_prenom}-${date}.json`);
        dlAnchorElem.click();
        return true;
      } catch (error) {
        return false;
      }
    },
    loadQcm: function () {
      window.markActionFragment('qcm', 'load', this.id);
      this.loadQcmContent(this.id);
    },
    loadQcmContent: function (qcm_id) {
      this.loading = true;
      this.loaded = false;
      this.is_sent = false;
      this.is_success = false;
      this.attemptResumed = false;
      this.error_message = "";
      this.errors = [];
      return fetch(`getqcmcontent.php?qcm_id=${qcm_id}`)
        .then(response => response.json().then(result => {
          if (!response.ok || !result['isok']) {
            throw new Error(result.message || "Le QCM demandé est introuvable ou ne peut pas être chargé.");
          }
          return result;
        }))
        .then(data => {
          const qcm = data.data['qcm'];
          this.questions = JSON.parse(qcm.questions).map((q, idx) => {
            const question = this.createQuestion(q);
            question.num = idx;
            return question;
          });
          //console.log(this.questions);
          this.shuffleQuestions();
          //console.log(this.questions);
          this.nbr_questions = this.questions.length;
          this.id = +qcm.id;
          this.rememberActiveQcm();
          this.classe = qcm.classe;
          this.titre = qcm.titre;
          this.description = qcm.description;
          this.rep_array = this.questions
            .map(question => {
              if (question.is_single) {
                return "";
              }
              return [];
            });
          this.eleves = data.data['eleves'];
          this.num_question = 0;
          this._nbr_questions_vides = 0;
          this.errors = [];
          this.error_message = "";
          this.is_sent = false;
          this.is_success = false;
          this.is_submitting = false;
          this.showNameErrors = false;
          this.nom_prenom = "";
          this.nom_prenom1 = "";
          this.nbre_eleves = '1';
          this.loaded = true;
          this.restoreDraft();
          this.loading = false;
          this.rendered = true;
        })
        .catch(error => {
          this.loaded = false;
          this.loading = false;
          this.is_sent = false;
          this.is_success = false;
          this.error_message = "Impossible de charger ce QCM. Vérifiez le numéro et votre connexion, puis réessayez.";
          this.errors = [error.message || "Une erreur réseau est survenue."];
        });
    },
    createQuestion: function (question) {
      return {
        num: +question.num || -1,
        enonce: question.enonce || "",
        is_single: !!question.is_single,
        propositions: question.propositions.slice() || []
      };
    },
    shuffleQuestions: function () {
      const n = this.questions.length;
      for (let i = n - 1; i >= n / 2; i--) {
        const j = Math.floor(Math.random() * (n + 1) / 2);
        const q1 = this.questions[i];
        const q2 = this.questions[j];
        this.questions[i] = q2;
        this.questions[j] = q1;
      }
      for (let question of this.questions) {
        this.shuffleProspositions(question);
      }
    },
    shuffleProspositions: function (question) {
      question.propositions = question.propositions.map((prop, idx) => {
        return {
          propNum: idx,
          proposition: prop
        };
      });
      const n = question.propositions.length;
      for (let i = n - 1; i >= n / 2; i--) {
        const j = Math.floor(Math.random() * (n + 1) / 2);
        const q1 = question.propositions[i];
        const q2 = question.propositions[j];
        question.propositions[i] = q2;
        question.propositions[j] = q1;
      }
    }
  }
});
