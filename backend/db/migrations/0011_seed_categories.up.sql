-- 0011_seed_categories: starter physical-goods taxonomy (T6).
--
-- STATUS: SEED / DEMO TAXONOMY. These rows are admin-editable reference data,
-- not committed product decisions — labels may be renamed and the tree
-- restructured via the admin category endpoints (admin.catalogue_manage).
-- All categories are physical-goods only (DEC-0003): is_physical_goods=true,
-- allows_services=false. Services are out of scope.
--
-- Top-level categories mirror SRS §3.4. A few branches carry subcategories;
-- attribute definitions are seeded for representative categories and are
-- inherited by descendants (nearest definition wins on key conflicts).

-- ---------------------------------------------------------------------------
-- Top-level categories
-- ---------------------------------------------------------------------------
INSERT INTO categories (slug, names, sort_order, is_physical_goods, allows_services)
SELECT v.slug, v.names::jsonb, v.sort_order, true, false
FROM (VALUES
  ('electronics',        '{"en":"Electronics","fr":"Électronique"}',              10),
  ('phones',             '{"en":"Phones","fr":"Téléphones"}',                     20),
  ('clothing',           '{"en":"Clothing","fr":"Vêtements"}',                    30),
  ('footwear',           '{"en":"Footwear","fr":"Chaussures"}',                   40),
  ('accessories',        '{"en":"Accessories","fr":"Accessoires"}',               50),
  ('groceries',          '{"en":"Groceries","fr":"Épicerie"}',                    60),
  ('packaged-food',      '{"en":"Packaged Food","fr":"Aliments emballés"}',       70),
  ('furniture',          '{"en":"Furniture","fr":"Meubles"}',                     80),
  ('household',          '{"en":"Household","fr":"Articles ménagers"}',           90),
  ('personal-care',      '{"en":"Personal Care","fr":"Soins personnels"}',      100),
  ('agricultural',       '{"en":"Agricultural Products","fr":"Produits agricoles"}', 110),
  ('beauty',             '{"en":"Beauty","fr":"Beauté"}',                        120)
) AS v(slug, names, sort_order)
ON CONFLICT (slug) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Subcategories (parent resolved by slug; skipped when parent missing)
-- ---------------------------------------------------------------------------
INSERT INTO categories (slug, names, parent_id, sort_order, is_physical_goods, allows_services)
SELECT v.slug, v.names::jsonb, p.id, v.sort_order, true, false
FROM (VALUES
  ('computers',            '{"en":"Computers","fr":"Informatique"}',                          'electronics',   11),
  ('audio',                '{"en":"Audio","fr":"Audio"}',                                      'electronics',   12),
  ('cameras',              '{"en":"Cameras","fr":"Appareils photo"}',                          'electronics',   13),
  ('smartphones',          '{"en":"Smartphones","fr":"Téléphones intelligents"}',             'phones',        21),
  ('feature-phones',       '{"en":"Feature Phones","fr":"Téléphones basiques"}',               'phones',        22),
  ('phone-accessories',    '{"en":"Phone Accessories","fr":"Accessoires téléphone"}',         'phones',        23),
  ('menswear',             '{"en":"Men''s Wear","fr":"Habillement homme"}',                   'clothing',      31),
  ('womenswear',           '{"en":"Women''s Wear","fr":"Habillement femme"}',                 'clothing',      32),
  ('kidswear',             '{"en":"Kids'' Wear","fr":"Habillement enfant"}',                  'clothing',      33),
  ('bags',                 '{"en":"Bags","fr":"Sacs et bagages"}',                             'accessories',   51),
  ('jewelry',              '{"en":"Jewelry","fr":"Bijoux"}',                                   'accessories',   52),
  ('watches',              '{"en":"Watches","fr":"Montres"}',                                  'accessories',   53),
  ('pantry-staples',       '{"en":"Pantry Staples","fr":"Denrées de base"}',                    'groceries',     61),
  ('beverages',            '{"en":"Beverages","fr":"Boissons"}',                                'groceries',     62),
  ('dairy-eggs',           '{"en":"Dairy & Eggs","fr":"Produits laitiers et œufs"}',            'groceries',     63),
  ('snacks-confectionery', '{"en":"Snacks & Confectionery","fr":"Snacks et confiseries"}',     'packaged-food', 71),
  ('canned-preserved',     '{"en":"Canned & Preserved","fr":"Conserves"}',                      'packaged-food', 72),
  ('bakery-packaged',      '{"en":"Packaged Bakery","fr":"Boulangerie emballée"}',             'packaged-food', 73),
  ('seating',              '{"en":"Seating","fr":"Sièges et chaises"}',                        'furniture',     81),
  ('tables-desks',         '{"en":"Tables & Desks","fr":"Tables et bureaux"}',                 'furniture',     82),
  ('storage',              '{"en":"Storage","fr":"Rangement"}',                                 'furniture',     83),
  ('bedroom',              '{"en":"Bedroom","fr":"Chambre"}',                                   'furniture',     84),
  ('cleaning',             '{"en":"Cleaning","fr":"Nettoyage"}',                                'household',     91),
  ('kitchenware',          '{"en":"Kitchenware","fr":"Ustensiles de cuisine"}',                'household',     92),
  ('home-decor',           '{"en":"Home Decor","fr":"Décoration"}',                             'household',     93),
  ('hygiene',              '{"en":"Hygiene","fr":"Hygiène"}',                                    'personal-care',101),
  ('hair-care',            '{"en":"Hair Care","fr":"Soins capillaires"}',                       'personal-care',102),
  ('oral-care',            '{"en":"Oral Care","fr":"Hygiène bucco-dentaire"}',                  'personal-care',103),
  ('fresh-produce',        '{"en":"Fresh Produce","fr":"Produits frais"}',                       'agricultural', 111),
  ('roots-tubers',         '{"en":"Roots & Tubers","fr":"Racines et tubercules"}',               'agricultural', 112),
  ('livestock-products',   '{"en":"Livestock Products","fr":"Produits de l''élevage"}',         'agricultural', 113),
  ('skincare',             '{"en":"Skincare","fr":"Soins de la peau"}',                         'beauty',       121),
  ('makeup',               '{"en":"Makeup","fr":"Maquillage"}',                                  'beauty',       122),
  ('fragrance',            '{"en":"Fragrance","fr":"Parfums"}',                                  'beauty',       123)
) AS v(slug, names, parent_slug, sort_order)
JOIN categories p ON p.slug = v.parent_slug
ON CONFLICT (slug) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Category attribute definitions (DEC-0013). `validation` jsonb carries the
-- scalar/list bounds the application validator enforces; `is_filterable`
-- marks keys eligible for public attribute filtering (Wave T7).
-- ---------------------------------------------------------------------------
INSERT INTO category_attribute_definitions
  (category_id, key, label, type, required, allowed_values, unit, sort_order, is_filterable, validation)
SELECT c.id, v.key, v.label::jsonb, v.type, v.required, v.allowed_values::jsonb,
       v.unit, v.sort_order, v.is_filterable, v.validation::jsonb
FROM (VALUES
  -- phones: representative electronics attributes
  ('phones', 'brand',            '{"en":"Brand","fr":"Marque"}',                          'enum',    true,  '["apple","samsung","tecno","infinix","xiaomi","huawei","other"]', NULL,   10, true,  '{}'),
  ('phones', 'storage',          '{"en":"Storage","fr":"Stockage"}',                       'enum',    true,  '["64gb","128gb","256gb","512gb","1tb"]',                          NULL,   20, true,  '{}'),
  ('phones', 'ram',              '{"en":"RAM","fr":"Mémoire vive"}',                      'enum',    false, '["4gb","6gb","8gb","12gb","16gb"]',                              'GB',   30, false, '{}'),
  ('phones', 'condition',        '{"en":"Condition","fr":"État"}',                         'enum',    true,  '["new","used","refurbished"]',                                     NULL,   40, false, '{}'),
  ('phones', 'battery_mah',      '{"en":"Battery Capacity","fr":"Capacité batterie"}',    'integer', false, NULL,                                                                  'mAh',  50, false, '{"min":1000,"max":30000}'),
  -- clothing: size / colour / material per capability doc §3.3
  ('clothing', 'size',           '{"en":"Size","fr":"Taille"}',                           'enum',    false, '["XS","S","M","L","XL","XXL","3XL"]',                               NULL,   10, true,  '{}'),
  ('clothing', 'color',          '{"en":"Color","fr":"Couleur"}',                          'string',  false, NULL,                                                                  NULL,   20, true,  '{"min_length":1,"max_length":60}'),
  ('clothing', 'material',       '{"en":"Material","fr":"Matière"}',                      'enum',    false, '["cotton","polyester","denim","wool","linen","silk","other"]',     NULL,   30, true,  '{}'),
  ('clothing', 'care_instructions','{"en":"Care Instructions","fr":"Instructions d''entretien"}','string',false, NULL,                                                               NULL,   40, false, '{"min_length":1,"max_length":500}'),
  -- groceries: weight / packaging per capability doc §3.3
  ('groceries', 'net_weight',    '{"en":"Net Weight","fr":"Poids net"}',                   'decimal', false, NULL,                                                                  NULL,   10, false, '{"min":0,"max":1000}'),
  ('groceries', 'packaging',     '{"en":"Packaging","fr":"Emballage"}',                    'enum',    false, '["bag","bottle","box","carton","sachet","jar","can"]',            NULL,   20, true,  '{}'),
  ('groceries', 'units_per_pack', '{"en":"Units per Pack","fr":"Unités par paquet"}',       'integer', false, NULL,                                                                  NULL,   30, false, '{"min":1,"max":1000}'),
  -- furniture: material / assembly
  ('furniture', 'material',      '{"en":"Material","fr":"Matière"}',                      'enum',    false, '["wood","metal","fabric","plastic","rattan","glass","other"]',     NULL,   10, true,  '{}'),
  ('furniture', 'assembly_required','{"en":"Assembly Required","fr":"Montage requis"}',    'boolean', false, NULL,                                                                  NULL,   20, false, '{}'),
  -- personal-care: volume
  ('personal-care', 'volume_ml', '{"en":"Volume","fr":"Volume"}',                          'integer', false, NULL,                                                                  'ml',   10, false, '{"min":1,"max":10000}'),
  -- agricultural: origin/packaging hints
  ('agricultural', 'origin',     '{"en":"Origin","fr":"Origine"}',                        'string',  false, NULL,                                                                  NULL,   10, false, '{"min_length":2,"max_length":120}'),
  ('agricultural', 'packaging',  '{"en":"Packaging","fr":"Emballage"}',                    'enum',    false, '["none","bag","crate","basket","box"]',                             NULL,   20, false, '{}')
) AS v(cat_slug, key, label, type, required, allowed_values, unit, sort_order, is_filterable, validation)
JOIN categories c ON c.slug = v.cat_slug
ON CONFLICT (category_id, key) DO NOTHING;
