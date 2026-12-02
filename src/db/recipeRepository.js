'use strict';
const { escapeLike } = require('../validation');

function toRecipe(r) {
  return {
    id: r.id,
    title: r.title,
    ingredients: r.ingredients,
    instructions: r.instructions,
    prepTime: r.prep_time,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function createRepository(db) {
  const listAll = db.prepare('SELECT * FROM recipes ORDER BY created_at DESC, id DESC');
  const search = db.prepare(
    "SELECT * FROM recipes WHERE title LIKE @p ESCAPE '\\' OR ingredients LIKE @p ESCAPE '\\' ORDER BY created_at DESC, id DESC"
  );
  const getOne = db.prepare('SELECT * FROM recipes WHERE id = ?');
  const insert = db.prepare(
    'INSERT INTO recipes (title, ingredients, instructions, prep_time) VALUES (@title, @ingredients, @instructions, @prepTime)'
  );
  const upd = db.prepare(
    "UPDATE recipes SET title=@title, ingredients=@ingredients, instructions=@instructions, prep_time=@prepTime, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=@id"
  );
  const del = db.prepare('DELETE FROM recipes WHERE id = ?');

  return {
    list(q) {
      const rows = q ? search.all({ p: '%' + escapeLike(q) + '%' }) : listAll.all();
      return rows.map(toRecipe);
    },
    get(id) {
      const r = getOne.get(Number(id));
      return r ? toRecipe(r) : null;
    },
    create(v) {
      const info = insert.run(v);
      return this.get(info.lastInsertRowid);
    },
    update(id, v) {
      const info = upd.run({ ...v, id: Number(id) });
      if (info.changes === 0) return null;
      return this.get(id);
    },
    remove(id) {
      return del.run(Number(id)).changes > 0;
    },
  };
}

module.exports = { createRepository };
