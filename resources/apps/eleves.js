const app = new Vue({
  el: '#liste-eleves',
  data: {
    mode: 'liste',
    classes: [],
    myCurClasse: -1,
    eleves: [],
    selectedEleve: {},
    selectedEleveIdx: -1,
    selectedClasse: "",
    selectedEleves: "",
    multipleEleves: false,
    listeNomsEleves: ""
  },
  computed: {
    curClasse: {
      get: function () { return this.myCurClasse; },
      set: function (value) {
        this.myCurClasse = +value;
        if (this.myCurClasse >= 0 && this.myCurClasse < this.classes.length) {
          this.markElevesAction('select-class', this.classes[this.myCurClasse]);
          this.fetchEleves(this.classes[this.myCurClasse]);
        }
      }
    },
    currentSelectedClass: function () {
      if (this.myCurClasse >= 0 && this.myCurClasse < this.classes.length) {
        return this.classes[this.myCurClasse];
      }
      return "";
    }
  },
  mounted: function () {
    this.fetchClasses();
  },
  methods: {
    markElevesAction: function (action) {
      return window.markActionFragment.apply(window, ['eleves', action].concat(Array.prototype.slice.call(arguments, 1)));
    },
    fetchClasses: function () {
      return fetch(`adminindex.php?op=classes`)
        .then(response => response.json())
        .then(data => {
          if (data['isok']) {
            this.classes = data['classes'];
          }
        });
    },
    fetchEleves: function (classe) {
      return fetch(`adminindex.php?op=eleves&classe=${classe}`)
        .then(response => response.json())
        .then(data => {
          if (data['isok']) {
            this.eleves = data['eleves'];
          }
        });
    },
    postEleve: function (eleveObj, op) {
      const data = new FormData();
      data.append("id", eleveObj.id);
      data.append("classe", eleveObj.classe);
      data.append("nom_prenom", eleveObj.nom_prenom);
      data.append("op", op);
      data.append("csrf_token", window.QCM_CSRF_TOKEN || "");
      return fetch(`adminindex.php`, {
        method: 'post',
        body: data,
      })
        .then(response => response.json())
        .then(data => {
          if (data['isok']) {
            if (op == 'insertEleve') {
              eleveObj.id = data.id;
            }
            return eleveObj;
          }
          return null;
        });
    },
    removeEleve: function (eleveObj) {
      const data = new FormData();
      data.append("id", eleveObj.id);
      data.append("op", "deleteEleve");
      data.append("csrf_token", window.QCM_CSRF_TOKEN || "");
      return fetch(`adminindex.php`, {
        method: 'post',
        body: data,
      })
        .then(response => response.json())
        .then(data => {
          if (data['isok']) {
            return eleveObj.id;
          }
          return -1;
        });
    },
    insertClasse: function (classe, eleves) {
      const data = new FormData();
      data.append("classe", classe);
      data.append("eleves", eleves);
      data.append("op", "insertClasse");
      data.append("csrf_token", window.QCM_CSRF_TOKEN || "");
      return fetch(`adminindex.php`, {
        method: 'post',
        body: data,
      })
        .then(response => response.json())
        .then(data => {
          if (data['isok']) {
            const ids = data.ids;
            const elevesNames = eleves.split('\n');
            const elevesArr = ids.map((id, idx) => {
              return {
                id: +id,
                classe: classe,
                nom_prenom: elevesNames[idx]
              };
            });
            return elevesArr;
          }
          return [];
        });
    },
    createNewEleve: function (eleve) {
      return {
        id: +eleve.id || -1,
        classe: eleve.classe || "",
        nom_prenom: eleve.nom_prenom || ""
      };
    },
    onEditEleve: function (idxEleve) {
      this.markElevesAction('edit', this.eleves[idxEleve].id, this.eleves[idxEleve].classe);
      this.selectedEleve = this.createNewEleve(this.eleves[idxEleve]);
      this.selectedEleveIdx = idxEleve;
      this.mode = "editEleve";
    },
    onApplyEdit: function () {
      this.markElevesAction('save-edit', this.selectedEleve.id, this.selectedEleve.classe);
      this.postEleve(this.selectedEleve, "updateEleve")
        .then(eleObj => {
          this.eleves[this.selectedEleveIdx] = eleObj;
          this.onCancelEdit(false)
        });
    },
    onCancelEdit: function (recordAction) {
      if (recordAction !== false) {
        this.markElevesAction('cancel-edit', this.selectedEleve.id || '', this.selectedEleve.classe || this.currentSelectedClass);
      }
      this.mode = 'liste';
    },
    onNewEleve: function () {
      this.markElevesAction('new', this.currentSelectedClass);
      this.selectedEleve = this.createNewEleve({
        classe: this.currentSelectedClass
      });
      this.listeNomsEleves = "";
      this.mode = "newEleve";
    },
    onApplyInsert: function () {
      this.markElevesAction('add', this.selectedEleve.classe, this.multipleEleves ? 'multiple' : 'single');
      if (!this.multipleEleves) {
        // Ajouter un seul élève
        this.postEleve(this.selectedEleve, "insertEleve")
          .then(eleObj => {
            this.eleves.push(eleObj);
            this.onCancelEdit(false)
          });
      } else {
        const eleves = this.listeNomsEleves.split("\n");
        Promise.all(
          eleves.map(nomEleve => {
            const newEleve = this.createNewEleve({
              classe: this.currentSelectedClass,
              nom_prenom: nomEleve.trim()
            });
            return this.postEleve(newEleve, "insertEleve");
          })
        ).then(obj => {
          if (Array.isArray(obj)) {
            obj.forEach(eleve => this.eleves.push(eleve));
          }
          this.onCancelEdit(false)
        });
      }
    },
    onDeleteEleve: function (idxEleve) {
      this.markElevesAction('request-delete', this.eleves[idxEleve].id, this.eleves[idxEleve].classe);
      this.selectedEleve = this.eleves[idxEleve];
      this.selectedEleveIdx = idxEleve;
      this.mode = "deleteEleve";
    },
    onApplyDelete: function () {
      this.markElevesAction('confirm-delete', this.selectedEleve.id, this.selectedEleve.classe);
      if (!confirm("Ceci est un dernier avertissement. Voulez-vous supprimer définitivement cet élève ?")) {
        return;
      }
      this.removeEleve(this.selectedEleve)
        .then(id => {
          this.eleves.splice(this.selectedEleveIdx, 1);
          this.onCancelEdit(false)
        });
    },
    onNewClasse: function () {
      this.markElevesAction('new-class', this.currentSelectedClass);
      this.selectedClasse = this.currentSelectedClass;
      this.selectedEleves = "";
      this.mode = 'newClasse';
    },
    onApplyInsertClasse: function () {
      this.markElevesAction('add-class', this.selectedClasse);
      this.insertClasse(this.selectedClasse, this.selectedEleves)
        .then(elevesArr => {
          elevesArr.forEach(eleve => this.eleves.push(eleve));
          this.onCancelInsertClasse(false);
        });
    },
    onCancelInsertClasse: function (recordAction) {
      if (recordAction !== false) {
        this.markElevesAction('cancel-new-class', this.selectedClasse);
      }
      this.mode = 'liste';
    }
  }
});