const assert = require('node:assert/strict');

const history = { replacedUrl: '' };
global.window = {
  location: {
    pathname: '/QCMs/admin.php',
    search: '?op=gestion_qcms',
    hash: ''
  },
  history: {
    replaceState(state, title, url) {
      history.replacedUrl = url;
      const hashIndex = url.indexOf('#');
      window.location.hash = hashIndex < 0 ? '' : url.substring(hashIndex);
    }
  }
};

require('../resources/apps/action-fragments.js');

const firstEdit = window.markActionFragment('qcms', 'edit', 42, '2 TI');
const repeatedEdit = window.markActionFragment('qcms', 'edit', 42, '2 TI');
const deleteAction = window.markActionFragment('qcms', 'delete', 42, '2 TI');

assert.notEqual(firstEdit, repeatedEdit);
assert.notEqual(firstEdit, deleteAction);
assert.match(firstEdit, /^#action\/qcms\/edit\/[a-z0-9]+-[a-z0-9]+\/42\/2%20TI$/);
assert.equal(history.replacedUrl, '/QCMs/admin.php?op=gestion_qcms' + deleteAction);
assert.equal(window.location.hash, deleteAction);

console.log('Tests des fragments d’action réussis.');