const assert = require('node:assert/strict');

let applicationOptions;
class VueStub {
  constructor(options) {
    applicationOptions = options;
  }

  static component() {}
}

global.Vue = VueStub;
global.window = {
  location: {
    pathname: '/QCMs/admin.php',
    search: '?op=gestion_qcms',
    hash: '#classe_2TI'
  },
  history: {
    replaceState(state, title, url) {
      const hashIndex = url.indexOf('#');
      window.location.hash = hashIndex < 0 ? '' : url.substring(hashIndex);
    }
  }
};

require('../resources/apps/action-fragments.js');
require('../resources/apps/qcms.js');

const app = Object.assign({}, applicationOptions.data, applicationOptions.methods);
app.classes = ['2TI', '2TQ', '2 TI'];
app.classesLoaded = true;
app.fetches = [];
app.fetchQcmbyClasse = function (classe) {
  this.fetches.push(classe);
  return Promise.resolve();
};
app.showError = function (error) {
  throw error;
};

assert.equal(app.classBookmark('2TI'), '/QCMs/admin.php?op=gestion_qcms#classe_2TI');
assert.equal(app.classBookmark('2 TI'), '/QCMs/admin.php?op=gestion_qcms#classe_2%20TI');

app.applyLocationHash();
assert.equal(app.selectedClasse, '2TI');
assert.equal(!!app.showClassSelector, false);
assert.deepEqual(app.fetches, ['2TI']);
const previewAction = app.markQcmAction('preview', 42);
const duplicateAction = app.markQcmAction('duplicate', 42);
assert.notEqual(previewAction, duplicateAction);
assert.match(previewAction, /^#action\/qcms\/preview\//);

window.location.hash = '#classe_2%20TI';
app.applyLocationHash();
assert.equal(app.selectedClasse, '2 TI');
assert.deepEqual(app.fetches, ['2TI', '2 TI']);

app.selectClasse('2TQ');
assert.equal(window.location.hash, '#classe_2TQ');
assert.equal(app.selectedClasse, '2TQ');
assert.deepEqual(app.fetches, ['2TI', '2 TI', '2TQ']);

window.location.hash = '';
app.applyLocationHash();
assert.equal(app.selectedClasse, '');
assert.equal(!!app.showClassSelector, false);

window.location.hash = '#classe_inconnue';
app.applyLocationHash();
assert.equal(!!app.showClassSelector, false);
assert.match(app.errorMessage, /classe inconnue/);

window.history = {
  replacedUrl: '',
  replaceState(state, title, url) {
    this.replacedUrl = url;
    const hashIndex = url.indexOf('#');
    window.location.hash = hashIndex < 0 ? '' : url.substring(hashIndex);
  }
};
global.confirm = () => false;
app.selectedClasse = '2TQ';
app.mode = 'editQcm';
app.selectedQcm = { titre: 'Brouillon' };
app.editSnapshot = '{}';
window.location.hash = '#classe_2TI';
app.applyLocationHash();
assert.equal(app.selectedClasse, '2TQ');
assert.equal(app.mode, 'editQcm');
assert.equal(window.location.hash, '#classe_2TQ');

global.confirm = () => true;
window.location.hash = '#classe_2TI';
app.applyLocationHash();
assert.equal(app.selectedClasse, '2TI');
assert.equal(app.mode, 'liste');

console.log('Tests des signets de classes réussis.');