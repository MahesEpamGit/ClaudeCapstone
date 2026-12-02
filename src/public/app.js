(function () {
  'use strict';

  var PREP_MSG = 'Prep time must be a whole number of minutes (0 to 100000)';
  var DEBOUNCE_MS = 250;

  function init() {
    var $ = function (id) { return document.getElementById(id); };
    var listView = $('list-view');
    var detailView = $('detail-view');
    var formView = $('form-view');
    var listEl = $('recipe-list');
    var emptyEl = $('empty');
    var listErrorEl = $('list-error');
    var searchEl = $('search');
    var form = $('recipe-form');
    var editingId = null;
    var requestId = 0;
    var debounceTimer = null;
    var fieldNames = ['title', 'ingredients', 'instructions', 'prepTime'];

    function showView(name) {
      listView.hidden = name !== 'list';
      detailView.hidden = name !== 'detail';
      formView.hidden = name !== 'form';
    }

    function api(method, url, body) {
      var opts = { method: method, headers: {} };
      if (body !== undefined) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
      }
      return fetch(url, opts).then(function (res) {
        if (res.status === 204) return { ok: true, status: 204, data: null };
        return res.json().then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        }, function () {
          return { ok: res.ok, status: res.status, data: null };
        });
      });
    }

    function button(text, cls, handler) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      if (cls) b.className = cls;
      b.addEventListener('click', handler);
      return b;
    }

    function renderList(recipes, term) {
      listEl.textContent = '';
      listErrorEl.hidden = true;
      if (recipes.length === 0) {
        emptyEl.textContent = term ? 'No recipes match your search.' : 'No recipes yet. Add your first one.';
        emptyEl.hidden = false;
        return;
      }
      emptyEl.hidden = true;
      recipes.forEach(function (r) {
        var li = document.createElement('li');
        li.className = 'recipe-card';
        var h = document.createElement('h2');
        h.textContent = r.title;
        var p = document.createElement('p');
        p.textContent = r.prepTime + ' min';
        var actions = document.createElement('div');
        actions.className = 'actions';
        actions.appendChild(button('View', '', function () { openDetail(r.id); }));
        actions.appendChild(button('Edit', 'secondary', function () { openForm(r); }));
        actions.appendChild(button('Delete', 'danger', function () { deleteRecipe(r.id); }));
        li.appendChild(h);
        li.appendChild(p);
        li.appendChild(actions);
        listEl.appendChild(li);
      });
    }

    function loadList() {
      var term = searchEl.value.trim();
      var id = ++requestId;
      var url = '/api/recipes' + (term ? '?q=' + encodeURIComponent(term) : '');
      return api('GET', url).then(function (r) {
        if (id !== requestId) return;
        if (!r.ok) {
          listEl.textContent = '';
          emptyEl.hidden = true;
          listErrorEl.textContent = (r.data && r.data.error && r.data.error.message) || 'Could not load recipes.';
          listErrorEl.hidden = false;
          return;
        }
        renderList(r.data, term);
      }, function () {
        if (id !== requestId) return;
        listErrorEl.textContent = 'Could not load recipes.';
        listErrorEl.hidden = false;
      });
    }

    function openDetail(id) {
      return api('GET', '/api/recipes/' + id).then(function (r) {
        if (!r.ok) { showView('list'); return loadList(); }
        var rec = r.data;
        $('detail-title').textContent = rec.title;
        $('detail-time').textContent = 'Prep time: ' + rec.prepTime + ' min';
        $('detail-ingredients').textContent = rec.ingredients;
        $('detail-instructions').textContent = rec.instructions;
        showView('detail');
      });
    }

    function clearErrors() {
      fieldNames.concat(['form']).forEach(function (n) { $('err-' + n).textContent = ''; });
    }

    function openForm(rec) {
      clearErrors();
      editingId = rec ? rec.id : null;
      $('form-heading').textContent = rec ? 'Edit recipe' : 'Add recipe';
      $('f-title').value = rec ? rec.title : '';
      $('f-ingredients').value = rec ? rec.ingredients : '';
      $('f-instructions').value = rec ? rec.instructions : '';
      $('f-prepTime').value = rec ? String(rec.prepTime) : '';
      showView('form');
      $('f-title').focus();
    }

    function clientValidate(v) {
      var errs = {};
      if (!v.title.trim()) errs.title = 'Title is required';
      else if (v.title.trim().length > 200) errs.title = 'Title must be at most 200 characters';
      if (!v.ingredients.trim()) errs.ingredients = 'Ingredients is required';
      if (!v.instructions.trim()) errs.instructions = 'Instructions is required';
      if (!/^\d+$/.test(v.prepTime) || Number(v.prepTime) > 100000) errs.prepTime = PREP_MSG;
      return errs;
    }

    function showErrors(errs) {
      Object.keys(errs).forEach(function (k) {
        var el = $('err-' + k) || $('err-form');
        el.textContent = errs[k];
      });
    }

    function onSubmit(ev) {
      ev.preventDefault();
      clearErrors();
      var v = {
        title: $('f-title').value,
        ingredients: $('f-ingredients').value,
        instructions: $('f-instructions').value,
        prepTime: $('f-prepTime').value.trim()
      };
      var errs = clientValidate(v);
      if (Object.keys(errs).length) { showErrors(errs); return; }
      var payload = {
        title: v.title, ingredients: v.ingredients, instructions: v.instructions,
        prepTime: Number(v.prepTime)
      };
      var req = editingId === null
        ? api('POST', '/api/recipes', payload)
        : api('PUT', '/api/recipes/' + editingId, payload);
      return req.then(function (r) {
        if (r.ok) { showView('list'); return loadList(); }
        var e = r.data && r.data.error;
        if (e && e.fields) showErrors(e.fields);
        else $('err-form').textContent = (e && e.message) || 'Could not save recipe.';
      }, function () {
        $('err-form').textContent = 'Could not save recipe.';
      });
    }

    function deleteRecipe(id) {
      if (!window.confirm('Delete this recipe?')) return;
      return api('DELETE', '/api/recipes/' + id).then(function () { return loadList(); });
    }

    searchEl.addEventListener('input', function () {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(loadList, DEBOUNCE_MS);
    });
    $('add-btn').addEventListener('click', function () { openForm(null); });
    $('cancel-btn').addEventListener('click', function () { showView('list'); });
    $('detail-back').addEventListener('click', function () { showView('list'); });
    form.addEventListener('submit', onSubmit);

    showView('list');
    loadList();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
