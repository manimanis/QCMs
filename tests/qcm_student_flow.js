const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

let applicationOptions;
let requestData;
let downloadCount = 0;
let alerts = 0;
let lastAlert = '';
let focusedInput = '';
let focusedDialogHeading = '';
let dialogActionFocusCount = 0;
let networkFailure = false;
let confirmResult = true;
let qcmPayload;
let lastLoadedQcmUrl = '';
const actionFragmentCalls = [];
const sessionStorageValues = new Map();

class VueStub {
  constructor(options) {
    applicationOptions = options;
    Object.assign(this, options.data);
    Object.entries(options.methods).forEach(([name, method]) => {
      this[name] = method.bind(this);
    });
    Object.entries(options.computed).forEach(([name, getter]) => {
      Object.defineProperty(this, name, { get: () => getter.call(this) });
    });
    this.$nextTick = callback => callback();
  }
}

class FormDataStub {
  constructor() {
    this.values = {};
  }

  append(name, value) {
    this.values[name] = value;
  }
}

const context = {
  Vue: VueStub,
  FormData: FormDataStub,
  URLSearchParams,
  document: {
    location: { search: '', hash: '' },
    getElementById(id) {
      return {
        setAttribute() {},
        click() { downloadCount++; },
        focus() {
          if (id === 'qcm-name-dialog-title') {
            focusedDialogHeading = id;
          } else {
            focusedInput = id;
          }
        }
      };
    },
    querySelector() {
      return { focus() { dialogActionFocusCount++; } };
    }
  },
  sessionStorage: {
    getItem(key) { return sessionStorageValues.has(key) ? sessionStorageValues.get(key) : null; },
    setItem(key, value) { sessionStorageValues.set(key, value); },
    removeItem(key) { sessionStorageValues.delete(key); }
  },
  window: {
    markActionFragment(...args) {
      actionFragmentCalls.push(args);
      context.document.location.hash = '#action/' + args.join('/');
    },
    confirm() { return confirmResult; },
    alert(message) {
      alerts++;
      lastAlert = message;
    }
  },
  alert() { alerts++; },
  fetch(url, options) {
    if (url.startsWith('getqcmcontent.php')) {
      lastLoadedQcmUrl = url;
      return Promise.resolve({ ok: true, json: () => Promise.resolve(qcmPayload) });
    }
    requestData = options.body.values;
    if (networkFailure) {
      return Promise.reject(new Error('Connexion interrompue'));
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ isok: true })
    });
  },
  Math,
  Date,
  JSON,
  encodeURIComponent
};

const source = fs.readFileSync(require.resolve('../resources/apps/qcm.js'), 'utf8');
vm.runInNewContext(source + '\nglobalThis.qcmApp = app;', context);
const app = context.qcmApp;
app.id = 42;
app.questions = [{ num: 0, is_single: true, propositions: [{ propNum: 0 }, { propNum: 1 }] }];
app.rep_array = ['1A'];
app.nbr_questions = 1;
app.loaded = true;
app.nom_prenom = 'Alice Dupont';
app.nom_prenom1 = '';
app.nbre_eleves = '1';

async function run() {
  assert.equal(app.isQuestionAnswered(0), true);
  assert.equal(app.isQuestionAnswered(1), false);
  assert.equal(app.isAnswerSelected(0, { propNum: 0 }), true);
  assert.equal(app.isAnswerSelected(0, { propNum: 1 }), false);
  app.questions = [{ num: 0, is_single: false, propositions: [{ propNum: 0 }, { propNum: 1 }] }];
  app.rep_array = [['1A', '1B']];
  assert.equal(app.isQuestionAnswered(0), true);
  assert.equal(app.isAnswerSelected(0, { propNum: 1 }), true);
  app.questions = [{ num: 0, is_single: true, propositions: [{ propNum: 0 }, { propNum: 1 }] }];
  app.rep_array = ['1A'];
  await app.submitAnswers();
  assert.equal(requestData.nom_prenom, 'Alice Dupont');
  assert.equal(app.is_success, true);
  assert.equal(app.loaded, false);
  assert.equal(app.id, '');
  assert.equal(app.questions.length, 0);
  assert.equal(app.rep_array.length, 0);
  assert.equal(app.nom_prenom, '');
  assert.equal(app.is_sent, true);
  assert.match(app.error_message, /envoyée/);

  app.id = 42;
  app.questions = [{ num: 0, is_single: true, propositions: [{ propNum: 0 }, { propNum: 1 }] }];
  app.rep_array = ['1A'];
  app.nbr_questions = 1;
  app.loaded = true;
  app.nom_prenom = ' ';
  app.rep_array = [''];
  const requestsBeforeMissingName = requestData;
  await app.submitAnswers();
  assert.equal(requestData, requestsBeforeMissingName);
  assert.equal(app.nameDialogOpen, true);
  assert.equal(lastAlert, '');
  assert.equal(focusedDialogHeading, 'qcm-name-dialog-title');
  let tabPrevented = false;
  app.trapNameDialogFocus({ key: 'Tab', preventDefault() { tabPrevented = true; } });
  assert.equal(tabPrevented, true);
  assert.equal(dialogActionFocusCount, 1);
  app.rep_array = ['1A'];
  app.focusStudentNameInput();
  assert.equal(app.nameDialogOpen, false);
  assert.equal(focusedInput, 'nom_prenom');

  app.nbre_eleves = '2';
  app.nom_prenom = 'Alice Dupont';
  app.nom_prenom1 = '';
  app.rep_array = ['1A'];
  const requestsBeforeInvalidSubmit = requestData;
  await app.submitAnswers();
  assert.equal(requestData, requestsBeforeInvalidSubmit);
  assert.match(app.studentNameError, /deuxième élève/i);
  assert.equal(app.showNameErrors, true);
  assert.equal(app.nameDialogOpen, true);
  assert.equal(lastAlert, '');
  app.focusStudentNameInput();
  assert.equal(focusedInput, 'nom_prenom1');

  app.nom_prenom1 = 'alice dupont';
  const requestsBeforeDuplicateName = requestData;
  await app.submitAnswers();
  assert.equal(requestData, requestsBeforeDuplicateName);
  assert.match(app.studentNameError, /noms différents/i);
  assert.equal(app.nameDialogOpen, true);
  app.focusStudentNameInput();

  app.nom_prenom1 = 'Bob Martin';
  app.rep_array = ['1A'];
  await app.submitAnswers();
  assert.equal(requestData.nom_prenom, 'Alice Dupont - Bob Martin');
  assert.equal(app.is_success, true);
  assert.equal(app.loaded, false);

  app.id = 42;
  app.questions = [{ num: 0, is_single: true, propositions: [{ propNum: 0 }, { propNum: 1 }] }];
  app.rep_array = ['1A'];
  app.nbr_questions = 1;
  app.loaded = true;

  networkFailure = true;
  app.nom_prenom = 'Alice Dupont';
  app.nom_prenom1 = 'Bob Martin';
  app.rep_array = ['1A'];
  await app.submitAnswers();
  assert.match(app.error_message, /n'a pas été envoyée/);
  assert.equal(app.errors[0], 'Connexion interrompue');
  assert.equal(app.is_success, false);
  assert.equal(downloadCount, 1);
  assert.equal(alerts, 0);

  qcmPayload = {
    isok: true,
    data: {
      qcm: {
        id: 6,
        classe: '2TI',
        titre: 'QCM de reprise',
        description: '',
        questions: JSON.stringify([
          { enonce: 'Question A', is_single: true, propositions: ['A1', 'A2'] },
          { enonce: 'Question B', is_single: false, propositions: ['B1', 'B2', 'B3'] }
        ])
      },
      eleves: []
    }
  };
  const firstAttempt = new VueStub(applicationOptions);
  await firstAttempt.loadQcmContent(6);
  firstAttempt.nbre_eleves = '2';
  firstAttempt.nom_prenom = 'Alice Dupont';
  firstAttempt.nom_prenom1 = 'Bob Martin';
  firstAttempt.oneByOne = false;
  firstAttempt.rep_array = firstAttempt.questions.map(question => {
    const answer = (question.num + 1) + String.fromCharCode(question.propositions[0].propNum + 65);
    return question.is_single ? answer : [answer];
  });
  firstAttempt.num_question = 1;
  firstAttempt.saveDraft();
  assert.equal(sessionStorageValues.get('qcm-active-attempt'), '6');

  sessionStorageValues.delete('qcm-active-attempt');
  context.document.location.hash = '#action/qcm/load/my2r32e7-1/6';
  const fragmentBeforeRefresh = context.document.location.hash;
  const actionCountBeforeRefresh = actionFragmentCalls.length;
  const refreshedAttempt = new VueStub(applicationOptions);
  await applicationOptions.mounted.call(refreshedAttempt);
  assert.equal(refreshedAttempt.loaded, true);
  assert.equal(lastLoadedQcmUrl, 'getqcmcontent.php?qcm_id=6');
  assert.equal(context.document.location.hash, fragmentBeforeRefresh);
  assert.equal(actionFragmentCalls.length, actionCountBeforeRefresh);
  assert.deepEqual(JSON.parse(JSON.stringify(refreshedAttempt.questions.map(question => question.num))),
    JSON.parse(JSON.stringify(firstAttempt.questions.map(question => question.num))));
  assert.deepEqual(JSON.parse(JSON.stringify(refreshedAttempt.questions.map(question => question.propositions.map(prop => prop.propNum)))),
    JSON.parse(JSON.stringify(firstAttempt.questions.map(question => question.propositions.map(prop => prop.propNum)))));
  assert.deepEqual(JSON.parse(JSON.stringify(refreshedAttempt.rep_array)), JSON.parse(JSON.stringify(firstAttempt.rep_array)));
  assert.equal(refreshedAttempt.nom_prenom, 'Alice Dupont');
  assert.equal(refreshedAttempt.nom_prenom1, 'Bob Martin');
  assert.equal(refreshedAttempt.nbre_eleves, '2');
  assert.equal(refreshedAttempt.oneByOne, false);
  assert.equal(refreshedAttempt.num_question, 1);
  assert.equal(refreshedAttempt.attemptResumed, true);
  networkFailure = false;
  await refreshedAttempt.submitAnswers();
  assert.equal(refreshedAttempt.is_success, true);
  assert.equal(refreshedAttempt.loaded, false);
  assert.equal(refreshedAttempt.id, '');
  assert.deepEqual(JSON.parse(JSON.stringify(refreshedAttempt.questions)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(refreshedAttempt.rep_array)), []);
  assert.equal(sessionStorageValues.has('qcm-attempt-6'), false);
  assert.equal(sessionStorageValues.has('qcm-active-attempt'), false);

  firstAttempt.saveDraft();
  const updatedQuestions = JSON.parse(qcmPayload.data.qcm.questions);
  updatedQuestions[0].enonce = 'Question modifiée';
  qcmPayload.data.qcm.questions = JSON.stringify(updatedQuestions);
  const changedQcmAttempt = new VueStub(applicationOptions);
  await changedQcmAttempt.loadQcmContent(6);
  assert.equal(changedQcmAttempt.attemptResumed, false);
  assert.equal(changedQcmAttempt.nom_prenom, '');
  assert.equal(sessionStorageValues.has('qcm-attempt-6'), false);

  qcmPayload.data.qcm.questions = JSON.stringify([
    { enonce: 'Question A', is_single: true, propositions: ['A1', 'A2'] },
    { enonce: 'Question B', is_single: true, propositions: ['B1', 'B2'] },
    { enonce: 'Question C', is_single: false, propositions: ['C1', 'C2', 'C3'] }
  ]);
  const questionFlow = new VueStub(applicationOptions);
  await questionFlow.loadQcmContent(6);
  questionFlow.oneByOne = true;
  const firstSingleIndex = questionFlow.questions.findIndex(question => question.is_single);
  questionFlow.num_question = firstSingleIndex;
  const firstQuestion = questionFlow.questions[firstSingleIndex];
  questionFlow.rep_array[firstSingleIndex] = String(firstQuestion.num + 1) + 'A';
  questionFlow.onAnswerChanged(firstQuestion.num + 1, 'A', firstSingleIndex);
  assert.equal(questionFlow.num_question, firstSingleIndex + 1);

  const multiChoiceIndex = questionFlow.questions.findIndex(question => !question.is_single);
  questionFlow.num_question = multiChoiceIndex;
  const multiChoiceQuestion = questionFlow.questions[multiChoiceIndex];
  questionFlow.rep_array[multiChoiceIndex] = [String(multiChoiceQuestion.num + 1) + 'A'];
  questionFlow.onAnswerChanged(multiChoiceQuestion.num + 1, 'A', multiChoiceIndex);
  assert.equal(questionFlow.num_question, multiChoiceIndex);

  questionFlow.saveDraft();
  const draftKey = questionFlow.getDraftKey();
  const savedDraft = sessionStorageValues.get(draftKey);
  const savedActiveQcm = sessionStorageValues.get('qcm-active-attempt');
  confirmResult = false;
  const actionCountBeforeCanceledAbandon = actionFragmentCalls.length;
  questionFlow.abandonQcm();
  assert.equal(questionFlow.loaded, true);
  assert.equal(sessionStorageValues.get(draftKey), savedDraft);
  assert.equal(sessionStorageValues.get('qcm-active-attempt'), savedActiveQcm);
  assert.equal(actionFragmentCalls.length, actionCountBeforeCanceledAbandon);

  confirmResult = true;
  questionFlow.abandonQcm();
  assert.equal(questionFlow.loaded, false);
  assert.equal(questionFlow.questions.length, 0);
  assert.equal(sessionStorageValues.has(draftKey), false);
  assert.equal(sessionStorageValues.has('qcm-active-attempt'), false);
  assert.deepEqual(actionFragmentCalls.at(-1), ['qcm', 'abandon', 6]);

  assert.ok(applicationOptions);
  console.log('Tests du parcours de soumission QCM réussis.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});