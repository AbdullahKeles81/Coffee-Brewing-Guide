-- Persist selected active recipe per brewer method inside vaults
ALTER TABLE vaults ADD COLUMN selected_recipes_json TEXT NOT NULL DEFAULT '{}';
